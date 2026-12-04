// Funnel report (2026-10-20): the numbers that decide whether paying for installs can work.
// Input rows from any first-party sink: { event, playerId, ts, installDay?, levelId?, kind? }.
// The player id is whatever random install id the game keeps; nothing here cares where it came from.
//   retention.dN   share of installs active N local days after install (null if no cohort is old enough)
//   levels[]       per level: players started / won / won on the first try, attempts
//   stopAt         players by the highest level they have won (0 = none): where the game loses people
//   adsPerPlayerDay  ad_shown events per active player-day (a revenue-per-player input)
//   excluded       players left out, by reason: robot (Google pre-launch), testBuild (test-ads build),
//                  tester (tester mode), auto (automated browser), listed (ids in `exclude`),
//                  untagged (with `taggedOnly`: no row from a tagged build, 1.1.35+, so robots
//                  and store reviewers among them cannot be told apart)
// Tags come from deviceTags.js; a player is left out if any of their rows carries one.
// `includeTest: true` keeps everyone.
import { localDateKey } from '../game/dateKeys.js';
import { dayIndex } from './retention.js';

function excludeReason(r, listed) {
  if (listed.has(r.playerId)) return 'listed';
  if (r.robot) return 'robot';
  if (r.auto) return 'auto';
  if (r.tester) return 'tester';
  if (r.ads === 'test') return 'testBuild';
  return null;
}

export function funnelReport(rows, { now = Date.now(), includeTest = false, exclude = [], taggedOnly = false } = {}) {
  const players = new Map();   // id -> { installDay, days:Set, levels:Map<id, {starts, won, first}> , best }
  const valid = rows.filter(r => r && r.playerId && Number.isFinite(r.ts));
  const listed = new Set(exclude);
  const out = new Map();   // playerId -> reason
  if (!includeTest) for (const r of valid) { const why = !out.has(r.playerId) && excludeReason(r, listed); if (why) out.set(r.playerId, why); }
  if (!includeTest && taggedOnly) {
    const tagged = new Set(valid.filter(r => r.plat).map(r => r.playerId));
    for (const r of valid) if (!out.has(r.playerId) && !tagged.has(r.playerId)) out.set(r.playerId, 'untagged');
  }
  const excluded = { robot: 0, testBuild: 0, tester: 0, auto: 0, listed: 0, untagged: 0 };
  for (const why of out.values()) excluded[why]++;
  const sorted = valid.filter(r => !out.has(r.playerId)).sort((a, b) => a.ts - b.ts);
  let ads = 0;
  for (const r of sorted) {
    let p = players.get(r.playerId);
    if (!p) players.set(r.playerId, p = { installDay: r.installDay ?? localDateKey(new Date(r.ts)), days: new Set(), levels: new Map(), best: 0 });
    // The phone counts its own day (its time zone); this computer's clock can be a day off.
    p.days.add(Number.isInteger(r.dayIndex) ? r.dayIndex : dayIndex(p.installDay, new Date(r.ts)));
    if (r.event === 'ad_shown') ads++;
    const id = Number(r.levelId);
    if (!Number.isInteger(id)) continue;
    let l = p.levels.get(id);
    if (!l) p.levels.set(id, l = { starts: 0, won: false, first: null });
    if (r.event === 'level_started') l.starts++;
    if (r.event === 'level_completed' || r.event === 'level_failed') {
      const win = r.event === 'level_completed';
      if (l.first === null) l.first = win;
      if (win) { l.won = true; p.best = Math.max(p.best, id); }
    }
  }

  const age = (p) => dayIndex(p.installDay, new Date(now));
  const ret = (n) => {
    const cohort = [...players.values()].filter(p => age(p) > n);
    return cohort.length ? cohort.filter(p => p.days.has(n)).length / cohort.length : null;
  };

  const levelMap = new Map();
  const stopAt = {};
  let playerDays = 0;
  for (const p of players.values()) {
    playerDays += p.days.size;
    stopAt[p.best] = (stopAt[p.best] ?? 0) + 1;
    for (const [id, l] of p.levels) {
      let s = levelMap.get(id);
      if (!s) levelMap.set(id, s = { levelId: id, started: 0, won: 0, firstTryWins: 0, attempts: 0 });
      if (l.starts > 0 || l.first !== null) s.started++;
      if (l.won) s.won++;
      if (l.first === true) s.firstTryWins++;
      s.attempts += l.starts;
    }
  }

  return {
    installs: players.size,
    retention: { d1: ret(1), d7: ret(7), d30: ret(30) },
    levels: [...levelMap.values()].sort((a, b) => a.levelId - b.levelId),
    stopAt,
    playerDays,
    adsPerPlayerDay: playerDays ? ads / playerDays : 0,
    excluded,
  };
}
