/**
 * PerpetualDusk V3 · S3 Pure Zero-DOM Read-Models for Page 13 (`13 角色栏`) & Page 16 (`16 圣典`)
 * (`src/core-sim/v3/masteryProjections.ts`)
 *
 * Implements `UI.md`, `13_CHARACTER_REFACTOR.md`, `16_CODEX_REFACTOR.md`, `ROUTES.md`, and `PAIRS.md`:
 *  - Shared Read-Model Envelope (`revision, loading, reason, sourceIds`) with zero side effects on
 *    domain snapshots, equipment, skill points, or RNG streams (`页面不运行第二套公式`).
 *  - Page 13 (`buildPage13CharacterMasteryPreviewV3`):
 *      * Primary 65-pt & Secondary 35-pt point pools, hard/soft/effective skill ranks
 *      * `+1` and `+5` hard-point marginal `G` growth & threshold unlock previews
 *      * Hard-point-only adjacent gates (`Q:2, T:4, U:6, 互斥L/R:10, 觉醒T减10F:30`, `副h:6 & k:1 & 主硬:10`)
 *      * Draft respec / route-switch diff preview (`切路清旧节点`, `失效技能`, `清场/首领/生存/资源`)
 *      * 6-row conversion breakdown & target element full-conversion gap (`X01: 13全转目标缺40`)
 *      * Action speed breakpoint previews (`IAS`, `FCR 14F`, `FCR 16F`, `Deploy`, `FHR`, `FBR`) with `"已达最高档"`
 *      * Route weapon / shield / dual-wield / `replace_action_form` legality pre-check
 *  - Page 16 (`buildPage16MasteryCodexReadModelV3` & `searchPage16MasteryCodexV3`):
 *      * `8×8` ordered dual-class matrix (`8` disabled diagonals + `56` ordered pairs, `A+B !== B+A`)
 *      * `16`-route (`64` skills) & `32`-mutex-node handbook, `16` non-recursive secondary transmutations,
 *        and `6` speed breakpoint reference tables
 *      * Safe null-character mode: when no character is bound, NEVER fabricates a fake Lv.85 fallback;
 *        returns pure formula templates & full reference tables
 *      * Deterministic search ranking: `精确ID → 名称 → 标签，同级按ID` (`compareCodePointsV3`)
 */

