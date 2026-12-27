/**
 * PerpetualDusk V4.8 · M02 Zero-DOM Visual Action Cadence Governor & Melee Dwell State Machine
 * (`src/render-stage/v48VisualCadenceGovernor.ts` · Spec §6.2 <= 450 lines / T06 / T17)
 */

export const ENGAGE_DURATION_MS_V48 = 160;
export const RECOVER_DURATION_MS_V48 = 160;
export const MELEE_STANDOFF_OFFSET_X_V48 = 0.74;
export const STAGE_MIN_X_DEFAULT_V48 = 1.2;
export const STAGE_MAX_X_DEFAULT_V48 = 10.8;
export const FLURRY_ENTER_BELOW_MS_V48 = 210;
export const FLURRY_EXIT_AT_OR_ABOVE_MS_V48 = 240;
export const FLURRY_MIN_BEAT_INTERVAL_MS_V48 = 190;
export const RECOVER_GRACE_AFTER_EXPECTED_NEXT_MS_V48 = 40;
export const DISCRETE_MAX_TORSO_MICRO_PX_V48 = 3;
export const EMPHASIS_RING_DURATION_MS_V48 = 360;

export type CadenceModeV48 = 'Idle' | 'Engaging' | 'Discrete' | 'Flurry' | 'Recovering';
export type DiscreteSubphaseV48 = 'none' | 'windup' | 'release' | 'follow_through';
export type UnitCleanupReasonV48 =
  | 'death' | 'revive' | 'switch_hero' | 'shapeshift' | 'switch_mastery' | 'unequip' | 'leave_battle';
export type AccentKindV48 =
  | 'slot_U' | 'slot_T' | 'catalysis_2B' | 'bleed_rend_4B' | 'hex_collapse_2C' | 'major_gear_nova';

export interface CadenceActionStartFactV48 {
  readonly actionInstanceId: string; readonly totalActionFrames: number; readonly isMelee: boolean;
  readonly lane: number; readonly targetId?: string | null; readonly targetX?: number | null;
}
export interface CadenceAccentFactV48 {
  readonly accentId: string; readonly kind: AccentKindV48; readonly targetId: string;
}
export interface UnitCadenceStepInputV48 {
  readonly unitId: string; readonly isMercenary?: boolean; readonly masteryRouteKey?: string;
  readonly formationX: number; readonly formationLane: number; readonly hasLivingEnemies: boolean;
  readonly leadEnemyX?: number | null; readonly leadEnemyLane?: number | null;
  readonly startedActions?: readonly CadenceActionStartFactV48[];
  readonly accentEvents?: readonly CadenceAccentFactV48[];
  readonly forceRecover?: 'wave_cleared' | 'switched_ranged' | 'cancelled' | null;
}
export interface CadenceGlobalStepInputV48 {
  readonly dtMs: number; readonly speed: number; readonly paused?: boolean;
  readonly resumedFromBackground?: boolean; readonly mergeEnabled?: boolean;
  readonly stageMinX?: number; readonly stageMaxX?: number; readonly units: readonly UnitCadenceStepInputV48[];
}
export interface EmphasisRingStateV48 {
  readonly key: string; readonly targetId: string; readonly kind: AccentKindV48;
  readonly lastAccentId: string; ageMs: number; readonly durationMs: number;
}

export interface UnitCadenceSnapshotV48 {
  readonly unitId: string;
  readonly mode: CadenceModeV48;
  readonly cadenceStyle: 'none' | 'Discrete' | 'Flurry';
  readonly discreteSubphase: DiscreteSubphaseV48;
  readonly actionProgress01: number;
  readonly smoothX: number;
  readonly smoothLane: number;
  readonly isMeleeEngaged: boolean;
  readonly torsoMicroOffsetPx: number;
  readonly showAttackPose: boolean;
  readonly arcPolarity: 0 | 1;
  readonly ordinaryBeatFiredThisStep: boolean;
  readonly accentsFiredThisStep: readonly CadenceAccentFactV48[];
  readonly totalOrdinaryBeats: number;
  readonly totalAccentsFired: number;
  readonly mergedVisualActionCount: number;
  readonly retreatToFormationCount: number;
}

