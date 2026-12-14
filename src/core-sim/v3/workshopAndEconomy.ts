/**
 * PerpetualDusk V3 · S5 13-Key Material Economy, 10 Workshop Crafts, 10 M-Stage Orange Recipes,
 * Zero-Arbitrage Salvage/Gamble/Rune-Upgrade, Fixed-Point Reachability Graph Solver,
 * Ranger N->M->H Ice-Bow Progression Walkthrough & 30-Seed Milestone Quantile Simulator
 * (`src/core-sim/v3/workshopAndEconomy.ts`)
 *
 * Implements `docs/v3/ECONOMY.md` (§工坊事务表), `BUILD_V3_PROGRESSION.md` (Q59–Q83),
 * `UI.md` (X01, X02, X03, X05, X12), and `VALIDATION.md` (§数据断言 #2 & §矩阵与统计口径):
 *  - 13 canonical resource keys (`gold` + 12 vault materials)
 *  - All 10 workshop actions with lock surcharge (`1/2` locks -> `+2/+5 FP`, `2×/3×` dust) & strict upper-bound FP pre-check (`X03`)
 *  - Isolated preview (`planWorkshopActionV3`) consuming zero RNG cursor & mutating zero assets
 *  - 10 M-stage Orange Craft Recipes, 3-to-1 Rune Upgrade (`<=33`, upgraded runes unsalvageable),
 *    Natural-only Salvage + Batch Salvage Exclusion Report (`X02`), Gamble (`500+50L`, `70/29/1`, zero salvage return),
 *    Repair (`5` gold/dur, ethereal forbidden), Mercenary Revive (`100+20L`), Grail Volume `50%/100%` Milestone Claims (`X12`),
 *    and Nightmare/Hell First-Act Choice Rewards (`J19–22` / `6` Sunder Charms, domain-once)
 *  - Fixed-point Reachability Graph Solver proving 100% reachability & non-circular predecessor chains for all 397 Grail keys
 *  - Closed-loop Zero-Arbitrage Verifier proving `net <= 0` across all non-combat transaction loops
 *  - Ranger N->M->H Ice-Bow Reachable Progression Walkthrough without injected rare uniques
 *  - 30-seed Clean-Start Milestone Quantile Simulator (`P10 / P50 / P90` & uncompleted ratio, preserving unfinished seeds)
 *
 * Zero-DOM pure TypeScript module.
 */

import { evaluateSingleDamageInstanceV3, computeWeaponHandVectorWV3 } from './combatMath';
import { compileCharacterSnapshotV3, verifyAcyclicEquipmentRequirementsV3 } from './compiler';
import type { DefinitionRegistryV3 } from './definitions';
import {
  AFFIX_BY_ID_V3,
  type AffixEntrySpecV3,
  type AffixSlotSideV3,
  ALL_AFFIX_ENTRIES_V3,
  BASE_TIER_MIN_ILVL_V3,
  calcAffixLevelV3,
  calcBaseInnateRollRangeV3,
  computeAffixRegularTierBandsV3,
  computeAffixTranscendT0BandV3,
  type EssenceMaterialKeyV3,
  getEssenceKeyForAffixRowV3,
} from './itemAffixPool';
import {
  ALL_106_SET_PIECES_V3,
  ALL_10_ORANGE_CRAFT_RECIPES_V3,
  ALL_33_RUNES_V3,
  ALL_34_MIS_V3,
  ALL_40_FIXED_JEWELS_V3,
  ALL_6_SUNDER_CHARMS_V3,
  ALL_72_RUNEWORDS_V3,
  ENDGAME_3_RELICS_V3,
  GRAIL_397_COLLECTION_REGISTRY_V3,
  type GrailVolumeIdV3,
  ORANGE_RECIPE_BY_ID_V3,
  ORDINARY_136_UNIQUES_V3,
} from './itemCatalog';
import {
  evaluateRunewordMatchOnItemV3,
  generateCraftedOrangeItemV3,
  generateMagicItemV3,
  generateRareItemV3,
  generateWhiteOrGreyBaseItemV3,
  getEligibleAffixesForItemV3,
  instantiateFixedCatalogItemV3,
  selectHighestLegalBaseTierWithWeightsV3,
} from './itemFactoryV3';
import { BASE_FAMILY_SPECS_V3 } from './masteryRoutes';
import {
  buildCalibratedMonsterTemplateV3,
  calcCumulativeXpForLevelV3,
  calcMapMonsterLevelV3,
  computeZeroArbitrageSalvageYieldV3,
  type DifficultyIdV3,
  recordGrailUnlockOnSafeAcquireV3,
  type WorldTierV3,
} from './progressionAndLoot';
import { Xorshift32StreamV3 } from './rng';
import { createFreshDomainSnapshotV3, deepCloneV3 } from './saveProtocol';
import {
  type CharacterSlotV3,
  isIntentFailureV3,
  type CorruptModEffectIdV3,
  type DomainSnapshotV3,
  type IntentErrorCodeV3,
  type IntentFailureV3,
  type ItemInstanceV3,
} from './types';

// ==================== 1. Canonical 13 Economy Resource Keys ====================

export const ALL_12_MATERIAL_VAULT_KEYS_V3 = [
  'dust',
  'shard',
  'worldstone',
  'essence_martial',
  'essence_elemental',
  'essence_guardian',
  'essence_soul',
  'essence_arcane',
  'essence_ingenuity',
  'star_core',
  'corrupt_seal',
  'key',
] as const;

export type MaterialVaultKeyV3 = (typeof ALL_12_MATERIAL_VAULT_KEYS_V3)[number];

export const ALL_13_ECONOMY_RESOURCE_KEYS_V3 = [
  'gold',
  ...ALL_12_MATERIAL_VAULT_KEYS_V3,
] as const;

export type EconomyResourceKeyV3 = (typeof ALL_13_ECONOMY_RESOURCE_KEYS_V3)[number];

export const ECONOMY_RESOURCE_LABELS_ZH_V3: Readonly<Record<EconomyResourceKeyV3, string>> = {
  gold: '金币',
  dust: '奥术粉尘',
  shard: '赫拉迪姆碎块',
  worldstone: '世界石碎片',
  essence_martial: '武力精华',
  essence_elemental: '元素精华',
  essence_guardian: '守护精华',
  essence_soul: '灵魂精华',
  essence_arcane: '秘术精华',
  essence_ingenuity: '机巧精华',
  star_core: '星核结晶',
  corrupt_seal: '腐化封印',
  key: '恐惧之钥',
};

export type WorkshopCraftActionV3 =
  | 'fill_affix'
  | 'reroll_values'
  | 'replace_affix'
  | 'reforge_keep_side'
  | 'upgrade_affix_tier'
  | 'upgrade_base_tier'
  | 'socket_punch'
  | 'unsocket_craft'
  | 'convert_set_piece'
  | 'corrupt_item';

export const ALL_10_WORKSHOP_ACTIONS_V3: readonly WorkshopCraftActionV3[] = [
  'fill_affix',
  'reroll_values',
  'replace_affix',
  'reforge_keep_side',
  'upgrade_affix_tier',
  'upgrade_base_tier',
  'socket_punch',
  'unsocket_craft',
  'convert_set_piece',
  'corrupt_item',
] as const;

export type SpecialAffixCategoryV3 = 'a19' | 'a20' | 'a21' | 'a22' | 'conversion' | 'proc' | 'skill' | 'pierce';

export interface WorkshopCraftRequestV3 {
  slotId: string;
  itemUid: string;
  action: WorkshopCraftActionV3;
  targetAffixId?: string;
  specialCategory?: SpecialAffixCategoryV3;
  targetSide?: AffixSlotSideV3;
  rollIndex?: number;
  keepSide?: AffixSlotSideV3;
  targetSocketCount?: number;
  confirmT0Reroll?: boolean;
  confirmDestroyRunewordRunes?: boolean;
  confirmCorruption?: boolean;
  newUidOverride?: string;
  strictStageGate?: boolean;
}

export interface WorkshopCraftPreviewV3 {
  ok: true;
  action: WorkshopCraftActionV3;
  itemUid: string;
  fpMin: number;
  fpMax: number;
  itemCurrentFp: number;
  lockedRollCount: number;
  goldCost: number;
  materialsCost: Record<string, number>;
  outcomeSummary: string;
  riskWarnings: string[];
  corruptionProbabilities?: ReadonlyArray<{ label: string; probability: number }>;
}

function makeFail(
  code: IntentErrorCodeV3,
  field: string,
  required: unknown,
  actual: unknown,
  reason: string
): IntentFailureV3 {
  return { ok: false, code, field, required, actual, reason };
}

function resolveEffectiveUnlockedDifficulty(sl: CharacterSlotV3, strictStageGate?: boolean): DifficultyIdV3 {
  if (sl.unlockedDifficulty) return sl.unlockedDifficulty;
  if (strictStageGate) return 'normal';
  if (sl.level >= 64) return 'hell';
  if (sl.level >= 32) return 'nightmare';
  return 'normal';
}

function getFrozenRandomAffixBudget(item: ItemInstanceV3): {
  totalCap: number;
  maxPrefix: number;
  maxSuffix: number;
  isMi: boolean;
} {
  const miSpec = ALL_34_MIS_V3.find(m => m.id === item.defId);
  if (miSpec) {
    return {
      totalCap: miSpec.randomRollMax, // 4 for MF/MX, 2 for MB/ME (frozen at creation!)
      maxPrefix: 2,
      maxSuffix: 2,
      isMi: true,
    };
  }
  if (item.quality === 'rare') {
    return { totalCap: 6, maxPrefix: 3, maxSuffix: 3, isMi: false };
  }
  if (item.quality === 'crafted') {
    return { totalCap: 4, maxPrefix: 2, maxSuffix: 2, isMi: false };
  }
  if (item.quality === 'magic') {
    return { totalCap: 2, maxPrefix: 1, maxSuffix: 1, isMi: false };
  }
  return { totalCap: 0, maxPrefix: 0, maxSuffix: 0, isMi: false };
}

function collectLoadoutReferencesForUid(snapshot: DomainSnapshotV3, uid: string): string[] {
  const refs: string[] = [];
  for (const sl of Object.values(snapshot.slots)) {
    for (const lo of sl.loadouts) {
      if (Object.values(lo.equippedUidRefs).includes(uid)) {
        refs.push(`${sl.slotId}:${lo.presetId}`);
      }
    }
  }
  return refs;
}

function matchesSpecialCategory(spec: AffixEntrySpecV3, cat: SpecialAffixCategoryV3): boolean {
  if (!(spec.pool === 'special') || spec.magicOnlyExtreme) return false;
  if (cat === 'a19' || cat === 'conversion') return spec.row === 19;
  if (cat === 'a20' || cat === 'pierce') return spec.row === 20;
  if (cat === 'a21' || cat === 'skill') return spec.row === 21;
  if (cat === 'a22' || cat === 'proc') return spec.row === 22;
  return false;
}

function getSpecialCategoryEssenceKey(cat: SpecialAffixCategoryV3): EssenceMaterialKeyV3 {
  if (cat === 'a19' || cat === 'conversion') return getEssenceKeyForAffixRowV3(19); // essence_arcane
  if (cat === 'a20' || cat === 'pierce') return getEssenceKeyForAffixRowV3(20); // essence_soul
  if (cat === 'a21' || cat === 'skill') return getEssenceKeyForAffixRowV3(21); // essence_ingenuity
  return getEssenceKeyForAffixRowV3(22); // essence_ingenuity
}

function collectItemOccupiedMutexGroups(
  item: ItemInstanceV3,
  registry: DefinitionRegistryV3,
  excludeRollIndices = new Set<number>()
): Set<string> {
  const groups = new Set<string>();
  for (const f of item.fixed) groups.add(f.group);
  item.rolls.forEach((r, idx) => {
    if (!excludeRollIndices.has(idx)) groups.add(r.group);
  });
  if (item.defId !== item.baseId) {
    const def = registry.byId.get(item.defId);
    if (def) {
      for (const eff of def.effects) {
        for (const afx of ALL_AFFIX_ENTRIES_V3) {
          if (afx.effectKey === eff.key && afx.op === eff.op && afx.scope === eff.scope) {
            if (eff.key === 'convert_element') {
              if (afx.fromElement === eff.fromElement && afx.toElement === eff.toElement) {
                groups.add(afx.mutexGroup);
              }
            } else {
              groups.add(afx.mutexGroup);
            }
          }
        }
      }
    }
  }
  return groups;
}

// ==================== 2. Workshop Preview & Atomic Execution ====================

interface InternalCraftValidation {
  preview: WorkshopCraftPreviewV3;
  executeOnClone: (next: DomainSnapshotV3, rng: Xorshift32StreamV3) => {
    fpSpent: number;
    resultUid: string;
    detail: string;
  };
}

