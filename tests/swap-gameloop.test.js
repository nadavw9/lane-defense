// CAR SWAP in the live loop (src/game/swap.js + GameLoop.swapCars). Free (no turn passes), ONE per
// turn, refilled when a turn completes; refused mid-shot or paused; a swap that lines up two
// same-colour cars lets a double bomb take both.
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
import { Shooter }         from '../src/models/Shooter.js';
import { POINTS }          from '../src/game/score.js';
import { Car }             from '../src/models/Car.js';

const mockApp = { ticker: { add: vi.fn(), remove: vi.fn() } };
function setup() {
  const lanes   = Array.from({ length: 4 }, (_, id) => new Lane({ id }));
  const columns = Array.from({ length: 4 }, (_, id) => new Column({ id }));
  const gs = new GameState({
    lanes, columns, colors: ['Red', 'Blue'],
    world: { hpMultiplier: 1, speed: { base: 5, variance: 0.3 } },
    duration: 90, phaseMan: new IntensityPhase(90),
    laneCount: 3, colCount: 3, gridRows: 5, spawnBudget: 12, laneTargetCarCount: 2,
  });
  gs.goals = [{ type: 'destroyTotal', count: 50 }]; gs.goalProgress = [50];
  gs.swapEnabled = true;
  const rng = new SeededRandom(3);
  const loop = new GameLoop({
    app: mockApp, gameState: gs, carDir: new CarDirector({}, rng),
    shooterDir: new ShooterDirector({}, rng, new FairnessArbiter()),
    combatResolver: new CombatResolver(), rng, onEnd: vi.fn(), onAdvance: vi.fn(),
  });
  return { gs, loop };
}
const mk = (color, row, hp, type = 'small', extra = {}) => {
  const c = new Car({ color, hp, speed: 5, type }); c.row = row; c.position = row * 25; Object.assign(c, extra); return c;
};
const shot = (color) => new Shooter({ color, damage: 1, column: 0 });
const dbl = (color) => new Shooter({ color, damage: 2, column: 0 });

describe('swapping in the loop', () => {
  it('trades two same-row cars, passes no turn, counts it', () => {
    const { gs, loop } = setup();
    const a = mk('Red', 3, 1), b = mk('Blue', 3, 1);
    gs.lanes[0].cars = [a]; gs.lanes[1].cars = [b];
    const turns = gs.turnCount;
    expect(loop.swapCars(0, a, 1, b)).toBe(true);
    expect(gs.lanes[0].cars[0]).toBe(b);
    expect(gs.lanes[1].cars[0]).toBe(a);
    expect(gs.turnCount).toBe(turns);
    expect(gs.swapsMade).toBe(1);
  });

  it('one swap per turn; the next completed turn gives it back', () => {
    const { gs, loop } = setup();
    const a = mk('Red', 3, 1), b = mk('Blue', 3, 1);
    gs.lanes[0].cars = [a]; gs.lanes[1].cars = [b];
    expect(loop.swapCars(0, a, 1, b)).toBe(true);
    expect(loop.swapCars(0, b, 1, a)).toBe(false);          // spent this turn
    loop._advanceGrid();
    expect(gs.swapsLeft).toBe(1);
    const x = gs.lanes[0].cars.find(c => c === b), y = gs.lanes[1].cars.find(c => c === a);
    expect(loop.swapCars(0, x, 1, y)).toBe(true);
  });

  it('a refused swap does not spend the turn\'s swap', () => {
    const { gs, loop } = setup();
    const a = mk('Red', 3, 1), b = mk('Red', 3, 1), c = mk('Blue', 3, 1);
    gs.lanes[0].cars = [a]; gs.lanes[1].cars = [b]; gs.lanes[2].cars = [c];
    expect(loop.swapCars(0, a, 1, b)).toBe(false);          // same colour
    expect(gs.swapsLeft).toBe(1);
    expect(loop.swapCars(0, a, 2, c)).toBe(true);
  });

  it('refuses before the level that teaches it, mid-shot and after the end (a paused loop takes it: the guided first swap pauses the game)', () => {
    const { gs, loop } = setup();
    const a = mk('Red', 3, 1), b = mk('Blue', 3, 1);
    gs.lanes[0].cars = [a]; gs.lanes[1].cars = [b];
    gs.swapEnabled = false;
    expect(loop.swapCars(0, a, 1, b)).toBe(false);
    gs.swapEnabled = true;
    loop._pendingShot = { shooter: shot('Red'), laneIdx: 0 };
    expect(loop.swapCars(0, a, 1, b)).toBe(false);
    loop._pendingShot = null;
    gs.isOver = true;
    expect(loop.swapCars(0, a, 1, b)).toBe(false);
    expect(gs.swapsLeft).toBe(1);
  });

  it('a swap that lines up two reds lets a double bomb take both (one shot, two kills)', () => {
    const { gs, loop } = setup();
    const r1 = mk('Red', 3, 1), b1 = mk('Blue', 2, 1), b2 = mk('Blue', 3, 1), r2 = mk('Red', 2, 1);
    gs.lanes[0].cars = [r1, b1]; gs.lanes[1].cars = [b2, r2];
    expect(loop.swapCars(0, b1, 1, r2)).toBe(true);
    expect(gs.lanes[0].cars.map(c => c.color)).toEqual(['Red', 'Red']);
    loop._resolveShot(dbl('Red'), 0);
    expect(gs.lanes[0].cars.includes(r1)).toBe(false);
    expect(gs.lanes[0].cars.includes(r2)).toBe(false);
    expect(gs.swapMultiKills).toBe(1);
  });

  it('the guided first swap pauses the game: the swap still goes through', () => {
    const { gs, loop } = setup();
    const a = mk('Red', 3, 1), b = mk('Blue', 3, 1);
    gs.lanes[0].cars = [a]; gs.lanes[1].cars = [b];
    loop.pause();
    expect(loop.swapCars(0, a, 1, b)).toBe(true);
  });

  it('a continue gives the swap back', () => {
    const { gs, loop } = setup();
    gs.swapsLeft = 0; gs.swappedLanes.push(1);
    loop.prepareForRescue();
    expect(gs.swapsLeft).toBe(1);
    expect(gs.swappedLanes).toEqual([]);
  });
});
