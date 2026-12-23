/**
 * PerpetualDusk V4 · 8-Class Counterfactual Ablation Experiment Engine (Phase 5 Release Gate)
 * Verifies 17_IMPLEMENTATION_ROADMAP.md P5:
 * For each of the 8 classes' representative builds at identical stage/level and approximate cost,
 * removing a single core mechanism produces the expected structural shift in damage composition,
 * mana supply-to-demand ratio, companion presence, or survival window.
 */

import type { CharacterBuildSpecV4, ClassIdV4 } from '../contracts/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { createInitialBattleWorldV4, stepFrameV4, type SimEnemyEntityV4 } from '../runtime/frameStepper.js';
import { constructCanonicalBuildForCardV4 } from './cardMatrixValidator.js';

export interface CounterfactualAblationCaseResultV4 {
  readonly classId: ClassIdV4;
  readonly caseId: string;
  readonly baselineLabel: string;
  readonly ablatedMechanismZh: string;
  readonly metricName: string;
  readonly baselineValue: number;
  readonly ablatedValue: number;
  readonly deltaRatio: number;
  readonly expectedHypothesisZh: string;
  readonly passed: boolean;
}

function makeStandardBossAndAddEnemies(): SimEnemyEntityV4[] {
  return [
    {
      id: 'boss_ablation', x: 3, y: 0, life: 120000, maxLife: 120000, isEliteOrBoss: true,
      resistances: [25, 25, 25, 25, 25, 25], ailments: [], attackDamage: 36, attackIntervalFrames: 20, deathSettled: false,
    },
    {
      id: 'add_1', x: 4, y: 1, life: 12000, maxLife: 12000, isEliteOrBoss: false,
      resistances: [15, 15, 15, 15, 15, 15], ailments: [], attackDamage: 16, attackIntervalFrames: 25, deathSettled: false,
    },
  ];
}

function pickDualCard(priMasteryId: string, secMasteryId: string): CharacterBuildSpecV4 {
  const card = V4_STATIC_REGISTRY_BUNDLE.validationCards.find(
    (c) => c.kind === 'dual_class' && c.primaryMasteryId === priMasteryId && c.secondaryMasteryId === secMasteryId,
  )!;
  return constructCanonicalBuildForCardV4(card);
}

function pickExpertiseCard(priMasteryId: string): CharacterBuildSpecV4 {
  const card = V4_STATIC_REGISTRY_BUNDLE.validationCards.find(
    (c) => c.kind === 'class_expertise' && c.primaryMasteryId === priMasteryId,
  )!;
  return constructCanonicalBuildForCardV4(card);
}

function runCombatSample(params: {
  readonly build: CharacterBuildSpecV4;
  readonly seed: number;
  readonly frames: number;
  readonly disableSummonFrontline?: boolean;
  readonly equippedShieldPhys?: number;
  readonly equippedBootPhys?: number;
  readonly manaRegenOverride?: number;
  readonly withPaidTrigger?: boolean;
  readonly selfBurnEnabled?: boolean;
}) {
  const world = createInitialBattleWorldV4({
    build: params.build,
    rng: createRngStreamsV4(params.seed),
    enemies: makeStandardBossAndAddEnemies(),
    desiredSummonCapUsed: params.disableSummonFrontline ? 0 : (params.build.primaryMasteryId === '2A' ? 6 : 0),
    equippedShieldPhys: params.equippedShieldPhys ?? 120,
    equippedBootPhys: params.equippedBootPhys ?? 95,
    hasMercenaryRecruited: !params.disableSummonFrontline,
    selfBurnEnabled: params.selfBurnEnabled,
    triggers: params.withPaidTrigger
      ? [{
          triggerId: 'trg_ablation_paid_arc', ownerId: 'hero', sourceSlotOrder: 1,
          hook: 'on_effective_hit', allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1,
          personalIcdFrames: 6, independentManaCost: 5, baseChance: 0.75, damageScalar: 48, element: 'light',
        }]
      : [],
  });
  if (params.disableSummonFrontline) {
    world.hero.summonCap = 0;
    world.companions = [];
  }
  if (params.manaRegenOverride !== undefined) {
    world.hero.manaRegenPerSec = params.manaRegenOverride;
  }
  if (params.build.secondaryPoints.k === 0) {
    world.keystoneConfig = null;
  }
  const initialTotalEnemyLife = world.enemies.reduce((s, e) => s + e.maxLife, 0);
  let lastTele = stepFrameV4(world, { emitStageProjection: false }).telemetry;
  let lifeSum = world.hero.life;
  for (let i = 1; i < params.frames; i++) {
    if (params.disableSummonFrontline && world.companions.length > 0) {
      world.companions = [];
    }
    lastTele = stepFrameV4(world, { emitStageProjection: false }).telemetry;
    lifeSum += world.hero.life;
  }
  const remEnemyLife = world.enemies.reduce((s, e) => s + Math.max(0, e.life), 0);
  return {
    world,
    totalDamageDealt: initialTotalEnemyLife - remEnemyLife,
    heroLifeRemaining: world.hero.life,
    avgHeroLife: lifeSum / Math.max(1, params.frames),
    manaSupplyRatio: lastTele.manaSupplyToDemandRatio,
    activeCompanionsCount: world.companions.filter((u) => u.state === 'ACTIVE').length,
    persistentSpawnedCount: world.persistentObjects.length + world.terminationsLog.length,
    triggerFiredCount: lastTele.triggerCounters.reduce((s, c) => s + c.actualExecuted, 0),
  };
}

