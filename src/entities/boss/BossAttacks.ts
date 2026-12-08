import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { DESERT } from '@/core/desertTextures';
import type { GameScene } from '@/scenes/GameScene';
import type { DamageSource } from '@/types';

/**
 * Projectiles and hazards the Evil King creates. They live in
 * `ext.groups.bossHazards`; touching one hurts the hero (LevelExtensions).
 */
export abstract class BossHazard extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  readonly damageSource: DamageSource = 'boss';
  /** Dark orbs can be shot down by the dragon. */
  shootable = false;
  /** Shockwaves keep going after a hit; orbs and debris burst. */
  piercing = false;

  constructor(scene: GameScene, x: number, y: number, texture: string) {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies + 1);
    // Join the group before configuring the body (groups reset gravity on add).
    scene.ext?.groups.bossHazards.add(this);
    this.body.setAllowGravity(false);
  }

  /** Remove with a small puff. */
  pop(tint = 0xd58bff): void {
    if (!this.active) return;
    (this.scene as GameScene).burst(this.x, this.y, tint, 6);
    this.destroy();
  }
}

/** Runs along the floor away from the slam. Jump over it. */
export class Shockwave extends BossHazard {
  constructor(
    scene: GameScene,
    x: number,
    floorY: number,
    dir: -1 | 1,
    speed: number,
    private minX: number,
    private maxX: number,
  ) {
    super(scene, x, floorY - 12, DESERT.shockwave);
    this.piercing = true;
    this.body.setSize(24, 18);
    this.body.setOffset(4, 6);
    this.body.setVelocityX(dir * speed);
    this.setFlipX(dir < 0);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.setScale(1, 1 + 0.15 * Math.sin(time / 40));
    if (this.x < this.minX || this.x > this.maxX) this.destroy();
  }
}

/** Aimed magic orb. The dragon can shoot these down. */
export class DarkOrb extends BossHazard {
  private born: number;

  constructor(scene: GameScene, x: number, y: number, angle: number, speed: number) {
    super(scene, x, y, DESERT.orb);
    this.shootable = true;
    this.body.setCircle(7, 2, 2);
    this.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.born = scene.time.now;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.rotation += delta * 0.01;
    if (time - this.born > 5000) this.destroy();
  }
}

/** Debris that falls onto a marked spot, then shatters. */
export class Meteor extends BossHazard {
  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private floorY: number,
  ) {
    super(scene, x, y, DESERT.meteor);
    this.body.setCircle(10, 3, 3);
    this.body.setVelocityY(160);
    this.body.setAccelerationY(1300);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.rotation += delta * 0.006;
    if (this.y >= this.floorY - 12) {
      const scene = this.scene as GameScene;
      scene.cameras.main.shake(60, 0.003);
      this.pop(0xc98a55);
    }
  }
}
