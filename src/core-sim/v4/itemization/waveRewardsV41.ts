import type { V41SessionState } from './intentPlannerV41.js';
import type { StashAndCombatIntentV41 } from './stashAndCombatIntentsV41.js';
import { drawFloat01V4 } from '../foundation/rng.js';

type Wave = Extract<StashAndCombatIntentV41, { kind: 'settle_wave_loot_v41' }>;
type Result = { next?: V41SessionState; errorCode?: string };
export function waveRewardsV41(level: number, boss: boolean, players: number, roll: number) {
  return {
    goldGain: Math.round((20 + level * 12 + (roll % 25)) * (1 + (Math.max(1, players) - 1) * 0.25)),
    dustGain: boss ? 4 : roll % 3 === 0 ? 1 : 0,
    shardGain: boss ? 2 : roll % 5 === 0 ? 1 : 0,
    emberGain: boss && level >= 45 ? 1 : 0,
    rollEquipmentDrop: roll % 100 < (boss ? 42 : 20),
    rollMaterialDrop: boss ? roll % 100 < 55 : roll % 100 >= 92,
  };
}

// Each CAS contains a prefix of whole waves. Never consume time past the wave that filled storage.
export function settleTimedWavesV41(cur: V41SessionState, intent: Wave, magicFind: number,
  apply: (state: V41SessionState, wave: Wave, mf: number, ordinal: number) => Result): Result {
  const plan = intent.offlinePlan!;
  const pace = plan.pace!;
  if (!Number.isSafeInteger(intent.claimId) || intent.claimId !== cur.claimWatermark + 1 ||
      !Number.isFinite(pace.ticks) || pace.ticks < 25 || !(pace.carry >= 0 && pace.carry < pace.ticks) ||
      !Number.isSafeInteger(plan.seconds) || plan.seconds < 1 || plan.seconds > 259200 ||
      !Number.isInteger(plan.batches) || plan.batches < 1 || plan.batches > 12 ||
      !Number.isInteger(plan.done) || plan.done < 1 || plan.done > plan.batches) return { errorCode: 'INVALID_OFFLINE_PLAN' };
  const end = Math.floor(plan.seconds * plan.done / plan.batches);
  const target = Math.floor((end * 25 + pace.carry) / pace.ticks);
  let state = cur;
  let waves = plan.waves ?? 0;
  if (!Number.isInteger(waves) || waves < 0 || waves > target) return { errorCode: 'INVALID_OFFLINE_PREFIX' };
  while (waves < target) {
    const draw = drawFloat01V4(state.runtime.rng, 'lootAndForge');
    // Preserve the one guaranteed introductory drop for a fresh, unsampled wallet.
    const first = !pace.sampled && waves === 0 && cur.claimWatermark === 0;
    const rewards = waveRewardsV41(plan.areaLevel, pace.boss, pace.players, first ? 10 : Math.floor(draw.value * 100));
    const result = apply(first ? state : { ...state, runtime: { ...state.runtime, rng: draw.streams } },
      { ...intent, ...rewards, isBossEncounter: pace.boss }, magicFind, waves + 1);
    if (!result.next) {
      if (result.errorCode !== 'STASH_CAPACITY_FULL' || state === cur) return result;
      break;
    }
    state = result.next;
    waves++;
  }
  const partial = waves < target;
  const elapsed = partial ? Math.ceil((waves * pace.ticks - pace.carry) / 25) : end;
  return { next: { ...state, claimWatermark: intent.claimId,
    offlinePlan: { ...plan, waves, elapsed, done: partial ? plan.done - 1 : plan.done } } };
}
