/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Secondary Mastery, Class Expertise & Directed Keystone Runtime Bridge
 */

import type { CharacterBuildSpecV4, CombatEventV4, FourAttrMapV41, Vec6 } from '../../contracts/index.js';
import { readCombatEffectsV41 } from '../../itemization/combatEffectsV41.js';
import type { FourAttributesV4 } from '../../progression/attributesAndCommand.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import type { FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
import { computeHeroSummonMultipliersV43, syncActiveCompanionStatsOnLoadoutChangeV43 } from '../../runtime/summonSyncV43.js';
import { recomputeHeroManaReservationV46 } from '../triMasteryStatusHelpersV46.js';
import { stepTriMasteryCrossClassFrameV46 } from './triMasteryCrossClassV46.js';
import {
  applyDirectedKeystoneOnActionV4, resolveActiveKeystoneConfigV4,
  stepDirectedKeystoneUpkeepPulseV43, sync7Plus8SingleWolfEntityV4,
} from './directedKeystoneRuntime.js';
import {
  attachSecondaryInheritanceOnInitV4, ensureMercenaryTimedReviveV4, stepSecondaryInheritanceCadenceV4,
} from './secondaryInheritanceRuntime.js';
import {
  EMPTY_SECONDARY_PASSIVES_V4, evaluateSecondaryResonanceAndTransmuteV4, type EvaluatedSecondaryPassiveBonusesV4,
} from './secondaryResonanceAndTransmute.js';

interface AppliedResonanceDeltasV44 {
  maxLifeDelta: number; manaRegen: number; lifeRegen: number; armorDelta: number; physDr: number;
  block: number; dodge: number; parry: number; manaShield: number; auraReserve: number;
  fcr: number; ias: number; deploy: number; critChance: number; critMulti: number;
  leechRate: number; loh: number; summonIas: number; incByElem: Vec6;
  ailmentMagPct: number; projSpeedPct: number; dualReactionPct: number;
  fourElemRes: number; maxResBonus: number; allPenPct: number; holyFlatEach: number;
  dotMitPct: number; curseResistPct: number; debuffedDmgRed: number; shield: number;
}

const APPLIED_RESONANCE_DELTAS_V44 = new WeakMap<SimBattleWorldV4['hero'], AppliedResonanceDeltasV44>();
const WORLD_PASSIVES_MEMO_V44 = new WeakMap<SimBattleWorldV4, {
  buildRef: CharacterBuildSpecV4; permArmor: number; cmdPerm: number;
  baseFcr: number; baseIas: number; baseDeploy: number; weaponMass: number;
  permResEff: number; permDodge: number; permParry: number;
  permStatsRef: FourAttrMapV41 | undefined; val: EvaluatedSecondaryPassiveBonusesV4;
}>();

function zeroDeltasV44(): AppliedResonanceDeltasV44 {
  return {
    maxLifeDelta: 0, manaRegen: 0, lifeRegen: 0, armorDelta: 0, physDr: 0,
    block: 0, dodge: 0, parry: 0, manaShield: 0, auraReserve: 0, fcr: 0, ias: 0, deploy: 0,
    critChance: 0, critMulti: 0, leechRate: 0, loh: 0, summonIas: 0,
    incByElem: [0, 0, 0, 0, 0, 0], ailmentMagPct: 0, projSpeedPct: 0, dualReactionPct: 0,
    fourElemRes: 0, maxResBonus: 0, allPenPct: 0, holyFlatEach: 0, dotMitPct: 0,
    curseResistPct: 0, debuffedDmgRed: 0, shield: 0,
  };
}

function addHolyFlatVec(base: Vec6 | undefined, delta: number): Vec6 | undefined {
  if (delta === 0) return base;
  const c = base ?? [0, 0, 0, 0, 0, 0];
  return [c[0], Math.max(0, c[1] + delta), c[2], Math.max(0, c[3] + delta), c[4], c[5]];
}

