// Scoped to the player's shadow root. No host stylesheet or external fonts.
export const css = `
:host { position:absolute; inset:0; display:block; overflow:hidden; container-type:size; color-scheme:dark; }
* { box-sizing:border-box }
[hidden] { display:none!important }
.player { --mint:#36e2be; --muted:#a8b2bd; --gutter:clamp(14px,3.5cqw,34px);
  position:absolute; inset:0; overflow:hidden; color:#f3f6fa; background:#080a0d;
  font:13px/1.35 system-ui,sans-serif; outline:0; user-select:none; }
.player:fullscreen { width:100vw; height:100vh }
video,.stage { position:absolute; inset:0; width:100%; height:100%; object-fit:contain }
.stage { display:grid; place-items:center }
.audio { background:radial-gradient(ellipse at 50% 28%,#173537 0%,#101e22 35%,#0c1116 70%) }
header,.controls { position:absolute; inset-inline:0; z-index:2; transition:opacity .2s }
header,.row,.mode,.stamp,.volume { display:flex; align-items:center }
header { top:0; gap:9px; min-height:82px; padding:18px calc(var(--gutter) + 118px) 38px var(--gutter);
  background:linear-gradient(#020507d6,transparent); pointer-events:none }
.name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:550; font-size:14px }
.info { color:#c4cbd1; white-space:nowrap; font-size:12px }
.mode { margin-left:auto; gap:6px; font-size:12px; color:#cfdbdf; white-space:nowrap }
.mode svg,header>svg { color:var(--mint); width:17px; height:17px }
.audio header { background:none }
.transfer { position:absolute; z-index:4; top:12px; right:var(--gutter); transition:opacity .2s }
.download { display:flex; align-items:center; gap:6px; justify-content:center; font-size:12px; font-weight:550;
  border:1px solid #ffffff36; background:#11191cc9; padding:0 11px; border-radius:8px; color:#f4f9f8 }
.download:hover { background:#1d3938; border-color:var(--mint) }
.download svg { width:16px; height:16px; color:var(--mint) }
.transfer.active .download { background:#123a35; border-color:#36e2be95; font-variant-numeric:tabular-nums }
.download:disabled { opacity:.4; cursor:default }
.transfer [role=status] { position:absolute; right:0; top:40px; background:#122023f5; border:1px solid #ffffff26;
  padding:8px 12px; width:max-content; max-width:min(86cqw,360px); border-radius:8px; font-size:12px; overflow-wrap:anywhere; }
.idle:not(.audio):not(.failed) .transfer:not(.active):not(:has(:focus-visible)):has([hidden]) { opacity:0; pointer-events:none }
@container (width < 480px) {
  header { padding-right:calc(var(--gutter) + 46px); min-height:68px }
  .transfer {top:7px}
  .transfer:not(.active) .download span,.player:has(.transfer.active) .mode {display:none}
  .download {padding:0 8px}
}
.audio .name,.audio .info { display:none }
.album { text-align:center; width:min(90cqw,600px); padding-bottom:38px; pointer-events:none }
.disc { position:relative; margin:0 auto clamp(12px,4cqh,25px); border-radius:50%;
  width:min(42cqh,53cqw,280px); aspect-ratio:1; display:grid; place-items:center;
  box-shadow:0 16px 42px #0008,inset 0 0 0 1px #a5d8d733,inset 0 0 0 5px #070c0e;
  background:repeating-radial-gradient(circle,#0000 0px 2px,#060b0fcc 2.4px 3.3px),
   conic-gradient(from 20deg,#080e11,#44585c 12%,#0a1114 22%,#141d20 42%,#05090b 48%,#36464c 62%,#0b1014 72%,#0d1619); }
.disc::before { content:""; width:42%; aspect-ratio:1; border-radius:50%; background:linear-gradient(145deg,#76f4d5,#0bad9a);
 box-shadow:0 0 0 6px #090d0f,0 0 0 7px #87c6b633; }
.disc svg { position:absolute; width:23%; height:23%; color:#09362f }
.disc { animation:rotate 10s linear infinite paused }
.running .disc { animation-play-state:running }
@keyframes rotate { to {transform:rotate(360deg)} }
.title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:clamp(18px,3.5cqw,25px); letter-spacing:-.03em; font-weight:650 }
.detail { margin-top:6px; color:var(--muted); letter-spacing:.06em; font-size:12px }
.controls { bottom:0; padding:48px var(--gutter) 14px; background:linear-gradient(transparent,#03070bdc 54%,#03070bf2) }
.audio .controls { background:linear-gradient(transparent,#080d11ad); padding-top:15px }
.row { gap:9px; margin:4px -6px 0 }
.spacer { flex:1 }
.stamp { gap:7px; white-space:nowrap; font-variant-numeric:tabular-nums; font-size:12px; letter-spacing:.02em }
.total,.divider { color:var(--muted) }
button,select { display:grid; place-items:center; color:inherit; font:inherit; border:none; background:transparent;
 padding:0; flex-shrink:0; cursor:pointer; min-width:34px; height:34px; border-radius:8px }
svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:1.85; stroke-linecap:round; stroke-linejoin:round; flex:none }
button:hover,select:hover { background:#ffffff20 }
button:focus-visible,select:focus-visible,input:focus-visible { outline:2px solid var(--mint); outline-offset:3px }
.play svg { width:23px; height:23px }
select { text-align:center; text-align-last:center; padding:0 6px; appearance:none; font-weight:600; font-size:12px; background:#ffffff14; height:27px; min-width:44px }
option { background:#14191f }
.large { border-radius:50%; width:60px; height:60px; background:#070a0ca6; border:1px solid #ffffff40; backdrop-filter:blur(12px) }
.large:hover { background:#11181aca }
.large svg { width:26px; height:26px; margin-left:3px }
.audio .large,.running .large,.loading .large,.failed .large { display:none }
.spinner { display:none; position:absolute; inset:0; margin:auto; width:34px; height:34px; border:3px solid #ffffff38; border-top-color:var(--mint); border-radius:50%; animation:rotate 1s linear infinite }
.loading .spinner { display:block }
.audio .spinner { inset:auto var(--gutter) 105px auto; width:20px; height:20px }
.idle:not(.audio):not(.failed) { cursor:none }
.idle:not(.audio):not(.failed) header,.idle:not(.audio):not(.failed) .controls { opacity:0; pointer-events:none }
input { cursor:pointer; margin:0; accent-color:var(--mint) }
.volume input { width:66px; height:4px }
.scrub { height:20px; position:relative; display:flex; align-items:center }
.rail,.rail>div,.rail i { position:absolute; border-radius:4px; height:4px; inset-inline:0 }
.rail { background:#ffffff36 }
.buffered i { background:#ffffff4f }
.progress { background:var(--mint); width:0 }
.progress::after { content:""; position:absolute; width:11px; height:11px; right:-5px; top:50%; transform:translateY(-50%); border-radius:50%; background:var(--mint); box-shadow:0 1px 3px #0005 }
.scrub input { opacity:0; width:100%; height:100%; z-index:1; touch-action:none }
.scrub:focus-within .rail { outline:1px solid white; outline-offset:4px }
output { position:absolute; bottom:24px; padding:4px 8px; background:#0c1118f2; border-radius:5px; font-variant-numeric:tabular-nums; transform:translateX(-50%) }
.problem { position:absolute; inset:0; z-index:3; display:grid; place-content:center; text-align:center; background:#0a0e13ed; padding:14px; overflow:auto }
.problem strong { font-size:16px }
.problem p { color:#b3c1cc; max-width:380px; overflow-wrap:anywhere; margin:8px auto 16px; user-select:text }
.problem div { display:flex; flex-wrap:wrap; gap:8px; justify-content:center }
.problem button { padding-inline:13px; background:#ffffff12 }
.problem .retry { background:var(--mint); color:#05241e; font-weight:600 }
@container (width < 480px) {
  .row { gap:3px } .volume input,.info { display:none } .stamp { font-size:11px; gap:4px }
  .controls { padding-bottom:8px } .mode span { display:none } header { padding-top:12px }
}
@container (width < 342px) { .pip,.volume input,.divider,.total {display:none} .row {gap:1px} }
@container (width < 225px) { .skip,.volume {display:none} }
@container (height < 275px) { .disc {display:none} header { padding-bottom:12px } .album {padding-bottom:20px} .large { width:44px; height:44px } }
@container (height < 155px) { header,.large,.album {display:none} .controls {padding-top:0} }
@media (prefers-reduced-motion:reduce) { .running .disc {animation:none} }
`;
