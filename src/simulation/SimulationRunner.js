// SimulationRunner — headless level simulator using discrete row-based movement.
// Ties together all director modules and runs a simulated player to produce
// aggregate stats for tuning the director.
//
// Movement model: discrete rows (0–10, breach at 11+)
// - Each correct-color shot: ALL cars in ALL active lanes advance 1 row
// - Each wrong-color shot: no advance
// - Fresh spawn: row 0
// - Refill: spawn 1 car per advance step per lane (up to laneTargetCarCount, within spawnBudget)
// - Breach: row >= 11 (gridRows = 11, so breach = row > 10)
//
// AI strategy: for each column, fire the top shooter at the most advanced lane
// whose front car matches the shooter's color.  Skill profiles add accuracy
// rolls to model real human behavior.
import { unlocksFor } from '../game/boosterUnlocks.js';
import { SeededRandom }    from '../utils/SeededRandom.js';
import { FairnessArbiter } from '../director/FairnessArbiter.js';
import { CarDirector }     from '../director/CarDirector.js';
import { ShooterDirector } from '../director/ShooterDirector.js';
import { IntensityPhase }  from '../director/IntensityPhase.js';
import { Lane }            from '../models/Lane.js';
// THE damage model. The sim must not own a second one — see the carry-over note
// in _fire(). Any change to combat rules belongs in CombatResolver, not here.
import { CombatResolver }  from '../game/CombatResolver.js';
import { Column }          from '../models/Column.js';
import {
  WORLD_CONFIG,
  PHASE_CONFIG,
  RESCUE_TIME_BONUS,
  COMBO_WINDOW,
  DEPLOY_DILATION,
  HP_MINIMUM,
  KILLS_PER_BOMB } from '../director/DirectorConfig.js';
import { CAR_TYPES, carHpFor } from '../director/CarTypes.js';
import { openingRowsForLevel, clampInitialCarsToDepth, streakEnabledFor, BENCH_FROM_LEVEL } from '../game/LevelManager.js';
import { swapEnabledFor, bestSwapForShot, swapFor, swapOptions, swapCars as swapCarsRule } from '../game/swap.js';
import { mergeEnabledFor, mergeInto, mergePlanFor } from '../game/mergeBomb.js';
import { giftBigBombs } from '../game/winStreak.js';
import { canTarget, advanceLaneCars, flipChameleons, healMenders, causesSurge, surgeOtherLanes, nextStreak, laneHeld, pushTrafficBack, rescueRowsBack, resolveBreach, holdAtLine, wavesFor,
         revealStagedCars, stepSize, freeSpawnRow, placeArrival } from '../director/TrafficRules.js';
import { shotPoints, nextChain, POINTS } from '../game/score.js';

const DT = 1 / 60; // seconds per simulation tick (used for fire cooldowns only)

// ── CombatResolver adapter ────────────────────────────────────────────────────
// The sim's discrete lanes are plain {row,hp,type,color} records (allocation-cheap,
// millions per balance sweep), not Lane/Car model instances. CombatResolver — the
// SHIPPED damage model — expects the model interface. These present the records
// through it so the sim can call the real resolver instead of owning a second copy
// of the damage rules, which is exactly how the 2026-07-31 carry-over divergence
// happened: the sim silently discarded overflow the game carries over.
// Writes go straight through to the underlying record.
// MEMOISED PER RECORD — do not make this allocate per call. CombatResolver calls
// lane.frontCar() twice per carry-over iteration (once in the while condition,
// once for the body), and a balance sweep runs millions of shots. Allocating a
// fresh wrapper each call made tests/boss-infra.test.js go 2.9s -> 32s and blew
// its 30s budget. One wrapper per car, reused, restores it.
// The record IS the view: the Car methods the resolver calls are attached to it
// once (non-enumerable), so every field the V2 rules read or write — armour, boss
// lights, chameleon colours — goes straight to the record with nothing to keep in
// step. Attached once per record, never per call (see the note above).
const _REC_METHODS = {
  takeDamage: { value(amount) { this.hp = Math.max(0, this.hp - amount); } },
  isDead:     { value() { return this.hp <= 0; } },
};
export const carView = (rec) => {
  if (!Object.prototype.hasOwnProperty.call(rec, 'takeDamage')) Object.defineProperties(rec, _REC_METHODS);
  return rec;
};
// Memoised for the same reason as carView — one adapter per lane, reused.
export const laneView = (lane) => (lane.__view ??= {
  get cars()      { for (const c of lane.cars) carView(c); return lane.cars; },   // the double bomb's second ball
  frontCar()      { const c = lane.cars[0]; return c ? carView(c) : null; },
  removeFrontCar() { lane.cars.shift(); },
});

// Simulated-player accuracy and behavior profiles.
// 'optimal' preserves the original perfect-play baseline; all others model
// real human behavior for balance tuning against actual player targets.
// cycleDelay: seconds between column-cycle actions per column.
// Optimal cycles almost instantly (0.1s); real players decide once every few seconds.
// A higher delay means the player sits on a bad color longer → more wasted fire windows.
// boosterIQ: probability the sim capitalizes on an AVAILABLE booster/streak this
// turn (WS3 §3b booster-aware modeling). optimal = 0 → boosters OFF, preserving the
// original perfect-play baseline exactly. All booster logic below is gated on
// `boosterIQ > 0`, so the optimal profile is byte-for-byte unchanged.
// BOMB threat window: fire when a lane's front car is this many rows (or fewer)
// from the breach line.
//
// WHY THREAT AND NOT YIELD (2026-07-30). The BOMB used to clear a ROW, so "how many
// cars share a row" was a real decision the player made and the sim modelled it as
// yield (fire when a row holds >=3 cars). A LANE clear has no such choice: the yield
// is whatever that lane happens to hold, so a yield trigger degenerates into "fire at
// the fullest lane, any time". What actually makes a player spend the charge is a
// lane about to breach.
//
// WHY 2. Swept N=1..5 at skill=average / boosterIQ 0.70, 400 runs x L4-L8, choosing
// the N whose fire rate stays closest to the shipped row-trigger's (0.27-0.79 per
// level) so the mechanic swap is not silently also a difficulty change:
//     N=1  0.14-0.27 fires/level  (0.41x shipped — too strict, a last-instant panic)
//     N=2  0.53-1.08 fires/level  (1.59x shipped — closest on both absolute and ratio)
//     N=3  1.09-2.18 fires/level  (3.3x  shipped — fires from mid-board, not a threat)
// N=2 is corroborated independently: the shipped Danger Aura pulses red on cars within
// 2 rows of the breach gate (CLAUDE.md S6), so this models the player reacting to the
// warning the game already gives them, rather than a number fitted to the outcome.
const BOMB_THREAT_ROWS = 1;   // rows from the breach (5-row board: 1 row = 4 steps, as 2 rows were on 8)

