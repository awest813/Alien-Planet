import { inAbout } from '../sim/arrivals';
import { TRANSMIT_HOURS, beaconTile } from '../sim/beacon';
import { Creature, Musician, SoundScene, Struck, Talker, WorkSound, Worker, sound } from './audio';
import { isInstrument } from './music';
import { COMFORT_MIN, impressivenessLabel } from '../sim/climate';
import { World } from '../sim/world';
import { favouritePastime } from '../sim/pastimes';
import {
  BenchType,
  FACTIONS,
  Ingredient,
  MENDABLE,
  NONE,
  RECIPES,
  RESEARCH,
  TRAITS,
  featureDef,
  ANIMALS,
  featureId,
  itemDef,
  quantity,
  matchesIngredient,
  itemId,
  researchDef,
  terrainDef,
  weaponDef,
  FEATURES,
  JOY_KIND_LABELS,
  type JoyKind,
  type ResearchDef,
} from '../sim/defs';
import { availableProjects, isAvailable, researchCost } from '../sim/research';
import type { Biome, MapKind } from '../sim/biomes';
import { DAYS_PER_SEASON, daysUntilWinter, seasonDay, seasonOf, yearOf } from '../sim/seasons';
import { ChronicleKind } from '../sim/chronicle';
import { animalCalled, animalName } from '../sim/animals';
import { isPet } from '../sim/pets';
import { armorOf, besieging } from '../sim/combat';
import {
  POISONING_HOURS,
  bleedingOf,
  diseaseOutlook,
  healHours,
  healthFactor,
  needsBedRest,
  needsTending,
  painOf,
} from '../sim/health';
import { comfortRange, qualityLabel } from '../sim/apparel';
import { MAX_SKILL, SKILL_LABELS, xpToNext } from '../sim/skills';
import { relationLabel } from '../sim/social';
import { hashSeed } from '../sim/rng';
import { SAVE_VERSION, SaveData, deserialize, loadableVersion, serialize } from '../sim/serialize';
import {
  BOOKS_BONUS,
  TOOLS_BONUS,
  BOOKS_REACH,
  EARLY_HARVEST,
  MAP_SIZE,
  NIGHT_END,
  NIGHT_START,
  OBJECTIVES,
  Simulation,
  StoryAbout,
  StoryEntry,
  TICKS_PER_HOUR,
} from '../sim/simulation';
import { sunStrength, windStrength, windWords } from '../sim/power';
import { SLEET_BELOW } from '../sim/weather';
import { DOWNED_TICKS, persuasion, ransomBlocked, ransomPrice, roomToJoin } from '../sim/prisoners';
import { DRAFT_AGE, ELDER, TEEN, backstoryOf, canWork, stageOf } from '../sim/lifespans';
import { LEGEND } from '../sim/minds';
import { PART_LABELS, SCAR_LABELS, isInfected, scarsOf, worthMedicine } from '../sim/body';
import { AILMENTS, ailmentsOf } from '../sim/ageing';
import { MAX_PEN, penMap } from '../sim/pens';
import { GOOD_LEADER_MOOD, Hours, Hunting, POOR_LEADER_MOOD, Rations, leaderBar, tally } from '../sim/village';
import {
  applyTrade,
  colonyStock,
  saleLots,
  goodwillOf,
  prices,
  standingLabel,
  tradableItems,
  tradeOpen,
  artForSale,
} from '../sim/trade';
import { MAX_DEPTH, METRES_PER_LEVEL, breachFrom, oreChances } from '../sim/depths';
import {
  GIFT_SIZES,
  HIRE_DAYS,
  HIRE_GOODWILL,
  AID_COST,
  AID_GOODWILL,
  SETTLER_GOODWILL,
  aidDays,
  TRUCE_GOODWILL,
  atPeace,
  describeRequest,
  giftGoodwill,
  hireCost,
  settlerCost,
  settlerDays,
  truceDays,
  tributeCost,
} from '../sim/diplomacy';
import { ALLIANCE_DAYS, alliance } from '../sim/alliances';
import {
  MAX_PARTY,
  RUINS,
  TRIP_DAYS,
  awayWith,
  cannotGo,
  destinationName,
  expeditions,
  supplyCost,
} from '../sim/expeditions';
import { buyBackCost, dealBlocked, takenBy, takenList } from '../sim/taken';
import { weatherDef } from '../sim/weather';
import {
  Colonist,
  Command,
  DesignationKind,
  JobType,
  LogEntry,
  Needs,
  Priorities,
  SKILL_KEYS,
  ScheduleSlot,
  Skills,
  Stance,
} from '../sim/types';
import {
  Designation,
  GROW_ZONE,
  STOCKPILE_ZONE,
  STORAGE_GROUPS,
  StockpilePriority,
  TileKind,
  isStockpileZone,
  refusedGroups,
  stockpilePriority,
} from '../sim/world';
import { Difficulty, coldSnapOn, eclipseOn, heatWaveOn } from '../sim/storyteller';
import { SaveMeta, copySave, deleteSave, listSaves, readSave, saveProblem, writeSave } from './save-store';
import { Settings, loadSettings, storeSettings } from './settings';
import { chromebookMode, isChromeOS, scrollMoves } from './device';
import { share } from './share';
import { autoSharpness } from '../render/sharpness';

export type Tool =
  | { kind: 'select' }
  | { kind: 'designate'; designation: DesignationKind }
  | { kind: 'cancel' }
  | { kind: 'zone'; zone: number }
  | { kind: 'build'; feature: number }
  | { kind: 'hunt' }
  | { kind: 'tame' }
  | { kind: 'capture' }
  | { kind: 'forbid'; on: boolean };

export interface ToolDef {
  id: string;
  label: string;
  hotkey: string;
  tool: Tool;
  group: ToolGroup;
  hint: string;
  // A building's description without its cost, which the build bar shows against what's in store.
  about?: string;
}

export type ToolGroup =
  | 'orders'
  | 'zones'
  | 'structure'
  | 'floors'
  | 'furniture'
  | 'recreation'
  | 'music'
  | 'art'
  | 'decor'
  | 'production'
  | 'farm'
  | 'power'
  | 'climate'
  | 'security';

// Architect menu categories, in display order.
export const TOOL_GROUPS: { key: ToolGroup; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'zones', label: 'Zones' },
  { key: 'structure', label: 'Structure' },
  { key: 'floors', label: 'Floors' },
  { key: 'furniture', label: 'Furniture' },
  { key: 'recreation', label: 'Recreation' },
  { key: 'music', label: 'Music' },
  { key: 'art', label: 'Art' },
  { key: 'decor', label: 'Decor' },
  { key: 'production', label: 'Production' },
  { key: 'farm', label: 'Farm & food' },
  { key: 'power', label: 'Power' },
  { key: 'climate', label: 'Climate' },
  { key: 'security', label: 'Security' },
];

// Build tools list their materials straight from the building data, so hints can't drift.
const build = (key: string, label: string, hotkey: string, group: ToolDef['group'], hint: string): ToolDef => {
  const cost = (featureDef(featureId(key)).build?.cost ?? [])
    .map((c) => `${c.count} ${itemDef(c.item).name.toLowerCase()}`)
    .join(', ');
  return {
    id: key,
    label,
    hotkey,
    tool: { kind: 'build', feature: featureId(key) },
    group,
    hint: cost ? `${hint} · costs ${cost}` : hint,
    about: hint,
  };
};

// Family first (a wife listed as a "lover", a daughter with no label at all), and how they get on beside it when
// it's a friendship or a quarrel.
// Time left on a deadline: hours under two days, then whole days, rounded down (rounded up, 25 hours read "2
// days", and a player could plan on a day they didn't have).
export function timeLeft(hours: number): string {
  return hours < 48 ? `${hours}h` : `${Math.floor(hours / 24)} days`;
}

// "Ada", "Ada and Oren", "Ada, Oren and Calla".
function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function kinLabel(c: Colonist, o: Colonist): string | null {
  const kin =
    c.spouse === o.id
      ? 'Spouse'
      : c.parents.includes(o.id)
        ? 'Parent'
        : o.parents.includes(c.id)
          ? 'Child'
          : c.parents.some((p) => o.parents.includes(p))
            ? 'Sibling'
            : null;
  const feeling = relationLabel(c, o);
  if (!kin) {
    return feeling;
  }
  return feeling === 'Friend' || feeling === 'Rival' ? `${kin}, ${feeling.toLowerCase()}` : kin;
}

// How the colony stands with a faction, in a word.
function relationOf(sim: Simulation, faction: number): string {
  const f = FACTIONS[faction];
  return f.hostile && truceDays(sim, f.id) > 0
    ? 'Truce'
    : f.hostile && atPeace(sim, f.id)
      ? 'Paid off'
      : alliance(sim)?.faction === f.id
        ? 'Allied'
        : standingLabel(goodwillOf(sim, f.id), f.hostile);
}

// Once a goal's research is done, its help moves on to the building or the making (it went on sending players to
// Research for a project they already had).
const AFTER_RESEARCH: Record<
  string,
  { research: string; how: string; tool?: string; screen?: ObjectiveView['screen'] }
> = {
  hearth: {
    research: 'hearths',
    how: 'Hearths are researched: build a stone hearth in your bedrooms.',
    tool: 'hearth',
  },
  bow: {
    research: 'archery',
    how: 'Archery is researched: crafters make recurve bows at the crafting bench. Set a target in Production.',
    screen: 'production',
  },
  sandbags: {
    research: 'fortifications',
    how: 'Fortifications are researched: build sandbags where you will fight.',
    tool: 'sandbags',
  },
  power: { research: 'electricity', how: 'Electricity is researched: build a wood generator.', tool: 'woodGenerator' },
  coldStore: {
    research: 'refrigeration',
    how: 'Refrigeration is researched: build an icebox, or a freezer in a sealed room.',
    tool: 'icebox',
  },
  play: {
    research: 'theatre',
    how: 'Theatre is researched: build a stage. A colonist with Artistic 6 or more may put on a play there in the evening (17:00–22:00) when others are off duty.',
    tool: 'stage',
  },
  parkas: {
    research: 'tailoring',
    how: 'Tailoring is researched: crafters make parkas from leather. Set a target in Production.',
    screen: 'production',
  },
};

// For each goal: how to get it done, plus the tool to pick or the screen to open.
const GOAL_HELP: Record<string, { how: string; tool?: string; screen?: ObjectiveView['screen'] }> = {
  wood: { how: 'Pick Chop and drag over trees: colonists cut them down for wood.', tool: 'chop' },
  stockpile: { how: 'Drag out a stockpile zone on open ground near your colonists.', tool: 'stockpile' },
  haul: { how: 'Haulers carry loose items into stockpiles on their own. Give them time.' },
  shelter: { how: 'Drag a rectangle of wood walls, then pick Door and click one of those walls.', tool: 'woodWall' },
  bed: { how: 'Click beds inside the shelter, one per colonist.', tool: 'bed' },
  night: { how: 'Have walls, a door and beds up before 22:00, when colonists go to sleep.' },
  grow: {
    how: 'Drag a potato field over soil or grass (sand grows them slowly).',
    tool: 'growPotatoes',
  },
  harvest: {
    how: 'Potatoes ripen in a day or two (longer on sand, or in the cold); growers harvest them on their own.',
  },
  meals: { how: 'Build a stove from granite (mine rock for it); cooks turn raw food into meals.', tool: 'stove' },
  rec: { how: 'Build a horseshoe pin so colonists have something to do for fun.', tool: 'horseshoePin' },
  heat: { how: 'Build a campfire inside a bedroom.', tool: 'campfire' },
  cloth: { how: 'Grow cotton, build a crafting bench to weave it, then build an armchair.', tool: 'craftingBench' },
  medicine: { how: 'Drag a healroot field; growers harvest herbal medicine from it.', tool: 'growHealroot' },
  tend: { how: 'Doctors tend wounds and illness on their own. Keep someone on Doctor work.', screen: 'work' },
  friends: { how: 'Colonists chat while they work and relax together; a table and recreation help.' },
  raid: { how: 'When raiders come, press Q to draft everyone and fight from cover.' },
  hunt: { how: 'Pick Hunt and drag over animals; hunters track and shoot them.', tool: 'hunt' },
  firstChild: {
    how: 'Lovers who marry may start a family: keep them happy, fed and safe, with room in the colony to grow.',
  },
  bread: {
    how: 'Research Milling, grow grain (Zones), build a millstone and a stove, then set targets for flour and bread in Production.',
    tool: 'growGrain',
  },
  iron: {
    how: 'Mine iron veins (rusty streaks in the rock), research Pottery then Smelting, and fire up a smelter with wood.',
    tool: 'mine',
  },
  recruit: {
    how: 'Build a prisoner bed (Security). After a raid, drag Capture over raiders lying wounded; Warden colonists bring them in, feed them and talk them round.',
    tool: 'capture',
  },
  researchBench: { how: 'Build a research bench, then pick a project in Research.', tool: 'researchBench' },
  research3: { how: 'Pick projects in Research; colonists with Research work study them.', screen: 'research' },
  hearth: { how: 'Research Hearths, then build a stone hearth in your bedrooms.', screen: 'research' },
  bow: { how: 'Research Archery; crafters then make recurve bows (see Production).', screen: 'research' },
  sandbags: { how: 'Research Fortifications, then build sandbags where you will fight.', screen: 'research' },
  winter: { how: 'Stock food, keep rooms heated and get parkas made before winter.' },
  survive: { how: 'Keep everyone fed, warm, rested and patched up.' },
  power: { how: 'Research Electricity, then build a wood generator.', screen: 'research' },
  coldStore: { how: 'Research Refrigeration and build an icebox, or a freezer in a sealed room.', screen: 'research' },
  recVariety: {
    how: 'Colonists tire of doing the same thing for fun. Build different kinds: an armchair (relaxing), horseshoes or chess (games), a card table (social), an instrument (music).',
    tool: 'chessTable',
  },
  chess: {
    how: 'Build a chess table; two colonists off work at the same time will sit down to a game.',
    tool: 'chessTable',
  },
  tame: { how: 'Pick Tame and drag over animals; colonists with Handle work win them over.', tool: 'tame' },
  fineMeals: {
    how: 'A cook with skill 6 makes fine meals from meat and vegetables; set a target in Production.',
    screen: 'production',
  },
  parkas: { how: 'Research Tailoring; crafters then make parkas from leather (see Production).', screen: 'research' },
  feast: {
    how: 'The harvest festival comes in mid-autumn. Have meals in store (fine ones best) and colonists free that evening.',
  },
  wedding: {
    how: 'Lovers who think the world of each other may decide to marry. A fine room makes a fine wedding.',
  },
  funeral: { how: 'Build a grave (Decor). The colony gathers there to lay the fallen to rest.', tool: 'grave' },
  memorial: {
    how: 'Build a memorial stone (Art); an artist carves it with the names of the fallen.',
    tool: 'memorial',
  },
  beaconResearch: {
    how: 'Research Electricity, then Engineering, then the Signal beacon (Research).',
    screen: 'research',
  },
  beaconBuilt: {
    how: 'Build the signal beacon (Power) and keep the grid running: it draws a lot of power.',
    tool: 'signalBeacon',
  },
  beaconSignal: {
    how: 'Five days of power (the signal pauses while the power is off)… and raiders will come for it. Keep the generators fed.',
  },
  shipChoice: { how: 'When the ship lands, decide: board it and end the story here, or stay.', screen: 'ship' },
  grownUp: { how: 'Couples who love each other have children; keep them fed, warm and safe until they are 18.' },
  thirdGeneration: { how: 'A child born here, grown up and with a family of their own.' },
  elder: { how: 'Colonists age a little faster than the years go by: keep someone alive into old age.' },
  siegeSeenOff: { how: 'When raiders camp nearby, break the camp or fortify and beat them when they come.' },
  beastSlain: { how: 'The great beast wakes once a year from the second: draft everyone and bring it down.' },
  allies: {
    how: 'The Meadow Kin sometimes send fighters to a raid, or hire them (goodwill 30 or more).',
    screen: 'factions',
  },
  cavern: { how: 'Dig a mine shaft (Deep mining research) deep enough, and be ready for what comes up.' },
  winterHarvest: {
    how: 'Research Glassmaking (it needs a kiln), wall a field in as a room, heat it, and harvest it in winter.',
    screen: 'research',
  },
  steel: {
    how: 'Research Steelmaking: it needs a smelter standing and 40 iron at hand to finish.',
    screen: 'research',
  },
  masterCraft: {
    how: 'Give your best crafter crafting work; Precision tools research lifts every piece a little.',
    screen: 'production',
  },
  thiefCaught: { how: 'When thieves come, draft colonists and bring one down before they reach the edge of the map.' },
  cleanDefence: { how: 'Fight from cover (sandbags, embrasures, traps) so a raid breaks before anyone falls.' },
  // (Goods only: buildings aren't counted, and building with goods lowers it.)
  wealthy: {
    how: "Craft and store goods: everything the colony has in stock counts (buildings and art standing don't).",
  },
  allResearch: {
    how: 'Keep researchers busy. Later projects need buildings and materials too (see Research).',
    screen: 'research',
  },
  decade: { how: 'Keep going: ten years of the valley.' },
  instrument: {
    how: 'Build a drum, flute or lute (Music). Colonists play it for fun, and everyone nearby enjoys the music.',
    tool: 'lute',
  },
  concert: {
    how: 'A player with Artistic 6 or more may give a concert in the evening (17:00–22:00) when others are off duty. Give colonists some Recreation hours in the Schedule.',
    screen: 'schedule',
  },
  play: {
    how: 'Research Theatre and build a stage (Music). A colonist with Artistic 6 or more may put on a play there in the evening (17:00–22:00) when others are off duty.',
    screen: 'research',
  },
  artForms: {
    how: 'Sculptures are carved; pictures and vases painted (Painting), tapestries woven (Weaving), iron figures forged (Smelting) and stained glass glazed (Glassmaking).',
    screen: 'research',
  },
  sculpture: {
    how: 'Build a sculpture (Art), or research Painting for pictures. Colonists with Art work make it; Artistic skill sets how well it turns out.',
    tool: 'sculptureSmall',
  },
  fineArt: {
    how: 'Skilled artists (Artistic 10+) make the best pieces; an inspired artist does better still. Give your best artist Art work at priority 1.',
    screen: 'work',
  },
  impressiveRoom: {
    how: 'Fill a room with beauty: sculptures and pictures, flower pots, banners, fine floors and furniture. Smaller rooms show it off more.',
    tool: 'sculptureLarge',
  },
  population: {
    how: 'Wanderers ask to join now and then until the valley is full (6 on a tiny map, 9 small, 12 medium, 15 large); keep the colony comfortable and fed.',
  },
  secondWinter: { how: 'Everything from the first winter, with a bigger colony.' },
};

