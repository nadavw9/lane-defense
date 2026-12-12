// L3 band QA (2026-12-13): plays L3 on the real game through GameLoop.deploy. CARELESS = a random lane
// whose front car has a matching bomb (the sim's laneOrder 'random'); CAREFUL = the closest car first.
//   QA_URL=http://localhost:5174/ node scripts/_l3-qa.mjs <outDir> [carelessRuns]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'qa-l3'; mkdirSync(out, { recursive: true });
const RUNS = +(process.argv[3] ?? 5);
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await p.addInitScript(() => {
  const k = ['tour', 'lane_2', 'lane_3', 'second_colour', 'combo', 'first_kill', 'first_miss', 'hp_miss'];
  for (let i = 1; i <= 200; i++) k.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(k));
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 5, introducedCarTypes: ['small'] }));
});
await p.goto(process.env.QA_URL ?? 'http://localhost:5174/', { waitUntil: 'networkidle' });
await p.waitForFunction(() => !!window._nav, null, { timeout: 120000 }); await p.waitForTimeout(2000);
async function run(tag, careful, shot) {
  await p.evaluate(() => window._nav.startLevel(3)); await p.waitForTimeout(3500);
  for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(150); }
  if (shot) await p.screenshot({ path: `${out}/${tag}-start.png` });
  let shots = 0, stalls = 0;
  for (let t = 0; t < 150 && stalls < 40; t++) {
    const s = await p.evaluate(async (careful) => {
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const gs = window._nav.getGs(), gl = window._nav.getGameLoop();
      window._nav.dismissGuides?.();
      if (gs.isOver) return 'over';
      if (gl.paused) return 'paused';
      const cols = gs.columns.slice(0, gs.activeColCount);
      const opts = gs.lanes.slice(0, gs.activeLaneCount).map((l, i) => ({ i, f: l.frontCar() }))
        .filter(x => x.f).map(x => ({ ...x, c: cols.findIndex(col => col.top()?.color === x.f.color) })).filter(x => x.c >= 0);
      if (!opts.length) return 'none';
      const pick = careful ? opts.sort((a, b) => b.f.row - a.f.row)[0] : opts[Math.floor(Math.random() * opts.length)];
      const before = gs.turnCount;
      if (!gl.deploy(pick.c, pick.i)) return 'refused';
      for (let k = 0; k < 80 && gs.turnCount === before && !gs.isOver; k++) await sleep(50);
      return 'shot';
    }, careful);
    if (s === 'over') break;
    if (s === 'shot') { shots++; stalls = 0; if (shot && shots === 6) await p.screenshot({ path: `${out}/${tag}-mid.png` }); }
    else { stalls++; await p.waitForTimeout(250); }
  }
  await p.waitForTimeout(1200);
  const end = await p.evaluate(() => { const gs = window._nav.getGs(); return { over: gs.isOver, won: gs.won }; });
  console.log(tag, JSON.stringify({ shots, stalls, ...end }));
  return end.won;
}
let wins = 0;
for (let i = 0; i < RUNS; i++) if (await run(`careless-${i + 1}`, false, i === 0)) wins++;
console.log('careless wins', wins, '/', RUNS);
await run('careful', true, false);
await b.close();
