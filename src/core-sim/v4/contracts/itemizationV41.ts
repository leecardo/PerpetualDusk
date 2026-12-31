/**
 * PerpetualDusk V4.1 / V4.6 · Itemization, 10-Slot Loadout, Sockets, Gems, Jewels, Runes,
 * Relic Satchel & Fresh-Start Envelope Contracts (Zero Legacy Migration)
 */

import type { BaseKindV4, ConversionEdgeSpecV4, ElementV4, Vec6 } from './elements.js';
import type { CharacterBuildSpecV4 } from './build.js';
import type { ClassIdV4, DifficultyTierV4, PrimarySlotIdV4, SaveDomainV4 } from './ids.js';
import type { RngFourStreamsStateV4, SelfBurnHysteresisStateV4 } from './snapshot.js';

export const HERO_EQUIP_SLOTS_V41 = [
  'mainHand',
  'offHand',
  'helm',
  'bodyArmor',
  'gloves',
  'belt',
  'boots',
  'amulet',
  'ringLeft',
  'ringRight',
] as const;

export type HeroEquipSlotV41 = (typeof HERO_EQUIP_SLOTS_V41)[number];

export const MERC_EQUIP_SLOTS_V41 = ['mercWeapon', 'mercOffHand', 'mercHelm', 'mercArmor'] as const;
export type MercEquipSlotV41 = (typeof MERC_EQUIP_SLOTS_V41)[number];

export type ItemTierV41 = 'normal' | 'exceptional' | 'elite';

export type ItemRarityV41 =
  | 'normal'
  | 'magic'
  | 'rare'
  | 'crafted'
  | 'monster_infrequent'
  | 'set'
  | 'unique'
  | 'runeword';

export type SocketHostContextV41 =
  | 'W_weapon'
  | 'S_caster'
  | 'B_shield'
  | 'K_boot'
  | 'A_armor_jewelry';

export const SOCKET_HOST_CONTEXTS_V41: readonly SocketHostContextV41[] = [
  'W_weapon',
  'S_caster',
  'B_shield',
  'K_boot',
  'A_armor_jewelry',
] as const;

export type ItemBaseCategoryV41 =
  | 'one_hand_sword'
  | 'one_hand_axe'
  | 'scepter'
  | 'claw'
  | 'dagger'
  | 'two_hand_sword'
  | 'two_hand_mace'
  | 'polearm'
  | 'bow'
  | 'heavy_crossbow'
  | 'hand_crossbow'
  | 'quiver'
  | 'javelin'
  | 'throwing_knife'
  | 'throwing_axe'
  | 'wand'
  | 'staff'
  | 'caster_focus'
  | 'light_shield'
  | 'round_shield'
  | 'tower_shield'
  | 'light_boot'
  | 'iron_boot'
  | 'heavy_helm'
  | 'spirit_crown'
  | 'body_armor'
  | 'gloves'
  | 'belt'
  | 'amulet'
  | 'ring';

export interface FourAttrMapV41 {
  readonly str: number;
  readonly dex: number;
  readonly vit: number;
  readonly ene: number;
}

export type AffixScopeV41 =
  | 'local_weapon'
  | 'local_shield'
  | 'local_boot'
  | 'claw_body_special'
  | 'soft_skill_bonus'
  | 'mastery_loop'
  | 'conversion_and_pen'
  | 'summon_whitelist'
  | 'construct_whitelist'
  | 'granted_mechanism'
  | 'global_character';

