import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';

/**
 * Procedural art for Level 1-4 (desert boss arena): sandstone tiles, the Evil
 * King, the dragon companion, boss attacks, and the dune backdrop.
 *
 * Same approach as `textures.ts` and `frostTextures.ts`: canvas drawing at
 * boot, no downloads.
 */

export const DESERT = {
  sandTop: 'desert-sand-top',
  sandFill: 'desert-sand-fill',
  slab: 'desert-slab',
  gate: 'desert-gate',
  king: 'desert-king',
  crown: 'desert-crown',
  dragon: 'desert-dragon',
  fireball: 'desert-fireball',
  orb: 'desert-orb',
  shockwave: 'desert-shockwave',
  meteor: 'desert-meteor',
  marker: 'desert-marker',
  grain: 'desert-grain',
  bgSky: 'desert-bg-sky',
  bgFar: 'desert-bg-far',
  bgMid: 'desert-bg-mid',
  bgNear: 'desert-bg-near',
} as const;

export const KING_FRAME = { w: 64, h: 80, idle: 0, cast: 1, stunned: 2, hurt: 3, fallen: 4 } as const;
export const DRAGON_FRAME = { w: 40, h: 32 } as const;

/** Width of each repeating backdrop strip. */
export const DUNE_STRIP_WIDTH = 1024;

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

const SAND = '#e9a25d';
const SAND_LIGHT = '#f6c88c';
const SAND_DARK = '#c47a3c';
const STONE = '#b0683a';
const STONE_DARK = '#8f4f2a';

function sandstone(ctx: Ctx, seed: number): void {
  ctx.fillStyle = STONE;
  ctx.fillRect(0, 0, 32, 32);
  // stratified layers, like wind-cut sandstone
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(0, 9, 32, 2);
  ctx.fillRect(0, 21, 32, 2);
  ctx.fillStyle = 'rgba(255, 220, 170, 0.18)';
  ctx.fillRect(0, 11, 32, 3);
  ctx.fillRect(0, 23, 32, 3);
  const rand = seededRandom(seed);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(80, 35, 10, 0.35)' : 'rgba(255, 215, 160, 0.3)';
    ctx.fillRect(Math.floor(rand() * 30), Math.floor(rand() * 30), 2, 1);
  }
  ctx.strokeStyle = 'rgba(60, 25, 5, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawSandFill(ctx: Ctx): void {
  sandstone(ctx, 3);
}

function drawSandTop(ctx: Ctx): void {
  sandstone(ctx, 9);
  // sand drift on top with wind ripples
  ctx.fillStyle = SAND_DARK;
  ctx.fillRect(0, 0, 32, 10);
  ctx.fillStyle = SAND;
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = SAND_LIGHT;
  ctx.fillRect(0, 0, 32, 2);
  ctx.strokeStyle = 'rgba(170, 95, 40, 0.6)';
  ctx.lineWidth = 1;
  for (const y of [4, 6]) {
    ctx.beginPath();
    for (let x = 0; x <= 32; x += 4) ctx.lineTo(x, y + (x % 8 === 0 ? 0 : 1));
    ctx.stroke();
  }
  for (const x of [5, 18, 27]) {
    circle(ctx, x, 10, 2.5);
    ctx.fillStyle = SAND_DARK;
    ctx.fill();
  }
}

function drawSlab(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(0, 2, 32, 10);
  ctx.fillStyle = '#c98a55';
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = SAND_LIGHT;
  ctx.fillRect(0, 0, 32, 2);
  ctx.fillStyle = 'rgba(60, 25, 5, 0.35)';
  ctx.fillRect(15, 2, 1, 8);
}

