import { DESERT } from '@/core/desertTextures';
import { FROST } from '@/core/frostTextures';
import { TEX } from '@/core/textures';

/**
 * Which textures a theme uses for its tiles.
 *
 * The original themes (meadow, cave, dusk) return exactly the keys the level
 * loader always used, so Levels 1-1 and 1-2 draw the same pixels.
 */
export interface Tileset {
  top: string;
  fill: string;
  oneway: string;
  slopeUp: string;
  slopeDown: string;
  /** Replacement texture for spike tiles; undefined keeps the original. */
  spike?: string;
}

const DEFAULT_TILESET: Tileset = {
  top: TEX.tileGrass,
  fill: TEX.tileDirt,
  oneway: TEX.tileOneway,
  slopeUp: FROST.slopeUp,
  slopeDown: FROST.slopeDown,
};

const TILESETS: Record<string, Tileset> = {
  snow: {
    top: FROST.snowTop,
    fill: FROST.snowFill,
    oneway: FROST.iceOneway,
    slopeUp: FROST.slopeUp,
    slopeDown: FROST.slopeDown,
    spike: FROST.iceSpike,
  },
  desert: {
    top: DESERT.sandTop,
    fill: DESERT.sandFill,
    oneway: DESERT.slab,
    slopeUp: FROST.slopeUp,
    slopeDown: FROST.slopeDown,
  },
};

export function tilesetFor(theme?: string): Tileset {
  return (theme && TILESETS[theme]) || DEFAULT_TILESET;
}
