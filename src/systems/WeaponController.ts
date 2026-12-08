import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { RELIC } from '@/core/relicTextures';
import { playSfx } from '@/audio/sfx';
import type { Enemy } from '@/entities/Enemy';
import type { BossHazard } from '@/entities/boss/BossAttacks';
import type { EvilKing } from '@/entities/boss/EvilKing';
import { Arrow, FrostBolt, PlayerShot, ReflectedOrb } from '@/entities/weapons/PlayerShots';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';
import type { LevelExtensions } from '@/systems/LevelExtensions';
import type { WeaponId } from '@/types';
import { finalBattleLoadout } from '@/weapons/arsenal';
import { WEAPONS, weaponDef } from '@/weapons/weapons';

/** On-screen weapon buttons (touch) push commands here; the controller drains them. */
export const weaponTouch: Array<'attack' | 'next'> = [];

/** The current loadout, for HUD widgets created after the controller. */
export let currentLoadout: { active: WeaponId; owned: WeaponId[] } | null = null;

/**
 * The hero's relic weapons in Level 1-4 (`features.weapons`).
 *
 *   X / J     attack with the active weapon
 *   1 2 3     pick Dawnblade / Echo Bow / Frost Staff
 *   Q / E     previous / next weapon
 *
 * The keys are read through this scene's own keyboard plugin, so nothing
 * changes in Levels 1-1 to 1-3 (no weapons, no new keys there). The Player
 * class is untouched: the controller only reads its position and facing.
 */
export class WeaponController {
  readonly loadout: WeaponId[];
  active: WeaponId;
  private readyAt: Record<WeaponId, number> = { sword: 0, bow: 0, staff: 0 };

  constructor(
    private scene: GameScene,
    private ext: LevelExtensions,
  ) {
    const { owned, lent } = finalBattleLoadout();
    this.loadout = WEAPONS.map((w) => w.id).filter((id) => owned.includes(id) || lent.includes(id));
    this.active = this.loadout[0] ?? 'sword';
    weaponTouch.length = 0;
    currentLoadout = { active: this.active, owned: [...this.loadout] };

    const keyboard = scene.input.keyboard;
    keyboard?.on('keydown-X', () => this.attack());
    keyboard?.on('keydown-J', () => this.attack());
    keyboard?.on('keydown-ONE', () => this.select('sword'));
    keyboard?.on('keydown-TWO', () => this.select('bow'));
    keyboard?.on('keydown-THREE', () => this.select('staff'));
    keyboard?.on('keydown-NUMPAD_ONE', () => this.select('sword'));
    keyboard?.on('keydown-NUMPAD_TWO', () => this.select('bow'));
    keyboard?.on('keydown-NUMPAD_THREE', () => this.select('staff'));
    keyboard?.on('keydown-Q', () => this.cycle(-1));
    keyboard?.on('keydown-E', () => this.cycle(1));

    // The HUD scene starts after us; tell it the loadout on the next frame.
    scene.time.delayedCall(0, () => this.emitChanged());
    if (lent.length > 0) {
      const names = lent.map((id) => weaponDef(id).name).join(', ');
      scene.time.delayedCall(4800, () =>
        bus.emit('toast', { text: `Relics you have not earned yet are lent to you for this battle: ${names}.` }),
      );
    }
  }

  /* ------------------------------------------------------------ selection */

  select(id: WeaponId): void {
    if (!this.loadout.includes(id) || id === this.active) return;
    this.active = id;
    playSfx(this.scene, 'switch');
    this.emitChanged();
  }

  cycle(step: number): void {
    const i = this.loadout.indexOf(this.active);
    const next = this.loadout[(i + step + this.loadout.length) % this.loadout.length];
    if (next) this.select(next);
  }

  private emitChanged(): void {
    currentLoadout = { active: this.active, owned: [...this.loadout] };
    bus.emit('weapon:changed', { active: this.active, owned: [...this.loadout] });
  }

  /* --------------------------------------------------------------- attack */

  attack(): void {
    const scene = this.scene;
    const player = scene.player;
    const now = scene.time.now;
    if (!player || player.dead || !player.body.enable) return;
    if (now < this.readyAt[this.active]) return;
    const def = weaponDef(this.active);
    this.readyAt[this.active] = now + def.cooldownMs;
    bus.emit('weapon:fired', { id: def.id, cooldownMs: def.cooldownMs });

    const dir = player.direction;
    if (this.active === 'sword') this.swing(dir);
    else if (this.active === 'bow') {
      new Arrow(scene, player.x + dir * 18, player.y - 4, dir);
      playSfx(scene, 'bow');
    } else {
      new FrostBolt(scene, player.x + dir * 20, player.y - 6, dir);
      playSfx(scene, 'staff');
    }
  }

