// The colour world (owner, 2026-11-28): the map starts black and white and each won level paints
// it up to that level. src/screens/mapColour.js.
import { describe, it, expect } from 'vitest';
import { colourRegion, colouredCount, isColoured } from '../src/screens/mapColour.js';
import { MAP_WORLDS, MAP_W, MAP_H, mapNodes } from '../src/screens/levelMapLayout.js';

const pages = MAP_WORLDS.map(w => w.page);
const sizes = [...new Set(MAP_WORLDS.map(w => w.last - w.first + 1))];
const pageOfSize = (n) => MAP_WORLDS.find(w => w.last - w.first + 1 === n).page;
const grid = () => { const pts = []; for (let x = 5; x < MAP_W; x += 23) for (let y = 5; y < MAP_H; y += 23) pts.push([x, y]); return pts; };

describe('colour coverage', () => {
  it('counts won levels from the page start, stopping at the first unwon one', () => {
    const w = MAP_WORLDS[1];
    const won = new Set([w.first, w.first + 1, w.first + 2, w.first + 4]);
    expect(colouredCount(2, id => won.has(id))).toBe(3);
    expect(colouredCount(2, () => false)).toBe(0);
    expect(colouredCount(2, () => true)).toBe(w.last - w.first + 1);
  });
});

describe('coloured region', () => {
  it('nothing is coloured before the first win; everything once the page is won', () => {
    for (const n of sizes) {
      const page = pageOfSize(n);
      const none = colourRegion(page, 0), all = colourRegion(page, n);
      for (const [x, y] of grid()) {
        expect(isColoured(none, x, y)).toBe(false);
        expect(isColoured(all, x, y)).toBe(true);
      }
    }
  });

  it('every won level is coloured and the next level is still grey', () => {
    for (const page of pages) {
      const nodes = mapNodes(page);
      for (let k = 1; k < nodes.length; k++) {
        const reg = colourRegion(page, k);
        for (let i = 0; i < k; i++) expect(isColoured(reg, nodes[i].x, nodes[i].y), `page ${page} p=${k} node ${i}`).toBe(true);
        expect(isColoured(reg, nodes[k].x, nodes[k].y), `page ${page} p=${k} next node`).toBe(false);
      }
    }
  });

  it('a won level colours its own house plot too', () => {
    for (const page of pages) {
      const nodes = mapNodes(page);
      for (let k = 1; k < nodes.length; k++) {
        const n = nodes[k - 1];
        expect(isColoured(colourRegion(page, k), n.plotX, n.plotY), `page ${page} p=${k}`).toBe(true);
      }
    }
  });

  it('paint only ever spreads: more coverage never greys a point (the animation runs p up smoothly)', () => {
    for (const n of sizes) {
      const page = pageOfSize(n);
      let prev = colourRegion(page, 0);
      for (let p = 0.25; p <= n; p += 0.25) {
        const reg = colourRegion(page, p);
        for (const [x, y] of grid()) if (isColoured(prev, x, y)) expect(isColoured(reg, x, y), `p=${p} at ${x},${y}`).toBe(true);
        prev = reg;
      }
    }
  });
});
