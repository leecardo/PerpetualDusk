/**
 * PerpetualDusk V4.4 / V4.6 · Pure Zero-DOM World Hero <- V4.1 Compiled Loadout Synchronizer
 * Preserves active skill parry (`4A`), bastion shield block (`5B`), skill mana shield (`1A`),
 * and V4.6 unified multi-source mana reservation (`5C` Trinity Auras / `5c_inh_wrath_aura`).
 */

import type { CharacterBuildSpecV4 } from '../contracts/index.js';
import {
  evaluateEffectiveClawBodyPhysV43,
  resolveBaseDifficultyLeechMultV43,
} from '../foundation/softCurves.js';
import {
  extractCarrierLocalSpeedsV43,
  FORMAL_CATALOG_V41,
  getThreePieceSetByIdV41,
  type CompiledLoadoutSnapshotV41,
  type V41LiveSession,
  type V41SessionState,
} from '../itemization/index.js';
import { formatEquipmentDisplayNameV41 } from './v41SingleSourceBridgeV4.js';
import { syncEquipmentEffectsV41 } from '../itemization/loadoutConservationV41.js';
import { computeSkill1AManaShieldTargetV43 } from '../masteries/c1_elementalist/thunderArcana1A.js';
import { inheritanceContinuousFactorV4, refreshInheritanceGearBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryInheritanceRuntime.js';
import {
  applyResonancePassivesToWorldHeroV44,
  evaluateWorldSecondaryPassivesV43,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { recomputeHeroManaReservationV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { registerTriggerSourceLabelSnapshotV48 } from '../runtime/triggerContributionWindowV48.js';
import { syncActiveCompanionStatsOnLoadoutChangeV43 } from '../runtime/summonSyncV43.js';

let _v41SessionAccessor: () => V41LiveSession | null = () => null;

export function bindV41SessionAccessorForLiveWorldV4(getter: () => V41LiveSession | null): void {
  _v41SessionAccessor = getter;
}

export function getBoundV41SessionV43(): V41LiveSession | null {
  return _v41SessionAccessor();
}

function syncWorldHeroCarriersFromV41Snapshot(world: SimBattleWorldV4, snap: CompiledLoadoutSnapshotV41): void {
  const h = world.hero;
  const lvl = Math.max(1, world.build.level);
  const main = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier : undefined;
  const off = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier : undefined;
  const shield = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : undefined;
  h.dualWieldWeapons = Boolean((main && off) || (!snap.mainHandCarrier && !snap.offHandCarrier && snap.compilerLoadout?.mainHand?.slotKind === 'weapon' && snap.compilerLoadout?.offHand?.slotKind === 'weapon'));
  h.globalCritChance = snap.globalCritChance;
  h.globalCritMultiBonus = snap.globalCritMultiBonus;
  h.weaponMainCrit = 0.05 + (main?.localCritChance ?? 0);
  h.weaponOffCrit = 0.05 + (off?.localCritChance ?? 0);
  h.weaponMainPhys = main?.basePhys ?? 8 + lvl * 2.2;
  h.weaponMainLocalEd = main?.localEd ?? 0;
  h.weaponMainLocalFlat = main?.localFlat;
  h.weaponMainLocalFlatLight = main?.localFlat[3] ?? 0;
  h.weaponOffPhys = off?.basePhys ?? 8 + lvl * 2.2;
  h.weaponOffLocalEd = off?.localEd ?? 0;
  h.weaponOffLocalFlat = off?.localFlat;
  h.weaponOffLocalFlatFire = off?.localFlat[1] ?? 0;
  h.equippedShieldPhys = shield?.basePhys ?? 10 + lvl * 1.6;
  h.equippedShieldLocalEd = shield?.localEd ?? 0;
  h.shieldFlat = shield?.localFlat;
  h.equippedBootPhys = snap.bootCarrier?.baseKickPhys ?? 12 + lvl * 2;
  h.equippedBootLocalEd = snap.bootCarrier?.localBootEd ?? 0;
  h.bootFlat = snap.bootCarrier?.localBootFlat;
  h.clawBodyOverride = evaluateEffectiveClawBodyPhysV43(lvl, snap.clawBodyScale, 0);
  h.bodyFlat = snap.clawBodyFlat;
}

function computeBuildSyncSigV43(b: CharacterBuildSpecV4): string {
  return `${b.level}:${b.primaryMasteryId}:${b.branchChoice}:${b.primaryPoints.P},${b.primaryPoints.Q},${b.primaryPoints.T},${b.primaryPoints.U}:${b.secondary.kind}:${b.secondary.secondaryMasteryId ?? ''}:${b.secondary.resonanceChoiceId ?? ''}:${b.secondary.inheritanceChoiceId ?? ''}:${b.secondaryPoints.r},${b.secondaryPoints.t},${b.secondaryPoints.inh},${b.secondaryPoints.k}:${(b.secondary.transmutationChannels ?? []).map((c) => `${c.channelId}=${c.points}`).join('|')}:${(b.activeSlotReplacements ?? []).join(',')}`;
}

const _worldSyncMemoV43 = new WeakMap<SimBattleWorldV4, {
  snap: CompiledLoadoutSnapshotV41;
  compKey: string;
  buildRef: CharacterBuildSpecV4;
  buildSig: string;
  activeAuraId: string | null;
  trinityActive: boolean;
  difficulty: string;
  companionsLen: number;
}>();

function syncNonDestructiveAvoidanceV43(world: SimBattleWorldV4, snap: CompiledLoadoutSnapshotV41): void {
  const h = world.hero;
  const pools = evaluateSkillPoolsV4(world.build, snap.softSkills);
  h.dodgeChance = snap.dodgeChance;
  const hadSkillParry = world.build.primaryMasteryId === '4A' && h.weaponParryChance > (h.gearParryChance ?? 0) + 1e-6;
  h.gearParryChance = snap.weaponParryChance;
  h.weaponParryChance = hadSkillParry
    ? Math.min(0.50, Math.max(snap.weaponParryChance, 0.25 + pools.effectiveSlotLevels.T * 0.015) + snap.weaponParryChance * 0.5)
    : snap.weaponParryChance;
  const hasShield = snap.offHandCarrier?.actionBaseKind === 'B';
  const block = hasShield ? snap.offHandCarrier!.blockChance : 0;
  h.gearBlockChance = block;
  h.shieldBlockChance = hasShield && h.activeAuraId === '5b_aura_bastion_thorns'
    ? Math.min(0.75, Math.max(block, 0.35) + 0.08 + pools.effectiveSlotLevels.U * 0.01)
    : block;
  const hadSkillMs = world.build.primaryMasteryId === '1A' && (h.skillManaFloor ?? 0) >= 8;
  const hasInhMs =
    world.build.secondary.kind !== 'none' &&
    world.build.secondary.inheritanceChoiceId === '1a_inh_mana_shield' &&
    pools.inheritanceMilestoneTier > 0;
  h.gearManaShieldRatio = snap.manaShieldRatio;
  if (hadSkillMs) {
    h.manaShieldRatio = computeSkill1AManaShieldTargetV43(snap.manaShieldRatio, pools.effectiveSlotLevels.U);
  } else if (hasInhMs) {
    const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
    h.manaShieldRatio = Math.min(0.75, snap.manaShieldRatio + 0.22 * Math.min(1.5, factor));
    h.skillManaFloor = Math.max(h.skillManaFloor ?? 0, 10);
  } else {
    h.manaShieldRatio = snap.manaShieldRatio;
    if (world.build.primaryMasteryId !== '1A' && (h.skillManaFloor ?? 0) > 0) h.skillManaFloor = 0;
  }
}

const HERO_SLOT_SHORT_ZH_V48: Readonly<Record<string, string>> = Object.freeze({
  helm: '头盔', amulet: '护符', mainHand: '主手', bodyArmor: '胸甲', offHand: '副手',
  gloves: '护手', ringLeft: '左戒', belt: '腰带', ringRight: '右戒', boots: '战靴',
});

export function snapshotSessionTriggerSourceLabelsV48(
  world: SimBattleWorldV4,
  sess?: Pick<V41SessionState, 'equippedBySlot' | 'relicSatchel' | 'mercEquippedBySlot'> | null,
): void {
  if (!sess || !world.triggerContribWindowV48) return;
  for (const trig of world.triggers) {
    const tid = trig.triggerId;
    if (!tid.startsWith('hero:') || world.triggerContribWindowV48.labelSnapshotsByTriggerId[tid]) continue;
    const effId = trig.effectId ?? (tid.split(':').at(-1) || 'generic_proc');
    const parts = tid.split(':');
    if (tid.startsWith('hero:set3:')) {
      const setLbl = getThreePieceSetByIdV41(parts[2] ?? '')?.setLabel ?? '职业三件套';
      registerTriggerSourceLabelSnapshotV48(world.triggerContribWindowV48, { triggerId: tid, effectId: effId, sourceNameZh: setLbl, slotOrOriginZh: '3件套' });
    } else if (tid.startsWith('hero:satchel:')) {
      const rel = sess.relicSatchel.equippedRelics.find((r) => r.relicUid === parts[2]);
      registerTriggerSourceLabelSnapshotV48(world.triggerContribWindowV48, { triggerId: tid, effectId: effId, sourceNameZh: rel?.label ?? '圣物契石', slotOrOriginZh: '圣物匣' });
    } else if (tid.startsWith('hero:mercAura:')) {
      const mItem = (sess.mercEquippedBySlot as Record<string, any> | undefined)?.[parts[2] ?? ''];
      const nm = mItem ? formatEquipmentDisplayNameV41(mItem, FORMAL_CATALOG_V41) : '随从光环装备';
      registerTriggerSourceLabelSnapshotV48(world.triggerContribWindowV48, { triggerId: tid, effectId: effId, sourceNameZh: nm, slotOrOriginZh: '随从协同' });
    } else {
      const uid = parts[1] ?? '';
      const found = Object.entries(sess.equippedBySlot).find(([, it]) => it?.itemUid === uid);
      if (found && found[1]) {
        const nm = formatEquipmentDisplayNameV41(found[1], FORMAL_CATALOG_V41);
        registerTriggerSourceLabelSnapshotV48(world.triggerContribWindowV48, { triggerId: tid, effectId: effId, sourceNameZh: nm, slotOrOriginZh: HERO_SLOT_SHORT_ZH_V48[found[0]] });
      }
    }
  }
}

export function syncWorldHeroFromV41Snapshot(world: SimBattleWorldV4, force = false): void {
  const v41 = _v41SessionAccessor();
  if (!v41) return;
  const snap = v41.getCompiledLoadout();
  const sess = v41.getSession();
  const compKey = typeof v41.getCompilationKeyV43 === 'function' ? v41.getCompilationKeyV43() : '';
  const h = world.hero;
  const curAura = h.activeAuraId ?? null;
  const trinityActive = Boolean(h.hymnTrinityActiveV46);
  const curDiff = sess?.difficulty ?? 'normal';
  const prev = _worldSyncMemoV43.get(world);
  const sameBuild = prev && (prev.buildRef === world.build || prev.buildSig === computeBuildSyncSigV43(world.build));
  if (!force && prev && sameBuild && prev.snap === snap && prev.compKey === compKey && prev.activeAuraId === curAura
    && prev.trinityActive === trinityActive && prev.difficulty === curDiff && prev.companionsLen === world.companions.length) {
    if (h.reservedMana > 0) h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
    return;
  }
  const buildSig = computeBuildSyncSigV43(world.build);
  h.maxLife = Math.max(60, Math.round(snap.maxLife));
  h.maxMana = Math.max(30, Math.round(snap.maxMana));
  h.manaRegenPerSec = Math.max(1, snap.manaRegenPerSec);
  h.lifeRegenPerSec = Math.max(0, snap.lifeRegenPerSec);
  h.liveArmor = Math.max(0, Math.round(snap.liveArmor));
  h.physDrPct = snap.physDrPct;
  h.physVuln = snap.physVuln;
  h.v46Stats = snap.v46Stats;
  h.chillImmune = Boolean(snap.v46Stats?.chillImmune);
  h.permGearManaReservationEfficiency = snap.manaReservationEfficiency;
  h.permGearDodgeChance = snap.dodgeChance;
  h.permGearWeaponParryChance = snap.weaponParryChance;
  syncNonDestructiveAvoidanceV43(world, snap);
  const speeds = extractCarrierLocalSpeedsV43(snap.mainHandCarrier, snap.offHandCarrier, snap.bootCarrier);
  h.globalIasPct = snap.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = snap.deploySpeedPct;
  h.moveSpeedPct = snap.moveSpeedPct;
  h.globalFcrPct = snap.globalFcrPct;
  h.globalFhrPct = snap.globalFhrPct;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, snap.manaReservationEfficiency ?? 0));
  h.commandPerm = snap.commandPerm;
  h.summonCap = Math.max(4, snap.summonCap);
  h.summonDamageInc = snap.summonDamageInc;
  h.summonIasPct = snap.summonIasPct;
  h.summonLifeInc = snap.summonLifeInc;
  h.constructCap = Math.max(3, snap.constructCap);
  h.softSkills = snap.softSkills;
  h.sunderAuthorized = snap.sunderAuthorizedMask;
  h.sourcePenetration = snap.sourcePenetration;
  h.spellAddedFlat = snap.spellAddedFlat;
  h.globalIncByElement = snap.globalIncByElement;
  h.stage2Conversions = snap.stage2Conversions;
  h.stage3Conversions = undefined;
  h.effectiveResistances = snap.effectiveResistances;
  h.maxResCaps = snap.maxResCaps;
  h.finalPermStats = snap.heroWear.finalPermStats;
  const leechMult = resolveBaseDifficultyLeechMultV43(sess?.difficulty);
  h.attackLeechRate = (Math.max(0, snap.lifeLeechPct) / 100) * 0.35 * leechMult;
  h.manaLeechRate = (Math.max(0, snap.manaLeechPct) / 100) * 0.22;
  h.lifeOnHitFlat = Math.max(0, snap.lifeOnHit);
  h.v41DefenseWired = true;
  syncWorldHeroCarriersFromV41Snapshot(world, snap);
  applyResonancePassivesToWorldHeroV44(world, true);
  (h as any).baseSyncedLeechPctV46 = Math.max(0, ((h.attackLeechRate ?? 0) / (0.35 * Math.max(0.05, leechMult))) * 100);
  if (world.build.secondary.kind !== 'none') {
    refreshInheritanceGearBonusesV4(world, evaluateSkillPoolsV4(world.build, h.softSkills));
  }
  recomputeHeroManaReservationV46(world);
  syncEquipmentEffectsV41(world, snap);
  snapshotSessionTriggerSourceLabelsV48(world, sess);
  syncActiveCompanionStatsOnLoadoutChangeV43(world);
  _worldSyncMemoV43.set(world, {
    snap, compKey, buildRef: world.build, buildSig, activeAuraId: h.activeAuraId ?? null,
    trinityActive: Boolean(h.hymnTrinityActiveV46), difficulty: curDiff, companionsLen: world.companions.length,
  });
}

const WAVE_ENTRY_WARD_INH_IDS_V44 = new Set<string>([
  '2a_inh_bone_ward', '3b_inh_entropy_shield', '5b_inh_bastion', '8b_inh_stout_hide', '5b_inh_shield_art',
  '4b_inh_last_stand', 'exp3_inh_ward', 'exp4_inh_bloodline', 'exp5_inh_vow',
]);

export function computeWaveEntryPassiveShieldFloorV44(world: SimBattleWorldV4): number {
  const passives = evaluateWorldSecondaryPassivesV43(world);
  let ward = Math.max(0, Math.round(passives.resonanceShieldBonus));
  if (world.build.secondary.kind !== 'none') {
    const inhId = world.build.secondary.inheritanceChoiceId ?? '';
    const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
    if (pools.inheritanceMilestoneTier > 0 && WAVE_ENTRY_WARD_INH_IDS_V44.has(inhId)) {
      const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
      ward += Math.round((65 + world.build.level * 2.0) * factor);
    }
  }
  return Math.min(Math.round(world.hero.maxLife * 0.55), ward);
}

export function refreshWaveStartWardShieldV44(world: SimBattleWorldV4, c: any): void {
  const wardFloor = computeWaveEntryPassiveShieldFloorV44(world);
  if (wardFloor <= 0) return;
  const nextShield = Math.max(c?.hero?.absorbShield ?? 0, wardFloor);
  world.hero.shield = nextShield;
  if (c?.hero) {
    c.hero.absorbShield = nextShield;
    c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 180);
  }
}

export function projectAuthoritativeWorldHeroToHostV44(
  world: SimBattleWorldV4,
  heroSt: any,
  difficulty?: string,
): void {
  const h = world.hero;
  if (!h.v41DefenseWired || !heroSt) return;
  heroSt.maxHp = h.maxLife;
  heroSt.maxMana = h.maxMana;
  heroSt.v41_mana_regen_per_sec = h.manaRegenPerSec;
  heroSt.v41_life_regen_per_sec = h.lifeRegenPerSec;
  heroSt.totalDefense = h.liveArmor;
  heroSt.defense = h.liveArmor;
  heroSt.v41PhysDr = h.physDrPct;
  heroSt.v41PhysVuln = h.physVuln;
  heroSt.v41Res = h.effectiveResistances;
  heroSt.v41_life_on_hit = h.lifeOnHitFlat;
  const baseDiffLeech = Math.max(0.05, resolveBaseDifficultyLeechMultV43(difficulty as any));
  heroSt.life_leech_pct = (h as any).baseSyncedLeechPctV46 ?? Math.max(0, (h.attackLeechRate / (0.35 * baseDiffLeech)) * 100);
  heroSt.mana_leech_pct = Math.max(0, (h.manaLeechRate / 0.22) * 100);
}
