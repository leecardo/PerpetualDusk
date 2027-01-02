/**
 * PerpetualDusk V4.9.2 (M02) · Dual-Style (FC 8-Bit & HD-2D) Shield Visual State Machine & Canvas2D Renderer
 * - Continuous ward follows authoritative snapshot (`numeric`, `mana`, `dual`); at most 1 contour per beneficiary.
 * - Transient pulses (`open`, `hit`, `break`, `expire`) follow verified combat facts; unknown-cause drop degrades to fade-out.
 * - Re-entry (tab switch, camp/scene change, save load, hero/spectate switch, power-save resume) restores steady sustain only.
 * - Zero RNG consumption, zero DOM access, zero occlusion of HP/MP plates, floating pops, or enemy danger rings.
 */

import type { CombatEventV4 } from '../core-sim/v4/index.js';
import type {
  AuthoritativeStageShieldSnapshotsV492,
  AuthoritativeUnitShieldSnapshotV492,
  ShieldBeneficiaryUnitIdV492,
  ShieldLayerKindV492,
  ShieldVisualFactV492,
} from '../core-sim/v4/runtime/shieldVisualFactsV492.js';

export const OPEN_PULSE_MS_V492 = 280;
export const HIT_FLASH_MS_V492 = 135;
export const BREAK_SHATTER_MS_V492 = 300;
export const EXPIRE_FADE_MS_V492 = 260;
const PASSIVE_MANA_OPEN_COOLDOWN_MS_V492 = 480;

export type ShieldSustainStyleV492 = 'none' | 'numeric' | 'mana' | 'dual';

export interface ShieldExitPulseV492 {
  readonly kind: 'break' | 'expire';
  readonly layer: ShieldLayerKindV492;
  readonly startMs: number;
  readonly untilMs: number;
  readonly tintHex: string;
  readonly partialLayerOnly: boolean;
}

export interface UnitShieldRenderSnapshotV492 {
  readonly unitId: ShieldBeneficiaryUnitIdV492;
  readonly seeded: boolean;
  readonly sustainStyle: ShieldSustainStyleV492;
  readonly numericActive: boolean;
  readonly numericAmount: number;
  readonly maxHp: number;
  readonly manaActive: boolean;
  readonly manaRatio: number;
  readonly tintHex: string;
  readonly openProgress01: number | null;
  readonly openLayer: ShieldSustainStyleV492;
  readonly hitFlashProgress01: number | null;
  readonly hitFlashLayer: ShieldSustainStyleV492;
  readonly activeExits: readonly {
    readonly kind: 'break' | 'expire';
    readonly layer: ShieldLayerKindV492;
    readonly progress01: number;
    readonly tintHex: string;
    readonly partialLayerOnly: boolean;
  }[];
}

export interface ShieldVisualTelemetryV492 {
  openCount: number;
  refreshCount: number;
  absorbFlashCount: number;
  breakCount: number;
  expireCount: number;
  degradedUnknownToFadeCount: number;
  reentryRestoredCount: number;
  partialLayerTransitionCount: number;
  heroOpenCount: number;
  mercOpenCount: number;
}

interface MutableUnitShieldStateV492 {
  seeded: boolean;
  numericActive: boolean;
  numericAmount: number;
  maxHp: number;
  manaActive: boolean;
  manaRatio: number;
  tintHex: string;
  lastAbsorbFrame: number;
  nextPassiveManaOpenAllowedMs: number;
  openPulse: { readonly startMs: number; readonly untilMs: number; readonly layer: ShieldSustainStyleV492 } | null;
  hitFlash: { readonly startMs: number; readonly untilMs: number; readonly layer: ShieldSustainStyleV492 } | null;
  exits: ShieldExitPulseV492[];
}

function createEmptyUnitState(tintHex: string): MutableUnitShieldStateV492 {
  return {
    seeded: false, numericActive: false, numericAmount: 0, maxHp: 1,
    manaActive: false, manaRatio: 0, tintHex, lastAbsorbFrame: -1,
    nextPassiveManaOpenAllowedMs: 0, openPulse: null, hitFlash: null, exits: [],
  };
}

