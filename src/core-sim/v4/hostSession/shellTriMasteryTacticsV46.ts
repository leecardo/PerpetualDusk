/**
 * PerpetualDusk V4.6 (M03) · Pure Zero-DOM Live Tactical Decisions & Host Combat Sync
 * for `2C` 厄咒巫仪, `5C` 圣歌光环, and `6C` 暗影诡道.
 */

import {
  hasHeroCurseOrDotAtLeastV46,
  isEnemyInsideAbyssalDominionV46,
  isLivingMercPresentInWorldV46,
  resolveEnemyHexBrandCapV46,
  resolveEnemyHexSummaryV46,
  trimEnemyHexBrandsToCapV46,
} from '../masteries/triMasteryStatusHelpersV46.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { resolveInheritedTSlotReplacementV43 } from '../runtime/actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { computeHeroStatusModifiersV42 } from './enemyAffixAndCurseRuntimeV42.js';
import { toLiveEnemyStatusUnitV46 } from './enemyThreatLiveRuntimeV46.js';
import type { ClassSkillDecisionV4, HotbarSkillSlotKey } from './shellClassCombatLoopsV4.js';
import type { TacticalPostureV43 } from './shellMasteryTacticsV43.js';

export interface LiveTriMasterySnapV46 {
  readonly masteryId: '2C' | '5C' | '6C';
  readonly branch: 'none' | 'L' | 'R';
  readonly awakened: boolean;
  readonly tacTier: 0 | 5 | 10 | 15;
  readonly hasInheritedT: boolean;
  readonly hpRatio: number;
  readonly manaRatio: number;
  readonly secRes: number;
  readonly needCleanse2CT: boolean;
  readonly canSealBlink2CT: boolean;
  readonly inAbyssalDominion2C: boolean;
  readonly hexCount2C: number;
  readonly hexChargeSum2C: number;
  readonly hexCap2C: number;
  readonly hymnTrinityActive5C: boolean;
  readonly needCleanse5CT: boolean;
  readonly clonesActive6C: boolean;
  readonly fadeMissing6C: boolean;
  readonly canCleanse6CT: boolean;
  readonly deathMarks6C: number;
}

const pick = (skKey: HotbarSkillSlotKey, targetCount: number, damageMult: number): ClassSkillDecisionV4 => ({
  skKey,
  targetCount,
  damageMult,
});

export function captureLiveTriMasterySnapV46(w: SimBattleWorldV4): LiveTriMasterySnapV46 | null {
  const mId = w.build.primaryMasteryId;
  if (mId !== '2C' && mId !== '5C' && mId !== '6C') return null;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const h = w.hero;
  const usableMana = Math.max(1, h.maxMana - (h.reservedMana ?? 0));
  const alive = w.enemies.filter((e) => e.life > 0);
  const target = alive[0];

  let inAbyssal = false;
  let hexCount = 0;
  let hexCharge = 0;
  let hexCap = 1;
  if (mId === '2C' && target) {
    inAbyssal = isEnemyInsideAbyssalDominionV46(w, target);
    hexCap = resolveEnemyHexBrandCapV46(w, pools, target);
    trimEnemyHexBrandsToCapV46(w, target, hexCap);
    const hex = resolveEnemyHexSummaryV46(w.frame, target);
    hexCount = hex.count;
    hexCharge = hex.chargeSum;
  }

  const clonesActive = Boolean(h.shadowClonesV46 && w.frame < h.shadowClonesV46.endFrame && h.shadowClonesV46.count > 0);
  const marks = target && (target.deathMarkEndFrame ?? 0) > w.frame ? (target.deathMarkStacks ?? 0) : 0;
  const incMerc5C = pools.tacticalMilestoneTier >= 15 && isLivingMercPresentInWorldV46(w);

  return {
    masteryId: mId,
    branch: pools.activeBranch,
    awakened: pools.awakeningUnlocked,
    tacTier: pools.tacticalMilestoneTier,
    hasInheritedT: Boolean(resolveInheritedTSlotReplacementV43(w)),
    hpRatio: h.life / Math.max(1, h.maxLife),
    manaRatio: h.mana / usableMana,
    secRes: h.secondaryResource,
    needCleanse2CT: mId === '2C' && hasHeroCurseOrDotAtLeastV46(h.enemyStatusV46, 2, false, undefined, true),
    canSealBlink2CT: mId === '2C' && pools.tacticalMilestoneTier >= 10 && alive.some((e) => e.isEliteOrBoss && (e.hexNoBlinkUntilFrame ?? 0) <= w.frame),
    inAbyssalDominion2C: inAbyssal,
    hexCount2C: hexCount,
    hexChargeSum2C: hexCharge,
    hexCap2C: hexCap,
    hymnTrinityActive5C: Boolean(h.hymnTrinityActiveV46),
    needCleanse5CT: mId === '5C' && hasHeroCurseOrDotAtLeastV46(h.enemyStatusV46, 2, incMerc5C, undefined, pools.tacticalMilestoneTier >= 5),
    clonesActive6C: clonesActive,
    fadeMissing6C: mId === '6C' && !pools.awakeningUnlocked && !clonesActive && (h.fade6CEndFrameV46 ?? 0) <= w.frame,
    canCleanse6CT: mId === '6C' && pools.tacticalMilestoneTier >= 5 && hasHeroCurseOrDotAtLeastV46(h.enemyStatusV46, 1, false, ['bleed', 'poison'], false),
    deathMarks6C: marks,
  };
}

