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
  | 'perm_regen_invest'
  | 'perm_reserve_invest'
  | 'perm_evasion_invest';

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
  | 'pack_assist_quality'
  | 'hex_pen_quality'
  | 'dot_pressure_mitigation'
  | 'flat_holy_elem'
  | 'fade_dot_and_phys_mit'
  | 'dual_ailment_quality';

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
  /** For stage3_conversion: multi-source & single/dual-target Stage-3 conversion */
  readonly fromElements?: readonly ElementV4[];
  readonly toElements?: readonly ElementV4[];
  readonly maxConversionAt15?: number;
}

export function expandStage3ChannelEdgesV43(
  ch: TransmutationChannelSpecV4,
  points: number,
): ConversionEdgeSpecV4[] {
  if (ch.kind !== 'stage3_conversion' || !ch.fromElements?.length || !ch.toElements?.length) return [];
  const clampedPts = Math.min(15, Math.max(0, Math.floor(points)));
  if (clampedPts <= 0) return [];
  const totalRatio = ((ch.maxConversionAt15 ?? 0.6) * clampedPts) / 15;
  const edges: ConversionEdgeSpecV4[] = [];
  for (const src of ch.fromElements) {
    const validTargets = ch.toElements.filter((dst) => dst !== src);
    if (validTargets.length === 0) continue;
    const eachRatio = totalRatio / validTargets.length;
    for (const dst of validTargets) {
      edges.push({ sourceId: ch.channelId, stage: 3, from: src, to: dst, ratio: eachRatio });
    }
  }
  return edges;
}
