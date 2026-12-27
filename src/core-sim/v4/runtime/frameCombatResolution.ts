/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Frame Combat Resolution Helpers
 * Direct hit 12-step execution, explicit `Raw` overrides for `2c_doom_rupture` & `5c_hymn_crescendo`,
 * `6c_phantom_assault` dual-wield `1.0x + 0.65x` segment routing, `lastSegmentDirectHitV46` snapshot,
 * `2c_awk_arch_hexer` (`1 + 0.08*n`), AoE splash, and projectile 12-step hit pipeline.
 */

import { setHeroLifeV48, type EffectsV48 } from './settledEffectsV48.js';
import {
  V4_ELEMENTS,
  type BaseKindV4,
  type CombatEventV4,
  type Vec6,
} from '../contracts/index.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { applyCasterToPhysOnSpellEffectiveHitV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { onPriorityCrossClassEffectiveHitV44, onSecondaryCrossClassEffectiveHitV44 } from '../masteries/secondaryAndKeystone/expertiseAndPriorityPairsV44.js';
import {
  resolveEnemyVulnerabilityVecV48,
  resolveEnemyTargetResDebuffVecV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { resolveEnemyHexSummaryV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { resolveDirectHit12StepsV4 } from '../math/damagePipeline.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import {
  accumulateChill,
} from './frameAilmentAndDefenseV43.js';
import type { ProjectileHitEventV4 } from './projectiles.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';
import {
  buildActorContextV4,
  buildDirectHitModsForWorldV4,
  hitPenetration,
  resolveExplicit2CDoomRuptureHitV46,
  resolveExplicit5CHymnCrescendoHitV46,
  resolveSpellAddedFlatWithManaBurnV44,
  resolveTriggerCarrierBaseV48,
} from './triMasteryCombatHelpersV46.js';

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
    setHeroLifeV48(w, Math.min(w.hero.maxLife, w.hero.life + lifeRecovered * healEff), 'sustain');
  }
  const manaRate = Math.max(0, w.hero.manaLeechRate ?? 0) * (isSpell ? physShare * 0.55 : 1);
  if (actualLifeLost > 0 && manaRate > 0) {
    const cap = Math.max(0, w.hero.maxMana - (w.hero.reservedMana ?? 0));
    w.hero.mana = Math.min(cap, w.hero.mana + actualLifeLost * manaRate);
  }
  return true;
}

function enqueueHitTriggersV4(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  originKind: 'direct_action' | 'projectile',
  enemy: SimEnemyEntityV4,
  isCrit: boolean,
  killedByHit: boolean,
  carrierBase: number,
  catalysis: void | 'on_ailment_catalysis',
  triggerQueue: TriggerEventCandidateV4[],
): void {
  if (act.ownerId !== 'hero' || act.actorId !== 'hero') return;
  const hasValidTarget = enemy.life > 0 || w.enemies.some((e) => e.life > 0);
  const native = !act.tags.includes('inherited_tactic');
  const hooks: TriggerEventCandidateV4['hook'][] = ['on_effective_hit'];
  if (isCrit) hooks.push('on_crit');
  if (native && killedByHit) hooks.push('on_kill');
  if (native && catalysis) hooks.push(catalysis);
  for (const hook of hooks) {
    const gearOnly = hook === 'on_kill' || hook === 'on_ailment_catalysis';
    triggerQueue.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
      hook, originKind, carrierBase, gearOnly,
      baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
      effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
      hasValidTarget: hook === 'on_kill' || hasValidTarget, targetId: enemy.id,
    });
  }
}

function hasDualBleedPoisonV46(e: SimEnemyEntityV4): boolean {
  return e.ailments.some((a) => a.element === 'phys' && a.remainingFrames > 0) && e.ailments.some((a) => a.element === 'poison' && a.remainingFrames > 0);
}

