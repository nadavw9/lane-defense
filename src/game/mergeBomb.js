// BIG BOMB BY MERGING (2026-12-07, spec docs/superpowers/specs/2026-12-07-merge-bomb-design.md).
// The player drags a plain bomb onto another plain bomb of the SAME colour: the two become ONE big
// bomb in the target's place (damage 2, `isDouble`, fired by CombatResolver._resolveDouble: two hits on
// the front car, the rest carries on only after it dies); the
// source is used up (the caller removes it). Replaces the random double bomb (no roll any more).
//
// Pure: shared by DragDrop (player) and SimulationRunner (bot). Works on Shooter objects.
import { Shooter } from '../models/Shooter.js';

export const MERGE_FROM = 6;   // taught by the BIG BOMB card on this level (introSchedule)

export function mergeEnabledFor(cfg) {
  if (typeof cfg?.merge === 'boolean') return cfg.merge;
  return typeof cfg?.id === 'number' ? cfg.id >= MERGE_FROM : true;
}

/** True when `source` may be dragged onto `target` now: two plain bombs of one colour. */
export function canMerge(source, target) {
  if (!source || !target || source === target) return false;
  if (source.color !== target.color) return false;
  return !isBig(source) && !isBig(target);
}

/**
 * The target becomes the big bomb (damage 2, isDouble, fireDuration from the Shooter model). A charge
 * on either bomb is kept. Returns the target. The source is not touched; the caller drops it.
 */
export function mergeInto(target, source) {
  const big = new Shooter({ color: target.color, damage: 2, column: target.column });
  target.damage = big.damage;
  target.isDouble = big.isDouble;
  target.fireDuration = big.fireDuration;
  target.charged = !!(target.charged || source?.charged);
  return target;
}

/**
 * The bot's merge plan for one lane (pure; the simulator's policy). A big bomb gives the FRONT car two
 * hits and only what is left after it dies carries on (owner rule 7 Dec), so it beats a plain bomb when
 * the front car needs two hits (2+ HP or a plate), or is a one-hit car with a car of its colour right
 * behind. Two plain bombs of that colour must sit among the column tops (not `usedCols`): `fire` is the
 * column whose bomb becomes big and fires, `source` the column merged into it. Null otherwise. `tops`
 * is one entry per column (a bomb or null).
 */
export function mergePlanFor(lane, tops, usedCols = new Set()) {
  const front = lane?.cars?.[0], behind = lane?.cars?.[1];
  if (!front) return null;
  const needsTwo = (front.hp ?? 1) + (front.armor ?? 0) >= 2;
  const carries  = !needsTwo && behind && behind.color === front.color;
  if (!needsTwo && !carries) return null;
  const same = [];
  tops.forEach((s, c) => { if (s && !usedCols.has(c) && s.color === front.color && !isBig(s)) same.push(c); });
  return same.length >= 2 ? { fire: same[0], source: same[1] } : null;
}

// A rainbow bomb (isColorBomb) and a big bomb (isDouble) never merge.
function isBig(b) {
  return !!(b.isColorBomb || b.isDouble);
}
