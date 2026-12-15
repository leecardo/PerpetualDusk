/**
 * PerpetualDusk V4.1 · Catalog Lookup Contract & M0 Isolated Test Fixture Catalog
 * Every M0 fixture is explicitly flagged `isTestFixture: true` and barred from formal drop/Grail pools.
 */

import type {
  EquipmentStatPayloadV41,
  GemIdV41,
  ItemBaseDefinitionV41,
  RuneIdV41,
  SocketHostContextV41,
} from '../contracts/index.js';

export interface GemHostTableEntryV41 {
  readonly gemId: GemIdV41;
  readonly reqLevel: number;
  readonly byHost: Readonly<Record<SocketHostContextV41, EquipmentStatPayloadV41>>;
  readonly isTestFixture?: boolean;
}

export interface RuneHostTableEntryV41 {
  readonly runeId: RuneIdV41;
  readonly reqLevel: number;
  readonly byHost: Readonly<Record<SocketHostContextV41, EquipmentStatPayloadV41>>;
  readonly isTestFixture?: boolean;
}

export interface ItemCatalogLookupV41 {
  getBaseById(baseId: string): ItemBaseDefinitionV41 | undefined;
  getNextTierBase(baseId: string): ItemBaseDefinitionV41 | undefined;
  getGemById(gemId: GemIdV41): GemHostTableEntryV41 | undefined;
  getRuneById(runeId: RuneIdV41): RuneHostTableEntryV41 | undefined;
}

const ZERO_PAYLOAD: EquipmentStatPayloadV41 = Object.freeze({});

