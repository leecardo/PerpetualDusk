/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03)
 *  1. Differentiates all 24 Class Expertise Inheritances (`exp*_inh_*`) & 21 Expertise Keystones (`exp_1_1A..exp_8_8C`),
 *     routing `exp_2_2C`, `exp_5_5C`, and `exp_6_6C` cleanly to their dedicated Spec §5.4 mastery hooks without extra raw hits.
 */

import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4 } from '../../contracts/index.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { accumulateChill, applySecondaryDamageV4, resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameAilmentAndDefenseV43.js';
import type { KeystoneRuntimeConfigV4 } from '../../runtime/keystoneTemplates.js';
import {
  extendPersistentObjectLifetimeOnceV44,
  spawnOrMaintainPersistentObjectV4,
  type PersistentObjectInstanceV4,
} from '../../runtime/persistentObjects.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4, spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from './secondaryResonanceAndTransmute.js';

export const HANDLED_EXPERTISE_INHERITANCE_IDS_V44: ReadonlySet<string> = new Set([
  'exp1_inh_reserve', 'exp1_inh_discharge', 'exp1_inh_guard',
  'exp2_inh_reinforce', 'exp2_inh_plague', 'exp2_inh_corpse',
  'exp3_inh_trim', 'exp3_inh_collapse', 'exp3_inh_ward',
  'exp4_inh_tempo', 'exp4_inh_bloodline', 'exp4_inh_charge',
  'exp5_inh_array', 'exp5_inh_verdict', 'exp5_inh_vow',
  'exp6_inh_upkeep', 'exp6_inh_qi', 'exp6_inh_evade',
  'exp7_inh_snipe', 'exp7_inh_return', 'exp7_inh_mark',
  'exp8_inh_storm', 'exp8_inh_alpha', 'exp8_inh_pack',
]);

function elemIncMult(w: SimBattleWorldV4, elem: ElementV4): number {
  return 1 + Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0) * 0.65;
}

function scaledKeystoneRaw(w: SimBattleWorldV4, effLv: number, elem: ElementV4, kScale: number, coeff: number): number {
  const inc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
  return Math.round((22 + w.build.level * 3.0 + effLv * 3.2) * coeff * (1 + inc) * kScale);
}

function extendOrBoostActiveHammerV47(hm: PersistentObjectInstanceV4, frame: number, bonusFrames: number): void {
  if (hm.terminationReason !== null) return;
  const initCap = Math.max(125, hm.initialLifetimeFrames ?? (hm.endFrame - hm.spawnFrame));
  if (!extendPersistentObjectLifetimeOnceV44(hm, frame, bonusFrames, initCap) && (hm.boostedPulsesRemaining ?? 0) < 1) {
    hm.boostedPulsesRemaining = 1;
    hm.boostedPulseMult = Math.max(hm.boostedPulseMult ?? 1, 1.18);
  }
}

export function attachClassExpertiseInheritanceOnInitV44(
  world: SimBattleWorldV4,
  inhId: string,
  tier: 0 | 1 | 5 | 10 | 15,
  factor: number,
  refreshGear = false,
): boolean {
  if (!HANDLED_EXPERTISE_INHERITANCE_IDS_V44.has(inhId) || factor <= 0) return false;
  const h = world.hero;
  const capF = Math.min(1.5, factor);
  if (inhId === 'exp1_inh_reserve') h.manaRegenPerSec += 1.8 * capF;
  else if (inhId === 'exp1_inh_guard') h.manaShieldRatio = Math.min(0.75, h.manaShieldRatio + 0.14 * capF);
  else if (inhId === 'exp3_inh_ward' && !refreshGear) h.shield = Math.min(h.maxLife * 0.5, h.shield + Math.round((55 + world.build.level * 1.8) * factor));
  else if (inhId === 'exp4_inh_tempo') h.globalIasPct = (h.globalIasPct ?? 0) + Math.round(8 * capF);
  else if (inhId === 'exp7_inh_snipe') h.globalCritChance = Math.min(0.85, (h.globalCritChance ?? 0) + 0.04 * capF);
  else if (inhId === 'exp8_inh_alpha') h.physDrPct = Math.min(0.50, (h.physDrPct ?? 0) + 0.05 * capF);
  if (refreshGear) return true;

  if (inhId === 'exp2_inh_reinforce' && !world.companions.some((u) => u.category === 'Undead') && computeUsedSummonCapacityV4(world.companions) + 1 <= h.summonCap) {
    const lvlScale = 0.7 + (world.build.level - 1) * 0.03;
    world.companions.push(buildHeroSummonUnitV43(world, {
      uid: 'exp2_vanguard_1', category: 'Undead', role: 'skeleton_warrior', summonCapCost: 1,
      unscaledMaxLife: Math.round(125 * factor * lvlScale), unscaledAttackScalar: Math.round(21 * factor * lvlScale),
      baseActionIntervalFrames: 16, nextActionDelayFrames: 6, pos: { x: 1.3, y: 0.2 },
    }));
  }
  const hitTriggerMap: Readonly<Record<string, { readonly elem: ElementV4; readonly coeff: number; readonly icd: number }>> = {
    exp1_inh_discharge: { elem: 'light', coeff: 1.35, icd: 12 },
    exp4_inh_tempo: { elem: 'phys', coeff: 1.15, icd: 12 },
    exp6_inh_upkeep: { elem: 'light', coeff: 1.25, icd: 10 },
    exp6_inh_evade: { elem: 'phys', coeff: 1.25, icd: 10 },
    exp7_inh_return: { elem: 'phys', coeff: 1.30, icd: 11 },
  };
  const trigSpec = hitTriggerMap[inhId];
  if (trigSpec) {
    world.triggers.push({
      triggerId: `inh_${inhId}`, ownerId: 'hero', sourceSlotOrder: 3, hook: 'on_effective_hit',
      allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: tier >= 10 ? trigSpec.icd : trigSpec.icd + 4,
      independentManaCost: 0, baseChance: tier >= 10 ? 0.70 : 0.50,
      damageScalar: Math.round((22 + world.build.level * 1.35) * trigSpec.coeff * factor), element: trigSpec.elem,
    });
  }
  return true;
}

