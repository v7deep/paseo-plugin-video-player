import type { PluginFile } from "@getpaseo/plugin/client";
import type { PlaybackApi } from "./playback";
import { downloadOriginal, type PreviewCache } from "./transfer";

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
  if (localUrl) {
    // Paseo owns this complete original. Never download the MSE object URL.
    const url = await localUrl;
    signal.throwIfAborted();
    sendToBrowser(url, file.name);
    return { reused: file.size, disk: false };
  }

  let writable: FileSystemWritableFileStream | undefined;
  const parts: Blob[] = [];
  try {
    // Ask during the click's transient user activation, before any network work.
    const picker = (window as Window & { showSaveFilePicker?: Picker }).showSaveFilePicker;
    if (picker) {
      const handle = await picker.call(window, { suggestedName: file.name });
      signal.throwIfAborted();
      writable = await handle.createWritable();
    }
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
        sendToBrowser(url, file.name);
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    }
    return { reused, disk: !!writable };
  } catch (error) {
    await writable?.abort().catch(() => {});
    throw error;
  }
}
