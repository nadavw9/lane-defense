import { chromium } from 'playwright';
// Raw DPR-3 captures for store art. Needs a dev server: QA_URL (default http://localhost:5176/).
//   node scripts/store-capture.mjs <outDir>   then   node scripts/store-art.mjs <outDir> docs/store/art
const OUT = (process.argv[2] || '/tmp/store-raw') + '/';
const URL = process.env.QA_URL || 'http://localhost:5176/';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args:['--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3 });
const errs=[]; p.on('pageerror', e=>errs.push(e.message));
await p.addInitScript(() => {
  const keys = ['tour','lane_2','lane_3','multi_color','second_colour','car_swap','car_swap_guide','speeder','barrier_down','wave_incoming','combo','supercharge','goal_colour','freeze_booster','colour_change_booster','freeze_earned','colour_change_earned','rainbow_bomb','first_kill','first_miss','hp_miss','streak_charged','plate_break','armor_break','volatile_surge','mender_heal','gift_car','traffic_light','convoy'];
  for (let i = 1; i <= 200; i++) keys.push(`hint_L${i}`);
  localStorage.setItem('ftue_banners', JSON.stringify(keys));
  const stars = {}; for (let i = 1; i <= 33; i++) stars[i] = i % 4 === 0 ? 2 : 3;   // L23 (gift cars) needs unlockedLevel > 23
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 34, coins: 1240, winStreak: 4, stars }));
});
await p.goto(URL);
await p.waitForFunction(()=>window._nav, null, {timeout:120000});
await p.waitForTimeout(4000);
const clear = async () => { for (let i=0;i<10;i++){ await p.evaluate(()=>window._nav.dismissGuides?.()); const s = await p.evaluate(()=>window._nav.getScreens()); if (s.introCard) await p.mouse.click(195,640); if(!s.blockers?.length) break; await p.waitForTimeout(500);} };
const play = (n) => p.evaluate(async (n) => {
  const nav = window._nav, gs = nav.getGs(), gl = nav.getGameLoop(), dd = nav.getDragDrop();
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  let f = 0;
  for (let g = 0; g < 500 && f < n && !gs.isOver; g++) {
    if (gl.paused || dd.inputBlocked) { nav.dismissGuides?.(); nav.dismissTutorial?.(); await sleep(200); continue; }
    if (gs.firingSlots.some(Boolean) || dd._state !== 'idle') { await sleep(80); continue; }
    let mv = null;
    gs.columns.slice(0, gs.activeColCount).forEach((col, ci) => { const s = col.top(); if (!s || mv) return;
      for (let li = 0; li < gs.activeLaneCount; li++) { const car = gs.lanes[li].frontCar?.(); if (car && (car.color === s.color || s.isColorBomb)) { mv = { ci, li }; break; } } });
    if (!mv) { await sleep(200); continue; }
    const sh = dd._shooterRenderer.getQueueSlotCenter(mv.ci, 0), tx = dd._shooterRenderer.getQueueSlotCenter(mv.li, 0).x;
    const t = gs.turnCount; dd.onPointerDown(sh.x, sh.y); dd.onPointerMove(tx, 400); dd.onPointerUp(tx, 400);
    for (let w = 0; w < 100 && gs.turnCount === t && !gs.isOver; w++) await sleep(100);
    if (gs.turnCount !== t) f++;
  }
  return f;
}, n);
const shot = async (n) => { await p.screenshot({ path: OUT + n + '.png' }); console.log('shot', n); };
for (const [name, L, n, wait] of [['s1-l12', 12, 4, 7000], ['s2-l35', 35, 2, 7000], ['s4-l55', 55, 3, 7000], ['s5-l65', 65, 3, 7000], ['s8-l88', 88, 3, 7000]]) {
  await p.evaluate((l)=>{ window._nav.cleanAll(); window._nav.startLevel(l); }, L); await p.waitForTimeout(6000); await clear();
  const f = await play(n); console.log(name, 'fired', f);
  // Store shots show the board clean: the in-game "xN COMBO" label sits over the cars, and the score
  // pop-ups over the goal fade during the wait (2026-11-30, every screenshot checked for overlaps).
  await p.evaluate(() => { window._nav.getGs().scoreChain = 0; });
  await p.waitForTimeout(wait); await shot(name);
}
// CAR SWAP (2026-11-30): the store's newest mechanic, caught mid-gesture. L12 has three lanes; seed a
// red car at the front of one lane with a blue one behind it, a red car beside the blue one in the
// next lane, and a red DOUBLE bomb on a column. Then the real input path picks the blue car up and
// holds it over the red one: the blue car rides lifted under the finger and the red one has slid
// over into its lane (the preview). Shot while held; the finger then lets go.
await p.evaluate(()=>{ window._nav.cleanAll(); window._nav.startLevel(12); }); await p.waitForTimeout(6000); await clear();
await play(1); await p.waitForTimeout(1500);
const held = await p.evaluate(() => {
  const nav = window._nav, gs = nav.getGs(), dd = nav.getDragDrop(), r3 = nav.getRenderer3D();
  const look = (c, color, type, hp) => { c.color = color; c.altColor = null; c.armor = 0; c.trait = null; c.type = type; c.hp = hp; c.maxHp = hp; };
  for (let la = 0; la + 1 < gs.activeLaneCount; la++) {
    const [front, back] = gs.lanes[la].cars;
    const lb = la + 1, partner = back && gs.lanes[lb].cars.find(c => Math.abs(c.row - back.row) < 1e-6);
    if (!front || !back || !partner || back.row < 1) continue;
    look(front, 'Red', 'big', 2); look(back, 'Blue', 'big', 2); look(partner, 'Red', 'big', 2);
    const col = gs.columns[0]; const s = col.top(); if (s) { s.color = 'Red'; s.damage = 2; s.isDouble = true; }
    return { la, lb, back, partner };
  }
  return null;
}).then(async (r) => {
  if (!r) return null;
  await p.waitForTimeout(800);   // the recoloured sprites load
  return p.evaluate(({ la }) => {
    const nav = window._nav, gs = nav.getGs(), dd = nav.getDragDrop(), r3 = nav.getRenderer3D();
    const back = gs.lanes[la].cars[1], partner = gs.lanes[la + 1].cars.find(c => Math.abs(c.row - back.row) < 1e-6);
    const a = r3.carScreenPos(back), b = r3.carScreenPos(partner);
    dd.onPointerDown(a.x, a.y);
    for (let k = 1; k <= 6; k++) dd.onPointerMove(a.x + (b.x - a.x) * k / 6, a.y);
    window.__storeHold = b;
    return { la, a, b };
  }, r);
});
console.log('s3-switch held', JSON.stringify(held)); await p.waitForTimeout(1200);
// The finger holding the car: the game's own tutorial hand, laid over the page for the store shot.
await p.evaluate(() => {
  const b = window.__storeHold, cv = document.querySelector('canvas:not(#three-canvas)'); if (!b || !cv) return;
  const r = cv.getBoundingClientRect(), k = r.width / 390;
  const h = document.createElement('img'); h.id = '__storeHand'; h.src = new URL('sprites/ui/icon-hand.png', location.href).href;
  Object.assign(h.style, { position: 'fixed', left: (r.left + (b.x - 6) * k) + 'px', top: (r.top + (b.y + 8) * k) + 'px', width: (62 * k) + 'px', zIndex: 99999, pointerEvents: 'none', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.45))' });
  document.body.appendChild(h);
});
await p.waitForTimeout(600); await shot('s3-switch');
await p.evaluate(() => document.getElementById('__storeHand')?.remove());
await p.evaluate(() => { const b = window.__storeHold; if (b) window._nav.getDragDrop().onPointerUp(b.x, b.y); });
await p.waitForTimeout(1000);
await p.evaluate(()=>{ window._nav.cleanAll(); window._nav.startLevel(20); }); await p.waitForTimeout(5000); await clear();
await p.evaluate(()=>{ const gs = window._nav.getGs(); gs.coins += 40; gs.totalKills = 27; gs.score = (gs.starTargets?.[2] ?? 3000) + 85; window._nav.showWin(); }); await p.waitForTimeout(4000);
for (let i=0;i<5;i++){ await p.evaluate(()=>window._nav.dismissGuides?.()); await p.waitForTimeout(600); }
await p.waitForTimeout(2000); await shot('s7-win');
await p.evaluate(()=>{ window._nav.cleanAll(); window._nav.showTitle(); }); await p.waitForTimeout(9000); await shot('s0-title');
// Map: a Toy Town save at level 9: the road is painted up to level 8, the rest still black and white
// (the colour world, 2026-11-28).
const m = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3 });
await m.addInitScript(() => {
  localStorage.setItem('ftue_banners', localStorage.getItem('ftue_banners') || '[]');
  const stars = {}; for (let i = 1; i < 9; i++) stars[i] = i % 4 === 0 ? 2 : 3;
  localStorage.setItem('lane-defense-v1', JSON.stringify({ unlockedLevel: 9, coins: 1240, winStreak: 4, stars }));
});
await m.goto(URL); await m.waitForFunction(()=>window._nav, null, {timeout:120000}); await m.waitForTimeout(4000);
await m.evaluate(()=>{ window._nav.cleanAll(); window._nav.showLevelSelect(); }); await m.waitForTimeout(6000);
await m.screenshot({ path: OUT + 's6-map.png' }); console.log('shot s6-map');
console.log('errors', JSON.stringify(errs.slice(0,3))); await b.close(); console.log('DONE');