const SKILL_PROFILES = {
  optimal:  { accuracy: 1.00, useCycle: true,  cycleDelay: 0.10, boosterIQ: 0.00 },
  beginner: { accuracy: 0.60, useCycle: false, cycleDelay: 0,    boosterIQ: 0.30 },
  average:  { accuracy: 0.82, useCycle: true,  cycleDelay: 3.0,  boosterIQ: 0.70 },
  skilled:  { accuracy: 0.93, useCycle: true,  cycleDelay: 0.75, boosterIQ: 0.95 },
  // human (2026-10-30, owner): the real player. A mismatched drop bounces back (no wasted
  // bomb, no reroll), there is no column cycling, and boosters are used when they matter.
  // useBench: from BENCH_FROM_LEVEL the player parks a useless top bomb (one store per turn, four
  // slots) and fires a parked bomb at a lane no column can serve — the real move set.
  human:    { accuracy: 1.00, useCycle: false, cycleDelay: 0,    boosterIQ: 0.90, useBench: true },
};

// Wraps FairnessArbiter to count the fraction of checks that required a fix.
class CountingArbiter {
  constructor() {
    this._inner = new FairnessArbiter();
    this.overrideCount = 0;
    this.totalCount    = 0;
  }

  checkCar(car, gs) {
    const result = this._inner.checkCar(car, gs);
    this.totalCount++;
    if (result.fixed) this.overrideCount++;
    return result;
  }

  checkShooter(shooter, gs) {
    const result = this._inner.checkShooter(shooter, gs);
    this.totalCount++;
    if (result.fixed) this.overrideCount++;
    return result;
  }
}

export class SimulationRunner {
  // levelConfig: { duration (s), colors (array), world (1–5), worldConfig (optional direct override),
  //               skill ('optimal' | 'beginner' | 'average' | 'skilled'),
  //               levelId (optional) — passed to CarDirector.setLevel() so car-type weights
  //               match the actual level band (bikes-only L1 vs trucks/bigrigs/tanks L15+).
  //               Omit for generic/world-based tests; always supply for per-level balance checks.
  //               laneCount (4 default), laneTargetCarCount (1 default), spawnBudget, gridRows (11 default) }
  // worldConfig takes precedence over world when provided.
  // skill defaults to 'average' — models real human accuracy and cycle behavior.
  constructor(levelConfig = {}) {
    this._cfg = {
      duration:           levelConfig.duration           ?? 90,
      colors:             levelConfig.colors             ?? ['Red', 'Blue'],
      world:              levelConfig.world              ?? 1,
      worldConfig:        levelConfig.worldConfig        ?? null,
      skill:              levelConfig.skill              ?? 'average',
      levelId:            levelConfig.levelId            ?? null,
      laneCount:          levelConfig.laneCount          ?? 4,
      colCount:           levelConfig.colCount           ?? levelConfig.laneCount ?? 4,
      laneTargetCarCount: levelConfig.laneTargetCarCount ?? 1,
      spawnBudget:        levelConfig.spawnBudget        ?? Infinity,
      gridRows:           levelConfig.gridRows           ?? 16,
      stepsPerRow:        levelConfig.stepsPerRow        ?? 1,
      // BOMB threat window in rows from the breach line. Defaults to the derived
      // BOMB_THREAT_ROWS; exposed only so the derivation sweep can vary it.
      bombThreatRows:     levelConfig.bombThreatRows     ?? BOMB_THREAT_ROWS,
      // Level Goal System: array of { type, color?, carType?, count }. When present,
      // the sim WINS by completing every goal (matching the live game), not by a
      // generic kill target. Empty/omitted → legacy kill-target behaviour.
      goals:              levelConfig.goals              ?? [],
      // Optional per-shot observer for tuning tools. Called once per fired bomb
      // with the shot's correctness (true = correct-colour, false = wrong).
      // Default null → zero behaviour change for balance runs and tests.
      onShot:             levelConfig.onShot             ?? null,
      // §3c boss fields — SIM PARITY IS A HARD REQUIREMENT (VISION rule 6): the
      // sim must model scripted bosses identically to the live game or it can't
      // measure them. Both wire into the SAME CarDirector implementation.
      initialCars:        levelConfig.initialCars        ?? null,   // INFRA-A scripted opening
      lights:             levelConfig.lights             ?? null,   // traffic lights (TrafficRules.laneHeld)
      // CONTINUES the simulated player takes after a breach (0 = the first breach ends the run).
      // Each one is the live CONTINUE: breaching cars leave, traffic is pushed back.
      continues:          levelConfig.continues          ?? 0,
      swap:               levelConfig.swap,                          // undefined = by level id (swapEnabledFor); false = the non-swapper probe
      merge:              levelConfig.merge,                         // undefined = by level id (mergeEnabledFor); false = no merging
      firstBombs:         levelConfig.firstBombs         ?? null,   // L6 scripted opening column tops (ShooterDirector.setBombScript)
      swapPolicy:         levelConfig.swapPolicy ?? 'shot',                // probes only: 'never' = double bombs but no swaps
      convoy:             levelConfig.convoy             ?? null,   // motorbike-only lanes
      firstColors:        levelConfig.firstColors        ?? null,   // L1 scripted opening colours (CarDirector.setColorScript)
      safetyNet:          !!levelConfig.safetyNet,
      startBigBombs:      levelConfig.startBigBombs      ?? 0,      // win-streak gift (winStreak.js): big bombs ready at the start                   // L1-2: cars stop on the line (TrafficRules.holdAtLine)
      spawnScript:        levelConfig.spawnScript        ?? null,   // INFRA-C staged waves
      shooterColorWeights: levelConfig.shooterColorWeights ?? null, // §3c L10 v2 supply bias
      // V2 (TrafficRules): special-car trait table and Hot Streak. streak null →
      // the level's own rule (streakEnabledFor); generic probes (no levelId) → off.
      traits:             levelConfig.traits             ?? null,
      streak:             levelConfig.streak             ?? null,
      // WAVES (TrafficRules.wavesFor): crests keyed on goal progress, same as the live CarDirector.
      waves:              wavesFor({ id: levelConfig.levelId, milestone: levelConfig.milestone, waves: levelConfig.waves }),
      // 'threat' (closest car first, every profile) or 'random' (tuning: a careless player).
      laneOrder:          levelConfig.laneOrder          ?? 'threat',
    };
    // Stateless — one instance per runner is fine and keeps runLevel() allocation-free.
    this._combat = new CombatResolver();
  }

