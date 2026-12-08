import Phaser from 'phaser';
import { attachLevelAudio } from '@/audio/level3Audio';
import { attachLevelMusic } from '@/audio/levelMusic';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { FROST } from '@/core/frostTextures';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { EvilKing } from '@/entities/boss/EvilKing';
import type { Dragon } from '@/entities/companion/Dragon';
import type { Checkpoint } from '@/entities/frost/Checkpoint';
import type { Pickup } from '@/entities/frost/Pickups';
import type { GameScene } from '@/scenes/GameScene';
import { BossArena } from '@/systems/BossArena';
import { gameState } from '@/systems/GameState';
import { health } from '@/systems/Health';
import { SlopeSystem } from '@/systems/SlopeSystem';
import { WeaponController } from '@/systems/WeaponController';
import type { DamageSource, LevelDef, LevelFeatures } from '@/types';

const DEFAULT_DAMAGE: Record<DamageSource, number> = {
  enemy: 20,
  bird: 20,
  spike: 25,
  cactus: 20,
  bomb: 35,
  boss: 25,
};

/** Progress that survives losing a life within one attempt at a level. */
interface AttemptState {
  levelId: string;
  /** Run totals when the attempt started (restored if no checkpoint was lit). */
  entry: { coins: number; score: number };
  checkpoint?: {
    id: string;
    x: number;
    y: number;
    coins: number;
    score: number;
    levelCoins: number;
    coinKeys: string[];
  };
}

let attempt: AttemptState | null = null;

/**
 * A self-contained set piece (Level 1-4's collapsing bridge, magic carpet).
 * It registers itself while the level is built; the extension forwards the
 * hooks below to it.
 */
export interface LevelPart {
  setupCollisions?(): void;
  update?(time: number, delta: number): void;
  /** True while the part shields the hero from ground enemies and hazards. */
  readonly protects?: boolean;
  destroy?(): void;
}

const coinKey = (coin: Coin) => `${Math.round(coin.x)}|${Math.floor(coin.y / 32)}`;

/**
 * Rules for levels that opt in with `features` (Levels 1-3 and 1-4).
 *
 * GameScene creates this only when the level has `features`. For Levels 1-1
 * and 1-2 `scene.ext` is undefined, every `this.ext?.…` hook is a no-op, and
 * the original rules run unchanged.
 *
 * Hooks, in the order GameScene calls them:
 *   constructor     before the level is built: makes the extra groups
 *   spawnPoint      where the hero appears (checkpoint respawn)
 *   afterBuild      after the hero exists: health, checkpoint restore, slopes
 *   setupCollisions extra overlaps/colliders
 *   preUpdate       after physics, before the hero's update (slopes)
 *   update          after the hero's update (shield)
 *   onEnemyContact  hero touched an enemy without stomping it
 *   onHazard        hero overlapped a hazard
 *   onCoinCollected
 */
export class LevelExtensions {
  readonly features: LevelFeatures;
  readonly groups: {
    pickups: Phaser.Physics.Arcade.Group;
    bombs: Phaser.Physics.Arcade.Group;
    checkpoints: Phaser.Physics.Arcade.StaticGroup;
    /** Boss attacks (Level 1-4). */
    bossHazards: Phaser.Physics.Arcade.Group;
    /** Dragon companion fire (Level 1-4). */
    fireballs: Phaser.Physics.Arcade.Group;
    /** The hero's arrows, frost bolts and reflected orbs (Level 1-4). */
    playerShots: Phaser.Physics.Arcade.Group;
  };

  /** Relic weapons; only for `features.weapons`. */
  weapons?: WeaponController;
  private parts: LevelPart[] = [];

  /** Set by the boss / companion entities when they spawn. */
  boss?: EvilKing;
  companion?: Dragon;
  /** Boss-level rules; only for `features.boss`. */
  private arenaRules?: BossArena;

  private slopes?: SlopeSystem;
  private bubble?: Phaser.GameObjects.Image;
  private lastShieldEmit = 0;
  private collectedThisLife: string[] = [];

