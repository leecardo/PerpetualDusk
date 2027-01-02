/** PerpetualDusk V4.8 · M03 Zero-DOM 9-Effect TriggerV48 Settlement & Read-Only Projection (§5.1/§5.2/§6.1) */

import { ELEMENT_INDEX_V4, type ElementV4 } from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { isV48GearEffectsEnabled } from '../foundation/v48BalanceSwitches.js';
import {
  computeHeroStatusModifiersV42, computeSameKindStackScaleMapV46, DOT_SPECS_V46, mitigateHeroHitOrDotElementV46,
  projectSummaryDotsFromStacksV46, STATUS_CONSTANTS_V42, THREAT_CONSTANTS_V46,
} from '../hostSession/enemyAffixAndCurseRuntimeV42.js';
import {
  resolveEffectiveHeroDotMitigationPctV46, resolveEffectiveHeroLiveArmorV44, resolveEffectiveHeroMaxResCapsV46,
  resolveEffectiveHeroPhysDrV46, resolveEffectiveHeroResistancesV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import type { AilmentInstanceV4 } from '../math/ailments.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import type { IndependentEffectsV4 } from './frameAilmentAndDefenseV43.js';
import { recordWindowTriggerCombatOutcomeV48 } from './triggerContributionWindowV48.js';
import { recordWorldShieldFactV492 } from './shieldVisualFactsV492.js';
import type { ExecutedTriggerFireV4, TriggerEventCandidateV4 } from './triggerEngine.js';
import {
  CKILL_CAP_BOSS_V48,
  CKILL_CAP_ELITE_V48,
  CKILL_CAP_NORMAL_V48,
  type SubEntityMitigatorFnV48,
  computeDodgeCarrierAvgV48 as computeDodgeCarrierAvg,
  computeMainHandOrClawPhysAvgV48 as computeMainHandOrClawPhysAvg,
  computeTriggerCarrierBaseSumV48,
  distSqV48 as distSq,
  selectChainTargetsV48 as selectChainTargets,
  selectFrontSectorTargetsV48 as selectFrontSectorTargets,
  selectNovaTargetsV48 as selectNovaTargets,
} from './triggerSpatialAndCarrierV48.js';

export {
  CKILL_CAP_BOSS_V48,
  CKILL_CAP_ELITE_V48,
  CKILL_CAP_NORMAL_V48,
  TRIGGER_STAGE_VFX_KEY_BY_EFFECT_V48,
  type SubEntityMitigatorFnV48,
  computeTriggerCarrierBaseSumV48,
  hasDodgeDartTargetV48,
  hasParryRiposteSectorTargetV48,
  hasValidCarrierForBaseKindV48,
  isWhitelistedPersistentPulseObjectV48,
} from './triggerSpatialAndCarrierV48.js';

function nextLocalProjKey(w: SimBattleWorldV4, effects: IndependentEffectsV4, subIdx: number): string {
  const seq = (effects.localProjSeqV48 ?? 0) + 1;
  effects.localProjSeqV48 = seq;
  return `b0:w0:f${w.frame}:p${seq}:s${subIdx}`;
}

function recordVitalProjection(
  w: SimBattleWorldV4,
  effects: IndependentEffectsV4 | undefined,
  rootId: string,
  outcomeKind: 'effective_heal' | 'mana_restore' | 'shield_grant',
  sourceId: string,
  effectId: string,
  rawAmount: number,
): void {
  if (rawAmount > 0 && sourceId.startsWith('hero:')) {
    if (outcomeKind === 'effective_heal') recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, sourceId, effectId, { effectiveHeal: rawAmount });
    else if (outcomeKind === 'shield_grant') recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, sourceId, effectId, { shieldGranted: rawAmount });
  }
  if (!effects || rawAmount <= 0) return;
  effects.vitalEventsV48 ??= [];
  effects.vitalEventsV48.push({
    eventKey: nextLocalProjKey(w, effects, 0),
    frame: w.frame,
    rootId,
    ownerRole: 'hero',
    outcomeKind,
    sourceId,
    effectId,
    rawAmount,
  });
}