export const TOOLS: ToolDef[] = [
  {
    id: 'select',
    label: 'Select',
    hotkey: 'Escape',
    tool: { kind: 'select' },
    group: 'orders',
    hint: 'Inspect tiles and colonists',
  },
  {
    id: 'mine',
    label: 'Mine',
    hotkey: 'm',
    tool: { kind: 'designate', designation: 'mine' },
    group: 'orders',
    hint: 'Drag over rock to mine it for granite',
  },
  {
    id: 'chop',
    label: 'Chop',
    hotkey: 'c',
    tool: { kind: 'designate', designation: 'chop' },
    group: 'orders',
    hint: 'Drag over trees to cut them for wood',
  },
  {
    id: 'forage',
    label: 'Forage',
    hotkey: 'g',
    tool: { kind: 'designate', designation: 'forage' },
    group: 'orders',
    hint: 'Drag over berry bushes to gather berries',
  },
  {
    id: 'harvest',
    label: 'Harvest',
    hotkey: '',
    tool: { kind: 'designate', designation: 'harvest' },
    // (In Farm & food, with the fields: Orders had a row's worth already.)
    group: 'farm',
    // (Ripe crops are harvested without it: this is for picking them early, a frost coming.)
    hint: "Drag over crops to harvest them now, ripe or not (from a third grown: what's grown so far)",
  },
  {
    id: 'deconstruct',
    label: 'Deconstruct',
    hotkey: 'r',
    tool: { kind: 'designate', designation: 'deconstruct' },
    group: 'orders',
    hint: 'Drag over buildings to take them apart',
  },
  {
    id: 'hunt',
    label: 'Hunt',
    hotkey: 'v',
    tool: { kind: 'hunt' },
    group: 'orders',
    hint: 'Drag over animals to hunt them for meat and leather (boars, wolves, bears and tigers fight back). Hunters go up to about 48 tiles from home; the Village screen can keep a breeding pair of each kind',
  },
  {
    id: 'tame',
    label: 'Tame',
    hotkey: '',
    tool: { kind: 'tame' },
    group: 'orders',
    hint: 'Drag over wild animals to tame them: deer and goats give milk, muskoxen wool, grouse eggs; dogs, boars and wolves guard the colony; a cat keeps vermin down; pairs breed',
  },
  {
    id: 'capture',
    label: 'Capture',
    hotkey: '',
    tool: { kind: 'capture' },
    group: 'orders',
    hint: 'Drag over raiders lying wounded: Warden colonists carry them to a prisoner bed, to win them over',
  },
  {
    id: 'forbid',
    label: 'Forbid',
    hotkey: '',
    tool: { kind: 'forbid', on: true },
    group: 'orders',
    hint: 'Drag over items to forbid them: colonists leave them where they are and never use them',
  },
  {
    id: 'allow',
    label: 'Allow',
    hotkey: '',
    tool: { kind: 'forbid', on: false },
    group: 'orders',
    hint: 'Drag over forbidden items to let colonists use them again',
  },
  {
    id: 'cancel',
    label: 'Cancel',
    hotkey: 'x',
    tool: { kind: 'cancel' },
    group: 'orders',
    hint: 'Drag to remove orders and blueprints',
  },
  {
    id: 'stockpile',
    label: 'Stockpile',
    hotkey: 'z',
    tool: { kind: 'zone', zone: STOCKPILE_ZONE },
    group: 'zones',
    hint: 'Drag to mark storage; colonists haul items here',
  },
  {
    id: 'growPotatoes',
    label: 'Grow potatoes',
    hotkey: 'p',
    tool: { kind: 'zone', zone: GROW_ZONE + featureId('potatoPlant') },
    group: 'zones',
    hint: 'Drag over soil, grass or sand (slower) to plant potatoes (food)',
  },
  {
    id: 'growGrain',
    label: 'Grow grain',
    hotkey: '',
    tool: { kind: 'zone', zone: GROW_ZONE + featureId('grainPlant') },
    group: 'zones',
    hint: 'Drag over soil, grass or sand (slower) to plant grain: milled into flour and baked into bread that keeps (Milling)',
  },
  {
    id: 'growCotton',
    label: 'Grow cotton',
    hotkey: 't',
    tool: { kind: 'zone', zone: GROW_ZONE + featureId('cottonPlant') },
    group: 'zones',
    hint: 'Drag over soil, grass or sand (slower) to plant cotton (for cloth)',
  },
  {
    id: 'growPoplars',
    label: 'Grow poplars',
    hotkey: '',
    tool: { kind: 'zone', zone: GROW_ZONE + featureId('poplarPlant') },
    group: 'zones',
    hint: 'Drag over soil, grass or sand (slower) to plant poplars: fast-growing trees cut for wood, frost or no frost',
  },
  {
    id: 'growHealroot',
    label: 'Grow healroot',
    hotkey: 'y',
    tool: { kind: 'zone', zone: GROW_ZONE + featureId('healrootPlant') },
    group: 'zones',
    hint: 'Drag over soil, grass or sand (slower) to grow healroot (herbal medicine)',
  },
  {
    id: 'unzone',
    label: 'Clear zone',
    hotkey: 'u',
    tool: { kind: 'zone', zone: 0 },
    group: 'zones',
    hint: 'Drag to remove stockpile and growing zones',
  },
  build('woodWall', 'Wood wall', 'b', 'structure', 'Drag a rectangle outline of walls'),
  build('stoneWall', 'Granite wall', 'n', 'structure', 'Drag a rectangle outline of walls'),
  build(
    'blockWall',
    'Block wall',
    '',
    'structure',
    'Sturdier and prettier than granite: raiders take twice as long to break through',
  ),
  build('brickWall', 'Brick wall', '', 'structure', 'Sturdy fired bricks: between granite and blocks (Pottery)'),
  build(
    'windowWall',
    'Glass window',
    '',
    'structure',
    'A wall that lets the light in, and much the prettiest (Glassmaking)',
  ),
  build('door', 'Door', 'o', 'structure', 'Click a wall (or a gap in one) to make it a door'),
  build(
    'ironDoor',
    'Iron-bound door',
    '',
    'structure',
    'Raiders take more than three times as long to break it down as a plain door (Smelting)',
  ),
  build(
    'roof',
    'Roof',
    '',
    'structure',
    'Drag over an open area to keep the rain off (rooms are roofed already). Not over crops or growing zones: they need the sun. Roofs only show while this tool is picked',
  ),
  build('road', 'Road', '', 'floors', 'Packed earth: quicker going than grass or sand, for the work alone'),
  build('woodFloor', 'Wood floor', '', 'floors', 'Faster to walk on, and a little prettier'),
  build('stoneTiles', 'Stone tiles', '', 'floors', 'Fast underfoot and handsome; made from granite blocks'),
  build('brickFloor', 'Brick floor', '', 'floors', 'A warm-coloured floor of fired bricks (Pottery)'),
  build('carpet', 'Carpet', '', 'floors', 'A soft, handsome floor; woven from cloth'),
  build(
    'mosaicFloor',
    'Mosaic floor',
    '',
    'floors',
    'The prettiest floor of all: brick chips and pigment, laid by hand (Painting)',
  ),
  build('bridge', 'Bridge', '', 'structure', 'Walkway over shallow or deep water'),
  build(
    'fence',
    'Fence',
    '',
    'structure',
    'Drag a rectangle outline to fence in a pen. Animals stay out (or in); people walk round or through a gate',
  ),
  build(
    'gate',
    'Gate',
    '',
    'structure',
    'Put one in a fence: colonists walk through, animals do not. Tame animals go into the nearest pen and stay',
  ),
  build('bed', 'Bed', 'e', 'furniture', 'Colonists sleep better in beds'),
  build('fineBed', 'Fine bed', '', 'furniture', 'Prettier, and colonists rest 25% faster'),
  build(
    'posterBed',
    'Four-poster bed',
    '',
    'furniture',
    'The finest bed there is: colonists rest a third faster in it (Joinery)',
  ),
  build(
    'hospitalBed',
    'Hospital bed',
    '',
    'furniture',
    'Patients heal half again as fast, are tended better and catch fewer infections (Field medicine)',
  ),
  build('dresser', 'Dresser', '', 'furniture', 'Fine joinery that makes a bedroom a good deal nicer'),
  build('table', 'Table', 'l', 'furniture', 'Colonists dislike eating without a table'),
  build('armchair', 'Armchair', '', 'furniture', 'Comfortable recreation (relaxing) and decor'),
  build(
    'lessonBoard',
    'Lesson board',
    '',
    'furniture',
    'Morning lessons: the most skilled grown-up (a retired elder first) teaches the children here',
  ),
  build(
    'horseshoePin',
    'Horseshoe pin',
    'i',
    'recreation',
    'Pitching horseshoes (games): quick fun, though it gets old',
  ),
  build(
    'parkBench',
    'Park bench',
    '',
    'recreation',
    'Somewhere to sit and rest (relaxing): no quicker than a walk, but a change from one',
  ),
  build(
    'chessTable',
    'Chess table',
    '',
    'recreation',
    'Games for two: players chat as they play. Alone, it is much less fun',
  ),
  build('cardTable', 'Card table', '', 'recreation', 'Social recreation for up to four. Alone, it is much less fun'),
  build(
    'skittles',
    'Skittle lane',
    '',
    'recreation',
    'An outdoor game for up to three, by day and in the dry, under the open sky',
  ),
  build('swing', 'Swing', '', 'recreation', 'Outdoor fun for one, by day and in the dry, under the open sky'),
  build('hammock', 'Hammock', '', 'recreation', 'Somewhere to laze (relaxing): quicker to lift spirits than a bench'),
  build(
    'hotBath',
    'Hot bath',
    '',
    'recreation',
    'Relaxing, and a long soak stays with them. Burns wood while in use (Pottery)',
  ),
  build(
    'teaTable',
    'Tea table',
    '',
    'recreation',
    'Social, for up to four. With berry tea on it (made at a stove, brought by haulers) it is worth nearly half as much again',
  ),
  build(
    'billiardTable',
    'Billiard table',
    '',
    'recreation',
    'The quickest fun there is, for up to four; much less so alone (Pastimes)',
  ),
  build('telescope', 'Telescope', '', 'recreation', 'Stargazing on clear nights; it must stand under the open sky'),
  build(
    'drum',
    'Drum',
    '',
    'music',
    'Music: players train Artistic, anyone in earshot enjoys it, and a skilled player (Artistic 6) may give an evening concert',
  ),
  build(
    'flute',
    'Flute stand',
    '',
    'music',
    'Music: players train Artistic, anyone in earshot enjoys it, and a skilled player (Artistic 6) may give an evening concert',
  ),
  build(
    'lute',
    'Lute stand',
    '',
    'music',
    'Music: players train Artistic, anyone in earshot enjoys it, and a skilled player (Artistic 6) may give an evening concert',
  ),
  build(
    'harp',
    'Harp',
    '',
    'music',
    'The finest instrument: listeners enjoy it a quarter more, at a concert too, and a skilled harpist can hold the whole colony',
  ),
  build(
    'stage',
    'Stage',
    '',
    'music',
    'Colonists rehearse here, training Artistic; in the evening a skilled one (Artistic 6) may put on a play for everyone (Theatre)',
  ),
  build(
    'easel',
    'Sketching easel',
    '',
    'art',
    'Sketching for fun (art): trains Artistic a little, so a colony can raise its own artists',
  ),
  build(
    'sculptureSmall',
    'Small sculpture',
    '',
    'art',
    'Carved by an artist (Art work): the more skilled, the more beautiful. Colonists admire it for fun',
  ),
  build('sculptureLarge', 'Large sculpture', '', 'art', 'A granite piece, twice the beauty of a small one'),
  build(
    'sculptureGrand',
    'Grand sculpture',
    '',
    'art',
    'Granite and silver: the finest sculpture a colony can plan for',
  ),
  build(
    'paintedPicture',
    'Framed picture',
    '',
    'art',
    'Painted by an artist (Art work) in ground pigments: the better the hand, the more it gives those who stop to look',
  ),
  build(
    'paintedVase',
    'Painted vase',
    '',
    'art',
    'Pottery painted by an artist: a small piece, quick to make (Painting)',
  ),
  build(
    'tapestry',
    'Tapestry',
    '',
    'art',
    'Woven by an artist from a great deal of cloth: more beautiful than a large sculpture (Weaving)',
  ),
  build(
    'ironFigure',
    'Iron figure',
    '',
    'art',
    'Forged by an artist: a strong piece for a colony with iron to spare (Smelting)',
  ),
  build(
    'stainedGlass',
    'Stained glass',
    '',
    'art',
    'Glazed by an artist from glass and pigment: the finest piece a colony can plan for, and it glows after dark',
  ),
  build('flowerPot', 'Flower pot', '', 'decor', 'Pretty while in bloom; little to look at in winter'),
  build('flowerBed', 'Flower bed', '', 'decor', 'A patch of flowers to walk through: pretty in bloom, bare in winter'),
  build('fountain', 'Stone fountain', '', 'decor', 'Handsome stonework, near a good sculpture, that needs no artist'),
  build('grave', 'Grave', '', 'decor', 'A resting place: the colony holds a funeral here for someone who has died'),
  build(
    'memorial',
    'Memorial stone',
    '',
    'art',
    'Carved by an artist (Art work) in memory of the fallen. While it stands, the fallen are remembered',
  ),
  build('banner', 'Banner', '', 'decor', 'A splash of colour for a room'),
  build('torch', 'Torch', '', 'decor', 'Lights up the dark around it; burns a little wood'),
  build(
    'brazier',
    'Brazier',
    '',
    'decor',
    'An iron fire basket: light and a little warmth for a yard or a hall; burns wood (Smelting)',
  ),
  build('standingLamp', 'Standing lamp', '', 'decor', 'Steady light after dark, while the power grid is running'),
  build('stove', 'Stove', 'k', 'production', 'Cooks meals from raw food'),
  build(
    'craftingBench',
    'Crafting bench',
    'j',
    'production',
    'Weaves cloth, and makes tools, clothes, weapons and more',
  ),
  build(
    'loom',
    'Loom',
    '',
    'production',
    'Weaves more cloth from the same cotton or wool, in half the time, and wool coats and linen robes (Weaving)',
  ),
  build(
    'toolCabinet',
    'Tool cabinet',
    '',
    'production',
    'Crafting at any bench within two tiles goes 15% faster (one is enough)',
  ),
  build('researchBench', 'Research bench', '', 'production', 'Where colonists research new technology'),
  build('stonecutterTable', "Stonecutter's table", '', 'production', 'Cuts granite chunks into blocks for block walls'),
  build('millstone', 'Millstone', '', 'production', 'Cooks grind grain into flour here, for baking bread (Milling)'),
  build(
    'dryingRack',
    'Drying rack',
    '',
    'farm',
    'Haulers hang meat, fish and berries here; in half a day they dry into food that keeps for months',
  ),
  build(
    'kiln',
    'Kiln',
    '',
    'production',
    'Fires clay from the riverbanks into bricks; burns wood while in use (Pottery)',
  ),
  build(
    'smelter',
    'Smelter',
    '',
    'production',
    'Smelts iron ore from the rock into iron for tools, swords and mail; burns wood while in use (Smelting)',
  ),
  build(
    'mineShaft',
    'Mine shaft',
    '',
    'production',
    'Drag Mine over it and miners dig it deeper for granite, iron ore and silver; dig too deep and something may come up (Deep mining)',
  ),
  build(
    'fishingSpot',
    'Fishing spot',
    '',
    'farm',
    'Build on the shore; hunters fish here when food runs short, and more in winter',
  ),
  build(
    'trough',
    'Feeding trough',
    '',
    'farm',
    'Build on the edge of a pen; haulers fill it with hay (from grain fields), or potatoes, berries or grain, and fed animals in the pen breed in any season',
  ),
  build('icebox', 'Icebox', '', 'farm', 'Food storage that keeps food fresh while powered (50 W)'),
  build('shelf', 'Shelf', '', 'furniture', 'Storage for three stacks of one kind of item on a single tile'),
  build(
    'storageRack',
    'Storage rack',
    '',
    'furniture',
    'Iron-braced storage for six stacks of one kind of item on a single tile',
  ),
  build(
    'bookshelf',
    'Bookshelf',
    '',
    'furniture',
    'Reading for fun, which teaches a little Intellectual too. Research at a bench with one within two tiles goes 15% faster',
  ),
  build('sunLamp', 'Sun lamp', '', 'farm', 'Crops nearby grow day and night (300 W); in a heated room, all year'),
  build('woodGenerator', 'Wood generator', '', 'power', '1000 W while fuelled; haulers refuel it with wood'),
  build('solarPanel', 'Solar panel', '', 'power', 'Up to 1200 W in daylight, less in winter'),
  build(
    'windTurbine',
    'Wind turbine',
    '',
    'power',
    'Power day and night from the wind: about half its 700 W on average, more in a storm, little in fog. It must stand under the open sky',
  ),
  build('battery', 'Battery', '', 'power', 'Stores 8 kWh of spare power for the night'),
  build(
    'signalBeacon',
    'Signal beacon',
    '',
    'power',
    'Draws 400 W. Transmit for five days and a ship may answer; raiders may hear it too',
  ),
  build('campfire', 'Campfire', 'f', 'climate', 'Heats the room it is in; burns wood, which haulers bring'),
  build('hearth', 'Stone hearth', '', 'climate', 'A strong heater for cold winters; burns wood'),
  build(
    'masonryHeater',
    'Masonry heater',
    '',
    'climate',
    'Brick and clay that hold the heat: warmer than a hearth on less wood (Pottery)',
  ),
  build('electricHeater', 'Electric heater', '', 'climate', 'Strong heater, keeps rooms at 21°C (175 W)'),
  build('airConditioner', 'Air conditioner', '', 'climate', 'Cools a room to 20°C in hot weather (200 W)'),
  build('freezer', 'Freezer unit', '', 'climate', 'Chills a room to −6°C: a walk-in freezer for food (300 W)'),
  build(
    'barricade',
    'Barricade',
    '',
    'security',
    'Wooden cover, before sandbags: halves the chance of being hit from that side. Hold behind it and raiders may go for the fields instead',
  ),
  build('sandbags', 'Sandbags', '', 'security', 'Cover: cuts the chance of being hit from that side to about a third'),
  build(
    'embrasure',
    'Embrasure',
    '',
    'security',
    'A stone wall slot: colonists shoot out through it while it shields them, and nobody walks through',
  ),
  build('spikeTrap', 'Spike trap', '', 'security', 'Wounds the first raider to step on it, then gets rebuilt'),
  build(
    'prisonerBed',
    'Prisoner bed',
    '',
    'security',
    'Where a captured raider is held while Warden colonists feed them and win them over',
  ),
];

export const SPEEDS = [0, 1, 2, 4];

const BENCH_NAMES: Record<BenchType, string> = {
  cooking: 'stove',
  crafting: 'crafting bench',
  stonecutting: "stonecutter's table",
  mill: 'millstone',
  kiln: 'kiln',
  smelter: 'smelter',
  loom: 'loom',
};

const FOOD_KIND_NAMES: Record<string, string> = { meat: 'meat or fish', veg: 'vegetables', dairy: 'dairy' };

function ingredientName(ing: Ingredient): string {
  if (ing.item !== undefined) {
    return itemDef(ing.item).name.toLowerCase();
  }
  if (ing.foodKind !== undefined) {
    return FOOD_KIND_NAMES[ing.foodKind] ?? ing.foodKind;
  }
  if (ing.worn) {
    return 'worn clothing';
  }
  return (ing.category ?? '').replace(/([A-Z])/g, ' $1').toLowerCase();
}

// (As the Work screen's columns name them.)
const WORK_NAMES: Partial<Record<keyof Priorities, string>> = {
  mining: 'Mine',
  plantCutting: 'Cut plants',
  construction: 'Construct',
  hunting: 'Hunt',
  handling: 'Handle',
};
// Roughly how much nutrition a colonist eats per day.
const DAILY_NUTRITION = 1.4;
export const TICKS_PER_SECOND = 20;
// The most of a frame the simulation may take (see frame()).
const STEP_BUDGET_MS = 12;
// How the clock's pace is judged (see measurePace).
const PACE_WINDOW_MS = 3000;
const PACE_SHORT = 0.85;
// Resolves once the next frame has been drawn, or at once on a hidden page (which gets no frames).
// (Or as soon as the page is hidden while it waits: a hidden page gets no frames, and a save held back then was
// written only when the player came back, over whatever had been saved since.)
const afterNextFrame = (): Promise<void> => {
  if (typeof document === 'undefined' || document.hidden || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => {
      document.removeEventListener('visibilitychange', done);
      resolve();
    };
    document.addEventListener('visibilitychange', done);
    requestAnimationFrame(() => setTimeout(done, 0));
  });
};

// The autosave, the one before it (a different colony's, kept when another took the slot), and the player's own.
// A save the game can't run (missing parts, or one that fails once loaded).
class DamagedSave extends Error {}

// Autosaving a colony that has moved on, this often (real time).
const AUTOSAVE_EVERY_MS = 60_000;

export const SAVE_SLOTS = ['autosave', 'autosave-2', 'slot-1', 'slot-2', 'slot-3'];

export const slotLabel = (slot: string): string =>
  slot === 'autosave' ? 'Autosave' : slot === 'autosave-2' ? 'Earlier autosave' : `Slot ${slot.slice(5)}`;

export interface ColonistView {
  id: number;
  name: string;
  color: string;
  activity: string;
  carrying: string | null;
  skills: Skills;
  needs: Needs;
  mood: number;
  inBreak: boolean;
  thoughts: { label: string; mood: number }[];
  priorities: Priorities;
  schedule: ScheduleSlot[];
  traits: { label: string; description: string }[];
  // Chosen to lead the colony.
  leader: boolean;
  // Old enough to retire, and retired.
  canRetire: boolean;
  retired: boolean;
  // Age in whole years, life stage, past, and family lines ("Mother of …", "Caring for baby …").
  age: number;
  stage: string;
  backstory: { title: string; description: string };
  family: string[];
  status: 'Healthy' | 'Injured' | 'Sick' | 'Downed' | 'Dead' | 'Away';
  bleeding: boolean;
  sleeping: boolean;
  // Each wound, and about how long it takes to heal as things stand (null: festering, it won't).
  injuries: { label: string; severity: number; tended: boolean; infected: boolean; heals: number | null }[];
  // Lasting marks of old wounds, as lines ("Limp: walks slower").
  scars: string[];
  bloodLoss: number;
  // An illness: how far along, whether it's being seen to, and how it will go as things stand.
  disease: { label: string; severity: number; immunity: number; tended: boolean; outlook: string } | null;
  // Why they're laid up, and how much slower they work for being hurt or ill (null: neither).
  healthNote: string | null;
  relations: { name: string; opinion: number; label: string | null }[];
  drafted: boolean;
  dead: boolean;
  skillList: { key: string; label: string; level: number; passion: number; progress: number }[];
  weapon: string;
  armor: string;
  // What their weapon and armour do (see gearSummary).
  weaponNote: string | null;
  armorNote: string | null;
  // How they fight when drafted, and the raider they were told to concentrate on.
  stance: Stance;
  focus: string | null;
  tool: string;
  // e.g. "Good parka (80%)".
  apparel: string;
  // Comfortable temperature range in what they're wearing.
  comfort: string;
  // Exposure and food poisoning, each 0..1.
  conditions: { label: string; value: number }[];
  // Kinds of recreation had lately, most first, e.g. "Relaxing, Outdoors".
  recentRecreation: string;
  // The kind they love best, and whether the colony has anywhere for it.
  favourite: { label: string; missing: boolean };
}

// Under the mouse: the tile, and the colonist there, if any.
export interface HoverView {
  tile: TileView;
  colonist: { name: string; color: string; mood: number; activity: string } | null;
}

// A story event shown briefly as a card, so major moments aren't missed.
// The work that's heard: an axe, a pick (or a chisel), a hammer.
const WORK_SOUNDS: Partial<Record<JobType, WorkSound>> = {
  chop: 'chop',
  mine: 'mine',
  sculpt: 'mine',
  construct: 'build',
  deconstruct: 'build',
};

export interface Notification {
  id: number;
  text: string;
  tone: LogEntry['tone'];
  // Who or where it's about: clicked, the camera goes there.
  about?: StoryAbout;
}

export interface RaidView {
  faction: string;
  remaining: number;
}

export interface TileView {
  x: number;
  y: number;
  terrain: string;
  feature: string | null;
  items: string | null;
  orders: string[];
  temperature: number;
  room: string | null;
  animal: string | null;
  // A line about its kind.
  animalAbout: string | null;
  // Extra lines about the building or items (fuel, power, freshness…).
  details: string[];
  // On a stockpile: its settings (the groups it refuses, as a bit mask over STORAGE_GROUPS, and its
  // priority), for the controls in the tile card.
  stockpile: { tile: number; refused: number; priority: StockpilePriority } | null;
  // On a door: whether it's locked, for the lock button.
  door: { tile: number; locked: boolean } | null;
  // On the signal beacon: quiet (after the colony chose to stay), for the "Signal again" button.
  beaconSilent: boolean | null;
  // The orders the tile card offers as buttons: cancel what's marked here, mark a tree, rock or bush
  // for its work, take a building down, or forbid/allow the items (null with nothing to forbid).
  actions: {
    tile: number;
    cancel: boolean;
    harvest: 'mine' | 'chop' | 'forage' | null;
    deconstruct: boolean;
    forbidden: boolean | null;
  };
}

export interface CaptiveView {
  id: number;
  name: string;
  faction: string;
  state: 'downed' | 'prisoner';
  capture: boolean;
  // Downed: hours before they die of their wounds. Prisoner: 0.
  hoursLeft: number;
  food: number;
  // Talks still needed before they'll consider joining (0: ready).
  talksLeft: number;
  // The colony is full: they can't join until there's room.
  noRoom: boolean;
  // Silver their people would pay to have them back, and why they won't just now (their people are attacking).
  ransom: number;
  ransomBlocked: string | null;
}

export interface PowerView {
  hasGrid: boolean;
  supply: number;
  demand: number;
  stored: number;
  capacity: number;
  powered: boolean;
}

export type Overlay = 'none' | 'temperature';

export interface BillView {
  recipe: number;
  name: string;
  product: string;
  target: number;
  stock: number;
  // What one batch consumes and makes, e.g. "6 raw food → 1 simple meal".
  recipeText: string;
  // A mending bill: on or off, rather than a stock target.
  mend: boolean;
  bench: string;
  hasBench: boolean;
  // Research project that must be finished first, if any.
  locked: string | null;
  // Skill a colonist needs to work it, e.g. "Cooking 6".
  minSkill: string | null;
  step: number;
  // What the colony hasn't enough of for another batch, e.g. "leather (1 of 6)", or has, but promised to buildings
  // still to go up: "wood (20, kept for building)" (null: it has what it needs).
  short: string | null;
  // The kilns (or smelters) are built, and there's no wood in any of them.
  cold: boolean;
  // Nobody to make it: "nobody on Cooking work", or "nobody has Cooking 6" (null: someone can).
  staffing: string | null;
}

export interface TradeLine {
  item: number;
  name: string;
  count: number;
  // Silver per unit (for the colony's goods, at full condition).
  price: number;
  // The colony's goods, stack by stack as they'd be sold (worst first): how many, and silver each.
  lots?: { count: number; price: number }[];
}

export interface TradeView {
  open: boolean;
  // Packing up and walking off (not open, and not "on their way" either).
  leaving: boolean;
  faction: string;
  relation: string;
  goodwill: number;
  leavesIn: number;
  // Silver in the colony's stockpiles, and the traders' purse.
  silver: number;
  // Silver lying about, not yet in a stockpile (it can't be spent until it is).
  looseSilver: number;
  traderSilver: number;
  // Trade so far this visit, and the goodwill it has earned (see dealGoodwill).
  turnover: number;
  goodwillEarned: number;
  theirs: TradeLine[];
  ours: TradeLine[];
  // Sculptures the traders would buy, where they stand.
  art: { tile: number; name: string; title: string; byline: string; price: number; affordable: boolean }[];
}

export interface ObjectiveView {
  id: string;
  label: string;
  phase: number;
  done: boolean;
  failed: boolean;
  progress?: string;
  // A line on how to get it done, and the tool or screen that does it.
  how: string;
  tool?: string;
  screen?: 'work' | 'production' | 'research' | 'schedule' | 'ship' | 'factions';
  // The order is given (trees marked, blueprints or a field laid out) and colonists are on it.
  underway?: boolean;
}

export interface ChronicleYear {
  year: number;
  entries: { day: number; season: string; kind: ChronicleKind; text: string }[];
}

export interface FactionView {
  id: number;
  name: string;
  description: string;
  relation: string;
  hostile: boolean;
  goodwill: number;
  // Friendly: the goodwill each gift size would earn. Hostile: days of bought peace left (0: none).
  giftGains: number[];
  peaceDays: number;
  // Hostile: days of truce left (0: none).
  truceDays: number;
  // Friendly: allied with the colony.
  allied: boolean;
}

export interface DiplomacyView {
  request: {
    faction: string;
    kind: 'deliver' | 'hunt' | 'commission';
    text: string;
    // Deliveries: how many the stockpiles hold of what's asked.
    have: number;
    count: number;
    hoursLeft: number;
    // Hunts: where the beast is.
    quarryTile: number | null;
  } | null;
  silver: number;
  // Silver lying about outside storage (the top bar counts it; dealings only spend what's stored).
  looseSilver: number;
  tributeCost: number;
  giftSizes: readonly number[];
  // Hiring the friendly faction's fighters: the price, the goodwill they need, and days of it left.
  hireCost: number;
  hireGoodwill: number;
  hireDays: number;
  hiredDaysLeft: number;
  truceGoodwill: number;
  // The friendly factions quarrelling, and who each is.
  dispute: {
    a: { id: number; name: string };
    b: { id: number; name: string };
    about: string;
    hoursLeft: number;
  } | null;
  envoy: { faction: string; hoursLeft: number; days: number } | null;
  alliance: { faction: string; daysLeft: number } | null;
  // An ally's call for help: the goods that would do, how many are stored, and who could go instead.
  call: { faction: string; goods: string; have: number; count: number; hoursLeft: number } | null;
  // A settler from the Meadow Kin: their price, the goodwill and wait, whether there's room.
  settler: { faction: number; cost: number; goodwill: number; waitDays: number; room: boolean };
  // Asking friends for food: the goodwill it takes, what it costs, and how long until they'd send more.
  aid: { goodwill: number; cost: number; waitDays: number };
  // Parties away, and what a new one could do.
  expeditions: { where: string; who: string; daysLeft: number; leaving: boolean }[];
  // Colonists raiders carried off: who, by whom, days left to get them back, the price, and the raiders' own people
  // held here who could go back in exchange.
  taken: {
    id: number;
    name: string;
    faction: string;
    daysLeft: number;
    cost: number;
    swaps: { id: number; name: string }[];
    // Why no deal can be made just now (their people attacking), or null.
    blocked: string | null;
  }[];
  destinations: { to: number; purpose: 'trade' | 'salvage'; label: string; days: number; open: boolean }[];
  // Colonists who could go (and why not, for the rest).
  travellers: { id: number; name: string; why: string | null }[];
  // Supplies for 1..MAX_PARTY members, by purpose.
  supplies: { trade: number[]; salvage: number[] };
}

// On a big map, work far out (a distant felling, a mine across the valley) leaves goods that take hours to
// carry home. Past this distance from any storage, and this many of them, the colony is told.
export const FAR_ITEMS_RANGE = 40;
const FAR_ITEMS = 60;
// A bridge this near a ford colonists were soaked wading (built or ordered) answers the alert asking for one.
const FORD_BRIDGED = 3;

// Loose goods far from every stockpile: how many, and where most of them lie. (Storage is looked at by
// 16×16 block, so this stays cheap on a big map.)
export function farFromStorage(sim: Simulation, storage: readonly number[]): { count: number; tile: number } | null {
  const w = sim.world;
  if (storage.length === 0 || w.width <= FAR_ITEMS_RANGE * 2) {
    return null;
  }
  const blocks = new Map<number, number>();
  for (const i of storage) {
    blocks.set(((w.yOf(i) >> 4) << 8) | (w.xOf(i) >> 4), i);
  }
  const stores = [...blocks.values()];
  let count = 0;
  let most = -1;
  let tile = -1;
  for (const i of w.tilesWith('items')) {
    if (sim.isStockpile(i) || w.forbidden[i] === 1 || stores.some((s) => w.distance(s, i) <= FAR_ITEMS_RANGE)) {
      continue;
    }
    count += w.itemCount[i];
    if (w.itemCount[i] > most) {
      most = w.itemCount[i];
      tile = i;
    }
  }
  return count >= FAR_ITEMS ? { count, tile } : null;
}

export interface Alert {
  text: string;
  // Calm: good news to look forward to (a festival, a wedding).
  tone: 'warn' | 'danger' | 'calm';
  // Who or where it's about: clicking the alert takes the camera there.
  colonist?: number;
  tile?: number;
  // A threat to the colony (a raid, a siege, thieves, a pack, the great beast): listed before everything else (the
  // great beast's came eighth, under three colonists' collapses, out of sight).
  threat?: boolean;
  // What fixes it, one click away (as a goal's button): the tool to pick, or the screen to open. ("Forage berries
  // (G)" and "(Factions)" were plain text: clicked, nothing happened.)
  tool?: string;
  screen?: 'work' | 'production' | 'research' | 'factions' | 'trade';
}

// A late project's building and materials, and (while it can be picked) what it's waiting on.
function researchNeeds(sim: Simulation, p: ResearchDef): { needs?: string; held?: string } {
  if (!p.building && !p.materials) {
    return {};
  }
  const building = p.building ? featureDef(featureId(p.building)).name : undefined;
  const parts = [
    ...(building ? [`studied where there's a ${building.toLowerCase()}`] : []),
    ...(p.materials ?? []).map(
      (m) => `${m.count} ${itemDef(itemId(m.item)).name.toLowerCase()} from storage to finish`,
    ),
  ];
  const view: { needs?: string; held?: string } = { needs: `Needs: ${parts.join('; ')}.` };
  if (sim.research.done.includes(p.key) || !isAvailable(sim.research, p)) {
    return view;
  }
  const hold = sim.researchHold(p.key);
  const nearlyDone = (sim.research.progress[p.key] ?? 0) >= researchCost(sim.research, p) - 1;
  if (hold.building) {
    view.held = `Build a ${building!.toLowerCase()} to study this.`;
  } else if (nearlyDone && hold.short.length > 0) {
    view.held = `Waiting on ${hold.short.map((s) => `${s.count} more ${itemDef(s.item).name.toLowerCase()}`).join(' and ')} to finish (in storage or lying about, not forbidden).`;
  }
  return view;
}

export interface ResearchView {
  key: string;
  name: string;
  description: string;
  cost: number;
  progress: number;
  done: boolean;
  available: boolean;
  current: boolean;
  // Further study: goes on for ever, and is never "learned".
  repeatable: boolean;
  requires: string[];
  // What a late project needs besides points ("A smelter standing; 40 iron to finish"), and what's
  // holding it back right now, if anything.
  needs?: string;
  held?: string;
}