import {
  ActionSpeedDriverV3,
  ARC_SPELL_BASE_FRAMES_V3,
  BreakpointInspectionV3,
  calcFbrFramesV3,
  calcFhrFramesV3,
  FBR_BASE_FRAMES_V3,
  FCR_TABLE_ARC_16F_V3,
  FCR_TABLE_NORMAL_14F_V3,
  FHR_BASE_FRAMES_V3,
  FHR_FBR_TABLE_V3,
  IAS_TABLE_STANDARD_V3,
  inspectSpeedBreakpointV3,
  MIN_ACTION_FRAMES_V3,
  NORMAL_SPELL_BASE_FRAMES_V3,
  SpeedBreakpointTableV3,
  TRAP_DEPLOY_BASE_FRAMES_V3,
  UNARMED_BASE_FRAMES_V3,
} from './breakpoints';
import {
  computeWeaponHandVectorWV3,
  ConversionSourceEntryV3,
  convertDamageVector6V3,
  sumVec6,
  zeroVec6,
} from './combatMath';
import {
  compileCharacterSnapshotV3,
  CompiledCharacterSheetV3,
} from './compiler';
import { compareCodePointsV3 } from './cryptoSha256';
import { DefinitionRegistryV3 } from './definitions';
import {
  ALL_ROUTE_KEYS_V3,
  getRouteKitV3,
  MASTERY_IDENTITY_CATALOG_V3,
  MASTERY_ORDER_V3,
  RouteEquipmentValidationResultV3,
  RouteKeyV3,
  RouteKitBlueprintV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import {
  ALL_56_ORDERED_PAIR_KEYS_V3,
  getOrderedPairKeystoneV3,
  getPrimaryCountingRuleForRouteV3,
  OrderedPairKeyV3,
  PAIR_KEYSTONE_TABLE_V3,
  PairCode56V3,
  resolveActiveKeystonesForHeroV3,
  resolvePairKeystoneElementV3,
} from './pairKeystones';
import {
  calcLevelPointBudgetV3,
  calcSkillGrowthFactorGV3,
  PRIMARY_SLOT_HARD_CAPS_V3,
  PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3,
  SECONDARY_TRANSMUTATION_TABLE_V3,
} from './pointsAndPools';
import {
  CharacterSlotV3,
  DomainSnapshotV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  ElementV3,
  EquipSlotV3,
  MasteryIdV3,
  MutexNodeChoiceV3,
  RouteBranchV3,
  RoutePolarityV3,
  SkillSlotKeyV3,
  Vec6,
} from './types';

export interface ReadModelEnvelopeV3 {
  revision: string;
  loading: false;
  reason: string | null;
  sourceIds: string[];
}

// ==================== Page 13 (`13 角色栏`) Pure Read-Model ====================

export interface SkillSlotMarginalPreviewV3 {
  pointsAdded: number;
  canAllocate: boolean;
  blockedReason: string | null;
  nextHardPoints: number;
  nextEffectiveSlvl: number;
  nextGrowthG: number;
  deltaGrowthG: number;
  newlyUnlockedCapabilities: string[];
}

export interface Page13PrimarySlotPreviewV3 {
  slot: SkillSlotKeyV3;
  skillId: string;
  displayName: string;
  summaryDesc: string;
  conditionSummary: string;
  unlocked: boolean;
  unlockHardThreshold: number;
  hardPoints: number;
  hardCap: number;
  freeRank: 0 | 1;
  softPointsApplied: number;
  softPointsOverflow: number;
  effectiveSlvl: number;
  growthG: number;
  next1PointPreview: SkillSlotMarginalPreviewV3;
  next5PointsPreview: SkillSlotMarginalPreviewV3;
}

export interface Page13ThresholdItemV3 {
  gateId: string;
  pool: 'primary_hard' | 'secondary_hard';
  requiredHardPoints: number;
  currentHardPoints: number;
  reached: boolean;
  deficitHardPoints: number;
  softPointsCountTowardGate: false;
  label: string;
}

export interface Page13ConversionPreviewV3 {
  sampleRawDamageVec6: Vec6;
  convertedDamageVec6: Vec6;
  convertedShareByElemPctPts: Record<ElementV3, number>;
  gearConversionSources: ConversionSourceEntryV3[];
  subMasteryConversionAlphaPctPts: number;
  subMasteryTargetElement: ElementV3 | null;
  targetElement: ElementV3 | null;
  targetElementSharePctPts: number | null;
  /** Exact conversion percentage-point deficit to reach 100% in `targetElement` (e.g. `40` for `X01: 13全转目标缺40`) */
  gapToFull100PctPts: number | null;
  overflowBySource: Partial<Record<ElementV3, number>>;
  warnings: string[];
}

export interface Page13SpeedSlotPreviewV3 {
  key: string;
  label: string;
  driver: ActionSpeedDriverV3 | 'fhr' | 'fbr';
  baseFrames: number;
  currentSpeedPctPts: number;
  flatFrameDelta: number;
  currentFrames: number;
  nextBreakpointPctPts: number | null;
  deltaToNextPctPts: number | null;
  nextFrames: number | null;
  atHighestTier: boolean;
  statusText: string;
}

export interface Page13DraftComparisonV3 {
  hasDraft: boolean;
  routeChanged: boolean;
  mutexResetByRouteSwitch: boolean;
  lostCapabilities: string[];
  gainedCapabilities: string[];
  equipmentBecameIllegal: boolean;
  draftEquipmentViolations: string[];
  fourDimensionComparison: {
    clearPowerScoreDelta: number;
    bossSingleTargetScoreDelta: number;
    survivalMaxLifeDelta: number;
    survivalWardCapDelta: number;
    resourceMaxManaDelta: number;
  };
}

export interface Page13CharacterMasteryReadModelV3 {
  envelope: ReadModelEnvelopeV3;
  slotId: string;
  level: number;
  compiledDigestSha256: string;
  quarantined: boolean;
  quarantineReasons: string[];
  pointBudget: {
    totalSkillPointsMax: number;
    primaryPoolMax: number;
    primaryHardSpent: number;
    primaryHardRemaining: number;
    secondaryPoolMax: number;
    secondaryHardSpent: number;
    secondaryHardRemaining: number;
    attributePointsMax: number;
    attributePointsSpent: number;
    attributePointsRemaining: number;
  };
  routeIdentity: {
    primaryMastery: MasteryIdV3;
    primaryMasteryName: string;
    routeBranch: RouteBranchV3;
    routeKey: RouteKeyV3;
    shorthand: string;
    routeTitle: string;
    loopSummary: string;
    polarity: RoutePolarityV3;
  };
  primarySlots: Record<SkillSlotKeyV3, Page13PrimarySlotPreviewV3>;
  mutexNodePreview: {
    unlockedByHardPoints: boolean;
    requiredPrimaryHardPoints: 10;
    activeChoice: MutexNodeChoiceV3;
    leftNode: {
      nodeId: string;
      displayName: string;
      benefitSummary: string;
      costSummary: string;
    };
    rightNode: {
      nodeId: string;
      displayName: string;
      benefitSummary: string;
      costSummary: string;
    };
  };
  secondaryPoolPreview: {
    secondaryMastery: MasteryIdV3 | null;
    secondaryMasteryName: string | null;
    secRouteBranch: RouteBranchV3;
    r: number;
    t: number;
    k: number;
    totalHardH: number;
    secondaryElement: ElementV3 | null;
    conversionAlphaPctPts: number;
    resonanceBaseElemIncPctPts: number;
    resonanceNativeMatchExtraPctPts: number;
    resonanceNonNativeAilmentBonusPctPts: number;
    transmutation: {
      active: boolean;
      inputStatKey: string | null;
      factor: number;
      capBeforeScale: number;
      outputKey: string | null;
      outputValue: number;
      nonRecursiveNote: string;
    };
    keystone: {
      pairKey: OrderedPairKeyV3 | null;
      pairCode: PairCode56V3 | null;
      dualClassTitle: string | null;
      name: string | null;
      mechanismSubtitle: string | null;
      v3Desc: string | null;
      unlocked: boolean;
      lockedReason: string | null;
      countingRuleLabel: string;
      scaleCoeffX: number;
      baseAmountX: number;
      effectiveElement: ElementV3 | null;
      extraKeystoneCount: number;
      duplicateWarnings: string[];
      overCapRejectedExtraIds: string[];
    };
  };
  adjacentThresholds: Page13ThresholdItemV3[];
  conversionPreview: Page13ConversionPreviewV3;
  speedPreviews: Page13SpeedSlotPreviewV3[];
  equipmentLegality: RouteEquipmentValidationResultV3;
  draftComparison: Page13DraftComparisonV3 | null;
}

export interface Page13DraftPatchV3 {
  primaryMastery?: MasteryIdV3;
  secondaryMastery?: MasteryIdV3 | null;
  routeBranch?: RouteBranchV3;
  secRouteBranch?: RouteBranchV3;
  mutexNode?: MutexNodeChoiceV3;
  routePolarity?: RoutePolarityV3;
  priHardRanks?: Record<SkillSlotKeyV3, number>;
  secHardRanks?: { r: number; t: number; k: number };
  equippedUids?: Partial<Record<EquipSlotV3, string>>;
}

function extractGearConversionEntriesV3(compiled: CompiledCharacterSheetV3): ConversionSourceEntryV3[] {
  const out: ConversionSourceEntryV3[] = [];
  for (const eff of compiled.effects) {
    if (eff.op === 'convert' && eff.fromElement && eff.toElement && eff.normalizedValue > 0) {
      out.push({
        effectId: eff.id,
        sourceId: eff.sourceId,
        from: eff.fromElement,
        to: eff.toElement,
        ratio: eff.normalizedValue,
      });
    }
  }
  return out;
}

function inspectRecoveryTableBreakpoint(
  kind: 'fhr' | 'fbr',
  baseFrames: number,
  speedPctPts: number
): Page13SpeedSlotPreviewV3 {
  const curFrames = kind === 'fhr' ? calcFhrFramesV3(speedPctPts) : calcFbrFramesV3(speedPctPts);
  let nextBp: number | null = null;
  let nextF: number | null = null;
  for (const [th] of FHR_FBR_TABLE_V3) {
    if (th > speedPctPts + 1e-12) {
      const candF = kind === 'fhr' ? calcFhrFramesV3(th) : calcFbrFramesV3(th);
      if (candF < curFrames) {
        nextBp = th;
        nextF = candF;
        break;
      }
    }
  }
  const atHighest = nextBp === null;
  const delta = nextBp !== null ? Math.max(0, nextBp - speedPctPts) : null;
  return {
    key: kind,
    label: kind === 'fhr' ? '受击硬直恢复 (FHR)' : '盾牌格挡恢复 (FBR)',
    driver: kind,
    baseFrames,
    currentSpeedPctPts: speedPctPts,
    flatFrameDelta: 0,
    currentFrames: curFrames,
    nextBreakpointPctPts: nextBp,
    deltaToNextPctPts: delta,
    nextFrames: nextF,
    atHighestTier: atHighest,
    statusText: atHighest
      ? '已达最高档'
      : `距下一档 (${nextF}F) 差 +${Number(delta!.toFixed(2))}%`,
  };
}

function formatActionSpeedSlotPreview(
  key: string,
  label: string,
  bp: BreakpointInspectionV3
): Page13SpeedSlotPreviewV3 {
  const atHighest = bp.nextBreakpointPctPts === null;
  return {
    key,
    label,
    driver: bp.driver,
    baseFrames: bp.baseFrames,
    currentSpeedPctPts: bp.speedPctPts,
    flatFrameDelta: bp.flatFrameDelta,
    currentFrames: bp.currentFrames,
    nextBreakpointPctPts: bp.nextBreakpointPctPts,
    deltaToNextPctPts: bp.deltaToNextPctPts,
    nextFrames: bp.nextFrames,
    atHighestTier: atHighest,
    statusText: atHighest
      ? '已达最高档'
      : `距下一档 (${bp.nextFrames}F) 差 +${Number(bp.deltaToNextPctPts!.toFixed(2))}%`,
  };
}

function estimateSimplePowerScores(c: CompiledCharacterSheetV3): {
  clearScore: number;
  bossScore: number;
} {
  const kit = getRouteKitV3(c.primaryMastery, c.routeBranch);
  const wVec = computeWeaponHandVectorWV3(c.mainHandWeapon);
  const wSum = sumVec6(wVec);
  const pSkill = kit.skills.P;
  const qSkill = kit.skills.Q;
  const pBase =
    pSkill.baseSourceKind === 'weapon' ? Math.max(10, wSum) * pSkill.routeCoeff : c.spellScaleS * pSkill.routeCoeff;
  const qBase =
    qSkill.baseSourceKind === 'weapon' ? Math.max(10, wSum) * qSkill.routeCoeff : c.spellScaleS * qSkill.routeCoeff;
  const pG = c.primaryTree.slots.P.unlocked ? c.primaryTree.slots.P.growthG : 0;
  const qG = c.primaryTree.slots.Q.unlocked ? c.primaryTree.slots.Q.growthG : 0;
  const aoeMult =
    qSkill.tagProfile.forms.includes('aoe') ||
    qSkill.tagProfile.forms.includes('chain') ||
    qSkill.tagProfile.forms.includes('split') ||
    pSkill.tagProfile.forms.includes('field')
      ? 1.35
      : 1.0;
  const ksBonus = c.secondaryPool.keystoneUnlocked ? c.secondaryPool.keystoneSpellScaleX * c.spellScaleS * 0.35 : 0;
  return {
    clearScore: (pBase * pG + qBase * qG * aoeMult) + ksBonus,
    bossScore: (pBase * pG * 1.1 + qBase * qG) + ksBonus,
  };
}

/**
 * Pure read-only Page 13 (`13 角色栏`) projection (`UI.md` & `13_CHARACTER_REFACTOR.md`).
 * Never mutates `snapshot`, `slot`, or `registry`.
 */
export function buildPage13CharacterMasteryPreviewV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  extraGrantedKeystonePairs?: readonly OrderedPairKeyV3[];
  conversionTargetElement?: ElementV3 | null;
  sampleRawDamageVec6?: Vec6;
  draftPatch?: Page13DraftPatchV3 | null;
}): Page13CharacterMasteryReadModelV3 {
  const { snapshot, slotId, registry } = params;
  const slot = snapshot.slots[slotId];
  if (!slot) {
    throw new Error(`[V3 Page13ReadModel] Unknown character slot "${slotId}"`);
  }

  const compiled = compileCharacterSnapshotV3(snapshot, slotId, registry);
  const budget = calcLevelPointBudgetV3(slot.level);
  const kit = getRouteKitV3(compiled.primaryMastery, compiled.routeBranch);
  const masteryIdentity = MASTERY_IDENTITY_CATALOG_V3[compiled.primaryMastery];
  const secIdentity = compiled.secondaryMastery
    ? MASTERY_IDENTITY_CATALOG_V3[compiled.secondaryMastery]
    : null;

  const attrSpent =
    slot.allocatedAttrs.str +
    slot.allocatedAttrs.dex +
    slot.allocatedAttrs.vit +
    slot.allocatedAttrs.ene;
  const priHardSpent = compiled.primaryTree.totalHardPoints;
  const priHardRem = Math.max(0, budget.primaryPoolMax - priHardSpent);
  const secHardSpent = compiled.secondaryPool.totalHardH;
  const secHardRem = Math.max(0, budget.secondaryPoolMax - secHardSpent);

  // Build `+1` and `+5` marginal hard-point previews for P, Q, T, U
  const buildMarginal = (sk: SkillSlotKeyV3, askDelta: number): SkillSlotMarginalPreviewV3 => {
    const curSlot = compiled.primaryTree.slots[sk];
    const cap = PRIMARY_SLOT_HARD_CAPS_V3[sk];
    const unlockReq = PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3[sk];

    if (priHardSpent < unlockReq) {
      return {
        pointsAdded: 0,
        canAllocate: false,
        blockedReason: `需主池累计硬点 ≥ ${unlockReq}（当前 ${priHardSpent}；软点不计入解锁）`,
        nextHardPoints: curSlot.hardPoints,
        nextEffectiveSlvl: curSlot.effectiveSlvl,
        nextGrowthG: curSlot.growthG,
        deltaGrowthG: 0,
        newlyUnlockedCapabilities: [],
      };
    }
    if (curSlot.hardPoints >= cap) {
      return {
        pointsAdded: 0,
        canAllocate: false,
        blockedReason: `已达 ${sk} 槽硬点上限 (${cap})`,
        nextHardPoints: curSlot.hardPoints,
        nextEffectiveSlvl: curSlot.effectiveSlvl,
        nextGrowthG: curSlot.growthG,
        deltaGrowthG: 0,
        newlyUnlockedCapabilities: [],
      };
    }
    if (priHardRem <= 0) {
      return {
        pointsAdded: 0,
        canAllocate: false,
        blockedReason: `当前等级主专精硬点池已用尽 (${priHardSpent}/${budget.primaryPoolMax})`,
        nextHardPoints: curSlot.hardPoints,
        nextEffectiveSlvl: curSlot.effectiveSlvl,
        nextGrowthG: curSlot.growthG,
        deltaGrowthG: 0,
        newlyUnlockedCapabilities: [],
      };
    }

    const add = Math.min(askDelta, cap - curSlot.hardPoints, priHardRem);
    const nextHard = curSlot.hardPoints + add;
    const nextTotalPriHard = priHardSpent + add;
    const totalSoft = curSlot.softPointsApplied + curSlot.softPointsOverflow;
    const nextEffSlvl = Math.min(30, 1 + nextHard + totalSoft);
    const nextG = calcSkillGrowthFactorGV3(nextEffSlvl);

    const unlockedCaps: string[] = [];
    if (priHardSpent < 2 && nextTotalPriHard >= 2) unlockedCaps.push('解锁 Q 释放槽（赠送1级）');
    if (priHardSpent < 4 && nextTotalPriHard >= 4) unlockedCaps.push('解锁 T 战术槽（赠送1级）');
    if (priHardSpent < 6 && nextTotalPriHard >= 6) unlockedCaps.push('解锁 U 维持槽（赠送1级）');
    if (priHardSpent < 10 && nextTotalPriHard >= 10) {
      unlockedCaps.push('解锁 L/R 二元互斥机制节点 & 满足双职基石主硬点门槛(≥10)');
    }
    if (priHardSpent < 30 && nextTotalPriHard >= 30) unlockedCaps.push('解锁主专精觉醒（T战术冷却 −10F）');
    if ((sk === 'P' || sk === 'Q') && Math.floor(nextHard / 5) > Math.floor(curSlot.hardPoints / 5)) {
      const targetOther = sk === 'P' ? 'Q' : 'P';
      unlockedCaps.push(`硬点协同：赋予 ${targetOther} 槽 +4% 普通增伤`);
    }

    return {
      pointsAdded: add,
      canAllocate: true,
      blockedReason: null,
      nextHardPoints: nextHard,
      nextEffectiveSlvl: nextEffSlvl,
      nextGrowthG: nextG,
      deltaGrowthG: nextG - curSlot.growthG,
      newlyUnlockedCapabilities: unlockedCaps,
    };
  };

  const primarySlots = {} as Record<SkillSlotKeyV3, Page13PrimarySlotPreviewV3>;
  for (const sk of ['P', 'Q', 'T', 'U'] as const) {
    const skDef = kit.skills[sk];
    const resolved = compiled.primaryTree.slots[sk];
    primarySlots[sk] = {
      slot: sk,
      skillId: skDef.skillId,
      displayName: skDef.displayName,
      summaryDesc: skDef.summaryDesc,
      conditionSummary: skDef.conditionSummary,
      unlocked: resolved.unlocked,
      unlockHardThreshold: PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3[sk],
      hardPoints: resolved.hardPoints,
      hardCap: PRIMARY_SLOT_HARD_CAPS_V3[sk],
      freeRank: resolved.freeRank,
      softPointsApplied: resolved.softPointsApplied,
      softPointsOverflow: resolved.softPointsOverflow,
      effectiveSlvl: resolved.effectiveSlvl,
      growthG: resolved.growthG,
      next1PointPreview: buildMarginal(sk, 1),
      next5PointsPreview: buildMarginal(sk, 5),
    };
  }

  // Adjacent hard-point thresholds (`软点只抬有效等级，不开锁或节点`)
  const adjacentThresholds: Page13ThresholdItemV3[] = [
    {
      gateId: 'pri_unlock_Q',
      pool: 'primary_hard',
      requiredHardPoints: 2,
      currentHardPoints: priHardSpent,
      reached: priHardSpent >= 2,
      deficitHardPoints: Math.max(0, 2 - priHardSpent),
      softPointsCountTowardGate: false,
      label: '主硬点 ≥ 2：解锁 Q 释放技能',
    },
    {
      gateId: 'pri_unlock_T',
      pool: 'primary_hard',
      requiredHardPoints: 4,
      currentHardPoints: priHardSpent,
      reached: priHardSpent >= 4,
      deficitHardPoints: Math.max(0, 4 - priHardSpent),
      softPointsCountTowardGate: false,
      label: '主硬点 ≥ 4：解锁 T 战术技能',
    },
    {
      gateId: 'pri_unlock_U',
      pool: 'primary_hard',
      requiredHardPoints: 6,
      currentHardPoints: priHardSpent,
      reached: priHardSpent >= 6,
      deficitHardPoints: Math.max(0, 6 - priHardSpent),
      softPointsCountTowardGate: false,
      label: '主硬点 ≥ 6：解锁 U 维持技能',
    },
    {
      gateId: 'pri_unlock_mutex_and_ks_gate',
      pool: 'primary_hard',
      requiredHardPoints: 10,
      currentHardPoints: priHardSpent,
      reached: priHardSpent >= 10,
      deficitHardPoints: Math.max(0, 10 - priHardSpent),
      softPointsCountTowardGate: false,
      label: '主硬点 ≥ 10：解锁 L/R 互斥机制节点及双职基石主池条件',
    },
    {
      gateId: 'pri_unlock_awakening_30',
      pool: 'primary_hard',
      requiredHardPoints: 30,
      currentHardPoints: priHardSpent,
      reached: priHardSpent >= 30,
      deficitHardPoints: Math.max(0, 30 - priHardSpent),
      softPointsCountTowardGate: false,
      label: '主硬点 ≥ 30：主专精觉醒（T 战术冷却 −10F）',
    },
    {
      gateId: 'sec_unlock_conversion_and_ks_h6',
      pool: 'secondary_hard',
      requiredHardPoints: 6,
      currentHardPoints: secHardSpent,
      reached: secHardSpent >= 6,
      deficitHardPoints: Math.max(0, 6 - secHardSpent),
      softPointsCountTowardGate: false,
      label: '副硬点 h ≥ 6：启动副专精 25%–30% 余量转伤并满足双职基石副池条件（另需 k ≥ 1）',
    },
  ];

  // Secondary transmutation & pair keystone details
  const secSpec = compiled.secondaryMastery
    ? SECONDARY_TRANSMUTATION_TABLE_V3[`${compiled.secondaryMastery}:${compiled.secRouteBranch}`]
    : null;
  const pairBp =
    compiled.secondaryMastery && compiled.secondaryMastery !== compiled.primaryMastery
      ? getOrderedPairKeystoneV3(compiled.primaryMastery, compiled.secondaryMastery)
      : null;
  const ksResolved = resolveActiveKeystonesForHeroV3(
    compiled,
    params.extraGrantedKeystonePairs ?? []
  );
  const countingRule = getPrimaryCountingRuleForRouteV3(
    compiled.primaryMastery,
    compiled.routeBranch
  );

  let ksLockedReason: string | null = null;
  if (!compiled.secondaryMastery) {
    ksLockedReason = slot.level < 10 ? '10级后可选择副专精' : '尚未选择副专精';
  } else if (compiled.secondaryMastery === compiled.primaryMastery) {
    ksLockedReason = '主副专精不可相同';
  } else if (!compiled.secondaryPool.keystoneUnlocked) {
    const missingParts: string[] = [];
    if (priHardSpent < 10) missingParts.push(`主硬点 ${priHardSpent}/10`);
    if (secHardSpent < 6) missingParts.push(`副硬点 h=${secHardSpent}/6`);
    if (compiled.secondaryPool.k < 1) missingParts.push(`契印 k=${compiled.secondaryPool.k}/1`);
    ksLockedReason = `未满足基石硬点条件：${missingParts.join('，')}`;
  }

  const innateKs = ksResolved.activeKeystones.find(k => k.source === 'innate_dual_class') ?? null;

  // 6-Row Conversion & Target Element Gap (`X01: 13全转目标缺40`)
  const defaultSampleRaw: Vec6 = (() => {
    if (params.sampleRawDamageVec6) return params.sampleRawDamageVec6;
    if (kit.skills.P.baseSourceKind === 'weapon' && compiled.mainHandWeapon.weaponUid) {
      const wv = computeWeaponHandVectorWV3(compiled.mainHandWeapon);
      if (sumVec6(wv) > 0) return wv;
    }
    const v = zeroVec6();
    const el = kit.skills.P.tagProfile.nativeElements[0] ?? 'phys';
    v[ELEMENT_INDEX_V3[el]] = 100;
    return v;
  })();

  const gearConvEntries = extractGearConversionEntriesV3(compiled);
  const convRes = convertDamageVector6V3(defaultSampleRaw, gearConvEntries, {
    enabledForActor: true,
    authorized: compiled.secondaryPool.secondaryElement !== null,
    targetElement: compiled.secondaryPool.secondaryElement,
    secondaryHardPoints: compiled.secondaryPool.totalHardH,
  });

  const totalConvertedSum = sumVec6(convRes.converted);
  const shareByElem = {} as Record<ElementV3, number>;
  for (const el of ELEMENT_ORDER_V3) {
    const idx = ELEMENT_INDEX_V3[el];
    shareByElem[el] =
      totalConvertedSum > 0 ? (convRes.converted[idx] / totalConvertedSum) * 100 : 0;
  }
  const targetElem = params.conversionTargetElement ?? null;
  const targetShare = targetElem ? shareByElem[targetElem] : null;
  const gapToFull100 =
    targetShare !== null ? Math.max(0, Number((100 - targetShare).toFixed(8))) : null;

  // Action speed & recovery breakpoint previews
  const speedPreviews: Page13SpeedSlotPreviewV3[] = [];
  for (const sk of ['P', 'Q', 'T', 'U'] as const) {
    const skDef = kit.skills[sk];
    const driver = skDef.speedDriver;
    const speedStat =
      driver === 'ias'
        ? compiled.speedsPctPts.ias
        : driver === 'deploy'
          ? compiled.speedsPctPts.deploy
          : compiled.speedsPctPts.fcr;
    const baseF = driver === 'ias' ? compiled.mainHandWeapon.baseFrames : undefined;
    let nodeFlatDelta = 0;
    if (kit.routeKey === 'storm_sorcery.A' && compiled.primaryTree.activeMutexNode === 'L' && (sk === 'P' || sk === 'Q')) {
      nodeFlatDelta -= 2;
    } else if (kit.routeKey === 'horadric_arcanist.A' && compiled.primaryTree.activeMutexNode === 'R' && sk === 'P') {
      nodeFlatDelta -= 2;
    } else if (kit.routeKey === 'shadow_assassin.A' && compiled.primaryTree.activeMutexNode === 'R' && sk === 'P') {
      nodeFlatDelta += 3;
    } else if (kit.routeKey === 'valkyrie_ranger.A' && compiled.primaryTree.activeMutexNode === 'R' && sk === 'Q') {
      nodeFlatDelta += 3;
    } else if (kit.routeKey === 'primal_druid.B' && compiled.primaryTree.activeMutexNode === 'R' && (sk === 'P' || sk === 'Q')) {
      nodeFlatDelta += 3;
    }
    const bp = inspectSpeedBreakpointV3(driver, speedStat, baseF, nodeFlatDelta);
    speedPreviews.push(formatActionSpeedSlotPreview(`slot_${sk}`, `${sk} · ${skDef.displayName}`, bp));
  }
  speedPreviews.push(
    inspectRecoveryTableBreakpoint('fhr', FHR_BASE_FRAMES_V3, compiled.speedsPctPts.fhr),
    inspectRecoveryTableBreakpoint('fbr', FBR_BASE_FRAMES_V3, compiled.speedsPctPts.fbr)
  );

  // Route equipment legality check
  const equipmentLegality = validateRouteEquipmentLegalityV3({
    primaryMastery: compiled.primaryMastery,
    routeBranch: compiled.routeBranch,
    mutexNode: compiled.primaryTree.activeMutexNode,
    equippedUids: slot.equippedUids,
    ledger: snapshot.ledger,
    registry,
  });

  // Optional non-mutating Draft comparison (`对比显示清场/首领/生存/资源和失效技能`)
  let draftComparison: Page13DraftComparisonV3 | null = null;
  if (params.draftPatch) {
    const dp = params.draftPatch;
    const nextPri = dp.primaryMastery ?? slot.primaryMastery;
    const nextBranch = dp.routeBranch ?? slot.routeBranch;
    const routeChanged = nextPri !== slot.primaryMastery || nextBranch !== slot.routeBranch;
    const mutexResetByRouteSwitch =
      routeChanged && dp.mutexNode === undefined && slot.mutexNode !== 'none';
    const nextMutex: MutexNodeChoiceV3 =
      dp.mutexNode !== undefined ? dp.mutexNode : routeChanged ? 'none' : slot.mutexNode;

    const clonedSlot: CharacterSlotV3 = {
      ...slot,
      primaryMastery: nextPri,
      secondaryMastery:
        dp.secondaryMastery !== undefined ? dp.secondaryMastery : slot.secondaryMastery,
      routeBranch: nextBranch,
      secRouteBranch: dp.secRouteBranch ?? slot.secRouteBranch,
      mutexNode: nextMutex,
      routePolarity: dp.routePolarity ?? slot.routePolarity,
      priHardRanks: dp.priHardRanks ? { ...dp.priHardRanks } : { ...slot.priHardRanks },
      secHardRanks: dp.secHardRanks ? { ...dp.secHardRanks } : { ...slot.secHardRanks },
      equippedUids: dp.equippedUids ? { ...dp.equippedUids } : { ...slot.equippedUids },
    };
    const draftSnap: DomainSnapshotV3 = {
      ...snapshot,
      slots: {
        ...snapshot.slots,
        [slotId]: clonedSlot,
      },
    };
    const draftCompiled = compileCharacterSnapshotV3(draftSnap, slotId, registry);
    const draftLegality = validateRouteEquipmentLegalityV3({
      primaryMastery: draftCompiled.primaryMastery,
      routeBranch: draftCompiled.routeBranch,
      mutexNode: draftCompiled.primaryTree.activeMutexNode,
      equippedUids: clonedSlot.equippedUids,
      ledger: snapshot.ledger,
      registry,
    });

    const lostCapabilities: string[] = [];
    const gainedCapabilities: string[] = [];
    for (const sk of ['P', 'Q', 'T', 'U'] as const) {
      const wasU = compiled.primaryTree.slots[sk].unlocked;
      const nowU = draftCompiled.primaryTree.slots[sk].unlocked;
      if (wasU && !nowU) lostCapabilities.push(`失去 ${sk} 技能槽解锁 (${kit.skills[sk].displayName})`);
      else if (!wasU && nowU) {
        const nextKit = getRouteKitV3(draftCompiled.primaryMastery, draftCompiled.routeBranch);
        gainedCapabilities.push(`新解锁 ${sk} 技能槽 (${nextKit.skills[sk].displayName})`);
      }
    }
    if (compiled.primaryTree.activeMutexNode !== 'none' && draftCompiled.primaryTree.activeMutexNode === 'none') {
      const oldNode = kit.mutexNodes[compiled.primaryTree.activeMutexNode];
      lostCapabilities.push(`清除旧路线互斥节点：${oldNode.displayName}`);
    }
    if (compiled.secondaryPool.keystoneUnlocked && !draftCompiled.secondaryPool.keystoneUnlocked) {
      lostCapabilities.push(`失去有序双职基石：${pairBp?.name ?? ''}`);
    } else if (!compiled.secondaryPool.keystoneUnlocked && draftCompiled.secondaryPool.keystoneUnlocked) {
      const newBp =
        draftCompiled.secondaryMastery &&
        draftCompiled.secondaryMastery !== draftCompiled.primaryMastery
          ? getOrderedPairKeystoneV3(draftCompiled.primaryMastery, draftCompiled.secondaryMastery)
          : null;
      gainedCapabilities.push(`激活有序双职基石：${newBp?.name ?? ''}`);
    }
    if (equipmentLegality.valid && !draftLegality.valid) {
      for (const v of draftLegality.violations) {
        lostCapabilities.push(`当前装备在目标路线失效：${v.code}`);
      }
    }

    const curScores = estimateSimplePowerScores(compiled);
    const draftScores = estimateSimplePowerScores(draftCompiled);

    draftComparison = {
      hasDraft: true,
      routeChanged,
      mutexResetByRouteSwitch,
      lostCapabilities,
      gainedCapabilities,
      equipmentBecameIllegal: !draftLegality.valid,
      draftEquipmentViolations: draftLegality.violations.map(v => v.code),
      fourDimensionComparison: {
        clearPowerScoreDelta: Number((draftScores.clearScore - curScores.clearScore).toFixed(4)),
        bossSingleTargetScoreDelta: Number((draftScores.bossScore - curScores.bossScore).toFixed(4)),
        survivalMaxLifeDelta: Number((draftCompiled.maxLife - compiled.maxLife).toFixed(4)),
        survivalWardCapDelta: Number(
          (draftCompiled.playerCaps.wardCap - compiled.playerCaps.wardCap).toFixed(4)
        ),
        resourceMaxManaDelta: Number((draftCompiled.maxMana - compiled.maxMana).toFixed(4)),
      },
    };
  }

  return {
    envelope: {
      revision: `${snapshot.rev}@${registry.contentRev}`,
      loading: false,
      reason: compiled.quarantined ? compiled.quarantineReasons.join('; ') : null,
      sourceIds: compiled.sources.map(s => s.sourceUidOrId),
    },
    slotId,
    level: slot.level,
    compiledDigestSha256: compiled.compiledDigestSha256,
    quarantined: compiled.quarantined,
    quarantineReasons: [...compiled.quarantineReasons],
    pointBudget: {
      totalSkillPointsMax: budget.totalSkillPoints,
      primaryPoolMax: budget.primaryPoolMax,
      primaryHardSpent: priHardSpent,
      primaryHardRemaining: priHardRem,
      secondaryPoolMax: budget.secondaryPoolMax,
      secondaryHardSpent: secHardSpent,
      secondaryHardRemaining: secHardRem,
      attributePointsMax: budget.attributePointsMax,
      attributePointsSpent: attrSpent,
      attributePointsRemaining: Math.max(0, budget.attributePointsMax - attrSpent),
    },
    routeIdentity: {
      primaryMastery: compiled.primaryMastery,
      primaryMasteryName: masteryIdentity.name,
      routeBranch: compiled.routeBranch,
      routeKey: kit.routeKey,
      shorthand: kit.shorthand,
      routeTitle: kit.routeTitle,
      loopSummary: kit.loopSummary,
      polarity: compiled.routePolarity,
    },
    primarySlots,
    mutexNodePreview: {
      unlockedByHardPoints: compiled.primaryTree.mutexNodeUnlocked,
      requiredPrimaryHardPoints: 10,
      activeChoice: compiled.primaryTree.activeMutexNode,
      leftNode: {
        nodeId: kit.mutexNodes.L.nodeId,
        displayName: kit.mutexNodes.L.displayName,
        benefitSummary: kit.mutexNodes.L.benefitDesc,
        costSummary: kit.mutexNodes.L.costOrPenaltyDesc,
      },
      rightNode: {
        nodeId: kit.mutexNodes.R.nodeId,
        displayName: kit.mutexNodes.R.displayName,
        benefitSummary: kit.mutexNodes.R.benefitDesc,
        costSummary: kit.mutexNodes.R.costOrPenaltyDesc,
      },
    },
    secondaryPoolPreview: {
      secondaryMastery: compiled.secondaryMastery,
      secondaryMasteryName: secIdentity?.name ?? null,
      secRouteBranch: compiled.secRouteBranch,
      r: compiled.secondaryPool.r,
      t: compiled.secondaryPool.t,
      k: compiled.secondaryPool.k,
      totalHardH: compiled.secondaryPool.totalHardH,
      secondaryElement: compiled.secondaryPool.secondaryElement,
      conversionAlphaPctPts: compiled.secondaryPool.conversionAlpha * 100,
      resonanceBaseElemIncPctPts: compiled.secondaryPool.resonanceBaseElemIncRatio * 100,
      resonanceNativeMatchExtraPctPts: compiled.secondaryPool.resonanceMatchingNativeExtraIncRatio * 100,
      resonanceNonNativeAilmentBonusPctPts: compiled.secondaryPool.resonanceNonNativeAilmentBonusPctPts,
      transmutation: {
        active: Boolean(secSpec && compiled.secondaryPool.t > 0),
        inputStatKey: secSpec?.inputStatKey ?? null,
        factor: secSpec?.factor ?? 0,
        capBeforeScale: secSpec?.capBeforeScale ?? 0,
        outputKey: compiled.secondaryPool.transmutationOutputKey,
        outputValue: compiled.secondaryPool.transmutationValue,
        nonRecursiveNote: '只读原始常驻非临时属性，先封顶再乘 t/10，不读其他转译产物（禁递归）',
      },
      keystone: {
        pairKey: pairBp?.pairKey ?? null,
        pairCode: pairBp?.pairCode ?? null,
        dualClassTitle: pairBp?.dualClassTitle ?? null,
        name: pairBp?.name ?? null,
        mechanismSubtitle: pairBp?.mechanismSubtitle ?? null,
        v3Desc: pairBp?.v3Desc ?? null,
        unlocked: compiled.secondaryPool.keystoneUnlocked,
        lockedReason: ksLockedReason,
        countingRuleLabel: countingRule.label,
        scaleCoeffX: innateKs?.scaleCoeffX ?? 0,
        baseAmountX: innateKs?.baseAmountX ?? 0,
        effectiveElement:
          innateKs?.effectiveElement ??
          (pairBp ? resolvePairKeystoneElementV3(pairBp, compiled.secRouteBranch) : null),
        extraKeystoneCount: ksResolved.activeKeystones.filter(x => x.source === 'extra_jewel').length,
        duplicateWarnings: ksResolved.duplicateWarnings,
        overCapRejectedExtraIds: ksResolved.overCapRejectedExtraIds,
      },
    },
    adjacentThresholds,
    conversionPreview: {
      sampleRawDamageVec6: defaultSampleRaw,
      convertedDamageVec6: convRes.converted,
      convertedShareByElemPctPts: shareByElem,
      gearConversionSources: gearConvEntries,
      subMasteryConversionAlphaPctPts: convRes.subConversionAlpha * 100,
      subMasteryTargetElement: compiled.secondaryPool.secondaryElement,
      targetElement: targetElem,
      targetElementSharePctPts: targetShare,
      gapToFull100PctPts: gapToFull100,
      overflowBySource: convRes.overflowBySource,
      warnings: convRes.warnings,
    },
    speedPreviews,
    equipmentLegality,
    draftComparison,
  };
}

