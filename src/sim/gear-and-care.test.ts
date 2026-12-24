import { describe, expect, it } from 'vitest';
import { NONE, featureId, itemId } from './defs';
import { damage } from './health';
import { computePassRegions, computeRooms } from './regions';
import { Simulation, START_HOUR } from './simulation';
import { HOUR, clearAround, outline, run } from './test-helpers';
import { WORK_TYPES } from './types';

// Arming from a pile of spares, eating enough, and feeding the helpless while others see to the wounds.

function colony(seed: number) {
  const sim = Simulation.newColony(seed);
  const w = sim.world;
  const { x, y } = clearAround(sim, 12);
  sim.weather = { kind: 'clear', until: Number.MAX_SAFE_INTEGER };
  sim.story.lastEventTick = Number.MAX_SAFE_INTEGER;
  sim.tick = (10 - START_HOUR) * HOUR;
  sim.syncClock();
  for (const i of [...w.tilesWith('items')]) {
    w.pickUp(i, w.itemCount[i]);
  }
  for (const [k, c] of sim.colonists.entries()) {
    c.tile = w.idx(x + k * 2, y);
    c.path = [];
    c.needs = { food: 1, rest: 1, joy: 1 };
    c.schedule.fill('W');
    for (const work of WORK_TYPES) {
      c.priorities[work] = 0;
    }
  }
  const drop = (key: string, dx: number, dy: number, count = 1, fresh = 1, quality = 8) =>
    w.dropItemNear(w.idx(x + dx, y + dy), itemId(key), count, fresh, quality);
  return { sim, w, x, y, drop };
}

describe('gear', () => {
  it('the best weapon and armor lying about are taken at once, not each better one on the way', () => {
    const { sim, drop } = colony(1);
    const c = sim.colonists[0];
    sim.colonists.slice(1).forEach((o) => (o.health.dead = true));
    c.weapon = 'fists';
    c.armor = null;
    drop('knife', 0, 2);
    drop('shortBow', 0, 4);
    drop('longbow', 0, 6);
    drop('leatherArmor', 2, 2);
    drop('ironMail', 2, 6);
    run(sim, HOUR * 3);
    expect(c.weapon).toBe('longbow');
    expect(sim.colonists[0].armor?.item).toBe(itemId('ironMail'));
    const log = sim.log.map((l) => l.text).join('\n');
    expect(log).not.toMatch(/knife|short bow|leather armor/);
  });
});

describe('eating', () => {
  it('the famished take two loaves, where one would fill not half a stomach; a full meal is still one', () => {
    for (const [food, left] of [
      ['bread', 3],
      ['meal', 4],
    ] as const) {
      const { sim, w, drop } = colony(2);
      const c = sim.colonists[0];
      c.needs.food = 0.02;
      drop(food, 0, 2, 5, 5);
      run(sim, HOUR * 2);
      const count = [...w.tilesWith('items')].reduce(
        (n, i) => n + (w.itemType[i] === itemId(food) ? w.itemCount[i] : 0),
        0,
      );
      expect(count, food).toBe(left);
      expect(c.needs.food).toBeGreaterThan(0.7);
    }
  });
});

describe('the helpless', () => {
  it('are fed when starving once someone else is on the wounds', () => {
    const { sim, w, x, y, drop } = colony(3);
    while (sim.living().length < 6) {
      sim.addWanderer();
    }
    drop('meal', 0, -4, 20, 5);
    const down = sim.colonists.slice(0, 4);
    for (const [k, c] of sim.colonists.entries()) {
      c.tile = w.idx(x - 5 + k * 2, y);
      c.path = [];
      c.needs = { food: 0.9, rest: 1, joy: 1 };
      c.schedule.fill('W');
      c.priorities.doctor = 1;
    }
    for (const c of down) {
      for (let n = 0; n < 5; n++) {
        damage(sim, c, 0.15, 'cut');
      }
      c.health.downed = true;
      c.needs.food = 0;
    }
    let fedAt = -1;
    let bleeding = 0;
    for (let t = 0; t < HOUR * 4 && fedAt < 0; t++) {
      sim.step();
      if (down.some((c) => c.needs.food > 0.1)) {
        fedAt = t;
        bleeding = down.flatMap((c) => c.health.injuries).filter((i) => i.tended === 0).length;
      }
    }
    expect(fedAt).toBeGreaterThan(0);
    // (Before the wounds are all seen to, not after.)
    expect(bleeding).toBeGreaterThan(0);
  });
});

describe('regions and rooms', () => {
  it('are worked out right: a closed room, its walls, and the open ground round it', () => {
    const { sim, w, x, y } = colony(4);
    for (const i of outline(w, x - 4, y + 3, x, y + 7)) {
      w.setFeature(i, featureId('woodWall'));
    }
    const inside = w.idx(x - 2, y + 5);
    const outside = w.idx(x + 4, y + 5);
    const wall = w.idx(x - 4, y + 3);
    const pass = computePassRegions(w);
    expect(pass.region[wall]).toBe(-1);
    expect(pass.region[inside]).not.toBe(pass.region[outside]);
    expect(pass.sizes[pass.region[inside]]).toBe(9);
    // Every walkable tile is in a region, and no other.
    for (let i = 0; i < w.size; i++) {
      expect(pass.region[i] >= 0).toBe(w.isPassable(i));
    }
    const rooms = computeRooms(w);
    expect(rooms.enclosed[rooms.room[inside]]).toBe(true);
    expect(rooms.enclosed[rooms.room[outside]]).toBe(false);
    expect(rooms.sizes.reduce((a, b) => a + b, 0)).toBe(rooms.room.filter((r) => r >= 0).length);
    // A wall down, and it's all one again.
    w.setFeature(w.idx(x - 2, y + 3), NONE);
    const open = computePassRegions(sim.world);
    expect(open.region[inside]).toBe(open.region[outside]);
  });
});
