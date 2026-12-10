/**
 * 暗黑破坏神2（Diablo II 1.10+）风格 25fps 帧率档位（Breakpoints）与 Gambit 战术触发链战斗引擎
 * 与 ./d2_loot_engine.ts 无缝对接，包含：
 * 1. 25fps（40ms/Tick）时间轴与原版 256 定点数帧长截断公式（FCR 施法档位、Lightning 独立施法档位、IAS+WSM 攻速档位、FHR 受击硬直档位）
 * 2. 前摇生效帧（ActionFrame）+ 后摇收招帧状态机、受击超过 1/12 血量硬直打断、施法公共延迟（Casting Delay）
 * 3. 地狱免疫与“无限”信念灵气 / 降低抵抗诅咒 1/5 效率破免公式、压碎性打击（CB）、静电立场（Static Field）地狱 50% 削血线
 * 4. 可序列化 Gambit 战术触发链评估器（支持腰带嗑大紫、给佣兵米山喂药、副手切杖放诅咒、血线危急捏回城卷轴撤离）
 * 5. Web Worker 实时逐帧步进（stepTick）与离线挂机高速蒙特卡洛 TTK 测算器（measureOfflineClearMetrics）
 */

import {
  ItemInstance,
  StatKey,
  SeededRng,
  Diablo2LootEngine,
  DropContext,
} from './d2_loot_engine';

// ============================================================================
// 1. 25fps 帧率常量与基础战斗类型定义
// ============================================================================

/** 原版暗黑2逻辑帧率：每秒 25 帧，每帧严格对应 40 毫秒 */
export const TICKS_PER_SECOND = 25;
export const TICK_DURATION_MS = 40;

/** 伤害元素属性体系 */
export type DamageElement = 'physical' | 'magic' | 'fire' | 'cold' | 'lightning' | 'poison';

/** 暗黑2七大职业标识 */
export type CharacterClassId =
  | 'sorceress'
  | 'paladin'
  | 'necromancer'
  | 'amazon'
  | 'barbarian'
  | 'druid'
  | 'assassin'
  | 'act2_mercenary'; // 第二幕沙漠枪兵（米山）

/** 职业基础动作帧率参数表（严格对应原版 AnimData.d2 常数，零硬编码自动推导全职业精确档位表） */
export interface ClassFrameProfile {
  classId: CharacterClassId;
  /** 标准法术 AnimData 基础帧常数（女巫/野蛮人 14 -> 0%为13f，档位 9/20/37/63/105/200；圣骑/死灵 16 -> 0%为15f，档位 9/18/30/48/75/125） */
  baseCastFrames: number;
  /** 施法动画速率常数（默认 256，人形态德鲁伊为 192） */
  castAnimSpeed: number;
  /** 标准法术生效前摇帧（在到达该帧前若触发 FHR 硬直，施法将被打断） */
  castActionFrame: number;
  /** 闪电/连锁闪电独立施法基础帧数（女巫为 19 -> 档位 7/15/23/35/52/78/117/194） */
  lightningCastFrames?: number;
  lightningActionFrame?: number;
  /** 普通武器攻击基础帧数 */
  baseAttackFrames: number;
  attackActionFrame: number;
  /** GetHit 受击硬直 AnimData 基础帧常数（配合原版 50 基准速度：女巫/米山 8 -> 0%为15f，档位 5/9/14/20/30/42/60/86/142/280；圣骑/野蛮人/刺客 5 -> 0%为9f，档位 7/15/27/48/86/200） */
  fhrAnimBaseFrames: number;
}

/** 各职业原版 AnimData.d2 帧率参数注册表 */
export const CLASS_FRAME_PROFILES: Record<CharacterClassId, ClassFrameProfile> = {
  sorceress: {
    classId: 'sorceress',
    baseCastFrames: 14,
    castAnimSpeed: 256,
    castActionFrame: 7,
    lightningCastFrames: 19,
    lightningActionFrame: 7,
    baseAttackFrames: 20,
    attackActionFrame: 10,
    fhrAnimBaseFrames: 8, // 0% FHR = 15帧，60% FHR = 8帧，86% FHR = 7帧
  },
  paladin: {
    classId: 'paladin',
    baseCastFrames: 16, // 0% FCR = 15帧，75% FCR = 10帧，125% FCR = 9帧
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 16,
    attackActionFrame: 7,
    fhrAnimBaseFrames: 5, // 0% FHR = 9帧，48% FHR = 5帧，86% FHR = 4帧
  },
  necromancer: {
    classId: 'necromancer',
    baseCastFrames: 16, // 0% FCR = 15帧，75% FCR = 10帧，125% FCR = 9帧
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 20,
    attackActionFrame: 9,
    fhrAnimBaseFrames: 7, // 0% FHR = 13帧，56% FHR = 7帧，86% FHR = 6帧
  },
  amazon: {
    classId: 'amazon',
    baseCastFrames: 20, // 0% FCR = 19帧，68% FCR = 13帧，99% FCR = 12帧
    castAnimSpeed: 256,
    castActionFrame: 10,
    baseAttackFrames: 17,
    attackActionFrame: 8,
    fhrAnimBaseFrames: 6, // 0% FHR = 11帧，52% FHR = 6帧，86% FHR = 5帧
  },
  barbarian: {
    classId: 'barbarian',
    baseCastFrames: 14, // 野蛮人与女巫拥有全职业并列最快施法档位（105%/200% FCR）
    castAnimSpeed: 256,
    castActionFrame: 7,
    baseAttackFrames: 17,
    attackActionFrame: 8,
    fhrAnimBaseFrames: 5, // 0% FHR = 9帧，48% FHR = 5帧，86% FHR = 4帧
  },
  druid: {
    classId: 'druid',
    baseCastFrames: 14,
    castAnimSpeed: 192, // 人形态德鲁伊 0% FCR = 18帧，99%/163% 档位特征
    castActionFrame: 9,
    baseAttackFrames: 19,
    attackActionFrame: 9,
    fhrAnimBaseFrames: 7,
  },
  assassin: {
    classId: 'assassin',
    baseCastFrames: 17, // 0% FCR = 16帧，65% FCR = 11帧，102% FCR = 10帧，174% FCR = 9帧
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 16,
    attackActionFrame: 7,
    fhrAnimBaseFrames: 5,
  },
  act2_mercenary: {
    classId: 'act2_mercenary',
    baseCastFrames: 17,
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 15, // 米山双连戳刺（Jab）单段等效帧率
    attackActionFrame: 6,
    fhrAnimBaseFrames: 8, // 米山与女巫同为 15 帧基础硬直（60% FHR = 8帧）
  },
};

// ============================================================================
// 2. 256 定点数档位（Breakpoints）核心数学公式与下一档位探测器
// ============================================================================

export interface ActionFrameTiming {
  /** 完整动作耗时总帧数（Ticks） */
  totalFrames: number;
  /** 伤害/弹道实际结算帧（第 N 帧触发效果，剩余帧数为后摇） */
  actionFrame: number;
  /** 等效每秒动作次数 */
  actionsPerSecond: number;
}

export interface BreakpointHint {
  currentStatValue: number;
  currentFrames: number;
  /** 达到下一更快档位所需的总属性值（若已达引擎硬上限则返回 null） */
  nextBreakpointValue: number | null;
  /** 还差多少点属性跨档（方便文字 UI 提示“还差 5% FCR 晋升 8 帧档位”） */
  missingToNext: number | null;
}

/**
 * 原版暗黑2施法帧数计算（256 定点数截断公式）
 * 验证：女巫 base=14 时，自动导出 0%->13f, 9%->12f, 20%->11f, 37%->10f, 63%->9f, 105%->8f, 200%->7f
 * 女巫闪电系 base=19 时，自动导出 0%->19f, 7%->18f ... 78%->13f, 117%->12f, 194%->11f
 */
