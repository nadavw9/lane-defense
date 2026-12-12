// Safety net QA (2026-12-12): plays L2 like the WORST careless player (every shot goes to the lane
// whose front car is FARTHER from the line, so the near car always reaches it) through the real
// GameLoop.deploy path, and records each hold. Run 1 turns the net off in-page (= the old game,
// the BEFORE picture: a loss); run 2 is the shipped L2 (AFTER: the car stops, the hand shows its
// bomb, the level is won). Screenshots of the first hold moment.
//   QA_URL=http://localhost:5174/ node scripts/_safety-net-qa.mjs <outDir>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'qa-safety-net'; mkdirSync(out, { recursive: true });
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

async function run(tag, net) {
  await p.evaluate(() => window._nav.startLevel(2)); await p.waitForTimeout(3500);
  for (let i = 0; i < 6; i++) { await p.evaluate(() => window._nav.dismissGuides?.()); await p.waitForTimeout(150); }
  await p.evaluate((net) => {
    const gs = window._nav.getGs(), gl = window._nav.getGameLoop();
    gs.safetyNet = net;
    window.__holds = [];
    const orig = gl._onSafetyHold;
    gl._onSafetyHold = (lane) => { window.__holds.push({ lane, turn: gs.turnCount }); orig?.(lane); };
  }, net);
  let shots = 0, refused = 0, paused = 0, shot1 = false;
  for (let t = 0; t < 120; t++) {
    const s = await p.evaluate(async () => {
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const gs = window._nav.getGs(), gl = window._nav.getGameLoop();
      window._nav.dismissGuides?.();
      if (gs.isOver) return { over: true };
      if (gl.paused) return { paused: true };
      const lanes = gs.lanes.slice(0, gs.activeLaneCount).map((l, i) => ({ i, f: l.frontCar() })).filter(x => x.f);
      lanes.sort((a, b) => a.f.row - b.f.row);   // FARTHEST front car first = the careless pick
      const cols = gs.columns.slice(0, gs.activeColCount);
      for (const { i, f } of lanes) {
        const c = cols.findIndex(col => col.top()?.color === f.color);
        if (c < 0) continue;
        const before = gs.turnCount;
        if (!gl.deploy(c, i)) return { refused: true };
        for (let k = 0; k < 80 && gs.turnCount === before && !gs.isOver; k++) await sleep(50);
        return { shot: true, held: window.__holds.length };
      }
      return { refused: true };
    });
    if (s.over) break;
    if (s.paused) { paused++; await p.waitForTimeout(300); continue; }
    if (s.refused) { refused++; await p.waitForTimeout(300); continue; }
    shots++;
    if (s.held > 0 && !shot1) { shot1 = true; await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${tag}-hold.png` }); }
  }
  await p.waitForTimeout(1500);
  const end = await p.evaluate(() => { const gs = window._nav.getGs(); return { over: gs.isOver, won: gs.won, holds: window.__holds.length, turns: gs.turnCount }; });
  await p.screenshot({ path: `${out}/${tag}-end.png` });
  console.log(tag, JSON.stringify({ net, shots, refused, pausedSamples: paused, ...end }));
}
await run('before-net-off', false);
await run('after-net-on', true);
await b.close();
