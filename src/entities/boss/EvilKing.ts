import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { DESERT, KING_FRAME } from '@/core/desertTextures';
import { RELIC } from '@/core/relicTextures';
import { TEX } from '@/core/textures';
import { playSfx } from '@/audio/sfx';
import { DarkOrb, Meteor, Shockwave } from '@/entities/boss/BossAttacks';
import {
  freshDefense,
  resolveHit,
  type HitKind,
  type HitOutcome,
  type KingDefense,
} from '@/entities/boss/kingRules';
import { Walker } from '@/entities/enemies/Walker';
import type { GameScene } from '@/scenes/GameScene';
import { weaponDef } from '@/weapons/weapons';

type State =
  | 'dormant'
  | 'intro'
  | 'idle'
  | 'teleport'
  | 'slamWarn'
  | 'slamJump'
  | 'stunned'
  | 'castWarn'
  | 'casting'
  | 'rainWarn'
  | 'raining'
  | 'tired'
  | 'enraged'
  | 'defeated';

type Attack = 'slam' | 'volley' | 'rain';

/** Drawn 1.5x: he towers over the hero and every other enemy. */
const SCALE = 1.5;
const H = KING_FRAME.h * SCALE;

/**
 * Per-phase numbers. Phase 2 starts at 2/3 health, phase 3 at 1/3.
 *  - Phase 1: slam and rain leave him open; no ward. Learn the weapons.
 *  - Phase 2: faster, and the Dark Ward returns after every opening (Frost
 *    Staff needed).
 *  - Phase 3: slam and rain no longer tire him: only an Echo Bow arrow into
 *    the crown gem opens him up. He also calls guards and teleports more.
 */
const PHASES = [
  { idleMs: 1000, slamWarn: 900, waveSpeed: 250, stunMs: 2600, castWarn: 1300, orbs: 3, orbSpeed: 220, rainWarn: 1100, meteors: 3, tiredMs: 1900, slamStuns: true, rainTires: true, teleport: 0.3 },
  { idleMs: 800, slamWarn: 760, waveSpeed: 290, stunMs: 2300, castWarn: 1150, orbs: 4, orbSpeed: 250, rainWarn: 950, meteors: 4, tiredMs: 1600, slamStuns: true, rainTires: true, teleport: 0.45 },
  { idleMs: 650, slamWarn: 640, waveSpeed: 330, stunMs: 2200, castWarn: 1050, orbs: 5, orbSpeed: 270, rainWarn: 850, meteors: 5, tiredMs: 0, slamStuns: false, rainTires: false, teleport: 0.55 },
];

export const BOSS_NAME = 'The Evil King';

const FEEDBACK: Partial<Record<HitOutcome, { text: string; color: string }>> = {
  blocked: { text: 'WARDED: use the Frost Staff!', color: '#d58bff' },
  wardBroken: { text: 'WARD SHATTERED!', color: '#9fe3ff' },
  interrupt: { text: 'SPELL BROKEN!', color: '#ffd166' },
  chill: { text: 'CHILLED', color: '#9fe3ff' },
  glance: { text: 'GLANCE', color: '#c9d6e8' },
};

/**
 * The Evil King, the final boss, built around the three relic weapons (see
 * kingRules.ts for the exact hit rules).
 *
 * Attacks, all telegraphed:
 *   SLAM    crouches, flashes red, leaps and slams: shockwaves run along the
 *           floor (jump them). Phases 1-2: he is STUNNED afterwards.
 *   VOLLEY  raises his staff, red aim lines lock on, then dark orbs fly.
 *           Swing the Dawnblade at an orb to bat it back at him.
 *   RAIN    red rings mark the floor, then rocks fall on them. The Frost
 *           Staff shatters falling rocks. Phases 1-2: TIRED afterwards.
 *
 * While winding up a volley or the rain, the gem on his crown glows: an Echo
 * Bow arrow into it breaks the spell and STUNS him.
 *
 * JSON: { "type": "boss.king", "x": 48, "y": 13, "hp": 60 }
 */
