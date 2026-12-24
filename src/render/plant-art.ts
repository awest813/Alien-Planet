import { hash2 } from '../sim/rng';
import { Ctx, clump, dot } from './pixels';
import type { Land } from './ground-art';

// Trees, bushes and crops.

// A tree stands on its own tile and its crown reaches up over the one behind it: drawn 32 tall and cut in two.
export const TREE_KINDS = 5;
const ROUND = 0;
const TALL = 1;
const PINE = 2;
const THORN = 3;
const BIRCH = 4;

// The kinds that grow in each land, by how common.
const GROVES: Record<Land, readonly number[]> = {
  temperate: [ROUND, ROUND, TALL, BIRCH, PINE],
  tundra: [PINE, PINE, PINE, PINE, BIRCH],
  desert: [THORN],
  forest: [ROUND, TALL, TALL, PINE, PINE],
};
export function treeKind(x: number, y: number, land: Land): number {
  const kinds = GROVES[land];
  return kinds[Math.floor(hash2(x, y, 61) * kinds.length)];
}

type Leaves = readonly [string, string, string, string];
// Spring, summer, autumn; in winter the leaves are down (pines and thorns keep theirs, frosted).
const LEAVES: Record<number, readonly Leaves[]> = {
  [ROUND]: [
    ['#84b454', '#5f9640', '#467a33', '#2d5527'],
    ['#6fa348', '#4e8638', '#386a2d', '#234a22'],
    ['#eda24c', '#cf7634', '#a45428', '#6b331c'],
  ],
  [TALL]: [
    ['#94be5c', '#6fa046', '#528337', '#355c29'],
    ['#79a84c', '#588c3c', '#407030', '#284e24'],
    ['#f0c654', '#d29c3a', '#a8742c', '#6e481e'],
  ],
  [PINE]: [
    ['#5c9060', '#3f7449', '#2d5a3a', '#1b3d29'],
    ['#548858', '#3a6c43', '#295335', '#183826'],
    ['#588258', '#3f6844', '#2d5035', '#1b3727'],
    ['#e4edf0', '#9db8b2', '#54776a', '#29463d'],
  ],
  [THORN]: [
    ['#a4ac5c', '#828e46', '#636f36', '#434c26'],
    ['#9ca252', '#7b843f', '#5e6732', '#404824'],
    ['#b0a050', '#8e7e3e', '#6d6030', '#4a4122'],
    ['#c6caae', '#989e78', '#6b7152', '#464b36'],
  ],
  [BIRCH]: [
    ['#b4cf6c', '#8fb350', '#6c933e', '#46682c'],
    ['#9cbf5c', '#7aa348', '#5b8438', '#3a5d28'],
    ['#f6d866', '#e0b43e', '#b8862e', '#7a551f'],
  ],
};

export function drawTree(c: Ctx, kind: number, season: number): void {
  const bare = season === 3 && kind !== PINE && kind !== THORN;
  c.fillStyle = 'rgba(14,18,20,0.28)';
  c.beginPath();
  c.ellipse(9, 29.5, bare ? 4.5 : 6.5, 2.2, 0, 0, Math.PI * 2);
  c.fill();
  const [bark, lit, shade] = kind === BIRCH ? ['#d8d4c8', '#f2efe6', '#8f8a80'] : ['#69472a', '#8b6440', '#442c1a'];
  const trunk = (top: number, wide = 2) => {
    dot(c, 7, top, bark, wide, 30 - top);
    dot(c, 7, top, lit, 1, 30 - top);
    dot(c, 7 + wide, top + 2, shade, 1, 28 - top);
    dot(c, 6, 29, bark);
    dot(c, 8 + wide, 29, shade);
    if (kind === BIRCH) {
      for (let y = top + 1; y < 29; y += 3) {
        dot(c, 7 + (y % 2), y, '#4a463f');
      }
    }
  };
  if (bare) {
    trunk(14);
    // Branches, each with snow along the top.
    for (const [x, y, w, h] of [
      [4, 17, 1, 3],
      [5, 19, 2, 1],
      [3, 14, 1, 3],
      [10, 16, 1, 3],
      [9, 18, 2, 1],
      [11, 13, 1, 4],
      [12, 11, 1, 2],
      [6, 11, 1, 4],
      [9, 10, 1, 5],
      [5, 9, 1, 2],
      [2, 13, 1, 2],
    ]) {
      dot(c, x, y, kind === BIRCH ? '#a09a90' : '#5c4028', w, h);
      dot(c, x, y - 1, '#e8eff2', w, 1);
    }
    return;
  }
  const leaves = LEAVES[kind][season];
  if (kind === PINE) {
    trunk(26);
    // Tiers of boughs, each wider than the one above and overhanging it.
    for (const [top, half] of [
      [19, 6.5],
      [13, 5.5],
      [8, 4],
    ]) {
      for (let row = 0; row < 8; row++) {
        const w = Math.max(1, Math.round((half * (row + 1)) / 8 + (row % 3 === 2 ? 0.6 : 0)));
        for (let x = 8 - w; x < 8 + w; x++) {
          const side = (x + 0.5 - 8) / half;
          const light = -side - row / 9 + (hash2(x, top + row, 88) - 0.5) * 0.7;
          const tone = row === 7 || x === 7 + w ? 3 : light > 0.25 ? 0 : light > -0.45 ? 1 : 2;
          dot(c, x, top + row, leaves[tone]);
        }
      }
    }
    dot(c, 7, 6, leaves[1], 1, 2);
    dot(c, 8, 7, leaves[2]);
  } else if (kind === THORN) {
    // Flat-topped, on a forked trunk.
    trunk(22, 1);
    dot(c, 5, 20, bark, 1, 3);
    dot(c, 6, 22, bark, 1, 2);
    dot(c, 10, 19, bark, 1, 3);
    dot(c, 9, 21, bark, 1, 2);
    clump(c, 5.5, 18, 5, 2.8, leaves, 12);
    clump(c, 10.5, 16.5, 5, 2.8, leaves, 13);
  } else if (kind === ROUND) {
    trunk(23);
    clump(c, 8, 20, 6.8, 5.2, leaves, 21);
    clump(c, 5.5, 17, 4.8, 4.4, leaves, 22);
    clump(c, 10, 15.5, 5, 4.6, leaves, 23);
    clump(c, 7.4, 13, 4.4, 3.8, leaves, 24);
  } else {
    trunk(22, kind === BIRCH ? 1 : 2);
    clump(c, 8, 19.5, 5.2, 5.4, leaves, 31 + kind);
    clump(c, 7.4, 14, 5, 5.4, leaves, 34 + kind);
    clump(c, 8.2, 9.5, 3.7, 4, leaves, 37 + kind);
  }
}

