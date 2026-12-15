/**
 * PerpetualDusk V3 · S6 6-Slot Character Presets, 16-Row Visual Tactics Engine,
 * Map Progression/Fallback Policy & `PD3.1.` Share Code Security Codec
 * (`src/core-sim/v3/presetsAndTactics.ts`)
 *
 * Implements `docs/v3/AUTOMATION.md` §保存与执行 & `docs/v3/BUILD_V3_AUTOMATION.md` §角色方案与战术
 * (`Q92–Q99, Q101, Q112`, `X02, X07`):
 *  - 6 Preset Slots per Character (`普通开放1，噩梦全开`):
 *      * Reference-only (`引用不复制`): saving registers item reference protection (`X02`); deleting removes
 *        only this preset's protection; cross-slot occupied UIDs report `{ slotId, heroName }` without auto-borrowing.
 *      * Safe-state switching (`只在营地或已结算安全战前切换`): primary mastery change rejected; runtime vitals clamp
 *        `min(oldAbs, newCap)`; active cooldowns preserved by stable key; negative states NEVER cleansed;
 *        new summons require normal summoning.
 *      * Respec pricing: Normal grants 1 free respec per character, thereafter `500 + 50 * level` gold;
 *        Hell (`D15` cleared) unlocks secondary mastery swap & free switching among already-registered legal point
 *        tables (unregistered new point allocations still pay `500 + 50 * level` gold).
 *  - Visual Tactics Rule Engine (`<= 16` rows × `<= 4` AND conditions, strict whitelist, zero player scripts):
 *      * Priority: Emergency Potion (`hp <= 25%`, can dip into reserve floor without overdraft) -> Manual 1-Shot Queue
 *        (still validates unlock, equipment, frame lock & cost `Q99`) -> User Condition Rows `1..16` -> Route Default
 *        -> Basic Attack (or explicit `disableBasicAttack` for Thorns #37 / Mercenary #40, pausing with warning if
 *        zero damage source exists!).
 *      * Enforces `25F` consecutive idle force-evaluation guard and tracks `skipReasonCounts`.
 *  - Map Progression / Smart Farm / Authorized Fallback Policy (`fixed | advance | smart`):
 *      * `2` consecutive deaths, `120s` (`3,000F`) without wave progress, or depleted supplies -> if authorized,
 *        applies carried-bag retreat penalty first and retreats to nearest cleared safe node without crossing act bosses;
 *        otherwise pauses. Scene challenges/tickets/permadeath risks default to `0` count.
 *  - `PD3.1.<base64url>` Share Code Codec (`解码 <= 16KiB`):
 *      * Custom raw-JSON lexer rejects duplicate keys (`拒重复键`), prototype pollution keys (`__proto__`, `constructor`,
 *        `prototype`), nesting depth `> 6`, unknown keys, legacy/future versions (`X07`), out-of-bounds points, or any
 *        UID/script/permission/loot fields!
 *      * Under-leveled characters see exact missing points without applying; confirmation creates ONLY a target
 *        `SerializedBuildGoalV3` draft (`确认也只新建目标草稿`).
 *
 * Zero-DOM pure TypeScript module.
 */

import { inspectTargetAilmentModifiersV3 } from './ailmentsAndReactions';
import {
  applySafeCombatPresetSwitchV3,
  type CombatActionSpecV3,
  type CombatSimulationStateV3,
  type EnemyCombatUnitV3,
} from './combatLoop';
import { compileCharacterSnapshotV3, verifyAcyclicEquipmentRequirementsV3 } from './compiler';
import { canonicalizeJsonV3, compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import { buildDefaultRouteGoalV3, CORE_PLAYER_EQUIP_SLOTS_V3 } from './goalAndOptimizer';
import type { IV3DomainStoragePort } from './intentEngine';
import { validateComprehensiveSlotLoadoutV3 } from './itemFactoryV3';
import {
  ALL_ROUTE_KEYS_V3,
  MASTERY_ORDER_V3,
  type RouteKeyV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import {
  calcLevelPointBudgetV3,
  MAX_HERO_LEVEL_V3,
  PRIMARY_SLOT_HARD_CAPS_V3,
  resolvePrimarySkillTreeV3,
  resolveSecondaryPoolV3,
} from './pointsAndPools';
import {
  type DifficultyIdV3,
  MAP_NODE_BY_ID_V3,
  MAP_NODES_D0_TO_D15_V3,
  retreatWithExpeditionLossV3,
} from './progressionAndLoot';
import { deepCloneV3, signDomainSnapshotV3, validateDomainSnapshotV3 } from './saveProtocol';
import {
  type AutomationObjectiveV3,
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  type ElementV3,
  type EquipSlotV3,
  type IntentFailureV3,
  isIntentFailureV3,
  type LoadoutPresetRefV3,
  type MapProgressionModeV3,
  type MasteryIdV3,
  type MutexNodeChoiceV3,
  type OfflineAndMapAuthorizationV3,
  type ResourceKindV3,
  type RouteBranchV3,
  type SerializedBuildGoalV3,
  type SerializedTacticsConfigV3,
  type SkillSlotKeyV3,
  type TacticsActionKindV3,
  type TacticsConditionClauseV3,
  type TacticsConditionFieldV3,
  type TacticsOperatorV3,
  type TacticsRuleRowV3,
  V3_FRAMES_PER_SECOND,
  type Vec6,
} from './types';

// ==================== 1. 6-Preset Management & Respec Pricing (`Q92–Q95`) ====================

export const MAX_PRESET_SLOTS_S6_V3 = 6 as const;
export const NORMAL_UNLOCKED_PRESET_SLOTS_V3 = 1 as const;

export function getUnlockedPresetSlotCountV3(slot: CharacterSlotV3): 1 | 6 {
  const diff = slot.unlockedDifficulty ?? 'normal';
  return diff === 'normal' ? NORMAL_UNLOCKED_PRESET_SLOTS_V3 : MAX_PRESET_SLOTS_S6_V3;
}

export function calcRespecGoldCostV3(heroLevel: number): number {
  return 500 + 50 * Math.max(1, Math.floor(heroLevel));
}

export function computePointTableHashV3(params: {
  secondaryMastery: MasteryIdV3 | null;
  routeBranch: RouteBranchV3;
  secRouteBranch: RouteBranchV3;
  mutexNode: MutexNodeChoiceV3;
  allocatedAttrs: CharacterSlotV3['allocatedAttrs'];
  priHardRanks: CharacterSlotV3['priHardRanks'];
  secHardRanks: CharacterSlotV3['secHardRanks'];
}): string {
  return sha256HexV3(canonicalizeJsonV3(params)).slice(0, 24);
}

export function hasClearedHellD15V3(slot: CharacterSlotV3): boolean {
  const hellCleared = slot.clearedNodesByDiff?.hell ?? [];
  return (
    hellCleared.includes('D15') ||
    (slot.clearedHellWorldTierD15?.length ?? 0) > 0 ||
    (slot.unlockedWorldTier ?? 0) >= 1
  );
}

export interface OccupiedUidNoticeV3 {
  uid: string;
  equipSlot: EquipSlotV3 | 'charm' | 'socket';
  occupyingSlotId: string;
  occupyingHeroName: string;
}

export function inspectPresetCrossSlotOccupancyV3(
  snapshot: DomainSnapshotV3,
  targetSlotId: string,
  preset: LoadoutPresetRefV3
): OccupiedUidNoticeV3[] {
  const notices: OccupiedUidNoticeV3[] = [];
  const checkUid = (uid: string | null | undefined, slotLabel: EquipSlotV3 | 'charm' | 'socket') => {
    if (!uid) return;
    const it = snapshot.ledger[uid];
    if (!it) return;
    if (
      (it.location.kind === 'equipped' ||
        it.location.kind === 'bag' ||
        it.location.kind === 'staging' ||
        it.location.kind === 'ground') &&
      it.location.slotId !== targetSlotId
    ) {
      const otherHero = snapshot.slots[it.location.slotId];
      notices.push({
        uid,
        equipSlot: slotLabel,
        occupyingSlotId: it.location.slotId,
        occupyingHeroName: otherHero?.heroName ?? it.location.slotId,
      });
    }
  };
  for (const [eq, uid] of Object.entries(preset.equippedUidRefs)) {
    checkUid(uid, eq as EquipSlotV3);
  }
  for (const cp of preset.charmPlacements ?? []) {
    checkUid(cp.uid, 'charm');
  }
  return notices;
}

/**
 * Saves current character state (or custom config) into Preset slot `1..6` (`保存只登记引用；删除只解除本方案保护`).
 */
export function saveCharacterPresetOnSnapshotV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  presetSlotIndex: 1 | 2 | 3 | 4 | 5 | 6;
  presetName: string;
  authorizedForAutoSceneSwitch?: boolean;
  sceneMapId?: string;
}): { ok: true; snapshot: DomainSnapshotV3; preset: LoadoutPresetRefV3 } | IntentFailureV3 {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'slotId',
      required: 'existing_slot',
      actual: params.slotId,
      reason: '角色槽不存在。',
    };
  }
  if (slot.frozenByExpertDeath) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'frozenByExpertDeath',
      required: false,
      actual: true,
      reason: '已陨落专家角色不可编辑方案。',
    };
  }
  const maxUnlocked = getUnlockedPresetSlotCountV3(slot);
  if (params.presetSlotIndex > maxUnlocked) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'presetSlotIndex',
      required: `<= ${maxUnlocked}`,
      actual: params.presetSlotIndex,
      reason: `普通难度仅开放 1 个方案槽，进入噩梦后解锁全部 6 个方案槽。`,
    };
  }

  const next = deepCloneV3(params.snapshot);
  const nextSlot = next.slots[params.slotId];
  const presetId = `preset_${params.presetSlotIndex}`;
  const socketOrderByParentUid: Record<string, (string | null)[]> = {};
  for (const uid of Object.values(nextSlot.equippedUids)) {
    if (!uid) continue;
    const item = next.ledger[uid];
    if (item && item.sockets.length > 0) {
      socketOrderByParentUid[uid] = [...item.sockets];
    }
  }

  const newPreset: LoadoutPresetRefV3 = {
    presetId,
    presetSlotIndex: params.presetSlotIndex,
    name: String(params.presetName || `方案 ${params.presetSlotIndex}`).trim().slice(0, 24),
    rev: next.rev + 1,
    primaryMastery: nextSlot.primaryMastery,
    secondaryMastery: nextSlot.secondaryMastery,
    routeBranch: nextSlot.routeBranch,
    secRouteBranch: nextSlot.secRouteBranch,
    mutexNode: nextSlot.mutexNode,
    routePolarity: nextSlot.routePolarity,
    summonFormation: nextSlot.summonFormation,
    allocatedAttrs: { ...nextSlot.allocatedAttrs },
    priHardRanks: { ...nextSlot.priHardRanks },
    secHardRanks: { ...nextSlot.secHardRanks },
    equippedUidRefs: { ...nextSlot.equippedUids },
    charmPlacements: deepCloneV3(nextSlot.activeCharmPlacements ?? []),
    socketOrderByParentUid,
    activeMercenaryId: nextSlot.activeMercenaryId ?? null,
    tacticsConfig: nextSlot.activeTacticsConfig
      ? deepCloneV3(nextSlot.activeTacticsConfig)
      : buildDefaultTacticsConfigForRouteV3(nextSlot.primaryMastery, nextSlot.routeBranch),
    goalConfig: nextSlot.activeGoalConfig
      ? deepCloneV3(nextSlot.activeGoalConfig)
      : buildDefaultRouteGoalV3({
          primaryMastery: nextSlot.primaryMastery,
          routeBranch: nextSlot.routeBranch,
          mutexNode: nextSlot.mutexNode,
          difficulty: nextSlot.unlockedDifficulty ?? 'normal',
        }),
    lootFilterMode: 'standard_protected',
    sceneMapId: params.sceneMapId ?? nextSlot.currentMapId,
    authorizedForAutoSceneSwitch: Boolean(params.authorizedForAutoSceneSwitch),
  };

  // Register current point table hash on slot
  const ptHash = computePointTableHashV3({
    secondaryMastery: nextSlot.secondaryMastery,
    routeBranch: nextSlot.routeBranch,
    secRouteBranch: nextSlot.secRouteBranch,
    mutexNode: nextSlot.mutexNode,
    allocatedAttrs: nextSlot.allocatedAttrs,
    priHardRanks: nextSlot.priHardRanks,
    secHardRanks: nextSlot.secHardRanks,
  });
  const regHashes = new Set(nextSlot.registeredPointTableHashes ?? []);
  regHashes.add(ptHash);
  nextSlot.registeredPointTableHashes = [...regHashes];

  const existingIdx = nextSlot.loadouts.findIndex(
    p => p.presetId === presetId || p.presetSlotIndex === params.presetSlotIndex
  );
  if (existingIdx >= 0) {
    nextSlot.loadouts[existingIdx] = newPreset;
  } else {
    nextSlot.loadouts.push(newPreset);
  }
  next.rev += 1;
  return { ok: true, snapshot: signDomainSnapshotV3(next), preset: newPreset };
}

