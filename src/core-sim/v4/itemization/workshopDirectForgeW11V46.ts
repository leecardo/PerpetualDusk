/**
 * PerpetualDusk V4.6 (M02) · Altar `W11` Direct Sigil Forge (`咒印直铸`, `random_variance`)
 * - Two mutually exclusive pools: `'defense'` (`2 × miasmaEssence`, affixes `99..104`) and
 *   `'mastery'` (`1 × stygianSigil`, 14 frozen old affixes + `105..109`).
 * - Empty-slot only (`< 4` affixes on `magic | rare | crafted | monster_infrequent`), `!item.corrupted`,
 *   ALLOWS `item.locked === true` (`locked` only blocks `W10` salvage / sale).
 * - Rolls `T3..T5` proportionally within ilvl-legal tiers (`55 / 35 / 10`), never promotes ★T0.
 * - Fixed cost: `10 FP` + `2 × goldCraftCost` + `2 × dustCraftCost` + `2 × forgeShards` + pool special material.
 */

import type {
  ChronicleSaveEnvelopeV41,
  EconomyWalletV41,
  EquipmentInstanceV41,
  ItemBaseDefinitionV41,
  ItemRarityV41,
  RolledAffixInstanceV41,
  TransactionReceiptV42,
} from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { diagnoseDirectForgeWalletDeficitV47 } from '../uiProjection/terminologyAndRulesV47.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { stripInlineStashToSlimDraftV43 } from '../../../storage-adapter/v41/domainVaultV43.js';
import type { CrossIntentV42 } from '../../../storage-adapter/v41/crossStoreV42.js';
import type { TabLeaseWriteContextV41 } from '../../../storage-adapter/v41/tabLeaseWriteGuardV41.js';
import type { IV41StorageAdapter, V41SlotCoordinate } from '../../../storage-adapter/v41/typesV41.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import {
  areAffixFamiliesMutexConflictingV46,
  W11_DEFENSE_POOL_AFFIX_IDS_V46,
  W11_MASTERY_POOL_AFFIX_IDS_V46,
} from './affixesThreatAndTriMasteryV46.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { planIntentV41, toEnvelopeDraftV41, type V41SessionState } from './intentPlannerV41.js';
import { quantizeAffixScalarV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import type { V41LiveSession } from './sessionV41.js';
import { locateWorkshopItemV41, writeBackWorkshopItemV41 } from './workshopForgeAndSocketsV41.js';

export type W11ForgePoolKindV46 = 'defense' | 'mastery';

export const W11_FIXED_FP_COST_V46 = 10 as const;
export const W11_FIXED_SHARD_COST_V46 = 2 as const;
export const W11_TIER_WEIGHTS_V46: Readonly<Record<3 | 4 | 5, number>> = Object.freeze({ 3: 55, 4: 35, 5: 10 });
const W11_ELIGIBLE_RARITIES_V46 = new Set<ItemRarityV41>(['magic', 'rare', 'crafted', 'monster_infrequent']);

export interface W11EligibleTierEntryV46 {
  readonly tier: 3 | 4 | 5;
  readonly reqLevel: number;
  readonly weight: number;
  readonly probability: number;
  readonly scalarLo: number;
  readonly scalarHi: number;
}

export interface W11DirectForgeQuoteV46 {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly previewToken: string;
  readonly itemUid: string;
  readonly pool: W11ForgePoolKindV46;
  readonly affixId: string;
  readonly fpCost: number;
  readonly goldCost: number;
  readonly dustCost: number;
  readonly shardCost: number;
  readonly miasmaCost: number;
  readonly sigilCost: number;
  readonly eligibleTiers: readonly W11EligibleTierEntryV46[];
  readonly guaranteedT3: boolean;
  readonly willPromoteMagicToRare: boolean;
  readonly costSummaryZh: string;
  readonly rollBoundsZh: string | null;
  readonly deficitSummaryZh?: string | null;
}

export function getW11PoolAffixIdsV46(pool: W11ForgePoolKindV46): readonly string[] {
  return pool === 'defense' ? W11_DEFENSE_POOL_AFFIX_IDS_V46 : W11_MASTERY_POOL_AFFIX_IDS_V46;
}

export function listCompatibleW11PoolAffixesV46(baseCategory: string, pool: W11ForgePoolKindV46): readonly string[] {
  return getW11PoolAffixIdsV46(pool).filter((id) => {
    const fam = getAffixFamilyByIdV41(id);
    return Boolean(fam && fam.allowedCategories.includes(baseCategory as any));
  });
}

function computeItemForgeFingerprintV46(item: EquipmentInstanceV41 | undefined): string {
  if (!item) return 'NO_ITEM';
  const { locked: _lockedIgnored, ...core } = item;
  return sha256CanonicalV4(core).slice(0, 16);
}

export function buildW11PreviewTokenV46(params: {
  readonly session: Pick<V41SessionState, 'accountId' | 'domain' | 'slotId' | 'rev' | 'heroMeta'>;
  readonly item: EquipmentInstanceV41 | undefined;
  readonly pool: W11ForgePoolKindV46;
  readonly affixId: string;
  readonly goldCost: number;
  readonly dustCost: number;
}): string {
  const s = params.session;
  const fp = computeItemForgeFingerprintV46(params.item);
  const costSig = `${params.goldCost}/${params.dustCost}/${W11_FIXED_SHARD_COST_V46}/${W11_FIXED_FP_COST_V46}`;
  return ['W11', s.accountId, s.domain, s.slotId, String(s.heroMeta.createdLogicalMs), String(s.rev),
    params.item?.itemUid ?? 'NONE', fp, params.pool, params.affixId || 'NONE', costSig].join(':');
}

function validateW11ItemAndAffixPrecheckV46(
  item: EquipmentInstanceV41,
  base: ItemBaseDefinitionV41,
  pool: W11ForgePoolKindV46,
  affixId: string,
  fam: AffixFamilyDefinitionV41 | undefined,
): string | null {
  if (item.corrupted) return 'ITEM_CORRUPTED_LOCKED';
  if (!W11_ELIGIBLE_RARITIES_V46.has(item.rarity)) return 'RARITY_NOT_ELIGIBLE_FOR_W11';
  if (!getW11PoolAffixIdsV46(pool).includes(affixId)) return 'AFFIX_NOT_IN_W11_POOL';
  if (!fam || !fam.allowedCategories.includes(base.category)) return 'AFFIX_INCOMPATIBLE_WITH_BASE';
  if (item.affixes.some((a) => a.affixId === fam.affixId)) return 'AFFIX_ALREADY_PRESENT_USE_W01';
  if (item.affixes.length >= 4) return 'MAX_AFFIX_SLOTS_REACHED';
  if (item.affixes.filter((a) => getAffixFamilyByIdV41(a.affixId)?.slotType === fam.slotType).length >= 2) {
    return 'PREFIX_OR_SUFFIX_SLOTS_FULL';
  }
  const hasMutex = item.affixes.some((a) => {
    const exFam = getAffixFamilyByIdV41(a.affixId);
    return exFam ? areAffixFamiliesMutexConflictingV46(exFam, fam) : false;
  });
  return hasMutex ? 'AFFIX_MUTEX_CONFLICT' : null;
}

function computeW11EligibleTiersV46(itemLevel: number, fam: AffixFamilyDefinitionV41): readonly W11EligibleTierEntryV46[] {
  const rawTiers = ([3, 4, 5] as const).filter((t) => itemLevel >= fam.tierReqLevels[t - 1]);
  if (rawTiers.length === 0) return [];
  const totalWeight = rawTiers.reduce((s, t) => s + W11_TIER_WEIGHTS_V46[t], 0);
  return Object.freeze(
    rawTiers.map((t) => {
      const [lo, hi] = fam.tierRanges[t - 1];
      return Object.freeze({
        tier: t, reqLevel: fam.tierReqLevels[t - 1], weight: W11_TIER_WEIGHTS_V46[t],
        probability: W11_TIER_WEIGHTS_V46[t] / totalWeight,
        scalarLo: quantizeAffixScalarV41(lo, fam), scalarHi: quantizeAffixScalarV41(hi, fam),
      });
    }),
  );
}

export function quoteW11DirectForgeV46(
  session: V41SessionState,
  input: { readonly itemUid: string; readonly pool: W11ForgePoolKindV46; readonly affixId: string },
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): W11DirectForgeQuoteV46 {
  const locRes = locateWorkshopItemV41(session, input.itemUid, catalog);
  const item = locRes.found?.item;
  const base = locRes.found?.base;
  const fam = getAffixFamilyByIdV41(input.affixId);
  const goldCost = fam ? fam.goldCraftCost * 2 : 0;
  const dustCost = fam ? fam.dustCraftCost * 2 : 0;
  const miasmaCost = input.pool === 'defense' ? 2 : 0;
  const sigilCost = input.pool === 'mastery' ? 1 : 0;
  const previewToken = buildW11PreviewTokenV46({ session, item, pool: input.pool, affixId: input.affixId, goldCost, dustCost });

  const fail = (
    errorCode: string,
    costSummaryZh = '零消耗拦截',
    tiers: readonly W11EligibleTierEntryV46[] = [],
    deficitSummaryZh: string | null = null,
  ): W11DirectForgeQuoteV46 => ({
    ok: false, errorCode, previewToken, itemUid: input.itemUid, pool: input.pool, affixId: input.affixId,
    fpCost: W11_FIXED_FP_COST_V46, goldCost, dustCost, shardCost: W11_FIXED_SHARD_COST_V46, miasmaCost, sigilCost,
    eligibleTiers: tiers, guaranteedT3: tiers.length === 1 && tiers[0].tier === 3,
    willPromoteMagicToRare: Boolean(item && item.rarity === 'magic' && item.affixes.length + 1 >= 3),
    costSummaryZh, rollBoundsZh: null, deficitSummaryZh,
  });

  if (!locRes.found || !item || !base) return fail(locRes.errorCode ?? 'ITEM_NOT_FOUND');
  const preErr = validateW11ItemAndAffixPrecheckV46(item, base, input.pool, input.affixId, fam);
  if (preErr || !fam) {
    if (preErr === 'AFFIX_MUTEX_CONFLICT' && fam) {
      const conflictFam = item.affixes
        .map((a) => getAffixFamilyByIdV41(a.affixId))
        .find((ex) => Boolean(ex && areAffixFamiliesMutexConflictingV46(ex, fam)));
      const conflictZh = conflictFam?.label ?? '现有同组词缀';
      return fail(preErr, '零消耗拦截', [], `词缀互斥：与该装备现有词缀「${conflictZh}」同组冲突，无法直铸「${fam.label}」`);
    }
    if (preErr === 'AFFIX_ALREADY_PRESENT_USE_W01' && fam) {
      return fail(preErr, '零消耗拦截', [], `该装备已拥有「${fam.label}」，请改用「附加/升阶词缀」升阶已有词缀`);
    }
    return fail(preErr ?? 'AFFIX_INCOMPATIBLE_WITH_BASE');
  }

  const eligibleTiers = computeW11EligibleTiersV46(item.itemLevel, fam);
  if (eligibleTiers.length === 0) {
    return fail(
      'ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01',
      '物品等级不足 T3 准入，请改用「附加/升阶词缀」从 T5 起铸',
      [],
      `物品等级（物等 ${item.itemLevel}）未达「${fam.label}」T3 门槛（需物等 ${fam.tierReqLevels[2]}），请改用「附加/升阶词缀」从 T5 起铸`,
    );
  }

  const specialZh = input.pool === 'defense' ? '2×渊瘴凝粹' : '1×冥河咒印';
  const costSummaryZh = `固定 ${W11_FIXED_FP_COST_V46} 潜能 + ${goldCost} 金币 + ${dustCost} 粉尘 + ${W11_FIXED_SHARD_COST_V46} 碎块 + ${specialZh}`;
  if (item.remainingFp < W11_FIXED_FP_COST_V46) {
    return fail('INSUFFICIENT_FP', costSummaryZh, eligibleTiers, `剩余锻造潜能不足（需 10 点，当前仅剩 ${item.remainingFp} 点）`);
  }

  const w = session.wallet;
  const deficitDiag = diagnoseDirectForgeWalletDeficitV47(
    { pool: input.pool, goldCost, dustCost, shardCost: W11_FIXED_SHARD_COST_V46, specialCost: input.pool === 'defense' ? miasmaCost : sigilCost },
    { gold: w.gold, dust: w.arcaneDust, forgeShards: w.forgeShards, miasmaEssence: w.miasmaEssence ?? 0, stygianSigil: w.stygianSigil ?? 0 },
  );
  if (!deficitDiag.affordable) {
    const poolZh = input.pool === 'defense' ? '咒印直铸·防御池' : '咒印直铸·专精池';
    const srcHint = deficitDiag.deficits.some((d) => d.key === 'miasmaEssence')
      ? '（渊瘴凝粹出自噩梦巴尔、地狱安达利尔/督瑞尔及在线高危精英）'
      : deficitDiag.deficits.some((d) => d.key === 'stygianSigil')
        ? '（冥河咒印出自地狱后三幕尾王、在线恐怖地带轮换与三魔神秘境）'
        : '';
    return fail('INSUFFICIENT_WALLET', costSummaryZh, eligibleTiers, `${poolZh}材料不足：${deficitDiag.summaryZh}${srcHint}`);
  }

  const guaranteedT3 = eligibleTiers.length === 1 && eligibleTiers[0].tier === 3;
  const willPromoteMagicToRare = item.rarity === 'magic' && item.affixes.length + 1 >= 3;
  const probZh = guaranteedT3
    ? '必出 T3 (100%)'
    : eligibleTiers.map((e) => `T${6 - e.tier} ${(e.probability * 100).toFixed(2)}% [${e.scalarLo}..${e.scalarHi}]`).join(' / ');
  return {
    ok: true, previewToken, itemUid: input.itemUid, pool: input.pool, affixId: input.affixId,
    fpCost: W11_FIXED_FP_COST_V46, goldCost, dustCost, shardCost: W11_FIXED_SHARD_COST_V46,
    miasmaCost, sigilCost, eligibleTiers, guaranteedT3, willPromoteMagicToRare, costSummaryZh,
    rollBoundsZh: `【${fam.label}】空位直铸（${probZh}${willPromoteMagicToRare ? '；蓝装满 3 词自动晋升亮金' : ''}，零 ★T0）`,
  };
}

export function applyCraftW11DirectForgeV46(
  cur: V41SessionState,
  spec: { readonly itemUid: string; readonly pool: W11ForgePoolKindV46; readonly affixId: string; readonly previewToken?: string },
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const quote = quoteW11DirectForgeV46(cur, spec, catalog);
  if (!quote.ok) return { errorCode: quote.errorCode };
  if (spec.previewToken !== undefined && spec.previewToken !== quote.previewToken) return { errorCode: 'STALE_PREVIEW_TOKEN' };

  const locRes = locateWorkshopItemV41(cur, spec.itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode ?? 'ITEM_NOT_FOUND' };
  const { item, location } = locRes.found;
  const fam = getAffixFamilyByIdV41(spec.affixId)!;

  const tierDraw = drawFloat01V4(cur.runtime.rng, 'lootAndForge');
  const valDraw = drawFloat01V4(tierDraw.streams, 'lootAndForge');
  let cursor = tierDraw.value;
  let chosenEntry = quote.eligibleTiers[quote.eligibleTiers.length - 1];
  for (const entry of quote.eligibleTiers) {
    cursor -= entry.probability;
    if (cursor <= 0) { chosenEntry = entry; break; }
  }
  const [lo, hi] = fam.tierRanges[chosenEntry.tier - 1];
  const scalar = quantizeAffixScalarV41(lo + valDraw.value * (hi - lo), fam);
  const rolledInst: RolledAffixInstanceV41 = {
    affixId: fam.affixId, scope: fam.scope, tier: chosenEntry.tier,
    reqLevel: chosenEntry.reqLevel, payload: fam.buildPayload(scalar),
  };

  const nextAffixes = [...item.affixes, rolledInst];
  const updated: EquipmentInstanceV41 = {
    ...item,
    rarity: quote.willPromoteMagicToRare ? 'rare' : item.rarity,
    affixes: nextAffixes,
    remainingFp: item.remainingFp - quote.fpCost,
    totalGoldInvested: item.totalGoldInvested + quote.goldCost,
    totalDustInvested: item.totalDustInvested + quote.dustCost,
  };
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - quote.goldCost,
    arcaneDust: cur.wallet.arcaneDust - quote.dustCost,
    forgeShards: cur.wallet.forgeShards - quote.shardCost,
    miasmaEssence: (cur.wallet.miasmaEssence ?? 0) - quote.miasmaCost,
    stygianSigil: (cur.wallet.stygianSigil ?? 0) - quote.sigilCost,
  };
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, valDraw.streams) };
}