export function onExecutedInheritanceTriggerSideEffectV44(
  world: SimBattleWorldV4,
  triggerId: string,
  target: SimEnemyEntityV4 | undefined,
): void {
  if (triggerId === 'inh_exp6_inh_upkeep') {
    for (const obj of world.persistentObjects) {
      if (obj.terminationReason === null && (obj.kind === 'sentry' || obj.kind === 'mine')) {
        if (obj.remainingCharges !== null) obj.remainingCharges = Math.min(18, obj.remainingCharges + 1);
        obj.boostedPulsesRemaining = (obj.boostedPulsesRemaining ?? 0) + 1;
      }
    }
  } else if (triggerId === 'inh_exp6_inh_evade') {
    world.hero.life = Math.min(world.hero.maxLife, world.hero.life + Math.round(8 + world.build.level * 0.25));
  } else if (triggerId === 'inh_exp1_inh_discharge' && target && target.life > 0) {
    const hadState = (target.shockStacks ?? 0) > 0 || (target.chilledUntil ?? 0) > world.frame;
    target.shockStacks = Math.min(5, (target.shockStacks ?? 0) + 1);
    target.shockExpireFrame = world.frame + 125;
    if (hadState) {
      applySecondaryDamageV4(world, target, Math.round((16 + world.build.level * 0.9) * elemIncMult(world, 'light')), 'light', world.hero.sourcePenetration);
    }
  } else if (triggerId === 'inh_exp7_inh_return' && world.build.primaryMasteryId === '7B') {
    world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
  }
}

