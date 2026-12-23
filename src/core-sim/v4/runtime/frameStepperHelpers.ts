import type { CombatEventV4 } from '../contracts/index.js';
import { stepSelfBurnFiveFramesV4 } from '../math/selfBurnAndReflect.js';
import type { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { type createFrameResourceLockTableV4, isResourceLockedInFrameV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  stepEnemyAilmentsV4,
} from './frameCombatResolution.js';
import { cleanupExpiredPersistentObjectsV4 } from './persistentObjects.js';
import { stepDownedRevivalsAndCorpsesV4 } from './unitsAndCorpses.js';

function runPhase1And2ContinuousAndExpiry(w: SimBattleWorldV4, events: CombatEventV4[], effects?: IndependentEffectsV4): void {
  if (w.hero.isHardControlled && w.hero.hardControlEndFrame > 0) {
    const fhr = w.hero.globalFhrPct ?? 0;
    if (fhr > 0 && w.hero.lastFhrScaledControlEndFrame !== w.hero.hardControlEndFrame && w.hero.hardControlEndFrame > w.frame - 1) {
      const baseFrame = w.frame - 1;
      const rawRem = w.hero.hardControlEndFrame - baseFrame;
      const scaledEnd = baseFrame + computeHardControlFramesWithFhrV43(rawRem, fhr);
      w.hero.hardControlEndFrame = scaledEnd;
      w.hero.lastFhrScaledControlEndFrame = scaledEnd;
    }
    if (w.frame >= w.hero.hardControlEndFrame) {
      w.hero.isHardControlled = false;
      w.hero.hardControlEndFrame = 0;
      w.hero.lastFhrScaledControlEndFrame = undefined;
    }
  }
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const manaGain = effects ? 0 : w.hero.manaRegenPerSec / 25;
  w.hero.mana = Math.min(usableMaxMana, w.hero.mana + manaGain);
  w.totalManaSupplied += manaGain;
  if (!effects) w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.lifeRegenPerSec / 25);

  stepEnemyAilmentsV4(w, effects);
  if (w.frame % 5 === 0) {
    if (w.build.primaryMasteryId === '3A' || w.build.primaryMasteryId === '3B') {
      w.hero.secondaryResource = Math.max(0, w.hero.secondaryResource - (w.hero.combatEffects?.heatDissipationPct ?? 0) / 100);
    }
    if (w.hero.selfBurnEnabled) {
      const sb = stepSelfBurnFiveFramesV4({
        frame: w.frame, eventSeq: w.nextEventSeq++, authorizedAndInCombat: w.enemies.some((e) => e.life > 0),
        prevState: w.hero.selfBurnState, currentLife: w.hero.life, maxLife: w.hero.maxLife,
        rawSelfDrainStep: w.hero.maxLife * 0.012 * Math.max(0, 1 - (w.hero.combatEffects?.selfBurnDrainReductionPct ?? 0) / 100),
        playerFireResPct: w.hero.effectiveResistances?.[1] ?? 50, baseEnemyFireDotStep: 18,
      });
      w.hero.life = sb.nextLife;
      w.hero.selfBurnState = sb.nextState;
      if (sb.ledgerRecord) w.resourceLedger.push(sb.ledgerRecord);
      if (sb.enemyAreaFireDamage > 0) {
        for (const e of w.enemies) {
          if (e.life <= 0) continue;
          const damage = applySecondaryDamageV4(w, e, sb.enemyAreaFireDamage, 'fire');
          effects?.hits.push({ targetId: e.id, source: 'dot', damage });
        }
      }
    }
  }

  w.persistentObjects = cleanupExpiredPersistentObjectsV4(w.persistentObjects, w.frame, w.terminationsLog);
  const rev = stepDownedRevivalsAndCorpsesV4(w.companions, w.corpses, w.frame);
  w.corpses = rev.activeCorpses;
  for (const uid of rev.revivedUnitUids) {
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: 'sys', parentEventId: null, kind: 'entity_revived', actorId: uid });
  }
}

function needsCorpseV4(w: SimBattleWorldV4, tags: readonly string[], pools: ReturnType<typeof evaluateSkillPoolsV4>) {
  return tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L');
}

function availableCorpseV4(w: SimBattleWorldV4, locks: ReturnType<typeof createFrameResourceLockTableV4>) {
  return w.corpses.find(c => c.consumedByEventSeq === null && w.frame < c.expireFrame && !isResourceLockedInFrameV4(locks, c.corpseUid));
}

export { runPhase1And2ContinuousAndExpiry, needsCorpseV4, availableCorpseV4 };
