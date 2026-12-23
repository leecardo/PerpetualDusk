/**
 * PerpetualDusk V4.4 (`v4.4.0.8`) · Atomic 24-Rune Upward Cascade Synthesis (`R01 -> R24`)
 * Pure zero-DOM deterministic cascade keeping `reserveEach` (default 2) per input rune in a single `rev + 1` CAS step.
 * Guarantees 100% `R01`-equivalence conservation (`sum(count[R_k] * weight[R_k])`) with zero async wave-race truncation
 * and explicit disclosure of net-gained runes plus any surplus tiers paused at G3/G4 gem or arcane-dust gates.
 */

import { RUNE_IDS_V41, type EconomyWalletV41, type GemIdV41, type RuneIdV41 } from '../contracts/index.js';
import { getFormalGemByIdV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { getFormalRuneByIdV41, V41_RUNE_UPGRADE_RECIPES } from './runesV41.js';

function buildRuneR01EquivWeights(): Readonly<Record<RuneIdV41, number>> {
  const out = { R01: 1 } as Record<RuneIdV41, number>;
  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    out[rec.outputRuneId] = out[rec.inputRuneId] * rec.inputRuneCount;
  }
  return Object.freeze(out);
}

export const RUNE_R01_EQUIV_WEIGHTS_V44: Readonly<Record<RuneIdV41, number>> = buildRuneR01EquivWeights();

export function computeRuneR01EquivalenceV44(runes: Readonly<Record<string, number>>): number {
  let sum = 0;
  for (const rid of RUNE_IDS_V41) {
    sum += (runes[rid] ?? 0) * RUNE_R01_EQUIV_WEIGHTS_V44[rid];
  }
  return sum;
}

export interface RuneCascadeGainRowV44 {
  readonly runeId: RuneIdV41;
  readonly labelZh: string;
  readonly beforeCount: number;
  readonly afterCount: number;
  readonly netGain: number;
  readonly createdSteps: number;
}

export interface RuneCascadeBlockedHintV44 {
  readonly inputRuneId: RuneIdV41;
  readonly inputLabelZh: string;
  readonly outputRuneId: RuneIdV41;
  readonly outputLabelZh: string;
  readonly remainingRunes: number;
  readonly missingGemId: GemIdV41 | null;
  readonly missingGemLabelZh: string | null;
  readonly missingDust: number;
}

export interface BatchCombineRunesOutcomeV44 {
  readonly ok: boolean;
  readonly reserveEach: number;
  readonly totalCombines: number;
  readonly stepsByOutputRune: Readonly<Partial<Record<RuneIdV41, number>>>;
  readonly gainedRunes: readonly RuneCascadeGainRowV44[];
  readonly highestCreatedRuneId: RuneIdV41 | null;
  readonly highestCreatedLabelZh: string | null;
  readonly consumedGems: readonly { readonly gemId: GemIdV41; readonly labelZh: string; readonly count: number }[];
  readonly consumedDust: number;
  readonly blockedSurplusHints: readonly RuneCascadeBlockedHintV44[];
  readonly equivalenceR01Before: number;
  readonly equivalenceR01After: number;
  readonly nextWallet: EconomyWalletV41;
  readonly errorCode?: 'CORRUPTED_WALLET_RUNES' | 'RUNE_CONSERVATION_MISMATCH' | 'NO_COMBINABLE_RUNES';
}

function validateRuneWalletInputsV44(wallet: EconomyWalletV41): boolean {
  if (!Number.isSafeInteger(wallet.arcaneDust) || wallet.arcaneDust < 0) return false;
  for (const cnt of Object.values(wallet.runes)) {
    if (!Number.isSafeInteger(cnt) || cnt < 0) return false;
  }
  for (const cnt of Object.values(wallet.gems)) {
    if (!Number.isSafeInteger(cnt) || cnt < 0) return false;
  }
  return true;
}

function runRuneCascadeLoopV44(wallet: EconomyWalletV41, reserveEach: number) {
  const nextRunes: Record<string, number> = { ...wallet.runes };
  const nextGems: Record<string, number> = { ...wallet.gems };
  let nextDust = wallet.arcaneDust;
  const stepsByOut: Partial<Record<RuneIdV41, number>> = {};
  const usedGemCounts = new Map<GemIdV41, number>();
  const blockedHints: RuneCascadeBlockedHintV44[] = [];
  let totalCombines = 0;
  let highestCreatedRuneId: RuneIdV41 | null = null;

  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    const haveIn = nextRunes[rec.inputRuneId] ?? 0;
    const maxByRunes = Math.floor(Math.max(0, haveIn - reserveEach) / rec.inputRuneCount);
    if (maxByRunes <= 0) continue;
    const haveGem = rec.requiredGemId ? (nextGems[rec.requiredGemId] ?? 0) : maxByRunes;
    const maxByDust = rec.dustCost > 0 ? Math.floor(nextDust / rec.dustCost) : maxByRunes;
    const steps = Math.min(maxByRunes, haveGem, maxByDust);
    if (steps > 0) {
      nextRunes[rec.inputRuneId] = haveIn - steps * rec.inputRuneCount;
      nextRunes[rec.outputRuneId] = (nextRunes[rec.outputRuneId] ?? 0) + steps;
      if (rec.requiredGemId) {
        nextGems[rec.requiredGemId] = haveGem - steps;
        usedGemCounts.set(rec.requiredGemId, (usedGemCounts.get(rec.requiredGemId) ?? 0) + steps);
      }
      if (rec.dustCost > 0) nextDust -= steps * rec.dustCost;
      stepsByOut[rec.outputRuneId] = steps;
      totalCombines += steps;
      highestCreatedRuneId = rec.outputRuneId;
    }
    const remIn = nextRunes[rec.inputRuneId] ?? 0;
    if (remIn - reserveEach >= rec.inputRuneCount) {
      const missGem = rec.requiredGemId && (nextGems[rec.requiredGemId] ?? 0) < 1 ? rec.requiredGemId : null;
      blockedHints.push({
        inputRuneId: rec.inputRuneId,
        inputLabelZh: getFormalRuneByIdV41(rec.inputRuneId)?.label ?? rec.inputRuneId,
        outputRuneId: rec.outputRuneId,
        outputLabelZh: getFormalRuneByIdV41(rec.outputRuneId)?.label ?? rec.outputRuneId,
        remainingRunes: remIn,
        missingGemId: missGem,
        missingGemLabelZh: missGem ? (getFormalGemByIdV41(missGem)?.label ?? missGem) : null,
        missingDust: rec.dustCost > 0 && nextDust < rec.dustCost ? rec.dustCost - nextDust : 0,
      });
    }
  }
  return { nextRunes, nextGems, nextDust, stepsByOut, usedGemCounts, blockedHints, totalCombines, highestCreatedRuneId };
}

