/** V4.2.0.11 · Paid entry, checkpoint, killed-fact, delivery, abandon and first-clear claim. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { getMissingSunderElementsV42, resolveChosenSunderClaimV42 } from '../itemization/realmRewardsV42.js';
import type { WaveLootFilterSpecV41 } from '../itemization/stashAndCombatIntentsV41.js';
import type { EconomyTxBaseContextV42 } from './materialCrossStoreTxV42.js';
import { applyPandemoniumLedgerDeltaV42, resolveWorldEventOutcomeV42 } from './materialLedgerAndDropsV42.js';
import { quoteRealmPaymentV42, type RealmPaymentKindV42 } from './paymentQuotesAndEmbersV42.js';
import { getRealmSpecByKindV42, type EndgameRealmKindV42 } from './waypointAndRealmCatalogV42.js';
import { applySpawnedWaveToCombatHostV42 } from './zoneEcologyAndRealmsV42.js';
import { spawnRealmWaveV42 } from './realmEncounterWavesV42.js';
import {
  assertRealmCheckpointAdvanceV42, captureRealmCheckpointV42, cloneRealmDataV42,
  type RealmCharacterStateV42, type RealmClaimSelectionV42, type RealmCombatCheckpointV42, type RealmEncounterV42,
} from './realmEncounterStateV42.js';
import { isEquipmentStorageFullV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { deliverFrozenRealmRewardV42, freezeRealmRewardV42 } from './realmEncounterRewardsV42.js';
import { commitRealmMutationV42 } from './realmEncounterTransactionV42.js';

export interface OpenRealmRequestV42 {
  readonly realmKind: EndgameRealmKindV42;
  readonly requestedPaymentKind?: RealmPaymentKindV42;
  readonly forceSummon?: boolean;
  readonly isOffline?: boolean;
  readonly atSafeWaveBoundary: boolean;
  readonly hasPendingSettlement: boolean;
  readonly checkpoint: RealmCombatCheckpointV42;
  readonly playersCount: number;
  readonly expectedQuoteFingerprint?: string;
}

function withCheckpointRuntimeV42(env: ChronicleSaveEnvelopeV41, cp: RealmCombatCheckpointV42): ChronicleSaveEnvelopeV41 {
  return { ...env, runtime: { ...env.runtime, frame: cp.world.frame,
    life: cp.world.hero.life, mana: cp.world.hero.mana, rng: cp.world.rng } };
}

function spawnCheckpointV42(encounter: RealmEncounterV42, checkpoint: RealmCombatCheckpointV42): RealmCombatCheckpointV42 {
  const cp = cloneRealmDataV42(checkpoint);
  const spawned = spawnRealmWaveV42({ ...encounter, streams: cp.world.rng });
  applySpawnedWaveToCombatHostV42(cp.combat, cp.world, spawned);
  cp.combat.activeSpawnedWaveV42 = spawned;
  return captureRealmCheckpointV42(cp.world, cp.combat);
}

export function openRealmEncounterV42(ctx: EconomyTxBaseContextV42, request: OpenRealmRequestV42) {
  return commitRealmMutationV42(ctx, 'realm_entry', request, (snap, state) => {
    if (ctx.sequence !== 0 || !ctx.runOrBatchId) throw new Error('INVALID_REALM_ENTRY_IDENTITY');
    const cp = captureRealmCheckpointV42(request.checkpoint.world, request.checkpoint.combat);
    if (cp.world.hero.life <= 0 || cp.combat.hero.hp <= 0) throw new Error('HERO_DEAD');
    if (!Number.isInteger(request.playersCount) || request.playersCount < 1 || request.playersCount > 8) throw new Error('INVALID_PLAYERS_COUNT');
    const lock = snap.oldBundle.realms[snap.realmKey]?.activeEncounterTxV42;
    const quote = quoteRealmPaymentV42({ ...request, difficulty: snap.difficulty, tormentTier: snap.tormentTier,
      clearedCurrentDifficulty: snap.clearedCurrentDifficulty, wallet: snap.envelope.wallet, ledger: snap.ledger,
      stashFull: isEquipmentStorageFullV41(snap.envelope),
      hasActiveSpecialEncounter: Boolean(state.encounter || lock), hasActiveLease: ctx.valid(), config: ctx.config });
    if (!quote.eligible) throw new Error(quote.errorCode ?? quote.reason);
    if (request.expectedQuoteFingerprint && quote.quoteFingerprint !== request.expectedQuoteFingerprint) throw new Error('QUOTE_STALE_REFRESH_REQUIRED');
    const debit = applyPandemoniumLedgerDeltaV42(snap.ledger, quote.hostDebit);
    if (!debit.ok) throw new Error(debit.errorCode);
    const encounter: RealmEncounterV42 = {
      realmKind: request.realmKind, runId: ctx.runOrBatchId, characterId: snap.characterId,
      returnLocation: { currentNodeId: snap.hostSlot.currentNodeId ?? 'd0_camp',
        battleTrackMode: snap.hostSlot.battleTrackMode ?? 'expedition', activeWaypointId: snap.hostSlot.activeWaypointId ?? null,
        waypointWaveNumber: snap.hostSlot.waypointWaveNumber ?? 1, waypointCycleIndex: snap.hostSlot.waypointCycleIndex ?? 1 },
      title: quote.realmLabel, difficulty: quote.difficulty, tormentTier: quote.tormentTier,
      paymentKind: quote.paymentKind, targetOrganBoss: quote.targetOrganBoss, playersCount: request.playersCount,
      phase: 'active', waveNumber: 1, checkpointNumber: 0, checkpoint: cp,
      streams: cp.world.rng, frozenReward: null,
      firstUberVictory: request.realmKind === 'uber_tristram' && !(state.victories.uber_tristram ?? 0),
    };
    const checkpoint = spawnCheckpointV42(encounter, cp);
    const wallet = { ...snap.envelope.wallet,
      gold: snap.envelope.wallet.gold - (quote.v41Debit.gold ?? 0),
      arcaneDust: snap.envelope.wallet.arcaneDust - (quote.v41Debit.arcaneDust ?? 0),
      worldstoneEmbers: snap.envelope.wallet.worldstoneEmbers - (quote.v41Debit.worldstoneEmbers ?? 0) };
    return { state: { ...state, encounter: { ...encounter, checkpoint, streams: checkpoint.world.rng } },
      ledger: debit.next, envelope: withCheckpointRuntimeV42({ ...snap.envelope, wallet }, checkpoint) };
  });
}

function requireEncounterV42(state: RealmCharacterStateV42, runId: string): RealmEncounterV42 {
  if (!state.encounter || state.encounter.runId !== runId) throw new Error('REALM_RUN_NOT_ACTIVE');
  return state.encounter;
}

export function saveRealmCheckpointV42(ctx: EconomyTxBaseContextV42, checkpoint: RealmCombatCheckpointV42,
  expectedCheckpointNumber: number) {
  return commitRealmMutationV42(ctx, 'realm_checkpoint', { checkpoint, expectedCheckpointNumber }, (snap, state) => {
    const encounter = requireEncounterV42(state, ctx.runOrBatchId);
    if (encounter.phase !== 'active' || encounter.checkpointNumber !== expectedCheckpointNumber) throw new Error('STALE_REALM_CHECKPOINT');
    const cp = captureRealmCheckpointV42(checkpoint.world, checkpoint.combat);
    assertRealmCheckpointAdvanceV42(encounter, cp);
    return { state: { ...state, encounter: { ...encounter, checkpoint: cp, streams: cp.world.rng,
      checkpointNumber: encounter.checkpointNumber + 1 } }, envelope: withCheckpointRuntimeV42(snap.envelope, cp) };
  });
}

/** Commit the kill fact and the concrete reward BEFORE attempting any storage delivery. */
export function prepareRealmWaveClearV42(ctx: EconomyTxBaseContextV42, checkpoint: RealmCombatCheckpointV42,
  expectedCheckpointNumber: number, lootFilter?: WaveLootFilterSpecV41, magicFind = 50) {
  return commitRealmMutationV42(ctx, 'realm_killed', { checkpoint, expectedCheckpointNumber, lootFilter, magicFind }, (snap, state) => {
    const encounter = requireEncounterV42(state, ctx.runOrBatchId);
    if (encounter.phase !== 'active' || encounter.checkpointNumber !== expectedCheckpointNumber) throw new Error('STALE_REALM_CHECKPOINT');
    const cp = captureRealmCheckpointV42(checkpoint.world, checkpoint.combat);
    assertRealmCheckpointAdvanceV42(encounter, cp);
    if (cp.world.hero.life <= 0 || cp.combat.hero.hp <= 0) throw new Error('HERO_DEAD');
    if (!cp.world.enemies.length || cp.world.enemies.some((e) => e.life > 0) || cp.combat.enemies.some((e: any) => e.hp > 0)) throw new Error('REALM_ENEMIES_ALIVE');
    const killed = { ...encounter, checkpoint: cp };
    const frozenReward = freezeRealmRewardV42(snap.envelope, killed, lootFilter, magicFind);
    const settling: RealmEncounterV42 = { ...killed, phase: 'settling', frozenReward,
      checkpointNumber: encounter.checkpointNumber + 1, streams: frozenReward.nextRng };
    const envelope = withCheckpointRuntimeV42(snap.envelope, cp);
    return { state: { ...state, encounter: settling }, envelope: { ...envelope,
      claimWatermark: snap.envelope.claimWatermark + 1,
      itemSequence: frozenReward.itemSequence, runtime: { ...envelope.runtime, rng: frozenReward.nextRng } } };
  });
}

