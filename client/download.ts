import type { PluginFile } from "@getpaseo/plugin/client";
import type { PlaybackApi } from "./playback";
import { downloadOriginal, type PreviewCache } from "./transfer.ts";

type Picker = (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;

function sendToBrowser(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
}

export async function saveOriginal(
  file: PluginFile,
  api: PlaybackApi,
  cache: PreviewCache,
  localUrl: Promise<string> | undefined,
  signal: AbortSignal,
  progress: (done: number, size: number) => void,
) {
  signal.throwIfAborted();
  if (localUrl) {
    // Paseo owns this complete original. Never download the MSE object URL.
    const url = await localUrl;
    signal.throwIfAborted();
    sendToBrowser(url, file.name);
    return { reused: file.size, disk: false, fallback: false };
  }

  // Some webviews expose the picker but deny opening a writable file.
  // Decide where to save before starting the single, cache-aware transfer.
  const picker = (window as Window & { showSaveFilePicker?: Picker }).showSaveFilePicker;
  let name = file.name;
  let writable: FileSystemWritableFileStream | undefined;
  if (typeof picker === "function") {
    try {
      const handle = await picker.call(window, { suggestedName: name });
      signal.throwIfAborted();
      name = handle.name || name;
      if (typeof handle.createWritable === "function") writable = await handle.createWritable();
    } catch (error) {
      signal.throwIfAborted();
      // Preserve cancellation (AbortError) and storage errors. Never restart
      // a transfer after a write or close error.
      const reason = (error as { name?: unknown } | null)?.name;
      if (
        reason !== "NotAllowedError" &&
        reason !== "SecurityError" &&
        reason !== "NotSupportedError"
      ) {
        throw error;
      }
    }
  }

  const parts: Blob[] = [];
  try {
    signal.throwIfAborted();
    const reused = await downloadOriginal(
      api,
      cache,
      signal,
      async (bytes) => {
        if (writable) await writable.write(bytes);
        else parts.push(new Blob([bytes]));
      },
      progress,
    );
    signal.throwIfAborted();
    if (writable) {
      await writable.close();
    } else {
      // Let the browser back individual chunks with disk, avoiding one file-sized JS array.
      const url = URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" }));
      try {
        sendToBrowser(url, name);
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    }
    return { reused, disk: !!writable, fallback: !!picker && !writable };
  } catch (error) {
    await writable?.abort().catch(() => {});
    throw error;
  }
}
