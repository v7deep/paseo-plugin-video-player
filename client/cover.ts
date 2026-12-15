// Local artwork for audio previews. Seed the landscape with the filename so
// reopening a track gives it the same cover without requesting any media.
export function paintCover(canvas: HTMLCanvasElement, name: string) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const size = 640;
  canvas.width = canvas.height = size;
  let seed = 0;
  for (const c of name) seed = (Math.imul(31, seed) + c.charCodeAt(0)) >>> 0;
  const [night, dusk, dawn, light, accent] = [
    ["#13172d", "#5f4472", "#e4827c", "#ffce87", "#77404477"],
    ["#071d31", "#12566b", "#67b8b3", "#ffcd93", "#29535c88"],
    ["#0f163e", "#394592", "#ac92d2", "#ffbdad", "#42497788"],
  ][seed % 3];
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const sun = 318 + random() * 96;
  const horizon = 414;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, night);
  sky.addColorStop(0.26, dusk);
  sky.addColorStop(0.52, dawn);
  sky.addColorStop(0.78, light);
  sky.addColorStop(1, "#ef8867");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = `rgba(255,255,224,${random() * 0.8})`;
    const r = random() ** 4 * 2 + 0.5;
    ctx.fillRect(random() * size, random() * 210, r, r);
  }

  const glow = ctx.createRadialGradient(sun, 243, 62, sun, 243, 320);
  glow.addColorStop(0, "#ffba6899");
  glow.addColorStop(0.4, "#ffa06a45");
  glow.addColorStop(1, "#ffa27200");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#fff2cb";
  ctx.beginPath();
  ctx.arc(sun, 243, 73, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#172d3f";
  ctx.lineWidth = 2;
  for (const [x, y, span] of [
    [175, 193, 12],
    [145, 169, 8],
    [209, 159, 6],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x - span, y - 4);
    ctx.quadraticCurveTo(x - 3, y - 3, x, y + 3);
    ctx.quadraticCurveTo(x + 3, y - 5, x + span, y - 7);
    ctx.stroke();
  }

  // Subdivide each ridge into successively finer contours.
  const ridge = (x: number, y: number, end: number, height: number, roughness: number) => {
    if (end - x <= 1) {
      ctx.lineTo(end, height);
      return;
    }
    const mid = (x + end) / 2;
    const level = (y + height) / 2 + (random() - 0.5) * roughness;
    ridge(x, y, mid, level, roughness * 0.62);
    ridge(mid, level, end, height, roughness * 0.62);
  };
  const layers = [
    ["#b67b6c", 240, 310, 230],
    ["#70596a", 214, 340, 278],
    ["#345265", 304, 361, 188],
    ["#175165", 234, 388, 324],
    ["#0c374b", 387, 399, 262],
    ["#072334", 319, 411, 390],
  ] as const;
  for (const [color, left, valley, right] of layers) {
    const x = sun + (random() - 0.5) * 90;
    ctx.beginPath();
    ctx.moveTo(0, left);
    ridge(0, left, x, valley, 115);
    ridge(x, valley, size, right, 100);
    ctx.lineTo(size, horizon);
    ctx.lineTo(0, horizon);
    ctx.fillStyle = color;
    ctx.fill();
    const haze = ctx.createLinearGradient(0, valley - 45, 0, valley + 18);
    haze.addColorStop(0, "#fff1c900");
    haze.addColorStop(1, "#ffd7a54a");
    ctx.fillStyle = haze;
    ctx.fill();
  }

  // Mirror the mountains in short horizontal ripples, then add the sunlight.
  const reflection = canvas.ownerDocument.createElement("canvas");
  reflection.width = size;
  reflection.height = horizon;
  reflection.getContext("2d", { willReadFrequently: true })?.drawImage(canvas, 0, 0);
  for (let y = horizon; y < size; y++) {
    const depth = (y - horizon) / (size - horizon);
    ctx.drawImage(
      reflection,
      0,
      2 * horizon - y - 1,
      size,
      1,
      -20 + (random() - 0.5) * depth * 36,
      y,
      size + 40,
      1,
    );
    ctx.fillStyle = `rgba(3,22,42,${0.12 + depth * 0.64})`;
    ctx.fillRect(0, y, size, 1);
    ctx.fillStyle = `rgba(255,213,148,${random() * 0.75})`;
    ctx.fillRect(sun + (random() - 0.5) * (60 + depth * 115), y, random() * (22 + depth * 45), 1);
  }
  ctx.fillStyle = "#041724";
  ctx.beginPath();
  ctx.moveTo(0, 485);
  ridge(0, 485, 390, 640, 60);
  ridge(390, 640, 640, 562, 65);
  ctx.lineTo(640, 640);
  ctx.lineTo(0, 640);
  ctx.fill();
  for (let i = 0; i < 72; i++) {
    const x = random() * 255;
    const y = 500 + x * 0.47;
    const h = (18 + random() * 90) * (1 - x / 290);
    ctx.beginPath();
    for (let k = 1; k <= 7; k++) {
      const w = (k * h) / 60;
      const bottom = y - h + (k * h) / 7;
      ctx.moveTo(x, bottom - h * 0.24);
      ctx.lineTo(x - w, bottom);
      ctx.lineTo(x + w, bottom);
    }
    ctx.fill();
  }
  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * 22;
    for (let j = i; j < i + 3; j++) pixels.data[j] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  return accent;
}
