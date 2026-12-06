// Owner (6 Dec 2026): "release the pause" on the L1 BOMB lesson. One real player started L1 twice,
// stayed 11 minutes and never finished it; on the emulator the BOMB spotlight paused the game and
// every tap except the BOMB button did nothing. A spotlight opened with `skippable` now lets go
// when the player taps anywhere outside the highlighted button: the game resumes, the lesson is
// marked seen (it never comes back), and the BOMB stays in the bar for later.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('pixi.js', () => {
  class Node {
    constructor() { this.children = []; this.visible = true; this.alpha = 1; this.x = 0; this.y = 0; this.scale = { x: 1, y: 1 }; this._h = {}; }
    addChild(c) { this.children.push(c); return c; }
    destroy() {}
    on(ev, fn) { this._h[ev] = fn; return this; }
    emit(ev, e) { this._h[ev]?.(e); }
    toLocal(p) { return { x: p.x, y: p.y }; }
  }
  class Graphics extends Node {}
  for (const m of ['rect', 'roundRect', 'fill', 'cut', 'stroke']) Graphics.prototype[m] = function () { return this; };
  return { Container: Node, Graphics, Text: Node };
});
vi.mock('../src/renderer/UIIcon.js', () => ({ uiIcon: () => ({ x: 0, y: 0, scale: { x: 1, y: 1 }, destroy() {} }) }));
vi.mock('../src/renderer/PremiumUI.js', () => ({ GOLD: 0, bodyText: () => ({ width: 200, height: 20, x: 0, y: 0, destroy() {} }) }));
vi.mock('../src/renderer/ToyStyle.js', () => ({ INK: 0 }));

const { TutorialOrchestrator } = await import('../src/screens/TutorialOrchestrator.js');

const BOMB = { x: 235, y: 764, w: 72, h: 77 };
const stage = () => ({ addChild() {} });
const loop = () => ({ paused: false, pause() { this.paused = true; }, resume() { this.paused = false; } });

beforeEach(() => {
  const m = new Map();
  globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
});

describe('a skippable spotlight lets go on a tap away from its target', () => {
  it('a tap outside the button resumes the game, closes the lesson and marks it seen', () => {
    const gl = loop();
    const orch = new TutorialOrchestrator(stage(), gl);
    orch.start({ id: 'bomb', text: 'BOMB!', bounds: BOMB, pauseGame: true, skippable: true });
    expect(gl.paused).toBe(true);
    expect(orch.tapAt({ x: 195, y: 300 })).toBe(true);
    expect(gl.paused).toBe(false);
    expect(orch.isActive()).toBe(false);
    orch.start({ id: 'bomb', text: 'BOMB!', bounds: BOMB, pauseGame: true, skippable: true });
    expect(orch.isActive()).toBe(false);   // seen: never shown again
  });

  it('a tap on the button itself leaves the lesson to the button', () => {
    const gl = loop();
    const orch = new TutorialOrchestrator(stage(), gl);
    orch.start({ id: 'bomb', text: 'BOMB!', bounds: BOMB, pauseGame: true, skippable: true });
    expect(orch.tapAt({ x: 270, y: 800 })).toBe(false);
    expect(gl.paused).toBe(true);
    expect(orch.activeId()).toBe('bomb');
  });

  it('the real pointer on the dim layer reaches it', () => {
    const gl = loop();
    const orch = new TutorialOrchestrator(stage(), gl);
    orch.start({ id: 'bomb', text: 'BOMB!', bounds: BOMB, pauseGame: true, skippable: true });
    const layer = orch._layer;
    expect(layer.eventMode).toBe('static');
    layer.emit('pointertap', { global: { x: 100, y: 200 } });
    expect(gl.paused).toBe(false);
  });

  it('spotlights without skippable still wait for the action', () => {
    const gl = loop();
    const orch = new TutorialOrchestrator(stage(), gl);
    orch.start({ id: 'bench', text: 'Drag', bounds: BOMB, pauseGame: true });
    expect(orch.tapAt({ x: 195, y: 300 })).toBe(false);
    expect(gl.paused).toBe(true);
    expect(orch.activeId()).toBe('bench');
  });
});
