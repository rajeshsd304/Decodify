import type { WeaponId } from '@/types';

/**
 * The three relic weapons. Plain data (no Phaser) so the rules are unit tested.
 *
 * Each one is earned by finishing a level (1-1, 1-2, 1-3), kept in the save
 * file, and wielded only in Level 1-4. Levels 1-1 to 1-3 play exactly as
 * before: the weapon is handed over on the results screen.
 */
export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** Level whose completion awards it. */
  awardedBy: string;
  /** HUD / select key. */
  key: '1' | '2' | '3';
  color: number;
  css: string;
  /** Short line for the reward card and README. */
  blurb: string;
  /** What only this weapon does against the Evil King. */
  bossRole: string;
  cooldownMs: number;
}

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'sword',
    name: 'Dawnblade',
    awardedBy: '1-1',
    key: '1',
    color: 0x7ef2d0,
    css: '#7ef2d0',
    blurb: 'A quick close-range sword slash.',
    bossRole: 'Heavy damage while he is dazed, and it bats his dark orbs back at him.',
    cooldownMs: 300,
  },
  {
    id: 'bow',
    name: 'Echo Bow',
    awardedBy: '1-2',
    key: '2',
    color: 0xffd166,
    css: '#ffd166',
    blurb: 'Fires fast arrows across the screen.',
    bossRole: 'Shoot the glowing gem on his crown while he casts to break the spell and stun him.',
    cooldownMs: 420,
  },
  {
    id: 'staff',
    name: 'Frost Staff',
    awardedBy: '1-3',
    key: '3',
    color: 0x9fe3ff,
    css: '#9fe3ff',
    blurb: 'A slow, piercing bolt of frost.',
    bossRole: 'The only thing that shatters his Dark Ward. It also chills him and freezes falling rocks.',
    cooldownMs: 1500,
  },
];

export const WEAPON_IDS: readonly WeaponId[] = WEAPONS.map((w) => w.id);

export function weaponDef(id: WeaponId): WeaponDef {
  const def = WEAPONS.find((w) => w.id === id);
  if (!def) throw new Error(`Unknown weapon ${id}`);
  return def;
}

/** The weapon a level awards on completion, if any. */
export function weaponForLevel(levelId: string): WeaponDef | undefined {
  return WEAPONS.find((w) => w.awardedBy === levelId);
}

export function isWeaponId(value: unknown): value is WeaponId {
  return typeof value === 'string' && (WEAPON_IDS as readonly string[]).includes(value);
}

/** Keep only known ids, in canonical order, without duplicates. */
export function normalizeWeapons(list: readonly unknown[]): WeaponId[] {
  const set = new Set(list.filter(isWeaponId));
  return WEAPON_IDS.filter((id) => set.has(id));
}
