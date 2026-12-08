import { describe, expect, it } from 'vitest';
import { ADAPT_AFTER, DAMAGE, freshDefense, resolveHit, type HitKind, type KingDefense } from '@/entities/boss/kingRules';

const open = (over: Partial<KingDefense> = {}): KingDefense => ({ ...freshDefense(), vulnerable: true, ...over });

/** Hit repeatedly with one weapon during endless openings; return total damage. */
function spam(kind: HitKind, hits: number): number {
  let state = open();
  let total = 0;
  for (let i = 0; i < hits; i++) {
    const r = resolveHit({ ...state, vulnerable: true }, kind);
    total += r.damage;
    state = r.next;
  }
  return total;
}

describe('Evil King hit rules', () => {
  it('the Dark Ward blocks everything except the Frost Staff, which shatters it', () => {
    for (const kind of ['sword', 'bow', 'reflect', 'stomp'] as const) {
      expect(resolveHit(open({ ward: true }), kind).outcome).toBe('blocked');
    }
    const r = resolveHit(open({ ward: true }), 'staff');
    expect(r.outcome).toBe('wardBroken');
    expect(r.damage).toBe(0);
    expect(r.next.ward).toBe(false);
  });

  it('an arrow into the lit crown gem interrupts; elsewhere or unlit it does not', () => {
    const casting = { ...freshDefense(), gemLit: true };
    expect(resolveHit(casting, 'bow', true).outcome).toBe('interrupt');
    expect(resolveHit(casting, 'bow', false).outcome).toBe('glance');
    expect(resolveHit(freshDefense(), 'bow', true).outcome).toBe('glance');
    expect(resolveHit(casting, 'sword', true).outcome).toBe('glance');
  });

  it('outside an opening sword/bow glance, the staff chills, a reflected orb still hurts', () => {
    const closed = freshDefense();
    expect(resolveHit(closed, 'sword').outcome).toBe('glance');
    expect(resolveHit(closed, 'bow').outcome).toBe('glance');
    expect(resolveHit(closed, 'staff').outcome).toBe('chill');
    const reflect = resolveHit(closed, 'reflect');
    expect(reflect.outcome).toBe('damage');
    expect(reflect.damage).toBe(DAMAGE.reflect);
  });

  it(`adapts after ${ADAPT_AFTER} hits in a row from one weapon, until another weapon lands`, () => {
    let s = open();
    for (let i = 0; i < ADAPT_AFTER; i++) s = resolveHit(s, 'sword').next;
    expect(s.adapted).toBe('sword');
    expect(resolveHit(s, 'sword').outcome).toBe('adapted');
    expect(resolveHit(s, 'reflect').outcome).toBe('adapted'); // counts as the sword
    const staff = resolveHit(s, 'staff');
    expect(staff.outcome).toBe('damage');
    expect(staff.next.adapted).toBeNull();
    expect(resolveHit(staff.next, 'sword').outcome).toBe('damage');
  });

  it('no single weapon can beat a 60 HP king, but alternating them can', () => {
    for (const kind of ['sword', 'bow', 'staff'] as const) {
      expect(spam(kind, 200)).toBeLessThan(60);
    }
    let s = open();
    let total = 0;
    const cycle: HitKind[] = ['sword', 'sword', 'staff', 'sword', 'sword', 'bow'];
    for (let i = 0; total < 60 && i < 200; i++) {
      const r = resolveHit({ ...s, vulnerable: true }, cycle[i % cycle.length]);
      total += r.damage;
      s = r.next;
    }
    expect(total).toBeGreaterThanOrEqual(60);
  });

  it('stomps chip 1 damage and do not count toward adapting', () => {
    const r = resolveHit(open(), 'stomp');
    expect(r.damage).toBe(1);
    expect(r.next.streak).toBe(0);
  });
});
