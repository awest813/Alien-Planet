import Phaser from 'phaser';
import { hash2 } from '../sim/rng';
import { ELDER } from '../sim/lifespans';
import { Ctx, dot, finish } from './pixels';
import { TILE } from './tileset-layout';

// People and animals.

const SKINS = ['#f3cfa8', '#e5b488', '#c98f62', '#9c6842', '#6d452c'];
const HAIR = ['#2b2220', '#4a3020', '#7a4e28', '#b5793a', '#dcb560', '#9a3f22'];
const GREY = '#c9c8c6';
const STYLES = 5;

function headArt(c: Ctx, skin: string, hair: string, style: number): void {
  dot(c, 5, 2, skin, 6, 5);
  dot(c, 5, 6, 'rgba(60,20,10,0.22)', 6, 1);
  dot(c, 10, 3, 'rgba(60,20,10,0.14)', 1, 3);
  dot(c, 7, 4, '#1c1a1e');
  dot(c, 9, 4, '#1c1a1e');
  // Hair, all with a light on the crown: cropped, parted, long, tied up, curly.
  dot(c, 5, 1, hair, 6, 2);
  if (style === 1) {
    dot(c, 4, 1, hair, 1, 3);
    dot(c, 5, 3, hair, 2, 1);
  } else if (style === 2) {
    dot(c, 4, 1, hair, 1, 7);
    dot(c, 11, 1, hair, 1, 7);
    dot(c, 5, 3, hair, 1, 1);
  } else if (style === 3) {
    dot(c, 6, 0, hair, 4, 1);
    dot(c, 3, 1, hair, 2, 2);
    dot(c, 5, 3, hair, 1, 1);
  } else if (style === 4) {
    dot(c, 4, 0, hair, 8, 2);
    dot(c, 4, 2, hair, 1, 3);
    dot(c, 11, 2, hair, 1, 3);
  } else {
    dot(c, 5, 3, hair, 1, 1);
  }
  dot(c, 6, 1, 'rgba(255,255,255,0.24)', 3, 1);
}

function canvas(scene: Phaser.Scene, key: string, paint: (c: Ctx) => void, outline = 0.6): void {
  const texture = scene.textures.createCanvas(key, TILE, TILE)!;
  const c = texture.getContext();
  paint(c);
  if (outline > 0) {
    finish(c, 0, 0, TILE, outline);
  }
  texture.refresh();
}

// The head someone keeps: hair and skin of their own, by their id, the hair grey once they're old. Drawn the first
// time it's wanted.
export function headTexture(scene: Phaser.Scene, id: number, age = 30): string {
  const pick = (n: number, seed: number) => Math.floor(hash2(id, 5, seed) * n);
  const skin = pick(SKINS.length, 301);
  const hair = age >= ELDER ? HAIR.length : pick(HAIR.length, 302);
  const style = pick(STYLES, 303);
  const key = `pawn-head-${skin}-${hair}-${style}`;
  if (!scene.textures.exists(key)) {
    canvas(scene, key, (c) => headArt(c, SKINS[skin], HAIR[hair] ?? GREY, style));
  }
  return key;
}