const M0_FIXTURE_BASES: readonly ItemBaseDefinitionV41[] = Object.freeze([
  {
    baseId: 'm0_fix_sword_norm', prototypeId: 'm0_sword', label: '[M0夹具] 誓约阔剑', tier: 'normal',
    allowedHeroSlots: ['mainHand', 'offHand'], allowedMercSlots: ['mercWeapon'],
    category: 'one_hand_sword', actionBaseKind: 'W', socketHostContext: 'W_weapon',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10, dex: 10 }, basePhys: 88, baseFrames: 10,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 2, initialFpMin: 22, initialFpMax: 28, vendorBuyGold: 120,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_maul_exc', prototypeId: 'm0_maul', label: '[M0夹具] 碎星重锤(扩)', tier: 'exceptional',
    allowedHeroSlots: ['mainHand'], allowedMercSlots: ['mercWeapon'],
    category: 'two_hand_mace', actionBaseKind: 'W', socketHostContext: 'W_weapon',
    twoHanded: true, reqLevel: 30, reqStats: { str: 105 }, basePhys: 218, baseFrames: 15,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 4, initialFpMin: 28, initialFpMax: 38, vendorBuyGold: 420,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_maul_eli', prototypeId: 'm0_maul', label: '[M0夹具] 泰坦陨铁槌(精)', tier: 'elite',
    allowedHeroSlots: ['mainHand'], allowedMercSlots: ['mercWeapon'],
    category: 'two_hand_mace', actionBaseKind: 'W', socketHostContext: 'W_weapon',
    twoHanded: true, reqLevel: 58, reqStats: { str: 138 }, basePhys: 324, baseFrames: 15,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 4, initialFpMin: 34, initialFpMax: 48, vendorBuyGold: 860,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_wand_norm', prototypeId: 'm0_wand', label: '[M0夹具] 秘术法杖', tier: 'normal',
    allowedHeroSlots: ['mainHand'], category: 'wand', actionBaseKind: 'S', socketHostContext: 'S_caster',
    twoHanded: false, reqLevel: 1, reqStats: { ene: 10 }, basePhys: 28, baseFrames: 14,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 2, initialFpMin: 22, initialFpMax: 30, vendorBuyGold: 130,
    implicitPayload: { globalFcrPct: 10 }, isTestFixture: true,
  },
  {
    baseId: 'm0_fix_focus_norm', prototypeId: 'm0_focus', label: '[M0夹具] 聚能法球', tier: 'normal',
    allowedHeroSlots: ['offHand'], category: 'caster_focus', actionBaseKind: 'S', socketHostContext: 'S_caster',
    twoHanded: false, reqLevel: 1, reqStats: { ene: 10 }, basePhys: 0, baseFrames: 0,
    baseArmor: 20, baseBlockChance: 0, maxSockets: 1, initialFpMin: 20, initialFpMax: 28, vendorBuyGold: 110,
    implicitPayload: { manaRegenPerSec: 2.0 }, isTestFixture: true,
  },
  {
    baseId: 'm0_fix_shield_tower', prototypeId: 'm0_tower_shield', label: '[M0夹具] 圣垒塔盾', tier: 'normal',
    allowedHeroSlots: ['offHand'], category: 'tower_shield', actionBaseKind: 'B', socketHostContext: 'B_shield',
    twoHanded: false, reqLevel: 1, reqStats: { str: 98 }, basePhys: 136, baseFrames: 12,
    baseArmor: 220, baseBlockChance: 0.40, maxSockets: 3, initialFpMin: 24, initialFpMax: 34, vendorBuyGold: 210,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_shield_light', prototypeId: 'm0_light_shield', label: '[M0夹具] 晨曦轻盾', tier: 'normal',
    allowedHeroSlots: ['offHand'], category: 'light_shield', actionBaseKind: 'B', socketHostContext: 'B_shield',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 98, baseFrames: 10,
    baseArmor: 95, baseBlockChance: 0.28, maxSockets: 2, initialFpMin: 22, initialFpMax: 30, vendorBuyGold: 140,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_helm_crown', prototypeId: 'm0_crown', label: '[M0夹具] 荒野兽骨冠', tier: 'normal',
    allowedHeroSlots: ['helm'], allowedMercSlots: ['mercHelm'],
    category: 'spirit_crown', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 0, baseFrames: 0,
    baseArmor: 60, baseBlockChance: 0, maxSockets: 2, initialFpMin: 22, initialFpMax: 30, vendorBuyGold: 135,
    implicitPayload: { clawBodyScale: 0.12, commandPerm: 12 }, isTestFixture: true,
  },
  {
    baseId: 'm0_fix_armor_plate', prototypeId: 'm0_armor', label: '[M0夹具] 暮光胸甲', tier: 'normal',
    allowedHeroSlots: ['bodyArmor'], allowedMercSlots: ['mercArmor'],
    category: 'body_armor', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 85 }, basePhys: 0, baseFrames: 0,
    baseArmor: 180, baseBlockChance: 0, maxSockets: 3, initialFpMin: 22, initialFpMax: 34, vendorBuyGold: 160,
    implicitPayload: { resistances: [0, 6, 6, 6, 6, 6] }, isTestFixture: true,
  },
  {
    baseId: 'm0_fix_armor_starter', prototypeId: 'm0_starter_armor', label: '[M0夹具] 行者皮甲', tier: 'normal',
    allowedHeroSlots: ['bodyArmor'], allowedMercSlots: ['mercArmor'],
    category: 'body_armor', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 0, baseFrames: 0,
    baseArmor: 75, baseBlockChance: 0, maxSockets: 2, initialFpMin: 20, initialFpMax: 28, vendorBuyGold: 90,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_gloves', prototypeId: 'm0_gloves', label: '[M0夹具] 猎魔战手', tier: 'normal',
    allowedHeroSlots: ['gloves'], category: 'gloves', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 0, baseFrames: 0,
    baseArmor: 55, baseBlockChance: 0, maxSockets: 1, initialFpMin: 20, initialFpMax: 28, vendorBuyGold: 95,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_belt', prototypeId: 'm0_belt', label: '[M0夹具] 符纹重带', tier: 'normal',
    allowedHeroSlots: ['belt'], category: 'belt', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 0, baseFrames: 0,
    baseArmor: 65, baseBlockChance: 0, maxSockets: 1, initialFpMin: 20, initialFpMax: 28, vendorBuyGold: 95,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_boots_iron', prototypeId: 'm0_boots', label: '[M0夹具] 破阵铁靴', tier: 'normal',
    allowedHeroSlots: ['boots'], category: 'iron_boot', actionBaseKind: 'K', socketHostContext: 'K_boot',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 }, basePhys: 122, baseFrames: 11,
    baseArmor: 95, baseBlockChance: 0, maxSockets: 2, initialFpMin: 22, initialFpMax: 32, vendorBuyGold: 145,
    isTestFixture: true,
  },
  {
    baseId: 'm0_fix_amulet', prototypeId: 'm0_amulet', label: '[M0夹具] 誓约护符', tier: 'normal',
    allowedHeroSlots: ['amulet'], category: 'amulet', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: {}, basePhys: 0, baseFrames: 0,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 1, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 140,
    implicitPayload: { permStats: { str: 6, dex: 6, vit: 6, ene: 6 } }, isTestFixture: true,
  },
  {
    baseId: 'm0_fix_ring', prototypeId: 'm0_ring', label: '[M0夹具] 秘银指环', tier: 'normal',
    allowedHeroSlots: ['ringLeft', 'ringRight'], category: 'ring', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: {}, basePhys: 0, baseFrames: 0,
    baseArmor: 0, baseBlockChance: 0, maxSockets: 1, initialFpMin: 20, initialFpMax: 30, vendorBuyGold: 120,
    implicitPayload: { resistances: [0, 6, 6, 6, 6, 6] }, isTestFixture: true,
  },
]);

