/**
 * PerpetualDusk V4 · 56 Directed Dual-Class Keystones & 8 Class Expertise Keystones
 * Guarantees directional behavioral asymmetry (A+B !== B+A) and zero-defect 300-card contracts.
 */

import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4 } from '../../contracts/index.js';
import { computeHighLevelPeakFactorV48 } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import { applySecondaryDamageV4, resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { stepKeystoneTemplateV4, type KeystoneRuntimeConfigV4 } from '../../runtime/keystoneTemplates.js';
import { repositionPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';
import { tryExecuteCasterDirectionalKeystoneV43 } from './casterSecondaryEnhancementsV43.js';
import {
  resolveDefenseReactionAdaptivePayoffV44,
  tryExecuteClassExpertiseKeystoneV44,
  tryExecutePriorityCrossClassKeystoneV44,
} from './expertiseAndPriorityPairsV44.js';
import { isTriMasteryBenchmark12PairV46, onTriMasteryCrossClassBlockReactionV46 } from './triMasteryCrossClassV46.js';

export const SINGLE_WOLF_UID_78 = 'keystone_single_wolf_78';

const NON_WEAPON_ATTACK_CLASSES = new Set(['c1_elementalist', 'c2_necromancer', 'c3_astromancer']);
const NON_PROJECTILE_MASTERIES = new Set(['2A', '2B', '3B', '4A', '4B', '4C', '5A', '5B', '6B', '8A', '8B', '8C']);
const ZONE_ACTION_TAGS_V43 = new Set(['projectile', 'persistent_field', 'hammer_orbit', 'construct', 'aoe']);

export function computeScaledKeystoneRawDamageV43(
  world: SimBattleWorldV4,
  effectiveSkillLevel: number,
  element: ElementV4,
  kScale: number,
  coeff = 1.0,
): number {
  const elemIdx = ELEMENT_INDEX_V4[element];
  const elemInc = Math.max(0, world.hero.globalIncByElement?.[elemIdx] ?? 0);
  return Math.round((22 + world.build.level * 3.0 + effectiveSkillLevel * 3.2) * coeff * (1 + elemInc) * kScale);
}

export function resolveActiveKeystoneConfigV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
): KeystoneRuntimeConfigV4 | null {
  if (!pools.keystoneActive) return null;
  const { build } = world;
  if (build.secondary.kind === 'class_expertise') {
    const exp = V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === build.primaryClassId);
    const ad = exp?.keystoneAdaptations[build.primaryMasteryId];
    if (!ad) return null;
    const icd = (ad.template === 'Cooldown' || ad.template === 'Transform') ? 50 : 25;
    return { adaptationId: ad.adaptationId, template: ad.template, countThreshold: 3, groupIcdFrames: icd, paidPoolThreshold: 24, upkeepPeriodFrames: 25 };
  }
  if (build.secondary.kind === 'dual_class') {
    const pair = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
      (p) => p.primaryClassId === build.primaryClassId && p.secondaryClassId === build.secondary.secondaryClassId,
    );
    const variant = pair?.variants.find((v) => v.secondaryMasteryId === build.secondary.secondaryMasteryId);
    if (!pair || !variant) return null;
    const icd = (variant.template === 'Cooldown' || variant.template === 'Transform') ? 50 : 25;
    return {
      adaptationId: `${pair.pairId}::${variant.secondaryMasteryId}`, template: variant.template,
      countThreshold: 3, groupIcdFrames: icd, paidPoolThreshold: 24, upkeepPeriodFrames: 25,
    };
  }
  return null;
}

export function sync7Plus8SingleWolfEntityV4(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): void {
  const existingIdx = world.companions.findIndex((u) => u.uid === SINGLE_WOLF_UID_78);
  if (!pools.singleWolfEntityActive) {
    if (existingIdx >= 0) world.companions.splice(existingIdx, 1);
    return;
  }
  if (existingIdx >= 0 || computeUsedSummonCapacityV4(world.companions) + 2 > world.hero.summonCap) return;
  const hK = pools.effectiveSecondaryColumns.k;
  const lvlScale = 1 + Math.max(0, world.build.level - 1) * 0.042;
  const secBoost = (1 + (hK - 5) * 0.04 + pools.effectiveSecondaryColumns.r * 0.02) * lvlScale;
  const loneWolfMod = world.hero.v41DefenseWired ? computeHighLevelPeakFactorV48(world.build.level, 0.58) : 1;
  world.companions.push(
    buildHeroSummonUnitV43(world, {
      uid: SINGLE_WOLF_UID_78, category: 'Beast', role: 'wolf', summonCapCost: 2,
      unscaledMaxLife: Math.round(220 * secBoost), unscaledAttackScalar: Math.round(36 * secBoost * loneWolfMod),
      baseActionIntervalFrames: 13, nextActionDelayFrames: loneWolfMod < 1 ? 8 : 4, pos: { x: 2.0, y: 0.2 },
    }),
  );
}

