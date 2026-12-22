/**
 * PerpetualDusk V4.3 (v4.3.0.15) · Deterministic Host Slot Identity Allocator & Duplicate-Slot Self-Heal
 * Pure Zero-DOM module (no window/document/Date.now/Math.random).
 * Fixes cross-reload deterministic `_slotSeq` / PRNG `slotId` collisions and losslessly splits already-collided roster saves.
 */

import { MASTERY_DEFS } from '../../data/index.js';
import {
  buildFreshSandboxRealmV4,
  buildPureZeroLegacyRealmV4,
  nextDetUint32V4,
  provisionSlotStarterGearV43,
} from './shellDagAndSlotsV4.js';

export interface RekeyedHostSlotRecordV43 {
  readonly slot: any;
  readonly index: number;
  readonly oldSlotId: string;
  readonly newSlotId: string;
}

export interface HostSlotRepairOutcomeV43 {
  readonly repairedCount: number;
  readonly rekeyedSlots: readonly RekeyedHostSlotRecordV43[];
}

export function parseHostSlotSeqV43(slotId: unknown): number {
  if (typeof slotId !== 'string' || !slotId) return 0;
  const m = /^slot_(?:sc|hc)_([0-9a-z]+)(?:_|$)/i.exec(slotId.trim());
  if (!m) return 0;
  const parsed = parseInt(m[1], 36);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function computeNextHostSlotSeqV43(slots: readonly any[], currentSeq = 0): number {
  let maxSeq = Math.max(0, Math.floor(Number(currentSeq) || 0));
  if (Array.isArray(slots)) {
    maxSeq = Math.max(maxSeq, slots.length);
    for (const s of slots) {
      if (!s || s.isStandbyPreview) continue;
      maxSeq = Math.max(maxSeq, parseHostSlotSeqV43(s.slotId));
    }
  }
  return maxSeq + 1;
}

function hashRosterFingerprintV43(slots: readonly any[], saltSeq: number): number {
  let h = (0x811c9dc5 ^ Math.imul(saltSeq + 1, 0x9e3779b1)) >>> 0;
  if (Array.isArray(slots)) {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const token = `${i}:${String(s?.slotId || '')}:${String(s?.heroName || '')}:${Number(s?.level || 1)}`;
      for (let c = 0; c < token.length; c++) {
        h ^= token.charCodeAt(c);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
    }
  }
  return h >>> 0;
}

export function allocateUniqueHostSlotIdV43(
  slots: readonly any[],
  realm: string,
  seqHint?: number,
): { readonly slotId: string; readonly nextSeq: number } {
  const prefix = realm === 'hardcore' ? 'hc' : 'sc';
  const used = new Set<string>();
  if (Array.isArray(slots)) {
    for (const s of slots) {
      const sid = typeof s?.slotId === 'string' ? s.slotId.trim() : '';
      if (sid) used.add(sid);
    }
  }
  let seq = Math.max(Math.floor(Number(seqHint) || 0), computeNextHostSlotSeqV43(slots, 0));
  let fp = hashRosterFingerprintV43(slots, seq);
  for (let guard = 0; guard < 4096; guard++) {
    const mix = ((fp ^ nextDetUint32V4() ^ Math.imul(seq + guard, 0x85ebca6b)) >>> 0) % 46656;
    const suffix = mix.toString(36).padStart(3, '0');
    const cand = `slot_${prefix}_${seq.toString(36)}_${suffix}`;
    if (!used.has(cand)) {
      return { slotId: cand, nextSeq: seq };
    }
    seq += 1;
    fp = Math.imul(fp ^ seq, 0x01000193) >>> 0;
  }
  return { slotId: `slot_${prefix}_${seq.toString(36)}_zz9`, nextSeq: seq };
}

export function hasDuplicateHostSlotsV43(slots: readonly any[] | undefined | null): boolean {
  if (!Array.isArray(slots) || slots.length === 0) return false;
  const seenHost = new Set<string>();
  const seenV41 = new Set<string>();
  for (const s of slots) {
    if (!s || s.isStandbyPreview) continue;
    const sid = typeof s.slotId === 'string' ? s.slotId.trim() : '';
    if (!sid || seenHost.has(sid)) return true;
    seenHost.add(sid);
    const v41Id = typeof s._v41SlotId === 'string' ? s._v41SlotId.trim() : '';
    if (v41Id) {
      const dom = s.realm === 'hardcore' ? 'expert' : 'normal';
      const coord = `${dom}:${v41Id}`;
      if (seenV41.has(coord)) return true;
      seenV41.add(coord);
    }
  }
  return false;
}

function chooseKeeperIndexV43(
  slots: readonly any[],
  indices: readonly number[],
  sid: string,
  preferred?: ReadonlyMap<string, number>,
): number {
  const pref = preferred?.get(sid);
  if (typeof pref === 'number' && indices.includes(pref)) return pref;
  let bestIdx = indices[0];
  let bestLvl = Number(slots[bestIdx]?.level || 1);
  for (let i = 1; i < indices.length; i++) {
    const idx = indices[i];
    const lvl = Number(slots[idx]?.level || 1);
    if (lvl > bestLvl) {
      bestLvl = lvl;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

function ensureRekeyedSlotLedgerAndRealmV43(cr: any, slot: any): void {
  if (!cr || !slot) return;
  const cleanRealm = slot.realm === 'hardcore' ? 'hardcore' : 'softcore';
  const seasonId = String(slot.seasonId || 'pioneer_s1');
  const rKey = `${cleanRealm}:${seasonId}`;
  if (cr.realms && !cr.realms[rKey]) {
    cr.realms[rKey] = seasonId.startsWith('pioneer')
      ? buildPureZeroLegacyRealmV4(cleanRealm, seasonId)
      : buildFreshSandboxRealmV4(cleanRealm);
  }
  if (!cr.itemsLedger || typeof cr.itemsLedger !== 'object') return;
  const prefix = `char:${slot.slotId}:`;
  const hasAny = Object.values<any>(cr.itemsLedger).some((it) => typeof it?.ownerScope === 'string' && it.ownerScope.startsWith(prefix));
  if (hasAny) return;
  const validPri = (MASTERY_DEFS as any)[slot.primaryMastery] ? slot.primaryMastery : 'storm_sorcery';
  const doc = slot.charBuild?.doctrine === 'C' || slot.charBuild?.doctrine === 'B' ? slot.charBuild.doctrine : 'A';
  const isPioneer = seasonId.startsWith('pioneer') || Number(slot.level || 1) < 88;
  const registerFn = (item: any, realmKey: string, ownerScope: string) => {
    if (!item) return;
    item.realmKey = realmKey;
    item.ownerScope = ownerScope;
    cr.itemsLedger[item.uid] = item;
  };
  provisionSlotStarterGearV43(slot.slotId, rKey, validPri, doc, isPioneer, registerFn);
}

export function repairDuplicateHostSlotsV43(
  cr: any,
  preferredKeepIndicesBySlotId?: ReadonlyMap<string, number>,
): HostSlotRepairOutcomeV43 {
  const slots: any[] = Array.isArray(cr?.slots) ? cr.slots : [];
  if (slots.length === 0) return { repairedCount: 0, rekeyedSlots: [] };
  cr._slotSeq = computeNextHostSlotSeqV43(slots, cr._slotSeq || 0) - 1;
  if (!hasDuplicateHostSlotsV43(slots)) return { repairedCount: 0, rekeyedSlots: [] };

  const groups = new Map<string, number[]>();
  const emptyIndices: number[] = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s || s.isStandbyPreview) continue;
    const sid = typeof s.slotId === 'string' ? s.slotId.trim() : '';
    if (!sid) emptyIndices.push(i);
    else groups.set(sid, [...(groups.get(sid) ?? []), i]);
  }

  const rekeyed: RekeyedHostSlotRecordV43[] = [];
  const rekeyAt = (idx: number, oldSid: string) => {
    const s = slots[idx];
    const alloc = allocateUniqueHostSlotIdV43(slots, s.realm || 'softcore', (cr._slotSeq || 0) + 1);
    cr._slotSeq = alloc.nextSeq;
    s.slotId = alloc.slotId;
    const dom = s.realm === 'hardcore' ? 'expert' : 'normal';
    s._v41SlotId = `v41_${dom}_${alloc.slotId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    delete s._v41CreatedLogicalMs;
    ensureRekeyedSlotLedgerAndRealmV43(cr, s);
    rekeyed.push({ slot: s, index: idx, oldSlotId: oldSid, newSlotId: alloc.slotId });
  };

  for (const idx of emptyIndices) rekeyAt(idx, '');
  for (const [sid, indices] of groups.entries()) {
    if (indices.length <= 1) continue;
    const keepIdx = chooseKeeperIndexV43(slots, indices, sid, preferredKeepIndicesBySlotId);
    for (const idx of indices) {
      if (idx !== keepIdx) rekeyAt(idx, sid);
    }
  }

  const seenV41 = new Map<string, number>();
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s || s.isStandbyPreview || typeof s._v41SlotId !== 'string' || !s._v41SlotId.trim()) continue;
    const dom = s.realm === 'hardcore' ? 'expert' : 'normal';
    const key = `${dom}:${s._v41SlotId.trim()}`;
    if (!seenV41.has(key)) {
      seenV41.set(key, i);
      continue;
    }
    s._v41SlotId = `v41_${dom}_${String(s.slotId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    delete s._v41CreatedLogicalMs;
    if (!rekeyed.some((r) => r.index === i)) {
      rekeyed.push({ slot: s, index: i, oldSlotId: s.slotId, newSlotId: s.slotId });
    }
  }

  if (!slots.some((s) => s && !s.isStandbyPreview && s.slotId === cr.activeSlotId)) {
    const fallback = slots.find((s) => s && !s.isStandbyPreview && !s.isFallenHardcore) ?? slots[0];
    cr.activeSlotId = fallback?.slotId ?? '';
  }
  return { repairedCount: rekeyed.length, rekeyedSlots: rekeyed };
}