function unapplyResonanceDeltasFromHeroV44(h: SimBattleWorldV4['hero'], d: AppliedResonanceDeltasV44): void {
  const ratio = Math.min(1, Math.max(0, h.life / Math.max(1, h.maxLife)));
  const rawMaxLife = Math.max(60, h.maxLife - d.maxLifeDelta);
  h.maxLife = rawMaxLife;
  if (h.life > 0 && d.maxLifeDelta !== 0) h.life = Math.max(1, Math.min(rawMaxLife, Math.round(rawMaxLife * ratio)));
  h.manaRegenPerSec -= d.manaRegen; h.lifeRegenPerSec -= d.lifeRegen;
  h.liveArmor = Math.max(0, h.liveArmor - d.armorDelta);
  h.physDrPct = Math.max(0, (h.physDrPct ?? 0) - d.physDr);
  h.shieldBlockChance = Math.max(0, (h.shieldBlockChance ?? 0) - d.block);
  h.dodgeChance = Math.max(0, (h.dodgeChance ?? 0) - d.dodge);
  h.weaponParryChance = Math.max(0, (h.weaponParryChance ?? 0) - d.parry);
  h.manaShieldRatio = Math.max(0, (h.manaShieldRatio ?? 0) - d.manaShield);
  h.manaReservationEfficiency = Math.max(0, (h.manaReservationEfficiency ?? 0) - d.auraReserve);
  if (h.globalFcrPct !== undefined || d.fcr !== 0) h.globalFcrPct = (h.globalFcrPct ?? 0) - d.fcr;
  if (h.globalIasPct !== undefined || d.ias !== 0) h.globalIasPct = (h.globalIasPct ?? 0) - d.ias;
  if (h.deploySpeedPct !== undefined || d.deploy !== 0) h.deploySpeedPct = (h.deploySpeedPct ?? 0) - d.deploy;
  if (h.globalCritChance !== undefined || d.critChance !== 0) h.globalCritChance = (h.globalCritChance ?? 0) - d.critChance;
  if (h.globalCritMultiBonus !== undefined || d.critMulti !== 0) h.globalCritMultiBonus = (h.globalCritMultiBonus ?? 0) - d.critMulti;
  if (h.attackLeechRate !== undefined || d.leechRate !== 0) h.attackLeechRate = (h.attackLeechRate ?? 0) - d.leechRate;
  if (h.lifeOnHitFlat !== undefined || d.loh !== 0) h.lifeOnHitFlat = (h.lifeOnHitFlat ?? 0) - d.loh;
  h.summonIasPct = Math.max(0, (h.summonIasPct ?? 0) - d.summonIas);
  if (h.globalIncByElement) {
    const g = h.globalIncByElement;
    h.globalIncByElement = [g[0] - d.incByElem[0], g[1] - d.incByElem[1], g[2] - d.incByElem[2], g[3] - d.incByElem[3], g[4] - d.incByElem[4], g[5] - d.incByElem[5]];
  }
  if (h.combatEffects) {
    h.combatEffects = {
      ...h.combatEffects,
      ailmentMagnitudePct: h.combatEffects.ailmentMagnitudePct - d.ailmentMagPct,
      projectileSpeedPct: h.combatEffects.projectileSpeedPct - d.projSpeedPct,
      dualAilmentReactionPct: h.combatEffects.dualAilmentReactionPct - d.dualReactionPct,
    };
  }
  if (d.fourElemRes !== 0 && h.effectiveResistances) {
    const r = h.effectiveResistances;
    h.effectiveResistances = [r[0], r[1] - d.fourElemRes, r[2] - d.fourElemRes, r[3] - d.fourElemRes, r[4] - d.fourElemRes, r[5]];
  }
  if (d.maxResBonus !== 0 && h.maxResCaps) {
    const c = h.maxResCaps;
    h.maxResCaps = [c[0], c[1] - d.maxResBonus, c[2] - d.maxResBonus, c[3] - d.maxResBonus, c[4] - d.maxResBonus, c[5]];
  }
  if (d.allPenPct !== 0 && h.sourcePenetration) {
    const p = h.sourcePenetration;
    h.sourcePenetration = [p[0] - d.allPenPct, p[1] - d.allPenPct, p[2] - d.allPenPct, p[3] - d.allPenPct, p[4] - d.allPenPct, p[5] - d.allPenPct];
  }
  if (d.holyFlatEach !== 0) {
    h.spellAddedFlat = addHolyFlatVec(h.spellAddedFlat, -d.holyFlatEach);
    h.weaponMainLocalFlat = addHolyFlatVec(h.weaponMainLocalFlat, -d.holyFlatEach);
    if (h.weaponOffLocalFlat) h.weaponOffLocalFlat = addHolyFlatVec(h.weaponOffLocalFlat, -d.holyFlatEach);
  }
  if (d.dotMitPct !== 0) h.masteryDotMitigationPct = Math.max(0, (h.masteryDotMitigationPct ?? 0) - d.dotMitPct);
  if (d.curseResistPct !== 0) h.curseResistPct = Math.max(0, (h.curseResistPct ?? 0) - d.curseResistPct);
  if (d.debuffedDmgRed !== 0) h.debuffedEnemyDmgRedRatioV46 = Math.max(0, (h.debuffedEnemyDmgRedRatioV46 ?? 0) - d.debuffedDmgRed);
  h.shield = Math.max(0, h.shield - d.shield);
}

