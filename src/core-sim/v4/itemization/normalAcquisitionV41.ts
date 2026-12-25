/**
 * PerpetualDusk V4.1 / V4.6 · Normal Difficulty Deterministic Acquisition Matrix & Formal Route Loadout Builder
 */

import type {
  EquipmentInstanceV41,
  HeroEquipSlotV41,
  NormalAcquisitionNodeV4,
  MasteryIdV4,
  RolledAffixInstanceV41,
} from '../contracts/index.js';
import { getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import { quantizeAffixScalarV41 } from './lootPipelineV41.js';
import { assertNoTestFixturesInFormalListV41 } from './m0FixturesV41.js';

export interface FormalNormalAcquisitionNodeV41 extends NormalAcquisitionNodeV4 {
  readonly firstVisibleStage: string;
  readonly worstCaseGoldCost: number;
  readonly grantedFormalBaseIds: readonly string[];
}

export const V41_NORMAL_ACQUISITION_NODES: readonly FormalNormalAcquisitionNodeV41[] = Object.freeze([
  { nodeId: 'N-M1', act: 1, category: 'milestone_points', label: '普通第一章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act1-Boss', worstCaseGoldCost: 0, grantedFormalBaseIds: [] },
  { nodeId: 'N-M2', act: 2, category: 'milestone_points', label: '普通第二章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act2-Boss', worstCaseGoldCost: 0, grantedFormalBaseIds: [] },
  { nodeId: 'N-M3', act: 3, category: 'milestone_points', label: '普通第三章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act3-Boss', worstCaseGoldCost: 0, grantedFormalBaseIds: [] },
  { nodeId: 'N-M4', act: 4, category: 'milestone_points', label: '普通第四章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act4-Boss', worstCaseGoldCost: 0, grantedFormalBaseIds: [] },
  { nodeId: 'N-M5', act: 5, category: 'milestone_points', label: '普通第五章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act5-Boss', worstCaseGoldCost: 0, grantedFormalBaseIds: [] },
  { nodeId: 'N-ACQ-CASTER-S', act: 1, category: 'weapon_or_offhand', label: '单手法杖/长杖与聚能法器确定性入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 240, grantedFormalBaseIds: ['v41_base_16_wand_norm', 'v41_base_17_staff_norm', 'v41_base_18_focus_norm'] },
  { nodeId: 'N-ACQ-MELEE-1H', act: 1, category: 'weapon_or_offhand', label: '阔剑/战斧/权杖/拳爪/短匕确定性入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 250, grantedFormalBaseIds: ['v41_base_01_broadsword_norm', 'v41_base_02_waraxe_norm', 'v41_base_03_scepter_norm', 'v41_base_04_claw_norm', 'v41_base_05_dagger_norm'] },
  { nodeId: 'N-ACQ-HEAVY-2H', act: 1, category: 'weapon_or_offhand', label: '双手巨剑/战槌/长戟确定性入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 190, grantedFormalBaseIds: ['v41_base_06_greatsword_norm', 'v41_base_07_maul_norm', 'v41_base_08_halberd_norm'] },
  { nodeId: 'N-ACQ-BOW-XBOW', act: 1, category: 'weapon_or_offhand', label: '猎弓/重弩/双持手弩与箭袋确定性入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 270, grantedFormalBaseIds: ['v41_base_09_bow_norm', 'v41_base_10_arbalest_norm', 'v41_base_11_hand_xbow_norm', 'v41_base_12_quiver_norm'] },
  { nodeId: 'N-ACQ-THROWING', act: 1, category: 'weapon_or_offhand', label: '投枪/成对飞刀/成对飞斧确定性入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 270, grantedFormalBaseIds: ['v41_base_13_javelin_norm', 'v41_base_14_throw_knife_norm', 'v41_base_15_throw_axe_norm'] },
  { nodeId: 'N-ACQ-SHIELD-B', act: 1, category: 'shield_or_boot', label: '轻盾/圆盾/塔盾独立 B 底材入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 210, grantedFormalBaseIds: ['v41_base_19_shield_light_norm', 'v41_base_20_shield_round_norm', 'v41_base_21_shield_tower_norm'] },
  { nodeId: 'N-ACQ-BOOT-K', act: 1, category: 'shield_or_boot', label: '轻靴/铁靴独立 K 底材入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 150, grantedFormalBaseIds: ['v41_base_22_boot_light_norm', 'v41_base_23_boot_iron_norm'] },
  { nodeId: 'N-ACQ-ARMOR-CROWN', act: 1, category: 'weapon_or_offhand', label: '重盔/灵契兽骨冠/胸甲/手套/腰带/首饰入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 295, grantedFormalBaseIds: ['v41_base_24_helm_heavy_norm', 'v41_base_25_spirit_crown_norm', 'v41_base_26_body_armor_norm', 'v41_base_27_gloves_norm', 'v41_base_28_belt_norm', 'v41_base_29_amulet_norm', 'v41_base_30_ring_norm'] },
  { nodeId: 'N-ACQ-MERCENARY', act: 2, category: 'mercenary', label: '第二章营地协同佣兵招募入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act2-Town', worstCaseGoldCost: 150, grantedFormalBaseIds: [] },
  { nodeId: 'N-ACQ-FP-PROC', act: 3, category: 'weapon_or_offhand', label: '第三章工坊确定性 T1/T2 局部强化与触发刻印入口', guaranteedSource: 'fp_deterministic_recipe', firstVisibleStage: 'Act3-Workshop', worstCaseGoldCost: 180, grantedFormalBaseIds: ['v41_base_26_body_armor_norm', 'v41_base_29_amulet_norm'] },
]);

function makeDeterministicNormalAffix(
  affixId: string,
  act: 1 | 2 | 3 | 4 | 5,
  level: number,
): RolledAffixInstanceV41 | null {
  const fam = getAffixFamilyByIdV41(affixId);
  if (!fam) return null;
  const wantTier: 1 | 2 = act >= 4 && level >= fam.tierReqLevels[1] ? 2 : 1;
  if (level < fam.tierReqLevels[wantTier - 1]) return null;
  const [lo, hi] = fam.tierRanges[wantTier - 1];
  const ratio = act === 1 ? 0.25 : act === 2 ? 0.55 : act === 3 ? 0.85 : act === 4 ? 0.55 : 0.90;
  const scalar = quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return Object.freeze({
    affixId: fam.affixId,
    scope: fam.scope,
    tier: wantTier,
    reqLevel: fam.tierReqLevels[wantTier - 1],
    payload: fam.buildPayload(scalar),
  });
}

function makeNormalRoutePiece(params: {
  readonly itemUid: string;
  readonly baseId: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly level: number;
  readonly affixIds: readonly string[];
}): EquipmentInstanceV41 {
  const base = getFormalBaseByIdV41(params.baseId);
  if (!base || base.tier !== 'normal' || base.isTestFixture) {
    throw new Error(`ILLEGAL_NORMAL_ROUTE_BASE: ${params.baseId}`);
  }
  const affixes: RolledAffixInstanceV41[] = [];
  for (const aid of params.affixIds) {
    const inst = makeDeterministicNormalAffix(aid, params.act, params.level);
    if (inst) affixes.push(inst);
  }
  const rarity = affixes.length === 0 ? 'normal' : affixes.length <= 2 ? 'magic' : 'rare';
  const fpSpent = affixes.length * 4;
  return Object.freeze({
    itemUid: params.itemUid,
    baseId: base.baseId,
    tier: 'normal',
    rarity,
    itemLevel: params.level,
    maxSockets: base.maxSockets,
    sockets: Array.from({ length: Math.min(2, base.maxSockets) }, () => ({ kind: 'empty' as const })),
    activeRunewordId: null,
    remainingFp: Math.max(0, base.initialFpMin - fpSpent),
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes,
    totalGoldInvested: base.vendorBuyGold + affixes.length * 90,
    totalDustInvested: affixes.length * 6,
    dropSalvageGold: 0,
    dropSalvageDust: 0,
  });
}

function selectRouteCarrierIds(masteryId: MasteryIdV4, act: 1 | 2 | 3 | 4 | 5): {
  readonly mhBase: string;
  readonly ohBase: string | null;
  readonly bootBase: string;
  readonly helmBase: string;
  readonly mhAffixes: readonly string[];
  readonly ohAffixes: readonly string[];
  readonly bootAffixes: readonly string[];
  readonly helmAffixes: readonly string[];
} {
  const wepAff = act >= 2 ? ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_phys', 'v41_aff_local_wep_ias'] : ['v41_aff_local_wep_ed'];
  const bootK = act >= 2 ? ['v41_aff_local_boot_ed', 'v41_aff_local_boot_ias'] : ['v41_aff_local_boot_ed'];
  if (masteryId === '4A') {
    return {
      mhBase: 'v41_base_01_broadsword_norm', ohBase: 'v41_base_02_waraxe_norm',
      bootBase: 'v41_base_23_boot_iron_norm', helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: wepAff, ohAffixes: wepAff, bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '4B' || masteryId === '4C') {
    return {
      mhBase: 'v41_base_07_maul_norm', ohBase: null,
      bootBase: 'v41_base_23_boot_iron_norm', helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: wepAff, ohAffixes: [], bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '5A' || masteryId === '5B' || masteryId === '5C') {
    const shBase = act >= 3 ? 'v41_base_21_shield_tower_norm' : 'v41_base_20_shield_round_norm';
    const shAff = act >= 2 ? ['v41_aff_local_shield_ed', 'v41_aff_local_shield_flat_phys', 'v41_aff_local_shield_block'] : ['v41_aff_local_shield_ed'];
    const mhAff = masteryId === '5C' ? ['v41_aff_loop_global_fcr', 'v41_aff_core_mana_regen'] : wepAff;
    return {
      mhBase: 'v41_base_03_scepter_norm', ohBase: shBase,
      bootBase: 'v41_base_23_boot_iron_norm', helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: mhAff, ohAffixes: shAff, bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '6B' || masteryId === '6C') {
    return {
      mhBase: 'v41_base_04_claw_norm', ohBase: 'v41_base_04_claw_norm',
      bootBase: masteryId === '6C' ? 'v41_base_22_boot_light_norm' : 'v41_base_23_boot_iron_norm',
      helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: wepAff, ohAffixes: wepAff, bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '7A') {
    const useDualXbow = act >= 3;
    return {
      mhBase: useDualXbow ? 'v41_base_11_hand_xbow_norm' : 'v41_base_09_bow_norm',
      ohBase: useDualXbow ? 'v41_base_11_hand_xbow_norm' : 'v41_base_12_quiver_norm',
      bootBase: 'v41_base_22_boot_light_norm', helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: wepAff, ohAffixes: useDualXbow ? wepAff : ['v41_aff_core_max_life'],
      bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '7B') {
    return {
      mhBase: 'v41_base_15_throw_axe_norm', ohBase: 'v41_base_15_throw_axe_norm',
      bootBase: 'v41_base_22_boot_light_norm', helmBase: 'v41_base_24_helm_heavy_norm',
      mhAffixes: wepAff, ohAffixes: wepAff, bootAffixes: bootK, helmAffixes: ['v41_aff_core_max_life'],
    };
  }
  if (masteryId === '8B') {
    return {
      mhBase: 'v41_base_17_staff_norm', ohBase: null,
      bootBase: 'v41_base_22_boot_light_norm', helmBase: 'v41_base_25_spirit_crown_norm',
      mhAffixes: ['v41_aff_core_max_mana'], ohAffixes: [], bootAffixes: bootK,
      helmAffixes: ['v41_aff_body_claw_scale', 'v41_aff_body_claw_flat_phys'],
    };
  }
  return {
    mhBase: 'v41_base_16_wand_norm', ohBase: 'v41_base_18_focus_norm',
    bootBase: 'v41_base_22_boot_light_norm', helmBase: 'v41_base_25_spirit_crown_norm',
    mhAffixes: ['v41_aff_loop_global_fcr', 'v41_aff_core_mana_regen'],
    ohAffixes: ['v41_aff_core_max_mana', 'v41_aff_sum_command_perm'],
    bootAffixes: ['v41_aff_core_max_life'],
    helmAffixes: ['v41_aff_sum_command_perm', 'v41_aff_core_max_life'],
  };
}

export function provisionNormalRouteFormalLoadoutV41(params: {
  readonly masteryId: MasteryIdV4;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly level: number;
  readonly uidPrefix?: string;
}): {
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly itemsList: readonly EquipmentInstanceV41[];
  readonly hasMercenary: boolean;
} {
  const { masteryId, act, level } = params;
  const pfx = params.uidPrefix ?? `norm_${masteryId}_a${act}`;
  const sel = selectRouteCarrierIds(masteryId, act);
  const eq: Partial<Record<HeroEquipSlotV41, EquipmentInstanceV41>> = {};

  eq.mainHand = makeNormalRoutePiece({ itemUid: `${pfx}_mh`, baseId: sel.mhBase, act, level, affixIds: sel.mhAffixes });
  if (sel.ohBase) {
    eq.offHand = makeNormalRoutePiece({ itemUid: `${pfx}_oh`, baseId: sel.ohBase, act, level, affixIds: sel.ohAffixes });
  }
  eq.helm = makeNormalRoutePiece({ itemUid: `${pfx}_helm`, baseId: sel.helmBase, act, level, affixIds: sel.helmAffixes });
  eq.bodyArmor = makeNormalRoutePiece({
    itemUid: `${pfx}_body`, baseId: 'v41_base_26_body_armor_norm', act, level,
    affixIds: masteryId === '8B' ? ['v41_aff_body_claw_scale', 'v41_aff_core_max_life'] : ['v41_aff_core_max_life', 'v41_aff_core_flat_armor'],
  });
  eq.gloves = makeNormalRoutePiece({
    itemUid: `${pfx}_gloves`, baseId: 'v41_base_27_gloves_norm', act, level,
    affixIds: masteryId === '6A' ? ['v41_aff_con_deploy_speed'] : masteryId === '8B' ? ['v41_aff_body_claw_flat_phys'] : ['v41_aff_core_max_life'],
  });
  eq.belt = makeNormalRoutePiece({
    itemUid: `${pfx}_belt`, baseId: 'v41_base_28_belt_norm', act, level,
    affixIds: ['v41_aff_core_max_life', 'v41_aff_core_res_fire'],
  });
  eq.boots = makeNormalRoutePiece({ itemUid: `${pfx}_boots`, baseId: sel.bootBase, act, level, affixIds: sel.bootAffixes });
  eq.amulet = makeNormalRoutePiece({
    itemUid: `${pfx}_amu`, baseId: 'v41_base_29_amulet_norm', act, level,
    affixIds: act >= 3 ? ['v41_aff_grant_onhit_arc', 'v41_aff_core_mana_regen'] : ['v41_aff_core_mana_regen'],
  });
  eq.ringLeft = makeNormalRoutePiece({
    itemUid: `${pfx}_ringL`, baseId: 'v41_base_30_ring_norm', act, level,
    affixIds: ['v41_aff_core_res_cold', 'v41_aff_core_max_life'],
  });
  eq.ringRight = makeNormalRoutePiece({
    itemUid: `${pfx}_ringR`, baseId: 'v41_base_30_ring_norm', act, level,
    affixIds: ['v41_aff_core_res_light', 'v41_aff_core_mana_regen'],
  });

  const itemsList = Object.values(eq).filter((x): x is EquipmentInstanceV41 => Boolean(x));
  assertNoTestFixturesInFormalListV41(itemsList);
  return { equippedBySlot: eq, itemsList, hasMercenary: act >= 2 };
}
