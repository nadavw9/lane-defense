// DragDrop — core interaction layer.
//
// State machine: IDLE → DRAGGING → FLYING (valid drop) | SNAPPING (invalid)
//
// Two drag sources:
//   • Column top  — drag UP to a lane (deploy) or DOWN to bench (store)
//   • Bench slot  — drag UP to a lane (deploy from bench)
//
// Color-match enforcement:
//   • Dropping a shooter on a lane with a mismatched front car — or no car at
//     all — is REJECTED (the bomb bounces back, the queue does not advance)
//   • A legal drop anywhere in the lane counts: from the road top to the bottom of the
//     hazard stripe (projection.laneDropBottomY). A drop while the previous shot is still
//     in flight is PENDING: the ghost waits at the release point and fires the moment the
//     lane is free (PENDING_MAX), or bounces if the front car changed colour meanwhile.
//
// Lane highlights during drag:
//   • GREEN  — color matches the front car (valid drop)
//   • RED    — color mismatch OR empty lane (drop will be rejected)
//
// Bench highlights during drag from column:
//   • BLUE ring on the hovered empty bench slot
import { Graphics, Container, Text, Sprite, Texture, Assets } from 'pixi.js';
import { pixiTwinTexture } from '../renderer/twinBomb.js';
import { canTarget } from '../director/TrafficRules.js';
import { canMerge, mergeInto } from '../game/mergeBomb.js';
import {
  ROAD_TOP_Y, ROAD_BOTTOM_Y, frontRowTapMargin,
  ROAD_TOP_X, ROAD_TOP_W, ROAD_BOTTOM_W,
  LANE_COUNT,
} from '../renderer/LaneRenderer.js';
import { posToScreenY } from '../renderer/roadGeometry.js';
import {
  COL_W, COL_COUNT, TOP_RADIUS, TOP_Y,
  SHOOTER_AREA_Y, SHOOTER_AREA_H,
} from '../renderer/ShooterRenderer.js';
import {
  getLaneScreenX, getLaneFromScreenX, getLaneScreenBounds, getTopLaneScreenBounds,
  getColumnScreenX, getColScreenW,
  getActiveLaneCount, getActiveColCount, screenToWorldXZ,
} from '../renderer/PositionRegistry.js';
import { benchY, benchSlotH, bombUrl } from '../renderer/BenchRenderer.js';
import { bombSlotScreenY, PX_PER_WU, BOMB_R, laneDropBottomY } from '../renderer3d/projection.js';

// Re-export color map so we can use it without a circular dep on ShooterRenderer.
const COLOR_MAP = {
  Red:    0xFF3D3D,
  Blue:   0x2F8CFF,
  Green:  0x2FCC55,
  Yellow: 0xFFD42A,
  Purple: 0xA35CFF,
  Orange: 0xFF8A1C,
};

const HIT_RADIUS      = TOP_RADIUS + 14;

// Queue/bench zone boundary — the midpoint of the visual gap between the
// row-2 ball's bottom edge and the bench tray's top edge (tray rect starts at
// benchY() - 4, see BenchRenderer.update). Above it, drops belong to the queue
// (reorder); at or below it, to the bench. Without this cut the row-2
// slot's circular HIT_RADIUS (48px) reached into the visible tray, and since
// reorder resolves before bench in onPointerUp, releases in the upper tray
// became SILENT reorders — fatal for L10 "The Bench Test", whose designed
// solution is benching (2026-07-16 playtest).
//
// FUNCTION, not a module-level const (2026-07-24 geometry-liveness sweep):
// bombSlotScreenY/PX_PER_WU/BOMB_R and benchY() are all lane-count-keyed and
// mutable since 63092fd. Frozen at import (band-540 values ≈692), it sat ABOVE
// the live boundary (≈705) on 3-lane levels, so drops on row-2's lower half
// misrouted to the bench — the exact inverse of the bug this boundary exists
// to prevent.
export function queueBenchBoundaryY() {
  return ((bombSlotScreenY(2) + PX_PER_WU * BOMB_R) + (benchY() - 4)) / 2;
}
const HIGHLIGHT_GREEN = 0x44ff88;
const HIGHLIGHT_RED   = 0xff4444;
const HIGHLIGHT_ALPHA = 0.28;

const FLY_DURATION  = 0.10;
const SNAP_DURATION = 0.15;
// A drop made while the previous shot is still in flight waits this long for the lane to free up.
const PENDING_MAX   = 0.8;

// Ghost wobble: ±3° on a ~0.2 s period
const WOBBLE_AMP   = Math.PI / 60;   // 3 degrees
const WOBBLE_SPEED = 5.0;

// Spark animation redraw interval (ms)
const SPARK_INTERVAL_MS = 80;

function easeOut(t) {
  return 1 - Math.pow(1 - Math.min(t, 1), 3);
}

// ── Canvas helpers ─────────────────────────────────────────────────────────────
function _canvasRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y,     x + w, y + r,     r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x,     y + h, x, y + h - r,     r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y,         x + r, y,          r);
  ctx.closePath();
}

// Draw 8-pointed rotating spark rays using PIXI Graphics.
function _drawSpark(g, x, y, angle, size) {
  g.clear();
  for (let i = 0; i < 8; i++) {
    const a   = angle + (i / 8) * Math.PI * 2;
    const len = (i % 2 === 0) ? size : size * 0.55;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
  }
  g.stroke({ color: 0xffee44, width: 2.5 });
  g.circle(x, y, size * 0.35);
  g.fill({ color: 0xff8800 });
}

// Rainbow spark colors (cycles through the spectrum for color-bomb drag)
const _RAINBOW_SPARK = [0xff0033, 0xff8800, 0xffee00, 0x00dd44, 0x0099ff, 0xcc33ff];
// Draw 12-point rainbow spark burst for the color-bomb drag ghost
function _drawRainbowSpark(g, x, y, angle, size, colorIdx) {
  g.clear();
  for (let i = 0; i < 12; i++) {
    const a   = angle + (i / 12) * Math.PI * 2;
    const len = (i % 2 === 0) ? size * 1.6 : size * 0.9;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
  }
  g.stroke({ color: _RAINBOW_SPARK[colorIdx % _RAINBOW_SPARK.length], width: 3.2 });
  g.circle(x, y, size * 0.50);
  g.fill({ color: _RAINBOW_SPARK[(colorIdx + 2) % _RAINBOW_SPARK.length] });
}

export class DragDrop {
  // Ghost bomb textures, keyed by colour|damage|isColorBomb. Static: the artwork
  // is identical across DragDrop instances and across levels, so a level restart
  // must not re-pay the rasterise + upload. Bounded (~6 colours x a few damages).
  static _ghostTexCache = new Map();

