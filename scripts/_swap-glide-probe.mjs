// Measures the CAR SWAP glide frame by frame (screenshots are too slow under SwiftShader to catch it):
// after a swap the two cars' drawn x must move smoothly from their old lanes to the new ones.
//   QA_URL=http://localhost:5182/ node scripts/_swap-glide-probe.mjs
import { chromium } from 'playwright';
const URL = process.env.QA_URL ?? 'http://localhost:5182/';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.addInitScript(() => {
  localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench', 'car_swap', 'car_swap_guide']));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 10, coins: 0, seenUnlocks: { 13: true } }));
});
await p.goto(URL, { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.evaluate(() => window._nav.startLevel(7));
await p.waitForTimeout(6000);
for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(250); }
const trace = await p.evaluate(() => new Promise((resolve) => {
  const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
  const o = window._nav.swappable()[0];
  const a = gs.lanes[o.a.lane].cars.find(c => Math.abs(c.row - o.a.row) < 1e-6);
  const bb = gs.lanes[o.b.lane].cars.find(c => Math.abs(c.row - o.b.row) < 1e-6);
  const xs = [];
  const x0 = [r3.carScreenPos(a).x, r3.carScreenPos(bb).x];
  const ok = window._nav.makeSwap(o.a.lane, o.a.row, o.b.lane, o.b.row);
  let n = 0;
  const tick = () => { xs.push([Math.round(r3.carScreenPos(a).x), Math.round(r3.carScreenPos(bb).x), Math.round(performance.now())]); if (++n < 40) requestAnimationFrame(tick); else resolve({ ok, x0, xs }); };
  requestAnimationFrame(tick);
}));
console.log(JSON.stringify({ ok: trace.ok, start: trace.x0.map(Math.round) }));
console.log(trace.xs.map(t => t.slice(0, 2).join('/')).join(' '));
const ax = trace.xs.map(t => t[0]);
const steps = new Set(ax).size;
console.log(steps > 4 ? `PASS glide: car A took ${steps} distinct x positions` : `FAIL glide: car A jumped (${steps} positions)`);
await b.close();