/**
 * Deletes a saved preset (`删除只解除本方案保护`, leaving items untouched and preserving other presets' references `X02`).
 */
export function deleteCharacterPresetOnSnapshotV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  presetId: string;
}): { ok: true; snapshot: DomainSnapshotV3; remainingReferencingPresetIdsByUid: Record<string, string[]> } | IntentFailureV3 {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'slotId',
      required: 'existing_slot',
      actual: params.slotId,
      reason: '角色槽不存在。',
    };
  }
  const idx = slot.loadouts.findIndex(p => p.presetId === params.presetId);
  if (idx < 0) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'presetId',
      required: 'existing_preset',
      actual: params.presetId,
      reason: `方案 "${params.presetId}" 不存在。`,
    };
  }
  const next = deepCloneV3(params.snapshot);
  next.slots[params.slotId].loadouts.splice(idx, 1);
  next.rev += 1;

  const remainingRefs: Record<string, string[]> = {};
  for (const sl of Object.values(next.slots)) {
    for (const pr of sl.loadouts) {
      for (const uid of Object.values(pr.equippedUidRefs)) {
        if (!uid) continue;
        if (!remainingRefs[uid]) remainingRefs[uid] = [];
        remainingRefs[uid].push(`${sl.slotId}:${pr.presetId}`);
      }
    }
  }
  return {
    ok: true,
    snapshot: signDomainSnapshotV3(next),
    remainingReferencingPresetIdsByUid: remainingRefs,
  };
}

/**
 * Switches a character to a saved Preset (`applyCharacterPresetOnSnapshotV3`) enforcing all `AUTOMATION.md` §保存与执行 rules:
 *  - Safe state required (`atSafeZone` or `isSettledPreBattleBoundary`)
 *  - Rejects primary mastery change (`变更主职拒绝`)
 *  - Secondary mastery change allowed ONLY after clearing Hell D15 (`通关H允许更换副职`)
 *  - Rejects cross-slot occupied items without auto-borrowing (`占用显示角色和槽，不自动借用`)
 *  - Rejects socket-mismatch without unsocketing (`自动仅允许已授权且无费用、无拆装消耗的场景方案`)
 *  - Point change cost: 0 if points identical, OR 0 if Hell cleared & target point table already registered,
 *    OR consumes 1 `freeRespecsRemaining` (`普通一次免费重置`), otherwise charges `500 + 50 * level` gold!
 *  - Optional `liveCombatState` clamped via `applySafeCombatPresetSwitchV3`:
 *    `life = min(oldLife, newCap)`, `mana = min(oldMana, newCap)`, cooldowns kept by stable key, negative ailments preserved,
 *    existing summons reconciled/not auto-spawned!
 */
