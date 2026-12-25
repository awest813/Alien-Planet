import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../sim/defs';
import { animalTexture, collarTexture, createAnimalTextures } from './figure-art';

// A stand-in for Phaser's textures that notes the pictures made and how much is drawn on each.
function drawn(): Map<string, number> {
  const pictures = new Map<string, number>();
  const createCanvas = (key: string) => {
    pictures.set(key, 0);
    const context = {
      beginPath() {},
      ellipse() {},
      fill() {},
      fillRect(x: number, y: number, w: number, h: number) {
        expect(x >= 0 && y >= 0 && x + w <= 16 && y + h <= 16, `${key} drawn past its edge at ${x},${y}`).toBe(true);
        pictures.set(key, pictures.get(key)! + 1);
      },
      getImageData: () => ({ data: new Uint8ClampedArray(16 * 16 * 4) }),
      putImageData() {},
    };
    return { getContext: () => context, refresh() {} };
  };
  createAnimalTextures({ textures: { createCanvas } } as unknown as Phaser.Scene);
  return pictures;
}

describe('animal pictures', () => {
  it('has one for every kind there is, whatever the coat', () => {
    const pictures = drawn();
    for (const kind of Object.keys(ANIMALS)) {
      for (let id = 0; id < 12; id++) {
        expect(pictures.get(animalTexture(kind, id)) ?? 0, animalTexture(kind, id)).toBeGreaterThan(5);
      }
    }
  });

  it('has a collar for every kind that can be tamed', () => {
    const pictures = drawn();
    for (const kind of Object.keys(ANIMALS).filter((k) => ANIMALS[k].weight > 0)) {
      expect(collarTexture(kind)).toBe(`collar-${kind}`);
      expect(pictures.get(collarTexture(kind))).toBe(2);
    }
  });

  it('gives strays coats of their own, and each keeps its own', () => {
    for (const kind of ['cat', 'dog']) {
      const coats = new Set(Array.from({ length: 12 }, (_, id) => animalTexture(kind, id)));
      expect(coats.size).toBeGreaterThan(1);
      expect(animalTexture(kind, 7)).toBe(animalTexture(kind, 7));
    }
  });
});
