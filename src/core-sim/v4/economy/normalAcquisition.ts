/**
 * PerpetualDusk V4 · Normal Difficulty Deterministic Acquisition Matrix (Acts 1..5)
 * Guarantees every build-enabling base, off-hand, shield B, boot K, 4 beast species,
 * construct kit, corpse/poison starter, FP proc recipe, and mercenary without random rare drops.
 */

import type { NormalAcquisitionNodeV4 } from '../contracts/index.js';

export interface DetailedNormalAcquisitionNodeV4 extends NormalAcquisitionNodeV4 {
  readonly firstVisibleStage: string;
  readonly worstCaseGoldCost: number;
  readonly replacementGoldCost: number;
  readonly grantedBaseIds: readonly string[];
}

export const V4_DETAILED_NORMAL_ACQUISITION_NODES: readonly DetailedNormalAcquisitionNodeV4[] = Object.freeze([
  { nodeId: 'N-M1', act: 1, category: 'milestone_points', label: '普通第一章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act1-Boss', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: [] },
  { nodeId: 'N-M2', act: 2, category: 'milestone_points', label: '普通第二章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act2-Boss', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: [] },
  { nodeId: 'N-M3', act: 3, category: 'milestone_points', label: '普通第三章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act3-Boss', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: [] },
  { nodeId: 'N-M4', act: 4, category: 'milestone_points', label: '普通第四章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act4-Boss', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: [] },
  { nodeId: 'N-M5', act: 5, category: 'milestone_points', label: '普通第五章首通里程碑 (+2主/+1副)', guaranteedSource: 'first_clear_reward', grantsMilestonePoints: true, firstVisibleStage: 'Act5-Boss', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: [] },
  { nodeId: 'N-ACQ-CASTER-FOCUS', act: 1, category: 'weapon_or_offhand', label: '学徒法杖与聚能副手法器保底入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 240, replacementGoldCost: 110, grantedBaseIds: ['base_1h_wand', 'base_off_orb_focus', 'base_2h_elder_staff'] },
  { nodeId: 'N-ACQ-DUAL-MELEE', act: 1, category: 'weapon_or_offhand', label: '异质双持副手刀剑/战斧与双爪保底入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 250, replacementGoldCost: 120, grantedBaseIds: ['base_1h_broadsword', 'base_1h_waraxe', 'base_1h_katar_claw'] },
  { nodeId: 'N-ACQ-HEAVY-2H', act: 1, category: 'weapon_or_offhand', label: '双手巨剑/战槌/长戟保底入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 190, replacementGoldCost: 180, grantedBaseIds: ['base_2h_greatsword', 'base_2h_maul', 'base_2h_halberd'] },
  { nodeId: 'N-ACQ-BOW-DUALXBOW', act: 1, category: 'weapon_or_offhand', label: '猎弓/重弩/双持手弩与箭袋保底入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 270, replacementGoldCost: 135, grantedBaseIds: ['base_2h_hunting_bow', 'base_2h_arbalest', 'base_1h_hand_xbow', 'base_off_quiver'] },
  { nodeId: 'N-ACQ-THROWING-SET', act: 1, category: 'weapon_or_offhand', label: '投枪/成对飞刀/成对飞斧保底入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 270, replacementGoldCost: 135, grantedBaseIds: ['base_1h_javelin', 'base_1h_throw_knife', 'base_1h_throw_axe'] },
  { nodeId: 'N-ACQ-SHIELD-BASE', act: 1, category: 'shield_or_boot', label: '轻盾/圆盾/塔盾独立 B 打击底材入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 210, replacementGoldCost: 140, grantedBaseIds: ['base_shield_light', 'base_shield_round', 'base_shield_tower'] },
  { nodeId: 'N-ACQ-BOOT-BASE', act: 1, category: 'shield_or_boot', label: '轻靴连踢/铁靴重踢独立 K 底材入口', guaranteedSource: 'town_vendor', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 150, replacementGoldCost: 115, grantedBaseIds: ['base_boot_light', 'base_boot_iron'] },
  { nodeId: 'N-ACQ-UNDEAD-BONE', act: 1, category: 'summon_or_construct', label: '死灵骨材重启与白骨/铁壁/血肉魔像契约入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: ['base_1h_wand', 'base_off_orb_focus'] },
  { nodeId: 'N-ACQ-CORPSE-POISON', act: 1, category: 'ailment_or_corpse', label: '无尸主动造尸媒介与基础瘟毒施放入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: ['base_1h_wand', 'base_off_orb_focus'] },
  { nodeId: 'N-ACQ-CONSTRUCT-KIT', act: 1, category: 'summon_or_construct', label: '雷火哨卫/冰毒陷阱/地雷/飞刃基础机关入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act1-Town', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: ['base_1h_katar_claw'] },
  { nodeId: 'N-ACQ-BEAST-PACK', act: 2, category: 'summon_or_construct', label: '猎狼/护卫熊/渡鸦/藤蔓四物种自然契约入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act2-Town', worstCaseGoldCost: 0, replacementGoldCost: 0, grantedBaseIds: ['base_2h_elder_staff'] },
  { nodeId: 'N-ACQ-MERCENARY', act: 2, category: 'mercenary', label: '营地可协同佣兵招募与定时复苏契约入口', guaranteedSource: 'town_contract', firstVisibleStage: 'Act2-Town', worstCaseGoldCost: 150, replacementGoldCost: 50, grantedBaseIds: [] },
  { nodeId: 'N-ACQ-FP-ELEM-PROC', act: 3, category: 'weapon_or_offhand', label: '有限 FP 工坊基础命中施法/法盾/自燃配方入口', guaranteedSource: 'fp_deterministic_recipe', firstVisibleStage: 'Act3-Workshop', worstCaseGoldCost: 130, replacementGoldCost: 130, grantedBaseIds: ['base_armor_plate', 'base_amulet_chronicle'] },
]);

export const V4_NORMAL_ACQUISITION_NODES: readonly NormalAcquisitionNodeV4[] = V4_DETAILED_NORMAL_ACQUISITION_NODES;

export interface DeterministicNormalKitV4 {
  readonly mainHandBaseId: string;
  readonly offHandBaseId: string | null;
  readonly bootBaseId: string;
  readonly weaponMainPhys: number;
  readonly weaponOffPhys: number;
  readonly equippedShieldPhys: number;
  readonly equippedBootPhys: number;
  readonly hasMercenary: boolean;
}

export function provisionDeterministicNormalKitV4(
  masteryId: string,
  actNumber: 1 | 2 | 3 | 4 | 5,
): DeterministicNormalKitV4 {
  const actScale = 1 + (actNumber - 1) * 0.22;
  const scale = (v: number) => Math.round(v * actScale);

  if (masteryId === '4A') {
    return { mainHandBaseId: 'base_1h_broadsword', offHandBaseId: 'base_1h_waraxe', bootBaseId: 'base_boot_iron', weaponMainPhys: scale(86), weaponOffPhys: scale(92), equippedShieldPhys: 0, equippedBootPhys: scale(110), hasMercenary: actNumber >= 2 };
  }
  if (masteryId === '4B' || masteryId === '4C') {
    return { mainHandBaseId: 'base_2h_maul', offHandBaseId: null, bootBaseId: 'base_boot_iron', weaponMainPhys: scale(130), weaponOffPhys: 0, equippedShieldPhys: 0, equippedBootPhys: scale(110), hasMercenary: actNumber >= 2 };
  }
  if (masteryId === '5B') {
    const shId = actNumber >= 3 ? 'base_shield_tower' : 'base_shield_light';
    return { mainHandBaseId: 'base_1h_scepter', offHandBaseId: shId, bootBaseId: 'base_boot_iron', weaponMainPhys: scale(82), weaponOffPhys: 0, equippedShieldPhys: scale(120), equippedBootPhys: scale(110), hasMercenary: actNumber >= 2 };
  }
  if (masteryId === '6B') {
    return { mainHandBaseId: 'base_1h_katar_claw', offHandBaseId: 'base_1h_katar_claw', bootBaseId: 'base_boot_iron', weaponMainPhys: scale(80), weaponOffPhys: scale(80), equippedShieldPhys: 0, equippedBootPhys: scale(122), hasMercenary: actNumber >= 2 };
  }
  if (masteryId === '7A') {
    return { mainHandBaseId: 'base_2h_hunting_bow', offHandBaseId: 'base_off_quiver', bootBaseId: 'base_boot_light', weaponMainPhys: scale(94), weaponOffPhys: 0, equippedShieldPhys: 0, equippedBootPhys: scale(92), hasMercenary: actNumber >= 2 };
  }
  if (masteryId === '7B') {
    return { mainHandBaseId: 'base_1h_throw_axe', offHandBaseId: 'base_1h_throw_axe', bootBaseId: 'base_boot_light', weaponMainPhys: scale(88), weaponOffPhys: scale(88), equippedShieldPhys: 0, equippedBootPhys: scale(92), hasMercenary: actNumber >= 2 };
  }
  // Casters / Summoners / Traps / Morph (1A, 1B, 2A, 2B, 3A, 3B, 5A, 6A, 8A, 8B, 8C)
  return { mainHandBaseId: 'base_1h_wand', offHandBaseId: 'base_off_orb_focus', bootBaseId: 'base_boot_light', weaponMainPhys: scale(45), weaponOffPhys: 0, equippedShieldPhys: 0, equippedBootPhys: scale(92), hasMercenary: actNumber >= 2 };
}
