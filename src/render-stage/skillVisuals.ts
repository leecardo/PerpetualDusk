import type { PrimarySlotIdV4 } from '../core-sim/v4/contracts/index.js';

const classes: Record<string, string> = {
  storm_sorcery: '1', necrotic_artifice: '2', horadric_arcanist: '3', zealot_penitent: '4',
  holy_crusader: '5', shadow_assassin: '6', valkyrie_ranger: '7', primal_druid: '8',
};

type Placement = 'self' | 'target' | 'shot' | 'melee' | 'ground';
export type SkillVisualSpec = { key: string; placement: Placement; icon?: string };
const fx = (key: string, placement: Placement, icon?: string): SkillVisualSpec => ({ key: `vfx_${key}`, placement, icon });
const self = (key: string) => fx(key, 'self');
const shot = (key: string) => fx(key, 'shot');
const hit = (key: string) => fx(key, 'target');
const melee = (key: string) => fx(key, 'melee');
const ground = (key: string) => fx(key, 'ground');

const skills: Record<string, Record<PrimarySlotIdV4, SkillVisualSpec>> = {
  '1A': { T: hit('static_storm_shield'), P: shot('lightning_arc'), Q: hit('lightning_arc'), U: self('arcane_mana_shield') },
  '1B': { T: self('frostfire_helix'), P: shot('frozen_orb'), Q: shot('meteor_fireball'), U: self('frostfire_helix') },
  '2A': { T: self('bone_mend_command'), P: shot('bone_spear'), Q: fx('bone_mend_command', 'self', 'unit:sum_bone_guard'), U: self('bone_armor_ward') },
  '2B': { T: fx('necrotic_curse', 'ground', 'unit:sum_corpse_pile'), P: shot('plague_seed'), Q: hit('poison_corpse_blast'), U: self('poison_corpse_blast') },
  '2C': { T: hit('necrotic_curse'), P: hit('necrotic_curse'), Q: hit('hex_doom_collapse'), U: ground('necrotic_curse') },
  '3A': { T: self('starlight_beam'), P: shot('starlight_beam'), Q: hit('astral_orbit'), U: self('astral_orbit') },
  '3B': { T: ground('arcane_singularity'), P: shot('starlight_beam'), Q: hit('arcane_singularity'), U: self('entropy_rift_shield') },
  '4A': { T: self('parry_counter_flash'), P: melee('twin_blade_flurry'), Q: melee('whirlwind_warcry'), U: self('battle_warcry') },
  '4B': { T: melee('blood_nova'), P: melee('crimson_cleave'), Q: melee('bleed_rend'), U: self('blood_nova') },
  '4C': { T: melee('colossus_slam'), P: melee('crimson_cleave'), Q: melee('colossus_slam'), U: self('battle_warcry') },
  '5A': { T: ground('holy_consecration'), P: shot('blessed_hammer'), Q: hit('blessed_hammer'), U: self('holy_consecration') },
  '5B': { T: self('shield_bash'), P: melee('shield_bash'), Q: melee('holy_zeal_slash'), U: self('thorn_aegis_halo') },
  '5C': { T: self('holy_consecration'), P: shot('holy_bolt_lance'), Q: ground('holy_consecration'), U: self('holy_hymn_rings') },
  '6A': { T: hit('hunters_mark_reticle'), P: fx('sentry_overload_beam', 'ground', 'unit:sum_sentry_turret'), Q: hit('sentry_overload_beam'), U: self('fuse_lightning_net') },
  '6B': { T: self('shadow_step_veil'), P: melee('phoenix_dragon_claw'), Q: melee('dragon_kick'), U: self('tri_element_qi') },
  '6C': { T: self('shadow_step_veil'), P: melee('shadow_deathmark_slash'), Q: melee('shadow_deathmark_slash'), U: self('shadow_step_veil') },
  '7A': { T: hit('hunters_mark_reticle'), P: shot('piercing_snipe_arrow'), Q: shot('golden_arrow_volley'), U: self('ranger_wind_crest') },
  '7B': { T: hit('hunters_mark_reticle'), P: shot('splitting_knives'), Q: shot('splitting_knives'), U: self('ranger_wind_crest') },
  '8A': { T: ground('storm_eye_sigil'), P: ground('primal_tornado'), Q: ground('volcano_fissure'), U: self('hurricane_ward') },
  '8B': { T: self('pack_howl'), P: melee('feral_claw_rend'), Q: melee('feral_claw_rend'), U: fx('pack_howl', 'self', 'unit:druid_werewolf') },
  '8C': { T: self('nature_revive'), P: hit('hunters_mark_reticle'), Q: hit('pack_howl'), U: self('pack_howl') },
};

const left: Record<string, Partial<Record<PrimarySlotIdV4, SkillVisualSpec>>> = {
  '2B': { P: shot('plague_seed'), Q: hit('plague_catalysis'), U: ground('plague_mist') },
};

const right: Record<string, Partial<Record<PrimarySlotIdV4, SkillVisualSpec>>> = {
  '2A': { Q: fx('bone_mend_command', 'self', 'unit:sum_bone_colossus') },
  '2B': { P: shot('poison_corpse_blast'), Q: hit('poison_corpse_blast'), U: self('poison_corpse_blast') },
  '3A': { Q: hit('solar_supernova') },
  '3B': { P: shot('solar_supernova'), Q: hit('solar_supernova') },
  '5B': { Q: melee('thorn_aegis_halo') },
  '6A': { P: fx('fire_blast_trap', 'ground', 'unit:sum_fire_mine'), Q: ground('fire_blast_trap') },
  '7A': { Q: shot('piercing_snipe_arrow') },
  '7B': { P: shot('boomerang_axe'), Q: shot('boomerang_axe') },
  '8B': { T: self('battle_warcry'), P: melee('bear_quake_paw'), Q: melee('bear_quake_paw'), U: fx('battle_warcry', 'self', 'unit:druid_werebear') },
  '8C': { U: self('nature_revive') },
};

export const inheritedTactics: Readonly<Record<string, SkillVisualSpec>> = {
  '5b_inh_shield_art': melee('shield_bash'), '6b_inh_boot_art': melee('dragon_kick'),
  '7a_inh_skirmish_step': self('shadow_step_veil'), '7b_inh_throw_skill': shot('splitting_knives'),
  '1b_inh_bipolar': self('frostfire_helix'), '2b_inh_toxin_extract': hit('plague_catalysis'),
  '2c_inh_hex_transfer': hit('necrotic_curse'), '3b_inh_gravity': ground('arcane_singularity'),
  '5c_inh_sanctuary_vow': self('holy_consecration'),
};

export function skillVisual(
  mastery: string,
  doctrine: string,
  slot: PrimarySlotIdV4,
  branch = 'none',
  element?: string,
  points?: { P: number; Q: number },
): SkillVisualSpec {
  const id = classes[mastery] + doctrine;
  if (id === '1B' && (slot === 'P' || slot === 'Q')) {
    const cold = branch === 'R' && points ? points.P > points.Q + 2 : slot === 'P';
    return skills[id][(element ? element === 'cold' : cold) ? 'P' : 'Q'];
  }
  if (id === '7B' && element === 'light' && (slot === 'P' || slot === 'Q')) return shot('lightning_javelin');
  if (branch === 'L' && left[id]?.[slot]) return left[id]![slot]!;
  if (branch === 'R' && right[id]?.[slot]) return right[id]![slot]!;
  return skills[id]?.[slot] || skills['1A'].P;
}
