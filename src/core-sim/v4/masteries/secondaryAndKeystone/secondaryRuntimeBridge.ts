/**
 * PerpetualDusk V4.4 · Secondary Mastery, 78-Resonance Differentiated Bridge & Directed Keystone Runtime Bridge
 */

import type { CombatEventV4, FourAttrMapV41 } from '../../contracts/index.js';
import type { FourAttributesV4 } from '../../progression/attributesAndCommand.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import type { FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
import {
  computeHeroSummonMultipliersV43,
  syncActiveCompanionStatsOnLoadoutChangeV43,
} from '../../runtime/summonSyncV43.js';
import {
  applyDirectedKeystoneOnActionV4,
  resolveActiveKeystoneConfigV4,
  stepDirectedKeystoneUpkeepPulseV43,
  sync7Plus8SingleWolfEntityV4,
} from './directedKeystoneRuntime.js';
import {
  computeActionMatchedResonanceIncV44,
  computePersistentObjectResonancePulseMultV44,
} from './resonanceProfiles78V44.js';
import {
  applyIdempotentResonanceWorldDeltasV44,
  purgeRevokedSecondaryEntitiesAndAurasV44,
} from './resonanceWorldSyncV44.js';
import {
  attachSecondaryInheritanceOnInitV4,
  ensureMercenaryTimedReviveV4,
  refreshInheritanceGearBonusesV4,
  stepSecondaryInheritanceCadenceV4,
} from './secondaryInheritanceRuntime.js';
import {
  evaluateSecondaryResonanceAndTransmuteV4,
  type EvaluatedSecondaryPassiveBonusesV4,
} from './secondaryResonanceAndTransmute.js';

export function extractPermGearFromFinalStatsV43(
  finalPermStats: FourAttrMapV41 | undefined,
  allocated: FourAttributesV4,
): FourAttributesV4 | undefined {
  if (!finalPermStats) return undefined;
  return {
    str: Math.max(0, finalPermStats.str - (10 + allocated.str)),
    dex: Math.max(0, finalPermStats.dex - (10 + allocated.dex)),
    vit: Math.max(0, finalPermStats.vit - (10 + allocated.vit)),
    ene: Math.max(0, finalPermStats.ene - (10 + allocated.ene)),
  };
}

export function evaluateWorldSecondaryPassivesV43(world: SimBattleWorldV4): EvaluatedSecondaryPassiveBonusesV4 {
  const permArmor = Math.max(world.hero.liveArmor || 0, 360 + Math.max(0, world.build.level - 1) * 14);
  const cmdPerm =
    typeof world.hero.commandPerm === 'number' && Number.isFinite(world.hero.commandPerm)
      ? Math.max(0, world.hero.commandPerm)
      : Math.max(0, (world.hero.summonCap - 6) * 20);
  const permGear = extractPermGearFromFinalStatsV43(world.hero.finalPermStats, world.build.allocatedAttributes);
  return evaluateSecondaryResonanceAndTransmuteV4(
    world.build,
    cmdPerm,
    permArmor,
    {
      permGear,
      fcr: world.hero.globalFcrPct,
      ias: (world.hero.globalIasPct ?? 0) + (world.hero.mainHandLocalIasPct ?? 0),
      deploySpeed: world.hero.deploySpeedPct ?? 0,
      weaponMass: world.hero.weaponMainPhys,
    },
  );
}

export function refreshWorldSecondaryStateV44(
  world: SimBattleWorldV4,
  freshStatsReset = false,
): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const passives = evaluateWorldSecondaryPassivesV43(world);
  applyIdempotentResonanceWorldDeltasV44(world, passives, freshStatsReset);
  purgeRevokedSecondaryEntitiesAndAurasV44(world, pools);
  refreshInheritanceGearBonusesV4(world, pools);
  world.keystoneConfig = resolveActiveKeystoneConfigV4(world, pools);
  sync7Plus8SingleWolfEntityV4(world, pools);
  computeHeroSummonMultipliersV43(world);
  if (world.companions.some((u) => u.category === 'Beast' || u.category === 'Undead')) {
    syncActiveCompanionStatsOnLoadoutChangeV43(world);
  }
  return passives;
}

