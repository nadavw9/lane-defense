// App icon "cars in lanes" (owner, 2026-12-01: "change the game's logo to be cars in lanes"; picked
// option C of scripts/_icon-concepts.mjs: a busy tilted three-lane road, cars of every colour, a
// blue bomb on its way). Replaces design R1 (render-app-icons.mjs) for the ICON only: the splash
// screens and the title hero (app-hero.png) stay as they are.
//
// Writes: Android launcher icons per density (square, round, adaptive background; the adaptive
// foreground is transparent because the picture is full-bleed), the iOS 1024 icon (opaque), and
// the 512 px store icon (store/ and docs/store/art/).
//   node scripts/render-lane-icons.mjs
import sharp from 'sharp';
import { concepts } from './_icon-concepts.mjs';

const RES = 'android/app/src/main/res';
const IOS = 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
const BG = '#6CC94B';
const art = await concepts.C();   // 1024 x 1024, full bleed

const rounded = (px, r) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${r}" fill="#fff"/></svg>`);
const circle = (px) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}" fill="#fff"/></svg>`);
const masked = async (px, mask) => sharp(art).resize(px).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();

for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const legacy = Math.round(48 * k), fg = Math.round(108 * k);
  await sharp(await masked(legacy, rounded(legacy, legacy * 0.22))).toFile(`${RES}/mipmap-${d}/ic_launcher.png`);
  await sharp(await masked(legacy, circle(legacy))).toFile(`${RES}/mipmap-${d}/ic_launcher_round.png`);
  // Adaptive: the launcher masks the 108 dp layer to its own shape and shows only the middle ~72 dp
  // (a full-size picture lost the bomb and the road line, 2026-12-01). The whole picture goes into
  // that middle 72 dp; the 18 dp around it (seen only when the launcher animates the icon) is the
  // picture's edge stretched outward (a mirror doubled the cars), so it never shows a blank edge.
  // The foreground stays empty.
  const inner = Math.round(fg * 72 / 108), pad = Math.round((fg - inner) / 2);
  await sharp(await sharp(art).resize(inner).png().toBuffer())
    .extend({ top: pad, bottom: fg - inner - pad, left: pad, right: fg - inner - pad, extendWith: 'copy' })
    .png().toFile(`${RES}/mipmap-${d}/ic_launcher_background.png`);
  await sharp({ create: { width: fg, height: fg, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(`${RES}/mipmap-${d}/ic_launcher_foreground.png`);
}
// iOS: opaque 1024 (Apple rejects an icon with an alpha channel; iOS rounds the corners itself).
await sharp(art).flatten({ background: BG }).removeAlpha().png().toFile(IOS);
// Play listing icon: 512, full bleed (the store applies its own mask).
const store = await sharp(art).resize(512).flatten({ background: BG }).removeAlpha().png().toBuffer();
await sharp(store).toFile('store/icon-512.png');
await sharp(store).toFile('docs/store/art/icon-512.png');
console.log('lane icons written: Android (5 densities, round, adaptive), iOS 1024, store 512');
