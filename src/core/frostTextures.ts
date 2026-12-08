import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';

/**
 * Procedural art for the frost content (Level 1-3): snow tiles, ice slopes,
 * hazards, pickups, and the layered snowfield backdrop.
 *
 * Same approach as `textures.ts`: everything is drawn with the canvas API at
 * boot, so there are no downloads. Kept in its own module so the original
 * textures are untouched.
 */

export const FROST = {
  snowTop: 'frost-snow-top',
  snowFill: 'frost-snow-fill',
  iceOneway: 'frost-ice-oneway',
  slopeUp: 'frost-slope-up',
  slopeDown: 'frost-slope-down',
  iceSpike: 'frost-ice-spike',
  cactus1: 'frost-cactus-1',
  cactus2: 'frost-cactus-2',
  cactus3: 'frost-cactus-3',
  bomb: 'frost-bomb',
  bird: 'frost-bird',
  bubble: 'frost-bubble',
  bubbleItem: 'frost-bubble-item',
  cocoa: 'frost-cocoa',
  checkpoint: 'frost-checkpoint',
  flake: 'frost-flake',
  flakeBig: 'frost-flake-big',
  ring: 'frost-ring',
  bgSky: 'frost-bg-sky',
  bgHaze: 'frost-bg-haze',
  bgRocks: 'frost-bg-rocks',
  bgHills: 'frost-bg-hills',
  bgDrifts: 'frost-bg-drifts',
} as const;

/** Width of each repeating backdrop strip. Elements wrap so the seam is invisible. */
export const BG_STRIP_WIDTH = 1024;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, w: number, h: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) texture.add(i, 0, i * w, 0, w, h);
}

/* ------------------------------------------------------------------ tiles */

const ROCK = '#4a5d78';
const ROCK_DARK = '#3a4a62';
const SNOW = '#eef6ff';
const SNOW_SHADE = '#c3d6ec';
const ICE = '#9fe3ff';

function rockTexture(ctx: Ctx, seed: number, clipToSlope?: 'up' | 'down'): void {
  ctx.save();
  if (clipToSlope) {
    ctx.beginPath();
    if (clipToSlope === 'up') {
      ctx.moveTo(0, 32);
      ctx.lineTo(32, 0);
      ctx.lineTo(32, 32);
    } else {
      ctx.moveTo(0, 0);
      ctx.lineTo(32, 32);
      ctx.lineTo(0, 32);
    }
    ctx.closePath();
    ctx.clip();
  }
  ctx.fillStyle = ROCK;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 22, 32, 10);
  const rand = seededRandom(seed);
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(rand() * 30);
    const y = Math.floor(rand() * 30);
    ctx.fillStyle = rand() > 0.5 ? ROCK_DARK : '#5b7090';
    ctx.fillRect(x, y, 2 + Math.floor(rand() * 2), 2);
  }
  // frozen crystal flecks
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(159, 227, 255, 0.55)';
    ctx.fillRect(Math.floor(rand() * 30), Math.floor(rand() * 30), 1, 1);
  }
  ctx.restore();
}

