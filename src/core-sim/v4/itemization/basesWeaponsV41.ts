/**
 * PerpetualDusk V4.1 · Formal Weapon, Offhand Focus & Quiver 3-Tier Base Catalog
 * Prototypes 01..18 x 3 Tiers (normal / exceptional / elite) = 54 Unique Base Definitions.
 * Scaling baseline (docs/v4.1/01): Phys 1.00x / 1.65x / 2.45x, Armor 1.00x / 1.75x / 2.70x.
 */

import type {
  BaseKindV4,
  EquipmentStatPayloadV41,
  FourAttrMapV41,
  HeroEquipSlotV41,
  ItemBaseCategoryV41,
  ItemBaseDefinitionV41,
  ItemTierV41,
  MercEquipSlotV41,
  SocketHostContextV41,
} from '../contracts/index.js';

export interface ThreeTierPrototypeSeedV41 {
  readonly protoNum: string;
  readonly key: string;
  readonly names: readonly [string, string, string];
  readonly heroSlots: readonly HeroEquipSlotV41[];
  readonly mercSlots?: readonly MercEquipSlotV41[];
  readonly category: ItemBaseCategoryV41;
  readonly actionBaseKind: BaseKindV4 | 'armor';
  readonly socketHostContext: SocketHostContextV41;
  readonly twoHanded: boolean;
  readonly reqLevels: readonly [number, number, number];
  readonly normReqStats: Partial<FourAttrMapV41>;
  readonly normPhys: number;
  readonly baseFrames: number;
  readonly normArmor: number;
  readonly blockChance: number;
  readonly socketsByTier: readonly [number, number, number];
  readonly normFp: readonly [number, number];
  readonly normGold: number;
  readonly implicits?: readonly [
    EquipmentStatPayloadV41 | undefined,
    EquipmentStatPayloadV41 | undefined,
    EquipmentStatPayloadV41 | undefined,
  ];
}

const TIERS_ORDER: readonly ItemTierV41[] = ['normal', 'exceptional', 'elite'];
const PHYS_MULTS = [1.0, 1.65, 2.45] as const;
const ARMOR_MULTS = [1.0, 1.75, 2.7] as const;
const REQ_STAT_MULTS = [1.0, 2.8, 5.2] as const;
const FP_BONUS = [0, 6, 12] as const;
const GOLD_MULTS = [1, 3.4, 7.2] as const;

export function expandThreeTierPrototypesV41(
  seeds: readonly ThreeTierPrototypeSeedV41[],
): readonly ItemBaseDefinitionV41[] {
  const out: ItemBaseDefinitionV41[] = [];
  for (const s of seeds) {
    TIERS_ORDER.forEach((tier, idx) => {
      const tierSuffix = tier === 'normal' ? 'norm' : tier === 'exceptional' ? 'exc' : 'eli';
      const reqStats: Partial<FourAttrMapV41> = {};
      for (const k of ['str', 'dex', 'vit', 'ene'] as const) {
        const v = s.normReqStats[k];
        if (typeof v === 'number' && v > 0) {
          (reqStats as Record<string, number>)[k] = Math.round(v * REQ_STAT_MULTS[idx]);
        }
      }
      out.push(
        Object.freeze({
          baseId: `v41_base_${s.protoNum}_${s.key}_${tierSuffix}`,
          prototypeId: `proto_${s.protoNum}_${s.key}`,
          label: s.names[idx],
          tier,
          allowedHeroSlots: s.heroSlots,
          allowedMercSlots: s.mercSlots,
          category: s.category,
          actionBaseKind: s.actionBaseKind,
          socketHostContext: s.socketHostContext,
          twoHanded: s.twoHanded,
          reqLevel: s.reqLevels[idx],
          reqStats,
          basePhys: s.normPhys > 0 ? Math.round(s.normPhys * PHYS_MULTS[idx]) : 0,
          baseFrames: s.baseFrames,
          baseArmor: s.normArmor > 0 ? Math.round(s.normArmor * ARMOR_MULTS[idx]) : 0,
          baseBlockChance: s.blockChance,
          maxSockets: s.socketsByTier[idx],
          initialFpMin: s.normFp[0] + FP_BONUS[idx],
          initialFpMax: s.normFp[1] + FP_BONUS[idx] + idx * 2,
          vendorBuyGold: Math.round(s.normGold * GOLD_MULTS[idx]),
          implicitPayload: s.implicits?.[idx],
        }),
      );
    });
  }
  return Object.freeze(out);
}

