import type { WeaponId } from '@/types';

/**
 * How the Evil King answers a hit. Pure data (no Phaser) so it is unit tested.
 *
 *  DARK WARD   From phase 2 he raises a ward after every opening. While it is
 *              up, every hit is BLOCKED except the Frost Staff, which shatters
 *              it.
 *  CROWN GEM   While he winds up or casts a spell the gem on his crown glows.
 *              An Echo Bow arrow into the gem INTERRUPTS the spell and stuns
 *              him. In phase 3 this is the only way to stun him.
 *  OPENINGS    Real damage only lands while he is stunned/tired. Outside an
 *              opening the sword and bow GLANCE off; the staff CHILLS him
 *              (slows his attacks) instead.
 *  REFLECT     A Dawnblade swing bats a dark orb back; the reflected orb hurts
 *              him even outside an opening (it counts as a sword hit).
 *  ADAPTING    After ADAPT_AFTER damaging hits in a row from the same weapon
 *              he ADAPTS to it: it does nothing until another weapon lands a
 *              damaging hit. So no single weapon can finish the fight.
 */

export type HitKind = WeaponId | 'reflect' | 'stomp';

export type HitOutcome =
  | 'damage'
  | 'blocked'
  | 'wardBroken'
  | 'interrupt'
  | 'adapted'
  | 'chill'
  | 'glance';

export interface KingDefense {
  ward: boolean;
  vulnerable: boolean;
  /** The crown gem glows (spell wind-up / casting). */
  gemLit: boolean;
  adapted: WeaponId | null;
  streakWeapon: WeaponId | null;
  streak: number;
}

export interface HitResult {
  outcome: HitOutcome;
  damage: number;
  /** He just adapted to this weapon (with this hit). */
  adaptedNow: WeaponId | null;
  next: KingDefense;
}

export const ADAPT_AFTER = 3;

export const DAMAGE: Record<HitKind, number> = {
  sword: 3,
  bow: 1,
  staff: 3,
  reflect: 3,
  stomp: 1,
};

export function freshDefense(): KingDefense {
  return { ward: false, vulnerable: false, gemLit: false, adapted: null, streakWeapon: null, streak: 0 };
}

/** The weapon a hit counts as for adaptation (`stomp` counts as none). */
export function weaponOf(kind: HitKind): WeaponId | null {
  if (kind === 'reflect') return 'sword';
  if (kind === 'stomp') return null;
  return kind;
}

export function resolveHit(state: KingDefense, kind: HitKind, onGem = false): HitResult {
  const same = (outcome: HitOutcome): HitResult => ({ outcome, damage: 0, adaptedNow: null, next: { ...state } });

  if (state.ward) {
    if (kind === 'staff') return { ...same('wardBroken'), next: { ...state, ward: false } };
    return same('blocked');
  }

  if (kind === 'bow' && onGem && state.gemLit) return same('interrupt');

  if (!state.vulnerable && kind !== 'reflect') {
    return same(kind === 'staff' ? 'chill' : 'glance');
  }

  const weapon = weaponOf(kind);
  if (weapon && weapon === state.adapted) return same('adapted');

  const next: KingDefense = { ...state };
  let adaptedNow: WeaponId | null = null;
  if (weapon) {
    next.streak = state.streakWeapon === weapon ? state.streak + 1 : 1;
    next.streakWeapon = weapon;
    if (state.adapted && state.adapted !== weapon) next.adapted = null;
    if (next.streak >= ADAPT_AFTER) {
      next.adapted = weapon;
      next.streak = 0;
      next.streakWeapon = null;
      adaptedNow = weapon;
    }
  }
  return { outcome: 'damage', damage: DAMAGE[kind], adaptedNow, next };
}