export function isPrimaryCombatZoneActiveV43(world: SimBattleWorldV4, draft?: CreateActionParamsV4): boolean {
  if (draft && (draft.spawnsProjectile || draft.spawnsPersistentKind || draft.tags.some((t) => ZONE_ACTION_TAGS_V43.has(t)))) return true;
  const h = world.hero;
  if (Boolean(h.activeAuraId) || h.shield > 0 || h.manaShieldRatio > 0 || h.weaponParryChance > 0 || h.shieldBlockChance > 0 || h.secondaryResource > 0) {
    return true;
  }
  if (world.persistentObjects.some((o) => o.terminationReason === null) || world.projectiles.length > 0) return true;
  if (world.companions.some((u) => u.state === 'ACTIVE')) return true;
  return world.enemies.some((e) => e.life > 0 && (e.ailments.length > 0 || Boolean(e.markedPrey) || (e.chilledUntil ?? 0) > world.frame || (e.shockStacks ?? 0) > 0));
}

function isSecondaryCombatZoneActiveV43(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): boolean {
  const h = world.hero;
  return Boolean(
    h.activeAuraId || h.shield > 0 || h.manaShieldRatio > 0 || h.shieldBlockChance > 0 || (h.dodgeChance ?? 0) > 0 ||
    world.persistentObjects.some((o) => o.terminationReason === null) || world.companions.some((u) => u.state === 'ACTIVE') ||
    world.triggers.length > 0 || pools.effectiveInheritanceLevel > 0 || pools.effectiveSecondaryColumns.r > 0,
  );
}

export function stepDirectedKeystoneUpkeepPulseV43(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  events: CombatEventV4[],
): void {
  const cfg = world.keystoneConfig;
  if (!cfg || !pools.keystoneActive || cfg.template !== 'Upkeep') return;
  if (isTriMasteryBenchmark12PairV46(world.build.primaryMasteryId, world.build.secondary.secondaryMasteryId)) return;
  const target = world.enemies.find((e) => e.life > 0);
  if (!target) return;
  const res = stepKeystoneTemplateV4(cfg, world.keystoneState, {
    frame: world.frame, isRootAction: false, hasValidTarget: true, currentMana: world.hero.mana,
    primaryZoneActive: isPrimaryCombatZoneActiveV43(world),
    secondaryZoneActive: isSecondaryCombatZoneActiveV43(world, pools),
  });
  if (!res.fired) return;
  const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.025;
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === world.build.primaryMasteryId);
  const qSpec = pm?.slots.Q;
  const elem = qSpec?.components[0].nativeElement ?? 'magic';
  const activeSynergyAllies = world.companions.filter(
    (u) => u.state === 'ACTIVE' && (u.category === 'Beast' || u.category === 'Undead' || u.category === 'Mercenary'),
  );
  const qComp = qSpec?.components[0];
  const pulseDraft: CreateActionParamsV4 = {
    rootId: `upkeep_${world.frame}`, actorId: 'hero', payerId: 'hero', ownerId: 'hero',
    skillId: qSpec?.skillId ?? 'upkeep_pulse', slot: 'Q', baseKind: qComp?.baseKind ?? 'S',
    nativeElement: elem, tags: qComp?.tags ?? ['spell'], targetId: target.id, frame: world.frame,
    windupFrames: 4, totalActionFrames: 8, routeMultiplier: 1,
    effectiveSkillLevel: pools.effectiveSlotLevels.Q, effectiveness: 1, segmentWeight: 1, committedStartupPaid: 0,
  };
  executeDirectionalKeystonePayoff(world, pools, cfg, pulseDraft, events, kScale, false, activeSynergyAllies, target);
}

function executeNonWeapon4CKeystoneV43(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimBattleWorldV4['enemies'][number],
): CreateActionParamsV4 {
  const activeUndead = world.companions.filter((u) => u.category === 'Undead' && u.state === 'ACTIVE');
  events.push({
    frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId,
    parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_nonweapon_4c_elite_command',
  });
  if (activeUndead.length > 0) {
    for (const u of activeUndead) {
      const elem = u.attackElement ?? 'phys';
      const elemInc = Math.max(0, world.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
      const eliteDmg = Math.round(u.attackScalar * (world.hero.unitDamageMult || 1) * (1 + elemInc) * 0.85 * kScale);
      applySecondaryDamageV4(world, target, eliteDmg, elem, u.sourcePenetration ?? world.hero.sourcePenetration);
    }
    return { ...draft, windupFrames: draft.windupFrames + 5, totalActionFrames: draft.totalActionFrames + 5, routeMultiplier: draft.routeMultiplier * (1.24 * kScale) };
  }
  const shockRaw = computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, draft.nativeElement, kScale, 0.95);
  applySecondaryDamageV4(world, target, shockRaw, draft.nativeElement, world.hero.sourcePenetration);
  const heavyCastMult = 1 + Math.min(0.36, 0.18 + (kScale - 1) * 0.48);
  return { ...draft, windupFrames: draft.windupFrames + 1, totalActionFrames: draft.totalActionFrames + 1, routeMultiplier: draft.routeMultiplier * heavyCastMult };
}

