// CAR SWAP (2026-11-29), replaces BRIDGES. Owner: "two cars in the same row (both the same number
// of steps from the finish) can trade places". It costs NO turn: "a car keeps its distance to the
// finish line in any lane, so moving it to a convenient lane means nothing". ONE swap per turn
// (GameLoop keeps `gs.swapsLeft`): with no limit the board could be re-sorted every turn.
//
// What a swap is for: a bomb that destroys the front car carries its leftover damage into the next
// car of the SAME lane when it is the SAME colour (CombatResolver). Lining up same-colour cars in a
// lane lets a double bomb take two.
//
// Pure: shared by GameLoop and SimulationRunner (one rule, like CombatResolver). Cars have no id, so
// the rule works on the car OBJECTS (models/Car or the simulator's plain records).
export const SWAP_FROM = 6;   // taught by the SWAP card on this level (introSchedule)
const EPS = 1e-6;

export function swapEnabledFor(cfg) {
  if (typeof cfg?.swap === 'boolean') return cfg.swap;
  return typeof cfg?.id === 'number' ? cfg.id >= SWAP_FROM : true;
}

export function laneOf(lanes, car, activeLaneCount = lanes.length) {
  for (let l = 0; l < activeLaneCount; l++) if (lanes[l]?.cars?.includes(car)) return l;
  return -1;
}

const sameRow = (a, b) => Math.abs(a.row - b.row) < EPS;
const onRoad  = (c) => c.row >= 1 - EPS;
const pairOk  = (a, b) => !!a && !!b && a !== b && a.color !== b.color && sameRow(a, b) && onRoad(a) && onRoad(b);

/** True when these two cars may trade lanes now (different active lanes, same row, on the road, different colours). */
export function canSwap(lanes, activeLaneCount, carA, carB) {
  if (!pairOk(carA, carB)) return false;
  const la = laneOf(lanes, carA, activeLaneCount), lb = laneOf(lanes, carB, activeLaneCount);
  return la >= 0 && lb >= 0 && la !== lb;
}

/** Every legal swap right now: `[{ a: { lane, car }, b: { lane, car } }]`, lane a < lane b. */
export function swapOptions(lanes, activeLaneCount = lanes.length) {
  const out = [];
  for (let la = 0; la < activeLaneCount; la++) {
    for (let lb = la + 1; lb < activeLaneCount; lb++) {
      for (const a of lanes[la]?.cars ?? []) {
        for (const b of lanes[lb]?.cars ?? []) {
          if (pairOk(a, b)) out.push({ a: { lane: la, car: a }, b: { lane: lb, car: b } });
        }
      }
    }
  }
  return out;
}

/**
 * The two cars trade lanes, each taking the other's place in the lane array (the rows are equal, so
 * both lanes stay sorted front-first). Does not check the turn budget: GameLoop does. Returns false
 * when either car is not in the named lane.
 */
export function swapCars(lanes, laneA, carA, laneB, carB) {
  const A = lanes[laneA]?.cars, B = lanes[laneB]?.cars;
  if (!A || !B || laneA === laneB) return false;
  const ia = A.indexOf(carA), ib = B.indexOf(carB);
  if (ia < 0 || ib < 0) return false;
  A[ia] = carB; B[ib] = carA;
  return true;
}

// DOUBLE BOMBS come with the swap (a swap lines two same-colour cars up, a double takes both): from
// SWAP_FROM a new bomb is double with this chance (ShooterDirector.setDoubleChance), per level
// `cfg.doubleBombP` (the tuner may write it), 0 before the swap level.
export const DOUBLE_P = 0.4;   // 0.15 gave ~2.5 doubles a level (levels are ~18 shots): too few for a swap to matter (probe 29 Nov)
export function doubleChanceFor(cfg) {
  if (!swapEnabledFor(cfg)) return 0;
  return Number.isFinite(cfg?.doubleBombP) ? Math.max(0, Math.min(1, cfg.doubleBombP)) : DOUBLE_P;
}

/**
 * The one swap that makes THIS shot do more: the bomb `color` is about to hit lane `laneIdx`. A
 * DOUBLE bomb's second ball hits the car right behind the front car, only if it is the bomb's colour
 * (CombatResolver); a plain bomb with damage to spare (the supercharge) carries into it the same
 * way. When that car is another colour, find a bare car of the bomb's colour in its row in another
 * lane. Returns `{ a: { lane, car }, b: { lane, car } }` (a = the car leaving the shot lane) or null.
 * Used by the simulator (the diligent swapper) and the QA bot.
 */
export function bestSwapForShot(lanes, activeLaneCount, laneIdx, color, damage, isDouble = false) {
  const cars = lanes[laneIdx]?.cars ?? [];
  const front = cars[0], next = cars[1];
  if (!front || !next || front.color !== color) return null;
  if (!isDouble && ((front.armor ?? 0) > 0 || damage <= front.hp)) return null;   // nothing reaches the car behind
  if (next.color === color) return null;                                         // already lined up
  return swapFor(lanes, activeLaneCount, laneIdx, next, color);
}

/** A swap that brings a bare car of `color` into `car`'s place (same row, another lane), or null. */
export function swapFor(lanes, activeLaneCount, laneIdx, car, color) {
  for (let l = 0; l < activeLaneCount; l++) {
    if (l === laneIdx) continue;
    for (const c of lanes[l]?.cars ?? []) {
      if (c.color === color && (c.armor ?? 0) === 0 && canSwap(lanes, activeLaneCount, car, c)) {
        return { a: { lane: laneIdx, car }, b: { lane: l, car: c } };
      }
    }
  }
  return null;
}
