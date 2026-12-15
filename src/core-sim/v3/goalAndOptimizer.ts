/**
 * PerpetualDusk V3 · S6 Build Goal Recognition, Multi-Piece Candidate Search,
 * 3-Seed Finite Combat Simulator (`11/23/47`) & Auto-Equip Anti-Jitter Gate
 * (`src/core-sim/v3/goalAndOptimizer.ts`)
 *
 * Implements `docs/v3/AUTOMATION.md` §意图与候选 & `docs/v3/BUILD_V3_AUTOMATION.md` §配装决策 (`Q84–Q91, Q100`):
 *  - `Goal{route,node,requiredActions,weaponFamilies,requiredEffects,conversionMin[6],resistMin[6],reserve,hpFloor,objective,lockedUIDs}`
 *  - Auto-recognition order: legal action -> active full-replacement -> current route/node -> dominant output element
 *    (ties preserve current; empty falls back to route default; manual selection never overwritten).
 *  - 16 built-in route goals + 40 archetype build intents (`BUILDS.md` `01–40`, by mechanics/tags/conversion, zero item UID binding).
 *  - Final-loadout hard-constraint evaluation (never rejecting intermediate transitional states piece-by-piece!):
 *      * Rejects cross-domain, dead/frozen hero, moving locked UIDs, cross-slot occupied UIDs, unsocketing,
 *        illegal weapon holding, unmet acyclic requirements, >1 full replacement, >2 keystones, or breaking ANY
 *        already-satisfied hard constraint (e.g. removing 100% cold bow -> `[ED Rare Bow + 60% Cold Quiver + 40% Cold Gloves]`
 *        passes at 100% cold conversion and enters simulation, while omitting gloves leaves 60% and is hard-rejected!).
 *      * When hard target is not yet fully reached, allows progressive candidates where no deficit worsens and >=1 improves.
 *  - Candidate enumeration & deduplication: single-piece, 2H/main+off-hand pairs, 2–3 complementary combos, set bundles
 *    & RoRG (`u.U49`) branch; full recompilation; deterministic ranking `(unmetCount, deficitSum, panelGain, movedCount, uidLex)`;
 *    standard Top-8 + baseline; deep search Top-128 partial states (unfilled slots kept as current gear) -> Top-32 final,
 *    checking cancellation & `rev` every 100 candidates.
 *  - 3-Seed (`11, 23, 47`) finite combat simulation (`60s` mob wave + `120s` boss) across all 10 objectives.
 *  - Auto-equip anti-jitter gate (`<=20%` resource idle, `0` death increase, `2` consecutive evals `>=5%` gain,
 *    `>=300s` cooldown, authorized, safe, zero cost) & atomic revision-verified equipment swap.
 *
 * Zero-DOM pure TypeScript module.
 */

