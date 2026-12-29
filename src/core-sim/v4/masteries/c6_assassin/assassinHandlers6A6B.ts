/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Class 6 Assassin Handlers: 6A 机关诡术 & 6B 凤凰武学
 * - 6A: L reloads `10 + floor(effLv/2) + (◆5 ? 2 : 0)` ammo & boosts next 2 sentry volleys by `+min(20%, 0.8%*effLv)`;
 *   R grants currently active mines `+min(12%, 0.5%*effLv)` detonation Fire pen (per-mine, detonation-only, never leaking
 *   to periodic pulses or subsequently deployed mines) & ◆5 free mine deploy (allowed on empty field);
 *   ◆10 -20F CD & Boss focus retarget (`retargeted6ATargetId` honored across P/Q detonation with dead-target fallback);
 *   ◆15 2.5s +18% deploySpeedPct.
 * - 6B: T grants 3s `+10% + 0.7%*(effLv-1)` dodge; ◆5 +1 Orb; ◆10 next Q +10% per-orb retain (<= 85% & >= 1 orb consumed);
 *   ◆15 cleanses chill/slow & boosts next Q kick finisher +15%.
 */

import type { PrimarySlotIdV4, Vec6 } from '../../contracts/index.js';
import { rollChanceV4 } from '../../foundation/rng.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import { computeGenericAttributeIncV4 } from '../../foundation/softCurves.js';
import { estimateRemainingScheduledPulsesV47 } from '../../math/dotAndPersistentContractsV47.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { detonatePersistentObjectLossyV4, repositionPersistentObjectV4, spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { computeTriggerCarrierBaseSumV48 } from '../../runtime/triggerEffectsV48.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { matchesPersistentKindForResonanceV44 } from '../secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  compute6AMinePenetrationPctV44,
  compute6AReloadAmmoV44,
  compute6ASentryVolleyBonusV44,
  compute6BDodgeBonusV44,
  grantTimedTacticalShieldV44,
} from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export function resolveAssassinConstructCapLimitV43(world: SimBattleWorldV4, isMineR: boolean): number {
  return assassinConstructCapV48(world.hero.constructCap, isMineR);
}

export function assassinConstructCapV48(rawCap = 6, isMineR: boolean): number {
  const baseLimit = isMineR ? 5 : 3;
  if (rawCap < 6) return Math.max(1, Math.min(rawCap, baseLimit));
  const capBonus = Math.max(0, rawCap - 6);
  return Math.min(9, baseLimit + capBonus);
}

export function canDetonateMineV48(w: SimBattleWorldV4, mine: SimBattleWorldV4['persistentObjects'][number], beforePulse = false): boolean {
  if (mine.kind !== 'mine' || mine.basePulseScalar <= 0) return false;
  // Manual preemption runs before this frame's pulse; the actual decision runs after it.
  const due = beforePulse && mine.nextTickFrame === w.frame;
  if (due && mine.remainingCharges === 1 && w.enemies.some(e => e.life > 0 && Math.hypot(e.x - mine.pos.x, e.y - mine.pos.y) <= mine.radius)) return false;
  return estimateRemainingScheduledPulsesV47(mine, w.frame, due) > 0;
}

export function canCalibrate6AV48(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, beforePulse = false): boolean {
  return pools.activeBranch === 'R'
    ? pools.tacticalMilestoneTier >= 5 || w.persistentObjects.some(o => canDetonateMineV48(w, o, beforePulse))
    : w.persistentObjects.some(o => o.kind === 'sentry' && !o.terminationReason && o.endFrame > w.frame);
}

function buildFirePenVecV44(basePen: Vec6 | undefined, fireBonusPct: number): Vec6 | undefined {
  if (fireBonusPct <= 0) return basePen;
  return [
    basePen?.[0] ?? 0,
    (basePen?.[1] ?? 0) + fireBonusPct,
    basePen?.[2] ?? 0,
    basePen?.[3] ?? 0,
    basePen?.[4] ?? 0,
    basePen?.[5] ?? 0,
  ];
}

function resolve6APreferredTargetV44(world: SimBattleWorldV4, fallbackTarget: SimEnemyEntityV4): SimEnemyEntityV4 {
  const lockedId = world.hero.retargeted6ATargetId;
  if (!lockedId) return fallbackTarget;
  const locked = world.enemies.find((e) => e.id === lockedId && e.life > 0);
  if (locked) return locked;
  world.hero.retargeted6ATargetId = undefined;
  return fallbackTarget;
}