export function cleanseOneWeakestHeroAilmentV48(w: SimBattleWorldV4): string | null {
  const customList = w.hero.cleansableAilmentsV48;
  if (customList && customList.length > 0) {
    const sorted = [...customList].sort((a, b) =>
      (a.remainingEffectiveDamage - b.remainingEffectiveDamage) || (a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0),
    );
    const picked = sorted[0];
    w.hero.cleansableAilmentsV48 = customList.filter(x => x.instanceId !== picked.instanceId);
    return picked.instanceId;
  }
  const h = w.hero;
  const st = h.enemyStatusV46;
  if (!st) return null;
  const stacked = Boolean(st.stackedModeV46);
  const stacks = st.dotStacksV46 ?? [];
  // Legacy has one instance per kind; stacked instances use their numeric mount order.
  const dots = stacked ? stacks : Object.values(st.dots)
    .sort((a, b) => a.kind < b.kind ? -1 : 1).map((dot, mountSeq) => ({ ...dot, mountSeq }));
  if (!dots.length) return null;
  const scales = stacked ? computeSameKindStackScaleMapV46(stacks) : undefined;
  const snapshot = h.enemyStatusDefenseV48;
  const defense = snapshot?.defense ?? {
    uncappedResistances: resolveEffectiveHeroResistancesV44(w), maxResCaps: resolveEffectiveHeroMaxResCapsV46(w),
    armor: resolveEffectiveHeroLiveArmorV44(w), physDr: resolveEffectiveHeroPhysDrV46(w), basePhysVuln: h.physVuln,
    dotMitigationPct: resolveEffectiveHeroDotMitigationPctV46(w) / 100, bleedActionAmpImmune: h.bleedActionAmpImmune,
  };
  const mods = snapshot?.mods ?? computeHeroStatusModifiersV42(st, defense);
  const attacking = snapshot?.isHeroAttacking ?? Boolean(w.activeAction);
  let weakest: typeof dots[number] | undefined;
  let minDamage = Infinity;
  for (const dot of dots) {
    if (dot.remainingFrames <= 0) continue;
    const spec = DOT_SPECS_V46[dot.kind];
    const interval = stacked ? spec.intervalFrames : STATUS_CONSTANTS_V42.dotTickIntervalFrames;
    const ticks = Math.max(0, 1 + Math.floor((dot.remainingFrames - dot.nextTickInFrames) / interval));
    const amp = stacked && dot.kind === 'bleed' && attacking && h.shield <= 0 && !defense.bleedActionAmpImmune
      ? THREAT_CONSTANTS_V46.bleedActionStateAmpMult : 1;
    const damage = ticks * mitigateHeroHitOrDotElementV46({
      element: spec.element, rawDamage: dot.rawTickDamage * (scales?.get(dot.mountSeq) ?? 1) * amp,
      attackerLevel: dot.attackerLevel, defense, mods, bypassArmor: stacked, applyDotMitigation: stacked,
    });
    if (!weakest || damage < minDamage || (damage === minDamage && dot.mountSeq < weakest.mountSeq)) {
      weakest = dot;
      minDamage = damage;
    }
  }
  if (!weakest) return null;
  if (stacked) {
    const nextStacks = Object.freeze(stacks.filter(s => s !== weakest));
    h.enemyStatusV46 = Object.freeze({ ...st, dotStacksV46: nextStacks, dots: projectSummaryDotsFromStacksV46(nextStacks) });
    return `${weakest.kind}:${weakest.sourceEnemyId}:${weakest.mountSeq}`;
  }
  const remaining = { ...st.dots };
  delete remaining[weakest.kind];
  h.enemyStatusV46 = Object.freeze({ ...st, dots: Object.freeze(remaining) });
  return weakest.kind;
}

