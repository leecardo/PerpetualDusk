/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Sub-Entity Mitigation, Chill & DoT Ailment Stepping,
 * Hero Avoidance / Defense Reactions (incl. resonanceThornsMult & 1B 15-pt +8% Fire/Cold resist),
 * FHR Hard-Control Scaling, Enemy Pressure Attacks & Trigger Queue Drain.
 */

import {
  ELEMENT_INDEX_V4,
  type BaseKindV4,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { triggerDirectedKeystoneOnDefenseEventV4 } from '../masteries/secondaryAndKeystone/directedKeystoneRuntime.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  resolveEffectiveHeroResistancesV44,
  resolveEnemyTacticalVulnV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { stepAilmentFiveFramesV4, type AilmentInstanceV4 } from '../math/ailments.js';
import { resolveAbsorptionAndLifeChainV4, resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { evaluateTriggerQueueStepV4, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { applyDamageToCompanionV4 } from './unitsAndCorpses.js';

export interface IndependentEffectsV4 {
  hits: {
    rootId?: string;
    targetId: string;
    source: 'action' | 'instant' | 'dot' | 'secondary' | 'pulse' | 'companion' | 'projectile' | 'trigger';
    baseKind?: BaseKindV4;
    kernelSustainApplied?: boolean;
    damage: number;
  }[];
}

export function computeHardControlFramesWithFhrV43(rawControlFrames: number, globalFhrPct = 0): number {
  const safeRaw = Math.max(0, Math.round(rawControlFrames));
  if (safeRaw <= 0) return 0;
  const effFhr = Math.max(0, globalFhrPct);
  return Math.max(3, Math.ceil(safeRaw / (1 + effFhr / 100)));
}

export function applyHeroHardControlV43(w: SimBattleWorldV4, rawControlFrames: number): number {
  const scaled = computeHardControlFramesWithFhrV43(rawControlFrames, w.hero.globalFhrPct ?? 0);
  if (scaled <= 0) return 0;
  const nextEnd = Math.max(w.hero.hardControlEndFrame, w.frame + scaled);
  w.hero.isHardControlled = true;
  w.hero.hardControlEndFrame = nextEnd;
  w.hero.lastFhrScaledControlEndFrame = nextEnd;
  return scaled;
}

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
  const { plagueVuln, arcaneVuln } = resolveEnemyTacticalVulnV44(w.frame, enemy);
  const hasTacVuln = plagueVuln > 0 || arcaneVuln > 0;
  return resolveResistancesAndArmorV4({
    preMitByElement: pre,
    attackerLevel: w.build.level,
    sunderAuthorized: inheritsHeroSunder ? w.hero.sunderAuthorized : undefined,
    sourcePenetration: ownPen,
    targetResDebuff: strip > 0 ? [strip, strip, strip, strip, strip, strip] : undefined,
    target: {
      isMonster: true,
      resistances: enemy.resistances,
      vulnerabilityByElement: hasTacVuln ? [0, plagueVuln, 0, 0, plagueVuln, arcaneVuln] : undefined,
      currentShield: 0,
      currentMana: 0,
      currentLife: enemy.life,
    },
  }).totalMitigatedDamage;
}

export function applySecondaryDamageV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  raw: number,
  element: ElementV4,
  pen: Vec6 | undefined = w.hero.sourcePenetration,
): number {
  const lost = Math.min(enemy.life, resolveSubEntityDamageAgainstEnemyV4(w, enemy, raw, element, pen, true));
  enemy.life -= lost;
  return lost;
}

export function accumulateChill(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, coldDamage: number): void {
  if (coldDamage <= 0) return;
  const buildUpPct = w.hero.combatEffects?.chillBuildUpPct ?? 0;
  enemy.chillProgress = (enemy.chillProgress ?? 0) + 20 * (1 + buildUpPct / 100);
  if (enemy.chillProgress >= 100) {
    enemy.chillProgress -= 100;
    enemy.chilledUntil = Math.max(enemy.chilledUntil ?? 0, w.frame + 25);
  }
}

export function drainTriggerQueueV4(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  effects?: IndependentEffectsV4,
): void {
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
        const isInhTrig = !f.trigger.triggerId.startsWith('hero:');
        const elemIdx = ELEMENT_INDEX_V4[f.trigger.element];
        const incMult = isInhTrig ? (1 + Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0) * 0.65) : 1;
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(w, tgt, f.trigger.damageScalar * incMult, f.trigger.element, w.hero.sourcePenetration, true);
        effects?.hits.push({ targetId: tgt.id, source: 'trigger', damage: Math.min(tgt.life, effDmg) });
        tgt.life = Math.max(0, tgt.life - effDmg);
        if (f.depth < 2 && ev.originKind !== 'persistent_pulse') {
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

export function resolveGearDefenseEventV41(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  hook: 'on_block' | 'on_shield_broken' | 'on_dodge',
): void {
  const h = w.hero;
  if (hook === 'on_dodge') {
    if (h.combatEffects) h.dodgeReadyFrame = w.frame + Math.ceil(10 / (1 + h.combatEffects.dodgeRecoveryPct / 100));
    return;
  }
  if (hook === 'on_block' && h.life > 0) h.life = Math.min(h.maxLife, h.life + (h.combatEffects?.onBlockHealFlat ?? 0));
  if (!w.triggers.some((t) => t.hook === hook)) return;
  const eventSeq = w.nextEventSeq++;
  drainTriggerQueueV4(w, [{
    frame: w.frame, eventSeq, rootId: `def:${eventSeq}`, hook, originKind: 'direct_action',
    baseKind: hook === 'on_block' ? 'B' : 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1,
    segmentWeight: 1, hasValidTarget: enemy.life > 0, targetId: enemy.id,
  }]);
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
    const r = rollChanceV4(w.rng, 'triggerAndProc', chance);
    w.rng = r.streams;
    if (r.hit) return ev;
  }
  return 'none';
}

export function resolveDefenseReactionV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  event: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken',
  events: CombatEventV4[],
): void {
  const rootId = `def_${w.nextRootSeq++}`;
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null,
    kind: event === 'on_shield_broken' ? 'shield_broken' : 'evaded_or_blocked',
    actorId: 'hero', targetId: enemy.id, detail: event,
  });
  if (event !== 'on_parry') resolveGearDefenseEventV41(w, enemy, event);
  if (event === 'on_block' && w.build.primaryMasteryId === '5B') {
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
    const thornsMult = evaluateWorldSecondaryPassivesV43(w).resonanceThornsMult;
    const counter = applySecondaryDamageV4(
      w,
      enemy,
      Math.round((24 + w.hero.equippedShieldPhys * 0.45 + w.hero.liveArmor * 0.06) * thornsMult),
      'phys',
    );
    const heal = Math.min(w.hero.maxLife - w.hero.life, Math.round(counter * 0.1));
    w.hero.life += heal;
    events.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'hit_resolved',
      actorId: 'hero', targetId: enemy.id, baseKind: 'B', damageByElement: [counter, 0, 0, 0, 0, 0], detail: `shield_counter_heal:${heal}`,
    });
  }
  triggerDirectedKeystoneOnDefenseEventV4(w, evaluateSkillPoolsV4(w.build, w.hero.softSkills), event, enemy, events);
}

