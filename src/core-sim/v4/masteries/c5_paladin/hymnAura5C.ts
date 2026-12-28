/**
 * PerpetualDusk V4.6 (M03) · 5C 圣歌光环 (Hymn Aura Paladin) Runtime Handler & Periodic Trinity Aura Stepper
 * Implements HymnAuraStateV46 (`Wrath` / `Fortitude` / `Benediction`), 18%/keep reservation ledger,
 * fixed `'S'` Radiant Strike (`0.38 * AuraPulseTotal` rider), Hymn Crescendo (`50/50` fire+light + shield),
 * Cleansing Vow (`◆5 / ◆10 / ◆15`), R-branch 75% ally Fortitude sharing, and `exp_5_5C` / `5c_awk_seraphic_symphony`.
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { rollChanceV4 } from '../../foundation/rng.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import {
  type IndependentEffectsV4,
  resolveSubEntityDamageAgainstEnemyV4,
} from '../../runtime/frameCombatResolution.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { refundHeroManaWithLedgerV44 } from '../tacticalSlotMilestonesV44.js';
import {
  cleanseHeroAndMercDotsEachKindV46,
  compute5COvercapHolyMultV46,
  hasHeroCurseOrDotAtLeastV46,
  isLivingMercPresentInWorldV46,
  recomputeHeroManaReservationV46,
  resolveActiveHolyAuraBonusFlatV46,
  stepBenedictionDotDecay4FramesV46,
  stripOneHeroCurseByPriorityV46,
} from '../triMasteryStatusHelpersV46.js';

export interface Active5CHymnQParamsV46 {
  readonly syllablesConsumed: number;
  readonly activeAuraCount: number;
  readonly mAura: number;
  readonly nextQ118Mult: number;
}

const _hymnQParamsByRoot = new Map<string, Active5CHymnQParamsV46>();

export function record5CHymnQParamsV46(rootId: string, params: Active5CHymnQParamsV46): void {
  if (_hymnQParamsByRoot.size > 64) _hymnQParamsByRoot.clear();
  _hymnQParamsByRoot.set(rootId, params);
}

export function read5CHymnQParamsV46(rootId: string): Active5CHymnQParamsV46 | undefined {
  return _hymnQParamsByRoot.get(rootId);
}

export function evaluate5CTrinityAuraSnapshotV46(
  w: Pick<SimBattleWorldV4, 'build' | 'hero'>,
  pools: EvaluatedSkillPoolsV4,
): {
  readonly active: boolean;
  readonly auraCount: 0 | 2 | 3;
  readonly mAura: number;
  readonly rhoRes: number;
  readonly auraPulseTotal: number;
  readonly lightFireStrip: number;
  readonly fortElemRes: number;
  readonly fortLifeRegenPerSec: number;
  readonly fortMaxResBonus: number;
  readonly fortDotMitRatio: number;
} {
  if (w.build.primaryMasteryId !== '5C' || !pools.slotUnlocked.U || !w.hero.hymnTrinityActiveV46) {
    return {
      active: false,
      auraCount: 0,
      mAura: 1.0,
      rhoRes: 0,
      auraPulseTotal: 0,
      lightFireStrip: 0,
      fortElemRes: 0,
      fortLifeRegenPerSec: 0,
      fortMaxResBonus: 0,
      fortDotMitRatio: 0,
    };
  }
  const uLv = Math.max(1, pools.effectiveSlotLevels.U);
  const auraCount: 2 | 3 = uLv >= 8 ? 3 : 2;
  const mAura = (1 + (w.hero.v46Stats?.auraEffectPct ?? 0)) * (1 + 0.018 * uLv);
  const rhoRes = pools.activeBranch === 'L' ? 0.55 : 0.35;
  const perAuraBonus = resolveActiveHolyAuraBonusFlatV46(w, pools);
  const spellFlatLF = (w.hero.spellAddedFlat?.[3] ?? 0) + (w.hero.spellAddedFlat?.[1] ?? 0) + 2 * perAuraBonus;
  const auraPulseTotal =
    (28 + 2.3 * w.build.level + 4.8 * uLv + 0.65 * spellFlatLF) *
    mAura *
    (1 + 0.45 * rhoRes);
  const lightFireStrip = Math.min(28, Math.round((8 + 0.4 * uLv) * mAura));
  const fortElemRes = Math.min(48, Math.round((16 + 0.7 * uLv) * mAura));
  const fortLifeRegenPerSec = Math.round((12 + 0.9 * w.build.level + 2.2 * uLv) * mAura);
  const isR = pools.activeBranch === 'R';
  const fortMaxResBonus = isR ? Math.min(5, 2 + Math.floor(uLv / 8)) : 0;
  const fortDotMitRatio = isR ? Math.min(0.20, 0.10 + 0.003 * uLv) : 0;
  return {
    active: true,
    auraCount,
    mAura,
    rhoRes,
    auraPulseTotal,
    lightFireStrip,
    fortElemRes,
    fortLifeRegenPerSec,
    fortMaxResBonus,
    fortDotMitRatio,
  };
}

function resolve5CMixedHolyDamageAgainstEnemyV46(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  totalRaw: number,
  critMult = 1.0,
): number {
  const expHoly = getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves && w.build.secondary.kind === 'class_expertise'
    ? Math.max(0, (w.hero.globalIncByElement?.[5] ?? 0) * 0.95) + (w.keystoneConfig?.adaptationId === 'exp_5_5C' ? 0.28 : 0)
    : 0;
  const half = totalRaw * 0.5 * critMult;
  const lightRaw = half * (1 + Math.max(0, (w.hero.globalIncByElement?.[3] ?? 0) + expHoly));
  const fireRaw = half * (1 + Math.max(0, (w.hero.globalIncByElement?.[1] ?? 0) + expHoly));
  const dLight = resolveSubEntityDamageAgainstEnemyV4(w, enemy, lightRaw, 'light', w.hero.sourcePenetration, true);
  const dFire = resolveSubEntityDamageAgainstEnemyV4(w, enemy, fireRaw, 'fire', w.hero.sourcePenetration, true);
  const lost = Math.min(enemy.life, dLight + dFire);
  enemy.life = Math.max(0, enemy.life - lost);
  return lost;
}

export function step5CTrinityAurasFrameV46(
  w: SimBattleWorldV4,
  effects?: IndependentEffectsV4,
): void {
  if ((w.hero.hymnHeroShieldExpireFrameV46 ?? 0) > 0 && w.frame >= w.hero.hymnHeroShieldExpireFrameV46!) {
    const rem = Math.max(0, w.hero.hymnHeroShieldBonusV46 ?? 0);
    if (rem > 0) w.hero.shield = Math.max(0, w.hero.shield - rem);
    w.hero.hymnHeroShieldBonusV46 = 0;
    w.hero.hymnHeroShieldExpireFrameV46 = 0;
  }
  if ((w.hero.mercShieldExpireFrameV46 ?? 0) > 0 && w.frame >= w.hero.mercShieldExpireFrameV46!) {
    w.hero.mercShieldV46 = 0;
    w.hero.mercShieldExpireFrameV46 = 0;
  }
  if (w.build.primaryMasteryId !== '5C') {
    w.hero.allyFortitudeAuraV46 = null;
    return;
  }
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const snap = evaluate5CTrinityAuraSnapshotV46(w, pools);
  if (!snap.active) {
    w.hero.allyFortitudeAuraV46 = null;
    return;
  }

  if (!effects) {
    w.hero.life = Math.min(w.hero.maxLife, w.hero.life + snap.fortLifeRegenPerSec / 25);
  }
  if (pools.activeBranch === 'R') {
    const allyAura = Object.freeze({
      elemRes: Math.round(snap.fortElemRes * 0.75),
      lifeRegenPerSec: Math.round(snap.fortLifeRegenPerSec * 0.75),
      maxResBonus: Math.round(snap.fortMaxResBonus * 0.75),
      dotMitRatio: snap.fortDotMitRatio * 0.75,
    });
    w.hero.allyFortitudeAuraV46 = allyAura;
    const seenUids = new Set<string>();
    for (const unit of w.companions) {
      if (unit.state !== 'ACTIVE' || unit.life <= 0 || seenUids.has(unit.uid)) continue;
      seenUids.add(unit.uid);
      if (!effects || unit.category !== 'Mercenary') {
        unit.life = Math.min(unit.maxLife, unit.life + allyAura.lifeRegenPerSec / 25);
      }
    }
  } else {
    w.hero.allyFortitudeAuraV46 = null;
  }

  const wrathPeriod = pools.activeBranch === 'L' ? 18 : 25;
  if (w.frame >= (w.hero.hymnWrathNextPulseFrameV46 ?? 0)) {
    w.hero.hymnWrathNextPulseFrameV46 = w.frame + wrathPeriod;
    const overMult = compute5COvercapHolyMultV46(w, pools.awakeningUnlocked);
    const lead = w.enemies.find((x) => x.life > 0);
    const anchorX = w.hero.pos.x === 0 && lead && lead.x <= 6.5 ? Math.min(lead.x, 2.0) : w.hero.pos.x;
    for (const e of w.enemies) {
      if (e.life <= 0 || Math.hypot(e.x - anchorX, e.y - w.hero.pos.y) > 5.0) continue;
      e.hymnLightFireStripPctV46 = snap.lightFireStrip;
      e.hymnLightFireStripEndFrameV46 = w.frame + wrathPeriod + 10;
      let critMult = 1.0;
      if (pools.awakeningUnlocked) {
        const critChance = Math.min(0.80, Math.max(0, 0.05 + (w.hero.globalCritChance ?? 0)));
        const r = rollChanceV4(w.rng, 'combatHitAndCrit', critChance);
        w.rng = r.streams;
        if (r.hit) critMult = 1.5;
      }
      const packScale = w.enemies.filter((x) => x.life > 0).length > 1 ? 0.16 : 1.0;
      const dealt = resolve5CMixedHolyDamageAgainstEnemyV46(w, e, snap.auraPulseTotal * overMult * packScale, critMult);
      if (dealt > 0) effects?.hits.push({ targetId: e.id, source: 'pulse', damage: dealt });
    }
  }

  if (snap.auraCount >= 3 && w.frame >= (w.hero.hymnBenedictionNextFrameV46 ?? 0)) {
    w.hero.hymnBenedictionNextFrameV46 = w.frame + 25;
    w.hero.enemyStatusV46 = stepBenedictionDotDecay4FramesV46(w.hero.enemyStatusV46, isLivingMercPresentInWorldV46(w));
  }
}

function refreshHymnCrescendoShieldsV46(w: SimBattleWorldV4, k: number): void {
  if ((w.hero.hymnHeroShieldExpireFrameV46 ?? 0) > w.frame && (w.hero.hymnHeroShieldBonusV46 ?? 0) > 0) {
    w.hero.shield = Math.max(0, w.hero.shield - w.hero.hymnHeroShieldBonusV46!);
  }
  const ratio = 0.04 + 0.015 * k;
  const heroGain = Math.round(w.hero.maxLife * ratio);
  const nextShield = Math.min(w.hero.maxLife, w.hero.shield + heroGain);
  w.hero.hymnHeroShieldBonusV46 = Math.max(0, nextShield - w.hero.shield);
  w.hero.shield = nextShield;
  w.hero.hymnHeroShieldExpireFrameV46 = w.frame + 75;

  const merc = w.companions.find((u) => u.category === 'Mercenary' && u.state === 'ACTIVE' && u.life > 0);
  if (merc) {
    w.hero.mercShieldV46 = Math.round(merc.maxLife * ratio);
    w.hero.mercShieldExpireFrameV46 = w.frame + 75;
  }
}

export const HYMN_AURA_5C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '5C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (pools.slotUnlocked.U && !world.hero.hymnTrinityActiveV46 && isReady('U')) {
      return { forcedSlot: 'U', reason: '5c_activate_trinity_auras_U' };
    }
    const livingMerc = isLivingMercPresentInWorldV46(world);
    const needCleanse = hasHeroCurseOrDotAtLeastV46(
      world.hero.enemyStatusV46,
      2,
      livingMerc,
      undefined,
      pools.tacticalMilestoneTier >= 5,
    );
    const lowLife = world.hero.life < world.hero.maxLife * 0.60;
    if ((needCleanse || lowLife) && isReady('T')) {
      return { forcedSlot: 'T', reason: '5c_cleansing_vow_T' };
    }
    if (world.hero.secondaryResource >= 4) {
      if (isReady('Q')) return { forcedSlot: 'Q', reason: '5c_hymn_crescendo_Q' };
      const qCost = 15;
      const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
      const floor = world.hero.manaTacticalFloor;
      const qCdReady = (world.cooldownEndFrames['5c_hymn_crescendo'] ?? 0) <= world.frame;
      if (pools.slotUnlocked.Q && qCdReady && usableMax - qCost >= floor && world.hero.mana < qCost + floor) {
        return { holdForMana: true, reason: '5c_hold_mana_for_Q' };
      }
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '5c_radiant_strike_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    if (slot === 'U') {
      world.hero.hymnTrinityActiveV46 = true;
      world.hero.activeAuraId = '5c_trinity_auras';
      const wrathPeriod = pools.activeBranch === 'L' ? 18 : 25;
      if (!world.hero.hymnWrathNextPulseFrameV46 || world.hero.hymnWrathNextPulseFrameV46 <= world.frame) {
        world.hero.hymnWrathNextPulseFrameV46 = world.frame + wrathPeriod;
      }
      if (!world.hero.hymnBenedictionNextFrameV46 || world.hero.hymnBenedictionNextFrameV46 <= world.frame) {
        world.hero.hymnBenedictionNextFrameV46 = world.frame + 25;
      }
      recomputeHeroManaReservationV46(world, 0);
      return 'handled_instant';
    }

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      const livingMerc = isLivingMercPresentInWorldV46(world);
      const dotOut = cleanseHeroAndMercDotsEachKindV46(world.hero.enemyStatusV46, 2, livingMerc);
      let nextStatus = dotOut.nextState;
      let curseStripped = 0;
      if (tier >= 5) {
        const curseOut = stripOneHeroCurseByPriorityV46(nextStatus);
        nextStatus = curseOut.nextState;
        curseStripped = curseOut.strippedCount;
      }
      world.hero.enemyStatusV46 = nextStatus;

      const healRatio = Math.min(0.22, 0.10 + 0.004 * effT);
      const healEff = Math.max(0, world.hero.healEfficiencyMult ?? 1);
      world.hero.life = Math.min(world.hero.maxLife, world.hero.life + world.hero.maxLife * healRatio * healEff);
      const extraManaPct = Math.max(0, world.hero.v46Stats?.hymnTExtraManaRestorePct ?? 0);
      if (extraManaPct > 0) {
        refundHeroManaWithLedgerV44(world, Math.round(world.hero.maxMana * extraManaPct), '5c_seraph_psalm_T_mana');
      }

      if (tier >= 10) {
        const dur = world.keystoneConfig?.adaptationId === 'exp_5_5C' ? 150 : 100;
        world.hero.temp5CMaxResEndFrameV46 = world.frame + dur;
      }
      if (tier >= 15) {
        const c = dotOut.heroRemoved + dotOut.mercRemoved + curseStripped;
        if (c >= 1) {
          world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 2 * c);
          world.hero.hymnNextQ118MultV46 = true;
        } else {
          world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
        }
      }
      return 'handled_instant';
    }

    if (slot === 'Q') {
      const k = Math.max(1, Math.min(4, world.hero.secondaryResource));
      world.hero.secondaryResource = 0;
      const nextQ118Mult = world.hero.hymnNextQ118MultV46 ? 1.18 : 1.0;
      world.hero.hymnNextQ118MultV46 = false;
      const auraSnap = evaluate5CTrinityAuraSnapshotV46(world, pools);
      record5CHymnQParamsV46(draft.rootId, {
        syllablesConsumed: k,
        activeAuraCount: auraSnap.auraCount,
        mAura: auraSnap.mAura,
        nextQ118Mult,
      });
      refreshHymnCrescendoShieldsV46(world, k);
      return { ...draft, baseKind: 'S', aoeRadiusOverride: 25 };
    }

    const expP5C = getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves && world.build.secondary.kind === 'class_expertise' && world.keystoneConfig?.adaptationId === 'exp_5_5C' ? 1.24 : 1;
    return { ...draft, baseKind: 'S', routeMultiplier: draft.routeMultiplier * 0.90 * expP5C };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (action.slot !== 'P' || !isPrimaryHit) return;
    world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
    const auraSnap = evaluate5CTrinityAuraSnapshotV46(world, pools);
    if (auraSnap.active && target.life > 0) {
      const overMult = compute5COvercapHolyMultV46(world, pools.awakeningUnlocked);
      const loneMult = world.enemies.filter((e) => e.life > 0).length === 1 ? 0.85 : 0.38;
      resolve5CMixedHolyDamageAgainstEnemyV46(world, target, loneMult * auraSnap.auraPulseTotal * overMult, 1.0);
    }
  },
};