export interface CommitW11DirectForgeTxParamsV46 {
  readonly v41: V41LiveSession;
  readonly adapter: IV41StorageAdapter;
  readonly hostActiveSlot?: { readonly realm?: string; readonly _v41SlotId?: string; readonly _v41CreatedLogicalMs?: number } | null;
  readonly itemUid: string;
  readonly pool: W11ForgePoolKindV46;
  readonly affixId: string;
  readonly previewToken: string;
  readonly transactionId: string;
  readonly confirmDisableRisk?: boolean;
  readonly valid: () => boolean;
  readonly writeContext?: TabLeaseWriteContextV41;
}

export interface CommitW11DirectForgeTxResultV46 {
  readonly ok: boolean;
  readonly idempotentReplay: boolean;
  readonly errorCode?: string;
  readonly receipt?: TransactionReceiptV42;
  readonly nextEnvelope?: ChronicleSaveEnvelopeV41;
}

async function applyPersistedW11CrossIntentV46(params: {
  readonly v41: V41LiveSession;
  readonly adapter: IV41StorageAdapter;
  readonly coord: V41SlotCoordinate;
  readonly curSess: V41SessionState;
  readonly expectedHash: string;
  readonly slimNext: ChronicleSaveEnvelopeV41;
  readonly targetStash: readonly EquipmentInstanceV41[];
  readonly stashChanged: boolean;
  readonly transactionId: string;
  readonly phaseTag: string;
  readonly valid: () => boolean;
  readonly writeContext?: TabLeaseWriteContextV41;
}): Promise<CommitW11DirectForgeTxResultV46> {
  const { v41, adapter, coord, curSess, slimNext, valid } = params;
  const baseReceipt: TransactionReceiptV42 = {
    transactionId: params.transactionId, payloadHash: '', accountId: curSess.accountId, domain: curSess.domain,
    slotId: curSess.slotId, characterId: `${curSess.slotId}:${curSess.heroMeta.createdLogicalMs}`,
    runOrBatchId: params.transactionId, phase: params.phaseTag, sequence: 1, hostRevision: 0,
    v41Revision: curSess.rev, status: 'pending',
  };
  const payloadHash = sha256CanonicalV4({ expectedHash: params.expectedHash, slimNext, receipt: baseReceipt });
  const crossIntent: CrossIntentV42 = {
    receipt: { ...baseReceipt, payloadHash },
    expectedHash: params.expectedHash,
    next: slimNext,
    ...(params.stashChanged ? { vaultStash: params.targetStash } : {}),
  };
  try {
    await adapter.applyIntent!(crossIntent, false, valid, params.writeContext);
    const committedReceipt = await adapter.applyIntent!(crossIntent, true, valid, params.writeContext);
    await v41.reloadFromGateway();
    const reloaded = await adapter.loadSlot(coord);
    return { ok: true, idempotentReplay: false, receipt: committedReceipt, nextEnvelope: reloaded.envelope ?? slimNext };
  } catch (err) {
    return { ok: false, idempotentReplay: false, errorCode: err instanceof Error ? err.message : String(err || 'W11_COMMIT_FAILED') };
  }
}

