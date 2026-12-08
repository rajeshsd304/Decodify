import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { FROST } from '@/core/frostTextures';
import { health } from '@/systems/Health';

const X = 16;
const Y = 62;
const BAR_W = 150;
const BAR_H = 12;

/**
 * Health bar + percentage + shield timer, shown under the HUD's top bar.
 *
 * Created by HudScene only for levels with `features.health`, so the HUD of
 * Levels 1-1 and 1-2 is untouched.
 */
export class HealthWidget {
  private fill: Phaser.GameObjects.Rectangle;
  private ghost: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private heart: Phaser.GameObjects.Text;
  private shieldIcon: Phaser.GameObjects.Image;
  private shieldBar: Phaser.GameObjects.Rectangle;
  private shieldText: Phaser.GameObjects.Text;
  private offs: Array<() => void> = [];
  private pulse?: Phaser.Tweens.Tween;

  constructor(private scene: Phaser.Scene) {
    const d = DEPTH.hud;
    scene.add
      .rectangle(X - 6, Y - 6, 250, 28, 0x0b1220, 0.55)
      .setOrigin(0)
      .setDepth(d - 1);

    this.heart = scene.add
      .text(X + 8, Y + 8, '♥', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ff8ba5' })
      .setOrigin(0.5)
      .setDepth(d);

    scene.add
      .rectangle(X + 22, Y + 2, BAR_W, BAR_H, 0x1b2638)
      .setOrigin(0)
      .setStrokeStyle(1, 0xffffff, 0.35)
      .setDepth(d);
    this.ghost = scene.add.rectangle(X + 22, Y + 2, BAR_W, BAR_H, 0xffffff, 0.8).setOrigin(0).setDepth(d);
    this.fill = scene.add.rectangle(X + 22, Y + 2, BAR_W, BAR_H, 0x7ef2d0).setOrigin(0).setDepth(d);

    this.label = scene.add
      .text(X + 22 + BAR_W + 10, Y + 8, '', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setDepth(d);

    // Shield row (hidden until a bubble is collected)
    this.shieldIcon = scene.add.image(X + 8, Y + 34, FROST.bubbleItem).setScale(0.8).setDepth(d).setVisible(false);
    this.shieldBar = scene.add
      .rectangle(X + 22, Y + 30, BAR_W, 7, 0x9fe3ff)
      .setOrigin(0)
      .setDepth(d)
      .setVisible(false);
    this.shieldText = scene.add
      .text(X + 22 + BAR_W + 10, Y + 34, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#9fe3ff' })
      .setOrigin(0, 0.5)
      .setDepth(d)
      .setVisible(false);

    this.render(health.percent, false);

    this.offs.push(
      bus.on('health:changed', ({ health: value, delta }) => this.render(value, delta < 0)),
      bus.on('shield:changed', ({ remainingMs, durationMs }) => this.renderShield(remainingMs, durationMs)),
    );
  }

  private colorFor(pct: number): number {
    if (pct > 60) return 0x7ef2d0;
    if (pct > 30) return 0xffd166;
    return 0xff6b6b;
  }

  private render(pct: number, hurt: boolean): void {
    const width = (BAR_W * Phaser.Math.Clamp(pct, 0, 100)) / 100;
    this.fill.width = width;
    this.fill.fillColor = this.colorFor(pct);
    this.label.setText(`${pct}%`);

    // The white "ghost" lingers then drains, so you can see how much you lost.
    this.scene.tweens.killTweensOf(this.ghost);
    if (hurt) {
      this.scene.tweens.add({ targets: this.ghost, width, delay: 250, duration: 350, ease: 'Cubic.easeIn' });
      this.scene.tweens.add({ targets: this.heart, scale: 1.5, yoyo: true, duration: 90 });
    } else {
      this.ghost.width = width;
    }

    // Low-health pulse
    if (pct <= 30 && pct > 0 && !this.pulse) {
      this.pulse = this.scene.tweens.add({ targets: this.heart, alpha: 0.35, yoyo: true, repeat: -1, duration: 260 });
    } else if (pct > 30 && this.pulse) {
      this.pulse.stop();
      this.pulse = undefined;
      this.heart.setAlpha(1);
    }
  }

  private renderShield(remainingMs: number, durationMs: number): void {
    const on = remainingMs > 0 && durationMs > 0;
    this.shieldIcon.setVisible(on);
    this.shieldBar.setVisible(on);
    this.shieldText.setVisible(on);
    if (!on) return;
    this.shieldBar.width = (BAR_W * remainingMs) / durationMs;
    this.shieldText.setText(`${(remainingMs / 1000).toFixed(1)}s`);
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    this.offs = [];
    this.pulse?.stop();
  }
}