function finalizeEffectiveDirectHitV46(params: {
  readonly w: SimBattleWorldV4;
  readonly act: ActiveActionInstanceV4;
  readonly enemy: SimEnemyEntityV4;
  readonly isCrit: boolean;
  readonly preMitByElement: Vec6;
  readonly postResByElement: Vec6;
  readonly totalMitigatedDamage: number;
  readonly actualLifeLost: number;
  readonly nextEnemyLife: number;
  readonly lifeRecovered: number;
  readonly segmentWeightScale: number;
  readonly triggerQueue: TriggerEventCandidateV4[];
  readonly events: CombatEventV4[];
  readonly effects?: EffectsV48;
}): boolean {
  const { w, act, enemy, isCrit, preMitByElement, postResByElement, totalMitigatedDamage, actualLifeLost, nextEnemyLife, lifeRecovered, segmentWeightScale, triggerQueue, events, effects } = params;
  const dealt = enemy.life - nextEnemyLife;
  const killedByHit = enemy.life > 0 && nextEnemyLife <= 0;
  const carrierBase = resolveTriggerCarrierBaseV48(w, act.baseKind, act.nativeElement, act.activeHand);
  const kernelSustainApplied = applyKernelAttackHitSustainV43(w, act.baseKind, act.tags, actualLifeLost, lifeRecovered, postResByElement, totalMitigatedDamage);
  enemy.life = nextEnemyLife;
  accumulateChill(w, enemy, postResByElement[2]);
  applyCasterToPhysOnSpellEffectiveHitV43(w, act.baseKind, act.tags, act.slot, postResByElement, enemy);
  effects?.hits.push({ rootId: act.rootId, sourceId: act.skillId, ownerId: act.ownerId, targetId: enemy.id, source: 'action', baseKind: act.baseKind, kernelSustainApplied, damage: dealt,
    eventSeq: w.nextEventSeq, crit: isCrit, element: V4_ELEMENTS[postResByElement.indexOf(Math.max(...postResByElement))],
    ...(act.skillId === '2c_doom_rupture' ? { result: 'burst', subtype: 'collapse' } : {}) });
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId, parentEventId: null,
    kind: 'hit_resolved', actorId: act.actorId, targetId: enemy.id, baseKind: act.baseKind,
    damageByElement: postResByElement,
  });

  if (segmentWeightScale >= 1.0 && act.tags.includes('restart')) {
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
  }
  w.hero.lastSegmentDirectHitV46 = {
    rootId: act.rootId,
    segment: act.currentSegment,
    isCrit,
    preMitByElement,
  };
  const hadDualBeforeHit = hasDualBleedPoisonV46(enemy);
  if (w.hero.v46Stats?.crimsonArteryAutoPoisonOnBleed && w.hero.crimsonArteryLastRootIdV46 !== act.rootId &&
      enemy.ailments.some((a) => a.element === 'phys' && a.remainingFrames > 0)) {
    w.hero.crimsonArteryLastRootIdV46 = act.rootId;
    enemy.ailments.push({
      instanceId: `crimson_artery_poison_${w.frame}_${w.nextEventSeq++}`,
      element: 'poison',
      unamplifiedBasePerSec: 18 + 1.8 * w.build.level,
      remainingFrames: 100,
      dotMultiplier: 1.0,
    });
  }
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const catalysis = !act.tags.includes('inherited_tactic')
    ? handler?.onEffectiveSegmentHit?.(w, pools, act, enemy, events) : undefined;
  onPriorityCrossClassEffectiveHitV44(w, pools, act.baseKind, enemy, events);
  onSecondaryCrossClassEffectiveHitV44(w, pools, act, enemy, postResByElement, events, hadDualBeforeHit);
  enqueueHitTriggersV4(w, act, 'direct_action', enemy, isCrit, killedByHit, carrierBase, catalysis, triggerQueue);
  return true;
}

