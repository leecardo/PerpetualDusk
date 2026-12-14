/**
 * PerpetualDusk V3 · S3 Route State Machine & 56-Keystone Deterministic Combat Runtime
 * (`src/core-sim/v3/masteryCombatRuntime.ts`)
 *
 * Pure Zero-DOM state container & helpers consumed by `combatLoop.ts` across Phases 0–4:
 *  - Tracks route-specific bounded counters (`refraction`, `judgment`, `aim`, `momentum`, `ferocity`,
 *    `plagueHitCounter`, `lastPrimaryCastSlot`, `lastPrimaryNativeElem`, `heatOverloadResetPending`)
 *  - Evaluates the 16-route default idle priority state machine (`救命 → U未覆盖 → T条件 → Q条件 → P → 普攻`),
 *    honoring `5A`/`6A` cap wait-with-basic-attack rules, `2A` summon-vs-command-mark transition (`满员不吞骨材`),
 *    `1A`/`7A` `<3` enemies stack-to-3 snipe vs `>=3` enemies AoE/chain, `3A` steady-state & 100-heat 25F shutdown,
 *    `4B` life sacrifice `>= 1 HP` floor & `4BR` `<35%` 1:2 ward conversion, `5B` shield gate & RATA armor scaling,
 *    `7B` unused split branch momentum & `7BR` `0.25x` single-target concentration, `8A` tracking vs fixed fields,
 *    and `8B` wolf vs bear transformation & wolf pack summoning.
 *  - Executes deterministic 3-root depth-0 milestone counting and all `56` ordered dual-class keystone effects
 *    with `25F` group ICD (`冷却期间不计`), map-transition count reset (`切图清计数不洗CD`), `无敌不花层`,
 *    and owner trigger-budget reservation (`输出仍占触发预算，预算不足保留2`).
 */

