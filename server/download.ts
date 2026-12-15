import { createHash } from "node:crypto";
import { open, stat } from "node:fs/promises";
import { DOWNLOAD_SIZE, splitBlocks } from "../shared/blocks.ts";

// A raw reply starts with 0. A patch starts with 1 and the SHA-256 of the
// original range, followed by [literal length, literals, cache key] records.
// The last literal run may end without a key.
export function packRange(data: Buffer, keys: Set<number>): Buffer {
  const raw = () => Buffer.concat([Buffer.from([0]), data]);
  if (!keys.size) return raw();
  const packet = Buffer.allocUnsafe(data.length + 33);
  let used = 33;
  let from = 0;
  splitBlocks(data, (key, start, end) => {
    if (!keys.has(key)) return;
    packet.writeUInt32BE(start - from, used);
    used += 4;
    used += data.copy(packet, used, from, start);
    packet.writeUInt32BE(key, used);
    used += 4;
    from = end;
  });
  if (from === 0) return raw();
  if (from < data.length) {
    packet.writeUInt32BE(data.length - from, used);
    used += 4;
    used += data.copy(packet, used, from);
  }
  packet[0] = 1;
  createHash("sha256").update(data).digest().copy(packet, 1);
  return packet.subarray(0, used);
}

/** Pin one file version. A replacement or in-place rewrite must never splice two renders. */
export async function originalFile(path: string, known: number[]) {
  const file = await open(path, "r");
  const version = await file.stat({ bigint: true }).catch(async (error) => {
    await file.close();
    throw error;
  });
  const size = Number(version.size);
  const keys = new Set(known);
  let offset = 0;
  let previous = -1;
  const check = async () => {
    const now = await stat(path, { bigint: true });
    if (
      now.dev !== version.dev ||
      now.ino !== version.ino ||
      now.ctimeNs !== version.ctimeNs ||
      now.mtimeNs !== version.mtimeNs ||
      now.size !== version.size
    ) {
      throw new Error("The file changed. Download the new version again.");
    }
  };
  return {
    size,
    stop() {
      void file.close().catch(() => {});
    },
    async read(retryOriginal = false) {
      if (retryOriginal && previous < 0) throw new Error("Nothing to retry.");
      const start = retryOriginal ? previous : offset;
      const length = Math.min(DOWNLOAD_SIZE, size - start);
      if (!length) return Buffer.alloc(0);
      const data = Buffer.allocUnsafe(length);
      let pos = 0;
      while (pos < length) {
        const { bytesRead } = await file.read(data, pos, length - pos, start + pos);
        if (!bytesRead) throw new Error("Unexpected end of the original file.");
        pos += bytesRead;
      }
      await check();
      previous = start;
      offset = start + length;
      return packRange(data, retryOriginal ? new Set() : keys);
    },
  };
}
