import Phaser from 'phaser';
import { TERRAIN } from '../sim/defs';
import { hash2 } from '../sim/rng';
import type { Simulation } from '../sim/simulation';
import { snowOnGround } from '../sim/weather';
import { E, FRINGE_SHAPES, N, NE, NW, S, SE, SW, W, fringeIndex } from './autotile';
import { Ctx, dot, hexRgb, tileNoise } from './pixels';
import { TERRAIN_LANDS, TERRAIN_LOOKS, TERRAIN_VARIANTS, TILE } from './tileset-layout';

// The ground: soft-toned tiles that run on from one to the next, and the ragged fringe each kind lays over the
// edge of its neighbours.

export type Land = (typeof TERRAIN_LANDS)[number];

// Four tones, dark to light, that a kind of ground is blotched in, and how marked the blotches are.
type Tones = readonly [string, string, string, string];

// Grass by the kind of land, through the seasons (spring, summer, autumn, snow).
const GRASS: Record<Land, readonly Tones[]> = {
  temperate: [
    ['#55853a', '#5e9040', '#679a46', '#72a54e'],
    ['#4f7d38', '#58883e', '#619245', '#6c9d4c'],
    ['#75793a', '#808440', '#8b8d46', '#98964e'],
    ['#c3cfd6', '#d2dce2', '#dfe7ec', '#ecf2f5'],
  ],
  tundra: [
    ['#6c7b5e', '#778668', '#829172', '#909d80'],
    ['#5f7a4c', '#6a8555', '#75905f', '#829a6b'],
    ['#7a6e4a', '#857852', '#90835b', '#9b8e66'],
    ['#c6d2da', '#d5dfe5', '#e2eaef', '#eff4f7'],
  ],
  desert: [
    ['#7f8a48', '#8a9450', '#959e59', '#a2a964'],
    ['#8f8748', '#9a9250', '#a59c59', '#b1a765'],
    ['#94804a', '#9f8a52', '#aa955b', '#b5a067'],
    ['#c9ccc2', '#d5d8cf', '#e1e3dc', '#ecede8'],
  ],
  forest: [
    ['#41702c', '#497932', '#528338', '#5c8d40'],
    ['#3a652b', '#426e30', '#4a7836', '#54823d'],
    ['#5f6530', '#6a6e36', '#75773c', '#828144'],
    ['#bccac8', '#ccd8d6', '#dae4e2', '#e8efee'],
  ],
};

const GROUND: Record<string, Tones> = {
  deepWater: ['#1c4368', '#1f4a72', '#23517b', '#285a86'],
  shallowWater: ['#357099', '#3b7aa4', '#4385af', '#4c90b9'],
  sand: ['#c6af78', '#cfb981', '#d8c38b', '#e1cd97'],
  soil: ['#634c34', '#6b533a', '#745b40', '#7d6448'],
  stoneFloor: ['#716e6c', '#7a7775', '#83807d', '#8d8a87'],
  ice: ['#b9d3e1', '#c5dce8', '#d1e5ee', '#def0f6'],
};
// Snow lying on open ground: most of it covered, the ground showing through in patches.
const SNOWED: Record<string, Tones> = {
  sand: ['#cfc4a4', '#dcd6c3', '#e4e4de', '#eef2f4'],
  soil: ['#b9b0a6', '#c8c3bc', '#d6d6d4', '#e6eaec'],
  stoneFloor: ['#acafb4', '#bcc1c6', '#cdd3d8', '#e0e7eb'],
};

// (Ground at the bottom of this list lies under what comes after it, which spreads over its edge.)
const RANK = ['deepWater', 'shallowWater', 'ice', 'stoneFloor', 'sand', 'soil', 'grass'];
const RANKS = TERRAIN.map((t) => RANK.indexOf(t.key));
export const terrainRank = (id: number): number => RANKS[id];
const isWaterKey = (key: string) => key === 'deepWater' || key === 'shallowWater';

