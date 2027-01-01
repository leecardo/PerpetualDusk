/**
 * PerpetualDusk V4.6 (M03) · Shared Pure Helpers for 2C Hex Brands, 5C Aura Overcap, Benediction &
 * Unified Multi-Source Mana Reservation Ledger, 6C Fade Conversion, and DoT/Curse Cleanse Operations.
 * Kept strictly <= 400 lines under `masteries/` to satisfy the <= 400-line hygiene rule.
 */

import type { PrimarySlotIdV4, Vec6 } from '../contracts/index.js';
import {
  cleanseStackedDotsByKindV46,
  cleanseUniversalMostDangerousDotsV46,
  countActiveDotsByKindV46,
  DOT_ORDER_V46,
  projectSummaryDotsFromStacksV46,
} from '../hostSession/enemyStackedDotsAndAffixesV46.js';
import type {
  CurseKindV42,
  DotKindV42,
  EnemyStatusRuntimeStateV42,
  StackedDotEntryV46,
} from '../hostSession/monsterEcologyAndResistV42.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type {
  HexBrandInstanceV46,
  HexBrandKindV46,
  SimBattleWorldV4,
  SimEnemyEntityV4,
} from '../runtime/battleWorld.js';
import { V4_STATIC_REGISTRY_BUNDLE } from './registry.js';
import { INHERITED_T_REPLACEMENT_METAS_V44 } from './secondaryAndKeystone/resonanceProfilesV44.js';

export const HEX_BRAND_PRIORITY_V46: readonly HexBrandKindV46[] = Object.freeze(['breach', 'weaken', 'agony']);
export const CURSE_CLEANSE_PRIORITY_V46: readonly CurseKindV42[] = Object.freeze(['lower_resist', 'amplify', 'decrepify', 'blood_mana']);

function brandRank(kind: HexBrandKindV46): number {
  return kind === 'breach' ? 0 : kind === 'weaken' ? 1 : 2;
}

export function isEnemyInsideAbyssalDominionV46(w: SimBattleWorldV4, enemy: SimEnemyEntityV4): boolean {
  for (const obj of w.persistentObjects) {
    if (obj.maxCountGroup !== '2c_abyssal_dominion' || obj.terminationReason !== null || w.frame >= obj.endFrame) continue;
    if (Math.hypot(enemy.x - obj.pos.x, enemy.y - obj.pos.y) <= obj.radius) return true;
  }
  return false;
}

export function resolveEnemyHexBrandCapV46(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, enemy: SimEnemyEntityV4): 1 | 2 | 3 {
  if (!pools.slotUnlocked.U || !isEnemyInsideAbyssalDominionV46(w, enemy)) return 1;
  const uLv = pools.effectiveSlotLevels.U;
  if (uLv <= 0) return 1;
  return pools.activeBranch === 'L' || uLv >= 12 ? 3 : 2;
}

export function trimEnemyHexBrandsToCapV46(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, cap: number): HexBrandInstanceV46[] {
  const raw = enemy.hexBrandsV46;
  if (!raw || raw.length === 0) return [];
  const kept = raw.filter((b) => b.endFrame > w.frame).sort((a, b) => brandRank(a.kind) - brandRank(b.kind)).slice(0, Math.max(1, cap));
  enemy.hexBrandsV46 = kept;
  return kept;
}

export function resolveEnemyHexSummaryV46(frame: number, enemy: SimEnemyEntityV4): {
  readonly count: number; readonly chargeSum: number; readonly stripRes: number;
  readonly atkRed: number; readonly dotVuln: number; readonly elemEnchantMult: number;
} {
  const brands = enemy.hexBrandsV46;
  const autoActive = (enemy.autoHexInhEndFrame ?? 0) > frame;
  const autoStrip = autoActive ? (enemy.autoHexInhStripPct ?? 0) : 0;
  const autoAtkRed = autoActive ? (enemy.autoHexInhAtkRed ?? 0) : 0;
  if (!brands || brands.length === 0) {
    return { count: 0, chargeSum: 0, stripRes: autoStrip, atkRed: autoAtkRed, dotVuln: 0, elemEnchantMult: 1 };
  }
  let count = 0; let chargeSum = 0; let stripRes = autoStrip; let atkRed = autoAtkRed; let dotVuln = 0; let elemEnchantMult = 1;
  for (const b of brands) {
    if (b.endFrame <= frame) continue;
    count += 1;
    chargeSum += Math.max(0, Math.min(1, b.charge));
    if (b.stripRes > stripRes) stripRes = b.stripRes;
    if (b.atkRed > atkRed) atkRed = b.atkRed;
    if (b.dotVuln > dotVuln) dotVuln = b.dotVuln;
    if (b.elemEnchantMult < elemEnchantMult) elemEnchantMult = b.elemEnchantMult;
  }
  return { count, chargeSum, stripRes, atkRed, dotVuln, elemEnchantMult };
}

