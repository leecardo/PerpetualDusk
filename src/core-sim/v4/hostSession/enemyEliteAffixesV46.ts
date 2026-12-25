/**
 * PerpetualDusk V4.6 (M01) · Reworked Nightmare+ Elite Affixes (`LE / FE / CE / Teleportation`)
 * & Frontline Splash Source Rules (Pure Zero-DOM).
 */

import type { ElementV4, RngFourStreamsStateV4 } from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import {
  clampNumV42,
  type DotKindV42,
  type EnemyAffixIdV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type LethalStatusAttributionV46,
  type LiveEnemyStatusUnitV42,
  type PendingEnemyDeathEventV46,
  type TeleportBlinkEnemyStateV46,
} from './monsterEcologyAndResistV42.js';
import {
  absorbHeroDamageThroughShieldsV46,
  mitigateHeroHitOrDotElementV46,
  mountStackedDotEntryV46,
  projectSummaryDotsFromStacksV46,
  THREAT_CONSTANTS_V46,
} from './enemyStackedDotsAndAffixesV46.js';

export function resolveLightningEnchantedOnHeroHitV46(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly currentFrame?: number;
  readonly isMeleeHit: boolean;
  readonly leTriggerChanceMult?: number;
  readonly streams?: RngFourStreamsStateV4;
  readonly heroHp: number;
  readonly heroShield?: number;
  readonly heroMana?: number;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly mods: HeroStatusModifiersV42;
  readonly enemy: LiveEnemyStatusUnitV42;
}) {
  const { state, enemy } = params;
  const heroShield = Math.max(0, params.heroShield ?? 0);
  const heroMana = Math.max(0, params.heroMana ?? 0);
  const skip = (reason: 'no_affix' | 'icd' | 'frame_cap' | 'suppressed_chance' | 'normal_mode', streams = params.streams) => ({
    state, streams, triggered: false, reason, damage: 0,
    nextHeroHp: params.heroHp, nextHeroShield: heroShield, nextHeroMana: heroMana,
    lethalAttribution: null as LethalStatusAttributionV46 | null,
  });
  if (!state.stackedModeV46) return skip('normal_mode');
  if (!enemy.affixIds?.includes('lightning_enchanted')) return skip('no_affix');
  if ((state.leBoltIcdByEnemyIdV46?.[enemy.id] ?? 0) > 0) return skip('icd');
  const frameNow = params.currentFrame ?? state.frame;
  const frameCount = state.leBoltsFrameV46 === frameNow ? (state.leBoltsCountInFrameV46 ?? 0) : 0;
  if (frameCount >= THREAT_CONSTANTS_V46.leBoltMaxPerFrame) return skip('frame_cap');

  let nextStreams = params.streams;
  const chanceMult = clampNumV42(params.leTriggerChanceMult ?? 1.0, 0, 1);
  if (chanceMult < 1.0 && nextStreams) {
    const rolled = rollChanceV4(nextStreams, 'combatHitAndCrit', chanceMult);
    nextStreams = rolled.streams;
    if (!rolled.hit) return skip('suppressed_chance', nextStreams);
  }
  const rawDmg = Math.max(0, enemy.atkDmg) * THREAT_CONSTANTS_V46.leBoltDamageCoeff * (params.isMeleeHit ? 1.0 : THREAT_CONSTANTS_V46.leBoltRangedMult);
  const mitigated = mitigateHeroHitOrDotElementV46({
    element: 'light', rawDamage: rawDmg, attackerLevel: enemy.lvl ?? 1,
    defense: params.heroDefense, mods: params.mods, bypassArmor: true, applyDotMitigation: false,
  });
  const absorbed = absorbHeroDamageThroughShieldsV46({
    mitigatedDamage: mitigated, isBurn: false, heroHp: params.heroHp, heroShield, heroMana,
    manaShieldRatio: params.heroDefense.manaShieldRatio, manaTacticalFloor: params.heroDefense.manaTacticalFloor,
  });
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    ...state,
    leBoltIcdByEnemyIdV46: Object.freeze({ ...(state.leBoltIcdByEnemyIdV46 ?? {}), [enemy.id]: THREAT_CONSTANTS_V46.leBoltIcdFrames }),
    leBoltsFrameV46: frameNow,
    leBoltsCountInFrameV46: frameCount + 1,
  });
  const lethalAttribution = params.heroHp > 0 && absorbed.nextHp <= 0
    ? Object.freeze({
        frame: frameNow, causeKind: 'lightning_enchanted_bolt' as const, element: 'light' as const,
        sourceEnemyId: enemy.id, sourceName: enemy.name ?? '闪电强化充能弹', lifeLost: absorbed.lifeLost,
      })
    : null;
  return {
    state: nextState, streams: nextStreams, triggered: true, reason: 'ok' as const, damage: mitigated,
    nextHeroHp: absorbed.nextHp, nextHeroShield: absorbed.nextShield, nextHeroMana: absorbed.nextMana, lethalAttribution,
  };
}