// ==================== Page 16 (`16 圣典`) Pure Read-Model & Deterministic Search ====================

export interface Page16DualClassMatrixCellV3 {
  rowIndex: number; // 0..7
  colIndex: number; // 0..7
  primaryMastery: MasteryIdV3;
  secondaryMastery: MasteryIdV3;
  isDiagonal: boolean;
  disabled: boolean;
  disabledReason: string | null;
  pairKey: OrderedPairKeyV3 | null;
  reversePairKey: OrderedPairKeyV3 | null;
  pairCode: PairCode56V3 | null;
  dualClassTitle: string | null;
  keystoneName: string | null;
  mechanismSubtitle: string | null;
  v3Desc: string | null;
  cellInstruction: string | null;
  fixedElementOverride: ElementV3 | null;
  usesSummonOrWolfShadowActor: boolean;
  countingRuleA: string;
  countingRuleB: string;
  formulaTemplate: string;
  isAsymmetricWithReverse: boolean;
  /** Strictly `null` when no character context is bound (`禁止无角色时回退假 Lv.85`)! */
  characterEvaluation: {
    isCurrentHeroPair: boolean;
    heroLevel: number;
    heroK: number;
    evaluatedAmountX: number;
    previewAtK1AmountX: number;
    evaluatedElement: ElementV3;
    unlockedOnHero: boolean;
  } | null;
}

