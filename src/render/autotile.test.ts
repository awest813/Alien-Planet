import { describe, expect, it } from 'vitest';
import {
  E,
  FRINGE_SHAPES,
  MASS_SHAPES,
  N,
  NE,
  S,
  SW,
  W,
  fringeIndex,
  massIndex,
  neighbourMask,
  sidesOf,
} from './autotile';

describe('autotiling', () => {
  it('has the 47 shapes a tile and its eight neighbours can make', () => {
    expect(MASS_SHAPES).toHaveLength(47);
    expect(FRINGE_SHAPES).toHaveLength(47);
  });

  it('counts a corner of a mass only with both its sides, and of a fringe only with neither', () => {
    expect(MASS_SHAPES[massIndex(N | NE)]).toBe(N);
    expect(MASS_SHAPES[massIndex(N | NE | E)]).toBe(N | NE | E);
    expect(FRINGE_SHAPES[fringeIndex(N | NE)]).toBe(N);
    expect(FRINGE_SHAPES[fringeIndex(NE)]).toBe(NE);
  });

  it('packs the four sides', () => {
    expect(sidesOf(N | S | SW)).toBe(5);
    expect(sidesOf(E | W)).toBe(10);
    expect(sidesOf(255)).toBe(15);
  });

  it('reads the neighbours, and the edge of the map as asked', () => {
    // A 3×3 map, everything to the west and north-west of the middle joined.
    const joined = new Set([0, 3]);
    expect(neighbourMask(1, 1, 3, 3, (i) => joined.has(i))).toBe(W | 128);
    expect(neighbourMask(0, 0, 3, 3, () => false, true)).toBe(N | NE | W | SW | 128);
    expect(neighbourMask(0, 0, 3, 3, () => false)).toBe(0);
  });
});
