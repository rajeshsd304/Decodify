import { bus } from '@/core/EventBus';
import { save } from '@/systems/SaveManager';
import type { WeaponId } from '@/types';
import { WEAPON_IDS, weaponForLevel, type WeaponDef } from '@/weapons/weapons';

/**
 * Weapon progression across levels.
 *
 * Finishing Level 1-1, 1-2 or 1-3 awards that level's relic (see weapons.ts).
 * It listens to the existing `level:complete` event, so the levels themselves
 * are untouched: nothing about how they play changes. The weapon is stored in
 * the save file, so it persists across levels, restarts and reloads, and a
 * replay never awards it twice.
 */

/** Weapons awarded for the level just finished, waiting to be shown on the results screen. */
const pending = new Map<string, WeaponDef>();

/** Award the weapon for `levelId` (if any). Returns it only when newly earned. */
export function awardForLevel(levelId: string): WeaponDef | undefined {
  const def = weaponForLevel(levelId);
  if (!def) return undefined;
  if (!save.grantWeapon(def.id)) return undefined;
  pending.set(levelId, def);
  bus.emit('weapon:awarded', { id: def.id, levelId });
  return def;
}

/** The reward to celebrate for this level, once. */
export function takePendingReward(levelId: string): WeaponDef | undefined {
  const def = pending.get(levelId);
  pending.delete(levelId);
  return def;
}

export function ownedWeapons(): WeaponId[] {
  return save.weapons;
}

/**
 * The loadout for Level 1-4: every owned weapon, plus any the player has not
 * earned yet (for example after unlocking all levels with `U` on Level Select).
 * Those are lent for the level only and never saved, so the final boss can
 * always be beaten.
 */
export function finalBattleLoadout(): { owned: WeaponId[]; lent: WeaponId[] } {
  const owned = save.weapons;
  const lent = WEAPON_IDS.filter((id) => !owned.includes(id));
  return { owned, lent };
}

let installed = false;

/** Start listening for level completions. Called once from main.ts. */
export function installArsenal(): void {
  if (installed) return;
  installed = true;
  bus.on('level:complete', ({ levelId }) => {
    awardForLevel(levelId);
  });
}
