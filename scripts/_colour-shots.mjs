// Review captures for the colour world (2026-11-28): map pages, the paint bomb after a first win,
// the win-screen row and the COLOR RESTORED world finale.
//   QA_URL=http://localhost:5182/ node scripts/_colour-shots.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const URL = process.env.QA_URL ?? 'http://localhost:5182/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
async function session(won, fn) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.addInitScript((k) => {
    localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench', 'merge', 'first_car', 'supercharge', 'streak_charged']));
    const stars = {}; for (let i = 1; i <= k; i++) stars[i] = i % 3 === 0 ? 2 : 3;
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: k + 1, stars, coins: 120, seenUnlocks: { 13: true } }));
  }, won);
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
  await p.waitForTimeout(3000);
  const shot = async (name, wait) => { await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name); };
  await fn(p, shot);
  await p.close();
}
const winLevel = async (p, lv) => {
  await p.evaluate((n) => { window._nav.cleanAll?.(); window._nav.startLevel(n); }, lv);
  await p.waitForTimeout(6000);
  await p.evaluate(() => { window._nav.dismissGuides?.(); window._nav.showWin(); });
  await p.waitForTimeout(3500);
  for (let i = 0; i < 10 && (await p.evaluate(() => window._nav.getScreens().modal)); i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(400); }
};

// 1. The map after level 7, and a page not reached yet.
await session(7, async (p, shot) => {
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showLevelSelect(); });
  await shot('1-map-after-L7', 2500);
});
// 2. Win level 7 for the first time: the win row, then the paint bomb on the map.
await session(6, async (p, shot) => {
  await winLevel(p, 7);
  await shot('2-win-screen', 1500);
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showLevelSelect({ drive: { from: 7, to: 8 } }); });
  await shot('3-paint-bomb-falling', 150);
  await shot('4-paint-splash', 380);
  await shot('5-paint-flowing', 350);
  await shot('6-paint-done', 700);
  await shot('6b-car-driving', 900);
  await shot('6c-car-arrived', 4000);
});
// 3. Win level 15: the world finale.
await session(14, async (p, shot) => {
  await winLevel(p, 15);
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showWorldComplete(15); });
  await shot('7-world-last-paint', 450);
  await shot('8-world-flood', 650);
  await shot('9-color-restored', 1100);
  // The colour moment moves on by itself (slow under SwiftShader: frame time is capped).
  await p.waitForFunction(() => window._nav.getScreens().world === 'complete', null, { timeout: 30000 });
  await shot('10-world-complete', 1500);
  await p.evaluate(() => window._nav.worldSkip());
  await p.evaluate(() => window._nav.worldSkip());
  await p.evaluate(() => window._nav.worldSkip());
  await shot('11-next-world-map', 3000);
});
console.log(errs.join('\n') || 'no page errors');
await b.close();
