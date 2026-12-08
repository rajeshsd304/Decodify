import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import { seededRandom } from '@/utils/math';

/**
 * Animated snowfield backdrop for the `snow` theme (Level 1-3).
 *
 * Layers, back to front:
 *   sky gradient + moon glow   fixed
 *   haze                       0.05, drifting with the wind
 *   rock outcrops              0.15
 *   frosted hills + trees      0.32
 *   snowdrifts + grass tufts   0.55
 *   snowfall (3 layers)        behind tiles, behind tiles, in front of the hero
 *
 * Snowflakes live in screen space and are shifted by the camera's motion times
 * their depth, which gives real parallax without per-flake physics. A shared
 * wind value with occasional gusts pushes every layer.
 */

interface Flake {
  sprite: Phaser.GameObjects.Image;
  /** 0..1: how close the flake is; scales parallax, fall speed and wind. */
  z: number;
  fall: number;
  swayPhase: number;
  swaySpeed: number;
}

interface LayerSpec {
  count: number;
  z: [number, number];
  texture: string;
  scale: [number, number];
  alpha: [number, number];
  depth: number;
}

const LAYERS: LayerSpec[] = [
  // far: tiny, slow, behind the hills
  { count: 70, z: [0.12, 0.25], texture: FROST.flake, scale: [0.35, 0.6], alpha: [0.45, 0.7], depth: DEPTH.hills - 2 },
  // mid: crystals drifting just behind the level
  { count: 55, z: [0.35, 0.6], texture: FROST.flake, scale: [0.7, 1.1], alpha: [0.7, 0.95], depth: DEPTH.clouds },
  // near: a few big crystals in front of everything, like the photo
  { count: 14, z: [0.8, 1], texture: FROST.flakeBig, scale: [0.8, 1.4], alpha: [0.55, 0.85], depth: DEPTH.effects + 2 },
];

export function createSnowfallBackground(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setBackgroundColor(0x14233a);

  scene.add
    .image(0, 0, FROST.bgSky)
    .setOrigin(0)
    .setDisplaySize(GAME.WIDTH, GAME.HEIGHT)
    .setScrollFactor(0)
    .setDepth(DEPTH.background);

  // Moon behind the haze.
  const moon = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.background + 1);
  moon.fillStyle(0xdfeaff, 0.06);
  moon.fillCircle(GAME.WIDTH * 0.72, 92, 110);
  moon.fillStyle(0xdfeaff, 0.12);
  moon.fillCircle(GAME.WIDTH * 0.72, 92, 62);
  moon.fillStyle(0xf4f8ff, 0.55);
  moon.fillCircle(GAME.WIDTH * 0.72, 92, 30);

  const strip = (key: string, depth: number, height: number = GAME.HEIGHT) =>
    scene.add
      .tileSprite(0, 0, GAME.WIDTH, height, key)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(depth);

  const haze = strip(FROST.bgHaze, DEPTH.background + 2, 320);
  const rocks = strip(FROST.bgRocks, DEPTH.hills - 1);
  const hills = strip(FROST.bgHills, DEPTH.hills);
  const drifts = strip(FROST.bgDrifts, DEPTH.hills + 1);

  // ---- snowfall -----------------------------------------------------------
  const rand = seededRandom(2024);
  const range = (r: [number, number]) => r[0] + rand() * (r[1] - r[0]);
  const flakes: Flake[] = [];
  for (const layer of LAYERS) {
    for (let i = 0; i < layer.count; i++) {
      const z = range(layer.z);
      const sprite = scene.add
        .image(rand() * GAME.WIDTH, rand() * GAME.HEIGHT, layer.texture)
        .setScrollFactor(0)
        .setDepth(layer.depth)
        .setScale(range(layer.scale))
        .setAlpha(range(layer.alpha));
      flakes.push({
        sprite,
        z,
        fall: 18 + z * 70 + rand() * 15,
        swayPhase: rand() * Math.PI * 2,
        swaySpeed: 0.6 + rand() * 1.4,
      });
    }
  }

  // ---- wind ---------------------------------------------------------------
  // A steady breeze plus gusts that ramp up and die down.
  let gust = 0;
  let gustTarget = 0;
  let nextGustAt = 2500;
  let hazeDrift = 0;
  let lastScrollX = cam.scrollX;
  let lastScrollY = cam.scrollY;

  const onUpdate = (time: number, delta: number) => {
    const dt = Math.min(delta, 50) / 1000;

    if (time > nextGustAt) {
      gustTarget = gustTarget === 0 ? -(60 + Math.random() * 110) : 0;
      nextGustAt = time + (gustTarget === 0 ? 3000 + Math.random() * 4000 : 1200 + Math.random() * 1500);
    }
    gust += (gustTarget - gust) * Math.min(1, dt * 1.5);
    const wind = -22 + 14 * Math.sin(time / 2300) + gust;

    const dx = cam.scrollX - lastScrollX;
    const dy = cam.scrollY - lastScrollY;
    lastScrollX = cam.scrollX;
    lastScrollY = cam.scrollY;

    hazeDrift += wind * 0.15 * dt;
    haze.tilePositionX = cam.scrollX * 0.05 - hazeDrift;
    rocks.tilePositionX = cam.scrollX * 0.15;
    hills.tilePositionX = cam.scrollX * 0.32;
    drifts.tilePositionX = cam.scrollX * 0.55;

    const margin = 20;
    for (const f of flakes) {
      f.swayPhase += f.swaySpeed * dt;
      const s = f.sprite;
      s.x += (wind * (0.4 + f.z) + Math.sin(f.swayPhase) * 14 * f.z) * dt - dx * f.z;
      s.y += f.fall * dt - dy * f.z;
      s.rotation += 0.4 * f.z * dt;
      if (s.y > GAME.HEIGHT + margin) {
        s.y = -margin;
        s.x = Math.random() * GAME.WIDTH;
      } else if (s.y < -margin) {
        s.y = GAME.HEIGHT + margin;
      }
      if (s.x < -margin) s.x += GAME.WIDTH + margin * 2;
      else if (s.x > GAME.WIDTH + margin) s.x -= GAME.WIDTH + margin * 2;
    }
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
}
