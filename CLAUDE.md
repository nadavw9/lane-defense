# Traffic Bomb — Project Context

> **For Claude Code: auto-loaded on every session. Read in full before any task.**

## 0. ACTIVE WORK — continue from here (any model)

An approved 3-workstream master plan is in progress (WS1 testing DONE → WS2 UI → WS3 difficulty):
1. **Status/tracker:** `docs/superpowers/plans/2026-07-02-master-plan-testing-ui-difficulty.md`
2. **Per-task HOW + work guidelines + model routing + art prompts:** `docs/superpowers/plans/IMPLEMENTATION_PLAYBOOK.md`

Route mechanical spec-execution to cheaper models; reserve Fable/Opus for design judgment
(playbook §2).

### WIN-STREAK GIFT = BIG BOMBS IN THE TRAY (2026-12-14, branch `feat/win-streak-gift`)

Owner: "go with your recommendation" after a 14-game study (DownloadsTraffic-Bomb-Win-Streak-Research-2026-12-14;
Royal Match butler's gift, Toon Blast, Gardenscapes: the gift is ON THE BOARD at level start, 3 steps, a
loss resets). `src/game/winStreak.js`: 1 win = the next level starts with one big bomb ready, 2 = two, 3+ =
two + a FREEZE (`STREAK_TIERS`, `streakStep`, `giftLine`). Never a store item (BOMB / COLOR SWAP are sold).
`giftBigBombs(columns, n, lanes, k)` turns the TOP bomb of up to k active columns into a big bomb
(`mergeInto`), front-car colour matches first; GameLoop `giftBigBombs(n)`, the sim's `startBigBombs` (+1.8 /
+5.0 points avg over 20 levels: bands hold). Live from `WIN_STREAK_FROM = 7` (was 30), big bombs only from
`MERGE_FROM`; never on the daily. A final loss or quitting resets; CONTINUE keeps it.
- Screens share `src/screens/StreakBar.js` (3 nodes, gold ring on the step that pays, `fillTo`, `shatter`):
  pre-level card (bar + one line), win screen (fills 1.1 s after open; the achievements card waits until
  2.2 s, `WinScreen.hasStreakBar`), continue panel ("Continue to keep your win streak gift!"; RETRY / Give up
  play a "WIN STREAK LOST" break first).
- In the level: the gifted bombs punch and a "WIN STREAK GIFT!" tag pops once the board is in view: it
  waits for any level-start card, the loop pause and the spotlight (`celebrate` in `_startLevel`).
- **Bug found on the way (fixed):** GameApp told PopupQueue "a lesson is on screen" whenever an
  FTUEOverlay OBJECT existed, and `_makeFTUEOverlay` builds one on every 3-lane level, so every COMBO toast
  (POWER SHOT!, SUPERCHARGED!, COLOR BOMB!, FROZEN!, multi-kills) was silently dropped on every level since
  the 3-lane redesign. Now `ftueOverlay?.isShowing()` (`tests/ftue-overlay-showing.test.js`). The same
  `!!ftueOverlay` had also turned the drag lane tint off on every level (`dragDrop.uiOverlayActive`); the
  owner asked it back (green over a match, red over a wrong lane): same `isShowing()`, QA `scripts/_t-drag-tint.mjs`.
- Tests `tests/win-streak.test.js`, `tests/booster-unlocks.test.js`; real-tap QA `scripts/_streak-gift-qa.mjs`
  (cards 0..3, gift in the tray + tag after the card, win fill before achievements, RETRY break),
  `_t-gifttag.mjs`, `_t-frozen-tag.mjs` (COLOR BOMB! shows; control with the old line: hidden),
  `_t-card-sizes.mjs` (tallest card, L10, two phone sizes).

### HOW TO PLAY = THE MOVING CARDS (2026-12-14, branch `feat/howto-demos`)

Owner: "yes" to replacing the static How-to-play slides with the moving first-time cards, only for
what the player has reached. `HowToPlayOverlay` (opened from the goal-bar ?, pause, Settings) now
pages through `DemoCard`s with `opts.nav` (back / NEXT / GOT IT on the last / i of n / close X) and
`opts.instant` (no entrance on a page turn); it opens on the NEWEST topic. The list is
`src/screens/howToTopics.js`: `HOW_TO_KEYS` in teaching order, each topic's first level read from
`introSchedule` (never shown before the level that teaches it); `basics` (match the colour, every
shot moves the traffic) is its own first page in `demoScenes.js`. Level = max(highest won, level in
play) (`GameApp._howToLevel`); the daily falls back to the basics. Static slides, `ART` and
`swapArrows.js` are gone. Tests `tests/how-to-topics.test.js`; real-tap QA `scripts/_howto-shots.mjs`
(`ALL=1` shoots every page); `_nav.howTo()` = { index, count, key }. A new first-time card must be
added to `HOW_TO_KEYS` (the test fails on a key with no scene).

### SAFETY NET ON L1-2 (2026-12-12, branch `feat/safety-net`)

