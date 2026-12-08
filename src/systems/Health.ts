import { bus } from '@/core/EventBus';

export type DamageResult = 'ignored' | 'shielded' | 'hurt' | 'dead';

/**
 * Health as a percentage, used only by levels with `features.health`.
 *
 * Levels without that flag never call `enable(true)`, so this stays dormant
 * and emits nothing: lives and hearts work exactly as before. When health
 * reaches 0 the caller spends a life (the original rule), and health refills
 * on the next attempt.
 *
 * Also owns the timed shield bubble, because the shield is "damage that
 * does not reach health".
 */
export class Health {
  readonly max = 100;
  enabled = false;
  value = 100;

  private shieldUntil = 0;
  private shieldDuration = 0;

  /** Turn the system on (full health) or off for the current level. */
  enable(on: boolean): void {
    this.enabled = on;
    this.value = this.max;
    this.shieldUntil = 0;
    this.shieldDuration = 0;
    if (on) this.emit(0);
  }

  get percent(): number {
    return Math.round((this.value / this.max) * 100);
  }

  /** Apply damage in percent of max. `now` is the scene clock, for the shield. */
  damage(amount: number, now: number): DamageResult {
    if (!this.enabled || amount <= 0 || this.value <= 0) return 'ignored';
    if (this.isShielded(now)) return 'shielded';
    const before = this.value;
    this.value = Math.max(0, this.value - amount);
    this.emit(this.value - before);
    return this.value <= 0 ? 'dead' : 'hurt';
  }

  /** Restore health. Returns how much was actually healed. */
  heal(amount: number): number {
    if (!this.enabled || amount <= 0) return 0;
    const before = this.value;
    this.value = Math.min(this.max, this.value + amount);
    const healed = this.value - before;
    if (healed > 0) this.emit(healed);
    return healed;
  }

  get isFull(): boolean {
    return this.value >= this.max;
  }

  /* ------------------------------------------------------------ shield */

  grantShield(now: number, durationMs: number): void {
    if (!this.enabled) return;
    this.shieldUntil = now + durationMs;
    this.shieldDuration = durationMs;
    bus.emit('shield:changed', { remainingMs: durationMs, durationMs });
  }

  isShielded(now: number): boolean {
    return now < this.shieldUntil;
  }

  shieldRemaining(now: number): number {
    return Math.max(0, this.shieldUntil - now);
  }

  get shieldTotal(): number {
    return this.shieldDuration;
  }

  /** Call when the shield has run out, so listeners can hide it. */
  endShield(): void {
    this.shieldUntil = 0;
    bus.emit('shield:changed', { remainingMs: 0, durationMs: this.shieldDuration });
  }

  private emit(delta: number): void {
    bus.emit('health:changed', { health: this.percent, max: 100, delta });
  }
}

export const health = new Health();
