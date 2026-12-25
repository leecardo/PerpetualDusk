/**
 * PerpetualDusk V4.1 · Formal Shields (B), Boots (K), Armor & Jewelry 3-Tier Base Catalog
 * Prototypes 19..30 x 3 Tiers = 36 Bases; Combined Total = 30 x 3 = 90 Unique Deterministic Bases.
 */

import type { GemIdV41, ItemBaseDefinitionV41, RuneIdV41 } from '../contracts/index.js';
import {
  expandThreeTierPrototypesV41,
  V41_WEAPON_AND_OFFHAND_BASES_54,
  type ThreeTierPrototypeSeedV41,
} from './basesWeaponsV41.js';
import { getFormalGemByIdV41 } from './gemsAndJewelsV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { getFormalRuneByIdV41 } from './runesV41.js';

const ARMOR_JEWELRY_SEEDS_19_30: readonly ThreeTierPrototypeSeedV41[] = [
  {
    protoNum: '19', key: 'shield_light', names: ['晨曦轻盾', '疾袭猎盾', '圣羽冲锋盾'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'light_shield',
    actionBaseKind: 'B', socketHostContext: 'B_shield', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { str: 10 }, normPhys: 98, baseFrames: 10,
    normArmor: 95, blockChance: 0.28, socketsByTier: [2, 3, 3], normFp: [22, 32], normGold: 140,
  },
  {
    protoNum: '20', key: 'shield_round', names: ['反制圆盾', '荆棘纹章盾', '裁决反击圆盾'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'round_shield',
    actionBaseKind: 'B', socketHostContext: 'B_shield', twoHanded: false,
    reqLevels: [5, 34, 63], normReqStats: { str: 16 }, normPhys: 114, baseFrames: 11,
    normArmor: 145, blockChance: 0.34, socketsByTier: [2, 3, 3], normFp: [22, 32], normGold: 165,
  },
  {
    protoNum: '21', key: 'shield_tower', names: ['圣垒塔盾', '君王重装塔盾', '不朽圣城巨盾'],
    heroSlots: ['offHand'], category: 'tower_shield',
    actionBaseKind: 'B', socketHostContext: 'B_shield', twoHanded: false,
    reqLevels: [10, 38, 68], normReqStats: { str: 20 }, normPhys: 136, baseFrames: 12,
    normArmor: 220, blockChance: 0.40, socketsByTier: [2, 3, 3], normFp: [24, 34], normGold: 210,
    implicits: [{ flatMaxLife: 25 }, { flatMaxLife: 50 }, { flatMaxLife: 85 }],
  },
  {
    protoNum: '22', key: 'boot_light', names: ['疾风轻靴', '掠影武道靴', '流星踏云靴'],
    heroSlots: ['boots'], category: 'light_boot',
    actionBaseKind: 'K', socketHostContext: 'K_boot', twoHanded: false,
    reqLevels: [1, 31, 59], normReqStats: { dex: 10 }, normPhys: 92, baseFrames: 9,
    normArmor: 45, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 115,
    implicits: [{ dodgeChance: 0.04 }, { dodgeChance: 0.05 }, { dodgeChance: 0.06 }],
  },
  {
    protoNum: '23', key: 'boot_iron', names: ['破阵铁靴', '碎岩重胫甲', '龙裔陨铁战靴'],
    heroSlots: ['boots'], category: 'iron_boot',
    actionBaseKind: 'K', socketHostContext: 'K_boot', twoHanded: false,
    reqLevels: [6, 35, 64], normReqStats: { str: 14 }, normPhys: 122, baseFrames: 11,
    normArmor: 95, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [22, 32], normGold: 150,
    implicits: [{ localEd: 0.08 }, { localEd: 0.10 }, { localEd: 0.12 }],
  },
  {
    protoNum: '24', key: 'helm_heavy', names: ['铁卫头盔', '圣堂战盔', '不朽统帅皇冠'],
    heroSlots: ['helm'], mercSlots: ['mercHelm'], category: 'heavy_helm',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: { str: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 85, blockChance: 0, socketsByTier: [2, 2, 3], normFp: [20, 30], normGold: 125,
    implicits: [{ flatMaxLife: 45 }, { flatMaxLife: 80 }, { flatMaxLife: 125 }],
  },
  {
    protoNum: '25', key: 'spirit_crown', names: ['荒野兽骨冠', '先知灵契冠', '万象圣灵宝冠'],
    heroSlots: ['helm'], mercSlots: ['mercHelm'], category: 'spirit_crown',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 33, 62], normReqStats: { ene: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 60, blockChance: 0, socketsByTier: [2, 3, 3], normFp: [22, 32], normGold: 135,
    implicits: [
      { clawBodyScale: 0.12, commandPerm: 12 },
      { clawBodyScale: 0.22, commandPerm: 20 },
      { clawBodyScale: 0.34, commandPerm: 30 },
    ],
  },
  {
    protoNum: '26', key: 'body_armor', names: ['暮光胸甲', '执政官铠甲', '庇护所圣铠'],
    heroSlots: ['bodyArmor'], mercSlots: ['mercArmor'], category: 'body_armor',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 36, 66], normReqStats: { str: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 180, blockChance: 0, socketsByTier: [3, 4, 4], normFp: [22, 34], normGold: 160,
    implicits: [
      { resistances: [0, 6, 6, 6, 6, 6] },
      { resistances: [0, 9, 9, 9, 9, 9] },
      { resistances: [0, 12, 12, 12, 12, 12] },
    ],
  },
  {
    protoNum: '27', key: 'gloves', names: ['猎魔战手', '执律护手', '破界圣裁护手'],
    heroSlots: ['gloves'], category: 'gloves',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 31, 58], normReqStats: { str: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 55, blockChance: 0, socketsByTier: [1, 2, 2], normFp: [20, 28], normGold: 95,
    implicits: [{ globalFcrPct: 8 }, { globalFcrPct: 10 }, { globalFcrPct: 12 }],
  },
  {
    protoNum: '28', key: 'belt', names: ['符纹重带', '织魂腰带', '永誓圣带'],
    heroSlots: ['belt'], category: 'belt',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 31, 58], normReqStats: { str: 10 }, normPhys: 0, baseFrames: 0,
    normArmor: 65, blockChance: 0, socketsByTier: [1, 2, 2], normFp: [20, 28], normGold: 95,
    implicits: [{ lifeRegenPerSec: 3 }, { lifeRegenPerSec: 6 }, { lifeRegenPerSec: 10 }],
  },
  {
    protoNum: '29', key: 'amulet', names: ['誓约护符', '灵契项链', '庇护所圣徽'],
    heroSlots: ['amulet'], category: 'amulet',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 34, 62], normReqStats: {}, normPhys: 0, baseFrames: 0,
    normArmor: 0, blockChance: 0, socketsByTier: [1, 1, 1], normFp: [20, 32], normGold: 145,
    implicits: [
      { permStats: { str: 6, dex: 6, vit: 6, ene: 6 } },
      { permStats: { str: 9, dex: 9, vit: 9, ene: 9 } },
      { permStats: { str: 12, dex: 12, vit: 12, ene: 12 } },
    ],
  },
  {
    protoNum: '30', key: 'ring', names: ['秘银指环', '星纹指环', '永暮圣戒'],
    heroSlots: ['ringLeft', 'ringRight'], category: 'ring',
    actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry', twoHanded: false,
    reqLevels: [1, 32, 60], normReqStats: {}, normPhys: 0, baseFrames: 0,
    normArmor: 0, blockChance: 0, socketsByTier: [1, 1, 1], normFp: [20, 30], normGold: 125,
    implicits: [
      { resistances: [0, 6, 6, 6, 6, 6] },
      { resistances: [0, 8, 8, 8, 8, 8] },
      { resistances: [0, 10, 10, 10, 10, 10] },
    ],
  },
  {
    protoNum: '32', key: 'herald_shield', names: ['圣纹圆盾', '炽天纹章盾', '永恒圣咏盾'],
    heroSlots: ['offHand'], mercSlots: ['mercOffHand'], category: 'round_shield',
    actionBaseKind: 'B', socketHostContext: 'B_shield', twoHanded: false,
    reqLevels: [5, 34, 63], normReqStats: { str: 14, ene: 12 }, normPhys: 92, baseFrames: 11,
    normArmor: 115, blockChance: 0.30, socketsByTier: [2, 3, 4], normFp: [22, 32], normGold: 160,
    implicits: [
      { resistances: [0, 8, 8, 8, 8, 0] },
      { resistances: [0, 14, 14, 14, 14, 0] },
      { resistances: [0, 22, 22, 22, 22, 0] },
    ],
  },
];

export const V41_ARMOR_AND_JEWELRY_BASES_36: readonly ItemBaseDefinitionV41[] =
  expandThreeTierPrototypesV41(ARMOR_JEWELRY_SEEDS_19_30);

export const ALL_90_ITEM_BASES_V41: readonly ItemBaseDefinitionV41[] = Object.freeze([
  ...V41_WEAPON_AND_OFFHAND_BASES_54,
  ...V41_ARMOR_AND_JEWELRY_BASES_36,
]);
export const ALL_99_ITEM_BASES_V46 = ALL_90_ITEM_BASES_V41;

const BASE_BY_ID_MAP = new Map<string, ItemBaseDefinitionV41>(
  ALL_90_ITEM_BASES_V41.map((b) => [b.baseId, b]),
);

export function getFormalBaseByIdV41(baseId: string): ItemBaseDefinitionV41 | undefined {
  return BASE_BY_ID_MAP.get(baseId);
}

export const FORMAL_CATALOG_V41: ItemCatalogLookupV41 = Object.freeze({
  getBaseById(baseId: string): ItemBaseDefinitionV41 | undefined {
    return BASE_BY_ID_MAP.get(baseId);
  },
  getNextTierBase(baseId: string): ItemBaseDefinitionV41 | undefined {
    const cur = BASE_BY_ID_MAP.get(baseId);
    if (!cur) return undefined;
    const nextTier = cur.tier === 'normal' ? 'exceptional' : cur.tier === 'exceptional' ? 'elite' : null;
    if (!nextTier) return undefined;
    return ALL_90_ITEM_BASES_V41.find((b) => b.prototypeId === cur.prototypeId && b.tier === nextTier);
  },
  getGemById(gemId: GemIdV41) {
    return getFormalGemByIdV41(gemId);
  },
  getRuneById(runeId: RuneIdV41) {
    return getFormalRuneByIdV41(runeId);
  },
});
