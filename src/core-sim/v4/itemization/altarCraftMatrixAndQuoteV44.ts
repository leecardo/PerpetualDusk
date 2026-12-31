/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Altar Dual-State Item Craft Matrix,
 * Shared Socket/Rune Destruction Risk Policy, 4-Tier Risk Classification (§2.2 Dimension B)
 * & Anti-Stale `previewToken` Helpers
 */

import type { EquipmentInstanceV41, ItemRarityV41, RuneIdV41 } from '../contracts/index.js';
import { ALL_64_AFFIX_FAMILIES_V41, areAffixFamiliesMutexConflictingV46, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { computeAllowedMaxSocketsV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { locateWorkshopItemV41 } from './workshopForgeAndSocketsV41.js';
import { computeSalvageYieldV41 } from './workshopRitualsAndSalvageV41.js';

export type AltarCraftRiskTierV44 =
  | 'safe_reversible'
  | 'deterministic_cost'
  | 'random_variance'
  | 'irreversible_hazard';

export type AltarCraftRiskLabelZhV44 =
  | '安全可逆'
  | '确定性耗材'
  | '随机波动（可能降属性）'
  | '不可逆高危';

export interface AltarCraftMatrixRowV44 {
  readonly craftMode: string;
  readonly craftCodeZh: string;
  readonly titleZh: string;
  readonly riskTier: AltarCraftRiskTierV44;
  readonly riskLabelZh: AltarCraftRiskLabelZhV44;
  readonly available: boolean;
  readonly disabledReasonZh: string | null;
  readonly costSummaryZh: string;
}

export interface ItemSocketInspectionV44 {
  readonly hasAnySocketed: boolean;
  readonly hasEmptySocket: boolean;
  readonly socketedRunes: readonly RuneIdV41[];
  readonly socketedGemCount: number;
  readonly socketedJewelCount: number;
  readonly refundableNonRuneCount: number;
}

export interface W06CleanSocketsPolicyV44 {
  readonly isRunewordWipe: boolean;
  readonly goldCost: number;
  readonly requiresR08: boolean;
  readonly destroysRunes: boolean;
  readonly requiresCrimsonConfirm: boolean;
  readonly socketedRunes: readonly RuneIdV41[];
  readonly refundableNonRuneCount: number;
}

export const FORGEABLE_RARITY_SET_V44 = new Set<ItemRarityV41>([
  'normal', 'magic', 'rare', 'crafted', 'monster_infrequent',
]);
export const UPGRADEABLE_RARITY_SET_V44 = new Set<ItemRarityV41>([
  'rare', 'crafted', 'monster_infrequent', 'unique', 'set',
]);

export function inspectItemSocketContentsV44(item: EquipmentInstanceV41 | null): ItemSocketInspectionV44 {
  if (!item) {
    return {
      hasAnySocketed: false,
      hasEmptySocket: false,
      socketedRunes: [],
      socketedGemCount: 0,
      socketedJewelCount: 0,
      refundableNonRuneCount: 0,
    };
  }
  const socketedRunes: RuneIdV41[] = [];
  let socketedGemCount = 0;
  let socketedJewelCount = 0;
  let hasEmptySocket = false;
  for (const s of item.sockets) {
    if (s.kind === 'empty') hasEmptySocket = true;
    else if (s.kind === 'rune') socketedRunes.push(s.runeId);
    else if (s.kind === 'gem') socketedGemCount += 1;
    else if (s.kind === 'jewel') socketedJewelCount += 1;
  }
  const refundableNonRuneCount = socketedGemCount + socketedJewelCount;
  return {
    hasAnySocketed: socketedRunes.length > 0 || refundableNonRuneCount > 0,
    hasEmptySocket,
    socketedRunes,
    socketedGemCount,
    socketedJewelCount,
    refundableNonRuneCount,
  };
}

export function evaluateW06CleanSocketsPolicyV44(item: EquipmentInstanceV41 | null): W06CleanSocketsPolicyV44 {
  const soc = inspectItemSocketContentsV44(item);
  const isRunewordWipe = item?.rarity === 'runeword';
  const destroysRunes = Boolean(isRunewordWipe || soc.socketedRunes.length > 0);
  return {
    isRunewordWipe,
    goldCost: isRunewordWipe ? 120 : 40,
    requiresR08: isRunewordWipe,
    destroysRunes,
    requiresCrimsonConfirm: destroysRunes,
    socketedRunes: soc.socketedRunes,
    refundableNonRuneCount: soc.refundableNonRuneCount,
  };
}

export function getRiskLabelZhV44(tier: AltarCraftRiskTierV44): AltarCraftRiskLabelZhV44 {
  if (tier === 'safe_reversible') return '安全可逆';
  if (tier === 'deterministic_cost') return '确定性耗材';
  if (tier === 'random_variance') return '随机波动（可能降属性）';
  return '不可逆高危';
}

export function classifyCraftModeRiskV44(
  craftMode: string,
  item: EquipmentInstanceV41 | null,
): AltarCraftRiskTierV44 {
  if (craftMode === 'W06') {
    return evaluateW06CleanSocketsPolicyV44(item).destroysRunes ? 'irreversible_hazard' : 'safe_reversible';
  }
  if (craftMode === 'W02' || craftMode === 'W03' || craftMode === 'W11' || craftMode === 'W11_DEFENSE' || craftMode === 'W11_MASTERY') return 'random_variance';
  if (craftMode === 'W09') return 'irreversible_hazard';
  if (craftMode === 'W10') {
    return inspectItemSocketContentsV44(item).hasAnySocketed ? 'irreversible_hazard' : 'deterministic_cost';
  }
  return 'deterministic_cost';
}

export function buildAltarPreviewTokenV44(params: {
  readonly itemUid: string;
  readonly craftMode: string;
  readonly materialSig: string;
  readonly envelopeRev: number;
}): string {
  return `${params.itemUid || 'NONE'}:${params.craftMode}:${params.materialSig || '-'}:${params.envelopeRev}`;
}

export function isAltarPreviewTokenFreshV44(renderedToken: string, expectedToken: string): boolean {
  return Boolean(renderedToken) && renderedToken === expectedToken;
}

function resolveW01MatrixReasonV44(
  item: EquipmentInstanceV41,
  compatAffixes: typeof ALL_64_AFFIX_FAMILIES_V41,
  isCorruptedReason: string | null,
): string | null {
  if (isCorruptedReason) return isCorruptedReason;
  if (!FORGEABLE_RARITY_SET_V44.has(item.rarity)) return '暗金/套装/符文之语不可定向洗词缀';
  if (compatAffixes.length === 0) return '当前底材无可用词缀';
  const craftable = compatAffixes.filter((fam) => {
    const ex = item.affixes.find((a) => a.affixId === fam.affixId);
    if (ex) return ex.tier < 5 && ex.affixId !== item.naturalT0AffixId && item.itemLevel >= fam.tierReqLevels[ex.tier as 1 | 2 | 3 | 4];
    if (item.affixes.length >= 4 || item.itemLevel < fam.tierReqLevels[0]) return false;
    if (item.affixes.some((a) => { const f = getAffixFamilyByIdV41(a.affixId); return f ? areAffixFamiliesMutexConflictingV46(f, fam) : false; })) return false;
    return item.affixes.filter((a) => getAffixFamilyByIdV41(a.affixId)?.slotType === fam.slotType).length < 2;
  });
  if (craftable.length === 0) return '当前无可附加或可升阶词缀';
  const minFp = Math.min(...craftable.map((f) => f.fpCostRange[1]));
  return item.remainingFp < minFp ? `需至少 ${minFp} 点锻造潜能 (当前 ${item.remainingFp})` : null;
}

function formatW06MatrixSummaryV44(w06Pol: W06CleanSocketsPolicyV44): { titleZh: string; costZh: string } {
  if (w06Pol.isRunewordWipe) return { titleZh: '洗白符语底材（销毁符文）', costZh: '120 金币 + 1×奥特(R08)' };
  if (w06Pol.destroysRunes) {
    const costZh = w06Pol.refundableNonRuneCount > 0 ? '40 金币（退还宝石/宝珠，永久销毁符文）' : '40 金币（永久销毁已嵌符文，0 退还）';
    return { titleZh: '清孔（永久销毁孔内符文）', costZh };
  }
  return { titleZh: '无损清孔退还宝石/宝珠', costZh: '40 金币（全额退还宝石/宝珠）' };
}

export function evaluateAltarItemCraftMatrixV44(
  session: V41SessionState,
  itemUid: string,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): readonly AltarCraftMatrixRowV44[] {
  const loc = locateWorkshopItemV41(session, itemUid, catalog);
  if (!loc.found) return [];
  const { item, base, location } = loc.found;
  const w = session.wallet;
  const soc = inspectItemSocketContentsV44(item);
  const w06Pol = evaluateW06CleanSocketsPolicyV44(item);
  const isEquipped = location.container === 'hero' || location.container === 'merc';
  const maxSoc = item.rarity === 'unique' || item.rarity === 'set'
    ? Math.min(computeAllowedMaxSocketsV41(base, item.rarity), item.sockets.length + 1)
    : computeAllowedMaxSocketsV41(base, item.rarity);
  const compatAffixes = ALL_64_AFFIX_FAMILIES_V41.filter((a) => a.allowedCategories.includes(base.category));
  const nextBase = catalog.getNextTierBase(item.baseId);
  const isCorruptedReason = item.corrupted ? '已瓦尔腐化，词缀与孔位永久锁定' : null;

  const mkRow = (
    craftMode: string,
    craftCodeZh: string,
    titleZh: string,
    disabledReasonZh: string | null,
    costSummaryZh: string,
  ): AltarCraftMatrixRowV44 => {
    const riskTier = classifyCraftModeRiskV44(craftMode, item);
    return {
      craftMode, craftCodeZh, titleZh, riskTier,
      riskLabelZh: getRiskLabelZhV44(riskTier),
      available: disabledReasonZh === null,
      disabledReasonZh,
      costSummaryZh,
    };
  };

  const w01Reason = resolveW01MatrixReasonV44(item, compatAffixes, isCorruptedReason);
  const w02HasReroll = (item.rarity === 'runeword' && Boolean(item.activeRunewordId))
    || item.affixes.some((a) => a.affixId !== item.naturalT0AffixId && Boolean(getAffixFamilyByIdV41(a.affixId)));
  const w02Reason = isCorruptedReason
    ?? (item.remainingFp < 4 ? `需至少 4 点锻造潜能 (当前 ${item.remainingFp})` : null)
    ?? (!w02HasReroll ? '当前无支持重随数值的非太古词缀' : null);
  const w03Reason = isCorruptedReason
    ?? (item.rarity !== 'magic' ? '仅限蓝色魔法装备作为手工橙装底材' : null)
    ?? (item.isNaturalT0 ? '★T0 天选装备不可重铸覆盖' : null)
    ?? (soc.hasAnySocketed ? '须先清空镶孔后再铸造手工橙装' : null);
  const w04Reason = isCorruptedReason
    ?? (item.rarity === 'runeword' ? '符文之语孔位已锁定' : null)
    ?? (item.sockets.length >= maxSoc ? `已达品质最大孔数 (${maxSoc}孔)` : null);
  const w05Reason = isCorruptedReason
    ?? (item.rarity === 'runeword' ? '符文之语孔位已满' : null)
    ?? (!soc.hasEmptySocket ? '无空余镶孔（请先装备打孔或清空镶孔）' : null);
  const w06Reason = isCorruptedReason ?? (!soc.hasAnySocketed ? '当前镶孔已为空' : null);
  const w08Reason = isCorruptedReason
    ?? (!UPGRADEABLE_RARITY_SET_V44.has(item.rarity) ? '仅亮金/手工/特绿/暗金/套装可升阶底材' : null)
    ?? (!nextBase ? '已达精华最高阶底材' : null);
  const w09Reason = isCorruptedReason
    ?? (w.worldstoneEmbers < 1 || w.gold < 150 ? '需 150 金币 + 1 世界石余烬' : null);
  const w10Reason = isEquipped
    ? '穿戴中装备不可直接拆解，请先卸下'
    : item.locked ? '装备已上锁保护，请先解锁' : null;
  const y = computeSalvageYieldV41(item);

  const { titleZh: w06TitleZh, costZh: w06CostZh } = formatW06MatrixSummaryV44(w06Pol);

  return [
    mkRow('W06', '清空镶孔', w06TitleZh, w06Reason, w06CostZh),
    mkRow('W04', '装备打孔', '铁匠定向开启镶孔', w04Reason,
      item.rarity === 'unique' || item.rarity === 'set' ? '60 金币 + 1 碎块 + 1 余烬' : '100 金币 + 2 铁匠碎块'),
    mkRow('W05_RUNE', '镶嵌材料', '符文 / 宝石 / 宝珠镶嵌', w05Reason, '消耗 1 枚所选符文/宝石/宝珠'),
    mkRow('W01', '强化词缀', '定向附加或升阶词缀', w01Reason, '消耗潜能 + 金币 + 粉尘 + 1 碎块'),
    mkRow('W11', '咒印直铸', '空位直铸 T3~T1 防御/专精词缀',
      isCorruptedReason
        ?? (!['magic', 'rare', 'crafted', 'monster_infrequent'].includes(item.rarity) ? '仅蓝/黄/橙/特绿空词位可咒印直铸' : null)
        ?? (item.affixes.length >= 4 ? '词缀槽已满 4 条，不可直铸' : null)
        ?? (item.remainingFp < 10 ? `需 10 点锻造潜能 (当前 ${item.remainingFp})` : null),
      '固定 10 潜能 + 2×金币/粉尘/碎块 + 专项材料'),
    mkRow('W08', '升级底材', '底材阶梯晋升（普通→扩展→精华）', w08Reason,
      nextBase?.tier === 'elite' ? '600 金币 + 乌姆(R17) + 完美宝石' : '250 金币 + 索尔(R09) + 完美宝石'),
    mkRow('W02', '重洗数值', '重置词缀数值区间', w02Reason, '4 潜能 + 80 金币 + 6 奥术粉尘'),
    mkRow('W03', '手工橙装', '赫拉迪姆手工橙装重铸', w03Reason, '120 金币 + 25 粉尘 + 完美宝石 + 索尔(R09)~法尔(R14)'),
    mkRow('W09', '腐化装备', '世界之石瓦尔腐化洗礼', w09Reason, '150 金币 + 1 世界石余烬'),
    mkRow('W10', '拆解回收', soc.hasAnySocketed ? '带镶嵌物强制拆解' : '拆解回收金币与粉尘', w10Reason,
      `回收 +${y.goldReturned} 金币 / +${y.dustReturned} 奥术粉尘`),
  ];
}
