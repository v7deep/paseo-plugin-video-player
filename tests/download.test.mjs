import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { rangeChecksum } from "../client/sha256.ts";
import { CACHE_LIMIT, PreviewCache, downloadOriginal } from "../client/transfer.ts";
import { createStreams } from "../server/stream.ts";
import { DOWNLOAD_SIZE, MAX_KEYS } from "../shared/blocks.ts";
import { openDownload } from "../shared/stream.ts";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "paseo-download-"));
  const path = join(root, "render.mp4");
  // Deterministic, high-entropy data spanning two download reads.
  const source = createHash("shake256", { outputLength: DOWNLOAD_SIZE + 98031 })
    .update("fixture")
    .digest();
  await writeFile(path, source);
  const server = createStreams();
  t.after(async () => {
    server.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const cache = new PreviewCache();
  const controller = new AbortController();
  const packets = [];
  const writes = [];
  const progress = [];
  let closed = false;
  const api = {
    download: (known) => server.download(root, path, known),
    async read(token, retry) {
      const packet = await server.read(token, retry);
      packets.push({ size: packet.length, retry, patched: packet[0] === 1 });
      return packet;
    },
    async close(token) {
      closed = true;
      return server.close(token);
    },
  };
  async function save(onWrite) {
    try {
      return await downloadOriginal(
        api,
        cache,
        controller.signal,
        async (data) => {
          writes.push(data);
          await onWrite?.();
        },
        (done, total) => progress.push([done, total]),
      );
    } finally {
      assert(closed, "the download session was released");
    }
  }
  return { path, source, cache, controller, packets, writes, progress, api, save };
}

test("remuxed headers and a seek still allow byte-exact reuse in both ranges", async (t) => {
  const f = await fixture(t);
  const { source, cache, packets, writes, progress } = f;
  cache.remember(Buffer.concat([Buffer.from("fragment header"), source.subarray(0, 300000)]));
  cache.remember(source.subarray(-80000));
  const reused = await f.save(() => cache.clear());
  assert(reused > 350000);
  assert.deepEqual(Buffer.concat(writes), source);
  assert.deepEqual(progress, [
    [DOWNLOAD_SIZE, source.length],
    [source.length, source.length],
  ]);
  assert.deepEqual(
    packets.map((p) => p.patched),
    [true, true],
  );
  assert(packets[0].size + packets[1].size < source.length - 340000);
});

test("a failed SHA-256 check re-reads only the affected range before writing it", async (t) => {
  const f = await fixture(t);
  f.cache.remember(f.source.subarray(0, 300000));
  const read = f.api.read;
  f.api.read = async (...args) => {
    const packet = await read(...args);
    if (packet[0] === 1) packet[1] ^= 1;
    return packet;
  };
  assert.equal(await f.save(), 0);
  assert.deepEqual(
    f.packets.map((p) => !!p.retry),
    [false, true, false],
  );
  assert.equal(f.packets[1].size, DOWNLOAD_SIZE + 1);
  assert.deepEqual(Buffer.concat(f.writes), f.source);
});

test("without cached bytes the original is transferred unchanged", async (t) => {
  const f = await fixture(t);
  f.cache.remember(f.source);
  f.cache.clear();
  assert.equal(await f.save(), 0);
  assert.deepEqual(
    f.packets.map((p) => p.patched),
    [false, false],
  );
  assert.deepEqual(Buffer.concat(f.writes), f.source);
});

test("canceling after a write stops further reads and releases the file", async (t) => {
  const f = await fixture(t);
  await assert.rejects(
    f.save(() => f.controller.abort()),
    { name: "AbortError" },
  );
  assert.equal(f.packets.length, 1);
  assert.equal(f.writes.length, 1);
});

test("a new render of the same size cannot be spliced into a download", async (t) => {
  const f = await fixture(t);
  await assert.rejects(
    f.save(async () => {
      await writeFile(f.path + ".tmp", Buffer.alloc(f.source.length));
      await rename(f.path + ".tmp", f.path);
    }),
    /file changed/,
  );
  assert.equal(f.writes.length, 1);
});

test("limit advertised cache keys and evict older data first", async () => {
  const input = { workspaceId: "w", path: "/clip.mp3" };
  for (const known of [[-1], [2 ** 32], Array(MAX_KEYS + 1).fill(0)]) {
    assert(!openDownload.input.safeParse({ ...input, known }).success);
  }
  const cache = new PreviewCache();
  cache.remember(Buffer.alloc(8192, 1));
  const block = Buffer.alloc(1024 * 1024, 2);
  for (let i = 0; i < CACHE_LIMIT; i += block.length) cache.remember(block);
  const index = await cache.snapshot(new AbortController().signal);
  assert(index.size > 0);
  for (const bytes of index.values()) assert.equal(bytes[0], 2);
});

test("plain HTTP range checksums match Node SHA-256 at padding and read boundaries", () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 120, DOWNLOAD_SIZE - 1, DOWNLOAD_SIZE]) {
    const bytes = Buffer.alloc(n + 7, n & 255).subarray(7);
    assert.deepEqual(
      Buffer.from(rangeChecksum(bytes)),
      createHash("sha256").update(bytes).digest(),
    );
  }
});
