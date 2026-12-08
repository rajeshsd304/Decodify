import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { RELIC_ICON } from '@/core/relicTextures';
import type { WeaponDef } from '@/weapons/weapons';
import { WEAPONS } from '@/weapons/weapons';
import { ownedWeapons } from '@/weapons/arsenal';

/**
 * "NEW WEAPON" card on the results screen after finishing Level 1-1, 1-2 or
 * 1-3 for the first time. It sits beside the stats and never takes input, so
 * the results screen's buttons and keys work exactly as before.
 */
export function showWeaponReward(scene: Phaser.Scene, def: WeaponDef): void {
  const x = GAME.WIDTH - 158;
  const y = 262;
  const owned = ownedWeapons();

  const card = scene.add.container(x, y).setDepth(DEPTH.overlay + 1).setScale(0.2).setAlpha(0);
  const bg = scene.add.rectangle(0, 0, 268, 196, 0x0b1220, 0.92).setStrokeStyle(2, def.color);
  const title = scene.add
    .text(0, -78, 'NEW WEAPON!', { fontFamily: GAME.FONT, fontSize: '20px', fontStyle: 'bold', color: def.css })
    .setOrigin(0.5);
  const glow = scene.add.circle(0, -30, 30, def.color, 0.18);
  const icon = scene.add.image(0, -30, RELIC_ICON[def.id]).setScale(2);
  const name = scene.add
    .text(0, 10, def.name, { fontFamily: GAME.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffffff' })
    .setOrigin(0.5);
  const blurb = scene.add
    .text(0, 40, `${def.blurb}\nWield it against the Evil King in Level 1-4.`, {
      fontFamily: GAME.FONT,
      fontSize: '12px',
      color: '#c9d6e8',
      align: 'center',
      wordWrap: { width: 240 },
    })
    .setOrigin(0.5);
  const tally = scene.add
    .text(0, 80, `Relics ${owned.length} / ${WEAPONS.length}`, { fontFamily: GAME.MONO, fontSize: '12px', color: def.css })
    .setOrigin(0.5);
  card.add([bg, glow, title, icon, name, blurb, tally]);

  scene.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 450, ease: 'Back.easeOut', delay: 250 });
  scene.tweens.add({ targets: icon, angle: 360, duration: 900, delay: 300, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: glow, scale: 1.35, alpha: 0.05, yoyo: true, repeat: -1, duration: 700 });
  for (let i = 0; i < 10; i++) {
    const spark = scene.add.circle(x, y - 30, 3, def.color).setDepth(DEPTH.overlay + 2);
    const a = (i / 10) * Math.PI * 2;
    scene.tweens.add({
      targets: spark,
      x: x + Math.cos(a) * 90,
      y: y - 30 + Math.sin(a) * 70,
      alpha: 0,
      duration: 800,
      delay: 350,
      onComplete: () => spark.destroy(),
    });
  }
}

/** Small "Relics" row (Level Select): owned weapons in colour, the rest as shadows. */
export function addArsenalRow(scene: Phaser.Scene, y: number): void {
  const owned = ownedWeapons();
  const label = scene.add
    .text(GAME.WIDTH / 2 - 120, y, 'RELICS', { fontFamily: GAME.MONO, fontSize: '13px', color: '#ffe9a8' })
    .setOrigin(1, 0.5);
  label.setShadow(0, 1, '#00000099', 2);
  WEAPONS.forEach((def, i) => {
    const x = GAME.WIDTH / 2 - 92 + i * 92;
    const has = owned.includes(def.id);
    scene.add.rectangle(x, y, 30, 30, 0x0b1220, 0.55).setStrokeStyle(1, has ? def.color : 0x56657d);
    const icon = scene.add.image(x, y, RELIC_ICON[def.id]);
    if (!has) icon.setTintFill(0x1b2430).setAlpha(0.7);
    scene.add
      .text(x + 20, y, has ? def.name : `beat ${def.awardedBy}`, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: has ? def.css : '#9fb4cc',
      })
      .setOrigin(0, 0.5)
      .setShadow(0, 1, '#00000099', 2);
  });
}