export function resolveAbyssalDominionFasterTickRatioV46(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, enemy: SimEnemyEntityV4): number {
  if (w.build.primaryMasteryId !== '2C' || !pools.slotUnlocked.U) return 0;
  if (!isEnemyInsideAbyssalDominionV46(w, enemy)) return 0;
  const uLv = pools.effectiveSlotLevels.U;
  return uLv > 0 ? Math.min(0.32, 0.12 + 0.006 * uLv) : 0;
}

export function stripOneHeroCurseByPriorityV46(state: EnemyStatusRuntimeStateV42 | undefined): {
  readonly nextState: EnemyStatusRuntimeStateV42 | undefined; readonly strippedCount: number; readonly strippedKind: CurseKindV42 | null;
} {
  if (!state) return { nextState: state, strippedCount: 0, strippedKind: null };
  for (const ck of CURSE_CLEANSE_PRIORITY_V46) {
    if ((state.curses[ck] ?? 0) > 0) {
      return { nextState: Object.freeze({ ...state, curses: Object.freeze({ ...state.curses, [ck]: 0 }) }), strippedCount: 1, strippedKind: ck };
    }
  }
  return { nextState: state, strippedCount: 0, strippedKind: null };
}

export function cleanseHeroAndMercDotsEachKindV46(
  state: EnemyStatusRuntimeStateV42 | undefined,
  perKindCount: number,
  includeLivingMerc: boolean,
  onlyKinds?: readonly DotKindV42[],
): { readonly nextState: EnemyStatusRuntimeStateV42 | undefined; readonly heroRemoved: number; readonly mercRemoved: number } {
  if (!state || perKindCount <= 0) return { nextState: state, heroRemoved: 0, mercRemoved: 0 };
  const kinds = onlyKinds ?? DOT_ORDER_V46;
  if (!state.stackedModeV46) {
    let heroRemoved = 0;
    const nextDots = { ...state.dots };
    for (const k of kinds) {
      if ((nextDots[k]?.remainingFrames ?? 0) > 0) { delete nextDots[k]; heroRemoved += 1; }
    }
    return { nextState: heroRemoved > 0 ? Object.freeze({ ...state, dots: Object.freeze(nextDots) }) : state, heroRemoved, mercRemoved: 0 };
  }
  let heroStacks: readonly StackedDotEntryV46[] = state.dotStacksV46 ?? [];
  let mercStacks: readonly StackedDotEntryV46[] = state.mercDotStacksV46 ?? [];
  let heroRemoved = 0; let mercRemoved = 0;
  for (const k of kinds) {
    const hOut = cleanseStackedDotsByKindV46(heroStacks, k, perKindCount);
    heroStacks = hOut.stacks;
    heroRemoved += hOut.removed.length;
    if (includeLivingMerc) {
      const mOut = cleanseStackedDotsByKindV46(mercStacks, k, perKindCount);
      mercStacks = mOut.stacks;
      mercRemoved += mOut.removed.length;
    }
  }
  if (heroRemoved === 0 && mercRemoved === 0) return { nextState: state, heroRemoved: 0, mercRemoved: 0 };
  return {
    nextState: Object.freeze({ ...state, dots: projectSummaryDotsFromStacksV46(heroStacks), dotStacksV46: heroStacks, mercDotStacksV46: mercStacks }),
    heroRemoved, mercRemoved,
  };
}