export function calculateCastTiming(
  fcr: number,
  profile: ClassFrameProfile,
  isLightningAnim = false
): ActionFrameTiming {
  const clampedFcr = Math.max(0, Math.floor(fcr));
  const efcr = Math.min(75, Math.floor((clampedFcr * 120) / (clampedFcr + 120)));

  if (isLightningAnim && profile.lightningCastFrames) {
    const base = profile.lightningCastFrames;
    const step = Math.floor((256 * (100 + efcr)) / 100);
    const totalFrames = Math.max(1, Math.ceil((256 * base) / step));
    const ratio = totalFrames / base;
    const actionFrame = Math.max(1, Math.floor((profile.lightningActionFrame ?? 7) * ratio));
    return {
      totalFrames,
      actionFrame: Math.min(actionFrame, totalFrames),
      actionsPerSecond: Number((TICKS_PER_SECOND / totalFrames).toFixed(2)),
    };
  }

  const base = profile.baseCastFrames;
  const animSpeed = profile.castAnimSpeed ?? 256;
  const step = Math.floor((animSpeed * (100 + efcr)) / 100);
  const zeroFcrFrames = Math.max(1, Math.ceil((256 * base) / animSpeed) - 1);
  const totalFrames = Math.max(1, Math.ceil((256 * base) / step) - 1);
  const ratio = totalFrames / zeroFcrFrames;
  const actionFrame = Math.max(1, Math.round(profile.castActionFrame * ratio));

  return {
    totalFrames,
    actionFrame: Math.min(actionFrame, totalFrames),
    actionsPerSecond: Number((TICKS_PER_SECOND / totalFrames).toFixed(2)),
  };
}

/**
 * 原版暗黑2武器攻击帧数计算（融合装备 IAS、狂热等技能 SkillIAS 与武器基础速度 WSM）
 * WSM 越负代表底材越快（例如幻化之刃 -30，巨长斧 -10，巨神之斧 +10，战枪 +20）
 */
export function calculateAttackTiming(
  equipIas: number,
  weaponSpeedModifierWsm: number,
  skillIasBonus: number,
  profile: ClassFrameProfile
): ActionFrameTiming {
  const clampedIas = Math.max(0, Math.floor(equipIas));
  const diminishingIas = Math.floor((clampedIas * 120) / (clampedIas + 120));
  // EIAS 下限 -85（被衰老/圣冰减速时），上限 +75
  const eias = Math.max(-85, Math.min(75, diminishingIas + skillIasBonus - weaponSpeedModifierWsm));

  const base = profile.baseAttackFrames;
  const step = Math.max(38, Math.floor((256 * (100 + eias)) / 100));
  const totalFrames = Math.max(1, Math.ceil((256 * base) / step) - 1);
  const ratio = totalFrames / Math.max(1, base - 1);
  const actionFrame = Math.max(1, Math.round(profile.attackActionFrame * ratio));

  return {
    totalFrames,
    actionFrame: Math.min(actionFrame, totalFrames),
    actionsPerSecond: Number((TICKS_PER_SECOND / totalFrames).toFixed(2)),
  };
}

/**
 * 原版暗黑2快速打击恢复（FHR）硬直帧数计算
 */
/**
 * 原版暗黑2快速打击恢复（FHR）硬直帧数计算（还原 AnimData.d2 中 GetHit 基准速率 50 常数）
 * 自动精确导出全职业原版档位：例如女巫 5/9/14/20/30/42/60/86/142/280，圣骑士 7/15/27/48/86/200
 */
export function calculateHitRecoveryFrames(fhr: number, profile: ClassFrameProfile): number {
  const clampedFhr = Math.max(0, Math.floor(fhr));
  const efhr = Math.floor((clampedFhr * 120) / (clampedFhr + 120));
  const step = Math.floor((256 * (50 + efhr)) / 100);
  return Math.max(1, Math.ceil((256 * profile.fhrAnimBaseFrames) / step) - 1);
}

/**
 * 探测下一档位阈值（供文字面板展示诸如：“当前 100% FCR [9帧]，再堆 5% 晋升 [8帧]”）
 */
export function probeNextBreakpoint(
  currentValue: number,
  evalFramesFn: (statVal: number) => number,
  maxSearchCap = 300
): BreakpointHint {
  const baseVal = Math.max(0, Math.floor(currentValue));
  const currentFrames = evalFramesFn(baseVal);
  for (let v = baseVal + 1; v <= maxSearchCap; v++) {
    if (evalFramesFn(v) < currentFrames) {
      return {
        currentStatValue: baseVal,
        currentFrames,
        nextBreakpointValue: v,
        missingToNext: v - baseVal,
      };
    }
  }
  return {
    currentStatValue: baseVal,
    currentFrames,
    nextBreakpointValue: null,
    missingToNext: null,
  };
}

// ============================================================================
// 3. 技能、状态 Buff/诅咒、战斗单位与腰带药水模型
// ============================================================================

export type SkillTimingMode = 'standard_cast' | 'lightning_cast' | 'weapon_attack';

export type SkillTargetPolicy = 'single_priority' | 'aoe_all' | 'self_buff' | 'curse_all';

/** 技能定义模板 */
export interface SkillDef {
  id: string;
  name: string;
  timingMode: SkillTimingMode;
  targetPolicy: SkillTargetPolicy;
  element: DamageElement;
  manaCost: number;
  /** 独立施法延迟（如暴风雪 45 Ticks = 1.8 秒，无 CD 技能为 0） */
  castingDelayTicks: number;
  /** 基础伤害区间（随总技能等级动态放大；纯诅咒/Buff 技能可为 [0, 0]） */
  baseDamageAtLvl1: [number, number];
  /** 每升 1 级技能的伤害线性/协同成长系数 */
  damageGrowthPerLevel: number;
  /** 特殊机制标签 */
  specialEffect?:
    | { type: 'static_field'; minHpFloorPctInHell: number } // 静电立场：每次削减非电免敌人当前 25% 血量（地狱保底 50%）
    | { type: 'apply_curse'; curseId: 'lower_resist' | 'decrepify' | 'amplify_damage'; resistReduction: number; durationTicks: number }
    | { type: 'apply_self_buff'; buffId: 'frozen_armor' | 'energy_shield'; defenseBonusPct: number; durationTicks: number };
}

/** 单位身上挂载的持续状态（诅咒或增益） */
export interface ActiveStatusEffect {
  id: 'lower_resist' | 'decrepify' | 'amplify_damage' | 'frozen_armor' | 'energy_shield' | 'conviction_aura';
  name: string;
  remainingTicks: number;
  /** 元素抗性削减幅度（降低抵抗与信念灵气对免疫怪按 1/5 生效） */
  elementalResPierce?: number;
  /** 物理抗性削减幅度（伤害加深 -100%，衰老 -50%，对物免怪按 1/5 生效） */
  physicalResPierce?: number;
  /** 攻速/移速减缓（衰老 -50% EIAS） */
  iasSlow?: number;
}

/** 单位当前正在执行的帧级动作状态机 */
export type UnitActionState =
  | { kind: 'idle' }
  | {
      kind: 'acting';
      skillId: string;
      targetUid?: string;
      /** 已推进的帧数 */
      elapsedTicks: number;
      /** 到达该帧时实际结算伤害/投射物 */
      actionFrame: number;
      /** 总帧数（跑完后回到 idle） */
      totalFrames: number;
      /** 是否已在 actionFrame 结算过效果 */
      hasExecutedPayload: boolean;
      /** 是否属于切副手聚气施法（收招后自动切回主手） */
      swappedToOffhand?: boolean;
    }
  | {
      kind: 'hit_recovery';
      remainingTicks: number;
    };

/** 腰带药水类型（大紫瞬回不占帧，红蓝药水持续回复） */
export type PotionType = 'full_rejuvenation' | 'super_healing' | 'super_mana';

