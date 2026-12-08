import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { WeaponId } from '@/types';
import { weaponDef } from '@/weapons/weapons';

const W = 380;
const Y = 74;

/**
 * Boss health bar under the HUD's top bar. Created by HudScene only for
 * levels with `features.boss`; hidden until the boss wakes.
 */
export class BossBar {
  private container: Phaser.GameObjects.Container;
  private fill: Phaser.GameObjects.Rectangle;
  private ghost: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private pips: Phaser.GameObjects.Rectangle[] = [];
  private status: Phaser.GameObjects.Text;
  private off: () => void;
  private offStatus: () => void;

  constructor(private scene: Phaser.Scene) {
    const x0 = -W / 2;
    const bg = scene.add.rectangle(0, 0, W + 12, 40, 0x1a0b22, 0.75).setStrokeStyle(1, 0xf2c14e, 0.6);
    this.label = scene.add
      .text(0, -10, '', { fontFamily: GAME.FONT, fontSize: '13px', fontStyle: 'bold', color: '#f2c14e' })
      .setOrigin(0.5);
    const track = scene.add.rectangle(x0, 8, W, 10, 0x3a1747).setOrigin(0, 0.5);
    this.ghost = scene.add.rectangle(x0, 8, W, 10, 0xffffff, 0.8).setOrigin(0, 0.5);
    this.fill = scene.add.rectangle(x0, 8, W, 10, 0xc0392b).setOrigin(0, 0.5);
    // Phase dividers at 2/3 and 1/3.
    for (const f of [1 / 3, 2 / 3]) {
      this.pips.push(scene.add.rectangle(x0 + W * f, 8, 2, 14, 0xf2c14e));
    }
    this.status = scene.add
      .text(0, 30, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1a0b22',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.container = scene.add
      .container(GAME.WIDTH / 2, Y, [bg, this.label, track, this.ghost, this.fill, ...this.pips, this.status])
      .setDepth(DEPTH.hud)
      .setVisible(false);

    this.off = bus.on('boss:changed', (e) => this.render(e.name, e.hp, e.max, e.phase, e.visible));
    this.offStatus = bus.on('boss:status', (e) => this.renderStatus(e.ward, e.adapted, e.chilled));
  }

  /** Defences: which weapon to reach for. */
  private renderStatus(ward: boolean, adapted: WeaponId | null, chilled: boolean): void {
    const parts: string[] = [];
    if (ward) parts.push('DARK WARD: Frost Staff (3)');
    if (adapted) parts.push(`IMMUNE TO ${weaponDef(adapted).name.toUpperCase()}`);
    if (chilled) parts.push('CHILLED');
    this.status.setText(parts.join('   ·   '));
    this.status.setColor(ward ? '#d58bff' : adapted ? '#ff8ba5' : '#9fe3ff');
  }

  private render(name: string, hp: number, max: number, phase: number, visible: boolean): void {
    if (!visible) {
      this.scene.tweens.add({ targets: this.container, alpha: 0, duration: 600 });
      return;
    }
    if (!this.container.visible) {
      this.container.setVisible(true).setAlpha(0);
      this.scene.tweens.add({ targets: this.container, alpha: 1, duration: 400 });
    }
    const width = (W * Math.max(0, hp)) / max;
    this.label.setText(`${name.toUpperCase()}   ${'◆'.repeat(phase)}`);
    this.fill.width = width;
    this.fill.fillColor = phase === 3 ? 0xff3b5c : phase === 2 ? 0xe67e22 : 0xc0392b;
    this.scene.tweens.killTweensOf(this.ghost);
    this.scene.tweens.add({ targets: this.ghost, width, delay: 200, duration: 300 });
  }

  destroy(): void {
    this.off();
    this.offStatus();
  }
}
