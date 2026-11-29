// Captures the HowToPlay SWITCH CARS page (slide 3): opens How to Play, taps NEXT twice.
//   QA_URL=http://localhost:5182/ node scripts/_howto-swap-shot.mjs <outDir>
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await p.goto(process.env.QA_URL ?? 'http://localhost:5182/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.waitForTimeout(2500);
await p.evaluate(() => window._nav.showHowToPlay());
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/h1.png` });
// NEXT sits centred near the panel's bottom: find it by its green-blue button colour row scan is
// overkill; the panel is centred, the button ~56 px above the panel bottom. Tap a column of points.
const tapNext = async () => {
  const pt = await p.evaluate(() => {
    const st = window._nav.getStage?.() ?? null;
    let best = null;
    const walk = (o) => { for (const ch of o.children ?? []) { if (ch.label === 'NEXT' || ch.text === 'NEXT') best = ch; walk(ch); } };
    if (st) walk(st);
    if (!best) return null;
    const g = best.getGlobalPosition();
    return { x: g.x, y: g.y };
  });
  return pt;
};
const pt = await tapNext();
console.log('NEXT at', pt);
const rect = await p.evaluate(() => document.querySelector('canvas:not(#three-canvas)').getBoundingClientRect().toJSON());
if (pt) {
  for (let i = 0; i < 2; i++) { await p.mouse.click(rect.left + pt.x / 390 * rect.width, rect.top + pt.y / 844 * rect.height); await p.waitForTimeout(900); }
}
await p.screenshot({ path: `${out}/h3-switch-cars.png` });
await b.close();