export class EvilKing extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly maxHp: number;
  hp: number;
  phase = 1;

  private mode: State = 'dormant';
  private stateAt = 0;
  private hitCooldown: Partial<Record<HitKind, number>> = {};
  private cycle = 0;
  private nextAttack: Attack = 'slam';
  private castToken = 0;
  private aim = new Phaser.Math.Vector2();
  private aimLines?: Phaser.GameObjects.Graphics;
  private markers: Phaser.GameObjects.Image[] = [];
  private stars?: Phaser.GameObjects.Particles.ParticleEmitter;
  private bubble?: Phaser.GameObjects.Text;
  private wardImage: Phaser.GameObjects.Image;
  private gemGlow: Phaser.GameObjects.Image;
  private defense: KingDefense = freshDefense();
  private chilledUntil = 0;
  private lastFeedback = 0;
  private hurtUntil = 0;
  private warnedAdapt = new Set<string>();
  private floorY: number;

  constructor(scene: GameScene, x: number, y: number, hp = 60) {
    super(scene, x, y + GAME.TILE_SIZE / 2, DESERT.king, KING_FRAME.idle);
    this.floorY = y + GAME.TILE_SIZE / 2;
    this.maxHp = hp;
    this.hp = hp;
    this.setOrigin(0.5, 1);
    this.setScale(SCALE);
    this.setDepth(DEPTH.enemies);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    // Frame units; Arcade scales the body with the sprite. It reaches up over
    // the crown so arrows can strike the crown gem.
    this.body.setSize(36, 76);
    this.body.setOffset(14, 4);
    this.setFlipX(true);

    this.wardImage = scene.add.image(x, this.floorY - H / 2, RELIC.ward).setDepth(DEPTH.enemies + 1).setVisible(false);
    this.gemGlow = scene.add.image(x, 0, RELIC.gemGlow).setDepth(DEPTH.enemies + 2).setVisible(false);
    scene.ext?.registerBoss(this);
  }

  /** Openings: stunned (after a slam or a broken spell) or tired (after the rain). */
  get vulnerable(): boolean {
    return this.mode === 'stunned' || this.mode === 'tired';
  }

  get defeated(): boolean {
    return this.mode === 'defeated';
  }

  get dangerous(): boolean {
    return !this.vulnerable && this.mode !== 'dormant' && this.mode !== 'defeated';
  }

  get warded(): boolean {
    return this.defense.ward;
  }

  /** The crown gem glows while he winds up or casts a spell. */
  get gemLit(): boolean {
    return this.mode === 'castWarn' || this.mode === 'casting' || this.mode === 'rainWarn';
  }

  /** World position of the crown gem. */
  get gemPos(): { x: number; y: number } {
    return { x: this.x, y: this.y - 72 * SCALE };
  }

  private get gs(): GameScene {
    return this.scene as GameScene;
  }

  private get tune() {
    return PHASES[this.phase - 1];
  }

  private get chilled(): boolean {
    return this.scene.time.now < this.chilledUntil;
  }

  /** Called when the hero enters the arena. */
  wake(): void {
    if (this.mode !== 'dormant') return;
    this.enter('intro');
    playSfx(this.scene, 'roar');
    this.say('You crossed ice and sand to reach me?\nThen the dunes will be your grave!', 2600);
    this.emitBar(true);
    this.emitStatus();
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const player = this.gs.player;
    // A chilled king does everything 60% slower.
    const elapsed = (time - this.stateAt) / (this.chilled ? 1.6 : 1);
    if (this.bubble) this.bubble.setPosition(this.x, this.y - H - 6);
    this.syncAdornments(time);

    if (this.mode !== 'dormant' && this.mode !== 'defeated' && player && !this.vulnerable) {
      // Face the hero (the art faces right; flip to face left).
      this.setFlipX(player.x < this.x);
    }
    if (time < this.hurtUntil || this.mode === 'defeated') return;

    switch (this.mode) {
      case 'intro':
        if (elapsed > 2800) this.enter('idle');
        break;
      case 'idle':
        this.setFrame(KING_FRAME.idle);
        this.y = this.floorY + Math.sin(time / 300) * 1.5;
        if (elapsed > this.tune.idleMs) this.chooseAttack();
        break;
      case 'teleport':
        break; // driven by tweens
      case 'slamWarn':
        // Telegraph: crouch and pulse red.
        this.setTint(Math.floor(time / 90) % 2 === 0 ? 0xff5d5d : 0xffffff);
        if (elapsed > this.tune.slamWarn) this.slamJump();
        break;
      case 'stunned':
      case 'tired': {
        const limit = this.mode === 'stunned' ? this.tune.stunMs : this.tune.tiredMs;
        this.setFrame(KING_FRAME.stunned);
        // Gold flicker while open to attack.
        this.setTint(Math.floor(time / 160) % 2 === 0 ? 0xfff1a8 : 0xffffff);
        this.stars?.setPosition(this.x, this.y - 75 * SCALE);
        if (elapsed > limit) this.recover();
        break;
      }
      case 'castWarn':
        this.setFrame(KING_FRAME.cast);
        this.drawAim(time);
        if (elapsed > this.tune.castWarn) this.cast();
        break;
      case 'rainWarn':
        this.setFrame(KING_FRAME.cast);
        this.setTint(Math.floor(time / 110) % 2 === 0 ? 0xd58bff : 0xffffff);
        if (elapsed > this.tune.rainWarn) this.rain();
        break;
      case 'raining':
        if (elapsed > 1300) {
          this.clearTint();
          if (this.tune.rainTires) {
            this.enter('tired');
            this.setFrame(KING_FRAME.stunned);
            this.startStars();
            this.say('Hah... hah...', 1000);
          } else {
            this.enter('idle');
          }
        }
        break;
      case 'enraged':
        if (elapsed > 1300) {
          this.clearTint();
          this.enter('idle');
          if (this.phase >= 2) this.raiseWard();
        }
        break;
      default:
        break;
    }
    if (this.chilled && !this.vulnerable && this.mode !== 'slamWarn' && this.mode !== 'rainWarn') {
      this.setTint(0xbfe9ff);
    }
  }

  /** Ward bubble, crown gem glow. */
  private syncAdornments(time: number): void {
    this.wardImage.setPosition(this.x, this.y - H / 2 + 6);
    this.wardImage.setAlpha(this.alpha * (0.75 + 0.2 * Math.sin(time / 140)));
    this.wardImage.setVisible(this.defense.ward && this.mode !== 'defeated');
    const lit = this.gemLit && this.mode !== 'defeated';
    const gem = this.gemPos;
    this.gemGlow.setPosition(gem.x, gem.y).setVisible(lit);
    if (lit) this.gemGlow.setScale(1 + 0.35 * Math.sin(time / 70)).setAlpha(this.alpha);
  }

  /* -------------------------------------------------------------- choose */

  private chooseAttack(): void {
    // Phase 1 runs a fixed, learnable order. Later phases mix it up.
    const order: Attack[] = ['slam', 'volley', 'rain'];
    if (this.phase === 1) {
      this.nextAttack = order[this.cycle % 3];
    } else {
      const options = order.filter((a) => a !== this.nextAttack);
      this.nextAttack = options[Math.floor(Math.random() * options.length)];
    }
    this.cycle += 1;

    // Sometimes vanish and reappear on the far side, away from the hero.
    const player = this.gs.player;
    const arena = this.gs.ext?.arena;
    if (arena && player && this.cycle > 1 && Math.random() < this.tune.teleport) {
      const targetX = player.x < (arena.left + arena.right) / 2 ? arena.right - 100 : arena.left + 100;
      if (Math.abs(targetX - this.x) > 120) {
        this.teleportTo(targetX);
        return;
      }
    }
    this.begin(this.nextAttack);
  }

  private begin(attack: Attack): void {
    if (attack === 'slam') {
      this.enter('slamWarn');
      this.setFrame(KING_FRAME.idle);
      this.scene.tweens.add({ targets: this, scaleY: 0.86 * SCALE, scaleX: 1.08 * SCALE, duration: 180 });
      this.gs.burst(this.x - 30, this.floorY - 4, 0xc98a55, 5);
      this.gs.burst(this.x + 30, this.floorY - 4, 0xc98a55, 5);
    } else if (attack === 'volley') {
      this.enter('castWarn');
      this.setFrame(KING_FRAME.cast);
      const player = this.gs.player;
      this.aim.set(player.x, player.y);
      this.aimLines = this.scene.add.graphics().setDepth(DEPTH.effects);
    } else {
      this.enter('rainWarn');
      this.setFrame(KING_FRAME.cast);
      this.placeMarkers();
    }
  }

  private teleportTo(x: number): void {
    this.enter('teleport');
    this.gs.burst(this.x, this.y - H / 2, 0x9b4dca, 12);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        if (this.defeated) return;
        this.x = x;
        this.gs.burst(this.x, this.y - H / 2, 0x9b4dca, 12);
        this.scene.tweens.add({
          targets: this,
          alpha: 1,
          duration: 220,
          onComplete: () => {
            if (!this.defeated && this.mode === 'teleport') this.begin(this.nextAttack);
          },
        });
      },
    });
  }

  /* ---------------------------------------------------------------- slam */

  private slamJump(): void {
    this.enter('slamJump');
    this.clearTint();
    this.scene.tweens.add({ targets: this, scaleY: SCALE, scaleX: SCALE, duration: 120 });
    this.scene.tweens.add({
      targets: this,
      y: this.floorY - 140,
      duration: 320,
      ease: 'Quad.easeOut',
      yoyo: true,
      hold: 80,
      onComplete: () => {
        if (this.defeated || this.mode !== 'slamJump') return;
        this.y = this.floorY;
        this.landSlam();
      },
    });
  }

  private landSlam(): void {
    const arena = this.gs.ext?.arena;
    this.scene.cameras.main.shake(240, 0.013);
    this.gs.burst(this.x, this.floorY - 6, 0xc98a55, 16);
    playSfx(this.scene, 'collapse', 0.7);
    if (arena) {
      const speed = this.tune.waveSpeed;
      new Shockwave(this.gs, this.x - 40, this.floorY, -1, speed, arena.left, arena.right);
      new Shockwave(this.gs, this.x + 40, this.floorY, 1, speed, arena.left, arena.right);
    }
    if (this.tune.slamStuns) {
      this.enter('stunned');
      this.setFrame(KING_FRAME.stunned);
      this.startStars();
    } else {
      this.enter('idle');
      if (this.cycle % 3 === 0) this.say('Too slow! Only my crown can betray me now...', 1500);
    }
  }

  /* -------------------------------------------------------------- volley */

  private drawAim(time: number): void {
    const g = this.aimLines;
    if (!g) return;
    g.clear();
    if (Math.floor(time / 80) % 2 === 0) return; // flicker
    const ox = this.staffX();
    const oy = this.staffY();
    const base = Phaser.Math.Angle.Between(ox, oy, this.aim.x, this.aim.y);
    g.lineStyle(2, 0xff3b5c, 0.8);
    for (const a of this.spread(base)) {
      g.lineBetween(ox, oy, ox + Math.cos(a) * 700, oy + Math.sin(a) * 700);
    }
  }

  private spread(base: number): number[] {
    const n = this.tune.orbs;
    const step = 0.16;
    return Array.from({ length: n }, (_, i) => base + (i - (n - 1) / 2) * step);
  }

  private staffX(): number {
    return this.x + (this.flipX ? -26 : 26) * SCALE;
  }

  private staffY(): number {
    return this.y - 76 * SCALE;
  }

  private cast(): void {
    this.enter('casting');
    this.aimLines?.destroy();
    this.aimLines = undefined;
    const token = ++this.castToken;
    const ox = this.staffX();
    const oy = this.staffY();
    const base = Phaser.Math.Angle.Between(ox, oy, this.aim.x, this.aim.y);
    this.spread(base).forEach((angle, i) => {
      this.scene.time.delayedCall(i * 130, () => {
        if (this.mode !== 'casting' || token !== this.castToken) return;
        new DarkOrb(this.gs, ox, oy, angle, this.tune.orbSpeed);
      });
    });
    this.scene.time.delayedCall(this.tune.orbs * 130 + 400, () => {
      if (this.mode === 'casting' && token === this.castToken) this.enter('idle');
    });
  }

  /* ---------------------------------------------------------------- rain */

  private placeMarkers(): void {
    const arena = this.gs.ext?.arena;
    const player = this.gs.player;
    if (!arena || !player) return;
    const xs = [Phaser.Math.Clamp(player.x, arena.left + 40, arena.right - 40)];
    let guard = 0;
    while (xs.length < this.tune.meteors && guard++ < 50) {
      const x = Phaser.Math.Between(arena.left + 50, arena.right - 50);
      if (xs.every((other) => Math.abs(other - x) > 90)) xs.push(x);
    }
    this.markers = xs.map((x) =>
      this.scene.add
        .image(x, this.floorY - 3, DESERT.marker)
        .setDepth(DEPTH.hazards)
        .setAlpha(0.9),
    );
    this.scene.tweens.add({ targets: this.markers, scaleX: 1.25, alpha: 0.5, yoyo: true, repeat: -1, duration: 160 });
  }

  private rain(): void {
    this.enter('raining');
    this.setFrame(KING_FRAME.cast);
    const token = ++this.castToken;
    const top = this.scene.cameras.main.worldView.top - 30;
    this.markers.forEach((marker, i) => {
      const x = marker.x;
      this.scene.time.delayedCall(i * 90, () => {
        if (this.defeated || token !== this.castToken) return;
        new Meteor(this.gs, x, top, this.floorY);
      });
    });
    this.scene.time.delayedCall(1000, () => this.clearMarkers());
  }

  private clearMarkers(): void {
    for (const m of this.markers) {
      this.scene.tweens.killTweensOf(m);
      m.destroy();
    }
    this.markers = [];
  }

  /* ------------------------------------------------------------ recovery */

  private recover(): void {
    this.clearTint();
    this.stars?.destroy();
    this.stars = undefined;
    this.setFrame(KING_FRAME.idle);
    this.enter('idle');
    if (this.phase >= 2) this.raiseWard();
  }

  private startStars(): void {
    this.stars?.destroy();
    this.stars = this.scene.add.particles(this.x, this.y - 75 * SCALE, TEX.particle, {
      speed: { min: 20, max: 40 },
      lifespan: 500,
      scale: { start: 0.7, end: 0 },
      tint: [0xffe066, 0xffffff],
      frequency: 90,
    });
    this.stars.setDepth(DEPTH.effects);
  }

  private raiseWard(): void {
    if (this.defense.ward || this.defeated) return;
    this.defense.ward = true;
    playSfx(this.scene, 'wardUp');
    this.wardImage.setVisible(true).setScale(0.3);
    this.scene.tweens.add({ targets: this.wardImage, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.emitStatus();
  }

  /** A spell broken by an arrow in the crown gem: cancel it and reel. */
  private interrupt(): void {
    this.castToken += 1;
    this.aimLines?.destroy();
    this.aimLines = undefined;
    this.clearMarkers();
    this.clearTint();
    this.enter('stunned');
    this.setFrame(KING_FRAME.stunned);
    this.startStars();
    this.scene.cameras.main.shake(120, 0.006);
    this.say('Argh! My spell!', 1000);
  }

  /* -------------------------------------------------------------- damage */

  /**
   * Resolve a hit from the hero. `at` is where a projectile struck (used for
   * the crown gem). Returns what happened (see kingRules.ts).
   */
  takeWeaponHit(kind: HitKind, at?: { x: number; y: number }): HitOutcome | 'ignored' {
    const now = this.scene.time.now;
    if (this.defeated || this.mode === 'dormant' || this.mode === 'intro') return 'ignored';
    if (now < (this.hitCooldown[kind] ?? 0)) return 'ignored';
    this.hitCooldown[kind] = now + (kind === 'stomp' ? 600 : 90);

    const gem = this.gemPos;
    // The shot is already touching him; it struck the gem if it flew at crown height.
    const onGem = !!at && Math.abs(at.y - gem.y) < 24;
    const result = resolveHit(
      { ...this.defense, vulnerable: this.vulnerable, gemLit: this.gemLit },
      kind,
      onGem,
    );
    this.defense = { ...result.next, vulnerable: false, gemLit: false };

    switch (result.outcome) {
      case 'damage':
        this.applyDamage(result.damage, kind);
        if (result.adaptedNow) this.announceAdapted(result.adaptedNow);
        break;
      case 'wardBroken':
        playSfx(this.scene, 'wardBreak');
        this.gs.burst(this.x, this.y - H / 2, 0xd58bff, 18);
        this.gs.burst(this.x, this.y - H / 2, 0x9fe3ff, 12);
        break;
      case 'interrupt':
        playSfx(this.scene, 'interrupt');
        this.gs.burst(gem.x, gem.y, 0xff3b5c, 14);
        this.interrupt();
        break;
      case 'chill':
        this.chilledUntil = now + 4000;
        this.gs.burst(this.x, this.y - H / 2, 0x9fe3ff, 8);
        break;
      case 'adapted': {
        playSfx(this.scene, 'block', 0.8);
        const def = this.defense.adapted ? weaponDef(this.defense.adapted) : undefined;
        this.feedback(`IMMUNE: switch from the ${def?.name ?? 'same weapon'}!`, '#ff8ba5');
        break;
      }
      default:
        playSfx(this.scene, 'block', 0.6);
        break;
    }
    const fb = FEEDBACK[result.outcome];
    if (fb) this.feedback(fb.text, fb.color);
    this.emitStatus();
    return result.outcome;
  }

  private applyDamage(amount: number, kind: HitKind): void {
    this.hp = Math.max(0, this.hp - amount);
    playSfx(this.scene, 'hit');
    this.floatText(`-${amount}`, '#ffffff', this.y - H * 0.7);
    // Hurt animation: recoil frame, white flash, a shove back.
    this.hurtUntil = this.scene.time.now + 160;
    this.setFrame(KING_FRAME.hurt);
    this.setTintFill(0xffffff);
    const away = this.gs.player && this.gs.player.x < this.x ? 1 : -1;
    const arena = this.gs.ext?.arena;
    this.x = arena ? Phaser.Math.Clamp(this.x + away * 6, arena.left + 60, arena.right - 60) : this.x;
    this.scene.time.delayedCall(160, () => {
      if (this.defeated) return;
      this.clearTint();
      if (this.vulnerable) this.setFrame(KING_FRAME.stunned);
    });
    const tint = kind === 'staff' ? 0x9fe3ff : kind === 'bow' ? 0xffd166 : 0xffe066;
    this.gs.burst(this.x, this.y - H * 0.6, tint, 8);
    if (kind === 'sword' || kind === 'reflect') this.scene.cameras.main.shake(80, 0.005);
    this.emitBar(true);

    if (this.hp <= 0) {
      this.defeat();
    } else {
      const newPhase = this.hp <= this.maxHp / 3 ? 3 : this.hp <= (this.maxHp * 2) / 3 ? 2 : 1;
      if (newPhase > this.phase) this.enrage(newPhase);
    }
  }

  private announceAdapted(id: 'sword' | 'bow' | 'staff'): void {
    const def = weaponDef(id);
    this.say(`Your ${def.name} cannot hurt me any more!`, 1500);
    if (!this.warnedAdapt.has(id)) {
      this.warnedAdapt.add(id);
      bus.emit('toast', {
        text: `The King has adapted to the ${def.name}. Hit him with a different weapon to break it.`,
      });
    }
  }

  private enrage(phase: number): void {
    this.phase = phase;
    this.castToken += 1;
    this.aimLines?.destroy();
    this.aimLines = undefined;
    this.clearMarkers();
    this.stars?.destroy();
    this.stars = undefined;
    this.enter('enraged');
    this.setFrame(KING_FRAME.cast);
    this.setTint(0xff5d5d);
    playSfx(this.scene, 'roar');
    this.scene.cameras.main.shake(400, 0.01);
    this.scene.cameras.main.flash(150, 255, 80, 80);
    this.emitBar(true);
    if (phase === 2) {
      this.say('Enough! My Dark Ward will guard me now!', 1600);
      bus.emit('toast', { text: 'Phase 2: the Dark Ward returns after every opening. Shatter it with the Frost Staff.' });
    } else {
      this.say('Guards! Bury this pest!', 1600);
      bus.emit('toast', { text: 'Final phase: only an Echo Bow arrow into his glowing crown gem will stun him now.' });
      const arena = this.gs.ext?.arena;
      if (arena) {
        for (const x of [arena.left + 70, arena.right - 70]) {
          const guard = new Walker(this.gs, x, this.floorY - 40);
          guard.setTint(0x9b4dca);
          this.gs.burst(x, this.floorY - 30, 0x9b4dca, 10);
        }
      }
    }
  }

  /** Death animation; the arena then plays the victory sequence. Runs once. */
  private defeat(): void {
    if (this.mode === 'defeated') return;
    this.enter('defeated');
    this.castToken += 1;
    this.aimLines?.destroy();
    this.clearMarkers();
    this.stars?.destroy();
    this.stars = undefined;
    this.body.enable = false;
    this.defense.ward = false;
    this.wardImage.setVisible(false);
    this.gemGlow.setVisible(false);
    this.scene.tweens.killTweensOf(this);
    this.setScale(SCALE);
    this.setAlpha(1);
    this.y = this.floorY;
    this.clearTint();
    this.setFrame(KING_FRAME.hurt);
    this.say('No... my crown...!', 2200);
    this.emitBar(false);
    this.emitStatus();
    playSfx(this.scene, 'defeat');

    const baseX = this.x;
    // 1) he staggers, 2) falls to his knees, crown cracked, 3) crumbles to sand.
    this.scene.tweens.add({ targets: this, x: baseX + 4, yoyo: true, repeat: 7, duration: 50 });
    this.scene.time.delayedCall(800, () => {
      this.x = baseX;
      this.setFrame(KING_FRAME.fallen);
      this.setTint(0xb9a7c9);
      this.scene.tweens.add({ targets: this, scaleY: SCALE * 0.82, duration: 260, ease: 'Quad.easeIn' });
      this.gs.burst(this.x, this.floorY - 8, 0xc98a55, 16);
      this.scene.cameras.main.shake(260, 0.01);
    });
    this.scene.time.delayedCall(1700, () => {
      const sand = this.scene.add.particles(this.x, this.y - H * 0.4, TEX.particle, {
        x: { min: -30, max: 30 },
        y: { min: -H * 0.4, max: H * 0.4 },
        speedY: { min: 30, max: 120 },
        speedX: { min: -30, max: 30 },
        lifespan: 900,
        tint: [0xc98a55, 0xe9a25d, 0x6a2c82],
        scale: { start: 0.8, end: 0 },
        frequency: 20,
      });
      sand.setDepth(DEPTH.effects);
      this.scene.tweens.add({
        targets: this,
        alpha: 0,
        scaleY: SCALE * 0.3,
        duration: 1300,
        onComplete: () => sand.stop(),
      });
      this.scene.time.delayedCall(2600, () => sand.destroy());
    });
    this.gs.ext?.onBossDefeated(this);
  }

  /* --------------------------------------------------------------- misc */

  private enter(state: State): void {
    this.mode = state;
    this.stateAt = this.scene.time.now;
  }

  private emitBar(visible: boolean): void {
    bus.emit('boss:changed', { name: BOSS_NAME, hp: this.hp, max: this.maxHp, phase: this.phase, visible });
  }

  private emitStatus(): void {
    bus.emit('boss:status', {
      ward: this.defense.ward && !this.defeated,
      adapted: this.defeated ? null : this.defense.adapted,
      chilled: this.chilled,
    });
  }

  private feedback(text: string, color: string): void {
    const now = this.scene.time.now;
    if (now - this.lastFeedback < 450) return;
    this.lastFeedback = now;
    this.floatText(text, color, this.y - H - 12);
  }

  private floatText(text: string, color: string, y: number): void {
    const label = this.scene.add
      .text(this.x, y, text, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color,
        stroke: '#1a0b22',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 1);
    this.scene.tweens.add({
      targets: label,
      y: y - 34,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private say(text: string, ms: number): void {
    this.bubble?.destroy();
    const bubble = this.scene.add
      .text(this.x, this.y - H - 6, text, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#fff3e0',
        backgroundColor: '#3a1747ee',
        padding: { x: 8, y: 6 },
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.overlay - 1);
    this.bubble = bubble;
    this.scene.time.delayedCall(ms, () => {
      if (this.bubble === bubble) this.bubble = undefined;
      bubble.destroy();
    });
  }

  override destroy(fromScene?: boolean): void {
    this.aimLines?.destroy();
    this.stars?.destroy();
    this.bubble?.destroy();
    this.wardImage?.destroy();
    this.gemGlow?.destroy();
    for (const m of this.markers) m.destroy();
    super.destroy(fromScene);
  }
}