import { inspectSpeedBreakpointV3 } from './breakpoints';
import {
  createEnemyCombatUnitV3,
  createRouteCombatSimulationV3,
  stepCombatSimulationV3,
} from './combatLoop';
import { convertDamageVector6V3, sumVec6, zeroVec6 } from './combatMath';
import {
  compileCharacterSnapshotV3,
  type CompiledCharacterSheetV3,
  verifyAcyclicEquipmentRequirementsV3,
} from './compiler';
import { compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import { ALL_34_MIS_V3 } from './itemCatalog';
import { validateComprehensiveSlotLoadoutV3 } from './itemFactoryV3';
import {
  ALL_ROUTE_KEYS_V3,
  BASE_FAMILY_SPECS_V3,
  getRouteKitV3,
  type RouteKeyV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import {
  buildCalibratedMonsterTemplateV3,
  calcKillExperienceAndGoldV3,
  calcMapMonsterLevelV3,
  type DifficultyIdV3,
  MAP_NODE_BY_ID_V3,
  type WorldTierV3,
} from './progressionAndLoot';
import { IsolatedRngBankV3 } from './rng';
import { deepCloneV3, signDomainSnapshotV3, validateDomainSnapshotV3 } from './saveProtocol';
import {
  type AutoEquipExecutionTierV3,
  type AutomationObjectiveV3,
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  type ElementV3,
  type EquipSlotV3,
  type IntentFailureV3,
  isIntentFailureV3,
  type ItemInstanceV3,
  type MasteryIdV3,
  type MutexNodeChoiceV3,
  type RouteBranchV3,
  type SerializedBuildGoalV3,
  V3_FRAMES_PER_SECOND,
  type Vec6,
} from './types';
import type { IV3DomainStoragePort } from './intentEngine';

// ==================== 1. Constants & Goal Types ====================

export const OPTIMIZER_FIXED_SEEDS_V3 = [11, 23, 47] as const;
export const OPTIMIZER_MOB_SIM_SECONDS_V3 = 60 as const;
export const OPTIMIZER_BOSS_SIM_SECONDS_V3 = 120 as const;
export const STANDARD_CANDIDATE_LIMIT_V3 = 8 as const;
export const DEEP_SEARCH_PARTIAL_BEAM_V3 = 128 as const;
export const DEEP_SEARCH_FINAL_LIMIT_V3 = 32 as const;
export const DEEP_SEARCH_CANCEL_CHECK_INTERVAL_V3 = 100 as const;
export const AUTO_EQUIP_MIN_GAIN_RATIO_V3 = 0.05 as const; // >= 5%
export const AUTO_EQUIP_COOLDOWN_SECONDS_V3 = 300 as const; // >= 300s
export const AUTO_EQUIP_MAX_IDLE_RATIO_V3 = 0.20 as const; // <= 20%

export const DEFAULT_RESIST_FLOOR_BY_DIFF_V3: Readonly<Record<DifficultyIdV3, number>> = {
  normal: 0,
  nightmare: 20,
  hell: 40,
};

export const CORE_PLAYER_EQUIP_SLOTS_V3: readonly EquipSlotV3[] = [
  'main_hand',
  'off_hand',
  'helm',
  'armor',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring_1',
  'ring_2',
] as const;

export function buildDefaultResistMinVec6V3(difficulty: DifficultyIdV3): Vec6 {
  const f = DEFAULT_RESIST_FLOOR_BY_DIFF_V3[difficulty];
  // [phys, fire, cold, light, poison, magic]: elemental 4 resistances enforced at difficulty floor
  return [0, f, f, f, f, 0];
}

/**
 * Normalizes conversion values: accepts either ratio `0..1` or pctPts `1.01..100` and outputs ratio `0..1`.
 */
export function normalizeConversionTargetVec6V3(input: Vec6): Vec6 {
  const out = zeroVec6();
  for (let i = 0; i < 6; i++) {
    const v = Math.max(0, input[i] || 0);
    out[i] = v > 1.000001 ? Math.min(1, v / 100) : Math.min(1, v);
  }
  return out;
}

// ==================== 2. Built-In 16 Route Goals & 40 Archetype Intents (`BUILDS.md`) ====================

export function buildDefaultRouteGoalV3(params: {
  primaryMastery: MasteryIdV3;
  routeBranch: RouteBranchV3;
  mutexNode?: MutexNodeChoiceV3;
  difficulty?: DifficultyIdV3;
  objective?: AutomationObjectiveV3;
  lockedUIDs?: readonly string[];
}): SerializedBuildGoalV3 {
  const kit = getRouteKitV3(params.primaryMastery, params.routeBranch);
  const diff = params.difficulty ?? 'normal';
  const node = params.mutexNode ?? 'none';
  const routeCode = `${params.primaryMastery}.${params.routeBranch}`;

  // Low-life sacrifice archetype (`zealot_penitent.B` right node `4BR`) uses custom low-life floor
  const isLowLifeSacrifice =
    params.primaryMastery === 'zealot_penitent' && params.routeBranch === 'B' && node === 'R';

  return {
    route: routeCode,
    node,
    requiredActions: [`${routeCode}.P`, `${routeCode}.Q`],
    weaponFamilies: [...kit.weaponRule.allowedMainHandFamilies],
    requiredEffects: kit.weaponRule.requiresShield ? ['shield_equipped'] : [],
    conversionMin: zeroVec6(),
    resistMin: buildDefaultResistMinVec6V3(diff),
    reserve: 0.10,
    hpFloor: isLowLifeSacrifice ? 0.15 : 0.25,
    objective: params.objective ?? 'balanced',
    lockedUIDs: [...(params.lockedUIDs ?? [])],
    isManualOverride: false,
  };
}

export interface ArchetypeIntentTemplate40V3 {
  archetypeId: string;
  titleZh: string;
  route: RouteKeyV3;
  node: MutexNodeChoiceV3;
  focusSummary: string;
  goal: SerializedBuildGoalV3;
}

export const ARCHETYPE_40_GOAL_TEMPLATES_V3: readonly ArchetypeIntentTemplate40V3[] = (() => {
  const rows: Array<{
    id: string;
    title: string;
    pri: MasteryIdV3;
    br: RouteBranchV3;
    node: MutexNodeChoiceV3;
    focus: string;
    conv?: Partial<Record<ElementV3, number>>;
    reqEffects?: string[];
    hpFloor?: number;
    reserve?: number;
    obj?: AutomationObjectiveV3;
  }> = [
    { id: '01', title: '物理多重弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: 'ED、穿刺', reqEffects: ['pierce_chance'] },
    { id: '02', title: '精准重弓', pri: 'valkyrie_ranger', br: 'A', node: 'R', focus: '单发暴击', reqEffects: ['crit_chance'], obj: 'boss' },
    { id: '03', title: '冰冷转伤弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '100%物转冰与冻结碎裂', conv: { phys: 1.0 }, reqEffects: ['authorize_shatter'] },
    { id: '04', title: '火焰爆炸弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '物转火与范围爆炸', conv: { phys: 0.6 }, obj: 'clear' },
    { id: '05', title: '雷霆点伤弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '低物伤高速电点伤', reqEffects: ['flat_attack_light', 'ias'] },
    { id: '06', title: '剧毒弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '100%物转毒多层持续', conv: { phys: 1.0 } },
    { id: '07', title: '三元素弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '火冰电三系点伤与抗性', reqEffects: ['flat_attack_fire', 'flat_attack_cold', 'flat_attack_light'] },
    { id: '08', title: '法术触发弓', pri: 'valkyrie_ranger', br: 'A', node: 'L', focus: '命中触发落雷法术', reqEffects: ['trigger_on_hit'] },
    { id: '09', title: '闪电标枪', pri: 'valkyrie_ranger', br: 'B', node: 'L', focus: '物转电与分裂连锁', conv: { phys: 0.6 }, obj: 'clear' },
    { id: '10', title: '双持手弩', pri: 'valkyrie_ranger', br: 'A', node: 'R', focus: '双持手弩轮流触发', reqEffects: ['dual_wield_crossbow'] },
    { id: '11', title: '纯电连锁法', pri: 'storm_sorcery', br: 'A', node: 'R', focus: 'FCR断点与感电穿透', reqEffects: ['fcr', 'pierce_light'] },
    { id: '12', title: '纯冰冻结法', pri: 'storm_sorcery', br: 'B', node: 'R', focus: '冰极性与冻结碎裂', reqEffects: ['authorize_shatter'] },
    { id: '13', title: '重型点燃火法', pri: 'storm_sorcery', br: 'B', node: 'R', focus: '火极性与最强点燃', reqEffects: ['ignite_chance'], obj: 'boss' },
    { id: '14', title: '冰火反应法', pri: 'storm_sorcery', br: 'B', node: 'L', focus: '冰火交替与热冲击反应', reqEffects: ['authorize_thermal_shock'] },
    { id: '15', title: '法力护盾法', pri: 'storm_sorcery', br: 'A', node: 'L', focus: '法力护盾分摊承伤', reqEffects: ['mana_shield_enable'], reserve: 0.25, obj: 'safety' },
    { id: '16', title: '稳态超频', pri: 'horadric_arcanist', br: 'A', node: 'L', focus: '50-57稳态炉温减帧', reqEffects: ['fcr'] },
    { id: '17', title: '高频星轨', pri: 'horadric_arcanist', br: 'A', node: 'R', focus: '高速获取与泄热循环', reqEffects: ['fcr', 'heat_gain'] },
    { id: '18', title: '奇点核爆', pri: 'horadric_arcanist', br: 'B', node: 'R', focus: '满炉温资源倾泻', obj: 'boss' },
    { id: '19', title: '骷髅军团', pri: 'necrotic_artifice', br: 'A', node: 'L', focus: '召唤容量与数量', reqEffects: ['summon_cap'] },
    { id: '20', title: '单体巨型魔像', pri: 'necrotic_artifice', br: 'A', node: 'R', focus: '精锐单魔像高质量', obj: 'boss' },
    { id: '21', title: '元素召唤', pri: 'necrotic_artifice', br: 'A', node: 'L', focus: '召唤物独立物转冰', reqEffects: ['summon_convert_phys_to_cold'] },
    { id: '22', title: '瘟疫传播', pri: 'necrotic_artifice', br: 'B', node: 'L', focus: '中毒叠层与邻敌传播', obj: 'clear' },
    { id: '23', title: '尸爆引擎', pri: 'necrotic_artifice', br: 'B', node: 'R', focus: '高频造尸与首领尸爆', obj: 'boss' },
    { id: '24', title: '自然风暴', pri: 'primal_druid', br: 'A', node: 'L', focus: '持续风暴场与场周期', reqEffects: ['field_duration'] },
    { id: '25', title: '火山灼烧', pri: 'primal_druid', br: 'A', node: 'R', focus: '火山周期点燃与到期爆燃', obj: 'boss' },
    { id: '26', title: '高速狼人', pri: 'primal_druid', br: 'B', node: 'L', focus: '高频攻速与3层流血', reqEffects: ['ias', 'bleed_chance'] },
    { id: '27', title: '重甲巨熊', pri: 'primal_druid', br: 'B', node: 'R', focus: '高护甲生命转重击', reqEffects: ['armor'], obj: 'safety' },
    { id: '28', title: '雷霆兽群', pri: 'primal_druid', br: 'B', node: 'L', focus: '变形与狼群雷电协同' },
    { id: '29', title: '双持物理旋风', pri: 'zealot_penitent', br: 'A', node: 'L', focus: '双持轮流多段怒气', reqEffects: ['ias'] },
    { id: '30', title: '冰冷旋风', pri: 'zealot_penitent', br: 'A', node: 'L', focus: '100%物转冰仍享攻击吸血', conv: { phys: 1.0 }, reqEffects: ['attack_leech'] },
    { id: '31', title: '剧毒双持', pri: 'zealot_penitent', br: 'A', node: 'R', focus: '100%物转毒双持叠层', conv: { phys: 1.0 } },
    { id: '32', title: '低血舍身', pri: 'zealot_penitent', br: 'B', node: 'R', focus: '低血燃血转护盾', hpFloor: 0.15, obj: 'challenge' },
    { id: '33', title: '双手雷霆重击', pri: 'zealot_penitent', br: 'B', node: 'L', focus: '1.5倍点伤效用转电', reqEffects: ['flat_attack_light'] },
    { id: '34', title: '神圣祝锤', pri: 'holy_crusader', br: 'A', node: 'L', focus: '螺旋祝锤持续投射与召回', obj: 'clear' },
    { id: '35', title: '元素祝锤', pri: 'holy_crusader', br: 'A', node: 'R', focus: '魔转火法术转伤', conv: { magic: 0.8 } },
    { id: '36', title: 'RATA盾击', pri: 'holy_crusader', br: 'B', node: 'R', focus: '持盾格挡护甲转攻', reqEffects: ['shield_equipped', 'armor'] },
    { id: '37', title: '纯反伤', pri: 'holy_crusader', br: 'B', node: 'R', focus: '被动物理反伤与高生存', reqEffects: ['shield_equipped', 'reflect_phys'], obj: 'safety' },
    { id: '38', title: '机关陷阱', pri: 'shadow_assassin', br: 'A', node: 'L', focus: '4塔上限与部署双时钟', reqEffects: ['deploy_speed'] },
    { id: '39', title: '凤凰聚气', pri: 'shadow_assassin', br: 'B', node: 'R', focus: '聚气球保留与终结爆发', reqEffects: ['charge_retention'] },
    { id: '40', title: '佣兵主输出', pri: 'holy_crusader', br: 'A', node: 'R', focus: '光环辅助与佣兵独立主力', reqEffects: ['dmg_mercenary'], obj: 'safety' },
  ];

  return rows.map(r => {
    const base = buildDefaultRouteGoalV3({
      primaryMastery: r.pri,
      routeBranch: r.br,
      mutexNode: r.node,
      difficulty: 'hell',
      objective: r.obj ?? 'balanced',
    });
    const convVec = zeroVec6();
    if (r.conv) {
      for (const [el, ratio] of Object.entries(r.conv)) {
        convVec[ELEMENT_INDEX_V3[el as ElementV3]] = ratio ?? 0;
      }
    }
    return {
      archetypeId: r.id,
      titleZh: `${r.id} ${r.title}`,
      route: `${r.pri}.${r.br}` as RouteKeyV3,
      node: r.node,
      focusSummary: r.focus,
      goal: {
        ...base,
        conversionMin: convVec,
        requiredEffects: [...new Set([...base.requiredEffects, ...(r.reqEffects ?? [])])],
        hpFloor: r.hpFloor ?? base.hpFloor,
        reserve: r.reserve ?? base.reserve,
      },
    };
  });
})();

// ==================== 3. Automatic Goal Recognition & Gap Diagnostics (`Q84–Q86`) ====================

export interface GoalDiagnosticReportV3 {
  recognizedGoal: SerializedBuildGoalV3;
  recognitionSource: 'manual_override' | 'active_replacement' | 'route_and_node' | 'dominant_element' | 'route_default';
  actualConversionByRawRow: Record<ElementV3, number>;
  conversionDeficits: Array<{
    fromElement: ElementV3;
    actualRatio: number;
    targetRatio: number;
    deficitRatio: number;
    suggestedFixZh: string;
  }>;
  resistDeficits: Array<{
    element: ElementV3;
    actualPctPts: number;
    targetPctPts: number;
    deficitPctPts: number;
    suggestedFixZh: string;
  }>;
  missingRequiredEffects: string[];
  nextSpeedBreakpointHint: {
    driver: 'ias' | 'fcr' | 'deploy';
    currentFrames: number;
    deltaPctPtsToNext: number | null;
  };
  pivotOpportunities: Array<{
    itemUid: string;
    defId: string;
    suggestedRoute: string;
    hintZh: string;
  }>;
}

/**
 * Computes actual gear + sub-mastery conversion coverage for each raw element row `[phys, fire, cold, light, poison, magic]`.
 * Note per AUTOMATION.md line 7: "`conversionMin[6]` 转换指指定原始行的目标比例，不是战报实伤占比".
 */
export function computeRawRowConversionRatiosV3(compiled: CompiledCharacterSheetV3): Vec6 {
  const out = zeroVec6();
  const activeRouteKey = `${compiled.primaryMastery}.${compiled.routeBranch}`;
  const gearConv = compiled.effects
    .filter(
      e =>
        e.op === 'convert' &&
        e.fromElement &&
        e.toElement &&
        e.normalizedValue > 0 &&
        (e.scope === 'self' || e.scope === 'local_weapon' || e.scope === 'aura_team') &&
        !(e.scope === 'local_weapon' && e.originHand === 'off') &&
        (e.condition.kind === 'always' ||
          (e.condition.kind === 'route_is' && e.condition.routeKey === activeRouteKey))
    )
    .map(e => ({
      effectId: e.id,
      sourceId: e.sourceId,
      from: e.fromElement!,
      to: e.toElement!,
      ratio: e.normalizedValue,
    }));
  for (let srcIdx = 0; srcIdx < 6; srcIdx++) {
    const unitRaw = zeroVec6();
    unitRaw[srcIdx] = 100;
    const convRes = convertDamageVector6V3(unitRaw, gearConv, {
      enabledForActor: true,
      authorized: compiled.secondaryPool.secondaryElement !== null,
      targetElement: compiled.secondaryPool.secondaryElement,
      secondaryHardPoints: compiled.secondaryPool.totalHardH,
    });
    // Fraction of original 100 in `srcIdx` that left `srcIdx` into non-source converted element(s)
    const remainingInSrc = convRes.converted[srcIdx];
    out[srcIdx] = Math.max(0, Math.min(1, (100 - remainingInSrc) / 100));
  }
  return out;
}

/**
 * Recognizes active `SerializedBuildGoalV3` without overwriting an explicit manual goal (`玩家选定后不覆盖`, `Q84`):
 * Order: `动作合法 → 已激活替换 → 当前路线节点 → 主输出构成；并列保留当前，空数据用路线默认`.
 */
export function recognizeOrResolveBuildGoalV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  currentGoal?: SerializedBuildGoalV3 | null;
}): GoalDiagnosticReportV3 {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) {
    throw new Error(`[V3 Optimizer] Missing slot "${params.slotId}"`);
  }
  const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
  const compiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
  const rawConvRatios = computeRawRowConversionRatiosV3(compiled);
  const existing = params.currentGoal ?? slot.activeGoalConfig ?? null;

  let goal: SerializedBuildGoalV3;
  let recognitionSource: GoalDiagnosticReportV3['recognitionSource'] = 'route_default';

  if (existing && existing.isManualOverride) {
    goal = {
      ...deepCloneV3(existing),
      conversionMin: normalizeConversionTargetVec6V3(existing.conversionMin),
    };
    recognitionSource = 'manual_override';
  } else {
    const baseGoal = buildDefaultRouteGoalV3({
      primaryMastery: slot.primaryMastery,
      routeBranch: slot.routeBranch,
      mutexNode: slot.mutexNode,
      difficulty: diff,
      objective: existing?.objective ?? 'balanced',
      lockedUIDs: existing?.lockedUIDs ?? [],
    });

    // 1. Check active `replace_action_form` on equipped gear
    const activeReplace = compiled.effects.find(e => e.op === 'replace' || e.key === 'replace_action_form');
    if (activeReplace) {
      recognitionSource = 'active_replacement';
      baseGoal.requiredEffects = [...new Set([...baseGoal.requiredEffects, activeReplace.key])];
    } else if (slot.mutexNode !== 'none') {
      recognitionSource = 'route_and_node';
    }

    // Check dominant conversion (>0.5 raw phys or magic conversion)
    if (rawConvRatios[0] >= 0.5) {
      baseGoal.conversionMin[0] = rawConvRatios[0] >= 0.99 ? 1.0 : Math.round(rawConvRatios[0] * 100) / 100;
      if (recognitionSource === 'route_default') recognitionSource = 'dominant_element';
    } else if (rawConvRatios[5] >= 0.5) {
      baseGoal.conversionMin[5] = rawConvRatios[5] >= 0.99 ? 1.0 : Math.round(rawConvRatios[5] * 100) / 100;
      if (recognitionSource === 'route_default') recognitionSource = 'dominant_element';
    }

    goal = baseGoal;
  }

  const actualConvMap: Record<ElementV3, number> = {
    phys: rawConvRatios[0],
    fire: rawConvRatios[1],
    cold: rawConvRatios[2],
    light: rawConvRatios[3],
    poison: rawConvRatios[4],
    magic: rawConvRatios[5],
  };

  const conversionDeficits: GoalDiagnosticReportV3['conversionDeficits'] = [];
  for (let i = 0; i < 6; i++) {
    const el = ELEMENT_ORDER_V3[i];
    const targetR = goal.conversionMin[i];
    const actualR = rawConvRatios[i];
    if (targetR > actualR + 1e-6) {
      const defR = Math.round((targetR - actualR) * 10000) / 10000;
      conversionDeficits.push({
        fromElement: el,
        actualRatio: actualR,
        targetRatio: targetR,
        deficitRatio: defR,
        suggestedFixZh: `缺少 ${(defR * 100).toFixed(0)}% ${el}转换：可通过噩梦手工元素手套（40%）、符语 N03–N06（60%）或转伤宝珠 J19–J22（40%）补齐。`,
      });
    }
  }

  const resistDeficits: GoalDiagnosticReportV3['resistDeficits'] = [];
  for (let i = 1; i <= 4; i++) {
    const el = ELEMENT_ORDER_V3[i];
    const targetRes = goal.resistMin[i];
    const actualRes = compiled.playerCaps.resistancesPctPts[el];
    if (targetRes > actualRes + 1e-6) {
      const defPts = Math.round((targetRes - actualRes) * 100) / 100;
      resistDeficits.push({
        element: el,
        actualPctPts: actualRes,
        targetPctPts: targetRes,
        deficitPctPts: defPts,
        suggestedFixZh: `${el}抗性距底线差 ${defPts} 点（当前 ${actualRes}% / 目标 ${targetRes}%）：可通过护身符、工坊空位补抗或盾牌镶嵌补足。`,
      });
    }
  }

  const presentEffectKeys = new Set<string>(compiled.effects.map(e => e.key));
  if (compiled.hasShieldEquipped) presentEffectKeys.add('shield_equipped');
  if (compiled.mainHandWeapon.weaponUid && compiled.offHandWeapon.weaponUid) {
    presentEffectKeys.add('dual_wield_crossbow');
  }
  if (
    compiled.effects.some(
      e =>
        e.scope === 'summon' &&
        e.op === 'convert' &&
        e.fromElement === 'phys' &&
        e.toElement === 'cold' &&
        e.normalizedValue > 0
    )
  ) {
    presentEffectKeys.add('summon_convert_phys_to_cold');
  }
  const missingRequiredEffects = goal.requiredEffects.filter(req => !presentEffectKeys.has(req));

  const kit = getRouteKitV3(slot.primaryMastery, slot.routeBranch);
  const pMode = kit.skills.P.tagProfile.mode;
  const driver: 'ias' | 'fcr' | 'deploy' =
    pMode === 'trap' ? 'deploy' : pMode === 'spell' ? 'fcr' : 'ias';
  const bpDriver = driver === 'fcr' ? 'fcr_normal' : driver;
  const speedPct =
    driver === 'ias'
      ? compiled.speedsPctPts.ias
      : driver === 'deploy'
        ? compiled.speedsPctPts.deploy
        : compiled.speedsPctPts.fcr;
  const bpInfo = inspectSpeedBreakpointV3(
    bpDriver,
    speedPct,
    driver === 'ias' ? compiled.mainHandWeapon.baseFrames : undefined
  );

  // Scan stash/bag for core uniques belonging to OTHER routes -> only suggest pivot opportunities (`发现其他方向的核心掉落只提示转型机会`, `Q86`)
  const pivotOpportunities: GoalDiagnosticReportV3['pivotOpportunities'] = [];
  const candidatePoolUids = [...params.snapshot.account.sharedStashUids, ...slot.bagUids];
  for (const uid of candidatePoolUids) {
    const it = params.snapshot.ledger[uid];
    if (!it || it.quality !== 'unique') continue;
    const def = params.registry.byId.get(it.defId);
    if (!def) continue;
    const routeTag = def.tags.find(t => ALL_ROUTE_KEYS_V3.includes(t as RouteKeyV3));
    if (routeTag && routeTag !== `${slot.primaryMastery}.${slot.routeBranch}`) {
      pivotOpportunities.push({
        itemUid: uid,
        defId: it.defId,
        suggestedRoute: routeTag,
        hintZh: `仓库发现跨路线核心装备「${def.displayName}」，若转型至 ${routeTag} 可围绕其构筑（当前目标未自动更改）。`,
      });
    }
  }

  return {
    recognizedGoal: goal,
    recognitionSource,
    actualConversionByRawRow: actualConvMap,
    conversionDeficits,
    resistDeficits,
    missingRequiredEffects,
    nextSpeedBreakpointHint: {
      driver,
      currentFrames: bpInfo.currentFrames,
      deltaPctPtsToNext: bpInfo.deltaToNextPctPts,
    },
    pivotOpportunities: pivotOpportunities.slice(0, 5),
  };
}

// ==================== 4. Final-Combination Hard Constraint & Candidate Enumerator (`Q87–Q89`) ====================

export interface CandidateLoadoutEvaluationV3 {
  candidateId: string;
  equippedUids: Partial<Record<EquipSlotV3, string>>;
  movedItemCount: number;
  movedUids: string[];
  uidLexKey: string;
  compiled: CompiledCharacterSheetV3;
  unmetHardCount: number;
  normalizedDeficitSum: number;
  deficitVector: number[];
  objectivePanelScore: number;
  usesRoRG: boolean;
  lostMechanics: string[];
  gainedMechanics: string[];
}

function buildLoadoutUidLexKey(equippedUids: Partial<Record<EquipSlotV3, string>>): string {
  return CORE_PLAYER_EQUIP_SLOTS_V3.map(s => `${s}:${equippedUids[s] ?? '_'}`).join('|');
}

function buildCanonicalUidSetSignature(equippedUids: Partial<Record<EquipSlotV3, string>>): string {
  // Normalize ring_1/ring_2 symmetry so swapping left/right ring slots with identical UIDs is deduplicated (`等价UID集去重`)
  const r1 = equippedUids.ring_1 ?? '';
  const r2 = equippedUids.ring_2 ?? '';
  const [ra, rb] = compareCodePointsV3(r1, r2) <= 0 ? [r1, r2] : [r2, r1];
  return CORE_PLAYER_EQUIP_SLOTS_V3.map(s => {
    if (s === 'ring_1') return `ring_a:${ra}`;
    if (s === 'ring_2') return `ring_b:${rb}`;
    return `${s}:${equippedUids[s] ?? ''}`;
  }).join('|');
}

function computeGoalDeficitVectorV3(
  compiled: CompiledCharacterSheetV3,
  goal: SerializedBuildGoalV3
): { deficitVector: number[]; unmetHardCount: number; normalizedDeficitSum: number } {
  const normConvTarget = normalizeConversionTargetVec6V3(goal.conversionMin);
  const actualConv = computeRawRowConversionRatiosV3(compiled);
  const deficits: number[] = [];

  // 6 conversion targets (normalized 0..1)
  for (let i = 0; i < 6; i++) {
    const gap = Math.max(0, normConvTarget[i] - actualConv[i]);
    deficits.push(gap < 1e-6 ? 0 : gap);
  }
  // 6 resistance targets (normalized by /100)
  for (let i = 0; i < 6; i++) {
    const gapPts = Math.max(0, goal.resistMin[i] - compiled.playerCaps.resistancesPctPts[ELEMENT_ORDER_V3[i]]);
    deficits.push(gapPts < 1e-6 ? 0 : gapPts / 100);
  }
  // Required effects (1.0 per missing effect)
  const presentKeys = new Set<string>(compiled.effects.map(e => e.key));
  if (compiled.hasShieldEquipped) presentKeys.add('shield_equipped');
  if (compiled.mainHandWeapon.weaponUid && compiled.offHandWeapon.weaponUid) {
    presentKeys.add('dual_wield_crossbow');
  }
  if (
    compiled.effects.some(
      e =>
        e.scope === 'summon' &&
        e.op === 'convert' &&
        e.fromElement === 'phys' &&
        e.toElement === 'cold' &&
        e.normalizedValue > 0
    )
  ) {
    presentKeys.add('summon_convert_phys_to_cold');
  }
  for (const req of goal.requiredEffects) {
    deficits.push(presentKeys.has(req) ? 0 : 1.0);
  }

  let unmetHardCount = 0;
  let normalizedDeficitSum = 0;
  for (const d of deficits) {
    if (d > 1e-6) {
      unmetHardCount += 1;
      normalizedDeficitSum += d;
    }
  }
  return { deficitVector: deficits, unmetHardCount, normalizedDeficitSum };
}

function estimateObjectivePanelScoreV3(
  compiled: CompiledCharacterSheetV3,
  objective: AutomationObjectiveV3
): number {
  const wPhys = compiled.mainHandWeapon.physBase * (1 + compiled.mainHandWeapon.localEdRatio);
  const wElem = sumVec6(compiled.mainHandWeapon.innateNonPhys);
  const incSum = compiled.effects
    .filter(e => e.op === 'inc')
    .reduce((acc, e) => acc + Math.max(0, e.normalizedValue), 0);
  const moreProd = compiled.effects
    .filter(e => e.op === 'more')
    .reduce((acc, e) => acc * Math.max(0.1, 1 + e.normalizedValue), 1);
  const speedBonus =
    1 + (compiled.speedsPctPts.ias + compiled.speedsPctPts.fcr + compiled.speedsPctPts.deploy) / 200;
  const offenseEst = (wPhys + wElem + compiled.spellScaleS) * (1 + incSum) * moreProd * speedBonus;
  const resAvg =
    (compiled.playerCaps.resistancesPctPts.fire +
      compiled.playerCaps.resistancesPctPts.cold +
      compiled.playerCaps.resistancesPctPts.light +
      compiled.playerCaps.resistancesPctPts.poison) /
    4;
  const defenseEst =
    (compiled.maxLife + compiled.playerCaps.wardCap * 0.6) * (1 + Math.max(-0.5, resAvg / 100));
  const mfBonus = compiled.effects
    .filter(e => e.key === 'magic_find')
    .reduce((a, e) => a + Math.max(0, e.rawValue), 0);

  switch (objective) {
    case 'safety':
      return defenseEst * 2.0 + offenseEst * 0.25;
    case 'clear':
    case 'xp':
      return offenseEst * 1.4 + defenseEst * 0.3;
    case 'boss':
    case 'challenge':
      return offenseEst * 1.2 + defenseEst * 0.8;
    case 'mf':
      return offenseEst * (1 + mfBonus / 200) + defenseEst * 0.3;
    default:
      return offenseEst + defenseEst * 0.5;
  }
}

function isEquipSlotCompatibleForCandidate(slotGroup: string, eqSlot: EquipSlotV3): boolean {
  switch (eqSlot) {
    case 'main_hand':
      return slotGroup === 'weapon_1h' || slotGroup === 'weapon_2h';
    case 'off_hand':
      return (
        slotGroup === 'weapon_1h' ||
        slotGroup === 'shield' ||
        slotGroup === 'quiver' ||
        slotGroup === 'caster_offhand'
      );
    case 'helm':
      return slotGroup === 'helm';
    case 'armor':
      return slotGroup === 'armor';
    case 'gloves':
      return slotGroup === 'gloves';
    case 'boots':
      return slotGroup === 'boots';
    case 'belt':
      return slotGroup === 'belt';
    case 'amulet':
      return slotGroup === 'amulet';
    case 'ring_1':
    case 'ring_2':
      return slotGroup === 'ring';
    default:
      return false;
  }
}

/**
 * Evaluates a FINAL combined loadout (`equippedCandidate`) against ALL hard rules (`AUTOMATION.md` §意图与候选 #1):
 *  - Hero alive & not frozen
 *  - No locked item displaced (`lockedUIDs` or `item.flags.locked` currently equipped)
 *  - No cross-slot occupied item borrowed from another character
 *  - No socket dismantling required
 *  - Legal 1H/2H/offhand/dual-wield/shield route holding + <=1 full replacement + <=2 distinct keystones
 *  - Acyclic attribute/level requirements satisfied
 *  - Hard Goal non-regression: NEVER breaks an already-satisfied hard constraint (`baselineDeficit[k] === 0 => candDeficit[k] === 0`);
 *    if baseline had deficits and candidate doesn't reach 0 unmet, candidate must not worsen ANY deficit and must strictly improve >=1 deficit!
 */
export function evaluateFinalCandidateLoadoutV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  goal: SerializedBuildGoalV3;
  candidateEquippedUids: Partial<Record<EquipSlotV3, string>>;
  baselineDeficitVector: readonly number[];
  baselineCompiled: CompiledCharacterSheetV3;
  allowBaselineIdentity?: boolean;
}): { ok: true; evaluation: CandidateLoadoutEvaluationV3 } | { ok: false; rejectReason: string } {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) return { ok: false, rejectReason: 'SLOT_NOT_FOUND' };
  if (slot.frozenByExpertDeath) return { ok: false, rejectReason: 'HERO_DEAD_FROZEN' };

  const lockedSet = new Set<string>(params.goal.lockedUIDs);
  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    const curUid = slot.equippedUids[eqSlot];
    const nextUid = params.candidateEquippedUids[eqSlot];
    if (curUid && curUid !== nextUid) {
      const curItem = params.snapshot.ledger[curUid];
      if (lockedSet.has(curUid) || curItem?.flags.locked) {
        return { ok: false, rejectReason: `LOCKED_ITEM_DISPLACED:${curUid}` };
      }
    }
  }

  // Verify uniqueness of UIDs across slots & ownership within domain (stash, own bag, or own equipped)
  const seenUids = new Set<string>();
  const movedUids: string[] = [];
  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    const uid = params.candidateEquippedUids[eqSlot];
    if (!uid) continue;
    if (seenUids.has(uid)) {
      return { ok: false, rejectReason: `DUPLICATE_UID_IN_LOADOUT:${uid}` };
    }
    seenUids.add(uid);
    const item = params.snapshot.ledger[uid];
    if (!item) return { ok: false, rejectReason: `UNKNOWN_UID:${uid}` };
    if (item.flags.frozenHeritage || item.flags.quarantinedMissingDef) {
      return { ok: false, rejectReason: `QUARANTINED_OR_FROZEN_UID:${uid}` };
    }
    const loc = item.location;
    const ownedByThisHeroOrSharedStash =
      loc.kind === 'stash' ||
      ((loc.kind === 'equipped' || loc.kind === 'bag') && loc.slotId === params.slotId);
    if (!ownedByThisHeroOrSharedStash) {
      return { ok: false, rejectReason: `OCCUPIED_BY_OTHER_SLOT_OR_SOCKET:${uid}` };
    }
    const baseMeta = params.registry.byId.get(item.baseId)?.baseMeta;
    if (!baseMeta || !isEquipSlotCompatibleForCandidate(baseMeta.slotGroup, eqSlot)) {
      return { ok: false, rejectReason: `INCOMPATIBLE_SLOT_GROUP:${uid}->${eqSlot}` };
    }
    if (slot.equippedUids[eqSlot] !== uid) {
      movedUids.push(uid);
    }
  }

  // Enforce Goal weaponFamilies if specified and main_hand equipped
  if (params.goal.weaponFamilies.length > 0 && params.candidateEquippedUids.main_hand) {
    const mhItem = params.snapshot.ledger[params.candidateEquippedUids.main_hand];
    const mhFam = params.registry.byId.get(mhItem.baseId)?.baseMeta?.familyCode;
    if (mhFam && !params.goal.weaponFamilies.includes(mhFam)) {
      return { ok: false, rejectReason: `WEAPON_FAMILY_MISMATCH:${mhFam}` };
    }
  }

  // Clone snapshot minimally with candidate equippedUids to run exact route legality, S4 comprehensive loadout & acyclic req solver
  const probeSnap = deepCloneV3(params.snapshot);
  const probeSlot = probeSnap.slots[params.slotId];
  const nextEq: Partial<Record<EquipSlotV3, string>> = {};
  for (const s of Object.keys(probeSlot.equippedUids) as EquipSlotV3[]) {
    if (!CORE_PLAYER_EQUIP_SLOTS_V3.includes(s) && probeSlot.equippedUids[s]) {
      nextEq[s] = probeSlot.equippedUids[s];
    }
  }
  for (const s of CORE_PLAYER_EQUIP_SLOTS_V3) {
    if (params.candidateEquippedUids[s]) {
      nextEq[s] = params.candidateEquippedUids[s];
    }
  }
  probeSlot.equippedUids = nextEq;

  const routeLegality = validateRouteEquipmentLegalityV3({
    primaryMastery: probeSlot.primaryMastery,
    routeBranch: probeSlot.routeBranch,
    mutexNode: probeSlot.mutexNode,
    equippedUids: probeSlot.equippedUids,
    ledger: probeSnap.ledger,
    registry: params.registry,
  });
  if (!routeLegality.valid) {
    return {
      ok: false,
      rejectReason: `ROUTE_HOLDING_ILLEGAL:${routeLegality.violations.map(v => v.code).join(',')}`,
    };
  }

  const s4Comp = validateComprehensiveSlotLoadoutV3({
    slot: probeSlot,
    ledger: probeSnap.ledger,
    registry: params.registry,
  });
  if (!s4Comp.valid && s4Comp.blockingErrors.length > 0) {
    return {
      ok: false,
      rejectReason: `S4_LOADOUT_CONFLICT:${s4Comp.blockingErrors[0].code}`,
    };
  }

  const reqCheck = verifyAcyclicEquipmentRequirementsV3(probeSlot, probeSnap.ledger, params.registry);
  if (!reqCheck.valid) {
    return {
      ok: false,
      rejectReason: `UNMET_REQUIREMENTS:${reqCheck.unsatisfiedItems.map(u => u.uid).join(',')}`,
    };
  }

  const compiled = compileCharacterSnapshotV3(probeSnap, params.slotId, params.registry);
  const { deficitVector, unmetHardCount, normalizedDeficitSum } = computeGoalDeficitVectorV3(
    compiled,
    params.goal
  );
  const candObjectiveScore = estimateObjectivePanelScoreV3(compiled, params.goal.objective);
  const baseObjectiveScore = estimateObjectivePanelScoreV3(params.baselineCompiled, params.goal.objective);

  if (!params.allowBaselineIdentity) {
    // Hard non-regression check (`会使已满足硬条件失效的最终组合硬拒；未达时仅推荐均不变差且至少一项改善的方案`)
    let strictlyImprovedAnyDeficit = false;
    let baselineTotalUnmet = 0;
    for (let k = 0; k < deficitVector.length; k++) {
      const baseGap = params.baselineDeficitVector[k] ?? 0;
      const candGap = deficitVector[k] ?? 0;
      if (baseGap > 1e-6) baselineTotalUnmet += 1;
      if (baseGap <= 1e-6 && candGap > 1e-6) {
        return { ok: false, rejectReason: `BROKE_SATISFIED_HARD_CONSTRAINT:axis_${k}` };
      }
      if (candGap > baseGap + 1e-6) {
        return { ok: false, rejectReason: `WORSENED_HARD_DEFICIT:axis_${k}` };
      }
      if (candGap + 1e-6 < baseGap) {
        strictlyImprovedAnyDeficit = true;
      }
    }
    const strictlyImprovedObjective = candObjectiveScore > baseObjectiveScore + 1e-6;
    if (
      baselineTotalUnmet > 0 &&
      unmetHardCount > 0 &&
      !strictlyImprovedAnyDeficit &&
      !strictlyImprovedObjective
    ) {
      return { ok: false, rejectReason: 'UNMET_GOAL_WITHOUT_DEFICIT_OR_OBJECTIVE_IMPROVEMENT' };
    }
  }

  const baseMechs = new Set(
    params.baselineCompiled.effects
      .filter(e => e.op === 'grant' || e.op === 'replace' || e.op === 'trigger')
      .map(e => e.key)
  );
  const candMechs = new Set(
    compiled.effects
      .filter(e => e.op === 'grant' || e.op === 'replace' || e.op === 'trigger')
      .map(e => e.key)
  );
  const lostMechanics = [...baseMechs].filter(k => !candMechs.has(k));
  const gainedMechanics = [...candMechs].filter(k => !baseMechs.has(k));
  const usesRoRG = Object.values(nextEq).some(
    uid => Boolean(uid && (probeSnap.ledger[uid]?.defId === 'u.U49' || probeSnap.ledger[uid]?.defId.includes('rorg')))
  );
  const uidLexKey = buildLoadoutUidLexKey(nextEq);

  return {
    ok: true,
    evaluation: {
      candidateId: `cand_${sha256HexV3(uidLexKey).slice(0, 10)}`,
      equippedUids: nextEq,
      movedItemCount: movedUids.length,
      movedUids,
      uidLexKey,
      compiled,
      unmetHardCount,
      normalizedDeficitSum,
      deficitVector,
      objectivePanelScore: candObjectiveScore,
      usesRoRG,
      lostMechanics,
      gainedMechanics,
    },
  };
}

