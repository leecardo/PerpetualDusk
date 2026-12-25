/**
 * PerpetualDusk V4.1 · 3x3 Relic Satchel (3/6/9 Unlock), 18 Standard & Chase Relics (24 Total) &
 * 6 Elemental Sunder Relics with Owner/Summon/Construct Independent Source Penetration (docs/v4.1/02 §4)
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type ElementV4,
  type EquipmentStatPayloadV41,
  type ProgressionLedgerV41,
  type RelicInstanceV41,
  type Vec6,
} from '../contracts/index.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';

export const V46_SMALL_RELICS_4: readonly RelicCatalogDefinitionV41[] = Object.freeze([
  Object.freeze({ relicDefId: 'v46_relic_small_antivenom', relicFamilyId: 'v46_relic_antivenom', maxEquippedPerFamily: 2, label: '辟毒小护符', size: 1, reqLevel: 26, payload: Object.freeze({ resistances: [0, 0, 0, 0, 15, 0] as const, poisonDurationRedPct: 20 }) }),
  Object.freeze({ relicDefId: 'v46_relic_small_fireward', relicFamilyId: 'v46_relic_fireward', maxEquippedPerFamily: 2, label: '避火小护符', size: 1, reqLevel: 26, payload: Object.freeze({ resistances: [0, 15, 0, 0, 0, 0] as const, burnDurationRedPct: 20 }) }),
  Object.freeze({ relicDefId: 'v46_relic_small_frostward', relicFamilyId: 'v46_relic_frostward', maxEquippedPerFamily: 2, label: '破霜小护符', size: 1, reqLevel: 26, payload: Object.freeze({ resistances: [0, 0, 15, 0, 0, 0] as const, frostbiteDurationRedPct: 20 }) }),
  Object.freeze({ relicDefId: 'v46_relic_small_staunch', relicFamilyId: 'v46_relic_staunch', maxEquippedPerFamily: 2, label: '止血小护符', size: 1, reqLevel: 26, payload: Object.freeze({ physDrPct: 0.02, lifeRegenPerSec: 8, bleedDurationRedPct: 20 }) }),
]);

export type SunderAuthorizedMaskV41 = readonly [boolean, boolean, boolean, boolean, boolean, boolean];

export interface RelicCatalogDefinitionV41 {
  readonly relicDefId: string;
  readonly relicFamilyId: string;
  readonly maxEquippedPerFamily: number;
  readonly label: string;
  readonly size: 1 | 2;
  readonly reqLevel: number;
  readonly isSunderRelic?: boolean;
  readonly payload: EquipmentStatPayloadV41;
}

export function computeUnlockedSatchelCapacityV41(
  progression: ProgressionLedgerV41,
  currentUnlocked: 3 | 6 | 9 = 3,
): 3 | 6 | 9 {
  let target: 3 | 6 | 9 = 3;
  if (progression.nightmareCleared) target = 6;
  if (progression.hellCleared || progression.tormentCleared) target = 9;
  return (Math.max(currentUnlocked, target) as 3 | 6 | 9);
}

export const ALL_6_SUNDER_RELICS_V41: readonly RelicCatalogDefinitionV41[] = Object.freeze([
  {
    relicDefId: 'v41_relic_sunder_phys',
    relicFamilyId: 'relic_sunder_phys',
    maxEquippedPerFamily: 1,
    label: '裂甲破免契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({ sunderElement: 'phys', physVuln: 0.12 }),
  },
  {
    relicDefId: 'v41_relic_sunder_fire',
    relicFamilyId: 'relic_sunder_fire',
    maxEquippedPerFamily: 1,
    label: '烬灭破免契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({ sunderElement: 'fire', resistances: [0, -35, 0, 0, 0, 0] as const }),
  },
  {
    relicDefId: 'v41_relic_sunder_cold',
    relicFamilyId: 'relic_sunder_cold',
    maxEquippedPerFamily: 1,
    label: '霜裂破免契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({ sunderElement: 'cold', resistances: [0, 0, -35, 0, 0, 0] as const }),
  },
  {
    relicDefId: 'v41_relic_sunder_light',
    relicFamilyId: 'relic_sunder_light',
    maxEquippedPerFamily: 1,
    label: '雷殛破免契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({ sunderElement: 'light', resistances: [0, 0, 0, -35, 0, 0] as const }),
  },
  {
    relicDefId: 'v41_relic_sunder_poison',
    relicFamilyId: 'relic_sunder_poison',
    maxEquippedPerFamily: 1,
    label: '瘟蚀破免契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({ sunderElement: 'poison', resistances: [0, 0, 0, 0, -35, 0] as const }),
  },
  {
    relicDefId: 'v41_relic_sunder_magic',
    relicFamilyId: 'relic_sunder_magic',
    maxEquippedPerFamily: 1,
    label: '破界奥术契石',
    size: 2,
    reqLevel: 60,
    isSunderRelic: true,
    payload: Object.freeze({
      sunderElement: 'magic',
      resistances: [0, 0, 0, 0, 0, -35] as const,
      incMaxManaPct: -0.08,
    }),
  },
]);

export const V41_STANDARD_RELIC_CATALOG: readonly RelicCatalogDefinitionV41[] = Object.freeze([
  // === Early Onboarding Small Charms (Lv.5..12, Size 1) ===
  {
    relicDefId: 'v41_relic_small_vitality', relicFamilyId: 'std_relic_life', maxEquippedPerFamily: 3,
    label: '生机护身骨片', size: 1, reqLevel: 5, payload: { flatMaxLife: 35 },
  },
  {
    relicDefId: 'v41_relic_small_ward', relicFamilyId: 'std_relic_allres', maxEquippedPerFamily: 3,
    label: '微光辟邪符石', size: 1, reqLevel: 10, payload: { resistances: [0, 6, 6, 6, 6, 6] },
  },
  {
    relicDefId: 'v41_relic_small_stride', relicFamilyId: 'std_relic_speed', maxEquippedPerFamily: 2,
    label: '逐风行者羽坠', size: 1, reqLevel: 12, payload: { moveSpeedPct: 6 },
  },
  {
    relicDefId: 'v41_relic_small_meditation', relicFamilyId: 'std_relic_mana', maxEquippedPerFamily: 3,
    label: '静思魔泉雕文', size: 1, reqLevel: 12, payload: { manaRegenPerSec: 1.6, flatMaxMana: 25 },
  },

  // === Mid-Game Chase Small Charms: Magic Find, Elemental Flat, Dual Speed & Sustain (Lv.16..22, Size 1) ===
  {
    relicDefId: 'v41_relic_small_fortune_mf', relicFamilyId: 'std_relic_mf', maxEquippedPerFamily: 3,
    label: '吉运寻宝小护符', size: 1, reqLevel: 16, payload: { magicFindPct: 14 },
  },
  {
    relicDefId: 'v41_relic_small_tri_elem', relicFamilyId: 'std_relic_elem_flat', maxEquippedPerFamily: 3,
    label: '三元凝晶小护符', size: 1, reqLevel: 18,
    payload: {
      spellAddedFlat: [0, 12, 12, 12, 0, 0],
      clawBodyFlat: [0, 12, 12, 12, 0, 0],
      globalIncByElement: [0, 0.07, 0.07, 0.07, 0, 0],
    },
  },
  {
    relicDefId: 'v41_relic_small_venom_arcane', relicFamilyId: 'std_relic_arcane_flat', maxEquippedPerFamily: 3,
    label: '冥毒秘辉小护符', size: 1, reqLevel: 18,
    payload: {
      spellAddedFlat: [0, 0, 0, 0, 14, 14],
      clawBodyFlat: [0, 0, 0, 0, 14, 0],
      globalIncByElement: [0, 0, 0, 0, 0.08, 0.08],
    },
  },
  {
    relicDefId: 'v41_relic_small_dual_haste', relicFamilyId: 'std_relic_dual_haste', maxEquippedPerFamily: 3,
    label: '迅捷双速小护符', size: 1, reqLevel: 20,
    payload: { globalIasPct: 6, globalFcrPct: 6, globalFhrPct: 6 },
  },
  {
    relicDefId: 'v41_relic_small_crimson_edge', relicFamilyId: 'std_relic_crimson_edge', maxEquippedPerFamily: 3,
    label: '嗜血锋锐小护符', size: 1, reqLevel: 22,
    payload: { lifeOnHit: 8, globalCritChance: 0.02 },
  },

  // === Mid-to-Late Grand Relics: Attributes, Summon/Construct & Class Mastery Skillers (Lv.24..34, Size 2) ===
  {
    relicDefId: 'v41_relic_grand_titan', relicFamilyId: 'std_relic_attr_str', maxEquippedPerFamily: 2,
    label: '古神巨力石板', size: 2, reqLevel: 24, payload: { permStats: { str: 10, vit: 6 }, flatMaxLife: 45 },
  },
  {
    relicDefId: 'v41_relic_grand_stalker', relicFamilyId: 'std_relic_attr_dex', maxEquippedPerFamily: 2,
    label: '暗林敏锐石板', size: 2, reqLevel: 24, payload: { permStats: { dex: 10, ene: 6 }, moveSpeedPct: 8 },
  },
  {
    relicDefId: 'v41_relic_grand_command', relicFamilyId: 'std_relic_command', maxEquippedPerFamily: 2,
    label: '万军统御圣碑', size: 2, reqLevel: 28, payload: { commandPerm: 16, flatMaxLife: 40 },
  },
  {
    relicDefId: 'v41_relic_grand_summon_pack', relicFamilyId: 'std_relic_summon_pack', maxEquippedPerFamily: 2,
    label: '群灵狂猎图腾板', size: 2, reqLevel: 28,
    payload: { summonDamageInc: 0.18, summonIasPct: 8, summonLifeInc: 0.15 },
  },
  {
    relicDefId: 'v41_relic_grand_construct_clock', relicFamilyId: 'std_relic_construct', maxEquippedPerFamily: 1,
    label: '巧匠星轨机关板', size: 2, reqLevel: 30,
    payload: { deploySpeedPct: 14, constructCapBonus: 1, flatMaxLife: 30 },
  },
  {
    relicDefId: 'v41_relic_grand_prismatic', relicFamilyId: 'std_relic_prism', maxEquippedPerFamily: 2,
    label: '赫拉迪姆棱彩方尖', size: 2, reqLevel: 32, payload: { resistances: [0, 12, 12, 12, 12, 12] },
  },
  {
    relicDefId: 'v41_relic_grand_skiller_arcane', relicFamilyId: 'std_relic_skiller', maxEquippedPerFamily: 2,
    label: '奥术秘传技能圣板', size: 2, reqLevel: 34,
    payload: {
      classPrimarySkills: { c1_elementalist: 1, c2_necromancer: 1, c3_astromancer: 1 },
      flatMaxMana: 35,
    },
  },
  {
    relicDefId: 'v41_relic_grand_skiller_martial', relicFamilyId: 'std_relic_skiller', maxEquippedPerFamily: 2,
    label: '圣武战魂技能圣板', size: 2, reqLevel: 34,
    payload: {
      classPrimarySkills: { c4_bloodsworn: 1, c5_paladin: 1, c6_assassin: 1 },
      flatMaxLife: 40,
    },
  },
  {
    relicDefId: 'v41_relic_grand_skiller_wild', relicFamilyId: 'std_relic_skiller', maxEquippedPerFamily: 2,
    label: '荒野巡猎技能圣板', size: 2, reqLevel: 34,
    payload: {
      classPrimarySkills: { c7_ranger: 1, c8_druid: 1 },
      flatMaxLife: 35,
      moveSpeedPct: 5,
    },
  },
  ...V46_SMALL_RELICS_4,
]);

export const ALL_RELIC_DEFINITIONS_V41: readonly RelicCatalogDefinitionV41[] = Object.freeze([
  ...ALL_6_SUNDER_RELICS_V41,
  ...V41_STANDARD_RELIC_CATALOG,
]);
export const ALL_28_RELIC_DEFINITIONS_V46 = ALL_RELIC_DEFINITIONS_V41;

export function instantiateSunderRelicV41(element: ElementV4, relicUid: string): RelicInstanceV41 {
  const def = ALL_6_SUNDER_RELICS_V41.find((r) => r.payload.sunderElement === element);
  if (!def) throw new Error(`UNKNOWN_SUNDER_ELEMENT_V41: ${element}`);
  return Object.freeze({ ...def, relicUid });
}

export function instantiateRelicByDefIdV41(relicDefId: string, relicUid: string): RelicInstanceV41 {
  const def = ALL_RELIC_DEFINITIONS_V41.find((r) => r.relicDefId === relicDefId);
  if (!def) throw new Error(`UNKNOWN_RELIC_DEF_V41: ${relicDefId}`);
  return Object.freeze({ ...def, relicUid });
}

export function buildSunderAuthorizedMaskV41(sunderElements: readonly ElementV4[]): SunderAuthorizedMaskV41 {
  const set = new Set<ElementV4>(sunderElements);
  return Object.freeze(V4_ELEMENTS.map((el) => set.has(el))) as unknown as SunderAuthorizedMaskV41;
}

export function resolveEntityHitAgainstMonsterWithSunderV41(params: {
  readonly attackerKind: 'hero' | 'summon' | 'construct' | 'mercenary';
  readonly attackerLevel: number;
  readonly preMitByElement: Vec6;
  readonly heroSunderMask: SunderAuthorizedMaskV41;
  readonly attackerOwnSourcePenetration?: Vec6;
  readonly targetResDebuff?: Vec6;
  readonly monsterResistances: Vec6;
  readonly monsterArmor?: number;
}): { readonly postResByElement: Vec6; readonly totalMitigatedDamage: number } {
  const inheritsSunder = params.attackerKind !== 'mercenary';
  return resolveResistancesAndArmorV4({
    preMitByElement: params.preMitByElement,
    attackerLevel: params.attackerLevel,
    sunderAuthorized: inheritsSunder ? params.heroSunderMask : [false, false, false, false, false, false],
    sourcePenetration: params.attackerOwnSourcePenetration,
    targetResDebuff: params.targetResDebuff,
    target: {
      isMonster: true,
      resistances: params.monsterResistances,
      armor: params.monsterArmor ?? 0,
      currentShield: 0,
      currentMana: 0,
      currentLife: 100000,
    },
  });
}

export function resolveIncomingPlayerHitWithLoadoutV41(params: {
  readonly preMitByElement: Vec6;
  readonly attackerLevel: number;
  readonly effectiveResistances: Vec6;
  readonly maxResCaps: Vec6;
  readonly liveArmor: number;
  readonly physDrPct: number;
  readonly physVuln: number;
}): { readonly postResByElement: Vec6; readonly totalMitigatedDamage: number } {
  return resolveResistancesAndArmorV4({
    preMitByElement: params.preMitByElement,
    attackerLevel: params.attackerLevel,
    target: {
      isMonster: false,
      resistances: params.effectiveResistances,
      playerMaxResCaps: params.maxResCaps,
      armor: params.liveArmor,
      physDr: params.physDrPct,
      vulnerabilityByElement: [params.physVuln, 0, 0, 0, 0, 0],
      currentShield: 0,
      currentMana: 0,
      currentLife: 100000,
    },
  });
}

export function auditRelicsAndSunderCatalogV41(): {
  readonly ok: boolean;
  readonly sunderCount: number;
  readonly standardRelicCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  if (ALL_6_SUNDER_RELICS_V41.length !== 6) errors.push(`Expected 6 sunder relics, got ${ALL_6_SUNDER_RELICS_V41.length}`);
  const coveredElems = new Set(ALL_6_SUNDER_RELICS_V41.map((r) => r.payload.sunderElement));
  for (const el of V4_ELEMENTS) {
    if (!coveredElems.has(el)) errors.push(`Missing sunder relic for element ${el} (${ELEMENT_INDEX_V4[el]})`);
  }
  const seenDefIds = new Set<string>();
  for (const r of ALL_RELIC_DEFINITIONS_V41) {
    if (seenDefIds.has(r.relicDefId)) errors.push(`Duplicate relicDefId ${r.relicDefId}`);
    seenDefIds.add(r.relicDefId);
    const p = r.payload;
    if (p.allPrimarySkills || p.primarySlotSkills || p.inheritanceSkillBonus) {
      errors.push(`Relic ${r.relicDefId} must not grant unbounded all-skill or slot-skill affixes`);
    }
    if (p.classPrimarySkills) {
      const vals = Object.values(p.classPrimarySkills).filter((v): v is number => typeof v === 'number');
      if (r.size !== 2 || r.reqLevel < 28 || r.maxEquippedPerFamily > 2 || vals.some((v) => v < 1 || v > 1)) {
        errors.push(`Skiller relic ${r.relicDefId} must be size 2, reqLevel>=28, familyCap<=2, bonus=+1`);
      }
    }
    for (const k of ['str', 'dex', 'vit', 'ene'] as const) {
      if ((p.permStats?.[k] ?? 0) < 0) errors.push(`Relic ${r.relicDefId} has negative permStat ${k}`);
    }
  }
  return {
    ok: errors.length === 0,
    sunderCount: ALL_6_SUNDER_RELICS_V41.length,
    standardRelicCount: V41_STANDARD_RELIC_CATALOG.length,
    errors,
  };
}