export function extractPermGearFromFinalStatsV43(finalPermStats: FourAttrMapV41 | undefined, allocated: FourAttributesV4): FourAttributesV4 | undefined {
  if (!finalPermStats) return undefined;
  return {
    str: Math.max(0, finalPermStats.str - (10 + allocated.str)),
    dex: Math.max(0, finalPermStats.dex - (10 + allocated.dex)),
    vit: Math.max(0, finalPermStats.vit - (10 + allocated.vit)),
    ene: Math.max(0, finalPermStats.ene - (10 + allocated.ene)),
  };
}

export function evaluateWorldSecondaryPassivesV43(world: SimBattleWorldV4): EvaluatedSecondaryPassiveBonusesV4 {
  const b = world.build;
  if (!b?.secondary || b.secondary.kind === 'none' || (b.secondaryPoints.r <= 0 && b.secondaryPoints.t <= 0)) return EMPTY_SECONDARY_PASSIVES_V4;
  const h = world.hero;
  const d = APPLIED_RESONANCE_DELTAS_V44.get(h);
  const rawArmor = Math.max(0, (h.liveArmor || 0) - (d?.armorDelta ?? 0));
  const permArmor = Math.max(rawArmor, 360 + Math.max(0, b.level - 1) * 14);
  const cmdPerm = typeof h.commandPerm === 'number' && Number.isFinite(h.commandPerm) ? Math.max(0, h.commandPerm) : Math.max(0, (h.summonCap - 6) * 20);
  const baseFcr = Math.max(0, (h.globalFcrPct ?? 0) - (d?.fcr ?? 0));
  const baseIas = Math.max(0, (h.globalIasPct ?? 0) - (d?.ias ?? 0)) + (h.mainHandLocalIasPct ?? 0);
  const baseDeploy = Math.max(0, (h.deploySpeedPct ?? 0) - (d?.deploy ?? 0));
  const weaponMass = h.weaponMainPhys ?? 0;
  const permResEff = Math.max(0, h.permGearManaReservationEfficiency ?? ((h.manaReservationEfficiency ?? 0) - (d?.auraReserve ?? 0)));
  const permDodge = Math.max(0, h.permGearDodgeChance ?? ((h.dodgeChance ?? 0) - (d?.dodge ?? 0)));
  const permParry = Math.max(0, h.permGearWeaponParryChance ?? ((h.weaponParryChance ?? 0) - (d?.parry ?? 0)));

  const prev = WORLD_PASSIVES_MEMO_V44.get(world);
  if (
    prev && prev.buildRef === b && prev.permArmor === permArmor && prev.cmdPerm === cmdPerm &&
    prev.baseFcr === baseFcr && prev.baseIas === baseIas && prev.baseDeploy === baseDeploy &&
    prev.weaponMass === weaponMass && prev.permResEff === permResEff &&
    prev.permDodge === permDodge && prev.permParry === permParry && prev.permStatsRef === h.finalPermStats
  ) return prev.val;

  const val = evaluateSecondaryResonanceAndTransmuteV4(b, cmdPerm, permArmor, {
    permGear: extractPermGearFromFinalStatsV43(h.finalPermStats, b.allocatedAttributes),
    fcr: baseFcr, ias: baseIas, deploySpeed: baseDeploy, weaponMass,
    permGearManaReservationEfficiency: permResEff, permGearDodgeChance: permDodge, permGearWeaponParryChance: permParry,
  });
  WORLD_PASSIVES_MEMO_V44.set(world, {
    buildRef: b, permArmor, cmdPerm, baseFcr, baseIas, baseDeploy, weaponMass,
    permResEff, permDodge, permParry, permStatsRef: h.finalPermStats, val,
  });
  return val;
}

