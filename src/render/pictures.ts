import { Ctx, dot } from './pixels';
import { TILE } from './tileset-layout';

// Items and buildings drawn as pictures: a letter a pixel, each standing for a colour, '.' for none.
interface Picture {
  colors: Record<string, string>;
  // (From this row down; the rows above are empty.)
  top: number;
  rows: string[];
}

const BOW = { w: '#8a6038', d: '#5f3f22', g: '#c9a06a', s: '#e8e4da' };

export const PICTURES: Record<string, Picture> = {
  // ---- Items ----
  spear: {
    colors: { l: '#dfe4ea', s: '#9aa0a8', b: '#c9a06a', w: '#94683d', d: '#6b4726' },
    top: 0,
    rows: [
      '.......l........',
      '.......ls.......',
      '......lls.......',
      '......llss......',
      '......llss......',
      '.......ls.......',
      '.......bb.......',
      '.......bb.......',
      ...Array<string>(8).fill('.......wd.......'),
    ],
  },
  shortBow: {
    colors: BOW,
    top: 2,
    rows: [
      '........ww......',
      '.......wds......',
      '......wd.s......',
      '.....wd..s......',
      '.....wd..s......',
      '.....gg..s......',
      '.....gg..s......',
      '.....wd..s......',
      '.....wd..s......',
      '......wd.s......',
      '.......wds......',
      '........ww......',
    ],
  },
  longbow: {
    colors: { ...BOW, w: '#7a5434', d: '#4e331b' },
    top: 0,
    rows: [
      '........ww......',
      '.......wds......',
      '......wd.s......',
      '......wd.s......',
      '.....wd..s......',
      '.....wd..s......',
      '.....gg..s......',
      '.....gg..s......',
      '.....gg..s......',
      '.....gg..s......',
      '.....wd..s......',
      '.....wd..s......',
      '......wd.s......',
      '......wd.s......',
      '.......wds......',
      '........ww......',
    ],
  },
  // A pail, full to near the brim.
  milk: {
    colors: { h: '#8c9197', w: '#c08a54', m: '#fbf8f0', M: '#dcd6c8', b: '#946238', B: '#7a4e2b', i: '#6f757c' },
    top: 3,
    rows: [
      '.....hhhhhh.....',
      '....h......h....',
      '...h........h...',
      '...wwwwwwwwww...',
      '...wmmmmmmmmw...',
      '...wmmMMMMmmw...',
      '...wwwwwwwwww...',
      '...bbBbbBbbBB...',
      '...iiiiiiiiii...',
      '....bBbbBbBB....',
      '....iiiiiiii....',
    ],
  },
  // A two-handled jar with a painted band.
  pottery: {
    colors: { h: '#d58a64', o: '#b8643f', d: '#7f3f28', c: '#ecdfc2', C: '#4f7f94' },
    top: 2,
    rows: [
      '.....hhhhhh.....',
      '......oood......',
      '...oo.hood.oo...',
      '...o.hhoood.o...',
      '...oohhoooodo...',
      '....hhoooood....',
      '....cCcCcCcC....',
      '....CcCcCcCc....',
      '....hhoooood....',
      '.....hooood.....',
      '......hood......',
      '.....dddddd.....',
    ],
  },
  // An open boll in its husk.
  cotton: {
    colors: { w: '#ffffff', W: '#f1ede2', g: '#cfc8b8', b: '#8a6038', d: '#5f3f22' },
    top: 3,
    rows: [
      '.....www.ww.....',
      '....wWWWwWWw....',
      '...wWWWWWWWWW...',
      '...wWWgWWWgWW...',
      '...WWWgWWWgWg...',
      '...WWgWWWgWWg...',
      '....WWgWWgWg....',
      '...bgWWggWggb...',
      '...dbbggggbbd...',
      '....ddbbbbdd....',
      '......d.dd......',
      '.......d........',
    ],
  },
  // A carrying box, a hammer and a saw in it.
  toolKit: {
    colors: {
      i: '#9aa0a8',
      I: '#6f757c',
      w: '#c08a54',
      s: '#d3d8de',
      b: '#b5533c',
      B: '#97402d',
      d: '#6d2c1f',
      o: '#e0b860',
      h: '#5a5f68',
    },
    top: 2,
    rows: [
      '..iiii.....ss...',
      '..IIII....sss...',
      '...ww....sss....',
      '...ww.hhhhhh....',
      '...ww.h.ss.h....',
      '..bbbbbbbbbbbb..',
      '..bBBBBBBBBBBd..',
      '..bBBBBooBBBBd..',
      '..bBBBBooBBBBd..',
      '..bBBBBBBBBBBd..',
      '..dddddddddddd..',
    ],
  },
  stone: {
    colors: { l: '#a5a4ac', s: '#7b7a82', d: '#55545b' },
    top: 5,
    rows: [
      '.......lll......',
      '.....llsssl.....',
      '....lsssssss....',
      '...lssdsssssd...',
      '..lsssdssssdd...',
      '..ssssddssssdd..',
      '..sssssdsssddd..',
      '...dddddddddd...',
    ],
  },
  // ---- Buildings ----
  // Two rings on top, one lit, over an oven with a glowing window.
  stove: {
    colors: {
      t: '#77767e',
      T: '#8f8e97',
      k: '#26252a',
      r: '#ff8a3d',
      b: '#4a494f',
      d: '#2e2d32',
      s: '#c9c8d0',
      f: '#d9622e',
      y: '#ffc65a',
    },
    top: 1,
    rows: [
      '.TTTTTTTTTTTTTT.',
      '.ttkkkttttkkktt.',
      '.tkrrrkttkkkkkt.',
      '.ttkkkttttkkktt.',
      '.tttttttttttttt.',
      '.dddddddddddddd.',
      '.bsbsbbbbbbsbsb.',
      '.bbbbbbbbbbbbbb.',
      '.bbssssssssssbb.',
      '.bbkkkkkkkkkkbb.',
      '.bbkffyyyyffkbb.',
      '.bbkkkkkkkkkkbb.',
      '.bbbbbbbbbbbbbb.',
      '.dddddddddddddd.',
    ],
  },
  windTurbine: {
    colors: { w: '#eef1f5', g: '#b8bec8', h: '#5a5f68', H: '#7b818b', m: '#a2a8b2', M: '#7b818b' },
    top: 0,
    rows: [
      '.......wg.......',
      '.......wg.......',
      '.......wg.......',
      '.......wg.......',
      '.......wg.......',
      '......HHhh......',
      '.....wHHhhw.....',
      '....wwhhhhwg....',
      '...wwg.mM.wwg...',
      '..wwg..mM..wwg..',
      '.wwg...mM...wwg.',
      '.......mM.......',
      '.......mM.......',
      '......mmMM......',
      '.....hhhhhh.....',
    ],
  },
  // From the front: a pleated back, a cushion and two arms.
  armchair: {
    colors: { r: '#8a3341', R: '#a3404f', a: '#b34c5c', A: '#6d2733', L: '#cf6b79', c: '#bb5463', w: '#4a2f18' },
    top: 1,
    rows: [
      '....aaaaaaaa....',
      '...aRRRRRRRRr...',
      '...aRRARRARRr...',
      '...aRRARRARRr...',
      '...aRRARRARRr...',
      '.aaaRRRRRRRRaaa.',
      '.aRAAAAAAAAAARr.',
      '.aRLLLLLLLLLLRr.',
      '.aRccccccccccRr.',
      '.aRccccccccccRr.',
      '.aRAAAAAAAAAARr.',
      '.aRRRRRRRRRRRRr.',
      '.rrrrrrrrrrrrrr.',
      '..ww........ww..',
    ],
  },
  // A rod propped on a little jetty, its float in the water.
  fishingSpot: {
    colors: {
      r: '#c9a06a',
      l: '#e6e9ee',
      R: '#e5484d',
      W: '#ffffff',
      k: '#5a5f68',
      p: '#b07c4a',
      P: '#8f6038',
      d: '#5f3f22',
    },
    top: 0,
    rows: [
      '............rr..',
      '..........rr.l..',
      '.........r...l..',
      '........r....l..',
      '......rr.....l..',
      '.....r.......R..',
      '....r........W..',
      '..kkr...........',
      '..kk............',
      '.pppppppppppppp.',
      '.PPPPdPPPPdPPPP.',
      '.pppppppppppppp.',
      '.PPdPPPPdPPPPdP.',
      '.dddddddddddddd.',
      '..dd........dd..',
    ],
  },
  // A wooden chest, open, packed with ice.
  icebox: {
    colors: {
      w: '#b8854f',
      i: '#9ad1ff',
      W: '#effaff',
      I: '#6aa6dc',
      b: '#a06d3e',
      B: '#86582f',
      d: '#553519',
      m: '#8c9197',
      k: '#dfe4ea',
    },
    top: 1,
    rows: [
      '.wwwwwwwwwwwwww.',
      '.wiWWiIiWWiIiiw.',
      '.wiWiiIiWiiIiiw.',
      '.wIIIIIIIIIIIIw.',
      '.wWWiIiWWiIiWiw.',
      '.wiiiIiiiiIiiiw.',
      '.wwwwwwwwwwwwww.',
      '.mbbbbbbbbbbbbm.',
      '.mBBBBkkkkBBBBm.',
      '.mbbbbbbbbbbbbm.',
      '.mBBBBBBBBBBBBm.',
      '.mbbbbbbbbbbbbm.',
      '.dddddddddddddd.',
    ],
  },
};

