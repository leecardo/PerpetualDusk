/**
 * PerpetualDusk V4 · 56 Directed Dual-Class Keystones & 8 Class Expertise Keystones
 * Guarantees directional behavioral asymmetry (A+B !== B+A) and special contracts:
 *  - 7+8 (k >= 5): Strictly 1 real Beast Hunting Wolf (summonCapCost=2, DOWNED_IN_PLACE revive);
 *    reverse 8+7 schedules pack/target without spawning a keystone wolf!
 *  - Non-weapon-attack + 4A/4C (e.g. 2A+4C): Consumes real charge frames to empower Elite Command;
 *    reverse 4C+2A builds Bone Ward on heavy weapon strikes!
 *  - Non-projectile + 7B (e.g. 8A+7B): Repositions persistent field without refreshing endFrame/nextTickFrame;
 *    reverse 7B+8A triggers localized nature phenomenon at projectile impact!
 *  - Non-summoner + 8C (e.g. 1B+8C): Coordinates Mercenary focus (pauses while downed);
 *    reverse 8C+1B imbues beast pack strikes with elemental damage!
 */

import type { CombatEventV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import { applySecondaryDamageV4, resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { stepKeystoneTemplateV4, type KeystoneRuntimeConfigV4 } from '../../runtime/keystoneTemplates.js';
import { repositionPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { buildHeroSummonUnitV43, KEYSTONE_SINGLE_WOLF_UID_V43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';

export const SINGLE_WOLF_UID_78 = KEYSTONE_SINGLE_WOLF_UID_V43;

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
    return {
      adaptationId: ad.adaptationId,
      template: ad.template,
      countThreshold: 3,
      groupIcdFrames: 25,
      paidPoolThreshold: 24,
      upkeepPeriodFrames: 25,
    };
  }

  if (build.secondary.kind === 'dual_class') {
    const pair = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
      (p) => p.primaryClassId === build.primaryClassId && p.secondaryClassId === build.secondary.secondaryClassId,
    );
    const variant = pair?.variants.find((v) => v.secondaryMasteryId === build.secondary.secondaryMasteryId);
    if (!pair || !variant) return null;
    return {
      adaptationId: `${pair.pairId}::${variant.secondaryMasteryId}`,
      template: variant.template,
      countThreshold: 3,
      groupIcdFrames: 25,
      paidPoolThreshold: 24,
      upkeepPeriodFrames: 25,
    };
  }
  return null;
}

export function sync7Plus8SingleWolfEntityV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
): void {
  const existingIdx = world.companions.findIndex((u) => u.uid === SINGLE_WOLF_UID_78);
  if (!pools.singleWolfEntityActive) {
    // Unequipping/disabling 7+8 single-wolf removes ONLY the keystone wolf (never Mercenary!)
    if (existingIdx >= 0) {
      world.companions.splice(existingIdx, 1);
    }
    return;
  }

  // Strictly 1 wolf allowed; deeper k & 8C points scale quality/survival, NEVER spawning a 2nd wolf!
  if (existingIdx >= 0) return;
  const usedCap = computeUsedSummonCapacityV4(world.companions);
  if (usedCap + 2 > world.hero.summonCap) return;

  const hK = pools.effectiveSecondaryColumns.k;
  const secBoost = 1 + (hK - 5) * 0.06 + pools.effectiveSecondaryColumns.r * 0.03;
  const wolfHp = Math.round(240 * secBoost);
  const wolfAtk = Math.round(38 * secBoost);

  world.companions.push(
    buildHeroSummonUnitV43(world, {
      uid: SINGLE_WOLF_UID_78,
      category: 'Beast',
      role: 'wolf',
      summonCapCost: 2,
      unscaledMaxLife: wolfHp,
      unscaledAttackScalar: wolfAtk,
      baseActionIntervalFrames: 13,
      nextActionDelayFrames: 4,
      pos: { x: 2.0, y: 0.2 },
    }),
  );
}

const NON_WEAPON_ATTACK_CLASSES = new Set(['c1_elementalist', 'c2_necromancer', 'c3_astromancer']);
const NON_PROJECTILE_MASTERIES = new Set(['2A', '2B', '3B', '4A', '4B', '4C', '5A', '5B', '6B', '8A', '8B', '8C']);

