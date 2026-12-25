/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · 2B 瘟疫遗骸 (Plague & Remains)
 * - Branch L ('2b_L_persistent_toxin'): Pure poison DoT miasma + lossy remaining-base toxin burst (never forces corpse explosion)
 * - Branch R ('2b_R_corpse_detonation'): Artificial corpse generation (P/T) + bounded corpse detonation (Q) without enemy maxLife scaling
 * - T ('2b_medium_supply'): Spawns artificial corpse + grants hero 4s (100F) single-consume 「疫源催化」 (`+0.6% * effLv` up to `+18%` total Q damage);
 *   ◆5: spawns 2 corpses (respecting 12-corpse cap); ◆10: -25F CD + 2.5s (63F) 10% Poison/Fire vuln (5% on Elite/Boss);
 *   ◆15: against lone Elite/Boss with zero natural corpses, refunds 45% of next 1 Q mana cost
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  compute2BBlightCatalystBonusV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';

export const PLAGUE_REMAINS_2B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '2B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return null;
    const catalystActive =
      (world.hero.blightCatalystMult ?? 0) > 0 &&
      world.frame < (world.hero.blightCatalystEndFrame ?? 0);

    if (pools.activeBranch === 'L') {
      const poisonLayers = target.ailments.filter((a) => a.element === 'poison');
      if (poisonLayers.length < 3 && isReady('P')) {
        return { forcedSlot: 'P', reason: '2b_apply_plague_layers_P' };
      }
      if (poisonLayers.length >= 3 && !catalystActive && isReady('T')) {
        return { forcedSlot: 'T', reason: '2b_prime_blight_catalyst_T' };
      }
      if (poisonLayers.length >= 3 && isReady('Q')) {
        return { forcedSlot: 'Q', reason: '2b_lossy_toxin_detonation_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '2b_sustain_toxin_P' } : null;
    }

    const availCorpses = world.corpses.filter((c) => c.consumedByEventSeq === null && world.frame < c.expireFrame);
    if (availCorpses.length === 0) {
      if (isReady('T')) return { forcedSlot: 'T', reason: '2b_supply_artificial_corpse_T' };
      if (isReady('P')) return { forcedSlot: 'P', reason: '2b_craft_artificial_corpse_P' };
    }
    if (!catalystActive && target.isEliteOrBoss && isReady('T')) {
      return { forcedSlot: 'T', reason: '2b_prime_blight_catalyst_T' };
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
    const aliveEnemies = world.enemies.filter((e) => e.life > 0);
    const target = aliveEnemies[0];
    const pos = target ? { x: target.x, y: target.y } : { x: 2, y: 0 };
    const isSingleEnemy = aliveEnemies.length === 1;
    const isSingleBoss = isSingleEnemy && Boolean(target?.isEliteOrBoss);

    if (slot === 'T') {
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      const tier = pools.tacticalMilestoneTier;
      const count = (tier >= 5 || (pools.awakeningUnlocked && isSingleEnemy)) ? 2 : 1;
      for (let i = 0; i < count; i++) {
        spawnBattlefieldCorpseV4(world.corpses, `art_corpse_T_${world.frame}_${i}`, 'artificial', world.frame, pos);
      }
      world.hero.blightCatalystMult = compute2BBlightCatalystBonusV44(effT);
      world.hero.blightCatalystEndFrame = world.frame + 100;

      if (tier >= 10) {
        for (const e of aliveEnemies) {
          if (Math.hypot(e.x - pos.x, e.y - pos.y) <= 4.5) {
            e.plagueVulnPct = e.isEliteOrBoss ? 0.05 : 0.10;
            e.plagueVulnEndFrame = world.frame + 63;
          }
        }
      }
      if (tier >= 15 && isSingleBoss) {
        const hasNaturalCorpse = world.corpses.some(
          (c) => c.kind === 'natural_enemy' && c.consumedByEventSeq === null && world.frame < c.expireFrame,
        );
        if (!hasNaturalCorpse) {
          world.hero.pending2BQManaRefundRatio = 0.45;
        }
      }
      return 'handled_instant';
    }

    const uMult = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (slot === 'Q') {
      if ((world.hero.pending2BQManaRefundRatio ?? 0) > 0) {
        const ratio = world.hero.pending2BQManaRefundRatio!;
        world.hero.pending2BQManaRefundRatio = 0;
        refundHeroManaWithLedgerV44(world, draft.committedStartupPaid * ratio, '2b_blight_crucible_q_refund');
      }
      let catBonus = 0;
      if ((world.hero.blightCatalystMult ?? 0) > 0 && world.frame < (world.hero.blightCatalystEndFrame ?? 0)) {
        catBonus = world.hero.blightCatalystMult!;
        world.hero.blightCatalystMult = 0;
        world.hero.blightCatalystEndFrame = 0;
      }
      return {
        ...draft,
        aoeRadiusOverride: 5.5,
        routeMultiplier: draft.routeMultiplier * uMult * (1 + catBonus),
        tags: pools.activeBranch === 'L' ? draft.tags.filter((t) => t !== 'corpse_consume') : draft.tags,
        ...(catBonus > 0 ? { blightCatalystBonus: catBonus } : {}),
      };
    }

    if (pools.activeBranch === 'L') {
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
    const passives = evaluateWorldSecondaryPassivesV43(world);
    const catMult = 1 + (action.blightCatalystBonus ?? 0);

    if (action.slot === 'P') {
      const awkBoost = (pools.awakeningUnlocked && isSingleBoss) ? 1.25 : 1.0;
      target.ailments.push({
        instanceId: `plague_${world.frame}_${world.nextEventSeq++}`,
        element: 'poison',
        unamplifiedBasePerSec: (22 + 2.2 * world.build.level + pools.effectiveSlotLevels.P * 2.4 + poisonSpellFlat)
          * awkBoost * uMult * pools.pqCrossSynergyMult.P,
        remainingFrames: 125,
        dotMultiplier: pools.activeBranch === 'L' ? 1.55 : 1.15,
      });
      if (pools.activeBranch === 'L') {
        const nb = world.enemies.find((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 5.5);
        if (nb && nb.ailments.filter((a) => a.element === 'poison').length < 3) {
          nb.ailments.push({
            instanceId: `plague_nb_${world.frame}_${world.nextEventSeq++}`,
            element: 'poison',
            unamplifiedBasePerSec: (22 + 2.2 * world.build.level + pools.effectiveSlotLevels.P * 2.4 + poisonSpellFlat)
              * uMult * pools.pqCrossSynergyMult.P * 0.85,
            remainingFrames: 125,
            dotMultiplier: 1.55,
          });
        }
      } else {
        spawnBattlefieldCorpseV4(world.corpses, `art_corpse_P_${world.frame}`, 'artificial', world.frame, { x: target.x, y: target.y });
      }
      return;
    }

    if (action.slot === 'Q' && pools.activeBranch === 'L') {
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
        const scaledDetonate = totalDetonated * pools.pqCrossSynergyMult.Q * passives.resonanceDetonateMult * catMult;
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(world, target, scaledDetonate, 'poison', world.hero.sourcePenetration, true);
        target.life = Math.max(0, target.life - effDmg);
        const nbs = world.enemies.filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 5.5).slice(0, 2);
        for (const nb of nbs) {
          const nbDmg = resolveSubEntityDamageAgainstEnemyV4(world, nb, (scaledDetonate * 0.55) / nbs.length, 'poison', world.hero.sourcePenetration, true);
          nb.life = Math.max(0, nb.life - nbDmg);
        }
        events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId, parentEventId: null, kind: 'ailment_consumed', actorId: 'hero', targetId: target.id, detail: '2b_lossy_toxin_burst' });
      }
    } else if (action.slot === 'Q' && pools.activeBranch !== 'L') {
      const poisonInc = 1 + (world.hero.globalIncByElement?.[4] ?? 0) * 0.60;
      const rawCeBonus = (48 + 4.4 * world.build.level + pools.effectiveSlotLevels.Q * 4.5 + poisonSpellFlat)
        * poisonInc * uMult * pools.pqCrossSynergyMult.Q * passives.resonanceCorpseBlastMult * catMult;
      const effCe = resolveSubEntityDamageAgainstEnemyV4(world, target, rawCeBonus, 'poison', world.hero.sourcePenetration, true);
      target.life = Math.max(0, target.life - effCe);
    }
  },
};