export function applyCharacterPresetOnSnapshotV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  presetId: string;
  registry: DefinitionRegistryV3;
  isAutoSceneSwitch?: boolean;
  isSettledPreBattleBoundary?: boolean;
  liveCombatState?: CombatSimulationStateV3 | null;
}):
  | {
      ok: true;
      snapshot: DomainSnapshotV3;
      goldCharged: number;
      usedFreeRespec: boolean;
      usedHellRegisteredFreeTable: boolean;
    }
  | IntentFailureV3 {
  const slot = params.snapshot.slots[params.slotId];
  if (!slot) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'slotId',
      required: 'existing_slot',
      actual: params.slotId,
      reason: '角色槽不存在。',
    };
  }
  if (slot.frozenByExpertDeath) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'frozenByExpertDeath',
      required: false,
      actual: true,
      reason: '已陨落专家角色不可切换方案。',
    };
  }
  const safeNow = slot.atSafeZone || Boolean(params.isSettledPreBattleBoundary);
  if (!safeNow) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'atSafeZone',
      required: true,
      actual: false,
      reason: '仅可在营地或已结算的安全战前边界切换方案。',
    };
  }

  const preset = slot.loadouts.find(p => p.presetId === params.presetId);
  if (!preset) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'presetId',
      required: 'existing_preset',
      actual: params.presetId,
      reason: `未找到方案 "${params.presetId}"。`,
    };
  }

  if (params.isAutoSceneSwitch && !preset.authorizedForAutoSceneSwitch) {
    return {
      ok: false,
      code: 'UNSAFE',
      field: 'authorizedForAutoSceneSwitch',
      required: true,
      actual: false,
      reason: '该方案未授权场景自动切换。',
    };
  }

  if (preset.primaryMastery && preset.primaryMastery !== slot.primaryMastery) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'primaryMastery',
      required: slot.primaryMastery,
      actual: preset.primaryMastery,
      reason: '主专精不可变更，拒绝跨主职应用方案。',
    };
  }

  const hellCleared = hasClearedHellD15V3(slot);
  if (
    preset.secondaryMastery !== undefined &&
    preset.secondaryMastery !== slot.secondaryMastery &&
    !hellCleared
  ) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'secondaryMastery',
      required: 'hell_d15_cleared_for_secondary_change',
      actual: slot.unlockedDifficulty ?? 'normal',
      reason: '通关地狱难度（D15）前不可更换副专精。',
    };
  }

  // Check missing items or frozen expert heritage first (`UNSAFE` precedes cross-slot `OCCUPIED`)
  for (const [eqSlot, uid] of Object.entries(preset.equippedUidRefs)) {
    if (!uid) continue;
    const item = params.snapshot.ledger[uid];
    if (!item) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: `equippedUidRefs.${eqSlot}`,
        required: uid,
        actual: null,
        reason: `方案引用的装备 ${uid} 已不存在。`,
      };
    }
    if (item.flags.frozenHeritage) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: `equippedUidRefs.${eqSlot}`,
        required: 'unfrozen_item',
        actual: uid,
        reason: `不可通过方案提取已陨落专家遗产装备 ${uid}。`,
      };
    }
  }

  // Check cross-slot occupancy (`占用显示角色和槽，不自动借用`)
  const occupied = inspectPresetCrossSlotOccupancyV3(params.snapshot, params.slotId, preset);
  if (occupied.length > 0) {
    const first = occupied[0];
    return {
      ok: false,
      code: 'OCCUPIED',
      field: `equippedUidRefs.${first.equipSlot}`,
      required: `owned_by_${params.slotId}_or_stash`,
      actual: `${first.occupyingHeroName}(${first.occupyingSlotId})`,
      reason: `装备 ${first.uid} 正被角色「${first.occupyingHeroName}」(${first.occupyingSlotId}) 占用，不会自动借用。`,
    };
  }

  // Check socket mismatch requiring unsocketing
  for (const [eqSlot, uid] of Object.entries(preset.equippedUidRefs)) {
    if (!uid) continue;
    const item = params.snapshot.ledger[uid]!;
    const expectedSockets = preset.socketOrderByParentUid?.[uid];
    if (expectedSockets && JSON.stringify(item.sockets) !== JSON.stringify(expectedSockets)) {
      return {
        ok: false,
        code: 'COST',
        field: `socketOrderByParentUid.${uid}`,
        required: expectedSockets,
        actual: item.sockets,
        reason: `装备 ${uid} 的镶嵌顺序已变化，切换方案不会自动拆装镶嵌物。`,
      };
    }
  }

  // Determine point change & respec fee
  const curPtHash = computePointTableHashV3({
    secondaryMastery: slot.secondaryMastery,
    routeBranch: slot.routeBranch,
    secRouteBranch: slot.secRouteBranch,
    mutexNode: slot.mutexNode,
    allocatedAttrs: slot.allocatedAttrs,
    priHardRanks: slot.priHardRanks,
    secHardRanks: slot.secHardRanks,
  });

  const targetSecMastery =
    preset.secondaryMastery !== undefined ? preset.secondaryMastery : slot.secondaryMastery;
  const targetAttrs = preset.allocatedAttrs ?? slot.allocatedAttrs;
  const targetPriRanks = preset.priHardRanks ?? slot.priHardRanks;
  const targetSecRanks = preset.secHardRanks ?? slot.secHardRanks;
  const targetMutex = preset.mutexNode ?? slot.mutexNode;

  const targetPtHash = computePointTableHashV3({
    secondaryMastery: targetSecMastery,
    routeBranch: preset.routeBranch,
    secRouteBranch: preset.secRouteBranch,
    mutexNode: targetMutex,
    allocatedAttrs: targetAttrs,
    priHardRanks: targetPriRanks,
    secHardRanks: targetSecRanks,
  });

  let goldCharged = 0;
  let usedFreeRespec = false;
  let usedHellRegisteredFreeTable = false;

  if (curPtHash !== targetPtHash) {
    const isRegistered = (slot.registeredPointTableHashes ?? []).includes(targetPtHash);
    if (hellCleared && isRegistered) {
      usedHellRegisteredFreeTable = true;
    } else if (!params.isAutoSceneSwitch && (slot.freeRespecsRemaining ?? 0) > 0) {
      usedFreeRespec = true;
    } else if (params.isAutoSceneSwitch) {
      return {
        ok: false,
        code: 'COST',
        field: 'gold',
        required: 0,
        actual: calcRespecGoldCostV3(slot.level),
        reason: '自动场景方案切换仅允许无洗点费用的已授权方案。',
      };
    } else {
      goldCharged = calcRespecGoldCostV3(slot.level);
      if (params.snapshot.account.gold < goldCharged) {
        return {
          ok: false,
          code: 'COST',
          field: 'account.gold',
          required: goldCharged,
          actual: params.snapshot.account.gold,
          reason: `切换方案洗点需 ${goldCharged} 金币（当前持有 ${params.snapshot.account.gold}）。`,
        };
      }
    }
  }

  const next = deepCloneV3(params.snapshot);
  const nextSlot = next.slots[params.slotId];
  next.account.gold -= goldCharged;
  if (usedFreeRespec) {
    nextSlot.freeRespecsRemaining = Math.max(0, (nextSlot.freeRespecsRemaining ?? 1) - 1);
  }

  nextSlot.secondaryMastery = targetSecMastery;
  nextSlot.routeBranch = preset.routeBranch;
  nextSlot.secRouteBranch = preset.secRouteBranch;
  nextSlot.mutexNode = targetMutex;
  if (preset.routePolarity) nextSlot.routePolarity = preset.routePolarity;
  if (preset.summonFormation) nextSlot.summonFormation = preset.summonFormation;
  nextSlot.allocatedAttrs = { ...targetAttrs };
  nextSlot.priHardRanks = { ...targetPriRanks };
  nextSlot.secHardRanks = { ...targetSecRanks };
  if (preset.activeMercenaryId !== undefined) {
    nextSlot.activeMercenaryId = preset.activeMercenaryId;
  }
  if (preset.tacticsConfig) {
    nextSlot.activeTacticsConfig = deepCloneV3(preset.tacticsConfig);
  }
  if (preset.goalConfig) {
    nextSlot.activeGoalConfig = deepCloneV3(preset.goalConfig);
  }

  // Move equipment atomically
  const oldEquipped = new Set<string>(
    Object.values(nextSlot.equippedUids).filter((u): u is string => Boolean(u))
  );
  nextSlot.equippedUids = {};
  const newEquipped = new Set<string>();
  for (const [eqSlot, uid] of Object.entries(preset.equippedUidRefs)) {
    if (!uid) continue;
    newEquipped.add(uid);
    nextSlot.bagUids = nextSlot.bagUids.filter(u => u !== uid);
    next.account.sharedStashUids = next.account.sharedStashUids.filter(u => u !== uid);
    nextSlot.equippedUids[eqSlot as EquipSlotV3] = uid;
    next.ledger[uid].location = {
      kind: 'equipped',
      slotId: params.slotId,
      equipSlot: eqSlot as EquipSlotV3,
    };
  }
  for (const oldUid of oldEquipped) {
    if (newEquipped.has(oldUid)) continue;
    if (nextSlot.bagUids.length < nextSlot.bagCapacity) {
      nextSlot.bagUids.push(oldUid);
      next.ledger[oldUid].location = { kind: 'bag', slotId: params.slotId };
    } else if (next.account.sharedStashUids.length < next.account.stashCapacity) {
      next.account.sharedStashUids.push(oldUid);
      next.ledger[oldUid].location = { kind: 'stash' };
    } else {
      return {
        ok: false,
        code: 'FULL',
        field: 'bagAndStashCapacity',
        required: 1,
        actual: 0,
        reason: '行囊与公共仓库已满，无法收纳换下的装备。',
      };
    }
  }

  // Apply charm placements if provided (pulling charms from stash into bag if needed)
  if (preset.charmPlacements) {
    for (const cp of preset.charmPlacements) {
      if (!nextSlot.bagUids.includes(cp.uid)) {
        if (next.account.sharedStashUids.includes(cp.uid)) {
          if (nextSlot.bagUids.length >= nextSlot.bagCapacity) {
            return {
              ok: false,
              code: 'FULL',
              field: 'bagCapacity',
              required: nextSlot.bagUids.length + 1,
              actual: nextSlot.bagCapacity,
              reason: '行囊空间不足以装入方案护身符。',
            };
          }
          next.account.sharedStashUids = next.account.sharedStashUids.filter(u => u !== cp.uid);
          nextSlot.bagUids.push(cp.uid);
          next.ledger[cp.uid].location = { kind: 'bag', slotId: params.slotId };
        }
      }
    }
    nextSlot.activeCharmPlacements = deepCloneV3(preset.charmPlacements);
  }

  const regSet = new Set(nextSlot.registeredPointTableHashes ?? []);
  regSet.add(targetPtHash);
  nextSlot.registeredPointTableHashes = [...regSet];

  // Validate route holding, S4 comprehensive rules, acyclic requirements & full snapshot integrity
  const routeLegality = validateRouteEquipmentLegalityV3({
    primaryMastery: nextSlot.primaryMastery,
    routeBranch: nextSlot.routeBranch,
    mutexNode: nextSlot.mutexNode,
    equippedUids: nextSlot.equippedUids,
    ledger: next.ledger,
    registry: params.registry,
  });
  if (!routeLegality.valid) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'equippedUids',
      required: 'legal_route_holding',
      actual: routeLegality.violations[0]?.code,
      reason: routeLegality.violations[0]?.detail ?? '方案装备握持不合法。',
    };
  }
  const s4Comp = validateComprehensiveSlotLoadoutV3({
    slot: nextSlot,
    ledger: next.ledger,
    registry: params.registry,
  });
  if (!s4Comp.valid && s4Comp.blockingErrors.length > 0) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: s4Comp.blockingErrors[0].field,
      required: 'valid_s4_loadout',
      actual: s4Comp.blockingErrors[0].code,
      reason: s4Comp.blockingErrors[0].detail,
    };
  }
  const reqRes = verifyAcyclicEquipmentRequirementsV3(nextSlot, next.ledger, params.registry);
  if (!reqRes.valid) {
    const badUids = reqRes.unsatisfiedItems.map(u => u.uid);
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'allocatedAttrs',
      required: 'acyclic_requirements_met',
      actual: badUids,
      reason: `切换后属性不足以穿戴装备：${badUids.join(', ')}`,
    };
  }

  next.rev += 1;
  const signed = signDomainSnapshotV3(next);
  const snapVal = validateDomainSnapshotV3(signed, {
    verifyChecksum: true,
    registry: params.registry,
  });
  if (isIntentFailureV3(snapVal)) {
    return snapVal;
  }

  // If live combat state exists, clamp vitals to `min(oldAbs, newCap)` while preserving cooldowns & negative ailments (`Q95`)
  if (params.liveCombatState) {
    const newCompiled = compileCharacterSnapshotV3(signed, params.slotId, params.registry);
    applySafeCombatPresetSwitchV3(params.liveCombatState, newCompiled);
    // Dismiss old incompatible summons above new cap; new units must be summoned normally (`新单位需正常召唤，不洗负状态`)
  }

  return {
    ok: true,
    snapshot: signed,
    goldCharged,
    usedFreeRespec,
    usedHellRegisteredFreeTable,
  };
}

// ==================== 2. Visual Tactics Engine (`<=16` Rows × `<=4` AND Conditions, `Q96–Q99`) ====================

export const MAX_TACTICS_ROWS_V3 = 16 as const;
export const MAX_CONDITIONS_PER_TACTIC_ROW_V3 = 4 as const;
export const TACTICS_IDLE_FORCE_EVAL_FRAMES_V3 = 25 as const;

const ALLOWED_TACTICS_FIELDS = new Set<TacticsConditionFieldV3>([
  'hp_pct',
  'mp_pct',
  'class_resource',
  'target_resist',
  'target_stacks',
  'target_count',
  'cooldown_frames',
  'scene',
  'alive_units',
  'marked',
]);

const ALLOWED_TACTICS_OPS = new Set<TacticsOperatorV3>(['<=', '>=', '=']);

const ALLOWED_TACTICS_ACTIONS = new Set<TacticsActionKindV3>([
  'P',
  'Q',
  'T',
  'U',
  'basic_attack',
  'potion_heal',
  'potion_mana',
  'potion_rejuv',
  'wait_1f',
]);

export function buildDefaultTacticsConfigForRouteV3(
  primaryMastery: MasteryIdV3,
  routeBranch: RouteBranchV3,
  posture: 'speed' | 'balanced' | 'survival' = 'balanced'
): SerializedTacticsConfigV3 {
  const emergencyHpPct = posture === 'survival' ? 40 : posture === 'speed' ? 20 : 25;
  const manaReserveRatio = posture === 'speed' ? 0.05 : 0.10;
  const hpFloorRatio = primaryMastery === 'zealot_penitent' && routeBranch === 'B' ? 0.15 : 0.25;

  const rows: TacticsRuleRowV3[] = [
    {
      rowId: 'row_1',
      enabled: true,
      conditions: [
        { field: 'cooldown_frames', subKey: 'U', op: '<=', value: 0 },
        { field: 'scene', op: '=', value: 'boss' },
      ],
      action: 'U',
      note: '首领战终极技就绪优先释放',
    },
    {
      rowId: 'row_2',
      enabled: true,
      conditions: [
        { field: 'cooldown_frames', subKey: 'T', op: '<=', value: 0 },
        { field: 'target_count', op: '>=', value: 2 },
      ],
      action: 'T',
      note: '多敌战术技能控场/增益',
    },
    {
      rowId: 'row_3',
      enabled: true,
      conditions: [{ field: 'target_count', op: '>=', value: posture === 'speed' ? 2 : 3 }],
      action: 'Q',
      note: '群怪优先核心消耗/范围技',
    },
    {
      rowId: 'row_4',
      enabled: true,
      conditions: [{ field: 'target_count', op: '>=', value: 1 }],
      action: 'P',
      note: '常规主攻产资源循环',
    },
  ];

  return {
    presetPosture: posture,
    emergencyHpPct,
    emergencyPotionKind: 'potion_heal',
    manaReserveRatio,
    hpFloorRatio,
    heatBandMin: primaryMastery === 'horadric_arcanist' ? 50 : undefined,
    heatBandMax: primaryMastery === 'horadric_arcanist' ? 57 : undefined,
    disableBasicAttack: false,
    mountedFifthOskillActionId: null,
    rows,
  };
}

