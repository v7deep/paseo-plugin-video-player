# Media player for Paseo

Preview a render, voiceover or music track in its file tab. The desktop and web player starts from a small buffer. Dragging beyond that buffer starts a new stream near the requested time, even for a large file on a remote host.

<p align="center">
  <img src="assets/video.jpg" alt="Video preview with the playback speed menu open" width="48%" />
  <img src="assets/screenshot.png" alt="Audio preview with a locally drawn cover and centered playback controls" width="48%" />
</p>

| File type | Extensions |
| --- | --- |
| Video | MP4, M4V, MOV, WebM, OGV |
| Audio | MP3, WAV, FLAC, AAC, M4A, OGG |

## Install

1. Use Paseo 0.21 or newer on the host and the client. Enable plugins in **Settings → Plugins**.
2. On the machine running the daemon, check that both commands below work. With Docker, run them **inside the Paseo container**. Install the FFmpeg package in the image if either command is missing.
3. Install this fork from its Git source. This fork keeps the original plugin ID `video-player`. If the upstream plugin is already installed, change the installation source or remove the old installation first.

```sh
ffmpeg -version
ffprobe -version
paseo plugin install git:v7deep/paseo-plugin-video-player
```

Open a media file in the explorer. The top right shows **Streaming**. If streaming fails, the panel offers a retry and **Load full file**, labeled with the download size. Full-file playback depends on the platform's codecs. Desktop and web never request the entire original file automatically.

## Download an original

Choose **Download** in the upper right of the desktop or web player. On a narrow panel, look for the down arrow. The button shows progress. Press it again to cancel. You can keep playing or seeking. Download also works if the host cannot start FFmpeg.

- The saved file keeps its original name, format, metadata and all tracks. If you chose **Load full file**, Download uses the same request, even while it is still loading.
- Each panel can retain up to 32 MiB of recent preview data across seeks. At download time, the host compares block fingerprints and sends references for matches along with missing bytes. The client verifies each reconstructed 2 MiB range with SHA-256 before saving it. A mismatch triggers a new read of that range from the original.
- How much bandwidth this saves depends on what remains in the cache and which tracks FFmpeg copied. Re-encoded audio or video can require a full transfer. Replacing the source during a download stops the transfer.
- When the save picker allows direct writes, the player writes incrementally. If the picker is unavailable or the host blocks direct file access, the player collects the file as a Blob and hands it to the browser's download manager. In this mode, very large files can exceed the browser's storage limits. Check the downloads list for the actual location. Canceling the picker cancels the download.

## Controls

| Action | Shortcut while the player has focus |
| --- | --- |
| Play or pause | Space or K |
| Seek five seconds | ← or → |
| Adjust volume | ↑ or ↓ |
| Mute or unmute | M |
| Toggle full screen | F |

The audio view draws a landscape from the filename without fetching artwork. The layout adapts to split panes, portrait windows and full screen. In narrow panels, hover or keyboard-focus the speaker to reveal the volume slider.

Open the **1×** button to choose from seven playback speeds between 0.5× and 2×. Use the arrow keys to move between speeds, Enter or Space to apply, and Escape to close the menu without changing speed.

The timeline shows the current time, buffered ranges and a hover preview of the time. Video controls hide during playback. Picture in picture appears when the client supports it. The player remembers each tab's position and reloads a new render at the current time.

iOS and Android keep Paseo's native document view. They transfer the whole file and use system controls without saved position.

## How streaming works

- The plugin runs a server component alongside the daemon. It resolves the workspace through Paseo, checks the resolved path and file type, and runs local FFmpeg tools. The client pulls binary chunks through Paseo RPC. No public URL or extra Docker port is required.
- The server selects the first video track excluding cover art and the first audio track. It copies H.264, VP9 and compatible AAC-LC tracks into fragmented MP4. For MP3 files it passes through MP3 frames when the client supports them. Other video is converted with libx264, and other audio is converted to stereo AAC. These conversions use host CPU and can be lossy. The original file stays unchanged.
- Media Source Extensions append the fragments to a bounded playback window. A seek outside the buffered range releases the old session and requests an input seek with keyframe preroll. The server translates FFmpeg's per-track edit lists into fragment decode times to preserve the source timeline.
- The server limits concurrent sessions to 12 and reclaims inactive sessions after 90 seconds. Decoder support varies. A file needs a duration that ffprobe can read. Raw AAC and variable bitrate audio can have an estimated duration until playback reaches the end.

## Development

Use Node 22.18 or later. The media integration tests need FFmpeg with libx264 and ffprobe.

```sh
npm ci --ignore-scripts
npm run check
paseo plugin install "$PWD"
paseo plugin reload video-player
```

The checks cover types, mobile boundaries, package contents, path validation, fragmented MP4 parsing, seeking, cleanup, download integrity, cache eviction, cancellation and file replacement. Media integration tests are skipped if the FFmpeg tools are absent.

For a manual check, start a large MP4, jump to 90% before it buffers, then jump back. Confirm that the old stream stops and the new picture and audio match the time. Try an MP3, reload the file in place and verify that the position is retained. Download each file after seeking and compare its SHA-256 with the original. Test a host without FFmpeg to check that the full-file fallback requires a click and that saving an already loaded original makes no second transfer.

## Release

Bump the version in a PR with `npm version minor --no-git-tag-version`. After merging, tag the corresponding commit with `v` followed by the package version. The [release workflow](.github/workflows/release.yml) checks the version, packs the plugin and publishes a GitHub release. A tag such as `v0.2.0-beta.1` creates a prerelease.

## License

MIT. Based on [Prithpal Sooriya's video player](https://github.com/Prithpal-Sooriya/paseo-plugin-video-player).
