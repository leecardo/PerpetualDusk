/**
 * PerpetualDusk V4.4 (`v4.4.0.8` · V4.4-M03) · 500-Item Inventory `L1 / L2 / L3` 3-Tier Evaluation Engine
 *  - L1 (`O(1)`): Static feature extraction (`T5..★T0太古`, `[首次圣杯]`, `[符语底材]`, `[随从可用]`, `[跨职珍品]`,
 *    dual-wield empty offHand / ringRight smart slot targeting, and static wearability check).
 *  - L2 (`O(affixes)`): Lightweight candidate triage (`[值得比较]`) & post-run loot triage preserving `isSalvageProtectedV41`.
 *  - L3 (`compilationKey` cached): Exact single-item swap compilation & honest 3-class comparison split.
 */

import {
  V4_ELEMENTS,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type ItemBaseDefinitionV41,
} from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { evaluatePrimarySpeedTrackV44, type SpeedTrackDiagnosticSummaryV44 } from '../uiProjection/characterStaticDiagnosticsV44.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { computeMasteryWeightedCompositeGainPctV48 } from './equipmentEvalV46Helpers.js';
import { measureLoadoutBenefitV41, simulateEquipmentSwapV41, type LoadoutBenefitV41 } from './equipmentEvaluationV41.js';
import { canClassEquipBaseInHeroSlotV43, checkDualWieldWeaponPairErrorV43 } from './handOccupancyRulesV43.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { filterComparisonCapWarningsV43, type CapOverflowWarningV43 } from './overflowCapWarningsV43.js';
import { isSalvageProtectedV41, isValuableRunewordBaseV41, magicSkillQualityV41 } from './stashAndCombatIntentsV41.js';
import { computeItemEffectiveReqsAndPermV41, validateLoadoutHardConstraintsV41 } from './wearFixedPointV41.js';
import { computeSalvageYieldV41 } from './workshopRitualsAndSalvageV41.js';

let _l3CompileCounterV44 = 0;

export function getInventoryL3CompileCountV44(): number {
  return _l3CompileCounterV44;
}

export function resetInventoryL3CompileCountV44(): void {
  _l3CompileCounterV44 = 0;
}

export type InventoryRoleTagV44 = '[首次圣杯]' | '[符语底材]' | '[随从可用]' | '[跨职珍品]';

export interface InventoryL1ContextV44 {
  readonly heroLevel: number;
  readonly difficulty: V41SessionState['difficulty'];
  readonly build: CharacterBuildSpecV4;
  readonly heroPermStats: CompiledLoadoutSnapshotV41['heroWear']['finalPermStats'];
  readonly hasResCapDeficit: boolean;
  readonly discoveredGrailIds: ReadonlySet<string>;
  readonly activeElements: ReadonlySet<ElementV4>;
  readonly activeBaseKinds: ReadonlySet<BaseKindV4>;
  readonly primarySpeedTrack: SpeedTrackDiagnosticSummaryV44;
  readonly equippedMainHandBase?: ItemBaseDefinitionV41;
  readonly offHandOccupied?: boolean;
  readonly ringLeftOccupied?: boolean;
  readonly ringRightOccupied?: boolean;
  readonly catalog: ItemCatalogLookupV41;
}

export interface InventoryItemL1StaticV44 {
  readonly itemUid: string;
  readonly effectiveReqLevel: number;
  readonly highestTierBadgeZh: string | null;
  readonly primaryHeroSlot: HeroEquipSlotV41 | null;
  readonly legalHeroSlots: readonly HeroEquipSlotV41[];
  readonly isFirstGrail: boolean;
  readonly isRunewordBase: boolean;
  readonly isMercUsable: boolean;
  readonly isCrossClassTreasure: boolean;
  readonly roleTagsZh: readonly InventoryRoleTagV44[];
  readonly staticWearable: boolean;
  readonly staticBlockBadgeZh: string;
}

export interface InventoryItemL2TriageV44 {
  readonly worthComparing: boolean;
  readonly reasonsZh: readonly string[];
}