export function validateTacticsConfigV3(
  cfg: unknown
): { ok: true; normalized: SerializedTacticsConfigV3 } | IntentFailureV3 {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'tacticsConfig',
      required: 'object',
      actual: cfg,
      reason: '战术配置必须为结构化对象（禁止脚本）。',
    };
  }
  const c = cfg as SerializedTacticsConfigV3;
  if (!Array.isArray(c.rows) || c.rows.length > MAX_TACTICS_ROWS_V3) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'tacticsConfig.rows',
      required: `array <= ${MAX_TACTICS_ROWS_V3}`,
      actual: Array.isArray(c.rows) ? c.rows.length : typeof c.rows,
      reason: `战术规则最多允许 ${MAX_TACTICS_ROWS_V3} 行。`,
    };
  }
  for (let i = 0; i < c.rows.length; i++) {
    const row = c.rows[i];
    if (!row || !Array.isArray(row.conditions) || row.conditions.length > MAX_CONDITIONS_PER_TACTIC_ROW_V3) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: `tacticsConfig.rows[${i}].conditions`,
        required: `<= ${MAX_CONDITIONS_PER_TACTIC_ROW_V3} AND conditions`,
        actual: row?.conditions?.length,
        reason: `第 ${i + 1} 行条件数超过上限 ${MAX_CONDITIONS_PER_TACTIC_ROW_V3}。`,
      };
    }
    if (!ALLOWED_TACTICS_ACTIONS.has(row.action)) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: `tacticsConfig.rows[${i}].action`,
        required: [...ALLOWED_TACTICS_ACTIONS],
        actual: row.action,
        reason: `第 ${i + 1} 行包含未授权动作 "${String(row.action)}"。`,
      };
    }
    for (let j = 0; j < row.conditions.length; j++) {
      const cl = row.conditions[j];
      if (!ALLOWED_TACTICS_FIELDS.has(cl.field) || !ALLOWED_TACTICS_OPS.has(cl.op)) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: `tacticsConfig.rows[${i}].conditions[${j}]`,
          required: 'whitelisted_field_and_operator',
          actual: cl,
          reason: `第 ${i + 1} 行条件 ${j + 1} 使用了白名单外的字段或运算符。`,
        };
      }
      if (typeof cl.value !== 'number' && typeof cl.value !== 'string') {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: `tacticsConfig.rows[${i}].conditions[${j}].value`,
          required: 'number|string',
          actual: typeof cl.value,
          reason: '条件阈值仅允许数字或枚举字符串。',
        };
      }
    }
  }
  return {
    ok: true,
    normalized: deepCloneV3({
      presetPosture: c.presetPosture ?? 'custom',
      emergencyHpPct: Math.max(0, Math.min(90, Number(c.emergencyHpPct ?? 25))),
      emergencyPotionKind: c.emergencyPotionKind === 'potion_rejuv' ? 'potion_rejuv' : 'potion_heal',
      manaReserveRatio: Math.max(0, Math.min(0.8, Number(c.manaReserveRatio ?? 0.1))),
      hpFloorRatio: Math.max(0.01, Math.min(0.8, Number(c.hpFloorRatio ?? 0.25))),
      heatBandMin: c.heatBandMin,
      heatBandMax: c.heatBandMax,
      disableBasicAttack: Boolean(c.disableBasicAttack),
      mountedFifthOskillActionId: c.mountedFifthOskillActionId ?? null,
      rows: c.rows,
    }),
  };
}

export interface TacticsRuntimeControllerV3 {
  config: SerializedTacticsConfigV3;
  potionsRemaining: { heal: number; mana: number; rejuv: number };
  potionCooldownReadyFrame: number;
  manualQueuedAction: TacticsActionKindV3 | null;
  consecutiveIdleFrames: number;
  forcedFallbackEvaluations: number;
  pausedNoOutputWarning: boolean;
  skipReasonCounts: Record<string, number>;
}

export function createTacticsRuntimeControllerV3(params: {
  config: SerializedTacticsConfigV3;
  potions?: { heal: number; mana: number; rejuv: number };
}): TacticsRuntimeControllerV3 {
  return {
    config: deepCloneV3(params.config),
    potionsRemaining: {
      heal: params.potions?.heal ?? 4,
      mana: params.potions?.mana ?? 4,
      rejuv: params.potions?.rejuv ?? 2,
    },
    potionCooldownReadyFrame: 0,
    manualQueuedAction: null,
    consecutiveIdleFrames: 0,
    forcedFallbackEvaluations: 0,
    pausedNoOutputWarning: false,
    skipReasonCounts: {},
  };
}

function recordSkipReason(rt: TacticsRuntimeControllerV3, reason: string): void {
  rt.skipReasonCounts[reason] = (rt.skipReasonCounts[reason] ?? 0) + 1;
}

function compareNumericOp(lhs: number, op: TacticsOperatorV3, rhs: number): boolean {
  if (op === '<=') return lhs <= rhs + 1e-9;
  if (op === '>=') return lhs + 1e-9 >= rhs;
  return Math.abs(lhs - rhs) <= 1e-6;
}

function evaluateSingleTacticsClauseV3(params: {
  clause: TacticsConditionClauseV3;
  state: CombatSimulationStateV3;
  frame: number;
  targetEnemy: EnemyCombatUnitV3 | null;
  aliveEnemies: readonly EnemyCombatUnitV3[];
}): boolean {
  const { clause, state, frame, targetEnemy, aliveEnemies } = params;
  const hero = state.hero;
  const c = hero.compiled;

  switch (clause.field) {
    case 'hp_pct': {
      const pct = (hero.currentLife / Math.max(1, c.maxLife)) * 100;
      return compareNumericOp(pct, clause.op, Number(clause.value));
    }
    case 'mp_pct': {
      const pct = (hero.currentMana / Math.max(1, c.maxMana)) * 100;
      return compareNumericOp(pct, clause.op, Number(clause.value));
    }
    case 'class_resource': {
      const rk = clause.subKey ?? 'fury';
      const val =
        rk === 'heat'
          ? hero.heat
          : rk === 'charge'
            ? hero.charges
            : rk === 'bone'
              ? hero.bone
              : rk === 'corpse'
                ? state.corpses.filter(cp => frame < cp.expireFrame).length
                : rk === 'ward'
                  ? hero.currentWard
                  : hero.fury;
      return compareNumericOp(val, clause.op, Number(clause.value));
    }
    case 'target_count':
      return compareNumericOp(aliveEnemies.length, clause.op, Number(clause.value));
    case 'alive_units': {
      const kind = clause.subKey ?? 'all';
      const count =
        kind === 'sentry'
          ? state.sentries.filter(s => frame < s.endFrame).length
          : kind === 'summon'
            ? state.summons.filter(u => u.currentLife > 0).length
            : state.summons.filter(u => u.currentLife > 0).length +
              state.sentries.filter(s => frame < s.endFrame).length +
              (state.mercenary?.alive ? 1 : 0);
      return compareNumericOp(count, clause.op, Number(clause.value));
    }
    case 'cooldown_frames': {
      const slotKey = (clause.subKey ?? 'U') as SkillSlotKeyV3;
      const routeActionId = `${c.primaryMastery}.${c.routeBranch}.${slotKey}`;
      const readyAt = hero.cooldownReadyByAction[routeActionId] ?? 0;
      const rem = Math.max(0, readyAt - frame);
      return compareNumericOp(rem, clause.op, Number(clause.value));
    }
    case 'scene': {
      const anyBoss = aliveEnemies.some(e => e.isBoss);
      const anyElite = aliveEnemies.some(e => e.isElite);
      const actualScene = anyBoss ? 'boss' : anyElite ? 'elite' : 'mob';
      if (clause.op === '=') return actualScene === String(clause.value);
      return false;
    }
    case 'target_resist': {
      // Missing target -> condition strictly false (`缺目标不满足`, AUTOMATION.md line 26)
      if (!targetEnemy) return false;
      const el = (clause.subKey as ElementV3) || 'phys';
      const idx = ELEMENT_INDEX_V3[el] ?? 0;
      return compareNumericOp(targetEnemy.defense.baseResPctPts[idx], clause.op, Number(clause.value));
    }
    case 'target_stacks': {
      if (!targetEnemy) return false;
      const stKey = clause.subKey ?? 'poison';
      const mods = inspectTargetAilmentModifiersV3(targetEnemy.ailments, frame);
      const dotEntries = Object.entries(targetEnemy.ailments.dotStacksBySource);
      const countDotKind = (k: string) =>
        dotEntries
          .filter(([key]) => key.endsWith(`::${k}`))
          .reduce((acc, [, arr]) => acc + arr.filter(st => frame < st.endFrame).length, 0);
      const shockCount = Object.values(targetEnemy.ailments.shockStacksByOwner).reduce(
        (acc, arr) => acc + arr.filter(st => frame < st.endFrame).length,
        0
      );
      const stacks =
        stKey === 'poison'
          ? countDotKind('poison')
          : stKey === 'bleed'
            ? countDotKind('bleed')
            : stKey === 'ignite'
              ? countDotKind('ignite')
              : stKey === 'freeze'
                ? mods.isFrozen
                  ? 1
                  : 0
                : stKey === 'shock'
                  ? shockCount
                  : 0;
      return compareNumericOp(stacks, clause.op, Number(clause.value));
    }
    case 'marked': {
      if (!targetEnemy) return false;
      const isMarked = frame < targetEnemy.markedUntilFrame ? 1 : 0;
      const want = clause.value === 'true' || clause.value === 1 ? 1 : 0;
      return compareNumericOp(isMarked, clause.op, want);
    }
  }
}

export type TacticsStepDecisionV3 =
  | { kind: 'drink_potion'; potionKind: 'potion_heal' | 'potion_mana' | 'potion_rejuv'; source: 'emergency' | 'manual' | 'rule'; rowId?: string }
  | { kind: 'wait_1f'; source: 'manual' | 'rule'; rowId?: string }
  | { kind: 'select_skill_slot'; slot: SkillSlotKeyV3; allowReserveDip: boolean; source: 'manual' | 'rule'; rowId?: string }
  | { kind: 'use_route_default'; allowReserveDip: boolean }
  | { kind: 'use_basic_attack' }
  | { kind: 'disable_attack_idle'; pausedWarning: boolean };

