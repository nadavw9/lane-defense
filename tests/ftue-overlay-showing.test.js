// The level's FTUEOverlay lives for the whole level on every 3-lane level (_makeFTUEOverlay returns
// null only for 4 lanes x 4 columns, and no level has 4 lanes since the 3-lane redesign). GameApp used
// `!!ftueOverlay` as "a lesson is on screen", so PopupQueue dropped every COMBO toast (POWER SHOT!,
// SUPERCHARGED!, FROZEN!, multi-kills, the win-streak gift) on every level. Found 14 Dec 2026 while
// the win-streak gift tag never appeared. isShowing() is the real question: is anything drawn?
import { describe, it, expect } from 'vitest';
import { FTUEOverlay } from '../src/screens/FTUEOverlay.js';
import { Container } from 'pixi.js';

describe('FTUEOverlay.isShowing', () => {
  it('an overlay with nothing to teach is not showing anything', () => {
    const o = new FTUEOverlay(new Container(), 390, 844, { id: 12, laneCount: 3, colCount: 3 });
    expect(o.isShowing()).toBe(false);
  });
  it('a hidden overlay is not showing anything', () => {
    const o = new FTUEOverlay(new Container(), 390, 844, { id: 12, laneCount: 3, colCount: 3 });
    o._hintVisible = true;
    o.setVisible(false);
    expect(o.isShowing()).toBe(false);
  });
  it('a live hint is showing', () => {
    const o = new FTUEOverlay(new Container(), 390, 844, { id: 12, laneCount: 3, colCount: 3 });
    o._hintVisible = true;
    expect(o.isShowing()).toBe(true);
  });
});
