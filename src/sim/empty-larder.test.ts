import { describe, expect, it } from 'vitest';
import { ANIMALS, NONE, featureId, itemId } from './defs';
import { damage } from './health';
import { Simulation, START_HOUR } from './simulation';
import { HOUR, clearAround, run } from './test-helpers';
import { WORK_TYPES } from './types';
import { Designation } from './world';

// Someone starving, with nothing to eat anywhere, leaves their work to find food.

const BUSH = featureId('berryBush');

function colony(food: number) {
  const sim = Simulation.newColony(1);
  const w = sim.world;
  const { x, y } = clearAround(sim, 12);
  sim.weather = { kind: 'clear', until: Number.MAX_SAFE_INTEGER };
  sim.story.lastEventTick = Number.MAX_SAFE_INTEGER;
  sim.tick = (10 - START_HOUR) * HOUR;
  sim.syncClock();
  sim.animals.length = 0;
  for (const i of [...w.tilesWith('items')]) {
    w.pickUp(i, w.itemCount[i]);
  }
  for (const i of [...w.tilesWith('features')]) {
    if (w.feature[i] === BUSH) {
      w.setFeature(i, NONE);
    }
  }
  const c = sim.colonists[0];
  sim.colonists.slice(1).forEach((o) => (o.health.dead = true));
  c.tile = w.idx(x, y);
  c.path = [];
  c.needs = { food, rest: 1, joy: 1 };
  c.schedule.fill('W');
  for (const work of WORK_TYPES) {
    c.priorities[work] = 0;
  }
  // All they've been told to do: dig a wall of rock.
  c.priorities.mining = 1;
  for (let k = -3; k <= 3; k++) {
    const rock = w.idx(x + k, y + 3);
    w.setFeature(rock, featureId('rock'));
    w.designation[rock] = Designation.MINE;
  }
  const bush = w.idx(x, y - 9);
  return { sim, w, c, x, y, bush };
}

describe('an empty larder', () => {
  it('sends the starving from their work to the nearest berries, marked or not, and they eat', () => {
    const { sim, w, c, bush } = colony(0.02);
    w.setFeature(bush, BUSH);
    run(sim, 30);
    expect(c.job?.type).toBe('mine');
    c.needs.food = 0;
    run(sim, HOUR * 3);
    expect(w.feature[bush]).toBe(NONE);
    expect(c.needs.food).toBeGreaterThan(0.5);
    // Fed, and back to work.
    expect(c.job?.type).toBe('mine');
  });

  it('is no reason to leave work for the merely hungry, nor with food in reach', () => {
    const hungry = colony(0.12);
    hungry.w.setFeature(hungry.bush, BUSH);
    run(hungry.sim, HOUR);
    expect(hungry.c.job?.type).toBe('mine');
    expect(hungry.w.feature[hungry.bush]).toBe(BUSH);

    const stocked = colony(0);
    stocked.w.setFeature(stocked.bush, BUSH);
    stocked.w.dropItemNear(stocked.w.idx(stocked.x + 4, stocked.y), itemId('meal'), 3, 5);
    run(stocked.sim, HOUR * 2);
    expect(stocked.c.needs.food).toBeGreaterThan(0.5);
    expect(stocked.w.feature[stocked.bush]).toBe(BUSH);
  });

  it('leaves them at their work when there is nothing to be found, and unmarked animals alone', () => {
    const { sim, w, c, x, y } = colony(0);
    c.weapon = 'longbow';
    sim.animals.push({
      ...{ id: sim.nextAnimalId++, kind: 'hare', tile: w.idx(x + 6, y - 6), path: [], moveProgress: 0 },
      ...{ hp: ANIMALS.hare.hp, hunted: false, taming: false, tame: false, revengeOn: -1, cooldown: 0 },
      ...{ restUntil: 0, revengeUntil: 0 },
    });
    let mining = 0;
    for (let t = 0; t < HOUR * 2; t++) {
      sim.step();
      mining += c.job?.type === 'mine' ? 1 : 0;
      expect(c.job?.type).not.toBe('hunt');
    }
    expect(mining).toBeGreaterThan(HOUR);
    // Marked, it's fair game, though they've not been told to hunt.
    sim.animals.forEach((a) => (a.hunted = true));
    run(sim, HOUR / 2);
    expect(c.job?.type).toBe('hunt');
  });

  it("doesn't come before someone bleeding", () => {
    const { sim, w, c, x, y, bush } = colony(0);
    w.setFeature(bush, BUSH);
    const hurt = sim.colonists[1];
    hurt.health.dead = false;
    hurt.tile = w.idx(x + 3, y);
    hurt.path = [];
    hurt.needs = { food: 1, rest: 1, joy: 1 };
    damage(sim, hurt, 0.4, 'cut');
    hurt.health.downed = true;
    c.priorities.doctor = 1;
    run(sim, 60);
    expect(c.job?.type).toBe('tend');
  });
});
