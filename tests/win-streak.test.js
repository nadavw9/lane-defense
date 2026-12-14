// Win streak gift (owner pick 14 Dec 2026, research Downloads\Traffic-Bomb-Win-Streak-Research-2026-12-14:
// Royal Match / Toon Blast / Gardenscapes put the gift ON THE BOARD at level start, 3 steps, a loss
// resets). Here: 1 win = one big bomb ready in the tray, 2 = two, 3+ = two and a FREEZE. Never a BOMB
// booster or a COLOR SWAP (the store sells those; Royal Match's streak that gave store items failed).
import { describe, it, expect, beforeEach } from 'vitest';
import { streakGift, winsToNextTier, addBundles, STREAK_STEPS, streakStep, giftBigBombs, giftLine } from '../src/game/winStreak.js';
import { ProgressManager } from '../src/game/ProgressManager.js';
import { Column } from '../src/models/Column.js';
import { Shooter } from '../src/models/Shooter.js';

describe('win streak gift', () => {
  it('one big bomb after one win, two after two, two and a FREEZE from three; never a store booster', () => {
    expect(streakGift(0)).toBeNull();
    expect(streakGift(1)).toEqual({ bigBombs: 1, colorChange: 0, freeze: 0, bombs: 0 });
    expect(streakGift(2)).toEqual({ bigBombs: 2, colorChange: 0, freeze: 0, bombs: 0 });
    expect(streakGift(3)).toEqual({ bigBombs: 2, colorChange: 0, freeze: 1, bombs: 0 });
    expect(streakGift(40)).toEqual(streakGift(3));
    expect(streakGift(NaN)).toBeNull();
  });
  it('has three steps; the bar shows at most three', () => {
    expect(STREAK_STEPS).toBe(3);
    expect([0, 1, 2, 3, 9].map(streakStep)).toEqual([0, 1, 2, 3, 3]);
  });
  it('counts the wins to the next step', () => {
    expect(winsToNextTier(0)).toBe(1);
    expect(winsToNextTier(1)).toBe(1);
    expect(winsToNextTier(2)).toBe(1);
    expect(winsToNextTier(3)).toBe(0);
    expect(winsToNextTier(8)).toBe(0);
  });
  it('adds bundles, tolerating null', () => {
    expect(addBundles({ colorChange: 0, freeze: 1, bombs: 1 }, { colorChange: 1, freeze: 1, bombs: 0 }))
      .toEqual({ colorChange: 1, freeze: 2, bombs: 1 });
    expect(addBundles(null, null)).toEqual({ colorChange: 0, freeze: 0, bombs: 0 });
  });
});

describe('the line under the bar', () => {
  it('says what this level starts with, or how to earn the first gift', () => {
    expect(giftLine(null)).toBe('Win this one for a BIG BOMB next level');
    expect(giftLine(streakGift(1))).toBe('You start with a BIG BOMB ready!');
    expect(giftLine(streakGift(2))).toBe('You start with 2 BIG BOMBS ready!');
    expect(giftLine(streakGift(3))).toBe('You start with 2 BIG BOMBS + FREEZE!');
    expect(giftLine({ ...streakGift(3), bigBombs: 0 })).toBe('Win this one for a BIG BOMB next level');
  });
});

describe('giftBigBombs: the gift lands in the tray, ready to fire', () => {
  const col = (id, colors) => { const c = new Column({ id }); for (const color of colors) c.pushBottom(new Shooter({ color, column: id, damage: 1 })); return c; };
  const lanes = (fronts) => fronts.map(color => ({ cars: color ? [{ color }] : [] }));

  it('turns the top bomb of a column into a big bomb of the same colour', () => {
    const cols = [col(0, ['Red', 'Blue']), col(1, ['Blue', 'Red']), col(2, ['Green', 'Red'])];
    const done = giftBigBombs(cols, 3, lanes(['Red', 'Blue', 'Green']), 1);
    expect(done.length).toBe(1);
    const top = cols[done[0]].top();
    expect(top.isDouble).toBe(true);
    expect(top.damage).toBe(2);
    expect(cols[done[0]].shooters[1].isDouble).toBeFalsy();   // only the top
  });
  it('prefers bombs that match a front car, so the gift is useful at once', () => {
    const cols = [col(0, ['Yellow']), col(1, ['Blue']), col(2, ['Purple'])];
    expect(giftBigBombs(cols, 3, lanes(['Blue', 'Green', 'Red']), 1)).toEqual([1]);
  });
  it('two big bombs go to two different columns', () => {
    const cols = [col(0, ['Red']), col(1, ['Blue']), col(2, ['Green'])];
    const done = giftBigBombs(cols, 3, lanes(['Red', 'Blue', 'Green']), 2);
    expect(new Set(done).size).toBe(2);
    expect(cols.filter(c => c.top().isDouble).length).toBe(2);
  });
  it('never touches an inactive column, a rainbow bomb or a bomb that is already big', () => {
    const cols = [col(0, ['Red']), col(1, ['Blue']), col(2, ['Green'])];
    cols[0].shooters[0] = new Shooter({ color: 'Rainbow', damage: 0, column: 0, isColorBomb: true });
    cols[1].top().isDouble = true; cols[1].top().damage = 2;
    const done = giftBigBombs(cols, 2, lanes(['Red', 'Blue']), 2);
    expect(done).toEqual([]);
    expect(cols[2].top().isDouble).toBeFalsy();
  });
  it('gives what fits when there are fewer columns than gifts', () => {
    const cols = [col(0, ['Red'])];
    expect(giftBigBombs(cols, 1, lanes(['Red']), 2)).toEqual([0]);
  });
});

describe('ProgressManager win streak', () => {
  beforeEach(() => {
    const mem = {};
    globalThis.localStorage = {
      getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }, clear: () => { for (const k in mem) delete mem[k]; },
    };
  });
  it('grows on wins, resets on a final loss and on breakWinStreak, survives a reload', () => {
    const p = new ProgressManager();
    expect(p.winStreak).toBe(0);
    p.recordWin(1, 3); p.recordWin(2, 2);
    expect(p.winStreak).toBe(2);
    expect(new ProgressManager().winStreak).toBe(2);
    p.recordLoss(3);
    expect(p.winStreak).toBe(0);
    p.recordWin(3, 1);
    p.breakWinStreak();
    expect(p.winStreak).toBe(0);
  });
});
