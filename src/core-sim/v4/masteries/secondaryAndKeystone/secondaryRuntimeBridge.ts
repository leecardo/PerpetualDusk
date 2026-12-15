/**
 * PerpetualDusk V4 · Secondary Mastery, Class Expertise & Directed Keystone Runtime Bridge
 */

import type { CombatEventV4 } from '../../contracts/index.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import type { FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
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
  const pools = evaluateSkillPoolsV4(world.build);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(world.build, (world.hero.summonCap - 6) * 20, world.hero.liveArmor);

  world.hero.manaRegenPerSec += passives.resonanceManaRegenFlat;
  world.hero.unitDamageMult = passives.resonanceUnitDamageMult;
  world.hero.lifeRegenPerSec += passives.resonanceLifeRegenFlat;
  world.hero.shield = Math.min(world.hero.maxLife, world.hero.shield + passives.resonanceShieldBonus);

  if (!world.keystoneConfig) {
    world.keystoneConfig = resolveActiveKeystoneConfigV4(world, pools);
  }
  attachSecondaryInheritanceOnInitV4(world, pools, hasMercenaryRecruited);
  sync7Plus8SingleWolfEntityV4(world, pools);
  return passives;
}

export function stepSecondaryFrameHooksV4(
  world: SimBattleWorldV4,
  lockTable: FrameResourceLockTableV4,
  events: CombatEventV4[],
  corpsePriorityOrder: 'hero_first' | 'construct_first' = 'hero_first',
): void {
  const pools = evaluateSkillPoolsV4(world.build);
  ensureMercenaryTimedReviveV4(world);
  sync7Plus8SingleWolfEntityV4(world, pools);
  stepSecondaryInheritanceCadenceV4(world, pools, lockTable, events, corpsePriorityOrder);
}

export function decorateActionWithDirectedKeystoneV4(
  world: SimBattleWorldV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
): CreateActionParamsV4 {
  const pools = evaluateSkillPoolsV4(world.build);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(world.build, (world.hero.summonCap - 6) * 20, world.hero.liveArmor);
  const boostedDraft: CreateActionParamsV4 = {
    ...draft,
    routeMultiplier: draft.routeMultiplier * (1 + passives.resonanceIncDamage + Math.min(0.45, passives.transmutedFlatDamageScalar / 250)),
  };
  return applyDirectedKeystoneOnActionV4(world, pools, boostedDraft, events);
}
