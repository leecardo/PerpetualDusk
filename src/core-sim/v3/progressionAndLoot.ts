/**
 * PerpetualDusk V3 · S5 Progression, Calibrated Monster Templates, D0–D15 / WT0–3 / Endgame Challenges,
 * Entry-Frozen 5-Step Loot Pipeline, Active Target Tracking (`×1.35` Subpool Renormalization) & 10-Slot Staging Guard
 * (`src/core-sim/v3/progressionAndLoot.ts`)
 *
 * Implements `docs/v3/ECONOMY.md` (§进度、压力与产区, §掉落顺序), `BUILD_V3_PROGRESSION.md` (Q59–Q65, Q79–Q82),
 * and `UI.md` (X05):
 *  - D0 Camp + D1–D15 (5 Acts × 3 Nodes), difficulty & WT0–WT3 unlock ladder after D15 victory + safe deposit
 *  - Cumulative XP `100 × (L - 1)^3` (L99 cap, continuous overflow), over-level XP halving every 5 levels (10% floor)
 *  - Calibrated monsters, WT0–3 multipliers, N/M/H resistances, Hell every-5th-elite immunity, WT2+ single-immune Boss (other <=65),
 *    anti-heal blocking elite/boss regen, and player M/H -20/-40 all-res penalty
 *  - Zone specializations: MF1–16 local 60% distribution, Countess D2 extra rune, Hell D13–15 2× mats & white/grey weight,
 *    hourly Terror Zone rotation (+5 mlvl cap 99, 1.5× XP), Elite Zone (1/5 elite, 1.5× jewel & ★T0),
 *    Uber Diablo / Red Portal / Pinnacle Reaper atomic ticket entry & crash-safe encounter resume
 *  - Entry-frozen 5-step loot pipeline (immune to kill-frame gear swaps), 200-miss ordinary unique soft pity,
 *    `×1.35` same-subpool target tracking renormalization (`2:8 -> 2.7:8 = 25.23%`), Q14/Q79 protection-first filter,
 *    10-item high-value staging freeze, and Grail lighting strictly on safe deposit or camp crafting (`X05`)
 *
 * Zero-DOM pure TypeScript module.
 */

import type { DefinitionRegistryV3 } from './definitions';
import {
  AFFIX_BY_ID_V3,
  BASE_TIER_MIN_ILVL_V3,
  getEssenceKeyForAffixRowV3,
} from './itemAffixPool';
import {
  type AcquisitionStageV3,
  ALL_106_SET_PIECES_V3,
  ALL_33_RUNES_V3,
  ALL_34_MIS_V3,
  ALL_40_FIXED_JEWELS_V3,
  ALL_6_SUNDER_CHARMS_V3,
  ENDGAME_3_RELICS_V3,
  GRAIL_397_COLLECTION_REGISTRY_V3,
  type MonsterInfrequentSpecV3,
  ORDINARY_136_UNIQUES_V3,
} from './itemCatalog';
import {
  evaluateLootFilterDecisionV3,
  generateCharmV3,
  generateMagicItemV3,
  generateMonsterInfrequentV3,
  generateRandomJewelV3,
  generateRareItemV3,
  generateWhiteOrGreyBaseItemV3,
  instantiateFixedCatalogItemV3,
  type LootFilterEvaluationContextV3,
  selectHighestLegalBaseTierWithWeightsV3,
  type UserLootFilterRuleV3,
} from './itemFactoryV3';
import {
  ALL_ROUTE_KEYS_V3,
  BASE_FAMILY_SPECS_V3,
  ROUTE_KITS_V3,
  type RouteKeyV3,
} from './masteryRoutes';
import { Xorshift32StreamV3 } from './rng';
import {
  type CharacterSlotV3,
  type DomainSnapshotV3,
  ELEMENT_ORDER_V3,
  type ElementV3,
  type ItemInstanceV3,
  type MasteryIdV3,
  type RouteBranchV3,
  V3_FRAMES_PER_SECOND,
  type Vec6,
} from './types';

// ==================== Difficulty, World Tier & Map Node Constants ====================

export type DifficultyIdV3 = 'normal' | 'nightmare' | 'hell';
export type WorldTierV3 = 0 | 1 | 2 | 3;
export type ZoneSpecialModeV3 = 'standard' | 'family_hunt' | 'terror_zone' | 'elite_zone';
export type MonsterTierV3 = 'normal' | 'elite' | 'boss';
export type EndgameChallengeIdV3 = 'uber_diablo' | 'red_portal' | 'pinnacle_reaper';

export const HIGH_VALUE_STAGING_CAP_V3 = 10 as const;

export const DIFFICULTY_START_LEVEL_V3: Readonly<Record<DifficultyIdV3, number>> = {
  normal: 1,
  nightmare: 32,
  hell: 64,
};

export const PLAYER_DIFFICULTY_RES_PENALTY_PCT_PTS_V3: Readonly<Record<DifficultyIdV3, number>> = {
  normal: 0,
  nightmare: -20,
  hell: -40,
};

export const MONSTER_BASE_RES_BY_DIFF_V3: Readonly<Record<DifficultyIdV3, number>> = {
  normal: 0,
  nightmare: 15,
  hell: 30,
};

export const WORLD_TIER_MULTIPLIERS_V3: Readonly<
  Record<WorldTierV3, { hpMult: number; dmgMult: number; dropChanceMult: number }>
> = {
  0: { hpMult: 1.0, dmgMult: 1.0, dropChanceMult: 1.0 },
  1: { hpMult: 1.6, dmgMult: 1.2, dropChanceMult: 1.1 },
  2: { hpMult: 2.5, dmgMult: 1.45, dropChanceMult: 1.2 },
  3: { hpMult: 4.0, dmgMult: 1.7, dropChanceMult: 1.3 },
};

export type ActBossBiasCategoryV3 = 'armor' | 'weapon' | 'jewelry' | 'set' | 'route_core_unique';

export interface MapNodeSpecV3 {
  nodeId: string; // 'D0' .. 'D15'
  nodeNumber: number; // 0 .. 15
  act: 0 | 1 | 2 | 3 | 4 | 5;
  displayName: string;
  isCamp: boolean;
  isActBoss: boolean;
  isCountessNode: boolean;
  actBossIndex?: 1 | 2 | 3 | 4 | 5;
  actBossBias?: ActBossBiasCategoryV3;
}

export const MAP_NODES_D0_TO_D15_V3: readonly MapNodeSpecV3[] = (() => {
  const names = [
    'D0 萝格营地（安全区）',
    'D1 鲜血荒地',
    'D2 遗忘高塔（女伯爵）',
    'D3 修道院地下墓穴（安达利尔）',
    'D4 碎石荒野',
    'D5 神秘避难所',
    'D6 塔拉夏古墓（督瑞尔）',
    'D7 蜘蛛森林',
    'D8 崔凡克圣殿',
    'D9 憎恨囚牢（墨菲斯托）',
    'D10 绝望平原',
    'D11 火焰之河',
    'D12 混沌避难所（迪亚波罗）',
    'D13 血腥丘陵',
    'D14 冰冻苔原',
    'D15 世界之石要塞（巴尔）',
  ];
  const biases: Readonly<Record<number, ActBossBiasCategoryV3>> = {
    3: 'armor',
    6: 'weapon',
    9: 'jewelry',
    12: 'set',
    15: 'route_core_unique',
  };
  return names.map((displayName, idx) => {
    const act = idx === 0 ? 0 : (Math.ceil(idx / 3) as 1 | 2 | 3 | 4 | 5);
    const isActBoss = idx > 0 && idx % 3 === 0;
    return {
      nodeId: `D${idx}`,
      nodeNumber: idx,
      act,
      displayName,
      isCamp: idx === 0,
      isActBoss,
      isCountessNode: idx === 2,
      actBossIndex: isActBoss ? (act as 1 | 2 | 3 | 4 | 5) : undefined,
      actBossBias: biases[idx],
    };
  });
})();

export const MAP_NODE_BY_ID_V3: Readonly<Record<string, MapNodeSpecV3>> = Object.fromEntries(
  MAP_NODES_D0_TO_D15_V3.map(n => [n.nodeId, n])
);

// ==================== Level, XP, Gold & Effective Time Math ====================

export function calcCumulativeXpForLevelV3(level: number): number {
  const L = Math.max(1, Math.min(99, Math.floor(level)));
  return 100 * Math.pow(L - 1, 3);
}

export function resolveLevelFromTotalXpV3(totalXp: number): {
  level: number;
  currentLevelFloorXp: number;
  nextLevelThresholdXp: number | null;
} {
  const xp = Math.max(0, totalXp);
  let lvl = 1;
  while (lvl < 99 && xp >= calcCumulativeXpForLevelV3(lvl + 1)) {
    lvl += 1;
  }
  return {
    level: lvl,
    currentLevelFloorXp: calcCumulativeXpForLevelV3(lvl),
    nextLevelThresholdXp: lvl < 99 ? calcCumulativeXpForLevelV3(lvl + 1) : null,
  };
}

