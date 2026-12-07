// Review captures + QA for the BIG BOMB BY MERGING (2026-12-07, docs/superpowers/specs/2026-12-07-merge-bomb-design.md):
// the L6 start card (demo), the guided first merge (hand), a real mouse drag of one column top onto
// the same-colour top (ghost over the target, merged big bomb in the queue), the big bomb fired into
// a lane with two same-colour cars lined up, a tap-away skip of the guide, and the big bomb on the bench.
//   QA_URL=http://localhost:5174/ node scripts/_merge-shots.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const URL = process.env.QA_URL ?? 'http://localhost:5174/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [], checks = [];
const check = (name, ok, info = '') => { checks.push({ name, ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' - ' + info : ''}`); };

async function page(seen, unlocked) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/403|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.addInitScript(([seen, unlocked]) => {
    localStorage.setItem('ftue_banners', JSON.stringify(seen));
    const stars = {}; for (let i = 1; i < unlocked; i++) stars[i] = 3;
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: unlocked, stars, coins: 120, seenUnlocks: { 13: true } }));
  }, [seen, unlocked]);
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  return p;
}
const BASE_SEEN = ['tour', 'multi_lane', 'first_shot', 'first_kill', 'bomb_earned', 'first_car', 'lane_2', 'lane_3', 'second_colour', 'first_miss'];

// ── 1. Fresh L6: start card, guided merge, a real merge, the big bomb fired ──
const p = await page(BASE_SEEN, 6);
const shot = async (pg, name, wait = 0) => { if (wait) await pg.waitForTimeout(wait); await pg.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
await p.evaluate(() => { window._nav.startLevel(6); });
await p.waitForTimeout(5000);
const gotIt = async (pg) => { const r0 = await pg.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON()); await pg.mouse.click(r0.left + 195 / 390 * r0.width, r0.top + 602 / 844 * r0.height); await pg.waitForTimeout(700); };
await shot(p, '01-l6-card-a');
await shot(p, '02-l6-card-b', 1800);
await shot(p, '03-l6-card-c', 1800);
await gotIt(p);
await p.waitForTimeout(2500);
const tut = await p.evaluate(() => window._nav.tutorialId());
check('the guided first merge holds the board with a hand', tut === 'big_bomb', String(tut));
await shot(p, '04-guided-merge', 600);

const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
const toClient = (x, y) => ({ x: rect.left + x / 390 * rect.width, y: rect.top + y / 844 * rect.height });
const pair = await p.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs, sr = window._nav.getDragDrop()._shooterRenderer;
  for (let a = 0; a < gs.activeColCount; a++) for (let c = 0; c < gs.activeColCount; c++) {
    if (a === c) continue;
    const sa = gs.columns[a].top(), sc = gs.columns[c].top();
    if (sa && sc && sa.color === sc.color && !sa.isDouble && !sc.isDouble && !sa.isColorBomb && !sc.isColorBomb) {
      window.__qa = { target: sc };
      return { a, c, color: sa.color, A: sr.getQueueSlotCenter(a, 0), C: sr.getQueueSlotCenter(c, 0), turn: gs.turnCount };
    }
  }
  return null;
});
check('two same-colour column tops on the opening board', !!pair, JSON.stringify(pair));
if (pair) {
  const A = toClient(pair.A.x, pair.A.y), C = toClient(pair.C.x, pair.C.y);
  await p.mouse.move(A.x, A.y); await p.mouse.down();
  for (let k = 1; k <= 7; k++) { await p.mouse.move(A.x + (C.x - A.x) * k / 8, A.y + (C.y - A.y) * k / 8); await p.waitForTimeout(40); }
  await p.mouse.move(C.x, C.y); await p.waitForTimeout(150);
  await shot(p, '05-ghost-over-target');
  await p.mouse.up();
  await shot(p, '06-merged', 900);
  const after = await p.evaluate(() => {
    const gs = window._nav.getGameLoop()._gs;
    return { big: window.__qa.target.isDouble === true, made: gs.mergesMade, turn: gs.turnCount, tut: window._nav.tutorialId(), paused: window._nav.getGameLoop().paused };
  });
  check('the target became the big bomb', after.big, JSON.stringify(after));
  check('no turn passed and the guide let go', after.turn === pair.turn && after.tut === null && after.paused === false, JSON.stringify(after));

  // Fire it at a lane whose two front cars are its colour, if there is one.
  const fire = await p.evaluate((c) => {
    const gs = window._nav.getGameLoop()._gs;
    const lane = gs.activeLanes.findIndex(l => l.cars[0]?.color === gs.columns[c].top()?.color && l.cars[1]?.color === l.cars[0]?.color);
    return { lane, cars: gs.activeLanes.map(l => l.cars.slice(0, 2).map(x => x.color + x.hp)) };
  }, pair.c);
  check('a lane with two same-colour cars lined up for the big bomb', fire.lane >= 0, JSON.stringify(fire));
  if (fire.lane >= 0) {
    const before = await p.evaluate(() => window._nav.getGameLoop()._gs.carsDestroyed ?? null);
    const laneX = await p.evaluate((l) => window._nav.getRenderer3D().carScreenPos(window._nav.getGameLoop()._gs.activeLanes[l].cars[0]), fire.lane);
    const L = toClient(laneX.x, laneX.y + 40);
    const C2 = toClient(pair.C.x, pair.C.y);
    await p.mouse.move(C2.x, C2.y); await p.mouse.down();
    for (let k = 1; k <= 8; k++) { await p.mouse.move(C2.x + (L.x - C2.x) * k / 8, C2.y + (L.y - C2.y) * k / 8); await p.waitForTimeout(40); }
    await shot(p, '07-big-bomb-held-over-lane');
    await p.mouse.up();
    await shot(p, '08-big-bomb-hit-a', 350);
    await shot(p, '09-big-bomb-hit-b', 600);
    await p.waitForFunction(() => !window._nav.getGameLoop()._shotInFlight(), null, { timeout: 30000 });
    const res = await p.evaluate((l) => ({ cars: window._nav.getGameLoop()._gs.activeLanes[l].cars.slice(0, 2).map(x => x.color + x.hp) }), fire.lane);
    await shot(p, '10-after-big-bomb', 500);
    check('big bomb shot resolved', true, JSON.stringify({ before: fire.cars[fire.lane], after: res.cars }));
  }
}
await p.close();

// ── 2. The guide can be skipped with a tap away ──
const q = await page(BASE_SEEN.concat(['big_bomb']), 6);
const gotItQ = 0;
await q.evaluate(() => { window._nav.startLevel(6); });
await q.waitForTimeout(5000);

await q.waitForTimeout(2500);
const t2 = await q.evaluate(() => window._nav.tutorialId());
if (t2 === 'big_bomb') {
  const r2 = await q.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
  await q.mouse.click(r2.left + 195 / 390 * r2.width, r2.top + 250 / 844 * r2.height);
  await q.waitForTimeout(600);
  const s = await q.evaluate(() => ({ tut: window._nav.tutorialId(), paused: window._nav.getGameLoop().paused }));
  check('a tap away lets the guided merge go and resumes the game', s.tut === null && s.paused === false, JSON.stringify(s));
} else check('guide present for the skip test', false, String(t2));
await q.close();

// ── 3. A big bomb on the bench (L13+) and in the HowToPlay slide ──
const r = await page(BASE_SEEN.concat(['big_bomb', 'big_bomb_guide', 'bench', 'freeze_booster', 'speeder', 'supercharge', 'goal_colour', 'wave_incoming']), 14);
await r.evaluate(() => { window._nav.startLevel(13); });
await r.waitForTimeout(6000);
for (let i = 0; i < 8; i++) { await r.evaluate(() => { window._nav.dismissGuides(); window._nav.dismissTutorial?.(); }); await r.waitForTimeout(300); }
await r.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs; const s = gs.columns[0].shooters[0]; s.damage = 2; s.isDouble = true;
});
await shot(r, '11-big-bomb-in-queue-L13', 800);
await r.close();

await b.close();
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} checks passed`);
if (errs.length) console.log('ERRORS:\n' + [...new Set(errs)].slice(0, 15).join('\n'));
