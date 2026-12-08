import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import type { GameScene } from '@/scenes/GameScene';
import type { LevelExtensions } from '@/systems/LevelExtensions';

/**
 * Pickups with an effect beyond score. They live in `ext.groups.pickups`, which
 * only exists in levels with features, and call back into the extensions.
 */
export abstract class Pickup extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  collected = false;

  constructor(scene: GameScene, x: number, y: number, texture: string) {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items);
    scene.ext?.groups.pickups.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);

    scene.tweens.add({
      targets: this,
      y: y - 5,
      duration: 800,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Apply the effect. Return false to leave the pickup in the world. */
  abstract apply(ext: LevelExtensions): boolean;

  collect(): void {
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 20,
      alpha: 0,
      scale: 1.8,
      duration: 260,
      onComplete: () => this.destroy(),
    });
  }
}

/**
 * Hot cocoa: heals `amount` percent (default 30).
 * JSON: { "type": "pickup.cocoa", "x": 12, "y": 10, "amount": 30 }
 */
export class Cocoa extends Pickup {
  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly amount = 30,
  ) {
    super(scene, x, y, FROST.cocoa);
  }

  apply(ext: LevelExtensions): boolean {
    return ext.healPlayer(this.amount, this.x, this.y);
  }
}

/**
 * Shield bubble: blocks all damage for `seconds` (default 8). Enemies that
 * touch the bubble are knocked out.
 * JSON: { "type": "pickup.bubble", "x": 30, "y": 9, "seconds": 8 }
 */
export class ShieldBubble extends Pickup {
  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly seconds = 8,
  ) {
    super(scene, x, y, FROST.bubbleItem);
  }

  apply(ext: LevelExtensions): boolean {
    ext.grantShield(this.seconds * 1000);
    return true;
  }
}