export interface Page16SpeedReferenceTableV3 {
  tableId: string;
  title: string;
  driverStat: string;
  referenceBaseFrames: number;
  minFloorFrames: number;
  tiers: Array<{
    thresholdPctPts: number;
    frameReduction: number;
    resultingFramesAtRefBase: number;
    isCurrentHeroTier: boolean;
  }>;
}

export interface Page16MasteryCodexReadModelV3 {
  envelope: ReadModelEnvelopeV3;
  hasCharacterContext: boolean;
  characterContextNote: string;
  boundHeroSummary: {
    slotId: string;
    level: number;
    primaryMastery: MasteryIdV3;
    secondaryMastery: MasteryIdV3 | null;
    routeKey: RouteKeyV3;
  } | null;
  dualClassMatrix8x8: {
    rowHeaders: Array<{ index: number; masteryId: MasteryIdV3; displayName: string }>;
    colHeaders: Array<{ index: number; masteryId: MasteryIdV3; displayName: string }>;
    totalCells: 64;
    disabledDiagonalCount: 8;
    orderedPairCount: 56;
    rows: Page16DualClassMatrixCellV3[][];
  };
  routeHandbook16: RouteKitBlueprintV3[];
  secondaryTransmutations16: Array<{
    key: string;
    masteryId: MasteryIdV3;
    masteryName: string;
    branch: RouteBranchV3;
    element: ElementV3;
    inputStatKey: string;
    factor: number;
    capBeforeScale: number;
    outputKey: string;
    discreteFloor: boolean;
  }>;
  speedBreakpointTables6: Page16SpeedReferenceTableV3[];
}

