/**
 * Core-Sim v2 Clean-Slate Domain Model (`src/core-sim/v2/types.ts`)
 * 100% Zero-DOM Pure TypeScript — Extensible Multi-Doctrine, 5th-Slot Oskill,
 * 6-Element Independent Matrix, 4x4 Tag Keystone & 4-Bucket Damage Firewall Contracts.
 */

export type ElementId = 'phys' | 'fire' | 'cold' | 'light' | 'magic' | 'poison';

export const ALL_ELEMENTS_V2: readonly ElementId[] = [
  'phys',
  'fire',
  'cold',
  'light',
  'magic',
  'poison',
] as const;

export type ElementVector6 = Record<ElementId, number>;

export type CoreMasteryId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin'
  | 'valkyrie_ranger'
  | 'primal_druid';

/** Open string identifier allowing 9th+ classes to register dynamically without core type edits. */
export type MasteryPluginId = CoreMasteryId | (string & {});

/** Open doctrine code ('A' | 'B' | 'C' | ...) supporting arbitrary future routes. */
export type DoctrineIdV2 = 'A' | 'B' | 'C' | (string & {});

export type PrimaryRoleSlot = 'ward' | 'core' | 'aoe' | 'single';
export type ActionSlotId = PrimaryRoleSlot | 'oskill';

/** Row tag of the 4x4 Keystone Transmuter Matrix (Primary offensive delivery paradigm). */
export type DeliveryArchetypeTag = 'Strike' | 'Barrage' | 'Field' | 'Command';

/** Column tag of the 4x4 Keystone Transmuter Matrix (Secondary tactical infusion paradigm). */
export type InfusionArchetypeTag = 'Tempest' | 'Cataclysm' | 'Slaughter' | 'Bastion';

/** Fine-grained capability tags consumed by item affixes, passives, and universal mechanics. */
export type CapabilityTag =
  | 'Spell'
  | 'Attack'
  | 'Melee'
  | 'Projectile'
  | 'Area'
  | 'Orbit'
  | 'Chaining'
  | 'Channel'
  | 'Minion'
  | 'Construct'
  | 'Finisher'
  | 'Corpse'
  | 'Shield'
  | 'Aura'
  | 'Warcry'
  | 'Mobility';

/** Normalized v2 stat dictionary — completely eliminates legacy omni-pierce naming debt. */
export type V2StatKey =
  // 6 independent elemental resistance pierces + rare tri-elemental pierce
  | 'pierce_phys'
  | 'pierce_fire'
  | 'pierce_cold'
  | 'pierce_light'
  | 'pierce_magic'
  | 'pierce_poison'
  | 'pierce_all_elem'
  // Bucket 2 additive damage pools
  | 'inc_dmg_all'
  | 'inc_dmg_phys'
  | 'inc_dmg_fire'
  | 'inc_dmg_cold'
  | 'inc_dmg_light'
  | 'inc_dmg_magic'
  | 'inc_dmg_poison'
  | 'inc_minion_construct_pct'
  | 'inc_melee_lowlife_pct'
  // Frame speed & mobility
  | 'fcr_pct'
  | 'ias_pct'
  | 'frw_pct'
  | 'fhr_pct'
  // Crit / Crushing Blow / Open Wounds
  | 'crit_pct'
  | 'crit_mult_bonus_pct'
  | 'cb_pct'
  | 'open_wounds_pct'
  | 'projectile_pierce_pct'
  // Survivability, mitigation & vitals
  | 'phys_dr_pct'
  | 'dodge_pct'
  | 'pack_intercept_pct'
  | 'life_more_aura_pct'
  | 'flat_life'
  | 'flat_mana'
  | 'flat_shield_ward'
  | 'mana_regen_pct'
  | 'mana_shield_absorb_pct'
  | 'life_leech_pct'
  | 'enhanced_defense_pct'
  | 'shield_block_post_pct'
  | 'all_res_pct'
  | 'fire_res_pct'
  | 'cold_res_pct'
  | 'light_res_pct'
  | 'poison_res_pct'
  | 'max_all_res_pct'
  | 'enemy_dmg_weaken_pct'
  // Universal decoupled capability expansion stats (replacing hardcoded pairwise if-else)
  | 'orbit_capacity_bonus'
  | 'construct_tick_haste_pct'
  | 'finisher_extra_strikes'
  | 'corpse_blast_amp_pct'
  | 'cross_skill_cdr_pct'
  // Keystone / Auxiliary scaling & skill levels
  | 'keystone_synergy_pct'
  | 'ks_elem_overload'
  | 'all_skills'
  | 'flat_added_damage'
  // Non-combat economic stat (explicitly audited to 0 in secondary mastery nodes)
  | 'magic_find_pct';

export type AggregatedStatsV2 = Record<V2StatKey, number>;

