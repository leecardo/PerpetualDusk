/**
 * PerpetualDusk V4.3 · Carrier Local Stats Builders, Compiler Loadout View,
 * and Cap/Overflow Telemetry Helpers (Pure Zero-DOM).
 * Extracted in Phase 0 (v4.3.0.1) to drop loadoutAggregatorV41 <= 21.5 KB
 * and prepare isolated per-carrier IAS & overflow telemetry for v4.3.0.2 ~ v4.3.0.10.
 */

import type {
  CharacterBuildSpecV4,
  ConversionEdgeSpecV4,
  EquipmentInstanceV41,
  EquipmentStatPayloadV41,
  FourAttrMapV41,
  RelicSatchelV41,
  Vec6,
} from '../contracts/index.js';
import type { EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import { UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import { getEndgameCatalogEntryByIdV41 } from './catalogUniquesAndSetsV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export { UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
export const ZERO6_V43: Vec6 = [0, 0, 0, 0, 0, 0];

export function addVec6V43(a: Vec6, b?: Vec6): Vec6 {
  if (!b) return a;
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]];
}

export interface HandCarrierStatsV41 {
  readonly itemUid: string;
  readonly baseId: string;
  readonly category: string;
  readonly actionBaseKind: string;
  readonly twoHanded: boolean;
  readonly basePhys: number;
  readonly localEd: number;
  readonly effectivePhys: number;
  readonly localFlat: Vec6;
  readonly localIasPct: number;
  readonly localCritChance: number;
  readonly blockChance: number;
}

export interface BootCarrierStatsV41 {
  readonly itemUid: string;
  readonly baseId: string;
  readonly bootStyle: 'light_boot' | 'iron_boot';
  readonly baseKickPhys: number;
  readonly localBootEd: number;
  readonly effectiveKickPhys: number;
  readonly localBootFlat: Vec6;
  readonly localBootIasPct: number;
}

export interface CarrierLocalSpeedSummaryV43 {
  readonly mainHandLocalIasPct: number;
  readonly offHandLocalIasPct: number;
  readonly shieldLocalIasPct: number;
  readonly bootLocalIasPct: number;
}

export interface LoadoutOverflowTelemetryV43 {
  readonly stage2ConversionSumRatio: number;
  readonly stage2ConversionOverflowRatio: number;
  readonly physDrOverflowRatio: number;
  readonly dodgeOverflowRatio: number;
  readonly parryOverflowRatio: number;
  readonly manaShieldOverflowRatio: number;
  readonly reservationEfficiencyOverflowRatio: number;
  readonly globalCritOverflowRatio: number;
}

export function extractCarrierLocalSpeedsV43(
  mh: HandCarrierStatsV41 | null,
  oh: HandCarrierStatsV41 | null,
  bt: BootCarrierStatsV41 | null,
): CarrierLocalSpeedSummaryV43 {
  return {
    mainHandLocalIasPct: mh?.actionBaseKind === 'W' ? mh.localIasPct : 0,
    offHandLocalIasPct: oh?.actionBaseKind === 'W' ? oh.localIasPct : 0,
    shieldLocalIasPct: oh?.actionBaseKind === 'B' ? oh.localIasPct : 0,
    bootLocalIasPct: bt?.localBootIasPct ?? 0,
  };
}

