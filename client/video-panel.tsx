import {
  type PluginFilePanelProps,
  useFileUrl,
  useRpc,
  useTabState,
} from "@getpaseo/plugin/client";
import { DocumentFrame, Loading } from "@getpaseo/plugin/client/ui";
import { useLayoutEffect, useRef } from "react";
import { Text, View } from "react-native";
import { z } from "zod";
import { closeStream, openDownload, openStream, readStream } from "../shared/stream";
import { mountPlayer } from "./web";

const positionSchema = z.object({ position: z.number().nonnegative() });
const defaultPosition = { position: 0 };

function WebPanel({ file, tab, workspaceId }: PluginFilePanelProps) {
  const parent = useRef<View>(null);
  const [saved, save] = useTabState(tab, positionSchema, defaultPosition);
  const open = useRpc(openStream);
  const read = useRpc(readStream);
  const download = useRpc(openDownload);
  const close = useRpc(closeStream);
  // Tab state changes and host reconnections shouldn't recreate the player.
  const current = useRef({ open, read, close, saved, save, download });
  current.current = { open, read, close, saved, save, download };
  useLayoutEffect(() => {
    const host = parent.current as unknown as HTMLElement | null;
    if (!host) return;
    return mountPlayer(host, file, current.current.saved.position, {
      open: (at, nativeMp3) =>
        current.current.open({ workspaceId, path: file.path, at, nativeMp3 }),
      download: (known) => current.current.download({ workspaceId, path: file.path, known }),
      read: (token, retryOriginal) => current.current.read({ token, retryOriginal }),
      close: (token) => current.current.close({ token }),
      local: () => file.url(),
      save: (position) => current.current.save({ position }),
    });
  }, [file, workspaceId]);
  return <View ref={parent} style={{ flex: 1, minHeight: 0, minWidth: 0 }} testID="media-player" />;
}

function NativePanel({ file, theme }: PluginFilePanelProps) {
  // Only the native document view requests a complete file automatically.
  const url = useFileUrl(file);
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <Text numberOfLines={1} style={{ padding: 12, color: theme.colors.foreground }}>
        {file.name}
      </Text>
      {url.status === "loading" ? (
        <Loading />
      ) : url.status === "error" ? (
        <Text style={{ padding: 12, color: theme.colors.statusDanger }}>{url.error.message}</Text>
      ) : (
        <DocumentFrame url={url.url} testID="media-player-native" />
      )}
    </View>
  );
}

export function MediaPanel(props: PluginFilePanelProps) {
  return props.layout.platform === "web" ? <WebPanel {...props} /> : <NativePanel {...props} />;
}
