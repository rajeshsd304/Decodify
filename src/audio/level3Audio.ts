import Phaser from 'phaser';
import { TUNING } from '@/config/physics';
import { PLAYER_ANIM } from '@/entities/Player';
import type { GameScene } from '@/scenes/GameScene';
import { input } from '@/systems/InputManager';

/**
 * Audio for Level 1-3 "Frostfall Pass" only: background music, jump, running
 * and death sounds.
 *
 * Nothing else in the game loads or plays audio. This module is attached from
 * LevelExtensions (which only exists for levels with `features`) and does
 * nothing unless the level id is in LEVEL_IDS, so Levels 1-1, 1-2 and any
 * future level stay silent.
 *
 * It only *observes* the player after each frame; movement, jump, physics and
 * death code are untouched.
 *
 * Files: public/audio/level3/ (loaded on first entry, then cached).
 */

const LEVEL_IDS = new Set(['1-3']);

const KEYS = {
  music: 'l3-music',
  jump: 'l3-jump',
  run: 'l3-run',
  death: 'l3-death',
} as const;

const FILES: Record<keyof typeof KEYS, string> = {
  music: 'audio/level3/background_music.mp3',
  jump: 'audio/level3/jumppp11.ogg',
  run: 'audio/level3/Running.mp3',
  death: 'audio/level3/death.mp3',
};

const VOLUME = { music: 0.4, jump: 0.6, run: 0.5, death: 0.75 };

/**
 * The music outlives a single GameScene instance so that a respawn or
 * restart does not cut it off and start it over. `claimed` is true while a
 * Level 3 scene is running.
 */
let music: Phaser.Sound.BaseSound | undefined;
let claimed = false;
/** Files that failed to load: not retried on every respawn this session. */
const failed = new Set<string>();

export function attachLevelAudio(scene: GameScene): void {
  if (!LEVEL_IDS.has(scene.levelDef.id)) return;
  new Level3Audio(scene);
}

class Level3Audio {
  private run?: Phaser.Sound.BaseSound;
  private alive = true;
  private wasDead = false;
  private lastVy = 0;

  constructor(private scene: GameScene) {
    claimed = true;

    this.loadThen(() => {
      if (!this.alive) return;
      this.startMusic();
    });

    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    scene.events.on(Phaser.Scenes.Events.PAUSE, this.stopRun, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  /* -------------------------------------------------------------- loading */

  /** Load whatever is not cached yet. Missing/broken files are skipped. */
  private loadThen(done: () => void): void {
    const cache = this.scene.cache.audio;
    const loader = this.scene.load;
    let queued = 0;
    for (const name of Object.keys(KEYS) as Array<keyof typeof KEYS>) {
      if (cache.exists(KEYS[name]) || failed.has(KEYS[name])) continue;
      loader.audio(KEYS[name], FILES[name]);
      queued += 1;
    }
    if (queued === 0) {
      done();
      return;
    }
    loader.once(Phaser.Loader.Events.COMPLETE, done);
    loader.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      failed.add(file.key);
      console.warn(`[level3 audio] could not load ${file.src}; continuing without it.`);
    });
    loader.start();
  }

  /** Play a one-shot sound if it loaded. Never throws. */
  private playOnce(name: 'jump' | 'death'): void {
    if (!this.scene.cache.audio.exists(KEYS[name])) return;
    try {
      this.scene.sound.play(KEYS[name], { volume: VOLUME[name] });
    } catch {
      // Audio is decoration: a failure must not affect the game.
    }
  }

  /* ---------------------------------------------------------------- music */

  private startMusic(): void {
    // Still playing from before a respawn/restart: keep it, do not stack another.
    if (music?.isPlaying) return;
    if (!this.scene.cache.audio.exists(KEYS.music)) return;
    music?.destroy();
    try {
      music = this.scene.sound.add(KEYS.music, { loop: true, volume: VOLUME.music });
      music.play();
    } catch {
      music = undefined;
    }
  }

  /* --------------------------------------------------- per-frame observing */

  /**
   * Runs after the scene's update, so the player has already applied this
   * frame's jump. It also runs while GameScene is dying/finished (when its
   * own update returns early), which is how death is caught.
   */
  private onPostUpdate(): void {
    const player = this.scene.player;
    if (!player) return;
    const body = player.body;

    // Death: once per Player instance (each life gets a new one).
    if (player.dead) {
      if (!this.wasDead) {
        this.wasDead = true;
        this.stopRun();
        this.playOnce('death');
      }
      return;
    }

    // Jump: on the frame of a real jump the controller sets velocity.y to
    // exactly -jumpVelocity, or -jumpVelocity * jumpCut when the key was only
    // tapped (the early-release cut lands in the same frame). Gravity changes
    // it on every later frame, and bounces/springs/knockback use other values,
    // so this fires once per jump.
    const vy = body.velocity.y;
    const jumpVy = -TUNING.jumpVelocity;
    const isJumpFrame = vy === jumpVy || vy === jumpVy * TUNING.jumpCut;
    if (isJumpFrame && this.lastVy !== vy) {
      this.stopRun();
      this.playOnce('jump');
    }
    this.lastVy = vy;

    // Running: grounded, run animation showing, and a direction held.
    const running =
      body.enable &&
      body.blocked.down &&
      player.anims.currentAnim?.key === PLAYER_ANIM.run &&
      (input.left || input.right);

    if (running) this.startRun();
    else this.stopRun();
  }

  private startRun(): void {
    if (this.run?.isPlaying) return;
    if (!this.scene.cache.audio.exists(KEYS.run)) return;
    try {
      this.run ??= this.scene.sound.add(KEYS.run, { loop: true, volume: VOLUME.run });
      this.run.play();
    } catch {
      this.run = undefined;
    }
  }

  private stopRun(): void {
    if (this.run?.isPlaying) this.run.stop();
  }

  /* -------------------------------------------------------------- cleanup */

  private shutdown(): void {
    this.alive = false;
    const events = this.scene.events;
    events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    events.off(Phaser.Scenes.Events.PAUSE, this.stopRun, this);
    this.scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR);

    this.run?.destroy();
    this.run = undefined;

    // A respawn or restart starts Level 3 again in the same game step, which
    // re-claims the music. If nothing claims it by the end of this step, the
    // player has left Level 3: stop the music.
    claimed = false;
    this.scene.game.events.once(Phaser.Core.Events.POST_STEP, () => {
      if (claimed) return;
      music?.stop();
      music?.destroy();
      music = undefined;
    });
  }
}