/**
 * Evaluates a single idle hero decision step per `AUTOMATION.md` §保存与执行 (`Q96–Q99`):
 *  1. Emergency rule (`默认血≤25%可用血药，紧急动作可动用储备但不得透支`)
 *  2. Manual one-shot queue (`手动排队一次，手动仍验条件与锁帧`)
 *  3. User rows `1..16` in order (first executable where all `<=4` AND clauses pass & reserve respected)
 *  4. Route default loop (respecting reserve unless `consecutiveIdleFrames >= 25` force-eval!)
 *  5. Basic attack OR explicit `disableBasicAttack` (raising `pausedNoOutputWarning = true` if no summon/sentry/merc/reflect exists!)
 */
export function evaluateTacticsDecisionStepV3(params: {
  rt: TacticsRuntimeControllerV3;
  state: CombatSimulationStateV3;
  frame: number;
  targetEnemy: EnemyCombatUnitV3 | null;
  aliveEnemies: readonly EnemyCombatUnitV3[];
  resolveSkillActionSpec?: (slot: SkillSlotKeyV3) => CombatActionSpecV3 | null;
}): TacticsStepDecisionV3 {
  const { rt, state, frame, targetEnemy, aliveEnemies } = params;
  const hero = state.hero;
  const c = hero.compiled;

  if (frame < hero.actionLockUntilFrame || hero.pendingWindup) {
    if (rt.manualQueuedAction) {
      recordSkipReason(rt, 'manual_blocked_by_frame_lock');
    }
    return { kind: 'wait_1f', source: 'rule' };
  }

  const canDrinkPotion = (pk: 'potion_heal' | 'potion_mana' | 'potion_rejuv'): boolean => {
    if (frame < rt.potionCooldownReadyFrame) return false;
    if (pk === 'potion_rejuv') return rt.potionsRemaining.rejuv > 0;
    if (pk === 'potion_mana') return rt.potionsRemaining.mana > 0;
    return rt.potionsRemaining.heal > 0;
  };

  const applyPotionImmediate = (pk: 'potion_heal' | 'potion_mana' | 'potion_rejuv') => {
    const antiHeal = inspectTargetAilmentModifiersV3(hero.ailments, frame).antiHealMultiplier;
    if (pk === 'potion_rejuv') {
      rt.potionsRemaining.rejuv -= 1;
      hero.currentLife = Math.min(c.maxLife, hero.currentLife + c.maxLife * 0.5 * antiHeal);
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + c.maxMana * 0.5);
    } else if (pk === 'potion_mana') {
      rt.potionsRemaining.mana -= 1;
      hero.currentMana = Math.min(c.maxMana, hero.currentMana + c.maxMana * 0.35);
    } else {
      rt.potionsRemaining.heal -= 1;
      hero.currentLife = Math.min(c.maxLife, hero.currentLife + c.maxLife * 0.35 * antiHeal);
    }
    rt.potionCooldownReadyFrame = frame + V3_FRAMES_PER_SECOND * 3; // 3s belt potion ICD
    rt.consecutiveIdleFrames = 0;
  };

  const canExecuteSkillSlot = (
    slotKey: SkillSlotKeyV3,
    allowReserveDip: boolean
  ): { ok: boolean; skipReason?: string } => {
    if (!targetEnemy) return { ok: false, skipReason: 'missing_target' };
    if (!c.primaryTree.slots[slotKey]?.unlocked) {
      return { ok: false, skipReason: `skill_${slotKey}_locked` };
    }
    const actionId = `${c.primaryMastery}.${c.routeBranch}.${slotKey}`;
    const cdReady = hero.cooldownReadyByAction[actionId] ?? 0;
    if (frame < cdReady) {
      return { ok: false, skipReason: `skill_${slotKey}_on_cooldown` };
    }
    const spec = params.resolveSkillActionSpec ? params.resolveSkillActionSpec(slotKey) : null;
    if (spec) {
      if (spec.requiresShield && !c.hasShieldEquipped) {
        return { ok: false, skipReason: `skill_${slotKey}_requires_shield` };
      }
      const costRed = Math.min(0.75, Math.max(0, c.playerCaps.costReductionRatio));
      const manaCost = (spec.costs?.mana ?? 0) * (1 - costRed);
      const lifeCost = (spec.costs?.life ?? 0) * (1 - costRed);
      const manaFloor = allowReserveDip ? 0 : c.maxMana * rt.config.manaReserveRatio;
      const lifeFloor = allowReserveDip ? 1 : Math.max(1, c.maxLife * rt.config.hpFloorRatio);
      if (manaCost > 0 && hero.currentMana - manaCost + 1e-9 < manaFloor) {
        return {
          ok: false,
          skipReason:
            hero.currentMana + 1e-9 < manaCost ? 'insufficient_mana_overdraft' : 'mana_below_reserve_floor',
        };
      }
      if (lifeCost > 0 && hero.currentLife - lifeCost + 1e-9 < lifeFloor) {
        return {
          ok: false,
          skipReason:
            hero.currentLife - lifeCost < 1 ? 'insufficient_life_1hp_floor' : 'life_below_reserve_floor',
        };
      }
    } else {
      // Conservative mana reserve check when spec omitted
      const manaFloor = allowReserveDip ? 0 : c.maxMana * rt.config.manaReserveRatio;
      if (!allowReserveDip && hero.currentMana < manaFloor) {
        return { ok: false, skipReason: 'mana_below_reserve_floor' };
      }
    }
    return { ok: true };
  };

  // 1. Emergency Rule (`默认血≤25%可用血药；紧急动作可动用储备但不得透支`)
  const hpPct = (hero.currentLife / Math.max(1, c.maxLife)) * 100;
  if (hpPct <= rt.config.emergencyHpPct + 1e-9) {
    const pref = rt.config.emergencyPotionKind;
    const chosenPot = canDrinkPotion(pref)
      ? pref
      : canDrinkPotion('potion_rejuv')
        ? 'potion_rejuv'
        : canDrinkPotion('potion_heal')
          ? 'potion_heal'
          : null;
    if (chosenPot) {
      applyPotionImmediate(chosenPot);
      return { kind: 'drink_potion', potionKind: chosenPot, source: 'emergency' };
    }
  }

  // 2. Manual One-Shot Queued Action (`手动排队一次；手动仍验条件与锁帧`)
  if (rt.manualQueuedAction) {
    const manualAct = rt.manualQueuedAction;
    rt.manualQueuedAction = null;
    if (manualAct === 'potion_heal' || manualAct === 'potion_mana' || manualAct === 'potion_rejuv') {
      if (canDrinkPotion(manualAct)) {
        applyPotionImmediate(manualAct);
        return { kind: 'drink_potion', potionKind: manualAct, source: 'manual' };
      }
      recordSkipReason(rt, `manual_${manualAct}_unavailable`);
    } else if (manualAct === 'wait_1f') {
      rt.consecutiveIdleFrames += 1;
      return { kind: 'wait_1f', source: 'manual' };
    } else if (manualAct === 'basic_attack') {
      if (targetEnemy) {
        rt.consecutiveIdleFrames = 0;
        return { kind: 'use_basic_attack' };
      }
      recordSkipReason(rt, 'manual_basic_attack_no_target');
    } else {
      const check = canExecuteSkillSlot(manualAct, true);
      if (check.ok) {
        rt.consecutiveIdleFrames = 0;
        return { kind: 'select_skill_slot', slot: manualAct, allowReserveDip: true, source: 'manual' };
      }
      recordSkipReason(rt, `manual_${check.skipReason ?? 'illegal'}`);
    }
  }

  // 25F consecutive idle guard (`连续空等25F强制评估保底`)
  const forceFallbackNow = rt.consecutiveIdleFrames >= TACTICS_IDLE_FORCE_EVAL_FRAMES_V3;
  if (forceFallbackNow) {
    rt.forcedFallbackEvaluations += 1;
    rt.consecutiveIdleFrames = 0;
  }

  // 3. User Condition Rows `1..16` (skipped on forced 25F idle fallback if a row kept looping `wait_1f`)
  for (const row of rt.config.rows) {
    if (!row.enabled) continue;
    if (forceFallbackNow && row.action === 'wait_1f') {
      recordSkipReason(rt, 'wait_1f_bypassed_by_25f_guard');
      continue;
    }
    const allMatch = row.conditions.every(cl =>
      evaluateSingleTacticsClauseV3({
        clause: cl,
        state,
        frame,
        targetEnemy,
        aliveEnemies,
      })
    );
    if (!allMatch) continue;

    if (row.action === 'wait_1f') {
      rt.consecutiveIdleFrames += 1;
      return { kind: 'wait_1f', source: 'rule', rowId: row.rowId };
    }
    if (row.action === 'potion_heal' || row.action === 'potion_mana' || row.action === 'potion_rejuv') {
      if (canDrinkPotion(row.action)) {
        applyPotionImmediate(row.action);
        return { kind: 'drink_potion', potionKind: row.action, source: 'rule', rowId: row.rowId };
      }
      recordSkipReason(rt, `${row.rowId}_potion_unavailable`);
      continue;
    }
    if (row.action === 'basic_attack') {
      if (rt.config.disableBasicAttack) {
        recordSkipReason(rt, `${row.rowId}_basic_attack_disabled`);
        continue;
      }
      if (!targetEnemy) {
        recordSkipReason(rt, `${row.rowId}_missing_target`);
        continue;
      }
      rt.consecutiveIdleFrames = 0;
      return { kind: 'use_basic_attack' };
    }
    const skCheck = canExecuteSkillSlot(row.action, false);
    if (skCheck.ok) {
      rt.consecutiveIdleFrames = 0;
      return {
        kind: 'select_skill_slot',
        slot: row.action,
        allowReserveDip: false,
        source: 'rule',
        rowId: row.rowId,
      };
    }
    recordSkipReason(rt, `${row.rowId}_${skCheck.skipReason ?? 'skipped'}`);
  }

  // 4. Route Default Loop & 5. Basic Attack / Disable-Attack Thorns & Mercenary Guard
  if (rt.config.disableBasicAttack) {
    const hasNonHeroOutputSource =
      hero.reflectPhysFlat > 0 ||
      state.summons.some(u => u.currentLife > 0) ||
      state.sentries.some(s => frame < s.endFrame) ||
      Boolean(state.mercenary?.alive);
    if (!hasNonHeroOutputSource) {
      rt.pausedNoOutputWarning = true;
      recordSkipReason(rt, 'no_output_source_paused_warning');
      return { kind: 'disable_attack_idle', pausedWarning: true };
    }
    rt.pausedNoOutputWarning = false;
    return { kind: 'disable_attack_idle', pausedWarning: false };
  }

  rt.consecutiveIdleFrames = 0;
  return { kind: 'use_route_default', allowReserveDip: forceFallbackNow };
}

