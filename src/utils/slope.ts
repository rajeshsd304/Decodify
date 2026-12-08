/**
 * Slope maths, kept Phaser-free so it can be unit tested.
 *
 *   slopeUp   "/"  rises to the right: floor on the left edge, top on the right
 *   slopeDown "\"  falls to the right: top on the left edge, floor on the right
 */
export type SlopeKind = 'slopeUp' | 'slopeDown';

/**
 * Y (px) of the slope surface at world x, for the slope tile at (col, row).
 * x is clamped into the tile, so callers can pass a point just outside it.
 */
export function slopeSurfaceY(
  kind: SlopeKind,
  col: number,
  row: number,
  tileSize: number,
  x: number,
): number {
  const local = Math.min(1, Math.max(0, (x - col * tileSize) / tileSize));
  const top = row * tileSize;
  return kind === 'slopeUp' ? top + tileSize * (1 - local) : top + tileSize * local;
}

/** Direction a body slides on this slope: -1 left, 1 right. */
export function downhill(kind: SlopeKind): -1 | 1 {
  return kind === 'slopeUp' ? -1 : 1;
}
