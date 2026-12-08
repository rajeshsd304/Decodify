import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { DESERT } from '@/core/desertTextures';
import type { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/** Ember's fireball. Lives in `ext.groups.fireballs`. */
export class Fireball extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  private born: number;

  constructor(scene: GameScene, x: number, y: number, angle: number, speed: number) {
    super(scene, x, y, DESERT.fireball);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.effects - 1);
    scene.ext?.groups.fireballs.add(this);
    this.body.setAllowGravity(false);
    this.body.setCircle(6, 2, 2);
    this.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.rotation = angle;
    this.born = scene.time.now;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.setScale(1 + 0.15 * Math.sin(time / 30));
    if (time - this.born > 1600) this.destroy();
  }

  fizzle(tint = 0xffb347): void {
    if (!this.active) return;
    (this.scene as GameScene).burst(this.x, this.y, tint, 4);
    this.destroy();
  }
}

/**
 * Ember, the dragon companion.
 *
 * Flies just behind the hero's shoulder and burns the nearest enemy in range
 * (walkers, raiders, birds, the king's guards). Her fire cannot hurt the Evil
 * King himself: that takes the three relic weapons.
 *
 * Ember has no body and cannot be hurt, so it never gets in the way.
 *
 * JSON: { "type": "companion.dragon", "x": 3, "y": 12 }
 */
export class Dragon extends Phaser.GameObjects.Sprite {
  private nextShotAt = 0;
  private celebrating = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, DESERT.dragon, 0);
    scene.add.existing(this);
    this.setDepth(DEPTH.player + 2);
    this.play('desert-dragon-flap');
    scene.ext?.registerCompanion(this);
  }

  private get gs(): GameScene {
    return this.scene as GameScene;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const player = this.gs.player;
    if (!player || this.celebrating) return;

    // Follow a point just behind and above the hero.
    const tx = player.x - player.direction * 38;
    const ty = player.y - 46 + Math.sin(time / 260) * 6;
    const k = 1 - Math.pow(0.88, delta / (1000 / 60));
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.setFlipX(player.direction < 0);

    if (player.dead || time < this.nextShotAt) return;
    const target = this.pickTarget();
    if (!target) return;
    this.setFlipX(target.x < this.x);
    const angle = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
    const mouthX = this.x + (this.flipX ? -16 : 16);
    new Fireball(this.gs, mouthX, this.y - 4, angle, 420);
    this.nextShotAt = time + target.interval;
  }

  private pickTarget(): { x: number; y: number; interval: number } | null {
    let best: { x: number; y: number; d: number; interval: number } | null = null;
    for (const child of this.gs.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive) continue;
      const d = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y);
      if (d < 280 && (!best || d < best.d)) best = { x: enemy.x, y: enemy.y, d, interval: 850 };
    }
    return best;
  }

  /** Victory loop-the-loop over the hero. */
  celebrate(): void {
    this.celebrating = true;
    const player = this.gs.player;
    const cx = player.x;
    const cy = player.y - 90;
    const loop = { a: 0 };
    this.scene.tweens.add({
      targets: loop,
      a: Math.PI * 4,
      duration: 2200,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.x = cx + Math.cos(loop.a) * 60;
        this.y = cy + Math.sin(loop.a) * 30;
        this.setFlipX(Math.sin(loop.a) > 0);
      },
      onComplete: () => {
        this.celebrating = false;
      },
    });
  }
}