// ==================== 3. Map Progression, Smart Selection & Authorized Fallback (`Q101`) ====================

export function createDefaultAutomationAuthV3(): OfflineAndMapAuthorizationV3 {
  return {
    autoEquipTier: 'assisted',
    mapMode: 'fixed',
    allowOnlineAdvance: false,
    allowOnlineFallback: false,
    allowOfflineAdvance: false,
    allowOfflineFallback: false,
    allowOfflineBasicSupplies: true,
    offlineBasicSupplyGoldCap: 5000,
    allowOfflineBoundaryAutoEquip: false,
    allowOfflineLootFilter: true,
    expertDangerAlertHpRatio: 0.25,
    expertLowerAlertAuthorized: false,
    authorizedSceneChallenges: {},
  };
}

/**
 * Evaluates post-wave / failure map transition (`AUTOMATION.md` line 21, `Q101`):
 *  - `fixed`: stays on current map
 *  - `advance`: moves +1 node ONLY when current node is cleared & settled
 *  - `smart`: compares authorized reachable nodes by score (ties stay on current map: `同分不动`)
 *  - Failure fallback (`连续2死、120秒无有效进展或补给见底`):
 *      * If `fallbackAuthorized`: applies carried-bag retreat penalty FIRST (`retreatWithExpeditionLossV3`),
 *        then moves to nearest cleared safe node (`D0` or `isWaypoint` in same or earlier act without crossing bosses!).
 *      * Otherwise: pauses with explicit reason!
 */
export function evaluateMapProgressionAndFallbackV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  mode: MapProgressionModeV3;
  fallbackAuthorized: boolean;
  advanceAuthorized: boolean;
  currentNodeClearedAndSettled: boolean;
  consecutiveDeaths: number;
  noProgressSeconds: number;
  suppliesExhausted: boolean;
  smartNodeScores?: Record<string, number>;
}): {
  action: 'stay' | 'advance_next' | 'smart_switch' | 'fallback_retreated' | 'paused_blocked';
  nextMapId: string;
  pauseReasonZh: string | null;
  snapshot: DomainSnapshotV3;
  lostStagingUids: string[];
} {
  const nextSnap = deepCloneV3(params.snapshot);
  const slot = nextSnap.slots[params.slotId];
  const curMapId = slot.currentMapId || 'D1';
  const curNode = MAP_NODE_BY_ID_V3[curMapId] ?? MAP_NODE_BY_ID_V3.D1;
  const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
  const clearedSet = new Set(slot.clearedNodesByDiff?.[diff] ?? []);

  // Check fallback triggers first (`连续2死、120秒无有效进展或补给见底`)
  const needsFallback =
    params.consecutiveDeaths >= 2 || params.noProgressSeconds >= 120 || params.suppliesExhausted;

  if (needsFallback) {
    const triggerText =
      params.consecutiveDeaths >= 2
        ? `连续死亡 ${params.consecutiveDeaths} 次`
        : params.noProgressSeconds >= 120
          ? `${params.noProgressSeconds} 秒无有效进展`
          : '腰带补给耗尽';

    if (!params.fallbackAuthorized) {
      return {
        action: 'paused_blocked',
        nextMapId: curMapId,
        pauseReasonZh: `${triggerText}（未授权自动回退，已安全驻停等待玩家处理）。`,
        snapshot: nextSnap,
        lostStagingUids: [],
      };
    }

    // Apply carried-bag / staging retreat loss penalty FIRST (`先应用携包与撤离代价，不能越过首领`)
    const lostOut = retreatWithExpeditionLossV3({ snapshot: nextSnap, slotId: params.slotId });
    // Find nearest cleared safe node <= current depth without crossing an uncleared boss
    let fallbackTarget = 'D0';
    for (let d = curNode.nodeNumber - 1; d >= 1; d--) {
      const candidate = MAP_NODES_D0_TO_D15_V3[d];
      if ((candidate.nodeNumber > 0 && candidate.nodeNumber % 3 === 2) && clearedSet.has(candidate.nodeId)) {
        fallbackTarget = candidate.nodeId;
        break;
      }
      // Do not cross backward/forward inconsistently across uncleared boss boundaries
    }
    slot.currentMapId = fallbackTarget;
    slot.atSafeZone = true;
    nextSnap.rev += 1;
    return {
      action: 'fallback_retreated',
      nextMapId: fallbackTarget,
      pauseReasonZh: null,
      snapshot: signDomainSnapshotV3(nextSnap),
      lostStagingUids: lostOut.lostItemUids,
    };
  }

  if (params.mode === 'advance' && params.advanceAuthorized && params.currentNodeClearedAndSettled) {
    if (curNode.nodeNumber < 15) {
      const nextNode = MAP_NODES_D0_TO_D15_V3[curNode.nodeNumber + 1];
      if (!slot.clearedNodesByDiff) slot.clearedNodesByDiff = {};
      const list = new Set(slot.clearedNodesByDiff[diff] ?? []);
      list.add(curNode.nodeId);
      slot.clearedNodesByDiff[diff] = [...list];
      slot.currentMapId = nextNode.nodeId;
      slot.atSafeZone = nextNode.nodeId === 'D0' || (nextNode.nodeNumber > 0 && nextNode.nodeNumber % 3 === 2);
      nextSnap.rev += 1;
      return {
        action: 'advance_next',
        nextMapId: nextNode.nodeId,
        pauseReasonZh: null,
        snapshot: signDomainSnapshotV3(nextSnap),
        lostStagingUids: [],
      };
    }
  }

  if (params.mode === 'smart' && params.smartNodeScores && params.currentNodeClearedAndSettled) {
    const curScore = params.smartNodeScores[curMapId] ?? 0;
    let bestId = curMapId;
    let bestScore = curScore;
    for (const node of MAP_NODES_D0_TO_D15_V3) {
      if (node.nodeNumber === 0) continue;
      // Only reachable & cleared/unlocked nodes (`智能只在可达且已授权图内比较，同分不动`)
      const reachable = node.nodeNumber === 1 || clearedSet.has(MAP_NODES_D0_TO_D15_V3[node.nodeNumber - 1].nodeId);
      if (!reachable) continue;
      const sc = params.smartNodeScores[node.nodeId];
      if (typeof sc === 'number' && sc > bestScore + 1e-9) {
        bestScore = sc;
        bestId = node.nodeId;
      }
    }
    if (bestId !== curMapId) {
      slot.currentMapId = bestId;
      nextSnap.rev += 1;
      return {
        action: 'smart_switch',
        nextMapId: bestId,
        pauseReasonZh: null,
        snapshot: signDomainSnapshotV3(nextSnap),
        lostStagingUids: [],
      };
    }
  }

  return {
    action: 'stay',
    nextMapId: curMapId,
    pauseReasonZh: null,
    snapshot: nextSnap,
    lostStagingUids: [],
  };
}

// ==================== 4. `PD3.1.<base64url>` Share Code Codec & Strict Security Validator (`Q112`, `X07`) ====================

export const SHARE_CODE_PREFIX_PD31_V3 = 'PD3.1.' as const;
export const SHARE_CODE_SCHEMA_VERSION_V3 = '3.1' as const;
export const SHARE_CODE_MAX_DECODED_BYTES_V3 = 16384 as const; // 16 KiB
export const SHARE_CODE_MAX_JSON_DEPTH_V3 = 6 as const;

export interface ShareCodePayloadPD31V3 {
  v: '3.1';
  pri: MasteryIdV3;
  sec: MasteryIdV3 | null;
  route: RouteBranchV3;
  secRoute: RouteBranchV3;
  node: MutexNodeChoiceV3;
  reqLevel: number;
  points: {
    attrs: { str: number; dex: number; vit: number; ene: number };
    pri: { P: number; Q: number; T: number; U: number };
    sec: { r: number; t: number; k: number };
  };
  goal: {
    objective: AutomationObjectiveV3;
    conversionMin: Vec6;
    resistMin: Vec6;
    reserve: number;
    hpFloor: number;
  };
  defIds: string[];
  tags: string[];
}

const SHARE_TOP_KEYS = new Set([
  'v',
  'pri',
  'sec',
  'route',
  'secRoute',
  'node',
  'reqLevel',
  'points',
  'goal',
  'defIds',
  'tags',
]);
const SHARE_POINTS_KEYS = new Set(['attrs', 'pri', 'sec']);
const SHARE_ATTR_KEYS = new Set(['str', 'dex', 'vit', 'ene']);
const SHARE_PRI_KEYS = new Set(['P', 'Q', 'T', 'U']);
const SHARE_SEC_KEYS = new Set(['r', 't', 'k']);
const SHARE_GOAL_KEYS = new Set(['objective', 'conversionMin', 'resistMin', 'reserve', 'hpFloor']);
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_OBJECTIVES = new Set<AutomationObjectiveV3>([
  'balanced',
  'xp',
  'clear',
  'boss',
  'safety',
  'challenge',
  'mf',
  'rune',
  'mi',
  'material',
]);

/** Pure Zero-DOM UTF-8 <-> Base64URL helpers */
function utf8EncodeBytesPure(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.codePointAt(i)!;
    if (cp > 0xffff) i++;
    if (cp <= 0x7f) {
      bytes.push(cp);
    } else if (cp <= 0x7ff) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp <= 0xffff) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return bytes;
}

function utf8DecodeBytesPure(bytes: readonly number[]): string | null {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if ((b0 & 0x80) === 0) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      if (i >= bytes.length) return null;
      const b1 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80) return null;
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 1 >= bytes.length) return null;
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 2 >= bytes.length) return null;
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
      const cp =
        ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      out += String.fromCodePoint(cp);
    } else {
      return null;
    }
  }
  return out;
}

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64UrlEncodeBytesPure(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64URL_ALPHABET[(n >> 18) & 63];
    out += B64URL_ALPHABET[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64URL_ALPHABET[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64URL_ALPHABET[n & 63];
  }
  return out;
}

function base64UrlDecodeBytesPure(b64u: string): number[] | null {
  const cleaned = b64u.replace(/=+$/, '');
  if (!/^[A-Za-z0-9\-_]*$/.test(cleaned)) return null;
  if (cleaned.length % 4 === 1) return null;
  const lookup: Record<string, number> = {};
  for (let i = 0; i < B64URL_ALPHABET.length; i++) lookup[B64URL_ALPHABET[i]] = i;

  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = lookup[cleaned[i]];
    const c1 = lookup[cleaned[i + 1]];
    const c2 = i + 2 < cleaned.length ? lookup[cleaned[i + 2]] : 0;
    const c3 = i + 3 < cleaned.length ? lookup[cleaned[i + 3]] : 0;
    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    bytes.push((n >> 16) & 0xff);
    if (i + 2 < cleaned.length) bytes.push((n >> 8) & 0xff);
    if (i + 3 < cleaned.length) bytes.push(n & 0xff);
  }
  return bytes;
}

