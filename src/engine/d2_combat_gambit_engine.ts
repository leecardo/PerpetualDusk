/**
 * 暗黑破坏神2（Diablo II 1.10+）风格 25fps 帧率档位（Breakpoints）与 Gambit 战术触发链战斗引擎
 * 与 ./d2_loot_engine.ts 无缝对接，包含：
 * 1. 25fps（40ms/Tick）时间轴与原版 AnimData.d2 256 定点数帧长截断公式（FCR 施法档位、Lightning 独立施法档位、IAS+WSM 攻速档位、FHR 受击硬直档位）
 * 2. 前摇生效帧（ActionFrame）+ 后摇收招帧状态机、受击超过 1/12 血量硬直打断、施法公共延迟（Casting Delay）
 * 3. 地狱免疫与“无限”信念灵气 / 降低抵抗诅咒 1/5 效率破免公式、压碎性打击（CB）、静电立场（Static Field）地狱 50% 削血线
 * 4. 可序列化 Gambit 战术触发链评估器（支持腰带嗑大紫、给佣兵米山喂药、副手切杖放诅咒、血线危急捏回城卷轴撤离）
 * 5. Web Worker 实时逐帧步进（stepTick）与离线挂机高速蒙特卡洛 TTK 测算器（measureOfflineClearMetrics）
 */

import {
  SeededRng,
  Diablo2LootEngine,
  type ItemInstance,
  type StatKey,
  type DropContext,
} from './d2_loot_engine.ts';

export const TICKS_PER_SECOND = 25;
export const TICK_DURATION_MS = 40;

export type DamageElement = 'physical' | 'magic' | 'fire' | 'cold' | 'lightning' | 'poison';

export type CharacterClassId =
  | 'sorceress'
  | 'paladin'
  | 'necromancer'
  | 'amazon'
  | 'barbarian'
  | 'druid'
  | 'assassin'
  | 'act2_mercenary';

export interface ClassFrameProfile {
  classId: CharacterClassId;
  baseCastFrames: number;
  castAnimSpeed: number;
  castActionFrame: number;
  lightningCastFrames?: number;
  lightningActionFrame?: number;
  baseAttackFrames: number;
  attackActionFrame: number;
  fhrAnimBaseFrames: number;
}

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
    fhrAnimBaseFrames: 8,
  },
  paladin: {
    classId: 'paladin',
    baseCastFrames: 16,
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 16,
    attackActionFrame: 7,
    fhrAnimBaseFrames: 5,
  },
  necromancer: {
    classId: 'necromancer',
    baseCastFrames: 16,
    castAnimSpeed: 256,
    castActionFrame: 8,
    baseAttackFrames: 20,
    attackActionFrame: 9,
    fhrAnimBaseFrames: 7,
  },
  amazon: {
    classId: 'amazon',
    baseCastFrames: 20,
    castAnimSpeed: 256,
    castActionFrame: 10,
    baseAttackFrames: 17,
    attackActionFrame: 8,
    fhrAnimBaseFrames: 6,
  },
  barbarian: {
    classId: 'barbarian',
    baseCastFrames: 14,
    castAnimSpeed: 256,
    castActionFrame: 7,
    baseAttackFrames: 17,
    attackActionFrame: 8,
    fhrAnimBaseFrames: 5,
  },
  druid: {
    classId: 'druid',
    baseCastFrames: 14,
    castAnimSpeed: 192,
    castActionFrame: 9,
    baseAttackFrames: 19,
    attackActionFrame: 9,
    fhrAnimBaseFrames: 7,
  },
  assassin: {
    classId: 'assassin',
    baseCastFrames: 17,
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
    baseAttackFrames: 15,
    attackActionFrame: 6,
    fhrAnimBaseFrames: 8,
  },
};

export interface ActionFrameTiming {
  totalFrames: number;
  actionFrame: number;
  actionsPerSecond: number;
}

export interface BreakpointHint {
  currentStatValue: number;
  currentFrames: number;
  nextBreakpointValue: number | null;
  missingToNext: number | null;
}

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