export interface PostRunLootTriageSummaryV44 {
  readonly totalItems: number;
  readonly worthCompareUids: readonly string[];
  readonly keepProtectedUids: readonly string[];
  readonly safeSalvageCandidates: readonly EquipmentInstanceV41[];
  readonly safeSalvageGold: number;
  readonly safeSalvageDust: number;
}

export interface ExactResistanceDeltaRowV44 {
  readonly element: ElementV4;
  readonly labelZh: string;
  readonly beforeEffective: number;
  readonly afterEffective: number;
  readonly deltaEffective: number;
  readonly afterCapGap: number;
}

export interface HonestComparisonReportV44 {
  readonly cacheHit: boolean;
  readonly wearable: boolean;
  readonly targetSlot: HeroEquipSlotV41 | null;
  readonly displacedExtraSlot: HeroEquipSlotV41 | null;
  readonly unmetReasonZh: string | null;
  readonly newlyDisabledSlots: readonly HeroEquipSlotV41[];
  readonly exactPanel: {
    readonly resistanceDeltas: readonly ExactResistanceDeltaRowV44[];
    readonly speedTrackLabelZh: string;
    readonly beforeSpeedPct: number;
    readonly afterSpeedPct: number;
    readonly beforeFrames: number;
    readonly afterFrames: number;
    readonly frameDelta: number;
    readonly afterDeltaToNextBpPct: number | null;
    readonly deltaLife: number;
    readonly deltaMana: number;
    readonly deltaArmor: number;
    readonly deltaStr: number;
    readonly deltaDex: number;
    readonly deltaVit: number;
    readonly deltaEne: number;
  };
  readonly marginalEstimate: {
    readonly estimatedOffensePct: number;
    readonly estimatedEffectiveLifePct: number;
    readonly compositeGainPct: number;
    readonly isUpgrade: boolean;
  };
  readonly capWarnings: readonly CapOverflowWarningV43[];
  readonly roleTagsZh: readonly string[];
}

const RES_ELEM_META_V44: readonly { readonly idx: number; readonly el: ElementV4; readonly zh: string }[] = [
  { idx: 1, el: 'fire', zh: '火抗' },
  { idx: 2, el: 'cold', zh: '冰抗' },
  { idx: 3, el: 'light', zh: '电抗' },
  { idx: 4, el: 'poison', zh: '毒抗' },
  { idx: 5, el: 'magic', zh: '秘抗' },
];

function diffPenaltyV44(diff: V41SessionState['difficulty']): number {
  return diff === 'torment' ? 120 : diff === 'hell' ? 100 : diff === 'nightmare' ? 40 : 0;
}

export function resolveSmartPreferredHeroSlotV44(
  base: ItemBaseDefinitionV41 | undefined,
  legalHeroSlots: readonly HeroEquipSlotV41[],
  ctx: Pick<InventoryL1ContextV44, 'build' | 'equippedMainHandBase' | 'offHandOccupied' | 'ringLeftOccupied' | 'ringRightOccupied'>,
): HeroEquipSlotV41 | null {
  if (legalHeroSlots.length === 0) return base?.allowedHeroSlots[0] ?? null;
  if (
    base &&
    legalHeroSlots.includes('mainHand') &&
    legalHeroSlots.includes('offHand') &&
    ctx.equippedMainHandBase &&
    !ctx.offHandOccupied
  ) {
    const pairErr = checkDualWieldWeaponPairErrorV43({
      mhCategory: ctx.equippedMainHandBase.category,
      mhIsWeapon: ctx.equippedMainHandBase.actionBaseKind === 'W',
      mhTwoHanded: ctx.equippedMainHandBase.twoHanded,
      ohCategory: base.category,
      ohIsWeapon: base.actionBaseKind === 'W',
      primaryClassId: ctx.build.primaryClassId,
      allowDualCrossbows: ctx.build.primaryMasteryId === '7A',
    });
    if (!pairErr) return 'offHand';
  }
  if (legalHeroSlots.includes('ringLeft') && legalHeroSlots.includes('ringRight') && ctx.ringLeftOccupied && !ctx.ringRightOccupied) {
    return 'ringRight';
  }
  return legalHeroSlots[0];
}

