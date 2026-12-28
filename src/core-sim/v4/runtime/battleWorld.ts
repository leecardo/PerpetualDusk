/**
 * PerpetualDusk V4.6 · Serializable Battle World State & Factory (Supports all 21 Primary Masteries)
 */

import type {
  CharacterBuildSpecV4,
  ConversionEdgeSpecV4,
  ElementV4,
  FourAttrMapV41,
  ResourceDeltaRecordV4,
  RngFourStreamsStateV4,
  SelfBurnHysteresisStateV4,
  Vec6,
} from '../contracts/index.js';
import type { EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import type { EnemyStatusRuntimeStateV42, HeroStatusDefenseInputV42, HeroStatusModifiersV42 } from '../hostSession/monsterEcologyAndResistV42.js';
import type { CombatEffectsV41 } from '../itemization/combatEffectsV41.js';
import type { CompiledV46LoadoutStats } from '../itemization/loadoutV46StatsHelper.js';
import type { AilmentInstanceV4 } from '../math/ailments.js';
import type { TacticalPostureKeyV47 } from '../math/dotAndPersistentContractsV47.js';
import { bootstrapSecondaryAndKeystoneWorldV4 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { deriveAttributesAndPoolsV4, deriveCommandModelV4 } from '../progression/attributesAndCommand.js';
import type { SoftSkillBonusesV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import { createKeystoneRuntimeStateV4, type KeystoneRuntimeConfigV4, type KeystoneRuntimeStateV4 } from './keystoneTemplates.js';
import type { PersistentObjectInstanceV4, PersistentTerminationRecordV4 } from './persistentObjects.js';
import type { ProjectileBatchTrackerV4, ProjectileEntityV4 } from './projectiles.js';
import type { TacticsPolicyV4 } from './tacticsEngine.js';
import { createTriggerContributionWindowV48, type TriggerContributionWindowV48 } from './triggerContributionWindowV48.js';
import { createTriggerBookkeepingV4, type RegisteredTriggerV4, type TriggerRuntimeBookkeepingV4 } from './triggerEngine.js';
import type { BattlefieldCorpseV4, CompanionEntityV4 } from './unitsAndCorpses.js';

export type HexBrandKindV46 = 'breach' | 'weaken' | 'agony';

export interface HexBrandInstanceV46 {
  kind: HexBrandKindV46;
  endFrame: number;
  charge: number;
  stripRes: number;
  atkRed: number;
  dotVuln: number;
  elemEnchantMult: number;
}

export interface ShadowCloneStateV46 {
  count: number;
  endFrame: number;
  readonly instanceIds?: readonly string[];
}

export interface Active6CQSnapshotV46 {
  readonly rootId: string;
  readonly dMarks: number;
  readonly iDual: number;
  markConsumed: boolean;
  catalystDoneByTarget: Record<string, boolean>;
}

export interface LastSegmentDirectHitV46 {
  readonly rootId: string;
  readonly segment: number;
  readonly isCrit: boolean;
  readonly preMitByElement: Vec6;
}

export interface SimEnemyEntityV4 {
  hostResistStrip?: number;
  inhResistStripPct?: number;
  inhResistStripEndFrame?: number;
  readonly id: string;
  x: number;
  y: number;
  life: number;
  readonly maxLife: number;
  readonly isEliteOrBoss?: boolean;
  readonly isBoss?: boolean;
  readonly isElite?: boolean;
  heroKillHookFiredV48?: boolean;
  readonly resistances: readonly [number, number, number, number, number, number];
  ailments: AilmentInstanceV4[];
  procLightResDebuffPtsV48?: number;
  procLightResDebuffEndFrameV48?: number;
  procArcShockVulnPctV48?: number;
  procArcShockEndFrameV48?: number;
  chillProgress?: number;
  chilledUntil?: number;
  shockStacks?: number;
  shockExpireFrame?: number;
  markedPrey?: boolean;
  hunterMarkMult?: number;
  preyMarkEndFrame?: number;
  preyMarkRawPct?: number;
  preyMarkResDebuffPct?: number;
  preyMarkTransferOnDeath?: boolean;
  sunderedArmor?: boolean;
  plagueVulnPct?: number;
  plagueVulnEndFrame?: number;
  arcaneVulnPct?: number;
  arcaneVulnEndFrame?: number;
  wildHunterVulnPct?: number;
  wildHunterVulnEndFrame?: number;
  septicDualAilmentEndFrame?: number;
  dualReactionIcdEndFrame?: number;
  gearDualDotAmpEndFrame?: number;
  leapSlowPct?: number;
  leapSlowEndFrame?: number;
  roarAttackDebuffRatio?: number;
  roarAttackDebuffEndFrame?: number;
  hexBrandsV46?: HexBrandInstanceV46[];
  hexNoBlinkUntilFrame?: number;
  hymnLightFireStripPctV46?: number;
  hymnLightFireStripEndFrameV46?: number;
  deathMarkStacks?: number;
  deathMarkEndFrame?: number;
  mindVeilConfuseEndFrame?: number;
  mindVeilInterruptCount?: number;
  autoHexInhStripPct?: number;
  autoHexInhAtkRed?: number;
  autoHexInhEndFrame?: number;
  autoHexInhThrottleEndFrame?: number;
  extendedBy2C8CPoisonIds?: string[];
  readonly attackDamage?: number;
  readonly attackIntervalFrames?: number;
  nextAttackFrame?: number;
  deathSettled: boolean;
  contagionSettledV47?: boolean;
}

export interface SimBattleWorldV4 {
  readonly schemaVersion: '4.0.0';
  frame: number;
  nextEventSeq: number;
  nextRootSeq: number;
  rng: RngFourStreamsStateV4;
  build: CharacterBuildSpecV4;
  equipmentLoadout?: EquipmentLoadoutV4;
  hero: {
    life: number;
    maxLife: number;
    mana: number;
    maxMana: number;
    reservedMana: number;
    shield: number;
    tacticalShieldBonus?: number;
    tacticalShieldExpireFrame?: number;
    liveArmor: number;
    shieldBlockChance: number;
    weaponParryChance: number;
    manaShieldRatio: number;
    manaTacticalFloor: number;
    skillManaFloor?: number;
    combatEffects?: CombatEffectsV41;
    v46Stats?: CompiledV46LoadoutStats;
    crimsonArteryLastRootIdV46?: string;
    enemyStatusV46?: EnemyStatusRuntimeStateV42;
    enemyStatusDefenseV48?: {
      readonly defense: HeroStatusDefenseInputV42;
      readonly mods: HeroStatusModifiersV42;
      readonly isHeroAttacking?: boolean;
    };
    mercShieldV46?: number;
    mercShieldExpireFrameV46?: number;
    dodgeReadyFrame?: number;
    gearManaShieldRatio?: number;
    gearBlockChance?: number;
    gearParryChance?: number;
    permGearManaReservationEfficiency?: number;
    permGearDodgeChance?: number;
    permGearWeaponParryChance?: number;
    manaRegenPerSec: number;
    lifeRegenPerSec: number;
    secondaryResource: number;
    secondaryResourceMax: number;
    pendingBorrowedResourceQBoost?: number;
    thunderbladeCharges?: number;
    thunderbladeIcdEndFrame?: number;
    shieldArcCharges?: number;
    pending1ASingleRefractQuota?: number;
    pending1BPhasePenetration?: number;
    pending1BPhaseTargetElem?: ElementV4;
    pending1BSubSegmentBoost?: number;
    temp1BFireColdResEndFrame?: number;
    free2ARecruitBoneUntilFrame?: number;
    blightCatalystMult?: number;
    blightCatalystEndFrame?: number;
    pending2BQManaRefundRatio?: number;
    chilledUntil?: number;
    slowedUntilFrame?: number;
    statusActionFrameMult?: number;
    statusManaRegenMult?: number;
    chillImmune?: boolean;
    tempChillImmuneEndFrame?: number;
    parry4AWindowEndFrame?: number;
    parry4AExtendedOnce?: boolean;
    parry4ACanExtendOnce?: boolean;
    parry4AHardControlImmune?: boolean;
    whirlwind4ARageDiscountEndFrame?: number;
    crimson4BDrEndFrame?: number;
    pending4BQLifeRefundRatio?: number;
    pending4CRightChargeShorten?: number;
    pending4CLeftSweepRadiusQuota?: number;
    leap4CArmorAndImmuneEndFrame?: number;
    leap4CGuardDrEndFrameV48?: number;
    undead2ACommandWindowEndFrameV48?: number;
    pending5AFreeForgeCount?: number;
    bastion5BArmorBonusPct?: number;
    bastion5BArmorEndFrame?: number;
    pending5BLeftQArmorPierceMult?: number;
    temp5BAllElemResEndFrame?: number;
    hymnTrinityActiveV46?: boolean;
    hymnWrathNextPulseFrameV46?: number;
    hymnBenedictionNextFrameV46?: number;
    hymnNextQ118MultV46?: boolean;
    temp5CMaxResEndFrameV46?: number;
    temp5CInhMaxResEndFrameV46?: number;
    hymnHeroShieldBonusV46?: number;
    hymnHeroShieldExpireFrameV46?: number;
    allyFortitudeAuraV46?: {
      readonly elemRes: number;
      readonly lifeRegenPerSec: number;
      readonly maxResBonus: number;
      readonly dotMitRatio: number;
    } | null;
    temp6ADeploySpeedBonusPct?: number;
    temp6ADeploySpeedEndFrame?: number;
    retargeted6ATargetId?: string | null;
    poise6BDodgeBonus?: number;
    poise6BDodgeEndFrame?: number;
    pending6BOrbRetainBonus?: number;
    pending6BKickFinisherMult?: number;
    shadowClonesV46?: ShadowCloneStateV46 | null;
    shadowCloneSplashTakenMultV46?: number;
    fade6CEndFrameV46?: number;
    temp6CDodgeEndFrameV46?: number;
    awk6CCritIcdEndFrameV46?: number;
    active6CQSnapshotV46?: Active6CQSnapshotV46 | null;
    lastSegmentDirectHitV46?: LastSegmentDirectHitV46 | null;
    exp2WaveTShortenCountV46?: number;
    exp2LastRootIdV46?: string | null;
    exp6PHitCountV46?: number;
    exp6LastPRootIdV46?: string | null;
    triCrossStateV46?: Record<string, number>;
    masteryDotMitigationPct?: number;
    buffDotMitigationPct?: number;
    curseResistPct?: number;
    debuffedEnemyDmgRedRatioV46?: number;
    burnShieldDrainMult?: number;
    bleedActionAmpImmune?: boolean;
    tempParryBonusPctV46?: number;
    tempParryBonusEndFrameV46?: number;
    temp4B6CDefenseEndFrameV46?: number;
    pending7AMarkedQCritQuota?: number;
    pending7BTetherActionsQuota?: number;
    pending7BTetherRetentionBonus?: number;
    pending7BLeftQExtraChain?: number;
    pending7BCaughtAxeBonus?: number;
    pending7BSingleFocusQQuota?: number;
    storm8AFieldDrEndFrame?: number;
    temp8BWolfClawIasBonusPct?: number;
    temp8BWolfClawIasEndFrame?: number;
    pending8BUninterruptibleFullQ?: number;
    feral8BUninterruptibleRootId?: string | null;
    pending2ALegionChargeMult?: number;
    frostfire6BPolarity?: 'cold' | 'fire';
    feralStanceMomentum?: number;
    feralStanceTransitionDrEndFrame?: number;
    commandPerm?: number;
    summonCap: number;
    summonDamageInc?: number;
    summonIasPct?: number;
    summonLifeInc?: number;
    unitDamageMult: number;
    unitLifeMult?: number;
    constructCap: number;
    pos: { x: 0 | number; y: 0 | number };
    isHardControlled: boolean;
    hardControlEndFrame: number;
    lastFhrScaledControlEndFrame?: number;
    overheatLockoutEndFrame: number;
    activeHandToggle: 'main' | 'off';
    dualWieldWeapons?: boolean;
    lastCastElement: ElementV4 | null;
    activeAuraId: string | null;
    lastConsumedOrbs: number;
    lastRetainedOrbs: number;
    selfBurnEnabled: boolean;
    selfBurnState: SelfBurnHysteresisStateV4;
    weaponMainPhys: number;
    weaponMainLocalEd?: number;
    globalCritChance?: number;
    globalCritMultiBonus?: number;
    weaponMainCrit?: number;
    weaponOffCrit?: number;
    weaponMainLocalFlat?: Vec6;
    weaponOffLocalFlat?: Vec6;
    shieldFlat?: Vec6;
    bootFlat?: Vec6;
    bodyFlat?: Vec6;
    weaponMainLocalFlatLight: number;
    weaponOffPhys: number;
    weaponOffLocalEd?: number;
    weaponOffLocalFlatFire: number;
    equippedShieldPhys: number;
    equippedShieldLocalEd?: number;
    equippedBootPhys: number;
    equippedBootLocalEd?: number;
    clawBodyOverride?: number;
    clawBodyScale?: number;
    moveSpeedPct?: number;
    frostShieldAmountV48?: number;
    frostShieldEndFrameV48?: number;
    frostShieldSourceTriggerIdV48?: string;
    tacticalManeuverCdFramesV48?: number;
    cleansableAilmentsV48?: readonly { readonly instanceId: string; readonly remainingEffectiveDamage: number; readonly kind?: string }[];
    lastCatalysisTriggerRootIdV48?: string;
    softSkills?: SoftSkillBonusesV4;
    sunderAuthorized?: readonly boolean[];
    sourcePenetration?: Vec6;
    spellAddedFlat?: Vec6;
    globalIncByElement?: Vec6;
    moreMultipliers?: readonly number[];
    stage2Conversions?: readonly ConversionEdgeSpecV4[];
    stage3Conversions?: readonly ConversionEdgeSpecV4[];
    dodgeChance?: number;
    globalIasPct?: number;
    globalFcrPct?: number;
    globalFhrPct?: number;
    deploySpeedPct?: number;
    mainHandLocalIasPct?: number;
    offHandLocalIasPct?: number;
    shieldLocalIasPct?: number;
    bootLocalIasPct?: number;
    manaReservationEfficiency?: number;
    physDrPct?: number;
    physVuln?: number;
    effectiveResistances?: Vec6;
    maxResCaps?: Vec6;
    finalPermStats?: FourAttrMapV41;
    attackLeechRate?: number;
    manaLeechRate?: number;
    lifeOnHitFlat?: number;
    healEfficiencyMult?: number;
    v41DefenseWired?: boolean;
    last2BCatalysisRootIdV47?: string | null;
    last4BRendSuccessRootIdV47?: string | null;
    last4B2BSepticCatRootIdV47?: string | null;
    desiredSummonCapUsed: number;
    desiredPersistentFieldCount: number;
  };
  cooldownEndFrames: Record<string, number>;
  activeAction: ActiveActionInstanceV4 | null;
  companions: CompanionEntityV4[];
  corpses: BattlefieldCorpseV4[];
  projectiles: ProjectileEntityV4[];
  projectileBatches: Record<string, ProjectileBatchTrackerV4>;
  persistentObjects: PersistentObjectInstanceV4[];
  terminationsLog: PersistentTerminationRecordV4[];
  triggers: RegisteredTriggerV4[];
  triggerBook: TriggerRuntimeBookkeepingV4;
  triggerContribWindowV48: TriggerContributionWindowV48;
  keystoneConfig: KeystoneRuntimeConfigV4 | null;
  keystoneState: KeystoneRuntimeStateV4;
  gambitPreset?: TacticalPostureKeyV47;
  tacticsPolicy?: Partial<TacticsPolicyV4>;
  corpseContentionOrder?: 'hero_first' | 'construct_first';
  enemies: SimEnemyEntityV4[];
  resourceLedger: ResourceDeltaRecordV4[];
  totalManaDemanded: number;
  totalManaSupplied: number;
  firstLowManaFrame: number | null;
  lootDropsCount: number;
  xpGained: number;
  contentionHistory: string[];
  enable2BLDeathContagionTrialV47?: boolean;
}

export interface CreateInitialBattleWorldParamsV4 {
  readonly build: CharacterBuildSpecV4;
  readonly equipmentLoadout?: EquipmentLoadoutV4;
  readonly rng: RngFourStreamsStateV4;
  readonly enemies: SimEnemyEntityV4[];
  readonly weaponMainPhys?: number;
  readonly weaponMainLocalFlatLight?: number;
  readonly weaponOffPhys?: number;
  readonly weaponOffLocalFlatFire?: number;
  readonly equippedShieldPhys?: number;
  readonly equippedBootPhys?: number;
  readonly liveArmor?: number;
  readonly clawBodyOverride?: number;
  readonly secondaryResourceMax?: number;
  readonly commandPerm?: number;
  readonly summonDamageInc?: number;
  readonly summonIasPct?: number;
  readonly summonLifeInc?: number;
  readonly constructCap?: number;
  readonly deploySpeedPct?: number;
  readonly globalIasPct?: number;
  readonly globalFcrPct?: number;
  readonly globalFhrPct?: number;
  readonly mainHandLocalIasPct?: number;
  readonly offHandLocalIasPct?: number;
  readonly shieldLocalIasPct?: number;
  readonly bootLocalIasPct?: number;
  readonly dualWieldWeapons?: boolean;
  readonly manaReservationEfficiency?: number;
  readonly weaponParryChance?: number;
  readonly gearParryChance?: number;
  readonly gearManaShieldRatio?: number;
  readonly dodgeChance?: number;
  readonly moveSpeedPct?: number;
  readonly v46Stats?: CompiledV46LoadoutStats;
  readonly enemyStatusV46?: EnemyStatusRuntimeStateV42;
  readonly desiredSummonCapUsed?: number;
  readonly desiredPersistentFieldCount?: number;
  readonly manaShieldRatio?: number;
  readonly manaTacticalFloor?: number;
  readonly triggers?: readonly RegisteredTriggerV4[];
  readonly keystoneConfig?: KeystoneRuntimeConfigV4 | null;
  readonly selfBurnEnabled?: boolean;
  readonly tacticsPolicy?: Partial<TacticsPolicyV4>;
  readonly corpseContentionOrder?: 'hero_first' | 'construct_first';
  readonly hasMercenaryRecruited?: boolean;
}

function createInitialHeroState(params: CreateInitialBattleWorldParamsV4): SimBattleWorldV4['hero'] {
  const derived = deriveAttributesAndPoolsV4({ level: params.build.level, allocated: params.build.allocatedAttributes });
  const commandPerm = params.commandPerm ?? 0;
  const cmd = deriveCommandModelV4({ commandPerm });
  const summonDamageInc = params.summonDamageInc ?? 0;
  const summonIasPct = params.summonIasPct ?? 0;
  const summonLifeInc = params.summonLifeInc ?? 0;
  const mid = params.build.primaryMasteryId;
  const defaultSecMax = (mid === '3A' || mid === '3B') ? 100 : mid === '6B' ? 6 : mid === '4A' ? 10 : mid === '7A' ? 3 : 4;
  return {
    life: derived.maxLife, maxLife: derived.maxLife, mana: derived.maxMana, maxMana: derived.maxMana,
    reservedMana: 0, shield: 0, liveArmor: params.liveArmor ?? 360,
    shieldBlockChance: params.equippedShieldPhys ? 0.35 : 0,
    weaponParryChance: params.weaponParryChance ?? params.gearParryChance ?? 0,
    gearParryChance: params.gearParryChance,
    permGearWeaponParryChance: params.gearParryChance ?? params.weaponParryChance,
    permGearDodgeChance: params.dodgeChance,
    permGearManaReservationEfficiency: params.manaReservationEfficiency,
    dodgeChance: params.dodgeChance,
    moveSpeedPct: params.moveSpeedPct,
    v46Stats: params.v46Stats,
    enemyStatusV46: params.enemyStatusV46,
    manaShieldRatio: params.manaShieldRatio ?? params.gearManaShieldRatio ?? 0,
    gearManaShieldRatio: params.gearManaShieldRatio,
    manaTacticalFloor: params.manaTacticalFloor ?? 0,
    manaRegenPerSec: derived.totalManaRegenPerSec, lifeRegenPerSec: 6,
    secondaryResource: 0, secondaryResourceMax: params.secondaryResourceMax ?? defaultSecMax,
    commandPerm,
    summonCap: cmd.summonCap,
    summonDamageInc,
    summonIasPct,
    summonLifeInc,
    unitDamageMult: 1 + cmd.incUnitDamage + summonDamageInc,
    unitLifeMult: 1 + cmd.incUnitLife + summonLifeInc,
    constructCap: params.constructCap ?? 6,
    pos: { x: 0, y: 0 },
    isHardControlled: false, hardControlEndFrame: 0, overheatLockoutEndFrame: 0,
    activeHandToggle: 'main',
    dualWieldWeapons: params.dualWieldWeapons ?? (params.equipmentLoadout?.offHand?.slotKind === 'weapon' ? true : undefined),
    lastCastElement: null, activeAuraId: null, lastConsumedOrbs: 0, lastRetainedOrbs: 0,
    selfBurnEnabled: Boolean(params.selfBurnEnabled), selfBurnState: params.selfBurnEnabled ? 'ACTIVE' : 'INACTIVE',
    weaponMainPhys: params.weaponMainPhys ?? 85, weaponMainLocalFlatLight: params.weaponMainLocalFlatLight ?? 0,
    weaponOffPhys: params.weaponOffPhys ?? 80, weaponOffLocalFlatFire: params.weaponOffLocalFlatFire ?? 0,
    equippedShieldPhys: params.equippedShieldPhys ?? 110, equippedBootPhys: params.equippedBootPhys ?? 95,
    clawBodyOverride: params.clawBodyOverride,
    globalIasPct: params.globalIasPct,
    globalFcrPct: params.globalFcrPct,
    globalFhrPct: params.globalFhrPct,
    deploySpeedPct: params.deploySpeedPct,
    mainHandLocalIasPct: params.mainHandLocalIasPct,
    offHandLocalIasPct: params.offHandLocalIasPct,
    shieldLocalIasPct: params.shieldLocalIasPct,
    bootLocalIasPct: params.bootLocalIasPct,
    manaReservationEfficiency: params.manaReservationEfficiency,
    desiredSummonCapUsed: params.desiredSummonCapUsed ?? 0,
    desiredPersistentFieldCount: params.desiredPersistentFieldCount ?? 0,
  };
}

export function createInitialBattleWorldV4(params: CreateInitialBattleWorldParamsV4): SimBattleWorldV4 {
  const world: SimBattleWorldV4 = {
    schemaVersion: '4.0.0', frame: 0, nextEventSeq: 1, nextRootSeq: 1,
    rng: params.rng, build: params.build, equipmentLoadout: params.equipmentLoadout, hero: createInitialHeroState(params),
    cooldownEndFrames: {}, activeAction: null, companions: [], corpses: [],
    projectiles: [], projectileBatches: {}, persistentObjects: [], terminationsLog: [],
    triggers: [...(params.triggers ?? [])], triggerBook: createTriggerBookkeepingV4(),
    triggerContribWindowV48: createTriggerContributionWindowV48(),
    keystoneConfig: params.keystoneConfig ?? null, keystoneState: createKeystoneRuntimeStateV4(),
    tacticsPolicy: params.tacticsPolicy, corpseContentionOrder: params.corpseContentionOrder, enemies: params.enemies, resourceLedger: [],
    totalManaDemanded: 0, totalManaSupplied: 0, firstLowManaFrame: null,
    lootDropsCount: 0, xpGained: 0, contentionHistory: [],
  };
  bootstrapSecondaryAndKeystoneWorldV4(world, params.hasMercenaryRecruited ?? true);
  return world;
}
