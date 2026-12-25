import { describe, expect, it } from 'vitest';
import { addAnimal, animalCalled, hurtAnimal } from './animals';
import { namePet, petCompany } from './pets';
import { deserialize, serialize } from './serialize';
import { Simulation } from './simulation';

const colony = (kind = 'dog') => {
  const sim = Simulation.newColony(5);
  sim.animals = [];
  const pet = addAnimal(sim, sim.colonists[0].tile, kind);
  pet.tame = true;
  namePet(sim, pet);
  return { sim, pet };
};
const feels = (sim: Simulation, key: string) => sim.colonists.filter((c) => c.thoughts.some((t) => t.key === key));

describe('pets', () => {
  it('gives tame cats and dogs names of their own, and livestock none', () => {
    const { sim, pet } = colony();
    const names = new Set([pet.name]);
    for (let n = 0; n < 50; n++) {
      const cat = addAnimal(sim, pet.tile, 'cat');
      cat.tame = true;
      namePet(sim, cat);
      names.add(cat.name);
    }
    expect(names.size).toBe(51);
    expect(names.has(undefined)).toBe(false);
    expect(animalCalled(pet)).toBe(pet.name);
    const goat = addAnimal(sim, pet.tile, 'goat');
    goat.tame = true;
    namePet(sim, goat);
    expect(goat.name).toBeUndefined();
    expect(animalCalled(goat)).toBe('a goat');
  });

  it('cheers up whoever is near, and nobody far off or asleep', () => {
    const { sim, pet } = colony();
    const [near, asleep, far] = sim.colonists;
    asleep.tile = near.tile;
    asleep.sleeping = true;
    far.tile = sim.world.idx(1, 1);
    petCompany(sim);
    expect(feels(sim, 'petCompany')).toEqual([near]);
    // A stray is no company.
    near.thoughts = [];
    pet.tame = false;
    petCompany(sim);
    expect(feels(sim, 'petCompany')).toEqual([]);
  });

  it('is mourned when it dies, unlike livestock', () => {
    const { sim, pet } = colony('cat');
    const goat = addAnimal(sim, pet.tile, 'goat');
    goat.tame = true;
    hurtAnimal(sim, goat, 99, sim.colonists[0]);
    expect(feels(sim, 'petDied')).toEqual([]);
    hurtAnimal(sim, pet, 99, sim.colonists[0]);
    expect(feels(sim, 'petDied')).toHaveLength(sim.colonists.length);
  });

  it('keeps its name in a save, and is given one if the save is older than names', () => {
    const { sim, pet } = colony();
    expect(deserialize(serialize(sim)).animals[0].name).toBe(pet.name);
    const { name } = pet;
    pet.name = undefined;
    expect(deserialize(serialize(sim)).animals[0].name).toBe(name);
  });
});