export function createInventoryL1ContextV44(
  session: V41SessionState,
  currentSnap: CompiledLoadoutSnapshotV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): InventoryL1ContextV44 {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === session.build.primaryMasteryId)
    ?? V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const activeElements = new Set<ElementV4>();
  const activeBaseKinds = new Set<BaseKindV4>();
  for (const sk of [pm.slots.P, pm.slots.Q, pm.slots.T, pm.slots.U]) {
    for (const c of sk.components) {
      activeElements.add(c.nativeElement);
      activeBaseKinds.add(c.baseKind);
    }
  }
  const secEval = evaluateSecondaryResonanceAndTransmuteV4(session.build);
  for (const edge of secEval.stage3ConversionEdges) activeElements.add(edge.to);
  const pen = diffPenaltyV44(session.difficulty);
  let hasResCapDeficit = false;
  for (let i = 1; i <= 5; i++) {
    if (Math.min(currentSnap.maxResCaps[i], currentSnap.uncappedResistances[i] - pen) < currentSnap.maxResCaps[i]) {
      hasResCapDeficit = true;
    }
  }
  const mhEq = session.equippedBySlot.mainHand;
  return {
    heroLevel: session.build.level, difficulty: session.difficulty, build: session.build,
    heroPermStats: currentSnap.heroWear.finalPermStats, hasResCapDeficit,
    discoveredGrailIds: new Set(session.grail.discoveredCatalogIds),
    activeElements, activeBaseKinds,
    primarySpeedTrack: evaluatePrimarySpeedTrackV44(session.build, currentSnap),
    equippedMainHandBase: mhEq ? catalog.getBaseById(mhEq.baseId) : undefined,
    offHandOccupied: Boolean(session.equippedBySlot.offHand),
    ringLeftOccupied: Boolean(session.equippedBySlot.ringLeft),
    ringRightOccupied: Boolean(session.equippedBySlot.ringRight),
    catalog,
  };
}

export function evaluateInventoryItemL1V44(
  item: EquipmentInstanceV41,
  ctx: InventoryL1ContextV44,
): InventoryItemL1StaticV44 {
  const base = ctx.catalog.getBaseById(item.baseId);
  const reqs = computeItemEffectiveReqsAndPermV41(item, ctx.catalog);
  let maxInternalTier = 0;
  let hasOtherClassSkill = false;
  let hasOwnClassSkill = false;
  for (const af of item.affixes) {
    if (af.tier > maxInternalTier) maxInternalTier = af.tier;
    const clsMap = af.payload.classPrimarySkills;
    if (clsMap) {
      for (const [cid, val] of Object.entries(clsMap)) {
        if ((val ?? 0) > 0) {
          if (cid === ctx.build.primaryClassId) hasOwnClassSkill = true;
          else hasOtherClassSkill = true;
        }
      }
    }
  }
  const highestTierBadgeZh = item.isNaturalT0 ? '★T0太古' : maxInternalTier > 0 ? `T${Math.max(1, 6 - maxInternalTier)}` : null;
  const legalHeroSlots = (base?.allowedHeroSlots ?? []).filter((s) => base ? canClassEquipBaseInHeroSlotV43(base, s, ctx.build) : false);
  const primaryHeroSlot = resolveSmartPreferredHeroSlotV44(base, legalHeroSlots, ctx);
  const classRestrictedOut = Boolean(base && base.allowedHeroSlots.length > 0 && legalHeroSlots.length === 0);

  const isFirstGrail = Boolean(item.catalogRefId && !ctx.discoveredGrailIds.has(item.catalogRefId));
  const isRunewordBase = isValuableRunewordBaseV41(item);
  const isMercUsable = Boolean(base && (base.allowedMercSlots?.length ?? 0) > 0);
  const isCrossClassTreasure =
    (hasOtherClassSkill && !hasOwnClassSkill && magicSkillQualityV41(item) !== 'ordinary') ||
    (classRestrictedOut && (item.rarity === 'unique' || item.rarity === 'set' || item.rarity === 'monster_infrequent' || item.isNaturalT0));

  const roleTagsZh: InventoryRoleTagV44[] = [];
  if (isFirstGrail) roleTagsZh.push('[首次圣杯]');
  if (isRunewordBase) roleTagsZh.push('[符语底材]');
  if (isMercUsable) roleTagsZh.push('[随从可用]');
  if (isCrossClassTreasure) roleTagsZh.push('[跨职珍品]');

  if (!base || base.allowedHeroSlots.length === 0) {
    return {
      itemUid: item.itemUid, effectiveReqLevel: reqs.effectiveReqLevel, highestTierBadgeZh,
      primaryHeroSlot: null, legalHeroSlots, isFirstGrail, isRunewordBase, isMercUsable, isCrossClassTreasure,
      roleTagsZh, staticWearable: false, staticBlockBadgeZh: '仅随从可穿戴',
    };
  }
  if (legalHeroSlots.length === 0) {
    return {
      itemUid: item.itemUid, effectiveReqLevel: reqs.effectiveReqLevel, highestTierBadgeZh,
      primaryHeroSlot, legalHeroSlots, isFirstGrail, isRunewordBase, isMercUsable, isCrossClassTreasure,
      roleTagsZh, staticWearable: false, staticBlockBadgeZh: '职业武器受限',
    };
  }
  const gaps: string[] = [];
  if (ctx.heroLevel < reqs.effectiveReqLevel) gaps.push(`需Lv.${reqs.effectiveReqLevel}`);
  for (const [k, zh] of [['str', '力量'], ['dex', '敏捷'], ['vit', '体力'], ['ene', '精力']] as const) {
    const projected = ctx.heroPermStats[k] + reqs.contributedPermStats[k];
    if (projected < reqs.effectiveReqStats[k]) gaps.push(`差${zh}${reqs.effectiveReqStats[k] - projected}`);
  }
  return {
    itemUid: item.itemUid, effectiveReqLevel: reqs.effectiveReqLevel, highestTierBadgeZh,
    primaryHeroSlot, legalHeroSlots, isFirstGrail, isRunewordBase, isMercUsable, isCrossClassTreasure,
    roleTagsZh, staticWearable: gaps.length === 0,
    staticBlockBadgeZh: gaps.length === 0 ? '✓ 可穿戴' : `未达属性要求（${gaps.join(' · ')}）`,
  };
}

