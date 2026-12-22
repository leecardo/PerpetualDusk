import type { CombatEventV4 } from '../contracts/index.js';
import { stepSelfBurnFiveFramesV4 } from '../math/selfBurnAndReflect.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { computeSlotCrossSynergyMultiplierV44, type evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { type createFrameResourceLockTableV4, isResourceLockedInFrameV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  resolveSubEntityDamageAgainstEnemyV4,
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

function stepActiveCompanionsPhase8V44(world: SimBattleWorldV4, shellEffects?: IndependentEffectsV4): void {
  const qSyn = computeSlotCrossSynergyMultiplierV44(world.build, 'Q');
  const markRes = evaluateWorldSecondaryPassivesV43(world).resonanceDetail.markedTargetInc;
  for (const unit of world.companions) {
    if (shellEffects && unit.category === 'Mercenary') continue;
    if (unit.state !== 'ACTIVE' || world.frame < unit.nextActionFrame) continue;
    const tgt = world.enemies.find((e) => e.life > 0);
    if (!tgt) continue;
    unit.nextActionFrame = world.frame + unit.actionIntervalFrames;
    const markBonus = (unit.category === 'Beast' && tgt.markedPrey) ? 1.18 * (1 + markRes) : (tgt.markedPrey ? (1 + markRes) : 1.0);
    const isPriQUnit =
      (world.build.primaryMasteryId === '2A' && unit.category === 'Undead' && !unit.uid.startsWith('sec_undead_')) ||
      (world.build.primaryMasteryId === '8C' && unit.category === 'Beast' && unit.uid !== 'keystone_single_wolf_78');
    const rawUnitDmg = unit.attackScalar * (world.hero.unitDamageMult || 1) * markBonus * (isPriQUnit ? qSyn : 1);
    const unitPen = unit.category === 'Mercenary' ? unit.sourcePenetration : (unit.sourcePenetration ?? world.hero.sourcePenetration);
    const effUnitDmg = resolveSubEntityDamageAgainstEnemyV4(
      world, tgt, rawUnitDmg, unit.attackElement ?? 'phys', unitPen, unit.category !== 'Mercenary',
    );
    shellEffects?.hits.push({ targetId: tgt.id, source: 'companion', damage: Math.min(tgt.life, effUnitDmg) });
    tgt.life = Math.max(0, tgt.life - effUnitDmg);
  }
}

export { runPhase1And2ContinuousAndExpiry, needsCorpseV4, availableCorpseV4, stepActiveCompanionsPhase8V44 };
