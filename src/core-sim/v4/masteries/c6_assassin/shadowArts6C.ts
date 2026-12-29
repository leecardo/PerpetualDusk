/**
 * PerpetualDusk V4.6 (M03) · 6C 暗影诡道 (Shadow Assassin) Runtime Handler
 * Implements Fade Conversion, Shadow Clone pre-mitigation direct-hit-only mimicry (`summonDamageInc` ignored),
 * dual-claw/dagger `-1F` Venom Lacerate (`poison` + `bleed` + Death Marks), dual-wield `1.0 + 0.65` Phantom Assault
 * + per-second unamplified Catalyst (`D * eta`), Mind Veil Step (`◆5 / ◆10 / ◆15`), and `exp_6_6C`.
 */

import type { CombatEventV4, PrimarySlotIdV4, Vec6 } from '../../contracts/index.js';
import { computeAttackFramesV4 } from '../../foundation/breakpoints.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import { resolveResistancesAndArmorV4 } from '../../math/defenseMitigation.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveCarrierAttackIasPctV43, resolveHeroEffectiveSpeedsV44 } from '../../runtime/actionTimingRouterV43.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import {
  grantTimedTacticalShieldV44,
  refundHeroManaWithLedgerV44,
  resolveEnemyTacticalVulnV44,
  resolveEnemyTargetResDebuffVecV44,
} from '../tacticalSlotMilestonesV44.js';
import { cleanseHeroAndMercDotsEachKindV46, hasHeroCurseOrDotAtLeastV46 } from '../triMasteryStatusHelpersV46.js';

function isDualClawOrDaggerEquippedV46(w: SimBattleWorldV4): boolean {
  const mh = w.equipmentLoadout?.mainHand?.category;
  const oh = w.equipmentLoadout?.offHand?.category;
  return (mh === 'claw' && oh === 'claw') || (mh === 'dagger' && oh === 'dagger');
}

function resolveHandWeaponPhysV46(w: SimBattleWorldV4, hand: 'main' | 'off' | undefined): number {
  if (hand === 'off') {
    return (w.hero.weaponOffPhys + (w.hero.weaponOffLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.weaponOffLocalEd ?? 0));
  }
  return (w.hero.weaponMainPhys + (w.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.weaponMainLocalEd ?? 0));
}

function resolvePreMitVecOnceAgainstEnemyV46(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, scaledPreMit: Vec6): number {
  const { plagueVuln, arcaneVuln } = resolveEnemyTacticalVulnV44(w.frame, enemy);
  const shockVuln = (enemy.shockStacks ?? 0) * 0.06;
  const sunderPhysVuln = enemy.sunderedArmor ? 0.18 : 0;
  const whVuln = (enemy.wildHunterVulnEndFrame ?? 0) > w.frame ? (enemy.wildHunterVulnPct ?? 0) : 0;
  const mit = resolveResistancesAndArmorV4({
    preMitByElement: scaledPreMit,
    attackerLevel: w.build.level,
    sunderAuthorized: w.hero.sunderAuthorized,
    sourcePenetration: w.hero.sourcePenetration,
    targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
    target: {
      isMonster: true,
      resistances: enemy.resistances,
      vulnerabilityByElement: [
        sunderPhysVuln + whVuln, plagueVuln + whVuln, whVuln,
        shockVuln + whVuln, plagueVuln + whVuln, arcaneVuln + whVuln,
      ],
      currentShield: 0,
      currentMana: 0,
      currentLife: enemy.life,
    },
  });
  const lost = Math.min(enemy.life, mit.totalMitigatedDamage);
  enemy.life = Math.max(0, enemy.life - lost);
  return lost;
}

