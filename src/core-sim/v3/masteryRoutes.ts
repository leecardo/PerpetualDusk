/**
 * PerpetualDusk V3 · S3 Primary Masteries, 16×4 Route Skills, 32 Mutex Nodes & Equipment Holding Rules
 * (`src/core-sim/v3/masteryRoutes.ts`)
 *
 * Implements Q1–Q2, Q5–Q10, Q18–Q19, Q32, Q39–Q55, Q96–Q99, Q121, Q125 across:
 *  - `docs/v3/BUILD_V3_MASTERIES.md`
 *  - `docs/v3/ROUTES.md` (§点池与动作读法, §16行技能主表, §互斥节点、装备路线与最小断言, §独立单位)
 *  - `docs/v3/ITEMS.md` (§48家族 × 3阶 = 144底材)
 *  - `docs/v3/VALIDATION.md` (§矩阵与统计口径 `route × stage` 80格)
 *
 * Zero-DOM pure TypeScript module. Reuses ONLY the 8 mastery IDs, 4 legacy UI slot bindings
 * (`light_bolt -> P`, `chain_light -> Q`, `static_field -> T`, `curse_lr -> U`), and character display identity;
 * ZERO legacy V2 multipliers, electrostatic % HP shred, or real-item golem consumption are imported or stacked.
 */

import { ActionSpeedDriverV3 } from './breakpoints';
import { DefinitionRegistryV3 } from './definitions';
import {
  calcLevelPointBudgetV3,
  PRIMARY_SLOT_HARD_CAPS_V3,
  PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3,
} from './pointsAndPools';
import {
  ActionTagProfileV3,
  BaseEquipMetaV3,
  CharacterSlotV3,
  DefinitionV3,
  EffectSpecV3,
  ElementV3,
  EquipSlotV3,
  ItemInstanceV3,
  MasteryIdV3,
  MutexNodeChoiceV3,
  ResourceKindV3,
  RouteBranchV3,
  SkillSlotKeyV3,
} from './types';

/** Ordered mastery index 1..8 per ROUTES.md line 3 */
export const MASTERY_ORDER_V3: readonly MasteryIdV3[] = [
  'storm_sorcery', // 1
  'necrotic_artifice', // 2
  'horadric_arcanist', // 3
  'zealot_penitent', // 4
  'holy_crusader', // 5
  'shadow_assassin', // 6
  'valkyrie_ranger', // 7
  'primal_druid', // 8
] as const;

export const MASTERY_NUMBER_BY_ID_V3: Readonly<Record<MasteryIdV3, 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>> = {
  storm_sorcery: 1,
  necrotic_artifice: 2,
  horadric_arcanist: 3,
  zealot_penitent: 4,
  holy_crusader: 5,
  shadow_assassin: 6,
  valkyrie_ranger: 7,
  primal_druid: 8,
};

export const LEGACY_SKILL_SLOT_BINDING_V3: Readonly<
  Record<SkillSlotKeyV3, 'light_bolt' | 'chain_light' | 'static_field' | 'curse_lr'>
> = {
  P: 'light_bolt',
  Q: 'chain_light',
  T: 'static_field',
  U: 'curse_lr',
};

export interface MasteryIdentityMetaV3 {
  id: MasteryIdV3;
  index: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  name: string;
  shortName: string;
  gender: '男' | '女';
  orderTitle: string;
  defaultHero: string;
  colorClass: string;
}

export const MASTERY_IDENTITY_CATALOG_V3: Readonly<Record<MasteryIdV3, MasteryIdentityMetaV3>> = {
  storm_sorcery: {
    id: 'storm_sorcery',
    index: 1,
    name: '苍穹司祭',
    shortName: '司祭',
    gender: '男',
    orderTitle: '雷霆异端修会',
    defaultHero: '奥尔德林',
    colorClass: 'text-sky-300',
  },
  necrotic_artifice: {
    id: 'necrotic_artifice',
    index: 2,
    name: '圣骸炼金师',
    shortName: '圣骸',
    gender: '男',
    orderTitle: '拉斯玛尸骸学派',
    defaultHero: '莫尔德',
    colorClass: 'text-lime-300',
  },
  horadric_arcanist: {
    id: 'horadric_arcanist',
    index: 3,
    name: '司辰秘术师',
    shortName: '司辰',
    gender: '女',
    orderTitle: '赫拉迪姆隐修院',
    defaultHero: '瑟琳娜',
    colorClass: 'text-fuchsia-300',
  },
  zealot_penitent: {
    id: 'zealot_penitent',
    index: 4,
    name: '荆棘苦修者',
    shortName: '苦修',
    gender: '男',
    orderTitle: '亚瑞特苦行铁律',
    defaultHero: '科力克',
    colorClass: 'text-orange-300',
  },
  holy_crusader: {
    id: 'holy_crusader',
    index: 5,
    name: '圣堂裁决官',
    shortName: '圣堂',
    gender: '女',
    orderTitle: '撒卡兰姆审判庭',
    defaultHero: '乔汉娜',
    colorClass: 'text-yellow-300',
  },
  shadow_assassin: {
    id: 'shadow_assassin',
    index: 6,
    name: '夜帷刺客',
    shortName: '夜帷',
    gender: '女',
    orderTitle: '费斯杰利猎法司',
    defaultHero: '娜塔亚',
    colorClass: 'text-teal-300',
  },
  valkyrie_ranger: {
    id: 'valkyrie_ranger',
    index: 7,
    name: '朔风游侠',
    shortName: '朔风',
    gender: '女',
    orderTitle: '目盲之眼修道会',
    defaultHero: '弗拉维',
    colorClass: 'text-amber-300',
  },
  primal_druid: {
    id: 'primal_druid',
    index: 8,
    name: '荒野古祭司',
    shortName: '荒野',
    gender: '男',
    orderTitle: '索格伦古树秘教',
    defaultHero: '阿尔德',
    colorClass: 'text-emerald-300',
  },
};

export type RouteShorthandV3 =
  | '1A'
  | '1B'
  | '2A'
  | '2B'
  | '3A'
  | '3B'
  | '4A'
  | '4B'
  | '5A'
  | '5B'
  | '6A'
  | '6B'
  | '7A'
  | '7B'
  | '8A'
  | '8B';

export type RouteKeyV3 = `${MasteryIdV3}.${RouteBranchV3}`;
export type RouteSkillIdV3 = `${MasteryIdV3}.${RouteBranchV3}.${SkillSlotKeyV3}`;
export type RouteMutexNodeIdV3 = `${MasteryIdV3}.${RouteBranchV3}.${'L' | 'R'}`;

export interface RouteSkillBlueprintV3 {
  skillId: RouteSkillIdV3;
  routeKey: RouteKeyV3;
  shorthand: `${RouteShorthandV3}-${SkillSlotKeyV3}`;
  slot: SkillSlotKeyV3;
  legacySlotBinding: 'light_bolt' | 'chain_light' | 'static_field' | 'curse_lr';
  displayName: string;
  summaryDesc: string;
  conditionSummary: string;
  tagProfile: ActionTagProfileV3;
  speedDriver: ActionSpeedDriverV3;
  baseSourceKind: 'weapon' | 'spell' | 'none';
  routeCoeff: number;
  addedDamageEffectiveness: number;
  baseManaCost: number;
  extraCosts?: Partial<Record<ResourceKindV3, number>>;
  rangeGrids: number;
  isAoe: boolean;
  aoeRadiusGrids?: number;
  aoeMaxTargets?: number;
  baseCooldownFrames: number;
  baseSustainDurationFrames?: number;
}

export interface RouteMutexNodeBlueprintV3 {
  nodeId: RouteMutexNodeIdV3;
  routeKey: RouteKeyV3;
  choice: 'L' | 'R';
  shorthand: `${RouteShorthandV3}${'L' | 'R'}`;
  displayName: string;
  benefitDesc: string;
  costOrPenaltyDesc: string;
  nextLevelPreviewNote: string;
  passiveEffects: readonly EffectSpecV3[];
}

export interface RouteWeaponRuleV3 {
  allowsUnarmed: boolean;
  allowedMainHandFamilies: readonly string[] | 'any_legal';
  requiresShield: boolean;
  dualWieldRule: 'forbidden' | 'melee_1h' | 'dual_claw_b09' | 'dual_hand_xbow_b13';
  starterMainBaseFamily: string;
  starterOffBaseFamily: string | null;
  equipmentProgressionHint: string;
  minimalDivergenceAssertion: string;
}

export interface RouteKitBlueprintV3 {
  routeKey: RouteKeyV3;
  shorthand: RouteShorthandV3;
  masteryId: MasteryIdV3;
  branch: RouteBranchV3;
  routeTitle: string;
  loopSummary: string;
  skills: Readonly<Record<SkillSlotKeyV3, RouteSkillBlueprintV3>>;
  mutexNodes: Readonly<Record<'L' | 'R', RouteMutexNodeBlueprintV3>>;
  weaponRule: RouteWeaponRuleV3;
}

// ==================== 48 Base Family Metadata Subset from ITEMS.md §48家族 ====================
export interface BaseFamilySpecV3 {
  familyCode: string;
  familyName: string;
  slotGroup: BaseEquipMetaV3['slotGroup'];
  weaponCategory?: BaseEquipMetaV3['weaponCategory'];
  baseValueTier1: number;
  baseFrames: number;
  tableMaxSockets: number;
  reqStat: 'str' | 'dex' | 'ene';
  innatePerTier?: {
    key: string;
    op: EffectSpecV3['op'];
    value: number;
    unit: EffectSpecV3['unit'];
    scope: EffectSpecV3['scope'];
  };
}

