// Win-streak gift probe (2026-12-14): how much easier is a level that starts with 0 / 1 / 2 big bombs?
// Human profile (the tuning reference), levels L7-L40 and a few late ones.  node scripts/_streak-gift-probe.mjs [runs]
import { LevelManager } from '../src/game/LevelManager.js';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';
const N = +(process.argv[2] ?? 300);
const levels = [7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40, 60, 90, 120, 160, 200];
const rows = []; const lm = new LevelManager();
for (const id of levels) {
  lm.goToLevel(id);
  const cfg = lm.current;
  const rate = (big) => SimulationRunner.fromLevel(cfg, { skill: 'human', startBigBombs: big }).runBatch(N, 1).winRate * 100;
  const r = [0, 1, 2].map(rate);
  rows.push(r);
  console.log(`L${String(id).padEnd(4)} none ${r[0].toFixed(1).padStart(5)}%   1 big ${r[1].toFixed(1).padStart(5)}%   2 big ${r[2].toFixed(1).padStart(5)}%   (+${(r[1] - r[0]).toFixed(1)} / +${(r[2] - r[0]).toFixed(1)})`);
}
const avg = (k) => rows.reduce((a, r) => a + r[k] - r[0], 0) / rows.length;
console.log(`average gain: 1 big +${avg(1).toFixed(1)} points, 2 big +${avg(2).toFixed(1)} points`);