  static for(scene: GameScene, def: LevelDef, respawn: boolean): LevelExtensions | undefined {
    if (!def.features) return undefined;
    return new LevelExtensions(scene, def, respawn);
  }

  private constructor(
    private scene: GameScene,
    private def: LevelDef,
    respawn: boolean,
  ) {
    this.features = def.features ?? {};
    this.groups = {
      pickups: scene.physics.add.group({ allowGravity: false }),
      bombs: scene.physics.add.group(),
      checkpoints: scene.physics.add.staticGroup(),
      bossHazards: scene.physics.add.group({ allowGravity: false }),
      fireballs: scene.physics.add.group({ allowGravity: false }),
      playerShots: scene.physics.add.group({ allowGravity: false }),
    };

    // Respawn after losing a life: keep the checkpoint.
    // Restart (R / pause menu): back to the start, and coins/score go back to
    //   what they were on entering the level, so restarting cannot farm coins.
    //   (A restart never lowers the run totals; level select and Retry reset
    //   them to 0, which is how we tell those apart.)
    // Anything else is a fresh attempt.
    const same = attempt?.levelId === def.id ? attempt : null;
    if (same && respawn) return;
    const restarting =
      same && gameState.coins >= same.entry.coins && gameState.score >= same.entry.score;
    attempt = {
      levelId: def.id,
      entry: restarting ? same.entry : { coins: gameState.coins, score: gameState.score },
    };
  }

  get healthEnabled(): boolean {
    return this.features.health === true;
  }

  /** Respawn point in pixels, or undefined to use `playerStart`. */
  spawnPoint(): { x: number; y: number } | undefined {
    const cp = attempt?.checkpoint;
    return cp ? { x: cp.x, y: cp.y } : undefined;
  }

  afterBuild(): void {
    const bossArena = this.features.boss;
    if (bossArena) {
      this.arenaRules = new BossArena(this.scene, this, bossArena.arenaX, bossArena.arenaWidth ?? 30);
    }
    if (this.features.weapons) this.weapons = new WeaponController(this.scene, this);
    health.enable(this.healthEnabled);
    this.restoreAttempt();

    if (this.scene.level.hasSlopes) {
      this.slopes = new SlopeSystem(this.scene.level, this.features.ice?.slideAccel ?? 900);
    }

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    // Level 1-3 audio (no-op for any other level id).
    attachLevelAudio(this.scene);
    // Level 1-4 music (no-op for any other level id).
    attachLevelMusic(this.scene);
  }

  /* ----------------------------------------------------------- boss level */

  /** Arena bounds in pixels (boss levels only). */
  get arena(): { left: number; right: number; floorY: number } | undefined {
    return this.arenaRules;
  }

  /** Where a completed run goes: the ending for the boss level, else the result screen. */
  get victoryScene(): string | undefined {
    return this.features.boss ? SCENES.ENDING : undefined;
  }

  registerBoss(boss: EvilKing): void {
    this.boss = boss;
  }

  registerCompanion(dragon: Dragon): void {
    this.companion = dragon;
  }

  registerPart(part: LevelPart): void {
    this.parts.push(part);
  }

  /** The hero is shielded from ground enemies and hazards (magic carpet). */
  get protected(): boolean {
    return this.parts.some((part) => part.protects === true);
  }

  onBossDefeated(boss: EvilKing): void {
    this.arenaRules?.onBossDefeated(boss);
  }

  setupCollisions(): void {
    const scene = this.scene;
    const { solids, oneways } = scene.level;
    scene.physics.add.collider(this.groups.bombs, solids);
    scene.physics.add.collider(this.groups.bombs, oneways);
    scene.physics.add.collider(this.groups.bombs, scene.groups.platforms);

    scene.physics.add.overlap(scene.player, this.groups.pickups, (_p, object) => {
      const pickup = object as Pickup;
      if (pickup.collected) return;
      if (pickup.apply(this)) pickup.collect();
    });

    scene.physics.add.overlap(scene.player, this.groups.checkpoints, (_p, object) => {
      this.lightCheckpoint(object as Checkpoint);
    });

    if (this.arenaRules) {
      this.arenaRules.setupCollisions();
      if (this.boss) this.arenaRules.bindBoss(this.boss);
    }
    if (this.weapons) {
      this.weapons.setupCollisions();
      if (this.boss) this.weapons.bindBoss(this.boss);
    }
    for (const part of this.parts) part.setupCollisions?.();
  }