function applyShadowCloneDirectMimicryAndAwkV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  action: ActiveActionInstanceV4,
  target: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  const clones = w.hero.shadowClonesV46;
  const clonesActive = Boolean(clones && w.frame < clones.endFrame && clones.count > 0);
  const lastHit = w.hero.lastSegmentDirectHitV46;
  if (!lastHit || lastHit.rootId !== action.rootId || lastHit.segment !== action.currentSegment) return;
  if (!clonesActive || !clones) return;

  const uLv = pools.slotUnlocked.U ? Math.max(1, pools.effectiveSlotLevels.U) : 0;
  const baseKappa = pools.activeBranch === 'L' ? 0.42 + 0.006 * uLv : 0.55 + 0.008 * uLv;
  const cloneInc = Math.max(0, w.hero.v46Stats?.shadowCloneDamageInc ?? 0);
  const isLoneWiredBoss = Boolean(w.hero.v41DefenseWired && w.hero.dualWieldWeapons && target.isEliteOrBoss && w.enemies.length === 1);
  const isSubGradDual = (w.hero.weaponMainPhys ?? 0) < 180 || !w.hero.v46Stats?.bleedActionAmpImmuneOnFade;
  const loneBossGuard = isLoneWiredBoss ? (isSubGradDual ? 0.08 : 0.28) : 1.0;
  const totalScale = clones.count * baseKappa * (1 + cloneInc) * loneBossGuard;
  if (totalScale > 0 && target.life > 0) {
    const scaledVec: Vec6 = [
      lastHit.preMitByElement[0] * totalScale, lastHit.preMitByElement[1] * totalScale,
      lastHit.preMitByElement[2] * totalScale, lastHit.preMitByElement[3] * totalScale,
      lastHit.preMitByElement[4] * totalScale, lastHit.preMitByElement[5] * totalScale,
    ];
    const dealt = resolvePreMitVecOnceAgainstEnemyV46(w, target, scaledVec);
    if (dealt > 0) {
      events.push({
        frame: w.frame, eventSeq: w.nextEventSeq++, rootId: action.rootId, parentEventId: null,
        kind: 'hit_resolved', actorId: 'shadow_clone_6c', targetId: target.id, baseKind: 'W',
        detail: `shadow_clone_mimic:${clones.count}`,
      });
    }
  }
  if (pools.awakeningUnlocked && lastHit.isCrit && w.frame >= (w.hero.awk6CCritIcdEndFrameV46 ?? 0)) {
    w.hero.awk6CCritIcdEndFrameV46 = w.frame + 12;
    const healEff = Math.max(0, w.hero.healEfficiencyMult ?? 1);
    w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.maxLife * 0.015 * healEff);
    refundHeroManaWithLedgerV44(w, 3, '6c_awk_eternal_nightfall_crit');
  }
}

function resolve6CPhantomAssaultHitV46(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  action: ActiveActionInstanceV4,
  target: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  const snap = world.hero.active6CQSnapshotV46;
  if (!snap || snap.rootId !== action.rootId) return;
  if (!snap.markConsumed) {
    snap.markConsumed = true;
    target.deathMarkStacks = 0;
    target.deathMarkEndFrame = 0;
  }
  if (snap.catalystDoneByTarget[target.id] || target.life <= 0) return;
  snap.catalystDoneByTarget[target.id] = true;

  let sumD = 0;
  for (const ail of target.ailments) {
    if (ail.remainingFrames > 0 && (ail.element === 'phys' || ail.element === 'poison')) {
      sumD += ail.unamplifiedBasePerSec;
    }
  }
  if (sumD <= 0) return;
  const slvlQ = Math.max(1, pools.effectiveSlotLevels.Q);
  const eta = Math.min(1.15, 0.45 + 0.02 * slvlQ) * (pools.activeBranch === 'R' ? 1.30 : 1.0);
  const halfCat = sumD * eta * 0.5;
  const dPhys = resolveSubEntityDamageAgainstEnemyV4(world, target, halfCat, 'phys', world.hero.sourcePenetration, true);
  const dPois = resolveSubEntityDamageAgainstEnemyV4(world, target, halfCat, 'poison', world.hero.sourcePenetration, true);
  target.life = Math.max(0, target.life - (dPhys + dPois));
  const isSubGrad6C = !(world.hero.v46Stats?.bleedActionAmpImmuneOnFade && world.hero.v46Stats?.crimsonArteryAutoPoisonOnBleed);
  if (!world.hero.dualWieldWeapons || (world.hero.v41DefenseWired && isSubGrad6C)) {
    const nbs = world.enemies
      .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 5.5)
      .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
      .slice(0, 2);
    for (const nb of nbs) {
      const nbP = resolveSubEntityDamageAgainstEnemyV4(world, nb, halfCat * 0.85, 'phys', world.hero.sourcePenetration, true);
      const nbV = resolveSubEntityDamageAgainstEnemyV4(world, nb, halfCat * 0.85, 'poison', world.hero.sourcePenetration, true);
      nb.life = Math.max(0, nb.life - (nbP + nbV));
    }
  }
  events.push({
    frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId, parentEventId: null,
    kind: 'hit_resolved', actorId: 'hero', targetId: target.id, baseKind: 'W', detail: '6c_phantom_catalyst',
  });
}

