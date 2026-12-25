/** V4.2.0.11 · Freeze concrete rewards before delivery, including when the stash is full. */
import type {
  ChronicleSaveEnvelopeV41, EconomyWalletV41, EquipmentInstanceV41, GrailDomainLedgerV41,
  LootPityProgressV41, RngFourStreamsStateV4,
} from '../contracts/index.js';
import { drawUint32V4 } from '../foundation/rng.js';
import { applyStashOrCombatIntentV41, BAG_CAPACITY_V41, STASH_CAPACITY_V41 } from '../itemization/stashAndCombatIntentsV41.js';
import { sessionFromEnvelopeV41 } from '../itemization/intentPlannerV41.js';
import { buildSingleWaveLootIntentV42 } from '../itemization/waveRewardsV41.js';
import {
  collectOwnedUniqueFacetFamiliesV42, resolveGuaranteedRealmRewardsV42,
} from '../itemization/realmRewardsV42.js';
import type { WaveLootFilterSpecV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { buildRealmLootContextV42 } from './realmEncounterWavesV42.js';
import type { RealmEncounterV42 } from './realmEncounterStateV42.js';

export interface FrozenRealmRewardV42 {
  readonly inventory: readonly EquipmentInstanceV41[];
  readonly stash: readonly EquipmentInstanceV41[];
  readonly walletBefore: EconomyWalletV41;
  readonly walletAfter: EconomyWalletV41;
  readonly lootProgress: LootPityProgressV41;
  readonly grail: GrailDomainLedgerV41;
  readonly itemSequence: number;
  readonly nextRng: RngFourStreamsStateV4;
  readonly createsSunderEntitlement: boolean;
}

export function freezeRealmRewardV42(env: ChronicleSaveEnvelopeV41, encounter: RealmEncounterV42,
  lootFilter?: WaveLootFilterSpecV41, magicFind = 50): FrozenRealmRewardV42 {
  const cur = sessionFromEnvelopeV41(env);
  const ctx = buildRealmLootContextV42(encounter, encounter.firstUberVictory);
  // Generate the ordinary wave in an empty delivery tray, so storage pressure cannot reroll it.
  const draw = drawUint32V4(encounter.checkpoint.world.rng, 'lootAndForge');
  const tray = { ...cur, inventory: [], stash: [], runtime: { ...cur.runtime, rng: draw.streams } };
  const ordinaryContext = { ...ctx, guaranteedRealmReward: undefined };
  const intent = buildSingleWaveLootIntentV42({
    areaLevel: encounter.checkpoint.combat.activeWaveV42.areaLevel,
    isBoss: encounter.checkpoint.combat.enemies.some((e: any) => e.isBoss),
    playersCount: encounter.playersCount, rollByte: draw.value % 100, expectedRev: cur.rev,
    claimId: cur.claimWatermark + 1, lootContextV42: ordinaryContext, lootFilter,
  });
  const applied = applyStashOrCombatIntentV41(tray, intent, magicFind);
  if (!applied.next) throw new Error(applied.errorCode ?? 'REALM_REWARD_PLAN_FAILED');
  const next = applied.next;
  const reward = resolveGuaranteedRealmRewardsV42({
    rngStreams: next.runtime.rng, classId: cur.build.primaryClassId, areaLevel: intent.areaLevel,
    nextItemSequence: next.itemSequence, uidPrefix: `realm_${encounter.runId}_${encounter.waveNumber}`,
    lootProgress: next.lootProgress, grail: next.grail,
    walletRelics: next.wallet.relics, equippedRelics: cur.relicSatchel.equippedRelics,
    ownedFacetFamilies: collectOwnedUniqueFacetFamiliesV42({ walletJewels: next.wallet.jewels,
      allEquipment: [...cur.inventory, ...(cur.stash ?? []), ...Object.values(cur.equippedBySlot), ...Object.values(cur.mercEquippedBySlot)] }),
    lootContextV42: ctx,
  });
  return {
    inventory: [...next.inventory, ...reward.bonusItems], stash: next.stash ?? [],
    walletBefore: cur.wallet, walletAfter: { ...next.wallet,
      worldstoneEmbers: next.wallet.worldstoneEmbers + (ctx.guaranteedRealmReward?.bonusEmbers ?? 0),
      ...(ctx.guaranteedRealmReward?.bonusStygianSigils || next.wallet.stygianSigil !== undefined
        ? { stygianSigil: (next.wallet.stygianSigil ?? 0) + (ctx.guaranteedRealmReward?.bonusStygianSigils ?? 0) } : {}),
      relics: [...(next.wallet.relics ?? []), ...reward.bonusRelics], jewels: [...next.wallet.jewels, ...reward.bonusJewels] },
    lootProgress: reward.nextLootProgress, grail: reward.nextGrail, itemSequence: reward.nextItemSequence,
    nextRng: reward.nextRng, createsSunderEntitlement: reward.pendingSunderChoiceElements.length > 0,
  };
}

function mergeCountDeltaV42(current: Readonly<Record<string, number>>, before: Readonly<Record<string, number>>,
  after: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  const out = { ...current };
  for (const [key, count] of Object.entries(after)) out[key] = (out[key] ?? 0) + count - (before[key] ?? 0);
  return out;
}

export function realmRewardSpaceNeededV42(storage: Pick<ChronicleSaveEnvelopeV41, 'inventory' | 'stash'>, reward: FrozenRealmRewardV42): number {
  const bagRoom = Math.max(0, BAG_CAPACITY_V41 - storage.inventory.length);
  const overflow = Math.max(0, reward.inventory.length + reward.stash.length - bagRoom);
  return Math.max(0, (storage.stash?.length ?? 0) + overflow - STASH_CAPACITY_V41);
}

export function deliverFrozenRealmRewardV42(env: ChronicleSaveEnvelopeV41, reward: FrozenRealmRewardV42): ChronicleSaveEnvelopeV41 {
  if (realmRewardSpaceNeededV42(env, reward)) throw new Error('STASH_CAPACITY_FULL');
  const items = [...reward.inventory, ...reward.stash];
  const bagRoom = Math.max(0, BAG_CAPACITY_V41 - env.inventory.length);
  const inventory = [...env.inventory, ...items.slice(0, bagRoom)];
  const stash = [...(env.stash ?? []), ...items.slice(bagRoom)];
  const wallet = { ...env.wallet };
  for (const key of ['gold', 'arcaneDust', 'forgeShards', 'worldstoneEmbers'] as const) {
    wallet[key] += reward.walletAfter[key] - reward.walletBefore[key];
  }
  const mDelta = (reward.walletAfter.miasmaEssence ?? 0) - (reward.walletBefore.miasmaEssence ?? 0);
  if (mDelta !== 0 || wallet.miasmaEssence !== undefined) wallet.miasmaEssence = (wallet.miasmaEssence ?? 0) + mDelta;
  const sDelta = (reward.walletAfter.stygianSigil ?? 0) - (reward.walletBefore.stygianSigil ?? 0);
  if (sDelta !== 0 || wallet.stygianSigil !== undefined) wallet.stygianSigil = (wallet.stygianSigil ?? 0) + sDelta;
  wallet.runes = mergeCountDeltaV42(wallet.runes, reward.walletBefore.runes, reward.walletAfter.runes);
  wallet.gems = mergeCountDeltaV42(wallet.gems, reward.walletBefore.gems, reward.walletAfter.gems);
  wallet.jewels = [...wallet.jewels, ...reward.walletAfter.jewels.slice(reward.walletBefore.jewels.length)];
  wallet.relics = [...(wallet.relics ?? []), ...(reward.walletAfter.relics ?? []).slice(reward.walletBefore.relics?.length ?? 0)];
  return { ...env, inventory, stash, wallet,
    lootProgress: { ...reward.lootProgress, collectedSunderElements: [...new Set([
      ...(env.lootProgress.collectedSunderElements ?? []), ...(reward.lootProgress.collectedSunderElements ?? []),
    ])] },
    grail: { ...reward.grail, discoveredCatalogIds: [...new Set([...env.grail.discoveredCatalogIds, ...reward.grail.discoveredCatalogIds])] },
  };
}
