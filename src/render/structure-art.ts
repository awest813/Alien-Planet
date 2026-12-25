import { hash2 } from '../sim/rng';
import { E, N, NE, NW, S, SE, SW, W, fringeShape } from './autotile';
import { fringeDepth } from './ground-art';
import { Ctx, dot, tileNoise } from './pixels';
import { TILE } from './tileset-layout';

// Rock and walls seen from above and a little to the south: a flat top that runs on into its neighbours, and a
// face below it wherever the south side is open.

// The first row of the face.
const FACE = 9;

const ROCK_TOP = ['#46444b', '#4e4c54', '#57555d', '#625f68'];
const ROCK_FACE = ['#2c2a30', '#35333a', '#3f3d44', '#4a4750'];

export function drawRock(c: Ctx, mask: number, variant: number, iron: boolean): void {
  const open = (bit: number) => !(mask & bit);
  const face = open(S) ? FACE : TILE;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (y < face) {
        const v = tileNoise(x, y, 211, variant, 4) + (hash2(x >> 1, y, 215 + variant) - 0.5) * 0.3;
        dot(c, x, y, ROCK_TOP[v < 0.25 ? 0 : v < 0.55 ? 1 : v < 0.82 ? 2 : 3]);
      } else {
        // Upright slabs, darker toward the foot.
        const slab = hash2(x >> 1, 0, 219);
        const tone = Math.max(0, Math.min(3, Math.floor(slab * 2.4 + 1.6 - (y - FACE) / 4)));
        dot(c, x, y, ROCK_FACE[tone]);
      }
    }
  }
  if (!iron && variant === 1) {
    dot(c, 4, 5, '#3a383f', 4, 1);
    dot(c, 7, 6, '#3a383f', 1, 2);
    dot(c, 4, 6, '#6b6872', 3, 1);
  } else if (!iron && variant === 2) {
    dot(c, 9, 10, '#3a383f', 3, 1);
    dot(c, 9, 9, '#6b6872', 2, 1);
  }
  if (iron) {
    for (const [x, y, w] of [[3, 3, 4], [9, 5, 4], [5, face - 2, 3], ...(open(S) ? [[10, 11, 3]] : [[9, 12, 4]])]) {
      dot(c, x, y, '#7c4326', w, 2);
      dot(c, x, y, '#c0703c', w - 1, 1);
      dot(c, x + 1, y, '#eda768');
    }
  }
  edges(c, mask, face, '#7f7c86', '#1d1b20');
}

// The lit and shaded rims of a top, its lip over the face, and its outer corners knocked off.
function edges(c: Ctx, mask: number, face: number, light: string, dark: string, round = true): void {
  const open = (bit: number) => !(mask & bit);
  if (open(S)) {
    dot(c, 0, face - 1, light, TILE, 1);
    dot(c, 0, face, 'rgba(0,0,0,0.35)', TILE, 1);
    dot(c, 0, TILE - 1, dark, TILE, 1);
  }
  if (open(N)) {
    dot(c, 0, 0, dark, TILE, 1);
    dot(c, 0, 1, light, TILE, 1);
  }
  if (open(W)) {
    dot(c, 0, 0, dark, 1, TILE);
    dot(c, 1, open(N) ? 1 : 0, light, 1, face - (open(N) ? 1 : 0));
  }
  if (open(E)) {
    dot(c, TILE - 1, 0, dark, 1, TILE);
    dot(c, TILE - 2, open(N) ? 2 : 0, 'rgba(0,0,0,0.25)', 1, TILE);
  }
  // Inner corners, where the mass turns.
  if (!open(S) && !open(W) && open(SW)) {
    dot(c, 0, face - 1, dark);
  }
  if (!open(S) && !open(E) && open(SE)) {
    dot(c, TILE - 1, face - 1, dark);
  }
  if (!open(N) && !open(W) && open(NW)) {
    dot(c, 0, 0, dark);
  }
  if (!open(N) && !open(E) && open(NE)) {
    dot(c, TILE - 1, 0, dark);
  }
  if (!round) {
    return;
  }
  for (const [a, b, x, y, sx, sy] of [
    [N, W, 0, 0, 1, 1],
    [N, E, TILE - 1, 0, -1, 1],
    [S, W, 0, TILE - 1, 1, -1],
    [S, E, TILE - 1, TILE - 1, -1, -1],
  ]) {
    if (open(a) && open(b)) {
      c.clearRect(x, y, 1, 1);
      c.clearRect(x + sx, y, 1, 1);
      c.clearRect(x, y + sy, 1, 1);
      dot(c, x + sx, y + sy, dark);
    }
  }
}

