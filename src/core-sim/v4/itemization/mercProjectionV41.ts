/**
 * PerpetualDusk V4.1 · Pure 4-Slot Mercenary Loadout Projection & Candidate Comparison Solver
 * Supports Martial/Ranged (`W`), Act 3 Iron Wolf Caster (`S`: wand/staff + focus), and Shield/Quiver Off-Hands.
 */

import {
  MERC_EQUIP_SLOTS_V41,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type MercEquipSlotV41,
  type Vec6,
} from '../contracts/index.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { getEndgameCatalogEntryByIdV41 } from './catalogUniquesAndSetsV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { solveWearLeastFixedPointV41 } from './wearFixedPointV41.js';

export interface MercProjectedStatsV41 {
  readonly activeSlots: readonly MercEquipSlotV41[];
  readonly disabledSlots: readonly MercEquipSlotV41[];
  readonly weaponEffectivePhys: number;
  readonly attackFrames: number;
  readonly estimatedDps: number;
  readonly maxLife: number;
  readonly liveArmor: number;
  readonly blockChance: number;
  readonly resistances: Vec6;
  readonly maxResCaps: Vec6;
  readonly physDrPct: number;
  readonly physVuln: number;
  readonly onBlockHealFlat: number;
  readonly allyAuraCount: number;
}

export interface MercSlotCandidateDiffV41 {
  readonly targetSlot: MercEquipSlotV41;
  readonly candidateEquipAllowed: boolean;
  readonly before: MercProjectedStatsV41;
  readonly after: MercProjectedStatsV41;
  readonly deltaDps: number;
  readonly deltaFrames: number;
  readonly deltaLife: number;
  readonly deltaArmor: number;
  readonly deltaAllyAuraCount: number;
}

const ZERO6: Vec6 = [0, 0, 0, 0, 0, 0];

function addV6(a: Vec6, b?: Vec6): Vec6 {
  if (!b) return a;
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]];
}

function sumElemSlice(v?: Vec6, fromIdx = 0): number {
  if (!v) return 0;
  let s = 0;
  for (let i = fromIdx; i < 6; i++) s += v[i] ?? 0;
  return s;
}

function gatherMercItemPayloads(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41,
): readonly EquipmentStatPayloadV41[] {
  const base = catalog.getBaseById(item.baseId);
  if (!base) return [];
  const list: EquipmentStatPayloadV41[] = [];
  if (base.implicitPayload) list.push(base.implicitPayload);
  const catEntry = getEndgameCatalogEntryByIdV41(item.catalogRefId);
  if (catEntry) list.push(catEntry.mechanismPayload);
  for (const a of item.affixes) list.push(a.payload);
  if (item.runewordPayload) list.push(item.runewordPayload);
  if (item.corruptionPayload) list.push(item.corruptionPayload);
  for (const s of item.sockets) {
    if (s.kind === 'gem') {
      const g = catalog.getGemById(s.gemId);
      if (g) list.push(g.byHost[base.socketHostContext]);
    } else if (s.kind === 'rune') {
      const r = catalog.getRuneById(s.runeId);
      if (r) list.push(r.byHost[base.socketHostContext]);
    } else if (s.kind === 'jewel') {
      list.push(s.jewel.payload);
    }
  }
  return list;
}

export function simulateMercEquipmentSwapV41(
  mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>,
  candidate: EquipmentInstanceV41,
  targetSlot: MercEquipSlotV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): {
  readonly nextMerc: Partial<Record<MercEquipSlotV41, EquipmentInstanceV41>>;
  readonly displacedExtraSlot: MercEquipSlotV41 | null;
} {
  const nextMerc: Partial<Record<MercEquipSlotV41, EquipmentInstanceV41>> = {
    ...mercEquippedBySlot,
    [targetSlot]: candidate,
  };
  let displacedExtraSlot: MercEquipSlotV41 | null = null;
  const mw = nextMerc.mercWeapon && catalog.getBaseById(nextMerc.mercWeapon.baseId);
  const mo = nextMerc.mercOffHand && catalog.getBaseById(nextMerc.mercOffHand.baseId);
  const quiverPair = (mw?.category === 'bow' || mw?.category === 'heavy_crossbow') && mo?.category === 'quiver';
  const illegalQuiver = Boolean(mw && mo?.category === 'quiver' && !quiverPair);
  if ((mw?.twoHanded && mo && !quiverPair) || illegalQuiver) {
    displacedExtraSlot = targetSlot === 'mercOffHand' ? 'mercWeapon' : 'mercOffHand';
    delete nextMerc[displacedExtraSlot];
  }
  return { nextMerc, displacedExtraSlot };
}