export interface UiState {
  season: string;
  year: number;
  daysUntilWinter: number;
  research: ResearchView[];
  researchBench: boolean;
  // Tool id → name of the research project it still needs.
  lockedTools: Record<string, string>;
  day: number;
  time: string;
  // The speed the clock is really running at, when it falls well short of the one chosen (see measurePace).
  pace: number | null;
  night: boolean;
  outdoorTemp: number;
  speed: number;
  // A new colony waiting for the player to start the clock.
  notStarted: boolean;
  toolId: string;
  colonists: ColonistView[];
  selectedColonist: number | null;
  resources: { item: number; name: string; stored: number; total: number }[];
  // Days the colony's food would last at the current headcount.
  foodDays: number;
  objectives: ObjectiveView[];
  bills: BillView[];
  alerts: Alert[];
  log: LogEntry[];
  story: StoryEntry[];
  // Whether the colony keeps the seasonal festivals.
  festivals: boolean;
  // The colony's leader (null: none yet), when they were chosen, how a vote would go now, and the policies.
  village: {
    // `spirits`: how the colony takes the leader's mood (by the same bar as the well- and poorly-led thoughts,
    // which rises over the years).
    // ('away': on a trip, so their mood counts for nothing until they're back.)
    leader: { id: number; name: string; mood: number; spirits: 'good' | 'poor' | 'fair' | 'away' } | null;
    electedOn: number;
    // When the present leader was first chosen (older saves: the last vote).
    leaderSince: number;
    standings: { name: string; votes: number }[];
    rations: Rations;
    hours: Hours;
    restDays: boolean;
    hunting: Hunting;
  };
  raid: RaidView | null;
  // Maddened animals (a pack, cave crawlers, the great beast) hunting colonists: a fight too, for the
  // "Draft all" button.
  animalsAttacking: boolean;
  selectedTile: TileView | null;
  power: PowerView;
  overlay: Overlay;
  saves: SaveMeta[];
  // Why the saves couldn't be read (no storage allowed, say), or null.
  savesProblem: string | null;
  toast: string | null;
  // Everyone has died.
  fallen: boolean;
  // The signal beacon and its ship: 'landed' means the colony must choose; 'departed' is the end.
  ship: 'none' | 'transmitting' | 'answered' | 'landed' | 'departed';
  // Hours the beacon has transmitted towards the next ship.
  beaconHours: number;
  // For the closing summary.
  legacy: { label: string; value: string | number }[];
  settings: Settings;
  // The Map sharpness setting's Auto has found the game slow and drawn the map less sharply.
  mapSoftened: boolean;
  // Whether the player is playing this colony (false for the backdrop behind the title screen).
  inPlay: boolean;
  // The most recent save this version can load, for Continue.
  latestSave: SaveMeta | null;
  // A trade caravan: on its way (not open yet), here (open), or null when none is about.
  trade: TradeView | null;
  // Raiders lying wounded, and prisoners.
  captives: CaptiveView[];
  factions: FactionView[];
  // The colony's history, year by year (newest first), each year's entries in order.
  chronicle: ChronicleYear[];
  // The colony each dawn: [day, people, average mood, wealth, days of food].
  history: readonly (readonly [number, number, number, number, number])[];
  // A favour the neighbours have asked, and what the colony can pay with.
  diplomacy: DiplomacyView;
  // Current weather, e.g. { label: 'Rain', icon: '🌧' } (no icon when clear).
  // The weather, and the wind in words. A clear day shows nothing unless it's windy.
  weather: { label: string; icon: string; wind: string };
  // Tiles on fire anywhere on the map.
  fires: number;
  stats: {
    raidsRepelled: number;
    kills: number;
    hunted: number;
    tamed: number;
    wintersSurvived: number;
    built: number;
  };
  notifications: Notification[];
  seed: number;
  difficulty: Difficulty;
  // Tiles per side.
  mapSize: number;
  // The land the colony started in.
  biome: Biome;
}

const toolId = (tool: Tool): string =>
  TOOLS.find((t) => JSON.stringify(t.tool) === JSON.stringify(tool))?.id ?? 'select';

// Owns the running simulation and mediates between it, the Phaser renderer, and the React UI.
export class GameController {
  public sim: Simulation;
  public tool: Tool = { kind: 'select' };
  public selectedColonist: number | null = null;
  public hoverTile: number | null = null;
  public hoverColonist: number | null = null;
  public selectedTile: number | null = null;
  public overlay: Overlay = 'none';
  // Incremented whenever `sim` is replaced, so the renderer knows to rebuild.
  public simVersion = 0;
  public focusRequest: number | null = null;
  // The tiles the camera can see, kept up to date by the renderer (for the minimap).
  public cameraView = { x0: 0, y0: 0, x1: 0, y1: 0 };

  private speedIndex = 1;
  // A new colony whose clock hasn't been started yet.
  private notStarted = false;
  // Speed to restore when a menu that paused the game closes.
  private heldSpeed: number | null = null;

  // A menu holding the clock still (the pause menu, Settings): the speed keys leave it alone.
  public get speedHeld(): boolean {
    return this.heldSpeed !== null;
  }
  private resumeSpeed = 1;
  private accumulator = 0;
  private lastFrame = performance.now();
  private sinceUiUpdate = Infinity;
  private saves: SaveMeta[] = [];
  private toast: string | null = null;
  private toastTimer = 0;
  private notifications: (Notification & { expires: number })[] = [];
  private nextNotification = 0;
  // How much of the story log has already been shown as notifications.
  private storySeen = 0;
  // Tick at which each colonist last started idling, for the idle alert.
  private idleSince = new Map<number, number>();
  // When each colonist's food ran out, to say so once it's been an hour (most are on their way to eat by then).
  private starvingSince = new Map<number, number>();
  // Set once everyone has died (the game pauses and offers a new colony).
  private fallen = false;
  private state: UiState;
  private readonly listeners = new Set<() => void>();

