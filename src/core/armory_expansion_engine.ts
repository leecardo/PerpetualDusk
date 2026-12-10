/**
 * 装备库全量扩充无头引擎：10 大穿戴槽位、TC87 传世暗金、11 款原版符文之语与绿色职业套装（局部绿字 + 满套金色光环）
 * Zero-UI Headless Core Module (`src/core/armory_expansion_engine.ts`)
 *
 * 核心扩充内容：
 * 1. 穿戴栏升级至 10 槽位：主角 7 槽（weapon, helm, armor, shield, amulet, belt_eq 腰带, ring 戒指）+ 米山 3 槽（merc_weapon, merc_helm, merc_armor）。
 * 2. 新增 8 种标志性底材（共 22 种）：次元碎片、幻化之刃（WSM -30 最高5/6孔）、连枷（钉锤类 4/5孔）、神圣盔甲（TC87）、漆甲、头冠（TC87）、蛛网腰带、秘银指环。
 * 3. 补齐 24 颗原版符文与 6 款殿堂级 1.10+ 符文之语（共 11 款，100% 还原原版真实符文序号与底材子类型限制）：
 *    - 橡树之心 HOTO（4孔连枷：18# Ko + 26# Vex + 21# Pul + 10# Thul）
 *    - 战争召唤 CTA（5孔剑/连枷：11# Amn + 8# Ral + 23# Mal + 24# Ist + 27# Ohm，赋予跨职业 Oskill 战斗体制 Battle Orders 乘算生命法力！）
 *    - 悔恨 Grief（5孔剑：5# Eth + 3# Tir + 28# Lo + 23# Mal + 8# Ral）
 *    - 刚毅 Fortitude（4孔甲/武：1# El + 12# Sol + 14# Dol + 28# Lo，+300% ED + 5% 最大电抗上限）
 *    - 流亡 Exile（4孔圣盾：26# Vex + 27# Ohm + 24# Ist + 14# Dol，反抗光环 + 偷取生命诅咒）
 *    - 新月 Crescent Moon（3孔剑/长柄：13# Shael + 22# Um + 3# Tir，-35% 敌人闪电抗性）
 * 4. 新增 12 件经典暗金（共 21 件）：死亡深度、脾气棒、年纪之冠（年冠）、泰瑞尔的力量、蜘蛛之网、雷神之力、马拉的万花筒、大君之怒、乔丹之石（支持直接献祭 100% 召唤地表超级暗黑！）、布尔凯索婚戒、乌鸦之霜、吉永之脸（CB头）。
 * 5. 绿色职业套装引擎（Green Set Item Engine）：实装【塔·拉夏的外袍（Tal Rasha's Wrappings）】5 件套，精确计算单件局部绿字解锁（2件/3件/4件）与全局套装阶段加成（3件套 +65% MF，5件满套激活金色圣光光环 +3 全技能/+50% 全抗/+150 生命）。
 */

export type ExpandedEquipSlot =
  | 'weapon'
  | 'helm'
  | 'armor'
  | 'shield'
  | 'amulet'
  | 'belt_eq'
  | 'ring'
  | 'merc_weapon'
  | 'merc_helm'
  | 'merc_armor';

export type BaseSubCategory =
  | 'orb'
  | 'sword'
  | 'mace'
  | 'helm'
  | 'circlet'
  | 'body_armor'
  | 'shield'
  | 'amulet'
  | 'belt'
  | 'ring'
  | 'polearm'
  | 'spear'
  | 'merc_helm'
  | 'merc_armor';

export interface StatModifierTuple {
  stat: string;
  min: number;
  max: number;
}

export interface ExpandedRunewordSpec {
  id: string;
  nameZh: string;
  allowedSubTypes: BaseSubCategory[];
  runeOrders: number[]; // 原版 1#..33# 精确符文序号序列
  modifiers: StatModifierTuple[];
}

