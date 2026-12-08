import Phaser from 'phaser';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Background music for Level 1-4 (the Evil King's arena).
 *
 * Music only: no other sounds. Attached from LevelExtensions and a no-op for
 * any level id not listed in TRACKS, so Levels 1-1, 1-2 and 1-3 are
 * unaffected (1-3 has its own module, level3Audio.ts).
 *
 *  - starts when the level starts, loops;
 *  - keeps playing across a respawn/restart of the same level (one instance);
 *  - stops when the player leaves the level (victory, game over, quit).
 */

const TRACKS: Record<string, { key: string; file: string; volume: number }> = {
  '1-4': { key: 'l4-music', file: 'audio/level4/level4_bgm.mp3', volume: 0.45 },
};

let music: Phaser.Sound.BaseSound | undefined;
let musicKey = '';
let claimed = false;
const failed = new Set<string>();

export function attachLevelMusic(scene: GameScene): void {
  const track = TRACKS[scene.levelDef.id];
  if (!track) return;

  claimed = true;
  let alive = true;

  const start = () => {
    if (!alive) return;
    if (music?.isPlaying && musicKey === track.key) return; // already playing: no second copy
    if (!scene.cache.audio.exists(track.key)) return;
    music?.destroy();
    try {
      music = scene.sound.add(track.key, { loop: true, volume: track.volume });
      musicKey = track.key;
      music.play();
    } catch {
      music = undefined;
    }
  };

  if (scene.cache.audio.exists(track.key) || failed.has(track.key)) {
    start();
  } else {
    scene.load.audio(track.key, track.file);
    scene.load.once(Phaser.Loader.Events.COMPLETE, start);
    scene.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      failed.add(file.key);
      console.warn(`[level music] could not load ${file.src}; continuing without it.`);
    });
    scene.load.start();
  }

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    alive = false;
    // A respawn/restart re-claims the music within the same game step. If
    // nothing does, the player left the level: stop it.
    claimed = false;
    scene.game.events.once(Phaser.Core.Events.POST_STEP, () => {
      if (claimed) return;
      music?.stop();
      music?.destroy();
      music = undefined;
      musicKey = '';
    });
  });
}