  constructor() {
    // A colony to look at behind the title screen; it only counts once the player starts playing.
    this.sim = Simulation.newColony(Math.floor(Math.random() * 1e9));
    this.focusRequest = this.sim.colonists[0].tile;
    this.storySeen = this.sim.storyLog.length;
    this.state = share(undefined, this.buildState());
    this.refreshSaves();
    this.applySound();
    // Leaving the page (closing the tab, switching away on a phone) saves the colony.
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        sound.setHidden(document.hidden);
        if (document.hidden) {
          this.autosave();
        } else {
          this.claimTab();
        }
      });
      // A page being closed or reloaded mostly doesn't live to finish a save (it was started, and never written):
      // so the colony is also autosaved every minute it has moved on, and when the window loses focus, and leaving
      // with orders not yet saved asks first.
      window.addEventListener('blur', () => {
        if (this.unsaved) {
          this.autosave();
        }
      });
      window.addEventListener('focus', () => this.claimTab());
      setInterval(() => {
        if (this.unsaved && !document.hidden) {
          this.autosave();
        }
      }, AUTOSAVE_EVERY_MS);
      window.addEventListener('beforeunload', (event) => {
        if (this.unsavedOrders || (this.unsaved && !this.settings.autosave)) {
          event.preventDefault();
          event.returnValue = '';
        }
      });
      this.listenForTabs();
    }
  }

  // Player preferences, remembered between visits.
  public settings: Settings = loadSettings();
  // Whether this is a Chromebook (as the browser says), and whether Chromebook mode is on: lighter drawing, and a
  // scroll that moves the map (game/device.ts).
  public readonly onChromeOS = isChromeOS();
  public get chromebook(): boolean {
    return chromebookMode(this.settings.chromebook, this.onChromeOS);
  }
  public get scrollMoves(): boolean {
    return scrollMoves(this.settings.scroll, this.chromebook);
  }
  // False until the player starts, continues or loads a colony, and again after quitting to the title.
  private inPlay = false;

  // `reset`: the patch puts the defaults back (see resetSettings), not choices of the player's own.
  public setSettings(patch: Partial<Settings>, reset = false): void {
    this.settings = { ...this.settings, ...patch };
    storeSettings(this.settings, reset ? [] : (Object.keys(patch) as (keyof Settings)[]));
    this.applySound();
    this.publish();
  }

  // What the colony leaves behind, for the closing summary.
  private legacySummary(): { label: string; value: string | number }[] {
    const sim = this.sim;
    if (!sim.departed) {
      return [];
    }
    const st = sim.stats;
    const fallen = sim.colonists.filter((c) => c.health.dead).length;
    const married = sim.living().filter((c) => c.spouse >= 0).length / 2;
    return [
      { label: 'Days in the valley', value: sim.day },
      { label: 'Boarded the ship', value: sim.living().length },
      { label: 'Lost along the way', value: fallen },
      { label: 'Winters survived', value: st.wintersSurvived },
      { label: 'Raids repelled', value: st.raidsRepelled },
      { label: 'Research completed', value: sim.research.done.length },
      { label: 'Works of art made', value: st.sculptures ?? 0 },
      { label: 'Concerts and plays given', value: (st.concerts ?? 0) + (st.plays ?? 0) },
      { label: 'Weddings', value: st.weddings ?? 0 },
      { label: 'Children born', value: st.births ?? 0 },
      { label: 'Legendary works', value: st.legends ?? 0 },
      { label: 'Couples leaving together', value: Math.floor(married) },
      { label: 'Buildings built', value: st.built },
    ];
  }

  private applySound(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const s = this.settings;
    sound.configure({
      enabled: s.sound,
      score: s.score,
      master: s.masterVolume,
      music: s.musicVolume,
      effects: s.effectsVolume,
    });
  }

  // What the sound needs from the colony each frame: who's playing what, and the weather.
  private soundScene(): SoundScene {
    const sim = this.sim;
    const w = sim.world;
    const view = this.cameraView;
    const inView = (i: number) =>
      w.xOf(i) >= view.x0 && w.xOf(i) <= view.x1 && w.yOf(i) >= view.y0 && w.yOf(i) <= view.y1;
    // Left (-1) to right (1) of the screen, for the stereo.
    const cx = (view.x0 + view.x1) / 2;
    const half = Math.max(1, (view.x1 - view.x0) / 2);
    const pan = (i: number) => Math.max(-1, Math.min(1, (w.xOf(i) - cx) / half));
    const musicians: Musician[] = [];
    const workers: (Worker & { off: number })[] = [];
    for (const c of sim.living()) {
      const job = c.job;
      const work = job && WORK_SOUNDS[job.type];
      if (work && job.target >= 0 && c.path.length === 0 && inView(c.tile) && w.distance(c.tile, job.target) <= 1.5) {
        const off = Math.abs(w.xOf(c.tile) - cx) + Math.abs(w.yOf(c.tile) - (view.y0 + view.y1) / 2);
        workers.push({ id: c.id, kind: work, pan: pan(c.tile), off });
      }
      if (job?.type !== 'joy' || job.listening || job.target < 0 || c.path.length > 0) {
        continue;
      }
      const f = w.feature[job.target];
      const key = f !== NONE ? featureDef(f).key : '';
      if (!featureDef(f)?.joy?.instrument || !isInstrument(key)) {
        continue;
      }
      const x = w.xOf(c.tile);
      const y = w.yOf(c.tile);
      musicians.push({
        id: c.id,
        instrument: key,
        skill: c.skills.artistic,
        inView: x >= view.x0 && x <= view.x1 && y >= view.y0 && y <= view.y1,
        pan: pan(c.tile),
      });
    }
    const weather = sim.weather.kind;
    // Fights within view since the last frame (each shot heard once).
    // (A save loaded from earlier in time starts the count again.)
    if (this.heardShotsTo > sim.tick) {
      this.heardShotsTo = sim.tick - 1;
    }
    // Who each blow struck, to be heard crying out.
    const struck = (to: number): Struck | undefined => {
      const c = sim.colonists.find((k) => k.tile === to && !k.health.dead && !k.away);
      if (c) {
        return { who: 'colonist', pitch: voiceOf(c) };
      }
      if (sim.enemies.some((e) => e.tile === to) || sim.allies.some((e) => e.tile === to)) {
        return { who: 'raider' };
      }
      const a = sim.animals.find((b) => b.tile === to);
      return a ? { who: 'animal', kind: a.kind } : undefined;
    };
    const shots = sim.shots
      .filter((s) => s.tick > this.heardShotsTo && (inView(s.from) || inView(s.to)))
      .map((s) => ({
        ranged: s.ranged,
        hit: s.hit,
        pan: pan(inView(s.from) ? s.from : s.to),
        ...(s.hit && { struck: struck(s.to) }),
      }));
    const cy = (view.y0 + view.y1) / 2;
    const offCentre = (i: number) => Math.abs(w.xOf(i) - cx) + Math.abs(w.yOf(i) - cy);
    // Animals in view, the nearest few to the middle of the screen.
    const creatures: Creature[] = sim.animals
      .filter((a) => a.hp > 0 && inView(a.tile))
      .sort((a, b) => offCentre(a.tile) - offCentre(b.tile))
      .slice(0, 6)
      .map((a) => ({
        id: a.id,
        kind: a.kind,
        pan: pan(a.tile),
        angry: a.revengeOn >= 0 || (!!a.manhunter && !a.musterUntil),
      }));
    // Colonists in company: awake, off work and standing still, within a step or two of another.
    const free = sim
      .living()
      .filter(
        (c) =>
          inView(c.tile) &&
          !c.sleeping &&
          !c.drafted &&
          c.path.length === 0 &&
          (!c.job || ['joy', 'eat', 'wander'].includes(c.job.type)) &&
          !c.job?.listening,
      );
    const talkers: Talker[] = free
      .filter((c) => free.some((o) => o !== c && w.distance(o.tile, c.tile) <= 2))
      .sort((a, b) => offCentre(a.tile) - offCentre(b.tile))
      .slice(0, 4)
      .map((c) => ({ id: c.id, pan: pan(c.tile), pitch: voiceOf(c) }));
    let burning = 0;
    for (const i of sim.burning) {
      burning += inView(i) ? 1 : 0;
    }
    this.heardShotsTo = sim.tick;
    return {
      musicians,
      creatures,
      talkers: this.settings.chatter ? talkers : [],
      paused: this.speedIndex === 0 || !this.inPlay,
      night: sim.isNight(),
      rain: weather === 'rain' || weather === 'storm',
      storm: weather === 'storm',
      cold: sim.outdoorTemperature() < 2,
      shots,
      // (The nearest few to the middle of the screen: a work gang of twenty is no louder than four.)
      workers: workers
        .sort((a, b) => a.off - b.off)
        .slice(0, 4)
        .map(({ id, kind, pan }) => ({ id, kind, pan })),
      fire: burning === 0 ? 0 : Math.min(1, 0.3 + burning / 12),
      // (A raid still walking in from the map's edge isn't yet a fight.)
      mood:
        this.inPlay &&
        ((sim.raid?.arrivedTick !== undefined && sim.enemies.some((e) => e.hp > 0 && !e.fleeing)) ||
          this.animalsAttacking())
          ? 'danger'
          : sim.isNight()
            ? 'night'
            : sim.season === 'Winter'
              ? 'winter'
              : 'day',
      speed: SPEEDS[this.speedIndex] || 1,
      wind: windStrength(sim),
    };
  }
  // The last tick whose shots have been heard.
  private heardShotsTo = 0;

  private autosave(): void {
    // headcount, not living(): while the last colonists at home are dead and a party is still away, the
    // colony carries on and is worth saving.
    // A colony whose clock was never started has nothing to keep, and mustn't replace the last
    // colony's autosave.
    if (this.inPlay && this.settings.autosave && this.sim.headcount() > 0 && !this.notStarted && !this.otherTab) {
      this.save('autosave', true);
    }
  }

  // ---- Another tab of the game ----
  // The tab last played in claims the autosave: one left open behind it saved its older day over the newer one's
  // when it was hidden. (Saving to a slot by hand still works in either.)
  private readonly tabId = Math.random().toString(36).slice(2);
  private tabs: BroadcastChannel | null = null;
  private otherTab = false;

  private claimTab(): void {
    this.otherTab = false;
    this.tabs?.postMessage({ playing: this.tabId });
  }

  private listenForTabs(): void {
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }
    this.tabs = new BroadcastChannel('colony-alpha-tabs');
    this.tabs.onmessage = (event: MessageEvent<{ playing?: string }>) => {
      if (event.data?.playing && event.data.playing !== this.tabId && !this.otherTab) {
        this.otherTab = true;
        if (this.inPlay) {
          this.notify('The game is open in another tab: this one stops autosaving, so as not to undo it.');
        }
      }
    };
  }

  // The most recent save made by this version of the game.
  private latestSave(): SaveMeta | null {
    return this.saves.filter((s) => loadableVersion(s.version)).sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
  }

  public async continueLatest(): Promise<boolean> {
    const latest = this.latestSave();
    return latest ? this.load(latest.slot) : false;
  }

  // Back to the title screen; the colony is autosaved first (if autosave is on) so Continue
  // picks it up again.
  // Returns whether the quit went ahead (a failed save keeps the player in their colony).
  public async quitToTitle(): Promise<boolean> {
    const version = this.simVersion;
    if (this.inPlay && this.settings.autosave && this.sim.headcount() > 0 && !this.notStarted) {
      if (!(await this.save('autosave', true))) {
        this.notify('Autosave failed, so the colony is still open. Save to a slot, or turn autosave off.');
        return false;
      }
    }
    // A different colony started while the save was writing: stay with that one.
    if (this.simVersion !== version) {
      return false;
    }
    this.inPlay = false;
    this.publish();
    return true;
  }

  // ---- React store interface ----

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public getState = (): UiState => this.state;

  // Each publish builds the whole interface's state afresh, but keeps the parts that came out the same (see
  // share.ts), and wakes the interface only when something did change: paused, or with the colony at rest,
  // most publishes change nothing. (The hover card has a store of its own, below: the mouse moving over the map
  // redrew every panel.)
  public publish(): void {
    const next = share(this.state, this.buildState());
    if (next !== this.state) {
      this.state = next;
      this.listeners.forEach((listener) => listener());
    }
    this.publishHover();
  }

  // What the mouse is over, for the hover card.
  private hover: HoverView | null = null;
  private readonly hoverListeners = new Set<() => void>();

  public subscribeHover = (listener: () => void): (() => void) => {
    this.hoverListeners.add(listener);
    return () => this.hoverListeners.delete(listener);
  };

  public getHover = (): HoverView | null => this.hover;

  private publishHover(): void {
    const tile = this.hoverTile;
    const who = this.hoverColonist === null ? undefined : this.state.colonists.find((c) => c.id === this.hoverColonist);
    const built: HoverView | null =
      tile === null
        ? null
        : {
            tile: this.describeTile(tile),
            colonist: who ? { name: who.name, color: who.color, mood: who.mood, activity: who.activity } : null,
          };
    const next = share(this.hover, built);
    if (next !== this.hover) {
      this.hover = next;
      this.hoverListeners.forEach((listener) => listener());
    }
  }

  // Fraction of the way to the next tick, for smooth rendering between ticks.
  // (Paused too: the fraction stays where it was, so a walking colonist doesn't snap back to the last whole tick when
  // the clock stops, and forward again when it starts.)
  public get tickFraction(): number {
    return Math.min(1, this.accumulator);
  }

  // An event that will stop the clock (see frame()): the frame's ticks stop there, so a long frame (the tab back
  // from the background, a hitch) doesn't play on for up to a third of an hour past the death or the raid.
  private pausesFor(event: string): boolean {
    switch (event) {
      case 'fire':
      case 'death':
      case 'collapse':
        return this.settings.pauseOnEmergency;
      case 'raid':
      case 'raidNear':
      case 'manhunters':
        return this.settings.pauseOnRaid;
      case 'shipLanded':
        return true;
      default:
        return false;
    }
  }

  // ---- Called every render frame by the Phaser scene ----

  // Whether the clock keeps up with the speed asked: over three seconds, the ticks run against the ticks wanted.
  // Short of 85% (a slow machine at a high speed, a big colony in a raid), `pace` is the speed it's really running
  // at, and the top bar says so: the game slowed itself without a word before.
  public pace: number | null = null;
  private paceWanted = 0;
  private paceRun = 0;
  private paceSince = 0;
  private paceSpeed = 0;
  private measurePace(deltaMs: number, ran: number, stopped: boolean, now: number): void {
    const speed = SPEEDS[this.speedIndex];
    // (A pause, an emergency stop or a hidden tab isn't the machine falling behind: start the count again. So does
    // a new speed: the figure for the old one stayed up, and the next mixed the two.)
    const changed = speed !== this.paceSpeed;
    this.paceSpeed = speed;
    if (speed === 0 || stopped || deltaMs >= 1000 || changed) {
      this.paceWanted = 0;
      this.paceRun = 0;
      this.paceSince = now;
      if ((speed === 0 || changed) && this.pace !== null) {
        this.pace = null;
        this.publish();
      }
      return;
    }
    this.paceWanted += (deltaMs / 1000) * TICKS_PER_SECOND * speed;
    this.paceRun += ran;
    if (now - this.paceSince < PACE_WINDOW_MS) {
      return;
    }
    const share = this.paceWanted > 0 ? this.paceRun / this.paceWanted : 1;
    const pace = share < PACE_SHORT ? Math.round(share * speed * 10) / 10 : null;
    this.paceWanted = 0;
    this.paceRun = 0;
    this.paceSince = now;
    if (pace !== this.pace) {
      this.pace = pace;
      this.publish();
    }
  }

  public frame(): void {
    // Use real elapsed time rather than the renderer's smoothed delta, so the simulation
    // keeps pace on slow frames. Long gaps (a backgrounded tab) are clamped to one second.
    const now = performance.now();
    const deltaMs = Math.min(now - this.lastFrame, 1000);
    this.lastFrame = now;
    this.accumulator += (deltaMs / 1000) * TICKS_PER_SECOND * SPEEDS[this.speedIndex];
    // A time budget for the simulation in one frame: a slow frame at the top speed with a big colony ran every tick
    // owed in one go, the next frame slower still. What's left over is dropped (beyond a few ticks), so the game
    // runs a little slower than asked on a machine that can't keep up, rather than stalling.
    const budget = now + STEP_BUDGET_MS;
    let ran = 0;
    let stopped = false;
    while (this.accumulator >= 1 && SPEEDS[this.speedIndex] > 0) {
      this.sim.step();
      this.accumulator--;
      ran++;
      if (this.sim.events.some((event) => this.pausesFor(event)) || this.sim.headcount() === 0) {
        // The rest of what was owed goes (the fraction stays, for drawing between ticks): kept, it ran on the next
        // frames with the clock stopped, or all at once on resuming.
        this.accumulator %= 1;
        stopped = true;
        break;
      }
      if (performance.now() > budget) {
        this.accumulator = Math.min(this.accumulator, 2);
        break;
      }
    }
    this.measurePace(deltaMs, ran, stopped, now);
    for (const event of this.sim.events.splice(0)) {
      if (event === 'raid' || event === 'manhunters') {
        sound.alert('raid');
      } else if (event === 'death') {
        sound.alert('death');
      } else if (
        event === 'goal' ||
        event === 'concert' ||
        event === 'fire' ||
        event === 'collapse' ||
        event === 'birth'
      ) {
        sound.alert(event);
      } else if (event === 'shipAnswered') {
        sound.alert('goal');
        this.notify('A ship has answered the signal. It lands in two days.');
      } else if (event === 'shipLanded') {
        sound.alert('goal');
        this.setSpeed(0);
      } else if (event === 'gathering') {
        // A funeral gets a sombre note, not a cheerful chime.
        sound.alert(this.sim.gathering?.kind === 'funeral' ? 'death' : 'concert');
      }
      if (event === 'dawn') {
        this.autosave();
      } else if (event === 'fire' && this.settings.pauseOnEmergency) {
        this.setSpeed(0);
        this.notify('Game paused: fire near the colony.');
      } else if (event === 'raidNear' && this.settings.pauseOnRaid) {
        // On a big map the raid was announced hours ago; stop again as it arrives.
        this.setSpeed(0);
        this.notify('Game paused: the raiders are closing in.');
      } else if (event === 'manhunters' && this.settings.pauseOnRaid) {
        this.setSpeed(0);
        // (The great beast by name: "maddened animals" undersold it.)
        const beast = this.sim.animals.find((a) => a.kind === 'greatBeast' && a.manhunter && a.hp > 0);
        this.notify(
          beast
            ? `Game paused: ${animalName(beast)} is coming. Press Q to draft your colonists.`
            : 'Game paused: maddened animals are coming. Press Q to draft your colonists.',
        );
      } else if (event === 'raid' && this.settings.pauseOnRaid) {
        // Give the player a moment to react.
        this.setSpeed(0);
        // A siege camps for most of a day first: drafted that early, colonists go hungry waiting.
        this.notify(
          this.sim.raid?.siege
            ? 'Game paused: a siege party is coming. Break their camp now, or draft (Q) when they march.'
            : 'Game paused. Press Q to draft your colonists.',
        );
      } else if (
        (event === 'death' || event === 'collapse') &&
        this.settings.pauseOnEmergency &&
        this.sim.headcount() > 0
      ) {
        this.setSpeed(0);
        this.notify(event === 'death' ? 'Game paused: a colonist has died.' : 'Game paused: a colonist collapsed.');
      }
    }
    if (this.sim.headcount() === 0 && !this.fallen) {
      this.fallen = true;
      this.setSpeed(0);
    }
    let changed = false;
    if (this.toast && (this.toastTimer -= deltaMs) <= 0) {
      this.toast = null;
      changed = true;
    }
    this.collectNotifications(now, deltaMs);
    if (this.settings.sound) {
      sound.update(this.soundScene());
    }
    this.sinceUiUpdate += deltaMs;
    this.sinceHoverUpdate += deltaMs;
    // Five times a second while the clock runs; paused, nothing moves but what the player does (which publishes
    // at once) and the notices' timers, so once a second is plenty (it rebuilt the whole interface five times a
    // second for nothing).
    const every = this.speedIndex === 0 ? 1000 : 200;
    if (changed || this.sinceUiUpdate >= every) {
      this.sinceUiUpdate = 0;
      this.sinceHoverUpdate = 0;
      this.hoverChanged = false;
      this.publish();
    } else if (this.hoverChanged && this.sinceHoverUpdate >= 80) {
      this.sinceHoverUpdate = 0;
      this.hoverChanged = false;
      this.publishHover();
    }
  }

  // ---- Player actions ----

  public command(cmd: Command): void {
    this.commandCount++;
    const before = this.sim.log[this.sim.log.length - 1];
    const stories = this.sim.storyCount;
    this.sim.apply(cmd);
    if (SPEEDS[this.speedIndex] === 0) {
      this.sim.checkGoalsNow();
    }
    // Dealings with the neighbours say how they went on the spot (the Factions screen is open over the log),
    // unless it's news the notifications show already.
    const said = this.sim.log[this.sim.log.length - 1];
    if (
      said &&
      said !== before &&
      this.sim.storyCount === stories &&
      [
        'gift',
        'tribute',
        'fulfilRequest',
        'hireFighters',
        // Expeditions, ransoms, truces, loans and the rest, and what's done with a prisoner: a refusal ("someone
        // has to stay and mind the colony") would otherwise go to the log behind the open screen.
        'world',
        'release',
        'execute',
      ].includes(cmd.type)
    ) {
      this.notify(said.text);
      return;
    }
    this.publish();
  }

  public setResearch(project: string | null): void {
    this.command({ type: 'research', project });
  }

  public setTool(tool: Tool): void {
    const needs = tool.kind === 'build' ? featureDef(tool.feature).research : undefined;
    if (needs && !this.sim.isResearched(needs)) {
      this.notify(`Needs research: ${researchDef(needs)?.name ?? needs}`);
      return;
    }
    this.tool = tool;
    this.publish();
  }

  // Pauses while a full-screen menu is open, then picks up at the speed the player had.
  public holdPause(): void {
    if (this.heldSpeed === null) {
      this.heldSpeed = this.speedIndex;
      this.setSpeed(0);
    }
  }

  // The pause menu's Resume: the clock runs once the menu closes, even if the game was paused before it opened
  // (by the player, a raid or a load). A new colony still waits for its first orders.
  public resumeAfterHold(): void {
    if (this.heldSpeed === 0 && !this.notStarted) {
      this.heldSpeed = this.resumeSpeed;
    }
  }

  public releasePause(): void {
    if (this.heldSpeed !== null) {
      const speed = this.heldSpeed;
      this.heldSpeed = null;
      this.setSpeed(speed);
    }
  }

  public setSpeed(index: number): void {
    this.speedIndex = index;
    if (index > 0) {
      this.resumeSpeed = index;
      this.notStarted = false;
    }
    this.publish();
  }

  public togglePause(): void {
    this.setSpeed(this.speedIndex === 0 ? this.resumeSpeed : 0);
  }

  public toggleDraft(id: number): void {
    const c = this.sim.colonists[id];
    if (c) {
      if (!c.drafted) {
        this.putToolDown();
      }
      this.command({ type: 'draft', colonist: id, drafted: !c.drafted });
    }
  }

  // Drafting is for orders, not building: a tool still in hand (Bed, picked for the shelter long before) took the
  // tap meant to send a drafted colonist, and put a bed out in the open.
  private putToolDown(): void {
    if (this.tool.kind !== 'select') {
      this.setTool({ kind: 'select' });
    }
  }

  // Drafts every able colonist, or stands everyone down if they're all drafted already.
  private animalsAttacking(): boolean {
    // (Not one that snapped at its tamer: that's left to the tamer, and drafting everyone for it starved them.)
    return this.sim.animals.some((a) => a.hp > 0 && a.revengeOn >= 0 && !a.lashOut);
  }

  public toggleDraftAll(): void {
    // (Not anyone in a mental break: the colony can't draft them, and counting them would keep this drafting
    // everyone again rather than standing them down.)
    // (Nor anyone sick: Q drafted a colonist with a fever out of bed. They can still be drafted on their own; the
    // wounded who can stand are, though, in a fight.)
    const able = this.sim
      .living()
      .filter(
        (c) => !c.health.downed && c.age >= DRAFT_AGE && !this.sim.inMentalBreak(c) && (c.drafted || !c.health.disease),
      );
    // With nothing to fight, anyone drafted is stood down (they don't eat while drafted: two left so after a boar
    // fought back starved for a day with the stores full, and pressing Q drafted everyone else).
    const threat = !!this.sim.raid || this.animalsAttacking();
    const draft = threat ? able.some((c) => !c.drafted) : !this.sim.living().some((c) => c.drafted);
    // Done what the "press Q" toast asked: it can go.
    if (draft && this.toast?.includes('Press Q')) {
      this.toast = null;
    }
    // (Standing down takes in a drafted colonist who has since collapsed: left drafted, they got up and stood
    // about doing nothing.)
    if (draft) {
      this.putToolDown();
    }
    for (const c of draft ? able : this.sim.living().filter((c) => c.drafted)) {
      this.command({ type: 'draft', colonist: c.id, drafted: draft });
    }
  }

  // The Q key: the selected colonist if they can be drafted (or stood down), otherwise everyone. A selection
  // who has died, collapsed or is a child would swallow the key in the middle of a raid.
  public draftKey(): void {
    const c = this.selectedColonist === null ? undefined : this.sim.colonists[this.selectedColonist];
    const can =
      c &&
      !c.health.dead &&
      !c.away &&
      (c.drafted || (!c.health.downed && c.age >= DRAFT_AGE && !this.sim.inMentalBreak(c)));
    if (c && can) {
      this.toggleDraft(c.id);
      // In a fight, with others still free: it was only the one, and the "Press Q" card stayed up as though
      // everyone had been.
      const free = this.sim
        .living()
        .some((o) => o !== c && !o.drafted && !o.health.downed && o.age >= DRAFT_AGE && !this.sim.inMentalBreak(o));
      if (c.drafted && free && (this.sim.raid || this.animalsAttacking())) {
        this.notify(`${c.name} is drafted. For everyone: Draft all, or Esc then Q.`);
      }
    } else {
      this.toggleDraftAll();
    }
  }

  // Right-click with drafted colonists: on a raider, concentrate fire on them (the selected
  // colonist, or everyone drafted if none is selected); elsewhere, send the selected colonist
  // there. Returns false if there was no one to order.
  // `group`: with nobody selected, everyone drafted goes (a right-click; a tap on a phone inspects instead).
  public orderMove(tile: number, group = true): boolean {
    const id = this.selectedColonist;
    const raider = this.sim.enemies.find((e) => e.hp > 0 && e.tile === tile);
    if (raider) {
      const selected = id !== null && this.sim.colonists[id]?.drafted;
      if (!selected && !this.sim.living().some((c) => c.drafted)) {
        return false;
      }
      this.command({ type: 'focus', colonist: selected ? id : -1, enemy: raider.id });
      this.notify(`${selected ? this.sim.colonists[id].name : 'Everyone drafted'} will concentrate on ${raider.name}.`);
      return true;
    }
    if (id !== null && this.sim.colonists[id]?.drafted) {
      this.command({ type: 'move', colonist: id, tile });
      return true;
    }
    // Nobody (drafted) selected: everyone drafted goes, each to a tile of their own round the spot. (It did
    // nothing at all, and placing seven defenders took fourteen clicks.)
    const drafted = this.sim.living().filter((c) => c.drafted && !c.health.downed);
    // A colonist selected who isn't drafted: say how (a right-click did nothing, without a word).
    const chosen = id !== null ? this.sim.colonists[id] : undefined;
    if (group && chosen && !chosen.drafted && !chosen.health.dead && !chosen.away) {
      this.hint(`Draft ${chosen.name} (Q) to send them somewhere.`);
      return true;
    }
    if (!group || drafted.length === 0 || (id !== null && !this.sim.colonists[id]?.drafted)) {
      return false;
    }
    const w = this.sim.world;
    // A wall or an embrasure clicked: the ground beside it, as a single colonist's move does.
    const starts = w.isPassable(tile) ? [tile] : w.neighbors(tile).filter((n) => w.isPassable(n));
    if (starts.length === 0) {
      return false;
    }
    // Only those who can get there (across water, or into a walled pocket, they'd have been sent and gone nowhere,
    // with "everyone is on the way").
    const region = this.sim.regionOf(starts[0]);
    const going = drafted.filter((c) => this.sim.regionOf(c.tile) === region);
    if (going.length === 0) {
      this.notify('None of the drafted colonists can get there from where they are.');
      return true;
    }
    const spots: number[] = [];
    const seen = new Set(starts);
    for (let q = [...starts]; q.length > 0 && spots.length < going.length; ) {
      const next: number[] = [];
      for (const i of q) {
        if (spots.length < going.length) {
          spots.push(i);
        }
        for (const n of w.neighbors(i, false)) {
          if (!seen.has(n) && w.isPassable(n)) {
            seen.add(n);
            next.push(n);
          }
        }
      }
      q = next;
    }
    // The nearest of them to each spot, so nobody crosses the others.
    const left = [...going];
    for (const spot of spots) {
      left.sort((a, b) => w.distance(a.tile, spot) - w.distance(b.tile, spot) || a.id - b.id);
      this.command({ type: 'move', colonist: left.shift()!.id, tile: spot });
    }
    const stuck = drafted.length - going.length;
    this.notify(
      going.length === 1 && stuck === 0
        ? `${going[0].name} is on the way.`
        : stuck === 0
          ? 'Everyone drafted is on the way.'
          : `${going.length} drafted on the way (${stuck} can't get there from where they are).`,
    );
    return true;
  }

  public setRetired(colonist: number, retired: boolean): void {
    this.command({ type: 'retire', colonist, retired });
  }

  public setStance(colonist: number, stance: Stance): void {
    this.command({ type: 'stance', colonist, stance });
  }

  public clearFocus(colonist: number): void {
    this.command({ type: 'focus', colonist, enemy: -1 });
  }

  public selectTile(tile: number | null): void {
    this.selectedTile = tile;
    if (tile !== null) {
      this.selectedColonist = null;
    }
    this.publish();
  }

  public setOverlay(overlay: Overlay): void {
    this.overlay = overlay;
    this.publish();
  }

  // Selects the next living colonist after the current one and centres the view on them.
  public cycleColonist(): void {
    const living = this.sim.living();
    if (living.length === 0) {
      return;
    }
    const at = living.findIndex((c) => c.id === this.selectedColonist);
    this.selectColonist(living[(at + 1) % living.length].id, true);
  }

  // Back to the colony: the camera to the middle of what's been built (or to the colonists, before
  // anything has been).
  public focusHome(): void {
    const home = this.sim.homeTile();
    if (home !== undefined) {
      this.focusRequest = home;
    }
  }

  // Map bookmarks (keys 4 to 9): Shift and the key keeps the middle of the view, the key goes back there.
  public setBookmark(key: number, tile: number): void {
    this.sim.bookmarks[key] = tile;
    this.notify(`Bookmark ${key} set here: press ${key} to come back.`);
  }

  public goToBookmark(key: number): void {
    const tile = this.sim.bookmarks[key];
    if (tile === undefined) {
      this.notify(`No bookmark on ${key} yet: Shift+${key} keeps the middle of the view there.`);
      return;
    }
    this.focusRequest = tile;
  }

  // The latest thing that happened somewhere (I): the newest entry in the story about a place, or about someone
  // who can be found (its card may have gone), or else the first alert that points at something.
  public focusLatest(): void {
    const story = this.sim.storyLog;
    for (let k = story.length - 1; k >= 0; k--) {
      const about = this.showable(story[k].about);
      if (about) {
        this.focusNotification({ id: -1, text: story[k].text, tone: story[k].tone, about });
        return;
      }
    }
    const alert = this.getState().alerts.find((a) => a.colonist !== undefined || a.tile !== undefined);
    if (alert) {
      this.focusAlert(alert);
    } else {
      this.notify('Nothing calls for a look just now.');
    }
  }

  // Takes the camera to whoever or wherever an alert is about (and selects them).
  public focusAlert(alert: Alert): void {
    if (alert.colonist !== undefined) {
      this.selectColonist(alert.colonist, true);
    } else if (alert.tile !== undefined) {
      this.focusRequest = alert.tile;
      this.selectTile(alert.tile);
    }
  }

  // Where a notification's link can still take the camera: someone who has since died, to where they fell; someone
  // who has left (or is away), nowhere, so the card is plain text again (its "Show me" did nothing).
  private showable(about: StoryAbout | undefined): StoryAbout | undefined {
    if (!about || 'tile' in about) {
      return about;
    }
    const c = this.sim.colonists[about.colonist];
    if (!c || c.away) {
      return undefined;
    }
    return c.health.dead ? { tile: c.tile } : about;
  }

  private weatherView(): UiState['weather'] {
    const sim = this.sim;
    const def = weatherDef(sim);
    const strength = windStrength(sim);
    const wind = windWords(strength);
    // (A strong wind on a clear day is worth a word: the turbines turn fast and the rain, when it comes, slants.)
    // (Clear weather's wind tops out a little over half: at 0.6 this never showed.)
    if (!def.icon && strength >= 0.5) {
      return { label: 'Windy', icon: '💨', wind };
    }
    // Rain at about freezing is sleet ("Rain" at -1°C read as a mistake).
    if ((sim.weather.kind === 'rain' || sim.weather.kind === 'storm') && sim.outdoorTemperature() <= SLEET_BELOW) {
      return { label: sim.weather.kind === 'storm' ? 'Sleet storm' : 'Sleet', icon: '🌨', wind };
    }
    return { label: def.label, icon: def.icon, wind };
  }

  // Takes the camera to whoever or wherever a notification is about.
  public focusNotification(n: Notification): void {
    if (!n.about) {
      return;
    }
    if ('tile' in n.about) {
      this.focusRequest = n.about.tile;
      this.selectTile(n.about.tile);
      return;
    }
    const c = this.sim.colonists[n.about.colonist];
    if (c && !c.health.dead && !c.away) {
      this.selectColonist(c.id, true);
    }
  }

  // Picks a tool by its id (goals use this); returns false if it's locked or unknown.
  public selectToolById(id: string): boolean {
    const tool = TOOLS.find((t) => t.id === id);
    if (!tool) {
      return false;
    }
    const before = this.tool;
    this.setTool(tool.tool);
    return this.tool !== before;
  }

  public selectColonist(id: number | null, focus = false): void {
    this.selectedColonist = id;
    if (id !== null) {
      this.selectedTile = null;
    }
    if (id !== null && focus && this.sim.colonists[id].away !== 'gone') {
      this.focusRequest = this.sim.colonists[id].tile;
    }
    this.publish();
  }

  // Hover changes as fast as the mouse moves; the card under it refreshes at most every 80 ms.
  public setHover(tile: number | null, colonist: number | null = null): void {
    if (tile !== this.hoverTile || colonist !== this.hoverColonist) {
      this.hoverTile = tile;
      this.hoverColonist = colonist;
      this.hoverChanged = true;
    }
  }

  private hoverChanged = false;
  private sinceHoverUpdate = 0;

  // Set by the UI while a full-screen menu is open, so game hotkeys don't act behind it.
  public modalOpen = false;

  public newColony(
    seedText: string,
    difficulty: Difficulty = 'standard',
    size = MAP_SIZE,
    biome: Biome = 'temperate',
    map: MapKind = 'valley',
  ): void {
    // Offer the same choices next time.
    this.setSettings({ newDifficulty: difficulty, newMapSize: size, newBiome: biome, newMap: map });
    const trimmed = seedText.trim();
    // A number typed as the seed is used as it is, if it fits the generator's 32 bits; anything else (words, or
    // digits too long to keep exactly) is hashed, so the seed shown is always one that gives this map again.
    const seed =
      trimmed === ''
        ? Math.floor(Math.random() * 1e9)
        : /^\d{1,10}$/.test(trimmed) && Number(trimmed) <= 0xffffffff
          ? Number(trimmed)
          : hashSeed(trimmed);
    this.replaceSim(Simulation.newColony(seed, difficulty, size, { biome, map }));
    this.inPlay = true;
    // The clock waits for the player: there's a deadline (the first nightfall), and reading the goals and
    // getting the first orders down shouldn't eat into it.
    if (this.heldSpeed !== null) {
      this.heldSpeed = 0;
    } else {
      this.setSpeed(0);
    }
    this.notStarted = true;
    this.notify(`New colony founded (seed ${seed}).`);
  }

  public async deleteSave(slot: string): Promise<void> {
    try {
      await deleteSave(slot);
      await this.refreshSaves();
      this.notify(`Deleted ${slotLabel(slot).toLowerCase()}.`);
    } catch (error) {
      console.error(error);
      this.notify('Deleting failed.');
    }
  }

  public dismissNotification(id: number): void {
    this.notifications = this.notifications.filter((n) => n.id !== id);
    this.publish();
  }

  // Turns new story entries into short-lived notification cards.
  private collectNotifications(now: number, deltaMs = 0): void {
    const story = this.sim.storyLog;
    const before = this.notifications.length;
    // Paused, the cards wait too: the clock stopping itself for a death or a raid, the card saying so went on
    // counting down while the player looked to the map, and was gone, with the game waiting on them.
    if (SPEEDS[this.speedIndex] === 0) {
      for (const n of this.notifications) {
        n.expires += deltaMs;
      }
    }
    // The story log is capped, so count entries ever written rather than its length.
    const fresh = Math.min(this.sim.storyCount - this.storySeen, story.length);
    for (const entry of story.slice(story.length - fresh)) {
      this.notifications.push({
        id: this.nextNotification++,
        text: entry.text,
        tone: entry.tone,
        ...(entry.about && { about: entry.about }),
        // Bad news a little longer: rarer, and it's what most wants reading.
        expires: now + this.settings.noticeSeconds * 1000 * (entry.tone === 'danger' ? 1.5 : 1),
      });
    }
    this.storySeen = this.sim.storyCount;
    // Keep at most four cards; the oldest calm ones make way first, so danger is never pushed out.
    this.notifications = this.notifications.filter((n) => n.expires > now);
    while (this.notifications.length > 4) {
      const calm = this.notifications.findIndex((n) => n.tone !== 'danger');
      this.notifications.splice(calm >= 0 ? calm : 0, 1);
    }
    if (this.notifications.length !== before) {
      this.publish();
    }
  }

  private tradeView(): TradeView | null {
    const sim = this.sim;
    const caravan = sim.caravan;
    if (!caravan) {
      return null;
    }
    const price = prices(sim, caravan.faction);
    const silver = itemId('silver');
    const goodwill = goodwillOf(sim, caravan.faction);
    // What the colony's stockpiles hold, in one pass.
    const stock = new Map<number, number>();
    for (const i of sim.world.tilesWith('items')) {
      if (sim.isStockpile(i)) {
        const item = sim.world.itemType[i];
        stock.set(item, (stock.get(item) ?? 0) + sim.world.itemCount[i]);
      }
    }
    return {
      open: tradeOpen(sim),
      leaving: caravan.leaving,
      faction: FACTIONS[caravan.faction].name,
      // (As the Factions screen has it: an ally is "Allied", not just "Neutral" by goodwill.)
      relation: relationOf(sim, caravan.faction),
      goodwill,
      leavesIn: Math.max(0, Math.ceil((caravan.leaveAt - sim.tick) / TICKS_PER_HOUR)),
      silver: stock.get(silver) ?? 0,
      looseSilver: Math.max(0, sim.stockOf(silver) - (stock.get(silver) ?? 0)),
      traderSilver: caravan.silver,
      turnover: caravan.turnover ?? 0,
      goodwillEarned: caravan.goodwillEarned ?? 0,
      theirs: caravan.stock.map((s) => ({
        item: s.item,
        name: itemDef(s.item).name,
        count: s.count,
        price: price.buy(s.item),
      })),
      ours: tradableItems()
        .map((item) => {
          // Sold worst first, each stack by its condition.
          const lots = saleLots(sim, item).map((l) => ({ count: l.count, price: l.price }));
          return { item, name: itemDef(item).name, count: stock.get(item) ?? 0, price: price.sell(item), lots };
        })
        .filter((line) => line.count > 0),
      art: artForSale(sim).map((offer) => ({
        tile: offer.tile,
        name: offer.name,
        title: offer.title,
        byline: `${qualityLabel(offer.quality)} quality, by ${offer.artist}`,
        price: offer.price,
        affordable: offer.price <= caravan.silver,
      })),
    };
  }

  // One deal with the visiting traders.
  public trade(buy: [number, number][], sell: [number, number][]): boolean {
    const error = applyTrade(this.sim, buy, sell);
    this.commandCount++;
    this.notify(error ?? 'Deal done.');
    this.publish();
    return error === null;
  }

  // Returns whether the save was written.
  public async save(slot: string, auto = false): Promise<boolean> {
    const sim = this.sim;
    const version = this.simVersion;
    try {
      // Another colony's autosave isn't lost to this one's: it moves to the earlier slot. (Loading a slot from the
      // title, then leaving, put the loaded colony over the only save of the one played before.)
      if (slot === 'autosave') {
        const last = this.saves.find((s) => s.slot === 'autosave');
        if (last && last.seed !== sim.seed && loadableVersion(last.version)) {
          await copySave('autosave', 'autosave-2');
        }
      }
      // The colony as it is now (what's saved is a copy: play can go on), and what that covers.
      const data = serialize(sim);
      const mark = { version, tick: sim.tick, commands: this.commandCount };
      const meta: SaveMeta = {
        slot,
        day: sim.day,
        hour: Math.floor(sim.hour),
        seed: sim.seed,
        savedAt: Date.now(),
        version: SAVE_VERSION,
        // (Counting anyone away on a trip: they're coming home.)
        colonists: sim.headcount(),
        difficulty: sim.story.difficulty,
        mapSize: sim.world.width,
        biome: sim.biome,
        names: sim
          .living()
          .slice(0, 3)
          .map((c) => c.name),
      };
      // Written in a frame of its own: copying the colony and handing it to the browser's storage in one went over
      // a tenth of a second on a slow phone with a big map. (Not when the page is hidden: no frames come then, and
      // a page being left needs it written now.)
      const order = ++this.savesStarted;
      await afterNextFrame();
      // A save begun after this one has been written already (one when the window lost focus, then another as the
      // page was hidden), or another tab has taken the autosave meanwhile: this older copy isn't written over it.
      if ((this.newestWritten[slot] ?? 0) > order || (auto && this.otherTab)) {
        return true;
      }
      this.newestWritten[slot] = order;
      await writeSave(meta, data);
      if (mark.version === this.simVersion) {
        this.lastSaved = { ...mark, at: Date.now() };
      }
      // Asked once: that the browser keep the saves rather than clear them to make room.
      if (!this.askedToPersist) {
        this.askedToPersist = true;
        void navigator.storage?.persist?.().catch(() => undefined);
      }
      await this.refreshSaves();
      if (!auto) {
        this.notify(`Saved to ${slotLabel(slot).toLowerCase()}.`);
      }
      return true;
    } catch (error) {
      console.error(error);
      // (Said why: "Saving failed." at every dawn told the player nothing they could do about it.)
      this.notify(`${auto ? 'Autosave' : 'Saving'} failed: ${saveProblem(error)}.`);
      return false;
    }
  }

  // Saves in the order they were begun, and the latest begun of those written to each slot.
  private savesStarted = 0;
  private newestWritten: Record<string, number> = {};

  // What was last saved (any slot): the colony, how far on, and the orders given by then.
  private lastSaved = { version: -1, tick: -1, commands: -1, at: 0 };
  private askedToPersist = false;

  // Whether the colony in play has moved on, or had orders, since it was last saved.
  public get unsaved(): boolean {
    const l = this.lastSaved;
    return (
      this.inPlay &&
      !this.notStarted &&
      this.sim.headcount() > 0 &&
      (l.version !== this.simVersion || l.tick !== this.sim.tick || l.commands !== this.commandCount)
    );
  }

  // Orders given since the last save (what leaving the page now would lose, with time ticking on in between saves).
  private get unsavedOrders(): boolean {
    const l = this.lastSaved;
    return this.unsaved && (l.version !== this.simVersion || l.commands !== this.commandCount);
  }

  // Returns whether the save loaded.
  public async load(slot: string): Promise<boolean> {
    const version = this.simVersion;
    try {
      const data = await readSave(slot);
      // The player started or loaded another colony while this was reading: keep that one.
      if (this.simVersion !== version) {
        return false;
      }
      if (!data) {
        this.notify(`Nothing saved in ${slotLabel(slot).toLowerCase()}.`);
        return false;
      }
      if (!loadableVersion(data.version)) {
        this.notify(
          `That save is from ${data.version > SAVE_VERSION ? 'a newer' : 'an older'} version and cannot be loaded.`,
        );
        return false;
      }
      this.takeOver(data);
      // A loaded game waits for the player, as a new one does: it ran on at the old speed, a raid two hours off
      // and all, with the card that had paused it gone.
      if (this.heldSpeed !== null) {
        this.heldSpeed = 0;
      } else {
        this.setSpeed(0);
      }
      this.notify(`Loaded ${slotLabel(slot).toLowerCase()}. Paused: carry on when you're ready.`);
      return true;
    } catch (error) {
      console.error(error);
      this.notify(
        error instanceof DamagedSave
          ? 'That save is damaged and could not be loaded. The colony you had is still here.'
          : `That save could not be loaded: ${saveProblem(error)}.`,
      );
      return false;
    }
  }

  // A save (from a slot or a file) in place of the colony in play, paused. Checked first, and if the game can't
  // run it after all, the colony that was there stays: a damaged save swapped in, then failed, and left the screen
  // frozen on the old colony with every update failing.
  private takeOver(data: SaveData): void {
    const missing = ['weather', 'animals', 'research', 'power', 'story', 'timers', 'layers', 'colonists'].filter(
      (key) => !(data as unknown as Record<string, unknown>)[key],
    );
    if (
      missing.length > 0 ||
      !data.colonists.every((c: { needs?: unknown; health?: unknown }) => c?.needs && c.health)
    ) {
      throw new DamagedSave(`missing ${missing.join(', ') || "colonists' state"}`);
    }
    let next: Simulation;
    try {
      next = deserialize(data);
    } catch (error) {
      throw new DamagedSave(String(error));
    }
    const previous = { sim: this.sim, inPlay: this.inPlay };
    try {
      this.replaceSim(next);
    } catch (error) {
      this.sim = previous.sim;
      this.inPlay = previous.inPlay;
      this.simVersion++;
      this.publish();
      throw new DamagedSave(String(error));
    }
    this.inPlay = true;
    this.lastSaved = { version: this.simVersion, tick: next.tick, commands: this.commandCount, at: Date.now() };
    this.claimTab();
  }

  // ---- Colonies as files ----

  // The colony in play as a file to keep (a backup the browser can't clear, or to move to another machine).
  public exportColony(): { name: string; text: string } {
    const sim = this.sim;
    const text = JSON.stringify(serialize(sim), (_k, v: unknown) =>
      ArrayBuffer.isView(v) ? Array.from(v as Uint8Array) : v,
    );
    return { name: `colony-alpha-${sim.seed}-day-${sim.day}.json`, text };
  }

  // A colony from a file, in place of the one in play. Returns whether it loaded.
  public importColony(text: string): boolean {
    try {
      const data = JSON.parse(text) as SaveData;
      if (!data || typeof data !== 'object' || typeof data.version !== 'number') {
        throw new DamagedSave('not a save');
      }
      if (!loadableVersion(data.version)) {
        this.notify(
          `That file is from ${data.version > SAVE_VERSION ? 'a newer' : 'an older'} version and cannot be loaded.`,
        );
        return false;
      }
      this.takeOver(data);
      if (this.heldSpeed !== null) {
        this.heldSpeed = 0;
      } else {
        this.setSpeed(0);
      }
      this.notify("Loaded the colony from the file. Paused: carry on when you're ready.");
      return true;
    } catch (error) {
      console.error(error);
      this.notify("That file isn't a colony the game can load. The colony you had is still here.");
      return false;
    }
  }

  // "On the mend: over it in about 20 hours" or "At risk: fatal in about 9 hours unless it's tended and they rest".
  // Why nobody will sow or harvest a field tile, if nobody will: no grower at all, or none who can get there.
  private noGrower(i: number): string | null {
    const sim = this.sim;
    const growers = sim.living().filter((c) => c.priorities.growing > 0 && canWork(c, 'growing') && !c.health.downed);
    if (growers.length === 0) {
      return 'nobody has Growing work turned on (Work)';
    }
    return growers.some((c) => sim.regionOf(c.tile) === sim.regionOf(i)) ? null : 'no grower can get to it';
  }

  private diseaseOutlookText(c: Colonist): string {
    const o = diseaseOutlook(this.sim, c);
    if (!o) {
      return '';
    }
    const when = o.hours < 1.5 ? 'within the hour' : `in about ${Math.round(o.hours)} hours`;
    if (o.recovers) {
      return `On the mend: over it ${when}`;
    }
    const untended = c.health.disease!.tendedUntil <= this.sim.tick;
    const up = !c.sleeping && !c.health.downed;
    const unless =
      untended && up
        ? ", unless it's tended and they rest in bed"
        : untended
          ? ", unless it's tended"
          : up
            ? ', unless they rest in bed'
            : '';
    return `At risk: it would kill them ${when}${unless}`;
  }

  // Why they're in bed, and what being hurt does to their work (a colonist laid up by a chill showed only "Resting
  // in bed", and nothing said how much slower the wounded worked).
  private healthNote(c: Colonist): string | null {
    const lines: string[] = [];
    if (needsBedRest(c)) {
      const why = c.health.disease
        ? 'ill'
        : bleedingOf(c) > 0
          ? 'bleeding'
          : `in pain (${Math.round(painOf(c) * 100)}%)`;
      lines.push(`Off work to rest in bed: ${why}`);
    }
    const speed = healthFactor(c);
    if (speed < 0.98) {
      lines.push(`Works at ${Math.round(speed * 100)}% of their pace while it lasts`);
    }
    return lines.length > 0 ? lines.join('. ') : null;
  }

  // What they love doing best, and whether the colony has built anything for it (walks are always to be had). The
  // kinds built are worked out again only when buildings change.
  private pastimes = { world: null as World | null, version: -1, kinds: new Set<JoyKind>() };

  private favouriteOf(c: Colonist): ColonistView['favourite'] {
    const { world } = this.sim;
    if (this.pastimes.world !== world || this.pastimes.version !== world.featureVersion) {
      const kinds = new Set<JoyKind>(['outdoor']);
      for (const def of FEATURES) {
        if (def.joy && !kinds.has(def.joy.kind) && this.sim.countBuilt((f) => f === def.id) > 0) {
          kinds.add(def.joy.kind);
        }
      }
      this.pastimes = { world, version: world.featureVersion, kinds };
    }
    const kind = favouritePastime(c);
    return { label: JOY_KIND_LABELS[kind], missing: !this.pastimes.kinds.has(kind) };
  }

  // The dead don't change, but every one was built over again five times a second, thoughts, skills and all: by a
  // colony's thirtieth year, more of the interface's work than the living. Kept until the colony's makeup changes
  // (a death, a birth, a load: their family and who they knew among the living are part of it).
  private deadViews = new Map<number, ColonistView>();
  private deadViewsFor = '';

  private deadView(c: Colonist): ColonistView | undefined {
    // (The babies too: a dead father's family is meant to show the child born after him, and they're kept apart from
    // the colonists until they walk.)
    const key = `${this.simVersion}|${this.sim.colonists.length}|${this.sim.headcount()}|${this.sim.infants.map((i) => i.id).join(',')}`;
    if (key !== this.deadViewsFor) {
      this.deadViewsFor = key;
      this.deadViews.clear();
    }
    return c.health.dead ? this.deadViews.get(c.id) : undefined;
  }

  private keepDead(c: Colonist, view: ColonistView): ColonistView {
    if (c.health.dead) {
      this.deadViews.set(c.id, view);
    }
    return view;
  }

  private replaceSim(sim: Simulation): void {
    this.sim = sim;
    // (This tab plays it: another left open stops autosaving over it.)
    this.claimTab();
    this.simVersion++;
    this.idleSince.clear();
    this.starvingSince.clear();
    // (A new colony sets it again; a loaded one is under way, whatever was showing before.)
    this.notStarted = false;
    // A colony started after the last one fell shouldn't sit paused: resume at the player's speed,
    // now or (if a menu is holding the pause) when the menu closes.
    if (this.fallen) {
      if (this.heldSpeed !== null) {
        this.heldSpeed = this.resumeSpeed;
      } else {
        this.setSpeed(this.resumeSpeed);
      }
    }
    // Tools and overlays belong to the old colony (its research, its map).
    this.tool = { kind: 'select' };
    this.overlay = 'none';
    this.fallen = false;
    this.selectedColonist = null;
    this.selectedTile = null;
    // The new map may be smaller than the old one.
    this.hoverTile = null;
    this.hoverColonist = null;
    this.accumulator = 0;
    // Home, or someone still about: the first colonist may have died far away long ago.
    this.focusRequest = sim.homeTile() ?? sim.living()[0]?.tile ?? sim.colonists[0].tile;
    // Don't replay a loaded colony's history as notifications.
    this.storySeen = sim.storyCount;
    this.notifications = [];
    this.publish();
  }

  private async refreshSaves(): Promise<void> {
    try {
      this.saves = await listSaves();
      this.savesProblem = null;
      this.publish();
    } catch (error) {
      console.error(error);
      // (Every slot showed "Empty", as if nothing had been saved.)
      this.savesProblem = `The saves can't be read: ${saveProblem(error)}.`;
      this.publish();
    }
  }
  private savesProblem: string | null = null;

  // A message from the interface itself (why a button is off, on a touch screen).
  public hint(text: string): void {
    this.notify(text);
  }

  // From the Prisoners screen: mark a raider lying wounded for capture (as the Capture tool dragged over them
  // does), or look at them. (The screen listed them with no way to act but to find them on the map.)
  public captureCaptive(id: number): void {
    const p = this.sim.captives.find((o) => o.id === id);
    if (p) {
      const x = this.sim.world.xOf(p.tile);
      const y = this.sim.world.yOf(p.tile);
      // (That one: the rest lying on the same tile were taken too.)
      this.command({ type: 'capture', rect: { x0: x, y0: y, x1: x, y1: y }, add: true, captive: id });
    }
  }

  public showCaptive(id: number): void {
    const p = this.sim.captives.find((o) => o.id === id);
    if (p) {
      this.focusRequest = p.tile;
      this.selectTile(p.tile);
    }
  }

  // A Hunt or Tame drag that caught no animals says so (it used to do nothing, without a word, while the colony's
  // food ran down).
  public sayIfNoAnimals(rect: { x0: number; y0: number; x1: number; y1: number }, what: 'hunt' | 'tame'): void {
    const w = this.sim.world;
    const inside = this.sim.animals.some((a) => {
      const x = w.xOf(a.tile);
      const y = w.yOf(a.tile);
      return a.hp > 0 && x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1 && (what === 'hunt' || !a.tame);
    });
    if (!inside) {
      this.notify(
        `No animals there to ${what}. Wild animals roam the whole map: zoom out (or open the map) to find them.`,
      );
    }
  }

  // A screen opened: what the toast said was about the map behind it. (On a phone, a toast shows over a dialog,
  // and an old one, "New colony founded", sat on Settings' buttons.)
  public dropToast(): void {
    if (this.toast) {
      this.toast = null;
      this.publish();
    }
  }

  private notify(text: string): void {
    this.toast = text;
    // Long enough to read: a long one (a siege's instructions, why a button is off) went in two and a half seconds.
    // (As long as the player has the notifications stay: Long gave the cards fourteen seconds, and these, the
    // pauses' reasons among them, the same few.)
    this.toastTimer = Math.min(9000, Math.max(2500, text.length * 60)) * (this.settings.noticeSeconds / 8);
    this.publish();
  }

  // ---- Snapshot for the UI ----

  private buildState(): UiState {
    const sim = this.sim;
    // For the bills, once (they scanned every item on the map, and every building, one bill at a time):
    // the worn clothing waiting to be mended (only worked out if there's a mending bill), and the benches built.
    let wornCount: number | undefined;
    const worn = () =>
      (wornCount ??= [...sim.world.tilesWith('items')].filter(
        (i) => !!itemDef(sim.world.itemType[i]).apparel && sim.world.fresh[i] < MENDABLE,
      ).length);
    const benches = new Set<string>();
    // (Of those, the ones that burn wood and have none: work waits on a hauler, and nothing said so.)
    const cold = new Set<string>();
    const lit = new Set<string>();
    for (const t of sim.buildingTiles()) {
      const def = featureDef(sim.world.feature[t]);
      if (def.workbench) {
        benches.add(def.workbench);
        (def.burns && sim.world.fuel[t] <= 0 ? cold : lit).add(def.workbench);
      }
    }
    lit.forEach((bench) => cold.delete(bench));
    // Materials that buildings still to go up are waiting for: crafters leave them be, and the bill said nothing.
    const home = sim.living()[0]?.tile;
    const promises = new Map<number, number>();
    const promised = (item: number): number => {
      let n = promises.get(item);
      if (n === undefined) {
        n = home === undefined ? 0 : sim.blueprintDemand(item, sim.regionOf(home));
        promises.set(item, n);
      }
      return n;
    };
    const hour = sim.hour;
    const hh = Math.floor(hour);
    const mm = Math.floor((hour - hh) * 60);
    const totals = sim.resourceTotals();
    return {
      season: `${sim.season} ${seasonDay(sim.totalHours)}/${DAYS_PER_SEASON}`,
      year: yearOf(sim.totalHours),
      daysUntilWinter: Math.ceil(daysUntilWinter(sim.totalHours)),
      research: RESEARCH.map((p) => ({
        key: p.key,
        name: p.repeatable && sim.research.further ? `${p.name} (round ${sim.research.further + 1})` : p.name,
        description: p.description,
        cost: researchCost(sim.research, p),
        progress: Math.min(1, (sim.research.progress[p.key] ?? 0) / researchCost(sim.research, p)),
        done: sim.research.done.includes(p.key),
        available: isAvailable(sim.research, p),
        current: sim.research.current === p.key,
        repeatable: !!p.repeatable,
        // (What's still to learn: "Requires Engineering" stayed once it was learned.)
        requires: p.requires.filter((r) => !sim.isResearched(r)).map((r) => researchDef(r)?.name ?? r),
        ...researchNeeds(sim, p),
      })),
      researchBench: sim.countBuilt((f) => featureDef(f).researchStation) > 0,
      lockedTools: Object.fromEntries(
        TOOLS.flatMap((t) => {
          const needs = t.tool.kind === 'build' ? featureDef(t.tool.feature).research : undefined;
          return needs && !sim.isResearched(needs) ? [[t.id, researchDef(needs)?.name ?? needs]] : [];
        }),
      ),
      day: sim.day,
      time: `${String(hh).padStart(2, '0')}:${String(mm - (mm % 10)).padStart(2, '0')}`,
      night: sim.isNight(),
      outdoorTemp: Math.round(sim.outdoorTemperature()),
      speed: this.speedIndex,
      pace: this.pace,
      notStarted: this.notStarted,
      toolId: toolId(this.tool),
      colonists: sim.colonists.map(
        (c) =>
          this.deadView(c) ??
          this.keepDead(c, {
            id: c.id,
            name: c.name,
            color: c.color,
            activity: this.activityOf(c),
            carrying: c.carrying && `${c.carrying.count} ${itemDef(c.carrying.item).name.toLowerCase()}`,
            skills: { ...c.skills },
            needs: { ...c.needs },
            favourite: this.favouriteOf(c),
            recentRecreation: (Object.entries(c.recentJoy) as [JoyKind, number][])
              .filter(([, amount]) => amount >= 0.05)
              .sort((a, b) => b[1] - a[1])
              .map(([kind]) => JOY_KIND_LABELS[kind])
              .join(', '),
            mood: Math.round(c.mood),
            inBreak: sim.inMentalBreak(c),
            thoughts: sim.thoughtsOf(c),
            priorities: { ...c.priorities },
            schedule: [...c.schedule],
            traits: c.traits.map((key) => ({ label: TRAITS[key].label, description: TRAITS[key].description })),
            leader: sim.village.leader === c.id,
            canRetire: !c.health.dead && (c.age >= ELDER || !!c.retired),
            retired: !!c.retired,
            age: Math.floor(c.age),
            stage: c.retired ? 'elder, retired' : stageOf(c.age),
            backstory: (({ title, description }) => ({ title, description }))(backstoryOf(c.backstory)),
            family: this.familyOf(c),
            bleeding: !c.health.dead && bleedingOf(c) > 0,
            sleeping: c.sleeping,
            status: c.health.dead
              ? 'Dead'
              : c.away
                ? 'Away'
                : c.health.downed
                  ? 'Downed'
                  : c.health.disease
                    ? 'Sick'
                    : c.health.injuries.length > 0
                      ? 'Injured'
                      : 'Healthy',
            injuries: c.health.injuries.map((injury) => ({
              label: injury.part ? `${injury.label} (${PART_LABELS[injury.part]})` : injury.label,
              severity: injury.severity,
              tended: injury.tended > 0,
              infected: isInfected(injury),
              heals: c.health.dead ? null : healHours(sim, c, injury),
            })),
            scars: [...scarsOf(c).map((s) => SCAR_LABELS[s.kind]), ...ailmentsOf(c).map((a) => AILMENTS[a].label)],
            bloodLoss: c.health.bloodLoss,
            disease: c.health.disease && {
              label: c.health.disease.label,
              severity: c.health.disease.severity,
              immunity: c.health.disease.immunity,
              tended: c.health.disease.tendedUntil > sim.tick,
              outlook: this.diseaseOutlookText(c),
            },
            healthNote: c.health.dead ? null : this.healthNote(c),
            relations: sim.colonists
              .filter((o) => o !== c && !o.health.dead)
              .map((o) => ({ name: o.name, opinion: Math.round(c.opinions[o.id] ?? 0), label: kinLabel(c, o) }))
              .sort((a, b) => b.opinion - a.opinion),
            drafted: c.drafted,
            dead: c.health.dead,
            skillList: SKILL_KEYS.map((key) => ({
              key,
              label: SKILL_LABELS[key],
              level: c.skills[key],
              passion: c.passions[key],
              progress: c.skills[key] >= MAX_SKILL ? 1 : c.skillXp[key] / xpToNext(c.skills[key]),
            })),
            weapon:
              weaponDef(c.weapon).item !== undefined
                ? `${qualityLabel(c.weaponQuality)} ${weaponDef(c.weapon).name.toLowerCase()}${(c.weaponWear ?? 1) < 1 ? ` (${Math.round((c.weaponWear ?? 1) * 100)}% condition)` : ''}`
                : weaponDef(c.weapon).name,
            armor: c.armor
              ? `${itemDef(c.armor.item).name} (${Math.round(armorOf(c).protection * 100)}%, ${Math.round(c.armor.wear * 100)}% condition)`
              : 'None',
            weaponNote: weaponDef(c.weapon).item !== undefined ? gearSummary(weaponDef(c.weapon).item!) : null,
            armorNote: c.armor ? gearSummary(c.armor.item) : null,
            stance: c.stance,
            focus: sim.enemies.find((e) => e.id === c.focus && e.hp > 0)?.name ?? null,
            tool: c.tool ? `${qualityLabel(c.tool.quality)} tool kit (${Math.round(c.tool.wear * 100)}%)` : 'None',
            apparel: c.apparel
              ? `${qualityLabel(c.apparel.quality)} ${itemDef(c.apparel.item).name.toLowerCase()} (${Math.round(c.apparel.wear * 100)}%)`
              : 'Nothing',
            comfort: ((r) => `${Math.round(r.min)}°C to ${Math.round(r.max)}°C`)(comfortRange(c)),
            conditions: [
              { label: 'Hypothermia', value: c.health.hypothermia },
              { label: 'Heatstroke', value: c.health.heatstroke },
              { label: 'Food poisoning', value: c.health.poisoned / POISONING_HOURS },
            ].filter((condition) => condition.value > 0.02),
          }),
      ),
      selectedColonist: this.selectedColonist,
      resources: totals.map((r) => ({ item: r.item, name: itemDef(r.item).name, stored: r.stored, total: r.total })),
      foodDays: this.foodDays(totals),
      objectives: OBJECTIVES.filter((o) => !o.hidden?.(sim)).map((o) => ({
        id: o.id,
        // (A label that names its research drops it once that's learned: "Dress everyone in a parka (research
        // Tailoring)" went on asking.)
        label: o.label.replace(/ \(research ([^)]+)\)$/, (all, name: string) =>
          RESEARCH.some((r) => r.name.toLowerCase() === name.toLowerCase() && sim.isResearched(r.key)) ? '' : all,
        ),
        phase: o.phase,
        done: !!sim.objectivesDone[o.id],
        failed: sim.objectiveFailed(o.id),
        progress: o.progress?.(sim),
        ...this.goalHelp(o.id),
        underway: !sim.objectivesDone[o.id] && this.goalUnderway(this.goalHelp(o.id).tool),
      })),
      bills: sim.bills.map((bill) => {
        const recipe = RECIPES[bill.recipe];
        // Who could make it. (A bill for fine meals waited for ever with nobody at Cooking 6, and nothing said so:
        // "needs Cooking 6" read the same whether three cooks had it or none did.)
        const work = recipe.bench === 'cooking' || recipe.bench === 'mill' ? 'cooking' : 'crafting';
        const skill = recipe.bench === 'cooking' || recipe.bench === 'mill' ? 'cooking' : 'crafting';
        const able = sim.living().filter((c) => c.priorities[work] > 0 && canWork(c, work));
        const staffing =
          able.length === 0
            ? `nobody on ${work === 'cooking' ? 'Cooking' : 'Crafting'} work`
            : recipe.minSkill > 0 && !able.some((c) => c.skills[skill] >= recipe.minSkill)
              ? `nobody has ${work === 'cooking' ? 'Cooking' : 'Crafting'} ${recipe.minSkill}`
              : null;
        const input = recipe.ingredients.map((ing) => `${ing.count} ${ingredientName(ing)}`).join(' + ');
        const product = itemDef(recipe.product.item);
        const wanted = recipe.mend ? bill.target > 0 : totals[recipe.product.item - 1].total < bill.target;
        return {
          recipe: bill.recipe,
          name: recipe.name,
          product: product.name,
          target: bill.target,
          stock: recipe.mend ? worn() : totals[recipe.product.item - 1].total,
          mend: recipe.mend,
          recipeText: recipe.mend
            ? `${input} → mended`
            : `${input} → ${recipe.product.count} ${product.name.toLowerCase()}${recipe.finer > 0 ? ' (finer work)' : ''}`,
          bench: BENCH_NAMES[recipe.bench],
          hasBench: benches.has(recipe.bench),
          minSkill:
            recipe.minSkill > 0 ? `${recipe.bench === 'cooking' ? 'Cooking' : 'Crafting'} ${recipe.minSkill}` : null,
          locked:
            recipe.research && !sim.isResearched(recipe.research)
              ? (researchDef(recipe.research)?.name ?? recipe.research)
              : null,
          // Single items (bows) step by one; stackable goods by five.
          step: product.stackLimit === 1 ? 1 : 5,
          // (A bill that stalls for want of materials used to say nothing at all.)
          short:
            recipe.ingredients
              // (A mending bill's worn clothes are its stock, shown beside it.)
              .filter((ing) => !ing.worn)
              .map((ing) => {
                const have = totals.reduce((n, t) => n + (matchesIngredient(t.item, ing) ? t.total : 0), 0);
                if (have < ing.count) {
                  return `${ingredientName(ing)} (${have} of ${ing.count})`;
                }
                return ing.item !== undefined && wanted && have - promised(ing.item) < ing.count
                  ? `${ingredientName(ing)} (${have}, kept for building)`
                  : null;
              })
              .find((x) => x) ?? null,
          cold: cold.has(recipe.bench),
          staffing,
        };
      }),
      alerts: this.alertsFor(totals),
      log: sim.log.slice(-20).reverse(),
      story: [...sim.storyLog].reverse(),
      festivals: sim.story.festivals !== false,
      village: this.villageView(),
      // (Any animal turned on someone: a hunted boar fighting back too, not only a maddened pack.)
      animalsAttacking: this.animalsAttacking(),
      raid:
        sim.enemies.length > 0
          ? { faction: FACTIONS[sim.enemies[0].faction].name, remaining: sim.enemies.filter((e) => !e.fleeing).length }
          : null,
      selectedTile: this.selectedTile === null ? null : this.describeTile(this.selectedTile),
      power: {
        hasGrid: sim.power.supply > 0 || sim.power.demand > 0 || sim.power.capacity > 0,
        supply: Math.round(sim.power.supply),
        demand: Math.round(sim.power.demand),
        stored: Math.round(sim.power.stored),
        capacity: sim.power.capacity,
        powered: sim.power.powered,
      },
      overlay: this.overlay,
      saves: this.saves,
      savesProblem: this.savesProblem,
      toast: this.toast,
      fallen: this.fallen,
      ship: sim.departed
        ? 'departed'
        : sim.beacon.landed
          ? 'landed'
          : sim.beacon.answeredAt !== undefined
            ? 'answered'
            : sim.beacon.hours > 0
              ? 'transmitting'
              : 'none',
      beaconHours: sim.beacon.hours,
      legacy: this.legacySummary(),
      settings: this.settings,
      mapSoftened: autoSharpness.slow,
      inPlay: this.inPlay,
      latestSave: this.latestSave(),
      weather: this.weatherView(),
      trade: this.tradeView(),
      captives: this.captivesView(),
      factions: FACTIONS.map((f) => ({
        id: f.id,
        name: f.name,
        description: f.description,
        relation: relationOf(sim, f.id),
        hostile: f.hostile,
        goodwill: goodwillOf(sim, f.id),
        giftGains: f.hostile ? [] : GIFT_SIZES.map((s) => giftGoodwill(sim, f.id, s)),
        peaceDays: Math.max(0, Math.ceil(((sim.diplomacy.peaceUntil[f.id] ?? 0) - sim.tick) / (TICKS_PER_HOUR * 24))),
        truceDays: truceDays(sim, f.id),
        allied: alliance(sim)?.faction === f.id,
      })),
      diplomacy: this.diplomacyView(),
      chronicle: this.chronicleView(),
      history: this.historyView(),
      fires: sim.burning.size,
      stats: {
        raidsRepelled: sim.stats.raidsRepelled,
        kills: sim.stats.kills,
        hunted: sim.stats.hunted,
        tamed: sim.stats.tamed,
        wintersSurvived: sim.stats.wintersSurvived,
        built: sim.stats.built,
      },
      notifications: this.notifications.map(({ id, text, tone, about }) => {
        const where = this.showable(about);
        return { id, text, tone, ...(where && { about: where }) };
      }),
      seed: sim.seed,
      difficulty: sim.story.difficulty,
      mapSize: sim.world.width,
      biome: sim.biome,
    };
  }

  // Problems worth the player's attention right now, most urgent first.
  // Alerts scan the map, so they're worked out once per game tick, not on every mouse move.
  // How many days the food on hand (stored and lying about) feeds everyone, as the top bar shows it.
  private foodDays(totals: ReturnType<Simulation['resourceTotals']>): number {
    const nutrition = totals.reduce((sum, t) => sum + itemDef(t.item).nutrition * t.total, 0);
    return nutrition / (Math.max(1, this.sim.living().length) * DAILY_NUTRITION);
  }

  private alertsFor(totals: ReturnType<Simulation['resourceTotals']>): Alert[] {
    // Orders given while paused change alerts too, so they count as well as ticks.
    // Paused, the exact tick: the clock stopping itself for a raid or a fire mid-way through twenty ticks kept the
    // list from before it, with no word of the raid it had stopped for, until the player did something.
    const tick = SPEEDS[this.speedIndex] === 0 ? this.sim.tick : Math.floor(this.sim.tick / 20);
    const key = `${this.simVersion}:${SPEEDS[this.speedIndex] === 0 ? 'p' : ''}${tick}:${this.commandCount}`;
    if (key !== this.alertsKey) {
      this.alertsKey = key;
      this.alerts = this.buildAlerts(totals);
    }
    return this.alerts;
  }

  private alertsKey = '';
  private commandCount = 0;
  private alerts: Alert[] = [];

  private buildAlerts(totals: ReturnType<Simulation['resourceTotals']>): Alert[] {
    const sim = this.sim;
    const w = sim.world;
    const alerts: Alert[] = [];
    // Nobody left, at home or away: nothing to ask of anyone. (Behind the fallen colony's summary, it still said to
    // pick a research project, build a stockpile out by the far items and weave cloth for the blueprints.)
    if (sim.headcount() === 0) {
      return alerts;
    }
    const raiders = sim.enemies.filter((e) => !e.fleeing).length;
    // The signal beacon and its ship.
    const beacon = beaconTile(sim);
    if (sim.departed) {
      // The story is over: nothing more to say about the beacon.
    } else if (sim.beacon.landed) {
      alerts.push({
        text: 'The ship is waiting beside the beacon: board it, or stay (Ship, on the top bar)',
        // (Not calm: it waits only so long, and a calm alert sorted under "more".)
        tone: 'warn',
        tile: beacon,
      });
    } else if (sim.beacon.answeredAt !== undefined && sim.beacon.landsAt !== undefined) {
      const hours = Math.max(0, Math.ceil((sim.beacon.landsAt - sim.tick) / TICKS_PER_HOUR));
      alerts.push({
        text: `A ship is coming: it lands in ${hours} ${hours === 1 ? 'hour' : 'hours'}`,
        tone: 'calm',
        tile: beacon,
      });
    } else if (beacon !== undefined && !sim.power.powered) {
      alerts.push({ text: 'The signal beacon has no power: it isn’t transmitting', tone: 'warn', tile: beacon });
    } else if (beacon !== undefined && sim.beacon.hours > 0) {
      alerts.push({
        text: `Signal beacon transmitting: ${sim.beacon.hours}/${TRANSMIT_HOURS} hours. Raiders may be drawn to it.`,
        tone: 'calm',
        tile: beacon,
      });
    }
    const gathering = sim.gatheringNotice();
    if (gathering) {
      // Good news, except a funeral.
      const tone = sim.gathering?.kind === 'funeral' ? 'warn' : 'calm';
      alerts.push({ text: gathering, tone, tile: sim.gathering?.tile });
    }
    if (sim.caravan && tradeOpen(sim)) {
      const hours = Math.max(0, Math.ceil((sim.caravan.leaveAt - sim.tick) / TICKS_PER_HOUR));
      alerts.push({
        text: `Traders are visiting for ${hours} more ${hours === 1 ? 'hour' : 'hours'}: open Trade in the top bar.`,
        screen: 'trade',
        tone: 'warn',
      });
    }
    if (sim.burning.size > 0) {
      const n = sim.burning.size;
      alerts.push({
        text: `Fire! ${n} tile${n > 1 ? 's' : ''} burning: colonists with Haul or Construct work fight fires near home`,
        tone: 'danger',
        tile: sim.burning.values().next().value,
      });
    }
    const siege = besieging(sim);
    if (raiders > 0 && siege) {
      const hours = Math.max(1, Math.ceil((siege.attackAt - sim.tick) / TICKS_PER_HOUR));
      alerts.push({
        text: `Siege: ${raiders} raider${raiders > 1 ? 's' : ''} camped nearby, attacking in about ${hours}h. Break the camp, or fortify and wait.`,
        tone: 'danger',
        tile: siege.camp,
        threat: true,
      });
    } else if (raiders > 0) {
      // Still on the way (or gathering at the edge of a small map): when to expect them.
      const raid = sim.raid;
      const coming =
        raid && raid.arrivedTick === undefined && raid.contactAt !== undefined && raid.contactAt > sim.tick
          ? `${raid.musterUntil !== undefined ? ', gathering at the edge' : ', on their way'}: here ${inAbout(raid.contactAt - sim.tick)}`
          : '';
      alerts.push({
        // (Once everyone who can fight is drafted, it stops telling the player to draft them.)
        text: `${sim.raid?.thieves ? `Thieves: ${raiders}` : `Raid: ${raiders} raider${raiders > 1 ? 's' : ''}`} from ${FACTIONS[sim.enemies[0].faction].name}${coming}. ${
          sim.living().some((c) => !c.drafted && !c.health.downed && c.age >= DRAFT_AGE && !sim.inMentalBreak(c))
            ? 'Draft with Q.'
            : 'Everyone who can fight is drafted.'
        }`,
        tone: 'danger',
        tile: sim.enemies.find((e) => !e.fleeing)?.tile,
        threat: true,
      });
    }
    // Thieves running off with the goods: there's still time to bring one down (they dropped out of the alerts as
    // they ran, the moment they were worth chasing).
    const runners = sim.enemies.filter((e) => e.thief && e.loot && e.hp > 0);
    if (runners.length > 0) {
      const loot = runners.reduce((n, e) => n + e.loot!.count * itemDef(e.loot!.item).value, 0);
      alerts.push({
        text: `Thieves are running off with about ${Math.round(loot)} silver's worth: bring them down before they reach the edge (Q)`,
        tone: 'danger',
        tile: runners[0].tile,
        threat: true,
      });
    }
    // An obsessed artist's vision: what it still needs, and how long is left.
    const ob = sim.obsession;
    const artist = ob ? sim.colonists[ob.colonist] : undefined;
    if (ob && artist && !artist.health.dead && w.blueprint[ob.tile] === LEGEND) {
      const cost = featureDef(LEGEND).build!.cost;
      const missing = cost
        .map((k, line) => ({
          item: k.item,
          need: k.count - w.deliveredAt(ob.tile, line),
          have: this.availableStock(k.item),
        }))
        .filter((m) => m.need > 0 && m.have < m.need)
        .map((m) => `${m.need - m.have} ${itemDef(m.item).name.toLowerCase()}`);
      const days = Math.max(0, (ob.deadline - sim.tick) / (TICKS_PER_HOUR * 24));
      const left = days < 1 ? 'less than a day' : Math.floor(days) === 1 ? '1 day' : `${Math.floor(days)} days`;
      alerts.push({
        text:
          `${artist.name} is obsessed with a vision (${left} left)` +
          (missing.length > 0 ? `: still short of ${missing.join(', ')}` : ': everything is there'),
        tone: missing.length > 0 && days < 2 ? 'danger' : 'warn',
        tile: ob.tile,
      });
    }
    // Wounded raiders worth taking in, while there's time.
    const lying = sim.captives.filter((p) => p.state === 'downed');
    if (lying.length > 0 && raiders === 0) {
      const marked = lying.filter((p) => p.capture);
      const hasBed = sim.countBuilt((f) => featureDef(f).key === 'prisonerBed') > 0;
      const hasWarden = sim.living().some((c) => c.priorities.warden > 0 && !c.health.downed);
      alerts.push({
        text:
          marked.length === 0
            ? `${lying.length} raider${lying.length > 1 ? 's lie' : ' lies'} wounded: drag Capture over them to take them prisoner`
            : !hasBed
              ? 'Build a prisoner bed (Security) so captives can be brought in'
              : !hasWarden
                ? 'Nobody does Warden work: give someone Warden priority to bring captives in'
                : `${marked.length} wounded raider${marked.length > 1 ? 's' : ''} to be brought in`,
        tone: marked.length > 0 && hasBed && hasWarden ? 'calm' : 'warn',
        tile: (marked[0] ?? lying[0]).tile,
      });
    }
    for (const p of sim.captives) {
      if (p.state === 'prisoner' && p.hungryHours > 0) {
        alerts.push({ text: `The prisoner ${p.name} is starving`, tone: 'danger', tile: p.tile });
      }
    }
    // Someone needs a doctor, and nobody on their feet does Doctor work (non-doctors never tend: the only doctor lay
    // untended for 58 hours, with nothing said).
    const needDoctor = sim.living().filter((c) => needsTending(sim, c));
    const doctors = sim
      .living()
      .filter((d) => !d.health.downed && d.priorities.doctor > 0 && d.age >= DRAFT_AGE && !sim.inMentalBreak(d));
    if (needDoctor.length > 0 && doctors.length === 0) {
      alerts.push({
        text: `Nobody is on Doctor work to tend ${needDoctor[0].name}${needDoctor.length > 1 ? ` and ${needDoctor.length - 1} more` : ''}: set someone to Doctor`,
        tone: 'danger',
        screen: 'work',
      });
    }
    for (const c of sim.living()) {
      if (c.health.downed) {
        alerts.push({ text: `${c.name} has collapsed and needs a doctor`, tone: 'danger', colonist: c.id });
      } else if (bleedingOf(c) > 0) {
        alerts.push({ text: `${c.name} is bleeding`, tone: 'danger', colonist: c.id });
      } else if (c.health.injuries.some(isInfected)) {
        alerts.push({
          text: `${c.name} has an infected wound: a doctor should treat it, with herbal medicine if there's any`,
          tone: 'danger',
          colonist: c.id,
        });
      }
      const disease = c.health.disease;
      if (disease) {
        // How it's going, in words, and red only when it could kill within the day. ("Severity 5%, immunity 0%",
        // in red, for every illness from its first hour: two in eight hundred were fatal, and the numbers said
        // nothing of which.)
        const outlook = diseaseOutlook(sim, c);
        const text = this.diseaseOutlookText(c);
        alerts.push({
          text: `${c.name} has ${disease.label.toLowerCase()}${text ? `: ${text.charAt(0).toLowerCase()}${text.slice(1).replace(':', ',')}` : ''}`,
          tone: outlook && !outlook.recovers ? (outlook.hours < 24 ? 'danger' : 'warn') : 'calm',
          colonist: c.id,
        });
      }
    }
    for (const a of sim.animals) {
      // A manhunter pack has its own alert.
      const victim = a.revengeOn >= 0 && !a.manhunter ? sim.colonists[a.revengeOn] : undefined;
      if (victim && !victim.health.dead) {
        alerts.push({
          text: `${animalCalled(a).replace(/^a /, 'A ')} is attacking ${victim.name}`,
          tone: 'danger',
          colonist: victim.id,
        });
      }
    }
    // (Wounds and sickness: medicine does nothing for the cold.)
    // (Only for wounds medicine would help: it does nothing for an illness or a bruise, and the alert came up for
    // a fever, or a bruise already seen to, sending players to grow healroot that went on scratches.)
    const hurt = sim.living().some((c) => c.health.injuries.some(worthMedicine));
    if (hurt && sim.stockOf(itemId('herbalMedicine')) === 0) {
      alerts.push({ text: 'No medicine: grow healroot for better treatment', tone: 'warn', tool: 'growHealroot' });
    }
    // Fires gone out for want of wood.
    const cold = sim
      .buildingTiles()
      .filter((i) => featureDef(w.feature[i]).burns && featureDef(w.feature[i]).heater > 0 && w.fuel[i] <= 0);
    // Burning through the woodpile: warn while there's still time to chop more.
    // Fires that burn all the time (a kiln or smelter only burns while it's worked, a bath while it's used).
    const burning = sim.buildingTiles().filter((i) => {
      const def = featureDef(w.feature[i]);
      return def.burns && !def.workbench && !def.joy && w.fuel[i] > 0;
    });
    const perDay = burning.reduce((sum, i) => sum + featureDef(w.feature[i]).burns!.perDay, 0);
    let woodLow = -1;
    if (cold.length === 0 && perDay > 0 && this.availableStock(itemId('wood')) < perDay * 3) {
      woodLow = alerts.length;
      alerts.push({
        text: `Wood is running low: the fires burn about ${Math.round(perDay)} a day. Chop trees (C)`,
        tool: 'chop',
        tone: sim.season === 'Winter' || daysUntilWinter(sim.totalHours) < 4 ? 'danger' : 'warn',
      });
    }
    if (cold.length > 0) {
      const wood = this.availableStock(itemId('wood'));
      alerts.push({
        text:
          wood === 0
            ? `${cold.length} fire${cold.length > 1 ? 's have' : ' has'} gone out and there's no wood: chop trees (C)`
            : `${cold.length} fire${cold.length > 1 ? 's have' : ' has'} gone out: colonists with Haul work bring wood`,
        tone: sim.season === 'Winter' || sim.outdoorTemperature() < 5 ? 'danger' : 'warn',
        tile: cold[0],
      });
    }
    // A quarrel, an envoy or an ally's call for help waits on an answer from the Factions screen, and costs
    // goodwill (or the alliance) if it goes unanswered: an alert for as long as it's open, not only a passing card.
    const dueIn = (until: number) => {
      const hours = Math.max(0, Math.ceil((until - sim.tick) / TICKS_PER_HOUR));
      return { hours, left: timeLeft(hours) };
    };
    const { dispute, envoy, call } = sim.diplomacy;
    if (call) {
      const { hours, left } = dueIn(call.until);
      alerts.push({
        text: `${FACTIONS[call.faction].name}, your allies, ask for help (${left} left): lend a colonist or send ${quantity(call.item, call.count)} (Factions)`,
        screen: 'factions',
        tone: hours <= 24 ? 'danger' : 'warn',
      });
    }
    if (dispute) {
      const { hours, left } = dueIn(dispute.until);
      alerts.push({
        text: `${FACTIONS[dispute.a].name} and ${FACTIONS[dispute.b].name} are quarrelling and want your backing (${left} left): pick a side (Factions)`,
        screen: 'factions',
        tone: hours <= 24 ? 'warn' : 'calm',
      });
    }
    if (envoy) {
      const { hours, left } = dueIn(envoy.until);
      alerts.push({
        text: `An envoy from ${FACTIONS[envoy.faction].name} offers an alliance (${left} left): accept or send them home (Factions)`,
        screen: 'factions',
        tone: hours <= 24 ? 'warn' : 'calm',
        tile: envoy.visitor?.tile,
      });
    }
    const request = sim.diplomacy.request;
    if (request) {
      const hours = Math.max(0, Math.ceil((request.until - sim.tick) / TICKS_PER_HOUR));
      const left = timeLeft(hours);
      const quarry = request.kind === 'hunt' ? sim.animals.find((a) => a.id === request.quarry) : undefined;
      alerts.push({
        text:
          request.kind === 'hunt'
            ? `${FACTIONS[request.faction].name} ask: hunt the great boar (${left} left). ${
                // (Marked, it went on saying "drag Hunt over it", fighting back too.)
                quarry?.revengeOn !== undefined && quarry.revengeOn >= 0
                  ? "It's fighting back: draft colonists (Q)"
                  : quarry?.hunted
                    ? 'Marked: the hunters are after it'
                    : 'Drag Hunt over it'
              }`
            : `${FACTIONS[request.faction].name} ask for ${quantity(request.item, request.count)} (${colonyStock(sim, request.item)} stored, ${left} left): send it (Factions)`,
        tone: hours <= 24 ? 'warn' : 'calm',
        tile: quarry?.tile,
        screen: request.kind === 'hunt' ? undefined : 'factions',
      });
    }
    // Firewood: say so before the fires go out, not after.
    const burn = sim.firewoodPerDay();
    const wood = sim.stockOf(itemId('wood'));
    const winterNear = sim.season === 'Winter' || daysUntilWinter(sim.totalHours) <= 6;
    if (burn > 0 && winterNear && wood < burn * 4) {
      const trees = sim.countFeature((f) => featureDef(f).key === 'tree');
      const days = Math.floor(wood / burn);
      // This says it better than "wood is running low": not both.
      if (woodLow >= 0) {
        alerts.splice(woodLow, 1);
      }
      alerts.push({
        text: `Firewood running low: ${wood} wood, ${days < 1 ? 'under a day' : `about ${days} day${days > 1 ? 's' : ''}`} of fires. ${trees < 20 ? 'Few trees are left: grow poplars (Zones)' : 'Chop trees (C)'}`,
        tool: trees < 20 ? 'growPoplars' : 'chop',
        tone: days < 2 ? 'danger' : 'warn',
      });
    }
    if (sim.woodForFiresOnly() && sim.countBuilt((f) => !!featureDef(f).power?.fuel) > 0) {
      alerts.push({ text: 'Wood is short: the generators go without, to keep the fires lit', tone: 'warn' });
    }
    const untilWinter = daysUntilWinter(sim.totalHours);
    // Winter kills a colony with nowhere warm to go: say so plainly, before and during.
    // A room whose fire has merely gone out counts: the fire alert says to bring wood.
    const warmRoom =
      sim.allRooms().some((r) => r.enclosed && r.heaters > 0) ||
      cold.some((i) => {
        const room = sim.roomAt(i);
        return !!room && room.enclosed;
      });
    const shelterless = !warmRoom && sim.living().length > 0;
    if (shelterless && (sim.season === 'Winter' || (untilWinter > 0 && untilWinter <= 6))) {
      alerts.push({
        text:
          sim.season === 'Winter'
            ? 'Nowhere warm to shelter: build an enclosed room with a campfire before the colonists freeze'
            : `Winter in ${Math.ceil(untilWinter)} day${untilWinter > 1 ? 's' : ''} and nowhere warm to shelter: build an enclosed room with a campfire`,
        tone: 'danger',
        tool: 'campfire',
      });
    } else if (untilWinter > 0 && untilWinter <= 5) {
      // What's stored against the winter, when nothing grows outdoors: "stock food" said nothing of how much, and
      // a colony with a day's food in store read it the same as one with a month's.
      const stored = this.foodDays(totals);
      const when = `Winter in ${Math.ceil(untilWinter)} day${untilWinter > 1 ? 's' : ''}`;
      const short = stored < DAYS_PER_SEASON;
      // Enough put by: only in its last two days (five days before every winter, it was up a fifth of the year to
      // say all was well).
      if (short || untilWinter <= 2)
        alerts.push({
          text: short
            ? `${when}, and ${stored < 0.1 ? 'no' : `${stored.toFixed(1)} days'`} food stored for its ${DAYS_PER_SEASON} days (nothing grows outdoors): harvest, hunt, fish and forage`
            : `${when}: ${Math.floor(stored)} days of food stored for its ${DAYS_PER_SEASON}. Bring in the harvest`,
          tone: short ? 'warn' : 'calm',
        });
    }
    const researching = sim.research.current !== null;
    if (
      !researching &&
      sim.countBuilt((f) => featureDef(f).researchStation) > 0 &&
      availableProjects(sim.research).some((p) => !p.repeatable)
    ) {
      alerts.push({ text: 'No research project selected', tone: 'warn', screen: 'research' });
    }
    // The current project waiting on a building, or on materials to finish.
    const studying = sim.research.current ? researchDef(sim.research.current) : undefined;
    if (studying && !sim.isResearched(studying.key)) {
      const { held } = researchNeeds(sim, studying);
      if (held) {
        alerts.push({ text: `${studying.name}: ${held}`, tone: 'warn', screen: 'research' });
      }
    }
    if (coldSnapOn(sim)) {
      // (How long, as the heat wave says.)
      const hours = Math.max(1, Math.ceil(((sim.story.coldSnapUntil ?? 0) - sim.tick) / TICKS_PER_HOUR));
      const forHours = `Cold snap for ${hours} more ${hours === 1 ? 'hour' : 'hours'}`;
      // With nowhere warm, a spring or early autumn snap freezes a colony in a night, and "keep them indoors" said
      // nothing of there being no indoors: the same plain word as winter's. (In or near winter, that one says it.)
      const winterSaysIt = sim.season === 'Winter' || (untilWinter > 0 && untilWinter <= 6);
      alerts.push(
        shelterless && !winterSaysIt
          ? {
              text: `${forHours} and nowhere warm to shelter: build an enclosed room with a campfire before the colonists freeze`,
              tone: 'danger',
              tool: 'campfire',
            }
          : { text: `${forHours}: keep colonists warm indoors`, tone: 'warn' },
      );
    }
    if (heatWaveOn(sim)) {
      const hours = Math.ceil(((sim.story.heatWaveUntil ?? 0) - sim.tick) / TICKS_PER_HOUR);
      alerts.push({
        text: `Heat wave for ${hours} more ${hours === 1 ? 'hour' : 'hours'}: keep colonists cool indoors`,
        tone: 'warn',
      });
    }
    // Colonists wading the fords and soaked for it, with no bridge yet: say what keeps their feet dry (an island
    // colony's lot, every trip to the mainland).
    // (Not where a bridge stands or is planned by the fords they waded: measured from where they stood afterwards,
    // home by then, one ordered far off at the ford was asked for again, and one across a pond by the hut hid it.)
    const soaked = sim.living().filter((c) => c.thoughts.some((t) => t.key === 'soaked'));
    if (soaked.length >= Math.max(2, Math.ceil(sim.living().length / 2))) {
      const w = sim.world;
      const bridgeBy = (ford: number) => {
        const x = w.xOf(ford);
        const y = w.yOf(ford);
        for (let dy = -FORD_BRIDGED; dy <= FORD_BRIDGED; dy++) {
          for (let dx = -FORD_BRIDGED; dx <= FORD_BRIDGED; dx++) {
            if (w.inBounds(x + dx, y + dy)) {
              const i = w.idx(x + dx, y + dy);
              const f = w.feature[i];
              const b = w.blueprint[i];
              if ((f !== NONE && featureDef(f).bridge) || (b !== NONE && featureDef(b).bridge)) {
                return true;
              }
            }
          }
        }
        return false;
      };
      if (sim.recentFords().some((ford) => !bridgeBy(ford))) {
        alerts.push({
          text: 'Colonists keep wading the fords and getting soaked: a bridge (8 wood a tile) keeps them dry, and is quicker',
          // (A warning, not news: on an island every unbridged ford a colony used doubled its mental breaks.)
          tone: 'warn',
          tool: 'bridge',
        });
      }
    }
    // Someone carried off by raiders: the days left to get them back, and how.
    for (const t of takenList(sim)) {
      const days = Math.max(1, Math.ceil((t.until - sim.tick) / (TICKS_PER_HOUR * 24)));
      const swap = sim.captives.some((p) => p.faction === t.faction && p.state === 'prisoner');
      const cost = buyBackCost(sim, t);
      // Silver lying about (a ransom paid for a prisoner is dropped at home) doesn't count until it's stored.
      const stored = colonyStock(sim, itemId('silver'));
      const loose = sim.stockOf(itemId('silver')) - stored;
      const short = stored < cost && stored + loose >= cost ? `; ${loose} silver lies about, to haul into storage` : '';
      alerts.push({
        text: `${sim.colonists[t.colonist].name} is held by ${FACTIONS[t.faction].name}: ${days} day${days === 1 ? '' : 's'} to buy them back (${cost} silver${short})${swap ? ' or exchange a prisoner' : ''}`,
        tone: 'danger',
        screen: 'factions',
      });
    }
    if (eclipseOn(sim) && sim.countBuilt((f) => !!featureDef(f).power?.solar) > 0) {
      alerts.push({ text: 'Eclipse: solar panels are dark until the sun comes back', tone: 'warn' });
    }
    const manhunters = sim.animals.filter((a) => a.manhunter && a.hp > 0 && a.revengeOn >= 0);
    if (manhunters.length > 0) {
      alerts.push({
        text: manhunters.some((a) => a.kind === 'greatBeast')
          ? `${animalName(manhunters.find((a) => a.kind === 'greatBeast')!)} is attacking the colony: draft everyone and bring it down (Q)`
          : manhunters.every((a) => a.kind === 'crawler')
            ? `${manhunters.length} cave crawler${manhunters.length > 1 ? 's are' : ' is'} hunting colonists: draft and fight (Q)`
            : `${manhunters.length} maddened animal${manhunters.length > 1 ? 's are' : ' is'} hunting colonists: draft and fight (Q)`,
        tone: 'danger',
        tile: manhunters[0].tile,
        threat: true,
      });
    } else {
      // On the way (or gathering at the edge): something to tap to find them while there's time to get ready.
      const coming = sim.animals.filter((a) => a.manhunter && a.hp > 0);
      if (coming.length > 0) {
        const due = coming.find((a) => a.musterUntil !== undefined && a.musterUntil > sim.tick)?.musterUntil;
        alerts.push({
          text: `${coming.length} maddened animal${coming.length > 1 ? 's are' : ' is'} coming${
            due !== undefined ? `, gathering at the edge (${inAbout(due - sim.tick)})` : ''
          }: draft colonists somewhere they can fight (Q)`,
          tone: 'warn',
          tile: coming[0].tile,
          threat: true,
        });
      }
    }
    // Cold indoors: a warm room is the only answer, and this one isn't warm enough. Said as soon as it's
    // colder than their clothes can take, not once they're dying of it.
    const coldInside = sim
      .living()
      .filter(
        (c) => c.health.hypothermia > 0.05 && sim.isIndoors(c.tile) && sim.temperatureAt(c.tile) < comfortRange(c).min,
      );
    if (coldInside.length > 0) {
      const room = sim.roomAt(coldInside[0].tile);
      alerts.push({
        text: `It's ${Math.round(sim.temperatureAt(coldInside[0].tile))}°C in the ${room?.role.toLowerCase() ?? 'room'} and colonists are getting dangerously cold: add a campfire or a hearth, or make parkas`,
        tone: 'danger',
        colonist: coldInside[0].id,
      });
    }
    // Clothes wear out and fall apart: once, in the log ("Bryn's tunic fell apart"), and then nothing. A colony gone
    // naked by its fourth winter froze to the last colonist beside its fires. Said while it matters: in the cold, or
    // with winter close (in a summer heat, nothing to wear is no hardship).
    const naked = sim.living().filter((c) => !c.apparel);
    if (
      naked.length > 0 &&
      (sim.season === 'Winter' || (untilWinter > 0 && untilWinter <= 6) || sim.outdoorTemperature() < COMFORT_MIN)
    ) {
      const who =
        naked.length === 1
          ? `${naked[0].name} has`
          : naked.length === 2
            ? `${naked[0].name} and ${naked[1].name} have`
            : `${naked[0].name} and ${naked.length - 1} others have`;
      const tailoring = sim.isResearched('tailoring');
      const bench = sim.countBuilt((f) => featureDef(f).workbench === 'crafting') > 0;
      alerts.push({
        text: `${who} nothing to wear against the cold: ${
          !tailoring
            ? 'research Tailoring to make tunics and parkas'
            : !bench
              ? 'build a crafting bench to make tunics and parkas'
              : 'make tunics or parkas (Production)'
        }`,
        tone: 'danger',
        colonist: naked[0].id,
        ...(!tailoring
          ? { screen: 'research' as const }
          : !bench
            ? { tool: 'craftingBench' }
            : { screen: 'production' as const }),
      });
    }
    // The hungry, and the unhappy, each said once for all of them (one line each, "Pell is starving", "Wren is
    // starving"..., filled the three alerts that show and pushed out the one that said why: out of food).
    const starving: Colonist[] = [];
    const unhappy: Colonist[] = [];
    for (const c of sim.living()) {
      if (c.needs.food > 0) {
        this.starvingSince.delete(c.id);
      }
      if (sim.inMentalBreak(c)) {
        alerts.push({ text: `${c.name} is having a mental break`, tone: 'danger', colonist: c.id });
      } else if (c.health.hypothermia > 0.4 || c.health.heatstroke > 0.4) {
        const what = c.health.hypothermia > c.health.heatstroke ? 'hypothermia' : 'heatstroke';
        alerts.push({
          text: `${c.name} has ${what}: get them somewhere ${what === 'hypothermia' ? 'warm' : 'cool'}`,
          tone: 'danger',
          colonist: c.id,
        });
      } else if (c.needs.food <= 0 && c.drafted) {
        // (Drafted, they don't eat: nothing said so. Select them first: in a fight, Q with nobody selected drafts
        // the rest.)
        alerts.push({
          text: `${c.name} is starving, drafted: select them and stand them down (Q) to eat`,
          tone: 'danger',
          colonist: c.id,
        });
      } else if (c.needs.food <= 0) {
        // Said once they've gone an hour without: until then nearly all are on their way to eat ("Gale is
        // starving" came and went within the hour seven times in ten). With no food at all, "Out of food" says it.
        const since = this.starvingSince.get(c.id) ?? sim.tick;
        this.starvingSince.set(c.id, since);
        if (sim.tick - since >= TICKS_PER_HOUR) {
          starving.push(c);
        }
      } else if (c.mood < 25) {
        unhappy.push(c);
      }
    }
    if (starving.length > 0) {
      alerts.push({
        text:
          starving.length === 1
            ? `${starving[0].name} is starving`
            : `${starving.length} colonists are starving: ${listNames(starving.map((c) => c.name))}`,
        tone: 'danger',
        colonist: starving[0].id,
      });
    }
    if (unhappy.length > 0) {
      alerts.push({
        text:
          unhappy.length === 1
            ? `${unhappy[0].name} is unhappy (mood ${Math.round(unhappy[0].mood)})`
            : `${unhappy.length} colonists are unhappy: ${listNames(unhappy.map((c) => c.name))}`,
        tone: 'warn',
        colonist: unhappy[0].id,
      });
    }
    const shut = this.roomShut();
    if (!sim.hasShelter() && sim.hour >= 16 && sim.hour < NIGHT_START) {
      const left = Math.ceil(NIGHT_START - sim.hour);
      const walls = [...w.tilesWith('blueprints')].filter((i) => featureDef(w.blueprint[i]).blocksRoom).length;
      alerts.push({
        text: `No shelter yet, and night falls in ${left}h${
          walls > 0
            ? ` (${walls} ${walls === 1 ? 'wall or door' : 'walls and doors'} still to build)`
            : this.wallsLeak()
              ? ': the walls are up but leave a gap (over water, or a missing piece): wall it up'
              : shut === 'locked'
                ? ': its door is locked: select the door and unlock it'
                : shut === 'blocked'
                  ? ': the room is closed in but nobody can get into it: is something built across the door?'
                  : ': plan walls and a door'
        }`,
        tone: left <= 2 ? 'danger' : 'warn',
        // Nothing planned yet: the wall tool, as the goal offers it.
        tool: walls === 0 && !this.wallsLeak() && !shut ? 'woodWall' : undefined,
      });
    }
    // At night, whoever sleeps in the open: worth knowing, and worth fixing tomorrow.
    if (sim.isNight()) {
      const sleepers = sim.living().filter((c) => c.sleeping && !sim.isRoofed(c.tile));
      const outside = sleepers.length;
      if (outside > 0) {
        alerts.push({
          text: `${outside} colonist${outside > 1 ? 's are' : ' is'} sleeping outside: cold and miserable. ${
            this.wallsLeak()
              ? 'The walls leave a gap (over water, or a missing piece): wall it up to close the room'
              : shut === 'locked'
                ? 'The door is locked: select it and unlock it'
                : shut === 'blocked'
                  ? 'Nobody can get into the room: is something built across the door?'
                  : 'Build a shelter with beds'
          }`,
          tone: 'warn',
          colonist: sleepers[0].id,
        });
      }
    }
    const days = this.foodDays(totals);
    if (days < 2) {
      alerts.push({
        text:
          days < 0.05
            ? `Out of food: forage berries (G), hunt or fish${
                sim.living().some((c) => c.needs.food <= 0) ? '. The starving leave their work to look for some' : ''
              }`
            : `Food is running low (about ${days.toFixed(1)} days left): forage berries (G), hunt or fish`,
        tool: 'forage',
        tone: days < 1 ? 'danger' : 'warn',
      });
    }
    const beds = sim.countBuilt((f) => featureDef(f).bed);
    const alive = sim.living().length;
    if (sim.day > 1 && alive > 0 && beds < alive) {
      const missing = alive - beds;
      alerts.push({ text: `${missing} colonist${missing > 1 ? 's' : ''} without a bed`, tone: 'warn', tool: 'bed' });
    }
    // Beds nobody can get to: a door opening onto rock, say, or a room walled in on every side. And beds only
    // some can get to: one colonist walled in with them, the rest locked out (four of five froze outside so in a
    // test colony, and this said nothing, since the beds weren't out of everyone's reach).
    if (beds > 0) {
      const bedTiles = sim.buildingTiles().filter((i) => featureDef(sim.world.feature[i]).bed);
      const bedRegions = new Set(bedTiles.map((i) => sim.regionOf(i)));
      const standing = sim.living().filter((c) => !c.health.downed);
      const shut = standing.filter((c) => !bedRegions.has(sim.regionOf(c.tile)));
      if (shut.length > 0 && shut.length === standing.length) {
        alerts.push({
          text: 'Nobody can get to the beds: check the way in (is the door blocked, or the room walled in?)',
          tone: 'danger',
          tile: bedTiles[0],
        });
      } else if (shut.length > 0) {
        alerts.push({
          text: `${listNames(shut.map((c) => c.name))} can't get to a bed: check the way in (is the door blocked?)`,
          tone: 'danger',
          tile: bedTiles[0],
        });
      }
    }
    // Blueprints nobody can get to (a builder works from the tile or one beside it): the same trouble,
    // before the beds are even built.
    const able = new Set(
      sim
        .living()
        .filter((c) => !c.health.downed)
        .map((c) => sim.regionOf(c.tile)),
    );
    if (able.size > 0) {
      const cutOff = [...w.tilesWith('blueprints')].filter(
        (i) => !able.has(sim.regionOf(i)) && !w.neighbors(i).some((n) => able.has(sim.regionOf(n))),
      );
      if (cutOff.length > 0) {
        alerts.push({
          text: `Nobody can get to ${cutOff.length === 1 ? 'a blueprint' : `${cutOff.length} blueprints`}: check the way in (is the door blocked, or the room walled in?)`,
          tone: 'warn',
          tile: cutOff[0],
        });
      }
    }
    // A colonist walled off from everyone else (shut in a room, or left on an island when the ice
    // thawed) can't fetch food or help.
    const byRegion = new Map<number, number>();
    for (const c of sim.living()) {
      byRegion.set(sim.regionOf(c.tile), (byRegion.get(sim.regionOf(c.tile)) ?? 0) + 1);
    }
    const [mainRegion, mainCount] = [...byRegion].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
    if (mainCount >= 2) {
      for (const c of sim.living()) {
        if (sim.regionOf(c.tile) !== mainRegion && sim.regionOf(c.tile) >= 0 && !c.health.downed) {
          alerts.push({
            text: `${c.name} is cut off from the colony: there's no way through to the others`,
            tone: 'danger',
            colonist: c.id,
          });
        }
      }
    }
    // Fences that don't make a pen yet, and pens with nothing to eat from.
    const fences = sim.countBuilt((f) => featureDef(f).key === 'fence');
    if (fences >= 8) {
      const { pens } = penMap(sim);
      if (pens.length === 0) {
        alerts.push({
          text: `The fences don't make a pen yet: it needs a gate, and must be closed all round (no more than ${MAX_PEN} tiles, not touching the map edge).`,
          tone: 'warn',
          tile: sim.buildingTiles().find((i) => featureDef(w.feature[i]).key === 'fence'),
        });
      } else if (pens.some((pen) => pen.troughs.length === 0)) {
        alerts.push({
          text: 'A pen has no feeding trough: penned animals breed only in spring and summer without one.',
          tone: 'warn',
          tile: pens.find((pen) => pen.troughs.length === 0)!.tiles[0],
        });
      }
    }
    // Shelves, iceboxes and drying racks are storage too.
    const storage = sim.storageTiles();
    if (storage.length === 0 && totals.some((t) => t.total > 0)) {
      alerts.push({ text: 'No stockpile: items are left where they fall', tone: 'warn', tool: 'stockpile' });
    }
    const far = farFromStorage(sim, storage);
    if (far) {
      alerts.push({
        text: `${far.count} items lie more than ${FAR_ITEMS_RANGE} tiles from any stockpile: a stockpile out there would save long walks`,
        tone: 'warn',
        tile: far.tile,
      });
    }
    // Blueprints waiting on materials the colony doesn't have.
    const outstanding = new Map<number, number>();
    for (const i of w.tilesWith('blueprints')) {
      for (const need of w.blueprintNeeds(i)) {
        outstanding.set(need.item, (outstanding.get(need.item) ?? 0) + need.count);
      }
    }
    const source: Record<string, string> = {
      wood: 'chop trees (C)',
      stone: 'mine rock (M)',
      cloth: 'weave cotton at a crafting bench',
      stoneBlocks: "cut granite at a stonecutter's table",
      leather: 'hunt animals (V)',
      bricks: 'fire clay in a kiln (Pottery)',
      clay: 'mine the clay banks along the shore (M)',
      iron: 'smelt iron ore in a smelter (Smelting)',
      ironOre: 'mine the rusty iron veins in the rock (M)',
      silver: 'trade with caravans',
      pigment: 'grind clay and berries at a crafting bench (Painting)',
      pottery: 'throw clay pots at a kiln (Pottery)',
      glass: 'melt granite in a kiln (Glassmaking)',
    };
    for (const [item, count] of outstanding) {
      const short = count - totals[item - 1].total;
      if (short > 0) {
        const def = itemDef(item);
        const how = source[def.key] ? `: ${source[def.key]}` : '';
        // (What gets it, picked: a gathering tool, or Production for what's made.)
        const gather: Record<string, string> = {
          wood: 'chop',
          stone: 'mine',
          clay: 'mine',
          ironOre: 'mine',
          leather: 'hunt',
        };
        const made = ['cloth', 'stoneBlocks', 'bricks', 'iron', 'pigment', 'pottery', 'glass'].includes(def.key);
        alerts.push({
          text: `Blueprints need ${short} more ${def.name.toLowerCase()}${how}`,
          tone: 'warn',
          tool: gather[def.key],
          screen: made ? 'production' : undefined,
        });
      }
    }
    // Full means no stockpile tile has room for any of the kinds of item lying outside.
    // (Forbidden things were left out on purpose.)
    const looseTypes = new Map<number, number>();
    let loose = 0;
    for (const i of w.tilesWith('items')) {
      if (w.itemType[i] !== NONE && !sim.isStockpile(i) && !w.forbidden[i]) {
        looseTypes.set(w.itemType[i], (looseTypes.get(w.itemType[i]) ?? 0) + 1);
        loose++;
      }
    }
    const roomFor = new Set(
      [...looseTypes.keys()].filter((type) => storage.some((i) => w.canHoldItem(i, type) && sim.storesItem(i, type))),
    );
    if (roomFor.size === 0 && loose > 0 && storage.length > 0) {
      const [most] = [...looseTypes.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      alerts.push({
        text: `Stockpiles are full: ${loose} ${loose === 1 ? 'stack' : 'stacks'} lying outside, mostly ${itemDef(most).name.toLowerCase()}. Drag out another stockpile (Z)`,
        tone: 'warn',
        tool: 'stockpile',
      });
    } else if (loose > 0) {
      // Full for some things, not others: what a stockpile is set to take but has no room left for. (A colony's
      // stockpiles took wood still while 14,000 silver lay outside, unspendable, and nothing said so: "full" was
      // only ever said of all of it.) Silver always, the rest from a few stacks; and not what no stockpile takes,
      // which was left out on purpose.
      const SILVER = itemId('silver');
      const stuck = [...looseTypes.entries()]
        .filter(([type]) => !roomFor.has(type) && storage.some((i) => sim.storesItem(i, type)))
        .sort((a, b) => Number(b[0] === SILVER) - Number(a[0] === SILVER) || b[1] - a[1] || a[0] - b[0]);
      const stacks = stuck.reduce((sum, [, n]) => sum + n, 0);
      if (stuck.some(([type]) => type === SILVER) || stacks >= 5) {
        const names = stuck.slice(0, 2).map(([type]) => itemDef(type).name.toLowerCase());
        alerts.push({
          text: `No room in storage for ${names.join(' or ')}${stuck.length > 2 ? ' and more' : ''}: ${stacks} ${stacks === 1 ? 'stack' : 'stacks'} lying outside${stuck.some(([type]) => type === SILVER) ? " (silver can't be spent until it's stored)" : ''}. Drag out another stockpile (Z)`,
          tone: 'warn',
          tool: 'stockpile',
        });
      }
    }
    const ateRaw = sim.colonists.some((c) => c.thoughts.some((t) => t.key === 'ateRaw'));
    if (ateRaw && sim.countBuilt((f) => featureDef(f).workbench === 'cooking') === 0) {
      alerts.push({ text: 'No stove: colonists are eating raw food', tone: 'warn', tool: 'stove' });
    }
    const idle = sim.living().filter((c) => {
      // Only working hours count: wandering during recreation time is expected.
      const slot = sim.slotOf(c);
      // (Not the retired: their time is their own. "Nothing to do: Gale", a retired elder, was up a tenth of
      // the time in a long game.)
      const isIdle =
        c.age >= TEEN &&
        !c.retired &&
        (slot === 'A' || slot === 'W') &&
        raiders === 0 &&
        !needsBedRest(c) &&
        !c.drafted &&
        !c.health.downed &&
        !sim.inMentalBreak(c) &&
        (!c.job || c.job.type === 'wander');
      if (!isIdle) {
        this.idleSince.delete(c.id);
        return false;
      }
      const since = this.idleSince.get(c.id) ?? sim.tick;
      this.idleSince.set(c.id, since);
      // (On the first day, a little longer: the player is still finding their way around.)
      // (Two hours, three on the first day, when the player is still finding their way around: at one, a third of
      // these came and went within the hour, a colonist between jobs.)
      return sim.tick - since > TICKS_PER_HOUR * (sim.day === 1 ? 3 : 2);
    });
    if (idle.length > 0) {
      const names = idle.map((c) => c.name).join(', ');
      // Work waiting that nobody is allowed to do is a likelier cause than a lack of work.
      const unstaffed = this.unstaffedWork();
      alerts.push({
        text:
          unstaffed.length > 0
            ? `Nothing to do: ${names}. Nobody has ${unstaffed.join(' or ')} work turned on (Work)`
            : `Nothing to do: ${names}. Give more orders (Orders tab)`,
        tone: 'warn',
        screen: unstaffed.length > 0 ? 'work' : undefined,
      });
    }
    return alerts;
  }

  // Kinds of work that are waiting but that no living colonist has enabled.
  private unstaffedWork(): string[] {
    const sim = this.sim;
    const w = sim.world;
    const staffed = (work: keyof Priorities) => sim.living().some((c) => c.priorities[work] > 0 && canWork(c, work));
    const waiting: [keyof Priorities, boolean][] = [
      // A mine shaft is never done, and only dug when there's nothing else: it doesn't count.
      [
        'mining',
        w.designation.some(
          (d, i) => d === Designation.MINE && !(w.feature[i] !== NONE && featureDef(w.feature[i]).shaft),
        ),
      ],
      ['plantCutting', w.designation.includes(Designation.CHOP) || w.designation.includes(Designation.FORAGE)],
      ['construction', w.blueprint.some((b) => b !== NONE) || w.designation.includes(Designation.DECONSTRUCT)],
      ['hunting', sim.animals.some((a) => a.hunted)],
      ['handling', sim.animals.some((a) => a.taming)],
    ];
    return waiting.filter(([work, has]) => has && !staffed(work)).map(([work]) => WORK_NAMES[work] ?? work);
  }

  // Rebuilt only when the chronicle changes (it can run to thousands of entries). Once it's full its
  // length stays the same, so the newest entry is compared too.
  private chronicleCache: {
    length: number;
    last: unknown;
    sim: Simulation | null;
    years: ChronicleYear[];
  } = { length: -1, last: null, sim: null, years: [] };
  private chronicleView(): ChronicleYear[] {
    const sim = this.sim;
    const cache = this.chronicleCache;
    const last = sim.chronicle[sim.chronicle.length - 1] ?? null;
    if (cache.sim === sim && cache.length === sim.chronicle.length && cache.last === last) {
      return cache.years;
    }
    const years = new Map<number, ChronicleYear>();
    for (const e of sim.chronicle) {
      const hours = (e.day - 1) * 24 + 12;
      const year = yearOf(hours);
      let y = years.get(year);
      if (!y) {
        y = { year, entries: [] };
        years.set(year, y);
      }
      y.entries.push({ day: e.day, season: seasonOf(hours), kind: e.kind, text: e.text });
    }
    this.chronicleCache = { length: sim.chronicle.length, last, sim, years: [...years.values()].reverse() };
    return this.chronicleCache.years;
  }

  // Whether a goal's order has been given: its tool has left marks on the map that colonists are working
  // through (trees marked for chopping, blueprints of its building, its kind of zone).
  // A goal's help. The shelter's moves on to the door once walls stand (or are planned) without one: it went on
  // offering "Use Wood wall", and the card skipped ahead to beds, while the hut had no way in.
  private goalHelp(id: string): { how: string; tool?: string; screen?: ObjectiveView['screen'] } {
    const help = GOAL_HELP[id] ?? { how: '' };
    if (this.sim.objectivesDone[id]) {
      return help;
    }
    const shut = id === 'shelter' ? this.roomShut() : null;
    if (shut === 'locked') {
      return { how: "The room's door is locked, so nobody can get in: select the door and unlock it." };
    }
    if (shut === 'blocked') {
      return {
        how: 'The room is closed in, but nobody can get into it: something built just inside or outside the door blocks the way. Deconstruct it (R), or put the door somewhere else.',
        tool: 'deconstruct',
      };
    }
    // Cloth: the bench, then the weaving, then the armchair (it kept offering a second bench to the end).
    if (id === 'cloth' && this.sim.countBuilt((f) => featureDef(f).key === 'craftingBench') > 0) {
      const cloth = this.sim.resourceTotals().find((r) => r.item === itemId('cloth'))?.total ?? 0;
      return cloth >= 6
        ? { how: 'There is cloth enough: build an armchair (6 cloth and 10 wood).', tool: 'armchair' }
        : {
            how: `The bench is up: crafters weave cotton into cloth there (Production: Weave cloth). ${cloth} of the 6 cloth an armchair takes; cotton comes from a harvest.`,
            tool: 'growCotton',
          };
    }
    // Cooking: a stove still waiting for its granite, or meals enough in stock that nobody cooks (a gift of ten
    // meals met the target, the stove stood idle and the goal stayed at 0/5 a day and more, unexplained).
    if (id === 'meals') {
      const w = this.sim.world;
      const stoves = [...w.tilesWith('blueprints')].filter((i) => featureDef(w.blueprint[i]).key === 'stove');
      const built = this.sim.countBuilt((f) => featureDef(f).key === 'stove') > 0;
      if (!built && stoves.length > 0) {
        const short = w.blueprintNeeds(stoves[0]).filter((n) => n.count > 0);
        if (short.some((n) => n.item === itemId('stone'))) {
          return {
            how: `The stove is planned, and waits for granite: mine rock (M) for it.`,
            tool: 'mine',
          };
        }
      }
      const recipe = RECIPES.find((r) => r.key === 'cookMeal');
      if (built && recipe) {
        const target = this.sim.bills[recipe.id]?.target ?? 0;
        const stock = this.sim.stockOf(itemId('meal'));
        if (stock >= target) {
          return {
            how: `The stove is up, but there are ${stock} meals already, the ${target} Production keeps: nobody cooks more until they're eaten. Raise the target (Production) to cook now.`,
            screen: 'production',
          };
        }
      }
    }
    // Chopping: trees already marked, being cut (it went back to "Pick Chop and drag over trees" with 22 marked).
    if (
      id === 'wood' &&
      [...this.sim.world.tilesWith('designations')].some((i) => this.sim.world.designation[i] === Designation.CHOP)
    ) {
      return {
        how: 'Trees are marked: colonists on Plant cutting work cut them, and the wood comes in as they do. Mark more with Chop (C) if they run out.',
        tool: 'chop',
      };
    }
    // The first night, under way: nothing to build now, only to wait for dawn.
    if (
      id === 'night' &&
      this.sim.firstNight === 'pending' &&
      (this.sim.hour >= NIGHT_START || this.sim.hour < NIGHT_END)
    ) {
      return { how: 'The night is on: hold on until 06:00, with everyone asleep indoors.' };
    }
    if (id === 'shelter' && this.wallsLeak()) {
      return {
        how: 'The walls and door are up, but they leave a gap (over water, or a missing piece), so the room is open. Find it and wall it up.',
        tool: 'woodWall',
      };
    }
    // Bread and iron, step by step once their research is done (they went on asking for the research, or for the
    // first step, to the end: a colony with milling known and 360 grain stored was told to grow grain).
    const sim = this.sim;
    const built = (key: string) => sim.countBuilt((f) => featureDef(f).key === key) > 0;
    const have = (key: string) => sim.resourceTotals().find((r) => r.item === itemId(key))?.total ?? 0;
    if (id === 'bread' && sim.isResearched('milling')) {
      if (!built('millstone')) {
        return {
          how: 'Milling is researched: build a millstone (30 stone, 10 wood), where grain is ground into flour.',
          tool: 'millstone',
        };
      }
      if (have('grain') === 0 && have('flour') === 0) {
        return { how: 'The millstone is up: grow grain (Zones), and harvest it.', tool: 'growGrain' };
      }
      if (!built('stove')) {
        return {
          how: "Bread is baked at a stove, and there isn't one: build a stove (granite, from mining rock).",
          tool: 'stove',
        };
      }
      return {
        how: 'Set targets for flour and bread in Production: cooks grind grain at the millstone and bake at a stove.',
        screen: 'production',
      };
    }
    if (id === 'iron' && sim.isResearched('smelting')) {
      if (!built('smelter')) {
        if (have('bricks') < 20) {
          return built('kiln')
            ? {
                how: 'A smelter takes 20 bricks: fire them in the kiln (Production: Fire bricks), from clay mined along the shore (M).',
                screen: 'production',
              }
            : { how: 'A smelter takes 20 bricks: build a kiln first, to fire them from clay.', tool: 'kiln' };
        }
        return { how: 'Smelting is researched and the bricks are in: build a smelter.', tool: 'smelter' };
      }
      return have('ironOre') > 0
        ? {
            how: 'The smelter is up: set a target for iron in Production, and keep wood in stock to fire it.',
            screen: 'production',
          }
        : { how: 'The smelter is up: mine iron veins (rusty streaks in the rock) for ore.', tool: 'mine' };
    }
    // The late game, as it goes (the playthrough found each card a step behind, or ahead).
    if (id === 'beaconResearch') {
      const left = ['electricity', 'engineering', 'signalBeacon'].filter((k) => !sim.isResearched(k));
      return {
        how: `Research ${left.map((k) => RESEARCH.find((r) => r.key === k)?.name ?? k).join(', then ')} (Research).`,
        screen: 'research',
      };
    }
    if (id === 'beaconBuilt' && built('signalBeacon') && !sim.power.powered) {
      // (It went on offering "Use Signal beacon", and a second one could be placed, for 60 silver.)
      return {
        how: 'The beacon is up but has no power: build a wood generator (or another), and keep it fed with wood.',
        tool: 'woodGenerator',
      };
    }
    if (id === 'shipChoice' && !sim.beacon.landed) {
      // (No Ship screen to open before it lands: the card skipped ahead to it for all five days of the signal.)
      return { how: 'When the ship lands, decide: board it and end the story here, or stay.' };
    }
    if (id === 'winterHarvest' && sim.isResearched('sunLamps')) {
      return {
        how: 'Sun lamps grow crops all year: wall a field in as a room, heat it, light it with sun lamps, and harvest it in winter.',
        tool: 'sunLamp',
      };
    }
    if (id === 'cavern' && sim.isResearched('deepMining')) {
      return { how: 'Dig a mine shaft deep enough, and be ready for what comes up.', tool: 'mineShaft' };
    }
    const after = AFTER_RESEARCH[id];
    if (after && this.sim.isResearched(after.research)) {
      return { how: after.how, tool: after.tool, screen: after.screen };
    }
    // With a stove up, what holds meals back is raw food, not the stove the help kept asking for.
    if (id === 'meals' && this.sim.countBuilt((f) => featureDef(f).key === 'stove') > 0) {
      return {
        how: 'The stove is up: a meal takes 6 raw food (meat, fish, potatoes or berries). Hunt, fish, forage or harvest to keep the cooks supplied.',
      };
    }
    if (id !== 'shelter') {
      return help;
    }
    const w = this.sim.world;
    const is = (f: number, door: boolean) => f !== NONE && !!featureDef(f).blocksRoom && !!featureDef(f).door === door;
    let walls = false;
    // (Built things only, not every tree and rock: this runs on every refresh.)
    for (const [tiles, layer] of [
      [this.sim.buildingTiles(), w.feature],
      [w.tilesWith('blueprints'), w.blueprint],
    ] as const) {
      for (const i of tiles) {
        if (is(layer[i], true)) {
          return help;
        }
        walls ||= is(layer[i], false) && !featureDef(layer[i]).natural;
      }
    }
    return walls
      ? { how: 'The walls need a way in: pick Door and click one of the walls (built or planned).', tool: 'door' }
      : help;
  }

  // Walls and a door built, nothing left to build, and still no closed room: there's a gap somewhere (a wall
  // outline dragged over water leaves one, without a word). The help used to say "plan walls and a door".
  // A built door opening into a closed-in room (not a pocket among the rocks, which every map can have).
  private doorRooms(): number[] {
    const sim = this.sim;
    const w = sim.world;
    return sim.buildingTiles().filter(
      (d) =>
        !!featureDef(w.feature[d]).door &&
        w.neighbors(d, false).some((n) => {
          const room = sim.roomAt(n);
          return !!room && room.enclosed && room.size >= 4;
        }),
    );
  }

  private doorRoom(): boolean {
    return this.doorRooms().length > 0;
  }

  // No shelter anyone can get to, but a room closed in with a door: the way in is locked, or blocked (a campfire
  // just inside). (A locked door was taken for something built across it, and the help said to deconstruct it.)
  private roomShut(): 'locked' | 'blocked' | null {
    if (this.sim.hasShelter()) {
      return null;
    }
    const doors = this.doorRooms();
    return doors.length === 0 ? null : doors.every((d) => this.sim.world.locked[d]) ? 'locked' : 'blocked';
  }

  private wallsLeak(): boolean {
    const sim = this.sim;
    // (A room that's closed in, but nobody can get to it, isn't a gap in the walls: its door is blocked, a campfire
    // just inside say, and "wall it up" sent the player looking for a hole that wasn't there. The alert for beds
    // out of reach says what's wrong.)
    if (sim.hasShelter() || this.doorRoom()) {
      return false;
    }
    const w = sim.world;
    for (const i of w.tilesWith('blueprints')) {
      if (featureDef(w.blueprint[i]).blocksRoom) {
        return false;
      }
    }
    const built = (door: boolean) =>
      sim.countBuilt((f) => !!featureDef(f).blocksRoom && !!featureDef(f).door === door && !featureDef(f).natural);
    return built(true) > 0 && built(false) >= 4;
  }

  private goalUnderway(toolId: string | undefined): boolean {
    const tool = toolId ? TOOLS.find((t) => t.id === toolId)?.tool : undefined;
    const w = this.sim.world;
    // Looked at on every refresh: stop at the first match, without copying the sets.
    const any = (kind: TileKind, test: (i: number) => boolean) => {
      for (const i of w.tilesWith(kind)) {
        if (test(i)) {
          return true;
        }
      }
      return false;
    };
    switch (tool?.kind) {
      case 'designate': {
        const mark = {
          mine: Designation.MINE,
          chop: Designation.CHOP,
          forage: Designation.FORAGE,
          harvest: Designation.HARVEST,
        }[tool.designation as 'mine' | 'chop' | 'forage' | 'harvest'];
        return mark !== undefined && any('designations', (i) => w.designation[i] === mark);
      }
      case 'build':
        return any('blueprints', (i) => w.blueprint[i] === tool.feature);
      case 'zone':
        // (A stockpile's value carries its settings; any stockpile counts.)
        return any('zones', (i) => (isStockpileZone(tool.zone) ? isStockpileZone(w.zone[i]) : w.zone[i] === tool.zone));
      // (Marks on animals and captives too: a hunt marked still read as not begun.)
      case 'hunt':
        // (Not livestock marked for slaughter: it doesn't count as a hunt.)
        return this.sim.animals.some((a) => a.hunted && !a.tame && a.hp > 0);
      case 'tame':
        return this.sim.animals.some((a) => a.taming && !a.tame && a.hp > 0);
      case 'capture':
        return this.sim.captives.some((p) => p.capture);
      default:
        return false;
    }
  }

  // A copy of the day-by-day history, made again only when a day is added.
  private historyCache: { length: number; sim: Simulation | null; view: UiState['history'] } = {
    length: -1,
    sim: null,
    view: [],
  };
  private historyView(): UiState['history'] {
    const sim = this.sim;
    const cache = this.historyCache;
    if (cache.sim !== sim || cache.length !== sim.history.length) {
      this.historyCache = { length: sim.history.length, sim, view: sim.history.map((d) => [...d] as const) };
    }
    return this.historyCache.view;
  }

  private diplomacyView(): DiplomacyView {
    const sim = this.sim;
    const r = sim.diplomacy.request;
    const quarry = r?.kind === 'hunt' ? sim.animals.find((a) => a.id === r.quarry) : undefined;
    return {
      request: r
        ? {
            faction: FACTIONS[r.faction].name,
            kind: r.kind,
            text: describeRequest(r),
            have: r.kind !== 'hunt' ? colonyStock(sim, r.item) : 0,
            count: r.count,
            hoursLeft: Math.max(0, Math.ceil((r.until - sim.tick) / TICKS_PER_HOUR)),
            quarryTile: quarry?.tile ?? null,
          }
        : null,
      silver: colonyStock(sim, itemId('silver')),
      looseSilver: Math.max(0, sim.stockOf(itemId('silver')) - colonyStock(sim, itemId('silver'))),
      tributeCost: tributeCost(sim),
      giftSizes: GIFT_SIZES,
      hireCost: hireCost(sim),
      hireGoodwill: HIRE_GOODWILL,
      hireDays: HIRE_DAYS,
      hiredDaysLeft: Math.max(0, Math.ceil(((sim.diplomacy.fightersUntil ?? 0) - sim.tick) / (TICKS_PER_HOUR * 24))),
      ...this.worldView(),
    };
  }

  // The wider world: quarrels, envoys, an alliance and its calls, settlers and expeditions.
  private worldView() {
    const sim = this.sim;
    const d = sim.diplomacy;
    const hoursTo = (tick: number) => Math.max(0, Math.ceil((tick - sim.tick) / TICKS_PER_HOUR));
    const ally = alliance(sim);
    const kin = FACTIONS.findIndex((f) => f.key === 'meadowKin');
    const party = (n: number) =>
      Array.from({ length: MAX_PARTY }, (_, k) => supplyCost(sim, n === 0 ? 'trade' : 'salvage', k + 1));
    return {
      truceGoodwill: TRUCE_GOODWILL,
      dispute: d.dispute
        ? {
            a: { id: d.dispute.a, name: FACTIONS[d.dispute.a].name },
            b: { id: d.dispute.b, name: FACTIONS[d.dispute.b].name },
            about: d.dispute.about,
            hoursLeft: hoursTo(d.dispute.until),
          }
        : null,
      envoy: d.envoy
        ? { faction: FACTIONS[d.envoy.faction].name, hoursLeft: hoursTo(d.envoy.until), days: ALLIANCE_DAYS }
        : null,
      alliance: ally ? { faction: FACTIONS[ally.faction].name, daysLeft: Math.ceil(hoursTo(ally.until) / 24) } : null,
      call: d.call
        ? {
            faction: FACTIONS[d.call.faction].name,
            goods: quantity(d.call.item, d.call.count),
            have: colonyStock(sim, d.call.item),
            count: d.call.count,
            hoursLeft: hoursTo(d.call.until),
          }
        : null,
      settler: {
        faction: kin,
        cost: settlerCost(sim),
        goodwill: SETTLER_GOODWILL,
        waitDays: settlerDays(sim),
        room: roomToJoin(sim),
      },
      aid: { goodwill: AID_GOODWILL, cost: AID_COST, waitDays: aidDays(sim) },
      taken: takenList(sim).map((t) => ({
        id: t.colonist,
        name: sim.colonists[t.colonist].name,
        faction: FACTIONS[t.faction].name,
        daysLeft: Math.max(1, Math.ceil(hoursTo(t.until) / 24)),
        cost: buyBackCost(sim, t),
        blocked: dealBlocked(sim, t),
        swaps: sim.captives
          .filter((p) => p.faction === t.faction && p.state === 'prisoner')
          .map((p) => ({ id: p.id, name: p.name })),
      })),
      expeditions: expeditions(sim).map((e) => ({
        where: destinationName(e.to),
        who: e.members.map((id) => sim.colonists[id].name).join(', '),
        daysLeft: Math.ceil(hoursTo(e.back) / 24),
        leaving: e.members.some((id) => sim.colonists[id].away === 'leaving'),
      })),
      destinations: [
        ...FACTIONS.filter((f) => !f.hostile).map((f) => ({
          to: f.id,
          purpose: 'trade' as const,
          label: `Trade at ${destinationName(f.id)}`,
          days: TRIP_DAYS.trade,
          open: goodwillOf(sim, f.id) >= 0,
        })),
        {
          to: RUINS,
          purpose: 'salvage' as const,
          label: `Salvage ${destinationName(RUINS)}`,
          days: TRIP_DAYS.salvage,
          open: true,
        },
      ],
      // (The only grown-up at home can't go: someone has to mind the colony. Offered to lend, they were refused.)
      travellers: sim
        .living()
        .filter((c) => c.age >= DRAFT_AGE)
        .map((c, _k, grown) => ({
          id: c.id,
          name: c.name,
          why:
            cannotGo(sim, c) ??
            (grown.filter((o) => !o.health.downed).length <= 1 ? 'the only one to mind the colony' : null),
        })),
      supplies: { trade: party(0), salvage: party(1) },
    };
  }

  // What a colonist is doing, in a few words (or where they've gone).
  private activityOf(c: Colonist): string {
    const held = takenBy(this.sim, c.id);
    if (held) {
      return `Held by ${FACTIONS[held.faction].name}`;
    }
    const e = awayWith(this.sim, c);
    if (e) {
      return c.away === 'leaving' ? `Setting off for ${destinationName(e.to)}` : `Away at ${destinationName(e.to)}`;
    }
    return this.sim.describe(c);
  }

  private villageView(): UiState['village'] {
    const sim = this.sim;
    const v = sim.village;
    const leader = sim.colonists[v.leader];
    return {
      leader:
        leader && !leader.health.dead
          ? {
              id: leader.id,
              name: leader.name,
              mood: Math.round(leader.mood),
              spirits: leader.away
                ? 'away'
                : leader.mood >= GOOD_LEADER_MOOD + leaderBar(sim)
                  ? 'good'
                  : leader.mood < POOR_LEADER_MOOD + leaderBar(sim)
                    ? 'poor'
                    : 'fair',
            }
          : null,
      electedOn: v.electedOn,
      leaderSince: v.leaderSince ?? v.electedOn,
      standings: [...tally(sim).entries()]
        .map(([id, votes]) => ({ name: sim.colonists[id].name, votes }))
        .sort((a, b) => b.votes - a.votes),
      rations: v.rations,
      hours: v.hours,
      restDays: v.restDays,
      hunting: v.hunting ?? 'all',
    };
  }

  // A colonist's family, as lines for the inspector.
  private familyOf(c: Colonist): string[] {
    const sim = this.sim;
    // The dead are named as remembered.
    const name = (id: number) => {
      const o = sim.colonists[id];
      return o ? `${o.name}${o.health.dead ? ' (died)' : ''}` : '?';
    };
    const lines: string[] = [];
    const spouse = sim.colonists[c.spouse];
    if (spouse && !spouse.health.dead) {
      lines.push(`Married to ${spouse.name}`);
    } else if (!c.health.dead) {
      // Widowed: the dead keep their spouse, the living don't (the latest, if more than one).
      const late = sim.colonists.filter((o) => o.health.dead && o.spouse === c.id).pop();
      if (late) {
        lines.push(`Widowed: ${late.name} died`);
      }
    }
    const former = sim.colonists[c.separatedFrom ?? -1];
    if (former && c.spouse < 0) {
      lines.push(`Separated from ${name(former.id)}`);
    }
    if (c.parents.length > 0) {
      lines.push(`Child of ${c.parents.map(name).join(' and ')}`);
    }
    const children = sim.colonists.filter((o) => o.parents.includes(c.id)).map((o) => name(o.id));
    const babies = sim.infants.filter((i) => i.parents.includes(c.id)).map((i) => `baby ${i.name}`);
    if (children.length + babies.length > 0) {
      lines.push(`Parent of ${[...children, ...babies].join(', ')}`);
    }
    for (const i of sim.infants.filter((b) => b.carer === c.id && !b.parents.includes(c.id))) {
      lines.push(`Caring for baby ${i.name}`);
    }
    if (c.expectingUntil !== undefined && !c.health.dead) {
      const days = Math.max(1, Math.ceil((c.expectingUntil - sim.tick) / (TICKS_PER_HOUR * 24)));
      lines.push(`Expecting a child in about ${days} day${days > 1 ? 's' : ''}`);
    }
    return lines;
  }

  // How much of an item colonists can actually use: everything lying about, less what's forbidden.
  private availableStock(item: number): number {
    const w = this.sim.world;
    let n = 0;
    for (const i of w.tilesWith('items')) {
      if (w.itemType[i] === item && !w.forbidden[i]) {
        n += w.itemCount[i];
      }
    }
    return n;
  }

  private captivesView(): CaptiveView[] {
    const sim = this.sim;
    return sim.captives.map((p) => ({
      id: p.id,
      name: p.name,
      faction: FACTIONS[p.faction].name,
      state: p.state,
      capture: p.capture,
      hoursLeft:
        p.state === 'downed' ? Math.max(0, Math.ceil((p.since + DOWNED_TICKS - sim.tick) / TICKS_PER_HOUR)) : 0,
      food: p.food,
      talksLeft: Math.ceil(p.resistance / Math.max(0.3, Math.max(...sim.living().map(persuasion), 0.3))),
      noRoom: !roomToJoin(sim),
      ransom: ransomPrice(p),
      ransomBlocked: ransomBlocked(sim, p),
    }));
  }

  private describeTile(i: number): TileView {
    const sim = this.sim;
    const w = sim.world;
    const orders: string[] = [];
    const designationNames: Record<number, string> = {
      [Designation.MINE]: 'Marked for mining',
      [Designation.CHOP]: 'Marked for chopping',
      [Designation.FORAGE]: 'Marked for foraging',
      [Designation.DECONSTRUCT]: 'Marked for deconstruction',
      [Designation.HARVEST]: 'Marked for harvest now',
    };
    if (w.designation[i] === Designation.HARVEST && w.growth[i] < EARLY_HARVEST) {
      // (Picked only from a third grown: until then there's next to nothing on it.)
      orders.push('Marked for harvest: picked once a third grown');
    } else if (w.designation[i] !== Designation.NONE) {
      orders.push(designationNames[w.designation[i]]);
    }
    if (w.blueprint[i] !== NONE) {
      const def = featureDef(w.blueprint[i]);
      const materials = def
        .build!.cost.map((c, line) => `${w.deliveredAt(i, line)}/${c.count} ${itemDef(c.item).name.toLowerCase()}`)
        .join(', ');
      orders.push(`Blueprint: ${def.name}${materials ? ` (${materials})` : ''}`);
      // Building over a tree, a bush or rock waits until it's cleared.
      const there = w.feature[i] !== NONE ? featureDef(w.feature[i]) : undefined;
      if (there?.harvest && !there.shaft && !def.layer) {
        const who =
          { mine: 'a miner', chop: 'a plant cutter', forage: 'a plant cutter' }[there.harvest.work] ?? 'someone';
        orders.push(`Waits for ${who} to clear the ${there.name.toLowerCase()} first`);
      }
    }
    const zone = w.zone[i];
    if (zone >= GROW_ZONE) {
      orders.push(`Growing zone: ${featureDef(zone - GROW_ZONE).name.toLowerCase()}`);
      // Bare ground in a field: why it isn't sown (too late in the year, frost coming, too cold), if anything.
      if (w.feature[i] === NONE) {
        const why = sim.whyNotSow(i);
        if (why) {
          orders.push(`Not sown: ${why[0].toLowerCase()}${why.slice(1)}`);
        } else {
          // Nothing in the way of sowing it: whether anyone will. (A field with no grower said nothing at all.)
          const who = this.noGrower(i);
          orders.push(who ? `Not sown: ${who}` : 'Waiting to be sown');
        }
      }
    } else if (zone !== 0) {
      const refused = STORAGE_GROUPS.filter((_, k) => refusedGroups(zone) & (1 << k));
      orders.push(
        `Stockpile · ${stockpilePriority(zone)} priority${refused.length > 0 ? ` · not for ${refused.join(', ')}` : ''}`,
      );
    }
    const f = w.feature[i];
    const art = sim.artworkAt(i);
    const feature = f !== NONE ? (art ? `“${art.title}”` : featureDef(f).name) : null;
    const details: string[] = [];
    if (w.locked[i]) {
      details.push('Locked: nobody gets through, though raiders can break it down');
    }
    if (f !== NONE && featureDef(f).shelf && w.itemType[i] !== NONE) {
      details.push(`Shelf: ${w.itemCount[i]}/${w.capacity(i, w.itemType[i])}`);
    }
    if (w.forbidden[i] && w.itemType[i] !== NONE) {
      details.push('Forbidden: colonists leave it alone');
    }
    if (w.filth[i] !== 0) {
      const mess = ['', 'Dirt', 'Blood', 'Rubble'][w.filthKind(i)];
      const amount = ['', 'a little', 'some', 'a lot'][w.filthAmount(i)];
      details.push(`${mess} on the ground (${amount})`);
    }
    const def = f !== NONE ? featureDef(f) : undefined;
    // Work left on it by a craft cut short (see benchWork): what, and how far along.
    const left = def?.workbench ? sim.benchWork.get(i) : undefined;
    if (left) {
      const recipe = RECIPES[left.recipe];
      details.push(
        `${recipe.name} begun: ${Math.min(99, Math.round((100 * left.progress) / recipe.work))}% done, for the next to carry on`,
      );
    }
    if (def?.workbench === 'cooking' && sim.messAround(i) > 0) {
      details.push('Mess nearby makes for worse, riskier meals: clean it up');
    }
    if (def?.bed && sim.messAround(i) > 0) {
      details.push('Mess nearby makes for worse tending of anyone laid up here');
    }
    if (def?.shaft) {
      // Read without creating one (the UI never changes the sim).
      const shaft = sim.shafts[i] ?? { depth: 0, cavern: false };
      const odds = oreChances(shaft);
      details.push(
        `${shaft.depth * METRES_PER_LEVEL} m deep${shaft.cavern ? ', into a cavern' : ''}: each dig brings up granite, iron ore ${Math.round(odds.iron * 100)}% of the time, silver ${Math.round(odds.silver * 100)}%`,
      );
      details.push(
        w.designation[i] === Designation.MINE
          ? shaft.depth >= MAX_DEPTH
            ? 'At bedrock: miners keep bringing up what it gives (Cancel to stop them; left alone, it stays quiet)'
            : 'Miners dig it deeper when they have nothing else to do (Cancel to stop them; left alone, it stays quiet)'
          : w.designation[i] === Designation.DECONSTRUCT
            ? 'To be taken down'
            : 'Not being dug: drag Mine over it to start',
      );
      if (
        shaft.depth >= breachFrom(shaft) &&
        sim.story.difficulty !== 'peaceful' &&
        w.designation[i] === Designation.MINE
      ) {
        details.push('Deep enough that something below may break through while it is dug');
      }
    }
    if (art && def) {
      details.push(`${qualityLabel(art.quality)} ${def.name.toLowerCase()} by ${art.artist}, day ${art.day}`);
    }
    if (def?.key === 'grave') {
      const lies = sim.graveAt(i);
      details.push(
        lies ? `Here lies ${lies.name}, died of ${lies.cause} on day ${lies.day}` : 'Empty: ready for a burial',
      );
    }
    if (art?.honors && art.honors.length > 0) {
      details.push(`Remembers ${art.honors.map((id) => sim.colonists[id]?.name ?? '?').join(', ')}`);
    }
    if (def?.flowers && sim.season === 'Winter') {
      details.push('Out of bloom until spring');
    }
    if (def?.feeds) {
      const kinds = [def.feeds.item, ...(def.feeds.also ?? [])].map((item) => itemDef(item).name.toLowerCase());
      details.push(`Feed ${Math.floor(w.fuel[i])}/${def.feeds.capacity} (${kinds.join(', ')})`);
    }
    if (def?.serves) {
      const cups = Math.ceil(w.fuel[i]);
      details.push(
        cups > 0
          ? `Tea on the table: ${cups} of ${def.serves.capacity} cups`
          : 'No tea on the table: cooks dry berry tea at a stove (Production), and haulers bring it',
      );
    }
    if (def?.toolRack) {
      details.push(`Crafting at a bench within ${BOOKS_REACH} tiles goes ${Math.round(TOOLS_BONUS * 100)}% faster`);
    }
    if (def?.burns) {
      const hours = Math.max(1, Math.round((w.fuel[i] / def.burns.perDay) * 24));
      details.push(
        def.workbench || def.joy
          ? w.fuel[i] > 0
            ? `Wood ${Math.ceil(w.fuel[i])}/${def.burns.capacity}, about ${hours}h of ${def.joy ? 'use (it burns only while used)' : 'work (it burns only while worked)'}`
            : `Out of wood: no ${def.joy ? 'use' : 'work here'} until haulers bring more`
          : w.fuel[i] > 0
            ? `Wood ${Math.ceil(w.fuel[i])}/${def.burns.capacity}, about ${hours}h left`
            : 'Out of wood: cold and dark until haulers bring more',
      );
    }
    if (def?.power) {
      const running = sim.power.powered;
      if (def.power.fuel) {
        details.push(
          `Fuel ${Math.floor(w.fuel[i])}/${def.power.fuel.capacity} ${itemDef(def.power.fuel.item).name.toLowerCase()}`,
        );
        details.push(
          w.fuel[i] <= 0
            ? 'Out of fuel'
            : sim.power.idle
              ? 'Idle, saving fuel: nothing needs the power'
              : `Producing ${def.power.output} W`,
        );
      } else if (def.power.solar) {
        // (What it gives now, not only its best: at night "up to 1200 W" read as a panel at work.)
        const now = Math.round(def.power.output * sunStrength(sim));
        details.push(now > 0 ? `Producing ${now} W of its ${def.power.output} W` : 'Dark: no sun on it');
      } else if (def.power.wind) {
        const strength = windStrength(sim);
        details.push(
          sim.isRoofed(i)
            ? 'Under a roof: its blades cannot turn'
            : `Producing ${Math.round(def.power.output * strength)} W of its ${def.power.output} W, in ${windWords(strength)}`,
        );
      }
      if (def.power.storage) {
        details.push(`Grid storage ${Math.round(sim.power.stored)}/${sim.power.capacity} Wh`);
      }
      if (def.power.draw) {
        // (A quiet beacon draws nothing.)
        details.push(
          def.key === 'signalBeacon' && sim.beacon.silent
            ? 'Quiet: drawing no power'
            : running
              ? `Running (${def.power.draw} W)`
              : 'No power: not running',
        );
      }
    }
    if (def?.icebox) {
      details.push(sim.power.powered ? 'Keeping food fresh' : 'Unpowered: food will spoil');
    }
    // A bookshelf and a research bench: whether they're near enough to count.
    if (def?.books) {
      let reaches = false;
      for (let dy = -BOOKS_REACH; dy <= BOOKS_REACH && !reaches; dy++) {
        for (let dx = -BOOKS_REACH; dx <= BOOKS_REACH && !reaches; dx++) {
          const x = w.xOf(i) + dx;
          const y = w.yOf(i) + dy;
          const f = w.inBounds(x, y) ? w.feature[w.idx(x, y)] : NONE;
          reaches = f !== NONE && featureDef(f).researchStation;
        }
      }
      const bonus = `${Math.round(BOOKS_BONUS * 100)}%`;
      details.push(
        reaches
          ? `Research at the bench beside it goes ${bonus} faster`
          : `No research bench within ${BOOKS_REACH} tiles: it speeds the study at one that is`,
      );
    }
    if (def?.researchStation) {
      const bonus = `${Math.round(BOOKS_BONUS * 100)}%`;
      details.push(
        sim.booksBeside(i)
          ? `A bookshelf beside it: research here goes ${bonus} faster`
          : `A bookshelf within ${BOOKS_REACH} tiles would speed research here by ${bonus}`,
      );
    }
    if (def?.cooler) {
      details.push(`Cools its room towards ${def.cooler.target}°C`);
    }
    if (def && def.heater > 0) {
      details.push(def.power?.draw && !sim.power.powered ? 'Unpowered' : 'Heats its room towards 21°C');
    }
    // The beacon: how its call is going (the card only said what it drew).
    if (def?.key === 'signalBeacon') {
      const b = sim.beacon;
      details.push(
        b.landed
          ? 'A ship waits beside it'
          : b.answeredAt !== undefined
            ? 'Answered: a ship is on its way'
            : b.silent
              ? 'Quiet since the colony chose to stay'
              : `Transmitting: ${b.hours} of ${TRANSMIT_HOURS} hours${sim.power.powered ? '' : ' (paused: no power)'}`,
      );
    }
    if (def?.fishing) {
      details.push(
        w.neighbors(i).some((n) => w.isFishable(n))
          ? 'Hunters fish here when food runs short, and more in winter'
          : 'The water is frozen: fishing goes on through the ice, at half the pace',
      );
    }
    // Recreation: what kind, how quickly it lifts spirits, seats, and who's at it now (a concert, and its audience).
    if (def?.joy) {
      const joy = def.joy;
      const seats = joy.seats ?? 1;
      details.push(
        `${joy.kind[0].toUpperCase()}${joy.kind.slice(1)} recreation: fills the need in ${joy.hoursToFull} hours${seats > 1 ? `, ${seats} at a time` : ''}${joy.company ? ' (better in company)' : ''}`,
      );
      if (joy.fairWeather) {
        details.push(sim.isRoofed(i) ? 'Under a roof: it needs the open sky' : 'For dry days, while it is light');
      }
      const users = sim.living().filter((o) => o.job?.type === 'joy' && o.job.target === i && !o.job.listening);
      const concert = sim.concert?.tile === i ? sim.concert : null;
      if (concert) {
        const audience = sim.living().filter((o) => o.job?.listening && o.job.target === i).length;
        details.push(
          `${sim.colonists[concert.player].name} is ${joy.kind === 'music' ? 'giving a concert' : 'putting on a play'}${audience > 0 ? `, ${audience} ${joy.kind === 'music' ? 'listening' : 'watching'}` : ''}`,
        );
      } else if (users.length > 0) {
        details.push(`In use: ${users.map((o) => o.name).join(', ')}`);
      }
    }
    if (def?.growLight) {
      details.push(`Grow light, ${def.growLight * 2 + 1}×${def.growLight * 2 + 1} tiles`);
    }
    if (def?.crop) {
      if (w.growth[i] >= 1) {
        const who = this.noGrower(i);
        details.push(`Ready to harvest${who ? `, but ${who}` : ''}`);
      } else {
        // Growing days (fourteen hours of light) to go, about, at this ground's pace: the card said only how far
        // along it was, never when it would be ready, or why it had stopped.
        const speed = sim.isResearched('cropRotation') ? 1.25 : 1;
        const pace = terrainDef(w.terrain[i]).fertility * speed;
        const waiting = sim.cropWaiting(i);
        // Outdoors, by the forecast (by day, when it's warm enough; frost and winter first, if they come first);
        // under lamps or glass, or frost-proof, by its growing days.
        const sheltered =
          !!sim.litTiles()[i] || (sim.isResearched('glassmaking') && w.roof[i] === NONE && sim.isIndoors(i));
        const walk = sheltered || def.crop.hardy ? null : sim.ripenOutdoors(def.crop.growDays, pace, w.growth[i]);
        const days = (h: number) => (h < 24 ? 'under a day' : `about ${Math.round(h / 24)} day${h < 36 ? '' : 's'}`);
        const when = !walk
          ? `ripe in ${days(((1 - w.growth[i]) * def.crop.growDays * 24) / pace)} of growing`
          : walk.end === 'ripe'
            ? `ripe in ${days(walk.hours)}`
            : walk.end === 'frost'
              ? // (It said "harvest it": an unripe crop can't be.)
                `a frost may take it first, in ${days(walk.hours)}: harvest it now (Harvest, in Farm & food) for what's grown, or warm it`
              : "won't ripen before winter";
        details.push(`${Math.floor(w.growth[i] * 100)}% grown, ${when}${waiting ? ` · ${waiting}` : ''}`);
      }
    }
    // What a tree, bush, rock or vein gives, and the order that gets it (unless it's already marked).
    if (def?.natural && def.harvest && !def.shaft && w.designation[i] === Designation.NONE) {
      const how = { mine: 'Mine (M)', chop: 'Chop (C)', forage: 'Forage (G)' }[def.harvest.work] ?? '';
      if (how) {
        details.push(`${how} for ${quantity(def.harvest.item, def.harvest.count)}`);
      }
    }
    if (w.fire[i] > 0) {
      details.push('On fire!');
    }
    for (const p of sim.captives) {
      if (p.tile === i) {
        details.push(
          p.state === 'downed'
            ? `${p.name}, raider, lying wounded${p.capture ? ' · marked for capture' : ' · drag Capture over them to take them prisoner'}`
            : `Prisoner ${p.name}: ${p.resistance > 0 ? 'resisting' : 'ready to be won over'}, ${Math.round(p.food * 100)}% fed`,
        );
      }
    }
    for (const e of sim.enemies) {
      if (e.tile === i && e.hp > 0) {
        const kit = [
          weaponDef(e.weapon).name.toLowerCase(),
          e.armorItem !== undefined ? itemDef(e.armorItem).name.toLowerCase() : null,
        ]
          .filter(Boolean)
          .join(', ');
        const state = [
          e.hp < 1 ? `hurt ${Math.round((1 - e.hp) * 100)}%` : null,
          e.suppression > 0.5 ? 'pinned down' : null,
          e.fleeing ? 'fleeing' : null,
        ]
          .filter(Boolean)
          .join(', ');
        details.push(`Raider ${e.name}: ${kit}${state ? ` · ${state}` : ''}`);
      }
    }
    if (w.floor[i] !== NONE) {
      details.push(`Floor: ${featureDef(w.floor[i]).name.toLowerCase()}`);
    }
    if (w.roof[i] !== NONE) {
      details.push('Roofed');
    }
    const item = w.itemType[i];
    // (Weapons and armor too: left out in the weather, it wears away.)
    if (item !== NONE && (itemDef(item).apparel || itemDef(item).tool || itemDef(item).weapon || itemDef(item).armor)) {
      details.push(`${qualityLabel(w.quality[i])}, ${Math.round(w.fresh[i] * 100)}% condition`);
      // What it does, to weigh one against another (a longbow and a recurve bow lay side by side with nothing to
      // tell them apart but their names).
      const said = gearSummary(item);
      if (said) {
        details.push(said);
      }
    } else if (item !== NONE && itemDef(item).category === 'meal') {
      details.push(`Cooked with ${qualityLabel(w.quality[i]).toLowerCase()} skill`);
    }
    if (item !== NONE && itemDef(item).shelfLife !== undefined) {
      // (On a drying rack it dries instead, and keeps for months.)
      const rate = sim.spoilRate(i);
      details.push(
        rate <= 0
          ? `Fresh for ${w.fresh[i].toFixed(1)} days (not spoiling)`
          : `Fresh for ${(w.fresh[i] / rate).toFixed(1)} days`,
      );
    }
    const room = sim.roomAt(i);
    const beast = sim.animals.find((a) => a.tile === i);
    const animal = beast
      ? `${isPet(beast) ? `${beast.name}, a tame ${ANIMALS[beast.kind].name.toLowerCase()}` : beast.tame ? 'Tame ' + animalName(beast).toLowerCase() : animalName(beast)}${beast.taming ? ' · to be tamed' : ''}${beast.hunted ? (sim.huntable(beast) ? ' · marked for hunting' : ' · marked, but out of hunting range') : ''}${beast.revengeOn >= 0 ? ' · enraged' : ''}${beast.leaving && !sim.huntable(beast) && !beast.taming ? ' · moving on' : ''}`
      : null;
    return {
      x: w.xOf(i),
      y: w.yOf(i),
      terrain: terrainDef(w.terrain[i]).name,
      feature,
      items: w.itemType[i] !== NONE ? `${w.itemCount[i]} × ${itemDef(w.itemType[i]).name}` : null,
      orders,
      temperature: Math.round(sim.temperatureAt(i)),
      animal,
      animalAbout: (beast && ANIMALS[beast.kind].description) ?? null,
      details,
      door: def?.door ? { tile: i, locked: w.locked[i] === 1 } : null,
      beaconSilent: def?.key === 'signalBeacon' ? !!sim.beacon.silent : null,
      actions: {
        tile: i,
        cancel: w.designation[i] !== Designation.NONE || w.blueprint[i] !== NONE,
        harvest:
          w.designation[i] === Designation.NONE &&
          !def?.shaft &&
          (def?.harvest?.work === 'mine' || def?.harvest?.work === 'chop' || def?.harvest?.work === 'forage')
            ? def.harvest.work
            : null,
        deconstruct: w.designation[i] === Designation.NONE && sim.deconstructTarget(i) !== NONE,
        forbidden: w.itemType[i] !== NONE ? w.forbidden[i] === 1 : null,
      },
      stockpile: isStockpileZone(w.zone[i])
        ? { tile: i, refused: refusedGroups(w.zone[i]), priority: stockpilePriority(w.zone[i]) }
        : null,
      room:
        room && room.enclosed
          ? `${room.role} · ${impressivenessLabel(room.impressiveness)} (${room.impressiveness}) · ${room.size} tiles`
          : null,
    };
  }
}

