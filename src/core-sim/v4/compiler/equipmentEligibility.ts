/**
 * PerpetualDusk V4 · Gear Wear Requirements (Acyclic X_perm) & Action Base Loadout Eligibility
 */

import type { BaseKindV4, ClassIdV4, Vec6 } from '../contracts/index.js';
import { checkDualWieldWeaponPairErrorV43 } from '../itemization/handOccupancyRulesV43.js';
import type { FourAttributesV4 } from '../progression/attributesAndCommand.js';

export type WeaponCategoryV4 =
  | 'one_hand_sword'
  | 'one_hand_axe'
  | 'one_hand_mace'
  | 'scepter'
  | 'dagger'
  | 'claw'
  | 'wand'
  | 'two_hand_sword'
  | 'two_hand_axe'
  | 'two_hand_mace'
  | 'polearm'
  | 'spear_melee'
  | 'staff'
  | 'bow'
  | 'heavy_crossbow'
  | 'hand_crossbow'
  | 'javelin'
  | 'throwing_knife'
  | 'throwing_axe';

export type OffHandCategoryV4 = 'shield' | 'caster_focus' | 'quiver';

export interface EquippedHandItemV4 {
  readonly itemId: string;
  readonly slotKind: 'weapon' | 'offhand';
  readonly category: WeaponCategoryV4 | OffHandCategoryV4;
  readonly twoHanded?: boolean;
  readonly reqLevel?: number;
  readonly reqStats?: Partial<FourAttributesV4>;
  readonly permAttrBonuses?: Partial<FourAttributesV4>;
  readonly basePhys?: number;
  readonly localEd?: number;
  readonly localFlat?: Vec6;
  readonly localIasPct?: number;
  readonly localCritChance?: number;
  readonly blockChance?: number;
}

export interface EquippedBootsItemV4 {
  readonly itemId: string;
  readonly bootStyle: 'light_boot' | 'iron_boot';
  readonly reqLevel?: number;
  readonly reqStats?: Partial<FourAttributesV4>;
  readonly baseKickPhys: number;
  readonly localBootEd?: number;
  readonly bootFlat?: Vec6;
}

export interface EquipmentLoadoutV4 {
  readonly mainHand?: EquippedHandItemV4;
  readonly offHand?: EquippedHandItemV4;
  readonly boots?: EquippedBootsItemV4;
  readonly primaryClassId?: ClassIdV4;
  readonly allowUnarmedMainWithShield?: boolean;
  readonly allowDualCrossbows?: boolean;
  readonly allowShapeshiftClawBody?: boolean;
}

export interface EquipmentIssueV4 {
  readonly severity: 'illegal' | 'incomplete';
  readonly slot: 'mainHand' | 'offHand' | 'boots' | 'loadout';
  readonly code: string;
  readonly remediation: string;
}

const TWO_HAND_CATEGORIES = new Set<string>([
  'two_hand_sword', 'two_hand_axe', 'two_hand_mace', 'polearm', 'spear_melee', 'staff', 'bow', 'heavy_crossbow',
]);
const THROWING_CATEGORIES = new Set<string>(['javelin', 'throwing_knife', 'throwing_axe']);

function checkItemReq(
  slot: 'mainHand' | 'offHand' | 'boots',
  reqLevel: number | undefined,
  reqStats: Partial<FourAttributesV4> | undefined,
  level: number,
  permWithoutSelf: FourAttributesV4,
  issues: EquipmentIssueV4[],
): void {
  if (reqLevel && level < reqLevel) {
    issues.push({
      severity: 'illegal',
      slot,
      code: 'REQ_LEVEL_UNMET',
      remediation: `${slot} 需要角色等级 ${reqLevel}（当前 ${level}）`,
    });
  }
  if (!reqStats) return;
  for (const k of ['str', 'dex', 'vit', 'ene'] as const) {
    const need = reqStats[k] ?? 0;
    if (need > permWithoutSelf[k]) {
      issues.push({
        severity: 'illegal',
        slot,
        code: `REQ_${k.toUpperCase()}_UNMET`,
        remediation: `${slot} 需要永久 ${k.toUpperCase()} >= ${need}（不含自身词缀与临时增益为 ${permWithoutSelf[k]}）`,
      });
    }
  }
}

