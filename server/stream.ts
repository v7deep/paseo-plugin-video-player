import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, sep } from "node:path";
import { promisify } from "node:util";
import { MEDIA_EXTENSIONS, isAudio } from "../shared/formats.ts";
import { SESSION_TIMEOUT_MS, TIME_BIAS } from "../shared/stream.ts";
import { normalizeTimeline } from "./timeline.ts";

const probe = promisify(execFile);
const MAX_STREAMS = 12;
const VIDEO_CHUNK = 384 * 1024;
const AUDIO_CHUNK = 64 * 1024;

export async function mediaPath(root: string, path: string): Promise<string> {
  if (!isAbsolute(path)) throw new Error("Expected an absolute file path.");
  const [dir, file] = await Promise.all([realpath(root), realpath(path)]);
  const rel = relative(dir, file);
  if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) {
    throw new Error("File is outside this workspace.");
  }
  const ext = extname(file).slice(1).toLowerCase();
  if (!MEDIA_EXTENSIONS.some((item) => item === ext) || !(await stat(file)).isFile()) {
    throw new Error("Expected a regular media file.");
  }
  return file;
}

// Do not let a renamed playlist, URL or nested protocol turn a preview into a network request.
const INPUT = [
  "-v",
  "error",
  "-protocol_whitelist",
  "file",
  "-format_whitelist",
  "mov,matroska,webm,ogg,mp3,wav,flac,aac",
];

type Track = {
  index: number;
  codec_name: string;
  codec_type: string;
  profile?: string;
  level?: number;
  disposition?: { attached_pic: number };
};

async function inspect(file: string) {
  let stdout: string;
  try {
    ({ stdout } = await probe(
      "ffprobe",
      [
        ...INPUT,
        "-show_entries",
        "format=duration:stream=index,codec_name,codec_type,profile,level:stream_disposition=attached_pic",
        "-of",
        "json",
        "-i",
        file,
      ],
      { timeout: 12_000, maxBuffer: 256 * 1024, windowsHide: true },
    ));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("Install ffprobe and ffmpeg on the Paseo host to stream media.");
    }
    throw new Error("Could not inspect the media file.");
  }
  const info: { format?: { duration?: string }; streams: Track[] } = JSON.parse(stdout);
  const duration = Number(info.format?.duration);
  const audio = info.streams.find((s) => s.codec_type === "audio");
  const video = isAudio(extname(file).slice(1))
    ? undefined
    : info.streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if ((!video && !audio) || !Number.isFinite(duration) || duration <= 0) {
    throw new Error("No playable track with a known duration.");
  }
  const codecs: string[] = [];
  const tracks: string[] = [];
  if (video) {
    tracks.push("-map", `0:${video.index}`);
    if (video.codec_name === "h264") {
      tracks.push("-c:v", "copy");
      const profile =
        video.profile === "High" ? "6400" : video.profile === "Main" ? "4d40" : "42e0";
      codecs.push("avc1." + profile + (video.level || 31).toString(16).padStart(2, "0"));
    } else if (video.codec_name === "vp9") {
      tracks.push("-c:v", "copy");
      codecs.push("vp09.00.41.08");
    } else {
      // Keep uncommon video formats usable without pre-converting an entire file.
      tracks.push(
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-profile:v",
        "high",
        "-g",
        "60",
      );
      codecs.push("avc1.640028");
    }
  }
  if (audio) {
    tracks.push("-map", `0:${audio.index}`);
    if (
      audio.codec_name === "aac" &&
      audio.profile === "LC" &&
      extname(file).toLowerCase() !== ".aac"
    ) {
      tracks.push("-c:a", "copy");
    } else {
      tracks.push("-c:a", "aac", "-b:a", "192k", "-ac", "2", "-ar", "48000");
    }
    codecs.push("mp4a.40.2");
  }
  return {
    duration,
    tracks,
    mime: `${video ? "video" : "audio"}/mp4; codecs="${codecs.join(", ")}"`,
  };
}

function run(file: string, tracks: string[], at: number) {
  const child = spawn(
    "ffmpeg",
    [
      ...INPUT,
      "-nostdin",
      "-ss",
      String(Math.max(0, at - 0.5)),
      "-i",
      file,
      "-copyts",
      "-start_at_zero",
      ...tracks,
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      "-avoid_negative_ts",
      "disabled",
      "-output_ts_offset",
      String(TIME_BIAS),
      "-movie_timescale",
      "1000000",
      "-movflags",
      "+frag_keyframe+delay_moov+default_base_moof+skip_trailer",
      "-frag_duration",
      "750000",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "ignore"], windowsHide: true },
  );
  const finished = new Promise<boolean>((resolve) => {
    child.once("error", () => resolve(false));
    child.once("close", (code) => resolve(code === 0));
  });
  const blocks = normalizeTimeline(child.stdout);
  const chunkSize = tracks.includes("-c:v") ? VIDEO_CHUNK : AUDIO_CHUNK;
  let reading = false;
  return {
    stop() {
      child.stdout.destroy();
      child.kill("SIGKILL");
    },
    async read() {
      if (reading) throw new Error("Read already in progress.");
      reading = true;
      try {
        let size = 0;
        const parts: Buffer[] = [];
        while (size < chunkSize) {
          const next = await blocks.next();
          if (next.done) {
            if (!(await finished))
              throw new Error("FFmpeg failed. Check the host installation and codecs.");
            break;
          }
          parts.push(next.value);
          size += next.value.length;
        }
        return Buffer.concat(parts, size);
      } finally {
        reading = false;
      }
    },
  };
}

export function createStreams() {
  const streams = new Map<string, { timer: NodeJS.Timeout; job: ReturnType<typeof run> }>();
  let opening = 0;
  let stopped = false;
  function close(token: string): boolean {
    const stream = streams.get(token);
    if (!stream) return false;
    streams.delete(token);
    clearTimeout(stream.timer);
    stream.job.stop();
    return true;
  }

  return {
    async open(root: string, path: string, position: number) {
      if (streams.size + opening >= MAX_STREAMS) throw new Error("Too many open streams.");
      opening++;
      try {
        const file = await mediaPath(root, path);
        const { duration, tracks, mime } = await inspect(file);
        if (stopped) throw new Error("Plugin unloaded.");
        const at = position >= duration ? 0 : position;
        const token = randomUUID();
        const job = run(file, tracks, at);
        const timer = setTimeout(() => close(token), SESSION_TIMEOUT_MS);
        timer.unref();
        streams.set(token, { job, timer });
        return { token, duration, mime, at };
      } finally {
        opening--;
      }
    },
    async read(token: string) {
      const stream = streams.get(token);
      if (!stream) throw new Error("Stream expired.");
      stream.timer.refresh();
      try {
        const bytes = await stream.job.read();
        if (!bytes.length) close(token);
        return bytes;
      } catch (error) {
        close(token);
        throw error;
      }
    },
    close,
    dispose() {
      stopped = true;
      for (const key of streams.keys()) close(key);
    },
  };
}
