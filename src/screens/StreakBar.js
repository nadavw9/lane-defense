// StreakBar — the win-streak gift as three steps (2026-12-14, winStreak.js; Royal Match's butler bar,
// Toon Blast's Crown Rush). Shared by the pre-level card, the win screen and the continue panel:
//   step 1: one big bomb   step 2: two big bombs   step 3: two big bombs + a FREEZE
// Filled steps are orange; the step that pays now wears a gold ring. Under each: how many wins.
// fillTo(step) pops the newly reached step (win screen); shatter(done) drops the steps away (a lost
// streak). Call update(dt) every frame while it animates.
import { Container, Graphics, Sprite, Texture, Assets } from 'pixi.js';
import { uiIcon, boosterIcon } from '../renderer/UIIcon.js';
import { bodyText, titleText, GOLD } from '../renderer/PremiumUI.js';
import { INK } from '../renderer/ToyStyle.js';
import { twinBombCanvas } from '../renderer/twinBomb.js';
import { STREAK_STEPS } from '../game/winStreak.js';

const BASE_URL = import.meta.env?.BASE_URL ?? '/';
const ON = 0xFF8A1C, OFF = 0x2A2650, TRACK_OFF = 0x4A4580;
const R = 23;
export const STREAK_BAR_H = 100;

export class StreakBar {
  /** w = width; step = filled steps now (0..3); title shown at the top left. */
  constructor(w, step, { title = 'WIN STREAK' } = {}) {
    this.container = new Container();
    this._w = w;
    this._step = Math.max(0, Math.min(STREAK_STEPS, step | 0));
    this._anims = [];
    this._dead = false;

    const fire = uiIcon('fire', 24, '🔥');
    fire.x = 14; fire.y = 12;
    this.container.addChild(fire);
    const t = titleText(title, 17, GOLD);
    t.anchor.set(0, 0.5); t.x = 30; t.y = 12;
    this.container.addChild(t);

    const ny = 54;
    this._xs = Array.from({ length: STREAK_STEPS }, (_, i) => w * (0.2 + 0.3 * i));
    this._track = new Graphics();
    this.container.addChild(this._track);
    this._nodes = this._xs.map((x, i) => this._node(x, ny, i));
    this._drawTrack();
  }

  get step() { return this._step; }

  _node(x, y, i) {
    const n = new Container();
    n.x = x; n.y = y;
    const ring = new Graphics().circle(0, 0, R + 5).stroke({ color: GOLD, width: 4 });
    const disc = new Graphics();
    n.addChild(ring, disc);
    // The gift of this step: a big bomb, with a x2 badge from step 2 and a FREEZE at step 3.
    const art = new Container();
    n.addChild(art);
    this._bigBomb(art, 40);
    if (i >= 1) {
      const b = new Graphics().circle(14, -13, 10).fill(0xE8453C).stroke({ color: INK, width: 2 });
      const bt = titleText('2', 13);
      bt.x = 14; bt.y = -13;
      n.addChild(b, bt);
    }
    if (i === 2) {
      const fz = boosterIcon('freeze', 22, '❄');
      fz.x = 15; fz.y = 13;
      n.addChild(fz);
    }
    const lab = bodyText(i === 0 ? '1 WIN' : `${i + 1} WINS`, 12, 0xD8D3FF, { outline: false });
    lab.y = R + 14;
    n.addChild(lab);
    this.container.addChild(n);
    const node = { c: n, ring, disc, art };
    this._paint(node, i < this._step, i === this._step - 1);
    return node;
  }

  _paint(node, on, pays) {
    node.disc.clear().circle(0, 0, R).fill(on ? ON : OFF).stroke({ color: INK, width: 3 });
    if (on) node.disc.ellipse(0, -R * 0.45, R * 0.6, R * 0.28).fill({ color: 0xffffff, alpha: 0.25 });
    node.ring.visible = pays;
    node.art.alpha = on ? 1 : 0.45;
  }

  _drawTrack() {
    const g = this._track.clear();
    const y = 54;
    for (let i = 0; i < STREAK_STEPS - 1; i++) {
      const on = i + 1 < this._step;
      g.roundRect(this._xs[i], y - 4, this._xs[i + 1] - this._xs[i], 8, 4).fill(on ? ON : TRACK_OFF).stroke({ color: INK, width: 2 });
    }
  }

  _bigBomb(holder, fit) {
    const path = `${BASE_URL}sprites/designed/powerball-red.png`;
    const put = (tex) => {
      if (this._dead || holder.destroyed) return;
      const canvas = twinBombCanvas(tex?.source?.resource ?? null, 128, 'Red');
      if (!canvas) return;
      const s = new Sprite(Texture.from(canvas));
      s.anchor.set(0.5);
      s.scale.set(fit / 128);
      holder.addChild(s);
    };
    const tex = Assets.get(path);
    if (tex) put(tex); else Assets.load(path).then(put).catch(() => {});
  }

  /** Fill to `step` (0..3). Animated: each newly filled step pops in turn. */
  fillTo(step, { animate = true } = {}) {
    const to = Math.max(0, Math.min(STREAK_STEPS, step | 0));
    const from = this._step;
    this._step = to;
    this._drawTrack();
    this._nodes.forEach((nd, i) => {
      this._paint(nd, i < to, i === to - 1);
      if (animate && i >= from && i < to) this._anims.push({ kind: 'pop', nd, t: -0.25 * (i - from) });
    });
  }

  /** The streak is lost: every step drops and fades, then done(). */
  shatter(done) {
    this._nodes.forEach((nd, i) => this._anims.push({ kind: 'drop', nd, t: -0.06 * i, vx: (i - 1) * 40, rot: (i - 1) * 2 }));
    this._track.alpha = 0;
    this._onShattered = done;
    this._shatterT = 0;
  }

  update(dt) {
    for (const a of this._anims) {
      a.t += dt;
      if (a.t < 0) continue;
      if (a.kind === 'pop') {
        const k = Math.min(1, a.t / 0.35);
        a.nd.c.scale.set(1 + 0.35 * Math.sin(k * Math.PI));
        if (k >= 1) a.done = true;
      } else {
        const k = Math.min(1, a.t / 0.6);
        a.nd.c.y = 54 + 160 * k * k;
        a.nd.c.x += a.vx * dt;
        a.nd.c.rotation = a.rot * k;
        a.nd.c.alpha = 1 - k;
      }
    }
    this._anims = this._anims.filter(a => !a.done);
    if (this._onShattered) {
      this._shatterT += dt;
      if (this._shatterT >= 0.75) { const d = this._onShattered; this._onShattered = null; d(); }
    }
  }

  destroy() {
    this._dead = true;
    this.container.destroy({ children: true });
  }
}
