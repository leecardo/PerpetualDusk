/**
 * PerpetualDusk V4.4 (`v4.4.0.1`) · Caster Cross-Class Secondary Enhancements & Caster-to-Physical Synergies
 * Pure zero-DOM runtime module keeping all V4 core-sim files strictly below the 24 KB hygiene limit.
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type CharacterBuildSpecV4,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../../contracts/index.js';
import { resolveThreeStageConversionV4 } from '../../compiler/conversionStages.js';
import { computeCastFramesV4 } from '../../foundation/breakpoints.js';
import { computeReplacedTacticalSlotModifiersV44, evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import { createCommittedActionV4, type CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import {
  accumulateChill,
  applySecondaryDamageV4,
  resolveSubEntityDamageAgainstEnemyV4,
} from '../../runtime/frameAilmentAndDefenseV43.js';
import type { KeystoneRuntimeConfigV4 } from '../../runtime/keystoneTemplates.js';
import {
  detonatePersistentObjectLossyV4,
  spawnOrMaintainPersistentObjectV4,
} from '../../runtime/persistentObjects.js';
import { spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from './secondaryResonanceAndTransmute.js';

export const CASTER_PRIMARY_MASTERIES_V43: ReadonlySet<string> = new Set([
  '1A', '1B', '2A', '2B', '3A', '3B', '5A', '6A', '8A', '8C',
]);

export const CASTER_DIRECT_KEYSTONE_MASTERIES_V43: ReadonlySet<string> = new Set([
  '1A', '1B', '2B', '3A', '3B', '5A', '8A',
]);

export const CASTER_T_SLOT_INHERITANCE_IDS_V43: ReadonlySet<string> = new Set([
  '1b_inh_bipolar',
  '2b_inh_toxin_extract',
  '3b_inh_gravity',
]);

export function applyDualCasterPermStatFallbacksV43(
  build: CharacterBuildSpecV4,
  baseSnap: Record<string, number>,
): Record<string, number> {
  if (build.secondary.kind !== 'dual_class' || !CASTER_PRIMARY_MASTERIES_V43.has(build.primaryMasteryId)) {
    return baseSnap;
  }
  const eneFallback = Math.round((baseSnap.perm_ene ?? 10) * 0.78);
  const fcr = baseSnap.perm_fcr ?? 0;
  const fcrIasFallback = Math.round(fcr * 0.75);
  const casterMassFallback = Math.round(45 + build.level * 1.35 + fcr * 0.65);
  const qPierceFallback = Math.min(6, Math.max(1, Math.floor(build.primaryPoints.Q / 6)));
  return {
    ...baseSnap,
    perm_str: Math.max(baseSnap.perm_str ?? 10, eneFallback),
    perm_dex: Math.max(baseSnap.perm_dex ?? 10, eneFallback),
    perm_ias: Math.max(baseSnap.perm_ias ?? 0, fcrIasFallback),
    perm_weapon_mass: Math.max(baseSnap.perm_weapon_mass ?? 20, casterMassFallback),
    perm_pierce_count: Math.max(baseSnap.perm_pierce_count ?? 1, qPierceFallback),
  };
}

export function resolveAdaptiveCasterEnchantSpellDeltaV43(
  world: SimBattleWorldV4,
  isLight: boolean,
  flatAdd: number,
  factor: number,
): { readonly spellDelta: Vec6; readonly incDelta: Vec6 } {
  const defaultSpell: [number, number, number, number, number, number] = isLight
    ? [0, 0, 0, flatAdd, 0, 0]
    : [0, flatAdd, flatAdd, 0, 0, 0];
  const defaultInc: [number, number, number, number, number, number] = isLight
    ? [0, 0, 0, 0.14 * factor, 0, 0]
    : [0, 0.12 * factor, 0.12 * factor, 0, 0, 0];

  if (!CASTER_PRIMARY_MASTERIES_V43.has(world.build.primaryMasteryId)) {
    return { spellDelta: defaultSpell, incDelta: defaultInc };
  }
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === world.build.primaryMasteryId);
  const qElem = pm?.slots.Q.components[0]?.nativeElement;
  if (!qElem) return { spellDelta: defaultSpell, incDelta: defaultInc };
  const qIdx = ELEMENT_INDEX_V4[qElem];
  const alreadyMatches = isLight ? qElem === 'light' : (qElem === 'fire' || qElem === 'cold');
  if (alreadyMatches) return { spellDelta: defaultSpell, incDelta: defaultInc };

  const adaptiveFlat = Math.round(flatAdd * 0.55);
  const keptFlat = Math.round(flatAdd * 0.55);
  const nextSpell: [number, number, number, number, number, number] = isLight
    ? [0, 0, 0, keptFlat, 0, 0]
    : [0, keptFlat, keptFlat, 0, 0, 0];
  nextSpell[qIdx] += adaptiveFlat;
  defaultInc[qIdx] += 0.08 * factor;
  return { spellDelta: nextSpell, incDelta: defaultInc };
}

function resolveCasterInheritanceFactor(w: SimBattleWorldV4): { readonly level: number; readonly factor: number } {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const tier = pools.inheritanceMilestoneTier;
  const level = pools.effectiveInheritanceLevel;
  if (tier === 0 || level <= 0) return { level: 1, factor: 0.6 };
  const tierBase = tier === 15 ? 1.45 : tier === 10 ? 1.15 : tier === 5 ? 0.85 : 0.60;
  return { level, factor: tierBase * (1 + Math.min(39, level - 1) * 0.03) };
}

function stampTimedInhStripV44(e: SimEnemyEntityV4, frame: number, strip: number): void {
  const cur = (e.inhResistStripEndFrame ?? 0) > frame ? (e.inhResistStripPct ?? 0) : 0;
  e.inhResistStripPct = Math.max(cur, strip);
  e.inhResistStripEndFrame = frame + 125;
  e.hostResistStrip = Math.max(e.hostResistStrip ?? 0, strip);
}

export function commitCasterInheritedTacticV43(params: {
  readonly w: SimBattleWorldV4;
  readonly id: string;
  readonly baseDraft: CreateActionParamsV4;
  readonly events: CombatEventV4[];
  readonly hostMultiplier: number;
  readonly slotBaseFrames: number;
  readonly tacticalHardMult?: number;
  readonly decorate: (w: SimBattleWorldV4, draft: CreateActionParamsV4, events: CombatEventV4[]) => CreateActionParamsV4;
}): boolean {
  const { w, id, baseDraft, events, hostMultiplier, slotBaseFrames, decorate } = params;
  if (!CASTER_T_SLOT_INHERITANCE_IDS_V43.has(id)) return false;
  const { level, factor } = resolveCasterInheritanceFactor(w);
  const tMult = params.tacticalHardMult ?? computeReplacedTacticalSlotModifiersV44(w.build.primaryPoints.T).tacticalHardMult;
  const totalFrames = computeCastFramesV4(slotBaseFrames, w.hero.globalFcrPct ?? 0);
  const target = w.enemies.find((e) => e.id === baseDraft.targetId && e.life > 0) ?? w.enemies.find((e) => e.life > 0);
  let nativeElement: ElementV4 = 'magic';

  if (id === '1b_inh_bipolar') {
    nativeElement = 'cold';
    if (target) {
      const strip = Math.min(18, Math.round((7 + 4 * factor) * (0.9 + 0.1 * tMult)));
      for (const e of w.enemies) {
        if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 5.0) continue;
        stampTimedInhStripV44(e, w.frame, strip);
        accumulateChill(w, e, 35);
        e.ailments.push({
          instanceId: `inh_1b_bipolar_${w.frame}_${w.nextEventSeq++}`,
          element: 'fire',
          unamplifiedBasePerSec: (16 + w.build.level * 1.2) * factor * tMult,
          remainingFrames: 100,
          dotMultiplier: 1.2,
        });
      }
    }
  } else if (id === '2b_inh_toxin_extract') {
    nativeElement = 'poison';
    if (target) {
      const strip = Math.min(17, Math.round((6 + 3.5 * factor) * (0.9 + 0.1 * tMult)));
      stampTimedInhStripV44(target, w.frame, strip);
      if (target.ailments.length > 0) {
        const extracted = target.ailments[0];
        const detMult = evaluateSecondaryResonanceAndTransmuteV4(w.build).resonanceDetonateMult;
        const burst = Math.round(extracted.unamplifiedBasePerSec * (extracted.remainingFrames / 25) * 0.5 * tMult * detMult);
        if (burst > 0) applySecondaryDamageV4(w, target, burst, 'poison', w.hero.sourcePenetration);
      }
      target.ailments.push({
        instanceId: `inh_2b_extract_${w.frame}_${w.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: (15 + w.build.level * 1.15) * factor * tMult,
        remainingFrames: 100,
        dotMultiplier: 1.2,
      });
    }
  } else if (id === '3b_inh_gravity') {
    nativeElement = 'magic';
    const shieldGain = Math.round((45 + w.build.level * 1.8) * factor * tMult);
    w.hero.shield = Math.min(Math.round(w.hero.maxLife * 0.5), w.hero.shield + shieldGain);
    if (target) {
      for (const e of w.enemies) {
        if (e.id === target.id || e.life <= 0) continue;
        if (Math.hypot(e.x - target.x, e.y - target.y) <= 7.5) {
          e.x = target.x + (e.x - target.x) * 0.35;
          e.y = target.y + (e.y - target.y) * 0.35;
        }
      }
    }
  }

  w.activeAction = createCommittedActionV4(decorate(w, {
    ...baseDraft,
    skillId: id,
    baseKind: 'S',
    tags: id === '3b_inh_gravity' ? ['inherited_tactic', 'spell', 'aoe', 'pull'] : ['inherited_tactic', 'spell', 'aoe'],
    totalActionFrames: totalFrames,
    windupFrames: Math.max(2, Math.floor(totalFrames / 2)),
    nativeElement,
    effectiveSkillLevel: level,
    routeMultiplier: hostMultiplier * (1.22 + 0.12 * factor) * tMult,
    totalSegments: id === '1b_inh_bipolar' ? 2 : 1,
    segmentWeight: id === '1b_inh_bipolar' ? 0.62 : 1.0,
  }, events));
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: baseDraft.rootId,
    parentEventId: null, kind: 'action_committed', actorId: 'hero', detail: id,
  });
  return true;
}

export function applyCasterToPhysOnSpellEffectiveHitV43(
  w: SimBattleWorldV4,
  baseKind: string,
  tags: readonly string[],
  slot: string,
  postResByElement: Vec6,
  target: SimEnemyEntityV4,
): void {
  if ((baseKind !== 'S' && !tags.includes('spell')) || postResByElement[0] <= 0 || target.life <= 0) return;
  const edges = [...(w.hero.stage2Conversions ?? []), ...(w.hero.stage3Conversions ?? [])];
  if (edges.length === 0) return;
  if (w.build.primaryMasteryId === '8A' && slot === 'P') return;
  const s3Phys = (w.hero.stage3Conversions ?? []).reduce((m, e) => (e.to === 'phys' ? m + e.ratio : m), 0);
  const s2Phys = (w.hero.stage2Conversions ?? []).reduce((m, e) => (e.to === 'phys' ? m + e.ratio : m), 0);
  const clampedRatio = Math.min(1, s2Phys + s3Phys);
  if (clampedRatio <= 0) return;
  const secMastery = w.build.secondary.secondaryMasteryId;

  if (secMastery === '4C' && (slot === 'Q' || slot === 'P')) {
    target.sunderedArmor = true;
  } else if (secMastery === '4B') {
    target.ailments.push({
      instanceId: `sec_4b_spell_bleed_${w.frame}_${w.nextEventSeq++}`,
      element: 'phys',
      unamplifiedBasePerSec: (18 + w.build.level * 1.6) * clampedRatio,
      remainingFrames: 100,
      dotMultiplier: 1.2,
    });
    if ((w.cooldownEndFrames['sec_4b_spell_siphon'] ?? 0) <= w.frame && w.hero.life > 0) {
      w.cooldownEndFrames['sec_4b_spell_siphon'] = w.frame + 8;
      const heal = Math.round((10 + w.build.level * 0.35) * Math.min(1, clampedRatio * 1.5)) * Math.max(0, w.hero.healEfficiencyMult ?? 1);
      w.hero.life = Math.min(w.hero.maxLife, w.hero.life + heal);
    }
  } else if ((secMastery === '7B' || secMastery === '4A' || secMastery === '8B') && (w.cooldownEndFrames['sec_7b_phys_shrapnel'] ?? 0) <= w.frame) {
    w.cooldownEndFrames['sec_7b_phys_shrapnel'] = w.frame + 8;
    const rawShrapnel = Math.round((18 + w.build.level * 1.4) * clampedRatio * (1 + Math.max(0, w.hero.globalIncByElement?.[0] ?? 0)));
    applySecondaryDamageV4(w, target, rawShrapnel, 'phys', w.hero.sourcePenetration);
  } else if (secMastery === '5B' && (w.cooldownEndFrames['sec_5b_phys_aegis'] ?? 0) <= w.frame) {
    w.cooldownEndFrames['sec_5b_phys_aegis'] = w.frame + 10;
    const ward = Math.round((16 + w.build.level * 0.75) * clampedRatio);
    w.hero.shield = Math.min(Math.round(w.hero.maxLife * 0.45), w.hero.shield + ward);
  }
}

export function resolveConvertedPersistentPulseDamageV43(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  rawPulseDamage: number,
  baseElement: ElementV4,
  ownPen: Vec6 | undefined,
  inheritsHeroSunder: boolean,
): number {
  const edges = inheritsHeroSunder ? [...(w.hero.stage2Conversions ?? []), ...(w.hero.stage3Conversions ?? [])] : undefined;
  if (!edges || !edges.some((e) => e.from === baseElement && e.ratio > 0)) {
    return resolveSubEntityDamageAgainstEnemyV4(w, enemy, rawPulseDamage, baseElement, ownPen, inheritsHeroSunder);
  }
  const baseIdx = ELEMENT_INDEX_V4[baseElement];
  const baseIncMult = Math.max(0.25, 1 + Math.max(0, w.hero.globalIncByElement?.[baseIdx] ?? 0));
  const b0: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  b0[baseIdx] = Math.max(0, rawPulseDamage / baseIncMult);
  const conv = resolveThreeStageConversionV4(b0, edges);

  let totalDmg = 0;
  for (let i = 0; i < 6; i++) {
    const part = conv.bPrime[i];
    if (part <= 0) continue;
    const elem = V4_ELEMENTS[i];
    const elemIncMult = 1 + Math.max(0, w.hero.globalIncByElement?.[i] ?? 0);
    const physVulnMult = i === 0 && enemy.sunderedArmor ? 1.18 : 1.0;
    if (i === 0 && i !== baseIdx && w.build.secondary.secondaryMasteryId === '4C') {
      enemy.sunderedArmor = true;
    }
    const mitPart = resolveSubEntityDamageAgainstEnemyV4(
      w,
      enemy,
      part * elemIncMult * physVulnMult,
      elem,
      ownPen ?? w.hero.sourcePenetration,
      inheritsHeroSunder,
    );
    if (inheritsHeroSunder && i === 2 && baseIdx !== 2 && mitPart > 0) {
      accumulateChill(w, enemy, mitPart);
    }
    totalDmg += mitPart;
  }
  return totalDmg;
}

export function applyConvertedSecondaryDamageV43(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  rawDamage: number,
  baseElement: ElementV4,
  pen: Vec6 | undefined = w.hero.sourcePenetration,
): number {
  const lost = Math.min(enemy.life, resolveConvertedPersistentPulseDamageV43(w, enemy, rawDamage, baseElement, pen, true));
  enemy.life -= lost;
  return lost;
}

function computeKeystoneElemRaw(w: SimBattleWorldV4, skillLv: number, elem: ElementV4, kScale: number, coeff: number): number {
  const elemIdx = ELEMENT_INDEX_V4[elem];
  const elemInc = Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0);
  return Math.round((22 + w.build.level * 3.0 + skillLv * 3.2) * coeff * (1 + elemInc) * kScale);
}

export function tryExecuteCasterDirectionalKeystoneV43(
  world: SimBattleWorldV4,
  _cfg: KeystoneRuntimeConfigV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimEnemyEntityV4,
): CreateActionParamsV4 | null {
  const priMastery = world.build.primaryMasteryId;
  const secMastery = world.build.secondary.secondaryMasteryId;
  if (!CASTER_DIRECT_KEYSTONE_MASTERIES_V43.has(priMastery) || !secMastery) return null;
  const elem = draft.nativeElement;

  if (secMastery === '7A') {
    target.markedPrey = true;
    const others = world.enemies.filter((e) => e.id !== target.id && e.life > 0).slice(0, 2);
    if (others.length > 0) {
      const splitRaw = computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 0.62);
      for (const o of others) applySecondaryDamageV4(world, o, splitRaw, elem, world.hero.sourcePenetration);
    } else {
      const focusRaw = computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 1.08);
      applySecondaryDamageV4(world, target, focusRaw, elem, world.hero.sourcePenetration);
    }
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_caster_7a_prism_refract' });
    return draft;
  }

  if (secMastery === '5A' || secMastery === '5B') {
    const raw = computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 0.96);
    applySecondaryDamageV4(world, target, raw, elem, world.hero.sourcePenetration);
    const ward = Math.round((36 + world.build.level * 1.8) * kScale);
    world.hero.shield = Math.min(Math.round(world.hero.maxLife * 0.45), world.hero.shield + ward);
    const allyHeal = Math.round((28 + world.build.level * 1.4) * kScale);
    for (const c of world.companions) {
      if (c.state === 'ACTIVE' && c.life > 0) c.life = Math.min(c.maxLife, c.life + allyHeal);
    }
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_caster_5_sanctum_aegis' });
    return draft;
  }

  if (secMastery === '6A' && priMastery !== '2B') {
    const existingMine = world.persistentObjects.find((o) => o.maxCountGroup === 'keystone_caster_6a_mine' && o.terminationReason === null);
    if (existingMine && draft.slot === 'Q') {
      detonatePersistentObjectLossyV4(existingMine, world.frame, true, 0.85, world.terminationsLog);
      const detMult = evaluateSecondaryResonanceAndTransmuteV4(world.build).resonanceDetonateMult;
      const blastRaw = Math.round(computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 1.25) * detMult);
      applySecondaryDamageV4(world, target, blastRaw, elem, world.hero.sourcePenetration);
    } else {
      const hitRaw = computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 0.72);
      applySecondaryDamageV4(world, target, hitRaw, elem, world.hero.sourcePenetration);
      const pulseRaw = Math.round(computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 0.34));
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `ks_6a_mine_f${world.frame}`, kind: 'mine', ownerId: 'hero', carrierId: null,
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + 90,
        periodFrames: 15, nextTickFrame: world.frame + 15, maxCountGroup: 'keystone_caster_6a_mine', maxGroupInstances: 1,
        element: elem, basePulseScalar: pulseRaw, radius: 4.5, remainingCharges: 3, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, true, world.terminationsLog);
    }
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_caster_6a_resonance_mine' });
    return draft;
  }

  if (secMastery === '2B' && priMastery !== '2B') {
    const raw = computeKeystoneElemRaw(world, draft.effectiveSkillLevel, elem, kScale, 1.12);
    applySecondaryDamageV4(world, target, raw, elem, world.hero.sourcePenetration);
    const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
    const manaGain = Math.max(6, Math.round(world.hero.maxMana * 0.05));
    world.hero.mana = Math.min(usableMax, world.hero.mana + manaGain);
    if (!world.corpses.some((c) => c.consumedByEventSeq === null && world.frame < c.expireFrame)) {
      spawnBattlefieldCorpseV4(world.corpses, `ks_2b_cryst_f${world.frame}`, 'artificial', world.frame, { x: target.x, y: target.y });
    }
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_caster_2b_crystal_remnant' });
    return draft;
  }

  return null;
}