export interface NodeStatModifierV2 {
  stat: V2StatKey;
  /**
   * - 'per_rank': linear growth `rank * value` (rounded per `rounding`)
   * - 'step_every': integer step `Math.floor(rank / stepRanks) * value` (e.g. +1 max res per 4 ranks, +1 orbit cap per 6 ranks)
   * - 'milestone': unlocks `value` once `rank >= unlockAtRank` (e.g. +1 extra finisher strike at rank 10)
   */
  mode: 'per_rank' | 'step_every' | 'milestone';
  value: number;
  stepRanks?: number;
  unlockAtRank?: number;
  rounding?: 'round' | 'floor' | 'exact';
  /** Optional shield or weapon condition note for tooltip clarity */
  conditionTag?: 'requires_shield';
}

export interface SecondaryPassiveNodeSpecV2 {
  id: string;
  slotIndex: 0 | 1 | 2;
  name: string;
  maxRank: 12;
  modifiers: NodeStatModifierV2[];
}

export interface SecondaryCrossSkillSpecV2 {
  id: string;
  name: string;
  maxRank: 12;
  elementWeights: Partial<Record<ElementId, number>>;
  baseCooldownTicks: number;
  basePowerAtLv1: number;
  powerPerEffRank: number;
  slowFraction?: number;
  lowerResTicks?: number;
  weaken?: { pct: number; durationTicks: number; bossEffectiveness: number };
  openWoundsTicks?: number;
  heroHealMaxHpPct?: number;
  mercHealMaxHpPct?: number;
  manaRestorePct?: number;
  /** Fixed 12 BP baseline at 3 invested ranks */
  baselineBpAt3Pts: number;
}

export interface SecondaryManifestationSpecV2 {
  id: string;
  title: string;
  kind: 'companion_entity' | 'battlefield_aura';
  elementWeights: Partial<Record<ElementId, number>>;
  tickPeriod: number;
  basePulsePower: number;
  targetCap: number;
  procCoeff: number;
  /** Passive stat bonuses granted ONLY when secAllocatedTotal >= 18 */
  passiveBonusesAt18: Array<{ stat: V2StatKey; value: number }>;
  summary: string;
  /** Fixed 25 BP manifestation budget */
  budgetBp: 25;
}

export interface SecondaryDoctrineSpecV2 {
  code: DoctrineIdV2;
  title: string;
  infusionTag: InfusionArchetypeTag;
  conversionElement: ElementId;
  passiveNodes: [
    SecondaryPassiveNodeSpecV2,
    SecondaryPassiveNodeSpecV2,
    SecondaryPassiveNodeSpecV2,
  ];
  crossSkill: SecondaryCrossSkillSpecV2;
  manifestation: SecondaryManifestationSpecV2;
  nicheSummary: string;
}

export interface SkillLevelCurveV2 {
  baseAtLv1: number;
  perLvl1To20: number;
  perLvl21To28: number;
  perLvl29Plus: number;
}

export interface SkillSpecV2 {
  id: string;
  name: string;
  role: ActionSlotId;
  archetypeTag: DeliveryArchetypeTag;
  tags: CapabilityTag[];
  speedDriver: 'fcr' | 'ias';
  baseFrames: number;
  minFramesFloor: number;
  cooldownTicks: number;
  /** Hit effects only, clamped to [0, 1]. */
  procCoeff: number;
  /** Expected number of targets hit in an AOE pack (1 for strict single-target) */
  aoeTargetCap: number;
  /** Multi-hit count per action (e.g. 4 kicks on Dragon Talon, 1 for single slam) */
  strikesPerAction: number;
  /** True if skill consumes `finisher_extra_strikes` */
  acceptsExtraFinisherStrikes?: boolean;
  /** True if skill throughput scales with `orbit_capacity_bonus` & `construct_tick_haste_pct` */
  isOrbitOrConstructThroughput?: boolean;
  baseOrbitCount?: number;
  baseDamageWeights: Partial<Record<ElementId, number>>;
  /** 0 for pure spells; >0 for weapon-scaled martial/ranged attacks */
  weaponScaleAtLv1: number;
  weaponScalePerLvl: number;
  addedDamageScale?: number;
  /** Content calibration only; never use current speed, live targets or bonus hits. */
  referenceHits?: number;
  referenceTargets?: number;
  flatDamageCurve: SkillLevelCurveV2;
  summary: string;
}

export interface PrimarySynergyProfileV2 {
  /** Hard-point intra-route growth (capped at 80 total primary hard points -> ~2.15x to 2.45x) */
  mainSelfPerHardPt: number;
  siblingMainPerHardPt: number;
  wardPerHardPt: number;
  corePerHardPt: number;
  /** Steady-state primary class exclusive resource multiplier (1.20x ~ 1.35x) */
  steadyClassMechMore: number;
  classMechSummary: string;
}

export interface WeaponRestrictionRuleV2 {
  enforced: boolean;
  allowedWeaponTags: string[];
  labelCn: string;
}

export interface PrimaryDoctrineSpecV2 {
  code: DoctrineIdV2;
  name: string;
  primaryAttribute: 'str' | 'dex' | 'ene';
  weaponRule: WeaponRestrictionRuleV2;
  synergy: PrimarySynergyProfileV2;
  slots: Record<PrimaryRoleSlot, SkillSpecV2>;
}