function applyResonanceVectorsAndV46StatsV46(h: SimBattleWorldV4['hero'], p: EvaluatedSecondaryPassiveBonusesV4) {
  const rInc = p.resonanceIncByElement;
  if (rInc.some((v) => v !== 0)) {
    const cur = h.globalIncByElement ?? [0, 0, 0, 0, 0, 0];
    h.globalIncByElement = [cur[0] + rInc[0], cur[1] + rInc[1], cur[2] + rInc[2], cur[3] + rInc[3], cur[4] + rInc[4], cur[5] + rInc[5]];
  }
  const ailmentMagPct = (p.resonanceAilmentMult - 1) * 100 + p.transmutedPoisonBleedMagPct;
  const projSpeedPct = p.resonanceProjectileSpeedPct;
  const dualReactionPct = p.resonanceDualAilmentReactionPct;
  if (ailmentMagPct !== 0 || projSpeedPct !== 0 || dualReactionPct !== 0) {
    const baseFx = h.combatEffects ?? readCombatEffectsV41({});
    h.combatEffects = {
      ...baseFx,
      ailmentMagnitudePct: baseFx.ailmentMagnitudePct + ailmentMagPct,
      projectileSpeedPct: baseFx.projectileSpeedPct + projSpeedPct,
      dualAilmentReactionPct: baseFx.dualAilmentReactionPct + dualReactionPct,
    };
  }
  const fourElemRes = p.resonanceFourElemRes + p.transmutedFourElemRes;
  if (fourElemRes !== 0) {
    const cur = h.effectiveResistances ?? [0, 0, 0, 0, 0, 0];
    h.effectiveResistances = [cur[0], cur[1] + fourElemRes, cur[2] + fourElemRes, cur[3] + fourElemRes, cur[4] + fourElemRes, cur[5]];
  }
  const maxResBonus = p.resonanceMaxResBonus;
  if (maxResBonus !== 0) {
    const caps = h.maxResCaps ?? [50, 75, 75, 75, 75, 75];
    h.maxResCaps = [caps[0], Math.min(95, caps[1] + maxResBonus), Math.min(95, caps[2] + maxResBonus), Math.min(95, caps[3] + maxResBonus), Math.min(95, caps[4] + maxResBonus), caps[5]];
  }
  const allPenPct = p.transmutedAllElemPenPct;
  if (allPenPct !== 0) {
    const pen = h.sourcePenetration ?? [0, 0, 0, 0, 0, 0];
    h.sourcePenetration = [pen[0] + allPenPct, pen[1] + allPenPct, pen[2] + allPenPct, pen[3] + allPenPct, pen[4] + allPenPct, pen[5] + allPenPct];
  }
  const holyFlatEach = p.transmutedHolyFlatEach;
  if (holyFlatEach !== 0) {
    h.spellAddedFlat = addHolyFlatVec(h.spellAddedFlat, holyFlatEach);
    h.weaponMainLocalFlat = addHolyFlatVec(h.weaponMainLocalFlat, holyFlatEach);
    if (h.weaponOffLocalFlat || h.dualWieldWeapons) h.weaponOffLocalFlat = addHolyFlatVec(h.weaponOffLocalFlat, holyFlatEach);
  }
  const dotMitPct = (p.resonanceDotMitBonus + p.transmutedDotMitBonus) * 100;
  if (dotMitPct !== 0) h.masteryDotMitigationPct = (h.masteryDotMitigationPct ?? 0) + dotMitPct;
  const curseResistPct = p.resonanceCurseDurRedBonus * 100;
  if (curseResistPct !== 0) h.curseResistPct = (h.curseResistPct ?? 0) + curseResistPct;
  const debuffedDmgRed = p.resonanceDebuffedEnemyDmgRed;
  if (debuffedDmgRed !== 0) h.debuffedEnemyDmgRedRatioV46 = (h.debuffedEnemyDmgRedRatioV46 ?? 0) + debuffedDmgRed;
  return { ailmentMagPct, projSpeedPct, dualReactionPct, fourElemRes, maxResBonus, allPenPct, holyFlatEach, dotMitPct, curseResistPct, debuffedDmgRed };
}

