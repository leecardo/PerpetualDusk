/**
 * PerpetualDusk V4.4 (`v4.4.0.3` · V4.4-M03) · Altar Dual-State Item Craft Matrix,
 * 4-Tier Risk Classification (§2.2 Dimension B) & Anti-Stale `previewToken` Helpers
 */

import type { EquipmentInstanceV41, ItemRarityV41 } from '../contracts/index.js';
import { ALL_64_AFFIX_FAMILIES_V41, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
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

export const FORGEABLE_RARITY_SET_V44 = new Set<ItemRarityV41>([
  'normal', 'magic', 'rare', 'crafted', 'monster_infrequent',
]);
export const UPGRADEABLE_RARITY_SET_V44 = new Set<ItemRarityV41>([
  'rare', 'crafted', 'monster_infrequent', 'unique', 'set',
]);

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
  if (craftMode === 'W06') return item?.rarity === 'runeword' ? 'irreversible_hazard' : 'safe_reversible';
  if (craftMode === 'W02' || craftMode === 'W03') return 'random_variance';
  if (craftMode === 'W09') return 'irreversible_hazard';
  if (craftMode === 'W10') {
    const hasSocketed = Boolean(item?.sockets.some((s) => s.kind !== 'empty'));
    return hasSocketed ? 'irreversible_hazard' : 'deterministic_cost';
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

export function evaluateAltarItemCraftMatrixV44(
  session: V41SessionState,
  itemUid: string,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): readonly AltarCraftMatrixRowV44[] {
  const loc = locateWorkshopItemV41(session, itemUid, catalog);
  if (!loc.found) return [];
  const { item, base, location } = loc.found;
  const w = session.wallet;
  const hasEmptySoc = item.sockets.some((s) => s.kind === 'empty');
  const hasFilledSoc = item.sockets.some((s) => s.kind !== 'empty');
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

  const w01Reason = isCorruptedReason
    ?? (!FORGEABLE_RARITY_SET_V44.has(item.rarity) ? '暗金/套装/符文之语不可定向洗词缀' : null)
    ?? (compatAffixes.length === 0 ? '当前底材无可用词缀' : null)
    ?? (item.remainingFp < 5 ? `剩余潜能不足 (${item.remainingFp})` : null);
  const w02HasReroll = (item.rarity === 'runeword' && Boolean(item.activeRunewordId))
    || item.affixes.some((a) => a.affixId !== item.naturalT0AffixId && Boolean(getAffixFamilyByIdV41(a.affixId)));
  const w02Reason = isCorruptedReason
    ?? (item.remainingFp < 4 ? `需至少 4 点锻造潜能 (当前 ${item.remainingFp})` : null)
    ?? (!w02HasReroll ? '当前无支持重随数值的非太古词缀' : null);
  const w03Reason = isCorruptedReason
    ?? (item.rarity !== 'magic' ? '仅限蓝色魔法装备作为手工橙装底材' : null)
    ?? (item.isNaturalT0 ? '★T0 天选装备不可重铸覆盖' : null)
    ?? (hasFilledSoc ? '须先清空镶孔后再铸造手工橙装' : null);
  const w04Reason = isCorruptedReason
    ?? (item.rarity === 'runeword' ? '符文之语孔位已锁定' : null)
    ?? (item.sockets.length >= maxSoc ? `已达品质最大孔数 (${maxSoc}孔)` : null);
  const w05Reason = isCorruptedReason
    ?? (item.rarity === 'runeword' ? '符文之语孔位已满' : null)
    ?? (!hasEmptySoc ? '无空余镶孔（请先打孔 W04 或清孔 W06）' : null);
  const w06Reason = isCorruptedReason ?? (!hasFilledSoc ? '当前镶孔已为空' : null);
  const w08Reason = isCorruptedReason
    ?? (!UPGRADEABLE_RARITY_SET_V44.has(item.rarity) ? '仅亮金/手工/特绿/暗金/套装可升阶底材' : null)
    ?? (!nextBase ? '已达精华最高阶底材' : null);
  const w09Reason = isCorruptedReason
    ?? (w.worldstoneEmbers < 1 || w.gold < 150 ? '需 150 金币 + 1 世界石余烬' : null);
  const w10Reason = isEquipped
    ? '穿戴中装备不可直接拆解，请先卸下'
    : item.locked ? '装备已上锁保护，请先解锁' : null;
  const y = computeSalvageYieldV41(item);

  return [
    mkRow('W06', 'W06 清孔', item.rarity === 'runeword' ? '洗白符语底材（销毁符文）' : '无损清孔退还宝石/宝珠', w06Reason,
      item.rarity === 'runeword' ? '120 金币 + 1×R08' : '40 金币（全额退还宝石/宝珠）'),
    mkRow('W04', 'W04 打孔', '铁匠定向开启镶孔', w04Reason,
      item.rarity === 'unique' || item.rarity === 'set' ? '100 金币 + 2 碎块 + 1 余烬' : '100 金币 + 2 铁匠碎块'),
    mkRow('W05_RUNE', 'W05 镶嵌', '符文 / 宝石 / 宝珠镶嵌', w05Reason, '消耗 1 枚所选符文/宝石/宝珠'),
    mkRow('W01', 'W01 词缀', '定向附加或升阶词缀', w01Reason, '消耗潜能 + 金币 + 粉尘 + 1 碎块'),
    mkRow('W08', 'W08 升阶', '底材阶梯晋升（普通→扩展→精华）', w08Reason,
      nextBase?.tier === 'elite' ? '600 金币 + R17 + 完美宝石' : '250 金币 + R09 + 完美宝石'),
    mkRow('W02', 'W02 洗值', '重置词缀数值区间', w02Reason, '4 潜能 + 80 金币 + 6 奥术粉尘'),
    mkRow('W03', 'W03 橙装', '赫拉迪姆手工橙装重铸', w03Reason, '120 金币 + 25 粉尘 + 完美宝石 + R09~R14'),
    mkRow('W09', 'W09 腐化', '世界之石瓦尔腐化洗礼', w09Reason, '150 金币 + 1 世界石余烬'),
    mkRow('W10', 'W10 拆解', hasFilledSoc ? '带镶嵌物强制拆解' : '拆解回收金币与粉尘', w10Reason,
      `回收 +${y.goldReturned} 金币 / +${y.dustReturned} 奥术粉尘`),
  ];
}
