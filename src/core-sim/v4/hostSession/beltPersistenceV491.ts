/**
 * PerpetualDusk V4.9.1 · Per-Character Authoritative Belt State, Validation & Wave Supply Progress
 * Single authority lives on the committed host slot (`slot.beltState` & `slot.beltSupplyWaveProgress`).
 * Pure Zero-DOM module shared across codecs, online/offline cross-store receipts, and live combat projection.
 */

export type BeltPotionKindV491 = 'heal' | 'mana' | 'rejuv';

export interface SlotBeltStateV491 {
  heal: number;
  mana: number;
  rejuv: number;
}

export interface SlotBeltSupplyProgressV491 {
  remainder: number;
  interval: 3 | 4 | 5;
}

export interface BeltWaveInputLikeV491 {
  readonly isBossWave: boolean;
  readonly killedEliteCount: number;
  readonly difficulty?: string;
  readonly tormentTier?: number;
}

export interface BeltWaveSupplyDeltaV491 {
  readonly healDelta: number;
  readonly manaDelta: number;
  readonly rejuvDelta: number;
  readonly fullRefill: boolean;
  readonly nextProgress: SlotBeltSupplyProgressV491;
  readonly supplyTriggered: boolean;
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function fullBeltStateV491(): SlotBeltStateV491 {
  return { rejuv: 4, heal: 4, mana: 4 };
}

export function beltSupplyIntervalForDifficultyV491(difficulty?: string): 3 | 4 | 5 {
  if (difficulty === 'hell' || difficulty === 'torment') return 5;
  if (difficulty === 'nightmare') return 4;
  return 3;
}

export function isValidBeltCountsV491(v: unknown): v is SlotBeltStateV491 {
  if (!isPlainObj(v)) return false;
  for (const k of ['heal', 'mana', 'rejuv'] as const) {
    const n = v[k];
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || n > 4) return false;
  }
  return true;
}

export function isValidBeltSupplyProgressV491(v: unknown): v is SlotBeltSupplyProgressV491 {
  if (!isPlainObj(v)) return false;
  const interval = v.interval;
  const rem = v.remainder;
  if (interval !== 3 && interval !== 4 && interval !== 5) return false;
  return typeof rem === 'number' && Number.isSafeInteger(rem) && rem >= 0 && rem < interval;
}

export function isValidSlotBeltFieldsV491(slot: unknown): boolean {
  if (!isPlainObj(slot)) return false;
  if (slot.beltState !== undefined && !isValidBeltCountsV491(slot.beltState)) return false;
  if (slot.beltSupplyWaveProgress !== undefined && !isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)) {
    return false;
  }
  if (slot.beltMusterEpochV491 !== undefined) {
    const ep = slot.beltMusterEpochV491;
    if (typeof ep !== 'number' || !Number.isSafeInteger(ep) || ep < 0) return false;
  }
  return true;
}

export function cloneBeltStateV491(b?: Partial<SlotBeltStateV491> | null): SlotBeltStateV491 {
  if (!b || typeof b !== 'object') return fullBeltStateV491();
  const clamp = (x: unknown) => Math.max(0, Math.min(4, Math.floor(Number(x ?? 0) || 0)));
  return { rejuv: clamp(b.rejuv), heal: clamp(b.heal), mana: clamp(b.mana) };
}

