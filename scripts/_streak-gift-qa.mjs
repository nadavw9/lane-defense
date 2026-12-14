// Win-streak gift QA (2026-12-14), real taps on the dev server:
//  1. the pre-level card at streak 0..3   2. the gift in the tray at level start (+ the tag)
//  3. the win screen filling the bar      4. RETRY on the continue panel: the bar breaks, streak = 0
//   QA_URL=http://localhost:5174/ node scripts/_streak-gift-qa.mjs <outDir>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tapStage } from './pixi-coords.mjs';
const out = process.argv[2] ?? 'qa-streak-gift'; mkdirSync(out, { recursive: true });
const URL = process.env.QA_URL ?? 'http://localhost:5174/';
const WON = 11;   // the card opens for L12
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const errors = []; const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log(ok ? 'ok  ' : 'FAIL', msg); };
async function open(streak) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(([w, s]) => {
    const k = ['tour', 'lane_2', 'lane_3', 'second_colour', 'combo', 'first_kill', 'first_miss', 'hp_miss', 'big_bomb', 'big_bomb_guide', 'car_swap', 'freeze_booster', 'supercharge',
      'colour_change_booster', 'rainbow_bomb', 'gift_car', 'traffic_light', 'speeder', 'armor_break', 'streak_charged', 'freeze_earned', 'colour_change_earned', 'bomb_earned'];
    for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
    localStorage.setItem('ftue_banners', JSON.stringify(k));
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: w + 1, winStreak: s, introducedCarTypes: ['small', 'big', 'jeep'] }));
  }, [WON, streak]);
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
  await tapStage(p, 195, 470); await p.waitForTimeout(2200);   // title PLAY -> the next level's card
  return p;
}
// Stage-coords centre of the first display object whose text is `label` (null if none).
const textAt = (p, label) => p.evaluate((label) => {
  const walk = (o) => { if (o.text === label && o.visible !== false) return o; for (const c of o.children ?? []) { const r = walk(c); if (r) return r; } return null; };
  const t = walk(window._nav.getStage()); if (!t) return null; const bb = t.getBounds(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
}, label);
const tops = (p) => p.evaluate(() => { const gs = window._nav.getGameLoop()._gs; return gs.columns.slice(0, gs.activeColCount).map(c => c.top() ? (c.top().isDouble ? 'BIG' : c.top().color) : null); });

// 1. The card at every step.
for (const s of [0, 1, 2, 3]) {
  const p = await open(s);
  await p.screenshot({ path: `${out}/01-card-streak-${s}.png` });
  if (s === 2) {
    // 2. PLAY from the card: two big bombs in the tray, the tag after the splash.
    await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
    await p.waitForTimeout(900);
    const t = await tops(p);
    check(t.filter(x => x === 'BIG').length === 2, `streak 2: two big bombs in the tray at the start (${t.join(',')})`);
    // A level-start card (L12: the colour goal) holds the tag back; it comes once the card is closed.
    await p.waitForTimeout(2600);
    await p.screenshot({ path: `${out}/02-level-start-gift.png` });
    check(!(await textAt(p, 'WIN STREAK GIFT!')), 'no gift tag hidden under the level-start card');
    const got = await textAt(p, 'GOT IT');
    if (got) await tapStage(p, got.x, got.y);
    let tagSeen = false;
    for (let i = 0; i < 12 && !tagSeen; i++) { await p.waitForTimeout(200); tagSeen = !!(await textAt(p, 'WIN STREAK GIFT!')); }
    check(tagSeen, 'the WIN STREAK GIFT! tag shows once the card is closed');
    await p.screenshot({ path: `${out}/02b-gift-tag.png` });
    for (let i = 0; i < 8; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(120); }
    // 3. Win: the bar fills to 3.
    await p.evaluate(() => window._nav.winLevel());
    await p.waitForFunction(() => window._nav.getScreens().win, null, { timeout: 30000 });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/03-win-before-fill.png` });
    await p.waitForTimeout(1100);   // the fill pops at 1.1 s and lasts 0.35 s; the achievements card waits until 2.2 s
    check(!(await textAt(p, "NICE!")), "the achievements card waits for the streak fill");
    await p.screenshot({ path: `${out}/04-win-filled.png` });
    const ws = await p.evaluate(() => JSON.parse(localStorage.getItem('lane-defense-v1')).winStreak);
    check(ws === 3, `win adds one: streak ${ws}`);
  }
  if (s === 0) {
    await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
    await p.waitForTimeout(900);
    const t = await tops(p);
    check(!t.includes('BIG'), `streak 0: no big bomb at the start (${t.join(',')})`);
  }
  await p.close();
}

// 4. Continue panel with a 1-win streak: RETRY breaks the bar, then the level restarts and the streak is 0.
{
  const p = await open(1);
  await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
  await p.waitForTimeout(2500);
  for (let i = 0; i < 8; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(120); }
  await p.evaluate(() => window._nav.showRescue());
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/05-continue-panel.png` });
  const retry = await textAt(p, 'RETRY');
  check(!!retry, 'RETRY button found');
  if (retry) {
    await tapStage(p, retry.x, retry.y);
    await p.waitForTimeout(550);
    await p.screenshot({ path: `${out}/06-streak-breaking.png` });
    await p.waitForTimeout(2500);
    const ws = await p.evaluate(() => JSON.parse(localStorage.getItem('lane-defense-v1')).winStreak);
    check(ws === 0, `RETRY resets the streak: ${ws}`);
    await p.screenshot({ path: `${out}/07-after-retry.png` });
  }
  await p.close();
}
console.log('RESULT', fails.length ? 'FAIL' : 'PASS', 'errors', errors.length, errors.slice(0, 3));
await b.close();