function tryRollProxyDefenseKeystoneV43(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  chance: number,
  events: CombatEventV4[],
): void {
  if (w.keystoneConfig?.template !== 'DefenseReaction' || w.frame < w.keystoneState.icdEndFrame) return;
  const r = rollChanceV4(w.rng, 'combatHitAndCrit', chance);
  w.rng = r.streams;
  if (r.hit) {
    triggerDirectedKeystoneOnDefenseEventV4(w, evaluateSkillPoolsV4(w.build, w.hero.softSkills), 'on_block', enemy, events);
  }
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
      tryRollProxyDefenseKeystoneV43(w, enemy, 0.35, events);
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
      resistances: resolveEffectiveHeroResistancesV44(w),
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
    const shieldAbsorbed = Math.max(0, prevShield - absorb.nextShield);
    if (shieldAbsorbed > 0 && (w.hero.tacticalShieldBonus ?? 0) > 0) {
      w.hero.tacticalShieldBonus = Math.max(0, (w.hero.tacticalShieldBonus ?? 0) - shieldAbsorbed);
    }
    w.hero.shield = absorb.nextShield;
    w.hero.mana = absorb.nextMana;
    if (absorb.manaShieldLedgerRecord) w.resourceLedger.push(absorb.manaShieldLedgerRecord);
    w.hero.life = Math.max(1, w.hero.life - Math.min(w.hero.life - 1, absorb.actualLifeLost));
    if (prevShield > 0 && w.hero.shield <= 0) {
      resolveDefenseReactionV4(w, enemy, 'on_shield_broken', events);
    } else if (w.hero.shield > 0 || w.hero.liveArmor > 0 || (w.hero.physDrPct ?? 0) > 0 || w.hero.manaShieldRatio > 0) {
      tryRollProxyDefenseKeystoneV43(w, enemy, 0.40, events);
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
        const elemIdx = ELEMENT_INDEX_V4[current.element];
        const elemDotMult = 1 + Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0) * 0.60;
        const magMult = 1 + (gear?.ailmentMagnitudePct ?? 0) / 100;
        applySecondaryDamageV4(w, enemy, step.tickDamage * magMult * elemDotMult, current.element, w.hero.sourcePenetration);
        current = step.nextInstance;
        progress -= 5;
      }
      if (current) next.push({ ...current, tickProgress: progress });
    }
    enemy.ailments = next;
    if (enemy.life < before) effects?.hits.push({ targetId: enemy.id, source: 'dot', damage: before - enemy.life });
  }
}
