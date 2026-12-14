// Win streak — the reward for winning levels back to back.
//
// 2026-12-14 (owner pick, research of 14 games: Downloads\Traffic-Bomb-Win-Streak-Research-2026-12-14).
// Copied from Royal Match's Butler's Gift and Toon Blast: the gift is ON THE BOARD at level start,
// ready to use, in three steps, and a loss resets it. Here the gift is BIG BOMBS already made in the
// tray (the merge-made bomb, mergeBomb.js; the store does not sell it, so the gift costs no sales:
// Royal Match's streak test that gave extra moves hurt coin sales and was dropped):
//   1 win  -> the next level starts with one big bomb ready
//   2 wins -> two big bombs
//   3+     -> two big bombs and a FREEZE
// A win on a numbered level adds one; a final loss or quitting a level resets it to 0 (a CONTINUE
// keeps it, as in Candy Crush). The daily challenge neither adds nor resets. The gift comes on top of
// anything the player picks on the pre-level card. Live from WIN_STREAK_FROM (boosterUnlocks).
import { mergeInto } from './mergeBomb.js';

export const STREAK_STEPS = 3;

const NONE = { colorChange: 0, freeze: 0, bombs: 0 };
export const STREAK_TIERS = [
  { min: 3, gift: { bigBombs: 2, ...NONE, freeze: 1 } },
  { min: 2, gift: { bigBombs: 2, ...NONE } },
  { min: 1, gift: { bigBombs: 1, ...NONE } },
];

/** What the next level starts with for this streak ({ bigBombs, colorChange, freeze, bombs }), or null at 0. */
export function streakGift(streak) {
  const n = Number.isFinite(streak) ? streak : 0;
  const tier = STREAK_TIERS.find(t => n >= t.min);
  return tier ? { ...tier.gift } : null;
}

/** The bar's filled steps (0..STREAK_STEPS). */
export function streakStep(streak) {
  const n = Number.isFinite(streak) ? streak : 0;
  return Math.max(0, Math.min(STREAK_STEPS, Math.floor(n)));
}

/** Wins still needed to reach the next step (0 when the bar is full). */
export function winsToNextTier(streak) {
  return streakStep(streak) >= STREAK_STEPS ? 0 : 1;
}

/** Sum two booster bundles; either may be null. Big bombs are not a booster and are not summed. */
export function addBundles(a, b) {
  const z = { colorChange: 0, freeze: 0, bombs: 0 };
  for (const k of Object.keys(z)) z[k] = (a?.[k] ?? 0) + (b?.[k] ?? 0);
  return z;
}

/**
 * Places the gift: turns the TOP bomb of up to `n` active columns into a big bomb of its own colour.
 * Pure (GameLoop and the simulator). Prefers columns whose top matches more front cars, so the gift
 * can be used on the first move; never a rainbow bomb or a bomb that is already big. Returns the
 * columns changed, in order.
 */
export function giftBigBombs(columns, activeColCount, lanes, n) {
  const fronts = {};
  for (const lane of lanes ?? []) {
    const c = lane?.cars?.[0]?.color;
    if (c) fronts[c] = (fronts[c] ?? 0) + 1;
  }
  const options = [];
  for (let c = 0; c < Math.min(activeColCount, columns.length); c++) {
    const top = columns[c]?.top?.();
    if (!top || top.isColorBomb || top.isDouble) continue;
    options.push({ c, score: fronts[top.color] ?? 0 });
  }
  options.sort((a, b) => b.score - a.score || a.c - b.c);
  const done = [];
  for (const { c } of options.slice(0, Math.max(0, n | 0))) {
    mergeInto(columns[c].top(), null);
    done.push(c);
  }
  return done;
}

/** The one line under the bar on the pre-level card: what this level starts with, or how to earn it. */
export function giftLine(gift) {
  const big = gift?.bigBombs ?? 0;
  if (big <= 0) return 'Win this one for a BIG BOMB next level';
  const bombs = big === 1 ? 'a BIG BOMB' : `${big} BIG BOMBS`;
  return (gift.freeze ?? 0) > 0 ? `You start with ${bombs} + FREEZE!` : `You start with ${bombs} ready!`;
}
