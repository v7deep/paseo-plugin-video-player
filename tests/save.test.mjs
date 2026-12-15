import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import test from "node:test";
import { saveOriginal } from "../client/download.ts";
import { PreviewCache } from "../client/transfer.ts";
import { packRange } from "../server/download.ts";

function setup(t, picker) {
  const source = Buffer.alloc(8192, 42);
  const file = { name: "demo.mp4", size: source.length };
  const cache = new PreviewCache();
  cache.remember(source);
  const controller = new AbortController();
  const links = [];
  let keys;
  const api = {
    download: t.mock.fn(async (known) => {
      keys = new Set(known);
      return { token: "test", size: file.size };
    }),
    read: async () => packRange(source, keys),
    close: t.mock.fn(async () => true),
  };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.window = { showSaveFilePicker: picker };
  globalThis.document = {
    body: { append() {} },
    createElement(tag) {
      assert.equal(tag, "a");
      return {
        click() {
          links.push(this);
        },
        remove() {},
      };
    },
  };
  t.after(() => {
    t.mock.timers.tick(60000);
    delete globalThis.window;
    delete globalThis.document;
  });
  return {
    links,
    api,
    controller,
    source,
    save: () => saveOriginal(file, api, cache, undefined, controller.signal, () => {}),
  };
}

const deny = (name) => async () => {
  throw new DOMException("File access denied", name);
};

test("createWritable denied: save the same bytes once via the browser with cache reuse", async (t) => {
  const f = setup(t, async () => ({
    name: "my video.mp4",
    createWritable: deny("NotAllowedError"),
  }));
  const result = await f.save();
  assert(result.fallback && !result.disk && result.reused > 0);
  assert.equal(f.api.download.mock.callCount(), 1);
  assert.equal(f.api.close.mock.callCount(), 1);
  assert.equal(f.links.length, 1);
  const [link] = f.links;
  assert.equal(link.download, "my video.mp4");
  assert.deepEqual(Buffer.from(await resolveObjectURL(link.href).arrayBuffer()), f.source);
  t.mock.timers.tick(60000);
  assert.equal(resolveObjectURL(link.href), undefined);
});

test("blocked picker falls back before opening the transfer", async (t) => {
  const f = setup(t, deny("SecurityError"));
  assert((await f.save()).fallback);
  assert.equal(f.links[0].download, "demo.mp4");
  assert.equal(f.api.download.mock.callCount(), 1);
});

test("dismissing the picker or failing a storage check starts no download", async (t) => {
  const f = setup(t, deny("AbortError"));
  await assert.rejects(f.save(), { name: "AbortError" });
  window.showSaveFilePicker = async () => ({ createWritable: deny("QuotaExceededError") });
  await assert.rejects(f.save(), { name: "QuotaExceededError" });
  assert.equal(f.api.download.mock.callCount(), 0);
  assert.equal(f.links.length, 0);
});

test("cancel while awaiting write permission wins over fallback", async (t) => {
  const f = setup(t, async () => ({
    async createWritable() {
      f.controller.abort();
      throw new DOMException("File access denied", "NotAllowedError");
    },
  }));
  await assert.rejects(f.save(), { name: "AbortError" });
  assert.equal(f.api.download.mock.callCount(), 0);
  assert.equal(f.links.length, 0);
});

test("a write failure aborts the stream without sending a second download", async (t) => {
  const abort = t.mock.fn(async () => {});
  const f = setup(t, async () => ({
    createWritable: async () => ({ write: deny("NotAllowedError"), abort }),
  }));
  await assert.rejects(f.save(), { name: "NotAllowedError" });
  assert.equal(abort.mock.callCount(), 1);
  assert.equal(f.api.download.mock.callCount(), 1);
  assert.equal(f.api.close.mock.callCount(), 1);
  assert.equal(f.links.length, 0);
});