export function cleanseHeroMostDangerousDotsV46(
  state: EnemyStatusRuntimeStateV42 | undefined,
  count: number,
): { readonly nextState: EnemyStatusRuntimeStateV42 | undefined; readonly removedCount: number } {
  if (!state || count <= 0) return { nextState: state, removedCount: 0 };
  if (!state.stackedModeV46) {
    const fb = cleanseHeroAndMercDotsEachKindV46(state, 1, false, ['poison']);
    return fb.heroRemoved > 0 ? { nextState: fb.nextState, removedCount: 1 } : { nextState: state, removedCount: 0 };
  }
  const out = cleanseUniversalMostDangerousDotsV46(state.dotStacksV46 ?? [], count);
  if (out.removed.length === 0) return { nextState: state, removedCount: 0 };
  return { nextState: Object.freeze({ ...state, dots: projectSummaryDotsFromStacksV46(out.stacks), dotStacksV46: out.stacks }), removedCount: out.removed.length };
}

export function stepBenedictionDotDecay4FramesV46(
  state: EnemyStatusRuntimeStateV42 | undefined,
  includeLivingMerc: boolean,
): EnemyStatusRuntimeStateV42 | undefined {
  if (!state || !state.stackedModeV46) return state;
  const trimList = (list: readonly StackedDotEntryV46[]) =>
    Object.freeze(
      list.filter((s) => s.remainingFrames > 0)
        .map((s) => (s.remainingFrames > 4 ? Object.freeze({ ...s, remainingFrames: s.remainingFrames - 4 }) : null))
        .filter((x): x is StackedDotEntryV46 => x !== null),
    );
  const nextHero = trimList(state.dotStacksV46 ?? []);
  const nextMerc = includeLivingMerc ? trimList(state.mercDotStacksV46 ?? []) : (state.mercDotStacksV46 ?? []);
  return Object.freeze({ ...state, dots: projectSummaryDotsFromStacksV46(nextHero), dotStacksV46: nextHero, mercDotStacksV46: nextMerc });
}

export function hasHeroCurseOrDotAtLeastV46(
  state: EnemyStatusRuntimeStateV42 | undefined,
  minSameKindStacks: number,
  includeLivingMerc = false,
  onlyKinds?: readonly DotKindV42[],
  checkCurse = true,
): boolean {
  if (!state) return false;
  if (checkCurse && CURSE_CLEANSE_PRIORITY_V46.some((ck) => (state.curses[ck] ?? 0) > 0)) return true;
  const kinds = onlyKinds ?? DOT_ORDER_V46;
  const hCounts = countActiveDotsByKindV46(state.dotStacksV46);
  if (kinds.some((k) => hCounts[k] >= minSameKindStacks)) return true;
  if (includeLivingMerc) {
    const mCounts = countActiveDotsByKindV46(state.mercDotStacksV46);
    if (kinds.some((k) => mCounts[k] >= minSameKindStacks)) return true;
  }
  return false;
}

export function isLivingMercPresentInWorldV46(w: SimBattleWorldV4): boolean {
  return w.companions.some((u) => u.category === 'Mercenary' && u.state === 'ACTIVE' && u.life > 0);
}

export function resolveActiveHolyAuraBonusFlatV46(
  w: Pick<SimBattleWorldV4, 'build' | 'hero'>,
  pools?: EvaluatedSkillPoolsV4,
): number {
  const perAura = Math.max(0, w.hero.v46Stats?.hymnPerAuraFlatLightFire ?? 0);
  if (perAura <= 0) return 0;
  const p = pools ?? evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  let cnt = 0;
  if (w.build.primaryMasteryId === '5C' && p.slotUnlocked.U && w.hero.hymnTrinityActiveV46) {
    cnt += p.effectiveSlotLevels.U >= 8 ? 3 : 2;
  } else if (w.hero.activeAuraId === '5a_aura_concentration' || w.hero.activeAuraId === '5b_aura_bastion_thorns' || w.hero.activeAuraId === 'sec_5a_blessing') {
    cnt += 1;
  }
  if (w.build.secondary.kind === 'dual_class' && p.inheritanceMilestoneTier >= 1) {
    const inh = w.build.secondary.inheritanceChoiceId;
    if (inh === '5c_inh_wrath_aura') cnt += 1;
    else if (inh === '5a_inh_blessing' && w.hero.activeAuraId !== 'sec_5a_blessing') cnt += 1;
  }
  return Math.min(4, cnt) * perAura;
}

