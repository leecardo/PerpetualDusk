/**
 * PerpetualDusk V4 · 18 Secondary Masteries & 8 Class Expertises Inheritance Runtime (1/5/10/15)
 * Enforces strict permission boundaries:
 *  - Secondary 8B never grants beast form or Claw base 'C';
 *  - Secondary 1A/1B procs pay independent mana via 10-gate TriggerEngine (low mana skips cleanly);
 *  - Secondary 2B Corpse Explosion competes fairly via FrameResourceLockTable;
 *  - Secondary 8C supports Mercenary collaboration for non-summoner primaries (pauses when downed, never deletes Mercenary).
 */

import type { CombatEventV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import { tryAcquireFrameResourceV4, type FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
import { spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { DEFAULT_MERC_REVIVE_FRAMES_V4, spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';

export function inheritanceContinuousFactorV4(
  milestoneTier: 0 | 1 | 5 | 10 | 15,
  effectiveInhLevel: number,
): number {
  if (milestoneTier === 0 || effectiveInhLevel <= 0) return 0;
  const tierBase = milestoneTier === 15 ? 1.45 : milestoneTier === 10 ? 1.15 : milestoneTier === 5 ? 0.85 : 0.60;
  return tierBase * (1 + Math.min(20, effectiveInhLevel - 1) * 0.03);
}

export function attachSecondaryInheritanceOnInitV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  hasMercenaryRecruited = true,
): void {
  if (!pools.secondaryIdentityUnlocked || pools.inheritanceMilestoneTier === 0) return;
  const inhId = world.build.secondary.inheritanceChoiceId ?? '';
  const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);

  // 1A / 1B Paid Spell Trigger Inheritance (registered onto 10-Gate TriggerEngine!)
  if (inhId === '1a_inh_lightning_proc' || inhId === '1b_inh_evocation') {
    const isLight = inhId === '1a_inh_lightning_proc';
    world.triggers.push({
      triggerId: inhId,
      ownerId: 'hero',
      sourceSlotOrder: 2,
      hook: 'on_effective_hit',
      allowedBases: ['W', 'S', 'B', 'K', 'C'],
      maxDepth: 1,
      personalIcdFrames: pools.inheritanceMilestoneTier >= 10 ? 6 : 10,
      independentManaCost: 14,
      baseChance: pools.inheritanceMilestoneTier >= 10 ? 0.75 : 0.55,
      damageScalar: Math.round(44 * factor),
      element: isLight ? 'light' : 'fire',
    });
  }

  // 1A Mana Shield Inheritance merges into existing Mana Shield cap (<= 0.75)
  if (inhId === '1a_inh_mana_shield') {
    world.hero.manaShieldRatio = Math.min(0.75, world.hero.manaShieldRatio + 0.22 * Math.min(1.5, factor));
    world.hero.manaTacticalFloor = Math.max(world.hero.manaTacticalFloor, 10);
  }

  // 2A Bounded Secondary Undead Squad (max 2 skeletons) or Bone Ward
  if (inhId === '2a_inh_undead' && world.companions.filter((u) => u.category === 'Undead').length === 0) {
    const count = pools.inheritanceMilestoneTier >= 10 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      world.companions.push({
        uid: `sec_undead_${i + 1}`, category: 'Undead', role: 'skeleton_warrior',
        summonCapCost: 1, constructCapCost: 0, state: 'ACTIVE',
        life: Math.round(130 * factor), maxLife: Math.round(130 * factor),
        attackScalar: Math.round(22 * factor), actionIntervalFrames: 16,
        nextActionFrame: 8, reviveEndFrame: null, pos: { x: 1.2, y: 0.4 * i },
      });
    }
  } else if (inhId === '2a_inh_bone_ward' || inhId === '3b_inh_entropy_shield' || inhId === '5b_inh_bastion' || inhId === '8b_inh_stout_hide') {
    world.hero.shield = Math.min(world.hero.maxLife * 0.5, world.hero.shield + Math.round(85 * factor));
  }

  // 5A Secondary Combat Blessing reserves real mana
  if (inhId === '5a_inh_blessing' && !world.hero.activeAuraId) {
    const res = Math.floor(world.hero.maxMana * 0.15);
    world.hero.activeAuraId = 'sec_5a_blessing';
    world.hero.reservedMana = res;
    world.hero.mana = Math.min(world.hero.mana, Math.max(0, world.hero.maxMana - res));
  }

  // Non-summoner + 8C (or Mercenary-enabled setup): spawn independent 1-slot Mercenary (summonCapCost = 0)
  if (hasMercenaryRecruited && world.build.secondary.secondaryMasteryId === '8C' && !world.companions.some((u) => u.category === 'Mercenary')) {
    world.companions.push({
      uid: 'merc#1', category: 'Mercenary', role: 'mercenary',
      summonCapCost: 0, constructCapCost: 0, state: 'ACTIVE',
      life: 320, maxLife: 320, attackScalar: 30, actionIntervalFrames: 15,
      nextActionFrame: 6, reviveEndFrame: null, pos: { x: 1.5, y: -0.5 },
    });
  }
}

function stepPeriodicSecondaryObjectsAnd8C(
  world: SimBattleWorldV4,
  inhId: string,
  factor: number,
  target: SimBattleWorldV4['enemies'][number],
): void {
  // Periodic secondary objects (3A orbit / 5A hammer / 6A sentry / 8A carrier field)
  if (factor > 0 && world.frame % 50 === 10) {
    if (inhId === '3a_inh_orbit_body' || inhId === '5a_inh_hammers' || inhId === '6a_inh_sentry' || inhId === '8a_inh_cataclysm' || inhId === '8a_inh_carrier_field') {
      const kind = inhId === '3a_inh_orbit_body' ? 'orbit' : inhId === '5a_inh_hammers' ? 'hammer' : inhId === '6a_inh_sentry' ? 'sentry' : 'field_dot';
      const carrier = inhId === '8a_inh_carrier_field'
        ? (world.companions.find((u) => u.state === 'ACTIVE')?.uid ?? 'hero')
        : null;
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `sec_${kind}_f${world.frame}`, kind, ownerId: 'hero', carrierId: carrier,
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + 120,
        periodFrames: 20, nextTickFrame: world.frame + 20, maxCountGroup: `sec_${inhId}`, maxGroupInstances: 1,
        element: 'magic', basePulseScalar: Math.round(24 * factor), radius: 4, remainingCharges: null, terminationReason: null,
      }, true, world.terminationsLog);
    }
  }

  // 8C Inheritance collaboration with active Companion OR Mercenary (pauses when downed!)
  if (factor > 0 && (inhId === '8c_inh_focus_order' || inhId === '8c_inh_pack_mend' || inhId === '8c_inh_master_sync') && world.frame % 25 === 0) {
    const activeAllies = world.companions.filter((u) => u.state === 'ACTIVE' && (u.category === 'Beast' || u.category === 'Undead' || u.category === 'Mercenary'));
    if (activeAllies.length > 0) {
      if (inhId === '8c_inh_pack_mend') {
        for (const a of activeAllies) a.life = Math.min(a.maxLife, a.life + Math.round(18 * factor));
      } else {
        target.life = Math.max(0, target.life - Math.round(26 * factor));
      }
    }
  }
}

