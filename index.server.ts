import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createStreams } from "./server/stream";
import { closeStream, openStream, readStream } from "./shared/stream";

export default function contribute(server: PluginServerContext) {
  const streams = createStreams();
  server.handle(openStream, async ({ workspaceId, path, at }, { paseo }) => {
    const workspace = await paseo.workspaces.ref(workspaceId).refresh();
    if (!workspace?.workspaceDirectory) throw new Error("Workspace unavailable.");
    return streams.open(workspace.workspaceDirectory, path, at);
  });
  server.handle(readStream, ({ token }) => streams.read(token));
  server.handle(closeStream, ({ token }) => streams.close(token));
  return streams.dispose;
}
