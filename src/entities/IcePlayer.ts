import { Player } from '@/entities/Player';
import type { PlayerSpec } from '@/content/player';
import type { SlopeAware } from '@/systems/SlopeSystem';
import type { LevelFeatures } from '@/types';

/**
 * The hero on ice. Used only by levels with `features.ice`.
 *
 * The base controller is reused untouched: we let it compute the velocity it
 * wants, then only let a fraction of that change through while grounded. Low
 * grip = long run-ups and long stops. On slopes grip is lower still, so
 * the slide picks up speed.
 */
export class IcePlayer extends Player implements SlopeAware {
  slopeDir = 0;

  private grip: number;
  private slopeGrip: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    spec: PlayerSpec,
    ice: NonNullable<LevelFeatures['ice']>,
  ) {
    super(scene, x, y, spec);
    this.grip = ice.grip ?? 0.25;
    this.slopeGrip = ice.slopeGrip ?? 0.08;
  }

  override update(time: number, delta: number): void {
    if (this.dead) {
      super.update(time, delta);
      return;
    }

    const before = this.body.velocity.x;
    super.update(time, delta);

    if (this.body.blocked.down) {
      const grip = this.slopeDir !== 0 ? this.slopeGrip : this.grip;
      // `grip` is per 60 Hz frame; this keeps it frame-rate independent.
      const k = 1 - Math.pow(1 - grip, delta / (1000 / 60));
      this.body.setVelocityX(before + (this.body.velocity.x - before) * k);
    }

    // Lean into slopes; straighten up in the air and on flat ground.
    const lean = this.slopeDir * 0.32;
    this.rotation += (lean - this.rotation) * Math.min(1, delta / 80);
  }
}
