// Measurement fix (3 Dec 2026): the first read of the live analytics found that real players could
// not be told apart from Google's pre-launch robots, testers' builds, automated browsers and our own
// local runs, and that daily-challenge attempts were rejected by the database. Every row now carries
// tags that say where it came from, local runs send nothing, and the funnel leaves tagged rows out.
import { describe, it, expect } from 'vitest';
import { deviceTags, shouldSend, toggleTester, isTester } from '../src/analytics/deviceTags.js';
import { funnelReport } from '../src/analytics/funnel.js';

const memStorage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const LIVE = { VITE_ADS_MODE: 'live' };

describe('deviceTags', () => {
  it('a store build on a real phone carries only its platform and ads channel', () => {
    expect(deviceTags({ platform: 'android', env: LIVE, nav: {}, storage: memStorage() })).toEqual({ plat: 'android', ads: 'live' });
  });
  it('tester builds (test ads) are marked as such', () => {
    expect(deviceTags({ platform: 'ios', env: { VITE_ADS_MODE: 'test' }, nav: {}, storage: memStorage() }).ads).toBe('test');
    expect(deviceTags({ platform: 'ios', env: {}, nav: {}, storage: memStorage() }).ads).toBe('test');
  });
  it("Google's pre-launch robots (Firebase Test Lab) are marked robot", () => {
    expect(deviceTags({ platform: 'android', env: LIVE, nav: {}, storage: memStorage(), testLab: true }).robot).toBe(true);
  });
  it('automated browsers are marked auto', () => {
    expect(deviceTags({ platform: 'web', env: LIVE, nav: { webdriver: true }, storage: memStorage() }).auto).toBe(true);
  });
  it('a phone switched to tester mode is marked tester', () => {
    const s = memStorage();
    toggleTester(s);
    expect(deviceTags({ platform: 'android', env: LIVE, nav: {}, storage: s }).tester).toBe(true);
  });
});

describe('tester mode', () => {
  it('toggles on and off and survives broken storage', () => {
    const s = memStorage();
    expect(isTester(s)).toBe(false);
    expect(toggleTester(s)).toBe(true);
    expect(isTester(s)).toBe(true);
    expect(toggleTester(s)).toBe(false);
    const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
    expect(isTester(broken)).toBe(false);
    expect(() => toggleTester(broken)).not.toThrow();
  });
});

describe('shouldSend', () => {
  it('dev servers never send', () => {
    expect(shouldSend({ env: { DEV: true }, platform: 'android', location: { hostname: 'localhost', protocol: 'http:' } })).toBe(false);
  });
  it('a production web build opened on this computer sends nothing', () => {
    for (const hostname of ['localhost', '127.0.0.1', '0.0.0.0', '[::1]', 'box.local'])
      expect(shouldSend({ env: {}, platform: 'web', location: { hostname, protocol: 'http:' } }), hostname).toBe(false);
    expect(shouldSend({ env: {}, platform: 'web', location: { hostname: '', protocol: 'file:' } })).toBe(false);
  });
  it('the public web build and the store apps send', () => {
    expect(shouldSend({ env: {}, platform: 'web', location: { hostname: 'nadavw9.github.io', protocol: 'https:' } })).toBe(true);
    // The apps are served from localhost inside the WebView: that is not a local run.
    expect(shouldSend({ env: {}, platform: 'android', location: { hostname: 'localhost', protocol: 'https:' } })).toBe(true);
    expect(shouldSend({ env: {}, platform: 'ios', location: { hostname: 'localhost', protocol: 'capacitor:' } })).toBe(true);
  });
});

describe('daily-challenge attempts', () => {
  // The database rule takes a number from 0 to 1000 as levelId; 'daily' was rejected.
  it('are sent as level 0 with mode daily, so the database accepts them', async () => {
    const { sessionPayload } = await import('../src/analytics/Analytics.js');
    const p = sessionPayload('id', { levelId: 'daily', result: 'win', duration: 12.4 });
    expect(p.levelId).toBe(0);
    expect(p.mode).toBe('daily');
    expect(p.duration).toBe(12);
    const n = sessionPayload('id', { levelId: 7, result: 'lose', duration: 3 });
    expect(n.levelId).toBe(7);
    expect(n.mode).toBeUndefined();
  });
});

describe('funnel leaves tagged devices out', () => {
  const day = (d) => new Date(2026, 11, d, 12).getTime();
  const r = (playerId, event, d, extra = {}) => ({ playerId, event, ts: day(d), installDay: '2026-12-01', ...extra });
  const rows = [
    r('real', 'session_start', 1, { plat: 'android', ads: 'live' }), r('real', 'session_start', 2, { plat: 'android', ads: 'live' }),
    r('robot', 'session_start', 1, { plat: 'android', ads: 'live', robot: true }),
    r('tester', 'session_start', 1, { plat: 'android', ads: 'test' }),
    r('me', 'session_start', 1, { plat: 'android', ads: 'live', tester: true }),
    r('bot', 'session_start', 1, { plat: 'web', ads: 'live', auto: true }),
    r('old', 'session_start', 1), // rows from before the tags existed stay in
  ];
  it('counts only real players by default and reports what it left out', () => {
    const rep = funnelReport(rows, { now: day(20) });
    expect(rep.installs).toBe(2);
    expect(rep.excluded).toEqual({ robot: 1, testBuild: 1, tester: 1, auto: 1, listed: 0, untagged: 0 });
  });
  it('can leave out install ids listed as internal', () => {
    expect(funnelReport(rows, { now: day(20), exclude: ['old'] }).excluded.listed).toBe(1);
  });
  it('includeTest keeps everything', () => {
    expect(funnelReport(rows, { now: day(20), includeTest: true }).installs).toBe(6);
  });
  // Rows from builds before 1.1.35 carry no tags, so robots and reviewers among them cannot be told
  // apart. taggedOnly counts only players with at least one tagged row (an updated player stays in).
  it('taggedOnly leaves out players who only have untagged rows', () => {
    const updated = [r('upd', 'session_start', 1), r('upd', 'session_start', 2, { plat: 'ios', ads: 'live' })];
    const rep = funnelReport([...rows, ...updated], { now: day(20), taggedOnly: true });
    expect(rep.installs).toBe(2);   // real + upd
    expect(rep.excluded.untagged).toBe(1);   // old
  });
});

describe('funnel uses the day the phone reports', () => {
  // A phone in UTC-5 plays at 23:00 on its install day; on this computer (UTC+2) that is the next
  // morning. The row's own dayIndex (counted on the phone) is the truth, not this computer's clock.
  it('a single evening session is day 0, not a day-1 return', () => {
    const ts = new Date(2026, 11, 4, 5, 14).getTime();   // next morning here
    const rows = [{ playerId: 'p', event: 'session_start', ts, installDay: '2026-12-03', dayIndex: 0, plat: 'android', ads: 'live' }];
    const rep = funnelReport(rows, { now: new Date(2026, 11, 20).getTime() });
    expect(rep.retention.d1).toBe(0);
    expect(rep.playerDays).toBe(1);
  });
});