export function grantOrRefreshFrostShieldV48(w: SimBattleWorldV4, grantRaw: number, durationFrames = 125, sourceTriggerId?: string): number {
  const cap = Math.round(w.hero.maxLife * 0.25);
  const grant = Math.max(0, Math.min(cap, Math.round(grantRaw)));
  if (grant <= 0) return 0;
  const trackedFrost = Math.max(0, w.hero.frostShieldAmountV48 ?? 0);
  const isActive = (w.hero.frostShieldEndFrameV48 ?? 0) > w.frame;
  const otherShield = Math.max(0, w.hero.shield - trackedFrost);
  const remFrost = isActive ? Math.min(w.hero.shield, trackedFrost) : 0;
  const nextFrost = Math.max(remFrost, grant);
  w.hero.frostShieldAmountV48 = nextFrost;
  w.hero.frostShieldEndFrameV48 = w.frame + durationFrames;
  if (sourceTriggerId) w.hero.frostShieldSourceTriggerIdV48 = sourceTriggerId;
  w.hero.shield = otherShield + nextFrost;
  recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: grant });
  return nextFrost;
}

function applyHitAndRecord(
  w: SimBattleWorldV4,
  tgt: SimEnemyEntityV4,
  preMitRaw: number,
  element: ElementV4,
  fired: ExecutedTriggerFireV4,
  effectId: string,
  subIdx: number,
  mitigate: SubEntityMitigatorFnV48,
  effects?: IndependentEffectsV4,
): number {
  const snapPos = { x: tgt.x, y: tgt.y };
  const effDmg = mitigate(w, tgt, preMitRaw, element, w.hero.sourcePenetration, true);
  const actualDealt = Math.max(0, Math.min(tgt.life, effDmg));
  if (actualDealt > 0 && fired.trigger.triggerId.startsWith('hero:')) {
    recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, fired.trigger.triggerId, effectId, { postMitDamage: actualDealt });
  }
  if (effects) {
    const isGear = fired.trigger.triggerId.startsWith('hero:');
    effects.hits.push({
      rootId: fired.rootId,
      targetId: tgt.id,
      source: 'trigger',
      damage: actualDealt,
      eventKeyV48: nextLocalProjKey(w, effects, subIdx),
      ownerRoleV48: 'hero',
      sourceUnitIdV48: 'hero',
      sourceCategoryV48: isGear ? 'gear_proc' : 'inheritance_proc',
      triggerIdV48: fired.trigger.triggerId,
      effectIdV48: effectId,
      elementV48: element,
      isCritV48: false,
      subtypeV48: effectId,
      lastKnownPosV48: snapPos,
    });
  }
  tgt.life = Math.max(0, tgt.life - effDmg);
  return actualDealt;
}

function extendSporeAilmentOnce(tgt: SimEnemyEntityV4, preferredElem: 'poison' | 'phys'): void {
  const active = tgt.ailments.filter(a => a.remainingFrames > 0 && !a.sporeExtendedOnceV48 && (a.element === 'poison' || a.element === 'phys'));
  if (active.length === 0) return;
  active.sort((a, b) => {
    const prefA = a.element === preferredElem ? 0 : 1;
    const prefB = b.element === preferredElem ? 0 : 1;
    return (prefA - prefB) || (b.unamplifiedBasePerSec - a.unamplifiedBasePerSec) || (a.instanceId < b.instanceId ? -1 : 1);
  });
  const chosen = active[0];
  const initDur = chosen.initialDurationFramesV48 ?? Math.max(100, chosen.remainingFrames);
  const maxDur = Math.floor(initDur * 1.5);
  const nextRem = Math.min(maxDur, chosen.remainingFrames + 15);
  tgt.ailments = tgt.ailments.map(a => a === chosen
    ? { ...a, remainingFrames: nextRem, initialDurationFramesV48: initDur, sporeExtendedOnceV48: true }
    : a);
}