export interface MasteryPluginV2 {
  id: MasteryPluginId;
  name: string;
  shortName: string;
  loreSummary: string;
  /** Dynamic dictionary of primary routes ('A', 'B', future 'C', ...) */
  doctrines: Record<string, PrimaryDoctrineSpecV2>;
  /** Dynamic dictionary of secondary support doctrines ('A', 'B', future 'C', ...) */
  secDoctrines: Record<string, SecondaryDoctrineSpecV2>;
}

export type OskillGambitCategory =
  | 'buff_ward'
  | 'tactical_zone'
  | 'cross_summon'
  | 'blink_mobility'
  | 'active_combat';

export interface OskillSpecV2 {
  id: string;
  name: string;
  gambitCategory: OskillGambitCategory;
  defaultPriority: number;
  /** Canonical skill identity shared by native ranks, equipment and cooldowns. */
  skillId: string;
  castFrames?: number;
  manaCost?: number;
  cooldownTicks?: number;
  persistence: 'snapshot' | 'equipped' | 'instant';
  allowPreparation?: boolean;
  /** Only true for long buffs / charge rescue (e.g. offhand CTA BO, offhand Naj's Tele) */
  allowWeaponSwapCast: boolean;
  swapCastCostFrames: number;
  isChargeBased?: boolean;
  defaultMaxCharges?: number;
  durationTicks?: number;
  requiredMainWeaponTag?: string;
  /** Optional combat SkillSpec when oskill deals direct or periodic damage */
  combatSkill?: SkillSpecV2;
  /** Buff/zone stat grants when active on the hero */
  activeBuffEffects?: (effectiveLevel: number) => Partial<AggregatedStatsV2>;
  defaultGambitRuleDesc: string;
}

export interface EquippedOskillSourceV2 {
  itemId: string;
  itemName: string;
  slotGroup: 'main_active' | 'weapon_swap';
  oskillId: string;
  rawGrantedLevel: number;
  /** Only explicitly declared item rescues can trigger without a mount. */
  passiveRescue?: { actionFrames: number };
  curCharges?: number;
  maxCharges?: number;
  mainWeaponTag?: string;
}

export interface ResolvedOskillMountV2 {
  oskillId: string;
  spec: OskillSpecV2;
  sourceItemId: string;
  sourceItemName: string;
  slotGroup: 'main_active' | 'weapon_swap';
  rawGrantedLevel: number;
  passiveRescue?: { actionFrames: number };
  sameClassCappedBaseLevel: number;
  effectiveSkillLevel: number;
  requiresWeaponSwapCast: boolean;
  swapFramePenalty: number;
  eligibleToActivate: boolean;
  ineligibleReason?: string;
  curCharges: number | null;
}

export interface CharBuildV2 {
  schemaVersion: 2;
  primaryMastery: MasteryPluginId;
  secondaryMastery: MasteryPluginId;
  level: number;
  stats: {
    str: number;
    dex: number;
    vit: number;
    ene: number;
  };
  priDoctrine: DoctrineIdV2;
  secDoctrine: DoctrineIdV2;
  /** Keyed by real SkillSpecV2.id (no positional array coupling!) */
  priRanks: Record<string, number>;
  /** Keyed by SecondaryPassiveNodeSpecV2.id / SecondaryCrossSkillSpecV2.id */
  secRanks: Record<string, number>;
  /** Null leaves the slot empty; preparation is opt-in and never replaces it. */
  mountedOskillId: string | null;
  preparationOskillId?: string | null;
  respecTokens: number;
}

export interface KeystoneTransmuterSpecV2 {
  id: string;
  deliveryTag: DeliveryArchetypeTag;
  infusionTag: InfusionArchetypeTag;
  defaultTitle: string;
  mechanicSummary: string;
  /** Standardized 20 BP awakening budget */
  budgetBp: 20;
  /** Base proc damage ratio or throughput/ward factor normalized by skill.procCoeff */
  normalizedThroughputBonusPct: number;
  normalizedProcBasePower: number;
  normalizedDefenseWardPct: number;
}

export interface KeystoneFlavorOverrideV2 {
  priMastery: MasteryPluginId;
  secMastery: MasteryPluginId;
  customTitle: string;
  vfxKey: string;
  loreLine: string;
}

export type EnemyTierV2 = 'normal' | 'elite' | 'boss' | 'uber';

export interface EnemyTargetV2 {
  id: string;
  name: string;
  tier: EnemyTierV2;
  curHp: number;
  maxHp: number;
  resistances: ElementVector6;
}

export interface AuraAndCurseStripV2 {
  /** Conviction / Lower Resist / Amp Damage / Decrepify pre-pierce resistance strip per element */
  stripByElem: ElementVector6;
  /** Elements covered by equipped Sunder Charm */
  sunderElements: ElementId[];
}
