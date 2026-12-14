/**
 * PerpetualDusk V3 · S3 16-Route State Machine & 56-Keystone Execution Engine
 * (`src/core-sim/v3/masteryCombatExecutor.ts`)
 *
 * Implements `ROUTES.md` (16×4 skills, 32 L/R mutex nodes, default priority state machine)
 * and `PAIRS.md` (56 ordered dual-class keystone effects, deterministic 3-root depth-0 counter,
 * 25F group ICD, trigger-budget reservation with `保留2`, explicit color overrides, and unit attribution).
 * Zero-DOM pure TypeScript module.
 */

import {
  AilmentApplicatorStatsV3,
  applyStandaloneAilmentGrantV3,
  BOSS_KNOCKBACK_ICD_FRAMES_V3,
  BOSS_KNOCKBACK_PENALTY_FRAMES_V3,
  DotTickSettlementSummaryV3,
  inspectTargetAilmentModifiersV3,
  spreadStrongestPoisonStackV3,
} from './ailmentsAndReactions';
import {
  cloneVec6,
  createCombatEventV3,
  SingleDamageInstanceInputV3,
  SubMasteryConversionConfigV3,
  zeroVec6,
} from './combatMath';
import { compareCodePointsV3 } from './cryptoSha256';
import type {
  CombatActionSpecV3,
  CombatSimulationStateV3,
  EnemyCombatUnitV3,
  PendingHeroActionWindupV3,
} from './combatLoop';
import {
  collectActiveS4EquipmentMechanicsV3,
  computeDynamicRouteHeroModifiersV3,
  ensureEnemyRouteDebuffV3,
  getKeystoneBuffDurationV3,
  getRouteKitV3,
  KeystoneTrackerEntryV3,
  RouteCombatRuntimeV3,
  ScheduledKeystonePulseV3,
  tryAdvanceKeystoneMilestoneV3,
} from './masteryCombatRuntime';
import { KeystoneCountingRuleKindV3 } from './pairKeystones';
import {
  ProjectileSpatialTargetV3,
  resolveProjectileBatchV3,
} from './projectilesAndFields';
import { IsolatedRngBankV3 } from './rng';
import { TriggerSourceEventContextV3 } from './triggerEngine';
import {
  calcEffectiveSentryCapV3,
  calcHeroBareSpellScaleSV3,
  calcSummonCapacityV3,
  getActiveMercenaryTeamAuraEffectV3,
  planSummonAutoFormationV3,
  reconcileSummonCapacityReductionV3,
  selectAllyTargetDeterministicV3,
  spawnSummonInstanceV3,
  SUMMON_ARCHETYPES_V3,
  SummonKindV3,
} from './unitsAndSummons';
import {
  ActionTagProfileV3,
  CombatEventV3,
  ELEMENT_INDEX_V3,
  ElementV3,
  MutexNodeChoiceV3,
  NormalizedEffectV3,
  RenderQualityTierV3,
  ResourceKindV3,
  RouteBranchV3,
  RoutePolarityV3,
  Vec6,
} from './types';

export interface CombatKernelCallbacksV3 {
  executeDamageAgainstEnemy: (params: {
    state: CombatSimulationStateV3;
    frame: number;
    rng: IsolatedRngBankV3;
    renderQuality: RenderQualityTierV3;
    actorId: string;
    actorKind: 'hero' | 'summon' | 'trap' | 'mercenary';
    actorLevel: number;
    action: CombatActionSpecV3;
    enemy: EnemyCombatUnitV3;
    segmentWeight: number;
    extraFormTags?: readonly ActionTagProfileV3['forms'][number][];
    baseSource: SingleDamageInstanceInputV3['baseSource'];
    effectiveSlvl: number;
    paidResourceBaseVec?: Vec6;
    paidResources?: Partial<Record<ResourceKindV3, number>>;
    effects: readonly NormalizedEffectV3[];
    attributes?: { str?: number; dex?: number; ene?: number };
    subConversion?: SubMasteryConversionConfigV3;
    personalPiercePctPts: Vec6;
    activeSunders: Partial<Record<ElementV3, boolean>>;
    parentEvent?: { root: number; parent: number; depth: number } | null;
    ancestorKeys?: readonly string[];
    actionTargetLohTracker?: Record<string, number>;
    outEvents: CombatEventV3[];
    outTriggerContexts: TriggerSourceEventContextV3[];
  }) => {
    isEffectiveHit: boolean;
    isCrit: boolean;
    actualDealt: number;
    lifeDealt: number;
    targetKilled: boolean;
    hitEventSeq: number;
    rootSeq: number;
  };
  spawnCorpseAt: (
    x: number,
    y: number,
    sourceTag: string,
    actionId: string,
    rootSeq: number,
    parentSeq: number,
    depth: number,
    outEvents: CombatEventV3[]
  ) => void;
  recordDotSettlements: (
    settlements: readonly DotTickSettlementSummaryV3[],
    rootSeq: number,
    parentSeq: number,
    depth: number,
    outEvents: CombatEventV3[],
    outTriggerContexts: TriggerSourceEventContextV3[]
  ) => void;
  canPayCosts: (
    costs: Partial<Record<ResourceKindV3, number>>,
    applyCostReduction: boolean
  ) => { payable: boolean; effectiveCosts: Partial<Record<ResourceKindV3, number>> };
}

function pointToSegmentDist2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function getHeroGainModifiers(
  effects: readonly NormalizedEffectV3[],
  activeRouteKey: string
): {
  heatGainInc: number;
  furyGainInc: number;
  markDurationInc: number;
  fieldCapBonus: number;
} {
  let heatGainInc = 0;
  let furyGainInc = 0;
  let markDurationInc = 0;
  let fieldCapBonus = 0;
  const seen = new Set<string>();
  for (const eff of effects) {
    if (seen.has(eff.id)) continue;
    if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
    const isStaticActive =
      eff.condition.kind === 'always' ||
      (eff.condition.kind === 'route_is' && eff.condition.routeKey === activeRouteKey);
    if (!isStaticActive) continue;
    seen.add(eff.id);
    if (eff.key === 'heat_gain') heatGainInc += eff.normalizedValue;
    else if (eff.key === 'fury_gain') furyGainInc += eff.normalizedValue;
    else if (eff.key === 'mark_duration') markDurationInc += eff.normalizedValue;
    else if (eff.key === 'field_cap') fieldCapBonus += Math.floor(eff.normalizedValue);
  }
  return { heatGainInc, furyGainInc, markDurationInc, fieldCapBonus };
}

/**
 * Registers persistent field action templates (`5A-P`, `8A-P`, `8A-Q`) into `state.triggeredActionCatalog`
 * so `combatLoop.ts` Phase 2B resolves periodic field ticks with exact route & mutex node coefficients!
 */
export function syncRouteFieldActionsToCatalogV3(state: CombatSimulationStateV3): void {
  const rt = state.routeRuntime;
  if (!rt || !rt.enabled) return;
  const s4 = collectActiveS4EquipmentMechanicsV3(state.hero.compiled);

  // CATALOG.md line 51: "5A锤的周期直击同时有法术、投射、场标签，周期独立成批，不接受初弹增量；U67或MB5可以转换其魔法原量"
  state.triggeredActionCatalog['holy_crusader.A.P'] = {
    actionId: 'holy_crusader.A.P',
    skillSlot: 'P',
    kind: 'place_field',
    tagProfile: {
      mode: 'spell',
      forms: ['projectile', 'field', 'aoe'],
      nativeElements: ['magic'],
      nature: 'direct',
    },
    baseSourceKind: 'spell',
    spellElement: 'magic',
    routeCoeff: 0.65,
    addedDamageEffectiveness: 0.5,
  };

  const u8AActive =
    (state.hero.activeBuffUntilByKey['sustain_U:primal_druid.A'] ?? 0) > state.logicalFrame;
  state.triggeredActionCatalog['primal_druid.A.P'] = {
    actionId: 'primal_druid.A.P',
    skillSlot: 'P',
    kind: 'place_field',
    tagProfile: {
      mode: 'spell',
      forms: ['field', 'aoe'],
      nativeElements: ['phys'],
      nature: 'direct',
    },
    baseSourceKind: 'spell',
    spellElement: 'phys',
    routeCoeff: 0.55,
    addedDamageEffectiveness: 0.45,
    extraAilmentChancePctPts: u8AActive ? { ignite: 25 } : undefined,
  };

  state.triggeredActionCatalog['primal_druid.A.Q'] = {
    actionId: 'primal_druid.A.Q',
    skillSlot: 'Q',
    kind: 'place_field',
    tagProfile: {
      mode: 'spell',
      forms: ['field', 'aoe'],
      nativeElements: ['fire'],
      nature: 'direct',
    },
    baseSourceKind: 'spell',
    spellElement: 'fire',
    routeCoeff: 0.8,
    addedDamageEffectiveness: 0.6,
    extraAilmentChancePctPts: u8AActive ? { ignite: 25 } : undefined,
    extraIgniteBaseDurationFrames: s4.mechs.has('mech.MF8A_volcano_ignite_plus_25f') ? 25 : undefined,
  };
}

/**
 * Route / Mutex switch cleanup per ROUTES.md §互斥节点:
 * "切路清旧节点和专用资源，不白送新资源" & capacity/summon dismissal with 0 corpses!
 */
export function applyRouteOrMutexSwitchCleanupV3(params: {
  state: CombatSimulationStateV3;
  newRouteBranch: RouteBranchV3;
  newMutexNode: MutexNodeChoiceV3;
  newPolarity?: RoutePolarityV3;
}): void {
  const { state } = params;
  const rt = state.routeRuntime;
  const hero = state.hero;
  const oldBranch = hero.compiled.routeBranch;
  const effectiveMutex = oldBranch !== params.newRouteBranch ? params.newMutexNode : params.newMutexNode;

  // Clear temporary class & route resources without granting any free resources!
  hero.fury = 0;
  hero.heat = 0;
  hero.charges = 0;
  hero.bone = 0;
  hero.pendingWindup = null;
  hero.heatOverloadLockUntilFrame = 0;
  hero.activeBuffUntilByKey = {};
  state.fields.clearAllFields();
  state.sentries = [];

  if (rt) {
    rt.routeKey = `${hero.compiled.primaryMastery}.${params.newRouteBranch}`;
    rt.mutexNode = effectiveMutex;
    if (params.newPolarity) rt.polarity = params.newPolarity;
    rt.refractionStacks = 0;
    rt.judgmentStacks = 0;
    rt.aimStacks = 0;
    rt.momentumStacks = 0;
    rt.ferocityStacks = 0;
    rt.plagueHitCounter = 0;
    rt.lastPrimaryCastSlot = null;
    rt.lastPrimaryNativeElem = null;
    rt.heatOverloadResetPending = false;
    rt.buff1BPhaseAoePUntilFrame = 0;
    rt.buff4AParryUntilFrame = 0;
    rt.buff5BShieldBlock20UntilFrame = 0;
    rt.buff7BNextReturnUntilFrame = 0;
    rt.scheduledPulses = [];
  }

  // Reconcile summons if route/node forbids existing unit types (zero corpses generated!)
  if (state.summons.length > 0) {
    const newRouteKey = `${hero.compiled.primaryMastery}.${params.newRouteBranch}`;
    if (newRouteKey === 'necrotic_artifice.A' && effectiveMutex === 'L') {
      // 2AL forbids golems
      state.summons = state.summons.filter(s => s.kind !== 'golem');
    } else if (newRouteKey === 'necrotic_artifice.A' && effectiveMutex === 'R') {
      // 2AR allows at most 1 golem and forbids skeletons/wolves
      const golems = state.summons.filter(s => s.kind === 'golem').slice(0, 1);
      state.summons = golems;
    } else if (newRouteKey !== 'necrotic_artifice.A' && newRouteKey !== 'primal_druid.B') {
      state.summons = [];
    } else {
      let gearSummonCap = 0;
      for (const eff of hero.compiled.effects) {
        if (eff.key === 'summon_cap' && !eff.id.includes('node_2AL_summon_cap_2')) {
          gearSummonCap += Math.floor(eff.normalizedValue);
        }
      }
      const nextNodeCap = newRouteKey === 'necrotic_artifice.A' && effectiveMutex === 'L' ? 2 : 0;
      const cap = calcSummonCapacityV3(hero.compiled.attributes.command, gearSummonCap + nextNodeCap);
      const rec = reconcileSummonCapacityReductionV3({
        activeSummons: state.summons,
        newCapacity: cap,
        formationMode: rt?.summonFormation ?? 'legion',
      });
      state.summons = rec.keptSummons;
    }
  }
  syncRouteFieldActionsToCatalogV3(state);
}

/**
 * Evaluates the `ROUTES.md §点池与动作读法` default idle priority state machine:
 *   `U未覆盖 → 满足T条件 → 表述Q条件 → P → 普攻；不可支付跳下一条，不满足射程先移动`
 * Returns the selected `CombatActionSpecV3` and its pre-verified `effectiveCosts`.
 */
