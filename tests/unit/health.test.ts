import { beforeEach, describe, expect, it } from 'vitest';
import { bus } from '../../src/core/EventBus';
import { Health } from '../../src/systems/Health';

describe('Health', () => {
  let health: Health;
  beforeEach(() => {
    bus.clear();
    health = new Health();
  });

  it('is dormant until enabled (Levels 1-1 and 1-2 never enable it)', () => {
    const events: unknown[] = [];
    bus.on('health:changed', (e) => events.push(e));
    expect(health.damage(50, 0)).toBe('ignored');
    expect(health.heal(10)).toBe(0);
    expect(events).toEqual([]);
  });

  it('takes damage as a percentage and reports death at 0', () => {
    health.enable(true);
    expect(health.damage(35, 0)).toBe('hurt');
    expect(health.percent).toBe(65);
    expect(health.damage(80, 0)).toBe('dead');
    expect(health.percent).toBe(0);
    expect(health.damage(10, 0)).toBe('ignored');
  });

  it('heals up to the max and reports how much', () => {
    health.enable(true);
    health.damage(50, 0);
    expect(health.heal(30)).toBe(30);
    expect(health.heal(30)).toBe(20);
    expect(health.isFull).toBe(true);
    expect(health.heal(30)).toBe(0);
  });

  it('shield blocks all damage until it expires', () => {
    health.enable(true);
    health.grantShield(1000, 8000);
    expect(health.damage(50, 5000)).toBe('shielded');
    expect(health.percent).toBe(100);
    expect(health.shieldRemaining(7000)).toBe(2000);
    expect(health.damage(50, 9001)).toBe('hurt');
  });

  it('emits health:changed with the delta', () => {
    const events: Array<{ health: number; delta: number }> = [];
    bus.on('health:changed', (e) => events.push(e));
    health.enable(true);
    health.damage(20, 0);
    expect(events.at(-1)).toMatchObject({ health: 80, delta: -20 });
  });
});