function spawn6AConstructInstanceV44(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  target: SimEnemyEntityV4,
  isMineR: boolean,
  capLimit: number,
  routeScale: number,
): void {
  const kind = isMineR ? 'mine' : 'sentry';
  const elemIdx = isMineR ? 1 : 3;
  const elemInc = 1 + (world.hero.globalIncByElement?.[elemIdx] ?? 0);
  const elemFlat = world.hero.spellAddedFlat?.[elemIdx] ?? 0;
  const awkMult = pools.awakeningUnlocked ? 1.25 : 1.0;
  const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;
  const attrBonus = world.hero.finalPermStats
    ? computeGenericAttributeIncV4(world.hero.finalPermStats, ['martial', 'spell']).totalAttributeInc * 0.55
    : 0;
  const baseScalar = (30 + world.build.level * 1.75 + pools.effectiveSlotLevels.P * 5.0 + (isMineR ? 10 : 0) + elemFlat * 0.72)
    * elemInc * (1 + attrBonus) * routeScale * awkMult * uBoost;
  const fastMineV48 = isMineR && getV48BalanceSwitches().r3Mechanist6ASoloSentry22AndMineRadius;
  spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
    uid: `${kind}_f${world.frame}_${world.nextEventSeq++}`, kind, ownerId: 'hero', carrierId: null,
    pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + (isMineR ? 160 : 180),
    periodFrames: isMineR ? (fastMineV48 ? 13 : 20) : 12, nextTickFrame: world.frame + (fastMineV48 ? 8 : 12),
    maxCountGroup: `6a_${kind}`, maxGroupInstances: capLimit,
    element: isMineR ? 'fire' : 'light', basePulseScalar: baseScalar,
    radius: isMineR && getV48BalanceSwitches().r3Mechanist6ASoloSentry22AndMineRadius ? 5.8 : 5, remainingCharges: isMineR ? 4 : 10, terminationReason: null,
    carrierBaseSumSnapshotV48: computeTriggerCarrierBaseSumV48(world, 'S'),
    sourcePenetration: world.hero.sourcePenetration,
  }, !isMineR, world.terminationsLog);
}