export function drawPicture(c: Ctx, key: string): boolean {
  const picture = PICTURES[key];
  if (!picture) {
    return false;
  }
  picture.rows.forEach((row, y) => {
    for (let x = 0; x < TILE; x++) {
      if (row[x] !== '.') {
        dot(c, x, picture.top + y, picture.colors[row[x]]);
      }
    }
  });
  return true;
}

// ---- Floors, whose patterns run on from tile to tile ----

// Bricks in a basket weave, in pairs.
export function drawBrickFloor(c: Ctx): void {
  dot(c, 0, 0, '#83563f', TILE, TILE);
  const tones = ['#b8734f', '#ad6946', '#c07c58', '#a9654a', '#b56f4d', '#bd7852', '#a86543', '#b4704f'];
  let k = 0;
  for (const [x, y, upright] of [
    [0, 0, false],
    [8, 0, true],
    [0, 8, true],
    [8, 8, false],
  ] as const) {
    for (const along of [0, 4]) {
      const [bx, by, w, h] = upright ? [x + along, y, 3, 7] : [x, y + along, 7, 3];
      dot(c, bx, by, tones[k++], w, h);
      dot(c, bx, by, 'rgba(255,226,196,0.22)', w, 1);
    }
  }
}

// A woven rug: a small lozenge in the middle of each tile, on a plain field that runs on.
export function drawCarpet(c: Ctx): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      const field = (x + y) % 2 === 0 ? '#9a4242' : '#923c3c';
      dot(c, x, y, d === 4 ? '#c99f52' : d < 2 ? '#d9b97a' : d < 4 ? '#7c2f34' : d > 13 ? '#7c2f34' : field);
    }
  }
}
