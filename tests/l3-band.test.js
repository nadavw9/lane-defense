// L3 back in its band (2026-12-13, owner's pick): with the first breach losing (since 26 Nov),
// L3 with three cars per lane lost ~50% of careless (random-lane) players. Two cars per lane: careless
// ~90%, closest-first ~100%. Pins both sides: easy enough for a new player, and the closest car still matters.
import { describe, it, expect } from 'vitest';
import { LevelManager } from '../src/game/LevelManager.js';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';

function winRate(laneOrder, runs) {
  const lm = new LevelManager(); lm.goToLevel(3); const cfg = lm.current;
  return new SimulationRunner({ duration: cfg.duration, colors: cfg.colors, worldConfig: cfg.worldConfig, levelId: 3,
    skill: 'human', laneCount: cfg.laneCount, colCount: cfg.colCount, laneTargetCarCount: cfg.laneTargetCarCount,
    spawnBudget: cfg.spawnBudget, gridRows: cfg.gridRows, stepsPerRow: cfg.stepsPerRow, goals: cfg.goals ?? [],
    firstColors: cfg.firstColors ?? null, safetyNet: !!cfg.safetyNet, laneOrder }).runBatch(runs, 1).winRate;
}

describe('L3 difficulty', () => {
  it('a careless player wins at least 85% of the time', () => {
    expect(winRate('random', 600)).toBeGreaterThanOrEqual(0.85);
  }, 30_000);
  it('picking the closest car first still wins more (the lesson stays)', () => {
    expect(winRate('threat', 300) - winRate('random', 600)).toBeGreaterThan(0.04);
  }, 30_000);
});
