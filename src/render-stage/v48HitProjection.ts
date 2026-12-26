import type { PopInputV48 } from './v48UnifiedPopAggregator';

type Source = { kind: 'gear'; triggerId: string; effectId: string } | {
  kind: 'hero' | 'counter' | 'inheritance' | 'merc' | 'summon' | 'clone' | 'resident';
};
export interface SettledHitV48 {
  battle: string; wave: string; frame: number; sequence: number; hitIndex: number;
  ownerId: string; sourceId: string; source: Source; rootId: string; actionId: string;
  targetId: string; x: number; y: number; element: string; crit: boolean;
  result: 'damage' | 'dot' | 'burst' | 'heal' | 'payment' | 'absorb'; subtype: string;
  amount: number;
}

// Only post-clamp deltas cross this boundary. Absorption belongs to stats, not life pops.
export function projectHitV48(hit: Readonly<SettledHitV48>): PopInputV48 | undefined {
  const { targetId, x, y, crit, amount, result, source } = hit;
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Invalid settled amount');
  if (!amount || result === 'absorb') return;
  const base = { targetId, x, y, amount, crit };
  if (result === 'heal' || result === 'payment') return { ...base, category: 'hero_vital', subtype: result };
  if (result === 'dot') return { ...base, category: 'dot_natural', subtype: hit.subtype };
  if (result === 'burst') return { ...base, category: 'burst_cashout', subtype: hit.subtype };
  if (source.kind === 'gear') return { ...base, category: 'gear_proc', subtype: source.effectId };
  if (source.kind === 'hero' || source.kind === 'counter' || source.kind === 'inheritance') {
    return { ...base, category: 'hero_direct', subtype: source.kind === 'hero' ? 'primary' : source.kind };
  }
  return { ...base, category: 'ally_subentity', subtype: 'ally' };
}