function buildCase1Elementalist(): CounterfactualAblationCaseResultV4 {
  const rawCard = pickDualCard('1A', '3A');
  const baseBuild: CharacterBuildSpecV4 = {
    ...rawCard,
    allocatedAttributes: { ...rawCard.allocatedAttributes, ene: 65 },
    secondary: {
      ...rawCard.secondary,
      transmutationChannels: [{ channelId: '3a_t_ene_orbit', points: rawCard.secondaryPoints.t }],
    },
  };
  const ablatedBuild: CharacterBuildSpecV4 = {
    ...baseBuild,
    secondary: { ...baseBuild.secondary, transmutationChannels: [] },
    secondaryPoints: { ...baseBuild.secondaryPoints, r: baseBuild.secondaryPoints.r + baseBuild.secondaryPoints.t, t: 0 },
  };
  const basePlan = compileBuildV4({ build: baseBuild });
  const ablPlan = compileBuildV4({ build: ablatedBuild });
  const baseOut = basePlan.transmutationSummary.continuousOutputs.orbit_quality ?? 0;
  const ablOut = ablPlan.transmutationSummary.continuousOutputs.orbit_quality ?? 0;
  return {
    classId: 'c1_elementalist', caseId: 'ABL-C1-TRANSMUTE', baselineLabel: '1A+3A (能量单跳转译星体质量 t=3)',
    ablatedMechanismZh: '移除副系单跳转译通道 (t->0，点数移入共鸣)', metricName: 'transmutedOrbitQuality',
    baselineValue: Number(baseOut.toFixed(3)), ablatedValue: Number(ablOut.toFixed(3)),
    deltaRatio: baseOut > 0 ? Number(((baseOut - ablOut) / baseOut).toFixed(3)) : 0,
    expectedHypothesisZh: '废除副系自动转译后，移除转译通道 t 应使单跳属性转译产出精确归零',
    passed: baseOut > 0 && ablOut === 0,
  };
}

function buildCase2Necromancer(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('2A', '4C');
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4102, frames: 750, disableSummonFrontline: false });
  const ablRun = runCombatSample({ build: baseBuild, seed: 0x4102, frames: 750, disableSummonFrontline: true });
  return {
    classId: 'c2_necromancer', caseId: 'ABL-C2-SUMMON-FRONTLINE', baselineLabel: '2A+4C (亡灵卫士前排拦截承伤)',
    ablatedMechanismZh: '移除亡灵召唤编队容量 (summonCap -> 0，禁召前排卫士)', metricName: 'heroRemainingLifeUnderBossPressure',
    baselineValue: Number(baseRun.heroLifeRemaining.toFixed(1)), ablatedValue: Number(ablRun.heroLifeRemaining.toFixed(1)),
    deltaRatio: Number(((baseRun.heroLifeRemaining - ablRun.heroLifeRemaining) / Math.max(1, baseRun.heroLifeRemaining)).toFixed(3)),
    expectedHypothesisZh: '移除前排亡灵卫士后，首领直击全部落于主角，生存窗口与剩余生命显著下降',
    passed: baseRun.activeCompanionsCount > 0 && baseRun.heroLifeRemaining > ablRun.heroLifeRemaining,
  };
}

