/**
 * PerpetualDusk V4.4 (`v4.4.0.16` · Wave 1 UI-01 / UI-02) · Pure Zero-DOM Defeat Prep Evaluators
 * - Evaluates both backpack & shared stash for real difficulty-penalized resistance gains
 * - Evaluates open-socket equipped items & owned gems for direct gem socketing remediation
 */

import {
  ELEMENT_INDEX_V4,
  HERO_EQUIP_SLOTS_V41,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemColorV41,
  type GemIdV41,
  type HeroEquipSlotV41,
} from '../contracts/index.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { measureLoadoutBenefitV41, simulateEquipmentSwapV41 } from './equipmentEvaluationV41.js';
import { ALL_24_GEMS_V41 } from './gemsAndJewelsV41.js';
import { canClassEquipBaseInHeroSlotV43 } from './handOccupancyRulesV43.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { collectItemPayloadsV43 } from './loadoutCapsAndCarriersV43.js';
import { computeAllowedMaxSocketsV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { validateLoadoutHardConstraintsV41 } from './wearFixedPointV41.js';

const DEFEAT_SLOT_LABELS_ZH_V44: Readonly<Record<HeroEquipSlotV41, string>> = Object.freeze({
  mainHand: '主手',
  offHand: '副手',
  helm: '头盔',
  bodyArmor: '护甲',
  gloves: '手套',
  boots: '战靴',
  belt: '腰带',
  amulet: '项链',
  ringLeft: '左戒',
  ringRight: '右戒',
});

function shortItemLabelZhV44(item: EquipmentInstanceV41, catalog: ItemCatalogLookupV41): string {
  const base = catalog.getBaseById(item.baseId);
  return base?.label ?? item.baseId;
}

export interface DifficultyResistStatusV44 {
  readonly element: ElementV4;
  readonly uncappedPct: number;
  readonly effectivePct: number;
  readonly capPct: number;
  readonly deficitPct: number;
  readonly difficultyPenaltyPct: number;
}

export interface DefeatResistCandidateV44 {
  readonly item: EquipmentInstanceV41;
  readonly itemUid: string;
  readonly container: 'bag' | 'stash';
  readonly containerLabelZh: '随身背包' | '共享仓库';
  readonly targetSlot: HeroEquipSlotV41 | null;
  readonly targetSlotLabelZh: string;
  readonly wearable: boolean;
  readonly rawAffixResistPct: number;
  readonly rawArmorBonus: number;
  readonly beforeEffectiveResPct: number;
  readonly afterEffectiveResPct: number;
  readonly effectiveResistGainPct: number;
  readonly capPct: number;
  readonly damageGainPct: number;
  readonly survivalGainPct: number;
}

export interface DefeatResistPrepPlanV44 {
  readonly element: ElementV4;
  readonly status: DifficultyResistStatusV44;
  readonly candidates: readonly DefeatResistCandidateV44[];
  readonly bagCount: number;
  readonly stashCount: number;
  readonly wearableCount: number;
}

export interface DefeatGemSocketOptionV44 {
  readonly itemUid: string;
  readonly slot: HeroEquipSlotV41;
  readonly slotLabelZh: string;
  readonly itemLabelZh: string;
  readonly openSocketCount: number;
  readonly gemId: GemIdV41;
  readonly gemLabelZh: string;
  readonly gemOwnedCount: number;
  readonly rawGemResistPct: number;
  readonly beforeEffectiveResPct: number;
  readonly afterEffectiveResPct: number;
  readonly projectedGainPct: number;
  readonly capPct: number;
}

export interface DefeatSocketablePunchCandidateV44 {
  readonly itemUid: string;
  readonly slot: HeroEquipSlotV41;
  readonly slotLabelZh: string;
  readonly itemLabelZh: string;
  readonly currentSockets: number;
  readonly maxAllowedSockets: number;
}

export interface DefeatGemRemediationPlanV44 {
  readonly element: ElementV4;
  readonly status: DifficultyResistStatusV44;
  readonly primaryGemColor: GemColorV41;
  readonly recommendedGemId: GemIdV41 | null;
  readonly recommendedGemLabelZh: string;
  readonly recommendedGemOwnedCount: number;
  readonly openSocketOptions: readonly DefeatGemSocketOptionV44[];
  readonly bestOption: DefeatGemSocketOptionV44 | null;
  readonly punchableEquippedItems: readonly DefeatSocketablePunchCandidateV44[];
}

export function getDifficultyResistPenaltyV44(diff: V41SessionState['difficulty']): number {
  return diff === 'torment' ? 120 : diff === 'hell' ? 100 : diff === 'nightmare' ? 40 : 0;
}

export function computeEffectiveResistForDifficultyV44(
  snap: CompiledLoadoutSnapshotV41,
  difficulty: V41SessionState['difficulty'],
  element: ElementV4,
): DifficultyResistStatusV44 {
  if (element === 'phys') {
    const eff = Math.round(snap.physDrPct * 100);
    return {
      element,
      uncappedPct: eff,
      effectivePct: eff,
      capPct: 50,
      deficitPct: Math.max(0, 50 - eff),
      difficultyPenaltyPct: 0,
    };
  }
  const idx = ELEMENT_INDEX_V4[element];
  const pen = getDifficultyResistPenaltyV44(difficulty);
  const uncapped = Math.round(snap.uncappedResistances[idx]);
  const cap = Math.round(snap.maxResCaps[idx]);
  const eff = Math.max(-100, Math.min(cap, uncapped - pen));
  return {
    element,
    uncappedPct: uncapped,
    effectivePct: eff,
    capPct: cap,
    deficitPct: Math.max(0, cap - eff),
    difficultyPenaltyPct: pen,
  };
}

function measureItemRawResistContributionV44(
  item: EquipmentInstanceV41,
  element: ElementV4,
  catalog: ItemCatalogLookupV41,
): { readonly rawRes: number; readonly rawMaxRes: number; readonly rawArmor: number; readonly rawPhysDr: number } {
  const idx = ELEMENT_INDEX_V4[element];
  let rawRes = 0;
  let rawMaxRes = 0;
  let rawArmor = 0;
  let rawPhysDr = 0;
  for (const { payload } of collectItemPayloadsV43(item, catalog)) {
    rawRes += payload.resistances?.[idx] ?? 0;
    rawMaxRes += payload.maxResBonus?.[idx] ?? 0;
    rawArmor += payload.flatArmor ?? 0;
    rawPhysDr += Math.round((payload.physDrPct ?? 0) * 100);
  }
  return { rawRes: Math.round(rawRes), rawMaxRes: Math.round(rawMaxRes), rawArmor: Math.round(rawArmor), rawPhysDr };
}

function evaluateOneDefeatResistItemV44(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly beforeBenefit: { readonly damagePerSecond: number; readonly effectiveLife: number };
  readonly beforeStatus: DifficultyResistStatusV44;
  readonly item: EquipmentInstanceV41;
  readonly container: 'bag' | 'stash';
  readonly element: ElementV4;
  readonly catalog: ItemCatalogLookupV41;
}): DefeatResistCandidateV44 | null {
  const { session, beforeSnap, beforeBenefit, beforeStatus, item, container, element, catalog } = params;
  const raw = measureItemRawResistContributionV44(item, element, catalog);
  const rawPrimary = element === 'phys' ? raw.rawPhysDr : raw.rawRes;
  if (rawPrimary <= 0 && raw.rawMaxRes <= 0 && !(element === 'phys' && raw.rawArmor >= 40)) return null;

  const base = catalog.getBaseById(item.baseId);
  const legalSlots = (base?.allowedHeroSlots ?? []).filter((s) =>
    base ? canClassEquipBaseInHeroSlotV43(base, s, session.build) : false,
  );
  let best: DefeatResistCandidateV44 | null = null;
  for (const slot of legalSlots) {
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
    const afterSnap = hardErrs.length === 0
      ? compileLoadoutToBattleWorldV4({ ...session, equippedBySlot: nextEquipped, catalog })
      : null;
    const active = Boolean(
      afterSnap &&
      afterSnap.heroWear.bySlot[slot]?.status === 'active' &&
      !afterSnap.heroWear.disabledSlots.some((s) => s !== slot && !beforeSnap.heroWear.disabledSlots.includes(s)),
    );
    const afterStatus = afterSnap
      ? computeEffectiveResistForDifficultyV44(afterSnap, session.difficulty, element)
      : beforeStatus;
    const resGain = afterStatus.effectivePct - beforeStatus.effectivePct;
    const afterBenefit = active && afterSnap ? measureLoadoutBenefitV41(session, afterSnap) : beforeBenefit;
    const dmgPct = active ? ((afterBenefit.damagePerSecond - beforeBenefit.damagePerSecond) / Math.max(1, beforeBenefit.damagePerSecond)) * 100 : 0;
    const survPct = active ? (afterBenefit.effectiveLife / Math.max(1, beforeBenefit.effectiveLife) - 1) * 100 : 0;
    const cand: DefeatResistCandidateV44 = {
      item,
      itemUid: item.itemUid,
      container,
      containerLabelZh: container === 'stash' ? '共享仓库' : '随身背包',
      targetSlot: slot,
      targetSlotLabelZh: DEFEAT_SLOT_LABELS_ZH_V44[slot],
      wearable: active,
      rawAffixResistPct: rawPrimary,
      rawArmorBonus: raw.rawArmor,
      beforeEffectiveResPct: beforeStatus.effectivePct,
      afterEffectiveResPct: afterStatus.effectivePct,
      effectiveResistGainPct: resGain,
      capPct: afterStatus.capPct,
      damageGainPct: dmgPct,
      survivalGainPct: survPct,
    };
    if (!best || cand.effectiveResistGainPct > best.effectiveResistGainPct || (cand.effectiveResistGainPct === best.effectiveResistGainPct && cand.survivalGainPct > best.survivalGainPct)) {
      best = cand;
    }
  }
  if (!best) return null;
  if (best.wearable && best.effectiveResistGainPct <= 0 && !(element === 'phys' && best.survivalGainPct > 1)) return null;
  return best;
}

