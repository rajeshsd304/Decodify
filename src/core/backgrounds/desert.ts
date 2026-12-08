import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { DESERT } from '@/core/desertTextures';
import { seededRandom } from '@/utils/math';

/**
 * Animated dune backdrop for the `desert` theme (Level 1-4).
 *
 * Layers, back to front:
 *   sunset sky + low sun glow     fixed
 *   far dunes in haze             0.12
 *   mid dunes + camel caravan     0.28
 *   near dunes with ripples       0.5
 *   blowing sand (2 layers)       behind the level / in front of the hero
 *
 * Sand grains live in screen space and are shifted by camera motion times
 * their depth (same technique as the snowfall). Gusts sweep across now and
 * then.
 */

interface Grain {
  sprite: Phaser.GameObjects.Image;
  z: number;
  phase: number;
}

export function createDesertBackground(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setBackgroundColor(0xe9a46c);

  scene.add
    .image(0, 0, DESERT.bgSky)
    .setOrigin(0)
    .setDisplaySize(GAME.WIDTH, GAME.HEIGHT)
    .setScrollFactor(0)
    .setDepth(DEPTH.background);

  // Low sun off to the left: the light source for the lit dune faces.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.background + 1);
  sun.fillStyle(0xfff1d6, 0.12);
  sun.fillCircle(150, 150, 150);
  sun.fillStyle(0xfff1d6, 0.2);
  sun.fillCircle(150, 150, 80);
  sun.fillStyle(0xfff6e6, 0.7);
  sun.fillCircle(150, 150, 34);

  const strip = (key: string, depth: number) =>
    scene.add
      .tileSprite(0, 0, GAME.WIDTH, GAME.HEIGHT, key)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(depth);

  const far = strip(DESERT.bgFar, DEPTH.hills - 1);
  const mid = strip(DESERT.bgMid, DEPTH.hills);
  const near = strip(DESERT.bgNear, DEPTH.hills + 1);

  const rand = seededRandom(77);
  const grains: Grain[] = [];
  const addGrains = (count: number, z: [number, number], depth: number, alpha: number) => {
    for (let i = 0; i < count; i++) {
      const zz = z[0] + rand() * (z[1] - z[0]);
      grains.push({
        sprite: scene.add
          .image(rand() * GAME.WIDTH, 120 + rand() * (GAME.HEIGHT - 120), DESERT.grain)
          .setScrollFactor(0)
          .setDepth(depth)
          .setAlpha(alpha * (0.5 + rand() * 0.5))
          .setScale(0.6 + zz),
        z: zz,
        phase: rand() * Math.PI * 2,
      });
    }
  };
  addGrains(70, [0.2, 0.45], DEPTH.clouds, 0.55);
  addGrains(24, [0.8, 1], DEPTH.effects + 2, 0.7);

  let gust = 0;
  let gustTarget = 0;
  let nextGustAt = 3000;
  let lastX = cam.scrollX;
  let lastY = cam.scrollY;

  const onUpdate = (time: number, delta: number) => {
    const dt = Math.min(delta, 50) / 1000;
    if (time > nextGustAt) {
      gustTarget = gustTarget === 0 ? 220 + Math.random() * 180 : 0;
      nextGustAt = time + (gustTarget === 0 ? 3500 + Math.random() * 3500 : 900 + Math.random() * 900);
    }
    gust += (gustTarget - gust) * Math.min(1, dt * 2);
    const wind = 40 + gust;

    const dx = cam.scrollX - lastX;
    const dy = cam.scrollY - lastY;
    lastX = cam.scrollX;
    lastY = cam.scrollY;

    far.tilePositionX = cam.scrollX * 0.12;
    mid.tilePositionX = cam.scrollX * 0.28;
    near.tilePositionX = cam.scrollX * 0.5;

    for (const g of grains) {
      g.phase += dt * 3;
      const s = g.sprite;
      s.x += wind * (0.5 + g.z) * dt - dx * g.z;
      s.y += Math.sin(g.phase) * 12 * dt + 6 * dt - dy * g.z;
      if (s.x > GAME.WIDTH + 10) {
        s.x = -10;
        s.y = 120 + Math.random() * (GAME.HEIGHT - 120);
      } else if (s.x < -10) {
        s.x = GAME.WIDTH + 10;
      }
      if (s.y > GAME.HEIGHT + 10) s.y = 120;
    }
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
}