export function evaluateLoadoutOverflowTelemetryV43(raw: {
  readonly stage2Conversions: readonly ConversionEdgeSpecV4[];
  readonly physDr: number;
  readonly dodge: number;
  readonly parry: number;
  readonly msRatio: number;
  readonly resvEff: number;
  readonly globalCritChance: number;
  readonly critCap?: number;
}): LoadoutOverflowTelemetryV43 {
  const s2Sum = raw.stage2Conversions.reduce((acc, e) => acc + Math.max(0, e.ratio || 0), 0);
  const critCap = raw.critCap ?? UNIFIED_CRIT_CHANCE_CAP_V43;
  return Object.freeze({
    stage2ConversionSumRatio: s2Sum,
    stage2ConversionOverflowRatio: Math.max(0, s2Sum - 1.0),
    physDrOverflowRatio: Math.max(0, raw.physDr - 0.50),
    dodgeOverflowRatio: Math.max(0, raw.dodge - 0.60),
    parryOverflowRatio: Math.max(0, raw.parry - 0.50),
    manaShieldOverflowRatio: Math.max(0, raw.msRatio - 0.75),
    reservationEfficiencyOverflowRatio: Math.max(0, raw.resvEff - 0.60),
    globalCritOverflowRatio: Math.max(0, raw.globalCritChance - critCap),
  });
}

export function collectItemPayloadsV43(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41,
): readonly { readonly sourceTag: string; readonly payload: EquipmentStatPayloadV41 }[] {
  const base = catalog.getBaseById(item.baseId);
  if (!base) return [];
  const list: { readonly sourceTag: string; readonly payload: EquipmentStatPayloadV41 }[] = [];
  if (base.implicitPayload) list.push({ sourceTag: `${item.itemUid}:implicit`, payload: base.implicitPayload });
  const catEntry = getEndgameCatalogEntryByIdV41(item.catalogRefId);
  if (catEntry) list.push({ sourceTag: `${item.itemUid}:catalog:${catEntry.catalogId}`, payload: catEntry.mechanismPayload });
  for (const aff of item.affixes) list.push({ sourceTag: `${item.itemUid}:affix:${aff.affixId}`, payload: aff.payload });
  if (item.runewordPayload) list.push({ sourceTag: `${item.itemUid}:runeword`, payload: item.runewordPayload });
  if (item.corruptionPayload) list.push({ sourceTag: `${item.itemUid}:corrupt`, payload: item.corruptionPayload });
  item.sockets.forEach((soc, idx) => {
    if (soc.kind === 'gem') {
      const g = catalog.getGemById(soc.gemId);
      if (g) list.push({ sourceTag: `${item.itemUid}:soc${idx}:${soc.gemId}`, payload: g.byHost[base.socketHostContext] });
    } else if (soc.kind === 'rune') {
      const r = catalog.getRuneById(soc.runeId);
      if (r) list.push({ sourceTag: `${item.itemUid}:soc${idx}:${soc.runeId}`, payload: r.byHost[base.socketHostContext] });
    } else if (soc.kind === 'jewel') {
      list.push({ sourceTag: `${item.itemUid}:soc${idx}:${soc.jewel.jewelUid}`, payload: soc.jewel.payload });
    }
  });
  return list;
}

export function buildHandCarrierV43(
  item: EquipmentInstanceV41 | undefined,
  isActive: boolean,
  catalog: ItemCatalogLookupV41,
): HandCarrierStatsV41 | null {
  if (!item || !isActive) return null;
  const base = catalog.getBaseById(item.baseId);
  if (!base) return null;
  let localEd = 0; let localFlat: Vec6 = ZERO6_V43; let localIasPct = 0; let localCrit = 0; let blockBonus = 0;
  for (const { payload } of collectItemPayloadsV43(item, catalog)) {
    if (base.actionBaseKind === 'W' || base.actionBaseKind === 'B') {
      localEd += payload.localEd ?? 0;
      localFlat = addVec6V43(localFlat, payload.localFlat);
      localIasPct += payload.localIasPct ?? 0;
      localCrit += payload.localCritChance ?? 0;
    }
    if (base.actionBaseKind === 'B') blockBonus += payload.localBlockBonus ?? 0;
  }
  return {
    itemUid: item.itemUid, baseId: base.baseId, category: base.category,
    actionBaseKind: base.actionBaseKind, twoHanded: base.twoHanded,
    basePhys: base.basePhys, localEd, effectivePhys: base.basePhys * (1 + localEd) + localFlat[0],
    localFlat, localIasPct, localCritChance: localCrit, blockChance: Math.min(0.75, base.baseBlockChance + blockBonus),
  };
}