export const MECHANIST_TRAPS_6A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '6A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const isMineBlastR = pools.activeBranch === 'R';
    const capLimit = resolveAssassinConstructCapLimitV43(world, isMineBlastR);
    if (isMineBlastR) {
      const capBonus = Math.max(0, (world.hero.constructCap ?? 6) - 6);
      const blastThreshold = Math.min(capLimit, 3 + capBonus);
      const mines = world.persistentObjects.filter(o => canDetonateMineV48(world, o));
      if (pools.tacticalMilestoneTier >= 5 && mines.length === 0 && isReady('T')) {
        return { forcedSlot: 'T', reason: '6a_free_calibrate_mine_T' };
      }
      if (mines.length >= blastThreshold && mines.some((m) => !m.bonusDetonatePenetrationPct) && isReady('T')) {
        return { forcedSlot: 'T', reason: '6a_calibrate_mine_pen_T' };
      }
      if (mines.length >= blastThreshold && isReady('Q')) {
        return { forcedSlot: 'Q', reason: '6a_synchronized_mine_blast_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '6a_lay_mine_P' } : null;
    }

    const sentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
    if (sentries.length < capLimit && isReady('P')) {
      return { forcedSlot: 'P', reason: '6a_deploy_sentry_P' };
    }
    const wantSentryCalibrate = sentries.some(
      (s) => (s.endFrame - world.frame < 45) || (s.remainingCharges !== null && s.remainingCharges <= 3) || !(s.boostedPulsesRemaining),
    );
    if (sentries.length > 0 && wantSentryCalibrate && isReady('T')) {
      return { forcedSlot: 'T', reason: '6a_recalibrate_reload_sentries_T' };
    }
    if (isReady('Q')) return { forcedSlot: 'Q', reason: '6a_overload_sentries_Q' };
    return isReady('P') ? { forcedSlot: 'P', reason: '6a_maintain_sentry_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const firstAlive = (draft.targetId ? world.enemies.find((e) => e.id === draft.targetId && e.life > 0) : undefined)
      ?? world.enemies.find((e) => e.life > 0);
    if (!firstAlive) return draft;
    const preferredTarget = resolve6APreferredTargetV44(world, firstAlive);
    const isMineR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;
    const capLimit = resolveAssassinConstructCapLimitV43(world, isMineR);

    if (slot === 'P') {
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.0) / 1.0);
      spawn6AConstructInstanceV44(world, pools, preferredTarget, isMineR, capLimit, routeScale);
      return 'handled_instant';
    }

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      const effT = pools.effectiveSlotLevels.T;
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.24), 80);
      }
      const focusTarget = (tier >= 10 ? world.enemies.find((e) => e.life > 0 && e.isEliteOrBoss) : undefined) ?? preferredTarget;
      if (tier >= 10) world.hero.retargeted6ATargetId = focusTarget.id;
      if (tier >= 15) {
        world.hero.temp6ADeploySpeedBonusPct = 18;
        world.hero.temp6ADeploySpeedEndFrame = world.frame + 63;
      }
      if (isMineR) {
        const activeMines = world.persistentObjects.filter(o => canDetonateMineV48(world, o));
        if (tier >= 5 && activeMines.length < capLimit) {
          spawn6AConstructInstanceV44(world, pools, focusTarget, true, capLimit, pools.pqCrossSynergyMult.P);
        }
        const penBonus = compute6AMinePenetrationPctV44(effT);
        for (const m of world.persistentObjects) {
          if (canDetonateMineV48(world, m)) {
            repositionPersistentObjectV4(m, { x: focusTarget.x, y: focusTarget.y }, world.frame, world.terminationsLog);
            m.bonusDetonatePenetrationPct = penBonus;
          }
        }
        return 'handled_instant';
      }
      const reloadAmmo = compute6AReloadAmmoV44(effT, tier);
      const volleyMult = 1 + compute6ASentryVolleyBonusV44(effT);
      for (const s of world.persistentObjects) {
        if (s.kind === 'sentry' && s.terminationReason === null) {
          if (tier >= 10) repositionPersistentObjectV4(s, { x: focusTarget.x, y: focusTarget.y }, world.frame, world.terminationsLog);
          s.endFrame = Math.max(s.endFrame, world.frame + 150);
          s.remainingCharges = reloadAmmo;
          s.boostedPulsesRemaining = 2;
          s.boostedPulseMult = volleyMult;
        }
      }
      return 'handled_instant';
    }

    if (slot === 'Q' && isMineR) {
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.12), 55);
      }
      const mines = world.persistentObjects.filter(o => canDetonateMineV48(world, o));
      const qScale = 1 + pools.effectiveSlotLevels.Q * 0.04;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.45) / 1.45);
      const passives = evaluateWorldSecondaryPassivesV43(world);
      const mineResMult = matchesPersistentKindForResonanceV44(passives.activeResonanceId, 'mine')
        ? passives.resonanceFieldPulseMult
        : 1;
      const blastMult =
        qScale *
        routeScale *
        (1 + (world.hero.combatEffects?.fieldAndConstructInc ?? 0)) *
        mineResMult *
        passives.resonanceDetonateMult;
      for (const m of mines) {
        const rawMineBlast = detonatePersistentObjectLossyV4(m, world.frame, true, 0.85, world.terminationsLog) * blastMult;
        if (rawMineBlast <= 0) continue;
        const activeTarget = resolve6APreferredTargetV44(world, world.enemies.find((e) => e.life > 0) ?? preferredTarget);
        if (activeTarget.life <= 0) break;
        const detPen = buildFirePenVecV44(world.hero.sourcePenetration, m.bonusDetonatePenetrationPct ?? 0);
        applyConvertedSecondaryDamageV43(world, activeTarget, rawMineBlast, 'fire', detPen);
      }
      return 'handled_instant';
    }
    if (slot === 'Q' && !isMineR) {
      const sentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
      for (const s of sentries) {
        s.nextTickFrame = Math.min(s.nextTickFrame, world.frame + 1);
      }
      const waveMod6AL = getV48BalanceSwitches().r3Mechanist6ASoloSentry22AndMineRadius &&
        world.build.level > 52 && world.enemies.filter((e) => e.life > 0).length >= 2 ? 0.64 : 1;
      return {
        ...draft,
        targetId: preferredTarget.id,
        routeMultiplier: draft.routeMultiplier * (1 + sentries.length * 0.12) * uBoost * waveMod6AL,
      };
    }
    return { ...draft, targetId: preferredTarget.id, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};