function stepExpertiseCadenceC1ToC4(w: SimBattleWorldV4, inhId: string, factor: number, target: SimEnemyEntityV4): boolean {
  const h = w.hero;
  if (inhId === 'exp1_inh_reserve' && w.frame % 30 === 15) {
    h.mana = Math.min(Math.max(0, h.maxMana - h.reservedMana), h.mana + Math.round(8 * factor));
    const raw = Math.round((18 + w.build.level * 1.0) * factor * elemIncMult(w, 'magic'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'magic', h.sourcePenetration, true));
    return true;
  }
  if (inhId === 'exp1_inh_guard' && w.frame % 35 === 15) {
    h.shield = Math.min(Math.round(h.maxLife * 0.45), h.shield + Math.round((16 + w.build.level * 0.65) * factor));
    return true;
  }
  if (inhId === 'exp2_inh_reinforce' && w.frame % 30 === 15) {
    for (const u of w.companions) if (u.state === 'ACTIVE' && u.category === 'Undead') u.life = Math.min(u.maxLife, u.life + Math.round(20 * factor));
    const raw = Math.round((20 + w.build.level * 1.0) * factor * elemIncMult(w, 'phys'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', h.sourcePenetration, true));
    return true;
  }
  if (inhId === 'exp2_inh_plague' && w.frame % 30 === 10) {
    const ailMult = evaluateSecondaryResonanceAndTransmuteV4(w.build).resonanceAilmentMult;
    target.ailments.push({ instanceId: `exp2_plg_${w.frame}_${w.nextEventSeq++}`, element: 'poison', unamplifiedBasePerSec: (18 + w.build.level * 1.25) * factor * ailMult, remainingFrames: 85, dotMultiplier: 1.18 });
    return true;
  }
  if (inhId === 'exp2_inh_corpse' && w.frame % 40 === 15) {
    spawnBattlefieldCorpseV4(w.corpses, `exp2_corpse_f${w.frame}`, 'artificial', w.frame, { x: target.x, y: target.y });
    const raw = Math.round((22 + w.build.level * 1.1) * factor * elemIncMult(w, 'poison'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'poison', h.sourcePenetration, true));
    return true;
  }
  if (inhId === 'exp3_inh_trim' && w.frame % 25 === 15) {
    if (w.build.primaryMasteryId === '3A' || w.build.primaryMasteryId === '3B') {
      h.secondaryResource = h.secondaryResource > 72 ? Math.max(42, h.secondaryResource - 12) : Math.min(72, h.secondaryResource + 10);
    }
    const raw = Math.round((18 + w.build.level * 1.05) * factor * elemIncMult(w, 'magic'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'magic', h.sourcePenetration, true));
    return true;
  }
  if (inhId === 'exp3_inh_collapse' && w.frame % 35 === 15) {
    target.arcaneVulnPct = Math.max(target.arcaneVulnPct ?? 0, target.isEliteOrBoss ? 0.05 : 0.09);
    target.arcaneVulnEndFrame = w.frame + 65;
    const raw = Math.round((22 + w.build.level * 1.15) * factor * elemIncMult(w, 'magic'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'magic', h.sourcePenetration, true));
    return true;
  }
  if (inhId === 'exp3_inh_ward' && w.frame % 35 === 20) {
    h.shield = Math.min(Math.round(h.maxLife * 0.50), h.shield + Math.round((18 + w.build.level * 0.7) * factor));
    return true;
  }
  if (inhId === 'exp4_inh_bloodline' && w.frame % 30 === 15 && h.life < h.maxLife * 0.85) {
    h.shield = Math.min(Math.round(h.maxLife * 0.45), h.shield + Math.round((20 + w.build.level * 0.8) * factor));
    return true;
  }
  if (inhId === 'exp4_inh_charge' && w.frame % 30 === 15) {
    h.secondaryResource = Math.min(Math.max(1, h.secondaryResourceMax), h.secondaryResource + 1);
    h.pendingBorrowedResourceQBoost = Math.min(0.38, (h.pendingBorrowedResourceQBoost ?? 0) + 0.10 * factor);
    return true;
  }
  return false;
}

export function stepClassExpertiseInheritanceCadenceV44(
  w: SimBattleWorldV4,
  inhId: string,
  factor: number,
  target: SimEnemyEntityV4,
): void {
  if (!HANDLED_EXPERTISE_INHERITANCE_IDS_V44.has(inhId) || factor <= 0) return;
  if (stepExpertiseCadenceC1ToC4(w, inhId, factor, target)) return;
  const h = w.hero;
  if (inhId === 'exp5_inh_array' && w.frame % 40 === 15) {
    const hammers = w.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);
    if (hammers.length > 0) for (const hm of hammers) extendOrBoostActiveHammerV47(hm, w.frame, 18);
    else {
      spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
        uid: `exp5_hm_f${w.frame}`, kind: 'hammer', ownerId: 'hero', carrierId: null, pos: { x: target.x, y: target.y },
        spawnFrame: w.frame, endFrame: w.frame + 130, initialLifetimeFrames: 130, periodFrames: 18, nextTickFrame: w.frame + 18,
        maxCountGroup: 'sec_exp5_inh_array', maxGroupInstances: 1, element: 'magic',
        basePulseScalar: Math.round((20 + w.build.level * 0.95) * factor * elemIncMult(w, 'magic')),
        radius: 4, remainingCharges: null, terminationReason: null, sourcePenetration: h.sourcePenetration,
      }, true, w.terminationsLog);
    }
  } else if (inhId === 'exp5_inh_verdict' && w.frame % 30 === 15) {
    const raw = Math.round((26 + w.build.level * 1.3 + h.liveArmor * 0.04) * factor * elemIncMult(w, 'magic'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'magic', h.sourcePenetration, true));
  } else if (inhId === 'exp5_inh_vow' && w.frame % 35 === 15) {
    h.shield = Math.min(Math.round(h.maxLife * 0.50), h.shield + Math.round((16 + w.build.level * 0.7) * factor));
  } else if (inhId === 'exp6_inh_qi' && w.frame % 25 === 15) {
    h.secondaryResource = Math.min(Math.max(1, h.secondaryResourceMax), h.secondaryResource + 1);
    if (w.build.primaryMasteryId === '6A') h.pendingBorrowedResourceQBoost = Math.min(0.36, (h.pendingBorrowedResourceQBoost ?? 0) + 0.10 * factor);
    const raw = Math.round((18 + w.build.level * 0.95) * factor * elemIncMult(w, 'fire'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'fire', h.sourcePenetration, true));
  } else if (inhId === 'exp7_inh_snipe' && w.frame % 25 === 15) {
    h.secondaryResource = Math.min(Math.max(1, h.secondaryResourceMax), h.secondaryResource + 1);
  } else if (inhId === 'exp7_inh_mark' && w.frame % 30 === 15) {
    target.markedPrey = true;
    target.preyMarkEndFrame = Math.max(target.preyMarkEndFrame ?? 0, w.frame + 100);
    target.preyMarkResDebuffPct = Math.max(target.preyMarkResDebuffPct ?? 0, target.isEliteOrBoss ? 4 : 8);
    const raw = Math.round((20 + w.build.level * 1.05) * factor * elemIncMult(w, 'phys'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', h.sourcePenetration, true));
  } else if (inhId === 'exp8_inh_storm' && w.frame % 35 === 15) {
    for (const f of w.persistentObjects) {
      if (f.terminationReason === null && f.maxCountGroup === '8a_cataclysm_fields') f.boostedPulsesRemaining = (f.boostedPulsesRemaining ?? 0) + 2;
    }
    const raw = Math.round((22 + w.build.level * 1.15) * factor * elemIncMult(w, 'cold'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'cold', h.sourcePenetration, true));
  } else if (inhId === 'exp8_inh_alpha' && w.frame % 30 === 15) {
    if (w.build.primaryMasteryId === '8B') h.secondaryResource = Math.min(h.secondaryResourceMax, h.secondaryResource + 1);
    const raw = Math.round((22 + w.build.level * 1.15) * factor * elemIncMult(w, 'phys'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', h.sourcePenetration, true));
  } else if (inhId === 'exp8_inh_pack' && w.frame % 25 === 15) {
    for (const u of w.companions) if (u.state === 'ACTIVE') u.life = Math.min(u.maxLife, u.life + Math.round(18 * factor));
    const raw = Math.round((22 + w.build.level * 1.05) * factor * elemIncMult(w, 'phys'));
    target.life = Math.max(0, target.life - resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', h.sourcePenetration, true));
  }
}

function resolveLegacyExpertiseKeystoneHitV44(
  w: SimBattleWorldV4,
  id: string,
  defaultElem: ElementV4,
  kScale: number,
  target: SimEnemyEntityV4,
): { readonly elem: ElementV4; readonly coeff: number } {
  const h = w.hero;
  const bumpSec = () => { h.secondaryResource = Math.min(h.secondaryResourceMax, h.secondaryResource + 1); };
  const addShield = (cap: number, base: number, perLv: number) => {
    h.shield = Math.min(h.maxLife * cap, h.shield + Math.round((base + w.build.level * perLv) * kScale));
  };
  if (id === 'exp_1_1A') {
    target.shockStacks = Math.min(5, (target.shockStacks ?? 0) + 1);
    target.shockExpireFrame = w.frame + 125;
    addShield(0.45, 18, 0.65);
    return { elem: 'light', coeff: 1.04 };
  }
  if (id === 'exp_1_1B') {
    accumulateChill(w, target, 36 * kScale);
    return { elem: h.lastCastElement === 'fire' ? 'cold' : 'fire', coeff: 1.08 };
  }
  if (id === 'exp_2_2A') {
    const tuned2A = getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves;
    const activeUndead = w.companions.filter((u) => u.category === 'Undead' && u.state === 'ACTIVE');
    if (tuned2A) {
      for (const u of activeUndead) u.nextActionFrame = Math.min(u.nextActionFrame, w.frame + 1);
    }
    addShield(0.45, 20, 0.7);
    return { elem: 'phys', coeff: (tuned2A ? 1.15 : 0.92) + Math.min(tuned2A ? 0.55 : 0.45, activeUndead.length * (tuned2A ? 0.11 : 0.09)) };
  }
  if (id === 'exp_2_2B') {
    spawnBattlefieldCorpseV4(w.corpses, `exp_2b_f${w.frame}`, 'artificial', w.frame, { x: target.x, y: target.y });
    return { elem: 'poison', coeff: 1.05 };
  }
  if (id === 'exp_3_3A') {
    if (h.secondaryResource > 76) h.secondaryResource = Math.max(48, h.secondaryResource - 8);
    return { elem: 'magic', coeff: 1.02 };
  }
  if (id === 'exp_3_3B') {
    target.arcaneVulnPct = Math.max(target.arcaneVulnPct ?? 0, target.isEliteOrBoss ? 0.05 : 0.08);
    target.arcaneVulnEndFrame = w.frame + 65;
    addShield(0.50, 22, 0.75);
    return { elem: 'magic', coeff: 1.04 };
  }
  if (id === 'exp_4_4A') { bumpSec(); return { elem: 'phys', coeff: 1.06 }; }
  if (id === 'exp_4_4B') {
    h.life = Math.min(h.maxLife, h.life + Math.round((18 + w.build.level * 0.55) * kScale * Math.max(0, h.healEfficiencyMult ?? 1)));
    return { elem: 'phys', coeff: 1.12 };
  }
  if (id === 'exp_4_4C') { target.sunderedArmor = true; return { elem: 'phys', coeff: 1.14 }; }
  if (id === 'exp_5_5A') {
    for (const hm of w.persistentObjects) if (hm.kind === 'hammer') extendOrBoostActiveHammerV47(hm, w.frame, 12);
    addShield(0.45, 18, 0.65);
    return { elem: 'magic', coeff: 1.05 };
  }
  if (id === 'exp_6_6A') {
    for (const o of w.persistentObjects) {
      if (o.terminationReason === null && (o.kind === 'sentry' || o.kind === 'mine') && o.remainingCharges !== null) {
        o.remainingCharges = Math.min(18, o.remainingCharges + 2);
      }
    }
    return { elem: 'light', coeff: 1.06 };
  }
  if (id === 'exp_6_6B') {
    const tuned6B = getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves;
    h.secondaryResource = Math.min(h.secondaryResourceMax, h.secondaryResource + (tuned6B ? 2 : 1));
    if (tuned6B) {
      const splashRaw = scaledKeystoneRaw(w, 20, 'fire', kScale, 0.85);
      for (const nb of w.enemies.filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 4.5).slice(0, 2)) {
        applySecondaryDamageV4(w, nb, splashRaw, 'fire', h.sourcePenetration);
      }
    }
    return { elem: 'fire', coeff: tuned6B ? 1.32 : 1.10 };
  }
  if (id === 'exp_7_7A') { bumpSec(); return { elem: 'phys', coeff: getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves ? 1.38 : 1.06 }; }
  if (id === 'exp_7_7B') { bumpSec(); return { elem: 'phys', coeff: 1.08 }; }
  if (id === 'exp_8_8A') {
    for (const f of w.persistentObjects) {
      if (f.terminationReason === null && f.maxCountGroup === '8a_cataclysm_fields') f.boostedPulsesRemaining = (f.boostedPulsesRemaining ?? 0) + 2;
    }
    addShield(0.45, 16, 0.6);
    return { elem: 'cold', coeff: 1.04 };
  }
  if (id === 'exp_8_8B') {
    bumpSec();
    h.life = Math.min(h.maxLife, h.life + Math.round((12 + w.build.level * 0.35) * kScale));
    return { elem: 'phys', coeff: 1.08 };
  }
  if (id === 'exp_8_8C') {
    for (const u of w.companions) if (u.category === 'Beast' && u.state === 'ACTIVE') u.life = Math.min(u.maxLife, u.life + Math.round(22 * kScale));
    return { elem: 'phys', coeff: 1.02 };
  }
  return { elem: defaultElem, coeff: 0.96 };
}

export function tryExecuteClassExpertiseKeystoneV44(
  w: SimBattleWorldV4,
  cfg: KeystoneRuntimeConfigV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimEnemyEntityV4,
): CreateActionParamsV4 | null {
  if (w.build.secondary.kind !== 'class_expertise') return null;
  const id = cfg.adaptationId;
  if (id === 'exp_2_2C' || id === 'exp_5_5C' || id === 'exp_6_6C') return draft;
  const { elem, coeff } = resolveLegacyExpertiseKeystoneHitV44(w, id, draft.nativeElement, kScale, target);
  applySecondaryDamageV4(w, target, scaledKeystoneRaw(w, draft.effectiveSkillLevel, elem, kScale, coeff), elem, w.hero.sourcePenetration);
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: `keystone_${id}` });
  return draft;
}
