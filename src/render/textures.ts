import Phaser from 'phaser';
import { FEATURES, ITEMS, TERRAIN } from '../sim/defs';
import { hash2 } from '../sim/rng';
import { setTilesetImage } from './icons';
import {
  Frames,
  TERRAIN_LANDS,
  TERRAIN_SEASONS,
  TERRAIN_VARIANTS,
  TILE,
  TILESET_COLUMNS as COLUMNS,
  TILESET_ROWS as ROWS,
} from './tileset-layout';

export { Frames, TILE } from './tileset-layout';
export const TILESET_KEY = 'tiles';
export const TILESET_FAR_KEY = 'tiles-far';
export const TILESET_GROUND_KEY = 'tiles-ground';
// The padded copies' margin and spacing (see padded()). Equal, because Phaser's GPU tile layer steps from
// tile to tile by the margin where it means the spacing.
export const PAD_MARGIN = 2;
export const PAD_SPACING = 2;

type Ctx = CanvasRenderingContext2D;

// A copy of the tileset with a pixel of border round every tile (in the gaps the margin and spacing leave),
// the tile's own edge pixels copied outward.
function padded(scene: Phaser.Scene, key: string, src: HTMLCanvasElement, clearFirst: boolean): void {
  const step = TILE + PAD_SPACING;
  const out = scene.textures.createCanvas(key, COLUMNS * step + PAD_MARGIN, ROWS * step + PAD_MARGIN)!;
  const ctx = out.getContext();
  ctx.imageSmoothingEnabled = false;
  for (let frame = 0; frame < COLUMNS * ROWS; frame++) {
    const sx = (frame % COLUMNS) * TILE;
    const sy = Math.floor(frame / COLUMNS) * TILE;
    const dx = (frame % COLUMNS) * step + PAD_MARGIN;
    const dy = Math.floor(frame / COLUMNS) * step + PAD_MARGIN;
    ctx.drawImage(src, sx, sy, TILE, TILE, dx, dy, TILE, TILE);
    // Edges out by a pixel, then the corners.
    ctx.drawImage(src, sx, sy, TILE, 1, dx, dy - 1, TILE, 1);
    ctx.drawImage(src, sx, sy + TILE - 1, TILE, 1, dx, dy + TILE, TILE, 1);
    ctx.drawImage(src, sx, sy, 1, TILE, dx - 1, dy, 1, TILE);
    ctx.drawImage(src, sx + TILE - 1, sy, 1, TILE, dx + TILE, dy, 1, TILE);
    ctx.drawImage(src, sx, sy, 1, 1, dx - 1, dy - 1, 1, 1);
    ctx.drawImage(src, sx + TILE - 1, sy, 1, 1, dx + TILE, dy - 1, 1, 1);
    ctx.drawImage(src, sx, sy + TILE - 1, 1, 1, dx - 1, dy + TILE, 1, 1);
    ctx.drawImage(src, sx + TILE - 1, sy + TILE - 1, 1, 1, dx + TILE, dy + TILE, 1, 1);
  }
  if (clearFirst) {
    ctx.clearRect(0, 0, step, step);
  }
  out.refresh();
}

// Everything is drawn procedurally so the prototype needs no art assets.
export function createTextures(scene: Phaser.Scene): void {
  const texture = scene.textures.createCanvas(TILESET_KEY, COLUMNS * TILE, ROWS * TILE)!;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;

  const at = (frame: number, draw: (ctx: Ctx) => void) => {
    ctx.save();
    ctx.translate((frame % COLUMNS) * TILE, Math.floor(frame / COLUMNS) * TILE);
    ctx.beginPath();
    ctx.rect(0, 0, TILE, TILE);
    ctx.clip();
    draw(ctx);
    ctx.restore();
  };

  TERRAIN.forEach((t) => {
    for (let land = 0; land < TERRAIN_LANDS.length; land++) {
      for (let season = 0; season < TERRAIN_SEASONS; season++) {
        for (let v = 0; v < TERRAIN_VARIANTS; v++) {
          at(Frames.terrain(t.id, v, season, land), (c) => drawTerrain(c, t.key, v, season, TERRAIN_LANDS[land]));
        }
      }
    }
  });
  FEATURES.forEach((f) => {
    at(Frames.feature(f.id), (c) => drawFeature(c, f.key));
    at(Frames.blueprint(f.id), (c) => {
      drawFeature(c, f.key);
      // Tinted blue, but not flat: the building's own shading shows through, so a door can be told
      // from the wall beside it and a bed from a table.
      c.globalCompositeOperation = 'source-atop';
      // (A floor plan lighter, so planned walls stand out on a planned floor.)
      c.fillStyle = f.layer === 'floor' ? 'rgba(127, 208, 255, 0.45)' : 'rgba(127, 208, 255, 0.72)';
      c.fillRect(0, 0, TILE, TILE);
      c.globalCompositeOperation = 'source-over';
      if (f.blocksRoom && !f.door) {
        // A planned wall: a solid outline, like a wall's footprint.
        c.fillStyle = '#2b6c96';
        c.fillRect(0, 0, TILE, 1);
        c.fillRect(0, TILE - 1, TILE, 1);
        c.fillRect(0, 0, 1, TILE);
        c.fillRect(TILE - 1, 0, 1, TILE);
      } else if (f.layer === 'floor') {
        // A planned floor: just its corners marked.
        c.fillStyle = '#7fd0ff';
        for (const [x, y] of [
          [0, 0],
          [TILE - 3, 0],
          [0, TILE - 1],
          [TILE - 3, TILE - 1],
        ]) {
          c.fillRect(x, y, 3, 1);
        }
        for (const [x, y] of [
          [0, 0],
          [TILE - 1, 0],
          [0, TILE - 3],
          [TILE - 1, TILE - 3],
        ]) {
          c.fillRect(x, y, 1, 3);
        }
      }
      // A planned door gets a plain doorway mark, so it stands out in a row of planned walls.
      if (f.door) {
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#123a5a';
        c.fillRect(4, 2, 8, 13);
        c.fillStyle = '#7fd0ff';
        c.fillRect(5, 3, 6, 12);
        c.fillStyle = '#123a5a';
        c.fillRect(9, 8, 1, 2);
      }
    });
  });
  // (Harvest early, the yellow of ripe grain.)
  const designationColors = ['', '#ffb347', '#a8e063', '#ff7aa2', '#ff5252', '#ffe066'];
  for (let d = 1; d <= 5; d++) {
    at(Frames.designation(d), (c) => drawDesignation(c, designationColors[d], d === 4));
  }
  ITEMS.forEach((item) => at(Frames.item(item.id), (c) => drawItem(c, item.key)));
  at(Frames.ZONE, (c) => {
    c.fillStyle = 'rgba(255, 214, 92, 0.22)';
    c.fillRect(0, 0, TILE, TILE);
    c.fillStyle = 'rgba(255, 214, 92, 0.5)';
    c.fillRect(0, 0, TILE, 1);
    c.fillRect(0, 0, 1, TILE);
  });
  at(Frames.GROW_ZONE, (c) => {
    c.fillStyle = 'rgba(120, 220, 90, 0.16)';
    c.fillRect(0, 0, TILE, TILE);
    c.fillStyle = 'rgba(120, 220, 90, 0.45)';
    c.fillRect(0, 0, TILE, 1);
    c.fillRect(0, 0, 1, TILE);
  });
  FEATURES.filter((f) => f.crop).forEach((f) => {
    for (let stage = 0; stage < 3; stage++) {
      at(Frames.crop(f.id, stage / 3), (c) => drawCrop(c, f.key, stage));
    }
  });
  for (let kind = 1; kind <= 3; kind++) {
    for (let amount = 1; amount <= 3; amount++) {
      at(Frames.filth(kind, amount), (c) => drawFilth(c, kind, amount));
    }
  }
  at(Frames.INDOOR, (c) => {
    c.fillStyle = 'rgba(30, 20, 10, 0.2)';
    c.fillRect(0, 0, TILE, TILE);
  });
  texture.refresh();
  // Copies for the layers the GPU draws (the ground, and features far out), with each tile's edge copied
  // into a pixel of border round it: at a fractional zoom the GPU samples a hair past a tile's edge, and
  // without the border that's the next tile's art, a thin line across the whole map.
  padded(scene, TILESET_GROUND_KEY, texture.canvas, false);
  // The far feature layer's shader draws an empty tile from the first tile's corner: cleared in its copy,
  // so empty tiles show the ground beneath instead of a blue square.
  padded(scene, TILESET_FAR_KEY, texture.canvas, true);
  // The UI cuts item icons from the same art.
  setTilesetImage(texture.canvas.toDataURL());

  // Named frames for sprites that reuse tileset art.
  for (let frame = 0; frame < COLUMNS * ROWS; frame++) {
    texture.add(frame, 0, (frame % COLUMNS) * TILE, Math.floor(frame / COLUMNS) * TILE, TILE, TILE);
  }

  createPawnTextures(scene);
}

// Mess on the ground: smudges of dirt, splashes of blood, scattered rubble, more with each amount.
function drawFilth(c: Ctx, kind: number, amount: number): void {
  const seed = 900 + kind * 10 + amount;
  const blob = (x: number, y: number, r: number) => {
    c.beginPath();
    c.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI * 2);
    c.fill();
  };
  const spots = amount * 3;
  for (let k = 0; k < spots; k++) {
    const x = 2 + hash2(k, 1, seed) * (TILE - 4);
    const y = 2 + hash2(k, 2, seed) * (TILE - 4);
    const r = 0.8 + hash2(k, 3, seed) * (kind === 3 ? 1.2 : 1.8);
    if (kind === 1) {
      // Dark enough to show on wood and earth alike.
      c.fillStyle = k % 2 ? 'rgba(48, 36, 26, 0.6)' : 'rgba(70, 54, 38, 0.55)';
      blob(x, y, r + 0.4);
    } else if (kind === 2) {
      c.fillStyle = k % 3 ? 'rgba(130, 16, 20, 0.75)' : 'rgba(170, 30, 30, 0.65)';
      blob(x, y, r);
    } else {
      c.fillStyle = k % 2 ? '#8a8378' : '#6d675e';
      c.fillRect(Math.round(x), Math.round(y), Math.ceil(r), Math.ceil(r));
      c.fillStyle = 'rgba(30, 26, 22, 0.5)';
      c.fillRect(Math.round(x), Math.round(y) + Math.ceil(r), Math.ceil(r), 1);
    }
  }
  // Heavier blood pools in the middle.
  if (kind === 2 && amount >= 2) {
    c.fillStyle = 'rgba(120, 12, 16, 0.7)';
    blob(8, 8, amount * 1.6);
  }
}

function speckle(c: Ctx, seed: number, colors: string[], density: number): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const r = hash2(x, y, seed);
      if (r < density) {
        c.fillStyle = colors[Math.floor((r / density) * colors.length)];
        c.fillRect(x, y, 1, 1);
      }
    }
  }
}

// Ground in four looks (0 plain; 1–3 with details) through the four seasons (0 spring … 3 winter).
// Grass by the kind of land: paler and sparser on the tundra (snowed over all winter), dry in the desert,
// deep and mossy in the forest. (Spring, summer, autumn, winter.)
const LAND_GRASS: Partial<Record<(typeof TERRAIN_LANDS)[number], [string, string[], number][]>> = {
  tundra: [
    ['#7d8c6a', ['#6f7d5e', '#8e9a78', '#a6ad94'], 0.24],
    ['#6b8a50', ['#5d7a46', '#7a965c', '#9aa880'], 0.24],
    ['#8a7a52', ['#7a6a46', '#9a8a5e', '#a4505a'], 0.24],
    ['#c6d0d4', ['#d6dee2', '#e6eef2', '#b2bec4'], 0.2],
  ],
  desert: [
    ['#7e9446', ['#6e8440', '#90a454', '#a8a660'], 0.22],
    ['#9a9450', ['#8a8446', '#aaa25c', '#b8ac6a'], 0.22],
    ['#a08a4c', ['#907a44', '#b09a58', '#8a7a46'], 0.22],
    ['#8e9070', ['#80826a', '#9c9e80', '#a8a68a'], 0.2],
  ],
  forest: [
    ['#4a7a2c', ['#3e6a26', '#58893a', '#6a9a44'], 0.24],
    ['#436e2a', ['#385e24', '#507c34', '#2f5420'], 0.24],
    ['#66702e', ['#5a6228', '#767e36', '#8a6a2a'], 0.24],
    ['#7a8a74', ['#6a7a66', '#8c9a86', '#b8c4c2'], 0.18],
  ],
};

function drawTerrain(
  c: Ctx,
  key: string,
  variant: number,
  season: number,
  land: (typeof TERRAIN_LANDS)[number] = 'temperate',
): void {
  const seed = variant * 97 + season * 31 + key.length * 13;
  const winter = season === 3;
  const palettes: Record<string, [string, string[], number][]> = {
    deepWater: [['#1d4670', ['#24547f', '#2b5f8c'], 0.12]],
    shallowWater: [['#3d7bb0', ['#4a8bc0', '#5a9bd0'], 0.12]],
    sand: [['#d6c286', ['#c9b376', '#e2d199'], 0.18]],
    grass: [
      ['#5f9238', ['#527f30', '#6ea442', '#7ab24c'], 0.22],
      ['#5a8a38', ['#4e7c30', '#679a42', '#72a34a'], 0.22],
      ['#7a8a3a', ['#8a8236', '#6c7c34', '#9a8a3e'], 0.24],
      ['#8a9884', ['#96a290', '#a8b2a6', '#c8d2d4'], 0.16],
    ],
    soil: [['#5f4a2f', ['#544128', '#6c553a'], 0.25]],
    stoneFloor: [['#77746f', ['#6a6762', '#85827c'], 0.25]],
    ice: [['#cfe4ef', ['#bcd6e6', '#e6f3fa'], 0.2]],
  };
  const options = (key === 'grass' && LAND_GRASS[land]) || palettes[key];
  const [base, specks, density] = options[Math.min(season, options.length - 1)];
  c.fillStyle = base;
  c.fillRect(0, 0, TILE, TILE);
  speckle(c, seed, specks, density);
  const dot = (x: number, y: number, color: string, w = 1, h = 1) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  // Small details, placed by the variant so neighbouring tiles differ.
  const spot = (k: number) => [
    2 + Math.floor(hash2(variant, k, seed) * 11),
    2 + Math.floor(hash2(k, variant, seed) * 11),
  ];
  if (key === 'grass' && variant > 0) {
    if (variant === 1) {
      // Tufts.
      for (const k of [1, 2]) {
        const [x, y] = spot(k);
        const blade = winter ? '#9aa69a' : season === 2 ? '#6c6a2c' : '#3f6e26';
        dot(x, y, blade, 1, 2);
        dot(x + 1, y - 1, blade, 1, 3);
        dot(x + 2, y, blade, 1, 2);
      }
    } else if (variant === 2) {
      // Flowers in spring and summer, fallen leaves in autumn, snow in winter.
      const colors = [
        ['#f2d24c', '#e85a8a', '#ffffff'],
        ['#f2d24c', '#9b6bd6', '#ffffff'],
        ['#c8642e', '#d89a32', '#a8442a'],
        ['#f4f8fa', '#e6eef2', '#ffffff'],
      ][season];
      for (const k of [1, 2, 3]) {
        const [x, y] = spot(k);
        dot(x, y, colors[k - 1], winter ? 2 : 1, 1);
      }
    } else {
      // A pebble.
      const [x, y] = spot(1);
      dot(x, y, '#8a8780', 2, 2);
      dot(x, y, '#a5a29a');
    }
  }
  if (key === 'soil' && variant > 1) {
    for (const k of [1, 2, 3]) {
      const [x, y] = spot(k);
      dot(x, y, '#7a6a52');
    }
  }
  if (key === 'sand' && variant > 0) {
    // Ripples, and now and then a shell.
    dot(3, 4 + variant * 3, 'rgba(160,130,80,0.45)', 6, 1);
    if (variant === 3) {
      const [x, y] = spot(4);
      dot(x, y, '#f2ead8', 2, 1);
    }
  }
  if (key === 'stoneFloor' && variant > 1) {
    const [x, y] = spot(5);
    dot(x, y, '#5f5c58', 3, 1);
    dot(x + 2, y + 1, '#5f5c58', 1, 2);
  }
  // Frost on open ground in winter.
  if (winter && (key === 'soil' || key === 'sand' || key === 'stoneFloor')) {
    speckle(c, seed + 7, ['rgba(235,242,248,0.7)'], 0.12);
  }
  if (key === 'deepWater' || key === 'shallowWater') {
    c.fillStyle = 'rgba(255,255,255,0.18)';
    const y = 3 + variant * 3;
    c.fillRect(3, y, 4, 1);
    c.fillRect(9, ((y + 6) % 14) + 1, 4, 1);
  }
  if (key === 'ice') {
    c.fillStyle = 'rgba(80,120,150,0.35)';
    if (variant % 2) {
      c.fillRect(2, 5, 5, 1);
      c.fillRect(7, 6, 4, 1);
      c.fillRect(11, 7, 1, 4);
    } else {
      c.fillRect(4, 10, 6, 1);
      c.fillRect(9, 11, 1, 3);
    }
  }
}