function commitHeroResonanceDeltasV44(world: SimBattleWorldV4, p: EvaluatedSecondaryPassiveBonusesV4): AppliedResonanceDeltasV44 {
  const h = world.hero;
  const baseMaxLife = h.maxLife;
  const lifeRatio = Math.min(1, Math.max(0, h.life / Math.max(1, baseMaxLife)));
  const nextMaxLife = Math.max(60, Math.round(baseMaxLife * (1 + p.resonanceMaxLifePct)));
  const maxLifeDelta = nextMaxLife - baseMaxLife;
  h.maxLife = nextMaxLife;
  if (h.life > 0 && maxLifeDelta !== 0) h.life = Math.max(1, Math.min(nextMaxLife, Math.round(nextMaxLife * lifeRatio)));

  const baseArmor = h.liveArmor;
  const nextArmor = Math.max(0, Math.round(baseArmor * (1 + p.resonanceArmorPct)));
  h.liveArmor = nextArmor;
  const basePhysDr = h.physDrPct ?? 0; const nextPhysDr = Math.min(0.50, basePhysDr + p.pressureMitigationBonus);
  const baseBlock = h.shieldBlockChance ?? 0;
  const nextBlock = world.equipmentLoadout && world.equipmentLoadout.offHand?.category !== 'shield'
    ? 0 : Math.min(0.75, baseBlock + p.resonanceBlockBonus);
  const baseDodge = h.dodgeChance ?? 0; const nextDodge = Math.min(0.60, baseDodge + p.resonanceDodgeBonus);
  const baseParry = h.weaponParryChance ?? 0; const nextParry = Math.min(0.50, baseParry + p.resonanceParryBonus);
  const baseMs = h.manaShieldRatio ?? 0; const nextMs = Math.min(0.75, baseMs + p.resonanceManaShieldBonus);
  const baseResEff = h.manaReservationEfficiency ?? 0; const nextResEff = Math.min(0.60, baseResEff + p.resonanceAuraReserveBonus);

  h.manaRegenPerSec += p.resonanceManaRegenFlat; h.lifeRegenPerSec += p.resonanceLifeRegenFlat;
  h.physDrPct = nextPhysDr; h.shieldBlockChance = nextBlock; h.dodgeChance = nextDodge;
  h.weaponParryChance = nextParry; h.manaShieldRatio = nextMs; h.manaReservationEfficiency = nextResEff;
  recomputeHeroManaReservationV46(world, 0);

  if (p.resonanceFcrPct !== 0) h.globalFcrPct = (h.globalFcrPct ?? 0) + p.resonanceFcrPct;
  if (p.resonanceIasPct !== 0) h.globalIasPct = (h.globalIasPct ?? 0) + p.resonanceIasPct;
  if (p.resonanceDeployPct !== 0) h.deploySpeedPct = (h.deploySpeedPct ?? 0) + p.resonanceDeployPct;
  if (p.resonanceCritChanceBonus !== 0) h.globalCritChance = (h.globalCritChance ?? 0) + p.resonanceCritChanceBonus;
  if (p.resonanceCritMultiBonus !== 0) h.globalCritMultiBonus = (h.globalCritMultiBonus ?? 0) + p.resonanceCritMultiBonus;
  if (p.resonanceLeechRateBonus !== 0) h.attackLeechRate = (h.attackLeechRate ?? 0) + p.resonanceLeechRateBonus;
  if (p.resonanceLifeOnHitFlat !== 0) h.lifeOnHitFlat = (h.lifeOnHitFlat ?? 0) + p.resonanceLifeOnHitFlat;
  if (p.resonanceUnitIasPct !== 0) h.summonIasPct = (h.summonIasPct ?? 0) + p.resonanceUnitIasPct;

  const rInc = p.resonanceIncByElement;
  const vecStats = applyResonanceVectorsAndV46StatsV46(h, p);
  const prevShield = h.shield;
  const nextShield = Math.min(h.maxLife, prevShield + p.resonanceShieldBonus);
  h.shield = nextShield;
  return {
    maxLifeDelta, manaRegen: p.resonanceManaRegenFlat, lifeRegen: p.resonanceLifeRegenFlat,
    armorDelta: nextArmor - baseArmor, physDr: nextPhysDr - basePhysDr, block: nextBlock - baseBlock,
    dodge: nextDodge - baseDodge, parry: nextParry - baseParry, manaShield: nextMs - baseMs,
    auraReserve: nextResEff - baseResEff, fcr: p.resonanceFcrPct, ias: p.resonanceIasPct, deploy: p.resonanceDeployPct,
    critChance: p.resonanceCritChanceBonus, critMulti: p.resonanceCritMultiBonus,
    leechRate: p.resonanceLeechRateBonus, loh: p.resonanceLifeOnHitFlat, summonIas: p.resonanceUnitIasPct,
    incByElem: [rInc[0], rInc[1], rInc[2], rInc[3], rInc[4], rInc[5]],
    ...vecStats, shield: nextShield - prevShield,
  };
}