export const BASE_FAMILY_SPECS_V3: Readonly<Record<string, BaseFamilySpecV3>> = {
  b01: { familyCode: 'b01', familyName: '短剑', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 18, baseFrames: 11, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'ias', op: 'flat', value: 4, unit: 'pct_point', scope: 'self' } },
  b02: { familyCode: 'b02', familyName: '巨剑', slotGroup: 'weapon_2h', weaponCategory: 'melee', baseValueTier1: 35, baseFrames: 16, tableMaxSockets: 6, reqStat: 'str', innatePerTier: { key: 'crit_damage', op: 'flat', value: 8, unit: 'pct_point', scope: 'self' } },
  b03: { familyCode: 'b03', familyName: '手斧', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 22, baseFrames: 13, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'bleed_chance', op: 'flat', value: 5, unit: 'pct_point', scope: 'self' } },
  b04: { familyCode: 'b04', familyName: '巨斧', slotGroup: 'weapon_2h', weaponCategory: 'melee', baseValueTier1: 40, baseFrames: 18, tableMaxSockets: 6, reqStat: 'str', innatePerTier: { key: 'local_ed', op: 'inc', value: 12, unit: 'pct_point', scope: 'local_weapon' } },
  b05: { familyCode: 'b05', familyName: '钉锤', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 24, baseFrames: 15, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'reflect_phys', op: 'flat', value: 8, unit: 'point', scope: 'self' } },
  b06: { familyCode: 'b06', familyName: '权杖', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 20, baseFrames: 14, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'aura_effect', op: 'inc', value: 5, unit: 'pct_point', scope: 'self' } },
  b07: { familyCode: 'b07', familyName: '匕首', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 14, baseFrames: 10, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'crit_chance', op: 'flat', value: 2, unit: 'pct_point', scope: 'self' } },
  b08: { familyCode: 'b08', familyName: '链刃', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 19, baseFrames: 12, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'dmg_aoe', op: 'inc', value: 6, unit: 'pct_point', scope: 'self' } },
  b09: { familyCode: 'b09', familyName: '腕爪', slotGroup: 'weapon_1h', weaponCategory: 'melee', baseValueTier1: 16, baseFrames: 10, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'deploy_speed', op: 'flat', value: 5, unit: 'pct_point', scope: 'self' } },
  b10: { familyCode: 'b10', familyName: '短弓', slotGroup: 'weapon_2h', weaponCategory: 'ranged', baseValueTier1: 13, baseFrames: 10, tableMaxSockets: 4, reqStat: 'dex', innatePerTier: { key: 'ias', op: 'flat', value: 5, unit: 'pct_point', scope: 'self' } },
  b11: { familyCode: 'b11', familyName: '长弓', slotGroup: 'weapon_2h', weaponCategory: 'ranged', baseValueTier1: 23, baseFrames: 13, tableMaxSockets: 5, reqStat: 'dex', innatePerTier: { key: 'pierce_chance', op: 'flat', value: 6, unit: 'pct_point', scope: 'self' } },
  b12: { familyCode: 'b12', familyName: '重弓', slotGroup: 'weapon_2h', weaponCategory: 'ranged', baseValueTier1: 34, baseFrames: 17, tableMaxSockets: 6, reqStat: 'dex', innatePerTier: { key: 'local_ed', op: 'inc', value: 15, unit: 'pct_point', scope: 'local_weapon' } },
  b13: { familyCode: 'b13', familyName: '手弩', slotGroup: 'weapon_1h', weaponCategory: 'ranged', baseValueTier1: 15, baseFrames: 11, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'crit_chance', op: 'flat', value: 2, unit: 'pct_point', scope: 'self' } },
  b14: { familyCode: 'b14', familyName: '重弩', slotGroup: 'weapon_2h', weaponCategory: 'ranged', baseValueTier1: 39, baseFrames: 19, tableMaxSockets: 6, reqStat: 'dex', innatePerTier: { key: 'crit_damage', op: 'flat', value: 10, unit: 'pct_point', scope: 'self' } },
  b15: { familyCode: 'b15', familyName: '投枪', slotGroup: 'weapon_1h', weaponCategory: 'ranged', baseValueTier1: 22, baseFrames: 13, tableMaxSockets: 4, reqStat: 'dex', innatePerTier: { key: 'dmg_split', op: 'inc', value: 8, unit: 'pct_point', scope: 'self' } },
  b16: { familyCode: 'b16', familyName: '长矛', slotGroup: 'weapon_2h', weaponCategory: 'melee', baseValueTier1: 32, baseFrames: 16, tableMaxSockets: 6, reqStat: 'str', innatePerTier: { key: 'dmg_melee', op: 'inc', value: 8, unit: 'pct_point', scope: 'self' } },
  b17: { familyCode: 'b17', familyName: '法球', slotGroup: 'weapon_1h', weaponCategory: 'caster', baseValueTier1: 10, baseFrames: 14, tableMaxSockets: 3, reqStat: 'ene', innatePerTier: { key: 'dmg_spell', op: 'inc', value: 8, unit: 'pct_point', scope: 'self' } },
  b18: { familyCode: 'b18', familyName: '短杖', slotGroup: 'weapon_1h', weaponCategory: 'caster', baseValueTier1: 12, baseFrames: 14, tableMaxSockets: 4, reqStat: 'ene', innatePerTier: { key: 'mana_regen_per_sec', op: 'flat', value: 1, unit: 'point', scope: 'self' } },
  b19: { familyCode: 'b19', familyName: '长杖', slotGroup: 'weapon_2h', weaponCategory: 'caster', baseValueTier1: 20, baseFrames: 16, tableMaxSockets: 6, reqStat: 'ene', innatePerTier: { key: 'fcr', op: 'flat', value: 6, unit: 'pct_point', scope: 'self' } },
  b20: { familyCode: 'b20', familyName: '骨杖', slotGroup: 'weapon_1h', weaponCategory: 'caster', baseValueTier1: 12, baseFrames: 14, tableMaxSockets: 4, reqStat: 'ene', innatePerTier: { key: 'command', op: 'flat', value: 6, unit: 'point', scope: 'self' } },
  b21: { familyCode: 'b21', familyName: '星仪', slotGroup: 'weapon_1h', weaponCategory: 'caster', baseValueTier1: 12, baseFrames: 13, tableMaxSockets: 4, reqStat: 'ene', innatePerTier: { key: 'cd_recovery', op: 'flat', value: 4, unit: 'pct_point', scope: 'self' } },
  b22: { familyCode: 'b22', familyName: '自然杖', slotGroup: 'weapon_2h', weaponCategory: 'caster', baseValueTier1: 24, baseFrames: 17, tableMaxSockets: 6, reqStat: 'ene', innatePerTier: { key: 'field_duration', op: 'inc', value: 8, unit: 'pct_point', scope: 'self' } },
  b23: { familyCode: 'b23', familyName: '战槌', slotGroup: 'weapon_2h', weaponCategory: 'melee', baseValueTier1: 42, baseFrames: 19, tableMaxSockets: 6, reqStat: 'str', innatePerTier: { key: 'dmg_slam', op: 'inc', value: 12, unit: 'pct_point', scope: 'self' } },
  b24: { familyCode: 'b24', familyName: '飞刀', slotGroup: 'weapon_1h', weaponCategory: 'ranged', baseValueTier1: 16, baseFrames: 11, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'poison_chance', op: 'flat', value: 6, unit: 'pct_point', scope: 'self' } },
  b25: { familyCode: 'b25', familyName: '皮衣', slotGroup: 'armor', baseValueTier1: 30, baseFrames: 0, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'dodge', op: 'flat', value: 3, unit: 'pct_point', scope: 'self' } },
  b26: { familyCode: 'b26', familyName: '锁甲', slotGroup: 'armor', baseValueTier1: 55, baseFrames: 0, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'res_all', op: 'flat', value: 3, unit: 'pct_point', scope: 'self' } },
  b27: { familyCode: 'b27', familyName: '板甲', slotGroup: 'armor', baseValueTier1: 85, baseFrames: 0, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'phys_dr', op: 'flat', value: 2, unit: 'pct_point', scope: 'self' } },
  b28: { familyCode: 'b28', familyName: '法袍', slotGroup: 'armor', baseValueTier1: 20, baseFrames: 0, tableMaxSockets: 4, reqStat: 'ene', innatePerTier: { key: 'mana_regen_per_sec', op: 'flat', value: 1, unit: 'point', scope: 'self' } },
  b29: { familyCode: 'b29', familyName: '兜帽', slotGroup: 'helm', baseValueTier1: 14, baseFrames: 0, tableMaxSockets: 3, reqStat: 'dex', innatePerTier: { key: 'dex', op: 'flat', value: 5, unit: 'point', scope: 'self' } },
  b30: { familyCode: 'b30', familyName: '战盔', slotGroup: 'helm', baseValueTier1: 32, baseFrames: 0, tableMaxSockets: 3, reqStat: 'str', innatePerTier: { key: 'life', op: 'flat', value: 20, unit: 'point', scope: 'self' } },
  b31: { familyCode: 'b31', familyName: '冠冕', slotGroup: 'helm', baseValueTier1: 12, baseFrames: 0, tableMaxSockets: 3, reqStat: 'ene', innatePerTier: { key: 'fcr', op: 'flat', value: 4, unit: 'pct_point', scope: 'self' } },
  b32: { familyCode: 'b32', familyName: '长柄', slotGroup: 'weapon_2h', weaponCategory: 'melee', baseValueTier1: 36, baseFrames: 17, tableMaxSockets: 6, reqStat: 'str', innatePerTier: { key: 'attack_leech', op: 'flat', value: 1, unit: 'pct_point', scope: 'self' } },
  b33: { familyCode: 'b33', familyName: '轻盾', slotGroup: 'shield', baseValueTier1: 20, baseFrames: 0, tableMaxSockets: 3, reqStat: 'str', innatePerTier: { key: 'block', op: 'flat', value: 8, unit: 'pct_point', scope: 'self' } },
  b34: { familyCode: 'b34', familyName: '塔盾', slotGroup: 'shield', baseValueTier1: 46, baseFrames: 0, tableMaxSockets: 4, reqStat: 'str', innatePerTier: { key: 'block', op: 'flat', value: 12, unit: 'pct_point', scope: 'self' } },
  b35: { familyCode: 'b35', familyName: '圆盾', slotGroup: 'shield', baseValueTier1: 30, baseFrames: 0, tableMaxSockets: 3, reqStat: 'str', innatePerTier: { key: 'block', op: 'flat', value: 10, unit: 'pct_point', scope: 'self' } },
  b36: { familyCode: 'b36', familyName: '箭袋', slotGroup: 'quiver', baseValueTier1: 4, baseFrames: 0, tableMaxSockets: 2, reqStat: 'dex', innatePerTier: { key: 'pierce_chance', op: 'flat', value: 8, unit: 'pct_point', scope: 'self' } },
  b37: { familyCode: 'b37', familyName: '魂匣', slotGroup: 'caster_offhand', baseValueTier1: 8, baseFrames: 0, tableMaxSockets: 2, reqStat: 'ene', innatePerTier: { key: 'dmg_summon', op: 'inc', value: 10, unit: 'pct_point', scope: 'summon' } },
  b38: { familyCode: 'b38', familyName: '星盘', slotGroup: 'caster_offhand', baseValueTier1: 8, baseFrames: 0, tableMaxSockets: 2, reqStat: 'ene', innatePerTier: { key: 'ward_cap', op: 'flat', value: 15, unit: 'point', scope: 'self' } },
  b39: { familyCode: 'b39', familyName: '典籍', slotGroup: 'caster_offhand', baseValueTier1: 8, baseFrames: 0, tableMaxSockets: 2, reqStat: 'ene', innatePerTier: { key: 'mana', op: 'flat', value: 20, unit: 'point', scope: 'self' } },
  b40: { familyCode: 'b40', familyName: '铜戒', slotGroup: 'ring', baseValueTier1: 0, baseFrames: 0, tableMaxSockets: 0, reqStat: 'ene', innatePerTier: { key: 'life', op: 'flat', value: 15, unit: 'point', scope: 'self' } },
  b41: { familyCode: 'b41', familyName: '银戒', slotGroup: 'ring', baseValueTier1: 0, baseFrames: 0, tableMaxSockets: 0, reqStat: 'ene', innatePerTier: { key: 'mana', op: 'flat', value: 18, unit: 'point', scope: 'self' } },
  b42: { familyCode: 'b42', familyName: '项链', slotGroup: 'amulet', baseValueTier1: 0, baseFrames: 0, tableMaxSockets: 0, reqStat: 'ene', innatePerTier: { key: 'res_all', op: 'flat', value: 3, unit: 'pct_point', scope: 'self' } },
  b43: { familyCode: 'b43', familyName: '皮手', slotGroup: 'gloves', baseValueTier1: 10, baseFrames: 0, tableMaxSockets: 2, reqStat: 'dex', innatePerTier: { key: 'ias', op: 'flat', value: 4, unit: 'pct_point', scope: 'self' } },
  b44: { familyCode: 'b44', familyName: '铁手', slotGroup: 'gloves', baseValueTier1: 23, baseFrames: 0, tableMaxSockets: 2, reqStat: 'dex', innatePerTier: { key: 'str', op: 'flat', value: 5, unit: 'point', scope: 'self' } },
  b45: { familyCode: 'b45', familyName: '轻靴', slotGroup: 'boots', baseValueTier1: 12, baseFrames: 0, tableMaxSockets: 2, reqStat: 'dex', innatePerTier: { key: 'frw', op: 'flat', value: 6, unit: 'pct_point', scope: 'self' } },
  b46: { familyCode: 'b46', familyName: '铁靴', slotGroup: 'boots', baseValueTier1: 26, baseFrames: 0, tableMaxSockets: 2, reqStat: 'dex', innatePerTier: { key: 'fhr', op: 'flat', value: 6, unit: 'pct_point', scope: 'self' } },
  b47: { familyCode: 'b47', familyName: '皮带', slotGroup: 'belt', baseValueTier1: 12, baseFrames: 0, tableMaxSockets: 1, reqStat: 'str', innatePerTier: { key: 'vit', op: 'flat', value: 5, unit: 'point', scope: 'self' } },
  b48: { familyCode: 'b48', familyName: '重带', slotGroup: 'belt', baseValueTier1: 24, baseFrames: 0, tableMaxSockets: 1, reqStat: 'str', innatePerTier: { key: 'reflect_phys', op: 'flat', value: 12, unit: 'point', scope: 'self' } },
};

const ONE_HAND_MELEE_FAMILIES = ['b01', 'b03', 'b05', 'b06', 'b07', 'b08', 'b09'] as const;
const ALL_MELEE_FAMILIES = [
  'b01',
  'b02',
  'b03',
  'b04',
  'b05',
  'b06',
  'b07',
  'b08',
  'b09',
  'b16',
  'b23',
  'b32',
] as const;
const QUIVER_COMPAT_MAIN_FAMILIES = new Set(['b10', 'b11', 'b12', 'b14']);

function makeSkill(
  masteryId: MasteryIdV3,
  branch: RouteBranchV3,
  shorthandRoute: RouteShorthandV3,
  slot: SkillSlotKeyV3,
  spec: Omit<
    RouteSkillBlueprintV3,
    'skillId' | 'routeKey' | 'shorthand' | 'slot' | 'legacySlotBinding'
  >
): RouteSkillBlueprintV3 {
  return {
    skillId: `${masteryId}.${branch}.${slot}`,
    routeKey: `${masteryId}.${branch}`,
    shorthand: `${shorthandRoute}-${slot}`,
    slot,
    legacySlotBinding: LEGACY_SKILL_SLOT_BINDING_V3[slot],
    ...spec,
  };
}

function makeMutex(
  masteryId: MasteryIdV3,
  branch: RouteBranchV3,
  shorthandRoute: RouteShorthandV3,
  choice: 'L' | 'R',
  displayName: string,
  benefitDesc: string,
  costOrPenaltyDesc: string,
  nextLevelPreviewNote: string,
  passiveEffects: EffectSpecV3[] = []
): RouteMutexNodeBlueprintV3 {
  return {
    nodeId: `${masteryId}.${branch}.${choice}`,
    routeKey: `${masteryId}.${branch}`,
    choice,
    shorthand: `${shorthandRoute}${choice}`,
    displayName,
    benefitDesc,
    costOrPenaltyDesc,
    nextLevelPreviewNote,
    passiveEffects,
  };
}

/**
 * Exhaustive 16-Route (`16 × 4 = 64` Skills & `32` L/R Mutex Nodes) Blueprint Registry per `ROUTES.md`.
 */
