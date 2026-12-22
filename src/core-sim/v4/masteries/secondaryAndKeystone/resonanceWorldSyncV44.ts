/**
 * PerpetualDusk V4.4 (`V4.4-M01`) · Idempotent Resonance & Secondary World Delta Synchronizer
 * Ensures switching resonance (`S02-S03`) or town respec / route change without gear swap (`S11-S12`)
 * cleanly removes old resonance, conversion, companion, aura, and passive shield deltas with zero residual.
 */

import { ELEMENT_INDEX_V4, ZERO_VEC6, type Vec6 } from '../../contracts/index.js';
import type { CombatEffectsV41 } from '../../itemization/combatEffectsV41.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import type { EvaluatedSecondaryPassiveBonusesV4 } from './secondaryResonanceAndTransmute.js';

interface AppliedResonanceWorldDeltaV44 {
  incRef?: Vec6;
  penRef?: Vec6;
  incDelta: Vec6;
  penDelta: Vec6;
  manaRegenDelta: number;
  lifeRegenDelta: number;
  shieldDelta: number;
  armorDelta: number;
  blockDelta: number;
  dodgeDelta: number;
  manaShieldDelta: number;
  physDrDelta: number;
  iasDelta: number;
  fcrDelta: number;
  fhrDelta: number;
  deployDelta: number;
  critDelta: number;
  critMultiDelta: number;
  leechDelta: number;
  lohDelta: number;
  resvEffDelta: number;
  summonIasDelta: number;
  procChanceBonusDelta: number;
  chillDelta: number;
  poisonTickDelta: number;
  dodgeRecDelta: number;
  onBlockHealDelta: number;
  projSpeedDelta: number;
  trigCostRedDelta: number;
  heatDissDelta: number;
}

const ZERO_DELTA_V44: AppliedResonanceWorldDeltaV44 = Object.freeze({
  incDelta: ZERO_VEC6,
  penDelta: ZERO_VEC6,
  manaRegenDelta: 0,
  lifeRegenDelta: 0,
  shieldDelta: 0,
  armorDelta: 0,
  blockDelta: 0,
  dodgeDelta: 0,
  manaShieldDelta: 0,
  physDrDelta: 0,
  iasDelta: 0,
  fcrDelta: 0,
  fhrDelta: 0,
  deployDelta: 0,
  critDelta: 0,
  critMultiDelta: 0,
  leechDelta: 0,
  lohDelta: 0,
  resvEffDelta: 0,
  summonIasDelta: 0,
  procChanceBonusDelta: 0,
  chillDelta: 0,
  poisonTickDelta: 0,
  dodgeRecDelta: 0,
  onBlockHealDelta: 0,
  projSpeedDelta: 0,
  trigCostRedDelta: 0,
  heatDissDelta: 0,
});

const APPLIED_RES_DELTAS_V44 = new WeakMap<SimBattleWorldV4['hero'], AppliedResonanceWorldDeltaV44>();

function applyVec6Swap(base: Vec6 | undefined, prevRef: Vec6 | undefined, prevDelta: Vec6, nextDelta: Vec6): Vec6 {
  const clean = base
    ? (base === prevRef
        ? [0, 1, 2, 3, 4, 5].map((i) => base[i] - prevDelta[i])
        : [...base])
    : [0, 0, 0, 0, 0, 0];
  return [
    Math.max(0, clean[0] + nextDelta[0]),
    Math.max(0, clean[1] + nextDelta[1]),
    Math.max(0, clean[2] + nextDelta[2]),
    Math.max(0, clean[3] + nextDelta[3]),
    Math.max(0, clean[4] + nextDelta[4]),
    Math.max(0, clean[5] + nextDelta[5]),
  ];
}

function emptyCombatEffectsV44(): CombatEffectsV41 {
  return {
    chillBuildUpPct: 0,
    poisonFasterTickPct: 0,
    ailmentMagnitudePct: 0,
    dodgeRecoveryPct: 0,
    onBlockHealFlat: 0,
    projectileSpeedPct: 0,
    triggerManaCostReductionPct: 0,
    heatGenEfficiencyPct: 0,
    heatDissipationPct: 0,
    fieldAndConstructInc: 0,
  };
}

function rescaleLivePersistentObjectsOnIncChange(
  world: SimBattleWorldV4,
  prevIncBeforeRes: Vec6,
  prevResInc: Vec6,
  nextResInc: Vec6,
): void {
  for (const obj of world.persistentObjects) {
    if (obj.ownerId !== 'hero' || obj.terminationReason !== null) continue;
    const idx = ELEMENT_INDEX_V4[obj.element];
    const oldMult = Math.max(0.25, 1 + Math.max(0, prevIncBeforeRes[idx] + prevResInc[idx]));
    const newMult = Math.max(0.25, 1 + Math.max(0, prevIncBeforeRes[idx] + nextResInc[idx]));
    if (Math.abs(newMult - oldMult) > 1e-6) {
      (obj as { basePulseScalar: number }).basePulseScalar = obj.basePulseScalar * (newMult / oldMult);
    }
    (obj as { sourcePenetration?: Vec6 }).sourcePenetration = world.hero.sourcePenetration;
  }
}

