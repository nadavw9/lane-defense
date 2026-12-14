// The pre-level card with the streak bar on the tallest cards, two phone sizes (owner rule: phone sizes too).
import { chromium } from 'playwright';
import { tapStage } from './pixi-coords.mjs';
const out = process.argv[2];
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
for (const lvl of [10, 13]) for (const [w, h] of [[360, 640], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await p.addInitScript((l) => {
    const k = ['tour']; for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
    localStorage.setItem('ftue_banners', JSON.stringify(k));
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: l, winStreak: 3, introducedCarTypes: ['small', 'big', 'jeep'] }));
  }, lvl);
  await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
  await tapStage(p, 195, 470); await p.waitForTimeout(2400);
  await p.screenshot({ path: `${out}/card-L${lvl}-${w}x${h}.png` });
  await p.close();
}
await b.close();
