/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Zero-RNG Static Altar Quote Engine (`W01..W10`)
 * Computes exact legality, currency/material costs, static `[lo..hi]` roll bounds, `"数值可能低于当前"`
 * variance warnings, and crimson worst-case disclosures WITHOUT touching `RngFourStreamsStateV4`.
 */

import type { GemColorV41, GemIdV41, RuneIdV41 } from '../contracts/index.js';
import { areAffixFamiliesMutexConflictingV46, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { quoteW11DirectForgeV46, type W11ForgePoolKindV46 } from './workshopDirectForgeW11V46.js';
import {
  buildAltarPreviewTokenV44,
  classifyCraftModeRiskV44,
  evaluateW06CleanSocketsPolicyV44,
  FORGEABLE_RARITY_SET_V44,
  getRiskLabelZhV44,
  inspectItemSocketContentsV44,
  UPGRADEABLE_RARITY_SET_V44,
  type AltarCraftRiskLabelZhV44,
  type AltarCraftRiskTierV44,
} from './altarCraftMatrixAndQuoteV44.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { getFormalGemByIdV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { computeAllowedMaxSocketsV41, quantizeAffixScalarV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { getFormalRuneByIdV41, V41_RUNE_UPGRADE_RECIPES } from './runesV41.js';
import { getRunewordByIdV41, matchRunewordV41, quantizeRunewordRollV41 } from './runewordsV41.js';
import { locateWorkshopItemV41, type LocatedWorkshopItemV41 } from './workshopForgeAndSocketsV41.js';
import { computeSalvageYieldV41 } from './workshopRitualsAndSalvageV41.js';

export interface StaticAltarQuoteV44 {
  readonly previewToken: string;
  readonly craftMode: string;
  readonly itemUid: string;
  readonly riskTier: AltarCraftRiskTierV44;
  readonly riskLabelZh: AltarCraftRiskLabelZhV44;
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly costSummaryZh: string;
  readonly rollBoundsZh: string | null;
  readonly mayLowerCurrentStats: boolean;
  readonly varianceWarningZh: string | null;
  readonly requiresCrimsonConfirm: boolean;
  readonly worstCaseDisclosureZh: string | null;
  readonly customErrorZh?: string | null;
}

export interface EvaluateStaticAltarQuoteInputV44 {
  readonly session: V41SessionState;
  readonly craftMode: string;
  readonly itemUid: string;
  readonly affixId?: string;
  readonly w11Pool?: W11ForgePoolKindV46;
  readonly gemId?: GemIdV41;
  readonly gemColor?: GemColorV41;
  readonly runeId?: RuneIdV41;
  readonly jewelUid?: string;
  readonly targetSockets?: number;
  readonly confirmDestroySocketed?: boolean;
  readonly catalog?: ItemCatalogLookupV41;
}

const W03_RUNE_MAP_V44: Readonly<Record<GemColorV41, RuneIdV41>> = {
  ruby: 'R09', sapphire: 'R10', topaz: 'R11', emerald: 'R12', amethyst: 'R13', bonestone: 'R14',
};

function makeFailQuoteV44(
  previewToken: string,
  craftMode: string,
  itemUid: string,
  riskTier: AltarCraftRiskTierV44,
  errorCode: string,
  costSummaryZh = '零消耗拦截',
): StaticAltarQuoteV44 {
  return {
    previewToken, craftMode, itemUid, riskTier, riskLabelZh: getRiskLabelZhV44(riskTier),
    ok: false, errorCode, costSummaryZh, rollBoundsZh: null, mayLowerCurrentStats: false,
    varianceWarningZh: null, requiresCrimsonConfirm: riskTier === 'irreversible_hazard', worstCaseDisclosureZh: null,
  };
}

function quoteZeroItemW07V44(
  session: V41SessionState,
  craftMode: 'W07_GEM' | 'W07_RUNE',
  gemId: GemIdV41,
  outputRuneId: RuneIdV41,
  previewToken: string,
): StaticAltarQuoteV44 {
  const w = session.wallet;
  if (craftMode === 'W07_GEM') {
    const def = getFormalGemByIdV41(gemId);
    const have = w.gems[gemId] ?? 0;
    const ok = Boolean(def && def.grade < 4 && have >= 3);
    const err = !def ? 'UNKNOWN_GEM_ID' : def.grade >= 4 ? 'GEM_ALREADY_MAX_GRADE' : have < 3 ? 'INSUFFICIENT_GEMS' : undefined;
    return {
      previewToken, craftMode, itemUid: '', riskTier: 'deterministic_cost', riskLabelZh: '确定性耗材',
      ok, errorCode: err, costSummaryZh: `消耗 3×${def?.label ?? gemId}（当前库存×${have}）`,
      rollBoundsZh: '确定性 3 合 1 升阶（零随机）', mayLowerCurrentStats: false, varianceWarningZh: null,
      requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }
  const rec = V41_RUNE_UPGRADE_RECIPES.find((r) => r.outputRuneId === outputRuneId);
  if (!rec) return makeFailQuoteV44(previewToken, craftMode, '', 'deterministic_cost', 'RUNE_DOWNGRADE_FORBIDDEN', '无效目标符文');
  const haveR = w.runes[rec.inputRuneId] ?? 0;
  const haveG = rec.requiredGemId ? (w.gems[rec.requiredGemId] ?? 0) : 1;
  const ok = haveR >= rec.inputRuneCount && w.arcaneDust >= rec.dustCost && haveG >= 1;
  const err = haveR < rec.inputRuneCount ? 'INSUFFICIENT_RUNES' : haveG < 1 ? 'INSUFFICIENT_GEMS' : !ok ? 'INSUFFICIENT_WALLET' : undefined;
  return {
    previewToken, craftMode, itemUid: '', riskTier: 'deterministic_cost', riskLabelZh: '确定性耗材',
    ok, errorCode: err,
    costSummaryZh: `消耗 ${rec.inputRuneCount}×${rec.inputRuneId}${rec.requiredGemId ? ` + 1×${rec.requiredGemId}` : ''}${rec.dustCost > 0 ? ` + ${rec.dustCost} 粉尘` : ''}`,
    rollBoundsZh: `确定性合成为 1×${rec.outputRuneId}（零随机）`, mayLowerCurrentStats: false, varianceWarningZh: null,
    requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
  };
}

function quoteFpAndOrangeW01ToW03V44(
  params: EvaluateStaticAltarQuoteInputV44,
  found: LocatedWorkshopItemV41,
  previewToken: string,
  riskTier: AltarCraftRiskTierV44,
): StaticAltarQuoteV44 {
  const { session, craftMode, itemUid } = params;
  const { item, base } = found;
  const w = session.wallet;
  const riskLabelZh = getRiskLabelZhV44(riskTier);
  const fail = (code: string) => makeFailQuoteV44(previewToken, craftMode, itemUid, riskTier, code);

  if (craftMode === 'W01') {
    if (!FORGEABLE_RARITY_SET_V44.has(item.rarity)) return fail('RARITY_NOT_FORGEABLE');
    const fam = getAffixFamilyByIdV41(params.affixId ?? '');
    if (!fam || !fam.allowedCategories.includes(base.category)) return fail('AFFIX_INCOMPATIBLE_WITH_BASE');
    const ex = item.affixes.find((a) => a.affixId === fam.affixId);
    let targetTier: 1 | 2 | 3 | 4 | 5 = 1;
    if (ex) {
      if (ex.tier >= 5 || ex.affixId === item.naturalT0AffixId) return fail('AFFIX_ALREADY_MAX_TIER');
      targetTier = (ex.tier + 1) as 2 | 3 | 4 | 5;
    } else {
      if (item.affixes.length >= 4) return fail('MAX_AFFIX_SLOTS_REACHED');
      if (item.affixes.some((a) => { const ex = getAffixFamilyByIdV41(a.affixId); return ex ? areAffixFamiliesMutexConflictingV46(ex, fam) : false; })) return fail('AFFIX_MUTEX_CONFLICT');
      if (item.affixes.filter((a) => getAffixFamilyByIdV41(a.affixId)?.slotType === fam.slotType).length >= 2) return fail('PREFIX_OR_SUFFIX_SLOTS_FULL');
    }
    if (item.itemLevel < fam.tierReqLevels[targetTier - 1]) return fail('ITEM_LEVEL_TOO_LOW_FOR_TIER');
    const [fpMin, fpMax] = fam.fpCostRange;
    if (item.remainingFp < fpMax) return fail('INSUFFICIENT_FP');
    if (w.gold < fam.goldCraftCost || w.arcaneDust < fam.dustCraftCost || w.forgeShards < 1) return fail('INSUFFICIENT_WALLET');
    const [lo, hi] = fam.tierRanges[targetTier - 1];
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: `消耗 ${fpMin}~${fpMax} 潜能 + ${fam.goldCraftCost} 金币 + ${fam.dustCraftCost} 粉尘 + 1 碎块`,
      rollBoundsZh: `【${fam.label}】定向晋升至 T${6 - targetTier}，静态合法区间 [${quantizeAffixScalarV41(lo, fam)} .. ${quantizeAffixScalarV41(hi, fam)}]（零 RNG 预演）`,
      mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }

  if (craftMode === 'W02') {
    if (item.remainingFp < 4) return fail('INSUFFICIENT_FP');
    if (w.gold < 80 || w.arcaneDust < 6) return fail('INSUFFICIENT_WALLET');
    if (item.rarity === 'runeword' && item.activeRunewordId) {
      const rw = getRunewordByIdV41(item.activeRunewordId);
      if (!rw) return fail('NO_REROLLABLE_VALUE');
      return {
        previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
        costSummaryZh: '消耗 4 潜能 + 80 金币 + 6 奥术粉尘',
        rollBoundsZh: `符语【${rw.label}】变量合法波动上下界 [${quantizeRunewordRollV41(0, rw)} .. ${quantizeRunewordRollV41(1, rw)}]（零 RNG 预演）`,
        mayLowerCurrentStats: true, varianceWarningZh: '⚠ 随机波动警示：重随后的词缀数值可能低于当前数值！',
        requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
      };
    }
    const targetAff = item.affixes.find((a) => (params.affixId ? a.affixId === params.affixId : true) && a.affixId !== item.naturalT0AffixId && Boolean(getAffixFamilyByIdV41(a.affixId)));
    if (!targetAff) return fail('NO_REROLLABLE_VALUE');
    const fam = getAffixFamilyByIdV41(targetAff.affixId)!;
    const [lo, hi] = fam.tierRanges[targetAff.tier - 1];
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: '消耗 4 潜能 + 80 金币 + 6 奥术粉尘',
      rollBoundsZh: `词缀【${fam.label}】同阶合法波动上下界 [${quantizeAffixScalarV41(lo, fam)} .. ${quantizeAffixScalarV41(hi, fam)}]（零 RNG 预演）`,
      mayLowerCurrentStats: true, varianceWarningZh: '⚠ 随机波动警示：重随后的词缀数值可能低于当前数值！',
      requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }

  const gemColor: GemColorV41 = params.gemColor ?? 'ruby';
  if (item.rarity !== 'magic') return fail('W03_REQUIRES_MAGIC_BASE');
  if (item.isNaturalT0) return fail('NATURAL_T0_INGREDIENT_FORBIDDEN');
  if (inspectItemSocketContentsV44(item).hasAnySocketed) return fail('W03_SOCKETS_MUST_BE_EMPTY');
  const reqGem: GemIdV41 = `gem_${gemColor}_g4`;
  const reqRune = W03_RUNE_MAP_V44[gemColor];
  if (w.gold < 120 || w.arcaneDust < 25 || (w.gems[reqGem] ?? 0) < 1 || (w.runes[reqRune] ?? 0) < 1) {
    return fail('INSUFFICIENT_WALLET');
  }
  return {
    previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
    costSummaryZh: `消耗 120 金币 + 25 粉尘 + 1×${reqGem} + 1×${reqRune}`,
    rollBoundsZh: `保底 1 条手工固定词缀 + 随机生成 [2 .. 3] 条适配词缀（潜能上限收束至 ${Math.min(item.remainingFp, 22)}）`,
    mayLowerCurrentStats: true, varianceWarningZh: '⚠ 随机重铸警示：原有魔法词缀将被全部重塑，单项数值可能低于当前属性！',
    requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
  };
}

function quoteW06CleanSocketsV44(
  session: V41SessionState,
  found: LocatedWorkshopItemV41,
  itemUid: string,
  previewToken: string,
  riskTier: AltarCraftRiskTierV44,
): StaticAltarQuoteV44 {
  const { item } = found;
  const w = session.wallet;
  const riskLabelZh = getRiskLabelZhV44(riskTier);
  const fail = (code: string) => makeFailQuoteV44(previewToken, 'W06', itemUid, riskTier, code);
  if (!inspectItemSocketContentsV44(item).hasAnySocketed) return fail('SOCKETS_ALREADY_EMPTY');
  const w06Pol = evaluateW06CleanSocketsPolicyV44(item);
  if (w06Pol.isRunewordWipe) {
    if (w.gold < w06Pol.goldCost) return fail('INSUFFICIENT_WALLET');
    if ((w.runes.R08 ?? 0) < 1) return fail('INSUFFICIENT_RUNES');
    const runeListZh = w06Pol.socketedRunes.length > 0 ? `【${w06Pol.socketedRunes.join('、')}】` : '全部已嵌符文';
    return {
      previewToken, craftMode: 'W06', itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: '消耗 120 金币 + 1×R08', rollBoundsZh: '还原为干净有孔灰白底材（孔数保留）',
      mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: true,
      worstCaseDisclosureZh: `绯红高危：洗白符文之语将永久销毁孔内符文${runeListZh}且不可恢复！`,
    };
  }
  if (w.gold < w06Pol.goldCost) return fail('INSUFFICIENT_WALLET');
  if (w06Pol.destroysRunes) {
    const runeListZh = w06Pol.socketedRunes.join('、');
    const rollBoundsZh = w06Pol.refundableNonRuneCount > 0
      ? '退还孔内宝石与宝珠至行囊，但永久销毁孔内全部已嵌符文'
      : '清空全部镶孔（孔内已嵌符文永久销毁，0 退还）';
    return {
      previewToken, craftMode: 'W06', itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: '消耗 40 金币（永久销毁已嵌符文）', rollBoundsZh, mayLowerCurrentStats: false,
      varianceWarningZh: null, requiresCrimsonConfirm: true,
      worstCaseDisclosureZh: `绯红高危：该装备尚未激活完整符文之语（或含散嵌符文），执行清孔将永久销毁孔内符文【${runeListZh}】且不可恢复！`,
    };
  }
  return {
    previewToken, craftMode: 'W06', itemUid, riskTier, riskLabelZh, ok: true,
    costSummaryZh: '消耗 40 金币', rollBoundsZh: '100% 无损退还孔内全部宝石与宝珠至行囊材料库',
    mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
  };
}

function quoteSocketsW04ToW06V44(
  params: EvaluateStaticAltarQuoteInputV44,
  found: LocatedWorkshopItemV41,
  previewToken: string,
  riskTier: AltarCraftRiskTierV44,
): StaticAltarQuoteV44 {
  const { session, craftMode, itemUid } = params;
  const { item, base } = found;
  const w = session.wallet;
  const riskLabelZh = getRiskLabelZhV44(riskTier);
  const fail = (code: string) => makeFailQuoteV44(previewToken, craftMode, itemUid, riskTier, code);

  if (craftMode === 'W04') {
    if (item.rarity === 'runeword') return fail('RUNEWORD_SOCKETS_LOCKED');
    const isUniqSet = item.rarity === 'unique' || item.rarity === 'set';
    const cap = isUniqSet ? Math.min(computeAllowedMaxSocketsV41(base, item.rarity), item.sockets.length + 1) : computeAllowedMaxSocketsV41(base, item.rarity);
    if (item.sockets.length >= cap) return fail('ALREADY_AT_MAX_SOCKETS');
    const want = params.targetSockets ?? 2;
    if (!Number.isSafeInteger(want) || want <= item.sockets.length || want > cap) return fail('INVALID_TARGET_SOCKETS');
    const goldCost = isUniqSet ? 60 : 100, shardCost = isUniqSet ? 1 : 2, ember = isUniqSet ? 1 : 0;
    if (w.gold < goldCost || w.forgeShards < shardCost || w.worldstoneEmbers < ember) return fail('INSUFFICIENT_WALLET');
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: `消耗 ${goldCost} 金币 + ${shardCost} 铁匠碎块${ember ? ' + 1 世界石余烬' : ''}`,
      rollBoundsZh: `确定性开启至 ${want} 孔（零随机）`, mayLowerCurrentStats: false, varianceWarningZh: null,
      requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }

  if (craftMode === 'W06') return quoteW06CleanSocketsV44(session, found, itemUid, previewToken, riskTier);

  if (item.rarity === 'runeword') return fail('RUNEWORD_SOCKETS_LOCKED');
  const emptyIdx = item.sockets.findIndex((s) => s.kind === 'empty');
  if (emptyIdx < 0) return fail('NO_EMPTY_SOCKET');
  if (craftMode === 'W05_GEM') {
    const gemId = params.gemId ?? 'gem_ruby_g1';
    if (!getFormalGemByIdV41(gemId)) return fail('UNKNOWN_GEM_ID');
    if ((w.gems[gemId] ?? 0) < 1) return fail('INSUFFICIENT_GEMS');
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: `消耗 1×${getFormalGemByIdV41(gemId)?.label ?? gemId}`,
      rollBoundsZh: `确定性镶入第 ${emptyIdx + 1} 孔`, mayLowerCurrentStats: false, varianceWarningZh: null,
      requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }
  if (craftMode === 'W05_JEWEL') {
    if (!params.jewelUid) return fail('NO_JEWELS_SELECTED');
    const j = w.jewels.find((x) => x.jewelUid === params.jewelUid);
    if (!j) return fail('JEWEL_NOT_IN_WALLET');
    if (j.uniqueJewelFamilyId) {
      const ownerGear = found.location.container === 'hero'
        ? Object.values(session.equippedBySlot)
        : found.location.container === 'merc'
          ? Object.values(session.mercEquippedBySlot)
          : [item];
      const conflict = ownerGear.some((it) =>
        it?.sockets.some((s) => s.kind === 'jewel' && s.jewel.uniqueJewelFamilyId === j.uniqueJewelFamilyId),
      );
      if (conflict) return fail('DUPLICATE_UNIQUE_FACET_FAMILY');
    }
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: `消耗 1×【${j.label}】`, rollBoundsZh: `确定性镶入第 ${emptyIdx + 1} 孔`,
      mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }
  const runeId = params.runeId ?? 'R01';
  if (!getFormalRuneByIdV41(runeId)) return fail('UNKNOWN_RUNE_ID');
  if ((w.runes[runeId] ?? 0) < 1) return fail('INSUFFICIENT_RUNES');
  const nextSoc = item.sockets.map((s, idx) => (idx === emptyIdx ? { kind: 'rune' as const, runeId } : s));
  const willRw = item.rarity === 'normal' && nextSoc.length >= 2 && nextSoc.every((s) => s.kind === 'rune')
    ? matchRunewordV41(base.category, nextSoc.map((s) => (s as { readonly kind: 'rune'; readonly runeId: RuneIdV41 }).runeId))
    : undefined;
  return {
    previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
    costSummaryZh: `消耗 1×${runeId}`,
    rollBoundsZh: willRw
      ? `镶入后立即激活符文之语【${willRw.label}】，变量静态区间 [${quantizeRunewordRollV41(0, willRw)} .. ${quantizeRunewordRollV41(1, willRw)}]`
      : `确定性将 ${runeId} 镶入第 ${emptyIdx + 1} 孔`,
    mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
  };
}

function quoteUpgradeCorruptSalvageW08ToW10V44(
  params: EvaluateStaticAltarQuoteInputV44,
  found: LocatedWorkshopItemV41,
  catalog: ItemCatalogLookupV41,
  previewToken: string,
  riskTier: AltarCraftRiskTierV44,
): StaticAltarQuoteV44 {
  const { session, craftMode, itemUid } = params;
  const { item, location } = found;
  const w = session.wallet;
  const riskLabelZh = getRiskLabelZhV44(riskTier);
  const fail = (code: string) => makeFailQuoteV44(previewToken, craftMode, itemUid, riskTier, code);

  if (craftMode === 'W08') {
    if (!UPGRADEABLE_RARITY_SET_V44.has(item.rarity)) return fail('RARITY_CANNOT_UPGRADE_TIER');
    const nextB = catalog.getNextTierBase(item.baseId);
    if (!nextB) return fail('ALREADY_MAX_TIER');
    const elite = nextB.tier === 'elite';
    const gCost = elite ? 600 : 250;
    const rReq: RuneIdV41 = elite ? 'R17' : 'R09';
    const gmReq: GemIdV41 = `gem_${params.gemColor ?? 'ruby'}_g4`;
    if (w.gold < gCost || (w.runes[rReq] ?? 0) < 1 || (w.gems[gmReq] ?? 0) < 1) return fail('INSUFFICIENT_WALLET');
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: `消耗 ${gCost} 金币 + 1×${rReq} + 1×${gmReq}`,
      rollBoundsZh: `底材确定性晋升为【${nextB.label}】（需 Lv.${nextB.reqLevel}），保留原有词缀与镶孔`,
      mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
    };
  }

  if (craftMode === 'W09') {
    if (w.worldstoneEmbers < 1 || w.gold < 150) return fail('INSUFFICIENT_WALLET');
    const hasBreakable = item.affixes.some((a) => Boolean(getAffixFamilyByIdV41(a.affixId)));
    const distZh = hasBreakable
      ? '35% 首条词缀突破上限 (×1.15~1.20) / 35% 铭刻世界石基底腐化词缀 / 30% 无词缀增益仅永久封死'
      : '50% 铭刻世界石基底腐化词缀 / 50% 无词缀增益仅永久封死';
    return {
      previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
      costSummaryZh: '消耗 150 金币 + 1 世界石余烬', rollBoundsZh: `概率分布：${distZh}（零 RNG 预演）`,
      mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: true,
      worstCaseDisclosureZh: '最坏结果：装备剩余锻造潜能永久归零，永远无法再洗练、打孔、镶嵌、清孔或升阶底材，且可能不获得任何额外增益！',
    };
  }

  if (location.container === 'hero' || location.container === 'merc') return fail('EQUIPPED_ITEM_CANNOT_SALVAGE');
  if (item.locked) return fail('ITEM_LOCKED');
  const socketed = inspectItemSocketContentsV44(item).hasAnySocketed;
  if (socketed && !params.confirmDestroySocketed) return fail('SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM');
  const y = computeSalvageYieldV41(item);
  return {
    previewToken, craftMode, itemUid, riskTier, riskLabelZh, ok: true,
    costSummaryZh: `拆解回收 +${y.goldReturned} 金币 / +${y.dustReturned} 奥术粉尘`,
    rollBoundsZh: '确定性回收通货并永久移除该装备',
    mayLowerCurrentStats: false, varianceWarningZh: null, requiresCrimsonConfirm: socketed,
    worstCaseDisclosureZh: socketed ? '最坏结果：装备本体及孔内镶嵌物将一并永久销毁（不退还宝石/宝珠/符文）！' : null,
  };
}

export function evaluateStaticAltarQuoteV44(params: EvaluateStaticAltarQuoteInputV44): StaticAltarQuoteV44 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const { session, craftMode, itemUid } = params;
  const gemId: GemIdV41 = params.gemId ?? 'gem_ruby_g1';
  const gemColor: GemColorV41 = params.gemColor ?? 'ruby';
  const runeId: RuneIdV41 = params.runeId ?? 'R01';
  const matSig = craftMode === 'W01' ? (params.affixId ?? '')
    : craftMode === 'W03' || craftMode === 'W08' ? gemColor
    : craftMode === 'W04' ? String(params.targetSockets ?? 2)
    : craftMode === 'W05_GEM' || craftMode === 'W07_GEM' ? gemId
    : craftMode === 'W05_RUNE' || craftMode === 'W07_RUNE' ? runeId
    : craftMode === 'W05_JEWEL' ? (params.jewelUid ?? '')
    : craftMode === 'W10' ? (params.confirmDestroySocketed ? 'destroy_soc' : 'safe')
    : '-';
  const previewToken = buildAltarPreviewTokenV44({
    itemUid: craftMode === 'W07_GEM' || craftMode === 'W07_RUNE' ? 'WALLET' : itemUid,
    craftMode, materialSig: matSig, envelopeRev: session.rev,
  });

  if (craftMode === 'W11' || craftMode === 'W11_DEFENSE' || craftMode === 'W11_MASTERY') {
    const pool: W11ForgePoolKindV46 = craftMode === 'W11_DEFENSE' ? 'defense' : craftMode === 'W11_MASTERY' ? 'mastery' : (params.w11Pool ?? 'defense');
    const q11 = quoteW11DirectForgeV46(session, { itemUid, pool, affixId: params.affixId ?? '' }, catalog);
    return {
      previewToken: q11.previewToken, craftMode, itemUid, riskTier: 'random_variance',
      riskLabelZh: getRiskLabelZhV44('random_variance'), ok: q11.ok, errorCode: q11.errorCode,
      costSummaryZh: q11.costSummaryZh, rollBoundsZh: q11.rollBoundsZh, mayLowerCurrentStats: false,
      varianceWarningZh: null, requiresCrimsonConfirm: false, worstCaseDisclosureZh: null,
      customErrorZh: q11.deficitSummaryZh ?? null,
    };
  }
  if (craftMode === 'W07_GEM' || craftMode === 'W07_RUNE') {
    return quoteZeroItemW07V44(session, craftMode, gemId, runeId === 'R01' ? 'R02' : runeId, previewToken);
  }
  const loc = locateWorkshopItemV41(session, itemUid, catalog);
  if (!loc.found) {
    return makeFailQuoteV44(
      previewToken, craftMode, itemUid, classifyCraftModeRiskV44(craftMode, null),
      loc.errorCode ?? 'ITEM_NOT_FOUND', '请先置入目标装备',
    );
  }
  const riskTier = classifyCraftModeRiskV44(craftMode, loc.found.item);
  if (craftMode !== 'W10' && loc.found.item.corrupted) {
    return makeFailQuoteV44(previewToken, craftMode, itemUid, riskTier, 'ITEM_CORRUPTED_LOCKED');
  }
  if (craftMode === 'W01' || craftMode === 'W02' || craftMode === 'W03') {
    return quoteFpAndOrangeW01ToW03V44(params, loc.found, previewToken, riskTier);
  }
  if (craftMode === 'W04' || craftMode === 'W05_RUNE' || craftMode === 'W05_GEM' || craftMode === 'W05_JEWEL' || craftMode === 'W06') {
    return quoteSocketsW04ToW06V44(params, loc.found, previewToken, riskTier);
  }
  return quoteUpgradeCorruptSalvageW08ToW10V44(params, loc.found, catalog, previewToken, riskTier);
}