export function calculateAttackTiming(
  equipIas: number,
  weaponSpeedModifierWsm: number,
  skillIasBonus: number,
  profile: ClassFrameProfile
): ActionFrameTiming {
  const clampedIas = Math.max(0, Math.floor(equipIas));
  const diminishingIas = Math.floor((clampedIas * 120) / (clampedIas + 120));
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

export function calculateHitRecoveryFrames(fhr: number, profile: ClassFrameProfile): number {
  const clampedFhr = Math.max(0, Math.floor(fhr));
  const efhr = Math.floor((clampedFhr * 120) / (clampedFhr + 120));
  const step = Math.floor((256 * (50 + efhr)) / 100);
  return Math.max(1, Math.ceil((256 * profile.fhrAnimBaseFrames) / step) - 1);
}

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

export type SkillTimingMode = 'standard_cast' | 'lightning_cast' | 'weapon_attack';
export type SkillTargetPolicy = 'single_priority' | 'aoe_all' | 'self_buff' | 'curse_all';

export interface SkillDef {
  id: string;
  name: string;
  timingMode: SkillTimingMode;
  targetPolicy: SkillTargetPolicy;
  element: DamageElement;
  manaCost: number;
  castingDelayTicks: number;
  baseDamageAtLvl1: [number, number];
  damageGrowthPerLevel: number;
  specialEffect?:
    | { type: 'static_field'; minHpFloorPctInHell: number }
    | { type: 'apply_curse'; curseId: 'lower_resist' | 'decrepify' | 'amplify_damage'; resistReduction: number; durationTicks: number }
    | { type: 'apply_self_buff'; buffId: 'frozen_armor' | 'energy_shield'; defenseBonusPct: number; durationTicks: number };
}

export interface ActiveStatusEffect {
  id: 'lower_resist' | 'decrepify' | 'amplify_damage' | 'frozen_armor' | 'energy_shield' | 'conviction_aura';
  name: string;
  remainingTicks: number;
  elementalResPierce?: number;
  physicalResPierce?: number;
  iasSlow?: number;
}

export type UnitActionState =
  | { kind: 'idle' }
  | {
      kind: 'acting';
      skillId: string;
      targetUid?: string;
      elapsedTicks: number;
      actionFrame: number;
      totalFrames: number;
      hasExecutedPayload: boolean;
      swappedToOffhand?: boolean;
    }
  | {
      kind: 'hit_recovery';
      remainingTicks: number;
    };

export type PotionType = 'full_rejuvenation' | 'super_healing' | 'super_mana';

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
  attackRating: number;
  defense: number;
  weaponWsm: number;
  weaponBaseDamage: [number, number];
  stats: Partial<Record<StatKey, number>>;
  resistances: Record<DamageElement, number>;
  dropTcId?: string;
  actionState: UnitActionState;
  castingDelayRemainingTicks: number;
  statuses: ActiveStatusEffect[];
}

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

export type TargetSelector =
  | 'highest_threat_elite'
  | 'lowest_hp'
  | 'highest_hp'
  | 'first_alive';

export type GambitAction =
  | { type: 'cast_skill'; skillId: string; targetSelector: TargetSelector }
  | { type: 'swap_offhand_and_cast'; skillId: string; targetSelector: TargetSelector }
  | { type: 'drink_potion'; preferredType: PotionType }
  | { type: 'feed_mercenary_potion'; preferredType: PotionType }
  | { type: 'emergency_town_portal' };

export interface GambitRule {
  id: string;
  label: string;
  enabled: boolean;
  conditions: GambitCondition[];
  action: GambitAction;
  cooldownTicks?: number;
}

export interface CombatEventLog {
  tick: number;
  timeSec: number;
  category: 'gambit' | 'break_immunity' | 'hit_recovery' | 'kill' | 'loot' | 'evacuate' | 'death';
  message: string;
  droppedItem?: ItemInstance;
}

export interface EncounterState {
  tick: number;
  status: 'running' | 'victory' | 'defeat' | 'evacuated';
  player: CombatUnit;
  mercenary?: CombatUnit;
  enemies: CombatUnit[];
  belt: Record<PotionType, number>;
  offhandSkillCharges: Record<string, number>;
  playerGambits: GambitRule[];
  mercenaryGambits: GambitRule[];
  gambitLastTriggeredTick: Map<string, number>;
  skills: Map<string, SkillDef>;
  logs: CombatEventLog[];
  lootedItems: ItemInstance[];
  totalDamageDealt: number;
}

export function aggregateEquippedStats(equippedItems: ItemInstance[]): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const item of equippedItems) {
    if (!item.identified) continue;
    for (const mod of item.modifiers) {
      out[mod.stat] = (out[mod.stat] ?? 0) + mod.value;
    }
  }
  return out;
}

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

  let gearPierce = 0;
  if (element === 'lightning') {
    gearPierce += attackerStats.enemy_light_res_pierce ?? 0;
  }
  workingRes = Math.max(-100, Math.min(99, workingRes - gearPierce));

  return { effectiveResist: workingRes, isImmune: false, wasBroken };
}