function collectGainedRunesRowsV44(
  beforeRunes: Readonly<Record<string, number>>,
  afterRunes: Readonly<Record<string, number>>,
  stepsByOut: Readonly<Partial<Record<RuneIdV41, number>>>,
): RuneCascadeGainRowV44[] {
  const gainedRunes: RuneCascadeGainRowV44[] = [];
  for (let i = RUNE_IDS_V41.length - 1; i >= 0; i--) {
    const rid = RUNE_IDS_V41[i];
    const beforeCount = beforeRunes[rid] ?? 0;
    const afterCount = afterRunes[rid] ?? 0;
    const netGain = afterCount - beforeCount;
    if (netGain > 0) {
      gainedRunes.push({
        runeId: rid,
        labelZh: getFormalRuneByIdV41(rid)?.label ?? rid,
        beforeCount,
        afterCount,
        netGain,
        createdSteps: stepsByOut[rid] ?? netGain,
      });
    }
  }
  return gainedRunes;
}

export function evaluateBatchCombineRunesV44(
  wallet: EconomyWalletV41,
  rawReserveEach = 2,
): BatchCombineRunesOutcomeV44 {
  const reserveEach = Math.max(0, Math.min(20, Math.floor(rawReserveEach)));
  const eqBefore = computeRuneR01EquivalenceV44(wallet.runes);
  if (!validateRuneWalletInputsV44(wallet)) {
    return {
      ok: false, reserveEach, totalCombines: 0, stepsByOutputRune: {}, gainedRunes: [],
      highestCreatedRuneId: null, highestCreatedLabelZh: null, consumedGems: [], consumedDust: 0,
      blockedSurplusHints: [], equivalenceR01Before: eqBefore, equivalenceR01After: eqBefore,
      nextWallet: wallet, errorCode: 'CORRUPTED_WALLET_RUNES',
    };
  }
  const st = runRuneCascadeLoopV44(wallet, reserveEach);
  const eqAfter = computeRuneR01EquivalenceV44(st.nextRunes);
  if (eqBefore !== eqAfter) {
    return {
      ok: false, reserveEach, totalCombines: 0, stepsByOutputRune: {}, gainedRunes: [],
      highestCreatedRuneId: null, highestCreatedLabelZh: null, consumedGems: [], consumedDust: 0,
      blockedSurplusHints: st.blockedHints, equivalenceR01Before: eqBefore, equivalenceR01After: eqAfter,
      nextWallet: wallet, errorCode: 'RUNE_CONSERVATION_MISMATCH',
    };
  }
  if (st.totalCombines === 0) {
    return {
      ok: false, reserveEach, totalCombines: 0, stepsByOutputRune: {}, gainedRunes: [],
      highestCreatedRuneId: null, highestCreatedLabelZh: null, consumedGems: [], consumedDust: 0,
      blockedSurplusHints: st.blockedHints, equivalenceR01Before: eqBefore, equivalenceR01After: eqAfter,
      nextWallet: wallet, errorCode: 'NO_COMBINABLE_RUNES',
    };
  }
  const gainedRunes = collectGainedRunesRowsV44(wallet.runes, st.nextRunes, st.stepsByOut);
  const consumedGems = [...st.usedGemCounts.entries()].map(([gemId, count]) => ({
    gemId,
    labelZh: getFormalGemByIdV41(gemId)?.label ?? gemId,
    count,
  }));
  const highestCreatedLabelZh = st.highestCreatedRuneId
    ? (getFormalRuneByIdV41(st.highestCreatedRuneId)?.label ?? st.highestCreatedRuneId)
    : null;
  return {
    ok: true,
    reserveEach,
    totalCombines: st.totalCombines,
    stepsByOutputRune: st.stepsByOut,
    gainedRunes,
    highestCreatedRuneId: st.highestCreatedRuneId,
    highestCreatedLabelZh,
    consumedGems,
    consumedDust: wallet.arcaneDust - st.nextDust,
    blockedSurplusHints: st.blockedHints,
    equivalenceR01Before: eqBefore,
    equivalenceR01After: eqAfter,
    nextWallet: { ...wallet, arcaneDust: st.nextDust, runes: st.nextRunes, gems: st.nextGems },
  };
}

export function applyBatchCombineRunesIntentV44(
  cur: V41SessionState,
  reserveEach = 2,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const res = evaluateBatchCombineRunesV44(cur.wallet, reserveEach);
  if (!res.ok) return { errorCode: res.errorCode ?? 'NO_COMBINABLE_RUNES' };
  return { next: { ...cur, wallet: res.nextWallet } };
}
