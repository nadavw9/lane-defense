// guideContent — every explanation the game gives, in one place.
//
// Two kinds:
//   tourSteps(geo)        the level-1 walkthrough, shown once before the first move.
//   stepsFor(key, text, geo)  a first-time card, shown the first moment a mechanic
//                         appears (FeatureBanners.fire routes here). `text` is the
//                         wording at the call site; a key may override it below.
//
// `geo` is supplied by GameApp and returns live screen rects ({x, y, w, h}); targets are
// functions so they are read when the card is shown, never captured early.
//
// Copy rules: short, in the player's words, no numbers about bomb power (every bomb is
// one hit; a car's size is its health).

import { KILLS_PER_BOMB } from '../director/DirectorConfig.js';

export function tourSteps(geo) {
  // Three cards, then play: what wins, what loses, and the one gesture. Top puzzle games teach with
  // the board, not with reading; the rest arrives as moving-picture cards (DemoCard) on the levels
  // that use it. The MOVES LEFT card went with the ruler's number (owner, 2026-10-31: "the number
  // at the side is not understood"): the ruler's dots warm to red by themselves.
  return [
    {
      title: 'THE GOAL',
      text: 'Destroy this many cars on the road to WIN.',
      target: geo.goal,
    },
    {
      title: 'THE RED LINE',
      text: 'A car past this line = you LOSE.',
      target: geo.breach,
    },
    {
      title: 'YOUR BOMBS',
      text: 'Drag a bomb onto a lane. Every shot moves all cars closer.',
      target: geo.bombs,
      hand: 'drag',
      handFrom: () => { const b = geo.bombs(); return { x: b.x + b.w / 2, y: b.y + 14 }; },
      handTo:   () => { const r = geo.road();  return { x: r.x + r.w / 2, y: r.y + r.h - 70 }; },
      cta: "LET'S GO!",
    },
  ];
}

// Titles and, where useful, a pointer at the part of the board the card is about.
export const CARDS = {
  // ── Level-start cards (levels fixed in introSchedule.js) ──
  lane_2:          { title: 'A SECOND LANE', text: 'Two lanes now. Aim each bomb at a car of its color.', target: 'road' },
  lane_3:          { title: 'THREE LANES', text: 'Three lanes. Stop the car nearest the red line first!', target: 'road' },
  // In play on L1, when the first blue car reaches the front (GameApp puts the hand on the blue bomb).
  second_colour:   { title: 'A BLUE CAR!', text: 'A red bomb bounces off it. A bomb only hurts cars of its own color: drag the BLUE one!', target: 'bombs' },
  big_bomb:        { title: 'BIG BOMB', text: 'Drag a bomb onto a bomb of the same color: they become one big bomb.', target: 'bombs' },
  car_swap:        { title: 'SWITCH CARS', text: 'Drag a car onto a car in its row: they switch lanes. One switch a turn. Line up one color: a BIG BOMB can take both!', target: 'road' },
  combo:           { title: 'COMBO!', text: 'Destroy cars quickly, one after another, for bonus coins.', target: 'goal' },
  supercharge:     { title: 'SUPERCHARGE', text: 'Destroy a car 5 shots in a row to charge the bombs in front. Fire one: it hits twice!', target: 'bombs' },
  goal_colour:     { title: 'A COLOR GOAL', text: 'Only cars of this color count toward the goal.', target: 'goal' },
  freeze_booster:  { title: 'NEW BOOSTER: FREEZE', text: '3 free! Tap FREEZE: your next shot moves no cars.', target: 'boosterFreeze' },
  colour_change_booster: { title: 'NEW BOOSTER: COLOR SWAP', text: '3 free! Tap COLOR, tap a car, pick a color. All cars of that color change.', target: 'boosterColor' },
  gift_car:        { title: 'GIFT CARS', text: 'Cars with a bow carry a gift. Destroy one for a free booster!', target: 'road' },
  traffic_light:   { title: 'TRAFFIC LIGHT', text: 'On red, this lane stands still. The number shows the shots left.', target: 'light' },
  convoy:          { title: 'CONVOY', text: 'One lane is all motorbikes. One hit each: clear them fast!', target: 'road' },
  rainbow_bomb:    { title: 'RAINBOW BOMB', text: '3 multi-blast shots in a row earn a RAINBOW bomb. It hits one color in every lane.', target: 'bombs' },

  freeze_earned:   { title: 'FREEZE EARNED!', text: '3+ cars with one bomb earned a FREEZE. Tap it for a free shot.', target: 'boosterFreeze' },
  colour_change_earned: { title: 'COLOR SWAP EARNED!', text: '2 multi-blast shots in a row earned a COLOR SWAP. Tap COLOR to use it.', target: 'boosterColor' },

  // ── In-play moments (only inside their window, see introSchedule.js) ──
  first_kill:      { title: 'FIRST BOOM!',     text: `Destroy ${KILLS_PER_BOMB} cars to earn a BOMB booster.`, target: 'goal' },
  first_combo:     null,   // taught by the L2 COMBO card
  combo_hint_L2:   null,   // folded into combo
  first_miss:      { title: 'WRONG COLOR',    text: 'No damage! A bomb only hurts cars of its own color.' },
  wave_incoming:   { title: 'WAVES!',         text: 'Traffic comes in waves. Keep a FREEZE or a BOMB for the crests!', target: 'road' },
  big_bomb_guide:  { title: 'MAKE IT BIG!',   text: 'Drag one bomb onto the other.', target: 'bombs' },   // hand on the REAL column tops (TutorialOrchestrator), L6
  car_swap_guide:  { title: 'SWITCH THEM!',   text: 'Drag one car onto the other.', target: 'road' },   // hand on the REAL cars (TutorialOrchestrator), L17
  speeder:         { title: 'SPEEDERS',       text: 'A flame car moves two steps a turn. Stop it first!', target: 'road' },
  hp_miss:         null,   // the animated NEW VEHICLE card (L3 car, L5 van) already shows the shrink
  streak_charged:  { title: 'POWER SHOT!',     text: 'Your front bombs are charged. Fire one: it hits twice! The others lose the charge.', target: 'bombs' },
  colorchange_use: null,   // taught by the L9 COLOUR CHANGE card
  plate_break:     { title: 'HEAVY PLATING',   text: 'Two hits of any color strip the plating.' },
  armor_break:     { title: 'ARMOR OFF!',     text: 'Now hit it with its own color.' },
  volatile_surge:  { title: 'VOLATILE!',       text: 'When it blows up, the other lanes lurch forward!' },
  mender_heal:     { title: 'MENDER',          text: 'Menders grow back a size when left alone.' },
  bench_appear:    null,   // the bench has its own spotlight tutorial (L4)
};

export function stepsFor(key, text, geo) {
  const c = CARDS[key];
  if (c === null) return null;                       // intentionally silent
  const title = c?.title ?? (key.startsWith('hint_L') ? 'TIP' : 'HEADS UP');
  const step = { title, text: c?.text ?? text };
  if (c?.target && geo[c.target]) step.target = geo[c.target];
  return [step];
}
