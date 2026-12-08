import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { createThemedBackground } from '@/core/backgrounds';
import { DESERT } from '@/core/desertTextures';
import { PLAYER_SPEC } from '@/content/player';
import { gameState } from '@/systems/GameState';
import type { RunResult } from '@/types';

const STORY = [
  "The Evil King's crown lies cracked in the sand.",
  'Ember spreads her wings over the dunes, and the long night finally lifts.',
  'From the frozen pass to the burning sands, you carried the light home.',
  'The kingdom is free.',
];

/**
 * The end of the story, shown after the Evil King falls (Level 1-4 only).
 * Lines appear one at a time; ENTER skips ahead, then returns to the title.
 */
export class EndingScene extends Phaser.Scene {
  private lineIndex = 0;
  private lines: Phaser.GameObjects.Text[] = [];
  private finished = false;
  private result!: RunResult;

  constructor() {
    super(SCENES.ENDING);
  }

  create(data: RunResult): void {
    this.result = data;
    this.lineIndex = 0;
    this.lines = [];
    this.finished = false;

    createThemedBackground(this, 'desert');
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x1a0b12, 0.55)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 5);

    // The hero and Ember on the dunes.
    const hero = this.add.sprite(GAME.WIDTH / 2 + 230, 440, PLAYER_SPEC.texture, 0).setScale(2).setDepth(DEPTH.hud);
    hero.play('player-idle');
    const ember = this.add.sprite(GAME.WIDTH / 2 + 300, 380, DESERT.dragon, 0).setScale(2).setDepth(DEPTH.hud);
    ember.play('desert-dragon-flap').setFlipX(true);
    // (hero and Ember stand to the right of the final stats)
    this.tweens.add({ targets: ember, y: 366, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });

    this.add
      .text(GAME.WIDTH / 2, 70, 'VICTORY', {
        fontFamily: GAME.FONT,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#ffe9a8',
        stroke: '#3a1747',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setShadow(0, 6, '#00000066', 12);

    STORY.forEach((text, i) => {
      const line = this.add
        .text(GAME.WIDTH / 2, 140 + i * 36, text, {
          fontFamily: GAME.FONT,
          fontSize: '19px',
          color: '#fff3e0',
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud)
        .setAlpha(0);
      line.setShadow(0, 2, '#000000aa', 4);
      this.lines.push(line);
    });

    this.time.addEvent({ delay: 1500, repeat: STORY.length - 1, callback: () => this.revealNext() });
    this.time.delayedCall(400, () => this.revealNext());

    this.input.keyboard?.on('keydown-ENTER', () => this.advance());
    this.input.keyboard?.on('keydown-SPACE', () => this.advance());
    this.input.keyboard?.on('keydown-ESC', () => this.advance());
    this.input.on('pointerdown', () => this.advance());
  }

  private revealNext(): void {
    const line = this.lines[this.lineIndex];
    if (!line) {
      this.showCredits();
      return;
    }
    this.lineIndex += 1;
    this.tweens.add({ targets: line, alpha: 1, y: line.y - 6, duration: 700 });
    if (this.lineIndex >= this.lines.length) this.time.delayedCall(1200, () => this.showCredits());
  }

  private advance(): void {
    if (this.finished) {
      gameState.reset();
      this.scene.start(SCENES.TITLE);
      return;
    }
    // Skip straight to the end.
    this.lines.forEach((line) => line.setAlpha(1));
    this.lineIndex = this.lines.length;
    this.showCredits();
  }

  private showCredits(): void {
    if (this.finished) return;
    this.finished = true;
    const r = this.result;
    this.add
      .text(
        GAME.WIDTH / 2,
        300,
        [`Final score   ${r.score}`, `Coins         ${r.coins}`, `Lives left    ${r.lives}`].join('\n'),
        { fontFamily: GAME.MONO, fontSize: '15px', color: '#ffe9a8', align: 'left', lineSpacing: 6 },
      )
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);
    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 34, 'THE END   ·   Decodify   ·   press ENTER to return to the title', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#fff3e0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);
  }
}
