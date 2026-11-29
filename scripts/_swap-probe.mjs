// CAR SWAP probe (2026-11-29): win rate per level with the swap + double bombs on (the diligent
// swapper sim) vs off, at the CURRENT tuning, plus swaps and swap multi-kills per run.
//   node scripts/_swap-probe.mjs 6,9,15,30 [runs=200]
import { LevelManager } from '../src/game/LevelManager.js';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';
import { bandFor } from '../tools/bands.mjs';
const ids = (process.argv[2] ?? '6,9,15,30,60,120').split(',').map(Number);
const RUNS = Number(process.argv[3] ?? 200);

for (const id of ids) {
  const lm = new LevelManager(); lm.goToLevel(id); const cfg = { ...lm.current, ...(process.env.DP ? { doubleBombP: Number(process.env.DP) } : {}) };
  const row = { id };
  for (const [k, over, opt] of [['on', {}, {}], ['dbl', {}, { swapPolicy: 'never' }], ['off', { swap: false }, {}]]) {
    const r = SimulationRunner.fromLevel({ ...cfg, ...over }, { skill: 'human', ...opt });
    let w = 0, sw = 0, mk = 0, ch = 0, df = 0, dl = 0, shots = 0;
    for (let s = 1; s <= RUNS; s++) { const o = r.runLevel(s); if (o.won) w++; sw += o.swapsMade ?? 0; mk += o.swapMultiKills ?? 0; ch += o.swapChances ?? 0; df += o.doublesFired ?? 0; dl += o.doublesLined ?? 0; shots += o.correctShots ?? o.totalShots ?? 0; }
    row[k] = Math.round(w / RUNS * 100);
    if (k === 'on') { row.swaps = +(sw / RUNS).toFixed(1); row.swapMK = +(mk / RUNS).toFixed(1); row.shotsWithASwap = +(ch / RUNS).toFixed(1); row.doubles = +(df / RUNS).toFixed(1); row.lined = +(dl / RUNS).toFixed(1); row.shots = +(shots / RUNS).toFixed(1); }
  }
  const b = bandFor(id); row.band = `${b.lo}-${b.hi}`;
  console.log(JSON.stringify(row));
}
