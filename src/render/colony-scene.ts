import Phaser from 'phaser';
import { TOOLS, Tool, controller } from '../game/controller';
import { NONE, featureDef, featureId, itemDef, itemId, terrainId, weaponDef } from '../sim/defs';
import { wheelPixels, wheelZoom } from '../game/device';
import { snowOnGround, windFrom, windStrength } from '../sim/weather';
import { fbm, hash2 } from '../sim/rng';
import { beaconTile, transmitting } from '../sim/beacon';
import { EXCELLENT, MASTERWORK } from '../sim/art';
import { ADULT, TEEN } from '../sim/lifespans';
import { NIGHT_END, NIGHT_START } from '../sim/simulation';
import { Animal, Colonist, Enemy } from '../sim/types';
import { Designation, GROW_ZONE, World } from '../sim/world';
import {
  Frames,
  PAD_MARGIN,
  PAD_SPACING,
  TILE,
  TILESET_FAR_KEY,
  TILESET_KEY,
  createTextures,
  MARK_SIZE,
} from './textures';
import { massIndex, neighbourMask, sidesOf, N, NW, W, NEIGHBOURS } from './autotile';
import { ANIMAL_SCALE, animalTexture, collarTexture, headTexture } from './figure-art';
import { Fringe, GROUND_KEY, GROUND_PAD, GroundAtlas, terrainRank } from './ground-art';
import { treeKind } from './plant-art';
import { DOOR_KEYS, WALL_KEYS } from './structure-art';
import { TERRAIN_LANDS, TERRAIN_LOOKS, TERRAIN_VARIANTS } from './tileset-layout';
import { autoSharpness } from './sharpness';
import { LightBuffer, LitTile, litTiles } from './lighting';
import { auroraOn, eclipseOn } from '../sim/storyteller';

interface PawnView {
  root: Phaser.GameObjects.Container;
  figure: Phaser.GameObjects.Container;
  carry: Phaser.GameObjects.Image;
  zzz: Phaser.GameObjects.Text;
  alert: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
}

interface Layers {
  terrain: Phaser.Tilemaps.TilemapGPULayer;
  // The shade walls and rock throw on the ground beside them.
  shade: Phaser.Tilemaps.TilemapLayer;
  floor: Phaser.Tilemaps.TilemapLayer;
  floorPlan: Phaser.Tilemaps.TilemapLayer;
  filth: Phaser.Tilemaps.TilemapLayer;
  zone: Phaser.Tilemaps.TilemapLayer;
  indoor: Phaser.Tilemaps.TilemapLayer;
  feature: Phaser.Tilemaps.TilemapLayer;
  // The same features drawn by the GPU in one go, shown in place of `feature` when zoomed far out.
  featureFar: Phaser.Tilemaps.TilemapGPULayer;
  // Trees' crowns, over the tile behind each.
  crowns: Phaser.Tilemaps.TilemapLayer;
  items: Phaser.Tilemaps.TilemapLayer;
  roof: Phaser.Tilemaps.TilemapLayer;
  blueprint: Phaser.Tilemaps.TilemapLayer;
  designation: Phaser.Tilemaps.TilemapLayer;
}

const SHALLOW = terrainId('shallowWater');
const DEEP = terrainId('deepWater');
const isWater = (t: number) => t === SHALLOW || t === DEEP;
const TREE = featureId('tree');
const ROCK = featureId('rock');
const IRON_VEIN = featureId('ironVein');
// Where each kind of wall and door is in the tileset, by feature.
const WALL_OF = new Map(WALL_KEYS.map((key, k) => [featureId(key), k]));
const FENCE = featureId('fence');
const GATE = featureId('gate');
const ROAD = featureId('road');
// Body armor's colour over the shirt, by item.
const ARMOR_TINTS = new Map(
  Object.entries({ leatherArmor: 0x9a6a40, scaleArmor: 0xa4a4ae, ironMail: 0x868b96, plateArmor: 0xc4d4e6 }).map(
    ([key, tint]) => [itemId(key), tint],
  ),
);
// What a tile is to the ones beside it, for how they join up: solid, fence, and road or other flooring.
const joinsAs = (world: World, i: number): number => {
  const f = world.feature[i];
  return (
    (world.blocksRoom(i) ? 1 : 0) |
    (f === FENCE || f === GATE ? 2 : 0) |
    (world.floor[i] === ROAD ? 4 : world.floor[i] !== NONE ? 8 : 0)
  );
};
const DOOR_OF = new Map(DOOR_KEYS.map((key, k) => [featureId(key), k]));

// Light from fires and heaters, and the dimmer glow of a stove (buildings without their own light).
const FIRE_LIGHT = { radius: 3.6, color: '#ff9a3c', flicker: true };
const STOVE_LIGHT = { radius: 2.4, color: '#ff9a3c', flicker: true };
// An electric heater glows steady.
const HEATER_LIGHT = { radius: 2.8, color: '#ff8a50', flicker: false };

// The colour laid over the map at a given hour, how strongly, and how dark it is (0 day … 1 night,
// for how brightly lights show).
function skyAt(hour: number): { color: number; alpha: number; dark: number } {
  const NIGHT = Phaser.Display.Color.ValueToColor(0x0a1230);
  const DUSK = Phaser.Display.Color.ValueToColor(0x4a2a5a);
  const GOLD = Phaser.Display.Color.ValueToColor(0xffa040);
  const DAWN = Phaser.Display.Color.ValueToColor(0xff8a7a);
  const mix = (a: Phaser.Display.Color, b: Phaser.Display.Color, t: number) => {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, Math.round(Math.max(0, Math.min(1, t)) * 100));
    return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
  };
  if (hour >= NIGHT_START || hour < NIGHT_END) {
    return { color: 0x0a1230, alpha: 0.55, dark: 1 };
  }
  if (hour < NIGHT_END + 1) {
    // Dawn: night lifting quickly, leaving a faint rosy light.
    const t = hour - NIGHT_END;
    return { color: mix(NIGHT, DAWN, t), alpha: 0.55 * (1 - t) * (1 - t) + 0.08 * t, dark: 1 - t };
  }
  if (hour < NIGHT_END + 2) {
    const t = hour - NIGHT_END - 1;
    return { color: 0xff8a7a, alpha: 0.08 * (1 - t), dark: 0 };
  }
  if (hour >= NIGHT_START - 2) {
    // Dusk: the golden light deepening to night.
    const t = (hour - (NIGHT_START - 2)) / 2;
    const color = t < 0.5 ? mix(GOLD, DUSK, t * 2) : mix(DUSK, NIGHT, t * 2 - 1);
    return { color, alpha: 0.14 + t * 0.41, dark: t };
  }
  if (hour >= NIGHT_START - 4) {
    // Golden hour.
    const t = (hour - (NIGHT_START - 4)) / 2;
    return { color: 0xffa040, alpha: 0.14 * t, dark: 0 };
  }
  return { color: 0xffffff, alpha: 0, dark: 0 };
}

// What flies off each kind of work: its colours, how far and high, and how quickly (a cycle in ms).
const WORK_FX: Partial<Record<string, { colors: number[]; reach: number; lift: number; ms: number }>> = {
  // (Pale fresh-cut wood: darker chips were lost on a tree's canopy.)
  chop: { colors: [0xf2d29a, 0xd9a86a], reach: 9, lift: 5, ms: 520 },
  mine: { colors: [0xfff1a8, 0xd8d8d8], reach: 5, lift: 3, ms: 380 },
  sculpt: { colors: [0xe8e8e8, 0xbdbdbd], reach: 4, lift: 2, ms: 420 },
  construct: { colors: [0xd8c39a, 0xa89878], reach: 5, lift: 2, ms: 600 },
  deconstruct: { colors: [0xd8c39a, 0x8c7c62], reach: 6, lift: 3, ms: 600 },
};

// The legs frame for a figure: a two-step stride while walking, standing otherwise.
const stride = (moving: boolean, time: number) =>
  moving ? `pawn-legs-${1 + (Math.floor(time / 140) % 2)}` : 'pawn-legs-0';

// Mostly plain ground, with details here and there.
const terrainVariant = (x: number, y: number) => {
  const r = hash2(x, y, 17);
  const look = r < 0.5 ? 0 : r < 0.75 ? 1 : r < 0.9 ? 2 : 3;
  return look + TERRAIN_LOOKS * Math.floor((hash2(x, y, 19) * TERRAIN_VARIANTS) / TERRAIN_LOOKS);
};
// Sculptures below this quality are poor work.
const POOR_ART = 4;
// How long an arrow is in the air, in ticks.
const SHOT_FLIGHT = 6;
const SEASON_INDEX: Record<string, number> = { Spring: 0, Summer: 1, Autumn: 2, Winter: 3 };

// Zooms here are as the player sees them, in the page's pixels: on a sharp screen the canvas has more pixels
// than that (index.ts), and the camera's own zoom is this many times bigger (see `px`).
// Below this zoom, map text (names, stack counts) is too small to read.
const READABLE_ZOOM = 0.9;
// Stack counts are smaller still (and on a dark box): below this they were a speckle of boxes with digits too
// small to make out, all over the stores.
const COUNTS_ZOOM = 1.4;
// Below this, a full stack's count is left off (a busy colony's stores were a field of "50 50 50" the colonists
// were lost in): a partial stack's still shows, and the hover card and All items give every count.
const FULL_COUNTS_ZOOM = 3;
// Below this, colonists and raiders get a marker the size of a few screen pixels.
const MARKER_ZOOM = 0.6;
const Depth = { WATER: 0.5, OVERLAY: 20, NIGHT: 30, PAWNS: 40, LABELS: 41, PREVIEW: 50 };
const PAN_SPEED = 700;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

// The system's "reduce motion" preference (looked at each frame, so changing it takes effect at once).
const REDUCED_MOTION: MediaQueryList | undefined =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined;

// Dead and buried: no longer lying on the map.
const buried = (c: Colonist): boolean => c.health.dead && !controller.sim.unburied.some((f) => f.id === c.id);

const TOOL_COLORS: Record<string, number> = {
  designate: 0xffd166,
  cancel: 0xff5252,
  zone: 0xffd65c,
  build: 0x7fd0ff,
  hunt: 0xff5c5c,
  capture: 0xffa040,
  tame: 0x8fe36b,
  forbid: 0xff6b6b,
  select: 0xffffff,
};

// Renders the simulation. Holds no game state of its own: every frame it pulls
// changes from the simulation (dirty tiles, colonist positions) and draws them.
export class ColonyScene extends Phaser.Scene {
  private map: Phaser.Tilemaps.Tilemap | null = null;
  private layers: Layers;
  private pawns = new Map<number, PawnView>();
  private raiders = new Map<number, Phaser.GameObjects.Container>();
  // Raiders' and allies' names, on the names' own layer above every figure (as colonists' are).
  private raiderLabels = new Map<number, Phaser.GameObjects.Text>();
  private labelsReadable = true;
  // The last lightning strike drawn (the sim's tick of it), and when on the page's clock it struck.
  private lightningSeen = -1;
  private lightningAt = -Infinity;
  // Raiders lying wounded and prisoners, by id.
  private captives = new Map<number, Phaser.GameObjects.Container>();
  private traders = new Map<number, Phaser.GameObjects.Container>();
  private beasts = new Map<number, Phaser.GameObjects.Container>();
  private itemLabels = new Map<number, Phaser.GameObjects.Text>();
  // Tiles whose stack is full (their count is left off unless zoomed well in).
  private readonly fullStacks = new Set<number>();
  private overlay: Phaser.GameObjects.Graphics;
  private preview: Phaser.GameObjects.Graphics;
  private night: Phaser.GameObjects.Rectangle;
  private beaconFx!: Phaser.GameObjects.Graphics;
  // Marks of quality drawn over sculptures.
  private artFx!: Phaser.GameObjects.Graphics;
  private ship: Phaser.GameObjects.Image | undefined;
  // The season the ground is drawn for (0 spring … 3 winter); a change repaints it.
  // The ground's look (snowy only while snow lies; a bare winter looks like late autumn), and the season plants are
  // tinted for, which is the calendar's.
  private terrainSeason = 1;
  private plantSeason = 1;
  // Which of the grass looks the colony's land uses.
  private land(): number {
    return Math.max(0, TERRAIN_LANDS.indexOf(controller.sim.biome));
  }
  // A ground tile changed this frame: the ground's texture of tile indexes is remade once, after them all.
  private groundChanged = false;
  private ground!: GroundAtlas;
  // The ground, and how each tile joins its neighbours, as last drawn, a tile each: a change to either is a change
  // to the neighbours' look.
  private drawnTerrain = new Uint8Array(0);
  private drawnSolid = new Uint8Array(0);
  // Broad, soft patches of lighter and darker ground (one pixel a tile, smoothed), so open country isn't one flat
  // colour.
  private patches: Phaser.GameObjects.Image | undefined;
  // The far feature layer is behind the map, and when it was last brought up to date.
  private featuresChanged = false;
  private featuresSyncedAt = 0;
  private featuresFar = false;
  // Light after dark, one pixel a tile, stretched smoothly over the map (see lighting.ts).
  private light: Phaser.GameObjects.Image | undefined;
  private lightTexture: Phaser.Textures.CanvasTexture | undefined;
  private lightPixels: ImageData | undefined;
  private lightBuffer: LightBuffer | undefined;
  // The tiles each light reaches, worked out again when features change.
  private lightReach = new Map<string, LitTile[]>();
  private heatmap: Phaser.GameObjects.Graphics;
  private fireFx!: Phaser.GameObjects.Graphics;
  private weatherFx!: Phaser.GameObjects.Graphics;
  private water!: Phaser.GameObjects.Graphics;
  private waterAt = 0;
  private heatmapAt = 0;
  private heatmapView = '';
  // Tiles holding a heat/light source, refreshed when features change.
  private glowSources: {
    tile: number;
    radius: number;
    color: number;
    flicker: boolean;
    strength: number;
    powered: boolean;
    // A fire that goes dark when it runs out of wood.
    burns: boolean;
  }[] = [];
  private glowVersion = -1;
  private builtFor = -1;
  private roomsVersion = -1;
  private readonly held = new Set<string>();
  private drag: { start: number; end: number } | null = null;
  // Orders from the keyboard: the tile in the middle of the view is the cursor (shown as the hovered tile), the
  // arrows move the view under it, and Enter starts an area there and Enter again marks it (twice on the spot, one
  // tile). With the Select tool, Enter inspects it. (Without a pointer there was no way to give an order at all.)
  private keyMode = false;
  // Bounds widened for the keyboard's cursor, closing in once it's put down (see fitBounds).
  private wide: { x: number; y: number; w: number; h: number } | null = null;
  private keyDrag = false;
  private keyHover: number | null = null;
  private pan: { x: number; y: number; scrollX: number; scrollY: number; moved: boolean; button: number } | null = null;
  // Two fingers on a touch screen: the gap between them when the pinch began, and the zoom then.
  private pinch: { distance: number; zoom: number; x: number; y: number } | null = null;

  constructor() {
    super('ColonyScene');
  }

  public create(): void {
    createTextures(this);
    this.ground = new GroundAtlas(this);
    // Above the night's shading (rings, shots and progress bars stay bright after dark), below the figures.
    this.overlay = this.add.graphics().setDepth(Depth.NIGHT + 0.5);
    this.preview = this.add.graphics().setDepth(Depth.PREVIEW);
    this.night = this.add.rectangle(0, 0, 1, 1, 0x0a1230, 0).setOrigin(0).setDepth(Depth.NIGHT);
    // Flames show through the night shading; weather sits over everything on the map.
    this.fireFx = this.add.graphics().setDepth(Depth.NIGHT + 1);
    this.beaconFx = this.add.graphics().setDepth(Depth.NIGHT + 1);
    // With the buildings, so night shades it like the sculpture under it.
    this.artFx = this.add.graphics().setDepth(3.5);
    this.weatherFx = this.add.graphics().setDepth(Depth.NIGHT + 3);
    // Above the tiles and night shading, below colonists.
    this.heatmap = this.add.graphics().setDepth(Depth.NIGHT + 2);
    this.water = this.add.graphics().setDepth(Depth.WATER);
    this.cameras.main.setZoom(2 * this.px);
    this.setupPointer();
    this.setupKeyboard();
  }