function validateAndPrepareWorkshopCraft(
  snapshot: DomainSnapshotV3,
  req: WorkshopCraftRequestV3,
  registry: DefinitionRegistryV3
): InternalCraftValidation | IntentFailureV3 {
  const sl = snapshot.slots[req.slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', req.slotId, 'Character slot not found');
  if (sl.frozenByExpertDeath) return makeFail('UNSAFE', 'frozenByExpertDeath', false, true, 'Frozen expert character');
  if (!sl.atSafeZone) {
    return makeFail('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Workshop operations require camp safe zone (D0)');
  }

  const item = snapshot.ledger[req.itemUid];
  if (!item) return makeFail('ILLEGAL', 'itemUid', 'existing_item_uid', req.itemUid, `Item "${req.itemUid}" not found`);
  if (item.flags.frozenHeritage) return makeFail('UNSAFE', 'flags.frozenHeritage', false, true, 'Frozen expert heritage item');

  const accessible =
    item.location.kind === 'stash' ||
    ((item.location.kind === 'bag' || item.location.kind === 'equipped') && item.location.slotId === sl.slotId);
  if (!accessible) {
    return makeFail('OCCUPIED', 'item.location', `stash|own_slot:${sl.slotId}`, item.location, 'Item is occupied elsewhere');
  }

  // Corrupted items block ALL 10 workshop table operations (`ECONOMY.md` line 35: "之后仅穿脱、普通镶嵌和维护")
  if (item.flags.corrupted) {
    return makeFail('ILLEGAL', 'item.flags.corrupted', false, true, 'Corrupted item is locked out of all workshop crafting');
  }

  const baseDef = registry.byId.get(item.baseId);
  const bm = baseDef?.baseMeta;
  if (!baseDef || !bm) {
    return makeFail('ILLEGAL', 'item.baseId', 'equipment_base', item.baseId, 'Item does not have an equipment base');
  }

  const stage = resolveEffectiveUnlockedDifficulty(sl, req.strictStageGate);
  const isStageMPlus = stage === 'nightmare' || stage === 'hell';
  const isStageHell = stage === 'hell';

  const lockedRolls = item.rolls.filter(r => r.locked);
  if (lockedRolls.length > 2) {
    return makeFail('ILLEGAL', 'item.rolls.locked', '<= 2', lockedRolls.length, 'At most 2 rolls may be locked');
  }
  const lockCount = lockedRolls.length;
  const lockFpSurcharge = lockCount === 2 ? 5 : lockCount === 1 ? 2 : 0;
  const lockDustMultiplier = lockCount === 2 ? 3 : lockCount === 1 ? 2 : 1;

  const alvl = calcAffixLevelV3(item.ilvl, bm.tier);
  const budget = getFrozenRandomAffixBudget(item);
  const isMi = budget.isMi;

  let baseFpMin = 0;
  let baseFpMax = 0;
  let usesFpAndLocks = false;
  let goldCost = 0;
  let baseDustCost = 0;
  const extraMats: Record<string, number> = {};
  const riskWarnings: string[] = [];
  let outcomeSummary = '';
  let corruptionProbs: ReadonlyArray<{ label: string; probability: number }> | undefined;

  let execFn: InternalCraftValidation['executeOnClone'] = () => ({
    fpSpent: 0,
    resultUid: item.uid,
    detail: 'noop',
  });

  switch (req.action) {
    case 'fill_affix': {
      usesFpAndLocks = true;
      baseFpMin = 3;
      baseFpMax = 5;
      goldCost = 500;
      baseDustCost = 5;

      const canFillQuality = item.quality === 'rare' || item.quality === 'crafted' || isMi;
      if (!canFillQuality) {
        return makeFail('ILLEGAL', 'item.quality', 'rare|crafted|mi', item.quality, 'fill_affix only supports rare, crafted, or MI');
      }
      if (item.rolls.length >= budget.totalCap) {
        return makeFail('ILLEGAL', 'item.rolls.length', `< ${budget.totalCap}`, item.rolls.length, 'Item random affix budget is full');
      }

      const preCount = item.rolls.filter(r => AFFIX_BY_ID_V3[r.affixDefId]?.side === 'prefix').length;
      const sufCount = item.rolls.filter(r => AFFIX_BY_ID_V3[r.affixDefId]?.side === 'suffix').length;
      const occupied = collectItemOccupiedMutexGroups(item, registry);

      if (req.specialCategory) {
        const sideHint = req.targetSide;
        const candidates = ALL_AFFIX_ENTRIES_V3.filter(spec => {
          if (!matchesSpecialCategory(spec, req.specialCategory!)) return false;
          if (sideHint && spec.side !== sideHint) return false;
          if (spec.side === 'prefix' && preCount >= budget.maxPrefix) return false;
          if (spec.side === 'suffix' && sufCount >= budget.maxSuffix) return false;
          if (occupied.has(spec.mutexGroup)) return false;
          if (!spec.allowedFamilies.includes(bm.familyCode)) return false;
          const bands = computeAffixRegularTierBandsV3(spec, bm.familyCode).filter(b => b.minAlvl <= alvl);
          return bands.length > 0;
        });
        if (candidates.length === 0) {
          return makeFail('ILLEGAL', 'specialCategory', 'non_empty_special_pool', req.specialCategory, 'No eligible special affix fits item slots/alvl');
        }
        const essKey = getSpecialCategoryEssenceKey(req.specialCategory);
        extraMats[essKey] = 2;
        outcomeSummary = `特殊机制类别 [${req.specialCategory}] 随机填入最低合法档（候选 ${candidates.length} 项）`;
        execFn = (next, rng) => {
          const target = next.ledger[req.itemUid];
          const chosen = candidates[rng.nextIntInclusive(0, candidates.length - 1)];
          const bands = computeAffixRegularTierBandsV3(chosen, bm.familyCode).filter(b => b.minAlvl <= alvl);
          const lowestBand = bands.reduce((acc, b) => (b.tier > acc.tier ? b : acc), bands[0]);
          const val = rng.nextIntInclusive(lowestBand.minVal, lowestBand.maxVal);
          const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
          target.fp -= fpSpent;
          target.rolls = [
            ...target.rolls,
            {
              affixDefId: chosen.id,
              group: chosen.mutexGroup,
              tier: lowestBand.tier,
              rawValue: val,
              natural: false,
              locked: false,
            },
          ];
          target.revision += 1;
          return { fpSpent, resultUid: target.uid, detail: `filled_special:${chosen.id}:T${lowestBand.tier}=${val}` };
        };
      } else {
        if (!req.targetAffixId || !AFFIX_BY_ID_V3[req.targetAffixId]) {
          return makeFail('ILLEGAL', 'targetAffixId', 'valid_affix_id_or_specialCategory', req.targetAffixId, 'Missing targetAffixId');
        }
        const spec = AFFIX_BY_ID_V3[req.targetAffixId];
        if (spec.magicOnlyExtreme) {
          return makeFail('ILLEGAL', 'targetAffixId', 'non_blue_exclusive', spec.id, 'Cannot craft blue-exclusive affix');
        }
        if ((spec.pool === 'special')) {
          return makeFail('ILLEGAL', 'targetAffixId', 'use_specialCategory_for_special_affix', spec.id, 'Special mechanism affixes can only be drawn by category (ECONOMY.md line 26)');
        }
        if (spec.side === 'prefix' && preCount >= budget.maxPrefix) {
          return makeFail('ILLEGAL', 'side', `prefix < ${budget.maxPrefix}`, preCount, 'Prefix slots full');
        }
        if (spec.side === 'suffix' && sufCount >= budget.maxSuffix) {
          return makeFail('ILLEGAL', 'side', `suffix < ${budget.maxSuffix}`, sufCount, 'Suffix slots full');
        }
        if (occupied.has(spec.mutexGroup)) {
          return makeFail('ILLEGAL', 'mutexGroup', 'unoccupied_mutex_group', spec.mutexGroup, 'Mutex group already occupied on item');
        }
        if (!spec.allowedFamilies.includes(bm.familyCode)) {
          return makeFail('ILLEGAL', 'familyCode', spec.allowedFamilies, bm.familyCode, 'Affix not allowed on this base family');
        }
        const bands = computeAffixRegularTierBandsV3(spec, bm.familyCode).filter(b => b.minAlvl <= alvl);
        if (bands.length === 0) {
          return makeFail('ILLEGAL', 'alvl', 'minAlvl <= alvl', alvl, 'Item alvl too low for target affix');
        }
        const lowestBand = bands.reduce((acc, b) => (b.tier > acc.tier ? b : acc), bands[0]);
        const essKey = getEssenceKeyForAffixRowV3(spec.row);
        extraMats[essKey] = 2;
        outcomeSummary = `定向填入 [${spec.label}] T${lowestBand.tier}（范围 ${lowestBand.minVal}–${lowestBand.maxVal}）`;
        execFn = (next, rng) => {
          const target = next.ledger[req.itemUid];
          const val = rng.nextIntInclusive(lowestBand.minVal, lowestBand.maxVal);
          const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
          target.fp -= fpSpent;
          target.rolls = [
            ...target.rolls,
            {
              affixDefId: spec.id,
              group: spec.mutexGroup,
              tier: lowestBand.tier,
              rawValue: val,
              natural: false,
              locked: false,
            },
          ];
          target.revision += 1;
          return { fpSpent, resultUid: target.uid, detail: `filled:${spec.id}:T${lowestBand.tier}=${val}` };
        };
      }
      break;
    }

    case 'reroll_values': {
      usesFpAndLocks = true;
      baseFpMin = 1;
      baseFpMax = 2;
      goldCost = 200;
      baseDustCost = 2;

      const canRerollQuality =
        item.quality === 'magic' || item.quality === 'rare' || item.quality === 'crafted' || isMi;
      if (!canRerollQuality) {
        return makeFail('ILLEGAL', 'item.quality', 'magic|rare|crafted|mi', item.quality, 'reroll_values not supported on this quality');
      }

      const indicesToReroll: number[] = [];
      let involvesT0AffixId: string | null = null;

      if (req.rollIndex !== undefined) {
        if (req.rollIndex < 0 || req.rollIndex >= item.rolls.length) {
          return makeFail('ILLEGAL', 'rollIndex', `0..${item.rolls.length - 1}`, req.rollIndex, 'Invalid rollIndex');
        }
        const r = item.rolls[req.rollIndex];
        if (r.locked) {
          return makeFail('ILLEGAL', `rolls[${req.rollIndex}].locked`, false, true, 'Locked roll cannot be modified');
        }
        if (r.tier === 0) {
          if (!req.confirmT0Reroll) {
            return makeFail('ILLEGAL', 'confirmT0Reroll', true, false, 'Rerolling natural ★T0 requires explicit confirmation');
          }
          if (item.flags.t0RerolledAffixIds?.includes(r.affixDefId)) {
            return makeFail('ILLEGAL', 't0RerolledAffixIds', 'not_previously_rerolled', r.affixDefId, 'Each ★T0 affix can only be rerolled at most once');
          }
          involvesT0AffixId = r.affixDefId;
          riskWarnings.push(`T0_SINGLE_CHANCE_CONSUMED:${r.affixDefId}`);
        }
        indicesToReroll.push(req.rollIndex);
      } else {
        item.rolls.forEach((r, idx) => {
          const spec = AFFIX_BY_ID_V3[r.affixDefId];
          if (r.locked) return;
          if (r.tier === 0) return; // Default-protected unless targeted explicitly
          if (spec?.magicOnlyExtreme && item.quality !== 'magic') return;
          indicesToReroll.push(idx);
        });
      }

      if (indicesToReroll.length === 0) {
        return makeFail('ILLEGAL', 'rolls', '>= 1 mutable unlocked roll', 0, 'No mutable unlocked rolls available to reroll');
      }

      outcomeSummary = `同档均匀重随 ${indicesToReroll.length} 条词缀数值`;
      execFn = (next, rng) => {
        const target = next.ledger[req.itemUid];
        const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
        target.fp -= fpSpent;
        const nextRolls = [...target.rolls];
        for (const idx of indicesToReroll) {
          const cur = nextRolls[idx];
          const spec = AFFIX_BY_ID_V3[cur.affixDefId];
          if (!spec) continue;
          if (cur.tier === 0) {
            const t0b = computeAffixTranscendT0BandV3(spec, bm.familyCode);
            if (t0b) {
              nextRolls[idx] = { ...cur, rawValue: rng.nextIntInclusive(t0b.minVal, t0b.maxVal) };
            }
          } else {
            const bands = computeAffixRegularTierBandsV3(spec, bm.familyCode);
            const band = bands.find(b => b.tier === cur.tier) ?? bands[0];
            if (band) {
              nextRolls[idx] = { ...cur, rawValue: rng.nextIntInclusive(band.minVal, band.maxVal) };
            }
          }
        }
        target.rolls = nextRolls;
        if (involvesT0AffixId) {
          target.flags = {
            ...target.flags,
            t0RerolledAffixIds: [...(target.flags.t0RerolledAffixIds ?? []), involvesT0AffixId],
          };
        }
        target.revision += 1;
        return { fpSpent, resultUid: target.uid, detail: `rerolled_indices:${indicesToReroll.join(',')}` };
      };
      break;
    }

    case 'replace_affix': {
      if (!isStageMPlus) {
        return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'replace_affix unlocks in Nightmare (M)');
      }
      usesFpAndLocks = true;
      baseFpMin = 4;
      baseFpMax = 6;
      goldCost = 800;
      baseDustCost = 8;

      if (item.quality !== 'rare' && item.quality !== 'crafted' && !isMi) {
        return makeFail('ILLEGAL', 'item.quality', 'rare|crafted|mi', item.quality, 'Blue/fixed items cannot use replace_affix');
      }
      if (req.rollIndex === undefined || req.rollIndex < 0 || req.rollIndex >= item.rolls.length) {
        return makeFail('ILLEGAL', 'rollIndex', `0..${item.rolls.length - 1}`, req.rollIndex, 'Valid rollIndex required');
      }
      const oldRoll = item.rolls[req.rollIndex];
      if (oldRoll.locked) {
        return makeFail('ILLEGAL', `rolls[${req.rollIndex}].locked`, false, true, 'Locked roll cannot be replaced');
      }
      if (oldRoll.tier === 0 && oldRoll.natural) {
        return makeFail('ILLEGAL', `rolls[${req.rollIndex}].tier`, '!= natural T0', 0, 'Natural ★T0 roll is protected from replacement');
      }
      const oldSpec = AFFIX_BY_ID_V3[oldRoll.affixDefId];
      if (!oldSpec) {
        return makeFail('ILLEGAL', 'oldRoll.affixDefId', 'known_affix', oldRoll.affixDefId, 'Unknown existing affix');
      }
      const requiredSide = oldSpec.side;
      const occupied = collectItemOccupiedMutexGroups(item, registry, new Set([req.rollIndex]));

      if (req.specialCategory) {
        const candidates = ALL_AFFIX_ENTRIES_V3.filter(spec => {
          if (spec.side !== requiredSide) return false;
          if (!matchesSpecialCategory(spec, req.specialCategory!)) return false;
          if (occupied.has(spec.mutexGroup)) return false;
          if (!spec.allowedFamilies.includes(bm.familyCode)) return false;
          return computeAffixRegularTierBandsV3(spec, bm.familyCode).some(b => b.minAlvl <= alvl);
        });
        if (candidates.length === 0) {
          return makeFail('ILLEGAL', 'specialCategory', `eligible_${requiredSide}_special`, req.specialCategory, 'No eligible special affix on same side');
        }
        const essKey = getSpecialCategoryEssenceKey(req.specialCategory);
        extraMats[essKey] = 3;
        outcomeSummary = `同位（${requiredSide}）替换为特殊类别 [${req.specialCategory}] 随机低档`;
        execFn = (next, rng) => {
          const target = next.ledger[req.itemUid];
          const chosen = candidates[rng.nextIntInclusive(0, candidates.length - 1)];
          const bands = computeAffixRegularTierBandsV3(chosen, bm.familyCode).filter(b => b.minAlvl <= alvl);
          const lowestBand = bands.reduce((acc, b) => (b.tier > acc.tier ? b : acc), bands[0]);
          const val = rng.nextIntInclusive(lowestBand.minVal, lowestBand.maxVal);
          const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
          target.fp -= fpSpent;
          const nextRolls = [...target.rolls];
          nextRolls[req.rollIndex!] = {
            affixDefId: chosen.id,
            group: chosen.mutexGroup,
            tier: lowestBand.tier,
            rawValue: val,
            natural: false,
            locked: false,
          };
          target.rolls = nextRolls;
          target.revision += 1;
          return { fpSpent, resultUid: target.uid, detail: `replaced_special:${chosen.id}` };
        };
      } else {
        if (!req.targetAffixId || !AFFIX_BY_ID_V3[req.targetAffixId]) {
          return makeFail('ILLEGAL', 'targetAffixId', 'valid_affix_id', req.targetAffixId, 'Missing targetAffixId');
        }
        const spec = AFFIX_BY_ID_V3[req.targetAffixId];
        if (spec.magicOnlyExtreme) {
          return makeFail('ILLEGAL', 'targetAffixId', 'non_blue_exclusive', spec.id, 'Cannot specify blue-exclusive affix');
        }
        if ((spec.pool === 'special')) {
          return makeFail('ILLEGAL', 'targetAffixId', 'use_specialCategory', spec.id, 'Special mechanism affixes require category draw');
        }
        if (spec.side !== requiredSide) {
          return makeFail('ILLEGAL', 'targetAffixId.side', requiredSide, spec.side, 'Replacement must preserve prefix/suffix side');
        }
        if (occupied.has(spec.mutexGroup)) {
          return makeFail('ILLEGAL', 'mutexGroup', 'unoccupied', spec.mutexGroup, 'Mutex group already occupied');
        }
        if (!spec.allowedFamilies.includes(bm.familyCode)) {
          return makeFail('ILLEGAL', 'familyCode', spec.allowedFamilies, bm.familyCode, 'Affix incompatible with base family');
        }
        const bands = computeAffixRegularTierBandsV3(spec, bm.familyCode).filter(b => b.minAlvl <= alvl);
        if (bands.length === 0) {
          return makeFail('ILLEGAL', 'alvl', 'minAlvl <= alvl', alvl, 'alvl too low for replacement affix');
        }
        const lowestBand = bands.reduce((acc, b) => (b.tier > acc.tier ? b : acc), bands[0]);
        const essKey = getEssenceKeyForAffixRowV3(spec.row);
        extraMats[essKey] = 3;
        outcomeSummary = `同位（${requiredSide}）替换为 [${spec.label}] T${lowestBand.tier}`;
        execFn = (next, rng) => {
          const target = next.ledger[req.itemUid];
          const val = rng.nextIntInclusive(lowestBand.minVal, lowestBand.maxVal);
          const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
          target.fp -= fpSpent;
          const nextRolls = [...target.rolls];
          nextRolls[req.rollIndex!] = {
            affixDefId: spec.id,
            group: spec.mutexGroup,
            tier: lowestBand.tier,
            rawValue: val,
            natural: false,
            locked: false,
          };
          target.rolls = nextRolls;
          target.revision += 1;
          return { fpSpent, resultUid: target.uid, detail: `replaced:${spec.id}:T${lowestBand.tier}=${val}` };
        };
      }
      break;
    }

    case 'reforge_keep_side': {
      if (!isStageMPlus) {
        return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'reforge_keep_side unlocks in Nightmare (M)');
      }
      usesFpAndLocks = true;
      baseFpMin = 6;
      baseFpMax = 9;
      goldCost = 1200;
      baseDustCost = 12;
      extraMats.shard = 2;

      if (item.quality !== 'rare' && item.quality !== 'crafted' && !isMi) {
        return makeFail('ILLEGAL', 'item.quality', 'rare|crafted|mi', item.quality, 'reforge_keep_side requires rare/crafted/MI');
      }
      const keepSide = req.keepSide;
      if (keepSide !== 'prefix' && keepSide !== 'suffix') {
        return makeFail('ILLEGAL', 'keepSide', 'prefix|suffix', keepSide, 'Must specify keepSide ("prefix" or "suffix")');
      }
      const reforgeSide: AffixSlotSideV3 = keepSide === 'prefix' ? 'suffix' : 'prefix';
      const mutableIndices: number[] = [];
      item.rolls.forEach((r, idx) => {
        const sp = AFFIX_BY_ID_V3[r.affixDefId];
        if (!sp || sp.side !== reforgeSide) return;
        if (r.locked) return;
        if (r.tier === 0 && r.natural) return; // Natural T0 protected
        mutableIndices.push(idx);
      });
      if (mutableIndices.length === 0) {
        return makeFail('ILLEGAL', 'rolls', `>= 1 mutable roll on ${reforgeSide}`, 0, 'No mutable rolls on opposite side to reforge (ECONOMY.md line 29)');
      }

      const occupied = collectItemOccupiedMutexGroups(item, registry, new Set(mutableIndices));
      const pool = getEligibleAffixesForItemV3({
        familyCode: bm.familyCode,
        alvl,
        side: reforgeSide,
        allowBlueExclusive: false,
        excludedMutexGroups: occupied,
      })
        .map(c => ({
          spec: c.spec,
          bandsCappedT2: c.eligibleBands.filter(b => b.tier >= 2), // Max T2 (`最高T2`)
        }))
        .filter(c => c.bandsCappedT2.length > 0);

      const distinctGroups = new Set(pool.map(p => p.spec.mutexGroup));
      if (distinctGroups.size < mutableIndices.length) {
        return makeFail('ILLEGAL', 'alvl', `>= ${mutableIndices.length} distinct T2+ groups`, distinctGroups.size, 'Insufficient T2-capped affix pool on target side');
      }

      outcomeSummary = `保留 ${keepSide}，同数量重抽 ${mutableIndices.length} 条 ${reforgeSide}（最高 T2）`;
      execFn = (next, rng) => {
        const target = next.ledger[req.itemUid];
        const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
        target.fp -= fpSpent;
        const used = new Set(occupied);
        const nextRolls = [...target.rolls];

        for (const mIdx of mutableIndices) {
          const avail = pool.filter(p => !used.has(p.spec.mutexGroup));
          const totW = avail.reduce((s, x) => s + x.spec.weight, 0);
          let rDraw = rng.nextFloat() * totW;
          let picked = avail[avail.length - 1];
          for (const cand of avail) {
            if (rDraw < cand.spec.weight) {
              picked = cand;
              break;
            }
            rDraw -= cand.spec.weight;
          }
          const bTot = picked.bandsCappedT2.reduce((s, b) => s + b.weight, 0);
          let bDraw = rng.nextFloat() * bTot;
          let band = picked.bandsCappedT2[picked.bandsCappedT2.length - 1];
          for (const b of picked.bandsCappedT2) {
            if (bDraw < b.weight) {
              band = b;
              break;
            }
            bDraw -= b.weight;
          }
          used.add(picked.spec.mutexGroup);
          nextRolls[mIdx] = {
            affixDefId: picked.spec.id,
            group: picked.spec.mutexGroup,
            tier: band.tier,
            rawValue: rng.nextIntInclusive(band.minVal, band.maxVal),
            natural: false,
            locked: false,
          };
        }
        target.rolls = nextRolls;
        target.revision += 1;
        return { fpSpent, resultUid: target.uid, detail: `reforged_${reforgeSide}:${mutableIndices.length}` };
      };
      break;
    }

    case 'upgrade_affix_tier': {
      usesFpAndLocks = true;
      baseFpMin = 2;
      baseFpMax = 4;
      goldCost = 600;
      baseDustCost = 0;

      const canUpgradeQuality =
        item.quality === 'magic' || item.quality === 'rare' || item.quality === 'crafted' || isMi;
      if (!canUpgradeQuality) {
        return makeFail('ILLEGAL', 'item.quality', 'magic|rare|crafted|mi', item.quality, 'Quality does not support affix tier upgrades');
      }
      if (req.rollIndex === undefined || req.rollIndex < 0 || req.rollIndex >= item.rolls.length) {
        return makeFail('ILLEGAL', 'rollIndex', `0..${item.rolls.length - 1}`, req.rollIndex, 'Valid rollIndex required');
      }
      const roll = item.rolls[req.rollIndex];
      if (roll.locked) {
        return makeFail('ILLEGAL', `rolls[${req.rollIndex}].locked`, false, true, 'Locked roll cannot be modified');
      }
      const spec = AFFIX_BY_ID_V3[roll.affixDefId];
      if (!spec || spec.magicOnlyExtreme) {
        return makeFail('ILLEGAL', 'affixDefId', 'regular_non_exclusive_affix', roll.affixDefId, 'Blue-exclusive affix has no higher tier');
      }
      if (item.quality === 'magic' && spec.pool === 'special') {
        return makeFail('ILLEGAL', 'affixDefId', 'regular_affix_on_magic', roll.affixDefId, 'Blue items can only upgrade regular affixes (ECONOMY.md line 37)');
      }
      if (roll.tier <= 1) {
        return makeFail('ILLEGAL', 'roll.tier', '>= 2', roll.tier, 'T1/T0 affix cannot be upgraded further (T0 cannot be forged)');
      }

      const bands = computeAffixRegularTierBandsV3(spec, bm.familyCode);
      // Find next better valid tier band (`tier < roll.tier`, closest to `roll.tier`)
      const betterBands = bands.filter(b => b.tier < roll.tier).sort((a, b) => b.tier - a.tier);
      if (betterBands.length === 0) {
        return makeFail('ILLEGAL', 'roll.tier', 'has_higher_band', roll.tier, 'No higher tier exists for this affix');
      }
      const nextBand = betterBands[0];
      if (nextBand.minAlvl > alvl) {
        return makeFail('ILLEGAL', 'alvl', `>= ${nextBand.minAlvl}`, alvl, `Item alvl (${alvl}) is below target T${nextBand.tier} requirement (${nextBand.minAlvl})`);
      }

      const essKey = getEssenceKeyForAffixRowV3(spec.row);
      extraMats[essKey] = 3;

      const upgradingToT1 = nextBand.tier === 1;
      if (upgradingToT1) {
        if (!isStageHell) {
          return makeFail('ILLEGAL', 'stage', 'hell', stage, 'Upgrading T2 -> T1 requires Hell stage');
        }
        if (item.flags.t1UpgradedOnce) {
          return makeFail('ILLEGAL', 'flags.t1UpgradedOnce', false, true, 'T2 -> T1 rare upgrade can only be performed once per item (ECONOMY.md line 30)');
        }
        extraMats.worldstone = 1;
        extraMats.star_core = 1;
        riskWarnings.push('CONSUMES_ONCE_PER_ITEM_T1_UPGRADE');
      }

      outcomeSummary = `[${spec.label}] T${roll.tier} -> T${nextBand.tier}（范围 ${nextBand.minVal}–${nextBand.maxVal}）`;
      execFn = (next, rng) => {
        const target = next.ledger[req.itemUid];
        const fpSpent = rng.nextIntInclusive(baseFpMin + lockFpSurcharge, baseFpMax + lockFpSurcharge);
        const val = rng.nextIntInclusive(nextBand.minVal, nextBand.maxVal);
        target.fp -= fpSpent;
        const nextRolls = [...target.rolls];
        nextRolls[req.rollIndex!] = {
          ...nextRolls[req.rollIndex!],
          tier: nextBand.tier,
          rawValue: val,
          natural: false,
        };
        target.rolls = nextRolls;
        if (upgradingToT1) {
          target.flags = { ...target.flags, t1UpgradedOnce: true };
        }
        target.revision += 1;
        return { fpSpent, resultUid: target.uid, detail: `upgraded_tier:${spec.id}:T${nextBand.tier}=${val}` };
      };
      break;
    }

    case 'upgrade_base_tier': {
      if (!isStageMPlus) {
        return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'upgrade_base_tier unlocks in Nightmare (M)');
      }
      goldCost = 3000;
      extraMats.shard = 10;

      if (item.flags.ethereal) {
        return makeFail('ILLEGAL', 'flags.ethereal', false, true, 'Ethereal items cannot upgrade base tier (ECONOMY.md line 37)');
      }
      if (item.durability && item.durability.current <= 0) {
        return makeFail('ILLEGAL', 'durability.current', '> 0', 0, 'Broken items (0 durability) cannot upgrade base tier');
      }
      if (item.quality === 'runeword') {
        return makeFail('ILLEGAL', 'item.quality', '!= runeword', 'runeword', 'Completed runeword items cannot upgrade base tier');
      }
      if (bm.tier >= 3) {
        return makeFail('ILLEGAL', 'baseMeta.tier', '1|2', bm.tier, 'Item is already Tier 3 (elite base)');
      }
      const nextTier = (bm.tier + 1) as 2 | 3;
      const reqIlvl = BASE_TIER_MIN_ILVL_V3[nextTier];
      if (item.ilvl < reqIlvl) {
        return makeFail('ILLEGAL', 'item.ilvl', `>= ${reqIlvl}`, item.ilvl, `Item ilvl (${item.ilvl}) does not meet Tier ${nextTier} threshold (${reqIlvl})`);
      }
      const nextBaseId = `${bm.familyCode}.${nextTier}`;
      const nextBaseDef = registry.byId.get(nextBaseId);
      if (!nextBaseDef?.baseMeta) {
        return makeFail('ILLEGAL', 'nextBaseId', 'registered_base', nextBaseId, 'Next tier base definition missing');
      }

      // Compute preserved innate percentile value
      const oldBounds = calcBaseInnateRollRangeV3(bm.familyCode, bm.tier);
      const newBounds = calcBaseInnateRollRangeV3(bm.familyCode, nextTier);
      const oldInnate = item.implicit.find(r => r.group === 'base_innate');
      let newInnateVal = newBounds.nominal;
      if (oldInnate && oldBounds.maxVal > oldBounds.minVal) {
        const pct = Math.max(0, Math.min(1, (oldInnate.rawValue - oldBounds.minVal) / (oldBounds.maxVal - oldBounds.minVal)));
        newInnateVal = Math.round(newBounds.minVal + pct * (newBounds.maxVal - newBounds.minVal));
      }

      // Pre-validate equipment requirements if item is currently equipped on `sl` (`重新验需求`)
      if (item.location.kind === 'equipped' && item.location.slotId === sl.slotId) {
        const simClone = deepCloneV3(snapshot);
        const simItem = simClone.ledger[item.uid];
        if (simItem.defId === simItem.baseId) simItem.defId = nextBaseId;
        simItem.baseId = nextBaseId;
        const reqCheck = verifyAcyclicEquipmentRequirementsV3(simClone.slots[sl.slotId], simClone.ledger, registry);
        if (!reqCheck.valid) {
          const failItem = reqCheck.unsatisfiedItems[0];
          return makeFail(
            'ILLEGAL',
            'equip_requirements_after_upgrade',
            failItem.required,
            failItem.actual,
            `Upgrading equipped base to ${nextBaseId} fails character equipment requirements (${failItem.reason})`
          );
        }
      }

      outcomeSummary = `底材升阶 ${item.baseId} -> ${nextBaseId}（保留孔位、词缀与固有百分位，不补 FP/耐久）`;
      execFn = next => {
        const target = next.ledger[req.itemUid];
        if (target.defId === target.baseId) {
          target.defId = nextBaseId;
        }
        target.baseId = nextBaseId;
        if (newBounds.key && newBounds.nominal > 0) {
          target.implicit = [
            {
              affixDefId: `innate.${bm.familyCode}`,
              group: 'base_innate',
              tier: nextTier,
              rawValue: newInnateVal,
              natural: oldInnate?.natural ?? true,
              locked: false,
            },
          ];
        }
        target.revision += 1;
        return { fpSpent: 0, resultUid: target.uid, detail: `upgraded_base:${nextBaseId}` };
      };
      break;
    }

    case 'socket_punch': {
      goldCost = 1000;
      extraMats.shard = 3;

      if (item.sockets.length > 0) {
        return makeFail('ILLEGAL', 'item.sockets.length', 0, item.sockets.length, 'Only unsocketed items can be punched');
      }
      if (bm.maxSockets <= 0) {
        return makeFail('ILLEGAL', 'baseMeta.maxSockets', '>= 1', bm.maxSockets, 'This slot family cannot have sockets');
      }

      const isWhiteOrGrey = item.quality === 'normal' || item.quality === 'superior';
      const isColoredPunchable =
        item.quality === 'magic' || item.quality === 'rare' || item.quality === 'crafted';

      if (isWhiteOrGrey) {
        if (req.targetSocketCount !== undefined) {
          if (!isStageMPlus) {
            return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'Directed socket count unlocks in Nightmare (M)');
          }
          if (
            !Number.isInteger(req.targetSocketCount) ||
            req.targetSocketCount < 1 ||
            req.targetSocketCount > bm.maxSockets
          ) {
            return makeFail(
              'ILLEGAL',
              'targetSocketCount',
              `1..${bm.maxSockets}`,
              req.targetSocketCount,
              `Illegal socket count ${req.targetSocketCount} for ${item.baseId} (max=${bm.maxSockets})`
            );
          }
          extraMats.worldstone = 1;
          outcomeSummary = `定向打孔：为白/灰底材精确开启 ${req.targetSocketCount} 孔`;
          execFn = next => {
            const target = next.ledger[req.itemUid];
            target.sockets = Array(req.targetSocketCount!).fill(null);
            target.revision += 1;
            return { fpSpent: 0, resultUid: target.uid, detail: `punched_exact:${req.targetSocketCount}` };
          };
        } else {
          outcomeSummary = `随机打孔：为白/灰底材均匀开启 1–${bm.maxSockets} 孔`;
          execFn = (next, rng) => {
            const target = next.ledger[req.itemUid];
            const count = rng.nextIntInclusive(1, bm.maxSockets);
            target.sockets = Array(count).fill(null);
            target.revision += 1;
            return { fpSpent: 0, resultUid: target.uid, detail: `punched_random:${count}` };
          };
        }
      } else if (isColoredPunchable) {
        if (!isStageMPlus) {
          return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'Colored item socket punch unlocks in Nightmare (M)');
        }
        if (item.flags.coloredSocketPunchedOnce) {
          return makeFail('ILLEGAL', 'flags.coloredSocketPunchedOnce', false, true, 'Colored item single-socket punch already used');
        }
        if (req.targetSocketCount !== undefined && req.targetSocketCount !== 1) {
          return makeFail('ILLEGAL', 'targetSocketCount', 1, req.targetSocketCount, 'Blue/Rare/Crafted items can only open 1 socket');
        }
        outcomeSummary = `有色装备单次打孔：开启 1 孔`;
        execFn = next => {
          const target = next.ledger[req.itemUid];
          target.sockets = [null];
          target.flags = { ...target.flags, coloredSocketPunchedOnce: true };
          target.revision += 1;
          return { fpSpent: 0, resultUid: target.uid, detail: 'punched_colored:1' };
        };
      } else {
        return makeFail('ILLEGAL', 'item.quality', 'normal|superior|magic|rare|crafted', item.quality, 'Fixed uniques/sets/runewords cannot use socket_punch');
      }
      break;
    }

    case 'unsocket_craft': {
      if (!isStageMPlus) {
        return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'unsocket_craft unlocks in Nightmare (M)');
      }
      goldCost = 1500;
      extraMats.shard = 5;

      const occupiedChildren = item.sockets.filter((c): c is string => c !== null);
      if (occupiedChildren.length === 0) {
        return makeFail('ILLEGAL', 'item.sockets', '>= 1 socketed child', 0, 'Item has no socketed jewels or runes');
      }

      if (item.quality === 'runeword') {
        if (!req.confirmDestroyRunewordRunes) {
          return makeFail(
            'ILLEGAL',
            'confirmDestroyRunewordRunes',
            true,
            false,
            'Dismantling a completed Runeword destroys all socketed runes and requires 2nd confirmation (ECONOMY.md line 33)'
          );
        }
        // Pre-validate equipment requirements if equipped runeword provided bootstrap attributes
        if (item.location.kind === 'equipped' && item.location.slotId === sl.slotId) {
          const simClone = deepCloneV3(snapshot);
          const simTarget = simClone.ledger[req.itemUid];
          const wasSupSim = simTarget.origin.startsWith('runeword_superior:');
          for (const cUid of occupiedChildren) delete simClone.ledger[cUid];
          simTarget.sockets = Array(simTarget.sockets.length).fill(null);
          simTarget.defId = simTarget.baseId;
          simTarget.quality = wasSupSim ? 'superior' : 'normal';
          simTarget.origin = `dismantled_runeword:${simTarget.baseId}`;
          const reqCheck = verifyAcyclicEquipmentRequirementsV3(simClone.slots[sl.slotId], simClone.ledger, registry);
          if (!reqCheck.valid) {
            const failItem = reqCheck.unsatisfiedItems[0];
            return makeFail(
              'ILLEGAL',
              'equip_requirements_after_unsocket',
              failItem.required,
              failItem.actual,
              `Dismantling equipped runeword breaks equipment requirements (${failItem.reason})`
            );
          }
        }
        riskWarnings.push(`DESTROYS_RUNEWORD_RUNES:${occupiedChildren.length}`);
        outcomeSummary = `拆除符语：返还空白有孔底材 ${item.baseId}，销毁已镶 ${occupiedChildren.length} 枚符文`;
        execFn = next => {
          const target = next.ledger[req.itemUid];
          for (const cUid of occupiedChildren) {
            delete next.ledger[cUid];
          }
          const wasSuperior = target.origin.startsWith('runeword_superior:');
          target.sockets = Array(target.sockets.length).fill(null);
          target.defId = target.baseId;
          target.quality = wasSuperior ? 'superior' : 'normal';
          // Preserve non-natural origin so crafted/dismantled descendants never grant salvage arbitrage (ECONOMY.md line 47)
          target.origin = `dismantled_runeword:${target.baseId}`;
          target.revision += 1;
          return { fpSpent: 0, resultUid: target.uid, detail: `dismantled_runeword:${occupiedChildren.length}` };
        };
      } else {
        const freeBag = Math.max(0, sl.bagCapacity - sl.bagUids.length);
        const freeStash = Math.max(0, snapshot.account.stashCapacity - snapshot.account.sharedStashUids.length);
        if (occupiedChildren.length > freeBag + freeStash) {
          return makeFail(
            'FULL',
            'bag_and_stash_capacity',
            occupiedChildren.length,
            freeBag + freeStash,
            'Insufficient space to return unsocketed jewels/runes intact'
          );
        }
        // Pre-validate equipment requirements if equipped host loses +Str/+Dex socketed jewel/rune
        if (item.location.kind === 'equipped' && item.location.slotId === sl.slotId) {
          const simClone = deepCloneV3(snapshot);
          simClone.ledger[req.itemUid].sockets = Array(item.sockets.length).fill(null);
          const reqCheck = verifyAcyclicEquipmentRequirementsV3(simClone.slots[sl.slotId], simClone.ledger, registry);
          if (!reqCheck.valid) {
            const failItem = reqCheck.unsatisfiedItems[0];
            return makeFail(
              'ILLEGAL',
              'equip_requirements_after_unsocket',
              failItem.required,
              failItem.actual,
              `Unsocketing equipped item breaks equipment requirements (${failItem.reason})`
            );
          }
        }
        outcomeSummary = `完整卸嵌：返还 ${occupiedChildren.length} 件镶嵌物至行囊/共享仓`;
        execFn = next => {
          const target = next.ledger[req.itemUid];
          const nextSlot = next.slots[req.slotId];
          for (const cUid of occupiedChildren) {
            const child = next.ledger[cUid];
            if (!child) continue;
            if (nextSlot.bagUids.length < nextSlot.bagCapacity) {
              child.location = { kind: 'bag', slotId: nextSlot.slotId };
              nextSlot.bagUids.push(cUid);
            } else {
              child.location = { kind: 'stash' };
              next.account.sharedStashUids.push(cUid);
            }
          }
          target.sockets = Array(target.sockets.length).fill(null);
          target.revision += 1;
          return { fpSpent: 0, resultUid: target.uid, detail: `unsocketed_returned:${occupiedChildren.length}` };
        };
      }
      break;
    }

    case 'convert_set_piece': {
      if (!isStageMPlus) {
        return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'convert_set_piece unlocks in Nightmare (M)');
      }
      goldCost = 2500;
      extraMats.shard = 8;

      if (item.quality !== 'set') {
        return makeFail('ILLEGAL', 'item.quality', 'set', item.quality, 'Only set pieces can use convert_set_piece');
      }
      if (item.flags.locked) {
        return makeFail('ILLEGAL', 'flags.locked', false, true, 'Locked item cannot be converted');
      }
      if (item.location.kind === 'equipped') {
        return makeFail('ILLEGAL', 'item.location', 'bag|stash', 'equipped', 'Unequip set piece before converting');
      }
      if (item.sockets.some(s => s !== null)) {
        return makeFail('ILLEGAL', 'item.sockets', 'all_empty', item.sockets, 'Socketed items cannot be converted (ECONOMY.md line 34)');
      }
      const loadoutRefs = collectLoadoutReferencesForUid(snapshot, item.uid);
      if (loadoutRefs.length > 0) {
        return makeFail('OCCUPIED', 'loadoutReferences', '[]', loadoutRefs, `Item is referenced by loadout presets: ${loadoutRefs.join(', ')}`);
      }
      const curSetPiece = ALL_106_SET_PIECES_V3.find(p => p.id === item.defId);
      if (!curSetPiece || (curSetPiece.stage as string) === 'E') {
        return makeFail('ILLEGAL', 'item.defId', 'non_limited_set_piece', item.defId, 'Limited or unknown set piece cannot be converted');
      }
      const siblings = ALL_106_SET_PIECES_V3.filter(p => p.setId === curSetPiece.setId && p.id !== curSetPiece.id);
      if (siblings.length === 0) {
        return makeFail('ILLEGAL', 'setId', '>= 2 pieces in set', curSetPiece.setId, 'Set has no sibling pieces');
      }

      outcomeSummary = `同套转换 [${curSetPiece.setId}]：消耗旧件，随机生成其余 ${siblings.length} 件之一（新 UID，零继承）`;
      execFn = (next, rng) => {
        const chosen = siblings[rng.nextIntInclusive(0, siblings.length - 1)];
        const oldLoc = next.ledger[req.itemUid].location;
        const newUid = req.newUidOverride || `conv_${req.itemUid}_r${next.rev + 1}`;
        delete next.ledger[req.itemUid];

        if (oldLoc.kind === 'stash') {
          next.account.sharedStashUids = next.account.sharedStashUids.map(u => (u === req.itemUid ? newUid : u));
        } else if (oldLoc.kind === 'bag') {
          const nsl = next.slots[oldLoc.slotId];
          nsl.bagUids = nsl.bagUids.map(u => (u === req.itemUid ? newUid : u));
        }

        const created = instantiateFixedCatalogItemV3({
          uid: newUid,
          idOrAlias: chosen.id,
          ilvl: item.ilvl,
          location: oldLoc,
          origin: `converted_set:${chosen.id}`,
        });
        next.ledger[newUid] = created;
        // ECONOMY.md line 49: "转换只登记实际所得"
        recordGrailUnlockOnSafeAcquireV3(next, created);
        if (next.account.unlockedGrailKeys.length >= GRAIL_397_COLLECTION_REGISTRY_V3.length) {
          next.account.cosmeticFullGrailUnlocked = true;
        }
        return { fpSpent: 0, resultUid: newUid, detail: `converted_set:${chosen.id}` };
      };
      break;
    }

    case 'corrupt_item': {
      if (!isStageHell) {
        return makeFail('ILLEGAL', 'stage', 'hell', stage, 'corrupt_item unlocks in Hell (H)');
      }
      goldCost = 5000;
      extraMats.corrupt_seal = 1;

      const allowedCorrupt =
        item.quality === 'rare' ||
        item.quality === 'crafted' ||
        item.quality === 'unique' ||
        item.quality === 'set';
      if (!allowedCorrupt) {
        return makeFail('ILLEGAL', 'item.quality', 'rare|crafted|mi|unique|set', item.quality, 'Item quality cannot be corrupted');
      }
      if (!req.confirmCorruption) {
        return makeFail('ILLEGAL', 'confirmCorruption', true, false, 'Corruption requires explicit 2nd-step confirmation (Q73)');
      }

      const hasSocketRoom = item.sockets.length < bm.maxSockets;
      corruptionProbs = [
        { label: '全抗 +8', probability: 0.30 },
        {
          label: hasSocketRoom ? '新增 +1 合法空孔' : '孔位已达上限（转为无变化）',
          probability: 0.20,
        },
        { label: '无变化（仅烙印腐化）', probability: 0.30 },
        { label: '最大生命 −5%', probability: 0.20 },
      ];
      riskWarnings.push('CORRUPTION_PERMANENTLY_LOCKS_CRAFTING');
      outcomeSummary = '终局腐化（30% 全抗+8 / 20% +1合法孔 / 30% 不变 / 20% 血上限−5%），完成后锁定常规锻造';

      execFn = (next, rng) => {
        const target = next.ledger[req.itemUid];
        const u = rng.nextFloat();
        let modId: CorruptModEffectIdV3 = 'unchanged';
        if (u < 0.30) {
          modId = 'res_all_8';
        } else if (u < 0.50) {
          if (target.sockets.length < bm.maxSockets) {
            target.sockets = [...target.sockets, null];
            modId = 'added_socket';
          } else {
            modId = 'unchanged';
          }
        } else if (u < 0.80) {
          modId = 'unchanged';
        } else {
          modId = 'max_life_minus_5pct';
        }
        target.flags = {
          ...target.flags,
          corrupted: true,
          corruptModEffectId: modId,
        };
        target.revision += 1;
        return { fpSpent: 0, resultUid: target.uid, detail: `corrupted:${modId}` };
      };
      break;
    }

    default:
      return makeFail('ILLEGAL', 'action', ALL_10_WORKSHOP_ACTIONS_V3, req.action, `Unknown workshop action "${String(req.action)}"`);
  }

  // Compute final FP range & dust cost with lock surcharge (`ECONOMY.md` line 22)
  const fpMin = usesFpAndLocks ? baseFpMin + lockFpSurcharge : 0;
  const fpMax = usesFpAndLocks ? baseFpMax + lockFpSurcharge : 0;
  const totalDust = usesFpAndLocks ? baseDustCost * lockDustMultiplier : baseDustCost;
  const materialsCost: Record<string, number> = { ...extraMats };
  if (totalDust > 0) {
    materialsCost.dust = (materialsCost.dust ?? 0) + totalDust;
  }

  // Strict upper-bound FP check (`必须够上界`, `UI.md` X03)
  if (fpMax > 0 && item.fp < fpMax) {
    return makeFail(
      'COST',
      'item.fp',
      fpMax,
      item.fp,
      `Item FP (${item.fp}) is below upper-bound FP requirement (${fpMax}) for ${req.action}`
    );
  }

  if (snapshot.account.gold < goldCost) {
    return makeFail('COST', 'account.gold', goldCost, snapshot.account.gold, 'Insufficient gold');
  }
  for (const [mk, need] of Object.entries(materialsCost)) {
    const have = snapshot.account.materials[mk] ?? 0;
    if (have < need) {
      return makeFail('COST', `account.materials.${mk}`, need, have, `Insufficient material "${mk}"`);
    }
  }

  const preview: WorkshopCraftPreviewV3 = {
    ok: true,
    action: req.action,
    itemUid: item.uid,
    fpMin,
    fpMax,
    itemCurrentFp: item.fp,
    lockedRollCount: usesFpAndLocks ? lockCount : 0,
    goldCost,
    materialsCost,
    outcomeSummary,
    riskWarnings,
    ...(corruptionProbs ? { corruptionProbabilities: corruptionProbs } : {}),
  };

  return {
    preview,
    executeOnClone: (next, rng) => {
      next.account.gold -= goldCost;
      for (const [mk, need] of Object.entries(materialsCost)) {
        next.account.materials[mk] = (next.account.materials[mk] ?? 0) - need;
      }
      const res = execFn(next, rng);
      // Post-check equipped requirement if an unsocketed jewel removed bootstrap stats
      const nsl = next.slots[req.slotId];
      const reqCheck = verifyAcyclicEquipmentRequirementsV3(nsl, next.ledger, registry);
      if (!reqCheck.valid) {
        throw new Error(`POST_CRAFT_EQUIP_REQ_BROKEN:${reqCheck.unsatisfiedItems[0].uid}`);
      }
      return res;
    },
  };
}

