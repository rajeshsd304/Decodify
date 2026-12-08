import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { RELIC } from '@/core/relicTextures';
import { playSfx } from '@/audio/sfx';
import { PLAYER_ANIM } from '@/entities/Player';
import type { GameScene } from '@/scenes/GameScene';
import { input } from '@/systems/InputManager';
import type { LevelPart } from '@/systems/LevelExtensions';

/**
 * A magic carpet. Touch it and it carries the hero forward to `toX`.
 *
 *  - Jump (held) rises, Down dives; it flies forward on its own.
 *  - Ground enemies and hazards cannot touch the rider. Birds still can, so
 *    the ride is a breather, not a free pass. Weapons work while riding.
 *  - The HUD shows how long the ride lasts.
 *  - At the end it glides down onto solid ground at `toX`, sets the hero on
 *    their feet, and flies away.
 *
 * JSON: { "type": "carpet.magic", "x": 60, "y": 14, "toX": 96, "top": 5, "bottom": 12 }
 *       top/bottom: altitude limits (tile rows); optional "speed" (px/s)
 */
export class MagicCarpet implements LevelPart {
  private sprite: Phaser.GameObjects.Sprite;
  private sparkles: Phaser.GameObjects.Particles.ParticleEmitter;
  private state: 'waiting' | 'riding' | 'landing' | 'done' = 'waiting';
  private homeY: number;
  private toX: number;
  private minY: number;
  private maxY: number;
  private speed: number;
  private durationMs: number;
  private startX = 0;
  private lastEmit = 0;
  private landY = 0;

  constructor(
    private scene: GameScene,
    x: number,
    y: number,
    options: { toX: number; top: number; bottom: number; speed?: number },
  ) {
    const ts = GAME.TILE_SIZE;
    this.homeY = y + 4;
    this.toX = options.toX * ts + ts / 2;
    this.minY = options.top * ts;
    this.maxY = options.bottom * ts;
    this.speed = options.speed ?? 210;
    this.durationMs = ((this.toX - x) / this.speed) * 1000;

    this.sprite = scene.add.sprite(x, this.homeY, RELIC.carpet, 0).setDepth(DEPTH.player + 1);
    this.sprite.play('l4-carpet-wave');
    this.sparkles = scene.add.particles(0, 0, RELIC.sparkle, {
      follow: this.sprite,
      followOffset: { x: -20, y: 4 },
      speed: { min: 10, max: 40 },
      angle: { min: 150, max: 210 },
      lifespan: 700,
      alpha: { start: 1, end: 0 },
      tint: [0xffe066, 0xd58bff, 0x9fe3ff],
      frequency: 90,
    });
    this.sparkles.setDepth(DEPTH.player);
    scene.ext?.registerPart(this);
  }

  /** A game object for the entity registry. */
  get handle(): Phaser.GameObjects.GameObject {
    return this.sprite;
  }

  /** True while the hero rides: ground enemies and hazards are ignored. */
  get protects(): boolean {
    return this.state === 'riding' || this.state === 'landing';
  }

  setupCollisions(): void {
    // Respawned beyond the landing point: the carpet has already flown.
    if (this.scene.player.x > this.toX) this.flyAway(true);
  }

  update(time: number, delta: number): void {
    const player = this.scene.player;
    const dt = Math.min(delta, 50) / 1000;
    if (this.state === 'waiting') {
      this.sprite.y = this.homeY + Math.sin(time / 300) * 4;
      if (!player.dead && Phaser.Geom.Intersects.RectangleToRectangle(this.bounds(), player.getBounds())) {
        this.mount();
      }
      return;
    }
    if (this.state === 'done') return;

    if (this.state === 'riding') {
      const climb = (input.jumpHeld ? -1 : 0) + (input.down ? 1 : 0);
      this.sprite.x += this.speed * dt;
      this.sprite.y = Phaser.Math.Clamp(this.sprite.y + climb * 180 * dt, this.minY, this.maxY);
      this.sprite.y += Math.sin(time / 180) * 0.4;
      if (this.sprite.x >= this.toX - 96) this.beginLanding();
    } else {
      // landing: glide onto the ground at toX
      this.sprite.x = Math.min(this.toX, this.sprite.x + this.speed * 0.6 * dt);
      this.sprite.y = Math.min(this.landY, this.sprite.y + 220 * dt);
      if (this.sprite.x >= this.toX && this.sprite.y >= this.landY) {
        this.dismount();
        return;
      }
    }

    // Carry the hero (sprite only; Arcade syncs the body next step).
    player.x = this.sprite.x;
    player.y = this.sprite.y - 22;
    player.body.setVelocity(0, 0);
    player.setFlipX(false);
    player.play(PLAYER_ANIM.idle, true);

    if (time - this.lastEmit > 100) {
      this.lastEmit = time;
      const remaining = Math.max(0, ((this.toX - this.sprite.x) / this.speed) * 1000);
      bus.emit('carpet:changed', { remainingMs: remaining, durationMs: this.durationMs });
    }
  }

  private bounds(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.sprite.x - 30, this.sprite.y - 16, 60, 24);
  }

  private mount(): void {
    const player = this.scene.player;
    this.state = 'riding';
    this.startX = this.sprite.x;
    this.durationMs = ((this.toX - this.startX) / this.speed) * 1000;
    player.body.setAllowGravity(false);
    player.body.setVelocity(0, 0);
    playSfx(this.scene, 'carpet');
    this.sparkles.setFrequency(30);
    this.scene.burst(this.sprite.x, this.sprite.y, 0xffe066, 14);
    bus.emit('toast', {
      text: `Magic carpet! Hold Jump to rise, Down to dive. Ground foes and spikes cannot reach you, but watch the birds. (${Math.round(this.durationMs / 1000)}s)`,
    });
    bus.emit('carpet:changed', { remainingMs: this.durationMs, durationMs: this.durationMs });
  }

  private beginLanding(): void {
    this.state = 'landing';
    this.landY = this.groundTopAt(this.toX) - 6;
  }

  /** Top of the first solid tile under `x`, starting at the carpet's altitude. */
  private groundTopAt(x: number): number {
    const level = this.scene.level;
    const ts = level.tileSize;
    for (let row = Math.floor(this.minY / ts); row < level.heightTiles; row++) {
      if (level.isSolidAt(x, row * ts + 1)) return row * ts;
    }
    return this.maxY;
  }

  private dismount(): void {
    const scene = this.scene;
    const player = scene.player;
    const level = scene.level;
    player.body.setAllowGravity(true);
    player.body.setVelocity(0, 0);
    player.x = this.toX;
    player.y = this.landY - 18;
    // Never leave the hero inside a wall.
    let guard = 0;
    while (guard++ < 8 && (level.isSolidAt(player.x, player.y) || level.isSolidAt(player.x, player.y + 12))) {
      player.y -= level.tileSize;
    }
    bus.emit('carpet:changed', { remainingMs: 0, durationMs: this.durationMs });
    bus.emit('toast', { text: 'The carpet sets you down gently and soars away.' });
    playSfx(scene, 'carpet', 0.6);
    this.flyAway(false);
  }

  private flyAway(instant: boolean): void {
    this.state = 'done';
    this.sparkles.stop();
    if (instant) {
      this.sprite.setVisible(false);
      return;
    }
    this.scene.tweens.add({
      targets: this.sprite,
      x: this.sprite.x + 420,
      y: this.sprite.y - 260,
      alpha: 0,
      duration: 1600,
      ease: 'Quad.easeIn',
    });
  }

  destroy(): void {
    this.sparkles.destroy();
  }
}
