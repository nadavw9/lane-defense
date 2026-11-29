// QA for the guided first swap on L6 (introSchedule car_swap_guide): play L6 through the real
// deploy path until a useful swap appears, the game pauses with the hand on the real cars, then a
// REAL mouse drag between those cars completes it and the game runs again.
//   QA_URL=http://localhost:5182/ node scripts/_swap-guide-qa.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const URL = process.env.QA_URL ?? 'http://localhost:5182/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
const check = (n, ok, info = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${info ? ' — ' + info : ''}`);
await p.addInitScript(() => {
  localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench']));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 6, coins: 0, seenUnlocks: { 13: true } }));
});
await p.goto(URL, { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.evaluate(() => window._nav.startLevel(6));
await p.waitForTimeout(6000);
const title = await p.evaluate(() => window._nav.guideTitle());
// The L6 start card is a DemoCard (not a GuideCard, so guideTitle() is null): verified on g1-start-card.png.
await p.screenshot({ path: `${out}/g1-start-card.png` });
for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(300); }
let shots = 0, tut = null;
for (; shots < 25; shots++) {
  tut = await p.evaluate(() => window._nav.tutorialId());
  if (tut) break;
  const fired = await p.evaluate(() => {
    const loop = window._nav.getGameLoop(), gs = loop._gs;
    if (loop.paused || loop._shotInFlight() || gs.isOver) return 'busy';
    // the nearest lane a column top can serve (a plain player)
    const lanes = gs.lanes.slice(0, gs.activeLaneCount).map((l, i) => ({ i, c: l.frontCar() })).filter(x => x.c).sort((a, b) => b.c.row - a.c.row);
    for (const { i, c } of lanes) { const col = gs.columns.findIndex(k => k.top()?.color === c.color); if (col >= 0) return loop.deploy(col, i) ? 'fired' : 'refused'; }
    return 'none';
  });
  await p.waitForTimeout(fired === 'fired' ? 2500 : 800);
  if (await p.evaluate(() => window._nav.getScreens().win || window._nav.getGameLoop()._gs.isOver)) break;
}
check('the guided first swap starts on L6', tut === 'car_swap', `after ${shots} shots, tutorial=${tut}`);
if (tut === 'car_swap') {
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/g2-guide-hand.png` });
  const paused = await p.evaluate(() => window._nav.getGameLoop().paused);
  check('the game is paused under the guide', paused);
  const pr = await p.evaluate(() => {
    const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
    const u = window._nav.usefulSwaps()[0]; if (!u) return null;
    const a = gs.lanes[u.a.lane].cars.find(c => Math.abs(c.row - u.a.row) < 1e-6), bb = gs.lanes[u.b.lane].cars.find(c => Math.abs(c.row - u.b.row) < 1e-6);
    return { pa: r3.carScreenPos(a), pb: r3.carScreenPos(bb) };
  });
  const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
  const C = (q) => ({ x: rect.left + q.x / 390 * rect.width, y: rect.top + q.y / 844 * rect.height });
  const A = C(pr.pa), B = C(pr.pb);
  await p.mouse.move(A.x, A.y); await p.mouse.down();
  for (let k = 1; k <= 8; k++) { await p.mouse.move(A.x + (B.x - A.x) * k / 8, A.y + (B.y - A.y) * k / 8); await p.waitForTimeout(40); }
  await p.mouse.up();
  await p.waitForTimeout(1200);
  const after = await p.evaluate(() => ({ tut: window._nav.tutorialId(), paused: window._nav.getGameLoop().paused, st: window._nav.swapState() }));
  check('the real drag completes the guide and the game runs again', !after.tut && !after.paused && after.st.made === 1, JSON.stringify(after));
  await p.screenshot({ path: `${out}/g3-after.png` });
}
check('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
