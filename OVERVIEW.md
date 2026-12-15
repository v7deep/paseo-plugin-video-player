Media player opens audio and video from the file explorer or an agent's file link. On desktop and web, start watching while the file is still transferring. Drag the timeline to jump directly to another part of a render. The thin gray bar shows buffered media.

- Video files include MP4, M4V, MOV, WebM and OGV.
- Audio files include MP3, WAV, FLAC, AAC, M4A and OGG.
- Choose **Download** in the upper right on desktop or web to save the original. Click the progress button to cancel. The player reuses matching bytes from recent previews across seeks. Transcoded tracks may require a full transfer.
- The player remembers the position in each tab. Replacing a file reloads it at the previous position.
- The focused player supports Space or K to play and pause, arrow keys to seek or adjust volume, M to mute and F for full screen. Picture in picture depends on the video client.

## Requirements

Use Paseo 0.21 or newer. Streaming requires Media Source Extensions on the client and both FFmpeg and ffprobe on the daemon's PATH. For Docker deployments, install them inside the daemon container. Media travels over the existing Paseo connection. The plugin runs a backend process and opens no extra port.

Some tracks require conversion on the host. Video conversion needs the libx264 encoder and may increase CPU use. If streaming is unavailable, choose **Load full file** to try the original media with the client's own codecs. This transfers the entire file. Download shares that transfer if you also want to save a copy.

iOS and Android use the original document view and load the complete file. They use system controls and do not restore playback position.