  // Simulate one complete level deterministically using the given seed.
  // DISCRETE MOVEMENT MODEL: cars advance 1 row per correct-color shot (not per tick).
  // Termination: win when (1) all goal progress = 0 if goals exist, or (2) legacy targetKills
  // reached if no goals; lose on breach; or timeout on MAX_TURNS safety cap.
  // Returns:
  //   won                — true if the level timer expired without a breach
  //   timeElapsed        — seconds survived (or full duration on win)
  //   carsKilled         — total cars destroyed
  //   carryOvers         — kills from carry-over overflow damage
  //   fairnessOverrides  — number of spawn events where the arbiter had to fix something
  //   totalSpawns        — total cars + shooters checked by the arbiter
  //   maxCombo           — longest consecutive kill streak within COMBO_WINDOW
  //   rescueWouldSave    — true if a 10 s rescue would have covered the remaining time
  runLevel(seed) {
    const { duration, colors, world } = this._cfg;
    const worldConfig = this._cfg.worldConfig ?? WORLD_CONFIG[world];
    const profile     = SKILL_PROFILES[this._cfg.skill] ?? SKILL_PROFILES.average;

    // speed.base is intentionally NOT read: the shipped game is turn-based, so
    // car speed has zero effect on difficulty. Difficulty comes only from
    // laneTargetCarCount, spawnBudget (now a density knob), car HP, colors, and gridRows.

    // ── Instantiate subsystems ─────────────────────────────────────────────
    const rng        = new SeededRandom(seed);
    const arbiter    = new CountingArbiter();
    const carDir     = new CarDirector({}, rng);
    if (this._cfg.levelId != null) carDir.setLevel(this._cfg.levelId);
    carDir.setSpawnScript(this._cfg.spawnScript);   // §3c INFRA-C (same impl as live game)
    carDir.setWaves(this._cfg.waves);               // waves (same impl as live game)
    carDir.setTraits(this._cfg.traits, colors);       // V2 special cars (same impl as live game)
    carDir.setConvoy(this._cfg.convoy);               // convoy lanes (same impl as live game)
    carDir.setColorScript(this._cfg.firstColors);     // L1 colour run (same impl as live game)
    const streakOn = typeof this._cfg.streak === 'boolean' ? this._cfg.streak
      : (this._cfg.levelId != null ? streakEnabledFor({ id: this._cfg.levelId }) : false);
    // CAR SWAP (swap.js), gated like the Hot Streak. The bot is the diligent swapper: before each
    // shot (each shot is one game turn) it makes the one swap that lets THIS shot take more cars
    // (bestSwapForShot), so the bands measure a player who uses the mechanic. `swap: false` = never.
    const swapOn  = typeof this._cfg.swap === 'boolean' ? this._cfg.swap
      : (this._cfg.levelId != null ? swapEnabledFor({ id: this._cfg.levelId }) : false);
    // BIG BOMB BY MERGING (mergeBomb.js, 2026-12-07): the bot merges two plain same-colour tops when a
    // lane's front two cars share that colour, and fires the big bomb (mergePlanFor). Same gating as swap.
    const mergeOn = typeof this._cfg.merge === 'boolean' ? this._cfg.merge
      : (this._cfg.levelId != null ? mergeEnabledFor({ id: this._cfg.levelId }) : false);
    // A car record carries the V2 trait state alongside row/hp/type/color.
    const rec = (car, row) => ({ row, hp: car.hp, maxHp: car.hp, type: car.type, color: car.color,
      trait: car.trait, armor: car.armor, altColor: car.altColor, recentHit: false });
    const shooterDir = new ShooterDirector({}, rng, arbiter);
    shooterDir.setColorBias(this._cfg.shooterColorWeights);   // §3c L10 v2 (same impl as live game)
    shooterDir.setBombScript(this._cfg.firstBombs ?? null);   // L6 opening tops (same call as GameApp)
    const phaseMan   = new IntensityPhase(duration);

    // Respect the level's real lane/column counts so low-lane tutorial levels
    // (L1-3) are simulated faithfully, not always as 4-lane.
    const LANE_N = this._cfg.laneCount;
    const COL_N  = this._cfg.colCount;
    const lanes   = Array.from({ length: LANE_N }, (_, id) => new Lane({ id }));
    const columns = Array.from({ length: COL_N }, (_, id) => new Column({ id }));

    // ── Discrete movement model: cars have integer row (0–gridRows-1, breach at >= gridRows) ──
    // Each correct-color shot advances ALL cars in ALL active lanes by 1 row.
    const BREACH_ROW = this._cfg.gridRows;
    const STEP       = stepSize(this._cfg.stepsPerRow);   // one shot = one step (1/stepsPerRow of a row)
    const discreteLanes = Array.from({ length: LANE_N }, (_, id) => ({
      id,
      cars: [],  // Array of { row: number, hp: number, type: string, color: string }
    }));
    let   swapsMade = 0, swapMultiKills = 0, swapChances = 0, doublesFired = 0, doublesLined = 0;
    let   mergesMade = 0;
    // BENCH (human profile, BENCH_FROM_LEVEL on): four slots, one store per turn, parity with BenchStorage.
    const benchOn = !!profile.useBench && typeof this._cfg.levelId === 'number' && this._cfg.levelId >= BENCH_FROM_LEVEL;
    const BENCH_SIZE = 4;
    const bench = [];
    let   benchStores = 0, benchShots = 0;
    // With infinite spawn, we no longer track budget depletion for win. Instead,
    // win comes from goal completion (if goals exist) or legacy targetKills (if no goals).
    // The old budget is kept for opening spawns (prime initial cars) but not as a limit.
    const totalBudget = Number.isFinite(this._cfg.spawnBudget)
      ? this._cfg.spawnBudget
      : Math.max(8, Math.round(duration / 3));

    // ── Tracking ───────────────────────────────────────────────────────────
    let carsKilled      = 0;
    let carryOvers      = 0;
    let currentCombo    = 0;
    let maxCombo        = 0;
    let lastKillTime    = -Infinity;
    let lostAt          = null;

    // ── Booster / streak modeling (WS3 §3b) — all gated on boosterIQ > 0 ────────
    // Earn rules mirror the shipped game; USE is probabilistic per boosterIQ so a
    // higher-skill profile capitalizes on available boosters more often.
    const boosterIQ        = profile.boosterIQ ?? 0;
    let   streak           = 0;       // V2 Hot Streak: consecutive kill shots
    let   streakCharged    = false;   // the next bomb is supercharged
    let   powerShots       = 0;       // instrumentation: supercharged shots fired
    let   score            = 0;       // parity with GameLoop (score.js): drives the star targets
    let   scoreChain       = 0;
    let   armorBreaks      = 0;       // instrumentation: armour plates knocked off
    let   freezeCharges    = 0;       // earned 3-kill chain → +1, cap 2
    let   freezeSkips      = 0;       // pending advance-skips from an activated freeze
    let   bombCharges      = 0;       // earned +1 per KILLS_PER_BOMB kills, cap 3
    let   bombsFired       = 0;       // instrumentation: BOMB activations this level
    let   bombKills        = 0;       // instrumentation: cars removed by BOMB
    let   nextBombKill     = KILLS_PER_BOMB;
    let   colorChangeCharges = 0;     // earned ~per 2 consecutive multi-kills, cap 2
    // Boosters that do not exist yet on this level are not earned (boosterUnlocks.js).
    const _unl = this._cfg.levelId != null ? unlocksFor(this._cfg.levelId, this._cfg.levelId) : null;
    const canFreeze = !_unl || _unl.freeze;
    const canSwap   = !_unl || _unl.colorChange;

    // ── Level goals (mirrors GameState.applyKillToGoals / isGoalMet) ──────────
    const goals        = this._cfg.goals ?? [];
    const hasGoals     = goals.length > 0;
    const goalProgress = goals.map(g => g.count);
    const totalGoalCount = goals.reduce((s, g) => s + g.count, 0);
    const applyKillToGoals = (color, type, trait = null) => {
      for (let i = 0; i < goals.length; i++) {
        const g = goals[i];
        const match = g.type === 'destroyTotal'
          || (g.type === 'destroyColor' && color === g.color)
          || (g.type === 'destroyType'  && type  === g.carType)
          || (g.type === 'destroyTrait' && trait != null && trait === g.trait);
        if (match) goalProgress[i] = Math.max(0, goalProgress[i] - 1);
      }
      // Gift car: the live game hands out a booster; model it as a FREEZE charge.
      if (trait === 'gift' && boosterIQ > 0 && canFreeze) freezeCharges = Math.min(2, freezeCharges + 1);
    };
    const goalsMet = () => hasGoals && goalProgress.every(r => r === 0);

    // Fidelity instrumentation (per-shot advance invariant). Not used for balance.
    let correctShots    = 0;   // correct-color shots fired
    let totalAdvances   = 0;   // times the grid advanced 1 row
    let maxAdvPerTick   = 0;   // most advances in a single turn (per-shot invariant check)

    // ── Initial state ──────────────────────────────────────────────────────
    // Open with the SAME uniform density as the shipped game (rows [0,1,2]), so the
    // balance sim reflects reality. Push FRONT-FIRST (highest row first) so cars[0]
    // stays the front car — the rest of the sim relies on that invariant (refills
    // append row-0 cars at the back).
    // No budget limit on opening cars — boards prime fully regardless of spawnBudget.
    // Scripted openings go through the SAME depth clamp as the live game
    // (GameApp: clampInitialCarsToDepth) — a scripted 3-row deal on a shallow
    // board floods exactly like a uniform one (L10 0.3% / L40 2.7% unclamped).
    const _initialCars = clampInitialCarsToDepth(this._cfg.initialCars, this._cfg.gridRows);
    if (_initialCars && _initialCars.length > 0) {
      // §3c INFRA-A scripted opening — mirrors GameLoop._primeInitialCars: each
      // entry { lane?, row?, type?, color? } fully defines one car (hp recomputed
      // for a named type); the array defines the ENTIRE opening board.
      for (const def of _initialCars) {
        const li  = Math.min(LANE_N - 1, Math.max(0, def.lane ?? 0));
        const car = carDir.generateCar({ id: li }, 'CALM', worldConfig, colors, this._cfg.gridRows);
        const type  = (def.type && CAR_TYPES[def.type]) ? def.type : car.type;
        const color = (def.color && colors.includes(def.color)) ? def.color : car.color;
        // hp for a named type: base × mult with the live HP_MINIMUM clamp — the
        // SAME formula as GameLoop._primeInitialCars / CarDirector._buildCar.
        const hp = (def.type && CAR_TYPES[def.type])
          ? carHpFor(def.type, worldConfig.hpMultiplier)
          : car.hp;
        discreteLanes[li].cars.push({ ...rec(car, def.row ?? 0), hp, type, color });
      }
      for (const lane of discreteLanes) lane.cars.sort((a, b) => b.row - a.row);   // cars[0] = front
    } else {
      // gridRows-aware opening depth — SAME source the live game calls
      // (GameApp -> gs.openingRows). Parity pinned by
      // tests/opening-depth-parity.test.js.
      const _openRows = openingRowsForLevel(this._cfg.levelId, this._cfg.gridRows);
      for (const lane of discreteLanes) {
        // Push FRONT-FIRST (highest row first) so cars[0] stays the front car.
        for (let k = _openRows.length - 1; k >= 0; k--) {
          const car = carDir.generateCar({ id: lane.id }, 'CALM', worldConfig, colors, this._cfg.gridRows);
          // car.hp is already scaled by hpMultiplier in CarDirector._buildCar —
          // re-multiplying here was a live↔sim parity bug (pre-89e7c67 leftover,
          // when the sim was the only place the multiplier applied): the sim
          // fought ~half-hp heavy cars (L30 tank live 11 vs sim 6).
          lane.cars.push(rec(car, _openRows[k]));
        }
      }
    }

    // Fill all columns before the first tick.
    phaseMan.update(0);
    const initState  = this._buildState(lanes, columns, colors, 0, phaseMan);
    const initParams = phaseMan.getParams();
    shooterDir.fillColumns(columns, initState, initParams);
    if (this._cfg.startBigBombs > 0) giftBigBombs(columns, columns.length, lanes, this._cfg.startBigBombs);

    // ── Main loop — TURN-BASED, NO CLOCK ─────────────────────────────────────
    // Mirrors the shipped game: cars move ONLY on a correct shot, spawns happen
    // per advance. With infinite spawn, WIN comes from carsKilled >= some threshold
    // (approximated by total advances), LOSS = breach, or TIMEOUT = MAX_TURNS cap.
    // There is NO time pressure and speed.base has NO effect — difficulty falls
    // out of laneTargetCarCount, spawnBudget (now a density knob), car HP, colors, gridRows.
    // A synthetic `elapsed` is derived from TURN PROGRESS (not a clock) purely
    // so intensity phases (car-type mix) still ramp CALM → CLIMAX.
    const MAX_TURNS    = 3000;   // safety bound; a real level completes in < 100 turns,
                                 // so hitting this means the goal is effectively unreachable → loss
    const CRITICAL_ROW = Math.floor(BREACH_ROW * 0.75);

    const _isCorrect = () => rng.next() < profile.accuracy;

    // Top EVERY active lane up to laneTargetCarCount each advance (mirrors
    // GameLoop._refillLanes). No budget limit — lanes refill indefinitely to match
    // goal-based play. Each new car goes at the lowest unoccupied spawn row (0,1,…)
    // so fills don't stack; then re-sort descending by row so cars[0] stays the
    // front car (discreteLanes are plain objects, so unlike Lane this won't auto-sort).
    const _refillLanes = (phase) => {
      // §3c INFRA-C rate: the spawnScript stage may override the lane-fill target
      // (L20 surge crests/lulls). Same line as GameLoop._refillLanes — parity.
      const target = carDir.laneTarget(this._cfg.laneTargetCarCount);   // same call as GameLoop (final rush)
      for (const lane of discreteLanes) {
        let added = false;
        let arrivals = 0;   // one arrival per lane per advance — parity with GameLoop._refillLanes
        while (lane.cars.length < target && arrivals < 1) {
          arrivals++;
          const row = freeSpawnRow(lane.cars, STEP, this._cfg.gridRows);
          if (row < 0) break;   // lane physically full
          const car = carDir.generateCar({ id: lane.id }, phase, worldConfig, colors, this._cfg.gridRows);
          // No re-multiplication: car.hp already carries hpMultiplier (see the
          // opening-block parity note). Carry-over bait cars keep their 1-2 hp.
          const r = rec(car, row);
          placeArrival(lane.cars, r, row);   // parity with GameLoop._refillLanes: arrivals take the back
          lane.cars.push(r);
          added = true;
        }
        if (added) lane.cars.sort((a, b) => b.row - a.row);   // cars[0] = front (highest row)
      }
      revealStagedCars(discreteLanes.map(l => l.cars));   // parity with GameLoop._refillLanes
    };

    // ONE correct shot → advance ALL cars 1 row, breach-check, refill. Per shot.
    let surgeFrom = null;   // lane index of a volatile killed by this shot, if any
    let trafficMoves = 0;   // traffic lights run on these (frozen shots are not moves)
    const _advanceOneRow = (phase) => {
      totalAdvances++;
      // FREEZE: an activated freeze skips this advance entirely — cars don't move
      // forward, no breach, no refill (mirrors "your next shot is free, no cars advance").
      if (freezeSkips > 0) { freezeSkips--; surgeFrom = null; return; }
      // Same traffic rules as GameLoop._advanceGrid: speeders move 2, nobody
      // passes the car ahead, chameleons flip colour, a red light holds its lane.
      const move = trafficMoves++;
      for (const lane of discreteLanes) {
        if (!laneHeld(this._cfg.lights, lane.id, move)) advanceLaneCars(lane.cars, null, STEP);
        flipChameleons(lane.cars); healMenders(lane.cars);
      }
      if (surgeFrom !== null) {   // volatile surge — same helper the live game calls
        surgeOtherLanes(discreteLanes.map(l => l.cars), surgeFrom, STEP);
        surgeFrom = null;
      }
      // Safety net (L1-2): the same TrafficRules.holdAtLine the live GameLoop runs, before the breach.
      if (this._cfg.safetyNet) for (const lane of discreteLanes) holdAtLine(lane.cars, BREACH_ROW - 1);
      // Breach — the same TrafficRules.resolveBreach the live GameLoop runs.
      for (const lane of discreteLanes) {
        const { breached } = resolveBreach(lane.cars, BREACH_ROW - 1);
        if (breached.length > 0) lostAt = totalAdvances;   // marker (shot index), not a wall-clock time
      }
      if (lostAt !== null) return;
      _refillLanes(phase);
    };

    // Safety heuristic for realistic level simulation: assume a level is "won" if
    // the player can kill enough cars (rough proxy for goal completion). With infinite
    // spawn, we can't use budget as an exit criterion, so we use:
    // - A kill threshold based on duration (longer levels = more time to kill cars).
    // - A stall guard to exit unplayable states.
    // Rough scale: 90s level → ~20 kills. Adjust for actual duration.
    const KILL_TARGET = Math.round(20 * (duration / 90));   // legacy fallback (no goals)

    let turns  = 0;
    let stalls = 0;
    let continuesUsed  = 0;
    let progressAtLoss = null;   // goal progress (0..1) at the FIRST breach: how close the loss was
    while (turns < MAX_TURNS) {
      turns++;

      // Stop when:
      //   1. LOSS: a car breached (lostAt !== null) → won=false
      //   2. WIN: all goals complete (goal mode) / kill target reached (legacy)
      //   3. TIMEOUT: MAX_TURNS safety cap
      if (lostAt !== null && continuesUsed < this._cfg.continues) {
        // The first breach is recorded for near-miss analysis, then the CONTINUE plays out.
        progressAtLoss ??= hasGoals ? 1 - goalProgress.reduce((s, r) => s + r, 0) / Math.max(1, totalGoalCount) : carsKilled / Math.max(1, KILL_TARGET);
        continuesUsed++;
        for (const lane of discreteLanes) {
          lane.cars = pushTrafficBack(lane.cars.filter(c => c.row <= BREACH_ROW - 1), rescueRowsBack(BREACH_ROW));
        }
        lostAt = null;
        _refillLanes(phaseMan.getCurrentPhase());
      }
      if (lostAt !== null) {
        progressAtLoss ??= hasGoals ? 1 - goalProgress.reduce((s, r) => s + r, 0) / Math.max(1, totalGoalCount) : carsKilled / Math.max(1, KILL_TARGET);
        break;
      }
      if (hasGoals ? goalsMet() : carsKilled >= KILL_TARGET) break;

      // Phase from progress (goal completion in goal mode, else kills/target) so the
      // car-type mix still ramps CALM → CLIMAX. Shot-driven, NOT a clock.
      const progress = hasGoals
        ? 1 - goalProgress.reduce((s, r) => s + r, 0) / Math.max(1, totalGoalCount)
        : Math.min(1, carsKilled / Math.max(1, KILL_TARGET));
      const elapsed = duration * progress;
      carDir.setProgress(progress);   // §3c spawnScript stage keyed on kill-progress (parity w/ GameLoop)
      phaseMan.update(elapsed);
      const phase       = phaseMan.getCurrentPhase();
      const phaseParams = phaseMan.getParams();
      const gameState   = this._buildState(lanes, columns, colors, elapsed, phaseMan);

      shooterDir.fillColumns(columns, gameState, phaseParams);

      // ── Booster USE (WS3 §3b; skill-gated — optimal boosterIQ 0 skips all of this) ──
      if (boosterIQ > 0) {
        // FREEZE — a front car within 3 rows of breach → activate to skip the next advance.
        if (freezeCharges > 0
            && discreteLanes.some(l => l.cars.length > 0 && l.cars[0].row >= this._cfg.gridRows - 3)
            && rng.next() < boosterIQ) {
          freezeCharges--; freezeSkips++;
        }
        // BOMB — THREAT, not yield. The bomb clears an entire lane, so its yield is
        // deterministic (however many cars that lane holds) and a yield trigger would
        // just fire on the fullest lane at any time. What actually drives a player to
        // spend the charge is a lane about to breach, so the trigger is: some lane's
        // FRONT car is within BOMB_THREAT_ROWS of the breach line. The most-threatened
        // lane is the target, ties broken by car count (more cars = better spend).
        if (bombCharges > 0) {
          const threatRow = this._cfg.gridRows - this._cfg.bombThreatRows;
          let bestLane = null, bestFront = -1, bestCars = 0;
          for (const l of discreteLanes) {
            if (!l.cars.length) continue;
            const front = l.cars[0].row;
            if (front < threatRow) continue;
            if (front > bestFront || (front === bestFront && l.cars.length > bestCars)) {
              bestLane = l; bestFront = front; bestCars = l.cars.length;
            }
          }
          if (bestLane && rng.next() < boosterIQ) {
            bombCharges--;
            bombsFired++;
            // Parity with GameLoop.placeBombOnLane: the whole lane goes.
            for (const car of bestLane.cars) {
              carsKilled++; bombKills++; score += POINTS.car; applyKillToGoals(car.color, car.type, car.trait);
            }
            bestLane.cars.length = 0;
            // Parity with GameLoop._settleAfterClear: an empty board refills
            // (fresh spawns, no advance) so nothing can soft-lock.
            if (discreteLanes.every(l => l.cars.length === 0)) _refillLanes(phase);
            else revealStagedCars(discreteLanes.map(l => l.cars));   // parity: surviving lanes may hold only staged cars
          }
        }
        // COLOR CHANGE — ≥3 front cars share a colour that no column can currently
        // match → recolour those front cars to an available bomb colour (unlocks them).
        if (colorChangeCharges > 0) {
          const avail = new Set(columns.map(c => c.top()?.color).filter(Boolean));
          const frontCounts = new Map();
          for (const l of discreteLanes) if (l.cars.length > 0) {
            const col = l.cars[0].color;
            frontCounts.set(col, (frontCounts.get(col) ?? 0) + 1);
          }
          let lockColor = null;
          for (const [col, n] of frontCounts) if (n >= 3 && !avail.has(col)) { lockColor = col; break; }
          if (lockColor && avail.size > 0 && rng.next() < boosterIQ) {
            colorChangeCharges--;
            const target = [...avail][0];
            for (const l of discreteLanes) if (l.cars.length > 0 && l.cars[0].color === lockColor) l.cars[0].color = target;
          }
        }
      }

      const _threat = (car) => car.row + (car.trait === 'speeder' ? 1.5 : 0);
      const urgentLanes = discreteLanes
        .filter(l => l.cars.length > 0)
        // Threat order: nearest the breach first; a speeder counts as closer than
        // its row (it closes two rows a turn). Trait-free boards sort as before.
        .sort((a, b) => _threat(b.cars[0]) - _threat(a.cars[0]));
      // laneOrder 'random' (tuning only): a careless player who shoots any lane its bombs fit, not
      // the closest car first. Comparing it with the default measures whether lane order matters
      // on a level (owner 2026-11-14: L1-3 "no thinking at all"; tools/think-probe.mjs).
      // One shot per turn at a random lane its bombs can serve (it may pick the same lane again),
      // instead of one shot at every lane in threat order.
      if (this._cfg.laneOrder === 'random') {
        const servable = urgentLanes.filter(l => columns.some(c => { const s = c.top(); return s && canTarget(l.cars[0], s.color); }));
        const pick = servable.length ? servable[Math.floor(rng.next() * servable.length)] : urgentLanes[0];
        urgentLanes.length = 0;
        if (pick) urgentLanes.push(pick);
      }

      const usedCols  = new Set();
      const advBefore = totalAdvances;
      let didFire = false, didCycle = false;

      // Fire: CORRECT shot → damage + advance 1 row. WRONG shot → wasted bomb,
      // no advance (no cadence/time cost — there is no clock).
      const _fire = (col, lane, isCorrect = true) => {
        if (lostAt !== null) return;
        const s = columns[col].top();
        usedCols.add(col);
        columns[col].consume();
        _fireShooter(s, lane, isCorrect);
      };
      // A shot with a bomb already in hand (from a column top or the bench): the same resolution the
      // live GameLoop runs, including the advance it causes.
      const _fireShooter = (s, lane, isCorrect = true) => {
        if (lostAt !== null) return;
        if (this._cfg.onShot) this._cfg.onShot(isCorrect);  // tuning hook (per fired bomb)
        if (!isCorrect) { scoreChain = 0; return; }   // a misplay: bomb wasted, no advance, Hot Streak intact, combo broken (as GameLoop)
        correctShots++;
        didFire = true;
        if (lane.cars.length > 0) {
          // Hot Streak (TrafficRules): a charged bomb is supercharged — the SAME
          // resolver flag the live game passes.
          const power = streakOn && streakCharged;
          if (power) powerShots++;

          // CARRY-OVER: resolved by the GAME'S OWN CombatResolver (fixed 2026-07-31).
          //
          // This used to be `car.hp -= dmg; if (car.hp <= 0) shift()`, which THREW
          // AWAY all overflow damage. The shipped game carries overflow into the next
          // same-colour car, so the sim was scoring every level on a strictly weaker
          // damage model than ships — and the sim is the balance gate (VISION rule 6),
          // so every band number was measured against a game that does not exist.
          //
          // The file's own _applyDamage() was NOT the fix: it implements carry-over
          // but omits the per-car colour re-check, so it chains THROUGH mismatched
          // cars — the same divergence in the opposite direction. It is now deleted
          // rather than left as a second, subtly-wrong implementation to drift from.
          //
          // Calling the real resolver is the point: there is now ONE damage model.
          // Shooter colour is the front car's because `isCorrect` already decided this
          // is a matching shot; the resolver's per-car re-check is what stops the chain
          // at the first car of a different colour, exactly as the game does.
          // SWAP (swap.js): the one swap this turn allows, made just before the shot when it lets the
          // bomb's leftover damage carry into a same-colour car (GameLoop.swapCars, free, no turn).
          let swapped = false;
          if (swapOn) {   // probe counters: how often a swap exists at all, and how the doubles land
            if (swapOptions(discreteLanes, LANE_N).length) swapChances++;
            if (s.isDouble) { doublesFired++; if (lane.cars[1]?.color === s.color) doublesLined++; }
          }
          if (swapOn && this._cfg.swapPolicy !== 'never') {
            const sw = bestSwapForShot(discreteLanes, LANE_N, lane.id, s.color, s.damage * (power ? 2 : 1), !!s.isDouble);
            if (sw && swapCarsRule(discreteLanes, sw.a.lane, sw.a.car, sw.b.lane, sw.b.car)) { swapsMade++; swapped = true; }
          }
          const res = this._combat.resolve({ color: s.color, damage: s.damage, isDouble: !!s.isDouble }, laneView(lane), { power });
          if (res.armorBroken) armorBreaks++;
          const kills = res.kills;
          const destroyed = res.destroyed;
          surgeFrom = causesSurge(destroyed) ? lane.id : null;
          if (swapped && kills >= 2) swapMultiKills++;
          if (streakOn) ({ streak, charged: streakCharged } = nextStreak(streak, streakCharged, kills, power));
          score += shotPoints(kills, scoreChain, true);   // parity with GameLoop._resolveShot
          scoreChain = nextChain(scoreChain, true);
          carryOvers += res.carryOverKills;
          for (const dead of destroyed) {
            carsKilled++;
            applyKillToGoals(dead.color, dead.type, dead.trait);   // credit the level's goals
            currentCombo = (totalAdvances - lastKillTime <= COMBO_WINDOW) ? currentCombo + 1 : 1;
            lastKillTime = totalAdvances;
            if (currentCombo > maxCombo) maxCombo = currentCombo;
            // ── Booster EARN (skill-gated; mirrors shipped earn rules) ──────────
            if (boosterIQ > 0) {
              if (canFreeze && currentCombo % 3 === 0 && freezeCharges < 2) freezeCharges++;               // 3-kill chain → freeze
              if (carsKilled >= nextBombKill && bombCharges < 3) { bombCharges++; nextBombKill += KILLS_PER_BOMB; }  // KILLS_PER_BOMB kills → bomb
              if (canSwap && currentCombo % 4 === 0 && colorChangeCharges < 2) colorChangeCharges++;      // ~2 consecutive multi-kills → color change
            }
          }
        }
        _advanceOneRow(phase);
      };

      // Column choice for a lane's front car (TrafficRules.canTarget). A matching
      // colour takes the highest damage. Armour takes ANY bomb, so spend the one
      // least useful elsewhere: prefer a top no other front car can use, then the
      // lowest damage.
      // A DOUBLE bomb pays only when the car behind the front car is its colour (or one swap makes it
      // so): there it is the best bomb; elsewhere it is worth a bit less than a plain bomb (kept).
      const _lined = (lane, color) => {
        const nx = lane?.cars?.[1];
        if (!nx) return false;
        if (nx.color === color) return true;
        return swapOn && this._cfg.swapPolicy !== 'never' && !!swapFor(discreteLanes, LANE_N, lane.id, nx, color);
      };
      const _pickCol = (car, lane = null) => {
        let bestCol = -1, bestScore = -Infinity;
        const armored = (car.armor ?? 0) > 0;
        for (let c = 0; c < COL_N; c++) {
          if (usedCols.has(c)) continue;
          const s = columns[c].top();
          if (!s || !canTarget(car, s.color)) continue;
          let score;
          if (armored) {
            const usefulElsewhere = discreteLanes.some(l => l.cars[0] && l.cars[0] !== car && l.cars[0].color === s.color);
            score = (usefulElsewhere ? 0 : 100) - s.damage;
          } else if (s.isDouble) {
            // Big bomb: worth it on a car that needs two hits, or a one-hit car with its colour behind.
            score = ((car.hp ?? 1) + (car.armor ?? 0) >= 2 || _lined(lane, s.color)) ? 2 : 0.9;
          } else {
            score = s.damage;
          }
          if (score > bestScore) { bestScore = score; bestCol = c; }
        }
        return bestCol;
      };

      // BENCH (L13+): a parked bomb that serves a lane no column top can serve is fired at it; and when
      // the most threatened lane has no bomb anywhere, a top that serves NO front car is parked
      // (preferring a column whose next bomb serves that lane) — one store per turn, four slots.
      const _benchFire = (lane) => {
        const bi = bench.findIndex(b => canTarget(lane.cars[0], b.color));
        if (bi === -1) return false;
        const b = bench.splice(bi, 1)[0];
        benchShots++;
        _fireShooter(b, lane, true);
        return true;
      };
      if (benchOn && urgentLanes.length > 0 && lostAt === null) {
        const urgent = urgentLanes[0];
        const servedByTop = () => columns.some((c, i) => !usedCols.has(i) && c.top() && canTarget(urgent.cars[0], c.top().color));
        if (!servedByTop() && !_benchFire(urgent)) {
          // Dig for the bomb that serves the urgent lane: park useless tops while there is room
          // (every empty slot takes a bomb in the same turn, parity with DragDrop since 2026-10-31).
          for (let dig = 0; dig < BENCH_SIZE && bench.length < BENCH_SIZE && !servedByTop(); dig++) {
            const fronts = discreteLanes.map(l => l.cars[0]).filter(Boolean);
            let pick = -1, best = 0;
            for (let c = 0; c < COL_N; c++) {
              const top = columns[c].top();
              if (!top || columns[c].shooters.length < 2) continue;
              if (fronts.some(car => canTarget(car, top.color))) continue;   // a useful top stays
              const next = columns[c].shooters[1];
              const score = next && canTarget(urgent.cars[0], next.color) ? 2 : 1;
              if (score > best) { best = score; pick = c; }
            }
            if (pick === -1) break;
            bench.push(columns[pick].top()); columns[pick].consume(); benchStores++;
          }
        }
      }

      // Pass A — coverage: best column per urgent lane (a parked bomb when no column serves it).
      for (const lane of urgentLanes) {
        if (lostAt !== null) break;
        if (lane.cars.length === 0) continue;
        // MERGE: two plain tops of the front car's colour, the car behind it the same colour: one big
        // bomb takes both. The source column's top is used up, the fire column's top becomes big.
        const plan = mergeOn ? mergePlanFor(lane, columns.map(c => c.top()), usedCols) : null;
        if (plan) {
          mergeInto(columns[plan.fire].top(), columns[plan.source].top());
          columns[plan.source].consume();
          mergesMade++;
          _fire(plan.fire, lane, _isCorrect());
          continue;
        }
        const bestCol = _pickCol(lane.cars[0], lane);
        if (bestCol !== -1) _fire(bestCol, lane, _isCorrect());
        else if (benchOn) _benchFire(lane);
      }

      // Pass B — focus-fire on lanes near breach.
      for (const lane of urgentLanes) {
        if (lostAt !== null) break;
        if (lane.cars.length === 0 || lane.cars[0].row < CRITICAL_ROW) continue;
        for (let c = 0; c < COL_N; c++) {
          if (usedCols.has(c)) continue;
          const s = columns[c].top();
          if (s && canTarget(lane.cars[0], s.color)) { _fire(c, lane, _isCorrect()); break; }
        }
      }

      maxAdvPerTick = Math.max(maxAdvPerTick, totalAdvances - advBefore);
      if (lostAt !== null) continue;   // the loop head records the loss and plays a CONTINUE if one is left

      // Pass C — cyclers (avg/skilled/optimal) churn idle columns toward a match.
      if (profile.useCycle) {
        for (let c = 0; c < COL_N; c++) {
          if (usedCols.has(c)) continue;
          if (columns[c].shooters.length > 1) { columns[c].consume(); didCycle = true; }
        }
      }

      // Stall guard: a turn with no fire and no cycle would loop forever. Force
      // one column to discard (models the game's viability guard giving the
      // player a fresh top), guaranteeing state changes toward a match.
      if (!didFire && !didCycle) {
        let fc = -1, mx = 1;
        for (let c = 0; c < COL_N; c++) if (columns[c].shooters.length > mx) { mx = columns[c].shooters.length; fc = c; }
        if (fc !== -1) columns[fc].consume();
        else if (++stalls > 50) break;   // no bombs to cycle — abandon
      } else {
        stalls = 0;
      }
    }

    // Win: no breach + goals complete (goal mode) / kill target met (legacy).
    // Never wins on budget exhaustion (infinite spawn). Breach (or MAX_TURNS) = loss.
    const won = lostAt === null && (hasGoals ? goalsMet() : carsKilled >= KILL_TARGET);
    const timeElapsed     = 0;       // no wall-clock in the turn-based model
    const rescueWouldSave = false;   // (timer-based rescue heuristic n/a without a clock)

    return {
      won,
      timeElapsed,
      carsKilled,
      carryOvers,
      swapsMade,
      mergesMade,
      swapMultiKills,
      swapChances, doublesFired, doublesLined,
      fairnessOverrides: arbiter.overrideCount,
      totalSpawns:       arbiter.totalCount,
      maxCombo,
      rescueWouldSave,
      // Fidelity instrumentation — every correct shot advances exactly 1 row.
      correctShots,
      totalAdvances,
      maxAdvPerTick,
      turns,
      bombsFired,
      bombKills,
      powerShots,
      benchStores,
      benchShots,
      score,
      armorBreaks,
      continuesUsed,
      progressAtLoss,
    };
  }

