// The tuner's last lever (2026-12-01): a level still too hard with the lightest traffic, the
// thinnest trait mix and the shortest goal gets more DOUBLE bombs (lateTuning `dp`). The level
// config must carry it to the game and the sim (cfg.doubleBombP -> swap.doubleChanceFor).
import { describe, it, expect } from 'vitest';
import { LATE_TUNING } from '../src/game/lateTuning.js';
import { LevelManager } from '../src/game/LevelManager.js';
import { doubleChanceFor, DOUBLE_P } from '../src/game/swap.js';

const cfgOf = (id) => { const lm = new LevelManager(); lm.goToLevel(id); return lm.current; };

describe('tuned double-bomb chance', () => {
  it('every dp in lateTuning reaches the level config and the double chance', () => {
    const tuned = Object.entries(LATE_TUNING).filter(([, t]) => t.dp != null);
    expect(tuned.length).toBeGreaterThan(0);
    for (const [id, t] of tuned) {
      const cfg = cfgOf(Number(id));
      expect(cfg.doubleBombP, `L${id}`).toBe(t.dp);
      expect(doubleChanceFor(cfg), `L${id}`).toBe(t.dp);
      expect(t.dp).toBeGreaterThan(DOUBLE_P);
    }
  });
  it('a level without dp keeps the default', () => {
    const id = Object.entries(LATE_TUNING).find(([k, t]) => t.dp == null && Number(k) > 6)[0];
    expect(doubleChanceFor(cfgOf(Number(id)))).toBe(DOUBLE_P);
  });
});