export function createFigureTextures(scene: Phaser.Scene): void {
  // Raiders: a hooded head over the same tintable body.
  canvas(scene, 'raider-head', (c) => {
    dot(c, 4, 1, '#43342f', 8, 6);
    dot(c, 5, 0, '#43342f', 6, 1);
    dot(c, 5, 1, '#5f4c44', 4, 1);
    dot(c, 4, 6, '#2c221f', 8, 1);
    dot(c, 6, 3, '#b98d68', 4, 3);
    dot(c, 6, 3, '#6e4f3a', 4, 1);
    dot(c, 6, 4, '#ff5c5c');
    dot(c, 9, 4, '#ff5c5c');
  });
  // White, for tinting: a shirt with sleeves and a belt.
  canvas(scene, 'pawn-body', (c) => {
    dot(c, 5, 7, '#ffffff', 6, 6);
    dot(c, 4, 8, '#f0f0f0', 1, 4);
    dot(c, 11, 8, '#c8c8c8', 1, 4);
    dot(c, 9, 8, '#dcdcdc', 2, 4);
    dot(c, 7, 7, '#b4b4b4', 2, 1);
    dot(c, 5, 11, '#6c6660', 6, 1);
    dot(c, 5, 12, '#bebebe', 6, 1);
  });
  // White, for tinting to the armor's metal or hide: a breastplate, the shirt's
  // own colour (whose it is) showing either side.
  canvas(
    scene,
    'pawn-armor',
    (c) => {
      dot(c, 6, 7, '#e8e8e8', 4, 5);
      dot(c, 6, 8, '#ffffff', 1, 3);
      dot(c, 9, 8, '#b4b4b4', 1, 4);
      dot(c, 6, 10, '#9a9a9a', 4, 1);
      dot(c, 7, 7, '#707070', 2, 1);
    },
    0,
  );
  // Shadow and feet, apart from the rest so they can stride: standing, then each foot forward.
  for (const [frame, left, right] of [
    [0, 13, 13],
    [1, 12, 14],
    [2, 14, 12],
  ]) {
    canvas(
      scene,
      `pawn-legs-${frame}`,
      (c) => {
        c.fillStyle = 'rgba(10,10,20,0.32)';
        c.beginPath();
        c.ellipse(8, 14.6, 5, 1.6, 0, 0, Math.PI * 2);
        c.fill();
        dot(c, 5, left - 1, '#4a4656', 2, 16 - left);
        dot(c, 9, right - 1, '#3e3a4a', 2, 16 - right);
        dot(c, 5, 14, '#2a2226', 2, left > 13 ? 2 : 1);
        dot(c, 9, 14, '#2a2226', 2, right > 13 ? 2 : 1);
      },
      0,
    );
  }
}

// Coats: the main colour, its markings, and the muzzle and belly.
const CAT_COATS = [
  ['#e09a4c', '#b06a2a', '#f8ecd8'],
  ['#8d9098', '#5c5f68', '#e4e4e6'],
  ['#3a363c', '#242026', '#f0eee8'],
  ['#f0e8da', '#c08a52', '#ffffff'],
];
const DOG_COATS = [
  ['#c8935a', '#8a5c30', '#f2e2c6'],
  ['#4a4244', '#2c2628', '#c8905a'],
  ['#efe8dc', '#8a6244', '#ffffff'],
];

// The picture for an animal: strays each keep a coat of their own, by their id.
export const animalTexture = (kind: string, id: number): string =>
  kind === 'cat'
    ? `animal-cat-${id % CAT_COATS.length}`
    : kind === 'dog'
      ? `animal-dog-${id % DOG_COATS.length}`
      : `animal-${kind}`;

// Where a tame one's collar goes: a band at the neck (x, y, width, height), a tag hanging from its front end.
const COLLARS: Record<string, readonly [number, number, number, number]> = {
  deer: [9, 6, 2, 1],
  hare: [8, 8, 2, 1],
  boar: [9, 6, 1, 4],
  wolf: [9, 6, 1, 3],
  fox: [9, 7, 1, 3],
  muskox: [9, 5, 1, 6],
  grouse: [9, 6, 2, 1],
  cat: [9, 8, 2, 1],
  dog: [9, 8, 2, 1],
  bison: [8, 4, 1, 7],
  sloth: [9, 9, 3, 1],
  tiger: [9, 6, 1, 4],
  bear: [8, 5, 1, 6],
  goat: [9, 7, 2, 1],
  camel: [11, 5, 2, 1],
  penguin: [6, 6, 5, 1],
  tortoise: [12, 7, 1, 3],
};
// (One for any kind, though those that can't be tamed never show theirs.)
export const collarTexture = (kind: string): string => `collar-${COLLARS[kind] ? kind : 'deer'}`;

// How much larger than drawn the biggest are shown.
export const ANIMAL_SCALE: Record<string, number> = {
  greatBeast: 1.8,
  bison: 1.25,
  bear: 1.2,
  camel: 1.25,
  tiger: 1.15,
};