function executeDruidBeastElemCarrierV44(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  secMastery: '1A' | '1B',
  activeSynergyAllies: SimBattleWorldV4['companions'],
  target: SimBattleWorldV4['enemies'][number],
): CreateActionParamsV4 {
  const activeBeasts = activeSynergyAllies.filter((u) => u.category === 'Beast');
  const packCount = Math.max(1, activeBeasts.length);
  const lead = activeBeasts[0] ?? activeSynergyAllies[0];
  const imbueElem: ElementV4 = secMastery === '1A' ? 'light' : 'fire';
  const packMult = 1 + Math.min(3, packCount - 1) * 0.22;
  const raw = computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, imbueElem, kScale, 0.92 * packMult);
  const arcTargets = [target, ...world.enemies.filter((e) => e.id !== target.id && e.life > 0).slice(0, Math.min(2, packCount - 1))];
  arcTargets.forEach((t, idx) => {
    const scaled = idx === 0 ? raw : Math.round(raw * 0.58);
    t.life = Math.max(0, t.life - resolveSubEntityDamageAgainstEnemyV4(world, t, scaled, imbueElem, lead.sourcePenetration ?? world.hero.sourcePenetration, lead.category !== 'Mercenary'));
    if (secMastery === '1A') {
      t.shockStacks = Math.min(5, (t.shockStacks ?? 0) + 1);
      t.shockExpireFrame = world.frame + 125;
    }
  });
  events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: lead.uid, detail: `keystone_8_beast_carrier_${secMastery}` });
  return draft;
}

function executeDirectionalKeystonePayoff(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  cfg: KeystoneRuntimeConfigV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  isNonWeaponPlus4C: boolean,
  activeSynergyAllies: SimBattleWorldV4['companions'],
  target: SimBattleWorldV4['enemies'][number],
): CreateActionParamsV4 {

  const expHandled = tryExecuteClassExpertiseKeystoneV44(world, cfg, draft, events, kScale, target);
  if (expHandled) return expHandled;
  const prioHandled = tryExecutePriorityCrossClassKeystoneV44(world, pools, draft, events, kScale, target);
  if (prioHandled) return prioHandled;

  const secMastery = world.build.secondary.secondaryMasteryId;
  const priClass = world.build.primaryClassId;
  const priMastery = world.build.primaryMasteryId;

  if (isNonWeaponPlus4C && draft.slot === 'Q') return executeNonWeapon4CKeystoneV43(world, draft, events, kScale, target);

  if (priClass === 'c4_bloodsworn' && secMastery === '2A') {
    const wardGain = Math.round((45 + world.build.level * 2.2 + world.hero.maxLife * 0.04) * kScale);
    world.hero.shield = Math.min(world.hero.maxLife * 0.45, world.hero.shield + wardGain);
    applySecondaryDamageV4(world, target, computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, 'phys', kScale, 0.75), 'phys', world.hero.sourcePenetration);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_4_2a_bone_ward' });
    return draft;
  }

  if (NON_PROJECTILE_MASTERIES.has(priMastery) && secMastery === '7B') {
    const activeField = world.persistentObjects.find((o) => o.terminationReason === null);
    const movedDist = activeField ? Math.hypot(activeField.pos.x - target.x, activeField.pos.y - target.y) : 0;
    if (activeField) {
      repositionPersistentObjectV4(activeField, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
      events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'object_repositioned', actorId: activeField.uid, detail: 'keystone_7b_reposition_no_reset' });
    }
    if (!activeField || movedDist <= 0.5) {
      const bladeElem: ElementV4 = priClass === 'c8_druid' ? 'phys' : draft.nativeElement;
      applySecondaryDamageV4(world, target, computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, bladeElem, kScale, 0.95), bladeElem, world.hero.sourcePenetration);
      if (!activeField) {
        const detail = priClass === 'c8_druid' ? 'keystone_8c_7b_pack_redirect' : 'keystone_7b_fission_return';
        events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail });
      }
    }
    return draft;
  }

  const singleWolfShareMod = pools.singleWolfEntityActive ? computeHighLevelPeakFactorV48(world.build.level, 0.55) : 1;
  if (priClass === 'c7_ranger' && secMastery === '8A') {
    applySecondaryDamageV4(world, target, computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, 'phys', kScale, 1.05 * singleWolfShareMod), 'phys', world.hero.sourcePenetration);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_7_8a_impact_nature_burst' });
    return draft;
  }

  if (priClass === 'c8_druid' && (secMastery === '1A' || secMastery === '1B') && activeSynergyAllies.length > 0) {
    return executeDruidBeastElemCarrierV44(world, draft, events, kScale, secMastery, activeSynergyAllies, target);
  }

  if (cfg.template === 'Unit' && activeSynergyAllies.length > 0) {
    const leadAlly = activeSynergyAllies[0];
    const detailTag = priClass === 'c8_druid' ? `keystone_8_beast_carrier_${secMastery}` : `keystone_ally_assist_${leadAlly.uid}`;
    const allyElem: ElementV4 = leadAlly.attackElement ?? 'phys';
    const raw = computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, allyElem, kScale, 0.85) +
      Math.round(leadAlly.attackScalar * (world.hero.unitDamageMult || 1) * 0.45);
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(world, target, raw, allyElem, leadAlly.sourcePenetration ?? world.hero.sourcePenetration, leadAlly.category !== 'Mercenary'));
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: leadAlly.uid, detail: detailTag });
    return draft;
  }

  const casterHandled = tryExecuteCasterDirectionalKeystoneV43(world, cfg, draft, events, kScale, target);
  if (casterHandled) return casterHandled;

  const scaledPayoff = computeScaledKeystoneRawDamageV43(world, draft.effectiveSkillLevel, draft.nativeElement, kScale, 0.92 * singleWolfShareMod);
  applySecondaryDamageV4(world, target, scaledPayoff, draft.nativeElement, world.hero.sourcePenetration);
  if (cfg.template === 'ActualPaid' || cfg.template === 'Upkeep') {
    world.hero.shield = Math.min(world.hero.maxLife * 0.45, world.hero.shield + Math.round((16 + world.build.level * 0.6) * kScale));
  }
  events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: `keystone_${cfg.adaptationId}` });
  return draft;
}

