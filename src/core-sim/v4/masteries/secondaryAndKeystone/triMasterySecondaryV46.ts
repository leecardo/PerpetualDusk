/**
 * PerpetualDusk V4.6 (M03) · Secondary Inheritance Runtime for 2C / 5C / 6C (9 Inheritances)
 * Strictly <= 320 lines under `masteries/` to satisfy the <= 400-line hygiene rule.
 */

import { applyOffenseDamageV48, settleOffenseV48, setHeroLifeV48 } from '../../runtime/settledEffectsV48.js';
import {
  ELEMENT_INDEX_V4,
  type CharacterBuildSpecV4,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../../contracts/index.js';
import { computeCastFramesV4 } from '../../foundation/breakpoints.js';
import { rollChanceV4 } from '../../foundation/rng.js';
import type { EnemyStatusRuntimeStateV42 } from '../../hostSession/monsterEcologyAndResistV42.js';
import {
  computeReplacedTacticalSlotModifiersV44,
  evaluateSkillPoolsV4,
  type EvaluatedSkillPoolsV4,
  type SoftSkillBonusesV4,
} from '../../progression/skillPools.js';
import { createInstantRecoveryActionV4, type ActiveActionInstanceV4, type CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameAilmentAndDefenseV43.js';
import { grantTimedTacticalShieldV44 } from '../tacticalSlotMilestonesV44.js';
import {
  cleanseHeroAndMercDotsEachKindV46,
  cleanseHeroMostDangerousDotsV46,
  isLivingMercPresentInWorldV46,
  recomputeHeroManaReservationV46,
  stripOneHeroCurseByPriorityV46,
} from '../triMasteryStatusHelpersV46.js';

export const TRI_MASTERY_INHERITANCE_IDS_V46: ReadonlySet<string> = new Set([
  '2c_inh_auto_hex',
  '2c_inh_doom_pulse',
  '2c_inh_hex_transfer',
  '5c_inh_cleansing_aura',
  '5c_inh_wrath_aura',
  '5c_inh_sanctuary_vow',
  '6c_inh_fade_ward',
  '6c_inh_shadow_clone',
  '6c_inh_artery_cut',
]);

interface AppliedWrathInhFlatV46 {
  lightFlat: number;
}
const APPLIED_WRATH_INH_FLAT_V46 = new WeakMap<SimBattleWorldV4['hero'], AppliedWrathInhFlatV46>();

interface AppliedPassiveInhDefenseV46 {
  regenAdd: number;
  res4Add: number;
  dotMitPctAdd: number;
}
const APPLIED_PASSIVE_INH_DEF_V46 = new WeakMap<SimBattleWorldV4['hero'], AppliedPassiveInhDefenseV46>();

export function scaledRawInhV46(
  w: SimBattleWorldV4,
  effInhLv: number,
  elem: ElementV4,
  coeff: number,
): number {
  const inc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
  return Math.round((22 + 3.0 * w.build.level + 3.2 * effInhLv) * coeff * (1 + inc));
}

function addLightFlatVec6(vec: Vec6 | undefined, delta: number): Vec6 {
  const base = vec ?? [0, 0, 0, 0, 0, 0];
  return [base[0], base[1], base[2], Math.max(0, base[3] + delta), base[4], base[5]];
}

function applyIdempotent5CWrathInhFlatV46(w: SimBattleWorldV4, nextFlat: number): void {
  const h = w.hero;
  const prev = APPLIED_WRATH_INH_FLAT_V46.get(h)?.lightFlat ?? 0;
  const diff = nextFlat - prev;
  if (Math.abs(diff) <= 1e-6) return;
  h.spellAddedFlat = addLightFlatVec6(h.spellAddedFlat, diff);
  h.weaponMainLocalFlat = addLightFlatVec6(h.weaponMainLocalFlat, diff);
  if (h.weaponOffLocalFlat || h.dualWieldWeapons) h.weaponOffLocalFlat = addLightFlatVec6(h.weaponOffLocalFlat, diff);
  h.shieldFlat = addLightFlatVec6(h.shieldFlat, diff);
  h.bootFlat = addLightFlatVec6(h.bootFlat, diff);
  h.bodyFlat = addLightFlatVec6(h.bodyFlat, diff);
  h.weaponMainLocalFlatLight = Math.max(0, h.weaponMainLocalFlatLight + diff);
  APPLIED_WRATH_INH_FLAT_V46.set(h, { lightFlat: nextFlat });
}

function applyIdempotentPassiveInhDefensesV46(
  w: SimBattleWorldV4,
  regenAdd: number,
  res4Add: number,
  dotMitPctAdd: number,
): void {
  const h = w.hero;
  const prev = APPLIED_PASSIVE_INH_DEF_V46.get(h) ?? { regenAdd: 0, res4Add: 0, dotMitPctAdd: 0 };
  h.lifeRegenPerSec = Math.max(0, h.lifeRegenPerSec - prev.regenAdd) + regenAdd;
  const dRes = res4Add - prev.res4Add;
  if (dRes !== 0) {
    const cur = h.effectiveResistances ?? [0, 0, 0, 0, 0, 0];
    h.effectiveResistances = [cur[0], cur[1] + dRes, cur[2] + dRes, cur[3] + dRes, cur[4] + dRes, cur[5]];
  }
  h.masteryDotMitigationPct = Math.max(0, (h.masteryDotMitigationPct ?? 0) - prev.dotMitPctAdd) + dotMitPctAdd;
  APPLIED_PASSIVE_INH_DEF_V46.set(h, { regenAdd, res4Add, dotMitPctAdd });
}

export function attachTriMasteryInheritanceOnInitV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  refreshGear = false,
): boolean {
  const inhId = pools.secondaryIdentityUnlocked ? (w.build.secondary.inheritanceChoiceId ?? '') : '';
  const tier = pools.inheritanceMilestoneTier;
  const effInhLv = pools.effectiveInheritanceLevel;
  if (!TRI_MASTERY_INHERITANCE_IDS_V46.has(inhId) || tier === 0 || effInhLv <= 0) {
    applyIdempotent5CWrathInhFlatV46(w, 0);
    applyIdempotentPassiveInhDefensesV46(w, 0, 0, 0);
    return false;
  }

  if (inhId === '5c_inh_wrath_aura') {
    applyIdempotent5CWrathInhFlatV46(w, 8 + 1.8 * effInhLv);
    applyIdempotentPassiveInhDefensesV46(w, 0, 0, 0);
    recomputeHeroManaReservationV46(w, 0);
    return true;
  }
  applyIdempotent5CWrathInhFlatV46(w, 0);

  if (inhId === '5c_inh_cleansing_aura') {
    applyIdempotentPassiveInhDefensesV46(w, 8 + 1.4 * effInhLv, 0, 0);
    return true;
  }
  if (inhId === '6c_inh_fade_ward') {
    const res4 = tier === 15 ? 20 : tier === 10 ? 14 : tier === 5 ? 10 : 6;
    const dotPct = tier === 15 ? 18 : tier === 10 ? 13 : tier === 5 ? 9 : 6;
    applyIdempotentPassiveInhDefensesV46(w, 0, res4, dotPct);
    return true;
  }
  applyIdempotentPassiveInhDefensesV46(w, 0, 0, 0);

  if (inhId === '6c_inh_shadow_clone' && !refreshGear) {
    w.hero.shadowCloneSplashTakenMultV46 = Math.min(w.hero.shadowCloneSplashTakenMultV46 ?? 1.0, 0.85);
  }
  return true;
}

export function stepTriMasteryInheritanceCadenceV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
): void {
  if (!pools.secondaryIdentityUnlocked || pools.inheritanceMilestoneTier === 0) return;
  const inhId = w.build.secondary.inheritanceChoiceId ?? '';
  if (inhId === '5c_inh_wrath_aura' && w.frame > 0 && w.frame % 30 === 0) {
    const raw = scaledRawInhV46(w, pools.effectiveInheritanceLevel, 'light', 0.52);
    const lead = w.enemies.find((x) => x.life > 0);
    const anchorX = w.hero.pos.x === 0 && lead && lead.x <= 6.5 ? Math.min(lead.x, 2.0) : w.hero.pos.x;
    for (const e of w.enemies) {
      if (e.life <= 0 || Math.hypot(e.x - anchorX, e.y - w.hero.pos.y) > 5.0) continue;
      applyOffenseDamageV48(w, e, raw, 'light', w.hero.sourcePenetration, { kind: 'inheritance', sourceId: inhId });
    }
  }
}

