// End-to-end QA for the colour world (2026-11-28). Real win screen buttons, real map, real
// ceremony; prints PASS/FAIL lines and writes screenshots for a human look.
//   QA_URL=http://localhost:5182/ node scripts/_colour-qa.mjs <outDir>
import { chromium } from 'playwright';
import sharp from 'sharp';
const [out] = process.argv.slice(2);
const URL = process.env.QA_URL ?? 'http://localhost:5182/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };

async function session(won, fn, { extraSave = {} } = {}) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // 403s are this Windows box's font files behind a node_modules junction (CLAUDE.md, KNOWN LOCAL ISSUE).
  p.on('console', m => { if (m.type() === 'error' && !/status of 403/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.addInitScript(([k, extra]) => {
    if (localStorage.getItem('__qa_seeded')) return;
    localStorage.setItem('__qa_seeded', '1');
    const keys = ['tour', 'lane_2', 'lane_3', 'second_colour', 'bridge', 'bridge_guide', 'speeder', 'combo', 'supercharge', 'goal_colour', 'freeze_booster', 'colour_change_booster', 'freeze_earned', 'colour_change_earned', 'rainbow_bomb', 'first_kill', 'first_miss', 'wave_incoming', 'hp_miss', 'streak_charged', 'plate_break', 'armor_break', 'volatile_surge', 'mender_heal', 'gift_car', 'traffic_light', 'convoy'];
    for (let i = 1; i <= 200; i++) keys.push(`hint_L${i}`);
    localStorage.setItem('ftue_banners', JSON.stringify(keys));
    const stars = {}; for (let i = 1; i <= k; i++) stars[i] = 1 + (i % 3);
    const seen = { 13: true }; for (let w = 1; w <= 14; w++) if (extra.worldsSeen) seen[`world_${w}`] = true;
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: k + 1, stars, coins: 500, seenUnlocks: seen, ...extra.save }));
  }, [won, extraSave]);
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  const ctx = {
    p, errs,
    shot: async (name) => { await p.screenshot({ path: `${out}/${name}.png` }); },
    screens: () => p.evaluate(() => window._nav.getScreens()),
    // Mean saturation of a 14px box (0 grey .. 1 vivid), from a screenshot.
    sat: async (x, y) => {
      const buf = await p.screenshot({ clip: { x: x - 7, y: y - 7, width: 14, height: 14 } });
      const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
      let s = 0; const n = info.width * info.height;
      for (let i = 0; i < n; i++) { const r = data[i * info.channels], g = data[i * info.channels + 1], bb = data[i * info.channels + 2]; const mx = Math.max(r, g, bb), mn = Math.min(r, g, bb); s += mx ? (mx - mn) / mx : 0; }
      return s / n;
    },
    winViaButton: async (lv, button = 'next') => {
      await p.evaluate((n) => { window._nav.cleanAll?.(); window._nav.startLevel(n); }, lv);
      await p.waitForTimeout(5000);
      await p.evaluate(() => { window._nav.dismissGuides?.(); window._nav.showWin(); });
      await p.waitForTimeout(4500);   // buttons enable after 1.5 s of game time
      for (let i = 0; i < 6 && (await p.evaluate(() => window._nav.getScreens().modal)); i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(300); }
      if (button === 'next') {
        // The buttons enable after 1.5 s of GAME time (slow under SwiftShader): retry until it takes.
        for (let i = 0; i < 12 && (await p.evaluate(() => window._nav.getScreens().win)); i++) { await p.mouse.click(195, 547); await p.waitForTimeout(700); }
      } else await p.keyboard.press('Escape');
    },
  };
  await fn(ctx);
  check(`no page errors (save ${won})`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await p.close();
}

// Sample points: a house roof centre for level id on page 1 (390-space, from levelMapLayout).
const COLS = [62, 154, 236, 328];
const node = (i) => { const r = Math.floor(i / 4), q = i % 4, c = r % 2 ? 3 - q : q; return { x: COLS[c] + (c === 0 ? 18 : c === 3 ? -18 : 0), y: 772 - r * 198 }; };
// Left side of the roof: the parked car sits on the house centre.
const roof = (lv) => { const n = node(lv - 1); return { x: n.x - 35, y: n.y - 66 - 10 }; };

// 1. Real NEXT after a first win of L3: paint, the next level stays locked until the car arrives,
//    then its level card opens on its own.
await session(2, async ({ p, shot, screens, sat, winViaButton }) => {
  await winViaButton(3, 'next');
  await p.waitForTimeout(250);
  const s1 = await screens();
  check('NEXT opens the map', s1.levelSelect === true && !s1.win, JSON.stringify({ ls: s1.levelSelect, win: s1.win }));
  await shot('q1-next-0');
  const before = await sat(roof(3).x, roof(3).y);
  await p.waitForTimeout(6000);
  await shot('q1-next-1');
  const after = await sat(roof(3).x, roof(3).y);
  check('L3 house turns from grey to colour', before < 0.12 && after > 0.25, `sat ${before.toFixed(2)} -> ${after.toFixed(2)}`);
  check('L4 house still grey', (await sat(roof(4).x, roof(4).y)) < 0.12);
  for (let i = 0; i < 40 && !(await screens()).preLevel; i++) await p.waitForTimeout(500);
  check('the car arrives and L4 card opens', (await screens()).preLevel === true);
  await shot('q1-next-2-card');
});

