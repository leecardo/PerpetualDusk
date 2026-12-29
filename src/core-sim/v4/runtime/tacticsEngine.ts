/**
 * PerpetualDusk V4 · Parameterized 4-Step Default Tactics Pipeline (Zero Per-Pair Custom Scripts)
 * Step 1: Legality & Contention Filter -> Step 2: Survival & Restart Reserve Protection ->
 * Step 3: Core Roster/Field Recovery & Build/Spend Choice -> Step 4: Degradation & Finite Wake Assertion.
 */

import type { PrimarySlotIdV4, SkillSlotSpecV4 } from '../contracts/index.js';
import type { FrameResourceLockTableV4 } from './contentionLock.js';
import { isResourceLockedInFrameV4 } from './contentionLock.js';
import type { BattlefieldCorpseV4, CompanionEntityV4 } from './unitsAndCorpses.js';
import { computeUsedSummonCapacityV4 } from './unitsAndCorpses.js';

export const MAX_LEGAL_WAIT_WAKE_FRAMES_V4 = 250;

export interface TacticsPolicyV4 {
  readonly slotPriority: readonly PrimarySlotIdV4[];
  readonly manaReserveFloor: number;
  readonly lifeSafetyRatio: number;
  readonly boneEmergencyReserve: number;
  readonly heatTrimThreshold: number;
  readonly targetMode: 'nearest' | 'elite_first' | 'dense_cluster' | 'marked_prey';
  readonly enableLowLifePayStop: boolean;
}

export const DEFAULT_TACTICS_POLICY_V4: TacticsPolicyV4 = Object.freeze<TacticsPolicyV4>({
  slotPriority: ['T', 'Q', 'U', 'P'],
  manaReserveFloor: 0,
  lifeSafetyRatio: 0.30,
  boneEmergencyReserve: 1,
  heatTrimThreshold: 82,
  targetMode: 'elite_first',
  enableLowLifePayStop: true,
});

export interface TacticsDecisionContextV4 {
  readonly frame: number;
  readonly life: number;
  readonly maxLife: number;
  readonly mana: number;
  readonly usableMaxMana: number;
  readonly manaRegenPerSec: number;
  readonly secondaryResource: number; // e.g. ferocity, bone_stock, astral_heat, aim, phoenix_charges
  readonly secondaryResourceMax: number;
  readonly primaryMasteryId: string;
  readonly slots: Readonly<Record<PrimarySlotIdV4, SkillSlotSpecV4>>;
  readonly slotUnlocked: Readonly<Record<PrimarySlotIdV4, boolean>>;
  readonly cooldownEndFrames: Readonly<Record<string, number>>;
  readonly summonCap: number;
  readonly desiredSummonCapUsed: number;
  readonly desiredPersistentFieldCount: number;
  readonly activePersistentFieldCount: number;
  readonly companions: readonly CompanionEntityV4[];
  readonly corpses: readonly BattlefieldCorpseV4[];
  readonly actionReady?: (slot: PrimarySlotIdV4) => boolean;
  readonly qNeedsCorpse?: boolean;
  readonly lockTable: FrameResourceLockTableV4;
  readonly enemies: readonly { id: string; x: number; y: number; isEliteOrBoss?: boolean; markedPrey?: boolean; life: number }[];
  readonly policy?: Partial<TacticsPolicyV4>;
}

export interface TacticsDecisionOutcomeV4 {
  readonly chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | 'wait_bounded';
  readonly targetEnemyId: string | null;
  readonly targetCorpseUid: string | null;
  readonly nextWakeFrame: number;
  readonly decisionReason: string;
}