export function applyResonancePassivesToWorldHeroV44(world: SimBattleWorldV4, resetBaselineFromCurrent = false): EvaluatedSecondaryPassiveBonusesV4 {
  const h = world.hero;
  WORLD_PASSIVES_MEMO_V44.delete(world);
  const prevDeltas = APPLIED_RESONANCE_DELTAS_V44.get(h);
  if (!resetBaselineFromCurrent && prevDeltas) unapplyResonanceDeltasFromHeroV44(h, prevDeltas);
  else if (resetBaselineFromCurrent && prevDeltas) {
    if (prevDeltas.shield > 0) h.shield = Math.max(0, h.shield - prevDeltas.shield);
    if (prevDeltas.dotMitPct !== 0) h.masteryDotMitigationPct = Math.max(0, (h.masteryDotMitigationPct ?? 0) - prevDeltas.dotMitPct);
    if (prevDeltas.curseResistPct !== 0) h.curseResistPct = Math.max(0, (h.curseResistPct ?? 0) - prevDeltas.curseResistPct);
    if (prevDeltas.debuffedDmgRed !== 0) h.debuffedEnemyDmgRedRatioV46 = Math.max(0, (h.debuffedEnemyDmgRedRatioV46 ?? 0) - prevDeltas.debuffedDmgRed);
  }
  APPLIED_RESONANCE_DELTAS_V44.set(h, zeroDeltasV44());

  const passives = evaluateWorldSecondaryPassivesV43(world);
  h.stage3Conversions = passives.stage3ConversionEdges.length > 0 ? [...passives.stage3ConversionEdges] : undefined;
  const hasAnyDelta =
    Boolean(passives.activeResonanceId) || passives.pressureMitigationBonus > 0 || passives.resonanceUnitIasPct > 0 ||
    passives.transmutedAllElemPenPct > 0 || passives.transmutedDotMitBonus > 0 || passives.transmutedFourElemRes > 0 ||
    passives.transmutedHolyFlatEach > 0 || passives.transmutedPoisonBleedMagPct > 0;
  if (!hasAnyDelta) { recomputeHeroManaReservationV46(world, 0); return passives; }
  APPLIED_RESONANCE_DELTAS_V44.set(h, commitHeroResonanceDeltasV44(world, passives));
  return passives;
}

