/**
 * Layer 1 Pure Zero-DOM Inventory Context & UID Uniqueness Helpers (`src/core-sim/items/inventoryRefactorEngine.ts`)
 *
 * Slimmed in v4.3.0.20: V4.1 `v41MainInventoryController.ts` & `v41InventoryP2Overlays.ts` drive all live
 * inventory filtering, multi-select, and batch salvage; this module retains realm context & UID ambiguity checks.
 */
import { Game } from '../state';
import { ChronicleRuntime } from '../v4/hostSession/shellRuntimeFacadeV4';

export type InvContainerId = 'bag' | 'stash';
export type InvRightPaneId = 'bag' | 'stash' | 'charms' | 'materials';
export type InvLeftActorId = 'hero' | 'merc';
export type InvMaterialSubTabId = 'runes' | 'jewels' | 'currencies';

export type InvSlotFilterId = 'all' | 'weapon' | 'offhand' | 'armor' | 'jewelry';
export type InvQualityFilterId =
  | 'all'
  | 'unique'
  | 'set'
  | 'runeword'
  | 'crafted'
  | 'rare'
  | 'magic'
  | 'normal_superior';
export type InvDropdownQualityOrPurpose =
  | InvQualityFilterId
  | 'purpose:runeword_base'
  | 'purpose:pending_socket_base';
export type InvAffixFilterMode = 'highlight' | 'strict';
export type InvLockFilterState = 'any' | 'locked' | 'unlocked';

export interface InvHuntConditions {
  heroUsable: boolean;
  mercUsable: boolean;
  mercExclusive: boolean;
  isNew: boolean;
  unidentified: boolean;
  lockState: InvLockFilterState;
  duplicateRelic: boolean;
  inLockbox: boolean;
  ethereal: boolean;
  superior: boolean;
  runewordBase: boolean;
  pendingSocketBase: boolean;
  craftableRunewordNow: boolean;
  sockets: number[];
  affixIds: string[];
  affixMode: InvAffixFilterMode;
}

export interface ContainerFilterState {
  slot: InvSlotFilterId;
  quality: InvQualityFilterId;
  searchQuery: string;
  hunt: InvHuntConditions;
}

export type BatchOperationKind =
  | 'bulk_salvage_transition'
  | 'dedupe_relics'
  | 'multiselect_lock'
  | 'multiselect_unlock'
  | 'multiselect_transfer'
  | 'multiselect_salvage';

export interface BatchOperationPreview {
  kind: BatchOperationKind;
  containerId: InvContainerId;
  canSubmit: boolean;
  fingerprint: string;
}

export function createDefaultHuntConditions(): InvHuntConditions {
  return {
    heroUsable: false,
    mercUsable: false,
    mercExclusive: false,
    isNew: false,
    unidentified: false,
    lockState: 'any',
    duplicateRelic: false,
    inLockbox: false,
    ethereal: false,
    superior: false,
    runewordBase: false,
    pendingSocketBase: false,
    craftableRunewordNow: false,
    sockets: [],
    affixIds: [],
    affixMode: 'highlight',
  };
}

export function createDefaultContainerFilterState(): ContainerFilterState {
  return {
    slot: 'all',
    quality: 'all',
    searchQuery: '',
    hunt: createDefaultHuntConditions(),
  };
}

export function cloneContainerFilterState(raw?: Partial<ContainerFilterState> | null): ContainerFilterState {
  const base = createDefaultContainerFilterState();
  if (!raw) return base;
  return {
    slot: raw.slot ?? base.slot,
    quality: raw.quality ?? base.quality,
    searchQuery: typeof raw.searchQuery === 'string' ? raw.searchQuery : '',
    hunt: {
      ...base.hunt,
      ...(raw.hunt ?? {}),
      sockets: Array.isArray(raw.hunt?.sockets) ? [...raw.hunt!.sockets] : [],
      affixIds: Array.isArray(raw.hunt?.affixIds) ? [...raw.hunt!.affixIds] : [],
    },
  };
}

export function applyQualityOrPurposeDropdownValue(prev: ContainerFilterState, rawVal: string): ContainerFilterState {
  const next = cloneContainerFilterState(prev);
  next.hunt.runewordBase = rawVal === 'purpose:runeword_base';
  next.hunt.pendingSocketBase = rawVal === 'purpose:pending_socket_base';
  next.quality = rawVal.startsWith('purpose:') ? 'all' : (rawVal as InvQualityFilterId);
  return next;
}

export function removeActiveFilterTag(prev: ContainerFilterState, _key: string): ContainerFilterState {
  return cloneContainerFilterState(prev);
}

export function getActiveRealmContextInfo(): {
  slotId: string;
  realmKey: string;
  realmLabel: string;
} {
  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const slotId = sl ? String(sl.slotId || '') : String(ChronicleRuntime?.activeSlotId || '');
  const realm = sl ? String(sl.realm || 'softcore') : 'softcore';
  const season = sl ? String(sl.seasonId || 'standard') : 'standard';
  const isHc = realm === 'hardcore';
  const isPioneer = season.startsWith('pioneer') || sl?.startMode === 'lv1_pioneer';
  const realmLabel = `${isHc ? '专家HC' : '软核SC'} · ${isPioneer ? '纯净开荒域' : '标准共享域'}`;
  return {
    slotId,
    realmKey: `${realm}:${season}`,
    realmLabel,
  };
}

export function hasAmbiguousInventoryUids(uids: string[]): boolean {
  const pending = new Set(uids);
  if (pending.size !== uids.length || uids.some(uid => !uid)) return true;
  const seen = new Set<string>();
  for (const item of [...Game.bag, ...Game.stash, ...Object.values(Game.equipped)] as any[]) {
    if (!item || !pending.has(item.uid)) continue;
    if (seen.has(item.uid)) return true;
    seen.add(item.uid);
  }
  return seen.size !== pending.size;
}