  // Canvas pixels to one of the page's: 2 on a sharp (high-density) screen, where the canvas is drawn at its full
  // resolution and scaled down to fit (it was drawn at the page's and blown up, and looked soft).
  private get px(): number {
    return 1 / (this.scale.zoom || 1);
  }

  // The camera's zoom as the player sees it.
  private get viewZoom(): number {
    return this.cameras.main.zoom / this.px;
  }

  public update(time: number, delta: number): void {
    controller.frame();
    this.followKeyCursor();
    if (controller.simVersion !== this.builtFor) {
      this.buildWorld();
    }
    // Zoomed far out, text shrinks to a few pixels: names and stack counts are left off until it reads again.
    const readable = this.viewZoom >= READABLE_ZOOM;
    this.labelsReadable = readable;
    // Stack counts only where the camera looks: each is a text with a texture of its own, and drawn whether on
    // screen or not, a big colony's hundreds of them were most of a frame (paused or not).
    const view = this.cameras.main.worldView;
    const left = view.x - TILE;
    const right = view.right + TILE;
    const top = view.y - TILE;
    const bottom = view.bottom + TILE;
    const fullCounts = this.viewZoom >= FULL_COUNTS_ZOOM;
    this.itemLabels.forEach((label, i) =>
      label.setVisible(
        this.viewZoom >= COUNTS_ZOOM &&
          (fullCounts || !this.fullStacks.has(i)) &&
          label.x >= left &&
          label.x <= right &&
          label.y >= top &&
          label.y <= bottom,
      ),
    );
    const world = controller.sim.world;
    this.syncDirty(world);
    this.syncSeason(world);
    if (this.groundChanged) {
      this.groundChanged = false;
      this.layers.terrain.generateLayerDataTexture();
    }
    this.ground.commit();
    const far = this.viewZoom < MARKER_ZOOM;
    if (far && this.featuresChanged && (!this.featuresFar || time - this.featuresSyncedAt > 1000)) {
      this.featuresChanged = false;
      this.featuresSyncedAt = time;
      this.layers.featureFar.generateLayerDataTexture();
    }
    if (far !== this.featuresFar) {
      this.featuresFar = far;
      this.layers.featureFar.setVisible(far);
      this.layers.feature.setVisible(!far);
      this.layers.crowns.setVisible(!far);
      this.layers.shade.setVisible(!far);
    }
    if (world.structureVersion !== this.roomsVersion) {
      this.roomsVersion = world.structureVersion;
      this.glowVersion = -1;
      this.syncIndoor(world);
    }
    this.syncPawns();
    this.syncRaiders();
    this.syncCaptives();
    this.syncTraders();
    this.syncAnimals();
    this.drawOverlay();
    this.updateCamera(delta);
    this.updateNight();
    this.syncBeacon();
    this.drawArt();
    this.drawHeatmap();
    this.drawWater();
    this.drawFires();
    this.drawWeather();
    this.showRoofs();
    // (One more picture over the whole screen to blend: left off in Chromebook mode, and once the frames
    // have been found to run slow.)
    this.patches?.setVisible(!controller.chromebook && !autoSharpness.plain);
  }

  // Roofs stay out of the way: they only show while roofs are being built or taken down.
  private showRoofs(): void {
    const tool = controller.tool;
    const visible =
      (tool.kind === 'build' && featureDef(tool.feature).layer === 'roof') ||
      (tool.kind === 'designate' && tool.designation === 'deconstruct') ||
      tool.kind === 'cancel';
    if (this.layers.roof.visible !== visible) {
      this.layers.roof.setVisible(visible);
    }
  }

