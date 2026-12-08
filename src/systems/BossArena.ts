import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { DESERT } from '@/core/desertTextures';
import type { Enemy } from '@/entities/Enemy';
import type { BossHazard } from '@/entities/boss/BossAttacks';
import type { EvilKing } from '@/entities/boss/EvilKing';
import { Fireball } from '@/entities/companion/Dragon';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';
import type { LevelExtensions } from '@/systems/LevelExtensions';

/**
 * Boss-level rules (Level 1-4), owned by LevelExtensions when the level has
 * `features.boss`.
 *
 *  - Arena: when the hero walks in, the camera locks to the arena and a gate
 *    drops behind them; then the king wakes.
 *  - Damage: boss contact and boss hazards hurt the hero (a life, as in
 *    Levels 1-2, since health % is Level 3 only). A stomp only chips him
 *    (1 damage) while he is stunned/tired; otherwise his crown spikes hurt.
 *    The real damage comes from the three relic weapons (WeaponController,
 *    kingRules.ts).
 *  - Dragon fire: Ember burns his guards; her fire cannot hurt the king.
 *  - Victory (once): every attack stops, the king's death animation plays,
 *    "THE EVIL KING HAS BEEN DEFEATED!" fills the screen, the crown falls,
 *    Ember loops, and the exit beacon rises. Touching it ends the story.
 */
export class BossArena {
  readonly left: number;
  readonly right: number;
  readonly floorY: number;