export function projectMercenaryStatsV41(params: {
  readonly mercLevel: number;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly catalog?: ItemCatalogLookupV41;
}): MercProjectedStatsV41 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const lvl = Math.max(1, Math.floor(params.mercLevel));
  const wear = solveWearLeastFixedPointV41({
    canonicalSlotOrder: MERC_EQUIP_SLOTS_V41, equippedBySlot: params.mercEquippedBySlot, level: lvl,
    initialIndependentPermStats: { str: 20 + lvl * 2, dex: 20 + lvl * 2, vit: 20 + lvl * 2, ene: 15 + lvl },
    catalog,
  });
  const activeSet = new Set(wear.activeSlots);
  let wepPhys = 24 + lvl * 3; let wepElemFlat = 0; let spellFlat = 0;
  let globalIncVec: Vec6 = ZERO6; let isCasterWeapon = false;
  let baseFrames = 14; let iasPct = 0; let fcrPct = 0;
  let flatLife = 260 + lvl * 22 + wear.finalPermStats.vit * 3;
  let armor = 40 + lvl * 5; let blockChance = 0; let res: Vec6 = ZERO6;
  let physDr = 0; let allyAuraCount = 0;
  let maxRes: Vec6 = ZERO6; let physVuln = 0; let onBlockHealFlat = 0;

  for (const slot of MERC_EQUIP_SLOTS_V41) {
    if (!activeSet.has(slot)) continue;
    const it = params.mercEquippedBySlot[slot]!;
    const base = catalog.getBaseById(it.baseId)!;
    let localEd = 0; let localFlatPhys = 0; let localElem = 0; let localBlk = 0;
    for (const p of gatherMercItemPayloads(it, catalog)) {
      localEd += p.localEd ?? 0;
      localFlatPhys += p.localFlat?.[0] ?? 0;
      localElem += sumElemSlice(p.localFlat, 1);
      localBlk += p.localBlockBonus ?? 0;
      spellFlat += sumElemSlice(p.spellAddedFlat, 0);
      globalIncVec = addV6(globalIncVec, p.globalIncByElement);
      iasPct += (p.localIasPct ?? 0) + (p.globalIasPct ?? 0);
      fcrPct += p.globalFcrPct ?? 0;
      flatLife += p.flatMaxLife ?? 0;
      armor += p.flatArmor ?? 0;
      res = addV6(res, p.resistances);
      physDr += p.physDrPct ?? 0;
      maxRes = addV6(maxRes, p.maxResBonus);
      physVuln += p.physVuln ?? 0;
      onBlockHealFlat += p.onBlockHealFlat ?? 0;
      if (p.allyAuraAuthorized === true || p.allyDefenseAuraAuthorized === true) allyAuraCount += 1;
    }
    armor += Math.round(base.baseArmor * (base.actionBaseKind === 'B' ? 1 + localEd : 1));
    if (slot === 'mercOffHand' && base.actionBaseKind === 'B') {
      blockChance = Math.min(0.75, Math.max(0, base.baseBlockChance + localBlk));
    }
    if (slot === 'mercWeapon' && base.actionBaseKind === 'W') {
      wepPhys = Math.round(base.basePhys * (1 + localEd) + localFlatPhys);
      wepElemFlat += localElem;
      baseFrames = Math.max(8, base.baseFrames);
    } else if (slot === 'mercWeapon' && base.actionBaseKind === 'S') {
      isCasterWeapon = true;
      wepPhys = Math.round(22 + lvl * 4.2 + base.basePhys * 0.45);
      baseFrames = Math.max(8, base.baseFrames);
    }
  }
  const incPeak = Math.max(...globalIncVec);
  const rawHit = Math.round((isCasterWeapon ? wepPhys + spellFlat : wepPhys + wepElemFlat + spellFlat * 0.4) * (1 + incPeak));
  const attackFrames = Math.max(6, Math.round(baseFrames / (1 + Math.max(0, isCasterWeapon ? fcrPct : iasPct) / 100)));
  const maxResCaps = [50, Math.min(95, 75 + maxRes[1]), Math.min(95, 75 + maxRes[2]), Math.min(95, 75 + maxRes[3]), Math.min(95, 75 + maxRes[4]), Math.min(95, 75 + maxRes[5])] as unknown as Vec6;
  const cappedRes = res.map((r, i) => Math.max(-100, Math.min(maxResCaps[i], r))) as unknown as Vec6;
  return Object.freeze({
    activeSlots: wear.activeSlots, disabledSlots: wear.disabledSlots, weaponEffectivePhys: rawHit,
    attackFrames, estimatedDps: Math.round((rawHit * 25) / attackFrames), maxLife: Math.round(flatLife),
    liveArmor: Math.round(armor), blockChance, resistances: cappedRes, maxResCaps,
    physDrPct: Math.min(0.50, Math.max(0, physDr)), allyAuraCount,
    physVuln, onBlockHealFlat,
  });
}

export function compareMercSlotCandidateV41(params: {
  readonly mercLevel: number;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly targetSlot: MercEquipSlotV41;
  readonly candidate: EquipmentInstanceV41;
  readonly catalog?: ItemCatalogLookupV41;
}): MercSlotCandidateDiffV41 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const base = catalog.getBaseById(params.candidate.baseId);
  const allowed = Boolean(base?.allowedMercSlots?.includes(params.targetSlot));
  const before = projectMercenaryStatsV41({
    mercLevel: params.mercLevel, mercEquippedBySlot: params.mercEquippedBySlot, catalog,
  });
  const after = allowed
    ? projectMercenaryStatsV41({
        mercLevel: params.mercLevel,
        mercEquippedBySlot: simulateMercEquipmentSwapV41(
          params.mercEquippedBySlot, params.candidate, params.targetSlot, catalog,
        ).nextMerc,
        catalog,
      })
    : before;
  return Object.freeze({
    targetSlot: params.targetSlot,
    candidateEquipAllowed: allowed,
    before,
    after,
    deltaDps: after.estimatedDps - before.estimatedDps,
    deltaFrames: after.attackFrames - before.attackFrames,
    deltaLife: after.maxLife - before.maxLife,
    deltaArmor: after.liveArmor - before.liveArmor,
    deltaAllyAuraCount: after.allyAuraCount - before.allyAuraCount,
  });
}
