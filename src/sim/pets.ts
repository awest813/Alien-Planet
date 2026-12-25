import { ANIMALS, PET_NAMES } from './defs';
import type { Simulation } from './simulation';
import type { Animal } from './types';

// How near a pet must be to cheer someone up, in tiles.
const COMPANY_RANGE = 4;

export const isPet = (a: Animal): boolean => a.tame && !!ANIMALS[a.kind].pet;

// A name for a pet newly tamed, born, or from a save before they had any. It goes by the animal's number, not by the
// sim's dice, so having pets changes nothing else that happens.
export function namePet(sim: Simulation, a: Animal): void {
  if (!isPet(a) || a.name) {
    return;
  }
  const taken = new Set([...sim.animals.map((o) => o.name), ...sim.colonists.map((c) => c.name)]);
  for (let k = 0; k < PET_NAMES.length; k++) {
    const name = PET_NAMES[(a.id * 7 + k) % PET_NAMES.length];
    if (!taken.has(name)) {
      a.name = name;
      return;
    }
  }
  a.name = `${PET_NAMES[a.id % PET_NAMES.length]} ${a.id}`;
}

// Every hour, anyone awake with a pet about them is the happier for it.
export function petCompany(sim: Simulation): void {
  const pets = sim.animals.filter((a) => a.hp > 0 && a.revengeOn < 0 && isPet(a));
  if (pets.length === 0) {
    return;
  }
  const w = sim.world;
  for (const c of sim.colonists) {
    if (c.health.dead || c.away || c.sleeping || c.health.downed) {
      continue;
    }
    const near = pets.some(
      (a) =>
        Math.abs(w.xOf(a.tile) - w.xOf(c.tile)) <= COMPANY_RANGE &&
        Math.abs(w.yOf(a.tile) - w.yOf(c.tile)) <= COMPANY_RANGE &&
        sim.regionOf(a.tile) === sim.regionOf(c.tile),
    );
    if (near) {
      sim.addThought(c, 'petCompany');
    }
  }
}

// A pet has died, however it came about: everyone misses it.
export function petLost(sim: Simulation, a: Animal): void {
  if (!isPet(a)) {
    return;
  }
  for (const c of sim.colonists) {
    if (!c.health.dead) {
      sim.addThought(c, 'petDied');
    }
  }
}
