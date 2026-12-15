/**
 * PerpetualDusk V4 · Rewritten Equipment Base Catalog (W / B / K / S)
 * Covers heterogeneous 1H weapons, 2H heavy weapons, bows, heavy & dual hand-crossbows,
 * javelins / twin knives / twin axes, light/round/tower shields (B), light/iron boots (K),
 * caster foci, and armor/jewelry slots with finite initial Forging Potential (FP).
 */

import type { BaseKindV4 } from '../contracts/index.js';
import type { OffHandCategoryV4, WeaponCategoryV4 } from '../compiler/equipmentEligibility.js';
import type { FourAttributesV4 } from '../progression/attributesAndCommand.js';

export type EquipSlotKindV4 =
  | 'mainHand'
  | 'offHand'
  | 'boots'
  | 'helm'
  | 'bodyArmor'
  | 'gloves'
  | 'belt'
  | 'amulet'
  | 'ring';

export interface ItemBaseDefinitionV4 {
  readonly baseId: string;
  readonly label: string;
  readonly equipSlot: EquipSlotKindV4;
  readonly category: WeaponCategoryV4 | OffHandCategoryV4 | 'light_boot' | 'iron_boot' | 'armor_piece' | 'jewelry';
  readonly actionBaseKind: BaseKindV4 | 'armor';
  readonly twoHanded: boolean;
  readonly reqLevel: number;
  readonly reqStats: Partial<FourAttributesV4>;
  readonly basePhys: number;
  readonly baseFrames: number;
  readonly baseArmor: number;
  readonly baseBlockChance: number;
  readonly initialFpMin: number;
  readonly initialFpMax: number;
  readonly vendorBuyGold: number;
  readonly tendencyTags: readonly string[];
}

