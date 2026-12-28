/** V4.2.0.12 · Committed online waves alone establish waypoint offline eligibility. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import type { SingleWaveSettlementInputV42 } from './onlineWaveSettlementV42.js';
import { getWaypointByIdV42 } from './waypointAndRealmCatalogV42.js';

export interface WaypointWaveSampleV42 {
  readonly ticks: number;
  readonly input: SingleWaveSettlementInputV42;
}
export interface OfflineQualificationV42 {
  status: 'locked' | 'verifying' | 'unlocked' | 'reverify_build_changed' | 'reverify_defeat';
  completedRounds: number;
  reverifyCompletedWaves: number;
  fingerprint: string;
  nextWave: number;
  samples: WaypointWaveSampleV42[];
  effectiveSamples?: WaypointWaveSampleV42[];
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

function resetProgressV42(q: OfflineQualificationV42): void {
  q.nextWave = 1;
  q.samples = [];
  q.reverifyCompletedWaves = 0;
  if (q.completedRounds < 3) { q.completedRounds = 0; q.status = 'locked'; }
}

export function invalidateOfflineQualificationV42(slot: any, reason: 'build_changed' | 'defeat' | 'retreat' | 'navigation'): void {
  for (const q of Object.values(slot.waypointOfflineQualByKey ?? {}) as OfflineQualificationV42[]) {
    // A defeat invalidates only the source being fought; a build change affects every source.
    if (reason !== 'build_changed' && q !== slot.waypointOfflineQualByKey?.[slot.offlineActiveKeyV42]) continue;
    resetProgressV42(q);
    if (q.completedRounds === 3 && (reason === 'build_changed' || reason === 'defeat')) {
      q.status = reason === 'defeat' ? 'reverify_defeat' : 'reverify_build_changed';
    }
  }
  slot.waveTicks = 0;
}

export function getOfflineQualificationV42(slot: any, input: SingleWaveSettlementInputV42,
  fingerprint: string): OfflineQualificationV42 | null {
  const q: OfflineQualificationV42 | undefined = slot.waypointOfflineQualByKey?.[offlineQualificationKeyV42(input)];
  if (!q) return null;
  if (q.fingerprint !== fingerprint) {
    resetProgressV42(q);
    q.fingerprint = fingerprint;
    if (q.completedRounds === 3) q.status = 'reverify_build_changed';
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
    q = { status: 'locked', completedRounds: 0, reverifyCompletedWaves: 0, fingerprint, nextWave: 1, samples: [] };
    slot.waypointOfflineQualByKey[key] = q;
  }
  if (input.waveNumber !== q.nextWave) resetProgressV42(q);
  if (input.waveNumber !== 1 && q.nextWave === 1) return true;
  q.samples.push(JSON.parse(JSON.stringify(sample)));
  q.nextWave = input.waveNumber === 5 ? 1 : input.waveNumber + 1;
  if (q.completedRounds === 3) q.reverifyCompletedWaves = input.waveNumber;
  if (input.waveNumber === 5) {
    q.completedRounds = Math.min(3, q.completedRounds + 1);
    q.status = q.completedRounds === 3 ? 'unlocked' : 'verifying';
    q.reverifyCompletedWaves = q.completedRounds === 3 ? 5 : 0;
    q.effectiveSamples = q.samples.slice(-5);
    slot.waveSampleV42 = { key, fingerprint, samples: q.samples.slice(-5) };
    if (q.status === 'unlocked') slot.v48RuleReverifyAppliedSchema = 'v4.8.0';
    q.samples = [];
  }
  return true;
}