function drawSnowFill(ctx: Ctx): void {
  rockTexture(ctx, 11);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawSnowTop(ctx: Ctx): void {
  rockTexture(ctx, 23);
  // snow cap with a soft lumpy lower edge
  ctx.fillStyle = SNOW_SHADE;
  ctx.fillRect(0, 0, 32, 11);
  ctx.fillStyle = SNOW;
  ctx.fillRect(0, 0, 32, 8);
  const bumps = [4, 11, 19, 27];
  for (const x of bumps) {
    circle(ctx, x, 10, 3);
    ctx.fillStyle = SNOW_SHADE;
    ctx.fill();
  }
  // icicles
  ctx.fillStyle = ICE;
  for (const [x, h] of [
    [7, 6],
    [15, 4],
    [24, 7],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 2, 11);
    ctx.lineTo(x + 2, 11);
    ctx.lineTo(x, 11 + h);
    ctx.closePath();
    ctx.fill();
  }
  // sparkle on the surface
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(5, 2, 2, 1);
  ctx.fillRect(21, 3, 1, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 31, 32, 1);
}

function drawIceOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(159, 227, 255, 0.85)';
  ctx.fillRect(0, 0, 32, 10);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(80, 150, 200, 0.6)';
  ctx.fillRect(0, 8, 32, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillRect(6, 4, 6, 1);
  ctx.fillRect(20, 5, 4, 1);
  // little hanging drips
  ctx.fillStyle = 'rgba(159, 227, 255, 0.85)';
  for (const x of [5, 16, 27]) {
    ctx.beginPath();
    ctx.moveTo(x - 2, 10);
    ctx.lineTo(x + 2, 10);
    ctx.lineTo(x, 15);
    ctx.closePath();
    ctx.fill();
  }
}

/** Slope tiles: rock under a 45° line, with a glassy ice crust on top. */
function drawSlope(ctx: Ctx, dir: 'up' | 'down'): void {
  ctx.clearRect(0, 0, 32, 32);
  rockTexture(ctx, dir === 'up' ? 31 : 37, dir);
  ctx.lineCap = 'square';
  const line = (width: number, color: string, offset: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    if (dir === 'up') {
      ctx.moveTo(0, 32 + offset);
      ctx.lineTo(32, 0 + offset);
    } else {
      ctx.moveTo(0, 0 + offset);
      ctx.lineTo(32, 32 + offset);
    }
    ctx.stroke();
  };
  line(9, SNOW_SHADE, 4);
  line(6, ICE, 2);
  line(2, '#ffffff', 0);
}

function drawIceSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#5d7fa3';
  ctx.fillRect(0, 28, 32, 4);
  const spikes = [
    [2, 10, 13],
    [10, 18, 4],
    [18, 26, 10],
    [24, 32, 16],
  ];
  for (const [x0, x1, tip] of spikes) {
    ctx.fillStyle = ICE;
    ctx.beginPath();
    ctx.moveTo(x0, 30);
    ctx.lineTo((x0 + x1) / 2, tip);
    ctx.lineTo(x1, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(x0 + 1, 30);
    ctx.lineTo((x0 + x1) / 2, tip + 1);
    ctx.lineTo((x0 + x1) / 2, 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20, 50, 80, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 28.5, 31, 3);
}

/**
 * An ice "cactus": a frozen column with crystal thorns on every side.
 * Touching any part of it hurts. Drawn 1, 2, or 3 tiles tall.
 */
function drawCactus(ctx: Ctx, tiles: number): void {
  const h = tiles * 32;
  ctx.clearRect(0, 0, 32, h);
  const top = 6;
  // trunk
  ctx.fillStyle = '#6fb4d9';
  ctx.beginPath();
  ctx.moveTo(10, h);
  ctx.lineTo(10, top + 6);
  ctx.quadraticCurveTo(16, top - 4, 22, top + 6);
  ctx.lineTo(22, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b8ecff';
  ctx.fillRect(12, top + 6, 3, h - top - 8);
  ctx.fillStyle = '#3f7fa8';
  ctx.fillRect(20, top + 8, 2, h - top - 8);
  // arms on taller cacti
  if (tiles >= 2) {
    ctx.fillStyle = '#6fb4d9';
    ctx.fillRect(3, 30, 7, 6);
    ctx.fillRect(3, 18, 5, 14);
    ctx.fillRect(22, 40, 7, 6);
    ctx.fillRect(24, 28, 5, 14);
  }
  // thorns
  ctx.fillStyle = '#ffffff';
  const rand = seededRandom(40 + tiles);
  for (let y = top + 4; y < h - 2; y += 7) {
    const jitter = Math.floor(rand() * 3);
    ctx.beginPath();
    ctx.moveTo(10, y + jitter);
    ctx.lineTo(5, y + jitter - 2);
    ctx.lineTo(10, y + jitter + 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22, y + 3 - jitter);
    ctx.lineTo(27, y + 1 - jitter);
    ctx.lineTo(22, y + 5 - jitter);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(14, top + 1);
  ctx.lineTo(16, top - 5);
  ctx.lineTo(18, top + 1);
  ctx.fill();
  // snow on base
  ctx.fillStyle = SNOW;
  ctx.fillRect(6, h - 4, 20, 4);
}

/* ------------------------------------------------------------ hazards/items */

function drawBomb(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 14, 9);
  ctx.fillStyle = '#1f2633';
  ctx.fill();
  circle(ctx, 12, 14, 7);
  ctx.fillStyle = '#2f3a4d';
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(7, 9, 3, 2);
  // frost band
  ctx.fillStyle = ICE;
  ctx.fillRect(4, 14, 16, 2);
  // cap + fuse
  ctx.fillStyle = '#8a97a8';
  ctx.fillRect(10, 3, 5, 4);
  ctx.strokeStyle = '#c9a26b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 4);
  ctx.quadraticCurveTo(19, 0, 21, 3);
  ctx.stroke();
}

/** Two-frame frost hawk, 32×24 per frame. */
function drawBird(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 24);
  const frame = (ox: number, wingUp: boolean) => {
    // body
    ctx.fillStyle = '#2b3f63';
    ctx.beginPath();
    ctx.ellipse(ox + 16, 14, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath();
    ctx.ellipse(ox + 14, 16, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // head + beak (faces left; flipX turns it)
    circle(ctx, ox + 8, 11, 4);
    ctx.fillStyle = '#2b3f63';
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(ox + 4, 11);
    ctx.lineTo(ox + 0, 13);
    ctx.lineTo(ox + 4, 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5d73';
    ctx.fillRect(ox + 6, 9, 2, 2);
    // tail
    ctx.fillStyle = '#1d2c47';
    ctx.beginPath();
    ctx.moveTo(ox + 24, 12);
    ctx.lineTo(ox + 31, 9);
    ctx.lineTo(ox + 30, 16);
    ctx.closePath();
    ctx.fill();
    // wing
    ctx.fillStyle = '#cfe3ff';
    ctx.beginPath();
    if (wingUp) {
      ctx.moveTo(ox + 12, 11);
      ctx.lineTo(ox + 22, 0);
      ctx.lineTo(ox + 24, 11);
    } else {
      ctx.moveTo(ox + 12, 14);
      ctx.lineTo(ox + 22, 23);
      ctx.lineTo(ox + 24, 14);
    }
    ctx.closePath();
    ctx.fill();
  };
  frame(0, true);
  frame(32, false);
}

function drawBubble(ctx: Ctx): void {
  ctx.clearRect(0, 0, 48, 48);
  circle(ctx, 24, 24, 22);
  ctx.fillStyle = 'rgba(159, 227, 255, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 240, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(24, 24, 16, Math.PI * 1.1, Math.PI * 1.45);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(30, 12, 3, 3);
}

function drawBubbleItem(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = 'rgba(159, 227, 255, 0.35)';
  ctx.fill();
  ctx.strokeStyle = '#dff6ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // little shield emblem
  ctx.fillStyle = '#4fc3f7';
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(16, 8);
  ctx.lineTo(16, 13);
  ctx.lineTo(12, 17);
  ctx.lineTo(8, 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10, 9, 2, 4);
}

/** Hot cocoa: the healing item. */
function drawCocoa(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  // steam
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.5;
  for (const x of [9, 14]) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.quadraticCurveTo(x - 3, 5, x, 2);
    ctx.stroke();
  }
  // mug
  ctx.fillStyle = '#ef476f';
  ctx.fillRect(5, 9, 13, 12);
  ctx.fillStyle = '#ff8ba5';
  ctx.fillRect(6, 10, 3, 10);
  ctx.strokeStyle = '#ef476f';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(19, 15, 3.5, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = '#6b3d26';
  ctx.fillRect(6, 9, 11, 2);
  // heart
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 14, 2, 2);
  ctx.fillRect(12, 14, 2, 2);
  ctx.fillRect(10, 15, 3, 2);
  ctx.fillRect(11, 17, 1, 1);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 9.5, 12, 11);
}

/** Two frames, 32×64 each: an unlit and a lit frost beacon. */
function drawCheckpoint(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 64);
  const frame = (ox: number, lit: boolean) => {
    ctx.fillStyle = '#8a97a8';
    ctx.fillRect(ox + 14, 10, 4, 54);
    ctx.fillStyle = '#c9d1d9';
    ctx.fillRect(ox + 14, 10, 1, 54);
    ctx.fillStyle = SNOW;
    ctx.fillRect(ox + 9, 60, 14, 4);
    // crystal on top
    ctx.fillStyle = lit ? '#7ef2d0' : '#56657a';
    ctx.beginPath();
    ctx.moveTo(ox + 16, 0);
    ctx.lineTo(ox + 22, 8);
    ctx.lineTo(ox + 16, 14);
    ctx.lineTo(ox + 10, 8);
    ctx.closePath();
    ctx.fill();
    // banner
    ctx.fillStyle = lit ? '#4fc3f7' : '#46546a';
    ctx.beginPath();
    ctx.moveTo(ox + 18, 16);
    ctx.lineTo(ox + 31, 21);
    ctx.lineTo(ox + 18, 27);
    ctx.closePath();
    ctx.fill();
    if (lit) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 15, 5, 2, 2);
    }
  };
  frame(0, false);
  frame(32, true);
}