export interface EquipmentStatPayloadV41 {
  readonly permStats?: Partial<FourAttrMapV41>;
  readonly hostReqReductionPct?: number;
  readonly localEd?: number;
  readonly localFlat?: Vec6;
  readonly localIasPct?: number;
  readonly localCritChance?: number;
  readonly localBlockBonus?: number;
  readonly spellAddedFlat?: Vec6;
  readonly globalIncByElement?: Vec6;
  readonly globalIasPct?: number;
  readonly moveSpeedPct?: number;
  readonly magicFindPct?: number;
  readonly lifeOnHit?: number;
  readonly lifeLeechPct?: number;
  readonly manaLeechPct?: number;
  readonly globalCritChance?: number;
  readonly globalCritMultiBonus?: number;
  readonly globalFhrPct?: number;
  readonly summonDamageInc?: number;
  readonly summonIasPct?: number;
  readonly summonLifeInc?: number;
  readonly onBlockHealFlat?: number;
  readonly heatGenEfficiencyPct?: number;
  readonly heatDissipationPct?: number;
  readonly triggerManaCostReductionPct?: number;
  readonly ailmentMagnitudePct?: number;
  readonly chillBuildUpPct?: number;
  readonly dodgeRecoveryPct?: number;
  readonly poisonFasterTickPct?: number;
  readonly projectileSpeedPct?: number;
  readonly fieldAndConstructInc?: number;
  readonly manaTacticalFloorPct?: number;
  readonly selfBurnDrainReductionPct?: number;
  readonly manaPoolToSpellFlatPct?: number;
  readonly shapeshiftStanceCyclePct?: number;
  readonly dualAilmentReactionPct?: number;
  readonly clawBodyScale?: number;
  readonly clawBodyFlat?: Vec6;
  readonly flatMaxLife?: number;
  readonly flatMaxMana?: number;
  readonly incMaxManaPct?: number;
  readonly manaRegenPerSec?: number;
  readonly lifeRegenPerSec?: number;
  readonly flatArmor?: number;
  readonly resistances?: Vec6;
  readonly maxResBonus?: Vec6;
  readonly physDrPct?: number;
  readonly physVuln?: number;
  readonly dodgeChance?: number;
  readonly weaponParryChance?: number;
  readonly globalFcrPct?: number;
  readonly deploySpeedPct?: number;
  readonly constructCapBonus?: number;
  readonly commandPerm?: number;
  readonly manaShieldRatio?: number;
  readonly manaReservationEfficiency?: number;
  readonly allPrimarySkills?: number;
  readonly classPrimarySkills?: Partial<Record<ClassIdV4, number>>;
  readonly primarySlotSkills?: Partial<Record<PrimarySlotIdV4, number>>;
  readonly inheritanceSkillBonus?: number;
  readonly sourcePenetration?: Vec6;
  readonly sunderElement?: ElementV4;
  readonly stage2Conversions?: readonly Omit<ConversionEdgeSpecV4, 'stage'>[];
  readonly grantedSelfBurn?: boolean;
  readonly allyAuraAuthorized?: boolean;
  // === V4.6 Anti-DoT Defense & Tri-Mastery (`2C` / `5C` / `6C`) Fields ===
  readonly dotMitigationPct?: number;
  readonly dotDurationRedPct?: number;
  readonly poisonDurationRedPct?: number;
  readonly bleedDurationRedPct?: number;
  readonly burnDurationRedPct?: number;
  readonly frostbiteDurationRedPct?: number;
  readonly frostbiteSlowRedPct?: number;
  readonly frostbiteManaRedPct?: number;
  readonly curseResistPct?: number;
  readonly overcapRegenPer4Pts?: number;
  readonly chillImmune?: boolean;
  readonly maxBleedStacksDelta?: number;
  readonly burnArmorMeltMult?: number;
  readonly potionPoisonPenaltyMult?: number;
  readonly blockGrazeStatusMult?: number;
  readonly splashAndGrazeStatusMult?: number;
  readonly bleedActionAmpImmuneOnFade?: boolean;
  readonly extraWaveCleanseHeroAndMerc?: number;
  readonly onHitAutoCleanseDotChance?: number;
  readonly allyDefenseAuraAuthorized?: boolean;
  readonly cursePotencyPct?: number;
  readonly curseDurationPct?: number;
  readonly hexBossEffectivenessBonus?: number;
  readonly hexDualBrandWeave?: boolean;
  readonly hexTransferenceCdRedPct?: number;
  readonly hexTransferenceShieldMult?: number;
  readonly hexPerCurseAilmentIncPct?: number;
  readonly hexWeakenExtraEnemyDotRedPct?: number;
  readonly hexQCostRedPct?: number;
  readonly auraEffectPct?: number;
  readonly hymnTExtraManaRestorePct?: number;
  readonly hymnPerAuraFlatLightFire?: number;
  readonly shadowCloneDamageInc?: number;
  readonly fadeConversionAffixPct?: number;
  readonly fadePhysDrCapBonusPct?: number;
  readonly crimsonArteryAutoPoisonOnBleed?: boolean;
  readonly grantedTrigger?: {
    readonly effectId: string;
    readonly hook: 'on_effective_hit' | 'on_crit' | 'on_block' | 'on_shield_broken' | 'on_parry' | 'on_dodge' | 'on_kill' | 'on_ailment_catalysis';
    readonly hooks?: readonly ('on_effective_hit' | 'on_crit' | 'on_block' | 'on_shield_broken' | 'on_parry' | 'on_dodge' | 'on_kill' | 'on_ailment_catalysis')[];
    readonly allowedBases: readonly BaseKindV4[];
    readonly personalIcdFrames: number;
    readonly groupIcdId?: string;
    readonly groupIcdFrames?: number;
    readonly independentManaCost: number;
    readonly baseChance: number;
    readonly damageScalar: number;
    readonly element: ElementV4;
  };
}