function executeDirectionalKeystonePayoff(
  world: SimBattleWorldV4,
  cfg: KeystoneRuntimeConfigV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  isNonWeaponPlus4C: boolean,
  activeSynergyAllies: SimBattleWorldV4['companions'],
  target: SimBattleWorldV4['enemies'][number],
): CreateActionParamsV4 {
  const secMastery = world.build.secondary.secondaryMasteryId;
  const priClass = world.build.primaryClassId;
  const priMastery = world.build.primaryMasteryId;
  // Apply directional adaptation effect (Primary drives -> Secondary theme adapts!)
  if (isNonWeaponPlus4C && draft.slot === 'Q') {
    // e.g. 2A + 4C: Real +5F charge windup empowers active undead Elite Command strike!
    for (const u of world.companions) {
      if (u.category === 'Undead' && u.state === 'ACTIVE') {
        const eliteDmg = Math.round(u.attackScalar * (world.hero.unitDamageMult || 1) * 0.85 * kScale);
        applySecondaryDamageV4(world, target, eliteDmg, u.attackElement ?? 'phys', u.sourcePenetration ?? world.hero.sourcePenetration);
      }
    }
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_nonweapon_4c_elite_command' });
    return { ...draft, windupFrames: draft.windupFrames + 5, totalActionFrames: draft.totalActionFrames + 5, routeMultiplier: draft.routeMultiplier * (1.18 * kScale) };
  }

  // Reverse 4C + 2A (or 4x + 2A): Weapon strike builds Bone Ward shield on hero!
  if (priClass === 'c4_bloodsworn' && secMastery === '2A') {
    world.hero.shield = Math.min(world.hero.maxLife * 0.45, world.hero.shield + Math.round(35 * kScale));
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_4_2a_bone_ward' });
    return draft;
  }

  // Non-projectile primary + 7B Transform (e.g. 8A + 7B): Repositions active persistent field without resetting endFrame/nextTickFrame!
  if (NON_PROJECTILE_MASTERIES.has(priMastery) && secMastery === '7B') {
    const activeField = world.persistentObjects.find((o) => o.terminationReason === null);
    if (activeField) {
      repositionPersistentObjectV4(activeField, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
      events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'object_repositioned', actorId: activeField.uid, detail: 'keystone_7b_reposition_no_reset' });
    } else if (priClass === 'c8_druid') {
      // e.g. 8C + 7B pack focus redirect without spawning extra wolf
      applySecondaryDamageV4(world, target, Math.round(32 * kScale), 'phys', world.hero.sourcePenetration);
      events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_8c_7b_pack_redirect' });
    }
    return draft;
  }

  // Reverse 7B + 8A (or 7x + 8A): Ranged projectile impact spawns localized nature burst!
  if (priClass === 'c7_ranger' && secMastery === '8A') {
    applySecondaryDamageV4(world, target, Math.round(40 * kScale), 'cold', world.hero.sourcePenetration);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_7_8a_impact_nature_burst' });
    return draft;
  }

  // 8 + 1 (e.g. 8C + 1B): Beast pack / nature carrier imbues specified element
  if (priClass === 'c8_druid' && (secMastery === '1A' || secMastery === '1B') && activeSynergyAllies.length > 0) {
    const lead = activeSynergyAllies[0];
    const imbueElem = secMastery === '1A' ? 'light' : 'fire';
    const eff = resolveSubEntityDamageAgainstEnemyV4(world, target, Math.round(34 * kScale), imbueElem, lead.sourcePenetration ?? world.hero.sourcePenetration, lead.category !== 'Mercenary');
    target.life = Math.max(0, target.life - eff);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: lead.uid, detail: `keystone_8_beast_carrier_${secMastery}` });
    return draft;
  }

  // Unit synergy (e.g. 1B + 8C Mercenary focus, 7B + 8C Single-Wolf flank)
  if (cfg.template === 'Unit' && activeSynergyAllies.length > 0) {
    const leadAlly = activeSynergyAllies[0];
    const detailTag = priClass === 'c8_druid'
      ? `keystone_8_beast_carrier_${secMastery}`
      : `keystone_ally_assist_${leadAlly.uid}`;
    const eff = resolveSubEntityDamageAgainstEnemyV4(world, target, Math.round(34 * kScale), leadAlly.attackElement ?? 'phys', leadAlly.sourcePenetration ?? world.hero.sourcePenetration, leadAlly.category !== 'Mercenary');
    target.life = Math.max(0, target.life - eff);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: leadAlly.uid, detail: detailTag });
    return draft;
  }

  // Scaled directional keystone payoff routed through standard resistance & penetration pipeline (eliminates flat 28*kScale!)
  const scaledPayoff = Math.round((22 + world.build.level * 3.0 + draft.effectiveSkillLevel * 3.2) * kScale);
  const effPayoff = resolveSubEntityDamageAgainstEnemyV4(world, target, scaledPayoff, draft.nativeElement, world.hero.sourcePenetration, true);
  target.life = Math.max(0, target.life - effPayoff);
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

  const hK = pools.effectiveSecondaryColumns.k;
  const kScale = 1 + hK * 0.025;
  const secMastery = world.build.secondary.secondaryMasteryId;
  const priClass = world.build.primaryClassId;
  const priMastery = world.build.primaryMasteryId;
  const target = world.enemies.find((e) => e.life > 0);

  // 1. Non-weapon-attack primary + 4A/4C Transform: pay real charge frames (+5F) to empower Elite Command / Concentrated Cast
  const isNonWeaponPlus4C = NON_WEAPON_ATTACK_CLASSES.has(priClass) && (secMastery === '4C' || secMastery === '4A');
  const chargeReady = isNonWeaponPlus4C ? draft.slot === 'Q' : true;

  const activeSynergyAllies = world.companions.filter((u) => u.state === 'ACTIVE' && (u.category === 'Beast' || u.category === 'Undead' || u.category === 'Mercenary'));

  const secondaryZoneActive = Boolean(
    world.hero.activeAuraId ||
    world.hero.shield > 0 ||
    world.persistentObjects.length > 0 ||
    world.companions.some((u) => u.state === 'ACTIVE') ||
    world.triggers.length > 0 ||
    pools.effectiveInheritanceLevel > 0,
  );
  const res = stepKeystoneTemplateV4(cfg, world.keystoneState, {
    frame: world.frame,
    isRootAction: true,
    rootId: draft.rootId,
    actualPaidAmount: draft.committedStartupPaid,
    hasValidTarget: Boolean(target),
    currentMana: world.hero.mana,
    // Twin Blade's sustained parry stance has no projectile or field object.
    primaryZoneActive: (priMastery === '4A' && world.hero.weaponParryChance > 0) ||
      world.persistentObjects.some((o) => o.terminationReason === null) || world.projectiles.length > 0 || Boolean(draft.spawnsProjectile),
    secondaryZoneActive,
    hasActiveAliveSynergyUnit: activeSynergyAllies.length > 0,
    transformChargeReady: chargeReady,
  });

  if (!res.fired || !target) return draft;

  return executeDirectionalKeystonePayoff(world, cfg, draft, events, kScale, isNonWeaponPlus4C, activeSynergyAllies, target);
}

