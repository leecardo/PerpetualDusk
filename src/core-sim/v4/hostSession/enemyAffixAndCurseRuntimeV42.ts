/**
 * PerpetualDusk V4.2 / V4.6 · Deterministic Enemy Curse, Stacked/Single DoT, Aura,
 * Electric Thorns, Mana Burn & Anti-Affix Cleanse Runtime (Pure Zero-DOM).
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
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type LiveEnemyStatusUnitV42,
  type StackedDotEntryV46,
  type StepEnemyStatusFrameResultV42,
  type TeleportBlinkEnemyStateV46,
} from './monsterEcologyAndResistV42.js';
import {
  cleanseUniversalMostDangerousDotsV46,
  countActiveDotsByKindV46,
  DOT_ORDER_V46,
  mountStackedDotEntryV46,
  projectSummaryDotsFromStacksV46,
  resolveEffectiveDotMitigationV46,
  stepStackedHeroAndMercDotsV46,
  THREAT_CONSTANTS_V46,
} from './enemyStackedDotsAndAffixesV46.js';

export * from './monsterEcologyAndResistV42.js';
export * from './enemyStackedDotsAndAffixesV46.js';
export * from './enemyEliteAffixesV46.js';
import { decayEnemyStatusTimersV46, resolveEnemyManaBurnOnHitV42 } from './enemyStatusCheckpointV42.js';
export * from './enemyStatusCheckpointV42.js';

const CURSE_ORDER_V42: readonly CurseKindV42[] = ['amplify', 'decrepify', 'lower_resist', 'blood_mana'];
const DOT_ELEMENT_MAP_V42: Readonly<Record<DotKindV42, ElementV4>> = Object.freeze({
  poison: 'poison', bleed: 'phys', burn: 'fire', frostbite: 'cold',
});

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

export function getHeroCurseLowerResistStripV42(state: EnemyStatusRuntimeStateV42, curseResistPct = 0): number {
  if (state.curses.lower_resist <= 0) return 0;
  const red = clampNumV42(curseResistPct, 0, THREAT_CONSTANTS_V46.curseResistCap);
  return Math.round(STATUS_CONSTANTS_V42.lowerResistStrip * (1 - red));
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
  const curseResist = clampNumV42(defense.curseResistPct ?? 0, 0, THREAT_CONSTANTS_V46.curseResistCap);
  const lrStrip = getHeroCurseLowerResistStripV42(state, curseResist);
  const convStrip = auras.convictionStrip;
  const caps = defense.maxResCaps ?? ([75, 75, 75, 75, 75, 75] as Vec6);
  const effRes = V4_ELEMENTS.map((_, idx) => {
    const uncapped = (defense.uncappedResistances[idx] ?? 0) + (idx === 0 ? 0 : wardRes);
    const conv = idx >= 1 && idx <= 3 ? convStrip : 0;
    const lr = idx >= 1 ? lrStrip : 0;
    const maxCap = idx === 0 ? clampNumV42(caps[0] ?? 50, -100, 50) : clampNumV42(caps[idx] ?? 75, -100, 95);
    return clampNumV42(uncapped - conv - lr, STATUS_CONSTANTS_V42.heroResFloor, maxCap);
  });
  const curseVuln = ((state.curses.amplify > 0 ? STATUS_CONSTANTS_V42.amplifyPhysVuln : 0) +
    (state.curses.decrepify > 0 ? STATUS_CONSTANTS_V42.decrepifyPhysVuln : 0)) * (1 - curseResist);
  const physVulnerability = (defense.basePhysVuln ?? 0) + Math.min(STATUS_CONSTANTS_V42.maxCursePhysVuln, curseVuln);
  const resVec = Object.freeze([effRes[0], effRes[1], effRes[2], effRes[3], effRes[4], effRes[5]]) as Vec6;

  if (!state.stackedModeV46) {
    return Object.freeze({
      effectiveResistances: resVec, physDr: clampNumV42((defense.physDr ?? 0) + wardDr, 0, 0.5), physVulnerability,
      actionFrameMult: state.curses.decrepify > 0 ? STATUS_CONSTANTS_V42.decrepifyActionFrameMult : 1.0,
      healEfficiencyMult: state.dots.poison && state.dots.poison.remainingFrames > 0 ? 1 - STATUS_CONSTANTS_V42.poisonHealPenalty : 1.0,
      bloodManaActive: state.curses.blood_mana > 0, convictionStrip: convStrip, lowerResistStrip: lrStrip, arcaneWardActive: wardActive,
    });
  }
  const counts = countActiveDotsByKindV46(state.dotStacksV46);
  const poisonPen = Math.min(0.35, counts.poison * THREAT_CONSTANTS_V46.poisonHealPenaltyPerStack);
  const potPenMult = clampNumV42(defense.potionPoisonPenaltyMult ?? 1, 0, 1);
  const burnMelt = Math.min(0.35, counts.burn * THREAT_CONSTANTS_V46.burnArmorMeltPerStack) * clampNumV42(defense.burnArmorMeltMult ?? 1, 0, 1);
  const decrepSlow = state.curses.decrepify > 0 ? 0.20 : 0;
  const frostSlow = defense.chillImmune ? 0 : counts.frostbite * THREAT_CONSTANTS_V46.frostbiteSlowPerStack * (1 - clampNumV42(defense.frostbiteSlowRedPct ?? 0, 0, 1));
  const frostManaPen = counts.frostbite * THREAT_CONSTANTS_V46.frostbiteManaPenaltyPerStack * (1 - clampNumV42(defense.frostbiteManaRedPct ?? 0, 0, 1));
  return Object.freeze({
    effectiveResistances: resVec, physDr: clampNumV42((defense.physDr ?? 0) + wardDr, 0, 0.5), physVulnerability,
    actionFrameMult: 1 + Math.min(THREAT_CONSTANTS_V46.combinedActionSlowCap, decrepSlow + frostSlow),
    healEfficiencyMult: Math.max(0, 1 - poisonPen), potionHealEfficiencyMult: Math.max(0, 1 - poisonPen * potPenMult),
    bloodManaActive: state.curses.blood_mana > 0, convictionStrip: convStrip, lowerResistStrip: lrStrip, arcaneWardActive: wardActive,
    effectiveArmor: Math.max(0, Math.round((defense.armor ?? 0) * Math.max(0, 1 - burnMelt))),
    manaRegenMult: Math.max(0, 1 - frostManaPen), effectiveDotMitigation: resolveEffectiveDotMitigationV46(defense), activeDotCounts: counts,
  });
}

export function applyCurseToHeroV42(
  state: EnemyStatusRuntimeStateV42,
  kind: CurseKindV42,
  durationFrames: number = STATUS_CONSTANTS_V42.curseDurationFrames,
  curseResistPct = 0,
): EnemyStatusRuntimeStateV42 {
  const dur = Math.max(1, Math.floor(durationFrames * (1 - clampNumV42(curseResistPct, 0, THREAT_CONSTANTS_V46.curseResistCap))));
  return Object.freeze({ ...state, curses: Object.freeze({ ...state.curses, [kind]: Math.max(state.curses[kind], dur) }) });
}

export function applyDotToHeroV42(
  state: EnemyStatusRuntimeStateV42,
  params: {
    readonly kind: DotKindV42; readonly enemyAtkDmg: number; readonly attackerLevel?: number; readonly sourceEnemyId: string;
    readonly sourceName?: string; readonly durationFrames?: number; readonly durationScale?: number;
    readonly rawTickDamageOverride?: number; readonly heroDefense?: HeroStatusDefenseInputV42;
  },
): EnemyStatusRuntimeStateV42 {
  if (state.stackedModeV46) {
    const out = mountStackedDotEntryV46({
      stacks: state.dotStacksV46 ?? [], nextMountSeq: state.nextMountSeqV46 ?? 1, kind: params.kind,
      enemyAtkDmg: params.enemyAtkDmg, attackerLevel: params.attackerLevel, sourceEnemyId: params.sourceEnemyId,
      sourceName: params.sourceName, durationFramesOverride: params.durationFrames, durationScale: params.durationScale,
      rawTickDamageOverride: params.rawTickDamageOverride, defense: params.heroDefense,
    });
    return Object.freeze({ ...state, nextMountSeqV46: out.nextMountSeq, dotStacksV46: out.stacks, dots: projectSummaryDotsFromStacksV46(out.stacks) });
  }
  const dur = Math.max(1, Math.floor(params.durationFrames ?? STATUS_CONSTANTS_V42.dotDurationFrames));
  const rawTickDamage = Math.max(0, params.rawTickDamageOverride ?? params.enemyAtkDmg * STATUS_CONSTANTS_V42.dotDamageCoeff);
  const ex = state.dots[params.kind];
  const nextEntry: ActiveDotStateV42 = ex && ex.remainingFrames > 0
    ? Object.freeze({ kind: params.kind, remainingFrames: Math.max(ex.remainingFrames, dur), nextTickInFrames: ex.nextTickInFrames,
        rawTickDamage: Math.max(ex.rawTickDamage, rawTickDamage), attackerLevel: Math.max(ex.attackerLevel, params.attackerLevel ?? 1), sourceEnemyId: params.sourceEnemyId })
    : Object.freeze({ kind: params.kind, remainingFrames: dur, nextTickInFrames: STATUS_CONSTANTS_V42.dotTickIntervalFrames,
        rawTickDamage, attackerLevel: Math.max(1, params.attackerLevel ?? 1), sourceEnemyId: params.sourceEnemyId });
  return Object.freeze({ ...state, dots: Object.freeze({ ...state.dots, [params.kind]: nextEntry }) });
}

export function applyDotToMercV46(
  state: EnemyStatusRuntimeStateV42,
  params: { readonly kind: DotKindV42; readonly enemyAtkDmg: number; readonly attackerLevel?: number; readonly sourceEnemyId: string; readonly sourceName?: string; readonly durationScale?: number },
): EnemyStatusRuntimeStateV42 {
  if (!state.stackedModeV46) return state;
  const out = mountStackedDotEntryV46({
    stacks: state.mercDotStacksV46 ?? [], nextMountSeq: state.nextMountSeqV46 ?? 1, kind: params.kind,
    enemyAtkDmg: params.enemyAtkDmg, attackerLevel: params.attackerLevel, sourceEnemyId: params.sourceEnemyId,
    sourceName: params.sourceName, durationScale: params.durationScale,
  });
  return Object.freeze({ ...state, nextMountSeqV46: out.nextMountSeq, mercDotStacksV46: out.stacks });
}



function mitigateHeroElementalHitV42(element: ElementV4, rawDamage: number, attackerLevel: number, defense: HeroStatusDefenseInputV42, mods: HeroStatusModifiersV42): number {
  if (rawDamage <= 0) return 0;
  const preMit = [0, 0, 0, 0, 0, 0];
  preMit[ELEMENT_INDEX_V4[element]] = rawDamage;
  const caps = defense.maxResCaps ?? ([75, 75, 75, 75, 75, 75] as Vec6);
  const clampedCaps = V4_ELEMENTS.map((_, i) => clampNumV42(caps[i] ?? 75, -100, i === 0 ? 50 : 95)) as unknown as Vec6;
  return resolveResistancesAndArmorV4({
    attackerLevel: Math.max(1, attackerLevel), preMitByElement: preMit as unknown as Vec6,
    target: {
      isMonster: false, resistances: mods.effectiveResistances, playerMaxResCaps: clampedCaps,
      armor: mods.effectiveArmor ?? defense.armor ?? 0, physDr: mods.physDr, genericDr: defense.genericDr ?? 0,
      vulnerabilityByElement: [mods.physVulnerability, 0, 0, 0, 0, 0], currentLife: 0, currentShield: 0, currentMana: 0,
    },
  }).totalMitigatedDamage;
}

export function resolveElectricThornsOnHeroMeleeHitV42(params: {
  readonly state: EnemyStatusRuntimeStateV42; readonly isMeleeHit: boolean; readonly heroHp: number;
  readonly heroDefense: HeroStatusDefenseInputV42; readonly enemy: LiveEnemyStatusUnitV42; readonly aliveEnemies?: readonly LiveEnemyStatusUnitV42[];
}) {
  const { state, isMeleeHit, heroHp, heroDefense, enemy } = params;
  if (!isMeleeHit) return { state, triggered: false, reason: 'not_melee' as const, damage: 0, nextHeroHp: heroHp };
  if (!enemy.electricThorns) return { state, triggered: false, reason: 'no_thorns' as const, damage: 0, nextHeroHp: heroHp };
  if (enemy.hp <= 0) return { state, triggered: false, reason: 'enemy_dead' as const, damage: 0, nextHeroHp: heroHp };
  if ((state.electricThornsIcdByEnemyId[enemy.id] ?? 0) > 0) return { state, triggered: false, reason: 'icd' as const, damage: 0, nextHeroHp: heroHp };
  const mods = computeHeroStatusModifiersV42(state, heroDefense, params.aliveEnemies ?? [enemy]);
  const damage = mitigateHeroElementalHitV42('light', Math.max(0, enemy.atkDmg * STATUS_CONSTANTS_V42.electricThornsCoeff), enemy.lvl ?? 1, heroDefense, mods);
  const nextState = Object.freeze({
    ...state, electricThornsIcdByEnemyId: Object.freeze({ ...state.electricThornsIcdByEnemyId, [enemy.id]: STATUS_CONSTANTS_V42.electricThornsIcdFrames }),
  });
  return { state: nextState, triggered: true, reason: 'ok' as const, damage, nextHeroHp: Math.max(0, heroHp - damage) };
}

function applyLegacyHitStatusesV42(s: EnemyStatusRuntimeStateV42, rng: RngFourStreamsStateV4, e: LiveEnemyStatusUnitV42, mult: number, durS: number, cRes: number) {
  const appliedCurses: CurseKindV42[] = [], appliedDots: DotKindV42[] = [], cDur = STATUS_CONSTANTS_V42.curseDurationFrames * durS;
  if (e.cursePool?.length && (e.curseChance ?? 0) > 0) {
    const r = rollChanceV4(rng, 'combatHitAndCrit', (e.curseChance ?? 0) * mult); rng = r.streams;
    if (r.hit) {
      let ch = e.cursePool[0];
      if (e.cursePool.length > 1) { const p = drawUint32V4(rng, 'combatHitAndCrit'); rng = p.streams; ch = e.cursePool[p.value % e.cursePool.length]; }
      s = applyCurseToHeroV42(s, ch, cDur, cRes); appliedCurses.push(ch);
    }
  }
  if (e.affixIds?.includes('cursed')) {
    const r = rollChanceV4(rng, 'combatHitAndCrit', (ENEMY_AFFIX_DEFS_V42.cursed.ampChance ?? 0.5) * mult); rng = r.streams;
    if (r.hit) { s = applyCurseToHeroV42(s, 'amplify', cDur, cRes); appliedCurses.push('amplify'); }
  }
  if (e.dotKind && (e.dotChance ?? 0) > 0) {
    const r = rollChanceV4(rng, 'combatHitAndCrit', (e.dotChance ?? 0) * mult); rng = r.streams;
    if (r.hit) {
      s = applyDotToHeroV42(s, { kind: e.dotKind, enemyAtkDmg: e.atkDmg, attackerLevel: e.lvl, sourceEnemyId: e.id }); appliedDots.push(e.dotKind);
      if (e.altDotKind) { s = applyDotToHeroV42(s, { kind: e.altDotKind, enemyAtkDmg: e.atkDmg, attackerLevel: e.lvl, sourceEnemyId: e.id }); appliedDots.push(e.altDotKind); }
    }
  }
  if (e.affixIds?.includes('poison_enchanted')) {
    const r = rollChanceV4(rng, 'combatHitAndCrit', (ENEMY_AFFIX_DEFS_V42.poison_enchanted.dotChance ?? 0.55) * mult); rng = r.streams;
    if (r.hit) { s = applyDotToHeroV42(s, { kind: 'poison', enemyAtkDmg: e.atkDmg, attackerLevel: e.lvl, sourceEnemyId: e.id }); appliedDots.push('poison'); }
  }
  return { state: s, streams: rng, appliedCurses, appliedDots };
}

export function applyEnemyHitEffectsV42(params: {
  readonly state: EnemyStatusRuntimeStateV42; readonly streams: RngFourStreamsStateV4; readonly enemy: LiveEnemyStatusUnitV42;
  readonly currentMana: number; readonly manaTacticalFloor: number; readonly pathCoeff?: number; readonly defenseCoeff?: number;
  readonly extraGrazeMult?: number; readonly durationScale?: number; readonly heroDefense?: HeroStatusDefenseInputV42; readonly isGrazeOrSplash?: boolean;
}) {
  let { state, streams } = params;
  const { enemy } = params;
  const mountMult = clampNumV42((params.pathCoeff ?? 1) * (params.defenseCoeff ?? 1) * (params.extraGrazeMult ?? 1), 0, 1);
  const durScale = params.durationScale ?? 1;
  const curseRes = params.heroDefense?.curseResistPct ?? 0;
  const burn = params.isGrazeOrSplash ? { manaBurned: 0, nextMana: params.currentMana } : resolveEnemyManaBurnOnHitV42(params.currentMana, params.manaTacticalFloor, enemy);

  if (!state.stackedModeV46) {
    const leg = applyLegacyHitStatusesV42(state, streams, enemy, mountMult, durScale, curseRes);
    return { ...leg, manaBurned: burn.manaBurned, nextMana: burn.nextMana };
  }
  const appliedCurses: CurseKindV42[] = [];
  const appliedDots: DotKindV42[] = [];
  const checkedCurses = new Set<CurseKindV42>();
  if (enemy.cursePool?.length && (enemy.curseChance ?? 0) > 0 && mountMult > 0) {
    const r = rollChanceV4(streams, 'combatHitAndCrit', clampNumV42((enemy.curseChance ?? 0) * mountMult, 0, 1));
    streams = r.streams;
    let chosen = enemy.cursePool[0];
    if (r.hit && enemy.cursePool.length > 1) {
      const pick = drawUint32V4(streams, 'combatHitAndCrit');
      streams = pick.streams;
      chosen = enemy.cursePool[pick.value % enemy.cursePool.length];
    }
    checkedCurses.add(chosen);
    if (r.hit) { state = applyCurseToHeroV42(state, chosen, STATUS_CONSTANTS_V42.curseDurationFrames * durScale, curseRes); appliedCurses.push(chosen); }
  }
  if (enemy.affixIds?.includes('cursed') && !checkedCurses.has('amplify') && mountMult > 0) {
    const r = rollChanceV4(streams, 'combatHitAndCrit', clampNumV42((ENEMY_AFFIX_DEFS_V42.cursed.ampChance ?? 0.5) * mountMult, 0, 1));
    streams = r.streams;
    if (r.hit) { state = applyCurseToHeroV42(state, 'amplify', STATUS_CONSTANTS_V42.curseDurationFrames * durScale, curseRes); appliedCurses.push('amplify'); }
  }
  const dotCh = new Map<DotKindV42, number>();
  const reg = (k: DotKindV42 | undefined, c: number) => { if (k && c > 0) dotCh.set(k, Math.max(dotCh.get(k) ?? 0, c)); };
  if (enemy.dotKind && (enemy.dotChance ?? 0) > 0) { reg(enemy.dotKind, enemy.dotChance ?? 0); reg(enemy.altDotKind, enemy.dotChance ?? 0); }
  if (enemy.affixIds?.includes('poison_enchanted')) reg('poison', ENEMY_AFFIX_DEFS_V42.poison_enchanted.dotChance ?? 0.55);
  if (enemy.affixIds?.includes('fire_enchanted')) reg('burn', 1.0);
  if (enemy.affixIds?.includes('cold_enchanted')) reg('frostbite', 1.0);
  for (const kind of DOT_ORDER_V46) {
    const baseCh = dotCh.get(kind) ?? 0;
    if (baseCh <= 0 || mountMult <= 0) continue;
    const r = rollChanceV4(streams, 'combatHitAndCrit', clampNumV42(baseCh * mountMult, 0, 1));
    streams = r.streams;
    if (r.hit) {
      state = applyDotToHeroV42(state, { kind, enemyAtkDmg: enemy.atkDmg, attackerLevel: enemy.lvl, sourceEnemyId: enemy.id, sourceName: enemy.name, durationScale: durScale, heroDefense: params.heroDefense });
      appliedDots.push(kind);
    }
  }
  return { state, streams, appliedCurses, appliedDots, manaBurned: burn.manaBurned, nextMana: burn.nextMana };
}

function tryTriggerAntiAffixWardV42(
  state: EnemyStatusRuntimeStateV42, heroHp: number, heroMaxHp: number, aliveEnemies: readonly LiveEnemyStatusUnitV42[], gambit?: AntiAffixGambitConfigV42,
) {
  const noop = { state, cleansedCurses: Object.freeze([] as CurseKindV42[]), cleansedDotStack: null as StackedDotEntryV46 | null, wardActivated: false };
  if (!gambit?.enabled || heroHp <= 0 || heroMaxHp <= 0 || state.arcaneWardTicks > 0 || state.wardCooldownTicks > 0) return noop;
  if (heroHp * 100 >= heroMaxHp * clampNumV42(gambit.thresholdPct, 1, 99)) return noop;
  const activeCurses = CURSE_ORDER_V42.filter((k) => state.curses[k] > 0);
  const has3Stacks = state.stackedModeV46 && Object.values(countActiveDotsByKindV46(state.dotStacksV46)).some((c) => c >= 3);
  if (!activeCurses.length && !has3Stacks && !getActiveEnemyAurasV42(aliveEnemies).hasHazardousAuraOrBoss) return noop;

  let nextStacks = state.dotStacksV46;
  let nextSummary = state.dots;
  let cleansedDotStack: StackedDotEntryV46 | null = null;
  if (state.stackedModeV46 && (state.dotStacksV46?.length ?? 0) > 0) {
    const cl = cleanseUniversalMostDangerousDotsV46(state.dotStacksV46 ?? [], 1);
    nextStacks = cl.stacks; cleansedDotStack = cl.removed[0] ?? null; nextSummary = projectSummaryDotsFromStacksV46(nextStacks);
  }
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    ...state, curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }), dots: nextSummary,
    ...(state.stackedModeV46 ? { dotStacksV46: nextStacks } : {}),
    arcaneWardTicks: STATUS_CONSTANTS_V42.arcaneWardDurationFrames,
    wardCooldownTicks: Math.max(0, Math.floor(gambit.wardCooldownFrames ?? STATUS_CONSTANTS_V42.wardCooldownFrames)),
  });
  return { state: nextState, cleansedCurses: Object.freeze(activeCurses), cleansedDotStack, wardActivated: true };
}



export function stepEnemyStatusFrameV42(params: {
  readonly state: EnemyStatusRuntimeStateV42; readonly heroHp: number; readonly heroMaxHp: number;
  readonly heroShield?: number; readonly heroMana?: number; readonly mercHp?: number; readonly mercPhysDr?: number;
  readonly mercResistances?: Vec6; readonly isHeroAttacking?: boolean; readonly heroDefense: HeroStatusDefenseInputV42;
  readonly aliveEnemies: readonly LiveEnemyStatusUnitV42[]; readonly antiAffixGambit?: AntiAffixGambitConfigV42;
}): StepEnemyStatusFrameResultV42 {
  const nextFrame = params.state.frame + 1;
  const cleanse = tryTriggerAntiAffixWardV42(params.state, params.heroHp, params.heroMaxHp, params.aliveEnemies, params.antiAffixGambit);
  const s1 = cleanse.state;
  const mods = computeHeroStatusModifiersV42(s1, params.heroDefense, params.aliveEnemies);
  const timers = decayEnemyStatusTimersV46(s1);

  if (s1.stackedModeV46) {
    const stp = stepStackedHeroAndMercDotsV46({
      frame: nextFrame, heroStacks: s1.dotStacksV46 ?? [], mercStacks: s1.mercDotStacksV46 ?? [],
      heroHp: params.heroHp, heroShield: params.heroShield ?? 0, heroMana: params.heroMana ?? 0,
      mercHp: params.mercHp ?? 0, mercPhysDr: params.mercPhysDr, mercResistances: params.mercResistances,
      isHeroAttacking: params.isHeroAttacking, heroDefense: params.heroDefense, mods,
    });
    const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
      ...s1, frame: nextFrame, curses: timers.curses, dots: projectSummaryDotsFromStacksV46(stp.nextHeroStacks),
      dotStacksV46: stp.nextHeroStacks, mercDotStacksV46: stp.nextMercStacks,
      arcaneWardTicks: timers.arcaneWardTicks, wardCooldownTicks: timers.wardCooldownTicks,
      electricThornsIcdByEnemyId: timers.nextThorns, leBoltIcdByEnemyIdV46: timers.nextLe,
      ...(timers.nextTp ? { teleportStateByEnemyIdV46: timers.nextTp } : {}),
    });
    return {
      state: nextState, heroHp: stp.heroHp, heroShield: stp.heroShield, heroMana: stp.heroMana, mercHp: stp.mercHp,
      cleansedCurses: cleanse.cleansedCurses, cleansedDotStack: cleanse.cleansedDotStack,
      wardActivated: cleanse.wardActivated, dotTicks: stp.dotTicks, lethalAttributionV46: stp.lethalAttribution, modifiersUsedForDots: mods,
    };
  }

  let heroHp = Math.max(0, params.heroHp);
  const dotTicks: DotTickEventV42[] = [];
  const nextDots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V46) {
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
  const nextState: EnemyStatusRuntimeStateV42 = Object.freeze({
    frame: nextFrame, curses: timers.curses, dots: Object.freeze(nextDots),
    arcaneWardTicks: timers.arcaneWardTicks, wardCooldownTicks: timers.wardCooldownTicks, electricThornsIcdByEnemyId: timers.nextThorns,
  });
  return { state: nextState, heroHp, cleansedCurses: cleanse.cleansedCurses, wardActivated: cleanse.wardActivated, dotTicks: Object.freeze(dotTicks), modifiersUsedForDots: mods };
}