export function evaluateDefeatResistanceCandidatesV44(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly element: ElementV4;
  readonly catalog?: ItemCatalogLookupV41;
}): DefeatResistPrepPlanV44 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const beforeStatus = computeEffectiveResistForDifficultyV44(params.beforeSnap, params.session.difficulty, params.element);
  const beforeBenefit = measureLoadoutBenefitV41(params.session, params.beforeSnap);
  const all: DefeatResistCandidateV44[] = [];
  const pushAll = (items: readonly EquipmentInstanceV41[], container: 'bag' | 'stash') => {
    for (const item of items) {
      const evaluated = evaluateOneDefeatResistItemV44({
        session: params.session,
        beforeSnap: params.beforeSnap,
        beforeBenefit,
        beforeStatus,
        item,
        container,
        element: params.element,
        catalog,
      });
      if (evaluated) all.push(evaluated);
    }
  };
  pushAll(params.session.inventory, 'bag');
  pushAll(params.session.stash ?? [], 'stash');
  all.sort((a, b) =>
    b.effectiveResistGainPct - a.effectiveResistGainPct ||
    Number(b.wearable) - Number(a.wearable) ||
    b.survivalGainPct - a.survivalGainPct ||
    b.rawAffixResistPct - a.rawAffixResistPct,
  );
  return {
    element: params.element,
    status: beforeStatus,
    candidates: all,
    bagCount: all.filter((c) => c.container === 'bag').length,
    stashCount: all.filter((c) => c.container === 'stash').length,
    wearableCount: all.filter((c) => c.wearable).length,
  };
}

