// CAR SWAP: pick a car up, drag it a little way (onto no partner) and let go: no swap, the car slides
// back to its own lane and comes down (lift 0), the swap is not spent.
//   QA_URL=http://localhost:5182/ node scripts/_swap-cancel-probe.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.addInitScript(() => {
  localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench', 'car_swap', 'car_swap_guide']));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 10, coins: 0, seenUnlocks: { 13: true } }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5182/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.evaluate(() => window._nav.startLevel(7));
await p.waitForTimeout(6000);
for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(250); }
const s0 = await p.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
  const o = window._nav.swappable()[0];
  const a = gs.lanes[o.a.lane].cars.find(c => Math.abs(c.row - o.a.row) < 1e-6);
  window.__c = a; window.__lane = o.a.lane;
  return { pa: r3.carScreenPos(a), lane: o.a.lane };
});
const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
const C = (x, y) => ({ x: rect.left + x / 390 * rect.width, y: rect.top + y / 844 * rect.height });
const A = C(s0.pa.x, s0.pa.y);
await p.mouse.move(A.x, A.y); await p.mouse.down();
for (let k = 1; k <= 4; k++) { await p.mouse.move(A.x + k * 6, A.y + k * 30); await p.waitForTimeout(50); }   // down the road, off any car in its row
const mid = await p.evaluate(() => { const e = window._nav.getRenderer3D()._cars._live.get(window.__c); return { lift: e._lift, y: e.group.position.y }; });
await p.mouse.up();
await p.waitForTimeout(1500);
const end = await p.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D(), e = r3._cars._live.get(window.__c);
  return { inLane: gs.lanes[window.__lane].cars.includes(window.__c), x: r3.carScreenPos(window.__c).x, lift: e._lift, st: window._nav.swapState() };
});
console.log(JSON.stringify({ start: s0, mid, end }));
const ok = mid.lift > 0.5 && end.inLane && Math.abs(end.x - s0.pa.x) < 6 && end.lift < 0.05 && end.st.made === 0 && end.st.left === 1;
console.log(ok ? 'PASS cancel: lifted while held, back home and down after, swap not spent' : 'FAIL cancel');
await b.close();
