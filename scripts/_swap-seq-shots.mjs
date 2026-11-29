// Step-by-step frames of one CAR SWAP drag in the real game (for review pages): rest, picked up,
// a quarter, half way, over the partner (the partner has slid over), let go, settled.
//   QA_URL=http://localhost:5182/ node scripts/_swap-seq-shots.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await p.addInitScript(() => {
  localStorage.setItem('ftue_banners', JSON.stringify(['tour', 'multi_lane', 'first_shot', 'bench', 'car_swap', 'car_swap_guide']));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 10, coins: 0, seenUnlocks: { 13: true } }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5182/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.evaluate(() => window._nav.startLevel(7));
await p.waitForTimeout(6000);
for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides()); await p.waitForTimeout(250); }
const pick = await p.evaluate(() => {
  const gs = window._nav.getGameLoop()._gs, r3 = window._nav.getRenderer3D();
  const o = window._nav.swappable().find(q => Math.abs(q.a.lane - q.b.lane) === 1) ?? window._nav.swappable()[0];
  const a = gs.lanes[o.a.lane].cars.find(c => Math.abs(c.row - o.a.row) < 1e-6), bb = gs.lanes[o.b.lane].cars.find(c => Math.abs(c.row - o.b.row) < 1e-6);
  return { pa: r3.carScreenPos(a), pb: r3.carScreenPos(bb) };
});
const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
const C = (x, y) => ({ x: rect.left + x / 390 * rect.width, y: rect.top + y / 844 * rect.height });
const A = C(pick.pa.x, pick.pa.y), B = C(pick.pb.x, pick.pb.y);
const shot = async (n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${n}.png` }); console.log(n); };
await shot('s1-rest');
await p.mouse.move(A.x, A.y); await p.mouse.down(); await p.mouse.move(A.x + 2, A.y);
await shot('s2-picked-up');
for (const [k, n] of [[0.3, 's3-moving'], [0.55, 's4-half-way'], [1, 's5-over-partner']]) {
  await p.mouse.move(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k, { steps: 4 }); await shot(n);
}
await p.mouse.up();
await shot('s6-let-go');
await p.waitForTimeout(800); await shot('s7-settled');
await b.close();