  preUpdate(_time: number, delta: number): void {
    if (this.slopes) this.slopes.preUpdate(this.scene.player, delta);
  }

  update(time: number, delta = 16): void {
    this.updateShield(time);
    this.arenaRules?.update();
    this.weapons?.update();
    for (const part of this.parts) part.update?.(time, delta);
  }

  /* -------------------------------------------------------------- damage */

  /** Returns true when the contact was handled here (health levels). */
  onEnemyContact(enemy: Enemy): boolean {
    // On the magic carpet ground enemies cannot reach the hero (birds can).
    if (this.protected && (enemy as { damageSource?: DamageSource }).damageSource !== 'bird') return true;
    if (!this.healthEnabled) return false;
    const scene = this.scene;
    if (health.isShielded(scene.time.now)) {
      enemy.kill();
      gameState.addScore(enemy.points);
      scene.burst(enemy.x, enemy.y, 0x9fe3ff, 10);
      return true;
    }
    const source = (enemy as { damageSource?: DamageSource }).damageSource ?? 'enemy';
    this.hurtPlayer(source, enemy.x);
    return true;
  }

  /** Returns true when the hazard was handled here (health levels). */
  onHazard(object: Phaser.GameObjects.GameObject): boolean {
    if (this.protected) return true;
    if (!this.healthEnabled) return false;
    const player = this.scene.player;
    if (health.isShielded(this.scene.time.now)) {
      // The bubble bounces off thorns.
      if (player.body.velocity.y >= 0) player.bounce(330);
      return true;
    }
    const source = (object as { damageSource?: DamageSource }).damageSource ?? 'spike';
    const x = (object as unknown as { x: number }).x;
    // Spikes push you up and away so you are not stuck on them.
    if (this.hurtPlayer(source, x)) player.body.setVelocityY(-420);
    return true;
  }

  /**
   * Damage the hero from `source`. Without health it spends a life the old
   * way. Returns true if damage was dealt.
   */
  hurtPlayer(source: DamageSource, fromX: number): boolean {
    const scene = this.scene;
    const player = scene.player;
    if (!this.healthEnabled) {
      // Levels without health % (the boss level): a hit costs a life, exactly
      // like an enemy hit in Levels 1-1/1-2. Nothing hurts after victory.
      if (this.arenaRules?.victory) return false;
      if (!player.hurt(fromX, scene.time.now)) return false;
      scene.burst(player.x, player.y, 0xff6b6b, 5);
      if (!gameState.loseLife()) scene.gameOver();
      return true;
    }
    if (health.isShielded(scene.time.now)) return false;
    if (!player.hurt(fromX, scene.time.now)) return false;

    const amount = this.features.damage?.[source] ?? DEFAULT_DAMAGE[source];
    const result = health.damage(amount, scene.time.now);
    scene.burst(player.x, player.y, 0xff6b6b, 6);
    scene.cameras.main.shake(90, 0.004);
    if (result === 'dead') scene.killPlayer();
    return true;
  }

  /* ------------------------------------------------------------- pickups */

  healPlayer(amount: number, x: number, y: number): boolean {
    if (!this.healthEnabled) {
      gameState.addScore(50);
      return true;
    }
    const healed = health.heal(amount);
    if (healed > 0) {
      this.floatText(x, y, `+${Math.round(healed)}%`, '#7ef2d0');
    } else {
      gameState.addScore(50);
      this.floatText(x, y, '+50', '#ffe9a8');
    }
    this.scene.burst(x, y, 0xff8ba5, 8);
    return true;
  }