export function compareCandidateEvaluationsDeterministicV3(
  a: CandidateLoadoutEvaluationV3,
  b: CandidateLoadoutEvaluationV3
): number {
  if (a.unmetHardCount !== b.unmetHardCount) return a.unmetHardCount - b.unmetHardCount;
  if (Math.abs(a.normalizedDeficitSum - b.normalizedDeficitSum) > 1e-9) {
    return a.normalizedDeficitSum - b.normalizedDeficitSum;
  }
  if (Math.abs(b.objectivePanelScore - a.objectivePanelScore) > 1e-6) {
    return b.objectivePanelScore - a.objectivePanelScore;
  }
  if (a.movedItemCount !== b.movedItemCount) return a.movedItemCount - b.movedItemCount;
  return compareCodePointsV3(a.uidLexKey, b.uidLexKey);
}

export interface CandidateSearchCancelTokenV3 {
  cancelled: boolean;
}

export interface CandidateSearchResultV3 {
  ok: true;
  mode: 'standard' | 'deep';
  cancelled: boolean;
  staleAborted: boolean;
  evaluatedRawCount: number;
  baseline: CandidateLoadoutEvaluationV3;
  candidates: CandidateLoadoutEvaluationV3[];
  rejectedReasonsSample: Record<string, number>;
}