function buildSpeedTableRef(
  tableId: string,
  title: string,
  driverStat: string,
  refBase: number,
  minFloor: number,
  table: SpeedBreakpointTableV3,
  heroCurrentSpeed: number | null
): Page16SpeedReferenceTableV3 {
  let activeTierIdx = -1;
  if (heroCurrentSpeed !== null) {
    for (let i = 0; i < table.length; i++) {
      if (heroCurrentSpeed + 1e-12 >= table[i][0]) activeTierIdx = i;
    }
  }
  return {
    tableId,
    title,
    driverStat,
    referenceBaseFrames: refBase,
    minFloorFrames: minFloor,
    tiers: table.map(([th, red], idx) => ({
      thresholdPctPts: th,
      frameReduction: red,
      resultingFramesAtRefBase: Math.max(minFloor, refBase - red),
      isCurrentHeroTier: idx === activeTierIdx,
    })),
  };
}

/**
 * Pure read-only Page 16 (`16 圣典`) mastery, `8×8` ordered dual-class matrix (`56` ordered pairs + `8` diagonals),
 * `16`-route handbook, and `6` speed breakpoint tables (`16_CODEX_REFACTOR.md` & `UI.md`).
 * Strictly NEVER falls back to a fake Lv.85 character when `activeCompiledHero` is `null`/`undefined`!
 */
