/**
 * V3 Pure Zero-DOM Multi-Frame Combat Kernel (`step(state, intent, clock, rng)`)
 * (`src/core-sim/v3/combatLoop.ts`)
 *
 * Implements S2 Shared Mechanics across ARCHITECTURE.md, BUILD_V3_COMBAT.md, COMBAT.md, ROUTES.md, and AUTOMATION.md:
 *  - Deterministic 5-Phase Same-Frame Scheduler (`F = 40ms`, 25 frames/sec):
 *      * Phase 0: DoT 5F ticks & tail settlements (`D12`), immediate `<= 0` death & first-death-only rewards/corpse
 *      * Phase 1: Half-open `[start, end)` expiry for fields/traps/buffs/CC/corpses (`8` cap, `200F`), chill decay,
 *                 and natural recovery (mana regen, out-of-combat 3s ward regen, alive merc 2%/s regen)
 *      * Phase 2: Action impacts, 64-collision projectile batches (`D09`), persistent field ticks (`<= 2` overlap, 2nd `x0.5`),
 *                 summon/sentry/mercenary independent periodic clocks, enemy attacks, FHR/FBR, and single-step Reflect
 *      * Phase 3: Bounded trigger queue draining (`depth <= 1` or explicit `2`, ancestor anti-reentrancy, personal/group fixed ICD,
 *                 `4/root` & `12/rolling-25F` budgets, `D10`)
 *      * Phase 4: Idle unit action selection, equipment/range/CD checks, cost reduction (`<= 75%`), life-cost `>= 1 HP` floor,
 *                 no-mana basic-attack fallback (`1W` or `0.4S` phys + `5` mana on hit once/action), windup lock & snapshot
 *  - Four Isolated Resource Ledgers (`支付、受创、吸取、自然回复四本账互不触发`)
 *  - 25F Sliding-Window Recovery Cap (`<= 20% maxLife`, per-action-target LoH cumulative eff `<= 1.0`, bleed anti-heal, leech-to-ward)
 *  - Online `1F × N` === Offline `step(N)` === Render Quality `none | low | high` canonical functional digest parity!
 */