export function selectNextRouteActionForPhase4V3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  targetEnemy: EnemyCombatUnitV3;
  aliveEnemies: readonly EnemyCombatUnitV3[];
  cb: Pick<CombatKernelCallbacksV3, 'canPayCosts'>;
}): {
  chosen: CombatActionSpecV3;
  effectiveCosts: Partial<Record<ResourceKindV3, number>>;
} | null {
  const { state, frame, targetEnemy, aliveEnemies, cb } = params;
  const rt = state.routeRuntime;
  if (!rt || !rt.enabled) return null;

  const hero = state.hero;
  const c = hero.compiled;
  const tree = c.primaryTree;
  const mutex = rt.mutexNode;
  const routeKey = rt.routeKey;
  const kit = getRouteKitV3(c.primaryMastery, c.routeBranch);

  // Equipment legality gate (e.g. 5B without shield cannot execute 5B actions; unauthorized weapon blocks weapon skills)
  if (!rt.equipmentValid) {
    return null;
  }

  const aliveCount = aliveEnemies.length;
  const anyEliteOrBoss = aliveEnemies.some(e => e.isElite || e.isBoss);
  const targetIsMarked = frame < targetEnemy.markedUntilFrame;
  const dynMods = computeDynamicRouteHeroModifiersV3({
    compiled: c,
    rt,
    activeBuffUntilByKey: hero.activeBuffUntilByKey,
    frame,
    currentLife: hero.currentLife,
    currentFury: hero.fury,
    currentHeat: hero.heat,
    targetIsMarked,
  });
  const gainMods = getHeroGainModifiers(c.effects, routeKey);
  const s4 = collectActiveS4EquipmentMechanicsV3(c);

  const isSlotReady = (slot: 'P' | 'Q' | 'T' | 'U', actionId: string): boolean => {
    if (!tree.slots[slot].unlocked) return false;
    const cdReady = hero.cooldownReadyByAction[actionId] ?? 0;
    return frame >= cdReady;
  };

  const spellMinus2 = frame < rt.ksNextSpellMinus2FUntilFrame ? -2 : 0;
  const pMinus2 = frame < rt.ksNextPMinus2FUntilFrame ? -2 : 0;
  const qMinus2 = frame < rt.ksNextQMinus2FUntilFrame ? -2 : 0;
  const qFreeMana = frame < rt.ksNextQFreeManaUntilFrame;

  // Steady-state frame delta for 3A (`58..88`, or `50..90` with `3AL`, shifted by U39 `+5` or 3A-D `-8`), read BEFORE P adds heat (`BUILDS.md #16`)!
  const uKey = `sustain_U:${routeKey}`;
  const uActive = (hero.activeBuffUntilByKey[uKey] ?? 0) > frame;
  const steadyLow = (mutex === 'L' ? 50 : 58) - s4.steadyHeatBandWiden;
  const steadyHigh = (mutex === 'L' ? 90 : 88) + s4.steadyHeatBandWiden;
  const inSteady3A =
    routeKey === 'horadric_arcanist.A' &&
    uActive &&
    hero.heat >= steadyLow - 1e-9 &&
    hero.heat <= steadyHigh + 1e-9;
  const steady3ADelta = inSteady3A ? -2 + s4.steadyHeatExtraFrameDelta : 0;

  const costMult1A = routeKey === 'storm_sorcery.A' && mutex === 'L' ? 1.4 : 1.0;

  // ==================== 1. Sustain `U` (`U未覆盖`) ====================
  const uSkill = kit.skills.U;
  if (!uActive && isSlotReady('U', uSkill.skillId)) {
    const uDur = (uSkill.baseSustainDurationFrames ?? 250) + tree.sustainLevelDurationBonusFrames;
    const uSpec: CombatActionSpecV3 = {
      actionId: uSkill.skillId,
      skillSlot: 'U',
      kind: 'buff_or_mark',
      tagProfile: uSkill.tagProfile,
      speedDriver: 'fcr_normal',
      flatFrameDelta: spellMinus2,
      rangeGrids: Math.max(uSkill.rangeGrids, 12), // Self-buff U does not require walking into melee range first
      baseSourceKind: 'spell',
      routeCoeff: 0,
      addedDamageEffectiveness: 0,
      costs: { mana: uSkill.baseManaCost },
      markOrBuffSpec: {
        buffKey: uKey,
        buffDurationFrames: uDur,
      },
    };
    const payU = cb.canPayCosts(uSpec.costs ?? {}, true);
    if (payU.payable) {
      return { chosen: uSpec, effectiveCosts: payU.effectiveCosts };
    }
  }

  // ==================== 2. Tactical `T` (`满足T条件`) ====================
  const tSkill = kit.skills.T;
  if (isSlotReady('T', tSkill.skillId)) {
    let tCondMet = false;
    let tSpec: CombatActionSpecV3 | null = null;

    switch (routeKey) {
      case 'storm_sorcery.A': // 1A-T 导雷: 精英在场, 目标电抗-12持续75F
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '1A_T_lower_light_res' },
          };
        }
        break;

      case 'storm_sorcery.B': // 1B-T 调相: >=3敌时下一P扩为范围一次, 50F内
        tCondMet = aliveCount >= 3;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '1B_T_phase_aoe_p' },
          };
        }
        break;

      case 'necrotic_artifice.A': { // 2A-T 重铸: 部队血<50%, 全体回20%
        const aliveSummons = state.summons.filter(s => s.currentLife > 0);
        const totCur = aliveSummons.reduce((acc, s) => acc + s.currentLife, 0);
        const totMax = aliveSummons.reduce((acc, s) => acc + s.maxLife, 0);
        tCondMet = aliveSummons.length > 0 && totMax > 0 && totCur < totMax * 0.5 - 1e-9;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 10,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '2A_T_heal_summons_20pct' },
          };
        }
        break;
      }

      case 'necrotic_artifice.B': // 2B-T 剥离: 无尸精英战造1尸
        tCondMet = state.corpses.length === 0 && anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '2B_T_spawn_corpse' },
          };
        }
        break;

      case 'horadric_arcanist.A': // 3A-T 校温: 热<35时+25
        tCondMet = hero.heat < 35 - 1e-9;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 10,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '3A_T_calibrate_heat_25' },
          };
        }
        break;

      case 'horadric_arcanist.B': // 3B-T 坍缩: >=3敌拉近2格, 首领按击退折算
        tCondMet = aliveCount >= 3;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '3B_T_pull_collapse' },
          };
        }
        break;

      case 'zealot_penitent.A': // 4A-T 招架: 精英时50F内首次受攻击抵50%并回12怒
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '4A_T_parry_50f' },
          };
        }
        break;

      case 'zealot_penitent.B': // 4B-T 处决: 敌血<25%, 额外1.4W/1/0单击IAS ("4B-T按IAS且仅耗表内0蓝")
        tCondMet =
          targetEnemy.defense.currentLife < targetEnemy.defense.maxLife * 0.25 - 1e-9;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'direct_hit',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'ias',
            rangeGrids: 2,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: 1.4,
            addedDamageEffectiveness: 1.0,
            baseCooldownFrames: 100,
            costs: {},
          };
        }
        break;

      case 'holy_crusader.A': // 5A-T 敕令: 精英在场标记75F, 锤心移至目标 (5A-D 禁追踪移动锤心但仍可标记)
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '5A_T_decree_move_hammers' },
          };
        }
        break;

      case 'holy_crusader.B': // 5B-T 架盾: >=2敌或精英, 50F格挡+20点
        tCondMet = c.hasShieldEquipped && (aliveCount >= 2 || anyEliteOrBoss);
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            requiresShield: true,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '5B_T_block_20_50f' },
          };
        }
        break;

      case 'shadow_assassin.A': // 6A-T 校靶: 精英标记100F, 塔集火
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            markOrBuffSpec: {
              markDurationFrames: Math.round(100 * Math.max(0, 1 + gainMods.markDurationInc)),
            },
          };
        }
        break;

      case 'shadow_assassin.B': // 6B-T 凝神: 零球且精英, +2球
        tCondMet = hero.charges === 0 && anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '6B_T_gain_2_charges' },
          };
        }
        break;

      case 'valkyrie_ranger.A': // 7A-T 猎印: 精英标记100F, 来自本人的投射暴率+10点
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 10,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            markOrBuffSpec: {
              markDurationFrames: Math.round(100 * Math.max(0, 1 + gainMods.markDurationInc)),
            },
          };
        }
        break;

      case 'valkyrie_ranger.B': // 7B-T 引索: 精英在场下一枪折返一次
        tCondMet = anyEliteOrBoss;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 10,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '7B_T_next_javelin_return' },
          };
        }
        break;

      case 'primal_druid.A': { // 8A-T 风眼: 目标离场, 将最近场移到它脚下
        const activeFields = state.fields.activeFields.filter(
          f => f.ownerId === hero.unitId && frame < f.endFrame
        );
        const nearestFieldDist =
          activeFields.length > 0
            ? Math.min(
                ...activeFields.map(f =>
                  Math.hypot(targetEnemy.x - f.x, targetEnemy.y - f.y)
                )
              )
            : 0;
        tCondMet = activeFields.length > 0 && nearestFieldDist > 3 + 1e-9;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'buff_or_mark',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            routeCustomMeta: { kind: '8A_T_reposition_nearest_field' },
          };
        }
        break;
      }

      case 'primal_druid.B': { // 8B-T 呼狼: 缺狼召1只 ("8B缺狼指低于有效狼上限且容量够", U46/C03/8B-D 累加 wolfCapBonus)
        const wolfCap = Math.max(0, (mutex === 'L' ? 3 : 1) + s4.wolfCapBonus);
        const aliveWolves = state.summons.filter(
          s => s.currentLife > 0 && s.kind === 'wolf'
        ).length;
        let bonusSummonCap = 0;
        for (const eff of c.effects) {
          if (eff.key === 'summon_cap') bonusSummonCap += Math.floor(eff.normalizedValue);
        }
        const totalCap = calcSummonCapacityV3(c.attributes.command, bonusSummonCap);
        const usedCap = state.summons
          .filter(s => s.currentLife > 0)
          .reduce((acc, s) => acc + s.capacityCost, 0);
        tCondMet = aliveWolves < wolfCap && usedCap + SUMMON_ARCHETYPES_V3.wolf.capacityCost <= totalCap;
        if (tCondMet) {
          tSpec = {
            actionId: tSkill.skillId,
            skillSlot: 'T',
            kind: 'summon_unit',
            tagProfile: tSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            baseCooldownFrames: 100,
            costs: { mana: 8 },
            summonSpec: {
              summonKind: 'wolf',
              maxCountForKind: wolfCap,
            },
          };
        }
        break;
      }
    }

    if (tCondMet && tSpec) {
      const payT = cb.canPayCosts(tSpec.costs ?? {}, true);
      if (payT.payable) {
        return { chosen: tSpec, effectiveCosts: payT.effectiveCosts };
      }
    }
  }

  // ==================== 3. Release `Q` (`表述Q条件`, "Q未解锁时不触发其条件") ====================
  const qSkill = kit.skills.Q;
  if (isSlotReady('Q', qSkill.skillId)) {
    let qSpec: CombatActionSpecV3 | null = null;
    const s1aFreeQ = routeKey === 'storm_sorcery.A' && rt.s1aNextQFreeMana;
    const manaMultQ = qFreeMana || s1aFreeQ ? 0 : costMult1A;

    switch (routeKey) {
      case 'storm_sorcery.A': { // 1A-Q 连弧: 1.25S电/.8/14, >=3敌跳2(1AR跳1); 单体(<3敌)满3耗尽折射第二段.45(1AR .75)
        const baseDelta1A = (mutex === 'L' ? -2 : 0) + spellMinus2 + qMinus2;
        if (aliveCount >= 3) {
          const hops = mutex === 'R' ? 1 : 2;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'projectile_batch',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_arc',
            flatFrameDelta: baseDelta1A,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'light',
            routeCoeff: 1.25,
            addedDamageEffectiveness: 0.8,
            costs: { mana: 14 * manaMultQ },
            projectileSpec: {
              count: 1,
              maxPierces: 0,
              chainCount: hops,
              isHoming: true,
            },
          };
        } else if (rt.refractionStacks >= 3) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_arc',
            flatFrameDelta: baseDelta1A,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'light',
            routeCoeff: 1.25,
            addedDamageEffectiveness: 0.8,
            costs: { mana: 14 * manaMultQ },
            routeCustomMeta: {
              kind: '1A_Q_refract_single',
              secondSegmentWeight:
                (mutex === 'R' ? 0.75 : 0.45) + (s4.mechs.has('mech.1A_K2_refract_25') ? 0.25 : 0),
            },
          };
        }
        break;
      }

      case 'storm_sorcery.B': { // 1B-Q 焰印 (1B-D: Q改为2S火单体禁范围)
        const targetChill = targetEnemy.ailments.chillAmount;
        if (targetChill >= 50 - 1e-9 || rt.lastPrimaryCastSlot === 'P') {
          const is1BD = s4.replaces.has('replace_form.1B_D_single_2s_fire');
          const elemQ: ElementV3 = is1BD ? 'fire' : mutex === 'R' ? rt.polarity : 'fire';
          const coeffQ = is1BD ? 2.0 : mutex === 'L' ? 1.2 : 1.4;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: {
              ...qSkill.tagProfile,
              forms: is1BD ? ['projectile'] : qSkill.tagProfile.forms,
              nativeElements: [elemQ],
            },
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            aoeRadiusGrids: is1BD ? undefined : 3,
            aoeMaxTargets: is1BD ? undefined : 5,
            baseSourceKind: 'spell',
            spellElement: elemQ,
            routeCoeff: coeffQ,
            addedDamageEffectiveness: 1.2,
            costs: { mana: 12 * manaMultQ },
            extraAilmentChancePctPts:
              mutex === 'R' && rt.polarity === 'fire' ? { ignite: 60 } : undefined,
          };
        }
        break;
      }

      case 'necrotic_artifice.A': {
        // 2A-Q 起骸 / 号令:
        // - 2AL 军阵: 容量+2, 禁魔像 -> 1骨材6蓝召骷髅
        // - 2AR 独尊: 只准一魔像, Q耗3骨材, 魔像基伤×1.5; 魔像已在场视作满员!
        // - Base: 默认召骷髅(1骨材); 若编队为精锐(elite)且无魔像且容量>=6, 优先储备3骨材召魔像!
        // - 满员变号令: 6蓝0骨材标记集火75F, 标记缺时用 ("满员不得吞材料")
        let bonusSummonCap = 0;
        let hasNode2ALCapInEffects = false;
        for (const eff of c.effects) {
          if (eff.key === 'summon_cap') {
            bonusSummonCap += Math.floor(eff.normalizedValue);
            if (eff.id.includes('node_2AL_summon_cap_2')) hasNode2ALCapInEffects = true;
          }
        }
        if (mutex === 'L' && !hasNode2ALCapInEffects) bonusSummonCap += 2;
        const totalCap = calcSummonCapacityV3(c.attributes.command, bonusSummonCap);
        const aliveSummons = state.summons.filter(s => s.currentLife > 0);
        const usedCap = aliveSummons.reduce((acc, s) => acc + s.capacityCost, 0);
        const hasGolem = aliveSummons.some(s => s.kind === 'golem');

        let desiredSummon: { kind: SummonKindV3; boneCost: number; dmgMult: number } | null = null;
        let armyIsFull = false;

        if (mutex === 'R') {
          if (hasGolem || totalCap < SUMMON_ARCHETYPES_V3.golem.capacityCost) {
            armyIsFull = true;
          } else {
            desiredSummon = { kind: 'golem', boneCost: 3, dmgMult: 1.5 };
          }
        } else {
          const unlockedKinds = new Set<SummonKindV3>(
            mutex === 'L' ? ['skeleton'] : ['skeleton', 'golem']
          );
          const planned = planSummonAutoFormationV3({
            mode: rt.summonFormation,
            totalCapacity: totalCap,
            rules: {
              unlockedKinds,
              golemForbidden: mutex === 'L',
              soloGolemOnly: false,
              maxGolemCount: mutex === 'L' ? 0 : 1,
            },
          });
          const plannedCounts: Record<SummonKindV3, number> = { skeleton: 0, wolf: 0, golem: 0 };
          for (const k of planned.plannedKinds) plannedCounts[k] += 1;
          const curCounts: Record<SummonKindV3, number> = { skeleton: 0, wolf: 0, golem: 0 };
          for (const s of aliveSummons) curCounts[s.kind] += 1;

          const pickOrder: SummonKindV3[] =
            rt.summonFormation === 'elite' ? ['golem', 'skeleton'] : ['skeleton', 'golem'];
          for (const kind of pickOrder) {
            if (
              curCounts[kind] < plannedCounts[kind] &&
              usedCap + SUMMON_ARCHETYPES_V3[kind].capacityCost <= planned.usableCapacity
            ) {
              desiredSummon = {
                kind,
                boneCost: kind === 'golem' ? 3 : 1,
                dmgMult: 1.0,
              };
              break;
            }
          }
          if (!desiredSummon) {
            armyIsFull = true;
          }
        }

        if (desiredSummon && hero.bone >= desiredSummon.boneCost) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'buff_or_mark',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            costs: { mana: 6 * manaMultQ, bone: desiredSummon.boneCost },
            routeCustomMeta: {
              kind: '2A_Q_summon',
              summonKind: desiredSummon.kind,
              golemBaseMult: desiredSummon.dmgMult,
              bonusSummonCap,
            },
          };
        } else if (armyIsFull && !targetIsMarked) {
          // Full army -> Command Mark (`6蓝标记集火75F，标记缺时用`, 0 bone!)
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'buff_or_mark',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            routeCoeff: 0,
            addedDamageEffectiveness: 0,
            costs: { mana: 6 * manaMultQ },
            markOrBuffSpec: {
              markDurationFrames: Math.round(75 * Math.max(0, 1 + gainMods.markDurationInc)),
            },
          };
        }
        break;
      }

      case 'necrotic_artifice.B': { // 2B-Q 尸爆 (2B-D: Q改为耗尽尸体每尸.7S毒单体)
        const is2BD = s4.replaces.has('replace_form.2B_D_all_corpse_poison');
        const reqCorpses = is2BD ? state.corpses.length : mutex === 'R' ? 2 : 1;
        if (reqCorpses >= 1 && state.corpses.length >= reqCorpses) {
          if (is2BD) {
            const poisonBase = 0.7 * reqCorpses * c.spellScaleS;
            qSpec = {
              actionId: qSkill.skillId,
              skillSlot: 'Q',
              kind: 'direct_hit',
              tagProfile: {
                ...qSkill.tagProfile,
                forms: [],
                nativeElements: ['poison'],
              },
              speedDriver: 'fcr_normal',
              flatFrameDelta: spellMinus2 + qMinus2,
              rangeGrids: 8,
              baseSourceKind: 'explicit_vec6',
              explicitBaseVec: [0, 0, 0, 0, poisonBase, 0],
              routeCoeff: 1.0,
              addedDamageEffectiveness: 0.8,
              costs: { mana: 9 * manaMultQ, corpse: reqCorpses },
            };
          } else {
            const totalS = mutex === 'L' ? 1.2 : mutex === 'R' ? 1.6 + 0.4 * reqCorpses : 1.6;
            const halfBase = 0.5 * totalS * c.spellScaleS;
            const explicitVec: Vec6 = [halfBase, 0, 0, 0, halfBase, 0];
            qSpec = {
              actionId: qSkill.skillId,
              skillSlot: 'Q',
              kind: 'direct_hit',
              tagProfile: qSkill.tagProfile,
              speedDriver: 'fcr_normal',
              flatFrameDelta: spellMinus2 + qMinus2,
              rangeGrids: 8,
              aoeRadiusGrids: 3,
              aoeMaxTargets: 5,
              baseSourceKind: 'explicit_vec6',
              explicitBaseVec: explicitVec,
              routeCoeff: 1.0,
              addedDamageEffectiveness: 0.8,
              costs: { mana: 9 * manaMultQ, corpse: reqCorpses },
            };
          }
        }
        break;
      }

      case 'horadric_arcanist.A': { // 3A-Q 泄流: 1.45S冰/1/9, 热>=80耗22(3AR耗30), 范围
        const heatCost = mutex === 'R' ? 30 : 22;
        if (hero.heat >= 80 - 1e-9 && hero.heat >= heatCost - 1e-9) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: steady3ADelta + spellMinus2 + qMinus2,
            rangeGrids: 8,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            baseSourceKind: 'spell',
            spellElement: 'cold',
            routeCoeff: 1.45,
            addedDamageEffectiveness: 1.0,
            costs: { mana: 9 * manaMultQ, heat: heatCost },
            routeCustomMeta: { kind: '3A_Q_vent_heat' },
          };
        }
        break;
      }

      case 'horadric_arcanist.B': { // 3B-Q 奇点 (3B-D: 每热再+.01S但停机20F)
        const minHeat = mutex === 'R' ? 100 : 80;
        const extra3BD = s4.mechs.has('mech.3B_D_extra_heat_shutdown_20f') ? 0.01 : 0;
        const perHeatS = (mutex === 'L' ? 0.012 : mutex === 'R' ? 0.022 : 0.015) + extra3BD;
        if (hero.heat >= minHeat - 1e-9) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            baseSourceKind: 'spell',
            spellElement: 'magic',
            routeCoeff: 1.6,
            addedDamageEffectiveness: 1.5,
            costs: { mana: 14 * manaMultQ },
            consumeAllResource: {
              resource: 'heat',
              minRequired: minHeat,
              perConsumedBaseBonusS: perHeatS,
              bonusElement: 'magic',
            },
            routeCustomMeta: { kind: '3B_Q_singularity' },
          };
        }
        break;
      }

      case 'zealot_penitent.A': { // 4A-Q 旋风 (4A-D: Q改为三段各.6W耗36怒)
        const is4AD = s4.replaces.has('replace_form.4A_D_3seg_36fury');
        const furyCost4A = is4AD ? 36 : 24;
        if (hero.fury >= furyCost4A - 1e-9) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: qMinus2,
            rangeGrids: 2,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            requiresWeapon: true,
            dualWieldAlternate: hero.dualWieldAuthorized && Boolean(c.offHandWeapon.weaponUid),
            segmentCount: is4AD
              ? 3
              : hero.dualWieldAuthorized && Boolean(c.offHandWeapon.weaponUid)
                ? 2
                : 1,
            segmentIntervalFrames: 3,
            baseSourceKind: 'weapon',
            routeCoeff: is4AD ? 0.6 : mutex === 'R' ? 0.6 : 0.8,
            addedDamageEffectiveness: mutex === 'L' ? 0.95 : 0.65,
            procCoeffCap: mutex === 'L' ? 0.4 : undefined,
            procCoeffOverride: mutex === 'R' ? 1.0 : undefined,
            costs: { fury: furyCost4A },
          };
        }
        break;
      }

      case 'zealot_penitent.B': { // 4B-Q 舍身 (4B-D: Q无血线门槛不再吸取; 4B-K1: 额外付血项+0.6)
        const hpRatio = hero.currentLife / Math.max(1, c.maxLife);
        const is4BD = s4.replaces.has('replace_form.4B_D_no_floor_no_leech');
        const minHpRatio = is4BD ? 0 : mutex === 'R' ? 0.15 : 0.35;
        if ((is4BD || hpRatio > minHpRatio + 1e-12) && rt.lastPrimaryCastSlot === 'P') {
          const isLowLife4BR = mutex === 'R' && hpRatio < 0.35 - 1e-12;
          const lifeCostRatio = isLowLife4BR ? 0.04 : 0.08;
          const rawLifeCost = c.maxLife * lifeCostRatio;
          const k1Bonus = s4.mechs.has('mech.4B_K1_q_paid_life_60') ? 0.6 : 0;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: qMinus2,
            rangeGrids: 2,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: 1.9,
            addedDamageEffectiveness: 1.5,
            perPaidLifePhysBonus: (mutex === 'L' ? 1.0 : 1.2) + k1Bonus,
            costs: { life: rawLifeCost },
            routeCustomMeta: {
              kind: '4B_Q_sacrifice',
              grantWard2xPaidLife: isLowLife4BR,
            },
          };
        }
        break;
      }

      case 'holy_crusader.A': { // 5A-Q 召回: 满上限锤时(5AR另需最早锤余寿<=30F)收回全部, 各1S魔/.7/共8蓝, 沿途各敌一次
        const baseHammerCap = mutex === 'L' ? 3 : 2;
        const effHammerCap = Math.max(1, baseHammerCap + gainMods.fieldCapBonus);
        const activeHammers = state.fields.activeFields.filter(
          f =>
            f.ownerId === hero.unitId &&
            f.skillId === 'holy_crusader.A.P' &&
            frame < f.endFrame
        );
        const earliestRem =
          activeHammers.length > 0
            ? Math.min(...activeHammers.map(h => h.endFrame - frame))
            : Infinity;
        const readyToRecall =
          activeHammers.length >= effHammerCap &&
          (mutex !== 'R' || earliestRem <= 30);
        if (readyToRecall) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'buff_or_mark',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'magic',
            routeCoeff: 1.0,
            addedDamageEffectiveness: 0.7,
            costs: { mana: 8 * manaMultQ },
            routeCustomMeta: { kind: '5A_Q_recall_hammers' },
          };
        }
        break;
      }

      case 'holy_crusader.B': { // 5B-Q 裁决 (5B-D: 挡反翻倍主动武器项归零)
        if (c.hasShieldEquipped && rt.judgmentStacks >= 3) {
          const armorCoeff = mutex === 'L' ? 0.20 : 0.12;
          const zeroW = s4.mechs.has('mech.5B_D_double_thorn_zero_w');
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: qMinus2,
            rangeGrids: 2,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            requiresShield: true,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: zeroW ? 0 : mutex === 'R' ? 0.75 : 1.5,
            addedDamageEffectiveness: 1.0,
            costs: { mana: 6 * manaMultQ },
            routeCustomMeta: {
              kind: '5B_Q_judgment',
              armorFlatPhys: dynMods.effectiveArmor * armorCoeff,
            },
          };
        }
        break;
      }

      case 'shadow_assassin.A': { // 6A-Q 超载 (6A-D: 塔限1周期减半)
        const baseSentryCap = mutex === 'L' ? 3 : 2;
        const effSentryCap = s4.mechs.has('mech.6A_D_solo_sentry_half_period')
          ? 1
          : calcEffectiveSentryCapV3(baseSentryCap, state.trapWhitelist.bonusSentryCap);
        const activeSentries = state.sentries.filter(s => frame < s.endFrame);
        const earliestRem =
          activeSentries.length > 0
            ? Math.min(...activeSentries.map(s => s.endFrame - frame))
            : Infinity;
        if (activeSentries.length >= effSentryCap && earliestRem <= 50) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: mutex === 'R' ? 'buff_or_mark' : 'overload_sentries',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'light',
            routeCoeff: 1.0,
            addedDamageEffectiveness: 0.6,
            costs: { mana: 10 * manaMultQ },
            routeCustomMeta:
              mutex === 'R' ? { kind: '6A_Q_overload_with_6AR_double_shot' } : undefined,
          };
        }
        break;
      }

      case 'shadow_assassin.B': { // 6B-Q 凤凰 (6B-D: Q改为单体每球再+.2W火)
        const is6BD = s4.replaces.has('replace_form.6B_D_single_extra_20w');
        const minBalls = mutex === 'L' ? 2 : mutex === 'R' ? 6 : 3;
        const perBallW = (mutex === 'L' ? 0.22 : 0.30) + (is6BD ? 0.20 : 0);
        if (hero.charges >= minBalls) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: is6BD
              ? { ...qSkill.tagProfile, forms: qSkill.tagProfile.forms.filter(f => f !== 'aoe') }
              : qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: qMinus2,
            rangeGrids: 2,
            aoeRadiusGrids: is6BD ? undefined : 3,
            aoeMaxTargets: is6BD ? undefined : 5,
            requiresWeapon: true,
            dualWieldAlternate: true,
            baseSourceKind: 'weapon',
            routeCoeff: 1.0,
            addedDamageEffectiveness: 1.0,
            costs: { mana: 6 * manaMultQ },
            consumeAllResource: {
              resource: 'charge',
              minRequired: minBalls,
              perConsumedWeaponBonusW: perBallW,
              bonusElement: 'fire',
            },
            routeCustomMeta: {
              kind: '6B_Q_phoenix',
              wasFull6ChargesAtStart: hero.charges >= 6,
            },
          };
        }
        break;
      }

      case 'valkyrie_ranger.A': { // 7A-Q 齐射 (7A-D / J39 / J40 / 7A-K2 / MF7A)
        const frameDelta7AQ = (mutex === 'R' ? 3 : 0) + qMinus2;
        const mf7aPierce =
          s4.mechs.has('mech.MF7A_marked_guaranteed_pierce') && targetIsMarked ? 1.0 : 0;
        const scatter7AK2 =
          s4.mechs.has('mech.7A_K2_scatter_and_fire_burst') && !s4.disableSpecialScatter;

        if (s4.replaces.has('replace_form.7A_D_single_3w_full_aim')) {
          if (rt.aimStacks >= 3) {
            qSpec = {
              actionId: qSkill.skillId,
              skillSlot: 'Q',
              kind: 'projectile_batch',
              tagProfile: qSkill.tagProfile,
              speedDriver: 'ias',
              flatFrameDelta: frameDelta7AQ,
              rangeGrids: 10,
              requiresWeapon: true,
              dualWieldAlternate: true,
              baseSourceKind: 'weapon',
              routeCoeff: 3.0,
              addedDamageEffectiveness: 1.5,
              costs: { mana: 9 * manaMultQ },
              projectileSpec: {
                count: 1,
                pierceChanceBonusRatio: dynMods.extraPierceChanceRatio + mf7aPierce,
                specialScatterAuthorized: scatter7AK2,
              },
              routeCustomMeta: {
                kind: '7A_Q_consume_aim_3',
                extraCritPctPts: mutex === 'R' ? 15 : 0,
              },
            };
          }
        } else if (s4.replaces.has('replace_form.J39_7A_single_return_18w')) {
          if (aliveCount >= 3 || rt.aimStacks >= 3) {
            qSpec = {
              actionId: qSkill.skillId,
              skillSlot: 'Q',
              kind: 'projectile_batch',
              tagProfile: qSkill.tagProfile,
              speedDriver: 'ias',
              flatFrameDelta: frameDelta7AQ,
              rangeGrids: 10,
              requiresWeapon: true,
              dualWieldAlternate: true,
              baseSourceKind: 'weapon',
              routeCoeff: 1.8,
              addedDamageEffectiveness: 1.0,
              costs: { mana: 9 * manaMultQ },
              projectileSpec: {
                count: 1,
                pierceChanceBonusRatio: dynMods.extraPierceChanceRatio + mf7aPierce,
                returnAuthorized: true,
                specialScatterAuthorized: scatter7AK2,
              },
              routeCustomMeta:
                rt.aimStacks >= 3
                  ? { kind: '7A_Q_consume_aim_3', extraCritPctPts: mutex === 'R' ? 15 : 0 }
                  : mutex === 'R'
                    ? { kind: '7AR_extra_crit_15', extraCritPctPts: 15 }
                    : undefined,
            };
          }
        } else if (s4.replaces.has('replace_form.J40_7A_5arrow_no_scatter')) {
          if (aliveCount >= 3 || rt.aimStacks >= 3) {
            qSpec = {
              actionId: qSkill.skillId,
              skillSlot: 'Q',
              kind: 'projectile_batch',
              tagProfile: qSkill.tagProfile,
              speedDriver: 'ias',
              flatFrameDelta: frameDelta7AQ,
              rangeGrids: 10,
              requiresWeapon: true,
              dualWieldAlternate: true,
              baseSourceKind: 'weapon',
              routeCoeff: 0.7,
              addedDamageEffectiveness: 0.8,
              costs: { mana: 9 * manaMultQ },
              projectileSpec: {
                count: 5,
                pierceChanceBonusRatio: dynMods.extraPierceChanceRatio + mf7aPierce,
                specialScatterAuthorized: false,
              },
              routeCustomMeta:
                rt.aimStacks >= 3
                  ? { kind: '7A_Q_consume_aim_3', extraCritPctPts: mutex === 'R' ? 15 : 0 }
                  : mutex === 'R'
                    ? { kind: '7AR_extra_crit_15', extraCritPctPts: 15 }
                    : undefined,
            };
          }
        } else if (aliveCount >= 3) {
          const arrowCount = mutex === 'R' ? 1 : mutex === 'L' ? 5 : 3;
          const coeff = mutex === 'R' ? 2.0 : 0.9;
          const eff = mutex === 'R' ? 1.5 : 0.8;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'projectile_batch',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: frameDelta7AQ,
            rangeGrids: 10,
            requiresWeapon: true,
            dualWieldAlternate: true,
            baseSourceKind: 'weapon',
            routeCoeff: coeff,
            addedDamageEffectiveness: eff,
            costs: { mana: 9 * manaMultQ },
            projectileSpec: {
              count: arrowCount,
              pierceChanceBonusRatio: dynMods.extraPierceChanceRatio + mf7aPierce,
              specialScatterAuthorized: scatter7AK2,
            },
            routeCustomMeta:
              mutex === 'R' ? { kind: '7AR_extra_crit_15', extraCritPctPts: 15 } : undefined,
          };
        } else if (rt.aimStacks >= 3) {
          const singleCoeff = mutex === 'L' ? 1.6 : 2.0;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'projectile_batch',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: frameDelta7AQ,
            rangeGrids: 10,
            requiresWeapon: true,
            dualWieldAlternate: true,
            baseSourceKind: 'weapon',
            routeCoeff: singleCoeff,
            addedDamageEffectiveness: 1.5,
            costs: { mana: 9 * manaMultQ },
            projectileSpec: {
              count: 1,
              pierceChanceBonusRatio: dynMods.extraPierceChanceRatio + mf7aPierce,
              specialScatterAuthorized: scatter7AK2,
            },
            routeCustomMeta: {
              kind: '7A_Q_consume_aim_3',
              extraCritPctPts: mutex === 'R' ? 15 : 0,
            },
          };
        }
        break;
      }

      case 'valkyrie_ranger.B': { // 7B-Q 雷裂: >=3敌或满4势, 1.35W/1/10, 加.5S电, 分裂3(7BL 2), 清势每势加.1S电
        if (aliveCount >= 3 || rt.momentumStacks >= 4) {
          const splitQ = mutex === 'L' ? 2 : 3;
          const chainQ =
            mutex === 'R'
              ? 0
              : (uActive ? 1 : 0) + (mutex === 'L' ? 2 : 0);
          const returnNext = frame < rt.buff7BNextReturnUntilFrame;
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'projectile_batch',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: qMinus2,
            rangeGrids: 10,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: 1.35,
            addedDamageEffectiveness: 1.0,
            costs: { mana: 10 * manaMultQ },
            projectileSpec: {
              count: 1,
              chainCount: chainQ,
              splitCount: splitQ,
              extraSplitAfterChain: s4.mechs.has('mech.7B_K1_chain_keep_1_split') ? 1 : 0,
              returnAuthorized: s4.disableReturn ? false : returnNext,
              specialScatterAuthorized: mutex === 'R' && !s4.disableSpecialScatter,
            },
            routeCustomMeta: {
              kind: '7B_Q_thunder_split',
              forbidChain: mutex === 'R',
              consumeReturnBuff: returnNext,
            },
          };
        }
        break;
      }

      case 'primal_druid.A': { // 8A-Q 火山: 敌>=2或精英且无火山, .8S火/.6/12, 定点场100F周期20F(8AR 15F)
        const hasVolcano = state.fields.activeFields.some(
          f =>
            f.ownerId === hero.unitId &&
            f.skillId === 'primal_druid.A.Q' &&
            frame < f.endFrame
        );
        if (!hasVolcano && (aliveCount >= 2 || anyEliteOrBoss)) {
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'place_field',
            tagProfile: qSkill.tagProfile,
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + qMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'fire',
            routeCoeff: 0.8,
            addedDamageEffectiveness: 0.6,
            costs: { mana: 12 * manaMultQ },
            fieldSpec: {
              baseDurationFrames: 100,
              basePeriodFrames:
                (mutex === 'R' ? 15 : 20) +
                (s4.replaces.has('replace_form.8A_D_tracking_volcano_slow6f') ? 6 : 0),
              capForSkill: 1,
              radiusGrids: 3,
              maxTargetsPerTick: 5,
              isTracking: s4.replaces.has('replace_form.8A_D_tracking_volcano_slow6f'),
            },
            extraIgniteBaseDurationFrames: s4.mechs.has('mech.MF8A_volcano_ignite_plus_25f')
              ? 25
              : undefined,
          };
        }
        break;
      }

      case 'primal_druid.B': { // 8B-Q 震地: 满4野性耗尽, 1.8W(8BL 1.4W)/1.4/6, 范围; 8BR熊身加护甲×.1物 +3F +slam
        if (rt.ferocityStacks >= 4) {
          const isBear = mutex === 'R';
          qSpec = {
            actionId: qSkill.skillId,
            skillSlot: 'Q',
            kind: 'direct_hit',
            tagProfile: isBear
              ? {
                  ...qSkill.tagProfile,
                  forms: ['melee', 'aoe', 'shapeshift', 'slam'],
                }
              : qSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: (isBear ? 3 : 0) + qMinus2,
            rangeGrids: 2,
            aoeRadiusGrids: 3,
            aoeMaxTargets: 5,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: mutex === 'L' ? 1.4 : 1.8,
            addedDamageEffectiveness: 1.4,
            costs: { mana: 6 * manaMultQ },
            routeCustomMeta: {
              kind: '8B_Q_quake',
              armorFlatPhys: isBear
                ? dynMods.effectiveArmor *
                  (0.10 + (s4.mechs.has('mech.8B_K2_bear_q_armor_08') ? 0.08 : 0))
                : 0,
            },
          };
        }
        break;
      }
    }

    if (qSpec) {
      const payQ = cb.canPayCosts(qSpec.costs ?? {}, true);
      if (payQ.payable) {
        return { chosen: qSpec, effectiveCosts: payQ.effectiveCosts };
      }
    }
  }

  // ==================== 4. Builder `P` (`P`, respecting 5A/6A full-cap wait-with-basic-attack!) ====================
  const pSkill = kit.skills.P;
  if (isSlotReady('P', pSkill.skillId)) {
    let pSpec: CombatActionSpecV3 | null = null;
    const activeKs17 =
      rt.ksNextPPierce2 && frame < rt.ksNextPPierce2.untilFrame ? rt.ksNextPPierce2 : null;
    const pPierce2Active = activeKs17 !== null;

    switch (routeKey) {
      case 'storm_sorcery.A': {
        const has1AD = s4.mechs.has('mech.1A_D_fast_double_mana');
        const has1AK1 = s4.mechs.has('mech.1A_K1_p_chain_1');
        const delta = (mutex === 'L' ? -2 : 0) + (has1AD ? -2 : 0) + spellMinus2 + pMinus2;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active || has1AK1 ? 'projectile_batch' : 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_arc',
          flatFrameDelta: delta,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'light',
          routeCoeff: 0.95,
          addedDamageEffectiveness: 0.9,
          costs: { mana: 5 * costMult1A * (has1AD ? 2 : 1) },
          projectileSpec:
            pPierce2Active || has1AK1
              ? {
                  count: 1,
                  pierceChanceBonusRatio: pPierce2Active ? 1.0 : 0,
                  maxPierces: pPierce2Active ? 2 : 0,
                  chainCount: has1AK1 ? 1 : 0,
                  isHoming: true,
                }
              : undefined,
        };
        break;
      }

      case 'storm_sorcery.B': {
        const elemP: ElementV3 = mutex === 'R' ? rt.polarity : 'cold';
        const isPhaseAoe = frame < rt.buff1BPhaseAoePUntilFrame;
        const extraChill = elemP === 'cold' ? 25 : 0;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active && !isPhaseAoe ? 'projectile_batch' : 'direct_hit',
          tagProfile: {
            ...pSkill.tagProfile,
            forms: isPhaseAoe ? ['projectile', 'aoe'] : ['projectile'],
            nativeElements: [elemP],
          },
          speedDriver: 'fcr_normal',
          flatFrameDelta: spellMinus2 + pMinus2,
          rangeGrids: 8,
          aoeRadiusGrids: isPhaseAoe ? 3 : undefined,
          aoeMaxTargets: isPhaseAoe ? 5 : undefined,
          baseSourceKind: 'spell',
          spellElement: elemP,
          routeCoeff: 1.0,
          addedDamageEffectiveness: 1.0,
          costs: { mana: 6 },
          extraChillFlat: extraChill > 0 ? extraChill : undefined,
          projectileSpec:
            pPierce2Active && !isPhaseAoe
              ? { count: 1, pierceChanceBonusRatio: 1.0, maxPierces: 2, isHoming: true }
              : undefined,
          routeCustomMeta: isPhaseAoe ? { kind: '1B_P_consume_phase_aoe' } : undefined,
        };
        break;
      }

      case 'necrotic_artifice.A':
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active ? 'projectile_batch' : 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_normal',
          flatFrameDelta: spellMinus2 + pMinus2,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'phys',
          routeCoeff: 0.7,
          addedDamageEffectiveness: 0.5,
          costs: { mana: 3 },
          gainOnHitOncePerAction: { bone: 1 },
          projectileSpec: pPierce2Active
            ? { count: 1, pierceChanceBonusRatio: 1.0, maxPierces: 2, isHoming: true }
            : undefined,
        };
        break;

      case 'necrotic_artifice.B':
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active ? 'projectile_batch' : 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_normal',
          flatFrameDelta: spellMinus2 + pMinus2,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'poison',
          routeCoeff: 0.85,
          addedDamageEffectiveness: 0.9,
          costs: { mana: 5 },
          extraAilmentChancePctPts: { poison: 50 },
          projectileSpec: pPierce2Active
            ? { count: 1, pierceChanceBonusRatio: 1.0, maxPierces: 2, isHoming: true }
            : undefined,
        };
        break;

      case 'horadric_arcanist.A': {
        const delta3AP =
          (mutex === 'R' ? -2 : 0) + steady3ADelta + spellMinus2 + pMinus2;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active ? 'projectile_batch' : 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_normal',
          flatFrameDelta: delta3AP,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'magic',
          routeCoeff: 0.95,
          addedDamageEffectiveness: 0.85,
          costs: { mana: 5 },
          projectileSpec: pPierce2Active
            ? { count: 1, pierceChanceBonusRatio: 1.0, maxPierces: 2, isHoming: true }
            : undefined,
        };
        break;
      }

      case 'horadric_arcanist.B':
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: pPierce2Active ? 'projectile_batch' : 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_normal',
          flatFrameDelta: spellMinus2 + pMinus2,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'magic',
          routeCoeff: 0.85,
          addedDamageEffectiveness: 0.7,
          costs: { mana: 5 },
          projectileSpec: pPierce2Active
            ? { count: 1, pierceChanceBonusRatio: 1.0, maxPierces: 2, isHoming: true }
            : undefined,
        };
        break;

      case 'zealot_penitent.A':
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: pMinus2,
          rangeGrids: 2,
          requiresWeapon: true,
          dualWieldAlternate: true,
          baseSourceKind: 'weapon',
          routeCoeff: 1.0,
          addedDamageEffectiveness: 0.9,
          costs: {},
          gainOnHitOncePerAction: { fury: 12 },
        };
        break;

      case 'zealot_penitent.B': {
        const baseHeal4BP = mutex === 'L' ? 0.04 : 0.02;
        const multS4B = rt.s4bNextPDoubleHeal ? 2 : 1;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: pMinus2,
          rangeGrids: 2,
          requiresWeapon: true,
          baseSourceKind: 'weapon',
          routeCoeff: 1.15,
          addedDamageEffectiveness: 1.0,
          costs: {},
          healMaxLifeRatioOnHitOnce: baseHeal4BP * multS4B,
          routeCustomMeta: rt.s4bNextPDoubleHeal ? { kind: 'consume_s4b_double_heal' } : undefined,
        };
        break;
      }

      case 'holy_crusader.A': {
        // ROUTES.md line 54: "5A已满且等待召回时同理（不续P，用普攻等待）"
        const baseHammerCap = mutex === 'L' ? 3 : 2;
        const effHammerCap = Math.max(1, baseHammerCap + gainMods.fieldCapBonus);
        const activeHammers = state.fields.activeFields.filter(
          f =>
            f.ownerId === hero.unitId &&
            f.skillId === 'holy_crusader.A.P' &&
            frame < f.endFrame
        );
        if (activeHammers.length < effHammerCap) {
          const is5AD = s4.replaces.has('replace_form.5A_D_fixed_wide_field');
          const baseDur5A = (mutex === 'L' ? 60 : mutex === 'R' ? 120 : 75) + s4.hammerDurationDeltaFrames;
          const basePer5A = Math.max(3, (mutex === 'R' ? 20 : 15) + s4.hammerPeriodDeltaFrames);
          pSpec = {
            actionId: pSkill.skillId,
            skillSlot: 'P',
            kind: 'place_field',
            tagProfile: {
              ...pSkill.tagProfile,
              forms: ['projectile', 'field', 'aoe'],
            },
            speedDriver: 'fcr_normal',
            flatFrameDelta: spellMinus2 + pMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'magic',
            routeCoeff: 0.65,
            addedDamageEffectiveness: 0.5,
            costs: { mana: 7 },
            fieldSpec: {
              baseDurationFrames: Math.max(10, baseDur5A),
              basePeriodFrames: basePer5A,
              capForSkill: baseHammerCap,
              radiusGrids: is5AD ? 5 : 3,
              maxTargetsPerTick: 5,
              isTracking: false,
            },
          };
        }
        break;
      }

      case 'holy_crusader.B':
        if (c.hasShieldEquipped) {
          const s5bBuff = frame < rt.s5bNextPFreeAndFastUntilFrame;
          const zeroW = s4.mechs.has('mech.5B_D_double_thorn_zero_w');
          pSpec = {
            actionId: pSkill.skillId,
            skillSlot: 'P',
            kind: 'direct_hit',
            tagProfile: pSkill.tagProfile,
            speedDriver: 'ias',
            flatFrameDelta: pMinus2 + (s5bBuff ? -3 : 0),
            rangeGrids: 2,
            requiresShield: true,
            requiresWeapon: true,
            baseSourceKind: 'weapon',
            routeCoeff: zeroW ? 0 : mutex === 'R' ? 0.4 : 0.8,
            addedDamageEffectiveness: 0.75,
            costs: { mana: s5bBuff ? 0 : 2 },
            routeCustomMeta: {
              kind: '5B_P_shield_bash',
              armorFlatPhys: dynMods.effectiveArmor * 0.06,
              consumeS5BBuff: s5bBuff,
            },
          };
        }
        break;

      case 'shadow_assassin.A': {
        const is6AD = s4.mechs.has('mech.6A_D_solo_sentry_half_period');
        const baseSentryCap = mutex === 'L' ? 3 : 2;
        const effSentryCap = is6AD
          ? 1
          : calcEffectiveSentryCapV3(baseSentryCap, state.trapWhitelist.bonusSentryCap);
        const activeSentries = state.sentries.filter(s => frame < s.endFrame);
        if (activeSentries.length < effSentryCap) {
          const s6aFree = frame < rt.s6aNextDeployFreeUntilFrame;
          const rawPeriod = mutex === 'L' ? 22 : 18;
          pSpec = {
            actionId: pSkill.skillId,
            skillSlot: 'P',
            kind: 'deploy_sentry',
            tagProfile: pSkill.tagProfile,
            speedDriver: 'deploy',
            flatFrameDelta: (mutex === 'R' ? 3 : 0) + pMinus2,
            rangeGrids: 8,
            baseSourceKind: 'spell',
            spellElement: 'light',
            routeCoeff: 0.55,
            addedDamageEffectiveness: 0.45,
            costs: { mana: s6aFree ? 0 : 8 },
            sentrySpec: {
              baseSentryCap: is6AD ? 1 : baseSentryCap,
              baseDurationFrames: 150,
              baseFirePeriodFrames: is6AD ? Math.max(3, Math.floor(rawPeriod * 0.5)) : rawPeriod,
              element: 'light',
              autoFireSpellScaleCoeff: 0.55,
              autoFireAddedEffectiveness: 0.45,
            },
            routeCustomMeta: s6aFree ? { kind: 'consume_s6a_free_deploy' } : undefined,
          };
        }
        break;
      }

      case 'shadow_assassin.B': {
        const mf6bFast = s4.mechs.has('mech.MF6B_zero_charge_p_fast_2f') && hero.charges === 0 ? -2 : 0;
        const dualClaws =
          hero.dualWieldAuthorized &&
          c.mainHandWeapon.familyCode === 'b09' &&
          c.offHandWeapon.familyCode === 'b09';
        const extraDualClawCharge =
          s4.mechs.has('mech.6B_K1_dual_claw_extra_charge') && dualClaws ? 1 : 0;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: pMinus2 + mf6bFast,
          rangeGrids: 2,
          requiresWeapon: true,
          dualWieldAlternate: true,
          baseSourceKind: 'weapon',
          routeCoeff: 0.85,
          addedDamageEffectiveness: 0.85,
          costs: {},
          gainOnHitOncePerAction: { charge: 1 + extraDualClawCharge },
        };
        break;
      }

      case 'valkyrie_ranger.A': {
        const ksReturn = frame < rt.ksNextSentryOrPReturnUntilFrame;
        const k1Return = s4.mechs.has('mech.7A_K1_p_return');
        const mf7aPierce =
          s4.mechs.has('mech.MF7A_marked_guaranteed_pierce') && targetIsMarked ? 1.0 : 0;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'projectile_batch',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: pMinus2,
          rangeGrids: 10,
          requiresWeapon: true,
          dualWieldAlternate: true,
          baseSourceKind: 'weapon',
          routeCoeff: 1.1,
          addedDamageEffectiveness: 1.0,
          costs: { mana: 3 },
          projectileSpec: {
            count: 1,
            pierceChanceBonusRatio:
              dynMods.extraPierceChanceRatio + mf7aPierce + (pPierce2Active ? 1.0 : 0),
            maxPierces: pPierce2Active ? 2 : undefined,
            returnAuthorized: !s4.disableReturn && (ksReturn || k1Return),
          },
          routeCustomMeta: ksReturn ? { kind: 'consume_ks_p_return' } : undefined,
        };
        break;
      }

      case 'valkyrie_ranger.B': {
        const splitP = mutex === 'L' ? 1 : 2;
        const chainP =
          mutex === 'R'
            ? 0
            : (uActive ? 1 : 0) + (mutex === 'L' ? 2 : 0);
        const returnNext =
          frame < rt.buff7BNextReturnUntilFrame || frame < rt.ksNextSentryOrPReturnUntilFrame;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'projectile_batch',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: pMinus2,
          rangeGrids: 10,
          requiresWeapon: true,
          baseSourceKind: 'weapon',
          routeCoeff: 1.0,
          addedDamageEffectiveness: 0.9,
          costs: { mana: 4 },
          projectileSpec: {
            count: 1,
            pierceChanceBonusRatio: pPierce2Active ? 1.0 : 0,
            maxPierces: pPierce2Active ? 2 : undefined,
            chainCount: chainP,
            splitCount: splitP,
            extraSplitAfterChain: s4.mechs.has('mech.7B_K1_chain_keep_1_split') ? 1 : 0,
            returnAuthorized: s4.disableReturn ? false : returnNext,
            specialScatterAuthorized: mutex === 'R' && !s4.disableSpecialScatter,
          },
          routeCustomMeta: {
            kind: '7B_P_javelin',
            forbidChain: mutex === 'R',
            consumeReturnBuff: returnNext,
          },
        };
        break;
      }

      case 'primal_druid.A': {
        const k1ExtraCap = s4.mechs.has('mech.8A_K1_tornado_cap_1') ? 1 : 0;
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'place_field',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'fcr_normal',
          flatFrameDelta: spellMinus2 + pMinus2,
          rangeGrids: 8,
          baseSourceKind: 'spell',
          spellElement: 'phys',
          routeCoeff: 0.55,
          addedDamageEffectiveness: 0.45,
          costs: { mana: 7 },
          fieldSpec: {
            baseDurationFrames: 90,
            basePeriodFrames: mutex === 'L' ? 14 : 18,
            capForSkill: (mutex === 'R' ? 1 : 2) + k1ExtraCap,
            radiusGrids: 3,
            maxTargetsPerTick: 5,
            isTracking: mutex !== 'L',
          },
        };
        break;
      }

      case 'primal_druid.B':
        pSpec = {
          actionId: pSkill.skillId,
          skillSlot: 'P',
          kind: 'direct_hit',
          tagProfile: pSkill.tagProfile,
          speedDriver: 'ias',
          flatFrameDelta: (mutex === 'R' ? 3 : 0) + pMinus2,
          rangeGrids: 2,
          requiresWeapon: true,
          baseSourceKind: 'weapon',
          routeCoeff: 1.0,
          addedDamageEffectiveness: 0.9,
          costs: {},
          extraAilmentChancePctPts: { bleed: 35 },
        };
        break;
    }

    if (pSpec) {
      if (activeKs17) {
        pSpec.routeCustomMeta = {
          ...(pSpec.routeCustomMeta ?? { kind: 'ks_1_7_p_pierce' }),
          ks17PierceBonus: {
            amount: activeKs17.amount,
            element: activeKs17.element,
            pairCode: activeKs17.pairCode,
          },
        };
      }
      const payP = cb.canPayCosts(pSpec.costs ?? {}, true);
      if (payP.payable) {
        return { chosen: pSpec, effectiveCosts: payP.effectiveCosts };
      }
    }
  }

  // Falls back to basic attack in `combatLoop.ts` (`makeFallbackBasicAttackSpecV3`)
  return null;
}