export async function commitW11DirectForgeTxV46(
  params: CommitW11DirectForgeTxParamsV46,
): Promise<CommitW11DirectForgeTxResultV46> {
  const { v41, adapter, hostActiveSlot, valid } = params;
  const phaseTag = `altar_w11:${params.pool}:${params.affixId}:${params.itemUid}`;
  const prior = adapter.readReceipt ? await adapter.readReceipt(params.transactionId) : null;
  if (prior) {
    if (prior.phase !== phaseTag) return { ok: false, idempotentReplay: false, errorCode: 'TX_PAYLOAD_CONFLICT' };
    if (prior.status === 'committed') {
      await v41.reloadFromGateway();
      const cur = v41.getSession();
      const loaded = await adapter.loadSlot({ accountId: cur.accountId, domain: cur.domain, slotId: cur.slotId });
      return { ok: true, idempotentReplay: true, receipt: prior, nextEnvelope: loaded.envelope ?? undefined };
    }
  }
  if (!valid()) return { ok: false, idempotentReplay: false, errorCode: 'LEASE_REQUIRED' };

  const curSess = v41.getSession();
  if (hostActiveSlot) {
    const expectedRealm = curSess.domain === 'expert' ? 'hardcore' : 'softcore';
    if ((hostActiveSlot.realm && hostActiveSlot.realm !== expectedRealm) ||
        hostActiveSlot._v41SlotId !== curSess.slotId ||
        hostActiveSlot._v41CreatedLogicalMs !== curSess.heroMeta.createdLogicalMs) {
      return { ok: false, idempotentReplay: false, errorCode: 'CHARACTER_OR_DOMAIN_NOT_ALIGNED' };
    }
  }

  const coord: V41SlotCoordinate = { accountId: curSess.accountId, domain: curSess.domain, slotId: curSess.slotId };
  const loaded = await adapter.loadSlot(coord);
  if (loaded.status !== 'OK' || !loaded.envelope) return { ok: false, idempotentReplay: false, errorCode: loaded.errorCode ?? 'V41_SLOT_UNAVAILABLE' };
  if (loaded.envelope.rev !== curSess.rev) return { ok: false, idempotentReplay: false, errorCode: 'STALE_PREVIEW_TOKEN' };

  const craftSpec = { craftId: 'W11' as const, itemUid: params.itemUid, pool: params.pool, affixId: params.affixId, previewToken: params.previewToken };
  const effCatalog = locateWorkshopItemV41(curSess, params.itemUid, v41.getCatalog()).found ? v41.getCatalog() : FORMAL_CATALOG_V41;
  const planned = planIntentV41(curSess, { kind: 'workshop_craft_v41', expectedRev: curSess.rev, craft: craftSpec, confirmDisableRisk: params.confirmDisableRisk }, effCatalog);
  if (!planned.ok || !planned.candidateSession) return { ok: false, idempotentReplay: false, errorCode: planned.errorCode ?? 'W11_PLAN_REJECTED' };

  if (adapter.applyIntent) {
    const nextRev = curSess.rev + 1;
    const split = stripInlineStashToSlimDraftV43(toEnvelopeDraftV41({ ...planned.candidateSession, rev: nextRev }, nextRev));
    return applyPersistedW11CrossIntentV46({
      v41, adapter, coord, curSess, expectedHash: loaded.envelope.payloadSha256,
      slimNext: sealEnvelopeV41(split.slimDraft), targetStash: split.targetStash,
      stashChanged: split.slimDraft.vaultSha256 !== loaded.envelope.vaultSha256,
      transactionId: params.transactionId, phaseTag, valid, writeContext: params.writeContext,
    });
  }

  const res = await v41.commitIntent({ kind: 'workshop_craft_v41', expectedRev: curSess.rev, craft: craftSpec, confirmDisableRisk: params.confirmDisableRisk });
  if (!res.ok) return { ok: false, idempotentReplay: false, errorCode: res.errorCode ?? res.status };
  const after = await adapter.loadSlot(coord);
  return { ok: true, idempotentReplay: false, nextEnvelope: after.envelope ?? undefined };
}
