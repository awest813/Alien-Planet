// Which of its neighbours a tile joins up with, as a mask of eight bits, and which picture that calls for: so rock
// and walls run together with a face only where they end, and one kind of ground creeps over the edge of the next.

export const N = 1;
export const NE = 2;
export const E = 4;
export const SE = 8;
export const S = 16;
export const SW = 32;
export const W = 64;
export const NW = 128;

// Each neighbour's offset and bit.
export const NEIGHBOURS: readonly (readonly [number, number, number])[] = [
  [0, -1, N],
  [1, -1, NE],
  [1, 0, E],
  [1, 1, SE],
  [0, 1, S],
  [-1, 1, SW],
  [-1, 0, W],
  [-1, -1, NW],
];

const CORNERS: readonly (readonly [number, number, number])[] = [
  [NE, N, E],
  [SE, S, E],
  [SW, S, W],
  [NW, N, W],
];

// A corner matters to a solid mass only when both sides next to it are joined (otherwise the open side hides it).
export function massShape(mask: number): number {
  let out = mask;
  for (const [corner, a, b] of CORNERS) {
    if (!(mask & a) || !(mask & b)) {
      out &= ~corner;
    }
  }
  return out;
}

// A corner matters to ground creeping in only when neither side next to it does (otherwise that side covers it).
export function fringeShape(mask: number): number {
  let out = mask;
  for (const [corner, a, b] of CORNERS) {
    if (mask & a || mask & b) {
      out &= ~corner;
    }
  }
  return out;
}

// The distinct shapes, in order, and where each mask's is in that list.
function shapes(reduce: (mask: number) => number): { list: number[]; index: Uint8Array } {
  const list = [...new Set(Array.from({ length: 256 }, (_, mask) => reduce(mask)))].sort((a, b) => a - b);
  return { list, index: Uint8Array.from({ length: 256 }, (_, mask) => list.indexOf(reduce(mask))) };
}

const mass = shapes(massShape);
const fringe = shapes(fringeShape);
export const MASS_SHAPES = mass.list;
export const FRINGE_SHAPES = fringe.list;
export const massIndex = (mask: number): number => mass.index[mask & 255];
export const fringeIndex = (mask: number): number => fringe.index[mask & 255];

// The four sides alone, packed into four bits (north, east, south, west).
export const sidesOf = (mask: number): number =>
  (mask & N ? 1 : 0) | (mask & E ? 2 : 0) | (mask & S ? 4 : 0) | (mask & W ? 8 : 0);

// The mask of the neighbours of (x, y) that pass a test; `outside` says whether the map's edge counts.
export function neighbourMask(
  x: number,
  y: number,
  width: number,
  height: number,
  joined: (tile: number) => boolean,
  outside = false,
): number {
  let mask = 0;
  for (const [dx, dy, bit] of NEIGHBOURS) {
    const nx = x + dx;
    const ny = y + dy;
    const inside = nx >= 0 && ny >= 0 && nx < width && ny < height;
    if (inside ? joined(ny * width + nx) : outside) {
      mask |= bit;
    }
  }
  return mask;
}