import { CompiledCharacterSheetV3 } from './compiler';
import { ConditionEvalContextV3, evaluateConditionTreeV3 } from './definitions';
import {
  getRouteKitV3,
  RouteKeyV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import {
  ActiveHeroKeystoneEntryV3,
  getPrimaryCountingRuleForRouteV3,
  KEYSTONE_DEFAULT_BUFF_FRAMES_V3,
  KEYSTONE_GROUP_ICD_FRAMES_V3,
  KEYSTONE_MILESTONE_TARGET_V3,
  KeystoneCountingRuleKindV3,
  OrderedPairKeyV3,
  PairCode56V3,
  resolveActiveKeystonesForHeroV3,
} from './pairKeystones';
import {
  ElementV3,
  MutexNodeChoiceV3,
  NormalizedEffectV3,
  RouteBranchV3,
  RoutePolarityV3,
  SkillSlotKeyV3,
  SummonFormationPreferenceV3,
} from './types';

export interface ScheduledKeystonePulseV3 {
  pulseId: number;
  pairCode: PairCode56V3;
  pairKey: OrderedPairKeyV3;
  dueFrame: number;
  rootSeq: number;
  parentSeq: number;
  centerKind: 'target' | 'hero' | 'fixed_xy';
  targetId: string | null;
  x: number;
  y: number;
  isAoe: boolean;
  radiusGrids: number;
  maxTargets: number;
  element: ElementV3;
  damageAmount: number;
  actionIdOverride?: string;
}

export interface EnemyTemporaryRouteDebuffV3 {
  lowerLightRes12UntilFrame: number;
  lowerPoisonRes6UntilFrame: number;
  lowerPhysRes15UntilFrame: number;
  lowerPhysRes10UntilFrame: number;
  slow10UntilFrame: number;
  extraCorpseOnDeathUntilFrame: number;
}

export interface ActiveS4EquipmentMechanicsV3 {
  mechs: ReadonlySet<string>;
  replaces: ReadonlySet<string>;
  boneCapBonus: number;
  wolfCapBonus: number;
  steadyHeatBandWiden: number;
  steadyHeatExtraFrameDelta: number;
  hammerPeriodDeltaFrames: number;
  hammerDurationDeltaFrames: number;
  zeroChargeBonusCharge: number;
  lifePaidToWardRatio: number;
  manaPaid30ToWardFlat: number;
  wardOnHitTakenFlat: number;
  wardOnHitTakenIcdFrames: number;
  dualElemHitManaOnRoot: number;
  outOfCombatManaRegenMult: number;
  blinkAwayAfterTGrids: number;
  blinkAwayAfterTIcdFrames: number;
  lifeOnKillRatio: number;
  mercenaryDamageSharingRatio: number;
  cannotBeFrozen: boolean;
  disableLeech: boolean;
  disableReturn: boolean;
  disableSpecialScatter: boolean;
}

export function collectActiveS4EquipmentMechanicsV3(
  compiled: CompiledCharacterSheetV3
): ActiveS4EquipmentMechanicsV3 {
  const routeKey = `${compiled.primaryMastery}.${compiled.routeBranch}`;
  const mechs = new Set<string>();
  const replaces = new Set<string>();
  let boneCapBonus = 0;
  let wolfCapBonus = 0;
  let steadyHeatBandWiden = 0;
  let steadyHeatExtraFrameDelta = 0;
  let hammerPeriodDeltaFrames = 0;
  let hammerDurationDeltaFrames = 0;
  let zeroChargeBonusCharge = 0;
  let lifePaidToWardRatio = 0;
  let manaPaid30ToWardFlat = 0;
  let wardOnHitTakenFlat = 0;
  let wardOnHitTakenIcdFrames = 25;
  let dualElemHitManaOnRoot = 0;
  let outOfCombatManaRegenMult = 0;
  let blinkAwayAfterTGrids = 0;
  let blinkAwayAfterTIcdFrames = 75;
  let lifeOnKillRatio = 0;
  let mercenaryDamageSharingRatio = 0;
  let cannotBeFrozen = false;
  let disableLeech = false;
  let disableReturn = false;
  let disableSpecialScatter = false;

  const seen = new Set<string>();
  for (const eff of compiled.effects) {
    if (seen.has(eff.id)) continue;
    if (eff.condition.kind === 'route_is' && eff.condition.routeKey !== routeKey) continue;
    if (eff.condition.kind !== 'always' && eff.condition.kind !== 'route_is') continue;
    seen.add(eff.id);

    switch (eff.key) {
      case 'route_mechanic_mod':
        if (eff.refId && eff.normalizedValue > 0) mechs.add(eff.refId);
        break;
      case 'replace_action_form':
        if (eff.refId && eff.normalizedValue > 0) replaces.add(eff.refId);
        break;
      case 'bone_cap':
        boneCapBonus += Math.floor(eff.rawValue);
        break;
      case 'wolf_cap':
        wolfCapBonus += Math.floor(eff.rawValue);
        break;
      case 'steady_heat_band_widen':
        steadyHeatBandWiden += eff.rawValue;
        break;
      case 'steady_heat_extra_frame_delta':
        steadyHeatExtraFrameDelta += eff.rawValue;
        break;
      case 'hammer_period_delta_frames':
        hammerPeriodDeltaFrames += eff.rawValue;
        break;
      case 'hammer_duration_delta_frames':
        hammerDurationDeltaFrames += eff.rawValue;
        break;
      case 'zero_charge_bonus_charge':
        zeroChargeBonusCharge += Math.floor(eff.rawValue);
        break;
      case 'life_paid_to_ward_ratio':
        lifePaidToWardRatio += eff.unit === 'pct_point' ? eff.rawValue / 100 : eff.normalizedValue;
        break;
      case 'mana_paid_30_to_ward':
        manaPaid30ToWardFlat += eff.rawValue;
        break;
      case 'ward_on_hit_taken':
        wardOnHitTakenFlat += eff.rawValue;
        if (eff.icdFrames !== null && eff.icdFrames > 0) wardOnHitTakenIcdFrames = eff.icdFrames;
        break;
      case 'dual_element_hit_mana_on_root':
        dualElemHitManaOnRoot += eff.rawValue;
        break;
      case 'out_of_combat_mana_regen_mult':
        outOfCombatManaRegenMult += eff.unit === 'pct_point' ? eff.rawValue / 100 : eff.normalizedValue;
        break;
      case 'blink_away_after_T':
        blinkAwayAfterTGrids = Math.max(blinkAwayAfterTGrids, eff.rawValue);
        if (eff.icdFrames !== null && eff.icdFrames > 0) blinkAwayAfterTIcdFrames = eff.icdFrames;
        break;
      case 'life_on_kill_pct':
        lifeOnKillRatio += eff.unit === 'pct_point' ? eff.rawValue / 100 : eff.normalizedValue;
        break;
      case 'mercenary_damage_sharing':
        mercenaryDamageSharingRatio += eff.unit === 'pct_point' ? eff.rawValue / 100 : eff.normalizedValue;
        break;
      case 'cannot_be_frozen':
        if (eff.normalizedValue > 0) cannotBeFrozen = true;
        break;
      case 'disable_leech':
        if (eff.normalizedValue > 0) disableLeech = true;
        break;
      case 'disable_return':
        if (eff.normalizedValue > 0) disableReturn = true;
        break;
      case 'disable_special_scatter':
        if (eff.normalizedValue > 0) disableSpecialScatter = true;
        break;
    }
  }

  return {
    mechs,
    replaces,
    boneCapBonus,
    wolfCapBonus,
    steadyHeatBandWiden,
    steadyHeatExtraFrameDelta,
    hammerPeriodDeltaFrames,
    hammerDurationDeltaFrames,
    zeroChargeBonusCharge,
    lifePaidToWardRatio,
    manaPaid30ToWardFlat,
    wardOnHitTakenFlat,
    wardOnHitTakenIcdFrames,
    dualElemHitManaOnRoot,
    outOfCombatManaRegenMult,
    blinkAwayAfterTGrids,
    blinkAwayAfterTIcdFrames,
    lifeOnKillRatio,
    mercenaryDamageSharingRatio,
    cannotBeFrozen,
    disableLeech,
    disableReturn,
    disableSpecialScatter,
  };
}

export interface KeystoneTrackerEntryV3 {
  entry: ActiveHeroKeystoneEntryV3;
  count: number;
  groupReadyFrame: number;
  lastCountedRootSeq: number;
  totalMilestonesFired: number;
  budgetHeldAtTwoCount: number;
}

export interface RouteCombatRuntimeV3 {
  enabled: boolean;
  routeKey: RouteKeyV3;
  mutexNode: MutexNodeChoiceV3;
  polarity: RoutePolarityV3;
  summonFormation: SummonFormationPreferenceV3;
  equipmentValid: boolean;
  equipmentViolationCodes: string[];
  /** Route-specific bounded counters */
  refractionStacks: number; // 1A <= 3
  judgmentStacks: number; // 5B <= 3
  aimStacks: number; // 7A <= 3
  momentumStacks: number; // 7B <= 4
  ferocityStacks: number; // 8B <= 4
  plagueHitCounter: number; // 2B every 3 hits -> +1 corpse
  lastPrimaryCastSlot: 'P' | 'Q' | null;
  lastPrimaryNativeElem: ElementV3 | null;
  heatOverloadResetPending: boolean;
  /** Internal fixed ICD trackers */
  next1BBipolarManaReadyFrame: number;
  nextSec3BWardOnPaidReadyFrame: number;
  /** Temporary single-use ("下一次") & timed route/keystone buffs (`expireFrame`, `0` = inactive) */
  buff1BPhaseAoePUntilFrame: number;
  buff4AParryUntilFrame: number;
  buff5BShieldBlock20UntilFrame: number;
  buff7BNextReturnUntilFrame: number;
  ksNextSpellMinus2FUntilFrame: number;
  ksNextPMinus2FUntilFrame: number;
  ksNextQMinus2FUntilFrame: number;
  ksNextQFreeManaUntilFrame: number;
  ksNextPPierce2: { amount: number; element: ElementV3; pairCode: PairCode56V3; untilFrame: number } | null;
  ksNextPBackstabX: { amount: number; element: ElementV3; untilFrame: number } | null;
  ksNextPBonusHalfX: { amount: number; element: ElementV3; untilFrame: number } | null;
  ksNext3PBonusMagic: { amount: number; chargesRemaining: number; untilFrame: number } | null;
  ksNextQBonusX: { amount: number; element: ElementV3; untilFrame: number } | null;
  ksNextQBonusLifePhys: { amount: number; untilFrame: number } | null;
  ksNextHeatVentDelayedAoe: { amountX: number; element: ElementV3; pairCode: PairCode56V3; pairKey: OrderedPairKeyV3; untilFrame: number } | null;
  ksNextSentryOrPReturnUntilFrame: number;
  ksNextHammerOrShieldSplash: { amountEach: number; element: ElementV3; untilFrame: number } | null;
  ksNextHitExtraReflect: { amount: number; untilFrame: number } | null;
  ksWardBreakBurst: { amount: number; element: ElementV3; untilFrame: number } | null;
  ksDotLeech50FUntilFrame: number;
  ks45ArmorBonus20UntilFrame: number;
  ks65ArmorBonus10UntilFrame: number;
  ksDamageSharingBonus10UntilFrame: number;
  /** Per-enemy temporary route/keystone debuffs */
  enemyDebuffsById: Record<string, EnemyTemporaryRouteDebuffV3>;
  /** Ordered pair keystone runtime trackers */
  keystoneGroupReadyFrame: number;
  keystoneTrackers: KeystoneTrackerEntryV3[];
  duplicateKeystoneWarnings: string[];
  overCapRejectedExtraKeystones: string[];
  /** Scheduled delayed keystone traps/marks/pulses */
  nextPulseSeq: number;
  scheduledPulses: ScheduledKeystonePulseV3[];
  /** S4 Route Pack, Set 4pc & MI runtime state */
  s1aPCastCounter: number;
  s1aNextQFreeMana: boolean;
  s1bAlternationCounter: number;
  next1BK2FreezeReadyFrame: number;
  nextS3ASteadyWardReadyFrame: number;
  s4bLifePaidCounter: number;
  s4bNextPDoubleHeal: boolean;
  s5bNextPFreeAndFastUntilFrame: number;
  s6aNextDeployFreeUntilFrame: number;
  last7APHitTargetId: string | null;
  last8BPTargetId: string | null;
  nextS8AOverlapPullReadyFrame: number;
}

export function createRouteCombatRuntimeV3(params: {
  compiled: CompiledCharacterSheetV3;
  equipmentValid?: boolean;
  equipmentViolationCodes?: string[];
  extraGrantedKeystonePairs?: readonly OrderedPairKeyV3[];
}): RouteCombatRuntimeV3 {
  const c = params.compiled;
  const routeKey: RouteKeyV3 = `${c.primaryMastery}.${c.routeBranch}`;
  const ksResolved = resolveActiveKeystonesForHeroV3(c, params.extraGrantedKeystonePairs ?? []);

  return {
    enabled: true,
    routeKey,
    mutexNode: c.primaryTree.activeMutexNode,
    polarity: c.routePolarity,
    summonFormation: c.summonFormation,
    equipmentValid: params.equipmentValid ?? true,
    equipmentViolationCodes: params.equipmentViolationCodes ? [...params.equipmentViolationCodes] : [],
    refractionStacks: 0,
    judgmentStacks: 0,
    aimStacks: 0,
    momentumStacks: 0,
    ferocityStacks: 0,
    plagueHitCounter: 0,
    lastPrimaryCastSlot: null,
    lastPrimaryNativeElem: null,
    heatOverloadResetPending: false,
    next1BBipolarManaReadyFrame: 0,
    nextSec3BWardOnPaidReadyFrame: 0,
    buff1BPhaseAoePUntilFrame: 0,
    buff4AParryUntilFrame: 0,
    buff5BShieldBlock20UntilFrame: 0,
    buff7BNextReturnUntilFrame: 0,
    ksNextSpellMinus2FUntilFrame: 0,
    ksNextPMinus2FUntilFrame: 0,
    ksNextQMinus2FUntilFrame: 0,
    ksNextQFreeManaUntilFrame: 0,
    ksNextPPierce2: null,
    ksNextPBackstabX: null,
    ksNextPBonusHalfX: null,
    ksNext3PBonusMagic: null,
    ksNextQBonusX: null,
    ksNextQBonusLifePhys: null,
    ksNextHeatVentDelayedAoe: null,
    ksNextSentryOrPReturnUntilFrame: 0,
    ksNextHammerOrShieldSplash: null,
    ksNextHitExtraReflect: null,
    ksWardBreakBurst: null,
    ksDotLeech50FUntilFrame: 0,
    ks45ArmorBonus20UntilFrame: 0,
    ks65ArmorBonus10UntilFrame: 0,
    ksDamageSharingBonus10UntilFrame: 0,
    enemyDebuffsById: {},
    keystoneGroupReadyFrame: 0,
    keystoneTrackers: ksResolved.activeKeystones.map(entry => ({
      entry,
      count: 0,
      groupReadyFrame: 0,
      lastCountedRootSeq: -1,
      totalMilestonesFired: 0,
      budgetHeldAtTwoCount: 0,
    })),
    duplicateKeystoneWarnings: ksResolved.duplicateWarnings,
    overCapRejectedExtraKeystones: ksResolved.overCapRejectedExtraIds,
    nextPulseSeq: 1,
    scheduledPulses: [],
    s1aPCastCounter: 0,
    s1aNextQFreeMana: false,
    s1bAlternationCounter: 0,
    next1BK2FreezeReadyFrame: 0,
    nextS3ASteadyWardReadyFrame: 0,
    s4bLifePaidCounter: 0,
    s4bNextPDoubleHeal: false,
    s5bNextPFreeAndFastUntilFrame: 0,
    s6aNextDeployFreeUntilFrame: 0,
    last7APHitTargetId: null,
    last8BPTargetId: null,
    nextS8AOverlapPullReadyFrame: 0,
  };
}

export function ensureEnemyRouteDebuffV3(
  rt: RouteCombatRuntimeV3,
  enemyId: string
): EnemyTemporaryRouteDebuffV3 {
  let d = rt.enemyDebuffsById[enemyId];
  if (!d) {
    d = {
      lowerLightRes12UntilFrame: 0,
      lowerPoisonRes6UntilFrame: 0,
      lowerPhysRes15UntilFrame: 0,
      lowerPhysRes10UntilFrame: 0,
      slow10UntilFrame: 0,
      extraCorpseOnDeathUntilFrame: 0,
    };
    rt.enemyDebuffsById[enemyId] = d;
  }
  return d;
}

/**
 * Map transition rule per PAIRS.md §基石表读法:
 * "切图清计数不洗CD" — resets milestone counts to 0 while preserving `groupReadyFrame` cooldowns!
 */
export function resetKeystoneCountsOnMapTransitionV3(rt: RouteCombatRuntimeV3): void {
  for (const tr of rt.keystoneTrackers) {
    tr.count = 0;
    tr.lastCountedRootSeq = -1;
  }
  rt.scheduledPulses = [];
}

/**
 * Expire single-use ("下一次" 50F) and timed buffs at Phase 1 (`过期作废`).
 */
export function expireRouteRuntimePhase1BuffsV3(rt: RouteCombatRuntimeV3, frame: number): void {
  if (frame >= rt.buff1BPhaseAoePUntilFrame) rt.buff1BPhaseAoePUntilFrame = 0;
  if (frame >= rt.buff4AParryUntilFrame) rt.buff4AParryUntilFrame = 0;
  if (frame >= rt.buff5BShieldBlock20UntilFrame) rt.buff5BShieldBlock20UntilFrame = 0;
  if (frame >= rt.buff7BNextReturnUntilFrame) rt.buff7BNextReturnUntilFrame = 0;
  if (frame >= rt.ksNextSpellMinus2FUntilFrame) rt.ksNextSpellMinus2FUntilFrame = 0;
  if (frame >= rt.ksNextPMinus2FUntilFrame) rt.ksNextPMinus2FUntilFrame = 0;
  if (frame >= rt.ksNextQMinus2FUntilFrame) rt.ksNextQMinus2FUntilFrame = 0;
  if (frame >= rt.ksNextQFreeManaUntilFrame) rt.ksNextQFreeManaUntilFrame = 0;
  if (rt.ksNextPPierce2 && frame >= rt.ksNextPPierce2.untilFrame) rt.ksNextPPierce2 = null;
  if (frame >= rt.ksNextSentryOrPReturnUntilFrame) rt.ksNextSentryOrPReturnUntilFrame = 0;
  if (frame >= rt.ksDotLeech50FUntilFrame) rt.ksDotLeech50FUntilFrame = 0;
  if (frame >= rt.ksDamageSharingBonus10UntilFrame) rt.ksDamageSharingBonus10UntilFrame = 0;

  if (rt.ksNextPBackstabX && frame >= rt.ksNextPBackstabX.untilFrame) rt.ksNextPBackstabX = null;
  if (rt.ksNextPBonusHalfX && frame >= rt.ksNextPBonusHalfX.untilFrame) rt.ksNextPBonusHalfX = null;
  if (rt.ksNext3PBonusMagic && frame >= rt.ksNext3PBonusMagic.untilFrame) rt.ksNext3PBonusMagic = null;
  if (rt.ksNextQBonusX && frame >= rt.ksNextQBonusX.untilFrame) rt.ksNextQBonusX = null;
  if (rt.ksNextQBonusLifePhys && frame >= rt.ksNextQBonusLifePhys.untilFrame) rt.ksNextQBonusLifePhys = null;
  if (rt.ksNextHeatVentDelayedAoe && frame >= rt.ksNextHeatVentDelayedAoe.untilFrame) {
    rt.ksNextHeatVentDelayedAoe = null;
  }
  if (rt.ksNextHammerOrShieldSplash && frame >= rt.ksNextHammerOrShieldSplash.untilFrame) {
    rt.ksNextHammerOrShieldSplash = null;
  }
  if (rt.ksNextHitExtraReflect && frame >= rt.ksNextHitExtraReflect.untilFrame) {
    rt.ksNextHitExtraReflect = null;
  }
  if (rt.ksWardBreakBurst && frame >= rt.ksWardBreakBurst.untilFrame) rt.ksWardBreakBurst = null;
  if (frame >= rt.ks45ArmorBonus20UntilFrame) rt.ks45ArmorBonus20UntilFrame = 0;
  if (frame >= rt.ks65ArmorBonus10UntilFrame) rt.ks65ArmorBonus10UntilFrame = 0;
  if (frame >= rt.s5bNextPFreeAndFastUntilFrame) rt.s5bNextPFreeAndFastUntilFrame = 0;
  if (frame >= rt.s6aNextDeployFreeUntilFrame) rt.s6aNextDeployFreeUntilFrame = 0;
}

/**
 * Computes active U-sustain & keystone dynamic effects on hero at `frame`
 * (e.g., `5A-U` +12%/+24% team aura scaled by `aura_effect`, `8B-U` wolf +15 IAS vs bear +35% armor,
 * `6A-U` +20 deploy, `6B-U` +20 charge retention, `7A-U` +25 pierce, `4B-U` <35% +12 phys DR, etc.).
 */
export function computeDynamicRouteHeroModifiersV3(params: {
  compiled: CompiledCharacterSheetV3;
  rt: RouteCombatRuntimeV3;
  activeBuffUntilByKey: Readonly<Record<string, number>>;
  frame: number;
  currentLife: number;
  currentFury?: number;
  currentHeat?: number;
  targetIsMarked: boolean;
}): {
  extraEffects: NormalizedEffectV3[];
  effectiveArmor: number;
  extraIasPctPts: number;
  extraFcrPctPts: number;
  extraDeployPctPts: number;
  extraBlockRatio: number;
  extraPhysDrRatio: number;
  extraDamageSharingRatio: number;
  extraPierceChanceRatio: number;
  extraChargeRetentionRatio: number;
  extraLifeOnHitMeleeFlat: number;
  extraReflectPhysFlat: number;
  uManaShieldActive: boolean;
  aura2BLowerPoisonRes10Active: boolean;
} {
  const { compiled: c, rt, activeBuffUntilByKey, frame } = params;
  const uKey = `sustain_U:${rt.routeKey}`;
  const uActive = (activeBuffUntilByKey[uKey] ?? 0) > frame;

  const extraEffects: NormalizedEffectV3[] = [];
  let incArmorBonus =
    (frame < rt.ks45ArmorBonus20UntilFrame ? 0.20 : 0) +
    (frame < rt.ks65ArmorBonus10UntilFrame ? 0.10 : 0);
  let extraIasPctPts = 0;
  let extraFcrPctPts = 0;
  let extraDeployPctPts = 0;
  let extraBlockRatio = frame < rt.buff5BShieldBlock20UntilFrame ? 0.20 : 0;
  let extraPhysDrRatio = 0;
  let extraDamageSharingRatio = frame < rt.ksDamageSharingBonus10UntilFrame ? 0.10 : 0;
  let extraPierceChanceRatio = 0;
  let extraChargeRetentionRatio = 0;
  let extraLifeOnHitMeleeFlat = 0;
  let extraReflectPhysFlat = 0;
  let uManaShieldActive = false;
  let aura2BLowerPoisonRes10Active = false;

  if (uActive) {
    switch (rt.routeKey) {
      case 'storm_sorcery.A': // 1A-U 云盾: 开法盾
        uManaShieldActive = true;
        break;
      case 'necrotic_artifice.A': // 2A-U 骨阵: 召唤分担15%
        extraDamageSharingRatio += 0.15;
        break;
      case 'necrotic_artifice.B': // 2B-U 瘴幕: 3格敌毒抗-10
        aura2BLowerPoisonRes10Active = true;
        break;
      case 'zealot_penitent.A': // 4A-U 战吼: 近战击回3
        extraLifeOnHitMeleeFlat += 3;
        break;
      case 'zealot_penitent.B': // 4B-U 血誓: 低于35%时物减+12点
        if (params.currentLife < c.maxLife * 0.35 - 1e-12) {
          extraPhysDrRatio += 0.12;
        }
        break;
      case 'holy_crusader.A': { // 5A-U 祝福: 队伍普通伤害+12%光环 (5AR 巡礼翻倍为+24%), 受 aura_effect 放大!
        let auraEffInc = 0;
        for (const eff of c.effects) {
          if (eff.key === 'aura_effect' && eff.op === 'inc') auraEffInc += eff.normalizedValue;
        }
        const baseAura = rt.mutexNode === 'R' ? 0.24 : 0.12;
        const scaledAura = baseAura * Math.max(0, 1 + auraEffInc);
        extraEffects.push({
          id: 'route_u::holy_crusader_A_blessing_aura',
          key: 'dmg_all',
          scope: 'aura_team',
          op: 'inc',
          rawValue: scaledAura * 100,
          normalizedValue: scaledAura,
          unit: 'ratio',
          condition: { kind: 'always' },
          group: 'default',
          limit: null,
          sourceId: 'holy_crusader.A.U',
          refId: null,
          fromElement: null,
          toElement: null,
          matchTags: [],
          icdFrames: null,
          cooldownFrames: null,
          originHand: 'global',
        });
        break;
      }
      case 'holy_crusader.B': // 5B-U 荆冠: 固定反伤+.6S, 格挡积1裁决
        extraReflectPhysFlat += 0.6 * c.spellScaleS;
        break;
      case 'shadow_assassin.A': // 6A-U 引线: 部署速+20%
        extraDeployPctPts += 20;
        break;
      case 'shadow_assassin.B': // 6B-U 回环: 保留率+20点
        extraChargeRetentionRatio += 0.20;
        break;
      case 'valkyrie_ranger.A': // 7A-U 风弦: 穿刺+25点
        extraPierceChanceRatio += 0.25;
        break;
      case 'primal_druid.A': // 8A-U 余烬: 场施加点燃+25点 (handled in syncRouteFieldActionsToCatalogV3)
        break;
      case 'primal_druid.B': // 8B-U 兽心: 狼人基础IAS+15点; 8BR熊身改护甲+35%且失狼人IAS
        if (rt.mutexNode === 'R') {
          incArmorBonus += 0.35;
        } else {
          extraIasPctPts += 15;
        }
        break;
    }
  }

  // 6BR 圆满: 保留+30点
  if (
    rt.routeKey === 'shadow_assassin.B' &&
    rt.mutexNode === 'R' &&
    !c.effects.some(e => e.id === 'node_6BR_charge_retention_30')
  ) {
    extraChargeRetentionRatio += 0.30;
  }

  // 1BL 相变: 授权热冲击; 2BR 腐爆: 授权毒爆
  if (
    rt.routeKey === 'storm_sorcery.B' &&
    rt.mutexNode === 'L' &&
    !c.effects.some(e => e.id === 'node_1BL_thermal_shock')
  ) {
    extraEffects.push({
      id: 'route_node::1BL_authorize_thermal_shock',
      key: 'authorize_thermal_shock',
      scope: 'self',
      op: 'grant',
      rawValue: 1,
      normalizedValue: 1,
      unit: 'count',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: 'storm_sorcery.B.L',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }
  if (
    rt.routeKey === 'necrotic_artifice.B' &&
    rt.mutexNode === 'R' &&
    !c.effects.some(e => e.id === 'node_2BR_poison_burst')
  ) {
    extraEffects.push({
      id: 'route_node::2BR_authorize_poison_burst',
      key: 'authorize_poison_burst',
      scope: 'self',
      op: 'grant',
      rawValue: 1,
      normalizedValue: 1,
      unit: 'count',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: 'necrotic_artifice.B.R',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  // 7A-T 猎印: 来自本人的投射暴率+10点 against marked target
  if (rt.routeKey === 'valkyrie_ranger.A' && params.targetIsMarked) {
    extraEffects.push({
      id: 'route_t::7A_hunters_mark_proj_crit_10',
      key: 'crit_chance',
      scope: 'self',
      op: 'flat',
      rawValue: 10,
      normalizedValue: 0.10,
      unit: 'pct_point',
      condition: { kind: 'has_tag', tag: 'projectile' },
      group: 'default',
      limit: null,
      sourceId: 'valkyrie_ranger.A.T',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: ['projectile'],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  // Evaluate conditional S4 item stats (`MF3A` heat>=80 FCR, `MF4A` fury>=100 IAS, `MF4B` low-life block, `C14.3pc` low-life mana shield, `MF8B` full ferocity physDr)
  const hpRatio = params.currentLife / Math.max(1, c.maxLife);
  const s4Flags = collectActiveS4EquipmentMechanicsV3(c);
  if (s4Flags.mechs.has('mech.MF8B_full_feral_pdr_8') && rt.ferocityStacks >= 4) {
    extraPhysDrRatio += 0.08;
  }
  const condCtx: ConditionEvalContextV3 = {
    tags: new Set(),
    hpRatio,
    resources: {
      life: params.currentLife,
      fury: params.currentFury ?? 0,
      heat: params.currentHeat ?? 0,
    },
    enemyCount: 1,
    targetStates: {},
    isBoss: false,
    isElite: false,
    activeHand: 'main',
    activeWeaponFamily: c.mainHandWeapon.familyCode,
    routeKey: rt.routeKey,
    mutexNode: rt.mutexNode,
  };
  const seenCond = new Set<string>();
  for (const eff of c.effects) {
    if (seenCond.has(eff.id)) continue;
    if (eff.condition.kind === 'always' || eff.condition.kind === 'route_is') continue;
    if (!evaluateConditionTreeV3(eff.condition, condCtx)) continue;
    seenCond.add(eff.id);
    if (eff.key === 'ias') extraIasPctPts += eff.rawValue;
    else if (eff.key === 'fcr') extraFcrPctPts += eff.rawValue;
    else if (eff.key === 'block') extraBlockRatio += eff.unit === 'pct_point' ? eff.rawValue / 100 : eff.normalizedValue;
    else if (eff.key === 'mana_shield_enable' && eff.normalizedValue > 0) uManaShieldActive = true;
  }

  // Compute effective armor additively: flatArmor * (1 + incArmorRatio + dynamicIncArmorBonus) (ITEMS.md §作用域裁决)
  const effectiveArmor = Math.max(0, c.flatArmor * Math.max(0, 1 + c.incArmorRatio + incArmorBonus));

  return {
    extraEffects,
    effectiveArmor,
    extraIasPctPts,
    extraFcrPctPts,
    extraDeployPctPts,
    extraBlockRatio,
    extraPhysDrRatio,
    extraDamageSharingRatio,
    extraPierceChanceRatio,
    extraChargeRetentionRatio,
    extraLifeOnHitMeleeFlat,
    extraReflectPhysFlat,
    uManaShieldActive,
    aura2BLowerPoisonRes10Active,
  };
}

/**
 * Checks whether an incoming depth-0 counting event matches the hero's primary route counting rule
 * and advances active keystone trackers (`PAIRS.md §基石表读法`).
 */
export function tryAdvanceKeystoneMilestoneV3(params: {
  rt: RouteCombatRuntimeV3;
  primaryMastery: CompiledCharacterSheetV3['primaryMastery'];
  routeBranch: RouteBranchV3;
  eventKind: KeystoneCountingRuleKindV3;
  frame: number;
  rootSeq: number;
  depth: number;
  hasAnyLivingEnemy: boolean;
  canConsumeTriggerBudget: () => boolean;
  consumeTriggerBudget: () => void;
}): KeystoneTrackerEntryV3[] {
  const { rt } = params;
  // PAIRS.md: "只监听深0，衍生不再加计数"
  if (params.depth !== 0 || rt.keystoneTrackers.length === 0) return [];

  const expectedRule = getPrimaryCountingRuleForRouteV3(
    params.primaryMastery,
    params.routeBranch
  ).kind;
  if (params.eventKind !== expectedRule) return [];

  // PAIRS.md: "组ICD25F，冷却期间不计" (shared group ICD across all pair keystones on this hero!)
  if (params.frame < rt.keystoneGroupReadyFrame) {
    return [];
  }

  const firedNow: KeystoneTrackerEntryV3[] = [];
  for (const tr of rt.keystoneTrackers) {
    // Each row in PAIRS.md counts ONLY its own primary mastery's A/B counting rule!
    if (tr.entry.blueprint.primaryMastery !== params.primaryMastery) {
      continue;
    }
    if (params.frame < tr.groupReadyFrame) {
      continue;
    }
    // PAIRS.md: "每个根最多记1" ("3系增热与消热同根只计一次")
    if (tr.lastCountedRootSeq === params.rootSeq) {
      continue;
    }
    tr.lastCountedRootSeq = params.rootSeq;
    const nextCount = tr.count + 1;

    if (nextCount < KEYSTONE_MILESTONE_TARGET_V3) {
      tr.count = nextCount;
      continue;
    }

    // Reached 3! Check `无敌不花层` ("无敌不花层")
    if (!params.hasAnyLivingEnemy) {
      tr.count = KEYSTONE_MILESTONE_TARGET_V3 - 1;
      continue;
    }

    // PAIRS.md: "输出仍占触发预算，预算不足保留2"
    if (!params.canConsumeTriggerBudget()) {
      tr.count = 2;
      tr.budgetHeldAtTwoCount += 1;
      continue;
    }

    // Fire milestone & enter shared 25F group ICD!
    params.consumeTriggerBudget();
    tr.count = 0;
    const nextReady = params.frame + KEYSTONE_GROUP_ICD_FRAMES_V3;
    rt.keystoneGroupReadyFrame = nextReady;
    for (const allTr of rt.keystoneTrackers) {
      allTr.groupReadyFrame = Math.max(allTr.groupReadyFrame, nextReady);
    }
    tr.totalMilestonesFired += 1;
    firedNow.push(tr);
    break;
  }

  return firedNow;
}

export function getKeystoneBuffDurationV3(): number {
  return KEYSTONE_DEFAULT_BUFF_FRAMES_V3;
}

export { getRouteKitV3, validateRouteEquipmentLegalityV3 };