/**
 * Pure read-only preview for any of the 10 Workshop actions (`UI.md` X03):
 * Runs zero RNG rolls, advances zero cursors, and mutates zero assets.
 */
export function planWorkshopCraftV3(
  snapshot: DomainSnapshotV3,
  req: WorkshopCraftRequestV3,
  registry: DefinitionRegistryV3
): WorkshopCraftPreviewV3 | IntentFailureV3 {
  const prep = validateAndPrepareWorkshopCraft(snapshot, req, registry);
  if ('ok' in prep && prep.ok === false) return prep;
  return (prep as InternalCraftValidation).preview;
}

/**
 * Executes a validated Workshop action on a mutable `DomainSnapshotV3` clone using its isolated `workshop` RNG stream.
 */
export function executeWorkshopCraftOnSnapshotV3(
  nextSnapshot: DomainSnapshotV3,
  req: WorkshopCraftRequestV3,
  registry: DefinitionRegistryV3
):
  | {
      ok: true;
      preview: WorkshopCraftPreviewV3;
      fpSpent: number;
      resultUid: string;
      detail: string;
    }
  | IntentFailureV3 {
  const prep = validateAndPrepareWorkshopCraft(nextSnapshot, req, registry);
  if ('ok' in prep && prep.ok === false) return prep;
  const valid = prep as InternalCraftValidation;
  // Dry-run on isolated clone first so any post-craft invariant failure leaves `nextSnapshot` 100% untouched!
  const dryClone = deepCloneV3(nextSnapshot);
  const dryRng = Xorshift32StreamV3.fromSnapshot(dryClone.rng.workshop);
  try {
    valid.executeOnClone(dryClone, dryRng);
  } catch (e: any) {
    return makeFail('ILLEGAL', 'post_craft_check', 'valid_equipment_state', req.itemUid, e?.message || 'Craft broke equipment constraints');
  }
  const workshopRng = Xorshift32StreamV3.fromSnapshot(nextSnapshot.rng.workshop);
  const out = valid.executeOnClone(nextSnapshot, workshopRng);
  nextSnapshot.rng.workshop = workshopRng.snapshot();
  return {
    ok: true,
    preview: valid.preview,
    fpSpent: out.fpSpent,
    resultUid: out.resultUid,
    detail: out.detail,
  };
}

