import { afterEach, describe, expect, it } from 'vitest';
import { controller } from '../game/controller';
import { RECIPES, featureDef, featureId, itemDef, itemId } from './defs';
import { prices } from './trade';
import { deserialize, serialize } from './serialize';
import { Simulation, START_HOUR } from './simulation';
import { HOUR, clearAround, run } from './test-helpers';
import { Colonist, WORK_TYPES } from './types';

// Iron tools and jewelry worth the making, bills that say why they wait, and fun that isn't always the same.

function colony(seed: number, hour = 12) {
  const sim = Simulation.newColony(seed);
  const w = sim.world;
  const { x, y } = clearAround(sim, 12);
  sim.weather = { kind: 'clear', until: Number.MAX_SAFE_INTEGER };
  sim.story.lastEventTick = Number.MAX_SAFE_INTEGER;
  sim.tick = (hour - START_HOUR) * HOUR;
  sim.syncClock();
  for (const i of [...w.tilesWith('items')]) {
    w.pickUp(i, w.itemCount[i]);
  }
  for (const c of sim.colonists) {
    c.needs = { food: 1, rest: 1, joy: 1 };
    c.schedule.fill('W');
    for (const work of WORK_TYPES) {
      c.priorities[work] = 0;
    }
  }
  const place = (key: string, dx: number, dy: number) => {
    const i = w.idx(x + dx, y + dy);
    w.setFeature(i, featureId(key));
    return i;
  };
  const stock = (key: string, count: number) => w.dropItemNear(w.idx(x - 4, y - 4), itemId(key), count);
  return { sim, w, x, y, place, stock };
}

const recipe = (key: string) => RECIPES.find((r) => r.key === key)!;
const only = (sim: Simulation, key: string, target: number) =>
  sim.bills.forEach((b) => (b.target = b.recipe === recipe(key).id ? target : 0));

const kitQuality = (key: string, skill: number): number[] => {
  const { sim, w, place, stock } = colony(1);
  place('craftingBench', 3, 0);
  stock('wood', 60);
  stock('stone', 25);
  stock('iron', 18);
  sim.research.done.push('smelting');
  const c = sim.colonists[0];
  c.priorities.crafting = 1;
  c.skills.crafting = skill;
  only(sim, key, 5);
  for (let t = 0; t < HOUR * 40 && (sim.stats.produced.toolKit ?? 0) < 5; t++) {
    c.needs = { food: 1, rest: 1, joy: 1 };
    c.skills.crafting = skill;
    sim.step();
  }
  return [...w.tilesWith('items')].filter((i) => w.itemType[i] === itemId('toolKit')).map((i) => w.quality[i]);
};
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

describe('materials that tell', () => {
  it('iron tool kits come out finer than granite ones, but only skill makes a masterwork', () => {
    const iron = kitQuality('makeIronTools', 6);
    expect(iron).toHaveLength(5);
    expect(mean(iron)).toBeGreaterThan(mean(kitQuality('makeTools', 6)) + 1.5);
    expect(Math.max(...kitQuality('makeIronTools', 14))).toBeLessThan(17);
  });

  it('jewelry, made only to sell, earns more for the work than a stone tool kit', () => {
    const { sim } = colony(1);
    const gain = (key: string) => {
      const r = recipe(key);
      const cost = r.ingredients.reduce((sum, i) => sum + itemDef(i.item!).value * i.count, 0);
      return (itemDef(r.product.item).value * r.product.count - cost) / r.work;
    };
    expect(gain('makeJewelry')).toBeGreaterThan(gain('makeTools'));
    // (Nor can the silver for it be had back by selling and buying round and round.)
    expect(prices(sim, 0).buy(itemId('jewelry'))).toBeGreaterThan(prices(sim, 0).sell(itemId('jewelry')));
  });
});

