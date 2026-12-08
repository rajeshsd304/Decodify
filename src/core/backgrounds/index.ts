import type Phaser from 'phaser';
import { createDesertBackground } from './desert';
import { createSnowfallBackground } from './snowfall';

/**
 * Themes with their own animated backdrop. Themes not listed here (meadow,
 * cave, dusk) return false and keep the original `createBackground`.
 */
const THEMED: Record<string, (scene: Phaser.Scene) => void> = {
  snow: createSnowfallBackground,
  desert: createDesertBackground,
};

export function createThemedBackground(scene: Phaser.Scene, theme?: string): boolean {
  const create = theme ? THEMED[theme] : undefined;
  if (!create) return false;
  create(scene);
  return true;
}
