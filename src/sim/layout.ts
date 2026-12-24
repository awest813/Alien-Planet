// Colonists, animals and raiders are gone over every tick, and most have fields that come and go (a grief, a quarry,
// a wall being broken down). The engine reads a field much faster from objects that all have the same fields in the
// same order, so each is laid out here with every field it could ever have, those missing as undefined. It changes
// nothing in play (or in a save: undefined fields aren't written), and took about a quarter off a grown colony's
// time. A field added to one of these types has to be added here: it won't compile otherwise.
import { Animal, Colonist, Enemy, Health } from './types';

type Whole<T> = { [K in keyof Required<T>]: T[K] };

function laidOutHealth(h: Health): Health {
  const whole: Whole<Health> = {
    injuries: h.injuries,
    bloodLoss: h.bloodLoss,
    disease: h.disease,
    recovered: h.recovered,
    immunities: h.immunities,
    downed: h.downed,
    dead: h.dead,
    hypothermia: h.hypothermia,
    heatstroke: h.heatstroke,
    poisoned: h.poisoned,
    ailments: h.ailments,
    easedUntil: h.easedUntil,
    scars: h.scars,
  };
  return whole as Health;
}

export function laidOutColonist(c: Colonist): Colonist {
  const whole: Whole<Colonist> = {
    id: c.id,
    name: c.name,
    color: c.color,
    age: c.age,
    backstory: c.backstory,
    parents: c.parents,
    expectingUntil: c.expectingUntil,
    expectingWith: c.expectingWith,
    breakKind: c.breakKind,
    tile: c.tile,
    path: c.path,
    moveProgress: c.moveProgress,
    skills: c.skills,
    priorities: c.priorities,
    schedule: c.schedule,
    needs: c.needs,
    mood: c.mood,
    thoughts: c.thoughts,
    job: c.job,
    carrying: c.carrying,
    reserved: c.reserved,
    workStreak: c.workStreak,
    sleeping: c.sleeping,
    restTicks: c.restTicks,
    restOutside: c.restOutside,
    restCold: c.restCold,
    nightTicks: c.nightTicks,
    exposedTicks: c.exposedTicks,
    breakUntil: c.breakUntil,
    lowMoodTicks: c.lowMoodTicks,
    traits: c.traits,
    opinions: c.opinions,
    lover: c.lover,
    spouse: c.spouse,
    health: laidOutHealth(c.health),
    drafted: c.drafted,
    draftTarget: c.draftTarget,
    cooldown: c.cooldown,
    skillXp: c.skillXp,
    passions: c.passions,
    weapon: c.weapon,
    weaponQuality: c.weaponQuality,
    weaponWear: c.weaponWear,
    armor: c.armor,
    stance: c.stance,
    focus: c.focus,
    tool: c.tool,
    apparel: c.apparel,
    practicedAt: c.practicedAt,
    recentJoy: c.recentJoy,
    lastJoy: c.lastJoy,
    strainedSince: c.strainedSince,
    separatedFrom: c.separatedFrom,
    retired: c.retired,
    childhood: c.childhood,
    grief: c.grief,
    away: c.away,
  };
  return whole as Colonist;
}

export function laidOutAnimal(a: Animal): Animal {
  const whole: Whole<Animal> = {
    id: a.id,
    kind: a.kind,
    tile: a.tile,
    path: a.path,
    moveProgress: a.moveProgress,
    hp: a.hp,
    hunted: a.hunted,
    taming: a.taming,
    tame: a.tame,
    revengeOn: a.revengeOn,
    cooldown: a.cooldown,
    restUntil: a.restUntil,
    revengeUntil: a.revengeUntil,
    dozing: a.dozing,
    manhunter: a.manhunter,
    chasing: a.chasing,
    fedUntil: a.fedUntil,
    leaving: a.leaving,
    lashOut: a.lashOut,
    huntAgainAt: a.huntAgainAt,
    quarry: a.quarry,
    musterUntil: a.musterUntil,
    name: a.name,
    toughness: a.toughness,
    told: a.told,
  };
  return whole as Animal;
}

export function laidOutEnemy(e: Enemy): Enemy {
  const whole: Whole<Enemy> = {
    id: e.id,
    name: e.name,
    faction: e.faction,
    tile: e.tile,
    path: e.path,
    moveProgress: e.moveProgress,
    hp: e.hp,
    weapon: e.weapon,
    armor: e.armor,
    armorItem: e.armorItem,
    skill: e.skill,
    speed: e.speed,
    suppression: e.suppression,
    cooldown: e.cooldown,
    fleeing: e.fleeing,
    repathAt: e.repathAt,
    breachTarget: e.breachTarget,
    post: e.post,
    nerveCheckAt: e.nerveCheckAt,
    thief: e.thief,
    stealFrom: e.stealFrom,
    loot: e.loot,
    wrecker: e.wrecker,
    firebrand: e.firebrand,
    ravager: e.ravager,
    ravageAt: e.ravageAt,
    throwAt: e.throwAt,
  };
  return whole as Enemy;
}
