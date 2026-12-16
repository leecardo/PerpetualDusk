/**
 * PerpetualDusk V4 · Frame Combat Resolution Helpers
 * Direct hit 12-step execution, AoE splash, projectile 12-step hit pipeline,
 * real hero avoidance + DefenseReaction keystone dispatch, and trigger draining.
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { triggerDirectedKeystoneOnDefenseEventV4 } from '../masteries/secondaryAndKeystone/directedKeystoneRuntime.js';
import { resolveDirectHit12StepsV4, type IncModifierV4, type MoreModifierV4 } from '../math/damagePipeline.js';
import { resolveAbsorptionAndLifeChainV4, resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { stepAilmentFiveFramesV4, type AilmentInstanceV4 } from '../math/ailments.js';
import type { ProjectileHitEventV4 } from './projectiles.js';
import { evaluateTriggerQueueStepV4, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { applyDamageToCompanionV4 } from './unitsAndCorpses.js';

export function resolveSubEntityDamageAgainstEnemyV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  rawDamage: number,
  element: ElementV4,
  ownPen: Vec6 | undefined,
  inheritsHeroSunder: boolean,
): number {
  const idx = ELEMENT_INDEX_V4[element];
  const pre: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  pre[idx] = Math.max(0, rawDamage);
  const strip = enemy.hostResistStrip ?? 0;
  return resolveResistancesAndArmorV4({
    preMitByElement: pre,
    attackerLevel: w.build.level,
    sunderAuthorized: inheritsHeroSunder ? w.hero.sunderAuthorized : undefined,
    sourcePenetration: ownPen,
    targetResDebuff: strip > 0 ? [strip, strip, strip, strip, strip, strip] : undefined,
    target: { isMonster: true, resistances: enemy.resistances, currentShield: 0, currentMana: 0, currentLife: enemy.life },
  }).totalMitigatedDamage;
}

export function applySecondaryDamageV4(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, raw: number, element: ElementV4, pen: Vec6 | undefined = w.hero.sourcePenetration): number {
  const lost = Math.min(enemy.life, resolveSubEntityDamageAgainstEnemyV4(w, enemy, raw, element, pen, true));
  enemy.life -= lost;
  return lost;
}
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
  return {
    conversionEdges: conversionEdges.length > 0 ? conversionEdges : undefined,
    incModifiers: incModifiers.length > 0 ? incModifiers : undefined,
    moreModifiers: moreModifiers.length > 0 ? moreModifiers : undefined,
    attributes: w.hero.v41DefenseWired
      ? {
          str: 10 + w.build.allocatedAttributes.str,
          dex: 10 + w.build.allocatedAttributes.dex,
          vit: 10 + w.build.allocatedAttributes.vit,
          ene: 10 + w.build.allocatedAttributes.ene,
        }
      : undefined,
  };
}

function hitPenetration(w: SimBattleWorldV4, enemy: SimEnemyEntityV4): Vec6 | undefined {
  const pen = w.hero.sourcePenetration;
  const strip = enemy.hostResistStrip;
  if (!strip) return pen;
  const add = (i: number) => (pen?.[i] ?? 0) + strip;
  return [add(0), add(1), add(2), add(3), add(4), add(5)];
}

function buildActorContextV4(w: SimBattleWorldV4) {
  return {
    level: w.build.level,
    mainHand: { localCritChance: w.hero.weaponMainCrit, basePhys: w.hero.weaponMainPhys, localEd: w.hero.weaponMainLocalEd ?? 0, localFlat: w.hero.weaponMainLocalFlat ?? [0, 0, 0, w.hero.weaponMainLocalFlatLight, 0, 0] as Vec6 },
    offHand: { localCritChance: w.hero.weaponOffCrit, basePhys: w.hero.weaponOffPhys, localEd: w.hero.weaponOffLocalEd ?? 0, localFlat: w.hero.weaponOffLocalFlat ?? [0, w.hero.weaponOffLocalFlatFire, 0, 0, 0, 0] as Vec6 },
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
  const mods = buildDirectHitModsForWorldV4(w);
  const effSegWeight = act.segmentWeight * segmentWeightScale;

  const hit = resolveDirectHit12StepsV4({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    actor: buildActorContextV4(w),
    attributes: mods.attributes,
    actualPaidResource: act.committedStartupPaid,
    components: [{
      componentId: act.skillId, baseKind: act.baseKind, activeHand: act.activeHand, nativeSpellElement: act.nativeElement,
      routeMultiplier: act.routeMultiplier, effectiveSkillLevel: act.effectiveSkillLevel,
      effectiveness: act.effectiveness, segmentWeight: effSegWeight, tags: act.tags,
      addedFlatDamage: act.baseKind === 'S' ? w.hero.spellAddedFlat : undefined,
      conversionEdges: mods.conversionEdges,
    }],
    incModifiers: mods.incModifiers,
    moreModifiers: mods.moreModifiers,
    rngStreams: w.rng,
    sunderAuthorized: w.hero.sunderAuthorized,
    critChanceBonus: w.hero.globalCritChance, critDamageBonus: w.hero.globalCritMultiBonus,
    sourcePenetration: hitPenetration(w, enemy),
    target: {
      isMonster: true, resistances: enemy.resistances,
      vulnerabilityByElement: [sunderPhysVuln, 0, 0, shockVuln, 0, 0],
      currentShield: 0, currentMana: 0, currentLife: enemy.life,
    },
  });
  if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
  if (!hit.isEffectiveHit || !hit.mitigation) return false;

  effects?.hits.push({ rootId: act.rootId, targetId: enemy.id, source: 'action', damage: enemy.life - hit.mitigation.nextLife });
  enemy.life = hit.mitigation.nextLife;
  accumulateChill(w, enemy, hit.mitigation.postResByElement[2]);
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
    const splashTargets = w.enemies
      .filter((e) => e.id !== primaryTarget.id && e.life > 0 && Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) <= 4.5)
      .sort((a, b) => (Math.hypot(a.x - primaryTarget.x, a.y - primaryTarget.y) - Math.hypot(b.x - primaryTarget.x, b.y - primaryTarget.y)) || (a.id < b.id ? -1 : 1))
      .slice(0, 4);
    for (const splash of splashTargets) {
      executeSingleHitAgainstEnemyV4(w, act, splash, triggerQueue, events, 0.85, effects);
    }
  }
  return hitPrimary;
}

export function accumulateChill(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, coldDamage: number): void {
  if (coldDamage <= 0 || !w.hero.combatEffects) return;
  enemy.chillProgress = (enemy.chillProgress ?? 0) + 20 * (1 + w.hero.combatEffects.chillBuildUpPct / 100);
  if (enemy.chillProgress >= 100) {
    enemy.chillProgress -= 100;
    enemy.chilledUntil = w.frame + 25;
  }
}

export function resolveGearDefenseEventV41(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, hook: 'on_block' | 'on_shield_broken' | 'on_dodge'): void {
  const h = w.hero;
  if (hook === 'on_dodge') {
    if (h.combatEffects) h.dodgeReadyFrame = w.frame + Math.ceil(10 / (1 + h.combatEffects.dodgeRecoveryPct / 100));
    return;
  }
  if (hook === 'on_block' && h.life > 0) h.life = Math.min(h.maxLife, h.life + (h.combatEffects?.onBlockHealFlat ?? 0));
  if (!w.triggers.some(t => t.hook === hook)) return;
  const eventSeq = w.nextEventSeq++;
  drainTriggerQueueV4(w, [{ frame: w.frame, eventSeq, rootId: `def:${eventSeq}`, hook, originKind: 'direct_action',
    baseKind: hook === 'on_block' ? 'B' : 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1,
    segmentWeight: 1, hasValidTarget: enemy.life > 0, targetId: enemy.id }]);
}
function rollHeroAvoidanceEventV4(w: SimBattleWorldV4): 'none' | 'on_block' | 'on_parry' | 'on_dodge' {
  const checks: Array<['on_block' | 'on_parry' | 'on_dodge', number]> = [
    ['on_block', Math.min(0.75, Math.max(0, w.hero.shieldBlockChance || 0))],
    ['on_parry', Math.min(0.50, Math.max(0, w.hero.weaponParryChance || 0))],
    ['on_dodge', Math.min(0.60, Math.max(0, w.hero.dodgeChance || 0))],
  ];
  for (const [ev, chance] of checks) {
    if (ev === 'on_dodge' && w.frame < (w.hero.dodgeReadyFrame ?? 0)) continue;
    if (chance <= 0) continue;
    const r = rollChanceV4(w.rng, 'combatHitAndCrit', chance);
    w.rng = r.streams;
    if (r.hit) return ev;
  }
  return 'none';
}

export function resolveDefenseReactionV4(w: SimBattleWorldV4, enemy: SimEnemyEntityV4,
  event: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken', events: CombatEventV4[]): void {
  const rootId = `def_${w.nextRootSeq++}`;
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null,
    kind: event === 'on_shield_broken' ? 'shield_broken' : 'evaded_or_blocked', actorId: 'hero', targetId: enemy.id, detail: event });
  if (event !== 'on_parry') resolveGearDefenseEventV41(w, enemy, event);
  if (event === 'on_block' && w.build.primaryMasteryId === '5B') {
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
    const counter = applySecondaryDamageV4(w, enemy, Math.round(24 + w.hero.equippedShieldPhys * 0.45 + w.hero.liveArmor * 0.06), 'phys');
    const heal = Math.min(w.hero.maxLife - w.hero.life, Math.round(counter * 0.1));
    w.hero.life += heal;
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'hit_resolved',
      actorId: 'hero', targetId: enemy.id, baseKind: 'B', damageByElement: [counter,0,0,0,0,0], detail: `shield_counter_heal:${heal}` });
  }
  triggerDirectedKeystoneOnDefenseEventV4(w, evaluateSkillPoolsV4(w.build, w.hero.softSkills), event, enemy, events);
}
export function stepEnemyPressureAttacksV4(w: SimBattleWorldV4, events: CombatEventV4[]): void {
  for (const enemy of w.enemies) {
    if (enemy.life <= 0 || !enemy.attackDamage || !enemy.attackIntervalFrames) continue;
    const due = enemy.nextAttackFrame ?? enemy.attackIntervalFrames;
    if (w.frame < due) continue;
    enemy.nextAttackFrame = w.frame + Math.ceil(enemy.attackIntervalFrames * ((enemy.chilledUntil ?? 0) > w.frame ? 1.25 : 1));

    const frontGuard = w.companions.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_guard' || u.role === 'golem' || u.role === 'bear'));
    if (frontGuard) {
      const outcome = applyDamageToCompanionV4(frontGuard, enemy.attackDamage, w.frame);
      if (outcome === 'undead_passive_death') w.companions = w.companions.filter((u) => u.uid !== frontGuard.uid);
      continue;
    }

    const avoided = rollHeroAvoidanceEventV4(w);
    if (avoided !== 'none') {
      resolveDefenseReactionV4(w, enemy, avoided, events);
      continue;
    }

    const prevShield = w.hero.shield;
    const heroTarget = {
      isMonster: false,
      resistances: w.hero.effectiveResistances ?? ([0, 0, 0, 0, 0, 0] as Vec6),
      playerMaxResCaps: w.hero.maxResCaps,
      armor: w.hero.v41DefenseWired ? w.hero.liveArmor : 0,
      physDr: w.hero.physDrPct ?? 0,
      vulnerabilityByElement: [w.hero.physVuln ?? 0, 0, 0, 0, 0, 0] as Vec6,
      currentShield: w.hero.shield,
      currentMana: w.hero.mana,
      manaTacticalFloor: w.hero.manaTacticalFloor,
      manaShieldGrants: w.hero.manaShieldRatio > 0 ? [{ absorbRatio: w.hero.manaShieldRatio }] : [],
      manaShieldDamagePerMana: 2.0,
      currentLife: Math.max(2, w.hero.life),
    };
    const mit = w.hero.v41DefenseWired
      ? resolveResistancesAndArmorV4({ preMitByElement: [enemy.attackDamage, 0, 0, 0, 0, 0], attackerLevel: w.build.level, target: heroTarget })
      : { postResByElement: [enemy.attackDamage, 0, 0, 0, 0, 0] as Vec6, totalMitigatedDamage: enemy.attackDamage };
    const absorb = resolveAbsorptionAndLifeChainV4({
      frame: w.frame, eventSeq: w.nextEventSeq++,
      postResByElement: mit.postResByElement, totalMitigatedDamage: mit.totalMitigatedDamage,
      target: heroTarget,
    });
    w.hero.shield = absorb.nextShield;
    w.hero.mana = absorb.nextMana;
    if (absorb.manaShieldLedgerRecord) w.resourceLedger.push(absorb.manaShieldLedgerRecord);
    w.hero.life = Math.max(1, w.hero.life - Math.min(w.hero.life - 1, absorb.actualLifeLost));
    if (prevShield > 0 && w.hero.shield <= 0) {
      resolveDefenseReactionV4(w, enemy, 'on_shield_broken', events);
    }
  }
}

export function stepEnemyAilmentsV4(w: SimBattleWorldV4, effects?: IndependentEffectsV4): void {
  const gear = w.hero.combatEffects;
  for (const enemy of w.enemies) {
    if (enemy.life <= 0 || !enemy.ailments.length) continue;
    const next: AilmentInstanceV4[] = [];
    const before = enemy.life;
    for (const ail of enemy.ailments) {
      const faster = ail.element === 'poison' ? gear?.poisonFasterTickPct ?? 0 : 0;
      let progress = (ail.tickProgress ?? (w.frame - 1) % 5) + 1 + faster / 100;
      let current: AilmentInstanceV4 | null = ail;
      while (current && progress >= 5) {
        const step = stepAilmentFiveFramesV4(current);
        applySecondaryDamageV4(w, enemy, step.tickDamage * (1 + (gear?.ailmentMagnitudePct ?? 0) / 100), current.element);
        current = step.nextInstance;
        progress -= 5;
      }
      if (current) next.push({ ...current, tickProgress: progress });
    }
    enemy.ailments = next;
    if (enemy.life < before) effects?.hits.push({ targetId: enemy.id, source: 'dot', damage: before - enemy.life });
  }
}
export interface IndependentEffectsV4 {
  hits: { rootId?: string; targetId: string; source: 'action' | 'instant' | 'dot' | 'secondary' | 'pulse' | 'companion' | 'projectile' | 'trigger'; damage: number }[];
}

export function resolveProjectileHitsV4(
  w: SimBattleWorldV4,
  hits: readonly ProjectileHitEventV4[],
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: IndependentEffectsV4,
): void {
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
    const routeMultiplier = ph.damageMultiplier * (1 + ph.singleEnemyRefractBonus);
    const shockVuln = (enemy.shockStacks ?? 0) * 0.06;
    const sunderPhysVuln = enemy.sunderedArmor ? 0.18 : 0;

    const hit = resolveDirectHit12StepsV4({
      frame: w.frame,
      eventSeq: w.nextEventSeq++,
      actor: buildActorContextV4(w),
      attributes: mods.attributes,
      actualPaidResource: ph.committedStartupPaid ?? 0,
      components: [{
        componentId: skillId, baseKind, activeHand: ph.activeHand, nativeSpellElement: nativeElement,
        routeMultiplier, effectiveSkillLevel, effectiveness, segmentWeight, tags,
        addedFlatDamage: baseKind === 'S' ? w.hero.spellAddedFlat : undefined,
        conversionEdges: mods.conversionEdges,
      }],
      incModifiers: mods.incModifiers,
      moreModifiers: mods.moreModifiers,
      rngStreams: w.rng,
      sunderAuthorized: w.hero.sunderAuthorized,
      critChanceBonus: w.hero.globalCritChance, critDamageBonus: w.hero.globalCritMultiBonus,
      sourcePenetration: hitPenetration(w, enemy),
      target: {
        isMonster: true, resistances: enemy.resistances,
        vulnerabilityByElement: [sunderPhysVuln, 0, 0, shockVuln, 0, 0],
        currentShield: 0, currentMana: 0, currentLife: enemy.life,
      },
    });
    if (hit.nextRngStreams) w.rng = hit.nextRngStreams;
    if (!hit.isEffectiveHit || !hit.mitigation) continue;

    effects?.hits.push({ rootId: ph.rootId, targetId: enemy.id, source: ph.heroActionBatch ? 'action' : 'projectile', damage: enemy.life - hit.mitigation.nextLife });
    enemy.life = hit.mitigation.nextLife;
    accumulateChill(w, enemy, hit.mitigation.postResByElement[2]);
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
    handler?.onEffectiveSegmentHit?.(w, pools, projAct, enemy, events);
    enqueueHitTriggersV4(w, projAct, 'projectile', enemy, hit.isCrit, triggerQueue);
  }
}

export function drainTriggerQueueV4(w: SimBattleWorldV4, triggerQueue: TriggerEventCandidateV4[], effects?: IndependentEffectsV4): void {
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  while (triggerQueue.length > 0) {
    const ev = triggerQueue.shift()!;
    const res = evaluateTriggerQueueStepV4({
      candidateEvent: ev, triggers: w.triggers, book: w.triggerBook,
      manaFloor: w.hero.manaTacticalFloor, costReductionPct: w.hero.combatEffects?.triggerManaCostReductionPct,
      currentMana: w.hero.mana, usableMaxMana, rngStreams: w.rng, nextEventSeq: () => w.nextEventSeq++,
    });
    w.hero.mana = res.nextMana;
    w.rng = res.nextRng;
    for (const f of res.fired) {
      if (f.ledgerRecord) w.resourceLedger.push(f.ledgerRecord);
      const tgt = w.enemies.find((e) => e.id === f.targetId && e.life > 0) ?? w.enemies.find((e) => e.life > 0);
      if (tgt) {
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(w, tgt, f.trigger.damageScalar, f.trigger.element, w.hero.sourcePenetration, true);
        effects?.hits.push({ targetId: tgt.id, source: 'trigger', damage: Math.min(tgt.life, effDmg) });
        tgt.life = Math.max(0, tgt.life - effDmg);
        if (f.depth < 2) {
          triggerQueue.push({
            frame: w.frame, eventSeq: w.nextEventSeq++, rootId: f.rootId,
            hook: 'on_effective_hit', originKind: 'trigger_proc',
            baseKind: ev.baseKind, tags: ev.tags, depth: f.depth, ancestorEffectIds: f.ancestorEffectIds,
            effectiveness: ev.effectiveness, segmentWeight: 1,
            hasValidTarget: tgt.life > 0 || w.enemies.some((e) => e.life > 0), targetId: tgt.id,
          });
        }
      }
    }
  }
}