export function directSegmentInputV48(
  w: SimBattleWorldV4, act: ActiveActionInstanceV4, enemy: SimEnemyEntityV4, segmentWeightScale = 1,
): Parameters<typeof resolveDirectHit12StepsV4>[0] {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const mods = buildDirectHitModsForWorldV4(w);
  const is6COffSeg = act.skillId === '6c_phantom_assault' && act.currentSegment === 1;
  const effActiveHand = is6COffSeg ? 'off' : act.activeHand;
  const effSegWeight = (is6COffSeg ? 0.65 : act.segmentWeight) * segmentWeightScale;
  const execMult = (act.executeUnder35Mult ?? 1) > 1 && enemy.life / Math.max(1, enemy.maxLife) < 0.35
    ? act.executeUnder35Mult!
    : 1;
  const awk2CMult = w.build.primaryMasteryId === '2C' && pools.awakeningUnlocked
    ? 1 + 0.08 * resolveEnemyHexSummaryV46(w.frame, enemy).count
    : 1;
  const markActive = Boolean(enemy.markedPrey) && (enemy.preyMarkEndFrame === undefined || enemy.preyMarkEndFrame > w.frame);
  const markedCrit = markActive ? (act.bonusCritChanceOnMarkedTarget ?? 0) : 0;

  return {
    frame: w.frame,
    eventSeq: w.nextEventSeq,
    actor: buildActorContextV4(w),
    attributes: mods.attributes,
    actualPaidResource: act.committedStartupPaid,
    components: [{
      componentId: act.skillId, baseKind: act.baseKind, activeHand: effActiveHand, nativeSpellElement: act.nativeElement,
      routeMultiplier: act.routeMultiplier * execMult * awk2CMult, effectiveSkillLevel: act.effectiveSkillLevel,
      effectiveness: act.effectiveness, segmentWeight: effSegWeight, tags: act.tags,
      addedFlatDamage: resolveSpellAddedFlatWithManaBurnV44(w, act.baseKind, act.nativeElement),
      conversionEdges: mods.conversionEdges,
    }],
    incModifiers: mods.incModifiers,
    moreModifiers: mods.moreModifiers,
    sunderAuthorized: w.hero.sunderAuthorized,
    critChanceBonus: (w.hero.globalCritChance ?? 0) + markedCrit,
    critDamageBonus: w.hero.globalCritMultiBonus,
    sourcePenetration: hitPenetration(w, enemy, act.bonusElementPenetration, act.bonusPenetrationElement),
    targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
    attackLeechRate: w.hero.attackLeechRate,
    lifeOnHitFlat: w.hero.lifeOnHitFlat,
    target: {
      isMonster: true, resistances: enemy.resistances,
      vulnerabilityByElement: resolveEnemyVulnerabilityVecV48(w.frame, enemy, 'hero'),
      currentShield: 0, currentMana: 0, currentLife: enemy.life,
    },
  };
}

export function executeSingleHitAgainstEnemyV4(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  enemy: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  segmentWeightScale = 1.0,
  effects?: EffectsV48,
): boolean {
  if (enemy.life <= 0) return false;
  if (act.skillId === '2c_doom_rupture' || act.skillId === '5c_hymn_crescendo') {
    const rawOut = act.skillId === '2c_doom_rupture'
      ? resolveExplicit2CDoomRuptureHitV46(w, act, enemy, segmentWeightScale)
      : resolveExplicit5CHymnCrescendoHitV46(w, act, enemy, segmentWeightScale);
    if (!rawOut.isEffectiveHit) return false;
    return finalizeEffectiveDirectHitV46({
      w, act: { ...act, segmentWeight: act.segmentWeight * segmentWeightScale }, enemy, isCrit: rawOut.isCrit, preMitByElement: rawOut.preMitByElement,
      postResByElement: rawOut.postResByElement, totalMitigatedDamage: rawOut.totalMitigatedDamage,
      actualLifeLost: rawOut.actualLifeLost, nextEnemyLife: rawOut.nextEnemyLife, lifeRecovered: 0,
      segmentWeightScale, triggerQueue, events, effects,
    });
  }

  const input = directSegmentInputV48(w, act, enemy, segmentWeightScale);
  w.nextEventSeq++;
  const hit = resolveDirectHit12StepsV4({ ...input, rngStreams: w.rng });
  if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
  if (!hit.isEffectiveHit || !hit.mitigation) return false;

  const hitAct = { ...act, activeHand: input.components[0].activeHand, segmentWeight: input.components[0].segmentWeight };
  return finalizeEffectiveDirectHitV46({
    w, act: hitAct, enemy, isCrit: hit.isCrit, preMitByElement: hit.preMitigationByElement,
    postResByElement: hit.mitigation.postResByElement, totalMitigatedDamage: hit.mitigation.totalMitigatedDamage,
    actualLifeLost: hit.mitigation.actualLifeLost, nextEnemyLife: hit.mitigation.nextLife,
    lifeRecovered: hit.lifeRecoveredByLeechAndLoh, segmentWeightScale, triggerQueue, events, effects,
  });
}

