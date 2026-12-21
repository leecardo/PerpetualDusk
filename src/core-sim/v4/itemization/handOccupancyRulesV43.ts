/**
 * PerpetualDusk V4.3 · Dual-Wield Off-Hand Weapon Authorization, Paired-Hand Compatibility,
 * Legacy Save Safe Disabling & Disabled-Hand Induced Diagnostic Filter (Pure Zero-DOM).
 */

import type {
  CharacterBuildSpecV4,
  ClassIdV4,
  EquipmentInstanceV41,
  HeroEquipSlotV41,
  MasteryIdV4,
} from '../contracts/index.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export type DualWieldHandErrorCodeV43 =
  | 'DUAL_CROSSBOW_UNAUTHORIZED'
  | 'ILLEGAL_DUAL_THROWING_PAIR'
  | 'OFFHAND_WEAPON_CLASS_FORBIDDEN'
  | 'OFFHAND_DUAL_PAIR_MISMATCH';

const THROWING_WEAPON_CATS_V43 = new Set<string>(['javelin', 'throwing_knife', 'throwing_axe']);
const WARRIOR_OFFHAND_MELEE_CATS_V43 = new Set<string>(['one_hand_sword', 'one_hand_axe', 'one_hand_mace', 'dagger']);
const WARRIOR_MAINHAND_MELEE_CATS_V43 = new Set<string>([
  'one_hand_sword',
  'one_hand_axe',
  'one_hand_mace',
  'dagger',
  'scepter',
]);
const ASSASSIN_OFFHAND_CATS_V43 = new Set<string>(['claw', 'dagger', 'throwing_knife']);
const ASSASSIN_MELEE_PAIR_CATS_V43 = new Set<string>(['claw', 'dagger']);
const RANGER_OFFHAND_CATS_V43 = new Set<string>(['hand_crossbow', 'throwing_knife', 'throwing_axe']);
const DUAL_WIELD_CLASSES_V43 = new Set<ClassIdV4>(['c4_bloodsworn', 'c6_assassin', 'c7_ranger']);

export function canClassEquipWeaponCategoryInOffHandV43(
  category: string,
  primaryClassId?: ClassIdV4,
  primaryMasteryId?: MasteryIdV4,
  allowDualCrossbows?: boolean,
): boolean {
  if (category === 'hand_crossbow') {
    const xbowOk = allowDualCrossbows ?? primaryMasteryId === '7A';
    return xbowOk && (!primaryClassId || primaryClassId === 'c7_ranger');
  }
  if (!primaryClassId) {
    return category !== 'javelin' && category !== 'scepter' && category !== 'wand';
  }
  if (primaryClassId === 'c4_bloodsworn') return WARRIOR_OFFHAND_MELEE_CATS_V43.has(category);
  if (primaryClassId === 'c6_assassin') return ASSASSIN_OFFHAND_CATS_V43.has(category);
  if (primaryClassId === 'c7_ranger') return RANGER_OFFHAND_CATS_V43.has(category);
  return false;
}

export function canClassEquipBaseInHeroSlotV43(
  base: {
    readonly category: string;
    readonly actionBaseKind: string;
    readonly allowedHeroSlots: readonly HeroEquipSlotV41[];
  },
  slot: HeroEquipSlotV41,
  build: Pick<CharacterBuildSpecV4, 'primaryClassId' | 'primaryMasteryId'>,
): boolean {
  if (!base.allowedHeroSlots.includes(slot)) return false;
  if (slot === 'offHand' && base.actionBaseKind === 'W') {
    return canClassEquipWeaponCategoryInOffHandV43(
      base.category,
      build.primaryClassId,
      build.primaryMasteryId,
      build.primaryMasteryId === '7A',
    );
  }
  return true;
}