  // A runner for a real level config — every field the live game reads from the
  // config, in one place, so tools and tests can't forget one (traits, bosses...).
  static fromLevel(cfg, opts = {}) {
    return new SimulationRunner({
      duration: cfg.duration, colors: cfg.colors, worldConfig: cfg.worldConfig,
      levelId: cfg.id, laneCount: cfg.laneCount, colCount: cfg.colCount,
      laneTargetCarCount: cfg.laneTargetCarCount, spawnBudget: cfg.spawnBudget,
      gridRows: cfg.gridRows, stepsPerRow: cfg.stepsPerRow, goals: cfg.goals ?? [],
      milestone: cfg.milestone, waves: cfg.waves, swap: cfg.swap,
      initialCars: cfg.initialCars ?? null, spawnScript: cfg.spawnScript ?? null,
      shooterColorWeights: cfg.shooterColorWeights ?? null,
      traits: cfg.traits ?? null,
      lights: cfg.lights ?? null, convoy: cfg.convoy ?? null, firstColors: cfg.firstColors ?? null,
      safetyNet: !!cfg.safetyNet,
      firstBombs: cfg.firstBombs ?? null, merge: cfg.merge,
      streak: typeof cfg.streak === 'boolean' ? cfg.streak : null,
      ...opts,
    });
  }

