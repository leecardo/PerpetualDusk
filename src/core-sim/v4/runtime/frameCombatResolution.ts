/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Frame Combat Resolution Helpers
 * Direct hit 12-step execution (incl. `4B` ◆15 <35% execute, `4C` ◆10 AoE radius, `7A` non-sunder res mark & ◆15 marked crit),
 * AoE splash, and projectile 12-step hit pipeline.
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type BaseKindV4,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../contracts/index.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { applyCasterToPhysOnSpellEffectiveHitV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { onPriorityCrossClassEffectiveHitV44, onSecondaryCrossClassEffectiveHitV44 } from '../masteries/secondaryAndKeystone/expertiseAndPriorityPairsV44.js';
import {
  resolveEnemyTacticalVulnV44,
  resolveEnemyTargetResDebuffVecV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { resolveDirectHit12StepsV4, type IncModifierV4, type MoreModifierV4 } from '../math/damagePipeline.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import {
  accumulateChill,
  type IndependentEffectsV4,
} from './frameAilmentAndDefenseV43.js';
import type { ProjectileHitEventV4 } from './projectiles.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';

export {
  accumulateChill,
  applyHeroHardControlV43,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  drainTriggerQueueV4,
  resolveDefenseReactionV4,
  resolveGearDefenseEventV41,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyAilmentsV4,
  stepEnemyPressureAttacksV4,
  type IndependentEffectsV4,
} from './frameAilmentAndDefenseV43.js';

function buildDirectHitModsForWorldV4(w: SimBattleWorldV4) {
  const conversionEdges = [
    ...(w.hero.stage2Conversions ?? []),
    ...(w.hero.stage3Conversions ?? []),
  ];
  const incModifiers: IncModifierV4[] = [];
  if (w.hero.globalIncByElement) {
    for (let i = 0; i < 6; i++) {
      const val = w.hero.globalIncByElement[i] ?? 0;
      if (val !== 0) incModifiers.push({ effectId: `hero_inc_${V4_ELEMENTS[i]}`, value: val, elements: [V4_ELEMENTS[i]] });
    }
  }
  const moreModifiers: MoreModifierV4[] = (w.hero.moreMultipliers ?? [])
    .filter((v) => v !== 0)
    .map((value, idx) => ({ effectId: `hero_more_${idx}`, moreGroup: `hero_grp_${idx}`, value }));
  const fallbackAttrs = w.hero.v41DefenseWired
    ? {
        str: 10 + w.build.allocatedAttributes.str,
        dex: 10 + w.build.allocatedAttributes.dex,
        vit: 10 + w.build.allocatedAttributes.vit,
        ene: 10 + w.build.allocatedAttributes.ene,
      }
    : undefined;
  return {
    conversionEdges: conversionEdges.length > 0 ? conversionEdges : undefined,
    incModifiers: incModifiers.length > 0 ? incModifiers : undefined,
    moreModifiers: moreModifiers.length > 0 ? moreModifiers : undefined,
    attributes: w.hero.finalPermStats ?? fallbackAttrs,
  };
}

function applyKernelAttackHitSustainV43(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4,
  tags: readonly string[],
  actualLifeLost: number,
  lifeRecovered: number,
  postResByElement?: Vec6,
  totalMitigatedDamage?: number,
): boolean {
  if (w.hero.life <= 0) return true;
  const isSpell = baseKind === 'S' || tags.includes('spell');
  const physShare = isSpell
    ? (postResByElement && postResByElement[0] > 0 && (totalMitigatedDamage ?? 0) > 0
        ? Math.min(1, postResByElement[0] / totalMitigatedDamage!)
        : 0)
    : 1;
  if (isSpell && physShare <= 0) return true;
  const healEff = Math.max(0, w.hero.healEfficiencyMult ?? 1);
  if (lifeRecovered > 0) {
    w.hero.life = Math.min(w.hero.maxLife, w.hero.life + lifeRecovered * healEff);
  }
  const manaRate = Math.max(0, w.hero.manaLeechRate ?? 0) * (isSpell ? physShare * 0.55 : 1);
  if (actualLifeLost > 0 && manaRate > 0) {
    const cap = Math.max(0, w.hero.maxMana - (w.hero.reservedMana ?? 0));
    w.hero.mana = Math.min(cap, w.hero.mana + actualLifeLost * manaRate);
  }
  return true;
}

function hitPenetration(
  w: SimBattleWorldV4,
  _enemy: SimEnemyEntityV4,
  bonusPen?: number,
  bonusElem?: ElementV4,
): Vec6 | undefined {
  const pen = w.hero.sourcePenetration;
  const bPen = bonusPen && bonusPen > 0 && bonusElem ? bonusPen : 0;
  if (!bPen) return pen;
  const bIdx = bonusElem ? ELEMENT_INDEX_V4[bonusElem] : -1;
  const add = (i: number) => (pen?.[i] ?? 0) + (i === bIdx ? bPen : 0);
  return [add(0), add(1), add(2), add(3), add(4), add(5)];
}

function resolveSpellAddedFlatWithManaBurnV44(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4,
  nativeElement: ElementV4,
): Vec6 | undefined {
  if (baseKind !== 'S') return undefined;
  const pct = w.hero.combatEffects?.manaPoolToSpellFlatPct ?? 0;
  const base = w.hero.spellAddedFlat;
  if (pct <= 0 || (w.build.primaryMasteryId !== '1A' && nativeElement !== 'light' && nativeElement !== 'magic')) {
    return base;
  }
  const burnable = Math.max(0, w.hero.mana - w.hero.manaTacticalFloor);
  if (burnable <= 0) return base;
  const bonus = burnable * (pct / 100);
  const idx = ELEMENT_INDEX_V4[nativeElement];
  const cur = base ?? [0, 0, 0, 0, 0, 0];
  return [
    cur[0] + (idx === 0 ? bonus : 0),
    cur[1] + (idx === 1 ? bonus : 0),
    cur[2] + (idx === 2 ? bonus : 0),
    cur[3] + (idx === 3 ? bonus : 0),
    cur[4] + (idx === 4 ? bonus : 0),
    cur[5] + (idx === 5 ? bonus : 0),
  ];
}

function buildActorContextV4(w: SimBattleWorldV4) {
  return {
    level: w.build.level,
    mainHand: { localCritChance: w.hero.weaponMainCrit, basePhys: w.hero.weaponMainPhys, localEd: w.hero.weaponMainLocalEd ?? 0, localFlat: w.hero.weaponMainLocalFlat ?? ([0, 0, 0, w.hero.weaponMainLocalFlatLight, 0, 0] as Vec6) },
    offHand: { localCritChance: w.hero.weaponOffCrit, basePhys: w.hero.weaponOffPhys, localEd: w.hero.weaponOffLocalEd ?? 0, localFlat: w.hero.weaponOffLocalFlat ?? ([0, w.hero.weaponOffLocalFlatFire, 0, 0, 0, 0] as Vec6) },
    shield: { shieldFlat: w.hero.shieldFlat, shieldBasePhys: w.hero.equippedShieldPhys, localShieldEd: w.hero.equippedShieldLocalEd ?? 0 },
    boots: { bootFlat: w.hero.bootFlat, bootBasePhys: w.hero.equippedBootPhys, localBootEd: w.hero.equippedBootLocalEd ?? 0 },
    clawBody: { level: w.build.level, bodyFlat: w.hero.bodyFlat, bodyBaseOverride: w.hero.clawBodyOverride },
  };
}

function enqueueHitTriggersV4(
  w: SimBattleWorldV4,
  act: Pick<ActiveActionInstanceV4, 'rootId' | 'baseKind' | 'tags' | 'effectiveness' | 'segmentWeight'>,
  originKind: 'direct_action' | 'projectile',
  enemy: SimEnemyEntityV4,
  isCrit: boolean,
  triggerQueue: TriggerEventCandidateV4[],
): void {
  const hasValidTarget = enemy.life > 0 || w.enemies.some((e) => e.life > 0);
  triggerQueue.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
    hook: 'on_effective_hit', originKind,
    baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
    effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
    hasValidTarget, targetId: enemy.id,
  });
  if (isCrit) {
    triggerQueue.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
      hook: 'on_crit', originKind,
      baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
      effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
      hasValidTarget, targetId: enemy.id,
    });
  }
}