export const WALL_KEYS = ['woodWall', 'stoneWall', 'blockWall', 'brickWall', 'windowWall', 'embrasure'] as const;
export type WallKey = (typeof WALL_KEYS)[number];

type Built = Exclude<WallKey, 'windowWall' | 'embrasure'>;

const WALLS: Record<Built, { top: string; grain: string; light: string; dark: string; face: string[] }> = {
  woodWall: {
    top: '#8a5f35',
    grain: '#7c5430',
    light: '#b98a54',
    dark: '#3c2614',
    face: ['#6d4726', '#835831', '#51341b'],
  },
  stoneWall: {
    top: '#807f86',
    grain: '#74737a',
    light: '#a9a8b0',
    dark: '#2e2d33',
    face: ['#5f5e65', '#78777f', '#403f45'],
  },
  blockWall: {
    top: '#a3a2a9',
    grain: '#97969d',
    light: '#d0cfd6',
    dark: '#3f3e44',
    face: ['#84838a', '#9b9aa2', '#5e5d64'],
  },
  brickWall: {
    top: '#a2604a',
    grain: '#935440',
    light: '#cf8f74',
    dark: '#40201a',
    face: ['#8c4a37', '#a65f48', '#c9a994'],
  },
};

// `sides`: which of the four neighbours it joins (see sidesOf).
export function drawWall(c: Ctx, wall: WallKey, sides: number): void {
  // A window is set in timber, a firing slit in blocks.
  const key: Built = wall === 'windowWall' ? 'woodWall' : wall === 'embrasure' ? 'blockWall' : wall;
  const w = WALLS[key];
  const mask =
    (sides & 1 ? N : 0) | (sides & 2 ? E : 0) | (sides & 4 ? S : 0) | (sides & 8 ? W : 0) | NE | NW | SE | SW;
  const open = !(mask & S);
  const face = open ? FACE : TILE;
  dot(c, 0, 0, w.top, TILE, TILE);
  // The top: boards along the wall's run, or capstones.
  if (key === 'woodWall') {
    const upright = mask & (N | S) && !(mask & (E | W));
    for (let k = 3; k < TILE; k += 4) {
      if (upright) {
        dot(c, k, 0, w.grain, 1, TILE);
      } else {
        dot(c, 0, k, w.grain, TILE, 1);
      }
    }
  } else {
    dot(c, 7, 0, w.grain, 1, 5);
    dot(c, 0, 5, w.grain, TILE, 1);
    dot(c, 13, 6, w.grain, 1, 5);
    dot(c, 0, 11, w.grain, TILE, 1);
    dot(c, 4, 12, w.grain, 1, 4);
  }
  if (open) {
    const [base, bright, gap] = w.face;
    dot(c, 0, FACE, base, TILE, TILE - FACE);
    if (key === 'woodWall') {
      for (const x of [0, 4, 8, 12]) {
        dot(c, x, FACE, bright, 1, TILE - FACE);
        dot(c, x + 3, FACE, gap, 1, TILE - FACE);
      }
      dot(c, 6, 12, gap);
      dot(c, 13, 13, gap);
    } else {
      // Courses, each half a block along from the last.
      const long = key === 'blockWall' ? 8 : key === 'stoneWall' ? 5.34 : 4;
      const high = key === 'brickWall' ? 2 : 3;
      for (let row = 0, y = FACE + 1; y < TILE; y += high, row++) {
        dot(c, 0, y, bright, TILE, 1);
        dot(c, 0, y + high - 1, gap, TILE, high === 2 ? 0 : 1);
        for (let x = row % 2 ? long / 2 : 0; x < TILE; x += long) {
          dot(c, Math.floor(x), y, gap, 1, high);
        }
      }
    }
  }
  edges(c, mask, face, w.light, w.dark, false);
  if (wall === 'windowWall') {
    drawPanes(c, sides);
  } else if (wall === 'embrasure') {
    drawSlit(c, sides);
  }
}