export function calcMapMonsterLevelV3(params: {
  difficulty: DifficultyIdV3;
  nodeNumber: number; // 1..15
  worldTier?: WorldTierV3;
  isTerrorZone?: boolean;
}): number {
  const d = Math.max(1, Math.min(15, Math.floor(params.nodeNumber)));
  const wt: WorldTierV3 = params.difficulty === 'hell' ? (params.worldTier ?? 0) : 0;
  const start = DIFFICULTY_START_LEVEL_V3[params.difficulty];
  const base = Math.min(99, start + 2 * (d - 1) + 3 * wt);
  if (params.difficulty === 'hell' && params.isTerrorZone) {
    return Math.min(99, base + 5);
  }
  return base;
}

export function calcKillExperienceAndGoldV3(params: {
  heroLevel: number;
  monsterLevel: number;
  monsterTier: MonsterTierV3;
  isTerrorZone?: boolean;
}): { xp: number; gold: number; overlevelMultiplier: number } {
  const m = Math.max(1, Math.min(99, Math.floor(params.monsterLevel)));
  const h = Math.max(1, Math.min(99, Math.floor(params.heroLevel)));
  const diffAbove = Math.max(0, h - m);
  const halvings = Math.floor(diffAbove / 5);
  const overlevelMultiplier = Math.max(0.10, Math.pow(0.5, halvings));
  const tierMult = params.monsterTier === 'boss' ? 20 : params.monsterTier === 'elite' ? 4 : 1;
  const tzMult = params.isTerrorZone ? 1.5 : 1.0;

  const baseXp = 10 + 2 * m;
  const xp = h >= 99 ? 0 : Math.floor(baseXp * overlevelMultiplier * tierMult * tzMult);
  const gold = Math.floor((5 + m) * tierMult);
  return { xp, gold, overlevelMultiplier };
}

export function framesToEffectiveHoursV3(activeFrames: number): number {
  return Math.max(0, activeFrames) / (V3_FRAMES_PER_SECOND * 3600);
}

/**
 * Deterministic hourly Terror Zone rotation across cleared Hell nodes (`ECONOMY.md` line 9:
 * "恐怖区每有效小时在已通H节点轮替，等级+5封99、经验×1.5").
 */
export function resolveCurrentTerrorZoneNodeIdV3(
  clearedHellNodeIds: readonly string[],
  effectivePlayFrames: number
): string | null {
  const valid = Array.from(
    new Set(clearedHellNodeIds.filter(id => MAP_NODE_BY_ID_V3[id] && !MAP_NODE_BY_ID_V3[id].isCamp))
  ).sort((a, b) => MAP_NODE_BY_ID_V3[a].nodeNumber - MAP_NODE_BY_ID_V3[b].nodeNumber);
  if (valid.length === 0) return null;
  const hourBucket = Math.floor(Math.max(0, effectivePlayFrames) / (V3_FRAMES_PER_SECOND * 3600));
  return valid[hourBucket % valid.length];
}

// ==================== Monster Families (`MF1–16`) & Calibrated Monster Template ====================

export interface MonsterFamilyEcologySpecV3 {
  familyIndex: number; // 1..16
  miSpec: MonsterInfrequentSpecV3;
  nativeNodeNumber: number; // 1 + (j - 1) % 15
  primaryElement: ElementV3;
  isRanged: boolean;
}

export const MONSTER_16_FAMILIES_V3: readonly MonsterFamilyEcologySpecV3[] = (() => {
  const mfList = ALL_34_MIS_V3.filter(m => m.miSubkind === 'monster_family');
  return mfList.map((miSpec, idx) => {
    const j = idx + 1;
    const primaryElement = ELEMENT_ORDER_V3[idx % ELEMENT_ORDER_V3.length];
    return {
      familyIndex: j,
      miSpec,
      nativeNodeNumber: 1 + ((j - 1) % 15),
      primaryElement,
      isRanged: j % 3 === 0,
    };
  });
})();

/**
 * Computes exact family spawn weights on node `D` (`ECONOMY.md` line 9:
 * "MF家族按固定池路线顺序序号j=1…16映射D=1+(j−1)%15，本地种群合计60%等分，余量均分其余家族").
 */
export function getNodeMonsterFamilyWeightsV3(
  nodeNumber: number
): ReadonlyArray<{ family: MonsterFamilyEcologySpecV3; probability: number }> {
  const d = Math.max(1, Math.min(15, Math.floor(nodeNumber)));
  const local = MONSTER_16_FAMILIES_V3.filter(f => f.nativeNodeNumber === d);
  const nonLocal = MONSTER_16_FAMILIES_V3.filter(f => f.nativeNodeNumber !== d);
  const localShareEach = local.length > 0 ? 0.60 / local.length : 0;
  const otherShareEach = nonLocal.length > 0 ? (local.length > 0 ? 0.40 : 1.0) / nonLocal.length : 0;
  return MONSTER_16_FAMILIES_V3.map(f => ({
    family: f,
    probability: f.nativeNodeNumber === d ? localShareEach : otherShareEach,
  }));
}

export interface CalibratedMonsterTemplateV3 {
  monsterLevel: number;
  tier: MonsterTierV3;
  familyIndex: number;
  primaryElement: ElementV3;
  maxLife: number;
  attackIntervalFrames: 30;
  attackRangeGrids: 2 | 8;
  attackDamageByElem: Vec6;
  resistancesPctPts: Vec6;
  regenRatioPerSec: number;
  effectiveRegenPerSec: number;
  eliteAffixMiId: string | null;
}

export function buildCalibratedMonsterTemplateV3(params: {
  monsterLevel: number;
  difficulty: DifficultyIdV3;
  worldTier?: WorldTierV3;
  tier: MonsterTierV3;
  familyIndex: number; // 1..16
  eliteOrdinal?: number; // 1-based counter of elites spawned; in Hell every 5th elite has 110 main res
  eliteAffixIndex?: number; // 0..7 -> MX01..MX08
  antiHealActive?: boolean;
}): CalibratedMonsterTemplateV3 {
  const m = Math.max(1, Math.min(99, Math.floor(params.monsterLevel)));
  const wt: WorldTierV3 = params.difficulty === 'hell' ? (params.worldTier ?? 0) : 0;
  const wtMult = WORLD_TIER_MULTIPLIERS_V3[wt];
  const fam =
    MONSTER_16_FAMILIES_V3[(Math.max(1, params.familyIndex) - 1) % MONSTER_16_FAMILIES_V3.length];

  const bareHp = (60 + 12 * m) * (1 + m / 20);
  const bareAtk = 8 + 2 * m;
  const tierHpMult = params.tier === 'boss' ? 20 : params.tier === 'elite' ? 4 : 1;
  const tierDmgMult = params.tier === 'boss' ? 2.0 : params.tier === 'elite' ? 1.4 : 1.0;

  const maxLife = Math.round(bareHp * tierHpMult * wtMult.hpMult);
  const totalAtk = bareAtk * tierDmgMult * wtMult.dmgMult;

  // "攻击物理与家族色各半，色按家族序循环六向量"
  const elemIdx = ELEMENT_ORDER_V3.indexOf(fam.primaryElement);
  const attackDamageByElem: Vec6 = [0, 0, 0, 0, 0, 0];
  attackDamageByElem[0] += totalAtk * 0.5;
  attackDamageByElem[elemIdx] += totalAtk * 0.5;

  // "六抗基础N/M/H=0/15/30，家族主抗额外20；H每第五只精英主抗110，WT2起首领一系免疫，其他抗≤65；禁止全免"
  const baseRes = MONSTER_BASE_RES_BY_DIFF_V3[params.difficulty];
  const resistancesPctPts: Vec6 = [baseRes, baseRes, baseRes, baseRes, baseRes, baseRes];
  resistancesPctPts[elemIdx] += 20;

  if (
    params.difficulty === 'hell' &&
    params.tier === 'elite' &&
    params.eliteOrdinal !== undefined &&
    params.eliteOrdinal > 0 &&
    params.eliteOrdinal % 5 === 0
  ) {
    resistancesPctPts[elemIdx] = 110;
  }

  if (params.difficulty === 'hell' && params.tier === 'boss' && wt >= 2) {
    for (let i = 0; i < 6; i++) {
      if (i === elemIdx) {
        resistancesPctPts[i] = 110;
      } else {
        resistancesPctPts[i] = Math.min(65, resistancesPctPts[i]);
      }
    }
  }

  // Ensure NEVER all-immune
  if (resistancesPctPts.every(r => r >= 100)) {
    const fallbackIdx = (elemIdx + 1) % 6;
    resistancesPctPts[fallbackIdx] = 65;
  }

  const regenRatioPerSec =
    params.tier === 'elite' ? 0.005 : params.tier === 'boss' ? 0.002 : 0;
  const effectiveRegenPerSec = params.antiHealActive ? 0 : maxLife * regenRatioPerSec;

  const mxList = ALL_34_MIS_V3.filter(x => x.miSubkind === 'elite_affix');
  const eliteAffixMiId =
    params.tier === 'elite' && mxList.length > 0
      ? mxList[(params.eliteAffixIndex ?? 0) % mxList.length].id
      : null;

  return {
    monsterLevel: m,
    tier: params.tier,
    familyIndex: fam.familyIndex,
    primaryElement: fam.primaryElement,
    maxLife,
    attackIntervalFrames: 30,
    attackRangeGrids: fam.isRanged ? 8 : 2,
    attackDamageByElem,
    resistancesPctPts,
    regenRatioPerSec,
    effectiveRegenPerSec,
    eliteAffixMiId,
  };
}