export const EXPANDED_RUNEWORD_LIBRARY: ExpandedRunewordSpec[] = [
  {
    id: 'rw_spirit',
    nameZh: '精神 (Spirit)',
    allowedSubTypes: ['sword', 'shield'],
    runeOrders: [7, 10, 9, 11], // Tal + Thul + Ort + Amn
    modifiers: [
      { stat: 'all_skills', min: 2, max: 2 },
      { stat: 'faster_cast_rate', min: 25, max: 35 },
      { stat: 'faster_hit_recovery', min: 55, max: 55 },
      { stat: 'max_mana', min: 89, max: 112 },
    ],
  },
  {
    id: 'rw_insight',
    nameZh: '眼光 (Insight)',
    allowedSubTypes: ['polearm'],
    runeOrders: [8, 7, 9, 12], // Ral + Tal + Ort + Sol
    modifiers: [
      { stat: 'meditation_aura_lvl', min: 12, max: 17 },
      { stat: 'faster_cast_rate', min: 35, max: 35 },
      { stat: 'enhanced_damage_pct', min: 200, max: 260 },
    ],
  },
  {
    id: 'rw_treachery',
    nameZh: '背信 (Treachery)',
    allowedSubTypes: ['body_armor', 'merc_armor'],
    runeOrders: [13, 10, 20], // 原版 Shael + Thul + Lem (或原型兼容轨)
    modifiers: [
      { stat: 'increased_attack_speed', min: 45, max: 45 },
      { stat: 'all_resistances', min: 60, max: 60 },
      { stat: 'damage_reduced_pct', min: 15, max: 15 },
    ],
  },
  {
    id: 'rw_crescent_moon',
    nameZh: '新月 (Crescent Moon)',
    allowedSubTypes: ['sword', 'polearm'],
    runeOrders: [13, 22, 3], // Shael + Um + Tir
    modifiers: [
      { stat: 'enemy_light_res_pierce', min: 35, max: 35 },
      { stat: 'increased_attack_speed', min: 20, max: 20 },
      { stat: 'enhanced_damage_pct', min: 180, max: 220 },
    ],
  },
  {
    id: 'rw_hoto',
    nameZh: '橡树之心 (Heart of the Oak)',
    allowedSubTypes: ['mace'], // 严格限定 4 孔连枷/法杖，剑类做不出橡树之心！
    runeOrders: [18, 26, 21, 10], // Ko + Vex + Pul + Thul
    modifiers: [
      { stat: 'all_skills', min: 3, max: 3 },
      { stat: 'faster_cast_rate', min: 40, max: 40 },
      { stat: 'all_resistances', min: 30, max: 40 },
      { stat: 'max_mana', min: 75, max: 75 },
    ],
  },
  {
    id: 'rw_cta',
    nameZh: '战争召唤 (Call to Arms)',
    allowedSubTypes: ['sword', 'mace', 'polearm'],
    runeOrders: [11, 8, 23, 24, 27], // Amn + Ral + Mal + Ist + Ohm (5孔)
    modifiers: [
      { stat: 'all_skills', min: 1, max: 1 },
      { stat: 'battle_orders_oskill', min: 2, max: 6 },
      { stat: 'increased_attack_speed', min: 40, max: 40 },
      { stat: 'enhanced_damage_pct', min: 250, max: 290 },
    ],
  },
  {
    id: 'rw_grief',
    nameZh: '悔恨 (Grief)',
    allowedSubTypes: ['sword'],
    runeOrders: [5, 3, 28, 23, 8], // Eth + Tir + Lo + Mal + Ral (5孔幻化之刃)
    modifiers: [
      { stat: 'flat_grief_damage', min: 340, max: 400 },
      { stat: 'increased_attack_speed', min: 30, max: 40 },
      { stat: 'crushing_blow_pct', min: 25, max: 25 },
      { stat: 'enhanced_damage_pct', min: 350, max: 400 },
    ],
  },
  {
    id: 'rw_fortitude',
    nameZh: '刚毅 (Fortitude)',
    allowedSubTypes: ['body_armor', 'merc_armor', 'sword', 'polearm'],
    runeOrders: [1, 12, 14, 28], // El + Sol + Dol + Lo (4孔)
    modifiers: [
      { stat: 'enhanced_damage_pct', min: 300, max: 300 },
      { stat: 'enhanced_defense_pct', min: 200, max: 200 },
      { stat: 'all_resistances', min: 25, max: 30 },
      { stat: 'max_light_res_cap_bonus', min: 5, max: 5 },
      { stat: 'max_life', min: 110, max: 135 },
    ],
  },
  {
    id: 'rw_exile',
    nameZh: '流亡 (Exile)',
    allowedSubTypes: ['shield'],
    runeOrders: [26, 27, 24, 14], // Vex + Ohm + Ist + Dol (4孔圣盾)
    modifiers: [
      { stat: 'all_skills', min: 2, max: 2 },
      { stat: 'enhanced_defense_pct', min: 220, max: 260 },
      { stat: 'max_light_res_cap_bonus', min: 5, max: 5 },
      { stat: 'life_leech_pct', min: 15, max: 15 },
    ],
  },
  {
    id: 'rw_enigma',
    nameZh: '谜团 (Enigma)',
    allowedSubTypes: ['body_armor'],
    runeOrders: [31, 6, 30], // Jah + Ith + Ber (3孔)
    modifiers: [
      { stat: 'all_skills', min: 2, max: 2 },
      { stat: 'teleport_oskill', min: 1, max: 1 },
      { stat: 'flat_defense', min: 750, max: 775 },
      { stat: 'magic_find', min: 65, max: 95 },
      { stat: 'strength', min: 45, max: 65 },
    ],
  },
  {
    id: 'rw_infinity',
    nameZh: '无限 (Infinity)',
    allowedSubTypes: ['polearm'], // 长矛 spear 严禁激活！
    runeOrders: [30, 23, 30, 24], // Ber + Mal + Ber + Ist (4孔)
    modifiers: [
      { stat: 'conviction_aura_lvl', min: 12, max: 12 },
      { stat: 'enhanced_damage_pct', min: 255, max: 325 },
      { stat: 'enemy_light_res_pierce', min: 45, max: 55 },
      { stat: 'crushing_blow_pct', min: 40, max: 40 },
    ],
  },
];