export function decideTriMasteryHeroSkillV46(
  s: LiveTriMasterySnapV46,
  posture: TacticalPostureV43,
  legal: (key: HotbarSkillSlotKey) => boolean,
): ClassSkillDecisionV4 | null {
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  if (s.masteryId === '2C') {
    if ((s.hasInheritedT || s.needCleanse2CT || s.canSealBlink2CT) && legal('curse_lr')) return pick('curse_lr', 3, 1.08);
    if (!s.inAbyssalDominion2C && legal('light_bolt')) return pick('light_bolt', 3, 1.04);
    if ((s.hexCount2C < s.hexCap2C || s.hexChargeSum2C < 0.75 * s.hexCap2C) && legal('static_field')) {
      return pick('static_field', 3, 1.06);
    }
    if (legal('chain_light')) return pick('chain_light', 4, 1.44);
    return legal('static_field') ? pick('static_field', 3, 1.06) : null;
  }
  if (s.masteryId === '5C') {
    if (!s.hymnTrinityActive5C && legal('light_bolt')) return pick('light_bolt', 2, 1.0);
    if ((s.hasInheritedT || s.needCleanse5CT || s.hpRatio < (safe ? 0.68 : 0.60)) && legal('curse_lr')) {
      return pick('curse_lr', 3, 1.08);
    }
    const sylNeed = fast ? 3 : 4;
    if (s.secRes >= sylNeed && legal('chain_light')) return pick('chain_light', 4, 1.46);
    return legal('static_field') ? pick('static_field', 2, 1.12) : null;
  }
  if ((s.hasInheritedT || s.canCleanse6CT || s.fadeMissing6C) && legal('curse_lr')) return pick('curse_lr', 3, 1.06);
  if (!s.clonesActive6C && legal('light_bolt')) return pick('light_bolt', 2, 1.04);
  const markGoal = fast ? 2 : 3;
  if (s.deathMarks6C >= markGoal && legal('chain_light')) return pick('chain_light', 3, 1.48);
  return legal('static_field') ? pick('static_field', 2, 1.10) : null;
}

export function syncGearStatusDefenseV48(w: SimBattleWorldV4, c: any): void {
  w.hero.enemyStatusDefenseV48 = c?.enemyStatusDefenseV48 && c?.enemyStatusV42 ? {
    defense: c.enemyStatusDefenseV48.defense,
    mods: computeHeroStatusModifiersV42(c.enemyStatusV42, c.enemyStatusDefenseV48.defense,
      c.enemies.filter((e: any) => e.hp > 0).map(toLiveEnemyStatusUnitV46)),
  } : undefined;
}
export function syncHostStatusBeforeStepV46(w: SimBattleWorldV4, c: any): void {
  w.hero.enemyStatusV46 = c?.enemyStatusV42;
  syncGearStatusDefenseV48(w, c);
  if (!c) return;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const hasCleansingInh =
    w.build.secondary.kind === 'dual_class' &&
    w.build.secondary.inheritanceChoiceId === '5c_inh_cleansing_aura';
  const gearWaveCleanse = Math.max(0, Math.floor(w.hero.v46Stats?.extraWaveCleanseHeroAndMerc ?? 0));
  c._v46ExtraWaveHeroCleanse = (hasCleansingInh && pools.inheritanceMilestoneTier >= 10 ? 1 : 0) + gearWaveCleanse;
  c._v46ExtraWaveMercCleanse =
    (hasCleansingInh && pools.inheritanceMilestoneTier >= 15 && isLivingMercPresentInWorldV46(w) ? 1 : 0) +
    (isLivingMercPresentInWorldV46(w) ? gearWaveCleanse : 0);
}

export function syncHostStatusAndHexAfterStepV46(w: SimBattleWorldV4, c: any, chronicle: any): void {
  if (!c) return;
  if (w.hero.enemyStatusV46 && w.hero.enemyStatusV46 !== c.enemyStatusV42) {
    c.enemyStatusV42 = w.hero.enemyStatusV46;
    c.heroAmplifyTicks = c.enemyStatusV42.curses.amplify;
    c.arcaneWardTicks = c.enemyStatusV42.arcaneWardTicks;
  }
  for (const enemy of w.enemies) {
    const host = Array.isArray(c.enemies) ? c.enemies.find((e: any) => e && e.id === enemy.id) : null;
    if (!host) continue;
    const hex = resolveEnemyHexSummaryV46(w.frame, enemy);
    const confused = (enemy.mindVeilConfuseEndFrame ?? 0) > w.frame;
    host._v46HexAtkRed = Math.max(hex.atkRed, confused ? 0.16 : 0);
    host._v46HexElemEnchantMult = confused ? Math.min(hex.elemEnchantMult, 0.75) : hex.elemEnchantMult;
  }
  if (!chronicle) return;
  const mId = w.build.primaryMasteryId;
  if (mId === '2C') {
    const tgt = w.enemies.find((e) => e.life > 0);
    c.hexBrandLayers = tgt ? resolveEnemyHexSummaryV46(w.frame, tgt).count : 0;
  } else if (mId === '5C') {
    chronicle.smiteCounter = w.hero.secondaryResource;
    if (w.hero.hymnTrinityActiveV46) c.holyShieldBuffTicks = Math.max(c.holyShieldBuffTicks || 0, 120);
  } else if (mId === '6C') {
    const tgt = w.enemies.find((e) => e.life > 0);
    chronicle.martialCharges = tgt && (tgt.deathMarkEndFrame ?? 0) > w.frame ? (tgt.deathMarkStacks ?? 0) : 0;
    if (w.hero.shadowClonesV46 && w.frame < w.hero.shadowClonesV46.endFrame) {
      c.shadowFadeTicks = Math.max(c.shadowFadeTicks || 0, w.hero.shadowClonesV46.endFrame - w.frame);
    }
  }
}