export function bootstrapSecondaryAndKeystoneWorldV4(world: SimBattleWorldV4, hasMercenaryRecruited = true): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const passives = applyResonancePassivesToWorldHeroV44(world, true);
  computeHeroSummonMultipliersV43(world);
  if (!world.keystoneConfig) world.keystoneConfig = resolveActiveKeystoneConfigV4(world, pools);
  attachSecondaryInheritanceOnInitV4(world, pools, hasMercenaryRecruited);
  if (passives.transmutedProcChanceBonus > 0 && world.triggers.length > 0) {
    const bonus = Math.min(0.25, passives.transmutedProcChanceBonus / 100);
    world.triggers = world.triggers.map((t) => ({ ...t, baseChance: Math.min(0.95, t.baseChance + bonus) }));
  }
  if (passives.unitLifeSurvivalBonus > 0) {
    const mult = 1 + Math.min(0.45, passives.unitLifeSurvivalBonus / 100);
    world.companions = world.companions.map((u) => {
      if (u.category !== 'Mercenary') return u;
      const nextMax = Math.round(u.maxLife * mult);
      return { ...u, maxLife: nextMax, life: nextMax };
    });
  }
  if (world.companions.some((u) => u.category === 'Beast' || u.category === 'Undead')) syncActiveCompanionStatsOnLoadoutChangeV43(world);
  sync7Plus8SingleWolfEntityV4(world, pools);
  stepTriMasteryCrossClassFrameV46(world, pools);
  return passives;
}

export function stepSecondaryFrameHooksV4(
  world: SimBattleWorldV4, lockTable: FrameResourceLockTableV4,
  events: CombatEventV4[], corpsePriorityOrder: 'hero_first' | 'construct_first' = 'hero_first',
): void {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  ensureMercenaryTimedReviveV4(world);
  sync7Plus8SingleWolfEntityV4(world, pools);
  stepSecondaryInheritanceCadenceV4(world, pools, lockTable, events, corpsePriorityOrder);
  stepTriMasteryCrossClassFrameV46(world, pools);
  stepDirectedKeystoneUpkeepPulseV43(world, pools, events);
}

export function applySecondaryPassivesToActionDraftV43(world: SimBattleWorldV4, draft: CreateActionParamsV4): CreateActionParamsV4 {
  const passives = evaluateWorldSecondaryPassivesV43(world);
  let borrowedBoost = 0;
  if (draft.slot === 'Q' && (world.hero.pendingBorrowedResourceQBoost ?? 0) > 0) {
    borrowedBoost = world.hero.pendingBorrowedResourceQBoost ?? 0;
    world.hero.pendingBorrowedResourceQBoost = 0;
    world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 1);
  }
  if ((draft.committedStartupPaid ?? 0) > 0 && passives.transmutedPostPayShieldFlat > 0) {
    world.hero.shield = Math.min(Math.round(world.hero.maxLife * 0.50), world.hero.shield + Math.round(passives.transmutedPostPayShieldFlat * 0.35));
  }
  const meleeThrowBonus = passives.resonanceMeleeThrowInc > 0 && (draft.tags.includes('melee') || draft.tags.includes('throwing') || draft.baseKind === 'W')
    ? passives.resonanceMeleeThrowInc : 0;
  return {
    ...draft, limitedChainBonus: passives.limitedChainBonus,
    routeMultiplier: draft.routeMultiplier * (1 + passives.resonanceIncDamage + meleeThrowBonus + Math.min(0.45, passives.transmutedHeroActionScalar / 250)) * (1 + borrowedBoost),
  };
}

export function applyDirectedKeystoneToActionDraftV43(world: SimBattleWorldV4, draft: CreateActionParamsV4, events: CombatEventV4[]): CreateActionParamsV4 {
  return applyDirectedKeystoneOnActionV4(world, evaluateSkillPoolsV4(world.build, world.hero.softSkills), draft, events);
}

export function decorateActionWithDirectedKeystoneV4(world: SimBattleWorldV4, draft: CreateActionParamsV4, events: CombatEventV4[]): CreateActionParamsV4 {
  return applyDirectedKeystoneToActionDraftV43(world, applySecondaryPassivesToActionDraftV43(world, draft), events);
}