import {
  applyHitAilmentsAndReactionsV3,
  createTargetAilmentStateV3,
  DotTickSettlementSummaryV3,
  inspectTargetAilmentModifiersV3,
  ReactionTargetCandidateV3,
  settleTargetPhase0DotsV3,
  TargetAilmentStateV3,
  tickTargetPhase1AilmentDecayV3,
} from './ailmentsAndReactions';
import { BattleAnalyticsLedgerV3 } from './battleLedger';
import {
  ActionSpeedDriverV3,
  calcActionFramesV3,
  calcArmorPhysicalMitigationV3,
  calcCooldownFramesV3,
  calcFbrFramesV3,
  calcFhrFramesV3,
  calcMoveSpeedGridsPerSecV3,
  calcPeriodicIntervalFramesV3,
} from './breakpoints';
import {
  cloneVec6,
  createCombatEventV3,
  DifficultyTierLeechV3,
  evaluateSingleDamageInstanceV3,
  EventSequenceCounterV3,
  resolveHitLeechAndRecoveryV3,
  resolveIncomingPlayerDamageV3,
  SingleDamageInstanceInputV3,
  SubMasteryConversionConfigV3,
  SummonShareUnitV3,
  sumVec6,
  TargetDefenseProfileV3,
  WeaponHandStatsV3,
  zeroVec6,
} from './combatMath';
import { CompiledCharacterSheetV3 } from './compiler';
import { canonicalizeJsonV3, compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import { DefinitionRegistryV3 } from './definitions';
import { buildDefaultItemTriggeredActionCatalogV3 } from './itemAffixPool';
import {
  CombatKernelCallbacksV3,
  fireSentryDeathExplosion6AK2V3,
  onRouteActionWindupPaidV3,
  onRouteHeroShieldBlockV3,
  onRouteHeroWardBrokenV3,
  onRoutePersistentFieldEffectiveHitV3,
  onRouteSentryShotCompletedV3,
  onRouteSummonEffectiveHitV3,
  onStandardRouteActionImpactCompletedV3,
  processScheduledKeystonePulsesPhase2V3,
  selectNextRouteActionForPhase4V3,
  syncRouteFieldActionsToCatalogV3,
  tryResolveCustomRouteActionImpactV3,
} from './masteryCombatExecutor';
import {
  collectActiveS4EquipmentMechanicsV3,
  computeDynamicRouteHeroModifiersV3,
  createRouteCombatRuntimeV3,
  ensureEnemyRouteDebuffV3,
  expireRouteRuntimePhase1BuffsV3,
  RouteCombatRuntimeV3,
} from './masteryCombatRuntime';
import {
  getRouteKitV3,
  RouteEquipmentValidationResultV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import { OrderedPairKeyV3 } from './pairKeystones';
import { IsolatedRngBankV3 } from './rng';
import {
  PersistentFieldManagerV3,
  ProjectileSpatialTargetV3,
  resolveProjectileBatchV3,
} from './projectilesAndFields';
import {
  buildTriggerSpecsFromEffectsV3,
  RegisteredTriggerSpecV3,
  TriggerBudgetRuntimeV3,
  TriggerHookKindV3,
  TriggerSourceEventContextV3,
  TriggerSourceSlotV3,
} from './triggerEngine';
import {
  calcEffectiveSentryCapV3,
  calcHeroBareSpellScaleSV3,
  calcSummonCapacityV3,
  CompiledMercenarySheetV3,
  CompiledSummonWhitelistProfileV3,
  CompiledTrapWhitelistProfileV3,
  compileSummonWhitelistProfileV3,
  compileTrapWhitelistProfileV3,
  getActiveMercenaryTeamAuraEffectV3,
  MERCENARY_ARCHETYPES_V3,
  selectAllyTargetDeterministicV3,
  SentryTrapInstanceV3,
  spawnSummonInstanceV3,
  SummonKindV3,
  SummonUnitInstanceV3,
} from './unitsAndSummons';
import {
  ActionTagProfileV3,
  CombatEventV3,
  ELEMENT_INDEX_V3,
  ElementV3,
  EquipSlotV3,
  ItemInstanceV3,
  NormalizedEffectV3,
  RenderQualityTierV3,
  ResourceKindV3,
  SkillSlotKeyV3,
  V3_FRAMES_PER_SECOND,
  Vec6,
} from './types';

export const MAX_FURY_V3 = 100 as const;
export const MAX_HEAT_V3 = 100 as const;
export const MAX_CHARGES_V3 = 6 as const;
export const MAX_BONE_V3 = 6 as const;
export const MAX_CORPSES_V3 = 8 as const;
export const CORPSE_LIFETIME_FRAMES_V3 = 200 as const;
export const OUT_OF_COMBAT_WARD_DELAY_FRAMES_V3 = 75 as const; // 3s * 25F
export const FHR_TRIGGER_LIFE_RATIO_V3 = 0.15 as const;
export const FHR_IMMUNITY_WINDOW_FRAMES_V3 = 25 as const;
export const RECOVERY_SLIDING_WINDOW_FRAMES_V3 = 25 as const;

export interface CorpseEntryV3 {
  corpseId: string;
  sourceEnemyId: string;
  spawnFrame: number;
  expireFrame: number;
  x: number;
  y: number;
}

export interface CombatActionSpecV3 {
  actionId: string;
  skillSlot?: SkillSlotKeyV3;
  kind:
    | 'direct_hit'
    | 'projectile_batch'
    | 'place_field'
    | 'deploy_sentry'
    | 'overload_sentries'
    | 'summon_unit'
    | 'buff_or_mark';
  tagProfile: ActionTagProfileV3;
  speedDriver?: ActionSpeedDriverV3;
  baseFramesOverride?: number;
  flatFrameDelta?: number;
  rangeGrids?: number;
  aoeRadiusGrids?: number;
  aoeMaxTargets?: number;
  baseSourceKind: 'weapon' | 'spell' | 'explicit_vec6';
  spellElement?: ElementV3;
  explicitBaseVec?: Vec6;
  routeCoeff: number;
  addedDamageEffectiveness: number;
  effectiveSlvl?: number;
  /** Number of segments (e.g. Whirlwind 2 segments) */
  segmentCount?: number;
  segmentIntervalFrames?: number;
  requiresShield?: boolean;
  requiresWeapon?: boolean;
  dualWieldAlternate?: boolean;
  baseCooldownFrames?: number;
  costs?: Partial<Record<ResourceKindV3, number>>;
  /** Consume all current heat/charges and scale base damage per actually consumed unit */
  consumeAllResource?: {
    resource: 'heat' | 'charge';
    minRequired: number;
    perConsumedBaseBonusS?: number;
    perConsumedWeaponBonusW?: number;
    bonusElement: ElementV3;
  };
  /** Scale base damage per actual life paid (e.g. 4B-Q Sacrifice) */
  perPaidLifePhysBonus?: number;
  /** Resource gains granted once per root action on effective hit */
  gainOnHitOncePerAction?: Partial<Record<'mana' | 'fury' | 'heat' | 'charge' | 'bone', number>>;
  healMaxLifeRatioOnHitOnce?: number;
  extraAilmentChancePctPts?: Partial<Record<'bleed' | 'ignite' | 'poison', number>>;
  extraIgniteBaseDurationFrames?: number;
  extraChillFlat?: number;
  applyKnockback?: boolean;
  /** Projectile parameters when `kind === 'projectile_batch'` */
  projectileSpec?: {
    count: number;
    pierceChanceBonusRatio?: number;
    maxPierces?: number;
    chainCount?: number;
    splitCount?: number;
    extraSplitAfterChain?: number;
    returnAuthorized?: boolean;
    specialScatterAuthorized?: boolean;
    isHoming?: boolean;
  };
  /** Field parameters when `kind === 'place_field'` */
  fieldSpec?: {
    baseDurationFrames: number;
    basePeriodFrames: number;
    capForSkill?: number;
    radiusGrids?: number;
    maxTargetsPerTick?: number;
    isTracking?: boolean;
  };
  /** Sentry parameters when `kind === 'deploy_sentry'` */
  sentrySpec?: {
    baseSentryCap: number;
    baseDurationFrames: number;
    baseFirePeriodFrames: number;
    element: ElementV3;
    autoFireSpellScaleCoeff: number;
    autoFireAddedEffectiveness: number;
  };
  /** Summon parameters when `kind === 'summon_unit'` */
  summonSpec?: {
    summonKind: SummonKindV3;
    maxCountForKind?: number;
  };
  /** Mark / Buff parameters when `kind === 'buff_or_mark'` */
  markOrBuffSpec?: {
    markDurationFrames?: number;
    buffKey?: string;
    buffDurationFrames?: number;
    grantWardRatioOfMaxLife?: number;
  };
  /** Optional explicit proc coefficient override (`4AR: 触发系数1`) or cap (`4AL: 触发封顶.4`) */
  procCoeffOverride?: number;
  procCoeffCap?: number;
  /** Optional S3 route custom metadata payload */
  routeCustomMeta?: {
    kind: string;
    [key: string]: unknown;
  };
}

export interface EnemyCombatUnitV3 {
  unitId: string;
  creationOrder: number;
  name: string;
  level: number;
  isElite: boolean;
  isBoss: boolean;
  spawnsCorpse: boolean;
  xpReward: number;
  x: number;
  y: number;
  defense: TargetDefenseProfileV3;
  ailments: TargetAilmentStateV3;
  attackDamageByElem: Vec6;
  attackMode: 'attack' | 'spell';
  attackRangeGrids: number;
  baseAttackFrames: number;
  reflectPhysFlat: number;
  nextActionReadyFrame: number;
  markedUntilFrame: number;
  tauntedByUnitId: string | null;
  tauntedUntilFrame: number;
  /** Strictly prevents duplicate kill rewards, XP, loot opportunities, or corpses! */
  firstDeathRewardClaimed: boolean;
}

export interface PendingHeroActionWindupV3 {
  rootSeq: number;
  castEventSeq: number;
  action: CombatActionSpecV3;
  handUsed: 'main' | 'off';
  handStatsSnapshot: WeaponHandStatsV3;
  paidActual: Partial<Record<ResourceKindV3, number>>;
  paidBonusVecSnapshot: Vec6;
  targetIdAtRelease: string | null;
  impactFrame: number;
  remainingSegments: number;
  segmentIntervalFrames: number;
  onHitGainClaimed: boolean;
  actionTargetLohEffUsed: Record<string, number>;
}


export interface CombatHeroRuntimeStateV3 {
  unitId: string;
  slotId: string;
  compiled: CompiledCharacterSheetV3;
  difficulty: DifficultyTierLeechV3;
  x: number;
  y: number;
  currentLife: number;
  currentMana: number;
  currentWard: number;
  fury: number;
  heat: number;
  charges: number;
  bone: number;
  alive: boolean;
  dualWieldAuthorized: boolean;
  canWieldWeaponForBasicAttack: boolean;
  nextWeaponHand: 'main' | 'off';
  actionLockUntilFrame: number;
  fhrLockUntilFrame: number;
  lastFhrTriggeredFrame: number;
  fbrLockUntilFrame: number;
  nextSec3BWardOnPaidReadyFrame: number;
  nextWardOnHitTakenReadyFrame: number;
  nextBlinkAfterTReadyFrame: number;
  c05PaidManaAccumulator: number;
  lastDualElemManaRootSeq: number;
  heatOverloadLockUntilFrame: number;
  lastCombatInteractionFrame: number;
  cooldownReadyByAction: Record<string, number>;
  activeBuffUntilByKey: Record<string, number>;
  pendingWindup: PendingHeroActionWindupV3 | null;
  ailments: TargetAilmentStateV3;
  /** Sliding 25F recovery ledger: array of `{ frame, amount }` */
  recoveryWindow25F: Array<{ frame: number; amount: number }>;
  attackLeechRatio: number;
  spellLeechRatio: number;
  lifeOnHitFlat: number;
  reflectPhysFlat: number;
  dotLeechAuthorized: boolean;
  summonLeechLinkAuthorized: boolean;
  leechToWardAuthorized: boolean;
  manaShieldEnabled: boolean;
}

export interface MercenaryRuntimeStateV3 {
  sheet: CompiledMercenarySheetV3;
  currentLife: number;
  alive: boolean;
  x: number;
  y: number;
  nextActionReadyFrame: number;
  nextTauntReadyFrame: number;
}

export interface CombatSimulationStateV3 {
  logicalFrame: number;
  seqCounter: EventSequenceCounterV3;
  nextUnitCreationOrder: number;
  hero: CombatHeroRuntimeStateV3;
  enemies: EnemyCombatUnitV3[];
  summons: SummonUnitInstanceV3[];
  summonWhitelist: CompiledSummonWhitelistProfileV3;
  sentries: SentryTrapInstanceV3[];
  trapWhitelist: CompiledTrapWhitelistProfileV3;
  mercenary: MercenaryRuntimeStateV3 | null;
  fields: PersistentFieldManagerV3;
  triggers: TriggerBudgetRuntimeV3;
  registeredTriggers: RegisteredTriggerSpecV3[];
  triggeredActionCatalog: Record<string, CombatActionSpecV3>;
  rotationActions: CombatActionSpecV3[];
  corpses: CorpseEntryV3[];
  ledger: BattleAnalyticsLedgerV3;
  rewards: {
    killsTotal: number;
    xpTotal: number;
    lootOpportunityEnemyIds: string[];
  };
  /** Optional S3 route state machine & 56-keystone deterministic runtime */
  routeRuntime?: RouteCombatRuntimeV3 | null;
  /** Purely cosmetic render-tier counter; NEVER alters logical state or RNG streams! */
  cosmeticVfxParticlesSpawned: number;
}

function extractHeroSustainStatsFromEffects(
  effects: readonly NormalizedEffectV3[],
  activeRouteKey: string
): {
  attackLeechRatio: number;
  spellLeechRatio: number;
  lifeOnHitFlat: number;
  reflectPhysFlat: number;
  dotLeechAuthorized: boolean;
  summonLeechLinkAuthorized: boolean;
  leechToWardAuthorized: boolean;
  manaShieldEnabled: boolean;
  flatManaRegen: number;
  incManaRegen: number;
  flatLifeRegen: number;
  incWardRegen: number;
  furyGainInc: number;
  heatGainInc: number;
  fieldDurationInc: number;
  fieldPeriodSpeedRatio: number;
  bonusSummonCap: number;
} {
  let attackLeechRatio = 0;
  let spellLeechRatio = 0;
  let lifeOnHitFlat = 0;
  let reflectPhysFlat = 0;
  let dotLeechAuthorized = false;
  let summonLeechLinkAuthorized = false;
  let leechToWardAuthorized = false;
  let manaShieldEnabled = false;
  let flatManaRegen = 0;
  let incManaRegen = 0;
  let flatLifeRegen = 0;
  let incWardRegen = 0;
  let furyGainInc = 0;
  let heatGainInc = 0;
  let fieldDurationInc = 0;
  let fieldPeriodSpeedRatio = 0;
  let bonusSummonCap = 0;

  const seen = new Set<string>();
  for (const eff of effects) {
    if (seen.has(eff.id)) continue;
    if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
    const isStaticActive =
      eff.condition.kind === 'always' ||
      (eff.condition.kind === 'route_is' && eff.condition.routeKey === activeRouteKey);
    if (!isStaticActive) continue;
    seen.add(eff.id);
    switch (eff.key) {
      case 'attack_leech':
        attackLeechRatio += eff.normalizedValue;
        break;
      case 'spell_leech':
        spellLeechRatio += eff.normalizedValue;
        break;
      case 'life_on_hit':
        lifeOnHitFlat += eff.normalizedValue;
        break;
      case 'reflect_phys':
        reflectPhysFlat += eff.normalizedValue;
        break;
      case 'authorize_dot_leech':
        if (eff.normalizedValue > 0) dotLeechAuthorized = true;
        break;
      case 'authorize_summon_leech_link':
        if (eff.normalizedValue > 0) summonLeechLinkAuthorized = true;
        break;
      case 'authorize_leech_to_ward':
        if (eff.normalizedValue > 0) leechToWardAuthorized = true;
        break;
      case 'mana_shield_enable':
        if (eff.normalizedValue > 0) manaShieldEnabled = true;
        break;
      case 'mana_regen_per_sec':
        if (eff.op === 'flat') flatManaRegen += eff.normalizedValue;
        else if (eff.op === 'inc') incManaRegen += eff.normalizedValue;
        break;
      case 'life_regen_per_sec':
        if (eff.op === 'flat') flatLifeRegen += eff.normalizedValue;
        break;
      case 'ward_regen':
        incWardRegen += eff.normalizedValue;
        break;
      case 'fury_gain':
        furyGainInc += eff.normalizedValue;
        break;
      case 'heat_gain':
        heatGainInc += eff.normalizedValue;
        break;
      case 'field_duration':
        fieldDurationInc += eff.normalizedValue;
        break;
      case 'period_speed':
        fieldPeriodSpeedRatio += eff.normalizedValue;
        break;
      case 'summon_cap':
        bonusSummonCap += Math.floor(eff.normalizedValue);
        break;
    }
  }

  return {
    attackLeechRatio,
    spellLeechRatio,
    lifeOnHitFlat,
    reflectPhysFlat,
    dotLeechAuthorized,
    summonLeechLinkAuthorized,
    leechToWardAuthorized,
    manaShieldEnabled,
    flatManaRegen,
    incManaRegen,
    flatLifeRegen,
    incWardRegen,
    furyGainInc,
    heatGainInc,
    fieldDurationInc,
    fieldPeriodSpeedRatio,
    bonusSummonCap,
  };
}

export function createEnemyCombatUnitV3(params: {
  unitId: string;
  creationOrder: number;
  name?: string;
  level?: number;
  maxLife: number;
  currentWard?: number;
  baseResPctPts?: Vec6;
  armor?: number;
  dodgeRatio?: number;
  blockRatio?: number;
  hasShield?: boolean;
  isElite?: boolean;
  isBoss?: boolean;
  spawnsCorpse?: boolean;
  xpReward?: number;
  x?: number;
  y?: number;
  attackDamageByElem?: Vec6;
  attackMode?: 'attack' | 'spell';
  attackRangeGrids?: number;
  baseAttackFrames?: number;
  reflectPhysFlat?: number;
  firstActionFrame?: number;
}): EnemyCombatUnitV3 {
  const isBoss = Boolean(params.isBoss);
  return {
    unitId: params.unitId,
    creationOrder: params.creationOrder,
    name: params.name ?? params.unitId,
    level: params.level ?? 50,
    isElite: Boolean(params.isElite),
    isBoss,
    spawnsCorpse: params.spawnsCorpse ?? !isBoss,
    xpReward: params.xpReward ?? (isBoss ? 500 : params.isElite ? 150 : 40),
    x: params.x ?? 2,
    y: params.y ?? 0,
    defense: {
      targetId: params.unitId,
      targetKind: 'monster',
      level: params.level ?? 50,
      isBoss,
      isElite: Boolean(params.isElite),
      baseResPctPts: params.baseResPctPts ? cloneVec6(params.baseResPctPts) : zeroVec6(),
      armor: params.armor ?? 0,
      dodgeRatio: params.dodgeRatio ?? 0,
      blockRatio: params.blockRatio ?? 0,
      hasShield: params.hasShield ?? false,
      currentWard: params.currentWard ?? 0,
      currentLife: params.maxLife,
      maxLife: params.maxLife,
    },
    ailments: createTargetAilmentStateV3(params.unitId, isBoss),
    attackDamageByElem: params.attackDamageByElem ? cloneVec6(params.attackDamageByElem) : zeroVec6(),
    attackMode: params.attackMode ?? 'attack',
    attackRangeGrids: params.attackRangeGrids ?? 2,
    baseAttackFrames: Math.max(4, params.baseAttackFrames ?? 25),
    reflectPhysFlat: Math.max(0, params.reflectPhysFlat ?? 0),
    nextActionReadyFrame: params.firstActionFrame ?? 0,
    markedUntilFrame: 0,
    tauntedByUnitId: null,
    tauntedUntilFrame: 0,
    firstDeathRewardClaimed: false,
  };
}

export function createCombatSimulationStateV3(params: {
  compiledHero: CompiledCharacterSheetV3;
  difficulty?: DifficultyTierLeechV3;
  initialFrame?: number;
  heroX?: number;
  heroY?: number;
  initialLife?: number;
  initialMana?: number;
  initialWard?: number;
  dualWieldAuthorized?: boolean;
  canWieldWeaponForBasicAttack?: boolean;
  manaShieldEnabled?: boolean;
  enemies?: EnemyCombatUnitV3[];
  mercenarySheet?: CompiledMercenarySheetV3 | null;
  rotationActions?: CombatActionSpecV3[];
  registeredTriggers?: RegisteredTriggerSpecV3[];
  triggeredActionCatalog?: Record<string, CombatActionSpecV3>;
  routeRuntime?: RouteCombatRuntimeV3 | null;
}): CombatSimulationStateV3 {
  const c = params.compiledHero;
  if (c.quarantined) {
    throw new Error(
      `[V3 CombatKernel] Quarantined hero "${c.slotId}" blocked from combat: ${c.quarantineReasons.join(', ')}`
    );
  }
  const sus = extractHeroSustainStatsFromEffects(c.effects, `${c.primaryMastery}.${c.routeBranch}`);
  const s4 = collectActiveS4EquipmentMechanicsV3(c);
  const heroUnitId = `hero:${c.slotId}`;
  const startFrame = params.initialFrame ?? 0;

  return {
    logicalFrame: startFrame,
    seqCounter: { nextSeq: 1 },
    nextUnitCreationOrder: 100,
    hero: {
      unitId: heroUnitId,
      slotId: c.slotId,
      compiled: c,
      difficulty: params.difficulty ?? 'normal',
      x: params.heroX ?? 0,
      y: params.heroY ?? 0,
      currentLife: params.initialLife ?? c.maxLife,
      currentMana: params.initialMana ?? c.maxMana,
      currentWard: Math.min(c.playerCaps.wardCap, Math.max(0, params.initialWard ?? 0)),
      fury: 0,
      heat: 0,
      charges: 0,
      bone: 0,
      alive: (params.initialLife ?? c.maxLife) > 0,
      dualWieldAuthorized: Boolean(params.dualWieldAuthorized),
      canWieldWeaponForBasicAttack: params.canWieldWeaponForBasicAttack ?? true,
      nextWeaponHand: 'main',
      actionLockUntilFrame: startFrame,
      fhrLockUntilFrame: 0,
      lastFhrTriggeredFrame: -9999,
      fbrLockUntilFrame: 0,
      nextSec3BWardOnPaidReadyFrame: 0,
      nextWardOnHitTakenReadyFrame: 0,
      nextBlinkAfterTReadyFrame: 0,
      c05PaidManaAccumulator: 0,
      lastDualElemManaRootSeq: -1,
      heatOverloadLockUntilFrame: 0,
      lastCombatInteractionFrame: startFrame,
      cooldownReadyByAction: {},
      activeBuffUntilByKey: {},
      pendingWindup: null,
      ailments: createTargetAilmentStateV3(heroUnitId, false, s4.cannotBeFrozen),
      recoveryWindow25F: [],
      attackLeechRatio: sus.attackLeechRatio,
      spellLeechRatio: sus.spellLeechRatio,
      lifeOnHitFlat: sus.lifeOnHitFlat,
      reflectPhysFlat: sus.reflectPhysFlat,
      dotLeechAuthorized: sus.dotLeechAuthorized,
      summonLeechLinkAuthorized: sus.summonLeechLinkAuthorized,
      leechToWardAuthorized: sus.leechToWardAuthorized,
      manaShieldEnabled: Boolean(params.manaShieldEnabled || sus.manaShieldEnabled),
    },
    enemies: params.enemies ? [...params.enemies] : [],
    summons: [],
    summonWhitelist: compileSummonWhitelistProfileV3(c.effects),
    sentries: [],
    trapWhitelist: compileTrapWhitelistProfileV3(c.effects, c.speedsPctPts.deploy),
    mercenary: params.mercenarySheet
      ? {
          sheet: params.mercenarySheet,
          currentLife: params.mercenarySheet.maxLife,
          alive: true,
          x: (params.heroX ?? 0) + 0.5,
          y: params.heroY ?? 0,
          nextActionReadyFrame: startFrame,
          nextTauntReadyFrame: startFrame,
        }
      : null,
    fields: new PersistentFieldManagerV3(),
    triggers: new TriggerBudgetRuntimeV3(),
    registeredTriggers: params.registeredTriggers ? [...params.registeredTriggers] : [],
    triggeredActionCatalog: params.triggeredActionCatalog
      ? { ...params.triggeredActionCatalog }
      : {},
    rotationActions: params.rotationActions ? [...params.rotationActions] : [],
    corpses: [],
    ledger: new BattleAnalyticsLedgerV3(),
    rewards: {
      killsTotal: 0,
      xpTotal: 0,
      lootOpportunityEnemyIds: [],
    },
    routeRuntime: params.routeRuntime ?? null,
    cosmeticVfxParticlesSpawned: 0,
  };
}

/**
 * S3 convenience constructor: builds a full route-aware combat simulation with automatic
 * route weapon/shield/dual-wield/replacement validation (`Q18/Q19/Q32`), `16`-route default
 * priority state machine, and `56` ordered dual-class keystone runtime tracking.
 */
export function createRouteCombatSimulationV3(params: {
  compiledHero: CompiledCharacterSheetV3;
  equippedUids?: Partial<Record<EquipSlotV3, string>>;
  itemLedger?: Readonly<Record<string, ItemInstanceV3>>;
  registry?: DefinitionRegistryV3;
  equipmentLegalityOverride?: RouteEquipmentValidationResultV3;
  extraGrantedKeystonePairs?: readonly OrderedPairKeyV3[];
  difficulty?: DifficultyTierLeechV3;
  initialFrame?: number;
  heroX?: number;
  heroY?: number;
  initialLife?: number;
  initialMana?: number;
  initialWard?: number;
  initialFury?: number;
  initialHeat?: number;
  initialCharges?: number;
  initialBone?: number;
  manaShieldEnabled?: boolean;
  enemies?: EnemyCombatUnitV3[];
  mercenarySheet?: CompiledMercenarySheetV3 | null;
  registeredTriggers?: RegisteredTriggerSpecV3[];
  triggeredActionCatalog?: Record<string, CombatActionSpecV3>;
}): CombatSimulationStateV3 {
  const c = params.compiledHero;
  const kit = getRouteKitV3(c.primaryMastery, c.routeBranch);
  const legality: RouteEquipmentValidationResultV3 | null =
    params.equipmentLegalityOverride ??
    (params.equippedUids && params.itemLedger && params.registry
      ? validateRouteEquipmentLegalityV3({
          primaryMastery: c.primaryMastery,
          routeBranch: c.routeBranch,
          mutexNode: c.primaryTree.activeMutexNode,
          equippedUids: params.equippedUids,
          ledger: params.itemLedger,
          registry: params.registry,
        })
      : null);

  const dualWieldAuthorized = legality
    ? legality.dualWieldActive
    : kit.weaponRule.dualWieldRule !== 'forbidden' && Boolean(c.offHandWeapon.weaponUid);

  const routeRuntime = createRouteCombatRuntimeV3({
    compiled: c,
    equipmentValid: legality ? legality.valid : true,
    equipmentViolationCodes: legality ? legality.violations.map(v => v.code) : [],
    extraGrantedKeystonePairs: params.extraGrantedKeystonePairs,
  });

  const heroUnitId = `hero:${c.slotId}`;
  const slotByUid = new Map<string, TriggerSourceSlotV3>();
  if (params.equippedUids) {
    for (const [eqSlot, uid] of Object.entries(params.equippedUids)) {
      if (uid) slotByUid.set(uid, eqSlot as TriggerSourceSlotV3);
    }
  }
  const autoTriggers =
    params.registeredTriggers ??
    buildTriggerSpecsFromEffectsV3({
      effects: c.effects,
      ownerId: heroUnitId,
      actorId: heroUnitId,
      slotResolver: (sourceId, eff) => {
        const mapped = slotByUid.get(sourceId);
        if (mapped) return mapped;
        return eff.originHand === 'main' ? 'main_hand' : eff.originHand === 'off' ? 'off_hand' : 'other';
      },
    });
  const mergedCatalog: Record<string, CombatActionSpecV3> = {
    ...buildDefaultItemTriggeredActionCatalogV3(),
    ...(params.triggeredActionCatalog ?? {}),
  };

  const sim = createCombatSimulationStateV3({
    compiledHero: c,
    difficulty: params.difficulty,
    initialFrame: params.initialFrame,
    heroX: params.heroX,
    heroY: params.heroY,
    initialLife: params.initialLife,
    initialMana: params.initialMana,
    initialWard: params.initialWard,
    dualWieldAuthorized,
    canWieldWeaponForBasicAttack: Boolean(c.mainHandWeapon.weaponUid),
    manaShieldEnabled: params.manaShieldEnabled,
    enemies: params.enemies,
    mercenarySheet: params.mercenarySheet,
    registeredTriggers: autoTriggers,
    triggeredActionCatalog: mergedCatalog,
    routeRuntime,
  });

  if (params.initialFury !== undefined) {
    sim.hero.fury = Math.min(MAX_FURY_V3, Math.max(0, params.initialFury));
  }
  if (params.initialHeat !== undefined) {
    sim.hero.heat = Math.min(MAX_HEAT_V3, Math.max(0, params.initialHeat));
  }
  if (params.initialCharges !== undefined) {
    sim.hero.charges = Math.min(MAX_CHARGES_V3, Math.max(0, Math.floor(params.initialCharges)));
  }
  if (params.initialBone !== undefined) {
    const s4Bone = collectActiveS4EquipmentMechanicsV3(c).boneCapBonus;
    sim.hero.bone = Math.min(
      Math.max(0, MAX_BONE_V3 + s4Bone),
      Math.max(0, Math.floor(params.initialBone))
    );
  }

  syncRouteFieldActionsToCatalogV3(sim);
  return sim;
}

function getHeroRecoveredIn25FWindow(hero: CombatHeroRuntimeStateV3, currentFrame: number): number {
  hero.recoveryWindow25F = hero.recoveryWindow25F.filter(
    r => currentFrame - r.frame < RECOVERY_SLIDING_WINDOW_FRAMES_V3
  );
  return hero.recoveryWindow25F.reduce((s, r) => s + r.amount, 0);
}

function applyHeroRecoveryWithWindowV3(params: {
  state: CombatSimulationStateV3;
  frame: number;
  rootSeq: number;
  parentSeq: number;
  depth: number;
  actionId: string;
  mode: ActionTagProfileV3['mode'];
  nature: ActionTagProfileV3['nature'];
  actualLifeDamageDealt: number;
  isEffectiveHit: boolean;
  addedEffectiveness: number;
  segmentWeight: number;
  actionTargetLohTracker?: Record<string, number>;
  targetId?: string;
  extraLifeOnHitFlat?: number;
  dotLeechTemporarilyAuthorized?: boolean;
  outEvents: CombatEventV3[];
}): { lifeRecovered: number; wardRecovered: number } {
  const hero = params.state.hero;
  if (!hero.alive) return { lifeRecovered: 0, wardRecovered: 0 };

  const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, params.frame);
  const usedInWindow = getHeroRecoveredIn25FWindow(hero, params.frame);

  // Enforce COMBAT.md §速度: "击回每段乘点伤效用×段权，同动作同目标累计效用≤1"
  let effForLoh = Math.min(1, Math.max(0, params.addedEffectiveness * params.segmentWeight));
  if (params.actionTargetLohTracker && params.targetId) {
    const prevUsed = params.actionTargetLohTracker[params.targetId] ?? 0;
    const allowedRem = Math.max(0, 1 - prevUsed);
    effForLoh = Math.min(effForLoh, allowedRem);
    params.actionTargetLohTracker[params.targetId] = prevUsed + effForLoh;
  }

  const s4DisableLeech = collectActiveS4EquipmentMechanicsV3(hero.compiled).disableLeech;
  const rec = resolveHitLeechAndRecoveryV3({
    mode: params.mode,
    nature: params.nature,
    actualLifeDamageDealt: params.actualLifeDamageDealt,
    isEffectiveHit: params.isEffectiveHit,
    attackLeechRatio: s4DisableLeech ? 0 : hero.attackLeechRatio,
    spellLeechRatio: s4DisableLeech ? 0 : hero.spellLeechRatio,
    lifeOnHitFlat: hero.lifeOnHitFlat + (params.extraLifeOnHitFlat ?? 0),
    addedEffectiveness: effForLoh,
    segmentWeight: 1,
    dotLeechAuthorized:
      !s4DisableLeech && Boolean(hero.dotLeechAuthorized || params.dotLeechTemporarilyAuthorized),
    summonLinkAuthorized: hero.summonLeechLinkAuthorized,
    leechToWardAuthorized: hero.leechToWardAuthorized,
    difficulty: hero.difficulty,
    maxLife: hero.compiled.maxLife,
    alreadyRecoveredIn25FWindow: usedInWindow,
    antiHealActive: heroMods.bleedStacksTotal > 0,
  });

  if (rec.cappedTotalRecovery <= 0) {
    return { lifeRecovered: 0, wardRecovered: 0 };
  }

  // Record pre-antiheal window consumption against 25F cap
  const windowConsumed =
    heroMods.bleedStacksTotal > 0 ? rec.cappedTotalRecovery / 0.7 : rec.cappedTotalRecovery;
  hero.recoveryWindow25F.push({ frame: params.frame, amount: windowConsumed });

  const prevLife = hero.currentLife;
  const prevWard = hero.currentWard;
  hero.currentLife = Math.min(hero.compiled.maxLife, hero.currentLife + rec.lifeRecovered);
  hero.currentWard = Math.min(
    hero.compiled.playerCaps.wardCap,
    hero.currentWard + rec.wardRecovered
  );

  const actualLifeGain = hero.currentLife - prevLife;
  const actualWardGain = hero.currentWard - prevWard;

  if (actualLifeGain > 0 || actualWardGain > 0) {
    const ev = createCombatEventV3(params.state.seqCounter, {
      frame: params.frame,
      root: params.rootSeq,
      parent: params.parentSeq,
      depth: params.depth + 1,
      actor: hero.unitId,
      owner: hero.unitId,
      target: hero.unitId,
      action: params.actionId,
      kind: 'leech',
      tags: ['recovery', params.mode],
      sourceIds: [],
      flags: [
        `life_rec:${actualLifeGain.toFixed(4)}`,
        `ward_rec:${actualWardGain.toFixed(4)}`,
      ],
    });
    params.outEvents.push(ev);
    params.state.ledger.recordEvent(ev);
  }

  return { lifeRecovered: actualLifeGain, wardRecovered: actualWardGain };
}

function claimEnemyFirstDeathIfDeadV3(
  state: CombatSimulationStateV3,
  enemy: EnemyCombatUnitV3,
  frame: number,
  killerActorId: string,
  killerActionId: string,
  rootSeq: number,
  parentSeq: number | null,
  depth: number,
  outEvents: CombatEventV3[],
  outTriggerContexts: TriggerSourceEventContextV3[],
  ancestorKeys: readonly string[] = [],
  parentModeTag?: 'reaction' | 'reflect'
): boolean {
  if (enemy.defense.currentLife > 0 || enemy.firstDeathRewardClaimed) {
    return false;
  }
  enemy.firstDeathRewardClaimed = true;
  state.rewards.killsTotal += 1;
  state.rewards.xpTotal += enemy.xpReward;
  state.rewards.lootOpportunityEnemyIds.push(enemy.unitId);

  const killEv = createCombatEventV3(state.seqCounter, {
    frame,
    root: rootSeq,
    parent: parentSeq,
    depth: parentSeq === null ? 0 : depth + 1,
    actor: killerActorId,
    owner: state.hero.unitId,
    target: enemy.unitId,
    action: killerActionId,
    kind: 'kill',
    tags: [
      'kill',
      ...(parentModeTag ? [parentModeTag] : []),
      ...(enemy.isBoss ? ['boss'] : []),
      ...(enemy.isElite ? ['elite'] : []),
    ],
    sourceIds: [],
    flags: [`xp:${enemy.xpReward}`, 'unique_first_death_reward'],
  });
  outEvents.push(killEv);
  state.ledger.recordEvent(killEv);

  outTriggerContexts.push({
    frame,
    hook: 'on_kill',
    rootSeq: killEv.root,
    parentEventSeq: killEv.seq,
    parentDepth: killEv.depth,
    parentActionId: killerActionId,
    parentModeTag,
    actorId: killerActorId,
    ownerId: state.hero.unitId,
    targetId: enemy.unitId,
    tags: killEv.tags,
    isNonDamageEvent: true,
    ancestorKeys,
  });
  // S4 On-Kill recovery: `uniq_wt3_reaper_blade` (life_on_kill_pct 5%) & `4B-K2` (T kill heal 10%)
  if (state.hero.alive) {
    const s4Kill = collectActiveS4EquipmentMechanicsV3(state.hero.compiled);
    let killHealRatio = s4Kill.lifeOnKillRatio;
    if (
      killerActionId === 'zealot_penitent.B.T' &&
      s4Kill.mechs.has('mech.4B_K2_t_kill_heal_10')
    ) {
      killHealRatio += 0.10;
    }
    if (killHealRatio > 0) {
      const hMods = inspectTargetAilmentModifiersV3(state.hero.ailments, frame);
      state.hero.currentLife = Math.min(
        state.hero.compiled.maxLife,
        state.hero.currentLife +
          state.hero.compiled.maxLife * killHealRatio * hMods.antiHealMultiplier
      );
    }
  }

  if (enemy.spawnsCorpse) {
    if (
      state.hero.alive &&
      collectActiveS4EquipmentMechanicsV3(state.hero.compiled).mechs.has('mech.MF2B_corpse_mana_3')
    ) {
      state.hero.currentMana = Math.min(state.hero.compiled.maxMana, state.hero.currentMana + 3);
    }
    while (state.corpses.length >= MAX_CORPSES_V3) {
      state.corpses.shift(); // "尸体8个保留200F，超额弃最旧"
    }
    const corpse: CorpseEntryV3 = {
      corpseId: `corpse:${enemy.unitId}@${frame}`,
      sourceEnemyId: enemy.unitId,
      spawnFrame: frame,
      expireFrame: frame + CORPSE_LIFETIME_FRAMES_V3,
      x: enemy.x,
      y: enemy.y,
    };
    state.corpses.push(corpse);
    const cEv = createCombatEventV3(state.seqCounter, {
      frame,
      root: killEv.root,
      parent: killEv.seq,
      depth: killEv.depth + 1,
      actor: enemy.unitId,
      owner: state.hero.unitId,
      target: enemy.unitId,
      action: killerActionId,
      kind: 'corpse_spawn',
      tags: ['corpse'],
      sourceIds: [],
      flags: [`corpse_count:${state.corpses.length}`, `expire:${corpse.expireFrame}`],
    });
    outEvents.push(cEv);
    state.ledger.recordEvent(cEv);

    // 8+2 Keystone (`施毒按X，死亡造额外1尸`): spawns 1 extra corpse on non-Boss enemy death while debuff active
    const extraCorpseUntil =
      state.routeRuntime?.enemyDebuffsById[enemy.unitId]?.extraCorpseOnDeathUntilFrame ?? 0;
    if (frame < extraCorpseUntil) {
      spawnCorpseAtPositionV3(
        state,
        frame,
        enemy.x,
        enemy.y,
        `${enemy.unitId}_extra`,
        'keystone.8+2.extra_corpse',
        killEv.root,
        killEv.seq,
        killEv.depth + 1,
        outEvents
      );
    }
  }

  return true;
}

function spawnCorpseAtPositionV3(
  state: CombatSimulationStateV3,
  frame: number,
  x: number,
  y: number,
  sourceTag: string,
  actionId: string,
  rootSeq: number,
  parentSeq: number,
  depth: number,
  outEvents: CombatEventV3[]
): void {
  while (state.corpses.length >= MAX_CORPSES_V3) {
    state.corpses.shift();
  }
  const corpse: CorpseEntryV3 = {
    corpseId: `corpse:${sourceTag}@${frame}#${state.seqCounter.nextSeq}`,
    sourceEnemyId: sourceTag,
    spawnFrame: frame,
    expireFrame: frame + CORPSE_LIFETIME_FRAMES_V3,
    x,
    y,
  };
  state.corpses.push(corpse);
  const cEv = createCombatEventV3(state.seqCounter, {
    frame,
    root: rootSeq,
    parent: parentSeq,
    depth,
    actor: state.hero.unitId,
    owner: state.hero.unitId,
    target: null,
    action: actionId,
    kind: 'corpse_spawn',
    tags: ['corpse'],
    sourceIds: [],
    flags: [`corpse_count:${state.corpses.length}`, `expire:${corpse.expireFrame}`],
  });
  outEvents.push(cEv);
  state.ledger.recordEvent(cEv);
  if (
    state.hero.alive &&
    collectActiveS4EquipmentMechanicsV3(state.hero.compiled).mechs.has('mech.MF2B_corpse_mana_3')
  ) {
    state.hero.currentMana = Math.min(state.hero.compiled.maxMana, state.hero.currentMana + 3);
  }
}

function recordPartialDotSettlementsV3(
  state: CombatSimulationStateV3,
  frame: number,
  settlements: readonly DotTickSettlementSummaryV3[],
  rootSeq: number,
  parentSeq: number,
  depth: number,
  outEvents: CombatEventV3[],
  _outTriggerContexts: TriggerSourceEventContextV3[]
): void {
  const tempDotLeech = Boolean(
    state.routeRuntime && frame < state.routeRuntime.ksDotLeech50FUntilFrame
  );
  for (const dotSum of settlements) {
    for (const item of dotSum.byOwnerAndKind) {
      const elemVec = zeroVec6();
      elemVec[ELEMENT_INDEX_V3[item.element]] = item.effectiveDamage;
      state.ledger.recordOutgoingDamageSample({
        frame,
        actorId: item.actorId,
        actionId: item.actionId,
        eventKind: 'dot_tick',
        tags: ['dot', item.kind, item.element],
        depth,
        postMitigationByElem: elemVec,
        actualEffectiveDealt: item.effectiveDamage,
        wardAbsorbed: item.wardAbsorbed,
        overkill: 0,
        immuneBlocked: 0,
      });
      if (
        item.ownerId === state.hero.unitId &&
        (state.hero.dotLeechAuthorized || tempDotLeech) &&
        item.lifeDealt > 0
      ) {
        applyHeroRecoveryWithWindowV3({
          state,
          frame,
          rootSeq,
          parentSeq: dotSum.events[0]?.seq ?? parentSeq,
          depth,
          actionId: item.actionId,
          mode: 'spell',
          nature: 'dot',
          actualLifeDamageDealt: item.lifeDealt,
          isEffectiveHit: false,
          addedEffectiveness: 1,
          segmentWeight: 1,
          dotLeechTemporarilyAuthorized: tempDotLeech,
          outEvents,
        });
      }
    }
    if (dotSum.overkill > 0) {
      state.ledger.recordOutgoingDamageSample({
        frame,
        actorId: dotSum.byOwnerAndKind[0]?.actorId ?? state.hero.unitId,
        actionId: dotSum.byOwnerAndKind[0]?.actionId ?? 'dot',
        eventKind: 'dot_tick',
        tags: ['dot'],
        depth,
        postMitigationByElem: zeroVec6(),
        actualEffectiveDealt: 0,
        wardAbsorbed: 0,
        overkill: dotSum.overkill,
        immuneBlocked: 0,
      });
    }
  }
}

function makeKernelCallbacksV3(
  state: CombatSimulationStateV3,
  frame: number
): CombatKernelCallbacksV3 {
  return {
    executeDamageAgainstEnemy: executeDamageAgainstEnemyV3,
    spawnCorpseAt: (x, y, sourceTag, actionId, rootSeq, parentSeq, depth, outEvents) =>
      spawnCorpseAtPositionV3(
        state,
        frame,
        x,
        y,
        sourceTag,
        actionId,
        rootSeq,
        parentSeq,
        depth,
        outEvents
      ),
    recordDotSettlements: (settlements, rootSeq, parentSeq, depth, outEvents, outTrig) =>
      recordPartialDotSettlementsV3(
        state,
        frame,
        settlements,
        rootSeq,
        parentSeq,
        depth,
        outEvents,
        outTrig
      ),
    canPayCosts: (costs, applyCostReduction) =>
      canPayHeroResourceCostsV3(state, costs, applyCostReduction),
  };
}

function markHeroDeathCleanupV3(
  state: CombatSimulationStateV3,
  frame: number,
  killerId: string,
  actionId: string,
  outEvents: CombatEventV3[]
): void {
  const hero = state.hero;
  if (!hero.alive) return;
  hero.alive = false;
  hero.currentLife = 0;
  // COMBAT.md §速度: "死亡清临时量" & "中断不退费、不生成未发射段"
  hero.fury = 0;
  hero.heat = 0;
  hero.charges = 0;
  hero.bone = 0;
  hero.pendingWindup = null;

  const dEv = createCombatEventV3(state.seqCounter, {
    frame,
    actor: hero.unitId,
    owner: killerId,
    target: hero.unitId,
    action: actionId,
    kind: 'death',
    tags: ['hero_death'],
    sourceIds: [],
    flags: ['temp_resources_cleared'],
  });
  outEvents.push(dEv);
  state.ledger.recordEvent(dEv);
}

/**
 * Switches preset safely per COMBAT.md §速度 & AUTOMATION.md §保存与执行:
 * Retains `min(current, newMax)` vitals, clamps legal temporary resource remainders without refilling,
 * and preserves existing action cooldowns!
 */
export function applySafeCombatPresetSwitchV3(
  state: CombatSimulationStateV3,
  newCompiled: CompiledCharacterSheetV3
): void {
  const hero = state.hero;
  hero.compiled = newCompiled;
  hero.currentLife = Math.min(hero.currentLife, newCompiled.maxLife);
  hero.currentMana = Math.min(hero.currentMana, newCompiled.maxMana);
  hero.currentWard = Math.min(hero.currentWard, newCompiled.playerCaps.wardCap);
  hero.fury = Math.min(MAX_FURY_V3, Math.max(0, hero.fury));
  hero.heat = Math.min(MAX_HEAT_V3, Math.max(0, hero.heat));
  hero.charges = Math.min(MAX_CHARGES_V3, Math.max(0, hero.charges));
  const s4Preset = collectActiveS4EquipmentMechanicsV3(newCompiled);
  hero.bone = Math.min(Math.max(0, MAX_BONE_V3 + s4Preset.boneCapBonus), Math.max(0, hero.bone));
  hero.ailments.cannotBeFrozen = s4Preset.cannotBeFrozen;
  const sus = extractHeroSustainStatsFromEffects(
    newCompiled.effects,
    `${newCompiled.primaryMastery}.${newCompiled.routeBranch}`
  );
  hero.attackLeechRatio = sus.attackLeechRatio;
  hero.spellLeechRatio = sus.spellLeechRatio;
  hero.lifeOnHitFlat = sus.lifeOnHitFlat;
  hero.reflectPhysFlat = sus.reflectPhysFlat;
  hero.dotLeechAuthorized = sus.dotLeechAuthorized;
  hero.summonLeechLinkAuthorized = sus.summonLeechLinkAuthorized;
  hero.leechToWardAuthorized = sus.leechToWardAuthorized;
  hero.manaShieldEnabled = sus.manaShieldEnabled;
  state.summonWhitelist = compileSummonWhitelistProfileV3(newCompiled.effects);
  state.trapWhitelist = compileTrapWhitelistProfileV3(
    newCompiled.effects,
    newCompiled.speedsPctPts.deploy
  );
}

function executeDamageAgainstEnemyV3(params: {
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
}): {
  isEffectiveHit: boolean;
  isCrit: boolean;
  convertedVec: Vec6;
  effectiveVec: Vec6;
  actualDealt: number;
  lifeDealt: number;
  targetKilled: boolean;
  hitEventSeq: number;
  rootSeq: number;
} {
  const { state, enemy } = params;
  state.hero.lastCombatInteractionFrame = params.frame;

  const mods = inspectTargetAilmentModifiersV3(enemy.ailments, params.frame);
  const adjustedEnemyRes = cloneVec6(enemy.defense.baseResPctPts);
  const rt = state.routeRuntime;
  let routeDynMods: ReturnType<typeof computeDynamicRouteHeroModifiersV3> | null = null;
  if (rt && rt.enabled) {
    routeDynMods = computeDynamicRouteHeroModifiersV3({
      compiled: state.hero.compiled,
      rt,
      activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
      frame: params.frame,
      currentLife: state.hero.currentLife,
      currentFury: state.hero.fury,
      currentHeat: state.hero.heat,
      targetIsMarked: params.frame < enemy.markedUntilFrame,
    });
    const enemyDebuff = rt.enemyDebuffsById[enemy.unitId];
    if (enemyDebuff) {
      if (params.frame < enemyDebuff.lowerLightRes12UntilFrame) {
        adjustedEnemyRes[ELEMENT_INDEX_V3.light] -= 12;
      }
      if (params.frame < enemyDebuff.lowerPoisonRes6UntilFrame) {
        adjustedEnemyRes[ELEMENT_INDEX_V3.poison] -= 6;
      }
      if (params.frame < enemyDebuff.lowerPhysRes15UntilFrame) {
        adjustedEnemyRes[ELEMENT_INDEX_V3.phys] -= 15;
      }
      if (params.frame < enemyDebuff.lowerPhysRes10UntilFrame) {
        adjustedEnemyRes[ELEMENT_INDEX_V3.phys] -= 10;
      }
    }
    if (
      routeDynMods.aura2BLowerPoisonRes10Active &&
      Math.hypot(enemy.x - state.hero.x, enemy.y - state.hero.y) <= 3 + 1e-9
    ) {
      adjustedEnemyRes[ELEMENT_INDEX_V3.poison] -= 10;
    }
  }

  const targetDefWithStates: TargetDefenseProfileV3 = {
    ...enemy.defense,
    baseResPctPts: adjustedEnemyRes,
    vulnerabilityRatio: (enemy.defense.vulnerabilityRatio ?? 0) + mods.shockVulnerabilityRatio,
    poisonCorrosionStacks: (enemy.defense.poisonCorrosionStacks ?? 0) + mods.poisonCorrosionStacks,
  };

  const extraTagsWithSlot: string[] = [
    ...(params.action.tagProfile.extraTags ?? []),
    ...(params.action.skillSlot ? [`slot_${params.action.skillSlot}`] : []),
  ];
  const mergedTagProfile: ActionTagProfileV3 = {
    ...params.action.tagProfile,
    forms: params.extraFormTags
      ? Array.from(new Set([...params.action.tagProfile.forms, ...params.extraFormTags]))
      : params.action.tagProfile.forms,
    extraTags: extraTagsWithSlot.length > 0 ? extraTagsWithSlot : undefined,
  };

  // Draw deterministic dodge/block/crit rolls ONLY when eligible so RNG cursor is strictly reproducible
  const canAvoid =
    mergedTagProfile.mode === 'attack' || mergedTagProfile.mode === 'counter';
  const dodgeRoll =
    canAvoid && (targetDefWithStates.dodgeRatio ?? 0) > 0
      ? params.rng.combat.nextFloat()
      : 0.999;
  const blockRoll =
    canAvoid &&
    targetDefWithStates.hasShield !== false &&
    (targetDefWithStates.blockRatio ?? 0) > 0
      ? params.rng.combat.nextFloat()
      : 0.999;
  const canCrit =
    mergedTagProfile.nature === 'direct' &&
    mergedTagProfile.mode !== 'reaction' &&
    mergedTagProfile.mode !== 'reflect';
  const critRoll = canCrit ? params.rng.combat.nextFloat() : 0.999;

  const aliveEnemyCount = state.enemies.filter(e => e.defense.currentLife > 0).length;

  const extraCritPctPts = Number(params.action.routeCustomMeta?.extraCritPctPts ?? 0);
  const secPoolHero = state.hero.compiled.secondaryPool;
  const secElHero = secPoolHero.secondaryElement;
  const actionNativelyHasSecEl = Boolean(
    secElHero && mergedTagProfile.nativeElements.includes(secElHero)
  );
  const needsSecNativeMatch =
    params.actorKind === 'hero' &&
    actionNativelyHasSecEl &&
    secPoolHero.resonanceMatchingNativeExtraIncRatio > 0 &&
    !params.effects.some(e => e.id === `mastery::sec_native_match_${secElHero}`);

  const effectiveEffects: NormalizedEffectV3[] =
    extraCritPctPts > 0 || needsSecNativeMatch ? [...params.effects] : (params.effects as NormalizedEffectV3[]);

  if (extraCritPctPts > 0) {
    effectiveEffects.push({
      id: `action_meta::${params.action.actionId}::extra_crit_${extraCritPctPts}`,
      key: 'crit_chance',
      scope: 'self',
      op: 'flat',
      rawValue: extraCritPctPts,
      normalizedValue: extraCritPctPts / 100,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: params.action.actionId,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }
  if (needsSecNativeMatch && secElHero) {
    effectiveEffects.push({
      id: `mastery::sec_native_match_${secElHero}`,
      key: `dmg_${secElHero}`,
      scope: 'self',
      op: 'inc',
      rawValue: secPoolHero.resonanceMatchingNativeExtraIncRatio * 100,
      normalizedValue: secPoolHero.resonanceMatchingNativeExtraIncRatio,
      unit: 'ratio',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: 'secondary_resonance_native_match',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  const hitRes = evaluateSingleDamageInstanceV3({
    frame: params.frame,
    seqCounter: state.seqCounter,
    parentEvent: params.parentEvent ?? null,
    actorId: params.actorId,
    ownerId: state.hero.unitId,
    actorLevel: params.actorLevel,
    isHeroDirectActor: params.actorKind === 'hero',
    actionId: params.action.actionId,
    tagProfile: mergedTagProfile,
    baseSource: params.baseSource,
    effectiveSlvl: params.effectiveSlvl,
    paidResourceBaseVec: params.paidResourceBaseVec,
    paidResources: params.paidResources,
    addedDamageEffectiveness: params.action.addedDamageEffectiveness,
    segmentWeight: params.segmentWeight,
    effects: effectiveEffects,
    attributes: params.attributes,
    subConversion: params.subConversion,
    activeSunders: params.activeSunders,
    actorPersonalPiercePctPts: params.personalPiercePctPts,
    target: targetDefWithStates,
    conditionContext: {
      hpRatio: state.hero.currentLife / Math.max(1, state.hero.compiled.maxLife),
      enemyCount: Math.max(1, aliveEnemyCount),
      resources: {
        mana: state.hero.currentMana,
        life: state.hero.currentLife,
        fury: state.hero.fury,
        heat: state.hero.heat,
        charge: state.hero.charges,
        bone: state.hero.bone,
        corpse: state.corpses.length,
        ward: state.hero.currentWard,
      },
      routeKey: `${state.hero.compiled.primaryMastery}.${state.hero.compiled.routeBranch}`,
      mutexNode: state.hero.compiled.primaryTree.activeMutexNode,
    },
    rolls: { dodgeRoll, blockRoll, critRoll },
  });

  // Apply enemy ward & life deduction
  enemy.defense.currentWard = Math.max(0, (enemy.defense.currentWard ?? 0) - hitRes.wardAbsorbed);
  enemy.defense.currentLife = Math.max(0, enemy.defense.currentLife - hitRes.lifeDealt);

  params.outEvents.push(...hitRes.events);
  state.ledger.recordEvents(hitRes.events);

  const primaryEv = hitRes.events[0];
  state.ledger.recordOutgoingDamageSample({
    frame: params.frame,
    actorId: params.actorId,
    actionId: params.action.actionId,
    eventKind: primaryEv.kind,
    tags: primaryEv.tags,
    depth: primaryEv.depth,
    postMitigationByElem: hitRes.effective,
    actualEffectiveDealt: hitRes.actualDealtToTarget,
    wardAbsorbed: hitRes.wardAbsorbed,
    overkill: hitRes.overkillTotal,
    immuneBlocked: hitRes.immuneBlockedTotal,
  });

  // Render-tier cosmetic particle counter (NEVER consumes logical RNG or alters combat state!)
  if (params.renderQuality === 'high') state.cosmeticVfxParticlesSpawned += 12;
  else if (params.renderQuality === 'low') state.cosmeticVfxParticlesSpawned += 3;

  const ancestors = params.ancestorKeys ?? [];

  if (hitRes.isEffectiveHit) {
    // U29 (`dual_element_hit_mana_on_root`): 两种正伤同击回蓝4每根一次
    if (params.actorKind === 'hero' && state.hero.alive) {
      const s4Hit = collectActiveS4EquipmentMechanicsV3(state.hero.compiled);
      if (
        s4Hit.dualElemHitManaOnRoot > 0 &&
        state.hero.lastDualElemManaRootSeq !== primaryEv.root
      ) {
        let posCount = 0;
        for (let i = 0; i < 6; i++) {
          if (hitRes.effective[i] > 0) posCount += 1;
        }
        if (posCount >= 2) {
          state.hero.lastDualElemManaRootSeq = primaryEv.root;
          state.hero.currentMana = Math.min(
            state.hero.compiled.maxMana,
            state.hero.currentMana + s4Hit.dualElemHitManaOnRoot
          );
        }
      }
    }

    // Emit trigger contexts for `on_hit` / `on_summon_hit` / `on_crit`
    if (params.actorKind === 'hero') {
      params.outTriggerContexts.push({
        frame: params.frame,
        hook: 'on_hit',
        rootSeq: primaryEv.root,
        parentEventSeq: primaryEv.seq,
        parentDepth: primaryEv.depth,
        parentActionId: params.action.actionId,
        parentModeTag: mergedTagProfile.mode,
        actorId: params.actorId,
        ownerId: state.hero.unitId,
        targetId: enemy.unitId,
        tags: primaryEv.tags,
        addedEffectiveness: params.action.addedDamageEffectiveness,
        segmentWeight: params.segmentWeight,
        ancestorKeys: ancestors,
      });
      if (hitRes.isCrit) {
        params.outTriggerContexts.push({
          frame: params.frame,
          hook: 'on_crit',
          rootSeq: primaryEv.root,
          parentEventSeq: primaryEv.seq,
          parentDepth: primaryEv.depth,
          parentActionId: params.action.actionId,
          parentModeTag: mergedTagProfile.mode,
          actorId: params.actorId,
          ownerId: state.hero.unitId,
          targetId: enemy.unitId,
          tags: primaryEv.tags,
          addedEffectiveness: params.action.addedDamageEffectiveness,
          segmentWeight: params.segmentWeight,
          ancestorKeys: ancestors,
        });
      }
    } else if (params.actorKind === 'summon') {
      params.outTriggerContexts.push({
        frame: params.frame,
        hook: 'on_summon_hit',
        rootSeq: primaryEv.root,
        parentEventSeq: primaryEv.seq,
        parentDepth: primaryEv.depth,
        parentActionId: params.action.actionId,
        parentModeTag: 'summon',
        actorId: params.actorId,
        ownerId: state.hero.unitId,
        targetId: enemy.unitId,
        tags: primaryEv.tags,
        addedEffectiveness: params.action.addedDamageEffectiveness,
        segmentWeight: params.segmentWeight,
        ancestorKeys: ancestors,
      });
    }

    // Step 7: Ailments & Reactions (before/alongside recovery; never stacks states on corpses if lethal!)
    const nearbyCandidates: ReactionTargetCandidateV3[] = state.enemies
      .filter(e => e.unitId !== enemy.unitId && e.defense.currentLife > 0)
      .map(e => ({
        defense: e.defense,
        ailmentState: e.ailments,
        distanceFromPrimary: Math.hypot(e.x - enemy.x, e.y - enemy.y),
      }));

    const activeHandForCond: 'main' | 'off' =
      params.baseSource.kind === 'weapon' ? params.baseSource.handStats.hand : 'main';
    const activeWeaponFamilyForCond: string | null =
      params.baseSource.kind === 'weapon' ? params.baseSource.handStats.familyCode : null;

    const ailRes = applyHitAilmentsAndReactionsV3({
      frame: params.frame,
      seqCounter: state.seqCounter,
      parentHitEvent: {
        root: primaryEv.root,
        seq: primaryEv.seq,
        depth: primaryEv.depth,
      },
      actionId: params.action.actionId,
      actionTags: [
        ...primaryEv.tags,
        ...(params.action.skillSlot ? [`slot:${params.action.skillSlot}`] : []),
      ],
      isDirectHit: mergedTagProfile.nature === 'direct',
      isEffectiveHit: hitRes.isEffectiveHit,
      converted: hitRes.converted,
      ailmentBase: hitRes.ailmentBase,
      procCoeff: (() => {
        const rawP =
          params.action.procCoeffOverride !== undefined
            ? params.action.procCoeffOverride
            : params.action.addedDamageEffectiveness * params.segmentWeight;
        const cappedP =
          params.action.procCoeffCap !== undefined
            ? Math.min(params.action.procCoeffCap, rawP)
            : rawP;
        return Math.min(1, Math.max(0, cappedP));
      })(),
      applicator: {
        actorId: params.actorId,
        ownerId: state.hero.unitId,
        actorKind: params.actorKind,
        actorLevel: params.actorLevel,
        effects: effectiveEffects,
        personalPiercePctPts: params.personalPiercePctPts,
        activeSunders: params.activeSunders,
        nonNativeResonanceAilmentBonusRatio:
          params.actorKind === 'hero' && secElHero && !actionNativelyHasSecEl
            ? secPoolHero.resonanceNonNativeAilmentBonusPctPts / 100
            : 0,
        nativeElements: mergedTagProfile.nativeElements,
        conditionContext: {
          hpRatio: state.hero.currentLife / Math.max(1, state.hero.compiled.maxLife),
          enemyCount: Math.max(1, aliveEnemyCount),
          resources: {
            mana: state.hero.currentMana,
            life: state.hero.currentLife,
            fury: state.hero.fury,
            heat: state.hero.heat,
            charge: state.hero.charges,
            bone: state.hero.bone,
            corpse: state.corpses.length,
            ward: state.hero.currentWard,
          },
          isBoss: enemy.isBoss,
          isElite: enemy.isElite,
          activeHand: activeHandForCond,
          activeWeaponFamily: activeWeaponFamilyForCond,
          routeKey: `${state.hero.compiled.primaryMastery}.${state.hero.compiled.routeBranch}`,
          mutexNode: state.hero.compiled.primaryTree.activeMutexNode,
        },
      },
      primaryTarget: {
        defense: enemy.defense,
        ailmentState: enemy.ailments,
        distanceFromPrimary: 0,
      },
      nearbyTargets: nearbyCandidates,
      rng: params.rng.combat,
      extraAilmentChancePctPts: params.action.extraAilmentChancePctPts,
      extraIgniteBaseDurationFrames: params.action.extraIgniteBaseDurationFrames,
      extraChillFlat: params.action.extraChillFlat,
      applyKnockback: params.action.applyKnockback,
    });

    params.outEvents.push(...ailRes.events);
    state.ledger.recordEvents(ailRes.events);

    if (ailRes.partialDotSettlements.length > 0) {
      recordPartialDotSettlementsV3(
        state,
        params.frame,
        ailRes.partialDotSettlements,
        primaryEv.root,
        primaryEv.seq,
        primaryEv.depth + 1,
        params.outEvents,
        params.outTriggerContexts
      );
    }

    for (const rEntry of ailRes.reactions) {
      state.ledger.recordOutgoingDamageSample({
        frame: params.frame,
        actorId: params.actorId,
        actionId: `reaction.${rEntry.reactionKind}`,
        eventKind: 'reaction',
        tags: rEntry.event.tags,
        depth: rEntry.event.depth,
        postMitigationByElem: rEntry.effective,
        actualEffectiveDealt: rEntry.actualDealt,
        wardAbsorbed: rEntry.wardAbsorbed,
        overkill: rEntry.overkill,
        immuneBlocked: 0,
      });
      const rEnemy = state.enemies.find(e => e.unitId === rEntry.targetId);
      if (rEnemy && rEnemy.defense.currentLife <= 0) {
        claimEnemyFirstDeathIfDeadV3(
          state,
          rEnemy,
          params.frame,
          params.actorId,
          `reaction.${rEntry.reactionKind}`,
          primaryEv.root,
          rEntry.event.seq,
          rEntry.event.depth,
          params.outEvents,
          params.outTriggerContexts,
          ancestors,
          'reaction'
        );
      }
    }

    // Apply physical spatial push (+1 grid away from attacker) for normal enemy knockback ("击退普通退1格")
    if (ailRes.knockbackResult === 'pushed_1_grid' && enemy.defense.currentLife > 0) {
      let ax = state.hero.x;
      let ay = state.hero.y;
      if (params.actorKind === 'summon') {
        const su = state.summons.find(u => u.unitId === params.actorId);
        if (su) {
          ax = su.x;
          ay = su.y;
        }
      } else if (params.actorKind === 'trap') {
        const tr = state.sentries.find(t => t.trapId === params.actorId);
        if (tr) {
          ax = tr.x;
          ay = tr.y;
        }
      } else if (params.actorKind === 'mercenary' && state.mercenary) {
        ax = state.mercenary.x;
        ay = state.mercenary.y;
      }
      const dx = enemy.x - ax;
      const dy = enemy.y - ay;
      const d = Math.hypot(dx, dy);
      if (d > 1e-9) {
        enemy.x += dx / d;
        enemy.y += dy / d;
      } else {
        enemy.x += 1;
      }
    }
    if (ailRes.arcaneMarkDetonated) {
      params.outTriggerContexts.push({
        frame: params.frame,
        hook: 'on_detonate',
        rootSeq: primaryEv.root,
        parentEventSeq: primaryEv.seq,
        parentDepth: primaryEv.depth,
        parentActionId: params.action.actionId,
        actorId: params.actorId,
        ownerId: state.hero.unitId,
        targetId: enemy.unitId,
        tags: ['arcane_mark_detonate', 'magic'],
        isNonDamageEvent: true,
        ancestorKeys: ancestors,
      });
    }

    // Leech & Life-on-Hit recovery (COMBAT.md §7: "致死也可吸血、触发击杀")
    if (
      params.actorKind === 'hero' ||
      (params.actorKind === 'summon' && params.actorId !== 'wolf_shadow:virtual')
    ) {
      const extraMeleeLoh =
        params.actorKind === 'hero' &&
        mergedTagProfile.forms.includes('melee') &&
        routeDynMods
          ? routeDynMods.extraLifeOnHitMeleeFlat
          : 0;
      applyHeroRecoveryWithWindowV3({
        state,
        frame: params.frame,
        rootSeq: primaryEv.root,
        parentSeq: primaryEv.seq,
        depth: primaryEv.depth,
        actionId: params.action.actionId,
        mode: params.actorKind === 'summon' ? 'summon' : mergedTagProfile.mode,
        nature: mergedTagProfile.nature,
        actualLifeDamageDealt: hitRes.lifeDealt,
        isEffectiveHit: hitRes.isEffectiveHit,
        addedEffectiveness: params.action.addedDamageEffectiveness,
        segmentWeight: params.segmentWeight,
        actionTargetLohTracker: params.actionTargetLohTracker,
        targetId: enemy.unitId,
        extraLifeOnHitFlat: extraMeleeLoh,
        outEvents: params.outEvents,
      });
    }

    // Enemy Reflect against Hero direct attack (COMBAT.md §速度: "反伤仅受敌直接攻击实际扣血或成功格挡触发，按自身固定反伤走物抗，不能再触发、吸取或反弹")
    if (
      params.actorKind === 'hero' &&
      mergedTagProfile.mode === 'attack' &&
      mergedTagProfile.nature === 'direct' &&
      enemy.reflectPhysFlat > 0 &&
      (hitRes.lifeDealt > 0 || hitRes.avoided === 'block') &&
      state.hero.alive
    ) {
      applyEnemyReflectToHeroV3(
        state,
        enemy,
        params.frame,
        primaryEv.root,
        primaryEv.seq,
        primaryEv.depth,
        params.outEvents
      );
    }
  } else if (
    params.actorKind === 'hero' &&
    mergedTagProfile.mode === 'attack' &&
    mergedTagProfile.nature === 'direct' &&
    hitRes.avoided === 'block' &&
    enemy.reflectPhysFlat > 0 &&
    state.hero.alive
  ) {
    // Blocked direct attack also triggers defender's reflect once without recursion!
    applyEnemyReflectToHeroV3(
      state,
      enemy,
      params.frame,
      primaryEv.root,
      primaryEv.seq,
      primaryEv.depth,
      params.outEvents
    );
  }

  // First-death check on primary enemy
  const killedNow = claimEnemyFirstDeathIfDeadV3(
    state,
    enemy,
    params.frame,
    params.actorId,
    params.action.actionId,
    primaryEv.root,
    primaryEv.seq,
    primaryEv.depth,
    params.outEvents,
    params.outTriggerContexts,
    ancestors
  );

  return {
    isEffectiveHit: hitRes.isEffectiveHit,
    isCrit: hitRes.isCrit,
    convertedVec: hitRes.converted,
    effectiveVec: hitRes.effective,
    actualDealt: hitRes.actualDealtToTarget,
    lifeDealt: hitRes.lifeDealt,
    targetKilled: killedNow,
    hitEventSeq: primaryEv.seq,
    rootSeq: primaryEv.root,
  };
}

function applyEnemyReflectToHeroV3(
  state: CombatSimulationStateV3,
  enemy: EnemyCombatUnitV3,
  frame: number,
  rootSeq: number,
  parentSeq: number,
  depth: number,
  outEvents: CombatEventV3[]
): void {
  const hero = state.hero;
  if (!hero.alive || enemy.reflectPhysFlat <= 0) return;

  const caps = hero.compiled.playerCaps;
  const physResRatio = caps.resistancesPctPts.phys / 100;
  const postResArmor = Math.max(
    0,
    enemy.reflectPhysFlat * (1 - physResRatio) * caps.combinedPhysTakenMultiplier
  );

  const shareRatioEach =
    state.summons.length > 0 ? caps.damageSharingRatio / state.summons.length : 0;
  const shares: SummonShareUnitV3[] = state.summons
    .filter(s => s.currentLife > 1 && shareRatioEach > 0)
    .map(s => ({ unitId: s.unitId, currentLife: s.currentLife, shareRatio: shareRatioEach }));

  const vitalsBefore = {
    life: hero.currentLife,
    mana: hero.currentMana,
    ward: hero.currentWard,
  };

  const incoming = resolveIncomingPlayerDamageV3({
    postMitigationDamage: postResArmor,
    currentLife: hero.currentLife,
    currentWard: hero.currentWard,
    currentMana: hero.currentMana,
    manaShieldEnabled: hero.manaShieldEnabled,
    summonShares: shares,
  });

  for (const s of state.summons) {
    if (incoming.summonLifeAfter[s.unitId] !== undefined) {
      s.currentLife = incoming.summonLifeAfter[s.unitId];
    }
  }
  hero.currentWard = incoming.remainingWard;
  hero.currentMana = incoming.remainingMana;
  hero.currentLife = incoming.remainingLife;

  const rawVec = zeroVec6();
  rawVec[0] = enemy.reflectPhysFlat;
  const effVec = zeroVec6();
  effVec[0] = postResArmor;

  // Reflect NEVER triggers hero's reflect back, NEVER triggers `on_damaged`, and NEVER emits `resource_paid`!
  const refEv = createCombatEventV3(state.seqCounter, {
    frame,
    root: rootSeq,
    parent: parentSeq,
    depth: depth + 1,
    actor: enemy.unitId,
    owner: enemy.unitId,
    target: hero.unitId,
    action: 'enemy_reflect',
    kind: 'reflect',
    tags: ['reflect', 'phys'],
    sourceIds: [],
    raw: rawVec,
    converted: rawVec,
    effective: effVec,
    flags: ['non_recursive_reflect'],
  });
  outEvents.push(refEv);
  state.ledger.recordEvent(refEv);

  state.ledger.recordIncomingDamageEntry({
    seq: refEv.seq,
    frame,
    attackerId: enemy.unitId,
    actionId: 'enemy_reflect',
    rawByElem: rawVec,
    postMitigationDamage: postResArmor,
    sharedToSummons: incoming.sharedToSummons,
    wardAbsorbed: incoming.wardAbsorbed,
    manaShieldAbsorbed: incoming.manaShieldAbsorbed,
    lifeLost: incoming.lifeLost,
    vitalsBefore,
    vitalsAfter: {
      life: hero.currentLife,
      mana: hero.currentMana,
      ward: hero.currentWard,
    },
    resistancesPctPtsSnapshot: [
      caps.resistancesPctPts.phys,
      caps.resistancesPctPts.fire,
      caps.resistancesPctPts.cold,
      caps.resistancesPctPts.light,
      caps.resistancesPctPts.poison,
      caps.resistancesPctPts.magic,
    ],
    activeStatesSnapshot: ['reflect_taken'],
    potionAndCooldownSnapshot: { ...hero.cooldownReadyByAction },
  });

  if (incoming.playerDied) {
    markHeroDeathCleanupV3(state, frame, enemy.unitId, 'enemy_reflect', outEvents);
  }
}

function resolveHeroActionImpactV3(
  state: CombatSimulationStateV3,
  windup: PendingHeroActionWindupV3,
  frame: number,
  rng: IsolatedRngBankV3,
  renderQuality: RenderQualityTierV3,
  outEvents: CombatEventV3[],
  outTriggerContexts: TriggerSourceEventContextV3[]
): void {
  const hero = state.hero;
  const c = hero.compiled;
  const act = windup.action;
  const cb = makeKernelCallbacksV3(state, frame);
  if (
    tryResolveCustomRouteActionImpactV3({
      state,
      windup,
      frame,
      rng,
      renderQuality,
      outEvents,
      outTriggerContexts,
      cb,
    })
  ) {
    return;
  }

  const aliveEnemiesBeforeImpact = state.enemies.filter(e => e.defense.currentLife > 0).length;
  const primaryCandidateAtImpact =
    (windup.targetIdAtRelease &&
      state.enemies.find(
        e => e.unitId === windup.targetIdAtRelease && e.defense.currentLife > 0
      )) ||
    state.enemies.find(e => e.defense.currentLife > 0) ||
    null;

  const dynMods = state.routeRuntime?.enabled
    ? computeDynamicRouteHeroModifiersV3({
        compiled: c,
        rt: state.routeRuntime,
        activeBuffUntilByKey: hero.activeBuffUntilByKey,
        frame,
        currentLife: hero.currentLife,
        currentFury: hero.fury,
        currentHeat: hero.heat,
        targetIsMarked: Boolean(
          primaryCandidateAtImpact && frame < primaryCandidateAtImpact.markedUntilFrame
        ),
      })
    : null;

  const mercAura = getActiveMercenaryTeamAuraEffectV3(
    state.mercenary?.sheet.mercId ?? null,
    Boolean(state.mercenary?.alive)
  );
  const heroEffectsWithMercAura = [
    ...c.effects,
    ...(dynMods ? dynMods.extraEffects : []),
    ...(mercAura ? [mercAura] : []),
  ];
  const effSlvl =
    act.effectiveSlvl ??
    (act.skillSlot ? c.primaryTree.slots[act.skillSlot].effectiveSlvl : 1);

  const subConv: SubMasteryConversionConfigV3 = {
    enabledForActor: true,
    authorized: c.secondaryPool.secondaryElement !== null,
    targetElement: c.secondaryPool.secondaryElement,
    secondaryHardPoints: c.secondaryPool.totalHardH,
  };

  if (act.kind === 'place_field' && act.fieldSpec) {
    const activeRouteKey = `${c.primaryMastery}.${c.routeBranch}`;
    const sus = extractHeroSustainStatsFromEffects(heroEffectsWithMercAura, activeRouteKey);
    let fieldCapBonus = 0;
    for (const eff of heroEffectsWithMercAura) {
      if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
      const isStaticActive =
        eff.condition.kind === 'always' ||
        (eff.condition.kind === 'route_is' && eff.condition.routeKey === activeRouteKey);
      if (!isStaticActive) continue;
      if (eff.key === 'field_cap' && (eff.op === 'flat' || eff.op === 'grant')) {
        fieldCapBonus += Math.floor(eff.normalizedValue);
      }
    }
    const targetEnemy =
      (windup.targetIdAtRelease &&
        state.enemies.find(
          e => e.unitId === windup.targetIdAtRelease && e.defense.currentLife > 0
        )) ||
      state.enemies.find(e => e.defense.currentLife > 0);
    const fx = targetEnemy ? targetEnemy.x : hero.x + 2;
    const fy = targetEnemy ? targetEnemy.y : hero.y;

    const placedRes = state.fields.placeField({
      fieldId: `field:${act.actionId}#${state.seqCounter.nextSeq}`,
      skillId: act.actionId,
      actorId: hero.unitId,
      ownerId: hero.unitId,
      currentFrame: frame,
      baseDurationFrames: act.fieldSpec.baseDurationFrames,
      fieldDurationIncRatio: sus.fieldDurationInc,
      basePeriodFrames: act.fieldSpec.basePeriodFrames,
      fieldPeriodSpeedRatio: sus.fieldPeriodSpeedRatio,
      capForSkill: Math.max(1, (act.fieldSpec.capForSkill ?? 2) + fieldCapBonus),
      x: fx,
      y: fy,
      radiusGrids: act.fieldSpec.radiusGrids ?? 3,
      maxTargetsPerTick: act.fieldSpec.maxTargetsPerTick ?? 5,
      isTracking: act.fieldSpec.isTracking,
      trackingTargetId: targetEnemy?.unitId ?? null,
    });

    const pEv = createCombatEventV3(state.seqCounter, {
      frame,
      root: windup.rootSeq,
      parent: windup.castEventSeq,
      depth: 1,
      actor: hero.unitId,
      owner: hero.unitId,
      target: targetEnemy?.unitId ?? null,
      action: act.actionId,
      kind: 'field_place',
      tags: ['field', ...act.tagProfile.forms],
      sourceIds: [],
      flags: [
        `end:${placedRes.placed.endFrame}`,
        `first_tick:${placedRes.placed.nextTickFrame}`,
        ...(placedRes.evictedOldest ? [`evicted:${placedRes.evictedOldest.fieldId}`] : []),
      ],
    });
    outEvents.push(pEv);
    state.ledger.recordEvent(pEv);
    return;
  }

  if (act.kind === 'deploy_sentry' && act.sentrySpec) {
    // Q51: Deployment is NOT an attack! Independent dual clock.
    const cap = calcEffectiveSentryCapV3(
      act.sentrySpec.baseSentryCap,
      state.trapWhitelist.bonusSentryCap
    );
    state.sentries = state.sentries.filter(s => frame < s.endFrame);
    const s4Sentry = collectActiveS4EquipmentMechanicsV3(c);
    while (state.sentries.length >= cap) {
      state.sentries.sort((a, b) => a.creationOrder - b.creationOrder);
      const evicted = state.sentries.shift();
      if (evicted && s4Sentry.mechs.has('mech.6A_K2_sentry_death_50s')) {
        fireSentryDeathExplosion6AK2V3({
          state,
          frame,
          rng,
          renderQuality,
          trapId: evicted.trapId,
          x: evicted.x,
          y: evicted.y,
          rootSeq: windup.rootSeq,
          parentSeq: windup.castEventSeq,
          outEvents,
          outTriggerContexts,
          cb,
        });
      }
    }
    const dur = Math.max(
      1,
      Math.ceil(
        act.sentrySpec.baseDurationFrames *
          Math.max(0, 1 + state.trapWhitelist.trapDurationIncRatio) -
          1e-12
      )
    );
    const firePeriod = calcPeriodicIntervalFramesV3(
      act.sentrySpec.baseFirePeriodFrames,
      state.trapWhitelist.trapIasRatio
    );
    const isFirstSentry6AK1 =
      state.sentries.length === 0 && s4Sentry.mechs.has('mech.6A_K1_first_sentry_instant_fire');
    const sentry: SentryTrapInstanceV3 = {
      trapId: `sentry:${act.actionId}#${state.nextUnitCreationOrder}`,
      ownerId: hero.unitId,
      skillId: act.actionId,
      creationOrder: state.nextUnitCreationOrder++,
      startFrame: frame,
      endFrame: frame + dur,
      firePeriodFrames: firePeriod,
      nextFireFrame: isFirstSentry6AK1 ? frame : frame + firePeriod,
      element: act.sentrySpec.element,
      autoFireSpellScaleCoeff: act.sentrySpec.autoFireSpellScaleCoeff,
      autoFireAddedEffectiveness: act.sentrySpec.autoFireAddedEffectiveness,
      autoFireEffectiveSlvlP: Math.max(1, c.primaryTree.slots.P.effectiveSlvl),
      overloadEffectiveSlvlQ: Math.max(1, c.primaryTree.slots.Q.effectiveSlvl),
      x: hero.x + 1,
      y: hero.y,
    };
    state.sentries.push(sentry);
    const sEv = createCombatEventV3(state.seqCounter, {
      frame,
      root: windup.rootSeq,
      parent: windup.castEventSeq,
      depth: 1,
      actor: sentry.trapId,
      owner: hero.unitId,
      target: null,
      action: act.actionId,
      kind: 'unit_spawn',
      tags: ['trap', 'construct', 'deploy_non_attack'],
      sourceIds: [],
      flags: [`period:${firePeriod}`, `end:${sentry.endFrame}`],
    });
    outEvents.push(sEv);
    state.ledger.recordEvent(sEv);
    return;
  }

  if (act.kind === 'overload_sentries') {
    const activeSentries = [...state.sentries]
      .filter(s => frame < s.endFrame)
      .sort((a, b) => a.creationOrder - b.creationOrder);
    state.sentries = [];
    const s4Overload = collectActiveS4EquipmentMechanicsV3(c);
    let anySentryOverloadHit = false;
    let firstSentryOverloadEnemy: EnemyCombatUnitV3 | null = null;
    for (const s of activeSentries) {
      if (s4Overload.mechs.has('mech.6A_K2_sentry_death_50s')) {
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
      if (enemy) {
        executeDamageAgainstEnemyV3({
          state,
          frame,
          rng,
          renderQuality,
          actorId: s.trapId,
          actorKind: 'trap',
          actorLevel: c.level,
          action: {
            ...act,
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
            routeCoeff: act.routeCoeff,
          },
          effectiveSlvl: s.overloadEffectiveSlvlQ,
          effects: mercAura
            ? [...state.trapWhitelist.combatEffects, mercAura]
            : state.trapWhitelist.combatEffects,
          personalPiercePctPts: state.trapWhitelist.personalPiercePctPts,
          activeSunders: state.trapWhitelist.activeSunders,
          parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 1 },
          outEvents,
          outTriggerContexts,
        });
        if (!anySentryOverloadHit) {
          anySentryOverloadHit = true;
          firstSentryOverloadEnemy = enemy;
        }
      }
    }
    onStandardRouteActionImpactCompletedV3({
      state,
      windup,
      frame,
      rng,
      renderQuality,
      anyEffectiveHit: anySentryOverloadHit,
      primaryHitEnemy: firstSentryOverloadEnemy,
      aliveEnemiesCountBeforeImpact: aliveEnemiesBeforeImpact,
      heroEffectsUsed: heroEffectsWithMercAura,
      outEvents,
      outTriggerContexts,
      cb,
    });
    return;
  }

  if (act.kind === 'summon_unit' && act.summonSpec) {
    const sus = extractHeroSustainStatsFromEffects(
      heroEffectsWithMercAura,
      `${c.primaryMastery}.${c.routeBranch}`
    );
    const cap = calcSummonCapacityV3(c.attributes.command, sus.bonusSummonCap);
    const usedCap = state.summons
      .filter(u => u.currentLife > 0)
      .reduce((acc, u) => acc + u.capacityCost, 0);
    const spawned = spawnSummonInstanceV3({
      unitId: `summon:${act.summonSpec.summonKind}#${state.nextUnitCreationOrder}`,
      ownerId: hero.unitId,
      kind: act.summonSpec.summonKind,
      creationOrder: state.nextUnitCreationOrder++,
      currentFrame: frame,
      heroLevel: c.level,
      summonSlotEffectiveSlvl: Math.max(1, effSlvl),
      whitelist: state.summonWhitelist,
      x: hero.x + 1,
      y: hero.y,
    });
    const sameKindCount = state.summons.filter(
      u => u.currentLife > 0 && u.kind === spawned.kind
    ).length;
    const kindAllowed =
      act.summonSpec.maxCountForKind === undefined ||
      sameKindCount < act.summonSpec.maxCountForKind;
    if (kindAllowed && usedCap + spawned.capacityCost <= cap) {
      state.summons.push(spawned);
      const uEv = createCombatEventV3(state.seqCounter, {
        frame,
        root: windup.rootSeq,
        parent: windup.castEventSeq,
        depth: 1,
        actor: spawned.unitId,
        owner: hero.unitId,
        target: null,
        action: act.actionId,
        kind: 'unit_spawn',
        tags: ['summon', spawned.kind],
        sourceIds: [],
        flags: [`cap_used:${usedCap + spawned.capacityCost}/${cap}`],
      });
      outEvents.push(uEv);
      state.ledger.recordEvent(uEv);
    }
    return;
  }

  if (act.kind === 'buff_or_mark' && act.markOrBuffSpec) {
    if (act.markOrBuffSpec.markDurationFrames) {
      const target =
        (windup.targetIdAtRelease &&
          state.enemies.find(
            e => e.unitId === windup.targetIdAtRelease && e.defense.currentLife > 0
          )) ||
        state.enemies.find(e => e.defense.currentLife > 0);
      if (target) {
        target.markedUntilFrame = Math.max(
          target.markedUntilFrame,
          frame + act.markOrBuffSpec.markDurationFrames
        );
      }
    }
    if (act.markOrBuffSpec.buffKey && act.markOrBuffSpec.buffDurationFrames) {
      hero.activeBuffUntilByKey[act.markOrBuffSpec.buffKey] =
        frame + act.markOrBuffSpec.buffDurationFrames;
    }
    if (act.markOrBuffSpec.grantWardRatioOfMaxLife) {
      hero.currentWard = Math.min(
        c.playerCaps.wardCap,
        hero.currentWard + c.maxLife * act.markOrBuffSpec.grantWardRatioOfMaxLife
      );
    }
    return;
  }

  // Build baseSource from snapshot hand / spell S / explicit vec6
  const baseSource: SingleDamageInstanceInputV3['baseSource'] =
    act.baseSourceKind === 'weapon'
      ? {
          kind: 'weapon',
          handStats: windup.handStatsSnapshot,
          routeCoeff: act.routeCoeff,
        }
      : act.baseSourceKind === 'spell'
        ? {
            kind: 'spell',
            spellScaleS: c.spellScaleS,
            element: act.spellElement ?? act.tagProfile.nativeElements[0] ?? 'magic',
            routeCoeff: act.routeCoeff,
          }
        : {
            kind: 'explicit_vec6',
            baseVec: act.explicitBaseVec ?? zeroVec6(),
            routeCoeff: act.routeCoeff,
          };

  if (act.kind === 'projectile_batch' && act.projectileSpec) {
    let bonusProj = 0;
    let bonusChain =
      c.secondaryPool.transmutationOutputKey === 'projectile_chain_count'
        ? c.secondaryPool.transmutationValue
        : 0;
    let bonusSplit = 0;
    let bonusPierce = 0;
    let returnGranted = Boolean(act.projectileSpec.returnAuthorized);
    let scatterGranted = Boolean(act.projectileSpec.specialScatterAuthorized);

    for (const eff of heroEffectsWithMercAura) {
      if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
      const isStaticActive =
        eff.condition.kind === 'always' ||
        (eff.condition.kind === 'route_is' && eff.condition.routeKey === `${c.primaryMastery}.${c.routeBranch}`);
      if (!isStaticActive) continue;
      if (eff.key === 'projectile_count') bonusProj += Math.floor(eff.normalizedValue);
      else if (eff.key === 'chain_count') bonusChain += Math.floor(eff.normalizedValue);
      else if (eff.key === 'split_count') bonusSplit += Math.floor(eff.normalizedValue);
      else if (eff.key === 'pierce_count') bonusPierce += Math.floor(eff.normalizedValue);
      else if (eff.key === 'authorize_return' && eff.normalizedValue > 0) returnGranted = true;
      else if (eff.key === 'authorize_special_scatter' && eff.normalizedValue > 0)
        scatterGranted = true;
    }
    const s4Proj = collectActiveS4EquipmentMechanicsV3(c);
    if (s4Proj.disableReturn) returnGranted = false;
    if (s4Proj.disableSpecialScatter) scatterGranted = false;

    const deadSinceRelease = new Set<string>();
    if (windup.targetIdAtRelease) {
      const origT = state.enemies.find(e => e.unitId === windup.targetIdAtRelease);
      if (origT && origT.defense.currentLife <= 0) {
        deadSinceRelease.add(origT.unitId);
      }
    }

    const spatialTargets: ProjectileSpatialTargetV3[] = state.enemies.map(e => ({
      targetId: e.unitId,
      x: e.x,
      y: e.y,
      isAlive: () => e.defense.currentLife > 0,
    }));

    const effPierce = Math.min(
      1,
      Math.max(
        0,
        c.playerCaps.pierceChanceRatio + (act.projectileSpec.pierceChanceBonusRatio ?? 0)
      )
    );

    const forbidChainByRoute = Boolean(act.routeCustomMeta?.forbidChain);
    let anyEffectiveHit = false;
    let anyCritHit = false;
    let anyColdPositiveHit = false;
    let firstHitConvertedVec: Vec6 | null = null;
    let firstEffectiveEnemy: EnemyCombatUnitV3 | null = null;
    const batchRes = resolveProjectileBatchV3(
      {
        batchId: `batch:${act.actionId}@${frame}#${windup.rootSeq}`,
        originX: hero.x,
        originY: hero.y,
        requestedProjectileCount: act.projectileSpec.count + bonusProj,
        pierceChanceRatio: effPierce,
        maxPierces:
          act.projectileSpec.maxPierces !== undefined
            ? act.projectileSpec.maxPierces + bonusPierce
            : undefined,
        chainCount: forbidChainByRoute ? 0 : (act.projectileSpec.chainCount ?? 0) + bonusChain,
        splitCount: (act.projectileSpec.splitCount ?? 0) + bonusSplit,
        extraSplitAfterChain: act.projectileSpec.extraSplitAfterChain,
        returnAuthorized: returnGranted,
        specialScatterAuthorized: scatterGranted,
        isHoming: act.projectileSpec.isHoming,
        deadAfterReleaseTargetIds: deadSinceRelease,
        rng: rng.combat,
        onCollision: col => {
          const enemy = state.enemies.find(e => e.unitId === col.targetId);
          if (!enemy || enemy.defense.currentLife <= 0) return;
          const res = executeDamageAgainstEnemyV3({
            state,
            frame,
            rng,
            renderQuality,
            actorId: hero.unitId,
            actorKind: 'hero',
            actorLevel: c.level,
            action: act,
            enemy,
            segmentWeight: col.segmentWeight,
            extraFormTags: col.extraFormTags,
            baseSource,
            effectiveSlvl: effSlvl,
            paidResourceBaseVec: windup.paidBonusVecSnapshot,
            paidResources: windup.paidActual,
            effects: heroEffectsWithMercAura,
            attributes: {
              str: c.attributes.str,
              dex: c.attributes.dex,
              ene: c.attributes.ene,
            },
            subConversion: subConv,
            personalPiercePctPts: c.personalPiercePctPts,
            activeSunders: c.activeSunders,
            parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 0 },
            actionTargetLohTracker: windup.actionTargetLohEffUsed,
            outEvents,
            outTriggerContexts,
          });
          if (res.isEffectiveHit) {
            anyEffectiveHit = true;
            if (res.isCrit) anyCritHit = true;
            if (res.effectiveVec[ELEMENT_INDEX_V3.cold] > 0) anyColdPositiveHit = true;
            if (!firstEffectiveEnemy) {
              firstEffectiveEnemy = enemy;
              firstHitConvertedVec = cloneVec6(res.convertedVec);
            }
          }
        },
      },
      spatialTargets
    );

    if (anyEffectiveHit && !windup.onHitGainClaimed) {
      windup.onHitGainClaimed = true;
      grantHeroOnHitActionResourcesOnceV3(state, act);
    }
    onStandardRouteActionImpactCompletedV3({
      state,
      windup,
      frame,
      rng,
      renderQuality,
      anyEffectiveHit,
      anyCritHit,
      anyColdPositiveHit,
      firstHitConvertedVec,
      hadAnySplitChild: batchRes.collisions.some(col => col.stage === 'split'),
      primaryHitEnemy: firstEffectiveEnemy ?? primaryCandidateAtImpact,
      unusedSplitBranchesCount: batchRes.unusedSplitBranchesCount,
      aliveEnemiesCountBeforeImpact: aliveEnemiesBeforeImpact,
      heroEffectsUsed: heroEffectsWithMercAura,
      outEvents,
      outTriggerContexts,
      cb,
    });
    return;
  }

  // Direct single-target or AoE impact (`ROUTES.md §点池与动作读法`: AoE radius 3 grids, max 5 enemies)
  const isAoe = act.tagProfile.forms.includes('aoe') || (act.aoeRadiusGrids ?? 0) > 0;
  const primaryEnemy =
    (windup.targetIdAtRelease &&
      state.enemies.find(e => e.unitId === windup.targetIdAtRelease)) ||
    state.enemies.find(e => e.defense.currentLife > 0);

  if (!primaryEnemy) return;
  if (primaryEnemy.defense.currentLife <= 0 && !isAoe) {
    // Target died after release -> single-target strike/bolt fizzles
    return;
  }

  const hitTargets: EnemyCombatUnitV3[] = isAoe
    ? state.enemies
        .filter(
          e =>
            e.defense.currentLife > 0 &&
            Math.hypot(e.x - primaryEnemy.x, e.y - primaryEnemy.y) <=
              (act.aoeRadiusGrids ?? 3) + 1e-9
        )
        .sort((a, b) => {
          const da = Math.hypot(a.x - primaryEnemy.x, a.y - primaryEnemy.y);
          const db = Math.hypot(b.x - primaryEnemy.x, b.y - primaryEnemy.y);
          if (Math.abs(da - db) > 1e-9) return da - db;
          return compareCodePointsV3(a.unitId, b.unitId);
        })
        .slice(0, act.aoeMaxTargets ?? 5)
    : primaryEnemy.defense.currentLife > 0
      ? [primaryEnemy]
      : [];

  let anyEffectiveHit = false;
  let anyCritHit = false;
  let anyColdPositiveHit = false;
  let firstHitConvertedVec: Vec6 | null = null;
  let firstEffectiveEnemy: EnemyCombatUnitV3 | null = null;
  for (const enemy of hitTargets) {
    const res = executeDamageAgainstEnemyV3({
      state,
      frame,
      rng,
      renderQuality,
      actorId: hero.unitId,
      actorKind: 'hero',
      actorLevel: c.level,
      action: act,
      enemy,
      segmentWeight: 1,
      baseSource,
      effectiveSlvl: effSlvl,
      paidResourceBaseVec: windup.paidBonusVecSnapshot,
      paidResources: windup.paidActual,
      effects: heroEffectsWithMercAura,
      attributes: {
        str: c.attributes.str,
        dex: c.attributes.dex,
        ene: c.attributes.ene,
      },
      subConversion: subConv,
      personalPiercePctPts: c.personalPiercePctPts,
      activeSunders: c.activeSunders,
      parentEvent: { root: windup.rootSeq, parent: windup.castEventSeq, depth: 0 },
      actionTargetLohTracker: windup.actionTargetLohEffUsed,
      outEvents,
      outTriggerContexts,
    });
    if (res.isEffectiveHit) {
      anyEffectiveHit = true;
      if (res.isCrit) anyCritHit = true;
      if (res.effectiveVec[ELEMENT_INDEX_V3.cold] > 0) anyColdPositiveHit = true;
      if (!firstEffectiveEnemy) {
        firstEffectiveEnemy = enemy;
        firstHitConvertedVec = cloneVec6(res.convertedVec);
      }
    }
  }

  // ROUTES.md: "群发每个根最多加一次资源" / COMBAT.md: "命中回5蓝每动作一次"
  if (anyEffectiveHit && !windup.onHitGainClaimed) {
    windup.onHitGainClaimed = true;
    grantHeroOnHitActionResourcesOnceV3(state, act);
  }
  onStandardRouteActionImpactCompletedV3({
    state,
    windup,
    frame,
    rng,
    renderQuality,
    anyEffectiveHit,
    anyCritHit,
    anyColdPositiveHit,
    firstHitConvertedVec,
    primaryHitEnemy: firstEffectiveEnemy ?? primaryEnemy,
    aliveEnemiesCountBeforeImpact: aliveEnemiesBeforeImpact,
    heroEffectsUsed: heroEffectsWithMercAura,
    outEvents,
    outTriggerContexts,
    cb,
  });
}

function grantHeroOnHitActionResourcesOnceV3(
  state: CombatSimulationStateV3,
  act: CombatActionSpecV3
): void {
  const hero = state.hero;
  if (!hero.alive) return;
  const sus = extractHeroSustainStatsFromEffects(
    hero.compiled.effects,
    `${hero.compiled.primaryMastery}.${hero.compiled.routeBranch}`
  );
  const g = act.gainOnHitOncePerAction;
  if (g) {
    if (g.mana) {
      hero.currentMana = Math.min(hero.compiled.maxMana, hero.currentMana + g.mana);
    }
    if (g.fury) {
      hero.fury = Math.min(MAX_FURY_V3, hero.fury + g.fury * Math.max(0, 1 + sus.furyGainInc));
    }
    if (g.heat) {
      hero.heat = Math.min(MAX_HEAT_V3, hero.heat + g.heat * Math.max(0, 1 + sus.heatGainInc));
    }
    const s4Gain = collectActiveS4EquipmentMechanicsV3(hero.compiled);
    if (g.charge) {
      const zeroBonus =
        hero.charges === 0 && act.skillSlot === 'P' ? s4Gain.zeroChargeBonusCharge : 0;
      hero.charges = Math.min(MAX_CHARGES_V3, hero.charges + Math.floor(g.charge) + zeroBonus);
    }
    if (g.bone) {
      const effMaxBone = Math.max(0, MAX_BONE_V3 + s4Gain.boneCapBonus);
      hero.bone = Math.min(effMaxBone, hero.bone + Math.floor(g.bone));
    }
  }
  if (act.healMaxLifeRatioOnHitOnce && act.healMaxLifeRatioOnHitOnce > 0) {
    const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, state.logicalFrame);
    const healAmt =
      hero.compiled.maxLife * act.healMaxLifeRatioOnHitOnce * heroMods.antiHealMultiplier;
    hero.currentLife = Math.min(hero.compiled.maxLife, hero.currentLife + healAmt);
  }
}

function canPayHeroResourceCostsV3(
  state: CombatSimulationStateV3,
  costs: Partial<Record<ResourceKindV3, number>>,
  applyCostReduction: boolean
): {
  payable: boolean;
  effectiveCosts: Partial<Record<ResourceKindV3, number>>;
} {
  const hero = state.hero;
  const costRed = applyCostReduction ? hero.compiled.playerCaps.costReductionRatio : 0;
  const mult = Math.max(0.25, 1 - costRed);
  const eff: Partial<Record<ResourceKindV3, number>> = {};

  for (const [k, rawVal] of Object.entries(costs) as Array<[ResourceKindV3, number]>) {
    const val = rawVal ?? 0;
    if (val <= 0) continue;
    if (k === 'mana') {
      const mCost = val * mult;
      eff.mana = mCost;
      if (hero.currentMana + 1e-12 < mCost) return { payable: false, effectiveCosts: eff };
    } else if (k === 'life') {
      const lCost = val * mult;
      eff.life = lCost;
      // COMBAT.md §1: "支付不得使生命低于1，回复不得回溯支付"
      if (hero.currentLife - lCost < 1 - 1e-12) return { payable: false, effectiveCosts: eff };
    } else if (k === 'fury') {
      eff.fury = val;
      if (hero.fury + 1e-12 < val) return { payable: false, effectiveCosts: eff };
    } else if (k === 'heat') {
      eff.heat = val;
      if (hero.heat + 1e-12 < val) return { payable: false, effectiveCosts: eff };
    } else if (k === 'charge') {
      const reqC = Math.ceil(val);
      eff.charge = reqC;
      if (hero.charges < reqC) return { payable: false, effectiveCosts: eff };
    } else if (k === 'bone') {
      const reqB = Math.ceil(val);
      eff.bone = reqB;
      if (hero.bone < reqB) return { payable: false, effectiveCosts: eff };
    } else if (k === 'corpse') {
      const reqCorp = Math.ceil(val);
      eff.corpse = reqCorp;
      if (state.corpses.length < reqCorp) return { payable: false, effectiveCosts: eff };
    } else if (k === 'ward') {
      eff.ward = val;
      if (hero.currentWard + 1e-12 < val) return { payable: false, effectiveCosts: eff };
    }
  }
  return { payable: true, effectiveCosts: eff };
}

function deductHeroResourceCostsV3(
  state: CombatSimulationStateV3,
  effectiveCosts: Partial<Record<ResourceKindV3, number>>
): void {
  const hero = state.hero;
  if (effectiveCosts.mana) hero.currentMana = Math.max(0, hero.currentMana - effectiveCosts.mana);
  if (effectiveCosts.life) hero.currentLife = Math.max(1, hero.currentLife - effectiveCosts.life);
  if (effectiveCosts.fury) hero.fury = Math.max(0, hero.fury - effectiveCosts.fury);
  if (effectiveCosts.heat) hero.heat = Math.max(0, hero.heat - effectiveCosts.heat);
  if (effectiveCosts.charge) hero.charges = Math.max(0, hero.charges - effectiveCosts.charge);
  if (effectiveCosts.bone) hero.bone = Math.max(0, hero.bone - effectiveCosts.bone);
  if (effectiveCosts.ward) hero.currentWard = Math.max(0, hero.currentWard - effectiveCosts.ward);
  if (effectiveCosts.corpse) {
    // Consume oldest corpses first
    state.corpses.splice(0, Math.min(state.corpses.length, effectiveCosts.corpse));
  }
}

function makeFallbackBasicAttackSpecV3(hero: CombatHeroRuntimeStateV3): CombatActionSpecV3 {
  const hasUsableWeapon = hero.canWieldWeaponForBasicAttack;
  // COMBAT.md §速度: "法力不足可普攻1W，无法持武器则0.4S物，命中回5蓝每动作一次"
  const isRangedFamily =
    hero.compiled.mainHandWeapon.familyCode !== null &&
    ['b10', 'b11', 'b12', 'b13', 'b14', 'b15', 'b24'].includes(
      hero.compiled.mainHandWeapon.familyCode
    );
  return {
    actionId: 'basic_attack_fallback',
    kind: 'direct_hit',
    tagProfile: {
      mode: 'attack',
      forms: isRangedFamily ? ['ranged', 'projectile'] : ['melee'],
      nativeElements: ['phys'],
      nature: 'direct',
    },
    speedDriver: 'ias',
    rangeGrids: isRangedFamily ? 10 : 2,
    baseSourceKind: hasUsableWeapon && hero.compiled.mainHandWeapon.weaponUid ? 'weapon' : 'spell',
    spellElement: 'phys',
    routeCoeff: hasUsableWeapon && hero.compiled.mainHandWeapon.weaponUid ? 1.0 : 0.4,
    addedDamageEffectiveness: 1.0,
    effectiveSlvl: 1,
    dualWieldAlternate: hero.dualWieldAuthorized,
    gainOnHitOncePerAction: { mana: 5 },
  };
}

/**
 * Advances the V3 combat simulation by exactly ONE `40ms` logical frame (`Phase 0 -> 1 -> 2 -> 3 -> 4`).
 */
export function stepCombatFrameV3(
  state: CombatSimulationStateV3,
  rng: IsolatedRngBankV3,
  renderQuality: RenderQualityTierV3 = 'none'
): CombatEventV3[] {
  const frame = state.logicalFrame;
  state.ledger.advanceClockToFrame(frame);
  const frameEvents: CombatEventV3[] = [];
  const queuedTriggerContexts: TriggerSourceEventContextV3[] = [];

  // ==================== PHASE 0: DoTs & Immediate Deaths (`SameFramePhaseV3 = 0`) ====================
  // Sort units deterministically by unitId code-point order
  const heroAndEnemiesPhase0 = [
    { kind: 'hero' as const, unitId: state.hero.unitId },
    ...state.enemies.map(e => ({ kind: 'enemy' as const, unitId: e.unitId, enemy: e })),
  ].sort((a, b) => compareCodePointsV3(a.unitId, b.unitId));

  for (const entry of heroAndEnemiesPhase0) {
    if (entry.kind === 'hero') {
      if (!state.hero.alive) continue;
      const caps = state.hero.compiled.playerCaps;
      const a3ResBonus =
        state.mercenary &&
        state.mercenary.alive &&
        state.mercenary.sheet.mercId === 'act3_ironwolf'
          ? 10
          : 0;
      const heroEffectiveRes: Vec6 = [
        Math.min(caps.resistanceCapsPctPts.phys, caps.resistancesPctPts.phys + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.fire, caps.resistancesPctPts.fire + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.cold, caps.resistancesPctPts.cold + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.light, caps.resistancesPctPts.light + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.poison, caps.resistancesPctPts.poison + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.magic, caps.resistancesPctPts.magic + a3ResBonus),
      ];
      // Evaluate Step 6 resistance/armor DoT mitigation against unbounded probe, then route through
      // COMBAT.md §速度 full player defense chain: Resistance/Armor -> Summon Sharing -> Ward -> Mana Shield -> Life!
      const heroDef: TargetDefenseProfileV3 = {
        targetId: state.hero.unitId,
        targetKind: 'player',
        level: state.hero.compiled.level,
        baseResPctPts: cloneVec6(heroEffectiveRes),
        playerResCapsPctPts: [
          caps.resistanceCapsPctPts.phys,
          caps.resistanceCapsPctPts.fire,
          caps.resistanceCapsPctPts.cold,
          caps.resistanceCapsPctPts.light,
          caps.resistanceCapsPctPts.poison,
          caps.resistanceCapsPctPts.magic,
        ],
        physDrRatio: caps.physDrRatio,
        armor: state.hero.compiled.armor,
        currentWard: 0,
        currentLife: Number.MAX_SAFE_INTEGER,
        maxLife: state.hero.compiled.maxLife,
      };
      const vitalsBefore = {
        life: state.hero.currentLife,
        mana: state.hero.currentMana,
        ward: state.hero.currentWard,
      };
      const dotSummary = settleTargetPhase0DotsV3(
        frame,
        heroDef,
        state.hero.ailments,
        state.seqCounter
      );
      if (dotSummary.events.length > 0) {
        frameEvents.push(...dotSummary.events);
        state.ledger.recordEvents(dotSummary.events);

        if (dotSummary.totalEffectiveDealt > 0) {
          const shareRatioEach =
            state.summons.length > 0 ? caps.damageSharingRatio / state.summons.length : 0;
          const shares: SummonShareUnitV3[] = state.summons
            .filter(s => s.currentLife > 1 && shareRatioEach > 0)
            .map(s => ({ unitId: s.unitId, currentLife: s.currentLife, shareRatio: shareRatioEach }));

          const incoming = resolveIncomingPlayerDamageV3({
            postMitigationDamage: dotSummary.totalEffectiveDealt,
            currentLife: state.hero.currentLife,
            currentWard: state.hero.currentWard,
            currentMana: state.hero.currentMana,
            manaShieldEnabled: state.hero.manaShieldEnabled,
            summonShares: shares,
          });
          for (const s of state.summons) {
            if (incoming.summonLifeAfter[s.unitId] !== undefined) {
              s.currentLife = incoming.summonLifeAfter[s.unitId];
            }
          }
          state.hero.currentWard = incoming.remainingWard;
          state.hero.currentMana = incoming.remainingMana;
          state.hero.currentLife = incoming.remainingLife;

          state.ledger.recordIncomingDamageEntry({
            seq: dotSummary.events[0].seq,
            frame,
            attackerId: dotSummary.byOwnerAndKind[0]?.actorId ?? 'enemy_dot',
            actionId: dotSummary.byOwnerAndKind[0]?.actionId ?? 'dot_tick',
            rawByElem: cloneVec6(dotSummary.byElementEffective),
            postMitigationDamage: dotSummary.totalEffectiveDealt,
            sharedToSummons: incoming.sharedToSummons,
            wardAbsorbed: incoming.wardAbsorbed,
            manaShieldAbsorbed: incoming.manaShieldAbsorbed,
            lifeLost: incoming.lifeLost,
            vitalsBefore,
            vitalsAfter: {
              life: state.hero.currentLife,
              mana: state.hero.currentMana,
              ward: state.hero.currentWard,
            },
            resistancesPctPtsSnapshot: heroEffectiveRes,
            activeStatesSnapshot: ['dot_tick'],
            potionAndCooldownSnapshot: { ...state.hero.cooldownReadyByAction },
          });
        }
        if (state.hero.currentLife <= 0) {
          markHeroDeathCleanupV3(
            state,
            frame,
            dotSummary.byOwnerAndKind[0]?.actorId ?? 'enemy_dot',
            'dot_tick',
            frameEvents
          );
        }
      }
    } else {
      const enemy = entry.enemy;
      if (enemy.defense.currentLife <= 0) continue;
      const dotSummary = settleTargetPhase0DotsV3(
        frame,
        enemy.defense,
        enemy.ailments,
        state.seqCounter
      );
      if (dotSummary.events.length > 0) {
        frameEvents.push(...dotSummary.events);
        state.ledger.recordEvents(dotSummary.events);

        recordPartialDotSettlementsV3(
          state,
          frame,
          [dotSummary],
          dotSummary.events[0].root,
          dotSummary.events[0].seq,
          0,
          frameEvents,
          queuedTriggerContexts
        );

        if (enemy.defense.currentLife <= 0) {
          claimEnemyFirstDeathIfDeadV3(
            state,
            enemy,
            frame,
            dotSummary.byOwnerAndKind[0]?.actorId ?? state.hero.unitId,
            dotSummary.byOwnerAndKind[0]?.actionId ?? 'dot_tick',
            dotSummary.events[0].root,
            dotSummary.events[0].seq,
            0,
            frameEvents,
            queuedTriggerContexts
          );
        }
      }
    }
  }

  // ==================== PHASE 1: Expirations & Natural Recovery (`SameFramePhaseV3 = 1`) ====================
  const s4Phase1 = collectActiveS4EquipmentMechanicsV3(state.hero.compiled);
  // 1. Expire persistent fields (`[startFrame, endFrame)` half-open; NO hit at endpoint; 8A-K2 Volcano expiry 0.6S fire AoE!)
  const expiredFields = state.fields.expireFieldsAtPhase1(frame);
  for (const ef of expiredFields) {
    const fEv = createCombatEventV3(state.seqCounter, {
      frame,
      actor: ef.actorId,
      owner: ef.ownerId,
      target: null,
      action: ef.skillId,
      kind: 'field_expire',
      tags: ['field'],
      sourceIds: [],
      flags: [`field:${ef.fieldId}`],
    });
    frameEvents.push(fEv);
    state.ledger.recordEvent(fEv);
    if (
      ef.skillId === 'primal_druid.A.Q' &&
      state.hero.alive &&
      s4Phase1.mechs.has('mech.8A_K2_volcano_expire_60s')
    ) {
      const c = state.hero.compiled;
      const targets = state.enemies
        .filter(
          e =>
            e.defense.currentLife > 0 &&
            Math.hypot(e.x - ef.x, e.y - ef.y) <= 3 + 1e-9
        )
        .sort((a, b) => {
          const da = Math.hypot(a.x - ef.x, a.y - ef.y);
          const db = Math.hypot(b.x - ef.x, b.y - ef.y);
          return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
        })
        .slice(0, 5);
      const discardTrig: TriggerSourceEventContextV3[] = [];
      for (const enemy of targets) {
        executeDamageAgainstEnemyV3({
          state,
          frame,
          rng,
          renderQuality,
          actorId: state.hero.unitId,
          actorKind: 'hero',
          actorLevel: c.level,
          action: {
            actionId: 'item.8A_K2.volcano_expire_burst',
            kind: 'direct_hit',
            tagProfile: {
              mode: 'spell',
              forms: ['aoe'],
              nativeElements: ['fire'],
              nature: 'direct',
            },
            baseSourceKind: 'spell',
            spellElement: 'fire',
            routeCoeff: 0.6,
            addedDamageEffectiveness: 0,
            procCoeffOverride: 0,
          },
          enemy,
          segmentWeight: 1,
          baseSource: {
            kind: 'spell',
            spellScaleS: c.spellScaleS,
            element: 'fire',
            routeCoeff: 0.6,
          },
          effectiveSlvl: 1,
          effects: c.effects,
          attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
          personalPiercePctPts: c.personalPiercePctPts,
          activeSunders: c.activeSunders,
          parentEvent: null,
          outEvents: frameEvents,
          outTriggerContexts: discardTrig,
        });
      }
    }
  }

  // 2. Expire sentries (`[startFrame, endFrame)` half-open; 6A-K2 sentry death explosion!)
  const expiredSentries = state.sentries.filter(s => frame >= s.endFrame);
  state.sentries = state.sentries.filter(s => frame < s.endFrame);
  if (expiredSentries.length > 0 && state.hero.alive && s4Phase1.mechs.has('mech.6A_K2_sentry_death_50s')) {
    const p1Cb = makeKernelCallbacksV3(state, frame);
    for (const es of expiredSentries) {
      fireSentryDeathExplosion6AK2V3({
        state,
        frame,
        rng,
        renderQuality,
        trapId: es.trapId,
        x: es.x,
        y: es.y,
        rootSeq: null,
        parentSeq: null,
        outEvents: frameEvents,
        outTriggerContexts: queuedTriggerContexts,
        cb: p1Cb,
      });
    }
  }
  // Prune dead summons (2A-K1: skeleton death refunds +1 bone!)
  const deadSkeletons = state.summons.filter(u => u.currentLife <= 0 && u.kind === 'skeleton').length;
  state.summons = state.summons.filter(u => u.currentLife > 0);
  if (deadSkeletons > 0 && state.hero.alive && s4Phase1.mechs.has('mech.2A_K1_skel_death_bone')) {
    const effMaxBone = Math.max(0, MAX_BONE_V3 + s4Phase1.boneCapBonus);
    state.hero.bone = Math.min(effMaxBone, state.hero.bone + deadSkeletons);
  }
  // Expire corpses >= 200F old
  state.corpses = state.corpses.filter(c => frame < c.expireFrame);
  // Expire hero buffs & S3 route/keystone single-use buffs
  for (const [bk, untilF] of Object.entries(state.hero.activeBuffUntilByKey)) {
    if (frame >= untilF) {
      delete state.hero.activeBuffUntilByKey[bk];
    }
  }
  if (state.routeRuntime?.enabled) {
    expireRouteRuntimePhase1BuffsV3(state.routeRuntime, frame);
    if (
      state.routeRuntime.heatOverloadResetPending &&
      frame >= state.hero.heatOverloadLockUntilFrame
    ) {
      // ROUTES.md line 54: "3A达到100热强制停25F后回50"
      state.hero.heat = 50;
      state.routeRuntime.heatOverloadResetPending = false;
    }
    syncRouteFieldActionsToCatalogV3(state);
    const p1Dyn = computeDynamicRouteHeroModifiersV3({
      compiled: state.hero.compiled,
      rt: state.routeRuntime,
      activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
      frame,
      currentLife: state.hero.currentLife,
      currentFury: state.hero.fury,
      currentHeat: state.hero.heat,
      targetIsMarked: false,
    });
    state.trapWhitelist = compileTrapWhitelistProfileV3(
      [...state.hero.compiled.effects, ...p1Dyn.extraEffects],
      state.hero.compiled.speedsPctPts.deploy + p1Dyn.extraDeployPctPts
    );
    state.summonWhitelist = compileSummonWhitelistProfileV3([
      ...state.hero.compiled.effects,
      ...p1Dyn.extraEffects,
    ]);
  }

  // 3. Decay chill & prune shock/marks on hero & living enemies
  tickTargetPhase1AilmentDecayV3(frame, state.hero.ailments);
  for (const enemy of state.enemies) {
    if (enemy.defense.currentLife > 0) {
      tickTargetPhase1AilmentDecayV3(frame, enemy.ailments);
    }
  }

  // 4. Natural recovery (Four isolated ledgers: natural recovery NEVER emits `resource_paid`!)
  if (state.hero.alive) {
    const sus = extractHeroSustainStatsFromEffects(
      state.hero.compiled.effects,
      `${state.hero.compiled.primaryMastery}.${state.hero.compiled.routeBranch}`
    );
    const anyAliveEnemiesForRegen = state.enemies.some(e => e.defense.currentLife > 0);
    const isOutOfCombat =
      !anyAliveEnemiesForRegen &&
      frame - state.hero.lastCombatInteractionFrame >= OUT_OF_COMBAT_WARD_DELAY_FRAMES_V3;
    const oocManaMult =
      isOutOfCombat && s4Phase1.outOfCombatManaRegenMult > 0
        ? Math.max(0, 1 + s4Phase1.outOfCombatManaRegenMult)
        : 1;
    // Base mana regen: `4 + maxMana * 0.03` per sec + gear flat/inc (* U65 out-of-combat mult)
    const manaPerSec =
      (4 + state.hero.compiled.maxMana * 0.03 + sus.flatManaRegen) *
      Math.max(0, 1 + sus.incManaRegen) *
      oocManaMult;
    state.hero.currentMana = Math.min(
      state.hero.compiled.maxMana,
      state.hero.currentMana + manaPerSec / V3_FRAMES_PER_SECOND
    );

    // Explicit gear life regen only (no innate base life regen in combat)
    if (sus.flatLifeRegen > 0) {
      const heroMods = inspectTargetAilmentModifiersV3(state.hero.ailments, frame);
      state.hero.currentLife = Math.min(
        state.hero.compiled.maxLife,
        state.hero.currentLife +
          (sus.flatLifeRegen / V3_FRAMES_PER_SECOND) * heroMods.antiHealMultiplier
      );
    }

    // Out-of-combat Ward regen: 3s (75F) after leaving combat -> 10% of wardCap per sec
    const anyAliveEnemies = state.enemies.some(e => e.defense.currentLife > 0);
    if (
      !anyAliveEnemies &&
      frame - state.hero.lastCombatInteractionFrame >= OUT_OF_COMBAT_WARD_DELAY_FRAMES_V3
    ) {
      const wardCap = state.hero.compiled.playerCaps.wardCap;
      const wardPerSec = wardCap * 0.10 * Math.max(0, 1 + sus.incWardRegen);
      state.hero.currentWard = Math.min(
        wardCap,
        state.hero.currentWard + wardPerSec / V3_FRAMES_PER_SECOND
      );
    }

    // Interrupt pending hero windup if frozen! ("中断不退费、不生成未发射段")
    const heroMods = inspectTargetAilmentModifiersV3(state.hero.ailments, frame);
    if (heroMods.isFrozen && state.hero.pendingWindup) {
      state.hero.pendingWindup = null;
    }
  }

  // Mercenary natural 2%/s regen while alive (`倒地停光环`)
  if (state.mercenary && state.mercenary.alive) {
    state.mercenary.currentLife = Math.min(
      state.mercenary.sheet.maxLife,
      state.mercenary.currentLife +
        state.mercenary.sheet.regenLifePerSec / V3_FRAMES_PER_SECOND
    );
  }

  // ==================== PHASE 2: Action Impacts, Fields & Unit Clocks (`SameFramePhaseV3 = 2`) ====================
  const phase2Cb = makeKernelCallbacksV3(state, frame);
  if (state.routeRuntime?.enabled) {
    processScheduledKeystonePulsesPhase2V3({
      state,
      frame,
      rng,
      renderQuality,
      outEvents: frameEvents,
      outTriggerContexts: queuedTriggerContexts,
      cb: phase2Cb,
    });
  }

  // 2A. Hero pending windup impact
  if (
    state.hero.alive &&
    state.hero.pendingWindup &&
    frame >= state.hero.pendingWindup.impactFrame
  ) {
    const w = state.hero.pendingWindup;
    resolveHeroActionImpactV3(
      state,
      w,
      frame,
      rng,
      renderQuality,
      frameEvents,
      queuedTriggerContexts
    );
    w.remainingSegments -= 1;
    if (w.remainingSegments > 0) {
      // Multi-segment action (e.g. 4A Whirlwind alternating hands every 3F)
      const nextHand: 'main' | 'off' =
        w.action.dualWieldAlternate &&
        state.hero.dualWieldAuthorized &&
        state.hero.compiled.offHandWeapon.weaponUid
          ? w.handUsed === 'main'
            ? 'off'
            : 'main'
          : w.handUsed;
      w.handUsed = nextHand;
      w.handStatsSnapshot =
        nextHand === 'off'
          ? state.hero.compiled.offHandWeapon
          : state.hero.compiled.mainHandWeapon;
      w.impactFrame = frame + Math.max(1, w.segmentIntervalFrames);
    } else {
      state.hero.pendingWindup = null;
    }
  }

  // 2B-pre: S8A 4pc (`两场重叠每25F拉敌1格`)
  if (
    state.routeRuntime?.enabled &&
    state.routeRuntime.routeKey === 'primal_druid.A' &&
    frame >= state.routeRuntime.nextS8AOverlapPullReadyFrame &&
    collectActiveS4EquipmentMechanicsV3(state.hero.compiled).mechs.has('mech.S8A_overlap_pull_25f')
  ) {
    const ownFields = state.fields.activeFields.filter(
      f => f.ownerId === state.hero.unitId && frame < f.endFrame
    );
    if (ownFields.length >= 2) {
      let overlapMid: { x: number; y: number } | null = null;
      for (let i = 0; i < ownFields.length && !overlapMid; i++) {
        for (let j = i + 1; j < ownFields.length; j++) {
          if (
            Math.hypot(ownFields[i].x - ownFields[j].x, ownFields[i].y - ownFields[j].y) <=
            ownFields[i].radiusGrids + ownFields[j].radiusGrids + 1e-9
          ) {
            overlapMid = {
              x: 0.5 * (ownFields[i].x + ownFields[j].x),
              y: 0.5 * (ownFields[i].y + ownFields[j].y),
            };
            break;
          }
        }
      }
      if (overlapMid) {
        state.routeRuntime.nextS8AOverlapPullReadyFrame = frame + 25;
        for (const e of state.enemies) {
          if (e.defense.currentLife <= 0 || e.isBoss) continue;
          const dx = overlapMid.x - e.x;
          const dy = overlapMid.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 1e-6 && d <= 4 + 1e-9) {
            const pull = Math.min(1, d);
            e.x += (dx / d) * pull;
            e.y += (dy / d) * pull;
          }
        }
      }
    }
  }

  // 2B. Persistent fields periodic ticks (`<= 2` fields per target per frame, 2nd `x0.5`)
  const fieldHits = state.fields.collectPhase2FieldHits(
    frame,
    state.enemies.map(e => ({
      targetId: e.unitId,
      x: e.x,
      y: e.y,
      isAlive: () => e.defense.currentLife > 0,
    }))
  );
  const fieldTickRootByFieldId = new Map<string, { root: number; seq: number }>();
  for (const fh of fieldHits) {
    const enemy = state.enemies.find(e => e.unitId === fh.targetId);
    if (!enemy || enemy.defense.currentLife <= 0) continue;
    const fieldAction =
      state.rotationActions.find(a => a.actionId === fh.field.skillId) ??
      state.triggeredActionCatalog[fh.field.skillId];
    if (!fieldAction) continue;
    const c = state.hero.compiled;
    const fieldDyn = state.routeRuntime?.enabled
      ? computeDynamicRouteHeroModifiersV3({
          compiled: c,
          rt: state.routeRuntime,
          activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
          frame,
          currentLife: state.hero.currentLife,
          currentFury: state.hero.fury,
          currentHeat: state.hero.heat,
          targetIsMarked: frame < enemy.markedUntilFrame,
        })
      : null;
    const fieldMercAura = getActiveMercenaryTeamAuraEffectV3(
      state.mercenary?.sheet.mercId ?? null,
      Boolean(state.mercenary?.alive)
    );
    const effSlvl =
      fieldAction.effectiveSlvl ??
      (fieldAction.skillSlot ? c.primaryTree.slots[fieldAction.skillSlot].effectiveSlvl : 1);
    const existingFieldRoot = fieldTickRootByFieldId.get(fh.field.fieldId) ?? null;
    const fRes = executeDamageAgainstEnemyV3({
      state,
      frame,
      rng,
      renderQuality,
      actorId: fh.field.actorId,
      actorKind: 'hero',
      actorLevel: c.level,
      action: fieldAction,
      enemy,
      segmentWeight: fh.segmentWeight,
      extraFormTags: ['field'],
      baseSource: {
        kind: 'spell',
        spellScaleS: c.spellScaleS,
        element: fieldAction.spellElement ?? fieldAction.tagProfile.nativeElements[0] ?? 'magic',
        routeCoeff: fieldAction.routeCoeff,
      },
      effectiveSlvl: effSlvl,
      effects: [
        ...c.effects,
        ...(fieldDyn ? fieldDyn.extraEffects : []),
        ...(fieldMercAura ? [fieldMercAura] : []),
      ],
      attributes: { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene },
      subConversion: {
        enabledForActor: true,
        authorized: c.secondaryPool.secondaryElement !== null,
        targetElement: c.secondaryPool.secondaryElement,
        secondaryHardPoints: c.secondaryPool.totalHardH,
      },
      personalPiercePctPts: c.personalPiercePctPts,
      activeSunders: c.activeSunders,
      parentEvent: existingFieldRoot
        ? { root: existingFieldRoot.root, parent: existingFieldRoot.seq, depth: 0 }
        : null,
      outEvents: frameEvents,
      outTriggerContexts: queuedTriggerContexts,
    });
    if (!existingFieldRoot) {
      fieldTickRootByFieldId.set(fh.field.fieldId, {
        root: fRes.rootSeq,
        seq: fRes.hitEventSeq,
      });
    }
    if (fRes.isEffectiveHit && state.routeRuntime?.enabled) {
      onRoutePersistentFieldEffectiveHitV3({
        state,
        frame,
        rng,
        renderQuality,
        skillId: fh.field.skillId,
        enemy,
        rootSeq: fRes.rootSeq,
        hitEventSeq: fRes.hitEventSeq,
        outEvents: frameEvents,
        outTriggerContexts: queuedTriggerContexts,
        cb: phase2Cb,
      });
    }
  }

  // 2C. Independent Allied Units sorted by `(unitId code-point, creationOrder)`
  const dueSummons = [...state.summons]
    .filter(u => u.currentLife > 0 && frame >= u.nextAttackFrame)
    .sort((a, b) => {
      const cmp = compareCodePointsV3(a.unitId, b.unitId);
      return cmp !== 0 ? cmp : a.creationOrder - b.creationOrder;
    });

  const mercAura = getActiveMercenaryTeamAuraEffectV3(
    state.mercenary?.sheet.mercId ?? null,
    Boolean(state.mercenary?.alive)
  );

  for (const sumUnit of dueSummons) {
    const targetChoice = selectAllyTargetDeterministicV3(
      sumUnit.x,
      sumUnit.y,
      state.enemies.map(e => ({
        targetId: e.unitId,
        x: e.x,
        y: e.y,
        isAlive: e.defense.currentLife > 0,
        isMarked: frame < e.markedUntilFrame,
      }))
    );
    if (!targetChoice) continue;
    const enemy = state.enemies.find(e => e.unitId === targetChoice.targetId);
    if (!enemy) continue;
    const s4Summon = collectActiveS4EquipmentMechanicsV3(state.hero.compiled);
    const wolfSameTargetIas =
      sumUnit.kind === 'wolf' &&
      state.routeRuntime?.last8BPTargetId === enemy.unitId &&
      s4Summon.mechs.has('mech.8B_K1_wolf_focus_ias_and_light')
        ? calcPeriodicIntervalFramesV3(20, state.summonWhitelist.summonIasRatio + 0.30)
        : sumUnit.attackPeriodFrames;
    sumUnit.nextAttackFrame = frame + wolfSameTargetIas;

    const baseVec = zeroVec6();
    baseVec[0] = sumUnit.basePhysDamage;
    const sumEffects = mercAura
      ? [...state.summonWhitelist.combatEffects, mercAura]
      : state.summonWhitelist.combatEffects;

    // Summon autonomous action opens a NEW root (`parentEvent: null`), while sharing owner's trigger budgets!
    const sumHitRes = executeDamageAgainstEnemyV3({
      state,
      frame,
      rng,
      renderQuality,
      actorId: sumUnit.unitId,
      actorKind: 'summon',
      actorLevel: state.hero.compiled.level,
      action: {
        actionId: `summon_attack.${sumUnit.kind}`,
        kind: 'direct_hit',
        tagProfile: {
          mode: 'summon',
          forms: ['melee', 'construct'],
          nativeElements: ['phys'],
          nature: 'direct',
          extraTags: [`summon_${sumUnit.kind}`],
        },
        baseSourceKind: 'explicit_vec6',
        routeCoeff: 1,
        addedDamageEffectiveness: sumUnit.addedFlatEffectiveness,
      },
      enemy,
      segmentWeight: 1,
      baseSource: { kind: 'explicit_vec6', baseVec, routeCoeff: 1 },
      effectiveSlvl: sumUnit.effectiveSlvl,
      effects: sumEffects,
      personalPiercePctPts: state.summonWhitelist.personalPiercePctPts,
      activeSunders: state.summonWhitelist.activeSunders,
      parentEvent: null,
      outEvents: frameEvents,
      outTriggerContexts: queuedTriggerContexts,
    });
    // 2A-K2 (`魔像溅射邻2敌.4段`)
    if (
      sumHitRes.isEffectiveHit &&
      sumUnit.kind === 'golem' &&
      s4Summon.mechs.has('mech.2A_K2_golem_splash')
    ) {
      const splashTargets = state.enemies
        .filter(
          e =>
            e.unitId !== enemy.unitId &&
            e.defense.currentLife > 0 &&
            Math.hypot(e.x - enemy.x, e.y - enemy.y) <= 3 + 1e-9
        )
        .sort((a, b) => {
          const da = Math.hypot(a.x - enemy.x, a.y - enemy.y);
          const db = Math.hypot(b.x - enemy.x, b.y - enemy.y);
          return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
        })
        .slice(0, 2);
      const discardTrig: TriggerSourceEventContextV3[] = [];
      for (const spEnemy of splashTargets) {
        executeDamageAgainstEnemyV3({
          state,
          frame,
          rng,
          renderQuality,
          actorId: sumUnit.unitId,
          actorKind: 'summon',
          actorLevel: state.hero.compiled.level,
          action: {
            actionId: 'item.2A_K2.golem_splash',
            kind: 'direct_hit',
            tagProfile: {
              mode: 'summon',
              forms: ['melee', 'aoe', 'construct'],
              nativeElements: ['phys'],
              nature: 'direct',
              extraTags: ['summon_golem'],
            },
            baseSourceKind: 'explicit_vec6',
            routeCoeff: 1,
            addedDamageEffectiveness: 0,
            procCoeffOverride: 0,
          },
          enemy: spEnemy,
          segmentWeight: 0.4,
          baseSource: { kind: 'explicit_vec6', baseVec, routeCoeff: 1 },
          effectiveSlvl: sumUnit.effectiveSlvl,
          effects: sumEffects,
          personalPiercePctPts: state.summonWhitelist.personalPiercePctPts,
          activeSunders: state.summonWhitelist.activeSunders,
          parentEvent: { root: sumHitRes.rootSeq, parent: sumHitRes.hitEventSeq, depth: 1 },
          outEvents: frameEvents,
          outTriggerContexts: discardTrig,
        });
      }
    }
    if (sumHitRes.isEffectiveHit && state.routeRuntime?.enabled) {
      onRouteSummonEffectiveHitV3({
        state,
        frame,
        rng,
        renderQuality,
        enemy,
        rootSeq: sumHitRes.rootSeq,
        hitEventSeq: sumHitRes.hitEventSeq,
        outEvents: frameEvents,
        outTriggerContexts: queuedTriggerContexts,
        cb: phase2Cb,
      });
    }
  }

  // 2D. Sentries / Traps periodic firing (does NOT trigger hero `on_hit`!)
  const dueSentries = [...state.sentries]
    .filter(s => frame < s.endFrame && frame >= s.nextFireFrame)
    .sort((a, b) => {
      const cmp = compareCodePointsV3(a.trapId, b.trapId);
      return cmp !== 0 ? cmp : a.creationOrder - b.creationOrder;
    });

  for (const sentry of dueSentries) {
    const targetChoice = selectAllyTargetDeterministicV3(
      sentry.x,
      sentry.y,
      state.enemies.map(e => ({
        targetId: e.unitId,
        x: e.x,
        y: e.y,
        isAlive: e.defense.currentLife > 0,
        isMarked: frame < e.markedUntilFrame,
      }))
    );
    if (!targetChoice) continue;
    const enemy = state.enemies.find(e => e.unitId === targetChoice.targetId);
    if (!enemy) continue;
    const mf6aFast =
      sentry.endFrame - frame < 50 &&
      collectActiveS4EquipmentMechanicsV3(state.hero.compiled).mechs.has(
        'mech.MF6A_low_life_sentry_ias_40'
      );
    const effSentryPeriod = mf6aFast
      ? Math.max(3, Math.ceil(sentry.firePeriodFrames / 1.4 - 1e-12))
      : sentry.firePeriodFrames;
    sentry.nextFireFrame = frame + effSentryPeriod;

    const sentryHitRes = executeDamageAgainstEnemyV3({
      state,
      frame,
      rng,
      renderQuality,
      actorId: sentry.trapId,
      actorKind: 'trap',
      actorLevel: state.hero.compiled.level,
      action: {
        actionId: `sentry_shot.${sentry.skillId}`,
        kind: 'direct_hit',
        tagProfile: {
          mode: 'trap',
          forms: ['projectile', 'construct'],
          nativeElements: [sentry.element],
          nature: 'direct',
        },
        baseSourceKind: 'spell',
        spellElement: sentry.element,
        routeCoeff: sentry.autoFireSpellScaleCoeff,
        addedDamageEffectiveness: sentry.autoFireAddedEffectiveness,
      },
      enemy,
      segmentWeight: 1,
      baseSource: {
        kind: 'spell',
        spellScaleS: calcHeroBareSpellScaleSV3(state.hero.compiled.level),
        element: sentry.element,
        routeCoeff: sentry.autoFireSpellScaleCoeff,
      },
      effectiveSlvl: sentry.autoFireEffectiveSlvlP,
      effects: mercAura
        ? [...state.trapWhitelist.combatEffects, mercAura]
        : state.trapWhitelist.combatEffects,
      personalPiercePctPts: state.trapWhitelist.personalPiercePctPts,
      activeSunders: state.trapWhitelist.activeSunders,
      parentEvent: null,
      outEvents: frameEvents,
      outTriggerContexts: queuedTriggerContexts,
    });
    if (state.routeRuntime?.enabled) {
      onRouteSentryShotCompletedV3({
        state,
        frame,
        rng,
        renderQuality,
        trapId: sentry.trapId,
        skillId: sentry.skillId,
        element: sentry.element,
        autoFireCoeff: sentry.autoFireSpellScaleCoeff,
        autoFireEff: sentry.autoFireAddedEffectiveness,
        autoFireSlvlP: sentry.autoFireEffectiveSlvlP,
        enemy,
        wasEffectiveHit: sentryHitRes.isEffectiveHit,
        rootSeq: sentryHitRes.rootSeq,
        hitEventSeq: sentryHitRes.hitEventSeq,
        outEvents: frameEvents,
        outTriggerContexts: queuedTriggerContexts,
        cb: phase2Cb,
      });
    }
  }

  // 2E. Mercenary action & A5 75F Taunt
  if (state.mercenary && state.mercenary.alive) {
    const merc = state.mercenary;
    const mSpec = MERCENARY_ARCHETYPES_V3[merc.sheet.mercId];

    if (mSpec.tauntSpec && frame >= merc.nextTauntReadyFrame) {
      const aliveEnemies = state.enemies
        .filter(e => e.defense.currentLife > 0)
        .sort((a, b) => {
          const da = Math.hypot(a.x - merc.x, a.y - merc.y);
          const db = Math.hypot(b.x - merc.x, b.y - merc.y);
          return Math.abs(da - db) > 1e-9 ? da - db : compareCodePointsV3(a.unitId, b.unitId);
        })
        .slice(0, mSpec.tauntSpec.maxTargets);

      if (aliveEnemies.length > 0) {
        merc.nextTauntReadyFrame = frame + mSpec.tauntSpec.intervalFrames;
        for (const te of aliveEnemies) {
          te.tauntedByUnitId = merc.sheet.unitId;
          te.tauntedUntilFrame = frame + mSpec.tauntSpec.durationFrames;
        }
      }
    }

    if (merc.sheet.weaponValidForAttack && frame >= merc.nextActionReadyFrame) {
      const targetChoice = selectAllyTargetDeterministicV3(
        merc.x,
        merc.y,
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
      if (enemy) {
        merc.nextActionReadyFrame = frame + merc.sheet.actionFrames;
        const mercEffects = [...merc.sheet.combatEffects];
        if (frame < enemy.markedUntilFrame) {
          // ROUTES.md §独立单位: "命中标记敌普通增伤+25%"
          mercEffects.push({
            id: 'merc::marked_target_bonus_25',
            key: 'dmg_all',
            scope: 'mercenary',
            op: 'inc',
            rawValue: 25,
            normalizedValue: 0.25,
            unit: 'pct_point',
            condition: { kind: 'always' },
            group: 'default',
            limit: null,
            sourceId: 'mercenary_marked_bonus',
            refId: null,
            fromElement: null,
            toElement: null,
            matchTags: [],
            icdFrames: null,
            cooldownFrames: null,
            originHand: 'global',
          });
        }

        if (mSpec.id === 'act1_rogue') {
          // A1 Rogue 50% pierce across enemies along ray (unified actionId across 1 and >1 enemies for Page 14 bySource!)
          resolveProjectileBatchV3(
            {
              batchId: `merc_a1@${frame}`,
              originX: merc.x,
              originY: merc.y,
              requestedProjectileCount: 1,
              pierceChanceRatio: merc.sheet.pierceChanceRatio,
              rng: rng.combat,
              onCollision: col => {
                const hitEnemy = state.enemies.find(e => e.unitId === col.targetId);
                if (!hitEnemy || hitEnemy.defense.currentLife <= 0) return;
                executeDamageAgainstEnemyV3({
                  state,
                  frame,
                  rng,
                  renderQuality,
                  actorId: merc.sheet.unitId,
                  actorKind: 'mercenary',
                  actorLevel: merc.sheet.level,
                  action: {
                    actionId: `merc_attack.${mSpec.id}`,
                    kind: 'projectile_batch',
                    tagProfile: {
                      mode: 'attack',
                      forms: ['ranged', 'projectile'],
                      nativeElements: ['phys'],
                      nature: 'direct',
                    },
                    baseSourceKind: 'weapon',
                    routeCoeff: mSpec.routeCoeff,
                    addedDamageEffectiveness: 1,
                  },
                  enemy: hitEnemy,
                  segmentWeight: col.segmentWeight,
                  baseSource: {
                    kind: 'weapon',
                    handStats: merc.sheet.weaponHandStats,
                    routeCoeff: mSpec.routeCoeff,
                  },
                  effectiveSlvl: 1,
                  effects: mercEffects,
                  personalPiercePctPts: merc.sheet.personalPiercePctPts,
                  activeSunders: merc.sheet.activeSunders,
                  outEvents: frameEvents,
                  outTriggerContexts: queuedTriggerContexts,
                });
              },
            },
            state.enemies.map(e => ({
              targetId: e.unitId,
              x: e.x,
              y: e.y,
              isAlive: () => e.defense.currentLife > 0,
            }))
          );
        } else {
          executeDamageAgainstEnemyV3({
            state,
            frame,
            rng,
            renderQuality,
            actorId: merc.sheet.unitId,
            actorKind: 'mercenary',
            actorLevel: merc.sheet.level,
            action: {
              actionId: `merc_action.${mSpec.id}`,
              kind: 'direct_hit',
              tagProfile: {
                mode: mSpec.mode,
                forms: mSpec.forms,
                nativeElements: [mSpec.spellElement ?? 'phys'],
                nature: 'direct',
              },
              baseSourceKind: mSpec.mode === 'spell' ? 'spell' : 'weapon',
              spellElement: mSpec.spellElement,
              routeCoeff: mSpec.routeCoeff,
              addedDamageEffectiveness: 1,
            },
            enemy,
            segmentWeight: 1,
            baseSource:
              mSpec.mode === 'spell'
                ? {
                    kind: 'spell',
                    spellScaleS: merc.sheet.bareSpellScaleS,
                    element: mSpec.spellElement ?? 'cold',
                    routeCoeff: mSpec.routeCoeff,
                  }
                : {
                    kind: 'weapon',
                    handStats: merc.sheet.weaponHandStats,
                    routeCoeff: mSpec.routeCoeff,
                  },
            effectiveSlvl: 1,
            effects: mercEffects,
            personalPiercePctPts: merc.sheet.personalPiercePctPts,
            activeSunders: merc.sheet.activeSunders,
            outEvents: frameEvents,
            outTriggerContexts: queuedTriggerContexts,
          });
        }
      }
    }
  }

  // 2F. Enemy attacks against Taunter (A5 Merc) or Hero
  const actingEnemies = [...state.enemies]
    .filter(e => e.defense.currentLife > 0 && sumVec6(e.attackDamageByElem) > 0)
    .sort((a, b) => {
      const cmp = compareCodePointsV3(a.unitId, b.unitId);
      return cmp !== 0 ? cmp : a.creationOrder - b.creationOrder;
    });

  for (const enemy of actingEnemies) {
    if (!state.hero.alive) break;
    const eMods = inspectTargetAilmentModifiersV3(enemy.ailments, frame);
    if (eMods.isFrozen) continue;

    const isTauntedByMerc = Boolean(
      state.mercenary &&
        state.mercenary.alive &&
        enemy.tauntedByUnitId === state.mercenary.sheet.unitId &&
        frame < enemy.tauntedUntilFrame
    );
    const targetX = isTauntedByMerc && state.mercenary ? state.mercenary.x : state.hero.x;
    const targetY = isTauntedByMerc && state.mercenary ? state.mercenary.y : state.hero.y;
    const distToTarget = Math.hypot(targetX - enemy.x, targetY - enemy.y);

    const routeSlowRatio =
      state.routeRuntime &&
      frame < (state.routeRuntime.enemyDebuffsById[enemy.unitId]?.slow10UntilFrame ?? 0)
        ? 0.10
        : 0;
    const totalEnemySlowRatio = Math.min(0.75, eMods.chillSlowRatio + routeSlowRatio);

    // Move enemy into attackRangeGrids before striking (respecting Chill/6+8 slow & Knockback push distance!)
    if (distToTarget > enemy.attackRangeGrids + 1e-9) {
      const moveSpeed = calcMoveSpeedGridsPerSecV3(-totalEnemySlowRatio);
      const stepDist = moveSpeed / V3_FRAMES_PER_SECOND;
      const move = Math.min(stepDist, Math.max(0, distToTarget - enemy.attackRangeGrids));
      enemy.x += ((targetX - enemy.x) / distToTarget) * move;
      enemy.y += ((targetY - enemy.y) / distToTarget) * move;
      continue;
    }

    if (frame < enemy.nextActionReadyFrame) continue;

    // Consume any pending Boss Stagger (+4F) or Boss Knockback (+2F) penalty once on action start!
    const chillPenaltyFrames = Math.round(enemy.baseAttackFrames * totalEnemySlowRatio);
    const bossPenalty = enemy.ailments.bossPendingActionPenaltyFrames;
    enemy.ailments.bossPendingActionPenaltyFrames = 0;
    enemy.nextActionReadyFrame =
      frame + Math.max(4, enemy.baseAttackFrames + chillPenaltyFrames + bossPenalty);

    state.hero.lastCombatInteractionFrame = frame;

    // If taunted by alive mercenary, hit mercenary instead of hero (honoring merc shield block & armor!)
    if (isTauntedByMerc && state.mercenary) {
      if (
        enemy.attackMode === 'attack' &&
        state.mercenary.sheet.blockRatio > 0 &&
        rng.combat.nextFloat() < state.mercenary.sheet.blockRatio
      ) {
        continue;
      }
      const mercArmorMit =
        state.mercenary.sheet.armor > 0
          ? calcArmorPhysicalMitigationV3(state.mercenary.sheet.armor, enemy.level)
              .effectiveMitigationRatio
          : 0;
      let mercTaken = 0;
      for (let i = 0; i < 6; i++) {
        const r = state.mercenary.sheet.resistancesPctPts[i] / 100;
        const physMult = i === 0 ? 1 - mercArmorMit : 1;
        mercTaken += Math.max(0, enemy.attackDamageByElem[i] * (1 - r) * physMult);
      }
      state.mercenary.currentLife = Math.max(0, state.mercenary.currentLife - mercTaken);
      if (state.mercenary.currentLife <= 0) {
        state.mercenary.alive = false; // "倒地停光环"
      }
      continue;
    }

    const hero = state.hero;
    const caps = hero.compiled.playerCaps;
    const defDyn = state.routeRuntime?.enabled
      ? computeDynamicRouteHeroModifiersV3({
          compiled: hero.compiled,
          rt: state.routeRuntime,
          activeBuffUntilByKey: hero.activeBuffUntilByKey,
          frame,
          currentLife: hero.currentLife,
          currentFury: hero.fury,
          currentHeat: hero.heat,
          targetIsMarked: frame < enemy.markedUntilFrame,
        })
      : null;

    // Fallback -10 block on 5BL if definition wasn't compiled into effects
    const fallback5BLMinus10 =
      state.routeRuntime?.routeKey === 'holy_crusader.B' &&
      state.routeRuntime.mutexNode === 'L' &&
      !hero.compiled.effects.some(e => e.id.includes('node_5BL_block_minus_10'))
        ? -0.10
        : 0;
    const effectiveBlockRatio = hero.compiled.hasShieldEquipped
      ? Math.min(
          0.75,
          Math.max(0, caps.blockRatio + (defDyn ? defDyn.extraBlockRatio : 0) + fallback5BLMinus10)
        )
      : 0;

    const consume54ExtraReflect = (): number => {
      const rt = state.routeRuntime;
      if (!rt || !rt.ksNextHitExtraReflect) return 0;
      if (frame >= rt.ksNextHitExtraReflect.untilFrame) {
        rt.ksNextHitExtraReflect = null;
        return 0;
      }
      const amt = rt.ksNextHitExtraReflect.amount;
      rt.ksNextHitExtraReflect = null;
      return amt;
    };

    // Attack dodge -> block check
    if (enemy.attackMode === 'attack') {
      if (caps.dodgeRatio > 0 && rng.combat.nextFloat() < caps.dodgeRatio) {
        const dEv = createCombatEventV3(state.seqCounter, {
          frame,
          actor: enemy.unitId,
          owner: enemy.unitId,
          target: hero.unitId,
          action: 'enemy_attack',
          kind: 'dodge',
          tags: ['dodge'],
          sourceIds: [],
          flags: ['hero_dodged'],
        });
        frameEvents.push(dEv);
        state.ledger.recordEvent(dEv);
        queuedTriggerContexts.push({
          frame,
          hook: 'on_dodge',
          rootSeq: dEv.root,
          parentEventSeq: dEv.seq,
          parentDepth: dEv.depth,
          parentActionId: 'enemy_attack',
          actorId: hero.unitId,
          ownerId: hero.unitId,
          targetId: enemy.unitId,
          tags: ['dodge'],
          isNonDamageEvent: true,
          ancestorKeys: [],
        });
        continue;
      }

      if (effectiveBlockRatio > 0 && rng.combat.nextFloat() < effectiveBlockRatio) {
        // FBR lock ("格挡只锁格挡动作")
        const fbrFrames = calcFbrFramesV3(hero.compiled.speedsPctPts.fbr);
        hero.fbrLockUntilFrame = Math.max(hero.fbrLockUntilFrame, frame + fbrFrames);

        const bEv = createCombatEventV3(state.seqCounter, {
          frame,
          actor: enemy.unitId,
          owner: enemy.unitId,
          target: hero.unitId,
          action: 'enemy_attack',
          kind: 'block',
          tags: ['block'],
          sourceIds: [],
          flags: [`fbr_frames:${fbrFrames}`],
        });
        frameEvents.push(bEv);
        state.ledger.recordEvent(bEv);

        queuedTriggerContexts.push({
          frame,
          hook: 'on_block',
          rootSeq: bEv.root,
          parentEventSeq: bEv.seq,
          parentDepth: bEv.depth,
          parentActionId: 'enemy_attack',
          actorId: hero.unitId,
          ownerId: hero.unitId,
          targetId: enemy.unitId,
          tags: ['block'],
          isNonDamageEvent: true,
          ancestorKeys: [],
        });

        if (state.routeRuntime?.enabled) {
          onRouteHeroShieldBlockV3({
            state,
            frame,
            rng,
            renderQuality,
            attackerEnemy: enemy,
            blockRootSeq: bEv.root,
            blockEventSeq: bEv.seq,
            outEvents: frameEvents,
            outTriggerContexts: queuedTriggerContexts,
            cb: phase2Cb,
          });
        }

        // Hero Reflect on successful block ("反伤仅受敌直接攻击实际扣血或成功格挡触发"; 5BR: "格挡反伤另加护甲×.15")
        const blockArmorBonus =
          state.routeRuntime?.routeKey === 'holy_crusader.B' &&
          state.routeRuntime.mutexNode === 'R' &&
          defDyn
            ? defDyn.effectiveArmor * 0.15
            : 0;
        const thornMult5BD = collectActiveS4EquipmentMechanicsV3(hero.compiled).mechs.has(
          'mech.5B_D_double_thorn_zero_w'
        )
          ? 2
          : 1;
        const totalBlockReflect =
          (hero.reflectPhysFlat +
            (defDyn ? defDyn.extraReflectPhysFlat : 0) +
            blockArmorBonus +
            consume54ExtraReflect()) *
          thornMult5BD;
        if (totalBlockReflect > 0 && enemy.defense.currentLife > 0) {
          applyHeroReflectToEnemyV3(
            state,
            enemy,
            frame,
            bEv.root,
            bEv.seq,
            0,
            frameEvents,
            queuedTriggerContexts,
            totalBlockReflect
          );
        }
        continue;
      }
    }

    // Compute post-res/armor damage on Hero (including alive A3 +10 all-res team aura + dynamic armor/physDR/parry)
    const a3ResBonus =
      state.mercenary &&
      state.mercenary.alive &&
      state.mercenary.sheet.mercId === 'act3_ironwolf'
        ? 10
        : 0;
    const effPhysDr = Math.min(0.50, Math.max(0, caps.physDrRatio + (defDyn ? defDyn.extraPhysDrRatio : 0)));
    const effArmorMit = defDyn
      ? calcArmorPhysicalMitigationV3(defDyn.effectiveArmor, enemy.level).effectiveMitigationRatio
      : caps.armorPhysMitigationRatio;
    const dynPhysTakenMult = (1 - effArmorMit) * (1 - effPhysDr);

    const s4Def = collectActiveS4EquipmentMechanicsV3(hero.compiled);
    // 4A-T Parry (`招架：精英时50F内首次受攻击抵50%并回12怒`; S4A 4pc: `招架成功立即补一次P基础伤`)
    let parryMult = 1.0;
    if (
      enemy.attackMode === 'attack' &&
      state.routeRuntime &&
      frame < state.routeRuntime.buff4AParryUntilFrame
    ) {
      state.routeRuntime.buff4AParryUntilFrame = 0;
      parryMult = 0.5;
      const susParry = extractHeroSustainStatsFromEffects(
        hero.compiled.effects,
        `${hero.compiled.primaryMastery}.${hero.compiled.routeBranch}`
      );
      hero.fury = Math.min(MAX_FURY_V3, hero.fury + 12 * Math.max(0, 1 + susParry.furyGainInc));
      if (
        s4Def.mechs.has('mech.S4A_parry_counter_p') &&
        hero.compiled.mainHandWeapon.weaponUid &&
        enemy.defense.currentLife > 0
      ) {
        const discardTrig: TriggerSourceEventContextV3[] = [];
        executeDamageAgainstEnemyV3({
          state,
          frame,
          rng,
          renderQuality,
          actorId: hero.unitId,
          actorKind: 'hero',
          actorLevel: hero.compiled.level,
          action: {
            actionId: 'item.S4A.parry_counter_p',
            kind: 'direct_hit',
            tagProfile: {
              mode: 'counter',
              forms: ['melee'],
              nativeElements: ['phys'],
              nature: 'direct',
            },
            baseSourceKind: 'weapon',
            routeCoeff: 1.0,
            addedDamageEffectiveness: 0,
            procCoeffOverride: 0,
          },
          enemy,
          segmentWeight: 1,
          baseSource: {
            kind: 'weapon',
            handStats: hero.compiled.mainHandWeapon,
            routeCoeff: 1.0,
          },
          effectiveSlvl: Math.max(1, hero.compiled.primaryTree.slots.P.effectiveSlvl),
          effects: hero.compiled.effects,
          attributes: {
            str: hero.compiled.attributes.str,
            dex: hero.compiled.attributes.dex,
            ene: hero.compiled.attributes.ene,
          },
          personalPiercePctPts: hero.compiled.personalPiercePctPts,
          activeSunders: hero.compiled.activeSunders,
          parentEvent: null,
          outEvents: frameEvents,
          outTriggerContexts: discardTrig,
        });
      }
    }

    const postByElem = zeroVec6();
    for (let i = 0; i < 6; i++) {
      const el = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'][i] as ElementV3;
      const effRes = Math.min(
        caps.resistanceCapsPctPts[el],
        caps.resistancesPctPts[el] + a3ResBonus
      );
      const physExtra = i === 0 ? dynPhysTakenMult : 1;
      postByElem[i] = Math.max(
        0,
        enemy.attackDamageByElem[i] * (1 - effRes / 100) * physExtra * parryMult
      );
    }
    let postTotal = sumVec6(postByElem);

    // C08 3pc (`mercenary_damage_sharing`: 佣兵存活时分担15%)
    if (
      postTotal > 0 &&
      s4Def.mercenaryDamageSharingRatio > 0 &&
      state.mercenary &&
      state.mercenary.alive &&
      state.mercenary.currentLife > 1
    ) {
      const wantMercShare = postTotal * Math.min(0.30, s4Def.mercenaryDamageSharingRatio);
      const actualMercShare = Math.min(state.mercenary.currentLife - 1, wantMercShare);
      if (actualMercShare > 0) {
        state.mercenary.currentLife -= actualMercShare;
        postTotal = Math.max(0, postTotal - actualMercShare);
      }
    }

    const effDamageSharing = Math.min(
      0.30,
      Math.max(0, caps.damageSharingRatio + (defDyn ? defDyn.extraDamageSharingRatio : 0))
    );
    const shareRatioEach =
      state.summons.length > 0 ? effDamageSharing / state.summons.length : 0;
    const shares: SummonShareUnitV3[] = state.summons
      .filter(s => s.currentLife > 1 && shareRatioEach > 0)
      .map(s => ({ unitId: s.unitId, currentLife: s.currentLife, shareRatio: shareRatioEach }));

    const vitalsBefore = {
      life: hero.currentLife,
      mana: hero.currentMana,
      ward: hero.currentWard,
    };

    const incoming = resolveIncomingPlayerDamageV3({
      postMitigationDamage: postTotal,
      currentLife: hero.currentLife,
      currentWard: hero.currentWard,
      currentMana: hero.currentMana,
      manaShieldEnabled: Boolean(hero.manaShieldEnabled || (defDyn && defDyn.uManaShieldActive)),
      summonShares: shares,
    });

    for (const s of state.summons) {
      if (incoming.summonLifeAfter[s.unitId] !== undefined) {
        const sharedLoss = Math.max(0, s.currentLife - incoming.summonLifeAfter[s.unitId]);
        const wardAvail = Math.max(0, s.currentWard ?? 0);
        const absorbedBySummonWard = Math.min(wardAvail, sharedLoss);
        if (absorbedBySummonWard > 0) {
          s.currentWard = wardAvail - absorbedBySummonWard;
        }
        s.currentLife = Math.max(1, s.currentLife - (sharedLoss - absorbedBySummonWard));
      }
    }
    hero.currentWard = incoming.remainingWard;
    hero.currentMana = incoming.remainingMana;
    hero.currentLife = incoming.remainingLife;

    const eHitEv = createCombatEventV3(state.seqCounter, {
      frame,
      actor: enemy.unitId,
      owner: enemy.unitId,
      target: hero.unitId,
      action: 'enemy_attack',
      kind: 'hit',
      tags: [enemy.attackMode, 'direct'],
      sourceIds: [],
      raw: cloneVec6(enemy.attackDamageByElem),
      converted: cloneVec6(enemy.attackDamageByElem),
      effective: postByElem,
      flags: incoming.playerDied ? ['effective_hit', 'lethal'] : ['effective_hit'],
    });
    frameEvents.push(eHitEv);
    state.ledger.recordEvent(eHitEv);

    state.ledger.recordIncomingDamageEntry({
      seq: eHitEv.seq,
      frame,
      attackerId: enemy.unitId,
      actionId: 'enemy_attack',
      rawByElem: cloneVec6(enemy.attackDamageByElem),
      postMitigationDamage: postTotal,
      sharedToSummons: incoming.sharedToSummons,
      wardAbsorbed: incoming.wardAbsorbed,
      manaShieldAbsorbed: incoming.manaShieldAbsorbed,
      lifeLost: incoming.lifeLost,
      vitalsBefore,
      vitalsAfter: {
        life: hero.currentLife,
        mana: hero.currentMana,
        ward: hero.currentWard,
      },
      resistancesPctPtsSnapshot: [
        Math.min(caps.resistanceCapsPctPts.phys, caps.resistancesPctPts.phys + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.fire, caps.resistancesPctPts.fire + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.cold, caps.resistancesPctPts.cold + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.light, caps.resistancesPctPts.light + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.poison, caps.resistancesPctPts.poison + a3ResBonus),
        Math.min(caps.resistanceCapsPctPts.magic, caps.resistancesPctPts.magic + a3ResBonus),
      ],
      activeStatesSnapshot: Object.keys(hero.activeBuffUntilByKey),
      potionAndCooldownSnapshot: { ...hero.cooldownReadyByAction },
    });

    // FHR check: single hit lifeLost >= 15% maxLife, non-repeating within 25F!
    if (
      !incoming.playerDied &&
      incoming.lifeLost >= hero.compiled.maxLife * FHR_TRIGGER_LIFE_RATIO_V3 - 1e-9 &&
      frame - hero.lastFhrTriggeredFrame >= FHR_IMMUNITY_WINDOW_FRAMES_V3
    ) {
      const fhrFrames = calcFhrFramesV3(hero.compiled.speedsPctPts.fhr);
      hero.lastFhrTriggeredFrame = frame;
      hero.fhrLockUntilFrame = Math.max(hero.fhrLockUntilFrame, frame + fhrFrames);
      // Interrupt any unlaunched pending windup without refund! ("中断不退费、不生成未发射段")
      hero.pendingWindup = null;

      const fhrEv = createCombatEventV3(state.seqCounter, {
        frame,
        root: eHitEv.root,
        parent: eHitEv.seq,
        depth: 1,
        actor: hero.unitId,
        owner: hero.unitId,
        target: hero.unitId,
        action: 'fhr_recovery',
        kind: 'fhr_lock',
        tags: ['fhr'],
        sourceIds: [],
        flags: [`frames:${fhrFrames}`, 'immunity_window:25'],
      });
      frameEvents.push(fhrEv);
      state.ledger.recordEvent(fhrEv);
    }

    if (postTotal > 0 && hero.alive && !incoming.playerDied) {
      // MB2 (`ward_on_hit_taken`: 受击加盾50 ICD25F)
      if (s4Def.wardOnHitTakenFlat > 0 && frame >= hero.nextWardOnHitTakenReadyFrame) {
        hero.nextWardOnHitTakenReadyFrame = frame + s4Def.wardOnHitTakenIcdFrames;
        hero.currentWard = Math.min(
          caps.wardCap,
          hero.currentWard + s4Def.wardOnHitTakenFlat
        );
      }
      // Enemy cold damage applies Chill / Freeze on hero unless hero has U20 `cannot_be_frozen`!
      if (postByElem[ELEMENT_INDEX_V3.cold] > 0 && !hero.ailments.cannotBeFrozen) {
        hero.ailments.chillAmount = Math.min(100, hero.ailments.chillAmount + 25);
        hero.ailments.lastChillAddedFrame = frame;
        hero.ailments.lastChillDecayFrame = null;
        if (
          hero.ailments.chillAmount >= 100 - 1e-9 &&
          frame >= hero.ailments.frozenUntilFrame &&
          frame >= hero.ailments.freezeProtectionUntilFrame
        ) {
          hero.ailments.chillAmount = 0;
          hero.ailments.frozenUntilFrame = frame + 25;
          hero.ailments.freezeProtectionUntilFrame = frame + 75;
          hero.pendingWindup = null;
        }
      }
      queuedTriggerContexts.push({
        frame,
        hook: 'on_damaged',
        rootSeq: eHitEv.root,
        parentEventSeq: eHitEv.seq,
        parentDepth: eHitEv.depth,
        parentActionId: 'enemy_attack',
        actorId: hero.unitId,
        ownerId: hero.unitId,
        targetId: enemy.unitId,
        tags: ['damaged', enemy.attackMode],
        isNonDamageEvent: true,
        ancestorKeys: [],
      });
    }

    // 1+5 Keystone (`破盾放.5X`) when Ward drops from > 0 to 0
    if (vitalsBefore.ward > 0 && hero.currentWard <= 0 && hero.alive && state.routeRuntime?.enabled) {
      onRouteHeroWardBrokenV3({
        state,
        frame,
        rng,
        renderQuality,
        attackerEnemy: enemy,
        rootSeq: eHitEv.root,
        parentSeq: eHitEv.seq,
        outEvents: frameEvents,
        outTriggerContexts: queuedTriggerContexts,
        cb: phase2Cb,
      });
    }

    // Hero Reflect on enemy direct attack dealing positive life damage (never chains reflect-on-reflect!)
    if (enemy.attackMode === 'attack' && incoming.lifeLost > 0 && enemy.defense.currentLife > 0) {
      const thornMult5BDHit = s4Def.mechs.has('mech.5B_D_double_thorn_zero_w') ? 2 : 1;
      const totalHitReflect =
        (hero.reflectPhysFlat +
          (defDyn ? defDyn.extraReflectPhysFlat : 0) +
          consume54ExtraReflect()) *
        thornMult5BDHit;
      if (totalHitReflect > 0) {
        applyHeroReflectToEnemyV3(
          state,
          enemy,
          frame,
          eHitEv.root,
          eHitEv.seq,
          0,
          frameEvents,
          queuedTriggerContexts,
          totalHitReflect
        );
      }
    }

    if (incoming.playerDied) {
      markHeroDeathCleanupV3(state, frame, enemy.unitId, 'enemy_attack', frameEvents);
    }
  }

  // ==================== PHASE 3: Queued Triggered Events (`SameFramePhaseV3 = 3`) ====================
  drainBoundedTriggerQueuePhase3V3(
    state,
    frame,
    rng,
    renderQuality,
    queuedTriggerContexts,
    frameEvents
  );

  // ==================== PHASE 4: Idle Unit Action Selection & Windup (`SameFramePhaseV3 = 4`) ====================
  if (state.hero.alive && !state.hero.pendingWindup) {
    const hero = state.hero;
    const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, frame);
    const heroIdle =
      !heroMods.isFrozen &&
      frame >= hero.actionLockUntilFrame &&
      frame >= hero.fhrLockUntilFrame &&
      frame >= hero.fbrLockUntilFrame &&
      frame >= hero.heatOverloadLockUntilFrame;

    const aliveEnemies = state.enemies.filter(e => e.defense.currentLife > 0);
    if (heroIdle && aliveEnemies.length > 0) {
      selectAndStartHeroActionPhase4V3(
        state,
        frame,
        rng,
        renderQuality,
        aliveEnemies,
        frameEvents
      );
    }
  }

  state.logicalFrame += 1;
  return frameEvents;
}

function applyHeroReflectToEnemyV3(
  state: CombatSimulationStateV3,
  enemy: EnemyCombatUnitV3,
  frame: number,
  rootSeq: number,
  parentSeq: number,
  depth: number,
  outEvents: CombatEventV3[],
  outTriggerContexts: TriggerSourceEventContextV3[],
  reflectFlatOverride?: number
): void {
  const baseVec = zeroVec6();
  baseVec[0] = reflectFlatOverride ?? state.hero.reflectPhysFlat;

  const refRes = evaluateSingleDamageInstanceV3({
    frame,
    seqCounter: state.seqCounter,
    parentEvent: { root: rootSeq, parent: parentSeq, depth },
    actorId: state.hero.unitId,
    ownerId: state.hero.unitId,
    actorLevel: state.hero.compiled.level,
    isHeroDirectActor: false,
    actionId: 'hero_reflect_phys',
    tagProfile: {
      mode: 'reflect',
      forms: [],
      nativeElements: ['phys'],
      nature: 'direct',
    },
    baseSource: { kind: 'explicit_vec6', baseVec, routeCoeff: 1 },
    effectiveSlvl: 1,
    addedDamageEffectiveness: 0,
    effects: [], // Fixed reflect goes through enemy physical resistance/armor without crit, proc, leech, or bounce-back!
    target: enemy.defense,
    cannotMissOrBlock: true,
  });

  enemy.defense.currentWard = Math.max(0, (enemy.defense.currentWard ?? 0) - refRes.wardAbsorbed);
  enemy.defense.currentLife = Math.max(0, enemy.defense.currentLife - refRes.lifeDealt);

  outEvents.push(...refRes.events);
  state.ledger.recordEvents(refRes.events);

  const primaryEv = refRes.events[0];
  state.ledger.recordOutgoingDamageSample({
    frame,
    actorId: state.hero.unitId,
    actionId: 'hero_reflect_phys',
    eventKind: 'reflect',
    tags: primaryEv.tags,
    depth: primaryEv.depth,
    postMitigationByElem: refRes.effective,
    actualEffectiveDealt: refRes.actualDealtToTarget,
    wardAbsorbed: refRes.wardAbsorbed,
    overkill: refRes.overkillTotal,
    immuneBlocked: refRes.immuneBlockedTotal,
  });

  claimEnemyFirstDeathIfDeadV3(
    state,
    enemy,
    frame,
    state.hero.unitId,
    'hero_reflect_phys',
    primaryEv.root,
    primaryEv.seq,
    primaryEv.depth,
    outEvents,
    outTriggerContexts,
    [],
    'reflect'
  );
}

function drainBoundedTriggerQueuePhase3V3(
  state: CombatSimulationStateV3,
  frame: number,
  rng: IsolatedRngBankV3,
  renderQuality: RenderQualityTierV3,
  initialContexts: TriggerSourceEventContextV3[],
  outEvents: CombatEventV3[]
): void {
  if (state.registeredTriggers.length === 0 || initialContexts.length === 0) return;

  const mercAura = getActiveMercenaryTeamAuraEffectV3(
    state.mercenary?.sheet.mercId ?? null,
    Boolean(state.mercenary?.alive)
  );

  let currentWave = [...initialContexts];
  // Bounded depth <= 2 ensures at most 2 waves (`depth 0 -> 1 -> 2`), never infinite loop!
  for (let wave = 0; wave < 3 && currentWave.length > 0; wave++) {
    const candidates: Array<{
      spec: RegisteredTriggerSpecV3;
      eventCtx: TriggerSourceEventContextV3;
    }> = [];

    for (const ctx of currentWave) {
      const secPool = state.hero.compiled.secondaryPool;
      for (const spec of state.registeredTriggers) {
        if (spec.hook !== ctx.hook) continue;
        let bonusTrig = 0;
        if (secPool.transmutationOutputKey === 'elem_trigger_chance_pct_pts' && secPool.transmutationValue > 0) {
          const trigAct = state.triggeredActionCatalog[spec.refActionId];
          const elems = trigAct ? trigAct.tagProfile.nativeElements : ctx.tags;
          if (elems.some(t => t === 'fire' || t === 'cold' || t === 'light')) {
            bonusTrig += secPool.transmutationValue / 100;
          }
        } else if (
          secPool.transmutationOutputKey === 'hit_trigger_chance_pct_pts' &&
          secPool.transmutationValue > 0 &&
          (ctx.hook === 'on_hit' || ctx.hook === 'on_crit')
        ) {
          bonusTrig += secPool.transmutationValue / 100;
        }
        const enrichedCtx: TriggerSourceEventContextV3 = {
          ...ctx,
          bonusTriggerChanceRatio: (ctx.bonusTriggerChanceRatio ?? 0) + bonusTrig,
        };
        candidates.push({ spec, eventCtx: enrichedCtx });
      }
    }

    if (candidates.length === 0) break;

    const evalRes = state.triggers.evaluateTriggers({
      candidates,
      seqCounter: state.seqCounter,
      rng: rng.combat,
      canPayIndependentCost: (_ownerId, cost) =>
        canPayHeroResourceCostsV3(state, cost, true).payable,
      payIndependentCost: (_ownerId, cost) => {
        const check = canPayHeroResourceCostsV3(state, cost, true);
        if (check.payable) {
          deductHeroResourceCostsV3(state, check.effectiveCosts);
        }
      },
    });

    outEvents.push(...evalRes.events);
    state.ledger.recordEvents(evalRes.events);

    const nextWave: TriggerSourceEventContextV3[] = [];
    for (const fired of evalRes.fired) {
      const trigAction = state.triggeredActionCatalog[fired.refActionId];
      if (!trigAction) continue;

      const targetEnemy =
        (fired.targetId &&
          state.enemies.find(e => e.unitId === fired.targetId && e.defense.currentLife > 0)) ||
        state.enemies.find(e => e.defense.currentLife > 0);
      if (!targetEnemy) continue;

      if (trigAction.routeCustomMeta?.kind === 'apply_enemy_curse') {
        if (state.routeRuntime) {
          const d = ensureEnemyRouteDebuffV3(state.routeRuntime, targetEnemy.unitId);
          const dur = Number(trigAction.routeCustomMeta.durationFrames ?? 75);
          d.lowerPhysRes15UntilFrame = Math.max(d.lowerPhysRes15UntilFrame, frame + dur);
        } else {
          // Non-route simulation fallback: apply -15 phys res directly if not already cursed
          if (!(targetEnemy.defense.baseResPctPts[0] <= -999)) {
            targetEnemy.markedUntilFrame = Math.max(targetEnemy.markedUntilFrame, frame + 75);
          }
        }
        continue;
      }

      const c = state.hero.compiled;
      const isSummonActor = fired.actorId.startsWith('summon:');
      const summonActorUnit = isSummonActor
        ? state.summons.find(u => u.unitId === fired.actorId)
        : undefined;
      const actorX = summonActorUnit ? summonActorUnit.x : state.hero.x;
      const actorY = summonActorUnit ? summonActorUnit.y : state.hero.y;

      // Q48 & Q50: Triggered skill uses its OWN base, tags, and G=1; summon-cast triggers strictly obey summon whitelist!
      const actorEffects = isSummonActor
        ? mercAura
          ? [...state.summonWhitelist.combatEffects, mercAura]
          : state.summonWhitelist.combatEffects
        : mercAura
          ? [...c.effects, mercAura]
          : c.effects;
      const actorPierce = isSummonActor
        ? state.summonWhitelist.personalPiercePctPts
        : c.personalPiercePctPts;
      const actorSunders = isSummonActor
        ? state.summonWhitelist.activeSunders
        : c.activeSunders;
      const actorAttributes = isSummonActor
        ? undefined
        : { str: c.attributes.str, dex: c.attributes.dex, ene: c.attributes.ene };

      const baseSource: SingleDamageInstanceInputV3['baseSource'] =
        trigAction.baseSourceKind === 'weapon'
          ? {
              kind: 'weapon',
              handStats: c.mainHandWeapon,
              routeCoeff: trigAction.routeCoeff,
            }
          : trigAction.baseSourceKind === 'spell'
            ? {
                kind: 'spell',
                spellScaleS: isSummonActor ? calcHeroBareSpellScaleSV3(c.level) : c.spellScaleS,
                element: trigAction.spellElement ?? trigAction.tagProfile.nativeElements[0] ?? 'light',
                routeCoeff: trigAction.routeCoeff,
              }
            : {
                kind: 'explicit_vec6',
                baseVec: trigAction.explicitBaseVec ?? zeroVec6(),
                routeCoeff: trigAction.routeCoeff,
              };

      const childTagProfile: ActionTagProfileV3 = {
        ...trigAction.tagProfile,
        forms: Array.from(new Set([...trigAction.tagProfile.forms, 'triggered_spell'])),
      };
      const childAction: CombatActionSpecV3 = {
        ...trigAction,
        tagProfile: childTagProfile,
      };
      const parentRef = {
        root: fired.rootSeq,
        parent: fired.parentEventSeq,
        depth: fired.depth,
      };

      if (trigAction.kind === 'projectile_batch' && trigAction.projectileSpec) {
        const effPierce = Math.min(
          1,
          Math.max(
            0,
            (isSummonActor ? 0 : c.playerCaps.pierceChanceRatio) +
              (trigAction.projectileSpec.pierceChanceBonusRatio ?? 0)
          )
        );
        resolveProjectileBatchV3(
          {
            batchId: `trig_batch:${trigAction.actionId}@${frame}#${fired.parentEventSeq}`,
            originX: actorX,
            originY: actorY,
            requestedProjectileCount: trigAction.projectileSpec.count,
            pierceChanceRatio: effPierce,
            maxPierces: trigAction.projectileSpec.maxPierces,
            chainCount: trigAction.projectileSpec.chainCount,
            splitCount: trigAction.projectileSpec.splitCount,
            returnAuthorized: trigAction.projectileSpec.returnAuthorized,
            specialScatterAuthorized: trigAction.projectileSpec.specialScatterAuthorized,
            isHoming: trigAction.projectileSpec.isHoming,
            rng: rng.combat,
            onCollision: col => {
              const hitEnemy = state.enemies.find(e => e.unitId === col.targetId);
              if (!hitEnemy || hitEnemy.defense.currentLife <= 0) return;
              executeDamageAgainstEnemyV3({
                state,
                frame,
                rng,
                renderQuality,
                actorId: fired.actorId,
                actorKind: isSummonActor ? 'summon' : 'hero',
                actorLevel: c.level,
                action: childAction,
                enemy: hitEnemy,
                segmentWeight: col.segmentWeight,
                extraFormTags: col.extraFormTags,
                baseSource,
                effectiveSlvl: trigAction.effectiveSlvl ?? 1,
                effects: actorEffects,
                attributes: actorAttributes,
                subConversion: {
                  enabledForActor: false,
                  authorized: false,
                  targetElement: null,
                  secondaryHardPoints: 0,
                },
                personalPiercePctPts: actorPierce,
                activeSunders: actorSunders,
                parentEvent: parentRef,
                ancestorKeys: fired.nextAncestorKeys,
                outEvents,
                outTriggerContexts: nextWave,
              });
            },
          },
          state.enemies.map(e => ({
            targetId: e.unitId,
            x: e.x,
            y: e.y,
            isAlive: () => e.defense.currentLife > 0,
          }))
        );
      } else {
        const isAoe =
          trigAction.tagProfile.forms.includes('aoe') || (trigAction.aoeRadiusGrids ?? 0) > 0;
        const targetsToHit = isAoe
          ? state.enemies
              .filter(
                e =>
                  e.defense.currentLife > 0 &&
                  Math.hypot(e.x - targetEnemy.x, e.y - targetEnemy.y) <=
                    (trigAction.aoeRadiusGrids ?? 3) + 1e-9
              )
              .sort((a, b) => {
                const da = Math.hypot(a.x - targetEnemy.x, a.y - targetEnemy.y);
                const db = Math.hypot(b.x - targetEnemy.x, b.y - targetEnemy.y);
                if (Math.abs(da - db) > 1e-9) return da - db;
                return compareCodePointsV3(a.unitId, b.unitId);
              })
              .slice(0, trigAction.aoeMaxTargets ?? 5)
          : [targetEnemy];

        for (const hitEnemy of targetsToHit) {
          executeDamageAgainstEnemyV3({
            state,
            frame,
            rng,
            renderQuality,
            actorId: fired.actorId,
            actorKind: isSummonActor ? 'summon' : 'hero',
            actorLevel: c.level,
            action: childAction,
            enemy: hitEnemy,
            segmentWeight: 1,
            baseSource,
            effectiveSlvl: trigAction.effectiveSlvl ?? 1, // G=1 unless triggered skill defines its own slvl
            effects: actorEffects,
            attributes: actorAttributes,
            subConversion: {
              enabledForActor: false, // Triggered independent spells do not borrow parent skill multipliers
              authorized: false,
              targetElement: null,
              secondaryHardPoints: 0,
            },
            personalPiercePctPts: actorPierce,
            activeSunders: actorSunders,
            parentEvent: parentRef,
            ancestorKeys: fired.nextAncestorKeys,
            outEvents,
            outTriggerContexts: nextWave,
          });
        }
      }
    }

    currentWave = nextWave;
  }
}

function selectAndStartHeroActionPhase4V3(
  state: CombatSimulationStateV3,
  frame: number,
  rng: IsolatedRngBankV3,
  renderQuality: RenderQualityTierV3,
  aliveEnemies: EnemyCombatUnitV3[],
  outEvents: CombatEventV3[]
): void {
  const hero = state.hero;
  const c = hero.compiled;

  // Choose primary target: marked -> nearest -> unitId code-point
  const targetChoice = selectAllyTargetDeterministicV3(
    hero.x,
    hero.y,
    aliveEnemies.map(e => ({
      targetId: e.unitId,
      x: e.x,
      y: e.y,
      isAlive: true,
      isMarked: frame < e.markedUntilFrame,
    }))
  );
  if (!targetChoice) return;
  const targetEnemy = aliveEnemies.find(e => e.unitId === targetChoice.targetId)!;
  const distToTarget = Math.hypot(targetEnemy.x - hero.x, targetEnemy.y - hero.y);

  const phase4Cb = makeKernelCallbacksV3(state, frame);
  const p4Dyn = state.routeRuntime?.enabled
    ? computeDynamicRouteHeroModifiersV3({
        compiled: c,
        rt: state.routeRuntime,
        activeBuffUntilByKey: hero.activeBuffUntilByKey,
        frame,
        currentLife: hero.currentLife,
        currentFury: hero.fury,
        currentHeat: hero.heat,
        targetIsMarked: frame < targetEnemy.markedUntilFrame,
      })
    : null;

  let chosen: CombatActionSpecV3 | null = null;
  let chosenEffectiveCosts: Partial<Record<ResourceKindV3, number>> = {};

  if (state.routeRuntime?.enabled) {
    const routePick = selectNextRouteActionForPhase4V3({
      state,
      frame,
      targetEnemy,
      aliveEnemies,
      cb: phase4Cb,
    });
    if (routePick) {
      chosen = routePick.chosen;
      chosenEffectiveCosts = routePick.effectiveCosts;
    } else if (!state.routeRuntime.equipmentValid) {
      // Hard equipment violation (`卸盾禁5B`, `未授权双持禁用`, `Q32冲突拒穿`, etc.) blocks route & weapon actions
      return;
    }
  }

  if (!chosen) {
    // Evaluate explicit rotation actions (if any) in priority order, falling back to basic attack
    const candidates = [...state.rotationActions, makeFallbackBasicAttackSpecV3(hero)];
    for (const act of candidates) {
      if (act.skillSlot && !c.primaryTree.slots[act.skillSlot].unlocked) continue;
      if (act.requiresShield && !c.hasShieldEquipped) continue;
      if (act.requiresWeapon && !c.mainHandWeapon.weaponUid) continue;
      const cdReady = hero.cooldownReadyByAction[act.actionId] ?? 0;
      if (frame < cdReady) continue;

      if (act.consumeAllResource) {
        const curAmt =
          act.consumeAllResource.resource === 'heat' ? hero.heat : hero.charges;
        if (curAmt + 1e-12 < act.consumeAllResource.minRequired) continue;
      }

      const costCheck = canPayHeroResourceCostsV3(state, act.costs ?? {}, true);
      if (!costCheck.payable) continue;

      chosen = act;
      chosenEffectiveCosts = costCheck.effectiveCosts;
      break;
    }
  }

  if (!chosen) return;

  // Range check -> move toward target using FRW if out of range (`ROUTES.md §点池与动作读法`: spell 8, ranged 10, melee 2)
  const defaultRange =
    chosen.tagProfile.mode === 'spell'
      ? 8
      : chosen.tagProfile.forms.includes('ranged')
        ? 10
        : 2;
  const reqRange = chosen.rangeGrids ?? defaultRange;
  if (distToTarget > reqRange + 1e-9) {
    const heroMods = inspectTargetAilmentModifiersV3(hero.ailments, frame);
    const frwRatio = c.speedsPctPts.frw / 100 - heroMods.chillSlowRatio;
    const gridsPerSec = calcMoveSpeedGridsPerSecV3(frwRatio);
    const stepDist = gridsPerSec / V3_FRAMES_PER_SECOND;
    const dx = targetEnemy.x - hero.x;
    const dy = targetEnemy.y - hero.y;
    const move = Math.min(stepDist, Math.max(0, distToTarget - reqRange));
    hero.x += (dx / distToTarget) * move;
    hero.y += (dy / distToTarget) * move;
    return;
  }

  // Windup: deduct actual resources, roll charge retention if consuming charges, lock frames, emit `cast` & `resource_paid`!
  deductHeroResourceCostsV3(state, chosenEffectiveCosts);
  const actualPaidRecord: Partial<Record<ResourceKindV3, number>> = { ...chosenEffectiveCosts };
  const paidBonusVec = zeroVec6();

  if (chosen.perPaidLifePhysBonus && (actualPaidRecord.life ?? 0) > 0) {
    paidBonusVec[0] += (actualPaidRecord.life ?? 0) * chosen.perPaidLifePhysBonus;
  }

  if (chosen.consumeAllResource) {
    if (chosen.consumeAllResource.resource === 'heat') {
      const actualConsumedHeat = hero.heat;
      hero.heat = 0;
      if (actualConsumedHeat > 0) {
        actualPaidRecord.heat = (actualPaidRecord.heat ?? 0) + actualConsumedHeat;
        const elIdx = ELEMENT_INDEX_V3[chosen.consumeAllResource.bonusElement];
        if (chosen.consumeAllResource.perConsumedBaseBonusS) {
          paidBonusVec[elIdx] +=
            actualConsumedHeat *
            chosen.consumeAllResource.perConsumedBaseBonusS *
            c.spellScaleS;
        }
      }
    } else {
      // ROUTES.md §互斥节点 6B: "逐球抽保留，至少耗1，保留球不计伤"
      const totalBalls = hero.charges;
      const retentionCap = Math.min(
        0.85,
        Math.max(0, c.playerCaps.chargeRetentionRatio + (p4Dyn ? p4Dyn.extraChargeRetentionRatio : 0))
      );
      let retained = 0;
      for (let b = 0; b < totalBalls; b++) {
        // Guarantee at least 1 ball is actually consumed ("至少耗1")
        if (retained >= totalBalls - 1) break;
        if (retentionCap > 0 && rng.combat.nextFloat() < retentionCap) {
          retained += 1;
        }
      }
      const actualConsumedBalls = Math.max(0, totalBalls - retained);
      hero.charges = retained;
      if (actualConsumedBalls > 0) {
        actualPaidRecord.charge = (actualPaidRecord.charge ?? 0) + actualConsumedBalls;
        const elIdx = ELEMENT_INDEX_V3[chosen.consumeAllResource.bonusElement];
        if (chosen.consumeAllResource.perConsumedWeaponBonusW) {
          const wPhys =
            c.mainHandWeapon.physBase * (1 + c.mainHandWeapon.localEdRatio);
          paidBonusVec[elIdx] +=
            actualConsumedBalls * chosen.consumeAllResource.perConsumedWeaponBonusW * wPhys;
        }
      }
    }
  }

  // Hand selection & alternation for dual-wield (`独立武器轮流用，先主后副`)
  let handUsed: 'main' | 'off' = 'main';
  if (
    chosen.baseSourceKind === 'weapon' &&
    chosen.dualWieldAlternate &&
    hero.dualWieldAuthorized &&
    c.offHandWeapon.weaponUid
  ) {
    handUsed = hero.nextWeaponHand;
    const totalSegs = Math.max(1, chosen.segmentCount ?? 1);
    if (totalSegs % 2 === 1) {
      hero.nextWeaponHand = handUsed === 'main' ? 'off' : 'main';
    }
  }
  const handStats = handUsed === 'off' ? c.offHandWeapon : c.mainHandWeapon;

  const driver: ActionSpeedDriverV3 =
    chosen.speedDriver ??
    (chosen.kind === 'deploy_sentry'
      ? 'deploy'
      : chosen.tagProfile.mode === 'spell'
        ? 'fcr_normal'
        : 'ias');
  const speedPctPts =
    driver === 'ias'
      ? c.speedsPctPts.ias + (p4Dyn ? p4Dyn.extraIasPctPts : 0)
      : driver === 'deploy'
        ? c.speedsPctPts.deploy + (p4Dyn ? p4Dyn.extraDeployPctPts : 0)
        : c.speedsPctPts.fcr + (p4Dyn ? p4Dyn.extraFcrPctPts : 0);
  const baseFrames =
    chosen.baseFramesOverride ?? (driver === 'ias' ? handStats.baseFrames : undefined);

  // Evaluate conditional `action_frame_delta` effects on hero gear (e.g. U52 Ribcracker -2F on `shapeshift`)
  let gearActionFrameDelta = 0;
  const chosenTags = new Set<string>([
    chosen.tagProfile.mode,
    ...chosen.tagProfile.forms,
    ...chosen.tagProfile.nativeElements,
    ...(chosen.tagProfile.extraTags ?? []),
  ]);
  for (const eff of c.effects) {
    if (eff.key !== 'action_frame_delta') continue;
    if (eff.condition.kind === 'has_tag' && chosenTags.has(eff.condition.tag)) {
      gearActionFrameDelta += eff.rawValue;
    } else if (eff.condition.kind === 'always') {
      gearActionFrameDelta += eff.rawValue;
    }
  }

  const actionFrames = calcActionFramesV3({
    driver,
    baseFrames,
    speedPctPts,
    flatFrameDelta: (chosen.flatFrameDelta ?? 0) + gearActionFrameDelta,
  });

  hero.actionLockUntilFrame = frame + actionFrames;

  if (chosen.baseCooldownFrames && chosen.baseCooldownFrames > 0) {
    const cdFlatDelta =
      chosen.skillSlot === 'T'
        ? c.primaryTree.tacticAwakeningCdDeltaFrames + c.primaryTree.tacticLevelCdDeltaFrames
        : 0;
    const cdRecoveryRatio = c.speedsPctPts.cdRecovery / 100;
    const cdFrames = calcCooldownFramesV3(
      chosen.baseCooldownFrames,
      cdFlatDelta,
      cdRecoveryRatio
    );
    hero.cooldownReadyByAction[chosen.actionId] = frame + cdFrames;
  }

  const castEv = createCombatEventV3(state.seqCounter, {
    frame,
    actor: hero.unitId,
    owner: hero.unitId,
    target: targetEnemy.unitId,
    action: chosen.actionId,
    kind: 'cast',
    tags: [chosen.tagProfile.mode, ...chosen.tagProfile.forms],
    sourceIds: handStats.weaponUid ? [handStats.weaponUid] : [],
    paid: actualPaidRecord,
    flags: [`frames:${actionFrames}`, `hand:${handUsed}`],
  });
  outEvents.push(castEv);
  state.ledger.recordEvent(castEv);

  const triggerContextsOnWindup: TriggerSourceEventContextV3[] = [];
  if (chosen.kind !== 'deploy_sentry') {
    const castHook: TriggerHookKindV3 | null =
      chosen.tagProfile.mode === 'attack' || chosen.tagProfile.mode === 'counter'
        ? 'on_attack_cast'
        : chosen.tagProfile.mode === 'spell'
          ? 'on_spell_cast'
          : null;
    if (castHook) {
      triggerContextsOnWindup.push({
        frame,
        hook: castHook,
        rootSeq: castEv.root,
        parentEventSeq: castEv.seq,
        parentDepth: 0,
        parentActionId: chosen.actionId,
        parentModeTag: chosen.tagProfile.mode,
        actorId: hero.unitId,
        ownerId: hero.unitId,
        targetId: targetEnemy.unitId,
        tags: castEv.tags,
        isNonDamageEvent: true,
        ancestorKeys: [`action:${chosen.actionId}`],
      });
    }
  }

  // Emit `resource_paid` ONLY when positive resources were actually paid ("支付、受创、吸取、自然回复四本账互不触发；空耗不产伤")
  const paidAnyPositive = Object.values(actualPaidRecord).some(v => (v ?? 0) > 0);
  if (paidAnyPositive) {
    const paidEv = createCombatEventV3(state.seqCounter, {
      frame,
      root: castEv.root,
      parent: castEv.seq,
      depth: 1,
      actor: hero.unitId,
      owner: hero.unitId,
      target: hero.unitId,
      action: chosen.actionId,
      kind: 'resource_paid',
      tags: ['resource_paid'],
      sourceIds: [],
      paid: actualPaidRecord,
      flags: Object.entries(actualPaidRecord).map(([k, v]) => `${k}:${v}`),
    });
    outEvents.push(paidEv);
    state.ledger.recordEvent(paidEv);

    triggerContextsOnWindup.push({
      frame,
      hook: 'on_paid',
      rootSeq: castEv.root,
      parentEventSeq: paidEv.seq,
      parentDepth: 0,
      parentActionId: chosen.actionId,
      actorId: hero.unitId,
      ownerId: hero.unitId,
      targetId: targetEnemy.unitId,
      tags: ['resource_paid'],
      isNonDamageEvent: true,
      ancestorKeys: [`action:${chosen.actionId}`],
    });
  }

  onRouteActionWindupPaidV3({
    state,
    frame,
    rng,
    renderQuality,
    chosen,
    castEvent: castEv,
    actualPaidRecord,
    paidBonusVec,
    targetEnemy,
    outEvents,
    outTriggerContexts: triggerContextsOnWindup,
    cb: phase4Cb,
  });

  if (triggerContextsOnWindup.length > 0) {
    drainBoundedTriggerQueuePhase3V3(
      state,
      frame,
      rng,
      renderQuality,
      triggerContextsOnWindup,
      outEvents
    );
  }

  // Schedule action impact at windup midpoint (`floor(actionFrames / 2)`, minimum +1F so windup interruption is testable)
  const windupDelay = Math.max(1, Math.floor(actionFrames / 2));
  hero.pendingWindup = {
    rootSeq: castEv.root,
    castEventSeq: castEv.seq,
    action: chosen,
    handUsed,
    handStatsSnapshot: {
      ...handStats,
      innateNonPhys: cloneVec6(handStats.innateNonPhys),
    },
    paidActual: actualPaidRecord,
    paidBonusVecSnapshot: paidBonusVec,
    targetIdAtRelease: targetEnemy.unitId,
    impactFrame: frame + windupDelay,
    remainingSegments: Math.max(1, chosen.segmentCount ?? 1),
    segmentIntervalFrames: Math.max(1, chosen.segmentIntervalFrames ?? 3),
    onHitGainClaimed: false,
    actionTargetLohEffUsed: {},
  };
}

/**
 * Advances `framesToAdvance` logical frames in one batch (`step(N)`).
 * Because every logical frame executes identically regardless of batch chunk size or render tier,
 * `step(state, N)` (offline/frame-drop catchup) produces the EXACT same state & event digest as `N × step(state, 1)`!
 */
export function stepCombatSimulationV3(
  state: CombatSimulationStateV3,
  framesToAdvance: number,
  rng: IsolatedRngBankV3,
  options: {
    renderQuality?: RenderQualityTierV3;
    stopOnHeroDeath?: boolean;
    stopOnAllEnemiesDead?: boolean;
  } = {}
): {
  framesExecuted: number;
  events: CombatEventV3[];
  stoppedReason: 'completed_frames' | 'hero_dead' | 'all_enemies_dead';
} {
  if (!Number.isInteger(framesToAdvance) || framesToAdvance < 0) {
    throw new Error(`[V3 CombatKernel] Invalid framesToAdvance: ${String(framesToAdvance)}`);
  }
  const renderQuality = options.renderQuality ?? 'none';
  const allEvents: CombatEventV3[] = [];
  let executed = 0;

  for (let i = 0; i < framesToAdvance; i++) {
    if (options.stopOnHeroDeath && !state.hero.alive) {
      return { framesExecuted: executed, events: allEvents, stoppedReason: 'hero_dead' };
    }
    if (
      options.stopOnAllEnemiesDead &&
      state.enemies.length > 0 &&
      state.enemies.every(e => e.defense.currentLife <= 0)
    ) {
      return { framesExecuted: executed, events: allEvents, stoppedReason: 'all_enemies_dead' };
    }
    const evs = stepCombatFrameV3(state, rng, renderQuality);
    allEvents.push(...evs);
    executed += 1;
  }

  return { framesExecuted: executed, events: allEvents, stoppedReason: 'completed_frames' };
}

/**
 * Computes canonical functional SHA-256 digest of logical combat state (`VALIDATION.md §4`):
 * Strictly excludes wall-clock, language, UI preferences, render-quality cosmetic counters, and ring log buffers!
 */
export function getFunctionalCombatDigestV3(
  state: CombatSimulationStateV3,
  rng: IsolatedRngBankV3
): string {
  const proj = state.ledger.buildProjection(state.logicalFrame);
  const canonicalPayload = {
    logicalFrame: state.logicalFrame,
    nextSeq: state.seqCounter.nextSeq,
    rngSnapshot: rng.snapshot(),
    hero: {
      unitId: state.hero.unitId,
      alive: state.hero.alive,
      x: Number(state.hero.x.toFixed(10)),
      y: Number(state.hero.y.toFixed(10)),
      currentLife: Number(state.hero.currentLife.toFixed(10)),
      currentMana: Number(state.hero.currentMana.toFixed(10)),
      currentWard: Number(state.hero.currentWard.toFixed(10)),
      fury: Number(state.hero.fury.toFixed(10)),
      heat: Number(state.hero.heat.toFixed(10)),
      charges: state.hero.charges,
      bone: state.hero.bone,
      nextWeaponHand: state.hero.nextWeaponHand,
      actionLockUntilFrame: state.hero.actionLockUntilFrame,
      fhrLockUntilFrame: state.hero.fhrLockUntilFrame,
      fbrLockUntilFrame: state.hero.fbrLockUntilFrame,
      heatOverloadLockUntilFrame: state.hero.heatOverloadLockUntilFrame,
      cooldownReadyByAction: state.hero.cooldownReadyByAction,
      activeBuffUntilByKey: state.hero.activeBuffUntilByKey,
      pendingWindup: state.hero.pendingWindup
        ? {
            actionId: state.hero.pendingWindup.action.actionId,
            handUsed: state.hero.pendingWindup.handUsed,
            impactFrame: state.hero.pendingWindup.impactFrame,
            remainingSegments: state.hero.pendingWindup.remainingSegments,
          }
        : null,
    },
    enemies: state.enemies.map(e => {
      const mods = inspectTargetAilmentModifiersV3(e.ailments, state.logicalFrame);
      return {
        unitId: e.unitId,
        x: Number(e.x.toFixed(10)),
        y: Number(e.y.toFixed(10)),
        life: Number(e.defense.currentLife.toFixed(10)),
        ward: Number((e.defense.currentWard ?? 0).toFixed(10)),
        chill: Number(e.ailments.chillAmount.toFixed(10)),
        frozenUntil: e.ailments.frozenUntilFrame,
        staggerUntil: e.ailments.staggerUntilFrame,
        protUntil: e.ailments.freezeProtectionUntilFrame,
        nextActionReadyFrame: e.nextActionReadyFrame,
        markedUntilFrame: e.markedUntilFrame,
        tauntedUntilFrame: e.tauntedUntilFrame,
        activeAilmentStacks: {
          bleed: mods.bleedStacksTotal,
          ignite: mods.igniteStacksTotal,
          poison: mods.poisonStacksTotal,
          shock: mods.shockStacksTotal,
          mark: mods.arcaneMarkStacksTotal,
        },
        rewardClaimed: e.firstDeathRewardClaimed,
      };
    }),
    summons: state.summons.map(s => ({
      unitId: s.unitId,
      kind: s.kind,
      life: Number(s.currentLife.toFixed(10)),
      nextAttackFrame: s.nextAttackFrame,
    })),
    sentries: state.sentries.map(t => ({
      trapId: t.trapId,
      endFrame: t.endFrame,
      nextFireFrame: t.nextFireFrame,
    })),
    fields: state.fields.activeFields.map(f => ({
      fieldId: f.fieldId,
      skillId: f.skillId,
      x: Number(f.x.toFixed(10)),
      y: Number(f.y.toFixed(10)),
      endFrame: f.endFrame,
      nextTickFrame: f.nextTickFrame,
    })),
    triggers: state.triggers.snapshotState(),
    mercenary: state.mercenary
      ? {
          unitId: state.mercenary.sheet.unitId,
          alive: state.mercenary.alive,
          life: Number(state.mercenary.currentLife.toFixed(10)),
          nextActionReadyFrame: state.mercenary.nextActionReadyFrame,
        }
      : null,
    corpses: state.corpses.map(c => ({ corpseId: c.corpseId, expireFrame: c.expireFrame })),
    corpsesCount: state.corpses.length,
    rewards: state.rewards,
    sessionEffectiveTotal: Number(proj.session.totalEffectiveDamage.toFixed(10)),
    sessionByElement: proj.session.byElement.map(v => Number(v.toFixed(10))),
    sessionByMode: {
      reflect: Number(proj.session.byMode.reflect.toFixed(10)),
      reaction: Number(proj.session.byMode.reaction.toFixed(10)),
      dot: Number(proj.session.byMode.dot.toFixed(10)),
      triggered: Number(proj.session.byMode.triggered.toFixed(10)),
      direct: Number(proj.session.byMode.direct.toFixed(10)),
    },
    ...(state.routeRuntime
      ? {
          routeRuntime: {
            routeKey: state.routeRuntime.routeKey,
            mutexNode: state.routeRuntime.mutexNode,
            polarity: state.routeRuntime.polarity,
            stacks: [
              state.routeRuntime.refractionStacks,
              state.routeRuntime.judgmentStacks,
              state.routeRuntime.aimStacks,
              state.routeRuntime.momentumStacks,
              state.routeRuntime.ferocityStacks,
              state.routeRuntime.plagueHitCounter,
            ],
            lastPrimaryCastSlot: state.routeRuntime.lastPrimaryCastSlot,
            lastPrimaryNativeElem: state.routeRuntime.lastPrimaryNativeElem,
            heatOverloadResetPending: state.routeRuntime.heatOverloadResetPending,
            keystones: state.routeRuntime.keystoneTrackers.map(kt => ({
              pairKey: kt.entry.blueprint.pairKey,
              count: kt.count,
              groupReadyFrame: kt.groupReadyFrame,
              lastCountedRootSeq: kt.lastCountedRootSeq,
              totalMilestonesFired: kt.totalMilestonesFired,
            })),
            scheduledPulses: state.routeRuntime.scheduledPulses.map(sp => ({
              pulseId: sp.pulseId,
              pairCode: sp.pairCode,
              dueFrame: sp.dueFrame,
              damageAmount: Number(sp.damageAmount.toFixed(10)),
              ...(sp.actionIdOverride ? { actionIdOverride: sp.actionIdOverride } : {}),
            })),
          },
        }
      : {}),
  };
  return sha256HexV3(canonicalizeJsonV3(canonicalPayload));
}

/**
 * Camp-only paid mercenary revival (`ROUTES.md §独立单位: 倒地停光环，回营付费复活`).
 */
export function reviveMercenaryInCampV3(params: {
  state: CombatSimulationStateV3;
  atSafeCamp: boolean;
  availableGold: number;
}):
  | { ok: true; goldSpent: number; goldRemaining: number }
  | { ok: false; code: 'NO_MERCENARY' | 'ALREADY_ALIVE' | 'UNSAFE_NOT_AT_CAMP' | 'INSUFFICIENT_GOLD'; requiredGold: number } {
  const merc = params.state.mercenary;
  if (!merc) {
    return { ok: false, code: 'NO_MERCENARY', requiredGold: 0 };
  }
  if (merc.alive) {
    return { ok: false, code: 'ALREADY_ALIVE', requiredGold: 0 };
  }
  const cost = merc.sheet.reviveCostGold;
  if (!params.atSafeCamp) {
    return { ok: false, code: 'UNSAFE_NOT_AT_CAMP', requiredGold: cost };
  }
  if (params.availableGold < cost) {
    return { ok: false, code: 'INSUFFICIENT_GOLD', requiredGold: cost };
  }
  merc.alive = true;
  merc.currentLife = merc.sheet.maxLife;
  merc.nextActionReadyFrame = params.state.logicalFrame;
  return {
    ok: true,
    goldSpent: cost,
    goldRemaining: params.availableGold - cost,
  };
}