export function checkDualWieldWeaponPairErrorV43(params: {
  readonly mhCategory?: string;
  readonly mhIsWeapon: boolean;
  readonly mhTwoHanded?: boolean;
  readonly ohCategory?: string;
  readonly ohIsWeapon: boolean;
  readonly primaryClassId?: ClassIdV4;
  readonly allowDualCrossbows?: boolean;
}): { readonly code: DualWieldHandErrorCodeV43; readonly message: string } | null {
  if (!params.ohIsWeapon || !params.ohCategory) return null;
  const { mhCategory, mhIsWeapon, ohCategory, primaryClassId } = params;

  if (ohCategory === 'hand_crossbow' && !params.allowDualCrossbows) {
    return { code: 'DUAL_CROSSBOW_UNAUTHORIZED', message: '仅逐风游侠「穿云箭术」流派支持双持手弩' };
  }
  if (primaryClassId && !DUAL_WIELD_CLASSES_V43.has(primaryClassId)) {
    return {
      code: 'OFFHAND_WEAPON_CLASS_FORBIDDEN',
      message: '当前职业不支持副手双持兵刃，副手仅可穿戴法器、盾牌或箭袋',
    };
  }
  if (mhIsWeapon && mhCategory && (THROWING_WEAPON_CATS_V43.has(mhCategory) || THROWING_WEAPON_CATS_V43.has(ohCategory))) {
    const twinKnives = mhCategory === 'throwing_knife' && ohCategory === 'throwing_knife';
    const twinAxes = mhCategory === 'throwing_axe' && ohCategory === 'throwing_axe';
    if (!twinKnives && !twinAxes) {
      return { code: 'ILLEGAL_DUAL_THROWING_PAIR', message: '投掷双持仅限同类双飞刀或同类双飞斧，禁止异类混持' };
    }
  }
  if (!canClassEquipWeaponCategoryInOffHandV43(ohCategory, primaryClassId, undefined, params.allowDualCrossbows)) {
    return {
      code: 'OFFHAND_WEAPON_CLASS_FORBIDDEN',
      message: '当前职业流派不支持在副手双持该类型兵刃',
    };
  }
  if (!mhIsWeapon || !mhCategory || params.mhTwoHanded) {
    return {
      code: 'OFFHAND_DUAL_PAIR_MISMATCH',
      message: '副手双持兵刃需主手同时装备同体系单手武器（不可空主手或配法杖双持）',
    };
  }
  if ((ohCategory === 'hand_crossbow') !== (mhCategory === 'hand_crossbow')) {
    return { code: 'OFFHAND_DUAL_PAIR_MISMATCH', message: '手弩双持需主副手均为手弩，不可混搭其他兵刃' };
  }
  if (primaryClassId === 'c6_assassin' && ASSASSIN_MELEE_PAIR_CATS_V43.has(ohCategory) && !ASSASSIN_MELEE_PAIR_CATS_V43.has(mhCategory)) {
    return { code: 'OFFHAND_DUAL_PAIR_MISMATCH', message: '暮影刺客近战双持需主副手均为拳爪或短匕' };
  }
  if (primaryClassId === 'c4_bloodsworn' && !WARRIOR_MAINHAND_MELEE_CATS_V43.has(mhCategory)) {
    return { code: 'OFFHAND_DUAL_PAIR_MISMATCH', message: '血誓战士双持需主手装备单手近战兵刃' };
  }
  return null;
}

export function resolveLegacyOffHandForceDisableReasonV43(
  equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>,
  build: Pick<CharacterBuildSpecV4, 'primaryClassId' | 'primaryMasteryId'>,
  catalog: ItemCatalogLookupV41,
): string | null {
  const oh = equippedBySlot.offHand ? catalog.getBaseById(equippedBySlot.offHand.baseId) : undefined;
  if (!oh || oh.actionBaseKind !== 'W') return null;
  const mh = equippedBySlot.mainHand ? catalog.getBaseById(equippedBySlot.mainHand.baseId) : undefined;
  const err = checkDualWieldWeaponPairErrorV43({
    mhCategory: mh?.category,
    mhIsWeapon: mh?.actionBaseKind === 'W',
    mhTwoHanded: mh?.twoHanded,
    ohCategory: oh.category,
    ohIsWeapon: true,
    primaryClassId: build.primaryClassId,
    allowDualCrossbows: build.primaryMasteryId === '7A',
  });
  return err ? `未生效：${err.message}` : null;
}

export function shouldSmartUnloadCounterpartHandV43(params: {
  readonly targetSlot: 'mainHand' | 'offHand';
  readonly mhBase: { readonly category: string; readonly actionBaseKind: string; readonly twoHanded: boolean } | undefined;
  readonly ohBase: { readonly category: string; readonly actionBaseKind: string; readonly twoHanded: boolean } | undefined;
  readonly build?: Pick<CharacterBuildSpecV4, 'primaryClassId' | 'primaryMasteryId'>;
}): boolean {
  const { targetSlot, mhBase, ohBase, build } = params;
  if (!mhBase || !ohBase) return false;
  const quiverPair = (mhBase.category === 'bow' || mhBase.category === 'heavy_crossbow') && ohBase.category === 'quiver';
  if (mhBase.twoHanded && !quiverPair) return true;
  if (ohBase.actionBaseKind !== 'W') return false;
  const dwErr = checkDualWieldWeaponPairErrorV43({
    mhCategory: mhBase.category,
    mhIsWeapon: mhBase.actionBaseKind === 'W',
    mhTwoHanded: mhBase.twoHanded,
    ohCategory: ohBase.category,
    ohIsWeapon: true,
    primaryClassId: build?.primaryClassId,
    allowDualCrossbows: build ? build.primaryMasteryId === '7A' : true,
  });
  if (!dwErr) return false;
  if (targetSlot === 'mainHand') return true;
  return dwErr.code === 'ILLEGAL_DUAL_THROWING_PAIR';
}

export function isDisabledHandInducedIllegalDiagV43(
  diagCode: string,
  equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>,
  disabledHeroSlots: readonly HeroEquipSlotV41[],
): boolean {
  if (diagCode === 'DISABLED_UNMET_REQ') return true;
  if (disabledHeroSlots.includes('mainHand') && Boolean(equippedBySlot.mainHand)) {
    if (
      diagCode === 'UNARMED_SHIELD_UNAUTHORIZED' ||
      diagCode === 'OFFHAND_DUAL_PAIR_MISMATCH' ||
      diagCode === 'QUIVER_REQUIRES_BOW_OR_XBOW'
    ) {
      return true;
    }
  }
  if (disabledHeroSlots.includes('offHand') && Boolean(equippedBySlot.offHand)) {
    if (diagCode === 'OFFHAND_WEAPON_CLASS_FORBIDDEN' || diagCode === 'OFFHAND_DUAL_PAIR_MISMATCH') {
      return true;
    }
  }
  return false;
}
