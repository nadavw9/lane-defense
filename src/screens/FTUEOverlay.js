// FTUEOverlay — visual tutorial layers for early levels:
//
//   1. Dim mask — covers inactive lane columns and shooter columns.
//
//   2. Level-specific hints:
//        L1: Animated arrow + hintText (dismisses on first deploy).
//            HUD labels: "TIMER ↑" (left) and "↑ COINS" (right) below the HUD bar,
//            auto-fade after 8 s.
//        L2: Color-match hint banner (auto-fade 8 s).
//            After first kill: combo hint banner shows for 5 s.
//        L3: Area labels "↑ INCOMING CARS" and "↓ YOUR BOMBS" auto-fade 6 s.
//            Plus dim mask (lanes 0-2, cols 0-2 already handled by mask).
//        Other levels with hintText: auto-hiding text banner (8 s).
//
//   3. onFirstDeploy() — hides the L1 arrow and stops the hand demo. (The old "Deals N damage!"
//      tip is gone: every bomb is one hit.)
//   4. onFirstKill() — triggers the L2 combo hint.
//
// update(dt) must be called from the render ticker while the overlay is live.
import { Container, Graphics, Text } from 'pixi.js';
import { uiIcon } from '../renderer/UIIcon.js';
import { bodyText, GOLD } from '../renderer/PremiumUI.js';
import {
  ROAD_TOP_Y, ROAD_BOTTOM_Y,
} from '../renderer/LaneRenderer.js';
import {
  SHOOTER_AREA_Y,
  TOP_RADIUS,
} from '../renderer/ShooterRenderer.js';
import { BAR_Y } from '../renderer/BoosterBar.js';
import { INK, WHITE, toyPanel } from '../renderer/ToyStyle.js';
import { getColumnScreenX, getColumnScreenY, getLaneScreenX } from '../renderer/PositionRegistry.js';

// FTUE hint banner sits just above the booster bar (its documented anchor).
// Derived, not a literal 710 (which silently assumed BAR_Y=752 AND the old
// fixed queue geometry) — the 2026-07-24 geometry-liveness sweep flagged the
// hardcoded value as overlapping the queue's row-2 ball on 3-lane levels.
const BANNER_H = 38;
const FTUE_BANNER_Y = BAR_Y - BANNER_H - 4;

const HUD_H          = 44;
const HINT_AUTO_HIDE = 8;  // seconds for banner auto-hide

// Hand-demo animation phases (L1 drag tutorial)
const HAND_APPEAR = 0.25;
const HAND_DRAG   = 0.80;
const HAND_HOLD   = 0.35;
const HAND_FADE   = 0.25;
const HAND_PAUSE  = 0.15;
const HAND_CYCLE  = HAND_APPEAR + HAND_DRAG + HAND_HOLD + HAND_FADE + HAND_PAUSE;
const HAND_LOOPS  = 3;

export class FTUEOverlay {
  constructor(stage, appW, appH, levelConfig) {
    this._container = new Container();
    stage.addChild(this._container);

    this._appW         = appW;
    this._elapsed      = 0;
    this._levelId      = levelConfig.id;
    this._hintVisible  = !!levelConfig.hintText;
    this._isArrow      = !!levelConfig.showArrow;
    this._ring         = null;
    this._arrowGroup   = null;
    this._arrowBaseY   = 0;
    this._banner       = null;
    this._hudHints     = null;
    this._areaLabels   = null;
    this._comboHint    = null;
    this._comboHintT   = 0;
    this._comboHintOn  = false;
    this._handDemo     = null;

    this._buildDimMask(appW, levelConfig);

    if (levelConfig.showArrow && levelConfig.hintText) {
      if (levelConfig.id === 1) {
        // Replace static arrow with animated hand drag tutorial.
        // Pass counts directly from config — PositionRegistry may not yet be
        // updated to the current level's geometry at construction time.
        this._buildHandDemo(appW, appH, levelConfig.demoColumn ?? null);
      } else {
        this._buildArrowHint(appW, levelConfig.hintText);
      }
      // _buildHUDHints suppressed — TIMER/COINS labels clutter top-down HUD
    } else if (levelConfig.hintText) {
      this._buildBanner(appW, levelConfig.hintText);
    }

    if (levelConfig.showAreaLabels) {
      this._buildAreaLabels(appW);  // L3
    }
  }

