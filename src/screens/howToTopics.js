// howToTopics — what HOW TO PLAY replays (owner, 2026-12-14): the same moving first-time cards
// (DemoCard / demoScenes), only for what the player has reached. The level each topic starts on comes
// from introSchedule (the level that teaches it), so the list can never show a mechanic early.
// "Earned" moments (freeze_earned, streak_charged...) are left out: they repeat a topic already here.
import { LEVEL_START_CARDS, REACTIVE_WINDOW } from './introSchedule.js';

// Teaching order. basics is HOW TO PLAY's own first page (match + every shot moves the traffic); combo
// has no card of its own in the schedule: the L2 FTUE combo hint teaches it.
export const HOW_TO_KEYS = [
  'basics', 'first_miss', 'first_kill', 'lane_2', 'combo', 'lane_3', 'big_bomb', 'freeze_booster', 'speeder',
  'supercharge', 'goal_colour', 'armor_break', 'car_swap', 'colour_change_booster', 'rainbow_bomb',
  'gift_car', 'traffic_light', 'plate_break', 'convoy', 'mender_heal', 'volatile_surge',
];
const FIXED_FROM = { combo: 2 };

function fromLevel(key) {
  const start = Object.entries(LEVEL_START_CARDS).find(([, keys]) => keys.includes(key));
  if (start) return +start[0];
  return REACTIVE_WINDOW[key]?.[0] ?? FIXED_FROM[key] ?? 1;
}

const TOPICS = HOW_TO_KEYS.map((key, i) => ({ key, from: fromLevel(key), i }))
  .sort((a, b) => a.from - b.from || a.i - b.i)
  .map(({ key, from }) => ({ key, from }));

/** Topics the player has reached on `level` (their highest level), in teaching order. */
export function howToTopics(level) {
  const lv = typeof level === 'number' && level >= 1 ? level : 1;
  return TOPICS.filter(t => t.from <= lv);
}
