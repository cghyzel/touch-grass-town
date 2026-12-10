import { isDisabled } from "../core/buildings";
import { seasonOf, type Season } from "../core/seasons";
import type { BuildingId, GameState } from "../core/state";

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
}

const PALETTES: Record<Season, Palette> = {
  summer: {
    skyTop: "#4fa8e8",
    skyBottom: "#cdeefc",
    hillFar: "#7cbf6a",
    hill: "#5ea94f",
    ground: "#6fbf4a",
    groundDark: "#5aa83c",
    path: "#dcc38c",
    canopy: "#3f9a3c",
    crop: "#e0c04a",
  },
  spring: {
    skyTop: "#8fd0f2",
    skyBottom: "#e6f6fc",
    hillFar: "#aedc92",
    hill: "#8acb6f",
    ground: "#93d36e",
    groundDark: "#7cc05a",
    path: "#e0cba0",
    canopy: "#6cc05a",
    crop: "#7cc95a",
  },
  autumn: {
    skyTop: "#e7bd84",
    skyBottom: "#f8e6ca",
    hillFar: "#cf9f5a",
    hill: "#ba8441",
    ground: "#cfa64e",
    groundDark: "#b99140",
    path: "#a98b62",
    canopy: "#e07b2e",
    crop: "#c79a3c",
  },
  winter: {
    skyTop: "#9fb2c6",
    skyBottom: "#e0e8f0",
    hillFar: "#d7e2ec",
    hill: "#c6d5e3",
    ground: "#eaf0f6",
    groundDark: "#d8e2ec",
    path: "#c9c4bd",
    canopy: "#8a7a6a",
    crop: "#d8dee6",
  },
  deep: {
    skyTop: "#56677e",
    skyBottom: "#a9b8c8",
    hillFar: "#b7c5d4",
    hill: "#a6b7c9",
    ground: "#dde6f0",
    groundDark: "#c9d5e2",
    path: "#b1aca6",
    canopy: "#6d6158",
    crop: "#cfd7e1",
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

  // Sky
  const horizon = H * 0.36;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);

  // Sun / clouds
  if (!isCold(season)) {
    const sunX = W * 0.82;
    const sunY = H * 0.12;
    const sunR = Math.min(W, H) * (season === "summer" ? 0.075 : 0.06);
    ctx.fillStyle = season === "autumn" ? "rgba(255,170,80,0.35)" : "rgba(255,230,120,0.35)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * (1.6 + 0.08 * Math.sin(t * 2)), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = season === "autumn" ? "#f6a64a" : "#ffd84a";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = isCold(season) ? "rgba(235,240,245,0.85)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 3; i++) {
    const cx = ((t * (6 + i * 3) + i * W * 0.4) % (W + 160)) - 80;
    const cy = H * (0.07 + i * 0.07);
    cloud(ctx, cx, cy, 22 + i * 6);
  }

  // Hills
  ctx.fillStyle = p.hillFar;
  hills(ctx, W, horizon, 0.9, 26, 0.6);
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
  // Path
  ctx.fillStyle = p.path;
  ctx.beginPath();
  ctx.moveTo(W * 0.47, horizon + 6);
  ctx.lineTo(W * 0.53, horizon + 6);
  ctx.lineTo(W * 0.62, H);
  ctx.lineTo(W * 0.38, H);
  ctx.closePath();
  ctx.fill();

  // Town hall at the back centre
  drawTownHall(ctx, W * 0.5, horizon + 18, Math.min(W, H) * 0.24, s.townHall, season);

  // Buildings: index 0 at the front; draw back rows first.
  const n = s.buildOrder.length;
  const cols = Math.max(4, Math.min(8, Math.round(W / 80)));
  const rows = Math.max(2, Math.ceil(n / cols));
  const top = horizon + 34;
  const bottom = H - 8;
  const rowH = (bottom - top) / rows;
  const slots: { i: number; x: number; y: number; size: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const depth = rows === 1 ? 1 : 1 - row / (rows - 1); // 1 = front
    const scale = 0.62 + 0.38 * depth;
    const y = bottom - row * rowH;
    const spread = W * (0.66 + 0.3 * depth);
    // Alternate left/right of the path, nearest the path first.
    const side = col % 2 === 0 ? -1 : 1;
    const k = Math.floor(col / 2) + 0.5;
    const x = W / 2 + side * k * (spread / cols) * 1.02;
    const size = Math.min((W / cols) * 0.95, rowH * 1.25) * scale;
    slots.push({ i, x, y, size });
  }
  slots.sort((a, b) => a.y - b.y);
  for (const sl of slots) {
    drawBuilding(ctx, s.buildOrder[sl.i], sl.x, sl.y, sl.size, {
      season,
      palette: p,
      frozen: s.frozen.includes(sl.i) || (s.buildOrder[sl.i] === "well" && s.wellsFrozen),
      damaged: s.damaged.includes(sl.i),
      t,
      disabled: isDisabled(s, sl.i),
    });
  }

  // Villagers
  const people = Math.min(30, Math.floor(s.res.population));
  for (let i = 0; i < people; i++) {
    const speed = (isCold(season) ? 6 : 14) + (i % 5) * 3;
    const span = W * 0.8;
    const raw = (t * speed + i * 137) % (span * 2);
    const x = W * 0.1 + (raw < span ? raw : span * 2 - raw);
    const y = top + 10 + ((i * 47) % Math.max(10, bottom - top - 16));
    const bob = Math.abs(Math.sin(t * 6 + i)) * 1.5;
    const shirt = ["#d9534f", "#4a78a8", "#e0a030", "#7a5ea8", "#3e8e4e"][i % 5];
    ctx.fillStyle = shirt;
    ctx.fillRect(x - 2.5, y - 8 - bob, 5, 6);
    ctx.fillStyle = "#f1c9a0";
    ctx.beginPath();
    ctx.arc(x, y - 10.5 - bob, 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (isCold(season)) {
      ctx.fillStyle = "#b33";
      ctx.fillRect(x - 2.6, y - 13.5 - bob, 5.2, 1.6);
    }
  }

  // Weather particles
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
      ctx.fillStyle = q.phase > 3 ? "#d9622b" : "#e8a53a";
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, q.r * 1.8, q.r, t + q.phase, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (season === "deep") {
    ctx.fillStyle = "rgba(120,150,190,0.18)";
    ctx.fillRect(0, 0, W, H);
  }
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

interface DrawOpts {
  season: Season;
  palette: Palette;
  frozen: boolean;
  damaged: boolean;
  disabled: boolean;
  t: number;
}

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
  if (snow) {
    ctx.fillStyle = "#fbfdff";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.32, y - h * 0.36);
    ctx.lineTo(x, y - h - 1.5);
    ctx.lineTo(x + w * 0.32, y - h * 0.36);
    ctx.lineTo(x + w * 0.18, y - h * 0.46);
    ctx.lineTo(x, y - h * 0.4);
    ctx.lineTo(x - w * 0.18, y - h * 0.46);
    ctx.closePath();
    ctx.fill();
  }
}