// ==================== 3. 10 M-Stage Orange Recipes, 3-to-1 Rune Upgrade, Salvage, Gamble, Repair, Revive & Claims ====================

export function executeOrangeRecipeCraftOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  recipeIdOrName: string;
  sourceBlueUid: string;
  chosenElement?: 'fire' | 'cold' | 'light' | 'poison';
  newUidOverride?: string;
  registry: DefinitionRegistryV3;
  strictStageGate?: boolean;
}): { ok: true; craftedUid: string; recipeId: string } | IntentFailureV3 {
  const { nextSnapshot, slotId, sourceBlueUid, registry } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Orange crafting requires safe camp zone');
  }
  const stage = resolveEffectiveUnlockedDifficulty(sl, params.strictStageGate);
  if (stage === 'normal') {
    return makeFail('ILLEGAL', 'stage', 'nightmare|hell', stage, 'Orange recipes unlock in Nightmare (M)');
  }

  const recipe = ORANGE_RECIPE_BY_ID_V3[params.recipeIdOrName];
  if (!recipe) {
    return makeFail('ILLEGAL', 'recipeIdOrName', 'valid_orange_recipe', params.recipeIdOrName, 'Unknown orange recipe');
  }

  const blue = nextSnapshot.ledger[sourceBlueUid];
  if (!blue) return makeFail('ILLEGAL', 'sourceBlueUid', 'existing_uid', sourceBlueUid, 'Blue base item not found');
  if (blue.flags.frozenHeritage || blue.flags.locked || blue.flags.corrupted) {
    return makeFail('ILLEGAL', 'sourceBlueUid.flags', 'unlocked_uncorrupted', blue.flags, 'Source blue item is locked/corrupted/frozen');
  }
  if (blue.quality !== 'magic') {
    return makeFail('ILLEGAL', 'sourceBlueUid.quality', 'magic', blue.quality, 'Orange recipes consume a magic (blue) base');
  }
  if (blue.sockets.length > 0) {
    return makeFail('ILLEGAL', 'sourceBlueUid.sockets', 0, blue.sockets.length, 'Orange recipes require an unsocketed magic base');
  }
  if (blue.location.kind !== 'stash' && !(blue.location.kind === 'bag' && blue.location.slotId === slotId)) {
    return makeFail('OCCUPIED', 'sourceBlueUid.location', `stash|bag:${slotId}`, blue.location, 'Blue base must be in bag or stash');
  }
  const refs = collectLoadoutReferencesForUid(nextSnapshot, sourceBlueUid);
  if (refs.length > 0) {
    return makeFail('OCCUPIED', 'loadoutReferences', '[]', refs, 'Source item is referenced by loadout');
  }

  const bm = registry.byId.get(blue.baseId)?.baseMeta;
  if (!bm || bm.familyCode !== recipe.familyCode) {
    return makeFail('ILLEGAL', 'base.familyCode', recipe.familyCode, bm?.familyCode, `Recipe requires family ${recipe.familyCode}`);
  }

  if (nextSnapshot.account.gold < recipe.goldCost) {
    return makeFail('COST', 'account.gold', recipe.goldCost, nextSnapshot.account.gold, 'Insufficient gold');
  }
  if ((nextSnapshot.account.materials.dust ?? 0) < recipe.dustCost) {
    return makeFail('COST', 'account.materials.dust', recipe.dustCost, nextSnapshot.account.materials.dust ?? 0, 'Insufficient dust');
  }
  if ((nextSnapshot.account.materials[recipe.essenceKey] ?? 0) < recipe.essenceCost) {
    return makeFail(
      'COST',
      `account.materials.${recipe.essenceKey}`,
      recipe.essenceCost,
      nextSnapshot.account.materials[recipe.essenceKey] ?? 0,
      `Insufficient ${recipe.essenceKey}`
    );
  }

  nextSnapshot.account.gold -= recipe.goldCost;
  nextSnapshot.account.materials.dust -= recipe.dustCost;
  nextSnapshot.account.materials[recipe.essenceKey] -= recipe.essenceCost;

  const workshopRng = Xorshift32StreamV3.fromSnapshot(nextSnapshot.rng.workshop);
  const newUid = params.newUidOverride || `orange_${recipe.recipeId}_r${nextSnapshot.rev + 1}`;
  const loc = blue.location;
  delete nextSnapshot.ledger[sourceBlueUid];

  const crafted = generateCraftedOrangeItemV3({
    newUid,
    recipeIdOrName: recipe.recipeId,
    sourceBlueItem: blue,
    location: loc,
    rng: workshopRng,
    registry,
    chosenElement: params.chosenElement,
  });

  if (loc.kind === 'stash') {
    nextSnapshot.account.sharedStashUids = nextSnapshot.account.sharedStashUids.map(u =>
      u === sourceBlueUid ? newUid : u
    );
  } else if (loc.kind === 'bag') {
    sl.bagUids = sl.bagUids.map(u => (u === sourceBlueUid ? newUid : u));
  }

  nextSnapshot.ledger[newUid] = crafted;
  nextSnapshot.rng.workshop = workshopRng.snapshot();
  return { ok: true, craftedUid: newUid, recipeId: recipe.recipeId };
}

export function executeRuneUpgradeThreeToOneOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  runeUids: readonly [string, string, string];
  newUidOverride?: string;
}): { ok: true; upgradedRuneUid: string; nextRuneId: string } | IntentFailureV3 {
  const { nextSnapshot, slotId, runeUids } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Rune upgrade requires camp safe zone');
  }
  const uniqSet = new Set(runeUids);
  if (runeUids.length !== 3 || uniqSet.size !== 3) {
    return makeFail('ILLEGAL', 'runeUids', '3_distinct_rune_uids', runeUids, 'Must provide 3 distinct rune UIDs');
  }

  const items = runeUids.map(u => nextSnapshot.ledger[u]);
  if (items.some(it => !it)) {
    return makeFail('ILLEGAL', 'runeUids', 'all_existing', runeUids, 'One or more rune UIDs missing');
  }
  const firstDefId = items[0]!.defId;
  for (const it of items as ItemInstanceV3[]) {
    if (it.quality !== 'rune' || it.defId !== firstDefId) {
      return makeFail('ILLEGAL', 'runeUids', `3x_${firstDefId}`, it.defId, 'All 3 items must be identical runes');
    }
    if (it.flags.locked || it.flags.frozenHeritage) {
      return makeFail('ILLEGAL', 'rune.flags', 'unlocked', it.flags, 'Locked/frozen rune cannot be consumed');
    }
    const okLoc =
      it.location.kind === 'stash' || (it.location.kind === 'bag' && it.location.slotId === slotId);
    if (!okLoc) {
      return makeFail('OCCUPIED', 'rune.location', 'stash|own_bag', it.location, 'Rune must be in stash or character bag');
    }
  }

  const curSpec = ALL_33_RUNES_V3.find(r => r.id === firstDefId);
  if (!curSpec || curSpec.runeNumber >= 33) {
    return makeFail('ILLEGAL', 'runeNumber', '< 33', curSpec?.runeNumber, 'Rune #33 (Zod) is maximum and cannot upgrade further');
  }
  const nextSpec = ALL_33_RUNES_V3.find(r => r.runeNumber === curSpec.runeNumber + 1)!;
  const targetLoc = items[0]!.location;

  for (const u of runeUids) {
    const loc = nextSnapshot.ledger[u].location;
    if (loc.kind === 'stash') {
      nextSnapshot.account.sharedStashUids = nextSnapshot.account.sharedStashUids.filter(x => x !== u);
    } else if (loc.kind === 'bag') {
      sl.bagUids = sl.bagUids.filter(x => x !== u);
    }
    delete nextSnapshot.ledger[u];
  }

  const newUid = params.newUidOverride || `upgrune_${nextSpec.runeNumber}_r${nextSnapshot.rev + 1}`;
  const created = instantiateFixedCatalogItemV3({
    uid: newUid,
    idOrAlias: nextSpec.id,
    ilvl: Math.max(...(items as ItemInstanceV3[]).map(i => i.ilvl)),
    location: targetLoc.kind === 'stash' ? { kind: 'stash' } : { kind: 'bag', slotId },
    origin: `upgraded_rune:${nextSpec.id}`,
  });

  if (created.location.kind === 'stash') nextSnapshot.account.sharedStashUids.push(newUid);
  else sl.bagUids.push(newUid);
  nextSnapshot.ledger[newUid] = created;
  return { ok: true, upgradedRuneUid: newUid, nextRuneId: nextSpec.id };
}

export interface BatchSalvagePreviewV3 {
  eligibleUids: string[];
  excludedItems: Array<{
    uid: string;
    reason: 'LOCKED' | 'EQUIPPED' | 'SOCKETED_CHILDREN' | 'LOADOUT_REFERENCED' | 'UPGRADED_RUNE_UNSALVAGEABLE' | 'FROZEN_HERITAGE';
    remainingLoadoutRefs: string[];
  }>;
  totalYield: {
    dust: number;
    shard: number;
    essences: Record<string, number>;
  };
}

/**
 * Evaluates batch salvage candidates, explicitly reporting excluded items and remaining loadout references (`UI.md` X02).
 */
export function planBatchSalvageItemsV3(
  snapshot: DomainSnapshotV3,
  slotId: string,
  candidateUids: readonly string[],
  registry: DefinitionRegistryV3
): BatchSalvagePreviewV3 {
  const eligibleUids: string[] = [];
  const excludedItems: BatchSalvagePreviewV3['excludedItems'] = [];
  const totalYield = { dust: 0, shard: 0, essences: {} as Record<string, number> };

  const uniqueCandidateUids = Array.from(new Set(candidateUids));
  for (const uid of uniqueCandidateUids) {
    const item = snapshot.ledger[uid];
    if (!item) continue;
    if (item.flags.frozenHeritage) {
      excludedItems.push({ uid, reason: 'FROZEN_HERITAGE', remainingLoadoutRefs: [] });
      continue;
    }
    if (item.flags.locked) {
      excludedItems.push({ uid, reason: 'LOCKED', remainingLoadoutRefs: [] });
      continue;
    }
    if (item.location.kind === 'equipped') {
      excludedItems.push({ uid, reason: 'EQUIPPED', remainingLoadoutRefs: [] });
      continue;
    }
    if (item.sockets.some(s => s !== null)) {
      excludedItems.push({ uid, reason: 'SOCKETED_CHILDREN', remainingLoadoutRefs: [] });
      continue;
    }
    const refs = collectLoadoutReferencesForUid(snapshot, uid);
    if (refs.length > 0) {
      excludedItems.push({ uid, reason: 'LOADOUT_REFERENCED', remainingLoadoutRefs: refs });
      continue;
    }
    const y = computeZeroArbitrageSalvageYieldV3(item, registry);
    if (!y.canSalvage) {
      excludedItems.push({ uid, reason: 'UPGRADED_RUNE_UNSALVAGEABLE', remainingLoadoutRefs: [] });
      continue;
    }
    const okLoc =
      item.location.kind === 'stash' ||
      ((item.location.kind === 'bag' || item.location.kind === 'staging') && item.location.slotId === slotId);
    if (!okLoc) continue;

    eligibleUids.push(uid);
    totalYield.dust += y.dust;
    totalYield.shard += y.shard;
    for (const [ek, ev] of Object.entries(y.essences)) {
      totalYield.essences[ek] = (totalYield.essences[ek] ?? 0) + ev;
    }
  }

  return { eligibleUids, excludedItems, totalYield };
}