function applyCombatEffectsAndTriggerDelta(
  world: SimBattleWorldV4,
  prev: AppliedResonanceWorldDeltaV44,
  next: AppliedResonanceWorldDeltaV44,
): void {
  const h = world.hero;
  const ce = h.combatEffects ? { ...h.combatEffects } : emptyCombatEffectsV44();
  ce.chillBuildUpPct = Math.max(0, ce.chillBuildUpPct - prev.chillDelta + next.chillDelta);
  ce.poisonFasterTickPct = Math.max(0, ce.poisonFasterTickPct - prev.poisonTickDelta + next.poisonTickDelta);
  ce.dodgeRecoveryPct = Math.max(0, ce.dodgeRecoveryPct - prev.dodgeRecDelta + next.dodgeRecDelta);
  ce.onBlockHealFlat = Math.max(0, ce.onBlockHealFlat - prev.onBlockHealDelta + next.onBlockHealDelta);
  ce.projectileSpeedPct = Math.max(0, ce.projectileSpeedPct - prev.projSpeedDelta + next.projSpeedDelta);
  ce.triggerManaCostReductionPct = Math.max(0, ce.triggerManaCostReductionPct - prev.trigCostRedDelta + next.trigCostRedDelta);
  ce.heatDissipationPct = Math.max(0, ce.heatDissipationPct - prev.heatDissDelta + next.heatDissDelta);
  h.combatEffects = ce;

  const procDiff = next.procChanceBonusDelta - prev.procChanceBonusDelta;
  if (Math.abs(procDiff) > 1e-6 && world.triggers.length > 0) {
    world.triggers = world.triggers.map((t) => ({
      ...t,
      baseChance: Math.min(0.95, Math.max(0.01, t.baseChance + procDiff)),
    }));
  }
}