/**
 * Invoked at Phase 4 windup payment immediately after costs/resources are deducted and `castEv` is created.
 * Consumes single-use windup keystone buffs, triggers `1B-U`, `3B` secondary `ward_on_paid`, `3B-U`, `4BR` ward,
 * and advances resource-payment depth-0 keystone counters (`3B`, `4B`, `6B`).
 */
export function onRouteActionWindupPaidV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  chosen: CombatActionSpecV3;
  castEvent: CombatEventV3;
  actualPaidRecord: Partial<Record<ResourceKindV3, number>>;
  paidBonusVec: Vec6;
  targetEnemy: EnemyCombatUnitV3;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, frame, chosen, castEvent, actualPaidRecord, paidBonusVec } = params;
  const rt = state.routeRuntime;
  const hero = state.hero;
  const c = hero.compiled;
  const s4 = collectActiveS4EquipmentMechanicsV3(c);

  // U08 (`blink_away_after_T`): 施放T后移离最近敌3格 ICD75F
  if (
    chosen.skillSlot === 'T' &&
    s4.blinkAwayAfterTGrids > 0 &&
    frame >= hero.nextBlinkAfterTReadyFrame
  ) {
    hero.nextBlinkAfterTReadyFrame = frame + s4.blinkAwayAfterTIcdFrames;
    const dx = hero.x - params.targetEnemy.x;
    const dy = hero.y - params.targetEnemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1e-6) {
      hero.x += (dx / dist) * s4.blinkAwayAfterTGrids;
      hero.y += (dy / dist) * s4.blinkAwayAfterTGrids;
    } else {
      hero.x -= s4.blinkAwayAfterTGrids;
    }
  }

  // C05 (`mana_paid_30_to_ward`): 每实付30蓝得40盾
  const actualManaPaid = actualPaidRecord.mana ?? 0;
  if (actualManaPaid > 0 && s4.manaPaid30ToWardFlat > 0) {
    hero.c05PaidManaAccumulator += actualManaPaid;
    const grants = Math.floor((hero.c05PaidManaAccumulator + 1e-12) / 30);
    if (grants > 0) {
      hero.c05PaidManaAccumulator = Math.max(0, hero.c05PaidManaAccumulator - grants * 30);
      hero.currentWard = Math.min(
        c.playerCaps.wardCap,
        hero.currentWard + grants * s4.manaPaid30ToWardFlat
      );
    }
  }

  // U41 (`life_paid_to_ward_ratio`): 实付血后返盾等额
  const actualLifePaidForU41 = actualPaidRecord.life ?? 0;
  if (actualLifePaidForU41 > 0 && s4.lifePaidToWardRatio > 0) {
    hero.currentWard = Math.min(
      c.playerCaps.wardCap,
      hero.currentWard + actualLifePaidForU41 * s4.lifePaidToWardRatio
    );
  }

  // 3B Secondary Transmutation (`魔：能量×.15→每次实付后得盾点/30，ICD25F`)
  const paidAnyPositive = Object.values(actualPaidRecord).some(v => (v ?? 0) > 0);
  if (
    paidAnyPositive &&
    c.secondaryPool.transmutationOutputKey === 'ward_on_paid_flat' &&
    c.secondaryPool.transmutationValue > 0
  ) {
    if (frame >= hero.nextSec3BWardOnPaidReadyFrame) {
      hero.currentWard = Math.min(
        c.playerCaps.wardCap,
        hero.currentWard + c.secondaryPool.transmutationValue
      );
      hero.nextSec3BWardOnPaidReadyFrame = frame + 25;
      if (rt) rt.nextSec3BWardOnPaidReadyFrame = hero.nextSec3BWardOnPaidReadyFrame;
    }
  }

  if (!rt || !rt.enabled) return;

  // Consume single-use frame/mana windup keystone buffs (`只消耗一次`)
  if (chosen.tagProfile.mode === 'spell' && frame < rt.ksNextSpellMinus2FUntilFrame) {
    rt.ksNextSpellMinus2FUntilFrame = 0;
  }
  if (chosen.skillSlot === 'P') {
    if (frame < rt.ksNextPMinus2FUntilFrame) rt.ksNextPMinus2FUntilFrame = 0;
    if (rt.ksNextPPierce2 && frame < rt.ksNextPPierce2.untilFrame) rt.ksNextPPierce2 = null;
  } else if (chosen.skillSlot === 'Q') {
    if (frame < rt.ksNextQMinus2FUntilFrame) rt.ksNextQMinus2FUntilFrame = 0;
    if (frame < rt.ksNextQFreeManaUntilFrame) rt.ksNextQFreeManaUntilFrame = 0;
    if (rt.routeKey === 'storm_sorcery.A' && rt.s1aNextQFreeMana) rt.s1aNextQFreeMana = false;
  }

  const meta = chosen.routeCustomMeta;
  // Consume route-level windup stacks / buffs
  if (meta?.kind === '1A_Q_refract_single') {
    rt.refractionStacks = 0;
  } else if (meta?.kind === '5B_P_shield_bash' || meta?.kind === '5B_Q_judgment') {
    if (meta.kind === '5B_Q_judgment') rt.judgmentStacks = 0;
    if (meta.consumeS5BBuff) rt.s5bNextPFreeAndFastUntilFrame = 0;
    paidBonusVec[0] += Number(meta.armorFlatPhys || 0);
  } else if (meta?.kind === 'consume_s4b_double_heal') {
    rt.s4bNextPDoubleHeal = false;
  } else if (meta?.kind === 'consume_s6a_free_deploy') {
    rt.s6aNextDeployFreeUntilFrame = 0;
  } else if (meta?.kind === '7A_Q_consume_aim_3') {
    rt.aimStacks = 0;
  } else if (meta?.kind === '7B_Q_thunder_split') {
    const consumedMom = rt.momentumStacks;
    rt.momentumStacks = 0;
    const k2FullMomBonus =
      consumedMom >= 4 && s4.mechs.has('mech.7B_K2_full_mom_60s_light') ? 0.6 : 0;
    paidBonusVec[ELEMENT_INDEX_V3.light] +=
      (0.5 + 0.1 * consumedMom + k2FullMomBonus) * c.spellScaleS;
    if (meta.consumeReturnBuff) rt.buff7BNextReturnUntilFrame = 0;
  } else if (meta?.kind === '7B_P_javelin') {
    if (meta.consumeReturnBuff) {
      rt.buff7BNextReturnUntilFrame = 0;
      rt.ksNextSentryOrPReturnUntilFrame = 0;
    }
  } else if (meta?.kind === 'consume_ks_p_return') {
    rt.ksNextSentryOrPReturnUntilFrame = 0;
  } else if (meta?.kind === '8B_Q_quake') {
    rt.ferocityStacks = 0;
    paidBonusVec[0] += Number(meta.armorFlatPhys || 0);
  } else if (meta?.kind === '1B_P_consume_phase_aoe') {
    rt.buff1BPhaseAoePUntilFrame = 0;
  }

  // S2A 4pc (`号令时全军提前5F`): when 2A-Q casts Command Mark (0 bone paid), advance summons by 5F
  if (
    rt.routeKey === 'necrotic_artifice.A' &&
    chosen.skillSlot === 'Q' &&
    chosen.markOrBuffSpec?.markDurationFrames &&
    s4.mechs.has('mech.S2A_command_advance_5f')
  ) {
    for (const s of state.summons) {
      if (s.currentLife > 0) {
        s.nextAttackFrame = Math.max(frame, s.nextAttackFrame - 5);
      }
    }
  }

  // S6A 4pc (`超载后下一部署免蓝`)
  if (
    rt.routeKey === 'shadow_assassin.A' &&
    chosen.skillSlot === 'Q' &&
    s4.mechs.has('mech.S6A_overload_free_deploy')
  ) {
    rt.s6aNextDeployFreeUntilFrame = frame + 150;
  }

  // Track P/Q alternation & 1B-U Bipolar mana recovery + S1B 4pc (`交替两次后下一P范围`)
  if (chosen.skillSlot === 'P' || chosen.skillSlot === 'Q') {
    const curElem = chosen.tagProfile.nativeElements[0] ?? null;
    const alternatedColdFire = Boolean(
      curElem &&
        rt.lastPrimaryNativeElem &&
        ((curElem === 'cold' && rt.lastPrimaryNativeElem === 'fire') ||
          (curElem === 'fire' && rt.lastPrimaryNativeElem === 'cold'))
    );
    const u1BActive = (hero.activeBuffUntilByKey['sustain_U:storm_sorcery.B'] ?? 0) > frame;
    if (
      rt.routeKey === 'storm_sorcery.B' &&
      rt.mutexNode !== 'R' &&
      u1BActive &&
      alternatedColdFire &&
      frame >= rt.next1BBipolarManaReadyFrame
    ) {
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 4);
      rt.next1BBipolarManaReadyFrame = frame + 15;
    }
    if (
      rt.routeKey === 'storm_sorcery.B' &&
      s4.mechs.has('mech.S1B_alt2_aoe_p') &&
      rt.lastPrimaryCastSlot !== null &&
      rt.lastPrimaryCastSlot !== chosen.skillSlot
    ) {
      rt.s1bAlternationCounter += 1;
      if (rt.s1bAlternationCounter >= 2) {
        rt.s1bAlternationCounter = 0;
        rt.buff1BPhaseAoePUntilFrame = frame + 100;
      }
    }
    rt.lastPrimaryCastSlot = chosen.skillSlot;
    rt.lastPrimaryNativeElem = curElem;
  }

  // 3B-U Entropy Ward (`熵盾：每消热1获最大血.2%盾`; `倾泻R护盾收益减半`; `实耗0无盾`)
  const actualHeatPaid = actualPaidRecord.heat ?? 0;
  if (actualHeatPaid > 0) {
    // 3A-K2 (`泄热减T剩余15F`)
    if (rt.routeKey === 'horadric_arcanist.A' && s4.mechs.has('mech.3A_K2_q_reduce_t_15f')) {
      reduceTacticalCooldownFloor1FV3(state, frame, 15);
    }
    // 3B-K2 (`满热Q追加.4S魔`)
    if (
      rt.routeKey === 'horadric_arcanist.B' &&
      chosen.skillSlot === 'Q' &&
      actualHeatPaid >= 100 - 1e-9 &&
      s4.mechs.has('mech.3B_K2_full_heat_40s')
    ) {
      paidBonusVec[ELEMENT_INDEX_V3.magic] += 0.4 * c.spellScaleS;
    }
    // S3B 4pc (`耗热≥80返20热`)
    if (
      rt.routeKey === 'horadric_arcanist.B' &&
      actualHeatPaid >= 80 - 1e-9 &&
      s4.mechs.has('mech.S3B_refund_20_heat')
    ) {
      hero.heat = Math.min(100, hero.heat + 20);
    }
    // MF3B (`实耗热一半回蓝`)
    if (rt.routeKey === 'horadric_arcanist.B' && s4.mechs.has('mech.MF3B_paid_heat_half_mana')) {
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + actualHeatPaid * 0.5);
    }
    const u3BActive = (hero.activeBuffUntilByKey['sustain_U:horadric_arcanist.B'] ?? 0) > frame;
    if (rt.routeKey === 'horadric_arcanist.B' && u3BActive) {
      const wardPerHeat = (rt.mutexNode === 'R' ? 0.001 : 0.002) * c.maxLife;
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + actualHeatPaid * wardPerHeat);
    }
    // 3+6 keystone (`下一泄热附延迟5F范围X`)
    if (rt.ksNextHeatVentDelayedAoe && frame < rt.ksNextHeatVentDelayedAoe.untilFrame) {
      const hv = rt.ksNextHeatVentDelayedAoe;
      rt.ksNextHeatVentDelayedAoe = null;
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: hv.pairCode,
        pairKey: hv.pairKey,
        dueFrame: frame + 5,
        rootSeq: castEvent.root,
        parentSeq: castEvent.seq,
        centerKind: 'target',
        targetId: params.targetEnemy.unitId,
        x: params.targetEnemy.x,
        y: params.targetEnemy.y,
        isAoe: true,
        radiusGrids: 3,
        maxTargets: 3,
        element: hv.element,
        damageAmount: hv.amountX * 0.65,
      });
    }
    // 3B keystone count on heat consumed
    if (rt.routeKey === 'horadric_arcanist.B') {
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng: params.rng,
        renderQuality: params.renderQuality,
        eventKind: '3B_heat_spend_or_gain',
        rootSeq: castEvent.root,
        parentSeq: castEvent.seq,
        depth: 0,
        lockedTarget: params.targetEnemy,
        outEvents: params.outEvents,
        outTriggerContexts: params.outTriggerContexts,
        cb: params.cb,
      });
    }
  }

  // 4B-Q Sacrifice (`4BR: 低于35%时生成实付2倍盾`) + 4B keystone count (`实际燃血`)
  const actualLifePaid = actualPaidRecord.life ?? 0;
  if (actualLifePaid > 0) {
    if (meta?.kind === '4B_Q_sacrifice' && meta.grantWard2xPaidLife) {
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + actualLifePaid * 2);
    }
    if (rt.routeKey === 'zealot_penitent.B' && s4.mechs.has('mech.S4B_3paid_double_p_heal')) {
      rt.s4bLifePaidCounter += 1;
      if (rt.s4bLifePaidCounter >= 3) {
        rt.s4bLifePaidCounter = 0;
        rt.s4bNextPDoubleHeal = true;
      }
    }
    if (rt.routeKey === 'zealot_penitent.B') {
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng: params.rng,
        renderQuality: params.renderQuality,
        eventKind: '4B_actual_life_burned',
        rootSeq: castEvent.root,
        parentSeq: castEvent.seq,
        depth: 0,
        lockedTarget: params.targetEnemy,
        outEvents: params.outEvents,
        outTriggerContexts: params.outTriggerContexts,
        cb: params.cb,
      });
    }
  }

  // 6B-Q Phoenix (`6B: 实耗球` keystone count + 6B-K2 `耗球每颗回2蓝`)
  const actualChargesPaid = actualPaidRecord.charge ?? 0;
  if (actualChargesPaid > 0 && rt.routeKey === 'shadow_assassin.B') {
    if (s4.mechs.has('mech.6B_K2_consume_charge_mana_2')) {
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 2 * actualChargesPaid);
    }
    recordKeystoneEventAndExecuteV3({
      state,
      frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      eventKind: '6B_actual_charge_consumed',
      rootSeq: castEvent.root,
      parentSeq: castEvent.seq,
      depth: 0,
      lockedTarget: params.targetEnemy,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

/**
 * Handles custom non-standard route action impacts in Phase 2A (`T` tactical effects, `2A-Q` summon,
 * `5A-Q` hammer corridor recall, `6AR` double-shot overload). Returns `true` if fully handled.
 */
export function tryResolveCustomRouteActionImpactV3(params: {
  state: CombatSimulationStateV3;
  windup: PendingHeroActionWindupV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): boolean {
  const { state, windup, frame, rng, renderQuality, outEvents, outTriggerContexts, cb } = params;
  const rt = state.routeRuntime;
  if (!rt || !rt.enabled) return false;
  const meta = windup.action.routeCustomMeta;
  if (!meta) return false;

  const hero = state.hero;
  const c = hero.compiled;
  const gainMods = getHeroGainModifiers(c.effects, `${c.primaryMastery}.${c.routeBranch}`);
  const s4 = collectActiveS4EquipmentMechanicsV3(c);
  const primaryTarget =
    (windup.targetIdAtRelease &&
      state.enemies.find(
        e => e.unitId === windup.targetIdAtRelease && e.defense.currentLife > 0
      )) ||
    state.enemies.find(e => e.defense.currentLife > 0) ||
    null;

  switch (meta.kind) {
    case '1A_T_lower_light_res': {
      if (primaryTarget) {
        const d = ensureEnemyRouteDebuffV3(rt, primaryTarget.unitId);
        d.lowerLightRes12UntilFrame = Math.max(d.lowerLightRes12UntilFrame, frame + 75);
      }
      return true;
    }

    case '1B_T_phase_aoe_p': {
      rt.buff1BPhaseAoePUntilFrame = frame + 50;
      return true;
    }

    case '2A_T_heal_summons_20pct': {
      for (const s of state.summons) {
        if (s.currentLife > 0) {
          s.currentLife = Math.min(s.maxLife, s.currentLife + s.maxLife * 0.20);
        }
      }
      return true;
    }

    case '2A_Q_summon': {
      const sumKind = meta.summonKind as SummonKindV3;
      const dmgMult = Number(meta.golemBaseMult ?? 1.0);
      const bonusCap = Number(meta.bonusSummonCap ?? 0);
      const totalCap = calcSummonCapacityV3(c.attributes.command, bonusCap);
      const usedCap = state.summons
        .filter(u => u.currentLife > 0)
        .reduce((acc, u) => acc + u.capacityCost, 0);
      const effSlvl = Math.max(1, c.primaryTree.slots.Q.effectiveSlvl);
      const spawned = spawnSummonInstanceV3({
        unitId: `summon:${sumKind}#${state.nextUnitCreationOrder}`,
        ownerId: hero.unitId,
        kind: sumKind,
        creationOrder: state.nextUnitCreationOrder++,
        currentFrame: frame,
        heroLevel: c.level,
        summonSlotEffectiveSlvl: effSlvl,
        whitelist: state.summonWhitelist,
        golemBaseDamageMult: sumKind === 'golem' ? dmgMult : 1.0,
        x: hero.x + 1,
        y: hero.y,
      });
      if (usedCap + spawned.capacityCost <= totalCap) {
        state.summons.push(spawned);
        const uEv = createCombatEventV3(state.seqCounter, {
          frame,
          root: windup.rootSeq,
          parent: windup.castEventSeq,
          depth: 1,
          actor: spawned.unitId,
          owner: hero.unitId,
          target: null,
          action: windup.action.actionId,
          kind: 'unit_spawn',
          tags: ['summon', spawned.kind],
          sourceIds: [],
          flags: [`cap_used:${usedCap + spawned.capacityCost}/${totalCap}`],
        });
        outEvents.push(uEv);
        state.ledger.recordEvent(uEv);
      }
      return true;
    }

    case '2B_T_spawn_corpse': {
      const cx = primaryTarget ? primaryTarget.x : hero.x + 1;
      const cy = primaryTarget ? primaryTarget.y : hero.y;
      cb.spawnCorpseAt(
        cx,
        cy,
        primaryTarget?.unitId ?? 'peeled_elite',
        windup.action.actionId,
        windup.rootSeq,
        windup.castEventSeq,
        1,
        outEvents
      );
      return true;
    }

    case '3A_T_calibrate_heat_25': {
      const prevHeat = hero.heat;
      const added = 25 * Math.max(0, 1 + gainMods.heatGainInc);
      hero.heat = Math.min(100, hero.heat + added);
      maybeGrantS3ASteadyEntryWardV3(state, prevHeat, hero.heat, frame);
      check3AHeatOverloadV3(state, frame);
      if (primaryTarget) {
        recordKeystoneEventAndExecuteV3({
          state,
          frame,
          rng,
          renderQuality,
          eventKind: '3A_heat_gain',
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          depth: 0,
          lockedTarget: primaryTarget,
          outEvents,
          outTriggerContexts,
          cb,
        });
      }
      return true;
    }

    case '3B_T_pull_collapse': {
      const anchorX = primaryTarget ? primaryTarget.x : hero.x + 1;
      const anchorY = primaryTarget ? primaryTarget.y : hero.y;
      for (const enemy of state.enemies) {
        if (enemy.defense.currentLife <= 0) continue;
        if (enemy.isBoss) {
          // ROUTES.md: "首领按击退折算" (+2F next action, 50F non-stacking ICD)
          if (frame >= enemy.ailments.bossKnockbackReadyFrame) {
            enemy.ailments.bossPendingActionPenaltyFrames += BOSS_KNOCKBACK_PENALTY_FRAMES_V3;
            enemy.ailments.bossKnockbackReadyFrame = frame + BOSS_KNOCKBACK_ICD_FRAMES_V3;
          }
        } else {
          const dx = anchorX - enemy.x;
          const dy = anchorY - enemy.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1e-6) {
            const pull = Math.min(2, dist);
            enemy.x += (dx / dist) * pull;
            enemy.y += (dy / dist) * pull;
          }
        }
      }
      return true;
    }

    case '4A_T_parry_50f': {
      rt.buff4AParryUntilFrame = frame + 50;
      return true;
    }

    case '5A_T_decree_move_hammers': {
      if (primaryTarget) {
        primaryTarget.markedUntilFrame = Math.max(
          primaryTarget.markedUntilFrame,
          frame + Math.round(75 * Math.max(0, 1 + gainMods.markDurationInc))
        );
        if (!s4.replaces.has('replace_form.5A_D_fixed_wide_field')) {
          state.fields.moveAllFieldsForSkillTo(
            hero.unitId,
            'holy_crusader.A.P',
            primaryTarget.x,
            primaryTarget.y
          );
        }
      }
      return true;
    }

    case '5A_Q_recall_hammers': {
      const recalled = state.fields.takeAllFieldsForSkill(
        hero.unitId,
        'holy_crusader.A.P',
        frame
      );
      if (recalled.length > 0) {
        if (s4.mechs.has('mech.5A_K2_recall_ward_30s')) {
          hero.currentWard = Math.min(
            c.playerCaps.wardCap,
            hero.currentWard + recalled.length * 0.3 * c.spellScaleS
          );
        }
        if (s4.mechs.has('mech.S5A_recall_mana_3')) {
          hero.currentMana = Math.min(c.maxMana, hero.currentMana + recalled.length * 3);
        }
      }
      const mercAura = getActiveMercenaryTeamAuraEffectV3(
        state.mercenary?.sheet.mercId ?? null,
        Boolean(state.mercenary?.alive)
      );
      const dynMods = computeDynamicRouteHeroModifiersV3({
        compiled: c,
        rt,
        activeBuffUntilByKey: hero.activeBuffUntilByKey,
        frame,
        currentLife: hero.currentLife,
        currentFury: hero.fury,
        currentHeat: hero.heat,
        targetIsMarked: Boolean(primaryTarget && frame < primaryTarget.markedUntilFrame),
      });
      const effs = [
        ...c.effects,
        ...dynMods.extraEffects,
        ...(mercAura ? [mercAura] : []),
      ];
      const effSlvlQ = Math.max(1, c.primaryTree.slots.Q.effectiveSlvl);
      let anyRecallHit = false;
      let firstHitEnemy: EnemyCombatUnitV3 | null = null;

      for (const hField of recalled) {
        // Hits each living enemy along return segment `(hField.x, hField.y) -> (hero.x, hero.y)` within 3 grids at most once per hammer!
        const hitAlongPath = state.enemies
          .filter(
            e =>
              e.defense.currentLife > 0 &&
              pointToSegmentDist2D(e.x, e.y, hField.x, hField.y, hero.x, hero.y) <= 3 + 1e-9
          )
          .sort((a, b) => compareCodePointsV3(a.unitId, b.unitId));

        for (const enemy of hitAlongPath) {
          const res = cb.executeDamageAgainstEnemy({
            state,
            frame,
            rng,
            renderQuality,
            actorId: hero.unitId,
            actorKind: 'hero',
            actorLevel: c.level,
            action: {
              ...windup.action,
              kind: 'direct_hit',
            },
            enemy,
            segmentWeight: 1,
            baseSource: {
              kind: 'spell',
              spellScaleS: c.spellScaleS,
              element: 'magic',
              routeCoeff: 1.0,
            },
            effectiveSlvl: effSlvlQ,
            paidResources: windup.paidActual,
            effects: effs,
            attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
            subConversion: {
              enabledForActor: true,
              authorized: c.secondaryPool.secondaryElement !== null,
              targetElement: c.secondaryPool.secondaryElement,
              secondaryHardPoints: c.secondaryPool.totalHardH,
            },
            personalPiercePctPts: c.personalPiercePctPts,
            activeSunders: c.activeSunders,
            parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 0 },
            actionTargetLohTracker: windup.actionTargetLohEffUsed,
            outEvents,
            outTriggerContexts,
          });
          if (res.isEffectiveHit) {
            anyRecallHit = true;
            if (!firstHitEnemy) firstHitEnemy = enemy;
          }
        }
      }

      if (anyRecallHit && firstHitEnemy) {
        apply5_7ShieldOrHammerSplashIfActiveV3({
          state,
          frame,
          rng,
          renderQuality,
          primaryTarget: firstHitEnemy,
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          outEvents,
          outTriggerContexts,
          cb,
        });
        applyPostPrimarySkillKeystoneAttachV3({
          state,
          frame,
          rng,
          renderQuality,
          slot: 'Q',
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          primaryEnemy: firstHitEnemy,
          outEvents,
          outTriggerContexts,
          cb,
        });
        recordKeystoneEventAndExecuteV3({
          state,
          frame,
          rng,
          renderQuality,
          eventKind: '5A_hammer_hit',
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          depth: 0,
          lockedTarget: firstHitEnemy,
          outEvents,
          outTriggerContexts,
          cb,
        });
      }
      return true;
    }

    case '5B_T_block_20_50f': {
      rt.buff5BShieldBlock20UntilFrame = frame + 50;
      return true;
    }

    case '6A_Q_overload_with_6AR_double_shot': {
      // 6AR 齐鸣: each sentry fires 1.0S light + an extra 0.5S light shot, then dismantles!
      const activeSentries = [...state.sentries]
        .filter(s => frame < s.endFrame)
        .sort((a, b) => a.creationOrder - b.creationOrder);
      state.sentries = [];
      const mercAura = getActiveMercenaryTeamAuraEffectV3(
        state.mercenary?.sheet.mercId ?? null,
        Boolean(state.mercenary?.alive)
      );
      const trapEffs = mercAura
        ? [...state.trapWhitelist.combatEffects, mercAura]
        : state.trapWhitelist.combatEffects;
      let firstSentryHitEnemy: EnemyCombatUnitV3 | null = null;

      for (const s of activeSentries) {
        if (s4.mechs.has('mech.6A_K2_sentry_death_50s')) {
          fireSentryDeathExplosion6AK2V3({
            state,
            frame,
            rng,
            renderQuality,
            trapId: s.trapId,
            x: s.x,
            y: s.y,
            rootSeq: windup.rootSeq,
            parentSeq: windup.castEventSeq,
            outEvents,
            outTriggerContexts,
            cb,
          });
        }
        for (const shotCoeff of [1.0, 0.5]) {
          const targetChoice = selectAllyTargetDeterministicV3(
            s.x,
            s.y,
            state.enemies.map(e => ({
              targetId: e.unitId,
              x: e.x,
              y: e.y,
              isAlive: e.defense.currentLife > 0,
              isMarked: frame < e.markedUntilFrame,
            }))
          );
          const enemy = targetChoice
            ? state.enemies.find(e => e.unitId === targetChoice.targetId)
            : undefined;
          if (!enemy) continue;
          const res = cb.executeDamageAgainstEnemy({
            state,
            frame,
            rng,
            renderQuality,
            actorId: s.trapId,
            actorKind: 'trap',
            actorLevel: c.level,
            action: {
              ...windup.action,
              kind: 'direct_hit',
              routeCoeff: shotCoeff,
              tagProfile: {
                mode: 'trap',
                forms: ['projectile', 'construct'],
                nativeElements: [s.element],
                nature: 'direct',
              },
            },
            enemy,
            segmentWeight: 1,
            baseSource: {
              kind: 'spell',
              spellScaleS: calcHeroBareSpellScaleSV3(c.level),
              element: s.element,
              routeCoeff: shotCoeff,
            },
            effectiveSlvl: s.overloadEffectiveSlvlQ,
            effects: trapEffs,
            personalPiercePctPts: state.trapWhitelist.personalPiercePctPts,
            activeSunders: state.trapWhitelist.activeSunders,
            parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 0 },
            outEvents,
            outTriggerContexts,
          });
          if (res.isEffectiveHit && !firstSentryHitEnemy) {
            firstSentryHitEnemy = enemy;
          }
        }
      }
      if (firstSentryHitEnemy) {
        applyPostPrimarySkillKeystoneAttachV3({
          state,
          frame,
          rng,
          renderQuality,
          slot: 'Q',
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          primaryEnemy: firstSentryHitEnemy,
          outEvents,
          outTriggerContexts,
          cb,
        });
        recordKeystoneEventAndExecuteV3({
          state,
          frame,
          rng,
          renderQuality,
          eventKind: '6A_sentry_hit',
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          depth: 0,
          lockedTarget: firstSentryHitEnemy,
          outEvents,
          outTriggerContexts,
          cb,
        });
      }
      return true;
    }

    case '6B_T_gain_2_charges': {
      hero.charges = Math.min(6, hero.charges + 2);
      return true;
    }

    case '7B_T_next_javelin_return': {
      rt.buff7BNextReturnUntilFrame = frame + 100;
      return true;
    }

    case '8A_T_reposition_nearest_field': {
      if (primaryTarget) {
        state.fields.repositionNearestFieldTo(hero.unitId, primaryTarget.x, primaryTarget.y);
      }
      return true;
    }
  }

  return false;
}