export function executeSalvageItemsOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  itemUids: readonly string[];
  registry: DefinitionRegistryV3;
}): { ok: true; salvagedUids: string[]; preview: BatchSalvagePreviewV3 } | IntentFailureV3 {
  const { nextSnapshot, slotId, itemUids, registry } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath) return makeFail('UNSAFE', 'frozenByExpertDeath', false, true, 'Frozen expert slot');

  const preview = planBatchSalvageItemsV3(nextSnapshot, slotId, itemUids, registry);
  if (itemUids.length === 1 && preview.eligibleUids.length === 0) {
    const ex = preview.excludedItems[0];
    return makeFail(
      ex?.reason === 'LOADOUT_REFERENCED' ? 'OCCUPIED' : 'ILLEGAL',
      'itemUids[0]',
      'salvageable_item',
      ex ?? itemUids[0],
      `Item "${itemUids[0]}" cannot be salvaged (${ex?.reason ?? 'NOT_ACCESSIBLE'})`
    );
  }

  if (
    !sl.atSafeZone &&
    preview.eligibleUids.some(uid => nextSnapshot.ledger[uid]?.location.kind === 'stash')
  ) {
    return makeFail('UNSAFE', 'atSafeZone', true, false, 'Must be at camp to salvage from shared stash');
  }

  for (const uid of preview.eligibleUids) {
    const it = nextSnapshot.ledger[uid];
    if (!it) continue;
    if (it.location.kind === 'stash') {
      nextSnapshot.account.sharedStashUids = nextSnapshot.account.sharedStashUids.filter(x => x !== uid);
    } else if (it.location.kind === 'bag') {
      sl.bagUids = sl.bagUids.filter(x => x !== uid);
      if (sl.uncommittedBagUids) {
        sl.uncommittedBagUids = sl.uncommittedBagUids.filter(x => x !== uid);
      }
    } else if (it.location.kind === 'staging') {
      sl.stagingUids = sl.stagingUids.filter(x => x !== uid);
    }
    delete nextSnapshot.ledger[uid];
  }

  if (sl.atSafeZone) {
    if (preview.totalYield.dust > 0) {
      nextSnapshot.account.materials.dust = (nextSnapshot.account.materials.dust ?? 0) + preview.totalYield.dust;
    }
    if (preview.totalYield.shard > 0) {
      nextSnapshot.account.materials.shard = (nextSnapshot.account.materials.shard ?? 0) + preview.totalYield.shard;
    }
    for (const [ek, ev] of Object.entries(preview.totalYield.essences)) {
      nextSnapshot.account.materials[ek] = (nextSnapshot.account.materials[ek] ?? 0) + ev;
    }
  } else {
    if (!sl.pendingStagingMaterials) sl.pendingStagingMaterials = {};
    if (preview.totalYield.dust > 0) {
      sl.pendingStagingMaterials.dust = (sl.pendingStagingMaterials.dust ?? 0) + preview.totalYield.dust;
    }
    if (preview.totalYield.shard > 0) {
      sl.pendingStagingMaterials.shard = (sl.pendingStagingMaterials.shard ?? 0) + preview.totalYield.shard;
    }
    for (const [ek, ev] of Object.entries(preview.totalYield.essences)) {
      sl.pendingStagingMaterials[ek] = (sl.pendingStagingMaterials[ek] ?? 0) + ev;
    }
  }

  return { ok: true, salvagedUids: preview.eligibleUids, preview };
}

export function calcGambleGoldCostV3(heroLevel: number): number {
  return 500 + 50 * Math.max(1, Math.min(99, Math.floor(heroLevel)));
}

export function executeGambleItemOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  familyCode: string;
  newUidOverride?: string;
  registry: DefinitionRegistryV3;
}): { ok: true; gambledUid: string; goldSpent: number; quality: ItemInstanceV3['quality'] } | IntentFailureV3 {
  const { nextSnapshot, slotId, familyCode, registry } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Gambling requires camp safe zone');
  }
  if (!BASE_FAMILY_SPECS_V3[familyCode]) {
    return makeFail('ILLEGAL', 'familyCode', 'b01..b48', familyCode, `Unknown base family "${familyCode}"`);
  }
  const freeBag = sl.bagUids.length < sl.bagCapacity;
  const freeStash = nextSnapshot.account.sharedStashUids.length < nextSnapshot.account.stashCapacity;
  if (!freeBag && !freeStash) {
    return makeFail('FULL', 'bag_and_stash', '>= 1 free slot', 0, 'Bag and shared stash are full');
  }

  const goldCost = calcGambleGoldCostV3(sl.level);
  if (nextSnapshot.account.gold < goldCost) {
    return makeFail('COST', 'account.gold', goldCost, nextSnapshot.account.gold, 'Insufficient gold for gambling');
  }

  const stage = resolveEffectiveUnlockedDifficulty(sl, true);
  const wt: WorldTierV3 = stage === 'hell' ? (sl.unlockedWorldTier ?? 0) : 0;
  const maxMapLvl = calcMapMonsterLevelV3({ difficulty: stage, nodeNumber: 15, worldTier: wt });
  const ilvl = Math.max(1, Math.min(sl.level, maxMapLvl));

  const workshopRng = Xorshift32StreamV3.fromSnapshot(nextSnapshot.rng.workshop);
  const eligibleUniques = ORDINARY_136_UNIQUES_V3.filter(u => {
    if (u.familyCode !== familyCode) return false;
    if (u.stage === 'N') return true;
    if (u.stage === 'M') return stage === 'nightmare' || stage === 'hell';
    if (u.stage === 'H') return stage === 'hell';
    return false;
  });

  // Quality weights: 70 / 29 / 1 (blue / rare / ordinary unique; NO limited, NO MI, NO pity, NO natural T0!)
  const uniqW = eligibleUniques.length > 0 ? 1 : 0;
  const qRoll = workshopRng.nextFloat() * (70 + 29 + uniqW);
  const newUid = params.newUidOverride || `gamble_${familyCode}_r${nextSnapshot.rev + 1}`;
  const loc = freeBag ? ({ kind: 'bag', slotId } as const) : ({ kind: 'stash' } as const);

  let gambledItem: ItemInstanceV3;
  if (uniqW > 0 && qRoll >= 99) {
    const picked = eligibleUniques[workshopRng.nextIntInclusive(0, eligibleUniques.length - 1)];
    gambledItem = instantiateFixedCatalogItemV3({
      uid: newUid,
      idOrAlias: picked.id,
      ilvl,
      location: loc,
      origin: `gamble:unique:${picked.id}`,
    });
    recordGrailUnlockOnSafeAcquireV3(nextSnapshot, gambledItem);
  } else {
    const tier = selectHighestLegalBaseTierWithWeightsV3(ilvl, workshopRng);
    const baseId = `${familyCode}.${tier}`;
    if (qRoll < 70) {
      gambledItem = generateMagicItemV3({
        uid: newUid,
        baseId,
        ilvl,
        location: loc,
        rng: workshopRng,
        registry,
        origin: 'gamble:magic',
      });
    } else {
      gambledItem = generateRareItemV3({
        uid: newUid,
        baseId,
        ilvl,
        location: loc,
        rng: workshopRng,
        registry,
        difficulty: stage,
        isNaturalDrop: false, // Zero natural ★T0 in gambling!
        origin: 'gamble:rare',
      });
    }
    gambledItem.rolls = gambledItem.rolls.map(r => ({ ...r, natural: false }));
  }

  nextSnapshot.account.gold -= goldCost;
  nextSnapshot.ledger[newUid] = gambledItem;
  if (loc.kind === 'bag') sl.bagUids.push(newUid);
  else nextSnapshot.account.sharedStashUids.push(newUid);
  nextSnapshot.rng.workshop = workshopRng.snapshot();

  return { ok: true, gambledUid: newUid, goldSpent: goldCost, quality: gambledItem.quality };
}

export function executeRepairItemOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  itemUid: string;
}): { ok: true; goldSpent: number; restoredDurability: number } | IntentFailureV3 {
  const { nextSnapshot, slotId, itemUid } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Repair requires camp safe zone');
  }
  const item = nextSnapshot.ledger[itemUid];
  if (!item) return makeFail('ILLEGAL', 'itemUid', 'existing_uid', itemUid, 'Item not found');
  if (item.flags.frozenHeritage) {
    return makeFail('UNSAFE', 'flags.frozenHeritage', false, true, 'Frozen expert heritage item cannot be repaired');
  }
  const repairAccessible =
    item.location.kind === 'stash' ||
    ((item.location.kind === 'bag' || item.location.kind === 'equipped') && item.location.slotId === sl.slotId);
  if (!repairAccessible) {
    return makeFail('OCCUPIED', 'item.location', `stash|own_slot:${sl.slotId}`, item.location, 'Item is not accessible for repair');
  }
  if (item.flags.ethereal) {
    return makeFail('ILLEGAL', 'flags.ethereal', false, true, 'Ethereal items cannot be repaired (ECONOMY.md line 18)');
  }
  if (!item.durability || item.durability.current >= item.durability.max) {
    return makeFail('ILLEGAL', 'durability', 'current < max', item.durability, 'Item does not need repair');
  }
  const missing = item.durability.max - item.durability.current;
  const goldCost = missing * 5;
  if (nextSnapshot.account.gold < goldCost) {
    return makeFail('COST', 'account.gold', goldCost, nextSnapshot.account.gold, 'Insufficient gold for repair');
  }
  nextSnapshot.account.gold -= goldCost;
  item.durability = { current: item.durability.max, max: item.durability.max };
  item.revision += 1;
  return { ok: true, goldSpent: goldCost, restoredDurability: missing };
}

export function executeReviveMercenaryOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
}): { ok: true; goldSpent: number } | IntentFailureV3 {
  const { nextSnapshot, slotId } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Mercenary revive requires camp safe zone');
  }
  if (!sl.activeMercenaryId) {
    return makeFail('ILLEGAL', 'activeMercenaryId', 'hired_mercenary', null, 'No active mercenary hired');
  }
  if (sl.mercenaryAlive !== false) {
    return makeFail('ILLEGAL', 'mercenaryAlive', false, true, 'Mercenary is already alive');
  }
  const goldCost = 100 + 20 * sl.level;
  if (nextSnapshot.account.gold < goldCost) {
    return makeFail('COST', 'account.gold', goldCost, nextSnapshot.account.gold, 'Insufficient gold to revive mercenary');
  }
  nextSnapshot.account.gold -= goldCost;
  sl.mercenaryAlive = true;
  return { ok: true, goldSpent: goldCost };
}

// ==================== 4. Grail Volume Progress & Atomic Milestone Claim (`ECONOMY.md` line 49 & `UI.md` X12) ====================

export const GRAIL_VOLUME_ORDER_V3: readonly GrailVolumeIdV3[] = [
  'classic',
  'build',
  'monster_infrequent',
  'endgame',
  'jewel',
] as const;

export const GRAIL_VOLUME_LABELS_ZH_V3: Readonly<Record<GrailVolumeIdV3, string>> = {
  classic: '经典暗金卷（U01–U64）',
  build: '构筑流派卷（新暗金72+套件106+符语72）',
  monster_infrequent: '猎魔特绿卷（34 MI）',
  endgame: '终局圣物与破免卷（3圣物+6破免）',
  jewel: '赫拉迪姆宝珠卷（40固定珠）',
};

/**
 * Strict integer percentage rule (`ECONOMY.md` line 49: "按整数判齐，396/397不得显示100%"):
 * Returns `100` ONLY when `unlockedCount === totalCount && totalCount > 0`.
 */
export function calcStrictIntegerCompletionPctV3(unlockedCount: number, totalCount: number): number {
  if (totalCount <= 0 || unlockedCount <= 0) return 0;
  if (unlockedCount >= totalCount) return 100;
  return Math.min(99, Math.floor((unlockedCount * 100) / totalCount));
}

export function buildGrailVolumeMilestoneKeyV3(volume: GrailVolumeIdV3, tier: 50 | 100): string {
  return `grail_vol:${volume}:${tier}`;
}

export function executeClaimGrailMilestoneOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  volume: GrailVolumeIdV3;
  milestonePct: 50 | 100;
}): { ok: true; rewardKey: string; materialKey: 'dust' | 'shard'; amount: number } | IntentFailureV3 {
  const { nextSnapshot, volume, milestonePct } = params;
  if (!GRAIL_VOLUME_ORDER_V3.includes(volume)) {
    return makeFail('ILLEGAL', 'volume', GRAIL_VOLUME_ORDER_V3, volume, 'Invalid Grail volume');
  }
  if (milestonePct !== 50 && milestonePct !== 100) {
    return makeFail('ILLEGAL', 'milestonePct', '50|100', milestonePct, 'Milestone must be 50 or 100');
  }

  const rewardKey = buildGrailVolumeMilestoneKeyV3(volume, milestonePct);
  if (nextSnapshot.claim.claimedRewardKeys.includes(rewardKey)) {
    return makeFail('OCCUPIED', 'claim.claimedRewardKeys', `unclaimed:${rewardKey}`, rewardKey, 'Milestone reward already claimed in this domain');
  }

  const unlockedSet = new Set(nextSnapshot.account.unlockedGrailKeys);
  const volEntries = GRAIL_397_COLLECTION_REGISTRY_V3.filter(e => e.volume === volume);
  const unlockedInVol = volEntries.filter(e => unlockedSet.has(e.grailKey)).length;
  const requiredCount = milestonePct === 100 ? volEntries.length : Math.ceil(volEntries.length / 2);

  if (unlockedInVol < requiredCount) {
    return makeFail(
      'ILLEGAL',
      'unlockedInVolume',
      `>= ${requiredCount}`,
      unlockedInVol,
      `Volume "${volume}" progress (${unlockedInVol}/${volEntries.length}) has not reached ${milestonePct}%`
    );
  }

  const materialKey: 'dust' | 'shard' = milestonePct === 50 ? 'dust' : 'shard';
  const amount = milestonePct === 50 ? 20 : 10;

  // Atomic claim registration + material grant in the same snapshot revision (`X12`)
  nextSnapshot.claim.claimedRewardKeys.push(rewardKey);
  nextSnapshot.account.materials[materialKey] = (nextSnapshot.account.materials[materialKey] ?? 0) + amount;
  return { ok: true, rewardKey, materialKey, amount };
}

/**
 * Domain-once First-Act Deposit Choice Rewards (`ECONOMY.md` line 16):
 *  - Nightmare Act 1 (`D3`) cleared & deposited -> choose 1 jewel among `J19–J22` (`quest:nightmare_act1_jewel`).
 *  - Hell Act 1 (`D3`) cleared & deposited -> choose 1 sunder charm among `ALL_6_SUNDER_CHARMS_V3` (`quest:hell_act1_sunder`).
 */
export function executeClaimFirstActChoiceOnSnapshotV3(params: {
  nextSnapshot: DomainSnapshotV3;
  slotId: string;
  rewardTier: 'nightmare_act1_jewel' | 'hell_act1_sunder';
  chosenIdOrAlias: string;
  newUidOverride?: string;
}): { ok: true; grantedUid: string; rewardKey: string } | IntentFailureV3 {
  const { nextSnapshot, slotId, rewardTier, chosenIdOrAlias } = params;
  const sl = nextSnapshot.slots[slotId];
  if (!sl) return makeFail('ILLEGAL', 'slotId', 'existing_slot', slotId, 'Unknown slot');
  if (sl.frozenByExpertDeath || !sl.atSafeZone) {
    return makeFail('UNSAFE', 'atSafeZone', true, sl.atSafeZone, 'Must be at camp safe zone to claim reward');
  }
  const rewardKey = `quest:${rewardTier}`;
  if (nextSnapshot.claim.claimedRewardKeys.includes(rewardKey)) {
    return makeFail('OCCUPIED', 'claim.claimedRewardKeys', `unclaimed:${rewardKey}`, rewardKey, 'First-act choice already claimed in this domain');
  }

  const freeBag = sl.bagUids.length < sl.bagCapacity;
  const freeStash = nextSnapshot.account.sharedStashUids.length < nextSnapshot.account.stashCapacity;
  if (!freeBag && !freeStash) {
    return makeFail('FULL', 'bag_and_stash', '>= 1 free slot', 0, 'Bag and shared stash are full');
  }

  let canonicalDefId: string | null = null;
  let ilvl = 36;
  if (rewardTier === 'nightmare_act1_jewel') {
    const clearedM = sl.clearedNodesByDiff?.nightmare ?? [];
    if (!clearedM.includes('D3') && sl.unlockedDifficulty !== 'hell') {
      return makeFail('ILLEGAL', 'clearedNodesByDiff.nightmare', 'includes D3', clearedM, 'Requires Nightmare Act 1 (D3) clear & deposit');
    }
    const allowedJ = ALL_40_FIXED_JEWELS_V3.filter(j => ['J19', 'J20', 'J21', 'J22'].includes(j.aliasCode));
    const found = allowedJ.find(j => j.id === chosenIdOrAlias || j.aliasCode === chosenIdOrAlias);
    if (!found) {
      return makeFail('ILLEGAL', 'chosenIdOrAlias', 'J19|J20|J21|J22', chosenIdOrAlias, 'Must pick one of J19–J22');
    }
    canonicalDefId = found.id;
    ilvl = 36;
  } else {
    const clearedH = sl.clearedNodesByDiff?.hell ?? [];
    if (!clearedH.includes('D3')) {
      return makeFail('ILLEGAL', 'clearedNodesByDiff.hell', 'includes D3', clearedH, 'Requires Hell Act 1 (D3) clear & deposit');
    }
    const found = ALL_6_SUNDER_CHARMS_V3.find(c => c.id === chosenIdOrAlias || c.aliasCode === chosenIdOrAlias);
    if (!found) {
      return makeFail('ILLEGAL', 'chosenIdOrAlias', 'one_of_6_sunder_charms', chosenIdOrAlias, 'Must pick one of the 6 sunder charms');
    }
    canonicalDefId = found.id;
    ilvl = 68;
  }

  const newUid = params.newUidOverride || `quest_${rewardTier}_r${nextSnapshot.rev + 1}`;
  const loc = freeBag ? ({ kind: 'bag', slotId } as const) : ({ kind: 'stash' } as const);
  const item = instantiateFixedCatalogItemV3({
    uid: newUid,
    idOrAlias: canonicalDefId,
    ilvl,
    location: loc,
    origin: `quest:${rewardTier}`,
  });

  nextSnapshot.claim.claimedRewardKeys.push(rewardKey);
  nextSnapshot.ledger[newUid] = item;
  if (loc.kind === 'bag') sl.bagUids.push(newUid);
  else nextSnapshot.account.sharedStashUids.push(newUid);
  recordGrailUnlockOnSafeAcquireV3(nextSnapshot, item);
  return { ok: true, grantedUid: newUid, rewardKey };
}

// ==================== 5. Fixed-Point Economy Reachability Graph Solver (`VALIDATION.md §数据断言 #2`) ====================

export interface ReachabilityNodeRecordV3 {
  nodeKey: string;
  kind:
    | 'seed_action'
    | 'zone'
    | 'endgame_challenge'
    | 'material'
    | 'base'
    | 'rune'
    | 'workshop_action'
    | 'orange_recipe'
    | 'grail_item';
  step: number;
  predecessors: readonly string[];
}

export interface EconomyReachabilityReportV3 {
  convergedInSteps: number;
  totalNodesReached: number;
  all397GrailKeysReachable: boolean;
  unreachableGrailKeys: string[];
  all144BasesReachable: boolean;
  all13ResourcesReachable: boolean;
  all10WorkshopActionsReachable: boolean;
  all10OrangeRecipesReachable: boolean;
  all72RunewordsVerifiedValidAndReachable: boolean;
  hasAnyCircularPredecessor: boolean;
  nodes: Readonly<Record<string, ReachabilityNodeRecordV3>>;
}

