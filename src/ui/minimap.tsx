import { TOUCH } from './touch';
import { useEffect, useRef, useState } from 'react';
import { controller } from '../game/controller';
import { groundColor, groundSeason, plantSeason } from '../render/ground-art';
import { hexRgb } from '../render/pixels';
import { TERRAIN_LANDS } from '../render/tileset-layout';
import { FEATURES, TERRAIN } from '../sim/defs';

// What stands on the ground (which is the colour the map draws it, for the season and land), trees by the season.
const TREE_COLORS = ['#35652b', '#274f22', '#9a5f2a', '#5f6a60'];
const FEATURE_COLORS: Record<string, string> = { rock: '#4a4a4f', ironVein: '#4a4a4f', berryBush: '#3e7a31' };
// (Told from grass, sand and snow alike.)
const BUILDING_COLOR = '#c2603a';
// The terrain picture is rebuilt this often; colonists and the view box are drawn every frame.
const TERRAIN_REFRESH_MS = 2000;
// The minimap's size at its largest, in CSS pixels (drawn at twice that, for sharp screens). Its size on the page is
// the stylesheet's: smaller on a short screen.
const SIZE = 150;

function terrainImage(): HTMLCanvasElement {
  const sim = controller.sim;
  const world = sim.world;
  const canvas = document.createElement('canvas');
  canvas.width = world.width;
  canvas.height = world.height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(world.width, world.height);
  // Every kind's colour once, not a tile at a time. (Undefined: the ground shows.)
  const land = TERRAIN_LANDS[Math.max(0, TERRAIN_LANDS.indexOf(sim.biome))];
  const season = groundSeason(sim);
  const ground = TERRAIN.map((t) => hexRgb(groundColor(t.key, season, land)));
  const features = new Map(
    FEATURES.map((f) => {
      const hex =
        f.key === 'tree'
          ? TREE_COLORS[plantSeason(sim)]
          : (FEATURE_COLORS[f.key] ?? (f.natural || f.crop ? undefined : BUILDING_COLOR));
      return [f.id, hex && hexRgb(hex)] as const;
    }),
  );
  for (let i = 0, p = 0; i < world.size; i++, p += 4) {
    const [r, g, b] = features.get(world.feature[i]) || ground[world.terrain[i]];
    image.data[p] = r;
    image.data[p + 1] = g;
    image.data[p + 2] = b;
    image.data[p + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// A small overview of the whole map: click or drag on it to move the view.
export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (!open) {
      return;
    }
    let frame = 0;
    let terrain: HTMLCanvasElement | null = null;
    let builtAt = -Infinity;
    let builtFor = -1;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        return;
      }
      const sim = controller.sim;
      const world = sim.world;
      if (!terrain || now - builtAt > TERRAIN_REFRESH_MS || builtFor !== controller.simVersion) {
        terrain = terrainImage();
        builtAt = now;
        builtFor = controller.simVersion;
      }
      const scale = canvas.width / Math.max(world.width, world.height);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(terrain, 0, 0, world.width * scale, world.height * scale);
      const dot = (tile: number, color: string, size: number) => {
        ctx.fillStyle = color;
        ctx.fillRect(
          (world.xOf(tile) + 0.5) * scale - size / 2,
          (world.yOf(tile) + 0.5) * scale - size / 2,
          size,
          size,
        );
      };
      for (const a of sim.animals) {
        if (a.tame) {
          dot(a.tile, '#ffd166', 3);
        }
      }
      for (const c of sim.colonists) {
        if (c.health.dead || c.away === 'gone') {
          continue;
        }
        dot(c.tile, c.color, 4);
      }
      // Raiders bigger, ringed in black: small red dots were lost on red rock and brown ground.
      for (const e of sim.enemies) {
        if (e.hp > 0) {
          dot(e.tile, '#000000', 7);
          dot(e.tile, '#ff3b3b', 5);
        }
      }
      const view = controller.cameraView;
      // Edged in black, to show on snow.
      for (const [color, width] of [
        ['#000000', 4],
        ['#ffffff', 2],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.strokeRect(
          view.x0 * scale + 0.5,
          view.y0 * scale + 0.5,
          (view.x1 - view.x0) * scale,
          (view.y1 - view.y0) * scale,
        );
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Centre the view on the clicked spot, and keep following while the button is held.
  const panTo = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const world = controller.sim.world;
    const rect = canvas.getBoundingClientRect();
    const tilesPerPixel = Math.max(world.width, world.height) / rect.width;
    const x = Math.floor((event.clientX - rect.left) * tilesPerPixel);
    const y = Math.floor((event.clientY - rect.top) * tilesPerPixel);
    if (world.inBounds(x, y)) {
      controller.focusRequest = world.idx(x, y);
    }
  };

  if (!open) {
    return (
      <button className="panel minimap-toggle" onClick={() => setOpen(true)} title="Show the minimap">
        Map
      </button>
    );
  }
  return (
    <section className="panel minimap" aria-label="Minimap">
      <div className="minimap-head">
        <span className="muted">Map</span>
        <button onClick={() => setOpen(false)} title="Hide the minimap" aria-label="Hide the minimap">
          ▾
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={SIZE * 2}
        height={SIZE * 2}
        aria-label={TOUCH ? 'Minimap: tap to move the view' : 'Minimap: click to move the view'}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          panTo(e);
        }}
        onPointerMove={(e) => e.buttons === 1 && panTo(e)}
      />
    </section>
  );
}