const ELEM_PRIMARY_GEM_COLOR_V44: Readonly<Record<ElementV4, GemColorV41>> = {
  fire: 'ruby',
  cold: 'sapphire',
  light: 'topaz',
  poison: 'emerald',
  phys: 'bonestone',
  magic: 'bonestone',
};

export function evaluateDefeatGemRemediationPlanV44(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly element: ElementV4;
  readonly catalog?: ItemCatalogLookupV41;
}): DefeatGemRemediationPlanV44 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const status = computeEffectiveResistForDifficultyV44(params.beforeSnap, params.session.difficulty, params.element);
  const primaryColor = ELEM_PRIMARY_GEM_COLOR_V44[params.element];
  const candidateColors: readonly GemColorV41[] = primaryColor === 'bonestone' ? ['bonestone'] : [primaryColor, 'bonestone'];
  const elemIdx = ELEMENT_INDEX_V4[params.element];
  const ownedGems = ALL_24_GEMS_V41
    .filter((g) => candidateColors.includes(g.color) && (params.session.wallet.gems[g.gemId] ?? 0) > 0 && g.reqLevel <= params.session.build.level)
    .sort((a, b) => Number(b.color === primaryColor) - Number(a.color === primaryColor) || b.grade - a.grade);

  const openSocketOptions: DefeatGemSocketOptionV44[] = [];
  const punchableEquippedItems: DefeatSocketablePunchCandidateV44[] = [];

  for (const slot of HERO_EQUIP_SLOTS_V41) {
    const it = params.session.equippedBySlot[slot];
    if (!it || it.corrupted || it.rarity === 'runeword') continue;
    const base = catalog.getBaseById(it.baseId);
    if (!base) continue;
    const openCount = it.sockets.filter((s) => s.kind === 'empty').length;
    const maxSoc = computeAllowedMaxSocketsV41(base, it.rarity);
    if (openCount === 0 && it.sockets.length < maxSoc) {
      punchableEquippedItems.push({
        itemUid: it.itemUid,
        slot,
        slotLabelZh: DEFEAT_SLOT_LABELS_ZH_V44[slot],
        itemLabelZh: shortItemLabelZhV44(it, catalog),
        currentSockets: it.sockets.length,
        maxAllowedSockets: maxSoc,
      });
      continue;
    }
    if (openCount === 0) continue;
    for (const gem of ownedGems) {
      const hostPay = gem.byHost[base.socketHostContext];
      const rawRes = params.element === 'phys'
        ? Math.round((hostPay.flatArmor ?? 0) > 0 ? 1 : 0)
        : Math.round(hostPay.resistances?.[elemIdx] ?? 0);
      if (rawRes <= 0) continue;
      const pen = getDifficultyResistPenaltyV44(params.session.difficulty);
      const afterUncapped = status.uncappedPct + (params.element === 'phys' ? 0 : rawRes);
      const afterEff = params.element === 'phys' ? status.effectivePct : Math.max(-100, Math.min(status.capPct, afterUncapped - pen));
      const gain = params.element === 'phys' ? 0 : Math.max(0, afterEff - status.effectivePct);
      openSocketOptions.push({
        itemUid: it.itemUid,
        slot,
        slotLabelZh: DEFEAT_SLOT_LABELS_ZH_V44[slot],
        itemLabelZh: shortItemLabelZhV44(it, catalog),
        openSocketCount: openCount,
        gemId: gem.gemId,
        gemLabelZh: gem.label,
        gemOwnedCount: params.session.wallet.gems[gem.gemId] ?? 0,
        rawGemResistPct: params.element === 'phys' ? Math.round(hostPay.flatArmor ?? 0) : rawRes,
        beforeEffectiveResPct: status.effectivePct,
        afterEffectiveResPct: afterEff,
        projectedGainPct: gain,
        capPct: status.capPct,
      });
    }
  }
  openSocketOptions.sort((a, b) => b.projectedGainPct - a.projectedGainPct || b.rawGemResistPct - a.rawGemResistPct);
  const topGem = ownedGems[0] ?? ALL_24_GEMS_V41.find((g) => g.color === primaryColor && g.grade === 2) ?? ALL_24_GEMS_V41[0];
  return {
    element: params.element,
    status,
    primaryGemColor: primaryColor,
    recommendedGemId: openSocketOptions[0]?.gemId ?? (ownedGems[0]?.gemId ?? null),
    recommendedGemLabelZh: openSocketOptions[0]?.gemLabelZh ?? topGem.label,
    recommendedGemOwnedCount: openSocketOptions[0]?.gemOwnedCount ?? (params.session.wallet.gems[topGem.gemId] ?? 0),
    openSocketOptions,
    bestOption: openSocketOptions[0] ?? null,
    punchableEquippedItems,
  };
}