export const V4_ITEM_BASES: readonly ItemBaseDefinitionV4[] = Object.freeze<readonly ItemBaseDefinitionV4[]>([
  // 1H Melee & Claws (W)
  { baseId: 'base_1h_broadsword', label: '誓约阔剑', equipSlot: 'mainHand', category: 'one_hand_sword', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { str: 12, dex: 12 }, basePhys: 86, baseFrames: 10, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 120, tendencyTags: ['melee', 'slash'] },
  { baseId: 'base_1h_waraxe', label: '裂骨战斧', equipSlot: 'mainHand', category: 'one_hand_axe', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { str: 16 }, basePhys: 92, baseFrames: 11, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 125, tendencyTags: ['melee', 'bleed'] },
  { baseId: 'base_1h_scepter', label: '圣堂权杖', equipSlot: 'mainHand', category: 'scepter', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { str: 14, ene: 12 }, basePhys: 82, baseFrames: 11, baseArmor: 0, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 130, tendencyTags: ['melee', 'holy'] },
  { baseId: 'base_1h_katar_claw', label: '暮影拳爪', equipSlot: 'mainHand', category: 'claw', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { dex: 16 }, basePhys: 80, baseFrames: 9, baseArmor: 0, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 125, tendencyTags: ['martial', 'melee'] },
  // 2H Heavy Melee (W)
  { baseId: 'base_2h_greatsword', label: '破军巨剑', equipSlot: 'mainHand', category: 'two_hand_sword', actionBaseKind: 'W', twoHanded: true, reqLevel: 1, reqStats: { str: 20, dex: 12 }, basePhys: 124, baseFrames: 14, baseArmor: 0, baseBlockChance: 0, initialFpMin: 24, initialFpMax: 36, vendorBuyGold: 180, tendencyTags: ['melee', 'two_handed', 'crit_tendency'] },
  { baseId: 'base_2h_maul', label: '撼地战槌', equipSlot: 'mainHand', category: 'two_hand_mace', actionBaseKind: 'W', twoHanded: true, reqLevel: 4, reqStats: { str: 24 }, basePhys: 132, baseFrames: 15, baseArmor: 0, baseBlockChance: 0, initialFpMin: 24, initialFpMax: 36, vendorBuyGold: 190, tendencyTags: ['melee', 'slam', 'two_handed'] },
  { baseId: 'base_2h_halberd', label: '横军长戟', equipSlot: 'mainHand', category: 'polearm', actionBaseKind: 'W', twoHanded: true, reqLevel: 4, reqStats: { str: 20, dex: 14 }, basePhys: 126, baseFrames: 14, baseArmor: 0, baseBlockChance: 0, initialFpMin: 24, initialFpMax: 36, vendorBuyGold: 185, tendencyTags: ['melee', 'sweep', 'two_handed'] },
  // Ranged Bows & Crossbows (W) + Quiver
  { baseId: 'base_2h_hunting_bow', label: '穿云猎弓', equipSlot: 'mainHand', category: 'bow', actionBaseKind: 'W', twoHanded: true, reqLevel: 1, reqStats: { dex: 18 }, basePhys: 94, baseFrames: 11, baseArmor: 0, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 150, tendencyTags: ['ranged', 'projectile'] },
  { baseId: 'base_2h_arbalest', label: '重装劲弩', equipSlot: 'mainHand', category: 'heavy_crossbow', actionBaseKind: 'W', twoHanded: true, reqLevel: 6, reqStats: { str: 18, dex: 20 }, basePhys: 128, baseFrames: 15, baseArmor: 0, baseBlockChance: 0, initialFpMin: 24, initialFpMax: 34, vendorBuyGold: 190, tendencyTags: ['ranged', 'projectile', 'crossbow_reload'] },
  { baseId: 'base_1h_hand_xbow', label: '逐风手弩', equipSlot: 'mainHand', category: 'hand_crossbow', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { dex: 16 }, basePhys: 78, baseFrames: 9, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 135, tendencyTags: ['ranged', 'projectile', 'dual_xbow_ok'] },
  { baseId: 'base_off_quiver', label: '风羽箭袋', equipSlot: 'offHand', category: 'quiver', actionBaseKind: 'armor', twoHanded: false, reqLevel: 1, reqStats: { dex: 12 }, basePhys: 0, baseFrames: 0, baseArmor: 15, baseBlockChance: 0, initialFpMin: 18, initialFpMax: 28, vendorBuyGold: 95, tendencyTags: ['ranged'] },
  // Throwing Weapons (W: Javelin, Twin Knives, Twin Returning Axes)
  { baseId: 'base_1h_javelin', label: '雷裂投枪', equipSlot: 'mainHand', category: 'javelin', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { str: 12, dex: 16 }, basePhys: 90, baseFrames: 10, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 135, tendencyTags: ['ranged', 'throwing', 'pierce'] },
  { baseId: 'base_1h_throw_knife', label: '疾影飞刀', equipSlot: 'mainHand', category: 'throwing_knife', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { dex: 18 }, basePhys: 76, baseFrames: 9, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 125, tendencyTags: ['ranged', 'throwing', 'twin_ok'] },
  { baseId: 'base_1h_throw_axe', label: '回锋飞斧', equipSlot: 'mainHand', category: 'throwing_axe', actionBaseKind: 'W', twoHanded: false, reqLevel: 1, reqStats: { str: 14, dex: 14 }, basePhys: 88, baseFrames: 10, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 135, tendencyTags: ['ranged', 'throwing', 'return_axe', 'twin_ok'] },
  // Caster Weapons & Foci (S)
  { baseId: 'base_1h_wand', label: '秘术法杖', equipSlot: 'mainHand', category: 'wand', actionBaseKind: 'S', twoHanded: false, reqLevel: 1, reqStats: { ene: 14 }, basePhys: 28, baseFrames: 14, baseArmor: 0, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 34, vendorBuyGold: 130, tendencyTags: ['spell', 'caster'] },
  { baseId: 'base_2h_elder_staff', label: '星穹长杖', equipSlot: 'mainHand', category: 'staff', actionBaseKind: 'S', twoHanded: true, reqLevel: 4, reqStats: { ene: 20 }, basePhys: 46, baseFrames: 14, baseArmor: 0, baseBlockChance: 0, initialFpMin: 24, initialFpMax: 36, vendorBuyGold: 175, tendencyTags: ['spell', 'caster', 'two_handed'] },
  { baseId: 'base_off_orb_focus', label: '聚能法球', equipSlot: 'offHand', category: 'caster_focus', actionBaseKind: 'S', twoHanded: false, reqLevel: 1, reqStats: { ene: 12 }, basePhys: 0, baseFrames: 0, baseArmor: 20, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 110, tendencyTags: ['spell', 'caster'] },
  // Shields with Independent Strike Base (B)
  { baseId: 'base_shield_light', label: '晨曦轻盾', equipSlot: 'offHand', category: 'shield', actionBaseKind: 'B', twoHanded: false, reqLevel: 1, reqStats: { str: 14 }, basePhys: 98, baseFrames: 10, baseArmor: 95, baseBlockChance: 0.28, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 140, tendencyTags: ['shield_attack', 'fast_shield'] },
  { baseId: 'base_shield_round', label: '反制圆盾', equipSlot: 'offHand', category: 'shield', actionBaseKind: 'B', twoHanded: false, reqLevel: 5, reqStats: { str: 20 }, basePhys: 114, baseFrames: 11, baseArmor: 145, baseBlockChance: 0.34, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 165, tendencyTags: ['shield_attack', 'counter_block'] },
  { baseId: 'base_shield_tower', label: '圣垒塔盾', equipSlot: 'offHand', category: 'shield', actionBaseKind: 'B', twoHanded: false, reqLevel: 10, reqStats: { str: 28 }, basePhys: 136, baseFrames: 12, baseArmor: 220, baseBlockChance: 0.40, initialFpMin: 24, initialFpMax: 36, vendorBuyGold: 210, tendencyTags: ['shield_attack', 'heavy_bastion'] },
  // Boots with Independent Kick Base (K)
  { baseId: 'base_boot_light', label: '疾风轻靴', equipSlot: 'boots', category: 'light_boot', actionBaseKind: 'K', twoHanded: false, reqLevel: 1, reqStats: { dex: 12 }, basePhys: 92, baseFrames: 9, baseArmor: 45, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 115, tendencyTags: ['kick', 'combo_kick'] },
  { baseId: 'base_boot_iron', label: '破阵铁靴', equipSlot: 'boots', category: 'iron_boot', actionBaseKind: 'K', twoHanded: false, reqLevel: 6, reqStats: { str: 18 }, basePhys: 122, baseFrames: 11, baseArmor: 95, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 150, tendencyTags: ['kick', 'heavy_kick'] },
  // Core Armor & Jewelry
  { baseId: 'base_armor_plate', label: '暮光胸甲', equipSlot: 'bodyArmor', category: 'armor_piece', actionBaseKind: 'armor', twoHanded: false, reqLevel: 1, reqStats: { str: 14 }, basePhys: 0, baseFrames: 0, baseArmor: 180, baseBlockChance: 0, initialFpMin: 22, initialFpMax: 34, vendorBuyGold: 160, tendencyTags: ['defense'] },
  { baseId: 'base_amulet_chronicle', label: '誓约护符', equipSlot: 'amulet', category: 'jewelry', actionBaseKind: 'armor', twoHanded: false, reqLevel: 1, reqStats: {}, basePhys: 0, baseFrames: 0, baseArmor: 0, baseBlockChance: 0, initialFpMin: 20, initialFpMax: 32, vendorBuyGold: 145, tendencyTags: ['utility', 'caster', 'command'] },
]);

export function getItemBaseByIdV4(baseId: string): ItemBaseDefinitionV4 | undefined {
  return V4_ITEM_BASES.find((b) => b.baseId === baseId);
}
