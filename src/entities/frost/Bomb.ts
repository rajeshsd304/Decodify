import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import { TEX } from '@/core/textures';
import type { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface BombOptions {
  /** Dropped from the air: arms at once and blows on landing. */
  falling?: boolean;
  /** Proximity trigger distance, px. */
  trigger?: number;
  /** Fuse length once armed, ms. */
  fuseMs?: number;
}

const RADIUS = 72;

/**
 * A frost bomb. Sits quietly until you come close, then the fuse sparks and it
 * blinks faster and faster before exploding. The blast hurts the hero (in
 * health levels, a chunk of health) and destroys enemies caught in it, so it
 * can be used on purpose.
 *
 * JSON: { "type": "hazard.bomb", "x": 30, "y": 14 }
 */
export class Bomb extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  private armedAt = -1;
  private exploded = false;
  private readonly trigger: number;
  private readonly fuseMs: number;
  private readonly falling: boolean;
  private sparks?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: GameScene, x: number, y: number, options: BombOptions = {}) {
    super(scene, x, y, FROST.bomb);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.hazards + 1);

    this.trigger = options.trigger ?? 84;
    this.falling = options.falling ?? false;
    this.fuseMs = options.fuseMs ?? (this.falling ? 900 : 1300);

    const group = scene.ext?.groups.bombs;
    group?.add(this);
    this.body.setSize(18, 18);
    this.body.setOffset(3, 5);
    this.body.setBounce(0.25, 0.2);
    this.body.setDragX(this.falling ? 60 : 400);

    if (this.falling) this.arm(scene.time.now);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.exploded) return;
    const scene = this.scene as GameScene;
    const player = scene.player;
    if (!player) return;

    if (this.armedAt < 0) {
      if (!player.dead && Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) < this.trigger) {
        this.arm(time);
      }
      return;
    }

    const left = this.fuseMs - (time - this.armedAt);
    // Blink faster as the fuse runs down: the telegraph.
    const period = left > 600 ? 220 : 90;
    this.setTint(Math.floor(time / period) % 2 === 0 ? 0xff6b6b : 0xffffff);
    this.setScale(1 + 0.12 * Math.max(0, 1 - left / this.fuseMs));
    this.sparks?.setPosition(this.x + 8, this.y - 10);

    const landed = this.falling && this.body.blocked.down && time - this.armedAt > 250;
    if (left <= 0 || landed) this.explode();
  }

  private arm(time: number): void {
    if (this.armedAt >= 0) return;
    this.armedAt = time;
    this.sparks = this.scene.add.particles(this.x + 8, this.y - 10, TEX.particle, {
      speed: { min: 20, max: 70 },
      angle: { min: 220, max: 320 },
      lifespan: 260,
      scale: { start: 0.5, end: 0 },
      tint: [0xffd166, 0xff8a3d],
      frequency: 40,
    });
    this.sparks.setDepth(DEPTH.effects);
  }

  explode(): void {
    if (this.exploded) return;
    this.exploded = true;
    const scene = this.scene as GameScene;
    const { x, y } = this;

    this.sparks?.destroy();
    this.body.enable = false;
    this.setVisible(false);

    const ring = scene.add.image(x, y, FROST.ring).setDepth(DEPTH.effects).setScale(0.2).setTint(0xffd6a0);
    scene.tweens.add({
      targets: ring,
      scale: (RADIUS * 2) / 64,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    scene.burst(x, y, 0xffb347, 14);
    scene.burst(x, y, 0xdff6ff, 10);
    scene.cameras.main.shake(160, 0.008);

    for (const child of scene.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (enemy.alive && Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) < RADIUS) enemy.kill();
    }

    const player = scene.player;
    if (player && !player.dead && Phaser.Math.Distance.Between(x, y, player.x, player.y) < RADIUS) {
      if (scene.ext) scene.ext.hurtPlayer('bomb', x);
      else scene.killPlayer();
    }

    scene.time.delayedCall(320, () => this.destroy());
  }

  override destroy(fromScene?: boolean): void {
    this.sparks?.destroy();
    super.destroy(fromScene);
  }
}