/**
 * Raw JSON structural scanner that detects duplicate object keys (`拒重复键`),
 * prototype pollution keys (`__proto__`, `constructor`, `prototype`), and nesting depth `> maxDepth`
 * BEFORE or alongside `JSON.parse` (since standard `JSON.parse` silently overwrites duplicate keys!).
 */
function scanRawJsonSecurityV3(
  jsonText: string,
  maxDepth: number
): { ok: true } | { ok: false; code: string; detail: string } {
  let idx = 0;
  const len = jsonText.length;
  const skipWs = () => {
    while (idx < len && (jsonText[idx] === ' ' || jsonText[idx] === '\n' || jsonText[idx] === '\r' || jsonText[idx] === '\t')) {
      idx++;
    }
  };
  const readString = (): string => {
    idx++; // skip opening "
    let s = '';
    while (idx < len) {
      const ch = jsonText[idx++];
      if (ch === '"') return s;
      if (ch === '\\') {
        if (idx >= len) throw new Error('Unterminated escape');
        const esc = jsonText[idx++];
        if (esc === 'u') {
          const hex = jsonText.slice(idx, idx + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error('Bad unicode escape');
          s += String.fromCharCode(parseInt(hex, 16));
          idx += 4;
        } else {
          const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
          s += map[esc] ?? esc;
        }
      } else {
        s += ch;
      }
    }
    throw new Error('Unterminated string');
  };

  const parseValue = (depth: number): { ok: false; code: string; detail: string } | null => {
    if (depth > maxDepth) {
      return { ok: false, code: 'JSON_DEPTH_EXCEEDED', detail: `结构嵌套深度超过 ${maxDepth} 层上限。` };
    }
    skipWs();
    if (idx >= len) throw new Error('Unexpected EOF');
    const ch = jsonText[idx];
    if (ch === '{') {
      idx++;
      skipWs();
      if (idx < len && jsonText[idx] === '}') {
        idx++;
        return null;
      }
      const seenKeys = new Set<string>();
      while (idx < len) {
        skipWs();
        if (jsonText[idx] !== '"') throw new Error('Expected string key');
        const key = readString();
        if (FORBIDDEN_PROTO_KEYS.has(key)) {
          return { ok: false, code: 'PROTOTYPE_KEY_REJECTED', detail: `禁止包含原型污染键 "${key}"。` };
        }
        if (seenKeys.has(key)) {
          return { ok: false, code: 'DUPLICATE_KEY_REJECTED', detail: `禁止包含重复 JSON 键 "${key}"。` };
        }
        seenKeys.add(key);
        skipWs();
        if (jsonText[idx] !== ':') throw new Error('Expected :');
        idx++;
        const subErr = parseValue(depth + 1);
        if (subErr) return subErr;
        skipWs();
        if (jsonText[idx] === ',') {
          idx++;
          continue;
        }
        if (jsonText[idx] === '}') {
          idx++;
          return null;
        }
        throw new Error('Expected , or }');
      }
      throw new Error('Unterminated object');
    }
    if (ch === '[') {
      idx++;
      skipWs();
      if (idx < len && jsonText[idx] === ']') {
        idx++;
        return null;
      }
      while (idx < len) {
        const subErr = parseValue(depth + 1);
        if (subErr) return subErr;
        skipWs();
        if (jsonText[idx] === ',') {
          idx++;
          continue;
        }
        if (jsonText[idx] === ']') {
          idx++;
          return null;
        }
        throw new Error('Expected , or ]');
      }
      throw new Error('Unterminated array');
    }
    if (ch === '"') {
      readString();
      return null;
    }
    // primitive: true, false, null, number
    const start = idx;
    while (idx < len && !',]} \t\r\n'.includes(jsonText[idx])) idx++;
    if (idx === start) throw new Error('Invalid token');
    return null;
  };

  try {
    const err = parseValue(1);
    if (err) return err;
    skipWs();
    if (idx !== len) return { ok: false, code: 'TRAILING_GARBAGE', detail: 'JSON 末尾包含多余字符。' };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, code: 'MALFORMED_JSON', detail: e?.message || '非法 JSON 格式。' };
  }
}

export function encodeBuildShareCodePD31V3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
}): { shareCode: string; plainTextSummaryZh: string; payload: ShareCodePayloadPD31V3 } {
  const slot = params.snapshot.slots[params.slotId];
  const defIds = new Set<string>();
  const tags = new Set<string>([`${slot.primaryMastery}.${slot.routeBranch}`]);
  for (const uid of Object.values(slot.equippedUids)) {
    if (!uid) continue;
    const it = params.snapshot.ledger[uid];
    if (!it) continue;
    defIds.add(it.defId);
    const def = params.registry.byId.get(it.defId);
    for (const t of def?.tags ?? []) tags.add(t);
  }
  const goal =
    slot.activeGoalConfig ??
    buildDefaultRouteGoalV3({
      primaryMastery: slot.primaryMastery,
      routeBranch: slot.routeBranch,
      mutexNode: slot.mutexNode,
      difficulty: slot.unlockedDifficulty ?? 'normal',
    });

  const payload: ShareCodePayloadPD31V3 = {
    v: '3.1',
    pri: slot.primaryMastery,
    sec: slot.secondaryMastery,
    route: slot.routeBranch,
    secRoute: slot.secRouteBranch,
    node: slot.mutexNode,
    reqLevel: slot.level,
    points: {
      attrs: { ...slot.allocatedAttrs },
      pri: { ...slot.priHardRanks },
      sec: { ...slot.secHardRanks },
    },
    goal: {
      objective: goal.objective,
      conversionMin: [...goal.conversionMin] as Vec6,
      resistMin: [...goal.resistMin] as Vec6,
      reserve: goal.reserve,
      hpFloor: goal.hpFloor,
    },
    defIds: [...defIds].sort(compareCodePointsV3),
    tags: [...tags].sort(compareCodePointsV3).slice(0, 24),
  };

  const jsonStr = canonicalizeJsonV3(payload);
  const bytes = utf8EncodeBytesPure(jsonStr);
  const shareCode = `${SHARE_CODE_PREFIX_PD31_V3}${base64UrlEncodeBytesPure(bytes)}`;
  const plainTextSummaryZh = `[PerpetualDusk V3 构筑摘要 · 仅供阅读，不可作为可执行输入] Lv.${slot.level} ${slot.primaryMastery}.${slot.routeBranch} / 副:${slot.secondaryMastery ?? '无'} · 节点:${slot.mutexNode} · 目标:${goal.objective}`;

  return { shareCode, plainTextSummaryZh, payload };
}

export interface ShareCodeImportInspectionV3 {
  ok: true;
  payload: ShareCodePayloadPD31V3;
  previewOnlyGrantsZeroItemsOrPermissions: true;
  missingDefIdsInLocalInventory: string[];
  levelAndPointDeficit: {
    hasDeficit: boolean;
    canDirectlyApplyPoints: boolean;
    missingHeroLevels: number;
    missingAttributePoints: number;
    missingPrimarySkillPoints: number;
    missingSecondarySkillPoints: number;
  };
  /** Confirmation creates ONLY a target `SerializedBuildGoalV3` draft (`确认也只新建目标草稿`) */
  draftGoalToCreateOnConfirm: SerializedBuildGoalV3;
}

