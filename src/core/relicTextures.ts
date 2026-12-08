import type Phaser from 'phaser';

/**
 * Procedural art for the relic weapons and the Level 1-4 set pieces
 * (collapsing bridge, magic carpet, bridge raiders, the king's Dark Ward).
 * Same canvas approach as textures.ts / desertTextures.ts: no image files.
 */
export const RELIC = {
  iconSword: 'relic-icon-sword',
  iconBow: 'relic-icon-bow',
  iconStaff: 'relic-icon-staff',
  slash: 'relic-slash',
  arrow: 'relic-arrow',
  frostBolt: 'relic-frost-bolt',
  ward: 'relic-ward',
  gemGlow: 'relic-gem-glow',
  plank: 'l4-plank',
  post: 'l4-post',
  carpet: 'l4-carpet',
  raider: 'l4-raider',
  sparkle: 'l4-sparkle',
} as const;

export const RELIC_ICON = {
  sword: RELIC.iconSword,
  bow: RELIC.iconBow,
  staff: RELIC.iconStaff,
} as const;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, w: number, h: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) texture.add(i, 0, i * w, 0, w, h);
}

/* ------------------------------------------------------------------ icons */

function drawSwordIcon(ctx: Ctx): void {
  ctx.save();
  ctx.translate(14, 14);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#e8fff8';
  ctx.fillRect(-2, -13, 4, 17); // blade
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(-1, -12, 1, 15);
  ctx.beginPath();
  ctx.moveTo(-2, -13);
  ctx.lineTo(0, -16);
  ctx.lineTo(2, -13);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-6, 4, 12, 3); // guard
  ctx.fillStyle = '#6b3f1d';
  ctx.fillRect(-1.5, 7, 3, 6); // grip
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-2, 13, 4, 2);
  ctx.restore();
}

function drawBowIcon(ctx: Ctx): void {
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(8, 14, 12, -Math.PI / 2.4, Math.PI / 2.4);
  ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(11, 3);
  ctx.lineTo(11, 25);
  ctx.stroke();
  // arrow
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, 14);
  ctx.lineTo(25, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(27, 14);
  ctx.lineTo(22, 10);
  ctx.lineTo(22, 18);
  ctx.fill();
}

