import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createStreams, mediaPath } from "../server/stream.ts";
import { normalizeTimeline } from "../server/timeline.ts";
import { MEDIA_EXTENSIONS, isAudio } from "../shared/formats.ts";
import { openStream, readStream, TIME_BIAS } from "../shared/stream.ts";

async function temp(t) {
  const path = await mkdtemp(join(tmpdir(), "paseo-media-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test("audio and video file selectors, including uppercase audio", () => {
  for (const ext of ["mp3", "wav", "flac", "aac", "m4a", "ogg"]) {
    assert(MEDIA_EXTENSIONS.includes(ext));
    assert(isAudio(ext.toUpperCase()));
  }
  for (const ext of ["mp4", "mov", "m4v", "webm", "ogv"]) {
    assert(MEDIA_EXTENSIONS.includes(ext));
    assert(!isAudio(ext));
  }
});

test("open requires a valid position and the file must resolve within the workspace", async (t) => {
  const dir = await temp(t);
  const root = join(dir, "project");
  await mkdir(root);
  const file = join(root, "A song.MP3");
  await writeFile(file, "");
  assert.equal(await mediaPath(root, file), file);
  const input = { workspaceId: "w", path: file };
  for (const at of [-1, Infinity, NaN]) {
    assert(!openStream.input.safeParse({ ...input, at }).success);
  }
  const outside = join(dir, "outside.mp4");
  await writeFile(outside, "");
  await writeFile(join(root, "notes.txt"), "");
  await mkdir(join(root, "folder.mp4"));
  await assert.rejects(mediaPath(root, outside), /outside/);
  await assert.rejects(mediaPath(root, "relative.mp4"), /absolute/);
  await assert.rejects(mediaPath(root, join(root, "notes.txt")), /regular/);
  await assert.rejects(mediaPath(root, join(root, "folder.mp4")), /regular/);
  if (process.platform !== "win32") {
    const link = join(root, "linked.mp4");
    await symlink(outside, link);
    await assert.rejects(mediaPath(root, link), /outside/);
  }
});

async function collect(iter) {
  const out = [];
  for await (const value of iter) out.push(value);
  return Buffer.concat(out);
}

test("MP4 headers can cross pipe chunks, malformed or truncated data fails", async () => {
  const box = Buffer.from([0, 0, 0, 12, 109, 100, 97, 116, 0, 1, 2, 3]);
  const split = Array.from(box, (byte) => Buffer.from([byte]));
  assert.deepEqual(await collect(normalizeTimeline(split)), box);
  await assert.rejects(collect(normalizeTimeline([box.subarray(0, 9)])), /Incomplete/);
  await assert.rejects(collect(normalizeTimeline([Buffer.alloc(8)])), /Invalid/);
  await assert.rejects(
    collect(normalizeTimeline([Buffer.from("008000006d6f6f76", "hex")])),
    /header size/,
  );
});

const tools = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"]).status === 0);
const options = {
  skip: tools ? false : "ffmpeg and ffprobe are required for the media integration tests",
};

test(
  "seek returns a decodable suffix with absolute timestamps and bounded reads",
  options,
  async (t) => {
    const dir = await temp(t);
    const file = join(dir, "av.mp4");
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=320x180:rate=24",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=500",
      "-t",
      "16",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-g",
      "48",
      "-preset",
      "veryfast",
      "-crf",
      "17",
      "-c:a",
      "aac",
      file,
    ]);
    const s = createStreams();
    t.after(() => s.dispose());
    const first = await s.open(dir, file, 0);
    const bytes = await s.read(first.token);
    assert(bytes.length > 0 && bytes.length < 600 * 1024);
    assert(s.close(first.token));
    assert(!s.close(first.token));
    await assert.rejects(s.read(first.token), /expired/);

    const seek = openStream.output.parse(await s.open(dir, file, 14.4));
    assert.match(seek.mime, /^video\/mp4;.*avc1.*mp4a/);
    const chunks = [];
    for (;;) {
      const next = readStream.output.parse(await s.read(seek.token));
      if (!next.length) break;
      chunks.push(next);
    }
    assert(!s.close(seek.token));
    const suffix = join(dir, "suffix.mp4");
    await writeFile(suffix, Buffer.concat(chunks));
    const tracks = JSON.parse(
      execFileSync(
        "ffprobe",
        ["-v", "error", "-show_entries", "stream=codec_name,start_time", "-of", "json", suffix],
        { encoding: "utf8" },
      ),
    ).streams;
    assert.deepEqual(
      tracks.map((s) => s.codec_name),
      ["h264", "aac"],
    );
    for (const track of tracks) {
      const start = Number(track.start_time) - TIME_BIAS;
      assert(
        start > 11 && start <= seek.at,
        "must start on the original timeline before the target",
      );
    }
    execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", suffix, "-f", "null", "-"]);
  },
);

test("audio-only session, restart past EOF and unload", options, async (t) => {
  const dir = await temp(t);
  const file = join(dir, "tone.wav");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=duration=2", file]);
  const s = createStreams();
  t.after(() => s.dispose());
  const session = await s.open(dir, file, 10);
  assert.equal(session.at, 0);
  assert.equal(session.duration, 2);
  assert.match(session.mime, /^audio\/mp4;.*mp4a/);
  assert((await s.read(session.token)).length > 0);
  s.dispose();
  await assert.rejects(s.read(session.token), /expired/);
});

test("only clients with MP3 support receive reusable MP3 frames", options, async (t) => {
  const dir = await temp(t);
  const file = join(dir, "song.mp3");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=duration=4", file]);
  const streams = createStreams();
  t.after(() => streams.dispose());
  const direct = await streams.open(dir, file, 1, true);
  assert.equal(direct.mime, "audio/mpeg");
  assert(direct.reusable);
  const data = await streams.read(direct.token);
  assert(data.length > 100);
  assert.equal(data[0], 0xff);
  streams.close(direct.token);
  const converted = await streams.open(dir, file, 1, false);
  assert.match(converted.mime, /^audio\/mp4/);
  assert(!converted.reusable);
  assert((await streams.read(converted.token)).length > 0);
});