/** Six-armed snow crystal. */
function drawCrystal(ctx: Ctx, size: number): void {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = size / 2 - 1;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = size >= 16 ? 1.5 : 1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (size >= 16) {
      // little barbs
      const bx = c + Math.cos(a) * r * 0.55;
      const by = c + Math.sin(a) * r * 0.55;
      for (const side of [-1, 1]) {
        const ba = a + side * 0.7;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * r * 0.35, by + Math.sin(ba) * r * 0.35);
        ctx.stroke();
      }
    }
  }
  circle(ctx, c, c, size >= 16 ? 1.5 : 1);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function drawRing(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 64);
  circle(ctx, 32, 32, 29);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
}

/* ---------------------------------------------------------------- backdrop */

/**
 * The backdrop is modelled on a moonlit snowfield: deep blue night sky that
 * fades to pale ice at the horizon, drifting haze, distant rock outcrops,
 * frosted trees, and a soft rolling snowfield in front.
 */
function drawSky(ctx: Ctx): void {
  const h = GAME.HEIGHT;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b1426');
  g.addColorStop(0.35, '#1d2e4a');
  g.addColorStop(0.62, '#4f6a8e');
  g.addColorStop(0.8, '#9cb5d2');
  g.addColorStop(1, '#c9d9ea');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, h);
}

