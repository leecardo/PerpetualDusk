/**
 * PerpetualDusk V4.1 · Full 5-Carrier Stat Projection, Soft-Skill & 6-Element Pierce Overlay,
 * and Live Combat Offense/Defense Bridge (Pure Zero-DOM).
 * Eliminates the 60% bridge drop between `CompiledLoadoutSnapshotV41` and `heroSt` / live combat.
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type ActionComponentSpecV4,
  type PrimarySlotIdV4,
} from '../contracts/index.js';
import {
  getThreePieceSetByIdV41,
  type CompiledLoadoutSnapshotV41,
  type V41SessionState,
} from '../itemization/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { resolveThreeStageConversionV4 } from '../compiler/conversionStages.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { effectiveMonsterResistanceV4 } from '../math/defenseMitigation.js';
import type { HotbarSkillSlotKey } from './shellClassCombatLoopsV4.js';
import { createRngStreamsV4, drawCombatUint32V4 } from '../foundation/rng.js';
import type { RngFourStreamsStateV4 } from '../contracts/index.js';
import { computeSyncedV4BuildFromHostSlotV4 } from './v41BuildSyncHelperV4.js';

type MutableVec6 = [number, number, number, number, number, number];

export const HOTBAR_TO_V4_SLOT: Readonly<Record<HotbarSkillSlotKey, PrimarySlotIdV4>> = Object.freeze({
  curse_lr: 'T',
  static_field: 'P',
  chain_light: 'Q',
  light_bolt: 'U',
});

function sumVecSlice(v: readonly number[] | undefined, fromIdx = 0, toIdx = 5): number {
  if (!v) return 0;
  let total = 0;
  for (let i = fromIdx; i <= toIdx; i++) total += v[i] ?? 0;
  return total;
}

function resolveEffectiveLocalIasV41(snap: CompiledLoadoutSnapshotV41, masteryId: string): number {
  if (masteryId === '5B' || masteryId === '8B') return 0;
  const mhIas = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localIasPct : 0;
  const ohIas = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier.localIasPct : 0;
  const bootIas = snap.bootCarrier?.localBootIasPct ?? 0;
  if (masteryId === '6B') {
    const clawIas = ohIas > 0 ? (mhIas + ohIas) * 0.5 : mhIas;
    return Math.max(clawIas, bootIas) + Math.min(clawIas, bootIas) * 0.5;
  }
  return ohIas > 0 ? (mhIas + ohIas) * 0.5 : mhIas;
}

function resolveEffectiveLocalEdV41(snap: CompiledLoadoutSnapshotV41, masteryId: string): number {
  if (masteryId === '5B') {
    return snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.localEd : 0;
  }
  if (masteryId === '8B') return snap.clawBodyScale;
  if (masteryId === '6B') {
    const wepEd = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localEd : 0;
    const bootEd = snap.bootCarrier?.localBootEd ?? 0;
    return Math.max(wepEd, bootEd);
  }
  const mhEd = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localEd : 0;
  const ohEd = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier.localEd : 0;
  return ohEd > 0 ? (mhEd + ohEd) * 0.5 : mhEd;
}

interface ProjectedHeroStats extends Record<string, unknown> {
  max_fire_resist_cap?: number;
  max_cold_resist_cap?: number;
  max_lightning_resist_cap?: number;
  max_poison_resist_cap?: number;
  max_magic_resist_cap?: number;
  all_skills?: number;
  pierce_by_elem?: Record<string, number>;
  inc_dmg_by_elem?: Record<string, number>;
  totalDefense?: number;
  v41_weapon_parry_pct?: number;
}
function projectAttributesAndResistancesV41(
  st: ProjectedHeroStats,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const alloc = sess.build.allocatedAttributes;
  const perm = snap.heroWear.finalPermStats;
  const gearStr = Math.max(0, perm.str - (10 + alloc.str));
  const gearDex = Math.max(0, perm.dex - (10 + alloc.dex));
  const gearVit = Math.max(0, perm.vit - (10 + alloc.vit));
  const gearEne = Math.max(0, perm.ene - (10 + alloc.ene));

  // V4.1 permanent stats (base 10 + allocated + active gear/relics) are the single source of truth.
  st.v41_attr_base = 10;
  st.v41_alloc_attrs = { ...alloc };
  st.v41_gear_attrs = { str: gearStr, dex: gearDex, vit: gearVit, ene: gearEne };
  st.total_strength = perm.str;
  st.total_dexterity = perm.dex;
  st.total_vitality = perm.vit;
  st.total_energy = perm.ene;
  // Legacy threshold rewards are not part of the V4.1 battle kernel.
  st.monarch_156_unlocked = false;
  st.dex_136_unlocked = false;
  st.ene_120_unlocked = false;

  const diffPen =
    sess.difficulty === 'torment' ? -120 :
    sess.difficulty === 'hell' ? -100 :
    sess.difficulty === 'nightmare' ? -40 : 0;

  const caps = snap.maxResCaps;
  st.max_fire_resist_cap = Math.round(caps[1]);
  st.max_cold_resist_cap = Math.round(caps[2]);
  st.max_lightning_resist_cap = Math.round(caps[3]);
  st.max_poison_resist_cap = Math.round(caps[4]);
  st.max_magic_resist_cap = Math.round(caps[5]);
  st.max_resist_cap = Math.max(caps[1], caps[2], caps[3], caps[4]);

  const uncapF = Math.round(snap.uncappedResistances[1] + diffPen);
  const uncapC = Math.round(snap.uncappedResistances[2] + diffPen);
  const uncapL = Math.round(snap.uncappedResistances[3] + diffPen);
  const uncapP = Math.round(snap.uncappedResistances[4] + diffPen);
  const uncapM = Math.round(snap.uncappedResistances[5] + diffPen);

  st.uncapped_fire_resist = uncapF;
  st.uncapped_cold_resist = uncapC;
  st.uncapped_lightning_resist = uncapL;
  st.uncapped_poison_resist = uncapP;
  st.fire_resist = Math.max(-100, Math.min(st.max_fire_resist_cap, uncapF));
  st.cold_resist = Math.max(-100, Math.min(st.max_cold_resist_cap, uncapC));
  st.lightning_resist = Math.max(-100, Math.min(st.max_lightning_resist_cap, uncapL));
  st.poison_resist = Math.max(-100, Math.min(st.max_poison_resist_cap, uncapP));
  st.magic_resist = Math.max(-100, Math.min(st.max_magic_resist_cap, uncapM));
  st.v41Res = [snap.effectiveResistances[0], st.fire_resist, st.cold_resist, st.lightning_resist, st.poison_resist, st.magic_resist];
}

function projectCarriersSkillsAndPierceV41(
  st: ProjectedHeroStats,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const mCode = sess.build.primaryMasteryId;
  const lvl = Math.max(1, sess.build.level);
  const classBonus = snap.softSkills.classSkills?.[sess.build.primaryClassId] ?? 0;
  const secClassBonus =
    sess.build.secondary.kind === 'dual_class'
      ? Math.floor((snap.softSkills.classSkills?.[sess.build.secondary.secondaryClassId] ?? 0) * 0.65)
      : 0;
  const slotSoft = {
    T: snap.softSkills.primarySlotSoft?.T ?? 0,
    P: snap.softSkills.primarySlotSoft?.P ?? 0,
    Q: snap.softSkills.primarySlotSoft?.Q ?? 0,
    U: snap.softSkills.primarySlotSoft?.U ?? 0,
  };

  st.v41_active_mastery_id = mCode;
  st.all_skills = snap.softSkills.allSkills ?? 0;
  st.v41_class_skill_bonus = classBonus;
  st.v41_slot_soft = slotSoft;
  st.v41_inheritance_soft = (snap.softSkills.inheritanceSpecificSoft ?? 0) + secClassBonus;
  st.effective_skill_bonus = st.all_skills + classBonus;

  const prevPierce = st.pierce_by_elem ?? { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
  st.pierce_by_elem = {
    phys: Math.round((prevPierce.phys || 0) + snap.sourcePenetration[0]),
    fire: Math.round((prevPierce.fire || 0) + snap.sourcePenetration[1]),
    cold: Math.round((prevPierce.cold || 0) + snap.sourcePenetration[2]),
    light: Math.round((prevPierce.light || 0) + snap.sourcePenetration[3]),
    poison: Math.round((prevPierce.poison || 0) + snap.sourcePenetration[4]),
    magic: Math.round((prevPierce.magic || 0) + snap.sourcePenetration[5]),
  };
  const prevInc = st.inc_dmg_by_elem ?? { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
  st.inc_dmg_by_elem = {
    phys: Math.round((prevInc.phys || 0) + snap.globalIncByElement[0] * 100),
    fire: Math.round((prevInc.fire || 0) + snap.globalIncByElement[1] * 100),
    cold: Math.round((prevInc.cold || 0) + snap.globalIncByElement[2] * 100),
    light: Math.round((prevInc.light || 0) + snap.globalIncByElement[3] * 100),
    poison: Math.round((prevInc.poison || 0) + snap.globalIncByElement[4] * 100),
    magic: Math.round((prevInc.magic || 0) + snap.globalIncByElement[5] * 100),
  };

  const priEl = String(st.primaryDamageElem || 'light');
  const isTri = priEl === 'fire' || priEl === 'cold' || priEl === 'light';
  const priPierce = (st.pierce_by_elem[priEl] ?? 0) + (isTri ? Number(st.pierce_all_elem || 0) : 0);
  st.enemy_light_res_pierce = Math.max(0, Math.min(95, Math.round(priPierce)));
  st._syncedMainPierce = st.enemy_light_res_pierce;

  const spellElemIncPct = Math.round(
    Math.max(
      snap.globalIncByElement[1], snap.globalIncByElement[2],
      snap.globalIncByElement[3], snap.globalIncByElement[4], snap.globalIncByElement[5],
    ) * 100,
  );
  st.v41_spell_elem_inc_pct = spellElemIncPct;
  st.inc_dmg_all_v2 = Math.round(Number(st.inc_dmg_all_v2 || 0) + spellElemIncPct);
  st.enhanced_damage_pct = Math.round(
    Number(st.enhanced_damage_pct || 0) +
    snap.globalIncByElement[0] * 100 +
    resolveEffectiveLocalEdV41(snap, mCode) * 100,
  );

  st.v41WeaponPhys = Math.round(snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.effectivePhys : 0);
  st.v41WeaponElemFlatSum = Math.round(snap.mainHandCarrier?.actionBaseKind === 'W' ? sumVecSlice(snap.mainHandCarrier.localFlat, 1, 5) : 0);
  st.v41OffWeaponPhys = Math.round(snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier.effectivePhys : 0);
  st.v41OffWeaponElemFlatSum = Math.round(snap.offHandCarrier?.actionBaseKind === 'W' ? sumVecSlice(snap.offHandCarrier.localFlat, 1, 5) : 0);
  st.v41ShieldSmitePhys = Math.round(snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.effectivePhys : 0);
  st.v41ShieldSmiteElemFlatSum = Math.round(snap.offHandCarrier?.actionBaseKind === 'B' ? sumVecSlice(snap.offHandCarrier.localFlat, 1, 5) : 0);
  st.v41BootKickPhys = Math.round(snap.bootCarrier?.effectiveKickPhys ?? 0);
  st.v41BootKickElemFlatSum = Math.round(sumVecSlice(snap.bootCarrier?.localBootFlat, 1, 5));
  st.v41BootLocalIasPct = Math.round(snap.bootCarrier?.localBootIasPct ?? 0);
  st.v41ClawBodyPhys = Math.round((20 + 4.2 * (lvl - 1)) * (1 + snap.clawBodyScale) + snap.clawBodyFlat[0]);
  st.v41ClawBodyElemFlatSum = Math.round(sumVecSlice(snap.clawBodyFlat, 1, 5));
  st.v41ClawBodyScalePct = Math.round(snap.clawBodyScale * 100);
  st.v41SpellBaseScalar = Math.round(24 + 4.5 * (lvl - 1));
  st.v41SpellAddedFlat = snap.spellAddedFlat;
  st.v41SpellAddedFlatSum = Math.round(sumVecSlice(snap.spellAddedFlat, 0, 5));
  st.v41_sunder_mask = snap.sunderAuthorizedMask;
  const sunderCn = { phys: '物', fire: '火', cold: '冰', light: '电', poison: '毒', magic: '魔' } as const;
  st.sunderBadgeTag = snap.sunderElements.length > 0
    ? `破${snap.sunderElements.map((el) => sunderCn[el]).join('/')}免契石`
    : '未装破免契石';
  st.v41_stage2_conversions = snap.stage2Conversions;
}

export function applyV41FullOverlayToHeroStatsV4(
  st: ProjectedHeroStats,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const mCode = sess.build.primaryMasteryId;
  st.maxHp = Math.max(60, Math.round(snap.maxLife));
  st.maxMana = Math.max(30, Math.round(snap.maxMana));
  st.max_life = st.maxHp;
  st.max_mana = st.maxMana;
  st.v41_life_regen_per_sec = Number(snap.lifeRegenPerSec.toFixed(2));
  st.v41_mana_regen_per_sec = Number(snap.manaRegenPerSec.toFixed(2));
  st.totalDefense = Math.max(0, Math.round(snap.liveArmor));
  st.v41Effects = snap.combatEffects;
  st.v41PhysVuln = snap.physVuln;
  st.v41PhysDr = snap.physDrPct;
  st.total_defense = Math.max(Number(st.total_defense || 0), st.totalDefense);
  st.flat_defense = st.totalDefense;

  projectAttributesAndResistancesV41(st, sess, snap);
  projectCarriersSkillsAndPierceV41(st, sess, snap);

  st.faster_cast_rate = Math.round(Number(st.faster_cast_rate || 0) + snap.globalFcrPct);
  st.increased_attack_speed = Math.round(
    Number(st.increased_attack_speed || 0) + snap.globalIasPct + resolveEffectiveLocalIasV41(snap, mCode),
  );
  st.faster_run_walk = Math.round(Number(st.faster_run_walk || 0) + snap.moveSpeedPct);
  st.faster_hit_recovery = Math.round(Number(st.faster_hit_recovery || 0) + snap.globalFhrPct);
  st.v41_move_speed_pct = Math.round(snap.moveSpeedPct);
  st.v41_life_on_hit = Math.round(snap.lifeOnHit);
  st.life_leech_pct = Number((Number(st.life_leech_pct || 0) + snap.lifeLeechPct).toFixed(2));
  st.mana_leech_pct = Number((Number(st.mana_leech_pct || 0) + snap.manaLeechPct).toFixed(2));
  st.damage_reduced_pct = Math.max(-50, Math.min(50, Math.round((snap.physDrPct - snap.physVuln) * 100)));
  st.v41_phys_vuln_pct = Math.round(snap.physVuln * 100);

  const hasBlockShield = snap.offHandCarrier?.actionBaseKind === 'B';
  const shieldBlk = hasBlockShield ? snap.offHandCarrier!.blockChance : 0;
  st.v41_has_block_shield = hasBlockShield;
  st.shield_block_pct = hasBlockShield ? Math.round(shieldBlk * 100) : 0;
  st.v41_weapon_parry_pct = Math.round(snap.weaponParryChance * 100);
  if (st.v41_weapon_parry_pct > 0) {
    st.weapon_block_pct = Math.max(Number(st.weapon_block_pct || 0), st.v41_weapon_parry_pct);
  }
  const dodgePct = Math.round(snap.dodgeChance * 100);
  st.v41_dodge_pct = dodgePct;
  st.dodge_pct = Math.min(60, Math.max(Number(st.dodge_pct || 0), dodgePct));
  if (!hasBlockShield) st.dex_dodge_pct = Math.max(Number(st.dex_dodge_pct || 0), dodgePct);
  const combinedAvoid = 1 - (1 - snap.dodgeChance) * (1 - snap.weaponParryChance) * (1 - shieldBlk);
  st.est_evade_pct = Math.max(5, Math.min(75, Math.round(combinedAvoid * 100)));

  st.v41_mana_shield_ratio = snap.manaShieldRatio;
  st.meditation_es_ratio = Math.min(0.75, Math.max(Number(st.meditation_es_ratio || 0), snap.manaShieldRatio));
  st.v41_mana_resv_eff_pct = Math.round(snap.manaReservationEfficiency * 100);
  st.v41_command_perm = Math.round(snap.commandPerm);
  st.v41_summon_cap = snap.summonCap;
  st.v41_construct_cap = snap.constructCap;
  st.v41_deploy_speed_pct = Math.round(snap.deploySpeedPct);
  st.v41_summon_dmg_inc_pct = Math.round(snap.summonDamageInc * 100);
  st.v41_summon_ias_pct = Math.round(snap.summonIasPct);
  st.v41_summon_life_inc_pct = Math.round(snap.summonLifeInc * 100);
  st.summon_pack_power_pct = Math.round(
    Number(st.summon_pack_power_pct || 0) + snap.commandPerm * 0.65 + Math.max(0, snap.summonCap - 4) * 9 +
    snap.summonDamageInc * 100 + snap.summonIasPct * 0.8 + snap.summonLifeInc * 35,
  );

  const mhCrit = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localCritChance : 0;
  const ohCrit = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier.localCritChance * 0.5 : 0;
  st.crit_deadly_pct = Math.min(95, Math.round(Number(st.crit_deadly_pct || 8) + (mhCrit + ohCrit + snap.globalCritChance) * 100));
  st.v41_crit_multi_bonus_pct = Math.round(snap.globalCritMultiBonus * 100);
  st.magic_find = Math.round(50 + snap.magicFindPct);
  st.v41DisabledSlotCount = snap.heroWear.disabledSlots.length;

  const setTags: string[] = [];
  for (const [sid, cnt] of Object.entries(snap.activeSetCounts)) {
    if (cnt >= 2) {
      const def = getThreePieceSetByIdV41(sid);
      setTags.push(`${def?.setLabel ?? sid}(${cnt}/3)`);
      if (cnt >= 3) st.hasFullSetAura = true;
    }
  }
  st.activeSetSummary = setTags.join(' + ');
}

function buildIsolatedCarrierVectorV41(
  snap: CompiledLoadoutSnapshotV41,
  { baseKind, nativeElement }: ActionComponentSpecV4,
  lvl: number,
): MutableVec6 {
  if (baseKind === 'B') {
    const sh = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : null;
    const armorBonus = Math.min(180, Math.sqrt(Math.max(0, snap.liveArmor)) * 2.1);
    const phys = (sh ? sh.effectivePhys : 10 + lvl * 1.6) + armorBonus;
    const f = sh?.localFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'K') {
    const bt = snap.bootCarrier;
    const phys = bt ? bt.effectiveKickPhys : 12 + lvl * 2.0;
    const f = bt?.localBootFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'C') {
    const phys = (20 + 4.2 * (lvl - 1)) * (1 + snap.clawBodyScale) + snap.clawBodyFlat[0];
    const f = snap.clawBodyFlat;
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'S') {
    const out: MutableVec6 = [0, 0, 0, 0, 0, 0];
    out[ELEMENT_INDEX_V4[nativeElement]] = 24 + 4.5 * (lvl - 1);
    return out;
  }
  const mh = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier : null;
  const oh = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier : null;
  const mhVec: MutableVec6 = mh
    ? [mh.effectivePhys, mh.localFlat[1], mh.localFlat[2], mh.localFlat[3], mh.localFlat[4], mh.localFlat[5]]
    : [8 + lvl * 2.2, 0, 0, 0, 0, 0];
  if (!oh) return mhVec;
  const ohVec: MutableVec6 = [
    oh.effectivePhys, oh.localFlat[1], oh.localFlat[2], oh.localFlat[3], oh.localFlat[4], oh.localFlat[5],
  ];
  return [0, 1, 2, 3, 4, 5].map((i) => (mhVec[i] + ohVec[i]) * 0.58) as MutableVec6;
}


export function computeV41AwareHeroSkillHitV4(params: {
  readonly sess: V41SessionState;
  readonly snap: CompiledLoadoutSnapshotV41;
  readonly sl: any;
  readonly heroSt: Record<string, unknown>;
  readonly kit: any;
  readonly skKey: HotbarSkillSlotKey;
  readonly targetEnemy: any;
  readonly isAoe: boolean;
  readonly rngState?: { rng: RngFourStreamsStateV4 };
}): number {
  const { sess, snap, sl, heroSt, skKey, targetEnemy, isAoe } = params;
  const syncedBuild = sl ? computeSyncedV4BuildFromHostSlotV4(sl, sess.build).nextBuild : sess.build;
  const lvl = Math.max(1, syncedBuild.level);
  const slot = HOTBAR_TO_V4_SLOT[skKey] ?? 'Q';
  const mCode = syncedBuild.primaryMasteryId;
  const pools = evaluateSkillPoolsV4(syncedBuild, snap.softSkills);
  if (!pools.slotUnlocked[slot]) return 0;
  const slotMult = pools.slotGrowthMultipliers[slot];

  const plan = compileBuildV4({ build: syncedBuild, loadout: snap.compilerLoadout, softSkills: snap.softSkills,
    stage1And2Conversions: snap.stage2Conversions, commandPerm: snap.commandPerm, hasCompanionOrMercenaryConfigured: true });
  const components = plan.resolvedSlots?.[slot].skill.components;
  if (!components?.length || components.some(c => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, snap.compilerLoadout))) return 0;
  const convertedVec: MutableVec6 = [0, 0, 0, 0, 0, 0];
  for (const component of components) {
    const base = buildIsolatedCarrierVectorV41(snap, component, lvl);
    for (let i = 0; i < 6; i++) {
      const flat = component.baseKind === 'S' ? snap.spellAddedFlat[i] * component.effectiveness : 0;
      base[i] = (base[i] * component.routeMultiplier * slotMult + flat) * component.segmentWeight;
    }
    const { bPrime } = resolveThreeStageConversionV4(base, plan.conversionEdges);
    for (let i = 0; i < 6; i++) convertedVec[i] += bPrime[i];
  }

  const attrBase = Number(heroSt.v41_attr_base ?? 25);
  const attrPhysPct = Math.max(0, Number(heroSt.total_strength || attrBase) - attrBase) * 0.009 +
    (mCode.startsWith('7') ? Math.max(0, Number(heroSt.total_dexterity || attrBase) - attrBase) * 0.01 : 0);
  const attrCasterPct = Math.max(0, Number(heroSt.v2_caster_ene_inc_pct || 0)) / 100;
  const pierceMap = heroSt.pierce_by_elem ?? { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  const triAll = Number(heroSt.pierce_all_elem || 0);
  const debuffStrip =
    ((targetEnemy?.lowerResistTicks || 0) > 0 ? 32 : 0) +
    ((targetEnemy?.huntersMarkTicks || 0) > 0 ? 24 : 0);
  const baseEnemyRes = Number(targetEnemy?.rawLightRes ?? 15);

  let mitigatedTotal = 0;
  for (let i = 0; i < 6; i++) {
    const comp = convertedVec[i];
    if (comp <= 0) continue;
    const elKey = V4_ELEMENTS[i];
    const incMult = 1 + snap.globalIncByElement[i] + (i === 0 ? attrPhysPct : Math.max(attrPhysPct * 0.35, attrCasterPct));
    const rawRes = targetEnemy?.resistances?.[i] ?? targetEnemy?.resProfile?.[elKey] ?? baseEnemyRes;
    const isTri = i >= 1 && i <= 3;
    const pen = Number(pierceMap[elKey] ?? snap.sourcePenetration[i]) + (isTri ? triAll : 0);
    const netRes = effectiveMonsterResistanceV4(rawRes, snap.sunderAuthorizedMask[i], debuffStrip + pen);
    mitigatedTotal += comp * incMult * (1 - netRes / 100);
  }

  if (mitigatedTotal <= 0) return 0;
  let domainMult = 1.0;
  if (mCode === '2A' || mCode === '8C' || snap.commandPerm > 0 || snap.summonDamageInc > 0) {
    const isPureSummon = mCode === '2A' || mCode === '8C';
    const sumFerocity = 1 + (snap.summonDamageInc + (snap.summonIasPct / 100) * 0.65) * (isPureSummon ? 1.0 : 0.35);
    domainMult *= (1 + snap.commandPerm * (isPureSummon ? 0.0065 : 0.0025) +
      Math.max(0, snap.summonCap - 4) * (isPureSummon ? 0.09 : 0.03)) * sumFerocity;
  }
  if (mCode === '6A' || snap.constructCap > 6 || snap.deploySpeedPct > 0) {
    const isConstruct = mCode === '6A';
    domainMult *= 1 + Math.max(0, snap.constructCap - 6) * (isConstruct ? 0.12 : 0.03) +
      snap.deploySpeedPct * (isConstruct ? 0.0035 : 0.001);
  }

  // Estimator callers sample the session seed; combat callers pass their mutable world to advance it.
  const rngState = params.rngState ?? { rng: sess.runtime?.rng ?? createRngStreamsV4(4206) };
  const variance = 0.88 + ((drawCombatUint32V4(rngState) % 241) / 1000);
  const shapeFactor = isAoe ? 0.92 : 1.36;
  const basePower = ((12 + lvl * 5.2) * slotMult + mitigatedTotal * 1.48) * domainMult * variance * shapeFactor;
  const isCrit = (drawCombatUint32V4(rngState) % 100) < Math.min(85, Math.max(8, Number(heroSt.crit_deadly_pct || 10)));
  const critMult = 1.55 + Math.max(0, snap.globalCritMultiBonus);
  const subMult = Math.max(1, Number(heroSt.sub_mastery_more_mult || 1));
  return Math.max(10, Math.round(basePower * subMult * (isCrit ? critMult : 1.0)));
}

export function applyV41HeroIncomingHitDefenseV4(
  c: any,
  heroSt: Record<string, unknown>,
  rawHitAfterDr: number,
  manaFloor = 0,
  canDodge = true,
  rngState: { rng: RngFourStreamsStateV4 } = c,
): { readonly avoided: boolean; readonly event?: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken'; readonly hpLost: number; readonly manaAbsorbed: number } {
  rngState.rng ??= createRngStreamsV4(4206);
  const blockPct = heroSt.v41_has_block_shield ? Math.min(75, Math.max(0, Number(heroSt.shield_block_pct || 0))) : 0;
  if (blockPct > 0 && (drawCombatUint32V4(rngState) % 100) < blockPct) {
    return { avoided: true, event: 'on_block', hpLost: 0, manaAbsorbed: 0 };
  }
  const parryPct = Math.min(50, Math.max(0, Number(heroSt.v41_weapon_parry_pct || 0)));
  if (parryPct > 0 && (drawCombatUint32V4(rngState) % 100) < parryPct) {
    return { avoided: true, event: 'on_parry', hpLost: 0, manaAbsorbed: 0 };
  }
  const dodgePct = Math.min(60, Math.max(5, Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12)));
  if (canDodge && (drawCombatUint32V4(rngState) % 100) < dodgePct) {
    return { avoided: true, event: 'on_dodge', hpLost: 0, manaAbsorbed: 0 };
  }

  let remDmg = Math.max(1, Math.round(rawHitAfterDr));
  let manaAbsorbed = 0;
  const shieldBefore = c.hero.absorbShield ?? 0;
  if ((c.hero.absorbShield || 0) > 0) {
    const shAbs = Math.min(c.hero.absorbShield, remDmg);
    c.hero.absorbShield -= shAbs;
    remDmg -= shAbs;
  }
  const msRatio = Math.min(0.75, Math.max(0, Number(heroSt.v41_mana_shield_ratio ?? heroSt.meditation_es_ratio ?? 0)));
  if (remDmg > 0 && msRatio > 0 && (c.hero.mana || 0) > 0) {
    manaAbsorbed = Math.min(Math.max(0, Math.floor(c.hero.mana - manaFloor)), Math.round(remDmg * msRatio));
    c.hero.mana = Math.max(0, c.hero.mana - manaAbsorbed);
    c.hero.mp = c.hero.mana;
    remDmg = Math.max(0, remDmg - manaAbsorbed);
  }
  if (remDmg > 0) {
    c.hero.hp = Math.max(0, c.hero.hp - remDmg);
  }
  return { avoided: false, event: shieldBefore > 0 && !c.hero.absorbShield ? 'on_shield_broken' : undefined, hpLost: remDmg, manaAbsorbed };
}