function selectTargetEnemyId(
  enemies: TacticsDecisionContextV4['enemies'],
  mode: TacticsPolicyV4['targetMode'],
): string | null {
  const alive = enemies.filter((e) => e.life > 0);
  if (alive.length === 0) return null;
  const clusterScore = (target: (typeof alive)[number]): number =>
    alive.reduce((cnt, o) => cnt + (Math.hypot(o.x - target.x, o.y - target.y) <= 3.5 ? 1 : 0), 0);
  const sorted = [...alive].sort((a, b) => {
    if (mode === 'marked_prey' && Boolean(a.markedPrey) !== Boolean(b.markedPrey)) {
      return a.markedPrey ? -1 : 1;
    }
    if (mode === 'dense_cluster') {
      const ca = clusterScore(a);
      const cb = clusterScore(b);
      if (ca !== cb) return cb - ca;
    }
    if (mode === 'elite_first' && Boolean(a.isEliteOrBoss) !== Boolean(b.isEliteOrBoss)) {
      return a.isEliteOrBoss ? -1 : 1;
    }
    const da = Math.hypot(a.x, a.y);
    const db = Math.hypot(b.x, b.y);
    return (da - db) || (a.id < b.id ? -1 : 1);
  });
  return sorted[0].id;
}

function findAvailableUnlockedCorpse(
  corpses: readonly BattlefieldCorpseV4[],
  lockTable: FrameResourceLockTableV4,
  frame: number,
): string | null {
  for (const c of corpses) {
    if (c.consumedByEventSeq !== null || frame >= c.expireFrame) continue;
    if (!isResourceLockedInFrameV4(lockTable, c.corpseUid)) return c.corpseUid;
  }
  return null;
}

