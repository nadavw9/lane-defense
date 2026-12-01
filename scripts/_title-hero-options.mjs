// Opening-screen hero options "cars in lanes" (owner, 2026-12-01, after picking icon C): mock-ups
// over a capture of the real title screen with the hero hidden (<dir>/nohero.png, DPR 2).
//   node scripts/_title-hero-options.mjs <dir>   -> <dir>/opt-A.png ... and <dir>/hero-A.png ...
import sharp from 'sharp';
import { concepts } from './_icon-concepts.mjs';
import { pathToFileURL } from 'node:url';

const [dir] = process.argv.slice(2);
const SP = (f) => `public/sprites/designed/${f}.png`;
const art = await concepts.C();                 // the new icon picture, 1024 square

const rr = (w, h, r) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" fill="#fff"/></svg>`);
const shadow = async (buf, blur = 14, op = 0.45) => {
  const m = await sharp(buf).metadata(), pad = blur * 3;
  const sil = await sharp(buf).ensureAlpha().extractChannel('alpha').toColourspace('b-w').toBuffer();
  const dark = await sharp({ create: { width: m.width, height: m.height, channels: 4, background: { r: 20, g: 12, b: 40, alpha: op } } })
    .composite([{ input: await sharp(buf).ensureAlpha().png().toBuffer(), blend: 'dest-in' }]).png().toBuffer();
  return sharp({ create: { width: m.width + 2 * pad, height: m.height + 2 * pad, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(dark).blur(blur).toBuffer(), left: pad, top: pad + 10 }, { input: buf, left: pad, top: pad }]).png().toBuffer();
};

// A: the app icon itself as a tile, white rim: the store icon, the phone icon and the title match.
export async function heroA() {
  const s = 320, rim = 12;
  const pic = await sharp(art).resize(s - 2 * rim).composite([{ input: rr(s - 2 * rim, s - 2 * rim, 70), blend: 'dest-in' }]).png().toBuffer();
  const tile = await sharp({ create: { width: s, height: s, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(rr(s, s, 82)).png().toBuffer() }, { input: pic, left: rim, top: rim }]).png().toBuffer();
  return shadow(await sharp(tile).rotate(-6, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
}

// B: a slice of the road like a sticker: three lanes, cars of every colour, the blue bomb rising.
async function heroB() {
  const w = 600, h = 290;
  const slice = await sharp(art).extract({ left: 0, top: 500, width: 1024, height: 482 }).png().toBuffer();   // low enough to keep the bomb
  const sized = await sharp(slice).resize(w, h).png().toBuffer();
  const band = await sharp(sized).composite([{ input: rr(w, h, 60), blend: 'dest-in' }]).png().toBuffer();
  const rim = await sharp({ create: { width: w + 24, height: h + 24, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: rr(w + 24, h + 24, 72) }, { input: band, left: 12, top: 12 }]).png().toBuffer();
  return shadow(await sharp(rim).rotate(-5, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
}

// C: no frame at all: three cars driving down out of the logo toward PLAY, the bomb rising to meet
// them (the cars ARE the lanes; the town shows between them).
async function heroC() {
  const W = 720, H = 400;
  const car = async (n, w) => sharp(SP(n)).resize({ width: w }).png().toBuffer();
  const lane = (x, top, n, w) => car(n, w).then(async (b) => ({ input: await shadow(b, 8, 0.4), left: x, top }));
  const parts = await Promise.all([
    lane(40, 10, 'car-blue-processed', 150), lane(285, 120, 'car-red-processed', 150), lane(530, 30, 'car-green-processed', 150),
  ]);
  const bomb = await shadow(await sharp(SP('powerball-red')).resize(120).png().toBuffer(), 8, 0.4);
  const streak = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${[-26, 0, 26].map((d, i) => `<rect x="${360 + d - 8}" y="${330 + (i % 2) * 14}" width="16" height="${80 - (i % 2) * 24}" rx="8" fill="#fff" opacity="0.7"/>`).join('')}</svg>`);
  return sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([...parts, { input: streak }, { input: bomb, left: 360 - 84, top: 240 }]).png().toBuffer();
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isMain) {
const base = `${dir}/nohero.png`;
for (const [id, make, cy] of [['A', heroA, 625], ['B', heroB, 615], ['C', heroC, 600]]) {
  const hero = await make();
  await sharp(hero).toFile(`${dir}/hero-${id}.png`);
  const m = await sharp(hero).metadata();
  await sharp(base).composite([{ input: hero, left: Math.round(390 - m.width / 2), top: Math.round(cy - m.height / 2) }]).toFile(`${dir}/opt-${id}.png`);
  console.log('option', id, m.width, m.height);
}
}