export function stepSecondaryInheritanceCadenceV4(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  lockTable: FrameResourceLockTableV4,
  events: CombatEventV4[],
  corpsePriorityOrder: 'hero_first' | 'construct_first' = 'hero_first',
): void {
  const target = world.enemies.find((e) => e.life > 0);
  if (!target) return;

  const inhId = pools.secondaryIdentityUnlocked ? (world.build.secondary.inheritanceChoiceId ?? '') : '';
  const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);

  // Same-frame Corpse Contention Protocol (e.g. 6A Death Sentry vs 2B Corpse Explosion)
  const deathSentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
  const heroWantsCorpse = inhId === '2b_inh_corpse_explosion' && (world.cooldownEndFrames['sec_2b_ce'] ?? 0) <= world.frame && world.hero.mana >= 10;
  const sentryWantsCorpse = world.build.primaryMasteryId === '6A' && deathSentries.length > 0 && world.frame % 15 === 0;
  const frameCandidateCorpse = world.corpses.find((c) => c.consumedByEventSeq === null && world.frame < c.expireFrame);

  const tryHeroCorpseExplosion = () => {
    if (!heroWantsCorpse) return;
    const freeCorpse = frameCandidateCorpse;
    if (!freeCorpse) {
      // Stationary add-less boss zero-corpse bounded artificial corpse generation
      if ((world.cooldownEndFrames['sec_2b_art_corpse'] ?? 0) <= world.frame) {
        world.cooldownEndFrames['sec_2b_art_corpse'] = world.frame + 75;
        spawnBattlefieldCorpseV4(world.corpses, `sec_art_f${world.frame}`, 'artificial', world.frame, { x: target.x, y: target.y });
      }
      return;
    }
    const acq = tryAcquireFrameResourceV4(lockTable, freeCorpse.corpseUid, 'hero:corpse_explosion', world.nextEventSeq, '无尸回退主循环');
    if (!acq.acquired) return; // Zero cost paid on contention loss!
    freeCorpse.consumedByEventSeq = world.nextEventSeq++;
    world.hero.mana = Math.max(0, world.hero.mana - 10);
    world.cooldownEndFrames['sec_2b_ce'] = world.frame + 25;
    target.life = Math.max(0, target.life - Math.round(72 * Math.max(0.8, factor)));
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: 'sec_2b_ce', parentEventId: null, kind: 'corpse_locked', actorId: 'hero:corpse_explosion', detail: freeCorpse.corpseUid });
  };

  const tryDeathSentryCorpseConsume = () => {
    if (!sentryWantsCorpse) return;
    const freeCorpse = frameCandidateCorpse;
    if (!freeCorpse) return;
    const sentryId = `${deathSentries[0].uid}:death_sentry`;
    const acq = tryAcquireFrameResourceV4(lockTable, freeCorpse.corpseUid, sentryId, world.nextEventSeq, '基础雷火射击');
    if (!acq.acquired) {
      // Fallback: normal lightning/fire shot with zero corpse cost!
      target.life = Math.max(0, target.life - 24);
      return;
    }
    freeCorpse.consumedByEventSeq = world.nextEventSeq++;
    target.life = Math.max(0, target.life - 68);
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: 'sentry_ce', parentEventId: null, kind: 'corpse_locked', actorId: sentryId, detail: freeCorpse.corpseUid });
  };

  if (corpsePriorityOrder === 'hero_first') {
    tryHeroCorpseExplosion();
    tryDeathSentryCorpseConsume();
  } else {
    tryDeathSentryCorpseConsume();
    tryHeroCorpseExplosion();
  }

  stepPeriodicSecondaryObjectsAnd8C(world, inhId, factor, target);
}

export function ensureMercenaryTimedReviveV4(world: SimBattleWorldV4): void {
  for (const u of world.companions) {
    if (u.category === 'Mercenary' && u.life <= 0 && u.state !== 'DOWNED_IN_PLACE') {
      u.state = 'DOWNED_IN_PLACE';
      u.reviveEndFrame = world.frame + DEFAULT_MERC_REVIVE_FRAMES_V4;
    }
  }
}