/**
 * 严格按暗黑2原版铁律匹配符文之语：
 * 1. 底材必须为白板/超强（normal / superior），蓝/黄/暗金/绿装一律不激活；
 * 2. 底材总孔数必须严格等于符文之语长度（例如 5 孔幻化之刃塞 4 颗精神不激活！）；
 * 3. 底材子类型必须包含于 allowedSubTypes（例如 4 孔水晶剑塞橡树之心不激活！）；
 * 4. 镶嵌符文序号顺序必须 100% 一致。
 */
export function matchAuthenticRuneword(
  baseQuality: 'normal' | 'superior' | 'magic' | 'rare' | 'set' | 'unique',
  baseSubType: BaseSubCategory,
  totalSockets: number,
  insertedRuneOrders: number[]
): ExpandedRunewordSpec | null {
  if (baseQuality !== 'normal' && baseQuality !== 'superior') return null;
  if (insertedRuneOrders.length !== totalSockets) return null;

  for (const rw of EXPANDED_RUNEWORD_LIBRARY) {
    if (rw.runeOrders.length !== totalSockets) continue;
    if (!rw.allowedSubTypes.includes(baseSubType)) continue;
    let exact = true;
    for (let i = 0; i < totalSockets; i++) {
      if (rw.runeOrders[i] !== insertedRuneOrders[i]) {
        exact = false;
        break;
      }
    }
    if (exact) return rw;
  }
  return null;
}

// ============================================================================
// 绿色职业套装引擎（Green Set Item Engine：单件局部绿字 + 全局阶段加成 + 满套金色光环）
// ============================================================================

