/**
 * PerpetualDusk V4 · Same-Frame Shared Resource Contention Lock (FrameResourceLockTable)
 * Ensures scarce battlefield resources (e.g. corpse#42 in 6A+2B) are consumed by at most
 * one actor/device per frame in deterministic priority order, with zero-cost fallback for losers.
 */

export interface ResourceLockEntryV4 {
  readonly resourceUid: string;
  readonly winnerConsumerId: string;
  readonly eventSeq: number;
  readonly frame: number;
}

export interface ContentionLogRecordV4 {
  readonly frame: number;
  readonly resourceUid: string;
  readonly winnerConsumerId: string;
  readonly fallbackConsumerId: string;
  readonly message: string;
}

export interface FrameResourceLockTableV4 {
  readonly frame: number;
  readonly locks: Record<string, ResourceLockEntryV4>;
  readonly contentionLogs: ContentionLogRecordV4[];
}

export function createFrameResourceLockTableV4(frame: number): FrameResourceLockTableV4 {
  return {
    frame,
    locks: {},
    contentionLogs: [],
  };
}

export function isResourceLockedInFrameV4(
  table: FrameResourceLockTableV4,
  resourceUid: string,
): boolean {
  return Boolean(table.locks[resourceUid]);
}

export function tryAcquireFrameResourceV4(
  table: FrameResourceLockTableV4,
  resourceUid: string,
  consumerId: string,
  eventSeq: number,
  fallbackActionLabel = '基础无耗材动作',
): { readonly acquired: boolean; readonly heldBy?: string } {
  const existing = table.locks[resourceUid];
  if (existing) {
    table.contentionLogs.push({
      frame: table.frame,
      resourceUid,
      winnerConsumerId: existing.winnerConsumerId,
      fallbackConsumerId: consumerId,
      message: `[F=${table.frame}] ${resourceUid} 由 ${existing.winnerConsumerId} 锁定消费；${consumerId} 因资源争用回退${fallbackActionLabel}`,
    });
    return { acquired: false, heldBy: existing.winnerConsumerId };
  }

  table.locks[resourceUid] = {
    resourceUid,
    winnerConsumerId: consumerId,
    eventSeq,
    frame: table.frame,
  };
  return { acquired: true };
}