/**
 * Enumerates legal single-piece, 2H/main+off-hand pairs, complementary 2–3 piece combos (e.g., Bow + Quiver + Gloves),
 * full set bundles, and RoRG (`u.U49`) branches (`AUTOMATION.md` §意图与候选 #2).
 * Checks `cancelToken` and `liveRevGetter()` every 100 candidates (`每100个候选检查取消和版本，不宣称全局最优`).
 */
export function searchCandidateLoadoutsV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  goal: SerializedBuildGoalV3;
  mode?: 'standard' | 'deep';
  cancelToken?: CandidateSearchCancelTokenV3;
  liveRevGetter?: () => number;
}): CandidateSearchResultV3 | IntentFailureV3 {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'slotId',
      required: 'existing_slot',
      actual: params.slotId,
      reason: '角色槽不存在。',
    };
  }
  if (slot.frozenByExpertDeath) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'frozenByExpertDeath',
      required: false,
      actual: true,
      reason: '已陨落专家角色不可执行配装寻优。',
    };
  }

  const mode = params.mode ?? 'standard';
  const startRev = params.snapshot.rev;
  const baselineCompiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
  const baselineGap = computeGoalDeficitVectorV3(baselineCompiled, params.goal);
  const baselineRes = evaluateFinalCandidateLoadoutV3({
    snapshot: params.snapshot,
    slotId: params.slotId,
    registry: params.registry,
    goal: params.goal,
    candidateEquippedUids: slot.equippedUids,
    baselineDeficitVector: baselineGap.deficitVector,
    baselineCompiled,
    allowBaselineIdentity: true,
  });

  const baselineEval: CandidateLoadoutEvaluationV3 = baselineRes.ok
    ? baselineRes.evaluation
    : {
        candidateId: 'cand_baseline',
        equippedUids: { ...slot.equippedUids },
        movedItemCount: 0,
        movedUids: [],
        uidLexKey: buildLoadoutUidLexKey(slot.equippedUids),
        compiled: baselineCompiled,
        unmetHardCount: baselineGap.unmetHardCount,
        normalizedDeficitSum: baselineGap.normalizedDeficitSum,
        deficitVector: baselineGap.deficitVector,
        objectivePanelScore: estimateObjectivePanelScoreV3(baselineCompiled, params.goal.objective),
        usesRoRG: false,
        lostMechanics: [],
        gainedMechanics: [],
      };

  // Collect available owned items (current equipped + hero bag + shared stash)
  const poolUids = new Set<string>([
    ...Object.values(slot.equippedUids).filter((u): u is string => Boolean(u)),
    ...slot.bagUids,
    ...params.snapshot.account.sharedStashUids,
  ]);

  const candidatesBySlot: Record<EquipSlotV3, string[]> = {
    main_hand: [],
    off_hand: [],
    alt_main_hand: [],
    alt_off_hand: [],
    helm: [],
    armor: [],
    gloves: [],
    boots: [],
    belt: [],
    amulet: [],
    ring_1: [],
    ring_2: [],
    merc_weapon: [],
    merc_off_hand: [],
    merc_helm: [],
    merc_armor: [],
  };

  const scoreSingleItemPotential = (item: ItemInstanceV3): number => {
    const def = params.registry.byId.get(item.defId);
    const baseDef = params.registry.byId.get(item.baseId);
    let s = item.ilvl * 0.5 + (baseDef?.baseMeta?.basePhysDamage ?? 0) + (baseDef?.baseMeta?.baseArmor ?? 0) * 0.1;
    // Boost conversion, required effects, set pieces, and RoRG so complementary pieces always enter slot pools!
    for (const r of [...item.implicit, ...item.fixed, ...item.rolls]) {
      const aDef = params.registry.byId.get(r.affixDefId);
      if (aDef?.effects.some(e => e.op === 'convert')) s += 500;
      s += Math.abs(r.rawValue);
    }
    if (def?.effects.some(e => e.op === 'convert')) s += 500;
    if (def?.effects.some(e => params.goal.requiredEffects.includes(e.key))) s += 600;
    if (item.quality === 'set' || item.defId === 'u.U49' || item.defId.includes('rorg')) s += 400;
    return s;
  };

  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    const curUid = slot.equippedUids[eqSlot];
    const matching: ItemInstanceV3[] = [];
    for (const uid of poolUids) {
      const it = params.snapshot.ledger[uid];
      if (!it || it.quality === 'charm' || it.quality === 'rune' || it.quality === 'jewel') continue;
      const bm = params.registry.byId.get(it.baseId)?.baseMeta;
      if (bm && isEquipSlotCompatibleForCandidate(bm.slotGroup, eqSlot)) {
        matching.push(it);
      }
    }
    matching.sort((a, b) => {
      const diffScore = scoreSingleItemPotential(b) - scoreSingleItemPotential(a);
      if (Math.abs(diffScore) > 1e-6) return diffScore;
      return compareCodePointsV3(a.uid, b.uid);
    });
    const picked = new Set<string>();
    if (curUid) picked.add(curUid);
    for (const m of matching.slice(0, 6)) {
      picked.add(m.uid);
    }
    candidatesBySlot[eqSlot] = [...picked];
  }

  let evaluatedRawCount = 0;
  let cancelled = false;
  let staleAborted = false;
  const rejectedReasonsSample: Record<string, number> = {};
  const acceptedMap = new Map<string, CandidateLoadoutEvaluationV3>();

  const checkAbort = (): boolean => {
    if (evaluatedRawCount > 0 && evaluatedRawCount % DEEP_SEARCH_CANCEL_CHECK_INTERVAL_V3 === 0) {
      if (params.cancelToken?.cancelled) {
        cancelled = true;
        return true;
      }
      if (params.liveRevGetter && params.liveRevGetter() !== startRev) {
        staleAborted = true;
        return true;
      }
    }
    return false;
  };

  const tryEvaluateProposal = (proposed: Partial<Record<EquipSlotV3, string>>) => {
    if (cancelled || staleAborted) return;
    if (checkAbort()) return;
    evaluatedRawCount += 1;

    // Auto-clear off_hand when main_hand is 2H weapon
    const cleanProp: Partial<Record<EquipSlotV3, string>> = { ...proposed };
    if (cleanProp.main_hand) {
      const mhItem = params.snapshot.ledger[cleanProp.main_hand];
      const mhMeta = mhItem ? params.registry.byId.get(mhItem.baseId)?.baseMeta : null;
      if (mhMeta?.slotGroup === 'weapon_2h' && cleanProp.off_hand) {
        const ohItem = params.snapshot.ledger[cleanProp.off_hand];
        const ohMeta = ohItem ? params.registry.byId.get(ohItem.baseId)?.baseMeta : null;
        // Bows/Crossbows (2H ranged) CAN hold quivers (`b36`), all other 2H clear off_hand
        const isBowWithQuiver =
          (mhMeta.familyCode === 'b10' || mhMeta.familyCode === 'b11' || mhMeta.familyCode === 'b12' || mhMeta.familyCode === 'b14') &&
          ohMeta?.slotGroup === 'quiver';
        if (!isBowWithQuiver) {
          delete cleanProp.off_hand;
        }
      }
    }

    const sig = buildCanonicalUidSetSignature(cleanProp);
    if (acceptedMap.has(sig)) return;

    const res = evaluateFinalCandidateLoadoutV3({
      snapshot: params.snapshot,
      slotId: params.slotId,
      registry: params.registry,
      goal: params.goal,
      candidateEquippedUids: cleanProp,
      baselineDeficitVector: baselineGap.deficitVector,
      baselineCompiled,
      allowBaselineIdentity: false,
    });
    if (res.ok) {
      if (res.evaluation.movedItemCount > 0) {
        acceptedMap.set(sig, res.evaluation);
      }
    } else {
      const bucket = (res as { ok: false; rejectReason: string }).rejectReason.split(':')[0];
      rejectedReasonsSample[bucket] = (rejectedReasonsSample[bucket] ?? 0) + 1;
    }
  };

  // 1. Single-piece swaps across all 10 slots
  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    for (const uid of candidatesBySlot[eqSlot]) {
      if (uid === slot.equippedUids[eqSlot]) continue;
      tryEvaluateProposal({ ...slot.equippedUids, [eqSlot]: uid });
    }
  }

  // 2. Main-hand + Off-hand pairs & 2–3 complementary multi-piece combinations (e.g. Weapon + Quiver + Gloves!)
  const mhOptions = candidatesBySlot.main_hand.length > 0 ? candidatesBySlot.main_hand : [undefined];
  const ohOptions = [...candidatesBySlot.off_hand, undefined];
  const glOptions = candidatesBySlot.gloves.length > 0 ? candidatesBySlot.gloves : [undefined];

  for (const mh of mhOptions) {
    for (const oh of ohOptions) {
      if (mh && mh === oh) continue;
      const pairProp: Partial<Record<EquipSlotV3, string>> = { ...slot.equippedUids };
      if (mh) pairProp.main_hand = mh;
      if (oh) pairProp.off_hand = oh;
      else delete pairProp.off_hand;
      tryEvaluateProposal(pairProp);

      for (const gl of glOptions) {
        if (gl && (gl === mh || gl === oh)) continue;
        const triProp: Partial<Record<EquipSlotV3, string>> = { ...pairProp };
        if (gl) triProp.gloves = gl;
        tryEvaluateProposal(triProp);
      }
    }
  }

  // 3. Set bundles & RoRG (`u.U49`) branches
  const setItemsBySetPrefix = new Map<string, ItemInstanceV3[]>();
  let rorgUid: string | null = null;
  for (const uid of poolUids) {
    const it = params.snapshot.ledger[uid];
    if (!it) continue;
    if (it.defId === 'u.U49' || it.defId.includes('rorg')) rorgUid = uid;
    if (it.quality === 'set') {
      const prefix = it.defId.split('.').slice(0, 2).join('.'); // e.g. `set.S7A` or `set.C02`
      const arr = setItemsBySetPrefix.get(prefix) ?? [];
      arr.push(it);
      setItemsBySetPrefix.set(prefix, arr);
    }
  }
  for (const [, pieces] of setItemsBySetPrefix) {
    if (pieces.length < 2) continue;
    const setProp: Partial<Record<EquipSlotV3, string>> = { ...slot.equippedUids };
    for (const p of pieces) {
      const bm = params.registry.byId.get(p.baseId)?.baseMeta;
      if (!bm) continue;
      for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
        if (isEquipSlotCompatibleForCandidate(bm.slotGroup, eqSlot)) {
          if (eqSlot === 'ring_1' && setProp.ring_1 && setProp.ring_1 !== slot.equippedUids.ring_1) {
            continue;
          }
          setProp[eqSlot] = p.uid;
          break;
        }
      }
    }
    tryEvaluateProposal(setProp);
    if (rorgUid) {
      tryEvaluateProposal({ ...setProp, ring_2: rorgUid });
    }
  }

  // 4. Deep Search (`mode === 'deep'`): slot-by-slot beam expansion keeping Top 128 partial states
  //    (unfilled slots retain current gear so complementary combos are NEVER prematurely pruned!) -> Top 32
  if (mode === 'deep' && !cancelled && !staleAborted) {
    interface BeamState {
      eq: Partial<Record<EquipSlotV3, string>>;
      heuristicScore: number;
      lexKey: string;
    }
    let beam: BeamState[] = [
      {
        eq: { ...slot.equippedUids },
        heuristicScore: baselineEval.objectivePanelScore - baselineEval.unmetHardCount * 10000,
        lexKey: baselineEval.uidLexKey,
      },
    ];

    for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
      if (cancelled || staleAborted) break;
      const options = [...candidatesBySlot[eqSlot]];
      if (!options.includes(slot.equippedUids[eqSlot] as string) && slot.equippedUids[eqSlot]) {
        options.push(slot.equippedUids[eqSlot]!);
      }
      if (options.length === 0) continue;

      const nextBeamMap = new Map<string, BeamState>();
      for (const st of beam) {
        if (checkAbort()) break;
        for (const optUid of options) {
          // Skip if optUid already used in another slot of `st.eq`
          const usedElsewhere = CORE_PLAYER_EQUIP_SLOTS_V3.some(
            other => other !== eqSlot && st.eq[other] === optUid
          );
          if (usedElsewhere) continue;
          const nextEq: Partial<Record<EquipSlotV3, string>> = { ...st.eq, [eqSlot]: optUid };
          const sig = buildCanonicalUidSetSignature(nextEq);
          if (nextBeamMap.has(sig)) continue;

          // Score partial state keeping unfilled slots at their current equipped items (`未填槽用原件估值，不能以临时不合规剪掉互补组合`)
          let hScore = st.heuristicScore;
          const it = params.snapshot.ledger[optUid];
          if (it) hScore += scoreSingleItemPotential(it) * 0.1;
          nextBeamMap.set(sig, {
            eq: nextEq,
            heuristicScore: hScore,
            lexKey: buildLoadoutUidLexKey(nextEq),
          });
        }
      }
      const nextArr = [...nextBeamMap.values()];
      nextArr.sort((a, b) => {
        if (Math.abs(b.heuristicScore - a.heuristicScore) > 1e-6) {
          return b.heuristicScore - a.heuristicScore;
        }
        return compareCodePointsV3(a.lexKey, b.lexKey);
      });
      beam = nextArr.slice(0, DEEP_SEARCH_PARTIAL_BEAM_V3);
    }

    for (const st of beam) {
      if (cancelled || staleAborted) break;
      tryEvaluateProposal(st.eq);
    }
  }

  const sorted = [...acceptedMap.values()].sort(compareCandidateEvaluationsDeterministicV3);
  const limit = mode === 'deep' ? DEEP_SEARCH_FINAL_LIMIT_V3 : STANDARD_CANDIDATE_LIMIT_V3;

  return {
    ok: true,
    mode,
    cancelled,
    staleAborted,
    evaluatedRawCount,
    baseline: baselineEval,
    candidates: sorted.slice(0, limit),
    rejectedReasonsSample,
  };
}

