// L6 "Big bomb" opening (2026-12-07): the scripted firstBombs must survive the FairnessArbiter so
// that two column tops share a colour AND that colour is lined up twice at the front of a lane.
// Found in QA: script red/red/blue came out red/blue/blue, because FR-5 ("two colours on top")
// recoloured column 2's red while only two columns were filled.
import { describe, it, expect } from 'vitest';
import { ShooterDirector } from '../src/director/ShooterDirector.js';
import { FairnessArbiter } from '../src/director/FairnessArbiter.js';
import { Column } from '../src/models/Column.js';
import { SeededRandom } from '../src/utils/SeededRandom.js';
import { LevelManager } from '../src/game/LevelManager.js';

const cfgOf = (id) => { const lm = new LevelManager(); lm.goToLevel(id); return lm.current; };

describe('L6 opening: a merge is on offer from the first move', () => {
  it('two column tops share a colour that a lane holds twice at its front', () => {
    const cfg = cfgOf(6);
    // Lanes as dealt by initialCars: front = highest row.
    const lanes = [0, 1, 2].map(l => {
      const cars = cfg.initialCars.filter(c => c.lane === l).sort((a, b) => b.row - a.row);
      return { cars, frontCar: () => cars[0] };
    });
    const columns = [0, 1, 2].map(id => new Column({ id }));
    const dir = new ShooterDirector({}, new SeededRandom(1), new FairnessArbiter());
    dir.setBombScript(cfg.firstBombs);
    const state = { lanes, columns, colorPalette: cfg.colors };
    dir.fillColumns(columns, state, {});
    const tops = columns.map(c => c.top().color);
    const pairColour = tops.find((c, i) => tops.indexOf(c) !== i);
    expect(pairColour, `tops ${tops}`).toBeTruthy();
    const lined = lanes.some(l => l.cars[0]?.color === pairColour && l.cars[1]?.color === pairColour);
    expect(lined, `tops ${tops}; no lane with two ${pairColour} in front`).toBe(true);
  });
});
