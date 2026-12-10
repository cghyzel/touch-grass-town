import { seasonOf, type Season } from "../core/seasons";
import { isDisabled, type BuildingId, type GameState } from "../core/state";
import { nextCost, rankOf, villagers, type Rank } from "../core/town";

interface Palette {
  skyTop: string;
  skyBottom: string;
  hillFar: string;
  hill: string;
  ground: string;
  groundDark: string;
  path: string;
  canopy: string;
  crop: string;
  thatch: string;
}

const PALETTES: Record<Season, Palette> = {
  summer: {
    skyTop: "#5aa9e0",
    skyBottom: "#d6eef8",
    hillFar: "#86b86a",
    hill: "#6aa553",
    ground: "#79b552",
    groundDark: "#649f42",
    path: "#cdb383",
    canopy: "#3f8a3a",
    crop: "#e0c04a",
    thatch: "#d4ad5a",
  },
  spring: {
    skyTop: "#8ec8e8",
    skyBottom: "#eaf5f7",
    hillFar: "#a9d08c",
    hill: "#8cc06e",
    ground: "#97c970",
    groundDark: "#80b55b",
    path: "#d6c197",
    canopy: "#67b052",
    crop: "#8cc95f",
    thatch: "#d9b768",
  },
  autumn: {
    skyTop: "#d9b27e",
    skyBottom: "#f4e3c6",
    hillFar: "#c69b5a",
    hill: "#ad7e43",
    ground: "#c49d52",
    groundDark: "#ad8845",
    path: "#9f8461",
    canopy: "#d26f2a",
    crop: "#c49238",
    thatch: "#b89050",
  },
  winter: {
    skyTop: "#9aaabc",
    skyBottom: "#dfe5ec",
    hillFar: "#d4dde6",
    hill: "#c3cfdc",
    ground: "#e9eef3",
    groundDark: "#d6dee7",
    path: "#c4bfb7",
    canopy: "#7d6c5c",
    crop: "#d7dde4",
    thatch: "#a99572",
  },
  deep: {
    skyTop: "#4e5d72",
    skyBottom: "#a3b1c0",
    hillFar: "#b3c0ce",
    hill: "#a2b2c3",
    ground: "#dbe3ec",
    groundDark: "#c6d1dd",
    path: "#aca69f",
    canopy: "#655a50",
    crop: "#cdd5de",
    thatch: "#968466",
  },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}
const particles: Particle[] = [];
let lastFrame = 0;

const isCold = (s: Season) => s === "winter" || s === "deep";

interface Slot {
  i: number;
  x: number;
  y: number;
  size: number;
}

function layout(n: number, W: number, top: number, bottom: number): Slot[] {
  const cols = Math.max(4, Math.min(8, Math.round(W / 72)));
  const rows = Math.max(2, Math.ceil(n / cols));
  const rowH = (bottom - top) / rows;
  const slots: Slot[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const depth = rows === 1 ? 1 : 1 - row / (rows - 1); // 1 = front
    const scale = 0.6 + 0.4 * depth;
    const y = bottom - row * rowH;
    const spread = W * (0.66 + 0.3 * depth);
    const side = col % 2 === 0 ? -1 : 1; // alternate either side of the road
    const k = Math.floor(col / 2) + 0.5;
    const x = W / 2 + side * k * (spread / cols) * 1.02;
    slots.push({ i, x, y, size: Math.min((W / cols) * 0.95, rowH * 1.3) * scale });
  }
  return slots;
}