function createEmptyTelemetry(): ShieldVisualTelemetryV492 {
  return {
    openCount: 0, refreshCount: 0, absorbFlashCount: 0, breakCount: 0,
    expireCount: 0, degradedUnknownToFadeCount: 0, reentryRestoredCount: 0,
    partialLayerTransitionCount: 0, heroOpenCount: 0, mercOpenCount: 0,
  };
}

function resolveSustainStyle(numericActive: boolean, manaActive: boolean): ShieldSustainStyleV492 {
  if (numericActive && manaActive) return 'dual';
  if (numericActive) return 'numeric';
  if (manaActive) return 'mana';
  return 'none';
}

const DEDICATED_SELF_SHIELD_VFX_KEYS = new Set<string>([
  'vfx_arcane_mana_shield',
  'vfx_bone_armor_ward',
  'vfx_entropy_rift_shield',
  'vfx_thorn_aegis_halo',
]);

export function hasActiveDedicatedSelfShieldCastVfxV492(params: {
  readonly visualKey?: string | null;
  readonly placement?: string | null;
  readonly heroPhase?: string | null;
  readonly heroProg?: number;
  readonly hasLivingEnemies?: boolean;
}): boolean {
  if (!params.hasLivingEnemies) return false;
  if (params.heroPhase !== 'windup' && params.heroPhase !== 'active') return false;
  const prog = Number(params.heroProg ?? 0);
  if (prog < 0.36 || prog > 0.94) return false;
  return params.placement === 'self' && Boolean(params.visualKey && DEDICATED_SELF_SHIELD_VFX_KEYS.has(params.visualKey));
}

export class StageShieldVisualControllerV492 {
  private readonly units: Record<ShieldBeneficiaryUnitIdV492, MutableUnitShieldStateV492> = {
    hero: createEmptyUnitState('#7dd3fc'),
    merc: createEmptyUnitState('#fde047'),
  };

  private lastSceneKey = '';
  private lastNowMs = 0;
  private telemetry: ShieldVisualTelemetryV492 = createEmptyTelemetry();

  getTelemetry(): Readonly<ShieldVisualTelemetryV492> {
    return { ...this.telemetry };
  }

  resetTelemetry(): void {
    this.telemetry = createEmptyTelemetry();
  }

  clearUnit(unitId: ShieldBeneficiaryUnitIdV492, keepSeeded = false): void {
    const st = this.units[unitId];
    st.seeded = keepSeeded;
    st.numericActive = false;
    st.numericAmount = 0;
    st.manaActive = false;
    st.manaRatio = 0;
    st.lastAbsorbFrame = -1;
    st.openPulse = null;
    st.hitFlash = null;
    st.exits.length = 0;
  }

  onBoundaryReset(reason: 'wave_change' | 'hero_death' | 'hero_switch' | 'stage_exit' | 'hard_control'): void {
    if (reason === 'hard_control') return;
    if (reason === 'wave_change') {
      this.units.hero.exits.length = 0;
      this.units.merc.exits.length = 0;
      return;
    }
    if (reason === 'hero_death') {
      this.clearUnit('hero', false);
      this.clearUnit('merc', false);
      return;
    }
    this.clearUnit('hero', false);
    this.clearUnit('merc', false);
    this.lastSceneKey = '';
  }

