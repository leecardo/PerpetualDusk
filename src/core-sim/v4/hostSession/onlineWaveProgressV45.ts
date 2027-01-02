// Only the clear's progress is speculative. Keep later navigation, UI edits and prior committed samples live.
const progressOnlyFields = ['level', 'xp', 'unlockedActsByDiff', 'unlockedWaypointActs', 'clearedDifficulties', 'unlockedDifficulties', 'pendingHellD15FinaleReturnV491'];
const fields = [...progressOnlyFields, 'battleTrackMode', 'activeWaypointId', 'waypointWaveNumber', 'waypointCycleIndex', 'expeditionStreak', 'currentNodeId', 'waveStatusV46'];

export function bumpSlotNavEpochV48(slot: any): number {
  if (!slot || typeof slot !== 'object') return 0;
  slot.navEpochV48 = Math.max(0, Math.floor(Number(slot.navEpochV48 || 0))) + 1;
  return slot.navEpochV48;
}

export function captureWaveProgressV45(slot: any) {
  const capturedEpoch = Number(slot?.navEpochV48 || 0);
  const values = Object.fromEntries(fields.map(k => [k, slot[k]]));
  const snapshot = JSON.parse(JSON.stringify(values));
  const cleared = slot.dagNodes?.map((node: any) => node.cleared);
  return (target: any) => {
    if (!target) return;
    const sameNav = Number(target.navEpochV48 || 0) === capturedEpoch;
    for (const k of (sameNav ? fields : progressOnlyFields)) {
      if (snapshot[k] !== undefined) target[k] = snapshot[k];
      else delete target[k];
    }
    if (sameNav && cleared && Array.isArray(target.dagNodes) && target.dagNodes.length === cleared.length) {
      target.dagNodes = target.dagNodes.map((node: any, i: number) => ({ ...node, cleared: cleared[i] }));
    }
  };
}

export type WaveProgressV45 = ReturnType<typeof captureWaveProgressV45>;
const pending = new WeakMap<object, { count: number; before?: WaveProgressV45 }>();

export function queueWaveProgressV45(slot: Record<string, unknown>, before?: WaveProgressV45) {
  const chain = pending.get(slot) ?? { count: 0, before };
  pending.set(slot, chain);
  chain.count++;
  const capturedEpoch = Number((slot as any)?.navEpochV48 || 0);
  const after = captureWaveProgressV45(slot);
  const current = () => pending.get(slot) === chain;
  return {
    current, after, capturedEpoch,
    commit() {
      if (!current()) return;
      chain.before = after;
      if (--chain.count === 0) pending.delete(slot);
    },
    abort() {
      if (!current()) return;
      pending.delete(slot);
      chain.before?.(slot);
    },
  };
}

export type QueuedWaveV45 = ReturnType<typeof queueWaveProgressV45>;

// An independent autosave must not publish XP for a wave still waiting for its receipt.
export function committedSlotV45(slot: Record<string, unknown>) {
  const restore = pending.get(slot)?.before;
  if (!restore) return slot;
  const copy = { ...slot };
  restore(copy);
  return copy;
}
