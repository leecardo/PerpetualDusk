/**
 * PerpetualDusk V4.1 · Full 5-Carrier Stat Projection, Soft-Skill & 6-Element Pierce Overlay,
 * and Live Combat Offense/Defense Bridge (Pure Zero-DOM).
 * Eliminates the 60% bridge drop between `CompiledLoadoutSnapshotV41` and `heroSt` / live combat.
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type ConversionEdgeSpecV4,
  type ElementV4,
  type PrimarySlotIdV4,
} from '../contracts/index.js';
import {
  getThreePieceSetByIdV41,
  type CompiledLoadoutSnapshotV41,
  type V41SessionState,
} from '../itemization/index.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { HotbarSkillSlotKey } from './shellClassCombatLoopsV4.js';
import { nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import { computeSyncedV4BuildFromHostSlotV4 } from './v41BuildSyncHelperV4.js';

type MutableVec6 = [number, number, number, number, number, number];

const HOTBAR_TO_V4_SLOT: Readonly<Record<HotbarSkillSlotKey, PrimarySlotIdV4>> = Object.freeze({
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

function projectAttributesAndResistancesV41(
  st: Record<string, any>,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const alloc = sess.build.allocatedAttributes;
  const gearStr = Math.max(0, snap.heroWear.finalPermStats.str - (10 + alloc.str));
  const gearDex = Math.max(0, snap.heroWear.finalPermStats.dex - (10 + alloc.dex));
  const gearVit = Math.max(0, snap.heroWear.finalPermStats.vit - (10 + alloc.vit));
  const gearEne = Math.max(0, snap.heroWear.finalPermStats.ene - (10 + alloc.ene));

  if (typeof st.total_strength === 'number') st.total_strength += gearStr;
  if (typeof st.total_dexterity === 'number') st.total_dexterity += gearDex;
  if (typeof st.total_vitality === 'number') st.total_vitality += gearVit;
  if (typeof st.total_energy === 'number') st.total_energy += gearEne;
  st.monarch_156_unlocked = Number(st.total_strength || 0) >= 156;
  st.dex_136_unlocked = Number(st.total_dexterity || 0) >= 136;
  st.ene_120_unlocked = Number(st.total_energy || 0) >= 120;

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
}

function projectCarriersSkillsAndPierceV41(
  st: Record<string, any>,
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
  st.v41_stage2_conversions = snap.stage2Conversions;
}

export function applyV41FullOverlayToHeroStatsV4(
  st: Record<string, any>,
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

function resolveSpellNativeElementV41(masteryId: string, slot: PrimarySlotIdV4): ElementV4 {
  if (masteryId === '1A') return 'light';
  if (masteryId === '1B') return slot === 'P' || slot === 'T' ? 'cold' : 'fire';
  if (masteryId === '2A' || masteryId === '8C') return 'phys';
  if (masteryId === '2B') return slot === 'U' ? 'magic' : 'poison';
  if (masteryId === '3A') return slot === 'P' ? 'cold' : 'magic';
  if (masteryId === '3B') return slot === 'U' ? 'phys' : 'fire';
  if (masteryId === '5A') return 'magic';
  if (masteryId === '6A') return slot === 'Q' ? 'fire' : 'light';
  if (masteryId === '8A') return slot === 'U' ? 'fire' : 'cold';
  return 'magic';
}

function buildIsolatedCarrierVectorV41(
  snap: CompiledLoadoutSnapshotV41,
  masteryId: string,
  slot: PrimarySlotIdV4,
  lvl: number,
  isCasterKit: boolean,
): MutableVec6 {
  if (masteryId === '5B') {
    const sh = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : null;
    const armorBonus = Math.min(180, Math.sqrt(Math.max(0, snap.liveArmor)) * 2.1);
    const phys = (sh ? sh.effectivePhys : 10 + lvl * 1.6) + armorBonus;
    const f = sh?.localFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (masteryId === '6B' && slot === 'Q') {
    const bt = snap.bootCarrier;
    const phys = bt ? bt.effectiveKickPhys : 12 + lvl * 2.0;
    const f = bt?.localBootFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (masteryId === '8B') {
    const phys = (20 + 4.2 * (lvl - 1)) * (1 + snap.clawBodyScale) + snap.clawBodyFlat[0];
    const f = snap.clawBodyFlat;
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  const isSpellDomain =
    isCasterKit ||
    masteryId === '1A' || masteryId === '1B' ||
    masteryId === '2A' || masteryId === '2B' ||
    masteryId === '3A' || masteryId === '3B' ||
    masteryId === '5A' || masteryId === '6A' ||
    masteryId === '8A' || masteryId === '8C';
  if (isSpellDomain) {
    const out: MutableVec6 = [
      snap.spellAddedFlat[0], snap.spellAddedFlat[1], snap.spellAddedFlat[2],
      snap.spellAddedFlat[3], snap.spellAddedFlat[4], snap.spellAddedFlat[5],
    ];
    const elIdx = ELEMENT_INDEX_V4[resolveSpellNativeElementV41(masteryId, slot)];
    out[elIdx] += 24 + 4.5 * (lvl - 1);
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

function applyStage2ConversionsToVecV41(
  baseVec: MutableVec6,
  edges: readonly ConversionEdgeSpecV4[],
  subElem?: string,
  subAlpha = 0,
): MutableVec6 {
  const out: MutableVec6 = [...baseVec];
  const allEdges: { fromIdx: number; toIdx: number; ratio: number }[] = [];
  for (const e of edges) {
    if (e.ratio > 0 && e.from !== e.to) {
      allEdges.push({ fromIdx: ELEMENT_INDEX_V4[e.from], toIdx: ELEMENT_INDEX_V4[e.to], ratio: e.ratio });
    }
  }
  if (subAlpha > 0 && subElem && subElem in ELEMENT_INDEX_V4) {
    const toIdx = ELEMENT_INDEX_V4[subElem as ElementV4];
    for (let src = 0; src < 6; src++) {
      if (src !== toIdx && baseVec[src] > 0) {
        allEdges.push({ fromIdx: src, toIdx, ratio: subAlpha });
      }
    }
  }
  for (let src = 0; src < 6; src++) {
    const srcAmt = baseVec[src];
    if (srcAmt <= 0) continue;
    const outgoing = allEdges.filter((x) => x.fromIdx === src);
    if (outgoing.length === 0) continue;
    const sumRatio = outgoing.reduce((s, x) => s + x.ratio, 0);
    const norm = sumRatio > 1 ? 1 / sumRatio : 1;
    let movedTotal = 0;
    for (const ed of outgoing) {
      const moved = srcAmt * ed.ratio * norm;
      out[ed.toIdx] += moved;
      movedTotal += moved;
    }
    out[src] = Math.max(0, out[src] - movedTotal);
  }
  return out;
}

export function computeV41AwareHeroSkillHitV4(params: {
  readonly sess: V41SessionState;
  readonly snap: CompiledLoadoutSnapshotV41;
  readonly sl: any;
  readonly heroSt: Record<string, any>;
  readonly kit: any;
  readonly skKey: HotbarSkillSlotKey;
  readonly targetEnemy: any;
  readonly isAoe: boolean;
}): number {
  const { sess, snap, sl, heroSt, kit, skKey, targetEnemy, isAoe } = params;
  const syncedBuild = sl ? computeSyncedV4BuildFromHostSlotV4(sl, sess.build).nextBuild : sess.build;
  const lvl = Math.max(1, syncedBuild.level);
  const slot = HOTBAR_TO_V4_SLOT[skKey] ?? 'Q';
  const mCode = syncedBuild.primaryMasteryId;
  const pools = evaluateSkillPoolsV4(syncedBuild, snap.softSkills);
  const slotMult = Math.max(1, pools.slotGrowthMultipliers[slot] || 1);
  const inhMult = 1 + pools.effectiveInheritanceLevel * 0.022;

  const carrierVec = buildIsolatedCarrierVectorV41(snap, mCode, slot, lvl, Boolean(kit?.isCaster));
  const convertedVec = applyStage2ConversionsToVecV41(
    carrierVec,
    snap.stage2Conversions,
    heroSt.sub_conversion_elem,
    Number(heroSt.sub_conversion_alpha || 0),
  );

  const attrPhysPct = Math.max(0, Number(heroSt.total_strength || 25) - 25) * 0.009 +
    (mCode.startsWith('7') ? Math.max(0, Number(heroSt.total_dexterity || 25) - 25) * 0.01 : 0);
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
    let rawRes = baseEnemyRes;
    if (rawRes >= 100 && snap.sunderAuthorizedMask[i]) rawRes = 95;
    if (rawRes >= 100) continue;
    const isTri = i >= 1 && i <= 3;
    const pen = Number(pierceMap[elKey] ?? snap.sourcePenetration[i]) + (isTri ? triAll : 0);
    const netRes = Math.max(-75, rawRes - debuffStrip - pen);
    mitigatedTotal += comp * incMult * (1 - netRes / 100);
  }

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

  const variance = 0.88 + ((nextDetUint32V4() % 241) / 1000);
  const shapeFactor = isAoe ? 0.92 : 1.36;
  const basePower = (12 + lvl * 5.2 + mitigatedTotal * 1.48) * slotMult * inhMult * domainMult * variance * shapeFactor;
  const isCrit = (nextDetUint32V4() % 100) < Math.min(85, Math.max(8, Number(heroSt.crit_deadly_pct || 10)));
  const critMult = 1.55 + Math.max(0, snap.globalCritMultiBonus);
  const subMult = Math.max(1, Number(heroSt.sub_mastery_more_mult || 1));
  return Math.max(10, Math.round(basePower * subMult * (isCrit ? critMult : 1.0)));
}

export function applyV41HeroIncomingHitDefenseV4(
  c: any,
  heroSt: Record<string, any>,
  rawHitAfterDr: number,
): { readonly avoided: boolean; readonly hpLost: number; readonly manaAbsorbed: number } {
  const blockPct = heroSt.v41_has_block_shield ? Math.min(75, Math.max(0, Number(heroSt.shield_block_pct || 0))) : 0;
  if (blockPct > 0 && (nextDetUint32V4() % 100) < blockPct) {
    return { avoided: true, hpLost: 0, manaAbsorbed: 0 };
  }
  const parryPct = Math.min(50, Math.max(0, Number(heroSt.v41_weapon_parry_pct || 0)));
  if (parryPct > 0 && (nextDetUint32V4() % 100) < parryPct) {
    return { avoided: true, hpLost: 0, manaAbsorbed: 0 };
  }
  const dodgePct = Math.min(60, Math.max(5, Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12)));
  if ((nextDetUint32V4() % 100) < dodgePct) {
    return { avoided: true, hpLost: 0, manaAbsorbed: 0 };
  }

  let remDmg = Math.max(1, Math.round(rawHitAfterDr));
  let manaAbsorbed = 0;
  if ((c.hero.absorbShield || 0) > 0) {
    const shAbs = Math.min(c.hero.absorbShield, remDmg);
    c.hero.absorbShield -= shAbs;
    remDmg -= shAbs;
  }
  const msRatio = Math.min(0.75, Math.max(0, Number(heroSt.v41_mana_shield_ratio || heroSt.meditation_es_ratio || 0)));
  if (remDmg > 0 && msRatio > 0 && (c.hero.mana || 0) > 0) {
    manaAbsorbed = Math.min(Math.floor(c.hero.mana), Math.round(remDmg * msRatio));
    c.hero.mana = Math.max(0, c.hero.mana - manaAbsorbed);
    c.hero.mp = c.hero.mana;
    remDmg = Math.max(0, remDmg - manaAbsorbed);
  }
  if (remDmg > 0) {
    c.hero.hp = Math.max(0, c.hero.hp - remDmg);
  }
  return { avoided: false, hpLost: remDmg, manaAbsorbed };
}
