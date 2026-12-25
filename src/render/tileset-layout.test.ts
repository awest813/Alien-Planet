import { describe, expect, it } from 'vitest';
import { FEATURES, ITEMS } from '../sim/defs';
import { MASS_SHAPES } from './autotile';
import { TREE_KINDS } from './plant-art';
import { DOOR_KEYS, WALL_KEYS } from './structure-art';
import { Frames, TILESET_COLUMNS, TILESET_ROWS } from './tileset-layout';

describe('tileset layout', () => {
  it('gives every piece of art its own frame inside the tileset', () => {
    const frames = [
      ...FEATURES.flatMap((f) => [Frames.feature(f.id), Frames.blueprint(f.id)]),
      ...[1, 2, 3, 4].map(Frames.designation),
      ...ITEMS.map((i) => Frames.item(i.id)),
      Frames.ZONE,
      Frames.INDOOR,
      Frames.GROW_ZONE,
      ...FEATURES.filter((f) => f.crop).flatMap((f) => [0, 0.4, 0.9].map((g) => Frames.crop(f.id, g))),
      ...[1, 2, 3].flatMap((kind) => [1, 2, 3].map((amount) => Frames.filth(kind, amount))),
      ...[false, true].flatMap((iron) => [
        ...MASS_SHAPES.map((_, shape) => Frames.rock(iron, shape)),
        ...[1, 2].map((v) => Frames.rockInner(iron, v)),
      ]),
      ...WALL_KEYS.flatMap((_, wall) => Array.from({ length: 16 }, (__, sides) => Frames.wall(wall, sides))),
      ...Array.from({ length: 16 }, (_, sides) => Frames.fence(sides)),
      Frames.gateSide,
      ...MASS_SHAPES.map((_, shape) => Frames.road(shape)),
      ...DOOR_KEYS.map((_, door) => Frames.doorSide(door)),
      ...Array.from({ length: TREE_KINDS }, (_, kind) => kind).flatMap((kind) =>
        [0, 1, 2, 3].flatMap((season) => [Frames.tree(kind, season), Frames.treeTop(kind, season)]),
      ),
      ...[1, 2, 3, 4, 5, 6, 7].map(Frames.shade),
    ];
    expect(new Set(frames).size).toBe(frames.length);
    expect(Math.min(...frames)).toBeGreaterThan(0);
    expect(Math.max(...frames)).toBeLessThan(TILESET_COLUMNS * TILESET_ROWS);
  });
});
