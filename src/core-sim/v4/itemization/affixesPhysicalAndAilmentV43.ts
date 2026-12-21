/**
 * PerpetualDusk V4.3 · Physical, Ailment, Max-Res & T/U Slot Affix Extension Slot
 * and Formal Base + Affix Catalog Schema Validator (Pure Zero-DOM).
 * Created in Phase 0 (v4.3.0.1) to drop affixesMasteryAndConvV41 <= 21.5 KB
 * while reserving the 86 -> 94 affix expansion container for v4.3.0.7.
 */

import type { AffixScopeV41 } from '../contracts/index.js';
import type { AffixFamilyDefinitionV41, FiveTierScalarRangesV41 } from './affixesLocalAndCoreV41.js';
import { ALL_90_ITEM_BASES_V41 } from './basesArmorJewelryV41.js';
import { assertNoTestFixturesInFormalListV41 } from './m0FixturesV41.js';

export const MID_REQ_LVLS_V43 = [8, 24, 40, 56, 72] as const;
export const SKILL_1_TO_2_V43: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [1, 1], [2, 2], [2, 2]];
export const SKILL_1_TO_3_V43: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]];

export function mkAdvAffixV43(
  spec: Omit<AffixFamilyDefinitionV41, 'tierReqLevels' | 'fpCostRange' | 'goldCraftCost' | 'dustCraftCost'> & {
    readonly tierReqLevels?: readonly [number, number, number, number, number];
    readonly fpCostRange?: readonly [number, number];
    readonly goldCraftCost?: number;
    readonly dustCraftCost?: number;
  },
): AffixFamilyDefinitionV41 {
  return Object.freeze({
    tierReqLevels: spec.tierReqLevels ?? MID_REQ_LVLS_V43,
    fpCostRange: spec.fpCostRange ?? ([5, 8] as const),
    goldCraftCost: spec.goldCraftCost ?? 120,
    dustCraftCost: spec.dustCraftCost ?? 8,
    ...spec,
  });
}

/**
 * Reserved V4.3 affix extension slice (0 families in Phase 0 pure refactor; populated to 8 families in v4.3.0.7).
 */
export const V43_AFFIXES_PHYSICAL_AND_AILMENT: readonly AffixFamilyDefinitionV41[] = Object.freeze([]);

export const EXPECTED_AFFIX_FAMILY_COUNT_V43 = 86 + V43_AFFIXES_PHYSICAL_AND_AILMENT.length;

const REQUIRED_AFFIX_SCOPES_V41: readonly AffixScopeV41[] = [
  'local_weapon', 'local_shield', 'local_boot', 'claw_body_special',
  'soft_skill_bonus', 'mastery_loop', 'conversion_and_pen',
  'summon_whitelist', 'construct_whitelist', 'granted_mechanism', 'global_character',
];

export function validateFormalItemAndAffixCatalogV43(
  allAffixes: readonly AffixFamilyDefinitionV41[],
): {
  readonly ok: boolean;
  readonly baseCount: number;
  readonly weaponAndOffhandCount: number;
  readonly armorAndJewelryCount: number;
  readonly prototypeCount: number;
  readonly affixFamilyCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  assertNoTestFixturesInFormalListV41(ALL_90_ITEM_BASES_V41);
  if (ALL_90_ITEM_BASES_V41.length !== 90) errors.push(`Expected 90 bases, got ${ALL_90_ITEM_BASES_V41.length}`);
  const baseIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.baseId));
  if (baseIds.size !== 90) errors.push(`Duplicate baseId detected (${baseIds.size}/90)`);
  const protoIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.prototypeId));
  if (protoIds.size !== 30) errors.push(`Expected 30 prototypes, got ${protoIds.size}`);

  const expectedCount = EXPECTED_AFFIX_FAMILY_COUNT_V43;
  if (allAffixes.length !== expectedCount) {
    errors.push(`Expected ${expectedCount} affix families, got ${allAffixes.length}`);
  }
  const affixIds = new Set(allAffixes.map((a) => a.affixId));
  if (affixIds.size !== expectedCount) errors.push(`Duplicate affixId detected (${affixIds.size}/${expectedCount})`);

  const scopeSet = new Set(allAffixes.map((a) => a.scope));
  for (const reqScope of REQUIRED_AFFIX_SCOPES_V41) {
    if (!scopeSet.has(reqScope)) errors.push(`Missing required affix scope: ${reqScope}`);
  }
  for (const a of allAffixes) {
    if (a.allowedCategories.length === 0) errors.push(`${a.affixId}: empty allowedCategories`);
    for (let t = 0; t < 5; t++) {
      const [lo, hi] = a.tierRanges[t];
      if (!(lo <= hi)) errors.push(`${a.affixId} tier ${t + 1}: invalid range [${lo}, ${hi}]`);
      if (t > 0 && a.tierReqLevels[t] < a.tierReqLevels[t - 1]) {
        errors.push(`${a.affixId}: non-monotonic tierReqLevels`);
      }
    }
  }
  return {
    ok: errors.length === 0,
    baseCount: ALL_90_ITEM_BASES_V41.length,
    weaponAndOffhandCount: 54,
    armorAndJewelryCount: 36,
    prototypeCount: protoIds.size,
    affixFamilyCount: allAffixes.length,
    errors,
  };
}
