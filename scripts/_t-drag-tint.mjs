// Drag hover tint: hold a bomb over a lane (real mouse) and shoot the frame. Was off on every 3-lane
// level (dragDrop.uiOverlayActive = !!ftueOverlay); owner asked for it back 14 Dec 2026.
import { chromium } from 'playwright';
import { tapStage, stageToClient, getPixiRect } from './pixi-coords.mjs';
const out = process.argv[2], tag = process.argv[3] ?? 'x';
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await p.addInitScript(() => {
  const k = ['tour', 'goal_colour']; for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(k));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 12, introducedCarTypes: ['small', 'big', 'jeep'] }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
await tapStage(p, 195, 470); await p.waitForTimeout(2200);
await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
await p.waitForTimeout(3500);
for (let i = 0; i < 8; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(120); }
console.log('paused', await p.evaluate(() => window._nav.getGameLoop().paused));
const g = await p.evaluate(() => { const gs = window._nav.getGameLoop()._gs; return { cols: gs.columns.slice(0, gs.activeColCount).map(c => c.top()?.color), fronts: gs.lanes.slice(0, gs.activeLaneCount).map(l => l.frontCar()?.color) }; });
console.log(JSON.stringify(g));
// column 1 top bomb -> over the middle lane, held.
const rect = await getPixiRect(p); const f0 = stageToClient(195, 640, rect), t0 = stageToClient(Number(process.env.TX ?? 195), 420, rect); const from = { x: f0.clientX, y: f0.clientY }, to = { x: t0.clientX, y: t0.clientY };
await p.mouse.move(from.x, from.y); await p.mouse.down();
for (let i = 1; i <= 12; i++) { await p.mouse.move(from.x + (to.x - from.x) * i / 12, from.y + (to.y - from.y) * i / 12); await p.waitForTimeout(30); }
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/drag-${tag}.png` });
console.log('overlay flag', await p.evaluate(() => window._nav.getDragDrop?.()?.uiOverlayActive ?? 'n/a'));
await p.mouse.move(from.x, from.y); await p.mouse.up();
await b.close();
