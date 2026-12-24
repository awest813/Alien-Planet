import { hash2 } from '../sim/rng';
import { TILE } from './tileset-layout';

// Small helpers the art is drawn with, a pixel at a time.

export type Ctx = CanvasRenderingContext2D;

export function dot(c: Ctx, x: number, y: number, color: string, w = 1, h = 1): void {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

export const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
};

// Soft blotches (0…1) over a tile. The noise is pinned to the same values along every tile's edges, whatever its
// `variant`, so any two tiles laid side by side run on without a seam. `cell`: a blotch's size, a divisor of 16.
export function tileNoise(x: number, y: number, seed: number, variant: number, cell: number): number {
  const cells = TILE / cell;
  const at = (gx: number, gy: number) => {
    const edge = gx % cells === 0 || gy % cells === 0;
    return hash2(gx % cells, gy % cells, seed + (edge ? 0 : (variant + 1) * 131));
  };
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = at(gx, gy) * (1 - u) + at(gx + 1, gy) * u;
  const bottom = at(gx, gy + 1) * (1 - u) + at(gx + 1, gy + 1) * u;
  return top * (1 - v) + bottom * v;
}

// A rounded clump (leaves, a boulder) lit from the top left: tones from light to dark, its edge ragged.
export function clump(
  c: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tones: readonly [string, string, string, string],
  seed: number,
  ragged = 0.22,
): void {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
    for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = Math.hypot(dx, dy) + (hash2(x >> 1, y >> 1, seed) - 0.5) * ragged;
      if (d > 1) {
        continue;
      }
      const light = -0.55 * dx - 0.75 * dy + (hash2(x >> 1, y, seed + 3) - 0.5) * 0.75;
      const tone = d > 0.86 && light < 0.45 ? 3 : light > 0.5 ? 0 : light > -0.12 ? 1 : 2;
      dot(c, x, y, tones[tone]);
    }
  }
}

// Finishes a sprite drawn in flat shapes: its top edge catches the light, its bottom edge falls into shade, and a
// thin dark line round it lifts it off the ground. (Half-clear pixels, shadows mostly, are left alone.)
export function finish(c: CanvasRenderingContext2D, x0: number, y0: number, size = TILE, outline = 0.5): void {
  const image = c.getImageData(x0, y0, size, size);
  const src = new Uint8ClampedArray(image.data);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && src[(y * size + x) * 4 + 3] > 200;
  const out = image.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = (y * size + x) * 4;
      if (solid(x, y)) {
        const lit = y > 0 && !solid(x, y - 1);
        const shaded = y < size - 1 && !solid(x, y + 1);
        const k = lit && !shaded ? 1.14 : shaded && !lit ? 0.78 : 1;
        for (let ch = 0; ch < 3; ch++) {
          out[p + ch] = Math.min(255, src[p + ch] * k + (k > 1 ? 6 : 0));
        }
      } else if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        out[p] = 20;
        out[p + 1] = 16;
        out[p + 2] = 20;
        out[p + 3] = Math.max(src[p + 3], outline * 255);
      }
    }
  }
  c.putImageData(image, x0, y0);
}
