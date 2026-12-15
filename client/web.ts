import type { PluginFile } from "@getpaseo/plugin/client";
import { isAudio } from "../shared/formats";
import { Playback, type PlaybackApi } from "./playback";
import { css } from "./style";
import { saveOriginal } from "./download";

const paths = {
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  cancel: '<path d="m6 6 12 12M6 18 18 6"/>',
  play: '<path fill="currentColor" d="M6 4 20 12 6 20Z"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  exit: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" fill="currentColor" stroke="none" rx="1"/>',
  back: '<path d="M4 10a8 8 0 1 1 1.4 7M4 4v6h6M14 9h-3v3h2a2 2 0 0 1 0 4h-2" />',
  forward: '<path d="M20 10a8 8 0 1 0-1.4 7M20 4v6h-6M13 9h-3v3h2a2 2 0 0 1 0 4h-2"/>',
  audio: '<path d="M2 10v4m5-8v12m5-15v18m5-15v12m5-8v4" stroke-width="2.4"/>',
  video:
    '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path fill="currentColor" d="m10 9 5 3-5 3Z"/>',
  live: '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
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
  // Only fixed strings and icons are templated. File and error text always use textContent.
  root.innerHTML = `
    <style>${css}</style>
    <section class="player ${audio ? "audio" : ""}" tabindex="0" aria-label="${t("Media player", "媒体播放器")}">
      <div class="stage">
        ${
          audio
            ? `<audio></audio>
          <div class="album"><div class="disc">${icon("audio")}</div>
          <div class="title"></div><div class="detail"></div></div>`
            : '<video playsinline data-testid="video-player-element"></video>'
        }
        ${button("play", play, "large")}<div class="spinner" role="status" aria-label="${t("Loading", "加载中")}"></div>
      </div>
      <header>${icon(audio ? "audio" : "video")}<span class="name"></span><span class="info"></span>
      <div class="mode">${icon("live")}<span></span></div></header>
      <div class="transfer">
        <button type="button" class="download" title="${downloadLabel}" aria-label="${downloadLabel}">
          ${icon("download")}<span>${t("Download", "下载")}</span>
        </button>
        <div role="status" aria-live="polite" hidden></div>
      </div>
      <div class="controls">
        <div class="scrub">
          <div class="rail"><div class="buffered"></div><div class="progress"></div></div>
          <input class="timeline" type="range" min="0" max="10000" value="0" aria-label="${t("Seek", "进度")}">
          <output hidden></output>
        </div>
        <div class="row">
          ${button("play", play)}
          ${button("back", t("Back 5 seconds", "后退 5 秒"), "back skip")}
          ${button("forward", t("Forward 5 seconds", "前进 5 秒"), "forward skip")}
          <div class="stamp"><span class="now"></span><span class="divider">/</span><span class="total"></span></div>
          <div class="spacer"></div>
          <div class="volume">${button("sound", t("Mute", "静音"))}
            <input type="range" min="0" max="1" step="0.01" value="1" aria-label="${t("Volume", "音量")}"></div>
          <select aria-label="${t("Speed", "倍速")}" title="${t("Speed", "倍速")}">
            ${[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => `<option value="${v}" ${v === 1 ? "selected" : ""}>${v}×</option>`).join("")}
          </select>
          ${button("pip", t("Picture in picture", "画中画"))}
          ${button("full", fullscreen)}
        </div>
      </div>
      <div class="problem" role="alert" hidden>
        <strong></strong><p></p><div>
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
  const album = get(".detail");
  const title = get(".title");
  const video = media instanceof HTMLVideoElement ? media : null;
  const player = new Playback(media, api, render, position);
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
      const saved = result.disk ? t("Saved", "已保存") : t("Sent to browser", "已交给浏览器保存");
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
    get(".name").textContent = file.name;
    get(".info").textContent = bytes(file.size);
    if (audio) {
      title.textContent = file.name.replace(/\.[^.]+$/, "");
      album.textContent = file.extension.toUpperCase() + "  ·  " + bytes(file.size);
    }
    get(".local").textContent = t("Load full file", "加载完整文件") + " (" + bytes(file.size) + ")";
  }
  function render() {
    const duration = player.duration;
    const time = dragging ? (seek.valueAsNumber * duration) / 10000 : player.time;
    el.classList.toggle("running", player.playing);
    el.classList.toggle("loading", player.loading);
    el.classList.toggle("failed", !!player.error);
    if (!player.playing || player.loading) el.classList.remove("idle");
    get(".problem").hidden = !player.error;
    if (player.error) {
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
  get(".pip").hidden =
    !video || !document.pictureInPictureEnabled || !video.requestPictureInPicture;
  get(".pip").onclick = () => {
    if (!video) return;
    if (root.pictureInPictureElement === video)
      void document.exitPictureInPicture().catch(() => {});
    else void video.requestPictureInPicture().catch(() => {});
  };
  function toggleMute() {
    if (media.volume === 0) {
      media.volume = 1;
      media.muted = false;
    } else media.muted = !media.muted;
  }
  el.onpointermove = el.onpointerdown = show;
  el.addEventListener("focusin", show);
  get(".stage").onclick = () => {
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
  const speed = get<HTMLSelectElement>("select");
  speed.onchange = () => {
    media.playbackRate = player.rate = Number(speed.value);
    el.focus();
  };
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
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === speed || player.error) return;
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
  const unwatch = file.watch((event) => {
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