export function executeActionHitsOnTargetsV4(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  primaryTarget: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: EffectsV48,
): boolean {
  const hitPrimary = executeSingleHitAgainstEnemyV4(w, act, primaryTarget, triggerQueue, events, 1.0, effects);
  if (act.tags.includes('aoe')) {
    const isFullScreen5C = act.skillId === '5c_hymn_crescendo';
    const splashRadius = act.aoeRadiusOverride ?? 4.5;
    const allInRadius = w.enemies
      .filter((e) => e.id !== primaryTarget.id && e.life > 0 && Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) <= splashRadius)
      .sort((a, b) => (Math.hypot(a.x - primaryTarget.x, a.y - primaryTarget.y) - Math.hypot(b.x - primaryTarget.x, b.y - primaryTarget.y)) || (a.id < b.id ? -1 : 1));
    const splashTargets = isFullScreen5C ? allInRadius : allInRadius.slice(0, 4);
    const splashWeight = isFullScreen5C ? 1.0 : 0.85;
    for (const splash of splashTargets) {
      executeSingleHitAgainstEnemyV4(w, act, splash, triggerQueue, events, splashWeight, effects);
    }
  }
  return hitPrimary;
}

export function resolveProjectileHitsV4(
  w: SimBattleWorldV4,
  hits: readonly ProjectileHitEventV4[],
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: EffectsV48,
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
        vulnerabilityByElement: resolveEnemyVulnerabilityVecV48(w.frame, enemy, 'hero'),
        currentShield: 0, currentMana: 0, currentLife: enemy.life,
      },
    });
    if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
    if (!hit.isEffectiveHit || !hit.mitigation) continue;

    const dealt = enemy.life - hit.mitigation.nextLife;
    const killedByHit = enemy.life > 0 && hit.mitigation.nextLife <= 0;
    const carrierBase = resolveTriggerCarrierBaseV48(w, baseKind, nativeElement, ph.activeHand);
    const kernelSustainApplied = applyKernelAttackHitSustainV43(w, baseKind, tags, hit.mitigation.actualLifeLost, hit.lifeRecoveredByLeechAndLoh, hit.mitigation.postResByElement, hit.mitigation.totalMitigatedDamage);
    enemy.life = hit.mitigation.nextLife;
    accumulateChill(w, enemy, hit.mitigation.postResByElement[2]);
    applyCasterToPhysOnSpellEffectiveHitV43(w, baseKind, tags, slot, hit.mitigation.postResByElement, enemy);
    effects?.hits.push({ rootId: ph.rootId, targetId: enemy.id, source: ph.heroActionBatch ? 'action' : 'projectile', baseKind, kernelSustainApplied, damage: dealt,
      sourceId: ph.projUid, ownerId: 'hero', eventSeq: w.nextEventSeq, crit: hit.isCrit, element: V4_ELEMENTS[hit.mitigation.postResByElement.indexOf(Math.max(...hit.mitigation.postResByElement))] });
    events.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: ph.rootId, parentEventId: null,
      kind: 'hit_resolved', actorId: 'hero', targetId: enemy.id, baseKind,
      detail: ph.isReturnHit ? 'projectile_return' : 'projectile_outbound',
      damageByElement: hit.mitigation.postResByElement,
    });
    const projAct: ActiveActionInstanceV4 = {
      rootId: ph.rootId, parentEventId: null, actorId: ph.ownerId ?? 'hero', payerId: ph.ownerId ?? 'hero', ownerId: ph.ownerId ?? 'hero',
      skillId, slot, baseKind, activeHand: ph.activeHand, nativeElement, tags,
      targetId: enemy.id, phase: 'effective_hit', startFrame: w.frame, nextHitFrame: w.frame, endFrame: w.frame,
      currentSegment: 0, totalSegments: 1, segmentIntervalFrames: 1, payMode: 'startup', perSegmentManaCost: 0,
      interruptibleFrames: false, allowMidSequenceRetarget: false, committedStartupPaid: ph.committedStartupPaid ?? 0,
      routeMultiplier, effectiveSkillLevel, effectiveness, segmentWeight,
    };
    const projDualBefore = hasDualBleedPoisonV46(enemy);
    const catalysis = projAct.ownerId === 'hero' && !tags.includes('inherited_tactic')
      ? handler?.onEffectiveSegmentHit?.(w, pools, projAct, enemy, events) : undefined;
    onSecondaryCrossClassEffectiveHitV44(w, pools, projAct, enemy, hit.mitigation.postResByElement, events, projDualBefore);
    enqueueHitTriggersV4(w, projAct, 'projectile', enemy, hit.isCrit, killedByHit, carrierBase, catalysis, triggerQueue);
  }
}