export function commitRealmWaveClearV42(ctx: EconomyTxBaseContextV42) {
  return commitRealmMutationV42(ctx, 'realm_delivery', {}, (snap, state) => {
    const encounter = requireEncounterV42(state, ctx.runOrBatchId);
    if (encounter.phase !== 'settling' || !encounter.frozenReward) throw new Error('REALM_NOT_SETTLING');
    const reward = encounter.frozenReward;
    let envelope = deliverFrozenRealmRewardV42(snap.envelope, reward);
    const spec = getRealmSpecByKindV42(encounter.realmKind)!;
    if (encounter.waveNumber < spec.totalWaves) {
      const next = { ...encounter, phase: 'active' as const, waveNumber: encounter.waveNumber + 1, frozenReward: null };
      const previous = cloneRealmDataV42(encounter.checkpoint);
      // Preserve any non-loot stream evolution while delivery was pending.
      previous.world.rng = { ...previous.world.rng, lootAndForge: envelope.runtime.rng.lootAndForge };
      const checkpoint = spawnCheckpointV42(next, previous);
      envelope = withCheckpointRuntimeV42(envelope, checkpoint);
      return { state: { ...state, encounter: { ...next, checkpoint, streams: checkpoint.world.rng } }, envelope };
    }
    let ledger = snap.ledger;
    if (encounter.realmKind === 'mini_uber') {
      const delta = applyPandemoniumLedgerDeltaV42(ledger, { organs: { [encounter.targetOrganBoss!.organ]: 1 } });
      if (!delta.ok) throw new Error(delta.errorCode);
      ledger = delta.next;
    }
    if (encounter.realmKind === 'world_dclone') ledger = resolveWorldEventOutcomeV42(ledger, 'victory', { config: ctx.config }).nextLedger;
    return { state: { ...state, encounter: null,
      lastTerminal: { runId: encounter.runId, outcome: 'victory', returnLocation: encounter.returnLocation },
      victories: { ...state.victories, [encounter.realmKind]: (state.victories[encounter.realmKind] ?? 0) + 1 },
      sunderEntitlement: reward.createsSunderEntitlement ? { id: `${encounter.runId}:sunder`, status: 'pending' as const } : state.sunderEntitlement,
    }, envelope, ledger };
  });
}