  destroy() {
    this._container.destroy({ children: true });
  }

  // Hide/show the whole overlay (used to clear FTUE hints behind end-screens).
  setVisible(v) { this._container.visible = v; }

  // True only while a hint, hand, label or tip is actually drawn. The overlay object lives for the
  // whole level on every 3-lane level, so its mere existence is not "a lesson is on screen": using it
  // that way muted every COMBO toast (POWER SHOT!, FROZEN!, multi-kills...) on every level (14 Dec 2026).
  isShowing() {
    if (!this._container.visible) return false;
    return !!(this._hintVisible
      || (this._handDemo && !this._handDemo.done)
      || this._areaLabels?.visible
      || this._hudHints?.visible
      || this._comboHint);
  }

  // Call after the first deploy.
  onFirstDeploy() {
    // Dismiss arrow hint on L1.
    if (this._isArrow && this._hintVisible) {
      this._hintVisible = false;
      if (this._arrowGroup) this._arrowGroup.visible = false;
      if (this._ring)       this._ring.visible       = false;
    }
    // Stop hand demo on deploy (player got it).
    this._stopHandDemo();
  }

  // SAFETY NET (L1-2): a car was stopped on the line (GameLoop._onSafetyHold). The hand drags the bomb
  // that matches it (columnFn, read per frame) onto its lane. Same lane already shown: keep that loop.
  showHoldHand(columnFn, lane) {
    if (this._handDemo && !this._handDemo.done && this._handDemo.lane === lane) return;
    this._stopHandDemo();
    this._buildHandDemo(this._appW, 0, columnFn, { lane, text: 'Stop the closest car first!' });
  }

  // Call when the player scores their first kill (used by L2 combo hint).
  onFirstKill() {
    if (this._levelId !== 2 || this._comboHintOn) return;
    this._comboHintOn = true;
    this._comboHint   = this._buildComboHint(this._appW);
    this._comboHintT  = 5;
  }