function mountRiposteBleedStack(w: SimBattleWorldV4, tgt: SimEnemyEntityV4, preMitHit: number, triggerId: string): void {
  const bleedTotalRaw = Math.min(2500, Math.max(0, 0.50 * preMitHit));
  if (bleedTotalRaw <= 0) return;
  const stack: AilmentInstanceV4 = {
    instanceId: `riposte_bleed_${tgt.id}_${w.frame}_${tgt.ailments.length}`,
    triggerId,
    effectId: 'proc_parry_riposte',
    element: 'phys',
    unamplifiedBasePerSec: bleedTotalRaw / 4,
    remainingFrames: 100,
    initialDurationFramesV48: 100,
    dotMultiplier: 1.0,
  };
  const maxBleed = 4;
  const physStacks = tgt.ailments.filter(a => a.element === 'phys' && a.remainingFrames > 0);
  if (physStacks.length >= maxBleed) {
    const weakest = [...physStacks].sort((a, b) => (a.unamplifiedBasePerSec * a.remainingFrames) - (b.unamplifiedBasePerSec * b.remainingFrames))[0];
    tgt.ailments = [...tgt.ailments.filter(a => a !== weakest), stack];
  } else {
    tgt.ailments.push(stack);
  }
}

export function executeFiredTriggerEffectV48(
  w: SimBattleWorldV4,
  fired: ExecutedTriggerFireV4,
  ev: TriggerEventCandidateV4,
  mitigate: SubEntityMitigatorFnV48,
  effects?: IndependentEffectsV4,
): { readonly primaryTargetAfter: SimEnemyEntityV4 | null; readonly isEquipmentTrigger: boolean } {
  const trig = fired.trigger;
  const isGear = trig.triggerId.startsWith('hero:');
  const effectId = trig.effectId ?? (trig.triggerId.split(':').at(-1) || 'generic_proc');
  const anchor = (fired.targetId ? w.enemies.find(e => e.id === fired.targetId) : undefined);
  const aliveAnchor = anchor && anchor.life > 0 ? anchor : undefined;

  if (!isGear || !isV48GearEffectsEnabled()) {
    const fallbackTgt = aliveAnchor ?? w.enemies.find(e => e.life > 0);
    if (!fallbackTgt) return { primaryTargetAfter: null, isEquipmentTrigger: isGear };
    const elemIdx = ELEMENT_INDEX_V4[trig.element];
    const incMult = isGear ? 1 : (1 + Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0) * 0.65);
    applyHitAndRecord(w, fallbackTgt, trig.damageScalar * incMult, trig.element, fired, effectId, 0, mitigate, effects);
    return { primaryTargetAfter: fallbackTgt, isEquipmentTrigger: isGear };
  }

  const baseSumB = computeTriggerCarrierBaseSumV48(w, ev.baseKind, ev.activeHandV48 ?? 'main', ev.carrierBaseSumSnapshotV48);
  const incOf = (el: ElementV4) => Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[el]] ?? 0);
  const healEff = Math.max(0, w.hero.healEfficiencyMult ?? 1);

  if (effectId === 'proc_arc_bolt') {
    const D = Math.max(0, trig.damageScalar);
    const baseRaw = (D + 0.35 * baseSumB) * (1 + 0.85 * incOf('light'));
    const targets = selectChainTargets(w, aliveAnchor, 3, 4.5, 6.5);
    const mults = [1.0, 0.80, 0.64];
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw * mults[i], 'light', fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) {
        const r = rollChanceV4(w.rng, 'triggerAndProc', 0.15);
        w.rng = r.streams;
        if (r.hit) {
          targets[i].procArcShockVulnPctV48 = 0.10;
          targets[i].procArcShockEndFrameV48 = w.frame + 75;
        }
      }
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_frost_nova') {
    const center = anchor ?? aliveAnchor;
    if (!center) return { primaryTargetAfter: null, isEquipmentTrigger: true };
    const baseRaw = (Math.max(0, trig.damageScalar) + 0.40 * baseSumB) * (1 + 0.85 * incOf('cold'));
    const targets = selectNovaTargets(w, center.x, center.y, 4.5, 4);
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw, 'cold', fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) {
        targets[i].chillProgress = (targets[i].chillProgress ?? 0) + 45;
        if (targets[i].chillProgress! >= 100) {
          targets[i].chillProgress! -= 100;
          targets[i].chilledUntil = Math.max(targets[i].chilledUntil ?? 0, w.frame + 25);
          recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, trig.triggerId, effectId, { controlCount: 1 });
        }
      }
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_holy_pulse') {
    const armor = Math.min(50000, Math.max(0, w.hero.liveArmor));
    const baseRaw = (Math.max(0, trig.damageScalar) + 0.25 * Math.pow(armor, 0.65)) * (1 + 0.85 * incOf('magic'));
    const targets = selectFrontSectorTargets(w, aliveAnchor, 90, 3.8, 3);
    for (let i = 0; i < targets.length; i++) {
      applyHitAndRecord(w, targets[i], baseRaw, 'magic', fired, effectId, i, mitigate, effects);
    }
    if (w.hero.life > 0) {
      const effHeal = Math.min(w.hero.maxLife - w.hero.life, w.hero.maxLife * 0.025 * healEff);
      if (effHeal > 0) {
        w.hero.life += effHeal;
        recordVitalProjection(w, effects, fired.rootId, 'effective_heal', trig.triggerId, effectId, effHeal);
      }
      cleanseOneWeakestHeroAilmentV48(w);
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'rw_thunder_sky_arc') {
    const baseRaw = (Math.max(0, trig.damageScalar) + 0.50 * baseSumB) * (1 + 0.90 * incOf('light'));
    const targets = selectChainTargets(w, aliveAnchor, 4, 5.0, 7.0);
    const mults = [1.25, 0.80, 0.64, 0.512];
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw * mults[i], 'light', fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) {
        targets[i].procLightResDebuffPtsV48 = 12;
        targets[i].procLightResDebuffEndFrameV48 = w.frame + 75;
      }
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'uniq_c1_shield_frost') {
    const manaTerm = 0.30 * Math.min(20000, Math.max(0, w.hero.maxMana));
    const baseRaw = (Math.max(0, trig.damageScalar) + manaTerm) * (1 + 0.85 * incOf('cold'));
    const targets = selectNovaTargets(w, w.hero.pos.x, w.hero.pos.y, 8.0, 5);
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw, 'cold', fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) {
        targets[i].chilledUntil = Math.max(targets[i].chilledUntil ?? 0, w.frame + 50); recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, trig.triggerId, effectId, { controlCount: 1 });
      }
    }
    const nextFrost = grantOrRefreshFrostShieldV48(w, w.hero.maxLife * 0.12, 125, trig.triggerId);
    recordVitalProjection(w, effects, fired.rootId, 'shield_grant', trig.triggerId, effectId, nextFrost);
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_parry_riposte') {
    const D = Math.min(200, Math.max(0, trig.damageScalar));
    const physAvg = Math.min(1200, computeMainHandOrClawPhysAvg(w));
    const baseRaw = (D + 0.65 * physAvg) * (1 + 0.85 * incOf('phys'));
    const targets = selectFrontSectorTargets(w, aliveAnchor, 50, 3.6, 2);
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw, 'phys', fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) mountRiposteBleedStack(w, targets[i], baseRaw, trig.triggerId);
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_dodge_shadow_dart') {
    const D = Math.min(180, Math.max(0, trig.damageScalar));
    const carrierAvg = computeDodgeCarrierAvg(w);
    const baseRaw = (D + 0.45 * carrierAvg) * (1 + 0.85 * incOf('poison'));
    const firstAnchor = (aliveAnchor && distSq(w.hero.pos.x, w.hero.pos.y, aliveAnchor.x, aliveAnchor.y) <= 6.5 * 6.5 + 1e-9)
      ? aliveAnchor
      : selectNovaTargets(w, w.hero.pos.x, w.hero.pos.y, 6.5, 1)[0];
    const targets = selectChainTargets(w, firstAnchor, 2, 5.0, 6.5);
    for (let i = 0; i < targets.length; i++) {
      applyHitAndRecord(w, targets[i], baseRaw, 'poison', fired, effectId, i, mitigate, effects);
    }
    w.hero.tacticalManeuverCdFramesV48 = Math.max(0, (w.hero.tacticalManeuverCdFramesV48 ?? 0) - 25);
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_kill_soul_feast') {
    const D = Math.min(220, Math.max(0, trig.damageScalar));
    const deadSnap = ev.killSnapshotV48;
    const tier = deadSnap?.tier ?? (anchor?.isBoss ? 'boss' : (anchor?.isElite || anchor?.isEliteOrBoss) ? 'elite' : 'normal');
    const ckill = tier === 'boss' ? CKILL_CAP_BOSS_V48 : tier === 'elite' ? CKILL_CAP_ELITE_V48 : CKILL_CAP_NORMAL_V48;
    const deadMaxLife = Math.max(0, deadSnap?.maxLife ?? anchor?.maxLife ?? 0);
    const ax = deadSnap?.x ?? anchor?.x ?? w.hero.pos.x;
    const ay = deadSnap?.y ?? anchor?.y ?? w.hero.pos.y;
    const deadId = deadSnap?.deadId ?? anchor?.id ?? null;
    const baseRaw = (D + 0.04 * Math.min(deadMaxLife, ckill)) * (1 + 0.80 * incOf('magic'));
    const targets = selectNovaTargets(w, ax, ay, 3.2, 3, deadId);
    for (let i = 0; i < targets.length; i++) {
      applyHitAndRecord(w, targets[i], baseRaw, 'magic', fired, effectId, i, mitigate, effects);
    }
    if (w.hero.life > 0) {
      const effHeal = Math.min(w.hero.maxLife - w.hero.life, w.hero.maxLife * 0.04 * healEff);
      if (effHeal > 0) {
        w.hero.life += effHeal;
        recordVitalProjection(w, effects, fired.rootId, 'effective_heal', trig.triggerId, effectId, effHeal);
      }
      const usableMax = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
      const manaGain = Math.min(Math.max(0, usableMax - w.hero.mana), usableMax * 0.06);
      if (manaGain > 0) {
        w.hero.mana += manaGain;
        recordVitalProjection(w, effects, fired.rootId, 'mana_restore', trig.triggerId, effectId, manaGain);
      }
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  if (effectId === 'proc_catalysis_spore_bloom') {
    const center = anchor ?? aliveAnchor;
    if (!center) return { primaryTargetAfter: null, isEquipmentTrigger: true };
    const D = Math.min(260, Math.max(0, trig.damageScalar));
    const incPois = incOf('poison');
    const incPhys = incOf('phys');
    const chosenElem: 'poison' | 'phys' = incPhys > incPois ? 'phys' : 'poison';
    const chosenInc = chosenElem === 'phys' ? incPhys : incPois;
    const baseRaw = D * (1 + 0.85 * chosenInc);
    const targets = selectNovaTargets(w, center.x, center.y, 3.5, 3);
    for (let i = 0; i < targets.length; i++) {
      const dealt = applyHitAndRecord(w, targets[i], baseRaw, chosenElem, fired, effectId, i, mitigate, effects);
      if (dealt > 0 && targets[i].life > 0) extendSporeAilmentOnce(targets[i], chosenElem);
    }
    return { primaryTargetAfter: targets[0] ?? null, isEquipmentTrigger: true };
  }

  // Generic / facet_nova_* equipment triggers: k = 0.85 single-target
  if (!aliveAnchor) return { primaryTargetAfter: null, isEquipmentTrigger: true };
  const baseRaw = Math.max(0, trig.damageScalar) * (1 + 0.85 * incOf(trig.element));
  applyHitAndRecord(w, aliveAnchor, baseRaw, trig.element, fired, effectId, 0, mitigate, effects);
  return { primaryTargetAfter: aliveAnchor, isEquipmentTrigger: true };
}
