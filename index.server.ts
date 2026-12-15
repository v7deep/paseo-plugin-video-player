import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createStreams } from "./server/stream";
import { closeStream, openDownload, openStream, readStream } from "./shared/stream";

export default function contribute(server: PluginServerContext) {
  const streams = createStreams();
  server.handle(openStream, async ({ workspaceId, path, at, nativeMp3 }, { paseo }) => {
    const workspace = await paseo.workspaces.ref(workspaceId).refresh();
    if (!workspace?.workspaceDirectory) throw new Error("Workspace unavailable.");
    return streams.open(workspace.workspaceDirectory, path, at, nativeMp3);
  });
  server.handle(openDownload, async ({ workspaceId, path, known }, { paseo }) => {
    const workspace = await paseo.workspaces.ref(workspaceId).refresh();
    if (!workspace?.workspaceDirectory) throw new Error("Workspace unavailable.");
    return streams.download(workspace.workspaceDirectory, path, known);
  });
  server.handle(readStream, ({ token, retryOriginal }) => streams.read(token, retryOriginal));
  server.handle(closeStream, ({ token }) => streams.close(token));
  return streams.dispose;
}
