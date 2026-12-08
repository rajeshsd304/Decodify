import { describe, expect, it } from 'vitest';
import { SAVE_KEY } from '@/config/game';
import { SaveManager, type StorageLike } from '@/systems/SaveManager';
import { normalizeWeapons, weaponForLevel, WEAPONS } from '@/weapons/weapons';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('relic weapons', () => {
  it('Levels 1-1, 1-2 and 1-3 each award one distinct weapon; 1-4 awards none', () => {
    expect(weaponForLevel('1-1')?.id).toBe('sword');
    expect(weaponForLevel('1-2')?.id).toBe('bow');
    expect(weaponForLevel('1-3')?.id).toBe('staff');
    expect(weaponForLevel('1-4')).toBeUndefined();
    expect(new Set(WEAPONS.map((w) => w.id)).size).toBe(3);
  });

  it('normalizes: drops unknown ids and duplicates, keeps canonical order', () => {
    expect(normalizeWeapons(['staff', 'nope', 'sword', 'staff', 3])).toEqual(['sword', 'staff']);
  });
});

describe('SaveManager weapons', () => {
  it('grants once, persists across instances, never duplicates', () => {
    const storage = memoryStorage();
    const save = new SaveManager(storage);
    expect(save.grantWeapon('sword')).toBe(true);
    expect(save.grantWeapon('sword')).toBe(false);
    expect(new SaveManager(storage).weapons).toEqual(['sword']);
  });

  it('loads saves written before weapons existed', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, unlocked: ['1-1', '1-2'], best: {} }));
    const save = new SaveManager(storage);
    expect(save.weapons).toEqual([]);
    expect(save.isUnlocked('1-2')).toBe(true);
    expect(save.snapshot).toEqual({ version: 1, unlocked: ['1-1', '1-2'], best: {} });
  });

  it('erasing progress also clears weapons', () => {
    const save = new SaveManager(memoryStorage());
    save.grantWeapon('bow');
    save.reset();
    expect(save.weapons).toEqual([]);
  });
});