// ==================== 5. 3-Seed Finite Combat Simulator (`11, 23, 47`, 60s Mobs + 120s Boss) ====================

export interface CandidateSimulationReportV3 {
  candidateId: string;
  isBaseline: boolean;
  movedUids: string[];
  movedItemCount: number;
  objective: AutomationObjectiveV3;
  objectiveScore: number;
  /** Seed min..max range (`种子最小至最大，不称置信区间`, AUTOMATION.md line 12) */
  seedScoreRange: { min: number; max: number; bySeed: Record<number, number> };
  clearWavesPerHour: number;
  bossWinsPerHour: number;
  bossRemainingHpRatioAvg: number;
  survivalTimeRatio: number;
  deathsTotal: number;
  minLifeRatioObserved: number;
  resourceIdleRatio: number;
  expectedXpPerHour: number;
  expectedTargetDropsPerHour: number;
  lostMechanics: string[];
  gainedMechanics: string[];
  nextBreakpointSummary: string;
  extraConsumablesNeeded: number;
  stashDeltaSlots: number;
}

export interface AutoEquipDecisionReportV3 {
  tier: AutoEquipExecutionTierV3;
  recommendedCandidate: CandidateSimulationReportV3 | null;
  baselineReport: CandidateSimulationReportV3;
  allSimulatedReports: CandidateSimulationReportV3[];
  relativeGainOverBaseline: number;
  autoExecutePermitted: boolean;
  manualConfirmationRequired: boolean;
  decisionReasonZh: string;
  consecutiveQualifyingEvaluations: number;
}