/** The arena gate: a carved block with the king's sigil. */
function drawGate(ctx: Ctx): void {
  sandstone(ctx, 17);
  ctx.fillStyle = '#5b2a6e';
  ctx.beginPath();
  ctx.moveTo(16, 8);
  ctx.lineTo(23, 16);
  ctx.lineTo(16, 24);
  ctx.lineTo(9, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff5d73';
  ctx.fillRect(15, 15, 2, 2);
}

/* ------------------------------------------------------------------- king */

/**
 * The Evil King, 64×80, three frames:
 *   0 idle     staff at his side
 *   1 cast     staff raised, eyes blazing (telegraph for volleys)
 *   2 stunned  crown knocked crooked, dizzy eyes (vulnerable!)
 *   3 hurt     recoiling, eyes squeezed shut
 *   4 fallen   crown cracked, light gone from his eyes (death animation)
 */
function drawKing(ctx: Ctx): void {
  ctx.clearRect(0, 0, KING_FRAME.w * 5, KING_FRAME.h);
  const frame = (index: number) => {
    const ox = index * KING_FRAME.w;
    const stunned = index === KING_FRAME.stunned;
    const cast = index === KING_FRAME.cast;
    const hurt = index === KING_FRAME.hurt;
    const fallen = index === KING_FRAME.fallen;

    // cape
    ctx.fillStyle = '#3a1747';
    ctx.beginPath();
    ctx.moveTo(ox + 14, 30);
    ctx.lineTo(ox + 50, 30);
    ctx.lineTo(ox + 58, 80);
    ctx.lineTo(ox + 6, 80);
    ctx.closePath();
    ctx.fill();
    // robe
    ctx.fillStyle = '#6a2c82';
    ctx.beginPath();
    ctx.moveTo(ox + 20, 30);
    ctx.lineTo(ox + 44, 30);
    ctx.lineTo(ox + 50, 80);
    ctx.lineTo(ox + 14, 80);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8e44ad';
    ctx.fillRect(ox + 22, 32, 4, 46);
    // gold trim + belt
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(ox + 14, 76, 36, 4);
    ctx.fillRect(ox + 21, 50, 22, 4);
    ctx.fillStyle = '#ff3b5c';
    ctx.fillRect(ox + 30, 50, 4, 4);

    // head
    ctx.fillStyle = '#b9a7c9';
    ctx.beginPath();
    ctx.ellipse(ox + 32, 22, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // beard
    ctx.fillStyle = '#2b1633';
    ctx.beginPath();
    ctx.moveTo(ox + 22, 24);
    ctx.lineTo(ox + 42, 24);
    ctx.lineTo(ox + 32, 40);
    ctx.closePath();
    ctx.fill();
    // eyes
    if (hurt) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + 25, 17);
      ctx.lineTo(ox + 29, 19);
      ctx.lineTo(ox + 25, 21);
      ctx.moveTo(ox + 39, 17);
      ctx.lineTo(ox + 35, 19);
      ctx.lineTo(ox + 39, 21);
      ctx.stroke();
    } else if (fallen) {
      ctx.fillStyle = '#4a3a55';
      ctx.fillRect(ox + 25, 18, 5, 3);
      ctx.fillRect(ox + 34, 18, 5, 3);
    } else if (stunned) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      for (const ex of [27, 37]) {
        ctx.beginPath();
        ctx.moveTo(ox + ex - 2, 17);
        ctx.lineTo(ox + ex + 2, 21);
        ctx.moveTo(ox + ex + 2, 17);
        ctx.lineTo(ox + ex - 2, 21);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = cast ? '#ffe066' : '#ff3b5c';
      ctx.fillRect(ox + 25, 18, 5, 3);
      ctx.fillRect(ox + 34, 18, 5, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 26, 18, 1, 1);
      ctx.fillRect(ox + 35, 18, 1, 1);
    }

    // crown
    ctx.save();
    if (stunned || hurt || fallen) {
      const tilt = stunned ? 0.45 : hurt ? 0.18 : -0.3;
      ctx.translate(ox + 40, 8);
      ctx.rotate(tilt);
      ctx.translate(-(ox + 40), -8);
    }
    ctx.fillStyle = stunned ? '#ffe9a8' : fallen ? '#a88a3e' : '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(ox + 21, 12);
    ctx.lineTo(ox + 21, 2);
    ctx.lineTo(ox + 26, 7);
    ctx.lineTo(ox + 32, 0);
    ctx.lineTo(ox + 38, 7);
    ctx.lineTo(ox + 43, 2);
    ctx.lineTo(ox + 43, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fallen ? '#5a2a35' : '#ff3b5c';
    ctx.fillRect(ox + 30, 6, 4, 4);
    if (fallen) {
      // a crack through the crown
      ctx.strokeStyle = '#2b1633';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + 32, 0);
      ctx.lineTo(ox + 30, 5);
      ctx.lineTo(ox + 34, 8);
      ctx.lineTo(ox + 31, 12);
      ctx.stroke();
    }
    ctx.restore();

    // staff
    ctx.strokeStyle = '#4a2a14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (cast) {
      ctx.moveTo(ox + 50, 44);
      ctx.lineTo(ox + 58, 4);
    } else {
      ctx.moveTo(ox + 52, 78);
      ctx.lineTo(ox + 52, 30);
    }
    ctx.stroke();
    const gemX = cast ? ox + 58 : ox + 52;
    const gemY = cast ? 4 : 28;
    circle(ctx, gemX, gemY, cast ? 5 : 4);
    ctx.fillStyle = cast ? '#d58bff' : '#9b4dca';
    ctx.fill();
    // hand
    ctx.fillStyle = '#b9a7c9';
    circle(ctx, cast ? ox + 52 : ox + 50, cast ? 36 : 50, 3);
    ctx.fill();
  };
  for (let i = 0; i < 5; i++) frame(i);
}

