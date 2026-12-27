/**
 * PerpetualDusk V4.3 · Carrier Local Stats Builders, Compiler Loadout View,
 * and Cap/Overflow Telemetry Helpers (Pure Zero-DOM).
 * Extracted in Phase 0 (v4.3.0.1) to drop loadoutAggregatorV41 <= 21.5 KB
 * and prepare isolated per-carrier IAS & overflow telemetry for v4.3.0.2 ~ v4.3.0.10.
 */

import {
  V4_POINT_BUDGET,
  type CharacterBuildSpecV4,
  type ConversionEdgeSpecV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type FourAttrMapV41,
  type PrimarySlotIdV4,
  type RelicSatchelV41,
  type Vec6,
} from '../contracts/index.js';
import type { EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import { CAST_FCR_BREAKPOINTS_V4, DEPLOY_SPEED_BREAKPOINTS_V4 } from '../foundation/breakpoints.js';
import { computeSoftCommandPointsV4, UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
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
  readonly blockOverflowRatio?: number;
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
  readonly maxResOverflowByElement: Vec6;
  readonly skillLevelOverflowBySlot: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly inheritanceLevelOverflow: number;
  readonly fcrOverflowPct: number;
  readonly deploySpeedOverflowPct: number;
  readonly commandDiscreteCapOverflow: number;
  readonly effectiveSoftCommandPoints: number;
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
  readonly maxResBonus?: Vec6;
  readonly critCap?: number;
  readonly build?: CharacterBuildSpecV4;
  readonly allSkills?: number;
  readonly classSkills?: Readonly<Record<string, number>>;
  readonly primarySlotSoft?: Partial<Record<PrimarySlotIdV4, number>>;
  readonly inheritanceSpecificSoft?: number;
  readonly globalFcrPct?: number;
  readonly deploySpeedPct?: number;
  readonly commandPerm?: number;
}): LoadoutOverflowTelemetryV43 {
  const s2ByFrom: Record<string, number> = {};
  for (const e of raw.stage2Conversions) {
    s2ByFrom[e.from] = (s2ByFrom[e.from] ?? 0) + Math.max(0, e.ratio || 0);
  }
  const s2Sum = Object.values(s2ByFrom).reduce((m, v) => Math.max(m, v), 0);
  const critCap = raw.critCap ?? UNIFIED_CRIT_CHANCE_CAP_V43;
  const maxSlvl = V4_POINT_BUDGET.maxEffectiveSkillLevel;
  const b = raw.build;
  const priHard = b ? b.primaryPoints.P + b.primaryPoints.Q + b.primaryPoints.T + b.primaryPoints.U : 0;
  const genSoft = Math.max(0, Math.floor(raw.allSkills ?? 0))
    + (b ? Math.max(0, Math.floor(raw.classSkills?.[b.primaryClassId] ?? 0)) : 0);
  const slotOv: Record<PrimarySlotIdV4, number> = { P: 0, Q: 0, T: 0, U: 0 };
  if (b) {
    for (const s of ['P', 'Q', 'T', 'U'] as const) {
      if (priHard >= V4_POINT_BUDGET.slotUnlockHardPoints[s]) {
        const rawLv = 1 + Math.max(0, Math.floor(b.primaryPoints[s])) + genSoft + Math.max(0, Math.floor(raw.primarySlotSoft?.[s] ?? 0));
        slotOv[s] = Math.max(0, rawLv - maxSlvl);
      }
    }
  }
  const hInh = b && b.level >= V4_POINT_BUDGET.secondaryUnlockLevel && b.secondary.kind !== 'none'
    ? Math.max(0, Math.floor(b.secondaryPoints.inh)) : 0;
  const inhOv = hInh >= 1 ? Math.max(0, hInh + Math.max(0, Math.floor(raw.inheritanceSpecificSoft ?? 0)) - maxSlvl) : 0;
  const maxFcrBp = CAST_FCR_BREAKPOINTS_V4[CAST_FCR_BREAKPOINTS_V4.length - 1];
  const maxDeployBp = DEPLOY_SPEED_BREAKPOINTS_V4[DEPLOY_SPEED_BREAKPOINTS_V4.length - 1];
  const cmdPerm = Math.max(0, raw.commandPerm ?? 0);
  const mrb = raw.maxResBonus ?? ZERO6_V43;
  const maxResOv: Vec6 = [
    0,
    Math.max(0, (mrb[1] ?? 0) - 20),
    Math.max(0, (mrb[2] ?? 0) - 20),
    Math.max(0, (mrb[3] ?? 0) - 20),
    Math.max(0, (mrb[4] ?? 0) - 20),
    Math.max(0, (mrb[5] ?? 0) - 20),
  ];
  return Object.freeze({
    stage2ConversionSumRatio: s2Sum,
    stage2ConversionOverflowRatio: Math.max(0, s2Sum - 1.0),
    physDrOverflowRatio: Math.max(0, raw.physDr - 0.50),
    dodgeOverflowRatio: Math.max(0, raw.dodge - 0.60),
    parryOverflowRatio: Math.max(0, raw.parry - 0.50),
    manaShieldOverflowRatio: Math.max(0, raw.msRatio - 0.75),
    reservationEfficiencyOverflowRatio: Math.max(0, raw.resvEff - 0.60),
    globalCritOverflowRatio: Math.max(0, raw.globalCritChance - critCap),
    maxResOverflowByElement: Object.freeze(maxResOv),
    skillLevelOverflowBySlot: Object.freeze(slotOv),
    inheritanceLevelOverflow: inhOv,
    fcrOverflowPct: Math.max(0, (raw.globalFcrPct ?? 0) - maxFcrBp),
    deploySpeedOverflowPct: Math.max(0, (raw.deploySpeedPct ?? 0) - maxDeployBp),
    commandDiscreteCapOverflow: Math.max(0, cmdPerm - 120),
    effectiveSoftCommandPoints: computeSoftCommandPointsV4(cmdPerm),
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
  if (catEntry) {
    const payload = catEntry.mechanismPayload;
    const effect = payload.grantedTrigger?.effectId;
    // A saved instance overrides only its catalog grant, never the other stats or a socket's own grant.
    const overridden = effect && (item.affixes.some(a => a.payload.grantedTrigger?.effectId === effect)
      || item.runewordPayload?.grantedTrigger?.effectId === effect || item.corruptionPayload?.grantedTrigger?.effectId === effect);
    list.push({ sourceTag: `${item.itemUid}:catalog:${catEntry.catalogId}`, payload: overridden ? { ...payload, grantedTrigger: undefined } : payload });
  }
  item.affixes.forEach((aff, index) => {
    // Preserve existing ICD keys for the first grant, disambiguate repeated payloads on the same item.
    const repeat = aff.payload.grantedTrigger && item.affixes.findIndex(a => a.affixId === aff.affixId) !== index;
    list.push({ sourceTag: `${item.itemUid}:affix:${aff.affixId}${repeat ? `:${index}` : ''}`, payload: aff.payload });
  });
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
  const rawBlock = base.actionBaseKind === 'B' ? base.baseBlockChance + blockBonus : 0;
  return {
    itemUid: item.itemUid, baseId: base.baseId, category: base.category,
    actionBaseKind: base.actionBaseKind, twoHanded: base.twoHanded,
    basePhys: base.basePhys, localEd, effectivePhys: base.basePhys * (1 + localEd) + localFlat[0],
    localFlat, localIasPct, localCritChance: localCrit,
    blockChance: Math.min(0.75, rawBlock),
    blockOverflowRatio: Math.max(0, rawBlock - 0.75),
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