export interface ItemBaseDefinitionV41 {
  readonly baseId: string;
  readonly prototypeId: string;
  readonly label: string;
  readonly tier: ItemTierV41;
  readonly allowedHeroSlots: readonly HeroEquipSlotV41[];
  readonly allowedMercSlots?: readonly MercEquipSlotV41[];
  readonly category: ItemBaseCategoryV41;
  readonly actionBaseKind: BaseKindV4 | 'armor';
  readonly socketHostContext: SocketHostContextV41;
  readonly twoHanded: boolean;
  readonly reqLevel: number;
  readonly reqStats: Partial<FourAttrMapV41>;
  readonly basePhys: number;
  readonly baseFrames: number;
  readonly baseArmor: number;
  readonly baseBlockChance: number;
  readonly maxSockets: number;
  readonly initialFpMin: number;
  readonly initialFpMax: number;
  readonly vendorBuyGold: number;
  readonly implicitPayload?: EquipmentStatPayloadV41;
  readonly isTestFixture?: boolean;
}

export type GemColorV41 = 'ruby' | 'sapphire' | 'topaz' | 'emerald' | 'amethyst' | 'bonestone';
export type GemGradeV41 = 1 | 2 | 3 | 4;
export type GemIdV41 = `gem_${GemColorV41}_g${GemGradeV41}`;

export const GEM_COLORS_V41: readonly GemColorV41[] = [
  'ruby', 'sapphire', 'topaz', 'emerald', 'amethyst', 'bonestone',
] as const;

export const GEM_GRADES_V41: readonly GemGradeV41[] = [1, 2, 3, 4] as const;

export const RUNE_IDS_V41 = [
  'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08',
  'R09', 'R10', 'R11', 'R12', 'R13', 'R14', 'R15', 'R16',
  'R17', 'R18', 'R19', 'R20', 'R21', 'R22', 'R23', 'R24',
] as const;

export type RuneIdV41 = (typeof RUNE_IDS_V41)[number];

export interface JewelInstanceV41 {
  readonly jewelUid: string;
  readonly label: string;
  readonly rarity: 'rare' | 'unique';
  readonly reqLevel: number;
  readonly uniqueJewelFamilyId?: string;
  readonly payload: EquipmentStatPayloadV41;
  readonly locked?: boolean;
  readonly isTestFixture?: boolean;
}

export type SocketSlotStateV41 =
  | { readonly kind: 'empty' }
  | { readonly kind: 'gem'; readonly gemId: GemIdV41 }
  | { readonly kind: 'rune'; readonly runeId: RuneIdV41 }
  | { readonly kind: 'jewel'; readonly jewel: JewelInstanceV41 };

export interface RolledAffixInstanceV41 {
  readonly affixId: string;
  readonly scope: AffixScopeV41;
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly reqLevel: number;
  readonly payload: EquipmentStatPayloadV41;
}

export interface EquipmentInstanceV41 {
  readonly itemUid: string;
  readonly baseId: string;
  readonly tier: ItemTierV41;
  readonly rarity: ItemRarityV41;
  readonly itemLevel: number;
  readonly maxSockets: number;
  readonly sockets: readonly SocketSlotStateV41[];
  readonly activeRunewordId: string | null;
  readonly runewordReqLevel?: number;
  readonly runewordPayload?: EquipmentStatPayloadV41;
  readonly remainingFp: number;
  readonly maxInitialFp: number;
  readonly corrupted: boolean;
  readonly corruptionPayload?: EquipmentStatPayloadV41;
  readonly isNaturalT0: boolean;
  readonly naturalT0AffixId: string | null;
  readonly locked: boolean;
  readonly affixes: readonly RolledAffixInstanceV41[];
  readonly totalGoldInvested: number;
  readonly totalDustInvested: number;
  readonly dropSalvageGold: number;
  readonly dropSalvageDust: number;
  readonly catalogRefId?: string;
  readonly setId?: string;
  readonly setPieceId?: string;
  readonly isTestFixture?: boolean;
}