export function validateLoadoutOccupancyV4(
  loadout: EquipmentLoadoutV4,
  level: number,
  totalPermStats: FourAttributesV4,
): readonly EquipmentIssueV4[] {
  const issues: EquipmentIssueV4[] = [];
  const mh = loadout.mainHand;
  const oh = loadout.offHand;

  if (mh) {
    const withoutSelf: FourAttributesV4 = {
      str: totalPermStats.str - (mh.permAttrBonuses?.str ?? 0),
      dex: totalPermStats.dex - (mh.permAttrBonuses?.dex ?? 0),
      vit: totalPermStats.vit - (mh.permAttrBonuses?.vit ?? 0),
      ene: totalPermStats.ene - (mh.permAttrBonuses?.ene ?? 0),
    };
    checkItemReq('mainHand', mh.reqLevel, mh.reqStats, level, withoutSelf, issues);
  }
  if (oh) {
    const withoutSelf: FourAttributesV4 = {
      str: totalPermStats.str - (oh.permAttrBonuses?.str ?? 0),
      dex: totalPermStats.dex - (oh.permAttrBonuses?.dex ?? 0),
      vit: totalPermStats.vit - (oh.permAttrBonuses?.vit ?? 0),
      ene: totalPermStats.ene - (oh.permAttrBonuses?.ene ?? 0),
    };
    checkItemReq('offHand', oh.reqLevel, oh.reqStats, level, withoutSelf, issues);
  }
  if (loadout.boots) {
    checkItemReq('boots', loadout.boots.reqLevel, loadout.boots.reqStats, level, totalPermStats, issues);
  }

  if (mh?.category === 'shield') {
    issues.push({ severity: 'illegal', slot: 'mainHand', code: 'DUAL_OR_MAIN_SHIELD_FORBIDDEN', remediation: '主手不允许装备盾牌（不开放双盾）' });
  }
  const mhIs2H = Boolean(mh && (mh.twoHanded || TWO_HAND_CATEGORIES.has(mh.category)));
  const archeryWithQuiver =
    Boolean(mh && (mh.category === 'bow' || mh.category === 'heavy_crossbow' || mh.category === 'hand_crossbow')) &&
    oh?.category === 'quiver';
  if (mhIs2H && oh && !archeryWithQuiver) {
    issues.push({ severity: 'illegal', slot: 'offHand', code: 'TWO_HAND_OFFHAND_CONFLICT', remediation: '双手武器占位冲突：弓弩仅允许搭配箭袋，其余双手武器需卸下副手' });
  } else if (oh?.category === 'quiver' && !archeryWithQuiver) {
    issues.push({ severity: 'illegal', slot: 'offHand', code: 'QUIVER_REQUIRES_BOW_OR_XBOW', remediation: '箭袋仅可搭配猎弓、重弩或手弩' });
  }
  if (!mh && oh?.category === 'shield' && !loadout.allowUnarmedMainWithShield) {
    issues.push({ severity: 'illegal', slot: 'mainHand', code: 'UNARMED_SHIELD_UNAUTHORIZED', remediation: '空主手持盾需专项授权，请装备主手武器或启用空手持盾专项' });
  }
  const dwErr = checkDualWieldWeaponPairErrorV43({
    mhCategory: mh?.category,
    mhIsWeapon: Boolean(mh && mh.slotKind === 'weapon' && mh.category !== 'wand' && mh.category !== 'staff'),
    mhTwoHanded: mhIs2H,
    ohCategory: oh?.category,
    ohIsWeapon: Boolean(oh && oh.slotKind === 'weapon' && oh.category !== 'wand' && oh.category !== 'staff'),
    primaryClassId: loadout.primaryClassId,
    allowDualCrossbows: loadout.allowDualCrossbows,
  });
  if (dwErr) {
    issues.push({ severity: 'illegal', slot: 'offHand', code: dwErr.code, remediation: dwErr.message });
  }
  return issues;
}

export function checkActionBaseLoadoutReadyV4(
  requiredBase: BaseKindV4,
  actionTags: readonly string[],
  loadout: EquipmentLoadoutV4,
): EquipmentIssueV4 | null {
  if (requiredBase === 'S') return null;
  if (requiredBase === 'B') {
    if (loadout.offHand?.category !== 'shield') {
      return { severity: 'incomplete', slot: 'offHand', code: 'MISSING_SHIELD_FOR_B', remediation: '盾击动作 B 需要副手佩戴真实盾牌（可通过普通第一章 N-ACQ-SHIELD-BASE 取得）' };
    }
    return null;
  }
  if (requiredBase === 'K') {
    if (!loadout.boots) {
      return { severity: 'incomplete', slot: 'boots', code: 'MISSING_BOOTS_FOR_K', remediation: '靴术动作 K 需要穿戴轻靴或铁靴底材（可通过普通第一章 N-ACQ-BOOT-BASE 取得）' };
    }
    return null;
  }
  if (requiredBase === 'C') {
    if (!loadout.allowShapeshiftClawBody) {
      return { severity: 'illegal', slot: 'loadout', code: 'CLAW_BODY_UNAUTHORIZED', remediation: '变形兽爪仅限野性变形主专精使用（副修不授予变形兽爪权限）' };
    }
    return null;
  }
  if (actionTags.includes('inherited_tactic')) {
    return !loadout.mainHand
      ? { severity: 'incomplete', slot: 'mainHand', code: 'MISSING_WEAPON_FOR_W', remediation: '战术武器动作需要装备主手武器' }
      : null;
  }
  if (!loadout.mainHand || loadout.mainHand.category === 'wand' || loadout.mainHand.category === 'staff') {
    return { severity: 'incomplete', slot: 'mainHand', code: 'MISSING_WEAPON_FOR_W', remediation: '武器动作 W 需要装备主手合法物理兵刃（魔杖与长杖为法系 S 底材）' };
  }
  if (actionTags.includes('two_handed') && !Boolean(loadout.mainHand.twoHanded || TWO_HAND_CATEGORIES.has(loadout.mainHand.category))) {
    return { severity: 'incomplete', slot: 'mainHand', code: 'MISSING_TWO_HAND_WEAPON', remediation: '巨武动作需要主手装备双手武器底材' };
  }
  if (actionTags.includes('throwing') && !THROWING_CATEGORIES.has(loadout.mainHand.category)) {
    return { severity: 'incomplete', slot: 'mainHand', code: 'MISSING_THROWING_WEAPON', remediation: '投掷动作需要投枪/飞刀/飞斧底材（长矛近战不可替代投枪弹体；见 N-ACQ-THROWING-SET）' };
  }
  if (actionTags.includes('ranged') && !actionTags.includes('throwing') &&
      !['bow', 'heavy_crossbow', 'hand_crossbow'].includes(loadout.mainHand.category)) {
    return { severity: 'incomplete', slot: 'mainHand', code: 'MISSING_BOW_OR_CROSSBOW', remediation: '箭术动作需要主手装备弓、重弩或手弩；可穿戴其他武器，但不能用其释放箭术技能' };
  }
  return null;
}
