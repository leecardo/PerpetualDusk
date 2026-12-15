/**
 * PerpetualDusk V4 · Single-Hop Permanent Attribute Transmutation (DAG Depth <= 1)
 * Strictly reads permanent stats X_perm (ignoring combat temp buffs & transmuted outputs).
 */

import type { TransmutationChannelSpecV4 } from '../contracts/index.js';

export interface ActiveTransmuteRequestV4 {
  readonly channel: TransmutationChannelSpecV4;
  readonly allocatedPoints: number;
}

export interface EvaluatedTransmuteEdgeV4 {
  readonly channelId: string;
  readonly inputStat: string;
  readonly outputStat: string;
  readonly rawPermInput: number;
  readonly effectiveClampedInput: number;
  readonly allocatedPoints: number;
  readonly rawDeltaOutput: number;
}

export interface TransmutationEvaluationResultV4 {
  readonly ok: boolean;
  readonly cycleOrMultiHopErrors: readonly string[];
  readonly edges: readonly EvaluatedTransmuteEdgeV4[];
  readonly continuousOutputs: Readonly<Record<string, number>>;
  readonly discreteOutputs: Readonly<Record<string, number>>;
}

const DISCRETE_OUTPUT_STATS = new Set(['limited_chain_bonus']);

export function evaluateSingleHopTransmutationsV4(
  requests: readonly ActiveTransmuteRequestV4[],
  permStats: Readonly<Record<string, number>>,
): TransmutationEvaluationResultV4 {
  const attrRequests = requests.filter(
    (r) => r.channel.kind === 'attribute_transmute' && r.allocatedPoints > 0,
  );

  const inputSet = new Set<string>();
  const outputSet = new Set<string>();
  const cycleOrMultiHopErrors: string[] = [];

  for (const req of attrRequests) {
    const inStat = req.channel.inputStat ?? '';
    const outStat = req.channel.outputStat ?? '';
    if (!inStat || !outStat) {
      cycleOrMultiHopErrors.push(`Channel ${req.channel.channelId} missing inputStat/outputStat`);
      continue;
    }
    if (inStat === outStat) {
      cycleOrMultiHopErrors.push(`Self-loop transmutation ${inStat} -> ${outStat} forbidden`);
    }
    inputSet.add(inStat);
    outputSet.add(outStat);
  }

  for (const outStat of outputSet) {
    if (inputSet.has(outStat)) {
      cycleOrMultiHopErrors.push(
        `Multi-hop transmutation forbidden (stat "${outStat}" is both an output and an input)`,
      );
    }
  }
  if (cycleOrMultiHopErrors.length > 0) {
    return { ok: false, cycleOrMultiHopErrors, edges: [], continuousOutputs: {}, discreteOutputs: {} };
  }

  const edges: EvaluatedTransmuteEdgeV4[] = [];
  const accum: Record<string, number> = {};

  for (const req of attrRequests) {
    const ch = req.channel;
    const inStat = ch.inputStat!;
    const outStat = ch.outputStat!;
    const pts = Math.max(0, Math.min(15, Math.floor(req.allocatedPoints)));
    const rawPerm = Math.max(0, Number.isFinite(permStats[inStat]) ? permStats[inStat] : 0);
    const xMin = Math.max(0, ch.xMin ?? 0);
    const xMax = Math.max(xMin, ch.xMax ?? rawPerm);
    const clamped = Math.min(xMax, rawPerm);
    const effectiveClampedInput = Math.max(0, clamped - xMin);
    const rawDeltaOutput = effectiveClampedInput * (ch.slopePerPoint ?? 0) * pts;

    edges.push({
      channelId: ch.channelId,
      inputStat: inStat,
      outputStat: outStat,
      rawPermInput: rawPerm,
      effectiveClampedInput,
      allocatedPoints: pts,
      rawDeltaOutput,
    });
    accum[outStat] = (accum[outStat] ?? 0) + rawDeltaOutput;
  }

  const continuousOutputs: Record<string, number> = {};
  const discreteOutputs: Record<string, number> = {};
  for (const [stat, val] of Object.entries(accum)) {
    if (DISCRETE_OUTPUT_STATS.has(stat)) {
      discreteOutputs[stat] = Math.floor(val);
    } else {
      continuousOutputs[stat] = val;
    }
  }

  return { ok: true, cycleOrMultiHopErrors: [], edges, continuousOutputs, discreteOutputs };
}

/**
 * Combat-time bounded live-armor bonus (e.g. 5B Shield Smite or 8B Bear Slam).
 * Strictly separated from 70% armor DR cap and never fed back into permanent transmutation.
 */
export function computeBoundedLiveArmorHitBonusV4(
  liveArmor: number,
  skillArmorRatio: number,
  armorHitCap: number,
): number {
  if (!Number.isFinite(liveArmor) || liveArmor <= 0) return 0;
  if (!Number.isFinite(skillArmorRatio) || skillArmorRatio <= 0) return 0;
  const cap = Math.max(0, Number.isFinite(armorHitCap) ? armorHitCap : 0);
  return Math.min(cap, liveArmor * skillArmorRatio);
}