export function ensureSlotBeltStateV491(slot: any): {
  beltState: SlotBeltStateV491;
  beltSupplyWaveProgress: SlotBeltSupplyProgressV491;
} {
  if (!isPlainObj(slot)) {
    return { beltState: fullBeltStateV491(), beltSupplyWaveProgress: { remainder: 0, interval: 3 } };
  }
  const targetN = beltSupplyIntervalForDifficultyV491(typeof slot.difficulty === 'string' ? slot.difficulty : undefined);
  if (slot.beltState === undefined) {
    slot.beltState = fullBeltStateV491();
  } else if (!isValidBeltCountsV491(slot.beltState)) {
    throw new Error('CORRUPT_SLOT_BELT_STATE');
  }
  if (slot.beltSupplyWaveProgress === undefined) {
    slot.beltSupplyWaveProgress = { remainder: 0, interval: targetN };
  } else if (!isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)) {
    throw new Error('CORRUPT_SLOT_BELT_PROGRESS');
  } else if (slot.beltSupplyWaveProgress.interval !== targetN) {
    const oldN = slot.beltSupplyWaveProgress.interval;
    const conv = Math.min(targetN - 1, Math.max(0, Math.floor((slot.beltSupplyWaveProgress.remainder * targetN) / oldN)));
    slot.beltSupplyWaveProgress = { remainder: conv, interval: targetN };
  }
  if (slot.beltMusterEpochV491 === undefined) {
    slot.beltMusterEpochV491 = 0;
  } else if (!Number.isSafeInteger(slot.beltMusterEpochV491) || (slot.beltMusterEpochV491 as number) < 0) {
    throw new Error('CORRUPT_SLOT_BELT_EPOCH');
  }
  return {
    beltState: slot.beltState as SlotBeltStateV491,
    beltSupplyWaveProgress: slot.beltSupplyWaveProgress as SlotBeltSupplyProgressV491,
  };
}

export function convertSlotBeltDifficultyRemainderV491(
  slot: any,
  prevDifficulty: string | undefined,
  nextDifficulty: string | undefined,
): void {
  if (!isPlainObj(slot)) return;
  if (slot.beltState === undefined) slot.beltState = fullBeltStateV491();
  const oldN = isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)
    ? slot.beltSupplyWaveProgress.interval
    : beltSupplyIntervalForDifficultyV491(prevDifficulty);
  const oldP = isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)
    ? slot.beltSupplyWaveProgress.remainder
    : 0;
  const newN = beltSupplyIntervalForDifficultyV491(nextDifficulty);
  const nextP = oldN === newN ? Math.min(newN - 1, oldP) : Math.min(newN - 1, Math.max(0, Math.floor((oldP * newN) / oldN)));
  slot.beltSupplyWaveProgress = { remainder: nextP, interval: newN };
}

export function isAtD0CampMusterV491(slot: any, curr?: any): boolean {
  if (!slot || slot.isFallenHardcore) return false;
  if (slot.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint) return false;
  if (curr) return curr.nodeId === 'd0_camp' || (curr.depth ?? 1) === 0 || curr.type === 'camp';
  return (slot.currentNodeId || 'd0_camp') === 'd0_camp';
}

let _boundHost: any = null;
let _boundCombatGetter: (() => any) | null = null;
let _boundSlotRef: any = null;
let _boundCombatRef: any = null;

export function bindBeltPersistenceHostV491(host: any, getCombat: () => any): void {
  _boundHost = host;
  _boundCombatGetter = getCombat;
}

export function bindLiveActiveBeltSlotV491(slot: any | null, combat: any | null): void {
  _boundSlotRef = slot && !slot.isStandbyPreview ? slot : null;
  _boundCombatRef = combat ?? null;
}

export function rebindBeltSlotFromBundleV491(cr: any, bundle: { readonly slots?: readonly any[] }): void {
  if (!_boundSlotRef || !Array.isArray(bundle?.slots)) return;
  const next = bundle.slots.find(
    (s) => s && s.slotId === _boundSlotRef.slotId && s._v41CreatedLogicalMs === _boundSlotRef._v41CreatedLogicalMs,
  );
  if (next) {
    _boundSlotRef = next;
    const c = _boundCombatGetter?.() ?? _boundCombatRef;
    if (c && (!cr?.activeSlotId || cr.activeSlotId === next.slotId)) {
      projectSlotBeltToCombatV491(next, c);
    }
  }
}

function resolveActiveBoundSlotV491(): any | null {
  if (_boundHost?.hasActiveCharacter?.()) {
    const active = _boundHost.getActiveSlot?.();
    if (active && !active.isStandbyPreview && (!_boundSlotRef || active.slotId === _boundSlotRef.slotId)) {
      _boundSlotRef = active;
      return active;
    }
  }
  return _boundSlotRef && !_boundSlotRef.isStandbyPreview ? _boundSlotRef : null;
}

