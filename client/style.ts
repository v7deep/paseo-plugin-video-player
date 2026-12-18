// Scoped to the player's shadow root. Measure the player itself so that
// container queries also respond to fullscreen and split-pane resizing.
export const css = `
:host { position:absolute; inset:0; display:block; overflow:hidden; color-scheme:dark }
* { box-sizing:border-box }
[hidden] { display:none!important }
.player {
  --mint:#4ae3c1; --secondary:#b2bfc3; --pad:clamp(14px,3.6cqw,38px);
  position:absolute; inset:0; overflow:hidden; container-type:size; isolation:isolate;
  color:#f6f9fa; background:#050607; font:14px/1.4 Inter,system-ui,sans-serif;
  font-variant-numeric:tabular-nums; outline:0; user-select:none; -webkit-user-select:none;
}
.player:fullscreen { width:100vw; height:100vh }
video,.stage { position:absolute; inset:0; width:100%; height:100%; object-fit:contain }
.stage { display:grid; place-items:center }
button {
  display:grid; place-items:center; flex-shrink:0; color:inherit; font:inherit;
  width:36px; height:36px; border:0; border-radius:50%; padding:0; cursor:pointer;
  background:transparent; transition:background .16s, color .16s, transform .16s;
}
svg { width:21px; height:21px; fill:none; stroke:currentColor; stroke-width:1.8;
  stroke-linecap:round; stroke-linejoin:round; flex:none }
button:hover { background:#ffffff21; color:white }
button:active { transform:scale(.94) }
button:focus-visible,input:focus-visible { outline:2px solid var(--mint); outline-offset:3px }
button:disabled { opacity:.45; cursor:default }
header,.controls { position:absolute; inset-inline:0; z-index:2; transition:opacity .22s, transform .22s }
header,.meta,.mode,.detail,.stamp,.leading,.volume,.transport,.tools,.download {
  display:flex; align-items:center;
}
header {
  z-index:3; top:0; align-items:flex-start; gap:12px; padding:clamp(14px,4.6cqh,32px) var(--pad) 42px;
  background:linear-gradient(#030708c9,transparent); pointer-events:none;
}
header button,.name,.title { pointer-events:auto }
.identity { min-width:0; margin-right:auto; text-shadow:0 1px 8px #0007 }
.name { font-size:clamp(15px,2.1cqw,20px); font-weight:600; letter-spacing:-.018em;
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-bottom:5px }
.detail,.meta { gap:10px; white-space:nowrap; font-size:12px; font-weight:500; color:#e3e7e9 }
.meta>span,.detail>span+span { display:flex; gap:inherit; align-items:center }
.meta>span::before,.detail>span+span::before { content:""; width:3px; height:3px; background:currentColor; opacity:.65; border-radius:50% }
.mode { gap:8px; min-width:0 }
.mode i { display:flex; gap:2px; align-items:center; height:20px; color:var(--mint) }
.mode b { width:2px; height:6px; border-radius:1px; background:currentColor }
.mode b:nth-child(2) { height:13px; animation-delay:-.55s }
.mode b:nth-child(3) { height:17px; animation-delay:-.2s }
.mode b:nth-child(4) { height:10px; animation-delay:-.7s }
.mode b:nth-child(5) { animation-delay:-.35s }
.running:not(.loading) .mode b { animation-name:pulse; animation-duration:.8s; animation-iteration-count:infinite; animation-direction:alternate }
@keyframes pulse { from { transform:scaleY(.42) } to { transform:scaleY(1.18) } }

.transfer { position:relative; flex:none; pointer-events:auto }
.download,.large { background:#0d141a8c; backdrop-filter:blur(16px); border:1px solid #fff3 }
.download { justify-content:center; gap:8px; width:auto; height:36px; padding:0 16px; border-radius:20px;
  font-size:13px; font-weight:550; font-variant-numeric:tabular-nums; }
.download svg { width:17px; height:17px }
.download:hover { background:#303b40db; border-color:#ffffff50 }
.transfer.active .download { color:#87ffe4; border-color:#4ae3c177; background:#10332ee6 }
.transfer [role=status] { position:absolute; right:0; top:calc(100% + 9px); background:#101c20f5;
  box-shadow:0 10px 26px #0003; border:1px solid #ffffff20; padding:10px 15px;
  width:max-content; max-width:min(88cqw,360px); border-radius:12px; font-size:12px; overflow-wrap:anywhere }
.audio .transfer [role=status] { max-width:min(78cqw - 30px,360px) }

/* Shared transport and seek controls */
.scrub { grid-area:seek; position:relative; display:grid; align-items:center; height:24px; min-width:0 }
.rail,.rail>div,.rail i { position:absolute; inset-inline:0; height:4px; border-radius:4px }
.rail { background:#ffffff36; transition:height .15s }
.rail>div,.rail i { height:100% }
.buffered i { background:#ffffff52 }
.progress { background:var(--mint); width:0 }
.progress::after { content:""; position:absolute; top:50%; right:0; width:11px; height:11px;
  transform:translate(50%,-50%); border-radius:50%; background:#fff;
  box-shadow:0 1px 5px #0005; transition:box-shadow .18s }
.scrub:is(:hover,:focus-within) .rail { height:6px }
.scrub:is(:hover,:focus-within) .progress::after { box-shadow:0 0 0 5px #4ae3c13d,0 1px 5px #0006 }
input { cursor:pointer; margin:0; accent-color:var(--mint) }
.timeline { width:100%; height:100%; min-width:0; opacity:0; z-index:1; touch-action:none }
.scrub:has(:focus-visible) .rail { outline:1px solid white; outline-offset:4px }
output { position:absolute; bottom:28px; padding:5px 10px; font-size:12px; font-weight:550;
  border:1px solid #fff2; border-radius:8px; background:#101418ed; transform:translateX(-50%); pointer-events:none }
.stamp { grid-area:time; gap:8px; white-space:nowrap; font-size:13px; font-weight:500 }
.total,.divider { color:var(--secondary) }
.volume { grid-area:sound; position:relative; justify-self:start }
.level { display:flex; align-items:center; position:absolute; bottom:100%; left:-7px; z-index:2;
  height:38px; padding:0 14px; background:#202c33; border:1px solid #fff2; border-radius:12px;
  box-shadow:0 4px 14px #0005; opacity:0; pointer-events:none; transition:opacity .14s }
.volume:is(:hover,:has(:focus-visible)) .level { opacity:1; pointer-events:auto }
@container (width >= 720px) {
  .player:not(.audio) .level { position:static; height:30px; padding:0 6px 0 2px;
    background:none; border:none; box-shadow:none; opacity:1; pointer-events:auto }
}
.level input { appearance:none; width:70px; height:18px; border-radius:6px;
  background:linear-gradient(to right, currentColor var(--level),#ffffff42 var(--level)) center/100% 3px no-repeat;
  color:#f4f7f7 }
.level input::-webkit-slider-thumb { appearance:none; width:10px; height:10px; border-radius:50%; background:white }
.level input::-moz-range-thumb { width:10px; height:10px; border:none; border-radius:50%; background:white }
.transport { grid-area:transport; justify-self:center; gap:13px }
.tools { grid-area:tools; justify-self:end; gap:8px; position:relative }
.play,.play:hover { background:#f5f9f9; color:#0b171a; width:40px; height:40px }
.play:hover,.large:hover { transform:scale(1.06) }
.play:active,.large:active { transform:scale(.96) }
.skip svg { width:23px; height:23px }

/* Playback speed */
.speed { font-size:13px; font-weight:600; background:#ffffff12; height:29px; width:52px; border-radius:16px }
.speed:hover { background:#ffffff22 }
.speed[aria-expanded=true] { color:var(--mint); background:#4ae3c11f; box-shadow:inset 0 0 0 1px #4ae3c147 }
.controls:has(.speed[aria-expanded=true]) { z-index:4 }
.player:has(.speed[aria-expanded=true]) :is(.stage,.title,.name) { pointer-events:none }
#speed-menu {
  position:absolute; right:0; bottom:calc(100% + 46px); z-index:3; width:min(280px,84cqw);
  display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:6px; padding:12px;
  background:linear-gradient(115deg,#1a222bf5,#10151df5); backdrop-filter:blur(20px);
  border:1px solid #ffffff21; border-radius:16px; box-shadow:0 10px 32px #0006;
  transform-origin:75% bottom; animation:reveal .14s ease-out;
}
@keyframes reveal { from { opacity:0; transform:translateY(4px) scale(.98) } }
.speed-heading { display:flex; align-items:center; gap:7px; grid-column:1/-1;
  margin:1px 3px 5px; font-size:13px; font-weight:550; color:#e4ebee }
.speed-heading svg { color:var(--mint); width:18px; height:18px }
#speed-menu button { width:100%; height:34px; border-radius:9px; background:#ffffff0d;
  font-size:13px; font-weight:550; color:#d9e1e6; white-space:nowrap }
#speed-menu .normal { grid-column:span 2 }
#speed-menu button:hover { color:white; background:#ffffff20 }
#speed-menu button[aria-checked=true] { background:var(--mint); color:#052921; font-weight:650 }
#speed-menu button:focus-visible { outline-offset:1px }
.audio #speed-menu { bottom:calc(100% + 15px) }
@container (height < 255px) {
  #speed-menu { bottom:calc(100% + 28px); padding:9px }
  .speed-heading { display:none }
}
@container (height < 180px) {
  #speed-menu,.audio #speed-menu { bottom:calc(100% + 6px); padding:6px; gap:4px; max-height:calc(100cqh - 68px); overflow:auto }
  #speed-menu button { height:28px }
}
@container (width < 310px) {
  #speed-menu { padding:7px; gap:4px; border-radius:12px }
  #speed-menu button { font-size:11px; border-radius:7px }
}

/* Video */
.large { position:relative; width:70px; height:70px; box-shadow:0 6px 28px #0002 }
.large:hover { background:#10181db8 }
.large svg { width:31px; height:31px; margin-left:2px }
.running .large,.loading .large,.failed .large { display:none }
.player:not(.audio) .controls {
  display:grid; grid-template-columns:1fr auto 1fr; grid-template-areas:"seek seek seek" "left transport tools";
  align-items:center; row-gap:3px; margin:auto; width:calc(100% - 2 * var(--pad)); max-width:1080px;
  bottom:clamp(14px,4cqh,36px); padding:5px 19px 13px; border-radius:19px; border:1px solid #ffffff20;
  box-shadow:0 8px 24px #0003; background:linear-gradient(120deg,#13191fde,#0c1016d9); backdrop-filter:blur(20px);
}
.leading { grid-area:left; gap:16px }
.idle:not(.audio):not(.failed) { cursor:none }
.idle:not(.audio):not(.failed) .controls,
.idle:not(.audio):not(.failed) header:not(:has(.active,[role=status]:not([hidden]))) {
  opacity:0; pointer-events:none; transform:translateY(5px);
}
.idle:not(.audio) header:not(:has(.active,[role=status]:not([hidden]))) * { pointer-events:none }

/* Audio */
.audio { background:
  radial-gradient(ellipse 62% 96% at 21% 25%,var(--glow,#29535c88),transparent 84%),
  radial-gradient(ellipse 60% 70% at 63% 105%,#253d424f,transparent),
  linear-gradient(128deg,#0e1925,#0b1218 66%,#0b1015) }
.audio header { background:none; padding-bottom:0; align-items:center }
.audio .meta { font-size:13px; color:#d2e0e3 }
.audio .mode { gap:10px }
.audio .mode i { transform:scale(1.14) }
.audio .transfer:not(.active) .download { background:#ffffff0a; border-color:#ffffff26 }
.audio .transfer:not(.active) .download:hover { background:#ffffff1a }
.audio .controls {
  --cover:min(34cqw,62cqh,390px);
  display:grid; align-content:center; align-items:center; width:min(85cqw,1000px); margin:auto;
  top:calc(42px + 3cqh); bottom:4cqh; pointer-events:none;
  grid-template-columns:var(--cover) min(6cqw,76px) 1fr auto 1fr;
  grid-template-areas:"art . track track track" "art . seek seek seek" "art . time time time" "art . sound transport tools";
}
.audio :is(.scrub,.transport,.volume,.tools) { pointer-events:auto }
.audio .leading,.album { display:contents }
.art { grid-area:art; width:100%; height:0; position:relative }
.art canvas { position:absolute; width:100%; aspect-ratio:1; top:50%; transform:translateY(-50%);
  border-radius:clamp(12px,2cqw,22px); box-shadow:0 22px 48px #01091170,0 0 0 1px #ffffff17 }
.track { grid-area:track; min-width:0; margin-bottom:clamp(16px,6.5cqh,48px) }
.title { font-size:clamp(24px,4cqw,45px); font-weight:650; letter-spacing:-.038em;
  line-height:1.2; overflow-wrap:anywhere; overflow:hidden; display:-webkit-box;
  -webkit-box-orient:vertical; -webkit-line-clamp:2 }
.detail { margin-top:12px; color:var(--secondary); gap:11px; font-size:13px }
.format { letter-spacing:.065em; font-weight:600 }
.audio .stamp { justify-content:space-between; font-size:12px; color:var(--secondary); margin:1px 0 clamp(14px,5.4cqh,40px) }
.audio .now { color:#ecf5f6 }
.audio .divider { display:none }
.audio .transport { gap:clamp(9px,2.5cqw,26px) }
.audio .play { width:clamp(50px,7.2cqw,72px); height:clamp(50px,7.2cqw,72px);
  background:var(--mint); box-shadow:0 6px 25px #14d8b821 }
.audio .play:hover { background:#7df2d7 }
.audio .play svg { width:46%; height:46% }
.audio .skip svg { width:25px; height:25px }
.audio .sound { margin-left:-7px }

/* Buffering, failure and retry */
.spinner { display:none; position:absolute; inset:0; margin:auto; width:34px; height:34px;
  border:3px solid #ffffff38; border-top-color:var(--mint); border-radius:50%; animation:rotate .9s linear infinite }
.loading .spinner { display:block }
.audio .spinner { display:none }
.audio.loading .mode i { width:18px; height:18px; border:2px solid #ffffff38; border-top-color:var(--mint);
  border-radius:50%; animation:rotate .9s linear infinite }
.audio.loading .mode b { display:none }
@keyframes rotate { to { transform:rotate(360deg) } }
.failed .controls,.failed .stage,.failed .mode { visibility:hidden }
.failed header { background:none }
.failed .meta { display:none }
.problem { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center;
  text-align:center; padding:68px 16px 20px; overflow:auto; background:#0e171e }
.problem svg { margin-top:auto; width:32px; height:32px; color:#a6b7c0; margin-bottom:12px }
.problem strong { font-size:17px }
.problem p { color:var(--secondary); max-width:380px; overflow-wrap:anywhere; margin:8px auto 18px; user-select:text }
.problem div { display:flex; flex-wrap:wrap; gap:10px; justify-content:center; margin-bottom:auto }
.problem button { font-size:13px; font-weight:550; width:auto; padding-inline:16px; border-radius:20px; background:#ffffff12 }
.problem .retry { background:var(--mint); color:#05241e }

/* Split panes, portrait layouts and compact previews */
@container (width < 720px) {
  .tools { gap:3px }
  .leading { gap:7px }
  .transport { gap:7px }
  .audio .controls { width:90cqw; --cover:min(34cqw,62cqh) }
}
@container (width < 570px) {
  .meta .resolution,.meta .info { display:none }
  .player:not(.audio) .controls { padding:2px 13px 10px; row-gap:1px }
  .player:not(.audio) .transport { gap:1px }
  .player:not(.audio) .play { height:36px; width:36px }
  .stamp { font-size:12px; gap:5px }
  .leading { gap:2px }
  .large { height:56px; width:56px }
  .audio .tools .speed { width:44px }
}
@container (width < 495px) { .pip { display:none } }
@container (width < 460px) {
  header { gap:7px }
  .transfer:not(.active) .download span { display:none }
  .download { padding:0; width:36px }
  .active .download { width:auto; padding:0 9px }
  .player:not(.audio) .controls { width:100%; bottom:0; border:0; border-radius:0;
    background:linear-gradient(transparent,#03060ac9 43%,#03060aeb); box-shadow:none;
    backdrop-filter:none; padding:18px 14px 8px; grid-template-columns:auto 1fr auto;
    grid-template-areas:"seek seek seek" "transport left tools" }
  .player:not(.audio) .play { order:-1; background:transparent; color:white; width:29px; margin-left:-6px }
  .player:not(.audio) .leading { justify-content:space-between; margin-left:5px }
  .player:not(.audio) .tools { margin-right:-6px }
  .player:not(.audio) .level { left:auto; right:-8px }
  .tools .speed { width:44px }
  .player:not(.audio) .skip { width:31px }
}
@container (width < 365px) {
  .player:not(.audio) :is(.total,.divider) { display:none }
  .player:not(.audio) .tools { gap:0 }
}
@container (width < 290px) {
  .player:not(.audio) .skip,.audio .mode span { display:none }
  .audio .tools .speed { width:36px; font-size:11px }
  .detail { font-size:11px; gap:6px }
  .audio .transport { gap:1px }
}
@container (width < 220px) {
  .player:not(.audio) .volume,.audio .tools,.audio .volume { display:none }
}
@container ((width < 580px) or (aspect-ratio < 1/1)) and (height >= 500px) {
  .audio .controls {
    --cover:min(68cqw,44cqh,100cqh - 330px,380px); width:min(84cqw,430px); top:60px; bottom:12px;
    grid-template-columns:1fr auto 1fr;
    grid-template-areas:"art art art" "track track track" "seek seek seek" "time time time" "sound transport tools";
  }
  .art { width:var(--cover); height:var(--cover); justify-self:center; margin-bottom:clamp(15px,4cqh,32px) }
  .track { margin-bottom:clamp(8px,2cqh,22px) }
  .title { font-size:clamp(21px,6cqw,34px) }
  .detail { margin-top:6px }
  .audio .stamp { margin-bottom:clamp(10px,2.5cqh,26px) }
}
@container ((width < 580px) and (height < 500px)) or (height < 310px) {
  .audio .controls {
    width:min(89cqw,660px); top:49px; bottom:8px;
    grid-template-columns:1fr auto 1fr;
    grid-template-areas:"album album album" "seek seek seek" "time time time" "sound transport tools";
  }
  .album { display:flex; grid-area:album; align-items:center; gap:15px; margin-bottom:clamp(3px,3cqh,12px); min-width:0 }
  .art { width:min(27cqh,25cqw,94px); height:min(27cqh,25cqw,94px); flex:none }
  .art canvas { border-radius:9px }
  .track { margin-bottom:0 }
  .title { font-size:clamp(17px,6cqw,23px); -webkit-line-clamp:1 }
  .detail { margin-top:5px; font-size:12px }
  .audio .stamp { margin-bottom:clamp(3px,2cqh,10px) }
  .audio .transport { gap:6px }
  .audio .play { width:44px; height:44px }
}
@container (height < 530px) {
  .title { -webkit-line-clamp:1 }
}
@container (height < 315px) {
  header { padding-block:9px 20px }
  .audio header { padding-block:8px 0 }
  .large { width:44px; height:44px }
  .large svg { width:22px; height:22px }
  .player:not(.audio) .controls { padding-block:0 6px; bottom:7px; row-gap:0 }
  .problem svg { display:none }
}
@container (height < 245px) {
  .player:not(.audio) .meta { display:none }
  .name { line-height:36px; margin:0 }
  .audio .play { width:40px; height:40px }
  .audio .stamp { font-size:11px; margin-bottom:0 }
  .album { margin:0; gap:12px }
  .art { width:46px; height:46px }
  .detail { margin-top:2px }
}
@container (height < 196px) {
  .album,.large { display:none }
  .audio .controls { top:44px; bottom:2px }
  .player:not(.audio) .controls { bottom:0; padding-block:0 3px }
  .problem { padding-top:47px }
  .problem svg { display:none }
}
@container (height < 142px) {
  .audio .stamp,.name,.audio .mode { display:none }
  .audio .controls { top:32px }
}
@media (prefers-reduced-motion:reduce) {
  * { transition:none!important }
  .mode b,#speed-menu { animation:none!important }
}
`;