function tonesOf(key: string, season: number, land: Land): Tones {
  return key === 'grass' ? GRASS[land][season] : (season === 3 && SNOWED[key]) || GROUND[key];
}

const SEASON_INDEX: Record<string, number> = { Spring: 0, Summer: 1, Autumn: 2, Winter: 3 };
// The season plants are in: the calendar's.
export const plantSeason = (sim: Simulation): number => SEASON_INDEX[sim.season] ?? 1;
// The ground's look: snow while snow lies on it (it settles while snow falls and melts above freezing), and
// otherwise the season's, a bare winter like late autumn. (It was white all winter, rain at 4°C and all.)
export function groundSeason(sim: Simulation): number {
  const season = plantSeason(sim);
  return snowOnGround(sim) ? 3 : season === 3 ? 2 : season;
}

// One colour for a kind of ground as it's drawn in a season and land, for the minimap.
export const groundColor = (key: string, season: number, land: Land): string => tonesOf(key, season, land)[2];

// Which of its four tones a kind of ground is at a pixel: mostly the middle two, in short strokes along the ground,
// with a few soft blotches. The blotches keep in from the tile's edge, so tiles meet without a seam, and nothing is
// the same along every edge, which read as a grid over open country.
function toneAt(key: string, x: number, y: number, variant: number): number {
  const kind = RANK.indexOf(key);
  const seed = 40 + kind * 17 + variant * 7;
  const water = isWaterKey(key);
  let v = 0.4 + (hash2(x >> 1, y, seed) - 0.5) * (water ? 0.3 : 0.62);
  for (let k = 0; k < 3; k++) {
    const rx = 2 + hash2(k, 1, seed) * 2;
    const ry = 1.2 + hash2(k, 2, seed) * 1.3;
    const cx = rx + 1 + hash2(k, 3, seed) * (TILE - 2 * rx - 2);
    const cy = ry + 1 + hash2(k, 4, seed) * (TILE - 2 * ry - 2);
    if (Math.hypot((x - cx) / rx, (y - cy) / ry) < 1) {
      v += k === 0 ? -0.2 : 0.22;
    }
  }
  return v < 0.16 ? 0 : v < 0.5 ? 1 : v < 0.8 ? 2 : 3;
}

