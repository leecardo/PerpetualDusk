/** V4.2.0.12 / V4.9.1 · Tiered Waypoint Offline Eligibility & One-Time Hell Reverify Migration. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import type { SingleWaveSettlementInputV42 } from './onlineWaveSettlementV42.js';
import { getWaypointByIdV42, normalizeWaypointDifficultyV42 } from './waypointAndRealmCatalogV42.js';

export const V491_OFFLINE_QUAL_SCHEMA_TAG = 'v4.9.1' as const;
export type OfflineReverifyReasonV491 = 'initial' | 'build_changed' | 'defeat' | 'retreat';

export interface WaypointWaveSampleV42 {
  readonly ticks: number;
  readonly input: SingleWaveSettlementInputV42;
}
export interface OfflineQualificationV42 {
  status: 'locked' | 'verifying' | 'unlocked' | 'reverify_build_changed' | 'reverify_defeat';
  completedRounds: number;
  reverifyCompletedWaves: number;
  reverifyReason?: OfflineReverifyReasonV491;
  fingerprint: string;
  nextWave: number;
  samples: WaypointWaveSampleV42[];
  effectiveSamples?: WaypointWaveSampleV42[];
}

export interface WaypointOfflineQualRuleV491 {
  readonly isHell: boolean;
  readonly initialRounds: 3 | 9;
  readonly initialWaves: 15 | 45;
  readonly buildChangedRounds: 1 | 3;
  readonly buildChangedWaves: 5 | 15;
  readonly defeatOrRetreatRounds: 3 | 9;
  readonly defeatOrRetreatWaves: 15 | 45;
  readonly requiredRounds: 1 | 3 | 9;
  readonly requiredWaves: 5 | 15 | 45;
}

export function resolveWaypointOfflineQualRuleV491(
  difficulty: string,
  status?: OfflineQualificationV42['status'],
  reverifyReason?: OfflineReverifyReasonV491,
): WaypointOfflineQualRuleV491 {
  const isHell = normalizeWaypointDifficultyV42(difficulty) === 'hell';
  const initialRounds = isHell ? 9 : 3;
  const initialWaves = isHell ? 45 : 15;
  const buildChangedRounds = isHell ? 3 : 1;
  const buildChangedWaves = isHell ? 15 : 5;
  const shortBuild = status === 'reverify_build_changed' && reverifyReason !== 'defeat' && reverifyReason !== 'retreat';
  const requiredRounds = shortBuild ? buildChangedRounds : initialRounds;
  const requiredWaves = shortBuild ? buildChangedWaves : initialWaves;
  return {
    isHell, initialRounds, initialWaves,
    buildChangedRounds, buildChangedWaves,
    defeatOrRetreatRounds: initialRounds,
    defeatOrRetreatWaves: initialWaves,
    requiredRounds, requiredWaves,
  };
}

function difficultyFromQualKeyV491(key: string): 'normal' | 'nightmare' | 'hell' {
  const parts = String(key || '').split(':');
  return normalizeWaypointDifficultyV42(parts[1] || 'normal');
}

export function hasPendingOfflinePlanForMigrationV491(
  envelope?: ChronicleSaveEnvelopeV41 | null,
  unclaimedOfflineSeconds = 0,
): boolean {
  const p = envelope?.offlinePlan;
  if (p?.snapshotV42) return (p.done ?? 0) < (p.batches ?? 1);
  if (p && (p.done ?? 0) < (p.batches ?? 1)) return true;
  return Math.floor(Number(unclaimedOfflineSeconds) || 0) >= 5 && Boolean(p);
}

export function applyV491OfflineQualificationMigrationOnce(
  slot: any,
  envelope?: ChronicleSaveEnvelopeV41 | null,
  unclaimedOfflineSeconds = 0,
): { readonly applied: boolean; readonly deferred: boolean; readonly downgradedKeys: readonly string[] } {
  if (!slot || typeof slot !== 'object') return { applied: false, deferred: false, downgradedKeys: [] };
  if (slot.v491OfflineQualSchema === V491_OFFLINE_QUAL_SCHEMA_TAG) {
    return { applied: false, deferred: false, downgradedKeys: [] };
  }
  if (hasPendingOfflinePlanForMigrationV491(envelope, unclaimedOfflineSeconds)) {
    return { applied: false, deferred: true, downgradedKeys: [] };
  }
  const qualMap = slot.waypointOfflineQualByKey;
  const downgraded: string[] = [];
  if (qualMap && typeof qualMap === 'object') {
    for (const [key, q] of Object.entries(qualMap) as [string, OfflineQualificationV42][]) {
      if (!q || typeof q !== 'object') continue;
      const diff = difficultyFromQualKeyV491(key);
      if (diff === 'hell') {
        if ((q.completedRounds ?? 0) < 9 || q.status !== 'unlocked') {
          q.status = 'locked';
          q.reverifyReason = 'initial';
          q.completedRounds = 0;
          q.reverifyCompletedWaves = 0;
          q.nextWave = 1;
          q.samples = [];
          downgraded.push(key);
        }
      } else if (q.status === 'reverify_defeat') {
        q.reverifyReason ??= 'defeat';
        q.reverifyCompletedWaves = 0;
        q.nextWave = 1;
        q.samples = [];
        downgraded.push(key);
      } else if (q.status === 'reverify_build_changed') {
        if (q.reverifyReason && q.reverifyReason !== 'build_changed') {
          q.status = 'reverify_defeat';
          q.reverifyCompletedWaves = 0;
          q.nextWave = 1;
          q.samples = [];
        } else {
          q.reverifyReason = 'build_changed';
        }
      }
    }
  }
  slot.v491OfflineQualSchema = V491_OFFLINE_QUAL_SCHEMA_TAG;
  return { applied: true, deferred: false, downgradedKeys: downgraded };
}

export function offlineBuildFingerprintV42(env: ChronicleSaveEnvelopeV41, mercenary: unknown = null): string {
  const { level: _level, normalMilestonesCleared: _milestones, ...build } = env.build;
  const equipment = (items: typeof env.equippedBySlot | typeof env.mercEquippedBySlot) =>
    Object.fromEntries(Object.entries(items).map(([key, item]) => {
      if (!item) return [key, null];
      const { locked: _locked, ...combatItem } = item;
      return [key, combatItem];
    }));
  return sha256CanonicalV4({ build, hero: equipment(env.equippedBySlot), merc: equipment(env.mercEquippedBySlot),
    relics: env.relicSatchel, mercenary });
}

export function offlineQualificationKeyV42(input: Pick<SingleWaveSettlementInputV42, 'waypointId' | 'difficulty' | 'tormentTier'>): string {
  return `${input.waypointId}:${input.difficulty}:wt${input.difficulty === 'hell' ? input.tormentTier ?? 0 : 0}`;
}

function resetProgressV42(q: OfflineQualificationV42, key: string): void {
  const rule = resolveWaypointOfflineQualRuleV491(difficultyFromQualKeyV491(key), q.status, q.reverifyReason);
  q.nextWave = 1;
  q.samples = [];
  q.reverifyCompletedWaves = 0;
  if (q.completedRounds < rule.initialRounds) {
    q.completedRounds = 0;
    q.status = 'locked';
    q.reverifyReason = 'initial';
  }
}

export function invalidateOfflineQualificationV42(slot: any, reason: 'build_changed' | 'defeat' | 'retreat' | 'navigation'): void {
  if (slot && slot.v491OfflineQualSchema !== V491_OFFLINE_QUAL_SCHEMA_TAG && slot.waypointOfflineQualByKey) {
    applyV491OfflineQualificationMigrationOnce(slot);
  }
  for (const [key, q] of Object.entries(slot?.waypointOfflineQualByKey ?? {}) as [string, OfflineQualificationV42][]) {
    if (!q) continue;
    if (reason !== 'build_changed' && key !== slot.offlineActiveKeyV42) continue;
    const rule = resolveWaypointOfflineQualRuleV491(difficultyFromQualKeyV491(key), q.status, q.reverifyReason);
    const hadFullInitial = q.completedRounds >= rule.initialRounds;
    resetProgressV42(q, key);
    if (!hadFullInitial) continue;
    if (reason === 'defeat' || reason === 'retreat') {
      q.status = 'reverify_defeat';
      q.reverifyReason = reason;
    } else if (reason === 'build_changed' && q.status === 'unlocked') {
      // Swapping gear while in `reverify_defeat` resets progress above and MUST NOT shorten defeat/retreat reverify!
      q.status = 'reverify_build_changed';
      q.reverifyReason = 'build_changed';
    }
  }
  if (slot) slot.waveTicks = 0;
}

export function getOfflineQualificationV42(slot: any, input: SingleWaveSettlementInputV42,
  fingerprint: string): OfflineQualificationV42 | null {
  if (slot && slot.v491OfflineQualSchema !== V491_OFFLINE_QUAL_SCHEMA_TAG && slot.waypointOfflineQualByKey) {
    applyV491OfflineQualificationMigrationOnce(slot);
  }
  const key = offlineQualificationKeyV42(input);
  const q: OfflineQualificationV42 | undefined = slot?.waypointOfflineQualByKey?.[key];
  if (!q) return null;
  if (q.fingerprint !== fingerprint) {
    const rule = resolveWaypointOfflineQualRuleV491(input.difficulty, q.status, q.reverifyReason);
    const wasUnlocked = q.status === 'unlocked' && q.completedRounds >= rule.initialRounds;
    resetProgressV42(q, key);
    q.fingerprint = fingerprint;
    if (wasUnlocked) {
      q.status = 'reverify_build_changed';
      q.reverifyReason = 'build_changed';
    }
  }
  return q;
}

export function recordCommittedWaypointWaveV42(slot: any, sample: WaypointWaveSampleV42,
  fingerprint: string, committedWatermark: number, online = true): boolean {
  const { input, ticks } = sample;
  if (!online || input.sourceKind !== 'waypoint' || !input.waypointId || !getWaypointByIdV42(input.waypointId) ||
      !Number.isSafeInteger(ticks) || ticks < 1 || !Number.isSafeInteger(committedWatermark) ||
      committedWatermark <= (slot.offlineSampleWatermarkV42 ?? 0) || !Number.isInteger(input.waveNumber) ||
      input.waveNumber < 1 || input.waveNumber > 5) return false;
  if (slot.v491OfflineQualSchema !== V491_OFFLINE_QUAL_SCHEMA_TAG) {
    if (slot.waypointOfflineQualByKey) applyV491OfflineQualificationMigrationOnce(slot);
    else slot.v491OfflineQualSchema = V491_OFFLINE_QUAL_SCHEMA_TAG;
  }
  if ((slot.offlineSampleWatermarkV42 ?? 0) > 0 && committedWatermark !== slot.offlineSampleWatermarkV42 + 1) {
    invalidateOfflineQualificationV42(slot, 'navigation');
  }
  const key = offlineQualificationKeyV42(input);
  if (slot.offlineActiveKeyV42 && slot.offlineActiveKeyV42 !== key) invalidateOfflineQualificationV42(slot, 'navigation');
  slot.offlineActiveKeyV42 = key;
  slot.offlineSampleWatermarkV42 = committedWatermark;
  slot.waypointOfflineQualByKey ??= {};
  let q = getOfflineQualificationV42(slot, input, fingerprint);
  if (!q) {
    q = { status: 'locked', completedRounds: 0, reverifyCompletedWaves: 0, reverifyReason: 'initial', fingerprint, nextWave: 1, samples: [] };
    slot.waypointOfflineQualByKey[key] = q;
  }
  if (input.waveNumber !== q.nextWave) resetProgressV42(q, key);
  if (input.waveNumber !== 1 && q.nextWave === 1) return true;
  q.samples.push(JSON.parse(JSON.stringify(sample)));
  q.nextWave = input.waveNumber === 5 ? 1 : input.waveNumber + 1;
  const rule = resolveWaypointOfflineQualRuleV491(input.difficulty, q.status, q.reverifyReason);
  const inReverify = q.status === 'reverify_build_changed' || q.status === 'reverify_defeat';
  if (inReverify) {
    q.reverifyCompletedWaves = (q.reverifyCompletedWaves || 0) + 1;
    if (input.waveNumber === 5) {
      const last5 = q.samples.slice(-5);
      q.effectiveSamples = last5;
      slot.waveSampleV42 = { key, fingerprint, samples: last5 };
      q.samples = [];
      if (q.reverifyCompletedWaves >= rule.requiredWaves) {
        q.status = 'unlocked';
        q.completedRounds = rule.initialRounds;
        q.reverifyReason = 'initial';
        q.reverifyCompletedWaves = rule.requiredWaves;
        slot.v48RuleReverifyAppliedSchema = 'v4.8.0';
      }
    }
    return true;
  }
  if (input.waveNumber === 5) {
    q.completedRounds = Math.min(rule.initialRounds, q.completedRounds + 1);
    const unlockedNow = q.completedRounds >= rule.initialRounds;
    q.status = unlockedNow ? 'unlocked' : 'verifying';
    q.reverifyCompletedWaves = unlockedNow ? rule.initialWaves : 0;
    const last5 = q.samples.slice(-5);
    q.effectiveSamples = last5;
    slot.waveSampleV42 = { key, fingerprint, samples: last5 };
    if (unlockedNow) {
      q.reverifyReason = 'initial';
      slot.v48RuleReverifyAppliedSchema = 'v4.8.0';
    }
    q.samples = [];
  }
  return true;
}