const M0_FIXTURE_GEMS: readonly GemHostTableEntryV41[] = Object.freeze([
  {
    gemId: 'gem_amethyst_g4', reqLevel: 18, isTestFixture: true,
    byHost: {
      W_weapon: { localEd: 0.28 },
      S_caster: { localFlat: [0, 0, 0, 0, 0, 16] },
      B_shield: { localEd: 0.30 },
      K_boot: { localEd: 0.30 },
      A_armor_jewelry: { permStats: { str: 14 }, commandPerm: 12 },
    },
  },
  {
    gemId: 'gem_emerald_g4', reqLevel: 18, isTestFixture: true,
    byHost: {
      W_weapon: { localFlat: [0, 0, 0, 0, 20, 0], localIasPct: 10 },
      S_caster: ZERO_PAYLOAD,
      B_shield: { localBlockBonus: 0.06, localIasPct: 10 },
      K_boot: { localIasPct: 12 },
      A_armor_jewelry: { permStats: { dex: 14 }, resistances: [0, 0, 0, 0, 16, 0] },
    },
  },
  {
    gemId: 'gem_ruby_g4', reqLevel: 18, isTestFixture: true,
    byHost: {
      W_weapon: { localFlat: [0, 22, 0, 0, 0, 0] },
      S_caster: { localFlat: [0, 18, 0, 0, 0, 0] },
      B_shield: { localFlat: [0, 20, 0, 0, 0, 0] },
      K_boot: { localFlat: [0, 20, 0, 0, 0, 0] },
      A_armor_jewelry: { flatMaxLife: 65, resistances: [0, 16, 0, 0, 0, 0] },
    },
  },
]);

const M0_FIXTURE_RUNES: readonly RuneHostTableEntryV41[] = Object.freeze([
  {
    runeId: 'R05', reqLevel: 14, isTestFixture: true,
    byHost: {
      W_weapon: { hostReqReductionPct: 0.15 },
      S_caster: { hostReqReductionPct: 0.15 },
      B_shield: { hostReqReductionPct: 0.15 },
      K_boot: { hostReqReductionPct: 0.15 },
      A_armor_jewelry: { hostReqReductionPct: 0.15 },
    },
  },
]);

export const M0_TEST_FIXTURE_CATALOG_V41: ItemCatalogLookupV41 = Object.freeze({
  getBaseById(baseId: string) {
    return M0_FIXTURE_BASES.find((b) => b.baseId === baseId);
  },
  getNextTierBase(baseId: string) {
    const cur = M0_FIXTURE_BASES.find((b) => b.baseId === baseId);
    if (!cur) return undefined;
    const nextTier = cur.tier === 'normal' ? 'exceptional' : cur.tier === 'exceptional' ? 'elite' : null;
    if (!nextTier) return undefined;
    return M0_FIXTURE_BASES.find((b) => b.prototypeId === cur.prototypeId && b.tier === nextTier);
  },
  getGemById(gemId: GemIdV41) {
    return M0_FIXTURE_GEMS.find((g) => g.gemId === gemId);
  },
  getRuneById(runeId: RuneIdV41) {
    return M0_FIXTURE_RUNES.find((r) => r.runeId === runeId);
  },
});

export function assertNoTestFixturesInFormalListV41(items: readonly { readonly isTestFixture?: boolean; readonly baseId?: string }[]): void {
  for (const entry of items) {
    if (entry.isTestFixture) {
      throw new Error(`M0 test fixture "${entry.baseId ?? 'unknown'}" leaked into formal catalog pool`);
    }
  }
}