/** 战斗单位运行时状态（玩家、第二幕佣兵米山、怪物通用） */
export interface CombatUnit {
  uid: string;
  name: string;
  team: 'ally' | 'enemy';
  isMercenary?: boolean;
  isBoss?: boolean;
  isElite?: boolean;
  classId: CharacterClassId;
  level: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  /** 攻击准确率（AR）与防御值（DR） */
  attackRating: number;
  defense: number;
  /** 武器基础速度修正 WSM（如巨长斧 -10）与物理基础伤害 */
  weaponWsm: number;
  weaponBaseDamage: [number, number];
  /** 面板聚合属性（由穿戴的 ItemInstance[] 汇总得出） */
  stats: Partial<Record<StatKey, number>>;
  /** 六系抗性（>= 100 即为地狱免疫！玩家地狱默认上限 75） */
  resistances: Record<DamageElement, number>;
  /** 怪物专属掉落入口 TC ID */
  dropTcId?: string;
  /** 当前帧级动作状态 */
  actionState: UnitActionState;
  /** 施法延迟（Casting Delay）剩余冷却 Ticks */
  castingDelayRemainingTicks: number;
  /** 激活中的光环、诅咒与 Buff */
  statuses: ActiveStatusEffect[];
}

// ============================================================================
// 4. Gambit 战术触发链数据结构（JSON 友好，可直接绑定前端配置器 UI）
// ============================================================================

/** Gambit 条件谓词（支持多条件 AND 组合） */
export type GambitCondition =
  | { type: 'self_hp_pct_below'; thresholdPct: number }
  | { type: 'self_mana_pct_below'; thresholdPct: number }
  | { type: 'mercenary_hp_pct_below'; thresholdPct: number }
  | { type: 'belt_potions_empty'; potionType?: PotionType }
  | { type: 'alive_enemies_at_least'; count: number }
  | { type: 'target_is_immune_to'; element: DamageElement }
  | { type: 'target_missing_debuff'; debuffId: ActiveStatusEffect['id'] }
  | { type: 'target_hp_pct_above'; thresholdPct: number }
  | { type: 'target_is_elite_or_boss' }
  | { type: 'self_missing_buff'; buffId: ActiveStatusEffect['id'] };

/** 目标筛选器 */
export type TargetSelector =
  | 'highest_threat_elite' // 优先锁金怪/Boss
  | 'lowest_hp'            // 收割残血
  | 'highest_hp'           // 优先压高血怪
  | 'first_alive';

/** Gambit 触发执行动作 */
export type GambitAction =
  | { type: 'cast_skill'; skillId: string; targetSelector: TargetSelector }
  | { type: 'swap_offhand_and_cast'; skillId: string; targetSelector: TargetSelector }
  | { type: 'drink_potion'; preferredType: PotionType }
  | { type: 'feed_mercenary_potion'; preferredType: PotionType }
  | { type: 'emergency_town_portal' }; // 紧急捏回城卷轴撤离，保全肉鸽背包战利品

/** 单条 Gambit 战术规则 */
export interface GambitRule {
  id: string;
  label: string;
  enabled: boolean;
  /** 所有条件全部满足（AND）时触发 */
  conditions: GambitCondition[];
  action: GambitAction;
  /** 同一条规则最小触发间隔（防止连续无意义喝药或连刷同一诅咒） */
  cooldownTicks?: number;
}

/** 关键战斗日志事件（默认过滤无聊平A，只记录破免、硬直、喝药、撤离、击杀与高价值掉落） */
export interface CombatEventLog {
  tick: number;
  timeSec: number;
  category: 'gambit' | 'break_immunity' | 'hit_recovery' | 'kill' | 'loot' | 'evacuate' | 'death';
  message: string;
  droppedItem?: ItemInstance;
}

/** 整场遭遇战的上下文状态 */
export interface EncounterState {
  tick: number;
  status: 'running' | 'victory' | 'defeat' | 'evacuated';
  player: CombatUnit;
  mercenary?: CombatUnit;
  enemies: CombatUnit[];
  /** 腰带药水余量（例如 4×4 格共 16 瓶） */
  belt: Record<PotionType, number>;
  /** 副手聚气技能剩余次数（如副手降低抵抗聚气魔杖 75/75 次） */
  offhandSkillCharges: Record<string, number>;
  playerGambits: GambitRule[];
  mercenaryGambits: GambitRule[];
  gambitLastTriggeredTick: Map<string, number>;
  skills: Map<string, SkillDef>;
  logs: CombatEventLog[];
  lootedItems: ItemInstance[];
  totalDamageDealt: number;
}

// ============================================================================
// 5. 装备属性汇总与地狱破免（1/5 折算）伤害结算器
// ============================================================================

/**
 * 将角色穿戴的所有装备（主手、护甲、护身符等）汇总为战斗面板属性字典
 */
export function aggregateEquippedStats(equippedItems: ItemInstance[]): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const item of equippedItems) {
    // 未鉴定装备无法穿戴，此处做防御性校验
    if (!item.identified) continue;
    for (const mod of item.modifiers) {
      out[mod.stat] = (out[mod.stat] ?? 0) + mod.value;
    }
  }
  return out;
}

/**
 * 计算怪物某系最终有效抗性（严格还原暗黑2 1.10+ 地狱免疫 1/5 破免铁律）
 * 规则：
 * 1. 若怪物原始抗性 >= 100（免疫）：
 *    - 仅信念灵气（Conviction）与降低抵抗（Lower Resist）[物理系为伤害加深/衰老] 生效，且数值按 floor(val / 5) 折算！
 *    - 若折算后抗性依然 >= 100，则破免失败，装备上的 -% 敌人抗性（如格利风 -20%）完全无效！
 * 2. 一旦原始抗性 < 100 或已被上述灵气/诅咒成功破除至 < 100：
 *    - 装备自带的 -% 敌人抗性（enemy_light_res_pierce 等）100% 全额扣减，最低可扣至 -100%（造成双倍元素伤害）！
 */
export function resolveEffectiveEnemyResistance(
  defender: CombatUnit,
  element: DamageElement,
  attackerStats: Partial<Record<StatKey, number>>
): { effectiveResist: number; isImmune: boolean; wasBroken: boolean } {
  const rawRes = defender.resistances[element];
  let auraAndCursePierce = 0;

  for (const st of defender.statuses) {
    if (
      (element === 'fire' || element === 'cold' || element === 'lightning') &&
      st.elementalResPierce
    ) {
      auraAndCursePierce += st.elementalResPierce;
    } else if (element === 'physical' && st.physicalResPierce) {
      auraAndCursePierce += st.physicalResPierce;
    } else if (element === 'poison' && st.id === 'lower_resist' && st.elementalResPierce) {
      auraAndCursePierce += st.elementalResPierce;
    }
  }

  let workingRes = rawRes;
  let wasBroken = false;

  if (rawRes >= 100) {
    const fifthPierce = Math.floor(auraAndCursePierce / 5);
    workingRes = rawRes - fifthPierce;
    if (workingRes >= 100) {
      return { effectiveResist: workingRes, isImmune: true, wasBroken: false };
    }
    wasBroken = true;
  } else {
    workingRes = rawRes - auraAndCursePierce;
  }

  // 非免疫或已成功破免后，结算攻击者装备上的直接减抗词条
  let gearPierce = 0;
  if (element === 'lightning') {
    gearPierce += attackerStats.enemy_light_res_pierce ?? 0;
  }
  workingRes = Math.max(-100, Math.min(99, workingRes - gearPierce));

  return { effectiveResist: workingRes, isImmune: false, wasBroken };
}

/**
 * 原版物理攻击命中率公式（5% 保底命中，95% 命中上限）
 */
export function calculateHitChancePct(attacker: CombatUnit, defender: CombatUnit): number {
  const ar = Math.max(1, attacker.attackRating);
  const dr = Math.max(0, defender.defense);
  const raw = Math.floor(((200 * ar) / (ar + dr)) * (attacker.level / (attacker.level + defender.level)));
  return Math.max(5, Math.min(95, raw));
}

// ============================================================================
// 6. 25fps Tick 战斗主循环与 Gambit 自动决策引擎
// ============================================================================

export class Diablo2TickCombatEngine {
  constructor(private readonly lootEngine?: Diablo2LootEngine) {}

