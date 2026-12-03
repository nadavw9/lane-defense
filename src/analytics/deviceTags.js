// Where an analytics row came from, so real players can be counted apart from everything else
// (first read of the live data, 3 Dec 2026: nearly every install was a robot or a tester).
//   plat    android | ios | web
//   ads     live | test   test = a tester build (internal track, Alpha, TestFlight Friends)
//   robot   Google's pre-launch report devices (Firebase Test Lab; Android only, from native code)
//   auto    an automated browser (navigator.webdriver)
//   tester  a phone switched to tester mode (Settings: tap the Data ID 7 times)
// None of these identify a person; they only label the build and the device's role.

const TESTER_KEY = 'ld_tester';

export function isTester(storage) {
  try { return storage?.getItem(TESTER_KEY) === '1'; } catch { return false; }
}

// Flips tester mode; returns the new state. Storage failures leave it off.
export function toggleTester(storage) {
  const on = !isTester(storage);
  try { if (on) storage.setItem(TESTER_KEY, '1'); else storage.removeItem(TESTER_KEY); } catch { return false; }
  return on;
}

export function deviceTags({ platform, env, nav, storage, testLab = false }) {
  const tags = { plat: platform ?? 'web', ads: env?.VITE_ADS_MODE === 'live' ? 'live' : 'test' };
  if (testLab) tags.robot = true;
  if (nav?.webdriver) tags.auto = true;
  if (isTester(storage)) tags.tester = true;
  return tags;
}

const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1|.*\.local)$/i;

// Dev servers and a production web build opened on this computer send nothing. The store apps are
// served from localhost inside their WebView, so for them the host says nothing.
export function shouldSend({ env, platform, location }) {
  if (env?.DEV) return false;
  if ((platform ?? 'web') !== 'web') return true;
  if (location?.protocol === 'file:') return false;
  return !LOCAL_HOST.test(location?.hostname ?? '');
}