function isEnemyDebuffedFor2CDoomPulseV46(frame: number, e: SimEnemyEntityV4): boolean {
  if (e.ailments.some((a) => a.remainingFrames > 0)) return true;
  if (e.hexBrandsV46?.some((b) => b.endFrame > frame)) return true;
  if ((e.autoHexInhEndFrame ?? 0) > frame) return true;
  if ((e.shockStacks ?? 0) > 0 || (e.chilledUntil ?? 0) > frame) return true;
  if (Boolean(e.markedPrey) && (e.preyMarkEndFrame === undefined || e.preyMarkEndFrame > frame)) return true;
  if (e.sunderedArmor) return true;
  if ((e.plagueVulnEndFrame ?? 0) > frame || (e.arcaneVulnEndFrame ?? 0) > frame) return true;
  if ((e.deathMarkEndFrame ?? 0) > frame && (e.deathMarkStacks ?? 0) > 0) return true;
  return false;
}

export function onTriMasteryInheritanceEffectiveHitV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'baseKind' | 'tags' | 'rootId'>,
  target: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  if (!pools.secondaryIdentityUnlocked || pools.inheritanceMilestoneTier === 0 || target.life <= 0) return;
  if (act.tags.includes('inherited_tactic')) return;
  const inhId = w.build.secondary.inheritanceChoiceId ?? '';
  const tier = pools.inheritanceMilestoneTier;
  const effInhLv = pools.effectiveInheritanceLevel;

  if (inhId === '2c_inh_auto_hex' && (act.slot === 'P' || act.slot === 'Q')) {
    if (w.frame >= (target.autoHexInhThrottleEndFrame ?? 0)) {
      const strip = tier === 15 ? 16 : tier === 10 ? 12 : tier === 5 ? 9 : 6;
      const atkRed = tier === 15 ? 0.14 : tier === 10 ? 0.11 : tier === 5 ? 0.08 : 0.06;
      const dur = Math.min(200, Math.floor(125 * (1 + (w.hero.v46Stats?.curseDurationPct ?? 0))));
      target.autoHexInhStripPct = strip;
      target.autoHexInhAtkRed = atkRed;
      target.autoHexInhEndFrame = w.frame + dur;
      target.autoHexInhThrottleEndFrame = w.frame + 25;
    }
    return;
  }

  if (inhId === '2c_inh_doom_pulse' && act.slot === 'Q' && isEnemyDebuffedFor2CDoomPulseV46(w.frame, target)) {
    if (w.frame >= (w.cooldownEndFrames['inh_2c_doom_pulse'] ?? 0)) {
      w.cooldownEndFrames['inh_2c_doom_pulse'] = w.frame + 25;
      const tierIdx = tier === 15 ? 3 : tier === 10 ? 2 : tier === 5 ? 1 : 0;
      const raw = scaledRawInhV46(w, effInhLv, 'magic', 0.55 + 0.08 * tierIdx);
      applyOffenseDamageV48(w, target, raw, 'magic', w.hero.sourcePenetration, { kind: 'inheritance', sourceId: inhId, rootId: act.rootId, eventSeq: w.nextEventSeq });
      events.push({
        frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
        parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: target.id,
        detail: 'inh_2c_doom_pulse',
      });
    }
    return;
  }

  if (inhId === '6c_inh_shadow_clone' && (act.slot === 'P' || act.slot === 'Q')) {
    if (w.frame >= (w.cooldownEndFrames['inh_6c_shadow_clone'] ?? 0)) {
      w.cooldownEndFrames['inh_6c_shadow_clone'] = w.frame + 25;
      const raw = scaledRawInhV46(w, effInhLv, 'phys', 0.48 + 0.01 * effInhLv);
      const dealt = Math.min(target.life, resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', w.hero.sourcePenetration, true));
      settleOffenseV48(w, target, dealt, 'phys', { kind: 'clone', sourceId: inhId, rootId: act.rootId, eventSeq: w.nextEventSeq });
      events.push({
        frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
        parentEventId: null, kind: 'hit_resolved', actorId: 'inh_shadow_clone', targetId: target.id,
        baseKind: 'W', detail: 'inh_6c_shadow_clone',
      });
    }
    return;
  }

  if (inhId === '6c_inh_artery_cut' && act.baseKind === 'W') {
    const prob = tier >= 10 ? 0.65 : 0.40;
    const r = rollChanceV4(w.rng, 'triggerAndProc', prob);
    w.rng = r.streams;
    if (r.hit) {
      const hasBleed = target.ailments.some((a) => a.element === 'phys' && a.remainingFrames > 0);
      const hasPoison = target.ailments.some((a) => a.element === 'poison' && a.remainingFrames > 0);
      const elem: 'phys' | 'poison' = !hasBleed ? 'phys' : !hasPoison ? 'poison' : 'phys';
      target.ailments.push({
        instanceId: `inh_6c_artery_${elem}_${w.frame}_${w.nextEventSeq++}`,
        sourceKind: 'inheritance',
        element: elem,
        unamplifiedBasePerSec: 15 + 1.45 * w.build.level + 1.8 * effInhLv,
        remainingFrames: 100,
        dotMultiplier: 1.0,
      });
    }
  }
}