export function evaluateInventoryItemL2V44(
  item: EquipmentInstanceV41,
  l1: InventoryItemL1StaticV44,
  ctx: InventoryL1ContextV44,
): InventoryItemL2TriageV44 {
  if (!l1.primaryHeroSlot || l1.staticBlockBadgeZh === '职业武器受限' || l1.staticBlockBadgeZh === '仅随从可穿戴') {
    return { worthComparing: false, reasonsZh: [] };
  }
  if (l1.effectiveReqLevel > ctx.heroLevel + 6) return { worthComparing: false, reasonsZh: [] };
  if (item.rarity === 'normal' && item.sockets.every((s) => s.kind === 'empty')) {
    return { worthComparing: false, reasonsZh: [] };
  }
  if (magicSkillQualityV41(item) === 'ordinary') return { worthComparing: false, reasonsZh: [] };
  const reasons: string[] = [];
  if (item.isNaturalT0) reasons.push('★T0太古词缀');
  if (item.rarity === 'unique' || item.rarity === 'set' || item.rarity === 'runeword' || item.rarity === 'monster_infrequent' || item.rarity === 'crafted') {
    reasons.push('高阶传世/符语/橙装');
  }
  let hitSkill = false;
  let hitHighTier = false;
  let hitElementOrCarrier = false;
  let hitDefenseGap = false;
  const track = ctx.primarySpeedTrack.timeDomain;

  for (const af of item.affixes) {
    const p = af.payload;
    if (af.tier >= 4) hitHighTier = true;
    if ((p.allPrimarySkills ?? 0) > 0 || (p.classPrimarySkills?.[ctx.build.primaryClassId] ?? 0) > 0 || p.primarySlotSkills || (p.inheritanceSkillBonus ?? 0) > 0) {
      hitSkill = true;
    }
    if ((track === 'cast_fcr' && ((p.globalFcrPct ?? 0) > 0 || p.spellAddedFlat)) ||
        (track === 'attack_ias' && ((p.localEd ?? 0) > 0 || (p.localIasPct ?? 0) > 0 || (p.globalIasPct ?? 0) > 0 || p.localFlat)) ||
        (track === 'construct_deploy' && ((p.deploySpeedPct ?? 0) > 0 || (p.fieldAndConstructInc ?? 0) > 0))) {
      hitElementOrCarrier = true;
    }
    if (p.globalIncByElement || p.sourcePenetration) {
      for (let i = 0; i < V4_ELEMENTS.length; i++) {
        if (((p.globalIncByElement?.[i] ?? 0) > 0 || (p.sourcePenetration?.[i] ?? 0) > 0) && ctx.activeElements.has(V4_ELEMENTS[i])) {
          hitElementOrCarrier = true;
        }
      }
    }
    if (ctx.hasResCapDeficit && p.resistances && p.resistances.some((v, idx) => idx >= 1 && v >= 10)) hitDefenseGap = true;
  }
  if (hitSkill) reasons.push('+技能等级');
  if (hitElementOrCarrier) reasons.push('匹配主攻载体/元素');
  if (hitHighTier) reasons.push('T1/T2高阶词缀');
  if (hitDefenseGap) reasons.push('补足抗性缺口');
  return { worthComparing: reasons.length > 0, reasonsZh: reasons };
}

