/**
 * PerpetualDusk V4.4 (`v4.4.0.3` · V4.4-M03) · Single-Source 36-Runeword Readiness & W07 Material Readiness
 * Shares 1:1 legality rules with `applyCraftW05SocketInsertV41`:
 *  - Domain-isolated (`normal / expert` wallet + hero/merc/bag/stash items only)
 *  - Exact rune multiplicity in `wallet.runes` (duplicate runes within the same recipe counted accurately)
 *  - `rarity === 'normal'`, `!corrupted`, `!activeRunewordId`, `allowedCategories.includes(base.category)`,
 *    and exact `sockets.length === rw.sequence.length`
 *  - Partial in-progress normal bases must match a strict prefix `sockets[0..k-1] === rw.sequence[0..k-1]`
 *    with all trailing `sockets[k..n-1]` `'empty'`
 *  - Marks shared rune/base contention across multiple `ready_now` recipes with `"库存共享，可择一制作"`
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type BaseKindV4,
  type EquipmentInstanceV41,
  type RuneIdV41,
  type SocketHostContextV41,
} from '../contracts/index.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { evaluateBatchCombineGemsV44, type BatchCombineGemsOutcomeV44 } from './gemBatchCombineV44.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { computeAllowedMaxSocketsV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { V41_RUNE_UPGRADE_RECIPES } from './runesV41.js';
import {
  ALL_36_RUNEWORDS_V41,
  resolveRunewordActionBaseKindsV46,
  resolveRunewordHostContextsV46,
  type RunewordDefinitionV41,
} from './runewordsV41.js';
export { resolveRunewordActionBaseKindsV46, resolveRunewordHostContextsV46 };

export type RunewordReadinessStatusV44 =
  | 'ready_now'
  | 'partial_in_progress'
  | 'missing_base'
  | 'missing_runes';

export interface RunewordCandidateBaseEntryV44 {
  readonly itemUid: string;
  readonly baseId: string;
  readonly baseLabelZh: string;
  readonly containerTagZh: string;
  readonly filledPrefixLength: number;
  readonly remainingSequence: readonly RuneIdV41[];
}

export interface MissingRuneRequirementV44 {
  readonly runeId: RuneIdV41;
  readonly neededCount: number;
  readonly ownedCount: number;
  readonly deficitCount: number;
}

export interface RunewordReadinessEntryV44 {
  readonly runeword: RunewordDefinitionV41;
  readonly actionBaseKinds: readonly (BaseKindV4 | 'armor')[];
  readonly hostContexts: readonly SocketHostContextV41[];
  readonly status: RunewordReadinessStatusV44;
  readonly statusLabelZh: '现在可做' | '半成品可继续' | '差底材' | '差符文';
  readonly isPartialResume: boolean;
  readonly recommendedBase: RunewordCandidateBaseEntryV44 | null;
  readonly nextRuneToInsert: RuneIdV41 | null;
  readonly candidateBaseUids: readonly string[];
  readonly hasPunchableUnsocketedBase: boolean;
  readonly punchableBaseUid: string | null;
  readonly missingRunes: readonly MissingRuneRequirementV44[];
  readonly walletNeededRunes: Readonly<Record<string, number>>;
  readonly sharedStockContention: boolean;
  readonly sharedContentionNoteZh: string | null;
}

export interface RunewordReadinessReportV44 {
  readonly domain: V41SessionState['domain'];
  readonly entries: readonly RunewordReadinessEntryV44[];
  readonly counts: {
    readonly total: number;
    readonly readyNow: number;
    readonly partialInProgress: number;
    readonly missingBase: number;
    readonly missingRunes: number;
  };
}

export interface ReadyRuneUpgradeEntryV44 {
  readonly inputRuneId: RuneIdV41;
  readonly outputRuneId: RuneIdV41;
  readonly inputRuneCount: number;
  readonly ownedInputCount: number;
  readonly requiredGemId: string | null;
  readonly dustCost: number;
  readonly maxCraftableSteps: number;
}

export interface AltarMaterialReadinessV44 {
  readonly gemKeep2Preview: BatchCombineGemsOutcomeV44;
  readonly gemFullG4Preview: BatchCombineGemsOutcomeV44;
  readonly readyRuneUpgrades: readonly ReadyRuneUpgradeEntryV44[];
}

interface OwnedDomainItemV44 {
  readonly item: EquipmentInstanceV41;
  readonly containerTagZh: string;
}

function collectDomainItemsV44(session: V41SessionState): readonly OwnedDomainItemV44[] {
  const list: OwnedDomainItemV44[] = [];
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const it = session.equippedBySlot[s];
    if (it) list.push({ item: it, containerTagZh: '主角在身' });
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    const it = session.mercEquippedBySlot[ms];
    if (it) list.push({ item: it, containerTagZh: '随从在身' });
  }
  for (const it of session.inventory) list.push({ item: it, containerTagZh: '随身背包' });
  for (const it of session.stash ?? []) list.push({ item: it, containerTagZh: '共享仓库' });
  return list;
}

function countRuneMultiplicityV44(seq: readonly RuneIdV41[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const r of seq) map[r] = (map[r] ?? 0) + 1;
  return map;
}

function computeMissingRunesV44(
  neededSeq: readonly RuneIdV41[],
  walletRunes: Readonly<Record<string, number>>,
): readonly MissingRuneRequirementV44[] {
  const mult = countRuneMultiplicityV44(neededSeq);
  const out: MissingRuneRequirementV44[] = [];
  for (const [rid, neededCount] of Object.entries(mult)) {
    const ownedCount = walletRunes[rid] ?? 0;
    if (ownedCount < neededCount) {
      out.push({
        runeId: rid as RuneIdV41,
        neededCount,
        ownedCount,
        deficitCount: neededCount - ownedCount,
      });
    }
  }
  return out;
}

function inspectNormalBasePrefixForRunewordV44(
  owned: OwnedDomainItemV44,
  rw: RunewordDefinitionV41,
  catalog: ItemCatalogLookupV41,
): {
  readonly exactMatch?: RunewordCandidateBaseEntryV44;
  readonly isPunchableZeroSocket?: boolean;
} {
  const { item, containerTagZh } = owned;
  if (item.rarity !== 'normal' || item.corrupted || item.activeRunewordId !== null) return {};
  const base = catalog.getBaseById(item.baseId);
  if (!base || !rw.allowedCategories.includes(base.category)) return {};

  if (item.sockets.length === 0) {
    const maxSoc = computeAllowedMaxSocketsV41(base, 'normal');
    return maxSoc >= rw.sequence.length ? { isPunchableZeroSocket: true } : {};
  }
  if (item.sockets.length !== rw.sequence.length) return {};

  let prefixLen = 0;
  let seenEmpty = false;
  for (let i = 0; i < item.sockets.length; i++) {
    const s = item.sockets[i];
    if (s.kind === 'empty') {
      seenEmpty = true;
      continue;
    }
    if (seenEmpty || s.kind !== 'rune' || s.runeId !== rw.sequence[i]) return {};
    prefixLen += 1;
  }
  if (prefixLen >= rw.sequence.length) return {};

  return {
    exactMatch: {
      itemUid: item.itemUid,
      baseId: item.baseId,
      baseLabelZh: base.label,
      containerTagZh,
      filledPrefixLength: prefixLen,
      remainingSequence: rw.sequence.slice(prefixLen),
    },
  };
}

function evaluateSingleRunewordV44(
  rw: RunewordDefinitionV41,
  ownedItems: readonly OwnedDomainItemV44[],
  walletRunes: Readonly<Record<string, number>>,
  catalog: ItemCatalogLookupV41,
): Omit<RunewordReadinessEntryV44, 'sharedStockContention' | 'sharedContentionNoteZh'> {
  const actionBaseKinds = resolveRunewordActionBaseKindsV46(rw);
  const hostContexts = resolveRunewordHostContextsV46(rw);
  const partials: RunewordCandidateBaseEntryV44[] = [];
  const cleanBases: RunewordCandidateBaseEntryV44[] = [];
  let punchableBaseUid: string | null = null;

  for (const ow of ownedItems) {
    const insp = inspectNormalBasePrefixForRunewordV44(ow, rw, catalog);
    if (insp.isPunchableZeroSocket && !punchableBaseUid) punchableBaseUid = ow.item.itemUid;
    if (insp.exactMatch) {
      if (insp.exactMatch.filledPrefixLength > 0) partials.push(insp.exactMatch);
      else cleanBases.push(insp.exactMatch);
    }
  }
  partials.sort((a, b) => b.filledPrefixLength - a.filledPrefixLength);

  for (const p of partials) {
    const miss = computeMissingRunesV44(p.remainingSequence, walletRunes);
    if (miss.length === 0) {
      return {
        runeword: rw, actionBaseKinds, hostContexts, status: 'ready_now', statusLabelZh: '现在可做', isPartialResume: true,
        recommendedBase: p, nextRuneToInsert: p.remainingSequence[0] ?? null,
        candidateBaseUids: [p.itemUid, ...cleanBases.map((c) => c.itemUid)],
        hasPunchableUnsocketedBase: Boolean(punchableBaseUid), punchableBaseUid,
        missingRunes: [], walletNeededRunes: countRuneMultiplicityV44(p.remainingSequence),
      };
    }
  }

  const fullMiss = computeMissingRunesV44(rw.sequence, walletRunes);
  if (cleanBases.length > 0 && fullMiss.length === 0) {
    const first = cleanBases[0];
    return {
      runeword: rw, actionBaseKinds, hostContexts, status: 'ready_now', statusLabelZh: '现在可做', isPartialResume: false,
      recommendedBase: first, nextRuneToInsert: rw.sequence[0] ?? null,
      candidateBaseUids: cleanBases.map((c) => c.itemUid),
      hasPunchableUnsocketedBase: Boolean(punchableBaseUid), punchableBaseUid,
      missingRunes: [], walletNeededRunes: countRuneMultiplicityV44(rw.sequence),
    };
  }

  if (partials.length > 0) {
    const bestP = partials[0];
    const pMiss = computeMissingRunesV44(bestP.remainingSequence, walletRunes);
    return {
      runeword: rw, actionBaseKinds, hostContexts, status: 'partial_in_progress', statusLabelZh: '半成品可继续', isPartialResume: true,
      recommendedBase: bestP, nextRuneToInsert: bestP.remainingSequence[0] ?? null,
      candidateBaseUids: partials.map((p) => p.itemUid),
      hasPunchableUnsocketedBase: Boolean(punchableBaseUid), punchableBaseUid,
      missingRunes: pMiss, walletNeededRunes: countRuneMultiplicityV44(bestP.remainingSequence),
    };
  }

  if (fullMiss.length === 0) {
    return {
      runeword: rw, actionBaseKinds, hostContexts, status: 'missing_base', statusLabelZh: '差底材', isPartialResume: false,
      recommendedBase: null, nextRuneToInsert: rw.sequence[0] ?? null, candidateBaseUids: [],
      hasPunchableUnsocketedBase: Boolean(punchableBaseUid), punchableBaseUid,
      missingRunes: [], walletNeededRunes: countRuneMultiplicityV44(rw.sequence),
    };
  }

  return {
    runeword: rw, actionBaseKinds, hostContexts, status: 'missing_runes', statusLabelZh: '差符文', isPartialResume: false,
    recommendedBase: cleanBases[0] ?? null, nextRuneToInsert: rw.sequence[0] ?? null,
    candidateBaseUids: cleanBases.map((c) => c.itemUid),
    hasPunchableUnsocketedBase: Boolean(punchableBaseUid), punchableBaseUid,
    missingRunes: fullMiss, walletNeededRunes: countRuneMultiplicityV44(rw.sequence),
  };
}

export function evaluateRunewordReadinessV44(
  session: V41SessionState,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): RunewordReadinessReportV44 {
  const ownedItems = collectDomainItemsV44(session);
  const rawEntries = ALL_36_RUNEWORDS_V41.map((rw) =>
    evaluateSingleRunewordV44(rw, ownedItems, session.wallet.runes, catalog),
  );
  const readyList = rawEntries.filter((e) => e.status === 'ready_now');

  const entries: RunewordReadinessEntryV44[] = rawEntries.map((entry) => {
    if (entry.status !== 'ready_now' || readyList.length <= 1) {
      return { ...entry, sharedStockContention: false, sharedContentionNoteZh: null };
    }
    let hasContention = false;
    for (const other of readyList) {
      if (other.runeword.runewordId === entry.runeword.runewordId) continue;
      for (const [rid, needA] of Object.entries(entry.walletNeededRunes)) {
        const needB = other.walletNeededRunes[rid] ?? 0;
        if (needB > 0 && needA + needB > (session.wallet.runes[rid] ?? 0)) hasContention = true;
      }
      const unionBases = new Set([...entry.candidateBaseUids, ...other.candidateBaseUids]);
      const sharedBase = entry.candidateBaseUids.some((u) => other.candidateBaseUids.includes(u));
      if (sharedBase && unionBases.size < 2) hasContention = true;
    }
    return {
      ...entry,
      sharedStockContention: hasContention,
      sharedContentionNoteZh: hasContention ? '库存共享，可择一制作' : null,
    };
  });

  return {
    domain: session.domain,
    entries,
    counts: {
      total: entries.length,
      readyNow: entries.filter((e) => e.status === 'ready_now').length,
      partialInProgress: entries.filter((e) => e.status === 'partial_in_progress').length,
      missingBase: entries.filter((e) => e.status === 'missing_base').length,
      missingRunes: entries.filter((e) => e.status === 'missing_runes').length,
    },
  };
}

export function evaluateAltarMaterialReadinessV44(session: V41SessionState): AltarMaterialReadinessV44 {
  const w = session.wallet;
  const gemKeep2Preview = evaluateBatchCombineGemsV44(w, 'keep_2_for_runes');
  const gemFullG4Preview = evaluateBatchCombineGemsV44(w, 'full_to_g4');
  const readyRuneUpgrades: ReadyRuneUpgradeEntryV44[] = [];

  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    const ownedIn = w.runes[rec.inputRuneId] ?? 0;
    const byRune = Math.floor(ownedIn / rec.inputRuneCount);
    const byDust = rec.dustCost > 0 ? Math.floor(w.arcaneDust / rec.dustCost) : byRune;
    const byGem = rec.requiredGemId ? (w.gems[rec.requiredGemId] ?? 0) : byRune;
    const maxSteps = Math.min(byRune, byDust, byGem);
    if (maxSteps > 0) {
      readyRuneUpgrades.push({
        inputRuneId: rec.inputRuneId,
        outputRuneId: rec.outputRuneId,
        inputRuneCount: rec.inputRuneCount,
        ownedInputCount: ownedIn,
        requiredGemId: rec.requiredGemId,
        dustCost: rec.dustCost,
        maxCraftableSteps: maxSteps,
      });
    }
  }

  return { gemKeep2Preview, gemFullG4Preview, readyRuneUpgrades };
}

export interface RunewordCraftingStepV44 {
  readonly index: number;
  readonly runeId: RuneIdV41;
  readonly state: 'socketed' | 'next' | 'pending';
  readonly ownedCount: number;
}

export interface ActiveRunewordProgressV44 {
  readonly runeword: RunewordDefinitionV41;
  readonly itemUid: string;
  readonly baseLabelZh: string;
  readonly filledCount: number;
  readonly totalSockets: number;
  readonly nextRuneId: RuneIdV41 | null;
  readonly nextRuneOwnedCount: number;
  readonly steps: readonly RunewordCraftingStepV44[];
  readonly missingRunes: readonly MissingRuneRequirementV44[];
}

export function findCompatibleRunewordsForBaseV44(
  item: EquipmentInstanceV41 | null,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): readonly RunewordDefinitionV41[] {
  if (!item || item.rarity !== 'normal' || item.corrupted || item.activeRunewordId !== null) return [];
  const base = catalog.getBaseById(item.baseId);
  if (!base || item.sockets.length === 0) return [];
  const prefixRunes: RuneIdV41[] = [];
  let seenEmpty = false;
  for (const s of item.sockets) {
    if (s.kind === 'empty') {
      seenEmpty = true;
      continue;
    }
    if (seenEmpty || s.kind !== 'rune') return [];
    prefixRunes.push(s.runeId);
  }
  return ALL_36_RUNEWORDS_V41.filter((rw) => {
    if (!rw.allowedCategories.includes(base.category)) return false;
    if (rw.sequence.length !== item.sockets.length) return false;
    for (let i = 0; i < prefixRunes.length; i++) {
      if (rw.sequence[i] !== prefixRunes[i]) return false;
    }
    return true;
  });
}

export function evaluateActiveRunewordProgressV44(params: {
  readonly session: V41SessionState;
  readonly item: EquipmentInstanceV41 | null;
  readonly targetRunewordId?: string | null;
  readonly catalog?: ItemCatalogLookupV41;
}): ActiveRunewordProgressV44 | null {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const { session, item } = params;
  if (!item) return null;
  const compatible = findCompatibleRunewordsForBaseV44(item, catalog);
  if (compatible.length === 0) return null;
  let picked = params.targetRunewordId
    ? compatible.find((rw) => rw.runewordId === params.targetRunewordId) ?? null
    : null;
  const filledCount = item.sockets.filter((s) => s.kind === 'rune').length;
  if (!picked && filledCount > 0) {
    picked = compatible[0];
  }
  if (!picked) return null;
  const base = catalog.getBaseById(item.baseId);
  const remaining = picked.sequence.slice(filledCount);
  const nextRuneId = remaining[0] ?? null;
  const steps: RunewordCraftingStepV44[] = picked.sequence.map((rid, idx) => ({
    index: idx,
    runeId: rid,
    state: idx < filledCount ? 'socketed' : idx === filledCount ? 'next' : 'pending',
    ownedCount: session.wallet.runes[rid] ?? 0,
  }));
  return {
    runeword: picked,
    itemUid: item.itemUid,
    baseLabelZh: base?.label ?? item.baseId,
    filledCount,
    totalSockets: picked.sequence.length,
    nextRuneId,
    nextRuneOwnedCount: nextRuneId ? (session.wallet.runes[nextRuneId] ?? 0) : 0,
    steps,
    missingRunes: computeMissingRunesV44(remaining, session.wallet.runes),
  };
}
