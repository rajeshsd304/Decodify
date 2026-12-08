import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import type { GameScene } from '@/scenes/GameScene';
import type { DamageSource } from '@/types';

const TEXTURES = [FROST.cactus1, FROST.cactus2, FROST.cactus3];

/**
 * A frozen "cactus": a column of ice with thorns on every side, 1-3 tiles
 * tall. Unlike floor spikes, it hurts from the sides too, so it works as a
 * wall you must jump over.
 *
 * It joins `groups.hazards`; in health levels the hit costs health instead of
 * a life (see LevelExtensions.onHazard).
 *
 * JSON: { "type": "hazard.cactus", "x": 20, "y": 14, "height": 2 }
 * `y` is the tile it stands in; taller cacti grow upward from there.
 */
export class IceCactus extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly damageSource: DamageSource = 'cactus';

  constructor(scene: GameScene, x: number, y: number, height = 2) {
    const tiles = Phaser.Math.Clamp(Math.round(height), 1, 3);
    super(scene, x, y + GAME.TILE_SIZE / 2, TEXTURES[tiles - 1]);
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.hazards);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    const h = tiles * GAME.TILE_SIZE;
    this.body.setSize(18, h - 8);
    this.body.setOffset(7, 8);
    scene.groups.hazards.add(this);
  }
}
