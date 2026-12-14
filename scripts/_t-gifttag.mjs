// Win-streak gift tag: appears only once the level-start card is closed (L12 has the colour-goal card).
import { chromium } from 'playwright';
import { tapStage } from './pixi-coords.mjs';
const out = process.argv[2];
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await p.addInitScript(() => {
  const k = ['tour']; for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(k));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 12, winStreak: 2, introducedCarTypes: ['small', 'big', 'jeep'] }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
await tapStage(p, 195, 470); await p.waitForTimeout(2200);
await tapStage(p, 195, await p.evaluate(() => window._nav.getPreLevelPlayY()));
const tag = () => p.evaluate(() => { const walk = (o) => { if (o.text === 'WIN STREAK GIFT!') return o; for (const c of o.children ?? []) { const r = walk(c); if (r) return r; } return null; };
  const t = walk(window._nav.getStage()); if (!t) return null; let a = 1, o = t; while (o) { if (!o.visible) return 'hidden'; a *= o.alpha; o = o.parent; } return +a.toFixed(2); });
let seenUnderCard = false;
for (let i = 0; i < 16; i++) { await p.waitForTimeout(250); const t = await tag(); const card = await p.evaluate(() => window._nav.guideTitle?.() ?? null); if (t && card) seenUnderCard = true; if (card) break; }
const card = await p.evaluate(() => window._nav.guideTitle?.() ?? null);
console.log('card:', card, 'tag under card:', seenUnderCard);
await p.waitForTimeout(1500);
console.log('tag while card open (1.5 s later):', await tag());
await p.screenshot({ path: `${out}/tag-0-card.png` });
await tapStage(p, 195, 603);   // GOT IT
let shot = false;
for (let i = 0; i < 14; i++) { await p.waitForTimeout(250); const t = await tag(); console.log(((i + 1) * 0.25).toFixed(2), 'after GOT IT:', t, 'paused', await p.evaluate(() => window._nav.getGameLoop().paused)); if (t && t >= 0.95 && !shot) { await p.screenshot({ path: `${out}/tag-1-after.png` }); shot = true; } }
await b.close();
