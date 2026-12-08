import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { RELIC_ICON } from '@/core/relicTextures';
import { currentLoadout, weaponTouch } from '@/systems/WeaponController';
import type { WeaponId } from '@/types';
import { WEAPONS } from '@/weapons/weapons';

interface Slot {
  id: WeaponId;
  frame: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  cooldown: Phaser.GameObjects.Rectangle;
  key: Phaser.GameObjects.Text;
}

/**
 * The three relic weapons, bottom-left of the HUD (Level 1-4 only): the active
 * one is highlighted, with its name and a cooldown sweep. On touch screens it
 * adds ATTACK and SWAP buttons.
 */
export class WeaponBar {
  private slots: Slot[] = [];
  private nameText: Phaser.GameObjects.Text;
  private offs: Array<() => void> = [];
  private buttons: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    const x0 = 24;
    const y = GAME.HEIGHT - 34;
    WEAPONS.forEach((def, i) => {
      const x = x0 + i * 46 + 18;
      const frame = scene.add.rectangle(x, y, 40, 40, 0x0b1220, 0.6).setStrokeStyle(2, 0x3a4a63).setDepth(DEPTH.hud);
      const icon = scene.add.image(x, y, RELIC_ICON[def.id]).setDepth(DEPTH.hud).setAlpha(0.25);
      const cooldown = scene.add
        .rectangle(x - 20, y + 20, 40, 0, 0x000000, 0.55)
        .setOrigin(0, 1)
        .setDepth(DEPTH.hud);
      const key = scene.add
        .text(x + 15, y - 15, def.key, { fontFamily: GAME.MONO, fontSize: '11px', color: '#dbe7ff' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.slots.push({ id: def.id, frame, icon, cooldown, key });
    });
    this.nameText = scene.add
      .text(x0, y - 34, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    scene.add
      .text(x0 + 146, y, 'X attack · 1 2 3 / Q E switch', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.offs.push(
      bus.on('weapon:changed', ({ active, owned }) => this.render(active, owned)),
      bus.on('weapon:fired', ({ id, cooldownMs }) => this.sweep(id, cooldownMs)),
    );

    if (currentLoadout) this.render(currentLoadout.active, currentLoadout.owned);

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.addTouchButtons();
    }
  }

  private render(active: WeaponId, owned: WeaponId[]): void {
    for (const slot of this.slots) {
      const has = owned.includes(slot.id);
      const on = slot.id === active;
      const def = WEAPONS.find((w) => w.id === slot.id);
      slot.icon.setAlpha(has ? 1 : 0.2);
      slot.frame.setStrokeStyle(on ? 3 : 2, on ? (def?.color ?? 0xffffff) : 0x3a4a63);
      slot.frame.setScale(on ? 1.1 : 1);
    }
    const def = WEAPONS.find((w) => w.id === active);
    this.nameText.setText(def?.name ?? '').setColor(def?.css ?? '#ffffff');
  }

  private sweep(id: WeaponId, ms: number): void {
    const slot = this.slots.find((s) => s.id === id);
    if (!slot) return;
    this.scene.tweens.killTweensOf(slot.cooldown);
    slot.cooldown.height = 40;
    this.scene.tweens.add({ targets: slot.cooldown, height: 0, duration: ms });
  }

  private addTouchButtons(): void {
    const make = (x: number, label: string, command: 'attack' | 'next') => {
      const button = this.scene.add
        .circle(x, GAME.HEIGHT - 150, 30, 0xffffff, 0.18)
        .setStrokeStyle(2, 0xffffff, 0.5)
        .setDepth(DEPTH.hud)
        .setInteractive()
        .on('pointerdown', () => weaponTouch.push(command));
      const text = this.scene.add
        .text(x, GAME.HEIGHT - 150, label, { fontFamily: GAME.MONO, fontSize: '12px', color: '#ffffff' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.buttons.push(button, text);
    };
    make(GAME.WIDTH - 190, 'ATK', 'attack');
    make(GAME.WIDTH - 260, 'SWAP', 'next');
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    this.offs = [];
  }
}