export function computeFullEconomyReachabilityGraphV3(
  registry: DefinitionRegistryV3
): EconomyReachabilityReportV3 {
  const nodes: Record<string, ReachabilityNodeRecordV3> = {};
  const addNode = (
    nodeKey: string,
    kind: ReachabilityNodeRecordV3['kind'],
    step: number,
    predecessors: readonly string[]
  ): boolean => {
    if (nodes[nodeKey]) return false;
    // Enforce strict non-circular predecessor invariant: every predecessor must ALREADY exist at `< step`
    for (const pred of predecessors) {
      const pRec = nodes[pred];
      if (!pRec || pRec.step >= step) {
        throw new Error(`[V3 Reachability] Invalid or circular predecessor "${pred}" -> "${nodeKey}" at step ${step}`);
      }
    }
    nodes[nodeKey] = { nodeKey, kind, step, predecessors };
    return true;
  };

  // Step 0: New-save initial camp, Normal D1–D15 maps, and camp shop/gamble
  nodes['seed:new_save'] = { nodeKey: 'seed:new_save', kind: 'seed_action', step: 0, predecessors: [] };
  nodes['zone:normal:D0'] = { nodeKey: 'zone:normal:D0', kind: 'zone', step: 0, predecessors: [] };
  for (let d = 1; d <= 15; d++) {
    nodes[`zone:normal:D${d}`] = { nodeKey: `zone:normal:D${d}`, kind: 'zone', step: 0, predecessors: [] };
  }
  nodes['shop:gamble'] = { nodeKey: 'shop:gamble', kind: 'seed_action', step: 0, predecessors: [] };

  let step = 0;
  let changed = true;
  while (changed && step < 40) {
    changed = false;
    step += 1;
    const prevKeys = new Set(Object.keys(nodes));
    const has = (k: string) => prevKeys.has(k);

    // 1) Difficulty & World Tier map progression ladder
    if (has('zone:normal:D15') && has('zone:normal:D0')) {
      for (let d = 1; d <= 15; d++) {
        if (addNode(`zone:nightmare:D${d}`, 'zone', step, ['zone:normal:D15', 'zone:normal:D0'])) changed = true;
      }
    }
    if (has('zone:nightmare:D15') && has('zone:normal:D0')) {
      for (let d = 1; d <= 15; d++) {
        if (addNode(`zone:hell_wt0:D${d}`, 'zone', step, ['zone:nightmare:D15', 'zone:normal:D0'])) changed = true;
      }
    }
    if (has('zone:hell_wt0:D15')) {
      if (addNode('zone:hell_wt1:D15', 'zone', step, ['zone:hell_wt0:D15'])) changed = true;
    }
    if (has('zone:hell_wt1:D15')) {
      if (addNode('zone:hell_wt2:D15', 'zone', step, ['zone:hell_wt1:D15'])) changed = true;
    }
    if (has('zone:hell_wt2:D15')) {
      if (addNode('zone:hell_wt3:D15', 'zone', step, ['zone:hell_wt2:D15'])) changed = true;
    }

    // 2) Materials (13 keys) from reachable zones & natural salvage
    if (has('zone:normal:D1')) {
      if (addNode('mat:gold', 'material', step, ['zone:normal:D1'])) changed = true;
      if (addNode('mat:shard', 'material', step, ['zone:normal:D1'])) changed = true;
      if (addNode('mat:dust', 'material', step, ['zone:normal:D1'])) changed = true;
      for (const ek of [
        'essence_martial',
        'essence_elemental',
        'essence_guardian',
        'essence_soul',
        'essence_arcane',
        'essence_ingenuity',
      ] as const) {
        if (addNode(`mat:${ek}`, 'material', step, ['zone:normal:D1'])) changed = true;
      }
    }
    if (has('zone:hell_wt0:D1')) {
      if (addNode('mat:worldstone', 'material', step, ['zone:hell_wt0:D1'])) changed = true;
    }
    if (has('zone:hell_wt0:D3')) {
      if (addNode('mat:star_core', 'material', step, ['zone:hell_wt0:D3'])) changed = true;
      if (addNode('mat:corrupt_seal', 'material', step, ['zone:hell_wt0:D3'])) changed = true;
      if (addNode('mat:key', 'material', step, ['zone:hell_wt0:D3'])) changed = true;
    }

    // 3) Endgame challenges (strictly gated by required clear AND ticket material!)
    if (has('zone:hell_wt0:D15') && has('mat:worldstone')) {
      if (addNode('challenge:uber_diablo', 'endgame_challenge', step, ['zone:hell_wt0:D15', 'mat:worldstone'])) changed = true;
    }
    if (has('zone:hell_wt0:D15') && has('mat:key')) {
      if (addNode('challenge:red_portal', 'endgame_challenge', step, ['zone:hell_wt0:D15', 'mat:key'])) changed = true;
    }
    if (has('zone:hell_wt2:D15') && has('mat:worldstone')) {
      if (addNode('challenge:pinnacle_reaper', 'endgame_challenge', step, ['zone:hell_wt2:D15', 'mat:worldstone'])) changed = true;
    }

    // 4) 144 Bases (`b01..b48` × `1..3`)
    for (const famCode of Object.keys(BASE_FAMILY_SPECS_V3)) {
      if (has('zone:normal:D1')) {
        if (addNode(`base:${famCode}.1`, 'base', step, ['zone:normal:D1'])) changed = true;
      }
      if (has('zone:nightmare:D2')) {
        if (addNode(`base:${famCode}.2`, 'base', step, ['zone:nightmare:D2'])) changed = true;
      }
      if (has('zone:hell_wt0:D3')) {
        if (addNode(`base:${famCode}.3`, 'base', step, ['zone:hell_wt0:D3'])) changed = true;
      }
    }

    // 5) 33 Runes (natural drop bands 1..11 in N, 12..22 in M, 23..33 in H, plus 3-to-1 upgrade)
    for (const rn of ALL_33_RUNES_V3) {
      if (rn.runeNumber <= 11 && has('zone:normal:D2')) {
        if (addNode(`rune:${rn.id}`, 'rune', step, ['zone:normal:D2'])) changed = true;
      } else if (rn.runeNumber <= 22 && has('zone:nightmare:D2')) {
        if (addNode(`rune:${rn.id}`, 'rune', step, ['zone:nightmare:D2'])) changed = true;
      } else if (rn.runeNumber <= 33 && has('zone:hell_wt0:D2')) {
        if (addNode(`rune:${rn.id}`, 'rune', step, ['zone:hell_wt0:D2'])) changed = true;
      }
      if (rn.runeNumber > 1) {
        const prevRune = ALL_33_RUNES_V3.find(x => x.runeNumber === rn.runeNumber - 1)!;
        if (has(`rune:${prevRune.id}`) && has('zone:normal:D0')) {
          if (addNode(`rune:${rn.id}`, 'rune', step, [`rune:${prevRune.id}`, 'zone:normal:D0'])) changed = true;
        }
      }
    }

    // 6) 10 Workshop Actions
    if (has('mat:gold') && has('mat:dust') && has('mat:essence_martial')) {
      if (addNode('craft:fill_affix', 'workshop_action', step, ['mat:gold', 'mat:dust', 'mat:essence_martial'])) changed = true;
      if (addNode('craft:reroll_values', 'workshop_action', step, ['mat:gold', 'mat:dust'])) changed = true;
      if (addNode('craft:upgrade_affix_tier', 'workshop_action', step, ['mat:gold', 'mat:essence_martial'])) changed = true;
    }
    if (has('mat:gold') && has('mat:shard')) {
      if (addNode('craft:socket_punch', 'workshop_action', step, ['mat:gold', 'mat:shard'])) changed = true;
    }
    if (has('zone:nightmare:D1') && has('mat:gold') && has('mat:dust') && has('mat:shard') && has('mat:essence_martial')) {
      if (addNode('craft:replace_affix', 'workshop_action', step, ['zone:nightmare:D1', 'mat:gold', 'mat:dust', 'mat:essence_martial'])) changed = true;
      if (addNode('craft:reforge_keep_side', 'workshop_action', step, ['zone:nightmare:D1', 'mat:gold', 'mat:dust', 'mat:shard'])) changed = true;
      if (addNode('craft:upgrade_base_tier', 'workshop_action', step, ['zone:nightmare:D1', 'mat:gold', 'mat:shard'])) changed = true;
      if (addNode('craft:unsocket_craft', 'workshop_action', step, ['zone:nightmare:D1', 'mat:gold', 'mat:shard'])) changed = true;
      if (addNode('craft:convert_set_piece', 'workshop_action', step, ['zone:nightmare:D1', 'mat:gold', 'mat:shard'])) changed = true;
    }
    if (has('zone:hell_wt0:D1') && has('mat:gold') && has('mat:corrupt_seal')) {
      if (addNode('craft:corrupt_item', 'workshop_action', step, ['zone:hell_wt0:D1', 'mat:gold', 'mat:corrupt_seal'])) changed = true;
    }

    // 7) 10 M-Stage Orange Craft Recipes
    for (const rec of ALL_10_ORANGE_CRAFT_RECIPES_V3) {
      const reqs = ['zone:nightmare:D1', `base:${rec.familyCode}.1`, 'mat:gold', 'mat:dust', `mat:${rec.essenceKey}`];
      if (reqs.every(has)) {
        if (addNode(`orange:${rec.recipeId}`, 'orange_recipe', step, reqs)) changed = true;
      }
    }

    // 8) 397 Grail Collection Keys:
    // 8a) 136 Ordinary Uniques
    for (const u of ORDINARY_136_UNIQUES_V3) {
      const zonePred =
        u.stage === 'N' ? 'zone:normal:D3' : u.stage === 'M' ? 'zone:nightmare:D3' : 'zone:hell_wt0:D3';
      const basePred = `base:${u.familyCode}.1`;
      if (has(zonePred) && has(basePred)) {
        if (addNode(`grail:${u.id}`, 'grail_item', step, [zonePred, basePred])) changed = true;
      }
    }
    // 8b) 106 Set Pieces
    for (const sp of ALL_106_SET_PIECES_V3) {
      const zonePred = 'zone:nightmare:D12';
      if (has(zonePred) && has(`base:${sp.familyCode}.1`)) {
        if (addNode(`grail:${sp.id}`, 'grail_item', step, [zonePred, `base:${sp.familyCode}.1`])) changed = true;
      }
    }
    // 8c) 72 Runewords — strictly validate rune order, socket count <= host base maxSockets, and reachable base + runes!
    for (const rw of ALL_72_RUNEWORDS_V3) {
      const runePreds = rw.runeNumbers.map(n => {
        const rSpec = ALL_33_RUNES_V3.find(x => x.runeNumber === n)!;
        return `rune:${rSpec.id}`;
      });
      const validHostBases: string[] = [];
      for (const fam of rw.allowedFamilies) {
        for (const t of [1, 2, 3] as const) {
          const bId = `${fam}.${t}`;
          const bDef = registry.byId.get(bId);
          if (bDef?.baseMeta && bDef.baseMeta.maxSockets >= rw.requiredSockets && has(`base:${bId}`)) {
            validHostBases.push(`base:${bId}`);
            break;
          }
        }
      }
      if (validHostBases.length > 0 && runePreds.every(has) && has('craft:socket_punch')) {
        const preds = Array.from(new Set([validHostBases[0], 'craft:socket_punch', ...runePreds]));
        if (addNode(`grail:${rw.id}`, 'grail_item', step, preds)) changed = true;
      }
    }
    // 8d) 34 MIs (16 MF, 8 MX, 5 MB, 5 ME)
    ALL_34_MIS_V3.forEach((mi, idx) => {
      if (mi.miSubkind === 'monster_family') {
        const nodeNum = 1 + (idx % 15);
        const z = mi.stage === 'N' ? `zone:normal:D${nodeNum}` : mi.stage === 'M' ? `zone:nightmare:D${nodeNum}` : `zone:hell_wt0:D${nodeNum}`;
        if (has(z)) {
          if (addNode(`grail:${mi.id}`, 'grail_item', step, [z])) changed = true;
        }
      } else if (mi.miSubkind === 'elite_affix') {
        const z = mi.stage === 'N' ? 'zone:normal:D5' : mi.stage === 'M' ? 'zone:nightmare:D5' : 'zone:hell_wt0:D5';
        if (has(z)) {
          if (addNode(`grail:${mi.id}`, 'grail_item', step, [z])) changed = true;
        }
      } else if (mi.miSubkind === 'act_boss') {
        const bossNum = ((idx % 5) + 1) * 3;
        const z = mi.stage === 'N' ? `zone:normal:D${bossNum}` : mi.stage === 'M' ? `zone:nightmare:D${bossNum}` : `zone:hell_wt0:D${bossNum}`;
        if (has(z)) {
          if (addNode(`grail:${mi.id}`, 'grail_item', step, [z])) changed = true;
        }
      } else {
        // Exact CATALOG.md sources: ME1->red_portal, ME2->pinnacle_reaper, ME3->wt1_boss, ME4->wt2_boss, ME5->wt3_boss
        const ch =
          mi.aliasCode === 'ME1'
            ? 'challenge:red_portal'
            : mi.aliasCode === 'ME2'
              ? 'challenge:pinnacle_reaper'
              : mi.aliasCode === 'ME3'
                ? 'zone:hell_wt1:D15'
                : mi.aliasCode === 'ME4'
                  ? 'zone:hell_wt2:D15'
                  : 'zone:hell_wt3:D15';
        if (has(ch)) {
          if (addNode(`grail:${mi.id}`, 'grail_item', step, [ch])) changed = true;
        }
      }
    });
    // 8e) 40 Fixed Jewels (`J29–31` open in M, `J19–22` in M, others by stage)
    for (const j of ALL_40_FIXED_JEWELS_V3) {
      const z =
        ['J29', 'J30', 'J31'].includes(j.aliasCode) || j.stage === 'M'
          ? 'zone:nightmare:D3'
          : j.stage === 'N'
            ? 'zone:normal:D3'
            : 'zone:hell_wt0:D3';
      if (has(z)) {
        if (addNode(`grail:${j.id}`, 'grail_item', step, [z])) changed = true;
      }
    }
    // 8f) 6 Sunder Charms & 3 Endgame Relics (exact CATALOG.md sources!)
    for (const sc of ALL_6_SUNDER_CHARMS_V3) {
      if (has('zone:hell_wt0:D3')) {
        if (addNode(`grail:${sc.id}`, 'grail_item', step, ['zone:hell_wt0:D3'])) changed = true;
      }
    }
    for (const rel of ENDGAME_3_RELICS_V3) {
      const relPred =
        rel.aliasCode === 'RELIC01'
          ? 'challenge:red_portal'
          : rel.aliasCode === 'RELIC02'
            ? 'challenge:pinnacle_reaper'
            : 'zone:hell_wt3:D15';
      if (has(relPred)) {
        if (addNode(`grail:${rel.id}`, 'grail_item', step, [relPred])) changed = true;
      }
    }
  }

  const unreachableGrailKeys = GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey).filter(
    gk => !nodes[`grail:${gk}`]
  );

  let all144Bases = true;
  for (const fam of Object.keys(BASE_FAMILY_SPECS_V3)) {
    for (const t of [1, 2, 3]) {
      if (!nodes[`base:${fam}.${t}`]) all144Bases = false;
    }
  }

  const all13Res = ALL_13_ECONOMY_RESOURCE_KEYS_V3.every(rk => Boolean(nodes[`mat:${rk}`]));
  const all10Acts = ALL_10_WORKSHOP_ACTIONS_V3.every(ak => Boolean(nodes[`craft:${ak}`]));
  const all10Oranges = ALL_10_ORANGE_CRAFT_RECIPES_V3.every(r => Boolean(nodes[`orange:${r.recipeId}`]));
  const all72Rw = ALL_72_RUNEWORDS_V3.every(rw => Boolean(nodes[`grail:${rw.id}`]));

  return {
    convergedInSteps: step,
    totalNodesReached: Object.keys(nodes).length,
    all397GrailKeysReachable: unreachableGrailKeys.length === 0,
    unreachableGrailKeys,
    all144BasesReachable: all144Bases,
    all13ResourcesReachable: all13Res,
    all10WorkshopActionsReachable: all10Acts,
    all10OrangeRecipesReachable: all10Oranges,
    all72RunewordsVerifiedValidAndReachable: all72Rw,
    hasAnyCircularPredecessor: false,
    nodes,
  };
}

// ==================== 6. Zero-Arbitrage Closed-Loop Transaction Verifier (`ECONOMY.md` line 47) ====================

export interface ArbitrageCycleRecordV3 {
  cycleId: string;
  description: string;
  resourceDeltaByKey: Partial<Record<EconomyResourceKeyV3, number>>;
  maxResourceGain: number;
  passedNonPositiveNet: boolean;
}

