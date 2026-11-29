// CAR SWAP (src/game/swap.js), 2026-11-29: replaces bridges. Owner: two cars in the same row trade
// lanes; it costs NO turn ("a car keeps its distance to the finish in any lane"), ONE swap per turn.
// Pure rules shared by GameLoop and the simulator.
import { describe, it, expect } from 'vitest';
import { Lane } from '../src/models/Lane.js';
import { Car } from '../src/models/Car.js';
import { SWAP_FROM, swapEnabledFor, canSwap, swapCars, swapOptions } from '../src/game/swap.js';

function lane(id, ...cars) {
  const l = new Lane({ id });
  for (const [color, hp, row, extra = {}] of cars) {
    const c = new Car({ color, hp, row }); c.position = row * 25; Object.assign(c, extra); l.addCar(c);
  }
  return l;
}
const at = (lanes, li, row) => lanes[li].cars.find(c => Math.abs(c.row - row) < 1e-6);

describe('swap — when two cars may trade lanes', () => {
  it('is on from L6, off before, overridable per level, on for the daily', () => {
    expect(SWAP_FROM).toBe(6);
    expect(swapEnabledFor({ id: 5 })).toBe(false);
    expect(swapEnabledFor({ id: 6 })).toBe(true);
    expect(swapEnabledFor({ id: 3, swap: true })).toBe(true);
    expect(swapEnabledFor({ id: 9, swap: false })).toBe(false);
    expect(swapEnabledFor({ id: 'daily' })).toBe(true);
  });

  it('same row, different lanes (any two, not only neighbours), different colours, on the road', () => {
    const lanes = [lane(0, ['Red', 1, 2]), lane(1, ['Red', 1, 2]), lane(2, ['Blue', 1, 2])];
    expect(canSwap(lanes, 3, at(lanes, 0, 2), at(lanes, 2, 2))).toBe(true);   // across a lane
    expect(canSwap(lanes, 3, at(lanes, 1, 2), at(lanes, 2, 2))).toBe(true);
    expect(canSwap(lanes, 3, at(lanes, 0, 2), at(lanes, 1, 2))).toBe(false);  // same colour: nothing changes
  });

  it('not rows apart, not a staged car, not the same car, not outside the active lanes', () => {
    const lanes = [lane(0, ['Red', 1, 2], ['Blue', 1, 0]), lane(1, ['Blue', 1, 3], ['Red', 1, 0]), lane(2, ['Green', 1, 2])];
    expect(canSwap(lanes, 3, at(lanes, 0, 2), at(lanes, 1, 3))).toBe(false);  // rows differ
    expect(canSwap(lanes, 3, at(lanes, 0, 0), at(lanes, 1, 0))).toBe(false);  // staging row
    expect(canSwap(lanes, 3, at(lanes, 0, 2), at(lanes, 0, 2))).toBe(false);
    expect(canSwap(lanes, 2, at(lanes, 0, 2), at(lanes, 2, 2))).toBe(false);  // lane 2 not active
  });

  it('armoured, plated and trait cars may swap', () => {
    const lanes = [lane(0, ['Red', 1, 2, { armor: 1 }]), lane(1, ['Blue', 1, 2, { trait: 'speeder' }])];
    expect(canSwap(lanes, 2, at(lanes, 0, 2), at(lanes, 1, 2))).toBe(true);
  });
});

describe('swap — the trade', () => {
  it('the two car objects trade lanes and keep their rows; the lanes stay sorted', () => {
    const lanes = [lane(0, ['Red', 1, 3], ['Blue', 2, 2]), lane(1, ['Blue', 1, 3], ['Red', 1, 2])];
    const blue = at(lanes, 0, 2), red = at(lanes, 1, 2);
    expect(swapCars(lanes, 0, blue, 1, red)).toBe(true);
    expect(lanes[0].cars[1]).toBe(red);
    expect(lanes[1].cars[1]).toBe(blue);
    expect(red.row).toBe(2); expect(blue.row).toBe(2);
    expect(lanes[0].cars.map(c => c.color)).toEqual(['Red', 'Red']);
    for (const l of lanes) for (let i = 1; i < l.cars.length; i++) expect(l.cars[i - 1].position).toBeGreaterThanOrEqual(l.cars[i].position);
  });

  it('refuses a car that is not in the named lane', () => {
    const lanes = [lane(0, ['Red', 1, 2]), lane(1, ['Blue', 1, 2])];
    expect(swapCars(lanes, 1, at(lanes, 0, 2), 0, at(lanes, 1, 2))).toBe(false);
    expect(lanes[0].cars[0].color).toBe('Red');
  });

  it('swapOptions lists every legal swap once', () => {
    const lanes = [lane(0, ['Red', 1, 2], ['Blue', 1, 1]), lane(1, ['Blue', 1, 2], ['Blue', 1, 1]), lane(2, ['Green', 1, 2])];
    const opts = swapOptions(lanes, 3);
    // row 2: R/B, R/G, B/G = 3; row 1: B/B refused = 0
    expect(opts).toHaveLength(3);
    for (const o of opts) expect(o.a.lane).toBeLessThan(o.b.lane);
  });
});

describe('swap — double bomb chance and the shot helper', () => {
  it('doubles from the swap level, per-level override, none before', async () => {
    const { doubleChanceFor, DOUBLE_P } = await import('../src/game/swap.js');
    expect(doubleChanceFor({ id: 5 })).toBe(0);
    expect(doubleChanceFor({ id: 6 })).toBe(DOUBLE_P);
    expect(doubleChanceFor({ id: 40, doubleBombP: 0.3 })).toBe(0.3);
    expect(doubleChanceFor({ id: 40, swap: false, doubleBombP: 0.3 })).toBe(0);
  });

  it('bestSwapForShot brings a same-colour car in behind the front car for a double', async () => {
    const { bestSwapForShot } = await import('../src/game/swap.js');
    const lanes = [lane(0, ['Red', 1, 3], ['Blue', 1, 2]), lane(1, ['Green', 1, 3], ['Red', 1, 2])];
    const sw = bestSwapForShot(lanes, 2, 0, 'Red', 2);
    expect(sw.a.car).toBe(at(lanes, 0, 2));
    expect(sw.b.car).toBe(at(lanes, 1, 2));
    expect(bestSwapForShot(lanes, 2, 0, 'Red', 1)).toBe(null);   // a plain bomb carries nothing over
    // A DOUBLE bomb wants the red car behind even when the front car survives the first ball.
    const big = [lane(0, ['Red', 2, 3], ['Blue', 1, 2]), lane(1, ['Green', 1, 3], ['Red', 2, 2])];
    expect(bestSwapForShot(big, 2, 0, 'Red', 2)).toBe(null);           // overflow: a hp-2 front car leaves nothing
    expect(bestSwapForShot(big, 2, 0, 'Red', 2, true).b.car).toBe(at(big, 1, 2));
    const lined = [lane(0, ['Red', 1, 3], ['Red', 1, 2]), lane(1, ['Green', 1, 3], ['Blue', 1, 2])];
    expect(bestSwapForShot(lined, 2, 0, 'Red', 2)).toBe(null);
  });
});
