// HowToPlayOverlay — HOW TO PLAY, opened from the ❓ on the goal bar, the pause menu and Settings.
//
// 2026-12-14 (owner: "yes" to moving How to play): it replays the SAME moving cards the player saw
// the first time each thing arrived (DemoCard + demoScenes), one page per topic, only for what the
// player has reached (howToTopics, from introSchedule: nothing shown before its level). It opens on the
// NEWEST topic reached (the thing most likely to need a second look); back steps to older ones,
// NEXT moves on, GOT IT / X close. Replaces the static picture slides (no art could drift from play).
import { DemoCard } from './DemoCard.js';
import { howToTopics } from './howToTopics.js';

export class HowToPlayOverlay {
  /** level = the highest level the player has reached (progress.unlockedLevel, or the level in play). */
  constructor(stage, appW, appH, { onClose, ticker, level = 1 } = {}) {
    this._stage = stage; this._W = appW; this._H = appH;
    this._onClose = onClose;
    this._ticker = ticker ?? null;
    this._topics = howToTopics(level);
    this._idx = this._topics.length - 1;
    this._card = null;
    this._tick = (t) => this._card?.update(Math.min((t?.deltaMS ?? 16) / 1000, 0.05));
    this._ticker?.add(this._tick);
    this._show(false);
  }

  get index() { return this._idx; }
  get count() { return this._topics.length; }
  get topicKey() { return this._topics[this._idx]?.key ?? null; }

  /** Frame step for callers without a ticker (tests, QA). */
  update(dt) { this._card?.update(dt); }

  go(d) {
    const i = Math.max(0, Math.min(this._topics.length - 1, this._idx + d));
    if (i === this._idx) return;
    this._idx = i;
    this._show(true);
  }

  destroy() {
    this._ticker?.remove(this._tick);
    this._ticker = null;
    this._card?.destroy();
    this._card = null;
  }

  _show(instant) {
    this._card?.destroy();
    const t = this._topics[this._idx];
    this._card = new DemoCard(this._stage, this._W, this._H, t.key, null, {
      ribbon: 'HOW TO PLAY', instant,
      nav: { index: this._idx, count: this._topics.length,
        onPrev: () => this.go(-1), onNext: () => this.go(1), onClose: () => this._onClose?.() },
    });
  }
}