export function calculateHitChancePct(attacker: CombatUnit, defender: CombatUnit): number {
  const ar = Math.max(1, attacker.attackRating);
  const dr = Math.max(0, defender.defense);
  const raw = Math.floor(((200 * ar) / (ar + dr)) * (attacker.level / (attacker.level + defender.level)));
  return Math.max(5, Math.min(95, raw));
}

export class Diablo2TickCombatEngine {
  private readonly lootEngine?: Diablo2LootEngine;
  constructor(lootEngine?: Diablo2LootEngine) { this.lootEngine = lootEngine; }

  public stepTick(
    state: EncounterState,
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    if (state.status !== 'running') return;
    state.tick += 1;

    this.syncEquipmentAuras(state);

    const allUnits = this.getAllAliveUnits(state);
    for (const unit of allUnits) {
      if (unit.castingDelayRemainingTicks > 0) {
        unit.castingDelayRemainingTicks -= 1;
      }
      unit.statuses = unit.statuses
        .map((s) => ({ ...s, remainingTicks: s.remainingTicks - 1 }))
        .filter((s) => s.remainingTicks > 0);
    }

    this.evaluateInstantGambits(state, state.player, state.playerGambits);
    if ((state.status as EncounterState['status']) !== 'running') return;

    this.advanceUnitFrame(state, state.player, state.playerGambits, rng, dropCtx);
    if (state.mercenary && state.mercenary.hp > 0 && state.status === 'running') {
      this.advanceUnitFrame(state, state.mercenary, state.mercenaryGambits, rng, dropCtx);
    }
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || state.status !== 'running') continue;
      this.advanceEnemyFrame(state, enemy, rng);
    }

    if (state.status === 'running') {
      if (state.player.hp <= 0) {
        state.status = 'defeat';
        this.pushLog(state, 'death', `${state.player.name} 力竭倒下！本次肉鸽背包内未存箱的临时战利品已遗失。`);
      } else if (state.enemies.every((e) => e.hp <= 0)) {
        state.status = 'victory';
      }
    }
  }

  public measureOfflineClearMetrics(
    buildEncounterFn: (runIndex: number) => EncounterState,
    seed: number,
    sampleRuns = 50,
    maxTicksPerRun = 25 * 120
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

  private syncEquipmentAuras(state: EncounterState): void {
    const allies = [state.player, state.mercenary].filter(
      (u): u is CombatUnit => u !== undefined && u.hp > 0
    );

    let maxConvictionLvl = 0;
    let maxMeditationLvl = 0;
    for (const ally of allies) {
      maxConvictionLvl = Math.max(maxConvictionLvl, ally.stats.conviction_aura_lvl ?? 0);
      maxMeditationLvl = Math.max(maxMeditationLvl, ally.stats.meditation_aura_lvl ?? 0);
    }

    if (maxConvictionLvl > 0) {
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

    if (maxMeditationLvl > 0 && state.player.hp > 0) {
      const manaPerTick = (state.player.maxMana * (0.015 + maxMeditationLvl * 0.002)) / TICKS_PER_SECOND;
      state.player.mana = Math.min(state.player.maxMana, state.player.mana + manaPerTick);
    }
  }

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

  private advanceUnitFrame(
    state: EncounterState,
    unit: CombatUnit,
    rules: GambitRule[],
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
    if (unit.actionState.kind === 'hit_recovery') {
      unit.actionState.remainingTicks -= 1;
      if (unit.actionState.remainingTicks <= 0) {
        unit.actionState = { kind: 'idle' };
      }
      return;
    }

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

  private executeSkillPayload(
    state: EncounterState,
    attacker: CombatUnit,
    skill: SkillDef,
    targetUid: string | undefined,
    swappedToOffhand: boolean,
    rng: SeededRng,
    dropCtx?: Omit<DropContext, 'monsterLevel'>
  ): void {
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

    if (skill.specialEffect?.type === 'apply_curse') {
      const eff = skill.specialEffect;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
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
      if (skill.timingMode === 'weapon_attack') {
        const hitChance = calculateHitChancePct(attacker, enemy);
        if (rng.nextInt(1, 100) > hitChance) continue;
      }

      const resInfo = resolveEffectiveEnemyResistance(enemy, skill.element, attacker.stats);
      if (resInfo.isImmune) continue;

      let totalHitDamage = 0;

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
          const drPct = Math.min(50, target.stats.damage_reduced_pct ?? 0);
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
        resistReduction: 41,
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
      timingMode: 'lightning_cast',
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
      weaponWsm: -10,
      weaponBaseDamage: [240, 680],
      stats: {
        increased_attack_speed: 45,
        faster_hit_recovery: 40,
        conviction_aura_lvl: 12,
        crushing_blow_pct: 40,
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
