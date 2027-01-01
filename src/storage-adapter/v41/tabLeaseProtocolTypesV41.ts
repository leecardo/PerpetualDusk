/**
 * PerpetualDusk V4.1 · Single-Active-Tab Lease Protocol Types & Config (A-Lite)
 * Pure types, fixed lock/channel naming, and wire-message validation.
 */

import type { TabLeaseOwnerScopeV41, TabLeasePhaseV41, TabLeaseWriteGateV41 } from './tabLeaseWriteGuardV41.js';

export const V41_TAB_LEASE_PROTOCOL_VERSION = 1 as const;
export const V41_DEFAULT_ACCOUNT_ID = 'local_pioneer' as const;

export function formatTabLeaseConfigV41(accountId: string = V41_DEFAULT_ACCOUNT_ID): {
  readonly accountId: string;
  readonly lockName: string;
  readonly channelName: string;
} {
  const safeAccount = (accountId || V41_DEFAULT_ACCOUNT_ID).trim() || V41_DEFAULT_ACCOUNT_ID;
  return {
    accountId: safeAccount,
    lockName: `pd:v41:save:${safeAccount}`,
    channelName: `pd:v41:tab_bus:${safeAccount}`,
  };
}

export type TabLeaseCapabilityModeV41 =
  | 'full'
  | 'lock_only_no_broadcast'
  | 'blocked_no_lock'
  | 'ephemeral_memory';

export type TabLeaseRejectReasonV41 =
  | 'BUSY'
  | 'EXPERT_COMBAT_UNSAFE'
  | 'UNINTERRUPTIBLE_STAGE'
  | 'STORAGE_UNRELIABLE'
  | 'SAVE_FAILED';

export interface TabLeaseHandoffSummaryV41 {
  readonly accountId: string;
  readonly activeHostSlotId: string;
  readonly hasActiveCharacter: boolean;
  readonly domain: 'normal' | 'expert';
  readonly v41SlotId: string;
  readonly v41Rev: number;
  readonly hostCrc32: string;
  readonly unclaimedOfflineSeconds: number;
  readonly savedAtMs: number;
}

export interface TabLeaseLockManagerLikeV41 {
  request<T = unknown>(
    name: string,
    options: { readonly mode: 'exclusive'; readonly ifAvailable: true },
    callback: (lock: { readonly name: string; readonly mode?: string } | null) => Promise<T> | T,
  ): Promise<T>;
}

export interface TabLeaseBroadcastChannelLikeV41 {
  readonly name?: string;
  postMessage(data: unknown): void;
  addEventListener(type: 'message', listener: (ev: { readonly data: unknown }) => void): void;
  removeEventListener?(type: 'message', listener: (ev: { readonly data: unknown }) => void): void;
  close(): void;
}

export type TabLeaseWireMessageV41 =
  | { readonly v: 1; readonly channel: string; readonly type: 'PROBE'; readonly requestId: string; readonly requesterId: string }
  | { readonly v: 1; readonly channel: string; readonly type: 'OWNER'; readonly requestId: string; readonly requesterId: string; readonly ownerId: string; readonly tabId: string }
  | { readonly v: 1; readonly channel: string; readonly type: 'REQUEST'; readonly requestId: string; readonly requesterId: string; readonly targetOwnerId: string }
  | { readonly v: 1; readonly channel: string; readonly type: 'REJECTED'; readonly requestId: string; readonly requesterId: string; readonly ownerId: string; readonly reason: TabLeaseRejectReasonV41; readonly message: string }
  | { readonly v: 1; readonly channel: string; readonly type: 'RELEASED'; readonly requestId: string; readonly requesterId: string; readonly ownerId: string; readonly summary: TabLeaseHandoffSummaryV41 };