  // columns        — Column[] (live reference from GameState)
  // lanes          — Lane[]   (live reference from GameState, for color-match checks)
  // benchStorage   — BenchStorage
  // shooterRenderer, benchRenderer — for visual coordination during drag
  // callbacks:
  //   onDeploy(colIdx, laneIdx)
  //   onDeployFromBench(shooter, laneIdx)
  //   onBenchStore(colIdx)
  //   onColorMismatch()
  //   onBenchFull()
  //   onLaneHover(laneIdx, colorHex)  — 3D road lane glow
  //   onLaneClear()                   — remove 3D road lane glow
  // boosterState       — optional
  // firingSlots        — optional live ref to gs.firingSlots
  constructor(
    layerManager,
    columns,
    lanes,
    benchStorage,
    shooterRenderer,
    benchRenderer,
    { onDeploy, onDeployFromBench, onBenchStore, onColorMismatch, onBenchFull, onBombPlaced,
      onLaneHover, onLaneClear, getColorBombArmed, onColumnPickup, onColorChangeTap,
      isShotInFlight, onSwap, getSwappable, canSwapNow, onSwapDrag, onSwapRefused,
      onMerge, isMergeEnabled, canMergeNow } = {},
    boosterState = null,
    _unused = null,
    firingSlots = null,
  ) {
    this._dragLayer       = layerManager.get('dragLayer');
    this._laneLayer       = layerManager.get('laneLayer');
    this._columns         = columns;
    this._lanes           = lanes;
    this._benchStorage    = benchStorage;
    this._shooterRenderer = shooterRenderer;
    this._benchRenderer   = benchRenderer;
    this._boosterState    = boosterState;

    this._onDeploy          = onDeploy          ?? (() => {});
    this._onDeployFromBench = onDeployFromBench  ?? (() => {});
    this._onBenchStore      = onBenchStore       ?? (() => {});
    this._onColorMismatch   = onColorMismatch    ?? (() => {});
    this._onBenchFull       = onBenchFull        ?? (() => {});
    this._onBombPlaced      = onBombPlaced       ?? (() => {});
    this._onColorChangeTap  = onColorChangeTap   ?? (() => {});
    this._onLaneHover       = onLaneHover        ?? (() => {});
    this._onLaneClear       = onLaneClear        ?? (() => {});
        this._getColorBombArmed = getColorBombArmed  ?? null;
    // Returns true to INTERCEPT a column-top pickup (e.g. show a modal tutorial
    // card first) — the drag does not start in that case.
    this._onColumnPickup    = onColumnPickup     ?? (() => false);

    this._firingSlots = firingSlots;
    // GameLoop also refuses a deploy while a shot waits out its hit-stop (firingSlots is
    // already clear then), so the input guard must ask the loop, not just the slots.
    this._isShotInFlight = isShotInFlight ?? (() => false);
    // CAR SWAP (swap.js, 2026-11-29): a drag from a car onto a car in the same row, any lane.
    // getSwappable() -> legal swaps right now, the turn's budget aside (empty before L6);
    // canSwapNow() -> false when this turn's swap is spent; onSwap(laneA, carA, laneB, carB) ->
    // true when the loop made it; onSwapDrag({ from, to, pointer } | null) moves the
    // held car (Car3D.setSwapHold); onSwapRefused(hit) -> a car touched with the swap spent (it shakes).
    this._getSwappable  = getSwappable  ?? (() => []);
    this._canSwapNow    = canSwapNow    ?? (() => true);
    this._onSwap        = onSwap        ?? (() => false);
    this._onSwapDrag    = onSwapDrag    ?? (() => {});
    this._onSwapRefused = onSwapRefused ?? (() => {});
    this._swapFrom = null; this._swapTo = null;
    // BIG BOMB BY MERGING (mergeBomb.js, 2026-12-07): a release over a same-colour plain bomb merges.
    // isMergeEnabled() -> the level has merging (from L6); canMergeNow() -> no shot in flight and the
    // level is not over; onMerge({ source, target, sourceKind, sourceIdx, targetKind, targetIdx }) fires
    // after the source is used up and the target made big.
    this._onMerge       = onMerge       ?? (() => {});
    this._isMergeEnabled = isMergeEnabled ?? (() => false);
    this._canMergeNow   = canMergeNow   ?? (() => false);
    this._benchReturnEnabled = false;   // L5+ bench-return gate
    // Board depth for the current level — drives the BOMB-booster front-row tap
    // margin (frontRowTapMargin), which is half a ROW interval and therefore
    // depends on how many rows the board has. Set per level by GameApp
    // (setGridRows), same pattern as setBenchReturnEnabled. Defaults to the 16-row
    // standard so any un-set path behaves exactly as before.
    this._gridRows = 16;

    // ── State ──────────────────────────────────────────────────────────────
    this._state         = 'idle';
    this._dragSource    = 'column';
    this._dragSourceIdx = -1;
    this._dragSourceRow = -1;   // queue slot row (0=top, 1=second, 2=third)
    this._dragShooter   = null;
    this._ghost         = null;

    this._offsetX = 0;
    this._offsetY = 0;

    this._animT        = 0;
    this._animDuration = 0;
    this._animFromX    = 0;
    this._animFromY    = 0;
    this._animToX      = 0;
    this._animToY      = 0;
    this._animOnDone   = null;

    // Ghost wobble elapsed
    this._ghostElapsed  = 0;
    // Spark setInterval handle
    this._sparkInterval = null;

    // Lane highlights
    this._highlights = [];
    for (let i = 0; i < LANE_COUNT; i++) {
      const g = new Graphics();
      g.visible = false;
      this._laneLayer.addChild(g);
      this._highlights.push(g);
    }

    this.uiOverlayActive = false;
    // When true, all pointer input is ignored (a modal card — e.g. an onboarding
    // hint or the car-intro card — is up). The card dismisses via its own Pixi
    // events, which are independent of this DOM-driven input path.
    this.inputBlocked = false;
    // Booster taps (BOMB / COLOR CHANGE) only count below this screen Y: the
    // header band (goal plaque + round buttons) sits over the top of the road,
    // and a tap on its pause button used to fire an armed bomb. Set by GameApp.
    this.minBoardTapY = 0;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  setBenchReturnEnabled(enabled) {
    this._benchReturnEnabled = !!enabled;
  }

  // Board depth for the current level — see this._gridRows in the constructor.
  setGridRows(gridRows) {
    this._gridRows = gridRows ?? 16;
  }

  // ── Called by InputManager ─────────────────────────────────────────────────

  onPointerDown(x, y) {
    if (this.inputBlocked) return;   // a modal card is up
    if (this._state !== 'idle') return;

    if (this._boosterState?.bombMode) {
      // Extend the lower bound half a row past the breach line so the frontmost
      // row (its cars sit ON ROAD_BOTTOM_Y) is fully tappable; onBombPlaced clamps.
      if (y >= Math.max(ROAD_TOP_Y, this.minBoardTapY) && y <= ROAD_BOTTOM_Y + frontRowTapMargin(this._gridRows)) {
        // The BOMB clears the tapped car's LANE, so the lane is the payload; x,y
        // still travel through for the tapped row (the blast's travel target).
        //
        // CLAMP Y FOR THE LANE LOOKUP (2026-08-02). The band above deliberately
        // extends frontRowTapMargin BELOW ROAD_BOTTOM_Y so the frontmost row is
        // fully tappable — but _hitTestLane returns -1 for exactly that region, so
        // every tap in the margin resolved to "no lane" and the bomb did nothing
        // (charge refunded, no feedback). The dead zone sat directly over the most
        // urgent cars, and the rows-8 pilot more than doubled it: 14px at gridRows
        // 16 -> 31px at gridRows 8. Lane is chosen by X (nearest lane centre), so
        // clamping Y into the road costs nothing and makes the margin work as
        // intended. GEOMETRY_MECHANICS_BATCH #2 (bomb hit-testing precision).
        this._onBombPlaced(x, y, this._hitTestLane(x, Math.min(y, ROAD_BOTTOM_Y)));
      }
      return;
    }

    // COLOR CHANGE (FIX 4B): first tap selects a car by lane; GameApp resolves the
    // car's colour and shows the colour picker for the second tap.
    if (this._boosterState?.colorChangeMode && this._boosterState.colorChangeFromColor == null) {
      if (y >= Math.max(ROAD_TOP_Y, this.minBoardTapY) && y <= ROAD_BOTTOM_Y) {
        const lane = this._hitTestLane(x, y);
        if (lane >= 0) this._onColorChangeTap(lane, x, y);
      }
      return;
    }

    // SWAP drag: a finger on a car that has a car to trade with in its row. Cars live above the
    // bombs, so this never steals a bomb pickup. Free action, one per turn, not during a shot.
    if (!this._isShotInFlight()) {
      const hit = this._hitTestCar(x, y);
      if (hit && this._swapPartnersOf(hit.car).length) {
        if (!this._canSwapNow()) { this._onSwapRefused(hit); return; }
        this._state = 'swapping';
        this._swapFrom = hit; this._swapTo = null;
        this._onSwapDrag({ from: hit, to: null, pointer: { x, y } });
        return;
      }
    }

    // Only the TOP bomb of a column can be picked up: the queue cannot be reordered.
    const nearest = this._hitTestQueueSlot(x, y);

    const col = nearest ? nearest.col : this._hitTestColumn(x, y);

    if (col !== -1 && this._columns[col].top()) {
      const shooter = this._columns[col].top();
      // A hint card may intercept the first pickup (shown before the drag).
      if (this._onColumnPickup(shooter)) return;
      this._startDrag('column', col, 0, shooter, x, y, x, y);
      return;
    }

    const slot = this._benchRenderer?.hitTestSlot(x, y) ?? -1;
    if (slot !== -1 && this._benchStorage?.getSlot(slot)) {
      const shooter = this._benchStorage.getSlot(slot);
      const { x: cx, y: cy } = this._benchRenderer.getSlotCenter(slot);
      this._startDrag('bench', slot, -1, shooter, cx, cy, x, y);
    }
  }

  onPointerMove(x, y) {
    if (this.inputBlocked) return;
    if (this._state === 'swapping') {
      const hit = this._hitTestCar(x, y);
      const to = hit && hit.car !== this._swapFrom.car
        && this._swapPartnersOf(this._swapFrom.car).some(p => p.car === hit.car) ? hit : null;
      this._swapTo = to;
      this._onSwapDrag({ from: this._swapFrom, to, pointer: { x, y } });
      return;
    }
    if (this._state !== 'dragging') return;
    this._ghost.x = x + this._offsetX;
    this._ghost.y = y + this._offsetY;
    // Over the bench tray the held bomb shrinks so the glowing slot under it stays visible
    // (the full-size ghost and its halo are wider than a slot and hid the target entirely).
    const overBench = this._dragSource === 'column' && this._dragSourceRow === 0 && this._hitTestBenchArea(x, y);
    const target = overBench ? 0.5 : 1.12;
    this._ghost.scale.set(this._ghost.scale.x + (target - this._ghost.scale.x) * 0.4);
    this._updateHighlights(x, y);
  }

  // True while a queue/bench bomb is being held.
  isDragging() { return this._state === 'dragging'; }

  // The touch was CANCELLED by the system (notification shade, palm rejection, a
  // system gesture) — it is not a release. Visual-only snap-back, no state writes.
  cancel() {
    if (this._state === 'swapping') { this._endSwapDrag(); return; }
    if (this._state !== 'dragging') return;
    this._clearHighlights();
    this._benchRenderer?.setHighlight(-1);
    this._snapBack();
  }

  onPointerUp(x, y) {
    if (this._state === 'swapping') {
      // Release over a car it can trade with swaps them; anywhere else (or blocked mid-drag) nothing.
      const to = this.inputBlocked ? null : this._swapTo;
      const from = this._swapFrom;
      this._endSwapDrag();
      if (to) this._onSwap(from.lane, from.car, to.lane, to.car);
      return;
    }
    if (this.inputBlocked) {
      // Input got blocked MID-DRAG (a modal/sequence started while holding).
      // The release must still RESOLVE the drag — swallowing it leaves a zombie:
      // _state stuck 'dragging', ghost orphaned, draggingColumn render-marker
      // leaked (the column top never renders),
      // and the NEXT tap resolves the stale drag against a changed board.
      // Safe resolution: visual-only snap-back (no state writes).
      if (this._state === 'dragging') {
        this._clearHighlights();
        this._benchRenderer?.setHighlight(-1);
        this._snapBack();
      }
      return;
    }
    if (this._state !== 'dragging') return;
    this._clearHighlights();
    this._benchRenderer?.setHighlight(-1);

    // Merge first: a release over a same-colour bomb merges, before the bench store, the bench
    // return and the lane drop (a colour match is the only way those targets can be hit).
    if (this._tryMerge(x, y)) return;

    // A release on the ROAD is a lane drop. The queue-slot hit circles (48px) reach up
    // into the front row, so without this a drop on the front car read as "drop on my
    // own slot 0" and snapped back, or returned a bench bomb to the queue.
    const onRoad = y >= ROAD_TOP_Y && y <= laneDropBottomY();

    // ── Top bomb only: drag top to bench ────────────────────────────────────
    if (this._dragSource === 'column' && this._dragSourceRow === 0 && this._hitTestBenchArea(x, y)) {
      this._handleBenchDrop(x);
      return;
    }

    // ── Bench → Queue return (L5+): drag bench bomb to a queue column ────────
    if (!onRoad && this._dragSource === 'bench' && this._benchReturnEnabled) {
      const queueHit = this._hitTestQueueSlot(x, y);
      if (queueHit !== null) {
        const { col: tCol } = queueHit;
        this._handleBenchToQueueReturn(this._dragSourceIdx, tCol);
        return;
      }
    }

    const laneIdx = this._hitTestLane(x, y);
    if (laneIdx !== -1) {
      // Only the top bomb (row 0) can fire to a lane
      if (this._dragSource === 'column' && this._dragSourceRow !== 0) {
        this._snapBack();
        return;
      }
      if (!this._checkColorMatch(laneIdx)) {
        this._onColorMismatch();
        this._snapBack();
        return;
      }
      if (this._deployWouldBeRefused(laneIdx)) {
        // The previous shot is still in flight (a few hundred ms). The drop WAITS at the
        // release point and fires the instant the lane is free (2026-10-30, owner: "the bomb
        // is not always sent"); it used to snap back silently.
        this._pending = { laneIdx, t: 0 };
        this._state   = 'pending';
        this._showLaneHighlight(laneIdx, HIGHLIGHT_GREEN);
        return;
      }
      this._handleLaneDrop(laneIdx);
    } else {
      this._snapBack();
    }
  }

  update(dt) {

    // Wobble ghost during active drag
    if (this._ghost && this._state === 'dragging') {
      this._ghostElapsed += dt;
      this._ghost.rotation = Math.sin(this._ghostElapsed * WOBBLE_SPEED) * WOBBLE_AMP;
    }

    if (this._state === 'pending') { this._updatePending(dt); return; }
    if (this._state !== 'flying' && this._state !== 'snapping') return;

    this._animT += dt / this._animDuration;
    const t = easeOut(this._animT);

    if (this._ghost) {
      this._ghost.x = this._animFromX + (this._animToX - this._animFromX) * t;
      this._ghost.y = this._animFromY + (this._animToY - this._animFromY) * t;
    }

    if (this._animT >= 1) {
      this._animOnDone?.();
      this._state = 'idle';
    }
  }

  // ── Private ────────────────────────────────────────────────────────────────

  // A pending drop: fire when the lane frees up, bounce if the board changed under it, give up
  // after PENDING_MAX. Never fires into a paused game (a modal blocks input).
  _updatePending(dt) {
    const p = this._pending;
    p.t += dt;
    if (this.inputBlocked || p.t > PENDING_MAX) { this._resolvePending('cancel'); return; }
    if (this._deployWouldBeRefused(p.laneIdx)) return;
    this._resolvePending(this._checkColorMatch(p.laneIdx) ? 'fire' : 'mismatch');
  }

  _resolvePending(outcome) {
    const { laneIdx } = this._pending;
    this._pending = null;
    this._state   = 'dragging';   // the drop handlers below expect a live drag
    this._clearHighlights();
    if (outcome === 'fire') { this._handleLaneDrop(laneIdx); return; }
    if (outcome === 'mismatch') this._onColorMismatch();
    this._snapBack();
  }

  _startDrag(source, sourceIdx, sourceRow, shooter, cx, cy, px, py) {
    this._dragSource    = source;
    this._dragSourceIdx = sourceIdx;
    this._dragSourceRow = sourceRow;
    this._dragShooter   = shooter;
    this._offsetX       = cx - px;
    this._offsetY       = cy - py;
    this._state         = 'dragging';
    this._ghostElapsed  = 0;

    if (source === 'column') {
      this._shooterRenderer.draggingColumn = sourceIdx;
    } else if (source === 'bench') {
      if (this._benchRenderer) this._benchRenderer.draggingSlot = sourceIdx;
    }

    // Rainbow ghost is driven by the dragged shooter itself now (the color bomb
    // is a real queue item, not a global armed state).
    // NOT the rainbow "★ALL" ghost.
    const isCB = shooter?.isColorBomb === true;
    this._ghost = this._createGhost(shooter, px + this._offsetX, py + this._offsetY, isCB);
    this._ghost.scale.set(1.12);  // lifted-off feel during drag
  }

  // WILL THE GameLoop ENTRY POINT FOR THIS DRAG REFUSE THE DEPLOY? (2026-08-08)
  //
  // This guard used to ask only `firingSlots[laneIdx]` — whether the TARGET lane
  // was busy. GameLoop.deploy() additionally refuses while ANY lane has a shot in
  // flight (the turn-based rule). So a drop into a DIFFERENT lane during a shot
  // passed this check, `_handleLaneDrop` ran the full fly-into-the-lane animation
  // and destroyed the ghost, and only THEN did GameLoop silently refuse with a bare
  // `return`. The player saw a launch that never happened and found the bomb still
  // sitting in the queue — reported as "I can't put another one next to him",
  // "next to" being exactly the adjacent-lane case this missed.
  //
  // The turn-based rule itself is correct and unchanged. What was wrong was the
  // input layer disagreeing with it, so this mirrors GameLoop's condition instead.
  //
  // It is deliberately SOURCE-DEPENDENT, because the two entry points genuinely
  // differ and a blanket global check would silently make bench drops stricter:
  //   deploy()          → refuses if ANY lane is in flight, or the target is busy
  //   deployFromBench() → refuses only if the TARGET lane is busy
  // Predicates are written to match GameLoop's character-for-character.
  // tests/deploy-guard-parity.test.js asserts the two never drift apart again.
  _deployWouldBeRefused(laneIdx) {
    const slots = this._firingSlots ?? [];
    if (slots[laneIdx]) return true;
    if (this._isShotInFlight()) return true;               // hit-stop: shot pending, slots clear
    return Object.values(slots).some((s) => s !== null);   // turn-based: queue AND bench
  }

  _handleLaneDrop(laneIdx) {
    // The bomb's travel starts where the player released it — the ghost's current
    // screen position, mapped to the road plane in world space.
    const release = this._ghost ? screenToWorldXZ(this._ghost.x, this._ghost.y) : null;
    if (this._dragSource === 'column') {
      if (this._onDeploy(this._dragSourceIdx, laneIdx, release, this._dragShooter) === false) {
        this._snapBack();
        return;
      }
      this._shooterRenderer.draggingColumn = -1;
    } else {
      // Peek, fire, and only THEN take: taking first deleted the bomb whenever the loop
      // refused the shot (the return value was ignored).
      const shooter = this._benchStorage.getSlot(this._dragSourceIdx);
      if (this._benchRenderer) this._benchRenderer.draggingSlot = -1;
      if (this._onDeployFromBench(shooter, laneIdx, release) === false) {
        this._snapBack();
        return;
      }
      this._benchStorage.take(this._dragSourceIdx);
    }
    const targetX = getLaneScreenX(laneIdx);
    const targetY = ROAD_BOTTOM_Y;
    if (this._ghost) this._ghost.scale.set(1.0);
    this._startAnim(
      this._ghost.x, this._ghost.y, targetX, targetY,
      FLY_DURATION, () => this._destroyGhost(),
    );
    this._state = 'flying';
  }

  // The empty bench slot nearest the finger (by x), or -1 when the bench is full. Hover glow and
  // the actual drop both ask this, so the slot that glows is the slot the bomb lands in.
  _benchTargetSlot(x) {
    if (!this._benchStorage || !this._benchRenderer) return -1;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < this._benchStorage.size; i++) {
      if (this._benchStorage.getSlot(i)) continue;
      const d = Math.abs(this._benchRenderer.getSlotCenter(i).x - x);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  _handleBenchDrop(dropX) {
    // Bench store (column→bench). NOT gated by the free queue action any more (owner,
    // 2026-10-31: "only two bombs go into the slots" — the second store in a turn used to snap
    // back with no explanation). The bench's only limit is its four slots. A store does not use
    // up the turn's bench→queue RETURN either (owner, 2026-11-12): the return alone is one per
    // turn (no endless shuffling).
    if (!this._benchStorage || !this._benchRenderer) {
      this._snapBack();
      return;
    }
    if (this._benchStorage.isFull) {
      this._onBenchFull();
      this._snapBack();
      return;
    }
    const col     = this._columns[this._dragSourceIdx];
    const shooter = col.top();
    // The column top can change while a drag is held (an earned rainbow).
    // Storing live top() then destroys the bomb the player was holding.
    if (!shooter || shooter !== this._dragShooter) {
      this._snapBack();
      return;
    }
    col.consume();
    const slotIdx = this._benchStorage.store(shooter, this._benchTargetSlot(dropX));
    this._shooterRenderer.draggingColumn = -1;
    this._onBenchStore(this._dragSourceIdx);
    const { x: tx, y: ty } = this._benchRenderer.getSlotCenter(slotIdx);
    this._startAnim(
      this._ghost.x, this._ghost.y, tx, ty,
      FLY_DURATION, () => this._destroyGhost(),
    );
    this._state = 'flying';
  }

  _handleBenchToQueueReturn(benchSlotIdx, targetColIdx) {
    // Queue action: bench→queue return. Gate by free action flag.
    if (this._boosterState?.queueActionUsed) {
      this._snapBack();
      return;
    }

    const targetColumn = this._columns[targetColIdx];

    // Check if target column is full (3 bombs max)
    if (targetColumn.shooters.length >= 3) {
      // Column is full — reject the drop, snap back
      this._snapBack();
      return;
    }

    // Valid drop: take from bench and push to the bottom of the target column
    const shooter = this._benchStorage.take(benchSlotIdx);
    if (!shooter) {
      this._snapBack();
      return;
    }

    targetColumn.pushBottom(shooter);
    if (this._benchRenderer) this._benchRenderer.draggingSlot = -1;

    // Fly the ghost to the bottom of the target column
    const { x: tx, y: ty } = this._shooterRenderer.getQueueSlotCenter(targetColIdx, targetColumn.shooters.length - 1);
    if (this._ghost) this._ghost.scale.set(1.0);
    this._startAnim(
      this._ghost.x, this._ghost.y, tx, ty,
      FLY_DURATION, () => this._destroyGhost(),
    );
    this._state = 'flying';
    // Consume the free queue action.
    if (this._boosterState) this._boosterState.queueActionUsed = true;
  }

  // ── Merge (BIG BOMB, mergeBomb.js) ─────────────────────────────────────────
  // The column top or occupied bench slot under (x, y) that the held bomb can merge with, or null.
  // A column target is a column's TOP (not the held column). A bench target is an occupied slot
  // (not the held one). Only a held column TOP or a bench bomb merges.
  _mergeTargetAt(x, y) {
    const held = this._dragShooter;
    if (!held) return null;
    if (this._dragSource === 'column' && this._dragSourceRow !== 0) return null;
    const col = this._hitTestColumn(x, y);
    if (col !== -1 && !(this._dragSource === 'column' && col === this._dragSourceIdx)) {
      const shooter = this._columns[col]?.top() ?? null;
      if (shooter && canMerge(held, shooter)) return { kind: 'column', idx: col, shooter };
    }
    if (this._hitTestBenchArea(x, y)) {
      const slot = this._benchRenderer?.hitTestSlot(x, y) ?? -1;
      if (slot !== -1 && !(this._dragSource === 'bench' && slot === this._dragSourceIdx)) {
        const shooter = this._benchStorage?.getSlot(slot) ?? null;
        if (shooter && canMerge(held, shooter)) return { kind: 'bench', idx: slot, shooter };
      }
    }
    return null;
  }

  // Performs a merge release at (x, y). Returns true when the release was a merge (or a refused
  // merge that snapped back), false when it is not a merge target at all (the drop goes on as before).
  _tryMerge(x, y) {
    if (!this._isMergeEnabled() || !this._canMergeNow()) return false;
    const target = this._mergeTargetAt(x, y);
    if (!target) return false;
    const source = this._dragShooter;
    // The held bomb must still be where it was picked up (the column's top, or its bench slot).
    const heldOk = this._dragSource === 'column'
      ? this._columns[this._dragSourceIdx]?.top() === source
      : this._benchStorage?.getSlot(this._dragSourceIdx) === source;
    if (!heldOk) { this._snapBack(); return true; }

    const sourceKind = this._dragSource, sourceIdx = this._dragSourceIdx;
    if (sourceKind === 'column') this._columns[sourceIdx].consume();
    else this._benchStorage.take(sourceIdx);
    mergeInto(target.shooter, source);
    this._shooterRenderer.draggingColumn = -1;
    if (this._benchRenderer) this._benchRenderer.draggingSlot = -1;

    const { x: tx, y: ty } = target.kind === 'column'
      ? this._shooterRenderer.getQueueSlotCenter(target.idx, 0)
      : this._benchRenderer.getSlotCenter(target.idx);
    if (this._ghost) this._ghost.scale.set(1.0);
    this._startAnim(this._ghost.x, this._ghost.y, tx, ty, FLY_DURATION, () => this._destroyGhost());
    this._state = 'flying';
    this._onMerge({ source, target: target.shooter, sourceKind, sourceIdx,
      targetKind: target.kind, targetIdx: target.idx });
    return true;
  }

  _snapBack() {
    let cx, cy;
    if (this._dragSource === 'column') {
      ({ x: cx, y: cy } = this._shooterRenderer.getQueueSlotCenter(this._dragSourceIdx, this._dragSourceRow));
      this._shooterRenderer.draggingColumn = -1;
    } else {
      ({ x: cx, y: cy } = this._benchRenderer.getSlotCenter(this._dragSourceIdx));
      if (this._benchRenderer) this._benchRenderer.draggingSlot = -1;
    }
    if (this._ghost) this._ghost.scale.set(1.0);
    this._startAnim(
      this._ghost.x, this._ghost.y, cx, cy,
      SNAP_DURATION, () => this._destroyGhost(),
    );
    this._state = 'snapping';
  }

  _updateHighlights(x, y) {
    this._clearHighlights();
    this._benchRenderer?.setHighlight(-1);

    // The bomb under the finger glows when a release there would merge (the bomb is held).
    const mergeHover = this._isMergeEnabled() && this._canMergeNow() ? this._mergeTargetAt(x, y) : null;
    if (mergeHover) {
      if (mergeHover.kind === 'bench') this._benchRenderer?.setHighlight(mergeHover.idx, true);
      else this._shooterRenderer?.setReorderTarget(mergeHover.idx, 0, true);
      return;
    }

    // Over the bench tray: glow the slot the bomb will land in (same rule as the drop). Only the
    // top bomb can be benched; a refused drop (action used / bench full) glows red. This runs
    // before the overlay gate: a passing banner must not hide the one cue that says where a
    // dropped bomb will go.
    if (this._dragSource === 'column' && this._dragSourceRow === 0 && this._hitTestBenchArea(x, y)) {
      const refused = !!this._benchStorage?.isFull;
      const slot = refused ? (this._benchRenderer?.hitTestSlot(x, y) ?? -1) : this._benchTargetSlot(x);
      if (slot !== -1) this._benchRenderer?.setHighlight(slot, !refused);
      return;
    }

    if (this.uiOverlayActive) return;

    const colorHex = COLOR_MAP[this._dragShooter?.color] ?? 0x888888;

    if (this._dragSource === 'bench') {
      // Bench→Queue return (L5+): highlight valid queue columns with green, full ones with red
      if (this._benchReturnEnabled) {
        const queueHit = this._hitTestQueueSlot(x, y);
        if (queueHit !== null) {
          const { col: tCol } = queueHit;
          const tgtColumn = this._columns[tCol];
          const isFull = tgtColumn.shooters.length >= 3;
          // A bench bomb inserts at the bottom of the target column — highlight
          // that slot green (valid) or red (column full).
          const insertRow = Math.min(2, tgtColumn.shooters.length);
          this._shooterRenderer.setReorderTarget(tCol, insertRow, !isFull);
          return;
        }
      }
      // Bench→Lane fire: existing path
      const laneIdx = this._hitTestLane(x, y);
      if (laneIdx !== -1) {
        const isOccupied = this._firingSlots?.[laneIdx] != null;
        const isMatch    = this._checkColorMatch(laneIdx);
        const _glow = (isMatch && !isOccupied) ? HIGHLIGHT_GREEN : HIGHLIGHT_RED;
        this._showLaneHighlight(laneIdx, _glow);
        this._onLaneHover(laneIdx, _glow);   // 3C: green = valid drop, red = invalid
      }
      return;
    }


    const laneIdx = this._hitTestLane(x, y);
    if (laneIdx !== -1) {
      // Only the top bomb (row 0) can fire to a lane
      if (this._dragSource === 'column' && this._dragSourceRow !== 0) {
        // Non-top bomb over a lane — highlight invalid (red)
        const _glow = HIGHLIGHT_RED;
        this._showLaneHighlight(laneIdx, _glow);
        this._onLaneHover(laneIdx, _glow);
        return;
      }
      const isOccupied = this._firingSlots?.[laneIdx] != null;
      const isMatch    = this._checkColorMatch(laneIdx);
      const _glow = (isMatch && !isOccupied) ? HIGHLIGHT_GREEN : HIGHLIGHT_RED;
      this._showLaneHighlight(laneIdx, _glow);
      this._onLaneHover(laneIdx, _glow);   // 3C: green = valid drop, red = invalid
    }
  }

  _showLaneHighlight(laneIdx, color) {
    const g      = this._highlights[laneIdx];
    const top    = getTopLaneScreenBounds(laneIdx);
    const bot    = getLaneScreenBounds(laneIdx);
    const topLx  = top.left;
    const topRx  = top.right;
    const botLx  = bot.left;
    const botRx  = bot.right;
    g.clear();
    g.poly([topLx, ROAD_TOP_Y, topRx, ROAD_TOP_Y, botRx, ROAD_BOTTOM_Y, botLx, ROAD_BOTTOM_Y]);
    g.fill({ color, alpha: HIGHLIGHT_ALPHA });
    g.visible = true;
  }

  _showQueueColumnHighlight(colIdx, color) {
    // Draw a highlight around the target queue column area
    // Use a lane highlight as a visual cue (reuse the lane highlight infrastructure)
    // For now, use lane 0 highlight as a placeholder for queue column highlighting
    // (minimal visual feedback as per spec)
    const g = this._highlights[0];
    const cx = getColumnScreenX(colIdx);
    const cw = getColScreenW();
    const topY = TOP_Y;
    const botY = SHOOTER_AREA_Y + SHOOTER_AREA_H;

    g.clear();
    g.rect(cx - cw / 2, topY - 10, cw, botY - topY + 20);
    g.fill({ color, alpha: HIGHLIGHT_ALPHA });
    g.visible = true;
  }

  _checkColorMatch(laneIdx) {
    if (!this._lanes || !this._dragShooter) return true;
    const frontCar = this._lanes[laneIdx]?.frontCar?.();
    // Empty lane — no car to hit. Reject the drop so the bomb bounces back to the
    // queue (same path as a wrong-colour drop) instead of being silently consumed.
    if (!frontCar) return false;
    // The earned RAINBOW colour bomb matches any lane that HAS a car, and any
    // bomb can knock the plates off an armoured car; otherwise colours must match
    // (TrafficRules.canTarget — shared with the game loop and the simulator).
    return canTarget(frontCar, this._dragShooter.color, !!this._dragShooter.isColorBomb);
  }

  _hitTestColumn(x, y) {
    for (let i = 0; i < getActiveColCount(); i++) {
      const { x: cx, y: cy } = this._shooterRenderer.getTopShooterCenter(i);
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= HIT_RADIUS * HIT_RADIUS) return i;
    }
    return -1;
  }

  // Hit-test any queue slot (col, row) — returns { col, row } or null
  _hitTestQueueSlot(x, y) {
    // The bench band owns everything at/below the boundary: the row-2 slot's
    // circular radius must not shadow the tray (see queueBenchBoundaryY).
    if (y >= queueBenchBoundaryY()) return null;
    // Test all 3 slot rows (not just occupied ones) so EMPTY slots/columns are
    // valid drop targets for reorder + bench-return. The drag-source path in
    // onPointerDown guards with `if (shooter)`, so this never grabs an empty slot.
    // NEAREST slot within the radius (slots overlap: pitch < radius).
    let best = null, bestD = HIT_RADIUS * HIT_RADIUS;
    for (let col = 0; col < getActiveColCount(); col++) {
      for (let row = 0; row < 3; row++) {   // 3 = COLUMN_CAPACITY
        const { x: cx, y: cy } = this._shooterRenderer.getQueueSlotCenter(col, row);
        const dx = x - cx, dy = y - cy, d = dx * dx + dy * dy;
        if (d <= bestD) { bestD = d; best = { col, row }; }
      }
    }
    return best;
  }

  // ── Car swap ─────────────────────────────────────────────────────────────────
  // The car under the finger: nearest lane by x, then the car of that lane whose screen row is
  // within half a row of y (cars at row < 1 sit behind the goal band and never count). Returns
  // { lane, car, x, y } with the car's screen centre, or null.
  _hitTestCar(x, y) {
    const rows = Math.max(2, this._gridRows ?? 5);
    const rowPx = (ROAD_BOTTOM_Y - ROAD_TOP_Y) / (rows - 1);
    if (y < ROAD_TOP_Y - rowPx * 0.5 || y > ROAD_BOTTOM_Y + rowPx * 0.5) return null;
    const lane = getLaneFromScreenX(x);
    if (lane < 0 || lane >= getActiveLaneCount()) return null;
    let best = null, bestD = rowPx * 0.5;
    for (const car of this._lanes[lane]?.cars ?? []) {
      if (car.row < 1 - 1e-6) continue;
      const cy = posToScreenY(car.position);
      const d = Math.abs(cy - y);
      if (d < bestD) { bestD = d; best = { lane, car, x: getLaneScreenX(lane), y: cy }; }
    }
    return best;
  }

  // The cars this car could trade lanes with right now: [{ lane, car }].
  _swapPartnersOf(car) {
    const out = [];
    for (const p of this._getSwappable() ?? []) {
      if (p.a.car === car) out.push(p.b);
      else if (p.b.car === car) out.push(p.a);
    }
    return out;
  }

  _endSwapDrag() {
    this._state = 'idle';
    this._swapFrom = null; this._swapTo = null;
    this._onSwapDrag(null);
  }

  _hitTestLane(x, y) {
    // Any release in the lane is a drop: road top down to the bottom of the hazard stripe, so
    // the front car's lower half (it sits ON ROAD_BOTTOM_Y) is live too (projection.laneDropBottomY).
    if (y < ROAD_TOP_Y || y > laneDropBottomY()) return -1;
    // Nearest lane by the SAME 3D projection the cars render with, so a tap on a
    // car targets that car's lane on 1/2/3/4-lane levels (the old ROAD_BOTTOM_W/n
    // split drifted from the rendered lanes and mis-targeted deploys + the bomb).
    return getLaneFromScreenX(x);
  }

  _hitTestBenchArea(x, y) {
    // Single source of truth: the bench only accepts drops when the renderer is
    // showing it (same gate as benchRenderer.setVisible(benchUnlocked)). Without
    // this, drops were consumed into an invisible bench on locked/hidden levels.
    if (!this._benchRenderer?._visible) return false;
    // Lower bound is the queue/bench boundary (was BENCH_Y - 30, which overlapped
    // the row-2 slot's hit circle — the reorder check then shadowed the tray).
    return y >= queueBenchBoundaryY() && y <= benchY() + benchSlotH() + 10;
  }


  // ── Ghost creation ─────────────────────────────────────────────────────────
  // Returns a PIXI Container with a static bomb sprite + animated spark child.
  // isColorBomb=true renders a rainbow ring, "★ALL" badge, and rainbow sparks.
  _createGhost(shooter, x, y, isColorBomb = false) {
    const color  = COLOR_MAP[shooter.color] ?? 0x888888;
    const damage = shooter.damage ?? 1;

    // GHOST TEXTURE CACHE. Everything below rasterises a 160x160 bomb into a
    // fresh canvas (radial gradients, glow arcs, fuse, damage text) and then
    // uploads it to the GPU — synchronously, at the exact instant the player
    // touches a bomb. Measured at 17.4ms in onPointerDown, i.e. over a frame
    // budget at the one moment the input must feel instant. That is the
    // "dragging and response aren't fluent" complaint.
    //
    // The artwork is a pure function of (colour, damage, isColorBomb), and there
    // are only ~6 colours x a handful of damage values, so the texture is cached
    // and reused. First pickup of each variant still pays; every later one is a
    // Map lookup. Textures are never destroyed — the set is tiny and bounded,
    // and destroying them would reintroduce the upload we are removing.
    const cacheKey = `${color}|${damage}|${isColorBomb ? 1 : 0}`;
    const cached = DragDrop._ghostTexCache.get(cacheKey);
    if (cached) return this._assembleGhost(cached, x, y, color, isColorBomb);

    // DOUBLE bomb: the held bomb is the twin picture (twinBomb.js), spark on the clamp.
    if (shooter.isDouble && !isColorBomb) {
      const tex = pixiTwinTexture(Assets.get(bombUrl(shooter.color)), shooter.color, Texture, 220);
      if (tex) {
        const S = tex.width;
        const art = { tex, fuseEndX: S / 2, fuseEndY: S * 0.36, S };
        DragDrop._ghostTexCache.set(cacheKey, art);
        return this._assembleGhost(art, x, y, color, isColorBomb);
      }
    }

    const S = 160;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');

    // Bomb geometry
    const cx = S / 2;
    const cy = S * 0.57;   // shifted down for fuse room
    const R  = S * 0.29;

    const r8 = ((color >> 16) & 0xff).toString(16).padStart(2,'0');
    const g8 = ((color >>  8) & 0xff).toString(16).padStart(2,'0');
    const b8 = ( color        & 0xff).toString(16).padStart(2,'0');
    const css = `#${r8}${g8}${b8}`;

    // ── Drop shadow (radial gradient ellipse under bomb) ─────────────────────
    const shadowGrad = ctx.createRadialGradient(cx, cy + R * 0.5, 0, cx, cy + R * 0.55, R * 1.25);
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.30)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + R * 0.55, R * 1.30, R * 0.50, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── Outer glow — rainbow arc ring for color-bomb, solid color for normal ─
    if (isColorBomb) {
      // Prismatic arc segments — 6 rainbow slices forming a vivid outer ring
      const RAINBOW = ['#ff0033','#ff8800','#ffee00','#00dd44','#0099ff','#cc33ff'];
      for (let i = 0; i < RAINBOW.length; i++) {
        const a0 = (i / RAINBOW.length) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 1.05) / RAINBOW.length) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, R + 22, a0, a1);
        ctx.arc(cx, cy, R + 6,  a1, a0, true);
        ctx.closePath();
        ctx.fillStyle   = RAINBOW[i];
        ctx.globalAlpha = 0.90;
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }
    } else {
      ctx.shadowColor = css;
      ctx.shadowBlur  = 20;
      ctx.fillStyle   = css;
      ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur  = 0;
    }

    // ── Bomb body ─────────────────────────────────────────────────────────────
    ctx.fillStyle = css;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    // ── Rim highlight gradient ────────────────────────────────────────────────
    const rimGrad = ctx.createLinearGradient(cx - R, cy - R, cx + R * 0.4, cy + R * 0.4);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
    rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    // ── Dark bottom-half shading ──────────────────────────────────────────────
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI * 0.05, Math.PI * 0.95, false);
    ctx.closePath(); ctx.fill();

    // ── Specular hotspot upper-left ───────────────────────────────────────────
    const specGrad = ctx.createRadialGradient(
      cx - R * 0.30, cy - R * 0.30, 0,
      cx - R * 0.30, cy - R * 0.30, R * 0.40,
    );
    specGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
    specGrad.addColorStop(0.5, 'rgba(255,255,255,0.20)');
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath(); ctx.arc(cx - R * 0.30, cy - R * 0.30, R * 0.40, 0, Math.PI * 2); ctx.fill();

    // ── White border ──────────────────────────────────────────────────────────
    ctx.strokeStyle = 'rgba(255,255,255,0.50)';
    ctx.lineWidth   = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    // ── Fuse — thick curved line with gradient ────────────────────────────────
    const fuseEndX = cx + S * 0.14;
    const fuseEndY = cy - R - S * 0.22;
    const fuseCPX  = cx + S * 0.08;
    const fuseCPY  = cy - R - S * 0.10;
    const fuseGrad = ctx.createLinearGradient(cx, cy - R, fuseEndX, fuseEndY);
    fuseGrad.addColorStop(0, '#dddddd');
    fuseGrad.addColorStop(1, '#888888');
    ctx.strokeStyle = fuseGrad;
    ctx.lineWidth   = Math.max(3, S * 0.030);
    ctx.lineCap     = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - R);
    ctx.quadraticCurveTo(fuseCPX, fuseCPY, fuseEndX, fuseEndY);
    ctx.stroke();

    // ── Colour-bomb badge (normal bombs carry no number: every bomb is one hit) ──
    if (isColorBomb) {
      const badgeCX = cx;
      const badgeCY = cy + R * 0.32;
      const badgeW  = R * 1.15;
      const badgeH  = R * 0.62;
      _canvasRoundRect(ctx, badgeCX - badgeW / 2, badgeCY - badgeH / 2, badgeW, badgeH, 8);
      ctx.fillStyle   = '#0a0a14';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.80)';
      ctx.lineWidth   = 1.5;
      ctx.stroke();

      const badgeText = '★ALL';
      ctx.font         = `bold ${Math.round(R * 0.52)}px Arial`;
      ctx.fillStyle    = '#ffee44';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor  = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur   = 3;
      ctx.fillText(badgeText, badgeCX, badgeCY);
      ctx.shadowBlur   = 0;
    }

    // ── Build PIXI container ─────────────────────────────────────────────────
    const tex = Texture.from(cv);
    DragDrop._ghostTexCache.set(cacheKey, { tex, fuseEndX, fuseEndY, S });
    return this._assembleGhost({ tex, fuseEndX, fuseEndY, S }, x, y, color, isColorBomb);
  }

  /**
   * Build the ghost display objects around an (already rasterised) texture.
   * Split out of _createGhost so a cached texture skips the canvas draw and the
   * GPU upload entirely — see the cache note there.
   */
  _assembleGhost({ tex, fuseEndX, fuseEndY, S }, x, y, color, isColorBomb) {
    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5);

    // Spark PIXI Graphics child — anchored at fuse tip offset from sprite centre
    const sparkOffX = fuseEndX - S / 2;
    const sparkOffY = fuseEndY - S / 2;
    const sparkG    = new Graphics();
    _drawSpark(sparkG, sparkOffX, sparkOffY, 0, S * 0.065);

    const container = new Container();
    container.addChild(sprite);
    container.addChild(sparkG);
    container.x     = x;
    container.y     = y;
    container.alpha = 0.92;
    this._dragLayer.addChild(container);

    // Animate spark rays — rainbow cycling for color-bomb, normal yellow for regular
    let sparkAngle = 0;
    let sparkColorIdx = 0;
    this._sparkInterval = setInterval(() => {
      if (sparkG.destroyed) return;
      sparkAngle += 0.45;
      if (isColorBomb) {
        sparkColorIdx = (sparkColorIdx + 1) % _RAINBOW_SPARK.length;
        _drawRainbowSpark(sparkG, sparkOffX, sparkOffY, sparkAngle, S * 0.070, sparkColorIdx);
      } else {
        _drawSpark(sparkG, sparkOffX, sparkOffY, sparkAngle, S * 0.065);
      }
    }, SPARK_INTERVAL_MS);

    return container;
  }

  _destroyGhost() {
    if (this._sparkInterval !== null) {
      clearInterval(this._sparkInterval);
      this._sparkInterval = null;
    }
    if (this._ghost) {
      this._ghost.destroy({ children: true });
      this._ghost = null;
    }
    this._ghostElapsed = 0;
  }

  _clearHighlights() {
    for (const h of this._highlights) h.visible = false;
    this._shooterRenderer?.clearReorderTarget?.();
    this._onLaneClear();
  }

  _startAnim(fromX, fromY, toX, toY, duration, onDone) {
    this._animFromX    = fromX;
    this._animFromY    = fromY;
    this._animToX      = toX;
    this._animToY      = toY;
    this._animDuration = duration;
    this._animT        = 0;
    this._animOnDone   = onDone;
  }
}