function drawStaffIcon(ctx: Ctx): void {
  ctx.strokeStyle = '#5b6b8c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, 26);
  ctx.lineTo(19, 9);
  ctx.stroke();
  ctx.fillStyle = '#9fe3ff';
  ctx.beginPath();
  ctx.moveTo(21, 1);
  ctx.lineTo(26, 7);
  ctx.lineTo(21, 14);
  ctx.lineTo(16, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(20, 5, 2, 3);
}

/* ------------------------------------------------------------- projectiles */

function drawSlash(ctx: Ctx): void {
  // A crescent of light, 60x52, opening to the left (the hero is on the left).
  const g = ctx.createLinearGradient(0, 0, 60, 0);
  g.addColorStop(0, 'rgba(126,242,208,0)');
  g.addColorStop(0.6, 'rgba(200,255,240,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(10, 26, 46, -1.1, 1.1);
  ctx.arc(2, 26, 40, 1.05, -1.05, true);
  ctx.closePath();
  ctx.fill();
}

function drawArrow(ctx: Ctx): void {
  ctx.fillStyle = '#c9a36b';
  ctx.fillRect(2, 2, 15, 2);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(22, 3);
  ctx.lineTo(16, 0);
  ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4, 1);
  ctx.fillRect(0, 5, 4, 1);
}

function drawFrostBolt(ctx: Ctx): void {
  const g = ctx.createRadialGradient(10, 10, 1, 10, 10, 10);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, '#bff0ff');
  g.addColorStop(1, 'rgba(110,190,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 20, 20);
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath();
  ctx.moveTo(10, 3);
  ctx.lineTo(13, 10);
  ctx.lineTo(10, 17);
  ctx.lineTo(7, 10);
  ctx.closePath();
  ctx.fill();
}

function drawWard(ctx: Ctx): void {
  const w = 132;
  const h = 156;
  const g = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(155,77,202,0)');
  g.addColorStop(0.75, 'rgba(155,77,202,0.18)');
  g.addColorStop(1, 'rgba(213,139,255,0.55)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,200,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // runes
  ctx.fillStyle = 'rgba(255,230,255,0.85)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillRect(w / 2 + Math.cos(a) * (w / 2 - 9) - 2, h / 2 + Math.sin(a) * (h / 2 - 9) - 2, 4, 4);
  }
}

function drawGemGlow(ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,90,120,0.9)');
  g.addColorStop(1, 'rgba(255,59,92,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
}

/* -------------------------------------------------------------- set pieces */

function drawPlank(ctx: Ctx): void {
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(0, 2, 32, 10);
  ctx.fillStyle = '#a8743c';
  ctx.fillRect(1, 2, 30, 3);
  ctx.fillStyle = '#5c3a1a';
  ctx.fillRect(0, 11, 32, 1);
  ctx.fillRect(15, 3, 1, 8);
  ctx.fillStyle = '#d9c08a';
  ctx.fillRect(3, 0, 2, 3); // rope lashings
  ctx.fillRect(27, 0, 2, 3);
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(6, 6, 1, 1);
  ctx.fillRect(24, 8, 1, 1);
}

function drawPost(ctx: Ctx): void {
  ctx.fillStyle = '#6b4220';
  ctx.fillRect(2, 0, 8, 48);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(3, 0, 3, 48);
  ctx.fillStyle = '#d9c08a';
  ctx.fillRect(0, 4, 12, 3);
}

/** Two frames 72x22: the tassels and the cloth ripple. */
function drawCarpet(ctx: Ctx): void {
  for (let f = 0; f < 2; f++) {
    const ox = f * 72;
    const wave = (x: number) => Math.sin(x / 9 + f * Math.PI) * 2;
    for (let x = 6; x < 66; x++) {
      const y = 8 + wave(x);
      ctx.fillStyle = '#b3123f';
      ctx.fillRect(ox + x, y, 1, 8);
      ctx.fillStyle = (x >> 2) % 2 === 0 ? '#f2c14e' : '#1f6fb2';
      ctx.fillRect(ox + x, y + 3, 1, 2);
      ctx.fillStyle = '#7a0b2b';
      ctx.fillRect(ox + x, y + 7, 1, 1);
    }
    // tassels
    ctx.fillStyle = '#f2c14e';
    for (const tx of [2, 66]) {
      for (let i = 0; i < 3; i++) ctx.fillRect(ox + tx + (i % 2), 9 + i * 3 + wave(tx), 4, 2);
    }
  }
}

/** Two frames 32x32: a desert raider with a curved blade. */
function drawRaider(ctx: Ctx): void {
  for (let f = 0; f < 2; f++) {
    const ox = f * 32;
    const step = f === 0 ? 0 : 2;
    // legs
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(ox + 11 - step, 26, 4, 6);
    ctx.fillRect(ox + 18 + step, 26, 4, 6);
    // robe
    ctx.fillStyle = '#4f2a5a';
    ctx.fillRect(ox + 9, 13, 15, 14);
    ctx.fillStyle = '#7a3f88';
    ctx.fillRect(ox + 9, 13, 4, 14);
    // head wrap + eyes
    ctx.fillStyle = '#2b1633';
    ctx.fillRect(ox + 10, 4, 13, 10);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(ox + 11, 8, 3, 2);
    ctx.fillRect(ox + 16, 8, 3, 2);
    // scimitar (held forward, to the left)
    ctx.strokeStyle = '#e0e6ef';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + 9, 26, 9, Math.PI * 1.05, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(ox + 7, 17, 4, 2);
  }
}

function drawSparkle(ctx: Ctx): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(2, 0, 1, 5);
  ctx.fillRect(0, 2, 5, 1);
}

export function createRelicTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, RELIC.iconSword, 28, 28, drawSwordIcon);
  makeCanvas(scene, RELIC.iconBow, 28, 28, drawBowIcon);
  makeCanvas(scene, RELIC.iconStaff, 28, 28, drawStaffIcon);
  makeCanvas(scene, RELIC.slash, 60, 52, drawSlash);
  makeCanvas(scene, RELIC.arrow, 22, 6, drawArrow);
  makeCanvas(scene, RELIC.frostBolt, 20, 20, drawFrostBolt);
  makeCanvas(scene, RELIC.ward, 132, 156, drawWard);
  makeCanvas(scene, RELIC.gemGlow, 32, 32, drawGemGlow);
  makeCanvas(scene, RELIC.plank, 32, 12, drawPlank);
  makeCanvas(scene, RELIC.post, 12, 48, drawPost);
  makeCanvas(scene, RELIC.carpet, 144, 22, drawCarpet);
  addStripFrames(scene, RELIC.carpet, 2, 72, 22);
  makeCanvas(scene, RELIC.raider, 64, 32, drawRaider);
  addStripFrames(scene, RELIC.raider, 2, 32, 32);
  makeCanvas(scene, RELIC.sparkle, 5, 5, drawSparkle);

  if (!scene.anims.exists('l4-carpet-wave')) {
    scene.anims.create({
      key: 'l4-carpet-wave',
      frames: [
        { key: RELIC.carpet, frame: 0 },
        { key: RELIC.carpet, frame: 1 },
      ],
      frameRate: 6,
      repeat: -1,
    });
  }
  if (!scene.anims.exists('l4-raider-walk')) {
    scene.anims.create({
      key: 'l4-raider-walk',
      frames: [
        { key: RELIC.raider, frame: 0 },
        { key: RELIC.raider, frame: 1 },
      ],
      frameRate: 6,
      repeat: -1,
    });
  }
}