export function buildPage16MasteryCodexReadModelV3(params: {
  contentRev: string;
  activeCompiledHero?: CompiledCharacterSheetV3 | null;
}): Page16MasteryCodexReadModelV3 {
  const hero = params.activeCompiledHero ?? null;
  const headers = MASTERY_ORDER_V3.map((mId, idx) => ({
    index: idx + 1,
    masteryId: mId,
    displayName: MASTERY_IDENTITY_CATALOG_V3[mId].name,
  }));

  const rows: Page16DualClassMatrixCellV3[][] = [];
  for (let r = 0; r < MASTERY_ORDER_V3.length; r++) {
    const priId = MASTERY_ORDER_V3[r];
    const ruleA = getPrimaryCountingRuleForRouteV3(priId, 'A').label;
    const ruleB = getPrimaryCountingRuleForRouteV3(priId, 'B').label;
    const rowCells: Page16DualClassMatrixCellV3[] = [];

    for (let c = 0; c < MASTERY_ORDER_V3.length; c++) {
      const secId = MASTERY_ORDER_V3[c];
      if (r === c) {
        rowCells.push({
          rowIndex: r,
          colIndex: c,
          primaryMastery: priId,
          secondaryMastery: secId,
          isDiagonal: true,
          disabled: true,
          disabledReason: '主副专精不可相同（对角线禁用）',
          pairKey: null,
          reversePairKey: null,
          pairCode: null,
          dualClassTitle: null,
          keystoneName: null,
          mechanismSubtitle: null,
          v3Desc: null,
          cellInstruction: null,
          fixedElementOverride: null,
          usesSummonOrWolfShadowActor: false,
          countingRuleA: ruleA,
          countingRuleB: ruleB,
          formulaTemplate: '—',
          isAsymmetricWithReverse: false,
          characterEvaluation: null,
        });
        continue;
      }

      const bp = getOrderedPairKeystoneV3(priId, secId)!;
      const revBp = getOrderedPairKeystoneV3(secId, priId)!;
      const isAsymmetric =
        bp.pairKey !== revBp.pairKey &&
        (bp.name !== revBp.name || bp.cellInstruction !== revBp.cellInstruction);

      let charEval: Page16DualClassMatrixCellV3['characterEvaluation'] = null;
      if (hero) {
        const isCurrent =
          hero.primaryMastery === priId && hero.secondaryMastery === secId;
        const actualK = hero.secondaryPool.k;
        const coeffX = actualK >= 1 ? 0.30 + 0.025 * actualK : 0;
        const sScale = bp.usesSummonOrWolfShadowActor ? 20 + 4 * hero.level : hero.spellScaleS;
        charEval = {
          isCurrentHeroPair: isCurrent,
          heroLevel: hero.level,
          heroK: actualK,
          evaluatedAmountX: coeffX * sScale,
          previewAtK1AmountX: 0.325 * sScale,
          evaluatedElement: resolvePairKeystoneElementV3(bp, hero.secRouteBranch),
          unlockedOnHero: isCurrent && hero.secondaryPool.keystoneUnlocked,
        };
      }

      rowCells.push({
        rowIndex: r,
        colIndex: c,
        primaryMastery: priId,
        secondaryMastery: secId,
        isDiagonal: false,
        disabled: false,
        disabledReason: null,
        pairKey: bp.pairKey,
        reversePairKey: revBp.pairKey,
        pairCode: bp.pairCode,
        dualClassTitle: bp.dualClassTitle,
        keystoneName: bp.name,
        mechanismSubtitle: bp.mechanismSubtitle,
        v3Desc: bp.v3Desc,
        cellInstruction: bp.cellInstruction,
        fixedElementOverride: bp.fixedElementOverride,
        usesSummonOrWolfShadowActor: bp.usesSummonOrWolfShadowActor,
        countingRuleA: ruleA,
        countingRuleB: ruleB,
        formulaTemplate: 'X = (0.30 + 0.025·k)·S（累计3深0根触发，组ICD 25F）',
        isAsymmetricWithReverse: isAsymmetric,
        characterEvaluation: charEval,
      });
    }
    rows.push(rowCells);
  }

  const routeHandbook16 = ALL_ROUTE_KEYS_V3.map(rk => {
    const [mId, br] = rk.split('.') as [MasteryIdV3, RouteBranchV3];
    return getRouteKitV3(mId, br);
  });

  const secondaryTransmutations16: Page16MasteryCodexReadModelV3['secondaryTransmutations16'] = [];
  for (const mId of MASTERY_ORDER_V3) {
    for (const br of ['A', 'B'] as const) {
      const sp = SECONDARY_TRANSMUTATION_TABLE_V3[`${mId}:${br}`];
      secondaryTransmutations16.push({
        key: `${mId}:${br}`,
        masteryId: mId,
        masteryName: MASTERY_IDENTITY_CATALOG_V3[mId].name,
        branch: br,
        element: sp.element,
        inputStatKey: sp.inputStatKey,
        factor: sp.factor,
        capBeforeScale: sp.capBeforeScale,
        outputKey: sp.outputKey,
        discreteFloor: sp.discreteFloor,
      });
    }
  }

  const speedBreakpointTables6: Page16SpeedReferenceTableV3[] = [
    buildSpeedTableRef(
      'ias_standard',
      '武器攻击速度 (IAS 标准帧表)',
      'ias',
      UNARMED_BASE_FRAMES_V3,
      MIN_ACTION_FRAMES_V3,
      IAS_TABLE_STANDARD_V3,
      hero ? hero.speedsPctPts.ias : null
    ),
    buildSpeedTableRef(
      'fcr_normal_14f',
      '常规法术施法速度 (FCR 14F 基帧表)',
      'fcr',
      NORMAL_SPELL_BASE_FRAMES_V3,
      MIN_ACTION_FRAMES_V3,
      FCR_TABLE_NORMAL_14F_V3,
      hero ? hero.speedsPctPts.fcr : null
    ),
    buildSpeedTableRef(
      'fcr_arc_16f',
      '苍穹电弧独立施法速度 (1A FCR 16F 9档表)',
      'fcr_arc',
      ARC_SPELL_BASE_FRAMES_V3,
      MIN_ACTION_FRAMES_V3,
      FCR_TABLE_ARC_16F_V3,
      hero ? hero.speedsPctPts.fcr : null
    ),
    buildSpeedTableRef(
      'deploy_trap_14f',
      '哨卫机关部署速度 (Deploy 14F 独立部署表)',
      'deploy',
      TRAP_DEPLOY_BASE_FRAMES_V3,
      MIN_ACTION_FRAMES_V3,
      IAS_TABLE_STANDARD_V3,
      hero ? hero.speedsPctPts.deploy : null
    ),
    buildSpeedTableRef(
      'fhr_9f',
      '受击硬直恢复 (FHR 9F 表)',
      'fhr',
      FHR_BASE_FRAMES_V3,
      1,
      FHR_FBR_TABLE_V3,
      hero ? hero.speedsPctPts.fhr : null
    ),
    buildSpeedTableRef(
      'fbr_7f',
      '盾牌格挡恢复 (FBR 7F 表)',
      'fbr',
      FBR_BASE_FRAMES_V3,
      1,
      FHR_FBR_TABLE_V3,
      hero ? hero.speedsPctPts.fbr : null
    ),
  ];

  return {
    envelope: {
      revision: hero ? `${hero.snapshotRev}@${params.contentRev}` : `codex_static@${params.contentRev}`,
      loading: false,
      reason: null,
      sourceIds: ['masteries.json', 'ROUTES.md', 'PAIRS.md', 'COMBAT.md'],
    },
    hasCharacterContext: hero !== null,
    characterContextNote:
      hero !== null
        ? `已绑定角色槽位 ${hero.slotId} (Lv.${hero.level}) 实时参数`
        : '未绑定角色上下文：仅展示标准公式与全档对照（不伪造默认等级）',
    boundHeroSummary: hero
      ? {
          slotId: hero.slotId,
          level: hero.level,
          primaryMastery: hero.primaryMastery,
          secondaryMastery: hero.secondaryMastery,
          routeKey: `${hero.primaryMastery}.${hero.routeBranch}`,
        }
      : null,
    dualClassMatrix8x8: {
      rowHeaders: headers,
      colHeaders: headers,
      totalCells: 64,
      disabledDiagonalCount: 8,
      orderedPairCount: 56,
      rows,
    },
    routeHandbook16,
    secondaryTransmutations16,
    speedBreakpointTables6,
  };
}