function buildCase3Astromancer(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('3A', '1A');
  const ablBuild: CharacterBuildSpecV4 = {
    ...baseBuild,
    secondaryPoints: { ...baseBuild.secondaryPoints, k: 0 },
  };
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4103, frames: 900 });
  const ablRun = runCombatSample({ build: ablBuild, seed: 0x4103, frames: 900 });
  return {
    classId: 'c3_astromancer', caseId: 'ABL-C3-KEYSTONE', baselineLabel: '3A+1A (含星轨雷暴有向契印 k=4)',
    ablatedMechanismZh: '单变量消融有向契印机制 (k: 4 -> 0)', metricName: 'totalBossDamage900F',
    baselineValue: Number(baseRun.totalDamageDealt.toFixed(1)), ablatedValue: Number(ablRun.totalDamageDealt.toFixed(1)),
    deltaRatio: Number(((baseRun.totalDamageDealt - ablRun.totalDamageDealt) / Math.max(1, baseRun.totalDamageDealt)).toFixed(3)),
    expectedHypothesisZh: '消融有向契印后，周期契印脉冲消失，同阶段持续输出显著下降',
    passed: baseRun.totalDamageDealt > ablRun.totalDamageDealt && ablRun.world.keystoneConfig === null,
  };
}

function buildCase4Bloodsworn(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('4B', '5A');
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4104, frames: 750, selfBurnEnabled: true });
  const ablRun = runCombatSample({ build: baseBuild, seed: 0x4104, frames: 750, selfBurnEnabled: false });
  return {
    classId: 'c4_bloodsworn', caseId: 'ABL-C4-SELFBURN-HYSTERESIS', baselineLabel: '4B+5A (沸血自燃光环开启)',
    ablatedMechanismZh: '关闭沸血双阈值自燃牺牲机制 (selfBurnEnabled -> false)', metricName: 'totalBossAndPackDamage750F',
    baselineValue: Number(baseRun.totalDamageDealt.toFixed(1)),
    ablatedValue: Number(ablRun.totalDamageDealt.toFixed(1)),
    deltaRatio: Number(((baseRun.totalDamageDealt - ablRun.totalDamageDealt) / Math.max(1, baseRun.totalDamageDealt)).toFixed(3)),
    expectedHypothesisZh: '关闭自燃牺牲后，范围燃血灼烧输出消失且主角自损停止（输出下降、剩余血量上升）',
    passed: baseRun.totalDamageDealt > ablRun.totalDamageDealt && ablRun.avgHeroLife > baseRun.avgHeroLife,
  };
}

function buildCase5Paladin(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('5A', '3B');
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4105, frames: 800, manaRegenOverride: 24 });
  const ablRun = runCombatSample({ build: baseBuild, seed: 0x4105, frames: 800, manaRegenOverride: 5 });
  return {
    classId: 'c5_paladin', caseId: 'ABL-C5-MANA-AURA', baselineLabel: '5A+3B (冥思回蓝支撑祝锤阵列)',
    ablatedMechanismZh: '移除回蓝光环/秘法续航补给 (24/s -> 5/s)', metricName: 'manaSupplyToDemandRatio',
    baselineValue: Number(baseRun.manaSupplyRatio.toFixed(3)), ablatedValue: Number(ablRun.manaSupplyRatio.toFixed(3)),
    deltaRatio: Number(((baseRun.manaSupplyRatio - ablRun.manaSupplyRatio) / Math.max(0.01, baseRun.manaSupplyRatio)).toFixed(3)),
    expectedHypothesisZh: '移除回蓝续航机制后，魔力供需比显著下降并触发低蓝回退节奏',
    passed: baseRun.manaSupplyRatio > ablRun.manaSupplyRatio,
  };
}

