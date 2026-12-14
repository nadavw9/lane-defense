// HOW TO PLAY with moving cards (2026-12-14): opens it in play on a save that has won up to level W,
// checks the page list and real taps (back, NEXT, close), and shoots each step. Real canvas taps
// via pixi-coords; the page index is read from the dev hook _nav.howTo() after each tap.
//   QA_URL=http://localhost:5174/ node scripts/_howto-shots.mjs <outDir>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tapStage } from './pixi-coords.mjs';
const out = process.argv[2] ?? 'qa-howto'; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
const WON = +(process.env.WON ?? 30);
await p.addInitScript((won) => {
  const k = ['tour', 'lane_2', 'lane_3', 'second_colour', 'combo', 'first_kill', 'first_miss', 'hp_miss', 'big_bomb', 'car_swap', 'freeze_booster', 'supercharge',
    'goal_colour', 'colour_change_booster', 'rainbow_bomb', 'gift_car', 'traffic_light', 'speeder', 'armor_break', 'streak_charged', 'freeze_earned', 'colour_change_earned'];
  for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(k));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: won + 1, introducedCarTypes: ['small', 'big', 'jeep'] }));
}, WON);
await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(1500);
await p.evaluate((lv) => window._nav.startLevel(lv), WON); await p.waitForTimeout(3500);
for (let i = 0; i < 8; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(150); }
const st = () => p.evaluate(() => ({ h: window._nav.howTo(), paused: window._nav.getGameLoop().paused, s: window._nav.getScreens().howToPlay }));
const log = (tag, v) => console.log(tag, JSON.stringify(v));

await p.evaluate(() => window._nav.showHowToPlay()); await p.waitForTimeout(1200);
let s = await st(); log('open', s);
await p.screenshot({ path: `${out}/01-open-newest.png` });
await tapStage(p, 71, 605); await p.waitForTimeout(900);          // back
let s2 = await st(); log('back', s2);
await p.screenshot({ path: `${out}/02-back.png` });
await tapStage(p, 195, 605); await p.waitForTimeout(900);         // NEXT
let s3 = await st(); log('next', s3);
for (let i = 0; i < s.h.index; i++) { await tapStage(p, 71, 605); await p.waitForTimeout(250); }   // back to the first page
let s4 = await st(); log('first', s4);
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/03-first.png` });
await tapStage(p, 351, 187); await p.waitForTimeout(900);         // close X
let s5 = await st(); log('closed', s5);
await p.screenshot({ path: `${out}/04-closed.png` });
const ok = s.h && s.h.index === s.h.count - 1 && s2.h.index === s.h.index - 1 && s3.h.index === s.h.index && s4.h.index === 0 && !s5.s && !s5.paused;
console.log('RESULT', ok ? 'PASS' : 'FAIL', 'errors', errors.length, errors.slice(0, 3));
if (process.env.ALL) {   // every page, 1.8 s into its loop
  await p.evaluate(() => window._nav.showHowToPlay()); await p.waitForTimeout(800);
  const n = (await st()).h.count;
  for (let i = 0; i < n; i++) await tapStage(p, 71, 605), await p.waitForTimeout(200);
  for (let i = 0; i < n; i++) {
    await p.waitForTimeout(1800);
    const k = (await st()).h.key;
    await p.screenshot({ path: `${out}/page-${String(i + 1).padStart(2, '0')}-${k}.png` });
    if (i < n - 1) await tapStage(p, 195, 605);
  }
  console.log('pages', n, 'errors', errors.length);
}
await b.close();
