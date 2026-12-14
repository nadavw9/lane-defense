// HOW TO PLAY replays the moving first-time cards (owner, 2026-12-14: "yes" to animated How to play,
// only what the player has reached). The topic list comes from introSchedule, so a mechanic is
// listed from exactly the level that teaches it and never earlier (no spoilers).
import { describe, it, expect } from 'vitest';
import { howToTopics, HOW_TO_KEYS } from '../src/screens/howToTopics.js';
import { DEMO_SCENES } from '../src/screens/demoScenes.js';
import { LEVEL_START_CARDS, REACTIVE_WINDOW } from '../src/screens/introSchedule.js';

describe('howToTopics', () => {
  it('a first-level player sees only the basics', () => {
    expect(howToTopics(1).map(t => t.key)).toEqual(['basics', 'first_miss', 'first_kill']);
  });
  it('adds each mechanic on the level that teaches it, in level order', () => {
    const at = (lvl) => howToTopics(lvl).map(t => t.key);
    expect(at(5)).toEqual(['basics', 'first_miss', 'first_kill', 'lane_2', 'combo', 'lane_3']);
    expect(at(6)).toContain('big_bomb');
    expect(at(16)).not.toContain('car_swap');
    expect(at(17)).toContain('car_swap');
    const lv = howToTopics(200).map(t => t.from);
    expect([...lv].sort((a, b) => a - b)).toEqual(lv);
  });
  it('every listed topic has a moving picture', () => {
    for (const k of HOW_TO_KEYS) expect(DEMO_SCENES[k], k).toBeTruthy();
  });
  it('a topic starts on the same level the schedule teaches it', () => {
    for (const t of howToTopics(200)) {
      const start = Object.entries(LEVEL_START_CARDS).find(([, keys]) => keys.includes(t.key));
      const expected = start ? +start[0] : (REACTIVE_WINDOW[t.key]?.[0] ?? t.from);
      expect(t.from, t.key).toBe(expected);
    }
  });
  it('a bad level (daily challenge, unknown) falls back to the basics', () => {
    expect(howToTopics('daily').map(t => t.key)).toEqual(['basics', 'first_miss', 'first_kill']);
    expect(howToTopics(undefined).length).toBe(3);
  });
});

describe('the basics page', () => {
  it('opens the list and shows the two core rules: a matching hit, then every car moves', () => {
    expect(howToTopics(1)[0].key).toBe('basics');
    const ops = DEMO_SCENES.basics.scene.steps.map(s => s[1]);
    expect(ops.indexOf('shot')).toBeLessThan(ops.indexOf('boom'));
    expect(ops.indexOf('boom')).toBeLessThan(ops.indexOf('advance'));
  });
});
