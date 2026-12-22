/**
 * PerpetualDusk V4 · 2B 瘟疫遗骸 (Plague & Remains)
 * - Branch L ('2b_L_persistent_toxin'): Pure poison DoT miasma + lossy remaining-base toxin burst (never forces corpse explosion)
 * - Branch R ('2b_R_corpse_detonation'): Artificial corpse generation (P/T) + bounded corpse detonation (Q) without enemy maxLife scaling
 * - 30-pt Awakening: Single add-less boss spawns 2 artificial corpses (R) or +25% concentrated blight DoT (L)
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const PLAGUE_REMAINS_2B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '2B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return null;

    if (pools.activeBranch === 'L') {
      const poisonLayers = target.ailments.filter((a) => a.element === 'poison');
      if (poisonLayers.length < 3 && isReady('P')) {
        return { forcedSlot: 'P', reason: '2b_apply_plague_layers_P' };
      }
      if (poisonLayers.length >= 3 && isReady('Q')) {
        return { forcedSlot: 'Q', reason: '2b_lossy_toxin_detonation_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '2b_sustain_toxin_P' } : null;
    }

    // Branch R (or default): Corpse Detonation loop (self-sufficient on add-less bosses!)
    const availCorpses = world.corpses.filter((c) => c.consumedByEventSeq === null && world.frame < c.expireFrame);
    if (availCorpses.length === 0) {
      if (isReady('T')) return { forcedSlot: 'T', reason: '2b_supply_artificial_corpse_T' };
      if (isReady('P')) return { forcedSlot: 'P', reason: '2b_craft_artificial_corpse_P' };
    }
    if (availCorpses.length > 0 && isReady('Q')) {
      return { forcedSlot: 'Q', targetCorpseUid: availCorpses[0].corpseUid, reason: '2b_corpse_detonation_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '2b_fallback_seed_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const target = world.enemies.find((e) => e.life > 0);
    const pos = target ? { x: target.x, y: target.y } : { x: 2, y: 0 };
    const isSingleBoss = world.enemies.filter((e) => e.life > 0).length === 1;

    if (slot === 'T') {
      const count = (pools.awakeningUnlocked && isSingleBoss) ? 2 : 1;
      for (let i = 0; i < count; i++) {
        spawnBattlefieldCorpseV4(world.corpses, `art_corpse_T_${world.frame}_${i}`, 'artificial', world.frame, pos);
      }
      return 'handled_instant';
    }

    const uMult = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (pools.activeBranch === 'L') {
      // Branch L Q does NOT require corpses — strip corpse_consume behavior into direct miasma/extraction
      return {
        ...draft,
        routeMultiplier: draft.routeMultiplier * uMult,
        tags: draft.tags.filter((t) => t !== 'corpse_consume'),
      };
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * uMult };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    const isSingleBoss = world.enemies.filter((e) => e.life > 0).length === 1;
    const uMult = 1 + pools.effectiveSlotLevels.U * 0.025;
    const poisonSpellFlat = (world.hero.spellAddedFlat?.[4] ?? 0) * 0.45;
    if (action.slot === 'P') {
      const awkBoost = (pools.awakeningUnlocked && isSingleBoss) ? 1.25 : 1.0;
      target.ailments.push({
        instanceId: `plague_${world.frame}_${world.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: (22 + 2.2 * world.build.level + pools.effectiveSlotLevels.P * 2.4 + poisonSpellFlat) * awkBoost * uMult * pools.slotCrossSynergyMultipliers.P,
        remainingFrames: 125,
        dotMultiplier: pools.activeBranch === 'L' ? 1.55 : 1.15,
      });
      if (pools.activeBranch !== 'L') {
        spawnBattlefieldCorpseV4(world.corpses, `art_corpse_P_${world.frame}`, 'artificial', world.frame, { x: target.x, y: target.y });
      }
      return;
    }

    if (action.slot === 'Q' && pools.activeBranch === 'L') {
      // Lossy consumption of remaining unamplified poison base (strictly obeys V4-M10 law)
      const nextAils = [];
      let totalDetonated = 0;
      for (const ail of target.ailments) {
        if (ail.element !== 'poison') {
          nextAils.push(ail);
          continue;
        }
        const consumed = consumeAilmentRemainingBaseV4(ail, {
          consumeFractionEta: 0.75,
          extractionEfficiency: 0.85,
          consumerIncSum: 0.35 + pools.effectiveSlotLevels.Q * 0.03 + pools.effectiveSlotLevels.U * 0.025,
        });
        totalDetonated += consumed.directConsumptionDamage;
        if (consumed.nextInstance) nextAils.push(consumed.nextInstance);
      }
      target.ailments = nextAils;
      if (totalDetonated > 0) {
        const consumeMult = pools.slotCrossSynergyMultipliers.Q * (1 + evaluateWorldSecondaryPassivesV43(world).resonanceDetail.ailmentConsumeInc);
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(world, target, totalDetonated * consumeMult, 'poison', world.hero.sourcePenetration, true);
        target.life = Math.max(0, target.life - effDmg);
        events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId, parentEventId: null, kind: 'ailment_consumed', actorId: 'hero', targetId: target.id, detail: '2b_lossy_toxin_burst' });
      }
    } else if (action.slot === 'Q' && pools.activeBranch !== 'L') {
      // Fixed spell-level corpse detonation bonus (never reads enemy.maxLife!)
      const poisonInc = 1 + (world.hero.globalIncByElement?.[4] ?? 0) * 0.60;
      const ceMult = pools.slotCrossSynergyMultipliers.Q * (1 + evaluateWorldSecondaryPassivesV43(world).resonanceDetail.corpseDetonateInc);
      const rawCeBonus = (48 + 4.4 * world.build.level + pools.effectiveSlotLevels.Q * 4.5 + poisonSpellFlat) * poisonInc * uMult * ceMult;
      const effCe = resolveSubEntityDamageAgainstEnemyV4(world, target, rawCeBonus, 'poison', world.hero.sourcePenetration, true);
      target.life = Math.max(0, target.life - effCe);
    }
  },
};
