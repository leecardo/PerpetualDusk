/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Second Batch of 6 Directed Cross-Class Loops
 * (`4B->2B`, `2A->4C`, `5A->8A`, `6B->1B`, `8B->4B`, `1B->3B`), `6C-R` (`+35%` & `16F` bleed-poison ICD)
 * Dual-Ailment Reactions, and V4.6 Secondary Inheritance Effective-Hit Hooks.
 */

import { applyOffenseDamageV48, settleOffenseV48, setHeroLifeV48 } from '../../runtime/settledEffectsV48.js';
import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4, type PrimarySlotIdV4, type Vec6 } from '../../contracts/index.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import { V47_TRIAL_CANDIDATES } from '../../math/dotAndPersistentContractsV47.js';
import { buildWorldSharedDoTDpsContextV47, execute4B2BSepticCatalysisHitV47, upsertCappedSameOriginAilmentV47 } from '../../runtime/dotTacticsAndCatalysisV47.js';
import { commitActiveResourceSpendV4 } from '../../math/resourceLedger.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { accumulateChill, resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameAilmentAndDefenseV43.js';
import { repositionPersistentObjectV4, spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import { grantTimedTacticalShieldV44 } from '../tacticalSlotMilestonesV44.js';
import { onTriMasteryCrossClassEffectiveHitV46 } from './triMasteryCrossClassV46.js';
import { onTriMasteryInheritanceEffectiveHitV46 } from './triMasterySecondaryV46.js';

function scaledRawV44(w: SimBattleWorldV4, effLv: number, elem: ElementV4, kScale: number, coeff: number): number {
  const inc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
  return Math.round((22 + w.build.level * 3.0 + effLv * 3.2) * coeff * (1 + inc) * kScale);
}

export function tryTriggerGearDualAilmentReactionV44(
  w: SimBattleWorldV4,
  target: SimEnemyEntityV4,
  postResByElement: Vec6 | undefined,
  events: CombatEventV4[],
): void {
  const is6CR = w.build.primaryMasteryId === '6C' && evaluateSkillPoolsV4(w.build, w.hero.softSkills).activeBranch === 'R';
  const pct = (w.hero.combatEffects?.dualAilmentReactionPct ?? 0) + (is6CR ? 35 : 0);
  if (pct <= 0 || target.life <= 0 || w.frame < (target.dualReactionIcdEndFrame ?? 0)) return;
  const hasBleed = target.ailments.some((a) => a.element === 'phys');
  const hasPoison = target.ailments.some((a) => a.element === 'poison');
  const hasFire = target.ailments.some((a) => a.element === 'fire') || (postResByElement?.[1] ?? 0) > 0;
  const hasShock = (target.shockStacks ?? 0) > 0 || ((postResByElement?.[3] ?? 0) > 0 && ((target.chilledUntil ?? 0) > w.frame || (target.chillProgress ?? 0) >= 35));
  const hasChill = (target.chilledUntil ?? 0) > w.frame || (target.chillProgress ?? 0) >= 35 || ((postResByElement?.[2] ?? 0) > 0 && (target.shockStacks ?? 0) > 0);
  let detail: string | null = null;
  let elem: ElementV4 = 'fire';
  if (hasPoison && hasFire) {
    detail = 'gear_dual_ailment_poison_fire';
    elem = 'fire';
  } else if (hasBleed && hasPoison) {
    detail = 'gear_dual_ailment_bleed_poison';
    elem = 'poison';
    target.gearDualDotAmpEndFrame = w.frame + 100;
  } else if (hasShock && hasChill) {
    detail = 'gear_dual_ailment_shock_chill';
    elem = 'light';
  }
  if (!detail) return;
  target.dualReactionIcdEndFrame = w.frame + (detail === 'gear_dual_ailment_bleed_poison' && is6CR ? 16 : 25);
  const raw = scaledRawV44(w, Math.max(1, Math.floor(w.build.level * 0.35)), elem, 1, 1.35 * (pct / 100));
  applyOffenseDamageV48(w, target, raw, elem, w.hero.sourcePenetration);
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: `dual_rx_${w.frame}`,
    parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail,
  });
}

