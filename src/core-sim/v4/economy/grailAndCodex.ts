/**
 * PerpetualDusk V4 · Holy Grail & Codex Bidirectional Lookup (Domain-Isolated normal | expert)
 */

import type { BaseKindV4, SaveDomainV4 } from '../contracts/index.js';
import type { EquipmentInstanceV4 } from './fpWorkshop.js';
import { V4_ITEM_BASES, type ItemBaseDefinitionV4 } from './itemBasesV4.js';
import { V4_ENDGAME_ITEM_CATALOG, type CatalogUniqueOrRunewordV4 } from './lootResolver.js';
import { V4_DETAILED_NORMAL_ACQUISITION_NODES, type DetailedNormalAcquisitionNodeV4 } from './normalAcquisition.js';

export interface GrailDomainLedgerV4 {
  readonly domain: SaveDomainV4;
  readonly discoveredCatalogIds: readonly string[];
  readonly discoveredNaturalT0Count: number;
}

export function createEmptyGrailLedgerV4(domain: SaveDomainV4): GrailDomainLedgerV4 {
  return {
    domain,
    discoveredCatalogIds: [],
    discoveredNaturalT0Count: 0,
  };
}

export function recordLootInGrailV4(
  ledger: GrailDomainLedgerV4,
  item: EquipmentInstanceV4,
): GrailDomainLedgerV4 {
  const set = new Set(ledger.discoveredCatalogIds);
  if (item.catalogRefId) set.add(item.catalogRefId);
  return {
    domain: ledger.domain,
    discoveredCatalogIds: Array.from(set).sort(),
    discoveredNaturalT0Count: ledger.discoveredNaturalT0Count + (item.isNaturalT0 ? 1 : 0),
  };
}

export function queryGrailCompletionV4(ledger: GrailDomainLedgerV4): {
  readonly discoveredCount: number;
  readonly totalCatalogCount: number;
  readonly completionRatio: number;
  readonly missingCatalogIds: readonly string[];
} {
  const total = V4_ENDGAME_ITEM_CATALOG.length;
  const foundSet = new Set(ledger.discoveredCatalogIds);
  const missing = V4_ENDGAME_ITEM_CATALOG.map((e) => e.catalogId).filter((id) => !foundSet.has(id));
  return {
    discoveredCount: foundSet.size,
    totalCatalogCount: total,
    completionRatio: total > 0 ? foundSet.size / total : 1,
    missingCatalogIds: missing,
  };
}

export function queryCodexBidirectionalV4(filter: {
  readonly masteryId?: string;
  readonly actionBaseKind?: BaseKindV4;
}): {
  readonly matchingBases: readonly ItemBaseDefinitionV4[];
  readonly matchingCatalogItems: readonly CatalogUniqueOrRunewordV4[];
  readonly deterministicNormalNodes: readonly DetailedNormalAcquisitionNodeV4[];
} {
  const matchingBases = V4_ITEM_BASES.filter((b) =>
    !filter.actionBaseKind || b.actionBaseKind === filter.actionBaseKind,
  );
  const baseIdSet = new Set(matchingBases.map((b) => b.baseId));

  const matchingCatalogItems = V4_ENDGAME_ITEM_CATALOG.filter((c) => {
    const byMastery = !filter.masteryId || c.recommendedMasteries.includes(filter.masteryId);
    const byBase = !filter.actionBaseKind || baseIdSet.has(c.baseId);
    return byMastery && byBase;
  });

  const deterministicNormalNodes = V4_DETAILED_NORMAL_ACQUISITION_NODES.filter((n) =>
    !filter.actionBaseKind || n.grantedBaseIds.some((bid) => baseIdSet.has(bid)),
  );

  return { matchingBases, matchingCatalogItems, deterministicNormalNodes };
}