export const controller = new GameController();

// A weapon's reach, damage and pace, or armour's protection, in a line: "Reach 9 tiles · damage 24–34 · steady ·
// pierces some armour". Damage is per hundred of a raider's health, for a weapon of ordinary make.
export function gearSummary(item: number): string | null {
  const def = itemDef(item);
  if (def.weapon) {
    const w = weaponDef(def.weapon);
    const pace = w.cooldown <= 42 ? 'quick' : w.cooldown <= 60 ? 'steady' : w.cooldown <= 80 ? 'slow' : 'very slow';
    const pierce = w.pierce >= 0.4 ? 'cuts through armor' : w.pierce >= 0.15 ? 'pierces some armor' : null;
    return [
      w.range > 1 ? `Reach ${w.range} tiles` : 'Hand to hand',
      `damage ${Math.round(w.damage[0] * 100)}–${Math.round(w.damage[1] * 100)}`,
      pace,
      ...(pierce ? [pierce] : []),
    ].join(' · ');
  }
  if (def.armor) {
    const slows = def.armor.speed < 1 ? ` · ${Math.round((1 - def.armor.speed) * 100)}% slower on foot` : '';
    return `Turns aside ${Math.round(def.armor.protection * 100)}% of a blow${slows}`;
  }
  return null;
}

// A colonist's voice, in Hz: their own, the same each time (lower or higher by who they are), a child's higher, an
// elder's a little lower.
export function voiceOf(c: Colonist): number {
  const h = ((c.id * 2654435761) >>> 0) / 4294967296;
  const adult = h < 0.5 ? 100 + h * 90 : 165 + (h - 0.5) * 110;
  return c.age < 13 ? 270 + h * 60 : c.age >= 65 ? adult * 0.92 : adult;
}