export function compute5COvercapHolyMultV46(w: Pick<SimBattleWorldV4, 'hero' | 'frame'>, awakened: boolean): number {
  if (!awakened) return 1.0;
  const overPts = w.hero.v46Stats?.fourElemOvercapPoints;
  if (typeof overPts === 'number') {
    const tempBonus = (w.hero.temp5CMaxResEndFrameV46 ?? 0) > w.frame ? 16 : 0;
    return 1 + Math.min(0.24, 0.002 * Math.max(0, overPts - tempBonus));
  }
  const res = w.hero.effectiveResistances;
  if (!res) return 1.0;
  const caps: Vec6 = w.hero.maxResCaps ?? [50, 75, 75, 75, 75, 75];
  const tempAdd = (w.hero.temp5CMaxResEndFrameV46 ?? 0) > w.frame ? 4 : 0;
  let sum = 0;
  for (let i = 1; i <= 4; i++) {
    const cap = Math.min(95, (caps[i] ?? 75) + tempAdd);
    if (res[i] > cap) sum += res[i] - cap;
  }
  return 1 + Math.min(0.24, 0.002 * sum);
}

export function evaluate6CFadeStateV46(
  w: Pick<SimBattleWorldV4, 'build' | 'frame' | 'hero'>,
  pools: Pick<EvaluatedSkillPoolsV4, 'slotUnlocked' | 'effectiveSlotLevels' | 'awakeningUnlocked'>,
  effDodgeChance: number,
): { readonly active: boolean; readonly fadeDotMit: number; readonly fadePhysDr: number; readonly fadeElemRes: number } {
  if (w.build.primaryMasteryId !== '6C') return { active: false, fadeDotMit: 0, fadePhysDr: 0, fadeElemRes: 0 };
  const clonesActive = Boolean(w.hero.shadowClonesV46 && w.frame < w.hero.shadowClonesV46.endFrame && w.hero.shadowClonesV46.count > 0);
  const active = pools.awakeningUnlocked || clonesActive || (w.hero.fade6CEndFrameV46 ?? 0) > w.frame;
  if (!active) return { active: false, fadeDotMit: 0, fadePhysDr: 0, fadeElemRes: 0 };
  const uLv = pools.slotUnlocked.U ? pools.effectiveSlotLevels.U : 0;
  const eSum = Math.max(0, effDodgeChance) + Math.max(0, w.hero.weaponParryChance ?? 0);
  const fScale = 0.22 + 0.006 * uLv + (w.hero.v46Stats?.fadeConversionAffixPct ?? 0);
  const cap = (pools.awakeningUnlocked ? 0.35 : 0.28) + (w.hero.v46Stats?.fadePhysDrCapBonusPct ?? 0);
  return {
    active: true,
    fadeDotMit: Math.min(cap, eSum * fScale + (pools.awakeningUnlocked ? 0.10 : 0)),
    fadePhysDr: Math.min(0.16, eSum * 0.18),
    fadeElemRes: Math.min(38, Math.round(12 + 0.85 * uLv)),
  };
}