  // Run `count` levels starting from startSeed and return aggregate stats.
  runBatch(count, startSeed = 1) {
    let wins            = 0;
    let rescues         = 0;
    let totalKills      = 0;
    let totalCarryOvers = 0;
    let totalOverrides  = 0;
    let totalChecks     = 0;

    for (let i = 0; i < count; i++) {
      const r = this.runLevel(startSeed + i);
      if (r.won)             wins++;
      if (r.rescueWouldSave) rescues++;
      totalKills      += r.carsKilled;
      totalCarryOvers += r.carryOvers;
      totalOverrides  += r.fairnessOverrides;
      totalChecks     += r.totalSpawns;
    }

    return {
      count,
      winRate:              wins / count,
      avgCarsKilled:        totalKills / count,
      carryOverRate:        totalKills > 0 ? totalCarryOvers / totalKills : 0,
      fairnessOverrideRate: totalChecks > 0 ? totalOverrides / totalChecks : 0,
      // rescueWinRate: fraction of levels that end in a win (including rescued losses)
      rescueWinRate:        (wins + rescues) / count,
    };
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  _buildState(lanes, columns, colorPalette, elapsedTime, phaseMan) {
    return {
      lanes,
      columns,
      colorPalette,
      elapsedTime,
      phase: phaseMan.getCurrentPhase(),
    };
  }

}