function handleSepticFrenzyHit4B2BV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'tags' | 'rootId' | 'targetId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot === 'P') {
    const wepPhys = (w.hero.weaponMainPhys + (w.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + (w.hero.weaponMainLocalEd ?? 0)) * 0.14;
    upsertCappedSameOriginAilmentV47({
      target,
      incoming: {
        instanceId: `septic_poison_${w.frame}_${w.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: (18 + 1.7 * w.build.level + pools.effectiveSlotLevels.P * 1.8 + wepPhys) * kScale,
        remainingFrames: 125,
        dotMultiplier: 1.2,
      },
      originCategory: 'septic_pact_poison',
      maxCap: V47_TRIAL_CANDIDATES.boilingBlood4B.maxSepticPoisonStacks,
      dpsContext: buildWorldSharedDoTDpsContextV47(w, pools, target, false),
    });
  } else if (act.slot === 'Q') {
    execute4B2BSepticCatalysisHitV47(w, pools, act, target, kScale, events);
  }
  if (target.ailments.some((a) => a.element === 'phys' && a.remainingFrames > 0) && target.ailments.some((a) => a.element === 'poison' && a.remainingFrames > 0)) {
    target.septicDualAilmentEndFrame = w.frame + 125;
  }
}

function handleFrostfireMonkHit6B1BV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'rootId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot === 'P') {
    const nextPol = w.hero.frostfire6BPolarity === 'cold' ? 'fire' : 'cold';
    w.hero.frostfire6BPolarity = nextPol;
    if (nextPol === 'cold') {
      const dealtCold = applyOffenseDamageV48(w, target, scaledRawV44(w, pools.effectiveSlotLevels.P, 'cold', kScale, 0.38), 'cold', w.hero.sourcePenetration);
      accumulateChill(w, target, Math.max(25, dealtCold));
      target.chillProgress = (target.chillProgress ?? 0) + 25;
      if (target.chillProgress >= 100) {
        target.chillProgress -= 100;
        target.chilledUntil = Math.max(target.chilledUntil ?? 0, w.frame + 35);
      }
    } else {
      applyOffenseDamageV48(w, target, scaledRawV44(w, pools.effectiveSlotLevels.P, 'fire', kScale, 0.34), 'fire', w.hero.sourcePenetration);
      target.ailments.push({
        instanceId: `ff_ignite_${w.frame}_${w.nextEventSeq++}`,
        element: 'fire',
        unamplifiedBasePerSec: (16 + 1.5 * w.build.level + pools.effectiveSlotLevels.P * 1.5) * kScale,
        remainingFrames: 75,
        dotMultiplier: 1.25,
      });
    }
    return;
  }
  if (act.slot === 'Q' && w.hero.lastConsumedOrbs >= 1) {
    const orbs = w.hero.lastConsumedOrbs;
    const orbCoeff = 0.52 + orbs * 0.20;
    const isChilled = (target.chilledUntil ?? 0) > w.frame || (target.chillProgress ?? 0) > 0;
    const isIgnited = target.ailments.some((a) => a.element === 'fire');
    if (isChilled) applyOffenseDamageV48(w, target, scaledRawV44(w, pools.effectiveSlotLevels.Q, 'cold', kScale, orbCoeff), 'cold', w.hero.sourcePenetration);
    if (isIgnited) {
      applyOffenseDamageV48(w, target, scaledRawV44(w, pools.effectiveSlotLevels.Q, 'fire', kScale, orbCoeff), 'fire', w.hero.sourcePenetration);
      target.inhResistStripPct = Math.max(target.inhResistStripPct ?? 0, 10);
      target.inhResistStripEndFrame = Math.max(target.inhResistStripEndFrame ?? 0, w.frame + 75);
    }
    if (!isChilled && !isIgnited) applyOffenseDamageV48(w, target, scaledRawV44(w, pools.effectiveSlotLevels.Q, 'fire', kScale, 0.45 + orbs * 0.14), 'fire', w.hero.sourcePenetration);
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_6b_1b_frostfire_monk' });
  }
}

export function onSecondaryCrossClassEffectiveHitV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: ActiveActionInstanceV4,
  target: SimEnemyEntityV4,
  postResByElement: Vec6 | undefined,
  events: CombatEventV4[],
  hadDualBeforeHit = false,
): void {
  onTriMasteryInheritanceEffectiveHitV46(w, pools, act, target, events);
  onTriMasteryCrossClassEffectiveHitV46(w, pools, act, target, hadDualBeforeHit, events);
  tryTriggerGearDualAilmentReactionV44(w, target, postResByElement, events);
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive || target.life <= 0) return;
  const pri = w.build.primaryMasteryId;
  const sec = w.build.secondary.secondaryMasteryId;
  const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.025 + pools.effectiveSecondaryColumns.r * 0.012;
  if (pri === '4B' && sec === '2B') {
    handleSepticFrenzyHit4B2BV44(w, pools, act, target, kScale, events);
  } else if (pri === '6B' && sec === '1B') {
    handleFrostfireMonkHit6B1BV44(w, pools, act, target, kScale, events);
  } else if (pri === '8B' && sec === '4B' && act.slot === 'Q' && act.currentSegment === 0 && act.tags.includes('bloodclaw_high_stance')) {
    target.ailments.push({
      instanceId: `bloodclaw_bleed_${w.frame}_${w.nextEventSeq++}`,
      element: 'phys',
      unamplifiedBasePerSec: (26 + 2.2 * w.build.level + pools.effectiveSlotLevels.Q * 2.4) * kScale,
      remainingFrames: 125,
      dotMultiplier: 1.3,
    });
  }
}

export function on2ALegionCommanderTacticalReforgeV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  unitScale: number,
  isLoneGolem: boolean,
): void {
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive) return;
  if (w.build.primaryMasteryId !== '2A' || w.build.secondary.secondaryMasteryId !== '4C') return;
  w.hero.pending2ALegionChargeMult = 1.28;
  if (!isLoneGolem && computeUsedSummonCapacityV4(w.companions) + 1 <= w.hero.summonCap) {
    w.companions.push(
      buildHeroSummonUnitV43(w, {
        uid: `legion_vanguard_f${w.frame}`,
        category: 'Undead',
        role: 'skeleton_warrior',
        summonCapCost: 1,
        unscaledMaxLife: Math.round(115 * unitScale),
        unscaledAttackScalar: Math.round(30 * unitScale),
        attackElement: 'phys',
        baseActionIntervalFrames: 12,
        nextActionDelayFrames: 3,
        pos: { x: 1.2, y: 0.35 },
      }),
    );
  }
}

export function on5ATempestPilgrimHammerActionV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  slot: PrimarySlotIdV4,
  target: SimEnemyEntityV4,
  hammerBaseScalar: number,
): void {
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive) return;
  if (w.build.primaryMasteryId !== '5A' || w.build.secondary.secondaryMasteryId !== '8A') return;
  const activeRing = w.persistentObjects.find((o) => o.maxCountGroup === '5a_8a_tempest_ring' && o.terminationReason === null);
  if (slot === 'P' && !activeRing) {
    const physInc = 1 + Math.max(0, w.hero.globalIncByElement?.[0] ?? 0);
    spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
      uid: `tempest_ring_f${w.frame}`, kind: 'field_dot', ownerId: 'hero', carrierId: null,
      pos: { x: target.x, y: target.y }, spawnFrame: w.frame, endFrame: w.frame + 135, initialLifetimeFrames: 135,
      periodFrames: 15, nextTickFrame: w.frame + 15, maxCountGroup: '5a_8a_tempest_ring', maxGroupInstances: 1,
      element: 'phys', basePulseScalar: Math.max(24, hammerBaseScalar * 0.44 * physInc),
      radius: 4.5, remainingCharges: null, terminationReason: null, sourcePenetration: w.hero.sourcePenetration,
    }, false, w.terminationsLog);
  } else if (slot === 'T' && activeRing) {
    repositionPersistentObjectV4(activeRing, { x: target.x, y: target.y }, w.frame, w.terminationsLog);
    const fieldBonus = 1 + (w.hero.combatEffects?.fieldAndConstructInc ?? 0);
    for (const e of w.enemies) {
      if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
      applyOffenseDamageV48(w, e, activeRing.basePulseScalar * 0.85 * fieldBonus, 'phys', w.hero.sourcePenetration, { kind: 'resident', sourceId: activeRing.uid });
    }
  }
}

export function customize8BBloodclawAlphaQV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  draft: CreateActionParamsV4,
): CreateActionParamsV4 {
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive) return draft;
  if (w.build.primaryMasteryId !== '8B' || w.build.secondary.secondaryMasteryId !== '4B') return draft;
  if (w.hero.life / Math.max(1, w.hero.maxLife) >= 0.45) {
    const cost = Math.max(8, Math.floor(w.hero.life * 0.06));
    const spend = commitActiveResourceSpendV4({
      frame: w.frame, eventSeq: w.nextEventSeq++, resource: 'life', sourceId: '8b_4b_bloodclaw_alpha',
      currentPool: w.hero.life, usableMaxPool: w.hero.maxLife,
      requiredToHold: cost + 1, costAfterReduction: cost, cannotPayToDeath: true,
    });
    if (spend.affordable) {
      setHeroLifeV48(w, spend.nextPool, '8b_4b_bloodclaw_alpha', { eventSeq: spend.ledgerRecord?.eventSeq });
      if (spend.ledgerRecord) w.resourceLedger.push(spend.ledgerRecord);
      return { ...draft, tags: [...draft.tags, 'bloodclaw_high_stance'], committedStartupPaid: draft.committedStartupPaid + spend.actualPaid, routeMultiplier: draft.routeMultiplier * 1.22 };
    }
  }
  const healEff = Math.max(0, w.hero.healEfficiencyMult ?? 1);
  setHeroLifeV48(w, Math.min(w.hero.maxLife, w.hero.life + Math.round(w.hero.maxLife * 0.10 * healEff)), '8b_4b_bloodclaw_alpha');
  grantTimedTacticalShieldV44(w, Math.round(w.hero.maxLife * 0.12), 75);
  return { ...draft, tags: [...draft.tags, 'bloodclaw_low_stance'], routeMultiplier: draft.routeMultiplier * 1.10 };
}

function executeCryoSingularity1B3BV44(
  w: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimEnemyEntityV4,
): CreateActionParamsV4 {
  const pullable = w.enemies.filter((e) => e.life > 0 && e.id !== target.id && !e.isEliteOrBoss && Math.hypot(e.x - target.x, e.y - target.y) <= 6.5);
  if (pullable.length > 0) {
    for (const e of pullable) {
      e.x += (target.x - e.x) * 0.55;
      e.y += (target.y - e.y) * 0.55;
      e.chillProgress = (e.chillProgress ?? 0) + 45;
      if (e.chillProgress >= 100) {
        e.chillProgress -= 100;
        e.chilledUntil = Math.max(e.chilledUntil ?? 0, w.frame + 40);
      }
    }
    for (const e of w.enemies) {
      if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
      applyOffenseDamageV48(w, e, scaledRawV44(w, draft.effectiveSkillLevel, 'cold', kScale, 1.06), 'cold', w.hero.sourcePenetration);
    }
  } else {
    applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, 'cold', kScale, 0.82), 'cold', w.hero.sourcePenetration);
    applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, 'magic', kScale, 0.50), 'magic', w.hero.sourcePenetration);
    target.arcaneVulnPct = Math.max(target.arcaneVulnPct ?? 0, 0.14);
    target.arcaneVulnEndFrame = Math.max(target.arcaneVulnEndFrame ?? 0, w.frame + 65);
    target.chillProgress = (target.chillProgress ?? 0) + 35;
    if (target.chillProgress >= 100) {
      target.chillProgress -= 100;
      target.chilledUntil = Math.max(target.chilledUntil ?? 0, w.frame + 40);
    }
  }
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_1b_3b_cryo_singularity' });
  return draft;
}

export function tryExecuteSecondaryCrossClassKeystoneV44(
  w: SimBattleWorldV4,
  _pools: EvaluatedSkillPoolsV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimEnemyEntityV4,
): CreateActionParamsV4 | null {
  if (w.build.secondary.kind !== 'dual_class') return null;
  const pri = w.build.primaryMasteryId;
  const sec = w.build.secondary.secondaryMasteryId;

  if (pri === '4B' && sec === '2B') {
    applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, 'poison', kScale, 0.94), 'poison', w.hero.sourcePenetration);
    if (target.ailments.some((a) => a.element === 'phys') && target.ailments.some((a) => a.element === 'poison')) target.septicDualAilmentEndFrame = w.frame + 125;
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_4b_2b_septic_frenzy' });
    return draft;
  }
  if (pri === '2A' && sec === '4C') {
    const chargeMult = (w.hero.pending2ALegionChargeMult ?? 1) > 1 ? w.hero.pending2ALegionChargeMult! : 1.0;
    w.hero.pending2ALegionChargeMult = 1;
    const undead = w.companions.filter((u) => u.category === 'Undead' && u.state === 'ACTIVE');
    target.sunderedArmor = true;
    if (undead.length > 0) {
      for (const u of undead) {
        const elem = u.attackElement ?? 'phys';
        const elemInc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
        const slamRaw = Math.round(u.attackScalar * (w.hero.unitDamageMult || 1) * (1 + elemInc) * 0.85 * chargeMult * kScale);
        settleOffenseV48(w, target, resolveSubEntityDamageAgainstEnemyV4(w, target, slamRaw, elem, u.sourcePenetration ?? w.hero.sourcePenetration, true), elem, { kind: 'summon', sourceId: u.uid });
      }
    } else {
      applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, 'phys', kScale, 1.05 * chargeMult), 'phys', w.hero.sourcePenetration);
    }
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_2a_4c_legion_commander' });
    return { ...draft, routeMultiplier: draft.routeMultiplier * (1.18 * chargeMult) };
  }
  if (pri === '5A' && sec === '8A') {
    const hasRing = w.persistentObjects.some((o) => o.maxCountGroup === '5a_8a_tempest_ring' && o.terminationReason === null);
    const fieldMult = 1 + (w.hero.combatEffects?.fieldAndConstructInc ?? 0) * 0.5;
    applyOffenseDamageV48(w, target, Math.round(scaledRawV44(w, draft.effectiveSkillLevel, 'phys', kScale, hasRing ? 1.12 : 0.94) * fieldMult), 'phys', w.hero.sourcePenetration);
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_5a_8a_tempest_pilgrim' });
    return draft;
  }
  if (pri === '6B' && sec === '1B') {
    const elem: ElementV4 = w.hero.frostfire6BPolarity ?? 'cold';
    applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, elem, kScale, 0.94), elem, w.hero.sourcePenetration);
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_6b_1b_frostfire_monk' });
    return draft;
  }
  if (pri === '8B' && sec === '4B') {
    applyOffenseDamageV48(w, target, scaledRawV44(w, draft.effectiveSkillLevel, 'phys', kScale, 0.98), 'phys', w.hero.sourcePenetration);
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id, detail: 'keystone_8b_4b_bloodclaw_alpha' });
    return draft;
  }
  if (pri === '1B' && sec === '3B') return executeCryoSingularity1B3BV44(w, draft, events, kScale, target);
  return null;
}
