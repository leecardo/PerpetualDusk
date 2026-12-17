/**
 * PerpetualDusk V4.2 (v4.2.0.5) · Deterministic Enemy Curse, DoT, Aura, Electric Thorns,
 * Mana Burn, Anti-Affix Cleanse & Checkpoint Runtime (Pure Zero-DOM).
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type ElementV4,
  type RngFourStreamsStateV4,
  type Vec6,
} from '../contracts/index.js';
import { drawUint32V4, rollChanceV4 } from '../foundation/rng.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import {
  clampNumV42,
  ENEMY_AFFIX_DEFS_V42,
  STATUS_CONSTANTS_V42,
  type ActiveDotStateV42,
  type ActiveEnemyAurasV42,
  type AntiAffixGambitConfigV42,
  type CurseKindV42,
  type DotKindV42,
  type DotTickEventV42,
  type EnemyStatusCheckpointV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type LiveEnemyStatusUnitV42,
  type StepEnemyStatusFrameResultV42,
} from './monsterEcologyAndResistV42.js';

export * from './monsterEcologyAndResistV42.js';

const CURSE_ORDER_V42: readonly CurseKindV42[] = ['amplify', 'decrepify', 'lower_resist', 'blood_mana'];
const DOT_ORDER_V42: readonly DotKindV42[] = ['poison', 'bleed', 'burn'];
const DOT_ELEMENT_MAP_V42: Readonly<Record<DotKindV42, ElementV4>> = Object.freeze({
  poison: 'poison',
  bleed: 'phys',
  burn: 'fire',
});

export function createEnemyStatusRuntimeStateV42(startFrame = 0): EnemyStatusRuntimeStateV42 {
  return Object.freeze({
    frame: Math.max(0, Math.floor(startFrame)),
    curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    dots: Object.freeze({}),
    arcaneWardTicks: 0,
    wardCooldownTicks: 0,
    electricThornsIcdByEnemyId: Object.freeze({}),
  });
}

export function getActiveEnemyAurasV42(enemies: readonly LiveEnemyStatusUnitV42[]): ActiveEnemyAurasV42 {
  let convictionStrip = 0;
  let fanaticismSpeedMult = 1.0;
  let fanaticismPhysMult = 1.0;
  let hasHazardousAuraOrBoss = false;

  for (const e of enemies) {
    if (!e || e.hp <= 0) continue;
    const affixes = e.affixIds ?? [];
    if (e.isUber) hasHazardousAuraOrBoss = true;
    if (affixes.includes('conviction_aura') || (e.convictionStrip ?? 0) > 0) {
      const strip = e.convictionStrip ?? (e.isUberMephisto ? STATUS_CONSTANTS_V42.convictionStripUberMephisto : STATUS_CONSTANTS_V42.convictionStripElite);
      convictionStrip = Math.max(convictionStrip, strip);
      hasHazardousAuraOrBoss = true;
    }
    if (affixes.includes('fanaticism_aura')) {
      fanaticismSpeedMult = Math.max(fanaticismSpeedMult, ENEMY_AFFIX_DEFS_V42.fanaticism_aura.speed);
      fanaticismPhysMult = Math.max(fanaticismPhysMult, ENEMY_AFFIX_DEFS_V42.fanaticism_aura.physMult);
      hasHazardousAuraOrBoss = true;
    }
  }
  return Object.freeze({ convictionStrip, fanaticismSpeedMult, fanaticismPhysMult, hasHazardousAuraOrBoss });
}

export function getActiveEnemyConvictionStripV42(enemies: readonly LiveEnemyStatusUnitV42[]): number {
  return getActiveEnemyAurasV42(enemies).convictionStrip;
}

export function getHeroCurseLowerResistStripV42(state: EnemyStatusRuntimeStateV42): number {
  return state.curses.lower_resist > 0 ? STATUS_CONSTANTS_V42.lowerResistStrip : 0;
}

export function calcEffectiveMonsterRegenPctV42(
  baseRegenPctPerSec: number,
  hasPoison: boolean,
  hasBleed: boolean,
): number {
  const base = Math.max(0, Number.isFinite(baseRegenPctPerSec) ? baseRegenPctPerSec : 0);
  return hasPoison || hasBleed ? base * 0.5 : base;
}

export function computeHeroStatusModifiersV42(
  state: EnemyStatusRuntimeStateV42,
  defense: HeroStatusDefenseInputV42,
  aliveEnemies: readonly LiveEnemyStatusUnitV42[] = [],
): HeroStatusModifiersV42 {
  const auras = getActiveEnemyAurasV42(aliveEnemies);
  const wardActive = state.arcaneWardTicks > 0;
  const wardRes = wardActive ? STATUS_CONSTANTS_V42.arcaneWardAllResBonus : 0;
  const wardDr = wardActive ? STATUS_CONSTANTS_V42.arcaneWardPhysDrBonus : 0;
  const lrStrip = getHeroCurseLowerResistStripV42(state);
  const convStrip = auras.convictionStrip;
  const caps = defense.maxResCaps ?? ([75, 75, 75, 75, 75, 75] as Vec6);

  const effRes = V4_ELEMENTS.map((_, idx) => {
    const uncapped = (defense.uncappedResistances[idx] ?? 0) + (idx === 0 ? 0 : wardRes);
    const conv = idx >= 1 && idx <= 3 ? convStrip : 0;
    const lr = idx >= 1 ? lrStrip : 0;
    return clampNumV42(uncapped - conv - lr, STATUS_CONSTANTS_V42.heroResFloor, clampNumV42(caps[idx] ?? 75, -100, 95));
  });

  const curseVuln =
    (state.curses.amplify > 0 ? STATUS_CONSTANTS_V42.amplifyPhysVuln : 0) +
    (state.curses.decrepify > 0 ? STATUS_CONSTANTS_V42.decrepifyPhysVuln : 0);
  const physVulnerability = (defense.basePhysVuln ?? 0) + Math.min(STATUS_CONSTANTS_V42.maxCursePhysVuln, curseVuln);

  return Object.freeze({
    effectiveResistances: Object.freeze([effRes[0], effRes[1], effRes[2], effRes[3], effRes[4], effRes[5]]) as Vec6,
    physDr: clampNumV42((defense.physDr ?? 0) + wardDr, 0, 0.5),
    physVulnerability,
    actionFrameMult: state.curses.decrepify > 0 ? STATUS_CONSTANTS_V42.decrepifyActionFrameMult : 1.0,
    healEfficiencyMult: state.dots.poison && state.dots.poison.remainingFrames > 0 ? 1 - STATUS_CONSTANTS_V42.poisonHealPenalty : 1.0,
    bloodManaActive: state.curses.blood_mana > 0,
    convictionStrip: convStrip,
    lowerResistStrip: lrStrip,
    arcaneWardActive: wardActive,
  });
}

export function applyCurseToHeroV42(
  state: EnemyStatusRuntimeStateV42,
  kind: CurseKindV42,
  durationFrames = STATUS_CONSTANTS_V42.curseDurationFrames,
): EnemyStatusRuntimeStateV42 {
  const dur = Math.max(1, Math.floor(durationFrames));
  return Object.freeze({
    ...state,
    curses: Object.freeze({ ...state.curses, [kind]: Math.max(state.curses[kind], dur) }),
  });
}

export function applyDotToHeroV42(
  state: EnemyStatusRuntimeStateV42,
  params: {
    readonly kind: DotKindV42;
    readonly enemyAtkDmg: number;
    readonly attackerLevel?: number;
    readonly sourceEnemyId: string;
    readonly durationFrames?: number;
  },
): EnemyStatusRuntimeStateV42 {
  const dur = Math.max(1, Math.floor(params.durationFrames ?? STATUS_CONSTANTS_V42.dotDurationFrames));
  const rawTickDamage = Math.max(0, params.enemyAtkDmg * STATUS_CONSTANTS_V42.dotDamageCoeff);
  const existing = state.dots[params.kind];
  const nextEntry: ActiveDotStateV42 = existing && existing.remainingFrames > 0
    ? Object.freeze({
        kind: params.kind,
        remainingFrames: Math.max(existing.remainingFrames, dur),
        nextTickInFrames: existing.nextTickInFrames,
        rawTickDamage: Math.max(existing.rawTickDamage, rawTickDamage),
        attackerLevel: Math.max(existing.attackerLevel, params.attackerLevel ?? 1),
        sourceEnemyId: params.sourceEnemyId,
      })
    : Object.freeze({
        kind: params.kind,
        remainingFrames: dur,
        nextTickInFrames: STATUS_CONSTANTS_V42.dotTickIntervalFrames,
        rawTickDamage,
        attackerLevel: params.attackerLevel ?? 1,
        sourceEnemyId: params.sourceEnemyId,
      });
  return Object.freeze({ ...state, dots: Object.freeze({ ...state.dots, [params.kind]: nextEntry }) });
}

export function resolveBloodManaOnSpendV42(
  state: EnemyStatusRuntimeStateV42,
  heroHp: number,
  actualManaSpent: number,
): { readonly hpLost: number; readonly nextHp: number } {
  const hp = Math.max(0, heroHp);
  if (state.curses.blood_mana <= 0 || actualManaSpent <= 0 || hp <= 1) {
    return { hpLost: 0, nextHp: hp };
  }
  const hpLost = Math.min(hp - 1, actualManaSpent * STATUS_CONSTANTS_V42.bloodManaHpPerMana);
  return { hpLost, nextHp: hp - hpLost };
}

export function resolveEnemyManaBurnOnHitV42(
  currentMana: number,
  manaTacticalFloor: number,
  enemy: Pick<LiveEnemyStatusUnitV42, 'manaBurnPct' | 'affixIds'>,
): { readonly manaBurned: number; readonly nextMana: number; readonly effectivePct: number } {
  const mana = Math.max(0, currentMana);
  const affixBurn = enemy.affixIds?.includes('mana_burn') ? (ENEMY_AFFIX_DEFS_V42.mana_burn.manaBurn ?? 0) : 0;
  const rawPct = Math.max(Math.max(0, enemy.manaBurnPct ?? 0), affixBurn);
  if (rawPct <= 0 || mana <= 0) return { manaBurned: 0, nextMana: mana, effectivePct: 0 };
  const effectivePct = clampNumV42(rawPct, STATUS_CONSTANTS_V42.manaBurnMinPct, STATUS_CONSTANTS_V42.manaBurnMaxPct);
  const floor = clampNumV42(manaTacticalFloor, 0, mana);
  const manaBurned = Math.min(Math.max(0, mana - floor), mana * effectivePct);
  return { manaBurned, nextMana: mana - manaBurned, effectivePct };
}

function mitigateHeroElementalHitV42(
  element: ElementV4,
  rawDamage: number,
  attackerLevel: number,
  defense: HeroStatusDefenseInputV42,
  mods: HeroStatusModifiersV42,
): number {
  if (rawDamage <= 0) return 0;
  const preMit = [0, 0, 0, 0, 0, 0];
  preMit[ELEMENT_INDEX_V4[element]] = rawDamage;
  return resolveResistancesAndArmorV4({
    attackerLevel: Math.max(1, attackerLevel),
    preMitByElement: preMit as unknown as Vec6,
    target: {
      isMonster: false,
      resistances: mods.effectiveResistances,
      playerMaxResCaps: defense.maxResCaps ?? ([75, 95, 95, 95, 95, 95] as Vec6),
      armor: defense.armor ?? 0,
      physDr: mods.physDr,
      genericDr: defense.genericDr ?? 0,
      vulnerabilityByElement: [mods.physVulnerability, 0, 0, 0, 0, 0],
      currentLife: 0,
      currentShield: 0,
      currentMana: 0,
    },
  }).totalMitigatedDamage;
}

export function resolveElectricThornsOnHeroMeleeHitV42(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly isMeleeHit: boolean;
  readonly heroHp: number;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly enemy: LiveEnemyStatusUnitV42;
  readonly aliveEnemies?: readonly LiveEnemyStatusUnitV42[];
}): {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly triggered: boolean;
  readonly reason: 'ok' | 'not_melee' | 'no_thorns' | 'enemy_dead' | 'icd';
  readonly damage: number;
  readonly nextHeroHp: number;
} {
  const { state, isMeleeHit, heroHp, heroDefense, enemy } = params;
  if (!isMeleeHit) return { state, triggered: false, reason: 'not_melee', damage: 0, nextHeroHp: heroHp };
  if (!enemy.electricThorns) return { state, triggered: false, reason: 'no_thorns', damage: 0, nextHeroHp: heroHp };
  if (enemy.hp <= 0) return { state, triggered: false, reason: 'enemy_dead', damage: 0, nextHeroHp: heroHp };
  if ((state.electricThornsIcdByEnemyId[enemy.id] ?? 0) > 0) {
    return { state, triggered: false, reason: 'icd', damage: 0, nextHeroHp: heroHp };
  }
  const mods = computeHeroStatusModifiersV42(state, heroDefense, params.aliveEnemies ?? [enemy]);
  const rawDmg = Math.max(0, enemy.atkDmg * STATUS_CONSTANTS_V42.electricThornsCoeff);
  const damage = mitigateHeroElementalHitV42('light', rawDmg, enemy.lvl ?? 1, heroDefense, mods);
  const nextState = Object.freeze({
    ...state,
    electricThornsIcdByEnemyId: Object.freeze({
      ...state.electricThornsIcdByEnemyId,
      [enemy.id]: STATUS_CONSTANTS_V42.electricThornsIcdFrames,
    }),
  });
  return { state: nextState, triggered: true, reason: 'ok', damage, nextHeroHp: Math.max(0, heroHp - damage) };
}

export function applyEnemyHitEffectsV42(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly streams: RngFourStreamsStateV4;
  readonly enemy: LiveEnemyStatusUnitV42;
  readonly currentMana: number;
  readonly manaTacticalFloor: number;
}): {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly streams: RngFourStreamsStateV4;
  readonly appliedCurses: readonly CurseKindV42[];
  readonly appliedDots: readonly DotKindV42[];
  readonly manaBurned: number;
  readonly nextMana: number;
} {
  let { state, streams } = params;
  const appliedCurses: CurseKindV42[] = [];
  const appliedDots: DotKindV42[] = [];
  const { enemy } = params;

  if (enemy.cursePool && enemy.cursePool.length > 0 && (enemy.curseChance ?? 0) > 0) {
    const rolled = rollChanceV4(streams, 'combatHitAndCrit', enemy.curseChance ?? 0);
    streams = rolled.streams;
    if (rolled.hit) {
      let chosen = enemy.cursePool[0];
      if (enemy.cursePool.length > 1) {
        const pick = drawUint32V4(streams, 'combatHitAndCrit');
        streams = pick.streams;
        chosen = enemy.cursePool[pick.value % enemy.cursePool.length];
      }
      state = applyCurseToHeroV42(state, chosen);
      appliedCurses.push(chosen);
    }
  }
  if (enemy.affixIds?.includes('cursed')) {
    const rolled = rollChanceV4(streams, 'combatHitAndCrit', ENEMY_AFFIX_DEFS_V42.cursed.ampChance ?? 0.5);
    streams = rolled.streams;
    if (rolled.hit) {
      state = applyCurseToHeroV42(state, 'amplify');
      appliedCurses.push('amplify');
    }
  }
  if (enemy.dotKind && (enemy.dotChance ?? 0) > 0) {
    const rolled = rollChanceV4(streams, 'combatHitAndCrit', enemy.dotChance ?? 0);
    streams = rolled.streams;
    if (rolled.hit) {
      state = applyDotToHeroV42(state, { kind: enemy.dotKind, enemyAtkDmg: enemy.atkDmg, attackerLevel: enemy.lvl, sourceEnemyId: enemy.id });
      appliedDots.push(enemy.dotKind);
      if (enemy.altDotKind) {
        state = applyDotToHeroV42(state, { kind: enemy.altDotKind, enemyAtkDmg: enemy.atkDmg, attackerLevel: enemy.lvl, sourceEnemyId: enemy.id });
        appliedDots.push(enemy.altDotKind);
      }
    }
  }
  if (enemy.affixIds?.includes('poison_enchanted')) {
    const rolled = rollChanceV4(streams, 'combatHitAndCrit', ENEMY_AFFIX_DEFS_V42.poison_enchanted.dotChance ?? 0.55);
    streams = rolled.streams;
    if (rolled.hit) {
      state = applyDotToHeroV42(state, { kind: 'poison', enemyAtkDmg: enemy.atkDmg, attackerLevel: enemy.lvl, sourceEnemyId: enemy.id });
      appliedDots.push('poison');
    }
  }
  const burn = resolveEnemyManaBurnOnHitV42(params.currentMana, params.manaTacticalFloor, enemy);
  return { state, streams, appliedCurses, appliedDots, manaBurned: burn.manaBurned, nextMana: burn.nextMana };
}

function tryTriggerAntiAffixWardV42(
  state: EnemyStatusRuntimeStateV42,
  heroHp: number,
  heroMaxHp: number,
  aliveEnemies: readonly LiveEnemyStatusUnitV42[],
  gambit?: AntiAffixGambitConfigV42,
): { readonly state: EnemyStatusRuntimeStateV42; readonly cleansedCurses: readonly CurseKindV42[]; readonly wardActivated: boolean } {
  if (!gambit?.enabled || heroHp <= 0 || heroMaxHp <= 0 || state.arcaneWardTicks > 0 || state.wardCooldownTicks > 0) {
    return { state, cleansedCurses: Object.freeze([]), wardActivated: false };
  }
  if (heroHp / heroMaxHp >= clampNumV42(gambit.thresholdPct, 1, 99) / 100) {
    return { state, cleansedCurses: Object.freeze([]), wardActivated: false };
  }
  const activeCurses = CURSE_ORDER_V42.filter((k) => state.curses[k] > 0);
  if (activeCurses.length === 0 && !getActiveEnemyAurasV42(aliveEnemies).hasHazardousAuraOrBoss) {
    return { state, cleansedCurses: Object.freeze([]), wardActivated: false };
  }
  const nextState = Object.freeze({
    ...state,
    curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    arcaneWardTicks: STATUS_CONSTANTS_V42.arcaneWardDurationFrames,
    wardCooldownTicks: Math.max(0, Math.floor(gambit.wardCooldownFrames ?? STATUS_CONSTANTS_V42.wardCooldownFrames)),
  });
  return { state: nextState, cleansedCurses: Object.freeze(activeCurses), wardActivated: true };
}

export function stepEnemyStatusFrameV42(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly heroHp: number;
  readonly heroMaxHp: number;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly aliveEnemies: readonly LiveEnemyStatusUnitV42[];
  readonly antiAffixGambit?: AntiAffixGambitConfigV42;
}): StepEnemyStatusFrameResultV42 {
  const nextFrame = params.state.frame + 1;
  // Phase 1: Cleanse (g_anti_affix) runs BEFORE same-frame DoT ticks; live enemy auras stay active.
  const cleanse = tryTriggerAntiAffixWardV42(params.state, params.heroHp, params.heroMaxHp, params.aliveEnemies, params.antiAffixGambit);
  const s1 = cleanse.state;
  const mods = computeHeroStatusModifiersV42(s1, params.heroDefense, params.aliveEnemies);

  // Phase 2: DoT ticks in canonical order (poison -> bleed -> burn).
  let heroHp = Math.max(0, params.heroHp);
  const dotTicks: DotTickEventV42[] = [];
  const nextDots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V42) {
    const entry = s1.dots[kind];
    if (!entry || entry.remainingFrames <= 0) continue;
    const remAfter = entry.remainingFrames - 1;
    let nextTickIn = entry.nextTickInFrames - 1;
    if (nextTickIn <= 0) {
      const element = DOT_ELEMENT_MAP_V42[kind];
      const mitigated = mitigateHeroElementalHitV42(element, entry.rawTickDamage, entry.attackerLevel, params.heroDefense, mods);
      heroHp = Math.max(0, heroHp - mitigated);
      dotTicks.push(Object.freeze({ frame: nextFrame, kind, element, rawDamage: entry.rawTickDamage, mitigatedDamage: mitigated }));
      nextTickIn = STATUS_CONSTANTS_V42.dotTickIntervalFrames;
    }
    if (remAfter > 0) nextDots[kind] = Object.freeze({ ...entry, remainingFrames: remAfter, nextTickInFrames: nextTickIn });
  }

  // Phase 3: Decay curses, ward/cooldown, and per-enemy thorns ICDs.
  const nextThorns: Record<string, number> = {};
  for (const [eid, rem] of Object.entries(s1.electricThornsIcdByEnemyId)) {
    if (rem > 1) nextThorns[eid] = rem - 1;
  }
  const nextState = Object.freeze({
    frame: nextFrame,
    curses: Object.freeze({
      amplify: Math.max(0, s1.curses.amplify - 1),
      decrepify: Math.max(0, s1.curses.decrepify - 1),
      lower_resist: Math.max(0, s1.curses.lower_resist - 1),
      blood_mana: Math.max(0, s1.curses.blood_mana - 1),
    }),
    dots: Object.freeze(nextDots),
    arcaneWardTicks: Math.max(0, s1.arcaneWardTicks - 1),
    wardCooldownTicks: Math.max(0, s1.wardCooldownTicks - 1),
    electricThornsIcdByEnemyId: Object.freeze(nextThorns),
  });
  return { state: nextState, heroHp, cleansedCurses: cleanse.cleansedCurses, wardActivated: cleanse.wardActivated, dotTicks: Object.freeze(dotTicks), modifiersUsedForDots: mods };
}

export function clearStatusStateOnWaveChangeV42(
  state: EnemyStatusRuntimeStateV42,
  options: { readonly preserveHeroWard?: boolean } = {},
): EnemyStatusRuntimeStateV42 {
  return Object.freeze({
    frame: state.frame,
    curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    dots: Object.freeze({}),
    arcaneWardTicks: options.preserveHeroWard ? state.arcaneWardTicks : 0,
    wardCooldownTicks: options.preserveHeroWard ? state.wardCooldownTicks : 0,
    electricThornsIcdByEnemyId: Object.freeze({}),
  });
}

export function serializeEnemyStatusCheckpointV42(state: EnemyStatusRuntimeStateV42): EnemyStatusCheckpointV42 {
  const dots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V42) {
    const d = state.dots[kind];
    if (d && d.remainingFrames > 0) dots[kind] = { ...d };
  }
  return {
    schema: 'enemy_status_v42',
    frame: state.frame,
    curses: { ...state.curses },
    dots,
    arcaneWardTicks: state.arcaneWardTicks,
    wardCooldownTicks: state.wardCooldownTicks,
    electricThornsIcdByEnemyId: { ...state.electricThornsIcdByEnemyId },
  };
}

export function deserializeEnemyStatusCheckpointV42(raw: unknown): EnemyStatusRuntimeStateV42 {
  if (!raw || typeof raw !== 'object') return createEnemyStatusRuntimeStateV42(0);
  const src = raw as Partial<EnemyStatusCheckpointV42>;
  const dots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V42) {
    const d = src.dots?.[kind];
    if (!d || typeof d !== 'object') continue;
    const rem = Math.max(0, Math.floor(Number(d.remainingFrames ?? 0)));
    if (rem <= 0) continue;
    dots[kind] = Object.freeze({
      kind,
      remainingFrames: rem,
      nextTickInFrames: Math.max(1, Math.floor(Number(d.nextTickInFrames ?? STATUS_CONSTANTS_V42.dotTickIntervalFrames))),
      rawTickDamage: Math.max(0, Number(d.rawTickDamage ?? 0)),
      attackerLevel: Math.max(1, Math.floor(Number(d.attackerLevel ?? 1))),
      sourceEnemyId: String(d.sourceEnemyId ?? ''),
    });
  }
  const thorns: Record<string, number> = {};
  for (const [eid, val] of Object.entries(src.electricThornsIcdByEnemyId ?? {})) {
    const n = Math.max(0, Math.floor(Number(val ?? 0)));
    if (n > 0) thorns[eid] = n;
  }
  return Object.freeze({
    frame: Math.max(0, Math.floor(Number(src.frame ?? 0))),
    curses: Object.freeze({
      amplify: Math.max(0, Math.floor(Number(src.curses?.amplify ?? 0))),
      decrepify: Math.max(0, Math.floor(Number(src.curses?.decrepify ?? 0))),
      lower_resist: Math.max(0, Math.floor(Number(src.curses?.lower_resist ?? 0))),
      blood_mana: Math.max(0, Math.floor(Number(src.curses?.blood_mana ?? 0))),
    }),
    dots: Object.freeze(dots),
    arcaneWardTicks: Math.max(0, Math.floor(Number(src.arcaneWardTicks ?? 0))),
    wardCooldownTicks: Math.max(0, Math.floor(Number(src.wardCooldownTicks ?? 0))),
    electricThornsIcdByEnemyId: Object.freeze(thorns),
  });
}