function resolveStep4FallbackOrWake(
  ctx: TacticsDecisionContextV4,
  targetEnemyId: string,
): TacticsDecisionOutcomeV4 {
  if (ctx.slots.P.manaCost === 0 && (ctx.cooldownEndFrames[ctx.slots.P.skillId] ?? 0) <= ctx.frame) {
    return { chosenSlot: 'P', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step4_zero_cost_P' };
  }
  const cheapestMana = Math.min(ctx.slots.P.manaCost, ctx.slotUnlocked.Q ? ctx.slots.Q.manaCost : Infinity);
  const regenFrames = ctx.manaRegenPerSec > 0
    ? Math.ceil(((cheapestMana - ctx.mana) / ctx.manaRegenPerSec) * 25)
    : Infinity;
  const activeCdDeltas = (['P', 'Q', 'T', 'U'] as const)
    .filter((s) => ctx.slotUnlocked[s])
    .map((s) => (ctx.cooldownEndFrames[ctx.slots[s].skillId] ?? 0) - ctx.frame)
    .filter((d) => d > 0);
  const earliestCd = activeCdDeltas.length > 0 ? Math.min(...activeCdDeltas) : Infinity;
  const wakeDelta = Math.min(regenFrames, earliestCd);
  if (Number.isFinite(wakeDelta) && wakeDelta >= 1 && wakeDelta <= MAX_LEGAL_WAIT_WAKE_FRAMES_V4) {
    return {
      chosenSlot: 'wait_bounded',
      targetEnemyId,
      targetCorpseUid: null,
      nextWakeFrame: ctx.frame + wakeDelta,
      decisionReason: 'step4_bounded_wait_with_guaranteed_wake',
    };
  }
  return { chosenSlot: 'basic_fallback', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step4_anti_deadlock_basic_strike' };
}

export function decideHeroDefaultTacticsV4(ctx: TacticsDecisionContextV4): TacticsDecisionOutcomeV4 {
  const policy: TacticsPolicyV4 = { ...DEFAULT_TACTICS_POLICY_V4, ...(ctx.policy ?? {}) };
  const targetEnemyId = selectTargetEnemyId(ctx.enemies, policy.targetMode);
  if (!targetEnemyId) {
    return { chosenSlot: 'wait_bounded', targetEnemyId: null, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'no_alive_enemy' };
  }

  const isSlotReady = (slot: PrimarySlotIdV4): boolean => {
    if (!ctx.slotUnlocked[slot]) return false;
    const sk = ctx.slots[slot];
    if ((ctx.cooldownEndFrames[sk.skillId] ?? 0) > ctx.frame) return false;
    const lifeRatio = ctx.life / Math.max(1, ctx.maxLife);
    if ((sk.lifeCost ?? 0) > 0 && policy.enableLowLifePayStop && lifeRatio <= policy.lifeSafetyRatio) return false;
    if (ctx.actionReady) return ctx.actionReady(slot);
    const minRemainingMana = slot === 'P' ? 0 : policy.manaReserveFloor;
    return ctx.mana >= sk.manaCost && (ctx.mana - sk.manaCost) >= minRemainingMana;
  };

  // Step 2: Thermal trim / Downed beast emergency revival
  const pTagsT = ctx.slots.T.components[0]?.tags ?? [];
  if (pTagsT.includes('heat_trim') && ctx.secondaryResource >= policy.heatTrimThreshold && isSlotReady('T')) {
    return { chosenSlot: 'T', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step2_thermal_trim' };
  }
  if (pTagsT.includes('beast_revive') && ctx.companions.some((u) => u.category === 'Beast' && u.state === 'DOWNED_IN_PLACE') && isSlotReady('T')) {
    return { chosenSlot: 'T', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step2_active_beast_revive' };
  }

  // Step 3a: Summon zero-army restart & roster replenishment (e.g. 2A Undead Command)
  const usedSummon = computeUsedSummonCapacityV4(ctx.companions);
  if (ctx.primaryMasteryId === '2A' && usedSummon < ctx.desiredSummonCapUsed) {
    if (ctx.secondaryResource <= 0 && isSlotReady('P')) {
      return { chosenSlot: 'P', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_zero_bone_restart_P' };
    }
    if (ctx.secondaryResource > 0 && isSlotReady('Q')) {
      return { chosenSlot: 'Q', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_replenish_undead_Q' };
    }
  }

  // Step 3b: Persistent field coverage recovery (e.g. 8A Natural Cataclysm)
  if (ctx.desiredPersistentFieldCount > 0 && ctx.activePersistentFieldCount < ctx.desiredPersistentFieldCount) {
    if (isSlotReady('Q')) return { chosenSlot: 'Q', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_rebuild_field_Q' };
    if (isSlotReady('P')) return { chosenSlot: 'P', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_rebuild_field_P' };
  }

  // Step 3c: Corpse-consuming Q check with contention lock awareness & add-less boss corpse-gen fallback
  const qTags = ctx.slots.Q.components[0]?.tags ?? [];
  const qNeedsCorpse = ctx.qNeedsCorpse ?? qTags.includes('corpse_consume');
  const freeCorpse = qNeedsCorpse ? findAvailableUnlockedCorpse(ctx.corpses, ctx.lockTable, ctx.frame) : null;
  if (qNeedsCorpse && !freeCorpse) {
    if ((ctx.slots.T.components[0]?.tags ?? []).includes('corpse_gen') && isSlotReady('T')) {
      return { chosenSlot: 'T', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_boss_generate_corpse_T' };
    }
    if (isSlotReady('P')) {
      return { chosenSlot: 'P', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_no_corpse_fallback_P' };
    }
  }

  // Step 3d: Secondary resource spend gate (e.g. 8B ferocity >= max -> Q, else P builder)
  const qSpendsSec = qTags.some((t) => t.endsWith('_spend'));
  if (qSpendsSec && ctx.secondaryResourceMax > 0 && ctx.secondaryResource < ctx.secondaryResourceMax) {
    if (isSlotReady('P')) {
      return { chosenSlot: 'P', targetEnemyId, targetCorpseUid: null, nextWakeFrame: ctx.frame + 1, decisionReason: 'step3_build_secondary_resource_P' };
    }
  }

  for (const slot of policy.slotPriority) {
    if (slot === 'Q' && qNeedsCorpse && !freeCorpse) continue;
    if (isSlotReady(slot)) {
      return {
        chosenSlot: slot,
        targetEnemyId,
        targetCorpseUid: slot === 'Q' && qNeedsCorpse ? freeCorpse : null,
        nextWakeFrame: ctx.frame + 1,
        decisionReason: `step3_priority_${slot}`,
      };
    }
  }

  return resolveStep4FallbackOrWake(ctx, targetEnemyId);
}