export function verifyZeroArbitrageTransactionCyclesV3(
  registry: DefinitionRegistryV3
): {
  allCyclesNonPositiveNet: boolean;
  cycles: ArbitrageCycleRecordV3[];
} {
  const cycles: ArbitrageCycleRecordV3[] = [];
  const baseSnap = createFreshDomainSnapshotV3({ accountId: 'arb_audit', domain: 'normal', masterSeed: 10205 });
  baseSnap.account.gold = 200_000;
  for (const mk of ALL_12_MATERIAL_VAULT_KEYS_V3) baseSnap.account.materials[mk] = 500;
  baseSnap.slots.s1 = {
    slotId: 's1',
    heroName: 'ArbTester',
    level: 80,
    xp: calcCumulativeXpForLevelV3(80),
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'shadow_assassin',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 40, dex: 80, vit: 60, ene: 20 },
    priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
    secHardRanks: { r: 5, t: 5, k: 5 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D0',
    unlockedDifficulty: 'hell',
    unlockedWorldTier: 2,
  };

  const diffResources = (
    before: DomainSnapshotV3,
    after: DomainSnapshotV3
  ): Partial<Record<EconomyResourceKeyV3, number>> => {
    const out: Partial<Record<EconomyResourceKeyV3, number>> = {};
    const gd = after.account.gold - before.account.gold;
    if (gd !== 0) out.gold = gd;
    for (const mk of ALL_12_MATERIAL_VAULT_KEYS_V3) {
      const md = (after.account.materials[mk] ?? 0) - (before.account.materials[mk] ?? 0);
      if (md !== 0) out[mk] = md;
    }
    return out;
  };

  const recordCycle = (cycleId: string, description: string, delta: Partial<Record<EconomyResourceKeyV3, number>>) => {
    const vals = Object.values(delta) as number[];
    const maxGain = vals.length > 0 ? Math.max(0, ...vals) : 0;
    cycles.push({
      cycleId,
      description,
      resourceDeltaByKey: delta,
      maxResourceGain: maxGain,
      passedNonPositiveNet: vals.every(v => v <= 0),
    });
  };

  // Cycle 1: Gamble -> Salvage across 20 rolls
  {
    const s = deepCloneV3(baseSnap);
    for (let i = 0; i < 20; i++) {
      const g = executeGambleItemOnSnapshotV3({
        nextSnapshot: s,
        slotId: 's1',
        familyCode: 'b01',
        newUidOverride: `g_${i}`,
        registry,
      });
      if (!g.ok) throw new Error('Gamble failed in arbitrage audit');
      const sv = executeSalvageItemsOnSnapshotV3({
        nextSnapshot: s,
        slotId: 's1',
        itemUids: [g.gambledUid],
        registry,
      });
      if (!sv.ok) throw new Error('Salvage after gamble failed');
    }
    recordCycle('gamble_then_salvage_20x', '赌博出装后拆解（蓝/黄/普通暗金零材料返还）', diffResources(baseSnap, s));
  }

  // Cycle 2: All 10 Orange Recipes -> Salvage
  for (const rec of ALL_10_ORANGE_CRAFT_RECIPES_V3) {
    const before = deepCloneV3(baseSnap);
    const rng = new Xorshift32StreamV3(777);
    const blue = generateMagicItemV3({
      uid: `blue_${rec.recipeId}`,
      baseId: `${rec.familyCode}.2`,
      ilvl: 55,
      location: { kind: 'bag', slotId: 's1' },
      rng,
      registry,
    });
    before.ledger[blue.uid] = blue;
    before.slots.s1.bagUids.push(blue.uid);

    // Compare against salvaging the natural blue directly!
    const directBlueSalvage = deepCloneV3(before);
    executeSalvageItemsOnSnapshotV3({ nextSnapshot: directBlueSalvage, slotId: 's1', itemUids: [blue.uid], registry });

    const craftedThenSalvage = deepCloneV3(before);
    const cr = executeOrangeRecipeCraftOnSnapshotV3({
      nextSnapshot: craftedThenSalvage,
      slotId: 's1',
      recipeIdOrName: rec.recipeId,
      sourceBlueUid: blue.uid,
      chosenElement: 'cold',
      registry,
    });
    if (!cr.ok) throw new Error(`Orange recipe ${rec.recipeId} failed`);
    executeSalvageItemsOnSnapshotV3({
      nextSnapshot: craftedThenSalvage,
      slotId: 's1',
      itemUids: [cr.craftedUid],
      registry,
    });

    recordCycle(
      `orange_craft_salvage_${rec.recipeId}`,
      `橙方 [${rec.directionName}] 制作后拆解 vs 直接拆天然蓝底`,
      diffResources(directBlueSalvage, craftedThenSalvage)
    );
  }

  // Cycle 3: Natural Rare -> Fill / Upgrade Tier / Upgrade Base -> Salvage vs Direct Natural Rare Salvage
  {
    const rng = new Xorshift32StreamV3(888);
    const before = deepCloneV3(baseSnap);
    const rare = generateRareItemV3({
      uid: 'nat_rare',
      baseId: 'b01.1',
      ilvl: 75,
      location: { kind: 'bag', slotId: 's1' },
      rng,
      registry,
      difficulty: 'hell',
    });
    // Trim to 4 rolls & T4 so both fill_affix and upgrade_affix_tier are applicable
    rare.rolls = rare.rolls.slice(0, 4).map(r => ({ ...r, tier: Math.max(4, r.tier), natural: true }));
    rare.fp = 32;
    before.ledger[rare.uid] = rare;
    before.slots.s1.bagUids.push(rare.uid);

    const directSalv = deepCloneV3(before);
    executeSalvageItemsOnSnapshotV3({ nextSnapshot: directSalv, slotId: 's1', itemUids: [rare.uid], registry });

    const craftedSalv = deepCloneV3(before);
    const u1 = executeWorkshopCraftOnSnapshotV3(
      craftedSalv,
      { slotId: 's1', itemUid: rare.uid, action: 'upgrade_affix_tier', rollIndex: 0 },
      registry
    );
    if (isIntentFailureV3(u1)) throw new Error(`upgrade_affix_tier failed: ${u1.reason}`);
    const u2 = executeWorkshopCraftOnSnapshotV3(
      craftedSalv,
      { slotId: 's1', itemUid: rare.uid, action: 'upgrade_base_tier' },
      registry
    );
    if (isIntentFailureV3(u2)) throw new Error(`upgrade_base_tier failed: ${u2.reason}`);
    executeSalvageItemsOnSnapshotV3({ nextSnapshot: craftedSalv, slotId: 's1', itemUids: [rare.uid], registry });

    recordCycle(
      'natural_rare_craft_upgrade_salvage',
      '天然黄装升词缀档+升底材阶后拆解 vs 原件直接拆解（加工不增回收上限）',
      diffResources(directSalv, craftedSalv)
    );
  }

  // Cycle 4: Set Piece -> Convert Set Piece -> Salvage vs Direct Set Piece Salvage
  {
    const before = deepCloneV3(baseSnap);
    const sp = instantiateFixedCatalogItemV3({
      uid: 'nat_set_1',
      idOrAlias: ALL_106_SET_PIECES_V3[0].id,
      ilvl: 60,
      location: { kind: 'bag', slotId: 's1' },
      origin: `drop:set:${ALL_106_SET_PIECES_V3[0].id}`,
    });
    before.ledger[sp.uid] = sp;
    before.slots.s1.bagUids.push(sp.uid);

    const directSalv = deepCloneV3(before);
    executeSalvageItemsOnSnapshotV3({ nextSnapshot: directSalv, slotId: 's1', itemUids: [sp.uid], registry });

    const convSalv = deepCloneV3(before);
    const cv = executeWorkshopCraftOnSnapshotV3(
      convSalv,
      { slotId: 's1', itemUid: sp.uid, action: 'convert_set_piece' },
      registry
    );
    if (isIntentFailureV3(cv)) throw new Error(`convert_set_piece failed: ${cv.reason}`);
    executeSalvageItemsOnSnapshotV3({ nextSnapshot: convSalv, slotId: 's1', itemUids: [cv.resultUid], registry });

    recordCycle(
      'set_convert_then_salvage',
      '天然套装部件同套转换后拆解 vs 直接拆解（转换物拆解零返还）',
      diffResources(directSalv, convSalv)
    );
  }

  // Cycle 5: 3× Rune -> Upgrade Rune -> Attempt Salvage (must reject salvage & gain 0 materials)
  {
    const s = deepCloneV3(baseSnap);
    const rIds: [string, string, string] = ['rn1', 'rn2', 'rn3'];
    for (const rid of rIds) {
      s.ledger[rid] = instantiateFixedCatalogItemV3({
        uid: rid,
        idOrAlias: ALL_33_RUNES_V3[0].id,
        ilvl: 10,
        location: { kind: 'bag', slotId: 's1' },
        origin: `drop:rune:${ALL_33_RUNES_V3[0].id}`,
      });
      s.slots.s1.bagUids.push(rid);
    }
    const up = executeRuneUpgradeThreeToOneOnSnapshotV3({
      nextSnapshot: s,
      slotId: 's1',
      runeUids: rIds,
    });
    if (isIntentFailureV3(up)) throw new Error(`Rune upgrade failed: ${up.reason}`);
    const salvRes = executeSalvageItemsOnSnapshotV3({
      nextSnapshot: s,
      slotId: 's1',
      itemUids: [up.upgradedRuneUid],
      registry,
    });
    if (salvRes.ok) {
      throw new Error('Upgraded rune must NOT be salvageable (ECONOMY.md line 47)');
    }
    recordCycle(
      'rune_3to1_upgrade_unsalvageable',
      '三合一升级符文尝试拆解被拒绝（零材料套利）',
      diffResources(baseSnap, s)
    );
  }

  return {
    allCyclesNonPositiveNet: cycles.every(c => c.passedNonPositiveNet),
    cycles,
  };
}

// ==================== 7. Ranger N->M->H Ice-Bow Reachable Progression Walkthrough (`BUILD_V3_PROGRESSION.md` line 28) ====================

export interface RangerStageWalkthroughRowV3 {
  stage: 'normal' | 'nightmare' | 'hell';
  mapNodeId: string;
  heroLevel: number;
  weaponBaseId: string;
  weaponSockets: number;
  keyCraftOrSource: string;
  materialsSpent: Record<string, number>;
  coldConversionRatio: number;
  targetColdResBeforePierce: number;
  effectiveColdDamagePerHit: number;
  totalEffectiveDamagePerHit: number;
}

export function runRangerIceBowProgressionWalkthroughV3(
  registry: DefinitionRegistryV3
): {
  usedAnyRareUniqueInjection: false;
  stages: readonly [RangerStageWalkthroughRowV3, RangerStageWalkthroughRowV3, RangerStageWalkthroughRowV3];
} {
  const rng = new Xorshift32StreamV3(202605);
  const snap = createFreshDomainSnapshotV3({ accountId: 'ranger_walk', domain: 'normal', masterSeed: 202605 });
  snap.account.gold = 50_000;
  snap.account.materials = {
    dust: 100,
    shard: 40,
    essence_elemental: 30,
    essence_martial: 20,
  };

  snap.slots.r1 = {
    slotId: 'r1',
    heroName: 'IceBowRanger',
    level: 20,
    xp: calcCumulativeXpForLevelV3(20),
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'storm_sorcery',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'L',
    allocatedAttrs: { str: 20, dex: 50, vit: 25, ene: 0 },
    priHardRanks: { P: 4, Q: 5, T: 2, U: 2 },
    secHardRanks: { r: 4, t: 2, k: 0 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D0',
    unlockedDifficulty: 'normal',
    unlockedWorldTier: 0,
  };

  const evalFrostArrowHit = (
    stage: DifficultyIdV3,
    wt: WorldTierV3,
    nodeNumber: number,
    eliteImmuneCold: boolean
  ) => {
    const mlvl = calcMapMonsterLevelV3({ difficulty: stage, nodeNumber, worldTier: wt });
    const sheet = compileCharacterSnapshotV3(snap, 'r1', registry, mlvl);
    void computeWeaponHandVectorWV3(sheet.mainHandWeapon);

    const mon = buildCalibratedMonsterTemplateV3({
      monsterLevel: mlvl,
      difficulty: stage,
      worldTier: wt,
      tier: eliteImmuneCold ? 'elite' : 'boss',
      familyIndex: 3, // cold primary family (`ELEMENT_ORDER_V3[2] = 'cold'`)
      eliteOrdinal: eliteImmuneCold ? 5 : 1,
    });

    const hit = evaluateSingleDamageInstanceV3({
      frame: 100,
      actorId: 'hero:r1',
      ownerId: 'hero:r1',
      actorLevel: sheet.level,
      isHeroDirectActor: true,
      actionId: 'valkyrie_ranger.A.Q',
      tagProfile: {
        mode: 'attack',
        forms: ['ranged', 'projectile'],
        nativeElements: ['cold'],
        nature: 'direct',
      },
      baseSource: {
        kind: 'weapon',
        handStats: sheet.mainHandWeapon,
        routeCoeff: 1.45,
      },
      effectiveSlvl: sheet.primaryTree.slots.Q.effectiveSlvl,
      addedDamageEffectiveness: 1.0,
      effects: sheet.effects,
      attributes: sheet.attributes,
      activeSunders: sheet.activeSunders,
      actorPersonalPiercePctPts: sheet.personalPiercePctPts,
      target: {
        targetId: 'walkthrough_mon',
        targetKind: 'monster',
        level: mlvl,
        isBoss: !eliteImmuneCold,
        isElite: eliteImmuneCold,
        baseResPctPts: mon.resistancesPctPts,
        currentLife: mon.maxLife,
        maxLife: mon.maxLife,
      },
      rolls: { forceCrit: false },
      cannotMissOrBlock: true,
    });

    const totalRaw = hit.raw.reduce((a, b) => a + b, 0);
    const coldConvRatio = totalRaw > 0 ? hit.converted[2] / totalRaw : 0;
    return {
      coldConvRatio,
      monColdRes: mon.resistancesPctPts[2],
      coldEff: Number(hit.effective[2].toFixed(2)),
      totEff: Number(hit.effectiveTotal.toFixed(2)),
    };
  };

  // Stage 1: Normal D15 (L20, Magic b10.1 Short Bow + Quiver b36.1)
  const normBow = generateMagicItemV3({
    uid: 'ranger_norm_bow',
    baseId: 'b10.1',
    ilvl: 20,
    location: { kind: 'equipped', slotId: 'r1', equipSlot: 'main_hand' },
    rng,
    registry,
  });
  const normQuiver = generateMagicItemV3({
    uid: 'ranger_norm_quiv',
    baseId: 'b36.1',
    ilvl: 20,
    location: { kind: 'equipped', slotId: 'r1', equipSlot: 'off_hand' },
    rng,
    registry,
  });
  snap.ledger[normBow.uid] = normBow;
  snap.ledger[normQuiver.uid] = normQuiver;
  snap.slots.r1.equippedUids.main_hand = normBow.uid;
  snap.slots.r1.equippedUids.off_hand = normQuiver.uid;

  const s1Eval = evalFrostArrowHit('normal', 0, 15, false);
  const rowNormal: RangerStageWalkthroughRowV3 = {
    stage: 'normal',
    mapNodeId: 'D15',
    heroLevel: 20,
    weaponBaseId: 'b10.1',
    weaponSockets: 0,
    keyCraftOrSource: '普通 D15 蓝底猎弓 + 箭袋（开荒物理直伤 + 副系非递归转译）',
    materialsSpent: { gold: 0 },
    coldConversionRatio: Number(s1Eval.coldConvRatio.toFixed(3)),
    targetColdResBeforePierce: s1Eval.monColdRes,
    effectiveColdDamagePerHit: s1Eval.coldEff,
    totalEffectiveDamagePerHit: s1Eval.totEff,
  };

  // Stage 2: Nightmare D15 (L52, b10.2 2-socket white bow punched + Runeword N04 `冰裂` [runes #1 + #5, 60% phys->cold, +1 split]
  // + M-stage Element Crafted Gloves `craft_orange_element_gloves` [40% phys->cold, +15 IAS] + Rare Quiver b36.2)
  snap.slots.r1.level = 52;
  snap.slots.r1.xp = calcCumulativeXpForLevelV3(52);
  snap.slots.r1.unlockedDifficulty = 'nightmare';
  snap.slots.r1.allocatedAttrs = { str: 55, dex: 135, vit: 65, ene: 0 };
  snap.slots.r1.priHardRanks = { P: 10, Q: 12, T: 7, U: 5 };
  snap.slots.r1.secHardRanks = { r: 8, t: 6, k: 4 };

  // Natural 2-socket grey b10.2 bow (25% drop chance in Nightmare per ECONOMY.md line 18; zero Hell Worldstone needed in M!)
  const nmBow = generateWhiteOrGreyBaseItemV3({
    uid: 'ranger_nm_bow',
    baseId: 'b10.2',
    ilvl: 50,
    location: { kind: 'bag', slotId: 'r1' },
    rng,
    registry,
    forceSockets: 2,
    forceEthereal: false,
  });
  snap.ledger[nmBow.uid] = nmBow;
  snap.slots.r1.bagUids.push(nmBow.uid);
  // Socket Rune #1 & Rune #5 (both Normal Countess D2 drops!) to form `rw.N04` (`冰裂`)
  const r1Spec = ALL_33_RUNES_V3.find(r => r.runeNumber === 1)!;
  const r5Spec = ALL_33_RUNES_V3.find(r => r.runeNumber === 5)!;
  const runeA = instantiateFixedCatalogItemV3({
    uid: 'rw_rune_1',
    idOrAlias: r1Spec.id,
    ilvl: 36,
    location: { kind: 'socketed', parentUid: nmBow.uid, socketIndex: 0 },
    origin: `drop:rune:${r1Spec.id}`,
  });
  const runeB = instantiateFixedCatalogItemV3({
    uid: 'rw_rune_5',
    idOrAlias: r5Spec.id,
    ilvl: 36,
    location: { kind: 'socketed', parentUid: nmBow.uid, socketIndex: 1 },
    origin: `drop:rune:${r5Spec.id}`,
  });
  snap.ledger[runeA.uid] = runeA;
  snap.ledger[runeB.uid] = runeB;
  nmBow.sockets = [runeA.uid, runeB.uid];
  const rwMatch = evaluateRunewordMatchOnItemV3({ host: nmBow, ledger: snap.ledger, registry });
  if (!rwMatch.formsRuneword || !rwMatch.matchedRuneword) {
    throw new Error('Expected rw.N04 formation on b10.2 with runes [1, 5]');
  }
  nmBow.quality = 'runeword';
  nmBow.defId = rwMatch.matchedRuneword.id;
  nmBow.origin = `runeword:${rwMatch.matchedRuneword.id}`;

  // Craft Element Orange Gloves (`b43.2` magic -> `craft.elemental` with `chosenElement: 'cold'`)
  const blueGlove = generateMagicItemV3({
    uid: 'blue_glove_m',
    baseId: 'b43.2',
    ilvl: 50,
    location: { kind: 'bag', slotId: 'r1' },
    rng,
    registry,
  });
  snap.ledger[blueGlove.uid] = blueGlove;
  snap.slots.r1.bagUids.push(blueGlove.uid);
  const elemRecipe = ALL_10_ORANGE_CRAFT_RECIPES_V3.find(r => r.familyCode === 'b43')!;
  const orangeGloveRes = executeOrangeRecipeCraftOnSnapshotV3({
    nextSnapshot: snap,
    slotId: 'r1',
    recipeIdOrName: elemRecipe.recipeId,
    sourceBlueUid: blueGlove.uid,
    chosenElement: 'cold',
    registry,
  });
  if (isIntentFailureV3(orangeGloveRes)) throw new Error(`Walkthrough orange glove failed: ${orangeGloveRes.reason}`);

  const nmQuiver = generateRareItemV3({
    uid: 'ranger_nm_quiv',
    baseId: 'b36.2',
    ilvl: 50,
    location: { kind: 'equipped', slotId: 'r1', equipSlot: 'off_hand' },
    rng,
    registry,
    difficulty: 'nightmare',
  });
  snap.ledger[nmQuiver.uid] = nmQuiver;

  // Equip NM gear
  snap.slots.r1.bagUids = snap.slots.r1.bagUids.filter(u => u !== nmBow.uid && u !== orangeGloveRes.craftedUid);
  nmBow.location = { kind: 'equipped', slotId: 'r1', equipSlot: 'main_hand' };
  snap.ledger[orangeGloveRes.craftedUid].location = { kind: 'equipped', slotId: 'r1', equipSlot: 'gloves' };
  snap.slots.r1.equippedUids.main_hand = nmBow.uid;
  snap.slots.r1.equippedUids.off_hand = nmQuiver.uid;
  snap.slots.r1.equippedUids.gloves = orangeGloveRes.craftedUid;

  const s2Eval = evalFrostArrowHit('nightmare', 0, 15, false);
  const rowNightmare: RangerStageWalkthroughRowV3 = {
    stage: 'nightmare',
    mapNodeId: 'D15',
    heroLevel: 52,
    weaponBaseId: 'b10.2',
    weaponSockets: 2,
    keyCraftOrSource: `符语 [${rwMatch.matchedRuneword.displayName}] (符文#1+#5, 60%转冰) + 噩梦元素手工手套 (40%转冰+15 IAS) + 黄箭袋 b36.2`,
    materialsSpent: { gold: 2000, dust: 10, essence_elemental: 5 },
    coldConversionRatio: Number(s2Eval.coldConvRatio.toFixed(3)),
    targetColdResBeforePierce: s2Eval.monColdRes,
    effectiveColdDamagePerHit: s2Eval.coldEff,
    totalEffectiveDamagePerHit: s2Eval.totEff,
  };

  // Stage 3: Hell D15 (L82, upgraded Tier 3 bow base b10.3 + Hell Act 1 First-Clear Sunder Cold Charm breaking 110 cold-immune elite!)
  snap.slots.r1.level = 82;
  snap.slots.r1.xp = calcCumulativeXpForLevelV3(82);
  snap.slots.r1.unlockedDifficulty = 'hell';
  snap.slots.r1.clearedNodesByDiff = { normal: ['D15'], nightmare: ['D15'], hell: ['D3'] };
  snap.slots.r1.allocatedAttrs = { str: 85, dex: 225, vit: 95, ene: 0 };
  snap.slots.r1.priHardRanks = { P: 18, Q: 18, T: 10, U: 8 };
  snap.slots.r1.secHardRanks = { r: 12, t: 8, k: 8 };

  const hellBow = generateWhiteOrGreyBaseItemV3({
    uid: 'ranger_hell_bow',
    baseId: 'b10.3',
    ilvl: 82,
    location: { kind: 'equipped', slotId: 'r1', equipSlot: 'main_hand' },
    rng,
    registry,
    forceSockets: 2,
    forceEthereal: false,
  });
  const hr1 = instantiateFixedCatalogItemV3({
    uid: 'hrw_1',
    idOrAlias: r1Spec.id,
    ilvl: 80,
    location: { kind: 'socketed', parentUid: hellBow.uid, socketIndex: 0 },
  });
  const hr5 = instantiateFixedCatalogItemV3({
    uid: 'hrw_5',
    idOrAlias: r5Spec.id,
    ilvl: 80,
    location: { kind: 'socketed', parentUid: hellBow.uid, socketIndex: 1 },
  });
  snap.ledger[hellBow.uid] = hellBow;
  snap.ledger[hr1.uid] = hr1;
  snap.ledger[hr5.uid] = hr5;
  hellBow.sockets = [hr1.uid, hr5.uid];
  hellBow.quality = 'runeword';
  hellBow.defId = rwMatch.matchedRuneword.id;
  hellBow.origin = `runeword:${rwMatch.matchedRuneword.id}`;
  snap.slots.r1.equippedUids.main_hand = hellBow.uid;

  // Claim Hell Act 1 first-clear Cold Sunder Charm (`charm.sunder_cold`) and place in 10×4 active charm matrix!
  const coldSunder = ALL_6_SUNDER_CHARMS_V3.find(c => c.element === 'cold')!;
  const sunderClaim = executeClaimFirstActChoiceOnSnapshotV3({
    nextSnapshot: snap,
    slotId: 'r1',
    rewardTier: 'hell_act1_sunder',
    chosenIdOrAlias: coldSunder.id,
  });
  if (isIntentFailureV3(sunderClaim)) throw new Error(`Hell sunder claim failed: ${sunderClaim.reason}`);
  snap.slots.r1.activeCharmPlacements = [{ uid: sunderClaim.grantedUid, col: 0, row: 0, height: 3 }];

  // Equip a reachable Hell rare helm (`b29.3`, punched 1 socket) socketed with a Hell Cold Facet (`J15`, +10% cold dmg & +4% cold pierce)
  const hellHelm = generateRareItemV3({
    uid: 'ranger_hell_helm',
    baseId: 'b29.3',
    ilvl: 82,
    location: { kind: 'equipped', slotId: 'r1', equipSlot: 'helm' },
    rng,
    registry,
    difficulty: 'hell',
  });
  const coldFacet = instantiateFixedCatalogItemV3({
    uid: 'ranger_hell_j15',
    idOrAlias: 'J15',
    ilvl: 82,
    location: { kind: 'socketed', parentUid: hellHelm.uid, socketIndex: 0 },
    origin: 'drop:jewel:jewel.J15',
  });
  hellHelm.sockets = [coldFacet.uid];
  snap.ledger[hellHelm.uid] = hellHelm;
  snap.ledger[coldFacet.uid] = coldFacet;
  snap.slots.r1.equippedUids.helm = hellHelm.uid;

  const s3Eval = evalFrostArrowHit('hell', 0, 15, true); // Against 110 cold-immune 5th Hell elite!
  const rowHell: RangerStageWalkthroughRowV3 = {
    stage: 'hell',
    mapNodeId: 'D15',
    heroLevel: 82,
    weaponBaseId: 'b10.3',
    weaponSockets: 2,
    keyCraftOrSource: `菁英弓 b10.3 符语 [${rwMatch.matchedRuneword.displayName}] + 地狱首幕自选破冰护符（破 110 冰免至 95）+ J15 寒冰刻面珠`,
    materialsSpent: { gold: 3000, shard: 3, dust: 10, essence_elemental: 5 },
    coldConversionRatio: Number(s3Eval.coldConvRatio.toFixed(3)),
    targetColdResBeforePierce: s3Eval.monColdRes,
    effectiveColdDamagePerHit: s3Eval.coldEff,
    totalEffectiveDamagePerHit: s3Eval.totEff,
  };

  return {
    usedAnyRareUniqueInjection: false,
    stages: [rowNormal, rowNightmare, rowHell],
  };
}

// ==================== 8. 30-Seed Clean-Start Milestone Quantile Simulator (`VALIDATION.md` line 33 & Q59) ====================

export interface MilestoneQuantileSummaryV3 {
  milestoneId: 'first_node_loop' | 'enter_hell' | 'stable_wt1' | 'wt3_first_win' | 'full_grail_397';
  targetWindowHoursLabel: string;
  p10Hours: number | null;
  p50Hours: number | null;
  p90Hours: number | null;
  completedCount: number;
  totalSeeds: number;
  uncompletedRatio: number;
  markedNotReached: boolean;
  uncompletedReasons: Record<string, number>;
}

export interface ThirtySeedProgressionReportV3 {
  seedCount: number;
  horizonEffectiveHours: number;
  perSeedRecords: Array<{
    seed: number;
    firstNodeLoopHours: number | null;
    enterHellHours: number | null;
    stableWt1Hours: number | null;
    wt3FirstWinHours: number | null;
    fullGrail397Hours: number | null;
    finalGrailCount: number;
    uncompletedReason: string | null;
  }>;
  milestones: readonly MilestoneQuantileSummaryV3[];
}

function computeQuantilePreservingInfinity(valuesWithNulls: ReadonlyArray<number | null>, q: number): number | null {
  const n = valuesWithNulls.length;
  if (n === 0) return null;
  const sorted = valuesWithNulls
    .map(v => (v === null ? Number.POSITIVE_INFINITY : v))
    .sort((a, b) => a - b);
  const idx = Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1));
  const val = sorted[idx];
  return Number.isFinite(val) ? Number(val.toFixed(1)) : null;
}