export function recomputeHeroManaReservationV46(
  w: Pick<SimBattleWorldV4, 'build' | 'hero'>,
  resonanceEfficiencyBonus = 0,
): { readonly reservedMana: number; readonly usableMaxMana: number; readonly nominalPrimary5CRatio: number } {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const sources = new Map<string, number>();
  const auraId = w.hero.activeAuraId;
  const is5CUActive = w.build.primaryMasteryId === '5C' && pools.slotUnlocked.U && Boolean(w.hero.hymnTrinityActiveV46);
  const nom5C = pools.activeBranch === 'L' ? 0.55 : 0.35;
  if (is5CUActive) sources.set('5c_trinity_auras', nom5C);
  else if (auraId === '5a_aura_concentration' || auraId === '5b_aura_bastion_thorns') sources.set(auraId, 0.20);
  else if (auraId === 'sec_5a_blessing') sources.set('sec_5a_blessing', 0.15);
  if (w.build.secondary.kind === 'dual_class' && w.build.secondary.inheritanceChoiceId === '5c_inh_wrath_aura' && pools.inheritanceMilestoneTier >= 1) {
    sources.set('5c_inh_wrath_aura', 0.12);
  }
  if (w.build.secondary.kind === 'dual_class' && w.build.secondary.inheritanceChoiceId === '5a_inh_blessing' && pools.inheritanceMilestoneTier >= 1
    && !sources.has('5a_aura_concentration') && !sources.has('5b_aura_bastion_thorns') && !sources.has('5c_trinity_auras')) {
    sources.set('sec_5a_blessing', 0.15);
  }

  let rTotal = 0;
  for (const v of sources.values()) rTotal += v;
  const maxMana = Math.max(0, w.hero.maxMana);
  if (rTotal <= 0 || maxMana <= 0) {
    const m = w.build.primaryMasteryId;
    const keepExternal = maxMana > 0 && !auraId && m !== '5A' && m !== '5B' && m !== '5C';
    const conserved = keepExternal ? Math.max(0, Math.min(maxMana, w.hero.reservedMana ?? 0)) : 0;
    w.hero.reservedMana = conserved;
    w.hero.mana = Math.min(w.hero.mana, Math.max(0, maxMana - conserved));
    return { reservedMana: conserved, usableMaxMana: Math.max(0, maxMana - conserved), nominalPrimary5CRatio: is5CUActive ? nom5C : 0 };
  }
  const is5CR = w.build.primaryMasteryId === '5C' && pools.activeBranch === 'R' && is5CUActive;
  const eff = Math.max(0, Math.min(0.60, (w.hero.manaReservationEfficiency ?? 0) + resonanceEfficiencyBonus + (is5CR ? 0.25 : 0)));
  const usesV46Ledger = is5CUActive || sources.has('5c_inh_wrath_aura') || sources.size > 1;
  if (!usesV46Ledger) {
    const legacyRes = Math.floor(maxMana * rTotal * (1 - eff));
    w.hero.reservedMana = legacyRes;
    w.hero.mana = Math.min(w.hero.mana, Math.max(0, maxMana - legacyRes));
    return { reservedMana: legacyRes, usableMaxMana: Math.max(0, maxMana - legacyRes), nominalPrimary5CRatio: 0 };
  }

  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId);
  const inhId = w.build.secondary.inheritanceChoiceId ?? '';
  const repMeta = INHERITED_T_REPLACEMENT_METAS_V44[inhId];
  const hasRepT = pools.inheritanceMilestoneTier >= 1 && (w.build.activeSlotReplacements ?? []).includes(inhId) && Boolean(repMeta);
  let maxSlotCost = 0;
  if (pm) {
    for (const s of ['P', 'Q', 'T'] as readonly PrimarySlotIdV4[]) {
      if (!pools.slotUnlocked[s]) continue;
      const c = s === 'T' && hasRepT ? repMeta.manaCost
        : s === 'T' && w.build.primaryMasteryId === '1B' && pools.tacticalMilestoneTier >= 5 ? 0 : pm.slots[s].manaCost;
      if (c > maxSlotCost) maxSlotCost = c;
    }
  }
  const floorPct = (w.hero.combatEffects?.manaTacticalFloorPct ?? 0) / 100;
  const floorRate = Math.max(0, Math.min(1, Math.max(0.18, floorPct)));
  const keep = Math.max(Math.ceil(maxMana * floorRate), maxSlotCost);
  const reserved = Math.min(Math.max(0, maxMana - keep), Math.floor(maxMana * rTotal * (1 - eff)));
  w.hero.reservedMana = reserved;
  w.hero.mana = Math.min(w.hero.mana, Math.max(0, maxMana - reserved));
  return { reservedMana: reserved, usableMaxMana: Math.max(0, maxMana - reserved), nominalPrimary5CRatio: is5CUActive ? nom5C : 0 };
}
