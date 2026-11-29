// DOUBLE BOMB (2026-11-29, with the car swap): two hits; what is left after the front car dies
// carries into the next car of the same lane when it is the same colour (CombatResolver). From the
// swap level a new bomb is double with a per-level chance; at 0 no roll is made, so levels without
// doubles keep their exact random sequence.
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
const make = (p, seed = 7, n = 40) => {
  const d = new ShooterDirector({}, new SeededRandom(seed), new FairnessArbiter());
  if (p != null) d.setDoubleChance(p);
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

  it('chance 0 (the default) makes no roll: the colour sequence is unchanged', () => {
    const before = make(null).map(s => s.color), off = make(0).map(s => s.color);
    expect(off).toEqual(before);
    expect(make(0).every(s => !s.isDouble)).toBe(true);
  });

  it('chance 1 makes every bomb double; chance 0.2 makes about a fifth', () => {
    expect(make(1).every(s => s.isDouble && s.damage === 2)).toBe(true);
    const share = make(0.2, 11, 1000).filter(s => s.isDouble).length / 1000;
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.25);
  });
});

describe('double bomb — combat: two balls, the second hits the car BEHIND only if it is the same colour (owner, 29 Nov)', () => {
  const combat = new CombatResolver();
  const dbl = new Shooter({ color: 'Red', damage: 2, column: 0 });
  it('two small reds in a row: both go', () => {
    const l = lane(['Red', 1], ['Red', 1]);
    expect(combat.resolve(dbl, l).kills).toBe(2);
    expect(l.cars).toHaveLength(0);
  });
  it('a small red, then a blue: only the red goes, the second ball is lost', () => {
    const l = lane(['Red', 1], ['Blue', 1]);
    expect(combat.resolve(dbl, l).kills).toBe(1);
    expect(l.cars.map(c => [c.color, c.hp])).toEqual([['Blue', 1]]);
  });
  it('a lone big red car takes ONE hit (the second ball has no red car behind it)', () => {
    const l = lane(['Red', 2], ['Blue', 2]);
    const r = combat.resolve(dbl, l);
    expect(r.kills).toBe(0);
    expect(l.cars.map(c => c.hp)).toEqual([1, 2]);
  });
  it('a red van with a red car behind: one hit each, both shrink', () => {
    const l = lane(['Red', 3], ['Red', 2]);
    const r = combat.resolve(dbl, l);
    expect(r.hit).toBe(true);
    expect(l.cars.map(c => c.hp)).toEqual([2, 1]);
  });
  it('a big red car, a red motorbike behind: the car shrinks, the motorbike goes', () => {
    const l = lane(['Red', 2], ['Red', 1]);
    expect(combat.resolve(dbl, l).kills).toBe(1);
    expect(l.cars.map(c => c.hp)).toEqual([1]);
  });
  it('supercharged: each ball hits twice', () => {
    const l = lane(['Red', 2], ['Red', 2]);
    expect(combat.resolve(dbl, l, { power: true }).kills).toBe(2);
  });
  it('an armoured front car: the first ball takes its plates, the second still hits the red car behind', () => {
    const l = lane(['Red', 1], ['Red', 1]);
    l.cars[0].armor = 1;
    const r = combat.resolve(dbl, l);
    expect(r.armorBroken).toBe(true);
    expect(l.cars[0].armor).toBe(0);
    expect(l.cars).toHaveLength(1);   // the motorbike behind went
    expect(r.kills).toBe(1);
  });
  it('a plain bomb is unchanged: one hit on the front car', () => {
    const l = lane(['Red', 2], ['Red', 1]);
    expect(combat.resolve(new Shooter({ color: 'Red', column: 0 }), l).kills).toBe(0);
    expect(l.cars.map(c => c.hp)).toEqual([1, 1]);
  });
});