  // Call every render frame.
  update(dt) {
    this._elapsed += dt;

    // ── Arrow hint (L1) ────────────────────────────────────────────────────
    if (this._isArrow && this._hintVisible) {
      if (this._arrowGroup) {
        this._arrowGroup.y     = this._arrowBaseY + Math.sin(this._elapsed * 2.8) * 8;
        this._arrowGroup.alpha = 0.68 + Math.sin(this._elapsed * 2.1) * 0.28;
      }
      if (this._ring) {
        const t     = this._elapsed * 4.2;
        const scale = 1 + Math.sin(t) * 0.14;
        const alpha = 0.42 + Math.sin(t) * 0.38;
        this._ring.clear();
        this._ring.circle(getColumnScreenX(0), getColumnScreenY(), TOP_RADIUS * 1.45 * scale);
        this._ring.stroke({ color: 0xffee44, width: 3.5, alpha });
      }
    }

    // ── Auto-fade banner (non-arrow hints) ────────────────────────────────
    if (!this._isArrow && this._hintVisible && this._banner) {
      if (this._elapsed >= HINT_AUTO_HIDE) {
        this._hintVisible    = false;
        this._banner.visible = false;
      } else {
        const fadeStart = HINT_AUTO_HIDE - 2;
        if (this._elapsed > fadeStart) {
          this._banner.alpha = 1 - (this._elapsed - fadeStart) / 2;
        }
      }
    }

    // ── HUD hints auto-fade (L1) ─────────────────────────────────────────
    if (this._hudHints) {
      if (this._elapsed >= HINT_AUTO_HIDE) {
        this._hudHints.visible = false;
      } else {
        const fadeStart = HINT_AUTO_HIDE - 2;
        if (this._elapsed > fadeStart) {
          this._hudHints.alpha = 1 - (this._elapsed - fadeStart) / 2;
        }
      }
    }

    // ── Area labels auto-fade (L3) ────────────────────────────────────────
    if (this._areaLabels) {
      if (this._elapsed >= 6) {
        this._areaLabels.visible = false;
      } else if (this._elapsed > 4) {
        this._areaLabels.alpha = 1 - (this._elapsed - 4) / 2;
      }
    }

    // ── Hand demo animation (L1) ─────────────────────────────────────────
    if (this._handDemo && !this._handDemo.done) {
      this._handDemo.t += dt;
      const { emoji, trailG, startY, endY, baseScale } = this._handDemo;
      const startX = getColumnScreenX(this._handDemo.demoColumn?.() ?? 0);
      const endX   = getLaneScreenX(this._handDemo.lane ?? 0);
      const cycleT = this._handDemo.t % HAND_CYCLE;

      if (Math.floor(this._handDemo.t / HAND_CYCLE) >= HAND_LOOPS) {
        this._stopHandDemo();
      } else {
        trailG.clear();

        if (cycleT < HAND_APPEAR) {
          const p = cycleT / HAND_APPEAR;
          emoji.x     = startX;
          emoji.y     = startY;
          emoji.alpha = p;
          emoji.scale.set(baseScale);
        } else if (cycleT < HAND_APPEAR + HAND_DRAG) {
          const p     = (cycleT - HAND_APPEAR) / HAND_DRAG;
          const eased = 1 - Math.pow(1 - p, 2);
          emoji.x     = startX + (endX - startX) * eased;
          emoji.y     = startY + (endY - startY) * eased;
          emoji.alpha = 1;
          emoji.scale.set(baseScale);
          trailG.moveTo(startX, startY);
          trailG.lineTo(emoji.x, emoji.y);
          trailG.stroke({ color: 0xffee44, width: 2.5, alpha: 0.40 });
        } else if (cycleT < HAND_APPEAR + HAND_DRAG + HAND_HOLD) {
          const p = (cycleT - HAND_APPEAR - HAND_DRAG) / HAND_HOLD;
          emoji.x = endX;
          emoji.y = endY;
          emoji.alpha = 1;
          emoji.scale.set(baseScale * (1 + Math.sin(p * Math.PI) * 0.12));
        } else if (cycleT < HAND_APPEAR + HAND_DRAG + HAND_HOLD + HAND_FADE) {
          const p = (cycleT - HAND_APPEAR - HAND_DRAG - HAND_HOLD) / HAND_FADE;
          emoji.x     = endX;
          emoji.y     = endY;
          emoji.alpha = 1 - p;
          emoji.scale.set(baseScale);
        } else {
          emoji.alpha = 0;
          emoji.scale.set(baseScale);
        }
      }
    }

    // ── Combo hint timer (L2) ─────────────────────────────────────────────
    if (this._comboHint && this._comboHintT > 0) {
      this._comboHintT -= dt;
      if (this._comboHintT < 1) {
        this._comboHint.alpha = Math.max(0, this._comboHintT);
      }
      if (this._comboHintT <= 0) {
        this._comboHint.destroy({ children: true });
        this._comboHint = null;
      }
    }
  }

  // ── Private ────────────────────────────────────────────────────────────────

  _buildDimMask(_w, _cfg) {
    // The 3D road renders only the active lanes — no inactive lane area to dim.
    // Previously this drew a black trapezoid over inactive PixiJS lane columns,
    // but that overlay covers the 3D scene now that lane count adapts in 3D.
  }

