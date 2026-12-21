/**
 * PerpetualDusk V4 · Secondary Mastery, Class Expertise & Directed Keystone Runtime Bridge
 */

import type { CombatEventV4 } from '../../contracts/index.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import type { FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
import { computeHeroSummonMultipliersV43 } from '../../runtime/summonSyncV43.js';
import {
  applyDirectedKeystoneOnActionV4,
  resolveActiveKeystoneConfigV4,
  sync7Plus8SingleWolfEntityV4,
} from './directedKeystoneRuntime.js';
import {
  attachSecondaryInheritanceOnInitV4,
  ensureMercenaryTimedReviveV4,
  stepSecondaryInheritanceCadenceV4,
} from './secondaryInheritanceRuntime.js';
import {
  evaluateSecondaryResonanceAndTransmuteV4,
  type EvaluatedSecondaryPassiveBonusesV4,
} from './secondaryResonanceAndTransmute.js';

export function bootstrapSecondaryAndKeystoneWorldV4(
  world: SimBattleWorldV4,
  hasMercenaryRecruited = true,
): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const permArmor = 360 + Math.max(0, world.build.level - 1) * 14;
  const cmdPerm = world.hero.commandPerm ?? Math.max(0, (world.hero.summonCap - 6) * 20);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(
    world.build,
    cmdPerm,
    permArmor,
    { fcr: world.hero.globalFcrPct, ias: world.hero.globalIasPct, weaponMass: world.hero.weaponMainPhys },
  );

  world.hero.manaRegenPerSec += passives.resonanceManaRegenFlat;
  computeHeroSummonMultipliersV43(world);
  world.hero.lifeRegenPerSec += passives.resonanceLifeRegenFlat;
  world.hero.shield = Math.min(world.hero.maxLife, world.hero.shield + passives.resonanceShieldBonus);
  if (passives.stage3ConversionEdges.length > 0) {
    world.hero.stage3Conversions = [...passives.stage3ConversionEdges];
  }
  if (passives.pressureMitigationBonus > 0) {
    world.hero.physDrPct = Math.min(0.50, (world.hero.physDrPct ?? 0) + passives.pressureMitigationBonus);
  }

  if (!world.keystoneConfig) {
    world.keystoneConfig = resolveActiveKeystoneConfigV4(world, pools);
  }
  attachSecondaryInheritanceOnInitV4(world, pools, hasMercenaryRecruited);
  if (passives.transmutedProcChanceBonus > 0 && world.triggers.length > 0) {
    const bonus = Math.min(0.25, passives.transmutedProcChanceBonus / 100);
    world.triggers = world.triggers.map((t) => ({ ...t, baseChance: Math.min(0.95, t.baseChance + bonus) }));
  }
  if (passives.unitLifeSurvivalBonus > 0) {
    const mult = 1 + Math.min(0.35, passives.unitLifeSurvivalBonus / 100);
    world.companions = world.companions.map((u) => {
      if (u.category !== 'Mercenary') return u;
      const nextMax = Math.round(u.maxLife * mult);
      return { ...u, maxLife: nextMax, life: nextMax };
    });
  }
  sync7Plus8SingleWolfEntityV4(world, pools);
  return passives;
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
}

export function decorateActionWithDirectedKeystoneV4(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
): CreateActionParamsV4 {
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const permArmor = 360 + Math.max(0, world.build.level - 1) * 14;
  const cmdPerm = world.hero.commandPerm ?? Math.max(0, (world.hero.summonCap - 6) * 20);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(
    world.build,
    cmdPerm,
    permArmor,
    { fcr: world.hero.globalFcrPct, ias: world.hero.globalIasPct, weaponMass: world.hero.weaponMainPhys },
  );
  const boostedDraft: CreateActionParamsV4 = {
    ...draft,
    limitedChainBonus: passives.limitedChainBonus,
    routeMultiplier: draft.routeMultiplier * (1 + passives.resonanceIncDamage + Math.min(0.45, passives.transmutedFlatDamageScalar / 250)),
  };
  return applyDirectedKeystoneOnActionV4(world, pools, boostedDraft, events);
}