// Glass in the face where there's one to be seen, and along the top of the wall in any case, so a window shows from
// indoors too. (The run: north to south, or east to west.)
const runsNorth = (sides: number) => (sides & 5) !== 0 && (sides & 10) === 0;

function drawPanes(c: Ctx, sides: number): void {
  const glass = (x: number, y: number, w: number, h: number) => {
    dot(c, x - 1, y - 1, '#3c2614', w + 2, h + 2);
    dot(c, x, y, '#86bde2', w, h);
    dot(c, x, y, '#c9e8fa', Math.max(1, Math.floor(w / 3)), Math.max(1, Math.floor(h / 3)));
  };
  if (runsNorth(sides)) {
    glass(6, 2, 4, 5);
    glass(6, 9, 4, 5);
    return;
  }
  glass(2, 3, 5, 3);
  glass(9, 3, 5, 3);
  if (!(sides & 4)) {
    glass(2, FACE + 1, 5, 4);
    glass(9, FACE + 1, 5, 4);
  }
}

function drawSlit(c: Ctx, sides: number): void {
  if (runsNorth(sides)) {
    dot(c, 0, 6, '#5e5d64', TILE, 4);
    dot(c, 0, 7, '#17161b', TILE, 2);
    return;
  }
  dot(c, 5, 0, '#5e5d64', 6, TILE);
  dot(c, 6, 0, '#17161b', 4, TILE);
  dot(c, 6, FACE - 1, '#3a3940', 4, 1);
}

// A post, with rails out to each side where the fence goes on (see sidesOf).
export function drawFence(c: Ctx, sides: number): void {
  const rail = '#94683d';
  // (With the fence running on south, there's no foot to shade: it showed as a tick at every post.)
  if (!(sides & 4)) {
    dot(c, 3, 13, 'rgba(14,18,20,0.25)', 10, 2);
  }
  if (sides & 1) {
    dot(c, 6, 0, rail, 1, 7);
    dot(c, 9, 0, '#7a5230', 1, 7);
  }
  if (sides & 8) {
    dot(c, 0, 6, rail, 7, 2);
    dot(c, 0, 10, rail, 7, 2);
  }
  if (sides & 2) {
    dot(c, 9, 6, rail, 7, 2);
    dot(c, 9, 10, rail, 7, 2);
  }
  if (sides & 4) {
    dot(c, 6, 12, rail, 1, 4);
    dot(c, 9, 12, '#7a5230', 1, 4);
  }
  dot(c, 6, 3, '#80562f', 4, 11);
  dot(c, 6, 3, '#a87a4a', 4, 1);
  dot(c, 9, 4, '#5f3f22', 1, 10);
}

export function drawGate(c: Ctx, side: boolean): void {
  if (side) {
    // End on, in a fence that runs north to south.
    dot(c, 6, 0, '#5f3f22', 4, 4);
    dot(c, 6, 12, '#5f3f22', 4, 4);
    dot(c, 7, 4, '#b08250', 2, 8);
    dot(c, 9, 4, '#7a5230', 1, 8);
    dot(c, 7, 8, '#d9b45e', 1, 1);
    return;
  }
  dot(c, 0, 3, '#5f3f22', 2, 12);
  dot(c, 14, 3, '#5f3f22', 2, 12);
  dot(c, 2, 5, '#b08250', 12, 2);
  dot(c, 2, 11, '#b08250', 12, 2);
  for (let k = 0; k < 6; k++) {
    dot(c, 3 + k * 2, 11 - k, '#94683d', 2, 2);
  }
  dot(c, 12, 8, '#d9b45e', 1, 2);
}