export function decodeAndValidateBuildShareCodePD31V3(params: {
  rawShareString: string;
  registry: DefinitionRegistryV3;
  localSnapshot?: DomainSnapshotV3 | null;
  localSlotId?: string | null;
}): ShareCodeImportInspectionV3 | { ok: false; rejectCode: string; reasonZh: string } {
  const raw = String(params.rawShareString ?? '').trim();
  if (!raw) {
    return { ok: false, rejectCode: 'EMPTY_SHARE_CODE', reasonZh: '分享码不能为空。' };
  }
  // Plain text summaries explicitly rejected as executable input (`纯文本摘要不作可执行输入`)
  if (raw.startsWith('[PerpetualDusk')) {
    return {
      ok: false,
      rejectCode: 'PLAIN_TEXT_SUMMARY_NOT_EXECUTABLE',
      reasonZh: '纯文本构筑摘要仅供阅读，不能作为导入码执行。',
    };
  }
  // Reject legacy V2 share prefixes (`X07: 16旧分享拒绝`)
  if (/^(PD1\.|PD2\.|V2:|SANCTUARY_V2|CHRONICLE_V2)/i.test(raw)) {
    return {
      ok: false,
      rejectCode: 'LEGACY_SHARE_CODE_REJECTED',
      reasonZh: '旧版（V1/V2）分享码已停用，已被拒绝导入。',
    };
  }
  // Check future incompatible prefix (`PD4.`, `PD3.2.`, etc. `X07: 未来版本拒绝`)
  const prefixMatch = raw.match(/^PD(\d+\.\d+)\.(.*)$/s);
  if (!prefixMatch) {
    return {
      ok: false,
      rejectCode: 'INVALID_SHARE_PREFIX',
      reasonZh: '分享码缺少合法的 PD3.1. 版本前缀。',
    };
  }
  if (prefixMatch[1] !== SHARE_CODE_SCHEMA_VERSION_V3) {
    const verNum = parseFloat(prefixMatch[1]);
    return {
      ok: false,
      rejectCode: verNum > 3.1 ? 'FUTURE_VERSION_REJECTED' : 'INCOMPATIBLE_VERSION_REJECTED',
      reasonZh: `分享码版本 PD${prefixMatch[1]} 与当前 V3 (PD3.1) 不兼容。`,
    };
  }

  const b64Part = prefixMatch[2];
  // Quick encoded-size upper-bound check before decoding huge strings (`X07: 超长码拒绝`)
  if (b64Part.length > Math.ceil((SHARE_CODE_MAX_DECODED_BYTES_V3 * 4) / 3) + 8) {
    return {
      ok: false,
      rejectCode: 'PAYLOAD_EXCEEDS_16KIB',
      reasonZh: '分享码体积超过 16KiB 安全上限，已拒绝解析。',
    };
  }
  const bytes = base64UrlDecodeBytesPure(b64Part);
  if (!bytes) {
    return { ok: false, rejectCode: 'INVALID_BASE64URL', reasonZh: '分享码 Base64URL 编码损坏。' };
  }
  if (bytes.length > SHARE_CODE_MAX_DECODED_BYTES_V3) {
    return {
      ok: false,
      rejectCode: 'PAYLOAD_EXCEEDS_16KIB',
      reasonZh: `分享码解码后 ${bytes.length} 字节，超过 16KiB 上限。`,
    };
  }

  const jsonStr = utf8DecodeBytesPure(bytes);
  if (jsonStr === null) {
    return { ok: false, rejectCode: 'INVALID_UTF8', reasonZh: '分享码包含非法 UTF-8 字节序列。' };
  }

  const secScan = scanRawJsonSecurityV3(jsonStr, SHARE_CODE_MAX_JSON_DEPTH_V3);
  if (secScan.ok === false) {
    return { ok: false, rejectCode: secScan.code, reasonZh: secScan.detail };
  }

  const parsed = JSON.parse(jsonStr) as Record<string, any>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, rejectCode: 'ROOT_NOT_OBJECT', reasonZh: '分享码根节点必须为对象。' };
  }

  const checkExactKeys = (obj: Record<string, any>, allowed: Set<string>, label: string) => {
    for (const k of Object.keys(obj)) {
      if (!allowed.has(k)) {
        return {
          ok: false as const,
          rejectCode: 'UNKNOWN_OR_FORBIDDEN_KEY',
          reasonZh: `${label} 包含未授权字段 "${k}"（严禁携带 UID、脚本、权限或战利品）。`,
        };
      }
    }
    for (const reqK of allowed) {
      if (!(reqK in obj)) {
        return {
          ok: false as const,
          rejectCode: 'MISSING_REQUIRED_KEY',
          reasonZh: `${label} 缺少必填字段 "${reqK}"。`,
        };
      }
    }
    return null;
  };

  const topErr = checkExactKeys(parsed, SHARE_TOP_KEYS, 'root');
  if (topErr) return topErr;
  if (parsed.v !== '3.1') {
    return {
      ok: false,
      rejectCode:
        typeof parsed.v === 'string' && parseFloat(parsed.v) > 3.1
          ? 'FUTURE_VERSION_REJECTED'
          : 'INCOMPATIBLE_VERSION_REJECTED',
      reasonZh: `内部版本号 "${String(parsed.v)}" 不兼容。`,
    };
  }
  if (!MASTERY_ORDER_V3.includes(parsed.pri)) {
    return { ok: false, rejectCode: 'ILLEGAL_ENUM', reasonZh: '非法主专精枚举。' };
  }
  if (parsed.sec !== null && (!MASTERY_ORDER_V3.includes(parsed.sec) || parsed.sec === parsed.pri)) {
    return { ok: false, rejectCode: 'ILLEGAL_ENUM', reasonZh: '非法或同修副专精枚举。' };
  }
  if ((parsed.route !== 'A' && parsed.route !== 'B') || (parsed.secRoute !== 'A' && parsed.secRoute !== 'B')) {
    return { ok: false, rejectCode: 'ILLEGAL_ENUM', reasonZh: '非法路线分支枚举。' };
  }
  if (parsed.node !== 'none' && parsed.node !== 'L' && parsed.node !== 'R') {
    return { ok: false, rejectCode: 'ILLEGAL_ENUM', reasonZh: '非法互斥节点枚举。' };
  }
  if (!Number.isInteger(parsed.reqLevel) || parsed.reqLevel < 1 || parsed.reqLevel > MAX_HERO_LEVEL_V3) {
    return { ok: false, rejectCode: 'OUT_OF_BOUNDS', reasonZh: '角色需求等级越界（1..99）。' };
  }

  if (!parsed.points || typeof parsed.points !== 'object' || Array.isArray(parsed.points)) {
    return { ok: false, rejectCode: 'ILLEGAL_POINTS', reasonZh: 'points 结构非法。' };
  }
  const ptErr = checkExactKeys(parsed.points, SHARE_POINTS_KEYS, 'points');
  if (ptErr) return ptErr;
  const attrErr = checkExactKeys(parsed.points.attrs ?? {}, SHARE_ATTR_KEYS, 'points.attrs');
  if (attrErr) return attrErr;
  const priErr = checkExactKeys(parsed.points.pri ?? {}, SHARE_PRI_KEYS, 'points.pri');
  if (priErr) return priErr;
  const secErr = checkExactKeys(parsed.points.sec ?? {}, SHARE_SEC_KEYS, 'points.sec');
  if (secErr) return secErr;

  const budgetAtReqLvl = calcLevelPointBudgetV3(parsed.reqLevel);
  const { str, dex, vit, ene } = parsed.points.attrs;
  if (
    ![str, dex, vit, ene].every(n => Number.isInteger(n) && n >= 0) ||
    str + dex + vit + ene > budgetAtReqLvl.attributePointsMax
  ) {
    return { ok: false, rejectCode: 'OUT_OF_BOUNDS', reasonZh: '分享码属性点数越界。' };
  }
  try {
    const priTree = resolvePrimarySkillTreeV3(parsed.reqLevel, parsed.points.pri, {}, parsed.node);
    resolveSecondaryPoolV3(
      parsed.reqLevel,
      parsed.pri,
      parsed.reqLevel >= 10 ? parsed.sec : null,
      parsed.secRoute,
      parsed.points.sec,
      priTree.totalHardPoints
    );
  } catch (e: any) {
    return { ok: false, rejectCode: 'OUT_OF_BOUNDS', reasonZh: e?.message || '分享码技能点数或门槛不合法。' };
  }

  const goalErr = checkExactKeys(parsed.goal ?? {}, SHARE_GOAL_KEYS, 'goal');
  if (goalErr) return goalErr;
  if (!ALLOWED_OBJECTIVES.has(parsed.goal.objective)) {
    return { ok: false, rejectCode: 'ILLEGAL_ENUM', reasonZh: '非法挂机目标枚举。' };
  }
  for (const vecKey of ['conversionMin', 'resistMin'] as const) {
    const arr = parsed.goal[vecKey];
    if (!Array.isArray(arr) || arr.length !== 6 || !arr.every(v => typeof v === 'number' && Number.isFinite(v) && v >= -100 && v <= 100)) {
      return { ok: false, rejectCode: 'OUT_OF_BOUNDS', reasonZh: `goal.${vecKey} 向量越界。` };
    }
  }
  if (
    typeof parsed.goal.reserve !== 'number' ||
    parsed.goal.reserve < 0 ||
    parsed.goal.reserve > 0.9 ||
    typeof parsed.goal.hpFloor !== 'number' ||
    parsed.goal.hpFloor < 0 ||
    parsed.goal.hpFloor > 0.95
  ) {
    return { ok: false, rejectCode: 'OUT_OF_BOUNDS', reasonZh: 'goal.reserve 或 hpFloor 越界。' };
  }

  if (
    !Array.isArray(parsed.defIds) ||
    parsed.defIds.length > 32 ||
    !parsed.defIds.every((id: unknown) => typeof id === 'string' && params.registry.byId.has(id))
  ) {
    return {
      ok: false,
      rejectCode: 'UNKNOWN_DEFINITION_ID',
      reasonZh: '分享码包含未知或非法的物品/技能定义 ID（严禁传入实例 UID）。',
    };
  }
  if (
    !Array.isArray(parsed.tags) ||
    parsed.tags.length > 32 ||
    !parsed.tags.every((t: unknown) => typeof t === 'string' && t.length <= 48)
  ) {
    return { ok: false, rejectCode: 'ILLEGAL_TAGS', reasonZh: 'tags 列表不合法。' };
  }

  const payload = parsed as ShareCodePayloadPD31V3;

  // Compare against local character & inventory if provided (`提示缺件和替代；不足级显示缺点数，不应用`)
  const ownedDefIds = new Set<string>();
  let localLevel = payload.reqLevel;
  if (params.localSnapshot) {
    for (const it of Object.values(params.localSnapshot.ledger)) {
      if (!it.flags.frozenHeritage) ownedDefIds.add(it.defId);
    }
    const localSlot = params.localSlotId ? params.localSnapshot.slots[params.localSlotId] : null;
    if (localSlot) localLevel = localSlot.level;
  }

  const missingDefs = params.localSnapshot
    ? payload.defIds.filter(id => !ownedDefIds.has(id))
    : [...payload.defIds];

  const localBudget = calcLevelPointBudgetV3(localLevel);
  const reqAttrSum = str + dex + vit + ene;
  const reqPriSum =
    payload.points.pri.P + payload.points.pri.Q + payload.points.pri.T + payload.points.pri.U;
  const reqSecSum = payload.points.sec.r + payload.points.sec.t + payload.points.sec.k;

  const missingHeroLevels = Math.max(0, payload.reqLevel - localLevel);
  const missingAttributePoints = Math.max(0, reqAttrSum - localBudget.attributePointsMax);
  const missingPrimarySkillPoints = Math.max(0, reqPriSum - localBudget.primaryPoolMax);
  const missingSecondarySkillPoints = Math.max(0, reqSecSum - localBudget.secondaryPoolMax);
  const hasDeficit =
    missingHeroLevels > 0 ||
    missingAttributePoints > 0 ||
    missingPrimarySkillPoints > 0 ||
    missingSecondarySkillPoints > 0;

  const baseGoal = buildDefaultRouteGoalV3({
    primaryMastery: payload.pri,
    routeBranch: payload.route,
    mutexNode: payload.node,
  });
  const draftGoalToCreateOnConfirm: SerializedBuildGoalV3 = {
    ...baseGoal,
    objective: payload.goal.objective,
    conversionMin: [...payload.goal.conversionMin] as Vec6,
    resistMin: [...payload.goal.resistMin] as Vec6,
    reserve: payload.goal.reserve,
    hpFloor: payload.goal.hpFloor,
    isManualOverride: true,
  };

  return {
    ok: true,
    payload,
    previewOnlyGrantsZeroItemsOrPermissions: true,
    missingDefIdsInLocalInventory: missingDefs,
    levelAndPointDeficit: {
      hasDeficit,
      canDirectlyApplyPoints: false, // Confirmation ONLY creates a target BuildGoal draft (`确认也只新建目标草稿`)
      missingHeroLevels,
      missingAttributePoints,
      missingPrimarySkillPoints,
      missingSecondarySkillPoints,
    },
    draftGoalToCreateOnConfirm,
  };
}
