import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { RELIC } from '@/core/relicTextures';
import { playSfx } from '@/audio/sfx';
import type { GameScene } from '@/scenes/GameScene';
import type { LevelPart } from '@/systems/LevelExtensions';

interface Plank {
  image: Phaser.Physics.Arcade.Image;
  falling: boolean;
}

/**
 * A long rope bridge over a chasm that collapses behind the hero.
 *
 *  - It starts when the hero steps onto it (after a short warning rumble).
 *  - A collapse front then sweeps along it at `speed` px/s and never falls
 *    more than `lag` px behind the hero, so they must keep moving.
 *  - Planks behind the front shake for a moment, then drop into the chasm.
 *  - While on the bridge the hero cannot go back: they are held at the
 *    furthest point they have reached (knock-backs included).
 *  - Raiders on the bridge fall with the planks under them.
 *  - Falling costs a life as usual and respawns at the last checkpoint.
 *
 * JSON: { "type": "bridge.collapsing", "x": 16, "y": 14, "length": 36 }
 *       x, y = first plank (tiles); optional "speed" (px/s), "lag" (px), "delay" (ms)
 */
export class CollapsingBridge implements LevelPart {
  readonly startX: number;
  readonly endX: number;
  private topY: number;
  private planks: Plank[] = [];
  private group: Phaser.Physics.Arcade.StaticGroup;
  private rope: Phaser.GameObjects.Graphics;
  private state: 'idle' | 'warning' | 'running' | 'crossed' | 'gone' = 'idle';
  private front = 0;
  private backLimit = 0;
  private startedAt = 0;
  private lastCrack = 0;
  private speed: number;
  private lag: number;
  private delay: number;

  constructor(
    private scene: GameScene,
    x: number,
    y: number,
    length: number,
    options: { speed?: number; lag?: number; delay?: number } = {},
  ) {
    const ts = GAME.TILE_SIZE;
    this.startX = x - ts / 2;
    this.endX = this.startX + length * ts;
    this.topY = y - ts / 2;
    this.speed = options.speed ?? 150;
    this.lag = options.lag ?? 340;
    this.delay = options.delay ?? 900;

    this.group = scene.physics.add.staticGroup();
    for (let i = 0; i < length; i++) {
      const image = scene.physics.add.staticImage(this.startX + i * ts + ts / 2, this.topY + 6, RELIC.plank);
      image.setDepth(DEPTH.tiles);
      image.body.setSize(ts, 12);
      image.refreshBody();
      this.group.add(image);
      this.planks.push({ image, falling: false });
    }
    for (const px of [this.startX - 2, this.endX + 2]) {
      scene.add.image(px, this.topY + 8, RELIC.post).setOrigin(0.5, 1).setDepth(DEPTH.tiles + 1).setScale(1, 1.2);
    }
    this.rope = scene.add.graphics().setDepth(DEPTH.tiles + 1);
    this.drawRope(this.startX);
    scene.ext?.registerPart(this);
  }

  /** A game object for the entity registry. */
  get handle(): Phaser.GameObjects.GameObject {
    return this.rope;
  }

  get running(): boolean {
    return this.state === 'warning' || this.state === 'running';
  }

  setupCollisions(): void {
    const scene = this.scene;
    scene.physics.add.collider(scene.player, this.group);
    scene.physics.add.collider(scene.groups.enemies, this.group);
    // Respawned past the bridge (checkpoint on the far side): it is already gone.
    if (scene.player.x > this.endX) this.removeAll();
  }

  update(time: number, delta: number): void {
    const player = this.scene.player;
    if (!player || player.dead) return;

    if (this.state === 'idle') {
      if (player.x > this.startX + 24 && player.x < this.endX && player.y < this.topY + 8) this.begin(time);
      return;
    }
    if (this.state === 'gone') return;

    if (this.state === 'warning' && time - this.startedAt > this.delay) {
      this.state = 'running';
      bus.emit('toast', { text: 'The bridge is collapsing! RUN, and do not look back!' });
      playSfx(this.scene, 'collapse');
    }

    if (this.state === 'running' || this.state === 'crossed') {
      const speed = this.state === 'crossed' ? this.speed * 2.5 : this.speed;
      this.front += (speed * Math.min(delta, 50)) / 1000;
      if (this.state === 'running') this.front = Math.max(this.front, player.x - this.lag);
      this.collapseUpTo(time);
    }

    // Forward only: hold the hero at the furthest point reached on the bridge.
    if (this.state === 'warning' || this.state === 'running') {
      this.backLimit = Math.max(this.backLimit, player.x);
      if (player.x < this.backLimit) {
        player.x = this.backLimit;
        if (player.body.velocity.x < 0) player.body.setVelocityX(0);
      }
      if (player.x > this.endX + 12) {
        this.state = 'crossed';
        bus.emit('toast', { text: 'You made it across!' });
      }
    }
  }

  private begin(time: number): void {
    this.state = 'warning';
    this.startedAt = time;
    this.front = this.startX;
    this.backLimit = this.scene.player.x;
    this.scene.cameras.main.shake(this.delay, 0.004);
    playSfx(this.scene, 'crack');
    bus.emit('toast', { text: 'The old bridge groans under your feet...' });
  }

  private collapseUpTo(time: number): void {
    let all = true;
    for (const plank of this.planks) {
      if (plank.falling) continue;
      all = false;
      if (plank.image.x + GAME.TILE_SIZE / 2 > this.front) break;
      this.drop(plank, time);
    }
    this.drawRope(this.front);
    if (all && this.state === 'crossed') {
      this.state = 'gone';
      this.rope.clear();
    }
  }

  private drop(plank: Plank, time: number): void {
    plank.falling = true;
    const image = plank.image;
    if (time - this.lastCrack > 120) {
      this.lastCrack = time;
      playSfx(this.scene, 'crack', 0.6);
    }
    // Shake (still solid), then fall away.
    this.scene.tweens.add({
      targets: image,
      x: image.x + 2,
      yoyo: true,
      repeat: 3,
      duration: 40,
      onComplete: () => {
        if (image.body) image.body.enable = false;
        this.scene.burst(image.x, image.y, 0xa8743c, 3);
        this.scene.tweens.add({
          targets: image,
          y: image.y + 340,
          angle: Phaser.Math.Between(-80, 80),
          alpha: 0,
          duration: 900,
          ease: 'Quad.easeIn',
          onComplete: () => image.destroy(),
        });
      },
    });
  }

  private removeAll(): void {
    for (const plank of this.planks) plank.image.destroy();
    this.planks = [];
    this.rope.clear();
    this.state = 'gone';
  }

  /** Hand ropes from the collapse front to the far post. */
  private drawRope(fromX: number): void {
    const g = this.rope;
    g.clear();
    const x0 = Math.max(this.startX, fromX);
    if (x0 >= this.endX) return;
    g.lineStyle(2, 0xd9c08a, 1);
    for (const offset of [-30, -2]) {
      g.beginPath();
      const steps = Math.max(2, Math.ceil((this.endX - x0) / 32));
      for (let i = 0; i <= steps; i++) {
        const x = x0 + ((this.endX - x0) * i) / steps;
        const sag = Math.sin((i / steps) * Math.PI) * 10;
        if (i === 0) g.moveTo(x, this.topY + offset + sag);
        else g.lineTo(x, this.topY + offset + sag);
      }
      g.strokePath();
    }
  }

  destroy(): void {
    this.rope.destroy();
  }
}