export function registerEnemyDeathAffixEventsV46(
  state: EnemyStatusRuntimeStateV42,
  enemy: LiveEnemyStatusUnitV42,
  deathFrame = state.frame,
): EnemyStatusRuntimeStateV42 {
  if (!state.stackedModeV46) return state;
  const affixes = enemy.affixIds ?? [];
  const hasFe = affixes.includes('fire_enchanted');
  const hasCe = affixes.includes('cold_enchanted');
  if (!hasFe && !hasCe) return state;

  const existing = [...(state.pendingDeathEventsV46 ?? [])];
  let seq = Math.max(1, Math.floor(state.nextDeathEventSeqV46 ?? 1));
  const f0 = Math.max(0, Math.floor(deathFrame));
  if (hasCe && !existing.some((x) => x.sourceEnemyId === enemy.id && x.kind === 'cold_enchanted_nova')) {
    existing.push(Object.freeze({
      eventSeq: seq++, kind: 'cold_enchanted_nova', sourceEnemyId: enemy.id, sourceName: enemy.name ?? enemy.id,
      attackerLevel: Math.max(1, Math.floor(enemy.lvl ?? 1)), atkDmg: Math.max(0, enemy.atkDmg),
      dueFrame: f0, affixIds: Object.freeze([...affixes]),
    }));
  }
  if (hasFe && !existing.some((x) => x.sourceEnemyId === enemy.id && x.kind === 'fire_enchanted_burst')) {
    existing.push(Object.freeze({
      eventSeq: seq++, kind: 'fire_enchanted_burst', sourceEnemyId: enemy.id, sourceName: enemy.name ?? enemy.id,
      attackerLevel: Math.max(1, Math.floor(enemy.lvl ?? 1)), atkDmg: Math.max(0, enemy.atkDmg),
      dueFrame: f0 + THREAT_CONSTANTS_V46.feDeathDelayFrames, affixIds: Object.freeze([...affixes]),
    }));
  }
  return Object.freeze({ ...state, nextDeathEventSeqV46: seq, pendingDeathEventsV46: Object.freeze(existing) });
}

