// The tuner's last lever (2026-12-07): a level still too hard at every floor plays with ONE colour
// fewer (lateTuning `dc` = the dropped colour). It replaced the random double-bomb chance (`dp`),
// which went with the random doubles. Never a colour a goal names, never below three colours.
import { describe, it, expect } from 'vitest';
import { LATE_TUNING } from '../src/game/lateTuning.js';
import { LevelManager } from '../src/game/LevelManager.js';

const cfgOf = (id) => { const lm = new LevelManager(); lm.goToLevel(id); return lm.current; };
const dropped = Object.entries(LATE_TUNING).filter(([, t]) => t.dc != null).map(([id, t]) => [Number(id), t.dc]);

describe('lateTuning dc: one colour fewer on the levels too hard at every floor', () => {
  it('is used by the levels still too hard at every other floor (L86, L157 after the 7 Dec retune)', () => {
    const ids = dropped.map(([id]) => id);
    for (const id of [86, 157]) expect(ids, `L${id}`).toContain(id);
  });

  it('removes that colour from the level and keeps the authored palette on baseColors', () => {
    for (const [id, dc] of dropped) {
      const cfg = cfgOf(id);
      expect(cfg.colors, `L${id}`).not.toContain(dc);
      expect(cfg.baseColors, `L${id}`).toContain(dc);
      expect(cfg.colors.length, `L${id}`).toBeGreaterThanOrEqual(3);
      expect(cfg.colors.length, `L${id}`).toBe(cfg.baseColors.length - 1);
    }
  });

  it('never drops a colour a goal names', () => {
    for (const [id, dc] of dropped) {
      for (const g of cfgOf(id).goals) expect(g.color, `L${id}`).not.toBe(dc);
    }
  });
});
