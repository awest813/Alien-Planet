import { MASS_SHAPES } from './autotile';
import { FEATURES, ITEMS } from '../sim/defs';

// Where each piece of art sits in the generated tileset. Every section starts on a fresh row and is
// sized from the definitions, so new terrain, buildings or items never run out of room. Shared by the
// renderer (which draws the tileset) and the UI (which cuts item icons from it).

export const TILE = 16;
export const TILESET_COLUMNS = 16;

const CROPS = FEATURES.filter((f) => f.crop);
// The ground is drawn in a tileset of its own (ground-art.ts). Each terrain has four looks (plain, and three with details) in each of the four seasons, for each kind of
// land (grass is greener in a forest, paler and sparser on the tundra, dry in the desert).
// (Three versions of each, their details in other places.)
export const TERRAIN_LOOKS = 4;
export const TERRAIN_VARIANTS = TERRAIN_LOOKS * 3;
export const TERRAIN_SEASONS = 4;
export const TERRAIN_LANDS = ['temperate', 'tundra', 'desert', 'forest'] as const;
// Designations are numbered from 1; frame 0 of the section is left empty.
const DESIGNATION_FRAMES = 6;
const OVERLAY_FRAMES = 3;
const CROP_STAGES = 3;
// Dirt, blood and rubble, each in three amounts.
const FILTH_FRAMES = 9;
// Rock and iron veins: every shape of joining up (see autotile.ts), and two more looks for the solid inside.
const ROCK_FRAMES = MASS_SHAPES.length + 2;
// Walls by which of their four sides join something; doors seen from the side.
const WALL_KINDS = 6;
const DOOR_KINDS = 2;
// Trees: kinds by seasons, the foot and the crown over the tile behind.
const TREE_KIND_COUNT = 5;
const TREE_FRAMES = TREE_KIND_COUNT * TERRAIN_SEASONS;

const rowsFor = (frames: number) => Math.max(1, Math.ceil(frames / TILESET_COLUMNS));

// Lays the sections out one after another, each starting on a new row.
function layout(sections: Record<string, number>): { starts: Record<string, number>; rows: number } {
  const starts: Record<string, number> = {};
  let row = 0;
  for (const [name, frames] of Object.entries(sections)) {
    starts[name] = row * TILESET_COLUMNS;
    row += rowsFor(frames);
  }
  return { starts, rows: row };
}

const { starts, rows } = layout({
  // (Left empty: the far feature layer draws an empty tile from the first frame's corner.)
  empty: 1,
  features: FEATURES.length,
  blueprints: FEATURES.length,
  designations: DESIGNATION_FRAMES,
  items: ITEMS.length,
  overlays: OVERLAY_FRAMES,
  crops: CROPS.length * CROP_STAGES,
  filth: FILTH_FRAMES,
  rock: ROCK_FRAMES * 2,
  walls: WALL_KINDS * 16,
  doors: DOOR_KINDS,
  fences: 17,
  roads: MASS_SHAPES.length,
  trees: TREE_FRAMES,
  treeTops: TREE_FRAMES,
  shade: 8,
});

export const TILESET_ROWS = rows;

// Frame indices in the generated tileset.
export const Frames = {
  feature: (feature: number) => starts.features + feature - 1,
  blueprint: (feature: number) => starts.blueprints + feature - 1,
  designation: (designation: number) => starts.designations + designation,
  item: (item: number) => starts.items + item - 1,
  ZONE: starts.overlays,
  INDOOR: starts.overlays + 1,
  GROW_ZONE: starts.overlays + 2,
  // Three growth stages per crop.
  crop: (feature: number, growth: number) =>
    starts.crops +
    CROPS.findIndex((f) => f.id === feature) * CROP_STAGES +
    Math.min(CROP_STAGES - 1, Math.floor(growth * CROP_STAGES)),
  // `kind` and `amount` from 1 to 3 (see Filth in the sim's world).
  filth: (kind: number, amount: number) => starts.filth + (kind - 1) * 3 + amount - 1,
  // `shape`: an index into MASS_SHAPES. `variant` 1 or 2: other looks for rock joined on every side.
  rock: (iron: boolean, shape: number) => starts.rock + (iron ? ROCK_FRAMES : 0) + shape,
  rockInner: (iron: boolean, variant: number) =>
    starts.rock + (iron ? ROCK_FRAMES : 0) + MASS_SHAPES.length + variant - 1,
  // `wall`: an index into WALL_KEYS; `sides` as sidesOf gives them.
  wall: (wall: number, sides: number) => starts.walls + wall * 16 + sides,
  doorSide: (door: number) => starts.doors + door,
  // `sides`: where more fence, a gate or a wall joins on.
  fence: (sides: number) => starts.fences + sides,
  gateSide: starts.fences + 16,
  // `shape`: an index into MASS_SHAPES.
  road: (shape: number) => starts.roads + shape,
  tree: (kind: number, season: number) => starts.trees + kind * TERRAIN_SEASONS + season,
  treeTop: (kind: number, season: number) => starts.treeTops + kind * TERRAIN_SEASONS + season,
  // `sides` as drawShade takes them, from 1 to 7.
  shade: (sides: number) => starts.shade + sides,
};
