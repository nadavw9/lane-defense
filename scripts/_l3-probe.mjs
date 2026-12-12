// L3 band probe (2026-12-13): careful (threat) vs careless (random) win rates for candidate configs.
import { LevelManager } from '../src/game/LevelManager.js';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';
const lm = new LevelManager(); lm.goToLevel(3); const base = lm.current;
const goalsOf = (n) => base.goals.map(g => ({ ...g, count: n }));
const variants = [
  ['current', {}],
  ['goal 10', { goals: goalsOf(10) }],
  ['goal 12', { goals: goalsOf(12) }],
  ['lane 2', { laneTargetCarCount: 2 }],
  ['lane 2 goal 12', { laneTargetCarCount: 2, goals: goalsOf(12) }],
  ['net', { safetyNet: true }],
];
const N = +(process.argv[2] ?? 1000);
for (const [name, over] of variants) {
  const cfg = { ...base, ...over };
  const row = [];
  for (const laneOrder of ['threat', 'random']) {
    const r = new SimulationRunner({ duration: cfg.duration, colors: cfg.colors, worldConfig: cfg.worldConfig, levelId: 3, skill: 'human',
      laneCount: cfg.laneCount, colCount: cfg.colCount, laneTargetCarCount: cfg.laneTargetCarCount, spawnBudget: cfg.spawnBudget,
      gridRows: cfg.gridRows, stepsPerRow: cfg.stepsPerRow, goals: cfg.goals ?? [], initialCars: cfg.initialCars ?? null,
      spawnScript: cfg.spawnScript ?? null, shooterColorWeights: cfg.shooterColorWeights ?? null, firstColors: cfg.firstColors ?? null,
      safetyNet: !!cfg.safetyNet, laneOrder });
    row.push(`${laneOrder} ${(r.runBatch(N, 1).winRate * 100).toFixed(1)}%`);
  }
  console.log(name.padEnd(16), row.join('  '));
}
console.log('goals', JSON.stringify(base.goals));