export function syncConsumedPotionToBoundSlotV491(combat: any): void {
  const activeCombat = _boundCombatRef ?? _boundCombatGetter?.();
  if (!combat || !activeCombat || combat !== activeCombat) return;
  const sl = resolveActiveBoundSlotV491();
  if (!sl || !isValidBeltCountsV491(combat.belt)) return;
  ensureSlotBeltStateV491(sl);
  sl.beltState = cloneBeltStateV491(combat.belt);
}

export function captureLiveBeltToSlotIfBoundV491(slot: any, combat: any): void {
  if (!slot || slot.isStandbyPreview) return;
  ensureSlotBeltStateV491(slot);
  const activeCombat = _boundCombatRef ?? _boundCombatGetter?.();
  if (_boundSlotRef && _boundSlotRef.slotId === slot.slotId && combat && combat === activeCombat && isValidBeltCountsV491(combat.belt)) {
    slot.beltState = cloneBeltStateV491(combat.belt);
  }
}

export function projectSlotBeltToCombatV491(slot: any, combat: any): void {
  if (!combat) return;
  if (!slot || slot.isStandbyPreview) {
    combat.belt = fullBeltStateV491();
    return;
  }
  const { beltState } = ensureSlotBeltStateV491(slot);
  combat.belt = cloneBeltStateV491(beltState);
}

export function musterSlotBeltAtCampV491(slot: any, combat?: any, bumpEpoch = true): void {
  if (combat) {
    combat.belt = fullBeltStateV491();
    if (combat.merc) {
      delete combat.merc.mercAutoHealReadyTick;
      delete combat.merc.mercAutoHealObservedTick;
    }
  }
  if (!isPlainObj(slot) || slot.isStandbyPreview) return;
  const interval = beltSupplyIntervalForDifficultyV491(typeof slot.difficulty === 'string' ? slot.difficulty : undefined);
  const changed = !isValidBeltCountsV491(slot.beltState)
    || slot.beltState.heal !== 4 || slot.beltState.mana !== 4 || slot.beltState.rejuv !== 4
    || !isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)
    || slot.beltSupplyWaveProgress.remainder !== 0 || slot.beltSupplyWaveProgress.interval !== interval;
  slot.beltState = fullBeltStateV491();
  slot.beltSupplyWaveProgress = { remainder: 0, interval };
  const curEp = Number.isSafeInteger(slot.beltMusterEpochV491) ? Number(slot.beltMusterEpochV491) : 0;
  if (bumpEpoch || changed) slot.beltMusterEpochV491 = Math.max(0, curEp) + 1;
}

export function computeSingleWaveBeltDeltaV491(
  progress: SlotBeltSupplyProgressV491,
  wave: BeltWaveInputLikeV491,
): BeltWaveSupplyDeltaV491 {
  const targetN = beltSupplyIntervalForDifficultyV491(wave.difficulty);
  const baseP = progress.interval === targetN
    ? progress.remainder
    : Math.min(targetN - 1, Math.max(0, Math.floor((progress.remainder * targetN) / progress.interval)));
  const total = baseP + 1;
  const grants = Math.floor(total / targetN);
  const nextProgress: SlotBeltSupplyProgressV491 = { remainder: total % targetN, interval: targetN };
  return {
    healDelta: grants,
    manaDelta: grants,
    rejuvDelta: 0,
    fullRefill: false,
    nextProgress,
    supplyTriggered: grants > 0,
  };
}

export function legacySupplyClearedWavesV489(
  belt: Record<BeltPotionKindV491, number> | null | undefined,
  waves: readonly BeltWaveInputLikeV491[],
  count = 1,
  nextIndex = 0,
): void {
  if (!belt || waves.length === 0 || count <= 0) return;
  let index = nextIndex;
  for (let i = 0; i < count; i++) {
    index = (index + waves.length - 1) % waves.length;
    const wave = waves[index];
    if (wave.isBossWave) {
      belt.heal = belt.mana = belt.rejuv = 4;
      return;
    }
    const elite = wave.killedEliteCount > 0 && (wave.difficulty !== 'hell' || (wave.tormentTier ?? 0) > 0);
    belt.heal = Math.min(4, belt.heal + (elite ? 2 : 1));
    belt.mana = Math.min(4, belt.mana + 2);
    if (elite) belt.rejuv = Math.min(4, belt.rejuv + 1);
    if (belt.heal === 4 && belt.mana === 4 && belt.rejuv === 4) return;
  }
}