/**
 * Simulates a batch of candidates across fixed seeds `[11, 23, 47]`, running `60s` (`1500F`) mob encounters
 * and `120s` (`3000F`) boss encounters on the authentic V3 combat kernel (`AUTOMATION.md` §意图与候选 #3 & #4).
 */
export function simulateCandidates3SeedV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  goal: SerializedBuildGoalV3;
  baseline: CandidateLoadoutEvaluationV3;
  candidates: readonly CandidateLoadoutEvaluationV3[];
  tier?: AutoEquipExecutionTierV3;
  autoEquipAuthorized?: boolean;
  previousConsecutiveQualifyingCount?: number;
  secondsSinceLastAutoSwap?: number;
}): AutoEquipDecisionReportV3 {
  const slot = params.snapshot.slots[params.slotId];
  const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
  const wt: WorldTierV3 = slot.unlockedWorldTier ?? 0;
  const mapId = slot.currentMapId === 'D0' ? 'D1' : slot.currentMapId;
  const nodeSpec = MAP_NODE_BY_ID_V3[mapId] ?? MAP_NODE_BY_ID_V3.D1;
  const mlvl = calcMapMonsterLevelV3({
    nodeNumber: nodeSpec.nodeNumber,
    difficulty: diff,
    worldTier: wt,
    isTerrorZone: false,
  });

  const mobFramesTotal = OPTIMIZER_MOB_SIM_SECONDS_V3 * V3_FRAMES_PER_SECOND; // 1500F
  const bossFramesTotal = OPTIMIZER_BOSS_SIM_SECONDS_V3 * V3_FRAMES_PER_SECOND; // 3000F

  interface RawSimMetrics {
    evalObj: CandidateLoadoutEvaluationV3;
    isBaseline: boolean;
    clearWavesPerHour: number;
    bossWinsPerHour: number;
    bossRemainingHpRatioAvg: number;
    survivalTimeRatio: number;
    deathsTotal: number;
    minLifeRatioObserved: number;
    resourceIdleRatio: number;
    expectedXpPerHour: number;
    expectedTargetDropsPerHour: number;
    perSeedRawMetric: Record<number, number>;
  }

  const allEvals: Array<{ evalObj: CandidateLoadoutEvaluationV3; isBaseline: boolean }> = [
    { evalObj: params.baseline, isBaseline: true },
    ...params.candidates.map(c => ({ evalObj: c, isBaseline: false })),
  ];

  const rawResults: RawSimMetrics[] = [];

  for (const entry of allEvals) {
    const compiled = entry.evalObj.compiled;
    let totalMobEffectiveSec = 0;
    let totalBossEffectiveSec = 0;
    let totalWavesCleared = 0;
    let totalMobsKilled = 0;
    let totalBossWins = 0;
    let bossRemHpRatioSum = 0;
    let deathsTotal = 0;
    let minLifeRatio = 1.0;
    let idleFramesSum = 0;
    let activeSimFramesSum = 0;
    const perSeedRawMetric: Record<number, number> = {};

    for (const seed of OPTIMIZER_FIXED_SEEDS_V3) {
      // --- 60s Mob Wave Simulation ---
      const mobRng = IsolatedRngBankV3.fromMasterSeed(seed ^ 0x6060);
      const mobTpl = buildCalibratedMonsterTemplateV3({
        familyIndex: Math.max(1, nodeSpec.nodeNumber),
        tier: 'normal',
        monsterLevel: mlvl,
        difficulty: diff,
        worldTier: wt,
      });

      const makeMobWave = (waveIdx: number) =>
        [0, 1, 2, 3].map(idx =>
          createEnemyCombatUnitV3({
            unitId: `sim_mob_w${waveIdx}_${idx}`,
            creationOrder: waveIdx * 10 + idx + 1,
            x: 1.8 + idx * 0.7,
            y: idx % 2 === 0 ? 0.3 : -0.3,
            maxLife: mobTpl.maxLife,
            baseResPctPts: [...mobTpl.resistancesPctPts] as Vec6,
            baseAttackFrames: mobTpl.attackIntervalFrames,
            attackDamageByElem: [...mobTpl.attackDamageByElem] as Vec6,
            attackRangeGrids: 2.5,
          })
        );

      const mobSim = createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: entry.evalObj.equippedUids,
        itemLedger: params.snapshot.ledger,
        registry: params.registry,
        difficulty: diff,
        enemies: makeMobWave(0),
      });

      let framesLeft = mobFramesTotal;
      let wavesInSeed = 0;
      let killsInSeed = 0;
      while (framesLeft > 0 && mobSim.hero.alive) {
        const chunk = Math.min(25, framesLeft);
        const prevSeq = mobSim.seqCounter.nextSeq;
        const stepOut = stepCombatSimulationV3(mobSim, chunk, mobRng, {
          renderQuality: 'none',
          stopOnHeroDeath: true,
          stopOnAllEnemiesDead: true,
        });
        framesLeft -= Math.max(1, stepOut.framesExecuted);
        activeSimFramesSum += stepOut.framesExecuted;
        if (mobSim.seqCounter.nextSeq === prevSeq) {
          idleFramesSum += stepOut.framesExecuted;
        }
        minLifeRatio = Math.min(
          minLifeRatio,
          Math.max(0, mobSim.hero.currentLife / Math.max(1, compiled.maxLife))
        );
        if (!mobSim.hero.alive) {
          deathsTotal += 1;
          break;
        }
        if (stepOut.stoppedReason === 'all_enemies_dead') {
          wavesInSeed += 1;
          killsInSeed += 4;
          if (framesLeft > 5) {
            // Travel penalty 5F between waves (`含死亡重整和行进`)
            framesLeft = Math.max(0, framesLeft - 5);
            mobSim.enemies = makeMobWave(wavesInSeed);
          }
        }
      }
      const mobSurvivedSec = (mobFramesTotal - framesLeft) / V3_FRAMES_PER_SECOND;
      // Include 10s death recovery penalty in effective time denominator (`总收益/总有效时间，含死亡重整和行进`)
      const mobEffectiveWindowSec = OPTIMIZER_MOB_SIM_SECONDS_V3 + (mobSim.hero.alive ? 0 : 10);
      totalMobEffectiveSec += mobEffectiveWindowSec;
      totalWavesCleared += wavesInSeed;
      totalMobsKilled += killsInSeed + mobSim.enemies.filter(e => e.defense.currentLife <= 0).length;

      // --- 120s Boss Simulation ---
      const bossRng = IsolatedRngBankV3.fromMasterSeed(seed ^ 0xb055);
      const bossTpl = buildCalibratedMonsterTemplateV3({
        familyIndex: Math.max(1, nodeSpec.nodeNumber),
        tier: 'boss',
        monsterLevel: mlvl + 2,
        difficulty: diff,
        worldTier: wt,
      });
      const bossUnit = createEnemyCombatUnitV3({
        unitId: 'sim_boss_main',
        creationOrder: 1,
        isBoss: true,
        isElite: true,
        x: 2.0,
        y: 0,
        maxLife: bossTpl.maxLife,
        baseResPctPts: [...bossTpl.resistancesPctPts] as Vec6,
        baseAttackFrames: bossTpl.attackIntervalFrames,
        attackDamageByElem: [...bossTpl.attackDamageByElem] as Vec6,
        attackRangeGrids: 3.0,
      });
      const bossSim = createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: entry.evalObj.equippedUids,
        itemLedger: params.snapshot.ledger,
        registry: params.registry,
        difficulty: diff,
        enemies: [bossUnit],
      });

      const bossStep = stepCombatSimulationV3(bossSim, bossFramesTotal, bossRng, {
        renderQuality: 'none',
        stopOnHeroDeath: true,
        stopOnAllEnemiesDead: true,
      });
      activeSimFramesSum += bossStep.framesExecuted;
      minLifeRatio = Math.min(
        minLifeRatio,
        Math.max(0, bossSim.hero.currentLife / Math.max(1, compiled.maxLife))
      );

      let bossTimeSec: number = OPTIMIZER_BOSS_SIM_SECONDS_V3;
      if (!bossSim.hero.alive) {
        deathsTotal += 1;
        bossRemHpRatioSum += Math.max(0, bossUnit.defense.currentLife / Math.max(1, bossTpl.maxLife));
      } else if (bossUnit.defense.currentLife <= 0) {
        totalBossWins += 1;
        bossTimeSec = Math.max(1, bossStep.framesExecuted / V3_FRAMES_PER_SECOND);
        bossRemHpRatioSum += 0;
      } else {
        // Unkilled boss records full window cap & reports remaining HP (`未杀首领按窗口上限记时并报剩血`)
        bossRemHpRatioSum += Math.max(0, bossUnit.defense.currentLife / Math.max(1, bossTpl.maxLife));
      }
      totalBossEffectiveSec += bossTimeSec;

      const seedScoreApprox =
        wavesInSeed * 10 +
        (bossUnit.defense.currentLife <= 0 ? 120 / bossTimeSec : (1 - bossUnit.defense.currentLife / bossTpl.maxLife) * 20) +
        (mobSurvivedSec / OPTIMIZER_MOB_SIM_SECONDS_V3) * 15 -
        (mobSim.hero.alive && bossSim.hero.alive ? 0 : 50);
      perSeedRawMetric[seed] = Math.round(seedScoreApprox * 1000) / 1000;
    }

    const clearWavesPerHour = (totalWavesCleared / Math.max(1, totalMobEffectiveSec)) * 3600;
    const bossWinsPerHour = (totalBossWins / Math.max(1, totalBossEffectiveSec)) * 3600;
    const killsPerHour = (totalMobsKilled / Math.max(1, totalMobEffectiveSec)) * 3600;
    const survivalTimeRatio = Math.max(
      0,
      1 - deathsTotal / (OPTIMIZER_FIXED_SEEDS_V3.length * 2)
    );

    const singleKill = calcKillExperienceAndGoldV3({
      heroLevel: slot.level,
      monsterLevel: mlvl,
      monsterTier: 'normal',
      isTerrorZone: false,
    });
    const expectedXpPerHour = killsPerHour * singleKill.xp;

    // Exact conditional probability sum per kill (`按真实击杀与经济条件概率求和，不用单局幸运掉落`, AUTOMATION.md line 19)
    const mfPts = compiled.effects
      .filter(e => e.key === 'magic_find')
      .reduce((a, e) => a + Math.max(0, e.rawValue), 0);
    const mfFactor = 1 + mfPts / (mfPts + 150);
    let condProbPerKill = 0.002 * mfFactor; // default `mf` eligible unique/set probability
    if (params.goal.objective === 'rune') {
      const countessMult = nodeSpec.isCountessNode ? 2.5 : 1.0;
      condProbPerKill =
        (params.goal.targetRuneTier === 'high'
          ? 0.0004
          : params.goal.targetRuneTier === 'mid'
            ? 0.003
            : 0.015) * countessMult;
    } else if (params.goal.objective === 'mi') {
      const targetMi = ALL_34_MIS_V3.find(m => m.id === params.goal.targetMiDefId);
      const localShare = targetMi && targetMi.sourceKeys.some(sk => sk.includes(nodeSpec.nodeId)) ? 0.6 : 0.25;
      condProbPerKill = 0.012 * localShare;
    } else if (params.goal.objective === 'material') {
      const highMatMult = diff === 'hell' && nodeSpec.nodeNumber >= 13 ? 2.0 : 1.0;
      condProbPerKill = 0.08 * highMatMult;
    }
    const expectedTargetDropsPerHour = killsPerHour * condProbPerKill + bossWinsPerHour * condProbPerKill * 8;

    rawResults.push({
      evalObj: entry.evalObj,
      isBaseline: entry.isBaseline,
      clearWavesPerHour,
      bossWinsPerHour,
      bossRemainingHpRatioAvg: bossRemHpRatioSum / OPTIMIZER_FIXED_SEEDS_V3.length,
      survivalTimeRatio,
      deathsTotal,
      minLifeRatioObserved: minLifeRatio,
      resourceIdleRatio: activeSimFramesSum > 0 ? idleFramesSum / activeSimFramesSum : 0,
      expectedXpPerHour,
      expectedTargetDropsPerHour,
      perSeedRawMetric,
    });
  }

  // Batch maxima for `balanced` 4:3:3 normalization (`清场速率、首领成功/用时、生存时间分别除以本批最好值，按4:3:3加权；全零项计0`)
  const bestClear = Math.max(0, ...rawResults.map(r => r.clearWavesPerHour));
  const bestBoss = Math.max(0, ...rawResults.map(r => r.bossWinsPerHour));
  const bestSurv = Math.max(0, ...rawResults.map(r => r.survivalTimeRatio));

  const scoreObjective = (r: RawSimMetrics): number => {
    switch (params.goal.objective) {
      case 'balanced': {
        const cTerm = bestClear > 0 ? r.clearWavesPerHour / bestClear : 0;
        const bTerm = bestBoss > 0 ? r.bossWinsPerHour / bestBoss : 0;
        const sTerm = bestSurv > 0 ? r.survivalTimeRatio / bestSurv : 0;
        return 0.4 * cTerm + 0.3 * bTerm + 0.3 * sTerm;
      }
      case 'xp':
        return r.expectedXpPerHour;
      case 'clear':
        return r.clearWavesPerHour;
      case 'boss':
        return r.bossWinsPerHour * 1000 + (1 - r.bossRemainingHpRatioAvg) * 10;
      case 'safety':
        return (10 - r.deathsTotal) * 100 + r.minLifeRatioObserved * 100;
      case 'challenge':
        return (1 - r.deathsTotal / 6) * 1000 + r.bossWinsPerHour;
      case 'mf':
      case 'rune':
      case 'mi':
      case 'material':
        return r.expectedTargetDropsPerHour;
    }
  };

  const reports: CandidateSimulationReportV3[] = rawResults.map(r => {
    const objScore = Math.round(scoreObjective(r) * 10000) / 10000;
    const seedVals = Object.values(r.perSeedRawMetric);
    const bp = inspectSpeedBreakpointV3(
      'ias',
      r.evalObj.compiled.speedsPctPts.ias,
      r.evalObj.compiled.mainHandWeapon.baseFrames
    );
    const stashMovedIn = r.evalObj.movedUids.filter(
      uid => params.snapshot.ledger[uid]?.location.kind === 'stash'
    ).length;
    const prevEquippedCount = CORE_PLAYER_EQUIP_SLOTS_V3.filter(s => Boolean(slot.equippedUids[s])).length;
    const nextEquippedCount = CORE_PLAYER_EQUIP_SLOTS_V3.filter(
      s => Boolean(r.evalObj.equippedUids[s])
    ).length;

    return {
      candidateId: r.evalObj.candidateId,
      isBaseline: r.isBaseline,
      movedUids: r.evalObj.movedUids,
      movedItemCount: r.evalObj.movedItemCount,
      objective: params.goal.objective,
      objectiveScore: objScore,
      seedScoreRange: {
        min: Math.min(...seedVals),
        max: Math.max(...seedVals),
        bySeed: r.perSeedRawMetric,
      },
      clearWavesPerHour: Math.round(r.clearWavesPerHour * 100) / 100,
      bossWinsPerHour: Math.round(r.bossWinsPerHour * 100) / 100,
      bossRemainingHpRatioAvg: Math.round(r.bossRemainingHpRatioAvg * 1000) / 1000,
      survivalTimeRatio: Math.round(r.survivalTimeRatio * 1000) / 1000,
      deathsTotal: r.deathsTotal,
      minLifeRatioObserved: Math.round(r.minLifeRatioObserved * 1000) / 1000,
      resourceIdleRatio: Math.round(r.resourceIdleRatio * 1000) / 1000,
      expectedXpPerHour: Math.round(r.expectedXpPerHour),
      expectedTargetDropsPerHour: Math.round(r.expectedTargetDropsPerHour * 1000) / 1000,
      lostMechanics: r.evalObj.lostMechanics,
      gainedMechanics: r.evalObj.gainedMechanics,
      nextBreakpointSummary:
        bp.deltaToNextPctPts === null
          ? `${bp.currentFrames}F（已达最高档）`
          : `${bp.currentFrames}F → 距 ${bp.nextFrames}F 差 ${bp.deltaToNextPctPts}%`,
      extraConsumablesNeeded: 0,
      stashDeltaSlots: prevEquippedCount - nextEquippedCount - stashMovedIn + stashMovedIn,
    };
  });

  const baselineReport = reports.find(r => r.isBaseline)!;
  const nonBaseline = reports.filter(r => !r.isBaseline);
  nonBaseline.sort((a, b) => {
    if (Math.abs(b.objectiveScore - a.objectiveScore) > 1e-6) {
      return b.objectiveScore - a.objectiveScore;
    }
    if (a.movedItemCount !== b.movedItemCount) return a.movedItemCount - b.movedItemCount;
    return compareCodePointsV3(a.candidateId, b.candidateId);
  });

  const topCand = nonBaseline[0] ?? null;
  const tier: AutoEquipExecutionTierV3 = params.tier ?? 'assisted';

  // Tie-break: equal score keeps current loadout (`相同收益保留原方案`, AUTOMATION.md line 11)
  if (!topCand || topCand.objectiveScore <= baselineReport.objectiveScore + 1e-6) {
    return {
      tier,
      recommendedCandidate: null,
      baselineReport,
      allSimulatedReports: reports,
      relativeGainOverBaseline: 0,
      autoExecutePermitted: false,
      manualConfirmationRequired: false,
      decisionReasonZh: '当前装备已是本批最优或持平，保留原方案。',
      consecutiveQualifyingEvaluations: 0,
    };
  }

  const zeroBaseline = baselineReport.objectiveScore <= 1e-9;
  const relGain = zeroBaseline
    ? 0
    : (topCand.objectiveScore - baselineReport.objectiveScore) / baselineReport.objectiveScore;

  const idleTooHigh = topCand.resourceIdleRatio > AUTO_EQUIP_MAX_IDLE_RATIO_V3;
  const deathsIncreased = topCand.deathsTotal > baselineReport.deathsTotal;
  const mixedTradeoff =
    topCand.lostMechanics.length > 0 && topCand.clearWavesPerHour < baselineReport.clearWavesPerHour;
  const meetsGain5Pct = !zeroBaseline && relGain >= AUTO_EQUIP_MIN_GAIN_RATIO_V3;
  const nextConsecutive =
    meetsGain5Pct && !idleTooHigh && !deathsIncreased
      ? (params.previousConsecutiveQualifyingCount ?? 0) + 1
      : 0;
  const cooldownMet = (params.secondsSinceLastAutoSwap ?? AUTO_EQUIP_COOLDOWN_SECONDS_V3) >= AUTO_EQUIP_COOLDOWN_SECONDS_V3;

  const autoPermitted =
    tier === 'auto' &&
    Boolean(params.autoEquipAuthorized) &&
    slot.atSafeZone &&
    !zeroBaseline &&
    !idleTooHigh &&
    !deathsIncreased &&
    !mixedTradeoff &&
    nextConsecutive >= 2 &&
    cooldownMet;

  let reasonZh = `推荐方案提升 ${(relGain * 100).toFixed(1)}%（目标：${params.goal.objective}），请确认后应用。`;
  if (zeroBaseline) {
    reasonZh = '基线收益为零，已转为人工确认模式。';
  } else if (idleTooHigh) {
    reasonZh = `候选资源空转率 ${(topCand.resourceIdleRatio * 100).toFixed(1)}% > 20%，禁止自动换装，请人工复核。`;
  } else if (deathsIncreased) {
    reasonZh = '候选模拟死亡次数高于当前装备，禁止自动换装。';
  } else if (mixedTradeoff) {
    reasonZh = '候选存在机制置换或清场/首领互有优劣，已转人工确认。';
  } else if (autoPermitted) {
    reasonZh = `连续 ${nextConsecutive} 次评估提升 ≥5% 且距上次换装 ≥300 秒，已满足安全自动换装门禁。`;
  } else if (tier === 'auto') {
    reasonZh = `自动换装待满足防抖门槛（当前连续达标 ${nextConsecutive}/2 次，间隔 ${params.secondsSinceLastAutoSwap ?? 0}/300 秒，安全区=${slot.atSafeZone}）。`;
  }

  return {
    tier,
    recommendedCandidate: topCand,
    baselineReport,
    allSimulatedReports: reports,
    relativeGainOverBaseline: Math.round(relGain * 10000) / 10000,
    autoExecutePermitted: autoPermitted,
    manualConfirmationRequired: !autoPermitted,
    decisionReasonZh: reasonZh,
    consecutiveQualifyingEvaluations: nextConsecutive,
  };
}