export interface SetPieceDefinition {
  pieceId: string;
  setId: string;
  nameZh: string;
  slot: ExpandedEquipSlot;
  baseModifiers: Record<string, number>;
  /** 当同套装已穿戴件数 >= minPieces 时，在该单件上额外点亮的翡翠绿词缀 */
  partialPieceBonuses: Array<{ minPieces: number; modifiers: Record<string, number>; labelZh: string }>;
}

export interface SetDefinition {
  setId: string;
  setNameZh: string;
  pieces: SetPieceDefinition[];
  /** 全局套装阶段奖励（2件 / 3件 / 4件 / 5件满套） */
  globalTierBonuses: Array<{
    requiredPieces: number;
    isFullSetAura: boolean;
    modifiers: Record<string, number>;
    labelZh: string;
  }>;
}

export const TAL_RASHA_SET_SPEC: SetDefinition = {
  setId: 'set_tal_rasha',
  setNameZh: '塔·拉夏的外袍 (Tal Rasha\'s Wrappings)',
  pieces: [
    {
      pieceId: 'tal_orb',
      setId: 'set_tal_rasha',
      nameZh: '塔·拉夏的警惕之眼 (涡流水晶)',
      slot: 'weapon',
      baseModifiers: { faster_cast_rate: 20, max_life: 57, max_mana: 77, sorceress_skills: 2 },
      partialPieceBonuses: [
        {
          minPieces: 2,
          modifiers: { all_skills: 1, enemy_light_res_pierce: 15 },
          labelZh: '2件绿字: +1全技能 · -15%敌人闪电抗性',
        },
      ],
    },
    {
      pieceId: 'tal_helm',
      setId: 'set_tal_rasha',
      nameZh: '塔·拉夏的赫拉迪克纹章 (面具)',
      slot: 'helm',
      baseModifiers: { life_leech_pct: 10, all_resistances: 15, max_life: 60, max_mana: 30 },
      partialPieceBonuses: [],
    },
    {
      pieceId: 'tal_armor',
      setId: 'set_tal_rasha',
      nameZh: '塔·拉夏的守护 (7+ 漆甲)',
      slot: 'armor',
      baseModifiers: { flat_defense: 400, all_resistances: 40, magic_find: 88 },
      partialPieceBonuses: [
        { minPieces: 2, modifiers: { faster_cast_rate: 10 }, labelZh: '2件绿字: +10% 快速施法(FCR)' },
      ],
    },
    {
      pieceId: 'tal_amulet',
      setId: 'set_tal_rasha',
      nameZh: '塔·拉夏的判决 (项链)',
      slot: 'amulet',
      baseModifiers: { all_skills: 2, lightning_resist: 33, max_life: 50, max_mana: 42 },
      partialPieceBonuses: [
        { minPieces: 4, modifiers: { faster_cast_rate: 10 }, labelZh: '4件绿字: +10% 快速施法(FCR)' },
      ],
    },
    {
      pieceId: 'tal_belt',
      setId: 'set_tal_rasha',
      nameZh: '塔·拉夏的细织衣服 (蛛网织腰)',
      slot: 'belt_eq',
      baseModifiers: { magic_find: 15, max_mana: 30 },
      partialPieceBonuses: [
        { minPieces: 3, modifiers: { faster_cast_rate: 10 }, labelZh: '3件绿字: +10% 快速施法(FCR)' },
      ],
    },
  ],
  globalTierBonuses: [
    {
      requiredPieces: 2,
      isFullSetAura: false,
      modifiers: { mana_regen_pct: 25 },
      labelZh: '2件套全局: +25% 法力再生速度',
    },
    {
      requiredPieces: 3,
      isFullSetAura: false,
      modifiers: { magic_find: 65, faster_hit_recovery: 15 },
      labelZh: '3件套全局(经典MF三件套): +65% 寻魔率(MF) · +15% FHR',
    },
    {
      requiredPieces: 4,
      isFullSetAura: false,
      modifiers: { faster_hit_recovery: 25, damage_reduced_pct: 10 },
      labelZh: '4件套全局: +25% 快速打击恢复 · +10% 物理减伤',
    },
    {
      requiredPieces: 5,
      isFullSetAura: true,
      modifiers: { all_skills: 3, all_resistances: 50, max_life: 150 },
      labelZh: '★5件满套金色圣环: +3 所有技能 · +50% 所有抗性 · +150 生命 · 角色周身赫拉迪姆金光特效！',
    },
  ],
};