export function drawBush(c: Ctx): void {
  c.fillStyle = 'rgba(14,18,20,0.28)';
  c.beginPath();
  c.ellipse(8.5, 13, 6, 2, 0, 0, Math.PI * 2);
  c.fill();
  const leaves = ['#79a850', '#54883c', '#3c6b30', '#264a24'] as const;
  clump(c, 5, 10, 4, 3.6, leaves, 51);
  clump(c, 11, 10, 4, 3.6, leaves, 52);
  clump(c, 8, 8, 4.6, 4, leaves, 53);
  for (const [x, y] of [
    [4, 9],
    [7, 6],
    [10, 8],
    [7, 11],
    [12, 11],
  ]) {
    dot(c, x, y, '#a3243f', 2, 2);
    dot(c, x, y, '#ec5f7c');
  }
}

// A sown tile through its three stages: furrows, then rows of the crop.
export function drawCrop(c: Ctx, key: string, stage: number): void {
  // Turned earth, in furrows across the tile that run on into the next.
  for (let y = 0; y < 16; y++) {
    const tone = ['#6f5238', '#5f452e', '#4e3825', '#5a412b'][y % 4];
    dot(c, 0, y, tone, 16, 1);
  }
  for (let k = 0; k < 9; k++) {
    dot(c, Math.floor(hash2(k, 1, 71) * 15), Math.floor(hash2(k, 2, 71) * 16), '#7f6146', 2, 1);
  }
  const plant = (x: number, foot: number) => {
    dot(c, x - 1, foot, 'rgba(20,12,8,0.35)', 4, 1);
    const up = (dx: number, dy: number, color: string, w = 1, h = 1) => dot(c, x + dx, foot - dy, color, w, h);
    if (stage === 0) {
      up(0, 1, '#6fae48', 1, 1);
      up(1, 2, '#94cc62', 1, 1);
      return;
    }
    const ripe = stage === 2;
    switch (key) {
      case 'grainPlant': {
        const h = ripe ? 6 : 4;
        const stalk = ripe ? '#c09a42' : '#7f9c42';
        for (const dx of [-1, 0, 2]) {
          up(dx, h - (dx ? 1 : 0), stalk, 1, h - (dx ? 1 : 0));
          up(dx, h - (dx ? 1 : 0), ripe ? '#f2d26e' : '#a4bc5c', 1, ripe ? 3 : 1);
        }
        break;
      }
      case 'cottonPlant':
        up(-1, 3, '#4c7434', 4, 3);
        up(0, 4, '#6b9546', 2, 2);
        if (ripe) {
          up(-1, 4, '#fbf8f0', 2, 2);
          up(2, 3, '#e6e0d4', 1, 2);
          up(1, 5, '#fbf8f0', 1, 1);
        }
        break;
      case 'healrootPlant':
        up(0, 4, '#2f6f55', 1, 4);
        up(-1, 3, '#4a9a78', 1, 2);
        up(1, 3, '#4a9a78', 1, 2);
        up(2, 4, '#3b8466', 1, 1);
        if (ripe) {
          up(-1, 5, '#dff0a4', 1, 1);
          up(0, 6, '#f4ffc4', 1, 2);
          up(2, 5, '#dff0a4', 1, 1);
        }
        break;
      default:
        // Potatoes: a low leafy mound, in flower when ready.
        up(-1, 2, '#3f7a30', 4, 2);
        up(-1, 3, '#5fa044', 3, 1);
        up(0, 4, '#7dbc58', 2, 1);
        up(2, 3, '#4a8a38', 1, 1);
        if (ripe) {
          up(0, 5, '#f4ecd0', 1, 1);
          up(2, 4, '#e6bc58', 1, 1);
          up(-1, 4, '#f4ecd0', 1, 1);
        }
    }
  };
  if (key === 'poplarPlant') {
    // Young poplars in rows: whips at first, slim trees by the time they're ready to cut.
    const h = 4 + stage * 4;
    for (const x of [3, 8, 13]) {
      dot(c, x - 1, 14, 'rgba(20,12,8,0.35)', 4, 1);
      dot(c, x, 15 - h, '#8d8068', 1, h);
      for (let y = 15 - h; y < 13 - stage; y++) {
        dot(c, x - 1, y, y % 2 ? '#7cb254' : '#5a9440');
        dot(c, x, y, '#5a9440');
        dot(c, x + 1, y, '#3b7030');
      }
    }
    return;
  }
  for (const [x, y] of [
    [2, 7],
    [7, 7],
    [12, 7],
    [2, 15],
    [7, 15],
    [12, 15],
  ]) {
    plant(x, y);
  }
}
