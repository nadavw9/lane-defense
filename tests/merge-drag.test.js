// BIG BOMB BY MERGING, the input side (spec 2026-12-07-merge-bomb-design): a release over a
// same-colour plain bomb merges. The held bomb (a column top or a bench bomb) is used up; the target
// becomes the big bomb in its own place. Merge wins over the bench -> queue return when colours match.
// Built like bench-return-after-store.test.js: the prototype with stubs, no Pixi.
import { describe, it, expect } from 'vitest';
import { DragDrop } from '../src/input/DragDrop.js';
import { BenchStorage } from '../src/game/BenchStorage.js';
import { Column } from '../src/models/Column.js';
import { Shooter } from '../src/models/Shooter.js';

const bomb = (color, column = 0) => new Shooter({ color, damage: 1, column });

// Column 0 holds [Red, Blue]; column 1 holds [Red]; bench slot 3 holds Red; bench slot 2 empty.
function setup({ source = 'column', merge = true, now = true, benchReturn = false } = {}) {
  const bench = new BenchStorage();
  const cols = [new Column({ id: 0 }), new Column({ id: 1 })];
  cols[0].pushBottom(bomb('Red', 0)); cols[0].pushBottom(bomb('Blue', 0));
  cols[1].pushBottom(bomb('Red', 1));
  const benchRed = bomb('Red', 2);
  bench.store(benchRed, 3);
  const dd = Object.create(DragDrop.prototype);
  const log = { merges: [], snaps: 0, anims: 0 };
  const held = source === 'column' ? cols[0].top() : benchRed;
  Object.assign(dd, {
    _state: 'dragging',
    inputBlocked: false,
    _benchStorage: bench, _columns: cols, _benchReturnEnabled: benchReturn,
    _dragSource: source,
    _dragSourceIdx: source === 'column' ? 0 : 3,
    _dragSourceRow: source === 'column' ? 0 : -1,
    _dragShooter: held,
    _isMergeEnabled: () => merge,
    _canMergeNow: () => now,
    _onMerge: (e) => log.merges.push(e),
    _isShotInFlight: () => false,
    _benchRenderer: { getSlotCenter: (i) => ({ x: 100 + i, y: 500 }), draggingSlot: -1, setHighlight() {}, hitTestSlot: () => -1, _visible: true },
    _shooterRenderer: { getQueueSlotCenter: (c, r) => ({ x: 10 * c, y: 300 + r }), draggingColumn: -1, setReorderTarget() {}, clearReorderTarget() {} },
    _ghost: { x: 0, y: 0, scale: { set() {} } },
    _snapBack() { log.snaps++; },
    _startAnim() { log.anims++; },
    _destroyGhost() {},
    _clearHighlights() {},
    _hitTestColumn: () => -1,
    _hitTestBenchArea: () => false,
    _hitTestQueueSlot: () => null,
    _hitTestLane: () => -1,
    _onLaneClear: () => {},
  });
  dd._log = log;
  return { dd, bench, cols, benchRed };
}

describe('merge drop — a column top onto another column top', () => {
  it('the source is used up, the target becomes the big bomb, onMerge fires with both sides', () => {
    const { dd, cols } = setup();
    dd._hitTestColumn = () => 1;
    const target = cols[1].top();
    dd.onPointerUp(0, 0);
    expect(cols[0].shooters.map(s => s.color)).toEqual(['Blue']);     // Red used up
    expect(cols[1].top()).toBe(target);
    expect(target.isDouble).toBe(true);
    expect(target.damage).toBe(2);
    expect(dd._log.merges).toHaveLength(1);
    expect(dd._log.merges[0]).toMatchObject({ sourceKind: 'column', sourceIdx: 0, targetKind: 'column', targetIdx: 1 });
    expect(dd._log.merges[0].target).toBe(target);
    expect(dd._log.snaps).toBe(0);
    expect(dd._state).toBe('flying');
  });

  it('a different colour is not a merge (the drop goes on as before: here, it snaps back)', () => {
    const { dd, cols } = setup();
    cols[1].shooters[0] = bomb('Blue', 1);
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(cols[0].shooters).toHaveLength(2);
    expect(cols[1].top().isDouble).toBe(false);
  });

  it('the held column\'s own top is never a target', () => {
    const { dd, cols } = setup();
    dd._hitTestColumn = () => 0;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(cols[0].shooters).toHaveLength(2);
  });

  it('a charged source passes its charge to the big bomb', () => {
    const { dd, cols } = setup();
    dd._dragShooter.charged = true;
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(cols[1].top().charged).toBe(true);
  });
});