function house(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  wall: string,
  roofColor: string,
  snow: boolean,
) {
  const w = s * 0.62;
  const h = s * 0.4;
  ctx.fillStyle = wall;
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = "#5a3b26";
  ctx.fillRect(x - s * 0.07, y - h * 0.6, s * 0.14, h * 0.6);
  ctx.fillStyle = "#fff3b0";
  ctx.fillRect(x + w * 0.2, y - h * 0.75, s * 0.1, s * 0.1);
  roof(ctx, x, y - h + 1, w * 1.25, s * 0.36, roofColor, snow);
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, o: DrawOpts) {
  ctx.fillStyle = "#6b4a2e";
  ctx.fillRect(x - s * 0.04, y - s * 0.45, s * 0.08, s * 0.45);
  if (isCold(o.season)) {
    ctx.strokeStyle = "#6b4a2e";
    ctx.lineWidth = Math.max(1, s * 0.025);
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.35);
    ctx.lineTo(x - s * 0.15, y - s * 0.6);
    ctx.moveTo(x, y - s * 0.42);
    ctx.lineTo(x + s * 0.14, y - s * 0.66);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = o.palette.canopy;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.6, s * 0.22, 0, Math.PI * 2);
  ctx.arc(x - s * 0.14, y - s * 0.5, s * 0.16, 0, Math.PI * 2);
  ctx.arc(x + s * 0.14, y - s * 0.5, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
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
  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.45, s * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (id) {
    case "hut":
      house(ctx, x, y, s, "#b07a4a", snow ? "#b8a070" : "#d9b35b", snow);
      break;
    case "farm": {
      ctx.fillStyle = snow ? "#e3e9f0" : "#8a6a3e";
      ctx.fillRect(x - s * 0.48, y - s * 0.16, s * 0.96, s * 0.16);
      ctx.fillStyle = o.palette.crop;
      for (let i = 0; i < 6; i++)
        ctx.fillRect(x - s * 0.45 + i * s * 0.16, y - s * 0.15, s * 0.07, s * 0.14);
      ctx.fillStyle = "#b7413a";
      ctx.fillRect(x - s * 0.18, y - s * 0.46, s * 0.36, s * 0.28);
      roof(ctx, x, y - s * 0.45, s * 0.48, s * 0.2, "#7a2e28", snow);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - s * 0.05, y - s * 0.32, s * 0.1, s * 0.14);
      break;
    }
    case "lumber": {
      house(ctx, x - s * 0.08, y, s * 0.85, "#7a5232", "#5a3b26", snow);
      ctx.fillStyle = "#a0703f";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + s * 0.32, y - s * 0.06 - i * s * 0.09, s * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#e2c08f";
      ctx.beginPath();
      ctx.arc(x + s * 0.32, y - s * 0.06, s * 0.025, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "market": {
      ctx.fillStyle = "#8a5a32";
      ctx.fillRect(x - s * 0.36, y - s * 0.5, s * 0.04, s * 0.5);
      ctx.fillRect(x + s * 0.32, y - s * 0.5, s * 0.04, s * 0.5);
      ctx.fillStyle = "#c7954f";
      ctx.fillRect(x - s * 0.38, y - s * 0.22, s * 0.76, s * 0.22);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#fff" : "#d9534f";
        ctx.fillRect(x - s * 0.42 + i * s * 0.14, y - s * 0.58, s * 0.14, s * 0.14);
      }
      if (snow) {
        ctx.fillStyle = "#fbfdff";
        ctx.fillRect(x - s * 0.42, y - s * 0.62, s * 0.84, s * 0.05);
      }
      ctx.fillStyle = "#f0b13c";
      ctx.beginPath();
      ctx.arc(x - s * 0.15, y - s * 0.26, s * 0.05, 0, Math.PI * 2);
      ctx.arc(x + s * 0.1, y - s * 0.26, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "well": {
      ctx.fillStyle = "#9a9a9a";
      ctx.fillRect(x - s * 0.2, y - s * 0.22, s * 0.4, s * 0.22);
      ctx.fillStyle = o.frozen ? "#bfe3ff" : "#3a6fa0";
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.22, s * 0.2, s * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6b4a2e";
      ctx.fillRect(x - s * 0.2, y - s * 0.55, s * 0.035, s * 0.33);
      ctx.fillRect(x + s * 0.165, y - s * 0.55, s * 0.035, s * 0.33);
      roof(ctx, x, y - s * 0.52, s * 0.55, s * 0.18, "#7a2e28", snow);
      break;
    }
    case "park": {
      ctx.fillStyle = snow ? "#f3f7fb" : "#5ab14a";
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.04, s * 0.46, s * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      tree(ctx, x - s * 0.15, y - s * 0.02, s, o);
      ctx.fillStyle = "#8a5a32";
      ctx.fillRect(x + s * 0.1, y - s * 0.14, s * 0.28, s * 0.04);
      ctx.fillRect(x + s * 0.12, y - s * 0.1, s * 0.03, s * 0.08);
      ctx.fillRect(x + s * 0.33, y - s * 0.1, s * 0.03, s * 0.08);
      if (!snow) {
        ctx.fillStyle = "#ffd84a";
        ctx.fillRect(x + s * 0.2, y - s * 0.05, s * 0.03, s * 0.03);
        ctx.fillStyle = "#ff8fb1";
        ctx.fillRect(x - s * 0.35, y - s * 0.06, s * 0.03, s * 0.03);
      }
      break;
    }
    case "bakery": {
      house(ctx, x, y, s, "#f1dfb8", "#b7413a", snow);
      ctx.fillStyle = "#7a4a3a";
      ctx.fillRect(x + s * 0.14, y - s * 0.72, s * 0.08, s * 0.16);
      if (!o.disabled) {
        for (let i = 0; i < 3; i++) {
          const k = (o.t * 0.6 + i / 3) % 1;
          ctx.fillStyle = `rgba(230,230,230,${0.7 * (1 - k)})`;
          ctx.beginPath();
          ctx.arc(
            x + s * 0.18 + Math.sin(k * 6) * s * 0.04,
            y - s * (0.76 + k * 0.35),
            s * (0.04 + k * 0.05),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      break;
    }
  }

  if (o.damaged) {
    ctx.strokeStyle = "#3a2a20";
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.25, y - s * 0.75);
    ctx.lineTo(x + s * 0.2, y - s * 0.35);
    ctx.moveTo(x + s * 0.22, y - s * 0.72);
    ctx.lineTo(x - s * 0.2, y - s * 0.38);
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

function drawTownHall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  tier: number,
  season: Season,
) {
  const snow = isCold(season);
  if (tier === 0) {
    // A signpost and a flag where the town hall will be.
    ctx.fillStyle = "#6b4a2e";
    ctx.fillRect(x - s * 0.01, y - s * 0.4, s * 0.02, s * 0.4);
    ctx.fillStyle = "#d9534f";
    ctx.beginPath();
    ctx.moveTo(x + s * 0.01, y - s * 0.4);
    ctx.lineTo(x + s * 0.14, y - s * 0.35);
    ctx.lineTo(x + s * 0.01, y - s * 0.3);
    ctx.fill();
    return;
  }
  const w = s * (0.5 + tier * 0.12);
  const h = s * (0.22 + tier * 0.1);
  ctx.fillStyle = "#d8cdb8";
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = "#6a7f9a";
  for (let i = 0; i < tier + 2; i++) {
    ctx.fillRect(
      x - w / 2 + (i + 0.5) * (w / (tier + 2)) - s * 0.025,
      y - h * 0.75,
      s * 0.05,
      h * 0.3,
    );
  }
  ctx.fillStyle = "#5a3b26";
  ctx.fillRect(x - s * 0.05, y - h * 0.4, s * 0.1, h * 0.4);
  roof(ctx, x, y - h + 1, w * 1.15, s * (0.18 + tier * 0.03), "#4a5d7a", snow);
  const top = y - h - s * (0.18 + tier * 0.03);
  ctx.fillStyle = "#6b4a2e";
  ctx.fillRect(x - 1, top - s * 0.18, 2, s * 0.18);
  ctx.fillStyle = "#f0b13c";
  ctx.fillRect(x + 1, top - s * 0.18, s * 0.1, s * 0.06);
}