  ingestTick(params: {
    readonly snapshots: AuthoritativeStageShieldSnapshotsV492;
    readonly facts?: readonly ShieldVisualFactV492[];
    readonly events?: readonly CombatEventV4[];
    readonly nowMs: number;
    readonly sceneKey?: string;
    readonly isReentry?: boolean;
    readonly suppressHeroDedicatedOpenVfx?: boolean;
  }): void {
    const { snapshots, nowMs } = params;
    if (nowMs > this.lastNowMs) this.lastNowMs = nowMs;
    if (params.sceneKey && this.lastSceneKey && params.sceneKey !== this.lastSceneKey) {
      this.clearUnit('hero', false);
      this.clearUnit('merc', false);
    }
    if (params.sceneKey) this.lastSceneKey = params.sceneKey;
    const facts = params.facts ?? [];
    const events = params.events ?? [];
    this.stepSingleUnitTick('hero', snapshots.hero, snapshots.frame, facts, events, nowMs, Boolean(params.isReentry), Boolean(params.suppressHeroDedicatedOpenVfx));
    this.stepSingleUnitTick('merc', snapshots.merc, snapshots.frame, facts, events, nowMs, Boolean(params.isReentry), false);
  }

  syncFromSnapshotOnly(params: {
    readonly snapshots: AuthoritativeStageShieldSnapshotsV492;
    readonly nowMs: number;
    readonly sceneKey?: string;
  }): void {
    if (params.nowMs > this.lastNowMs) this.lastNowMs = params.nowMs;
    if (params.sceneKey && this.lastSceneKey && params.sceneKey !== this.lastSceneKey) {
      this.clearUnit('hero', false);
      this.clearUnit('merc', false);
    }
    if (params.sceneKey) this.lastSceneKey = params.sceneKey;
    this.syncUnitSnapshotFallback('hero', params.snapshots.hero, params.nowMs);
    this.syncUnitSnapshotFallback('merc', params.snapshots.merc, params.nowMs);
  }

  private seedSteadyUnitState(st: MutableUnitShieldStateV492, cur: AuthoritativeUnitShieldSnapshotV492): void {
    st.seeded = true;
    st.numericActive = cur.numericActive;
    st.numericAmount = cur.numericAmount;
    st.maxHp = cur.maxHp;
    st.manaActive = cur.manaActive;
    st.manaRatio = cur.manaRatio;
    st.tintHex = cur.tintHex;
    st.openPulse = null;
    st.hitFlash = null;
    st.exits.length = 0;
    if (cur.numericActive || cur.manaActive) this.telemetry.reentryRestoredCount += 1;
  }

  private syncUnitSnapshotFallback(
    unitId: ShieldBeneficiaryUnitIdV492,
    cur: AuthoritativeUnitShieldSnapshotV492,
    nowMs: number,
  ): void {
    const st = this.units[unitId];
    if (!cur.alive) {
      this.clearUnit(unitId, false);
      return;
    }
    if (!st.seeded) {
      this.seedSteadyUnitState(st, cur);
      return;
    }
    const remOtherAfterNum = cur.manaActive;
    const remOtherAfterMana = cur.numericActive;
    if (st.numericActive && !cur.numericActive) {
      this.enqueueExitPulse(st, 'expire', 'numeric', nowMs, cur.tintHex, remOtherAfterNum, true);
    }
    if (st.manaActive && !cur.manaActive) {
      this.enqueueExitPulse(st, 'expire', 'mana', nowMs, '#38bdf8', remOtherAfterMana, true);
    }
    st.numericActive = cur.numericActive;
    st.numericAmount = cur.numericAmount;
    st.maxHp = cur.maxHp;
    st.manaActive = cur.manaActive;
    st.manaRatio = cur.manaRatio;
    st.tintHex = cur.tintHex;
  }

  private enqueueExitPulse(
    st: MutableUnitShieldStateV492,
    kind: 'break' | 'expire',
    layer: ShieldLayerKindV492,
    nowMs: number,
    tintHex: string,
    partialLayerOnly: boolean,
    unknownCauseDegraded: boolean,
  ): void {
    const dur = kind === 'break' ? BREAK_SHATTER_MS_V492 : EXPIRE_FADE_MS_V492;
    st.exits = st.exits.filter((e) => e.untilMs > nowMs && e.layer !== layer);
    st.exits.push({ kind, layer, startMs: nowMs, untilMs: nowMs + dur, tintHex, partialLayerOnly });
    if (kind === 'break') this.telemetry.breakCount += 1;
    else {
      this.telemetry.expireCount += 1;
      if (unknownCauseDegraded) this.telemetry.degradedUnknownToFadeCount += 1;
    }
    if (partialLayerOnly) this.telemetry.partialLayerTransitionCount += 1;
  }