// Ground in four looks (0 plain; 1–3 with details), for each season and land.
export function drawGround(c: Ctx, key: string, look: number, season: number, land: Land): void {
  const tones = tonesOf(key, season, land);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      dot(c, x, y, tones[toneAt(key, x, y, look)]);
    }
  }
  const variant = look % TERRAIN_LOOKS;
  const seed = 7 + look * 97;
  // Small details, kept in from the edge, placed by the variant so neighbouring tiles differ.
  const spot = (k: number) => [2 + Math.floor(hash2(look, k, seed) * 11), 3 + Math.floor(hash2(k, look, seed) * 10)];
  const snow = season === 3;
  if (key === 'grass') {
    const [dark, , , light] = tones;
    // Tufts: a few blades, dark at the foot and light at the tip.
    for (let k = 0; k < [1, 3, 2, 1][variant]; k++) {
      const [x, y] = spot(k + 1);
      if (snow) {
        dot(c, x, y - 1, '#8f9a82', 1, 2);
        dot(c, x + 2, y, '#9aa48e', 1, 1);
      } else {
        dot(c, x, y - 1, dark, 1, 2);
        dot(c, x + 1, y - 2, light, 1, 1);
        dot(c, x + 1, y - 1, dark, 1, 2);
        dot(c, x + 2, y, dark);
      }
    }
    if (variant === 2 && !snow) {
      const colors = [
        ['#f0dc7a', '#e6a0b8', '#f4f0e6'],
        ['#f0d466', '#b494d8', '#f4f0e6'],
        ['#c8743e', '#d8a044', '#b05a36'],
      ][season];
      for (const k of land === 'desert' ? [7] : [7, 8]) {
        const [x, y] = spot(k);
        dot(c, x, y, colors[k - 6]);
        dot(c, x, y + 1, dark);
      }
    }
    if (variant === 3) {
      const [x, y] = spot(9);
      dot(c, x, y, '#6f6d68', 3, 2);
      dot(c, x, y, '#a3a099', 2, 1);
      dot(c, x, y + 2, 'rgba(0,0,0,0.18)', 3, 1);
    }
  } else if (key === 'soil') {
    for (let k = 0; k < variant + 1; k++) {
      const [x, y] = spot(k + 1);
      dot(c, x, y, snow ? '#6f6252' : '#53402c', 2, 1);
      dot(c, x, y - 1, snow ? '#c6c4be' : '#8d7354');
    }
  } else if (key === 'sand' && variant > 0) {
    // Ripples left by the wind, and now and then a shell.
    const [x, y] = spot(2);
    dot(c, Math.min(x, 8), y, '#b9a26c', 5, 1);
    dot(c, Math.min(x, 8) + 1, y - 1, '#ead9a8', 5, 1);
    if (variant === 3) {
      const [sx, sy] = spot(4);
      dot(c, sx, sy, '#f4ecdc', 2, 1);
      dot(c, sx, sy + 1, '#a8925f', 2, 1);
    }
  } else if (key === 'stoneFloor' && variant > 0) {
    // Cracks and chips.
    const [x, y] = spot(5);
    dot(c, x, y, '#5d5a58', 3, 1);
    dot(c, x + 2, y + 1, '#5d5a58', 1, 2);
    dot(c, x, y + 1, '#9a9793', 2, 1);
    if (variant === 3) {
      const [gx, gy] = spot(6);
      dot(c, gx, gy, '#9a9793', 2, 1);
      dot(c, gx, gy + 1, '#5d5a58', 2, 1);
    }
  } else if (key === 'ice') {
    c.fillStyle = 'rgba(92,136,164,0.5)';
    if (variant % 2) {
      c.fillRect(2, 5, 5, 1);
      c.fillRect(7, 6, 4, 1);
      c.fillRect(11, 7, 1, 4);
    } else if (variant) {
      c.fillRect(4, 10, 6, 1);
      c.fillRect(9, 11, 1, 3);
    }
    dot(c, 3 + variant * 2, 3 + variant, 'rgba(255,255,255,0.8)', 3, 1);
  } else if (isWaterKey(key) && variant > 0) {
    // A ripple or two.
    const [x, y] = spot(3);
    dot(c, Math.min(x, 9), y, key === 'deepWater' ? 'rgba(120,170,210,0.28)' : 'rgba(190,225,240,0.4)', 4, 1);
  }
}

// ---- Fringes ----

// How far a fringe reaches in at each pixel along an edge. The same for every tile, and it ends as it began, so the
// line runs on from tile to tile.
const REACH = Array.from({ length: TILE }, (_, k) => 2.6 + 2.2 * tileNoise(k, 0, 77, 0, 4));

// How deep inside the fringe a pixel is (above 0: covered).
export function fringeDepth(mask: number, x: number, y: number): number {
  const right = TILE - 1 - x;
  const down = TILE - 1 - y;
  let depth = -Infinity;
  const near: number[] = [];
  for (const [bit, d, along] of [
    [N, y, x],
    [S, down, x],
    [W, x, y],
    [E, right, y],
  ]) {
    if (mask & bit) {
      depth = Math.max(depth, REACH[along] - d);
      near.push(d);
    }
  }
  // Where two edges meet, the corner between them is rounded.
  if (mask & (N | S) && mask & (E | W)) {
    const a = Math.min(mask & N ? y : TILE, mask & S ? down : TILE);
    const b = Math.min(mask & W ? x : TILE, mask & E ? right : TILE);
    depth = Math.max(depth, (8.5 - a - b) / 1.5);
  }
  for (const [bit, dx, dy] of [
    [NW, x, y],
    [NE, right, y],
    [SE, right, down],
    [SW, x, down],
  ]) {
    if (mask & bit) {
      depth = Math.max(depth, REACH[0] - Math.hypot(dx, dy));
    }
  }
  return depth;
}