export function requiredKickOrbs6BV48(branch: EvaluatedSkillPoolsV4['activeBranch']): number {
  return branch === 'R' ? 6 : branch === 'L' ? 2 : 1;
}

export const PHOENIX_MARTIAL_6B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '6B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const poiseExpired = (world.hero.poise6BDodgeEndFrame ?? 0) <= world.frame;
    const chilled = ((world.hero.chilledUntil ?? 0) > world.frame || (world.hero.slowedUntilFrame ?? 0) > world.frame) && pools.tacticalMilestoneTier >= 15;
    if ((poiseExpired || chilled) && isReady('T')) {
      return { forcedSlot: 'T', reason: '6b_focus_poise_T' };
    }
    const needOrbs = pools.activeBranch === 'R' ? 6 : 2;
    if (world.hero.secondaryResource >= needOrbs && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '6b_phoenix_kick_release_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '6b_gather_qi_claw_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      world.hero.poise6BDodgeBonus = compute6BDodgeBonusV44(pools.effectiveSlotLevels.T);
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.22), 80);
      }
      world.hero.poise6BDodgeEndFrame = world.frame + 75;
      if (tier >= 5) {
        world.hero.secondaryResource = Math.min(6, world.hero.secondaryResource + 1);
      }
      if (tier >= 10) {
        world.hero.pending6BOrbRetainBonus = 0.10;
      }
      if (tier >= 15) {
        world.hero.chilledUntil = 0;
        world.hero.slowedUntilFrame = 0;
        world.hero.pending6BKickFinisherMult = 1.15;
      }
      return 'handled_instant';
    }
    if (slot === 'Q') {
      const heldOrbs = world.hero.secondaryResource;
      const retainBonus = Math.max(0, evaluateWorldSecondaryPassivesV43(world).chargeRetainBonus);
      const tacRetain = world.hero.pending6BOrbRetainBonus ?? 0;
      world.hero.pending6BOrbRetainBonus = 0;
      const retainProb = Math.min(
        0.85,
        (pools.awakeningUnlocked ? 0.65 : 0.35) + pools.effectiveSlotLevels.U * 0.012 + retainBonus + tacRetain,
      );
      let retained = 0;
      let rng = world.rng;
      for (let i = 0; i < heldOrbs; i++) {
        const r = rollChanceV4(rng, 'triggerAndProc', retainProb);
        rng = r.streams;
        if (r.hit) retained += 1;
      }
      world.rng = rng;
      if (retained >= heldOrbs) retained = heldOrbs - 1;
      const actualConsumed = heldOrbs - retained;
      world.hero.secondaryResource = retained;
      world.hero.lastConsumedOrbs = actualConsumed;
      world.hero.lastRetainedOrbs = retained;

      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.08), 50);
      }
      const finisherMult = (world.hero.pending6BKickFinisherMult ?? 1) > 1 ? world.hero.pending6BKickFinisherMult! : 1;
      world.hero.pending6BKickFinisherMult = 1;
      const dualClawMult = world.hero.dualWieldWeapons
        ? (1 + Math.min(0.18, (world.hero.offHandLocalIasPct ?? 0) * 0.003 + Math.max(0, world.hero.weaponOffLocalEd ?? 0) * 0.08 + 0.06))
        : 1;
      const consumedScale = (1 + actualConsumed * (pools.awakeningUnlocked ? 0.28 : 0.20)) * uBoost * finisherMult * dualClawMult;
      return {
        ...draft,
        baseKind: 'K',
        committedStartupPaid: draft.committedStartupPaid + actualConsumed * 8,
        routeMultiplier: draft.routeMultiplier * consumedScale,
      };
    }
    const currentHand = world.hero.dualWieldWeapons ? world.hero.activeHandToggle : 'main';
    world.hero.activeHandToggle = world.hero.dualWieldWeapons ? (currentHand === 'main' ? 'off' : 'main') : 'main';
    return { ...draft, baseKind: 'W', activeHand: currentHand, routeMultiplier: draft.routeMultiplier * uBoost };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
  ): void {
    if (action.slot === 'P') {
      world.hero.secondaryResource = Math.min(6, world.hero.secondaryResource + 1);
    }
  },
};
