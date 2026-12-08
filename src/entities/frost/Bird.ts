import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { FROST } from '@/core/frostTextures';
import { Enemy } from '@/entities/Enemy';
import { Bomb } from '@/entities/frost/Bomb';
import type { GameScene } from '@/scenes/GameScene';
import type { DamageSource } from '@/types';

export interface BirdOptions {
  /** Patrol half-width in tiles. */
  range?: number;
  /** 'swoop' dives at the hero; 'bomber' drops bombs from above. */
  mode?: 'swoop' | 'bomber';
  speed?: number;
}

type BirdState = 'patrol' | 'warn' | 'dive' | 'climb';

/**
 * A frost hawk. Patrols the sky on a gentle sine path.
 *
 *  swoop:  when the hero passes below, it flashes and screeches for a moment
 *          (the telegraph), then dives at where the hero *was*, then climbs
 *          back to its patrol height.
 *  bomber: when the hero is right below, it drops a bomb, then waits.
 *
 * Stompable like any enemy. JSON:
 *   { "type": "enemy.bird", "x": 40, "y": 7, "range": 4, "mode": "swoop" }
 */
export class Bird extends Enemy {
  readonly damageSource: DamageSource = 'bird';

  private homeX: number;
  private homeY: number;
  private range: number;
  private mode: 'swoop' | 'bomber';
  private dir = -1;
  private phase: BirdState = 'patrol';
  private stateAt = 0;
  private cooldownUntil = 0;
  private target = new Phaser.Math.Vector2();

  constructor(scene: GameScene, x: number, y: number, options: BirdOptions = {}) {
    super(scene, x, y, FROST.bird, 0);
    this.homeX = x;
    this.homeY = y;
    this.range = (options.range ?? 4) * GAME.TILE_SIZE;
    this.mode = options.mode ?? 'swoop';
    this.speed = options.speed ?? 85;
    this.points = 150;

    // Join the group first: a physics group resets gravity on add.
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(22, 14);
    this.body.setOffset(5, 6);
    this.play('frost-bird-flap');
    if (this.mode === 'bomber') this.setTint(0xffc9c9);
  }

  protected tick(time: number, _delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    const body = this.body;

    switch (this.phase) {
      case 'patrol': {
        if (this.x < this.homeX - this.range || body.blocked.left) this.dir = 1;
        if (this.x > this.homeX + this.range || body.blocked.right) this.dir = -1;
        body.setVelocityX(this.dir * this.speed);
        // gentle bob around the home altitude
        const wantY = this.homeY + Math.sin(time / 380) * 10;
        body.setVelocityY((wantY - this.y) * 4);
        this.setFlipX(this.dir > 0);

        if (!player || player.dead || time < this.cooldownUntil) break;
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        if (this.mode === 'swoop' && Math.abs(dx) < 170 && dy > 40 && dy < 260) {
          this.enter('warn', time);
          body.setVelocity(0, -30);
          this.target.set(player.x, player.y);
        } else if (this.mode === 'bomber' && Math.abs(dx) < 36 && dy > 40 && dy < 320) {
          new Bomb(scene, this.x, this.y + 14, { falling: true });
          this.cooldownUntil = time + 2300;
        }
        break;
      }
      case 'warn': {
        // Telegraph: hover, flash, shake.
        this.setTint(Math.floor(time / 70) % 2 === 0 ? 0xff6b6b : 0xffffff);
        this.x += Math.sin(time / 18) * 0.8;
        this.setFlipX(this.target.x > this.x);
        if (time - this.stateAt > 420) {
          this.clearTint();
          const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
          body.setVelocity(Math.cos(angle) * 300, Math.sin(angle) * 300);
          this.enter('dive', time);
        }
        break;
      }
      case 'dive': {
        if (time - this.stateAt > 850 || body.blocked.down || this.y > this.target.y + 20) {
          this.enter('climb', time);
        }
        break;
      }
      case 'climb': {
        body.setVelocityX(this.dir * this.speed * 0.6);
        body.setVelocityY(-150);
        if (this.y <= this.homeY) {
          this.cooldownUntil = time + 1600;
          this.enter('patrol', time);
        }
        break;
      }
    }
  }

  private enter(state: BirdState, time: number): void {
    this.phase = state;
    this.stateAt = time;
  }
}
