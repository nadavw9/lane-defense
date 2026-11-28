// The colour world (owner, 2026-11-28): every map page starts in black and white, and each level
// won paints the map up to it. Pure geometry, shared by the level map, the win screen count and the
// world-complete ceremony.
//
// Coverage is a number p in [0, n] (n = the page's level count): the first p levels of the page are
// won. A fractional p is the paint mid-flow (the animation after a win). The coloured region is:
//   - every row of nodes whose levels are all won: its whole band, edge to edge (U-turns included),
//   - the row in progress: from the side the road enters to half-way past the last won node,
//   - paint-splash blobs along the edges, so the border reads as paint, not a ruler line.
// Rows are horizontal bands centred on their nodes, pitch apart; the bottom row runs to the bottom
// of the screen and a fully won page is the whole screen.

import { MAP_W, MAP_H, MAP_WORLDS, mapNodes } from './levelMapLayout.js';

/** How many levels of a page are won, counted in play order from its first level (levels open in order). */
export function colouredCount(page, isWon) {
  const w = MAP_WORLDS[page - 1];
  if (!w) return 0;
  let k = 0;
  for (let id = w.first; id <= w.last && isWon(id); id++) k++;
  return k;
}

function rowsOf(page) {
  const nodes = mapNodes(page);
  const rows = [];
  nodes.forEach((n, i) => { (rows[Math.floor(i / 4)] ??= []).push(n); });
  const pitch = rows.length > 1 ? rows[0][0].y - rows[1][0].y : MAP_H;
  return { nodes, rows, pitch };
}

/**
 * The coloured region of a page at coverage p: { rects: [{x,y,w,h}], blobs: [{x,y,r,seed}] }, in
 * map px. The union of every shape is the coloured area.
 */
export function colourRegion(page, p) {
  const { nodes, rows, pitch } = rowsOf(page);
  const n = nodes.length;
  const rects = [], blobs = [];
  if (!(p > 0)) return { rects, blobs };
  if (p >= n) { rects.push({ x: 0, y: 0, w: MAP_W, h: MAP_H }); return { rects, blobs }; }

  const half = pitch / 2;
  const bandTop = (r) => rows[r][0].y - half;
  const bandBottom = (r) => (r === 0 ? MAP_H : rows[r][0].y + half);

  let done = p, r = 0;
  for (; r < rows.length && done >= rows[r].length; r++) {
    done -= rows[r].length;
    rects.push({ x: 0, y: bandTop(r), w: MAP_W, h: bandBottom(r) - bandTop(r) });
  }
  // Splashes along the top edge of the finished rows (the part the row in progress does not cover).
  const topY = r > 0 ? bandTop(r - 1) : null;

  if (r < rows.length && done > 0) {
    const row = rows[r];
    const dir = r % 2 === 0 ? 1 : -1;               // even rows run left to right
    const start = dir > 0 ? 0 : MAP_W;
    const bound = (j) => (j <= 0 ? start
      : j >= row.length ? (dir > 0 ? MAP_W : 0)
      : (row[j - 1].x + row[j].x) / 2);
    const j0 = Math.floor(done), f = done - j0;
    const x = bound(j0) + (bound(j0 + 1) - bound(j0)) * f;
    const top = bandTop(r), bottom = bandBottom(r);
    rects.push({ x: Math.min(start, x), y: top, w: Math.abs(x - start), h: bottom - top });
    // Top edge of the partial run.
    // Same x lattice as the finished-row splashes, so finishing the row never moves a splash.
    const lo = Math.min(start, x) + 12, hi = Math.max(start, x) - 12;
    for (let bx = 24; bx < MAP_W; bx += 62) if (bx >= lo && bx <= hi) blobs.push({ x: bx, y: top + 4, r: 30, seed: bx * 0.11 + (r + 1) * 7 });
    // The leading edge, down the band.
    // (kept inside the band: a blob poking above it would vanish again as the edge moves on)
    for (let by = top + 36; by < bottom - 10; by += 58) blobs.push({ x: x - dir * 6, y: by, r: 30, seed: by * 0.05 + r * 3 });
  }
  if (topY != null) {
    // Splashes along the top of the finished rows (under the row in progress they are simply covered).
    for (let bx = 24; bx < MAP_W; bx += 62) blobs.push({ x: bx, y: topY + 4, r: 30, seed: bx * 0.11 + r * 7 });
  }
  return { rects, blobs };
}

/** A paint blob's outline as a flat [x0, y0, x1, y1, ...] polygon (deterministic wobble). */
export function blobPoints(b, steps = 28) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const j = 1 + 0.13 * Math.sin(a * 5 + b.seed) + 0.07 * Math.sin(a * 11 + b.seed * 2);
    pts.push(b.x + Math.cos(a) * b.r * j, b.y + Math.sin(a) * b.r * j);
  }
  return pts;
}

/** Is a map point coloured? (Tests and QA; blobs count as their circle.) */
export function isColoured(region, x, y) {
  for (const q of region.rects) if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) return true;
  for (const b of region.blobs) if ((x - b.x) ** 2 + (y - b.y) ** 2 <= b.r * b.r) return true;
  return false;
}