export function evaluatePostRunLootTriageV44(
  items: readonly EquipmentInstanceV41[],
  ctx: InventoryL1ContextV44,
): PostRunLootTriageSummaryV44 {
  const worthCompareUids: string[] = [];
  const keepProtectedUids: string[] = [];
  const safeSalvageCandidates: EquipmentInstanceV41[] = [];
  let safeSalvageGold = 0;
  let safeSalvageDust = 0;

  for (const it of items) {
    const l1 = evaluateInventoryItemL1V44(it, ctx);
    const l2 = evaluateInventoryItemL2V44(it, l1, ctx);
    const hasSlotSkills = it.rarity !== 'magic' && it.affixes.some((a) => Boolean(a.payload.primarySlotSkills) || (a.payload.inheritanceSkillBonus ?? 0) > 0);
    const protectedKeep = isSalvageProtectedV41(it) || hasSlotSkills || l1.isFirstGrail || l1.isRunewordBase || l1.isCrossClassTreasure;
    if (l2.worthComparing) worthCompareUids.push(it.itemUid);
    else if (protectedKeep || it.locked || !it.sockets.every((s) => s.kind === 'empty')) keepProtectedUids.push(it.itemUid);
    else {
      safeSalvageCandidates.push(it);
      const y = computeSalvageYieldV41(it);
      safeSalvageGold += y.goldReturned;
      safeSalvageDust += y.dustReturned;
    }
  }
  return { totalItems: items.length, worthCompareUids, keepProtectedUids, safeSalvageCandidates, safeSalvageGold, safeSalvageDust };
}

function makeFallbackL3ReportV44(
  targetSlot: HeroEquipSlotV41 | null,
  unmetReasonZh: string,
  beforeTrack: SpeedTrackDiagnosticSummaryV44,
  roleTagsZh: readonly string[],
): Omit<HonestComparisonReportV44, 'cacheHit'> {
  return {
    wearable: false, targetSlot, displacedExtraSlot: null, unmetReasonZh, newlyDisabledSlots: [],
    exactPanel: {
      resistanceDeltas: [], speedTrackLabelZh: beforeTrack.trackLabelZh,
      beforeSpeedPct: beforeTrack.currentSpeedPct, afterSpeedPct: beforeTrack.currentSpeedPct,
      beforeFrames: beforeTrack.currentFrames, afterFrames: beforeTrack.currentFrames,
      frameDelta: 0, afterDeltaToNextBpPct: beforeTrack.deltaToNextPct,
      deltaLife: 0, deltaMana: 0, deltaArmor: 0, deltaStr: 0, deltaDex: 0, deltaVit: 0, deltaEne: 0,
    },
    marginalEstimate: { estimatedOffensePct: 0, estimatedEffectiveLifePct: 0, compositeGainPct: 0, isUpgrade: false },
    capWarnings: [], roleTagsZh,
  };
}