// Each shape's depths, and each kind's tones by pixel, worked out once: a map wants several hundred pictures of
// ground meeting ground, and they're all drawn again when the season turns.
const DEPTHS: Float32Array[] = [];
const depthsOf = (shape: number): Float32Array =>
  (DEPTHS[shape] ??= Float32Array.from({ length: TILE * TILE }, (_, p) =>
    fringeDepth(FRINGE_SHAPES[shape], p % TILE, Math.floor(p / TILE)),
  ));
const FRINGE_TONES = new Map<string, Uint8Array>();
function fringeTones(key: string): Uint8Array {
  let tones = FRINGE_TONES.get(key);
  if (!tones) {
    tones = Uint8Array.from({ length: TILE * TILE }, (_, p) => toneAt(key, p % TILE, Math.floor(p / TILE), 0));
    FRINGE_TONES.set(key, tones);
  }
  return tones;
}

// Lays one kind of ground's fringe over a tile's pixels.
function paintFringe(
  data: Uint8ClampedArray,
  key: string,
  season: number,
  land: Land,
  wetBelow: boolean,
  shape: number,
) {
  const tones = tonesOf(key, season, land).map(hexRgb);
  const wet = isWaterKey(key);
  const [dr, dg, db] = tones[0];
  const depths = depthsOf(shape);
  const toneOf = fringeTones(key);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const at = y * TILE + x;
      const put = (r: number, g: number, b: number, a: number) => {
        const p = at * 4;
        data[p] += (r - data[p]) * a;
        data[p + 1] += (g - data[p + 1]) * a;
        data[p + 2] += (b - data[p + 2]) * a;
      };
      const depth = depths[at];
      if (depth > 1 || (depth > 0 && wet)) {
        const [r, g, b] = tones[toneOf[at]];
        put(r, g, b, 1);
      } else if (depth > 0) {
        // The edge itself, a shade darker than the ground it belongs to.
        put(dr * 0.84, dg * 0.84, db * 0.84, 1);
      } else if (wetBelow && !wet && depth > -1.2) {
        // Foam along the shore, then the shallows paling toward it.
        put(214, 236, 242, 0.75);
      } else if (wetBelow && !wet && depth > -3) {
        put(150, 205, 222, 0.27);
      } else if (depth > -1.2) {
        // Ground lying over ground drops a faint shadow; deep water shelves.
        put(wet ? dr : 24, wet ? dg : 20, wet ? db : 18, wet ? 0.5 : 0.17);
      }
    }
  }
}

// ---- The ground's tileset ----

export const GROUND_KEY = 'tiles-ground';
// The gap round each frame, its edge pixels copied into it (as the padded tileset in textures.ts).
export const GROUND_PAD = 2;
const STEP = TILE + GROUND_PAD;
const GROUND_COLUMNS = 64;
const GROUND_FRAMES = GROUND_COLUMNS * GROUND_COLUMNS;
const PLAIN_FRAMES = TERRAIN.length * TERRAIN_VARIANTS;

// A kind of ground creeping in over a tile, and from which sides.
export interface Fringe {
  terrain: number;
  mask: number;
}

// The ground's pictures: each kind's plain looks, then a picture for every way the map's kinds of ground meet, made
// when it's first wanted. Blended into the ground's own tiles like this, the edges cost nothing to draw; as layers of
// their own they doubled a frame on a slow graphics chip. A change of season draws the same frames afresh, so the
// tiles that use them stay as they are.
export class GroundAtlas {
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly scratch: CanvasRenderingContext2D;
  private readonly out = new ImageData(STEP, STEP);
  private readonly plain: ImageData[] = [];
  private readonly frames = new Map<string, number>();
  private readonly mixes: { terrain: number; fringes: Fringe[] }[] = [];
  private season = -1;
  private land: Land = 'temperate';
  private changed = false;

