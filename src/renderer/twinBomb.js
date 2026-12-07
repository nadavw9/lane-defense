// The BIG bomb's picture (2026-12-07, look C "big and glowing", owner's pick). A merged bomb (two
// plain bombs of one colour, mergeBomb.js) is drawn as ONE powerball, larger, on a radial aura of its
// colour, with three white four-point sparkles. No clamp, no rivets, no number. Drawn from the
// colour's existing powerball PNG onto a canvas, so the 3D queue (Shooter3D), the bench, the drag ghost
// and the demo cards all show the same thing. Reference: Downloads\Traffic-Bomb-Big-Bomb-Look (variant C).
//
// The function names (twinBombCanvas, pixiTwinTexture) are kept from the old two-ball picture; the
// colour is now a parameter because the aura is that colour.

// The car palette (CLAUDE.md section 10): the aura colour of each bomb.
const BIG_BOMB_HEX = { Red: '#FF3D3D', Blue: '#2F8CFF', Green: '#2FCC55', Yellow: '#FFD42A', Purple: '#A35CFF', Orange: '#FF8A1C' };
const SPARKLE = '#FFFFFF';
const BALL_SCALE = 1.18;          // the ball is drawn at 1.18 x the canvas: its radius R is ~0.295 W
const AURA_IN = 0.85, AURA_OUT = 1.65;   // aura radii as multiples of R
// Sparkles as [dx, dy, size] in units of R (centre offset, outer radius), per the reference.
const SPARKLES = [[1.05, -0.7, 0.32], [-1.1, 0.35, 0.24], [0.8, 0.95, 0.2]];

/** A four-point sparkle: an 8-vertex star, inner radius 0.3 x the outer. Clamped to stay on the canvas. */
function star(ctx, x, y, r, W) {
  const m = r;   // keep the whole star inside the canvas
  const sx = Math.min(W - m, Math.max(m, x)), sy = Math.min(W - m, Math.max(m, y));
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.3 : r;
    ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = SPARKLE;
  ctx.fill();
}

/**
 * Paints the big bomb of `colorName` into ctx (W x H, square), from a loaded powerball image.
 * Exactly one drawImage call: the ball, drawn once, centred.
 */
export function drawTwinBomb(ctx, img, W, H, colorName) {
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2;
  const s = W * BALL_SCALE;             // drawn size of the PNG
  const R = s * 0.5 * 0.5;               // the ball fills ~50% of the PNG width: its radius
  const hex = BIG_BOMB_HEX[colorName] ?? '#FFFFFF';

  // (1) the aura, first, behind the ball
  const g = ctx.createRadialGradient(cx, cy, R * AURA_IN, cx, cy, R * AURA_OUT);
  g.addColorStop(0, hex + 'ff');
  g.addColorStop(1, hex + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, R * AURA_OUT, 0, Math.PI * 2);
  ctx.fill();

  // (2) the powerball, once
  ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);

  // (3) the sparkles
  for (const [dx, dy, k] of SPARKLES) star(ctx, cx + dx * R, cy + dy * R, k * R, W);
}

/** A new canvas with the big bomb of `colorName`, or null when the image is not loaded yet. */
export function twinBombCanvas(img, size = 512, colorName = 'Red') {
  if (!img || !(img.naturalWidth || img.width) || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  drawTwinBomb(c.getContext('2d'), img, size, size, colorName);
  return c;
}

// Pixi side (bench, drag ghost): one texture per colour, made from the loaded powerball texture.
const _pixiTwins = new Map();
export function pixiTwinTexture(baseTex, colorName, TextureCtor, size = 512) {
  const k = `${colorName}|${size}`;
  if (_pixiTwins.has(k)) return _pixiTwins.get(k);
  const canvas = twinBombCanvas(baseTex?.source?.resource ?? null, size, colorName);
  if (!canvas) return null;
  const tex = TextureCtor.from(canvas);
  _pixiTwins.set(k, tex);
  return tex;
}
