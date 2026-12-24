import { World } from './world';

// Largest area that still counts as an enclosed (roofed) room.
const MAX_ROOM_SIZE = 300;

export interface PassRegions {
  // Connected walkable area id per tile, -1 if impassable.
  region: Int32Array;
  sizes: number[];
}

// Flood-fills walkable tiles into connected regions, giving O(1) reachability checks. (Redone whenever walls go
// up or rock is mined, so it's kept lean: passability read once per tile, neighbours by arithmetic.)
export function computePassRegions(world: World): PassRegions {
  const region = new Int32Array(world.size);
  for (let i = 0; i < world.size; i++) {
    region[i] = world.isPassable(i) ? UNSEEN : SHUT;
  }
  const sizes: number[] = [];
  const queue = new Int32Array(world.size);
  for (let start = 0; start < world.size; start++) {
    if (region[start] === UNSEEN) {
      sizes.push(Math.abs(flood(region, world.width, world.height, start, sizes.length, queue)));
    }
  }
  return { region, sizes };
}

// Not yet reached by any flood, and closed to them.
const UNSEEN = -2;
const SHUT = -1;

// Breadth-first from `start` over the 4-neighbours still unseen in `label`, marking each `id`; returns how many tiles
// it reached, negative if any lies on the map edge. (Plain comparisons, not callbacks: the whole map is gone over each
// time a wall falls or goes up.)
function flood(label: Int32Array, w: number, h: number, start: number, id: number, queue: Int32Array): number {
  let head = 0;
  let tail = 0;
  let edge = false;
  label[start] = id;
  queue[tail++] = start;
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    if (x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) {
      edge = true;
    }
    if (x > 0 && label[i - 1] === UNSEEN) {
      label[i - 1] = id;
      queue[tail++] = i - 1;
    }
    if (x < w - 1 && label[i + 1] === UNSEEN) {
      label[i + 1] = id;
      queue[tail++] = i + 1;
    }
    if (i >= w && label[i - w] === UNSEEN) {
      label[i - w] = id;
      queue[tail++] = i - w;
    }
    if (i < w * (h - 1) && label[i + w] === UNSEEN) {
      label[i + w] = id;
      queue[tail++] = i + w;
    }
  }
  return edge ? -tail : tail;
}

export interface Rooms {
  // Room id per tile, -1 for walls/doors/rock.
  room: Int32Array;
  // Whether each room is fully enclosed (not touching the map edge and small enough to roof).
  enclosed: boolean[];
  sizes: number[];
}

// Rooms are areas bounded by walls, doors, and natural rock.
export function computeRooms(world: World): Rooms {
  const room = new Int32Array(world.size);
  for (let i = 0; i < world.size; i++) {
    room[i] = world.blocksRoom(i) ? SHUT : UNSEEN;
  }
  const enclosed: boolean[] = [];
  const sizes: number[] = [];
  const queue = new Int32Array(world.size);
  for (let start = 0; start < world.size; start++) {
    if (room[start] !== UNSEEN) {
      continue;
    }
    const size = flood(room, world.width, world.height, start, sizes.length, queue);
    sizes.push(Math.abs(size));
    enclosed.push(size > 0 && size <= MAX_ROOM_SIZE);
  }
  return { room, enclosed, sizes };
}