export function triggerDirectedKeystoneOnDefenseEventV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  defenseEvent: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken',
  attacker: SimBattleWorldV4['enemies'][number],
  events: CombatEventV4[],
): boolean {
  const cfg = world.keystoneConfig;
  if (!cfg || !pools.keystoneActive || cfg.template !== 'DefenseReaction') return false;
  if (attacker.life <= 0) return false;
  const res = stepKeystoneTemplateV4(cfg, world.keystoneState, {
    frame: world.frame,
    hasValidTarget: attacker.life > 0,
    currentMana: world.hero.mana,
    defenseEvent,
  });
  if (!res.fired) return false;
  const hK = pools.effectiveSecondaryColumns.k;
  const kScale = 1 + hK * 0.03;
  const counterBase = Math.max(24, (22 + world.build.level * 3.8 + world.hero.liveArmor * 0.08) * kScale);
  applySecondaryDamageV4(world, attacker, Math.round(counterBase), 'phys', world.hero.sourcePenetration);
  world.hero.shield = Math.min(world.hero.maxLife * 0.45, world.hero.shield + Math.round(18 * kScale));
  events.push({
    frame: world.frame,
    eventSeq: world.nextEventSeq++,
    rootId: `def_${world.nextRootSeq++}`,
    parentEventId: null,
    kind: 'trigger_evaluated',
    actorId: 'hero',
    targetId: attacker.id,
    detail: `keystone_defense_${defenseEvent}_${cfg.adaptationId}`,
  });
  return true;
}