  // Flickering flames on burning tiles in view.
  private drawFires(): void {
    const g = this.fireFx;
    g.clear();
    const sim = controller.sim;
    if (sim.burning.size === 0) {
      return;
    }
    const world = sim.world;
    const view = this.visibleTiles();
    const now = this.time.now;
    for (const i of sim.burning) {
      const x = world.xOf(i);
      const y = world.yOf(i);
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) {
        continue;
      }
      const px = x * TILE;
      const py = y * TILE;
      const base = py + TILE - 2;
      // Embers along the bottom, three tongues of flame each flickering to its own height, a bright core,
      // and a puff of smoke drifting up out of it.
      g.fillStyle(0x8a2a08, 0.85).fillRect(px + 2, base - 2, TILE - 4, 3);
      for (let k = 0; k < 3; k++) {
        const cx = px + 4 + k * 4;
        const lick = 0.6 + 0.4 * Math.abs(Math.sin(now / (90 + k * 23) + i * 1.7 + k * 2.1));
        const h = (k === 1 ? 12 : 9) * lick;
        g.fillStyle(0xe8590c, 0.9).fillTriangle(cx - 3, base, cx + 3, base, cx, base - h);
        g.fillStyle(0xffb347, 0.95).fillTriangle(cx - 1.5, base, cx + 1.5, base, cx, base - h * 0.6);
      }
      g.fillStyle(0xfff3b0, 0.9).fillRect(px + 6, base - 3, TILE - 12, 2);
      const rise = (now / 1400 + hash2(i, 1, 31)) % 1;
      g.fillStyle(0x5a5a60, 0.35 * (1 - rise)).fillCircle(
        px + 8 + Math.sin(now / 500 + i) * 2,
        py - rise * 10,
        2.5 + rise * 3,
      );
    }
  }

  // An aurora: slow green and violet curtains rippling across the top of the night sky.
  private drawAurora(g: Phaser.GameObjects.Graphics, v: Phaser.Geom.Rectangle, now: number): void {
    const sim = controller.sim;
    if (!auroraOn(sim) || !sim.isNight()) {
      return;
    }
    // Over the map only, not the dark beyond its edge.
    const w = sim.world;
    const x0 = Math.max(v.x, 0);
    const x1 = Math.min(v.right, w.width * TILE);
    const y0 = Math.max(v.y, 0);
    const y1 = Math.min(v.bottom, w.height * TILE);
    if (x1 <= x0 || y1 <= y0) {
      return;
    }
    const bands = 24;
    for (let k = 0; k < bands; k++) {
      const x = x0 + (k / bands) * (x1 - x0);
      const wave = Math.sin(now / 1400 + k * 0.6) * 0.5 + 0.5;
      const height = Math.min(y1 - y0, v.height * (0.25 + 0.2 * wave));
      g.fillStyle(k % 3 === 0 ? 0x9a6bff : 0x55ffaa, 0.06 + 0.06 * wave).fillRect(x, y0, (x1 - x0) / bands + 1, height);
    }
  }

  // On a clear day in autumn a few leaves blow across; on a clear summer night, fireflies. (Not for anyone who
  // asks for less motion: still, they'd read as specks on the map.)
  private drawSeason(g: Phaser.GameObjects.Graphics, v: Phaser.Geom.Rectangle, now: number): void {
    const sim = controller.sim;
    if (REDUCED_MOTION?.matches || !controller.settings.dayNightLighting || controller.chromebook) {
      return;
    }
    const s = this.px / this.cameras.main.zoom;
    const frac = (n: number) => n - Math.floor(n);
    if (sim.season === 'Autumn' && !sim.isNight()) {
      // (Bright, with a shadow: browns and golds were lost on the autumn grass.)
      const colors = [0xff8c1a, 0xd8342a, 0xffd23f, 0xe0602a];
      for (let k = 0; k < 36; k++) {
        const t = frac(hash2(k, 21, 83) + now * 0.00005 * (0.7 + 0.6 * hash2(k, 23, 89)));
        // (Blown the way the wind blows, further the harder it does.)
        const x = v.x + frac(hash2(k, 25, 97) + this.windDrift * 0.00005) * v.width;
        const y = v.y + t * v.height + Math.sin(now / 500 + k) * 4 * s;
        // A leaf tumbling: now edge on, now flat.
        const flat = Math.abs(Math.sin(now / 260 + k * 1.7));
        const w = (2 + flat * 3) * s;
        g.fillStyle(0x000000, 0.3).fillRect(x + 2 * s, y + 3 * s, w, 2 * s);
        g.fillStyle(colors[k % colors.length], 1).fillRect(x, y, w, 3 * s);
      }
    } else if (sim.season === 'Summer' && sim.isNight()) {
      for (let k = 0; k < 30; k++) {
        const glow = Math.sin(now / (500 + 300 * hash2(k, 31, 101)) + k * 2.3);
        if (glow < 0.3) {
          continue;
        }
        const x = v.x + frac(hash2(k, 33, 103) + Math.sin(now / 4000 + k) * 0.01) * v.width;
        const y = v.y + frac(hash2(k, 35, 107) + Math.cos(now / 3500 + k) * 0.01) * v.height;
        g.fillStyle(0xd8ff7a, 0.18 * glow).fillCircle(x, y, 7 * s);
        g.fillStyle(0xd8ff7a, 0.3 * glow).fillCircle(x, y, 3.5 * s);
        g.fillStyle(0xf2ffb0, glow).fillRect(x - s, y - s, 2 * s, 2 * s);
      }
    }
  }

  // Rain, snow, fog and storm flashes over whatever part of the map is in view.
  // How far the wind has carried what it blows (snow, leaves) across the screen, built up frame by frame from the
  // wind of the moment. (Worked out as the time so far times the wind now, every flake jumped across the screen when
  // the wind changed with the hour, and leaves turned back when it changed its way with the day.)
  private windDrift = 0;
  private windDriftAt = 0;

  private drawWeather(): void {
    const g = this.weatherFx;
    g.clear();
    const sim = controller.sim;
    const kind = sim.weather.kind;
    // For anyone whose system asks for less motion, the rain, snow and aurora hold still.
    const now = REDUCED_MOTION?.matches ? 0 : this.time.now;
    // (A gap of more than a second, the tab hidden, say, carries nothing.)
    const dt = now - this.windDriftAt;
    this.windDriftAt = now;
    if (dt > 0 && dt < 1000) {
      this.windDrift += dt * windFrom(sim) * windStrength(sim);
    }
    if (kind === 'clear') {
      this.drawSeason(g, this.cameras.main.worldView, now);
      this.drawAurora(g, this.cameras.main.worldView, now);
      return;
    }
    const cam = this.cameras.main;
    const v = cam.worldView;
    // (One of the page's pixels, in the world.)
    const s = this.px / cam.zoom;
    const frac = (n: number) => n - Math.floor(n);
    if (kind === 'rain' || kind === 'storm') {
      const storm = kind === 'storm';
      // An overcast sky, a storm's darker (at 0.2 a storm looked like a clear day with a few specks falling).
      g.fillStyle(0x0c1424, storm ? 0.3 : 0.12).fillRect(v.x, v.y, v.width, v.height);
      // Streaks slanting with the wind (the one the turbines turn in: its way and its strength), a storm's longer,
      // harder and more of them.
      const length = (storm ? 14 : 9) * s;
      const slant = (0.05 + 0.45 * windStrength(sim)) * length * windFrom(sim);
      g.lineStyle(s, 0xb4d0ff, storm ? 0.65 : 0.55);
      // (Half as many in Chromebook mode, and no splashes: still plainly rain.)
      const light = controller.chromebook;
      const drops = (storm ? 340 : 180) / (light ? 2 : 1);
      // Each drop has its own place and pace (hashed), so they scatter rather than fall in lines.
      for (let k = 0; k < drops; k++) {
        const fall = frac(hash2(k, 5, 13) + now * (storm ? 0.0016 : 0.0011) * (0.8 + 0.4 * hash2(k, 7, 17)));
        const x = v.x + frac(hash2(k, 3, 11) + fall * (slant / v.width)) * v.width;
        const y = v.y + fall * v.height;
        g.lineBetween(x, y, x + slant, y + length);
      }
      // And where they land, a brief splash.
      g.fillStyle(0xd4e4ff, 0.5);
      for (let k = 0; k < (light ? 0 : storm ? 70 : 40); k++) {
        const phase = frac(hash2(k, 11, 31) + now * 0.003);
        if (phase < 0.3) {
          const x = v.x + hash2(k + Math.floor(now * 0.003 + hash2(k, 11, 31)) * 97, 13, 37) * v.width;
          const y = v.y + hash2(k + Math.floor(now * 0.003 + hash2(k, 11, 31)) * 97, 17, 41) * v.height;
          const r = (1 + phase * 6) * s;
          g.fillRect(x - r, y, r * 2, s);
        }
      }
      // Lightning: a white flash that fades over a second, of real time: a strike often starts a fire, which pauses
      // the game, and a flash timed by the game's ticks stayed on, washing out the map just when the fire was to be
      // found. (A strike is seen when it's new, here and in the last 20 ticks: not one long past, on a load.)
      if (sim.lastLightning !== this.lightningSeen) {
        this.lightningSeen = sim.lastLightning;
        if (sim.lastLightning >= 0 && sim.tick - sim.lastLightning < 20) {
          this.lightningAt = this.time.now;
        }
      }
      const age = this.time.now - this.lightningAt;
      if (controller.settings.lightningFlashes && age < 1000) {
        g.fillStyle(0xffffff, 0.45 * (1 - age / 1000)).fillRect(v.x, v.y, v.width, v.height);
      }
    } else if (kind === 'snow') {
      // A pale, close sky while it falls.
      g.fillStyle(0xdfe8f4, 0.1).fillRect(v.x, v.y, v.width, v.height);
      g.fillStyle(0xffffff, 0.85);
      // Flakes swirl, and drift across with the wind.
      const wind = windStrength(sim);

      for (let k = 0; k < 140; k++) {
        const drift = Math.sin(now / 900 + k) * (3 + 6 * wind) * s;
        const x = v.x + frac(hash2(k, 3, 19) + this.windDrift * 0.00003) * v.width + drift;
        const y = v.y + frac(hash2(k, 5, 23) + now * 0.00018 * (0.7 + 0.6 * hash2(k, 9, 29))) * v.height;
        g.fillRect(x, y, 2 * s, 2 * s);
      }
    } else if (kind === 'fog') {
      g.fillStyle(0xc8ccd2, 0.22).fillRect(v.x, v.y, v.width, v.height);
      // Banks of it drifting slowly across, thicker here and thinner there (one even veil read as a faded
      // screen, not fog).
      const light = controller.chromebook;
      for (let k = 0; k < (light ? 5 : 9); k++) {
        const w = v.width * (0.35 + 0.3 * hash2(k, 2, 43));
        const h = w * (0.35 + 0.2 * hash2(k, 4, 47));
        const x = v.x - w / 2 + frac(hash2(k, 6, 53) + now * 0.000006 * (0.6 + hash2(k, 8, 59))) * (v.width + w);
        const y = v.y + hash2(k, 10, 61) * v.height;
        // (Ring on ring, each fainter than one solid shape, so a bank's edge is soft.)
        g.fillStyle(0xd4d8de, 0.025 + 0.02 * hash2(k, 12, 67));
        for (const r of light ? [1, 0.7, 0.4] : [1, 0.85, 0.7, 0.55, 0.4]) {
          g.fillEllipse(x, y, w * r, h * r);
        }
      }
    } else if (kind === 'drought') {
      g.fillStyle(0xffa040, 0.08).fillRect(v.x, v.y, v.width, v.height);
    }
    this.drawAurora(g, v, now);
  }

  // Drifting glints on open water. (The foam along the shore is in the ground's fringe: see ground-art.ts.)
  private drawWater(): void {
    const now = this.time.now;
    // (Chromebook mode: the glints move a little less often, a redraw of every shore in view saved.)
    if (now - this.waterAt < (controller.chromebook ? 300 : 120)) {
      return;
    }
    this.waterAt = now;
    const g = this.water;
    g.clear();
    // Far out, a shore's one-pixel line and a glint are under a pixel across, too small to see. All of them were
    // still drawn, every frame (a whole XL map's water was 55,000 rectangles, most of a zoomed-out frame).
    if (this.viewZoom < MARKER_ZOOM) {
      return;
    }
    const world = controller.sim.world;
    const view = this.visibleTiles();
    for (let y = view.y0; y <= view.y1; y++) {
      for (let x = view.x0; x <= view.x1; x++) {
        const i = world.idx(x, y);
        const t = world.terrain[i];
        if (!isWater(t)) {
          continue;
        }
        const px = x * TILE;
        const py = y * TILE;
        const seed = hash2(x, y, 5);
        const shine = Math.sin(now / 700 + seed * 12);
        if (shine > 0.4) {
          const drift = Math.floor((now / 160 + seed * 16) % 12);
          g.fillStyle(0xffffff, (shine - 0.4) * (t === DEEP ? 0.35 : 0.5));
          g.fillRect(px + 1 + drift, py + 3 + Math.floor(seed * 9), 3, 1);
        }
      }
    }
  }

  // Whether a point (in world pixels) is in view or within two tiles of it, by the view as last drawn.
  private nearView(x: number, y: number): boolean {
    const v = this.cameras.main.worldView;
    const m = TILE * 2;
    return x >= v.x - m && x <= v.right + m && y >= v.y - m && y <= v.bottom + m;
  }

  // The tiles the camera can see (plus a one-tile border), so per-frame drawing skips the rest
  // of a big map.
  private visibleTiles(): { x0: number; y0: number; x1: number; y1: number } {
    const world = controller.sim.world;
    const view = this.cameras.main.worldView;
    return {
      x0: Math.max(0, Math.floor(view.x / TILE) - 1),
      y0: Math.max(0, Math.floor(view.y / TILE) - 1),
      x1: Math.min(world.width - 1, Math.ceil(view.right / TILE) + 1),
      y1: Math.min(world.height - 1, Math.ceil(view.bottom / TILE) + 1),
    };
  }

  // ---- World tiles ----

  private buildWorld(): void {
    this.builtFor = controller.simVersion;
    this.ship?.destroy();
    this.ship = undefined;
    // A new or loaded map can share the old one's version numbers: work the lights out afresh.
    this.glowVersion = -1;
    this.terrainSeason = this.groundSeason();
    this.plantSeason = SEASON_INDEX[controller.sim.season] ?? 1;
    // A drag or pan begun on the old map mustn't carry its tile indexes onto the new one.
    this.drag = null;
    this.pan = null;
    this.pinch = null;
    const world = controller.sim.world;
    this.map?.destroy();
    this.itemLabels.forEach((label) => label.destroy());
    this.itemLabels.clear();
    this.fullStacks.clear();
    this.pawns.forEach((pawn) => {
      pawn.root.destroy();
      pawn.label.destroy();
    });
    this.pawns.clear();
    this.raiders.forEach((raider) => raider.destroy());
    this.raiders.clear();
    this.raiderLabels.forEach((label) => label.destroy());
    this.raiderLabels.clear();
    this.captives.forEach((captive) => captive.destroy());
    this.captives.clear();
    this.traders.forEach((trader) => trader.destroy());
    this.traders.clear();
    this.beasts.forEach((beast) => beast.destroy());
    this.beasts.clear();

    const map = this.make.tilemap({ width: world.width, height: world.height, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage(TILESET_KEY, TILESET_KEY, TILE, TILE, 0, 0)!;
    const layer = (name: string, depth: number) => map.createBlankLayer(name, tileset)!.setDepth(depth);
    // The ground covers every tile and seldom changes (a season, ice on the water), so the GPU draws it from a
    // texture of tile indexes in one go. Drawn tile by tile like the other layers, it was the biggest part of a
    // zoomed-out frame on a slow phone.
    // (From a tileset of its own: see GroundAtlas.)
    this.ground.clear();
    this.ground.setLook(this.terrainSeason, TERRAIN_LANDS[this.land()]);
    const groundTiles = map.addTilesetImage(GROUND_KEY, GROUND_KEY, TILE, TILE, GROUND_PAD, GROUND_PAD, 0)!;
    map.createBlankLayer('terrain', groundTiles)!.destroy(false);
    const ground = new Phaser.Tilemaps.TilemapGPULayer(this, map, map.getLayerIndex('terrain')!, groundTiles);
    this.add.existing(ground.setDepth(0));
    // Zoomed far out, every tree and rock on the map is in view, and drawing them tile by tile was the
    // biggest part of a frame on a slow machine. Out there the GPU draws a copy of the layer instead (without
    // the seasonal tints, too small to see), brought up to date at most once a second.
    // (From its own copy of the art: see TILESET_FAR_KEY.)
    const farTiles = map.addTilesetImage(TILESET_FAR_KEY, TILESET_FAR_KEY, TILE, TILE, PAD_MARGIN, PAD_SPACING, 0)!;
    map.createBlankLayer('featureFar', farTiles)!.destroy(false);
    const featureFar = new Phaser.Tilemaps.TilemapGPULayer(this, map, map.getLayerIndex('featureFar')!, farTiles);
    this.add.existing(featureFar.setDepth(3).setVisible(false));
    this.featuresFar = false;
    this.layers = {
      terrain: ground,
      shade: layer('shade', 2.5),
      crowns: layer('crowns', 3.2),
      floor: layer('floor', 0.6),
      // Planned floors show under furniture rather than over it.
      floorPlan: layer('floorPlan', 0.7).setAlpha(0.55),
      filth: layer('filth', 0.8),
      zone: layer('zone', 1),
      indoor: layer('indoor', 2),
      feature: layer('feature', 3),
      featureFar,
      items: layer('items', 4),
      roof: layer('roof', 4.6),
      blueprint: layer('blueprint', 5).setAlpha(0.55),
      designation: layer('designation', 6),
    };
    this.map = map;
    this.filled.clear();
    for (const l of Object.values(this.layers)) {
      if (l instanceof Phaser.Tilemaps.TilemapLayer) {
        this.cullFilled(l);
      }
    }

    this.drawnTerrain = Uint8Array.from(world.terrain);
    this.drawnSolid = Uint8Array.from({ length: world.size }, (_, i) => joinsAs(world, i));
    for (let i = 0; i < world.size; i++) {
      this.drawTile(world, i);
      this.drawShadeAt(world, i);
    }
    this.buildPatches(world);
    this.syncIndoor(world);
    this.roomsVersion = world.structureVersion;
    world.dirty.clear();

    this.buildLight(world);
    const size = world.width * TILE;
    this.night.setSize(size + 4000, size + 4000).setPosition(-2000, -2000);
    this.fitBounds();
    for (const c of controller.sim.colonists) {
      this.pawns.set(c.id, this.createPawn(c));
    }
  }

  private put(layer: Phaser.Tilemaps.TilemapLayer, x: number, y: number, frame: number): Phaser.Tilemaps.Tile | null {
    // (A tile that's empty already, or shows this already, is left alone: most of what a redraw asks for.)
    const filled = this.filled.get(layer);
    const at = y * layer.layer.width + x;
    if (frame < 0) {
      if (filled && !filled.delete(at)) {
        return null;
      }
      layer.removeTileAt(x, y, false, false);
      return null;
    }
    if (filled?.has(at)) {
      const tile = layer.layer.data[y][x];
      if (tile?.index === frame) {
        return tile;
      }
    }
    filled?.add(at);
    return layer.putTileAt(frame, x, y, false);
  }

  // Most layers are mostly empty, but Phaser finds the tiles to draw by looking at every tile in view, which
  // zoomed out on a big map is thousands a layer, every frame. So each layer keeps a list of its filled tiles,
  // and when that's the shorter list, those are the ones looked at.
  private filled = new Map<Phaser.Tilemaps.TilemapLayer, Set<number>>();
  private cullFilled(layer: Phaser.Tilemaps.TilemapLayer): void {
    const filled = new Set<number>();
    this.filled.set(layer, filled);
    const scan = layer.cullCallback;
    const width = layer.layer.width;
    const height = layer.layer.height;
    layer.cullCallback = (
      data: Phaser.Tilemaps.LayerData,
      camera: Phaser.Cameras.Scene2D.Camera,
      out: Phaser.Tilemaps.Tile[],
      order: number,
    ) => {
      const view = camera.worldView;
      const x0 = Math.max(0, Math.floor(view.x / TILE) - 1);
      const y0 = Math.max(0, Math.floor(view.y / TILE) - 1);
      const x1 = Math.min(width - 1, Math.ceil(view.right / TILE));
      const y1 = Math.min(height - 1, Math.ceil(view.bottom / TILE));
      if (filled.size >= (x1 - x0 + 1) * (y1 - y0 + 1)) {
        return scan(data, camera, out, order);
      }
      // (Tiles on a layer never overlap, so the order they're drawn in doesn't matter.)
      out.length = 0;
      for (const i of filled) {
        const x = i % width;
        const y = (i - x) / width;
        if (x < x0 || x > x1 || y < y0 || y > y1) {
          continue;
        }
        const tile = data.data[y][x];
        if (tile && tile.index !== -1 && tile.visible && tile.alpha !== 0) {
          out.push(tile);
        }
      }
      return out;
    };
  }

  // Trees and bushes turn with the seasons (warm in autumn, frosted in winter), and a crop that's ready to
  // harvest ripens to gold, so it can be told from one still growing.
  private featureTint(world: World, i: number): number {
    const f = world.feature[i];
    if (f === NONE) {
      return 0xffffff;
    }
    const def = featureDef(f);
    if (def.crop) {
      return world.growth[i] >= 1 ? 0xffe27a : 0xffffff;
    }
    // (Trees have art for each season.)
    const plant = f !== TREE && def.natural && (def.harvest?.work === 'chop' || def.harvest?.work === 'forage');
    return !plant ? 0xffffff : this.plantSeason === 2 ? 0xffb36b : this.plantSeason === 3 ? 0xc4d0de : 0xffffff;
  }

  // The signal beacon: a pulse spreading from it while it transmits, and the ship beside it once landed.
  private syncBeacon(): void {
    const sim = controller.sim;
    const tile = beaconTile(sim);
    this.beaconFx.clear();
    if (tile === undefined) {
      this.ship?.setVisible(false);
      return;
    }
    const world = sim.world;
    const x = (world.xOf(tile) + 0.5) * TILE;
    const y = (world.yOf(tile) + 0.5) * TILE;
    if (transmitting(sim)) {
      const t = (this.time.now % 2400) / 2400;
      this.beaconFx.lineStyle(1, 0x7fe0ff, 0.6 * (1 - t)).strokeCircle(x, y - 6, 4 + t * TILE * 3);
    }
    // After boarding the ship stays, the colonists gone aboard.
    if (sim.beacon.landed) {
      // With the buildings: shaded at night, under the rain.
      this.ship ??= this.add.image(0, 0, 'ship').setDepth(Depth.NIGHT - 1);
      this.ship.setPosition(x + TILE * 1.5, y - TILE * 0.5).setVisible(true);
    } else {
      this.ship?.setVisible(false);
    }
  }

  // Each sculpture shows how well it was made: poor work is cracked, excellent work gleams silver,
  // and a masterwork stands on a gold-trimmed plinth that catches the light.
  private drawArt(): void {
    const g = this.artFx;
    g.clear();
    const sim = controller.sim;
    const world = sim.world;
    const view = this.visibleTiles();
    const time = this.time.now;
    for (const [i, art] of sim.artworks) {
      const x0 = world.xOf(i);
      const y0 = world.yOf(i);
      if (x0 < view.x0 || x0 > view.x1 || y0 < view.y0 || y0 > view.y1 || !sim.artworkAt(i)) {
        continue;
      }
      const x = x0 * TILE;
      const y = y0 * TILE;
      if (art.quality < POOR_ART) {
        g.lineStyle(1, 0x2a221c, 0.8);
        g.lineBetween(x + 6, y + 4, x + 8, y + 7).lineBetween(x + 8, y + 7, x + 7, y + 10);
        g.lineBetween(x + 10, y + 11, x + 12, y + 13);
      } else if (art.quality >= MASTERWORK) {
        g.fillStyle(0xe8b93a, 1).fillRect(x + 3, y + 13, 10, 1);
        g.fillStyle(0xfff1a8, 1).fillRect(x + 4, y + 13, 2, 1);
        // A slow twinkle, off-beat from its neighbours.
        const twinkle = 0.5 + 0.5 * Math.sin(time / 380 + i * 1.7);
        const sx = x + 3 + Math.floor(hash2(i, 1, 41) * 10);
        const sy = y + 2 + Math.floor(hash2(i, 2, 41) * 6);
        g.fillStyle(0xfff6c8, twinkle).fillRect(sx, sy, 1, 1);
        g.fillStyle(0xfff6c8, twinkle * 0.6)
          .fillRect(sx - 1, sy, 1, 1)
          .fillRect(sx + 1, sy, 1, 1)
          .fillRect(sx, sy - 1, 1, 1)
          .fillRect(sx, sy + 1, 1, 1);
      } else if (art.quality >= EXCELLENT) {
        g.fillStyle(0xd8e4ee, 0.9).fillRect(x + 3, y + 13, 10, 1);
        const gleam = 0.35 + 0.35 * Math.sin(time / 600 + i);
        g.fillStyle(0xffffff, gleam).fillRect(x + 7, y + 3, 1, 3);
      }
    }
  }

  // The ground's look: snow while snow lies on it (it settles while snow falls and melts above freezing), and
  // otherwise the season's, a bare winter like late autumn. (It was white all winter, rain at 4°C and all.)
  private groundSeason(): number {
    const season = SEASON_INDEX[controller.sim.season] ?? 1;
    return snowOnGround(controller.sim) ? 3 : season === 3 ? 2 : season;
  }

  // The ground changes with the seasons and the snow: green in spring and summer, golden in autumn and a bare
  // winter, white under snow. Plants are tinted for the season.
  private syncSeason(world: World): void {
    const season = this.groundSeason();
    const plants = SEASON_INDEX[controller.sim.season] ?? 1;
    if (season === this.terrainSeason && plants === this.plantSeason) {
      return;
    }
    this.terrainSeason = season;
    this.plantSeason = plants;
    this.ground.setLook(season, TERRAIN_LANDS[this.land()]);
    for (const i of world.tilesWith('features')) {
      if (world.feature[i] === TREE) {
        this.drawTree(world, i);
        continue;
      }
      const tile = this.layers.feature.getTileAt(world.xOf(i), world.yOf(i));
      if (tile) {
        tile.tint = this.featureTint(world, i);
      }
    }
  }

  // A tree by its kind and the season, and its crown on the tile behind.
  private drawTree(world: World, i: number): Phaser.Tilemaps.Tile | null {
    const x = world.xOf(i);
    const y = world.yOf(i);
    const kind = treeKind(x, y, TERRAIN_LANDS[this.land()]);
    if (y > 0) {
      this.put(this.layers.crowns, x, y - 1, Frames.treeTop(kind, this.plantSeason));
    }
    return this.put(this.layers.feature, x, y, Frames.tree(kind, this.plantSeason));
  }

  private drawTile(world: World, i: number): void {
    const x = world.xOf(i);
    const y = world.yOf(i);
    const L = this.layers;
    this.drawGround(world, i);
    this.put(L.floor, x, y, this.floorFrame(world, i));
    this.put(L.roof, x, y, world.roof[i] !== NONE ? Frames.feature(world.roof[i]) : -1);
    this.put(L.filth, x, y, world.filth[i] !== 0 ? Frames.filth(world.filthKind(i), world.filthAmount(i)) : -1);
    const zone = world.zone[i];
    this.put(L.zone, x, y, zone === 0 ? -1 : zone >= GROW_ZONE ? Frames.GROW_ZONE : Frames.ZONE);
    const f = world.feature[i];
    const featureFrame = this.featureFrame(world, i);
    const tree = f === TREE;
    const featureTile = tree ? this.drawTree(world, i) : this.put(L.feature, x, y, featureFrame);
    if (!tree && y > 0) {
      this.put(L.crowns, x, y - 1, -1);
    }
    const far = L.featureFar.getTileAt(x, y, true);
    if ((far?.index ?? -1) !== featureFrame) {
      if (featureFrame < 0) {
        L.featureFar.removeTileAt(x, y, false, false);
      } else {
        L.featureFar.putTileAt(featureFrame, x, y, false);
      }
      this.featuresChanged = true;
    }
    if (featureTile) {
      featureTile.tint = this.featureTint(world, i);
    }
    this.put(L.items, x, y, world.itemType[i] !== NONE ? Frames.item(world.itemType[i]) : -1);
    const bp = world.blueprint[i];
    const floorPlan = bp !== NONE && featureDef(bp).layer === 'floor';
    this.put(L.blueprint, x, y, bp !== NONE && !floorPlan ? Frames.blueprint(bp) : -1);
    this.put(L.floorPlan, x, y, floorPlan ? Frames.blueprint(bp) : -1);
    this.put(
      L.designation,
      x,
      y,
      world.designation[i] !== Designation.NONE ? Frames.designation(world.designation[i]) : -1,
    );
    this.updateItemLabel(world, i);
  }

  private floorFrame(world: World, i: number): number {
    const f = world.floor[i];
    if (f !== ROAD) {
      return f === NONE ? -1 : Frames.feature(f);
    }
    // (It runs on into more road, any other floor, and up to a wall or door.)
    const mask = neighbourMask(
      world.xOf(i),
      world.yOf(i),
      world.width,
      world.height,
      (n) => (joinsAs(world, n) & 13) !== 0,
      true,
    );
    return Frames.road(massIndex(mask));
  }

  // What stands on a tile: rock and walls by what they join up with, the rest one picture each.
  private featureFrame(world: World, i: number): number {
    const f = world.feature[i];
    if (f === NONE) {
      return -1;
    }
    const wall = WALL_OF.get(f);
    const door = DOOR_OF.get(f);
    if (f === ROCK || f === IRON_VEIN || wall !== undefined || door !== undefined) {
      const x = world.xOf(i);
      const y = world.yOf(i);
      const mask = neighbourMask(x, y, world.width, world.height, (n) => world.blocksRoom(n), true);
      const sides = sidesOf(mask);
      if (wall !== undefined) {
        return Frames.wall(wall, sides);
      }
      if (door !== undefined) {
        // (Walls north and south of it, and not both beside it: the wall runs north to south.)
        return (sides & 5) === 5 && (sides & 10) !== 10 ? Frames.doorSide(door) : Frames.feature(f);
      }
      const look = Math.floor(hash2(x, y, 29) * 4);
      return mask === 255 && look > 1
        ? Frames.rockInner(f === IRON_VEIN, look - 1)
        : Frames.rock(f === IRON_VEIN, massIndex(mask));
    }
    if (f === FENCE || f === GATE) {
      const mask = neighbourMask(
        world.xOf(i),
        world.yOf(i),
        world.width,
        world.height,
        (n) => (joinsAs(world, n) & 3) !== 0,
      );
      const sides = sidesOf(mask);
      return f === FENCE
        ? Frames.fence(sides)
        : (sides & 5) !== 0 && (sides & 10) === 0
          ? Frames.gateSide
          : Frames.feature(f);
    }
    return featureDef(f).crop ? Frames.crop(f, world.growth[i]) : Frames.feature(f);
  }

  // A tile's ground, with the kinds next door that lie over it creeping in over its edges: up to two, the lowest and
  // the highest. (Every tile has ground, and most redraws of a tile leave it as it was.)
  private drawGround(world: World, i: number): void {
    const x = world.xOf(i);
    const y = world.yOf(i);
    const own = world.terrain[i];
    const rank = terrainRank(own);
    let low = -1;
    let high = -1;
    for (const [dx, dy] of NEIGHBOURS) {
      if (!world.inBounds(x + dx, y + dy)) {
        continue;
      }
      const t = world.terrain[world.idx(x + dx, y + dy)];
      if (t !== own && terrainRank(t) > rank) {
        low = low < 0 || terrainRank(t) < terrainRank(low) ? t : low;
        high = high < 0 || terrainRank(t) > terrainRank(high) ? t : high;
      }
    }
    const fringe = (t: number): Fringe => ({
      terrain: t,
      mask: neighbourMask(x, y, world.width, world.height, (n) => world.terrain[n] === t),
    });
    const frame =
      low < 0
        ? this.ground.plainFrame(own, terrainVariant(x, y))
        : this.ground.mixFrame(own, low === high ? [fringe(low)] : [fringe(low), fringe(high)]);
    if (this.layers.terrain.getTileAt(x, y, true)?.index === frame) {
      return;
    }
    const tile = this.layers.terrain.putTileAt(frame, x, y, false);
    if (tile) {
      // (Half the plain ones mirrored: twice the looks, so a pebble isn't always in the same spot.)
      tile.flipX = low < 0 && hash2(x, y, 23) < 0.5;
    }
    this.groundChanged = true;
  }

  // Shade falling on a tile from what's tall to the north and west of it.
  private drawShadeAt(world: World, i: number): void {
    const x = world.xOf(i);
    const y = world.yOf(i);
    let sides = 0;
    if (!world.blocksRoom(i)) {
      const mask = neighbourMask(x, y, world.width, world.height, (n) => world.blocksRoom(n));
      sides = (mask & N ? 1 : 0) | (mask & W ? 2 : 0) | (mask & NW ? 4 : 0);
    }
    this.put(this.layers.shade, x, y, sides ? Frames.shade(sides) : -1);
  }

  private buildPatches(world: World): void {
    const key = 'ground-patches';
    this.patches?.destroy();
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
    const texture = this.textures.createCanvas(key, world.width, world.height)!;
    const ctx = texture.getContext();
    const image = ctx.createImageData(world.width, world.height);
    for (let i = 0; i < world.size; i++) {
      const v = fbm(world.xOf(i) / 9, world.yOf(i) / 9, 1601, 3) - 0.5;
      const light = v > 0 ? 255 : 0;
      image.data.set([light, light, v > 0 ? 170 : 40, Math.min(1, Math.abs(v) * 2.4) * (v > 0 ? 34 : 58)], i * 4);
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.patches = this.add.image(0, 0, key).setOrigin(0).setScale(TILE).setDepth(0.3);
  }

  private updateItemLabel(world: World, i: number): void {
    const count = world.itemType[i] !== NONE ? world.itemCount[i] : 0;
    let label = this.itemLabels.get(i);
    if (count <= 1) {
      label?.destroy();
      this.itemLabels.delete(i);
      this.fullStacks.delete(i);
      return;
    }
    if (count >= itemDef(world.itemType[i]).stackLimit) {
      this.fullStacks.add(i);
    } else {
      this.fullStacks.delete(i);
    }
    if (!label) {
      // A small badge in the tile's corner, so the item itself still shows.
      label = this.mapText((world.xOf(i) + 1) * TILE, (world.yOf(i) + 1) * TILE, '', {
        // (Not monospace: its dotted zero read as an 8.)
        fontFamily: 'system-ui, sans-serif',
        fontSize: '5px',
        color: '#ffffff',
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        padding: { x: 1, y: 0 },
      })
        .setOrigin(1, 1)
        .setResolution(6)
        .setDepth(4.5)
        // (Hidden until the next frame's pass, which knows the zoom and whether the stack is full: shown here, a
        // new count flashed up for a frame where counts are left off.)
        .setVisible(false);
      this.itemLabels.set(i, label);
    }
    label.setText(count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : String(count));
  }

  private syncDirty(world: World): void {
    if (world.dirty.size === 0) {
      return;
    }
    // A wall gone up or rock mined changes how its neighbours join up, and the ground changing (ice, a drained
    // shore) its neighbours' fringes: those are drawn again too.
    const joins = new Set<number>();
    const fringes = new Set<number>();
    const around = (i: number, out: Set<number>) => {
      out.add(i);
      for (const [dx, dy] of NEIGHBOURS) {
        if (world.inBounds(world.xOf(i) + dx, world.yOf(i) + dy)) {
          out.add(world.idx(world.xOf(i) + dx, world.yOf(i) + dy));
        }
      }
    };
    world.dirty.forEach((i) => {
      const now = joinsAs(world, i);
      if (now !== this.drawnSolid[i]) {
        this.drawnSolid[i] = now;
        around(i, joins);
      }
      if (world.terrain[i] !== this.drawnTerrain[i]) {
        this.drawnTerrain[i] = world.terrain[i];
        around(i, fringes);
      }
      this.drawTile(world, i);
    });
    joins.forEach((i) => {
      if (!world.dirty.has(i)) {
        this.drawTile(world, i);
      }
      this.drawShadeAt(world, i);
    });
    fringes.forEach((i) => this.drawGround(world, i));
    world.dirty.clear();
  }

  private syncIndoor(world: World): void {
    const sim = controller.sim;
    for (let i = 0; i < world.size; i++) {
      this.put(
        this.layers.indoor,
        world.xOf(i),
        world.yOf(i),
        !world.blocksRoom(i) && sim.isIndoors(i) ? Frames.INDOOR : -1,
      );
    }
  }

  // ---- Colonists ----

  // Armor over the shirt and the weapon in hand, empty until they're told what to show.
  private createGear(): [Phaser.GameObjects.Image, Phaser.GameObjects.Image] {
    return [
      this.add.image(0, 0, 'pawn-armor').setVisible(false),
      this.add.image(5, 2, TILESET_KEY, Frames.item(1)).setScale(0.65).setVisible(false),
    ];
  }

  private showGear(
    armor: Phaser.GameObjects.Image,
    weapon: Phaser.GameObjects.Image,
    armorItem: number | undefined,
    // The weapon's key, or null with none in hand.
    held: string | null,
    left: boolean,
  ): void {
    armor.setVisible(armorItem !== undefined);
    if (armorItem !== undefined) {
      armor.setTint(ARMOR_TINTS.get(armorItem) ?? 0xb0b0b0);
    }
    const item = held === null ? undefined : weaponDef(held).item;
    weapon.setVisible(item !== undefined);
    if (item !== undefined) {
      weapon
        .setFrame(Frames.item(item))
        .setX(left ? -5 : 5)
        .setFlipX(left);
    }
  }

  private createPawn(c: Colonist): PawnView {
    const color = Phaser.Display.Color.HexStringToColor(c.color).color;
    const legs = this.add.image(0, 0, 'pawn-legs-0');
    const body = this.add.image(0, 0, 'pawn-body').setTint(color);
    const head = this.add.image(0, 0, headTexture(this, c.id, c.age));
    const figure = this.add.container(0, 0, [legs, body, head, ...this.createGear()]);
    const carry = this.add.image(5, 3, TILESET_KEY, Frames.item(1)).setScale(0.55).setVisible(false);
    const label = this.mapText(0, -11, c.name, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '6px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 2,
    })
      .setOrigin(0.5, 1)
      .setResolution(4)
      // Names go on their own layer, above every figure, so a neighbour never hides one.
      .setDepth(Depth.PAWNS + 0.5);
    const zzz = this.mapText(6, -6, 'z', { fontFamily: 'monospace', fontSize: '6px', color: '#cfe3ff' })
      .setResolution(4)
      .setVisible(false);
    const alert = this.mapText(0, -18, '!', {
      fontFamily: 'monospace',
      fontSize: '8px',
      color: '#ff7a5c',
      stroke: '#000000',
      strokeThickness: 2,
    })
      .setOrigin(0.5, 1)
      .setResolution(4)
      .setVisible(false);
    const root = this.add.container(0, 0, [figure, carry, zzz, alert]).setDepth(Depth.PAWNS);
    return { root, figure, carry, zzz, alert, label };
  }

  private pawnPosition(c: Colonist): { x: number; y: number } {
    const world = controller.sim.world;
    const from = c.tile;
    const to = c.path.length > 0 ? c.path[0] : c.tile;
    // Extrapolate into the next tick so movement stays smooth at any frame rate.
    const t = Math.min(1, c.moveProgress + controller.tickFraction * controller.sim.moveRate(c));
    const x = world.xOf(from) + (world.xOf(to) - world.xOf(from)) * t;
    const y = world.yOf(from) + (world.yOf(to) - world.yOf(from)) * t;
    return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
  }

  private syncPawns(): void {
    const time = this.time.now;
    const world = controller.sim.world;
    for (const c of controller.sim.colonists) {
      let pawn = this.pawns.get(c.id);
      if (!pawn) {
        // Newcomers who joined mid-game.
        pawn = this.createPawn(c);
        this.pawns.set(c.id, pawn);
      }
      const { x, y } = this.pawnPosition(c);
      const moving = c.path.length > 0;
      const { dead, downed } = c.health;
      // A bob in the step when walking (not when crawling).
      pawn.root.setPosition(x, y + (moving && !downed ? -Math.abs(Math.sin(time / 90)) * 1.2 : 0));
      // Once the colony has boarded the ship, nobody is left on the map; an expedition is off it.
      // The dead lie where they fell until they're buried.
      pawn.root.setVisible(
        !controller.sim.departed && c.away !== 'gone' && !buried(c) && this.nearView(pawn.root.x, pawn.root.y),
      );
      (pawn.figure.getAt(0) as Phaser.GameObjects.Image).setTexture(stride(moving && !downed && !dead, time));
      // (Hair greys with age.)
      const head = pawn.figure.getAt(2) as Phaser.GameObjects.Image;
      const look = headTexture(this, c.id, c.age);
      if (head.texture.key !== look) {
        head.setTexture(look);
      }
      // Facing the way they're walking.
      const ahead = moving ? world.xOf(c.path[0]) - world.xOf(c.tile) : 0;
      if (ahead !== 0) {
        head.setFlipX(ahead < 0);
      }
      // (The weapon only while it's wanted: drafted, or out hunting.)
      const armed = (c.drafted || c.job?.type === 'hunt') && !c.sleeping && !dead && !downed && !c.carrying;
      this.showGear(
        pawn.figure.getAt(3) as Phaser.GameObjects.Image,
        pawn.figure.getAt(4) as Phaser.GameObjects.Image,
        c.armor?.item,
        armed ? c.weapon : null,
        head.flipX,
      );
      pawn.root.setAlpha(dead ? 0.55 : 1);
      pawn.figure.setAngle(c.sleeping || dead || downed ? 90 : 0);
      // Children are small, teens nearly grown.
      pawn.figure.setScale(c.age < TEEN ? 0.7 : c.age < ADULT ? 0.85 : 1);
      pawn.zzz.setVisible(c.sleeping).setY(-6 - ((time / 400) % 3));
      pawn.label.setVisible(controller.settings.showNames && this.labelsReadable && pawn.root.visible);
      // Only when it changes: setting a text's colour redraws and re-uploads it, every frame, for every pawn.
      const mark = downed ? '+' : '!';
      if (pawn.alert.text !== mark) {
        pawn.alert.setText(mark).setColor(downed ? '#ff5c5c' : '#ff7a5c');
      }
      pawn.alert.setVisible(downed || controller.sim.inMentalBreak(c));
      if (c.carrying) {
        pawn.carry.setFrame(Frames.item(c.carrying.item)).setVisible(true);
      } else {
        pawn.carry.setVisible(false);
      }
    }
    this.staggerNames();
    this.fadeCountsUnderNames();
  }

  // Colonists side by side would run their names together: one that would overlap a neighbour's goes up
  // a line (up to two lines), and one that still would is faded out rather than drawn over the others.
  // A colonist's "!" or "+" sits just above their own name.
  // Where colonists' names went this frame, for raiders' names to keep clear of (in a melee they lay on each
  // other: "Petra" under "Raider").
  private colonistNames: { left: number; right: number; y: number }[] = [];
  private staggerNames(): void {
    const NAME_Y = -11;
    const LINE = 7;
    const LEVELS = 3;
    const pawns = [...this.pawns.values()].filter((p) => p.root.visible).sort((a, b) => a.root.x - b.root.x);
    // Each name where it would be drawn, checked against those already placed (a level each colonist's own: a
    // name a line up from one colonist lay right on the name of the colonist a tile above, and a crowd at a
    // gathering read "DYaran").
    const placed: { left: number; right: number; y: number }[] = [];
    this.colonistNames = placed;
    for (const pawn of pawns) {
      const half = pawn.label.width / 2;
      const left = pawn.root.x - half;
      const right = pawn.root.x + half;
      const clash = (y: number) =>
        placed.some((o) => Math.abs(o.y - y) < LINE && o.right + 1 > left && o.left < right + 1);
      let level = 0;
      while (level < LEVELS && clash(pawn.root.y + NAME_Y - level * LINE)) {
        level++;
      }
      const fits = level < LEVELS;
      const offset = NAME_Y - (fits ? level : 0) * LINE;
      pawn.label.setPosition(pawn.root.x, pawn.root.y + offset).setAlpha(fits ? this.nameAlpha(pawn.label) : 0);
      pawn.alert.setY(pawn.label.visible && fits ? offset - LINE : NAME_Y - LINE);
      if (fits) {
        placed.push({ left, right, y: pawn.root.y + offset });
      }
    }
  }

  // A name covers part of the tile above its owner: it fades while the mouse is over it, so what lies
  // there can be seen (and clicked). (Not for a finger: its last tap would leave the name faded.)
  private nameAlpha(label: Phaser.GameObjects.Text): number {
    const pointer = this.input.activePointer;
    if (!pointer || pointer.wasTouch) {
      return 1;
    }
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const half = label.width / 2 + 1;
    // (Its anchor is its bottom edge.)
    const over = Math.abs(point.x - label.x) <= half && point.y >= label.y - 9 && point.y <= label.y + 1;
    return over ? 0.2 : 1;
  }

  // A stack's count under a colonist's name makes both hard to read: the count fades while a name is
  // over it.
  private fadedCounts = new Set<number>();
  private fadeCountsUnderNames(): void {
    const world = controller.sim.world;
    const covered = new Set<number>();
    if (controller.settings.showNames && this.itemLabels.size > 0) {
      for (const pawn of this.pawns.values()) {
        if (!pawn.root.visible) {
          continue;
        }
        // The name sits above the figure's head, centred, about 8px tall (a line higher if staggered).
        const half = pawn.label.width / 2 + 2;
        // (Its anchor is its bottom edge.)
        const top = pawn.label.y - 9;
        const bottom = pawn.label.y + 1;
        for (let ty = Math.floor(top / TILE); ty <= Math.floor(bottom / TILE); ty++) {
          for (let tx = Math.floor((pawn.root.x - half) / TILE); tx <= Math.floor((pawn.root.x + half) / TILE); tx++) {
            if (tx >= 0 && ty >= 0 && tx < world.width && ty < world.height) {
              const i = world.idx(tx, ty);
              if (this.itemLabels.has(i)) {
                covered.add(i);
              }
            }
          }
        }
      }
    }
    for (const i of this.fadedCounts) {
      if (!covered.has(i)) {
        this.itemLabels.get(i)?.setAlpha(1);
      }
    }
    for (const i of covered) {
      this.itemLabels.get(i)?.setAlpha(0.15);
    }
    this.fadedCounts = covered;
  }

  // Visiting traders: green-clad figures with green name labels. An envoy (waiting on an answer, or on their way
  // home with it) wears blue, with a gold name.
  private syncTraders(): void {
    const sim = controller.sim;
    const world = sim.world;
    const d = sim.diplomacy;
    const envoys = [...(d.envoy?.visitor ? [d.envoy.visitor] : []), ...(d.departing ?? [])];
    const envoyIds = new Set(envoys.map((v) => v.id));
    const visitors = [...(sim.caravan?.visitors ?? []), ...envoys];
    const present = new Set(visitors.map((v) => v.id));
    for (const [id, trader] of this.traders) {
      if (!present.has(id)) {
        trader.destroy();
        this.traders.delete(id);
      }
    }
    for (const v of visitors) {
      let trader = this.traders.get(v.id);
      if (!trader) {
        const legs = this.add.image(0, 0, 'pawn-legs-0');
        const envoy = envoyIds.has(v.id);
        const body = this.add.image(0, 0, 'pawn-body').setTint(envoy ? 0x4a6fa5 : 0x5f9a4a);
        const head = this.add.image(0, 0, headTexture(this, v.id));
        const label = this.mapText(0, -11, v.name, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '6px',
          color: envoy ? '#ffd98a' : '#9fe38a',
          stroke: '#000000',
          strokeThickness: 2,
        })
          .setOrigin(0.5, 1)
          .setResolution(4);
        trader = this.add.container(0, 0, [legs, body, head, label]).setDepth(Depth.PAWNS);
        this.traders.set(v.id, trader);
      }
      const to = v.path.length > 0 ? v.path[0] : v.tile;
      const x = world.xOf(v.tile) + (world.xOf(to) - world.xOf(v.tile)) * v.moveProgress;
      const y = world.yOf(v.tile) + (world.yOf(to) - world.yOf(v.tile)) * v.moveProgress;
      trader.setPosition((x + 0.5) * TILE, (y + 0.5) * TILE);
      (trader.getAt(0) as Phaser.GameObjects.Image).setTexture(stride(v.path.length > 0, this.time.now));
      (trader.getAt(3) as Phaser.GameObjects.Text).setVisible(controller.settings.showNames && this.labelsReadable);
    }
  }

  private createRaider(e: Enemy, ally = false): Phaser.GameObjects.Container {
    // Allies wear the Meadow Kin's blue-green warband tunic (their traders wear plain green).
    const tint = ally ? 0x3f7f8a : e.faction === 0 ? 0x8a5a3c : 0x5a5a64;
    // Raiders' boots are darker than colonists'.
    const legs = this.add.image(0, 0, 'pawn-legs-0').setTint(0x9a9aa0);
    const body = this.add.image(0, 0, 'pawn-body').setTint(tint);
    // Allies go bareheaded, like the traders from the same valley; raiders wear hoods.
    const head = this.add.image(0, 0, ally ? headTexture(this, e.id) : 'raider-head');
    // Allies carry a small round shield on the arm, so they read as fighters rather than traders.
    const parts: Phaser.GameObjects.GameObject[] = [legs, body, head];
    if (ally) {
      const shield = this.add.graphics();
      shield.fillStyle(0x3a2814, 1).fillCircle(-4, 2, 3.8);
      shield.fillStyle(0x7a5530, 1).fillCircle(-4, 2, 3.1);
      shield.fillStyle(0xe8d27a, 1).fillCircle(-4, 2, 1.2);
      parts.push(shield);
    }
    const [armor, weapon] = this.createGear();
    this.showGear(armor, weapon, e.armorItem, e.weapon, false);
    // (Under the shield, over the shirt.)
    parts.splice(3, 0, armor, weapon);
    return this.add.container(0, 0, parts).setDepth(Depth.PAWNS);
  }

  private syncAnimals(): void {
    const sim = controller.sim;
    const world = sim.world;
    const alive = new Set(sim.animals.map((a) => a.id));
    for (const [id, beast] of this.beasts) {
      if (!alive.has(id)) {
        beast.destroy();
        this.beasts.delete(id);
      }
    }
    for (const a of sim.animals) {
      let beast = this.beasts.get(a.id);
      if (!beast) {
        beast = this.createAnimal(a);
        this.beasts.set(a.id, beast);
      }
      const to = a.path.length > 0 ? a.path[0] : a.tile;
      const x = world.xOf(a.tile) + (world.xOf(to) - world.xOf(a.tile)) * a.moveProgress;
      const y = world.yOf(a.tile) + (world.yOf(to) - world.yOf(a.tile)) * a.moveProgress;
      // A little hop with each step while on the move.
      const hop = a.path.length > 0 ? Math.abs(Math.sin(this.time.now / 80 + a.id)) * 1.5 : 0;
      beast.setPosition((x + 0.5) * TILE, (y + 0.5) * TILE - hop);
      // Phaser draws a container wherever it is: off screen, it's hidden (an XL map's hundred-odd animals were a
      // fifth of a frame).
      beast.setVisible(this.nearView(beast.x, beast.y));
      // Face the direction of travel.
      const body = beast.getAt(0) as Phaser.GameObjects.Image;
      if (to !== a.tile) {
        body.setFlipX(world.xOf(to) < world.xOf(a.tile));
      }
      body.setTint(a.revengeOn >= 0 ? 0xff8a8a : 0xffffff);
      (beast.getAt(1) as Phaser.GameObjects.Image).setVisible(a.hunted);
      (beast.getAt(2) as Phaser.GameObjects.Image).setVisible(a.taming);
      (beast.getAt(3) as Phaser.GameObjects.Image).setVisible(a.tame).setFlipX(body.flipX);
    }
  }

  private createAnimal(a: Animal): Phaser.GameObjects.Container {
    // The biggest are drawn larger than a tile, the great beast larger than life.
    const body = this.add.image(0, 0, animalTexture(a.kind, a.id)).setScale(ANIMAL_SCALE[a.kind] ?? 1);
    // A red crosshair over animals marked for hunting, a green ring over those to be tamed (centred a little
    // above the animal; see createMarkTextures), and a collar on tame ones.
    // (The middle pixel of the mark is the one just right of and below (0, -9).)
    const middle = (MARK_SIZE - 1) / 2;
    const above = (key: string) => this.add.image(-middle, -9 - middle, key).setOrigin(0);
    const marker = above('mark-hunt');
    const taming = above('mark-taming');
    const collar = this.add.image(0, 0, collarTexture(a.kind)).setScale(body.scale);
    return this.add.container(0, 0, [body, marker, taming, collar]).setDepth(Depth.PAWNS - 1);
  }

  private syncRaiders(): void {
    const sim = controller.sim;
    const world = sim.world;
    // Raiders, and the fighters a friendly faction sent to help (drawn in its green).
    const allies = new Set(sim.allies.map((a) => a.id));
    const fighters = [...sim.enemies, ...sim.allies];
    const alive = new Set(fighters.map((e) => e.id));
    for (const [id, raider] of this.raiders) {
      if (!alive.has(id)) {
        raider.destroy();
        this.raiders.delete(id);
        this.raiderLabels.get(id)?.destroy();
        this.raiderLabels.delete(id);
      }
    }
    for (const e of fighters) {
      let raider = this.raiders.get(e.id);
      if (!raider) {
        raider = this.createRaider(e, allies.has(e.id));
        this.raiders.set(e.id, raider);
        this.raiderLabels.set(
          e.id,
          this.mapText(0, 0, e.name, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '6px',
            color: allies.has(e.id) ? '#8fe0d8' : '#ff8a8a',
            stroke: '#000000',
            strokeThickness: 2,
          })
            .setOrigin(0.5, 1)
            .setResolution(4)
            .setDepth(Depth.PAWNS + 0.5),
        );
      }
      const to = e.path.length > 0 ? e.path[0] : e.tile;
      const t = e.moveProgress;
      const x = world.xOf(e.tile) + (world.xOf(to) - world.xOf(e.tile)) * t;
      const y = world.yOf(e.tile) + (world.yOf(to) - world.yOf(e.tile)) * t;
      raider.setPosition((x + 0.5) * TILE, (y + 0.5) * TILE).setAlpha(e.fleeing ? 0.6 : 1);
      const ahead = world.xOf(to) - world.xOf(e.tile);
      const weapon = raider.getAt(4) as Phaser.GameObjects.Image;
      if (ahead !== 0 && weapon.flipX !== ahead < 0) {
        weapon.setFlipX(ahead < 0).setX(ahead < 0 ? -5 : 5);
        (raider.getAt(2) as Phaser.GameObjects.Image).setFlipX(ahead < 0);
      }
      (raider.getAt(0) as Phaser.GameObjects.Image).setTexture(stride(e.path.length > 0, this.time.now));
      this.raiderLabels.get(e.id)!.setVisible(controller.settings.showNames && this.labelsReadable && raider.visible);
    }
    // A camp or a melee packs them close: a name that would overlap another goes up a line (or two), or fades
    // out if there's still no room. Compared where the labels actually sit, rows above and below included, and
    // with the colonists' names.
    const placed = [...this.colonistNames];
    for (const [id, raider] of [...this.raiders].sort(([, a], [, b]) => a.y - b.y || a.x - b.x)) {
      const label = this.raiderLabels.get(id)!;
      const half = label.width / 2;
      const left = raider.x - half;
      const right = raider.x + half;
      const free = (y: number) =>
        !placed.some((o) => Math.abs(o.y - y) < 7 && o.right + 1 > left && o.left < right + 1);
      const offset = [-11, -18, -25, -4].find((dy) => free(raider.y + dy));
      label.setPosition(raider.x, raider.y + (offset ?? -11));
      label.setAlpha(offset === undefined ? 0 : raider.alpha * this.nameAlpha(label));
      if (offset !== undefined) {
        placed.push({ left, right, y: raider.y + offset });
      }
    }
    this.colonistNames = placed;
  }

  // Raiders lying where they fell, and prisoners in their beds (in prison orange), both lying down.
  private syncCaptives(): void {
    const sim = controller.sim;
    const world = sim.world;
    const present = new Set(sim.captives.map((p) => p.id));
    for (const [id, captive] of this.captives) {
      if (!present.has(id)) {
        captive.destroy();
        this.captives.delete(id);
      }
    }
    for (const p of sim.captives) {
      let captive = this.captives.get(p.id);
      if (!captive) {
        const body = this.add.image(0, 0, 'pawn-body');
        const head = this.add.image(0, 0, 'raider-head');
        const label = this.mapText(0, -7, p.name, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '6px',
          color: '#ffb070',
          stroke: '#000000',
          strokeThickness: 2,
        })
          .setOrigin(0.5, 1)
          .setResolution(4);
        // Lying down as a downed colonist does (legs and all, turned the same way), the label kept upright.
        const legs = this.add.image(0, 0, 'pawn-legs-0').setTint(0x9a9aa0);
        const figure = this.add.container(0, 0, [legs, body, head]).setAngle(90);
        captive = this.add.container(0, 0, [figure, label]).setDepth(Depth.PAWNS);
        this.captives.set(p.id, captive);
      }
      const figure = captive.getAt(0) as Phaser.GameObjects.Container;
      (figure.getAt(1) as Phaser.GameObjects.Image).setTint(
        p.state === 'prisoner' ? 0xd0702c : p.faction === 0 ? 0x8a5a3c : 0x5a5a64,
      );
      // Being carried: drawn upright beside whoever carries them.
      const carried = sim.colonists.some(
        (c) => c.job?.type === 'capture' && c.job.stage === 1 && c.job.patient === p.id && c.tile === p.tile,
      );
      figure.setAngle(carried ? 0 : 90);
      captive
        .setPosition((world.xOf(p.tile) + 0.5) * TILE + (carried ? 4 : 0), (world.yOf(p.tile) + 0.5) * TILE)
        .setAlpha(p.state === 'downed' ? 0.85 : 1);
      const label = captive.getAt(1) as Phaser.GameObjects.Text;
      label.setVisible(controller.settings.showNames && this.labelsReadable);
      // Clear of the names standing over them (a raider fallen in the melee lay under the others' names).
      const half = label.width / 2;
      const left = captive.x - half;
      const right = captive.x + half;
      const placed = this.colonistNames;
      const offset = [-7, -14, -21].find(
        (dy) => !placed.some((o) => Math.abs(o.y - (captive!.y + dy)) < 7 && o.right + 1 > left && o.left < right + 1),
      );
      label.setY(offset ?? -7).setAlpha(offset === undefined ? 0 : 1);
      if (offset !== undefined) {
        placed.push({ left, right, y: captive.y + offset });
      }
    }
  }

  // ---- Overlay: progress bars, hover, selection, drag preview ----

  // Chips flying from an axe, sparks from a pick or chisel, dust from building: who's at work shows at a glance,
  // with the strokes the sound plays. Only while the clock runs (work stops when it's paused), and still for anyone
  // who asks for less motion.
  private drawWorkFx(g: Phaser.GameObjects.Graphics): void {
    // (Nor in Chromebook mode: the progress bar says the same, for less drawing.)
    if (REDUCED_MOTION?.matches || controller.getState().speed === 0 || controller.chromebook) {
      return;
    }
    const sim = controller.sim;
    const world = sim.world;
    const view = this.cameras.main.worldView;
    const now = this.time.now;
    for (const c of sim.living()) {
      const job = c.job;
      const look = job && WORK_FX[job.type];
      if (!look || job.target < 0 || c.path.length > 0 || world.distance(c.tile, job.target) > 1.5) {
        continue;
      }
      const cx = (world.xOf(job.target) + 0.5) * TILE;
      const cy = (world.yOf(job.target) + 0.5) * TILE;
      if (cx < view.x - TILE || cx > view.right + TILE || cy < view.y - TILE || cy > view.bottom + TILE) {
        continue;
      }
      for (let k = 0; k < 3; k++) {
        // Each particle on its own cycle: out from the work, up and falling back, fading.
        const cycle = now / look.ms + hash2(c.id, k, 71);
        const f = cycle - Math.floor(cycle);
        const round = Math.floor(cycle);
        const angle = hash2(c.id * 31 + k, round, 73) * Math.PI * 2;
        const reach = look.reach * (0.5 + 0.5 * hash2(c.id + k, round, 79));
        const x = cx + Math.cos(angle) * reach * f;
        const y = cy + Math.sin(angle) * reach * f * 0.6 - Math.sin(f * Math.PI) * look.lift;
        g.fillStyle(look.colors[k % look.colors.length], 1 - f).fillRect(x, y, 1, 1);
      }
    }
  }

  private drawOverlay(): void {
    const g = this.overlay;
    const sim = controller.sim;
    const world = sim.world;
    g.clear();
    this.drawWorkFx(g);

    for (const c of sim.colonists) {
      const progress = sim.jobProgress(c);
      if (progress) {
        const x = world.xOf(progress.tile) * TILE + 2;
        const y = world.yOf(progress.tile) * TILE + TILE - 3;
        g.fillStyle(0x000000, 0.7).fillRect(x, y, TILE - 4, 2);
        g.fillStyle(0x8fe36b, 1).fillRect(x, y, (TILE - 4) * progress.ratio, 2);
      }
    }

    // Drafted colonists get a red ring; recent attacks draw as arrows or sparks.
    for (const c of sim.colonists) {
      if (c.drafted) {
        const { x, y } = this.pawnPosition(c);
        g.lineStyle(1, 0xff5c5c, 0.9).strokeCircle(x, y, 7);
      }
    }
    for (const shot of sim.shots) {
      const fx = (world.xOf(shot.from) + 0.5) * TILE;
      const fy = (world.yOf(shot.from) + 0.5) * TILE;
      const tx = (world.xOf(shot.to) + 0.5) * TILE;
      const ty = (world.yOf(shot.to) + 0.5) * TILE;
      if (shot.ranged) {
        // An arrow on its way, a faint streak behind it; where it struck or fell, it stands a moment.
        const age = (sim.tick - shot.tick + controller.tickFraction) / SHOT_FLIGHT;
        const at = Math.max(0, Math.min(1, age));
        const far = Math.hypot(tx - fx, ty - fy) || 1;
        const ux = (tx - fx) / far;
        const uy = (ty - fy) / far;
        const ax = fx + (tx - fx) * at;
        const ay = fy + (ty - fy) * at;
        const tail = Math.min(far * at, 7);
        g.lineStyle(1, shot.hit ? 0xffe08a : 0xc8ccd4, 0.22).lineBetween(fx, fy, ax, ay);
        g.lineStyle(1.4, 0x2a1c12, 0.9).lineBetween(ax - ux * tail, ay - uy * tail, ax, ay);
        g.fillStyle(shot.hit ? 0xffe08a : 0xdfe4ea, 1).fillTriangle(
          ax + ux * 2.5,
          ay + uy * 2.5,
          ax - ux - uy * 1.6,
          ay - uy + ux * 1.6,
          ax - ux + uy * 1.6,
          ay - uy - ux * 1.6,
        );
      } else if (shot.hit) {
        // A ring round the one struck (a dot would sit under their figure).
        g.lineStyle(1.5, 0xff5c5c, 0.9).strokeCircle(tx, ty, 6);
      }
    }

    const view = this.visibleTiles();
    // Locked doors: a padlock.
    for (let ty = view.y0; ty <= view.y1; ty++) {
      for (let tx = view.x0; tx <= view.x1; tx++) {
        if (world.locked[world.idx(tx, ty)]) {
          const x = tx * TILE + TILE / 2;
          const y = ty * TILE + TILE / 2;
          g.lineStyle(1.5, 0xffd166, 1).strokeCircle(x, y - 2, 2);
          g.fillStyle(0xffd166, 1).fillRect(x - 3, y - 1, 6, 5);
          g.fillStyle(0x3a2a10, 1).fillRect(x - 0.5, y + 1, 1, 2);
        }
      }
    }
    // Forbidden items: a small red cross in the corner.
    for (const i of world.tilesWith('items')) {
      if (!world.forbidden[i]) {
        continue;
      }
      const tx = world.xOf(i);
      const ty = world.yOf(i);
      if (tx >= view.x0 && tx <= view.x1 && ty >= view.y0 && ty <= view.y1) {
        const x = tx * TILE + TILE - 5;
        const y = ty * TILE + 1;
        g.lineStyle(1.5, 0xff4d4d, 0.95)
          .lineBetween(x, y, x + 4, y + 4)
          .lineBetween(x + 4, y, x, y + 4);
      }
    }
    // Downed raiders marked for capture.
    for (const p of sim.captives) {
      if (p.state === 'downed' && p.capture) {
        g.lineStyle(1, 0xffa040, 0.9).strokeRect(
          world.xOf(p.tile) * TILE + 1,
          world.yOf(p.tile) * TILE + 1,
          TILE - 2,
          TILE - 2,
        );
      }
    }

    // Zoomed far out (a Large map whole), figures are specks: a ring in each colonist's colour, and a red dot for
    // each raider, about the same size on screen however far out, show where everyone is.
    // (Sized in the page's pixels, by the zoom in those.)
    const zoom = this.viewZoom;
    if (zoom < MARKER_ZOOM) {
      const r = 5 / zoom;
      // (Those setting off on a trip are still on the map, walking away.)
      for (const c of sim.colonists.filter((o) => !o.health.dead && o.away !== 'gone')) {
        const { x, y } = this.pawnPosition(c);
        const color = Phaser.Display.Color.HexStringToColor(c.color).color;
        g.lineStyle(3 / zoom, 0x000000, 0.6).strokeCircle(x, y, r);
        g.lineStyle(2 / zoom, color, 1).strokeCircle(x, y, r);
      }
      for (const e of sim.enemies) {
        if (e.hp > 0) {
          g.fillStyle(0x000000, 0.6).fillCircle(
            (world.xOf(e.tile) + 0.5) * TILE,
            (world.yOf(e.tile) + 0.5) * TILE,
            4.5 / zoom,
          );
          g.fillStyle(0xff4d4d, 1).fillCircle(
            (world.xOf(e.tile) + 0.5) * TILE,
            (world.yOf(e.tile) + 0.5) * TILE,
            3.5 / zoom,
          );
        }
      }
    }

    const selected = controller.selectedColonist !== null ? sim.colonists[controller.selectedColonist] : null;
    // (Gone off the map on an expedition: no ring where they last stood.)
    if (selected && selected.away !== 'gone') {
      const { x, y } = this.pawnPosition(selected);
      g.lineStyle(1, 0xffffff, 0.9).strokeCircle(x, y, 8);
      // Drafted with a bow: how far it reaches, faintly, to place them by (nothing said how far a longbow carries,
      // nor whether a raider was in reach of it).
      const reach = selected.drafted ? weaponDef(selected.weapon).range : 0;
      if (reach > 1) {
        g.lineStyle(1, 0xffe08a, 0.38).strokeCircle(x, y, reach * TILE);
      }
      if (selected.path.length > 0) {
        g.lineStyle(1, 0xffffff, 0.35).beginPath();
        g.moveTo(x, y);
        for (const step of selected.path) {
          g.lineTo((world.xOf(step) + 0.5) * TILE, (world.yOf(step) + 0.5) * TILE);
        }
        g.strokePath();
      }
    }

    const p = this.preview;
    p.clear();
    const tool = controller.tool;
    // Allowing is the friendly half of forbidding: green, not red.
    const color = tool.kind === 'forbid' && !tool.on ? 0x8fe36b : (TOOL_COLORS[tool.kind] ?? 0xffffff);
    let label: string | null = null;
    let short = false;
    if (this.drag) {
      let placed = 0;
      for (const i of this.dragTiles(tool, this.drag.start, this.drag.end)) {
        const blocked = tool.kind === 'build' && !controller.sim.canPlaceBlueprint(i, tool.feature);
        placed += blocked ? 0 : 1;
        p.fillStyle(blocked ? 0xff5252 : color, 0.25).fillRect(world.xOf(i) * TILE, world.yOf(i) * TILE, TILE, TILE);
      }
      // What it comes to, by the cursor: how many, and what they cost against what's in store (a 5×5 of walls showed
      // only an outline, and the hint the cost of one).
      if (tool.kind === 'build') {
        const def = featureDef(tool.feature);
        // (Counted twice a second, not every frame: each count goes over every pile on the map.)
        if (this.time.now - this.dragStockAt > 500) {
          this.dragStockAt = this.time.now;
          this.dragStock = controller.sim.resourceTotals().map((t) => t.total);
        }
        const costs = (def.build?.cost ?? []).map((c) => {
          const need = c.count * placed;
          const have = this.dragStock[c.item - 1] ?? 0;
          short ||= need > have;
          return `${need} ${itemDef(c.item).name.toLowerCase()} (have ${have})`;
        });
        label = `${placed} ${def.name.toLowerCase()}${placed === 1 ? '' : 's'}${costs.length > 0 ? ` · ${costs.join(', ')}` : ''}`;
      }
      const r = this.dragRect(this.drag.start, this.drag.end);
      p.lineStyle(1, color, 0.9).strokeRect(
        r.x0 * TILE,
        r.y0 * TILE,
        (r.x1 - r.x0 + 1) * TILE,
        (r.y1 - r.y0 + 1) * TILE,
      );
    } else if (controller.hoverTile !== null) {
      const i = controller.hoverTile;
      // Red where a building won't go (it looked the same as anywhere, then a click placed nothing).
      const blocked = tool.kind === 'build' && !controller.sim.canPlaceBlueprint(i, tool.feature);
      p.lineStyle(1, blocked ? 0xff5252 : color, 0.8).strokeRect(world.xOf(i) * TILE, world.yOf(i) * TILE, TILE, TILE);
    }
    this.dragLabel ??= this.mapText(0, 0, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '6px',
      color: '#ffffff',
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      padding: { x: 2, y: 1 },
    })
      .setOrigin(0, 1)
      .setResolution(6)
      .setDepth(Depth.PREVIEW + 1);
    if (label && this.drag) {
      const end = this.drag.end;
      // (A colour set redraws the text: only when it changes.)
      if (short !== this.dragShort) {
        this.dragShort = short;
        this.dragLabel.setColor(short ? '#ff8a8a' : '#ffffff');
      }
      this.dragLabel
        .setText(label)
        .setPosition((world.xOf(end) + 1) * TILE + 2, world.yOf(end) * TILE - 2)
        .setVisible(true);
    } else {
      this.dragLabel.setVisible(false);
      this.dragStockAt = -Infinity;
    }
  }
  private dragLabel?: Phaser.GameObjects.Text;
  private dragShort = false;
  private dragStock: number[] = [];
  private dragStockAt = -Infinity;

  // The sky through the day: clear at midday, a warm golden hour and dusk, deep blue at night and a
  // rosy dawn. An eclipse brings dusk in the middle of the day.
  private updateNight(): void {
    const sim = controller.sim;
    // Over the whole view, whatever its size (a fixed rectangle fell short of a wide screen zoomed out). Worked out
    // from the camera as it is now: its worldView is only brought up to date as the frame is drawn, so after a jump
    // or a zoom it still showed last frame's view, and the night flickered off at the edges.
    const cam = this.cameras.main;
    const w = cam.width / cam.zoom;
    const h = cam.height / cam.zoom;
    const margin = TILE * 8;
    this.night
      .setPosition(cam.scrollX + cam.width / 2 - w / 2 - margin, cam.scrollY + cam.height / 2 - h / 2 - margin)
      .setSize(w + margin * 2, h + margin * 2);
    if (!controller.settings.dayNightLighting) {
      this.night.setFillStyle(0x0a1230, 0);
      this.drawGlow(0);
      return;
    }
    const { color, alpha, dark } = skyAt(sim.hour);
    if (eclipseOn(sim)) {
      this.night.setFillStyle(0x0a1230, Math.max(alpha, 0.47));
      this.drawGlow(Math.max(dark, 0.85));
      return;
    }
    this.night.setFillStyle(color, alpha);
    this.drawGlow(dark);
  }

  // Temperature overlay: blue for freezing through green for comfortable to red for hot.
  private drawHeatmap(): void {
    const g = this.heatmap;
    if (controller.overlay !== 'temperature') {
      g.setVisible(false);
      return;
    }
    g.setVisible(true);
    const now = this.time.now;
    const view = this.visibleTiles();
    const viewKey = `${view.x0},${view.y0},${view.x1},${view.y1}`;
    // Redraw twice a second, or straight away when the view moves.
    if (now - this.heatmapAt < 500 && viewKey === this.heatmapView) {
      return;
    }
    this.heatmapAt = now;
    this.heatmapView = viewKey;
    g.clear();
    const sim = controller.sim;
    const world = sim.world;
    // Strong enough to read over grass and snow; each row's runs of one colour drawn as one rectangle (a
    // zoomed-out view is thousands of tiles).
    const colorAt = (i: number) => {
      if (world.blocksRoom(i)) {
        return -1;
      }
      const t = sim.temperatureAt(i);
      return t <= 0 ? 0x4f7cff : t < 10 ? 0x7fc8ff : t <= 26 ? 0x8fe36b : t <= 32 ? 0xffb347 : 0xff5c5c;
    };
    for (let y = view.y0; y <= view.y1; y++) {
      let x = view.x0;
      while (x <= view.x1) {
        const color = colorAt(world.idx(x, y));
        let end = x + 1;
        while (end <= view.x1 && colorAt(world.idx(end, y)) === color) {
          end++;
        }
        if (color >= 0) {
          g.fillStyle(color, 0.42).fillRect(x * TILE, y * TILE, (end - x) * TILE, TILE);
        }
        x = end;
      }
    }
  }

  // Pools of light after dark: fires and heaters flicker warm, stoves glow dimly, lamps (while the
  // grid is powered) shine steady.
  private drawGlow(dark: number): void {
    const world = controller.sim.world;
    if (world.featureVersion !== this.glowVersion) {
      this.glowVersion = world.featureVersion;
      this.glowSources = [];
      this.lightReach.clear();
      for (let i = 0; i < world.size; i++) {
        const f = world.feature[i];
        if (f === NONE) {
          continue;
        }
        const def = featureDef(f);
        const light =
          def.light ??
          (def.heater > 0
            ? def.power?.draw
              ? HEATER_LIGHT
              : FIRE_LIGHT
            : def.workbench === 'cooking'
              ? STOVE_LIGHT
              : undefined);
        if (light) {
          this.glowSources.push({
            tile: i,
            radius: light.radius,
            color: Phaser.Display.Color.HexStringToColor(light.color).color,
            flicker: light.flicker,
            strength: light === STOVE_LIGHT ? 0.4 : 1,
            powered: !!def.power?.draw,
            burns: !!def.burns,
          });
        }
      }
    }
    const buffer = this.lightBuffer;
    if (!buffer || !this.lightPixels || !this.lightTexture) {
      return;
    }
    if (dark > 0) {
      const time = this.time.now;
      const view = this.visibleTiles();
      const gridOn = controller.sim.power.powered;
      const near = (i: number, reach: number) =>
        world.xOf(i) >= view.x0 - reach &&
        world.xOf(i) <= view.x1 + reach &&
        world.yOf(i) >= view.y0 - reach &&
        world.yOf(i) <= view.y1 + reach;
      for (const source of this.glowSources) {
        const i = source.tile;
        if ((source.powered && !gridOn) || (source.burns && world.fuel[i] <= 0) || !near(i, Math.ceil(source.radius))) {
          continue;
        }
        const flicker = source.flicker ? 0.85 + 0.15 * Math.sin(time / 110 + i) : 1;
        const amount = 0.4 * dark * source.strength * flicker;
        for (const lit of this.reachOf(i, source.radius)) {
          buffer.add(lit.tile, source.color, amount * lit.share);
        }
      }
      // A fire burning (a tree, a wall) lights the night round it too (the nearest few dozen in view).
      let burning = 0;
      for (const i of controller.sim.burning) {
        if (burning >= 60 || !near(i, 3)) {
          continue;
        }
        burning++;
        const amount = 0.3 * dark * (0.8 + 0.2 * Math.sin(time / 90 + i));
        for (const lit of this.reachOf(i, 3)) {
          buffer.add(lit.tile, 0xff8c2a, amount * lit.share);
        }
      }
    }
    if (buffer.flush(this.lightPixels.data)) {
      this.lightTexture.context.putImageData(this.lightPixels, 0, 0);
      // A canvas upload takes the game's pixel-art filtering; the light wants smooth.
      this.lightTexture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // The tiles a light reaches, kept until features change (a wall built or knocked down).
  private reachOf(tile: number, radius: number): LitTile[] {
    const key = `${tile}:${radius}`;
    let reach = this.lightReach.get(key);
    if (!reach) {
      reach = litTiles(controller.sim.world, tile, radius);
      this.lightReach.set(key, reach);
    }
    return reach;
  }

  // The light texture for a new map: one black pixel a tile, smoothly stretched over it.
  private buildLight(world: World): void {
    this.light?.destroy();
    if (this.textures.exists('light-map')) {
      this.textures.remove('light-map');
    }
    const texture = this.textures.createCanvas('light-map', world.width, world.height)!;
    const pixels = texture.context.createImageData(world.width, world.height);
    for (let p = 3; p < pixels.data.length; p += 4) {
      pixels.data[p] = 255;
    }
    texture.context.putImageData(pixels, 0, 0);
    texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.lightTexture = texture;
    this.lightPixels = pixels;
    this.lightBuffer = new LightBuffer(world.size);
    this.lightReach.clear();
    this.light = this.add
      .image(0, 0, 'light-map')
      .setOrigin(0)
      .setScale(TILE)
      .setDepth(Depth.NIGHT + 1)
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  // ---- Input ----

  // The tile in the middle of the view: the keyboard's cursor.
  private centreTile(): number {
    const world = controller.sim.world;
    const view = this.cameras.main.worldView;
    const x = Phaser.Math.Clamp(Math.floor(view.centerX / TILE), 0, world.width - 1);
    const y = Phaser.Math.Clamp(Math.floor(view.centerY / TILE), 0, world.height - 1);
    return world.idx(x, y);
  }

  // While the keyboard is in use: the cursor follows the middle of the view, and so does an area being marked.
  private followKeyCursor(): void {
    if (this.keyDrag && (controller.tool.kind === 'select' || !this.drag)) {
      // (The tool was put down, Esc say: the area goes with it.)
      this.keyDrag = false;
      this.drag = null;
    }
    if (!this.keyMode || controller.modalOpen) {
      return;
    }
    const tile = this.centreTile();
    if (this.keyDrag && this.drag) {
      this.drag.end = tile;
    }
    if (tile !== this.keyHover) {
      this.keyHover = tile;
      controller.setHover(tile, null);
    }
  }

  // Enter, from the keyboard: inspect the tile in the middle of the view, or start (then mark) an area there.
  private keyEnter(): void {
    this.keyMode = true;
    const tile = this.centreTile();
    if (controller.tool.kind === 'select') {
      const someone = controller.sim.living().find((c) => c.tile === tile);
      if (someone) {
        controller.selectColonist(someone.id);
      } else {
        controller.selectTile(tile);
      }
      return;
    }
    if (this.keyDrag && this.drag) {
      this.applyDrag(this.drag.start, tile);
      this.drag = null;
      this.keyDrag = false;
    } else {
      this.drag = { start: tile, end: tile };
      this.keyDrag = true;
    }
  }

  private tileAt(pointer: Phaser.Input.Pointer): number | null {
    const world = controller.sim.world;
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const x = Math.floor(point.x / TILE);
    const y = Math.floor(point.y / TILE);
    return world.inBounds(x, y) ? world.idx(x, y) : null;
  }

  // The tile under the pointer, or the nearest one on the map's edge when it's off the map: a drag carried past
  // the edge reaches the edge rather than stopping where the pointer left.
  private tileAtClamped(pointer: Phaser.Input.Pointer): number {
    const world = controller.sim.world;
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const x = Phaser.Math.Clamp(Math.floor(point.x / TILE), 0, world.width - 1);
    const y = Phaser.Math.Clamp(Math.floor(point.y / TILE), 0, world.height - 1);
    return world.idx(x, y);
  }

  private dragRect(a: number, b: number) {
    const world = controller.sim.world;
    return {
      x0: Math.min(world.xOf(a), world.xOf(b)),
      y0: Math.min(world.yOf(a), world.yOf(b)),
      x1: Math.max(world.xOf(a), world.xOf(b)),
      y1: Math.max(world.yOf(a), world.yOf(b)),
    };
  }

  // Walls are placed as a rectangle outline; everything else fills the rectangle.
  private dragTiles(tool: Tool, a: number, b: number): number[] {
    const world = controller.sim.world;
    const r = this.dragRect(a, b);
    const def = tool.kind === 'build' ? featureDef(tool.feature) : undefined;
    const outline = !!def && ((def.blocksRoom && !def.door) || def.key === 'fence');
    const tiles: number[] = [];
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        if (!outline || x === r.x0 || x === r.x1 || y === r.y0 || y === r.y1) {
          tiles.push(world.idx(x, y));
        }
      }
    }
    return tiles;
  }

  // Orders in a rectangle (marked work, blueprints, and the animals and captives marked in it), to tell whether a
  // Cancel did anything.
  private ordersIn(rect: { x0: number; y0: number; x1: number; y1: number }): string {
    const sim = controller.sim;
    const world = sim.world;
    const inRect = (i: number) => {
      const x = world.xOf(i);
      const y = world.yOf(i);
      return (
        x >= Math.min(rect.x0, rect.x1) &&
        x <= Math.max(rect.x0, rect.x1) &&
        y >= Math.min(rect.y0, rect.y1) &&
        y <= Math.max(rect.y0, rect.y1)
      );
    };
    let marks = 0;
    for (let y = Math.min(rect.y0, rect.y1); y <= Math.max(rect.y0, rect.y1); y++) {
      for (let x = Math.min(rect.x0, rect.x1); x <= Math.max(rect.x0, rect.x1); x++) {
        const i = world.idx(x, y);
        marks += (world.designation[i] !== 0 ? 1 : 0) + (world.blueprint[i] !== NONE ? 1 : 0);
      }
    }
    const animals = sim.animals.filter((a) => inRect(a.tile) && (a.hunted || a.taming)).length;
    const captives = sim.captives.filter((p) => inRect(p.tile) && p.capture).length;
    return `${marks}|${animals}|${captives}`;
  }

  private applyDrag(start: number, end: number): void {
    const tool = controller.tool;
    const rect = this.dragRect(start, end);
    switch (tool.kind) {
      case 'designate': {
        // Marked tiles in the rectangle before and after: a drag that marked nothing says so (a Forage drag over
        // no bushes, when the food alert says to forage, did nothing without a word).
        const world = controller.sim.world;
        const marked = () => {
          let n = 0;
          for (let y = Math.min(rect.y0, rect.y1); y <= Math.max(rect.y0, rect.y1); y++) {
            for (let x = Math.min(rect.x0, rect.x1); x <= Math.max(rect.x0, rect.x1); x++) {
              const i = world.idx(x, y);
              // (Plans count: a Deconstruct drag calls off a building not yet built.)
              n +=
                world.designation[i] !== 0 || (tool.designation === 'deconstruct' && world.blueprint[i] !== 0) ? 1 : 0;
            }
          }
          return n;
        };
        const before = marked();
        controller.command({ type: 'designate', rect, kind: tool.designation });
        if (before === 0 && marked() === 0) {
          const what = {
            mine: 'rock to mine',
            chop: 'trees to chop',
            forage: 'bushes to forage',
            deconstruct: 'buildings to take down',
            harvest: 'crops to harvest',
          }[tool.designation];
          controller.hint(`No ${what ?? 'work'} there. Drag over the ones you want.`);
        }
        break;
      }
      case 'cancel': {
        // (Over nothing to cancel it said nothing, as the other orders now do.)
        const before = this.ordersIn(rect);
        controller.command({ type: 'cancel', rect });
        controller.command({ type: 'hunt', rect, add: false });
        controller.command({ type: 'tame', rect, add: false });
        controller.command({ type: 'capture', rect, add: false });
        if (before === this.ordersIn(rect)) {
          controller.hint('Nothing to cancel there: drag over marked work or blueprints.');
        }
        break;
      }
      case 'hunt':
        controller.command({ type: 'hunt', rect, add: true });
        controller.sayIfNoAnimals(rect, 'hunt');
        break;
      case 'tame':
        controller.command({ type: 'tame', rect, add: true });
        controller.sayIfNoAnimals(rect, 'tame');
        break;
      case 'capture':
        controller.command({ type: 'capture', rect, add: true });
        break;
      case 'forbid': {
        controller.command({ type: 'forbid', rect, on: tool.on });
        const world = controller.sim.world;
        let items = 0;
        for (let y = Math.min(rect.y0, rect.y1); y <= Math.max(rect.y0, rect.y1); y++) {
          for (let x = Math.min(rect.x0, rect.x1); x <= Math.max(rect.x0, rect.x1); x++) {
            items += world.itemType[world.idx(x, y)] !== NONE ? 1 : 0;
          }
        }
        if (items === 0) {
          controller.hint(`No items there to ${tool.on ? 'forbid' : 'allow'}: drag over the stacks you want.`);
        }
        break;
      }
      case 'zone':
        controller.command({ type: 'zone', rect, zone: tool.zone });
        break;
      case 'build': {
        const tiles = this.dragTiles(tool, start, end);
        const world = controller.sim.world;
        // Tiles of a wall outline that can't take a wall (water, mostly) leave a gap: say so, or the room never closes
        // and nothing says why.
        const skipped = featureDef(tool.feature).blocksRoom
          ? tiles.filter(
              (i) =>
                !controller.sim.canPlaceBlueprint(i, tool.feature) &&
                world.blueprint[i] !== tool.feature &&
                // (A wall already standing there is no gap.)
                !(world.feature[i] !== NONE && featureDef(world.feature[i]).blocksRoom),
            ).length
          : 0;
        const placeable = tiles.filter((i) => controller.sim.canPlaceBlueprint(i, tool.feature)).length;
        controller.command({ type: 'build', feature: tool.feature, tiles });
        if (placeable === 0 && tiles.length > 0 && !tiles.some((i) => world.blueprint[i] === tool.feature)) {
          // (Nothing went down, and nothing said so: a bed clicked over shallow water.)
          controller.hint(
            `Can't build ${featureDef(tool.feature).name.toLowerCase()} there: it needs clear, solid ground (red where it won't go).`,
          );
        } else if (skipped > 0) {
          controller.hint(
            `${skipped} tile${skipped > 1 ? 's' : ''} of that outline can't take a wall (water, or something in the way): the room won't close until the gap is walled some other way.`,
          );
        }
        break;
      }
    }
  }

  // The tile of a raider drawn under the pointer (as they're drawn, mid-step and all), so a tap or right-click on one
  // focuses fire on them: one drawn most of the way into the next tile used to count as the ground beside.
  private pickRaiderTile(pointer: Phaser.Input.Pointer): number | null {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    let best: number | null = null;
    let bestDist = TILE * 0.75;
    for (const [id, raider] of this.raiders) {
      const d = Math.hypot(raider.x - point.x, raider.y - point.y);
      const e = controller.sim.enemies.find((o) => o.id === id && o.hp > 0);
      if (e && d < bestDist) {
        bestDist = d;
        best = e.tile;
      }
    }
    return best;
  }

  private pickColonist(pointer: Phaser.Input.Pointer): number | null {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    let best: number | null = null;
    let bestDist = TILE * 0.75;
    for (const c of controller.sim.colonists) {
      if (c.away === 'gone' || buried(c)) {
        continue;
      }
      const { x, y } = this.pawnPosition(c);
      const d = Math.hypot(x - point.x, y - point.y);
      if (d < bestDist) {
        bestDist = d;
        best = c.id;
      }
    }
    return best;
  }

  private setupPointer(): void {
    this.input.mouse?.disableContextMenu();
    // Room for a second finger, for pinch zoom.
    this.input.addPointer(1);
    const cam = this.cameras.main;
    const fingerGap = () => {
      const a = this.input.pointer1;
      const b = this.input.pointer2;
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch && this.input.pointer1.isDown && this.input.pointer2.isDown) {
        // A second finger turns whatever the first was doing into a pinch.
        this.drag = null;
        this.pan = null;
        this.pinch = {
          distance: Math.max(1, fingerGap()),
          zoom: cam.zoom,
          x: (this.input.pointer1.x + this.input.pointer2.x) / 2,
          y: (this.input.pointer1.y + this.input.pointer2.y) / 2,
        };
        return;
      }
      // On a touch screen one finger drags the map in Select mode; a tap still selects.
      if (pointer.button !== 0 || (pointer.wasTouch && controller.tool.kind === 'select')) {
        this.pan = {
          x: pointer.x,
          y: pointer.y,
          scrollX: cam.scrollX,
          scrollY: cam.scrollY,
          moved: false,
          button: pointer.button,
        };
        return;
      }
      if (controller.tool.kind === 'select') {
        // Clicking a colonist selects them; clicking anything else inspects that tile.
        const colonist = this.pickColonist(pointer);
        if (colonist !== null) {
          controller.selectColonist(colonist);
        } else {
          controller.selectTile(this.tileAt(pointer));
        }
        return;
      }
      const tile = this.tileAt(pointer);
      if (tile !== null) {
        this.drag = { start: tile, end: tile };
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.keyMode = false;
      this.keyHover = null;
      if (this.pinch) {
        if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
          const mid = {
            x: (this.input.pointer1.x + this.input.pointer2.x) / 2,
            y: (this.input.pointer1.y + this.input.pointer2.y) / 2,
          };
          this.zoomAround(this.pinch.zoom * (fingerGap() / this.pinch.distance), mid);
          // Two fingers moving together pan the map too: with a tool in hand one finger draws, so this is how to
          // get about without putting the tool down.
          cam.setScroll(
            cam.scrollX - (mid.x - this.pinch.x) / cam.zoom,
            cam.scrollY - (mid.y - this.pinch.y) / cam.zoom,
          );
          this.pinch.x = mid.x;
          this.pinch.y = mid.y;
          this.fitBounds();
        }
        return;
      }
      if (this.pan) {
        const dx = pointer.x - this.pan.x;
        const dy = pointer.y - this.pan.y;
        if (Math.abs(dx) + Math.abs(dy) > 4 * this.px) {
          this.pan.moved = true;
        }
        cam.setScroll(this.pan.scrollX - dx / cam.zoom, this.pan.scrollY - dy / cam.zoom);
      }
      const tile = this.tileAt(pointer);
      controller.setHover(tile, this.pickColonist(pointer));
      if (this.drag) {
        this.drag.end = this.tileAtClamped(pointer);
      }
    });

    const release = (pointer: Phaser.Input.Pointer) => {
      // A finger lifted leaves nothing hovered (there's no pointer left over the map, and the hover card
      // would cover a third of a phone's screen).
      if (pointer.wasTouch) {
        controller.setHover(null, null);
      }
      if (this.pinch) {
        // Lifting either finger ends the pinch; nothing else happens until both are up.
        if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) {
          this.pinch = null;
        }
        return;
      }
      if (this.pan && this.pan.button === 0 && pointer.button === 0) {
        // A one-finger touch pan; a tap that didn't move selects, as a click would. With a drafted colonist
        // selected, a tap on the ground (or on a raider) sends them there instead, as a right-click does.
        if (!this.pan.moved) {
          const colonist = this.pickColonist(pointer);
          const tile = this.tileAt(pointer);
          const raider = this.pickRaiderTile(pointer);
          if (colonist !== null) {
            controller.selectColonist(colonist);
          } else if (
            tile === null ||
            controller.tool.kind !== 'select' ||
            !controller.orderMove(raider ?? tile, false)
          ) {
            controller.selectTile(tile);
          }
        }
        this.pan = null;
        return;
      }
      if (this.pan && pointer.button === this.pan.button) {
        // A right click without dragging drops the current tool.
        if (!this.pan.moved && this.pan.button === 2) {
          // Right-click sends a selected drafted colonist there; otherwise it drops the tool.
          const tile = this.pickRaiderTile(pointer) ?? this.tileAt(pointer);
          if (controller.tool.kind !== 'select' || tile === null || !controller.orderMove(tile)) {
            this.drag = null;
            controller.setTool({ kind: 'select' });
          }
        }
        this.pan = null;
        return;
      }
      if (this.drag && pointer.button === 0) {
        this.applyDrag(this.drag.start, this.drag.end);
        this.drag = null;
      }
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);

    this.input.on('gameout', () => controller.setHover(null));

    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _objects: unknown, dx: number, dy: number) => {
      const event = pointer.event as WheelEvent | undefined;
      const mode = event?.deltaMode ?? 0;
      // A pinch on a touchpad comes as a wheel event with Ctrl held (the page keeps from zooming itself: Phaser
      // stops it over the map), and Ctrl with a mouse wheel zooms however scrolling is set.
      const pinch = !!event?.ctrlKey;
      if (!pinch && controller.scrollMoves) {
        // Two fingers on a touchpad move the map, as they scroll a page (Settings: Scrolling).
        cam.setScroll(
          cam.scrollX + (wheelPixels(dx, mode) * this.px) / cam.zoom,
          cam.scrollY + (wheelPixels(dy, mode) * this.px) / cam.zoom,
        );
        this.fitBounds();
        return;
      }
      // (A sideways scroll on a trackpad is no zoom at all.)
      if (dy !== 0) {
        this.zoomAround(cam.zoom * wheelZoom(dy, mode, pinch), pointer);
      }
    });
  }

  // Zooms the camera, keeping the world point under `at` (a screen position) where it is.
  private zoomAround(target: number, at: { x: number; y: number }): void {
    const cam = this.cameras.main;
    const oldZoom = cam.zoom;
    const zoom = Phaser.Math.Clamp(target, this.minZoom(), MAX_ZOOM * this.px);
    const worldX = cam.scrollX + cam.width / 2 + (at.x - cam.width / 2) / oldZoom;
    const worldY = cam.scrollY + cam.height / 2 + (at.y - cam.height / 2) / oldZoom;
    cam.setZoom(zoom);
    cam.setScroll(
      worldX - cam.width / 2 - (at.x - cam.width / 2) / zoom,
      worldY - cam.height / 2 - (at.y - cam.height / 2) / zoom,
    );
    this.fitBounds();
  }

  // The camera's bounds: the map with a margin, widened to the view when zoomed out past it, so a
  // map smaller than the screen sits in the middle rather than against the top-left corner.
  private fitBounds(): void {
    const cam = this.cameras.main;
    const world = controller.sim.world;
    // The bounds for a margin round the map (the view never smaller than them, and centred on it when bigger).
    const around = (marginX: number, marginY: number) => {
      const w = Math.max(world.width * TILE + marginX * 2, cam.width / cam.zoom);
      const h = Math.max(world.height * TILE + marginY * 2, cam.height / cam.zoom);
      return { x: (world.width * TILE) / 2 - w / 2, y: (world.height * TILE) / 2 - h / 2, w, h };
    };
    // Eight tiles past the edge. From the keyboard, half the view, so the cursor in its middle reaches the edge
    // tiles (with eight, a third of a small map's columns were out of its reach).
    const narrow = around(TILE * 8, TILE * 8);
    let r = narrow;
    if (this.keyMode) {
      r = around(Math.max(TILE * 8, cam.width / cam.zoom / 2), Math.max(TILE * 8, cam.height / cam.zoom / 2));
      this.wide = r;
    } else if (this.wide) {
      // Back to the mouse: the wide bounds close in behind the view as it comes back, never letting it go further
      // out, until they're the usual ones. (Narrowed at once, the first nudge of the mouse snapped the view in from
      // the edge; left wide until the view fitted the usual ones, zoomed right out it never did, and they stayed.)
      const v = cam.worldView;
      const wide = this.wide;
      const left = Math.max(wide.x, Math.min(narrow.x, v.x));
      const top = Math.max(wide.y, Math.min(narrow.y, v.y));
      const right = Math.min(wide.x + wide.w, Math.max(narrow.x + narrow.w, v.right));
      const bottom = Math.min(wide.y + wide.h, Math.max(narrow.y + narrow.h, v.bottom));
      r = { x: left, y: top, w: right - left, h: bottom - top };
      const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
      if (near(r.x, narrow.x) && near(r.y, narrow.y) && near(r.w, narrow.w) && near(r.h, narrow.h)) {
        this.wide = null;
        r = narrow;
      } else {
        this.wide = r;
      }
    }
    const b = cam.getBounds();
    if (b.x !== r.x || b.y !== r.y || b.width !== r.w || b.height !== r.h) {
      cam.setBounds(r.x, r.y, r.w, r.h);
    }
  }

  private setupKeyboard(): void {
    // The key, as the shortcuts name it: the letter typed (so the hotkeys follow the letters on a French or German
    // keyboard), or on a keyboard that doesn't type Latin letters (Russian, Greek, Hebrew…) the key in the same
    // place on an English one: there, WASD and every tool letter did nothing.
    const keyOf = (event: KeyboardEvent): string => {
      const key = event.key;
      if (key.length !== 1) {
        return key;
      }
      // The number keys by where they are: on a French keyboard the top row types & é " without Shift, and only
      // é (not a Latin letter) reached a speed.
      const digit = /^Digit([0-9])$/.exec(event.code);
      if (digit) {
        return digit[1];
      }
      if (/^[\x20-\x7e]$/.test(key)) {
        return key.toLowerCase();
      }
      const physical = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(event.code);
      return physical ? (physical[1] ?? physical[2]).toLowerCase() : key.toLowerCase();
    };
    const isTyping = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      return !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    };
    const onDown = (event: KeyboardEvent) => {
      // Menus and screens own the keyboard while they're open.
      if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // Behind a screen that leaves the game running (Work, Production...), Space and the speed keys still work,
      // unless a control in it has focus (they pressed nothing, and the dialog covered the pause button).
      if (controller.modalOpen) {
        const control = (event.target as HTMLElement | null)?.closest?.('button,input,select,textarea,[role=button]');
        const speedKey = event.key === ' ' || /^Digit[123]$/.test(event.code);
        // (Not behind the fallen colony's screen, or the ship's farewell: there's no clock left to run.)
        const over = controller.getState().fallen || controller.getState().ship === 'departed';
        if (!speedKey || control || controller.speedHeld || over || event.repeat) {
          return;
        }
        event.preventDefault();
        if (event.key === ' ') {
          controller.togglePause();
        } else {
          controller.setSpeed(Number(event.code.slice(5)));
        }
        return;
      }
      const key = keyOf(event);
      // Escape is handled by the interface (close screens, drop the tool, open the menu).
      if (key === 'Escape') {
        return;
      }
      // A button (or tab, or menu) with keyboard focus keeps the keys that work it: Space and Enter press it,
      // and arrows move about. (Space used to pause the game instead of pressing the focused button.)
      const control = (event.target as HTMLElement | null)?.closest?.(
        'button,[role=button],[role=tab],[role=radio],summary,select,a',
      );
      if (control && (key === ' ' || key === 'Enter' || key.startsWith('Arrow'))) {
        return;
      }
      // F6 takes keyboard focus to the top bar, and Shift+Tab into the interface, as the browser does: from
      // there Tab reaches every button. (Tab alone, with nothing focused, is "next colonist".)
      // + and − zoom about the middle of the view: a touchpad has no wheel, and a pinch isn't for everyone.
      if (key === '=' || key === '+' || key === '-' || key === '_') {
        event.preventDefault();
        const step = key === '=' || key === '+' ? 1.15 : 1 / 1.15;
        this.zoomAround(this.cameras.main.zoom * step, {
          x: this.cameras.main.width / 2,
          y: this.cameras.main.height / 2,
        });
        return;
      }
      if (key === 'F6') {
        event.preventDefault();
        // (Shown as keyboard focus: Firefox drew no ring for a button focused from script.)
        document.querySelector<HTMLElement>('.topbar button')?.focus({ focusVisible: true } as FocusOptions);
        return;
      }
      if (key === 'Tab' && event.shiftKey) {
        return;
      }
      this.held.add(key);
      // The arrows show the keyboard's cursor (WASD don't: they're for panning with a hand on the mouse).
      if (key.startsWith('Arrow')) {
        this.keyMode = true;
      }
      // Holding a toggle key mustn't flicker it.
      if (event.repeat && (key === ' ' || key === 'q' || key === 'Tab' || key === 'Enter')) {
        event.preventDefault();
        return;
      }
      if (key === 'Tab' && document.activeElement && document.activeElement !== document.body) {
        // Leave Tab to the browser when a button or field has focus.
        this.held.delete(key);
        return;
      }
      if (key === 'Enter') {
        event.preventDefault();
        this.keyEnter();
      } else if (key === ' ') {
        event.preventDefault();
        controller.togglePause();
      } else if (key === '1' || key === '2' || key === '3') {
        controller.setSpeed(Number(key));
      } else if (/^[4-9]$/.test(key)) {
        // Map bookmarks: Shift keeps the middle of the view on that key, the key alone goes back there.
        if (event.shiftKey) {
          controller.setBookmark(Number(key), this.centreTile());
        } else {
          controller.goToBookmark(Number(key));
        }
      } else if (key === 'i') {
        controller.focusLatest();
      } else if (key === 'Tab') {
        event.preventDefault();
        controller.cycleColonist();
      } else if (key === 'h') {
        controller.focusHome();
      } else if (key === 'q') {
        controller.draftKey();
      } else {
        const tool = TOOLS.find((t) => t.hotkey === key);
        if (tool) {
          this.drag = null;
          controller.setTool(tool.tool);
        }
      }
    };
    const onUp = (event: KeyboardEvent) => {
      // (On a Mac, a key let go while Cmd is down sends no keyup: a pan key held as Cmd went down panned on until
      // the window lost focus. Letting go of Cmd lets go of everything.)
      if (event.key === 'Meta') {
        this.held.clear();
        return;
      }
      this.held.delete(keyOf(event));
    };
    const onBlur = () => this.held.clear();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    });
  }

  // Far enough out to see the whole map at once, and never less than that.
  private minZoom(): number {
    const world = controller.sim.world;
    const cam = this.cameras.main;
    return Math.min(
      MIN_ZOOM * this.px,
      cam.width / ((world.width + 4) * TILE),
      cam.height / ((world.height + 4) * TILE),
    );
  }

  // The world point in the middle of the view, and the view's size, as of last frame.
  private lastView = { w: 0, h: 0, x: 0, y: 0 };

  // Text on the map: drawn at a higher resolution than it shows (setResolution) and smoothed when shrunk to fit.
  // (The map's pixel art is scaled crisp, nearest pixel: so was the text, which dropped thin strokes at the usual
  // zoom on an ordinary screen: "Isla" read "Is a", and a 0 read as an 8.)
  private mapText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle) {
    const label = this.add.text(x, y, text, style);
    label.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return label;
  }

  // Canvas pixels to the page's, as of last frame.
  private lastPx = 0;

  private updateCamera(delta: number): void {
    const cam = this.cameras.main;
    // The canvas went sharper or less so (the Map sharpness setting, the browser zoomed, another screen): the
    // map stays the size it was on screen.
    if (this.lastPx > 0 && this.px !== this.lastPx) {
      cam.setZoom((cam.zoom * this.px) / this.lastPx);
    }
    this.lastPx = this.px;
    // The view panned by keys or the minimap, a colonist walking up to a still mouse: the hover card is about
    // what's under it now. (setHover does nothing if that's the same.)
    const pointer = this.input.activePointer;
    if (this.game.input.isOver && !pointer.wasTouch && !this.pan && !this.pinch) {
      controller.setHover(this.tileAt(pointer), this.pickColonist(pointer));
    }
    // A resize (a phone turned on its side) keeps the same spot in the middle: the scroll is kept from the top-left
    // corner otherwise, and the colony went off the edge of the screen.
    if (this.lastView.w > 0 && (cam.width !== this.lastView.w || cam.height !== this.lastView.h)) {
      cam.centerOn(this.lastView.x, this.lastView.y);
    }
    if (controller.focusRequest !== null) {
      const world = controller.sim.world;
      const i = controller.focusRequest;
      controller.focusRequest = null;
      // On a phone a colonist's card covers the top of the map: put them in the lower part of the view, clear of it.
      const below = window.innerWidth <= 720 && controller.selectedColonist !== null ? cam.height * 0.22 : 0;
      cam.centerOn((world.xOf(i) + 0.5) * TILE, (world.yOf(i) + 0.5) * TILE - below / cam.zoom);
    }
    // A new map, a load or a bigger window can raise the farthest zoom out: keep to it (otherwise the map sits
    // small in an empty screen until the next scroll of the wheel).
    if (cam.zoom < this.minZoom()) {
      cam.setZoom(this.minZoom());
    }
    this.fitBounds();
    // What's actually on screen, in tiles (for the minimap's box and the sound), not the drawing margin.
    const world = controller.sim.world;
    const view = cam.worldView;
    this.lastView = { w: cam.width, h: cam.height, x: cam.scrollX + cam.width / 2, y: cam.scrollY + cam.height / 2 };
    controller.cameraView = {
      x0: Math.max(0, view.x / TILE),
      y0: Math.max(0, view.y / TILE),
      x1: Math.min(world.width, view.right / TILE),
      y1: Math.min(world.height, view.bottom / TILE),
    };
    const h = this.held;
    const dx = (h.has('d') || h.has('ArrowRight') ? 1 : 0) - (h.has('a') || h.has('ArrowLeft') ? 1 : 0);
    const dy = (h.has('s') || h.has('ArrowDown') ? 1 : 0) - (h.has('w') || h.has('ArrowUp') ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      const step = (PAN_SPEED * this.px * controller.settings.panSpeed * delta) / 1000 / cam.zoom;
      cam.setScroll(cam.scrollX + dx * step, cam.scrollY + dy * step);
    }
  }
}
