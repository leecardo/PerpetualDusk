// PerpetualDusk V4.2/V4.3 · Single-Wave Settlement & Slim Cross-Store Commit
import type { ChronicleSaveEnvelopeV41, RngFourStreamsStateV4, TransactionReceiptV42, WaveLootContextV42 } from '../contracts/index.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { attachNonEnumerableStashHintV43, stripInlineStashToSlimDraftV43 } from '../../../storage-adapter/v41/domainVaultV43.js';
import { commitCrossStoreV42 } from '../../../storage-adapter/v41/crossStoreV42.js';
import type { IV41StorageAdapter, V41SlotCoordinate } from '../../../storage-adapter/v41/typesV41.js';
import type { TabLeaseWriteContextV41 } from '../../../storage-adapter/v41/tabLeaseWriteGuardV41.js';
import type { RollingBufferBundle } from '../../../storage-adapter/types.js';
import { drawUint32V4 } from '../foundation/rng.js';
import { buildSingleWaveLootIntentV42, isEquipmentStorageFullV41, planIntentV41, toEnvelopeDraftV41, waveRewardsForContextV42, type V41LiveSession, type WaveLootFilterSpecV41, type WaveRewardsResultV41 } from '../itemization/index.js';
import { crc32HexV4, tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import { nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { runExclusiveHostSaveV42 } from './shellLeaseRuntimeHooksV4.js';
import { buildEconomyTransactionIdV42, type EconomyHostHandleV42 } from './materialCrossStoreTxV42.js';
import type { QueuedWaveV45 } from './onlineWaveProgressV45.js';
import { applyHostMaterialsToStage7AndRealmV42, normalizePandemoniumLedgerV42, resolveWaveHostMaterialsV42, type HostMaterialAnnouncementV42, type PandemoniumLedgerV42, type WaveHostMaterialsResultV42 } from './materialLedgerAndDropsV42.js';
export { applyHostMaterialsToStage7AndRealmV42, type HostMaterialAnnouncementV42 };
import { resolveEmberSettlementV42, type EmberSettlementResultV42 } from './paymentQuotesAndEmbersV42.js';
import { invalidateOfflineQualificationV42, offlineBuildFingerprintV42, recordCommittedWaypointWaveV42 } from './offlineQualificationV42.js';
import { calcEffectiveWaveXpV4, recordClearedWaveV4 } from './waveProgressionV4.js';
import { buildWaveV46MaterialDropCtxV46, buildWaypointLootContextBaseV42, getEligibleNamedMiIdsForWaypointV42, getWaypointByIdV42, hasDotOrElemEnchantedEliteInWaveV46, normalizeTormentTierV42, normalizeWaypointDifficultyV42, WAYPOINT_WAVE_COUNT_V42 } from './waypointAndRealmCatalogV42.js';
import { advanceWaypointWaveCycleV42, getActiveHellTormentOathV42, normalizeWaypointWaveNumberV42 } from './zoneEcologyTypesV42.js';

export interface SingleWaveSettlementInputV42 {
  readonly sourceKind: 'expedition' | 'waypoint'; readonly waypointId?: string; readonly difficulty: string;
  readonly tormentTier?: number; readonly heroLevel: number; readonly zoneLevel: number; readonly dropLevel: number;
  readonly isTz: boolean; readonly waveNumber: number; readonly cycleIndex?: number; readonly isFinalWave: boolean;
  readonly isBossWave: boolean; readonly playersCount: number; readonly killedEliteCount: number;
  readonly killedBossCount: number; readonly killedBossId: string | null; readonly killedNamedMiCatalogIds?: readonly string[];
  readonly waypointXpMult?: number; readonly tormentXpMult?: number; readonly miDropMult?: number;
  readonly wsBonusMult?: number; readonly isOnline?: boolean; readonly hasDotOrElemEnchantedElitePack?: boolean;
  readonly rollByte: number;
}

export interface SingleWaveSettlementPlanV42 {
  readonly input: SingleWaveSettlementInputV42; readonly difficulty: 'normal' | 'nightmare' | 'hell';
  readonly tormentTier: 0 | 1 | 2 | 3; readonly xpGain: number; readonly lootContextV42: WaveLootContextV42;
  readonly emberSettlement: EmberSettlementResultV42; readonly v41Rewards: WaveRewardsResultV41;
  readonly nextWaypointWaveNumber: 1 | 2 | 3 | 4 | 5; readonly nextWaypointCycleIndex: number; readonly completedWaypointCycle: boolean;
}
export interface SingleWaveMaterialsPreviewV42 { readonly plan: SingleWaveSettlementPlanV42; readonly hostMaterials: WaveHostMaterialsResultV42; }

export function buildVerifiedWaveLootContextV42(input: SingleWaveSettlementInputV42): WaveLootContextV42 {
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  const oath = getActiveHellTormentOathV42(diff, input.tormentTier ?? 0);
  const miDropMult = input.miDropMult ?? oath.miBonusMult;
  const wsBonusMult = input.wsBonusMult ?? oath.wsBonusMult;
  if (input.sourceKind === 'waypoint' && input.waypointId) {
    const base = buildWaypointLootContextBaseV42({
      waypointId: input.waypointId, difficulty: diff, effectiveAreaLevel: input.dropLevel,
      isFinalWave: input.isFinalWave, tormentTier: oath.tier, miDropMult, wsBonusMult,
    });
    const { namedMiCatalogIds: _drop, ...rest } = base;
    const mCtx = buildWaveV46MaterialDropCtxV46(input);
    const withM = mCtx ? { ...rest, v46MaterialDropCtx: mCtx } : rest;
    if (!input.isFinalWave) return withM;
    const eligible = getEligibleNamedMiIdsForWaypointV42(input.waypointId, diff, input.dropLevel);
    const verified = input.killedNamedMiCatalogIds ? eligible.filter((id) => input.killedNamedMiCatalogIds!.includes(id)) : eligible;
    return verified.length > 0 ? { ...withM, namedMiCatalogIds: verified } : withM;
  }
  const mExp = buildWaveV46MaterialDropCtxV46(input);
  return { sourceKind: 'expedition', ...(oath.tier > 0 ? { tormentTier: oath.tier } : {}), miDropMult, wsBonusMult, ...(mExp ? { v46MaterialDropCtx: mExp } : {}) };
}

export function planSingleWaveSettlementV42(input: SingleWaveSettlementInputV42): SingleWaveSettlementPlanV42 {
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  const tormentTier = diff === 'hell' ? normalizeTormentTierV42(input.tormentTier) : 0;
  const oath = getActiveHellTormentOathV42(diff, tormentTier);
  const wp = input.sourceKind === 'waypoint' && input.waypointId ? getWaypointByIdV42(input.waypointId) : undefined;
  const waypointXpMult = input.waypointXpMult ?? wp?.xpMult ?? 1;
  const tormentXpMult = input.tormentXpMult ?? oath.xpBonusMult;
  const xpGain = calcEffectiveWaveXpV4({
    mlvl: input.zoneLevel, isBoss: input.isBossWave, heroLevel: input.heroLevel,
    waypointXpMult, tormentXpMult, playersCount: input.playersCount,
  });
  const lootContextV42 = buildVerifiedWaveLootContextV42(input);
  const emberSettlement = resolveEmberSettlementV42({
    sourceKind: input.sourceKind, waypointId: input.waypointId, areaLevel: input.dropLevel,
    isBossWave: input.isBossWave, isFinalClear: input.isFinalWave, wsBonusMult: lootContextV42.wsBonusMult,
  });
  const v41Rewards = waveRewardsForContextV42({
    areaLevel: input.dropLevel, isBoss: input.isBossWave, playersCount: input.playersCount,
    rollByte: input.rollByte, lootContextV42, guaranteedFixedEmbers: emberSettlement.guaranteedEmber,
  });
  const cycle = input.sourceKind === 'waypoint'
    ? advanceWaypointWaveCycleV42(normalizeWaypointWaveNumberV42(input.waveNumber), input.cycleIndex ?? 1)
    : { nextWaveNumber: 1 as const, nextCycleIndex: 1, completedCycle: false };
  return {
    input, difficulty: diff, tormentTier, xpGain, lootContextV42, emberSettlement, v41Rewards,
    nextWaypointWaveNumber: cycle.nextWaveNumber, nextWaypointCycleIndex: cycle.nextCycleIndex, completedWaypointCycle: cycle.completedCycle,
  };
}

export function resolvePlannedWaveHostMaterialsV42(
  plan: SingleWaveSettlementPlanV42,
  ledger: PandemoniumLedgerV42,
  streams: RngFourStreamsStateV4,
): WaveHostMaterialsResultV42 {
  const { input } = plan;
  return resolveWaveHostMaterialsV42({
    sourceKind: input.sourceKind, waypointId: input.waypointId, difficulty: plan.difficulty,
    tormentTier: plan.tormentTier, effectiveAreaLevel: input.zoneLevel, isBossWave: input.isBossWave,
    isFinalWave: input.isFinalWave, playersCount: input.playersCount, killedEliteCount: input.killedEliteCount,
    killedBossCount: input.killedBossCount, killedBossId: input.killedBossId,
    wsBonusMult: plan.lootContextV42.wsBonusMult, ledger, streams,
  });
}

export function buildSingleWaveSettlementWithMaterialsV42(
  input: SingleWaveSettlementInputV42,
  ledger: PandemoniumLedgerV42,
  streams: RngFourStreamsStateV4,
): SingleWaveMaterialsPreviewV42 {
  const plan = planSingleWaveSettlementV42(input);
  const hostMaterials = resolvePlannedWaveHostMaterialsV42(plan, ledger, streams);
  return { plan, hostMaterials };
}

export function buildOnlineWaveInputFromCombatV42(params: {
  readonly sl: any;
  readonly curr: any;
  readonly combat: any;
  readonly zoneLevel: number;
  readonly dropLevel: number;
  readonly isTz: boolean;
  readonly playersCount: number;
  readonly rollByte: number;
}): SingleWaveSettlementInputV42 {
  const { sl, curr, combat } = params;
  const isWaypoint = Boolean(sl?.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint);
  const activeWave = combat?.activeWaveV42;
  const spawned = combat?.activeSpawnedWaveV42;
  const enemies: readonly any[] = Array.isArray(combat?.enemies) ? combat.enemies : [];
  const waypointId = isWaypoint ? String(activeWave?.nodeId || curr?.waypointId || sl?.activeWaypointId || '') : undefined;
  const waveNumber = isWaypoint
    ? normalizeWaypointWaveNumberV42(activeWave?.waveNumber ?? combat?.waypointWaveNumber ?? sl?.waypointWaveNumber ?? 1)
    : 1;
  const cycleIndex = isWaypoint ? Math.max(1, Math.floor(Number(combat?.waypointCycleIndex ?? sl?.waypointCycleIndex ?? 1) || 1)) : 1;
  const killedEliteCount = enemies.filter((e) => e && e.isElite && !e.isBoss).length;
  const bossUnit = enemies.find((e) => e && e.isBoss);
  const killedBossCount = enemies.filter((e) => e && e.isBoss).length;
  const isFinalWave = isWaypoint ? waveNumber === WAYPOINT_WAVE_COUNT_V42 : curr?.type === 'boss';
  const isBossWave = isWaypoint ? killedBossCount > 0 : curr?.type === 'boss' || killedBossCount > 0;
  const killedNamedMiCatalogIds = isFinalWave
    ? enemies.map((e) => (e && typeof e.namedMiCatalogId === 'string' ? e.namedMiCatalogId : null)).filter((id): id is string => Boolean(id))
    : undefined;
  const oath = spawned?.oath ?? getActiveHellTormentOathV42(sl?.difficulty || 'normal', sl?.hellTormentTier ?? 0);
  return {
    sourceKind: isWaypoint ? 'waypoint' : 'expedition', ...(waypointId ? { waypointId } : {}),
    difficulty: sl?.difficulty || 'normal', tormentTier: oath.tier, heroLevel: Math.max(1, Math.floor(Number(sl?.level || 1))),
    zoneLevel: Math.max(1, Math.floor(params.zoneLevel)), dropLevel: Math.max(1, Math.floor(params.dropLevel)),
    isTz: params.isTz, waveNumber, cycleIndex, isFinalWave, isBossWave,
    playersCount: Math.max(1, Math.floor(params.playersCount || 1)), killedEliteCount, killedBossCount,
    killedBossId: bossUnit?.bossId ?? null, ...(killedNamedMiCatalogIds?.length ? { killedNamedMiCatalogIds } : {}),
    waypointXpMult: spawned?.waypointXpMult ?? curr?.xpMult, tormentXpMult: spawned?.tormentXpMult ?? oath.xpBonusMult,
    miDropMult: oath.miBonusMult, wsBonusMult: oath.wsBonusMult, isOnline: true,
    hasDotOrElemEnchantedElitePack: hasDotOrElemEnchantedEliteInWaveV46(enemies), rollByte: params.rollByte,
  };
}


export interface CommitOnlineWaveCrossStoreParamsV42 {
  readonly cr: EconomyHostHandleV42; readonly progress?: QueuedWaveV45; readonly v41: V41LiveSession;
  readonly adapter: IV41StorageAdapter; readonly plan: SingleWaveSettlementPlanV42; readonly rollFromEnvelopeRng?: boolean;
  readonly sampleTicks?: number; readonly mercenary?: unknown; readonly lootFilter?: WaveLootFilterSpecV41;
  readonly runOrBatchId: string; readonly sequence: number; readonly valid: () => boolean;
  readonly writeContext?: TabLeaseWriteContextV41;
}
export interface CommitOnlineWaveCrossStoreResultV42 {
  readonly ok: boolean; readonly idempotentReplay: boolean; readonly errorCode?: string; readonly receipt?: TransactionReceiptV42;
  readonly effectivePlan?: SingleWaveSettlementPlanV42; readonly hostMaterials?: WaveHostMaterialsResultV42;
  readonly nextEnvelope?: ChronicleSaveEnvelopeV41; readonly nextLedger?: PandemoniumLedgerV42; readonly prevWorldEventPct: number;
}

interface LoadedWaveTxStateV42 {
  readonly bundle: RollingBufferBundle;
  readonly env: ChronicleSaveEnvelopeV41;
  readonly hostSlot: any;
  readonly realmKey: string;
  readonly curLedger: PandemoniumLedgerV42;
}

async function loadVerifiedWaveTxStoresV42(
  cr: EconomyHostHandleV42,
  adapter: IV41StorageAdapter,
  coord: V41SlotCoordinate,
): Promise<{ readonly ok: true; readonly state: LoadedWaveTxStateV42 } | { readonly ok: false; readonly errorCode: string }> {
  const restored = await tryRestoreRollingBuffersV4(cr.getStorageAdapter());
  if (!restored.restored) return { ok: false, errorCode: 'HOST_NOT_RESTORED' };
  const loaded = await adapter.loadSlot(coord);
  if (loaded.status !== 'OK' || !loaded.envelope) return { ok: false, errorCode: 'V41_SLOT_UNAVAILABLE' };
  const env = loaded.envelope;
  const realmName = env.domain === 'expert' ? 'hardcore' : 'softcore';
  const matches = restored.bundle.slots.filter(
    (s: any) => s && !s.isStandbyPreview && s.realm === realmName && s._v41SlotId === env.slotId,
  );
  if (matches.length !== 1) return { ok: false, errorCode: 'HOST_SLOT_MAPPING_AMBIGUOUS' };
  const hostSlot = matches[0];
  if (hostSlot._v41CreatedLogicalMs !== env.heroMeta.createdLogicalMs) return { ok: false, errorCode: 'CHARACTER_IDENTITY_MISMATCH' };
  if (hostSlot.isFallenHardcore || env.expertPermadeathFrozen) return { ok: false, errorCode: 'HERO_DEAD' };
  const realmKey = `${hostSlot.realm}:${hostSlot.seasonId || 'standard'}`;
  const realmObj = restored.bundle.realms[realmKey] ?? {};
  return {
    ok: true,
    state: {
      bundle: restored.bundle, env, hostSlot, realmKey,
      curLedger: normalizePandemoniumLedgerV42(realmObj.pandemonium),
    },
  };
}

function buildWaveHostBundleV42(params: {
  readonly cr: EconomyHostHandleV42;
  readonly progress?: (slot: any) => void;
  readonly capturedEpoch?: number;
  readonly loaded: LoadedWaveTxStateV42;
  readonly nextLedger: PandemoniumLedgerV42;
  readonly sample?: { ticks: number; input: SingleWaveSettlementInputV42; env: ChronicleSaveEnvelopeV41; mercenary: unknown };
}): RollingBufferBundle {
  const { cr, loaded, nextLedger } = params;
  const cloned = JSON.parse(JSON.stringify({
    slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId,
  }));
  params.progress?.(cloned.slots.find((s: any) => s.slotId === loaded.hostSlot.slotId));
  if (params.sample) {
    const sample = params.sample;
    const slot = cloned.slots.find((s: any) => s.slotId === loaded.hostSlot.slotId);
    const sameNav = params.capturedEpoch === undefined || Number(slot?.navEpochV48 || 0) === params.capturedEpoch;
    if (slot && sameNav && Number.isSafeInteger(sample.ticks) && sample.ticks > 0) {
      slot.waveTicks = sample.ticks;
      recordClearedWaveV4(slot, sample.input.zoneLevel, sample.input.dropLevel, sample.input.isBossWave, sample.input.playersCount);
      if (sample.input.sourceKind === 'waypoint') recordCommittedWaypointWaveV42(slot,
        { ticks: sample.ticks, input: sample.input }, offlineBuildFingerprintV42(sample.env, sample.mercenary), sample.env.claimWatermark);
    }
  }
  cloned.realms[loaded.realmKey] ??= {};
  cloned.realms[loaded.realmKey].pandemonium = {
    ...(cloned.realms[loaded.realmKey].pandemonium || {}),
    keys: { ...nextLedger.keys }, organs: { ...nextLedger.organs }, essences: { ...nextLedger.essences },
    absolutionTokens: nextLedger.absolutionTokens, despairSigils: nextLedger.despairSigils, worldEventPct: nextLedger.worldEventPct,
  };
  const targetTag: 'A' | 'B' = loaded.bundle.bufferTag === 'A' ? 'B' : 'A';
  return {
    ...loaded.bundle, ...cloned, bufferTag: targetTag, savedAt: loaded.bundle.savedAt + 1,
    checksumCrc32: crc32HexV4(JSON.stringify(cloned)),
    offlineAck: cr.offlineAck, unclaimedOfflineSeconds: cr.unclaimedOfflineSeconds,
  };
}

function publishWaveHostLedgerV43(cr: EconomyHostHandleV42, loaded: LoadedWaveTxStateV42, hostBundle: RollingBufferBundle, sampleTicks?: number, capturedEpoch?: number): void {
  const realm = cr.realms[loaded.realmKey];
  realm.pandemonium = { ...realm.pandemonium, ...hostBundle.realms[loaded.realmKey].pandemonium };
  cr.lastCrc32 = hostBundle.checksumCrc32;
  cr.activeBufferTag = hostBundle.bufferTag === 'A' ? 'B' : 'A';
  const cs = hostBundle.slots.find((s: any) => s.slotId === loaded.hostSlot.slotId);
  const ls = cr.slots.find((s: any) => s.slotId === loaded.hostSlot.slotId);
  if (!cs || !ls || !sampleTicks) return;
  const sameEpoch = capturedEpoch === undefined || Number(ls.navEpochV48 || 0) === capturedEpoch;
  const sameLoc = sameEpoch && Number(ls.navEpochV48 || 0) === Number(cs.navEpochV48 || 0)
    && ls.battleTrackMode === cs.battleTrackMode && ls.currentNodeId === cs.currentNodeId
    && ls.activeWaypointId === cs.activeWaypointId && ls.difficulty === cs.difficulty && (ls.hellTormentTier ?? 0) === (cs.hellTormentTier ?? 0);
  if (sameLoc) {
    for (const k of ['waveSample', 'waypointOfflineQualByKey', 'offlineActiveKeyV42', 'offlineSampleWatermarkV42', 'waveSampleV42']) ls[k] = cs[k];
    ls.waveStatusV46 = cs.waveStatusV46; ls.waveTicks = 0;
  } else invalidateOfflineQualificationV42(ls, 'navigation');
}

async function executeOnlineWaveCrossStoreV42(
  params: CommitOnlineWaveCrossStoreParamsV42,
  coord: V41SlotCoordinate,
  meta: { readonly transactionId: string; readonly characterId: string; readonly phaseTag: string },
): Promise<CommitOnlineWaveCrossStoreResultV42> {
  const { cr, v41, adapter, plan, valid } = params;
  if (!valid()) return { ok: false, idempotentReplay: false, errorCode: 'LEASE_REQUIRED', prevWorldEventPct: 0 };
  const verified = await loadVerifiedWaveTxStoresV42(cr, adapter, coord);
  if (verified.ok === false) return { ok: false, idempotentReplay: false, errorCode: verified.errorCode, prevWorldEventPct: 0 };
  const loaded = verified.state;
  const prevPct = loaded.curLedger.worldEventPct;

  const prior = adapter.readReceipt ? await adapter.readReceipt(meta.transactionId) : null;
  if (prior) {
    if (prior.phase !== meta.phaseTag) return { ok: false, idempotentReplay: false, errorCode: 'TX_PAYLOAD_CONFLICT', prevWorldEventPct: prevPct };
    if (prior.status === 'committed') {
      params.progress?.commit();
      await v41.reloadFromGateway();
      return { ok: true, idempotentReplay: true, receipt: prior, nextEnvelope: loaded.env, nextLedger: loaded.curLedger, prevWorldEventPct: prevPct };
    }
  }
  if (loaded.bundle.checksumCrc32 !== cr.lastCrc32 || loaded.bundle.bufferTag === cr.activeBufferTag) {
    return { ok: false, idempotentReplay: false, errorCode: 'HOST_VERSION_MISMATCH', prevWorldEventPct: prevPct };
  }
  if (v41.getSession().rev !== loaded.env.rev) await v41.reloadFromGateway();
  const liveSess = v41.getSession();
  if (isEquipmentStorageFullV41(liveSess)) {
    return { ok: false, idempotentReplay: false, errorCode: 'STASH_CAPACITY_FULL', prevWorldEventPct: prevPct };
  }
  const rollDraw = drawUint32V4(liveSess.runtime.rng, 'lootAndForge');
  const activePlan = planSingleWaveSettlementV42({
    ...plan.input, isOnline: plan.input.isOnline ?? true,
    rollByte: params.rollFromEnvelopeRng ? rollDraw.value % 100 : plan.input.rollByte,
  });
  const intent = buildSingleWaveLootIntentV42({
    areaLevel: activePlan.input.dropLevel, isBoss: activePlan.input.isBossWave,
    playersCount: activePlan.input.playersCount, rollByte: activePlan.input.rollByte,
    lootContextV42: activePlan.lootContextV42, guaranteedFixedEmbers: activePlan.emberSettlement.guaranteedEmber,
    expectedRev: liveSess.rev, claimId: liveSess.claimWatermark + 1, lootFilter: params.lootFilter,
  });
  const seededSess = { ...liveSess, runtime: { ...liveSess.runtime, rng: rollDraw.streams } };
  const planned = planIntentV41(seededSess, intent, v41.getCatalog());
  if (!planned.ok || !planned.candidateSession) {
    return { ok: false, idempotentReplay: false, errorCode: planned.errorCode ?? 'PLAN_REJECTED', prevWorldEventPct: prevPct };
  }

  const hostMaterials = resolvePlannedWaveHostMaterialsV42(activePlan, loaded.curLedger, planned.candidateSession.runtime.rng);
  const nextRev = liveSess.rev + 1;
  const split = stripInlineStashToSlimDraftV43(toEnvelopeDraftV41({
    ...planned.candidateSession, rev: nextRev,
    runtime: { ...planned.candidateSession.runtime, rng: hostMaterials.nextStreams },
  }, nextRev));
  const slimEnv = sealEnvelopeV41(split.slimDraft);
  const commitNext = split.slimDraft.vaultSha256 !== loaded.env.vaultSha256
    ? attachNonEnumerableStashHintV43(slimEnv, split.targetStash)
    : slimEnv;
  const nextEnvelope = split.targetStash.length > 0 ? { ...slimEnv, stash: split.targetStash } : slimEnv;
  const hostBundle = buildWaveHostBundleV42({ cr, loaded, nextLedger: hostMaterials.nextLedger,
    progress: params.progress?.after,
    capturedEpoch: params.progress?.capturedEpoch,
    sample: params.sampleTicks ? { ticks: params.sampleTicks, input: activePlan.input, env: slimEnv, mercenary: params.mercenary } : undefined });
  const receipt = await commitCrossStoreV42(
    cr.getStorageAdapter(), adapter, hostBundle, commitNext, loaded.env.payloadSha256,
    {
      transactionId: meta.transactionId, characterId: meta.characterId, runOrBatchId: params.runOrBatchId,
      phase: meta.phaseTag, sequence: params.sequence, hostRevision: loaded.bundle.savedAt,
    },
    valid, undefined, params.writeContext,
  );
  if (!valid()) return { ok: false, idempotentReplay: false, errorCode: 'LEASE_REVOKED_AFTER_COMMIT', prevWorldEventPct: prevPct };
  params.progress?.commit();
  nextLogicalClockMsV4(hostBundle.savedAt);
  publishWaveHostLedgerV43(cr, loaded, hostBundle, params.sampleTicks, params.progress?.capturedEpoch);
  await v41.reloadFromGateway();
  return {
    ok: true, idempotentReplay: false, receipt, effectivePlan: activePlan, hostMaterials,
    nextEnvelope, nextLedger: hostMaterials.nextLedger, prevWorldEventPct: prevPct,
  };
}

export async function commitOnlineWaveCrossStoreV42(
  params: CommitOnlineWaveCrossStoreParamsV42,
): Promise<CommitOnlineWaveCrossStoreResultV42> {
  if (!params.valid()) return { ok: false, idempotentReplay: false, errorCode: 'LEASE_REQUIRED', prevWorldEventPct: 0 };
  const beforeSess = params.v41.getSession();
  const coord: V41SlotCoordinate = { accountId: beforeSess.accountId, domain: beforeSess.domain, slotId: beforeSess.slotId };
  const phase = 'online_wave_settle';
  const phaseTag = `${phase}:${params.plan.input.sourceKind}:${params.plan.input.waypointId ?? 'exp'}:w${params.plan.input.waveNumber}`;
  const characterId = `${beforeSess.slotId}:${beforeSess.heroMeta.createdLogicalMs}`;
  const transactionId = buildEconomyTransactionIdV42({
    accountId: beforeSess.accountId, domain: beforeSess.domain, slotId: beforeSess.slotId,
    characterId, runOrBatchId: params.runOrBatchId, phase, sequence: params.sequence,
  });
  return runExclusiveHostSaveV42(() => executeOnlineWaveCrossStoreV42(params, coord, { transactionId, characterId, phaseTag }));
}
