/**
 * V3 Page 14 (`14 征战`) 3-Scope × 3-Dimension Combat Ledger, Bounded Buffers & 5s Death Recap
 * (`src/core-sim/v3/battleLedger.ts`)
 *
 * Implements Q103, Q104, Q123 across AUTOMATION.md §实战投影, UI.md §14 征战, and README.md §S2:
 *  - Three Aggregation Scopes (`三视图`):
 *      1. `encounter` (`当前战斗`)
 *      2. `recent60s` (`近60秒`, backed by 60 ring buckets × 25F = 1500F sliding window)
 *      3. `session` (`整次挂机`, unbounded running totals independent of log buffer truncation!)
 *  - Three Orthogonal Dimensions (`三维实战分账；维内不重计`):
 *      1. `byElement`: `[phys, fire, cold, light, poison, magic]`
 *      2. `bySource`: unique `${actualActorUnitId}::${actionKey}` (`按实际单位及动作键唯一归档`)
 *      3. `byMode`: strict first-match priority `reflect -> reaction -> dot -> triggered -> direct`
 *         (`方式按反伤→反应→持续→触发→直接首个匹配`)
 *  - Conservation Invariant (`Q103`):
 *      In every view, `sum(byElement) === sum(bySource) === sum(byMode) === totalEffectiveDamage`
 *      within IEEE-754 Float64 tolerance. Overkill, enemy ward absorbed sub-total, and immune-blocked
 *      damage are tracked in separate non-additive auxiliary fields (`过杀、盾吸收细分不重复相加`).
 *  - Bounded Telemetry Ring Buffers (`Q123`):
 *      * `detailedEventsBuffer`: circular buffer capped at `512` events (`详细事件512条`)
 *      * `recentIncomingDamageBuffer`: circular buffer capped at `128` entries (`近期承伤128条`)
 *  - 5-Second Death Recap (`Q104`):
 *      Extracts incoming damage sequence in `[deathFrame - 125, deathFrame]` (`最后5秒`), resistance & state
 *      transitions, potion/skill cooldown snapshots, and Life/Mana/Ward before & after, explicitly flagging
 *      missing/truncated records (`缺记录标缺失`, never fabricating causality!).
 */

import { cloneVec6, sumVec6, zeroVec6 } from './combatMath';
import {
  CombatEventV3,
  V3_FRAMES_PER_SECOND,
  Vec6,
} from './types';

export const RECENT_WINDOW_SECONDS_V3 = 60 as const;
export const FRAMES_PER_RING_BUCKET_V3 = V3_FRAMES_PER_SECOND; // 25F = 1s
export const MAX_DETAILED_EVENTS_BUFFER_V3 = 512 as const;
export const MAX_RECENT_INCOMING_BUFFER_V3 = 128 as const;
export const DEATH_RECAP_WINDOW_FRAMES_V3 = 125 as const; // 5s * 25F = 125F

export type LedgerDeliveryModeV3 = 'reflect' | 'reaction' | 'dot' | 'triggered' | 'direct';

export const LEDGER_DELIVERY_MODES_ORDER_V3: readonly LedgerDeliveryModeV3[] = [
  'reflect',
  'reaction',
  'dot',
  'triggered',
  'direct',
] as const;

/**
 * First-match classification: `反伤 → 反应 → 持续 → 触发 → 直接` (`AUTOMATION.md §实战投影`)
 */
export function classifyLedgerDeliveryModeV3(params: {
  eventKind: CombatEventV3['kind'];
  tags: readonly string[];
  depth: number;
}): LedgerDeliveryModeV3 {
  if (params.eventKind === 'reflect' || params.tags.includes('reflect')) {
    return 'reflect';
  }
  if (params.eventKind === 'reaction' || params.tags.includes('reaction')) {
    return 'reaction';
  }
  if (params.eventKind === 'dot_tick' || params.tags.includes('dot')) {
    return 'dot';
  }
  if (params.depth >= 1 || params.tags.includes('triggered_spell') || params.tags.includes('trigger')) {
    return 'triggered';
  }
  return 'direct';
}

export interface CombatLedgerSliceV3 {
  totalEffectiveDamage: number;
  byElement: Vec6;
  bySource: Record<string, number>;
  byMode: Record<LedgerDeliveryModeV3, number>;
  /** Auxiliary non-additive breakdowns (`过杀、盾吸收细分不重复相加`) */
  auxiliaryNonAdditive: {
    overkillTotal: number;
    enemyWardAbsorbedSubTotal: number;
    immuneBlockedTotal: number;
  };
}

