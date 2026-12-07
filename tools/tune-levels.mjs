// Level auto-tuner — puts every level at the centre of its win-rate band (tools/bands.mjs,
// skill=human, the first breach loses) by moving, in this order (2026-10-30, owner: "levels are too short
// and too easy"):
//   too EASY at the authored goals: heavier traffic (heft up to 1), then LONGER goals (up to GS_HI);
//   too HARD at the authored goals: lighter traffic (heft down to HEFT_LO), then a thinner mix of
//   the traits no goal asks for and more of the ones a goal asks for (levelDsl.tuneTraits), then
//   SHORTER goals (down to GS_LO, never below).
// Car HP per TYPE is fixed on every level — only the mix, the traits and the goal count move.
//
//   node tools/tune-levels.mjs 4-40 [runs=200] [--write]   → JSON { id: { heft, ts, gs, win } }
//
// --write stores the result in src/game/lateTuning.js (LevelManager applies L1-40 on load,
// levelDsl.lv() applies L41+). The authored goals stay on cfg.baseGoals, so the tuner always
// starts from the design, never from its own output.
import { LevelManager, LEVEL_COUNT } from '../src/game/LevelManager.js';
import { scaleGoal, tuneTraits } from '../src/game/levelDsl.js';
import { bandFor } from './bands.mjs';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';

const [range = `4-${LEVEL_COUNT}`, runsArg = '200'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const [lo, hi = lo] = range.split('-').map(Number);
const RUNS = Number(runsArg);
const band = (id) => { const b = bandFor(id); return [b.lo, b.hi]; };

// A level's authored trait mix, before any tuning scale was applied (late levels
// carry it as baseTraits; the hand-tuned L1-40 just use traits).
const baseTraitsOf = (cfg) => cfg.baseTraits ?? cfg.traits ?? null;
const goalsAt = (cfg, k) => (cfg.baseGoals ?? cfg.goals).map(g => scaleGoal(g, k));

function winRate(cfg, heft, traitScale = 1, goalScale = 1, goalBoost = 1) {
  const traits = tuneTraits(baseTraitsOf(cfg), cfg.baseGoals ?? cfg.goals, traitScale, goalBoost);
  const c = { ...cfg, worldConfig: { ...cfg.worldConfig, heft }, ...(traits ? { traits } : {}),
    goals: goalsAt(cfg, goalScale) };
  const r = SimulationRunner.fromLevel(c, { skill: 'human' });   // the tuning reference (bands.mjs)
  let w = 0;
  for (let s = 1; s <= RUNS; s++) if (r.runLevel(s).won) w++;
  return (w / RUNS) * 100;
}

const HEFT_LO = 0.15, HEFT_HI = 1;           // some weight always stays in the mix
const GS_LO = 0.3, GS_HI = 1.6;              // goal scale: 30% of the authored count up to 60% longer (2026-11-26: 0.5 left 28 levels out of band once the first breach lost)
const TRAIT_SCALES = [0.85, 0.7, 0.55, 0.4];
const GOAL_BOOSTS  = [1.25, 1.5, 1.75, 2];   // a trait goal's own cars, after the others are thinned
// f falls as x rises; find x in [lo0, hi0] with f(x) ~ target.
const bisect = (lo0, hi0, f, target) => {
  let a = lo0, b = hi0;
  for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (f(m) > target) a = m; else b = m; }
  return (a + b) / 2;
};
// Win rate FALLS as heft rises and as the goal scale rises, so one bisect serves every lever.
const r2 = (x) => Math.round(x * 100) / 100;

