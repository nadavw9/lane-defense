// BIG BOMB (isDouble): two hits on the front car; only what is left after it dies carries into the next
// car of the same lane when it is the same colour (CombatResolver; owner rule 7 Dec). Since 2026-12-07 a big bomb is made only
// by MERGING two plain bombs (mergeBomb.js); nothing is ever generated double.
import { describe, it, expect } from 'vitest';
import { ShooterDirector } from '../src/director/ShooterDirector.js';
import { FairnessArbiter } from '../src/director/FairnessArbiter.js';
import { SeededRandom }    from '../src/utils/SeededRandom.js';
import { CombatResolver }  from '../src/game/CombatResolver.js';
import { Shooter }         from '../src/models/Shooter.js';
import { Lane }            from '../src/models/Lane.js';
import { Car }             from '../src/models/Car.js';

const state = { colorPalette: ['Red', 'Blue', 'Green'], lanes: [], columns: [] };
const col = { id: 0 };
const make = (seed = 7, n = 400) => {
  const d = new ShooterDirector({}, new SeededRandom(seed), new FairnessArbiter());
  return Array.from({ length: n }, () => d.generateShooter(col, state, {}));
};
function lane(...cars) {
  const l = new Lane({ id: 0 });
  cars.forEach(([color, hp], i) => { const c = new Car({ color, hp, row: 4 - i }); c.position = (4 - i) * 25; l.addCar(c); });
  return l;
}

describe('double bomb — supply', () => {
  it('a double bomb is damage 2 and says so; a plain or rainbow bomb is not', () => {
    expect(new Shooter({ color: 'Red', damage: 2, column: 0 }).isDouble).toBe(true);
    expect(new Shooter({ color: 'Red', column: 0 }).isDouble).toBe(false);
    expect(new Shooter({ color: 'Rainbow', damage: 0, column: 0, isColorBomb: true }).isDouble).toBe(false);
  });

  it('no bomb is ever generated double (big bombs come only from a merge)', () => {
    for (const seed of [3, 7, 11]) {
      const shooters = make(seed);
      expect(shooters.some(s => s.isDouble || s.damage !== 1)).toBe(false);
    }
  });
});

describe('big bomb — combat: two hits on the FRONT car; only what is left after it dies carries on (owner, 7 Dec)', () => {
  // Owner, 7 Dec: "a strong car takes both hits itself. The big bomb passes to the next car only if
  // the car in front exploded and damage is left over, i.e. a motorbike first."
  const combat = new CombatResolver();
  const dbl = new Shooter({ color: 'Red', damage: 2, column: 0 });
  it('two red motorbikes in a row: the first goes, the hit left over takes the second', () => {
    const l = lane(['Red', 1], ['Red', 1]);
    expect(combat.resolve(dbl, l).kills).toBe(2);
    expect(l.cars).toHaveLength(0);
  });
  it('a red motorbike, then a blue: the red goes, the hit left over stops at the other colour', () => {
    const l = lane(['Red', 1], ['Blue', 1]);
    expect(combat.resolve(dbl, l).kills).toBe(1);
    expect(l.cars.map(c => [c.color, c.hp])).toEqual([['Blue', 1]]);
  });
  it('a big red car (2 hits) takes BOTH hits and goes; the red car behind is untouched', () => {
    const l = lane(['Red', 2], ['Red', 1]);
    const behind = l.cars[1];
    const r = combat.resolve(dbl, l);
    expect(r.kills).toBe(1);
    expect(l.cars.length).toBe(1); expect(l.cars[0]).toBe(behind);
    expect(behind.hp).toBe(1);
  });
  it('a red van (3 hits) takes both hits and is left with one; the car behind is untouched', () => {
    const l = lane(['Red', 3], ['Red', 2]);
    const r = combat.resolve(dbl, l);
    expect(r.hit).toBe(true);
    expect(r.kills).toBe(0);
    expect(l.cars.map(c => c.hp)).toEqual([1, 2]);
  });
  it('supercharged: four hits, the van goes and the rest carries into the red car behind', () => {
    const l = lane(['Red', 3], ['Red', 2]);
    const behind = l.cars[1];
    const r = combat.resolve(dbl, l, { power: true });
    expect(r.kills).toBe(1);
    expect(l.cars.length).toBe(1); expect(l.cars[0]).toBe(behind);
    expect(behind.hp).toBe(1);
  });
  it('an armoured front car: the first hit takes the plate, the second hits that same car', () => {
    const l = lane(['Red', 1], ['Red', 1]);
    l.cars[0].armor = 1;
    const behind = l.cars[1];
    const r = combat.resolve(dbl, l);
    expect(r.armorBroken).toBe(true);
    expect(r.kills).toBe(1);
    expect(l.cars.length).toBe(1); expect(l.cars[0]).toBe(behind);   // the armoured car went, the motorbike behind is untouched
  });
  it('a mismatched colour misses', () => {
    const l = lane(['Blue', 1], ['Red', 1]);
    expect(combat.resolve(dbl, l).hit).toBe(false);
    expect(l.cars).toHaveLength(2);
  });
  it('a plain bomb is unchanged: one hit on the front car', () => {
    const l = lane(['Red', 2], ['Red', 1]);
    expect(combat.resolve(new Shooter({ color: 'Red', column: 0 }), l).kills).toBe(0);
    expect(l.cars.map(c => c.hp)).toEqual([1, 1]);
  });
});
