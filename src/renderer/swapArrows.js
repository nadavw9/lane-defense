// The switch arrows glyph (two arrows, one over the other, pointing opposite ways). Used only by the
// static How to Play picture: a still image needs arrows to say "these two trade places". In the game
// and the demo card the cars themselves move, so no arrows are drawn there (owner, 29 Nov: "why do
// we even need those arrows?"; research: drag-to-swap games show the movement, not an icon).
const INK = 0x1B1333;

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