// 2. A replay win (L2, already won): no paint bomb, straight drive, nothing turns grey.
await session(5, async ({ p, shot, sat, winViaButton }) => {
  await winViaButton(2, 'next');
  await p.waitForTimeout(300);
  await shot('q2-replay-0');
  const s = await sat(roof(2).x, roof(2).y);
  check('replay: the won house stays in colour from the first frame', s > 0.25, `sat ${s.toFixed(2)}`);
});

// 3. Close (back) from the win screen after a first win: the map opens and paints, no drive.
await session(3, async ({ p, shot, screens, sat, winViaButton }) => {
  await winViaButton(4, 'menu');
  await p.waitForTimeout(5000);
  const s = await screens();
  check('back from the win screen opens the map', s.levelSelect === true, JSON.stringify({ ls: s.levelSelect, win: s.win }));
  await shot('q3-menu');
  check('back: L4 house coloured', (await sat(roof(4).x, roof(4).y)) > 0.25);
});

// 4. Tap the map mid-paint: everything lands at once, no errors.
await session(5, async ({ p, shot, screens, sat, winViaButton }) => {
  await winViaButton(6, 'next');
  await p.waitForTimeout(200);
  await p.mouse.click(30, 450);   // empty map (left edge, between rows)
  await p.waitForTimeout(1500);
  await shot('q4-tap-skip');
  check('tap mid-paint: L6 house coloured', (await sat(roof(6).x, roof(6).y)) > 0.25);
  for (let i = 0; i < 20 && !(await screens()).preLevel; i++) await p.waitForTimeout(500);
  check('tap mid-paint: L7 card opens', (await screens()).preLevel === true);
});

// 5. Page switch mid-paint (next-page arrow), then back: page 1 shows the win painted.
await session(6, async ({ p, shot, sat, winViaButton }) => {
  await winViaButton(7, 'next');
  await p.waitForTimeout(150);
  await p.mouse.click(195 + 58, 75);   // next page
  await p.waitForTimeout(1500);
  await shot('q5-page2');
  await p.mouse.click(195 - 58, 75);   // back to page 1
  await p.waitForTimeout(1500);
  await shot('q5-page1-back');
  check('page switch mid-paint: L7 house coloured after', (await sat(roof(7).x, roof(7).y)) > 0.25);
});

// 6. Loss: nothing on the map changes (no damage any more).
await session(5, async ({ p, shot, sat }) => {
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.startLevel(6); });
  await p.waitForTimeout(5000);
  await p.evaluate(() => { window._nav.dismissGuides?.(); window._nav.showLose?.(); });
  await p.waitForTimeout(2500);
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showLevelSelect(); });
  await p.waitForTimeout(2000);
  await shot('q6-after-loss');
  check('loss: won houses keep their colour', (await sat(roof(5).x, roof(5).y)) > 0.25);
  check('loss: the lost level house stays grey', (await sat(roof(6).x, roof(6).y)) < 0.12);
});

// 7. World end via the real NEXT: ceremony phases, then page 2 and the L16 card.
await session(14, async ({ p, shot, screens, winViaButton }) => {
  await winViaButton(15, 'next');
  await p.waitForTimeout(400);
  const s0 = await screens();
  check('L15 NEXT starts the colour finale', s0.world === 'colour', `world=${s0.world}`);
  await shot('q7-finale-0');
  await p.waitForFunction(() => window._nav.getScreens().world === 'complete', null, { timeout: 40000 }).catch(() => {});
  check('finale moves on to the trophy by itself', (await screens()).world === 'complete');
  await shot('q7-finale-trophy');
  await p.evaluate(() => window._nav.worldSkip()); await p.waitForTimeout(800);
  await p.evaluate(() => window._nav.worldSkip()); await p.waitForTimeout(800);
  await p.evaluate(() => window._nav.worldSkip()); await p.waitForTimeout(2000);
  await shot('q7-page2-drive');
  for (let i = 0; i < 40 && !(await screens()).preLevel; i++) await p.waitForTimeout(500);
  check('after the finale the L16 card opens', (await screens()).preLevel === true);
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showLevelSelect(); });
  await p.waitForTimeout(1500);
  await p.mouse.click(195 - 58, 75);   // back to page 1
  await p.waitForTimeout(1500);
  await shot('q7-page1-full');
});

// 8. Tap during the finale: skips to the trophy without errors.
await session(14, async ({ p, screens, winViaButton }) => {
  await winViaButton(15, 'next');
  await p.waitForTimeout(900);
  await p.mouse.click(195, 600);
  await p.waitForTimeout(800);
  check('tap skips the finale to the trophy', (await screens()).world === 'complete', `world=${(await screens()).world}`);
});

// 9. Every map page, mid-way through world 9 (L120): earlier pages coloured, later grey.
await session(119, async ({ p, shot }) => {
  await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showLevelSelect(); });
  await p.waitForTimeout(2000);
  for (let pg = 9; pg > 1; pg--) { await p.mouse.click(195 - 58, 75); await p.waitForTimeout(900); }
  for (let pg = 1; pg <= 14; pg++) {
    await p.waitForTimeout(900);
    await shot(`q9-page-${String(pg).padStart(2, '0')}`);
    if (pg < 14) await p.mouse.click(195 + 58, 75);
  }
});

console.log(results.join('\n'));
await b.close();
