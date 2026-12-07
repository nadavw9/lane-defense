// BIG BOMB BY MERGING (2026-12-07, spec docs/superpowers/specs/2026-12-07-merge-bomb-design.md).
// The player drags a plain bomb onto another plain bomb of the SAME colour: the two become ONE big
// bomb in the target's place (damage 2, `isDouble`, fired by CombatResolver._resolveDouble); the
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

// A rainbow bomb (isColorBomb) and a big bomb (isDouble) never merge.
function isBig(b) {
  return !!(b.isColorBomb || b.isDouble);
}