function evaluateSingleSlotL3CandidateV44(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly beforeBenefit: LoadoutBenefitV41;
  readonly beforeTrack: SpeedTrackDiagnosticSummaryV44;
  readonly item: EquipmentInstanceV41;
  readonly slot: HeroEquipSlotV41;
  readonly l1: InventoryItemL1StaticV44;
  readonly roleTags: readonly string[];
  readonly catalog: ItemCatalogLookupV41;
}): Omit<HonestComparisonReportV44, 'cacheHit'> | null {
  const { session, beforeSnap, beforeBenefit, beforeTrack, item, slot, l1, roleTags, catalog } = params;
  const { nextEquipped, displacedExtraSlot } = simulateEquipmentSwapV41(session.equippedBySlot, item, slot, catalog, session.build);
  const hardErrs = validateLoadoutHardConstraintsV41({
    heroLevel: session.build.level, equippedBySlot: nextEquipped,
    mercEquippedBySlot: session.mercEquippedBySlot, relicSatchel: session.relicSatchel, catalog,
    primaryClassId: session.build.primaryClassId,
    allowUnarmedShield: session.build.primaryMasteryId === '5B',
    allowDualCrossbows: session.build.primaryMasteryId === '7A',
  });
  if (hardErrs.length > 0) return null;
  const afterSnap = compileLoadoutToBattleWorldV4({ ...session, equippedBySlot: nextEquipped, catalog });
  const slotDiag = afterSnap.heroWear.bySlot[slot];
  const newlyDis = afterSnap.heroWear.disabledSlots.filter((s) => s !== slot && !beforeSnap.heroWear.disabledSlots.includes(s));
  const wearable = slotDiag?.status === 'active' && newlyDis.length === 0;
  const afterTrack = evaluatePrimarySpeedTrackV44(session.build, afterSnap);
  const pen = diffPenaltyV44(session.difficulty);

  const resistanceDeltas: ExactResistanceDeltaRowV44[] = [];
  for (const rm of RES_ELEM_META_V44) {
    const bEff = Math.min(beforeSnap.maxResCaps[rm.idx], beforeSnap.uncappedResistances[rm.idx] - pen);
    const aEff = Math.min(afterSnap.maxResCaps[rm.idx], afterSnap.uncappedResistances[rm.idx] - pen);
    if (aEff !== bEff || afterSnap.maxResCaps[rm.idx] !== beforeSnap.maxResCaps[rm.idx]) {
      resistanceDeltas.push({
        element: rm.el, labelZh: rm.zh, beforeEffective: bEff, afterEffective: aEff,
        deltaEffective: aEff - bEff, afterCapGap: Math.max(0, afterSnap.maxResCaps[rm.idx] - aEff),
      });
    }
  }
  const afterBenefit = wearable ? measureLoadoutBenefitV41(session, afterSnap) : beforeBenefit;
  const offPct = wearable ? ((afterBenefit.damagePerSecond - beforeBenefit.damagePerSecond) / Math.max(1, beforeBenefit.damagePerSecond)) * 100 : 0;
  const ehpPct = wearable ? (afterBenefit.effectiveLife / Math.max(1, beforeBenefit.effectiveLife) - 1) * 100 : 0;
  const compGain = wearable
    ? computeMasteryWeightedCompositeGainPctV48(session.build.primaryMasteryId, beforeBenefit.damagePerSecond, afterBenefit.damagePerSecond, beforeBenefit.effectiveLife, afterBenefit.effectiveLife, slot === 'offHand' && afterSnap.offHandCarrier?.actionBaseKind === 'B')
    : -999;

  return {
    wearable, targetSlot: slot, displacedExtraSlot,
    unmetReasonZh: !wearable ? l1.staticBlockBadgeZh : null,
    newlyDisabledSlots: newlyDis,
    exactPanel: {
      resistanceDeltas, speedTrackLabelZh: afterTrack.trackLabelZh,
      beforeSpeedPct: beforeTrack.currentSpeedPct, afterSpeedPct: afterTrack.currentSpeedPct,
      beforeFrames: beforeTrack.currentFrames, afterFrames: afterTrack.currentFrames,
      frameDelta: afterTrack.currentFrames - beforeTrack.currentFrames,
      afterDeltaToNextBpPct: afterTrack.deltaToNextPct,
      deltaLife: afterSnap.maxLife - beforeSnap.maxLife, deltaMana: afterSnap.maxMana - beforeSnap.maxMana,
      deltaArmor: afterSnap.liveArmor - beforeSnap.liveArmor,
      deltaStr: afterSnap.heroWear.finalPermStats.str - beforeSnap.heroWear.finalPermStats.str,
      deltaDex: afterSnap.heroWear.finalPermStats.dex - beforeSnap.heroWear.finalPermStats.dex,
      deltaVit: afterSnap.heroWear.finalPermStats.vit - beforeSnap.heroWear.finalPermStats.vit,
      deltaEne: afterSnap.heroWear.finalPermStats.ene - beforeSnap.heroWear.finalPermStats.ene,
    },
    marginalEstimate: {
      estimatedOffensePct: offPct, estimatedEffectiveLifePct: ehpPct, compositeGainPct: compGain,
      isUpgrade: wearable && compGain > 0.5 && offPct > -10 && ehpPct > -10,
    },
    capWarnings: filterComparisonCapWarningsV43({ beforeSnap, afterSnap, item, build: session.build, catalog }),
    roleTagsZh: roleTags,
  };
}