export interface TabLeaseUiSnapshotV41 {
  readonly tabId: string;
  readonly ownerId: string | null;
  readonly phase: TabLeasePhaseV41;
  readonly capabilityMode: TabLeaseCapabilityModeV41;
  readonly subState:
    | 'idle'
    | 'acquiring'
    | 'standby'
    | 'waiting_handoff'
    | 'waiting_slow'
    | 'boot_error'
    | 'save_error'
    | 'unsupported'
    | 'suspended'
    | 'active';
  readonly knownOwnerId: string | null;
  readonly pendingRequestId: string | null;
  readonly canRequestTakeover: boolean;
  readonly statusMessage: string;
  readonly errorMessage: string | null;
  readonly lastRejectReason: TabLeaseRejectReasonV41 | null;
}

export interface TabLeaseBootResultV41 {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly message?: string;
  readonly summaryMismatch?: boolean;
}

export interface TabLeaseHandoffOutcomeV41 {
  readonly ok: boolean;
  readonly summary?: TabLeaseHandoffSummaryV41;
  readonly reason?: TabLeaseRejectReasonV41;
  readonly message?: string;
}

export interface TabLeaseLifecycleHooksV41 {
  onAcquireAndBoot(
    owner: TabLeaseOwnerScopeV41,
    handoffSummary: TabLeaseHandoffSummaryV41 | null,
  ): Promise<TabLeaseBootResultV41>;
  onPrecheckTakeover(
    owner: TabLeaseOwnerScopeV41,
  ): { readonly ok: boolean; readonly reason?: TabLeaseRejectReasonV41; readonly message?: string };
  onBeforeEnterSaving?(owner: TabLeaseOwnerScopeV41): void;
  onBeginSafeHandoff(owner: TabLeaseOwnerScopeV41): Promise<TabLeaseHandoffOutcomeV41>;
  onAfterRevokeAndSuspend(owner: TabLeaseOwnerScopeV41): void;
  onCleanupFailedBoot?(owner: TabLeaseOwnerScopeV41): Promise<void> | void;
  onStateChange?(snapshot: TabLeaseUiSnapshotV41): void;
}

export interface TabLeaseCoordinatorOptionsV41 {
  readonly accountId?: string;
  readonly writeGate: TabLeaseWriteGateV41;
  readonly hooks: TabLeaseLifecycleHooksV41;
  readonly hasSharedPersistentStorage: boolean;
  readonly nativeExclusiveVerified?: boolean;
  readonly locks?: TabLeaseLockManagerLikeV41 | null;
  readonly createBroadcastChannel?: (name: string) => TabLeaseBroadcastChannelLikeV41 | null;
  readonly initialRetryDelaysMs?: readonly number[];
  readonly handoffWaitWarningMs?: number;
  readonly randomId?: () => string;
  readonly scheduleTimeout?: (fn: () => void, ms: number) => unknown;
  readonly clearScheduledTimeout?: (handle: unknown) => void;
}

export function defaultTabLeaseIdGeneratorV41(): string {
  const g = globalThis as Record<string, any>;
  if (g.crypto && typeof g.crypto.randomUUID === 'function') {
    return g.crypto.randomUUID();
  }
  return `tl_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

export function detectBrowserLocksV41(): TabLeaseLockManagerLikeV41 | null {
  const g = globalThis as Record<string, any>;
  const lk = g.navigator?.locks;
  return lk && typeof lk.request === 'function' ? (lk as TabLeaseLockManagerLikeV41) : null;
}

export function detectBroadcastFactoryV41(): ((name: string) => TabLeaseBroadcastChannelLikeV41 | null) | null {
  const g = globalThis as Record<string, any>;
  if (typeof g.BroadcastChannel !== 'function') return null;
  return (name: string) => {
    try {
      return new g.BroadcastChannel(name) as TabLeaseBroadcastChannelLikeV41;
    } catch {
      return null;
    }
  };
}

export function isValidTabLeaseWireMessageV41(raw: unknown, channelName: string): raw is TabLeaseWireMessageV41 {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Record<string, unknown>;
  return (
    m.v === V41_TAB_LEASE_PROTOCOL_VERSION &&
    m.channel === channelName &&
    typeof m.type === 'string' &&
    typeof m.requestId === 'string' &&
    typeof m.requesterId === 'string'
  );
}
