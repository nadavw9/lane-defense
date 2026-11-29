// Review captures + QA for the CAR SWAP (2026-11-29): the double bomb in the queue, a real mouse
// drag from car to car (band, crossing, done), a second try in the same turn (refused: grey arrows,
// wiggle), a double bomb fired into a lined-up lane, and the L6 SWITCH CARS demo card.
//   QA_URL=http://localhost:5182/ node scripts/_swap-shots.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const URL = process.env.QA_URL ?? 'http://localhost:5182/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [], checks = [];
const check = (name, ok, info = '') => { checks.push({ name, ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };

const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/403|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
await p.addInitScript(() => {
  localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench', 'merge', 'first_car', 'supercharge', 'streak_charged', 'car_swap', 'car_swap_guide', 'speeder', 'freeze_booster']));
  const stars = {}; for (let i = 1; i <= 9; i++) stars[i] = 3;
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 10, stars, coins: 120, seenUnlocks: { 13: true } }));
});
await p.goto(URL, { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.waitForTimeout(2500);
const shot = async (name, wait = 0) => { if (wait) await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
const toClient = (x, y) => ({ x: rect.left + x / 390 * rect.width, y: rect.top + y / 844 * rect.height });

// ── L7: board, a double bomb in the queue ──
await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.startLevel(7); });
await p.waitForTimeout(6000);
for (let i = 0; i < 8; i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(300); }
await p.waitForFunction(() => !window._nav.getGameLoop().paused && !window._nav.getGameLoop()._shotInFlight(), null, { timeout: 30000 });
await p.evaluate(() => { const gs = window._nav.getGameLoop()._gs; const s = gs.columns[0].shooters[0]; s.damage = 2; s.isDouble = true; });
await shot('01-double-bomb-in-queue', 800);
const st0 = await p.evaluate(() => window._nav.swapState());
check('swap is on at L7 with one swap this turn', st0.enabled && st0.left === 1, JSON.stringify(st0));

// ── A real drag from car to car ──
const pick = await p.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
  const opts = window._nav.swappable();
  for (const o of opts) {
    const a = gs.lanes[o.a.lane].cars.find(c => Math.abs(c.row - o.a.row) < 1e-6);
    const bb = gs.lanes[o.b.lane].cars.find(c => Math.abs(c.row - o.b.row) < 1e-6);
    const pa = r3.carScreenPos(a), pb = r3.carScreenPos(bb);
    if (pa && pb) { window.__qa = { a, b: bb }; return { o, pa, pb }; }
  }
  return null;
});
check('a legal swap exists on the opening board', !!pick, pick ? JSON.stringify(pick.o) : 'none');
if (pick) {
  const A = toClient(pick.pa.x, pick.pa.y), B = toClient(pick.pb.x, pick.pb.y);
  await p.mouse.move(A.x, A.y); await p.mouse.down();
  for (let k = 1; k <= 6; k++) { await p.mouse.move(A.x + (B.x - A.x) * k / 8, A.y + (B.y - A.y) * k / 8); await p.waitForTimeout(40); }
  await shot('02-drag-band');
  await p.mouse.move(B.x, B.y); await p.waitForTimeout(120);
  await shot('03-over-target-green');
  await p.mouse.up();
  await shot('04a-crossing'); await shot('04b-crossing'); await shot('04c-crossing');
  await shot('05-swapped', 900);
  const after = await p.evaluate(() => {
    const gs = window._nav.getGameLoop()._gs, { a, b } = window.__qa;
    const la = gs.lanes.findIndex(l => l.cars.includes(a)), lb = gs.lanes.findIndex(l => l.cars.includes(b));
    return { la, lb, st: window._nav.swapState(), turn: gs.turnCount };
  });
  check('the two cars switched lanes', after.la === pick.o.b.lane && after.lb === pick.o.a.lane, JSON.stringify(after));
  check('the swap is spent and no turn passed', after.st.left === 0 && after.st.made === 1, JSON.stringify(after.st));

  // ── A second try in the same turn: refused ──
  const pick2 = await p.evaluate(() => {
    const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
    for (const o of window._nav.swappable()) {
      const a = gs.lanes[o.a.lane].cars.find(c => Math.abs(c.row - o.a.row) < 1e-6);
      const pa = r3.carScreenPos(a); if (pa) return { pa, o };
    }
    return null;
  });
  if (pick2) {
    const C = toClient(pick2.pa.x, pick2.pa.y);
    await p.mouse.move(C.x, C.y); await p.mouse.down();
    await shot('06-refused-grey-arrows', 150);
    await p.mouse.move(C.x + 60, C.y); await p.mouse.up();
    const st2 = await p.evaluate(() => window._nav.swapState());
    check('a second swap in the same turn is refused', st2.made === 1, JSON.stringify(st2));
  } else check('a second swap in the same turn is refused', false, 'no candidate');
}

// ── A double bomb into a lined-up lane: two balls, two cars ──
const lined = await p.evaluate(() => {
  const loop = window._nav.getGameLoop(), gs = loop._gs;
  // Line up lane 0 by hand (state only), then fire the double through the real deploy path.
  const lane = gs.lanes[0]; if (lane.cars.length < 2) return null;
  const col = gs.columns.findIndex(c => c.top());
  const s = gs.columns[col].top();
  const color = lane.cars[0].color;
  lane.cars[0].hp = 1; lane.cars[0].armor = 0; lane.cars[1].color = color; lane.cars[1].hp = 1; lane.cars[1].armor = 0;
  s.color = color; s.damage = 2; s.isDouble = true;
  const before = lane.cars.length, kills = gs.totalKills ?? null;
  window.__qa2 = { first: lane.cars[0], second: lane.cars[1] };
  return { ok: loop.deploy(col, 0), before };
});
await shot('07-double-fired', 700);
await p.waitForFunction(() => !window._nav.getGameLoop()._shotInFlight(), null, { timeout: 30000 });
const res = await p.evaluate(() => { const gs = window._nav.getGameLoop()._gs, { first, second } = window.__qa2; return { firstGone: !gs.lanes[0].cars.includes(first), secondGone: !gs.lanes[0].cars.includes(second), left: gs.swapsLeft }; });
check('a double bomb into two lined-up reds takes both', lined?.ok && res.firstGone && res.secondGone, JSON.stringify({ lined, res }));
check('the completed turn gives the swap back', res.left === 1, JSON.stringify(res));

// ── The L6 demo card ──
await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.startLevel(6); });
await p.waitForTimeout(5000);
await p.evaluate(() => window._nav.dismissGuides());
await p.evaluate(() => window._nav.showDemo('car_swap'));
for (const [n, t] of [['08-demo-start', 300], ['09-demo-hand', 700], ['10-demo-switched', 1200], ['11-demo-double', 1500], ['12-demo-two-booms', 1200]]) await shot(n, t);

check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close();
console.log(checks.every(c => c.ok) ? 'ALL PASS' : `${checks.filter(c => !c.ok).length} FAILED`);