// Side-on animals, facing right. Each part in the coat's own tones: `finish` gives them their light and outline.
export function createAnimalTextures(scene: Phaser.Scene): void {
  const draw = (key: string, paint: (c: Ctx) => void) =>
    canvas(scene, `animal-${key}`, (c) => {
      c.fillStyle = 'rgba(10,10,20,0.28)';
      c.beginPath();
      c.ellipse(8, 14.2, 6, 1.5, 0, 0, Math.PI * 2);
      c.fill();
      paint(c);
    });
  for (const [kind, [x, y, w, h]] of Object.entries(COLLARS)) {
    canvas(
      scene,
      `collar-${kind}`,
      (c) => {
        dot(c, x, y, '#d94b4b', w, h);
        dot(c, x + w - 1, y + h, '#ffd166');
      },
      0,
    );
  }
  // Four legs, the far pair darker.
  const legs = (c: Ctx, near: string, far: string, back: number, front: number, top: number, h: number) => {
    dot(c, back + 1, top, far, 1, h - 1);
    dot(c, front - 1, top, far, 1, h - 1);
    dot(c, back, top, near, 1, h);
    dot(c, front, top, near, 1, h);
  };
  draw('deer', (c) => {
    legs(c, '#8a5c32', '#5e3d20', 3, 9, 9, 5);
    dot(c, 3, 6, '#a87440', 7, 3);
    dot(c, 2, 7, '#a87440', 1, 2);
    dot(c, 4, 6, '#c08c54', 5, 1);
    dot(c, 3, 9, '#d9bf98', 6, 1);
    dot(c, 1, 6, '#f0e2c8', 1, 2);
    dot(c, 9, 4, '#a87440', 2, 4);
    dot(c, 10, 3, '#b58049', 3, 2);
    dot(c, 13, 4, '#5a3a20');
    dot(c, 9, 0, '#dcc8a0', 1, 3);
    dot(c, 8, 1, '#dcc8a0');
    dot(c, 11, 0, '#dcc8a0', 1, 3);
    dot(c, 12, 1, '#dcc8a0');
    dot(c, 11, 3, '#1c1a1e');
    dot(c, 5, 7, '#ddc296');
    dot(c, 7, 7, '#ddc296');
  });
  draw('hare', (c) => {
    dot(c, 4, 9, '#ab997f', 6, 4);
    dot(c, 5, 8, '#bcab92', 4, 1);
    dot(c, 9, 7, '#bcab92', 3, 4);
    dot(c, 12, 8, '#a08c72');
    dot(c, 9, 3, '#bcab92', 1, 4);
    dot(c, 11, 4, '#d9a89a', 1, 3);
    dot(c, 3, 9, '#f6f0e8', 1, 2);
    dot(c, 5, 12, '#8b7962', 3, 2);
    dot(c, 9, 12, '#8b7962', 2, 2);
    dot(c, 11, 8, '#1c1a1e');
  });
  draw('wolf', (c) => {
    legs(c, '#6d6f78', '#474950', 3, 9, 10, 4);
    dot(c, 2, 7, '#80828b', 9, 3);
    dot(c, 3, 6, '#5c5e67', 7, 1);
    dot(c, 3, 10, '#b4b6bc', 6, 1);
    dot(c, 0, 7, '#5c5e67', 2, 1);
    dot(c, 0, 8, '#80828b', 2, 2);
    dot(c, 9, 4, '#80828b', 4, 4);
    dot(c, 13, 6, '#a4a6ad', 2, 2);
    dot(c, 15, 6, '#1c1a1e');
    dot(c, 9, 2, '#5c5e67', 1, 2);
    dot(c, 12, 2, '#5c5e67', 1, 2);
    dot(c, 10, 7, '#c4c6cc', 3, 1);
    dot(c, 12, 5, '#ffd166');
  });
  draw('fox', (c) => {
    legs(c, '#3e2820', '#2a1b16', 5, 10, 10, 4);
    dot(c, 4, 8, '#d57634', 7, 3);
    dot(c, 5, 10, '#f0dcc4', 5, 1);
    dot(c, 1, 7, '#d57634', 3, 3);
    dot(c, 0, 6, '#f6efe4', 2, 2);
    dot(c, 9, 5, '#e08744', 4, 4);
    dot(c, 13, 7, '#f6efe4', 1, 1);
    dot(c, 14, 7, '#1c1a1e');
    dot(c, 10, 8, '#f6efe4', 3, 1);
    dot(c, 9, 3, '#3e2820', 1, 2);
    dot(c, 12, 3, '#3e2820', 1, 2);
    dot(c, 12, 6, '#1c1a1e');
  });
  draw('muskox', (c) => {
    legs(c, '#6e5a48', '#3a2c22', 3, 10, 11, 3);
    dot(c, 1, 5, '#58422f', 10, 7);
    dot(c, 3, 3, '#6e553e', 7, 2);
    dot(c, 2, 5, '#6e553e', 6, 1);
    for (const x of [1, 3, 5, 7, 9]) {
      dot(c, x, 9, '#42301f', 1, 4);
    }
    dot(c, 10, 5, '#4a3626', 4, 6);
    dot(c, 13, 8, '#8a745e', 2, 3);
    dot(c, 10, 5, '#e4d8bc', 3, 1);
    dot(c, 10, 6, '#e4d8bc', 1, 3);
    dot(c, 11, 9, '#e4d8bc', 1, 1);
    dot(c, 12, 7, '#1c1a1e');
  });
  draw('grouse', (c) => {
    dot(c, 7, 12, '#c8893e', 1, 2);
    dot(c, 9, 12, '#c8893e', 1, 2);
    dot(c, 4, 8, '#8f6d49', 7, 4);
    dot(c, 5, 9, '#5f4630', 4, 1);
    dot(c, 6, 10, '#b8966c', 4, 1);
    dot(c, 2, 6, '#5f4630', 2, 4);
    dot(c, 3, 7, '#b8966c', 1, 2);
    dot(c, 9, 5, '#a17c55', 3, 4);
    dot(c, 9, 4, '#dc4030', 2, 1);
    dot(c, 12, 6, '#e8b04c');
    dot(c, 10, 6, '#1c1a1e');
  });
  draw('greatBeast', (c) => {
    // A hulking, shaggy thing with a ridge of horn down its back and pale tusks.
    legs(c, '#2e2521', '#1c1614', 2, 9, 11, 4);
    dot(c, 3, 11, '#2e2521', 1, 4);
    dot(c, 10, 11, '#2e2521', 1, 4);
    dot(c, 1, 5, '#453832', 11, 7);
    dot(c, 2, 5, '#64534a', 8, 2);
    for (const x of [2, 4, 6, 8]) {
      dot(c, x, 10, '#332824', 1, 3);
      dot(c, x + 1, 2 + (x % 4 ? 1 : 0), '#b0a28c', 1, 3);
    }
    dot(c, 10, 5, '#54453d', 5, 6);
    dot(c, 14, 7, '#6c5a50', 1, 3);
    dot(c, 14, 10, '#f6eed8', 1, 3);
    dot(c, 11, 10, '#f6eed8', 1, 2);
    dot(c, 13, 7, '#ff8a3c');
  });
  draw('crawler', (c) => {
    // Pale, segmented and many-legged.
    for (const x of [2, 4, 6, 8, 10, 12]) {
      dot(c, x, 11, '#4b4350', 1, 3);
    }
    for (const x of [1, 4, 7]) {
      dot(c, x, 7, '#bdb4a6', 3, 4);
      dot(c, x + 1, 6, '#dcd4c6', 2, 1);
      dot(c, x + 2, 8, '#867d70', 1, 3);
    }
    dot(c, 10, 6, '#cfc6b8', 4, 5);
    dot(c, 13, 4, '#6a6070', 1, 2);
    dot(c, 11, 4, '#6a6070', 1, 2);
    dot(c, 11, 8, '#d8f0a0');
    dot(c, 13, 8, '#d8f0a0');
    dot(c, 14, 10, '#5a5248', 1, 2);
  });
  // Strays come in several coats (see animalTexture).
  CAT_COATS.forEach(([coat, dark, belly], k) =>
    draw(`cat-${k}`, (c) => {
      legs(c, coat, dark, 5, 9, 11, 3);
      dot(c, 4, 8, coat, 7, 3);
      dot(c, 5, 8, dark, 1, 2);
      dot(c, 7, 8, dark, 1, 2);
      dot(c, 5, 10, belly, 5, 1);
      dot(c, 3, 4, coat, 1, 5);
      dot(c, 2, 3, dark, 1, 2);
      dot(c, 9, 5, coat, 4, 4);
      dot(c, 9, 4, dark);
      dot(c, 12, 4, dark);
      dot(c, 11, 7, belly, 2, 1);
      dot(c, 12, 6, '#8fd06a');
    }),
  );
  DOG_COATS.forEach(([coat, dark, belly], k) =>
    draw(`dog-${k}`, (c) => {
      legs(c, coat, dark, 4, 9, 10, 4);
      dot(c, 3, 7, coat, 8, 3);
      dot(c, 5, 7, dark, 3, 2);
      dot(c, 4, 10, belly, 6, 1);
      dot(c, 2, 4, coat, 1, 4);
      dot(c, 1, 3, belly, 1, 2);
      dot(c, 9, 4, coat, 4, 4);
      dot(c, 9, 4, dark, 1, 4);
      dot(c, 13, 6, belly, 2, 2);
      dot(c, 14, 6, '#1c1a1e');
      dot(c, 12, 5, '#1c1a1e');
    }),
  );
  draw('bison', (c) => {
    // High at the shoulder and dark in front, falling away behind.
    legs(c, '#4a3424', '#2c1f16', 2, 10, 10, 4);
    dot(c, 1, 6, '#8a6340', 6, 5);
    dot(c, 0, 6, '#5a3f28', 1, 4);
    dot(c, 5, 3, '#6a4a30', 5, 8);
    dot(c, 6, 2, '#7d5939', 3, 1);
    dot(c, 8, 4, '#4a3424', 5, 7);
    dot(c, 12, 6, '#3a281b', 3, 5);
    dot(c, 11, 11, '#2c1f16', 2, 2);
    dot(c, 11, 4, '#e8dcc0', 1, 2);
    dot(c, 14, 4, '#e8dcc0', 1, 2);
    dot(c, 13, 7, '#f0e4d0');
  });
  draw('sloth', (c) => {
    // Flat out on its belly, long arms ahead of it, smiling.
    dot(c, 2, 8, '#9a8462', 9, 5);
    dot(c, 3, 7, '#ab9672', 6, 1);
    dot(c, 4, 9, '#7f8a52', 3, 1);
    dot(c, 7, 11, '#7d6a4c', 3, 1);
    dot(c, 1, 11, '#7d6a4c', 3, 2);
    dot(c, 11, 11, '#8a7555', 4, 2);
    dot(c, 15, 12, '#efe6cf');
    dot(c, 1, 13, '#efe6cf', 2, 1);
    dot(c, 9, 5, '#ab9672', 5, 5);
    dot(c, 10, 6, '#eadcbe', 4, 3);
    dot(c, 10, 7, '#5a4430', 1, 1);
    dot(c, 13, 7, '#5a4430', 1, 1);
    dot(c, 12, 7, '#1c1a1e');
    dot(c, 11, 9, '#5a4430', 2, 1);
  });
  draw('tiger', (c) => {
    legs(c, '#d9822e', '#8a4c1a', 3, 10, 10, 4);
    dot(c, 2, 7, '#e8923a', 9, 3);
    dot(c, 3, 6, '#e8923a', 7, 1);
    dot(c, 3, 10, '#f8eedc', 7, 1);
    dot(c, 0, 4, '#e8923a', 1, 4);
    dot(c, 1, 7, '#e8923a');
    dot(c, 0, 4, '#241a18', 1, 1);
    dot(c, 0, 6, '#241a18', 1, 1);
    for (const x of [3, 5, 7]) {
      dot(c, x, 6, '#241a18', 1, 3);
    }
    dot(c, 10, 4, '#e8923a', 4, 5);
    dot(c, 10, 3, '#241a18');
    dot(c, 13, 3, '#241a18');
    dot(c, 11, 4, '#241a18', 2, 1);
    dot(c, 10, 6, '#241a18');
    dot(c, 13, 7, '#f8eedc', 2, 2);
    dot(c, 11, 8, '#f8eedc', 2, 1);
    dot(c, 15, 7, '#c8606a');
    dot(c, 13, 5, '#d8f06a');
  });
  draw('bear', (c) => {
    // A hump at the shoulder, a big low head, round ears and a pale muzzle.
    dot(c, 1, 11, '#5e402a', 3, 3);
    dot(c, 8, 11, '#5e402a', 3, 3);
    dot(c, 4, 11, '#35241a', 2, 2);
    dot(c, 7, 11, '#35241a', 1, 2);
    dot(c, 1, 6, '#74502f', 9, 5);
    dot(c, 0, 7, '#5e402a', 1, 3);
    dot(c, 5, 4, '#86603c', 4, 2);
    dot(c, 2, 5, '#86603c', 3, 1);
    dot(c, 2, 10, '#5e402a', 7, 1);
    dot(c, 9, 5, '#86603c', 5, 6);
    dot(c, 8, 3, '#74502f', 2, 2);
    dot(c, 12, 3, '#74502f', 2, 2);
    dot(c, 9, 4, '#c79a6c');
    dot(c, 12, 4, '#c79a6c');
    dot(c, 12, 8, '#d9b78c', 3, 2);
    dot(c, 14, 7, '#1c1a1e', 1, 1);
    dot(c, 10, 7, '#1c1a1e');
    dot(c, 13, 6, '#1c1a1e');
  });
  draw('goat', (c) => {
    legs(c, '#b8aea0', '#857b6e', 4, 9, 10, 4);
    dot(c, 3, 7, '#e8e2d6', 8, 3);
    dot(c, 4, 7, '#a08a70', 3, 2);
    dot(c, 4, 10, '#cfc6b6', 6, 1);
    dot(c, 2, 6, '#e8e2d6', 1, 2);
    dot(c, 10, 4, '#e8e2d6', 3, 4);
    dot(c, 13, 5, '#d4cabb', 1, 2);
    dot(c, 9, 1, '#7a6a54', 1, 2);
    dot(c, 10, 2, '#7a6a54', 1, 2);
    dot(c, 9, 5, '#a08a70', 1, 1);
    dot(c, 12, 8, '#f6f2ea', 1, 2);
    dot(c, 12, 5, '#1c1a1e');
  });
  draw('camel', (c) => {
    legs(c, '#b98e58', '#80603a', 3, 9, 9, 5);
    dot(c, 2, 6, '#cda068', 9, 4);
    dot(c, 4, 3, '#b98e58', 4, 1);
    dot(c, 3, 4, '#cda068', 6, 2);
    dot(c, 5, 2, '#a87e4a', 2, 1);
    dot(c, 1, 6, '#80603a', 1, 3);
    dot(c, 11, 5, '#cda068', 1, 4);
    dot(c, 11, 1, '#cda068', 2, 6);
    dot(c, 13, 2, '#d9b07a', 2, 2);
    dot(c, 11, 0, '#80603a');
    dot(c, 13, 2, '#1c1a1e');
    dot(c, 15, 3, '#80603a');
  });
  draw('penguin', (c) => {
    dot(c, 6, 3, '#23262f', 5, 10);
    dot(c, 5, 6, '#2e323d', 1, 6);
    dot(c, 11, 6, '#23262f', 1, 5);
    dot(c, 7, 6, '#f4f4f0', 4, 7);
    dot(c, 8, 4, '#f4f4f0', 2, 1);
    dot(c, 9, 6, '#f2c04a', 2, 1);
    dot(c, 11, 4, '#f0a03a', 2, 1);
    dot(c, 9, 4, '#1c1a1e');
    dot(c, 5, 7, '#454a58', 2, 4);
    dot(c, 6, 13, '#f0a03a', 2, 1);
    dot(c, 9, 13, '#f0a03a', 2, 1);
  });
  draw('tortoise', (c) => {
    dot(c, 3, 11, '#7c8450', 2, 3);
    dot(c, 9, 11, '#7c8450', 2, 3);
    dot(c, 1, 11, '#7c8450', 1, 1);
    dot(c, 2, 8, '#5f4c2e', 10, 4);
    dot(c, 3, 6, '#7a6239', 8, 2);
    dot(c, 5, 5, '#8d7345', 4, 1);
    dot(c, 4, 7, '#b0935a', 2, 2);
    dot(c, 8, 7, '#b0935a', 2, 2);
    dot(c, 6, 9, '#b0935a', 2, 2);
    dot(c, 2, 11, '#c0a870', 10, 1);
    dot(c, 12, 7, '#949c62', 3, 3);
    dot(c, 13, 8, '#1c1a1e');
  });
  draw('boar', (c) => {
    legs(c, '#3a2c27', '#241a17', 3, 9, 11, 3);
    dot(c, 1, 7, '#5a4740', 10, 5);
    dot(c, 3, 5, '#33261f', 7, 2);
    dot(c, 3, 7, '#6e5950', 6, 1);
    dot(c, 0, 7, '#33261f', 1, 2);
    dot(c, 10, 6, '#54423b', 3, 5);
    dot(c, 13, 8, '#8a6e62', 2, 3);
    dot(c, 10, 5, '#33261f', 1, 2);
    dot(c, 13, 10, '#f6eed8', 1, 1);
    dot(c, 12, 11, '#f6eed8', 1, 1);
    dot(c, 12, 8, '#ff6a5c');
  });
}
