// Opening screen "icon tile" (owner, 2026-12-01: picked option A of _title-hero-options.mjs): the
// new app icon (cars in lanes) as a tilted tile with a white rim and a soft shadow. Replaces the
// R1 subject (a car flung out of a blast) in:
//   - the title screen hero: public/sprites/designed/app-hero.png (TitleScreen places it)
//   - the Android launch screens: res/drawable*/splash.png (the game's road, the tile in the middle)
//   - the iOS launch images: Splash.imageset (same, 2732 square)
//   node scripts/render-title-tile.mjs
import sharp from 'sharp';
import { execSync } from 'node:child_process';
import { roadSVG, GRASS } from './lib/road-svg.mjs';
import { heroA } from './_title-hero-options.mjs';

const tile = await heroA();   // transparent square: the rimmed, tilted tile and its shadow
await sharp(tile).png().toFile('public/sprites/designed/app-hero.png');

// Launch screens: the road, the tile at 46% of the short side (the strip a portrait phone shows).
async function splash(w, h) {
  const side = Math.round(Math.min(w, h) * 0.46);
  return sharp(roadSVG(w, h, { vignette: false }))
    .composite([{ input: await sharp(tile).resize(side, side).toBuffer(), left: Math.round((w - side) / 2), top: Math.round((h - side) / 2) }])
    .flatten({ background: GRASS }).removeAlpha().png().toBuffer();
}
const RES = 'android/app/src/main/res';
for (const f of execSync(`ls ${RES}/drawable*/splash.png`).toString().trim().split('\n')) {
  const { width, height } = await sharp(f).metadata();
  await sharp(await splash(width, height)).toFile(f);
}
const IOS = 'ios/App/App/Assets.xcassets/Splash.imageset';
const big = await splash(2732, 2732);
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await sharp(big).toFile(`${IOS}/${f}`);
console.log('title hero, Android launch screens and iOS launch images written');