  _buildBanner(w, text) {
    const grp = new Container();
    this._container.addChild(grp);
    this._banner = grp;

    const bg = new Graphics();
    bg.roundRect(20, 0, w - 40, 38, 10);
    bg.fill({ color: 0x000000, alpha: 0.65 });
    bg.roundRect(20, 0, w - 40, 38, 10);
    bg.stroke({ color: 0x44aaff, width: 1.5, alpha: 0.50 });
    grp.addChild(bg);

    const txt = new Text({
      text,
      style: {
        fontSize: 14, fontWeight: 'bold', fill: 0x88ccff, align: 'center',
        wordWrap: true, wordWrapWidth: w - 60,
        dropShadow: { color: 0x000000, blur: 4, distance: 2, alpha: 0.9 },
      },
    });
    txt.anchor.set(0.5, 0.5);
    txt.x = w / 2;
    txt.y = 19;
    grp.addChild(txt);

    grp.y = FTUE_BANNER_Y;
  }

  // Permanently suppressed — was cluttering the top-down HUD with TIMER/COINS labels.
  _buildHUDHints(_w) {}

  // Area labels for L3: "INCOMING CARS" above lanes, "YOUR BOMBS" below.
  _buildAreaLabels(w) {
    const grp = new Container();
    this._container.addChild(grp);
    this._areaLabels = grp;

    const style = {
      fontSize: 14, fontWeight: 'bold', align: 'center',
      dropShadow: { color: 0x000000, blur: 4, distance: 2, alpha: 0.9 },
    };

    const carsLbl = new Text({ text: '↓  INCOMING CARS  ↓', style: { ...style, fill: 0xff8866 } });
    carsLbl.anchor.set(0.5, 0);
    carsLbl.x = w / 2;
    carsLbl.y = ROAD_TOP_Y + 190;   // on the open road, clear of the header band (tips dock there)
    grp.addChild(carsLbl);

    const shootersLbl = new Text({ text: '↑  YOUR BOMBS  ↑', style: { ...style, fill: 0x66aaff } });
    shootersLbl.anchor.set(0.5, 1);
    shootersLbl.x = w / 2;
    shootersLbl.y = SHOOTER_AREA_Y - 4;
    grp.addChild(shootersLbl);
  }

  // Combo explanation banner shown after first kill on L2.
  _buildComboHint(w) {
    const grp = new Container();
    this._container.addChild(grp);

    const bg = new Graphics();
    bg.roundRect(20, 0, w - 40, 50, 10);
    bg.fill({ color: 0x1a0a00, alpha: 0.85 });
    bg.roundRect(20, 0, w - 40, 50, 10);
    bg.stroke({ color: 0xffcc44, width: 1.5, alpha: 0.70 });
    grp.addChild(bg);

    const txt = new Text({
      text: 'COMBO! Chain blasts quickly for bonus coins\nand faster fire speed!',
      style: {
        fontSize: 14, fontWeight: 'bold', fill: 0xffee88, align: 'center',
        wordWrap: true, wordWrapWidth: w - 60,
        dropShadow: { color: 0x000000, blur: 4, distance: 2, alpha: 0.9 },
      },
    });
    txt.anchor.set(0.5, 0.5);
    txt.x = w / 2;
    txt.y = 25;
    grp.addChild(txt);

    // Position just above the HUD bar (centred vertically between HUD and road top)
    grp.y = HUD_H + 4;
    return grp;
  }