function buildCase6Assassin(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('6B', '2B');
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4106, frames: 750, equippedBootPhys: 145 });
  const ablRun = runCombatSample({ build: baseBuild, seed: 0x4106, frames: 750, equippedBootPhys: 15 });
  return {
    classId: 'c6_assassin', caseId: 'ABL-C6-KICK-BASE-K', baselineLabel: '6B+2B (铁靴 K 基础凤凰踢终结)',
    ablatedMechanismZh: '卸除重铁靴底材基数 (equippedBootPhys: 145 -> 15，武器基数不变)', metricName: 'totalFinisherDamage750F',
    baselineValue: Number(baseRun.totalDamageDealt.toFixed(1)), ablatedValue: Number(ablRun.totalDamageDealt.toFixed(1)),
    deltaRatio: Number(((baseRun.totalDamageDealt - ablRun.totalDamageDealt) / Math.max(1, baseRun.totalDamageDealt)).toFixed(3)),
    expectedHypothesisZh: '五基础严格隔离下，削减铁靴 K 基数显著降低凤凰踢终结输出且不被主手武器基数掩盖',
    passed: baseRun.totalDamageDealt > ablRun.totalDamageDealt,
  };
}

function buildCase7Ranger(): CounterfactualAblationCaseResultV4 {
  const wolfPairBuild = pickDualCard('7B', '8C');
  const pureRangerBuild = pickExpertiseCard('7B');
  const pairRun = runCombatSample({ build: wolfPairBuild, seed: 0x4107, frames: 600 });
  const pureRun = runCombatSample({ build: pureRangerBuild, seed: 0x4107, frames: 600 });
  const pairWolves = pairRun.world.companions.filter((u) => u.role === 'wolf').length;
  const pureWolves = pureRun.world.companions.filter((u) => u.role === 'wolf').length;
  return {
    classId: 'c7_ranger', caseId: 'ABL-C7-WOLF-VS-EXPERTISE', baselineLabel: '7B+8C (k=5 唯一实体猎狼契印)',
    ablatedMechanismZh: '同 16 点副系预算切回纯职游侠精研 (移除 7+8 猎狼契印)', metricName: 'entityWolfCompanionCount',
    baselineValue: pairWolves, ablatedValue: pureWolves,
    deltaRatio: 1,
    expectedHypothesisZh: '切回本职精研后，7+8 特例唯一实体猎狼从 1 只精确归零，回归纯远程游侠生态',
    passed: pairWolves === 1 && pureWolves === 0,
  };
}

function buildCase8Druid(): CounterfactualAblationCaseResultV4 {
  const baseBuild = pickDualCard('8B', '1A');
  const baseRun = runCombatSample({ build: baseBuild, seed: 0x4108, frames: 800, withPaidTrigger: true });
  const ablRun = runCombatSample({ build: baseBuild, seed: 0x4108, frames: 800, withPaidTrigger: false });
  return {
    classId: 'c8_druid', caseId: 'ABL-C8-PAID-TRIGGER', baselineLabel: '8B+1A (狼人多段狂袭挂载付费电弧触发)',
    ablatedMechanismZh: '移除挂载的付费命中电弧触发器', metricName: 'paidTriggerFiredAndDamage',
    baselineValue: Number(baseRun.totalDamageDealt.toFixed(1)), ablatedValue: Number(ablRun.totalDamageDealt.toFixed(1)),
    deltaRatio: Number(((baseRun.totalDamageDealt - ablRun.totalDamageDealt) / Math.max(1, baseRun.totalDamageDealt)).toFixed(3)),
    expectedHypothesisZh: '移除付费命中触发器后，触发器成功次数归零且总爆发伤害与蓝耗同步下降',
    passed: baseRun.triggerFiredCount > 0 && ablRun.triggerFiredCount === 0 && baseRun.totalDamageDealt > ablRun.totalDamageDealt,
  };
}

export function runEightClassCounterfactualAblationsV4(): {
  readonly allPassed: boolean;
  readonly cases: readonly CounterfactualAblationCaseResultV4[];
} {
  const cases: CounterfactualAblationCaseResultV4[] = [
    buildCase1Elementalist(),
    buildCase2Necromancer(),
    buildCase3Astromancer(),
    buildCase4Bloodsworn(),
    buildCase5Paladin(),
    buildCase6Assassin(),
    buildCase7Ranger(),
    buildCase8Druid(),
  ];
  return {
    allPassed: cases.every((c) => c.passed),
    cases,
  };
}