const out = {};
for (let id = lo; id <= hi; id++) {
  const lm = new LevelManager(); lm.goToLevel(id);
  let cfg = { ...lm.current, colors: lm.current.baseColors ?? lm.current.colors };   // start from the authored palette
  const [bLo, bHi] = band(id); const target = (bLo + bHi) / 2;
  const heft0 = cfg.tuneHeft ?? cfg.worldConfig.heft ?? 0.3;
  let heft = heft0, gs = 1, ts = 1, gb = 1, dc = null;
  const win = () => winRate(cfg, heft, ts, gs, gb);
  const traitGoal = (cfg.baseGoals ?? cfg.goals).some(g => g.type === 'destroyTrait');
  if (win() >= target) {
    // Too easy: heavier first, then longer.
    heft = r2(bisect(heft0, HEFT_HI, (m) => winRate(cfg, m, ts, gs, gb), target));
    if (heft >= HEFT_HI - 0.01 && win() >= target) {
      gs = r2(bisect(1, GS_HI, (m) => winRate(cfg, heft, ts, m, gb), target));
    }
  } else {
    // Too hard: lighter first, then a thinner trait mix, then shorter.
    heft = r2(bisect(HEFT_LO, heft0, (m) => winRate(cfg, m, ts, gs, gb), target));
    if (heft <= HEFT_LO + 0.01 && win() < target && baseTraitsOf(cfg)) {
      for (const t of TRAIT_SCALES) { ts = t; if (win() >= target) break; }
      if (traitGoal && win() < target) {
        // More of a goal's own cars shortens the level, but some goal traits are hazards
        // (volatile surges, menders heal): keep the boost that actually wins most.
        let best = win(), bestB = 1;
        for (const b of GOAL_BOOSTS) {
          gb = b; const w = win();
          if (w > best) { best = w; bestB = b; }
          if (w >= target) { bestB = b; break; }
        }
        gb = bestB;
      }
    }
    if (win() < target) {
      gs = r2(bisect(GS_LO, 1, (m) => winRate(cfg, heft, ts, m, gb), target));
      // Goal counts are integers, so win(gs) is a staircase: polish to the nearest step.
      let bestE = Infinity, bestG = gs;
      for (let d = -0.06; d <= 0.0601; d += 0.02) {
        const g2 = r2(Math.min(1, Math.max(GS_LO, gs + d))); const e = Math.abs(winRate(cfg, heft, ts, g2, gb) - target);
        if (e < bestE) { bestE = e; bestG = g2; }
      }
      gs = bestG;
    }
    // Last lever (2026-12-07, replaces the random double-bomb chance that went with the random doubles):
    // still below the band at every floor -> ONE colour fewer (never a colour a goal names, never under
    // three), then the goal boost and the goal scale again from the top.
    const named = new Set((cfg.baseGoals ?? cfg.goals).map(g => g.color).filter(Boolean));
    const drop = [...cfg.colors].reverse().find(c => !named.has(c));
    if (win() < bLo && cfg.colors.length > 3 && drop) {
      dc = drop; cfg = { ...cfg, colors: cfg.colors.filter(c => c !== dc) };
      if (traitGoal) {
        let best = -1, bestB = 1;
        for (const b of [1, ...GOAL_BOOSTS, 2.5]) { gb = b; const w = win(); if (Math.abs(w - target) < Math.abs(best - target)) { best = w; bestB = b; } }
        gb = bestB;
      }
      gs = 1;
      if (win() < target) {
        gs = r2(bisect(GS_LO, 1, (m) => winRate(cfg, heft, ts, m, gb), target));
        let bestE = Infinity, bestG = gs;
        for (let d = -0.06; d <= 0.0601; d += 0.02) {
          const g2 = r2(Math.min(1, Math.max(GS_LO, gs + d))); const e = Math.abs(winRate(cfg, heft, ts, g2, gb) - target);
          if (e < bestE) { bestE = e; bestG = g2; }
        }
        gs = bestG;
      }
    }
  }
  const w = win();
  out[id] = { heft, ts, gs, gb, ...(dc ? { dc } : {}), win: +w.toFixed(1), band: `${bLo}-${bHi}` };
  const flag = (w < bLo - 3 || w > bHi + 3 || gs <= GS_LO + 0.02) ? '  <-- CHECK' : '';
  console.error(`L${id}: heft ${heft} traits x${ts} goalTraits x${gb} goals x${gs}${dc ? ` minus ${dc}` : ''} -> ${w.toFixed(1)}% (${bLo}-${bHi})${flag}`);
}
console.log(JSON.stringify(out));
if (process.argv.includes('--write')) {
  const { LATE_TUNING } = await import('../src/game/lateTuning.js');
  const merged = { ...LATE_TUNING };
  for (const [id, r] of Object.entries(out)) merged[id] = { heft: r.heft, ts: r.ts, gs: r.gs, gb: r.gb ?? 1, ...(r.dc ? { dc: r.dc } : {}) };
  const body = Object.entries(merged).sort((a, b) => a[0] - b[0]).map(([id, r]) => `  ${id}: { heft: ${r.heft}, ts: ${r.ts}, gs: ${r.gs}, gb: ${r.gb ?? 1}${r.dc ? `, dc: '${r.dc}'` : ''} },`).join('\n');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('../src/game/lateTuning.js', import.meta.url),
    `// GENERATED by \`node tools/tune-levels.mjs 1-200 --write\`. Do not hand-edit.\n// heft = spawn-mix weight, ts = scale of the traits no goal asks for, gb = boost of the traits a goal asks for, gs = goal scale (1 = authored), dc = the one colour dropped (the last lever).\nexport const LATE_TUNING = {\n${body}\n};\n`);
  console.error('wrote src/game/lateTuning.js');
}