/** Repeats an element at x and x ± width so the strip tiles seamlessly. */
function wrapped(width: number, x: number, draw: (x: number) => void): void {
  draw(x);
  draw(x - width);
  draw(x + width);
}

function drawHaze(ctx: Ctx): void {
  const w = BG_STRIP_WIDTH;
  ctx.clearRect(0, 0, w, 320);
  const rand = seededRandom(91);
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = 20 + rand() * 230;
    const rx = 90 + rand() * 170;
    const ry = 14 + rand() * 30;
    const alpha = 0.06 + rand() * 0.1;
    wrapped(w, x, (cx) => {
      const g = ctx.createRadialGradient(cx, y, 0, cx, y, rx);
      g.addColorStop(0, `rgba(170, 195, 225, ${alpha})`);
      g.addColorStop(1, 'rgba(170, 195, 225, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function drawRocks(ctx: Ctx): void {
  const w = BG_STRIP_WIDTH;
  const h = GAME.HEIGHT;
  ctx.clearRect(0, 0, w, h);
  const rand = seededRandom(17);
  const base = h - 150;
  for (let i = 0; i < 7; i++) {
    const x = (i / 7) * w + rand() * 60;
    const width = 70 + rand() * 120;
    const height = 50 + rand() * 120;
    const points: Array<[number, number]> = [];
    const steps = 7;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = -width / 2 + t * width;
      const bump = Math.sin(t * Math.PI) * height * (0.75 + rand() * 0.35);
      points.push([px, base - bump]);
    }
    wrapped(w, x, (cx) => {
      // dark body
      ctx.fillStyle = '#3e5470';
      ctx.beginPath();
      ctx.moveTo(cx - width / 2, base + 40);
      for (const [px, py] of points) ctx.lineTo(cx + px, py);
      ctx.lineTo(cx + width / 2, base + 40);
      ctx.closePath();
      ctx.fill();
      // moonlit left face
      ctx.fillStyle = 'rgba(160, 185, 215, 0.35)';
      ctx.beginPath();
      ctx.moveTo(cx - width / 2, base + 40);
      for (const [px, py] of points.slice(0, 4)) ctx.lineTo(cx + px, py);
      ctx.lineTo(cx, base + 40);
      ctx.closePath();
      ctx.fill();
      // snow caps
      ctx.fillStyle = 'rgba(225, 238, 252, 0.85)';
      for (const [px, py] of points.slice(2, 6)) {
        ctx.beginPath();
        ctx.ellipse(cx + px, py + 4, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  // a misty band at the base so the rocks sink into the haze
  const g = ctx.createLinearGradient(0, base - 30, 0, base + 40);
  g.addColorStop(0, 'rgba(156, 181, 210, 0)');
  g.addColorStop(1, 'rgba(156, 181, 210, 0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, base - 30, w, 70);
}

/** Frosted tree: pale branching strokes, like hoarfrost on bare wood. */
function frostTree(ctx: Ctx, x: number, baseY: number, height: number, seed: number): void {
  const rand = seededRandom(seed);
  const branch = (bx: number, by: number, angle: number, length: number, depth: number) => {
    const ex = bx + Math.cos(angle) * length;
    const ey = by + Math.sin(angle) * length;
    ctx.strokeStyle = depth > 2 ? 'rgba(120, 145, 175, 0.95)' : 'rgba(230, 242, 255, 0.9)';
    ctx.lineWidth = Math.max(1, depth * 1.1);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (depth <= 0) {
      ctx.fillStyle = 'rgba(240, 248, 255, 0.85)';
      ctx.fillRect(ex - 1, ey - 1, 3, 3);
      return;
    }
    const n = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const spread = 0.35 + rand() * 0.5;
      branch(ex, ey, angle + (i - (n - 1) / 2) * spread, length * (0.62 + rand() * 0.12), depth - 1);
    }
  };
  branch(x, baseY, -Math.PI / 2, height * 0.32, 4);
}

function drawHills(ctx: Ctx): void {
  const w = BG_STRIP_WIDTH;
  const h = GAME.HEIGHT;
  ctx.clearRect(0, 0, w, h);
  const base = h - 120;
  // rolling snow hills, drawn as a sine-sum ridge so the strip wraps cleanly
  const ridge = (x: number) =>
    base -
    40 * Math.sin((x / w) * Math.PI * 2 * 2) -
    22 * Math.sin((x / w) * Math.PI * 2 * 5 + 1.3);
  const g = ctx.createLinearGradient(0, base - 70, 0, h);
  g.addColorStop(0, '#b9cde3');
  g.addColorStop(1, '#8aa3c1');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, ridge(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // ridge highlight
  ctx.strokeStyle = 'rgba(240, 248, 255, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 8) {
    if (x === 0) ctx.moveTo(x, ridge(x));
    else ctx.lineTo(x, ridge(x));
  }
  ctx.stroke();
  // frosted trees on the ridge
  const rand = seededRandom(5);
  for (let i = 0; i < 6; i++) {
    const x = 60 + (i / 6) * w + rand() * 80;
    const tx = x % w;
    wrapped(w, tx, (cx) => frostTree(ctx, cx, ridge(tx) + 6, 70 + rand() * 50, 100 + i));
  }
}

function drawDrifts(ctx: Ctx): void {
  const w = BG_STRIP_WIDTH;
  const h = GAME.HEIGHT;
  ctx.clearRect(0, 0, w, h);
  const base = h - 60;
  const ridge = (x: number) =>
    base - 18 * Math.sin((x / w) * Math.PI * 2 * 3 + 0.4) - 10 * Math.sin((x / w) * Math.PI * 2 * 7);
  const g = ctx.createLinearGradient(0, base - 30, 0, h);
  g.addColorStop(0, '#e4eefa');
  g.addColorStop(1, '#b4c8df');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, ridge(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // wind-blown texture streaks
  const rand = seededRandom(63);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = ridge(x) + 8 + rand() * 50;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + rand() * 20, y - 1);
    ctx.stroke();
  }
  // frosty grass tufts
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = ridge(x) + 4;
    wrapped(w, x, (cx) => {
      ctx.strokeStyle = 'rgba(205, 222, 240, 0.95)';
      for (let b = -3; b <= 3; b++) {
        ctx.beginPath();
        ctx.moveTo(cx + b, y);
        ctx.lineTo(cx + b * 2.6, y - 8 - Math.abs(3 - Math.abs(b)) * 3);
        ctx.stroke();
      }
    });
  }
  // one big frosted bush per strip, like the photo's foreground trees
  frostTree(ctx, w * 0.82, ridge(w * 0.82) + 4, 120, 777);
}

/* ------------------------------------------------------------------- entry */

export function createFrostTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, FROST.snowTop, 32, 32, drawSnowTop);
  makeCanvas(scene, FROST.snowFill, 32, 32, drawSnowFill);
  makeCanvas(scene, FROST.iceOneway, 32, 32, drawIceOneway);
  makeCanvas(scene, FROST.slopeUp, 32, 32, (ctx) => drawSlope(ctx, 'up'));
  makeCanvas(scene, FROST.slopeDown, 32, 32, (ctx) => drawSlope(ctx, 'down'));
  makeCanvas(scene, FROST.iceSpike, 32, 32, drawIceSpike);
  makeCanvas(scene, FROST.cactus1, 32, 32, (ctx) => drawCactus(ctx, 1));
  makeCanvas(scene, FROST.cactus2, 32, 64, (ctx) => drawCactus(ctx, 2));
  makeCanvas(scene, FROST.cactus3, 32, 96, (ctx) => drawCactus(ctx, 3));
  makeCanvas(scene, FROST.bomb, 24, 24, drawBomb);
  makeCanvas(scene, FROST.bird, 64, 24, drawBird);
  addStripFrames(scene, FROST.bird, 2, 32, 24);
  makeCanvas(scene, FROST.bubble, 48, 48, drawBubble);
  makeCanvas(scene, FROST.bubbleItem, 24, 24, drawBubbleItem);
  makeCanvas(scene, FROST.cocoa, 24, 24, drawCocoa);
  makeCanvas(scene, FROST.checkpoint, 64, 64, drawCheckpoint);
  addStripFrames(scene, FROST.checkpoint, 2, 32, 64);
  makeCanvas(scene, FROST.flake, 8, 8, (ctx) => drawCrystal(ctx, 8));
  makeCanvas(scene, FROST.flakeBig, 18, 18, (ctx) => drawCrystal(ctx, 18));
  makeCanvas(scene, FROST.ring, 64, 64, drawRing);
  makeCanvas(scene, FROST.bgSky, 8, GAME.HEIGHT, drawSky);
  makeCanvas(scene, FROST.bgHaze, BG_STRIP_WIDTH, 320, drawHaze);
  makeCanvas(scene, FROST.bgRocks, BG_STRIP_WIDTH, GAME.HEIGHT, drawRocks);
  makeCanvas(scene, FROST.bgHills, BG_STRIP_WIDTH, GAME.HEIGHT, drawHills);
  makeCanvas(scene, FROST.bgDrifts, BG_STRIP_WIDTH, GAME.HEIGHT, drawDrifts);

  if (!scene.anims.exists('frost-bird-flap')) {
    scene.anims.create({
      key: 'frost-bird-flap',
      frames: [
        { key: FROST.bird, frame: 0 },
        { key: FROST.bird, frame: 1 },
      ],
      frameRate: 8,
      repeat: -1,
    });
  }
}
