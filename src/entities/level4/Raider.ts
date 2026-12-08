import { RELIC } from '@/core/relicTextures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A desert raider who charges along the collapsing bridge toward the hero.
 * Unlike the Walker it does not turn at ledges: when the planks under it fall,
 * it falls too. Stomp it, slash it, shoot it, or jump over it.
 *
 * JSON: { "type": "enemy.raider", "x": 30, "y": 13 }
 */
export class Raider extends Enemy {
  private dir = -1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, RELIC.raider, 0);
    this.body.setSize(22, 26);
    this.body.setOffset(5, 6);
    this.speed = 70;
    this.points = 150;
    this.play('l4-raider-walk');
    scene.groups.enemies.add(this);
  }

  protected tick(): void {
    const scene = this.scene as GameScene;
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    const player = scene.player;
    if (scene.level && this.y > scene.level.heightPx + 64) {
      this.destroy();
      return;
    }
    // Wait at its post until the hero comes near.
    if (!player || Math.abs(player.x - this.x) > 520) {
      this.setVelocityX(0);
      return;
    }
    // Charge when the hero is close and level with us.
    const charging = player && Math.abs(player.x - this.x) < 220 && Math.abs(player.y - this.y) < 48;
    this.setVelocityX(this.dir * (charging ? 105 : this.speed));
    this.setFlipX(this.dir > 0);
  }
}
