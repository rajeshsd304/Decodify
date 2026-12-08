import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { DESERT } from '@/core/desertTextures';
import { RELIC } from '@/core/relicTextures';
import type { HitKind } from '@/entities/boss/kingRules';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Projectiles fired by the hero's relic weapons (Level 1-4 only). They live in
 * `ext.groups.playerShots`; WeaponController resolves what they hit.
 */
export abstract class PlayerShot extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  abstract readonly kind: HitKind;
  /** Keeps flying through ordinary enemies. */
  pierce = false;
  private born: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    texture: string,
    vx: number,
    vy: number,
    private lifeMs: number,
  ) {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.effects - 1);
    // Join the group before configuring the body (groups reset gravity on add).
    scene.ext?.groups.playerShots.add(this);
    this.body.setAllowGravity(false);
    this.body.setVelocity(vx, vy);
    this.born = scene.time.now;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (time - this.born > this.lifeMs) this.destroy();
  }

  /** Stop with a small puff. */
  impact(tint: number): void {
    if (!this.active) return;
    (this.scene as GameScene).burst(this.x, this.y, tint, 5);
    this.destroy();
  }
}

/** Echo Bow: fast, straight, light damage; the only thing that can hit the crown gem. */
export class Arrow extends PlayerShot {
  readonly kind = 'bow' as const;

  constructor(scene: GameScene, x: number, y: number, dir: number) {
    super(scene, x, y, RELIC.arrow, dir * 660, 0, 1300);
    this.setFlipX(dir < 0);
    this.body.setSize(18, 4);
    this.body.setOffset(2, 1);
  }
}

/** Frost Staff: a slow bolt that pierces enemies, shatters the ward and freezes debris. */
export class FrostBolt extends PlayerShot {
  readonly kind = 'staff' as const;

  constructor(scene: GameScene, x: number, y: number, dir: number) {
    super(scene, x, y, RELIC.frostBolt, dir * 430, 0, 1800);
    this.pierce = true;
    this.body.setCircle(8, 2, 2);
    this.setScale(1.3);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.rotation += delta * 0.02;
    if (this.active && Math.floor(time / 50) % 2 === 0) {
      const flake = this.scene.add.image(this.x, this.y, RELIC.sparkle).setDepth(DEPTH.effects - 2).setTint(0x9fe3ff);
      this.scene.tweens.add({ targets: flake, alpha: 0, y: flake.y + 10, duration: 300, onComplete: () => flake.destroy() });
    }
  }
}

/** A dark orb batted back by the Dawnblade. It homes on the king's chest. */
export class ReflectedOrb extends PlayerShot {
  readonly kind = 'reflect' as const;

  constructor(scene: GameScene, x: number, y: number, targetX: number, targetY: number) {
    const angle = Phaser.Math.Angle.Between(x, y, targetX, targetY);
    super(scene, x, y, DESERT.orb, Math.cos(angle) * 460, Math.sin(angle) * 460, 2500);
    this.setTint(0xffe066);
    this.setScale(1.3);
    this.body.setCircle(7, 2, 2);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.rotation -= delta * 0.02;
  }
}
