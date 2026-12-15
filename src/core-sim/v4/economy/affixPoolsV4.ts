/**
 * PerpetualDusk V4 · Scoped Local vs Global Equipment Affix Pools
 * Enforces strict separation between local weapon/shield/boot stats and global modifiers.
 */

import type { EquipSlotKindV4 } from './itemBasesV4.js';

export type AffixScopeV4 = 'local_weapon' | 'local_shield' | 'local_boot' | 'global_character' | 'summon_whitelist' | 'construct_whitelist' | 'granted_mechanism';

export interface AffixDefinitionV4 {
  readonly affixId: string;
  readonly label: string;
  readonly slotType: 'prefix' | 'suffix';
  readonly scope: AffixScopeV4;
  readonly allowedEquipSlots: readonly EquipSlotKindV4[];
  readonly maxTier: 5;
  readonly tierValues: readonly [number, number, number, number, number];
  readonly fpCraftCost: number;
  readonly goldCraftCost: number;
  readonly dustCraftCost: number;
}

export const V4_AFFIX_POOL: readonly AffixDefinitionV4[] = Object.freeze<readonly AffixDefinitionV4[]>([
  { affixId: 'aff_local_weapon_ed', label: '锋锐之（本手局部物理增强）', slotType: 'prefix', scope: 'local_weapon', allowedEquipSlots: ['mainHand', 'offHand'], maxTier: 5, tierValues: [0.20, 0.40, 0.65, 0.95, 1.30], fpCraftCost: 5, goldCraftCost: 80, dustCraftCost: 6 },
  { affixId: 'aff_local_weapon_ias', label: '迅捷之（本手局部攻速%）', slotType: 'suffix', scope: 'local_weapon', allowedEquipSlots: ['mainHand', 'offHand'], maxTier: 5, tierValues: [10, 15, 20, 25, 35], fpCraftCost: 5, goldCraftCost: 85, dustCraftCost: 6 },
  { affixId: 'aff_local_shield_ed', label: '坚垒之（盾牌局部打击与护甲增强）', slotType: 'prefix', scope: 'local_shield', allowedEquipSlots: ['offHand'], maxTier: 5, tierValues: [0.25, 0.45, 0.70, 1.00, 1.35], fpCraftCost: 5, goldCraftCost: 80, dustCraftCost: 6 },
  { affixId: 'aff_local_boot_ed', label: '铁胫之（靴子局部踢击增强）', slotType: 'prefix', scope: 'local_boot', allowedEquipSlots: ['boots'], maxTier: 5, tierValues: [0.25, 0.45, 0.70, 1.00, 1.35], fpCraftCost: 5, goldCraftCost: 75, dustCraftCost: 6 },
  { affixId: 'aff_global_fcr', label: '奥术流转（全局施法速度%）', slotType: 'suffix', scope: 'global_character', allowedEquipSlots: ['mainHand', 'offHand', 'amulet', 'ring'], maxTier: 5, tierValues: [10, 15, 22, 30, 40], fpCraftCost: 5, goldCraftCost: 90, dustCraftCost: 7 },
  { affixId: 'aff_global_deploy_speed', label: '机巧布设（机关部署速度%）', slotType: 'suffix', scope: 'construct_whitelist', allowedEquipSlots: ['mainHand', 'gloves', 'amulet'], maxTier: 5, tierValues: [12, 18, 26, 35, 45], fpCraftCost: 5, goldCraftCost: 85, dustCraftCost: 6 },
  { affixId: 'aff_perm_command', label: '统帅威仪（永久统御点数）', slotType: 'prefix', scope: 'summon_whitelist', allowedEquipSlots: ['mainHand', 'offHand', 'helm', 'amulet'], maxTier: 5, tierValues: [10, 20, 32, 46, 65], fpCraftCost: 6, goldCraftCost: 100, dustCraftCost: 8 },
  { affixId: 'aff_global_max_life', label: '强健体魄（最大生命附加）', slotType: 'prefix', scope: 'global_character', allowedEquipSlots: ['bodyArmor', 'helm', 'belt', 'offHand', 'boots'], maxTier: 5, tierValues: [35, 65, 100, 145, 200], fpCraftCost: 4, goldCraftCost: 70, dustCraftCost: 5 },
  { affixId: 'aff_global_mana_regen', label: '冥想源泉（每秒固定回蓝）', slotType: 'suffix', scope: 'global_character', allowedEquipSlots: ['offHand', 'amulet', 'ring', 'helm'], maxTier: 5, tierValues: [1.5, 2.8, 4.2, 6.0, 8.5], fpCraftCost: 4, goldCraftCost: 70, dustCraftCost: 5 },
  { affixId: 'aff_stage2_phys_to_fire', label: '炽燃锻钢（阶段2物理转火）', slotType: 'prefix', scope: 'global_character', allowedEquipSlots: ['gloves', 'mainHand', 'amulet'], maxTier: 5, tierValues: [0.15, 0.25, 0.35, 0.45, 0.50], fpCraftCost: 6, goldCraftCost: 110, dustCraftCost: 9 },
  { affixId: 'aff_grant_onhit_bolt', label: '雷鸣刻印（命中独立触发电弧）', slotType: 'suffix', scope: 'granted_mechanism', allowedEquipSlots: ['mainHand', 'amulet', 'ring'], maxTier: 5, tierValues: [25, 40, 60, 85, 120], fpCraftCost: 7, goldCraftCost: 130, dustCraftCost: 10 },
  { affixId: 'aff_grant_self_burn', label: '灰烬苦修（激活自燃迟滞光环）', slotType: 'prefix', scope: 'granted_mechanism', allowedEquipSlots: ['bodyArmor', 'offHand'], maxTier: 5, tierValues: [12, 20, 30, 44, 62], fpCraftCost: 7, goldCraftCost: 130, dustCraftCost: 10 },
]);

export function getAffixByIdV4(affixId: string): AffixDefinitionV4 | undefined {
  return V4_AFFIX_POOL.find((a) => a.affixId === affixId);
}