const WEAPON_PROTOTYPE_SEEDS_01_18: readonly ThreeTierPrototypeSeedV41[] = [
  {
    protoNum: '01', key: 'broadsword', names: ['誓约阔剑', '符印长剑', '圣裁幻刃'],
    heroSlots: ['mainHand', 'offHand'], mercSlots: ['mercWeapon'], category: 'one_hand_sword',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { str: 10, dex: 10 }, normPhys: 86, baseFrames: 10,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 3, 3], normFp: [20, 30], normGold: 120,
    implicits: [{ localCritChance: 0.01 }, { localCritChance: 0.01 }, { localCritChance: 0.015 }],
  },
  {
    protoNum: '02', key: 'waraxe', names: ['裂骨战斧', '狂血双刃斧', '断界狂斧'],
    heroSlots: ['mainHand', 'offHand'], mercSlots: ['mercWeapon'], category: 'one_hand_axe',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 33, 61], normReqStats: { str: 10 }, normPhys: 92, baseFrames: 11,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 3, 3], normFp: [20, 30], normGold: 125,
    implicits: [{ localEd: 0.06 }, { localEd: 0.08 }, { localEd: 0.10 }],
  },
  {
    protoNum: '03', key: 'scepter', names: ['圣堂权杖', '炽天战杖', '神恩裁决杖'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'scepter',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 34, 62], normReqStats: { str: 10, ene: 10 }, normPhys: 82, baseFrames: 11,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 3, 3], normFp: [22, 32], normGold: 130,
    implicits: [
      { manaReservationEfficiency: 0.06 },
      { manaReservationEfficiency: 0.06 },
      { manaReservationEfficiency: 0.06 },
    ],
  },
  {
    protoNum: '04', key: 'claw', names: ['暮影拳爪', '幽冥战爪', '涅槃凤爪'],
    heroSlots: ['mainHand', 'offHand'], category: 'claw',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { dex: 10 }, normPhys: 80, baseFrames: 9,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [22, 32], normGold: 125,
    implicits: [{ localCritChance: 0.015 }, { localCritChance: 0.02 }, { localCritChance: 0.025 }],
  },
  {
    protoNum: '05', key: 'dagger', names: ['暗蚀短匕', '瘟疫骨匕', '虚空裂喉匕'],
    heroSlots: ['mainHand', 'offHand'], category: 'dagger',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { dex: 10 }, normPhys: 72, baseFrames: 8,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 2], normFp: [20, 30], normGold: 115,
    implicits: [{ localIasPct: 8 }, { localIasPct: 10 }, { localIasPct: 12 }],
  },
  {
    protoNum: '06', key: 'greatsword', names: ['破军巨剑', '斩岳重剑', '诸神黄昏巨剑'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'two_hand_sword',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: true,
    reqLevels: [1, 35, 64], normReqStats: { str: 10, dex: 10 }, normPhys: 124, baseFrames: 14,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [24, 34], normGold: 180,
    implicits: [{ localCritChance: 0.015 }, { localCritChance: 0.015 }, { localCritChance: 0.015 }],
  },
  {
    protoNum: '07', key: 'maul', names: ['撼地战槌', '碎星重锤', '泰坦陨铁槌'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'two_hand_mace',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: true,
    reqLevels: [4, 36, 66], normReqStats: { str: 18 }, normPhys: 132, baseFrames: 15,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [24, 34], normGold: 190,
    implicits: [{ localEd: 0.12 }, { localEd: 0.15 }, { localEd: 0.18 }],
  },
  {
    protoNum: '08', key: 'halberd', names: ['横军长戟', '裂阵战戟', '苍穹破阵戟'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'polearm',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: true,
    reqLevels: [4, 35, 65], normReqStats: { str: 15, dex: 12 }, normPhys: 126, baseFrames: 14,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [24, 34], normGold: 185,
    implicits: [{ weaponParryChance: 0.06 }, { weaponParryChance: 0.08 }, { weaponParryChance: 0.10 }],
  },
  {
    protoNum: '09', key: 'bow', names: ['穿云猎弓', '追风长弓', '星陨神木弓'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'bow',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: true,
    reqLevels: [1, 33, 62], normReqStats: { dex: 10 }, normPhys: 94, baseFrames: 11,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [22, 32], normGold: 150,
    implicits: [{ localIasPct: 6 }, { localIasPct: 8 }, { localIasPct: 10 }],
  },
  {
    protoNum: '10', key: 'arbalest', names: ['重装劲弩', '破城重弩', '审判巨弩'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'heavy_crossbow',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: true,
    reqLevels: [6, 36, 66], normReqStats: { str: 14, dex: 16 }, normPhys: 128, baseFrames: 15,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [24, 34], normGold: 190,
    implicits: [{ sourcePenetration: [6, 0, 0, 0, 0, 0] }, { sourcePenetration: [8, 0, 0, 0, 0, 0] }, { sourcePenetration: [10, 0, 0, 0, 0, 0] }],
  },
  {
    protoNum: '11', key: 'hand_xbow', names: ['逐风手弩', '掠影连弩', '双子星手弩'],
    heroSlots: ['mainHand', 'offHand'], category: 'hand_crossbow',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { dex: 10 }, normPhys: 78, baseFrames: 9,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 135,
    implicits: [{ localCritChance: 0.015 }, { localCritChance: 0.02 }, { localCritChance: 0.025 }],
  },
  {
    protoNum: '12', key: 'quiver', names: ['风羽箭袋', '鹰眼箭匣', '天羽圣箭袋'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'quiver',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 30, 58], normReqStats: { dex: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 15, blockChance: 0, socketsByTier: [1, 1, 2], normFp: [20, 28], normGold: 95,
    implicits: [{ deploySpeedPct: 10 }, { deploySpeedPct: 12 }, { deploySpeedPct: 15 }],
  },
  {
    protoNum: '13', key: 'javelin', names: ['雷裂投枪', '贯星战标', '天罚雷霆标'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'javelin',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 33, 61], normReqStats: { str: 10, dex: 10 }, normPhys: 90, baseFrames: 10,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 135,
    implicits: [{ localEd: 0.06 }, { localEd: 0.08 }, { localEd: 0.10 }],
  },
  {
    protoNum: '14', key: 'throw_knife', names: ['疾影飞刀', '寒鸦柳叶刀', '幻影裂空刃'],
    heroSlots: ['mainHand', 'offHand'], category: 'throwing_knife',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { dex: 10 }, normPhys: 76, baseFrames: 9,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 125,
    implicits: [{ localCritChance: 0.015 }, { localCritChance: 0.02 }, { localCritChance: 0.025 }],
  },
  {
    protoNum: '15', key: 'throw_axe', names: ['回锋飞斧', '朔风旋斧', '碎空回旋战斧'],
    heroSlots: ['mainHand', 'offHand'], category: 'throwing_axe',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 33, 61], normReqStats: { str: 10, dex: 10 }, normPhys: 88, baseFrames: 10,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 135,
    implicits: [{ localEd: 0.08 }, { localEd: 0.10 }, { localEd: 0.12 }],
  },
  {
    protoNum: '16', key: 'wand', names: ['秘术法杖', '骸骨铭文法杖', '深渊主宰短杖'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'wand',
    actionBaseKind: 'S', socketHostContext: 'S_caster', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { ene: 10 }, normPhys: 28, baseFrames: 14,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [22, 34], normGold: 130,
    implicits: [{ globalFcrPct: 10 }, { globalFcrPct: 12 }, { globalFcrPct: 15 }],
  },
  {
    protoNum: '17', key: 'staff', names: ['星穹长杖', '司辰星轨杖', '永恒视界长杖'],
    heroSlots: ['mainHand'], mercSlots: ['mercWeapon'], category: 'staff',
    actionBaseKind: 'S', socketHostContext: 'S_caster', twoHanded: true,
    reqLevels: [4, 35, 64], normReqStats: { ene: 15 }, normPhys: 46, baseFrames: 14,
    normArmor: 0, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [24, 34], normGold: 175,
    implicits: [{ globalFcrPct: 16 }, { globalFcrPct: 20 }, { globalFcrPct: 24 }],
  },
  {
    protoNum: '18', key: 'focus', names: ['聚能法球', '星魂秘典', '赫拉迪姆棱镜'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'caster_focus',
    actionBaseKind: 'S', socketHostContext: 'S_caster', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { ene: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 20, blockChance: 0, socketsByTier: [1, 2, 2], normFp: [20, 30], normGold: 110,
    implicits: [{ manaRegenPerSec: 2.0 }, { manaRegenPerSec: 3.2 }, { manaRegenPerSec: 4.6 }],
  },
  {
    protoNum: '31', key: 'hex_skull', names: ['骨雕咒颅', '冥契魂颅', '深渊古巫颅'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'caster_focus',
    actionBaseKind: 'S', socketHostContext: 'S_caster', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { ene: 11 }, normPhys: 0, baseFrames: 0,
    normArmor: 18, blockChance: 0, socketsByTier: [1, 2, 2], normFp: [20, 30], normGold: 115,
    implicits: [
      { ailmentMagnitudePct: 10, resistances: [0, 0, 0, 0, 12, 0] },
      { ailmentMagnitudePct: 16, resistances: [0, 0, 0, 0, 18, 0] },
      { ailmentMagnitudePct: 22, resistances: [0, 0, 0, 0, 25, 0] },
    ],
  },
  {
    protoNum: '33', key: 'shadow_claw', names: ['影牙腕刃', '裂脉双刺', '永暮噬影爪'],
    heroSlots: ['mainHand', 'offHand'], category: 'claw',
    actionBaseKind: 'W', socketHostContext: 'W_weapon', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { dex: 10 }, normPhys: 78, baseFrames: 9,
    normArmor: 0, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [22, 32], normGold: 130,
    implicits: [
      { weaponParryChance: 0.06, dualAilmentReactionPct: 8 },
      { weaponParryChance: 0.09, dualAilmentReactionPct: 12 },
      { weaponParryChance: 0.12, dualAilmentReactionPct: 16 },
    ],
  },
];

export const V41_WEAPON_AND_OFFHAND_BASES_54: readonly ItemBaseDefinitionV41[] =
  expandThreeTierPrototypesV41(WEAPON_PROTOTYPE_SEEDS_01_18);
