// The simulator's bot merges when it pays and never otherwise (mergePlanFor, SimulationRunner).
import { describe, it, expect } from 'vitest';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';
import { LevelManager } from '../src/game/LevelManager.js';

const cfgOf = (id) => { const lm = new LevelManager(); lm.goToLevel(id); return lm.current; };

describe('sim — the bot merges big bombs', () => {
  it('on L6 (merge from the level) the bot makes merges across seeds', () => {
    const cfg = cfgOf(6);
    const merges = [];
    for (let s = 1; s <= 12; s++) {
      merges.push(SimulationRunner.fromLevel(cfg, { skill: 'human' }).runLevel(s).mergesMade);
    }
    expect(merges.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it('with merging switched off in the config, the bot never merges', () => {
    const cfg = { ...cfgOf(6), merge: false };
    for (let s = 1; s <= 6; s++) {
      expect(SimulationRunner.fromLevel(cfg, { skill: 'human' }).runLevel(s).mergesMade).toBe(0);
    }
  });

  it('before the merge level (L5) the bot never merges', () => {
    const cfg = cfgOf(5);
    for (let s = 1; s <= 6; s++) {
      expect(SimulationRunner.fromLevel(cfg, { skill: 'human' }).runLevel(s).mergesMade).toBe(0);
    }
  });
});
