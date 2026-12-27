/**
 * PerpetualDusk V4 · Declarative Mastery Runtime Handler Contract
 * Keeps frameStepper & tacticsEngine 100% generic (zero hardcoded mastery switches).
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/frameStepper.js';

export interface MasteryTacticsHintV4 {
  readonly forcedSlot?: PrimarySlotIdV4;
  readonly holdForMana?: boolean;
  readonly targetCorpseUid?: string | null;
  readonly reason: string;
}

export interface PrimaryMasteryRuntimeHandlerV4 {
  readonly masteryId: string;
  decideTacticsOverride?(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isSlotAffordableAndReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null;

  customizeActionCreate?(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
    events: CombatEventV4[],
  ): CreateActionParamsV4 | 'handled_instant';

  onEffectiveSegmentHit?(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void | 'on_ailment_catalysis';
}
