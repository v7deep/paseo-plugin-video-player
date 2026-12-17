import type { PluginFile } from "@getpaseo/plugin/client";
import { isAudio } from "../shared/formats";
import { Playback, type PlaybackApi } from "./playback";
import { paintCover } from "./cover";
import { mountSpeedMenu } from "./speed";
import { css } from "./style";
import { saveOriginal } from "./download";

const paths = {
  speed:
    '<path d="M3.7 17a9.5 9.5 0 1 1 16.6 0M12 13l4-5M5.6 9l1 .7M12 5v1.4"/><circle cx="12" cy="13" r="1.25" fill="currentColor"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  cancel: '<path d="m6 6 12 12M6 18 18 6"/>',
  play: '<path fill="currentColor" stroke="none" d="M5.8 4.8c0-1.5 1.6-2.4 2.9-1.6l11.1 7.1a2 2 0 0 1 0 3.4L8.7 20.8c-1.3.8-2.9-.1-2.9-1.6z"/>',
  pause: '<path stroke-width="4.6" d="M7.5 5.5v13M16.5 5.5v13"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  exit: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" fill="currentColor" stroke="none" rx="1"/>',
  back: '<path d="M8 1.7 4.3 5.6 8 9.3M4.8 5.6h7.7A8.1 8.1 0 1 1 4.6 15"/><path stroke-width="1.6" d="M14.2 10.5h-3.5l-.3 2.9c5.3-1.7 4.9 5.2-.1 3.3"/>',
  forward:
    '<path d="m16 1.7 3.7 3.9L16 9.3m3.2-3.7h-7.7a8.1 8.1 0 1 0 7.9 9.4"/><path stroke-width="1.6" d="M13.3 10.5H9.8l-.3 2.9c5.3-1.7 4.9 5.2-.1 3.3"/>',
  warning: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4v-.4"/>',
};
function icon(key: keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[key]}</svg>`;
}

function clock(value: number) {
  const s = Number.isFinite(value) ? Math.floor(Math.max(value + 0.00001, 0)) : 0;
  const pair = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  return (hours ? hours + ":" : "") + pair(Math.floor(s / 60) % 60) + ":" + pair(s % 60);
}

function bytes(n: number) {
  if (n < 1024) return n + " B";
  const unit = Math.min(3, Math.floor(Math.log(n) / Math.log(1024)));
  return (n / 1024 ** unit).toFixed(1) + " " + ["B", "KB", "MB", "GB"][unit];
}

export function mountPlayer(
  parent: HTMLElement,
  file: PluginFile,
  position: number,
  api: PlaybackApi,
) {
  const audio = isAudio(file.extension);
  const zh = /^zh/i.test(navigator.language);
  const t = (en: string, cn: string) => (zh ? cn : en);
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  const button = (name: keyof typeof paths, label: string, cls = name as string) =>
    `<button class="${cls}" title="${label}" aria-label="${label}" type="button">${icon(name)}</button>`;
  const play = t("Play", "播放");
  const downloadLabel = t("Download original", "下载原文件");
  const fullscreen = t("Full screen", "全屏");
  const fullButton = button("full", fullscreen);
  const speedLabel = t("Playback speed", "播放速度");
  // Only fixed strings and icons are templated. File and error text always use textContent.
  root.innerHTML = `
    <style>${css}</style>
    <section class="player ${audio ? "audio" : ""}" tabindex="0" aria-label="${t("Media player", "媒体播放器")}">
      <div class="stage">
        ${audio ? "<audio></audio>" : '<video playsinline data-testid="video-player-element"></video>' + button("play", play, "large")}
        <div class="spinner" role="status" aria-label="${t("Loading", "加载中")}"></div>
      </div>
      <header>
        <div class="identity">
          ${audio ? "" : '<div class="name"></div>'}
          <div class="meta">
            <div class="mode"><i aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i><span></span></div>
            ${audio ? "" : '<span class="resolution" hidden></span><span class="info"></span>'}
          </div>
        </div>
        <div class="transfer">
          <button type="button" class="download" title="${downloadLabel}" aria-label="${downloadLabel}">
            ${icon("download")}<span>${t("Download", "下载")}</span>
          </button>
          <div role="status" aria-live="polite" hidden></div>
        </div>
        ${audio ? fullButton : ""}
      </header>
      <div class="controls">
        ${
          audio
            ? `<div class="album">
          <div class="art" aria-hidden="true"><canvas></canvas></div>
          <div class="track"><div class="title"></div><div class="detail"><span class="format"></span><span class="info"></span></div></div>
        </div>`
            : ""
        }
        <div class="scrub">
          <div class="rail"><div class="buffered"></div><div class="progress"></div></div>
          <input class="timeline" type="range" min="0" max="10000" value="0" aria-label="${t("Seek", "进度")}">
          <output hidden></output>
        </div>
        <div class="leading">
          <div class="stamp"><span class="now"></span><span class="divider">/</span><span class="total"></span></div>
          <div class="volume">${button("sound", t("Mute", "静音"))}
            <div class="level"><input type="range" min="0" max="1" step="0.01" value="1" aria-label="${t("Volume", "音量")}"></div>
          </div>
        </div>
        <div class="transport">
          ${button("back", t("Back 5 seconds", "后退 5 秒"), "back skip")}
          ${button("play", play)}
          ${button("forward", t("Forward 5 seconds", "前进 5 秒"), "forward skip")}
        </div>
        <div class="tools">
          <div class="speed-picker">
            <button class="speed" type="button" aria-haspopup="menu" aria-controls="speed-menu" aria-expanded="false"></button>
            <div id="speed-menu" role="menu" aria-label="${speedLabel}" hidden>
              <div class="speed-heading" aria-hidden="true">${icon("speed")}${speedLabel}</div>
            </div>
          </div>
          ${audio ? "" : button("pip", t("Picture in picture", "画中画")) + fullButton}
        </div>
      </div>
      <div class="problem" role="alert" hidden>
        ${icon("warning")}<strong></strong><p></p><div>
          <button class="retry">${t("Retry", "重试")}</button>
          <button class="local"></button>
        </div>
      </div>
    </section>`;
  parent.appendChild(host);
  const get = <E extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector<E>(selector)!;
  const el = get(".player");
  const media = get<HTMLMediaElement>("video,audio");
  const controls = get(".controls");
  const seek = get<HTMLInputElement>(".timeline");
  const volume = get<HTMLInputElement>(".volume input");
  const tip = get("output");
  const title = get(audio ? ".title" : ".name");
  const resolution = root.querySelector<HTMLElement>(".resolution");
  const cover = root.querySelector<HTMLCanvasElement>("canvas");
  const video = media instanceof HTMLVideoElement ? media : null;
  const player = new Playback(media, api, render, position);
  const speed = mountSpeedMenu(get(".speed-picker"), speedLabel, t("Normal", "正常"), (rate) => {
    media.playbackRate = player.rate = rate;
  });
  let dragging = false;
  let idle: ReturnType<typeof setTimeout>;
  let reload: ReturnType<typeof setTimeout>;
  let previousBuffer = "";
  const transfer = get(".transfer");
  const download = get<HTMLButtonElement>(".download");
  const status = get(".transfer [role=status]");
  let task: AbortController | undefined;
  let messageTimer: ReturnType<typeof setTimeout>;

  function message(text: string) {
    clearTimeout(messageTimer);
    status.textContent = text;
    status.hidden = !text;
    if (text)
      messageTimer = setTimeout(() => {
        status.hidden = true;
      }, 5000);
  }

  function setDownloading(active: boolean) {
    transfer.classList.toggle("active", active);
    download.title = active ? t("Cancel download", "取消下载") : downloadLabel;
    download.setAttribute("aria-label", download.title);
    download.innerHTML =
      icon(active ? "cancel" : "download") +
      `<span>${active ? "0%" : t("Download", "下载")}</span>`;
  }

  function cancel(reason: string) {
    if (!task) return;
    task.abort();
    task = undefined;
    setDownloading(false);
    message(reason);
  }

  download.onclick = async () => {
    if (task) {
      cancel(t("Download canceled", "已取消下载"));
      return;
    }
    message("");
    const current = new AbortController();
    task = current;
    setDownloading(true);
    try {
      const result = await saveOriginal(
        file,
        api,
        player.cache,
        player.originalUrl,
        current.signal,
        (done, size) => {
          if (current === task)
            get(".download span").textContent = Math.floor((100 * done) / size) + "%";
        },
      );
      if (task !== current) return;
      const saved = result.fallback
        ? t("Switched to browser download. Check Downloads.", "已改用浏览器下载，请查看下载列表")
        : result.disk
          ? t("Saved", "已保存")
          : t("Sent to browser", "已交给浏览器保存");
      message(saved + (result.reused ? t(" · Reused ", " · 已复用 ") + bytes(result.reused) : ""));
    } catch (error) {
      if (task !== current) return;
      if (error instanceof Error && error.name === "AbortError")
        message(t("Download canceled", "已取消下载"));
      else
        message(
          t("Download failed. Retry. ", "下载失败，请重试。") +
            (error instanceof Error ? error.message : ""),
        );
    } finally {
      if (task === current) {
        task = undefined;
        setDownloading(false);
        show();
      }
    }
  };

  function label(key: string, image: keyof typeof paths, description: string) {
    const b = get("." + key);
    if (b.title === description) return;
    b.title = description;
    b.setAttribute("aria-label", description);
    b.innerHTML = icon(image);
  }
  function describe() {
    title.title = file.name;
    title.textContent = audio ? file.name.replace(/\.[^.]+$/, "") : file.name;
    get(".info").textContent = bytes(file.size);
    if (audio) get(".format").textContent = file.extension.toUpperCase();
    get(".local").textContent = t("Load full file", "加载完整文件") + " (" + bytes(file.size) + ")";
  }
  function render() {
    const duration = player.duration;
    const time = dragging ? (seek.valueAsNumber * duration) / 10000 : player.time;
    el.classList.toggle("running", player.playing);
    el.classList.toggle("loading", player.loading);
    el.classList.toggle("failed", !!player.error);
    if (!player.playing || player.loading) el.classList.remove("idle");
    if (controls.inert !== !!player.error) controls.inert = !!player.error;
    get(".problem").hidden = !player.error;
    if (player.error) {
      speed.close();
      get(".problem strong").textContent = player.local
        ? t("Playback failed", "播放失败")
        : t("Streaming unavailable", "暂时无法流式播放");
      get(".problem p").textContent = player.error;
      get(".local").hidden = player.local;
    }
    get(".mode span").textContent = player.local
      ? t("Full file", "完整文件")
      : t("Streaming", "流式播放");
    label("play", player.playing ? "pause" : "play", player.playing ? t("Pause", "暂停") : play);
    const muted = media.muted || !media.volume;
    label("sound", muted ? "mute" : "sound", muted ? t("Unmute", "取消静音") : t("Mute", "静音"));
    volume.valueAsNumber = muted ? 0 : media.volume;
    volume.style.setProperty("--level", volume.valueAsNumber * 100 + "%");
    get(".now").textContent = clock(time);
    get(".total").textContent = clock(duration);
    seek.disabled = !duration;
    if (!dragging) seek.value = String(duration ? (time * 10000) / duration : 0);
    seek.setAttribute("aria-valuetext", clock(time) + " / " + clock(duration));
    get(".progress").style.width = seek.valueAsNumber / 100 + "%";
    let buffered = "";
    for (let i = 0; duration && i < media.buffered.length; i++) {
      const left = (100 * media.buffered.start(i)) / duration;
      const right = Math.min(100, (100 * media.buffered.end(i)) / duration);
      buffered += `<i style="left:${left}%;width:${right - left}%"></i>`;
    }
    if (buffered !== previousBuffer) {
      get(".buffered").innerHTML = buffered;
      previousBuffer = buffered;
    }
  }

  function show() {
    el.classList.remove("idle");
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (
        player.playing &&
        !player.loading &&
        !dragging &&
        !speed.expanded &&
        !transfer.matches(":hover") &&
        !download.matches(":focus-visible") &&
        !controls.matches(":hover") &&
        !controls.querySelector(":focus-visible")
      )
        el.classList.add("idle");
    }, 2300);
  }
  function toggleFull() {
    if (root.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else if (document.fullscreenEnabled) void el.requestFullscreen().catch(() => {});
  }
  get(".full").hidden = !document.fullscreenEnabled;
  el.onfullscreenchange = () => {
    label(
      "full",
      root.fullscreenElement ? "exit" : "full",
      root.fullscreenElement ? t("Exit full screen", "退出全屏") : fullscreen,
    );
    show();
  };
  get(".full").onclick = toggleFull;
  if (video && resolution) {
    video.onresize = () => {
      resolution.hidden = !video.videoWidth;
      resolution.textContent = video.videoWidth + " × " + video.videoHeight;
    };
    get(".pip").hidden = !document.pictureInPictureEnabled || !video.requestPictureInPicture;
    get(".pip").onclick = () => {
      if (root.pictureInPictureElement === video)
        void document.exitPictureInPicture().catch(() => {});
      else void video.requestPictureInPicture().catch(() => {});
    };
  }
  function toggleMute() {
    if (media.volume === 0) {
      media.volume = 1;
      media.muted = false;
    } else media.muted = !media.muted;
  }
  el.onpointermove = el.onpointerdown = show;
  el.addEventListener("focusin", show);
  el.addEventListener("focusout", show);
  title.onclick = get(".stage").onclick = () => {
    el.focus();
    player.toggle();
  };
  get(".play").onclick = () => player.toggle();
  get(".back").onclick = () => player.seek(player.time - 5);
  get(".forward").onclick = () => player.seek(player.time + 5);
  get(".sound").onclick = toggleMute;
  get(".retry").onclick = () => player.start(player.time);
  get(".local").onclick = () => player.start(player.time, true);
  volume.oninput = () => {
    media.volume = volume.valueAsNumber;
    media.muted = false;
  };
  media.onvolumechange = media.onprogress = render;
  media.onplaying = show;
  seek.oninput = () => {
    dragging = true;
    render();
  };
  seek.onchange = () => {
    dragging = false;
    player.seek((seek.valueAsNumber * player.duration) / 10000);
    show();
  };
  seek.onpointercancel = () => {
    dragging = false;
    render();
  };
  seek.onpointermove = (e) => {
    const rect = seek.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    tip.textContent = clock((player.duration * x) / rect.width);
    tip.style.left = Math.max(32, Math.min(rect.width - 32, x)) + "px";
    tip.hidden = !player.duration;
  };
  seek.onpointerleave = () => {
    tip.hidden = true;
  };
  el.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || player.error) return;
    if (e.target instanceof HTMLButtonElement && e.key === " ") return;
    if (e.target === volume && e.key.startsWith("Arrow")) return;
    switch (e.key.toLowerCase()) {
      case " ":
      case "k":
        player.toggle();
        break;
      case "m":
        toggleMute();
        break;
      case "f":
        toggleFull();
        break;
      case "arrowleft":
        player.seek(player.time - 5);
        break;
      case "arrowright":
        player.seek(player.time + 5);
        break;
      case "arrowup":
      case "arrowdown":
        media.muted = false;
        media.volume = Math.min(
          1,
          Math.max(0, media.volume + (e.key === "ArrowUp" ? 0.05 : -0.05)),
        );
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    show();
  };

  describe();
  player.start(position);
  const frame = cover
    ? requestAnimationFrame(() => {
        const glow = paintCover(cover, file.name);
        if (glow) el.style.setProperty("--glow", glow);
      })
    : undefined;
  const unwatch = file.watch((event) => {
    speed.close();
    clearTimeout(reload);
    cancel(t("The file changed. Download again.", "文件已更新，请重新下载。"));
    player.cache.clear();
    player.originalUrl = undefined;
    download.disabled = true;
    if (event.type === "deleted") {
      player.fail(new Error(t("File deleted.", "文件已删除。")));
      return;
    }
    reload = setTimeout(() => {
      download.disabled = false;
      describe();
      player.start(player.time, player.local, player.playing);
    }, 350);
  });
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    speed.close();
    clearTimeout(reload);
    clearTimeout(idle);
    cancel("");
    clearTimeout(messageTimer);
    player.cache.clear();
    unwatch();
    player.destroy();
    host.remove();
  };
}
