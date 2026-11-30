// App icon concepts "cars in lanes" (owner, 2026-12-01: "change the game's logo to be cars in lanes,
// I don't like the logo"). Built from the game's own top-down sprites and road look, so the icon
// matches what the player sees. Writes <out>/<id>-1024.png and a preview sheet at phone sizes.
//   node scripts/_icon-concepts.mjs <outDir>
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [out = 'icon-concepts'] = process.argv.slice(2);
const S = 1024;
const SP = (f) => `public/sprites/designed/${f}.png`;

// The road: n lanes filling the square between two grass verges, yellow edge lines, dashed lane
// lines, the red-white breach line near the bottom (as in the game). `tilt` rotates the whole road.
function road(n, { verge = 0.1, breachY = 0.86, dashes = true } = {}) {
  const g = Math.round(S * verge), rw = S - 2 * g, lw = rw / n;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
  <defs>
    <linearGradient id="asph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A5E6B"/><stop offset="1" stop-color="#3E414C"/></linearGradient>
    <radialGradient id="vig" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>
  </defs>
  <rect width="${S}" height="${S}" fill="#6CC94B"/>
  <rect x="0" width="${g * 0.55}" height="${S}" fill="#58B33C"/>
  <rect x="${S - g * 0.55}" width="${g * 0.55}" height="${S}" fill="#58B33C"/>
  <rect x="${g}" width="${rw}" height="${S}" fill="url(#asph)"/>
  <rect x="${g - 10}" width="12" height="${S}" fill="#FFD42A"/><rect x="${S - g - 2}" width="12" height="${S}" fill="#FFD42A"/>`;
  if (dashes) for (let i = 1; i < n; i++) {
    const x = g + lw * i - 7;
    for (let y = -40; y < S; y += 150) svg += `<rect x="${x}" y="${y}" width="14" height="80" rx="6" fill="#F4F1FF" opacity="0.85"/>`;
  }
  const by = S * breachY;
  for (let x = g, k = 0; x < S - g; x += 46, k++) svg += `<rect x="${x}" y="${by}" width="46" height="34" fill="${k % 2 ? '#FFFFFF' : '#FF3D3D'}"/>`;
  svg += `<rect width="${S}" height="${S}" fill="url(#vig)"/></svg>`;
  return { svg: Buffer.from(svg), laneX: (i) => g + lw * (i + 0.5), lw };
}

async function sprite(name, w, rotate = 0) {
  let img = sharp(SP(name)).resize({ width: w });
  if (rotate) img = img.rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const buf = await img.png().toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width, h: m.height };
}
// Place a sprite centred at (cx, cy).
const at = (s, cx, cy) => ({ input: s.buf, left: Math.round(cx - s.w / 2), top: Math.round(cy - s.h / 2) });

// Soft motion streaks behind the bomb (it flies up toward the car).
const streaks = (cx, cy, color) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
  ${[-34, 0, 34].map((dx, i) => `<rect x="${cx + dx - 9}" y="${cy + 40 + i % 2 * 20}" width="18" height="${150 - i % 2 * 40}" rx="9" fill="${color}" opacity="0.55"/>`).join('')}
</svg>`);

export const concepts = {
  // A: three lanes, three colours, the red bomb rising at the red car in the middle lane.
  async A() {
    const r = road(3);
    const red = await sprite('car-red-processed', 250), blue = await sprite('car-blue-processed', 250), green = await sprite('car-green-processed', 250);
    const bomb = await sprite('powerball-red', 210);
    return sharp(r.svg).composite([
      at(blue, r.laneX(0), 230), at(green, r.laneX(2), 300), at(red, r.laneX(1), 470),
      { input: streaks(r.laneX(1), 700, '#FFFFFF'), left: 0, top: 0 },
      at(bomb, r.laneX(1), 730),   // clear of the red-white line below
    ]).png().toBuffer();
  },
  // B: two lanes up close: a big red car blowing up as the bomb hits, a blue car waiting beside it.
  async B() {
    const r = road(2, { verge: 0.08, breachY: 0.9 });
    const red = await sprite('car-red-processed', 330), blue = await sprite('car-blue-processed', 330);
    const boom = await sprite('explosion', 560), bomb = await sprite('powerball-red', 230);
    return sharp(r.svg).composite([
      at(blue, r.laneX(1), 300),
      at(boom, r.laneX(0), 560), at(red, r.laneX(0), 540),
      at(bomb, r.laneX(0), 800),
    ]).png().toBuffer();
  },
  // C: a busy three-lane road, tilted for movement: cars of every colour, one bomb on its way.
  async C() {
    const big = 1500, r = road(3, { breachY: 0.8 });
    const cars = await Promise.all(['car-yellow-processed', 'car-blue-processed', 'car-green-processed', 'car-red-processed', 'car-purple-processed', 'car-orange-processed'].map(n => sprite(n, 190)));
    const bomb = await sprite('powerball-blue', 170);
    const flat = await sharp(r.svg).composite([
      at(cars[0], r.laneX(0), 120), at(cars[1], r.laneX(0), 470),
      at(cars[2], r.laneX(1), 260), at(cars[3], r.laneX(1), 560),
      at(cars[4], r.laneX(2), 150), at(cars[5], r.laneX(2), 420),
      { input: streaks(r.laneX(0), 650, '#FFFFFF'), left: 0, top: 0 },
      at(bomb, r.laneX(0), 690),
    ]).png().toBuffer();
    // Tilt: rotate a larger copy and crop the centre so no corner shows empty.
    const up = await sharp(flat).resize(big).rotate(-14, { background: '#6CC94B' }).png().toBuffer();
    const m = await sharp(up).metadata();
    return sharp(up).extract({ left: Math.round((m.width - big * 0.78) / 2), top: Math.round((m.height - big * 0.78) / 2), width: Math.round(big * 0.78), height: Math.round(big * 0.78) }).resize(S).png().toBuffer();
  },
};

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) await preview();

async function preview() {
mkdirSync(out, { recursive: true });
// Phone-size previews: rounded like an iPhone/Android icon, at 180 px (home screen) and 60 px.
const mask = (px) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${px * 0.225}" fill="#fff"/></svg>`);
const rounded = async (buf, px) => sharp(buf).resize(px).composite([{ input: mask(px), blend: 'dest-in' }]).png().toBuffer();

const rows = [];
for (const [id, make] of Object.entries(concepts)) {
  const buf = await make();
  await sharp(buf).toFile(`${out}/${id}-1024.png`);
  rows.push({ id, big: await rounded(buf, 420), mid: await rounded(buf, 180), small: await rounded(buf, 60) });
  console.log('concept', id);
}
// The current icon for comparison.
const cur = await sharp('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png').toBuffer().catch(() => null);
const W = 760, H = rows.length * 460 + 20;
const comp = [];
rows.forEach((r, i) => {
  const y = 20 + i * 460;
  comp.push({ input: r.big, left: 20, top: y }, { input: r.mid, left: 470, top: y + 40 }, { input: r.small, left: 680, top: y + 100 });
});
await sharp({ create: { width: W, height: H, channels: 4, background: '#1B1333' } }).composite(comp).png().toFile(`${out}/sheet.png`);
if (cur) await sharp(cur).resize(180).toFile(`${out}/current-180.png`);
console.log('done');
}
