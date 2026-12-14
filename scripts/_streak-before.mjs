// Win-streak gift research (14 Dec): "before" capture of today's streak row on the pre-level card.
//   QA_URL=http://localhost:5174/ node scripts/_streak-before.mjs <outDir>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'qa-streak'; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
for (const [name, won, streak] of [['streak-0', 32, 0], ['streak-3', 32, 3], ['streak-5', 32, 5]]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.addInitScript(([w, s]) => {
    const k = ['tour']; for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
    localStorage.setItem('ftue_banners', JSON.stringify(k));
    localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: w + 1, winStreak: s, introducedCarTypes: ['small', 'big', 'jeep'] }));
  }, [won, streak]);
  await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2500);
  const { tapStage } = await import('./pixi-coords.mjs');
  await tapStage(p, 195, 470); await p.waitForTimeout(2500);   // title PLAY -> next level's card
  await p.screenshot({ path: `${out}/${name}.png` });
  await p.close();
}
await b.close();
