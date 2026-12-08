import type { Player } from '@/entities/Player';
import type { LevelManager } from '@/systems/LevelManager';
import { downhill, slopeSurfaceY, type SlopeKind } from '@/utils/slope';

/** Anything that wants to know it is standing on a slope (see IcePlayer). */
export interface SlopeAware {
  slopeDir: number;
}

function isSlopeAware(value: unknown): value is SlopeAware {
  return typeof (value as SlopeAware)?.slopeDir === 'number';
}

/**
 * 45° slopes for Arcade physics, which only knows boxes.
 *
 * Slope tiles have no body. After each physics step (and before the player's
 * own update) we look under the player's feet: if a slope surface is there,
 * we lift the player onto it, cancel the fall, and mark the body as grounded
 * so jumping, coyote time and animation all behave normally. Then gravity's
 * pull along the surface is added as a sideways slide.
 *
 * Only created for levels whose map contains slope tiles.
 */
export class SlopeSystem {
  /** -1 / 1 = downhill direction of the slope underfoot, 0 = not on a slope. */
  dir = 0;
  private wasOnSlope = false;
  /** Speed while climbing a slope last frame; used for the ramp launch. */
  private uphillSpeed = 0;

  constructor(
    private level: LevelManager,
    private slideAccel: number,
  ) {}

  preUpdate(player: Player, delta: number): void {
    const body = player.body;
    this.dir = 0;

    if (!player.dead && body.enable && body.velocity.y >= -1) {
      const surface = this.findSurface(body.center.x, body.bottom);
      if (surface) {
        // Inside the scene update the body has already moved and the sprite is
        // synced from it afterwards, so moving the sprite is enough (the same
        // trick GameScene.carryRiders uses).
        player.y += surface.y - body.bottom;
        if (body.velocity.y > 0) body.velocity.y = 0;
        body.blocked.down = true;
        body.touching.down = true;

        this.dir = downhill(surface.kind);
        const dt = Math.min(delta, 40) / 1000;
        body.velocity.x += this.dir * this.slideAccel * dt;
        const climbing = Math.sign(body.velocity.x) === -this.dir;
        this.uphillSpeed = climbing ? Math.abs(body.velocity.x) : 0;
      } else if (this.wasOnSlope && !body.blocked.down && this.uphillSpeed > 280) {
        // Ran off the top of a slope into the air: a 45° ramp throws you up.
        body.velocity.y = Math.min(body.velocity.y, -this.uphillSpeed * 0.75);
      }
    }

    if (this.dir === 0) this.uphillSpeed = 0;
    this.wasOnSlope = this.dir !== 0;
    if (isSlopeAware(player)) player.slopeDir = this.dir;
  }

  /**
   * The highest slope surface under (x, feetY). While already on a slope we
   * reach a little further down so walking downhill stays glued to it.
   */
  private findSurface(x: number, feetY: number): { y: number; kind: SlopeKind } | null {
    const ts = this.level.tileSize;
    const snap = this.wasOnSlope ? 14 : 2;
    const col = Math.floor(x / ts);
    const firstRow = Math.floor((feetY - ts) / ts);
    const lastRow = Math.floor((feetY + snap) / ts);

    let best: { y: number; kind: SlopeKind } | null = null;
    for (let row = firstRow; row <= lastRow; row++) {
      const kind = this.level.slopeAt(col, row);
      if (!kind) continue;
      const y = slopeSurfaceY(kind, col, row, ts, x);
      const penetration = feetY - y;
      if (penetration < -snap || penetration > ts) continue;
      if (!best || y < best.y) best = { y, kind };
    }
    return best;
  }
}