  private locked = false;
  private won = false;
  private gate: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private ext: LevelExtensions,
    arenaX: number,
    arenaWidth: number,
  ) {
    const ts = scene.level.tileSize;
    this.left = arenaX * ts;
    this.right = (arenaX + arenaWidth) * ts;
    // The arena floor is the first solid row under the goal / boss spawn.
    this.floorY = this.findFloor(arenaX + Math.floor(arenaWidth / 2));

    // The exit only appears after the king falls.
    const goal = scene.level.goal;
    if (goal) {
      goal.setVisible(false);
      goal.body.enable = false;
    }
  }

  get victory(): boolean {
    return this.won;
  }

  private findFloor(col: number): number {
    const level = this.scene.level;
    for (let row = 0; row < level.heightTiles; row++) {
      if (level.isSolidAt(col * level.tileSize + 1, row * level.tileSize + 1)) return row * level.tileSize;
    }
    return level.heightPx;
  }

  setupCollisions(): void {
    const scene = this.scene;
    const { bossHazards, fireballs } = this.ext.groups;
    const { solids, oneways } = scene.level;

    scene.physics.add.overlap(scene.player, bossHazards, (_p, object) => {
      const hazard = object as BossHazard;
      if (this.ext.hurtPlayer('boss', hazard.x) && !hazard.piercing) hazard.pop();
    });
    scene.physics.add.collider(bossHazards, solids, (object) => {
      const hazard = object as BossHazard;
      if (!hazard.piercing) hazard.pop();
    });

    scene.physics.add.collider(fireballs, solids, (object) => (object as Fireball).fizzle());
    scene.physics.add.overlap(fireballs, scene.groups.enemies, (a, b) => {
      const enemy = b as Enemy;
      if (!enemy.alive) return;
      enemy.kill();
      gameState.addScore(enemy.points);
      (a as Fireball).fizzle();
    });
    scene.physics.add.overlap(fireballs, bossHazards, (a, b) => {
      const hazard = b as BossHazard;
      if (!hazard.shootable) return;
      hazard.pop(0xffb347);
      (a as Fireball).fizzle();
      gameState.addScore(10);
    });
    void oneways;
  }

  /** Wire overlaps that need the boss (it registers during level build). */
  bindBoss(boss: EvilKing): void {
    const scene = this.scene;
    scene.physics.add.overlap(scene.player, boss, () => this.touchBoss(boss));
    scene.physics.add.overlap(this.ext.groups.fireballs, boss, (a, b) => {
      // Phaser hands group-vs-sprite pairs over as (sprite, member): pick by type.
      const fireball = (a instanceof Fireball ? a : b) as Fireball;
      if (fireball.active) fireball.fizzle(0xb9a7c9); // dragon fire cannot hurt the king
    });
  }

  private touchBoss(boss: EvilKing): void {
    if (boss.defeated || this.won) return;
    const player = this.scene.player;
    const body = player.body;
    const fromAbove = body.velocity.y > 40 && body.bottom <= boss.body.top + 24;

    if (boss.vulnerable) {
      if (fromAbove) {
        boss.takeWeaponHit('stomp');
        player.bounce(560);
      }
      return; // a dazed king is harmless to touch
    }
    if (fromAbove) player.bounce(380); // spiked crown: bounce off and get hurt
    this.ext.hurtPlayer('boss', boss.x);
  }

  update(): void {
    const player = this.scene.player;
    if (!this.locked && player && player.x > this.left + GAME.TILE_SIZE * 2) this.lockArena();
  }

  private lockArena(): void {
    this.locked = true;
    const scene = this.scene;
    const level = scene.level;
    const cam = scene.cameras.main;
    cam.setBounds(this.left, 0, this.right - this.left, Math.max(level.heightPx, GAME.HEIGHT));

    // Gate: a wall of carved blocks dropping in behind the hero.
    const ts = level.tileSize;
    const gx = this.left + ts / 2;
    const rows = Math.round(this.floorY / ts);
    const wall = scene.add.rectangle(gx, this.floorY / 2, ts, this.floorY, 0x000000, 0);
    scene.physics.add.existing(wall, true);
    level.solids.add(wall);
    this.gate.push(wall);
    for (let r = 0; r < rows; r++) {
      const block = scene.add.image(gx, r * ts + ts / 2 - this.floorY, DESERT.gate).setDepth(DEPTH.tiles + 1);
      scene.tweens.add({ targets: block, y: r * ts + ts / 2, duration: 420, ease: 'Bounce.easeOut' });
      this.gate.push(block);
    }
    cam.shake(200, 0.006);
    bus.emit('toast', { text: 'The gate slams shut. Ember growls: the Evil King is here.' });
    scene.time.delayedCall(600, () => this.ext.boss?.wake());
  }

  /* -------------------------------------------------------------- victory */

  onBossDefeated(boss: EvilKing): void {
    if (this.won) return;
    this.won = true;
    const scene = this.scene;

    // Clear every boss hazard: the fight is over.
    for (const child of [...this.ext.groups.bossHazards.getChildren()]) (child as BossHazard).pop();
    for (const child of scene.groups.enemies.getChildren()) (child as Enemy).kill();

    // Slow motion.
    const slow = 0.35;
    scene.time.timeScale = slow;
    scene.tweens.timeScale = slow;
    scene.physics.world.timeScale = 1 / slow;
    scene.cameras.main.flash(300, 255, 240, 200);
    scene.cameras.main.shake(900, 0.01);

    // Bursts around the king.
    for (let i = 0; i < 8; i++) {
      scene.time.delayedCall(i * 60, () => {
        scene.burst(
          boss.x + Phaser.Math.Between(-30, 30),
          boss.y - Phaser.Math.Between(10, 70),
          i % 2 ? 0x9b4dca : 0xffe066,
          10,
        );
      });
    }

    scene.time.delayedCall(450, () => {
      scene.time.timeScale = 1;
      scene.tweens.timeScale = 1;
      scene.physics.world.timeScale = 1;
      this.showBanner();
      this.ext.companion?.celebrate();
      gameState.addScore(1000);
    });

    // The king's own death animation runs ~3 s; then the crown tumbles down.
    scene.time.delayedCall(2600, () => {
      const crown = scene.add.image(boss.x, boss.y - boss.displayHeight, DESERT.crown).setDepth(DEPTH.items + 1).setScale(1.5);
      scene.tweens.add({ targets: crown, y: this.floorY - 10, angle: 200, duration: 900, ease: 'Bounce.easeOut' });
      bus.emit('toast', { text: 'The crown lies broken in the sand. The kingdom is free!' });
    });

    scene.time.delayedCall(4200, () => this.revealExit(boss.x));
  }

  /** "THE EVIL KING HAS BEEN DEFEATED!" across the screen. */
  private showBanner(): void {
    const scene = this.scene;
    const banner = scene.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.36, 'THE EVIL KING HAS BEEN DEFEATED!', {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffe9a8',
        stroke: '#3a1747',
        strokeThickness: 8,
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setScale(0.4)
      .setAlpha(0);
    banner.setShadow(0, 6, '#00000088', 12);
    scene.tweens.add({ targets: banner, alpha: 1, scale: 1, duration: 500, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: banner, alpha: 0, delay: 3600, duration: 700, onComplete: () => banner.destroy() });
  }

  private revealExit(nearX: number): void {
    const scene = this.scene;
    const goal = scene.level.goal;
    if (!goal) return;
    // Raise the beacon on the side of the arena away from the hero, so it is
    // never touched by accident and walking to it is the final beat.
    const player = scene.player;
    const mid = (this.left + this.right) / 2;
    goal.x = player && player.x > mid ? this.left + 128 : this.right - 96;
    void nearX;
    goal.y = this.floorY;
    goal.setVisible(true).setAlpha(0);
    goal.body.enable = true;
    goal.body.updateFromGameObject();
    scene.tweens.add({ targets: goal, alpha: 1, duration: 600 });
    scene.burst(goal.x, goal.y - 48, 0xffe066, 18);
    bus.emit('toast', { text: 'Touch the beacon to bring the light back to the land.' });
  }

  /** Undo slow motion. Runs on shutdown, when some systems may already be gone. */
  destroy(): void {
    const scene = this.scene;
    if (scene.time) scene.time.timeScale = 1;
    if (scene.tweens) scene.tweens.timeScale = 1;
    if (scene.physics?.world) scene.physics.world.timeScale = 1;
    this.gate = [];
  }
}