export type CodexEntryKindV3 =
  | 'mastery'
  | 'route'
  | 'route_skill'
  | 'mutex_node'
  | 'secondary_transmutation'
  | 'pair_keystone';

export type CodexSearchMatchTierV3 = 1 | 2 | 3; // 1 = exact_id, 2 = name_match, 3 = tag_match

export interface Page16CodexSearchHitV3 {
  entryId: string;
  entryKind: CodexEntryKindV3;
  displayName: string;
  subtitle: string | null;
  matchTier: CodexSearchMatchTierV3;
  matchReason: 'exact_id' | 'name' | 'tag';
  aliases: string[];
  tags: string[];
}

interface IndexedCodexRecord {
  entryId: string;
  entryKind: CodexEntryKindV3;
  exactIdTokensLower: string[];
  displayName: string;
  subtitle: string | null;
  nameSearchPoolLower: string[];
  tags: string[];
  tagsLower: string[];
}

let cachedCodexSearchIndex: IndexedCodexRecord[] | null = null;

function getOrBuildCodexSearchIndexV3(): IndexedCodexRecord[] {
  if (cachedCodexSearchIndex) return cachedCodexSearchIndex;
  const records: IndexedCodexRecord[] = [];

  // 1. 8 Masteries
  for (const mId of MASTERY_ORDER_V3) {
    const m = MASTERY_IDENTITY_CATALOG_V3[mId];
    records.push({
      entryId: m.id,
      entryKind: 'mastery',
      exactIdTokensLower: [m.id.toLowerCase(), String(m.index)],
      displayName: m.name,
      subtitle: m.orderTitle,
      nameSearchPoolLower: [m.name.toLowerCase(), m.shortName.toLowerCase()],
      tags: ['mastery', m.id],
      tagsLower: ['mastery', m.id.toLowerCase(), m.orderTitle.toLowerCase()],
    });
  }

  // 2. 16 Routes, 64 Skills, 32 Mutex Nodes
  for (const rk of ALL_ROUTE_KEYS_V3) {
    const [mId, br] = rk.split('.') as [MasteryIdV3, RouteBranchV3];
    const kit = getRouteKitV3(mId, br);
    records.push({
      entryId: kit.routeKey,
      entryKind: 'route',
      exactIdTokensLower: [kit.routeKey.toLowerCase(), kit.shorthand.toLowerCase()],
      displayName: kit.routeTitle,
      subtitle: kit.loopSummary,
      nameSearchPoolLower: [kit.routeTitle.toLowerCase(), kit.shorthand.toLowerCase()],
      tags: ['route', kit.shorthand, mId, `branch_${br}`],
      tagsLower: [
        'route',
        kit.shorthand.toLowerCase(),
        mId.toLowerCase(),
        kit.loopSummary.toLowerCase(),
        kit.weaponRule.equipmentProgressionHint.toLowerCase(),
      ],
    });

    for (const sk of ['P', 'Q', 'T', 'U'] as const) {
      const s = kit.skills[sk];
      const shortCode = `${kit.shorthand}-${sk}`;
      const tags = [
        'skill',
        shortCode,
        s.tagProfile.mode,
        ...s.tagProfile.forms,
        ...s.tagProfile.nativeElements,
      ];
      records.push({
        entryId: s.skillId,
        entryKind: 'route_skill',
        exactIdTokensLower: [s.skillId.toLowerCase(), shortCode.toLowerCase()],
        displayName: s.displayName,
        subtitle: s.summaryDesc,
        nameSearchPoolLower: [s.displayName.toLowerCase()],
        tags,
        tagsLower: [...tags.map(t => t.toLowerCase()), s.summaryDesc.toLowerCase()],
      });
    }

    for (const side of ['L', 'R'] as const) {
      const node = kit.mutexNodes[side];
      const shortNode = `${kit.shorthand}${side}`;
      const tags = ['mutex_node', shortNode, kit.shorthand, `side_${side}`];
      records.push({
        entryId: node.nodeId,
        entryKind: 'mutex_node',
        exactIdTokensLower: [node.nodeId.toLowerCase(), shortNode.toLowerCase()],
        displayName: node.displayName,
        subtitle: `${node.benefitDesc}；代价：${node.costOrPenaltyDesc}`,
        nameSearchPoolLower: [node.displayName.toLowerCase()],
        tags,
        tagsLower: [
          ...tags.map(t => t.toLowerCase()),
          node.benefitDesc.toLowerCase(),
          node.costOrPenaltyDesc.toLowerCase(),
        ],
      });
    }
  }

  // 3. 16 Secondary Transmutations
  for (const mId of MASTERY_ORDER_V3) {
    const mName = MASTERY_IDENTITY_CATALOG_V3[mId].name;
    for (const br of ['A', 'B'] as const) {
      const sp = SECONDARY_TRANSMUTATION_TABLE_V3[`${mId}:${br}`];
      const entryId = `sec_transmute.${mId}.${br}`;
      const tags = ['transmutation', sp.element, sp.inputStatKey, sp.outputKey];
      records.push({
        entryId,
        entryKind: 'secondary_transmutation',
        exactIdTokensLower: [entryId.toLowerCase(), `${mId}:${br}`.toLowerCase()],
        displayName: `${mName} · 副${br}转译`,
        subtitle: `${sp.inputStatKey} × ${sp.factor} → ${sp.outputKey} (上限 ${sp.capBeforeScale})`,
        nameSearchPoolLower: [`${mName}副${br}转译`.toLowerCase(), mName.toLowerCase()],
        tags,
        tagsLower: tags.map(t => t.toLowerCase()),
      });
    }
  }

  // 4. 56 Ordered Pair Keystones
  for (const pk of ALL_56_ORDERED_PAIR_KEYS_V3) {
    const bp = PAIR_KEYSTONE_TABLE_V3[pk];
    const strippedName = bp.name.replace(/[【】]/g, '');
    const tags = [
      'pair_keystone',
      bp.pairKey,
      bp.pairCode,
      `pri_${bp.primaryMastery}`,
      `sec_${bp.secondaryMastery}`,
      ...(bp.fixedElementOverride ? [bp.fixedElementOverride] : []),
    ];
    records.push({
      entryId: bp.pairKey,
      entryKind: 'pair_keystone',
      exactIdTokensLower: [
        bp.pairKey.toLowerCase(),
        bp.pairCode.toLowerCase(),
        bp.definitionId.toLowerCase(),
      ],
      displayName: bp.name,
      subtitle: `${bp.dualClassTitle}${bp.mechanismSubtitle ? ` · ${bp.mechanismSubtitle}` : ''}`,
      nameSearchPoolLower: [
        bp.name.toLowerCase(),
        strippedName.toLowerCase(),
        bp.dualClassTitle.toLowerCase(),
      ],
      tags,
      tagsLower: [
        ...tags.map(t => t.toLowerCase()),
        bp.cellInstruction.toLowerCase(),
        (bp.mechanismSubtitle ?? '').toLowerCase(),
      ],
    });
  }

  cachedCodexSearchIndex = records;
  return records;
}