export function bootstrapSecondaryAndKeystoneWorldV4(
  world: SimBattleWorldV4,
  hasMercenaryRecruited = true,
): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  if (!world.keystoneConfig) {
    world.keystoneConfig = resolveActiveKeystoneConfigV4(world, pools);
  }
  attachSecondaryInheritanceOnInitV4(world, pools, hasMercenaryRecruited);
  const passives = evaluateWorldSecondaryPassivesV43(world);
  applyIdempotentResonanceWorldDeltasV44(world, passives, false);
  computeHeroSummonMultipliersV43(world);
  if (passives.unitLifeSurvivalBonus > 0 || passives.resonanceDetail.unitLifeBonus > 0) {
    const mult = (1 + Math.min(0.35, passives.unitLifeSurvivalBonus / 100)) * (1 + passives.resonanceDetail.unitLifeBonus);
    world.companions = world.companions.map((u) => {
      if (u.category !== 'Mercenary') return u;
      const nextMax = Math.round(u.maxLife * mult);
      return { ...u, maxLife: nextMax, life: nextMax };
    });
  }
  if (world.companions.some((u) => u.category === 'Beast' || u.category === 'Undead')) {
    syncActiveCompanionStatsOnLoadoutChangeV43(world);
  }
  sync7Plus8SingleWolfEntityV4(world, pools);
  return passives;
}

export function evaluateWorldPersistentResonanceMultV44(
  world: SimBattleWorldV4,
  kind: 'field_hit' | 'field_dot' | 'orbit' | 'hammer' | 'sentry' | 'trap' | 'mine' | 'delayed_sigil',
): number {
  const passives = evaluateWorldSecondaryPassivesV43(world);
  return computePersistentObjectResonancePulseMultV44(passives.resonanceDetail, kind);
}

export function stepSecondaryFrameHooksV4(
  world: SimBattleWorldV4,
  lockTable: FrameResourceLockTableV4,
  events: CombatEventV4[],
  corpsePriorityOrder: 'hero_first' | 'construct_first' = 'hero_first',
): void {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  ensureMercenaryTimedReviveV4(world);
  sync7Plus8SingleWolfEntityV4(world, pools);
  stepSecondaryInheritanceCadenceV4(world, pools, lockTable, events, corpsePriorityOrder);
  stepDirectedKeystoneUpkeepPulseV43(world, pools, events);
}

export function applySecondaryPassivesToActionDraftV43(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
): CreateActionParamsV4 {
  const passives = evaluateWorldSecondaryPassivesV43(world);
  const rd = passives.resonanceDetail;
  let borrowedBoost = 0;
  if (draft.slot === 'Q' && (world.hero.pendingBorrowedResourceQBoost ?? 0) > 0) {
    borrowedBoost = world.hero.pendingBorrowedResourceQBoost ?? 0;
    world.hero.pendingBorrowedResourceQBoost = 0;
    world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 1);
  }
  const tgt = world.enemies.find((e) => e.id === draft.targetId && e.life > 0) ?? world.enemies.find((e) => e.life > 0);
  const matchedResInc = computeActionMatchedResonanceIncV44({
    res: rd,
    baseKind: draft.baseKind,
    tags: draft.tags,
    targetMarkedPrey: Boolean(tgt?.markedPrey),
    heroLowLife: world.hero.life < world.hero.maxLife * 0.50,
    targetExecRange: Boolean(tgt && tgt.life < tgt.maxLife * 0.35),
  });
  const nextProjCfg = draft.projectileConfig && rd.pierceCountBonus > 0
    ? { ...draft.projectileConfig, pierce: draft.projectileConfig.pierce + rd.pierceCountBonus }
    : draft.projectileConfig;
  return {
    ...draft,
    projectileConfig: nextProjCfg,
    limitedChainBonus: Math.min(2, passives.limitedChainBonus + rd.limitedChainBonus),
    routeMultiplier:
      draft.routeMultiplier *
      (1 + matchedResInc + Math.min(0.45, passives.transmutedFlatDamageScalar / 250)) *
      (1 + borrowedBoost),
  };
}

export function applyDirectedKeystoneToActionDraftV43(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
): CreateActionParamsV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  return applyDirectedKeystoneOnActionV4(world, pools, draft, events);
}

export function decorateActionWithDirectedKeystoneV4(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
): CreateActionParamsV4 {
  return applyDirectedKeystoneToActionDraftV43(world, applySecondaryPassivesToActionDraftV43(world, draft), events);
}