  private seedUnseededTickUnit(
    st: MutableUnitShieldStateV492,
    cur: AuthoritativeUnitShieldSnapshotV492,
    uFacts: readonly ShieldVisualFactV492[],
    numGrant: boolean,
    manaGrant: boolean,
  ): boolean {
    const grantedSum = uFacts
      .filter((f) => f.layer === 'numeric' && f.kind === 'grant')
      .reduce((s, f) => s + Math.max(0, f.amount ?? 0), 0);
    const preNum = cur.numericActive && !(numGrant && grantedSum > 0 && cur.numericAmount <= grantedSum + 1);
    const preMana = cur.manaActive && !manaGrant;
    st.seeded = true;
    st.numericActive = preNum;
    st.numericAmount = preNum ? cur.numericAmount : 0;
    st.maxHp = cur.maxHp;
    st.manaActive = preMana;
    st.manaRatio = preMana ? cur.manaRatio : 0;
    st.tintHex = cur.tintHex;
    if (preNum || preMana) this.telemetry.reentryRestoredCount += 1;
    return !numGrant && !manaGrant && uFacts.length === 0;
  }

  private stepSingleUnitTick(
    unitId: ShieldBeneficiaryUnitIdV492,
    cur: AuthoritativeUnitShieldSnapshotV492,
    frame: number,
    facts: readonly ShieldVisualFactV492[],
    events: readonly CombatEventV4[],
    nowMs: number,
    isReentry: boolean,
    suppressDedicatedOpen: boolean,
  ): void {
    const st = this.units[unitId];
    st.exits = st.exits.filter((e) => e.untilMs > nowMs);
    if (!cur.alive) { this.clearUnit(unitId, false); return; }
    if (isReentry) { this.seedSteadyUnitState(st, cur); return; }

    const uFacts = facts.filter((f) => f.unitId === unitId);
    const numGrant = uFacts.some((f) => f.layer === 'numeric' && f.kind === 'grant');
    const manaGrant = uFacts.some((f) => f.layer === 'mana' && f.kind === 'grant');
    const evBroken = unitId === 'hero' && events.some((e) => e.kind === 'shield_broken');
    if (!st.seeded && this.seedUnseededTickUnit(st, cur, uFacts, numGrant, manaGrant) && !evBroken) return;

    const numAbsorb = uFacts.some((f) => f.layer === 'numeric' && f.kind === 'absorb');
    const manaAbsorb = uFacts.some((f) => f.layer === 'mana' && f.kind === 'absorb');
    const numBreak = evBroken || uFacts.some((f) => f.layer === 'numeric' && f.kind === 'break');
    const manaBreak = uFacts.some((f) => f.layer === 'mana' && f.kind === 'break') || (manaAbsorb && st.manaActive && !cur.manaActive);
    const numExpireFact = uFacts.some((f) => f.layer === 'numeric' && f.kind === 'expire');

    const numOpened = !st.numericActive && (cur.numericActive || numGrant);
    const numRefreshed = st.numericActive && (numGrant || cur.numericAmount > st.numericAmount + 0.5);
    const manaOpened = !st.manaActive && (cur.manaActive || manaGrant) && (manaGrant || nowMs >= st.nextPassiveManaOpenAllowedMs);
    const manaRefreshed = st.manaActive && manaGrant;

    if (numRefreshed || manaRefreshed) this.telemetry.refreshCount += 1;
    if (numOpened || manaOpened) {
      if (!manaGrant && manaOpened) st.nextPassiveManaOpenAllowedMs = nowMs + PASSIVE_MANA_OPEN_COOLDOWN_MS_V492;
      this.telemetry.openCount += 1;
      if (unitId === 'hero') this.telemetry.heroOpenCount += 1; else this.telemetry.mercOpenCount += 1;
      if (!suppressDedicatedOpen) st.openPulse = { startMs: nowMs, untilMs: nowMs + OPEN_PULSE_MS_V492, layer: resolveSustainStyle(numOpened, manaOpened) };
    }
    if (numAbsorb || manaAbsorb) {
      if (st.lastAbsorbFrame !== frame) { st.lastAbsorbFrame = frame; this.telemetry.absorbFlashCount += 1; }
      st.hitFlash = { startMs: nowMs, untilMs: nowMs + HIT_FLASH_MS_V492, layer: resolveSustainStyle(numAbsorb, manaAbsorb) };
    }

    const numEnded = (st.numericActive && !cur.numericActive) || (!st.numericActive && numGrant && !cur.numericActive);
    const manaEnded = (st.manaActive && !cur.manaActive) || (!st.manaActive && manaGrant && !cur.manaActive);
    if (numEnded) this.enqueueExitPulse(st, numBreak ? 'break' : 'expire', 'numeric', nowMs, cur.tintHex, cur.manaActive, !numBreak && !numExpireFact);
    if (manaEnded) this.enqueueExitPulse(st, manaBreak ? 'break' : 'expire', 'mana', nowMs, '#38bdf8', cur.numericActive, false);

    st.numericActive = cur.numericActive; st.numericAmount = cur.numericAmount; st.maxHp = cur.maxHp;
    st.manaActive = cur.manaActive; st.manaRatio = cur.manaRatio; st.tintHex = cur.tintHex;
  }

