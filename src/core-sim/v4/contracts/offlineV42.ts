/** Frozen origin and per-wave timing; no rewards are defined by the offline contract. */
import type { CharacterBuildSpecV4 } from './build.js';
import type { ChronicleSaveEnvelopeV41 } from './itemizationV41.js';
import type { RngFourStreamsStateV4 } from './snapshot.js';

export interface OfflineWaveTemplateV42 {
  readonly ticks: number;
  readonly sourceKind: 'expedition' | 'waypoint';
  readonly waypointId?: string;
  readonly difficulty: 'normal' | 'nightmare' | 'hell';
  readonly tormentTier: number;
  readonly zoneLevel: number;
  readonly dropLevel: number;
  readonly isTz: boolean;
  readonly waveNumber: number;
  readonly isFinalWave: boolean;
  readonly isBossWave: boolean;
  readonly playersCount: number;
  readonly killedEliteCount: number;
  readonly killedBossCount: number;
  readonly killedBossId: string | null;
  readonly killedNamedMiCatalogIds?: readonly string[];
  readonly waypointXpMult?: number;
  readonly tormentXpMult?: number;
  readonly miDropMult?: number;
  readonly wsBonusMult?: number;
}

export interface OfflineSnapshotV42 {
  readonly version: 42;
  readonly accountId: string;
  readonly domain: ChronicleSaveEnvelopeV41['domain'];
  readonly slotId: string;
  readonly characterId: string;
  readonly batchId: string;
  readonly durationPending: boolean;
  readonly fingerprint: string;
  readonly startRng: RngFourStreamsStateV4;
  readonly nextRng: RngFourStreamsStateV4;
  readonly templates: readonly OfflineWaveTemplateV42[];
  readonly startIndex: number;
  readonly magicFind: number;
  readonly build: CharacterBuildSpecV4;
  readonly equippedBySlot: ChronicleSaveEnvelopeV41['equippedBySlot'];
  readonly mercEquippedBySlot: ChronicleSaveEnvelopeV41['mercEquippedBySlot'];
  readonly relicSatchel: ChronicleSaveEnvelopeV41['relicSatchel'];
  readonly lootFilter?: Readonly<{ salvageWhite?: boolean; salvageMagic?: boolean; salvageRare?: boolean;
    salvageOneSocketWhite?: boolean; autoStashValuableBases?: boolean; autoSortStash?: boolean }>;
  readonly heroLevel: number;
  readonly heroXp: number;
  readonly xpGained: number;
  readonly consumedTicks: number;
  readonly nextIndex: number;
  readonly expeditionRunIdV491?: string;
  readonly expeditionBossNodeKeyV491?: string;
  readonly expeditionBossClearedBeforeV491?: boolean;
}
function validOfflineRngV42(rng: RngFourStreamsStateV4): boolean {
  return Boolean(rng) && ['combatHitAndCrit', 'triggerAndProc', 'lootAndForge', 'encounterSpawn']
    .every(key => Number.isSafeInteger(rng[key as keyof RngFourStreamsStateV4]) &&
      rng[key as keyof RngFourStreamsStateV4] > 0 && rng[key as keyof RngFourStreamsStateV4] <= 0xffffffff);
}

function validOfflineTemplateV42(t: OfflineWaveTemplateV42, index: number, length: number): boolean {
  return Boolean(t) && Number.isSafeInteger(t.ticks) && t.ticks >= 1 &&
    ['normal', 'nightmare', 'hell'].includes(t.difficulty) && Number.isInteger(t.tormentTier) &&
    t.tormentTier >= 0 && t.tormentTier <= 3 && (t.difficulty === 'hell' || t.tormentTier === 0) &&
    Number.isInteger(t.playersCount) && t.playersCount >= 1 && t.playersCount <= 8 &&
    [t.zoneLevel, t.dropLevel].every(n => Number.isInteger(n) && n >= 1 && n <= 99) &&
    [t.killedEliteCount, t.killedBossCount].every(n => Number.isSafeInteger(n) && n >= 0) &&
    [t.isTz, t.isBossWave, t.isFinalWave].every(b => typeof b === 'boolean') &&
    (t.killedBossId === null || typeof t.killedBossId === 'string') &&
    (!t.killedNamedMiCatalogIds || (Array.isArray(t.killedNamedMiCatalogIds) && t.killedNamedMiCatalogIds.every(id => typeof id === 'string'))) &&
    [t.waypointXpMult, t.tormentXpMult, t.miDropMult, t.wsBonusMult].every(n => n === undefined || (Number.isFinite(n) && n >= 0)) &&
    (length === 5 ? t.sourceKind === 'waypoint' && typeof t.waypointId === 'string' &&
      t.waveNumber === index + 1 && t.isFinalWave === (index === 4) : t.sourceKind === 'expedition');
}

export function validateOfflineSnapshotV42(raw: unknown): raw is OfflineSnapshotV42 {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as OfflineSnapshotV42;
  return s.version === 42 && typeof s.batchId === 'string' && s.batchId.length > 0 &&
    typeof s.accountId === 'string' && typeof s.slotId === 'string' && typeof s.characterId === 'string' &&
    typeof s.durationPending === 'boolean' &&
    ['normal', 'expert'].includes(s.domain) && typeof s.fingerprint === 'string' &&
    Number.isFinite(s.magicFind) && s.magicFind >= 0 &&
    Number.isSafeInteger(s.heroLevel) && s.heroLevel >= 1 && s.heroLevel <= 99 &&
    [s.heroXp, s.xpGained, s.consumedTicks, s.startIndex, s.nextIndex].every(n => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(s.templates) && (s.templates.length === 1 || s.templates.length === 5) &&
    s.startIndex < s.templates.length && s.nextIndex < s.templates.length &&
    s.templates.every((t, i) => validOfflineTemplateV42(t, i, s.templates.length) &&
      t.sourceKind === s.templates[0].sourceKind && t.waypointId === s.templates[0].waypointId &&
      t.difficulty === s.templates[0].difficulty && t.tormentTier === s.templates[0].tormentTier) &&
    Boolean(s.build && s.equippedBySlot && s.mercEquippedBySlot && s.relicSatchel) &&
    (s.expeditionRunIdV491 === undefined || (typeof s.expeditionRunIdV491 === 'string' && s.expeditionRunIdV491.length > 0)) &&
    (s.expeditionBossNodeKeyV491 === undefined || (typeof s.expeditionBossNodeKeyV491 === 'string' && s.expeditionBossNodeKeyV491.length > 0)) &&
    (s.expeditionBossClearedBeforeV491 === undefined || typeof s.expeditionBossClearedBeforeV491 === 'boolean') &&
    validOfflineRngV42(s.startRng) && validOfflineRngV42(s.nextRng);
}
