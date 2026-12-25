import { describe, expect, it } from 'vitest';
import { FEATURES, ITEMS } from '../sim/defs';
import { PICTURES } from './pictures';
import { TILE } from './tileset-layout';

describe('pictures', () => {
  const known = new Set([...ITEMS, ...FEATURES].map((d) => d.key));

  it.each(Object.entries(PICTURES))('%s is a tile wide, fits in one, and names all its colours', (key, picture) => {
    expect(known.has(key)).toBe(true);
    expect(picture.rows.every((row) => row.length === TILE)).toBe(true);
    expect(picture.top + picture.rows.length).toBeLessThanOrEqual(TILE);
    const used = new Set(picture.rows.join('').replaceAll('.', ''));
    expect([...used].sort()).toEqual(Object.keys(picture.colors).sort());
  });
});