// ==================== 6. Atomic Revision-Verified Candidate Equip Commit (`AUTOMATION.md` #4) ====================

/**
 * Atomically applies an accepted `equippedUids` map to `slotId` after re-verifying `expectedRev`,
 * safe-zone status, item locations, and hard constraints (`接受时复验版本并原子移动；过期只重算，失败不自动拆旧物`).
 */
export async function commitAcceptedCandidateLoadoutAtomicV3(params: {
  storagePort: IV3DomainStoragePort;
  accountId: string;
  domain: DomainIdV3;
  slotId: string;
  expectedRev: number;
  registry: DefinitionRegistryV3;
  goal: SerializedBuildGoalV3;
  targetEquippedUids: Partial<Record<EquipSlotV3, string>>;
}): Promise<
  | { ok: true; committedRev: number; snapshot: DomainSnapshotV3; displacedToBagOrStashUids: string[] }
  | IntentFailureV3
> {
  const loaded = await params.storagePort.loadDomainSnapshot(params.accountId, params.domain);
  if (loaded.status !== 'ok' || !loaded.snapshot) {
    return {
      ok: false,
      code: 'IO',
      field: 'snapshot',
      required: 'loaded_ok',
      actual: loaded.status,
      reason: loaded.reason ?? '无法读取当前域快照。',
    };
  }
  const cur = loaded.snapshot;
  if (cur.rev !== params.expectedRev) {
    return {
      ok: false,
      code: 'STALE',
      field: 'expectedRev',
      required: cur.rev,
      actual: params.expectedRev,
      reason: `存档版本已变更（期望 rev=${params.expectedRev}，实际 rev=${cur.rev}），请重新计算对比快照。`,
    };
  }
  const slot = cur.slots[params.slotId];
  if (!slot) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'slotId',
      required: 'existing_slot',
      actual: params.slotId,
      reason: '角色槽不存在。',
    };
  }
  if (!slot.atSafeZone || slot.frozenByExpertDeath) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'atSafeZone',
      required: true,
      actual: { atSafeZone: slot.atSafeZone, frozenByExpertDeath: slot.frozenByExpertDeath },
      reason: '仅可在安全区且存活状态下应用整套换装。',
    };
  }

  const baseCompiled = compileCharacterSnapshotV3(cur, params.slotId, params.registry);
  const baseGap = computeGoalDeficitVectorV3(baseCompiled, params.goal);
  const recheck = evaluateFinalCandidateLoadoutV3({
    snapshot: cur,
    slotId: params.slotId,
    registry: params.registry,
    goal: params.goal,
    candidateEquippedUids: params.targetEquippedUids,
    baselineDeficitVector: baseGap.deficitVector,
    baselineCompiled: baseCompiled,
    allowBaselineIdentity: true,
  });
  if (recheck.ok === false) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'targetEquippedUids',
      required: 'legal_final_loadout',
      actual: recheck.rejectReason,
      reason: `提交复验未通过：${recheck.rejectReason}`,
    };
  }

  const next = deepCloneV3(cur);
  const nextSlot = next.slots[params.slotId];

  // Collect all old core equipped UIDs and remove incoming UIDs from stash/bag
  const oldEquippedSet = new Set<string>();
  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    const oldUid = nextSlot.equippedUids[eqSlot];
    if (oldUid) oldEquippedSet.add(oldUid);
    delete nextSlot.equippedUids[eqSlot];
  }

  const newEquippedSet = new Set<string>();
  for (const eqSlot of CORE_PLAYER_EQUIP_SLOTS_V3) {
    const newUid = params.targetEquippedUids[eqSlot];
    if (!newUid) continue;
    newEquippedSet.add(newUid);
    // Remove from bag or sharedStash if it came from there
    nextSlot.bagUids = nextSlot.bagUids.filter(u => u !== newUid);
    next.account.sharedStashUids = next.account.sharedStashUids.filter(u => u !== newUid);
    nextSlot.equippedUids[eqSlot] = newUid;
    next.ledger[newUid].location = { kind: 'equipped', slotId: params.slotId, equipSlot: eqSlot };
  }

  // Place displaced old items cleanly back into hero bag (or shared stash if bag full; never destroy/salvage!)
  const displaced: string[] = [];
  for (const oldUid of oldEquippedSet) {
    if (newEquippedSet.has(oldUid)) continue;
    displaced.push(oldUid);
    if (nextSlot.bagUids.length < nextSlot.bagCapacity) {
      nextSlot.bagUids.push(oldUid);
      next.ledger[oldUid].location = { kind: 'bag', slotId: params.slotId };
    } else if (next.account.sharedStashUids.length < next.account.stashCapacity) {
      next.account.sharedStashUids.push(oldUid);
      next.ledger[oldUid].location = { kind: 'stash' };
    } else {
      return {
        ok: false,
        code: 'FULL',
        field: 'bagAndStashCapacity',
        required: displaced.length,
        actual: 0,
        reason: '行囊与公共仓库空间不足，无法安置换下的旧装备（未执行任何拆解或移动）。',
      };
    }
  }

  next.rev = cur.rev + 1;
  const signed = signDomainSnapshotV3(next);
  const val = validateDomainSnapshotV3(signed, { verifyChecksum: true, registry: params.registry });
  if (isIntentFailureV3(val)) {
    return val;
  }

  const committed = await params.storagePort.commitDomainSnapshot(
    params.accountId,
    params.domain,
    cur.rev,
    signed
  );
  if (isIntentFailureV3(committed)) {
    return committed;
  }
  return {
    ok: true,
    committedRev: committed.committedRev,
    snapshot: committed.snapshot,
    displacedToBagOrStashUids: displaced,
  };
}