  constructor(scene: Phaser.Scene) {
    const size = GROUND_COLUMNS * STEP + GROUND_PAD;
    this.texture = scene.textures.createCanvas(GROUND_KEY, size, size)!;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TILE;
    this.scratch = canvas.getContext('2d', { willReadFrequently: true })!;
  }

  // Forgets the last map's edges.
  public clear(): void {
    this.frames.clear();
    this.mixes.length = 0;
  }

  // Draws the ground for a season (3: under snow) and land.
  public setLook(season: number, land: Land): void {
    if (season === this.season && land === this.land) {
      return;
    }
    this.season = season;
    this.land = land;
    TERRAIN.forEach((t) => {
      for (let v = 0; v < TERRAIN_VARIANTS; v++) {
        this.scratch.clearRect(0, 0, TILE, TILE);
        drawGround(this.scratch, t.key, v, season, land);
        const frame = this.plainFrame(t.id, v);
        this.plain[frame] = this.scratch.getImageData(0, 0, TILE, TILE);
        this.write(frame, this.plain[frame].data);
      }
    });
    this.mixes.forEach((_, k) => this.drawMix(k));
  }

  public plainFrame(terrain: number, variant: number): number {
    return terrain * TERRAIN_VARIANTS + variant;
  }

  // The frame for a tile with others' fringes over it, lowest first.
  public mixFrame(terrain: number, fringes: Fringe[]): number {
    const key = [terrain, ...fringes.map((f) => `${f.terrain}:${fringeIndex(f.mask)}`)].join('/');
    let frame = this.frames.get(key);
    if (frame === undefined) {
      if (PLAIN_FRAMES + this.mixes.length >= GROUND_FRAMES) {
        // (No room for more: a square edge here. A map uses a few hundred of the four thousand.)
        return this.plainFrame(terrain, 0);
      }
      this.mixes.push({ terrain, fringes });
      frame = PLAIN_FRAMES + this.mixes.length - 1;
      this.frames.set(key, frame);
      this.drawMix(this.mixes.length - 1);
    }
    return frame;
  }

  // Sends what's been drawn to the GPU, if anything has.
  public commit(): void {
    if (this.changed) {
      this.changed = false;
      this.texture.refresh();
    }
  }

  private drawMix(k: number): void {
    const { terrain, fringes } = this.mixes[k];
    const data = new Uint8ClampedArray(this.plain[this.plainFrame(terrain, 0)].data);
    for (const f of fringes) {
      const wetBelow = isWaterKey(TERRAIN[terrain].key);
      paintFringe(data, TERRAIN[f.terrain].key, this.season, this.land, wetBelow, fringeIndex(f.mask));
    }
    this.write(PLAIN_FRAMES + k, data);
  }

  // A tile's pixels into its frame, the outermost copied a pixel further out.
  private write(frame: number, data: Uint8ClampedArray): void {
    const inside = (n: number) => Math.max(0, Math.min(TILE - 1, n - 1));
    for (let y = 0; y < STEP; y++) {
      for (let x = 0; x < STEP; x++) {
        const from = (inside(y) * TILE + inside(x)) * 4;
        const to = (y * STEP + x) * 4;
        for (let ch = 0; ch < 4; ch++) {
          this.out.data[to + ch] = data[from + ch];
        }
      }
    }
    const x0 = (frame % GROUND_COLUMNS) * STEP + GROUND_PAD - 1;
    const y0 = Math.floor(frame / GROUND_COLUMNS) * STEP + GROUND_PAD - 1;
    this.texture.getContext().putImageData(this.out, x0, y0);
    this.changed = true;
  }
}