export function createEmptyLedgerSliceV3(): CombatLedgerSliceV3 {
  return {
    totalEffectiveDamage: 0,
    byElement: zeroVec6(),
    bySource: {},
    byMode: {
      reflect: 0,
      reaction: 0,
      dot: 0,
      triggered: 0,
      direct: 0,
    },
    auxiliaryNonAdditive: {
      overkillTotal: 0,
      enemyWardAbsorbedSubTotal: 0,
      immuneBlockedTotal: 0,
    },
  };
}

function addDamageSampleToSlice(
  slice: CombatLedgerSliceV3,
  sample: {
    effectiveDamageTotal: number;
    effectiveByElem: Vec6;
    sourceKey: string;
    mode: LedgerDeliveryModeV3;
    overkill: number;
    wardAbsorbed: number;
    immuneBlocked: number;
  }
): void {
  if (sample.effectiveDamageTotal > 0) {
    slice.totalEffectiveDamage += sample.effectiveDamageTotal;
    for (let i = 0; i < 6; i++) {
      slice.byElement[i] += sample.effectiveByElem[i];
    }
    slice.bySource[sample.sourceKey] =
      (slice.bySource[sample.sourceKey] ?? 0) + sample.effectiveDamageTotal;
    slice.byMode[sample.mode] += sample.effectiveDamageTotal;
  }
  slice.auxiliaryNonAdditive.overkillTotal += Math.max(0, sample.overkill);
  slice.auxiliaryNonAdditive.enemyWardAbsorbedSubTotal += Math.max(0, sample.wardAbsorbed);
  slice.auxiliaryNonAdditive.immuneBlockedTotal += Math.max(0, sample.immuneBlocked);
}

interface OneSecondRingBucketV3 {
  bucketSecondIndex: number;
  slice: CombatLedgerSliceV3;
}

export interface IncomingDamageTelemetryEntryV3 {
  seq: number;
  frame: number;
  attackerId: string;
  actionId: string;
  rawByElem: Vec6;
  postMitigationDamage: number;
  sharedToSummons: number;
  wardAbsorbed: number;
  manaShieldAbsorbed: number;
  lifeLost: number;
  vitalsBefore: { life: number; mana: number; ward: number };
  vitalsAfter: { life: number; mana: number; ward: number };
  /** Nullable to test missing-telemetry reporting (`缺记录标缺失`) */
  resistancesPctPtsSnapshot: Vec6 | null;
  activeStatesSnapshot: readonly string[] | null;
  potionAndCooldownSnapshot: Readonly<Record<string, number>> | null;
}

export interface DeathRecap5sReportV3 {
  deathFrame: number;
  windowStartFrame: number;
  entries: IncomingDamageTelemetryEntryV3[];
  totalLifeLostIn5s: number;
  totalWardAbsorbedIn5s: number;
  totalManaShieldAbsorbedIn5s: number;
  resistanceTransitions: Array<{ frame: number; resistancesPctPts: Vec6 }>;
  stateTransitions: Array<{ frame: number; states: readonly string[] }>;
  finalPotionAndCooldowns: Readonly<Record<string, number>> | 'missing';
  /** Explicitly true when buffer eviction or missing telemetry omitted older/partial records in the 5s window */
  hasMissingRecords: boolean;
  missingFields: string[];
}

export interface BattleLedgerProjectionV3 {
  currentFrame: number;
  encounter: CombatLedgerSliceV3;
  recent60s: CombatLedgerSliceV3;
  session: CombatLedgerSliceV3;
  detailedEventsRecordedTotal: number;
  detailedEventsBufferLength: number;
  incomingHitsRecordedTotal: number;
  incomingHitsBufferLength: number;
}

export class BattleAnalyticsLedgerV3 {
  private _encounter: CombatLedgerSliceV3 = createEmptyLedgerSliceV3();
  private _session: CombatLedgerSliceV3 = createEmptyLedgerSliceV3();
  private _ring60: Array<OneSecondRingBucketV3 | null> = Array.from(
    { length: RECENT_WINDOW_SECONDS_V3 },
    () => null
  );

  private _eventsBuffer: CombatEventV3[] = [];
  private _eventsHead = 0;
  private _eventsTotalRecorded = 0;

  private _incomingBuffer: IncomingDamageTelemetryEntryV3[] = [];
  private _incomingHead = 0;
  private _incomingTotalRecorded = 0;
  private _lastEvictedIncomingFrame = -1;

