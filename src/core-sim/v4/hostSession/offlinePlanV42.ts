/** V4.2.0.12 · Freeze a legal origin at departure, never reconstruct it at claim time. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import type { OfflineSnapshotV42 } from '../contracts/offlineV42.js';
import { evaluateSessionCompilationV41, sessionFromEnvelopeV41 } from '../itemization/intentPlannerV41.js';
import { FORMAL_CATALOG_V41 } from '../itemization/basesArmorJewelryV41.js';
import type { WaveLootFilterSpecV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { getOfflineQualificationV42, offlineBuildFingerprintV42 } from './offlineQualificationV42.js';
import type { SingleWaveSettlementInputV42 } from './onlineWaveSettlementV42.js';

type Plan = NonNullable<ChronicleSaveEnvelopeV41['offlinePlan']>;

export function hasMatchingExpeditionSampleV42(slot: any, input: SingleWaveSettlementInputV42): boolean {
  const s = slot.waveSample;
  return Boolean(s && s.difficulty === input.difficulty && s.area === input.dropLevel &&
    s.zone === input.zoneLevel && s.boss === input.isBossWave && s.players === input.playersCount &&
    Number.isSafeInteger(s.waves) && s.waves > 0 && Number.isSafeInteger(s.ticks) && s.ticks >= s.waves);
}
export function freezeOfflinePlanV42(env: ChronicleSaveEnvelopeV41, slot: any, input: SingleWaveSettlementInputV42,
  options: { batchId: string; seconds: number; mercenary?: unknown; lootFilter?: WaveLootFilterSpecV41;
    specialEncounterActive?: boolean; pendingSettlement?: boolean }): Plan {
  if (!options.batchId || !Number.isSafeInteger(options.seconds) || options.seconds < 0 || options.seconds > 259200) {
    throw new Error('INVALID_OFFLINE_DURATION_OR_BATCH');
  }
  if (env.expertPermadeathFrozen || slot.isFallenHardcore || (env.domain === 'expert' && env.runtime.life <= 0)) {
    throw new Error('HERO_DEAD');
  }
  if (options.specialEncounterActive || options.pendingSettlement) throw new Error('OFFLINE_SOURCE_UNAVAILABLE');
  if (env.offlinePlan && env.offlinePlan.done < env.offlinePlan.batches) throw new Error('OFFLINE_PLAN_PENDING');
  if (input.difficulty !== (env.difficulty === 'torment' ? 'hell' : env.difficulty) || (input.sourceKind !== 'waypoint' && input.sourceKind !== 'expedition')) {
    throw new Error('INVALID_OFFLINE_SOURCE');
  }
  const fingerprint = offlineBuildFingerprintV42(env, options.mercenary ?? null);
  const q = input.sourceKind === 'waypoint' ? getOfflineQualificationV42(slot, input, fingerprint) : null;
  if (input.sourceKind === 'waypoint' && (q?.status !== 'unlocked' || q.effectiveSamples?.length !== 5)) {
    throw new Error('OFFLINE_QUALIFICATION_REQUIRED');
  }
  const s = slot.waveSample;
  if (input.sourceKind === 'expedition' && !hasMatchingExpeditionSampleV42(slot, input)) throw new Error('OFFLINE_SAMPLE_REQUIRED');
  const templates = q?.effectiveSamples?.map(({ ticks, input: wave }) => ({ ...wave, ticks })) ??
    [{ ...input, ticks: Math.max(25, Math.ceil(s.ticks / s.waves)) }];
  const startIndex = input.sourceKind === 'waypoint' ? input.waveNumber - 1 : 0;
  if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex >= templates.length ||
      templates.some((t, i) => !Number.isSafeInteger(t.ticks) || t.ticks < 1 ||
        (input.sourceKind === 'waypoint' && (t.waveNumber !== i + 1 || t.waypointId !== input.waypointId ||
          t.difficulty !== input.difficulty || t.tormentTier !== input.tormentTier)))) throw new Error('INVALID_OFFLINE_SAMPLES');
  const magicFind = Math.round(50 + evaluateSessionCompilationV41(sessionFromEnvelopeV41(env), FORMAL_CATALOG_V41).compiledLoadout.magicFindPct);
  const snapshotV42: OfflineSnapshotV42 = JSON.parse(JSON.stringify({
    version: 42, accountId: env.accountId, domain: env.domain, slotId: env.slotId,
    characterId: `${env.slotId}:${env.heroMeta.createdLogicalMs}`, batchId: options.batchId, durationPending: options.seconds === 0, fingerprint,
    startRng: env.runtime.rng, nextRng: env.runtime.rng, templates, startIndex, nextIndex: startIndex,
    magicFind, build: env.build, equippedBySlot: env.equippedBySlot, mercEquippedBySlot: env.mercEquippedBySlot,
    relicSatchel: env.relicSatchel, lootFilter: options.lootFilter,
    heroLevel: slot.level ?? env.build.level, heroXp: slot.xp ?? 0, xpGained: 0, consumedTicks: 0,
  }));
  return { firstClaimId: env.claimWatermark + 1, seconds: options.seconds, batches: 1, done: 0,
    frames: options.seconds * 25, areaLevel: input.dropLevel, waves: 0, elapsed: 0, snapshotV42 };
}
