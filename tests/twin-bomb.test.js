// The BIG bomb's picture (twinBomb.js, look C): the powerball is drawn ONCE, on a radial aura of the
// bomb's colour, with three white sparkles. Checked against a mock 2D context (no canvas in tests).
import { describe, it, expect } from 'vitest';
import { drawTwinBomb } from '../src/renderer/twinBomb.js';

function mockCtx() {
  const calls = { drawImage: [], gradients: [], lineTo: 0, fills: 0 };
  const ctx = {
    fillStyle: null,
    clearRect() {}, beginPath() {}, closePath() {}, arc() {},
    lineTo() { calls.lineTo++; },
    fill() { calls.fills++; },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const g = { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
      calls.gradients.push({ r0, r1, g });
      return g;
    },
    drawImage(...args) { calls.drawImage.push(args); },
  };
  return { ctx, calls };
}

describe('big bomb picture (twinBomb, look C)', () => {
  it('draws the powerball exactly once, centred, at 1.18 x the canvas', () => {
    const { ctx, calls } = mockCtx();
    drawTwinBomb(ctx, {}, 512, 512, 'Blue');
    expect(calls.drawImage).toHaveLength(1);
    const [, x, y, w, h] = calls.drawImage[0];
    expect(w).toBeCloseTo(512 * 1.18);
    expect(h).toBeCloseTo(512 * 1.18);
    expect(x + w / 2).toBeCloseTo(256);
    expect(y + h / 2).toBeCloseTo(256);
  });

  it('paints a radial aura in the bomb colour, from 0.85R to 1.65R, before the ball', () => {
    const { ctx, calls } = mockCtx();
    drawTwinBomb(ctx, {}, 512, 512, 'Blue');
    const aura = calls.gradients[0];
    const R = 512 * 1.18 * 0.25;
    expect(aura.r0).toBeCloseTo(R * 0.85);
    expect(aura.r1).toBeCloseTo(R * 1.65);
    expect(aura.g.stops[0]).toEqual([0, '#2F8CFF' + 'ff']);
    expect(aura.g.stops[1]).toEqual([1, '#2F8CFF' + '00']);
  });

  it('three white sparkles are filled, none of them part of the aura or the ball', () => {
    const { ctx, calls } = mockCtx();
    drawTwinBomb(ctx, {}, 512, 512, 'Red');
    expect(calls.lineTo).toBe(3 * 8);   // three 8-vertex stars
    expect(calls.fills).toBe(1 + 3);    // aura + three sparkles
  });

  it('uses the colour passed in (the aura follows the colour)', () => {
    const { ctx, calls } = mockCtx();
    drawTwinBomb(ctx, {}, 512, 512, 'Green');
    expect(calls.gradients[0].g.stops[0][1]).toBe('#2FCC55ff');
  });
});