function maybeGrantS3ASteadyEntryWardV3(
  state: CombatSimulationStateV3,
  prevHeat: number,
  nextHeat: number,
  frame: number
): void {
  const rt = state.routeRuntime;
  if (!rt || rt.routeKey !== 'horadric_arcanist.A') return;
  const c = state.hero.compiled;
  const s4 = collectActiveS4EquipmentMechanicsV3(c);
  if (!s4.mechs.has('mech.S3A_enter_steady_ward')) return;
  if (frame < rt.nextS3ASteadyWardReadyFrame) return;
  const low = (rt.mutexNode === 'L' ? 50 : 58) - s4.steadyHeatBandWiden;
  const high = (rt.mutexNode === 'L' ? 90 : 88) + s4.steadyHeatBandWiden;
  const wasIn = prevHeat >= low - 1e-9 && prevHeat <= high + 1e-9;
  const nowIn = nextHeat >= low - 1e-9 && nextHeat <= high + 1e-9;
  if (!wasIn && nowIn) {
    state.hero.currentWard = Math.min(
      c.playerCaps.wardCap,
      state.hero.currentWard + 0.4 * c.spellScaleS
    );
    rt.nextS3ASteadyWardReadyFrame = frame + 25;
  }
}

export function fireSentryDeathExplosion6AK2V3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  trapId: string;
  x: number;
  y: number;
  rootSeq: number | null;
  parentSeq: number | null;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, frame, rng, renderQuality, outEvents, cb } = params;
  const c = state.hero.compiled;
  const targets = state.enemies
    .filter(
      e =>
        e.defense.currentLife > 0 &&
        Math.hypot(e.x - params.x, e.y - params.y) <= 3 + 1e-9
    )
    .sort((a, b) => {
      const da = Math.hypot(a.x - params.x, a.y - params.y);
      const db = Math.hypot(b.x - params.x, b.y - params.y);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    })
    .slice(0, 5);
  if (targets.length === 0) return;

  const mercAura = getActiveMercenaryTeamAuraEffectV3(
    state.mercenary?.sheet.mercId ?? null,
    Boolean(state.mercenary?.alive)
  );
  const trapEffs = mercAura
    ? [...state.trapWhitelist.combatEffects, mercAura]
    : state.trapWhitelist.combatEffects;
  const discardTrig: TriggerSourceEventContextV3[] = [];
  for (const enemy of targets) {
    cb.executeDamageAgainstEnemy({
      state,
      frame,
      rng,
      renderQuality,
      actorId: params.trapId,
      actorKind: 'trap',
      actorLevel: c.level,
      action: {
        actionId: 'item.6A_K2.sentry_death_burst',
        kind: 'direct_hit',
        tagProfile: {
          mode: 'trap',
          forms: ['aoe', 'construct'],
          nativeElements: ['light'],
          nature: 'direct',
        },
        baseSourceKind: 'spell',
        spellElement: 'light',
        routeCoeff: 0.5,
        addedDamageEffectiveness: 0,
        procCoeffOverride: 0,
      },
      enemy,
      segmentWeight: 1,
      baseSource: {
        kind: 'spell',
        spellScaleS: calcHeroBareSpellScaleSV3(c.level),
        element: 'light',
        routeCoeff: 0.5,
      },
      effectiveSlvl: 1,
      effects: trapEffs,
      personalPiercePctPts: state.trapWhitelist.personalPiercePctPts,
      activeSunders: state.trapWhitelist.activeSunders,
      parentEvent:
        params.rootSeq !== null && params.parentSeq !== null
          ? { root: params.rootSeq, parent: params.parentSeq, depth: 1 }
          : null,
      outEvents,
      outTriggerContexts: discardTrig,
    });
  }
}