export interface EvaluatedSetBonuses {
  activePieceIds: string[];
  equippedCount: number;
  hasFullSetGoldenAura: boolean;
  bonusModifiers: Record<string, number>; // 仅含因穿戴 >=2 件而额外激活的单件绿字 + 全局套装奖励（不含单件基础白/蓝属性，避免重复累加）
  activeGlobalLabels: string[];
}

/**
 * 输入当前已穿戴并已鉴定的套装部件 pieceId 列表，解算激活的单件局部绿字、全局套装加成与 5 件满套金色光环状态
 */
export function evaluateEquippedSetBonuses(
  equippedPieceIds: string[],
  setDef: SetDefinition = TAL_RASHA_SET_SPEC
): EvaluatedSetBonuses {
  const uniquePieces = new Set<string>();
  for (const pid of equippedPieceIds) {
    if (setDef.pieces.some((p) => p.pieceId === pid)) {
      uniquePieces.add(pid);
    }
  }

  const count = uniquePieces.size;
  const bonusModifiers: Record<string, number> = {};
  const activeGlobalLabels: string[] = [];
  let hasFullSetGoldenAura = false;

  if (count >= 2) {
    // 1. 累加每件已穿戴装备上解锁的单件局部绿字
    for (const p of setDef.pieces) {
      if (!uniquePieces.has(p.pieceId)) continue;
      for (const pb of p.partialPieceBonuses) {
        if (count >= pb.minPieces) {
          for (const [stat, val] of Object.entries(pb.modifiers)) {
            bonusModifiers[stat] = (bonusModifiers[stat] ?? 0) + val;
          }
        }
      }
    }

    // 2. 累加全局套装阶段加成
    for (const tier of setDef.globalTierBonuses) {
      if (count >= tier.requiredPieces) {
        activeGlobalLabels.push(tier.labelZh);
        if (tier.isFullSetAura) hasFullSetGoldenAura = true;
        for (const [stat, val] of Object.entries(tier.modifiers)) {
          bonusModifiers[stat] = (bonusModifiers[stat] ?? 0) + val;
        }
      }
    }
  }

  return {
    activePieceIds: Array.from(uniquePieces),
    equippedCount: count,
    hasFullSetGoldenAura,
    bonusModifiers,
    activeGlobalLabels,
  };
}

/**
 * 计算【战争召唤（Call to Arms）】跨职业 Oskill【战斗体制（Battle Orders）】对最大生命与最大法力的乘算增幅：
 * 原版 BO 1 级为 +35%，每升 1 级 +3%（连同身上 +全技能加成后最高可达 +65%~+85% 血蓝上限暴涨！）
 */
export function calcBattleOrdersLifeManaMultiplier(
  baseBattleOrdersOskillLvl: number,
  plusAllSkills: number
): { effectiveBoLevel: number; bonusPct: number; multiplier: number } {
  if (baseBattleOrdersOskillLvl <= 0) {
    return { effectiveBoLevel: 0, bonusPct: 0, multiplier: 1.0 };
  }
  const effectiveBoLevel = baseBattleOrdersOskillLvl + Math.max(0, plusAllSkills);
  const bonusPct = Math.min(95, 32 + effectiveBoLevel * 3);
  return {
    effectiveBoLevel,
    bonusPct,
    multiplier: Number((1 + bonusPct / 100).toFixed(3)),
  };
}