  getUnitRenderState(unitId: ShieldBeneficiaryUnitIdV492, nowMs: number): UnitShieldRenderSnapshotV492 {
    const st = this.units[unitId];
    const openProg = st.openPulse && nowMs >= st.openPulse.startMs && nowMs < st.openPulse.untilMs
      ? Math.max(0, Math.min(1, (nowMs - st.openPulse.startMs) / OPEN_PULSE_MS_V492))
      : null;
    const hitProg = st.hitFlash && nowMs >= st.hitFlash.startMs && nowMs < st.hitFlash.untilMs
      ? Math.max(0, Math.min(1, (nowMs - st.hitFlash.startMs) / HIT_FLASH_MS_V492))
      : null;
    const activeExits = st.exits
      .filter((e) => nowMs >= e.startMs && nowMs < e.untilMs)
      .map((e) => ({
        kind: e.kind, layer: e.layer, tintHex: e.tintHex, partialLayerOnly: e.partialLayerOnly,
        progress01: Math.max(0, Math.min(1, (nowMs - e.startMs) / Math.max(1, e.untilMs - e.startMs))),
      }));
    return {
      unitId, seeded: st.seeded,
      sustainStyle: resolveSustainStyle(st.numericActive, st.manaActive),
      numericActive: st.numericActive, numericAmount: st.numericAmount, maxHp: st.maxHp,
      manaActive: st.manaActive, manaRatio: st.manaRatio, tintHex: st.tintHex,
      openProgress01: openProg, openLayer: st.openPulse?.layer ?? 'none',
      hitFlashProgress01: hitProg, hitFlashLayer: st.hitFlash?.layer ?? 'none',
      activeExits,
    };
  }
}

function drawFc8PixelOctagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  const ix = Math.round(cx), iy = Math.round(cy);
  const w = Math.max(8, Math.round(rx)), h = Math.max(10, Math.round(ry));
  const cutX = Math.max(3, Math.round(w * 0.34)), cutY = Math.max(3, Math.round(h * 0.28));
  ctx.beginPath();
  ctx.moveTo(ix - w + cutX, iy - h);
  ctx.lineTo(ix + w - cutX, iy - h);
  ctx.lineTo(ix + w, iy - h + cutY);
  ctx.lineTo(ix + w, iy + h - cutY);
  ctx.lineTo(ix + w - cutX, iy + h);
  ctx.lineTo(ix - w + cutX, iy + h);
  ctx.lineTo(ix - w, iy + h - cutY);
  ctx.lineTo(ix - w, iy - h + cutY);
  ctx.closePath();
  ctx.stroke();
}