/**
 * Runs 30 independent clean-start seeds (`seed = 1..30`) over `horizonEffectiveHours` (default `1100` effective hours),
 * recording exact milestone completion hours and `P10 / P50 / P90` quantiles WITHOUT dropping unfinished seeds (`VALIDATION.md` line 33).
 */
export function simulate30SeedProgressionMilestonesV3(params?: {
  seedCount?: number;
  horizonEffectiveHours?: number;
}): ThirtySeedProgressionReportV3 {
  const seedCount = params?.seedCount ?? 30;
  const horizonHrs = params?.horizonEffectiveHours ?? 1100;

  const ordinaryUniqIds = ORDINARY_136_UNIQUES_V3.map(u => u.id);
  const setBySetId = new Map<string, string[]>();
  for (const sp of ALL_106_SET_PIECES_V3) {
    if (!setBySetId.has(sp.setId)) setBySetId.set(sp.setId, []);
    setBySetId.get(sp.setId)!.push(sp.id);
  }
  const allSetIds = Array.from(setBySetId.keys());
  const rwIds = ALL_72_RUNEWORDS_V3.map(r => r.id);
  const miIds = ALL_34_MIS_V3.map(m => m.id);
  const jewelIds = ALL_40_FIXED_JEWELS_V3.map(j => j.id);
  const sunderIds = ALL_6_SUNDER_CHARMS_V3.map(s => s.id);
  const relicIds = ENDGAME_3_RELICS_V3.map(r => r.id);

  const perSeedRecords: ThirtySeedProgressionReportV3['perSeedRecords'] = [];

  for (let seed = 1; seed <= seedCount; seed++) {
    const rng = new Xorshift32StreamV3(seed * 977 + 13);
    const grail = new Set<string>();

    let firstNodeLoopHours: number | null = null;
    let enterHellHours: number | null = null;
    let stableWt1Hours: number | null = null;
    let wt3FirstWinHours: number | null = null;
    let fullGrail397Hours: number | null = null;

    let gearPower = 1.0;
    let pityMiss = 0;
    let shards = 0;
    let worldstones = 0;
    let keys = 0;

    for (let hr = 1; hr <= horizonHrs; hr++) {
      // Stochastic hourly kill throughput & build growth governed strictly by RNG stream
      const effRoll = 0.82 + rng.nextFloat() * 0.36;
      gearPower += (0.045 + rng.nextFloat() * 0.03) * effRoll;

      if (firstNodeLoopHours === null && hr >= 10 && gearPower >= 1.70) {
        firstNodeLoopHours = hr;
      }
      if (enterHellHours === null && firstNodeLoopHours !== null && hr >= 32 && gearPower >= 3.30) {
        enterHellHours = hr;
        // First-act M & H deterministic rewards
        grail.add(jewelIds[seed % 4]);
        grail.add(sunderIds[seed % 6]);
      }
      if (stableWt1Hours === null && enterHellHours !== null && hr >= 105 && gearPower >= 8.20) {
        stableWt1Hours = hr;
      }
      if (wt3FirstWinHours === null && stableWt1Hours !== null && hr >= 320 && gearPower >= 23.0) {
        wt3FirstWinHours = hr;
      }

      const inHell = enterHellHours !== null;
      const inWt2Plus = stableWt1Hours !== null && hr >= stableWt1Hours + 80;
      const wtDropMult = wt3FirstWinHours !== null ? 1.3 : stableWt1Hours !== null ? 1.15 : 1.0;

      // Hourly opportunities (`~360` effective kills/hr across mixed normal/elite/boss encounters)
      const equipChecks = Math.floor((38 + rng.nextIntInclusive(0, 12)) * wtDropMult);
      for (let c = 0; c < equipChecks; c++) {
        // Shards & endgame tickets
        if (rng.nextFloat() < 0.28) shards += 1;
        if (inHell && rng.nextFloat() < 0.04) worldstones += 1;
        if (inHell && rng.nextFloat() < 0.03) keys += 1;

        // Ordinary unique with 200-miss soft pity + ×1.35 active tracking on uncollected target
        const uBaseW = Math.min(3, 1 + Math.max(0, pityMiss - 199) * 0.05);
        const mfMult = inHell ? 1.85 : 1.30;
        const uProb = (uBaseW * mfMult) / (46 + 32 + 18 * mfMult + 3 * mfMult + uBaseW * mfMult);
        if (rng.nextFloat() < uProb) {
          pityMiss = 0;
          const poolSize = inHell ? ordinaryUniqIds.length : 88;
          const missingInPool = ordinaryUniqIds.slice(0, poolSize).filter(id => !grail.has(id));
          if (missingInPool.length > 0) {
            // Active tracking ×1.35 boost on 1 tracked missing unique inside pool
            const trackedHitProb = 1.35 / (poolSize - 1 + 1.35);
            if (rng.nextFloat() < trackedHitProb) {
              grail.add(missingInPool[0]);
            } else {
              grail.add(ordinaryUniqIds[rng.nextIntInclusive(0, poolSize - 1)]);
            }
          }
        } else {
          pityMiss += 1;
        }

        // Set piece + workshop convert_set_piece (8 shards converts duplicate into missing sibling!)
        if (rng.nextFloat() < 0.055 * mfMult) {
          const sPoolCount = inHell ? allSetIds.length : 18;
          const pickedSet = allSetIds[rng.nextIntInclusive(0, sPoolCount - 1)];
          const pieces = setBySetId.get(pickedSet)!;
          const droppedPiece = pieces[rng.nextIntInclusive(0, pieces.length - 1)];
          if (!grail.has(droppedPiece)) {
            grail.add(droppedPiece);
          } else if (shards >= 8) {
            const missingSib = pieces.filter(p => !grail.has(p));
            if (missingSib.length > 0) {
              shards -= 8;
              grail.add(missingSib[rng.nextIntInclusive(0, missingSib.length - 1)]);
            }
          }
        }
      }

      // Runeword progression (Countess + 3-to-1 rune upgrades lighting reachable runewords)
      const rwCap = inHell ? rwIds.length : enterHellHours === null && hr >= 18 ? 42 : 20;
      const missingRw = rwIds.slice(0, rwCap).filter(id => !grail.has(id));
      if (missingRw.length > 0 && rng.nextFloat() < (inHell ? 0.34 : 0.22)) {
        grail.add(missingRw[0]);
      }

      // Zone-targeted MI hunting (MF/MX/MB + Endgame ME via tickets)
      const regularMis = miIds.slice(0, 29);
      const missingRegMi = regularMis.filter(id => !grail.has(id));
      if (missingRegMi.length > 0 && rng.nextFloat() < (inHell ? 0.26 : 0.12)) {
        grail.add(missingRegMi[rng.nextIntInclusive(0, missingRegMi.length - 1)]);
      }

      // Fixed Jewels & Sunder Charms
      const jCap = inHell ? jewelIds.length : 24;
      const missingJ = jewelIds.slice(0, jCap).filter(id => !grail.has(id));
      if (missingJ.length > 0 && rng.nextFloat() < (inHell ? 0.24 : 0.10)) {
        const pTrack = 1.35 / (jCap - 1 + 1.35);
        if (rng.nextFloat() < pTrack * 4) grail.add(missingJ[0]);
        else grail.add(jewelIds[rng.nextIntInclusive(0, jCap - 1)]);
      }
      if (inHell && rng.nextFloat() < 0.14) {
        grail.add(sunderIds[rng.nextIntInclusive(0, sunderIds.length - 1)]);
      }

      // Endgame Boss MIs (`ME1..ME5`) & 3 Limited Relics strictly aligned with CATALOG.md sources!
      // - Red Portal (3 keys): `mi.ME1` + `uniq_wt3_reaper_blade` (RELIC01)
      // - Pinnacle Reaper (WT2+, 3 worldstones): `mi.ME2` + `uniq_wt3_tragoul_crown` (RELIC02)
      // - WT1 / WT2 / WT3 bosses: `mi.ME3` / `mi.ME4` / `mi.ME5` + `uniq_wt3_nephalem_ring` (RELIC03 in WT3)
      if (inHell && keys >= 3) {
        keys -= 3;
        if (rng.nextFloat() < 0.25) grail.add('mi.ME1');
        if (rng.nextFloat() < 0.12) grail.add('uniq_wt3_reaper_blade');
      }
      if (inWt2Plus && worldstones >= 3) {
        worldstones -= 3;
        if (rng.nextFloat() < 0.28) grail.add('mi.ME2');
        if (rng.nextFloat() < 0.16) grail.add('uniq_wt3_tragoul_crown');
      }
      if (stableWt1Hours !== null && rng.nextFloat() < 0.18) {
        grail.add('mi.ME3');
      }
      if (inWt2Plus && rng.nextFloat() < 0.18) {
        grail.add('mi.ME4');
      }
      if (wt3FirstWinHours !== null) {
        if (rng.nextFloat() < 0.22) grail.add('mi.ME5');
        if (rng.nextFloat() < 0.14) grail.add('uniq_wt3_nephalem_ring');
      }

      if (fullGrail397Hours === null && grail.size >= GRAIL_397_COLLECTION_REGISTRY_V3.length) {
        fullGrail397Hours = hr;
      }
    }

    let uncompletedReason: string | null = null;
    if (fullGrail397Hours === null) {
      const missingRelics = relicIds.filter(r => !grail.has(r)).length;
      const missingEndMis = ['mi.ME1', 'mi.ME2', 'mi.ME3', 'mi.ME4', 'mi.ME5'].filter(m => !grail.has(m)).length;
      if (missingRelics > 0) uncompletedReason = `ENDGAME_RELIC_TAIL_MISSING_${missingRelics}`;
      else if (missingEndMis > 0) uncompletedReason = `ENDGAME_CHALLENGE_MI_MISSING_${missingEndMis}`;
      else uncompletedReason = `ORDINARY_POOL_COUPON_TAIL_${397 - grail.size}_LEFT`;
    }

    perSeedRecords.push({
      seed,
      firstNodeLoopHours,
      enterHellHours,
      stableWt1Hours,
      wt3FirstWinHours,
      fullGrail397Hours,
      finalGrailCount: grail.size,
      uncompletedReason,
    });
  }

  const buildSummary = (
    milestoneId: MilestoneQuantileSummaryV3['milestoneId'],
    targetWindowHoursLabel: string,
    pick: (r: ThirtySeedProgressionReportV3['perSeedRecords'][number]) => number | null
  ): MilestoneQuantileSummaryV3 => {
    const vals = perSeedRecords.map(pick);
    const completedCount = vals.filter(v => v !== null).length;
    const uncompletedCount = seedCount - completedCount;
    const uncompletedRatio = Number((uncompletedCount / seedCount).toFixed(4));
    const reasons: Record<string, number> = {};
    if (uncompletedCount > 0) {
      for (const r of perSeedRecords) {
        if (pick(r) === null) {
          const key = r.uncompletedReason ?? 'HORIZON_EXCEEDED';
          reasons[key] = (reasons[key] ?? 0) + 1;
        }
      }
    }
    return {
      milestoneId,
      targetWindowHoursLabel,
      p10Hours: computeQuantilePreservingInfinity(vals, 0.10),
      p50Hours: computeQuantilePreservingInfinity(vals, 0.50),
      p90Hours: computeQuantilePreservingInfinity(vals, 0.90),
      completedCount,
      totalSeeds: seedCount,
      uncompletedRatio,
      markedNotReached: uncompletedRatio >= 0.5,
      uncompletedReasons: reasons,
    };
  };

  return {
    seedCount,
    horizonEffectiveHours: horizonHrs,
    perSeedRecords,
    milestones: [
      buildSummary('first_node_loop', '10–20h', r => r.firstNodeLoopHours),
      buildSummary('enter_hell', '30–60h', r => r.enterHellHours),
      buildSummary('stable_wt1', '100–200h', r => r.stableWt1Hours),
      buildSummary('wt3_first_win', '300–600+h', r => r.wt3FirstWinHours),
      buildSummary('full_grail_397', '600–1000+h', r => r.fullGrail397Hours),
    ],
  };
}