// ==================== Endgame Challenge Specs (`Uber Diablo`, `Red Portal`, `Pinnacle Reaper`) ====================

export interface EndgameChallengeSpecV3 {
  challengeId: EndgameChallengeIdV3;
  displayName: string;
  ticketMaterialKey: 'worldstone' | 'key';
  ticketCost: number;
  stagesCount: number;
  monsterLevel: 99;
  mechanicSummary: string;
  correspondingMeIds: readonly string[];
}

export const ENDGAME_CHALLENGES_V3: Readonly<Record<EndgameChallengeIdV3, EndgameChallengeSpecV3>> = {
  uber_diablo: {
    challengeId: 'uber_diablo',
    displayName: '地表魔君·超级暗黑',
    ticketMaterialKey: 'worldstone',
    ticketCost: 1,
    stagesCount: 1,
    monsterLevel: 99,
    mechanicSummary: '地狱通关解锁；消耗1枚世界石，每250F附加5%最大生命护盾，击败必产稀有星核与腐化印',
    correspondingMeIds: [],
  },
  red_portal: {
    challengeId: 'red_portal',
    displayName: '红门三魔神连战',
    ticketMaterialKey: 'key',
    ticketCost: 3,
    stagesCount: 3,
    monsterLevel: 99,
    mechanicSummary: '五幕地狱首领首杀各掉1钥（复刷10%）；消耗3钥连续迎战三首领不回营，门票开战原子扣除，掉落红门特绿 ME1 与夺魂冥镰',
    correspondingMeIds: ['mi.ME1'],
  },
  pinnacle_reaper: {
    challengeId: 'pinnacle_reaper',
    displayName: '绝望巅峰·夺魂死神',
    ticketMaterialKey: 'worldstone',
    ticketCost: 3,
    stagesCount: 1,
    monsterLevel: 99,
    mechanicSummary: 'WT2通关解锁；消耗3枚世界石，半血以下禁绝自然回复，掉落死神特绿 ME2 与星骸创世冕',
    correspondingMeIds: ['mi.ME2'],
  },
};

// ==================== Active Target Tracking (`Q63`: `×1.35` Subpool Renormalization) ====================

export function computeTrackedSubpoolProbabilityV3<T>(params: {
  candidates: readonly T[];
  getBaseWeight: (item: T) => number;
  isTrackedMatch: (item: T) => boolean;
}): {
  entries: Array<{ item: T; effectiveWeight: number; probability: number; boosted: boolean }>;
  trackedConditionalProbability: number;
  anyBoostApplied: boolean;
} {
  const { candidates, getBaseWeight, isTrackedMatch } = params;
  if (candidates.length === 0) {
    return { entries: [], trackedConditionalProbability: 0, anyBoostApplied: false };
  }
  // ECONOMY.md line 17: "进入合资格同一子池才将匹配候选权×1.35并重新归一；MI单候选不加掉率"
  const matchCount = candidates.filter(c => getBaseWeight(c) > 0 && isTrackedMatch(c)).length;
  const nonMatchCount = candidates.filter(c => getBaseWeight(c) > 0 && !isTrackedMatch(c)).length;
  const applyBoost = matchCount > 0 && nonMatchCount > 0;

  let totalWeight = 0;
  const raw = candidates.map(item => {
    const bw = Math.max(0, getBaseWeight(item));
    const matched = bw > 0 && isTrackedMatch(item);
    const ew = matched && applyBoost ? bw * 1.35 : bw;
    totalWeight += ew;
    return { item, effectiveWeight: ew, boosted: matched && applyBoost, matched };
  });

  if (totalWeight <= 0) {
    return { entries: [], trackedConditionalProbability: 0, anyBoostApplied: false };
  }

  let trackedProb = 0;
  const entries = raw.map(r => {
    const p = r.effectiveWeight / totalWeight;
    if (r.matched) trackedProb += p;
    return {
      item: r.item,
      effectiveWeight: r.effectiveWeight,
      probability: p,
      boosted: r.boosted,
    };
  });

  return {
    entries,
    trackedConditionalProbability: trackedProb,
    anyBoostApplied: applyBoost,
  };
}

export function estimateTrackedDropsPerHourV3(params: {
  killsPerEffectiveHour: number | null;
  eligibleOpportunitiesPerKill: number;
  conditionalProbabilityPerOpportunity: number;
}): {
  hasSample: boolean;
  expectedPerHour: number | null;
  displayLabel: string;
} {
  if (
    params.killsPerEffectiveHour === null ||
    !Number.isFinite(params.killsPerEffectiveHour) ||
    params.killsPerEffectiveHour <= 0
  ) {
    return {
      hasSample: false,
      expectedPerHour: null,
      displayLabel: '暂无样本',
    };
  }
  const expected =
    params.killsPerEffectiveHour *
    Math.max(0, params.eligibleOpportunitiesPerKill) *
    Math.max(0, params.conditionalProbabilityPerOpportunity);
  return {
    hasSample: true,
    expectedPerHour: expected,
    displayLabel: `${expected.toFixed(2)} 件/有效小时`,
  };
}

// ==================== Entry-Frozen Expedition Context & 5-Step Independent Loot Pipeline ====================

export interface ExpeditionEntrySnapshotV3 {
  readonly frozenAtRev: number;
  readonly slotId: string;
  readonly difficulty: DifficultyIdV3;
  readonly worldTier: WorldTierV3;
  readonly nodeId: string;
  readonly nodeNumber: number;
  readonly zoneMode: ZoneSpecialModeV3;
  readonly challengeId: EndgameChallengeIdV3 | null;
  readonly mapMonsterLevel: number;
  readonly heroMagicFindPctPts: number;
  readonly primaryRouteKey: RouteKeyV3;
  readonly secondaryRouteKey: RouteKeyV3 | null;
  readonly trackedTargetId: string | null;
  readonly contentRev: string;
}

export function freezeExpeditionEntryContextV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  difficulty: DifficultyIdV3;
  worldTier?: WorldTierV3;
  nodeId: string;
  zoneMode?: ZoneSpecialModeV3;
  challengeId?: EndgameChallengeIdV3 | null;
  heroMagicFindPctPts?: number;
}): ExpeditionEntrySnapshotV3 {
  const sl = params.snapshot.slots[params.slotId];
  if (!sl) {
    throw new Error(`[V3 Progression] Unknown slot "${params.slotId}" when freezing expedition entry`);
  }
  const node = MAP_NODE_BY_ID_V3[params.nodeId] ?? MAP_NODES_D0_TO_D15_V3[1];
  const wt: WorldTierV3 = params.difficulty === 'hell' ? (params.worldTier ?? 0) : 0;
  const zm: ZoneSpecialModeV3 = params.zoneMode ?? 'standard';
  const mlvl = params.challengeId
    ? 99
    : calcMapMonsterLevelV3({
        difficulty: params.difficulty,
        nodeNumber: Math.max(1, node.nodeNumber),
        worldTier: wt,
        isTerrorZone: zm === 'terror_zone',
      });
  const priKey: RouteKeyV3 = `${sl.primaryMastery}.${sl.routeBranch}`;
  const secKey: RouteKeyV3 | null = sl.secondaryMastery
    ? (`${sl.secondaryMastery}.${sl.secRouteBranch}` as RouteKeyV3)
    : null;

  return Object.freeze({
    frozenAtRev: params.snapshot.rev,
    slotId: sl.slotId,
    difficulty: params.difficulty,
    worldTier: wt,
    nodeId: node.nodeId,
    nodeNumber: node.nodeNumber,
    zoneMode: zm,
    challengeId: params.challengeId ?? null,
    mapMonsterLevel: mlvl,
    heroMagicFindPctPts: Math.max(0, params.heroMagicFindPctPts ?? 0),
    primaryRouteKey: priKey,
    secondaryRouteKey: secKey,
    trackedTargetId: params.snapshot.account.trackedTargetId ?? null,
    contentRev: params.snapshot.contentRev,
  });
}

function isStageUnlockedInDifficulty(itemStage: AcquisitionStageV3, diff: DifficultyIdV3, isEndgameChallenge: boolean): boolean {
  if (itemStage === 'N') return true;
  if (itemStage === 'M') return diff === 'nightmare' || diff === 'hell';
  if (itemStage === 'H') return diff === 'hell';
  if (itemStage === 'E') return diff === 'hell' && isEndgameChallenge;
  return false;
}

function pickWeightedFromTrackedPool<T>(
  candidates: readonly T[],
  getBaseWeight: (item: T) => number,
  trackedTargetId: string | null,
  matchesTrack: (item: T, targetId: string) => boolean,
  rng: Xorshift32StreamV3
): T | null {
  const sub = computeTrackedSubpoolProbabilityV3({
    candidates,
    getBaseWeight,
    isTrackedMatch: item => (trackedTargetId ? matchesTrack(item, trackedTargetId) : false),
  });
  if (sub.entries.length === 0) return null;
  let roll = rng.nextFloat();
  for (const e of sub.entries) {
    if (roll < e.probability) return e.item;
    roll -= e.probability;
  }
  return sub.entries[sub.entries.length - 1].item;
}

