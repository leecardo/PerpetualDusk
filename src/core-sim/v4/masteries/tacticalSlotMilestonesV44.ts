/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Native T-Slot (`[5]`) Milestone & Scaling Pure Helpers
 * Centralizes dynamic native-T mana costs (incl. `1B` ◆5 zero-mana & `5A` ◆10 free `P`),
 * base cooldown adjustments across all 18 masteries, `3A` 15-pt overheat lockout emergency break,
 * timed tactical shield grants, and temporary resistance (`1B` ◆15 & `5B` ◆15) / vulnerability helpers.
 */

import type { PrimarySlotIdV4, SkillSlotSpecV4, Vec6 } from '../contracts/index.js';
import { createNonPaymentResourceRecordV4 } from '../math/resourceLedger.js';
import { isNativeTSlotReplacedByInheritanceV44, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/battleWorld.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from './c2_necromancer/undeadCommand2A.js';

export * from './tacticalSlotMartialRangedV44.js';

const ZERO_HERO_RES_V44: Vec6 = [0, 0, 0, 0, 0, 0];
const ZERO_TAC_VULN_V44 = Object.freeze({ plagueVuln: 0, arcaneVuln: 0 });

export function compute1AShockDurationFramesV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.min(175, 100 + 3 * (lv - 1));
}

export function compute1BPhasePenetrationPctV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.min(14, Math.round(0.45 * lv * 10000) / 10000);
}

export function compute2ABoneRecastHealV44(effectiveLevelT: number, heroLevel: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.round(79 + 14 * (lv - 1) + 2 * Math.max(1, Math.floor(heroLevel || 1)));
}

export function compute2ASacrificeBlastScaleV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.round((1 + 0.025 * (lv - 1)) * 10000) / 10000;
}

export function compute2BBlightCatalystBonusV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.min(0.18, Math.round(0.006 * lv * 10000) / 10000);
}

export function compute3AThermalTrimBaseV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.min(58, Math.round((30 + 1.1 * (lv - 1)) * 10000) / 10000);
}

export function compute3BPullRadiusV44(effectiveLevelT: number): number {
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevelT || 1)));
  return Math.min(4.4, Math.round((3.2 + 0.04 * (lv - 1)) * 10000) / 10000);
}

export function is2AActiveSacrificeModeV44(w: Pick<SimBattleWorldV4, 'build'>): boolean {
  return (
    w.build.primaryMasteryId === '2A' &&
    (w.build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) &&
    !isNativeTSlotReplacedByInheritanceV44(w.build)
  );
}

export function resolveNativeSlotManaCostV44(
  w: Pick<SimBattleWorldV4, 'build' | 'hero'>,
  slot: PrimarySlotIdV4,
  sk: Pick<SkillSlotSpecV4, 'manaCost'>,
  pools: Pick<EvaluatedSkillPoolsV4, 'tacticalMilestoneTier'>,
): number {
  if (slot === 'P' && w.build.primaryMasteryId === '5A' && (w.hero.pending5AFreeForgeCount ?? 0) > 0) {
    return 0;
  }
  if (slot !== 'T') return sk.manaCost;
  return resolveNativeTSlotManaCostV44(w, sk, pools);
}

export function resolveNativeTSlotManaCostV44(
  w: Pick<SimBattleWorldV4, 'build'>,
  sk: Pick<SkillSlotSpecV4, 'manaCost'>,
  pools: Pick<EvaluatedSkillPoolsV4, 'tacticalMilestoneTier'>,
): number {
  if (w.build.primaryMasteryId === '1B' && pools.tacticalMilestoneTier >= 5) {
    return 0;
  }
  if (is2AActiveSacrificeModeV44(w)) {
    return 10;
  }
  return sk.manaCost;
}

