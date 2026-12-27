/**
 * PerpetualDusk V4.1 · 10-Slot Loadout Compiler Bridge & Town Conservation Engine
 * Produces one immutable CompiledLoadoutSnapshotV41 shared by Build Preview and SimBattleWorldV4.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  V4_BASE_KINDS,
  type CharacterBuildSpecV4,
  DifficultyTierV4,
  type ConversionEdgeSpecV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type HeroEquipSlotV41,
  type MercEquipSlotV41,
  type RelicSatchelV41,
  type Vec6,
} from '../contracts/index.js';
import { readCombatEffectsV41, type CombatEffectsV41 } from './combatEffectsV41.js';
import { absorbV46PayloadIntoAccum, createEmptyV46Accum, finalizeV46LoadoutStats, type CompiledV46LoadoutStats, type MutableV46Accum } from './loadoutV46StatsHelper.js';
import type { EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import { deriveAttributesAndPoolsV4, deriveCommandModelV4 } from '../progression/attributesAndCommand.js';
import type { SoftSkillBonusesV4 } from '../progression/skillPools.js';
import type { RegisteredTriggerV4 } from '../runtime/triggerEngine.js';
import { getThreePieceSetByIdV41 } from './catalogUniquesAndSetsV41.js';
import { resolveLegacyOffHandForceDisableReasonV43 } from './handOccupancyRulesV43.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { buildSunderAuthorizedMaskV41, type SunderAuthorizedMaskV41 } from './relicSatchelAndSunderV41.js';
import { solveWearLeastFixedPointV41, type FixedPointWearResultV41 } from './wearFixedPointV41.js';
import {
  UNIFIED_CRIT_CHANCE_CAP_V43,
  ZERO6_V43,
  addVec6V43,
  buildBootCarrierV43,
  buildCompilerLoadoutViewV43,
  buildHandCarrierV43,
  collectItemPayloadsV43,
  deriveSatchelPermStatsV43,
  evaluateLoadoutOverflowTelemetryV43,
  type BootCarrierStatsV41,
  type HandCarrierStatsV41,
  type LoadoutOverflowTelemetryV43,
} from './loadoutCapsAndCarriersV43.js';

export { applyCompiledLoadoutWithConservationV41 } from './loadoutConservationV41.js';
export {
  UNIFIED_CRIT_CHANCE_CAP_V43,
  extractCarrierLocalSpeedsV43,
  evaluateLoadoutOverflowTelemetryV43,
  type BootCarrierStatsV41,
  type CarrierLocalSpeedSummaryV43,
  type HandCarrierStatsV41,
  type LoadoutOverflowTelemetryV43,
} from './loadoutCapsAndCarriersV43.js';

export interface CompiledLoadoutSnapshotV41 {
  readonly combatEffects: CombatEffectsV41;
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
  readonly lifeOnHit: number;
  readonly lifeLeechPct: number;
  readonly manaLeechPct: number;
  readonly globalCritChance: number;
  readonly globalCritMultiBonus: number;
  readonly globalFhrPct: number;
  readonly summonDamageInc: number;
  readonly summonIasPct: number;
  readonly summonLifeInc: number;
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
  readonly overflowTelemetry: LoadoutOverflowTelemetryV43;
  readonly v46Stats: CompiledV46LoadoutStats;
  readonly sourceBreakdown: readonly string[];
}

interface GlobalAccumV41 {
  combatEffects: CombatEffectsV41;
  spellAddedFlat: Vec6; globalIncByElement: Vec6; globalIas: number; moveSpeed: number; magicFind: number;
  lifeOnHit: number; lifeLeechPct: number; manaLeechPct: number;
  globalCritChance: number; globalCritMultiBonus: number; globalFhrPct: number;
  summonDamageInc: number; summonIasPct: number; summonLifeInc: number;
  clawBodyScale: number; clawBodyFlat: Vec6; flatLife: number; flatMana: number;
  incManaPct: number; flatManaRegen: number; lifeRegen: number; flatArmor: number;
  rawRes: Vec6; maxResBonus: Vec6; physDr: number; physVuln: number; dodge: number;
  parry: number; fcr: number; msRatio: number; resvEff: number; cmdPerm: number;
  constructCapBonus: number; deploySpeed: number; allSkills: number; inhSoft: number;
  classSkills: Record<string, number>; slotSoft: Record<string, number>;
  stage2Conversions: ConversionEdgeSpecV4[]; sourcePen: Vec6;
  sunderSet: Set<ElementV4>; selfBurn: boolean;
  setPiecesBySet: Map<string, Set<string>>;
  v46: MutableV46Accum;
  triggers: RegisteredTriggerV4[]; breakdown: string[];
}

function createEmptyGlobalAccum(): GlobalAccumV41 {
  return {
    combatEffects: readCombatEffectsV41({}),
    spellAddedFlat: ZERO6_V43, globalIncByElement: ZERO6_V43, globalIas: 0, moveSpeed: 0, magicFind: 0,
    lifeOnHit: 0, lifeLeechPct: 0, manaLeechPct: 0,
    globalCritChance: 0, globalCritMultiBonus: 0, globalFhrPct: 0,
    summonDamageInc: 0, summonIasPct: 0, summonLifeInc: 0,
    clawBodyScale: 0, clawBodyFlat: ZERO6_V43, flatLife: 0, flatMana: 0, incManaPct: 0,
    flatManaRegen: 0, lifeRegen: 6, flatArmor: 0, rawRes: ZERO6_V43, maxResBonus: ZERO6_V43,
    physDr: 0, physVuln: 0, dodge: 0, parry: 0, fcr: 0, msRatio: 0, resvEff: 0,
    cmdPerm: 0, constructCapBonus: 0, deploySpeed: 0, allSkills: 0, inhSoft: 0,
    classSkills: {}, slotSoft: {}, stage2Conversions: [], sourcePen: ZERO6_V43,
    sunderSet: new Set(), selfBurn: false, setPiecesBySet: new Map(), v46: createEmptyV46Accum(), triggers: [], breakdown: [],
  };
}

type EquipmentGrant = NonNullable<EquipmentStatPayloadV41['grantedTrigger']>;

// M02 fixed grants only. Catalog-to-item mapping is separate from validating an explicit payload.
const NEW_GRANTS_V48 = new Map<string, Omit<EquipmentGrant, 'effectId' | 'damageScalar'> & { readonly rolls: readonly number[] }>([
  ['proc_parry_riposte', { hook: 'on_parry', element: 'phys', rolls: [90, 100], allowedBases: ['W'],
    baseChance: 0.60, independentManaCost: 0, personalIcdFrames: 18 }],
  ['proc_dodge_shadow_dart', { hook: 'on_dodge', element: 'poison', rolls: [60, 65, 75], allowedBases: ['W', 'C'],
    baseChance: 0.50, independentManaCost: 0, personalIcdFrames: 20 }],
  ['proc_kill_soul_feast', { hook: 'on_kill', element: 'magic', rolls: [55, 65], allowedBases: V4_BASE_KINDS,
    baseChance: 0.40, independentManaCost: 0, personalIcdFrames: 25 }],
  ['proc_catalysis_spore_bloom', { hook: 'on_ailment_catalysis', element: 'poison', rolls: [80, 90], allowedBases: V4_BASE_KINDS,
    baseChance: 0.50, independentManaCost: 3, personalIcdFrames: 30 }],
]);

function validEquipmentGrant(gt: EquipmentGrant): boolean {
  if (!Number.isFinite(gt.damageScalar) || gt.damageScalar < 0) return false;
  const spec = NEW_GRANTS_V48.get(gt.effectId);
  if (!spec) return gt.hook === 'on_effective_hit' || gt.hook === 'on_crit' || gt.hook === 'on_block' || gt.hook === 'on_shield_broken';
  return spec.rolls.includes(gt.damageScalar) && gt.hook === spec.hook && gt.element === spec.element
    && gt.personalIcdFrames === spec.personalIcdFrames && gt.independentManaCost === spec.independentManaCost
    && gt.baseChance === spec.baseChance && Array.isArray(gt.allowedBases) && gt.allowedBases.length === spec.allowedBases.length
    && spec.allowedBases.every(base => gt.allowedBases.includes(base));
}

function absorbOnePayload(
  acc: GlobalAccumV41,
  tag: string,
  p: EquipmentStatPayloadV41,
  slotOrder: number,
  triggerKeyPrefix?: string,
): void {
  readCombatEffectsV41(p, acc.combatEffects);
  absorbV46PayloadIntoAccum(acc.v46, p);
  acc.spellAddedFlat = addVec6V43(acc.spellAddedFlat, p.spellAddedFlat);
  acc.globalIncByElement = addVec6V43(acc.globalIncByElement, p.globalIncByElement);
  acc.globalIas += p.globalIasPct ?? 0;
  acc.moveSpeed += p.moveSpeedPct ?? 0;
  acc.magicFind += p.magicFindPct ?? 0;
  acc.lifeOnHit += p.lifeOnHit ?? 0;
  acc.lifeLeechPct += p.lifeLeechPct ?? 0;
  acc.manaLeechPct += p.manaLeechPct ?? 0;
  acc.globalCritChance += p.globalCritChance ?? 0;
  acc.globalCritMultiBonus += p.globalCritMultiBonus ?? 0;
  acc.globalFhrPct += p.globalFhrPct ?? 0;
  acc.summonDamageInc += p.summonDamageInc ?? 0;
  acc.summonIasPct += p.summonIasPct ?? 0;
  acc.summonLifeInc += p.summonLifeInc ?? 0;
  acc.clawBodyScale += p.clawBodyScale ?? 0;
  acc.clawBodyFlat = addVec6V43(acc.clawBodyFlat, p.clawBodyFlat);
  acc.flatLife += p.flatMaxLife ?? 0;
  acc.flatMana += p.flatMaxMana ?? 0;
  acc.incManaPct += p.incMaxManaPct ?? 0;
  acc.flatManaRegen += p.manaRegenPerSec ?? 0;
  acc.lifeRegen += p.lifeRegenPerSec ?? 0;
  acc.flatArmor += p.flatArmor ?? 0;
  acc.rawRes = addVec6V43(acc.rawRes, p.resistances);
  acc.maxResBonus = addVec6V43(acc.maxResBonus, p.maxResBonus);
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
  acc.sourcePen = addVec6V43(acc.sourcePen, p.sourcePenetration);
  if (p.sunderElement) acc.sunderSet.add(p.sunderElement);
  if (p.grantedSelfBurn) acc.selfBurn = true;
  const gt = p.grantedTrigger;
  if (gt && triggerKeyPrefix && validEquipmentGrant(gt)) {
    const trigger = {
      triggerId: `${triggerKeyPrefix}:${gt.effectId}`, effectId: gt.effectId, ownerId: 'hero', sourceSlotOrder: slotOrder,
      hook: gt.hook, allowedBases: gt.allowedBases, maxDepth: 1,
      personalIcdFrames: gt.personalIcdFrames, independentManaCost: gt.independentManaCost,
      baseChance: gt.baseChance, damageScalar: gt.damageScalar, element: gt.element,
    } as const;
    if (gt.effectId === 'uniq_c1_shield_frost') {
      const frost = { ...trigger, allowedBases: ['S', 'W', 'B'], personalIcdFrames: 125, independentManaCost: 0, baseChance: 1 } as const;
      acc.triggers.push({ ...frost, hook: 'on_shield_broken' }, { ...frost, hook: 'on_block' });
    } else acc.triggers.push(trigger);
  }
  acc.breakdown.push(tag);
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
    if (!base.allowedHeroSlots.includes(slot)) return;
    const armorMult = base.actionBaseKind === 'B' ? 1 + (params.ohCarrier?.localEd ?? 0) : 1;
    acc.flatArmor += Math.round(base.baseArmor * armorMult);
    if (item.setId && item.setPieceId) {
      if (!acc.setPiecesBySet.has(item.setId)) acc.setPiecesBySet.set(item.setId, new Set());
      acc.setPiecesBySet.get(item.setId)!.add(item.setPieceId);
    }
    for (const entry of collectItemPayloadsV43(item, params.catalog)) {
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
    if (params.build.level >= r.reqLevel) absorbOnePayload(acc, `satchel:${r.relicUid}`, r.payload, 20, `hero:satchel:${r.relicUid}`);
  }
  for (const mSlot of params.mercActiveSlots) {
    const mItem = params.mercEquippedBySlot?.[mSlot];
    if (!mItem || !params.catalog.getBaseById(mItem.baseId)?.allowedMercSlots?.includes(mSlot)) continue;
    for (const entry of collectItemPayloadsV43(mItem, params.catalog)) {
      if (entry.payload.allyAuraAuthorized === true) {
        const tag = `mercAura:${mSlot}:${entry.sourceTag}`;
        absorbOnePayload(acc, tag, entry.payload, 30, `hero:${tag}`);
      } else if (entry.payload.allyDefenseAuraAuthorized === true) {
        absorbOnePayload(acc, `mercDefAura:${mSlot}:${entry.sourceTag}`, {
          flatArmor: entry.payload.flatArmor, resistances: entry.payload.resistances,
          maxResBonus: entry.payload.maxResBonus, physDrPct: entry.payload.physDrPct,
          allyDefenseAuraAuthorized: true,
        }, 30);
      }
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
  readonly difficulty?: DifficultyTierV4;
}): CompiledLoadoutSnapshotV41 {
  const { build, catalog } = params;
  const sp = deriveSatchelPermStatsV43(params.relicSatchel, build.level);
  const a = build.allocatedAttributes;
  const offForce = resolveLegacyOffHandForceDisableReasonV43(params.equippedBySlot, build, catalog);
  const heroWear = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: params.equippedBySlot, level: build.level, catalog,
    initialIndependentPermStats: { str: 10 + a.str + sp.str, dex: 10 + a.dex + sp.dex, vit: 10 + a.vit + sp.vit, ene: 10 + a.ene + sp.ene },
    ...(offForce ? { forceDisabledReasons: { offHand: offForce } } : {}),
  });
  const mLvl = Math.max(1, build.level);
  const mercWear = solveWearLeastFixedPointV41({
    canonicalSlotOrder: MERC_EQUIP_SLOTS_V41, equippedBySlot: params.mercEquippedBySlot ?? {}, level: mLvl, catalog,
    initialIndependentPermStats: { str: 20 + mLvl * 2, dex: 20 + mLvl * 2, vit: 20 + mLvl * 2, ene: 15 + mLvl },
  });
  const activeSet = new Set<HeroEquipSlotV41>(heroWear.activeSlots);
  const mhCarrier = buildHandCarrierV43(params.equippedBySlot.mainHand, activeSet.has('mainHand'), catalog);
  const ohCarrier = buildHandCarrierV43(params.equippedBySlot.offHand, activeSet.has('offHand'), catalog);
  const btCarrier = buildBootCarrierV43(params.equippedBySlot.boots, activeSet.has('boots'), catalog);
  const acc = collectActiveGlobalAccum({ ...params, activeSet, mercActiveSlots: mercWear.activeSlots, ohCarrier });
  const fp = heroWear.finalPermStats;
  const derivedPools = deriveAttributesAndPoolsV4({
    level: build.level, allocated: a, flatMaxLife: acc.flatLife,
    permGear: { str: fp.str - (10 + a.str), dex: fp.dex - (10 + a.dex), vit: fp.vit - (10 + a.vit), ene: fp.ene - (10 + a.ene) },
  });
  const maxMana = Math.max(1, Math.floor((derivedPools.baseMana + acc.flatMana) * Math.max(0.10, 1 + acc.incManaPct)));
  const manaRegenPerSec = 3.5 + 0.04 * build.level + 0.035 * derivedPools.perm.ene + 0.012 * maxMana + acc.flatManaRegen;
  const maxResCaps: Vec6 = [
    75, Math.min(95, 75 + acc.maxResBonus[1]), Math.min(95, 75 + acc.maxResBonus[2]),
    Math.min(95, 75 + acc.maxResBonus[3]), Math.min(95, 75 + acc.maxResBonus[4]), Math.min(95, 75 + acc.maxResBonus[5]),
  ];
  const diffPen = params.difficulty === 'torment' ? -120 : params.difficulty === 'hell' ? -100 : params.difficulty === 'nightmare' ? -40 : 0;
  const effectiveResistances = [0, 1, 2, 3, 4, 5].map((i) => Math.max(-100, Math.min(maxResCaps[i], acc.rawRes[i] + (i === 0 ? 0 : diffPen)))) as unknown as Vec6;
  const activeSetCounts: Record<string, number> = {};
  for (const [sid, pSet] of acc.setPiecesBySet.entries()) activeSetCounts[sid] = pSet.size;
  const sunderElements = Array.from(acc.sunderSet);
  const v46Stats = finalizeV46LoadoutStats({ acc: acc.v46, rawRes: acc.rawRes, diffPen, maxResCaps });

  return Object.freeze({
    heroWear, mercWear, combatEffects: acc.combatEffects,
    compilerLoadout: buildCompilerLoadoutViewV43(build, mhCarrier, ohCarrier, btCarrier),
    mainHandCarrier: mhCarrier, offHandCarrier: ohCarrier, bootCarrier: btCarrier,
    spellAddedFlat: acc.spellAddedFlat, globalIncByElement: acc.globalIncByElement,
    globalIasPct: acc.globalIas, moveSpeedPct: acc.moveSpeed, magicFindPct: acc.magicFind,
    lifeOnHit: acc.lifeOnHit, lifeLeechPct: acc.lifeLeechPct, manaLeechPct: acc.manaLeechPct,
    globalCritChance: Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, acc.globalCritChance)),
    globalCritMultiBonus: Math.max(0, acc.globalCritMultiBonus), globalFhrPct: Math.max(0, acc.globalFhrPct),
    summonDamageInc: Math.max(0, acc.summonDamageInc), summonIasPct: Math.max(0, acc.summonIasPct),
    summonLifeInc: Math.max(0, acc.summonLifeInc), clawBodyScale: acc.clawBodyScale, clawBodyFlat: acc.clawBodyFlat,
    maxLife: derivedPools.maxLife, maxMana, nakedBaseMana: derivedPools.baseMana,
    manaRegenPerSec, lifeRegenPerSec: Number((acc.lifeRegen + v46Stats.overcapRegenApplied).toFixed(2)), liveArmor: acc.flatArmor,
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
    selfBurnGranted: acc.selfBurn, activeSetCounts, equipmentTriggers: acc.triggers, v46Stats,
    overflowTelemetry: evaluateLoadoutOverflowTelemetryV43({
      stage2Conversions: acc.stage2Conversions, physDr: acc.physDr, dodge: acc.dodge, parry: acc.parry,
      msRatio: acc.msRatio, resvEff: acc.resvEff, globalCritChance: acc.globalCritChance, maxResBonus: acc.maxResBonus, build,
      allSkills: acc.allSkills, classSkills: acc.classSkills, primarySlotSoft: acc.slotSoft,
      inheritanceSpecificSoft: acc.inhSoft, globalFcrPct: acc.fcr, deploySpeedPct: acc.deploySpeed, commandPerm: acc.cmdPerm,
    }),
    sourceBreakdown: acc.breakdown,
  });
}