interface InternalUnitStateV48 {
  readonly unitId: string;
  mode: CadenceModeV48;
  cadenceStyle: 'none' | 'Discrete' | 'Flurry';
  formationX: number;
  formationLane: number;
  smoothX: number;
  smoothLane: number;
  transitionStartX: number;
  transitionStartLane: number;
  transitionElapsedMs: number;
  isMeleeEngaged: boolean;
  lastTargetX: number;
  lastTargetLane: number;
  currentActionId: string | null;
  currentActionFrames: number;
  currentActionWallMs: number;
  elapsedSinceActionStartMs: number;
  msSinceLastOrdinaryBeat: number;
  hasPendingFlurryAction: boolean;
  arcPolarity: 0 | 1;
  totalOrdinaryBeats: number;
  totalAccentsFired: number;
  mergedVisualActionCount: number;
  retreatToFormationCount: number;
  readonly seenActionIds: Set<string>;
  readonly seenAccentIds: Set<string>;
}

const MELEE_HERO_ROUTES_V48: ReadonlySet<string> = new Set(['4A', '4B', '4C', '5B', '6B', '6C', '8B']);

export function computeActionWallMsV48(totalActionFrames: number, speed: number): number {
  return (Math.max(1, Number(totalActionFrames) || 1) * 40) / Math.max(0.05, Number(speed) || 1);
}