function check3AHeatOverloadV3(state: CombatSimulationStateV3, frame: number): void {
  const rt = state.routeRuntime;
  if (!rt || rt.routeKey !== 'horadric_arcanist.A') return;
  if (state.hero.heat >= 100 - 1e-9) {
    // ROUTES.md line 54: "3A达到100热强制停25F后回50"
    state.hero.heat = 100;
    state.hero.heatOverloadLockUntilFrame = Math.max(
      state.hero.heatOverloadLockUntilFrame,
      frame + 25
    );
    state.hero.pendingWindup = null;
    rt.heatOverloadResetPending = true;
  }
}

/**
 * Post-impact hook invoked after a standard `direct_hit`, `projectile_batch`, or `overload_sentries`
 * resolves in Phase 2A (`combatLoop.ts`).
 */
export function onStandardRouteActionImpactCompletedV3(params: {
  state: CombatSimulationStateV3;
  windup: PendingHeroActionWindupV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  anyEffectiveHit: boolean;
  anyCritHit?: boolean;
  anyColdPositiveHit?: boolean;
  firstHitConvertedVec?: Vec6 | null;
  hadAnySplitChild?: boolean;
  primaryHitEnemy: EnemyCombatUnitV3 | null;
  unusedSplitBranchesCount?: number;
  aliveEnemiesCountBeforeImpact: number;
  heroEffectsUsed: readonly NormalizedEffectV3[];
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, windup, frame, rng, renderQuality, outEvents, outTriggerContexts, cb } = params;
  const rt = state.routeRuntime;
  if (!rt || !rt.enabled) return;

  const hero = state.hero;
  const c = hero.compiled;
  const act = windup.action;
  const gainMods = getHeroGainModifiers(c.effects, rt.routeKey);
  const s4 = collectActiveS4EquipmentMechanicsV3(c);
  const target =
    params.primaryHitEnemy ??
    state.enemies.find(e => e.defense.currentLife > 0) ??
    null;

  // 1. Reactor heat generation on 3A-P / 3B-P (occurs on spell completion even against immune, per reactor semantics & BUILDS #16)
  if (act.actionId === 'horadric_arcanist.A.P') {
    const prevHeat = hero.heat;
    const low = (rt.mutexNode === 'L' ? 50 : 58) - s4.steadyHeatBandWiden;
    const high = (rt.mutexNode === 'L' ? 90 : 88) + s4.steadyHeatBandWiden;
    const u3AActive = (hero.activeBuffUntilByKey['sustain_U:horadric_arcanist.A'] ?? 0) > frame;
    if (
      u3AActive &&
      prevHeat >= low - 1e-9 &&
      prevHeat <= high + 1e-9 &&
      s4.mechs.has('mech.3A_K1_steady_p_mana_4')
    ) {
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 4);
    }
    const baseHeat = rt.mutexNode === 'L' ? 9 : rt.mutexNode === 'R' ? 18 : 12;
    const gain = baseHeat * Math.max(0, 1 + gainMods.heatGainInc);
    hero.heat = Math.min(100, hero.heat + gain);
    maybeGrantS3ASteadyEntryWardV3(state, prevHeat, hero.heat, frame);
    check3AHeatOverloadV3(state, frame);
    if (target) {
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '3A_heat_gain',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
    }
  } else if (act.actionId === 'horadric_arcanist.B.P') {
    const baseHeat = rt.mutexNode === 'L' ? 25 : 20;
    const gain = baseHeat * Math.max(0, 1 + gainMods.heatGainInc);
    hero.heat = Math.min(100, hero.heat + gain);
    if (target) {
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '3B_heat_spend_or_gain',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
    }
  }

  // 2. 1A-Q Single-target refracted 2nd segment (`单体满3耗尽折射第二段.45 / 1AR .75`)
  if (
    act.routeCustomMeta?.kind === '1A_Q_refract_single' &&
    target &&
    target.defense.currentLife > 0
  ) {
    const secondWeight = Number(act.routeCustomMeta.secondSegmentWeight ?? 0.45);
    cb.executeDamageAgainstEnemy({
      state,
      frame,
      rng,
      renderQuality,
      actorId: hero.unitId,
      actorKind: 'hero',
      actorLevel: c.level,
      action: act,
      enemy: target,
      segmentWeight: secondWeight,
      baseSource: {
        kind: 'spell',
        spellScaleS: c.spellScaleS,
        element: 'light',
        routeCoeff: 1.25,
      },
      effectiveSlvl: c.primaryTree.slots.Q.effectiveSlvl,
      paidResources: windup.paidActual,
      effects: params.heroEffectsUsed,
      attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
      subConversion: {
        enabledForActor: true,
        authorized: c.secondaryPool.secondaryElement !== null,
        targetElement: c.secondaryPool.secondaryElement,
        secondaryHardPoints: c.secondaryPool.totalHardH,
      },
      personalPiercePctPts: c.personalPiercePctPts,
      activeSunders: c.activeSunders,
      parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 0 },
      actionTargetLohTracker: windup.actionTargetLohEffUsed,
      outEvents,
      outTriggerContexts,
    });
  }

  // 3. 1+7 Keystone (`下一P穿2敌，独敌补.6X`) bound at windup start so cross-50F windup & Q29 multi-keystone stay exact
  const ks17Bound = act.routeCustomMeta?.ks17PierceBonus as
    | { amount: number; element: ElementV3; pairCode: string }
    | undefined;
  if (
    ks17Bound &&
    params.anyEffectiveHit &&
    params.aliveEnemiesCountBeforeImpact === 1 &&
    target &&
    target.defense.currentLife > 0
  ) {
    executeKeystoneSpellHitOnEnemyV3({
      state,
      frame,
      rng,
      renderQuality,
      actionId: `keystone.${ks17Bound.pairCode}.lone_bonus`,
      element: ks17Bound.element,
      damageBaseAmount: ks17Bound.amount,
      enemy: target,
      useSummonActor: false,
      rootSeq: windup.rootSeq,
      parentSeq: windup.castEventSeq,
      outEvents,
      outTriggerContexts,
      cb,
    });
  }
  // 3B-D: 20F shutdown after 3B-Q Singularity resolves (even if missed/killed)
  if (
    act.actionId === 'horadric_arcanist.B.Q' &&
    s4.mechs.has('mech.3B_D_extra_heat_shutdown_20f')
  ) {
    hero.heatOverloadLockUntilFrame = Math.max(hero.heatOverloadLockUntilFrame, frame + 20);
  }
  // S7B 4pc (`未分裂的Q返5蓝`)
  if (
    act.actionId === 'valkyrie_ranger.B.Q' &&
    !params.hadAnySplitChild &&
    s4.mechs.has('mech.S7B_unsplit_q_refund_5')
  ) {
    hero.currentMana = Math.min(c.maxMana, hero.currentMana + 5);
  }

  if (!params.anyEffectiveHit || !target) return;

  // MF1B (`冰击回2蓝`, once per root on 1B)
  if (
    rt.routeKey === 'storm_sorcery.B' &&
    params.anyColdPositiveHit &&
    s4.mechs.has('mech.MF1B_cold_hit_mana_2')
  ) {
    hero.currentMana = Math.min(c.maxMana, hero.currentMana + 2);
  }

  // 4. Single-hit-per-root stack gains & special route on-hit mechanics
  switch (act.actionId) {
    case 'storm_sorcery.A.P':
      rt.refractionStacks = Math.min(3, rt.refractionStacks + 1);
      if (params.anyCritHit && s4.mechs.has('mech.MF1A_p_crit_mana_5')) {
        hero.currentMana = Math.min(c.maxMana, hero.currentMana + 5);
      }
      if (s4.mechs.has('mech.S1A_3p_free_q')) {
        rt.s1aPCastCounter += 1;
        if (rt.s1aPCastCounter >= 3) {
          rt.s1aPCastCounter = 0;
          rt.s1aNextQFreeMana = true;
        }
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '1A_arc_bolt_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'storm_sorcery.B.P': {
      // 1B-K2 (`P对燃敌必冻结一次 ICD100F`)
      if (
        s4.mechs.has('mech.1B_K2_p_burn_freeze') &&
        frame >= rt.next1BK2FreezeReadyFrame &&
        target.defense.currentLife > 0 &&
        inspectTargetAilmentModifiersV3(target.ailments, frame).igniteStacksTotal > 0
      ) {
        rt.next1BK2FreezeReadyFrame = frame + 100;
        const chillRes = applyStandaloneAilmentGrantV3({
          frame,
          seqCounter: state.seqCounter,
          parentEvent: { root: windup.rootSeq, seq: windup.castEventSeq, depth: 0 },
          actionId: 'item.1B_K2.burn_freeze',
          grantKind: 'chill',
          baseBOrAmount: 100,
          applicator: buildHeroAilmentApplicatorV3(state, frame),
          targetDef: target.defense,
          targetState: target.ailments,
        });
        outEvents.push(...chillRes.events);
        state.ledger.recordEvents(chillRes.events);
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '1B_frost_or_flame_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }

    case 'storm_sorcery.B.Q':
      // 1B-K1 (`Q附25寒`)
      if (s4.mechs.has('mech.1B_K1_q_chill_25') && target.defense.currentLife > 0) {
        const chillRes = applyStandaloneAilmentGrantV3({
          frame,
          seqCounter: state.seqCounter,
          parentEvent: { root: windup.rootSeq, seq: windup.castEventSeq, depth: 0 },
          actionId: 'item.1B_K1.q_chill_25',
          grantKind: 'chill',
          baseBOrAmount: 25,
          applicator: buildHeroAilmentApplicatorV3(state, frame),
          targetDef: target.defense,
          targetState: target.ailments,
        });
        outEvents.push(...chillRes.events);
        state.ledger.recordEvents(chillRes.events);
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '1B_frost_or_flame_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'necrotic_artifice.A.P':
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '2A_summon_or_bone_carve_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'necrotic_artifice.B.P': {
      // Every 3 effective hits spawns 1 corpse (2B-K2: "P造尸间隔改2击", BUILDS.md #23!)
      const corpseInterval = s4.mechs.has('mech.2B_K2_p_corpse_2hits') ? 2 : 3;
      rt.plagueHitCounter += 1;
      if (rt.plagueHitCounter >= corpseInterval) {
        rt.plagueHitCounter -= corpseInterval;
        cb.spawnCorpseAt(
          target.x,
          target.y,
          target.unitId,
          act.actionId,
          windup.rootSeq,
          windup.castEventSeq,
          1,
          outEvents
        );
      }
      // 2BL (`扩散：毒层≥3时P复制最强一层到相邻2敌，剩余时长减半，禁二次传染`)
      if (rt.mutexNode === 'L') {
        const adj = state.enemies
          .filter(e => e.unitId !== target.unitId && e.defense.currentLife > 0)
          .map(e => ({
            defense: e.defense,
            ailmentState: e.ailments,
            distanceFromPrimary: Math.hypot(e.x - target.x, e.y - target.y),
          }));
        const spreadRes = spreadStrongestPoisonStackV3({
          frame,
          seqCounter: state.seqCounter,
          parentEvent: { root: windup.rootSeq, seq: windup.castEventSeq, depth: 0 },
          ownerId: hero.unitId,
          actionId: act.actionId,
          sourceState: target.ailments,
          adjacentTargets: adj,
          maxRadiusGrids: 3,
          maxTargets: 2,
        });
        outEvents.push(...spreadRes.events);
        state.ledger.recordEvents(spreadRes.events);
        if (spreadRes.partialDotSettlements.length > 0) {
          cb.recordDotSettlements(
            spreadRes.partialDotSettlements,
            windup.rootSeq,
            windup.castEventSeq,
            1,
            outEvents,
            outTriggerContexts
          );
        }
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '2B_plague_needle_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }

    case 'necrotic_artifice.B.Q': {
      // 2B-K1 (`Q额外造地毒场3跳.3S每10F`)
      if (s4.mechs.has('mech.2B_K1_q_poison_field')) {
        for (const delay of [10, 20, 30]) {
          rt.scheduledPulses.push({
            pulseId: rt.nextPulseSeq++,
            pairCode: '6+2',
            pairKey: 'shadow_assassin+necrotic_artifice',
            dueFrame: frame + delay,
            rootSeq: windup.rootSeq,
            parentSeq: windup.castEventSeq,
            centerKind: 'fixed_xy',
            targetId: target.unitId,
            x: target.x,
            y: target.y,
            isAoe: true,
            radiusGrids: 3,
            maxTargets: 5,
            element: 'poison',
            damageAmount: 0.3 * c.spellScaleS,
            actionIdOverride: 'item.2B_K1.poison_field',
          });
        }
      }
      // S2B 4pc (`尸爆传最强毒至邻2敌一次`)
      if (s4.mechs.has('mech.S2B_corpse_spread_poison')) {
        const adj = state.enemies
          .filter(e => e.unitId !== target.unitId && e.defense.currentLife > 0)
          .map(e => ({
            defense: e.defense,
            ailmentState: e.ailments,
            distanceFromPrimary: Math.hypot(e.x - target.x, e.y - target.y),
          }));
        const sp = spreadStrongestPoisonStackV3({
          frame,
          seqCounter: state.seqCounter,
          parentEvent: { root: windup.rootSeq, seq: windup.castEventSeq, depth: 0 },
          ownerId: hero.unitId,
          actionId: 'item.S2B.corpse_spread_poison',
          sourceState: target.ailments,
          adjacentTargets: adj,
          maxRadiusGrids: 3,
          maxTargets: 2,
          minRequiredStacks: 1,
        });
        outEvents.push(...sp.events);
        state.ledger.recordEvents(sp.events);
        if (sp.partialDotSettlements.length > 0) {
          cb.recordDotSettlements(
            sp.partialDotSettlements,
            windup.rootSeq,
            windup.castEventSeq,
            1,
            outEvents,
            outTriggerContexts
          );
        }
      }
      break;
    }

    case 'horadric_arcanist.B.Q': {
      // 3B-K1 (`奇点拉敌2格`)
      if (s4.mechs.has('mech.3B_K1_q_pull_2')) {
        for (const e of state.enemies) {
          if (e.defense.currentLife <= 0 || e.unitId === target.unitId) continue;
          if (e.isBoss) {
            if (frame >= e.ailments.bossKnockbackReadyFrame) {
              e.ailments.bossPendingActionPenaltyFrames += BOSS_KNOCKBACK_PENALTY_FRAMES_V3;
              e.ailments.bossKnockbackReadyFrame = frame + BOSS_KNOCKBACK_ICD_FRAMES_V3;
            }
          } else {
            const dx = target.x - e.x;
            const dy = target.y - e.y;
            const d = Math.hypot(dx, dy);
            if (d > 1e-6 && d <= 5 + 1e-9) {
              const pull = Math.min(2, d);
              e.x += (dx / d) * pull;
              e.y += (dy / d) * pull;
            }
          }
        }
      }
      break;
    }

    case 'zealot_penitent.A.Q': {
      // 4A-K2 (`Q第二段折回.35段`): fires once when final segment of 4A-Q finishes (`remainingSegments <= 1`)
      if (
        windup.remainingSegments <= 1 &&
        s4.mechs.has('mech.4A_K2_q_return_35') &&
        target.defense.currentLife > 0
      ) {
        const discardTrig: TriggerSourceEventContextV3[] = [];
        cb.executeDamageAgainstEnemy({
          state,
          frame,
          rng,
          renderQuality,
          actorId: hero.unitId,
          actorKind: 'hero',
          actorLevel: c.level,
          action: {
            ...act,
            actionId: 'item.4A_K2.whirl_return_35',
            addedDamageEffectiveness: 0,
            procCoeffOverride: 0,
          },
          enemy: target,
          segmentWeight: 0.35,
          baseSource: {
            kind: 'weapon',
            handStats: windup.handStatsSnapshot,
            routeCoeff: act.routeCoeff,
          },
          effectiveSlvl: c.primaryTree.slots.Q.effectiveSlvl,
          effects: params.heroEffectsUsed,
          attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
          personalPiercePctPts: c.personalPiercePctPts,
          activeSunders: c.activeSunders,
          parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 1 },
          outEvents,
          outTriggerContexts: discardTrig,
        });
      }
      break;
    }

    case 'zealot_penitent.A.P':
      // 4A-K1 (`P双手交替时多6怒`)
      if (
        hero.dualWieldAuthorized &&
        c.offHandWeapon.weaponUid &&
        s4.mechs.has('mech.4A_K1_dw_p_fury_6')
      ) {
        hero.fury = Math.min(100, hero.fury + 6 * Math.max(0, 1 + gainMods.furyGainInc));
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '4A_clash_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'holy_crusader.B.P':
      rt.judgmentStacks = Math.min(3, rt.judgmentStacks + 1);
      apply5_7ShieldOrHammerSplashIfActiveV3({
        state,
        frame,
        rng,
        renderQuality,
        primaryTarget: target,
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        outEvents,
        outTriggerContexts,
        cb,
      });
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '5B_shield_bash_or_block',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'holy_crusader.B.Q':
      // 5B-K2 (`满裁决破甲降物抗10持续50F`)
      if (s4.mechs.has('mech.5B_K2_q_shred_phys_10')) {
        for (const e of state.enemies) {
          if (
            e.defense.currentLife > 0 &&
            Math.hypot(e.x - target.x, e.y - target.y) <= 3 + 1e-9
          ) {
            const d = ensureEnemyRouteDebuffV3(rt, e.unitId);
            d.lowerPhysRes10UntilFrame = Math.max(d.lowerPhysRes10UntilFrame, frame + 50);
          }
        }
      }
      apply5_7ShieldOrHammerSplashIfActiveV3({
        state,
        frame,
        rng,
        renderQuality,
        primaryTarget: target,
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        outEvents,
        outTriggerContexts,
        cb,
      });
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '5B_shield_bash_or_block',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'shadow_assassin.A.Q':
      // Standard 6A-Q overload hit -> counts 6A_sentry_hit
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '6A_sentry_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'shadow_assassin.B.Q': {
      // S6B 4pc (`满球释放追击.5W火`)
      if (
        act.routeCustomMeta?.wasFull6ChargesAtStart &&
        s4.mechs.has('mech.S6B_full_charge_50w_fire') &&
        target.defense.currentLife > 0
      ) {
        const discardTrig: TriggerSourceEventContextV3[] = [];
        const wPhys = windup.handStatsSnapshot.physBase * (1 + windup.handStatsSnapshot.localEdRatio);
        cb.executeDamageAgainstEnemy({
          state,
          frame,
          rng,
          renderQuality,
          actorId: hero.unitId,
          actorKind: 'hero',
          actorLevel: c.level,
          action: {
            actionId: 'item.S6B.full_charge_followup',
            kind: 'direct_hit',
            tagProfile: {
              mode: 'attack',
              forms: ['melee', 'martial'],
              nativeElements: ['fire'],
              nature: 'direct',
            },
            baseSourceKind: 'explicit_vec6',
            explicitBaseVec: [0, 0.5 * wPhys, 0, 0, 0, 0],
            routeCoeff: 1,
            addedDamageEffectiveness: 0,
            procCoeffOverride: 0,
          },
          enemy: target,
          segmentWeight: 1,
          baseSource: {
            kind: 'explicit_vec6',
            baseVec: [0, 0.5 * wPhys, 0, 0, 0, 0],
            routeCoeff: 1,
          },
          effectiveSlvl: 1,
          effects: params.heroEffectsUsed,
          attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
          personalPiercePctPts: c.personalPiercePctPts,
          activeSunders: c.activeSunders,
          parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 1 },
          outEvents,
          outTriggerContexts: discardTrig,
        });
      }
      break;
    }

    case 'valkyrie_ranger.A.P': {
      const extraNewTargetAim =
        s4.mechs.has('mech.S7A_new_target_extra_aim') && rt.last7APHitTargetId !== target.unitId
          ? 1
          : 0;
      rt.last7APHitTargetId = target.unitId;
      rt.aimStacks = Math.min(3, rt.aimStacks + 1 + extraNewTargetAim);
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '7A_arrow_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }

    case 'valkyrie_ranger.A.Q': {
      // CATALOG.md line 51 & BUILDS.md #04:
      // "7A-K2另使带火分量的齐射在首个有效落点爆炸一次，3格内至多4敌各受该箭转换后火基础的.35倍，按攻击范围衍生段，效用与proc为0；不再派生"
      const firstFireBase = params.firstHitConvertedVec
        ? params.firstHitConvertedVec[ELEMENT_INDEX_V3.fire]
        : 0;
      if (s4.mechs.has('mech.7A_K2_scatter_and_fire_burst') && firstFireBase > 0) {
        const burstTargets = state.enemies
          .filter(
            e =>
              e.defense.currentLife > 0 &&
              Math.hypot(e.x - target.x, e.y - target.y) <= 3 + 1e-9
          )
          .sort((a, b) => {
            const da = Math.hypot(a.x - target.x, a.y - target.y);
            const db = Math.hypot(b.x - target.x, b.y - target.y);
            return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
          })
          .slice(0, 4);
        const fireBurstBaseVec: Vec6 = [0, 0.35 * firstFireBase, 0, 0, 0, 0];
        const discardTrig: TriggerSourceEventContextV3[] = [];
        for (const bt of burstTargets) {
          cb.executeDamageAgainstEnemy({
            state,
            frame,
            rng,
            renderQuality,
            actorId: hero.unitId,
            actorKind: 'hero',
            actorLevel: c.level,
            action: {
              actionId: 'item.7A_K2.fire_landing_burst',
              kind: 'direct_hit',
              tagProfile: {
                mode: 'attack',
                forms: ['ranged', 'aoe'],
                nativeElements: ['fire'],
                nature: 'direct',
              },
              baseSourceKind: 'explicit_vec6',
              explicitBaseVec: fireBurstBaseVec,
              routeCoeff: 1,
              addedDamageEffectiveness: 0,
              procCoeffOverride: 0,
            },
            enemy: bt,
            segmentWeight: 1,
            baseSource: { kind: 'explicit_vec6', baseVec: fireBurstBaseVec, routeCoeff: 1 },
            effectiveSlvl: 1,
            effects: params.heroEffectsUsed,
            attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
            subConversion: {
              enabledForActor: false,
              authorized: false,
              targetElement: null,
              secondaryHardPoints: 0,
            },
            personalPiercePctPts: c.personalPiercePctPts,
            activeSunders: c.activeSunders,
            parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 1 },
            outEvents,
            outTriggerContexts: discardTrig,
          });
        }
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '7A_arrow_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }

    case 'valkyrie_ranger.B.P': {
      // ROUTES.md: "未用分支积1势/支≤4"; 7BR 回锋: "已集中不产势；单敌每P至少1势"
      let momGain = Math.max(0, params.unusedSplitBranchesCount ?? 0);
      if (rt.mutexNode === 'R' && params.aliveEnemiesCountBeforeImpact === 1) {
        momGain = Math.max(1, momGain);
      }
      rt.momentumStacks = Math.min(4, rt.momentumStacks + momGain);
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '7B_javelin_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }

    case 'valkyrie_ranger.B.Q':
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '7B_javelin_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'primal_druid.B.P':
      rt.last8BPTargetId = target.unitId;
      rt.ferocityStacks = Math.min(4, rt.ferocityStacks + 1);
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '8B_shapeshift_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;

    case 'primal_druid.B.Q': {
      // S8B 4pc (`震地命令狼协击各.25S`)
      if (s4.mechs.has('mech.S8B_slam_wolf_assist_25s') && target.defense.currentLife > 0) {
        const mercAura = getActiveMercenaryTeamAuraEffectV3(
          state.mercenary?.sheet.mercId ?? null,
          Boolean(state.mercenary?.alive)
        );
        const sumEffs = mercAura
          ? [...state.summonWhitelist.combatEffects, mercAura]
          : state.summonWhitelist.combatEffects;
        const bareS = calcHeroBareSpellScaleSV3(c.level);
        const discardTrig: TriggerSourceEventContextV3[] = [];
        for (const wolf of state.summons.filter(s => s.currentLife > 0 && s.kind === 'wolf')) {
          if (target.defense.currentLife <= 0) break;
          cb.executeDamageAgainstEnemy({
            state,
            frame,
            rng,
            renderQuality,
            actorId: wolf.unitId,
            actorKind: 'summon',
            actorLevel: c.level,
            action: {
              actionId: 'item.S8B.wolf_quake_assist',
              kind: 'direct_hit',
              tagProfile: {
                mode: 'summon',
                forms: ['melee', 'construct'],
                nativeElements: ['phys'],
                nature: 'direct',
                extraTags: ['summon_wolf'],
              },
              baseSourceKind: 'explicit_vec6',
              explicitBaseVec: [0.25 * bareS, 0, 0, 0, 0, 0],
              routeCoeff: 1,
              addedDamageEffectiveness: 0,
              procCoeffOverride: 0,
            },
            enemy: target,
            segmentWeight: 1,
            baseSource: {
              kind: 'explicit_vec6',
              baseVec: [0.25 * bareS, 0, 0, 0, 0, 0],
              routeCoeff: 1,
            },
            effectiveSlvl: 1,
            effects: sumEffs,
            personalPiercePctPts: state.summonWhitelist.personalPiercePctPts,
            activeSunders: state.summonWhitelist.activeSunders,
            parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 1 },
            outEvents,
            outTriggerContexts: discardTrig,
          });
        }
      }
      recordKeystoneEventAndExecuteV3({
        state,
        frame,
        rng,
        renderQuality,
        eventKind: '8B_shapeshift_hit',
        rootSeq: windup.rootSeq,
        parentSeq: windup.castEventSeq,
        depth: 0,
        lockedTarget: target,
        outEvents,
        outTriggerContexts,
        cb,
      });
      break;
    }
  }

  // 5. Consume post-hit "next P" / "next Q" attached keystone bonus strikes (`4+6`, `6+4`, `7+4`, `7+5`, `8+4`)
  if (act.skillSlot === 'P' || act.skillSlot === 'Q') {
    applyPostPrimarySkillKeystoneAttachV3({
      state,
      frame,
      rng,
      renderQuality,
      slot: act.skillSlot,
      rootSeq: windup.rootSeq,
      parentSeq: windup.castEventSeq,
      primaryEnemy: target,
      outEvents,
      outTriggerContexts,
      cb,
    });
  }
}

function apply5_7ShieldOrHammerSplashIfActiveV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  primaryTarget: EnemyCombatUnitV3;
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.ksNextHammerOrShieldSplash) return;
  if (params.frame >= rt.ksNextHammerOrShieldSplash.untilFrame) {
    rt.ksNextHammerOrShieldSplash = null;
    return;
  }
  const splash = rt.ksNextHammerOrShieldSplash;
  rt.ksNextHammerOrShieldSplash = null; // Consumed once ("只消耗一次")

  const extras = params.state.enemies
    .filter(e => e.unitId !== params.primaryTarget.unitId && e.defense.currentLife > 0)
    .sort((a, b) => {
      const da = Math.hypot(a.x - params.primaryTarget.x, a.y - params.primaryTarget.y);
      const db = Math.hypot(b.x - params.primaryTarget.x, b.y - params.primaryTarget.y);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    })
    .slice(0, 2);

  for (const ex of extras) {
    executeKeystoneSpellHitOnEnemyV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      actionId: 'keystone.5+7.splash',
      element: splash.element,
      damageBaseAmount: splash.amountEach,
      enemy: ex,
      useSummonActor: false,
      rootSeq: params.rootSeq,
      parentSeq: params.parentSeq,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

function applyPostPrimarySkillKeystoneAttachV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  slot: 'P' | 'Q';
  rootSeq: number;
  parentSeq: number;
  primaryEnemy: EnemyCombatUnitV3;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt) return;

  const resolveAttachTarget = (): EnemyCombatUnitV3 | null => {
    if (params.primaryEnemy.defense.currentLife > 0) return params.primaryEnemy;
    const living = params.state.enemies
      .filter(e => e.defense.currentLife > 0)
      .sort((a, b) => {
        const da = Math.hypot(a.x - params.primaryEnemy.x, a.y - params.primaryEnemy.y);
        const db = Math.hypot(b.x - params.primaryEnemy.x, b.y - params.primaryEnemy.y);
        return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
      });
    return living[0] ?? null;
  };

  if (params.slot === 'P') {
    if (rt.ksNextPBackstabX && params.frame < rt.ksNextPBackstabX.untilFrame) {
      const bs = rt.ksNextPBackstabX;
      rt.ksNextPBackstabX = null;
      const t = resolveAttachTarget();
      if (t) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: 'keystone.4+6.backstab',
          element: bs.element,
          damageBaseAmount: bs.amount,
          enemy: t,
          useSummonActor: false,
          rootSeq: params.rootSeq,
          parentSeq: params.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
    if (rt.ksNextPBonusHalfX && params.frame < rt.ksNextPBonusHalfX.untilFrame) {
      const bh = rt.ksNextPBonusHalfX;
      rt.ksNextPBonusHalfX = null;
      const t = resolveAttachTarget();
      if (t) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: 'keystone.8+4.p_bonus',
          element: bh.element,
          damageBaseAmount: bh.amount,
          enemy: t,
          useSummonActor: false,
          rootSeq: params.rootSeq,
          parentSeq: params.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
    if (
      rt.ksNext3PBonusMagic &&
      params.frame < rt.ksNext3PBonusMagic.untilFrame &&
      rt.ksNext3PBonusMagic.chargesRemaining > 0
    ) {
      const m3 = rt.ksNext3PBonusMagic;
      m3.chargesRemaining -= 1;
      if (m3.chargesRemaining <= 0) rt.ksNext3PBonusMagic = null;
      const t = resolveAttachTarget();
      if (t) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: 'keystone.7+5.p_magic_bonus',
          element: 'magic',
          damageBaseAmount: m3.amount,
          enemy: t,
          useSummonActor: false,
          rootSeq: params.rootSeq,
          parentSeq: params.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
  } else if (params.slot === 'Q') {
    if (rt.ksNextQBonusX && params.frame < rt.ksNextQBonusX.untilFrame) {
      const qx = rt.ksNextQBonusX;
      rt.ksNextQBonusX = null;
      const t = resolveAttachTarget();
      if (t) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: 'keystone.6+4.q_bonus',
          element: qx.element,
          damageBaseAmount: qx.amount,
          enemy: t,
          useSummonActor: false,
          rootSeq: params.rootSeq,
          parentSeq: params.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
    if (rt.ksNextQBonusLifePhys && params.frame < rt.ksNextQBonusLifePhys.untilFrame) {
      const qp = rt.ksNextQBonusLifePhys;
      rt.ksNextQBonusLifePhys = null;
      const t = resolveAttachTarget();
      if (t) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: 'keystone.7+4.q_life_phys',
          element: 'phys',
          damageBaseAmount: qp.amount,
          enemy: t,
          useSummonActor: false,
          rootSeq: params.rootSeq,
          parentSeq: params.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
  }
}

/**
 * Notified when a persistent ground field lands an effective periodic tick in Phase 2B (`5A` hammer or `8A` field).
 */
export function onRoutePersistentFieldEffectiveHitV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  skillId: string;
  enemy: EnemyCombatUnitV3;
  rootSeq: number;
  hitEventSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.enabled) return;

  if (params.skillId === 'holy_crusader.A.P') {
    apply5_7ShieldOrHammerSplashIfActiveV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      primaryTarget: params.enemy,
      rootSeq: params.rootSeq,
      parentSeq: params.hitEventSeq,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
    recordKeystoneEventAndExecuteV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      eventKind: '5A_hammer_hit',
      rootSeq: params.rootSeq,
      parentSeq: params.hitEventSeq,
      depth: 0,
      lockedTarget: params.enemy,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  } else if (
    params.skillId === 'primal_druid.A.P' ||
    params.skillId === 'primal_druid.A.Q'
  ) {
    recordKeystoneEventAndExecuteV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      eventKind: '8A_field_hit',
      rootSeq: params.rootSeq,
      parentSeq: params.hitEventSeq,
      depth: 0,
      lockedTarget: params.enemy,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

/**
 * Notified when an allied summon lands an autonomous effective hit in Phase 2C (`2A_summon_or_bone_carve_hit`).
 */
export function onRouteSummonEffectiveHitV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  enemy: EnemyCombatUnitV3;
  rootSeq: number;
  hitEventSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.enabled) return;
  recordKeystoneEventAndExecuteV3({
    state: params.state,
    frame: params.frame,
    rng: params.rng,
    renderQuality: params.renderQuality,
    eventKind: '2A_summon_or_bone_carve_hit',
    rootSeq: params.rootSeq,
    parentSeq: params.hitEventSeq,
    depth: 0,
    lockedTarget: params.enemy,
    outEvents: params.outEvents,
    outTriggerContexts: params.outTriggerContexts,
    cb: params.cb,
  });
}

/**
 * Notified when an allied sentry lands a periodic shot in Phase 2D (`6A_sentry_hit` + `6+7` sentry return).
 */
export function onRouteSentryShotCompletedV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  trapId: string;
  skillId: string;
  element: ElementV3;
  autoFireCoeff: number;
  autoFireEff: number;
  autoFireSlvlP: number;
  enemy: EnemyCombatUnitV3;
  wasEffectiveHit: boolean;
  rootSeq: number;
  hitEventSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.enabled) return;

  // 6+7 (`下一塔弹或P折返一次`, x0.4 return hit)
  if (params.frame < rt.ksNextSentryOrPReturnUntilFrame && params.enemy.defense.currentLife > 0) {
    rt.ksNextSentryOrPReturnUntilFrame = 0;
    const mercAura = getActiveMercenaryTeamAuraEffectV3(
      params.state.mercenary?.sheet.mercId ?? null,
      Boolean(params.state.mercenary?.alive)
    );
    params.cb.executeDamageAgainstEnemy({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      actorId: params.trapId,
      actorKind: 'trap',
      actorLevel: params.state.hero.compiled.level,
      action: {
        actionId: `sentry_shot_return.${params.skillId}`,
        kind: 'direct_hit',
        tagProfile: {
          mode: 'trap',
          forms: ['projectile', 'construct', 'return'],
          nativeElements: [params.element],
          nature: 'direct',
        },
        baseSourceKind: 'spell',
        spellElement: params.element,
        routeCoeff: params.autoFireCoeff,
        addedDamageEffectiveness: params.autoFireEff,
      },
      enemy: params.enemy,
      segmentWeight: 0.4,
      baseSource: {
        kind: 'spell',
        spellScaleS: calcHeroBareSpellScaleSV3(params.state.hero.compiled.level),
        element: params.element,
        routeCoeff: params.autoFireCoeff,
      },
      effectiveSlvl: params.autoFireSlvlP,
      effects: mercAura
        ? [...params.state.trapWhitelist.combatEffects, mercAura]
        : params.state.trapWhitelist.combatEffects,
      personalPiercePctPts: params.state.trapWhitelist.personalPiercePctPts,
      activeSunders: params.state.trapWhitelist.activeSunders,
      parentEvent: { root: params.rootSeq, parent: params.hitEventSeq, depth: 0 },
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
    });
  }

  if (params.wasEffectiveHit) {
    recordKeystoneEventAndExecuteV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      eventKind: '6A_sentry_hit',
      rootSeq: params.rootSeq,
      parentSeq: params.hitEventSeq,
      depth: 0,
      lockedTarget: params.enemy,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

/**
 * Notified when hero successfully blocks an enemy attack (`5B-U` +1 judgment & `5B` keystone count).
 */
export function onRouteHeroShieldBlockV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  attackerEnemy: EnemyCombatUnitV3;
  blockRootSeq: number;
  blockEventSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.enabled) return;

  if (rt.routeKey === 'holy_crusader.B') {
    const c = params.state.hero.compiled;
    const s4 = collectActiveS4EquipmentMechanicsV3(c);
    const u5BActive =
      (params.state.hero.activeBuffUntilByKey['sustain_U:holy_crusader.B'] ?? 0) > params.frame;
    if (s4.mechs.has('mech.5B_K1_block_2_judgment')) {
      rt.judgmentStacks = Math.min(3, rt.judgmentStacks + 2);
    } else if (u5BActive) {
      rt.judgmentStacks = Math.min(3, rt.judgmentStacks + 1);
    }
    if (s4.mechs.has('mech.S5B_block_free_fast_p')) {
      rt.s5bNextPFreeAndFastUntilFrame = params.frame + 75;
    }
    if (s4.mechs.has('mech.MF5B_block_mana_5')) {
      params.state.hero.currentMana = Math.min(c.maxMana, params.state.hero.currentMana + 5);
    }
    recordKeystoneEventAndExecuteV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      eventKind: '5B_shield_bash_or_block',
      rootSeq: params.blockRootSeq,
      parentSeq: params.blockEventSeq,
      depth: 0,
      lockedTarget: params.attackerEnemy,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

/**
 * Notified when hero's Ward breaks from `> 0` to `0` (`1+5: 破盾放.5X`).
 */
export function onRouteHeroWardBrokenV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  attackerEnemy: EnemyCombatUnitV3;
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || !rt.ksWardBreakBurst) return;
  if (params.frame >= rt.ksWardBreakBurst.untilFrame) {
    rt.ksWardBreakBurst = null;
    return;
  }
  const wb = rt.ksWardBreakBurst;
  rt.ksWardBreakBurst = null;
  executeKeystoneAoeSpellV3({
    state: params.state,
    frame: params.frame,
    rng: params.rng,
    renderQuality: params.renderQuality,
    actionId: 'keystone.1+5.ward_break_burst',
    element: wb.element,
    eachEnemyDamageAmount: wb.amount,
    centerX: params.state.hero.x,
    centerY: params.state.hero.y,
    radiusGrids: 3,
    maxTargets: 3,
    rootSeq: params.rootSeq,
    parentSeq: params.parentSeq,
    outEvents: params.outEvents,
    outTriggerContexts: params.outTriggerContexts,
    cb: params.cb,
  });
}

// ==================== 56 Ordered Dual-Class Keystone Execution Engine (`PAIRS.md`) ====================

function executeKeystoneSpellHitOnEnemyV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  actionId: string;
  element: ElementV3;
  damageBaseAmount: number;
  enemy: EnemyCombatUnitV3;
  useSummonActor: boolean;
  actorIdOverride?: string;
  extraForms?: readonly ActionTagProfileV3['forms'][number][];
  segmentWeight?: number;
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, enemy } = params;
  if (enemy.defense.currentLife <= 0 || params.damageBaseAmount <= 0) return;

  const c = state.hero.compiled;
  const mercAura = getActiveMercenaryTeamAuraEffectV3(
    state.mercenary?.sheet.mercId ?? null,
    Boolean(state.mercenary?.alive)
  );
  const baseVec = zeroVec6();
  baseVec[ELEMENT_INDEX_V3[params.element]] = params.damageBaseAmount;

  // PAIRS.md:
  // "伤害均为一次独立副色触发法术，效用0、G=1、无副转，不继承原技能；注明单位者用相应单位属性且不得触发主人效果"
  const isSummon = params.useSummonActor;
  const actorId =
    params.actorIdOverride ?? (isSummon ? 'wolf_shadow:virtual' : state.hero.unitId);
  const dynHeroMods =
    !isSummon && state.routeRuntime?.enabled
      ? computeDynamicRouteHeroModifiersV3({
          compiled: c,
          rt: state.routeRuntime,
          activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
          frame: params.frame,
          currentLife: state.hero.currentLife,
          currentFury: state.hero.fury,
          currentHeat: state.hero.heat,
          targetIsMarked: params.frame < enemy.markedUntilFrame,
        })
      : null;
  const effects = isSummon
    ? mercAura
      ? [...state.summonWhitelist.combatEffects, mercAura]
      : state.summonWhitelist.combatEffects
    : [
        ...c.effects,
        ...(dynHeroMods ? dynHeroMods.extraEffects : []),
        ...(mercAura ? [mercAura] : []),
      ];

  // Virtual / summon assist NEVER triggers hero `on_hit` (`不得触发主人效果`), so drain into isolated throwaway trigger list if virtual summon!
  const discardTriggerSink: TriggerSourceEventContextV3[] = [];

  params.cb.executeDamageAgainstEnemy({
    state,
    frame: params.frame,
    rng: params.rng,
    renderQuality: params.renderQuality,
    actorId,
    actorKind: isSummon ? 'summon' : 'hero',
    actorLevel: c.level,
    action: {
      actionId: params.actionId,
      kind: 'direct_hit',
      tagProfile: {
        mode: isSummon ? 'summon' : 'spell',
        forms: isSummon
          ? ['melee', 'construct', 'triggered_spell', ...(params.extraForms ?? [])]
          : ['triggered_spell', ...(params.extraForms ?? [])],
        nativeElements: [params.element],
        nature: 'direct',
      },
      baseSourceKind: 'explicit_vec6',
      explicitBaseVec: baseVec,
      routeCoeff: 1,
      addedDamageEffectiveness: 0, // 效用0
      effectiveSlvl: 1, // G=1
    },
    enemy,
    segmentWeight: params.segmentWeight ?? 1,
    baseSource: { kind: 'explicit_vec6', baseVec, routeCoeff: 1 },
    effectiveSlvl: 1,
    effects,
    attributes: isSummon
      ? undefined
      : { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
    subConversion: {
      enabledForActor: false, // 无副转
      authorized: false,
      targetElement: null,
      secondaryHardPoints: 0,
    },
    personalPiercePctPts: isSummon
      ? state.summonWhitelist.personalPiercePctPts
      : c.personalPiercePctPts,
    activeSunders: isSummon ? state.summonWhitelist.activeSunders : c.activeSunders,
    parentEvent: { root: params.rootSeq, parent: params.parentSeq, depth: 1 },
    ancestorKeys: [`action:${params.actionId}`],
    outEvents: params.outEvents,
    outTriggerContexts: isSummon ? discardTriggerSink : params.outTriggerContexts,
  });
}

function executeKeystoneAoeSpellV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  actionId: string;
  element: ElementV3;
  eachEnemyDamageAmount: number;
  centerX: number;
  centerY: number;
  radiusGrids?: number;
  maxTargets?: number;
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rad = params.radiusGrids ?? 3;
  const maxT = params.maxTargets ?? 3;
  const targets = params.state.enemies
    .filter(
      e =>
        e.defense.currentLife > 0 &&
        Math.hypot(e.x - params.centerX, e.y - params.centerY) <= rad + 1e-9
    )
    .sort((a, b) => {
      const da = Math.hypot(a.x - params.centerX, a.y - params.centerY);
      const db = Math.hypot(b.x - params.centerX, b.y - params.centerY);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    })
    .slice(0, maxT);

  for (const enemy of targets) {
    executeKeystoneSpellHitOnEnemyV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      actionId: params.actionId,
      element: params.element,
      damageBaseAmount: params.eachEnemyDamageAmount,
      enemy,
      useSummonActor: false,
      extraForms: ['aoe'],
      rootSeq: params.rootSeq,
      parentSeq: params.parentSeq,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

function executeKeystoneChain1SpellV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  actionId: string;
  element: ElementV3;
  primaryBaseAmountX: number;
  primaryTarget: EnemyCombatUnitV3;
  allowChainHop: boolean;
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  executeKeystoneSpellHitOnEnemyV3({
    state: params.state,
    frame: params.frame,
    rng: params.rng,
    renderQuality: params.renderQuality,
    actionId: params.actionId,
    element: params.element,
    damageBaseAmount: params.primaryBaseAmountX,
    enemy: params.primaryTarget,
    useSummonActor: false,
    extraForms: ['projectile', 'chain'],
    segmentWeight: 1.0,
    rootSeq: params.rootSeq,
    parentSeq: params.parentSeq,
    outEvents: params.outEvents,
    outTriggerContexts: params.outTriggerContexts,
    cb: params.cb,
  });

  if (!params.allowChainHop) return;
  const hopCand = params.state.enemies
    .filter(
      e =>
        e.unitId !== params.primaryTarget.unitId &&
        e.defense.currentLife > 0 &&
        Math.hypot(e.x - params.primaryTarget.x, e.y - params.primaryTarget.y) <= 3 + 1e-9
    )
    .sort((a, b) => {
      const da = Math.hypot(a.x - params.primaryTarget.x, a.y - params.primaryTarget.y);
      const db = Math.hypot(b.x - params.primaryTarget.x, b.y - params.primaryTarget.y);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    })[0];

  if (hopCand) {
    executeKeystoneSpellHitOnEnemyV3({
      state: params.state,
      frame: params.frame,
      rng: params.rng,
      renderQuality: params.renderQuality,
      actionId: params.actionId,
      element: params.element,
      damageBaseAmount: params.primaryBaseAmountX,
      enemy: hopCand,
      useSummonActor: false,
      extraForms: ['projectile', 'chain'],
      segmentWeight: 0.8, // COMBAT.md chain hop x0.8
      rootSeq: params.rootSeq,
      parentSeq: params.parentSeq,
      outEvents: params.outEvents,
      outTriggerContexts: params.outTriggerContexts,
      cb: params.cb,
    });
  }
}

function reduceTacticalCooldownFloor1FV3(
  state: CombatSimulationStateV3,
  frame: number,
  deltaFrames: number
): void {
  const c = state.hero.compiled;
  const tId = `${c.primaryMastery}.${c.routeBranch}.T`;
  const curReady = state.hero.cooldownReadyByAction[tId] ?? 0;
  // PAIRS.md: "减冷却不低于剩1F"
  if (curReady > frame + 1) {
    state.hero.cooldownReadyByAction[tId] = Math.max(frame + 1, curReady - deltaFrames);
  }
}

function buildHeroAilmentApplicatorV3(
  state: CombatSimulationStateV3,
  frame: number
): AilmentApplicatorStatsV3 {
  const c = state.hero.compiled;
  const dynMods = state.routeRuntime?.enabled
    ? computeDynamicRouteHeroModifiersV3({
        compiled: c,
        rt: state.routeRuntime,
        activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
        frame,
        currentLife: state.hero.currentLife,
        currentFury: state.hero.fury,
        currentHeat: state.hero.heat,
        targetIsMarked: false,
      })
    : null;
  return {
    actorId: state.hero.unitId,
    ownerId: state.hero.unitId,
    actorKind: 'hero',
    actorLevel: c.level,
    effects: dynMods && dynMods.extraEffects.length > 0 ? [...c.effects, ...dynMods.extraEffects] : c.effects,
    personalPiercePctPts: c.personalPiercePctPts,
    activeSunders: c.activeSunders,
  };
}

function payHeroCurrentLifeRatioLeaveOneV3(
  state: CombatSimulationStateV3,
  frame: number,
  ratioOfCurrentLife: number,
  actionId: string,
  rootSeq: number,
  parentSeq: number,
  outEvents: CombatEventV3[]
): number {
  const hero = state.hero;
  const want = hero.currentLife * ratioOfCurrentLife;
  const maxPayable = Math.max(0, hero.currentLife - 1);
  const actualPaid = Math.min(want, maxPayable);
  if (actualPaid > 0) {
    hero.currentLife = Math.max(1, hero.currentLife - actualPaid);
    const s4 = collectActiveS4EquipmentMechanicsV3(hero.compiled);
    if (s4.lifePaidToWardRatio > 0) {
      hero.currentWard = Math.min(
        hero.compiled.playerCaps.wardCap,
        hero.currentWard + actualPaid * s4.lifePaidToWardRatio
      );
    }
    const pEv = createCombatEventV3(state.seqCounter, {
      frame,
      root: rootSeq,
      parent: parentSeq,
      depth: 1,
      actor: hero.unitId,
      owner: hero.unitId,
      target: hero.unitId,
      action: actionId,
      kind: 'resource_paid',
      tags: ['resource_paid', 'keystone_life_cost'],
      sourceIds: [],
      paid: { life: actualPaid },
      flags: [`life:${actualPaid.toFixed(4)}`],
    });
    outEvents.push(pEv);
    state.ledger.recordEvent(pEv);
  }
  return actualPaid;
}

/**
 * Processes due scheduled delayed keystone traps/marks/pulses in Phase 2 (`combatLoop.ts`).
 */
export function processScheduledKeystonePulsesPhase2V3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const rt = params.state.routeRuntime;
  if (!rt || rt.scheduledPulses.length === 0) return;

  const due: ScheduledKeystonePulseV3[] = [];
  const pending: ScheduledKeystonePulseV3[] = [];
  for (const p of rt.scheduledPulses) {
    if (params.frame >= p.dueFrame) due.push(p);
    else pending.push(p);
  }
  rt.scheduledPulses = pending;
  if (due.length === 0) return;

  due.sort((a, b) => (a.dueFrame !== b.dueFrame ? a.dueFrame - b.dueFrame : a.pulseId - b.pulseId));

  for (const pulse of due) {
    const actId = pulse.actionIdOverride ?? `keystone.${pulse.pairCode}.pulse`;
    let cx = pulse.x;
    let cy = pulse.y;
    let lockedEnemy: EnemyCombatUnitV3 | undefined = undefined;

    if (pulse.centerKind === 'hero') {
      cx = params.state.hero.x;
      cy = params.state.hero.y;
    } else if (pulse.centerKind === 'target') {
      lockedEnemy =
        (pulse.targetId
          ? params.state.enemies.find(
              e => e.unitId === pulse.targetId && e.defense.currentLife > 0
            )
          : undefined) ??
        params.state.enemies.find(e => e.defense.currentLife > 0);
      if (lockedEnemy) {
        cx = lockedEnemy.x;
        cy = lockedEnemy.y;
      }
    }

    if (pulse.isAoe) {
      executeKeystoneAoeSpellV3({
        state: params.state,
        frame: params.frame,
        rng: params.rng,
        renderQuality: params.renderQuality,
        actionId: actId,
        element: pulse.element,
        eachEnemyDamageAmount: pulse.damageAmount,
        centerX: cx,
        centerY: cy,
        radiusGrids: pulse.radiusGrids,
        maxTargets: pulse.maxTargets,
        rootSeq: pulse.rootSeq,
        parentSeq: pulse.parentSeq,
        outEvents: params.outEvents,
        outTriggerContexts: params.outTriggerContexts,
        cb: params.cb,
      });
    } else {
      const singleTarget =
        lockedEnemy ??
        params.state.enemies
          .filter(e => e.defense.currentLife > 0)
          .sort((a, b) => {
            const da = Math.hypot(a.x - cx, a.y - cy);
            const db = Math.hypot(b.x - cx, b.y - cy);
            return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
          })[0];
      if (singleTarget) {
        executeKeystoneSpellHitOnEnemyV3({
          state: params.state,
          frame: params.frame,
          rng: params.rng,
          renderQuality: params.renderQuality,
          actionId: actId,
          element: pulse.element,
          damageBaseAmount: pulse.damageAmount,
          enemy: singleTarget,
          useSummonActor: false,
          rootSeq: pulse.rootSeq,
          parentSeq: pulse.parentSeq,
          outEvents: params.outEvents,
          outTriggerContexts: params.outTriggerContexts,
          cb: params.cb,
        });
      }
    }
  }
}