  /**
   * 推进单帧（40ms）：供 Web Worker 定时器实时调用，严格确定性推进
   */
  public stepTick(
    state: EncounterState,
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    if (state.status !== 'running') return;
    state.tick += 1;

    // 1. 同步光环辐射（例如佣兵米山手持“无限”赋予周围所有敌人 12 级信念灵气：-85% 火/冰/电抗）
    this.syncEquipmentAuras(state);

    // 2. 更新所有存活单位的持续状态剩余时间与施法公共延迟（Casting Delay）
    const allUnits = this.getAllAliveUnits(state);
    for (const unit of allUnits) {
      if (unit.castingDelayRemainingTicks > 0) {
        unit.castingDelayRemainingTicks -= 1;
      }
      unit.statuses = unit.statuses
        .map((s) => ({ ...s, remainingTicks: s.remainingTicks - 1 }))
        .filter((s) => s.remainingTicks > 0);
    }

    // 3. 玩家与佣兵优先评估瞬发保命 Gambit（喝大紫/喂米山/捏回城卷轴——原版喝药与回城在绝境中优先响应）
    this.evaluateInstantGambits(state, state.player, state.playerGambits);
    if ((state.status as EncounterState['status']) !== 'running') return;

    // 4. 逐个单位推进 25fps 动作帧状态机（玩家 -> 佣兵 -> 存活怪物）
    this.advanceUnitFrame(state, state.player, state.playerGambits, rng, dropCtx);
    if (state.mercenary && state.mercenary.hp > 0 && state.status === 'running') {
      this.advanceUnitFrame(state, state.mercenary, state.mercenaryGambits, rng, dropCtx);
    }
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || state.status !== 'running') continue;
      this.advanceEnemyFrame(state, enemy, rng);
    }

    // 5. 胜负终局判定
    if (state.status === 'running') {
      if (state.player.hp <= 0) {
        state.status = 'defeat';
        this.pushLog(state, 'death', `${state.player.name} 力竭倒下！本次肉鸽背包内未存箱的临时战利品已遗失。`);
      } else if (state.enemies.every((e) => e.hp <= 0)) {
        state.status = 'victory';
      }
    }
  }

  /**
   * 离线挂机高速蒙特卡洛测算器：
   * 瞬间模拟 sampleRuns 场遭遇战（无需任何 UI 渲染），精确返回平均清场帧数（TTK）、胜率、紧急撤离率，
   * 供离线重连时按 `floor(离线秒数 / 平均单场耗时秒数) * 胜率` 直接批量投骰 TC 掉落表！
   */
  public measureOfflineClearMetrics(
    buildEncounterFn: (runIndex: number) => EncounterState,
    seed: number,
    sampleRuns = 50,
    maxTicksPerRun = 25 * 120 // 单场最长限时 120 秒（3000 帧）
  ): {
    winRate: number;
    evacuateRate: number;
    deathRate: number;
    avgClearTicks: number;
    avgClearSeconds: number;
    avgDps: number;
  } {
    const rng = new SeededRng(seed);
    let wins = 0;
    let evacuates = 0;
    let deaths = 0;
    let totalTicksOnWins = 0;
    let totalDmg = 0;
    let totalElapsedTicks = 0;

    for (let i = 0; i < sampleRuns; i++) {
      const enc = buildEncounterFn(i);
      while (enc.status === 'running' && enc.tick < maxTicksPerRun) {
        this.stepTick(enc, rng);
      }
      totalDmg += enc.totalDamageDealt;
      totalElapsedTicks += Math.max(1, enc.tick);

      if (enc.status === 'victory') {
        wins++;
        totalTicksOnWins += enc.tick;
      } else if (enc.status === 'evacuated') {
        evacuates++;
      } else {
        deaths++;
      }
    }

    const avgClearTicks = wins > 0 ? Math.round(totalTicksOnWins / wins) : maxTicksPerRun;
    return {
      winRate: Number((wins / sampleRuns).toFixed(3)),
      evacuateRate: Number((evacuates / sampleRuns).toFixed(3)),
      deathRate: Number((deaths / sampleRuns).toFixed(3)),
      avgClearTicks,
      avgClearSeconds: Number((avgClearTicks / TICKS_PER_SECOND).toFixed(2)),
      avgDps: Math.round((totalDmg / totalElapsedTicks) * TICKS_PER_SECOND),
    };
  }

  // --------------------------------------------------------------------------
  // 内部帧状态推进与 Gambit 匹配逻辑
  // --------------------------------------------------------------------------

  private syncEquipmentAuras(state: EncounterState): void {
    const allies = [state.player, state.mercenary].filter(
      (u): u is CombatUnit => u !== undefined && u.hp > 0
    );

    // 检测友方是否装备“无限”（赋予信念灵气：12 级信念削减敌人 85% 火/冰/电抗）
    let maxConvictionLvl = 0;
    let maxMeditationLvl = 0;
    for (const ally of allies) {
      maxConvictionLvl = Math.max(maxConvictionLvl, ally.stats.conviction_aura_lvl ?? 0);
      maxMeditationLvl = Math.max(maxMeditationLvl, ally.stats.meditation_aura_lvl ?? 0);
    }

    if (maxConvictionLvl > 0) {
      // 原版信念灵气减抗公式：12 级恰好为 -85%（上限 -150%）
      const resPierce = Math.min(150, 25 + maxConvictionLvl * 5);
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const existing = enemy.statuses.find((s) => s.id === 'conviction_aura');
        if (existing) {
          existing.remainingTicks = 50;
          existing.elementalResPierce = resPierce;
        } else {
          enemy.statuses.push({
            id: 'conviction_aura',
            name: `信念灵气 (Lv.${maxConvictionLvl})`,
            remainingTicks: 50,
            elementalResPierce: resPierce,
          });
        }
      }
    }

    // 检测友方是否装备“眼光”（冥思灵气每帧高速回蓝）
    if (maxMeditationLvl > 0 && state.player.hp > 0) {
      const manaPerTick = (state.player.maxMana * (0.015 + maxMeditationLvl * 0.002)) / TICKS_PER_SECOND;
      state.player.mana = Math.min(state.player.maxMana, state.player.mana + manaPerTick);
    }
  }

  /**
   * 评估不占用施法/攻击动作帧的瞬发保命 Gambit（喝药、给米山喂药、危急回城撤离）
   */
  private evaluateInstantGambits(
    state: EncounterState,
    actor: CombatUnit,
    rules: GambitRule[]
  ): void {
    for (const rule of rules) {
      if (!rule.enabled) continue;
      const actType = rule.action.type;
      if (
        actType !== 'drink_potion' &&
        actType !== 'feed_mercenary_potion' &&
        actType !== 'emergency_town_portal'
      ) {
        continue;
      }
      if (!this.canTriggerRule(state, actor, rule)) continue;

      if (rule.action.type === 'emergency_town_portal') {
        state.status = 'evacuated';
        state.gambitLastTriggeredTick.set(rule.id, state.tick);
        this.pushLog(
          state,
          'evacuate',
          `触发战术【${rule.label}】：生命危急（${Math.round((actor.hp / actor.maxHp) * 100)}%），瞬间开启回城传送门安全撤离！`
        );
        return;
      }

      if (rule.action.type === 'drink_potion') {
        if (this.consumePotion(state, actor, rule.action.preferredType)) {
          state.gambitLastTriggeredTick.set(rule.id, state.tick);
          this.pushLog(state, 'gambit', `触发战术【${rule.label}】：饮用腰带药水恢复状态。`);
        }
      } else if (rule.action.type === 'feed_mercenary_potion' && state.mercenary && state.mercenary.hp > 0) {
        if (this.consumePotion(state, state.mercenary, rule.action.preferredType)) {
          state.gambitLastTriggeredTick.set(rule.id, state.tick);
          this.pushLog(state, 'gambit', `触发战术【${rule.label}】：给佣兵 ${state.mercenary.name} 喂下救命药水！`);
        }
      }
    }
  }

  /**
   * 推进友方单位（玩家或米山）的 25fps 状态机
   */
  private advanceUnitFrame(
    state: EncounterState,
    unit: CombatUnit,
    rules: GambitRule[],
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    // 1. 若处于 FHR 受击硬直中，消耗 1 帧硬直，无法起手新动作
    if (unit.actionState.kind === 'hit_recovery') {
      unit.actionState.remainingTicks -= 1;
      if (unit.actionState.remainingTicks <= 0) {
        unit.actionState = { kind: 'idle' };
      }
      return;
    }

    // 2. 若处于空闲态，按优先级从上到下扫描 Gambit 战术链选定下一动作
    if (unit.actionState.kind === 'idle') {
      const selected = this.selectNextSkillGambit(state, unit, rules);
      if (!selected) return;

      const { rule, skill, target, useOffhand } = selected;
      const profile = CLASS_FRAME_PROFILES[unit.classId];
      let timing: ActionFrameTiming;

      if (skill.timingMode === 'lightning_cast') {
        timing = calculateCastTiming(unit.stats.faster_cast_rate ?? 0, profile, true);
      } else if (skill.timingMode === 'standard_cast') {
        timing = calculateCastTiming(unit.stats.faster_cast_rate ?? 0, profile, false);
      } else {
        const iasSlow = unit.statuses.reduce((s, st) => s + (st.iasSlow ?? 0), 0);
        timing = calculateAttackTiming(
          unit.stats.increased_attack_speed ?? 0,
          unit.weaponWsm,
          -iasSlow,
          profile
        );
      }

      unit.mana = Math.max(0, unit.mana - skill.manaCost);
      if (useOffhand) {
        state.offhandSkillCharges[skill.id] = Math.max(0, (state.offhandSkillCharges[skill.id] ?? 1) - 1);
      }
      state.gambitLastTriggeredTick.set(rule.id, state.tick);

      unit.actionState = {
        kind: 'acting',
        skillId: skill.id,
        targetUid: target?.uid,
        elapsedTicks: 0,
        actionFrame: timing.actionFrame,
        totalFrames: timing.totalFrames,
        hasExecutedPayload: false,
        swappedToOffhand: useOffhand,
      };
    }

    // 3. 推进当前动作帧；抵达 actionFrame 结算技能效果，抵达 totalFrames 收招归回 idle
    if (unit.actionState.kind === 'acting') {
      unit.actionState.elapsedTicks += 1;

      if (
        !unit.actionState.hasExecutedPayload &&
        unit.actionState.elapsedTicks >= unit.actionState.actionFrame
      ) {
        unit.actionState.hasExecutedPayload = true;
        const skill = state.skills.get(unit.actionState.skillId);
        if (skill) {
          if (skill.castingDelayTicks > 0) {
            unit.castingDelayRemainingTicks = skill.castingDelayTicks;
          }
          this.executeSkillPayload(
            state,
            unit,
            skill,
            unit.actionState.targetUid,
            Boolean(unit.actionState.swappedToOffhand),
            rng,
            dropCtx
          );
        }
      }

      if (
        unit.actionState.kind === 'acting' &&
        unit.actionState.elapsedTicks >= unit.actionState.totalFrames
      ) {
        unit.actionState = { kind: 'idle' };
      }
    }
  }

  private selectNextSkillGambit(
    state: EncounterState,
    actor: CombatUnit,
    rules: GambitRule[]
  ): { rule: GambitRule; skill: SkillDef; target?: CombatUnit; useOffhand: boolean } | undefined {
    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (rule.action.type !== 'cast_skill' && rule.action.type !== 'swap_offhand_and_cast') {
        continue;
      }

      const useOffhand = rule.action.type === 'swap_offhand_and_cast';
      const skill = state.skills.get(rule.action.skillId);
      if (!skill) continue;

      // 校验蓝量、公共施法延迟 CD 及副手聚气余量
      if (actor.mana < skill.manaCost) continue;
      if (skill.castingDelayTicks > 0 && actor.castingDelayRemainingTicks > 0) continue;
      if (useOffhand && (state.offhandSkillCharges[skill.id] ?? 0) <= 0) continue;

      const candidateTarget = this.pickTarget(state.enemies, rule.action.targetSelector);
      if (skill.targetPolicy !== 'self_buff' && !candidateTarget) continue;

      if (!this.canTriggerRule(state, actor, rule, candidateTarget)) continue;

      return { rule, skill, target: candidateTarget, useOffhand };
    }
    return undefined;
  }

  private canTriggerRule(
    state: EncounterState,
    actor: CombatUnit,
    rule: GambitRule,
    target?: CombatUnit
  ): boolean {
    if (rule.cooldownTicks && rule.cooldownTicks > 0) {
      const last = state.gambitLastTriggeredTick.get(rule.id);
      if (last !== undefined && state.tick - last < rule.cooldownTicks) {
        return false;
      }
    }

    const primaryTarget = target ?? this.pickTarget(state.enemies, 'highest_threat_elite');

    for (const cond of rule.conditions) {
      switch (cond.type) {
        case 'self_hp_pct_below':
          if ((actor.hp / actor.maxHp) * 100 >= cond.thresholdPct) return false;
          break;
        case 'self_mana_pct_below':
          if ((actor.mana / actor.maxMana) * 100 >= cond.thresholdPct) return false;
          break;
        case 'mercenary_hp_pct_below':
          if (
            !state.mercenary ||
            state.mercenary.hp <= 0 ||
            (state.mercenary.hp / state.mercenary.maxHp) * 100 >= cond.thresholdPct
          ) {
            return false;
          }
          break;
        case 'belt_potions_empty': {
          const remain = cond.potionType
            ? state.belt[cond.potionType]
            : state.belt.full_rejuvenation + state.belt.super_healing;
          if (remain > 0) return false;
          break;
        }
        case 'alive_enemies_at_least': {
          const aliveCount = state.enemies.filter((e) => e.hp > 0).length;
          if (aliveCount < cond.count) return false;
          break;
        }
        case 'target_is_immune_to': {
          if (!primaryTarget) return false;
          const resCheck = resolveEffectiveEnemyResistance(primaryTarget, cond.element, actor.stats);
          if (!resCheck.isImmune) return false;
          break;
        }
        case 'target_missing_debuff': {
          if (!primaryTarget) return false;
          if (primaryTarget.statuses.some((s) => s.id === cond.debuffId)) return false;
          break;
        }
        case 'target_hp_pct_above': {
          if (!primaryTarget) return false;
          if ((primaryTarget.hp / primaryTarget.maxHp) * 100 <= cond.thresholdPct) return false;
          break;
        }
        case 'target_is_elite_or_boss': {
          if (!primaryTarget || (!primaryTarget.isBoss && !primaryTarget.isElite)) return false;
          break;
        }
        case 'self_missing_buff': {
          if (actor.statuses.some((s) => s.id === cond.buffId)) return false;
          break;
        }
      }
    }
    return true;
  }

  /**
   * 到达 ActionFrame 时结算技能实际效果（含静电立场削血、诅咒破免、压碎性打击 CB 与击杀 TC 掉落）
   */
  private executeSkillPayload(
    state: EncounterState,
    attacker: CombatUnit,
    skill: SkillDef,
    targetUid: string | undefined,
    swappedToOffhand: boolean,
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    // 1. 自身增益类技能（如冰封甲）
    if (skill.specialEffect?.type === 'apply_self_buff') {
      const eff = skill.specialEffect;
      attacker.statuses = attacker.statuses.filter((s) => s.id !== eff.buffId);
      attacker.statuses.push({
        id: eff.buffId,
        name: skill.name,
        remainingTicks: eff.durationTicks,
      });
      this.pushLog(state, 'gambit', `${attacker.name} 施放【${skill.name}】，护甲增益持续 ${Math.round(eff.durationTicks / 25)} 秒。`);
      return;
    }

    // 2. 诅咒类技能（如副手切换聚气【降低抵抗】破除精英双免）
    if (skill.specialEffect?.type === 'apply_curse') {
      const eff = skill.specialEffect;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        // 暗黑2诅咒互斥：新诅咒覆盖旧诅咒（信念灵气保留共存！）
        enemy.statuses = enemy.statuses.filter(
          (s) => s.id !== 'lower_resist' && s.id !== 'decrepify' && s.id !== 'amplify_damage'
        );
        enemy.statuses.push({
          id: eff.curseId,
          name: skill.name,
          remainingTicks: eff.durationTicks,
          elementalResPierce: eff.curseId === 'lower_resist' ? eff.resistReduction : undefined,
          physicalResPierce: eff.curseId !== 'lower_resist' ? eff.resistReduction : undefined,
          iasSlow: eff.curseId === 'decrepify' ? 50 : undefined,
        });
      }
      this.pushLog(
        state,
        'break_immunity',
        `${attacker.name}${swappedToOffhand ? ' 切换副手聚气杖' : ''}施放【${skill.name}】（-${eff.resistReduction}% 抗性），协同信念灵气撕裂怪物免疫！`
      );
      return;
    }

    // 3. 静电立场（Static Field）：对全场非电免怪物按当前血量 25% 百分比削血（地狱难度最低削至 50% 上限）
    if (skill.specialEffect?.type === 'static_field') {
      const floorRatio = skill.specialEffect.minHpFloorPctInHell / 100;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const res = resolveEffectiveEnemyResistance(enemy, 'lightning', attacker.stats);
        if (res.isImmune) continue;
        const floorHp = Math.ceil(enemy.maxHp * floorRatio);
        if (enemy.hp <= floorHp) continue;

        const rawCut = enemy.hp * 0.25;
        const mitigatedCut = Math.max(1, Math.floor(rawCut * (1 - res.effectiveResist / 100)));
        const nextHp = Math.max(floorHp, enemy.hp - mitigatedCut);
        state.totalDamageDealt += enemy.hp - nextHp;
        enemy.hp = nextHp;
      }
      return;
    }

    // 4. 常规法术或武器攻击伤害结算
    const targets: CombatUnit[] =
      skill.targetPolicy === 'aoe_all'
        ? state.enemies.filter((e) => e.hp > 0)
        : state.enemies.filter((e) => e.hp > 0 && e.uid === targetUid);

    if (targets.length === 0 && skill.targetPolicy === 'single_priority') {
      const fallback = this.pickTarget(state.enemies, 'highest_threat_elite');
      if (fallback) targets.push(fallback);
    }

    const bonusSkills =
      (attacker.stats.all_skills ?? 0) +
      (attacker.classId === 'sorceress' ? attacker.stats.sorceress_skills ?? 0 : 0) +
      (attacker.classId === 'paladin' ? attacker.stats.paladin_skills ?? 0 : 0);
    const effectiveSkillLvl = Math.max(1, 20 + bonusSkills);

    for (const enemy of targets) {
      // 武器攻击需先过命中率检定（法术必中）
      if (skill.timingMode === 'weapon_attack') {
        const hitChance = calculateHitChancePct(attacker, enemy);
        if (rng.nextInt(1, 100) > hitChance) continue;
      }

      const resInfo = resolveEffectiveEnemyResistance(enemy, skill.element, attacker.stats);
      if (resInfo.isImmune) continue;

      let totalHitDamage = 0;

      // 武器攻击优先判定压碎性打击（Crushing Blow，如米山手持无限 40% CB 削 Boss 利器）
      const cbChance = attacker.stats.crushing_blow_pct ?? 0;
      if (
        skill.timingMode === 'weapon_attack' &&
        cbChance > 0 &&
        rng.nextInt(1, 100) <= cbChance
      ) {
        const physRes = resolveEffectiveEnemyResistance(enemy, 'physical', attacker.stats);
        if (!physRes.isImmune && physRes.effectiveResist < 100) {
          const fraction = enemy.isBoss ? 8 : 4;
          const cbDmg = Math.floor(
            (enemy.hp / fraction) * Math.min(1, 1 - Math.max(0, physRes.effectiveResist) / 100)
          );
          totalHitDamage += Math.max(1, cbDmg);
        }
      }

      // 计算基础技能或武器面板伤害
      if (skill.timingMode === 'weapon_attack') {
        const rawWep = rng.nextInt(attacker.weaponBaseDamage[0], attacker.weaponBaseDamage[1]);
        const edPct = (attacker.stats.enhanced_damage_pct ?? 0) + effectiveSkillLvl * skill.damageGrowthPerLevel;
        const scaled = Math.floor((rawWep * (100 + edPct)) / 100);
        totalHitDamage += Math.max(1, Math.floor(scaled * (1 - resInfo.effectiveResist / 100)));
      } else {
        const scale = 1 + (effectiveSkillLvl - 1) * (skill.damageGrowthPerLevel / 100);
        const rawMin = Math.floor(skill.baseDamageAtLvl1[0] * scale);
        const rawMax = Math.floor(skill.baseDamageAtLvl1[1] * scale);
        const rolled = rng.nextInt(rawMin, rawMax);
        totalHitDamage += Math.max(1, Math.floor(rolled * (1 - resInfo.effectiveResist / 100)));
      }

      this.applyDamageAndCheckHitRecovery(state, enemy, totalHitDamage, rng, dropCtx);
    }
  }

  /**
   * 推进怪物帧动作（优先攻击顶在前排的佣兵米山，米山不在时集火玩家）
   */
  private advanceEnemyFrame(state: EncounterState, enemy: CombatUnit, rng: SeededRng): void {
    if (enemy.actionState.kind === 'hit_recovery') {
      enemy.actionState.remainingTicks -= 1;
      if (enemy.actionState.remainingTicks <= 0) {
        enemy.actionState = { kind: 'idle' };
      }
      return;
    }

    const target =
      state.mercenary && state.mercenary.hp > 0 && rng.nextFloat() < 0.72
        ? state.mercenary
        : state.player;
    if (target.hp <= 0) return;

    if (enemy.actionState.kind === 'idle') {
      const profile = CLASS_FRAME_PROFILES[enemy.classId];
      const iasSlow = enemy.statuses.reduce((s, st) => s + (st.iasSlow ?? 0), 0);
      const timing = calculateAttackTiming(
        enemy.stats.increased_attack_speed ?? 0,
        enemy.weaponWsm,
        -iasSlow,
        profile
      );
      enemy.actionState = {
        kind: 'acting',
        skillId: 'monster_melee',
        targetUid: target.uid,
        elapsedTicks: 0,
        actionFrame: timing.actionFrame,
        totalFrames: timing.totalFrames,
        hasExecutedPayload: false,
      };
    }

    if (enemy.actionState.kind === 'acting') {
      enemy.actionState.elapsedTicks += 1;
      if (
        !enemy.actionState.hasExecutedPayload &&
        enemy.actionState.elapsedTicks >= enemy.actionState.actionFrame
      ) {
        enemy.actionState.hasExecutedPayload = true;
        if (rng.nextInt(1, 100) <= calculateHitChancePct(enemy, target)) {
          const raw = rng.nextInt(enemy.weaponBaseDamage[0], enemy.weaponBaseDamage[1]);
          const drPct = Math.min(50, target.stats.damage_reduced_pct ?? 0); // 原版物免上限 50%
          const finalDmg = Math.max(1, Math.floor((raw * (100 - drPct)) / 100));
          this.applyDamageAndCheckHitRecovery(state, target, finalDmg, rng);
        }
      }

      if (
        enemy.actionState.kind === 'acting' &&
        enemy.actionState.elapsedTicks >= enemy.actionState.totalFrames
      ) {
        enemy.actionState = { kind: 'idle' };
      }
    }
  }

  /**
   * 扣血、原版 1/12 最大血量受击硬直（FHR）打断检定，以及怪物死亡自动联动 TC 掉落引擎
   */
  private applyDamageAndCheckHitRecovery(
    state: EncounterState,
    victim: CombatUnit,
    damage: number,
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    if (victim.hp <= 0 || damage <= 0) return;
    const actualLost = Math.min(victim.hp, damage);
    victim.hp -= actualLost;
    if (victim.team === 'enemy') {
      state.totalDamageDealt += actualLost;
    }

    // 击杀结算与 TC 掉落联动
    if (victim.hp <= 0) {
      victim.actionState = { kind: 'idle' };
      if (victim.team === 'enemy') {
        this.pushLog(state, 'kill', `击杀 ${victim.name}（Lv.${victim.level}）！`);
        if (this.lootEngine && victim.dropTcId && dropCtx) {
          const drops = this.lootEngine.rollTreasureClass(
            victim.dropTcId,
            { ...dropCtx, monsterLevel: victim.level },
            rng
          );
          for (const item of drops) {
            state.lootedItems.push(item);
            this.pushLog(
              state,
              'loot',
              `掉落战利品：[${item.quality.toUpperCase()}] ${item.identified ? item.displayName : '未鉴定的 ' + item.baseId}${item.ethereal ? ' (无形)' : ''}${item.sockets > 0 ? ` [${item.sockets}孔]` : ''}`,
              item
            );
          }
        }
      } else if (victim.isMercenary) {
        this.pushLog(state, 'death', `佣兵 ${victim.name} 阵亡，其装备光环暂时失效！`);
      }
      return;
    }

    // 原版受击硬直检定：单次损失生命 >= maxHp / 12 时高概率触发 FHR，若尚处于施法前摇则直接打断！
    if (actualLost >= victim.maxHp / 12) {
      const fhrChance = actualLost >= victim.maxHp / 4 ? 1.0 : actualLost >= victim.maxHp / 6 ? 0.75 : 0.375;
      if (rng.nextFloat() < fhrChance) {
        const profile = CLASS_FRAME_PROFILES[victim.classId];
        const fhrFrames = calculateHitRecoveryFrames(victim.stats.faster_hit_recovery ?? 0, profile);
        const interruptedPreCast =
          victim.actionState.kind === 'acting' && !victim.actionState.hasExecutedPayload;
        victim.actionState = { kind: 'hit_recovery', remainingTicks: fhrFrames };

        if (victim.team === 'ally' && interruptedPreCast) {
          this.pushLog(
            state,
            'hit_recovery',
            `${victim.name} 遭受重击（-${actualLost} HP）触发 ${fhrFrames} 帧受击硬直，施法前摇被打断！`
          );
        }
      }
    }
  }

  private consumePotion(
    state: EncounterState,
    receiver: CombatUnit,
    preferred: PotionType
  ): boolean {
    let chosen: PotionType | undefined;
    if (state.belt[preferred] > 0) {
      chosen = preferred;
    } else if (state.belt.full_rejuvenation > 0) {
      chosen = 'full_rejuvenation';
    } else if (preferred === 'full_rejuvenation' && state.belt.super_healing > 0) {
      chosen = 'super_healing';
    }
    if (!chosen) return false;

    state.belt[chosen] -= 1;
    if (chosen === 'full_rejuvenation') {
      receiver.hp = receiver.maxHp;
      receiver.mana = receiver.maxMana;
    } else if (chosen === 'super_healing') {
      receiver.hp = Math.min(receiver.maxHp, receiver.hp + Math.floor(receiver.maxHp * 0.45));
    } else {
      receiver.mana = Math.min(receiver.maxMana, receiver.mana + Math.floor(receiver.maxMana * 0.5));
    }
    return true;
  }

  private pickTarget(enemies: CombatUnit[], selector: TargetSelector): CombatUnit | undefined {
    const alive = enemies.filter((e) => e.hp > 0);
    if (alive.length === 0) return undefined;

    switch (selector) {
      case 'highest_threat_elite':
        return [...alive].sort(
          (a, b) =>
            Number(Boolean(b.isBoss)) * 2 +
            Number(Boolean(b.isElite)) -
            (Number(Boolean(a.isBoss)) * 2 + Number(Boolean(a.isElite)))
        )[0];
      case 'lowest_hp':
        return [...alive].sort((a, b) => a.hp - b.hp)[0];
      case 'highest_hp':
        return [...alive].sort((a, b) => b.hp - a.hp)[0];
      case 'first_alive':
      default:
        return alive[0];
    }
  }

  private getAllAliveUnits(state: EncounterState): CombatUnit[] {
    const list: CombatUnit[] = [];
    if (state.player.hp > 0) list.push(state.player);
    if (state.mercenary && state.mercenary.hp > 0) list.push(state.mercenary);
    for (const e of state.enemies) {
      if (e.hp > 0) list.push(e);
    }
    return list;
  }

  private pushLog(
    state: EncounterState,
    category: CombatEventLog['category'],
    message: string,
    droppedItem?: ItemInstance
  ): void {
    state.logs.push({
      tick: state.tick,
      timeSec: Number((state.tick / TICKS_PER_SECOND).toFixed(2)),
      category,
      message,
      droppedItem,
    });
  }
}

