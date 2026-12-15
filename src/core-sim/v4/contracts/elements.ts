/**
 * PerpetualDusk V4 · 5 Isolated Action Bases, 6-Element Vector Space & Conversion Specs
 */

export const V4_BASE_KINDS = ['W', 'S', 'B', 'K', 'C'] as const;
export type BaseKindV4 = (typeof V4_BASE_KINDS)[number];

export const V4_ELEMENTS = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as const;
export type ElementV4 = (typeof V4_ELEMENTS)[number];

export const ELEMENT_INDEX_V4: Readonly<Record<ElementV4, 0 | 1 | 2 | 3 | 4 | 5>> = Object.freeze({
  phys: 0,
  fire: 1,
  cold: 2,
  light: 3,
  poison: 4,
  magic: 5,
});

export type Vec6 = readonly [number, number, number, number, number, number];

export const ZERO_VEC6: Vec6 = Object.freeze([0, 0, 0, 0, 0, 0]) as Vec6;

export type ConversionStageV4 = 1 | 2 | 3;

export interface ConversionEdgeSpecV4 {
  readonly sourceId: string;
  readonly stage: ConversionStageV4;
  readonly from: ElementV4;
  readonly to: ElementV4;
  readonly ratio: number;
}

export type PermanentInputStatV4 =
  | 'perm_str'
  | 'perm_dex'
  | 'perm_vit'
  | 'perm_ene'
  | 'perm_max_life'
  | 'perm_max_mana'
  | 'perm_armor'
  | 'perm_command'
  | 'perm_fcr'
  | 'perm_ias'
  | 'perm_deploy_speed'
  | 'perm_pierce_count'
  | 'perm_aura_invest'
  | 'perm_weapon_mass'
  | 'perm_regen_invest';

export type TransmutedOutputStatV4 =
  | 'flat_atk_light'
  | 'flat_atk_fire_cold'
  | 'proc_chance_elem'
  | 'unit_ias_quality'
  | 'unit_life_survive'
  | 'poison_quality'
  | 'cd_recovery'
  | 'orbit_quality'
  | 'post_pay_shield_quality'
  | 'singularity_quality'
  | 'flat_melee_phys'
  | 'flat_atk_phys'
  | 'pressure_mitigation'
  | 'slam_quality'
  | 'shockwave_quality'
  | 'flat_spell_magic'
  | 'thorns_base'
  | 'flat_shield_atk'
  | 'proc_chance_construct'
  | 'charge_retain_rate'
  | 'martial_quality'
  | 'limited_chain_bonus'
  | 'precision_atk_quality'
  | 'split_child_quality'
  | 'field_period_speed'
  | 'disaster_quality'
  | 'pack_assist_quality';

export interface TransmutationChannelSpecV4 {
  readonly channelId: string;
  readonly label: string;
  readonly kind: 'attribute_transmute' | 'stage3_conversion';
  /** For attribute_transmute: single-hop DAG node inputStat -> outputStat */
  readonly inputStat?: string;
  readonly outputStat?: string;
  readonly xMin?: number;
  readonly xMax?: number;
  readonly slopePerPoint?: number;
  /** For stage3_conversion: explicit Stage-3 unamplified base conversion */
  readonly fromElement?: ElementV4;
  readonly toElement?: ElementV4;
  readonly maxConversionAt15?: number;
}