export function applyBeltDeltaToStateV491(belt: SlotBeltStateV491, delta: BeltWaveSupplyDeltaV491): void {
  if (delta.fullRefill) {
    belt.heal = 4;
    belt.mana = 4;
    belt.rejuv = 4;
    return;
  }
  belt.heal = Math.min(4, belt.heal + delta.healDelta);
  belt.mana = Math.min(4, belt.mana + delta.manaDelta);
  belt.rejuv = Math.min(4, belt.rejuv + delta.rejuvDelta);
}

export function applyClearedWavesToSlotBeltV491(
  slot: any,
  waves: readonly BeltWaveInputLikeV491[],
  count = waves.length,
): BeltWaveSupplyDeltaV491 | null {
  if (!isPlainObj(slot) || waves.length === 0 || count <= 0) return null;
  const state = ensureSlotBeltStateV491(slot);
  let last: BeltWaveSupplyDeltaV491 | null = null;
  let progress = state.beltSupplyWaveProgress;
  for (let i = 0; i < count; i++) {
    const wave = waves[i % waves.length];
    const delta = computeSingleWaveBeltDeltaV491(progress, wave);
    applyBeltDeltaToStateV491(state.beltState, delta);
    progress = delta.nextProgress;
    last = delta;
  }
  slot.beltSupplyWaveProgress = progress;
  return last;
}

export function willNextOnlineWaveTriggerIntervalSupplyV491(
  slot: any,
  difficulty: string | undefined,
  pendingWavesAhead = 0,
): boolean {
  const targetN = beltSupplyIntervalForDifficultyV491(difficulty ?? slot?.difficulty);
  const prog = isPlainObj(slot) && isValidBeltSupplyProgressV491(slot.beltSupplyWaveProgress)
    ? slot.beltSupplyWaveProgress
    : { remainder: 0, interval: targetN };
  const baseP = prog.interval === targetN
    ? prog.remainder
    : Math.min(targetN - 1, Math.max(0, Math.floor((prog.remainder * targetN) / prog.interval)));
  return baseP + Math.max(0, pendingWavesAhead) + 1 >= targetN;
}

export function applyOnlineWaveSlotBeltCommitV491(
  slot: any,
  _loadedHostSlot: any,
  waveInput: BeltWaveInputLikeV491,
  capturedMusterEpoch?: number,
): BeltWaveSupplyDeltaV491 | null {
  if (!slot) return null;
  if (capturedMusterEpoch !== undefined && Number(slot.beltMusterEpochV491 || 0) !== capturedMusterEpoch) return null;
  const beltRef = ensureSlotBeltStateV491(slot);
  const delta = computeSingleWaveBeltDeltaV491(beltRef.beltSupplyWaveProgress, waveInput);
  applyBeltDeltaToStateV491(beltRef.beltState, delta);
  slot.beltSupplyWaveProgress = delta.nextProgress;
  return delta;
}

export function publishOnlineWaveSlotBeltV491(
  activeSlotId: string | undefined,
  liveSlot: any,
  beltDelta: BeltWaveSupplyDeltaV491 | null,
  combat: any,
  capturedMusterEpoch?: number,
): void {
  if (!beltDelta || !liveSlot) return;
  if (capturedMusterEpoch !== undefined && Number(liveSlot.beltMusterEpochV491 || 0) !== capturedMusterEpoch) return;
  const liveBelt = ensureSlotBeltStateV491(liveSlot);
  applyBeltDeltaToStateV491(liveBelt.beltState, beltDelta);
  liveSlot.beltSupplyWaveProgress = beltDelta.nextProgress;
  if (activeSlotId === liveSlot.slotId && combat) projectSlotBeltToCombatV491(liveSlot, combat);
}