export function buildBootCarrierV43(
  item: EquipmentInstanceV41 | undefined,
  isActive: boolean,
  catalog: ItemCatalogLookupV41,
): BootCarrierStatsV41 | null {
  if (!item || !isActive) return null;
  const base = catalog.getBaseById(item.baseId);
  if (!base || base.actionBaseKind !== 'K') return null;
  let localEd = 0; let localFlat: Vec6 = ZERO6_V43; let localIas = 0;
  for (const { payload } of collectItemPayloadsV43(item, catalog)) {
    localEd += payload.localEd ?? 0;
    localFlat = addVec6V43(localFlat, payload.localFlat);
    localIas += payload.localIasPct ?? 0;
  }
  return {
    itemUid: item.itemUid, baseId: base.baseId,
    bootStyle: base.category === 'light_boot' ? 'light_boot' : 'iron_boot',
    baseKickPhys: base.basePhys, localBootEd: localEd,
    effectiveKickPhys: base.basePhys * (1 + localEd) + localFlat[0],
    localBootFlat: localFlat, localBootIasPct: localIas,
  };
}

function mapCategoryForV4Compiler(cat: string): any {
  return cat === 'light_shield' || cat === 'round_shield' || cat === 'tower_shield' ? 'shield' : cat;
}

export function deriveSatchelPermStatsV43(satchel: RelicSatchelV41, heroLevel: number): FourAttrMapV41 {
  let out: FourAttrMapV41 = { str: 0, dex: 0, vit: 0, ene: 0 };
  for (const r of satchel.equippedRelics) {
    if (heroLevel < r.reqLevel) continue;
    out = {
      str: out.str + Math.max(0, Math.floor(r.payload.permStats?.str ?? 0)),
      dex: out.dex + Math.max(0, Math.floor(r.payload.permStats?.dex ?? 0)),
      vit: out.vit + Math.max(0, Math.floor(r.payload.permStats?.vit ?? 0)),
      ene: out.ene + Math.max(0, Math.floor(r.payload.permStats?.ene ?? 0)),
    };
  }
  return out;
}

export function buildCompilerLoadoutViewV43(
  build: CharacterBuildSpecV4,
  mh: HandCarrierStatsV41 | null,
  oh: HandCarrierStatsV41 | null,
  bt: BootCarrierStatsV41 | null,
): EquipmentLoadoutV4 {
  return {
    mainHand: mh ? {
      itemId: mh.itemUid, slotKind: 'weapon', category: mapCategoryForV4Compiler(mh.category),
      twoHanded: mh.twoHanded, basePhys: mh.basePhys, localEd: mh.localEd,
      localFlat: mh.localFlat, localIasPct: mh.localIasPct, localCritChance: mh.localCritChance,
    } : undefined,
    offHand: oh ? {
      itemId: oh.itemUid, slotKind: oh.actionBaseKind === 'W' ? 'weapon' : 'offhand',
      category: mapCategoryForV4Compiler(oh.category), basePhys: oh.basePhys,
      localEd: oh.localEd, localFlat: oh.localFlat, localIasPct: oh.localIasPct, blockChance: oh.blockChance,
    } : undefined,
    boots: bt ? {
      itemId: bt.itemUid, bootStyle: bt.bootStyle, baseKickPhys: bt.baseKickPhys,
      localBootEd: bt.localBootEd, bootFlat: bt.localBootFlat,
    } : undefined,
    primaryClassId: build.primaryClassId,
    allowShapeshiftClawBody: build.primaryMasteryId === '8B',
    allowDualCrossbows: build.primaryMasteryId === '7A',
    allowUnarmedMainWithShield: build.primaryMasteryId === '5B',
  };
}
