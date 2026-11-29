# Car swap replaces bridges (2026-11-29)

## Why

The owner suggested this on 28 Nov. Two cars in the same row (both the same number of steps from the finish) can trade
lanes. This replaces the bridges (linked pairs). The goal is more thinking per turn, and a reason for
bombs that hit more than once.

Owner rules:
- A swap costs NO turn: "a car keeps its distance to the finish line in any lane, so moving it to a
  convenient lane means nothing" (28 Nov).
- ONE swap per turn: "החלפה אחת לכל תור" (29 Nov). With no limit, the whole board could be re-sorted
  every turn, which is long sorting, not thinking.

## What a swap is for

Lane identity only matters for what comes up NEXT in a lane. A bomb that destroys the front car
carries its leftover damage to the next car in the same lane, but only to a car of the SAME colour
(`CombatResolver._applyDamage`, unchanged). A swap lines up same-colour cars one behind another, so a
**double bomb** takes two at once.

## Rules

- `src/game/swap.js` (pure; GameLoop and SimulationRunner use the same rule).
  - `SWAP_FROM = 6`. `swapEnabledFor(cfg)`: `cfg.swap` boolean, else `id >= SWAP_FROM`.
  - `canSwap(lanes, activeLaneCount, carA, carB)`: the two cars are in different active lanes (any
    two lanes, not only neighbours), in the same row, both on the visible road (row >= 1), and of
    different colours (a same-colour swap changes nothing, so it is refused and the turn's swap is
    not spent). Armour, speeders, plates and other traits may swap.
  - `swapCars(lanes, laneA, carA, laneB, carB)`: the two car objects trade places in the lane
    arrays, each taking the other's index. The order stays sorted because the positions are equal.
- `GameLoop.swapCars(laneA, carA, laneB, carB)` returns true when the swap happened.
  - It is refused when swaps are off for the level, the game is over or paused, a shot is in flight,
    a hit-stop is running, or this turn's swap is spent.
  - `gs.swapsLeft` is 1 at level start, after every completed turn (where `turnCount` grows, FREEZE
    turns included) and after a CONTINUE. A swap passes no turn.
  - It fires `_onSwap(laneA, laneB, carA, carB)`; GameApp forwards that to the renderer.
  - Counters: `gs.swapsMade`, and `gs.swapMultiKills` (multi-kill shots fired into a lane that a swap
    changed this turn).
- **Double bomb.** `Shooter` gets `damage: 2` and `isDouble: true`.
  - From `SWAP_FROM`, `ShooterDirector` rolls each new bomb as double with probability `doubleP`,
    set per level (`setDoubleChance`, default `DOUBLE_P = 0.4`, 0 before L6). The roll is skipped
    entirely when p = 0, so the RNG sequence of L1-5 does not change.
  - The fairness arbiter may change a double bomb's colour; it stays double.
  - The bench keeps a bomb double. A supercharged double hits 4.
- **Rainbow bomb sooner.** It clears every car of one colour and is earned from multi-kill shots.
  `RAINBOW_FROM` moves from 33 to an earlier free level that is not HARD. With double bombs,
  multi-kills happen more often, so it comes more often without other changes.

## What leaves the game

The whole bridges feature goes: `bridges.js`, `BridgeLayer`, the pair sprites and the generated
`pairSpriteGeometry.js`, `Car3D.setPairs`, the pair bias in `CarDirector`, the `bridge` /
`bridge_guide` cards, the demo op, the HowToPlay slide, the sim's bridging, and the bridge tests. A
`tests/no-bridges.test.js` test keeps it out.

## On screen

The owner's rule: every first-time mechanic gets a clear moving picture, and nothing on the board needs
reading.
- **Drag.** Drag a car onto a car in the same row. While dragging, a band runs from the car to the
  finger, and a valid target glows green. Releasing anywhere else snaps the car back.
- **Swap.** The two cars slide across to each other's lanes (about 0.3 s, a small arc), with a puff
  at each landing spot.
- **Spent swap.** A second try in the same turn makes the car wiggle and stay. The swap icon by the
  road greys out until the next turn.
- **Double bomb.** Two bombs of the same colour taped together in one slot, with no number. On impact
  the first ball hits and the second carries on into the next car.
  - It is drawn at runtime from the existing bomb sprites (two smaller balls overlapping, with the
    yellow clamp).
  - A concept page goes to the owner before the look is final.

## Teaching (L6)

- **L6 start card `swap` (a DemoCard).** Lane A holds a red bike with a blue bike behind it. Lane B
  holds a blue bike with a red bike behind it, side by side with lane A's blue one. The hand swaps the
  two back cars, lane A now holds red, red, and a red double bomb takes both.
- **`swap_guide` (REACTIVE [6,6]).** The hand sits on the first real useful swap on L6, and the real
  swap completes it.
- The HowToPlay SWAP slide replaces BRIDGES.

## Simulation and tuning

The sim makes at most one swap per turn: the one that most improves the same-colour runs at the
front of the lanes, weighted toward the front and toward the bombs on offer. It fires double bombs
where they take the most cars. The spawn pair bias is removed. Then all 200 levels are retuned
(`tune-levels.mjs 1-200 300 --write`).

## QA

I do all of it myself; the owner does not play-test.
- vitest.
- `autoplay.mjs` 1-200 with a SWAP check (no NaN, no lost car, at most one swap per turn, the swap is
  refused mid-shot).
- `ftue-play.mjs` across L1-10.
- Before and after captures.

The release goes to the test tracks only (Play internal + Alpha, TestFlight with test ads); production
needs the owner's go.