export function stepPendingEnemyDeathEventsV46(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly currentFrame?: number;
  readonly heroHp: number;
  readonly heroMaxHp: number;
  readonly heroShield?: number;
  readonly heroMana?: number;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly mods: HeroStatusModifiersV42;
}) {
  const { state } = params;
  const frameNow = params.currentFrame ?? state.frame;
  let heroHp = Math.max(0, params.heroHp);
  let heroShield = Math.max(0, params.heroShield ?? 0);
  let heroMana = Math.max(0, params.heroMana ?? 0);
  const queue = state.pendingDeathEventsV46 ?? [];
  if (!state.stackedModeV46 || !queue.length || heroHp <= 0) {
    return { state, heroHp, heroShield, heroMana, resolvedEvents: Object.freeze([]), lethalAttribution: null as LethalStatusAttributionV46 | null };
  }
  const due = queue.filter((ev) => ev.dueFrame <= frameNow)
    .sort((a, b) => (a.dueFrame !== b.dueFrame ? a.dueFrame - b.dueFrame : a.eventSeq - b.eventSeq));
  if (!due.length) {
    return { state, heroHp, heroShield, heroMana, resolvedEvents: Object.freeze([]), lethalAttribution: null as LethalStatusAttributionV46 | null };
  }
  const dueSeqs = new Set(due.map((d) => d.eventSeq));
  const remaining = queue.filter((ev) => !dueSeqs.has(ev.eventSeq));
  let stacks = state.dotStacksV46 ?? [];
  let mountSeq = Math.max(1, Math.floor(state.nextMountSeqV46 ?? 1));
  let lethalAttribution: LethalStatusAttributionV46 | null = null;
  const resolvedEvents: { readonly event: PendingEnemyDeathEventV46; readonly element: ElementV4; readonly mitigatedDamage: number; readonly lifeLost: number }[] = [];

  for (const ev of due) {
    if (heroHp <= 0) break;
    const isFe = ev.kind === 'fire_enchanted_burst';
    const element: ElementV4 = isFe ? 'fire' : 'cold';
    const rawExplosion = isFe
      ? Math.min(ev.atkDmg * THREAT_CONSTANTS_V46.feDeathFireCoeff, params.heroMaxHp * THREAT_CONSTANTS_V46.feDeathHeroLifeCapRatio)
      : Math.min(ev.atkDmg * THREAT_CONSTANTS_V46.ceDeathColdCoeff, params.heroMaxHp * THREAT_CONSTANTS_V46.ceDeathHeroLifeCapRatio);
    const mitigated = mitigateHeroHitOrDotElementV46({
      element, rawDamage: rawExplosion, attackerLevel: ev.attackerLevel,
      defense: params.heroDefense, mods: params.mods, bypassArmor: true, applyDotMitigation: false,
    });
    const abs = absorbHeroDamageThroughShieldsV46({
      mitigatedDamage: mitigated, isBurn: false, heroHp, heroShield, heroMana,
      manaShieldRatio: params.heroDefense.manaShieldRatio, manaTacticalFloor: params.heroDefense.manaTacticalFloor,
    });
    heroHp = abs.nextHp; heroShield = abs.nextShield; heroMana = abs.nextMana;
    resolvedEvents.push(Object.freeze({ event: ev, element, mitigatedDamage: mitigated, lifeLost: abs.lifeLost }));
    if (heroHp <= 0) {
      lethalAttribution = Object.freeze({
        frame: frameNow, causeKind: ev.kind, element,
        sourceEnemyId: ev.sourceEnemyId, sourceName: ev.sourceName, lifeLost: abs.lifeLost,
      });
      break;
    }
    const dotKind: DotKindV42 = isFe ? 'burn' : 'frostbite';
    for (let k = 0; k < 2; k++) {
      const m = mountStackedDotEntryV46({
        stacks, nextMountSeq: mountSeq, kind: dotKind, enemyAtkDmg: ev.atkDmg,
        attackerLevel: ev.attackerLevel, sourceEnemyId: ev.sourceEnemyId, sourceName: ev.sourceName, defense: params.heroDefense,
      });
      stacks = m.stacks; mountSeq = m.nextMountSeq;
    }
  }
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    ...state, nextMountSeqV46: mountSeq,
    dotStacksV46: heroHp > 0 ? stacks : Object.freeze([]),
    dots: projectSummaryDotsFromStacksV46(heroHp > 0 ? stacks : []),
    pendingDeathEventsV46: Object.freeze(heroHp > 0 ? remaining : []),
  });
  return { state: nextState, heroHp, heroShield, heroMana, resolvedEvents: Object.freeze(resolvedEvents), lethalAttribution };
}

