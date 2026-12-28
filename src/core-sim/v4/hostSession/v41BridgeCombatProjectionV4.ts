/**
 * PerpetualDusk V4.1 · Full 5-Carrier Stat Projection, Soft-Skill & 6-Element Pierce Overlay,
 * and Live Combat Offense/Defense Bridge (Pure Zero-DOM).
 * Eliminates the 60% bridge drop between `CompiledLoadoutSnapshotV41` and `heroSt` / live combat.
 */

import {
  V4_ELEMENTS,
  type PrimarySlotIdV4,
  type RngFourStreamsStateV4,
} from '../contracts/index.js';
import {
  getThreePieceSetByIdV41,
  projectV46StatsOntoHeroStats,
  type CompiledLoadoutSnapshotV41,
  type V41SessionState,
} from '../itemization/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { resolveThreeStageConversionV4 } from '../compiler/conversionStages.js';
import { extractPermGearFromFinalStatsV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { effectiveMonsterResistanceV4 } from '../math/defenseMitigation.js';
import type { HotbarSkillSlotKey } from './shellClassCombatLoopsV4.js';
import { createRngStreamsV4, drawCombatUint32V4 } from '../foundation/rng.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { recordWindowTriggerCombatOutcomeV48 } from '../runtime/triggerContributionWindowV48.js';
import { computeSyncedV4BuildFromHostSlotV4 } from './v41BuildSyncHelperV4.js';
import {
  buildIsolatedCarrierVectorV41,
  compressClawBodyScaleV43,
  computeKernelEffectiveCritChanceV43,
  evaluateEffectiveClawBodyPhysV43,
  projectAttributesAndResistancesV41,
  resolveEffectiveLocalEdV41,
  resolveEffectiveLocalIasV41,
  sumVecSliceV43,
  type MutableVec6V43,
  type ProjectedHeroStats,
} from './v41CarrierAndSoftCurveProjectionV43.js';

export {
  compressClawBodyScaleV43,
  computeKernelEffectiveCritChanceV43,
  evaluateEffectiveClawBodyPhysV43,
} from './v41CarrierAndSoftCurveProjectionV43.js';

export const HOTBAR_TO_V4_SLOT: Readonly<Record<HotbarSkillSlotKey, PrimarySlotIdV4>> = Object.freeze({
  curse_lr: 'T',
  static_field: 'P',
  chain_light: 'Q',
  light_bolt: 'U',
});

function projectCarriersSkillsAndPierceV41(
  st: ProjectedHeroStats,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const mCode = sess.build.primaryMasteryId;
  const lvl = Math.max(1, sess.build.level);
  const classBonus = snap.softSkills.classSkills?.[sess.build.primaryClassId] ?? 0;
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
  st.v41_inheritance_soft = snap.softSkills.inheritanceSpecificSoft ?? 0;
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
  st.v41WeaponElemFlatSum = Math.round(snap.mainHandCarrier?.actionBaseKind === 'W' ? sumVecSliceV43(snap.mainHandCarrier.localFlat, 1, 5) : 0);
  st.v41OffWeaponPhys = Math.round(snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier.effectivePhys : 0);
  st.v41OffWeaponElemFlatSum = Math.round(snap.offHandCarrier?.actionBaseKind === 'W' ? sumVecSliceV43(snap.offHandCarrier.localFlat, 1, 5) : 0);
  st.v41ShieldSmitePhys = Math.round(snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.effectivePhys : 0);
  st.v41ShieldSmiteElemFlatSum = Math.round(snap.offHandCarrier?.actionBaseKind === 'B' ? sumVecSliceV43(snap.offHandCarrier.localFlat, 1, 5) : 0);
  st.v41BootKickPhys = Math.round(snap.bootCarrier?.effectiveKickPhys ?? 0);
  st.v41BootKickElemFlatSum = Math.round(sumVecSliceV43(snap.bootCarrier?.localBootFlat, 1, 5));
  st.v41BootLocalIasPct = Math.round(snap.bootCarrier?.localBootIasPct ?? 0);
  const exactClawPhys = evaluateEffectiveClawBodyPhysV43(lvl, snap.clawBodyScale, snap.clawBodyFlat[0]);
  st.v41ClawBodyPhysExact = exactClawPhys;
  st.v41ClawBodyPhys = Math.round(exactClawPhys);
  st.v41ClawBodyElemFlatSum = Math.round(sumVecSliceV43(snap.clawBodyFlat, 1, 5));
  st.v41RawClawBodyScalePct = Math.round(snap.clawBodyScale * 100);
  st.v41ClawBodyScalePct = Math.round(compressClawBodyScaleV43(snap.clawBodyScale) * 100);
  st.v41SpellBaseScalar = Math.round(24 + 4.5 * (lvl - 1));
  st.v41SpellAddedFlat = snap.spellAddedFlat;
  st.v41SpellAddedFlatSum = Math.round(sumVecSliceV43(snap.spellAddedFlat, 0, 5));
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
  st.v41_move_speed_pct_raw = snap.moveSpeedPct;
  st.v41_life_on_hit = Math.round(snap.lifeOnHit);
  st.life_leech_pct = Number((snap.lifeLeechPct > 0 ? snap.lifeLeechPct : Number(st.life_leech_pct || 0)).toFixed(2));
  st.mana_leech_pct = Number((snap.manaLeechPct > 0 ? snap.manaLeechPct : Number(st.mana_leech_pct || 0)).toFixed(2));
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
  const kernelCrit = computeKernelEffectiveCritChanceV43(snap, mCode);
  st.v41EffectiveCritChance = kernelCrit;
  st.v41EffectiveCritPct = Math.round(kernelCrit * 100);
  st.crit_deadly_pct = Math.min(80, Math.round(Number(st.crit_deadly_pct || 8) + (mhCrit + ohCrit + snap.globalCritChance) * 100));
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
  if (snap.v46Stats) projectV46StatsOntoHeroStats(st, snap.v46Stats);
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

  const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, syncedBuild.allocatedAttributes);
  const plan = compileBuildV4({ build: syncedBuild, loadout: snap.compilerLoadout, permGear, softSkills: snap.softSkills,
    stage1And2Conversions: snap.stage2Conversions, commandPerm: snap.commandPerm, hasCompanionOrMercenaryConfigured: true });
  const components = plan.resolvedSlots?.[slot].skill.components;
  if (!components?.length || components.some(c => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, snap.compilerLoadout))) return 0;
  const convertedVec: MutableVec6V43 = [0, 0, 0, 0, 0, 0];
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
  const pierceMap = (heroSt.pierce_by_elem as Record<string, number> | undefined) ?? { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  const triAll = Number(heroSt.pierce_all_elem || 0);
  const debuffStrip = (targetEnemy?.lowerResistTicks || 0) > 0 ? 32 : 0;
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

  const rngState = params.rngState ?? { rng: sess.runtime?.rng ?? createRngStreamsV4(4206) };
  const variance = 0.88 + ((drawCombatUint32V4(rngState) % 241) / 1000);
  const shapeFactor = isAoe ? 0.92 : 1.36;
  const basePower = ((12 + lvl * 5.2) * slotMult + mitigatedTotal * 1.48) * domainMult * variance * shapeFactor;
  const isCrit = (drawCombatUint32V4(rngState) % 100) < Math.min(80, Math.max(5, Number(heroSt.crit_deadly_pct || 8)));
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
  const rawDodge = Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12);
  const dodgePct = rawDodge <= 0 && Number(heroSt.est_evade_pct ?? 12) <= 0 ? 0 : Math.min(75, Math.max(5, rawDodge));
  if (canDodge && dodgePct > 0 && (drawCombatUint32V4(rngState) % 100) < dodgePct) {
    return { avoided: true, event: 'on_dodge', hpLost: 0, manaAbsorbed: 0 };
  }
  const blockPct = heroSt.v41_has_block_shield ? Math.min(75, Math.max(0, Number(heroSt.shield_block_pct || 0))) : 0;
  if (blockPct > 0 && (drawCombatUint32V4(rngState) % 100) < blockPct) {
    return { avoided: true, event: 'on_block', hpLost: 0, manaAbsorbed: 0 };
  }
  const parryPct = Math.min(50, Math.max(0, Number(heroSt.v41_weapon_parry_pct || 0)));
  if (parryPct > 0 && (drawCombatUint32V4(rngState) % 100) < parryPct) {
    return { avoided: true, event: 'on_parry', hpLost: 0, manaAbsorbed: 0 };
  }

  let remDmg = Math.max(1, Math.round(rawHitAfterDr));
  let manaAbsorbed = 0;
  const shieldBefore = c.hero.absorbShield ?? 0;
  if ((c.hero.absorbShield || 0) > 0) {
    const shAbs = Math.min(c.hero.absorbShield, remDmg);
    c.hero.absorbShield -= shAbs;
    remDmg -= shAbs;
    const wRef = (rngState as unknown as SimBattleWorldV4)?.triggerContribWindowV48 ? (rngState as unknown as SimBattleWorldV4) : undefined;
    if (wRef && shAbs > 0 && (wRef.hero.frostShieldAmountV48 ?? 0) > 0 && (wRef.hero.frostShieldEndFrameV48 ?? 0) > wRef.frame) {
      const usedFrost = Math.min(shAbs, wRef.hero.frostShieldAmountV48!);
      wRef.hero.frostShieldAmountV48 = Math.max(0, wRef.hero.frostShieldAmountV48! - usedFrost);
      if (usedFrost > 0 && wRef.hero.frostShieldSourceTriggerIdV48) {
        recordWindowTriggerCombatOutcomeV48(wRef.triggerContribWindowV48, wRef.frame, wRef.hero.frostShieldSourceTriggerIdV48, 'uniq_c1_shield_frost', { shieldAbsorbed: usedFrost });
      }
    }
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
