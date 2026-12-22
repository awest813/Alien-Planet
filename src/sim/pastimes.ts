import { JOY_KINDS, JoyKind } from './defs';
import { hashSeed } from './rng';
import type { Colonist } from './types';

// What each colonist loves doing with an evening. It comes from who they are, so nothing is saved: the same person
// always has the same favourite, leaning towards what their passions are for.

// A favourite is worth this much more to them, and appeals this much more when they choose.
export const FAVOURITE_GAIN = 1.2;
export const FAVOURITE_PULL = 2;

type Someone = Pick<Colonist, 'id' | 'name' | 'passions'>;

// (Asked every tick of anyone's fun: kept until the passions it leans on change.)
const known = new WeakMap<Someone, { name: string; passions: number; kind: JoyKind }>();

export function favouritePastime(c: Someone): JoyKind {
  const p = c.passions;
  const passions = p.artistic + p.research * 3 + p.plants * 9 + p.animals * 27;
  const was = known.get(c);
  if (was && was.passions === passions && was.name === c.name) {
    return was.kind;
  }
  const kind = workOut(c);
  known.set(c, { name: c.name, passions, kind });
  return kind;
}

function workOut(c: Someone): JoyKind {
  const { artistic, research, plants, animals } = c.passions;
  const outdoors = Math.max(plants, animals);
  const weight = (kind: JoyKind): number => {
    switch (kind) {
      case 'art':
      case 'music':
        return 1 + artistic * 2;
      case 'reading':
        return 1 + research * 2;
      case 'outdoor':
        return 1 + outdoors;
      default:
        return 1;
    }
  };
  let left = ((hashSeed(`${c.name}/${c.id}`) % 1000) / 1000) * JOY_KINDS.reduce((sum, k) => sum + weight(k), 0);
  for (const kind of JOY_KINDS) {
    left -= weight(kind);
    if (left < 0) {
      return kind;
    }
  }
  return JOY_KINDS[0];
}
