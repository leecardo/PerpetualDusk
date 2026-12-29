/**
 * PerpetualDusk V4.6 (M03) · 2C 厄咒巫仪 (Curse & Hex Necromancer) Runtime Handler
 * Implements HexBrandStateV46 (`breach` / `weaken` / `agony`), independent charge discharge (`0.55` / `0.25`),
 * Abyssal Dominion (`C_max` & `FasterTick_U`), Malediction Transfer (`◆5 / ◆10 / ◆15`), and `exp_2_2C`.
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type {
  HexBrandInstanceV46,
  HexBrandKindV46,
  SimBattleWorldV4,
  SimEnemyEntityV4,
} from '../../runtime/battleWorld.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import { grantTimedTacticalShieldV44 } from '../tacticalSlotMilestonesV44.js';
import {
  cleanseHeroAndMercDotsEachKindV46,
  hasHeroCurseOrDotAtLeastV46,
  HEX_BRAND_PRIORITY_V46,
  isEnemyInsideAbyssalDominionV46,
  resolveEnemyHexBrandCapV46,
  resolveEnemyHexSummaryV46,
  stripOneHeroCurseByPriorityV46,
  trimEnemyHexBrandsToCapV46,
} from '../triMasteryStatusHelpersV46.js';

export interface Snapshotted2CDoomHitV46 {
  readonly count: number;
  readonly chargeSum: number;
  readonly fullBrandsAndFullCharge: boolean;
}

const _doomSnapshotsByWorld = new WeakMap<SimBattleWorldV4, Map<string, Snapshotted2CDoomHitV46>>();

export function record2CDoomTargetSnapshotV46(
  world: SimBattleWorldV4,
  rootId: string,
  targetId: string,
  snap: Snapshotted2CDoomHitV46,
): void {
  let byKey = _doomSnapshotsByWorld.get(world);
  if (!byKey) {
    byKey = new Map<string, Snapshotted2CDoomHitV46>();
    _doomSnapshotsByWorld.set(world, byKey);
  }
  if (byKey.size > 128) byKey.clear();
  byKey.set(`${rootId}:${targetId}`, snap);
}

export function read2CDoomTargetSnapshotV46(
  world: SimBattleWorldV4,
  rootId: string,
  targetId: string,
): Snapshotted2CDoomHitV46 | undefined {
  return _doomSnapshotsByWorld.get(world)?.get(`${rootId}:${targetId}`);
}

export function tryTriggerExp22CTShortenV46(w: SimBattleWorldV4, rootId: string): void {
  if (w.keystoneConfig?.adaptationId !== 'exp_2_2C') return;
  if (w.hero.exp2LastRootIdV46 === rootId) return;
  const used = w.hero.exp2WaveTShortenCountV46 ?? 0;
  if (used >= 3) return;
  w.hero.exp2LastRootIdV46 = rootId;
  w.hero.exp2WaveTShortenCountV46 = used + 1;
  const cdEnd = w.cooldownEndFrames['2c_malediction_transfer'] ?? 0;
  if (cdEnd > w.frame) {
    w.cooldownEndFrames['2c_malediction_transfer'] = Math.max(w.frame, cdEnd - 18);
  }
}

function computeBrandPayloadV46(
  kind: HexBrandKindV46,
  slvlP: number,
  mHex: number,
  isBranchL: boolean,
  endFrame: number,
): HexBrandInstanceV46 {
  if (kind === 'breach') {
    return {
      kind,
      endFrame,
      charge: 1.0,
      stripRes: Math.min(36, Math.round((10 + 0.45 * (slvlP - 1)) * mHex)),
      atkRed: 0,
      dotVuln: 0,
      elemEnchantMult: 1,
    };
  }
  if (kind === 'weaken') {
    return {
      kind,
      endFrame,
      charge: 1.0,
      stripRes: 0,
      atkRed: Math.min(0.32, (0.12 + 0.0035 * (slvlP - 1)) * mHex),
      dotVuln: 0,
      elemEnchantMult: isBranchL ? 0.75 : 1,
    };
  }
  return {
    kind,
    endFrame,
    charge: 1.0,
    stripRes: 0,
    atkRed: 0,
    dotVuln: Math.min(0.48, (0.15 + 0.006 * (slvlP - 1)) * mHex),
    elemEnchantMult: 1,
  };
}

function applyHexWeaveBrandsToTargetV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  target: SimEnemyEntityV4,
): void {
  const cMax = resolveEnemyHexBrandCapV46(w, pools, target);
  const active = [...trimEnemyHexBrandsToCapV46(w, target, cMax)];
  const uLv = pools.slotUnlocked.U ? pools.effectiveSlotLevels.U : 0;
  const slvlP = Math.max(1, pools.effectiveSlotLevels.P);
  const eta = target.isEliteOrBoss
    ? Math.min(0.90, (pools.awakeningUnlocked ? 0.80 : 0.60) + (w.hero.v46Stats?.hexBossEffectivenessBonus ?? 0))
    : 1.0;
  const mHex = (1 + (w.hero.v46Stats?.cursePotencyPct ?? 0)) * (1 + 0.015 * uLv) * eta;
  const durFrames = Math.min(200, Math.floor(150 * (1 + (w.hero.v46Stats?.curseDurationPct ?? 0))));
  const endFrame = w.frame + durFrames;
  const applyPicks = Math.min(cMax, 1 + (w.hero.v46Stats?.hexDualBrandWeave ? 1 : 0));
  const picked = new Set<HexBrandKindV46>();
  const isL = pools.activeBranch === 'L';

  for (let pick = 0; pick < applyPicks; pick++) {
    let chosenKind: HexBrandKindV46 | null = null;
    if (active.length < cMax) {
      for (const k of HEX_BRAND_PRIORITY_V46) {
        if (!picked.has(k) && !active.some((b) => b.kind === k)) {
          chosenKind = k;
          break;
        }
      }
      if (chosenKind) {
        picked.add(chosenKind);
        active.push(computeBrandPayloadV46(chosenKind, slvlP, mHex, isL, endFrame));
        continue;
      }
    }
    const candidates = active
      .filter((b) => !picked.has(b.kind))
      .sort((a, b) => {
        if (Math.abs(a.charge - b.charge) > 1e-6) return a.charge - b.charge;
        if (a.endFrame !== b.endFrame) return a.endFrame - b.endFrame;
        return HEX_BRAND_PRIORITY_V46.indexOf(a.kind) - HEX_BRAND_PRIORITY_V46.indexOf(b.kind);
      });
    if (candidates.length === 0) break;
    const idx = active.findIndex((b) => b.kind === candidates[0].kind);
    picked.add(candidates[0].kind);
    active[idx] = computeBrandPayloadV46(candidates[0].kind, slvlP, mHex, isL, endFrame);
  }
  target.hexBrandsV46 = active;
}

export const CURSE_HEX_2C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '2C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return null;

    const needCleanse = hasHeroCurseOrDotAtLeastV46(world.hero.enemyStatusV46, 2, false, undefined, true);
    const canSealBlink =
      pools.tacticalMilestoneTier >= 10 &&
      world.enemies.some((e) => e.life > 0 && e.isEliteOrBoss && (e.hexNoBlinkUntilFrame ?? 0) <= world.frame);
    if ((needCleanse || canSealBlink) && isReady('T')) {
      return { forcedSlot: 'T', reason: '2c_malediction_transfer_T' };
    }

    if (!isEnemyInsideAbyssalDominionV46(world, target) && isReady('U')) {
      return { forcedSlot: 'U', reason: '2c_abyssal_dominion_U' };
    }

    const cMax = resolveEnemyHexBrandCapV46(world, pools, target);
    trimEnemyHexBrandsToCapV46(world, target, cMax);
    const hex = resolveEnemyHexSummaryV46(world.frame, target);
    if ((hex.count < cMax || hex.chargeSum < 0.75 * cMax) && isReady('P')) {
      return { forcedSlot: 'P', reason: '2c_hex_weave_P' };
    }

    if (isReady('Q')) {
      return { forcedSlot: 'Q', reason: '2c_doom_rupture_Q' };
    }

    const qCost = Math.max(1, Math.round(17 * (1 - Math.min(0.50, Math.max(0, world.hero.v46Stats?.hexQCostRedPct ?? 0)))));
    const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
    const floor = world.hero.manaTacticalFloor;
    const qCdReady = (world.cooldownEndFrames['2c_doom_rupture'] ?? 0) <= world.frame;
    if (pools.slotUnlocked.Q && qCdReady && usableMax - qCost >= floor && world.hero.mana < qCost + floor) {
      return { holdForMana: true, reason: '2c_hold_mana_for_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '2c_hex_weave_fallback_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const alive = world.enemies.filter((e) => e.life > 0);
    const target = (draft.targetId ? alive.find((e) => e.id === draft.targetId) : undefined) ?? alive[0];
    if (!target) return draft;

    if (slot === 'U') {
      const existing = world.persistentObjects.find(
        (o) => o.maxCountGroup === '2c_abyssal_dominion' && o.terminationReason === null,
      );
      if (existing) {
        existing.pos = { x: target.x, y: target.y };
        existing.endFrame = world.frame + 175;
      } else {
        spawnOrMaintainPersistentObjectV4(
          world.persistentObjects,
          {
            uid: `abyssal_dom_f${world.frame}`,
            kind: 'field_dot',
            ownerId: 'hero',
            carrierId: null,
            pos: { x: target.x, y: target.y },
            spawnFrame: world.frame,
            endFrame: world.frame + 175,
            initialLifetimeFrames: 175,
            periodFrames: 9999,
            nextTickFrame: world.frame + 9999,
            maxCountGroup: '2c_abyssal_dominion',
            maxGroupInstances: 1,
            element: 'magic',
            basePulseScalar: 0,
            radius: 5.0,
            remainingCharges: null,
            terminationReason: null,
          },
          false,
          world.terminationsLog,
        );
      }
      return 'handled_instant';
    }

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      const lockTgt = (tier >= 10 ? alive.find((e) => e.isEliteOrBoss) : undefined) ?? target;
      if (tier >= 10) lockTgt.hexNoBlinkUntilFrame = world.frame + 100;

      const curseStrip = stripOneHeroCurseByPriorityV46(world.hero.enemyStatusV46);
      const dotCleanse = cleanseHeroAndMercDotsEachKindV46(curseStrip.nextState, tier >= 5 ? 2 : 1, false);
      world.hero.enemyStatusV46 = dotCleanse.nextState;
      const m = curseStrip.strippedCount + dotCleanse.heroRemoved;
      const expMult = world.keystoneConfig?.adaptationId === 'exp_2_2C' ? 1.16 : 1.0;

      lockTgt.ailments.push({
        instanceId: `2c_transfer_poison_${world.frame}_${world.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: (26 + 2.4 * world.build.level + 3.4 * effT) * (1 + 0.22 * Math.max(0, m - 1)) * expMult,
        remainingFrames: 125,
        dotMultiplier: 1.0,
      });
      if (tier >= 15 && m > 0) {
        const shieldMult = Math.max(1, world.hero.v46Stats?.hexTransferenceShieldMult ?? 1);
        const shieldRatio = Math.min(0.24 * shieldMult, (0.10 + 0.035 * m + 0.002 * effT) * shieldMult);
        grantTimedTacticalShieldV44(world, world.hero.maxLife * shieldRatio, 75);
      }
      return 'handled_instant';
    }

    if (slot === 'P') {
      const uLv = pools.slotUnlocked.U ? pools.effectiveSlotLevels.U : 0;
      return { ...draft, routeMultiplier: draft.routeMultiplier * 0.82 * (1 + 0.02 * uLv) };
    }
    if (slot === 'Q') {
      return { ...draft, aoeRadiusOverride: 5.5 };
    }
    return draft;
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    if (action.slot === 'P') {
      applyHexWeaveBrandsToTargetV46(world, pools, target);
      if (isEnemyInsideAbyssalDominionV46(world, target)) {
        const maxEcho = (world.hero.v46Stats?.hexWeakenExtraEnemyDotRedPct ?? 0) > 0 ? 2 : 1;
        const neighbors = world.enemies
          .filter((other) => other.id !== target.id && other.life > 0 && isEnemyInsideAbyssalDominionV46(world, other))
          .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
          .slice(0, maxEcho);
        for (const nb of neighbors) applyHexWeaveBrandsToTargetV46(world, pools, nb);
      }
      return;
    }
    if (action.slot !== 'Q') return;

    const snap = read2CDoomTargetSnapshotV46(world, action.rootId, target.id);
    const n = snap ? snap.count : resolveEnemyHexSummaryV46(world.frame, target).count;
    if (snap?.fullBrandsAndFullCharge) {
      tryTriggerExp22CTShortenV46(world, action.rootId);
    }

    const slvlQ = Math.max(1, pools.effectiveSlotLevels.Q);
    const poisonFlat = world.hero.spellAddedFlat?.[4] ?? 0;
    const expMult = world.keystoneConfig?.adaptationId === 'exp_2_2C' ? 1.16 : 1.0;
    const baseWavePerSec =
      (20 + 2.0 * world.build.level + 2.6 * slvlQ + 0.50 * poisonFlat) *
      (1 + 0.25 * n) *
      pools.pqCrossSynergyMult.Q *
      expMult;

    if (pools.activeBranch === 'R') {
      const nextAils = [];
      let totalDetonated = 0;
      for (const ail of target.ailments) {
        if (ail.remainingFrames <= 0 || ail.unamplifiedBasePerSec <= 0) continue;
        if (ail.element !== 'poison') {
          nextAils.push(ail);
          continue;
        }
        const consumed = consumeAilmentRemainingBaseV4(ail, {
          consumeFractionEta: 0.65,
          extractionEfficiency: 0.88,
          consumerIncSum: 0.30 + 0.028 * slvlQ,
        });
        totalDetonated += consumed.directConsumptionDamage;
        const residualBase = ail.unamplifiedBasePerSec * 0.35;
        if (ail.remainingFrames > 0 && residualBase > 0.5) {
          nextAils.push({ ...ail, unamplifiedBasePerSec: residualBase });
        }
      }
      target.ailments = nextAils;

      if (totalDetonated > 0) {
        const passives = evaluateWorldSecondaryPassivesV43(world);
        const awkMult = pools.awakeningUnlocked && n > 0 ? 1 + 0.08 * n : 1.0;
        const detRaw = totalDetonated * passives.resonanceDetonateMult * awkMult;
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(world, target, detRaw, 'poison', world.hero.sourcePenetration, true);
        target.life = Math.max(0, target.life - effDmg);
        const neighbors = world.enemies
          .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 4.5)
          .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
          .slice(0, 3);
        if (neighbors.length > 0) {
          const perNb = (detRaw * 0.60) / neighbors.length;
          for (const nb of neighbors) {
            const nbDmg = resolveSubEntityDamageAgainstEnemyV4(world, nb, perNb, 'poison', world.hero.sourcePenetration, true);
            nb.life = Math.max(0, nb.life - nbDmg);
          }
        }
        events.push({
          frame: world.frame,
          eventSeq: world.nextEventSeq++,
          rootId: action.rootId,
          parentEventId: null,
          kind: 'ailment_consumed',
          actorId: 'hero',
          targetId: target.id,
          detail: '2c_soul_shatter_poison_burst',
        });
      }
    }

    if (baseWavePerSec > 0) {
      target.ailments.push({
        instanceId: `2c_doom_poison_${world.frame}_${world.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: baseWavePerSec,
        remainingFrames: 100,
        dotMultiplier: 1.0,
      });
    }
  },
};