function drawCrown(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 16);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.moveTo(1, 15);
  ctx.lineTo(1, 4);
  ctx.lineTo(6, 9);
  ctx.lineTo(12, 1);
  ctx.lineTo(18, 9);
  ctx.lineTo(23, 4);
  ctx.lineTo(23, 15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff3b5c';
  ctx.fillRect(10, 8, 4, 4);
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(3, 11, 18, 1);
}

/* ----------------------------------------------------------------- dragon */

/** Ember the dragon, two frames 40×32 (wings up / down). Faces right. */
function drawDragon(ctx: Ctx): void {
  ctx.clearRect(0, 0, DRAGON_FRAME.w * 2, DRAGON_FRAME.h);
  const frame = (ox: number, wingsUp: boolean) => {
    // tail
    ctx.fillStyle = '#2f9e6b';
    ctx.beginPath();
    ctx.moveTo(ox + 12, 19);
    ctx.lineTo(ox + 1, 24);
    ctx.lineTo(ox + 4, 18);
    ctx.closePath();
    ctx.fill();
    // wing (behind)
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    if (wingsUp) {
      ctx.moveTo(ox + 14, 14);
      ctx.lineTo(ox + 12, 1);
      ctx.lineTo(ox + 26, 12);
    } else {
      ctx.moveTo(ox + 14, 18);
      ctx.lineTo(ox + 10, 30);
      ctx.lineTo(ox + 26, 19);
    }
    ctx.closePath();
    ctx.fill();
    // body
    ctx.fillStyle = '#3cc47f';
    ctx.beginPath();
    ctx.ellipse(ox + 19, 18, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe1a0';
    ctx.beginPath();
    ctx.ellipse(ox + 20, 21, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // head + snout
    ctx.fillStyle = '#3cc47f';
    circle(ctx, ox + 30, 12, 6);
    ctx.fill();
    ctx.fillRect(ox + 30, 11, 9, 5);
    ctx.fillStyle = '#2f9e6b';
    ctx.fillRect(ox + 37, 12, 2, 1);
    // horns
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(ox + 27, 7);
    ctx.lineTo(ox + 25, 2);
    ctx.lineTo(ox + 30, 6);
    ctx.closePath();
    ctx.fill();
    // eye
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 30, 9, 3, 3);
    ctx.fillStyle = '#241a12';
    ctx.fillRect(ox + 31, 10, 2, 2);
    // feet
    ctx.fillStyle = '#2f9e6b';
    ctx.fillRect(ox + 15, 24, 3, 3);
    ctx.fillRect(ox + 21, 24, 3, 3);
    // wing front highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(ox + 16, 14, 6, 1);
  };
  frame(0, true);
  frame(DRAGON_FRAME.w, false);
}

function drawFireball(ctx: Ctx): void {
  ctx.clearRect(0, 0, 16, 16);
  circle(ctx, 8, 8, 7);
  ctx.fillStyle = 'rgba(255, 120, 40, 0.6)';
  ctx.fill();
  circle(ctx, 8, 8, 5);
  ctx.fillStyle = '#ffb347';
  ctx.fill();
  circle(ctx, 9, 7, 2.5);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
}

/* ----------------------------------------------------------- boss attacks */

function drawOrb(ctx: Ctx): void {
  ctx.clearRect(0, 0, 18, 18);
  circle(ctx, 9, 9, 8);
  ctx.fillStyle = 'rgba(155, 77, 202, 0.55)';
  ctx.fill();
  circle(ctx, 9, 9, 5);
  ctx.fillStyle = '#5b1f7a';
  ctx.fill();
  circle(ctx, 8, 8, 2);
  ctx.fillStyle = '#e8b3ff';
  ctx.fill();
}

function drawShockwave(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 24);
  const g = ctx.createLinearGradient(0, 24, 0, 0);
  g.addColorStop(0, 'rgba(155, 77, 202, 0.95)');
  g.addColorStop(1, 'rgba(255, 120, 200, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.quadraticCurveTo(16, -6, 32, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f5d0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 24);
  ctx.quadraticCurveTo(16, 4, 28, 24);
  ctx.stroke();
}

function drawMeteor(ctx: Ctx): void {
  ctx.clearRect(0, 0, 26, 26);
  ctx.fillStyle = '#8f4f2a';
  ctx.beginPath();
  ctx.moveTo(4, 10);
  ctx.lineTo(10, 3);
  ctx.lineTo(19, 4);
  ctx.lineTo(24, 12);
  ctx.lineTo(20, 22);
  ctx.lineTo(9, 23);
  ctx.lineTo(3, 17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c98a55';
  ctx.fillRect(9, 7, 6, 4);
  ctx.fillStyle = '#ff7a3d';
  ctx.fillRect(13, 15, 4, 3);
  ctx.strokeStyle = 'rgba(40, 15, 5, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Floor warning for falling debris. */
function drawMarker(ctx: Ctx): void {
  ctx.clearRect(0, 0, 40, 10);
  ctx.fillStyle = 'rgba(40, 10, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(20, 5, 19, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff3b5c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(20, 5, 17, 3, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/* --------------------------------------------------------------- backdrop */

/**
 * Modelled on a photo of dunes at sunset: sharp crests lit from the left,
 * deep shadowed lee faces, layer upon layer into haze, and a small camel
 * caravan crossing a lit slope with long shadows.
 */
function drawSky(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, GAME.HEIGHT);
  g.addColorStop(0, '#c86d3a');
  g.addColorStop(0.35, '#e9a46c');
  g.addColorStop(0.6, '#f6c995');
  g.addColorStop(1, '#f1b27a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, GAME.HEIGHT);
}

interface Dune {
  c: number;
  left: number;
  right: number;
  height: number;
}

interface DuneLayer {
  base: number;
  dunes: Dune[];
  lit: [number, number, number];
  shade: [number, number, number];
}

/** Height and which face (lit/shaded) of the tallest dune at x. */
function duneAt(layer: DuneLayer, x: number, w: number): { y: number; lit: boolean; t: number } {
  let best = { y: layer.base, lit: true, t: 0 };
  for (const d of layer.dunes) {
    for (const c of [d.c - w, d.c, d.c + w]) {
      const leftSide = x <= c;
      const span = leftSide ? d.left : d.right;
      const t = 1 - Math.abs(x - c) / span;
      if (t <= 0) continue;
      // windward (left) side is long and gently convex, lee side short and steep
      const shape = leftSide ? Math.pow(t, 1.35) : Math.pow(t, 0.75);
      const y = layer.base - d.height * shape;
      if (y < best.y) best = { y, lit: leftSide, t };
    }
  }
  return best;
}

function rgb(c: [number, number, number], k = 1): string {
  return `rgb(${Math.round(c[0] * k)}, ${Math.round(c[1] * k)}, ${Math.round(c[2] * k)})`;
}

function paintDunes(ctx: Ctx, layer: DuneLayer, haze: number): void {
  const w = DUNE_STRIP_WIDTH;
  const h = GAME.HEIGHT;
  ctx.clearRect(0, 0, w, h);
  for (let x = 0; x < w; x += 2) {
    const { y, lit, t } = duneAt(layer, x, w);
    // lit faces brighten toward the crest; shaded faces are darkest near it
    const k = lit ? 0.88 + 0.16 * t : 0.78 + 0.22 * (1 - t);
    const g = ctx.createLinearGradient(0, y, 0, h);
    g.addColorStop(0, rgb(lit ? layer.lit : layer.shade, k));
    g.addColorStop(1, rgb(layer.lit, 0.82));
    ctx.fillStyle = g;
    ctx.fillRect(x, Math.floor(y), 2, h - Math.floor(y));
  }
  // crisp crest line
  ctx.fillStyle = 'rgba(255, 236, 200, 0.55)';
  for (let x = 0; x < w; x += 2) {
    const { y, lit } = duneAt(layer, x, w);
    if (lit) ctx.fillRect(x, Math.floor(y), 2, 1);
  }
  // atmospheric haze for distant layers
  if (haze > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(246, 201, 149, ${haze})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
}

function makeLayer(seed: number, base: number, count: number, height: [number, number], lit: DuneLayer['lit'], shade: DuneLayer['shade']): DuneLayer {
  const rand = seededRandom(seed);
  const dunes: Dune[] = [];
  for (let i = 0; i < count; i++) {
    dunes.push({
      c: (i / count) * DUNE_STRIP_WIDTH + rand() * 80,
      left: 160 + rand() * 180,
      right: 50 + rand() * 70,
      height: height[0] + rand() * (height[1] - height[0]),
    });
  }
  return { base, dunes, lit, shade };
}

const FAR = makeLayer(11, 330, 5, [50, 110], [238, 170, 112], [196, 118, 70]);
const MID = makeLayer(23, 420, 4, [80, 150], [232, 146, 82], [164, 76, 34]);
const NEAR = makeLayer(37, 520, 3, [90, 160], [226, 132, 68], [150, 62, 26]);

function drawFar(ctx: Ctx): void {
  paintDunes(ctx, FAR, 0.35);
}

/** Camels with riders, like the photo, walking left along a lit slope. */
function caravan(ctx: Ctx, x0: number, w: number): void {
  for (let i = 0; i < 6; i++) {
    const x = x0 + i * 13;
    const { y } = duneAt(MID, x, w);
    const footY = y + 18 + i * 0.6;
    // long shadow cast to the right
    ctx.fillStyle = 'rgba(110, 45, 15, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 9, footY + 1, 9, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a140a';
    // legs
    ctx.fillRect(x - 3, footY - 5, 1, 5);
    ctx.fillRect(x + 3, footY - 5, 1, 5);
    // body + hump
    ctx.fillRect(x - 4, footY - 8, 9, 3);
    ctx.fillRect(x - 1, footY - 10, 4, 2);
    // neck + head (facing left)
    ctx.fillRect(x - 6, footY - 11, 2, 5);
    ctx.fillRect(x - 8, footY - 12, 3, 2);
    // rider
    ctx.fillRect(x, footY - 14, 2, 4);
    ctx.fillRect(x, footY - 15, 2, 1);
  }
  // a walker leading on foot
  const lx = x0 + 6 * 13 + 4;
  const ly = duneAt(MID, lx, w).y + 22;
  ctx.fillStyle = '#2a140a';
  ctx.fillRect(lx, ly - 7, 2, 7);
  ctx.fillRect(lx, ly - 9, 2, 2);
  // footprints trailing behind
  ctx.fillStyle = 'rgba(120, 55, 20, 0.35)';
  for (let i = 1; i < 26; i++) {
    const px = x0 + 6 * 13 + 4 + i * 6;
    ctx.fillRect(px, duneAt(MID, px, w).y + 22 + i * 0.3, 2, 1);
  }
}

function drawMid(ctx: Ctx): void {
  paintDunes(ctx, MID, 0.12);
  caravan(ctx, 180, DUNE_STRIP_WIDTH);
}

function drawNear(ctx: Ctx): void {
  paintDunes(ctx, NEAR, 0);
  // wind ripples on the lit faces
  const rand = seededRandom(5);
  ctx.strokeStyle = 'rgba(255, 220, 180, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    const x = rand() * DUNE_STRIP_WIDTH;
    const { y, lit } = duneAt(NEAR, x, DUNE_STRIP_WIDTH);
    if (!lit) continue;
    const yy = y + 10 + rand() * 60;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.quadraticCurveTo(x + 10, yy - 2, x + 22, yy);
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------- entry */

export function createDesertTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, DESERT.sandTop, 32, 32, drawSandTop);
  makeCanvas(scene, DESERT.sandFill, 32, 32, drawSandFill);
  makeCanvas(scene, DESERT.slab, 32, 32, drawSlab);
  makeCanvas(scene, DESERT.gate, 32, 32, drawGate);
  makeCanvas(scene, DESERT.king, KING_FRAME.w * 5, KING_FRAME.h, drawKing);
  addStripFrames(scene, DESERT.king, 5, KING_FRAME.w, KING_FRAME.h);
  makeCanvas(scene, DESERT.crown, 24, 16, drawCrown);
  makeCanvas(scene, DESERT.dragon, DRAGON_FRAME.w * 2, DRAGON_FRAME.h, drawDragon);
  addStripFrames(scene, DESERT.dragon, 2, DRAGON_FRAME.w, DRAGON_FRAME.h);
  makeCanvas(scene, DESERT.fireball, 16, 16, drawFireball);
  makeCanvas(scene, DESERT.orb, 18, 18, drawOrb);
  makeCanvas(scene, DESERT.shockwave, 32, 24, drawShockwave);
  makeCanvas(scene, DESERT.meteor, 26, 26, drawMeteor);
  makeCanvas(scene, DESERT.marker, 40, 10, drawMarker);
  makeCanvas(scene, DESERT.grain, 3, 2, (ctx) => {
    ctx.fillStyle = '#fff0d6';
    ctx.fillRect(0, 0, 3, 2);
  });
  makeCanvas(scene, DESERT.bgSky, 8, GAME.HEIGHT, drawSky);
  makeCanvas(scene, DESERT.bgFar, DUNE_STRIP_WIDTH, GAME.HEIGHT, drawFar);
  makeCanvas(scene, DESERT.bgMid, DUNE_STRIP_WIDTH, GAME.HEIGHT, drawMid);
  makeCanvas(scene, DESERT.bgNear, DUNE_STRIP_WIDTH, GAME.HEIGHT, drawNear);

  if (!scene.anims.exists('desert-dragon-flap')) {
    scene.anims.create({
      key: 'desert-dragon-flap',
      frames: [
        { key: DESERT.dragon, frame: 0 },
        { key: DESERT.dragon, frame: 1 },
      ],
      frameRate: 7,
      repeat: -1,
    });
  }
}
