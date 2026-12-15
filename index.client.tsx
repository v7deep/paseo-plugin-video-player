import type { PluginClientContext } from "@getpaseo/plugin/client";
import { MediaPanel } from "./client/video-panel";
import { MEDIA_EXTENSIONS } from "./shared/formats";

export default function contribute(client: PluginClientContext) {
  return client.addFilePanel({
    id: "video", // Preserve existing file associations and tab state.
    title: "Media player",
    icon: "Play",
    files: { extensions: MEDIA_EXTENSIONS },
    Component: MediaPanel,
  });
}