const _l3ReportCacheV44 = new Map<string, Omit<HonestComparisonReportV44, 'cacheHit'>>();

export function evaluateInventoryItemL3V44(params: {
  readonly session: V41SessionState;
  readonly compilationKey: string;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly item: EquipmentInstanceV41;
  readonly catalog?: ItemCatalogLookupV41;
}): HonestComparisonReportV44 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const { session, compilationKey, beforeSnap, item } = params;
  const cacheKey = `${compilationKey}::${JSON.stringify(item)}`;
  const hit = _l3ReportCacheV44.get(cacheKey);
  if (hit) return { ...hit, cacheHit: true };

  _l3CompileCounterV44 += 1;
  const ctx = createInventoryL1ContextV44(session, beforeSnap, catalog);
  const l1 = evaluateInventoryItemL1V44(item, ctx);
  const l2 = evaluateInventoryItemL2V44(item, l1, ctx);
  const roleTags: string[] = [...(l2.worthComparing ? ['[值得比较]'] : []), ...l1.roleTagsZh];
  const base = catalog.getBaseById(item.baseId);
  const legalSlots = l1.legalHeroSlots;
  if (!base || legalSlots.length === 0) {
    const fb = makeFallbackL3ReportV44(
      base?.allowedHeroSlots[0] ?? null,
      !base || base.allowedHeroSlots.length === 0 ? '仅契约随从可穿戴' : '当前职业不可穿戴该武器类别',
      ctx.primarySpeedTrack,
      roleTags,
    );
    return { ...fb, cacheHit: false };
  }

  const beforeBenefit = measureLoadoutBenefitV41(session, beforeSnap);
  let bestOut: Omit<HonestComparisonReportV44, 'cacheHit'> | null = null;
  for (const slot of legalSlots) {
    const cand = evaluateSingleSlotL3CandidateV44({
      session, beforeSnap, beforeBenefit, beforeTrack: ctx.primarySpeedTrack,
      item, slot, l1, roleTags, catalog,
    });
    if (cand && (!bestOut || cand.marginalEstimate.compositeGainPct > bestOut.marginalEstimate.compositeGainPct)) {
      bestOut = cand;
    }
  }
  const finalOut = bestOut ?? makeFallbackL3ReportV44(l1.primaryHeroSlot ?? legalSlots[0], l1.staticBlockBadgeZh, ctx.primarySpeedTrack, roleTags);
  if (_l3ReportCacheV44.size >= 256) {
    const oldest = _l3ReportCacheV44.keys().next().value;
    if (oldest !== undefined) _l3ReportCacheV44.delete(oldest);
  }
  _l3ReportCacheV44.set(cacheKey, finalOut);
  return { ...finalOut, cacheHit: false };
}
