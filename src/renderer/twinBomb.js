// The DOUBLE bomb's picture (2026-11-29, with the car swap): two of the colour's powerballs side by
// side, taped together by a yellow clamp across the join. No number (owner: "the number at the side
// is not understood"). Drawn from the existing powerball art onto a canvas, so the 3D queue
// (Shooter3D), the bench, the drag ghost and the demo cards all show the same thing.
//
// The powerball PNG is a square with the ball filling ~50% of its width in the middle, so two
// copies at 0.8 scale, 0.17 W either side of the centre, overlap a little under the clamp.
const INK = '#1B1333', CLAMP = '#FFC93C', CLAMP_LIT = '#FFE58A';
const SCALE = 0.8, OFFSET = 0.17;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Paints the double bomb into ctx (W x H), from a loaded powerball image. */
export function drawTwinBomb(ctx, img, W, H) {
  ctx.clearRect(0, 0, W, H);
  const w = W * SCALE, h = H * SCALE, y = (H - h) / 2;
  ctx.drawImage(img, W / 2 - W * OFFSET - w / 2, y, w, h);
  ctx.drawImage(img, W / 2 + W * OFFSET - w / 2, y, w, h);
  // The clamp: a short yellow band across the join, ink outline, a lit top edge.
  const cw = W * 0.12, ch = H * 0.30, cx = (W - cw) / 2, cy = (H - ch) / 2, r = cw * 0.35;
  ctx.lineWidth = Math.max(2, W * 0.014);
  roundRect(ctx, cx, cy, cw, ch, r);
  ctx.fillStyle = CLAMP; ctx.fill();
  ctx.strokeStyle = INK; ctx.stroke();
  roundRect(ctx, cx + cw * 0.22, cy + ch * 0.10, cw * 0.56, ch * 0.22, r * 0.5);
  ctx.fillStyle = CLAMP_LIT; ctx.fill();
  for (const fy of [0.42, 0.62]) {   // two rivets
    ctx.beginPath(); ctx.arc(W / 2, cy + ch * fy + ch * 0.08, cw * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = INK; ctx.fill();
  }
}

/** A new canvas with the double bomb, or null when the image is not loaded yet. */
export function twinBombCanvas(img, size = 512) {
  if (!img || !(img.naturalWidth || img.width) || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  drawTwinBomb(c.getContext('2d'), img, size, size);
  return c;
}

// Pixi side (bench, drag ghost): one texture per colour, made from the loaded powerball texture.
const _pixiTwins = new Map();
export function pixiTwinTexture(baseTex, key, TextureCtor, size = 512) {
  const k = `${key}|${size}`;
  if (_pixiTwins.has(k)) return _pixiTwins.get(k);
  const canvas = twinBombCanvas(baseTex?.source?.resource ?? null, size);
  if (!canvas) return null;
  const tex = TextureCtor.from(canvas);
  _pixiTwins.set(k, tex);
  return tex;
}