export const ROUTE_KITS_V3: Readonly<Record<RouteKeyV3, RouteKitBlueprintV3>> = {
  // ==================== 1A: 苍穹司祭 · 电弧 ====================
  'storm_sorcery.A': {
    routeKey: 'storm_sorcery.A',
    shorthand: '1A',
    masteryId: 'storm_sorcery',
    branch: 'A',
    routeTitle: '苍穹司祭 · 电弧',
    loopSummary: '独立16F电弧施法表；电矢积3层折光，≥3敌连弧跳2，1-2敌满3折光释放双段折射',
    skills: {
      P: makeSkill('storm_sorcery', 'A', '1A', 'P', {
        displayName: '电矢',
        summaryDesc: '.95S电/.9/5 命中积1折光≤3',
        conditionSummary: '基础建势动作，随时可放（5蓝）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_arc',
        baseSourceKind: 'spell',
        routeCoeff: 0.95,
        addedDamageEffectiveness: 0.9,
        baseManaCost: 5,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('storm_sorcery', 'A', '1A', 'Q', {
        displayName: '连弧',
        summaryDesc: '1.25S电/.8/14，≥3敌跳2；单体满3耗尽折射第二段.45',
        conditionSummary: '敌≥3直接连锁跳2；敌<3需满3折光并耗尽触发第二段折射',
        tagProfile: { mode: 'spell', forms: ['projectile', 'chain'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_arc',
        baseSourceKind: 'spell',
        routeCoeff: 1.25,
        addedDamageEffectiveness: 0.8,
        baseManaCost: 14,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('storm_sorcery', 'A', '1A', 'T', {
        displayName: '导雷',
        summaryDesc: '精英在场，目标电抗−12持续75F',
        conditionSummary: '精英或首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('storm_sorcery', 'A', '1A', 'U', {
        displayName: '云盾',
        summaryDesc: '开启法力护盾（默认吸收余伤40%，1蓝抵1伤）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'storm_sorcery',
        'A',
        '1A',
        'L',
        '疾电',
        '1A电矢与连弧动作帧−2F（下限4F）',
        '1A技能蓝耗+40%',
        '下一点主池投入继续提升有效等级G=+5.5%/级'
      ),
      R: makeMutex(
        'storm_sorcery',
        'A',
        '1A',
        'R',
        '镜弧',
        '单体耗3折光时第二段折射权重由.45升至.75',
        '群体连弧连锁跳数−1（由2跳降至1跳）',
        '强化单首领折射爆发，降低群怪连锁覆盖'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b17',
      starterOffBaseFamily: 'b39',
      equipmentProgressionHint: '法球→施速/回蓝',
      minimalDivergenceAssertion: '测单敌3P后Q第二段折射(.45 vs .75)及疾电−2F/+40%蓝耗',
    },
  },

  // ==================== 1B: 苍穹司祭 · 冰火交织 ====================
  'storm_sorcery.B': {
    routeKey: 'storm_sorcery.B',
    shorthand: '1B',
    masteryId: 'storm_sorcery',
    branch: 'B',
    routeTitle: '苍穹司祭 · 冰火交织',
    loopSummary: '霜针叠寒(+25额外寒)与焰印交替；相变解锁热冲击，极化统一单系纯冰或纯火',
    skills: {
      P: makeSkill('storm_sorcery', 'B', '1B', 'P', {
        displayName: '霜针',
        summaryDesc: '1S冰/1/6，+25额外寒',
        conditionSummary: '基础建势动作（6蓝）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['cold'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 6,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('storm_sorcery', 'B', '1B', 'Q', {
        displayName: '焰印',
        summaryDesc: '1.4S火/1.2/12，寒≥50或上次P，范围',
        conditionSummary: '目标寒量≥50或上一次主动作施放了P（12蓝，范围3格5敌）',
        tagProfile: { mode: 'spell', forms: ['aoe'], nativeElements: ['fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.4,
        addedDamageEffectiveness: 1.2,
        baseManaCost: 12,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('storm_sorcery', 'B', '1B', 'T', {
        displayName: '调相',
        summaryDesc: '≥3敌时下一P扩为范围一次，50F内',
        conditionSummary: '在场活敌≥3时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['cold'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('storm_sorcery', 'B', '1B', 'U', {
        displayName: '双极',
        summaryDesc: '冰火异色连续施放回4蓝，ICD15F',
        conditionSummary: '未覆盖时续持（10蓝，持续250F；极化R下不触发异色回蓝）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['cold', 'fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'storm_sorcery',
        'B',
        '1B',
        'L',
        '相变',
        '授权高级反应【热冲击】（0.7B火冰各半，25F共享冷却）',
        '焰印Q基础系数−0.2（降至1.2S）',
        '双系交替触发热冲击，去除L则无免费热冲击',
        [
          {
            id: 'node_1BL_thermal_shock',
            key: 'authorize_thermal_shock',
            scope: 'self',
            op: 'grant',
            value: 1,
            unit: 'count',
            sourceId: 'storm_sorcery.B.L',
          },
        ]
      ),
      R: makeMutex(
        'storm_sorcery',
        'B',
        '1B',
        'R',
        '极化',
        '出城选冰或火：P/Q原生统一该色；选冰保留+25额外寒，选火Q点燃率+60点',
        '失去双系异色交替，不触发双极回蓝，不白送热冲击',
        '专注单系冻结碎裂或重型最强点燃'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b18',
      starterOffBaseFamily: 'b39',
      equipmentProgressionHint: '双杖→异常或反应',
      minimalDivergenceAssertion: '切色不能免费热冲击；相变授权热冲击且Q系数降至1.2S',
    },
  },

  // ==================== 2A: 圣骸炼金师 · 白骨构装 ====================
  'necrotic_artifice.A': {
    routeKey: 'necrotic_artifice.A',
    shorthand: '2A',
    masteryId: 'necrotic_artifice',
    branch: 'A',
    routeTitle: '圣骸炼金师 · 白骨构装',
    loopSummary: '刻骨攒骨材，起骸补齐骷髅/魔像编制，满员自动转为0骨材号令集火标记',
    skills: {
      P: makeSkill('necrotic_artifice', 'A', '2A', 'P', {
        displayName: '刻骨',
        summaryDesc: '.7S物/.5/3，命中+1骨材≤6，无部队可用',
        conditionSummary: '无部队亦可随时施放（3蓝，命中+1骨材）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.7,
        addedDamageEffectiveness: 0.5,
        baseManaCost: 3,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('necrotic_artifice', 'A', '2A', 'Q', {
        displayName: '起骸',
        summaryDesc: '耗1骨材6蓝召一骷髅（精锐/独尊耗3骨材召魔像），满员变6蓝0骨材号令标记75F',
        conditionSummary: '未满员且骨材足够时补位召唤；满员且目标缺标记时施放号令（不吞骨材）',
        tagProfile: { mode: 'spell', forms: ['construct'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 6,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('necrotic_artifice', 'A', '2A', 'T', {
        displayName: '重铸',
        summaryDesc: '部队血<50%，全体回20%',
        conditionSummary: '在场召唤部队总血量<50%时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['construct'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('necrotic_artifice', 'A', '2A', 'U', {
        displayName: '骨阵',
        summaryDesc: '在场召唤物分担15%承受伤害（共享上限30%，保底1血）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'necrotic_artifice',
        'A',
        '2A',
        'L',
        '军阵',
        '召唤容量上限+2（硬顶仍为12）',
        '禁止召唤魔像',
        '扩编骷髅军团数量与高频召唤命中',
        [
          {
            id: 'node_2AL_summon_cap_2',
            key: 'summon_cap',
            scope: 'self',
            op: 'flat',
            value: 2,
            unit: 'count',
            sourceId: 'necrotic_artifice.A.L',
          },
        ]
      ),
      R: makeMutex(
        'necrotic_artifice',
        'A',
        '2A',
        'R',
        '独尊',
        '魔像基础伤害×1.5（3.6S物），已在场即视作满员可转号令',
        '只准在场一只魔像（禁骷髅/狼），起骸Q消耗升至3骨材',
        '单核巨型魔像路线，不吞任何真实装备'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b20',
      starterOffBaseFamily: 'b37',
      equipmentProgressionHint: '骨杖→容量/召唤攻速',
      minimalDivergenceAssertion: '满员不得吞材料；军阵+2容量禁魔像 vs 独尊单魔像×1.5基伤',
    },
  },

  // ==================== 2B: 圣骸炼金师 · 瘟疫尸爆 ====================
  'necrotic_artifice.B': {
    routeKey: 'necrotic_artifice.B',
    shorthand: '2B',
    masteryId: 'necrotic_artifice',
    branch: 'B',
    routeTitle: '圣骸炼金师 · 瘟疫尸爆',
    loopSummary: '瘟针每3次有效命中造1尸（精英战无尸剥离造1尸），单首领无杂兵亦可稳定循环尸爆',
    skills: {
      P: makeSkill('necrotic_artifice', 'B', '2B', 'P', {
        displayName: '瘟针',
        summaryDesc: '.85S毒/.9/5，施毒+50点，命中每3次造1尸',
        conditionSummary: '基础建势动作（5蓝，单敌自给造尸）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['poison'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.85,
        addedDamageEffectiveness: 0.9,
        baseManaCost: 5,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('necrotic_artifice', 'B', '2B', 'Q', {
        displayName: '尸爆',
        summaryDesc: '耗1尸9蓝，1.6S物毒各半/.8，范围，有尸就用',
        conditionSummary: '场地可用尸体≥所需尸数时施放（9蓝，范围3格5敌）',
        tagProfile: { mode: 'spell', forms: ['aoe'], nativeElements: ['phys', 'poison'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.6,
        addedDamageEffectiveness: 0.8,
        baseManaCost: 9,
        extraCosts: { corpse: 1 },
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('necrotic_artifice', 'B', '2B', 'T', {
        displayName: '剥离',
        summaryDesc: '无尸精英战造1尸',
        conditionSummary: '当前0尸且精英/首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['poison'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('necrotic_artifice', 'B', '2B', 'U', {
        displayName: '瘴幕',
        summaryDesc: '3格内敌方毒抗−10',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['poison'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'necrotic_artifice',
        'B',
        '2B',
        'L',
        '扩散',
        '目标毒层≥3时瘟针P复制最强非传染毒层至相邻2敌（剩余时长减半，禁二次传染）',
        '尸爆Q总系数−0.4S（降至1.2S物毒各半）',
        '强化多目标持续瘟疫覆盖，严禁无限链式二次传染'
      ),
      R: makeMutex(
        'necrotic_artifice',
        'B',
        '2B',
        'R',
        '腐爆',
        '授权高级反应【毒爆】，且尸爆每耗1尸额外+0.4S（双尸共2.4S物毒各半）',
        '尸爆Q消耗提升至2具尸体',
        '高密度双尸爆发与4层毒爆反应联动',
        [
          {
            id: 'node_2BR_poison_burst',
            key: 'authorize_poison_burst',
            scope: 'self',
            op: 'grant',
            value: 1,
            unit: 'count',
            sourceId: 'necrotic_artifice.B.R',
          },
        ]
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b20',
      starterOffBaseFamily: 'b37',
      equipmentProgressionHint: '骨杖→毒时长/尸供给',
      minimalDivergenceAssertion: '无杂兵单首领也可造尸放Q；扩散禁二次传染 vs 腐爆耗2尸授权毒爆',
    },
  },

  // ==================== 3A: 司辰秘术师 · 星轨 ====================
  'horadric_arcanist.A': {
    routeKey: 'horadric_arcanist.A',
    shorthand: '3A',
    masteryId: 'horadric_arcanist',
    branch: 'A',
    routeTitle: '司辰秘术师 · 星轨',
    loopSummary: '星线升温、泄流控温，维持58–88稳态享P/Q−2F；满100热触发25F过热停机回50热',
    skills: {
      P: makeSkill('horadric_arcanist', 'A', '3A', 'P', {
        displayName: '星线',
        summaryDesc: '.95S魔/.85/5，热+12',
        conditionSummary: '基础建势动作（5蓝，施放后热+12）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.95,
        addedDamageEffectiveness: 0.85,
        baseManaCost: 5,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('horadric_arcanist', 'A', '3A', 'Q', {
        displayName: '泄流',
        summaryDesc: '1.45S冰/1/9，热≥80耗22，范围',
        conditionSummary: '热量≥80时施放，消耗22热（9蓝，范围3格5敌）',
        tagProfile: { mode: 'spell', forms: ['aoe'], nativeElements: ['cold'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.45,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 9,
        extraCosts: { heat: 22 },
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('horadric_arcanist', 'A', '3A', 'T', {
        displayName: '校温',
        summaryDesc: '热<35时+25热',
        conditionSummary: '热量<35时快速升温至稳态附近（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('horadric_arcanist', 'A', '3A', 'U', {
        displayName: '星轨',
        summaryDesc: '热量处于58–88稳态区间时P/Q动作帧−2F（最后扣减，下限4F）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'horadric_arcanist',
        'A',
        '3A',
        'L',
        '稳相',
        '星轨稳态减帧区间由58–88扩宽至50–90',
        '星线P每次升温由+12降至+9',
        '延长稳态驻留窗口，降低过热停机风险'
      ),
      R: makeMutex(
        'horadric_arcanist',
        'A',
        '3A',
        'R',
        '超频',
        '星线P动作帧额外−2F，升温提高至+18热',
        '泄流Q耗热增至30热，高热量获取词缀下易触及100热25F停机',
        '高频星线与快速泄热高风险循环'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b21',
      starterOffBaseFamily: 'b38',
      equipmentProgressionHint: '星器→施速/散热',
      minimalDivergenceAssertion: '起热55测稳相50–57减帧；达100热强制停机25F后回50热',
    },
  },

  // ==================== 3B: 司辰秘术师 · 奇点 ====================
  'horadric_arcanist.B': {
    routeKey: 'horadric_arcanist.B',
    shorthand: '3B',
    masteryId: 'horadric_arcanist',
    branch: 'B',
    routeTitle: '司辰秘术师 · 奇点',
    loopSummary: '引力核蓄热+20，奇点全耗热量换取每热附加S与熵盾护盾，允许100满热直接倾泻',
    skills: {
      P: makeSkill('horadric_arcanist', 'B', '3B', 'P', {
        displayName: '引力核',
        summaryDesc: '.85S魔/.7/5，热+20',
        conditionSummary: '基础蓄热动作（5蓝，热+20）',
        tagProfile: { mode: 'spell', forms: ['projectile'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.85,
        addedDamageEffectiveness: 0.7,
        baseManaCost: 5,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('horadric_arcanist', 'B', '3B', 'Q', {
        displayName: '奇点',
        summaryDesc: '1.6S魔/1.5/14，热≥80全耗，每实耗热+.015S，范围',
        conditionSummary: '热量≥80（倾泻R为100）时清空全部热量爆发（14蓝，范围3格5敌）',
        tagProfile: { mode: 'spell', forms: ['aoe'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.6,
        addedDamageEffectiveness: 1.5,
        baseManaCost: 14,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('horadric_arcanist', 'B', '3B', 'T', {
        displayName: '坍缩',
        summaryDesc: '≥3敌拉近2格，首领按击退折算(+2F，50F ICD)',
        conditionSummary: '在场活敌≥3时聚拢敌群（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['aoe'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 4,
        aoeMaxTargets: 5,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('horadric_arcanist', 'B', '3B', 'U', {
        displayName: '熵盾',
        summaryDesc: '每实耗1热获最大生命0.2%护盾（实耗0无盾）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'horadric_arcanist',
        'B',
        '3B',
        'L',
        '聚核',
        '引力核P每次蓄热+5（升至+25热），更快达到80热释放频率',
        '奇点Q每点实耗热附加系数由.015S降至.012S',
        '提升倾泻循环频率与熵盾刷新频次'
      ),
      R: makeMutex(
        'horadric_arcanist',
        'B',
        '3B',
        'R',
        '倾泻',
        '奇点Q每点实耗热附加系数升至.022S（100热附加2.2S基础）',
        '奇点Q仅允许在100满热时施放，且熵盾U护盾转化收益减半（0.1%/热）',
        '极限满热核爆，牺牲部分护盾厚度'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b21',
      starterOffBaseFamily: 'b38',
      equipmentProgressionHint: '星器→冷却/盾',
      minimalDivergenceAssertion: '实耗0热无盾；聚核高频80热 vs 倾泻满100热且护盾减半',
    },
  },

  // ==================== 4A: 荆棘苦修者 · 双刃旋风 ====================
  'zealot_penitent.A': {
    routeKey: 'zealot_penitent.A',
    shorthand: '4A',
    masteryId: 'zealot_penitent',
    branch: 'A',
    routeTitle: '荆棘苦修者 · 双刃旋风',
    loopSummary: '授权双持单手近战，交锋轮流出手攒怒，旋风耗24怒分主副两段间隔3F独立采样',
    skills: {
      P: makeSkill('zealot_penitent', 'A', '4A', 'P', {
        displayName: '交锋',
        summaryDesc: '1W/.9/0，命中怒+12',
        conditionSummary: '0蓝近战建势（双持时主副手轮流采样，命中+12怒）',
        tagProfile: { mode: 'attack', forms: ['melee'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 0.9,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('zealot_penitent', 'A', '4A', 'Q', {
        displayName: '旋风',
        summaryDesc: '怒≥24耗24，范围，左右手各.8W/.65，两段间隔3F',
        conditionSummary: '怒气≥24时消耗24怒施放（0蓝，主副手各一段间隔3F，范围3格5敌）',
        tagProfile: { mode: 'attack', forms: ['melee', 'aoe', 'whirlwind'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 0.8,
        addedDamageEffectiveness: 0.65,
        baseManaCost: 0,
        extraCosts: { fury: 24 },
        rangeGrids: 2,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('zealot_penitent', 'A', '4A', 'T', {
        displayName: '招架',
        summaryDesc: '精英时50F内首次受攻击抵50%并回12怒',
        conditionSummary: '精英或首领在场时开启招架姿态（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('zealot_penitent', 'A', '4A', 'U', {
        displayName: '战吼',
        summaryDesc: '近战命中击回+3点',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'zealot_penitent',
        'A',
        '4A',
        'L',
        '磨刃',
        '旋风Q两段附加点伤效用各+0.3（升至0.95）',
        '旋风Q每段触发系数proc封顶0.4',
        '极大放大全身物理/元素攻击点伤收益'
      ),
      R: makeMutex(
        'zealot_penitent',
        'A',
        '4A',
        'R',
        '战鼓',
        '旋风Q各段触发系数proc强制升至1.0',
        '旋风Q各段武器系数由0.8W降至0.6W',
        '高频双段满触发率流派，适配命中触发与异常叠层'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ONE_HAND_MELEE_FAMILIES,
      requiresShield: false,
      dualWieldRule: 'melee_1h',
      starterMainBaseFamily: 'b01',
      starterOffBaseFamily: 'b03',
      equipmentProgressionHint: '双单手近战→点伤/命中触发',
      minimalDivergenceAssertion: '两手分别独立采样本地ED与底值；磨刃+.3效用/proc≤.4 vs 战鼓proc=1/.6W',
    },
  },

  // ==================== 4B: 荆棘苦修者 · 沸血重击 ====================
  'zealot_penitent.B': {
    routeKey: 'zealot_penitent.B',
    shorthand: '4B',
    masteryId: 'zealot_penitent',
    branch: 'B',
    routeTitle: '荆棘苦修者 · 沸血重击',
    loopSummary: '裂地回血与舍身实付燃血交替（保底1血不自杀），残血敌触发0蓝IAS处决',
    skills: {
      P: makeSkill('zealot_penitent', 'B', '4B', 'P', {
        displayName: '裂地',
        summaryDesc: '1.15W/1/0，命中回最大血2%',
        conditionSummary: '0蓝重击建势（命中回复2%最大生命）',
        tagProfile: { mode: 'attack', forms: ['melee', 'slam'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.15,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('zealot_penitent', 'B', '4B', 'Q', {
        displayName: '舍身',
        summaryDesc: '1.9W/1.5，血>35%且上次P，付最大血8%，每实付血加1.2物，范围',
        conditionSummary: '血量高于门槛（默认35%，绝境R为15%）且上次施放P时实付生命爆发',
        tagProfile: { mode: 'attack', forms: ['melee', 'aoe', 'slam'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.9,
        addedDamageEffectiveness: 1.5,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('zealot_penitent', 'B', '4B', 'T', {
        displayName: '处决',
        summaryDesc: '敌血<25%，额外1.4W/1/0单击IAS',
        conditionSummary: '目标生命<25%时发动0蓝IAS重击（CD100F）',
        tagProfile: { mode: 'attack', forms: ['melee', 'slam'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.4,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('zealot_penitent', 'B', '4B', 'U', {
        displayName: '血誓',
        summaryDesc: '自身生命低于35%时物理减伤+12点（守50%物减上限）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'zealot_penitent',
        'B',
        '4B',
        'L',
        '厚血',
        '裂地P命中回血由2%翻倍至4%最大生命',
        '舍身Q每点实付生命附加物理基伤由1.2倍降至1.0倍',
        '高血量稳健续航重击构筑'
      ),
      R: makeMutex(
        'zealot_penitent',
        'B',
        '4B',
        'R',
        '绝境',
        '舍身Q释放门槛降至生命>15%；低于35%血时生命支付降至4%并获实付血2倍护盾',
        '需维持低血线以触发减费与双倍护盾收益（仍严格遵守留1血铁律）',
        '低血护盾燃血爆发构筑'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ALL_MELEE_FAMILIES,
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b04',
      starterOffBaseFamily: null,
      equipmentProgressionHint: '近战单/双手→生命/低血',
      minimalDivergenceAssertion: '生命支付严禁致死(>=1血)；绝境30%血可Q且实付血:盾=1:2',
    },
  },

  // ==================== 5A: 圣堂裁决官 · 祝锤 ====================
  'holy_crusader.A': {
    routeKey: 'holy_crusader.A',
    shorthand: '5A',
    masteryId: 'holy_crusader',
    branch: 'A',
    routeTitle: '圣堂裁决官 · 祝锤',
    loopSummary: '铺设独立计时旋转祝锤场，达上限后召回沿途穿透打击；满锤等待召回时不覆盖续P',
    skills: {
      P: makeSkill('holy_crusader', 'A', '5A', 'P', {
        displayName: '祝锤',
        summaryDesc: '.65S魔/.5/7，旋转场75F周期15F（默认上限2）',
        conditionSummary: '未满锤上限时铺设旋转祝锤场（7蓝；满锤待召回时转普攻不覆盖旧锤）',
        tagProfile: { mode: 'spell', forms: ['field', 'aoe'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.65,
        addedDamageEffectiveness: 0.5,
        baseManaCost: 7,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('holy_crusader', 'A', '5A', 'Q', {
        displayName: '召回',
        summaryDesc: '满上限锤时收回全部，各1S魔/.7/共8蓝，沿途各敌一次',
        conditionSummary: '在场祝锤达到当前上限（巡礼R另需最早锤余寿≤30F）时全部召回（共8蓝）',
        tagProfile: { mode: 'spell', forms: ['projectile', 'aoe'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 0.7,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('holy_crusader', 'A', '5A', 'T', {
        displayName: '敕令',
        summaryDesc: '精英在场标记75F，在场祝锤场心移至目标',
        conditionSummary: '精英或首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('holy_crusader', 'A', '5A', 'U', {
        displayName: '祝福',
        summaryDesc: '队伍普通伤害+12%光环（受光环效果放大）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['magic'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'holy_crusader',
        'A',
        '5A',
        'L',
        '疾铸',
        '祝锤同屏上限升至3柄',
        '每柄祝锤寿命由75F缩短至60F，且需满3柄才可触发召回Q',
        '高频铺锤与三锤齐收爆发'
      ),
      R: makeMutex(
        'holy_crusader',
        'A',
        '5A',
        'R',
        '巡礼',
        '祝锤寿命延至120F，祝福U团队光环基础加成翻倍至+24%',
        '祝锤跳伤周期放缓至20F，且仅当最早到期锤余寿≤30F时才可召回Q',
        '长驻场光环统御路线，适配队伍/佣兵协同'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b06',
      starterOffBaseFamily: 'b33',
      equipmentProgressionHint: '权杖→施速/光环',
      minimalDivergenceAssertion: '各锤独立计时；满锤待召回不覆盖P；疾铸3锤60F vs 巡礼120F余寿≤30F召回',
    },
  },

  // ==================== 5B: 圣堂裁决官 · 狂热盾击 ====================
  'holy_crusader.B': {
    routeKey: 'holy_crusader.B',
    shorthand: '5B',
    masteryId: 'holy_crusader',
    branch: 'B',
    routeTitle: '圣堂裁决官 · 狂热盾击',
    loopSummary: '强制持盾校验；护甲转攻RATA叠加武器基伤，盾撞与格挡双轨积攒裁决释放范围重击',
    skills: {
      P: makeSkill('holy_crusader', 'B', '5B', 'P', {
        displayName: '盾撞',
        summaryDesc: '.8W/.75/2，附护甲×.06物，积1裁决≤3',
        conditionSummary: '需装备盾牌（2蓝，附护甲6%物理基础并积1裁决）',
        tagProfile: {
          mode: 'attack',
          forms: ['melee', 'shield_bash', 'slam'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 0.8,
        addedDamageEffectiveness: 0.75,
        baseManaCost: 2,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('holy_crusader', 'B', '5B', 'Q', {
        displayName: '裁决',
        summaryDesc: '满3裁决耗尽，1.5W/1/6加护甲×.12物，范围',
        conditionSummary: '持盾且裁决层数满3时施放（6蓝，范围3格5敌）',
        tagProfile: {
          mode: 'attack',
          forms: ['melee', 'aoe', 'shield_bash', 'slam'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.5,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 6,
        rangeGrids: 2,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('holy_crusader', 'B', '5B', 'T', {
        displayName: '架盾',
        summaryDesc: '≥2敌或精英，50F格挡+20点',
        conditionSummary: '持盾且活敌≥2或精英在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['shield_bash'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('holy_crusader', 'B', '5B', 'U', {
        displayName: '荆冠',
        summaryDesc: '固定反伤+0.6S物，成功格挡积1裁决≤3',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'holy_crusader',
        'B',
        '5B',
        'L',
        '破阵',
        '裁决Q护甲附加系数由0.12升至0.20',
        '自身格挡率−10点',
        '主动重甲猛攻路线',
        [
          {
            id: 'node_5BL_block_minus_10',
            key: 'block',
            scope: 'self',
            op: 'flat',
            value: -10,
            unit: 'pct_point',
            sourceId: 'holy_crusader.B.L',
          },
        ]
      ),
      R: makeMutex(
        'holy_crusader',
        'B',
        '5B',
        'R',
        '棘垒',
        '成功格挡触发反伤时额外附加护甲×0.15固定物理反伤',
        '盾撞P与裁决Q的武器W系数减半（分别降至0.4W与0.75W）',
        '堡垒格挡反伤路线，反伤单步终止不递归'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ['b01', 'b03', 'b05', 'b06', 'b07', 'b08'],
      requiresShield: true,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b05',
      starterOffBaseFamily: 'b34',
      equipmentProgressionHint: '单手+盾→甲/反伤',
      minimalDivergenceAssertion: '卸盾立即禁用5B盾击动作；破阵Q甲项.2 vs 棘垒格挡反伤+甲×.15',
    },
  },

  // ==================== 6A: 夜帷刺客 · 哨卫 ====================
  'shadow_assassin.A': {
    routeKey: 'shadow_assassin.A',
    shorthand: '6A',
    masteryId: 'shadow_assassin',
    branch: 'A',
    routeTitle: '夜帷刺客 · 哨卫',
    loopSummary: '14F非攻击部署时钟与哨卫独立射击时钟分离；满塔且未达超载余寿时普攻等待不覆盖旧塔',
    skills: {
      P: makeSkill('shadow_assassin', 'A', '6A', 'P', {
        displayName: '哨卫',
        summaryDesc: '部署8蓝，最多2塔存150F，每18F射.55S电/.45（读P槽G）',
        conditionSummary: '在场塔数低于有效上限时部署（8蓝；满塔时转普攻等待，不覆盖在场塔）',
        tagProfile: { mode: 'trap', forms: ['construct'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'deploy',
        baseSourceKind: 'spell',
        routeCoeff: 0.55,
        addedDamageEffectiveness: 0.45,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('shadow_assassin', 'A', '6A', 'Q', {
        displayName: '超载',
        summaryDesc: '塔满且至少一塔余寿≤50F，10蓝令各塔立即射1S电/.6（读Q槽G）并拆除',
        conditionSummary: '在场哨卫已满有效上限且最早塔剩余寿命≤50F时齐射拆除（10蓝）',
        tagProfile: { mode: 'trap', forms: ['projectile', 'construct'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 0.6,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('shadow_assassin', 'A', '6A', 'T', {
        displayName: '校靶',
        summaryDesc: '精英标记100F，哨卫与盟友集火',
        conditionSummary: '精英或首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('shadow_assassin', 'A', '6A', 'U', {
        displayName: '引线',
        summaryDesc: '部署速度+20点',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'shadow_assassin',
        'A',
        '6A',
        'L',
        '蜂巢',
        '哨卫基础上限+1（升至3座，叠加词缀硬顶4座）',
        '每座哨卫基础射击周期+4F（由18F放缓至22F）',
        '多塔阵地覆盖，强化超载齐射总段数',
        [
          {
            id: 'node_6AL_sentry_cap_1',
            key: 'sentry_cap',
            scope: 'trap',
            op: 'flat',
            value: 1,
            unit: 'count',
            sourceId: 'shadow_assassin.A.L',
          },
        ]
      ),
      R: makeMutex(
        'shadow_assassin',
        'A',
        '6A',
        'R',
        '齐鸣',
        '超载Q拆除前令每座塔追加第二发0.5S电齐射',
        '部署P动作帧+3F',
        '强化超载窗口爆发峰值'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b09',
      starterOffBaseFamily: 'b33',
      equipmentProgressionHint: '爪→部署/塔速',
      minimalDivergenceAssertion: '满塔等待用普攻而非覆盖P；部署不触发攻击施放；塔不继承本体ED/暴击',
    },
  },

  // ==================== 6B: 夜帷刺客 · 凤凰武学 ====================
  'shadow_assassin.B': {
    routeKey: 'shadow_assassin.B',
    shorthand: '6B',
    masteryId: 'shadow_assassin',
    branch: 'B',
    routeTitle: '夜帷刺客 · 凤凰武学',
    loopSummary: '聚爪攒聚气球(上限6)，凤凰终结逐球抽保球率（至少实耗1球，保留球不计伤）',
    skills: {
      P: makeSkill('shadow_assassin', 'B', '6B', 'P', {
        displayName: '聚爪',
        summaryDesc: '.85W/.85/0，命中+1聚气球≤6',
        conditionSummary: '0蓝机动近战攒球（双爪时主副手轮流采样）',
        tagProfile: { mode: 'attack', forms: ['melee', 'martial'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 0.85,
        addedDamageEffectiveness: 0.85,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('shadow_assassin', 'B', '6B', 'Q', {
        displayName: '凤凰',
        summaryDesc: '≥3球耗全部（逐球抽保留，至少耗1），1W/1/6，每实耗球加.3W等值火，范围',
        conditionSummary: '聚气球达到门槛（默认3，迅决2，圆满6）时终结爆发（6蓝，范围3格5敌）',
        tagProfile: {
          mode: 'attack',
          forms: ['melee', 'aoe', 'martial'],
          nativeElements: ['phys', 'fire'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 6,
        rangeGrids: 2,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('shadow_assassin', 'B', '6B', 'T', {
        displayName: '凝神',
        summaryDesc: '零球且精英，+2球',
        conditionSummary: '当前0球且精英/首领在场时快速起手（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['martial'], nativeElements: ['fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('shadow_assassin', 'B', '6B', 'U', {
        displayName: '回环',
        summaryDesc: '保球率+20点（守85%上限）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'shadow_assassin',
        'B',
        '6B',
        'L',
        '迅决',
        '凤凰Q释放门槛降至2球',
        '每颗实耗球附加火焰基伤由0.30W降至0.22W',
        '高频轻终结循环，不依赖高保球装备'
      ),
      R: makeMutex(
        'shadow_assassin',
        'B',
        '6B',
        'R',
        '圆满',
        '保球率额外+30点（连同回环可达50+，守85%上限）',
        '凤凰Q必须攒满6球才可施放',
        '重型满球循环，逐球保留但至少实耗1球',
        [
          {
            id: 'node_6BR_charge_retention_30',
            key: 'charge_retention',
            scope: 'self',
            op: 'flat',
            value: 30,
            unit: 'pct_point',
            sourceId: 'shadow_assassin.B.R',
          },
        ]
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ['b01', 'b07', 'b08', 'b09'],
      requiresShield: false,
      dualWieldRule: 'dual_claw_b09',
      starterMainBaseFamily: 'b09',
      starterOffBaseFamily: 'b09',
      equipmentProgressionHint: '爪或单手机动近战→IAS/保留',
      minimalDivergenceAssertion: '逐球抽保留且至少实耗1球，保留球绝不计入实耗增伤',
    },
  },

  // ==================== 7A: 朔风游侠 · 穿云射手 ====================
  'valkyrie_ranger.A': {
    routeKey: 'valkyrie_ranger.A',
    shorthand: '7A',
    masteryId: 'valkyrie_ranger',
    branch: 'A',
    routeTitle: '朔风游侠 · 穿云射手',
    loopSummary: '保留攻击/投射物/IAS/攻吸标签，支持物理ED、转冰、高速点伤、命中触发、毒持续五向构筑',
    skills: {
      P: makeSkill('valkyrie_ranger', 'A', '7A', 'P', {
        displayName: '穿云',
        summaryDesc: '1.1W/1/3，命中+1瞄准≤3',
        conditionSummary: '基础射击动作（3蓝，命中积1瞄准）',
        tagProfile: {
          mode: 'attack',
          forms: ['ranged', 'projectile'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.1,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 3,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('valkyrie_ranger', 'A', '7A', 'Q', {
        displayName: '齐射',
        summaryDesc: '≥3敌发3箭各.9W/.8/共9蓝；1-2敌满3瞄准耗尽改2W/1.5/9单箭',
        conditionSummary: '敌≥3齐射覆场（同批每敌主命中1次）；敌<3满3瞄准狙击重箭（共9蓝）',
        tagProfile: {
          mode: 'attack',
          forms: ['ranged', 'projectile'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 0.9,
        addedDamageEffectiveness: 0.8,
        baseManaCost: 9,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('valkyrie_ranger', 'A', '7A', 'T', {
        displayName: '猎印',
        summaryDesc: '精英标记100F，来自本人的投射暴击率+10点',
        conditionSummary: '精英或首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('valkyrie_ranger', 'A', '7A', 'U', {
        displayName: '风弦',
        summaryDesc: '穿刺率+25点（守100%上限）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'valkyrie_ranger',
        'A',
        '7A',
        'L',
        '散羽',
        '群体齐射初弹数+2（升至5箭）',
        '单敌/双敌满瞄准Q系数由2.0W降至1.6W',
        '宽扇面群清覆盖，多余初弹不免费重叠单敌'
      ),
      R: makeMutex(
        'valkyrie_ranger',
        'A',
        '7A',
        'R',
        '鹰眼',
        '群射亦改为1箭2.0W/1.5重矢，且齐射Q暴击率+15点',
        '齐射Q动作帧+3F',
        '高穿刺直线重狙暴击路线'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ['b10', 'b11', 'b12', 'b13', 'b14'],
      requiresShield: false,
      dualWieldRule: 'dual_hand_xbow_b13',
      starterMainBaseFamily: 'b11',
      starterOffBaseFamily: 'b36',
      equipmentProgressionHint: '弓弩(配箭袋或双13手弩)→ED转伤/高速点伤/命中触发',
      minimalDivergenceAssertion: '多余箭对单敌不全中；全转冰仍按攻击IAS与攻吸结算',
    },
  },

  // ==================== 7B: 朔风游侠 · 裂变投掷 ====================
  'valkyrie_ranger.B': {
    routeKey: 'valkyrie_ranger.B',
    shorthand: '7B',
    masteryId: 'valkyrie_ranger',
    branch: 'B',
    routeTitle: '朔风游侠 · 裂变投掷',
    loopSummary: '投枪分裂未用分支积势，雷裂清势增电伤；游电强化连锁，回锋允许最多2分支0.25集中单敌',
    skills: {
      P: makeSkill('valkyrie_ranger', 'B', '7B', 'P', {
        displayName: '掣枪',
        summaryDesc: '1W/.9/4，分裂2，未用分支积1势/支≤4',
        conditionSummary: '投枪建势动作（4蓝，无副目标时未用分裂转存为势）',
        tagProfile: {
          mode: 'attack',
          forms: ['ranged', 'projectile', 'split'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 0.9,
        baseManaCost: 4,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('valkyrie_ranger', 'B', '7B', 'Q', {
        displayName: '雷裂',
        summaryDesc: '≥3敌或满4势，1.35W/1/10，加.5S电，分裂3，清势每势加.1S电',
        conditionSummary: '活敌≥3或势满4层时施放（10蓝，清空全部势附加闪电S基伤）',
        tagProfile: {
          mode: 'attack',
          forms: ['ranged', 'projectile', 'split'],
          nativeElements: ['phys', 'light'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.35,
        addedDamageEffectiveness: 1.0,
        baseManaCost: 10,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('valkyrie_ranger', 'B', '7B', 'T', {
        displayName: '引索',
        summaryDesc: '精英在场下一枪折返一次(×0.4)',
        conditionSummary: '精英或首领在场时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: [], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('valkyrie_ranger', 'B', '7B', 'U', {
        displayName: '跃雷',
        summaryDesc: '主弹连锁跳数+1（回锋R下禁连锁不生效）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['light'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 10,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'valkyrie_ranger',
        'B',
        '7B',
        'L',
        '游电',
        '投枪连锁跳数+2',
        '投枪分裂子弹数−1（P降至1分裂，Q降至2分裂）',
        '大范围电链弹射清群，单敌不平白多跳'
      ),
      R: makeMutex(
        'valkyrie_ranger',
        'B',
        '7B',
        'R',
        '回锋',
        '剩余未命中分裂分支最多2次按0.25段权集中命中原目标；单敌每次P保底至少+1势',
        '禁用一切连锁弹射，且已集中的分支不再重复产势（与折返共享单敌2次额外额）',
        '赋予密度流可控的单体集中出口'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ['b15'],
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b15',
      starterOffBaseFamily: 'b33',
      equipmentProgressionHint: '投枪(可配盾)→分裂/集中',
      minimalDivergenceAssertion: '有无第二目标时分裂去向与产势对比；回锋单敌最多2×0.25集中且与折返共享2额外额',
    },
  },

  // ==================== 8A: 荒野古祭司 · 灾害 ====================
  'primal_druid.A': {
    routeKey: 'primal_druid.A',
    shorthand: '8A',
    masteryId: 'primal_druid',
    branch: 'A',
    routeTitle: '荒野古祭司 · 灾害',
    loopSummary: '龙卷追踪场与火山定点场双持续场交叠（同帧同目标最多2场且第2场×0.5，端点不直击）',
    skills: {
      P: makeSkill('primal_druid', 'A', '8A', 'P', {
        displayName: '龙卷',
        summaryDesc: '.55S物/.45/7，追踪场90F周期18F（默认上限2）',
        conditionSummary: '铺设或续补龙卷风持续场（7蓝）',
        tagProfile: { mode: 'spell', forms: ['field', 'aoe'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.55,
        addedDamageEffectiveness: 0.45,
        baseManaCost: 7,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('primal_druid', 'A', '8A', 'Q', {
        displayName: '火山',
        summaryDesc: '敌≥2或精英且无火山，.8S火/.6/12，定点场100F周期20F（上限1）',
        conditionSummary: '（活敌≥2或精英/首领在场）且当前无火山场时布设（12蓝）',
        tagProfile: { mode: 'spell', forms: ['field', 'aoe'], nativeElements: ['fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'spell',
        routeCoeff: 0.8,
        addedDamageEffectiveness: 0.6,
        baseManaCost: 12,
        rangeGrids: 8,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('primal_druid', 'A', '8A', 'T', {
        displayName: '风眼',
        summaryDesc: '目标离开持续场半径时，将最近持续场移至目标脚下',
        conditionSummary: '存在活跃持续场且目标超出最近场覆盖半径时施放（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['field'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('primal_druid', 'A', '8A', 'U', {
        displayName: '余烬',
        summaryDesc: '持续场命中施加点燃几率+25点',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura'], nativeElements: ['fire'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'primal_druid',
        'A',
        '8A',
        'L',
        '风带',
        '龙卷P基础跳伤周期−4F（由18F缩短至14F）',
        '龙卷P失去自动追踪能力（改为定点场，移动目标需靠风眼T重定位）',
        '静止目标高频双龙卷压制，移动目标损失可测'
      ),
      R: makeMutex(
        'primal_druid',
        'A',
        '8A',
        'R',
        '熔峰',
        '火山Q基础跳伤周期−5F（由20F缩短至15F）',
        '龙卷P同屏基础上限降至1个',
        '强化火系周期直击与重型点燃覆盖'
      ),
    },
    weaponRule: {
      allowsUnarmed: true,
      allowedMainHandFamilies: 'any_legal',
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b22',
      starterOffBaseFamily: null,
      equipmentProgressionHint: '自然杖→场速/火异常',
      minimalDivergenceAssertion: '风带周期14F但移动目标脱离场损失可测；熔峰火山周期15F且龙卷限1',
    },
  },

  // ==================== 8B: 荒野古祭司 · 变形 ====================
  'primal_druid.B': {
    routeKey: 'primal_druid.B',
    shorthand: '8B',
    masteryId: 'primal_druid',
    branch: 'B',
    routeTitle: '荒野古祭司 · 变形',
    loopSummary: '狼形高速流血攒野性与兽群协战，或切熊形高护甲附加重击震地，不强制绑定单一武器',
    skills: {
      P: makeSkill('primal_druid', 'B', '8B', 'P', {
        displayName: '撕裂',
        summaryDesc: '1W/.9/0，流血+35点，命中积1野性≤4',
        conditionSummary: '0蓝变形近战（命中积1野性，流血率+35点）',
        tagProfile: {
          mode: 'attack',
          forms: ['melee', 'shapeshift'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.0,
        addedDamageEffectiveness: 0.9,
        baseManaCost: 0,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
      }),
      Q: makeSkill('primal_druid', 'B', '8B', 'Q', {
        displayName: '震地',
        summaryDesc: '满4野性耗尽，1.8W/1.4/6，范围',
        conditionSummary: '野性满4层时施放（6蓝，范围3格5敌）',
        tagProfile: {
          mode: 'attack',
          forms: ['melee', 'aoe', 'shapeshift'],
          nativeElements: ['phys'],
          nature: 'direct',
        },
        speedDriver: 'ias',
        baseSourceKind: 'weapon',
        routeCoeff: 1.8,
        addedDamageEffectiveness: 1.4,
        baseManaCost: 6,
        rangeGrids: 2,
        isAoe: true,
        aoeRadiusGrids: 3,
        aoeMaxTargets: 5,
        baseCooldownFrames: 0,
      }),
      T: makeSkill('primal_druid', 'B', '8B', 'T', {
        displayName: '呼狼',
        summaryDesc: '缺狼且召唤容量足够时召1只狂狼（占2容量，读T槽G）',
        conditionSummary: '在场狼数低于有效狼上限（默认1，狼群L为3）且余量≥2时召唤（8蓝，CD100F）',
        tagProfile: { mode: 'spell', forms: ['construct'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 8,
        rangeGrids: 8,
        isAoe: false,
        baseCooldownFrames: 100,
      }),
      U: makeSkill('primal_druid', 'B', '8B', 'U', {
        displayName: '兽心',
        summaryDesc: '变形维持：默认狼人基础IAS+15点（熊身R改为护甲+35%且失狼人IAS）',
        conditionSummary: '未覆盖时续持（10蓝，持续250F）',
        tagProfile: { mode: 'spell', forms: ['aura', 'shapeshift'], nativeElements: ['phys'], nature: 'direct' },
        speedDriver: 'fcr_normal',
        baseSourceKind: 'none',
        routeCoeff: 0,
        addedDamageEffectiveness: 0,
        baseManaCost: 10,
        rangeGrids: 2,
        isAoe: false,
        baseCooldownFrames: 0,
        baseSustainDurationFrames: 250,
      }),
    },
    mutexNodes: {
      L: makeMutex(
        'primal_druid',
        'B',
        '8B',
        'L',
        '狼群',
        '有效狂狼召唤上限由1只提升至3只（共占6容量）',
        '震地Q武器系数−0.4W（降至1.4W）',
        '高速狼人三狼协同与流血叠层'
      ),
      R: makeMutex(
        'primal_druid',
        'B',
        '8B',
        'R',
        '熊身',
        '兽心U改为护甲+35%，震地Q获得重击slam标签并附加护甲×0.10物理基伤（保留1只基础狼）',
        '失去狼人+15点IAS，且撕裂P与震地Q动作帧+3F',
        '重甲巨熊护甲转攻重击路线'
      ),
    },
    weaponRule: {
      allowsUnarmed: false,
      allowedMainHandFamilies: ALL_MELEE_FAMILIES,
      requiresShield: false,
      dualWieldRule: 'forbidden',
      starterMainBaseFamily: 'b03',
      starterOffBaseFamily: 'b35',
      equipmentProgressionHint: '任近战→流血/重甲',
      minimalDivergenceAssertion: '切熊身无狼人+15 IAS但获+35%甲与Q护甲×0.10物及+3F动作帧',
    },
  },
};

export const ALL_ROUTE_KEYS_V3: readonly RouteKeyV3[] = [
  'storm_sorcery.A',
  'storm_sorcery.B',
  'necrotic_artifice.A',
  'necrotic_artifice.B',
  'horadric_arcanist.A',
  'horadric_arcanist.B',
  'zealot_penitent.A',
  'zealot_penitent.B',
  'holy_crusader.A',
  'holy_crusader.B',
  'shadow_assassin.A',
  'shadow_assassin.B',
  'valkyrie_ranger.A',
  'valkyrie_ranger.B',
  'primal_druid.A',
  'primal_druid.B',
] as const;

export function getRouteKitV3(masteryId: MasteryIdV3, branch: RouteBranchV3): RouteKitBlueprintV3 {
  return ROUTE_KITS_V3[`${masteryId}.${branch}`];
}

/**
 * Exports all `64` route skills + `32` mutex nodes (`96` definitions) as strict `DefinitionV3[]`
 * so `DefinitionRegistryV3` validates all IDs/handlers and excludes `displayName` from functional digest.
 */
export function buildMasteryRouteSkillDefinitionsV3(): DefinitionV3[] {
  const defs: DefinitionV3[] = [];
  for (const rKey of ALL_ROUTE_KEYS_V3) {
    const kit = ROUTE_KITS_V3[rKey];
    for (const slot of ['P', 'Q', 'T', 'U'] as const) {
      const sk = kit.skills[slot];
      defs.push({
        id: sk.skillId,
        revision: 1,
        category: 'skill',
        displayName: sk.displayName,
        description: sk.summaryDesc,
        tags: [
          'v3_route_skill',
          kit.shorthand,
          `slot_${slot}`,
          sk.tagProfile.mode,
          ...sk.tagProfile.forms,
          ...sk.tagProfile.nativeElements,
        ],
        effects: [],
        sourceKeys: [`route:${kit.routeKey}`],
      });
    }
    for (const choice of ['L', 'R'] as const) {
      const nd = kit.mutexNodes[choice];
      defs.push({
        id: nd.nodeId,
        revision: 1,
        category: 'skill',
        displayName: nd.displayName,
        description: `${nd.benefitDesc}；代价：${nd.costOrPenaltyDesc}`,
        tags: ['v3_mutex_node', kit.shorthand, `node_${choice}`],
        effects: [...nd.passiveEffects],
        sourceKeys: [`route_node:${kit.routeKey}:${choice}`],
      });
    }
  }
  return defs;
}

export interface RouteEquipmentValidationResultV3 {
  valid: boolean;
  routeKey: RouteKeyV3;
  activeMutexNode: MutexNodeChoiceV3;
  dualWieldActive: boolean;
  fullReplacementSourceId: string | null;
  violations: Array<{
    code:
      | 'OFFHAND_ALONE_NO_MAINHAND'
      | 'TWO_HANDED_BLOCKS_OFFHAND'
      | 'QUIVER_INCOMPATIBLE_MAINHAND'
      | 'DUAL_WIELD_UNAUTHORIZED'
      | 'MAINHAND_WEAPON_REQUIRED'
      | 'MAINHAND_FAMILY_FORBIDDEN'
      | 'SHIELD_REQUIRED'
      | 'MULTIPLE_FULL_REPLACEMENTS'
      | 'REPLACE_CONFLICTS_WITH_HARD_ACTION_CONDITION'
      | 'SCATTER_FORBIDDEN_CONFLICT';
    equipSlot: EquipSlotV3 | 'global';
    detail: string;
  }>;
}

/**
 * Validates equipped weapons, off-hand holdings, dual-wield permissions, and `replace_action_form`
 * rules (`Q18, Q19, Q32`, `ITEMS.md §48家族`, `ROUTES.md §互斥节点`).
 */
export function validateRouteEquipmentLegalityV3(params: {
  primaryMastery: MasteryIdV3;
  routeBranch: RouteBranchV3;
  mutexNode: MutexNodeChoiceV3;
  equippedUids: Partial<Record<EquipSlotV3, string>>;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
}): RouteEquipmentValidationResultV3 {
  const routeKey: RouteKeyV3 = `${params.primaryMastery}.${params.routeBranch}`;
  const kit = ROUTE_KITS_V3[routeKey];
  const rule = kit.weaponRule;
  const violations: RouteEquipmentValidationResultV3['violations'] = [];

  const mainUid = params.equippedUids.main_hand;
  const offUid = params.equippedUids.off_hand;
  const mainItem = mainUid ? params.ledger[mainUid] : undefined;
  const offItem = offUid ? params.ledger[offUid] : undefined;
  const mainBase = mainItem ? params.registry.byId.get(mainItem.baseId)?.baseMeta : undefined;
  const offBase = offItem ? params.registry.byId.get(offItem.baseId)?.baseMeta : undefined;

  const mainIsWeapon =
    mainBase?.slotGroup === 'weapon_1h' || mainBase?.slotGroup === 'weapon_2h';
  const offIsWeapon =
    offBase?.slotGroup === 'weapon_1h' || offBase?.slotGroup === 'weapon_2h';
  const offIsShield = offBase?.slotGroup === 'shield';
  const offIsQuiver = offBase?.slotGroup === 'quiver';

  // 1. Off-hand weapon alone without main-hand weapon is illegal ("单独装备副手不解锁主手动作")
  if (!mainIsWeapon && offIsWeapon) {
    violations.push({
      code: 'OFFHAND_ALONE_NO_MAINHAND',
      equipSlot: 'off_hand',
      detail: 'Cannot wield an off-hand weapon without a main-hand weapon',
    });
  }
  if (!mainIsWeapon && offIsQuiver) {
    violations.push({
      code: 'QUIVER_INCOMPATIBLE_MAINHAND',
      equipSlot: 'off_hand',
      detail: 'Quiver (b36) requires an equipped bow or heavy crossbow (b10/b11/b12/b14)',
    });
  }

  // 2. 2H weapon + off-hand rule ("10–12/14仅允许副位36，36也仅配上述")
  if (mainBase?.slotGroup === 'weapon_2h' && offItem) {
    if (offIsQuiver && QUIVER_COMPAT_MAIN_FAMILIES.has(mainBase.familyCode)) {
      // Legal bow/heavy-xbow + quiver pairing!
    } else {
      violations.push({
        code: 'TWO_HANDED_BLOCKS_OFFHAND',
        equipSlot: 'off_hand',
        detail: `Two-handed weapon (${mainBase.familyCode}) forbids off-hand item (${offBase?.familyCode ?? offItem.baseId})`,
      });
    }
  }
  if (offIsQuiver && mainBase && !QUIVER_COMPAT_MAIN_FAMILIES.has(mainBase.familyCode)) {
    violations.push({
      code: 'QUIVER_INCOMPATIBLE_MAINHAND',
      equipSlot: 'off_hand',
      detail: `Quiver (b36) cannot pair with main-hand family ${mainBase.familyCode}`,
    });
  }

  // 3. Dual-wield authorization ("双持仅4A两把单手近战、6B双爪、7A双13。未授权双持禁用")
  let dualWieldActive = false;
  if (mainIsWeapon && offIsWeapon && mainBase && offBase) {
    if (
      rule.dualWieldRule === 'melee_1h' &&
      mainBase.slotGroup === 'weapon_1h' &&
      offBase.slotGroup === 'weapon_1h' &&
      (ONE_HAND_MELEE_FAMILIES as readonly string[]).includes(mainBase.familyCode) &&
      (ONE_HAND_MELEE_FAMILIES as readonly string[]).includes(offBase.familyCode)
    ) {
      dualWieldActive = true;
    } else if (
      rule.dualWieldRule === 'dual_claw_b09' &&
      mainBase.familyCode === 'b09' &&
      offBase.familyCode === 'b09'
    ) {
      dualWieldActive = true;
    } else if (
      rule.dualWieldRule === 'dual_hand_xbow_b13' &&
      mainBase.familyCode === 'b13' &&
      offBase.familyCode === 'b13'
    ) {
      dualWieldActive = true;
    } else {
      violations.push({
        code: 'DUAL_WIELD_UNAUTHORIZED',
        equipSlot: 'off_hand',
        detail: `Dual-wielding (${mainBase.familyCode} + ${offBase.familyCode}) is forbidden on route ${kit.shorthand}`,
      });
    }
  }

  // 4. Route main-hand weapon & shield requirements
  if (!rule.allowsUnarmed && !mainIsWeapon) {
    violations.push({
      code: 'MAINHAND_WEAPON_REQUIRED',
      equipSlot: 'main_hand',
      detail: `Route ${kit.shorthand} requires an equipped main-hand weapon`,
    });
  } else if (
    mainIsWeapon &&
    mainBase &&
    rule.allowedMainHandFamilies !== 'any_legal' &&
    !rule.allowedMainHandFamilies.includes(mainBase.familyCode)
  ) {
    violations.push({
      code: 'MAINHAND_FAMILY_FORBIDDEN',
      equipSlot: 'main_hand',
      detail: `Route ${kit.shorthand} forbids weapon family ${mainBase.familyCode} (allowed: ${rule.allowedMainHandFamilies.join(',')})`,
    });
  }

  if (rule.requiresShield && !offIsShield) {
    violations.push({
      code: 'SHIELD_REQUIRED',
      equipSlot: 'off_hand',
      detail: `Route ${kit.shorthand} requires an equipped shield (b33–b35)`,
    });
  }

  // 5. Q32 & ROUTES.md line 54 & CATALOG.md line 30/71:
  //    - Route-specific K1/K2/D replacements on non-matching routes remain inactive/grayed rather than blocking wear
  //    - Active `replace_action_form` max 1 equipped; resolve mutex node first, reject if erasing mandatory hard condition
  //    - J40 `disable_special_scatter` conflicts with scatter concentration (`J36`, `7A-K2` on 7A, `7BR`)
  const HERO_SLOTS_FOR_REPLACE: readonly EquipSlotV3[] = [
    'main_hand', 'off_hand', 'helm', 'armor', 'gloves', 'boots', 'belt', 'amulet', 'ring_1', 'ring_2',
  ];
  const replaceEntries: Array<{ uid: string; refId: string; tags: readonly string[] }> = [];
  let hasDisableScatter = false;
  let hasEnableScatter = routeKey === 'valkyrie_ranger.B' && params.mutexNode === 'R';

  for (const eqSlot of HERO_SLOTS_FOR_REPLACE) {
    const uid = params.equippedUids[eqSlot];
    if (!uid) continue;
    const it = params.ledger[uid];
    if (!it) continue;
    const checkDef = (defId: string) => {
      const d = params.registry.byId.get(defId);
      if (!d) return;
      for (const eff of d.effects) {
        if (eff.condition.kind === 'route_is' && eff.condition.routeKey !== routeKey) {
          continue;
        }
        if (eff.key === 'replace_action_form' && eff.op === 'replace' && eff.refId) {
          replaceEntries.push({ uid, refId: eff.refId, tags: d.tags });
        } else if (eff.key === 'disable_special_scatter' && eff.normalizedValue > 0) {
          hasDisableScatter = true;
        } else if (
          (eff.key === 'authorize_special_scatter' && eff.normalizedValue > 0) ||
          (eff.key === 'route_mechanic_mod' && eff.refId === 'mech.7A_K2_scatter_and_fire_burst')
        ) {
          hasEnableScatter = true;
        }
      }
    };
    if (it.defId !== it.baseId) checkDef(it.defId);
    for (const r of [...it.implicit, ...it.fixed, ...it.rolls]) checkDef(r.affixDefId);
    if (it.quality !== 'runeword') {
      for (const cUid of it.sockets) {
        if (cUid && params.ledger[cUid]) checkDef(params.ledger[cUid].defId);
      }
    }
  }

  if (hasDisableScatter && hasEnableScatter) {
    violations.push({
      code: 'SCATTER_FORBIDDEN_CONFLICT',
      equipSlot: 'global',
      detail: 'Scatter-forbidding keystone (J40) conflicts with active scatter concentration effect (CATALOG.md J40)',
    });
  }

  if (replaceEntries.length > 1) {
    violations.push({
      code: 'MULTIPLE_FULL_REPLACEMENTS',
      equipSlot: 'global',
      detail: `At most 1 full action replacement item is allowed (Q32); found ${replaceEntries.length}`,
    });
  }

  let fullReplacementSourceId: string | null = null;
  if (replaceEntries.length === 1) {
    const rep = replaceEntries[0];
    fullReplacementSourceId = rep.uid;
    const repDef = params.registry.byId.get(rep.refId);
    const repTags = new Set([...(rep.tags || []), ...(repDef?.tags || [])]);
    // Node resolved FIRST (`先确定节点再应用完全替换，若抹掉硬性动作条件则拒穿`):
    const erasesHardCondition =
      repTags.has('erases_hard_action_condition') ||
      (routeKey === 'horadric_arcanist.B' &&
        params.mutexNode === 'R' &&
        repTags.has('bypass_full_heat_requirement')) ||
      (routeKey === 'holy_crusader.B' && repTags.has('bypass_shield_requirement')) ||
      (routeKey === 'zealot_penitent.B' && repTags.has('bypass_life_payment_floor')) ||
      (routeKey === 'zealot_penitent.B' &&
        params.mutexNode === 'R' &&
        repTags.has('conflicts_4BR_node')) ||
      (routeKey === 'shadow_assassin.B' &&
        params.mutexNode === 'R' &&
        repTags.has('bypass_6_charge_requirement'));
    if (erasesHardCondition) {
      violations.push({
        code: 'REPLACE_CONFLICTS_WITH_HARD_ACTION_CONDITION',
        equipSlot: 'global',
        detail: `Full replacement "${rep.refId}" erases mandatory hard action condition on ${kit.shorthand} (node=${params.mutexNode})`,
      });
    }
  }

  return {
    valid: violations.length === 0,
    routeKey,
    activeMutexNode: params.mutexNode,
    dualWieldActive,
    fullReplacementSourceId,
    violations,
  };
}

/**
 * Generates standard base definitions (`b01.1` .. `b48.3`, 144 bases) matching `ITEMS.md §48家族 × 3阶 = 144底材`
 * so S3 progression matrices (`80 / 56 / 224`) compile and equip real V3 base IDs cleanly!
 */
export function buildAll144BaseDefinitionsV3(): DefinitionV3[] {
  const tierPrefixes: Readonly<Record<1 | 2 | 3, string>> = {
    1: '素制',
    2: '铭刻',
    3: '遗世',
  };
  const tierMinIlvls: Readonly<Record<1 | 2 | 3, number>> = { 1: 1, 2: 32, 3: 64 };
  const tierReqLevels: Readonly<Record<1 | 2 | 3, number>> = { 1: 1, 2: 26, 3: 55 };
  const tierReqAttrs: Readonly<Record<1 | 2 | 3, number>> = { 1: 10, 2: 55, 3: 105 };
  const tierBaseMult: Readonly<Record<1 | 2 | 3, number>> = { 1: 1, 2: 3, 3: 6 };
  const tierSocketCap: Readonly<Record<1 | 2 | 3, number>> = { 1: 2, 2: 4, 3: 6 };

  const defs: DefinitionV3[] = [];
  const familyKeys = Object.keys(BASE_FAMILY_SPECS_V3).sort();
  for (const fKey of familyKeys) {
    const fam = BASE_FAMILY_SPECS_V3[fKey];
    const isWeapon = fam.slotGroup === 'weapon_1h' || fam.slotGroup === 'weapon_2h';
    for (const tier of [1, 2, 3] as const) {
      const baseId = `${fKey}.${tier}`;
      const scaledBase = fam.baseValueTier1 * tierBaseMult[tier];
      const maxSockets = Math.min(fam.tableMaxSockets, tierSocketCap[tier]);
      const hasReqAttr = fam.slotGroup !== 'ring' && fam.slotGroup !== 'amulet';

      defs.push({
        id: baseId,
        revision: 1,
        category: 'base',
        displayName: `${tierPrefixes[tier]}${fam.familyName}`,
        description: `${fam.familyName}（阶${tier}）`,
        tags: ['v3_base', fam.familyCode, fam.slotGroup, `tier_${tier}`],
        effects: fam.innatePerTier
          ? [
              {
                id: `${baseId}_innate_${fam.innatePerTier.key}`,
                key: fam.innatePerTier.key,
                scope: fam.innatePerTier.scope,
                op: fam.innatePerTier.op,
                value: fam.innatePerTier.value * tier,
                unit: fam.innatePerTier.unit,
                sourceId: baseId,
              },
            ]
          : [],
        sourceKeys: [`items_table:${baseId}`],
        baseMeta: {
          familyCode: fam.familyCode,
          tier,
          slotGroup: fam.slotGroup,
          weaponCategory: fam.weaponCategory,
          basePhysDamage: isWeapon ? scaledBase : undefined,
          baseArmor: !isWeapon && scaledBase > 0 ? scaledBase : undefined,
          baseFrames: isWeapon ? fam.baseFrames : undefined,
          maxSockets,
          minIlvl: tierMinIlvls[tier],
          reqLevel: tierReqLevels[tier],
          reqAttr: hasReqAttr ? { stat: fam.reqStat, value: tierReqAttrs[tier] } : undefined,
        },
      });
    }
  }
  return defs;
}

/**
 * Standard S3 stage progression affixes used by the 80-cell `route × stage` & 224-combo harnesses.
 */
export function buildStandardStageAffixDefinitionsV3(): DefinitionV3[] {
  const mk = (
    id: string,
    key: string,
    op: EffectSpecV3['op'],
    value: number,
    unit: EffectSpecV3['unit'],
    scope: EffectSpecV3['scope'] = 'self',
    extra: Partial<EffectSpecV3> = {}
  ): DefinitionV3 => ({
    id,
    revision: 1,
    category: 'affix',
    displayName: id,
    tags: ['s3_stage_affix'],
    effects: [
      {
        id: `${id}_eff`,
        key,
        scope,
        op,
        value,
        unit,
        sourceId: id,
        ...extra,
      },
    ],
    sourceKeys: ['s3_progression_pool'],
  });

  const list: DefinitionV3[] = [
    mk('affix.s3.local_ed', 'local_ed', 'inc', 100, 'pct_point', 'local_weapon'),
    mk('affix.s3.ias', 'ias', 'flat', 30, 'pct_point'),
    mk('affix.s3.fcr', 'fcr', 'flat', 30, 'pct_point'),
    mk('affix.s3.deploy_speed', 'deploy_speed', 'flat', 25, 'pct_point'),
    mk('affix.s3.life', 'life', 'flat', 100, 'point'),
    mk('affix.s3.mana', 'mana', 'flat', 80, 'point'),
    mk('affix.s3.armor', 'armor', 'flat', 150, 'point'),
    mk('affix.s3.res_all', 'res_all', 'flat', 18, 'pct_point'),
    mk('affix.s3.command', 'command', 'flat', 40, 'point'),
    mk('affix.s3.pierce_chance', 'pierce_chance', 'flat', 35, 'pct_point'),
    mk('affix.s3.attack_leech', 'attack_leech', 'flat', 6, 'pct_point'),
    mk('affix.s3.mana_regen', 'mana_regen_per_sec', 'flat', 6, 'point'),
    mk('affix.s3.life_regen', 'life_regen_per_sec', 'flat', 18, 'point'),
    mk('affix.s3.summon_dmg', 'dmg_summon', 'inc', 50, 'pct_point', 'summon'),
    mk('affix.s3.trap_dmg', 'dmg_trap', 'inc', 50, 'pct_point', 'trap'),
    mk('affix.s3.aura_effect', 'aura_effect', 'inc', 25, 'pct_point'),
    mk('affix.s3.charge_retention', 'charge_retention', 'flat', 20, 'pct_point'),
    mk('affix.s3.phys_to_cold', 'convert_element', 'convert', 50, 'pct_point', 'self', {
      fromElement: 'phys',
      toElement: 'cold',
    }),
    mk('affix.s3.phys_to_poison', 'convert_element', 'convert', 50, 'pct_point', 'self', {
      fromElement: 'phys',
      toElement: 'poison',
    }),
    mk('affix.s3.flat_atk_light', 'flat_attack_light', 'flat', 55, 'point'),
    mk('affix.s3.poison_dot_inc', 'dmg_poison_dot', 'inc', 60, 'pct_point'),
  ];

  for (const el of ['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as ElementV3[]) {
    list.push(mk(`affix.s3.sunder_${el}`, `sunder_${el}`, 'grant', 1, 'count'));
    list.push(mk(`affix.s3.pierce_${el}`, `pierce_${el}`, 'flat', 12, 'pct_point'));
    list.push(mk(`affix.s3.dmg_${el}`, `dmg_${el}`, 'inc', 45, 'pct_point'));
  }

  return list;
}

export type ProgressionStageCodeV3 = 'L1_INIT' | 'L25_N' | 'L50_M' | 'L80_H' | 'L99_E';

export const PROGRESSION_STAGES_80_V3: ReadonlyArray<{
  stageCode: ProgressionStageCodeV3;
  level: 1 | 25 | 50 | 80 | 99;
  difficulty: 'normal' | 'nightmare' | 'hell';
  baseTier: 1 | 2 | 3;
}> = [
  { stageCode: 'L1_INIT', level: 1, difficulty: 'normal', baseTier: 1 },
  { stageCode: 'L25_N', level: 25, difficulty: 'normal', baseTier: 1 },
  { stageCode: 'L50_M', level: 50, difficulty: 'nightmare', baseTier: 2 },
  { stageCode: 'L80_H', level: 80, difficulty: 'hell', baseTier: 3 },
  { stageCode: 'L99_E', level: 99, difficulty: 'hell', baseTier: 3 },
];

/**
 * Computes exact `VALIDATION.md` §矩阵与统计口径 point allocation for level `L`:
 *  - Primary: `先P2 → Q2 → T2 → U1，之后依P/Q/T/U循环加至各上限` (20/20/15/10)
 *  - Secondary (`L >= 10` & `hasSecondary`): `副按r/t/k循环` up to caps (15/10/10)
 *  - Attributes: balanced legal investment satisfying tier requirements (105 main stat by Tier 3) + Vit
 */
export function buildStandardProgressionAllocationV3(
  level: number,
  primaryMastery: MasteryIdV3,
  routeBranch: RouteBranchV3,
  hasSecondary: boolean
): {
  priHardRanks: Record<SkillSlotKeyV3, number>;
  secHardRanks: { r: number; t: number; k: number };
  allocatedAttrs: { str: number; dex: number; vit: number; ene: number };
  mutexNodeUnlocked: boolean;
} {
  const budget = calcLevelPointBudgetV3(level);
  const priHardRanks: Record<SkillSlotKeyV3, number> = { P: 0, Q: 0, T: 0, U: 0 };
  let remPri = budget.primaryPoolMax;

  const tryAddPri = (sk: SkillSlotKeyV3, want: number) => {
    for (let i = 0; i < want && remPri > 0; i++) {
      const curTotal = priHardRanks.P + priHardRanks.Q + priHardRanks.T + priHardRanks.U;
      if (curTotal < PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3[sk]) break;
      if (priHardRanks[sk] >= PRIMARY_SLOT_HARD_CAPS_V3[sk]) break;
      priHardRanks[sk] += 1;
      remPri -= 1;
    }
  };

  // Initial sequence: P2 -> Q2 -> T2 -> U1
  tryAddPri('P', 2);
  tryAddPri('Q', 2);
  tryAddPri('T', 2);
  tryAddPri('U', 1);

  // Cycle P -> Q -> T -> U until pool exhausted or all 4 caps (65 total) reached
  let progressed = true;
  while (remPri > 0 && progressed) {
    progressed = false;
    for (const sk of ['P', 'Q', 'T', 'U'] as const) {
      if (remPri <= 0) break;
      if (priHardRanks[sk] < PRIMARY_SLOT_HARD_CAPS_V3[sk]) {
        priHardRanks[sk] += 1;
        remPri -= 1;
        progressed = true;
      }
    }
  }

  const secHardRanks = { r: 0, t: 0, k: 0 };
  if (hasSecondary && level >= 10) {
    let remSec = budget.secondaryPoolMax;
    const secCaps = { r: 15, t: 10, k: 10 };
    let secProg = true;
    while (remSec > 0 && secProg) {
      secProg = false;
      for (const sk of ['r', 't', 'k'] as const) {
        if (remSec <= 0) break;
        if (secHardRanks[sk] < secCaps[sk]) {
          secHardRanks[sk] += 1;
          remSec -= 1;
          secProg = true;
        }
      }
    }
  }

  // Attribute distribution: ensure main weapon/offhand/armor requirements (up to 105 at Tier 3) are met, remainder to Vit!
  const kit = getRouteKitV3(primaryMastery, routeBranch);
  const mainFam = BASE_FAMILY_SPECS_V3[kit.weaponRule.starterMainBaseFamily];
  const offFam = kit.weaponRule.starterOffBaseFamily
    ? BASE_FAMILY_SPECS_V3[kit.weaponRule.starterOffBaseFamily]
    : null;
  const allocatedAttrs = { str: 0, dex: 0, vit: 0, ene: 0 };
  let remAttr = budget.attributePointsMax;

  const targetReq = level >= 55 ? 95 : level >= 26 ? 45 : 0; // +10 base = 105 / 55 / 10
  const neededStats = new Set<'str' | 'dex' | 'ene'>([mainFam.reqStat]);
  if (offFam) neededStats.add(offFam.reqStat);
  // Armor requirement stat (`b26` str / `b25` dex / `b28` ene matches mainFam.reqStat)
  for (const st of neededStats) {
    const give = Math.min(remAttr, targetReq);
    allocatedAttrs[st] += give;
    remAttr -= give;
  }
  allocatedAttrs.vit += remAttr;

  const totalPri = priHardRanks.P + priHardRanks.Q + priHardRanks.T + priHardRanks.U;
  return {
    priHardRanks,
    secHardRanks,
    allocatedAttrs,
    mutexNodeUnlocked: totalPri >= 10,
  };
}

/**
 * Materializes stage-appropriate compliant equipment for a character slot in `route × stage` (`L1/25/50/80/99`).
 */
export function equipStageCompliantGearOnSlotV3(params: {
  slot: CharacterSlotV3;
  ledger: Record<string, ItemInstanceV3>;
  stageCode: ProgressionStageCodeV3;
  uidPrefix: string;
}): void {
  const { slot, ledger, stageCode, uidPrefix } = params;
  const kit = getRouteKitV3(slot.primaryMastery, slot.routeBranch);
  const stageMeta = PROGRESSION_STAGES_80_V3.find(s => s.stageCode === stageCode)!;
  const tier = stageMeta.baseTier;
  const ilvl = Math.max(1, slot.level);

  const mainFam = BASE_FAMILY_SPECS_V3[kit.weaponRule.starterMainBaseFamily];
  const armorFamily =
    mainFam.reqStat === 'str' ? 'b26' : mainFam.reqStat === 'dex' ? 'b25' : 'b28';

  const putEquipped = (
    eqSlot: EquipSlotV3,
    baseFamily: string,
    quality: ItemInstanceV3['quality'],
    rolls: Array<{ affixDefId: string; rawValue: number }>
  ) => {
    const uid = `${uidPrefix}_${eqSlot}`;
    const baseId = `${baseFamily}.${tier}`;
    const item: ItemInstanceV3 = {
      uid,
      defId: baseId,
      baseId,
      ilvl,
      quality,
      implicit: [],
      fixed: [],
      rolls: rolls.map((r, idx) => ({
        affixDefId: r.affixDefId,
        group: `g_${idx}_${r.affixDefId}`,
        tier: tier === 3 ? 1 : tier === 2 ? 3 : 5,
        rawValue: r.rawValue,
        natural: true,
        locked: false,
      })),
      fp: quality === 'rare' || quality === 'crafted' ? 12 : 0,
      sockets: [],
      durability: { current: 40, max: 40 },
      flags: { identified: true },
      origin: `stage_${stageCode}`,
      revision: 1,
      location: { kind: 'equipped', slotId: slot.slotId, equipSlot: eqSlot },
    };
    ledger[uid] = item;
    slot.equippedUids[eqSlot] = uid;
  };

  const isSpellOrConstruct =
    kit.skills.P.tagProfile.mode === 'spell' || kit.skills.P.tagProfile.mode === 'trap';
  const primaryElem: ElementV3 = kit.skills.Q.tagProfile.nativeElements[0] ?? kit.skills.P.tagProfile.nativeElements[0] ?? 'phys';

  if (stageCode === 'L1_INIT') {
    // L1: minimum compliant white starter base + necessary off-hand ("初始发最低合规底")
    putEquipped('main_hand', kit.weaponRule.starterMainBaseFamily, 'normal', []);
    if (kit.weaponRule.starterOffBaseFamily) {
      putEquipped('off_hand', kit.weaponRule.starterOffBaseFamily, 'normal', []);
    }
    return;
  }

  const qual: ItemInstanceV3['quality'] =
    stageCode === 'L25_N'
      ? 'rare'
      : stageCode === 'L50_M'
        ? 'crafted'
        : stageCode === 'L80_H'
          ? 'rare'
          : 'unique';
  const scale = stageCode === 'L25_N' ? 0.4 : stageCode === 'L50_M' ? 0.7 : stageCode === 'L80_H' ? 0.9 : 1.0;

  const mainRolls: Array<{ affixDefId: string; rawValue: number }> = isSpellOrConstruct
    ? [
        { affixDefId: 'affix.s3.fcr', rawValue: Math.round(25 * scale) },
        { affixDefId: `affix.s3.dmg_${primaryElem}`, rawValue: Math.round(45 * scale) },
        { affixDefId: 'affix.s3.mana_regen', rawValue: Math.max(2, Math.round(6 * scale)) },
      ]
    : [
        { affixDefId: 'affix.s3.local_ed', rawValue: Math.round(120 * scale) },
        { affixDefId: 'affix.s3.ias', rawValue: Math.round(25 * scale) },
        { affixDefId: 'affix.s3.attack_leech', rawValue: Math.max(2, Math.round(5 * scale)) },
      ];

  putEquipped('main_hand', kit.weaponRule.starterMainBaseFamily, qual, mainRolls);
  if (kit.weaponRule.starterOffBaseFamily) {
    const offFam = BASE_FAMILY_SPECS_V3[kit.weaponRule.starterOffBaseFamily];
    const offIsWeapon = offFam.slotGroup === 'weapon_1h';
    putEquipped(
      'off_hand',
      kit.weaponRule.starterOffBaseFamily,
      qual,
      offIsWeapon
        ? [
            { affixDefId: 'affix.s3.local_ed', rawValue: Math.round(120 * scale) },
            { affixDefId: 'affix.s3.ias', rawValue: Math.round(20 * scale) },
          ]
        : [
            { affixDefId: 'affix.s3.life', rawValue: Math.round(80 * scale) },
            { affixDefId: 'affix.s3.res_all', rawValue: Math.round(15 * scale) },
          ]
    );
  }

  const armorRolls: Array<{ affixDefId: string; rawValue: number }> = [
    { affixDefId: 'affix.s3.life', rawValue: Math.round(100 * scale) },
    { affixDefId: 'affix.s3.armor', rawValue: Math.round(140 * scale) },
    { affixDefId: 'affix.s3.res_all', rawValue: Math.round(18 * scale) },
    { affixDefId: 'affix.s3.life_regen', rawValue: Math.max(4, Math.round(22 * scale)) },
  ];
  // Hell (`L80_H`) & Endgame (`L99_E`) add matching Sunder & Pierce ("H加破免；E允许追求套件与暗金")
  if (stageCode === 'L80_H' || stageCode === 'L99_E') {
    armorRolls.push({ affixDefId: `affix.s3.sunder_${primaryElem}`, rawValue: 1 });
    armorRolls.push({ affixDefId: `affix.s3.pierce_${primaryElem}`, rawValue: stageCode === 'L99_E' ? 16 : 10 });
  }
  if (slot.primaryMastery === 'necrotic_artifice' || slot.primaryMastery === 'primal_druid') {
    armorRolls.push({ affixDefId: 'affix.s3.command', rawValue: Math.round(40 * scale) });
    armorRolls.push({ affixDefId: 'affix.s3.summon_dmg', rawValue: Math.round(55 * scale) });
  }
  if (slot.primaryMastery === 'shadow_assassin' && slot.routeBranch === 'A') {
    armorRolls.push({ affixDefId: 'affix.s3.deploy_speed', rawValue: Math.round(25 * scale) });
    armorRolls.push({ affixDefId: 'affix.s3.trap_dmg', rawValue: Math.round(55 * scale) });
  }
  putEquipped('armor', armorFamily, qual, armorRolls);
}