/**
 * Advances active keystone milestone counters on a depth-0 root event and executes any keystone
 * that reaches 3 (`PAIRS.md §基石表读法`, all 56 cells!).
 */
export function recordKeystoneEventAndExecuteV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  eventKind: KeystoneCountingRuleKindV3;
  rootSeq: number;
  parentSeq: number;
  depth: number;
  lockedTarget: EnemyCombatUnitV3 | null;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, frame, rng, renderQuality, outEvents, outTriggerContexts, cb } = params;
  const rt = state.routeRuntime;
  if (!rt || !rt.enabled || params.depth !== 0) return;

  const hero = state.hero;
  const c = hero.compiled;
  const livingEnemies = state.enemies.filter(e => e.defense.currentLife > 0);

  const firedTrackers = tryAdvanceKeystoneMilestoneV3({
    rt,
    primaryMastery: c.primaryMastery,
    routeBranch: c.routeBranch,
    eventKind: params.eventKind,
    frame,
    rootSeq: params.rootSeq,
    depth: params.depth,
    hasAnyLivingEnemy: livingEnemies.length > 0,
    canConsumeTriggerBudget: () =>
      state.triggers.canReserveOneOwnerBudget(hero.unitId, params.rootSeq, frame),
    consumeTriggerBudget: () => {
      state.triggers.consumeOneOwnerBudget(hero.unitId, params.rootSeq, frame);
    },
  });

  if (firedTrackers.length === 0) return;

  // Target lock: "触发锁定该事件目标，缺失寻最近活敌"
  const resolvedTarget =
    (params.lockedTarget && params.lockedTarget.defense.currentLife > 0
      ? params.lockedTarget
      : null) ??
    [...livingEnemies].sort((a, b) => {
      const da = Math.hypot(a.x - hero.x, a.y - hero.y);
      const db = Math.hypot(b.x - hero.x, b.y - hero.y);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    })[0];

  if (!resolvedTarget) return;

  for (const tr of firedTrackers) {
    executeSingleKeystoneCell56V3({
      state,
      rt,
      tracker: tr,
      frame,
      rng,
      renderQuality,
      target: resolvedTarget,
      livingEnemies,
      rootSeq: params.rootSeq,
      parentSeq: params.parentSeq,
      outEvents,
      outTriggerContexts,
      cb,
    });
  }
}