export function commitTriMasteryInheritedTacticV46(params: {
  readonly w: SimBattleWorldV4;
  readonly id: string;
  readonly baseDraft: CreateActionParamsV4;
  readonly events: CombatEventV4[];
  readonly hostMultiplier?: number;
  readonly slotBaseFrames: number;
  readonly tacticalHardMult?: number;
}): boolean {
  const { w, id, baseDraft, events, slotBaseFrames } = params;
  if (id !== '2c_inh_hex_transfer' && id !== '5c_inh_sanctuary_vow') return false;

  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const effInhLv = Math.max(1, pools.effectiveInheritanceLevel);
  const inhTier = pools.inheritanceMilestoneTier;
  const tMult = params.tacticalHardMult ?? computeReplacedTacticalSlotModifiersV44(w.build.primaryPoints.T).tacticalHardMult;
  const hostMult = params.hostMultiplier ?? 1;
  const chillPenalty = ((w.hero.chilledUntil ?? 0) > w.frame || (w.hero.slowedUntilFrame ?? 0) > w.frame) ? 15 : 0;
  const rawCastF = computeCastFramesV4(slotBaseFrames, Math.max(0, (w.hero.globalFcrPct ?? 0) - chillPenalty));
  const slowMult = Math.max(1, w.hero.statusActionFrameMult ?? 1);
  const totalFrames = slowMult > 1 ? Math.max(1, Math.round(rawCastF * slowMult)) : rawCastF;
  const target = w.enemies.find((e) => e.id === baseDraft.targetId && e.life > 0) ?? w.enemies.find((e) => e.life > 0);

  if (id === '2c_inh_hex_transfer') {
    const curseOut = stripOneHeroCurseByPriorityV46(w.hero.enemyStatusV46);
    const dotOut = cleanseHeroAndMercDotsEachKindV46(curseOut.nextState, inhTier >= 10 ? 2 : 1, false);
    w.hero.enemyStatusV46 = dotOut.nextState;
    const m = curseOut.strippedCount + dotOut.heroRemoved;
    if (target) {
      target.ailments.push({
        instanceId: `inh_2c_transfer_${w.frame}_${w.nextEventSeq++}`,
        sourceKind: 'inheritance',
        element: 'poison',
        unamplifiedBasePerSec: (26 + 2.4 * w.build.level + 3.4 * effInhLv) * (1 + 0.22 * Math.max(0, m - 1)) * tMult * hostMult,
        remainingFrames: 125,
        dotMultiplier: 1.0,
      });
    }
    if (m >= 1) {
      grantTimedTacticalShieldV44(w, w.hero.maxLife * 0.12 * tMult, 75);
    }
  } else {
    const livingMerc = isLivingMercPresentInWorldV46(w);
    const dotOut = cleanseHeroAndMercDotsEachKindV46(w.hero.enemyStatusV46, 2, livingMerc);
    w.hero.enemyStatusV46 = dotOut.nextState;
    const healEff = Math.max(0, w.hero.healEfficiencyMult ?? 1);
    setHeroLifeV48(w, Math.min(w.hero.maxLife, w.hero.life + w.hero.maxLife * 0.12 * tMult * healEff), id, { kind: 'inheritance' });
    if (livingMerc) {
      for (const u of w.companions) {
        if (u.category === 'Mercenary' && u.state === 'ACTIVE' && u.life > 0) {
          u.life = Math.min(u.maxLife, u.life + u.maxLife * 0.12 * tMult);
        }
      }
    }
    if (inhTier >= 10) {
      w.hero.temp5CInhMaxResEndFrameV46 = w.frame + 88;
    }
  }

  w.activeAction = createInstantRecoveryActionV4(
    {
      ...baseDraft,
      skillId: id,
      baseKind: 'S',
      nativeElement: id === '2c_inh_hex_transfer' ? 'poison' : 'magic',
      tags: ['inherited_tactic', 'spell', 'cleanse'],
      effectiveSkillLevel: effInhLv,
    },
    totalFrames,
  );
  events.push({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    rootId: baseDraft.rootId,
    parentEventId: null,
    kind: 'action_committed',
    actorId: 'hero',
    detail: id,
  });
  return true;
}

export function applyWaveTransition5CCleansingAuraV46(
  build: CharacterBuildSpecV4,
  softSkills: SoftSkillBonusesV4 | undefined,
  state: EnemyStatusRuntimeStateV42 | undefined,
): EnemyStatusRuntimeStateV42 | undefined {
  if (!state || build.secondary.kind !== 'dual_class' || build.secondary.inheritanceChoiceId !== '5c_inh_cleansing_aura') {
    return state;
  }
  const pools = evaluateSkillPoolsV4(build, softSkills);
  if (!pools.secondaryIdentityUnlocked || pools.inheritanceMilestoneTier === 0) return state;
  if (pools.inheritanceMilestoneTier >= 15) {
    return cleanseHeroAndMercDotsEachKindV46(state, 1, false).nextState;
  }
  return cleanseHeroMostDangerousDotsV46(state, 1).nextState;
}