export function resolveNativeTSlotBaseCooldownFramesV44(
  w: Pick<SimBattleWorldV4, 'build'>,
  sk: Pick<SkillSlotSpecV4, 'baseCooldownFrames'>,
  pools: Pick<EvaluatedSkillPoolsV4, 'tacticalMilestoneTier' | 'activeBranch'>,
  broke3AOverheat = false,
): number {
  let baseCd = is2AActiveSacrificeModeV44(w) ? 125 : sk.baseCooldownFrames;
  if (baseCd <= 0) return 0;
  const mId = w.build.primaryMasteryId;
  const tier = pools.tacticalMilestoneTier;
  if (mId === '1A' && tier >= 10) baseCd -= 25;
  else if (mId === '1B' && tier >= 15) baseCd -= 25;
  else if (mId === '2B' && tier >= 10) baseCd -= 25;
  else if (mId === '3A' && broke3AOverheat && tier >= 15) baseCd += 35;
  else if (mId === '3B' && tier >= 10) baseCd -= 25;
  else if (mId === '5A' && tier >= 10) baseCd -= 25;
  else if (mId === '5B' && pools.activeBranch === 'R' && tier >= 10) baseCd -= 25;
  else if (mId === '6A' && tier >= 10) baseCd -= 20;
  else if (mId === '7B' && tier >= 15) baseCd -= 20;
  else if (mId === '8A' && tier >= 10) baseCd -= 20;
  else if (mId === '8C' && tier >= 10) baseCd -= 25;
  return Math.max(40, baseCd);
}

export function can3ABreakOverheatWithTacticV44(
  w: Pick<SimBattleWorldV4, 'build' | 'frame' | 'hero'>,
  pools: Pick<EvaluatedSkillPoolsV4, 'slotUnlocked' | 'tacticalMilestoneTier'>,
): boolean {
  return (
    w.build.primaryMasteryId === '3A' &&
    pools.slotUnlocked.T &&
    pools.tacticalMilestoneTier >= 15 &&
    w.frame < w.hero.overheatLockoutEndFrame
  );
}

export function refundHeroManaWithLedgerV44(
  w: SimBattleWorldV4,
  rawRefundAmount: number,
  sourceId: string,
): number {
  if (rawRefundAmount <= 0) return 0;
  const usableMax = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const gain = Math.max(0, Math.min(usableMax - w.hero.mana, rawRefundAmount));
  if (gain <= 0) return 0;
  const before = w.hero.mana;
  w.hero.mana += gain;
  w.totalManaSupplied += gain;
  w.resourceLedger.push(
    createNonPaymentResourceRecordV4({
      frame: w.frame,
      eventSeq: w.nextEventSeq++,
      resource: 'mana',
      sourceId,
      kind: 'refund',
      before,
      after: w.hero.mana,
    }),
  );
  return gain;
}

export function grantTimedTacticalShieldV44(
  w: SimBattleWorldV4,
  shieldAmount: number,
  durationFrames: number,
): number {
  const cleanGain = Math.max(0, Math.round(shieldAmount));
  if (cleanGain <= 0) return 0;
  const prevShield = w.hero.shield;
  const nextShield = Math.min(w.hero.maxLife, prevShield + cleanGain);
  const added = Math.max(0, nextShield - prevShield);
  w.hero.shield = nextShield;
  w.hero.tacticalShieldBonus = (w.hero.tacticalShieldBonus ?? 0) + added;
  w.hero.tacticalShieldExpireFrame = w.frame + Math.max(1, Math.round(durationFrames));
  return added;
}

export function resolveEffectiveHeroResistancesV44(w: Pick<SimBattleWorldV4, 'frame' | 'hero'>): Vec6 {
  const base = w.hero.effectiveResistances ?? ZERO_HERO_RES_V44;
  const has1B = (w.hero.temp1BFireColdResEndFrame ?? 0) > w.frame;
  const has5B = (w.hero.temp5BAllElemResEndFrame ?? 0) > w.frame;
  if (!has1B && !has5B) return base;
  const cap = (idx: number) => Math.max(-100, Math.min(95, w.hero.maxResCaps?.[idx] ?? 75));
  const addFc = (has1B ? 8 : 0) + (has5B ? 8 : 0);
  const addOther = has5B ? 8 : 0;
  return [
    base[0],
    Math.min(cap(1), base[1] + addFc),
    Math.min(cap(2), base[2] + addFc),
    Math.min(cap(3), base[3] + addOther),
    Math.min(cap(4), base[4] + addOther),
    Math.min(cap(5), base[5] + addOther),
  ];
}

export function resolveEnemyTacticalVulnV44(
  frame: number,
  enemy: SimEnemyEntityV4,
): { readonly plagueVuln: number; readonly arcaneVuln: number } {
  const plagueVuln = (enemy.plagueVulnEndFrame ?? 0) > frame ? (enemy.plagueVulnPct ?? 0) : 0;
  const arcaneVuln = (enemy.arcaneVulnEndFrame ?? 0) > frame ? (enemy.arcaneVulnPct ?? 0) : 0;
  if (plagueVuln === 0 && arcaneVuln === 0) return ZERO_TAC_VULN_V44;
  return { plagueVuln, arcaneVuln };
}