export function applyDirectedKeystoneOnActionV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
): CreateActionParamsV4 {
  const cfg = world.keystoneConfig;
  if (!cfg || !pools.keystoneActive) return draft;
  if (isTriMasteryBenchmark12PairV46(world.build.primaryMasteryId, world.build.secondary.secondaryMasteryId)) return draft;
  const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.025;
  const secMastery = world.build.secondary.secondaryMasteryId;
  const isNonWeaponPlus4C = NON_WEAPON_ATTACK_CLASSES.has(world.build.primaryClassId) && (secMastery === '4C' || secMastery === '4A');
  const target = world.enemies.find((e) => e.life > 0);
  const activeSynergyAllies = world.companions.filter((u) => u.state === 'ACTIVE' && (u.category === 'Beast' || u.category === 'Undead' || u.category === 'Mercenary'));

  const res = stepKeystoneTemplateV4(cfg, world.keystoneState, {
    frame: world.frame, isRootAction: true, rootId: draft.rootId,
    actualPaidAmount: draft.committedStartupPaid + (world.build.primaryMasteryId === '6B' && draft.slot === 'Q' ? Math.max(1, world.hero.lastConsumedOrbs) * 9 : 0), hasValidTarget: Boolean(target), currentMana: world.hero.mana,
    primaryZoneActive: isPrimaryCombatZoneActiveV43(world, draft),
    secondaryZoneActive: isSecondaryCombatZoneActiveV43(world, pools),
    hasActiveAliveSynergyUnit: activeSynergyAllies.length > 0,
    transformChargeReady: isNonWeaponPlus4C ? draft.slot === 'Q' : true,
  });
  if (!res.fired || !target) return draft;
  return executeDirectionalKeystonePayoff(world, pools, cfg, draft, events, kScale, isNonWeaponPlus4C, activeSynergyAllies, target);
}

export function triggerDirectedKeystoneOnDefenseEventV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  defenseEvent: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken',
  attacker: SimBattleWorldV4['enemies'][number],
  events: CombatEventV4[],
): boolean {
  const cfg = world.keystoneConfig;
  if (!cfg || !pools.keystoneActive || cfg.template !== 'DefenseReaction' || attacker.life <= 0) return false;
  if (world.build.primaryMasteryId === '5B' && world.build.secondary.secondaryMasteryId === '6C') {
    return defenseEvent === 'on_block' ? onTriMasteryCrossClassBlockReactionV46(world, pools, attacker, events) : false;
  }
  const res = stepKeystoneTemplateV4(cfg, world.keystoneState, {
    frame: world.frame, hasValidTarget: attacker.life > 0, currentMana: world.hero.mana, defenseEvent,
  });
  if (!res.fired) return false;
  resolveDefenseReactionAdaptivePayoffV44(world, pools, cfg, defenseEvent, attacker, events);
  return true;
}