export interface RelicInstanceV41 {
  readonly relicUid: string;
  readonly relicDefId: string;
  readonly relicFamilyId: string;
  readonly maxEquippedPerFamily: number;
  readonly label: string;
  readonly size: 1 | 2;
  readonly reqLevel: number;
  readonly isSunderRelic?: boolean;
  readonly payload: EquipmentStatPayloadV41;
  readonly isTestFixture?: boolean;
}

export interface RelicSatchelV41 {
  readonly capacity: 9;
  readonly unlockedCapacity: 3 | 6 | 9;
  readonly equippedRelics: readonly RelicInstanceV41[];
}

export interface EconomyWalletV41 {
  readonly gold: number;
  readonly arcaneDust: number;
  readonly forgeShards: number;
  readonly worldstoneEmbers: number;
  readonly miasmaEssence?: number;
  readonly stygianSigil?: number;
  readonly runes: Readonly<Record<string, number>>;
  readonly gems: Readonly<Record<string, number>>;
  readonly jewels: readonly JewelInstanceV41[];
  readonly relics?: readonly RelicInstanceV41[];
}

export interface HeroMetaV41 {
  readonly heroName: string;
  readonly createdLogicalMs: number;
  readonly starterProvisionClaimed: boolean;
}

export interface ProgressionLedgerV41 {
  readonly nightmareCleared: boolean;
  readonly hellCleared: boolean;
  readonly tormentCleared: boolean;
}

export interface GrailDomainLedgerV41 {
  readonly domain: SaveDomainV4;
  readonly discoveredCatalogIds: readonly string[];
  readonly discoveredNaturalT0Count: number;
}

export interface LootPityProgressV41 {
  readonly normalUniqueMissCount: number;
  readonly highRuneMissCount: number;
  readonly miMissCounts?: Readonly<Record<string, number>>;
  readonly collectedSunderElements?: readonly ElementV4[];
}

export interface SimRuntimeStateV41 {
  readonly schemaVersion: '4.1.0';
  readonly frame: number;
  readonly rng: RngFourStreamsStateV4;
  readonly life: number;
  readonly maxLife: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly reservedMana: number;
  readonly shield: number;
  readonly selfBurnState: SelfBurnHysteresisStateV4;
  readonly skillCooldownEndFrames: Readonly<Record<string, number>>;
  readonly triggerIcdEndFrames: Readonly<Record<string, number>>;
  readonly triggerWindowFrames: readonly number[];
  readonly potionCooldownEndFrames: Readonly<Record<string, number>>;
  readonly downedEntityReviveEndFrames: Readonly<Record<string, number>>;
}

export interface ChronicleSaveEnvelopeV41 {
  readonly magic: 'PD_CHRONICLE_V41';
  readonly schemaVersion: '4.1.0';
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly rev: number;
  readonly difficulty: DifficultyTierV4;
  readonly inExpedition: boolean;
  readonly heroMeta: HeroMetaV41;
  readonly build: CharacterBuildSpecV4;
  readonly runtime: SimRuntimeStateV41;
  readonly wallet: EconomyWalletV41;
  readonly inventory: readonly EquipmentInstanceV41[];
  readonly stash?: readonly EquipmentInstanceV41[];
  readonly vaultSha256?: string;
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly progression: ProgressionLedgerV41;
  readonly grail: GrailDomainLedgerV41;
  readonly lootProgress: LootPityProgressV41;
  readonly itemSequence: number;
  readonly equipmentCooldownEndFrames: Readonly<Record<string, number>>;
  readonly expertPermadeathFrozen: boolean;
  readonly claimWatermark: number;
  readonly offlinePlan?: Readonly<{
    firstClaimId: number; seconds: number; batches: number; done: number; areaLevel: number; frames: number;
    pace?: Readonly<{ ticks: number; carry: number; xp: number; boss: boolean; players: number; sampled: boolean }>;
    elapsed?: number; waves?: number;
    snapshotV42?: import('./offlineV42.js').OfflineSnapshotV42;
    claimDropsV47?: Readonly<{ count: number; waves: number; includesFinalWave: boolean }>;
  }>;
  readonly payloadSha256: string;
}