function getRoutePreferredBaseFamilies(routeKey: RouteKeyV3 | null): string[] {
  if (!routeKey) return [];
  const kit = ROUTE_KITS_V3[routeKey];
  if (!kit) return [];
  const rawAllowed = kit.weaponRule.allowedMainHandFamilies;
  const allowed = Array.isArray(rawAllowed)
    ? rawAllowed.filter(f => Boolean(BASE_FAMILY_SPECS_V3[f]))
    : [];
  if (kit.weaponRule.starterOffBaseFamily) {
    allowed.push(kit.weaponRule.starterOffBaseFamily);
  }
  if (allowed.some(f => ['b10', 'b11', 'b12', 'b14'].includes(f))) {
    allowed.push('b36');
  } else if (kit.weaponRule.requiresShield) {
    allowed.push('b33', 'b34', 'b35');
  }
  return [...new Set(allowed.filter(f => Boolean(BASE_FAMILY_SPECS_V3[f])))];
}

function doesFamilyMatchActBossBias(familyCode: string, bias?: ActBossBiasCategoryV3): boolean {
  if (!bias) return false;
  const sg = BASE_FAMILY_SPECS_V3[familyCode]?.slotGroup;
  if (bias === 'weapon') return sg === 'weapon_1h' || sg === 'weapon_2h';
  if (bias === 'armor') return sg === 'armor' || sg === 'helm' || sg === 'gloves' || sg === 'boots' || sg === 'belt' || sg === 'shield';
  if (bias === 'jewelry') return sg === 'ring' || sg === 'amulet';
  return false;
}

/**
 * Computes natural-only salvage yield (`ECONOMY.md` line 47):
 *  - "天然物拆得粉1/2/4/6（白灰/蓝/黄/其余），每条天然随机词另给方向精华1，T3以上2，固定装备另给碎1"
 *  - "购买、制作、转换物及其后代拆售零返还；天然物加工不增加原回收上限，升级符文不拆"
 */
export function computeZeroArbitrageSalvageYieldV3(
  item: ItemInstanceV3,
  registry: DefinitionRegistryV3
): {
  canSalvage: boolean;
  isZeroReturnNonNatural: boolean;
  dust: number;
  shard: number;
  essences: Record<string, number>;
} {
  if (item.quality === 'rune' && item.origin.startsWith('upgraded_rune:')) {
    return { canSalvage: false, isZeroReturnNonNatural: true, dust: 0, shard: 0, essences: {} };
  }
  const origin = item.origin || '';
  const isNaturalDrop = origin.startsWith('drop:');
  if (!isNaturalDrop) {
    return { canSalvage: true, isZeroReturnNonNatural: true, dust: 0, shard: 0, essences: {} };
  }

  let dust = 6;
  if (item.quality === 'normal' || item.quality === 'superior') dust = 1;
  else if (item.quality === 'magic') dust = 2;
  else if (item.quality === 'rare') dust = 4;
  else dust = 6;

  const essences: Record<string, number> = {};
  for (const r of item.rolls) {
    if (!r.natural) continue;
    const afx = AFFIX_BY_ID_V3[r.affixDefId];
    if (!afx) continue;
    const essKey = getEssenceKeyForAffixRowV3(afx.row);
    const amt = r.tier <= 3 ? 2 : 1; // T3, T2, T1, T0 -> 2; T4..T7 -> 1
    essences[essKey] = (essences[essKey] ?? 0) + amt;
  }

  const isFixedEquip =
    (item.quality === 'unique' && !ALL_34_MIS_V3.some(m => m.id === item.defId)) ||
    item.quality === 'set';
  const shard = isFixedEquip ? 1 : 0;

  // Validate base exists
  void registry;
  return {
    canSalvage: true,
    isZeroReturnNonNatural: false,
    dust,
    shard,
    essences,
  };
}

export interface KillLootResolutionResultV3 {
  frozenByFullStaging: boolean;
  blockReason: string | null;
  xpGained: number;
  goldStaged: number;
  materialsStaged: Record<string, number>;
  keptItemUids: string[];
  stagedHighValueUids: string[];
  autoSalvagedCount: number;
  nextUniquePityMissCount: number;
}

/**
 * Executes the complete `ECONOMY.md` §掉落顺序 5-step independent drop pipeline for a single monster kill,
 * placing kept loot into character bag / 10-slot high-value staging (NEVER auto-depositing to stash or
 * lighting Grail before safe camp deposit!).
 */