export function renderTown(canvas: HTMLCanvasElement, s: GameState, now: number): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (W === 0 || H === 0) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const season = seasonOf(s.warmth);
  const p = PALETTES[season];
  const t = now / 1000;
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
  lastFrame = now;
  const focusing = s.timer.phase === "focus";

  // Sky
  const horizon = H * 0.36;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);

  if (!isCold(season)) {
    const sunX = W * 0.82;
    const sunY = H * 0.12;
    const sunR = Math.min(W, H) * (season === "summer" ? 0.075 : 0.06);
    ctx.fillStyle = season === "autumn" ? "rgba(255,170,80,0.35)" : "rgba(255,230,120,0.35)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * (1.6 + 0.08 * Math.sin(t * 2)), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = season === "autumn" ? "#f0a048" : "#ffd84a";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = isCold(season) ? "rgba(232,236,242,0.85)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 3; i++) {
    const cx = ((t * (6 + i * 3) + i * W * 0.4) % (W + 160)) - 80;
    cloud(ctx, cx, H * (0.07 + i * 0.07), 22 + i * 6);
  }

  // Hills and distant forest
  ctx.fillStyle = p.hillFar;
  hills(ctx, W, horizon, 0.9, 26, 0.6);
  for (let x = 6; x < W; x += 13) {
    const h = 10 + ((x * 7) % 9);
    pine(
      ctx,
      x,
      horizon - 2 + ((x * 3) % 5),
      h,
      isCold(season) ? "#8b9aa8" : shade(p.canopy, -0.15),
    );
  }
  ctx.fillStyle = p.hill;
  hills(ctx, W, horizon + 6, 2.1, 16, 2.4);

  // Ground
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, horizon + 4, W, H - horizon);
  ctx.fillStyle = p.groundDark;
  for (let i = 0; i < 70; i++) {
    const gx = (i * 97.3) % W;
    const gy = horizon + 12 + ((i * 53.7) % (H - horizon - 12));
    if (isCold(season)) {
      ctx.beginPath();
      ctx.ellipse(gx, gy, 9, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(gx, gy, 1.5, -5);
      ctx.fillRect(gx + 3, gy, 1.5, -7);
      ctx.fillRect(gx + 6, gy, 1.5, -4);
    }
  }
  // Road
  ctx.fillStyle = p.path;
  ctx.beginPath();
  ctx.moveTo(W * 0.47, horizon + 6);
  ctx.lineTo(W * 0.53, horizon + 6);
  ctx.lineTo(W * 0.62, H);
  ctx.lineTo(W * 0.38, H);
  ctx.closePath();
  ctx.fill();

  drawLandmark(ctx, W * 0.5, horizon + 18, Math.min(W, H) * 0.26, rankOf(s.town.length), season, t);

  // Buildings plus the construction site of the next one.
  const n = s.town.length;
  const slots = layout(n + 1, W, horizon + 34, H - 8);
  slots.sort((a, b) => a.y - b.y);
  for (const sl of slots) {
    if (sl.i === n) {
      drawScaffold(ctx, sl.x, sl.y, sl.size, Math.min(1, s.growth / nextCost(s)), focusing, t);
      continue;
    }
    drawBuilding(ctx, s.town[sl.i], sl.x, sl.y, sl.size, {
      season,
      palette: p,
      frozen: s.frozen.includes(sl.i),
      damaged: s.damaged.includes(sl.i),
      disabled: isDisabled(s, sl.i),
      t,
    });
  }

  // Villagers walking the lanes
  const people = Math.min(30, villagers(s));
  const top = horizon + 34;
  const bottom = H - 8;
  for (let i = 0; i < people; i++) {
    const speed = (isCold(season) ? 5 : 12) + (i % 5) * 3;
    const span = W * 0.8;
    const raw = (t * speed + i * 137) % (span * 2);
    const x = W * 0.1 + (raw < span ? raw : span * 2 - raw);
    const y = top + 10 + ((i * 47) % Math.max(10, bottom - top - 16));
    const bob = Math.abs(Math.sin(t * 6 + i)) * 1.5;
    const tunic = ["#7a2e2e", "#4d6b2f", "#8a6a3a", "#4a5a7a", "#6b4a6b"][i % 5];
    ctx.fillStyle = tunic;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 2 - bob);
    ctx.lineTo(x + 3, y - 2 - bob);
    ctx.lineTo(x + 2, y - 9 - bob);
    ctx.lineTo(x - 2, y - 9 - bob);
    ctx.fill();
    ctx.fillStyle = "#eac39a";
    ctx.beginPath();
    ctx.arc(x, y - 11 - bob, 2.3, 0, Math.PI * 2);
    ctx.fill();
    if (isCold(season) || i % 3 === 0) {
      ctx.fillStyle = isCold(season) ? "#5a4636" : "#a33";
      ctx.beginPath();
      ctx.arc(x, y - 12 - bob, 2.6, Math.PI, 0);
      ctx.fill();
    }
  }

  // Weather
  const want = season === "deep" ? 180 : season === "winter" ? 90 : season === "autumn" ? 18 : 0;
  while (particles.length < want) particles.push(newParticle(W, H, true));
  if (particles.length > want) particles.length = want;
  for (const q of particles) {
    q.x += (q.vx + Math.sin(t + q.phase) * 10) * dt;
    q.y += q.vy * dt;
    if (q.y > H + 5 || q.x < -10 || q.x > W + 10) Object.assign(q, newParticle(W, H, false));
    if (isCold(season)) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = q.phase > 3 ? "#c9572a" : "#dc9a35";
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, q.r * 1.8, q.r, t + q.phase, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (season === "deep") {
    ctx.fillStyle = "rgba(110,140,180,0.2)";
    ctx.fillRect(0, 0, W, H);
  }
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(Math.min(255, Math.max(0, v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function newParticle(W: number, H: number, anywhere: boolean): Particle {
  return {
    x: Math.random() * W,
    y: anywhere ? Math.random() * H : -5,
    vx: -8 + Math.random() * 16,
    vy: 25 + Math.random() * 40,
    r: 1 + Math.random() * 2,
    phase: Math.random() * 6.28,
  };
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.arc(x + r * 0.6, y - r * 0.25, r * 0.7, 0, Math.PI * 2);
  ctx.arc(x + r * 1.3, y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function hills(
  ctx: CanvasRenderingContext2D,
  W: number,
  base: number,
  freq: number,
  amp: number,
  off: number,
) {
  ctx.beginPath();
  ctx.moveTo(0, base + 4);
  for (let x = 0; x <= W; x += 8)
    ctx.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin((x / W) * Math.PI * freq + off)));
  ctx.lineTo(W, base + 6);
  ctx.closePath();
  ctx.fill();
}

function pine(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.35, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + h * 0.35, y);
  ctx.fill();
}

interface DrawOpts {
  season: Season;
  palette: Palette;
  frozen: boolean;
  damaged: boolean;
  disabled: boolean;
  t: number;
}

const BEAM = "#4a3222";
const STONE = "#a39a8c";
const STONE_DARK = "#7f776b";

function roof(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  snow: boolean,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
  // Thatch / shingle lines
  ctx.strokeStyle = "rgba(0,0,0,0.15)";
  ctx.lineWidth = 1;
  for (let k = 1; k < 3; k++) {
    const yy = y - (h * k) / 3;
    const ww = (w / 2) * (1 - k / 3);
    ctx.beginPath();
    ctx.moveTo(x - ww, yy);
    ctx.lineTo(x + ww, yy);
    ctx.stroke();
  }
  if (snow) {
    ctx.fillStyle = "#fbfdff";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.34, y - h * 0.32);
    ctx.lineTo(x, y - h - 1.5);
    ctx.lineTo(x + w * 0.34, y - h * 0.32);
    ctx.lineTo(x + w * 0.18, y - h * 0.44);
    ctx.lineTo(x, y - h * 0.38);
    ctx.lineTo(x - w * 0.18, y - h * 0.44);
    ctx.closePath();
    ctx.fill();
  }
}

/** A half-timbered wall with a door and a lit window. */
function timberWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
) {
  ctx.fillStyle = "#efe2c4";
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = BEAM;
  ctx.lineWidth = Math.max(1, w * 0.045);
  ctx.strokeRect(x - w / 2, y - h, w, h);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h);
  ctx.lineTo(x - w * 0.12, y);
  ctx.moveTo(x + w / 2, y - h);
  ctx.lineTo(x + w * 0.12, y);
  ctx.moveTo(x - w / 2, y - h * 0.55);
  ctx.lineTo(x + w / 2, y - h * 0.55);
  ctx.stroke();
  ctx.fillStyle = "#5a3b26";
  ctx.fillRect(x - w * 0.1, y - h * 0.5, w * 0.2, h * 0.5);
  ctx.fillStyle = lit ? "#ffd77a" : "#4a4038";
  ctx.fillRect(x + w * 0.22, y - h * 0.85, w * 0.14, h * 0.22);
}