export function abandonRealmEncounterV42(ctx: EconomyTxBaseContextV42, outcome: 'abandon' | 'defeat') {
  return commitRealmMutationV42(ctx, 'realm_abandon', { outcome }, (snap, state) => {
    const encounter = requireEncounterV42(state, ctx.runOrBatchId);
    if (encounter.phase === 'settling') throw new Error('REALM_SETTLEMENT_REQUIRED');
    return { state: { ...state, encounter: null,
      lastTerminal: { runId: encounter.runId, outcome, returnLocation: encounter.returnLocation } }, ledger: encounter.realmKind === 'world_dclone'
      ? resolveWorldEventOutcomeV42(snap.ledger, outcome, { config: ctx.config }).nextLedger : snap.ledger };
  });
}

export function claimRealmSunderV42(ctx: EconomyTxBaseContextV42, selection: RealmClaimSelectionV42) {
  return commitRealmMutationV42(ctx, 'realm_sunder_claim', selection, (snap, state) => {
    if (!state.sunderEntitlement || state.sunderEntitlement.id !== selection.entitlementId || state.sunderEntitlement.status !== 'pending') throw new Error('NO_PENDING_SUNDER_ENTITLEMENT');
    const env = snap.envelope;
    const result = resolveChosenSunderClaimV42({ classId: env.build.primaryClassId, lootProgress: env.lootProgress,
      walletRelics: env.wallet.relics, equippedRelics: env.relicSatchel.equippedRelics,
      chosenElement: selection.chosenElement, relicUid: `${selection.entitlementId}:relic` });
    if (!result.ok || !result.relic) throw new Error(result.errorCode ?? 'SUNDER_CLAIM_FAILED');
    return { state: { ...state, sunderEntitlement: { ...state.sunderEntitlement, status: 'claimed' as const } },
      envelope: { ...env, wallet: { ...env.wallet, relics: [...(env.wallet.relics ?? []), result.relic] }, lootProgress: result.nextLootProgress } };
  });
}

export function getRealmSunderChoicesV42(env: ChronicleSaveEnvelopeV41) {
  return getMissingSunderElementsV42(env.lootProgress, env.wallet.relics, env.relicSatchel.equippedRelics);
}
