// SwapLayer — the 2D moments of the CAR SWAP (src/game/swap.js, 2026-11-29) over the road.
// Nothing marks a swappable car at rest (owner rule: nothing on the board needs reading). Only:
//   - the drag: a band from the touched car to the finger, green with a ring on a car it can trade with
//   - the swap: a gold ring on both cars as they cross (the crossing itself is Car3D.swapGlide)
//   - a refused touch (this turn's swap is spent): the swap arrows pop over the car, grey, and shake
import { Container, Graphics } from 'pixi.js';
import { getLaneScreenX } from './PositionRegistry.js';
import { posToScreenY } from './roadGeometry.js';

const GOLD = 0xFFC93C, INK = 0x1B1333, WHITE = 0xFFFFFF, GREEN = 0x2FCC55, GREY = 0x9A97A8;
const DROP_T = 0.4;
const REFUSE_T = 0.7;

/** Two arrows, one over the other, pointing opposite ways: the swap. Centred on (x, y), width ~2s. */
export function drawSwapArrows(g, x, y, s, color, alpha = 1) {
  // Big heads, short shafts, the two arrows a clear gap apart: reads as "switch" at 20 px.
  const w = s, h = s * 0.5, t = Math.max(2.5, s * 0.22), head = s * 0.7, o = 2.5;
  for (const [dy, dir] of [[-h, 1], [h, -1]]) {
    const y0 = y + dy, tip = x + dir * w, tail = x - dir * w, base = tip - dir * head;
    g.moveTo(tail, y0).lineTo(base, y0).stroke({ color: INK, width: t + 2 * o, alpha, cap: 'round' });
    g.poly([tip + dir * o, y0, base - dir * o * 0.5, y0 - head * 0.6 - o, base - dir * o * 0.5, y0 + head * 0.6 + o]).fill({ color: INK, alpha });
    g.moveTo(tail, y0).lineTo(base, y0).stroke({ color, width: t, alpha, cap: 'round' });
    g.poly([tip, y0, base, y0 - head * 0.6, base, y0 + head * 0.6]).fill({ color, alpha });
  }
}

export class SwapLayer {
  constructor(layer, { posOf = null } = {}) {
    this._root = new Container();
    layer.addChild(this._root);
    this._fx = new Graphics();
    this._band = new Graphics();
    this._root.addChild(this._fx, this._band);
    this._posOf = posOf;
    this._last = new Map();    // car -> last known {x, y}
    this._drag = null;
    this._drops = [];          // { a, b, t }
    this._refusals = [];       // { lane, car, t }
    this._t = 0;
  }

  setVisible(v) { this._root.visible = v; }
  reset() { this._last.clear(); this._drag = null; this._drops.length = 0; this._refusals.length = 0; }
  setDrag(info) { this._drag = info; }

  /** The swap happened (GameLoop.swapCars said yes). */
  onSwapped(laneA, carA, laneB, carB) { this._drops.push({ a: { lane: laneA, car: carA }, b: { lane: laneB, car: carB }, t: 0 }); }
  /** A car was touched with this turn's swap already spent. */
  onRefused(lane, car) { this._refusals.push({ lane, car, t: 0 }); }

  // Where the car is drawn now (3D glide included); falls back to its logical row, then to the
  // last place it was seen.
  _pos(lane, car) {
    let p = this._posOf?.(lane, car) ?? null;
    if (!p && car && Number.isFinite(car.position)) p = { x: getLaneScreenX(lane), y: posToScreenY(car.position) };
    if (p) { this._last.set(car, p); return p; }
    return this._last.get(car) ?? { x: getLaneScreenX(lane), y: posToScreenY(50) };
  }

  update(dt, gs) {
    this._t += dt;
    const fx = this._fx, band = this._band;
    fx.clear(); band.clear();
    if (!gs || !gs.swapEnabled || gs.isOver) return;

    // Drag: the band, green over a car it can trade with.
    if (this._drag) {
      const { from, to, pointer } = this._drag;
      const a = this._pos(from.lane, from.car);
      const end = to ? this._pos(to.lane, to.car) : pointer;
      band.moveTo(a.x, a.y).lineTo(end.x, end.y).stroke({ color: INK, width: 10, alpha: 0.5 });
      band.moveTo(a.x, a.y).lineTo(end.x, end.y).stroke({ color: to ? GREEN : WHITE, width: 5, alpha: to ? 1 : 0.85 });
      band.circle(a.x, a.y, 16).stroke({ color: GOLD, width: 3 });
      if (to) {
        band.circle(end.x, end.y, 18 + 2 * Math.sin(this._t * 10)).stroke({ color: GREEN, width: 4 });
        drawSwapArrows(band, (a.x + end.x) / 2, (a.y + end.y) / 2 - 22, 13, GREEN);
      }
    }

    // Swapped: a gold ring on each car as they cross.
    for (let i = this._drops.length - 1; i >= 0; i--) {
      const d = this._drops[i]; d.t += dt;
      const k = d.t / DROP_T;
      if (k >= 1) { this._drops.splice(i, 1); continue; }
      for (const q of [d.a, d.b]) { const p = this._pos(q.lane, q.car); fx.circle(p.x, p.y, 16 + 12 * k).stroke({ color: GOLD, width: 4 * (1 - k), alpha: 1 - k }); }
    }

    // Refused: grey arrows pop over the car and shake (the swap is back next turn).
    for (let i = this._refusals.length - 1; i >= 0; i--) {
      const r = this._refusals[i]; r.t += dt;
      const k = r.t / REFUSE_T;
      if (k >= 1) { this._refusals.splice(i, 1); continue; }
      const p = this._pos(r.lane, r.car);
      const pop = Math.min(1, k * 5), fade = k > 0.7 ? (1 - k) / 0.3 : 1;
      const shake = Math.sin(r.t * 50) * 4 * (1 - k);
      fx.circle(p.x + shake, p.y - 36, 22 * pop).fill({ color: WHITE, alpha: 0.92 * fade }).stroke({ color: INK, width: 2, alpha: fade });
      drawSwapArrows(fx, p.x + shake, p.y - 36, 13 * pop, GREY, fade);
    }
  }
}