function executeSingleKeystoneCell56V3(params: {
  state: CombatSimulationStateV3;
  rt: RouteCombatRuntimeV3;
  tracker: KeystoneTrackerEntryV3;
  frame: number;
  rng: IsolatedRngBankV3;
  renderQuality: RenderQualityTierV3;
  target: EnemyCombatUnitV3;
  livingEnemies: readonly EnemyCombatUnitV3[];
  rootSeq: number;
  parentSeq: number;
  outEvents: CombatEventV3[];
  outTriggerContexts: TriggerSourceEventContextV3[];
  cb: CombatKernelCallbacksV3;
}): void {
  const { state, rt, tracker, frame, rng, renderQuality, target, livingEnemies, outEvents, outTriggerContexts, cb } = params;
  const hero = state.hero;
  const c = hero.compiled;
  const ks = tracker.entry;
  const bp = ks.blueprint;
  const X = ks.baseAmountX;
  const elem = ks.effectiveElement;
  const buffDur = getKeystoneBuffDurationV3(); // 50F
  const ksActionId = bp.definitionId;
  const gainMods = getHeroGainModifiers(c.effects, `${c.primaryMastery}.${c.routeBranch}`);

  const getNearestAliveSummonActorId = (): { actorId: string; hasRealSummon: boolean } => {
    const aliveS = state.summons.filter(s => s.currentLife > 0);
    if (aliveS.length === 0) {
      return { actorId: 'wolf_shadow:virtual', hasRealSummon: false };
    }
    aliveS.sort((a, b) => {
      const da = Math.hypot(a.x - target.x, a.y - target.y);
      const db = Math.hypot(b.x - target.x, b.y - target.y);
      return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
    });
    return { actorId: aliveS[0].unitId, hasRealSummon: true };
  };

  const fireActorId =
    bp.pairCode === '2+8' || bp.pairCode === '5+8'
      ? getNearestAliveSummonActorId().actorId
      : bp.usesSummonOrWolfShadowActor
        ? 'wolf_shadow:virtual'
        : hero.unitId;

  const ksFireEv = createCombatEventV3(state.seqCounter, {
    frame,
    root: params.rootSeq,
    parent: params.parentSeq,
    depth: 1,
    actor: fireActorId,
    owner: hero.unitId,
    target: target.unitId,
    action: ksActionId,
    kind: 'keystone_fire',
    tags: ['keystone', bp.pairKey, bp.pairCode, elem],
    sourceIds: [bp.definitionId],
    flags: [`X:${X.toFixed(4)}`, `icd:25`],
  });
  outEvents.push(ksFireEv);
  state.ledger.recordEvent(ksFireEv);

  const applyStandaloneDotOrState = (
    grantKind: 'poison' | 'bleed' | 'chill' | 'shock',
    amount: number,
    enemy: EnemyCombatUnitV3
  ) => {
    const res = applyStandaloneAilmentGrantV3({
      frame,
      seqCounter: state.seqCounter,
      parentEvent: { root: params.rootSeq, seq: ksFireEv.seq, depth: 1 },
      actionId: ksActionId,
      grantKind,
      baseBOrAmount: amount,
      applicator: buildHeroAilmentApplicatorV3(state, frame),
      targetDef: enemy.defense,
      targetState: enemy.ailments,
    });
    outEvents.push(...res.events);
    state.ledger.recordEvents(res.events);
    if (res.partialDotSettlements.length > 0) {
      cb.recordDotSettlements(
        res.partialDotSettlements,
        params.rootSeq,
        ksFireEv.seq,
        1,
        outEvents,
        outTriggerContexts
      );
    }
  };


  switch (bp.pairCode) {
    // ==================== Row 1: 主 1 ====================
    case '1+2': { // 骨桩折射X至另一敌，独敌回击.8X
      const other = livingEnemies
        .filter(e => e.unitId !== target.unitId)
        .sort((a, b) => {
          const da = Math.hypot(a.x - target.x, a.y - target.y);
          const db = Math.hypot(b.x - target.x, b.y - target.y);
          return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
        })[0];
      if (other) {
        executeKeystoneSpellHitOnEnemyV3({
          state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
          damageBaseAmount: X, enemy: other, useSummonActor: false,
          rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
        });
      } else {
        executeKeystoneSpellHitOnEnemyV3({
          state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
          damageBaseAmount: 0.8 * X, enemy: target, useSummonActor: false,
          rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
        });
      }
      break;
    }

    case '1+3': { // 下一法术−2F并回5蓝
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 5);
      rt.ksNextSpellMinus2FUntilFrame = frame + buffDur;
      break;
    }

    case '1+4': { // 付2%当前血放范围X，留1血
      payHeroCurrentLifeRatioLeaveOneV3(state, frame, 0.02, ksActionId, params.rootSeq, ksFireEv.seq, outEvents);
      executeKeystoneAoeSpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        eachEnemyDamageAmount: 0.65 * X, centerX: target.x, centerY: target.y,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '1+5': { // 得X盾，破盾放.5X
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + X);
      rt.ksWardBreakBurst = { amount: 0.5 * X, element: elem, untilFrame: frame + buffDur };
      break;
    }

    case '1+6': { // 落延迟10F雷印范围X (fixed light)
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '1+6',
        pairKey: bp.pairKey,
        dueFrame: frame + 10,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: 'target',
        targetId: target.unitId,
        x: target.x,
        y: target.y,
        isAoe: true,
        radiusGrids: 3,
        maxTargets: 3,
        element: 'light',
        damageAmount: 0.65 * X,
      });
      break;
    }

    case '1+7': { // 下一P穿2敌，独敌补.6X
      rt.ksNextPPierce2 = { amount: 0.6 * X, element: elem, pairCode: '1+7', untilFrame: frame + buffDur };
      break;
    }

    case '1+8': { // 脚下风圈2次.5X间隔10F
      executeKeystoneAoeSpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        eachEnemyDamageAmount: 0.5 * X, centerX: hero.x, centerY: hero.y,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '1+8',
        pairKey: bp.pairKey,
        dueFrame: frame + 10,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: 'hero',
        targetId: null,
        x: hero.x,
        y: hero.y,
        isAoe: true,
        radiusGrids: 3,
        maxTargets: 3,
        element: elem,
        damageAmount: 0.5 * X,
      });
      break;
    }

    // ==================== Row 2: 主 2 ====================
    case '2+1': { // 主目标电击X跳1
      executeKeystoneChain1SpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
        primaryBaseAmountX: X, primaryTarget: target, allowChainHop: true,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '2+3': { // 下一次Q免蓝，T减10F
      rt.ksNextQFreeManaUntilFrame = frame + buffDur;
      reduceTacticalCooldownFloor1FV3(state, frame, 10);
      break;
    }

    case '2+4': { // 召唤回10%血且目标流血一次按X
      for (const s of state.summons) {
        if (s.currentLife > 0) {
          s.currentLife = Math.min(s.maxLife, s.currentLife + s.maxLife * 0.10);
        }
      }
      applyStandaloneDotOrState('bleed', X, target);
      break;
    }

    case '2+5': { // 我方最残单位得X盾
      let lowestRatio = hero.currentLife / Math.max(1, c.maxLife);
      let lowestSummonIdx = -1;
      let lowestIsMerc = false;
      for (let i = 0; i < state.summons.length; i++) {
        const s = state.summons[i];
        if (s.currentLife > 0) {
          const r = s.currentLife / Math.max(1, s.maxLife);
          if (r < lowestRatio - 1e-9) {
            lowestRatio = r;
            lowestSummonIdx = i;
            lowestIsMerc = false;
          }
        }
      }
      if (state.mercenary && state.mercenary.alive && state.mercenary.currentLife > 0) {
        const mr = state.mercenary.currentLife / Math.max(1, state.mercenary.sheet.maxLife);
        if (mr < lowestRatio - 1e-9) {
          lowestRatio = mr;
          lowestSummonIdx = -1;
          lowestIsMerc = true;
        }
      }
      if (lowestSummonIdx >= 0) {
        const s = state.summons[lowestSummonIdx];
        const sWardCap = s.wardCap ?? s.maxLife * 0.5;
        s.currentWard = Math.min(sWardCap, (s.currentWard ?? 0) + X);
      } else {
        // Hero or mercenary without ward pool (same fallback as 6+5: grant Ward to hero)
        void lowestIsMerc;
        hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + X);
      }
      break;
    }

    case '2+6': { // 尸旁布雷15F后范围X ("无尸时落雷在目标处")
      const corpse = state.corpses[0];
      const mx = corpse ? corpse.x : target.x;
      const my = corpse ? corpse.y : target.y;
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '2+6',
        pairKey: bp.pairKey,
        dueFrame: frame + 15,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: corpse ? 'fixed_xy' : 'target',
        targetId: corpse ? null : target.unitId,
        x: mx,
        y: my,
        isAoe: true,
        radiusGrids: 3,
        maxTargets: 3,
        element: elem,
        damageAmount: 0.65 * X,
      });
      break;
    }

    case '2+7': { // 骨矢X穿刺100%一次
      const spatialTargets: ProjectileSpatialTargetV3[] = state.enemies.map(e => ({
        targetId: e.unitId,
        x: e.x,
        y: e.y,
        isAlive: () => e.defense.currentLife > 0,
      }));
      resolveProjectileBatchV3(
        {
          batchId: `ks_2_7@${frame}#${ksFireEv.seq}`,
          originX: hero.x,
          originY: hero.y,
          requestedProjectileCount: 1,
          pierceChanceRatio: 1.0,
          maxPierces: 3,
          rng: rng.combat,
          onCollision: col => {
            const hitE = state.enemies.find(e => e.unitId === col.targetId);
            if (!hitE || hitE.defense.currentLife <= 0) return;
            executeKeystoneSpellHitOnEnemyV3({
              state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
              damageBaseAmount: X, enemy: hitE, useSummonActor: false,
              extraForms: ['projectile', ...col.extraFormTags],
              segmentWeight: col.segmentWeight,
              rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
            });
          },
        },
        spatialTargets
      );
      break;
    }

    case '2+8': { // 最近召唤协击X并标记
      const { actorId } = getNearestAliveSummonActorId();
      target.markedUntilFrame = Math.max(
        target.markedUntilFrame,
        frame + Math.round(75 * Math.max(0, 1 + gainMods.markDurationInc))
      );
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: X, enemy: target, useSummonActor: true, actorIdOverride: actorId,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    // ==================== Row 3: 主 3 ====================
    case '3+1': { // 热≥50放电X，否则回8蓝
      if (hero.heat >= 50 - 1e-9) {
        executeKeystoneSpellHitOnEnemyV3({
          state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
          damageBaseAmount: X, enemy: target, useSummonActor: false,
          rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
        });
      } else {
        hero.currentMana = Math.min(c.maxMana, hero.currentMana + 8);
      }
      break;
    }

    case '3+2': { // 造1尸并在目标施毒按X
      cb.spawnCorpseAt(target.x, target.y, target.unitId, ksActionId, params.rootSeq, ksFireEv.seq, 1, outEvents);
      applyStandaloneDotOrState('poison', X, target);
      break;
    }

    case '3+4': { // 消10热换X盾，不足不消改.3X盾
      if (hero.heat >= 10 - 1e-9) {
        hero.heat = Math.max(0, hero.heat - 10);
        hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + X);
      } else {
        hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + 0.3 * X);
      }
      break;
    }

    case '3+5': { // 余热光环全队回5蓝得.4X盾
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 5);
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + 0.4 * X);
      break;
    }

    case '3+6': { // 下一泄热附延迟5F范围X
      rt.ksNextHeatVentDelayedAoe = {
        amountX: X,
        element: elem,
        pairCode: '3+6',
        pairKey: bp.pairKey,
        untilFrame: frame + buffDur,
      };
      break;
    }

    case '3+7': { // 轨迹贯穿2敌各.7X
      const hits2 = [...livingEnemies]
        .sort((a, b) => {
          const da = Math.hypot(a.x - hero.x, a.y - hero.y);
          const db = Math.hypot(b.x - hero.x, b.y - hero.y);
          return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
        })
        .slice(0, 2);
      for (const e2 of hits2) {
        executeKeystoneSpellHitOnEnemyV3({
          state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
          damageBaseAmount: 0.7 * X, enemy: e2, useSummonActor: false, extraForms: ['projectile'],
          rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
        });
      }
      break;
    }

    case '3+8': { // 留下3跳火场各.35X间隔10F
      executeKeystoneAoeSpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'fire',
        eachEnemyDamageAmount: 0.35 * X, centerX: target.x, centerY: target.y,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      for (const delay of [10, 20]) {
        rt.scheduledPulses.push({
          pulseId: rt.nextPulseSeq++,
          pairCode: '3+8',
          pairKey: bp.pairKey,
          dueFrame: frame + delay,
          rootSeq: params.rootSeq,
          parentSeq: ksFireEv.seq,
          centerKind: 'fixed_xy',
          targetId: target.unitId,
          x: target.x,
          y: target.y,
          isAoe: true,
          radiusGrids: 3,
          maxTargets: 3,
          element: 'fire',
          damageAmount: 0.35 * X,
        });
      }
      break;
    }

    // ==================== Row 4: 主 4 ====================
    case '4+1': { // 近敌链电X跳1
      executeKeystoneChain1SpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
        primaryBaseAmountX: X, primaryTarget: target, allowChainHop: true,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '4+2': { // 击中者施毒按X并授权汲取50F
      applyStandaloneDotOrState('poison', X, target);
      rt.ksDotLeech50FUntilFrame = frame + buffDur;
      break;
    }

    case '4+3': { // 下次Q后摇−2F，回5%血
      rt.ksNextQMinus2FUntilFrame = frame + buffDur;
      const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, frame);
      hero.currentLife = Math.min(
        c.maxLife,
        hero.currentLife + c.maxLife * 0.05 * heroMods.antiHealMultiplier
      );
      break;
    }

    case '4+5': { // 全队护甲+20%，本人得.5X盾
      rt.ks45ArmorBonus20UntilFrame = Math.max(rt.ks45ArmorBonus20UntilFrame, frame + buffDur);
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + 0.5 * X);
      break;
    }

    case '4+6': { // 下次P附背刺X
      rt.ksNextPBackstabX = { amount: X, element: elem, untilFrame: frame + buffDur };
      break;
    }

    case '4+7': { // 向前扇面3弹各.6X不重叠
      const spatialTargets: ProjectileSpatialTargetV3[] = state.enemies.map(e => ({
        targetId: e.unitId,
        x: e.x,
        y: e.y,
        isAlive: () => e.defense.currentLife > 0,
      }));
      resolveProjectileBatchV3(
        {
          batchId: `ks_4_7@${frame}#${ksFireEv.seq}`,
          originX: hero.x,
          originY: hero.y,
          requestedProjectileCount: 3,
          specialScatterAuthorized: false,
          rng: rng.combat,
          onCollision: col => {
            const hitE = state.enemies.find(e => e.unitId === col.targetId);
            if (!hitE || hitE.defense.currentLife <= 0) return;
            executeKeystoneSpellHitOnEnemyV3({
              state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
              damageBaseAmount: 0.6 * X, enemy: hitE, useSummonActor: false,
              extraForms: ['projectile'],
              segmentWeight: col.segmentWeight,
              rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
            });
          },
        },
        spatialTargets
      );
      break;
    }

    case '4+8': { // 召狼影协击X，返5怒或2%血
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: X, enemy: target, useSummonActor: true, actorIdOverride: 'wolf_shadow:virtual',
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      if (c.routeBranch === 'A') {
        hero.fury = Math.min(100, hero.fury + 5 * Math.max(0, 1 + gainMods.furyGainInc));
      } else {
        const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, frame);
        hero.currentLife = Math.min(
          c.maxLife,
          hero.currentLife + c.maxLife * 0.02 * heroMods.antiHealMultiplier
        );
      }
      break;
    }

    // ==================== Row 5: 主 5 ====================
    case '5+1': { // 目标寒量+50并冰击.6X
      applyStandaloneDotOrState('chill', 50, target);
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'cold',
        damageBaseAmount: 0.6 * X, enemy: target, useSummonActor: false,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '5+2': { // 目标腐蚀降毒抗6并范围X
      const debuff = ensureEnemyRouteDebuffV3(rt, target.unitId);
      debuff.lowerPoisonRes6UntilFrame = Math.max(debuff.lowerPoisonRes6UntilFrame, frame + buffDur);
      executeKeystoneAoeSpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        eachEnemyDamageAmount: 0.65 * X, centerX: target.x, centerY: target.y,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '5+3': { // T减20F，得.6X盾
      reduceTacticalCooldownFloor1FV3(state, frame, 20);
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + 0.6 * X);
      break;
    }

    case '5+4': { // 下次受攻击额外反伤X
      rt.ksNextHitExtraReflect = { amount: X, untilFrame: frame + buffDur };
      break;
    }

    case '5+6': { // 目标脚下哨印2射各.5X间隔12F
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: 0.5 * X, enemy: target, useSummonActor: false,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '5+6',
        pairKey: bp.pairKey,
        dueFrame: frame + 12,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: 'target',
        targetId: target.unitId,
        x: target.x,
        y: target.y,
        isAoe: false,
        radiusGrids: 3,
        maxTargets: 1,
        element: elem,
        damageAmount: 0.5 * X,
      });
      break;
    }

    case '5+7': { // 下一锤或盾波多命中2敌各.6X
      rt.ksNextHammerOrShieldSplash = {
        amountEach: 0.6 * X,
        element: elem,
        untilFrame: frame + buffDur,
      };
      break;
    }

    case '5+8': { // 护卫协击X并分担10% ("缺召唤时狼影为一次虚拟召唤协击，不常驻、不占槽、不分担")
      const { actorId, hasRealSummon } = getNearestAliveSummonActorId();
      if (hasRealSummon) {
        rt.ksDamageSharingBonus10UntilFrame = frame + buffDur;
      }
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: X, enemy: target, useSummonActor: true, actorIdOverride: actorId,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    // ==================== Row 6: 主 6 ====================
    case '6+1': { // 电印X并附1感电
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
        damageBaseAmount: X, enemy: target, useSummonActor: false,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      applyStandaloneDotOrState('shock', 1, target);
      break;
    }

    case '6+2': { // 毒雾3跳各.35X间隔10F
      executeKeystoneAoeSpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'poison',
        eachEnemyDamageAmount: 0.35 * X, centerX: target.x, centerY: target.y,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      for (const delay of [10, 20]) {
        rt.scheduledPulses.push({
          pulseId: rt.nextPulseSeq++,
          pairCode: '6+2',
          pairKey: bp.pairKey,
          dueFrame: frame + delay,
          rootSeq: params.rootSeq,
          parentSeq: ksFireEv.seq,
          centerKind: 'fixed_xy',
          targetId: target.unitId,
          x: target.x,
          y: target.y,
          isAoe: true,
          radiusGrids: 3,
          maxTargets: 3,
          element: 'poison',
          damageAmount: 0.35 * X,
        });
      }
      break;
    }

    case '6+3': { // 最近塔提前5F射或回1球
      const activeSentries = state.sentries
        .filter(s => frame < s.endFrame)
        .sort((a, b) => {
          const da = Math.hypot(a.x - hero.x, a.y - hero.y);
          const db = Math.hypot(b.x - hero.x, b.y - hero.y);
          return Math.abs(da - db) > 1e-9 ? da - db : a.creationOrder - b.creationOrder;
        });
      if (c.routeBranch === 'A' && activeSentries.length > 0) {
        activeSentries[0].nextFireFrame = Math.max(frame, activeSentries[0].nextFireFrame - 5);
      } else {
        hero.charges = Math.min(6, hero.charges + 1);
      }
      break;
    }

    case '6+4': { // 支付2%当前血使下次Q附X
      payHeroCurrentLifeRatioLeaveOneV3(state, frame, 0.02, ksActionId, params.rootSeq, ksFireEv.seq, outEvents);
      rt.ksNextQBonusX = { amount: X, element: elem, untilFrame: frame + buffDur };
      break;
    }

    case '6+5': { // 塔或本人得X盾，护甲+10% ("机关无生命时盾给主人")
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + X);
      rt.ks65ArmorBonus10UntilFrame = Math.max(rt.ks65ArmorBonus10UntilFrame, frame + buffDur);
      break;
    }

    case '6+7': { // 下一塔弹或P折返一次
      rt.ksNextSentryOrPReturnUntilFrame = frame + buffDur;
      break;
    }

    case '6+8': { // 狼影追击X并减速10%
      const d = ensureEnemyRouteDebuffV3(rt, target.unitId);
      d.slow10UntilFrame = Math.max(d.slow10UntilFrame, frame + buffDur);
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: X, enemy: target, useSummonActor: true, actorIdOverride: 'wolf_shadow:virtual',
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    // ==================== Row 7: 主 7 ====================
    case '7+1': { // 落雷X，目标感电时跳1
      const mods = inspectTargetAilmentModifiersV3(target.ailments, frame);
      executeKeystoneChain1SpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
        primaryBaseAmountX: X, primaryTarget: target, allowChainHop: mods.shockStacksTotal > 0,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '7+2': { // 施毒按X，已有毒则扩至邻敌1个
      const modsBefore = inspectTargetAilmentModifiersV3(target.ailments, frame);
      const alreadyPoisoned = modsBefore.poisonStacksTotal > 0;
      applyStandaloneDotOrState('poison', X, target);
      if (alreadyPoisoned) {
        const adj1 = livingEnemies
          .filter(
            e =>
              e.unitId !== target.unitId &&
              Math.hypot(e.x - target.x, e.y - target.y) <= 3 + 1e-9
          )
          .sort((a, b) => {
            const da = Math.hypot(a.x - target.x, a.y - target.y);
            const db = Math.hypot(b.x - target.x, b.y - target.y);
            return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
          })[0];
        if (adj1) {
          applyStandaloneDotOrState('poison', X, adj1);
        }
      }
      break;
    }

    case '7+3': { // T减15F，下一P−2F
      reduceTacticalCooldownFloor1FV3(state, frame, 15);
      rt.ksNextPMinus2FUntilFrame = frame + buffDur;
      break;
    }

    case '7+4': { // 下次Q附最大血3%物，封顶X
      rt.ksNextQBonusLifePhys = {
        amount: Math.min(X, c.maxLife * 0.03),
        untilFrame: frame + buffDur,
      };
      break;
    }

    case '7+5': { // 下一3次P各附.35X魔
      rt.ksNext3PBonusMagic = {
        amount: 0.35 * X,
        chargesRemaining: 3,
        untilFrame: frame + buffDur,
      };
      break;
    }

    case '7+6': { // 置机弩2射各.5X间隔8F
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: 0.5 * X, enemy: target, useSummonActor: false, extraForms: ['projectile'],
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '7+6',
        pairKey: bp.pairKey,
        dueFrame: frame + 8,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: 'target',
        targetId: target.unitId,
        x: target.x,
        y: target.y,
        isAoe: false,
        radiusGrids: 10,
        maxTargets: 1,
        element: elem,
        damageAmount: 0.5 * X,
      });
      break;
    }

    case '7+8': { // 兽群集火标记，狼影协击X
      target.markedUntilFrame = Math.max(
        target.markedUntilFrame,
        frame + Math.round(75 * Math.max(0, 1 + gainMods.markDurationInc))
      );
      executeKeystoneSpellHitOnEnemyV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
        damageBaseAmount: X, enemy: target, useSummonActor: true, actorIdOverride: 'wolf_shadow:virtual',
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    // ==================== Row 8: 主 8 ====================
    case '8+1': { // 目标链电X跳1
      executeKeystoneChain1SpellV3({
        state, frame, rng, renderQuality, actionId: ksActionId, element: 'light',
        primaryBaseAmountX: X, primaryTarget: target, allowChainHop: true,
        rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
      });
      break;
    }

    case '8+2': { // 施毒按X，死亡造额外1尸
      const d = ensureEnemyRouteDebuffV3(rt, target.unitId);
      d.extraCorpseOnDeathUntilFrame = Math.max(d.extraCorpseOnDeathUntilFrame, frame + buffDur);
      applyStandaloneDotOrState('poison', X, target);
      break;
    }

    case '8+3': { // 最近场延15F或T减15F
      const extended =
        c.routeBranch === 'A'
          ? state.fields.extendNearestFieldDuration(hero.unitId, hero.x, hero.y, 15, frame)
          : null;
      if (!extended) {
        reduceTacticalCooldownFloor1FV3(state, frame, 15);
      }
      break;
    }

    case '8+4': { // 得最大血4%盾，下一P附.5X
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + c.maxLife * 0.04);
      rt.ksNextPBonusHalfX = { amount: 0.5 * X, element: elem, untilFrame: frame + buffDur };
      break;
    }

    case '8+5': { // 全队得.5X盾并回3蓝
      hero.currentWard = Math.min(c.playerCaps.wardCap, hero.currentWard + 0.5 * X);
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + 3);
      break;
    }

    case '8+6': { // 种子陷阱10F后范围X
      rt.scheduledPulses.push({
        pulseId: rt.nextPulseSeq++,
        pairCode: '8+6',
        pairKey: bp.pairKey,
        dueFrame: frame + 10,
        rootSeq: params.rootSeq,
        parentSeq: ksFireEv.seq,
        centerKind: 'fixed_xy',
        targetId: target.unitId,
        x: target.x,
        y: target.y,
        isAoe: true,
        radiusGrids: 3,
        maxTargets: 3,
        element: elem,
        damageAmount: 0.65 * X,
      });
      break;
    }

    case '8+7': { // 射出2枚风刃各.6X不重叠
      const spatialTargets: ProjectileSpatialTargetV3[] = state.enemies.map(e => ({
        targetId: e.unitId,
        x: e.x,
        y: e.y,
        isAlive: () => e.defense.currentLife > 0,
      }));
      resolveProjectileBatchV3(
        {
          batchId: `ks_8_7@${frame}#${ksFireEv.seq}`,
          originX: hero.x,
          originY: hero.y,
          requestedProjectileCount: 2,
          specialScatterAuthorized: false,
          rng: rng.combat,
          onCollision: col => {
            const hitE = state.enemies.find(e => e.unitId === col.targetId);
            if (!hitE || hitE.defense.currentLife <= 0) return;
            executeKeystoneSpellHitOnEnemyV3({
              state, frame, rng, renderQuality, actionId: ksActionId, element: elem,
              damageBaseAmount: 0.6 * X, enemy: hitE, useSummonActor: false,
              extraForms: ['projectile'],
              segmentWeight: col.segmentWeight,
              rootSeq: params.rootSeq, parentSeq: ksFireEv.seq, outEvents, outTriggerContexts, cb,
            });
          },
        },
        spatialTargets
      );
      break;
    }
  }
}

export function cloneVec6Helper(v: Vec6): Vec6 {
  return cloneVec6(v);
}