  _buildHandDemo(appW, _appH, demoColumn = null, { lane = 0, text = 'Drag bombs to matching cars!' } = {}) {
    // Banner
    const grp = new Container();
    this._container.addChild(grp);

    const txt = bodyText(text, 16, 0xFFFFFF);
    const bw = Math.min(appW - 40, txt.width + 44);
    const bg = new Graphics();
    bg.roundRect((appW - bw) / 2, 0, bw, 38, 19).fill({ color: 0x17143A, alpha: 0.96 }).stroke({ color: GOLD, width: 2.5 });
    grp.addChild(bg);
    txt.x = appW / 2;
    txt.y = 19;
    grp.addChild(txt);
    grp.y = FTUE_BANNER_Y;

    // Transparent full-screen hitbox — any touch aborts the demo
    const hitbox = new Graphics();
    hitbox.rect(0, 0, appW, 900);
    hitbox.fill({ color: 0, alpha: 0 });
    hitbox.interactive = true;
    this._container.addChild(hitbox);
    hitbox.on('pointerdown', () => this._stopHandDemo());

    // Drag trail (drawn at absolute screen coords each frame)
    const trailG = new Graphics();
    this._container.addChild(trailG);

    // Hand icon (anchored bottom-centre to preserve the drag animation)
    const emoji = uiIcon('hand', 48, '👆');
    emoji.anchor.set(0.5, 1.0);
    emoji.alpha = 0;
    this._container.addChild(emoji);

    // X positions are read from PositionRegistry on each frame (see update): at construction
    // the registry may still hold the previous level's geometry.
    const startY = getColumnScreenY() - TOP_RADIUS * 0.5;
    const endY   = ROAD_BOTTOM_Y - 35;
    emoji.y = startY;

    this._handDemo = { grp, emoji, trailG, hitbox, startY, endY, demoColumn, lane, t: 0, done: false, baseScale: emoji.scale.x };
  }

  _stopHandDemo() {
    if (!this._handDemo || this._handDemo.done) return;
    this._handDemo.done = true;
    this._handDemo.grp.destroy({ children: true });
    this._handDemo.emoji.destroy();
    this._handDemo.trailG.destroy();
    this._handDemo.hitbox.destroy();
    this._handDemo = null;
  }

  _buildArrowHint(w, text) {
    const ring = new Graphics();
    this._ring = ring;
    this._container.addChild(ring);

    const grp = new Container();
    this._container.addChild(grp);
    this._arrowGroup = grp;

    grp.x = getColumnScreenX(0);

    const baseY = ROAD_BOTTOM_Y - 80;
    this._arrowBaseY = baseY;
    grp.y = baseY;

    const ag = new Graphics();
    ag.poly([0, -80, -22, -48, 22, -48]);
    ag.fill(0xffee44);
    ag.rect(-5, -48, 10, 48);
    ag.fill(0xffee44);
    grp.addChild(ag);

    const txt = new Text({
      text,
      style: {
        fontSize: 17, fontWeight: 'bold', fill: 0xffffff, align: 'center',
        wordWrap: true, wordWrapWidth: w - 60,
        dropShadow: { color: 0x000000, blur: 4, distance: 2, alpha: 0.9 },
      },
    });
    txt.anchor.set(0.5, 0);
    txt.x = w / 2 - grp.x;
    txt.y = 14;
    grp.addChild(txt);
  }
}

// ── FeatureBanners — once-per-lifetime "first time you meet X" gate ───────────────
// Remembers which named features have already been explained (localStorage, so each
// appears at most once across sessions) and hands the first encounter to `present`,
// which GameApp wires to the centre GuideCard. It draws nothing itself: tips no longer
// pop up at the top of the screen.
//
// Usage:
//   const fb = new FeatureBanners((key, text) => showGuide(key, text));
//   fb.fire('first_miss', 'No damage! Bomb color must match the car color.');
export class FeatureBanners {
  constructor(present) {
    this._present = present;
    try {
      this._seen = new Set(JSON.parse(localStorage.getItem('ftue_banners') ?? '[]'));
    } catch {
      this._seen = new Set();
    }
  }

  has(key)  { return this._seen.has(key); }
  mark(key) { this._seen.add(key); this._persist(); }

  // Explain once per key; no-op if already seen.
  fire(key, text) {
    if (this._seen.has(key)) return;
    this._seen.add(key);
    this._persist();
    this._present(key, text);
  }

  _persist() {
    try { localStorage.setItem('ftue_banners', JSON.stringify([...this._seen])); } catch {}
  }
}