function stoneWall(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = STONE;
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = STONE_DARK;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r + c) % 2)
        ctx.fillRect(x - w / 2 + (c * w) / 4 + 1, y - h + (r * h) / 4 + 1, w / 4 - 2, h / 4 - 2);
    }
  }
}

function crenellations(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, s: number) {
  ctx.fillStyle = STONE;
  const n = 4;
  for (let i = 0; i < n; i++) ctx.fillRect(x - w / 2 + (i * w) / (n - 0.5), y - s, w / (2 * n), s);
}

function banner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  t: number,
  color = "#7a2e2e",
) {
  ctx.fillStyle = BEAM;
  ctx.fillRect(x - 0.75, y - s, 1.5, s);
  ctx.fillStyle = color;
  const wave = Math.sin(t * 3) * s * 0.05;
  ctx.beginPath();
  ctx.moveTo(x + 0.75, y - s);
  ctx.lineTo(x + s * 0.45, y - s * 0.88 + wave);
  ctx.lineTo(x + 0.75, y - s * 0.72);
  ctx.fill();
}

function smoke(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.6 + i / 3) % 1;
    ctx.fillStyle = `rgba(225,225,225,${0.7 * (1 - k)})`;
    ctx.beginPath();
    ctx.arc(
      x + Math.sin(k * 6) * s * 0.04,
      y - k * s * 0.35,
      s * (0.035 + k * 0.05),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  id: BuildingId,
  x: number,
  y: number,
  s: number,
  o: DrawOpts,
) {
  const snow = isCold(o.season);
  const lit = !o.disabled;
  ctx.fillStyle = "rgba(0,0,0,0.13)";
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.45, s * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (id) {
    case "cottage": {
      timberWall(ctx, x, y, s * 0.6, s * 0.36, lit);
      roof(ctx, x, y - s * 0.36 + 1, s * 0.78, s * 0.36, o.palette.thatch, snow);
      ctx.fillStyle = "#6b5a4a";
      ctx.fillRect(x - s * 0.22, y - s * 0.62, s * 0.07, s * 0.14);
      if (lit) smoke(ctx, x - s * 0.185, y - s * 0.64, s, o.t);
      break;
    }
    case "field": {
      ctx.fillStyle = snow ? "#e3e9f0" : "#7a5a34";
      ctx.beginPath();
      ctx.moveTo(x - s * 0.48, y);
      ctx.lineTo(x + s * 0.48, y);
      ctx.lineTo(x + s * 0.4, y - s * 0.24);
      ctx.lineTo(x - s * 0.4, y - s * 0.24);
      ctx.fill();
      ctx.fillStyle = o.palette.crop;
      for (let i = 0; i < 4; i++)
        ctx.fillRect(
          x - s * 0.44 + i * s * 0.02,
          y - s * 0.05 - i * s * 0.055,
          s * 0.88 - i * s * 0.04,
          s * 0.025,
        );
      ctx.fillStyle = BEAM;
      for (let i = 0; i < 5; i++)
        ctx.fillRect(x - s * 0.48 + i * s * 0.24, y - s * 0.1, s * 0.025, s * 0.1);
      ctx.fillRect(x - s * 0.48, y - s * 0.08, s * 0.96, s * 0.015);
      // Scarecrow
      ctx.fillRect(x + s * 0.12, y - s * 0.42, s * 0.02, s * 0.3);
      ctx.fillRect(x + s * 0.04, y - s * 0.36, s * 0.18, s * 0.02);
      ctx.fillStyle = "#c79a4a";
      ctx.beginPath();
      ctx.arc(x + s * 0.13, y - s * 0.44, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "well": {
      ctx.fillStyle = STONE;
      ctx.fillRect(x - s * 0.2, y - s * 0.2, s * 0.4, s * 0.2);
      ctx.fillStyle = STONE_DARK;
      ctx.fillRect(x - s * 0.2, y - s * 0.12, s * 0.4, s * 0.025);
      ctx.fillStyle = o.frozen ? "#cfe9ff" : "#2e5574";
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.2, s * 0.2, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = BEAM;
      ctx.fillRect(x - s * 0.19, y - s * 0.52, s * 0.03, s * 0.32);
      ctx.fillRect(x + s * 0.16, y - s * 0.52, s * 0.03, s * 0.32);
      ctx.fillRect(x - s * 0.19, y - s * 0.42, s * 0.38, s * 0.02);
      ctx.fillStyle = "#8a6a3a";
      ctx.fillRect(x - s * 0.04, y - s * 0.38, s * 0.08, s * 0.08);
      roof(ctx, x, y - s * 0.5, s * 0.52, s * 0.16, "#6a4a32", snow);
      break;
    }
    case "windmill": {
      ctx.fillStyle = STONE;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.2, y);
      ctx.lineTo(x + s * 0.2, y);
      ctx.lineTo(x + s * 0.13, y - s * 0.62);
      ctx.lineTo(x - s * 0.13, y - s * 0.62);
      ctx.fill();
      ctx.fillStyle = "#5a3b26";
      ctx.fillRect(x - s * 0.05, y - s * 0.16, s * 0.1, s * 0.16);
      roof(ctx, x, y - s * 0.6, s * 0.32, s * 0.18, "#6a4a32", snow);
      const hub = { x, y: y - s * 0.6 };
      const a = o.disabled ? 0.4 : o.t * 1.2;
      for (let k = 0; k < 4; k++) {
        const ang = a + (k * Math.PI) / 2;
        ctx.save();
        ctx.translate(hub.x, hub.y);
        ctx.rotate(ang);
        ctx.fillStyle = BEAM;
        ctx.fillRect(0, -s * 0.012, s * 0.42, s * 0.024);
        ctx.fillStyle = "rgba(240,230,205,0.9)";
        ctx.fillRect(s * 0.1, s * 0.012, s * 0.3, s * 0.08);
        ctx.restore();
      }
      ctx.fillStyle = BEAM;
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, s * 0.03, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "smithy": {
      stoneWall(ctx, x, y, s * 0.62, s * 0.34);
      roof(ctx, x, y - s * 0.34 + 1, s * 0.76, s * 0.26, "#4e4a52", snow);
      ctx.fillStyle = STONE_DARK;
      ctx.fillRect(x + s * 0.16, y - s * 0.66, s * 0.1, s * 0.22);
      ctx.fillStyle = lit
        ? `rgba(255,${130 + Math.round(40 * Math.sin(o.t * 8))},40,0.95)`
        : "#3a332e";
      ctx.fillRect(x - s * 0.12, y - s * 0.22, s * 0.24, s * 0.22);
      // Anvil
      ctx.fillStyle = "#333";
      ctx.fillRect(x - s * 0.38, y - s * 0.08, s * 0.14, s * 0.04);
      ctx.fillRect(x - s * 0.34, y - s * 0.04, s * 0.06, s * 0.04);
      if (lit) smoke(ctx, x + s * 0.21, y - s * 0.68, s, o.t);
      break;
    }
    case "tavern": {
      timberWall(ctx, x, y, s * 0.66, s * 0.3, lit);
      timberWall(ctx, x, y - s * 0.3, s * 0.72, s * 0.24, lit);
      roof(ctx, x, y - s * 0.54 + 1, s * 0.86, s * 0.3, "#7a3a2a", snow);
      ctx.fillStyle = BEAM;
      ctx.fillRect(x - s * 0.44, y - s * 0.36, s * 0.12, s * 0.02);
      ctx.fillStyle = "#c7953f";
      const swing = Math.sin(o.t * 2) * s * 0.01;
      ctx.fillRect(x - s * 0.43 + swing, y - s * 0.34, s * 0.1, s * 0.09);
      ctx.fillStyle = "#fff6dc";
      ctx.fillRect(x - s * 0.405 + swing, y - s * 0.32, s * 0.04, s * 0.05);
      break;
    }
    case "market": {
      ctx.fillStyle = BEAM;
      ctx.fillRect(x - s * 0.36, y - s * 0.48, s * 0.035, s * 0.48);
      ctx.fillRect(x + s * 0.325, y - s * 0.48, s * 0.035, s * 0.48);
      ctx.fillStyle = "#a57a45";
      ctx.fillRect(x - s * 0.38, y - s * 0.2, s * 0.76, s * 0.2);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#efe2c4" : "#7a2e2e";
        ctx.beginPath();
        ctx.moveTo(x - s * 0.42 + i * s * 0.14, y - s * 0.56);
        ctx.lineTo(x - s * 0.28 + i * s * 0.14, y - s * 0.56);
        ctx.lineTo(x - s * 0.28 + i * s * 0.14, y - s * 0.46);
        ctx.lineTo(x - s * 0.35 + i * s * 0.14, y - s * 0.42);
        ctx.lineTo(x - s * 0.42 + i * s * 0.14, y - s * 0.46);
        ctx.fill();
      }
      if (snow) {
        ctx.fillStyle = "#fbfdff";
        ctx.fillRect(x - s * 0.42, y - s * 0.6, s * 0.84, s * 0.05);
      }
      ctx.fillStyle = "#c33";
      ctx.beginPath();
      ctx.arc(x - s * 0.18, y - s * 0.24, s * 0.04, 0, Math.PI * 2);
      ctx.arc(x - s * 0.08, y - s * 0.24, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e0b040";
      ctx.fillRect(x + s * 0.06, y - s * 0.29, s * 0.16, s * 0.08);
      break;
    }
    case "chapel": {
      stoneWall(ctx, x - s * 0.06, y, s * 0.5, s * 0.36);
      roof(ctx, x - s * 0.06, y - s * 0.36 + 1, s * 0.6, s * 0.3, "#4e4a52", snow);
      ctx.fillStyle = STONE;
      ctx.fillRect(x + s * 0.18, y - s * 0.62, s * 0.16, s * 0.62);
      ctx.fillStyle = "#2e2a26";
      ctx.beginPath();
      ctx.arc(x + s * 0.26, y - s * 0.5, s * 0.04, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x + s * 0.22, y - s * 0.5, s * 0.08, s * 0.04);
      roof(ctx, x + s * 0.26, y - s * 0.62, s * 0.22, s * 0.3, "#4e4a52", snow);
      ctx.fillStyle = "#c9a43a";
      ctx.fillRect(x + s * 0.255, y - s * 1.0, s * 0.01, s * 0.08);
      ctx.fillRect(x + s * 0.235, y - s * 0.975, s * 0.05, s * 0.01);
      ctx.fillStyle = lit ? "#e8b84a" : "#4a4038";
      ctx.beginPath();
      ctx.arc(x - s * 0.06, y - s * 0.2, s * 0.05, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - s * 0.11, y - s * 0.2, s * 0.1, s * 0.08);
      break;
    }
    case "watchtower": {
      stoneWall(ctx, x, y, s * 0.3, s * 0.78);
      ctx.fillStyle = STONE_DARK;
      ctx.fillRect(x - s * 0.19, y - s * 0.8, s * 0.38, s * 0.06);
      crenellations(ctx, x, y - s * 0.8, s * 0.38, s * 0.07);
      ctx.fillStyle = "#2e2a26";
      ctx.fillRect(x - s * 0.025, y - s * 0.6, s * 0.05, s * 0.1);
      banner(ctx, x + s * 0.12, y - s * 0.86, s * 0.3, o.t);
      if (snow) {
        ctx.fillStyle = "#fbfdff";
        ctx.fillRect(x - s * 0.19, y - s * 0.81, s * 0.38, s * 0.02);
      }
      break;
    }
  }

  if (o.damaged) {
    ctx.strokeStyle = "#2e1e14";
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.25, y - s * 0.72);
    ctx.lineTo(x + s * 0.2, y - s * 0.34);
    ctx.moveTo(x + s * 0.22, y - s * 0.7);
    ctx.lineTo(x - s * 0.2, y - s * 0.36);
    ctx.stroke();
  }
  if (o.frozen) {
    ctx.fillStyle = "rgba(170, 215, 255, 0.55)";
    ctx.fillRect(x - s * 0.46, y - s * 0.85, s * 0.92, s * 0.85);
    ctx.fillStyle = "#e6f6ff";
    for (let i = 0; i < 5; i++) {
      const ix = x - s * 0.36 + i * s * 0.18;
      ctx.beginPath();
      ctx.moveTo(ix - s * 0.03, y - s * 0.45);
      ctx.lineTo(ix + s * 0.03, y - s * 0.45);
      ctx.lineTo(ix, y - s * (0.3 + (i % 2) * 0.06));
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** The next building going up: a timber frame that rises with progress. */
function drawScaffold(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  progress: number,
  busy: boolean,
  t: number,
) {
  ctx.strokeStyle = "rgba(74,50,34,0.35)";
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.strokeRect(x - s * 0.32, y - s * 0.06, s * 0.64, s * 0.08);
  ctx.setLineDash([]);
  if (progress <= 0) return;
  const h = s * 0.55 * progress;
  ctx.strokeStyle = "#8a6a3a";
  ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath();
  for (const dx of [-0.28, 0, 0.28]) {
    ctx.moveTo(x + dx * s, y);
    ctx.lineTo(x + dx * s, y - h);
  }
  for (let k = 0.15; k < progress * 0.55; k += 0.15) {
    ctx.moveTo(x - s * 0.3, y - k * s);
    ctx.lineTo(x + s * 0.3, y - k * s);
  }
  ctx.stroke();
  if (busy) {
    // A builder hammering away while you focus.
    const hx = x + s * 0.18;
    const hy = y - 1;
    ctx.fillStyle = "#4d6b2f";
    ctx.fillRect(hx - 2.5, hy - 9, 5, 7);
    ctx.fillStyle = "#eac39a";
    ctx.beginPath();
    ctx.arc(hx, hy - 11, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1.2;
    const a = Math.sin(t * 10) * 0.8;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy - 7);
    ctx.lineTo(hx - 2 - Math.cos(a) * 6, hy - 7 - Math.sin(a) * 6);
    ctx.stroke();
  }
}

/** The landmark at the head of the road grows with the settlement's rank. */
function drawLandmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  rank: Rank,
  season: Season,
  t: number,
) {
  const snow = isCold(season);
  if (rank === "Hamlet") {
    // A maypole on the green.
    ctx.fillStyle = BEAM;
    ctx.fillRect(x - 1, y - s * 0.45, 2, s * 0.45);
    const colors = ["#7a2e2e", "#e0c04a", "#4d6b2f", "#4a5a7a"];
    colors.forEach((c, i) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.43);
      const a = t * 0.8 + (i * Math.PI) / 2;
      ctx.lineTo(x + Math.cos(a) * s * 0.12, y - s * 0.05);
      ctx.stroke();
    });
    return;
  }
  if (rank === "Village") {
    // A timber longhall behind a palisade.
    timberWall(ctx, x, y, s * 0.55, s * 0.22, true);
    roof(ctx, x, y - s * 0.22 + 1, s * 0.7, s * 0.2, "#7a3a2a", snow);
    banner(ctx, x, y - s * 0.42, s * 0.2, t);
    ctx.fillStyle = "#6a4a32";
    for (let i = -6; i <= 6; i++) {
      if (Math.abs(i) < 2) continue;
      ctx.beginPath();
      ctx.moveTo(x + i * s * 0.06 - s * 0.025, y + 2);
      ctx.lineTo(x + i * s * 0.06 - s * 0.025, y - s * 0.1);
      ctx.lineTo(x + i * s * 0.06, y - s * 0.13);
      ctx.lineTo(x + i * s * 0.06 + s * 0.025, y - s * 0.1);
      ctx.lineTo(x + i * s * 0.06 + s * 0.025, y + 2);
      ctx.fill();
    }
    return;
  }
  // Town: a stone keep. City: a castle with flanking towers and a curtain wall.
  if (rank === "City") {
    stoneWall(ctx, x, y, s * 0.95, s * 0.16);
    crenellations(ctx, x, y - s * 0.16, s * 0.95, s * 0.04);
    for (const dx of [-0.42, 0.42]) {
      stoneWall(ctx, x + dx * s, y, s * 0.14, s * 0.42);
      roof(ctx, x + dx * s, y - s * 0.42, s * 0.2, s * 0.16, "#4a5a7a", snow);
      banner(ctx, x + dx * s, y - s * 0.58, s * 0.16, t, "#4a5a7a");
    }
  }
  stoneWall(ctx, x, y, s * 0.36, s * 0.5);
  crenellations(ctx, x, y - s * 0.5, s * 0.36, s * 0.05);
  ctx.fillStyle = "#2e2a26";
  ctx.beginPath();
  ctx.arc(x, y - s * 0.1, s * 0.06, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(x - s * 0.06, y - s * 0.1, s * 0.12, s * 0.1);
  banner(ctx, x, y - s * 0.55, s * 0.24, t);
}