export function executeSingleHitAgainstEnemyV4(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  enemy: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  segmentWeightScale = 1.0,
  effects?: IndependentEffectsV4,
): boolean {
  const shockVuln = (enemy.shockStacks ?? 0) * 0.06;
  const sunderPhysVuln = enemy.sunderedArmor ? 0.18 : 0;
  const { plagueVuln, arcaneVuln } = resolveEnemyTacticalVulnV44(w.frame, enemy);
  const whVuln = (enemy.wildHunterVulnEndFrame ?? 0) > w.frame ? (enemy.wildHunterVulnPct ?? 0) : 0;
  const mods = buildDirectHitModsForWorldV4(w);
  const effSegWeight = act.segmentWeight * segmentWeightScale;
  const execMult = (act.executeUnder35Mult ?? 1) > 1 && enemy.life / Math.max(1, enemy.maxLife) < 0.35
    ? act.executeUnder35Mult!
    : 1;
  const markActive = Boolean(enemy.markedPrey) && (enemy.preyMarkEndFrame === undefined || enemy.preyMarkEndFrame > w.frame);
  const markedCrit = markActive ? (act.bonusCritChanceOnMarkedTarget ?? 0) : 0;

  const hit = resolveDirectHit12StepsV4({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    actor: buildActorContextV4(w),
    attributes: mods.attributes,
    actualPaidResource: act.committedStartupPaid,
    components: [{
      componentId: act.skillId, baseKind: act.baseKind, activeHand: act.activeHand, nativeSpellElement: act.nativeElement,
      routeMultiplier: act.routeMultiplier * execMult, effectiveSkillLevel: act.effectiveSkillLevel,
      effectiveness: act.effectiveness, segmentWeight: effSegWeight, tags: act.tags,
      addedFlatDamage: resolveSpellAddedFlatWithManaBurnV44(w, act.baseKind, act.nativeElement),
      conversionEdges: mods.conversionEdges,
    }],
    incModifiers: mods.incModifiers,
    moreModifiers: mods.moreModifiers,
    rngStreams: w.rng,
    sunderAuthorized: w.hero.sunderAuthorized,
    critChanceBonus: (w.hero.globalCritChance ?? 0) + markedCrit,
    critDamageBonus: w.hero.globalCritMultiBonus,
    sourcePenetration: hitPenetration(w, enemy, act.bonusElementPenetration, act.bonusPenetrationElement),
    targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
    attackLeechRate: w.hero.attackLeechRate,
    lifeOnHitFlat: w.hero.lifeOnHitFlat,
    target: {
      isMonster: true, resistances: enemy.resistances,
      vulnerabilityByElement: [sunderPhysVuln + whVuln, plagueVuln + whVuln, whVuln, shockVuln + whVuln, plagueVuln + whVuln, arcaneVuln + whVuln],
      currentShield: 0, currentMana: 0, currentLife: enemy.life,
    },
  });
  if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
  if (!hit.isEffectiveHit || !hit.mitigation) return false;

  const dealt = enemy.life - hit.mitigation.nextLife;
  const kernelSustainApplied = applyKernelAttackHitSustainV43(w, act.baseKind, act.tags, hit.mitigation.actualLifeLost, hit.lifeRecoveredByLeechAndLoh, hit.mitigation.postResByElement, hit.mitigation.totalMitigatedDamage);
  effects?.hits.push({ rootId: act.rootId, targetId: enemy.id, source: 'action', baseKind: act.baseKind, kernelSustainApplied, damage: dealt });
  enemy.life = hit.mitigation.nextLife;
  accumulateChill(w, enemy, hit.mitigation.postResByElement[2]);
  applyCasterToPhysOnSpellEffectiveHitV43(w, act.baseKind, act.tags, act.slot, hit.mitigation.postResByElement, enemy);
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId, parentEventId: null,
    kind: 'hit_resolved', actorId: act.actorId, targetId: enemy.id, baseKind: act.baseKind,
    damageByElement: hit.mitigation.postResByElement,
  });

  if (segmentWeightScale >= 1.0 && act.tags.includes('restart')) {
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
  }
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  if (!act.tags.includes('inherited_tactic')) handler?.onEffectiveSegmentHit?.(w, pools, act, enemy, events);
  onPriorityCrossClassEffectiveHitV44(w, pools, act.baseKind, enemy, events);
  onSecondaryCrossClassEffectiveHitV44(w, pools, act, enemy, hit.mitigation.postResByElement, events);
  enqueueHitTriggersV4(w, act, 'direct_action', enemy, hit.isCrit, triggerQueue);
  return true;
}

