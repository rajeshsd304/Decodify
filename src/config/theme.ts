import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  // TODO(workshop): add your own theme here (challenge 7).
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  // Level 1-3. The backdrop is drawn by src/core/backgrounds/snowfall.ts.
  snow: {
    sky: 0x14233a,
    hillFar: 0x4a6383,
    hillNear: 0xb9cde3,
    cloud: 0x8ea6c2,
    accent: 0x9fe3ff,
  },
  // Level 1-4. The backdrop is drawn by src/core/backgrounds/desert.ts.
  desert: {
    sky: 0xf2b27a,
    hillFar: 0xd98a52,
    hillNear: 0xc4672f,
    cloud: 0xf7d2a6,
    accent: 0xffb347,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