export function applyIdempotentResonanceWorldDeltasV44(
  world: SimBattleWorldV4,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  freshStatsReset = false,
): void {
  const h = world.hero;
  const prev = freshStatsReset
    ? { ...ZERO_DELTA_V44, shieldDelta: APPLIED_RES_DELTAS_V44.get(h)?.shieldDelta ?? 0 }
    : (APPLIED_RES_DELTAS_V44.get(h) ?? ZERO_DELTA_V44);
  const rd = passives.resonanceDetail;

  const rawBaseInc: Vec6 = h.globalIncByElement
    ? (h.globalIncByElement === prev.incRef
        ? ([0, 1, 2, 3, 4, 5].map((i) => h.globalIncByElement![i] - prev.incDelta[i]) as unknown as Vec6)
        : h.globalIncByElement)
    : ZERO_VEC6;

  const cleanArmor = Math.max(0, (h.liveArmor ?? 0) - prev.armorDelta);
  const armorDelta = Math.round(cleanArmor * rd.armorPctBonus);
  const procBonus = Math.min(0.25, (passives.transmutedProcChanceBonus + rd.procChancePct) / 100);
  const physDrAdd = passives.pressureMitigationBonus + rd.physDrBonus;

  const nextInc = applyVec6Swap(h.globalIncByElement, prev.incRef, prev.incDelta, rd.elemInc);
  const nextPen = applyVec6Swap(h.sourcePenetration, prev.penRef, prev.penDelta, rd.elemPen);
  h.globalIncByElement = nextInc;
  h.sourcePenetration = nextPen;

  h.liveArmor = cleanArmor + armorDelta;
  h.manaRegenPerSec = Math.max(0, h.manaRegenPerSec - prev.manaRegenDelta + rd.manaRegenFlat);
  h.lifeRegenPerSec = Math.max(0, h.lifeRegenPerSec - prev.lifeRegenDelta + rd.lifeRegenFlat);
  h.shield = Math.min(h.maxLife, Math.max(0, h.shield - prev.shieldDelta) + rd.shieldBonusFlat);
  h.shieldBlockChance = Math.min(0.75, Math.max(0, (h.shieldBlockChance ?? 0) - prev.blockDelta) + rd.blockChanceBonus);
  h.dodgeChance = Math.min(0.60, Math.max(0, (h.dodgeChance ?? 0) - prev.dodgeDelta) + rd.dodgeChanceBonus);
  h.manaShieldRatio = Math.min(0.75, Math.max(0, (h.manaShieldRatio ?? 0) - prev.manaShieldDelta) + rd.manaShieldBonus);
  h.physDrPct = Math.min(0.50, Math.max(0, (h.physDrPct ?? 0) - prev.physDrDelta) + physDrAdd);
  h.globalIasPct = Math.max(0, (h.globalIasPct ?? 0) - prev.iasDelta + rd.iasPct);
  h.globalFcrPct = Math.max(0, (h.globalFcrPct ?? 0) - prev.fcrDelta + rd.fcrPct);
  h.globalFhrPct = Math.max(0, (h.globalFhrPct ?? 0) - prev.fhrDelta + rd.fhrPct);
  h.deploySpeedPct = Math.max(0, (h.deploySpeedPct ?? 0) - prev.deployDelta + rd.deploySpeedPct);
  h.globalCritChance = Math.min(0.80, Math.max(0, (h.globalCritChance ?? 0) - prev.critDelta) + rd.critChanceBonus);
  h.globalCritMultiBonus = Math.max(0, (h.globalCritMultiBonus ?? 0) - prev.critMultiDelta + rd.critMultiBonus);
  h.attackLeechRate = Math.max(0, (h.attackLeechRate ?? 0) - prev.leechDelta + rd.attackLeechBonus);
  h.lifeOnHitFlat = Math.max(0, (h.lifeOnHitFlat ?? 0) - prev.lohDelta + rd.lifeOnHitBonus);
  h.manaReservationEfficiency = Math.min(0.60, Math.max(0, (h.manaReservationEfficiency ?? 0) - prev.resvEffDelta) + rd.manaReservationEffBonus);
  h.summonIasPct = Math.max(0, (h.summonIasPct ?? 0) - prev.summonIasDelta + rd.summonIasPct);
  h.stage3Conversions = passives.stage3ConversionEdges.length > 0 ? [...passives.stage3ConversionEdges] : undefined;

  const nextRec: AppliedResonanceWorldDeltaV44 = {
    incRef: nextInc,
    penRef: nextPen,
    incDelta: rd.elemInc,
    penDelta: rd.elemPen,
    manaRegenDelta: rd.manaRegenFlat,
    lifeRegenDelta: rd.lifeRegenFlat,
    shieldDelta: rd.shieldBonusFlat,
    armorDelta,
    blockDelta: rd.blockChanceBonus,
    dodgeDelta: rd.dodgeChanceBonus,
    manaShieldDelta: rd.manaShieldBonus,
    physDrDelta: physDrAdd,
    iasDelta: rd.iasPct,
    fcrDelta: rd.fcrPct,
    fhrDelta: rd.fhrPct,
    deployDelta: rd.deploySpeedPct,
    critDelta: rd.critChanceBonus,
    critMultiDelta: rd.critMultiBonus,
    leechDelta: rd.attackLeechBonus,
    lohDelta: rd.lifeOnHitBonus,
    resvEffDelta: rd.manaReservationEffBonus,
    summonIasDelta: rd.summonIasPct,
    procChanceBonusDelta: procBonus,
    chillDelta: rd.chillBuildUpPct,
    poisonTickDelta: rd.poisonFasterTickPct,
    dodgeRecDelta: rd.dodgeRecoveryPct,
    onBlockHealDelta: rd.onBlockHealFlat,
    projSpeedDelta: rd.projectileSpeedPct,
    trigCostRedDelta: rd.triggerManaCostRedPct,
    heatDissDelta: rd.heatDissipationPct,
  };
  applyCombatEffectsAndTriggerDelta(world, prev, nextRec);
  rescaleLivePersistentObjectsOnIncChange(world, rawBaseInc, prev.incDelta, rd.elemInc);
  APPLIED_RES_DELTAS_V44.set(h, nextRec);
}

export function purgeRevokedSecondaryEntitiesAndAurasV44(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
): void {
  const inhId = pools.secondaryIdentityUnlocked && pools.inheritanceMilestoneTier > 0
    ? (world.build.secondary.inheritanceChoiceId ?? '')
    : '';
  if (inhId !== '2a_inh_undead') {
    world.companions = world.companions.filter((u) => !String(u.uid ?? '').startsWith('sec_undead_'));
  }
  if (inhId !== '5a_inh_blessing' && world.hero.activeAuraId === 'sec_5a_blessing') {
    world.hero.activeAuraId = null;
    world.hero.reservedMana = 0;
  }
  if (!pools.secondaryIdentityUnlocked) {
    world.triggers = world.triggers.filter((t) => !t.triggerId.startsWith('inh_') && t.triggerId !== '1a_inh_lightning_proc' && t.triggerId !== '1b_inh_evocation');
  }
}
