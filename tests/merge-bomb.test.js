// BIG BOMB BY MERGING (docs/superpowers/specs/2026-12-07-merge-bomb-design.md). Two plain bombs of
// one colour, dragged one onto the other, become one big bomb (damage 2, isDouble) in the target's
// place. Pure rule: no renderer, no input.
import { describe, it, expect } from 'vitest';
import { Shooter } from '../src/models/Shooter.js';
import { MERGE_FROM, mergeEnabledFor, canMerge, mergeInto } from '../src/game/mergeBomb.js';

const bomb = (color, extra = {}) => new Shooter({ color, column: 0, ...extra });

describe('merge — when it is on', () => {
  it('is on from L6, off before, overridable per level, on when there is no level id', () => {
    expect(MERGE_FROM).toBe(6);
    expect(mergeEnabledFor({ id: 5 })).toBe(false);
    expect(mergeEnabledFor({ id: 6 })).toBe(true);
    expect(mergeEnabledFor({ id: 3, merge: true })).toBe(true);
    expect(mergeEnabledFor({ id: 9, merge: false })).toBe(false);
    expect(mergeEnabledFor({ id: 'daily' })).toBe(true);
    expect(mergeEnabledFor({})).toBe(true);
  });
});

describe('merge — canMerge', () => {
  it('two plain bombs of one colour, different objects: yes', () => {
    expect(canMerge(bomb('Red'), bomb('Red'))).toBe(true);
  });
  it('refuses different colours', () => {
    expect(canMerge(bomb('Red'), bomb('Blue'))).toBe(false);
  });
  it('refuses the same object (a bomb cannot merge with itself)', () => {
    const a = bomb('Red');
    expect(canMerge(a, a)).toBe(false);
  });
  it('refuses a rainbow bomb on either side', () => {
    const rainbow = bomb('Red', { damage: 0, isColorBomb: true });
    expect(canMerge(rainbow, bomb('Red'))).toBe(false);
    expect(canMerge(bomb('Red'), rainbow)).toBe(false);
  });
  it('refuses a big bomb on either side (no big + anything)', () => {
    const big = bomb('Red', { damage: 2 });
    expect(big.isDouble).toBe(true);
    expect(canMerge(big, bomb('Red'))).toBe(false);
    expect(canMerge(bomb('Red'), big)).toBe(false);
  });
  it('refuses missing bombs', () => {
    expect(canMerge(null, bomb('Red'))).toBe(false);
    expect(canMerge(bomb('Red'), undefined)).toBe(false);
  });
});

describe('merge — mergeInto', () => {
  it('the target becomes the big bomb: damage 2, isDouble, fire duration as the model gives it', () => {
    const target = bomb('Red'), source = bomb('Red');
    const out = mergeInto(target, source);
    expect(out).toBe(target);
    expect(target.damage).toBe(2);
    expect(target.isDouble).toBe(true);
    expect(target.fireDuration).toBe(bomb('Red', { damage: 2 }).fireDuration);
    expect(target.color).toBe('Red');
  });
  it('charge passes on: a charged source makes the big bomb charged', () => {
    const target = bomb('Red'), source = bomb('Red');
    source.charged = true;
    mergeInto(target, source);
    expect(target.charged).toBe(true);
  });
  it('charge passes on: a charged target stays charged', () => {
    const target = bomb('Red'), source = bomb('Red');
    target.charged = true;
    mergeInto(target, source);
    expect(target.charged).toBe(true);
  });
  it('neither charged: the big bomb is not charged', () => {
    const target = bomb('Red');
    mergeInto(target, bomb('Red'));
    expect(target.charged).toBe(false);
  });
  it('does not change the source (the caller uses it up)', () => {
    const source = bomb('Red');
    mergeInto(bomb('Red'), source);
    expect(source.damage).toBe(1);
    expect(source.isDouble).toBe(false);
  });
});

// The simulator's merge policy (mergePlanFor): merge when the big bomb beats a plain one (owner rule
// 7 Dec: two hits on the front car, only what is left after it dies carries on): the front car needs
// two hits (2+ HP, or a plate), or it is a one-hit car with a car of its colour right behind it.
import { mergePlanFor } from '../src/game/mergeBomb.js';
describe('merge — the bot plan (mergePlanFor)', () => {
  const car = (spec) => { const [color, hp = 1, armor = 0] = Array.isArray(spec) ? spec : [spec]; return { color, hp, armor }; };
  const lane = (...cars) => ({ cars: cars.map(car) });
  it('a one-hit car with a car of its colour behind: merge the two columns', () => {
    const tops = [bomb('Red'), bomb('Blue'), bomb('Red')];
    expect(mergePlanFor(lane('Red', 'Red'), tops)).toEqual({ fire: 0, source: 2 });
  });
  it('a strong front car (2 HP) takes both hits: merge even with another colour behind', () => {
    const tops = [bomb('Red'), bomb('Red')];
    expect(mergePlanFor(lane(['Red', 2], 'Blue'), tops)).toEqual({ fire: 0, source: 1 });
  });
  it('a plated one-hit car: merge (one hit for the plate, one for the car)', () => {
    const tops = [bomb('Red'), bomb('Red')];
    expect(mergePlanFor(lane(['Red', 1, 1], 'Blue'), tops)).toEqual({ fire: 0, source: 1 });
  });
  it('a lone one-hit car (another colour behind): a plain bomb is enough, no merge', () => {
    const tops = [bomb('Red'), bomb('Red')];
    expect(mergePlanFor(lane('Red', 'Blue'), tops)).toBe(null);
  });
  it('only one plain top of that colour: no merge', () => {
    const tops = [bomb('Red'), bomb('Blue')];
    expect(mergePlanFor(lane('Red', 'Red'), tops)).toBe(null);
  });
  it('a big bomb or a rainbow never counts as one of the two', () => {
    const tops = [bomb('Red'), bomb('Red', { damage: 2 }), bomb('Red', { damage: 0, isColorBomb: true })];
    expect(mergePlanFor(lane('Red', 'Red'), tops)).toBe(null);
  });
  it('a used column is skipped', () => {
    const tops = [bomb('Red'), bomb('Red'), bomb('Red')];
    expect(mergePlanFor(lane('Red', 'Red'), tops, new Set([1]))).toEqual({ fire: 0, source: 2 });
  });
});