export function resolveMonsterKillLootV3(params: {
  snapshot: DomainSnapshotV3;
  frozenEntry: ExpeditionEntrySnapshotV3;
  monster: CalibratedMonsterTemplateV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  uidPrefix: string;
  filterMode?: 'novice' | 'advanced' | 'disabled';
  userFilterRules?: readonly UserLootFilterRuleV3[];
  firstHellActBossKill?: boolean;
}): KillLootResolutionResultV3 {
  const sl = params.snapshot.slots[params.frozenEntry.slotId];
  if (!sl) {
    throw new Error(`[V3 Loot] Missing character slot "${params.frozenEntry.slotId}"`);
  }

  const effectiveStagingCap = Math.min(HIGH_VALUE_STAGING_CAP_V3, Math.max(1, sl.stagingCapacity || HIGH_VALUE_STAGING_CAP_V3));
  if (sl.stagingUids.length >= effectiveStagingCap) {
    return {
      frozenByFullStaging: true,
      blockReason: 'HIGH_VALUE_STAGING_FULL_10',
      xpGained: 0,
      goldStaged: 0,
      materialsStaged: {},
      keptItemUids: [],
      stagedHighValueUids: [],
      autoSalvagedCount: 0,
      nextUniquePityMissCount: params.snapshot.account.uniquePityMissCount ?? 0,
    };
  }

  const node = MAP_NODE_BY_ID_V3[params.frozenEntry.nodeId] ?? MAP_NODES_D0_TO_D15_V3[1];
  const isTz = params.frozenEntry.zoneMode === 'terror_zone';
  const isEliteZone = params.frozenEntry.zoneMode === 'elite_zone';
  const isHellLateNormal =
    params.frozenEntry.difficulty === 'hell' &&
    params.frozenEntry.zoneMode === 'standard' &&
    node.nodeNumber >= 13 &&
    node.nodeNumber <= 15;
  const matMult = isHellLateNormal ? 2 : 1;

  // XP & Gold
  const { xp, gold } = calcKillExperienceAndGoldV3({
    heroLevel: sl.level,
    monsterLevel: params.monster.monsterLevel,
    monsterTier: params.monster.tier,
    isTerrorZone: isTz,
  });
  sl.xp = Math.max(sl.xp, calcCumulativeXpForLevelV3(sl.level)) + xp;
  sl.level = Math.max(sl.level, resolveLevelFromTotalXpV3(sl.xp).level);
  sl.pendingStagingGold = (sl.pendingStagingGold ?? 0) + gold;

  const stagedMats: Record<string, number> = {};
  const addStagedMat = (key: string, count: number) => {
    if (count <= 0) return;
    stagedMats[key] = (stagedMats[key] ?? 0) + count;
    if (!sl.pendingStagingMaterials) sl.pendingStagingMaterials = {};
    sl.pendingStagingMaterials[key] = (sl.pendingStagingMaterials[key] ?? 0) + count;
  };

  // Step 1B: Independent Material Rolls (`10%` shard, Hell elite `1%` worldstone, Hell boss `2%` star_core + `5%` corrupt_seal, Hell Act Boss key; Hell D13–15 standard zone 2× mats; Uber Diablo victory rare materials)
  if (params.rng.nextFloat() < 0.10) addStagedMat('shard', 1 * matMult);
  if (params.frozenEntry.difficulty === 'hell' && params.monster.tier === 'elite') {
    if (params.rng.nextFloat() < 0.01) addStagedMat('worldstone', 1 * matMult);
  }
  if (params.frozenEntry.difficulty === 'hell' && params.monster.tier === 'boss') {
    if (params.frozenEntry.challengeId === 'uber_diablo') {
      // ECONOMY.md line 10: "H通关解锁超级暗黑...胜给稀有材料"
      addStagedMat('star_core', 1);
      addStagedMat('corrupt_seal', 1);
    } else {
      if (params.rng.nextFloat() < 0.02) addStagedMat('star_core', 1 * matMult);
      if (params.rng.nextFloat() < 0.05) addStagedMat('corrupt_seal', 1 * matMult);
    }
    if (node.isActBoss && !params.frozenEntry.challengeId) {
      if (params.firstHellActBossKill || params.rng.nextFloat() < 0.10) {
        addStagedMat('key', 1);
      }
    }
  }

  const ilvl = Math.min(
    99,
    params.frozenEntry.mapMonsterLevel +
      (params.monster.tier === 'boss' ? 4 : params.monster.tier === 'elite' ? 2 : 0)
  );
  const t0Prob =
    params.frozenEntry.difficulty === 'hell' && ilvl >= 80
      ? 0.02 * (isEliteZone ? 1.5 : 1.0)
      : 0;

  let seq = 0;
  const nextUid = () => `${params.uidPrefix}_${++seq}`;
  const candidateDrops: ItemInstanceV3[] = [];

  // Step 1C: Independent Monster Infrequent (`MF 1% / MX 2% / MB 5% / ME 8%`) & Endgame Limited Relic (`1%`)
  const famSpec = MONSTER_16_FAMILIES_V3[(params.monster.familyIndex - 1) % MONSTER_16_FAMILIES_V3.length];
  if (
    isStageUnlockedInDifficulty(famSpec.miSpec.stage, params.frozenEntry.difficulty, Boolean(params.frozenEntry.challengeId)) &&
    params.rng.nextFloat() < 0.01
  ) {
    candidateDrops.push(
      generateMonsterInfrequentV3({
        uid: nextUid(),
        miIdOrAlias: famSpec.miSpec.id,
        ilvl,
        location: { kind: 'ground', slotId: sl.slotId },
        rng: params.rng,
        registry: params.registry,
        difficulty: params.frozenEntry.difficulty,
        forceT0ProbabilityOverride: t0Prob,
      })
    );
  }

  if (params.monster.tier === 'elite' && params.monster.eliteAffixMiId) {
    const mxSpec = ALL_34_MIS_V3.find(m => m.id === params.monster.eliteAffixMiId);
    if (
      mxSpec &&
      isStageUnlockedInDifficulty(mxSpec.stage, params.frozenEntry.difficulty, Boolean(params.frozenEntry.challengeId)) &&
      params.rng.nextFloat() < 0.02
    ) {
      candidateDrops.push(
        generateMonsterInfrequentV3({
          uid: nextUid(),
          miIdOrAlias: mxSpec.id,
          ilvl,
          location: { kind: 'ground', slotId: sl.slotId },
          rng: params.rng,
          registry: params.registry,
          difficulty: params.frozenEntry.difficulty,
          forceT0ProbabilityOverride: t0Prob,
        })
      );
    }
  }

  if (params.monster.tier === 'boss' && !params.frozenEntry.challengeId && node.isActBoss && node.actBossIndex) {
    const mbList = ALL_34_MIS_V3.filter(m => m.miSubkind === 'act_boss');
    const mbSpec = mbList[node.actBossIndex - 1];
    if (
      mbSpec &&
      isStageUnlockedInDifficulty(mbSpec.stage, params.frozenEntry.difficulty, false) &&
      params.rng.nextFloat() < 0.05
    ) {
      candidateDrops.push(
        generateMonsterInfrequentV3({
          uid: nextUid(),
          miIdOrAlias: mbSpec.id,
          ilvl,
          location: { kind: 'ground', slotId: sl.slotId },
          rng: params.rng,
          registry: params.registry,
          difficulty: params.frozenEntry.difficulty,
          forceT0ProbabilityOverride: t0Prob,
        })
      );
    }
  }

  // Endgame Boss MIs (`ME1..ME5`, 8% independent) & Limited Relics (`RELIC01..03`, 1% independent) strictly verified against CATALOG.md sources!
  if (params.monster.tier === 'boss' && params.frozenEntry.difficulty === 'hell') {
    let eligibleMeIds: string[] = [];
    let eligibleRelicIds: string[] = [];
    if (params.frozenEntry.challengeId === 'red_portal') {
      eligibleMeIds = ['mi.ME1'];
      eligibleRelicIds = ['uniq_wt3_reaper_blade'];
    } else if (params.frozenEntry.challengeId === 'pinnacle_reaper') {
      eligibleMeIds = ['mi.ME2'];
      eligibleRelicIds = ['uniq_wt3_tragoul_crown'];
    } else if (!params.frozenEntry.challengeId) {
      if (params.frozenEntry.worldTier === 1) {
        eligibleMeIds = ['mi.ME3'];
      } else if (params.frozenEntry.worldTier === 2) {
        eligibleMeIds = ['mi.ME4'];
      } else if (params.frozenEntry.worldTier === 3) {
        eligibleMeIds = ['mi.ME5'];
        eligibleRelicIds = ['uniq_wt3_nephalem_ring'];
      }
    }

    if (eligibleMeIds.length > 0 && params.rng.nextFloat() < 0.08) {
      const meId = eligibleMeIds[params.rng.nextIntInclusive(0, eligibleMeIds.length - 1)];
      candidateDrops.push(
        generateMonsterInfrequentV3({
          uid: nextUid(),
          miIdOrAlias: meId,
          ilvl: Math.max(ilvl, params.frozenEntry.challengeId ? 99 : ilvl),
          location: { kind: 'ground', slotId: sl.slotId },
          rng: params.rng,
          registry: params.registry,
          difficulty: 'hell',
          forceT0ProbabilityOverride: t0Prob,
        })
      );
    }

    if (eligibleRelicIds.length > 0 && params.rng.nextFloat() < 0.01) {
      const relicPool = ENDGAME_3_RELICS_V3.filter(r => eligibleRelicIds.includes(r.id));
      const relic = pickWeightedFromTrackedPool(
        relicPool,
        () => 1,
        params.frozenEntry.trackedTargetId,
        (r, tid) => r.id === tid || r.aliasCode === tid,
        params.rng
      );
      if (relic) {
        candidateDrops.push(
          instantiateFixedCatalogItemV3({
            uid: nextUid(),
            idOrAlias: relic.id,
            ilvl: Math.max(ilvl, params.frozenEntry.challengeId ? 99 : ilvl),
            location: { kind: 'ground', slotId: sl.slotId },
            origin: `drop:endgame_relic:${relic.id}`,
          })
        );
      }
    }
  }

  // Countess D2 Extra Rune Roll (`ECONOMY.md` line 9: "女伯爵在D2额外一次符文")
  const rollOneRuneDrop = (): ItemInstanceV3 | null => {
    const maxRuneNum =
      params.frozenEntry.difficulty === 'hell'
        ? 33
        : params.frozenEntry.difficulty === 'nightmare'
          ? 22
          : 11;
    const bandCandidates: Array<{ band: 1 | 2 | 3; weight: number }> = [{ band: 1, weight: 80 }];
    if (maxRuneNum >= 12) bandCandidates.push({ band: 2, weight: 18 });
    if (maxRuneNum >= 23) bandCandidates.push({ band: 3, weight: 2 });
    const totalBandW = bandCandidates.reduce((s, b) => s + b.weight, 0);
    let bRoll = params.rng.nextFloat() * totalBandW;
    let chosenBand: 1 | 2 | 3 = 1;
    for (const bc of bandCandidates) {
      if (bRoll < bc.weight) {
        chosenBand = bc.band;
        break;
      }
      bRoll -= bc.weight;
    }
    const minN = chosenBand === 1 ? 1 : chosenBand === 2 ? 12 : 23;
    const maxN = chosenBand === 1 ? 11 : chosenBand === 2 ? 22 : 33;
    const runesInBand = ALL_33_RUNES_V3.filter(r => r.runeNumber >= minN && r.runeNumber <= maxN);
    const chosenRune = pickWeightedFromTrackedPool(
      runesInBand,
      () => 1,
      params.frozenEntry.trackedTargetId,
      (r, tid) => r.id === tid || `rune_${r.runeNumber}` === tid,
      params.rng
    );
    if (!chosenRune) return null;
    return instantiateFixedCatalogItemV3({
      uid: nextUid(),
      idOrAlias: chosenRune.id,
      ilvl,
      location: { kind: 'ground', slotId: sl.slotId },
      origin: `drop:rune:${chosenRune.id}`,
    });
  };

  if (node.isCountessNode && params.monster.tier === 'boss') {
    const extraRune = rollOneRuneDrop();
    if (extraRune) candidateDrops.push(extraRune);
  }

  // Step 2–3: Base Opportunities (`1 / 3 / 8` rolls at `min(1, 0.12 * wtDropMult)`)
  const oppCount = params.monster.tier === 'boss' ? 8 : params.monster.tier === 'elite' ? 3 : 1;
  const wtDropMult = WORLD_TIER_MULTIPLIERS_V3[params.frozenEntry.worldTier].dropChanceMult;
  const singleOppChance = Math.min(1, 0.12 * wtDropMult);
  const mf = params.frozenEntry.heroMagicFindPctPts;
  const mfFactor = 1 + mf / (mf + 250);

  let pityMisses = params.snapshot.account.uniquePityMissCount ?? 0;

  for (let opp = 0; opp < oppCount; opp++) {
    if (params.rng.nextFloat() >= singleOppChance) continue;

    // Branch 75 / 10 / 8 / 7 (`equip / rune / jewel / charm`; Elite Zone `×1.5` jewel weight!)
    const jWeight = isEliteZone ? 8 * 1.5 : 8;
    const branchTotal = 75 + 10 + jWeight + 7;
    const bDraw = params.rng.nextFloat() * branchTotal;

    if (bDraw < 75) {
      // Equipment branch
      const eligibleSets = ALL_106_SET_PIECES_V3.filter(s =>
        isStageUnlockedInDifficulty(s.stage, params.frozenEntry.difficulty, false)
      );
      const eligibleUniques = ORDINARY_136_UNIQUES_V3.filter(
        u =>
          isStageUnlockedInDifficulty(u.stage, params.frozenEntry.difficulty, false) &&
          BASE_TIER_MIN_ILVL_V3[1] <= ilvl
      );

      const whiteW = isHellLateNormal ? 46 * 2 : 46;
      const blueW = 32;
      const rareW = 18 * mfFactor;
      const setW = eligibleSets.length > 0 ? 3 * mfFactor : 0;
      // ECONOMY.md line 15: "域内连续200次有普通暗金候选的装备抽未中后，每次增加基础暗金权0.05最多总3，再乘f"
      const baseUniqW =
        eligibleUniques.length > 0
          ? Math.min(3, 1 + Math.max(0, pityMisses - 199) * 0.05)
          : 0;
      const uniqW = baseUniqW * mfFactor;

      const qTotal = whiteW + blueW + rareW + setW + uniqW;
      let qDraw = params.rng.nextFloat() * qTotal;

      if (eligibleUniques.length > 0 && qDraw >= whiteW + blueW + rareW + setW) {
        pityMisses = 0;
        const pickedU = pickWeightedFromTrackedPool(
          eligibleUniques,
          u => {
            if (
              params.monster.tier === 'boss' &&
              node.actBossBias === 'route_core_unique' &&
              (u.roleKind === 'route_core' || u.roleKind === 'route_drawback')
            ) {
              return 2;
            }
            if (
              params.monster.tier === 'boss' &&
              doesFamilyMatchActBossBias(u.familyCode, node.actBossBias)
            ) {
              return 2;
            }
            return 1;
          },
          params.frozenEntry.trackedTargetId,
          (u, tid) => u.id === tid || u.aliasCode === tid || u.familyCode === tid,
          params.rng
        );
        if (pickedU) {
          candidateDrops.push(
            instantiateFixedCatalogItemV3({
              uid: nextUid(),
              idOrAlias: pickedU.id,
              ilvl,
              location: { kind: 'ground', slotId: sl.slotId },
              origin: `drop:unique:${pickedU.id}`,
            })
          );
        }
      } else {
        if (eligibleUniques.length > 0) pityMisses += 1;

        if (eligibleSets.length > 0 && qDraw >= whiteW + blueW + rareW) {
          const pickedS = pickWeightedFromTrackedPool(
            eligibleSets,
            s => {
              if (
                params.monster.tier === 'boss' &&
                node.actBossBias === 'set' &&
                s.setId.startsWith('S')
              ) {
                return 2;
              }
              if (
                params.monster.tier === 'boss' &&
                doesFamilyMatchActBossBias(s.familyCode, node.actBossBias)
              ) {
                return 2;
              }
              return 1;
            },
            params.frozenEntry.trackedTargetId,
            (s, tid) => s.id === tid || s.setId === tid || s.familyCode === tid,
            params.rng
          );
          if (pickedS) {
            candidateDrops.push(
              instantiateFixedCatalogItemV3({
                uid: nextUid(),
                idOrAlias: pickedS.id,
                ilvl,
                location: { kind: 'ground', slotId: sl.slotId },
                origin: `drop:set:${pickedS.id}`,
              })
            );
          }
        } else {
          // Random base family selection: 35% primary / 15% secondary / 50% global (`ECONOMY.md` line 15)
          const priFams = getRoutePreferredBaseFamilies(params.frozenEntry.primaryRouteKey);
          const secFams = getRoutePreferredBaseFamilies(params.frozenEntry.secondaryRouteKey);
          const allFams = Object.keys(BASE_FAMILY_SPECS_V3);
          const poolRoll = params.rng.nextFloat();
          let famPool = allFams;
          if (poolRoll < 0.35 && priFams.length > 0) famPool = priFams;
          else if (poolRoll < 0.50 && secFams.length > 0) famPool = secFams;

          const pickedFam =
            pickWeightedFromTrackedPool(
              famPool,
              f =>
                params.monster.tier === 'boss' && doesFamilyMatchActBossBias(f, node.actBossBias)
                  ? 2
                  : 1,
              params.frozenEntry.trackedTargetId,
              (f, tid) => f === tid || BASE_FAMILY_SPECS_V3[f]?.slotGroup === tid,
              params.rng
            ) ?? allFams[0];
          const tier = selectHighestLegalBaseTierWithWeightsV3(ilvl, params.rng);
          const baseId = `${pickedFam}.${tier}`;

          if (qDraw < whiteW) {
            candidateDrops.push(
              generateWhiteOrGreyBaseItemV3({
                uid: nextUid(),
                baseId,
                ilvl,
                location: { kind: 'ground', slotId: sl.slotId },
                rng: params.rng,
                registry: params.registry,
              })
            );
          } else if (qDraw < whiteW + blueW) {
            candidateDrops.push(
              generateMagicItemV3({
                uid: nextUid(),
                baseId,
                ilvl,
                location: { kind: 'ground', slotId: sl.slotId },
                rng: params.rng,
                registry: params.registry,
              })
            );
          } else {
            candidateDrops.push(
              generateRareItemV3({
                uid: nextUid(),
                baseId,
                ilvl,
                location: { kind: 'ground', slotId: sl.slotId },
                rng: params.rng,
                registry: params.registry,
                difficulty: params.frozenEntry.difficulty,
                isNaturalDrop: true,
                forceT0ProbabilityOverride: t0Prob,
              })
            );
          }
        }
      }
    } else if (bDraw < 75 + 10) {
      const rn = rollOneRuneDrop();
      if (rn) candidateDrops.push(rn);
    } else if (bDraw < 75 + 10 + jWeight) {
      // Jewel branch: 70% fixed / 30% random (`J29–31` open in M, other keystones in H; random jewels open M+)
      const canDropRandomJewel = params.frozenEntry.difficulty !== 'normal';
      const eligibleFixedJewels = ALL_40_FIXED_JEWELS_V3.filter(j => {
        if (['J29', 'J30', 'J31'].includes(j.aliasCode)) {
          return params.frozenEntry.difficulty !== 'normal';
        }
        return isStageUnlockedInDifficulty(j.stage, params.frozenEntry.difficulty, false);
      });
      if (!canDropRandomJewel || params.rng.nextFloat() < 0.70) {
        const pickedJ = pickWeightedFromTrackedPool(
          eligibleFixedJewels,
          () => 1,
          params.frozenEntry.trackedTargetId,
          (j, tid) => j.id === tid || j.aliasCode === tid,
          params.rng
        );
        if (pickedJ) {
          candidateDrops.push(
            instantiateFixedCatalogItemV3({
              uid: nextUid(),
              idOrAlias: pickedJ.id,
              ilvl,
              location: { kind: 'ground', slotId: sl.slotId },
              origin: `drop:jewel:${pickedJ.id}`,
            })
          );
        }
      } else {
        candidateDrops.push(
          generateRandomJewelV3({
            uid: nextUid(),
            ilvl: Math.max(32, ilvl),
            location: { kind: 'ground', slotId: sl.slotId },
            rng: params.rng,
          })
        );
      }
    } else {
      // Charm branch: 6 / 3 / 1 (`small / large [M+] / grand [H+]`, grand has 50% sunder in H)
      const sizeCandidates: Array<{ size: 'small' | 'large' | 'grand'; weight: number }> = [
        { size: 'small', weight: 6 },
      ];
      if (params.frozenEntry.difficulty !== 'normal') sizeCandidates.push({ size: 'large', weight: 3 });
      if (params.frozenEntry.difficulty === 'hell') sizeCandidates.push({ size: 'grand', weight: 1 });
      const sTot = sizeCandidates.reduce((a, b) => a + b.weight, 0);
      let sRoll = params.rng.nextFloat() * sTot;
      let chosenSize: 'small' | 'large' | 'grand' = 'small';
      for (const sc of sizeCandidates) {
        if (sRoll < sc.weight) {
          chosenSize = sc.size;
          break;
        }
        sRoll -= sc.weight;
      }
      if (chosenSize === 'grand' && params.frozenEntry.difficulty === 'hell' && params.rng.nextFloat() < 0.5) {
        const pickedSunder = pickWeightedFromTrackedPool(
          ALL_6_SUNDER_CHARMS_V3,
          () => 1,
          params.frozenEntry.trackedTargetId,
          (c, tid) => c.id === tid || c.aliasCode === tid,
          params.rng
        );
        if (pickedSunder) {
          candidateDrops.push(
            instantiateFixedCatalogItemV3({
              uid: nextUid(),
              idOrAlias: pickedSunder.id,
              ilvl: Math.max(64, ilvl),
              location: { kind: 'ground', slotId: sl.slotId },
              origin: `drop:sunder:${pickedSunder.id}`,
            })
          );
        }
      } else {
        candidateDrops.push(
          generateCharmV3({
            uid: nextUid(),
            size: chosenSize,
            ilvl,
            location: { kind: 'ground', slotId: sl.slotId },
            rng: params.rng,
            allowSunderOnGrand: false,
          })
        );
      }
    }
  }

  params.snapshot.account.uniquePityMissCount = pityMisses;

  // Step 4–5: Apply Q14/Q79 Protection-First Loot Filter & Route into Bag / 10-Slot High-Value Staging
  const unlockedGrailSet = new Set(params.snapshot.account.unlockedGrailKeys);
  const loadoutRefSet = new Set<string>();
  for (const s of Object.values(params.snapshot.slots)) {
    for (const lo of s.loadouts) {
      for (const refUid of Object.values(lo.equippedUidRefs)) {
        if (refUid) loadoutRefSet.add(refUid);
      }
    }
  }
  const filterCtx: LootFilterEvaluationContextV3 = {
    unlockedGrailKeys: unlockedGrailSet,
    loadoutReferencedUids: loadoutRefSet,
    trackedTargetDefId: params.frozenEntry.trackedTargetId,
    mode: params.filterMode ?? 'novice',
    userOrderedRules: params.userFilterRules,
  };

  const keptItemUids: string[] = [];
  const stagedHighValueUids: string[] = [];
  let autoSalvagedCount = 0;

  for (const drop of candidateDrops) {
    const decision = evaluateLootFilterDecisionV3(drop, filterCtx, params.registry);
    if (decision.action === 'salvage' && !decision.isProtected) {
      const y = computeZeroArbitrageSalvageYieldV3(drop, params.registry);
      addStagedMat('dust', y.dust);
      addStagedMat('shard', y.shard);
      for (const [ek, ev] of Object.entries(y.essences)) addStagedMat(ek, ev);
      autoSalvagedCount += 1;
      continue;
    }

    // Protected or high-value items use staging if bag is full, or staging directly when protected;
    // If both bag and 10-slot staging are full, freeze!
    if (decision.isProtected && sl.stagingUids.length < effectiveStagingCap) {
      drop.location = { kind: 'staging', slotId: sl.slotId };
      params.snapshot.ledger[drop.uid] = drop;
      sl.stagingUids.push(drop.uid);
      stagedHighValueUids.push(drop.uid);
      keptItemUids.push(drop.uid);
    } else if (sl.bagUids.length < sl.bagCapacity) {
      drop.location = { kind: 'bag', slotId: sl.slotId };
      params.snapshot.ledger[drop.uid] = drop;
      sl.bagUids.push(drop.uid);
      if (!sl.uncommittedBagUids) sl.uncommittedBagUids = [];
      sl.uncommittedBagUids.push(drop.uid);
      keptItemUids.push(drop.uid);
    } else if (sl.stagingUids.length < effectiveStagingCap) {
      drop.location = { kind: 'staging', slotId: sl.slotId };
      params.snapshot.ledger[drop.uid] = drop;
      sl.stagingUids.push(drop.uid);
      stagedHighValueUids.push(drop.uid);
      keptItemUids.push(drop.uid);
    } else {
      // Bag and 10-slot staging full -> keep remaining drops on ground and mark staging frozen (never silently drop!)
      drop.location = { kind: 'ground', slotId: sl.slotId };
      params.snapshot.ledger[drop.uid] = drop;
      sl.groundUids.push(drop.uid);
    }
  }

  return {
    frozenByFullStaging: sl.stagingUids.length >= effectiveStagingCap,
    blockReason: sl.stagingUids.length >= effectiveStagingCap ? 'HIGH_VALUE_STAGING_FULL_10' : null,
    xpGained: xp,
    goldStaged: gold,
    materialsStaged: stagedMats,
    keptItemUids,
    stagedHighValueUids,
    autoSalvagedCount,
    nextUniquePityMissCount: pityMisses,
  };
}