describe('bills that wait say why', () => {
  const before = controller.sim;
  afterEach(() => {
    controller.sim = before;
  });
  const billOf = (sim: Simulation, key: string) => {
    controller.sim = sim;
    controller.publish();
    return controller.getState().bills[recipe(key).id];
  };

  it('when the materials are kept for a building', () => {
    const { sim, x, y, place, stock } = colony(2);
    place('craftingBench', 3, 0);
    stock('wood', 20);
    stock('stone', 10);
    only(sim, 'makeTools', 3);
    expect(billOf(sim, 'makeTools').short).toBeNull();
    sim.apply({ type: 'build', tiles: [sim.world.idx(x + 5, y + 3)], feature: featureId('chessTable') });
    expect(billOf(sim, 'makeTools').short).toBe('wood (20, kept for building)');
    // (And so nobody makes any.)
    sim.colonists[0].priorities.crafting = 1;
    run(sim, HOUR * 3);
    expect(sim.stats.produced.toolKit ?? 0).toBe(0);
  });

  it('when a kiln has no wood, and when mending has no cloth', () => {
    const { sim, w, place, stock } = colony(3);
    sim.research.done.push('pottery', 'tailoring');
    const kiln = place('kiln', 3, 0);
    stock('clay', 20);
    w.fuel[kiln] = 0;
    expect(billOf(sim, 'fireBricks').cold).toBe(true);
    w.fuel[kiln] = 10;
    expect(billOf(sim, 'fireBricks').cold).toBe(false);
    expect(billOf(sim, 'mendApparel').short).toBe('cloth (0 of 4)');
  });
});

describe('fun', () => {
  const idle = (c: Colonist, joy = 0.1) => {
    c.needs.joy = joy;
    c.schedule.fill('J');
  };

  it('a game broken off at nightfall was still a good game', () => {
    const { sim, place } = colony(4, 18);
    const pins = place('skittles', 2, 2);
    const [a, b] = sim.colonists;
    for (const c of [a, b]) {
      idle(c, 0);
      c.recentJoy = { outdoor: 0, music: 1, art: 1, gaming: 1, social: 1, reading: 1, relaxing: 1 };
    }
    let played = 0;
    for (let t = 0; t < HOUR * 5; t++) {
      if (a.job?.type === 'joy' && a.job.target === pins && a.path.length === 0) {
        played++;
        // (Kept from having had enough, so that only nightfall ends it.)
        a.needs.joy = b.needs.joy = 0.2;
        a.job.wait = Math.max(a.job.wait, HOUR);
        if (b.job?.type === 'joy') {
          b.job.wait = Math.max(b.job.wait, HOUR);
        }
      }
      sim.step();
      if (sim.isNight()) {
        break;
      }
    }
    expect(played).toBeGreaterThan(HOUR);
    run(sim, 2);
    expect(a.thoughts.map((t) => t.key)).toContain('goodGame');
  });

  it('with horseshoes for everyone and a chess table, they still sit down to chess some evenings', () => {
    let chess = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { sim, place } = colony(seed);
      [-1, 2, 5].forEach((dx) => place('horseshoePin', dx, 4));
      const table = place('chessTable', -2, 2);
      for (let evening = 0; evening < 4; evening++) {
        for (const c of sim.colonists) {
          idle(c);
          c.needs.food = c.needs.rest = 1;
          c.recentJoy = {};
        }
        for (let t = 0; t < HOUR * 3; t++) {
          sim.step();
          chess += sim.colonists.some((c) => c.job?.type === 'joy' && c.job.target === table && !c.path.length) ? 1 : 0;
        }
      }
    }
    expect(chess / HOUR).toBeGreaterThan(4);
  });

  it('what they did last is remembered in a save', () => {
    const { sim, place } = colony(5);
    place('horseshoePin', 2, 2);
    const c = sim.colonists[0];
    idle(c);
    c.recentJoy = { outdoor: 3 };
    for (let t = 0; t < HOUR * 6 && c.lastJoy === undefined; t++) {
      sim.step();
    }
    expect(featureDef(c.lastJoy!).key).toBe('horseshoePin');
    const back = deserialize(JSON.parse(JSON.stringify(serialize(sim))));
    expect(back.colonists[0].lastJoy).toBe(c.lastJoy);
  });
});