export function executeActionHitsOnTargetsV4(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  primaryTarget: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: IndependentEffectsV4,
): boolean {
  const hitPrimary = executeSingleHitAgainstEnemyV4(w, act, primaryTarget, triggerQueue, events, 1.0, effects);
  if (act.tags.includes('aoe')) {
    const splashRadius = act.aoeRadiusOverride ?? 4.5;
    const splashTargets = w.enemies
      .filter((e) => e.id !== primaryTarget.id && e.life > 0 && Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) <= splashRadius)
      .sort((a, b) => (Math.hypot(a.x - primaryTarget.x, a.y - primaryTarget.y) - Math.hypot(b.x - primaryTarget.x, b.y - primaryTarget.y)) || (a.id < b.id ? -1 : 1))
      .slice(0, 4);
    for (const splash of splashTargets) {
      executeSingleHitAgainstEnemyV4(w, act, splash, triggerQueue, events, 0.85, effects);
    }
  }
  return hitPrimary;
}

export function resolveProjectileHitsV4(
  w: SimBattleWorldV4,
  hits: readonly ProjectileHitEventV4[],
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: IndependentEffectsV4,
): void {
  if (hits.length === 0) return;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const mods = buildDirectHitModsForWorldV4(w);

  for (const ph of hits) {
    const enemy = w.enemies.find((e) => e.id === ph.enemyId);
    if (!enemy || enemy.life <= 0) continue;
    const baseKind = ph.baseKind ?? 'S';
    const nativeElement = ph.nativeElement ?? 'light';
    const slot = ph.slot ?? 'Q';
    const tags = ph.tags ?? ['projectile'];
    const skillId = ph.skillId ?? 'proj_q';
    const effectiveSkillLevel = ph.effectiveSkillLevel ?? pools.effectiveSlotLevels[slot];
    const effectiveness = ph.effectiveness ?? 1.0;
    const segmentWeight = ph.segmentWeight ?? 1.0;
    const execMult = (ph.executeUnder35Mult ?? 1) > 1 && enemy.life / Math.max(1, enemy.maxLife) < 0.35 ? ph.executeUnder35Mult! : 1;
    const routeMultiplier = ph.damageMultiplier * (1 + ph.singleEnemyRefractBonus) * (1 + (ph.extraSingleEnemyRefractBonus ?? 0)) * execMult;
    const shockVuln = (enemy.shockStacks ?? 0) * 0.06;
    const sunderPhysVuln = enemy.sunderedArmor ? 0.18 : 0;
    const { plagueVuln, arcaneVuln } = resolveEnemyTacticalVulnV44(w.frame, enemy);
    const whVuln = (enemy.wildHunterVulnEndFrame ?? 0) > w.frame ? (enemy.wildHunterVulnPct ?? 0) : 0;
    const markActive = Boolean(enemy.markedPrey) && (enemy.preyMarkEndFrame === undefined || enemy.preyMarkEndFrame > w.frame);
    const markedCrit = markActive ? (ph.bonusCritChanceOnMarkedTarget ?? 0) : 0;

    const hit = resolveDirectHit12StepsV4({
      frame: w.frame,
      eventSeq: w.nextEventSeq++,
      actor: buildActorContextV4(w),
      attributes: mods.attributes,
      actualPaidResource: ph.committedStartupPaid ?? 0,
      components: [{
        componentId: skillId, baseKind, activeHand: ph.activeHand, nativeSpellElement: nativeElement,
        routeMultiplier, effectiveSkillLevel, effectiveness, segmentWeight, tags,
        addedFlatDamage: resolveSpellAddedFlatWithManaBurnV44(w, baseKind, nativeElement),
        conversionEdges: mods.conversionEdges,
      }],
      incModifiers: mods.incModifiers,
      moreModifiers: mods.moreModifiers,
      rngStreams: w.rng,
      sunderAuthorized: w.hero.sunderAuthorized,
      critChanceBonus: (w.hero.globalCritChance ?? 0) + markedCrit,
      critDamageBonus: w.hero.globalCritMultiBonus,
      sourcePenetration: hitPenetration(w, enemy, ph.bonusElementPenetration, ph.bonusPenetrationElement),
      targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
      attackLeechRate: w.hero.attackLeechRate,
      lifeOnHitFlat: w.hero.lifeOnHitFlat,
      target: {
        isMonster: true, resistances: enemy.resistances,
        vulnerabilityByElement: [sunderPhysVuln + whVuln, plagueVuln + whVuln, whVuln, shockVuln + whVuln, plagueVuln + whVuln, arcaneVuln + whVuln],
        currentShield: 0, currentMana: 0, currentLife: enemy.life,
      },
    });
    if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
    if (!hit.isEffectiveHit || !hit.mitigation) continue;

    const dealt = enemy.life - hit.mitigation.nextLife;
    const kernelSustainApplied = applyKernelAttackHitSustainV43(w, baseKind, tags, hit.mitigation.actualLifeLost, hit.lifeRecoveredByLeechAndLoh, hit.mitigation.postResByElement, hit.mitigation.totalMitigatedDamage);
    effects?.hits.push({ rootId: ph.rootId, targetId: enemy.id, source: ph.heroActionBatch ? 'action' : 'projectile', baseKind, kernelSustainApplied, damage: dealt });
    enemy.life = hit.mitigation.nextLife;
    accumulateChill(w, enemy, hit.mitigation.postResByElement[2]);
    applyCasterToPhysOnSpellEffectiveHitV43(w, baseKind, tags, slot, hit.mitigation.postResByElement, enemy);
    events.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: ph.rootId, parentEventId: null,
      kind: 'hit_resolved', actorId: 'hero', targetId: enemy.id, baseKind,
      detail: ph.isReturnHit ? 'projectile_return' : 'projectile_outbound',
      damageByElement: hit.mitigation.postResByElement,
    });
    const projAct: ActiveActionInstanceV4 = {
      rootId: ph.rootId, parentEventId: null, actorId: 'hero', payerId: 'hero', ownerId: 'hero',
      skillId, slot, baseKind, activeHand: ph.activeHand, nativeElement, tags,
      targetId: enemy.id, phase: 'effective_hit', startFrame: w.frame, nextHitFrame: w.frame, endFrame: w.frame,
      currentSegment: 0, totalSegments: 1, segmentIntervalFrames: 1, payMode: 'startup', perSegmentManaCost: 0,
      interruptibleFrames: false, allowMidSequenceRetarget: false, committedStartupPaid: ph.committedStartupPaid ?? 0,
      routeMultiplier, effectiveSkillLevel, effectiveness, segmentWeight,
    };
    if (!tags.includes('inherited_tactic')) handler?.onEffectiveSegmentHit?.(w, pools, projAct, enemy, events);
    onSecondaryCrossClassEffectiveHitV44(w, pools, projAct, enemy, hit.mitigation.postResByElement, events);
    enqueueHitTriggersV4(w, projAct, 'projectile', enemy, hit.isCrit, triggerQueue);
  }
}
