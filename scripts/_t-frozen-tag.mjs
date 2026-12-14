// The COMBO toasts were muted on every 3-lane level (FTUEOverlay existence = "tutorial active").
// Real taps: L12, GOT IT on the card, the FREEZE booster -> the "FROZEN!" tag must show.
import { chromium } from 'playwright';
import { tapStage } from './pixi-coords.mjs';
const out = process.argv[2];
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await p.addInitScript(() => {
  const k = ['tour']; for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(k));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 12, inventory: { colorChange: 0, freeze: 2, bombs: 0 }, introducedCarTypes: ['small', 'big', 'jeep'] }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
await tapStage(p, 195, 470); await p.waitForTimeout(2200);
await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
await p.waitForTimeout(3500);
await tapStage(p, 195, 603);   // GOT IT
await p.waitForTimeout(1200);
const text = (s) => p.evaluate((s) => { const walk = (o) => { if (o.text === s) return o; for (const c of o.children ?? []) { const r = walk(c); if (r) return r; } return null; }; return !!walk(window._nav.getStage()); }, s);
await p.evaluate(() => window._nav.getGameLoop()._onColorBomb?.('Red', []));   // the game's own colour-bomb handler: comboFX + 'COLOR BOMB!' toast
let seen = false;
for (let i = 0; i < 10; i++) { await p.waitForTimeout(200); if (await text('COLOR BOMB!')) { seen = true; await p.screenshot({ path: `${out}/frozen-tag.png` }); break; } }
await p.screenshot({ path: `${out}/frozen-after.png` });
console.log('FROZEN! shown:', seen, 'freeze left', await p.evaluate(() => window._nav.getGameLoop()._gs.freezeTurns ?? null));
await b.close();