// Packed earth with a worn edge wherever the road ends, the ground showing through.
export function drawRoad(c: Ctx, mask: number): void {
  const open = fringeShape(~mask & 255);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const out = fringeDepth(open, x, y);
      if (out > 2) {
        continue;
      }
      const v = hash2(x >> 1, y, 401);
      const edge = out > 0.8;
      dot(c, x, y, edge ? '#77603f' : v < 0.12 ? '#816a4a' : v > 0.86 ? '#ab9270' : v > 0.5 ? '#99805e' : '#927957');
    }
  }
  for (const [x, y] of [
    [4, 6],
    [11, 9],
    [7, 12],
  ]) {
    dot(c, x, y, '#b9aa90', 2, 1);
    dot(c, x, y + 1, '#6b5538', 2, 1);
  }
}

export const DOOR_KEYS = ['door', 'ironDoor'] as const;
type DoorKey = (typeof DOOR_KEYS)[number];

// A door in a wall running east to west shows its front; in one running north to south, its edge.
export function drawDoor(c: Ctx, key: DoorKey, side: boolean): void {
  const iron = key === 'ironDoor';
  const [frame, panel, light, dark, metal] = iron
    ? ['#35363c', '#70747e', '#9da2ad', '#4b4e57', '#d8b04a']
    : ['#4a2f18', '#96683a', '#bd8b52', '#6d4825', '#f0cc62'];
  if (side) {
    // On a worn sill as wide as the wall.
    dot(c, 0, 0, dark, TILE, TILE);
    dot(c, 0, 0, 'rgba(0,0,0,0.45)', 1, TILE);
    dot(c, TILE - 1, 0, 'rgba(0,0,0,0.45)', 1, TILE);
    dot(c, 12, 0, 'rgba(0,0,0,0.3)', 2, TILE);
    dot(c, 4, 0, frame, 8, TILE);
    dot(c, 5, 2, panel, 6, 12);
    dot(c, 5, 2, light, 1, 12);
    dot(c, 10, 2, dark, 1, 12);
    dot(c, 5, 6, dark, 6, 1);
    dot(c, 5, 10, dark, 6, 1);
    dot(c, 8, 8, metal);
    return;
  }
  dot(c, 0, 0, frame, TILE, TILE);
  dot(c, 0, 1, dark, TILE, 1);
  // The way through is recessed under the lintel.
  dot(c, 2, 3, 'rgba(0,0,0,0.5)', 12, 13);
  dot(c, 3, 4, panel, 10, 11);
  dot(c, 3, 4, light, 10, 1);
  dot(c, 3, 4, light, 1, 11);
  dot(c, 12, 5, dark, 1, 10);
  if (iron) {
    for (const y of [7, 12]) {
      dot(c, 3, y, dark, 10, 1);
      for (const x of [4, 7, 11]) {
        dot(c, x, y - 1, light);
      }
    }
  } else {
    dot(c, 6, 5, dark, 1, 10);
    dot(c, 9, 5, dark, 1, 10);
    dot(c, 3, 7, dark, 10, 1);
  }
  dot(c, 10, 10, metal, 1, 2);
}

// The shade a wall or rock face throws on the ground beside it (light comes from the north-west). `sides`: bit 1
// something tall to the north, 2 to the west, 4 to the north-west.
export function drawShade(c: Ctx, sides: number): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const fromNorth = sides & 1 ? (y < 2 ? 0.34 : y < 4 ? 0.22 : y < 5 ? 0.1 : 0) : 0;
      const fromWest = sides & 2 ? (x < 1 ? 0.3 : x < 3 ? 0.18 : x < 4 ? 0.08 : 0) : 0;
      const d = Math.max(x * 1.2, y);
      const fromCorner = sides & 4 ? (d < 2 ? 0.26 : d < 4 ? 0.14 : 0) : 0;
      const a = Math.max(fromNorth, fromWest, fromCorner);
      if (a > 0) {
        dot(c, x, y, `rgba(16,12,26,${a})`);
      }
    }
  }
}
