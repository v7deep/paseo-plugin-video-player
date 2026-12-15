import type { RpcOutput } from "@getpaseo/plugin";
import { PreviewCache } from "./transfer";
import {
  type openDownload,
  type openStream,
  SESSION_TIMEOUT_MS,
  TIME_BIAS,
} from "../shared/stream";

export interface PlaybackApi {
  download(known: number[]): Promise<RpcOutput<typeof openDownload>>;
  open(at: number, nativeMp3?: boolean): Promise<RpcOutput<typeof openStream>>;
  read(token: string, retryOriginal?: boolean): Promise<Uint8Array<ArrayBuffer>>;
  close(token: string): Promise<boolean>;
  local(): Promise<string>;
  save(position: number): void;
}

function bufferedEnd(media: HTMLMediaElement, at: number): number {
  for (let i = 0; i < media.buffered.length; i++) {
    if (at >= media.buffered.start(i) - 0.05 && at < media.buffered.end(i))
      return media.buffered.end(i);
  }
  return at;
}

function update(buffer: SourceBuffer, signal: AbortSignal, action: () => void) {
  return new Promise<void>((resolve, reject) => {
    function cleanup() {
      signal.removeEventListener("abort", fail);
      buffer.removeEventListener("error", fail);
      buffer.removeEventListener("updateend", done);
    }
    function fail() {
      cleanup();
      reject(new Error("Could not decode this segment."));
    }
    function done() {
      cleanup();
      resolve();
    }
    buffer.addEventListener("updateend", done);
    buffer.addEventListener("error", fail);
    signal.addEventListener("abort", fail);
    try {
      action();
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}

// Each seek outside the buffer gets its own MSE object and session. An old
// read can finish at any time, but may never append to the new source.
export class Playback {
  private controller = new AbortController();
  private token?: string;
  private objectUrl?: string;
  private saved: number;
  private anchor = 0;
  private ready = false;
  private wantsPlay = false;
  readonly cache = new PreviewCache();
  originalUrl?: Promise<string>;
  local = false;
  duration = 0;
  loading = true;
  error = "";
  rate = 1;

  constructor(
    readonly media: HTMLMediaElement,
    private api: PlaybackApi,
    private render: () => void,
    savedPosition: number,
  ) {
    this.saved = Math.floor(savedPosition);
  }

  get time() {
    return this.ready ? this.media.currentTime : this.anchor;
  }
  get playing() {
    return this.ready ? !this.media.paused : this.wantsPlay;
  }

  private release(token: string) {
    void this.api.close(token).catch(() => {}); // Host also expires abandoned sessions.
  }

  destroy() {
    this.controller.abort();
    if (this.token) this.release(this.token);
    this.token = undefined;
    this.media.pause();
    this.media.removeAttribute("src");
    this.media.load();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = undefined;
  }

  fail(error: unknown) {
    this.anchor = this.time;
    this.ready = this.loading = this.wantsPlay = false;
    this.destroy();
    this.error = error instanceof Error ? error.message : String(error);
    this.render();
  }

  private play() {
    const { signal } = this.controller;
    void this.media.play().catch(() => {
      if (!signal.aborted) {
        this.wantsPlay = false;
        this.render();
      }
    });
  }

  toggle() {
    if (this.error) return;
    this.wantsPlay = !this.playing;
    if (!this.ready) {
      this.render();
      return;
    }
    if (!this.wantsPlay) this.media.pause();
    else if (this.media.ended) this.seek(0, true);
    else this.play();
  }

  seek(value: number, play = this.playing) {
    if (!this.duration || this.error) return;
    const at = Math.max(0, Math.min(value, Math.max(0, this.duration - 0.05)));
    if (this.ready && (this.local || bufferedEnd(this.media, at) > at)) {
      this.media.currentTime = at;
      if (play && this.media.paused) this.play();
    } else {
      this.start(at, this.local, play);
    }
    this.render();
  }

  start(at: number, local = false, play = false) {
    this.destroy();
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.ready = false;
    this.wantsPlay = play;
    this.anchor = at;
    this.local = local;
    this.error = "";
    this.loading = true;
    this.render();
    const media = this.media;
    const on = (name: string, fn: () => void) => media.addEventListener(name, fn, { signal });
    on("error", () => {
      if (media.error) this.fail(new Error(media.error.message || "Unsupported media codec."));
    });
    // The actual end can differ from ffprobe's estimate for raw AAC and VBR audio.
    on("durationchange", () => {
      if (Number.isFinite(media.duration) && media.duration > 0) {
        this.duration = media.duration;
        this.render();
      }
    });
    on("loadedmetadata", () => {
      if (local) this.duration = media.duration;
      this.ready = true;
      media.playbackRate = this.rate;
      media.currentTime = this.anchor < this.duration ? this.anchor : 0;
      if (this.wantsPlay) this.play();
      this.render();
    });
    for (const event of ["playing", "canplay", "seeked"])
      on(event, () => {
        this.loading = false;
        this.render();
      });
    on("seeked", () => {
      if (this.ready) this.remember(true);
    });
    on("waiting", () => {
      this.loading = true;
      this.render();
    });
    on("play", () => {
      this.wantsPlay = true;
      this.render();
    });
    on("pause", () => {
      if (this.ready && media.paused) {
        this.wantsPlay = false;
        this.remember(true);
        this.render();
      }
    });
    on("timeupdate", () => {
      if (this.ready) this.remember(false);
      this.render();
    });
    on("ended", () => {
      this.remember(true);
      this.render();
    });
    const run = local ? this.loadOriginal(signal) : this.stream(at, signal);
    void run.catch((error) => {
      if (!signal.aborted) this.fail(error);
    });
  }

  private async loadOriginal(signal: AbortSignal) {
    // Share even an in-flight full-file request with the download button.
    const pending = (this.originalUrl ??= this.api.local());
    try {
      const url = await pending;
      if (!signal.aborted) this.media.src = url;
    } catch (error) {
      if (pending === this.originalUrl) this.originalUrl = undefined;
      throw error;
    }
  }

  private remember(force: boolean) {
    const value = this.media.ended ? 0 : Math.floor(this.time);
    if (value !== this.saved && (force || Math.abs(value - this.saved) >= 2)) {
      this.saved = value;
      this.api.save(value);
    }
  }

  private async stream(at: number, signal: AbortSignal) {
    if (typeof MediaSource === "undefined") throw new Error("MediaSource is unavailable.");
    const session = await this.api.open(at, MediaSource.isTypeSupported("audio/mpeg"));
    if (signal.aborted) {
      this.release(session.token);
      return;
    }
    this.token = session.token;
    this.anchor = session.at;
    this.duration = session.duration;
    if (!MediaSource.isTypeSupported(session.mime)) throw new Error("Unsupported streaming codec.");
    this.render();
    const source = new MediaSource();
    await new Promise<void>((resolve) => {
      source.addEventListener("sourceopen", () => resolve(), { once: true, signal });
      signal.addEventListener("abort", () => resolve(), { once: true });
      this.objectUrl = URL.createObjectURL(source);
      this.media.src = this.objectUrl;
    });
    if (signal.aborted) return;
    source.duration = this.duration;
    const buffer = source.addSourceBuffer(session.mime);
    buffer.timestampOffset =
      session.mime === "audio/mpeg" ? Math.max(0, session.at - 0.5) : -TIME_BIAS;
    let lastRead = Date.now();
    let received = 0;
    let firstStart: number | undefined;
    let windowSeconds = 15;
    while (!signal.aborted) {
      const time = this.time;
      const ahead = bufferedEnd(this.media, time) - time;
      if (ahead > Math.min(windowSeconds, this.media.paused ? 4 : 12 * this.rate)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      if (Date.now() - lastRead > SESSION_TIMEOUT_MS - 5000) {
        this.start(time, false, this.playing);
        return;
      }
      const retain = Math.max(5, windowSeconds);
      if (buffer.buffered.length && time - buffer.buffered.start(0) > retain * 2) {
        await update(buffer, signal, () => buffer.remove(0, time - retain));
      }
      if (signal.aborted) return;
      lastRead = Date.now();
      const bytes = await this.api.read(session.token);
      if (signal.aborted) return;
      if (!bytes.byteLength) {
        this.token = undefined;
        source.endOfStream();
        return;
      }
      await update(buffer, signal, () => buffer.appendBuffer(bytes));
      if (signal.aborted) return;
      if (session.reusable) this.cache.remember(bytes);
      received += bytes.length;
      const ranges = buffer.buffered;
      if (ranges.length) {
        // Estimate a 24 MiB forward window from the actual muxed bitrate.
        firstStart ??= ranges.start(0);
        const seconds = ranges.end(ranges.length - 1) - firstStart;
        windowSeconds = Math.max(2, Math.min(15, (24 * 1024 * 1024 * seconds) / received));
      }
      this.render();
    }
  }
}
