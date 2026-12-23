/**
 * PerpetualDusk V4.3 · Pure Zero-DOM World Hero <- V4.1 Compiled Loadout Synchronizer
 * Preserves active skill parry (`4A`), bastion shield block (`5B`), and skill mana shield (`1A`)
 * across mid-combat gear changes while cleanly resetting Stage-3 conversions on respec.
 */

import type { CharacterBuildSpecV4 } from '../contracts/index.js';
import {
  evaluateEffectiveClawBodyPhysV43,
  resolveBaseDifficultyLeechMultV43,
} from '../foundation/softCurves.js';
import {
  extractCarrierLocalSpeedsV43,
  type CompiledLoadoutSnapshotV41,
  type V41LiveSession,
} from '../itemization/index.js';
import { syncEquipmentEffectsV41 } from '../itemization/loadoutConservationV41.js';
import { computeSkill1AManaShieldTargetV43 } from '../masteries/c1_elementalist/thunderArcana1A.js';
import { refreshInheritanceGearBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryInheritanceRuntime.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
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
  h.dualWieldWeapons = Boolean(main && off);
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
  return `${b.level}:${b.primaryMasteryId}:${b.branchChoice}:${b.primaryPoints.P},${b.primaryPoints.Q},${b.primaryPoints.T},${b.primaryPoints.U}:${b.secondary.kind}:${b.secondary.secondaryMasteryId ?? ''}:${b.secondary.resonanceChoiceId ?? ''}:${b.secondary.inheritanceChoiceId ?? ''}:${b.secondaryPoints.r},${b.secondaryPoints.t},${b.secondaryPoints.inh},${b.secondaryPoints.k}:${(b.secondary.transmutationChannels ?? []).map((c) => `${c.channelId}=${c.points}`).join('|')}`;
}

const _worldSyncMemoV43 = new WeakMap<SimBattleWorldV4, {
  snap: CompiledLoadoutSnapshotV41;
  compKey: string;
  buildRef: CharacterBuildSpecV4;
  buildSig: string;
  activeAuraId: string | null;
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
  const block = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.blockChance : 0;
  h.gearBlockChance = block;
  h.shieldBlockChance = h.activeAuraId === '5b_aura_bastion_thorns'
    ? Math.min(0.75, Math.max(block, 0.35) + 0.08 + pools.effectiveSlotLevels.U * 0.01)
    : block;
  const hadSkillMs = world.build.primaryMasteryId === '1A' && h.manaShieldRatio > (h.gearManaShieldRatio ?? 0) + 1e-6;
  h.gearManaShieldRatio = snap.manaShieldRatio;
  h.manaShieldRatio = hadSkillMs
    ? computeSkill1AManaShieldTargetV43(snap.manaShieldRatio, pools.effectiveSlotLevels.U)
    : snap.manaShieldRatio;
}

export function syncWorldHeroFromV41Snapshot(world: SimBattleWorldV4, force = false): void {
  const v41 = _v41SessionAccessor();
  if (!v41) return;
  const snap = v41.getCompiledLoadout();
  const sess = v41.getSession();
  const compKey = typeof v41.getCompilationKeyV43 === 'function' ? v41.getCompilationKeyV43() : '';
  const h = world.hero;
  const curAura = h.activeAuraId ?? null;
  const curDiff = sess?.difficulty ?? 'normal';
  const prev = _worldSyncMemoV43.get(world);
  const sameBuild = prev && (prev.buildRef === world.build || prev.buildSig === computeBuildSyncSigV43(world.build));
  if (!force && prev && sameBuild && prev.snap === snap && prev.compKey === compKey && prev.activeAuraId === curAura
    && prev.difficulty === curDiff && prev.companionsLen === world.companions.length) {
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
  syncNonDestructiveAvoidanceV43(world, snap);
  syncEquipmentEffectsV41(world, snap);
  const speeds = extractCarrierLocalSpeedsV43(snap.mainHandCarrier, snap.offHandCarrier, snap.bootCarrier);
  h.globalIasPct = snap.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = snap.deploySpeedPct;
  h.globalFcrPct = snap.globalFcrPct;
  h.globalFhrPct = snap.globalFhrPct;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, snap.manaReservationEfficiency ?? 0));
  if (h.activeAuraId) {
    const baseRatio = h.activeAuraId === 'sec_5a_blessing' ? 0.15 : 0.20;
    h.reservedMana = Math.floor(h.maxMana * baseRatio * (1 - h.manaReservationEfficiency));
    h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
  }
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
  if (world.build.secondary.kind !== 'none') {
    const passives = evaluateWorldSecondaryPassivesV43(world);
    h.manaRegenPerSec += passives.resonanceManaRegenFlat;
    h.lifeRegenPerSec += passives.resonanceLifeRegenFlat;
    h.physDrPct = Math.min(0.5, h.physDrPct + passives.pressureMitigationBonus);
    if (passives.stage3ConversionEdges.length > 0) h.stage3Conversions = [...passives.stage3ConversionEdges];
    refreshInheritanceGearBonusesV4(world, evaluateSkillPoolsV4(world.build, h.softSkills));
  }
  syncActiveCompanionStatsOnLoadoutChangeV43(world);
  _worldSyncMemoV43.set(world, {
    snap, compKey, buildRef: world.build, buildSig, activeAuraId: h.activeAuraId ?? null, difficulty: curDiff, companionsLen: world.companions.length,
  });
}