  private _latestFrame = 0;

  resetEncounter(): void {
    this._encounter = createEmptyLedgerSliceV3();
  }

  advanceClockToFrame(frame: number): void {
    if (frame > this._latestFrame) {
      this._latestFrame = frame;
    }
  }

  recordEvent(ev: CombatEventV3): void {
    if (ev.frame > this._latestFrame) {
      this._latestFrame = ev.frame;
    }
    this._eventsTotalRecorded += 1;
    if (this._eventsBuffer.length < MAX_DETAILED_EVENTS_BUFFER_V3) {
      this._eventsBuffer.push(ev);
    } else {
      this._eventsBuffer[this._eventsHead] = ev;
      this._eventsHead = (this._eventsHead + 1) % MAX_DETAILED_EVENTS_BUFFER_V3;
    }
  }

  recordEvents(events: readonly CombatEventV3[]): void {
    for (const ev of events) this.recordEvent(ev);
  }

  getDetailedEventsChronological(): CombatEventV3[] {
    if (this._eventsBuffer.length < MAX_DETAILED_EVENTS_BUFFER_V3) {
      return [...this._eventsBuffer];
    }
    return [
      ...this._eventsBuffer.slice(this._eventsHead),
      ...this._eventsBuffer.slice(0, this._eventsHead),
    ];
  }

  /**
   * Records an outgoing damage resolution into `encounter`, `recent60s` (60x1s ring), and `session`.
   * Proportions effective elemental breakdown strictly to `actualEffectiveDealt` (excluding overkill)
   * so all 3 axes (`element`, `source`, `mode`) sum to `totalEffectiveDamage` with zero double-counting!
   */
  recordOutgoingDamageSample(params: {
    frame: number;
    actorId: string;
    actionId: string;
    eventKind: CombatEventV3['kind'];
    tags: readonly string[];
    depth: number;
    postMitigationByElem: Vec6;
    actualEffectiveDealt: number;
    wardAbsorbed: number;
    overkill: number;
    immuneBlocked: number;
  }): void {
    if (params.frame > this._latestFrame) {
      this._latestFrame = params.frame;
    }
    const postTotal = sumVec6(params.postMitigationByElem);
    const actual = Math.max(0, params.actualEffectiveDealt);
    const effectiveByElem = zeroVec6();
    if (actual > 0 && postTotal > 0) {
      const ratio = actual / postTotal;
      for (let i = 0; i < 6; i++) {
        effectiveByElem[i] = params.postMitigationByElem[i] * ratio;
      }
    }

    const sourceKey = `${params.actorId}::${params.actionId}`;
    const mode = classifyLedgerDeliveryModeV3({
      eventKind: params.eventKind,
      tags: params.tags,
      depth: params.depth,
    });

    const sample = {
      effectiveDamageTotal: actual,
      effectiveByElem,
      sourceKey,
      mode,
      overkill: params.overkill,
      wardAbsorbed: params.wardAbsorbed,
      immuneBlocked: params.immuneBlocked,
    };

    addDamageSampleToSlice(this._encounter, sample);
    addDamageSampleToSlice(this._session, sample);

    const secIdx = Math.floor(Math.max(0, params.frame) / FRAMES_PER_RING_BUCKET_V3);
    const slot = secIdx % RECENT_WINDOW_SECONDS_V3;
    const existing = this._ring60[slot];
    if (!existing || existing.bucketSecondIndex !== secIdx) {
      const fresh = createEmptyLedgerSliceV3();
      addDamageSampleToSlice(fresh, sample);
      this._ring60[slot] = { bucketSecondIndex: secIdx, slice: fresh };
    } else {
      addDamageSampleToSlice(existing.slice, sample);
    }
  }