Onboarding research (12 games, `traffic-bomb-ads/research/2026-12-10-onboarding-research.md`): the
first levels of the best puzzle games cannot be lost, and the lesson is shown at the critical moment
(Candy Crush's tutorial hand). Careless play lost L2 ~7%. Level flag `safetyNet` (L1, L2):
`TrafficRules.holdAtLine(cars, maxRow)` runs after the traffic move and before `resolveBreach`, in
GameLoop AND the sim: a car that would cross stops ON the line, the cars behind queue. GameLoop
`_onSafetyHold(lane)` -> GameApp: `FTUEOverlay.showHoldHand(colFn, lane)` (the L1 hand, any lane,
"Stop the closest car first!") + heartbeat; no matching bomb on offer = no hand. Test
`tests/safety-net.test.js`; real-game QA `scripts/_safety-net-qa.mjs` (worst careless player:
net off = loss after 9 shots, net on = won). L3 (owner's pick, 13 Dec, PR #62): two cars per lane (was three), careless
90% / careful 100% (was 50% / 94%), `tests/l3-band.test.js`, `scripts/_l3-probe.mjs`, `_l3-qa.mjs`.

### CAR SWAP + BIG BOMB BY MERGING (2026-11-29 swap; 2026-12-07 merge, branch `feat/merge-bomb`) — read first

**2026-12-07: doubles are no longer random.** A big bomb (the old double, `Shooter.isDouble`) is made
only by dragging one plain bomb onto another of the same colour (`src/game/mergeBomb.js`, from L6;
spec `docs/superpowers/specs/2026-12-07-merge-bomb-design.md`). The random double roll, `DOUBLE_P`,
`doubleChanceFor`, `setDoubleChance` and the tuner's `dp` lever are removed. **The car swap moved to L17**
(`SWAP_FROM = 17`): lining cars up pays only with a big bomb, so the merge is taught first.

Owner idea (28 Nov): two cars in the same row switch places, replacing bridges; strong multi-hit
bombs should come easier. Owner rules: a swap costs NO turn ("a car keeps its distance to the finish
in any lane"); ONE swap per turn; a double bomb is TWO BALLS (29 Nov, after the sim showed overflow
damage made the swap useless: only motorbikes carried a hit over). Spec:
`docs/superpowers/specs/2026-11-29-car-swap-design.md`.
- **Rule** `src/game/swap.js` (pure, GameLoop + sim): `SWAP_FROM = 17`, `canSwap` (different active
  lanes, any two, same row, row >= 1, different colours), `swapCars` (the two car objects trade
  places in the lane arrays), `swapOptions`,
  `bestSwapForShot` / `swapFor` (the sim's diligent swapper). `GameLoop.swapCars` refuses mid-shot or
  when `gs.swapsLeft` is 0; refilled where `turnCount` grows and on CONTINUE; a PAUSED loop takes it
  (the L6 guide pauses the game). `gs.swapEnabled / swapsLeft / swapsMade / swapMultiKills / swappedLanes`.
- **Big bomb** (`Shooter.isDouble`, damage 2; made ONLY by a merge, `mergeInto`; never generated):
  `CombatResolver._resolveDouble` — ball 1 is a normal bomb on the front car, ball 2 hits the car
  right BEHIND it only if it is the bomb's colour (else lost); a supercharge doubles each ball.
  Picture: `src/renderer/twinBomb.js` (look C: one powerball on a colour aura + three sparkles): Shooter3D queue,
  bench, drag ghost, DemoCard (`'Red*2'` in a scene's bombs). No number on it.
- **On screen** (owner, 29 Nov, after a 13-game survey: no game draws a line for a swap, the picked
  object itself moves): drag car onto car (`DragDrop` state `'swapping'`, `getSwappable/canSwapNow/
  onSwap/onSwapDrag/onSwapRefused`). The held car LIFTS and rides under the finger along its row
  (`Car3D.setSwapHold`); over a legal partner, the partner slides into the held car's lane as a
  preview (`Car3D.setSwapTarget`), back if the finger leaves; on release `Car3D.swapGlide` settles
  both (arc scaled by distance) with a puff each. NO line, rings or arrows on the board; a refused
  touch (swap spent) is `Car3D.wiggle` + a sound. (The arrows glyph `swapArrows.js` was deleted with
  the static HowToPlay slides, 2026-12-14.) QA: `_swap-cancel-probe.mjs` (let go elsewhere = home, unspent).
- **Teaching**: L6 start card `big_bomb` (merge, then a big bomb takes two cars), `big_bomb_guide` REACTIVE
  [6,6] (hand on the real column tops, completed by the real merge). L17 start card `car_swap`,
  `car_swap_guide` REACTIVE [17,17] (hand on the first USEFUL real swap, completed by the real drag),
  speeder demo rewritten (HOW TO PLAY replays the `car_swap` card from L17). UI word is SWITCH (COLOR SWAP is
  the recolour booster). L6 is named "Switch".
- **Rainbow bomb from L22** (was L33): `RAINBOW_FROM`, intro card, world-2 teaser.
- **Removed**: bridges.js, BridgeLayer, pairSpriteGeometry, the 108 pair sprites, `setPairs`, the
  pair spawn bias (PAIR_P), bridge tests; `tests/no-bridges.test.js` keeps them out.
- **Sim + tuning**: the sim swaps before a double (and a power shot) when that lines a colour up,
  places doubles where they line up (`_lined`), probe-only `swapPolicy: 'never'`. Probe
  `scripts/_swap-probe.mjs` (on / doubles only / off). Retuned `tune-levels.mjs 1-200 300 --write`:
  194/200 in band (L57 a bit easy; L79, L86, L119, L124, L157 below), goal scale avg 0.56.
- **QA**: `_swap-shots.mjs` (real mouse drag, refused second swap, double into a lined lane, demo
  frames), `_swap-guide-qa.mjs` (L6 guide), `autoplay.mjs` with `SWAP=1` (swapTwice, swapLeftBad,
  laneUnsorted, nanPosition, hiddenCar, doubleSecondMiss). `_nav.swappable() / usefulSwaps() /
  swapState() / makeSwap(laneA,rowA,laneB,rowB) / tutorialId()`.

### THE COLOUR WORLD (2026-11-28, branch `feat/colour-world`) — replaces City Repair, read first

Owner: "the building repair at the end of each level is not understood". Every map page starts in
black and white; each level WON paints the map up to it; the world's last level floods the whole
map with colour ("COLOR RESTORED!") before the world-complete trophy and gift. Look approved from a
concept page (Downloads\Traffic-Bomb-World-Colour-Concept).
- Geometry is pure: `src/screens/mapColour.js` (`colouredCount(page, isWon)` = won levels from the page
  start, `colourRegion(page, p)` rects + paint blobs for coverage p in [0, n], fractional p = paint
  mid-flow). `tests/map-colour.test.js` pins: empty at 0, whole page at n, won nodes + their house
  plots coloured, next node grey, and paint only spreads as p rises (no splash ever disappears).
- `LevelSelectScreen`: `mapScene` (backdrop) twice, grey (`greyFilter`) under colour masked by
  `drawColourMask`; `mapHouses` puts a BUILT house on every plot, whole, grey until its level is
  won (a house is never cut by the paint edge). A first win (`cityAnim = { building: levelId }`, set
  in GameApp only on `firstClear`) drops a paint bomb on the node, bursts paint drops and flows the
  colour (`PAINT_DROP` + `PAINT_FLOW`); the car drive waits (`D.delay`). A tap lands it (`_finishPaint`).
- `WorldCompleteScreen` phase `'colour'` first (last paint, flood circle from the last node, title),
  then `'complete'` as before; `_showWorldComplete` clears the map's paint so it does not play twice.
- Win screen row is `COLOR RESTORED` (the level's house, grey -> colour pop). Losses no longer
  damage anything (`damageBuilding` call removed). `cityState` stays in the save, unread by the map.
- Review: `scripts/_colour-shots.mjs` (map, paint frames, win row, world finale).

### FIRST BREACH LOSES + REACHABLE STARS (2026-11-26, branch `feat/no-barriers`) — read first

Owner (device play): "a first car passing the finish doesn't fail the level, that seems weird and not
clear ... I thought I was going to lose"; and "3 stars is unreachable, I always get 1". Research: the
rule is PvZ's lawnmower, but there the mower is visible; the owner chose to REMOVE it (not make it
clearer). Now:
- **No lane barriers.** `TrafficRules.resolveBreach(cars, maxRow)` returns `{ breached }`; the first car
  past the line is the loss (GameLoop and the sim). Barrier state, `Road3D` lane blocks,
  `BarrierIntroCard`, the `barrier_down` card and `_barrier-shots.mjs` are gone;
  `tests/no-barriers.test.js` keeps them out. CONTINUE is the only second chance. Captures:
  `scripts/_breach-shots.mjs` (works on any build: before/after pairs).
- **Tuner levers** (`tools/tune-levels.mjs`): `levelDsl.tuneTraits(traits, goals, ts, gb)` — `ts`
  thins only traits NO goal asks for, `gb` (new field in `lateTuning.js`) boosts a trait goal's own
  cars (thinning them made trait-goal levels drag on: L124 23% -> 7%); the tuner keeps the boost that
  wins most (volatile/mender goals are hazards). `GS_LO` 0.5 -> 0.3. Result: 197/200 in band,
  average goal scale 0.60 (was 0.81 with barriers): levels are ~25% shorter. Below band, flagged for
  device play: L86 (42%), L119 (25%), L169 (44%); lights are not the cause (probed).
- **Live car mix ramps with goal progress** (was: every live car spawned with phase `CALM`, while the
  sim ramped CALM -> CLIMAX, so real levels were far lighter than tuned and scored below the sim's
  lowest win). `GameLoop._step` drives `phaseMan` by `levelDuration x _goalProgressPct()`, never the
  clock; `tests/spawn-phase-parity.test.js`.
- **Scoring** (owner chose "bonus only on kills"): the combo bonus is paid per car DESTROYED
  (`shotPoints`: k x (car + combo) + (k-1) x multiExtra); a shrink hit pays nothing but extends the
  combo. Paid per hit, chipping at big cars out-scored picking cars off (real bot: 87% kill shots vs
  the sim's 65%, scored below the 2-star line).
- **Stars from the goal, not percentiles**: `starTargetsFor(goalCars)` = [goal x 100, 70%, 90% of
  `cleanGamePoints(goal)`] (the goal's cars destroyed with the combo never broken). `starTargets.js`
  and `tools/tune-stars.mjs` are deleted; nothing to regenerate after a retune.
  `tests/stars-reachable.test.js` pins >= 50% three-star careful wins on 11 sampled levels.

### BRIDGES, DEMONSTRATIONS, A BENCH THAT FILLS (2026-10-31, branch `feat/bridges`) — BRIDGES REMOVED 2026-11-29 (CAR SWAP above); demos and the bench stand

Owner (a friend at L10: "easy, repetitive, no thinking"; testers skip every card): "for two cars to
be hit you must CREATE A LINK between them; assume people forward every explanation without
reading; the number at the side is not understood; only two bombs go into the slots". Spec:
`docs/superpowers/specs/2026-10-31-bridges-design.md`. What changed:
- **BRIDGES replace the automatic chain reaction** (`src/game/bridges.js`, `BRIDGES_FROM = 6`;
  `spread.js` deleted, `tests/no-spread.test.js` keeps it out). A bridge joins two cars in ADJACENT
  lanes, SAME colour, SIDE BY SIDE (same row), both on the road (row >= 1), neither armoured; any
  row, not only the front. The player makes it by DRAGGING one car onto the other (`DragDrop`
  state `'bridging'`, `_hitTestCar`, callbacks `getBridgeable / onBridge / onBridgeDrag`); free, no
  turn passes. A bridge is a PAIR: a bridged car takes no second bridge (`inBridge`,
  `eligiblePairs(lanes, n, bridges)`; the pair is one baked vehicle, so no triples). A hit on a
  bridged FRONT car lands the same rung(s) on its partner, even a non-front one (`bridgeHits`, in `GameLoop._resolveShot`
  right after `CombatResolver.resolve`; kills are part of the shot: score, goals, combo, streak).
  A bridge breaks when rows differ (speeder), colours differ (chameleon) or a car leaves
  (`pruneBridges`: silent after hits/clears, `_onBridgeSnap` after advances). State:
  `gs.bridges[]` (car OBJECTS; cars have no id), `gs.bridgesEnabled`, `bridgesMade`, `bridgeKills`.
- **On screen — the pair is ONE vehicle** (owner, same day, after rejecting a beam, a plank and two
  cars touching with a hitch: "a new visual of two connected cars as one unit, not an extra layer
  on top; it should just be two cars before"). `render-3d-sprites.mjs pairs` bakes
  `public/sprites/designed/pair-<l>-<r>-<color>[-sl|-sr].png` (unordered rung pairs small < big <
  jeep, six colours, speeder flames on the left/right car; the yellow coupling clamp from
  `JOINT_HD.clamp`, cars pulled half-way together, `studio.pair()`), and GENERATES
  `src/renderer3d/pairSpriteGeometry.js` (`tests/pair-sprites.test.js` pins coverage). `Car3D.setPairs(gs.bridges)`:
  the two singles slide to their slots (~0.3 s), hide, and the pair plane takes over (mirrored for
  the other type order; a hit swaps the combination with a pop; death/snap brings the singles back
  in their slots and they slide home); `onPairJoined` fires at the swap. NOTHING marks a linkable
  pair at rest. `BridgeLayer` draws only moments: a one-off pulse when a pair BECOMES linkable
  (not the opening board), the drag band (green over the partner), gold rings on the drop, sparks
  at the seam on join, a crack on snap, a flash on blast (`GameRenderer3D.onBridgeBlast`). The
  DemoCard `bridge` op and the HowToPlay slide use the same pair sprites. Review:
  `scripts/_pair-shots.mjs`; concept sheets `scripts/_pair-concept.mjs`, `_wide-concept.mjs`.
- **Spawning for bridges**: `CarDirector.setPairBias(PAIR_P = 0.45)` copies the previous lane's
  arrival colour at the same row (`generateCar(..., neighbourColor)`; GameLoop `_refillLanes` /
  `_primeInitialCars` and the sim pass it); `SPEEDER_BOOST = 1.6` (cap 0.6) in `setTraits`.
- **The sim is the diligent bridger**: every eligible pair bridged each turn, hits mirrored,
  `bridgesMade / bridgeKills` in the result; the bench model digs while there is room.
  Retuned: `tune-levels.mjs 1-200 300 --write`, `tune-stars.mjs`, report regenerated.
- **Every notice is a demonstration**: `src/screens/DemoCard.js` (one shell + a mini board with the
  real sprites + a scripted loop) and `src/screens/demoScenes.js` (one scene per guide key, 22 of
  them; `tests/demo-scenes.test.js` pins coverage and shape). `GameApp._presentGuide` opens a
  DemoCard when `hasDemo(key)`; only `second_colour` (hand on the real column) and the guided
  first bridge stay text + hand. L6 start card `bridge`; `bridge_guide` (REACTIVE [6,6]) pauses
  through `TutorialOrchestrator` (id `'bridge'`) with the hand on the REAL pair, completed by the
  real drag (`onBridge -> completeIfActive`); `speeder` demo (REACTIVE [9,9]) on the first flame
  car. HowToPlay has a BRIDGES slide. Captures: `scripts/_pair-shots.mjs` (replaced `_bridge-shots.mjs`),
  `scripts/_demo-cards-shots.mjs` (+ `_nav.showDemo(key)`, `_nav.bridges/bridgeable/makeBridge`).
- **Board clarity**: the step ruler's number is gone (a coloured dot rides with the nearest car);
  the L1 tour is GOAL / RED LINE / YOUR BOMBS.
- **Bench**: every empty slot takes a bomb in the same turn (`_handleBenchDrop` neither gated by
  nor consuming `queueActionUsed`; the bench->queue return keeps one per turn, and a store before
  it no longer blocks it: `tests/bench-return-after-store.test.js`). Probe: `scripts/_bench-probe.mjs`.
OWNER RULE (standing): every first-time mechanic gets a clear moving picture; nothing on the board
that needs reading.
- **Night QA 2026-11-01** (owner: "a huge run for all the bugs we have not found"): two fresh
  reviewer subagents + `autoplay.mjs` with `BRIDGE=1` (bridges every eligible pair, checks
  staleBridge / doubleBridge / pairNeverJoined / hiddenSingle / nanPosition / bridgeHitMiss),
  autoplay 1-200, ftue 1-20, booster-qa, economy-qa. Fixed (PR #28, `tests/bridges-night-fixes`):
  carry-over kills pass their hit across the bridge; a volatile through a bridge surges from its
  own lane; CONTINUE breaks every bridge (the bot showed stale pairs after every rescue); the sim
  prunes after BOMB; the guided first bridge releases a dead/moved pair; the breach check resolves
  every lane before the loss; a paused loop refuses deploys. Owner answers (2026-11-12): there is
  no wrong-colour shot (a mismatched drop bounces back to its column before it fires), so the Hot
  Streak needs no rule for one; return + store on the bench in one turn is allowed. Run bots only while no src file is being edited (an HMR reload kills every run).

### LANE BARRIERS, WAVES, HONEST DIFFICULTY (2026-10-30, branch `feat/lane-barriers`) — barriers REMOVED 2026-11-26 (above); waves and the rest stand

Owner (device play): "levels are too short and too easy, I never failed one; the supercharge is too
strong". Diagnosis (spec `docs/superpowers/specs/2026-10-30-lane-barriers-design.md` §1): the tuner
had cut goals to its 0.4 floor because the `average` sim bot mis-drops 18% of bombs and "cycles"
columns, neither of which the real game allows (a mismatch bounces back), while the live game ran an
invisible CRISIS assist (a matching bomb injected whenever a car passed 70% of its lane) that the sim
never modelled. What changed, all on master after this merge:
- **Lane barriers** (`TrafficRules.resolveBreach`, one rule for GameLoop and the sim): every lane
  starts a level with ONE barrier at the breach line. The first car through a lane crashes into it
  (car and barrier gone, NOTHING credited); the next car through that lane is the loss. A CONTINUE
  restores no barrier. `gs.barriers[]` / `gs.barriersLost`; `GameLoop._onBarrierSmash` ->
  `GameRenderer3D.onBarrierSmash`, `Road3D.setLaneBlocks` (beam or stump, synced per frame),
  `barrier_down` card (reactive window [1, 200]: the first smash is the moment). Tests that are
  about the breach itself play with `gs.barriers.fill(false)` and say so.
- **Waves** (`TrafficRules.waveHeft / waveLaneTarget / waveTagAt / wavesFor`): from L10 a level
  runs calm -> WAVE 1 -> lull -> WAVE 2 -> lull -> FINAL WAVE (three crests on big waves), keyed on
  goal progress; `CarDirector.setWaves` is set by GameApp and the sim. Replaces the final rush.
- **Supercharge at 5 kills in a row** (`STREAK_TO_CHARGE`), **BOMB every 10 kills** (`KILLS_PER_BOMB`).
- **CRISIS assist removed** (director, loop, renderer, audio, achievement, tests;
  `tests/no-crisis.test.js` keeps it out). The viability guard (FR-1) is the honest floor.
- **The sim plays the player's game**: profile `human` (accuracy 1, no cycling, boosterIQ 0.90)
  is the tuning reference for `balance-sim`, `tune-levels`, `tune-stars` and `tools/bands.mjs`
  (L4-9 70-80, L10-26 62-72, L27-45 58-68, -2 per later world; hard -15, super hard -25, relief
  +6). Known gap: the bot does not use the bench. Goal scale may grow to 2.5 (floor 0.5).
- **Drops**: `DragDrop._hitTestLane` accepts a release down to the bottom of the hazard stripe
  (`projection.laneDropBottomY`); a drop while the previous shot is in flight is PENDING (waits up
  to 0.8 s, fires when the lane frees, bounces if the front car changed colour, never into a paused
  game). A refused column deploy snaps back.
All 200 levels and star targets retuned (`tune-levels.mjs 1-200 300 --write`, `tune-stars.mjs`).
Numbers are the owner's first call; he refines after device play. Captures: `scripts/_barrier-shots.mjs`.

### L1 TEACHES THE COLOUR MATCH (2026-10-27, branch `feat/l1-two-colours`)

Owner: "on L1 the single lane can already have 2 colours: start with a few reds in a row, then the
first blue, with a specific presentation when that happens" (blue bomb on offer from the start).
L1 is now ONE lane with TWO bomb columns (`colCount: 2`, red + blue) and a scripted opening:
`firstColors: ['Red' x5, 'Blue']` (LevelManager) -> `CarDirector.setColorScript` (set at every level
start by GameApp AND SimulationRunner, so the sim plays the same run). The first blue car reaches
the front after five reds; `GameApp._teachSecondColour` (from `_onAdvance`) shows the
`second_colour` card once (introSchedule REACTIVE_WINDOW [1,1]): "A BLUE CAR!", gold ring on the
blue column, hand dragging it onto the car. `first_miss` window is [1,2]. L2 is "Second lane" and
its card is `lane_2` only (one new thing per level still pinned by `tests/intro-schedule.test.js`;
`multi_color` card removed). colCount != laneCount is new geometry: `Shooter3D` now places the
columns by the COLUMN count (`_placeColumns`, run by `setActiveColCount`; `setLaneCount` only
re-fits), the 2D tray spans max(lanes, columns), the YOUR BOMBS ring spans the outer columns, the
L1 hand demo reads the registry per frame and starts on the bomb that matches the front car
(`demoColumn`), and the depot's launch bays follow the columns (`backdrop.js` `L.colXs`;
`render-3d-sprites.mjs backdrop world1 b 1 2` re-baked `backdrop-world1-b-1.jpg`). Bakes on this
Windows box: `BAKE_HEADED=1 STUDIO_URL=http://localhost:5180/tools/art/studio/studio.html`
(SwiftShader bakes a blank frame here). `regression-level-start` allows L1's colCount 2.
Retuned L1-2 (100%), stars regenerated. QA: `scripts/_l1-second-colour-shots.mjs`; `ftue-play.mjs <out> 2`
wins L1 and L2 with real drags.

### CHAIN REACTION ACROSS LANES (2026-10-27, branch `feat/chain-reaction`) — SUPERSEDED by BRIDGES (2026-10-31, above); provenance only

Owner: "the game feels boring, only 3 lanes, not much room for thinking and creativity, see what makes
other lane-defence games interesting". Diagnosis: every turn had ONE right answer (match the colour,
shoot). What the good match/defence games have is a safe move and a clever move on the same board,
with the clever one paying more (match-3 clusters, PvZ setups). So: a car that EXPLODES passes one
hit to the FRONT car of each neighbouring lane when it has the same colour, and a neighbour that
explodes passes it on (`src/game/spread.js`: `spreadAcross`, `SPREAD_FROM = 6`, `spreadEnabledFor`).
A neighbour that only shrinks, a different colour, armour or an empty lane stops it. Only FRONT cars
take part, so the ORDER of shots matters (clear the odd colour in the middle first, then one shot
takes the row). Every correct shot still moves traffic, so cars destroyed PER SHOT is the resource.
Chain kills are part of the shot: `kills` (multi-kill bonus 50 each, score.js), goals, `_onHit`
escalation, rainbow multi-kill count. NOT the 3-kill FREEZE earn (that stays on `res.kills`, the
lane's own carry-over: the sim never modelled a freeze per chain). GameLoop `_onSpread(hits, laneIdx,
srcPos)` -> GameApp -> `GameRenderer3D.onSpread` (arc of sparks `Particles3D.spawnArc`, flash, then
the neighbour's explosion, 90 ms per lane) + a "CHAIN xN!" tag; the kill explosion now lands at the
cached front position (it used to draw on the car behind). `SimulationRunner` applies the same rule
(`spreadOn`, `spreadKills` in the result) and ALL 200 levels + star targets were regenerated
(`tune-levels.mjs 1-200 300 --write`, `tune-stars.mjs 1-200 300 --write`). Taught by the
`chain_reaction` card on L6 (introSchedule, guideContent; L6 "Chain reaction", authored total(10),
sits a little above its band like L1-3). Off before L6 (`gs.spreadEnabled`, set per level like the
Hot Streak). QA capture: `QA_URL=http://localhost:5180/ node scripts/_spread-shots.mjs <outDir>`.

### ONE-HIT LADDER MODEL (2026-10-12, branch `feat/one-hit-model`, NOT merged) — read first

Bombs are exactly one hit and carry no number. A car's HP is its size: van 3 -> car 2 -> motorbike 1,
each matching hit shrinks it one rung. Every correct shot still advances traffic, in HALF-row steps
(`STEPS_PER_ROW = 2`, `TrafficRules.stepSize`). Bosses are gone (big-wave levels instead, `milestone: true`).
Streak = 3 shots IN A ROW that each destroy a car (a shot that destroys nothing resets it; a multi-kill is one step). There is NO queue reorder/swap (removed 2026-10-16); the bench is the only queue action. Retuned after both changes. Mender heals one rung per two quiet moves. All 100 levels are sim-tuned
via `node tools/tune-levels.mjs 1-100 300 --write` (writes `src/game/lateTuning.js`; L1-40 overlay is applied in
`LevelManager`). Design and numbers: `docs/ONE_HIT_MODEL.md`. Anything below that talks about bomb
damage numbers, boss levels (L10/20/30/40 as bosses), FR-3/FR-4 or the BOMB booster's boss rule describes the
OLD model and is provenance until this branch merges.

### BIG BOARD (2026-10-17, branch `feat/big-board`) — 5 rows x 4 steps

`TrafficRules.BOARD_ROWS = 5`, `STEPS_PER_ROW = 4` (was 8 rows x 2). Same road length, so every car is
1.6x bigger; 20 steps from the far end to the breach. Opening is staging row + 2 visible (`[0,1,2]`).
All levels retuned with `node tools/tune-levels.mjs 1-100 300 --write`. Sim harnesses must pass the
level's `stepsPerRow` (whole-row steps on a 5-row board breach almost at once). Also on this line of
work: win streak (`src/game/winStreak.js`), bench drop-into-slot, HARD LEVEL banner, 3-card L1 tour,
US spelling + COLOR SWAP naming, `android-release.yml` (signed AAB as a private artifact; secrets set).

**Phone updates = Play internal testing (2026-10-18, same as The Math Wolf).** `android-release.yml` (workflow_dispatch,
inputs ads/track/status) builds the signed AAB and uploads it with `r0adkll/upload-google-play` to the `internal` track
using the `PLAY_SERVICE_ACCOUNT_JSON` secret (service account `play-upload@trafficbomb-ci...`, invited in Play Console
with Release to testing tracks). Dispatch on the branch to ship: `gh api -X POST
repos/nadavw9/lane-defense/actions/workflows/android-release.yml/dispatches -f ref=<branch> -f 'inputs[ads]=test'
-f 'inputs[track]=internal' -f 'inputs[status]=completed'`. Testers = the "Traffic Bomb testers" list; versionCode = 100 + run
number (105 = first internal upload). The debug APK (android-apk branch) cannot sit on a phone that has the Play build.

### FTUE PACING (2026-10-22, branch `feat/early-pacing`) — one new thing per level, no quiet level needed

First spaced on 2026-10-18 after research on the top Play Store puzzle games (one new thing, a
practice level between). On 2026-10-22 the owner found the result boring ("we remain with 2 colours
and 3 lanes, too easy and doesn't change": the third colour only arrived at L16), so the practice
level between new things was dropped and everything was pulled forward. Rules still pinned by
`tests/intro-schedule.test.js`: at most ONE new thing per level, nothing new on a HARD level.
A second pass the same day (owner: until L7 "no thinking, just drag the bombs with 2 available
options so you always pass") moved the third lane to L3 and the third colour to L5.
Schedule (LevelManager L1-40 header): L1 bomb + colour match (two colours, one lane; `firstColors`) + BOMB booster · L2 second lane · L3 third lane · L4 car ·
L5 third color · L6 car swap + double bombs (`swap.js`; bridges until 2026-11-29) · L7 van (`CarTypes.rawBandWeights`) · L8 FREEZE · L9 speeders · L11 supercharge ·
L12 color goal · L13 bench (`BENCH_FROM_LEVEL`) · L14 armor · L16 yellow · L21 COLOR SWAP ·
L23 gift cars (`levelDsl.GIFT_FROM`) · L26 traffic light (`LIGHT_FROM`) · L33 rainbow bomb ·
L41 plated · L43 convoy · L46 mender · L48 orange · L51 chameleon · L53 purple. Bands L4-9 74-84,
L10-26 66-78 (`tools/bands.mjs`). No level has 4 lanes. `ProgressManager` INTRO_LEVEL (save
migration) must follow the vehicle schedule.
`src/game/boosterUnlocks.js` is the ONE booster schedule (BOMB L1, FREEZE L8, COLOR SWAP L21, rainbow
L33; `OFFERS_FROM = 6`: nothing offered for an ad before L6; `WIN_STREAK_FROM = 7` since 2026-12-14, was 30). No SUPER HARD before
L50 (`levelDifficulty`). Interstitials from L14 (`adPolicy`). Title: MAP from the start, DAILY L8,
TROPHIES L15, CHALLENGE L20, STATS L25 (`TitleScreen.TITLE_UNLOCK`, NEW tag until tapped). No coin
counter during play (HUDRenderer). Vehicle cards (`CarTypeIntroCard`, the shrink ladder side by side)
fire from content: car L4, van L18. Two-lane backdrops for L3/L4 baked (`backdrop world1 a|b 2`).
Title PLAY opens the next level's card (MAP is a separate button); a win's NEXT goes to the map, where
your toy car drives to the next node and that level's card opens by itself (`LevelSelectScreen` drive).
Step ruler beside the road (`StepRuler`) + step lines under the cars (`StepGrid3D`).
App icon R1 (car flung out of a BOOM over a lane): `node scripts/render-app-icons.mjs` (adaptive
background = the lane, `public/sprites/designed/app-hero.png` = the title hero). Bots: `ftue-play.mjs`.

### TRAFFIC RACE (2026-10-19, branch `feat/race`) — Candy-Crush-style race, unlocks after L30

You + 4 cartoon rivals (never presented as real players), first to win 6 NEW levels in 24 h, 3 race-only
hearts. Rules: `src/game/race.js` (pure, seeded); saved as `progress.race` (sanitized on every read).
GameApp hooks: `_startLevel` decides `_raceCounts` (frontier level, first win only), `showWin` /
`_recordFinalLoss` / pause-quit call `_raceAttempt` once per level; RescueOverlay says a continue keeps
the race heart; LoseScreen's old LIVES row now shows race hearts. Card: `src/screens/RaceScreen.js`;
map pill in LevelSelectScreen's header. Rival pace is CALIBRATED by `tests/race.test.js` (a finisher
places 1st ~49%, first race ~95%) against the band-centre win rates — retune there if bands change.
Design + survival math: `docs/superpowers/specs/2026-10-19-race-design.md`. QA: `_nav.race()`,
`_nav.setRace(r)`, `_nav.showRace()`; captures `scripts/_race-shots.mjs`.

### STARS FROM POINTS (2026-10-20, branch `feat/stars-and-goals`)

Stars no longer come from how far cars got (`maxCarPosition`, all but impossible on the big board) and a
continue no longer caps at 1. `src/game/score.js`: 100 per destroyed car + 50 per extra car in one shot +
a combo bonus on every hit (25 per correct shot in a row, cap 150). The combo is CORRECT SHOTS IN A ROW:
a hit that only shrinks a car extends it, a shot that hits nothing breaks it (a wrong-colour drop never fires: it bounces back). It is the "xN COMBO"
on screen (HUDRenderer reads `gs.scoreChain`; 2026-10-22: the screen used to show a 2-second kill
window that paid nothing, so stars felt unrelated to combos). `GameLoop._onCombo` updates the display
on shrink shots and breaks; `onKill` stays kill-only. GameLoop and
SimulationRunner score the same way. (SUPERSEDED 2026-11-26: the combo bonus is paid per car destroyed and
the targets come from the goal, `starTargetsFor(goalCars)`; see FIRST BREACH LOSES at the top.) In play the goal plaque's bar is a gold STAR BAR (stars evenly spaced,
`starBarFill`); the win screen shows a SCORE row. Level card says the goal in words (`src/screens/goalText.js`);
the L1 tour has a MOVES LEFT card on the step ruler.

### WORLD COMPLETE + SUPERCHARGE PER BOMB (2026-10-24, branch `fix/supercharge-bench`)

**World complete** (owner: "finished L15 and just went into L16, no transition"). Rules in
`src/game/worldComplete.js`, screen `src/screens/WorldCompleteScreen.js`, wired in GameApp
`_showWorldComplete`. On the FIRST clear of a world's last level (never a replay, never the final
level), NEXT or MENU on the win screen plays: WORLD COMPLETE (finished world's map, trophy, stars
x/45, a gift to tap) -> gift opens (+100 coins + 1 of each booster the player has by the next world,
credited before the screen shows) -> next world card (name ribbon on its map, one TRUE line on what is
new there: `WORLD_TEASER`, keep it in step with introSchedule / LateLevels) -> LET'S GO -> the existing
map drive -> next level's card. Once per world (`seenUnlocks['world_<page>']`). Taps ignored for 0.4 s
per phase; back key steps through (`skip()`). QA: `_nav.showWorldComplete(levelId)`, `_nav.worldSkip()`,
`getScreens().world` (phase). Captures: `scripts/_world-shots.mjs`. Research basis: Royal Match area
chest, Candy Crush episode outro, Cut the Rope box complete.

**Supercharge belongs to bombs** (owner rule, same day). Earning it charges the bombs in the FRONT
ROW at that moment (`GameLoop._chargeFrontRow`, `Shooter.charged`). A charged bomb moved to the bench
keeps it; the bomb that rises in behind it does not. Firing ANY charged bomb is the power shot and
clears the charge on all of them (bench included); firing a plain bomb leaves it. `gs.streakCharged`
= any charged bomb left. The rings (StreakMeter anchors) draw only on charged bombs. The sim still
models "next shot is charged" (it never benches a charged bomb, so the numbers match).

### MERGED 2026-10-26: iOS (#20) + art polish (#21) — one session owns Traffic Bomb from here

The owner merged both and asked that ONE session (his local Claude Code session) carry Traffic Bomb
from now on; the cloud session that built #19-#21 has stopped. #21 is visual chrome only: the
art-bot stack (confetti ribbons, traffic-light housings, lose frame, How-to-Play well, button
9-slice, batch 1c icons, car-type card, onboarding hints, transition easing, raised title PLAY)
plus `PremiumUI.pill()` / `PremiumUI.tag()` — use them for any capsule label, counter or NEW/FREE
tag instead of a hand-drawn roundRect. Before/after for every pass: `docs/review/art-*/`.
Leftover hand-drawn chrome still on the list (most visible first): FTUEOverlay hint banner, map
stars plaque + RACE pill, Shop tiles, DailyReward tiles; kit gaps: toast, toggle, slider; missing
icon sprites: map, lock, pause. Open owner steps: AdMob iOS app + units, then Apple keys
(`docs/store/APPSTORE.md`).

### iOS / APP STORE (2026-10-25, branch `feat/ios`)

`ios/` is the Capacitor 8.3 iPhone project (Swift Package Manager, no CocoaPods; iPhone only,
portrait, no status bar). Keep `@capacitor/ios` on the SAME version as core/android (8.3.0 pinned).
Built on GitHub macOS runners by `.github/workflows/ios-release.yml`: every push touching `ios/` runs
an unsigned compile check (notices report Xcode, SDK, bundle); `upload=testflight` archives with
automatic signing via an App Store Connect API key (secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`,
`ASC_KEY_P8_BASE64`, variable `APPLE_TEAM_ID`) and uploads to TestFlight. Ads: Info.plist reads
`$(GAD_APPLICATION_ID)` (Google's sample iOS app ID until variable `IOS_ADMOB_APP_ID` exists); iOS
ad units come from variables `VITE_IOS_REWARDED_AD_ID` / `VITE_IOS_INTERSTITIAL_AD_ID`, and until
BOTH exist iOS serves test ads even in a live build (`AdManager.testAdsFor`). The ATT prompt runs after
UMP consent, before the first ad. Icon + launch image: `node scripts/render-app-icons.mjs ios`.
App Store screenshots (1320x2868): `node scripts/store-art.mjs <raw> docs/store/appstore ios`.
Listing, age rating, privacy label and the owner's Apple steps: `docs/store/APPSTORE.md`.

### GUIDE CARDS — all explanations are centre-screen, never at the top (2026-10-12)

Every tip is a `GuideCard` (`src/screens/GuideCard.js`): centred card, NEXT button, optional gold ring on a
board element, optional pointing hand. Copy lives in `src/screens/guideContent.js`: `tourSteps` (level-1 walkthrough,
shown after the splash, marked done only on the last card) and `stepsFor(key, text, geo)` (first-time cards).
`FeatureBanners.fire(key, text)` is now just a once-ever gate that calls `_presentGuide`; the pill banners are gone.
Cards run through the modal queue (loop paused, board input blocked). In-level achievements wait for the win
screen. Visual fixtures seed every tutorial as seen (`tests-visual/fixtures/game.js`); `tour.spec.js` covers the
real first run. QA hooks: `_nav.guideStep()`, `guideNext()`, `dismissGuides()` — bots must call `dismissGuides()`,
a tap at a fixed pixel does not hit NEXT. `GameRenderer3D.prewarm()` compiles the 3D scene on the title screen so
level 1 does not stare at black.

### TEACHING IS HARD-CODED TO FIXED LEVELS (2026-10-14) — never "first time the player meets X"

`src/screens/introSchedule.js` is the single schedule. `LEVEL_START_CARDS` (L2 colors, L6 third lane, L8
FREEZE, L11 supercharge, L21 COLOR SWAP, L26 color goal, L33 rainbow, L36 gift, L38 light, L43 convoy;
L1 = the tour; L13 bench = spotlight tutorial) open that level. `REACTIVE_WINDOW` lets in-play moments (first kill, wrong colour, power shot,
armour/plate/mender/volatile) fire ONLY inside their level window, so a save that unlocks L30 is never taught late.
Copy is `CARDS` in `guideContent.js`. `tests/intro-schedule.test.js` pins all of it, including that the visual fixtures
seed every card key (add a new card -> add its key to `tests-visual/fixtures/game.js`). QA: `_nav.guideTitle()`.

### PLAY THE GAME BEFORE CALLING IT DONE — QA bots (2026-09-28)

The owner found an L1 soft-lock in 5 seconds of play that 1300 green unit tests never saw.
Run the game, not just the suite. The bots drive the REAL input path (DragDrop handlers,
real canvas taps) against a dev server and flag stalls, not balance:

| script | what it proves |
|---|---|
| `scripts/autoplay.mjs <out> 1 200` (999 = the daily; `SWAP=1` plays the car swap) | every level playable to win/lose: emptyBoard, noMove, turnStuck, pauseStuck, dropRefused, rescue resumes, boosters spend, loss history |
| `scripts/ftue-play.mjs <out> 6` | brand-new save: title → map → card → real mouse drags → win → NEXT |
| `scripts/booster-qa.mjs <out>` | colour change / freeze / bomb through real taps + armed-bomb-vs-pause regression |
| `scripts/economy-qa.mjs` | shop → inventory → level → settle |

Run them against a **worktree of the commit under test on port 5174** (`QA_URL=http://localhost:5174/`),
never the dev server you are editing — HMR reloads kill a run mid-level. Headless is ~1 fps under
load at DPR 2: wait on state (`getScreens()`, `dbgRescue().built`), never on time, and use DPR 1.
Bugs these found on 2026-09-28: L1 empty-road soft-lock (row-0 staging), L4 bench tutorial input
lock, CONTINUE after a boss breach = unwinnable level, queue reorder grabbing the wrong bomb,
rainbow bombs recoloured to 0 damage.

### VALIDATION — the gates cost more than they caught; these are the rules (2026-08-08)

**1. Docs-only changes go straight to master.** No branch, no CI wait. A markdown file cannot
break the game. Includes handoffs, plan docs, register updates, and this file.

**2. Never run visual smoke locally. `npm run test:visual` is CI's job.** It does not attribute
failures on this machine and produces noise rather than signal — measured across three
consecutive clean runs with nothing else executing: a feature branch failed `layout.spec.js:77`
and `transitions.spec.js:63` twice, `master` failed three *different* specs
(`layout.spec.js:22`, `viewport-fit`, `worlds` L20) plus five flaky, and **every one of them
passes in isolation**, including both of the branch's when the two spec files are run together.
CI runs the same suite properly on clean runners. **The local gate for code is `npx vitest run`,
nothing else.**

**3. Never `gh run watch`.** Push, move to the next task, read the result when you start the
task after it. Sitting in a watch loop burns session time for no information.

**4. Branch + CI only for the deploy/merge path** — `GameLoop`, `DragDrop`, the merge sequencer,
`CombatResolver`. That surface is genuinely CI-sensitive (see below). Everything else commits to
master; if CI goes red, fix forward.

**5. Two-attempt rule.** After two failed attempts at the same thing, stop, write down what is
confirmed and what is not, move on. No third instrument, no third fix.

`CI=true` + SwiftShader ×3 locally is **retired** — it was the same ~15-minute job CI already
does, was the largest single source of wall-clock waiting, and never once caught what CI caught.

**Pages deploys are cancelled by ANY branch push** (`concurrency: group: pages,
cancel-in-progress: true` is repo-wide). Push master, then leave the remote alone until the
deploy finishes, or it dies half-way and the live bundle silently stays on the old hash.

### KNOWN LOCAL ISSUE — not a code defect

**`layout.spec.js:77` and `transitions.spec.js:63` fail in local full-suite runs.** Attributed
2026-08-08 and confirmed NOT to be a regression: they failed twice on `fix/bomb-blast-lane-shape`
(including at `a716040`, before the DragDrop guard change existed, which rules that change out),
did **not** fail on `master` — which failed three unrelated specs instead — and **both pass when
their two spec files are run together**, 9/9. Branch CI's `visual-smoke` was green on the same
commits. This is local full-suite instability under parallel workers, not a defect. Do not
"fix" it by changing game code.

### OPEN, BLOCKED ON OWNER INPUT — do not investigate further until it arrives

**Desktop "top of the HUD is cut off" (2026-08-07). STOP INVESTIGATING.** Reported twice from
real screenshots; **not reproduced in 14 configurations** — real browser-window heights *with*
browser chrome (955/880/760/739/625/600/595/500), DPR 1 / 1.25 / 1.5 (Windows 125% and 150%
display scaling), against **both** the dev server and the live Pages build. The fitted canvas box
is exact in every one (e.g. 1280×595 @ DPR 1.5 → 275×595 against an expected 275×595, top 0,
bottom 595), and the goal cards render complete. So it is **neither** candidate cause: not CSS
overflow past the fitted box, and not a mis-sized box. Both are ruled out, not merely untested.

The *bottom* half of the same report was real and is fixed (`d804019`): booster cards had 2px of
clearance above the stage bottom, labels 5px — at desktop stage scale ~0.7 that is 1.4 and 3.5
CSS px, which reads as cut off without anything being clipped.

**Needed to proceed, and nothing else will do:** the owner's window size (or simply
fullscreen-vs-windowed), **browser zoom level** (Ctrl+0 = 100% — the one environment variable
never modelled), and whether the screenshot was the live URL. Probes are committed and ready
(`scripts/_desktop-clip-probe.mjs`, `_dpr-clip-probe.mjs`, `_live-clip-probe.mjs`, `_l8-edges.mjs`)
— re-deriving them is the expensive part, so re-run them with the real numbers rather than
rebuilding. A 15th blind configuration is not evidence; see the two 2026-08-07 probe failures in
§6, which is *why* the earlier sweeps looked clean.

### BRANCH-FIRST FOR THE DEPLOY / MERGE PATH — local green proves nothing there
**Anything touching the deploy → auto-fill → merge path goes to a BRANCH and waits for CI
before it reaches master.** Do not validate locally and push to master.

Three changes have now failed CI on the same two L5 deploy tests after passing *everything*
locally — full vitest, full visual-smoke, and (under the retired recipe) `CI=true` + SwiftShader
across 3 repeats. **That local SwiftShader triple never once caught what CI caught**, which is
the other half of why it was dropped; see the validation recipe above. Two of
them reached master and had to be reverted; the third was caught on a branch, which is the
whole point. That path is the most CI-sensitive surface in the project: it is timing-dependent,
and CI's software renderer runs the game loop ~12× slower than a dev GPU, so windows that never
open locally open reliably there.

Same lesson as the SwiftShader and wait-condition rules below, one level up: **the local
environment is not a proxy for CI on this path.** Push the branch, let CI judge, merge on green.
If diagnosis outruns your budget, leave the branch pushed and unmerged with findings — that is a
clean handoff, not an unfinished task.

The workflow supports this as of `ec5b14b`: gates run on every branch, and `deploy` is gated to
`refs/heads/master` so a branch can never publish to Pages.

### BOSSES MUST BE PLAYED, NOT JUST SIMMED

**After ANY change to lane count or row count, the four canonical bosses (L10 / L20 / L30 /
L40) must be PLAYED on a real device before the change is called done.** In-band sim is
necessary and NOT sufficient.

The sim measures one thing: win rate. It cannot see whether the boss's *intended solution*
still works. A boss built around "save a column for the final wave" or "chain three merges
across lanes" can hold its win rate while the actual play pattern that made it that boss has
become impossible — fewer lanes means fewer parallel setups, and fewer rows means fewer turns
to build one. The number stays green while the identity quietly dies.

Full gate and per-boss identity notes: `THREE_LANE_REDESIGN_BATCH.md` §4.

**Device playtesting is the USER's** (changed 2026-07-26; previously the user's sister). The
loop is tighter now — he plays each deploy himself, so ship to green and tell him what to look
at.

---

## 1. THE STANDARD

Every visual change must meet **Play Store quality** before being approved. This is a hard gate, not an aspiration.

**Approval process:**
1. Screenshot from **L5 or higher** (never L1 — single lane, not representative)
2. Ask: *"Would a player downloading this from the Play Store think this looks and feels like a professional game?"*
3. If no → keep fixing. Do not commit.
4. Reference bar: **Royal Match, Color Block Jam, Toon Blast.**

---

## 2. NO COMPROMISE ON TOOLS

When the best tool for a task is not available, STOP.
Do not find a workaround. Do not use an inferior alternative silently.

The correct behavior:
1. Stop immediately
2. State clearly: "I need [tool] to do this properly.
   Please install it with: [exact install command]"
3. Wait for the user to install it
4. Only then continue

Examples of what is NOT acceptable:
- sharp not installed → using Playwright to convert SVGs (worse output, fragile)
- canvas not installed → drawing with ASCII art or inline HTML
- Figma tokens exceeded → switching to Canva without asking
- A package missing → rewriting logic to avoid needing it

The user would rather wait 2 minutes to install the right tool
than get a worse result immediately.

This applies to: npm packages, system tools, MCP connections,
API access, or any capability gap.

Exception: if two tools are genuinely equivalent in output quality,
Claude may choose either. But "it works" is not equivalent to
"it produces the best result."

---

## 3. What This Is

Hybrid-casual mobile puzzle-defense game. Cars in colored lanes advance toward the player one row per correct shot. Player drags color-coded bombs onto lanes — color must match the front car to deal damage. Turn-based grid, not real-time. 200 levels across 14 worlds (L1-40 hand-tuned, L41-100 authored in `src/game/LateLevels.js`, L101-200 — the second tour, reusing world 1-7 art — in `src/game/TourLevels.js`; all sim-tuned). Live on GitHub Pages; native Android via Capacitor.

- **Live URL:** https://nadavw9.github.io/lane-defense/
- **Repo:** https://github.com/nadavw9/lane-defense
- **App ID:** `com.nadavw.trafficbomb`

---

## 4. Mandatory Reads

Before any design, level, or gameplay change, read these in full:

- `docs/VISION.md` — **locked design contract. Do not modify without explicit user approval.**
- `docs/GAME_DESIGN.md` — level master table, difficulty rules, known bugs
- `docs/balance-report-realistic.md` — difficulty ground truth per level

Files this applies to: `LevelManager.js`, `GameLoop.js`, `ThemeRegistry.js`, `LevelSelectScreen.js`, `CarTypes.js`.

### External tooling (installed OUTSIDE this repo — NOT dependencies of Traffic Bomb)

These live in `C:\Users\dalit\tools\` and are deliberately **not** in this project's
`package.json`. **Traffic Bomb does not depend on either** — do not add them, and do not
conclude from their presence that it does.

| tool | location | invoke | when it's actually relevant |
|------|----------|--------|------------------------------|
| **OmniRoute** v3.8.50 | `C:\Users\dalit\tools\omniroute` | `node C:\Users\dalit\tools\omniroute\bin\omniroute.mjs` | An AI **gateway/router**: one endpoint in front of many providers, with auto-fallback and token compression. Relevant only when a task needs a NON-Claude model or must survive a provider outage — the existing routing (Claude.ai plans, Claude Code executes, sub-agents on haiku) already covers orchestration and model choice inside Claude. Adds provider breadth and fallback, not agent coordination. |
| **CrewAI** v1.15.12 | `C:\Users\dalit\tools\crewai-venv` (dedicated venv) | `C:\Users\dalit\tools\crewai-venv\Scripts\python.exe` or `...\Scripts\crewai.exe` | Multi-agent role/task orchestration. Verified: imports, constructs a real Agent/Task/Crew, CLI reports its version. **Needs an LLM API key to actually RUN a crew** — construction alone was smoke-tested, nothing executed. Be specific about when it earns its place: the Task-tool sub-agents already cover most orchestration inside Claude, so CrewAI is for multi-agent workflows that must run OUTSIDE a Claude session or against non-Claude models. |
| **ponytail** v4.8.4 | five on-demand skills live in `~/.claude/skills/`; the always-on ruleset is **staged, NOT active**, at `C:\Users\dalit\tools\ponytail-staged\ponytail` | `/ponytail-review`, `/ponytail-audit`, `/ponytail-debt`, `/ponytail-gain`, `/ponytail-help` — all verified loading and running | Over-engineering review: finds what to DELETE (reinvented stdlib, unneeded deps, speculative abstractions, dead flexibility). **The always-on `ponytail` skill is deliberately NOT installed.** Its description is "use on ANY coding task", so copying it into `~/.claude/skills/` IS activation — there is no separate off switch for a skill. **Rule: ON for implementation and feature work, OFF for investigation and audit work**, where the goal is complete findings rather than a small diff; running it mid-audit biases toward under-reporting. **To activate:** copy `ponytail-staged\ponytail` into `~/.claude/skills/`. **To deactivate:** delete it again. `%APPDATA%\ponytail\config.json` is set to `{"defaultMode":"off"}` so it will not auto-activate at session start even once installed — turn it on per session with `/ponytail`. |

**Python status (RESOLVED 2026-08-06).** A standalone CPython is now installed:
`C:\Users\dalit\AppData\Local\Programs\Python\Python312\python.exe` — 3.12.10, pip 25.0.1,
installed user-scope with `winget install Python.Python.3.12 --scope user` (no admin needed).

**The Microsoft Store stubs are still first on PATH**, so bare `python` / `python3` in a
plain shell still error out. Call the interpreter by FULL PATH, or use a venv's
`Scripts\python.exe`. Don't be misled by the stub's error into concluding Python is absent.

**The QGIS-bundled Python (`C:\Program Files\QGIS 3.42.2\apps\Python312`) was NOT used and
must not be** — installing unrelated packages into a GIS application's runtime breaks QGIS
and hides the dependency. Verified clean: `crewai` is absent from the QGIS interpreter.

---

## 5. Architecture

### Directory layout

- `src/director/` — headless game brain. **Never imports pixi.js or three.js.**
- `src/renderer/` — PixiJS 2D: screens, HUD, bench, drag-drop, all 2D UI.
- `src/renderer3d/` — Three.js 3D: road, cars, bombs, sky, environment.
- `src/game/` — glue: GameLoop, GameState, CombatResolver, LevelManager.
- `src/screens/` — menu/dialog/overlay screens (PixiJS).
- `src/input/` — DragDrop and pointer handling.
- `src/ads/` — AdMob wrapper (`AdManager.js`).
- `src/analytics/` — Firebase analytics.

**Director never modifies render objects. Renderers never mutate GameState.**

### Dual-renderer canvas stack

PixiJS canvas (z-front) overlays the Three.js canvas (z-behind). They share no WebGL context.

### Camera — single top-down orthographic

One `OrthographicCamera` in `Scene3D.js` renders everything. There is no perspective or dual-camera setup. `CameraFX.js` is **shake-only** (2026-10-03): **the camera never zooms** — zoom is always 1. Combo zoom-out, breach zoom pulse, level-intro zoom and the Pixi breach scale pulse were removed because the Pixi layer (sockets, taps, sparks, goal band) is anchored to rest geometry and cannot follow a zoomed 3D camera: the bomb zone drifted off its sockets for seconds after a kill, backdrop edges showed, and taps misaligned. Shake is a pure translation: `GameRenderer3D.update` sets a **zone offset** (camera shake offset + Pixi stage shake px / `PX_PER_WU`) on `Shooter3D` (balls + zone floor) and `Road3D` (depot overlay / zone floor) so the bomb zone stays locked to its sockets. GameApp pushes the stage offset every frame via `setStageOffset`. Do NOT add zoom/scale effects to the camera or stage without also moving every Pixi anchor. Dev hooks: `_nav.getRenderer3D()`, `_nav.getStage()`, `_nav.forceStageShake(t)`; verify with the NDC probe (ball vs socket deviation must be 0.00 px under shake).

### 3D Scene Coordinate System — SINGLE SOURCE: `src/renderer3d/projection.js`

```
Z = -26  ROAD_Z_FAR   — car spawn line (far/top of screen)
Z = -2.6 POS_NEAR_Z   — position-100 car stop line (front car anchor)
Z =   0  ROAD_Z_NEAR  — breach line (3D stripe anchor)
Z = bombSlotZ(0..2)     — three visible queue slots, computed from breach clearance and pitch
Z = -65  ROAD_Z_VANISHING — visual road extension (no gameplay)
```

Lane width = `CELL = 4.0` world units. For 4 lanes: X = −6, −2, +2, +6.

**All world↔screen math lives in `src/renderer3d/projection.js`** (pure, no Three/Pixi — safe for tests and input code). The camera, PositionRegistry, roadGeometry, CityEdges, and ShooterRenderer all derive from it. **NEVER hardcode a projected value** (a stale `FRUSTUM_HALF_X = 9.650` mirror once shifted every 2D overlay/tap anchor ~17px; the visual harness caught it). `laneToX(idx, n)` / `posToZ(position)` (Scene3D) and `worldXToScreenX` / `zToScreenY` / `posToScreenYProjected` (projection.js) are the only correct ways to compute positions.

### Position Registry (CRITICAL — never bypass)

`src/renderer/PositionRegistry.js` is the single source of truth for lane/column screen positions. Called from `GameApp._startLevel()` before renderers initialize. All hit-testing and overlay positioning must use the registry.

### Popup Queue

`src/renderer/PopupQueue.js` — all popups/banners/toasts route here.  
Priorities (highest first): CRITICAL, TUTORIAL, CAR_TYPE, ACHIEVEMENT, COMBO, AMBIENT.  
**No ad-hoc popup spawning.** Ever.

### Sprite paths

Always `${import.meta.env.BASE_URL}sprites/...`. Hardcoded `/sprites/...` causes GitHub Pages 404.

### Themes (ThemeRegistry.js)

| Levels | Theme | Notes |
|--------|-------|-------|
| L1–4   | morning | warm cream-gold |
| L5–8   | afternoon | deep blue sky |
| L9–12  | sunset | indigo-orange |
| L13–15 | misty | cool grey; fog near=20 minimum — do not lower |
| L16–30 | industrial | steel grey + orange hazard (World 2) |
| L31-45 | nightHighway | near-black sky, neon fog (World 3) |
| L46-60 | desert | World 4 Sun Valley (art: backdrops baked, no side strips) |
| L61-75 | frost | World 5 Frost Pass |
| L76-90 | harbor | World 6 Harbor Lights |
| L91-100 | cosmos | World 7 Starlight Strip |
| L101-200 | as L1-100 | Worlds 8-14, the second tour (`levelTheme(id - 100)`, art reused) |

---

## 6. Current State

### Tests
**2801 passing**, 1 skipped, 5 todo — 88 files (+2 skipped; the level-config audit now runs on all 200 levels). Run: `npx vitest run`. All headless (no
render tests).
Visual smoke (`npm run test:visual`, Playwright) is separate and is a blocking CI gate.

#### DELEGATE SEARCH AND MAPPING TO A HAIKU SUBAGENT — this is a rule, not a suggestion

**FIRST, CHECK WHETHER DISPATCH IS EVEN ALLOWED — these are TWO switches, not one.**

`CLAUDE_CODE_SUBAGENT_MODEL=haiku` only names **which model a subagent would use if one
were started**. It does not grant permission to start one. If the session config carries an
instruction like *"do not call the Agent tool unless the user requested it"*, dispatch is
blocked outright and every threshold below silently never fires — the rule then looks
broken when it is actually gated.

That is exactly what happened on 2026-08-06. A long session mapped 216 stash references
across 10 files, swept the tree for stale constants and inventoried dead code, and spawned
**zero** subagents. The first diagnosis written here — "habit, not task shape" — was WRONG,
asserted without checking whether dispatch was permitted. It was permission, not habit.

So: if delegation never seems to trigger, **verify the permission switch before tuning the
threshold**. When dispatch IS available, the triggers below apply.

**Spawn a haiku subagent when ANY of these is true — do not deliberate, just do it:**

1. The step needs **reading or grepping more than 3 files** to answer one question.
2. It is a **pure search / map / inventory** step whose output is a LIST, and no edit
   happens inside it (find every reference to X; which files define Y; does Z appear
   anywhere).
3. It is a **pre-edit survey** — establishing blast radius before touching code.
4. It is **auditing docs against code** across more than 2 documents.

**Do NOT delegate:** anything that edits files, anything needing this session's accumulated
context to interpret, measurement whose *method* is the hard part (the harness, the
projection probes — those failed repeatedly on subtle instrument bugs that a cold subagent
would repeat), or a judgement call the user asked ME for.

**Why a threshold rather than "consider delegating" — ONCE dispatch is permitted:** a soft reminder is exactly what was in
place, and it produced zero delegations across a very long session. Inline always feels
cheaper in the moment — the context is already loaded and the grep is two seconds. The cost
is invisible per-step and only shows up on the bill. A number removes the judgement call.

Report which steps were delegated when summarising work, so this stays visible.

#### STALE-VALUE REGISTER — the project's most-repeated bug class (7 shipped instances)

**A value copied from, or captured before, its canonical source.** Every instance passed
tests, because tests asserted the value against itself. Shipped so far:

| # | where | what drifted |
|---|-------|--------------|
| 1 | `Car3D._breachRow` | captured before configure |
| 2 | `goalCounterUI.setGoals` | called before `setActiveLaneCount` |
| 3 | `setActiveColCount` | not re-applied on rebuild |
| 4 | `BenchRenderer.benchY` | derived from ball radius, not socket extent |
| 5 | `Shooter3D._baseZ` | lazy latch, never cleared — survived every band change |
| 6 | queue-fit solver | solved for slot 3, the RETIRED stash slot |
| 7 | `DROP_START_Z` | absolute world Z; travel varied per row AND per band |

**Audited 2026-08-06. Still present, CORRECT today but fragile — check these first when
something looks misplaced:**

- **`CameraFX._baseP`** (`CameraFX.js:33`) — captured in the constructor; refreshed only by
  the explicit `setLaneCount()` hook. Correct today. Breaks the moment another path moves
  the camera without calling it. Its own comment records this bug being caught in the pilot.
- **`Shooter3D:507` stash `_baseScale`** — the same `== null` latch shape as `_baseZ`, on the
  dead stash path (see below). Harmless only because the code it serves is unreachable.
- **`APP_W = 390` / `APP_H = 844`** — hand-copied into `GameApp`, `CityEdges`,
  `TutorialOrchestrator`, `ShooterRenderer`, `SettingsScreen` rather than imported from
  `projection.js`. Stable in practice; a stage-size change would need all of them.
- **`projection.BOOSTER_BAR_TOP_Y` ↔ `BoosterBar.BAR_Y`** — a deliberate duplicate
  (projection.js must stay Pixi/DOM-free), guarded by `tests/bomb-slot-position-sync.test.js`.

**HISTORICAL DEAD SURFACE — stash retirement is complete.** The stash was unreachable and caused
the queue-fit and slot-capacity drift recorded above. Its runtime code was removed in the
stash-retirement work; `Shooter3D.SLOT_COUNT` is now 3 and the bench is a separate four-slot
storage area. Remaining stash references in this incident log are provenance, not live code.

#### HISTORICAL INCIDENT — tests that assert outcomes can miss presentation entirely
**A suite that only checks state cannot fail on a defect the player can see.** This shipped,
and then survived six weeks of the owner re-reporting it against green evidence.

The BOMB booster was converted from a ROW clear to a LANE clear. The kill model was converted
correctly and pinned by `tests/bomb-lane-only.test.js` — nine tests, all green, plus a device
check confirming "4/4 kills in-lane, 0 outside". **Every one of them asked which cars die.**

This incident is closed in the current renderer: the lane-targeted explosion path is also
implemented. The old all-lanes visual behavior described below is retained as provenance only.

At that time, the explosion had not been converted. `Particles3D.spawnBombExplosion` still fired a burst in
*every* lane, 80ms apart, left to right, and `Road3D.spawnBombRing` was centred at road centre
with a radius wider than a lane. So the player kept seeing a blast sweep the full road width and
kept reporting, correctly, "it hits 2 rows, not 1 lane" — while every test passed and every
kill-counting verification agreed the fix was in. The reviewer and the suite were measuring the
same half of the change.

Root cause was the recurring one: `placeBombOnLane` called `_onBombExplode(car.position, 1)`.
`position` is a **row scalar**. The lane was never passed, so no downstream effect *could* draw
itself in the right place — same shape as every other entry in the register above, one layer out.

**Rules when converting a mechanic:**
- Check what the PLAYER SEES, not only what the state records. Capture the frame; a kill count
  is not a picture. The screenshot loop below exists for this and is not optional.
- **Grep the VFX for the old behaviour, and read the docstrings.** `spawnBombExplosion`'s
  docstring still said *"Covers all 4 lanes with a wide shockwave"* — the bug described itself
  in plain English for six weeks and nobody grepped for it.
- A mechanic change that touches no renderer file is a red flag, not a clean diff. `bd2348d`
  ("pin BOMB to lane-only") touched `SimulationRunner.js` and two test files and no renderer at
  all. That is exactly what a half-converted mechanic looks like in `--stat`.
- When the owner keeps reporting something the tests say is fixed, **believe the owner and ask
  what the tests are not looking at.** Three separate "fixed" reports on the ball/socket bug and
  this one all had the same root shape: the assertion and the complaint were about different things.

#### SCREENSHOT REVIEW LOOP — MANDATORY before reporting ANY visual change
**Not optional. Not conditional on the change seeming small.** Before reporting any change
that alters what the player sees:

1. **Clear `docs/review/`** of prior screenshots — a stale image next to a fresh one is worse
   than no image.
2. Place the **BEFORE and AFTER** images for whatever changed this session. **The pair is the
   point** — the user needs to see what CHANGED, not just what the current state is. An
   "after" alone hides regressions; it also hides the case where nothing actually moved.
3. Write **`00-labels.txt`**: for every file, what it shows and **what to look for**.
4. **Present them for review**, with the full paths, and stop for the user's eyes.

**Why this is load-bearing, not ceremony.** Several defects in this project were caught ONLY
because the user looked at actual pixels, after headless gates and measurements had passed
clean: cars sliced by the goal band, socket rings 41% oversized at band 600, and bombs
rendering out of their slots after a band transition. Each had green tests either side of it.

It is also the loop that keeps long autonomous runs honest — without it those sessions drift
into measurement churn and instrument-building instead of shipped, verified work. If a change
is genuinely invisible (docs, tests, sim-only), say so explicitly instead of skipping silently.

**Capture the condition that reproduces the bug, not a convenient one.** The 2026-08-02
ball/socket misalignment does NOT appear on a fresh level load — only after a band transition
(L13 -> L5). A rest screenshot of L5 alone would have "proved" a bug-free queue.

#### READ THE CALL SITE — don't infer a sequence from a symptom
**Verify WHERE a callback fires before building a fix around WHEN it fires.** Two diagnoses in
the 2026-07 arc asserted call ordering without reading the actual call site, and both looked
right:
- *"`col.consume()` fires `_onAutoFill` before `_startFiring` sets `firingSlots`"* — the
  callback is not in `deploy()` at all. Its call sites are in the refill/advance paths, which
  run after `_startFiring`. A fix was authorised on this premise and would have changed nothing.
- *"the first-shot hitch is a per-level warm-up cost"* — it is **session**-scoped. Measured
  1699ms on the session's first shot, then 188ms on a different level and 274ms on the same
  level re-entered. A per-level warm-up was built against it and measured no improvement.

Same family as the four create-before-configure bugs (§0c of `GEOMETRY_MECHANICS_BATCH.md`):
unverified assumptions about *when* things happen. Grep the call sites; don't reason backwards
from the symptom.

#### VERIFICATION COST MUST BE BOUNDED — stop after two failed attempts and escalate
**If confirming a fix costs more than the fix, stop and report.** This is the most expensive
lesson in the project's history and it is a process failure, not a technical one.

The merge-ordering gate is a handful of lines with a mechanism confirmable by reading
`GameLoop`. Verifying it consumed **six sessions** and produced: five instruments that gave wrong
readings, one "live production bug" escalated to top priority and then retracted, a sanity check
that raised its own false alarm, and two reverts — while the fix the user reported sat unshipped
the whole time. No single probe was unreasonable. The failure was continuing to refine
measurement with no limit.

**The rule:** after **two** failed verification attempts on the same claim, STOP. Report (1) what
is confirmed, (2) what is not, (3) the cheapest remaining path. **Do not build a third instrument
without explicit approval.**

Weigh what a fix actually needs. A change whose mechanism is confirmed by code reading, gated by
the full test suite, and trivially revertible does not always need a bespoke harness. **The
user's own device observation is legitimate evidence** — he reported the merge animating over the
bomb shot, and that report was never in doubt while six sessions went into trying to reproduce it
synthetically.

**Bounded is not the same as cheap — FUND a budget, don't shrink the sample (2026-07-31).**
Two CI failures in a row on `boss-infra.test.js` were `Test timed out in 5000ms` — vitest's
default — not assertion failures. Both were fixed by giving the test an explicit budget, and
both are deliberate:

| test | cost | budget | why not just sample less |
|------|------|--------|--------------------------|
| L10 supply-bias | 600 sims (2 configs x 300 seeds) | `30_000` | seeds were raised 150→300 precisely so a 2pt margin is signal rather than noise; cutting them back would make the number untrustworthy and the gate meaningless |
| L20 crest/lull   | 300 sims (2 scripts x 150 seeds) | `30_000` | **always** unfunded — it sat just under the 5s default and only tipped over once the L10 test in the same file grew. Not a new cost, a pre-existing one that surfaced |

The distinction that matters: shrinking a sample to fit a timeout **changes the measurement**
and calls the resulting noise a result. Raising the budget changes only how long CI waits.
When a heavy sim test times out, fund it. This is also the third instance of the project's
"green locally, red in CI" shape — a dev box absorbs the cost, a loaded runner does not.

#### ASSERT THE REAL STATE, NEVER A PROXY — and wait on signals, not intervals
Five diagnostic instruments in this arc produced wrong readings. Two mistakes, every time:

**1. Reading state after a guessed time window.** Every wrong reading came from sampling N ms
after an action and assuming resolution had finished. Wait on something only completion produces.
`gs.turnCount` exists for exactly this — it increments once per completed turn at
`_advanceGrid`, including under FREEZE.

**2. Inferring "the game is running" from a proxy.** **Four things pause the loop:**

| source | sets `dragDrop.inputBlocked`? |
|---|---|
| `_modalActive` (hint / colour-bomb cards) | yes |
| colour picker | yes |
| **`TutorialOrchestrator.show(pauseGame)`** | **NO FLAG AT ALL** |
| player pause / tab-hidden / WebGL context-lost | no |

A harness inferring pause from `inputBlocked` sees only the first two and **counts runs frozen by
the others as CLEAN**. That is what produced "8/9 shots deal no damage" and "0/23 turns advanced"
— a paused game, not a broken one. `TutorialOrchestrator` resumes only via `completeIfActive(id)`
(needs the player's actual required action, e.g. a real drag) or `dismiss()`; **tapping a pixel
does nothing**, which is how harnesses got stuck on the "drag the bomb" screen.

**Use `_nav.getGameLoop().paused` and `_nav.dismissTutorial()`** (dev-only hooks). Assert
`!paused` at every sample; discard and COUNT any run paused for a reason you did not cause.

`boardAdvanced` is structurally unusable as a canary: `_advanceGrid` skips car movement under
FREEZE by design, so "the board didn't advance" is satisfiable by a correctly-frozen game as well
as a broken harness. (In principle — freeze was not what occurred in the traces above, but the
ambiguity is real and disqualifies the metric.)

**Prefer a time-series of raw state over a derived metric.** A derived metric can be true on both
the success and failure path; a sequence shows which occurred. `scripts/harness.mjs` is the
validated reference implementation — it reports a baseline of 1 turn and 1 damaged lane per
deploy, which is what a working game does. Any instrument whose baseline does not look like a
working game is still wrong; fix it, do not report from it.

#### DIAGNOSTIC PROBES MUST ASSERT THEIR PRECONDITIONS — the wait-condition rule applies to TOOLING
The rule below is about tests. It applies just as hard to the throwaway probes used to diagnose
a bug, and that is where it keeps being forgotten. **A probe that cannot tell you it was
contaminated will report the contamination as a finding.**

Worked example, 2026-07-30. Probes dismissed intro cards by clicking a fixed pixel (195, 430).
That cannot distinguish *dismissed* from *missed* — the exact antipattern this file already
warns about, reproduced in the diagnostic tooling. Earning a colour bomb enqueues a modal, and
`_runNextModal()` calls **`gameLoop.pause()` until a real tap dismisses it**. A paused loop never
resolves a shot, so every sample read zero damage regardless of the code under test. That was
reported as "the merge gate suppresses damage, 5/6 shots lost" and escalated as a live product
bug. Re-measured excluding contaminated samples: **2 of 5 samples were modal-blocked, and clean
shots damaged 3/3.** The bug did not exist. The user noticed the probe window sitting on an
undismissed colour-bomb screen.

**Three findings in ONE session traced to instrument flaws, not code:**
1. **~6fps everywhere** — headless Chromium falls back to SwiftShader (see below).
2. **"4/5 shots lose damage" with no pause at all** — a raw lane-hp total, where refill spawns a
   replacement and hides the kill. Caught only because the number was absurd.
3. **"gate suppresses damage"** — modal-paused loop, above.

**Two more, 2026-08-07 — both silently voided a whole investigation, not one sample:**

4. **`window._nav` DOES NOT EXIST IN PRODUCTION.** The hook block is wrapped in
   `if (import.meta.env.DEV)` (`GameApp.js`). Every probe that waits on `_nav` therefore times
   out against the live Pages build — and a `waitForFunction` timeout reads as "the live site is
   broken / unreachable", not as "wrong instrument". The desktop-clipping investigation ran
   **nine viewport sweeps that were all dev-server-only** while being reported as covering the
   build the player actually runs. **If a probe targets the live URL, it may not depend on
   `_nav`;** wait on `canvas:not(#three-canvas)` and read the DOM. (`canvas` alone matches
   `#three-canvas` first, which is `display:none` on the title screen — so even the wait selector
   has a wrong-thing-shaped trap in it.)
5. **`_nav.dismissTutorial()` is not sufficient to unpause a level.** Measured at L8: `paused`
   stayed `true` through 15 calls, refills stopped, and a ball-position time-series recorded
   **zero displacement** — reported as "no bug" when in truth nothing had fired. Six real canvas
   taps cleared it. This does not contradict the tutorial rule above; it means the pauser was a
   different one of the four (a modal, which `_runNextModal` holds until a **real tap**), and
   `dismissTutorial()` cannot tell you that it was not the blocker. **Assert
   `!_nav.getGameLoop().paused` after attempting dismissal — never assume one dismissal API
   cleared whatever is actually holding the loop.**

**The shared lesson in 4 and 5:** both probes returned a clean, plausible, *quantitative* result
(`clipped=false` everywhere; `0` displacement samples). Neither could distinguish "measured the
thing and it is fine" from "never measured the thing". **A zero is not evidence until the probe
has proven its stimulus fired** — verify the deploy landed, the queue depth changed, the loop is
running. Three of this project's void measurements were zeros of exactly this shape.

**Rules:**
- Assert preconditions before sampling, and **exclude contaminated samples explicitly** rather
  than assuming they are absent. Report how many were excluded.
- Prefer an **existing observable** over inferring state from pixels or elapsed time:
  `dragDrop.inputBlocked` (modal/merge), `gs.hitStopRemaining`, a tagged object leaving a
  collection. These already exist — reach for them before inventing a heuristic.
- Sanity-check every number against what the game would have to be doing for it to be true. "The
  game runs at 6fps" and "most shots deal no damage" both describe an unplayable game; both were
  instrument artefacts.
- A control run is worth more than a bigger sample. Change one variable, keep the instrument
  identical.

#### A POLLING SAMPLER CANNOT TELL "PERSISTS" FROM "RECURS"
Prefer an **edge-triggered** instrument for any "did X happen at the moment of Y" question.
Worked example: an 8ms poll reported *107 merges animating mid-flight*. The real number was
**2** — `mergeSequencer.start()` calls `gameLoop.pause()`, which freezes an in-flight shot with
`firingSlots` still occupied for the whole animation, so one legitimate merge produced ~100
samples. Re-measuring at the single instant `start()` fires gave 2 of 2 before a candidate fix
and 0 of 6 after. A wrong instrument here produces a wrong root cause and a wrong fix.

#### HEADLESS FPS IS NOT EVIDENCE — measure performance in HEADED Chromium only
Headless Chromium has no GPU here and falls back to **SwiftShader** (software
rasterisation), which pins this game at **~6fps regardless of what the code does**. A headless
measurement tells you about the rasteriser, not the game.

```js
// Perf harnesses MUST launch like this:
chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] })
```
Verified 2026-07-26: headless reports `SwiftShader driver`; headed reports
`Intel(R) UHD Graphics ... D3D11`. Same build, same level — 6fps vs 66fps.

**This is the second time SwiftShader has corrupted a conclusion in this project.** It also
underlies the "slow CI" flakes: `.github/workflows/deploy.yml`'s visual-smoke runs on software
WebGL, which is why timeout-shaped failures there are usually a budget problem rather than a
real regression (see FABLE_EXIT_BRIEF §1 "Real regression vs. load-flake"). If a number looks
impossibly bad, check what is drawing before you believe it.

#### Wait conditions that are also true on failure — CHECK THIS WHEN WRITING ASYNC TESTS
A test that waits for state X before asserting is **broken if X is reachable by a failure
path**. It will not flake — it will confidently report the wrong thing.

`firingSlots[lane] === null` is true both after a bomb lands *and* when it never launched. A
drag whose pickup was swallowed by an overlay satisfied that wait instantly, so the test read
an unchanged board and reported a product bug ("drag deploy did not land") that was actually a
setup failure. **This has now bitten three times**, each time on the same instinct:
1. `5d80ebd` replaced fixed-timeout waits with this very poll (an improvement that carried the
   flaw in).
2. 2026-07-25, `boundaries.spec` — overlay ate the pickup; reported as a targeting bug.
3. 2026-07-25, `layout.spec` — `GameLoop.deploy()` rejects outright while ANY lane has a shot
   in flight, and `dismissOverlays()` taps the road, which can launch one. The deploy was
   never accepted; the test called it "no effect on lane 0".

**A CI-only assertion failure is STILL this antipattern — not a new category.** A slow
environment does not produce assertion failures on its own. It produces them when a wait gives
up early and the assertion then reads a state the failure path also satisfies. Resist widening
this to "assertion failures can be environmental"; that weakens a rule that exists for good
reason. **Before treating any CI-only assertion failure as environmental, identify which wait
is giving up and what state it leaves behind.**

Third instance, same test (2026-07-27): `boundaries.spec` L5 drag deploy failed in CI on a
**docs-only commit**, which proved no diff caused it. Measured under SwiftShader: the FIRST
shot of a level resolves in ~4.6–4.8s (later shots ~0.7–0.9s) because the game loop advances
only ~0.10s of game time per ~3.9s of wall clock while one-time GPU work compiles. The budget
was 5000ms — ~95% consumed — so a marginally slower runner blew it, the wait gave up, and the
assertion read an unchanged board and reported "drag deploy did not land". Always lane 0, never
lane 2, because lane 0 is the first shot. Fixed by measuring the real budget AND asserting
"never resolved" separately from "resolved but missed".

**When choosing a wait signal, ask what else makes it true.** Prefer a signal only the success
path can produce. Two that look right and are not: `firingSlots[lane] !== null` is a transient
in-flight window a poll can miss (so it retries an already-successful action), and
`shooters.length` dropping is erased by the queue's immediate refill. The durable one is the
**tagged bomb object** leaving the queue. Also check the action's own PRECONDITIONS — if the
API can reject the call, wait for it to be acceptable first (`game.waitForIdle()`), rather than
inferring rejection from an unchanged board.

### What is done
- **200 levels**: L1–L40 in `LevelManager.js`, L41–L100 in `LateLevels.js`, L101–L200 (second tour, worlds 8-14 on reused art) in `TourLevels.js` (authored with `levelDsl.js`, heft/trait/goal scales generated into `lateTuning.js` by `node tools/tune-levels.mjs --write`). Seven worlds; worlds 4-7 art is baked (`render-3d-sprites.mjs backdrop|map`, `render-world-tiles.mjs`).
- **Seven traits** (`TrafficRules.js`): speeder, armored, chameleon, plated, mender, volatile, phantom; goal types destroyTotal/Color/Type/Trait + defeatBoss. Bands in `tools/bands.mjs`; every level is checked in-band (2026-10-01).
- **Economy (2026-10-01)**: 2 coins per car (was 10), shop 20-40, continue-with-coins 60 (`RESCUE_COIN_COST`); one booster store (`inventory`). Interstitials paced by `src/ads/adPolicy.js`. Daily/streak use the local day (`src/game/dateKeys.js`). Adaptive 3D render scale (`AdaptiveQuality.js`), reduce-motion setting (`MotionPrefs.js`).
- **Car type intro cards** (`src/screens/CarTypeIntroCard.js`) — the whole shrink ladder in a row (vehicle -> bomb -> smaller rung -> ... -> BOOM, true relative sizes, steps light up in turn), fires at: L3 car, L5 van (truck/bigrig/tank no longer spawn)
- **V2 redesign (2026-09-27, branch `feat/v2-design`)** — Hot Streak (3 kill shots →
  supercharged bomb: x2 damage, carry-over through any colour), special cars (speeder,
  armoured, chameleon), boss vehicles with colour sequences (L10/20/30/40), a new 40-level
  table capped at 4 colours. Rules live in `src/director/TrafficRules.js`, shared by
  GameLoop, DragDrop and SimulationRunner. Tune levels with `node tools/tune-levels.mjs`.
  V2 art: `node scripts/render-3d-sprites.mjs v2`; review captures: `scripts/v2-shots.mjs`.
- **AdMob** — `src/ads/AdManager.js` with PRODUCTION unit IDs (publisher ca-app-pub-3810333742263149 (Traffic Bomb app created 2026-10-09 in the nadavwolfsonw account, same publisher as Lane Math); test ads unless the build is made with `VITE_ADS_MODE=live` (explicit opt-in; missing/misspelt = test ads). Tester builds: `VITE_ADS_MODE=test`. STORE build: `$env:VITE_ADS_MODE='live'` before `npm run build`). Console side (app review, app-ads.txt, UMP message, Play declarations) is unverified
- **Signed release keystore** — `android/lane-defense-release.keystore` (gitignored). **Never delete.**
- **Balance simulator** — `tools/balance-sim.js`
- **Car rendering** — normal cars use pre-rendered 3D toy sprites (see §10 Art
  pipeline) as billboards on flat `PlaneGeometry` + `MeshBasicMaterial`; the boss
  uses a procedural `CanvasTexture`.
- **Danger Aura** — red pulse on cars within 2 rows of breach gate
- **Fairness rules** (FR-1 through FR-5) enforced in `GameLoop._enforceViableMove()`
- **Wrong-color shot = no advance** (shipped — never revert)
- **Bomb hits color-matching cars only** (shipped — never revert) — this is the QUEUE
  bomb the player drags onto a lane. It is not the BOMB booster; see the next entry.
- **BOMB booster clears the targeted car's LANE**, any colour, any row (shipped
  2026-07-31 — never revert). Mirrors `docs/VISION.md` item 8, amended by the owner on
  the same date. It was a ROW clear; device play rejected that ("hits a vertical left to
  right line and not a car lane"). The bomb travels to the tapped car, then clears that
  car's lane. Sim models the decision as THREAT, not yield — a lane clear's yield is
  deterministic, so yield degenerates into "fire at the fullest lane, any time";
  `BOMB_THREAT_ROWS = 2` matches the Danger Aura's existing 2-row warning.

### What is NOT done (production gates)
- Verify AdMob console state for com.nadavw.trafficbomb (app status, units exist, app-ads.txt, UMP message, Play Ads/Data Safety/AD_ID declarations)
- Signed release APK for Play Store
- Play Store listing (screenshots, feature graphic, privacy policy, Data Safety form)
- Closed test track ≥ 12 testers × 14 days
- World 2 / World 3 themes exist in ThemeRegistry; their visuals have not been art-directed
- **City repair meta loop** — implemented through `ProgressManager` city state, level-select
  damage states, and the repair animation. Final W2/W3 art direction remains open.

---

## 7. Mandatory Self-Audit Before Every Commit

Take screenshots from: **L5+** (L5 is the 3-lane afternoon reference), **L9** (sunset), **L13**
(misty), **L17** (industrial / World 2). Four-lane compatibility remains a structural benchmark,
not the production geometry of L5.
**Never use L1** as a visual benchmark (single lane, no representative load).

Check each frame:
- Are car colors vivid and instantly readable by color? (no washed-out tints)
- Do car shapes differ visibly by type? (bike narrow, tank wide with turret, bigrig long)
- Are cars visible throughout the road in misty theme?
- Are bomb columns aligned under their lanes?
- Is the breach line visible as a real danger threshold?
- Does the Play Store standard question (section 1 — THE STANDARD) get a YES?

Fix any NO before committing.

Before committing any change to `LevelManager.js` or `CarTypes.js`:
1. Run `node tools/balance-sim.js --level=N --runs=500` for affected levels
2. Win rate must be within target band for that level's difficulty tier
3. If not — adjust level config, not the simulator

---

## 8. What NOT to Touch

- `src/director/` — changes need matching test updates
- `src/models/` — data classes; shape changes cascade everywhere
- Vite config base-path logic
- `BASE_URL` sprite path patterns
- `docs/VISION.md` — locked contract; do not modify without user approval
- The Play Store standard in section 1 — never downgrade this requirement
- Test files (unless adding tests or updating assertions for intentional behavior changes)

---

## 9. Anti-Patterns (Forbidden)

- Spawning popups outside `PopupQueue`
- Computing lane/column positions without `PositionRegistry`
- Hardcoded X/Z world coords instead of `laneToX()` / `posToZ()`
- Adding new top-level `src/` folders without discussion
- Band-aid patches when a structural fix is correct
- Preserving "for compatibility" code that no longer serves a purpose
- **Do not re-add HP bars to cars** — intentionally removed; damage shown via emissive glow only
- **Do not re-add a start gate above the road** — intentionally removed from Road3D.js
- **Do not re-add survival/endless mode** — incompatible with turn-based grid; was removed
- **Do not commit visual changes without a screenshot from L5+**
- **Do not reference L1 as a visual quality benchmark**

---

## 10. Color Palette

Toy Town palette (2026-09-27, owner-approved direction A). Re-picked for
separation: the old red/orange/yellow sat within ~25° of hue and green was olive.

```
Red:    #FF3D3D   (0xFF3D3D)
Blue:   #2F8CFF   (0x2F8CFF)
Green:  #2FCC55   (0x2FCC55)
Yellow: #FFD42A   (0xFFD42A)
Purple: #A35CFF   (0xA35CFF)
Orange: #FF8A1C   (0xFF8A1C)
Boss:   #CC44CC   (0xCC44CC)
```

Duplicated across renderer/screen files (grep any value to find them all) and in
`tools/art/studio/studio.js` (PALETTE) + `tools/art/vehicles.mjs`. Update all if
changing any colour, then re-bake the sprites.

### Art pipeline (Toy Town, 2026-09-27)

The art is GENERATED, never hand-painted PNGs:

| what | source | bake command |
|------|--------|--------------|
| vehicles, bombs, booster icons | 3D toy models in `tools/art/studio/` (Three.js, rendered offline, ink outline composited in 2D) | `node scripts/render-3d-sprites.mjs ship` |
| side verges (all worlds, scene variants a/b/c) | 3D dioramas in the same studio, same camera tilt + light | `node scripts/render-3d-sprites.mjs scenery` |
| road tiles, bomb-zone floors | SVG in `tools/art/worlds.mjs` | `node scripts/render-world-tiles.mjs` |
| HUD chrome | `src/renderer/ToyStyle.js` helpers (ink outline, lip, gloss) | — |

The 3D bakes need the Vite dev server on :5173 (it serves the studio page).
Previews: `render-3d-sprites.mjs sheet <png>` / `verges <png>`. `ship` also
GENERATES `src/renderer3d/carSpriteGeometry.js` (aspect + body bbox) — Car3D
imports it; never hand-copy those numbers. Legacy file names are kept, so every
screen picks up new art without path changes.

---

## 11. Fairness Rules (Director enforces — never violate)

1. **FR-1** At least 1 column top must color-match at least 1 front car.
2. **FR-2** At most 3 of 4 front cars share the same color.
3. **FR-3** Average shooter damage ≥ 50% of average front car HP.
4. **FR-4** No car HP exceeds 2.5× the highest available shooter damage.
5. **FR-5** At least 2 distinct colors in the top shooter row.

Viability guard also checks bench slots (L6+).

---

## 12. Coding Preferences

- Pure JavaScript (no TypeScript)
- ES modules, Node 18+ (CI: Node 24)
- No frameworks for game logic — plain classes, plain functions
- Single-concern modules, one class per file
- Explicit over clever
- No emojis in commit messages
- Inline styles for HTML-based UI (no Tailwind)

### Commit Scope Rule
When deciding what to commit:
1. Always commit `src/` changes
2. Always commit new files in `src/` or `scripts/`
3. Skip: `docs/level-screenshots/`, `public/sprites/raw/`, `*.png` in project root
4. When uncertain: commit it. Easier to revert than to lose work.

Never spend more than 30 seconds deciding what to commit.

---

## 13. Tooling

### Screenshot Standard
Always use `scripts/screenshot.mjs` for Playwright screenshots.
Path: `docs/level-screenshots/current/[name].png`
Read back with: `Read docs/level-screenshots/current/[name].png`

```js
import { takeScreenshot } from './screenshot.mjs';
const filepath = await takeScreenshot(page, 'L5-gameplay');
// then: Read tool on filepath
```

### Screenshot Workflow (review captures — ALWAYS follow)
All review/verification screenshots (the ones shown to the user at the end of a task) go to a single, always-fresh folder:

1. **Location:** `C:\Users\dalit\lane-defense\docs\review\` (`docs/review/`).
2. **Always fresh:** DELETE every existing file in `docs/review/` BEFORE saving a new batch, so the folder only ever holds the current review set.
3. **Names:** short numbered files — `01.png`, `02.png`, `03.png`, …
4. **Labels:** add `00-labels.txt` describing each number, one per line — e.g. `01=reorder highlight, 02=yellow merge pop`.
5. Applies to ALL future screenshot captures in this project, every task — not a one-off.

End the response with the full absolute path(s) under `docs/review/`.

### Playwright PixiJS Clicks
Use `scripts/pixi-coords.mjs` for all game canvas interactions.
Stage dimensions: **390 × 844**.
Always target: `canvas:not(#three-canvas)` — the Three.js canvas (`#three-canvas`) has `pointer-events:none` and swallows all events silently.
Never recalculate coordinate math from scratch.

```js
import { tapStage, getPixiRect, stageToClient } from './pixi-coords.mjs';
await tapStage(page, 195, 470);  // PLAY button
```

### Active Skills (exact invocation names)
Run `claude skill list` to see all. Key skills for this project:

| Skill | When to use |
|-------|-------------|
| `requesting-code-review` | Before every commit |
| `lane-defense-audit` | Visual quality audit |
| `systematic-debugging` | Any bug or unexpected behavior |
| `lane-defense-design-system` | UI/screen design work |
| `brainstorming` | Before new feature/component work |
| `verification-before-completion` | Final check before marking done |

---

## 14. Useful Commands

```bash
npm run dev            # Vite dev server (--host for LAN/phone)
npx vitest run         # full Vitest suite (must be green)
npm run build          # production build → dist/
npm run browser:kill   # clear stuck Playwright Chrome (BEFORE a session only)
node tools/balance-sim.js --level=N --runs=500   # regenerate level difficulty
window._nav.startLevel(5)   # dev API — jump directly to L5 in browser
```

---

## 15. Token Rules (Claude Code)

- `/clear` between unrelated tasks
- `/compact` when context grows long
- Batch multiple file edits into single prompts
- Name exact files; don't explore unnecessarily
- `.claudeignore` excludes: node_modules, dist, android, .git

---

## 16. KEYSTORE — NEVER DELETE

`android/lane-defense-release.keystore` is NOT in git (gitignored).  
Path: `C:\Users\dalit\lane-defense\android\lane-defense-release.keystore`

**LOSING THIS FILE = LOSING THE ABILITY TO UPDATE THE APP ON PLAY STORE FOREVER.**  
The password is NOT written anywhere in this public repo. It lives in the owner's password
manager and in the GitHub Actions secrets that `android-release.yml` reads. (It was in this
file until 2026-10-21; that password is retired — rotate the keystore if it has not been.)

---

*Historical incident and merge logs in this file are provenance; the active sections above are
the current source-of-truth summary.*

*2026-10-03 subsystem review: input pointer ownership + `DragDrop.cancel()`, frozen-board refill/reveal in `_advanceGrid`, booster spend settled by USE, weekly key = `W${rawWeekIndex()}`, audio buses `_out`/`_master`/`_musicGain` (tutorial ding via `audio.play`), `ProgressManager._load` type sanitiser, L4 bench unlock marked on first bench-store, reduced motion gates flash/chroma. Tests: `game-loop-edge-cases`, `input-manager`, `progress-load-hardening`, `weekly-key`.*

*Last updated: 2026-10-03 (previous: 2026-10-01 — levels 41-100, worlds 4-7, traits, economy and settings brought up to date.*)

*2026-10-09 boss pass (owner device play of L10): every boss now advances EVERY turn (`moveEvery: 1`, pinned by `boss-infra.test.js`) on the unchanged 8-row lane (longer lanes shrink cars). Sequences shortened to fit: L10 4 lights, L20 2 + armored 0.20, L30 4, L40 2+2 (armoured titan row 0, plain row 1); sim 40/52/43/49%. COLOR CHANGE on a boss rewrites its CURRENT light (`GameLoop.changeBossColor`, picker flow in GameApp). Preview artifact has an on-page gate with an unlock-to-L40 button (`scripts/build-preview.sh`). Bosses must be re-played on device. Open clarity ideas not built: glow on matching bombs, move countdown, per-light hit pop, guaranteed boss-colour bomb.*
