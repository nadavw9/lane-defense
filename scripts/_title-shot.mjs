// Captures the title screen (for opening-screen reviews): <out>/<name>.png at DPR 2.
//   QA_URL=http://localhost:5182/ node scripts/_title-shot.mjs <out> <name>
import { chromium } from 'playwright';
const [out, name = 'title'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: Number(process.env.VW ?? 390), height: Number(process.env.VH ?? 844) }, deviceScaleFactor: 2 });
await p.addInitScript(() => localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 12, coins: 300 })));
await p.goto(process.env.QA_URL ?? 'http://localhost:5182/', { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 });
await p.evaluate(() => { window._nav.cleanAll?.(); window._nav.showTitle(); });
await p.waitForTimeout(9000);
await p.screenshot({ path: `${out}/${name}.png` });
await b.close();