function drawFc8PixelDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  const ix = Math.round(cx), iy = Math.round(cy);
  const w = Math.max(8, Math.round(rx)), h = Math.max(10, Math.round(ry));
  ctx.beginPath();
  ctx.moveTo(ix, iy - h);
  ctx.lineTo(ix + w, iy);
  ctx.lineTo(ix, iy + h);
  ctx.lineTo(ix - w, iy);
  ctx.closePath();
  ctx.stroke();
  ctx.fillRect(ix - 1, iy - h - 1, 2, 2);
  ctx.fillRect(ix - 1, iy + h - 1, 2, 2);
  ctx.fillRect(ix - w - 1, iy - 1, 2, 2);
  ctx.fillRect(ix + w - 1, iy - 1, 2, 2);
}

function drawHd2dNumericDome(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.88, Math.PI * 2.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.56, rx * 0.90, Math.max(4, ry * 0.28), 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHd2dManaLens(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.quadraticCurveTo(cx + rx * 0.88, cy - ry * 0.18, cx + rx, cy);
  ctx.quadraticCurveTo(cx + rx * 0.88, cy + ry * 0.18, cx, cy + ry);
  ctx.quadraticCurveTo(cx - rx * 0.88, cy + ry * 0.18, cx - rx, cy);
  ctx.quadraticCurveTo(cx - rx * 0.88, cy - ry * 0.18, cx, cy - ry);
  ctx.closePath();
  ctx.stroke();
}

function drawShieldExitsPass(
  ctx: CanvasRenderingContext2D,
  exits: UnitShieldRenderSnapshotV492['activeExits'],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  is8Bit: boolean,
  isHdrPass: boolean,
): void {
  for (const ex of exits) {
    const t = ex.progress01;
    ctx.strokeStyle = ex.tintHex;
    ctx.fillStyle = ex.tintHex;
    if (ex.kind === 'expire') {
      const sc = 1 - t * 0.14;
      ctx.globalAlpha = (1 - t) * (isHdrPass ? 0.18 : 0.32);
      ctx.lineWidth = is8Bit ? 1.5 : 1.6;
      if (is8Bit) {
        if (ex.layer === 'mana') drawFc8PixelDiamond(ctx, cx, cy, rx * sc, ry * sc);
        else drawFc8PixelOctagon(ctx, cx, cy, rx * sc, ry * sc);
      } else if (ex.layer === 'mana') drawHd2dManaLens(ctx, cx, cy, rx * sc, ry * sc);
      else drawHd2dNumericDome(ctx, cx, cy, rx * sc, ry * sc);
      continue;
    }
    const count = is8Bit ? 6 : 8;
    ctx.globalAlpha = (1 - t) * (isHdrPass ? 0.50 : 0.88);
    for (let i = 0; i < count; i++) {
      const ang = (i * Math.PI * 2) / count + 0.28;
      const sx = cx + Math.cos(ang) * rx * (0.78 + t * 0.62);
      const sy = cy + Math.sin(ang) * ry * (0.78 + t * 0.62);
      const sz = Math.max(1.5, (is8Bit ? 3.5 : 4.4) * (1 - t * 0.55));
      if (is8Bit) {
        ctx.fillRect(Math.round(sx - sz * 0.5), Math.round(sy - sz * 0.5), Math.ceil(sz), Math.ceil(sz));
      } else {
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(ang) * sz, sy + Math.sin(ang) * sz);
        ctx.lineTo(sx + Math.cos(ang + 2.1) * sz * 0.7, sy + Math.sin(ang + 2.1) * sz * 0.7);
        ctx.lineTo(sx + Math.cos(ang - 2.1) * sz * 0.7, sy + Math.sin(ang - 2.1) * sz * 0.7);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawSingleUnitShieldPass(
  ctx: CanvasRenderingContext2D,
  snap: UnitShieldRenderSnapshotV492,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: { readonly is8Bit: boolean; readonly staticOnly: boolean; readonly isHdrPass: boolean; readonly frameSeq: number },
): void {
  const { is8Bit, staticOnly, isHdrPass, frameSeq } = opts;
  const breath = staticOnly ? 1 : (1 + Math.sin(frameSeq * 0.12) * 0.025);
  const hitBoost = snap.hitFlashProgress01 !== null ? (1 - snap.hitFlashProgress01) : 0;
  ctx.save();
  if (is8Bit) ctx.imageSmoothingEnabled = false;

  if (snap.sustainStyle !== 'none') {
    const baseAlpha = isHdrPass ? 0.18 : (is8Bit ? 0.36 : 0.26);
    ctx.globalAlpha = Math.min(0.88, baseAlpha + hitBoost * 0.48);
    ctx.lineWidth = is8Bit ? (hitBoost > 0.2 ? 2 : 1.5) : (hitBoost > 0.2 ? 2.4 : 1.7);
    const numCol = hitBoost > 0.35 ? '#fffbeb' : snap.tintHex;
    const manaCol = hitBoost > 0.35 ? '#e0f2fe' : '#38bdf8';
    if (snap.sustainStyle === 'numeric' || snap.sustainStyle === 'dual') {
      ctx.strokeStyle = numCol;
      if (is8Bit) drawFc8PixelOctagon(ctx, cx, cy, rx * breath, ry * breath);
      else drawHd2dNumericDome(ctx, cx, cy, rx * breath, ry * breath);
    }
    if (snap.sustainStyle === 'mana') {
      ctx.strokeStyle = manaCol; ctx.fillStyle = manaCol;
      if (is8Bit) drawFc8PixelDiamond(ctx, cx, cy, rx * breath, ry * breath);
      else drawHd2dManaLens(ctx, cx, cy, rx * breath, ry * breath);
    } else if (snap.sustainStyle === 'dual') {
      ctx.strokeStyle = manaCol; ctx.fillStyle = manaCol;
      if (is8Bit) {
        const ix = Math.round(cx), iy = Math.round(cy), h = Math.round(ry * breath);
        ctx.fillRect(ix - 2, iy - h - 2, 4, 2); ctx.fillRect(ix - 2, iy + h, 4, 2);
      } else {
        for (const [dx, dy] of [[0, -ry], [rx, 0], [0, ry * 0.84], [-rx, 0]] as const) {
          ctx.beginPath(); ctx.arc(cx + dx * breath, cy + dy * breath, 2.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  if (snap.openProgress01 !== null && !staticOnly) {
    const t = snap.openProgress01, scale = 0.72 + t * 0.56;
    ctx.globalAlpha = (1 - t) * (isHdrPass ? 0.52 : 0.84);
    ctx.lineWidth = is8Bit ? 2 : 2.3;
    ctx.strokeStyle = snap.openLayer === 'mana' ? '#7dd3fc' : snap.tintHex;
    ctx.fillStyle = ctx.strokeStyle;
    if (is8Bit) {
      if (snap.openLayer === 'mana') drawFc8PixelDiamond(ctx, cx, cy, rx * scale, ry * scale);
      else drawFc8PixelOctagon(ctx, cx, cy, rx * scale, ry * scale);
    } else if (snap.openLayer === 'mana') drawHd2dManaLens(ctx, cx, cy, rx * scale, ry * scale);
    else { ctx.beginPath(); ctx.ellipse(cx, cy, rx * scale, ry * scale, 0, 0, Math.PI * 2); ctx.stroke(); }
  }

  if (!staticOnly && snap.activeExits.length > 0) {
    drawShieldExitsPass(ctx, snap.activeExits, cx, cy, rx, ry, is8Bit, isHdrPass);
  }
  ctx.restore();
}

export function drawStageUnitShieldsV492(params: {
  readonly sCtx: CanvasRenderingContext2D;
  readonly eCtx?: CanvasRenderingContext2D | null;
  readonly controller: StageShieldVisualControllerV492;
  readonly units: readonly any[];
  readonly getUnitAnchors: (u: any, projPt: any, is8Bit: boolean) => { sx: number; chestY: number; footY: number };
  readonly projPt: (x: number, lane: number) => { sx: number; sy: number; sc?: number };
  readonly is8Bit: boolean;
  readonly lowFxMode: boolean;
  readonly powerSaveMode: boolean;
  readonly nowMs: number;
  readonly frameSeq: number;
}): number {
  const { sCtx, eCtx, controller, units, getUnitAnchors, projPt, is8Bit, lowFxMode, powerSaveMode, nowMs, frameSeq } = params;
  const staticOnly = Boolean(lowFxMode || powerSaveMode);
  let drawn = 0;
  for (const [stageId, unitKey] of [['sorc', 'hero'], ['merc', 'merc']] as const) {
    const u = units.find((it) => it && it.id === stageId && it.phase !== 'dead');
    if (!u) continue;
    const snap = controller.getUnitRenderState(unitKey, nowMs);
    if (snap.sustainStyle === 'none' && snap.openProgress01 === null && snap.activeExits.length === 0) continue;
    const anc = getUnitAnchors(u, projPt, is8Bit);
    const p = projPt(u.x, u.lane);
    const sc = Math.max(0.78, Math.min(1.32, (u.scale || 1) * (p.sc ?? 1)));
    const rx = is8Bit ? Math.round(16 * Math.min(1.15, u.scale || 1)) : Math.round(21 * sc);
    const ry = is8Bit ? Math.round(22 * Math.min(1.15, u.scale || 1)) : Math.round(30 * sc);
    const cy = is8Bit ? Math.round(anc.footY - ry - 2) : Math.round(anc.footY - ry - 4);
    drawSingleUnitShieldPass(sCtx, snap, anc.sx, cy, rx, ry, { is8Bit, staticOnly, isHdrPass: false, frameSeq });
    if (!is8Bit && !staticOnly && eCtx) {
      drawSingleUnitShieldPass(eCtx, snap, anc.sx, cy, rx, ry, { is8Bit: false, staticOnly: false, isHdrPass: true, frameSeq });
    }
    drawn += 1;
  }
  return drawn;
}

export function drawOverheadPlateShieldMarkV492(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly unit: {
    readonly numericShield?: number;
    readonly maxHp?: number;
    readonly manaShieldActive?: boolean;
    readonly color?: string;
  };
  readonly bx: number;
  readonly by: number;
  readonly bw: number;
  readonly is8Bit: boolean;
}): void {
  const { ctx, unit, bx, by, bw, is8Bit } = params;
  const numShield = Math.max(0, Number(unit.numericShield ?? 0));
  const manaActive = Boolean(unit.manaShieldActive);
  if (!(numShield > 0) && !manaActive) return;

  ctx.save();
  if (is8Bit) ctx.imageSmoothingEnabled = false;
  if (numShield > 0) {
    const ratio = Math.max(0.12, Math.min(1, numShield / Math.max(1, Number(unit.maxHp || 1))));
    const sw = Math.max(3, Math.round(bw * ratio));
    ctx.fillStyle = '#09131c';
    ctx.fillRect(bx - 1, by - 3, sw + 2, 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(bx, by - 3, sw, 2);
    const pipX = bx + bw + 3;
    const pipY = by + 1;
    ctx.fillStyle = '#090807';
    ctx.fillRect(pipX - 1, pipY - 1, 5, 6);
    ctx.fillStyle = unit.color || '#bae6fd';
    ctx.fillRect(pipX, pipY, 3, 4);
  }
  if (manaActive) {
    const mx = bx - 4;
    const my = by + 6;
    ctx.fillStyle = '#38bdf8';
    if (is8Bit) {
      ctx.fillRect(mx - 1, my - 1, 3, 3);
    } else {
      ctx.beginPath();
      ctx.moveTo(mx, my - 2.5);
      ctx.lineTo(mx + 2.5, my);
      ctx.lineTo(mx, my + 2.5);
      ctx.lineTo(mx - 2.5, my);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