/**
 * Deterministic Page 16 Codex Search (`UI.md` & `16_CODEX_REFACTOR.md`):
 * Strictly ranks results by `精确ID (tier 1) → 名称/别名 (tier 2) → 标签/机制描述 (tier 3)`,
 * breaking ties within the same tier strictly by `entryId` code-point order!
 */
export function searchPage16MasteryCodexV3(query: string): Page16CodexSearchHitV3[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const index = getOrBuildCodexSearchIndexV3();
  const hits: Page16CodexSearchHitV3[] = [];

  for (const rec of index) {
    let tier: CodexSearchMatchTierV3 | null = null;
    let reason: Page16CodexSearchHitV3['matchReason'] = 'tag';

    if (rec.exactIdTokensLower.includes(q)) {
      tier = 1;
      reason = 'exact_id';
    } else if (rec.nameSearchPoolLower.some(n => n.includes(q))) {
      tier = 2;
      reason = 'name';
    } else if (rec.tagsLower.some(t => t.includes(q))) {
      tier = 3;
      reason = 'tag';
    }

    if (tier !== null) {
      hits.push({
        entryId: rec.entryId,
        entryKind: rec.entryKind,
        displayName: rec.displayName,
        subtitle: rec.subtitle,
        matchTier: tier,
        matchReason: reason,
        aliases: rec.exactIdTokensLower,
        tags: rec.tags,
      });
    }
  }

  hits.sort((a, b) => {
    if (a.matchTier !== b.matchTier) return a.matchTier - b.matchTier;
    return compareCodePointsV3(a.entryId, b.entryId);
  });

  return hits;
}

export { PAIR_KEYSTONE_TABLE_V3 };
