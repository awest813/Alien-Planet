import { describe, expect, it } from 'vitest';
import { TOOLS } from '../game/controller';
import { artPull, titleFor } from './art';
import { FEATURES, ITEMS, JOY_KINDS, NONE, RECIPES, featureDef, featureId, itemDef, itemId, researchDef } from './defs';
import { favouritePastime } from './pastimes';
import { deserialize, serialize } from './serialize';
import { Simulation, START_HOUR, TOOLS_BONUS } from './simulation';
import { HOUR, clearAround, outline, run } from './test-helpers';
import { Colonist, WORK_TYPES } from './types';

// The loom, joinery and steel; pictures, tapestries and the rest; books, tea, baths, lawn games and the stage.

// A cleared patch at `hour` on a clear first day, everyone content and with no work to do.
function colony(seed: number, hour = 12) {
  const sim = Simulation.newColony(seed);
  const w = sim.world;
  const { x, y } = clearAround(sim, 12);
  sim.weather = { kind: 'clear', until: Number.MAX_SAFE_INTEGER };
  sim.story.lastEventTick = Number.MAX_SAFE_INTEGER;
  sim.tick = (hour - START_HOUR) * HOUR;
  sim.syncClock();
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

// Off duty, bored, and bored of walks above all.
function idle(c: Colonist, joy = 0.1) {
  c.needs.joy = joy;
  c.schedule.fill('J');
  c.recentJoy = { outdoor: 3 };
}

const recipe = (key: string) => RECIPES.find((r) => r.key === key)!;
const only = (sim: Simulation, key: string, target: number) =>
  sim.bills.forEach((b) => (b.target = b.recipe === recipe(key).id ? target : 0));

describe('the crafts', () => {
  it('hang together: a bench for every recipe, a tool for every building, a use for everything made', () => {
    for (const r of RECIPES) {
      expect(
        FEATURES.some((f) => f.workbench === r.bench && f.build),
        r.key,
      ).toBe(true);
      expect(r.research === undefined || !!researchDef(r.research), r.key).toBe(true);
    }
    for (const f of FEATURES) {
      expect(f.research === undefined || !!researchDef(f.research), f.key).toBe(true);
      // (A legendary piece is only ever someone's vision.)
      if (f.build && f.key !== 'legendarySculpture') {
        expect(
          TOOLS.some((t) => t.tool.kind === 'build' && t.tool.feature === f.id),
          f.key,
        ).toBe(true);
      }
    }
    const used = (item: number) =>
      FEATURES.some((f) => f.build?.cost.some((c) => c.item === item) || f.serves?.item === item) ||
      RECIPES.some((r) => r.ingredients.some((i) => i.item === item));
    for (const item of ITEMS.slice(itemId('hay'))) {
      expect(
        RECIPES.some((r) => r.product.item === item.id),
        item.key,
      ).toBe(true);
      const wornOrEaten = item.apparel || item.weapon || item.armor || item.nutrition > 0;
      // (Jewelry is for the traders.)
      expect(wornOrEaten || used(item.id) || item.key === 'jewelry', item.key).toBeTruthy();
    }
  });

  it('are in the order they were added: older saves number buildings and goods by it', () => {
    expect(featureDef(81).key).toBe('road');
    expect(itemDef(41).key).toBe('hay');
    expect(RECIPES[24].key).toBe('makeIronMail');
  });

  it('the loom makes more cloth of the same cotton than the crafting bench', () => {
    const { sim, place, stock } = colony(1);
    place('loom', 3, 0);
    stock('cotton', 6);
    sim.research.done.push('weaving');
    sim.colonists[0].priorities.crafting = 1;
    only(sim, 'loomCloth', 5);
    run(sim, HOUR * 4);
    expect(sim.stats.produced.cloth).toBe(5);
    expect(recipe('weaveCloth').product.count).toBeLessThan(5);
  });

  it('a tool cabinet by the bench speeds the work', () => {
    const ticks = (cabinet: boolean) => {
      const { sim, place, stock } = colony(2);
      place('craftingBench', 3, 0);
      if (cabinet) {
        place('toolCabinet', 4, 1);
      }
      stock('wood', 10);
      stock('stone', 4);
      const c = sim.colonists[0];
      c.priorities.crafting = 1;
      c.skills.crafting = 6;
      only(sim, 'makeTools', 1);
      let working = 0;
      for (let t = 0; t < HOUR * 6 && !sim.stats.produced.toolKit; t++) {
        const before = c.job?.progress ?? 0;
        sim.step();
        working += (c.job?.progress ?? 0) > before ? 1 : 0;
      }
      expect(sim.stats.produced.toolKit).toBe(1);
      return working;
    };
    expect(ticks(false) / ticks(true)).toBeCloseTo(1 + TOOLS_BONUS, 1);
  });
});

describe('works of art', () => {
  it('are painted as well as carved, from pigment, and said to be', () => {
    const { sim, w, x, y, stock } = colony(3);
    const artist = sim.colonists[0];
    artist.priorities.art = 1;
    artist.skills.artistic = 20;
    sim.research.done.push('painting');
    stock('wood', 8);
    stock('cloth', 4);
    const at = w.idx(x + 3, y);
    sim.apply({ type: 'build', feature: featureId('paintedPicture'), tiles: [at] });
    run(sim, HOUR * 3);
    // No pigment, no picture.
    expect(w.feature[at]).toBe(NONE);
    stock('pigment', 4);
    let doing = '';
    for (let t = 0; t < HOUR * 12 && w.feature[at] === NONE; t++) {
      sim.step();
      doing = artist.job?.type === 'sculpt' ? sim.describe(artist) : doing;
    }
    expect(doing).toBe('Painting framed picture');
    expect(sim.artworkAt(at)!.quality).toBeGreaterThanOrEqual(17);
    expect(sim.stats.artMediums).toEqual(['painted']);
    expect(sim.log.some((l) => l.text.includes('has painted a masterwork: framed picture'))).toBe(true);
    // An artist with no story to tell yet paints what's outside.
    sim.storyLog = [];
    expect(titleFor(sim, artist, 'painted')).toMatch(/Landscape$/);
    expect(titleFor(sim, artist)).toMatch(/Study$/);
  });

  it('give more to whoever looks at them the better they are, and fine ones stay with them', () => {
    expect(artPull(6)).toBeCloseTo(1);
    expect(artPull(18)).toBeGreaterThan(artPull(6));
    const look = (quality: number) => {
      const { sim, place } = colony(4);
      const at = place('sculptureLarge', 3, 0);
      sim.artworks.set(at, { quality, title: 'A Test', artist: 'Someone', day: 1 });
      const c = sim.colonists[0];
      idle(c);
      let ticks = 0;
      for (let t = 0; t < HOUR * 4 && !c.thoughts.some((k) => /Art|awe/.test(k.key)) && ticks < HOUR * 2; t++) {
        sim.step();
        ticks += c.job?.type === 'joy' && c.job.target === at && c.path.length === 0 ? 1 : 0;
      }
      return { gained: c.recentJoy.art ?? 0, ticks, thoughts: c.thoughts.map((t) => t.key) };
    };
    const poor = look(1);
    const fine = look(18);
    expect(fine.gained / fine.ticks).toBeGreaterThan((poor.gained / poor.ticks) * 1.5);
    expect(fine.thoughts).toContain('aweOfMasterwork');
    expect(poor.thoughts).not.toContain('movedByArt');
  });
});

describe('new pastimes', () => {
  it('reading teaches a little, and a room of books is a library', () => {
    const { sim, w, x, y, place } = colony(5);
    const shelf = place('bookshelf', 3, 0);
    const c = sim.colonists[0];
    idle(c);
    const xp = c.skillXp.research + c.skills.research * 1e6;
    run(sim, HOUR * 3);
    expect(c.recentJoy.reading ?? 0).toBeGreaterThan(0);
    expect(c.skillXp.research + c.skills.research * 1e6).toBeGreaterThan(xp);
    expect(c.thoughts.map((t) => t.key)).toContain('goodRead');
    for (const i of outline(w, x + 1, y - 2, x + 5, y + 2)) {
      w.setFeature(i, featureId('woodWall'));
    }
    w.setFeature(w.idx(x + 1, y), featureId('door'));
    expect(sim.roomAt(shelf + 1)?.role).toBe('Library');
  });

  it('lawn games want daylight, a dry sky and no roof', () => {
    const plays = (hour: number, kind: 'clear' | 'rain', roof = false) => {
      const { sim, w, place } = colony(6, hour);
      const swing = place('swing', 3, 0);
      sim.weather = { kind, until: Number.MAX_SAFE_INTEGER };
      if (roof) {
        w.setLayer('roof', swing, featureId('roof'));
      }
      const c = sim.colonists[0];
      idle(c);
      c.recentJoy = {};
      for (let t = 0; t < HOUR; t++) {
        sim.step();
        if (c.tile === swing && c.job?.target === swing) {
          return true;
        }
      }
      return false;
    };
    expect(plays(12, 'clear')).toBe(true);
    expect(plays(23, 'clear')).toBe(false);
    expect(plays(12, 'rain')).toBe(false);
    expect(plays(12, 'clear', true)).toBe(false);
  });

  it('a hot bath burns wood only while someone soaks in it, and stands empty without', () => {
    const { sim, w, place } = colony(3);
    const bath = place('hotBath', 3, 0);
    const full = w.fuel[bath];
    expect(full).toBeGreaterThan(0);
    run(sim, HOUR * 3);
    expect(w.fuel[bath]).toBe(full);
    // (Nor is it a fire to be kept in through the winter.)
    expect(sim.firewoodPerDay()).toBe(0);
    const c = sim.colonists[0];
    idle(c);
    run(sim, HOUR * 2);
    expect(w.fuel[bath]).toBeLessThan(full);
    expect(c.thoughts.map((t) => t.key)).toContain('hotSoak');
    w.fuel[bath] = 0;
    idle(c);
    for (let t = 0; t < HOUR; t++) {
      sim.step();
      expect(c.job?.target).not.toBe(bath);
    }
  });

  it('a tea table is stocked by haulers, and is worth more with tea on it', () => {
    const { sim, w, place, stock } = colony(8);
    const table = place('teaTable', 3, 0);
    expect(w.fuel[table]).toBe(0);
    stock('berryTea', 12);
    const [hauler, a, b] = sim.colonists;
    hauler.priorities.hauling = 1;
    run(sim, HOUR * 2);
    expect(w.fuel[table]).toBe(12);
    hauler.priorities.hauling = 0;
    const evening = (cups: number) => {
      w.fuel[table] = cups;
      let best = 0;
      for (const c of [a, b]) {
        idle(c);
        c.thoughts = [];
        c.job = null;
      }
      for (let t = 0; t < HOUR * 3; t++) {
        const before = a.needs.joy;
        sim.step();
        best = Math.max(best, a.job?.target === table ? a.needs.joy - before : 0);
      }
      return { best, thoughts: [...a.thoughts, ...b.thoughts].map((t) => t.key) };
    };
    const dry = evening(0);
    const laid = evening(12);
    expect(laid.best).toBeGreaterThan(dry.best * 1.3);
    expect(laid.thoughts).toContain('tookTea');
    expect(dry.thoughts).not.toContain('tookTea');
    expect(w.fuel[table]).toBeLessThan(12);
    // What's left on it is kept with the colony.
    const copy = deserialize(structuredClone(serialize(sim)));
    expect(copy.world.fuel[table]).toBeCloseTo(w.fuel[table], 3);
  });
});

describe('the stage', () => {
  const evening = (seed: number) => {
    const s = colony(seed, 18);
    const at = s.place('stage', 3, 0);
    const [player, ...others] = s.sim.colonists;
    player.skills.artistic = 12;
    for (const c of s.sim.colonists) {
      idle(c, c === player ? 0.1 : 0.3);
    }
    let t = 0;
    while (!s.sim.concert && t++ < HOUR * 4) {
      player.needs.joy = Math.min(player.needs.joy, 0.5);
      s.sim.step();
    }
    expect(s.sim.concert?.tile).toBe(at);
    return { ...s, at, others };
  };

  it('has plays put on, which people come to see, and which are not concerts', () => {
    const { sim } = evening(9);
    const player = sim.colonists[sim.concert!.player];
    expect(sim.describe(player)).toBe('Performing a play');
    expect(sim.log.some((l) => l.text.includes('is putting on a play, “'))).toBe(true);
    run(sim, HOUR * 2 + 10);
    expect(sim.stats.plays).toBe(1);
    expect(sim.stats.concerts ?? 0).toBe(0);
    expect(player.thoughts.map((t) => t.key)).toContain('gavePlay');
    const saw = sim.colonists.filter((c) => c.thoughts.some((t) => t.key === 'attendedPlay'));
    expect(saw.length).toBeGreaterThan(0);
    expect(saw[0].recentJoy.art ?? 0).toBeGreaterThan(0);
    expect(saw[0].recentJoy.music ?? 0).toBe(0);
  });

  it('counts a play under way when the game was saved as a play', () => {
    const { sim } = evening(10);
    const copy = deserialize(structuredClone(serialize(sim)));
    expect(copy.stats.plays).toBe(1);
    expect(copy.stats.concerts ?? 0).toBe(0);
  });
});

describe('choosing what to do', () => {
  // A colonist (someone's name makes the difference) who loves `kind`, or doesn't.
  const loving = (c: Colonist, kind: string, love = true) => {
    for (let k = 0; (favouritePastime(c) === kind) !== love; k++) {
      c.name = `Someone ${k}`;
    }
  };

  it('everyone has a favourite, always the same, leaning towards their passions', () => {
    const { sim } = colony(11);
    const tally = (passion: 0 | 2) => {
      const found = new Map<string, number>();
      for (let k = 0; k < 700; k++) {
        const c = { id: k, name: `Name ${k}`, passions: { ...sim.colonists[0].passions } };
        for (const key of Object.keys(c.passions) as (keyof typeof c.passions)[]) {
          c.passions[key] = 0;
        }
        c.passions.research = passion;
        const kind = favouritePastime(c);
        expect(favouritePastime({ ...c })).toBe(kind);
        found.set(kind, (found.get(kind) ?? 0) + 1);
      }
      return found;
    };
    const plain = tally(0);
    for (const kind of JOY_KINDS) {
      expect(plain.get(kind) ?? 0, kind).toBeGreaterThan(40);
    }
    expect(tally(2).get('reading')!).toBeGreaterThan(plain.get('reading')! * 2);
    const copy = deserialize(structuredClone(serialize(sim)));
    expect(copy.colonists.map(favouritePastime)).toEqual(sim.colonists.map(favouritePastime));
  });

  it('a reader goes for the books over quicker fun, gets more from them, and is glad of it', () => {
    const read = (love: boolean) => {
      const { sim, place } = colony(12);
      const shelf = place('bookshelf', 3, 0);
      place('horseshoePin', -3, 0);
      const c = sim.colonists[0];
      loving(c, 'reading', love);
      idle(c);
      let first = -1;
      for (let t = 0; t < HOUR * 3; t++) {
        sim.step();
        if (first < 0 && c.job?.type === 'joy') {
          first = c.job.target;
        }
      }
      return { books: first === shelf, glad: c.thoughts.some((k) => k.key === 'favouritePastime') };
    };
    expect(read(true)).toEqual({ books: true, glad: true });
    expect(read(false).books).toBe(false);
  });

  it('looks past a few things close by to something better across the hall', () => {
    const { sim, place } = colony(13);
    // Eight poor vases at hand (only six buildings were ever weighed up), and a billiard table beyond them.
    for (let k = 0; k < 8; k++) {
      sim.artworks.set(place('paintedVase', (k % 4) - 2, k < 4 ? 2 : -2), {
        quality: 1,
        title: 'A Test',
        artist: 'Someone',
        day: 1,
      });
    }
    const table = place('billiardTable', 8, 0);
    const [a, b] = sim.colonists;
    for (const c of [a, b]) {
      loving(c, 'gaming');
      idle(c);
    }
    let played = false;
    for (let t = 0; t < HOUR && !played; t++) {
      sim.step();
      played = a.job?.target === table || b.job?.target === table;
    }
    expect(played).toBe(true);
  });

  it('someone who can give a show goes to the stage of an evening when none has been given lately', () => {
    const chosen = (lastShow: number | undefined, skill = 12) => {
      const { sim, place } = colony(14, 18);
      const stage = place('stage', 3, 0);
      place('horseshoePin', -3, 0);
      const c = sim.colonists[0];
      c.skills.artistic = skill;
      loving(c, 'relaxing');
      idle(c);
      sim.stats.lastShow = lastShow === undefined ? undefined : sim.tick - lastShow;
      for (let t = 0; t < 40 && c.job?.type !== 'joy'; t++) {
        sim.step();
      }
      return c.job?.target === stage;
    };
    expect(chosen(undefined)).toBe(true);
    expect(chosen(HOUR * 3)).toBe(false);
    expect(chosen(undefined, 3)).toBe(false);
  });
});
