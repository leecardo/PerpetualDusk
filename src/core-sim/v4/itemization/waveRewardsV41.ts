import type { DifficultyTierV4, WaveLootContextV42 } from '../contracts/index.js';
import type { V41SessionState } from './intentPlannerV41.js';
import type { StashAndCombatIntentV41, WaveLootFilterSpecV41 } from './stashAndCombatIntentsV41.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { HELL_WT0_WAYPOINT_BOSS_EQUIP_PCT_V491, isHellWt0ScopedLootContextV491 } from './lootBalancePolicyV44.js';

type Wave = Extract<StashAndCombatIntentV41, { kind: 'settle_wave_loot_v41' }>;
type Result = { next?: V41SessionState; errorCode?: string };

export interface WaveRewardsResultV41 {
  readonly goldGain: number;
  readonly dustGain: number;
  readonly shardGain: number;
  readonly emberGain: number;
  readonly rollEquipmentDrop: boolean;
  readonly rollMaterialDrop: boolean;
}

export interface SingleWaveRewardParamsV42 {
  readonly difficulty?: DifficultyTierV4;
  readonly areaLevel: number;
  readonly isBoss: boolean;
  readonly playersCount: number;
  readonly rollByte: number;
  readonly lootContextV42?: WaveLootContextV42;
  readonly guaranteedFixedEmbers?: number;
}

export function waveRewardsV41(level: number, boss: boolean, players: number, roll: number): WaveRewardsResultV41 {
  return {
    goldGain: Math.round((20 + level * 12 + (roll % 25)) * (1 + (Math.max(1, players) - 1) * 0.25)),
    dustGain: boss ? 4 : roll % 3 === 0 ? 1 : 0,
    shardGain: boss ? 2 : roll % 5 === 0 ? 1 : 0,
    emberGain: boss && level >= 45 ? 1 : 0,
    rollEquipmentDrop: roll % 100 < (boss ? 42 : 20),
    rollMaterialDrop: boss ? roll % 100 < 55 : ((Math.abs(Math.trunc(roll)) * 37 + Math.max(1, Math.trunc(level)) * 13) % 100) >= 92,
  };
}

// Frozen single-wave reward entry point shared by online (v4.2.0.10) and offline (v4.2.0.12) settlement.
export function waveRewardsForContextV42(params: SingleWaveRewardParamsV42): WaveRewardsResultV41 {
  const level = Math.max(1, Math.floor(params.areaLevel));
  const base = waveRewardsV41(level, params.isBoss, params.playersCount, params.rollByte);
  const ctx = params.lootContextV42;
  if (!ctx) return base;
  if (ctx.sourceKind === 'realm') {
    return { ...base, emberGain: 0 };
  }
  const fixedGuarantee = Math.max(0, Math.floor(Number(params.guaranteedFixedEmbers) || 0));
  const emberGain = fixedGuarantee > 0 ? Math.max(base.emberGain, fixedGuarantee) : base.emberGain;
  if (ctx.sourceKind === 'expedition' && params.isBoss) {
    const hi = level >= 40;
    const repeatMult = typeof ctx.repeatExpeditionBossMultV491 === 'number'
      && ctx.repeatExpeditionBossMultV491 > 0 && ctx.repeatExpeditionBossMultV491 < 1
      ? ctx.repeatExpeditionBossMultV491
      : 1;
    const isRepeat = repeatMult < 1;
    const baseEquipThreshold = hi ? 30 : 22;
    const effEquipThreshold = isRepeat ? Math.max(1, Math.round(baseEquipThreshold * repeatMult)) : baseEquipThreshold;
    return {
      ...base,
      dustGain: (hi ? 1 : 0) + (params.rollByte % 2 === 0 ? 1 : 0),
      shardGain: params.rollByte % (hi ? 3 : 5) === 0 ? 1 : 0,
      emberGain: isRepeat ? 0 : emberGain,
      rollEquipmentDrop: params.rollByte % 100 < effEquipThreshold,
    };
  }
  if (ctx.sourceKind === 'waypoint' && params.isBoss && isHellWt0ScopedLootContextV491(params.difficulty, ctx)) {
    return {
      ...base,
      emberGain,
      rollEquipmentDrop: params.rollByte % 100 < HELL_WT0_WAYPOINT_BOSS_EQUIP_PCT_V491,
    };
  }
  return { ...base, emberGain };
}

export function buildSingleWaveLootIntentV42(params: SingleWaveRewardParamsV42 & {
  readonly expectedRev: number;
  readonly claimId: number;
  readonly lootFilter?: WaveLootFilterSpecV41;
}): Wave {
  const areaLevel = Math.max(1, Math.floor(params.areaLevel));
  const rewards = waveRewardsForContextV42(params);
  return {
    kind: 'settle_wave_loot_v41',
    expectedRev: params.expectedRev,
    claimId: params.claimId,
    areaLevel,
    ...rewards,
    isBossEncounter: params.isBoss,
    ...(params.lootFilter ? { lootFilter: params.lootFilter } : {}),
    ...(params.lootContextV42 ? { lootContextV42: params.lootContextV42 } : {}),
  };
}

function offlineRareAssetsV47(s: V41SessionState): number {
  const uniques = (items: typeof s.inventory) => items.reduce((n, item) => n + Number(item.rarity === 'unique'), 0);
  return (s.wallet.miasmaEssence ?? 0) + (s.wallet.stygianSigil ?? 0) + (s.wallet.relics?.length ?? 0)
    + uniques(s.inventory) + uniques(s.stash ?? []);
}
// Each CAS contains a prefix of whole waves. Never consume time past the wave that filled storage.
export function settleTimedWavesV41(cur: V41SessionState, intent: Wave, magicFind: number,
  apply: (state: V41SessionState, wave: Wave, mf: number, ordinal: number) => Result): Result {
  const plan = intent.offlinePlan!;
  if (plan.snapshotV42) return { errorCode: 'OFFLINE_CROSS_STORE_REQUIRED' };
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
  const previous = cur.offlinePlan?.firstClaimId === plan.firstClaimId ? cur.offlinePlan.claimDropsV47 : undefined;
  const added = waves - (plan.waves ?? 0);
  const claimDropsV47 = added > 0 ? {
    waves: (previous?.waves ?? 0) + added,
    count: (previous?.count ?? 0) + Math.max(0, offlineRareAssetsV47(state) - offlineRareAssetsV47(cur)),
    includesFinalWave: pace.boss,
  } : previous;
  return { next: { ...state, claimWatermark: intent.claimId,
    offlinePlan: { ...plan, waves, elapsed, claimDropsV47, done: partial ? plan.done - 1 : plan.done } } };
}
