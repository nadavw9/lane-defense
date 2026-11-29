// SwapLayer — the 2D moments of the CAR SWAP (src/game/swap.js, 2026-11-29) over the road.
// Nothing marks a swappable car at rest (owner rule: nothing on the board needs reading). Only:
//   - the drag: the held car itself follows the finger (Car3D.setSwapHold); over a car it can switch
//     with, the switch arrows pop above the two cars (owner, 29 Nov: no line between the cars, the
//     arrows are enough; research: no game draws a line for a swap, the picked object moves)
//   - the swap: the cars cross (Car3D.swapGlide) with a puff where each lands (GameRenderer3D.onSwap)
//   - a refused touch (this turn's swap is spent): the switch arrows pop over the car, grey, and shake
import { Container, Graphics } from 'pixi.js';
import { getLaneScreenX } from './PositionRegistry.js';
import { posToScreenY } from './roadGeometry.js';

const INK = 0x1B1333, WHITE = 0xFFFFFF, GREEN = 0x2FCC55, GREY = 0x9A97A8;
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
    this._root.addChild(this._fx);
    this._posOf = posOf;
    this._last = new Map();    // car -> last known {x, y}
    this._drag = null;
    this._refusals = [];       // { lane, car, t }
    this._t = 0;
  }

  setVisible(v) { this._root.visible = v; }
  reset() { this._last.clear(); this._drag = null; this._dragTo = null; this._refusals.length = 0; }
  setDrag(info) { this._drag = info; }

  /** The swap happened (GameLoop.swapCars said yes): the 3D crossing and puffs carry it. */
  onSwapped() {}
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
    const fx = this._fx;
    fx.clear();
    if (!gs || !gs.swapEnabled || gs.isOver) return;

    // Drag: the held car itself follows the finger (Car3D.setSwapHold). Over a car it can switch
    // with, the switch arrows pop above the two cars, between their lanes. No line, no rings.
    if (this._drag?.to) {
      const { from, to } = this._drag;
      const a = { x: getLaneScreenX(from.lane), y: this._pos(to.lane, to.car).y };
      const b = this._pos(to.lane, to.car);
      if (this._dragTo !== to.car) { this._dragTo = to.car; this._popT = 0; }
      this._popT = Math.min(1, (this._popT ?? 1) + dt / 0.16);
      const pop = 1 + 0.25 * Math.sin(Math.PI * this._popT);
      const cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - 50;
      fx.roundRect(cx - 27 * pop, cy - 19 * pop, 54 * pop, 38 * pop, 12 * pop).fill({ color: WHITE, alpha: 0.95 }).stroke({ color: INK, width: 3 });
      drawSwapArrows(fx, cx, cy, 15 * pop, GREEN);
    } else this._dragTo = null;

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
