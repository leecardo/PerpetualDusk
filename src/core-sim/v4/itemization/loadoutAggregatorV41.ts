/**
 * PerpetualDusk V4.1 · 10-Slot Loadout Compiler Bridge & Town Conservation Engine
 * Produces one immutable CompiledLoadoutSnapshotV41 shared by Build Preview and SimBattleWorldV4.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type CharacterBuildSpecV4,
  type ConversionEdgeSpecV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type FourAttrMapV41,
  type HeroEquipSlotV41,
  type MercEquipSlotV41,
  type RelicSatchelV41,
  type Vec6,
} from '../contracts/index.js';
import type { EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import { deriveAttributesAndPoolsV4, deriveCommandModelV4 } from '../progression/attributesAndCommand.js';
import type { SoftSkillBonusesV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import type { RegisteredTriggerV4 } from '../runtime/triggerEngine.js';
import { getEndgameCatalogEntryByIdV41, getThreePieceSetByIdV41 } from './catalogUniquesAndSetsV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { buildSunderAuthorizedMaskV41, type SunderAuthorizedMaskV41 } from './relicSatchelAndSunderV41.js';
import { solveWearLeastFixedPointV41, type FixedPointWearResultV41 } from './wearFixedPointV41.js';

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

export interface CompiledLoadoutSnapshotV41 {
  readonly heroWear: FixedPointWearResultV41<HeroEquipSlotV41>;
  readonly mercWear: FixedPointWearResultV41<MercEquipSlotV41>;
  readonly compilerLoadout: EquipmentLoadoutV4;
  readonly mainHandCarrier: HandCarrierStatsV41 | null;
  readonly offHandCarrier: HandCarrierStatsV41 | null;
  readonly bootCarrier: BootCarrierStatsV41 | null;
  readonly spellAddedFlat: Vec6;
  readonly globalIncByElement: Vec6;
  readonly globalIasPct: number;
  readonly moveSpeedPct: number;
  readonly magicFindPct: number;
  readonly clawBodyScale: number;
  readonly clawBodyFlat: Vec6;
  readonly maxLife: number;
  readonly maxMana: number;
  readonly nakedBaseMana: number;
  readonly manaRegenPerSec: number;
  readonly lifeRegenPerSec: number;
  readonly liveArmor: number;
  readonly uncappedResistances: Vec6;
  readonly effectiveResistances: Vec6;
  readonly maxResCaps: Vec6;
  readonly physDrPct: number;
  readonly physVuln: number;
  readonly dodgeChance: number;
  readonly weaponParryChance: number;
  readonly globalFcrPct: number;
  readonly manaShieldRatio: number;
  readonly manaReservationEfficiency: number;
  readonly commandPerm: number;
  readonly summonCap: number;
  readonly constructCap: number;
  readonly deploySpeedPct: number;
  readonly softSkills: SoftSkillBonusesV4;
  readonly stage2Conversions: readonly ConversionEdgeSpecV4[];
  readonly sourcePenetration: Vec6;
  readonly sunderElements: readonly ElementV4[];
  readonly sunderAuthorizedMask: SunderAuthorizedMaskV41;
  readonly selfBurnGranted: boolean;
  readonly activeSetCounts: Readonly<Record<string, number>>;
  readonly equipmentTriggers: readonly RegisteredTriggerV4[];
  readonly sourceBreakdown: readonly string[];
}

const ZERO6: Vec6 = [0, 0, 0, 0, 0, 0];

function addVec6(a: Vec6, b?: Vec6): Vec6 {
  if (!b) return a;
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]];
}

function collectItemPayloads(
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

function buildHandCarrier(
  item: EquipmentInstanceV41 | undefined,
  isActive: boolean,
  catalog: ItemCatalogLookupV41,
): HandCarrierStatsV41 | null {
  if (!item || !isActive) return null;
  const base = catalog.getBaseById(item.baseId);
  if (!base) return null;
  let localEd = 0; let localFlat: Vec6 = ZERO6; let localIasPct = 0; let localCrit = 0; let blockBonus = 0;
  for (const { payload } of collectItemPayloads(item, catalog)) {
    if (base.actionBaseKind === 'W' || base.actionBaseKind === 'B') {
      localEd += payload.localEd ?? 0;
      localFlat = addVec6(localFlat, payload.localFlat);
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

function buildBootCarrier(
  item: EquipmentInstanceV41 | undefined,
  isActive: boolean,
  catalog: ItemCatalogLookupV41,
): BootCarrierStatsV41 | null {
  if (!item || !isActive) return null;
  const base = catalog.getBaseById(item.baseId);
  if (!base || base.actionBaseKind !== 'K') return null;
  let localEd = 0; let localFlat: Vec6 = ZERO6; let localIas = 0;
  for (const { payload } of collectItemPayloads(item, catalog)) {
    localEd += payload.localEd ?? 0;
    localFlat = addVec6(localFlat, payload.localFlat);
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

function deriveSatchelPermStats(satchel: RelicSatchelV41, heroLevel: number): FourAttrMapV41 {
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

interface GlobalAccumV41 {
  spellAddedFlat: Vec6; globalIncByElement: Vec6; globalIas: number; moveSpeed: number; magicFind: number;
  clawBodyScale: number; clawBodyFlat: Vec6; flatLife: number; flatMana: number;
  incManaPct: number; flatManaRegen: number; lifeRegen: number; flatArmor: number;
  rawRes: Vec6; maxResBonus: Vec6; physDr: number; physVuln: number; dodge: number;
  parry: number; fcr: number; msRatio: number; resvEff: number; cmdPerm: number;
  constructCapBonus: number; deploySpeed: number; allSkills: number; inhSoft: number;
  classSkills: Record<string, number>; slotSoft: Record<string, number>;
  stage2Conversions: ConversionEdgeSpecV4[]; sourcePen: Vec6;
  sunderSet: Set<ElementV4>; selfBurn: boolean;
  setPiecesBySet: Map<string, Set<string>>;
  triggers: RegisteredTriggerV4[]; breakdown: string[];
}

function createEmptyGlobalAccum(): GlobalAccumV41 {
  return {
    spellAddedFlat: ZERO6, globalIncByElement: ZERO6, globalIas: 0, moveSpeed: 0, magicFind: 0,
    clawBodyScale: 0, clawBodyFlat: ZERO6, flatLife: 0, flatMana: 0, incManaPct: 0,
    flatManaRegen: 0, lifeRegen: 6, flatArmor: 0, rawRes: ZERO6, maxResBonus: ZERO6,
    physDr: 0, physVuln: 0, dodge: 0, parry: 0, fcr: 0, msRatio: 0, resvEff: 0,
    cmdPerm: 0, constructCapBonus: 0, deploySpeed: 0, allSkills: 0, inhSoft: 0,
    classSkills: {}, slotSoft: {}, stage2Conversions: [], sourcePen: ZERO6,
    sunderSet: new Set(), selfBurn: false, setPiecesBySet: new Map(), triggers: [], breakdown: [],
  };
}

function absorbOnePayload(
  acc: GlobalAccumV41,
  tag: string,
  p: EquipmentStatPayloadV41,
  slotOrder: number,
  triggerKeyPrefix?: string,
): void {
  acc.spellAddedFlat = addVec6(acc.spellAddedFlat, p.spellAddedFlat);
  acc.globalIncByElement = addVec6(acc.globalIncByElement, p.globalIncByElement);
  acc.globalIas += p.globalIasPct ?? 0;
  acc.moveSpeed += p.moveSpeedPct ?? 0;
  acc.magicFind += p.magicFindPct ?? 0;
  acc.clawBodyScale += p.clawBodyScale ?? 0;
  acc.clawBodyFlat = addVec6(acc.clawBodyFlat, p.clawBodyFlat);
  acc.flatLife += p.flatMaxLife ?? 0;
  acc.flatMana += p.flatMaxMana ?? 0;
  acc.incManaPct += p.incMaxManaPct ?? 0;
  acc.flatManaRegen += p.manaRegenPerSec ?? 0;
  acc.lifeRegen += p.lifeRegenPerSec ?? 0;
  acc.flatArmor += p.flatArmor ?? 0;
  acc.rawRes = addVec6(acc.rawRes, p.resistances);
  acc.maxResBonus = addVec6(acc.maxResBonus, p.maxResBonus);
  acc.physDr += p.physDrPct ?? 0;
  acc.physVuln += p.physVuln ?? 0;
  acc.dodge += p.dodgeChance ?? 0;
  acc.parry += p.weaponParryChance ?? 0;
  acc.fcr += p.globalFcrPct ?? 0;
  acc.msRatio += p.manaShieldRatio ?? 0;
  acc.resvEff += p.manaReservationEfficiency ?? 0;
  acc.cmdPerm += p.commandPerm ?? 0;
  acc.constructCapBonus += p.constructCapBonus ?? 0;
  acc.deploySpeed += p.deploySpeedPct ?? 0;
  acc.allSkills += p.allPrimarySkills ?? 0;
  acc.inhSoft += p.inheritanceSkillBonus ?? 0;
  for (const [cid, val] of Object.entries(p.classPrimarySkills ?? {})) acc.classSkills[cid] = (acc.classSkills[cid] ?? 0) + (val ?? 0);
  for (const [sid, val] of Object.entries(p.primarySlotSkills ?? {})) acc.slotSoft[sid] = (acc.slotSoft[sid] ?? 0) + (val ?? 0);
  for (const e of p.stage2Conversions ?? []) acc.stage2Conversions.push({ ...e, stage: 2 });
  acc.sourcePen = addVec6(acc.sourcePen, p.sourcePenetration);
  if (p.sunderElement) acc.sunderSet.add(p.sunderElement);
  if (p.grantedSelfBurn) acc.selfBurn = true;
  if (p.grantedTrigger && triggerKeyPrefix) {
    const gt = p.grantedTrigger;
    acc.triggers.push({
      triggerId: `${triggerKeyPrefix}:${gt.effectId}`, ownerId: 'hero', sourceSlotOrder: slotOrder,
      hook: gt.hook, allowedBases: gt.allowedBases, maxDepth: 1,
      personalIcdFrames: gt.personalIcdFrames, independentManaCost: gt.independentManaCost,
      baseChance: gt.baseChance, damageScalar: gt.damageScalar, element: gt.element,
    });
  }
  acc.breakdown.push(tag);
}

function buildCompilerLoadoutView(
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
    allowShapeshiftClawBody: build.primaryMasteryId === '8B',
    allowDualCrossbows: build.primaryMasteryId === '7A',
    allowUnarmedMainWithShield: build.primaryMasteryId === '5B',
  };
}

function collectActiveGlobalAccum(params: {
  readonly build: CharacterBuildSpecV4;
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly mercEquippedBySlot?: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly activeSet: ReadonlySet<HeroEquipSlotV41>;
  readonly mercActiveSlots: readonly MercEquipSlotV41[];
  readonly ohCarrier: HandCarrierStatsV41 | null;
  readonly catalog: ItemCatalogLookupV41;
}): GlobalAccumV41 {
  const acc = createEmptyGlobalAccum();
  HERO_EQUIP_SLOTS_V41.forEach((slot, slotIdx) => {
    if (!params.activeSet.has(slot)) return;
    const item = params.equippedBySlot[slot]!;
    const base = params.catalog.getBaseById(item.baseId)!;
    const armorMult = base.actionBaseKind === 'B' ? 1 + (params.ohCarrier?.localEd ?? 0) : 1;
    acc.flatArmor += Math.round(base.baseArmor * armorMult);
    if (item.setId && item.setPieceId) {
      if (!acc.setPiecesBySet.has(item.setId)) acc.setPiecesBySet.set(item.setId, new Set());
      acc.setPiecesBySet.get(item.setId)!.add(item.setPieceId);
    }
    for (const entry of collectItemPayloads(item, params.catalog)) {
      absorbOnePayload(acc, `${slot}:${entry.sourceTag}`, entry.payload, slotIdx + 1, `hero:${entry.sourceTag}`);
    }
  });
  for (const [setId, activePieceSet] of acc.setPiecesBySet.entries()) {
    const setDef = getThreePieceSetByIdV41(setId);
    if (!setDef) continue;
    if (activePieceSet.size >= 2) absorbOnePayload(acc, `setBonus:${setId}:2pc`, setDef.twoPieceBonus, 24, `hero:set2:${setId}`);
    if (activePieceSet.size >= 3) absorbOnePayload(acc, `setBonus:${setId}:3pc`, setDef.threePieceBonus, 25, `hero:set3:${setId}`);
  }
  for (const r of params.relicSatchel.equippedRelics) {
    if (params.build.level >= r.reqLevel) absorbOnePayload(acc, `satchel:${r.relicUid}`, r.payload, 20);
  }
  for (const mSlot of params.mercActiveSlots) {
    const mItem = params.mercEquippedBySlot?.[mSlot];
    if (!mItem) continue;
    for (const entry of collectItemPayloads(mItem, params.catalog)) {
      if (entry.payload.allyAuraAuthorized) absorbOnePayload(acc, `mercAura:${mSlot}:${entry.sourceTag}`, entry.payload, 30);
    }
  }
  return acc;
}

export function compileLoadoutToBattleWorldV4(params: {
  readonly build: CharacterBuildSpecV4;
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly mercEquippedBySlot?: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly catalog: ItemCatalogLookupV41;
}): CompiledLoadoutSnapshotV41 {
  const { build, catalog } = params;
  const satchelPerm = deriveSatchelPermStats(params.relicSatchel, build.level);
  const heroWear = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41,
    equippedBySlot: params.equippedBySlot,
    level: build.level,
    initialIndependentPermStats: {
      str: 10 + build.allocatedAttributes.str + satchelPerm.str,
      dex: 10 + build.allocatedAttributes.dex + satchelPerm.dex,
      vit: 10 + build.allocatedAttributes.vit + satchelPerm.vit,
      ene: 10 + build.allocatedAttributes.ene + satchelPerm.ene,
    },
    catalog,
  });
  const mLvl = Math.max(1, build.level);
  const mercWear = solveWearLeastFixedPointV41({
    canonicalSlotOrder: MERC_EQUIP_SLOTS_V41,
    equippedBySlot: params.mercEquippedBySlot ?? {},
    level: mLvl,
    initialIndependentPermStats: { str: 20 + mLvl * 2, dex: 20 + mLvl * 2, vit: 20 + mLvl * 2, ene: 15 + mLvl },
    catalog,
  });

  const activeSet = new Set<HeroEquipSlotV41>(heroWear.activeSlots);
  const mhCarrier = buildHandCarrier(params.equippedBySlot.mainHand, activeSet.has('mainHand'), catalog);
  const ohCarrier = buildHandCarrier(params.equippedBySlot.offHand, activeSet.has('offHand'), catalog);
  const btCarrier = buildBootCarrier(params.equippedBySlot.boots, activeSet.has('boots'), catalog);
  const acc = collectActiveGlobalAccum({ ...params, activeSet, mercActiveSlots: mercWear.activeSlots, ohCarrier });

  const derivedPools = deriveAttributesAndPoolsV4({
    level: build.level,
    allocated: build.allocatedAttributes,
    permGear: {
      str: heroWear.finalPermStats.str - (10 + build.allocatedAttributes.str),
      dex: heroWear.finalPermStats.dex - (10 + build.allocatedAttributes.dex),
      vit: heroWear.finalPermStats.vit - (10 + build.allocatedAttributes.vit),
      ene: heroWear.finalPermStats.ene - (10 + build.allocatedAttributes.ene),
    },
    flatMaxLife: acc.flatLife,
  });

  const maxMana = Math.max(1, Math.floor((derivedPools.baseMana + acc.flatMana) * Math.max(0.10, 1 + acc.incManaPct)));
  const manaRegenPerSec = 3.5 + 0.04 * build.level + 0.035 * derivedPools.perm.ene + 0.012 * maxMana + acc.flatManaRegen;
  const maxResCaps: Vec6 = [
    75, Math.min(95, 75 + acc.maxResBonus[1]), Math.min(95, 75 + acc.maxResBonus[2]),
    Math.min(95, 75 + acc.maxResBonus[3]), Math.min(95, 75 + acc.maxResBonus[4]), Math.min(95, 75 + acc.maxResBonus[5]),
  ];
  const effectiveResistances: Vec6 = [0, 1, 2, 3, 4, 5].map(
    (i) => Math.max(-100, Math.min(maxResCaps[i], acc.rawRes[i])),
  ) as unknown as Vec6;
  const activeSetCounts: Record<string, number> = {};
  for (const [sid, pSet] of acc.setPiecesBySet.entries()) activeSetCounts[sid] = pSet.size;
  const sunderElements = Array.from(acc.sunderSet);

  return Object.freeze({
    heroWear, mercWear,
    compilerLoadout: buildCompilerLoadoutView(build, mhCarrier, ohCarrier, btCarrier),
    mainHandCarrier: mhCarrier, offHandCarrier: ohCarrier, bootCarrier: btCarrier,
    spellAddedFlat: acc.spellAddedFlat, globalIncByElement: acc.globalIncByElement,
    globalIasPct: acc.globalIas, moveSpeedPct: acc.moveSpeed, magicFindPct: acc.magicFind,
    clawBodyScale: acc.clawBodyScale, clawBodyFlat: acc.clawBodyFlat,
    maxLife: derivedPools.maxLife, maxMana, nakedBaseMana: derivedPools.baseMana,
    manaRegenPerSec, lifeRegenPerSec: acc.lifeRegen, liveArmor: acc.flatArmor,
    uncappedResistances: acc.rawRes, effectiveResistances, maxResCaps,
    physDrPct: Math.min(0.50, Math.max(0, acc.physDr)), physVuln: Math.max(0, acc.physVuln),
    dodgeChance: Math.min(0.60, Math.max(0, acc.dodge)), weaponParryChance: Math.min(0.50, Math.max(0, acc.parry)),
    globalFcrPct: acc.fcr, manaShieldRatio: Math.min(0.75, Math.max(0, acc.msRatio)),
    manaReservationEfficiency: Math.min(0.60, Math.max(0, acc.resvEff)),
    commandPerm: acc.cmdPerm, summonCap: deriveCommandModelV4({ commandPerm: acc.cmdPerm }).summonCap,
    constructCap: 6 + acc.constructCapBonus, deploySpeedPct: acc.deploySpeed,
    softSkills: { allSkills: acc.allSkills, classSkills: acc.classSkills, primarySlotSoft: acc.slotSoft, inheritanceSpecificSoft: acc.inhSoft },
    stage2Conversions: acc.stage2Conversions, sourcePenetration: acc.sourcePen,
    sunderElements, sunderAuthorizedMask: buildSunderAuthorizedMaskV41(sunderElements),
    selfBurnGranted: acc.selfBurn, activeSetCounts, equipmentTriggers: acc.triggers, sourceBreakdown: acc.breakdown,
  });
}

function evictOverflowSummonsLifo(world: SimBattleWorldV4, nextCap: number): void {
  let usedCap = world.companions.filter((c) => c.summonCapCost > 0).reduce((sum, c) => sum + c.summonCapCost, 0);
  while (usedCap > nextCap) {
    let removeIdx = -1;
    for (let i = world.companions.length - 1; i >= 0; i--) {
      if (world.companions[i].summonCapCost > 0) { removeIdx = i; break; }
    }
    if (removeIdx < 0) break;
    usedCap -= world.companions[removeIdx].summonCapCost;
    world.companions.splice(removeIdx, 1);
  }
}

export function applyCompiledLoadoutWithConservationV41(
  world: SimBattleWorldV4,
  snapshot: CompiledLoadoutSnapshotV41,
  persistedEquipCooldowns: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const h = world.hero;
  h.maxLife = snapshot.maxLife;
  h.life = Math.min(h.life, snapshot.maxLife);
  h.maxMana = snapshot.maxMana;
  h.mana = Math.min(h.mana, Math.max(0, snapshot.maxMana - h.reservedMana));
  h.manaRegenPerSec = snapshot.manaRegenPerSec;
  h.lifeRegenPerSec = snapshot.lifeRegenPerSec;
  h.liveArmor = snapshot.liveArmor;
  h.shieldBlockChance = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.blockChance : 0;
  h.weaponParryChance = snapshot.weaponParryChance;
  h.manaShieldRatio = snapshot.manaShieldRatio;
  h.summonCap = snapshot.summonCap;
  h.constructCap = snapshot.constructCap;
  h.weaponMainPhys = snapshot.mainHandCarrier?.actionBaseKind === 'W' ? snapshot.mainHandCarrier.effectivePhys : 0;
  h.weaponMainLocalFlatLight = snapshot.mainHandCarrier?.localFlat[3] ?? 0;
  h.weaponOffPhys = snapshot.offHandCarrier?.actionBaseKind === 'W' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.weaponOffLocalFlatFire = snapshot.offHandCarrier?.localFlat[1] ?? 0;
  h.equippedShieldPhys = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.equippedBootPhys = snapshot.bootCarrier ? snapshot.bootCarrier.effectiveKickPhys : 0;
  h.clawBodyOverride = (20 + 4.2 * (world.build.level - 1)) * (1 + snapshot.clawBodyScale) + snapshot.clawBodyFlat[0];
  h.softSkills = snapshot.softSkills;
  h.sunderAuthorized = snapshot.sunderAuthorizedMask;
  h.sourcePenetration = snapshot.sourcePenetration;
  h.spellAddedFlat = snapshot.spellAddedFlat;
  h.physDrPct = snapshot.physDrPct;
  h.physVuln = snapshot.physVuln;
  h.effectiveResistances = snapshot.effectiveResistances;
  h.maxResCaps = snapshot.maxResCaps;
  h.v41DefenseWired = true;

  if (snapshot.selfBurnGranted && !h.selfBurnEnabled) {
    h.selfBurnEnabled = true;
    h.selfBurnState = h.life / Math.max(1, h.maxLife) <= 0.20 ? 'PAUSED' : 'ACTIVE';
  } else if (!snapshot.selfBurnGranted) {
    h.selfBurnEnabled = false;
    h.selfBurnState = 'INACTIVE';
  }

  evictOverflowSummonsLifo(world, snapshot.summonCap);
  world.triggers = [...world.triggers.filter((t) => !t.triggerId.startsWith('hero:')), ...snapshot.equipmentTriggers];

  const mergedIcds: Record<string, number> = {};
  for (const [k, endF] of Object.entries(persistedEquipCooldowns)) {
    if (endF > world.frame) mergedIcds[k] = endF;
  }
  for (const [k, endF] of Object.entries(world.triggerBook.personalIcdEnd)) {
    if (endF > world.frame) mergedIcds[k] = Math.max(mergedIcds[k] ?? 0, endF);
  }
  Object.assign(world.triggerBook.personalIcdEnd, mergedIcds);
  return mergedIcds;
}