  grantShield(durationMs: number): void {
    const scene = this.scene;
    health.grantShield(scene.time.now, durationMs);
    if (!this.bubble) {
      this.bubble = scene.add.image(scene.player.x, scene.player.y, FROST.bubble).setDepth(DEPTH.player + 1);
    }
    this.bubble.setVisible(true).setAlpha(0.9).setScale(0.3);
    scene.tweens.add({ targets: this.bubble, scale: 1, duration: 200, ease: 'Back.easeOut' });
    bus.emit('toast', { text: `Shield bubble! ${Math.round(durationMs / 1000)} seconds of safety.` });
  }

  private updateShield(time: number): void {
    if (!this.bubble?.visible) return;
    const player = this.scene.player;
    const left = health.shieldRemaining(time);
    if (left <= 0 || player.dead) {
      this.scene.burst(this.bubble.x, this.bubble.y, 0xdff6ff, 12);
      this.bubble.setVisible(false);
      health.endShield();
      return;
    }
    this.bubble.setPosition(player.x, player.y - 2);
    this.bubble.rotation += 0.01;
    // Blink in the last two seconds so the end is never a surprise.
    this.bubble.setAlpha(left < 2000 ? (Math.floor(time / 120) % 2 === 0 ? 0.25 : 0.9) : 0.9);

    if (time - this.lastShieldEmit > 100) {
      this.lastShieldEmit = time;
      bus.emit('shield:changed', { remainingMs: left, durationMs: health.shieldTotal });
    }
  }

  /* ---------------------------------------------------------- checkpoints */

  onCoinCollected(coin: Coin): void {
    this.collectedThisLife.push(coinKey(coin));
  }

  private lightCheckpoint(cp: Checkpoint): void {
    if (!attempt || !cp.light()) return;
    const prior = attempt.checkpoint?.coinKeys ?? [];
    attempt.checkpoint = {
      id: cp.id,
      x: cp.x,
      y: cp.y - 24,
      coins: gameState.coins,
      score: gameState.score,
      levelCoins: gameState.levelCoins,
      coinKeys: [...prior, ...this.collectedThisLife],
    };
    this.collectedThisLife = [];
    this.scene.burst(cp.x, cp.y - 56, 0x7ef2d0, 14);
    bus.emit('toast', { text: 'Checkpoint lit. You will return here if you fall.' });
  }

  /**
   * Put the run back the way it was at the last checkpoint (or at the start
   * of the attempt): coins/score earned since then are lost, and coins
   * collected before the checkpoint do not come back to be farmed.
   */
  private restoreAttempt(): void {
    if (!attempt) return;
    const cp = attempt.checkpoint;
    const snapshot = cp ?? { ...attempt.entry, levelCoins: 0, coinKeys: [] as string[] };

    if (gameState.coins !== snapshot.coins || gameState.score !== snapshot.score) {
      gameState.coins = snapshot.coins;
      gameState.score = snapshot.score;
      bus.emit('coins:changed', { coins: gameState.coins });
      bus.emit('score:changed', { score: gameState.score });
    }
    gameState.levelCoins = snapshot.levelCoins;

    if (!cp) return;
    const taken = new Set(cp.coinKeys);
    for (const child of [...this.scene.groups.coins.getChildren()]) {
      if (taken.has(coinKey(child as Coin))) child.destroy();
    }
    for (const child of this.groups.checkpoints.getChildren()) {
      const beacon = child as Checkpoint;
      if (beacon.id === cp.id) beacon.light(false);
    }
  }

  /* ---------------------------------------------------------------- misc */

  private floatText(x: number, y: number, text: string, color: string): void {
    const label = this.scene.add
      .text(x, y - 10, text, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: label,
      y: y - 44,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private destroy(): void {
    this.arenaRules?.destroy();
    for (const part of this.parts) part.destroy?.();
    this.parts = [];
    this.bubble?.destroy();
    this.bubble = undefined;
    health.enable(false);
  }
}