// ============================================================================
// 7. 经典实战预设：117% FCR 闪电女巫 + 手持“无限”米山 vs 地狱 85 级电免金怪小队
// ============================================================================

export function createSampleLightningSorceressEncounter(): EncounterState {
  const skillsList: SkillDef[] = [
    {
      id: 'sk_frozen_armor',
      name: '冰封甲',
      timingMode: 'standard_cast',
      targetPolicy: 'self_buff',
      element: 'cold',
      manaCost: 11,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [0, 0],
      damageGrowthPerLevel: 0,
      specialEffect: {
        type: 'apply_self_buff',
        buffId: 'frozen_armor',
        defenseBonusPct: 115,
        durationTicks: 25 * 140,
      },
    },
    {
      id: 'sk_lower_resist_charge',
      name: '降低抵抗 (聚气Lv.3)',
      timingMode: 'standard_cast',
      targetPolicy: 'curse_all',
      element: 'magic',
      manaCost: 22,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [0, 0],
      damageGrowthPerLevel: 0,
      specialEffect: {
        type: 'apply_curse',
        curseId: 'lower_resist',
        resistReduction: 41, // 3级降低抵抗 -41% 全抗，配合 12 级信念 -85% 可破除高达 125% 的顽固电免金怪！
        durationTicks: 25 * 24,
      },
    },
    {
      id: 'sk_static_field',
      name: '静电立场',
      timingMode: 'standard_cast',
      targetPolicy: 'aoe_all',
      element: 'lightning',
      manaCost: 9,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [0, 0],
      damageGrowthPerLevel: 0,
      specialEffect: {
        type: 'static_field',
        minHpFloorPctInHell: 50,
      },
    },
    {
      id: 'sk_chain_lightning',
      name: '连锁闪电',
      timingMode: 'lightning_cast', // 走 117% FCR 12 帧专属闪电施法档位
      targetPolicy: 'aoe_all',
      element: 'lightning',
      manaCost: 32,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [12, 980],
      damageGrowthPerLevel: 28,
    },
    {
      id: 'sk_lightning',
      name: '闪电束',
      timingMode: 'lightning_cast',
      targetPolicy: 'single_priority',
      element: 'lightning',
      manaCost: 24,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [15, 2400],
      damageGrowthPerLevel: 35,
    },
    {
      id: 'sk_merc_jab',
      name: '双连戳刺 (Jab)',
      timingMode: 'weapon_attack',
      targetPolicy: 'single_priority',
      element: 'physical',
      manaCost: 0,
      castingDelayTicks: 0,
      baseDamageAtLvl1: [0, 0],
      damageGrowthPerLevel: 12,
    },
  ];

  // 玩家预设 Gambit 战术触发链（按从上到下优先级短路求值）
  const playerGambits: GambitRule[] = [
    {
      id: 'g1_evacuate',
      label: '绝境保命回城',
      enabled: true,
      conditions: [
        { type: 'self_hp_pct_below', thresholdPct: 28 },
        { type: 'belt_potions_empty' },
      ],
      action: { type: 'emergency_town_portal' },
    },
    {
      id: 'g2_self_rejuv',
      label: '自身濒危秒喝大紫',
      enabled: true,
      cooldownTicks: 15,
      conditions: [{ type: 'self_hp_pct_below', thresholdPct: 40 }],
      action: { type: 'drink_potion', preferredType: 'full_rejuvenation' },
    },
    {
      id: 'g3_feed_mishan',
      label: '米山残血喂药',
      enabled: true,
      cooldownTicks: 20,
      conditions: [{ type: 'mercenary_hp_pct_below', thresholdPct: 38 }],
      action: { type: 'feed_mercenary_potion', preferredType: 'full_rejuvenation' },
    },
    {
      id: 'g4_mana_pot',
      label: '法力枯竭补蓝',
      enabled: true,
      cooldownTicks: 25,
      conditions: [{ type: 'self_mana_pct_below', thresholdPct: 20 }],
      action: { type: 'drink_potion', preferredType: 'super_mana' },
    },
    {
      id: 'g5_keep_armor',
      label: '战前自动续冰封甲',
      enabled: true,
      conditions: [{ type: 'self_missing_buff', buffId: 'frozen_armor' }],
      action: { type: 'cast_skill', skillId: 'sk_frozen_armor', targetSelector: 'first_alive' },
    },
    {
      id: 'g6_offhand_break_light_immune',
      label: '遇顽固电免切副手放降低抵抗',
      enabled: true,
      cooldownTicks: 50,
      conditions: [
        { type: 'target_is_immune_to', element: 'lightning' },
        { type: 'target_missing_debuff', debuffId: 'lower_resist' },
      ],
      action: {
        type: 'swap_offhand_and_cast',
        skillId: 'sk_lower_resist_charge',
        targetSelector: 'highest_threat_elite',
      },
    },
    {
      id: 'g7_static_field_boss',
      label: '高血精英优先静电立场削至半血',
      enabled: true,
      conditions: [
        { type: 'target_is_elite_or_boss' },
        { type: 'target_hp_pct_above', thresholdPct: 55 },
      ],
      action: { type: 'cast_skill', skillId: 'sk_static_field', targetSelector: 'highest_threat_elite' },
    },
    {
      id: 'g8_aoe_chain',
      label: '3只以上群怪施放连锁闪电清场',
      enabled: true,
      conditions: [{ type: 'alive_enemies_at_least', count: 3 }],
      action: { type: 'cast_skill', skillId: 'sk_chain_lightning', targetSelector: 'highest_threat_elite' },
    },
    {
      id: 'g9_single_bolt',
      label: '单体高伤闪电束点杀',
      enabled: true,
      conditions: [],
      action: { type: 'cast_skill', skillId: 'sk_lightning', targetSelector: 'highest_threat_elite' },
    },
  ];

  const mercenaryGambits: GambitRule[] = [
    {
      id: 'm1_jab_elite',
      label: '米山锁定精英压碎打击',
      enabled: true,
      conditions: [],
      action: { type: 'cast_skill', skillId: 'sk_merc_jab', targetSelector: 'highest_threat_elite' },
    },
  ];

  return {
    tick: 0,
    status: 'running',
    player: {
      uid: 'hero_sorc',
      name: '冰雷女巫·伊森德拉',
      team: 'ally',
      classId: 'sorceress',
      level: 89,
      hp: 1450,
      maxHp: 1450,
      mana: 980,
      maxMana: 980,
      attackRating: 1200,
      defense: 2400,
      weaponWsm: 0,
      weaponBaseDamage: [18, 42],
      // 120% FCR（跨过 117% 闪电 12 帧档位 & 105% 普通法术 8 帧档位），60% FHR（8 帧硬直档位），格利风 -20% 电抗
      stats: {
        all_skills: 9,
        sorceress_skills: 3,
        faster_cast_rate: 120,
        faster_hit_recovery: 60,
        enemy_light_res_pierce: 20,
        damage_reduced_pct: 18,
        magic_find: 320,
      },
      resistances: { physical: 18, magic: 0, fire: 75, cold: 75, lightning: 75, poison: 52 },
      actionState: { kind: 'idle' },
      castingDelayRemainingTicks: 0,
      statuses: [],
    },
    mercenary: {
      uid: 'merc_mishan',
      name: '米山 (第二幕枪兵·手持无形无限巨长斧)',
      team: 'ally',
      isMercenary: true,
      classId: 'act2_mercenary',
      level: 89,
      hp: 2650,
      maxHp: 2650,
      mana: 0,
      maxMana: 0,
      attackRating: 6800,
      defense: 5200,
      weaponWsm: -10, // 巨长斧 WSM = -10 极速底材
      weaponBaseDamage: [240, 680],
      stats: {
        increased_attack_speed: 45, // 背信甲 45% IAS
        faster_hit_recovery: 40,
        conviction_aura_lvl: 12,    // 无限赋予 12 级信念灵气（-85% 电火冰抗）
        crushing_blow_pct: 40,      // 无限自带 40% 压碎性打击
        damage_reduced_pct: 15,
      },
      resistances: { physical: 15, magic: 0, fire: 75, cold: 75, lightning: 75, poison: 75 },
      actionState: { kind: 'idle' },
      castingDelayRemainingTicks: 0,
      statuses: [],
    },
    enemies: [
      {
        uid: 'mob_elite_boss',
        name: '闪电强化·狂热死神领主 (金怪)',
        team: 'enemy',
        isElite: true,
        isBoss: true,
        classId: 'barbarian',
        level: 88,
        hp: 26000,
        maxHp: 26000,
        mana: 0,
        maxMana: 0,
        attackRating: 7200,
        defense: 2100,
        weaponWsm: 0,
        weaponBaseDamage: [210, 360],
        stats: { increased_attack_speed: 35 },
        // 120% 顽固闪电抗性！单靠无限 12 级信念 (-85/5 = -17 -> 103%) 仍差 4% 破免，必须触发女巫 Gambit 切副手放降低抵抗 (-41/5 = -8 -> 95%) 再吃格利风 -20% 降至 75%！
        resistances: { physical: 50, magic: 25, fire: 50, cold: 50, lightning: 120, poison: 75 },
        dropTcId: 'tc_hell_boss_85',
        actionState: { kind: 'idle' },
        castingDelayRemainingTicks: 0,
        statuses: [],
      },
      {
        uid: 'mob_minion_1',
        name: '死神侍从 A',
        team: 'enemy',
        classId: 'barbarian',
        level: 85,
        hp: 8500,
        maxHp: 8500,
        mana: 0,
        maxMana: 0,
        attackRating: 4800,
        defense: 1500,
        weaponWsm: 0,
        weaponBaseDamage: [110, 195],
        stats: {},
        // 105% 普通电免：单靠米山无限信念 (-17%) 即可瞬间破除至 88%，再吃格利风 -20% 变为 68%！
        resistances: { physical: 33, magic: 0, fire: 33, cold: 33, lightning: 105, poison: 50 },
        dropTcId: 'tc_armo87',
        actionState: { kind: 'idle' },
        castingDelayRemainingTicks: 0,
        statuses: [],
      },
      {
        uid: 'mob_minion_2',
        name: '死神侍从 B',
        team: 'enemy',
        classId: 'barbarian',
        level: 85,
        hp: 8500,
        maxHp: 8500,
        mana: 0,
        maxMana: 0,
        attackRating: 4800,
        defense: 1500,
        weaponWsm: 0,
        weaponBaseDamage: [110, 195],
        stats: {},
        resistances: { physical: 33, magic: 0, fire: 33, cold: 33, lightning: 105, poison: 50 },
        dropTcId: 'tc_weap87',
        actionState: { kind: 'idle' },
        castingDelayRemainingTicks: 0,
        statuses: [],
      },
    ],
    belt: {
      full_rejuvenation: 4,
      super_healing: 4,
      super_mana: 4,
    },
    offhandSkillCharges: {
      sk_lower_resist_charge: 75,
    },
    playerGambits,
    mercenaryGambits,
    gambitLastTriggeredTick: new Map(),
    skills: new Map(skillsList.map((s) => [s.id, s])),
    logs: [],
    lootedItems: [],
    totalDamageDealt: 0,
  };
}