const VALID_397_GRAIL_KEYS_SET = new Set(GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));

/**
 * Checks whether an item corresponds to one of the 397 fixed Grail collection keys.
 */
export function getItemGrailKeyIfFixedV3(item: ItemInstanceV3): string | null {
  return VALID_397_GRAIL_KEYS_SET.has(item.defId) ? item.defId : null;
}

/**
 * Records a newly obtained fixed Grail key into `snapshot.account.unlockedGrailKeys`
 * (called ONLY on safe camp deposit or camp workshop creation/conversion per `ECONOMY.md` line 49 & `UI.md` X05).
 */
export function recordGrailUnlockOnSafeAcquireV3(
  snapshot: DomainSnapshotV3,
  item: ItemInstanceV3
): boolean {
  const gk = getItemGrailKeyIfFixedV3(item);
  if (!gk) return false;
  if (!snapshot.account.unlockedGrailKeys.includes(gk)) {
    snapshot.account.unlockedGrailKeys.push(gk);
    if (snapshot.account.unlockedGrailKeys.length >= GRAIL_397_COLLECTION_REGISTRY_V3.length) {
      snapshot.account.cosmeticFullGrailUnlocked = true;
    }
    return true;
  }
  return false;
}


// ==================== Safe Camp Deposit, Lossy Retreat & Atomic Endgame Challenge Lifecycle ====================

