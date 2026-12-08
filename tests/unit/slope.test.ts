import { describe, expect, it } from 'vitest';
import { downhill, slopeSurfaceY } from '../../src/utils/slope';

describe('slopeSurfaceY', () => {
  it('slopeUp rises to the right', () => {
    // tile (2, 5): spans x 64..96, y 160..192
    expect(slopeSurfaceY('slopeUp', 2, 5, 32, 64)).toBe(192);
    expect(slopeSurfaceY('slopeUp', 2, 5, 32, 80)).toBe(176);
    expect(slopeSurfaceY('slopeUp', 2, 5, 32, 96)).toBe(160);
  });

  it('slopeDown falls to the right', () => {
    expect(slopeSurfaceY('slopeDown', 2, 5, 32, 64)).toBe(160);
    expect(slopeSurfaceY('slopeDown', 2, 5, 32, 96)).toBe(192);
  });

  it('clamps points outside the tile', () => {
    expect(slopeSurfaceY('slopeDown', 2, 5, 32, 10)).toBe(160);
    expect(slopeSurfaceY('slopeDown', 2, 5, 32, 500)).toBe(192);
  });

  it('consecutive slope tiles form one continuous surface', () => {
    // "\" at (3,5) then (4,6): the right edge of one meets the left edge of the next
    expect(slopeSurfaceY('slopeDown', 3, 5, 32, 128)).toBe(slopeSurfaceY('slopeDown', 4, 6, 32, 128));
  });

  it('downhill direction', () => {
    expect(downhill('slopeUp')).toBe(-1);
    expect(downhill('slopeDown')).toBe(1);
  });
});
