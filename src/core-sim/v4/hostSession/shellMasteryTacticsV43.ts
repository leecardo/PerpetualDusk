/**
 * PerpetualDusk V4.6 (`v4.6.0`) · Pure Zero-DOM 21-Mastery Live Tactical Snapshot & Rotation Selector
 */

import type { ElementV4, MasteryIdV4 } from '../contracts/index.js';
import { computeMerged1AManaShieldRatioV43 } from '../masteries/c1_elementalist/thunderArcana1A.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { getV48BalanceSwitches } from '../foundation/v48BalanceSwitches.js';
import { computeMerged4AParryChanceV43 } from '../masteries/c4_bloodsworn/twinAndBlood4A4B.js';
import { resolveAssassinConstructCapLimitV43 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { can3ABreakOverheatWithTacticV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { resolveInheritedTSlotReplacementV43 } from '../runtime/actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { captureLiveDoTMasterySnapV47, type LiveDoTMasterySnapV47 } from '../runtime/dotTacticsAndCatalysisV47.js';
import { computeUsedSummonCapacityV4 } from '../runtime/unitsAndCorpses.js';
import type { ClassSkillDecisionV4, HotbarSkillSlotKey } from './shellClassCombatLoopsV4.js';
import {
  captureLiveTriMasterySnapV46,
  decideTriMasteryHeroSkillV46,
  type LiveTriMasterySnapV46,
} from './shellTriMasteryTacticsV46.js';

export type TacticalPostureV43 = 'speed' | 'balanced' | 'survival';

export interface LiveMasteryTacticalSnapV43 {
  readonly masteryId: MasteryIdV4;
  readonly branch: 'none' | 'L' | 'R';
  readonly awakened: boolean;
  readonly effT: number;
  readonly tacTier: 0 | 5 | 10 | 15;
  readonly hpRatio: number;
  readonly manaRatio: number;
  readonly secRes: number;
  readonly secResMax: number;
  readonly activeAuraId: string | null;
  readonly manaShieldReady: boolean;
  readonly absorbShieldReady: boolean;
  readonly stormShieldReady: boolean;
  readonly gravityWardReady: boolean;
  readonly consecrationReady: boolean;
  readonly shadowFadeReady: boolean;
  readonly qiCycleReady: boolean;
  readonly huntersMarkReady: boolean;
  readonly elemBuildStacks: number;
  readonly hasInheritedT: boolean;
  readonly last1BElem: ElementV4 | null;
  readonly hasPending1BPen: boolean;
  readonly shockStacks: number;
  readonly hasPending1ARefract: boolean;
  readonly isSingleEnemy: boolean;
  readonly hasEliteOrBoss: boolean;
  readonly targetMarkedPrey: boolean;
  readonly targetHasBleed: boolean;
  readonly poisonStacks: number;
  readonly corpsesAvailable: number;
  readonly hasBlightCatalyst2B: boolean;
  readonly summonRosterFull: boolean;
  readonly summonNeedsHeal: boolean;
  readonly activeUndeadCount: number;
  readonly hasSacrifice2A: boolean;
  readonly hasFreeRecruit2A: boolean;
  readonly canBreakOverheat3A: boolean;
  readonly qRageNeed4A: number;
  readonly beastCount: number;
  readonly beastDownedCount: boolean;
  readonly beastInjured60: boolean;
  readonly beastFrenzyActive8C?: boolean;
  readonly orbitCount: number;
  readonly hammerCount: number;
  readonly hammersDrifted: boolean;
  readonly constructCount: number;
  readonly realConstructCount: number;
  readonly constructCapLimit: number;
  readonly mineBlastThreshold: number;
  readonly sentryNeedsReload: boolean;
  readonly weaponParryReady: boolean;
  readonly cataclysmCount: number;
  readonly cataclysmHasWind: boolean;
  readonly cataclysmHasFire: boolean;
  readonly cataclysmDrifted: boolean;
  readonly calderaReadyDetonate: boolean;
  readonly triSnapV46?: LiveTriMasterySnapV46 | null;
  readonly dotSnapV47?: LiveDoTMasterySnapV47 | null;
}

function mirrorSecondaryResourceToShellHudV43(mId: MasteryIdV4, h: SimBattleWorldV4['hero'], c: any, chronicle: any): void {
  if (mId === '4A' || mId === '4C') {
    c.penitentRage = Math.round((h.secondaryResource / Math.max(1, h.secondaryResourceMax || 6)) * 100);
    if (mId === '4C') c.heavySlamStage = Math.min(3, h.secondaryResource);
  } else if (mId === '8B') {
    c.druidPrimalStacks = h.secondaryResource;
  } else if (mId === '2A') {
    chronicle.boneSupply = h.secondaryResource;
  }
}

export function captureLiveMasteryTacticalSnapV43(w: SimBattleWorldV4, c: any, chronicle: any): LiveMasteryTacticalSnapV43 {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const mId = w.build.primaryMasteryId;
  const branch = pools.activeBranch;
  const h = w.hero;
  const usableMana = Math.max(1, h.maxMana - (h.reservedMana ?? 0));
  const aliveEnemies = w.enemies.filter((e) => e.life > 0);
  const target = aliveEnemies[0];
  const hostTarget = Array.isArray(c?.enemies) ? c.enemies.find((e: any) => e && e.hp > 0) : null;
  const activeObjs = w.persistentObjects.filter((o) => o.terminationReason === null);
  const corpses = w.corpses.filter((o) => o.consumedByEventSeq === null && o.expireFrame > w.frame).length;
  mirrorSecondaryResourceToShellHudV43(mId, h, c, chronicle);

  const activeUndead = w.companions.filter((u) => u.category === 'Undead' && u.state === 'ACTIVE');
  const usedSummonCap = computeUsedSummonCapacityV4(w.companions);
  const targetSummonCap = mId === '2A' ? (branch === 'R' ? Math.min(h.summonCap, 4) : h.summonCap) : h.desiredSummonCapUsed;
  const healRatio = c?.gambitPreset === 'survival' ? 0.85 : 0.72;
  const canSacGolem = pools.awakeningUnlocked || pools.tacticalMilestoneTier >= 10;
  const hasSacrifice2A = mId === '2A' && pools.slotUnlocked.T && (w.build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) &&
    !resolveActiveInheritedTSlotMetaV44(w.build) && activeUndead.some((u) => u.role !== 'golem' || canSacGolem);

  const isMineR = mId === '6A' && branch === 'R';
  const constructCapLimit = mId === '6A' ? resolveAssassinConstructCapLimitV43(w, isMineR) : 3;
  const mineBlastThreshold = Math.min(constructCapLimit, 3);
  const constructs = activeObjs.filter((o) => o.kind === (isMineR ? 'mine' : 'sentry'));
  const sentryNeedsReload = !isMineR && constructs.some(
    (s) => (s.endFrame - w.frame < 40) || (s.remainingCharges !== null && s.remainingCharges <= 2) || !s.boostedPulsesRemaining,
  );
  const hammers = activeObjs.filter((o) => o.kind === 'hammer');
  const hammersDrifted = Boolean(target && hammers.length > 0 && Math.hypot(hammers[0].pos.x - target.x, hammers[0].pos.y - target.y) > 3.5);
  const catFields = activeObjs.filter((o) => o.maxCountGroup === '8a_cataclysm_fields');
  const cataclysmDrifted = Boolean(target && catFields.some((f) => Math.hypot(f.pos.x - target.x, f.pos.y - target.y) > f.radius * 0.8));
  const calderaRem = branch === 'R' && catFields.length === 1 ? (catFields[0].endFrame - w.frame) : 999;
  const targetParry4A = mId === '4A' ? computeMerged4AParryChanceV43(w, pools.effectiveSlotLevels.T) : 0;
  const targetMs1A = mId === '1A' ? computeMerged1AManaShieldRatioV43(w, pools.effectiveSlotLevels.U) : 0;
  const beasts = w.companions.filter((u) => u.category === 'Beast');

  return {
    masteryId: mId, branch, awakened: pools.awakeningUnlocked, effT: pools.effectiveSlotLevels.T,
    tacTier: pools.tacticalMilestoneTier,
    hpRatio: h.life / Math.max(1, h.maxLife), manaRatio: h.mana / usableMana,
    secRes: h.secondaryResource, secResMax: Math.max(1, h.secondaryResourceMax || 1),
    activeAuraId: h.hymnTrinityActiveV46 ? '5c_trinity_auras' : (h.activeAuraId ?? null),
    manaShieldReady: mId === '1A' ? (h.manaShieldRatio + 1e-6 >= targetMs1A) : true,
    absorbShieldReady: (c?.hero?.absorbShield || h.shield || 0) > 10,
    stormShieldReady: (c?.stormShieldTicks || 0) > 0,
    gravityWardReady: (c?.gravityWardTicks || 0) > 0,
    consecrationReady: (c?.consecrationTicks || 0) > 0,
    shadowFadeReady: (c?.shadowFadeTicks || 0) > 0 || (h.poise6BDodgeEndFrame ?? 0) > w.frame,
    qiCycleReady: (c?.qiCycleTicks || 0) > 0,
    huntersMarkReady: (hostTarget?.huntersMarkTicks || 0) > 0 || (h.pending7BTetherActionsQuota ?? 0) > 0,
    elemBuildStacks: Number(c?.elemBuildStacks || 0),
    hasInheritedT: Boolean(resolveInheritedTSlotReplacementV43(w)),
    last1BElem: h.lastCastElement ?? null,
    hasPending1BPen: (h.pending1BPhasePenetration ?? 0) > 0,
    shockStacks: target?.shockStacks ?? 0,
    hasPending1ARefract: (h.pending1ASingleRefractQuota ?? 0) > 0,
    isSingleEnemy: aliveEnemies.length === 1,
    hasEliteOrBoss: aliveEnemies.some((e) => Boolean(e.isEliteOrBoss)),
    targetMarkedPrey: Boolean(target?.markedPrey) && (target?.preyMarkEndFrame === undefined || target.preyMarkEndFrame > w.frame),
    targetHasBleed: Boolean(target?.ailments.some((a) => a.element === 'phys')),
    poisonStacks: target?.ailments.filter((a) => a.element === 'poison').length ?? 0,
    corpsesAvailable: corpses,
    hasBlightCatalyst2B: (h.blightCatalystMult ?? 0) > 0 && w.frame < (h.blightCatalystEndFrame ?? 0),
    summonRosterFull: mId === '2A' && branch === 'R' ? activeUndead.some((u) => u.role === 'golem') : usedSummonCap >= targetSummonCap,
    summonNeedsHeal: activeUndead.some((u) => u.life < u.maxLife * healRatio),
    activeUndeadCount: activeUndead.length,
    hasSacrifice2A,
    hasFreeRecruit2A: branch !== 'R' && (h.free2ARecruitBoneUntilFrame ?? 0) > w.frame,
    canBreakOverheat3A: can3ABreakOverheatWithTacticV44(w, pools),
    qRageNeed4A: (h.whirlwind4ARageDiscountEndFrame ?? 0) > w.frame ? 3 : 4,
    beastCount: beasts.length, beastDownedCount: beasts.some((u) => u.state === 'DOWNED_IN_PLACE'),
    beastInjured60: beasts.some((u) => u.state === 'ACTIVE' && u.life < u.maxLife * 0.60),
    beastFrenzyActive8C: beasts.some((u) => u.state === 'ACTIVE') && beasts.filter((u) => u.state === 'ACTIVE').every((u) => (u.frenzyIasEndFrame ?? 0) > w.frame),
    orbitCount: activeObjs.filter((o) => o.kind === 'orbit').length,
    hammerCount: hammers.length, hammersDrifted,
    constructCount: Math.max(constructs.length, Number(chronicle?.activeSentries || 0)),
    realConstructCount: constructs.length,
    constructCapLimit, mineBlastThreshold, sentryNeedsReload,
    weaponParryReady: mId === '4A' ? (h.weaponParryChance + 1e-6 >= targetParry4A && (h.life >= h.maxLife * 0.65 || (h.parry4AWindowEndFrame ?? 0) > w.frame)) : true,
    cataclysmCount: catFields.length, cataclysmHasWind: catFields.some((f) => f.element === 'phys'),
    cataclysmHasFire: catFields.some((f) => f.element === 'fire'), cataclysmDrifted, calderaReadyDetonate: calderaRem > 0 && calderaRem <= 45,
    triSnapV46: captureLiveTriMasterySnapV46(w),
    dotSnapV47: captureLiveDoTMasterySnapV47(w, pools),
  };
}

const pick = (skKey: HotbarSkillSlotKey, targetCount: number, damageMult: number): ClassSkillDecisionV4 => ({ skKey, targetCount, damageMult });

function decideCasterMasteryV43(s: LiveMasteryTacticalSnapV43, fast: boolean, safe: boolean, legal: (key: HotbarSkillSlotKey) => boolean): ClassSkillDecisionV4 | null {
  switch (s.masteryId) {
    case '1A': {
      if (!s.manaShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.0);
      if (s.hasInheritedT && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      const wantShock = s.tacTier >= 5 ? 3 : 2;
      const wantLoneRefract = s.tacTier >= 15 && s.isSingleEnemy && !s.hasPending1ARefract;
      if ((s.shockStacks < wantShock || wantLoneRefract) && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      if (s.shockStacks < 3 && legal('static_field')) return pick('static_field', 2, 1.08);
      if (s.manaRatio > (fast ? 0.24 : safe ? 0.42 : 0.32) && legal('chain_light')) return pick('chain_light', 4, 1.38);
      return legal('static_field') ? pick('static_field', 2, 1.08) : null;
    }
    case '1B': {
      const primed1B = s.last1BElem !== null || s.elemBuildStacks > 0;
      if (primed1B && !s.stormShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.0);
      if (s.hasInheritedT && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      if (s.branch === 'R') {
        if (!s.hasPending1BPen && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
        if (!s.stormShieldReady && s.elemBuildStacks === 0 && legal('static_field')) return pick('static_field', 2, 1.1);
        return legal('chain_light') ? pick('chain_light', 4, 1.42) : (legal('static_field') ? pick('static_field', 2, 1.1) : null);
      }
      if ((s.last1BElem === 'fire' || (s.stormShieldReady && !s.consecrationReady)) && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      if (s.last1BElem === 'cold' && legal('chain_light')) return pick('chain_light', 4, 1.38);
      return legal('static_field') ? pick('static_field', 2, 1.1) : (legal('chain_light') ? pick('chain_light', 4, 1.38) : null);
    }
    case '2A': {
      if (s.activeUndeadCount >= 1 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.02);
      if (s.hasInheritedT && legal('curse_lr')) return pick('curse_lr', 3, 1.06);
      if (s.hasSacrifice2A && s.activeUndeadCount >= (s.branch === 'R' ? 1 : 2) && legal('curse_lr')) return pick('curse_lr', 4, 1.35);
      if ((s.summonNeedsHeal || (s.activeUndeadCount >= 1 && !s.consecrationReady)) && !s.hasSacrifice2A && legal('curse_lr')) return pick('curse_lr', 2, 1.04);
      if (!s.summonRosterFull) {
        return ((s.secRes >= 1 || s.hasFreeRecruit2A) && legal('chain_light')) ? pick('chain_light', 3, 1.3) : (legal('static_field') ? pick('static_field', 2, 1.06) : null);
      }
      return legal('chain_light') ? pick('chain_light', 4, 1.42) : (legal('static_field') ? pick('static_field', 2, 1.06) : null);
    }
    case '2B': {
      if (s.poisonStacks >= 1 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.02);
      if (s.hasInheritedT && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      if (s.branch === 'L') {
        const pKey: TacticalPostureV43 = fast ? 'speed' : safe ? 'survival' : 'balanced';
        const readyCat = s.dotSnapV47?.plagueReady ? s.dotSnapV47.plagueReady[pKey] : s.poisonStacks >= (fast ? 2 : 3);
        if (readyCat && !s.hasBlightCatalyst2B && legal('curse_lr')) return pick('curse_lr', 3, 1.05);
        if (readyCat && legal('chain_light')) return pick('chain_light', 4, 1.44);
        if ((!readyCat || s.dotSnapV47?.plagueRefreshPrimary !== false) && legal('static_field')) return pick('static_field', 3, 1.08);
        return null;
      }
      if (s.corpsesAvailable > 0 && (s.hasBlightCatalyst2B || !legal('curse_lr')) && legal('chain_light')) return pick('chain_light', 4, 1.46);
      if (s.poisonStacks >= 1 && (s.corpsesAvailable === 0 || !s.hasBlightCatalyst2B) && legal('curse_lr')) return pick('curse_lr', 3, 1.05);
      return (s.corpsesAvailable > 0 && legal('chain_light')) ? pick('chain_light', 4, 1.46) : (legal('static_field') ? pick('static_field', 3, 1.08) : null);
    }
    case '3A': {
      if (s.canBreakOverheat3A && legal('curse_lr')) return pick('curse_lr', 3, 1.05);
      if (s.orbitCount < 2 && legal('light_bolt')) return pick('light_bolt', 3, 1.05);
      const rTuned = getV48BalanceSwitches().r2Astral3AROverheatAndTactics && s.branch === 'R';
      const trimHeat = s.branch === 'R' ? (s.secRes > 94 && !legal('chain_light')) : s.secRes >= 76;
      const wantFillerT = rTuned ? (s.hpRatio < 0.72 && !s.absorbShieldReady) : (s.secRes >= 45 && !s.consecrationReady);
      if ((s.hasInheritedT || trimHeat || wantFillerT) && legal('curse_lr')) return pick('curse_lr', 3, 1.05);
      const qHeat = s.branch === 'R' ? (fast ? 76 : 85) : (fast ? 42 : 48);
      return (s.secRes >= qHeat && legal('chain_light')) ? pick('chain_light', 4, 1.38) : (legal('static_field') ? pick('static_field', 2, 1.06) : null);
    }
    case '3B': {
      if (s.secRes >= 22 && !s.gravityWardReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if ((s.hasInheritedT || (s.secRes <= 80 && !s.consecrationReady)) && legal('curse_lr')) return pick('curse_lr', 3, 1.06);
      const qHeat = s.branch === 'R' ? (fast ? 68 : 75) : (fast ? 44 : 50);
      return (s.secRes >= qHeat && legal('chain_light')) ? pick('chain_light', 4, 1.62) : (legal('static_field') ? pick('static_field', 3, 1.08) : null);
    }
    default: return null;
  }
}

function decideMartialMasteryV43(s: LiveMasteryTacticalSnapV43, fast: boolean, safe: boolean, legal: (key: HotbarSkillSlotKey) => boolean): ClassSkillDecisionV4 | null {
  switch (s.masteryId) {
    case '4A': {
      if ((s.hasInheritedT || !s.weaponParryReady) && legal('curse_lr')) return pick('curse_lr', 2, 1.06);
      if (s.secRes >= 2 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      return (s.secRes >= s.qRageNeed4A && legal('chain_light')) ? pick('chain_light', 4, 1.45) : (legal('static_field') ? pick('static_field', 2, 1.1) : null);
    }
    case '4B': {
      if (s.targetHasBleed && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if ((s.hasInheritedT || s.hpRatio < 0.78 || (s.targetHasBleed && !s.consecrationReady)) && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      const pKey: TacticalPostureV43 = fast ? 'speed' : safe ? 'survival' : 'balanced';
      const okQ = s.dotSnapV47?.bleedSelect ? s.dotSnapV47.bleedSelect[pKey] : (s.targetHasBleed && s.hpRatio > (s.branch === 'R' ? (fast ? 0.24 : 0.28) : (fast ? 0.36 : safe ? 0.50 : 0.42)));
      return (okQ && legal('chain_light')) ? pick('chain_light', 4, 1.48) : (legal('static_field') ? pick('static_field', 2, 1.12) : null);
    }
    case '4C': {
      if (s.secRes >= 1 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if (s.secRes >= (s.branch === 'R' ? 3 : 2) && legal('chain_light')) return pick('chain_light', 4, s.branch === 'R' ? 1.65 : 1.42);
      return legal('curse_lr') ? pick('curse_lr', 3, 1.16) : (legal('static_field') ? pick('static_field', 3, 1.14) : null);
    }
    case '5A': {
      if (!s.activeAuraId && legal('light_bolt')) return pick('light_bolt', 2, 1.0);
      if ((s.hasInheritedT || (s.hammerCount > 0 && (s.hammersDrifted || (s.hammerCount >= 2 && !s.consecrationReady)))) && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
      if (s.hammerCount < (s.branch === 'R' ? 5 : (fast ? 2 : 3)) && legal('static_field')) return pick('static_field', 3, 1.14);
      return legal('chain_light') ? pick('chain_light', 4, 1.42) : (legal('static_field') ? pick('static_field', 3, 1.14) : null);
    }
    case '5B': {
      if (!s.activeAuraId && legal('light_bolt')) return pick('light_bolt', 2, 1.0);
      if ((s.branch === 'R' || s.hasInheritedT || !s.consecrationReady) && legal('curse_lr')) return pick('curse_lr', 3, 1.16);
      return (s.secRes >= (fast ? 1 : safe ? 3 : 2) && legal('chain_light')) ? pick('chain_light', 3, 1.52) : (legal('static_field') ? pick('static_field', 1, 1.22) : null);
    }
    case '6A': {
      if (s.branch === 'R') {
        if (s.constructCount >= (fast ? 2 : s.mineBlastThreshold) && legal('chain_light')) return pick('chain_light', 4, 1.48);
        const canEmptyFreeMine = s.tacTier >= 5 && s.realConstructCount === 0;
        if ((s.hasInheritedT || canEmptyFreeMine || (s.realConstructCount >= 1 && !s.shadowFadeReady)) && legal('curse_lr')) return pick('curse_lr', 3, 1.04);
        if (s.realConstructCount >= 1 && !s.qiCycleReady && legal('light_bolt')) return pick('light_bolt', 2, 1.05);
        return legal('static_field') ? pick('static_field', 3, 1.08) : null;
      }
      if (s.realConstructCount >= 2 && !s.qiCycleReady && legal('light_bolt')) return pick('light_bolt', 2, 1.05);
      if ((s.hasInheritedT || (s.realConstructCount >= 1 && (s.sentryNeedsReload || !s.shadowFadeReady))) && legal('curse_lr')) return pick('curse_lr', 3, 1.04);
      if (s.constructCount < s.constructCapLimit && legal('static_field')) return pick('static_field', 3, 1.08);
      return legal('chain_light') ? pick('chain_light', 4, 1.44) : (legal('static_field') ? pick('static_field', 3, 1.08) : null);
    }
    case '6B': {
      if ((s.hasInheritedT || !s.shadowFadeReady) && legal('curse_lr')) return pick('curse_lr', 2, 1.04);
      if (s.secRes >= 2 && !s.qiCycleReady && legal('light_bolt')) return pick('light_bolt', 2, 1.05);
      const needOrbs = s.branch === 'R' ? 6 : (fast ? 2 : safe ? 4 : 3);
      return (s.secRes >= needOrbs && legal('chain_light')) ? pick('chain_light', 4, 1.35 + s.secRes * 0.22) : (legal('static_field') ? pick('static_field', 2, 1.06) : null);
    }
    default: return null;
  }
}

function decideRangerDruidMasteryV43(s: LiveMasteryTacticalSnapV43, fast: boolean, safe: boolean, legal: (key: HotbarSkillSlotKey) => boolean): ClassSkillDecisionV4 | null {
  switch (s.masteryId) {
    case '7A': {
      if ((!s.targetMarkedPrey || s.hasInheritedT) && legal('curse_lr')) return pick('curse_lr', 3, 1.04);
      if (!s.qiCycleReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if (s.secRes >= (s.branch === 'R' ? 3 : (fast ? 1 : 2)) && legal('chain_light')) return pick('chain_light', 4, 1.44);
      return legal('static_field') ? pick('static_field', 2, 1.12) : (legal('light_bolt') ? pick('light_bolt', 2, 1.04) : null);
    }
    case '7B': {
      if ((s.hasInheritedT || !s.huntersMarkReady) && legal('curse_lr')) return pick('curse_lr', 3, 1.06);
      if (!s.qiCycleReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if (s.secRes >= (fast ? 2 : 3) && legal('chain_light')) return pick('chain_light', 4, 1.44);
      return legal('static_field') ? pick('static_field', 2, 1.12) : (legal('light_bolt') ? pick('light_bolt', 2, 1.04) : null);
    }
    case '8A': {
      if (s.cataclysmCount >= 1 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      const wantOverlap = s.branch !== 'R' && s.tacTier >= 10 && s.cataclysmCount > 0 && s.cataclysmHasWind !== s.cataclysmHasFire;
      if ((s.hasInheritedT || (s.cataclysmCount >= 1 && (s.cataclysmDrifted || wantOverlap || !s.consecrationReady))) && legal('curse_lr')) return pick('curse_lr', 3, 1.06);
      if (s.branch === 'R') {
        return ((s.cataclysmCount === 0 || s.calderaReadyDetonate) && legal('chain_light')) ? pick('chain_light', 4, 1.48) : (legal('static_field') ? pick('static_field', 3, 1.12) : null);
      }
      if (!s.cataclysmHasWind && legal('static_field')) return pick('static_field', 3, 1.12);
      if ((!s.cataclysmHasFire || s.cataclysmCount < 3) && legal('chain_light')) return pick('chain_light', 4, 1.44);
      return legal('static_field') ? pick('static_field', 3, 1.12) : null;
    }
    case '8B': {
      if (s.secRes >= 2 && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      if ((s.hasInheritedT || s.hpRatio < (safe ? 0.85 : 0.72) || (s.secRes >= 1 && !s.consecrationReady)) && legal('curse_lr')) return pick('curse_lr', 2, 1.08);
      return (s.secRes >= (fast ? Math.max(2, s.secResMax - 1) : s.secResMax) && legal('chain_light')) ? pick('chain_light', 4, 1.48) : (legal('static_field') ? pick('static_field', 2, 1.14) : null);
    }
    case '8C': {
      if (s.targetMarkedPrey && !s.absorbShieldReady && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
      const want8CT = s.hasInheritedT || (s.beastCount > 0 && (
        s.beastDownedCount || s.beastInjured60 || (s.tacTier >= 15 && s.hasEliteOrBoss && !s.beastFrenzyActive8C) ||
        (s.targetMarkedPrey && !s.consecrationReady && (s.hpRatio < 0.75 || (s.absorbShieldReady && !s.beastFrenzyActive8C)))
      ));
      if (want8CT && legal('curse_lr')) return pick('curse_lr', 2, 1.04);
      if (!s.targetMarkedPrey && legal('static_field')) return pick('static_field', 2, 1.05);
      return legal('chain_light') ? pick('chain_light', 4, 1.46) : (legal('static_field') ? pick('static_field', 2, 1.05) : null);
    }
    default: return null;
  }
}

export function decideMasteryAccurateHeroSkillV43(
  snap: LiveMasteryTacticalSnapV43,
  posture: TacticalPostureV43,
  legal: (key: HotbarSkillSlotKey) => boolean,
): ClassSkillDecisionV4 | null {
  if (snap.triSnapV46) return decideTriMasteryHeroSkillV46(snap.triSnapV46, posture, legal);
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  return decideCasterMasteryV43(snap, fast, safe, legal)
    ?? decideMartialMasteryV43(snap, fast, safe, legal)
    ?? decideRangerDruidMasteryV43(snap, fast, safe, legal);
}