  recordIncomingDamageEntry(entry: IncomingDamageTelemetryEntryV3): void {
    if (entry.frame > this._latestFrame) {
      this._latestFrame = entry.frame;
    }
    this._incomingTotalRecorded += 1;
    const cloned: IncomingDamageTelemetryEntryV3 = {
      ...entry,
      rawByElem: cloneVec6(entry.rawByElem),
      vitalsBefore: { ...entry.vitalsBefore },
      vitalsAfter: { ...entry.vitalsAfter },
      resistancesPctPtsSnapshot: entry.resistancesPctPtsSnapshot
        ? cloneVec6(entry.resistancesPctPtsSnapshot)
        : null,
      activeStatesSnapshot: entry.activeStatesSnapshot ? [...entry.activeStatesSnapshot] : null,
      potionAndCooldownSnapshot: entry.potionAndCooldownSnapshot
        ? { ...entry.potionAndCooldownSnapshot }
        : null,
    };

    if (this._incomingBuffer.length < MAX_RECENT_INCOMING_BUFFER_V3) {
      this._incomingBuffer.push(cloned);
    } else {
      const evicted = this._incomingBuffer[this._incomingHead];
      if (evicted) {
        this._lastEvictedIncomingFrame = Math.max(this._lastEvictedIncomingFrame, evicted.frame);
      }
      this._incomingBuffer[this._incomingHead] = cloned;
      this._incomingHead = (this._incomingHead + 1) % MAX_RECENT_INCOMING_BUFFER_V3;
    }
  }

  getRecentIncomingChronological(): IncomingDamageTelemetryEntryV3[] {
    if (this._incomingBuffer.length < MAX_RECENT_INCOMING_BUFFER_V3) {
      return [...this._incomingBuffer];
    }
    return [
      ...this._incomingBuffer.slice(this._incomingHead),
      ...this._incomingBuffer.slice(0, this._incomingHead),
    ];
  }

  private computeRecent60sSlice(atFrame: number): CombatLedgerSliceV3 {
    const out = createEmptyLedgerSliceV3();
    const curSec = Math.floor(Math.max(0, atFrame) / FRAMES_PER_RING_BUCKET_V3);
    const minValidSec = curSec - RECENT_WINDOW_SECONDS_V3 + 1;

    for (const bucket of this._ring60) {
      if (!bucket) continue;
      if (bucket.bucketSecondIndex < minValidSec || bucket.bucketSecondIndex > curSec) continue;
      const s = bucket.slice;
      out.totalEffectiveDamage += s.totalEffectiveDamage;
      for (let i = 0; i < 6; i++) out.byElement[i] += s.byElement[i];
      for (const [k, v] of Object.entries(s.bySource)) {
        out.bySource[k] = (out.bySource[k] ?? 0) + v;
      }
      for (const m of LEDGER_DELIVERY_MODES_ORDER_V3) {
        out.byMode[m] += s.byMode[m];
      }
      out.auxiliaryNonAdditive.overkillTotal += s.auxiliaryNonAdditive.overkillTotal;
      out.auxiliaryNonAdditive.enemyWardAbsorbedSubTotal +=
        s.auxiliaryNonAdditive.enemyWardAbsorbedSubTotal;
      out.auxiliaryNonAdditive.immuneBlockedTotal += s.auxiliaryNonAdditive.immuneBlockedTotal;
    }
    return out;
  }

  buildProjection(atFrame = this._latestFrame): BattleLedgerProjectionV3 {
    const cloneSlice = (s: CombatLedgerSliceV3): CombatLedgerSliceV3 => ({
      totalEffectiveDamage: s.totalEffectiveDamage,
      byElement: cloneVec6(s.byElement),
      bySource: { ...s.bySource },
      byMode: { ...s.byMode },
      auxiliaryNonAdditive: { ...s.auxiliaryNonAdditive },
    });

    return {
      currentFrame: atFrame,
      encounter: cloneSlice(this._encounter),
      recent60s: this.computeRecent60sSlice(atFrame),
      session: cloneSlice(this._session),
      detailedEventsRecordedTotal: this._eventsTotalRecorded,
      detailedEventsBufferLength: this._eventsBuffer.length,
      incomingHitsRecordedTotal: this._incomingTotalRecorded,
      incomingHitsBufferLength: this._incomingBuffer.length,
    };
  }

  /**
   * Verifies Q103 3D conservation invariant across all three views (`encounter`, `recent60s`, `session`).
   */
  verifyThreeViewConservation(atFrame = this._latestFrame): {
    valid: boolean;
    maxError: number;
    failures: string[];
  } {
    const proj = this.buildProjection(atFrame);
    const failures: string[] = [];
    let maxError = 0;

    for (const [name, slice] of [
      ['encounter', proj.encounter],
      ['recent60s', proj.recent60s],
      ['session', proj.session],
    ] as const) {
      const total = slice.totalEffectiveDamage;
      const tol = 1e-8 * Math.max(1, total);
      const elemSum = sumVec6(slice.byElement);
      const sourceSum = Object.values(slice.bySource).reduce((a, b) => a + b, 0);
      const modeSum = LEDGER_DELIVERY_MODES_ORDER_V3.reduce((a, m) => a + slice.byMode[m], 0);

      const errElem = Math.abs(elemSum - total);
      const errSource = Math.abs(sourceSum - total);
      const errMode = Math.abs(modeSum - total);
      maxError = Math.max(maxError, errElem, errSource, errMode);

      if (errElem > tol) failures.push(`${name}:sum(byElement)=${elemSum} != total=${total}`);
      if (errSource > tol) failures.push(`${name}:sum(bySource)=${sourceSum} != total=${total}`);
      if (errMode > tol) failures.push(`${name}:sum(byMode)=${modeSum} != total=${total}`);
    }

    return {
      valid: failures.length === 0,
      maxError,
      failures,
    };
  }

