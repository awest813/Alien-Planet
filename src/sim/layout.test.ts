import { describe, expect, it } from 'vitest';
import { spawnRaid } from './combat';
import { FACTIONS, itemId } from './defs';
import { deserialize, serialize } from './serialize';
import { Simulation } from './simulation';
import { run } from './test-helpers';

// What keeps a grown colony quick: everything of a kind laid out alike, and coordinates looked up.

const layouts = (list: object[]) => new Set(list.map((o) => Object.keys(o).join(' ')));

describe('layout', () => {
  it('colonists, animals and raiders all have the same fields in the same order, new or loaded', () => {
    const sim = Simulation.newColony(3);
    spawnRaid(
      sim,
      FACTIONS.findIndex((f) => f.hostile),
      6,
    );
    sim.addWanderer();
    run(sim, 400);
    const loaded = deserialize(JSON.parse(JSON.stringify(serialize(sim))));
    for (const kind of ['colonists', 'animals', 'enemies'] as const) {
      expect(sim[kind].length, kind).toBeGreaterThan(1);
      expect(layouts([...sim[kind], ...loaded[kind]]).size, kind).toBe(1);
    }
    expect(layouts([...sim.colonists, ...loaded.colonists].map((c) => c.health)).size).toBe(1);
  });

  it('adds nothing to a save, and loses nothing from one', () => {
    const sim = Simulation.newColony(4);
    const [a, b] = sim.colonists;
    a.grief = [];
    a.health.scars = [{ part: 'leg', kind: 'limp' }];
    b.retired = true;
    sim.animals[0].quarry = true;
    const saved = JSON.parse(JSON.stringify(serialize(sim)));
    expect(saved.colonists[1]).not.toHaveProperty('grief');
    const again = JSON.parse(JSON.stringify(serialize(deserialize(saved))));
    expect(again.colonists).toEqual(saved.colonists);
    expect(again.animals).toEqual(saved.animals);
  });
});

describe('the map', () => {
  it('columns and rows are what the tile number says, off the map too', () => {
    const w = Simulation.newColony(1, 'standard', 96).world;
    for (const i of [0, 1, 95, 96, 97, 5000, w.size - 1]) {
      expect([w.xOf(i), w.yOf(i)]).toEqual([i % 96, Math.floor(i / 96)]);
    }
    expect(w.xOf(-1)).toBe(-1);
    expect(w.yOf(-1)).toBe(0);
  });

  it('what is dropped on a full tile still spills over beside it, none lost', () => {
    const sim = Simulation.newColony(1);
    const w = sim.world;
    const wood = itemId('wood');
    const count = () => [...w.tilesWithItem(wood)].reduce((n, i) => n + w.itemCount[i], 0);
    const before = count();
    w.dropItemNear(sim.colonists[0].tile, wood, 500);
    expect(count() - before).toBe(500);
  });
});