function drawFeature(c: Ctx, key: string): void {
  switch (key) {
    case 'tree':
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(3, 13, 10, 2);
      c.fillStyle = '#6b4423';
      c.fillRect(7, 9, 2, 5);
      c.fillStyle = '#2f5d27';
      c.fillRect(3, 3, 10, 7);
      c.fillRect(4, 1, 8, 10);
      c.fillStyle = '#3e7a31';
      c.fillRect(4, 2, 7, 6);
      c.fillStyle = '#58a043';
      c.fillRect(5, 3, 3, 2);
      break;
    case 'berryBush':
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(3, 12, 10, 2);
      c.fillStyle = '#356b2b';
      c.fillRect(3, 6, 10, 7);
      c.fillRect(4, 5, 8, 8);
      c.fillStyle = '#4a8a3a';
      c.fillRect(5, 6, 5, 3);
      c.fillStyle = '#d43a5a';
      [
        [5, 8],
        [9, 7],
        [7, 10],
        [10, 10],
        [4, 11],
      ].forEach(([x, y]) => c.fillRect(x, y, 1, 1));
      break;
    case 'scrub':
      // A low, dry tangle of twigs: firewood in the desert.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 12, 10, 2);
      c.fillStyle = '#7a6440';
      [
        [4, 8, 1, 5],
        [6, 6, 1, 7],
        [8, 7, 1, 6],
        [10, 6, 1, 7],
        [11, 9, 1, 4],
        [5, 7, 2, 1],
        [8, 5, 3, 1],
      ].forEach(([x, y, w, h]) => c.fillRect(x, y, w, h));
      c.fillStyle = '#8a8a4a';
      [
        [5, 6],
        [7, 5],
        [9, 6],
        [11, 8],
        [4, 9],
        [10, 10],
      ].forEach(([x, y]) => c.fillRect(x, y, 2, 1));
      break;
    case 'rock':
      c.fillStyle = '#4b4a4f';
      c.fillRect(0, 0, TILE, TILE);
      speckle(c, 5, ['#55545a', '#424146', '#605f66'], 0.35);
      c.fillStyle = '#6d6c73';
      c.fillRect(0, 0, TILE, 2);
      c.fillStyle = '#38373b';
      c.fillRect(3, 6, 4, 1);
      c.fillRect(9, 11, 4, 1);
      break;
    case 'ironVein':
      // Granite shot through with rusty streaks.
      c.fillStyle = '#4b4a4f';
      c.fillRect(0, 0, TILE, TILE);
      speckle(c, 6, ['#55545a', '#424146', '#605f66'], 0.3);
      c.fillStyle = '#6d6c73';
      c.fillRect(0, 0, TILE, 2);
      c.fillStyle = '#a2582e';
      c.fillRect(2, 5, 5, 2);
      c.fillRect(6, 7, 3, 1);
      c.fillRect(9, 10, 5, 2);
      c.fillRect(4, 12, 3, 1);
      c.fillStyle = '#d27a3e';
      c.fillRect(3, 5, 2, 1);
      c.fillRect(10, 10, 2, 1);
      break;
    case 'clayBank':
      // A low mound of wet reddish clay.
      c.fillStyle = 'rgba(0,0,0,0.15)';
      c.fillRect(2, 9, 13, 5);
      c.fillStyle = '#9c5a3c';
      c.fillRect(2, 7, 12, 6);
      c.fillRect(4, 5, 8, 2);
      c.fillStyle = '#b8714f';
      c.fillRect(4, 5, 6, 1);
      c.fillRect(3, 7, 4, 1);
      c.fillStyle = '#7d4430';
      c.fillRect(8, 10, 4, 1);
      break;
    case 'brickWall':
      c.fillStyle = '#6e3a2a';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#a65a3e';
      for (let row = 0; row < 4; row++) {
        const offset = row % 2 ? 4 : 0;
        for (let x = -offset; x < TILE; x += 8) {
          c.fillRect(x + 1, row * 4 + 1, 6, 3);
        }
      }
      c.fillStyle = '#c47a58';
      c.fillRect(1, 1, 6, 1);
      c.fillRect(5, 5, 6, 1);
      break;
    case 'brickFloor':
      // Flat pavers in a basket weave, with pale mortar: plainly a floor, not a wall.
      c.fillStyle = '#cbb8a4';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#b8734f';
      for (let by = 0; by < 2; by++) {
        for (let bx = 0; bx < 2; bx++) {
          const ox = bx * 8;
          const oy = by * 8;
          if ((bx + by) % 2 === 0) {
            c.fillRect(ox + 1, oy + 1, 6, 3);
            c.fillRect(ox + 1, oy + 4, 6, 3);
          } else {
            c.fillRect(ox + 1, oy + 1, 3, 6);
            c.fillRect(ox + 4, oy + 1, 3, 6);
          }
        }
      }
      break;
    case 'millstone':
      // Two round stones, one on the other, turned by a wooden arm.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 3, 13, 12);
      c.fillStyle = '#7d7c82';
      c.beginPath();
      c.arc(8, 8, 6, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a4a3a9';
      c.beginPath();
      c.arc(8, 8, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#5c5b60';
      c.fillRect(7, 7, 2, 2);
      c.fillStyle = '#7a5434';
      c.fillRect(8, 7, 7, 2);
      break;
    case 'dryingRack':
      // A wooden frame with strips hung along it.
      c.fillStyle = '#6b4a2e';
      c.fillRect(1, 2, 2, 12);
      c.fillRect(13, 2, 2, 12);
      c.fillStyle = '#8a6040';
      c.fillRect(1, 3, 14, 1);
      c.fillRect(1, 9, 14, 1);
      c.fillStyle = '#9c4a3a';
      for (const x of [4, 7, 10]) {
        c.fillRect(x, 4, 1, 3);
        c.fillRect(x, 10, 1, 3);
      }
      break;
    case 'kiln':
      // A domed brick oven with a glowing mouth.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(1, 4, 15, 11);
      c.fillStyle = '#7a5a4a';
      c.fillRect(2, 5, 12, 9);
      c.fillRect(4, 3, 8, 2);
      c.fillStyle = '#9a7462';
      c.fillRect(4, 3, 6, 1);
      c.fillRect(2, 5, 3, 1);
      c.fillStyle = '#2a1a12';
      c.fillRect(6, 9, 4, 4);
      c.fillStyle = '#f08a3a';
      c.fillRect(7, 11, 2, 2);
      break;
    case 'mineShaft':
      // A square pit going down into the dark, framed in timber, with a winch over it.
      c.fillStyle = '#3a3428';
      c.fillRect(1, 2, 14, 13);
      c.fillStyle = '#0c0a08';
      c.fillRect(3, 5, 10, 8);
      c.fillStyle = '#1e1a14';
      c.fillRect(3, 5, 10, 2);
      c.fillStyle = '#8a5e34';
      c.fillRect(1, 3, 14, 2);
      c.fillRect(1, 13, 14, 2);
      c.fillRect(1, 3, 2, 12);
      c.fillRect(13, 3, 2, 12);
      c.fillStyle = '#b07a44';
      c.fillRect(1, 3, 14, 1);
      c.fillStyle = '#6a4626';
      c.fillRect(7, 0, 2, 4);
      c.fillStyle = '#c8c4b8';
      c.fillRect(8, 4, 1, 6);
      c.fillStyle = '#6d6c73';
      c.fillRect(7, 10, 3, 2);
      break;
    case 'smelter':
      // A tall brick furnace with a chimney and a pouring lip.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(2, 3, 13, 12);
      c.fillStyle = '#6e3a2a';
      c.fillRect(3, 4, 10, 10);
      c.fillStyle = '#a65a3e';
      c.fillRect(3, 4, 10, 1);
      c.fillRect(3, 8, 10, 1);
      c.fillStyle = '#4a4a50';
      c.fillRect(10, 0, 3, 5);
      c.fillStyle = '#2a1a12';
      c.fillRect(5, 9, 4, 3);
      c.fillStyle = '#ffb347';
      c.fillRect(6, 10, 2, 2);
      c.fillStyle = '#8a8990';
      c.fillRect(1, 11, 3, 1);
      break;
    case 'woodWall':
      c.fillStyle = '#7a4e27';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#8d5d31';
      for (let y = 1; y < TILE; y += 4) {
        c.fillRect(0, y, TILE, 2);
      }
      c.fillStyle = '#5a3818';
      c.fillRect(0, 0, TILE, 1);
      c.fillRect(0, TILE - 1, TILE, 1);
      c.fillRect(5, 3, 1, 1);
      c.fillRect(11, 11, 1, 1);
      break;
    case 'stoneWall':
      c.fillStyle = '#5c5b60';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#8a8990';
      for (let row = 0; row < 4; row++) {
        const offset = row % 2 ? 4 : 0;
        for (let x = -offset; x < TILE; x += 8) {
          c.fillRect(x + 1, row * 4 + 1, 6, 2);
        }
      }
      break;
    case 'blockWall':
      c.fillStyle = '#6f6e74';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#a3a2a9';
      for (let row = 0; row < 2; row++) {
        const offset = row % 2 ? 8 : 0;
        for (let x = -offset; x < TILE; x += 16) {
          c.fillRect(x + 1, row * 8 + 1, 14, 6);
        }
      }
      c.fillStyle = '#c4c3c9';
      c.fillRect(1, 1, 14, 1);
      c.fillRect(9, 9, 6, 1);
      c.fillRect(0, 9, 7, 1);
      break;
    case 'door':
      c.fillStyle = '#4a2f16';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#9a6a3a';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#7a5028';
      c.fillRect(7, 1, 2, 14);
      c.fillStyle = '#e8c35a';
      c.fillRect(11, 8, 1, 2);
      break;
    case 'bed':
      c.fillStyle = '#6b4423';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#eeeae0';
      c.fillRect(3, 2, 10, 3);
      c.fillStyle = '#3f6fb5';
      c.fillRect(3, 6, 10, 8);
      c.fillStyle = '#5585cc';
      c.fillRect(3, 6, 10, 2);
      break;
    case 'hospitalBed':
      // A pale metal frame, clean white sheets and a red cross.
      c.fillStyle = '#9aa3ad';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#f4f2ec';
      c.fillRect(3, 2, 10, 3);
      c.fillStyle = '#e4ecf2';
      c.fillRect(3, 6, 10, 8);
      c.fillStyle = '#d23c3c';
      c.fillRect(7, 7, 2, 6);
      c.fillRect(5, 9, 6, 2);
      break;
    case 'prisonerBed':
      // A plain iron cot with a coarse orange blanket.
      c.fillStyle = '#55565c';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#8a8b92';
      c.fillRect(2, 1, 12, 1);
      c.fillRect(2, 14, 12, 1);
      c.fillStyle = '#d8d2c4';
      c.fillRect(3, 2, 10, 3);
      c.fillStyle = '#c8682a';
      c.fillRect(3, 6, 10, 8);
      c.fillStyle = '#a4521f';
      c.fillRect(3, 9, 10, 1);
      c.fillRect(3, 12, 10, 1);
      break;
    case 'potatoPlant':
    case 'grainPlant':
    case 'cottonPlant':
    case 'healrootPlant':
    case 'poplarPlant':
      drawCrop(c, key, 2);
      break;
    case 'stove':
      c.fillStyle = '#3c3b40';
      c.fillRect(1, 2, 14, 13);
      c.fillStyle = '#6d6c73';
      c.fillRect(1, 2, 14, 2);
      c.fillStyle = '#1e1d21';
      c.fillRect(3, 6, 4, 4);
      c.fillRect(9, 6, 4, 4);
      c.fillStyle = '#ff8a3d';
      c.fillRect(4, 11, 8, 2);
      c.fillStyle = '#ffd166';
      c.fillRect(6, 11, 4, 1);
      break;
    case 'craftingBench':
      c.fillStyle = '#5a3818';
      c.fillRect(1, 9, 2, 6);
      c.fillRect(13, 9, 2, 6);
      c.fillStyle = '#9a6a3a';
      c.fillRect(0, 4, 16, 6);
      c.fillStyle = '#b8864f';
      c.fillRect(0, 4, 16, 1);
      c.fillStyle = '#9aa0a8';
      c.fillRect(3, 2, 4, 2);
      c.fillRect(10, 1, 1, 3);
      break;
    case 'stonecutterTable':
      c.fillStyle = '#5a3818';
      c.fillRect(1, 10, 2, 5);
      c.fillRect(13, 10, 2, 5);
      c.fillStyle = '#7d7c82';
      c.fillRect(0, 5, 16, 6);
      c.fillStyle = '#a3a2a9';
      c.fillRect(0, 5, 16, 1);
      c.fillRect(3, 2, 5, 3);
      c.fillStyle = '#c9ccd2';
      c.fillRect(10, 1, 2, 4);
      c.fillRect(9, 1, 4, 1);
      break;
    case 'table':
      c.fillStyle = '#5a3818';
      c.fillRect(2, 10, 2, 5);
      c.fillRect(12, 10, 2, 5);
      c.fillStyle = '#a0703c';
      c.fillRect(1, 3, 14, 8);
      c.fillStyle = '#b8864f';
      c.fillRect(1, 3, 14, 2);
      break;
    case 'chessTable': {
      // A small table with a checkered board.
      c.fillStyle = '#5a3818';
      c.fillRect(3, 11, 2, 4);
      c.fillRect(11, 11, 2, 4);
      c.fillStyle = '#8a5c30';
      c.fillRect(1, 2, 14, 10);
      for (let by = 0; by < 4; by++) {
        for (let bx = 0; bx < 4; bx++) {
          c.fillStyle = (bx + by) % 2 ? '#2a2420' : '#e8dcc0';
          c.fillRect(4 + bx * 2, 3 + by * 2, 2, 2);
        }
      }
      // Two pieces.
      c.fillStyle = '#f4f0e6';
      c.fillRect(5, 4, 1, 1);
      c.fillStyle = '#121010';
      c.fillRect(10, 9, 1, 1);
      break;
    }
    case 'cardTable':
      // A round green-baize table with cards on it.
      c.fillStyle = '#5a3818';
      c.fillRect(7, 12, 2, 3);
      c.fillStyle = '#6b4424';
      c.fillRect(2, 3, 12, 10);
      c.fillRect(3, 2, 10, 12);
      c.fillStyle = '#2f6b45';
      c.fillRect(3, 4, 10, 8);
      c.fillRect(4, 3, 8, 10);
      c.fillStyle = '#f2efe6';
      c.fillRect(5, 6, 2, 3);
      c.fillRect(9, 7, 2, 3);
      c.fillStyle = '#c0392b';
      c.fillRect(5, 7, 1, 1);
      c.fillRect(10, 8, 1, 1);
      break;
    case 'telescope':
      // A brass tube on a wooden tripod, pointing up at the sky.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 13, 10, 2);
      c.fillStyle = '#6b4424';
      c.fillRect(7, 8, 2, 6);
      c.fillRect(4, 12, 2, 2);
      c.fillRect(10, 12, 2, 2);
      c.fillRect(5, 11, 1, 1);
      c.fillRect(10, 11, 1, 1);
      c.fillStyle = '#c99a3a';
      c.fillRect(4, 6, 2, 2);
      c.fillRect(6, 5, 2, 2);
      c.fillRect(8, 4, 2, 2);
      c.fillRect(10, 3, 2, 2);
      c.fillStyle = '#e8c565';
      c.fillRect(12, 2, 2, 2);
      c.fillStyle = '#7fb3d9';
      c.fillRect(13, 2, 1, 1);
      break;
    case 'signalBeacon':
      // A lattice mast with a dish and a light at the top.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(2, 14, 12, 2);
      c.fillStyle = '#5a5a64';
      c.fillRect(3, 12, 10, 3);
      c.fillStyle = '#9a9aa6';
      c.fillRect(7, 3, 2, 10);
      c.fillRect(5, 8, 6, 1);
      c.fillRect(6, 5, 4, 1);
      c.fillStyle = '#c8ccd6';
      c.fillRect(3, 4, 4, 3);
      c.fillRect(2, 5, 1, 1);
      c.fillStyle = '#7fe0ff';
      c.fillRect(7, 1, 2, 2);
      break;
    case 'torch':
      // A wooden post with a flame on top.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(5, 14, 6, 1);
      c.fillStyle = '#5a3818';
      c.fillRect(7, 6, 2, 9);
      c.fillStyle = '#3a2414';
      c.fillRect(6, 5, 4, 2);
      c.fillStyle = '#ff7a2a';
      c.fillRect(6, 2, 4, 3);
      c.fillStyle = '#ffd166';
      c.fillRect(7, 1, 2, 3);
      c.fillStyle = '#fff4c0';
      c.fillRect(7, 3, 1, 1);
      break;
    case 'standingLamp':
      // A slim lamp with a warm shade.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(4, 14, 8, 1);
      c.fillStyle = '#4a4a52';
      c.fillRect(5, 13, 6, 2);
      c.fillRect(7, 6, 2, 8);
      c.fillStyle = '#e8d29a';
      c.fillRect(4, 2, 8, 4);
      c.fillRect(5, 1, 6, 1);
      c.fillStyle = '#fff1c8';
      c.fillRect(5, 5, 6, 1);
      break;
    case 'grave':
      // A mound of earth with a wooden marker.
      c.fillStyle = '#5b4030';
      c.fillRect(3, 6, 10, 9);
      c.fillStyle = '#6e5038';
      c.fillRect(4, 7, 8, 7);
      c.fillStyle = '#7d5c40';
      c.fillRect(5, 8, 6, 2);
      c.fillStyle = '#8a6a44';
      c.fillRect(7, 1, 2, 6);
      c.fillRect(5, 2, 6, 2);
      c.fillStyle = '#a8865a';
      c.fillRect(7, 1, 1, 6);
      break;
    case 'memorial':
      // A rounded headstone with carved lines and a flower at its foot.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(2, 13, 12, 2);
      c.fillStyle = '#8e8d93';
      c.fillRect(3, 4, 10, 10);
      c.fillRect(4, 3, 8, 1);
      c.fillRect(5, 2, 6, 1);
      c.fillStyle = '#b4b3b8';
      c.fillRect(4, 4, 8, 9);
      c.fillRect(5, 3, 6, 1);
      c.fillStyle = '#6e6d73';
      c.fillRect(6, 5, 4, 1);
      c.fillRect(5, 7, 6, 1);
      c.fillRect(5, 9, 6, 1);
      c.fillRect(6, 11, 4, 1);
      c.fillStyle = '#e85a8a';
      c.fillRect(12, 12, 2, 2);
      c.fillStyle = '#3f8a3a';
      c.fillRect(12, 14, 1, 1);
      break;
    case 'drum':
      // A hide drum on short legs.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 13, 10, 2);
      c.fillStyle = '#7a4a2a';
      c.fillRect(4, 6, 8, 7);
      c.fillStyle = '#9a6238';
      c.fillRect(4, 6, 8, 1);
      c.fillRect(4, 9, 8, 1);
      c.fillStyle = '#e6d6b0';
      c.fillRect(4, 4, 8, 2);
      c.fillRect(5, 3, 6, 1);
      c.fillStyle = '#5a3818';
      c.fillRect(5, 13, 1, 2);
      c.fillRect(10, 13, 1, 2);
      break;
    case 'lessonBoard':
      // A dark slate on a wooden easel, with a few chalk marks and a sum.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 14, 12, 1);
      c.fillStyle = '#6b4424';
      c.fillRect(3, 10, 1, 5);
      c.fillRect(12, 10, 1, 5);
      c.fillRect(7, 11, 2, 4);
      c.fillStyle = '#9a6a3a';
      c.fillRect(1, 1, 14, 11);
      c.fillStyle = '#2b3530';
      c.fillRect(2, 2, 12, 9);
      c.fillStyle = '#e8ece6';
      c.fillRect(3, 4, 3, 1);
      c.fillRect(4, 3, 1, 3);
      c.fillRect(7, 4, 2, 1);
      c.fillRect(10, 3, 3, 1);
      c.fillRect(10, 5, 3, 1);
      c.fillRect(3, 8, 8, 1);
      c.fillStyle = '#b8864f';
      c.fillRect(2, 11, 12, 1);
      break;
    case 'flute':
      // A pale wooden flute held upright on the diagonal in a little stand, finger holes showing.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#5a3818';
      c.fillRect(3, 12, 6, 2);
      c.fillRect(5, 11, 2, 1);
      for (let k = 0; k < 10; k++) {
        c.fillStyle = '#7a5a34';
        c.fillRect(4 + k, 11 - k, 2, 2);
        c.fillStyle = '#ead7a6';
        c.fillRect(4 + k, 11 - k, 1, 1);
      }
      c.fillStyle = '#3a2414';
      for (const k of [3, 5, 7]) {
        c.fillRect(5 + k, 11 - k, 1, 1);
      }
      c.fillStyle = '#c99a3a';
      c.fillRect(13, 1, 2, 2);
      break;
    case 'lute':
      // A round-backed lute propped on its stand.
      c.fillStyle = '#5a3818';
      c.fillRect(7, 12, 2, 3);
      c.fillRect(5, 14, 6, 1);
      c.fillStyle = '#a8672e';
      c.fillRect(4, 7, 8, 6);
      c.fillRect(5, 6, 6, 8);
      c.fillStyle = '#3a2414';
      c.fillRect(7, 9, 2, 2);
      c.fillStyle = '#7a4a22';
      c.fillRect(7, 1, 2, 6);
      c.fillRect(6, 1, 4, 1);
      c.fillStyle = '#e8dcc0';
      c.fillRect(7, 6, 1, 6);
      c.fillRect(8, 6, 1, 6);
      break;
    case 'harp':
      // A tall frame harp, gilded.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#c99a3a';
      c.fillRect(3, 2, 2, 12);
      c.fillRect(3, 2, 9, 2);
      c.fillRect(11, 3, 2, 3);
      c.fillRect(4, 13, 9, 2);
      c.fillStyle = '#e8c565';
      c.fillRect(3, 2, 1, 12);
      c.fillStyle = '#f2efe6';
      for (const [k, sx] of [6, 8, 9, 11].entries()) {
        c.fillRect(sx, 4 + k, 1, 9 - k);
      }
      break;
    case 'sculptureSmall':
      // A carved wooden figure on a low plinth.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 13, 10, 2);
      c.fillStyle = '#6b4a2e';
      c.fillRect(4, 11, 8, 3);
      c.fillStyle = '#a8794a';
      c.fillRect(7, 3, 2, 2);
      c.fillRect(6, 5, 4, 4);
      c.fillRect(6, 9, 1, 2);
      c.fillRect(9, 9, 1, 2);
      c.fillRect(5, 6, 1, 2);
      c.fillRect(10, 5, 1, 2);
      c.fillStyle = '#c8955e';
      c.fillRect(7, 3, 1, 1);
      c.fillRect(6, 5, 1, 3);
      break;
    case 'sculptureLarge':
      // A granite figure, arms raised, on a square plinth.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(2, 13, 12, 2);
      c.fillStyle = '#7d7c82';
      c.fillRect(3, 11, 10, 3);
      c.fillStyle = '#b4b3b8';
      c.fillRect(7, 1, 2, 2);
      c.fillRect(6, 3, 4, 5);
      c.fillRect(4, 2, 2, 1);
      c.fillRect(10, 2, 2, 1);
      c.fillRect(5, 3, 1, 2);
      c.fillRect(10, 3, 1, 2);
      c.fillRect(6, 8, 1, 3);
      c.fillRect(9, 8, 1, 3);
      c.fillStyle = '#d6d5da';
      c.fillRect(7, 1, 1, 1);
      c.fillRect(6, 3, 1, 4);
      break;
    case 'legendarySculpture':
      // A soaring figure in pale stone, wreathed in gold, on a broad stepped plinth.
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(1, 13, 14, 3);
      c.fillStyle = '#6f6e74';
      c.fillRect(1, 12, 14, 3);
      c.fillStyle = '#8f8e95';
      c.fillRect(3, 10, 10, 2);
      c.fillStyle = '#e4e2dc';
      c.fillRect(7, 0, 2, 2);
      c.fillRect(6, 2, 4, 5);
      c.fillRect(3, 1, 3, 1);
      c.fillRect(10, 1, 3, 1);
      c.fillRect(5, 7, 2, 3);
      c.fillRect(9, 7, 2, 3);
      c.fillStyle = '#e8b93a';
      c.fillRect(6, 4, 4, 1);
      c.fillRect(2, 0, 1, 2);
      c.fillRect(13, 0, 1, 2);
      c.fillRect(3, 10, 10, 1);
      c.fillStyle = '#fff1a8';
      c.fillRect(7, 4, 1, 1);
      break;
    case 'sculptureGrand':
      // Granite with silver inlay on a stepped base.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(1, 13, 14, 2);
      c.fillStyle = '#6e6d73';
      c.fillRect(2, 12, 12, 2);
      c.fillStyle = '#8f8e94';
      c.fillRect(3, 10, 10, 2);
      c.fillStyle = '#c4c3c8';
      c.fillRect(6, 2, 4, 8);
      c.fillRect(5, 4, 6, 4);
      c.fillRect(7, 0, 2, 2);
      c.fillStyle = '#e8edf2';
      c.fillRect(7, 4, 2, 4);
      c.fillRect(6, 2, 1, 1);
      c.fillRect(9, 2, 1, 1);
      c.fillStyle = '#ffffff';
      c.fillRect(7, 5, 1, 1);
      break;
    case 'flowerPot':
      // A clay pot of flowers.
      c.fillStyle = '#9a4f2e';
      c.fillRect(5, 10, 6, 5);
      c.fillStyle = '#b8643c';
      c.fillRect(4, 9, 8, 2);
      c.fillStyle = '#3f8a3a';
      c.fillRect(7, 5, 1, 4);
      c.fillRect(5, 6, 1, 3);
      c.fillRect(10, 6, 1, 3);
      c.fillStyle = '#e85a8a';
      c.fillRect(6, 3, 3, 2);
      c.fillStyle = '#f2c94c';
      c.fillRect(4, 5, 2, 2);
      c.fillStyle = '#9b6bd6';
      c.fillRect(10, 4, 2, 2);
      break;
    case 'banner':
      // A pole with a hanging cloth banner.
      c.fillStyle = '#5a3818';
      c.fillRect(7, 1, 2, 14);
      c.fillRect(4, 1, 8, 1);
      c.fillStyle = '#2f5fa8';
      c.fillRect(4, 2, 8, 9);
      c.fillRect(5, 11, 2, 2);
      c.fillRect(9, 11, 2, 2);
      c.fillStyle = '#f2c94c';
      c.fillRect(7, 4, 2, 2);
      c.fillRect(6, 6, 4, 1);
      break;
    case 'loom':
      // A tall wooden frame strung with warp threads, a band of blue cloth growing at the foot.
      c.fillStyle = '#5a3818';
      c.fillRect(1, 1, 2, 14);
      c.fillRect(13, 1, 2, 14);
      c.fillStyle = '#9a6a3a';
      c.fillRect(1, 1, 14, 2);
      c.fillRect(1, 13, 14, 2);
      c.fillStyle = '#e8e0cc';
      c.fillRect(4, 3, 1, 7);
      c.fillRect(6, 3, 1, 7);
      c.fillRect(8, 3, 1, 7);
      c.fillRect(10, 3, 1, 7);
      c.fillRect(12, 3, 1, 7);
      c.fillStyle = '#5c86b8';
      c.fillRect(3, 9, 10, 4);
      c.fillStyle = '#7aa3d4';
      c.fillRect(3, 10, 10, 1);
      c.fillStyle = '#b8864f';
      c.fillRect(2, 7, 12, 1);
      break;
    case 'toolCabinet':
      // An open cupboard with a saw, a hammer and pincers on their hooks, and drawers beneath.
      c.fillStyle = '#5c3d22';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#8a5c30';
      c.fillRect(2, 2, 12, 7);
      c.fillStyle = '#c4c8d0';
      c.fillRect(3, 3, 2, 5);
      c.fillRect(9, 3, 1, 3);
      c.fillRect(11, 3, 1, 3);
      c.fillStyle = '#7a5434';
      c.fillRect(7, 4, 1, 4);
      c.fillStyle = '#9aa0a8';
      c.fillRect(6, 3, 3, 2);
      c.fillRect(10, 6, 1, 2);
      c.fillStyle = '#9a6a3a';
      c.fillRect(2, 10, 12, 2);
      c.fillRect(2, 13, 12, 1);
      c.fillStyle = '#e8c35a';
      c.fillRect(7, 10, 2, 1);
      c.fillRect(7, 13, 2, 1);
      break;
    case 'storageRack':
      // Iron uprights and five close boards.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 2, 13, 13);
      c.fillStyle = '#4a4c52';
      c.fillRect(1, 0, 2, 16);
      c.fillRect(13, 0, 2, 16);
      c.fillStyle = '#9a6b3e';
      c.fillRect(1, 1, 14, 2);
      c.fillRect(1, 4, 14, 2);
      c.fillRect(1, 7, 14, 2);
      c.fillRect(1, 10, 14, 2);
      c.fillRect(1, 13, 14, 2);
      c.fillStyle = '#b8854f';
      c.fillRect(1, 1, 14, 1);
      c.fillRect(1, 4, 14, 1);
      c.fillRect(1, 7, 14, 1);
      c.fillRect(1, 10, 14, 1);
      c.fillRect(1, 13, 14, 1);
      c.fillStyle = '#a4a8b0';
      c.fillRect(1, 1, 1, 1);
      c.fillRect(14, 1, 1, 1);
      c.fillRect(1, 13, 1, 1);
      c.fillRect(14, 13, 1, 1);
      break;
    case 'dresser':
      // A chest of drawers with brass knobs, an oval mirror over it.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(1, 14, 14, 1);
      c.fillStyle = '#c99a3a';
      c.fillRect(5, 0, 6, 6);
      c.fillStyle = '#bfe0ff';
      c.fillRect(6, 1, 4, 4);
      c.fillStyle = '#e8f4ff';
      c.fillRect(6, 1, 2, 1);
      c.fillStyle = '#6b4023';
      c.fillRect(1, 6, 14, 8);
      c.fillStyle = '#8f5a32';
      c.fillRect(2, 7, 12, 2);
      c.fillRect(2, 10, 12, 3);
      c.fillStyle = '#a8713f';
      c.fillRect(1, 6, 14, 1);
      c.fillStyle = '#e8c35a';
      c.fillRect(4, 8, 1, 1);
      c.fillRect(11, 8, 1, 1);
      c.fillRect(4, 11, 1, 1);
      c.fillRect(11, 11, 1, 1);
      break;
    case 'posterBed':
      // Carved posts at the corners, a canopy rail and a deep green cover edged with gold.
      c.fillStyle = '#4a2f16';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#f4f1e8';
      c.fillRect(3, 2, 10, 3);
      c.fillStyle = '#2f6b45';
      c.fillRect(3, 6, 10, 8);
      c.fillStyle = '#4a8f62';
      c.fillRect(3, 6, 10, 2);
      c.fillStyle = '#e8c35a';
      c.fillRect(3, 8, 10, 1);
      c.fillRect(3, 13, 10, 1);
      c.fillStyle = '#a8713f';
      c.fillRect(0, 0, 3, 3);
      c.fillRect(13, 0, 3, 3);
      c.fillRect(0, 13, 3, 3);
      c.fillRect(13, 13, 3, 3);
      c.fillStyle = '#d9b07a';
      c.fillRect(1, 1, 1, 1);
      c.fillRect(14, 1, 1, 1);
      c.fillRect(1, 14, 1, 1);
      c.fillRect(14, 14, 1, 1);
      break;
    case 'ironDoor':
      // A dark plank door under three iron straps.
      c.fillStyle = '#2f2a28';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#7a5028';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#5a3818';
      c.fillRect(5, 1, 1, 14);
      c.fillRect(9, 1, 1, 14);
      c.fillStyle = '#6a6e76';
      c.fillRect(2, 3, 12, 2);
      c.fillRect(2, 7, 12, 2);
      c.fillRect(2, 11, 12, 2);
      c.fillStyle = '#a4a8b0';
      c.fillRect(3, 3, 1, 1);
      c.fillRect(12, 3, 1, 1);
      c.fillRect(3, 7, 1, 1);
      c.fillRect(3, 11, 1, 1);
      c.fillRect(12, 11, 1, 1);
      c.fillStyle = '#e8c35a';
      c.fillRect(11, 8, 2, 2);
      break;
    case 'masonryHeater':
      // A tall brick stove with a small iron door and the fire behind it.
      c.fillStyle = '#8a4430';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#c06a4a';
      c.fillRect(2, 2, 5, 2);
      c.fillRect(8, 2, 6, 2);
      c.fillRect(2, 5, 3, 2);
      c.fillRect(11, 5, 3, 2);
      c.fillRect(2, 8, 2, 2);
      c.fillRect(12, 8, 2, 2);
      c.fillRect(2, 11, 3, 2);
      c.fillRect(11, 11, 3, 2);
      c.fillStyle = '#d8b48c';
      c.fillRect(1, 1, 14, 1);
      c.fillStyle = '#3a3c42';
      c.fillRect(5, 6, 6, 7);
      c.fillStyle = '#ff8a3d';
      c.fillRect(6, 8, 4, 4);
      c.fillStyle = '#ffd166';
      c.fillRect(7, 9, 2, 3);
      c.fillStyle = '#6a6e76';
      c.fillRect(5, 6, 6, 1);
      break;
    case 'brazier':
      // An iron basket of burning wood on three legs.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#3a3c42';
      c.fillRect(4, 10, 1, 5);
      c.fillRect(11, 10, 1, 5);
      c.fillRect(7, 11, 2, 3);
      c.fillStyle = '#5a5e66';
      c.fillRect(3, 7, 10, 4);
      c.fillStyle = '#2a2c30';
      c.fillRect(5, 8, 1, 2);
      c.fillRect(8, 8, 1, 2);
      c.fillRect(11, 8, 1, 2);
      c.fillStyle = '#ff7a2a';
      c.fillRect(4, 4, 8, 3);
      c.fillRect(6, 2, 4, 2);
      c.fillStyle = '#ffd166';
      c.fillRect(6, 4, 4, 3);
      c.fillRect(7, 3, 1, 1);
      c.fillStyle = '#fff4c0';
      c.fillRect(7, 5, 2, 2);
      break;
    case 'windowWall':
      // A leaded window in a wooden frame, the sky in its panes.
      c.fillStyle = '#6b4423';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#8d5d31';
      c.fillRect(0, 0, 16, 1);
      c.fillRect(0, 0, 1, 16);
      c.fillStyle = '#8fc3e8';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#c8e6fa';
      c.fillRect(3, 3, 3, 3);
      c.fillRect(9, 3, 2, 3);
      c.fillRect(3, 9, 2, 3);
      c.fillRect(9, 9, 3, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(3, 3, 1, 2);
      c.fillRect(9, 9, 1, 1);
      c.fillStyle = '#4a5a6a';
      c.fillRect(7, 2, 2, 12);
      c.fillRect(2, 7, 12, 2);
      break;
    case 'mosaicFloor':
      // Small tiles in rings of colour round a blue middle.
      c.fillStyle = '#cbbd9a';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#b5563c';
      c.fillRect(1, 1, 14, 1);
      c.fillRect(1, 14, 14, 1);
      c.fillRect(1, 1, 1, 14);
      c.fillRect(14, 1, 1, 14);
      c.fillStyle = '#d8b04a';
      c.fillRect(4, 4, 8, 1);
      c.fillRect(4, 11, 8, 1);
      c.fillRect(4, 4, 1, 8);
      c.fillRect(11, 4, 1, 8);
      c.fillStyle = '#3f6fa8';
      c.fillRect(6, 6, 4, 4);
      c.fillStyle = '#8fc3e8';
      c.fillRect(7, 7, 2, 2);
      c.fillStyle = '#a89a78';
      c.fillRect(3, 0, 1, 16);
      c.fillRect(7, 0, 1, 1);
      c.fillRect(12, 0, 1, 16);
      c.fillRect(0, 3, 16, 1);
      c.fillRect(0, 12, 16, 1);
      break;
    case 'flowerBed':
      // A tended patch, edged with a low board, in mixed flower.
      c.fillStyle = '#5b4030';
      c.fillRect(1, 2, 14, 12);
      c.fillStyle = '#7a5434';
      c.fillRect(1, 2, 14, 1);
      c.fillRect(1, 13, 14, 1);
      c.fillStyle = '#3f8a3a';
      c.fillRect(2, 5, 2, 2);
      c.fillRect(5, 4, 2, 2);
      c.fillRect(8, 6, 2, 2);
      c.fillRect(11, 4, 2, 2);
      c.fillRect(3, 9, 2, 2);
      c.fillRect(7, 10, 2, 2);
      c.fillRect(11, 9, 2, 2);
      c.fillStyle = '#e85a8a';
      c.fillRect(2, 4, 2, 2);
      c.fillRect(8, 5, 2, 2);
      c.fillRect(11, 8, 2, 2);
      c.fillStyle = '#f2c94c';
      c.fillRect(5, 3, 2, 2);
      c.fillRect(7, 9, 2, 2);
      c.fillStyle = '#9b6bd6';
      c.fillRect(11, 3, 2, 2);
      c.fillRect(3, 8, 2, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(5, 3, 1, 1);
      c.fillRect(8, 5, 1, 1);
      c.fillRect(3, 8, 1, 1);
      break;
    case 'paintedPicture':
      // A gilt frame on a stand: hills, water and a low sun.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#5a3818';
      c.fillRect(4, 12, 1, 3);
      c.fillRect(11, 12, 1, 3);
      c.fillStyle = '#b8862e';
      c.fillRect(1, 1, 14, 12);
      c.fillStyle = '#e8c565';
      c.fillRect(1, 1, 14, 1);
      c.fillRect(1, 1, 1, 12);
      c.fillStyle = '#9fd0ea';
      c.fillRect(3, 3, 10, 4);
      c.fillStyle = '#f2b04a';
      c.fillRect(9, 4, 2, 2);
      c.fillStyle = '#4f8a4a';
      c.fillRect(3, 6, 5, 3);
      c.fillRect(8, 7, 5, 2);
      c.fillStyle = '#2f6b45';
      c.fillRect(3, 6, 3, 1);
      c.fillStyle = '#3f7fc4';
      c.fillRect(3, 9, 10, 2);
      c.fillStyle = '#bfe0ff';
      c.fillRect(5, 9, 3, 1);
      break;
    case 'paintedVase':
      // A tall pale vase with a band of blue and rust figures, on a small stand.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(4, 14, 8, 1);
      c.fillStyle = '#6b4424';
      c.fillRect(4, 13, 8, 2);
      c.fillStyle = '#e8dcc0';
      c.fillRect(5, 5, 6, 8);
      c.fillRect(4, 6, 8, 5);
      c.fillRect(6, 2, 4, 3);
      c.fillRect(5, 1, 6, 1);
      c.fillStyle = '#c9b890';
      c.fillRect(10, 5, 1, 8);
      c.fillRect(11, 6, 1, 5);
      c.fillStyle = '#3f6fa8';
      c.fillRect(4, 7, 8, 1);
      c.fillRect(4, 10, 8, 1);
      c.fillStyle = '#b5563c';
      c.fillRect(5, 8, 1, 2);
      c.fillRect(7, 8, 1, 2);
      c.fillRect(9, 8, 1, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(5, 5, 1, 2);
      break;
    case 'tapestry':
      // Woven cloth hung from a rail: a white deer among trees, a fringe below.
      c.fillStyle = '#5a3818';
      c.fillRect(0, 1, 16, 2);
      c.fillStyle = '#e8c35a';
      c.fillRect(0, 1, 1, 2);
      c.fillRect(15, 1, 1, 2);
      c.fillStyle = '#8a2e3a';
      c.fillRect(1, 3, 14, 10);
      c.fillStyle = '#2f5a3f';
      c.fillRect(2, 4, 12, 8);
      c.fillStyle = '#4a8f62';
      c.fillRect(3, 5, 2, 4);
      c.fillRect(11, 5, 2, 4);
      c.fillStyle = '#f0e8d4';
      c.fillRect(6, 7, 4, 2);
      c.fillRect(9, 5, 2, 2);
      c.fillRect(6, 9, 1, 2);
      c.fillRect(9, 9, 1, 2);
      c.fillStyle = '#e8c35a';
      c.fillRect(1, 12, 14, 1);
      c.fillRect(9, 4, 1, 1);
      c.fillRect(11, 4, 1, 1);
      c.fillStyle = '#c9a45a';
      c.fillRect(1, 13, 1, 2);
      c.fillRect(3, 13, 1, 2);
      c.fillRect(5, 13, 1, 2);
      c.fillRect(7, 13, 1, 2);
      c.fillRect(9, 13, 1, 2);
      c.fillRect(11, 13, 1, 2);
      c.fillRect(13, 13, 1, 2);
      break;
    case 'ironFigure':
      // A leaping horse in black iron, on a riveted base.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 13, 12, 2);
      c.fillStyle = '#4a4c52';
      c.fillRect(3, 12, 10, 2);
      c.fillStyle = '#7a7e86';
      c.fillRect(3, 12, 10, 1);
      c.fillStyle = '#2e3036';
      c.fillRect(4, 6, 7, 3);
      c.fillRect(10, 3, 2, 4);
      c.fillRect(11, 2, 3, 2);
      c.fillRect(4, 9, 1, 3);
      c.fillRect(6, 9, 1, 2);
      c.fillRect(9, 8, 1, 3);
      c.fillRect(11, 7, 2, 1);
      c.fillRect(2, 5, 2, 1);
      c.fillRect(1, 6, 1, 3);
      c.fillStyle = '#6a6e76';
      c.fillRect(4, 6, 6, 1);
      c.fillRect(10, 3, 1, 2);
      c.fillRect(11, 2, 2, 1);
      c.fillStyle = '#c06a3a';
      c.fillRect(13, 2, 1, 1);
      break;
    case 'stainedGlass':
      // A tall leaded panel, its glass in a sunburst of colours.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 14, 12, 1);
      c.fillStyle = '#3a3c42';
      c.fillRect(2, 1, 12, 14);
      c.fillRect(4, 0, 8, 1);
      c.fillStyle = '#e85a5a';
      c.fillRect(3, 2, 3, 4);
      c.fillRect(10, 9, 3, 4);
      c.fillStyle = '#4a7fe0';
      c.fillRect(10, 2, 3, 4);
      c.fillRect(3, 9, 3, 4);
      c.fillStyle = '#8a5ad0';
      c.fillRect(3, 7, 3, 1);
      c.fillRect(10, 7, 3, 1);
      c.fillStyle = '#3fa86a';
      c.fillRect(7, 2, 2, 3);
      c.fillRect(7, 10, 2, 3);
      c.fillStyle = '#ffd166';
      c.fillRect(6, 6, 4, 3);
      c.fillStyle = '#fff4c0';
      c.fillRect(7, 7, 2, 1);
      c.fillStyle = '#ffffff';
      c.fillRect(3, 2, 1, 1);
      c.fillRect(10, 2, 1, 1);
      break;
    case 'easel':
      // A canvas on a tripod, hills and a tree begun on it in charcoal.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#7a5434';
      c.fillRect(3, 11, 1, 4);
      c.fillRect(12, 11, 1, 4);
      c.fillRect(7, 0, 2, 15);
      c.fillStyle = '#f4f0e4';
      c.fillRect(3, 2, 10, 9);
      c.fillStyle = '#9a6a3a';
      c.fillRect(2, 11, 12, 1);
      c.fillStyle = '#8a8688';
      c.fillRect(3, 8, 3, 1);
      c.fillRect(6, 7, 3, 1);
      c.fillRect(9, 8, 4, 1);
      c.fillStyle = '#4a4648';
      c.fillRect(5, 4, 1, 4);
      c.fillRect(4, 4, 3, 2);
      c.fillRect(3, 9, 6, 1);
      c.fillStyle = '#b5563c';
      c.fillRect(12, 10, 2, 1);
      break;
    case 'teaTable':
      // A round table with a pale cloth, a rust-coloured pot and four cups.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#5a3818';
      c.fillRect(4, 12, 2, 2);
      c.fillRect(10, 12, 2, 2);
      c.fillStyle = '#d8ccb0';
      c.fillRect(2, 3, 12, 9);
      c.fillRect(3, 2, 10, 11);
      c.fillStyle = '#f4f0e4';
      c.fillRect(3, 3, 10, 9);
      c.fillStyle = '#a8583a';
      c.fillRect(6, 5, 4, 4);
      c.fillRect(10, 6, 1, 1);
      c.fillRect(5, 6, 1, 2);
      c.fillStyle = '#d98a68';
      c.fillRect(6, 5, 2, 1);
      c.fillRect(7, 4, 2, 1);
      c.fillStyle = '#3f6fa8';
      c.fillRect(3, 4, 2, 2);
      c.fillRect(11, 4, 2, 2);
      c.fillRect(3, 9, 2, 2);
      c.fillRect(11, 9, 2, 2);
      c.fillStyle = '#c98a4a';
      c.fillRect(3, 4, 1, 1);
      c.fillRect(11, 4, 1, 1);
      c.fillRect(3, 9, 1, 1);
      c.fillRect(11, 9, 1, 1);
      break;
    case 'billiardTable':
      // Green cloth in a dark frame, pockets at the corners, balls and a cue.
      c.fillStyle = '#4a2f16';
      c.fillRect(0, 2, 16, 12);
      c.fillStyle = '#7a4e27';
      c.fillRect(0, 2, 16, 1);
      c.fillStyle = '#2f8a55';
      c.fillRect(2, 4, 12, 8);
      c.fillStyle = '#3fa86a';
      c.fillRect(2, 4, 12, 1);
      c.fillStyle = '#15110e';
      c.fillRect(1, 3, 2, 2);
      c.fillRect(13, 3, 2, 2);
      c.fillRect(1, 11, 2, 2);
      c.fillRect(13, 11, 2, 2);
      c.fillStyle = '#f4f0e4';
      c.fillRect(5, 8, 1, 1);
      c.fillStyle = '#d23c3c';
      c.fillRect(9, 6, 1, 1);
      c.fillStyle = '#f2c94c';
      c.fillRect(11, 7, 1, 1);
      c.fillStyle = '#3b6aa3';
      c.fillRect(10, 9, 1, 1);
      c.fillStyle = '#d9b07a';
      c.fillRect(3, 10, 1, 1);
      c.fillRect(4, 9, 1, 1);
      break;
    case 'skittles':
      // Nine-pins on a strip of mown lawn, the ball on its way to them.
      c.fillStyle = '#7fae52';
      c.fillRect(2, 1, 12, 14);
      c.fillStyle = '#97c465';
      c.fillRect(5, 1, 3, 14);
      c.fillRect(11, 1, 3, 14);
      c.fillStyle = '#5f8a3a';
      c.fillRect(2, 14, 12, 1);
      c.fillStyle = '#f8f0dc';
      c.fillRect(4, 2, 2, 5);
      c.fillRect(7, 2, 2, 5);
      c.fillRect(10, 2, 2, 5);
      c.fillStyle = '#c9b890';
      c.fillRect(4, 6, 2, 1);
      c.fillRect(7, 6, 2, 1);
      c.fillRect(10, 6, 2, 1);
      c.fillStyle = '#c0392b';
      c.fillRect(4, 3, 2, 1);
      c.fillRect(7, 3, 2, 1);
      c.fillRect(10, 3, 2, 1);
      c.fillStyle = '#3a2414';
      c.fillRect(7, 10, 3, 3);
      c.fillStyle = '#8a5c30';
      c.fillRect(7, 10, 1, 1);
      break;
    case 'swing':
      // A seat hung on ropes from a wooden frame.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#7a5434';
      c.fillRect(1, 2, 2, 13);
      c.fillRect(13, 2, 2, 13);
      c.fillStyle = '#9a6a3a';
      c.fillRect(0, 1, 16, 2);
      c.fillStyle = '#d9c9a0';
      c.fillRect(5, 3, 1, 8);
      c.fillRect(10, 3, 1, 8);
      c.fillStyle = '#a83a3a';
      c.fillRect(4, 11, 8, 2);
      c.fillStyle = '#c85a5a';
      c.fillRect(4, 11, 8, 1);
      break;
    case 'hammock':
      // Striped cloth slung between two posts.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 12, 10, 2);
      c.fillStyle = '#6b4424';
      c.fillRect(0, 3, 2, 12);
      c.fillRect(14, 3, 2, 12);
      c.fillStyle = '#d9c9a0';
      c.fillRect(2, 5, 1, 1);
      c.fillRect(13, 5, 1, 1);
      c.fillRect(3, 6, 1, 1);
      c.fillRect(12, 6, 1, 1);
      c.fillStyle = '#e8dcc0';
      c.fillRect(3, 7, 10, 4);
      c.fillRect(4, 6, 8, 6);
      c.fillStyle = '#c06a4a';
      c.fillRect(4, 6, 1, 6);
      c.fillRect(7, 6, 2, 6);
      c.fillRect(11, 6, 1, 6);
      c.fillStyle = '#fff8e8';
      c.fillRect(5, 6, 2, 1);
      c.fillRect(9, 6, 2, 1);
      break;
    case 'hotBath':
      // A brick tub of steaming water, the fire glowing under one end.
      c.fillStyle = '#8a4430';
      c.fillRect(1, 2, 14, 13);
      c.fillStyle = '#c06a4a';
      c.fillRect(1, 2, 14, 1);
      c.fillRect(2, 13, 3, 1);
      c.fillRect(6, 13, 3, 1);
      c.fillStyle = '#4a9ac0';
      c.fillRect(3, 4, 10, 8);
      c.fillStyle = '#7fc4e0';
      c.fillRect(3, 4, 10, 1);
      c.fillRect(5, 8, 3, 1);
      c.fillRect(9, 10, 2, 1);
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillRect(5, 1, 1, 3);
      c.fillRect(6, 0, 1, 2);
      c.fillRect(9, 2, 1, 3);
      c.fillRect(10, 0, 1, 3);
      c.fillStyle = '#ff8a3d';
      c.fillRect(11, 13, 3, 1);
      c.fillStyle = '#ffd166';
      c.fillRect(12, 13, 1, 1);
      break;
    case 'stage':
      // A raised boarded platform between red curtains.
      c.fillStyle = '#5a3818';
      c.fillRect(0, 11, 16, 4);
      c.fillStyle = '#b8854f';
      c.fillRect(0, 10, 16, 2);
      c.fillStyle = '#2a1f2e';
      c.fillRect(2, 2, 12, 8);
      c.fillStyle = '#e8c35a';
      c.fillRect(0, 1, 16, 1);
      c.fillStyle = '#a32e3a';
      c.fillRect(0, 2, 4, 8);
      c.fillRect(12, 2, 4, 8);
      c.fillRect(4, 2, 8, 2);
      c.fillStyle = '#7a1f2a';
      c.fillRect(1, 3, 1, 7);
      c.fillRect(3, 3, 1, 6);
      c.fillRect(12, 3, 1, 6);
      c.fillRect(14, 3, 1, 7);
      c.fillRect(6, 3, 1, 1);
      c.fillRect(9, 3, 1, 1);
      c.fillStyle = '#ffe9a8';
      c.fillRect(7, 7, 2, 3);
      c.fillStyle = '#fff8dc';
      c.fillRect(7, 6, 2, 1);
      c.fillStyle = '#7a5028';
      c.fillRect(3, 12, 1, 3);
      c.fillRect(8, 12, 1, 3);
      c.fillRect(12, 12, 1, 3);
      break;
    case 'windTurbine':
      // A mast, a hub and three pale blades.
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(5, 14, 6, 2);
      c.fillStyle = '#8a8f98';
      c.fillRect(7, 7, 2, 8);
      c.fillStyle = '#e4e8ee';
      c.fillRect(7, 0, 2, 6);
      c.fillRect(2, 8, 2, 2);
      c.fillRect(4, 7, 2, 2);
      c.fillRect(10, 7, 2, 2);
      c.fillRect(12, 8, 2, 2);
      c.fillStyle = '#b8bec8';
      c.fillRect(8, 0, 1, 6);
      c.fillRect(2, 9, 2, 1);
      c.fillRect(12, 9, 2, 1);
      c.fillStyle = '#5a5f68';
      c.fillRect(6, 5, 4, 3);
      break;
    case 'parkBench':
      // Slatted seat and back on iron legs.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 13, 12, 2);
      c.fillStyle = '#3a3a40';
      c.fillRect(2, 9, 1, 5);
      c.fillRect(13, 9, 1, 5);
      c.fillStyle = '#9a6b3e';
      c.fillRect(1, 4, 14, 2);
      c.fillRect(1, 8, 14, 2);
      c.fillStyle = '#b8844f';
      c.fillRect(1, 4, 14, 1);
      c.fillRect(1, 8, 14, 1);
      c.fillStyle = '#3a3a40';
      c.fillRect(2, 6, 1, 2);
      c.fillRect(13, 6, 1, 2);
      break;
    case 'bookshelf': {
      // A dark wooden case, its shelves full of coloured spines.
      c.fillStyle = '#4a3020';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#2e1d12';
      c.fillRect(2, 2, 12, 12);
      const spines = ['#a33b3b', '#3b6aa3', '#c9a43a', '#4f8a4a', '#8a4f8a', '#d8d0c0'];
      for (const y of [2, 7, 12]) {
        for (let x = 2; x < 14; x++) {
          const tall = (x * 7 + y) % 3 !== 0;
          c.fillStyle = spines[(x * 5 + y) % spines.length];
          c.fillRect(x, y + (tall ? 0 : 1), 1, tall ? 3 : 2);
        }
      }
      c.fillStyle = '#4a3020';
      c.fillRect(1, 5, 14, 2);
      c.fillRect(1, 10, 14, 2);
      break;
    }
    case 'barricade':
      // Rough planks lashed across a pair of stakes.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(1, 13, 14, 2);
      c.fillStyle = '#6e4a2a';
      c.fillRect(3, 3, 2, 11);
      c.fillRect(11, 3, 2, 11);
      c.fillStyle = '#a07040';
      c.fillRect(1, 5, 14, 3);
      c.fillRect(1, 9, 14, 3);
      c.fillStyle = '#7a5230';
      c.fillRect(1, 7, 14, 1);
      c.fillRect(1, 11, 14, 1);
      c.fillStyle = '#c8a070';
      c.fillRect(3, 2, 2, 1);
      c.fillRect(11, 2, 2, 1);
      break;
    case 'fountain':
      // A round stone basin of clear water, a spout rising from the middle.
      c.fillStyle = '#8f949c';
      c.fillRect(2, 3, 12, 11);
      c.fillRect(3, 2, 10, 13);
      c.fillStyle = '#b4b9c0';
      c.fillRect(3, 3, 10, 1);
      c.fillStyle = '#3f7fc4';
      c.fillRect(4, 5, 8, 7);
      c.fillRect(5, 4, 6, 9);
      // Ripples spreading from the jet (uneven: a symmetrical pair read as a face), and its spray.
      c.fillStyle = '#6aa6e0';
      c.fillRect(4, 9, 3, 1);
      c.fillRect(10, 6, 1, 3);
      c.fillRect(9, 11, 2, 1);
      c.fillStyle = '#c8ccd2';
      c.fillRect(7, 8, 2, 2);
      c.fillStyle = '#bfe0ff';
      c.fillRect(7, 4, 2, 4);
      c.fillStyle = '#e8f4ff';
      c.fillRect(8, 4, 1, 1);
      c.fillRect(6, 5, 1, 1);
      c.fillRect(10, 4, 1, 1);
      c.fillRect(5, 7, 1, 1);
      break;
    case 'armchair':
      c.fillStyle = '#7a2e3a';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#a3404f';
      c.fillRect(4, 5, 8, 8);
      c.fillStyle = '#5a1f28';
      c.fillRect(2, 2, 12, 2);
      c.fillRect(2, 4, 2, 10);
      c.fillRect(12, 4, 2, 10);
      break;
    case 'horseshoePin':
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(3, 12, 10, 2);
      c.fillStyle = '#8a8990';
      c.fillRect(7, 4, 2, 9);
      c.fillStyle = '#c0c0c8';
      c.fillRect(3, 10, 4, 1);
      c.fillRect(3, 8, 1, 2);
      c.fillRect(6, 8, 1, 2);
      c.fillRect(10, 11, 4, 1);
      c.fillRect(10, 9, 1, 2);
      c.fillRect(13, 9, 1, 2);
      break;
    case 'road':
      // Packed earth, speckled with grit and pale dust: the same any way it runs (a worn band down the middle
      // striped a road going north).
      c.fillStyle = '#937a59';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#7b6545';
      for (const [x, y] of [
        [1, 1],
        [6, 2],
        [12, 1],
        [3, 13],
        [9, 14],
        [14, 9],
        [10, 6],
        [5, 9],
        [1, 6],
        [13, 4],
      ]) {
        c.fillRect(x, y, 1, 1);
      }
      c.fillStyle = '#a99171';
      for (const [x, y] of [
        [3, 4],
        [8, 11],
        [12, 13],
        [7, 7],
        [14, 1],
        [2, 10],
      ]) {
        c.fillRect(x, y, 2, 1);
      }
      break;
    case 'woodFloor':
      // Staggered planks.
      for (let y = 0; y < 16; y += 4) {
        c.fillStyle = (y / 4) % 2 ? '#9a7048' : '#a77a50';
        c.fillRect(0, y, 16, 4);
        c.fillStyle = '#7a5434';
        c.fillRect(0, y + 3, 16, 1);
        c.fillRect((y * 5) % 16, y, 1, 3);
      }
      break;
    case 'stoneTiles':
      c.fillStyle = '#a4a3a8';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#8c8b91';
      c.fillRect(0, 7, 16, 1);
      c.fillRect(7, 0, 1, 16);
      c.fillRect(0, 15, 16, 1);
      c.fillRect(15, 0, 1, 16);
      c.fillStyle = '#b8b7bc';
      c.fillRect(1, 1, 5, 1);
      c.fillRect(9, 9, 5, 1);
      break;
    case 'carpet':
      c.fillStyle = '#8c3a3a';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#a24848';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#d9b35a';
      c.fillRect(7, 4, 2, 8);
      c.fillRect(4, 7, 8, 2);
      break;
    case 'roof':
      // Drawn over the map, so mostly see-through: a faint shade with diagonal battens.
      c.fillStyle = 'rgba(25, 18, 12, 0.3)';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = 'rgba(200, 150, 95, 0.55)';
      for (let k = -16; k < 16; k += 6) {
        for (let t = 0; t < 16; t++) {
          c.fillRect(k + t, t, 1, 1);
        }
      }
      // A faint seam so neighbouring roof tiles read as one surface with a grain.
      c.fillStyle = 'rgba(25, 18, 12, 0.25)';
      c.fillRect(0, 15, 16, 1);
      break;
    case 'fence':
      // Rails out to each side from a post, so a run of fence joins up whichever way it goes.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(7, 9, 4, 7);
      c.fillStyle = '#8d6238';
      c.fillRect(0, 6, 16, 2);
      c.fillRect(0, 10, 16, 2);
      c.fillRect(6, 0, 2, 16);
      c.fillRect(9, 0, 2, 16);
      c.fillStyle = '#5a3a1f';
      c.fillRect(6, 5, 5, 8);
      c.fillStyle = '#7a5230';
      c.fillRect(7, 6, 3, 6);
      break;
    case 'gate':
      // A plank gate on two posts, braced corner to corner.
      c.fillStyle = '#5a3a1f';
      c.fillRect(0, 3, 2, 12);
      c.fillRect(14, 3, 2, 12);
      c.fillStyle = '#a77a48';
      c.fillRect(2, 5, 12, 2);
      c.fillRect(2, 11, 12, 2);
      c.fillStyle = '#8d6238';
      for (let k = 0; k < 6; k++) {
        c.fillRect(3 + k * 2, 11 - k, 2, 2);
      }
      c.fillStyle = '#c9a25a';
      c.fillRect(12, 8, 1, 2);
      break;
    case 'trough':
      // A long wooden box with feed heaped in it.
      c.fillStyle = 'rgba(0,0,0,0.22)';
      c.fillRect(1, 12, 15, 3);
      c.fillStyle = '#6b4423';
      c.fillRect(1, 5, 14, 8);
      c.fillStyle = '#8d6238';
      c.fillRect(1, 5, 14, 2);
      c.fillStyle = '#3e2a16';
      c.fillRect(3, 7, 10, 4);
      c.fillStyle = '#b89a5a';
      c.fillRect(4, 7, 3, 2);
      c.fillRect(8, 8, 4, 2);
      c.fillStyle = '#5a3a1f';
      c.fillRect(2, 13, 2, 2);
      c.fillRect(12, 13, 2, 2);
      break;
    case 'bridge':
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(0, 14, 16, 2);
      for (let x = 0; x < 16; x += 4) {
        c.fillStyle = x % 8 ? '#8a6038' : '#9b6d42';
        c.fillRect(x, 0, 3, 15);
        c.fillStyle = '#6b4423';
        c.fillRect(x + 3, 0, 1, 15);
      }
      c.fillStyle = '#5a3a1f';
      c.fillRect(0, 2, 16, 1);
      c.fillRect(0, 12, 16, 1);
      break;
    case 'fishingSpot':
      c.fillStyle = '#9b6d42';
      c.fillRect(2, 6, 12, 8);
      c.fillStyle = '#6b4423';
      c.fillRect(2, 9, 12, 1);
      c.fillRect(2, 13, 12, 1);
      c.fillStyle = '#4a2e18';
      c.fillRect(3, 1, 1, 6);
      c.fillStyle = '#d8d8de';
      c.fillRect(4, 1, 8, 1);
      c.fillRect(12, 1, 1, 4);
      c.fillStyle = '#ff5c5c';
      c.fillRect(12, 5, 1, 1);
      break;
    case 'embrasure':
      // A block wall with a dark slit to shoot through.
      c.fillStyle = '#8a8990';
      c.fillRect(0, 0, 16, 16);
      c.fillStyle = '#a4a3aa';
      c.fillRect(0, 0, 16, 2);
      c.fillRect(0, 8, 16, 1);
      c.fillStyle = '#1c1c22';
      c.fillRect(6, 3, 4, 10);
      c.fillStyle = '#3a3a42';
      c.fillRect(6, 3, 4, 1);
      break;
    case 'spikeTrap':
      c.fillStyle = 'rgba(70, 50, 30, 0.45)';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#c9ced4';
      for (const [x, y] of [
        [4, 5],
        [8, 4],
        [11, 7],
        [5, 10],
        [9, 10],
      ]) {
        c.fillRect(x, y, 1, 2);
        c.fillRect(x, y - 1, 1, 1);
      }
      break;
    case 'sandbags':
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(1, 12, 14, 3);
      for (const [x, y] of [
        [1, 8],
        [6, 8],
        [11, 8],
        [3, 4],
        [8, 4],
      ]) {
        c.fillStyle = '#a89068';
        c.fillRect(x, y, 5, 4);
        c.fillStyle = '#c4ab7f';
        c.fillRect(x, y, 5, 1);
        c.fillStyle = '#7d6a4a';
        c.fillRect(x + 4, y + 1, 1, 3);
      }
      break;
    case 'researchBench':
      c.fillStyle = '#5a3818';
      c.fillRect(1, 9, 2, 6);
      c.fillRect(13, 9, 2, 6);
      c.fillStyle = '#8d5d31';
      c.fillRect(0, 4, 16, 6);
      c.fillStyle = '#e8e4da';
      c.fillRect(2, 2, 5, 4);
      c.fillStyle = '#5c86b8';
      c.fillRect(9, 1, 2, 4);
      c.fillStyle = '#c94040';
      c.fillRect(11, 2, 2, 3);
      break;
    case 'hearth':
      c.fillStyle = '#5c5b60';
      c.fillRect(1, 2, 14, 13);
      c.fillStyle = '#8a8990';
      c.fillRect(1, 2, 14, 2);
      c.fillRect(1, 2, 2, 13);
      c.fillRect(13, 2, 2, 13);
      c.fillStyle = '#2a1a10';
      c.fillRect(4, 6, 8, 8);
      c.fillStyle = '#ff6b2d';
      c.fillRect(5, 9, 6, 5);
      c.fillStyle = '#ffd166';
      c.fillRect(6, 11, 4, 3);
      break;
    case 'fineBed':
      c.fillStyle = '#4a2f16';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#f4f1e8';
      c.fillRect(2, 2, 12, 3);
      c.fillStyle = '#7a2e3a';
      c.fillRect(2, 6, 12, 8);
      c.fillStyle = '#a3404f';
      c.fillRect(2, 6, 12, 2);
      c.fillStyle = '#e8c35a';
      c.fillRect(2, 10, 12, 1);
      break;
    case 'woodGenerator':
      c.fillStyle = '#3c3b40';
      c.fillRect(1, 3, 14, 12);
      c.fillStyle = '#6d6c73';
      c.fillRect(1, 3, 14, 2);
      c.fillStyle = '#2a1a10';
      c.fillRect(3, 7, 5, 6);
      c.fillStyle = '#ff8a3d';
      c.fillRect(4, 10, 3, 3);
      c.fillStyle = '#ffd166';
      c.fillRect(10, 7, 3, 5);
      c.fillStyle = '#1e1d21';
      c.fillRect(11, 0, 2, 3);
      break;
    case 'solarPanel':
      c.fillStyle = '#5c5b60';
      c.fillRect(7, 12, 2, 3);
      c.fillStyle = '#1f3d6b';
      c.fillRect(1, 2, 14, 10);
      c.fillStyle = '#3f6fb5';
      for (let y = 3; y < 11; y += 3) {
        for (let x = 2; x < 14; x += 4) {
          c.fillRect(x, y, 3, 2);
        }
      }
      break;
    case 'battery':
      c.fillStyle = '#4a4a52';
      c.fillRect(2, 3, 12, 12);
      c.fillStyle = '#6d6c73';
      c.fillRect(5, 1, 2, 2);
      c.fillRect(9, 1, 2, 2);
      c.fillStyle = '#8fe36b';
      c.fillRect(4, 6, 8, 2);
      c.fillRect(4, 9, 8, 2);
      c.fillStyle = '#2e2e34';
      c.fillRect(4, 12, 8, 1);
      break;
    case 'electricHeater':
      c.fillStyle = '#6d6c73';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#ff6b2d';
      for (let y = 4; y < 13; y += 3) {
        c.fillRect(4, y, 8, 1);
      }
      c.fillStyle = '#ffd166';
      c.fillRect(12, 3, 1, 1);
      break;
    case 'airConditioner':
      // A grey unit with a vent grille and a round fan.
      c.fillStyle = '#d8d8de';
      c.fillRect(2, 2, 12, 12);
      c.fillStyle = '#7fa8e0';
      for (let x = 3; x < 8; x += 2) {
        c.fillRect(x, 4, 1, 8);
      }
      c.fillStyle = '#6d6c73';
      c.fillRect(9, 5, 4, 6);
      c.fillStyle = '#b7c7dc';
      c.fillRect(10, 7, 2, 2);
      c.fillStyle = '#2e2e34';
      c.fillRect(2, 13, 12, 1);
      break;
    case 'freezer':
      // A frosted chest with a lid line, a handle and a snowflake.
      c.fillStyle = '#cfe3ff';
      c.fillRect(2, 3, 12, 11);
      c.fillStyle = '#9ec2ee';
      c.fillRect(2, 6, 12, 1);
      c.fillStyle = '#5585cc';
      c.fillRect(6, 4, 4, 1);
      c.fillStyle = '#ffffff';
      c.fillRect(7, 8, 1, 5);
      c.fillRect(5, 10, 5, 1);
      c.fillRect(6, 9, 1, 1);
      c.fillRect(8, 9, 1, 1);
      c.fillRect(6, 11, 1, 1);
      c.fillRect(8, 11, 1, 1);
      c.fillStyle = '#2e2e34';
      c.fillRect(2, 13, 12, 1);
      break;
    case 'shelf':
      // Three wooden boards on uprights, seen from above.
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(2, 2, 13, 13);
      c.fillStyle = '#5c3d22';
      c.fillRect(1, 1, 2, 14);
      c.fillRect(13, 1, 2, 14);
      c.fillStyle = '#9a6b3e';
      for (const y of [2, 7, 12]) {
        c.fillRect(1, y, 14, 2);
      }
      c.fillStyle = '#b8854f';
      for (const y of [2, 7, 12]) {
        c.fillRect(1, y, 14, 1);
      }
      break;
    case 'icebox':
      c.fillStyle = '#9ad1ff';
      c.fillRect(1, 1, 14, 14);
      c.fillStyle = '#cfe8ff';
      c.fillRect(2, 2, 12, 2);
      c.fillStyle = '#5585cc';
      c.fillRect(1, 1, 14, 1);
      c.fillRect(1, 14, 14, 1);
      c.fillRect(7, 5, 2, 8);
      c.fillRect(4, 8, 8, 2);
      break;
    case 'sunLamp':
      c.fillStyle = '#5c5b60';
      c.fillRect(7, 7, 2, 8);
      c.fillRect(5, 14, 6, 1);
      c.fillStyle = '#ffe680';
      c.fillRect(4, 2, 8, 5);
      c.fillStyle = '#fff6c0';
      c.fillRect(5, 3, 6, 3);
      break;
    case 'campfire':
      c.fillStyle = '#5c5b60';
      [
        [3, 11],
        [6, 13],
        [10, 13],
        [12, 11],
        [3, 8],
        [12, 8],
      ].forEach(([x, y]) => c.fillRect(x, y, 2, 2));
      c.fillStyle = '#5a3818';
      c.fillRect(5, 10, 6, 2);
      c.fillStyle = '#ff6b2d';
      c.fillRect(5, 5, 6, 5);
      c.fillStyle = '#ffb347';
      c.fillRect(6, 3, 4, 6);
      c.fillStyle = '#fff1a8';
      c.fillRect(7, 6, 2, 3);
      break;
  }
}

function drawCrop(c: Ctx, key: string, stage: number): void {
  if (key === 'poplarPlant') {
    // Young poplars in rows: whips at first, slim trees by the time they're ready to cut.
    c.fillStyle = 'rgba(70, 45, 25, 0.5)';
    c.fillRect(1, 2, 14, 12);
    for (const x of [3, 8, 13]) {
      const h = 3 + stage * 3;
      c.fillStyle = '#6a4626';
      c.fillRect(x, 14 - h, 1, h);
      c.fillStyle = stage === 2 ? '#3f7a34' : '#5a9a44';
      c.fillRect(x - 1, 14 - h - 1, 3, Math.max(2, h - 2));
    }
    return;
  }
  const leaf =
    key === 'potatoPlant'
      ? '#4f9a3a'
      : key === 'healrootPlant'
        ? '#3f8f6a'
        : key === 'grainPlant'
          ? '#8fa64a'
          : '#6d8f4a';
  const fruit =
    key === 'potatoPlant'
      ? '#d6b25e'
      : key === 'healrootPlant'
        ? '#e8f0a0'
        : key === 'grainPlant'
          ? '#e6c35a'
          : '#f4f1e8';
  const spots: [number, number][] = [
    [3, 4],
    [10, 4],
    [6, 10],
    [12, 11],
    [2, 11],
  ];
  c.fillStyle = 'rgba(70, 45, 25, 0.5)';
  c.fillRect(1, 2, 14, 12);
  for (const [x, y] of spots) {
    const size = stage + 1;
    c.fillStyle = leaf;
    c.fillRect(x, y + 2 - size, 2, size + 1);
    if (stage > 0) {
      c.fillRect(x - 1, y + 1 - size, 4, 1);
    }
    if (stage === 2) {
      c.fillStyle = fruit;
      c.fillRect(x, y - 2, 2, 2);
    }
  }
}

function drawDesignation(c: Ctx, color: string, cross: boolean): void {
  c.fillStyle = color;
  const l = 4;
  c.fillRect(0, 0, l, 1);
  c.fillRect(0, 0, 1, l);
  c.fillRect(TILE - l, 0, l, 1);
  c.fillRect(TILE - 1, 0, 1, l);
  c.fillRect(0, TILE - 1, l, 1);
  c.fillRect(0, TILE - l, 1, l);
  c.fillRect(TILE - l, TILE - 1, l, 1);
  c.fillRect(TILE - 1, TILE - l, 1, l);
  if (cross) {
    for (let i = 4; i < 12; i++) {
      c.fillRect(i, i, 1, 1);
      c.fillRect(TILE - 1 - i, i, 1, 1);
    }
  } else {
    c.fillRect(7, 7, 2, 2);
  }
}

// Simple side-on animals, facing right.
function createAnimalTextures(scene: Phaser.Scene): void {
  const draw = (key: string, paint: (c: Ctx) => void) => {
    const texture = scene.textures.createCanvas(`animal-${key}`, TILE, TILE)!;
    const ctx = texture.getContext();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(3, 13, 10, 2);
    paint(ctx);
    texture.refresh();
  };
  draw('deer', (c) => {
    c.fillStyle = '#a0703c';
    c.fillRect(3, 6, 8, 4);
    c.fillRect(10, 3, 3, 4);
    c.fillStyle = '#7a5028';
    c.fillRect(4, 10, 1, 4);
    c.fillRect(9, 10, 1, 4);
    c.fillStyle = '#e8d8c0';
    c.fillRect(2, 6, 1, 2);
    c.fillStyle = '#5a3818';
    c.fillRect(10, 1, 1, 2);
    c.fillRect(12, 1, 1, 2);
    c.fillStyle = '#222';
    c.fillRect(12, 4, 1, 1);
  });
  draw('hare', (c) => {
    c.fillStyle = '#b8a890';
    c.fillRect(5, 9, 6, 4);
    c.fillRect(10, 7, 3, 3);
    c.fillRect(10, 4, 1, 3);
    c.fillRect(12, 4, 1, 3);
    c.fillStyle = '#f0e8e0';
    c.fillRect(4, 10, 1, 2);
    c.fillStyle = '#222';
    c.fillRect(12, 8, 1, 1);
  });
  draw('wolf', (c) => {
    c.fillStyle = '#7d7f86';
    c.fillRect(2, 7, 9, 4);
    c.fillRect(10, 5, 4, 4);
    c.fillStyle = '#5b5d63';
    c.fillRect(11, 3, 1, 2);
    c.fillRect(13, 3, 1, 2);
    c.fillRect(1, 6, 2, 2);
    c.fillRect(3, 11, 1, 3);
    c.fillRect(9, 11, 1, 3);
    c.fillStyle = '#d8d8dc';
    c.fillRect(12, 8, 2, 1);
    c.fillStyle = '#ffd166';
    c.fillRect(12, 6, 1, 1);
  });
  draw('fox', (c) => {
    c.fillStyle = '#d0702c';
    c.fillRect(4, 8, 7, 3);
    c.fillRect(10, 6, 3, 3);
    c.fillRect(1, 7, 3, 2);
    c.fillStyle = '#f2ece2';
    c.fillRect(1, 7, 1, 1);
    c.fillRect(11, 9, 2, 1);
    c.fillStyle = '#3a2418';
    c.fillRect(10, 5, 1, 1);
    c.fillRect(12, 5, 1, 1);
    c.fillRect(5, 11, 1, 3);
    c.fillRect(9, 11, 1, 3);
    c.fillStyle = '#222';
    c.fillRect(12, 7, 1, 1);
  });
  draw('muskox', (c) => {
    c.fillStyle = '#4e3a2c';
    c.fillRect(1, 5, 11, 7);
    c.fillRect(11, 7, 3, 4);
    c.fillStyle = '#3a2a1f';
    c.fillRect(1, 11, 11, 1);
    c.fillRect(2, 12, 1, 2);
    c.fillRect(10, 12, 1, 2);
    c.fillStyle = '#d8ccb0';
    c.fillRect(11, 6, 3, 1);
    c.fillRect(13, 7, 1, 2);
    c.fillStyle = '#111';
    c.fillRect(12, 8, 1, 1);
  });
  draw('grouse', (c) => {
    c.fillStyle = '#8a6a48';
    c.fillRect(5, 8, 6, 4);
    c.fillRect(9, 6, 3, 3);
    c.fillStyle = '#5e4630';
    c.fillRect(3, 8, 2, 2);
    c.fillRect(6, 9, 3, 1);
    c.fillStyle = '#d23c2c';
    c.fillRect(10, 5, 1, 1);
    c.fillStyle = '#e0a040';
    c.fillRect(12, 7, 1, 1);
    c.fillStyle = '#222';
    c.fillRect(10, 7, 1, 1);
    c.fillStyle = '#c08040';
    c.fillRect(7, 12, 1, 2);
    c.fillRect(9, 12, 1, 2);
  });
  draw('greatBeast', (c) => {
    // A hulking, shaggy thing with a ridge of horn down its back and pale tusks.
    c.fillStyle = '#3a2f2a';
    c.fillRect(1, 5, 12, 7);
    c.fillRect(11, 6, 4, 5);
    c.fillStyle = '#5a4a40';
    c.fillRect(2, 6, 9, 2);
    c.fillStyle = '#8c8070';
    for (const x of [3, 5, 7, 9]) {
      c.fillRect(x, 3, 1, 2);
    }
    c.fillStyle = '#2a201c';
    c.fillRect(2, 12, 2, 3);
    c.fillRect(9, 12, 2, 3);
    c.fillStyle = '#f0e8d0';
    c.fillRect(14, 10, 1, 2);
    c.fillRect(12, 10, 1, 1);
    c.fillStyle = '#ff7a3c';
    c.fillRect(13, 7, 1, 1);
  });
  draw('crawler', (c) => {
    // Pale, segmented and many-legged.
    c.fillStyle = '#3a3440';
    for (const x of [3, 5, 7, 9, 11]) {
      c.fillRect(x, 12, 1, 2);
      c.fillRect(x - 1, 7, 1, 1);
    }
    c.fillStyle = '#b8b0a4';
    c.fillRect(2, 8, 10, 4);
    c.fillRect(11, 7, 3, 4);
    c.fillStyle = '#8a8276';
    for (const x of [4, 7, 10]) {
      c.fillRect(x, 8, 1, 4);
    }
    c.fillStyle = '#d8f0a0';
    c.fillRect(13, 8, 1, 1);
    c.fillRect(12, 8, 1, 1);
    c.fillStyle = '#5a5248';
    c.fillRect(14, 10, 1, 2);
  });
  draw('boar', (c) => {
    c.fillStyle = '#4a3a34';
    c.fillRect(2, 7, 10, 5);
    c.fillRect(11, 8, 3, 3);
    c.fillStyle = '#2e2420';
    c.fillRect(3, 6, 7, 1);
    c.fillRect(3, 12, 1, 2);
    c.fillRect(10, 12, 1, 2);
    c.fillStyle = '#f0e8d0';
    c.fillRect(13, 10, 1, 1);
    c.fillStyle = '#ff5c5c';
    c.fillRect(12, 8, 1, 1);
  });
}

function drawItem(c: Ctx, key: string): void {
  switch (key) {
    case 'wood':
      c.fillStyle = '#5a3818';
      c.fillRect(2, 9, 12, 3);
      c.fillRect(3, 6, 10, 3);
      c.fillStyle = '#9a6a3a';
      c.fillRect(2, 9, 11, 2);
      c.fillRect(3, 6, 9, 2);
      c.fillStyle = '#d9b07a';
      c.fillRect(13, 9, 1, 2);
      c.fillRect(12, 6, 1, 2);
      break;
    case 'stone':
      c.fillStyle = '#5c5b60';
      c.fillRect(3, 8, 5, 4);
      c.fillRect(8, 6, 5, 6);
      c.fillStyle = '#8a8990';
      c.fillRect(3, 8, 4, 1);
      c.fillRect(8, 6, 4, 1);
      break;
    case 'toolKit':
      // A hammer across a saw.
      c.fillStyle = '#b7bcc2';
      c.fillRect(2, 10, 10, 3);
      c.fillStyle = '#8c9197';
      for (let x = 2; x < 12; x += 2) {
        c.fillRect(x, 13, 1, 1);
      }
      c.fillStyle = '#7a5434';
      c.fillRect(12, 10, 3, 3);
      c.fillRect(7, 3, 2, 8);
      c.fillStyle = '#6f757c';
      c.fillRect(5, 2, 6, 3);
      break;
    case 'wool':
      c.fillStyle = '#e6e0d2';
      c.fillRect(3, 7, 10, 6);
      c.fillRect(5, 5, 6, 2);
      c.fillStyle = '#c9c1b0';
      c.fillRect(4, 9, 2, 2);
      c.fillRect(9, 8, 2, 2);
      c.fillRect(7, 11, 2, 1);
      break;
    case 'milk':
      // A stoppered clay jug of milk.
      c.fillStyle = '#8a5a34';
      c.fillRect(5, 6, 7, 8);
      c.fillRect(6, 4, 5, 2);
      c.fillStyle = '#a8724a';
      c.fillRect(6, 7, 2, 6);
      c.fillStyle = '#f4f1e8';
      c.fillRect(6, 3, 5, 1);
      c.fillStyle = '#6b4426';
      c.fillRect(12, 7, 2, 1);
      c.fillRect(13, 8, 1, 3);
      c.fillRect(12, 11, 2, 1);
      c.fillStyle = '#d8d2c2';
      c.fillRect(7, 2, 3, 1);
      break;
    case 'egg':
      c.fillStyle = '#efe6d2';
      c.fillRect(6, 5, 4, 8);
      c.fillRect(5, 7, 6, 5);
      c.fillStyle = '#c9b48a';
      c.fillRect(7, 8, 1, 1);
      c.fillRect(9, 10, 1, 1);
      break;
    case 'grain':
      // A bundle of golden stalks.
      c.fillStyle = '#b08a3a';
      c.fillRect(5, 6, 1, 8);
      c.fillRect(7, 5, 1, 9);
      c.fillRect(9, 6, 1, 8);
      c.fillStyle = '#e6c35a';
      c.fillRect(4, 3, 3, 4);
      c.fillRect(7, 2, 2, 4);
      c.fillRect(9, 3, 3, 4);
      c.fillStyle = '#7a5434';
      c.fillRect(4, 10, 7, 1);
      break;
    case 'hay':
      // A pale, loose bale tied round the middle.
      c.fillStyle = '#c7b06a';
      c.fillRect(3, 6, 10, 7);
      c.fillStyle = '#e0cd8a';
      c.fillRect(4, 5, 8, 2);
      c.fillRect(3, 8, 1, 1);
      c.fillRect(12, 10, 1, 1);
      c.fillStyle = '#9c8446';
      c.fillRect(7, 6, 2, 7);
      c.fillRect(4, 12, 8, 1);
      break;
    case 'flour':
      // A tied sack, dusted white.
      c.fillStyle = '#d8d0bc';
      c.fillRect(4, 6, 8, 8);
      c.fillRect(5, 4, 6, 2);
      c.fillStyle = '#b8ae96';
      c.fillRect(6, 4, 4, 1);
      c.fillRect(4, 13, 8, 1);
      c.fillStyle = '#f6f2e8';
      c.fillRect(5, 7, 3, 2);
      break;
    case 'pigment':
      // Three little pots of ground colour.
      c.fillStyle = '#8a5a3a';
      c.fillRect(1, 9, 4, 4);
      c.fillRect(6, 7, 4, 6);
      c.fillRect(11, 9, 4, 4);
      c.fillStyle = '#c0392b';
      c.fillRect(1, 8, 4, 2);
      c.fillStyle = '#f2b04a';
      c.fillRect(6, 6, 4, 2);
      c.fillStyle = '#3f6fa8';
      c.fillRect(11, 8, 4, 2);
      c.fillStyle = '#b8785a';
      c.fillRect(1, 10, 1, 2);
      c.fillRect(6, 8, 1, 4);
      c.fillRect(11, 10, 1, 2);
      break;
    case 'pottery':
      // A jug and a bowl.
      c.fillStyle = '#a8583a';
      c.fillRect(3, 5, 6, 8);
      c.fillRect(4, 3, 4, 2);
      c.fillRect(9, 6, 1, 1);
      c.fillRect(10, 6, 1, 4);
      c.fillRect(9, 9, 1, 1);
      c.fillRect(9, 11, 6, 2);
      c.fillRect(8, 10, 7, 1);
      c.fillStyle = '#c97a56';
      c.fillRect(3, 5, 2, 6);
      c.fillRect(8, 10, 7, 1);
      c.fillRect(4, 3, 4, 1);
      c.fillStyle = '#e8dcc0';
      c.fillRect(3, 8, 6, 1);
      break;
    case 'glass':
      // Two clear sheets.
      c.fillStyle = '#8fc3e8';
      c.fillRect(3, 3, 7, 9);
      c.fillStyle = '#b8def5';
      c.fillRect(6, 5, 7, 9);
      c.fillStyle = '#ffffff';
      c.fillRect(7, 6, 1, 4);
      c.fillRect(8, 5, 1, 1);
      c.fillRect(4, 4, 1, 3);
      c.fillStyle = '#5f93b8';
      c.fillRect(6, 13, 7, 1);
      c.fillRect(12, 5, 1, 9);
      break;
    case 'steel':
      // Bright bars, stacked.
      c.fillStyle = '#6f7f92';
      c.fillRect(2, 10, 12, 3);
      c.fillRect(4, 6, 9, 3);
      c.fillStyle = '#a8b8ca';
      c.fillRect(2, 10, 12, 1);
      c.fillRect(4, 6, 9, 1);
      c.fillStyle = '#e8f2fc';
      c.fillRect(3, 10, 4, 1);
      c.fillRect(5, 6, 3, 1);
      break;
    case 'berryTea':
      // A tied bundle of dried leaves and berries.
      c.fillStyle = '#d8c8a0';
      c.fillRect(4, 6, 8, 7);
      c.fillRect(5, 4, 6, 2);
      c.fillStyle = '#b8a478';
      c.fillRect(4, 12, 8, 1);
      c.fillRect(11, 7, 1, 5);
      c.fillStyle = '#a33b4b';
      c.fillRect(5, 6, 6, 1);
      c.fillStyle = '#5a2438';
      c.fillRect(6, 9, 2, 2);
      c.fillRect(9, 8, 1, 2);
      c.fillStyle = '#4f8a4a';
      c.fillRect(8, 10, 2, 1);
      c.fillRect(5, 8, 1, 2);
      break;
    case 'cheese':
      // A wedge cut from a wheel.
      c.fillStyle = '#c98a2a';
      c.fillRect(2, 11, 12, 2);
      c.fillStyle = '#f2c94c';
      c.fillRect(2, 8, 12, 3);
      c.fillRect(4, 7, 10, 1);
      c.fillRect(7, 6, 7, 1);
      c.fillRect(10, 5, 4, 1);
      c.fillStyle = '#fbe08a';
      c.fillRect(4, 7, 10, 1);
      c.fillRect(7, 6, 7, 1);
      c.fillRect(10, 5, 4, 1);
      c.fillStyle = '#d9a838';
      c.fillRect(4, 9, 2, 1);
      c.fillRect(8, 10, 1, 1);
      c.fillRect(11, 8, 2, 2);
      break;
    case 'berryPie':
      // A lattice crust over dark fruit.
      c.fillStyle = '#b8bcc4';
      c.fillRect(2, 11, 12, 2);
      c.fillStyle = '#c8873e';
      c.fillRect(2, 7, 12, 4);
      c.fillRect(3, 6, 10, 1);
      c.fillStyle = '#6a1f3a';
      c.fillRect(4, 7, 8, 3);
      c.fillStyle = '#e8b870';
      c.fillRect(4, 8, 8, 1);
      c.fillRect(5, 7, 1, 3);
      c.fillRect(8, 7, 1, 3);
      c.fillRect(11, 7, 1, 3);
      break;
    case 'woolCoat':
      // A long cream coat with a dark collar and buttons.
      c.fillStyle = '#d8cdb4';
      c.fillRect(4, 3, 8, 12);
      c.fillRect(1, 4, 3, 8);
      c.fillRect(12, 4, 3, 8);
      c.fillStyle = '#b8a98a';
      c.fillRect(1, 11, 3, 1);
      c.fillRect(12, 11, 3, 1);
      c.fillRect(4, 14, 8, 1);
      c.fillRect(8, 5, 1, 9);
      c.fillStyle = '#5a4636';
      c.fillRect(5, 2, 6, 2);
      c.fillRect(7, 6, 1, 1);
      c.fillRect(7, 9, 1, 1);
      c.fillRect(7, 12, 1, 1);
      break;
    case 'linenRobe':
      // A loose pale robe with a coloured sash.
      c.fillStyle = '#f0ead8';
      c.fillRect(4, 2, 8, 13);
      c.fillRect(2, 4, 2, 6);
      c.fillRect(12, 4, 2, 6);
      c.fillRect(3, 12, 10, 3);
      c.fillStyle = '#d0c6a8';
      c.fillRect(7, 3, 1, 12);
      c.fillRect(3, 14, 10, 1);
      c.fillStyle = '#3f8f8a';
      c.fillRect(4, 8, 8, 2);
      c.fillRect(9, 10, 1, 3);
      break;
    case 'steelSword':
      // A long bright blade with a gilt guard.
      c.fillStyle = '#a8b8ca';
      c.fillRect(7, 0, 2, 11);
      c.fillStyle = '#f2f8ff';
      c.fillRect(7, 0, 1, 10);
      c.fillStyle = '#e8c35a';
      c.fillRect(4, 11, 8, 1);
      c.fillRect(4, 10, 1, 1);
      c.fillRect(11, 10, 1, 1);
      c.fillStyle = '#2f3a5a';
      c.fillRect(7, 12, 2, 2);
      c.fillStyle = '#e8c35a';
      c.fillRect(7, 14, 2, 1);
      break;
    case 'plateArmor':
      // A polished breastplate with broad shoulders.
      c.fillStyle = '#8696a8';
      c.fillRect(3, 3, 10, 11);
      c.fillRect(1, 3, 2, 5);
      c.fillRect(13, 3, 2, 5);
      c.fillStyle = '#b8c8da';
      c.fillRect(4, 4, 4, 6);
      c.fillRect(1, 3, 2, 1);
      c.fillRect(13, 3, 2, 1);
      c.fillStyle = '#eaf4ff';
      c.fillRect(5, 5, 1, 4);
      c.fillStyle = '#5f6f82';
      c.fillRect(8, 4, 1, 9);
      c.fillRect(3, 10, 10, 1);
      c.fillStyle = '#3a4452';
      c.fillRect(6, 3, 4, 1);
      c.fillStyle = '#e8c35a';
      c.fillRect(3, 13, 10, 1);
      break;
    case 'jewelry':
      // A silver ring set with a red stone.
      c.fillStyle = '#8a94a0';
      c.fillRect(4, 7, 8, 1);
      c.fillRect(3, 8, 2, 5);
      c.fillRect(11, 8, 2, 5);
      c.fillRect(4, 13, 8, 2);
      c.fillStyle = '#e4eaf0';
      c.fillRect(4, 7, 2, 1);
      c.fillRect(3, 8, 1, 4);
      c.fillRect(5, 13, 4, 1);
      c.fillStyle = '#8f1f2a';
      c.fillRect(6, 2, 4, 5);
      c.fillStyle = '#e04a4a';
      c.fillRect(6, 2, 3, 4);
      c.fillStyle = '#ffc0c0';
      c.fillRect(6, 2, 1, 2);
      break;
    case 'bread':
      c.fillStyle = '#9c5e2a';
      c.fillRect(3, 7, 10, 6);
      c.fillRect(4, 6, 8, 1);
      c.fillStyle = '#c8873e';
      c.fillRect(4, 7, 8, 2);
      c.fillStyle = '#e8b870';
      c.fillRect(5, 8, 1, 3);
      c.fillRect(8, 8, 1, 3);
      c.fillRect(11, 8, 1, 3);
      break;
    case 'driedMeat':
      c.fillStyle = '#6a2e22';
      c.fillRect(3, 5, 3, 9);
      c.fillRect(7, 4, 3, 10);
      c.fillRect(11, 6, 3, 8);
      c.fillStyle = '#8a4434';
      c.fillRect(3, 5, 1, 9);
      c.fillRect(7, 4, 1, 10);
      c.fillRect(11, 6, 1, 8);
      break;
    case 'driedBerries':
      c.fillStyle = '#5a2438';
      [
        [4, 8],
        [7, 6],
        [10, 9],
        [6, 11],
        [9, 12],
      ].forEach(([x, y]) => c.fillRect(x, y, 2, 2));
      c.fillStyle = '#7a3a52';
      c.fillRect(7, 6, 1, 1);
      c.fillRect(10, 9, 1, 1);
      break;
    case 'clay':
      c.fillStyle = '#9c5a3c';
      c.fillRect(3, 8, 10, 5);
      c.fillRect(5, 6, 6, 2);
      c.fillStyle = '#b8714f';
      c.fillRect(5, 6, 4, 1);
      c.fillRect(3, 8, 3, 1);
      break;
    case 'bricks':
      c.fillStyle = '#8a4430';
      c.fillRect(2, 10, 6, 3);
      c.fillRect(8, 10, 6, 3);
      c.fillRect(5, 6, 6, 3);
      c.fillStyle = '#c06a4a';
      c.fillRect(2, 10, 6, 1);
      c.fillRect(8, 10, 6, 1);
      c.fillRect(5, 6, 6, 1);
      break;
    case 'ironOre':
      c.fillStyle = '#5c5b60';
      c.fillRect(3, 8, 5, 4);
      c.fillRect(8, 6, 5, 6);
      c.fillStyle = '#b0602e';
      c.fillRect(4, 9, 2, 1);
      c.fillRect(9, 8, 3, 2);
      c.fillRect(6, 11, 1, 1);
      break;
    case 'iron':
      // Two dark bars.
      c.fillStyle = '#4a4c52';
      c.fillRect(2, 9, 12, 4);
      c.fillStyle = '#7a7e86';
      c.fillRect(3, 7, 10, 3);
      c.fillStyle = '#a4a8b0';
      c.fillRect(4, 7, 5, 1);
      break;
    case 'ironSword':
      c.fillStyle = '#c4c8d0';
      c.fillRect(7, 1, 2, 10);
      c.fillStyle = '#e8ecf2';
      c.fillRect(7, 1, 1, 9);
      c.fillStyle = '#6a6e76';
      c.fillRect(4, 11, 8, 1);
      c.fillStyle = '#7a5434';
      c.fillRect(7, 12, 2, 3);
      break;
    case 'ironMail':
      c.fillStyle = '#6a6e76';
      c.fillRect(3, 3, 10, 11);
      c.fillRect(1, 4, 2, 5);
      c.fillRect(13, 4, 2, 5);
      c.fillStyle = '#9ca0a8';
      for (let y = 4; y < 14; y += 2) {
        for (let x = 3 + (y % 4 ? 1 : 0); x < 13; x += 2) {
          c.fillRect(x, y, 1, 1);
        }
      }
      c.fillStyle = '#3a3c42';
      c.fillRect(6, 3, 4, 2);
      break;
    case 'stoneBlocks':
      c.fillStyle = '#8a8990';
      c.fillRect(2, 9, 6, 4);
      c.fillRect(8, 9, 6, 4);
      c.fillRect(5, 5, 6, 4);
      c.fillStyle = '#b4b3ba';
      c.fillRect(2, 9, 6, 1);
      c.fillRect(8, 9, 6, 1);
      c.fillRect(5, 5, 6, 1);
      break;
    case 'silver':
      c.fillStyle = '#9aa3ad';
      c.fillRect(3, 9, 10, 4);
      c.fillStyle = '#d8dee5';
      c.fillRect(4, 7, 8, 3);
      c.fillStyle = '#f2f5f8';
      c.fillRect(5, 7, 3, 1);
      break;
    case 'potatoes':
      c.fillStyle = '#a07a3a';
      [
        [3, 9],
        [7, 8],
        [10, 10],
        [5, 11],
      ].forEach(([x, y]) => c.fillRect(x, y, 4, 3));
      c.fillStyle = '#c9a25a';
      [
        [4, 9],
        [8, 8],
        [11, 10],
      ].forEach(([x, y]) => c.fillRect(x, y, 2, 1));
      break;
    case 'meal':
      c.fillStyle = '#e8e4da';
      c.fillRect(2, 8, 12, 5);
      c.fillStyle = '#c3bfb4';
      c.fillRect(3, 12, 10, 1);
      c.fillStyle = '#c96a2e';
      c.fillRect(4, 7, 8, 3);
      c.fillStyle = '#7fb347';
      c.fillRect(6, 7, 2, 1);
      break;
    case 'cotton':
      c.fillStyle = '#f4f1e8';
      [
        [3, 8],
        [7, 6],
        [10, 9],
        [6, 10],
      ].forEach(([x, y]) => c.fillRect(x, y, 4, 4));
      break;
    case 'rawMeat':
      c.fillStyle = '#8f2f3a';
      c.fillRect(3, 7, 10, 6);
      c.fillStyle = '#c4505f';
      c.fillRect(4, 8, 7, 3);
      c.fillStyle = '#f0e0d0';
      c.fillRect(11, 9, 3, 2);
      break;
    case 'fineMeal':
      c.fillStyle = '#e8e2d0';
      c.fillRect(2, 8, 12, 5);
      c.fillStyle = '#c9c1a8';
      c.fillRect(2, 12, 12, 1);
      c.fillStyle = '#c4503a';
      c.fillRect(4, 6, 4, 3);
      c.fillStyle = '#7fbf5a';
      c.fillRect(8, 6, 3, 3);
      c.fillStyle = '#e8b04a';
      c.fillRect(10, 7, 2, 2);
      break;
    case 'tunic':
    case 'parka': {
      const parka = key === 'parka';
      c.fillStyle = parka ? '#8a5a32' : '#5d7fa8';
      c.fillRect(4, 3, 8, 11);
      c.fillRect(1, 4, 3, 7);
      c.fillRect(12, 4, 3, 7);
      c.fillStyle = parka ? '#e8dcc0' : '#41618a';
      c.fillRect(5, 2, 6, 2);
      if (parka) {
        c.fillRect(1, 10, 3, 1);
        c.fillRect(12, 10, 3, 1);
        c.fillRect(4, 13, 8, 1);
      }
      break;
    }
    case 'rawFish':
      c.fillStyle = '#6f8fa8';
      c.fillRect(3, 8, 8, 4);
      c.fillRect(2, 9, 1, 2);
      c.fillStyle = '#9cb8cc';
      c.fillRect(4, 8, 6, 1);
      c.fillStyle = '#56738a';
      c.fillRect(11, 7, 1, 2);
      c.fillRect(11, 11, 1, 2);
      c.fillRect(12, 6, 1, 8);
      c.fillStyle = '#1e1d21';
      c.fillRect(4, 9, 1, 1);
      break;
    case 'leather':
      c.fillStyle = '#7a4e2a';
      c.fillRect(2, 6, 12, 7);
      c.fillRect(1, 7, 1, 4);
      c.fillRect(14, 8, 1, 3);
      c.fillStyle = '#9a6a3a';
      c.fillRect(3, 7, 10, 2);
      break;
    case 'shortBow':
      c.fillStyle = '#8a6038';
      c.fillRect(5, 3, 2, 10);
      c.fillRect(6, 2, 2, 1);
      c.fillRect(6, 13, 2, 1);
      c.fillStyle = '#e8e4da';
      c.fillRect(8, 2, 1, 12);
      break;
    case 'longbow':
      c.fillStyle = '#7a5434';
      c.fillRect(5, 1, 2, 14);
      c.fillRect(6, 0, 2, 1);
      c.fillRect(6, 15, 2, 1);
      c.fillStyle = '#e8e4da';
      c.fillRect(9, 0, 1, 16);
      break;
    case 'crossbow':
      c.fillStyle = '#6b4423';
      c.fillRect(7, 3, 2, 11);
      c.fillStyle = '#9aa0a6';
      c.fillRect(2, 5, 12, 2);
      c.fillStyle = '#e8e4da';
      c.fillRect(2, 7, 1, 2);
      c.fillRect(13, 7, 1, 2);
      c.fillRect(3, 9, 10, 1);
      break;
    case 'knife':
      c.fillStyle = '#c9ced4';
      c.fillRect(7, 2, 2, 8);
      c.fillRect(8, 1, 1, 1);
      c.fillStyle = '#5a3a1f';
      c.fillRect(6, 10, 4, 1);
      c.fillRect(7, 11, 2, 4);
      break;
    case 'club':
      c.fillStyle = '#7a5434';
      c.fillRect(7, 6, 2, 9);
      c.fillStyle = '#8a6038';
      c.fillRect(5, 1, 6, 6);
      c.fillStyle = '#6b4423';
      c.fillRect(6, 2, 1, 1);
      c.fillRect(9, 4, 1, 1);
      break;
    case 'spear':
      c.fillStyle = '#7a5434';
      c.fillRect(7, 4, 2, 12);
      c.fillStyle = '#8c8b91';
      c.fillRect(6, 1, 4, 4);
      c.fillRect(7, 0, 2, 1);
      break;
    case 'leatherArmor':
      c.fillStyle = '#8a5a34';
      c.fillRect(3, 3, 10, 10);
      c.fillRect(1, 3, 2, 4);
      c.fillRect(13, 3, 2, 4);
      c.fillStyle = '#6b4423';
      c.fillRect(6, 3, 4, 2);
      c.fillRect(3, 8, 10, 1);
      break;
    case 'scaleArmor':
      c.fillStyle = '#8c8b91';
      c.fillRect(3, 3, 10, 10);
      c.fillRect(1, 3, 2, 4);
      c.fillRect(13, 3, 2, 4);
      c.fillStyle = '#b4b3ba';
      for (let y = 4; y < 13; y += 3) {
        for (let x = 3 + ((y / 3) % 2); x < 13; x += 3) {
          c.fillRect(x, y, 2, 1);
        }
      }
      c.fillStyle = '#6b6a70';
      c.fillRect(6, 3, 4, 2);
      break;
    case 'recurveBow':
      c.fillStyle = '#6b4423';
      c.fillRect(4, 2, 2, 2);
      c.fillRect(3, 4, 2, 8);
      c.fillRect(4, 12, 2, 2);
      c.fillRect(6, 1, 2, 1);
      c.fillRect(6, 14, 2, 1);
      c.fillStyle = '#e8e4da';
      c.fillRect(8, 1, 1, 14);
      break;
    case 'herbalMedicine':
      c.fillStyle = '#e8e4da';
      c.fillRect(3, 6, 10, 8);
      c.fillStyle = '#c3bfb4';
      c.fillRect(3, 13, 10, 1);
      c.fillStyle = '#3f8f6a';
      c.fillRect(7, 7, 2, 6);
      c.fillRect(5, 9, 6, 2);
      break;
    case 'cloth':
      c.fillStyle = '#5c86b8';
      c.fillRect(2, 7, 12, 6);
      c.fillStyle = '#7aa3d4';
      c.fillRect(2, 7, 12, 2);
      c.fillStyle = '#41658f';
      c.fillRect(2, 11, 12, 1);
      break;
    case 'berries':
      c.fillStyle = '#8a5a2e';
      c.fillRect(3, 10, 10, 3);
      c.fillStyle = '#d43a5a';
      [
        [4, 8],
        [6, 7],
        [8, 8],
        [10, 7],
        [5, 9],
        [9, 9],
        [11, 9],
      ].forEach(([x, y]) => c.fillRect(x, y, 2, 2));
      break;
  }
}

// The marks over an animal: a crosshair for the hunt, a ring for taming (11 pixels across, the middle pixel at the
// centre), and a collar on a tame one (4 by 2). As images they're drawn in a batch with everything else: as shapes
// drawn afresh every frame, a whole map of game marked for the hunt was a tenth of a zoomed-out frame.
export const MARK_SIZE = 11;
function createMarkTextures(scene: Phaser.Scene): void {
  const ring = (c: CanvasRenderingContext2D) => {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(Math.hypot(dx, dy) - 3) < 0.5) {
          c.fillRect(5 + dx, 5 + dy, 1, 1);
        }
      }
    }
  };
  const hunt = scene.textures.createCanvas('mark-hunt', MARK_SIZE, MARK_SIZE)!;
  const h = hunt.getContext();
  h.fillStyle = 'rgba(255, 92, 92, 0.9)';
  ring(h);
  h.fillRect(0, 5, 4, 1);
  h.fillRect(7, 5, 4, 1);
  h.fillRect(5, 0, 1, 4);
  h.fillRect(5, 7, 1, 4);
  hunt.refresh();
  const taming = scene.textures.createCanvas('mark-taming', MARK_SIZE, MARK_SIZE)!;
  const t = taming.getContext();
  t.fillStyle = 'rgba(143, 227, 107, 0.9)';
  ring(t);
  taming.refresh();
  const collar = scene.textures.createCanvas('mark-collar', 4, 2)!;
  const c = collar.getContext();
  c.fillStyle = '#d94b4b';
  c.fillRect(0, 0, 4, 1);
  c.fillStyle = '#ffd166';
  c.fillRect(2, 1, 1, 1);
  collar.refresh();
}

function createPawnTextures(scene: Phaser.Scene): void {
  createAnimalTextures(scene);
  createMarkTextures(scene);

  // Raiders: a hooded head over the same tintable body.
  const hood = scene.textures.createCanvas('raider-head', TILE, TILE)!;
  const r = hood.getContext();
  r.fillStyle = '#4a3a34';
  r.fillRect(4, 1, 8, 6);
  r.fillStyle = '#d8b48c';
  r.fillRect(6, 3, 4, 3);
  r.fillStyle = '#ff5c5c';
  r.fillRect(6, 4, 1, 1);
  r.fillRect(9, 4, 1, 1);
  hood.refresh();

  const body = scene.textures.createCanvas('pawn-body', TILE, TILE)!;
  const b = body.getContext();
  b.fillStyle = '#ffffff';
  b.fillRect(5, 7, 6, 6);
  b.fillRect(4, 8, 8, 4);
  b.fillStyle = '#d0d0d0';
  b.fillRect(5, 12, 6, 1);
  body.refresh();

  const head = scene.textures.createCanvas('pawn-head', TILE, TILE)!;
  const h = head.getContext();
  h.fillStyle = '#f1c9a0';
  h.fillRect(5, 2, 6, 5);
  h.fillStyle = '#4a3020';
  h.fillRect(5, 1, 6, 2);
  h.fillRect(5, 1, 1, 4);
  h.fillStyle = '#222';
  h.fillRect(7, 4, 1, 1);
  h.fillRect(9, 4, 1, 1);
  head.refresh();

  // The ship that answers the beacon: a stubby lander on its legs, 32 pixels across.
  const ship = scene.textures.createCanvas('ship', TILE * 2, TILE * 2)!;
  const s = ship.getContext();
  s.fillStyle = 'rgba(0,0,0,0.3)';
  s.fillRect(4, 27, 24, 4);
  s.fillStyle = '#4a4e5a';
  s.fillRect(5, 22, 2, 7);
  s.fillRect(25, 22, 2, 7);
  s.fillRect(3, 28, 6, 1);
  s.fillRect(23, 28, 6, 1);
  s.fillStyle = '#c8ccd6';
  s.fillRect(8, 8, 16, 16);
  s.fillRect(10, 5, 12, 3);
  s.fillRect(13, 2, 6, 3);
  s.fillStyle = '#e8ecf2';
  s.fillRect(9, 9, 6, 13);
  s.fillStyle = '#7fe0ff';
  s.fillRect(13, 10, 6, 4);
  s.fillStyle = '#d94b4b';
  s.fillRect(8, 18, 16, 2);
  s.fillStyle = '#5a5e6a';
  s.fillRect(14, 20, 4, 4);
  s.fillStyle = '#ffb060';
  s.fillRect(12, 24, 8, 2);
  ship.refresh();

  // Shadow and feet, apart from the rest so they can stride: standing, then each foot forward.
  for (const [frame, left, right] of [
    [0, 13, 13],
    [1, 12, 14],
    [2, 14, 12],
  ]) {
    const legs = scene.textures.createCanvas(`pawn-legs-${frame}`, TILE, TILE)!;
    const l = legs.getContext();
    l.fillStyle = 'rgba(0,0,0,0.3)';
    l.fillRect(4, 14, 8, 2);
    l.fillStyle = '#3a3a48';
    l.fillRect(5, left, 2, 15 - left);
    l.fillRect(9, right, 2, 15 - right);
    legs.refresh();
  }
}
