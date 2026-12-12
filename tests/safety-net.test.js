// Safety net on the first lessons (L1-2), 2026-12-12. Research (12 games, onboarding report
// 2026-12-10): the first levels of the best puzzle games cannot be lost, and the lesson is kept by
// guiding the player at the critical moment (Candy Crush tutorial hand, Royal Match / Cut the Rope
// openings). Here: on a level with `safetyNet`, a car that would roll past the line stops ON the
// line instead, the cars behind queue up behind it, and the game tells the renderer which lane
// was held (the hand then shows the bomb for that car). The simulator runs the same rule.

import { describe, it, expect, vi } from 'vitest';
import { GameLoop }        from '../src/game/GameLoop.js';
import { GameState }       from '../src/game/GameState.js';
import { CombatResolver }  from '../src/game/CombatResolver.js';
import { CarDirector }     from '../src/director/CarDirector.js';
import { ShooterDirector } from '../src/director/ShooterDirector.js';
import { FairnessArbiter } from '../src/director/FairnessArbiter.js';
import { IntensityPhase }  from '../src/director/IntensityPhase.js';
import { SeededRandom }    from '../src/utils/SeededRandom.js';
import { Lane }            from '../src/models/Lane.js';
import { Column }          from '../src/models/Column.js';
import { Car }             from '../src/models/Car.js';
import { holdAtLine }      from '../src/director/TrafficRules.js';
import { LevelManager }    from '../src/game/LevelManager.js';
import { SimulationRunner } from '../src/simulation/SimulationRunner.js';

const mockApp = { ticker: { add: vi.fn(), remove: vi.fn() } };

function makeState(opts = {}) {
  const { laneCount = 2, ...rest } = opts;
  const lanes    = Array.from({ length: laneCount }, (_, id) => new Lane({ id }));
  const columns  = Array.from({ length: 4 }, (_, id) => new Column({ id }));
  const gs = new GameState({
    lanes, columns, colors: ['Red', 'Blue'],
    world: { hpMultiplier: 1, speed: { base: 5, variance: 0.5 } },
    duration: 90, phaseMan: new IntensityPhase(90), laneCount, colCount: 2, gridRows: 11,
    ...rest,
  });
  return { gs, lanes };
}
function makeLoop(gs, overrides = {}) {
  const rng = new SeededRandom(1);
  return new GameLoop({
    app: mockApp, gameState: gs,
    carDir: new CarDirector({}, rng), shooterDir: new ShooterDirector({}, rng, new FairnessArbiter()),
    combatResolver: new CombatResolver(), rng, ...overrides,
  });
}
const car = (color, row) => { const c = new Car({ color, hp: 1, speed: 5, row }); c.position = row; return c; };

describe('holdAtLine (TrafficRules)', () => {
  it('stops the front car on the last row and queues the cars behind it', () => {
    const cars = [car('Red', 11), car('Blue', 10), car('Red', 8)];   // front-first, after a move
    expect(holdAtLine(cars, 10)).toBe(true);
    expect(cars.map(c => c.row)).toEqual([10, 9, 8]);
  });
  it('changes nothing and reports false when no car is past the line', () => {
    const cars = [car('Red', 10), car('Blue', 7)];
    expect(holdAtLine(cars, 10)).toBe(false);
    expect(cars.map(c => c.row)).toEqual([10, 7]);
  });
  it('never moves a car backwards (half-row steps)', () => {
    const cars = [car('Red', 10.5), car('Blue', 9.5)];
    holdAtLine(cars, 10);
    expect(cars[0].row).toBe(10);
    expect(cars[1].row).toBe(9);    // was 9.5: capped one row behind the held car
  });
});

describe('GameLoop with a safety net', () => {
  it('a car reaching the line stops there: no loss, the held lane is reported', () => {
    const onEnd = vi.fn(), onSafetyHold = vi.fn();
    const { gs, lanes } = makeState({ spawnBudget: 0 });
    gs.safetyNet = true;
    const loop = makeLoop(gs, { onEnd });
    loop._onSafetyHold = onSafetyHold;
    lanes[1].addCar(car('Red', 10));
    loop._advanceGrid();
    expect(gs.isOver).toBe(false);
    expect(onEnd).not.toHaveBeenCalled();
    expect(lanes[1].cars[0].row).toBe(10);
    expect(onSafetyHold).toHaveBeenCalledWith(1);
  });
  it('without the net the same move still loses (every other level unchanged)', () => {
    const onEnd = vi.fn();
    const { gs, lanes } = makeState({ spawnBudget: 0 });
    const loop = makeLoop(gs, { onEnd });
    lanes[1].addCar(car('Red', 10));
    loop._advanceGrid();
    expect(gs.isOver).toBe(true);
    expect(onEnd).toHaveBeenCalledWith(false, 1);
  });
});

describe('levels with the net', () => {
  it('L1 and L2 have it; L3 does not', () => {
    const lm = new LevelManager();
    const net = (id) => { lm.goToLevel(id); return !!lm.current.safetyNet; };
    expect([net(1), net(2), net(3)]).toEqual([true, true, false]);
  });
  it('the simulator applies it: L2 cannot be lost even by a careless player', () => {
    const lm = new LevelManager(); lm.goToLevel(2); const cfg = lm.current;
    const r = new SimulationRunner({ duration: cfg.duration, colors: cfg.colors, worldConfig: cfg.worldConfig,
      levelId: 2, skill: 'human', laneCount: cfg.laneCount, colCount: cfg.colCount,
      laneTargetCarCount: cfg.laneTargetCarCount, spawnBudget: cfg.spawnBudget, gridRows: cfg.gridRows,
      stepsPerRow: cfg.stepsPerRow, goals: cfg.goals ?? [], firstColors: cfg.firstColors ?? null,
      safetyNet: cfg.safetyNet, laneOrder: 'random' });
    expect(r.runBatch(300, 1).winRate).toBe(1);
  });
});