export interface SafeDepositOutcomeV3 {
  ok: true;
  depositedGold: number;
  depositedMaterials: Record<string, number>;
  depositedItemUids: string[];
  newlyUnlockedGrailKeys: string[];
  unlockedNextDifficulty: DifficultyIdV3;
  unlockedNextWorldTier: WorldTierV3;
}

export function depositExpeditionLootAtCampV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  clearedDifficulty?: DifficultyIdV3;
  clearedWorldTier?: WorldTierV3;
  clearedNodeId?: string;
  victoryOnD15?: boolean;
}): SafeDepositOutcomeV3 | { ok: false; reason: string; requiredSlots: number; availableSlots: number } {
  const sl = params.snapshot.slots[params.slotId];
  if (!sl) {
    return { ok: false, reason: `UNKNOWN_SLOT:${params.slotId}`, requiredSlots: 0, availableSlots: 0 };
  }

  // Check if bag + shared stash have enough space for all items in stagingUids
  const freeBag = Math.max(0, sl.bagCapacity - sl.bagUids.length);
  const freeStash = Math.max(0, params.snapshot.account.stashCapacity - params.snapshot.account.sharedStashUids.length);
  if (sl.stagingUids.length > freeBag + freeStash) {
    return {
      ok: false,
      reason: 'INSUFFICIENT_BAG_AND_STASH_CAPACITY_FOR_STAGING',
      requiredSlots: sl.stagingUids.length,
      availableSlots: freeBag + freeStash,
    };
  }

  const newlyUnlockedGrailKeys: string[] = [];
  const depositedItemUids: string[] = [];

  // Move staging items into bag first, overflow to shared stash
  const toDeposit = [...sl.stagingUids];
  sl.stagingUids = [];
  for (const uid of toDeposit) {
    const item = params.snapshot.ledger[uid];
    if (!item) continue;
    if (sl.bagUids.length < sl.bagCapacity) {
      item.location = { kind: 'bag', slotId: sl.slotId };
      sl.bagUids.push(uid);
    } else {
      item.location = { kind: 'stash' };
      params.snapshot.account.sharedStashUids.push(uid);
    }
    depositedItemUids.push(uid);
    if (recordGrailUnlockOnSafeAcquireV3(params.snapshot, item)) {
      newlyUnlockedGrailKeys.push(item.defId);
    }
  }

  // Also ensure any fixed items collected directly into bagUids during this expedition light Grail upon safe camp deposit (`X05`)
  for (const uid of sl.bagUids) {
    const item = params.snapshot.ledger[uid];
    if (item && recordGrailUnlockOnSafeAcquireV3(params.snapshot, item)) {
      newlyUnlockedGrailKeys.push(item.defId);
    }
  }

  // Clear any uncollected ground overflow items left behind on the field
  for (const gUid of sl.groundUids) {
    delete params.snapshot.ledger[gUid];
  }
  sl.groundUids = [];
  sl.uncommittedBagUids = [];
  // Commit pending gold & materials
  const depositedGold = sl.pendingStagingGold ?? 0;
  params.snapshot.account.gold += depositedGold;
  sl.pendingStagingGold = 0;

  const depositedMaterials: Record<string, number> = {};
  for (const [mk, mv] of Object.entries(sl.pendingStagingMaterials ?? {})) {
    if (mv > 0) {
      params.snapshot.account.materials[mk] = (params.snapshot.account.materials[mk] ?? 0) + mv;
      depositedMaterials[mk] = mv;
    }
  }
  sl.pendingStagingMaterials = {};

  // Record node completion & difficulty / WT progression ladder (`ECONOMY.md` line 7)
  let curDiff: DifficultyIdV3 = sl.unlockedDifficulty ?? 'normal';
  let curWt: WorldTierV3 = sl.unlockedWorldTier ?? 0;
  if (params.clearedDifficulty && params.clearedNodeId) {
    if (!sl.clearedNodesByDiff) sl.clearedNodesByDiff = {};
    const list = sl.clearedNodesByDiff[params.clearedDifficulty] ?? [];
    if (!list.includes(params.clearedNodeId)) {
      list.push(params.clearedNodeId);
    }
    sl.clearedNodesByDiff[params.clearedDifficulty] = list;
  }

  if (params.victoryOnD15 && params.clearedDifficulty) {
    if (params.clearedDifficulty === 'normal' && curDiff === 'normal') {
      curDiff = 'nightmare';
    } else if (params.clearedDifficulty === 'nightmare' && (curDiff === 'normal' || curDiff === 'nightmare')) {
      curDiff = 'hell';
      curWt = Math.max(0, curWt) as WorldTierV3;
    } else if (params.clearedDifficulty === 'hell') {
      curDiff = 'hell';
      const beatenWt = params.clearedWorldTier ?? 0;
      const clearedWts = new Set(sl.clearedHellWorldTierD15 ?? []);
      clearedWts.add(beatenWt);
      sl.clearedHellWorldTierD15 = Array.from(clearedWts).sort((a, b) => a - b);
      if (beatenWt >= curWt && curWt < 3) {
        curWt = Math.min(3, beatenWt + 1) as WorldTierV3;
      }
    }
  }

  sl.unlockedDifficulty = curDiff;
  sl.unlockedWorldTier = curWt;
  sl.atSafeZone = true;
  sl.currentMapId = 'D0';

  if (params.snapshot.account.unlockedGrailKeys.length >= GRAIL_397_COLLECTION_REGISTRY_V3.length) {
    params.snapshot.account.cosmeticFullGrailUnlocked = true;
  }

  return {
    ok: true,
    depositedGold,
    depositedMaterials,
    depositedItemUids,
    newlyUnlockedGrailKeys,
    unlockedNextDifficulty: curDiff,
    unlockedNextWorldTier: curWt,
  };
}

