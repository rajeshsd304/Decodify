import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';

const W = 220;

/** "MAGIC CARPET" timer under the top bar while the hero rides (Level 1-4). */
export class RideMeter {
  private container: Phaser.GameObjects.Container;
  private fill: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private off: () => void;

  constructor(scene: Phaser.Scene) {
    const bg = scene.add.rectangle(0, 0, W + 16, 34, 0x2a0f3a, 0.75).setStrokeStyle(1, 0xffe066, 0.7);
    this.label = scene.add
      .text(0, -7, '', { fontFamily: GAME.FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffe066' })
      .setOrigin(0.5);
    const track = scene.add.rectangle(-W / 2, 9, W, 6, 0x4a2a5a).setOrigin(0, 0.5);
    this.fill = scene.add.rectangle(-W / 2, 9, W, 6, 0xd58bff).setOrigin(0, 0.5);
    this.container = scene.add
      .container(GAME.WIDTH / 2, 76, [bg, this.label, track, this.fill])
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.off = bus.on('carpet:changed', ({ remainingMs, durationMs }) => {
      if (remainingMs <= 0) {
        this.container.setVisible(false);
        return;
      }
      this.container.setVisible(true);
      this.label.setText(`✦ MAGIC CARPET  ${(remainingMs / 1000).toFixed(1)}s ✦`);
      this.fill.width = (W * remainingMs) / Math.max(1, durationMs);
      this.fill.fillColor = remainingMs < 2000 ? 0xff8ba5 : 0xd58bff;
    });
  }

  destroy(): void {
    this.off();
  }
}
