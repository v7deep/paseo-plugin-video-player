import { DOWNLOAD_SIZE, MAX_KEYS, splitBlocks } from "../shared/blocks.ts";
import { rangeChecksum } from "./sha256.ts";
import type { PlaybackApi } from "./playback";

type Bytes = Uint8Array<ArrayBuffer>;
type Index = Map<number, Bytes>;
export const CACHE_LIMIT = 32 * 1024 * 1024;

// Keep a bounded window across seeks. Never hold MSE's buffers or index bytes
// while playing. A download pins one snapshot even if playback continues.
export class PreviewCache {
  private chunks: Bytes[] = [];
  private size = 0;

  remember(bytes: Bytes) {
    if (!bytes.length || bytes.length > CACHE_LIMIT) return;
    while (this.size + bytes.length > CACHE_LIMIT) this.size -= this.chunks.shift()!.length;
    this.chunks.push(bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice());
    this.size += bytes.length;
  }

  clear() {
    this.chunks.length = this.size = 0;
  }

  async snapshot(signal: AbortSignal): Promise<Index> {
    const blocks: Index = new Map();
    let sinceYield = 0;
    for (const bytes of [...this.chunks].reverse()) {
      signal.throwIfAborted();
      splitBlocks(bytes, (key, start, end) => {
        if (blocks.size < MAX_KEYS) blocks.set(key, bytes.subarray(start, end));
      });
      if (blocks.size >= MAX_KEYS) break;
      sinceYield += bytes.length;
      if (sinceYield >= 4 * 1024 * 1024) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        sinceYield = 0;
      }
    }
    return blocks;
  }
}

async function restore(packet: Bytes, length: number, blocks: Index) {
  if (packet[0] === 0 && packet.length === length + 1)
    return { bytes: packet.subarray(1), reused: 0 };
  if (packet[0] !== 1 || packet.length < 37) return null;
  const data = new DataView(packet.buffer, packet.byteOffset, packet.length);
  const bytes = new Uint8Array(length);
  let at = 33;
  let pos = 0;
  let reused = 0;
  while (at < packet.length) {
    if (at + 4 > packet.length) return null;
    const n = data.getUint32(at);
    at += 4;
    if (pos + n > length || at + n > packet.length) return null;
    bytes.set(packet.subarray(at, at + n), pos);
    at += n;
    pos += n;
    if (at === packet.length) break;
    if (at + 4 > packet.length) return null;
    const part = blocks.get(data.getUint32(at));
    if (!part || pos + part.length > length) return null;
    at += 4;
    bytes.set(part, pos);
    pos += part.length;
    reused += part.length;
  }
  if (pos !== length) return null;
  const hash = globalThis.crypto?.subtle
    ? new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
    : rangeChecksum(bytes);
  return hash.every((b, i) => b === packet[i + 1]) ? { bytes, reused } : null;
}

export async function downloadOriginal(
  api: Pick<PlaybackApi, "download" | "read" | "close">,
  cache: PreviewCache,
  signal: AbortSignal,
  write: (bytes: Bytes) => Promise<void>,
  progress: (done: number, total: number) => void,
) {
  const blocks = await cache.snapshot(signal);
  signal.throwIfAborted();
  const { token, size } = await api.download([...blocks.keys()]);
  let reused = 0;
  try {
    for (let pos = 0; pos < size;) {
      signal.throwIfAborted();
      const length = Math.min(DOWNLOAD_SIZE, size - pos);
      const packet = await api.read(token);
      signal.throwIfAborted();
      let result = await restore(packet, length, blocks);
      if (!result) {
        // A fingerprint collision or missing block costs one original range.
        signal.throwIfAborted();
        result = await restore(await api.read(token, true), length, new Map());
        if (!result) throw new Error("Incomplete original download.");
      }
      signal.throwIfAborted();
      await write(result.bytes);
      reused += result.reused;
      pos += length;
      progress(pos, size);
    }
    return reused;
  } finally {
    void api.close(token).catch(() => {});
  }
}