export function tryTriggerTeleportationOnDamageV46(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly enemy: { readonly id: string; readonly hp: number; readonly maxHp: number; readonly affixIds?: readonly EnemyAffixIdV42[] };
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly noBlinkLocked?: boolean;
}) {
  const { state, enemy } = params;
  if (!state.stackedModeV46 || params.noBlinkLocked || enemy.hp <= 0 || enemy.maxHp <= 0 || !enemy.affixIds?.includes('teleportation')) {
    return { state, triggered: false, healedHp: 0, nextEnemyHp: enemy.hp };
  }
  const cur: TeleportBlinkEnemyStateV46 = state.teleportStateByEnemyIdV46?.[enemy.id] ?? {
    triggersUsed: 0, usedBelow50: false, usedBelow25: false, icdRemainingFrames: 0, ambushPending: false,
  };
  const maxTriggers = (params.tormentTier ?? 0) >= 2 ? 2 : 1;
  if (cur.triggersUsed >= maxTriggers || cur.icdRemainingFrames > 0) {
    return { state, triggered: false, healedHp: 0, nextEnemyHp: enemy.hp };
  }
  const ratio = enemy.hp / enemy.maxHp;
  let next50 = cur.usedBelow50;
  let next25 = cur.usedBelow25;
  if (!cur.usedBelow50 && ratio < 0.50) next50 = true;
  else if ((params.tormentTier ?? 0) >= 2 && cur.usedBelow50 && !cur.usedBelow25 && ratio < 0.25) next25 = true;
  else return { state, triggered: false, healedHp: 0, nextEnemyHp: enemy.hp };

  const nextEnemyHp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * THREAT_CONSTANTS_V46.teleportHealRatio);
  const nextEntry: TeleportBlinkEnemyStateV46 = Object.freeze({
    triggersUsed: cur.triggersUsed + 1, usedBelow50: next50, usedBelow25: next25,
    icdRemainingFrames: THREAT_CONSTANTS_V46.teleportIcdFrames, ambushPending: true,
  });
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    ...state, teleportStateByEnemyIdV46: Object.freeze({ ...(state.teleportStateByEnemyIdV46 ?? {}), [enemy.id]: nextEntry }),
  });
  return { state: nextState, triggered: true, healedHp: nextEnemyHp - enemy.hp, nextEnemyHp };
}

export function consumeTeleportAmbushMarkV46(
  state: EnemyStatusRuntimeStateV42,
  enemyId: string,
): { readonly state: EnemyStatusRuntimeStateV42; readonly ambushActive: boolean } {
  const cur = state.teleportStateByEnemyIdV46?.[enemyId];
  if (!state.stackedModeV46 || !cur?.ambushPending) return { state, ambushActive: false };
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    ...state,
    teleportStateByEnemyIdV46: Object.freeze({ ...(state.teleportStateByEnemyIdV46 ?? {}), [enemyId]: Object.freeze({ ...cur, ambushPending: false }) }),
  });
  return { state: nextState, ambushActive: true };
}

export function isFrontlineSplashSourceV46(enemy: { readonly combatRole?: string; readonly affixIds?: readonly EnemyAffixIdV42[] }): boolean {
  if (enemy.combatRole === 'dot_inflictor' || enemy.combatRole === 'ranged_caster') return true;
  const affs = enemy.affixIds ?? [];
  return affs.includes('fire_enchanted') || affs.includes('cold_enchanted') || affs.includes('lightning_enchanted') || affs.includes('poison_enchanted');
}

export function computeElementalEnchantedBonusDirectV46(
  enemy: { readonly atkDmg: number; readonly lvl?: number; readonly affixIds?: readonly EnemyAffixIdV42[] },
  defense: HeroStatusDefenseInputV42,
  mods: HeroStatusModifiersV42,
  directScale = 1.0,
): { readonly bonusMitigated: number; readonly dominantElem: ElementV4 | null } {
  const affs = enemy.affixIds ?? [];
  let total = 0;
  let dominantElem: ElementV4 | null = null;
  if (affs.includes('fire_enchanted')) {
    total += mitigateHeroHitOrDotElementV46({
      element: 'fire', rawDamage: Math.max(0, enemy.atkDmg) * THREAT_CONSTANTS_V46.feHitBonusFireCoeff * directScale,
      attackerLevel: enemy.lvl ?? 1, defense, mods, bypassArmor: true, applyDotMitigation: false,
    });
    dominantElem = 'fire';
  }
  if (affs.includes('cold_enchanted')) {
    const coldDmg = mitigateHeroHitOrDotElementV46({
      element: 'cold', rawDamage: Math.max(0, enemy.atkDmg) * THREAT_CONSTANTS_V46.ceHitBonusColdCoeff * directScale,
      attackerLevel: enemy.lvl ?? 1, defense, mods, bypassArmor: true, applyDotMitigation: false,
    });
    if (coldDmg > total) dominantElem = 'cold';
    total += coldDmg;
  }
  return { bonusMitigated: total, dominantElem };
}