describe('merge drop — refused cases', () => {
  it('not while the level has no merge (before L6)', () => {
    const { dd, cols } = setup({ merge: false });
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(cols[0].shooters).toHaveLength(2);
  });

  it('not while a shot is in flight or the level is over (canMergeNow false)', () => {
    const { dd, cols } = setup({ now: false });
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(cols[1].top().isDouble).toBe(false);
  });

  it('a held column bomb that is no longer the top snaps back and merges nothing', () => {
    const { dd, cols } = setup();
    cols[0].consume();                       // the top changed under the drag
    dd._dragShooter = bomb('Red', 0);        // a stale reference to the old top
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(dd._log.snaps).toBe(1);
  });
});

describe('merge drop — a bench bomb', () => {
  it('a bench bomb onto a column top: the bench slot is taken, the top becomes big', () => {
    const { dd, bench, cols } = setup({ source: 'bench' });
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(bench.getSlot(3)).toBeFalsy();
    expect(cols[1].top().isDouble).toBe(true);
    expect(dd._log.merges[0]).toMatchObject({ sourceKind: 'bench', sourceIdx: 3, targetKind: 'column', targetIdx: 1 });
  });

  it('a column top onto an occupied bench slot: the source is used up, the bench bomb becomes big', () => {
    const { dd, bench, cols } = setup();
    dd._hitTestBenchArea = () => true;
    dd._benchRenderer.hitTestSlot = () => 3;
    const benchTarget = bench.getSlot(3);
    dd.onPointerUp(0, 0);
    expect(cols[0].shooters.map(s => s.color)).toEqual(['Blue']);
    expect(bench.getSlot(3)).toBe(benchTarget);
    expect(benchTarget.isDouble).toBe(true);
    expect(dd._log.merges[0]).toMatchObject({ targetKind: 'bench', targetIdx: 3 });
  });

  it('a bench bomb onto another bench slot of its colour merges there', () => {
    const { dd, bench } = setup({ source: 'bench' });
    bench.store(bomb('Red', 2), 1);
    dd._hitTestBenchArea = () => true;
    dd._benchRenderer.hitTestSlot = () => 1;
    dd.onPointerUp(0, 0);
    expect(bench.getSlot(3)).toBeFalsy();
    expect(bench.getSlot(1).isDouble).toBe(true);
  });

  it('merge wins over the bench -> queue return when the colours match', () => {
    const { dd, bench, cols } = setup({ source: 'bench', benchReturn: true });
    dd._hitTestQueueSlot = () => ({ col: 1, row: 0 });
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(1);
    expect(bench.getSlot(3)).toBeFalsy();
    expect(cols[1].shooters).toHaveLength(1);     // the return did not push a bomb onto column 1
    expect(cols[1].top().isDouble).toBe(true);
  });

  it('a bench bomb of another colour still returns to the queue as before', () => {
    const { dd, bench, cols } = setup({ source: 'bench', benchReturn: true });
    dd._dragShooter = bomb('Green', 2);
    bench.take(3); bench.store(dd._dragShooter, 3);
    dd._hitTestQueueSlot = () => ({ col: 1, row: 0 });
    dd._hitTestColumn = () => 1;
    dd.onPointerUp(0, 0);
    expect(dd._log.merges).toHaveLength(0);
    expect(cols[1].shooters.map(s => s.color)).toEqual(['Red', 'Green']);
  });
});

describe('merge — highlight while held', () => {
  it('the bench slot under the finger glows when it is a legal merge target', () => {
    const { dd, bench } = setup({ source: 'bench' });
    bench.store(bomb('Red', 2), 1);
    const calls = [];
    dd._benchRenderer.setHighlight = (slot, valid) => calls.push([slot, valid]);
    dd._hitTestBenchArea = () => true;
    dd._benchRenderer.hitTestSlot = () => 1;
    dd._updateHighlights(0, 0);
    expect(calls[calls.length - 1]).toEqual([1, true]);
  });
});
