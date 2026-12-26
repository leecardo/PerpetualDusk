/**
 * PerpetualDusk V4.7fix · M05/FIX-16 Defeat Net-Benefit Primary Remediation & Per-Waypoint Material Pathfinding
 * (`src/core-sim/v4/uiProjection/defeatAndAltarPathfindingV47.ts`)
 * Pure zero-DOM evaluators reusing V44/V46 itemization, wear fixed-point & W11 quote pipelines.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemIdV41,
  type HeroEquipSlotV41,
} from '../contracts/index.js';
import { formatEquipmentDisplayNameV41 } from '../hostSession/v41SingleSourceBridgeV4.js';
import { getAffixFamilyByIdV41 } from '../itemization/affixesMasteryAndConvV41.js';
import { FORMAL_CATALOG_V41 } from '../itemization/basesArmorJewelryV41.js';
import {
  computeEffectiveResistForDifficultyV44,
  evaluateDefeatGemRemediationPlanV44,
  evaluateDefeatResistanceCandidatesV44,
  getDifficultyResistPenaltyV44,
  type DefeatGemSocketOptionV44,
  type DefeatResistCandidateV44,
  type DifficultyResistStatusV44,
} from '../itemization/defeatPrepEvaluationV44.js';
import { simulateEquipmentSwapV41 } from '../itemization/equipmentEvaluationV41.js';
import { canClassEquipBaseInHeroSlotV43 } from '../itemization/handOccupancyRulesV43.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from '../itemization/m0FixturesV41.js';
import { validateLoadoutHardConstraintsV41 } from '../itemization/wearFixedPointV41.js';
import {
  listCompatibleW11PoolAffixesV46,
  quoteW11DirectForgeV46,
} from '../itemization/workshopDirectForgeW11V46.js';
import type { DefeatDotDiagnosticsV46 } from './threatAndDefeatTelemetryV46.js';

export {
  evaluateW11MaterialPathfindingV47,
  findConflictingAffixOnItemV47,
  type W11MaterialDeficitDetailV47,
  type W11MaterialSourceLineV47,
  type W11PathfindingDiagnosisV47,
} from './w11MaterialPathfindingV47.js';

const ELEM_LABELS_ZH_V47: Readonly<Record<ElementV4, string>> = Object.freeze({
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '奥术',
});

export type PrimaryDefeatRemediationKindV47 = 'swap_gear' | 'socket_gem' | 'direct_forge' | 'none';

export interface PrimaryDefeatRemediationPlanV47 {
  readonly kind: PrimaryDefeatRemediationKindV47;
  readonly dominantElement: ElementV4;
  readonly actionLabelZh: string;
  readonly reasonZh: string;
  readonly targetItemUid: string | null;
  readonly targetSlot: HeroEquipSlotV41 | null;
  readonly targetGemId: GemIdV41 | null;
  readonly targetAffixId: string | null;
  readonly executableSwap: DefeatResistCandidateV44 | null;
  readonly executableGem: DefeatGemSocketOptionV44 | null;
  readonly executableDirectForge: {
    readonly itemUid: string;
    readonly itemLabelZh: string;
    readonly affixId: string;
    readonly affixLabelZh: string;
  } | null;
  readonly fallbackGapZh: string;
  readonly fallbackSourcesZh: string;
}

function selectNetPositiveW11DefenseAffixesV47(params: {
  readonly dominantElement: ElementV4;
  readonly dotDiag?: DefeatDotDiagnosticsV46 | null;
  readonly dominantElemOvercapPct: number;
  readonly totalElemOvercapPct: number;
  readonly capPct: number;
}): readonly string[] {
  const { dominantElement, dotDiag, dominantElemOvercapPct, totalElemOvercapPct, capPct } = params;
  const canUnlockMaxElemCap =
    (dominantElement === 'fire' || dominantElement === 'cold' || dominantElement === 'light')
    && dominantElemOvercapPct > 0
    && capPct < 90;
  const canUseOvercapRegen = totalElemOvercapPct > 0;
  const dotShare = dotDiag?.dotSharePct ?? 0;
  const topDot = dotDiag?.dotRows?.[0]?.kind ?? null;

  let ordered: string[];
  if (topDot === 'frostbite' || dominantElement === 'cold') {
    ordered = ['v46_aff_max_elem_ward', 'v46_aff_frostbite_ward', 'v46_aff_dot_mitigation', 'v46_aff_overcap_regen'];
  } else if (topDot === 'poison' || topDot === 'bleed' || dominantElement === 'poison') {
    ordered = ['v46_aff_bleed_poison_short', 'v46_aff_dot_mitigation', 'v46_aff_overcap_regen'];
  } else if (dotShare >= 15 || topDot === 'burn') {
    ordered = ['v46_aff_max_elem_ward', 'v46_aff_dot_mitigation', 'v46_aff_overcap_regen', 'v46_aff_bleed_poison_short'];
  } else if (dominantElement === 'fire' || dominantElement === 'light') {
    ordered = ['v46_aff_max_elem_ward', 'v46_aff_dot_mitigation', 'v46_aff_curse_resist', 'v46_aff_overcap_regen'];
  } else {
    ordered = ['v46_aff_dot_mitigation', 'v46_aff_curse_resist', 'v46_aff_overcap_regen', 'v46_aff_bleed_poison_short'];
  }
  return ordered.filter((id) => {
    if (id === 'v46_aff_max_elem_ward') return canUnlockMaxElemCap;
    if (id === 'v46_aff_overcap_regen') return canUseOvercapRegen;
    return true;
  });
}

function isInventoryItemWearableWithoutMitigationLossV47(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly beforeStatus: DifficultyResistStatusV44;
  readonly item: EquipmentInstanceV41;
  readonly element: ElementV4;
  readonly catalog: ItemCatalogLookupV41;
}): boolean {
  const { session, beforeSnap, beforeStatus, item, element, catalog } = params;
  const base = catalog.getBaseById(item.baseId);
  if (!base) return false;
  for (const slot of base.allowedHeroSlots) {
    if (!canClassEquipBaseInHeroSlotV43(base, slot, session.build)) continue;
    const { nextEquipped } = simulateEquipmentSwapV41(session.equippedBySlot, item, slot, catalog, session.build);
    const hardErrs = validateLoadoutHardConstraintsV41({
      heroLevel: session.build.level,
      equippedBySlot: nextEquipped,
      mercEquippedBySlot: session.mercEquippedBySlot,
      relicSatchel: session.relicSatchel,
      catalog,
      primaryClassId: session.build.primaryClassId,
      allowUnarmedShield: session.build.primaryMasteryId === '5B',
      allowDualCrossbows: session.build.primaryMasteryId === '7A',
    });
    if (hardErrs.length > 0) continue;
    const afterSnap = compileLoadoutToBattleWorldV4({ ...session, equippedBySlot: nextEquipped, catalog });
    const active = afterSnap.heroWear.bySlot[slot]?.status === 'active'
      && !afterSnap.heroWear.disabledSlots.some((s) => s !== slot && !beforeSnap.heroWear.disabledSlots.includes(s));
    if (!active) continue;
    const afterStatus = computeEffectiveResistForDifficultyV44(afterSnap, session.difficulty, element);
    if (afterStatus.effectivePct >= beforeStatus.effectivePct) return true;
  }
  return false;
}

function findExecutableDefenseDirectForgeV47(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly beforeStatus: DifficultyResistStatusV44;
  readonly dominantElement: ElementV4;
  readonly dotDiag: DefeatDotDiagnosticsV46 | null | undefined;
  readonly dominantElemOvercapPct: number;
  readonly totalElemOvercapPct: number;
  readonly catalog: ItemCatalogLookupV41;
}): PrimaryDefeatRemediationPlanV47['executableDirectForge'] {
  const { session, beforeSnap, beforeStatus, dominantElement, dotDiag, dominantElemOvercapPct, totalElemOvercapPct, catalog } = params;
  const preferredAffixes = selectNetPositiveW11DefenseAffixesV47({
    dominantElement, dotDiag, dominantElemOvercapPct, totalElemOvercapPct, capPct: beforeStatus.capPct,
  });
  if (preferredAffixes.length === 0) return null;

  const candidates: EquipmentInstanceV41[] = [];
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const eq = session.equippedBySlot[s];
    if (eq && beforeSnap.heroWear.bySlot[s]?.status === 'active') candidates.push(eq);
  }
  for (const it of session.inventory) {
    if (isInventoryItemWearableWithoutMitigationLossV47({ session, beforeSnap, beforeStatus, item: it, element: dominantElement, catalog })) {
      candidates.push(it);
    }
  }

  for (const affId of preferredAffixes) {
    for (const it of candidates) {
      const base = catalog.getBaseById(it.baseId);
      if (!base) continue;
      if (!listCompatibleW11PoolAffixesV46(base.category, 'defense').includes(affId)) continue;
      const q = quoteW11DirectForgeV46(session, { itemUid: it.itemUid, pool: 'defense', affixId: affId }, catalog);
      if (q.ok) {
        const fam = getAffixFamilyByIdV41(affId);
        return {
          itemUid: it.itemUid,
          itemLabelZh: formatEquipmentDisplayNameV41(it, catalog),
          affixId: affId,
          affixLabelZh: fam?.label ?? affId,
        };
      }
    }
  }
  return null;
}

function buildRankedPrimaryPlanV47(params: {
  readonly el: ElementV4;
  readonly elZh: string;
  readonly gapText: string;
  readonly fallbackSourcesZh: string;
  readonly dotGapNote: string;
  readonly executableSwap: DefeatResistCandidateV44 | null;
  readonly executableGem: DefeatGemSocketOptionV44 | null;
  readonly executableDirectForge: PrimaryDefeatRemediationPlanV47['executableDirectForge'];
  readonly catalog: ItemCatalogLookupV41;
}): PrimaryDefeatRemediationPlanV47 {
  const { el, elZh, gapText, fallbackSourcesZh, dotGapNote, executableSwap, executableGem, executableDirectForge, catalog } = params;
  if (executableSwap) {
    const itemName = formatEquipmentDisplayNameV41(executableSwap.item, catalog);
    const gainNote = el === 'phys' && executableSwap.effectiveResistGainPct <= 0
      ? `有效生命 +${executableSwap.survivalGainPct.toFixed(1)}%`
      : `实换${elZh}抗 +${executableSwap.effectiveResistGainPct}%（${executableSwap.beforeEffectiveResPct}%→${executableSwap.afterEffectiveResPct}%）`;
    return {
      kind: 'swap_gear', dominantElement: el,
      actionLabelZh: `首选建议：对比换装【${itemName}】`,
      reasonZh: `无需消耗材料，${executableSwap.containerLabelZh}有可直接穿戴的${executableSwap.targetSlotLabelZh}替换件（${gainNote}）`,
      targetItemUid: executableSwap.itemUid, targetSlot: executableSwap.targetSlot,
      targetGemId: null, targetAffixId: null,
      executableSwap, executableGem, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  if (executableGem) {
    const gainNote = el === 'phys'
      ? `护甲 +${executableGem.rawGemResistPct}`
      : `有效${elZh}抗 +${executableGem.projectedGainPct}%（${executableGem.beforeEffectiveResPct}%→${executableGem.afterEffectiveResPct}%）`;
    return {
      kind: 'socket_gem', dominantElement: el,
      actionLabelZh: `首选建议：为【${executableGem.itemLabelZh}】镶嵌${executableGem.gemLabelZh}`,
      reasonZh: `无可用零消费替换装；在身${executableGem.slotLabelZh}有 ${executableGem.openSocketCount} 个空孔且现持 ${executableGem.gemLabelZh}×${executableGem.gemOwnedCount}（${gainNote}）`,
      targetItemUid: executableGem.itemUid, targetSlot: executableGem.slot,
      targetGemId: executableGem.gemId, targetAffixId: null,
      executableSwap: null, executableGem, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  if (executableDirectForge) {
    return {
      kind: 'direct_forge', dominantElement: el,
      actionLabelZh: `首选建议：为【${executableDirectForge.itemLabelZh}】直铸辟邪词缀`,
      reasonZh: `暂无零消费换装或现成空孔宝石方案；材料与空词位报价已通过，可定向直铸「${executableDirectForge.affixLabelZh}」补强生存短板`,
      targetItemUid: executableDirectForge.itemUid, targetSlot: null,
      targetGemId: null, targetAffixId: executableDirectForge.affixId,
      executableSwap: null, executableGem: null, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  return {
    kind: 'none', dominantElement: el,
    actionLabelZh: '当前暂无立即可执行的整备方案',
    reasonZh: `${gapText}${dotGapNote}`,
    targetItemUid: null, targetSlot: null, targetGemId: null, targetAffixId: null,
    executableSwap: null, executableGem: null, executableDirectForge: null,
    fallbackGapZh: gapText, fallbackSourcesZh,
  };
}

export function evaluatePrimaryDefeatRemediationV47(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly dominantElement: ElementV4;
  readonly dotDiagnosticsV46?: DefeatDotDiagnosticsV46 | null;
  readonly catalog?: ItemCatalogLookupV41;
}): PrimaryDefeatRemediationPlanV47 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const el = params.dominantElement;
  const elZh = ELEM_LABELS_ZH_V47[el];
  const status = computeEffectiveResistForDifficultyV44(params.beforeSnap, params.session.difficulty, el);
  const pen = getDifficultyResistPenaltyV44(params.session.difficulty);
  const dominantElemOvercapPct = el === 'phys' ? 0 : Math.max(0, status.uncappedPct - pen - status.capPct);
  const totalElemOvercapPct = [1, 2, 3, 4].reduce(
    (sum, idx) => sum + Math.max(0, Math.round(params.beforeSnap.uncappedResistances[idx]) - pen - Math.round(params.beforeSnap.maxResCaps[idx])),
    0,
  );
  const hasMitigationGap = status.deficitPct > 0;
  const canImproveOvercapMitigation = dominantElemOvercapPct > 0 && status.capPct < 90;
  const hasDotGap = (params.dotDiagnosticsV46?.dotWindowDamage ?? 0) > 0 || (params.dotDiagnosticsV46?.deathBurstDamage ?? 0) > 0;

  const swapPlan = evaluateDefeatResistanceCandidatesV44({
    session: params.session, beforeSnap: params.beforeSnap, element: el, catalog,
  });
  const executableSwap = (hasMitigationGap || canImproveOvercapMitigation)
    ? (swapPlan.candidates.find((c) => c.wearable && (el === 'phys' ? (c.effectiveResistGainPct > 0 || c.survivalGainPct > 1) : c.effectiveResistGainPct > 0)) ?? null)
    : null;

  const gemPlan = evaluateDefeatGemRemediationPlanV44({
    session: params.session, beforeSnap: params.beforeSnap, element: el, catalog,
  });
  const bestGem = gemPlan.bestOption;
  const executableGem = hasMitigationGap && bestGem && (el === 'phys' ? bestGem.rawGemResistPct > 0 : bestGem.projectedGainPct > 0)
    ? bestGem
    : null;

  const executableDirectForge = (hasMitigationGap || canImproveOvercapMitigation || hasDotGap)
    ? findExecutableDefenseDirectForgeV47({
        session: params.session, beforeSnap: params.beforeSnap, beforeStatus: status,
        dominantElement: el, dotDiag: params.dotDiagnosticsV46,
        dominantElemOvercapPct, totalElemOvercapPct, catalog,
      })
    : null;

  const gapText = el === 'phys'
    ? `当前物理减伤 ${status.effectivePct}%/${status.capPct}%（差 ${status.deficitPct}%）`
    : status.deficitPct > 0
      ? `当前有效${elZh}抗 ${status.effectivePct}%/${status.capPct}%（缺口 ${status.deficitPct}%）`
      : `当前有效${elZh}抗已达上限 ${status.effectivePct}%/${status.capPct}%（溢出 +${dominantElemOvercapPct}%）`;
  const fallbackSourcesZh =
    `暂无立即可执行的换装、镶嵌或直铸方案；可前往当前已解锁章节刷取带${elZh}抗防具与${gemPlan.recommendedGemLabelZh}，或在噩梦世界之石大殿·巴尔 / 地狱第1~2幕首领古路点获取渊瘴凝粹。`;
  const dotGapNote = hasDotGap && params.dotDiagnosticsV46?.dotGapDiagnosisZh ? ` · ${params.dotDiagnosticsV46.dotGapDiagnosisZh}` : '';

  return buildRankedPrimaryPlanV47({
    el, elZh, gapText, fallbackSourcesZh, dotGapNote, executableSwap, executableGem, executableDirectForge, catalog,
  });
}