export const SHADOW_ARTS_6C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '6C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return null;

    const canCleanse =
      pools.tacticalMilestoneTier >= 5 &&
      hasHeroCurseOrDotAtLeastV46(world.hero.enemyStatusV46, 1, false, ['bleed', 'poison'], false);
    const clonesActive = Boolean(
      world.hero.shadowClonesV46 && world.frame < world.hero.shadowClonesV46.endFrame && world.hero.shadowClonesV46.count > 0,
    );
    const fadeMissing = !pools.awakeningUnlocked && !clonesActive && (world.hero.fade6CEndFrameV46 ?? 0) <= world.frame;
    const needInterrupt = world.enemies.some(
      (e) =>
        e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 4.5 &&
        (((e.nextAttackFrame ?? 999999) - world.frame <= 10 && (e.mindVeilInterruptCount ?? 0) < 2) ||
          (pools.tacticalMilestoneTier >= 10 && e.isEliteOrBoss && (e.mindVeilConfuseEndFrame ?? 0) <= world.frame)),
    );
    if ((canCleanse || fadeMissing || needInterrupt) && isReady('T')) {
      return { forcedSlot: 'T', reason: '6c_mind_veil_step_T' };
    }
    if (!clonesActive && isReady('U')) return { forcedSlot: 'U', reason: '6c_shadow_master_U' };
    const marks = (target.deathMarkEndFrame ?? 0) > world.frame ? (target.deathMarkStacks ?? 0) : 0;
    if (marks >= 3 && isReady('Q')) return { forcedSlot: 'Q', reason: '6c_phantom_assault_Q' };
    return isReady('P') ? { forcedSlot: 'P', reason: '6c_venom_lacerate_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const alive = world.enemies.filter((e) => e.life > 0);
    const target = (draft.targetId ? alive.find((e) => e.id === draft.targetId) : undefined) ?? alive[0];
    if (!target) return draft;

    if (slot === 'U') {
      const cnt = pools.activeBranch === 'L' ? 2 : 1;
      const seq = world.nextRootSeq++;
      const instanceIds = cnt === 2
        ? [`shadow_clone_${seq}_1`, `shadow_clone_${seq}_2`]
        : [`shadow_clone_${seq}_1`];
      world.hero.shadowClonesV46 = { count: cnt, endFrame: world.frame + 250, instanceIds };
      world.hero.shadowCloneSplashTakenMultV46 = 0.75;
      return 'handled_instant';
    }

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      world.hero.fade6CEndFrameV46 = world.frame + 150;
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.14), 75);
      }
      if (tier >= 5) {
        const cleaned = cleanseHeroAndMercDotsEachKindV46(world.hero.enemyStatusV46, 2, false, ['bleed', 'poison']);
        world.hero.enemyStatusV46 = cleaned.nextState;
        const prev = (target.deathMarkEndFrame ?? 0) > world.frame ? (target.deathMarkStacks ?? 0) : 0;
        target.deathMarkStacks = Math.min(5, prev + 2);
        target.deathMarkEndFrame = world.frame + 125;
      }
      if (tier >= 15) {
        world.hero.tempChillImmuneEndFrame = Math.max(world.hero.tempChillImmuneEndFrame ?? 0, world.frame + 100);
        world.hero.temp6CDodgeEndFrameV46 = world.frame + 100;
        world.hero.chilledUntil = 0;
        world.hero.slowedUntilFrame = 0;
      }
      const rawBlast = (32 + 3.0 * world.build.level + 4.2 * effT) * (1 + Math.max(0, world.hero.globalIncByElement?.[5] ?? 0));
      for (const e of alive) {
        if (Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
        applyConvertedSecondaryDamageV43(world, e, rawBlast, 'magic', world.hero.sourcePenetration);
        const ic = e.mindVeilInterruptCount ?? 0;
        const delay = Math.round((e.isEliteOrBoss ? 6 : 12) * Math.pow(0.5, Math.min(4, ic)));
        if (delay >= 1 && e.nextAttackFrame !== undefined) {
          e.nextAttackFrame += delay;
          e.mindVeilInterruptCount = ic + 1;
        }
        if (tier >= 10 && e.isEliteOrBoss) e.mindVeilConfuseEndFrame = world.frame + 100;
      }
      return 'handled_instant';
    }

    if (slot === 'Q') {
      const d = (target.deathMarkEndFrame ?? 0) > world.frame ? (target.deathMarkStacks ?? 0) : 0;
      const hasPoison = target.ailments.some((a) => a.element === 'poison' && a.remainingFrames > 0);
      const hasBleed = target.ailments.some((a) => a.element === 'phys' && a.remainingFrames > 0);
      const iDual = hasPoison && hasBleed ? 1 : 0;
      world.hero.active6CQSnapshotV46 = {
        rootId: draft.rootId, dMarks: d, iDual, markConsumed: false, catalystDoneByTarget: {},
      };
      const isDual = Boolean(world.hero.dualWieldWeapons);
      const routeMult = (draft.routeMultiplier / 1.45) * 1.18 * (1 + 0.09 * d) * (1 + 0.16 * iDual);
      return {
        ...draft, baseKind: 'W', activeHand: 'main', totalSegments: isDual ? 2 : 1, segmentWeight: 1.0, routeMultiplier: routeMult,
      };
    }

    const currentHand = world.hero.dualWieldWeapons ? world.hero.activeHandToggle : 'main';
    world.hero.activeHandToggle = world.hero.dualWieldWeapons ? (currentHand === 'main' ? 'off' : 'main') : 'main';
    const speeds = resolveHeroEffectiveSpeedsV44(world);
    const baseAtkFrames = computeAttackFramesV4(9, resolveCarrierAttackIasPctV43(speeds, 'W', currentHand));
    const rawFrames = Math.max(4, baseAtkFrames - (isDualClawOrDaggerEquippedV46(world) ? 1 : 0));
    const slowMult = Math.max(1, speeds.actionFrameMult ?? 1);
    const finalFrames = slowMult > 1 ? Math.max(1, Math.round(rawFrames * slowMult)) : rawFrames;
    const isLoneSubGradDual = world.hero.v41DefenseWired && world.hero.dualWieldWeapons &&
      ((world.hero.weaponMainPhys ?? 0) < 180 || !world.hero.v46Stats?.bleedActionAmpImmuneOnFade) && world.enemies.length === 1;
    const pMult = world.hero.v41DefenseWired && !world.hero.dualWieldWeapons ? 1.06 : (isLoneSubGradDual ? 0.96 : 1.0);
    return {
      ...draft, baseKind: 'W', activeHand: currentHand, totalActionFrames: finalFrames,
      windupFrames: Math.max(2, Math.floor(finalFrames / 2)), routeMultiplier: draft.routeMultiplier * 0.78 * pMult,
    };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    applyShadowCloneDirectMimicryAndAwkV46(world, pools, action, target, events);
    if (action.slot === 'Q') {
      resolve6CPhantomAssaultHitV46(world, pools, action, target, events);
      return;
    }
    if (action.slot !== 'P') return;

    const wPhys = resolveHandWeaponPhysV46(world, action.activeHand);
    const slvlP = Math.max(1, pools.effectiveSlotLevels.P);
    const synP = pools.pqCrossSynergyMult.P;
    const trim6CAil = (pfx: string) => {
      const own = target.ailments.filter((a) => a.instanceId.startsWith(pfx) && a.remainingFrames > 0);
      if (own.length >= 1) target.ailments = target.ailments.filter((a) => a.instanceId !== own[0].instanceId);
    };
    trim6CAil('6c_poison_');
    trim6CAil('6c_bleed_');
    target.ailments.push(
      {
        instanceId: `6c_poison_${world.frame}_${world.nextEventSeq++}`, element: 'poison',
        unamplifiedBasePerSec: (16 + 1.6 * world.build.level + 2.1 * slvlP + 0.22 * wPhys) * synP,
        remainingFrames: 100, dotMultiplier: 1.0,
      },
      {
        instanceId: `6c_bleed_${world.frame}_${world.nextEventSeq++}`, element: 'phys',
        unamplifiedBasePerSec: (14 + 1.4 * world.build.level + 1.8 * slvlP + 0.24 * wPhys) * synP,
        remainingFrames: 100, dotMultiplier: 1.0,
      },
    );
    const prevMarks = (target.deathMarkEndFrame ?? 0) > world.frame ? (target.deathMarkStacks ?? 0) : 0;
    target.deathMarkStacks = Math.min(5, prevMarks + 1);
    target.deathMarkEndFrame = world.frame + 125;
    const isSubGrad6C = !(world.hero.v46Stats?.bleedActionAmpImmuneOnFade && world.hero.v46Stats?.crimsonArteryAutoPoisonOnBleed);
    if (!world.hero.dualWieldWeapons || (world.hero.v41DefenseWired && isSubGrad6C)) {
      const nbs = world.enemies
        .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 5.5)
        .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
        .slice(0, 2);
      for (const nb of nbs) {
        const nbDmg = resolveSubEntityDamageAgainstEnemyV4(world, nb, (28 + 2.6 * world.build.level + 3.0 * slvlP + 0.55 * wPhys) * synP, 'poison', world.hero.sourcePenetration, true);
        nb.life = Math.max(0, nb.life - nbDmg);
      }
    }

    if (world.keystoneConfig?.adaptationId !== 'exp_6_6C' || world.hero.exp6LastPRootIdV46 === action.rootId) return;
    world.hero.exp6LastPRootIdV46 = action.rootId;
    const cnt = (world.hero.exp6PHitCountV46 ?? 0) + 1;
    if (cnt < 3) {
      world.hero.exp6PHitCountV46 = cnt;
      return;
    }
    world.hero.exp6PHitCountV46 = 0;
    const lastHit = world.hero.lastSegmentDirectHitV46;
    if (lastHit && lastHit.rootId === action.rootId && target.life > 0) {
      const kVec: Vec6 = [
        lastHit.preMitByElement[0] * 0.75, lastHit.preMitByElement[1] * 0.75,
        lastHit.preMitByElement[2] * 0.75, lastHit.preMitByElement[3] * 0.75,
        lastHit.preMitByElement[4] * 0.75, lastHit.preMitByElement[5] * 0.75,
      ];
      resolvePreMitVecOnceAgainstEnemyV46(world, target, kVec);
    }
    target.deathMarkStacks = Math.min(5, (target.deathMarkStacks ?? 0) + 1);
    target.deathMarkEndFrame = world.frame + 125;
    events.push({
      frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId, parentEventId: null,
      kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_exp_6_6C',
    });
  },
};