  /**
   * Builds the 5-second (`125F`) Death Recap (`Q104`, `AUTOMATION.md §实战投影`):
   * Never fabricates causality — marks `hasMissingRecords` & `missingFields` if ring eviction or null telemetry occurred.
   */
  buildDeathRecap5s(deathFrame: number): DeathRecap5sReportV3 {
    const windowStartFrame = Math.max(0, deathFrame - DEATH_RECAP_WINDOW_FRAMES_V3);
    const allRecent = this.getRecentIncomingChronological();
    const missingFields: string[] = [];

    // Check if ring buffer evicted entries that might have fallen inside [windowStartFrame, deathFrame]
    if (
      this._incomingTotalRecorded > MAX_RECENT_INCOMING_BUFFER_V3 &&
      (this._lastEvictedIncomingFrame >= windowStartFrame ||
        (allRecent.length > 0 && allRecent[0].frame > windowStartFrame))
    ) {
      missingFields.push('older_incoming_hits_evicted_beyond_128_buffer');
    }

    const inWindow = allRecent.filter(
      e => e.frame >= windowStartFrame && e.frame <= deathFrame
    );

    if (inWindow.length === 0) {
      missingFields.push('no_incoming_hits_recorded_in_last_5s');
    }

    let totalLifeLostIn5s = 0;
    let totalWardAbsorbedIn5s = 0;
    let totalManaShieldAbsorbedIn5s = 0;
    const resistanceTransitions: DeathRecap5sReportV3['resistanceTransitions'] = [];
    const stateTransitions: DeathRecap5sReportV3['stateTransitions'] = [];
    let lastResSig = '';
    let lastStateSig = '';
    let sawMissingRes = false;
    let sawMissingStates = false;
    let sawMissingCd = false;

    for (const hit of inWindow) {
      totalLifeLostIn5s += hit.lifeLost;
      totalWardAbsorbedIn5s += hit.wardAbsorbed;
      totalManaShieldAbsorbedIn5s += hit.manaShieldAbsorbed;

      if (!hit.resistancesPctPtsSnapshot) {
        sawMissingRes = true;
      } else {
        const sig = hit.resistancesPctPtsSnapshot.join(',');
        if (sig !== lastResSig) {
          lastResSig = sig;
          resistanceTransitions.push({
            frame: hit.frame,
            resistancesPctPts: cloneVec6(hit.resistancesPctPtsSnapshot),
          });
        }
      }

      if (!hit.activeStatesSnapshot) {
        sawMissingStates = true;
      } else {
        const sig = [...hit.activeStatesSnapshot].sort().join('|');
        if (sig !== lastStateSig) {
          lastStateSig = sig;
          stateTransitions.push({
            frame: hit.frame,
            states: [...hit.activeStatesSnapshot],
          });
        }
      }

      if (!hit.potionAndCooldownSnapshot) {
        sawMissingCd = true;
      }
    }

    if (sawMissingRes) missingFields.push('resistances_snapshot_missing');
    if (sawMissingStates) missingFields.push('active_states_snapshot_missing');
    if (sawMissingCd) missingFields.push('potion_or_cooldown_snapshot_missing');

    const lastHit = inWindow.length > 0 ? inWindow[inWindow.length - 1] : null;
    const finalPotionAndCooldowns =
      lastHit && lastHit.potionAndCooldownSnapshot
        ? { ...lastHit.potionAndCooldownSnapshot }
        : 'missing';

    return {
      deathFrame,
      windowStartFrame,
      entries: inWindow,
      totalLifeLostIn5s,
      totalWardAbsorbedIn5s,
      totalManaShieldAbsorbedIn5s,
      resistanceTransitions,
      stateTransitions,
      finalPotionAndCooldowns,
      hasMissingRecords: missingFields.length > 0,
      missingFields,
    };
  }
}
