# Big bomb by merging (replaces the random double bomb) — design, 2026-12-07

## Why
Owner, 7 Dec 2026: "I don't like the whole two-bomb mechanism. The look is not good, the yellow clamp
in the middle is not good, and that they just appear randomly is pretty lame." He asked for research on
how similar games give a strong bomb (Downloads\Traffic-Bomb-Research\index.html). Six top match games
(Royal Match, Royal Kingdom, Homescapes, Manor Matters, Mystery Matters, Monopoly Match) let the player
MAKE the power piece by dragging one piece onto another; none drops one at random; jam/sort games
(Color Block Jam, Pixel Flow, Screw Jam) also use fixed special pieces, never random ones. The owner
approved: "מאשר הכל" (all recommendations), so this replaces the double bomb.

## The rule
- From `MERGE_FROM = 6` the player can drag a plain bomb onto another plain bomb of the SAME colour.
  The two become ONE big bomb in the TARGET's place; the dragged (source) bomb is used up.
- Sources and targets: a column's TOP bomb or a bench bomb. Column top -> another column's top;
  column top -> an occupied bench slot; bench -> a column's top; bench -> another bench slot.
- Never merged: a rainbow bomb, a big bomb (no big + anything), two bombs of different colours.
- A merge is free: no turn passes, no limit per turn (it costs a bomb, and the column refills on the
  next advance as after a bench store). Refused while a shot is in flight or the level is over.
- A charged (supercharge) bomb passes its charge to the big bomb (either one charged -> big charged).
- Drop priority: a release over a same-colour mergeable bomb merges; everything else keeps today's
  behaviour (bench store into an empty slot, bench -> queue return onto a column of another colour,
  lane drop, snap back).
- The big bomb (`Shooter.isDouble`, damage 2, `CombatResolver._resolveDouble`) gives BOTH hits to the
  FRONT car (owner correction, 7 Dec: "a strong car takes the two hits itself"). Only when the front
  car explodes with damage left over (a motorbike first) does the rest carry into the next car, and
  only if it is the bomb's colour (the normal cascade). A plate takes one hit. Supercharged: four
  hits. The internal flag name `isDouble` stays (less churn); player-facing words say BIG BOMB.

## No more random doubles
`DOUBLE_P`, `doubleChanceFor`, `ShooterDirector.setDoubleChance` rolls and the tuner's per-level `dp`
go. Bombs are only made big by a merge.

## Teaching (one new thing per level)
- L6 becomes "Big bomb": start card `big_bomb` (an animated DemoCard: one red bomb dragged onto the
  other red bomb, they become one big bomb, it takes the two red cars lined up in a lane), then a
  guided first merge (`big_bomb_guide`, REACTIVE [6,6]): hand from one same-colour column top to the
  other, completed by the real merge. L6's opening is scripted so two column tops share a colour and a
  lane has two cars of that colour lined up.
- The car swap moves to L17 (`SWAP_FROM = 17`, L17 was a practice level): its card `car_swap` and the
  guide `car_swap_guide` move with it. Without random doubles the swap's whole point is lining two
  cars up for a big bomb, so the big bomb must come first.
- HowToPlay: the double-bomb wording becomes the big bomb (drag a bomb onto a bomb of its colour).

## Look
One big bomb, no clamp. The owner picks from four options (Downloads\Traffic-Bomb-Big-Bomb-Look:
A gold band, B second fuse, C glow + sparkles, D two bombs fused with a light seam). The picture is
drawn from the powerball PNG on a canvas like `twinBomb.js` today, used by Shooter3D, bench, drag
ghost and DemoCard. A merge plays a short pop (the two balls squeeze into one, flash, sound). While a
bomb is held, the bombs it can merge with glow.

## Simulation and tuning
The sim's bot merges when it pays: before firing a plain bomb of colour c at a lane whose front car
and the car behind are both c (after its swap logic, from L17), if another plain c bomb is available
among the column tops (and bench, when the sim models it), it merges and fires the big bomb.
After the 7 Dec damage correction the bot merges when the front car needs two hits (2+ HP or a plate),
or is a one-hit car with a car of its colour right behind it (mergePlanFor).
Retune `node tools/tune-levels.mjs 1-200 300 --write`.

## Done when
- Unit tests: merge rule (allowed / refused cases, charge passes, source used up), no random doubles,
  intro schedule (L6 big_bomb, L17 car_swap), sim merges when lined up.
- `npx vitest run` green; autoplay 1-40 and ftue-play 1-8 clean; screenshots of the merge on L6 and
  of the big bomb in queue, bench and ghost checked before the owner sees them.
