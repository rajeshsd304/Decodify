import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A frost beacon. Touch it and, after losing a life, you respawn here instead
 * of at the start. Coins collected before it stay collected.
 *
 * JSON: { "type": "checkpoint", "x": 50, "y": 14 }
 */
export class Checkpoint extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  lit = false;
  readonly id: string;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y + GAME.TILE_SIZE / 2, FROST.checkpoint, 0);
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items - 1);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(24, 60);
    this.body.setOffset(4, 4);
    this.id = `${Math.round(x)},${Math.round(y)}`;
    scene.ext?.groups.checkpoints.add(this);
  }

  /** Light the beacon. Returns false if it was already lit. */
  light(animate = true): boolean {
    if (this.lit) return false;
    this.lit = true;
    this.setFrame(1);
    if (animate) {
      this.scene.tweens.add({ targets: this, scaleX: 1.25, scaleY: 1.1, yoyo: true, duration: 120 });
    }
    return true;
  }
}
