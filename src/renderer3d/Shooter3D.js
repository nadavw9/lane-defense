// Shooter3D — Bomb visual: flat powerball sprite + damage badge per slot.
// Top-down orthographic camera: PlaneGeometry rotated to face up shows the
// full bomb sprite (fuse, spark, shine) from directly above.
//
// Slot layout: 4 evenly-spaced cells filling the bomb zone (Z=0 breach line
// to the booster bar). Slot Z positions come from projection.js's
// bombSlotZ() — the canonical source every consumer (this file's 3D ball,
// PositionRegistry, ShooterRenderer, DragDrop) must use; see that function's
// comment for why.

import * as THREE from 'three';
import { laneToX, CELL } from './Scene3D.js';
import { isColorblind } from '../game/ColorblindMode.js';
import { isReducedMotion } from '../game/MotionPrefs.js';
import { drawColorShapeBadge } from './colorShapeCanvas.js';
import { BOMB_R, BOMB_ZONE_SCALE, bombSlotZ } from './projection.js';
import { queueMoves, slotOffset, moveDuration } from './queueMotion.js';
import { twinBombCanvas } from '../renderer/twinBomb.js';

// ── Powerball texture cache (one loader shared across all slots) ───────────────
const _texLoader  = new THREE.TextureLoader();
const _texCache   = {};
function _getPowerballTex(colorName) {
  const color = colorName.toLowerCase();
  const key   = color;
  if (!_texCache[key]) {
    const file = `powerball-${color}.png`;
    const tex  = _texLoader.load(`${import.meta.env.BASE_URL}sprites/designed/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    _texCache[key] = tex;
  }
  return _texCache[key];
}
// BIG bomb (twinBomb.js, look C): the colour's powerball on an aura, built once the base
// image has loaded; null until then (the caller shows the plain ball and asks again next frame).
const _twinCache = {};
function _getTwinTex(colorName) {
  const key = colorName.toLowerCase();
  if (_twinCache[key]) return _twinCache[key];
  const canvas = twinBombCanvas(_getPowerballTex(colorName).image, 512, colorName);
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  _twinCache[key] = tex;
  return tex;
}

// ── Layout ─────────────────────────────────────────────────────────────────────
const LANE_COUNT = 4;
const SLOT_COUNT = 3;   // visible queue depth (was 4; 4th slot is now the stash)

// ── Bomb geometry ──────────────────────────────────────────────────────────────
// BOMB_R and slot Z positions (bombSlotZ) are imported from
// projection.js — the SINGLE canonical source for bomb-slot geometry.
// Formerly duplicated here (own slotZ formula + breach-clearance derivation);
// PositionRegistry and ShooterRenderer each carried their OWN independent
// copies too, and the three silently drifted apart. Never re-derive any of
// this locally — see the projection.js comment above bombSlotZ.
const BOMB_CX  = 0;
const BOMB_CZ  = 0;

function slotZ(s) { return bombSlotZ(s); }
// Plane size: sprite is 1254×1254 with bomb body ~72% of image → scale up so
// body diameter matches the original sphere's visual size.
// Function, not a frozen const: BOMB_R is now live (band-compensated to keep
// on-screen ball size constant) — a cached snapshot would freeze this plane at
// whatever band was active at import time while the actual ball (and every
// other BOMB_R-derived size) tracked the live value, drifting the two apart.
export function bombPlaneSize() { return BOMB_R * 2.8; }

// ── Badge canvas ───────────────────────────────────────────────────────────────
// The canvas is sized from the badge's ACTUAL on-screen size (world units ×
// device px/wu, passed in by GameRenderer3D from projection.js) × 2 supersample.
// The old fixed 192×112 canvas displayed at ~23 screen px minified ~8× through
// the mip chain — the numbers rendered blurry, worst at side slots where the
// sprite lands on fractional pixels. BADGE_SS=2 needs only one clean 2:1
// downsample with plain linear filtering (mipmaps off).
const BADGE_SS = 2;
const BADGE_PX_PER_WU_FALLBACK = 35;   // ≈ 390-stage px/wu (17.4) × DPR 2
// Badge world size, expressed as a fixed ratio to BOMB_R (2.30/1.60 tuned
// against the unscaled 1.064wu ball: digit cap height ≈54% of ball diameter,
// the match-3 standard for at-a-glance readability) so the number ALWAYS
// scales in lockstep with the ball — BOMB_ZONE_SCALE shrinks both together,
// never independently (a badge that shrank on its own axis would drift off
// the ball's new size, or stay readable-but-oversized against a smaller ball).
// Functions, not frozen consts: BOMB_ZONE_SCALE is now live (band-compensated) —
// see bombPlaneSize() above for why a cached snapshot would drift.
function badgeWorldW() { return 2.30 * BOMB_ZONE_SCALE; }
function badgeWorldH() { return 1.60 * BOMB_ZONE_SCALE; }

// ── Color palette ──────────────────────────────────────────────────────────────
const COLOR_HEX = {
  Red:    0xFF3D3D,
  Blue:   0x2F8CFF,
  Green:  0x2FCC55,
  Yellow: 0xFFD42A,
  Purple: 0xA35CFF,
  Orange: 0xFF8A1C,
};

// ── Cross-browser rounded rect ─────────────────────────────────────────────────
function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y,     x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x,     y + h, r);
    ctx.arcTo(x,     y + h, x,     y,     r);
    ctx.arcTo(x,     y,     x + w, y,     r);
    ctx.closePath();
  }
}

// ── Badge drawing — every bomb is exactly one hit, so a bomb carries NO number: the
// badge canvas is simply cleared (colour-blind mode draws its shape on it afterwards).
function drawDamageBadge(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
}

// Rainbow color-bomb badge — dark pill with a gold star (no damage number).
// Pill fractions are tuned against the ENLARGED badge quad (2.30×1.60 wu) to
// keep the pill at its original on-screen size (~1.2×0.62 wu).
function drawColorBombBadge(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const pw = W * 0.52, ph = H * 0.40;
  const px = (W - pw) / 2, py = (H - ph) / 2;
  const r  = ph / 2;

  ctx.shadowColor   = 'rgba(0,0,0,0.80)';
  ctx.shadowBlur    = Math.max(4, H * 0.10);
  ctx.shadowOffsetY = Math.max(2, H * 0.05);
  _roundRect(ctx, px, py, pw, ph, r);
  ctx.fillStyle = 'rgb(40,30,55)';   // dark neutral so the gold star pops
  ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

  _roundRect(ctx, px, py, pw, ph, r);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth   = 2.0;
  ctx.stroke();

  const fontSize = Math.round(ph * 0.82);
  ctx.font         = `900 ${fontSize}px Arial`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth    = Math.max(5, fontSize * 0.18);
  ctx.strokeStyle  = 'rgba(0,0,0,0.90)';
  ctx.strokeText('★', W / 2, H / 2 + 1);
  ctx.fillStyle = '#ffe14a';
  ctx.fillText('★', W / 2, H / 2 + 1);
}

// ── Punch ease-out ─────────────────────────────────────────────────────────────
function easeOut3(t) { return 1 - Math.pow(1 - Math.min(t, 1), 3); }

export class Shooter3D {
  // pxPerWu: device (render-target) pixels per world unit — computed by
  // GameRenderer3D from projection.computeFrustum × renderer pixel ratio, so
  // badge canvases match their real on-screen size instead of a guessed one.
  constructor(scene, columns, pxPerWu = BADGE_PX_PER_WU_FALLBACK) {
    this._scene   = scene;
    this._columns = columns;
    this._elapsed = 0;
    this._badgeW  = Math.max(32, Math.round(badgeWorldW() * pxPerWu * BADGE_SS));
    this._badgeH  = Math.max(20, Math.round(badgeWorldH() * pxPerWu * BADGE_SS));

    this._bgPlane = this._createBgPlane();

    this._slots = [];
    for (let li = 0; li < LANE_COUNT; li++) {
      this._slots.push(
        Array.from({ length: SLOT_COUNT }, (_, si) => {
          const slot = this._createSlot(li, slotZ(si));
          if (si === 0) this._addColorBombOverlay(slot);
          return slot;
        }),
      );
    }


    this._activeColCount = LANE_COUNT;
    this._zoneDX = 0; this._zoneDZ = 0;   // camera + stage shake offset (world units)
    this._shakeT = 0;   // bomb-zone shake timer (wrong-shot feedback, 1D)
    this._selectedCol = -1;                              // 3B: grabbed-bomb column
    // Refill motion (queueMotion.js): last frame's shooters per column, and the move each slot
    // is playing ({ mv, t }). Bombs slide between slots instead of snapping.
    this._prevQ  = [];
    this._motion = [];
  }

  /** Forget the previous queue (level start): the next fill snaps into place, no slide. */
  resetMotion() { this._prevQ = []; this._motion = []; }

  _motionOffset(li, si) {
    const m = this._motion[li]?.[si];
    return m ? slotOffset(m.mv, si, m.t) : 0;
  }

  // Compare the column with last frame (by Shooter identity) and start / advance slot moves.
  _syncMotion(li, dt) {
    const cur  = (this._columns[li]?.shooters ?? []).slice(0, SLOT_COUNT);
    const prev = this._prevQ[li] ?? [];
    const st   = this._motion[li] ?? [];
    for (const m of st) if (m) m.t += dt;
    if (cur.length !== prev.length || cur.some((x, i) => x !== prev[i])) {
      const moves = isReducedMotion() ? cur.map(() => null) : queueMoves(prev, cur);
      this._motion[li] = moves.map((mv, si) => {
        if (!mv) return cur[si] === prev[si] ? (st[si] ?? null) : null;
        // A bomb already mid-slide continues from where it is drawn, not from its old slot.
        if (mv.kind === 'up' || mv.kind === 'down') mv = { ...mv, from: mv.from + this._motionOffset(li, mv.from) };
        return { mv, t: 0 };
      });
      this._prevQ[li] = cur;
    }
    const m = this._motion[li];
    if (m) for (let si = 0; si < m.length; si++) if (m[si] && m[si].t >= moveDuration(m[si].mv)) m[si] = null;
  }

  // ── Public API ─────────────────────────────────────────────────────────────────

  // Lane count changes only re-fit the sizes (the band); the columns stay where the column
  // count puts them (setActiveColCount).
  setLaneCount(_n) {
    this._placeColumns(this._activeColCount);
  }

  _placeColumns(n) {
    for (let li = 0; li < this._slots.length; li++) {
      const x = laneToX(li, n);
      for (let si = 0; si < this._slots[li].length; si++) {
        this._slots[li][si].group.position.x = x;
        this._slots[li][si].group.position.z = slotZ(si);
        this._slots[li][si].group._baseX      = x;   // shake/bob offset from this
      }
    }
    this._refreshSlotSizes();
  }

  // Re-applies scale to every existing slot/stash mesh from the CURRENT
  // BOMB_R/BOMB_ZONE_SCALE. Needed because this class is constructed once per
  // app session and persists across level transitions (unlike Car3D, which
  // recreates meshes fresh per spawn) — a size baked in at construction goes
  // stale the moment a level with a different band loads
  // (THREE_LANE_REDESIGN_BATCH.md §1 follow-up).
  _refreshSlotSizes() {
    const plane = bombPlaneSize();
    const bw = badgeWorldW(), bh = badgeWorldH();
    for (const col of this._slots) {
      for (const slot of col) {
        slot.sphereMesh.scale.set(plane, plane, 1);
        slot.badgeMesh.scale.set(bw, bh, 1);
        slot.emptyMesh.scale.setScalar(BOMB_R);
        if (slot.cbOverlayMesh) slot.cbOverlayMesh.scale.set(plane * 0.518, plane * 0.518, 1);
      }
    }
  }

  setActiveColCount(n) { this._activeColCount = n; this._placeColumns(n); }

  // Zone offset (2026-10-03). The bomb queue is a 3D object but its sockets, halos and
  // drag targets are Pixi overlays anchored to rest geometry. Camera shake moves every
  // 3D object and the stage shake moves the Pixi layer, so the zone is translated by
  // the SUM of both (world units) to stay glued to its sockets. Translation only:
  // the camera never zooms (see CameraFX), so no scale compensation exists.
  setZoneOffset(dx, dz) {
    this._zoneDX = dx || 0;
    this._zoneDZ = dz || 0;
  }

  // Get the world position of a queue slot (for DragDrop hit-test coordination)
  // Not used for rendering (3D doesn't do 2D hit-tests), but called by DragDrop for symmetry
  getQueueSlotCenter(colIdx, rowIdx) {
    const x = laneToX(colIdx, this._activeColCount);
    const z = slotZ(rowIdx ?? 0);
    return { x, z };  // 3D uses x,z not x,y
  }

  // Brief horizontal jitter of the whole bomb queue — used on a wrong-colour shot
  // so the rejection reads in the bomb zone without shaking the whole screen. (1D)
  shakeZone(dur = 0.18) { if (!isReducedMotion()) this._shakeT = dur; }

  // 3B: which column's bomb is currently grabbed (-1 = none). The front bomb of
  // that column pops to 1.15x and the bombs behind it dim, for a focus effect.
  setSelectedColumn(colIdx) { this._selectedCol = colIdx ?? -1; }


  triggerPunch(colIdx) {
    const slot = this._slots[colIdx]?.[0];
    if (!slot) return;
    slot.group.scale.setScalar(1.40 * slot._baseScale);
    slot._punchT   = 0;
    slot._punching = true;
  }

  update(dt, elapsed, colorBombArmed = false) {
    this._elapsed = elapsed;

    // Bomb-zone shake (1D): decaying horizontal jitter on all slot groups. Applied
    // every frame relative to each group's base X so it self-restores when idle.
    let shakeX = 0;
    if (this._shakeT > 0) {
      this._shakeT = Math.max(0, this._shakeT - dt);
      shakeX = Math.sin(this._shakeT * 80) * 0.22 * (this._shakeT / 0.18);
    }
    const pitch = slotZ(1) - slotZ(0);
    for (let li = 0; li < this._activeColCount; li++) this._syncMotion(li, dt);
    for (let li = 0; li < this._slots.length; li++) {
      for (let si = 0; si < this._slots[li].length; si++) {
        const g = this._slots[li][si].group;
        if (g._baseX != null) g.position.x = g._baseX + shakeX + this._zoneDX;
        // Bombs rest STILL. The old idle bob spanned only ±0.12 wu ≈ ±2.4 device
        // px — a sine that small renders as discrete 1px steps with ~0.5s dwells
        // at its extremes ("stuck then jumps"), and it dragged the big damage
        // digit with it. Liveliness comes from event motion (punch spring, shake), which
        // read smoothly because they don't crawl geometry across pixels.
        // LIVE, never latched (2026-08-02). This was:
        //     if (g._baseZ == null) g._baseZ = g.position.z;
        //     g.position.z = g._baseZ;
        // — a lazy one-time latch that then pinned position every frame. Nothing
        // ever cleared it, INCLUDING setLaneCount(), which correctly assigns
        // position.z = slotZ(si) for the new band and was then silently undone by
        // the next update() tick. Net effect: the bomb balls used the pitch of the
        // FIRST level loaded in the session, for the whole session, while the Pixi
        // sockets recomputed per frame from the live projection. Measured: after
        // L13 (band 540, pitch 2.296) -> L5 (band 600, pitch 1.835) the balls
        // stayed at 2.296, so the error grew with row index and row 2 sat visibly
        // out of its socket. The bottom-chrome reclaim widened the gap by moving
        // the sockets again.
        //
        // slotZ(si) IS the canonical position and it is a multiply — there is no
        // reason to cache it. Reading it live makes ball and socket share one
        // source of truth by construction, which is what the guard test pins.
        g.position.z = slotZ(si) + this._zoneDZ + this._motionOffset(li, si) * pitch;
        if (si > 0) g.scale.setScalar(this._slots[li][si]._baseScale);
      }
    }

    // The zone floor (slot tracks, ring art) takes the same offset as the balls.
    if (this._bgPlane && this._bgDims) {
      this._bgPlane.position.x = this._zoneDX;
      this._bgPlane.position.z = this._bgDims.d / 2 + this._zoneDZ;
    }

    for (let li = 0; li < LANE_COUNT; li++) {
      const col   = this._columns[li];
      const slots = this._slots[li];

      if (li >= this._activeColCount) {
        for (const slot of slots) slot.group.visible = false;
        continue;
      }


      for (let si = 0; si < SLOT_COUNT; si++) {
        const slot    = slots[si];
        const shooter = col.shooters?.[si] ?? null;

        if (!shooter) {
          slot.group.visible      = true;
          slot.sphereMesh.visible = false;
          slot.badgeMesh.visible  = false;
          slot.emptyMesh.visible  = true;
          continue;
        }

        slot.group.visible      = true;
        slot.sphereMesh.visible = true;
        slot.badgeMesh.visible  = true;
        slot.emptyMesh.visible  = false;

        const hex    = COLOR_HEX[shooter.color] ?? 0x888888;
        const damage = shooter.damage ?? 1;

        // Sync sprite texture + badge on color/damage change
        const isCB = shooter.isColorBomb === true;
        const cb = isColorblind();
        if (slot.lastShooter === shooter && slot.lastColor != null && slot.lastColor !== shooter.color && !isReducedMotion()) {
          slot._morphT = 0;   // the same bomb changed colour: play it as a transform, never a silent swap
        }
        slot.lastShooter = shooter;
        const twin = !!shooter.isDouble;
        if (slot.lastColor !== shooter.color || slot.lastDamage !== damage || slot.lastCb !== cb || slot.lastTwin !== twin) {
          slot.lastColor  = shooter.color;
          slot.lastDamage = damage;
          slot.lastCb     = cb;
          slot.lastTwin   = twin;
          if (isCB) {
            // Rainbow: keep the prior powerball as a base; the rainbow swirl
            // overlay (below) dominates. Badge shows a gold star, not a number.
            drawColorBombBadge(slot.badgeCtx, slot.badgeCanvas.width, slot.badgeCanvas.height);
          } else {
            const twinTex = twin ? _getTwinTex(shooter.color) : null;
            if (twin && !twinTex) slot.lastTwin = null;   // art still loading: try again next frame
            slot.sphereMesh.material.map = twinTex ?? _getPowerballTex(shooter.color);
            slot.sphereMesh.material.needsUpdate = true;
            drawDamageBadge(slot.badgeCtx, slot.badgeCanvas.width, slot.badgeCanvas.height, damage, hex);
            // Colour-blind mode: the colour's shape in a white disc at the
            // ball's lower right, clear of the centred number.
            if (cb) {
              const W = slot.badgeCanvas.width, H = slot.badgeCanvas.height;
              drawColorShapeBadge(slot.badgeCtx, shooter.color, W * 0.72, H * 0.72, H * 0.24);
            }
          }
          slot.badgeTex.needsUpdate = true;
        }
        // Punch scale spring (front slot only)
        if (si === 0 && slot._punching) {
          slot._punchT += dt;
          const PUNCH_DUR = 0.15;
          const prog = Math.min(1, slot._punchT / PUNCH_DUR);
          const s    = (1.40 - 0.40 * easeOut3(prog)) * slot._baseScale;
          slot.group.scale.setScalar(s);
          if (slot._punchT >= PUNCH_DUR) {
            slot._punching = false;
            slot.group.scale.setScalar(slot._baseScale);
          }
        }

        if (si === 0 && !slot._punching) {
          // 3B: the grabbed column's front bomb pops to 1.15x (focus); others rest.
          const sel = (li === this._selectedCol) ? 1.15 : 1.0;
          slot.group.scale.setScalar(sel * slot._baseScale);
        }
        // Transform: a quick pop and one spin when a bomb changes colour in place.
        if (slot._morphT != null) {
          slot._morphT += dt;
          const MORPH = 0.42, k = Math.min(1, slot._morphT / MORPH);
          slot.group.scale.multiplyScalar(1 + 0.45 * Math.sin(Math.PI * k));
          slot.sphereMesh.rotation.z = Math.PI * 2 * (1 - Math.pow(1 - k, 3));
          if (k >= 1) { slot._morphT = null; slot.sphereMesh.rotation.z = 0; }
        }

        // Opacity: dim bombs queued behind the grabbed column (0.7).
        let ballOpacity = 1.0;
        if (si > 0 && li === this._selectedCol) ballOpacity = 0.7;
        slot.sphereMesh.material.transparent = ballOpacity < 1.0;
        slot.sphereMesh.material.opacity     = ballOpacity;
        if (slot.badgeMesh.material) {
          const badgeOpacity = (si > 0 && li === this._selectedCol) ? 0.7 : 1.0;
          slot.badgeMesh.material.opacity = badgeOpacity;
        }

        // Color-bomb indicator — front slot only. Driven by the shooter itself
        // now (the rainbow is a real queue item), not a global armed flag.
        if (si === 0 && slot.cbOverlayMesh) {
          const armed = shooter.isColorBomb === true;
          slot.cbOverlayMesh.visible = armed;
          slot.cbSparkMesh.visible   = armed;
          if (armed) {
            // Slow gradient swirl — one full rotation every ~3 s
            slot.cbOverlayMesh.rotation.z = (elapsed * Math.PI * 2) / 3;
            // Very gentle shimmer, barely perceptible
            slot.cbOverlayMat.opacity = 0.84 + 0.06 * Math.sin(elapsed * 2.0);
            // Sparkle slow twinkle
            slot.cbSparkMat.opacity = 0.60 + 0.40 * Math.abs(Math.sin(elapsed * 1.8));
          }
        }
      }

    }
  }

  dispose() {
    if (this._bgPlane) {
      this._bgPlane.material.map?.dispose();
      this._bgPlane.material.dispose();
      this._bgPlane.geometry.dispose();
      this._scene.remove(this._bgPlane);
      this._bgPlane = null;
    }
    for (const laneSlots of this._slots) {
      for (const slot of laneSlots) {
        slot.badgeTex.dispose();
        slot.sphereMesh.geometry.dispose();
        slot.sphereMesh.material.dispose();
        slot.emptyMesh.geometry.dispose();
        slot.emptyMat.dispose();
        slot.badgeMat.dispose();
        slot.cbOverlayMesh?.geometry.dispose();
        slot.cbOverlayTex?.dispose();
        slot.cbOverlayMat?.dispose();
        slot.cbSparkTex?.dispose();
        slot.cbSparkMat?.dispose();
        this._scene.remove(slot.group);
      }
    }
    this._slots = [];
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  /** Per-world floor under the bombs (url = zone-<world>-<variant>.png, null =
   *  keep the workshop surface). Tiled at the art's own aspect across the full
   *  plane width; a world floor is authored at display brightness, so the
   *  workshop's ×2.5 colour boost is dropped. */
  /** A baked backdrop (Road3D) paints the bomb depot itself — this plane sits
   *  above the road and would cover it, so it hides while one is active. */
  setFloorHidden(hidden) {
    this._floorHidden = !!hidden;
    if (this._bgPlane) this._bgPlane.visible = !this._floorHidden;
  }

  setFloorTexture(url) {
    if (!this._bgPlane || !url || url === this._floorUrl) return;
    this._floorUrl = url;
    const mat = this._bgPlane.material;
    _texLoader.load(url, (tex) => {
      if (url !== this._floorUrl) { tex.dispose(); return; }   // superseded mid-load
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      const aspect = tex.image.width / tex.image.height;
      tex.repeat.set(1, this._bgDims.d / (this._bgDims.w / aspect));
      mat.map?.dispose();
      mat.map = tex;
      mat.color.setRGB(1, 1, 1);
      mat.needsUpdate = true;
    });
  }

  _createBgPlane() {
    // Covers full bomb zone: Z=0 (breach) to Z≈12.6 (past stash slot).
    // Width wider than widest frustum (≈19.3) so edges are never visible.
    // Y=-0.001 keeps us above the Road3D nearExtMesh at y=-0.02 so depth test wins.
    const BG_W     = CELL * 5;     // 20 world units
    const BG_DEPTH = CELL * 3.15;  // 12.6 world units — Z=0 to past stash

    // Base color visible before/if texture loads — same range as the empty-slot ring color.
    // map is set via onLoad so Three.js never renders the black "pending" placeholder.
    const mat = new THREE.MeshBasicMaterial({
      color: 0x888888,
      side:  THREE.DoubleSide,
    });
    _texLoader.load(
      `${import.meta.env.BASE_URL}sprites/designed/panel-workshop-surface.png`,
      (tex) => {
        if (this._floorUrl) { tex.dispose(); return; }   // a world floor won the race
        tex.wrapS      = THREE.RepeatWrapping;
        tex.wrapT      = THREE.RepeatWrapping;
        tex.repeat.set(5, 3.15);
        tex.colorSpace = THREE.SRGBColorSpace;
        mat.map        = tex;
        // Texture pixels are ~16% gray panels / ~27% grid lines in sRGB.
        // Values > 1.0 multiply the texture brightness so grid lines are clearly
        // visible (target: panels ~30% display brightness, grid ~50%).
        mat.color.setRGB(2.5, 2.6, 3.0);
        mat.needsUpdate = true;
      },
    );
    this._bgDims = { w: BG_W, d: BG_DEPTH };
    const geo  = new THREE.PlaneGeometry(BG_W, BG_DEPTH);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.001, BG_DEPTH / 2);
    this._scene.add(mesh);
    return mesh;
  }

  _createSlot(laneIdx, worldZ) {
    const group = new THREE.Group();

    // ── Bomb plane — powerball sprite lying flat (top-down camera sees full sprite)
    // Unit geometry + scale (not baked PlaneGeometry(size,size)): BOMB_R/
    // bombPlaneSize() are now live and band-compensated (THREE_LANE_REDESIGN_BATCH.md
    // §1 follow-up) — Shooter3D is constructed ONCE per app session and persists
    // across level transitions, so a size baked into GEOMETRY at construction time
    // would go stale the moment a level with a different band loads (unlike
    // Car3D, which recreates its meshes fresh per spawn). scale.set() lets
    // _refreshSlotSizes() (called from setLaneCount()) keep it current.
    const sphereMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest:   0.05,
        color:       new THREE.Color(0xffffff),
        side:        THREE.DoubleSide,
        depthWrite:  false,
      }),
    );
    sphereMesh.rotation.x = -Math.PI / 2;
    sphereMesh.position.set(BOMB_CX, 0.05, BOMB_CZ);
    sphereMesh.scale.set(bombPlaneSize(), bombPlaneSize(), 1);
    group.add(sphereMesh);

    // ── Damage badge — bold white number, canvas at 2× on-screen pixel size ────
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width  = this._badgeW;
    badgeCanvas.height = this._badgeH;
    const badgeCtx = badgeCanvas.getContext('2d');
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    // Only a single 2:1 minification happens — plain linear filtering keeps the
    // glyph edges crisp; the mip chain blurred them on the old 192px canvas.
    badgeTex.generateMipmaps = false;
    badgeTex.minFilter = THREE.LinearFilter;
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex, transparent: true, depthTest: false,
      // Required: alpha-0 canvas texels otherwise render as a dark quad in the
      // tonemapped composer pipeline. Harmless to crispness at ~1:1 texel scale
      // (it only eroded glyphs when combined with the old 8× mip minification).
      alphaTest: 0.04,
      // UI text, not scene lighting: skip ACES so the digits stay pure white
      // with a full-contrast black stroke instead of tonemapped grey.
      toneMapped: false,
    });
    const badgeMesh = new THREE.Sprite(badgeMat);
    badgeMesh.scale.set(badgeWorldW(), badgeWorldH(), 1);
    badgeMesh.position.set(BOMB_CX, BOMB_R + 0.60, BOMB_CZ);
    group.add(badgeMesh);

    // ── Empty slot placeholder — dim grey sphere when no shooter ──────────────
    // Unit radius + scale, same reasoning as sphereMesh above.
    const emptyMat = new THREE.MeshStandardMaterial({
      color:             0x888888,
      emissive:          0x333333,
      emissiveIntensity: 0.10,
      metalness:         0.0,
      roughness:         0.70,
      transparent:       true,
      opacity:           0.25,
    });
    const emptyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      emptyMat,
    );
    emptyMesh.position.set(BOMB_CX, BOMB_R, BOMB_CZ);
    emptyMesh.scale.setScalar(BOMB_R);
    emptyMesh.visible = false;
    group.add(emptyMesh);

    group.traverse(obj => { if (obj.isMesh || obj.isSprite) obj.layers.set(0); });

    group.scale.setScalar(1.0);
    group.position.set(laneToX(laneIdx), 0, worldZ);
    group.visible = false;
    this._scene.add(group);

    return {
      group,
      sphereMesh,
      emptyMesh,  emptyMat,
      badgeCanvas, badgeCtx, badgeTex, badgeMesh, badgeMat,
      lastColor:  '',
      lastDamage: -1,
      _punching: false, _punchT: 0,
      _baseScale: 1.0,
    };
  }

  // Color-bomb-armed overlay: replaces bomb body with a swirling rainbow disc
  // + one white 4-point sparkle badge at top-right. No rings, no halos.
  _addColorBombOverlay(slot) {
    // ── Rainbow gradient canvas ─────────────────────────────────────────────
    const cvs = document.createElement('canvas');
    cvs.width = cvs.height = 128;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const RAINBOW = ['#ff2222', '#ff8800', '#ffee00', '#22cc44', '#2288ff', '#cc22ff'];
    if (ctx.createConicGradient) {
      // Smooth gradient sweep starting at top (−π/2)
      const grd = ctx.createConicGradient(-Math.PI / 2, 64, 64);
      for (let i = 0; i <= 6; i++) grd.addColorStop(i / 6, RAINBOW[i % 6]);
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
    } else {
      // Fallback: 6 hard-edged pie slices
      const slice = (Math.PI * 2) / 6;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(64, 64);
        ctx.arc(64, 64, 62, i * slice, (i + 1) * slice);
        ctx.closePath();
        ctx.fillStyle = RAINBOW[i];
        ctx.fill();
      }
    }
    const overlayTex = new THREE.CanvasTexture(cvs);
    const overlayMat = new THREE.MeshBasicMaterial({
      map:         overlayTex,
      transparent: true,
      opacity:     0.88,
      depthWrite:  false,
      side:        THREE.DoubleSide,
    });
    // Match the rainbow disc to the regular powerball ball EXACTLY. Measured:
    // the powerball sprite's ball is ~50.2% of its 1254px canvas width, so the
    // rendered ball ≈ 0.502 × BOMB_PLANE_SIZE. The conic gradient fills 62/64
    // (0.969) of the overlay plane, so plane = 0.502 / 0.969 ≈ 0.518 × BOMB_PLANE_SIZE.
    const overlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      overlayMat,
    );
    overlayMesh.rotation.x = -Math.PI / 2;
    overlayMesh.position.set(0, 0.07, 0);  // just above the bomb sprite (y=0.05)
    overlayMesh.scale.set(bombPlaneSize() * 0.518, bombPlaneSize() * 0.518, 1);
    overlayMesh.visible = false;
    slot.group.add(overlayMesh);

    // ── 4-point sparkle ─────────────────────────────────────────────────────
    const spkCvs = document.createElement('canvas');
    spkCvs.width = spkCvs.height = 64;
    const spkCtx = spkCvs.getContext('2d');
    spkCtx.clearRect(0, 0, 64, 64);
    spkCtx.save();
    spkCtx.translate(32, 32);
    spkCtx.fillStyle = '#ffffff';
    // Vertical arm
    spkCtx.beginPath();
    spkCtx.ellipse(0, 0, 3, 22, 0, 0, Math.PI * 2);
    spkCtx.fill();
    // Horizontal arm
    spkCtx.beginPath();
    spkCtx.ellipse(0, 0, 22, 3, 0, 0, Math.PI * 2);
    spkCtx.fill();
    spkCtx.restore();
    // Bright center
    const cg = spkCtx.createRadialGradient(32, 32, 0, 32, 32, 5);
    cg.addColorStop(0, 'rgba(255,255,255,1)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    spkCtx.beginPath();
    spkCtx.arc(32, 32, 5, 0, Math.PI * 2);
    spkCtx.fillStyle = cg;
    spkCtx.fill();

    const spkTex  = new THREE.CanvasTexture(spkCvs);
    const spkMat  = new THREE.SpriteMaterial({ map: spkTex, transparent: true, depthTest: false });
    const spkMesh = new THREE.Sprite(spkMat);
    spkMesh.scale.set(0.60, 0.60, 1);
    // Top-right corner: +X right, −Z toward road = "up" on screen
    spkMesh.position.set(BOMB_R * 1.00, 0.80, -BOMB_R * 0.98);
    spkMesh.visible = false;
    slot.group.add(spkMesh);

    slot.cbOverlayMesh = overlayMesh;
    slot.cbOverlayMat  = overlayMat;
    slot.cbOverlayTex  = overlayTex;
    slot.cbSparkMesh   = spkMesh;
    slot.cbSparkMat    = spkMat;
    slot.cbSparkTex    = spkTex;
  }

}