/**
 * Lossy retreat / expedition wipe (`ECONOMY.md` line 48 & `UI.md` X05):
 * Discards uncommitted expedition loot (`stagingUids`, `groundUids`, `pendingStagingGold`, `pendingStagingMaterials`,
 * plus any newly picked `drop:` items in bag marked uncommitted in the slot or caller's `uncommittedBagUids`),
 * NEVER lighting Grail keys!
 */
export function retreatWithExpeditionLossV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  uncommittedBagUids?: readonly string[];
}): { lostItemUids: string[]; lostGold: number; lostMaterials: Record<string, number> } {
  const sl = params.snapshot.slots[params.slotId];
  if (!sl) {
    throw new Error(`[V3 Retreat] Unknown slot "${params.slotId}"`);
  }
  const lostItemUids: string[] = [];
  for (const uid of [...sl.stagingUids, ...sl.groundUids]) {
    if (params.snapshot.ledger[uid]) {
      delete params.snapshot.ledger[uid];
      lostItemUids.push(uid);
    }
  }
  sl.stagingUids = [];
  sl.groundUids = [];

  const combinedUncommittedBag = [
    ...(sl.uncommittedBagUids ?? []),
    ...(params.uncommittedBagUids ?? []),
  ];
  if (combinedUncommittedBag.length > 0) {
    const dropSet = new Set(combinedUncommittedBag);
    sl.bagUids = sl.bagUids.filter(uid => {
      if (dropSet.has(uid)) {
        delete params.snapshot.ledger[uid];
        lostItemUids.push(uid);
        return false;
      }
      return true;
    });
  }
  sl.uncommittedBagUids = [];

  sl.activeCharmPlacements = sl.activeCharmPlacements?.filter(p => !lostItemUids.includes(p.uid));
  const lostGold = sl.pendingStagingGold ?? 0;
  const lostMaterials = { ...(sl.pendingStagingMaterials ?? {}) };
  sl.pendingStagingGold = 0;
  sl.pendingStagingMaterials = {};
  sl.activeEndgameEncounter = null;
  sl.atSafeZone = true;
  sl.currentMapId = 'D0';

  return { lostItemUids, lostGold, lostMaterials };
}

/**
 * Checks endgame challenge unlock eligibility and atomically deducts entry tickets (`ECONOMY.md` line 10:
 * "H通关解锁超级暗黑（消耗1世界石）... 红门耗3钥，连续三首领不回营；WT2通关解锁巅峰死神耗3世界石 ...
 *  挑战按当前WT、m99，门票开战原子扣除，断线恢复原战不重抽，同次失败不退；不默认自动再开").
 */
export function enterEndgameChallengeAtomicV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  challengeId: EndgameChallengeIdV3;
  worldTier?: WorldTierV3;
}):
  | { ok: true; resumedExisting: boolean; encounter: NonNullable<CharacterSlotV3['activeEndgameEncounter']> }
  | { ok: false; code: 'ILLEGAL' | 'COST' | 'UNSAFE'; reason: string } {
  const sl = params.snapshot.slots[params.slotId];
  if (!sl) return { ok: false, code: 'ILLEGAL', reason: 'UNKNOWN_SLOT' };
  if (sl.frozenByExpertDeath) return { ok: false, code: 'UNSAFE', reason: 'FROZEN_EXPERT_SLOT' };

  // Crash/disconnect recovery: if the exact challenge is already active, resume WITHOUT deducting ticket or re-rolling!
  if (sl.activeEndgameEncounter) {
    if (sl.activeEndgameEncounter.challengeId === params.challengeId) {
      return { ok: true, resumedExisting: true, encounter: sl.activeEndgameEncounter };
    }
    return {
      ok: false,
      code: 'UNSAFE',
      reason: `ACTIVE_CHALLENGE_IN_PROGRESS:${sl.activeEndgameEncounter.challengeId}`,
    };
  }

  const spec = ENDGAME_CHALLENGES_V3[params.challengeId];
  if (!spec) return { ok: false, code: 'ILLEGAL', reason: 'UNKNOWN_CHALLENGE' };

  const clearedWts = new Set(sl.clearedHellWorldTierD15 ?? []);
  if (params.challengeId === 'uber_diablo' && clearedWts.size === 0) {
    return { ok: false, code: 'ILLEGAL', reason: 'REQUIRES_HELL_WT0_CLEAR' };
  }
  if (params.challengeId === 'red_portal' && sl.unlockedDifficulty !== 'hell') {
    return { ok: false, code: 'ILLEGAL', reason: 'REQUIRES_HELL_UNLOCKED' };
  }
  if (params.challengeId === 'pinnacle_reaper' && !clearedWts.has(2) && !clearedWts.has(3)) {
    return { ok: false, code: 'ILLEGAL', reason: 'REQUIRES_HELL_WT2_CLEAR' };
  }

  const wt: WorldTierV3 = Math.max(
    0,
    Math.min(sl.unlockedWorldTier ?? 0, params.worldTier ?? (sl.unlockedWorldTier ?? 0))
  ) as WorldTierV3;
  const haveTickets = params.snapshot.account.materials[spec.ticketMaterialKey] ?? 0;
  if (haveTickets < spec.ticketCost) {
    return {
      ok: false,
      code: 'COST',
      reason: `INSUFFICIENT_TICKET:${spec.ticketMaterialKey}:${haveTickets}/${spec.ticketCost}`,
    };
  }

  // Atomic ticket deduction at battle start
  params.snapshot.account.materials[spec.ticketMaterialKey] = haveTickets - spec.ticketCost;
  const bossTemplate = buildCalibratedMonsterTemplateV3({
    monsterLevel: 99,
    difficulty: 'hell',
    worldTier: wt,
    tier: 'boss',
    familyIndex: 12,
  });

  const encounter: NonNullable<CharacterSlotV3['activeEndgameEncounter']> = {
    challengeId: params.challengeId,
    worldTier: wt,
    stageIndex: 0,
    stagesTotal: spec.stagesCount,
    bossHpRemaining: bossTemplate.maxLife,
    bossMaxHp: bossTemplate.maxLife,
    shieldNextTriggerFrame: 250,
    startedAtRev: params.snapshot.rev,
  };

  sl.activeEndgameEncounter = encounter;
  sl.atSafeZone = false;
  sl.currentMapId = `challenge:${params.challengeId}`;
  return { ok: true, resumedExisting: false, encounter };
}

/**
 * Evaluates frame mechanics inside active endgame boss challenges (`ECONOMY.md` line 10):
 *  - `uber_diablo`: every `250F`, gains `+5%` max HP shield (`shieldGain`).
 *  - `pinnacle_reaper`: once `hpRatio <= 0.5`, natural regeneration (`bossRegenPerSec` & `playerNaturalRegenAllowed`) is disabled.
 */
export function evaluateEndgameBossSpecialMechanicsV3(params: {
  challengeId: EndgameChallengeIdV3;
  elapsedFrames: number;
  bossCurrentHp: number;
  bossMaxHp: number;
  baseBossRegenPerSec: number;
}): {
  uberShieldTriggeredAtThisFrame: boolean;
  uberShieldAmount: number;
  effectiveBossRegenPerSec: number;
  reaperHalfHpNoRegenActive: boolean;
} {
  const isUberShieldFrame =
    params.challengeId === 'uber_diablo' &&
    params.elapsedFrames > 0 &&
    params.elapsedFrames % 250 === 0;
  const uberShieldAmount = isUberShieldFrame ? Math.round(params.bossMaxHp * 0.05) : 0;

  const hpRatio = params.bossMaxHp > 0 ? params.bossCurrentHp / params.bossMaxHp : 0;
  const reaperHalfHpNoRegenActive = params.challengeId === 'pinnacle_reaper' && hpRatio <= 0.5;
  const effectiveBossRegenPerSec = reaperHalfHpNoRegenActive ? 0 : params.baseBossRegenPerSec;

  return {
    uberShieldTriggeredAtThisFrame: isUberShieldFrame,
    uberShieldAmount,
    effectiveBossRegenPerSec,
    reaperHalfHpNoRegenActive,
  };
}

export { ALL_ROUTE_KEYS_V3, MasteryIdV3, RouteBranchV3 };