export function isMeleeVanguardRouteV48(routeKey?: string, isMercMelee = false): boolean {
  if (isMercMelee) return true;
  return Boolean(routeKey && MELEE_HERO_ROUTES_V48.has(routeKey.slice(0, 2).toUpperCase()));
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothStep01(t: number): number {
  const c = clampNum(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function resolveDiscreteSubphase(progress01: number) {
  const p = clampNum(progress01, 0, 1);
  if (p < 0.35) {
    return { subphase: 'windup' as const, torsoMicroOffsetPx: clampNum(-3 * (p / 0.35), -3, 3), showPose: false };
  }
  if (p < 0.80) {
    const local = (p - 0.35) / 0.45;
    return { subphase: 'release' as const, torsoMicroOffsetPx: clampNum(3 * (1 - 0.5 * local), -3, 3), showPose: true };
  }
  return { subphase: 'follow_through' as const, torsoMicroOffsetPx: clampNum(1.5 * (1 - (p - 0.80) / 0.20), -3, 3), showPose: false };
}

function selectNextCadenceStyle(
  prevStyle: 'none' | 'Discrete' | 'Flurry',
  actionWallMs: number,
  mergeEnabled: boolean,
): 'Discrete' | 'Flurry' {
  if (!mergeEnabled) return 'Discrete';
  if (prevStyle === 'Flurry') return actionWallMs >= FLURRY_EXIT_AT_OR_ABOVE_MS_V48 ? 'Discrete' : 'Flurry';
  return actionWallMs < FLURRY_ENTER_BELOW_MS_V48 ? 'Flurry' : 'Discrete';
}

function rememberBoundedId(set: Set<string>, id: string): void {
  set.add(id);
  if (set.size > 256) {
    const first = set.values().next().value;
    if (first !== undefined) set.delete(first);
  }
}

export class VisualActionCadenceGovernorV48 {
  private readonly units = new Map<string, InternalUnitStateV48>();
  private readonly emphasisRings = new Map<string, EmphasisRingStateV48>();
  private visualStyle = 'hd2d_diorama';
  private lastSpeed = 1;

  getVisualStyle(): string { return this.visualStyle; }

  switchVisualStyle(nextStyle: string): void {
    if (typeof nextStyle === 'string' && nextStyle.length > 0) this.visualStyle = nextStyle;
  }

  getActiveEmphasisRings(): readonly EmphasisRingStateV48[] { return [...this.emphasisRings.values()]; }

  clearUnit(unitId: string, _reason: UnitCleanupReasonV48): void { this.units.delete(unitId); }

  onWaveClear(): void {
    this.emphasisRings.clear();
    for (const st of this.units.values()) {
      this.beginRecovery(st, false);
      st.hasPendingFlurryAction = false;
    }
  }

  leaveBattle(): void {
    this.units.clear();
    this.emphasisRings.clear();
  }

  step(input: CadenceGlobalStepInputV48): ReadonlyMap<string, UnitCadenceSnapshotV48> {
    const safeSpeed = Math.max(0.05, Number(input.speed) || 1);
    const mergeEnabled = input.mergeEnabled !== false;
    const minX = input.stageMinX ?? STAGE_MIN_X_DEFAULT_V48;
    const maxX = input.stageMaxX ?? STAGE_MAX_X_DEFAULT_V48;

    if (safeSpeed !== this.lastSpeed) {
      this.rescaleInFlightActionsForSpeed(safeSpeed);
      this.lastSpeed = safeSpeed;
    }
    const effectiveDtMs = input.paused || input.resumedFromBackground ? 0 : Math.max(0, Number(input.dtMs) || 0);
    if (input.resumedFromBackground) this.discardStaleBacklogOnResume();
    this.advanceEmphasisRings(effectiveDtMs);

    const snapshots = new Map<string, UnitCadenceSnapshotV48>();
    for (const uIn of input.units) {
      const st = this.ensureUnit(uIn);
      snapshots.set(uIn.unitId, this.stepSingleUnit(st, uIn, effectiveDtMs, safeSpeed, mergeEnabled, minX, maxX, Boolean(input.paused)));
    }
    return snapshots;
  }

  private ensureUnit(uIn: UnitCadenceStepInputV48): InternalUnitStateV48 {
    let st = this.units.get(uIn.unitId);
    if (!st) {
      st = {
        unitId: uIn.unitId, mode: 'Idle', cadenceStyle: 'none',
        formationX: uIn.formationX, formationLane: uIn.formationLane,
        smoothX: uIn.formationX, smoothLane: uIn.formationLane,
        transitionStartX: uIn.formationX, transitionStartLane: uIn.formationLane, transitionElapsedMs: 0,
        isMeleeEngaged: false, lastTargetX: uIn.formationX, lastTargetLane: uIn.formationLane,
        currentActionId: null, currentActionFrames: 0, currentActionWallMs: 0, elapsedSinceActionStartMs: 0,
        msSinceLastOrdinaryBeat: FLURRY_MIN_BEAT_INTERVAL_MS_V48, hasPendingFlurryAction: false,
        arcPolarity: 0, totalOrdinaryBeats: 0, totalAccentsFired: 0, mergedVisualActionCount: 0, retreatToFormationCount: 0,
        seenActionIds: new Set(), seenAccentIds: new Set(),
      };
      this.units.set(uIn.unitId, st);
    }
    st.formationX = uIn.formationX;
    st.formationLane = uIn.formationLane;
    return st;
  }

  private rescaleInFlightActionsForSpeed(nextSpeed: number): void {
    for (const st of this.units.values()) {
      if (st.currentActionFrames > 0 && st.currentActionWallMs > 0) {
        const ratio = clampNum(st.elapsedSinceActionStartMs / st.currentActionWallMs, 0, 2);
        st.currentActionWallMs = computeActionWallMsV48(st.currentActionFrames, nextSpeed);
        st.elapsedSinceActionStartMs = ratio * st.currentActionWallMs;
      }
    }
  }

  private discardStaleBacklogOnResume(): void {
    this.emphasisRings.clear();
    for (const st of this.units.values()) st.hasPendingFlurryAction = false;
  }

  private advanceEmphasisRings(dtMs: number): void {
    if (dtMs <= 0) return;
    for (const [key, ring] of this.emphasisRings.entries()) {
      ring.ageMs += dtMs;
      if (ring.ageMs >= ring.durationMs) this.emphasisRings.delete(key);
    }
  }

  private beginRecovery(st: InternalUnitStateV48, countRetreat: boolean): void {
    if (st.mode === 'Idle' || st.mode === 'Recovering') return;
    const wasEngaged = st.isMeleeEngaged;
    st.mode = 'Recovering';
    st.cadenceStyle = 'none';
    st.isMeleeEngaged = false;
    st.currentActionId = null;
    st.hasPendingFlurryAction = false;
    st.transitionStartX = st.smoothX;
    st.transitionStartLane = st.smoothLane;
    st.transitionElapsedMs = 0;
    if (wasEngaged && countRetreat) st.retreatToFormationCount += 1;
  }

  private ingestAccents(st: InternalUnitStateV48, accents?: readonly CadenceAccentFactV48[]): CadenceAccentFactV48[] {
    if (!accents || accents.length === 0) return [];
    const fired: CadenceAccentFactV48[] = [];
    for (const acc of accents) {
      if (st.seenAccentIds.has(acc.accentId)) continue;
      rememberBoundedId(st.seenAccentIds, acc.accentId);
      const ringKey = `${acc.targetId}::${acc.kind}`;
      this.emphasisRings.set(ringKey, {
        key: ringKey, targetId: acc.targetId, kind: acc.kind,
        lastAccentId: acc.accentId, ageMs: 0, durationMs: EMPHASIS_RING_DURATION_MS_V48,
      });
      st.totalAccentsFired += 1;
      fired.push(acc);
    }
    return fired;
  }

  private stepSingleUnit(
    st: InternalUnitStateV48, uIn: UnitCadenceStepInputV48, dtMs: number, speed: number,
    mergeEnabled: boolean, minX: number, maxX: number, paused: boolean,
  ): UnitCadenceSnapshotV48 {
    st.elapsedSinceActionStartMs += dtMs;
    st.msSinceLastOrdinaryBeat += dtMs;
    const accentsFired = paused ? [] : this.ingestAccents(st, uIn.accentEvents);
    if (uIn.forceRecover || !uIn.hasLivingEnemies) {
      const countRetreat = Boolean(uIn.hasLivingEnemies && uIn.forceRecover !== 'wave_cleared');
      this.beginRecovery(st, countRetreat);
    }
    let ordinaryBeatFired = false;
    const newActions = (uIn.startedActions ?? []).filter(a => !st.seenActionIds.has(a.actionInstanceId));
    if (!paused && newActions.length > 0 && !uIn.forceRecover && uIn.hasLivingEnemies) {
      ordinaryBeatFired = this.consumeNewActions(st, uIn, newActions, speed, mergeEnabled, minX, maxX);
    }
    if (!paused && !ordinaryBeatFired && st.cadenceStyle === 'Flurry' && st.hasPendingFlurryAction) {
      if (st.msSinceLastOrdinaryBeat >= FLURRY_MIN_BEAT_INTERVAL_MS_V48) {
        ordinaryBeatFired = this.fireOrdinaryBeat(st, true);
        st.hasPendingFlurryAction = false;
      }
    }
    this.updateSpatialAndRecovery(st, uIn, dtMs, minX, maxX);
    return this.buildUnitSnapshot(st, ordinaryBeatFired, accentsFired);
  }

  private consumeNewActions(
    st: InternalUnitStateV48, uIn: UnitCadenceStepInputV48, newActions: readonly CadenceActionStartFactV48[],
    speed: number, mergeEnabled: boolean, minX: number, maxX: number,
  ): boolean {
    let beatFired = false;
    for (const act of newActions) {
      rememberBoundedId(st.seenActionIds, act.actionInstanceId);
      const wallMs = computeActionWallMsV48(act.totalActionFrames, speed);
      const prevStyle = st.cadenceStyle;
      const nextStyle = selectNextCadenceStyle(prevStyle, wallMs, mergeEnabled);
      st.currentActionId = act.actionInstanceId;
      st.currentActionFrames = act.totalActionFrames;
      st.currentActionWallMs = wallMs;
      st.elapsedSinceActionStartMs = 0;
      st.cadenceStyle = nextStyle;
      this.applyActionEngagement(st, uIn, act, nextStyle, minX, maxX);
      beatFired = this.applyActionBeat(st, prevStyle, nextStyle, beatFired);
    }
    return beatFired;
  }

  private applyActionEngagement(
    st: InternalUnitStateV48, uIn: UnitCadenceStepInputV48, act: CadenceActionStartFactV48,
    nextStyle: 'Discrete' | 'Flurry', minX: number, maxX: number,
  ): void {
    const canMelee = act.isMelee && (act.isMelee || isMeleeVanguardRouteV48(uIn.masteryRouteKey, Boolean(uIn.isMercenary)));
    if (!canMelee || !uIn.hasLivingEnemies) {
      if (st.isMeleeEngaged) this.beginRecovery(st, false);
      if (st.mode !== 'Recovering') st.mode = nextStyle;
      return;
    }
    const rawLeadX = act.targetX ?? uIn.leadEnemyX ?? st.lastTargetX;
    st.lastTargetX = clampNum(rawLeadX - MELEE_STANDOFF_OFFSET_X_V48, minX, maxX);
    st.lastTargetLane = act.lane ?? uIn.leadEnemyLane ?? st.formationLane;
    if (!st.isMeleeEngaged) {
      st.isMeleeEngaged = true;
      st.mode = 'Engaging';
      st.transitionStartX = st.smoothX;
      st.transitionStartLane = st.smoothLane;
      st.transitionElapsedMs = 0;
    } else if (st.mode !== 'Engaging') {
      st.mode = nextStyle;
    }
  }

  private applyActionBeat(
    st: InternalUnitStateV48, prevStyle: 'none' | 'Discrete' | 'Flurry',
    nextStyle: 'Discrete' | 'Flurry', beatAlreadyFired: boolean,
  ): boolean {
    if (nextStyle === 'Discrete') {
      st.hasPendingFlurryAction = false;
      return beatAlreadyFired ? true : this.fireOrdinaryBeat(st, false);
    }
    const enteringFlurry = prevStyle !== 'Flurry';
    if (!beatAlreadyFired && (enteringFlurry || st.msSinceLastOrdinaryBeat >= FLURRY_MIN_BEAT_INTERVAL_MS_V48)) {
      st.hasPendingFlurryAction = false;
      return this.fireOrdinaryBeat(st, !enteringFlurry);
    }
    st.hasPendingFlurryAction = true;
    st.mergedVisualActionCount += 1;
    return beatAlreadyFired;
  }

  private fireOrdinaryBeat(st: InternalUnitStateV48, flipArc: boolean): boolean {
    st.msSinceLastOrdinaryBeat = 0;
    st.totalOrdinaryBeats += 1;
    if (flipArc) st.arcPolarity = st.arcPolarity === 0 ? 1 : 0;
    return true;
  }

  private updateSpatialAndRecovery(
    st: InternalUnitStateV48, uIn: UnitCadenceStepInputV48, dtMs: number, minX: number, maxX: number,
  ): void {
    if (st.isMeleeEngaged && uIn.hasLivingEnemies && uIn.leadEnemyX !== undefined && uIn.leadEnemyX !== null) {
      st.lastTargetX = clampNum(uIn.leadEnemyX - MELEE_STANDOFF_OFFSET_X_V48, minX, maxX);
    }
    if (st.mode === 'Engaging') {
      st.transitionElapsedMs += dtMs;
      const k = smoothStep01(st.transitionElapsedMs / ENGAGE_DURATION_MS_V48);
      st.smoothX = st.transitionStartX + (st.lastTargetX - st.transitionStartX) * k;
      st.smoothLane = st.transitionStartLane + (st.lastTargetLane - st.transitionStartLane) * k;
      if (st.transitionElapsedMs >= ENGAGE_DURATION_MS_V48) {
        st.smoothX = st.lastTargetX;
        st.smoothLane = st.lastTargetLane;
        st.mode = st.cadenceStyle === 'none' ? 'Discrete' : st.cadenceStyle;
      }
    } else if (st.isMeleeEngaged && dtMs > 0) {
      const blend = clampNum(dtMs / 120, 0, 1);
      st.smoothX += (st.lastTargetX - st.smoothX) * blend;
      st.smoothLane += (st.lastTargetLane - st.smoothLane) * blend;
    }
    if (st.currentActionId !== null && st.currentActionWallMs > 0) {
      if (st.elapsedSinceActionStartMs >= st.currentActionWallMs + RECOVER_GRACE_AFTER_EXPECTED_NEXT_MS_V48) {
        if (st.isMeleeEngaged) this.beginRecovery(st, true);
        else { st.mode = 'Idle'; st.cadenceStyle = 'none'; st.currentActionId = null; st.hasPendingFlurryAction = false; }
      }
    }
    if (st.mode === 'Recovering') {
      st.transitionElapsedMs += dtMs;
      const k = smoothStep01(st.transitionElapsedMs / RECOVER_DURATION_MS_V48);
      st.smoothX = st.transitionStartX + (st.formationX - st.transitionStartX) * k;
      st.smoothLane = st.transitionStartLane + (st.formationLane - st.transitionStartLane) * k;
      if (st.transitionElapsedMs >= RECOVER_DURATION_MS_V48) {
        st.smoothX = st.formationX;
        st.smoothLane = st.formationLane;
        st.mode = 'Idle';
      }
    } else if (!st.isMeleeEngaged && st.mode === 'Idle') {
      st.smoothX = st.formationX;
      st.smoothLane = st.formationLane;
    }
  }

  private buildUnitSnapshot(
    st: InternalUnitStateV48, ordinaryBeatFiredThisStep: boolean, accentsFiredThisStep: readonly CadenceAccentFactV48[],
  ): UnitCadenceSnapshotV48 {
    const progress01 = st.currentActionWallMs > 0 ? clampNum(st.elapsedSinceActionStartMs / st.currentActionWallMs, 0, 1) : 0;
    let discreteSubphase: DiscreteSubphaseV48 = 'none';
    let torsoMicroOffsetPx = 0;
    let showAttackPose = false;
    if (st.cadenceStyle === 'Discrete' && st.currentActionId !== null && st.elapsedSinceActionStartMs <= st.currentActionWallMs) {
      const sub = resolveDiscreteSubphase(progress01);
      discreteSubphase = sub.subphase;
      torsoMicroOffsetPx = sub.torsoMicroOffsetPx;
      showAttackPose = sub.showPose;
    } else if (st.cadenceStyle === 'Flurry' && st.currentActionId !== null) {
      showAttackPose = true;
      torsoMicroOffsetPx = st.arcPolarity === 0 ? 1.5 : -1.5;
    }
    return {
      unitId: st.unitId, mode: st.mode, cadenceStyle: st.cadenceStyle, discreteSubphase,
      actionProgress01: progress01, smoothX: st.smoothX, smoothLane: st.smoothLane,
      isMeleeEngaged: st.isMeleeEngaged, torsoMicroOffsetPx, showAttackPose, arcPolarity: st.arcPolarity,
      ordinaryBeatFiredThisStep, accentsFiredThisStep, totalOrdinaryBeats: st.totalOrdinaryBeats,
      totalAccentsFired: st.totalAccentsFired, mergedVisualActionCount: st.mergedVisualActionCount,
      retreatToFormationCount: st.retreatToFormationCount,
    };
  }
}