  /** Dawnblade: an instant arc in front of the hero. */
  private swing(dir: number): void {
    const scene = this.scene;
    const player = scene.player;
    playSfx(scene, 'sword');
    const cx = player.x + dir * 34;
    const cy = player.y - 6;
    const slash = scene.add
      .image(cx, cy, RELIC.slash)
      .setDepth(DEPTH.effects)
      .setFlipX(dir < 0)
      .setScale(0.8);
    scene.tweens.add({ targets: slash, alpha: 0, scale: 1.15, duration: 170, onComplete: () => slash.destroy() });

    const zone = new Phaser.Geom.Rectangle(cx - 34, cy - 30, 68, 60);
    const hits = (body: Phaser.Physics.Arcade.Body) =>
      Phaser.Geom.Intersects.RectangleToRectangle(zone, new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height));

    for (const child of [...scene.groups.enemies.getChildren()]) {
      const enemy = child as Enemy;
      if (enemy.alive && enemy.body && hits(enemy.body)) this.defeatEnemy(enemy, 0x7ef2d0);
    }
    for (const child of [...this.ext.groups.bossHazards.getChildren()]) {
      const hazard = child as BossHazard;
      if (!hazard.active || !hazard.shootable || !hits(hazard.body)) continue;
      this.reflect(hazard);
    }
    const boss = this.ext.boss;
    if (boss && !boss.defeated && boss.body.enable && hits(boss.body)) boss.takeWeaponHit('sword');
  }

  /** Bat an orb back at the king. */
  private reflect(orb: BossHazard): void {
    const boss = this.ext.boss;
    const scene = this.scene;
    scene.burst(orb.x, orb.y, 0xffe066, 6);
    if (boss && !boss.defeated) {
      new ReflectedOrb(scene, orb.x, orb.y, boss.x, boss.y - boss.displayHeight * 0.55);
      gameState.addScore(20);
    }
    orb.destroy();
  }

  private defeatEnemy(enemy: Enemy, tint: number): void {
    enemy.kill();
    gameState.addScore(enemy.points);
    this.scene.burst(enemy.x, enemy.y, tint, 8);
  }

  /* ----------------------------------------------------------- collisions */

  setupCollisions(): void {
    const scene = this.scene;
    const shots = this.ext.groups.playerShots;
    const { solids } = scene.level;

    scene.physics.add.overlap(shots, solids, (object) => {
      const shot = object as PlayerShot;
      if (shot.kind !== 'reflect') shot.impact(shot.kind === 'staff' ? 0x9fe3ff : 0xffd166);
    });
    scene.physics.add.overlap(shots, scene.groups.enemies, (a, b) => {
      const shot = a as PlayerShot;
      const enemy = b as Enemy;
      if (!shot.active || !enemy.alive) return;
      this.defeatEnemy(enemy, shot.kind === 'staff' ? 0x9fe3ff : 0xffd166);
      if (!shot.pierce) shot.impact(0xffd166);
    });
    scene.physics.add.overlap(shots, this.ext.groups.bossHazards, (a, b) => {
      const shot = a as PlayerShot;
      const hazard = b as BossHazard;
      if (!shot.active || !hazard.active || shot.kind === 'reflect') return;
      if (shot.kind === 'staff' && !hazard.piercing) {
        // Frost freezes debris and orbs solid; they shatter harmlessly.
        hazard.pop(0x9fe3ff);
        gameState.addScore(15);
      } else if (shot.kind === 'bow' && hazard.shootable) {
        hazard.pop(0xffd166);
        shot.impact(0xffd166);
        gameState.addScore(10);
      }
    });
  }

  /** Wire shots against the boss (he registers while the level is built). */
  bindBoss(boss: EvilKing): void {
    this.scene.physics.add.overlap(this.ext.groups.playerShots, boss, (a, b) => {
      const shot = (a instanceof PlayerShot ? a : b) as PlayerShot;
      if (!shot.active || boss.defeated) return;
      boss.takeWeaponHit(shot.kind, { x: shot.x, y: shot.y });
      shot.impact(shot.kind === 'staff' ? 0x9fe3ff : 0xffe066);
    });
  }

  update(): void {
    while (weaponTouch.length > 0) {
      const command = weaponTouch.shift();
      if (command === 'attack') this.attack();
      else if (command === 'next') this.cycle(1);
    }
  }
}
