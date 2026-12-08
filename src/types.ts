/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring' | 'slopeUp' | 'slopeDown';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /**
   * Opt-in systems for this level. Levels without this field (1-1, 1-2) run
   * the original rules exactly; see src/systems/LevelExtensions.ts.
   */
  features?: LevelFeatures;
}

/** Per-level opt-in systems. Every field is optional. */
export interface LevelFeatures {
  /** Health as a percentage. Damage drains it; reaching 0% costs a life. */
  health?: boolean;
  /** Slippery ground. `grip` 0..1 is how quickly the hero reaches the desired speed. */
  ice?: { grip?: number; slopeGrip?: number; slideAccel?: number };
  /** Damage (percent of max health) by source. */
  damage?: Partial<Record<DamageSource, number>>;
  /**
   * Boss arena. The camera locks to `arenaX..arenaX+arenaWidth` (tiles) once
   * the hero walks in, a gate closes behind, and the goal only appears after
   * the boss is defeated.
   */
  boss?: { arenaX: number; arenaWidth?: number };
  /** A dragon companion that follows the hero and fights for them. */
  companion?: boolean;
  /**
   * The three relic weapons can be wielded in this level (Level 1-4 only).
   * Elsewhere they are only collected, never used.
   */
  weapons?: boolean;
}

/** The relic weapons: one is awarded for finishing each of Levels 1-1, 1-2, 1-3. */
export type WeaponId = 'sword' | 'bow' | 'staff';

export type DamageSource = 'enemy' | 'spike' | 'cactus' | 'bomb' | 'bird' | 'boss';

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'snow' | 'desert';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  /** Only emitted in levels with `features.health`. */
  'health:changed': { health: number; max: number; delta: number };
  /** Shield bubble state. `remainingMs` is 0 when it ends. */
  'shield:changed': { remainingMs: number; durationMs: number };
  /** Boss health bar. Only emitted in boss levels. */
  'boss:changed': { name: string; hp: number; max: number; phase: number; visible: boolean };
  /** Boss defences, for the boss bar. `adapted` = the weapon he currently shrugs off. */
  'boss:status': { ward: boolean; adapted: WeaponId | null; chilled: boolean };
  /** Level 1-4: weapon selection / loadout. */
  'weapon:changed': { active: WeaponId; owned: WeaponId[] };
  /** Level 1-4: a weapon was used (drives the HUD cooldown ring). */
  'weapon:fired': { id: WeaponId; cooldownMs: number };
  /** A relic weapon was earned for the first time. */
  'weapon:awarded': { id: WeaponId; levelId: string };
  /** Magic carpet ride. `remainingMs` is 0 when the ride ends. */
  'carpet:changed': { remainingMs: number; durationMs: number };
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
}
