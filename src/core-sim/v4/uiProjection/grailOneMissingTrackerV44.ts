/**
 * PerpetualDusk V4.4 (`v4.4.0.4` · V4.4-M04) · Holy Grail "1-Missing Completion" Top Tracker
 * & Authentic Drop Waypoint / Targeted-Loot Node Resolver (§5.5.3).
 */

import type { ClassIdV4, DifficultyTierV4 } from '../contracts/index.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  getEndgameCatalogEntryByIdV41,
  type UnifiedEndgameCatalogEntryV41,
} from '../itemization/catalogUniquesAndSetsV41.js';
import { ALL_18_THREE_PIECE_SETS_V41 } from '../itemization/sets18ThreePieceV41.js';
import {
  findWaypointSourcesByMiCatalogIdV42,
  isWaypointUnlockedForSlotV42,
  WAYPOINT_HUNT_ZONES_V42,
} from '../hostSession/waypointAndRealmCatalogV42.js';

export interface GrailOneMissingTargetV44 {
  readonly kind: 'three_piece_set' | 'mastery_collection' | 'mi_grand_completion' | 'full_grail_completion';
  readonly groupId: string;
  readonly groupTitleZh: string;
  readonly ownedCount: number;
  readonly totalCount: number;
  readonly isActiveClassMatch: boolean;
  readonly isActiveMasteryMatch: boolean;
  readonly missingCatalogId: string;
  readonly missingItemLabelZh: string;
  readonly missingRarity: UnifiedEndgameCatalogEntryV41['rarity'];
  readonly minDifficulty: DifficultyTierV4;
  readonly minAreaLevel: number;
  readonly acquisitionSourceZh: string;
  readonly recommendedWaypointId: string;
  readonly recommendedWaypointLabelZh: string;
  readonly recommendedAct: 1 | 2 | 3 | 4 | 5;
  readonly recommendedDifficulty: 'normal' | 'nightmare' | 'hell';
  readonly targetMonsterOrSourceZh: string;
  readonly waypointUnlockedNow: boolean;
  readonly unlockHintZh: string;
}

function collectDiscoveredAndOwnedCatalogIdsV44(
  session: Pick<V41SessionState, 'grail' | 'equippedBySlot' | 'mercEquippedBySlot' | 'inventory' | 'stash'>,
): Set<string> {
  const set = new Set<string>(session.grail.discoveredCatalogIds);
  const addFrom = (it: { catalogRefId?: string } | undefined) => {
    if (it?.catalogRefId) set.add(it.catalogRefId);
  };
  for (const it of Object.values(session.equippedBySlot)) addFrom(it);
  for (const it of Object.values(session.mercEquippedBySlot)) addFrom(it);
  for (const it of session.inventory) addFrom(it);
  for (const it of session.stash ?? []) addFrom(it);
  return set;
}

const DIFF_RANK_V44: Readonly<Record<'normal' | 'nightmare' | 'hell', number>> = {
  normal: 0,
  nightmare: 1,
  hell: 2,
};

function normalizeHostDifficultyV44(hostSlot?: unknown): 'normal' | 'nightmare' | 'hell' | null {
  const raw = (hostSlot as { difficulty?: string } | null | undefined)?.difficulty;
  if (raw === 'hell' || raw === 'torment') return 'hell';
  if (raw === 'nightmare') return 'nightmare';
  if (raw === 'normal') return 'normal';
  return null;
}

export function resolveBestDropWaypointForEntryV44(
  entry: UnifiedEndgameCatalogEntryV41,
  hostSlot?: unknown,
): {
  readonly waypointId: string;
  readonly waypointLabelZh: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly recommendedDifficulty: 'normal' | 'nightmare' | 'hell';
  readonly targetMonsterOrSourceZh: string;
  readonly unlockedNow: boolean;
  readonly unlockHintZh: string;
} {
  const minRecDiff: 'normal' | 'nightmare' | 'hell' =
    entry.minDifficulty === 'hell' || entry.minDifficulty === 'torment'
      ? 'hell'
      : entry.minDifficulty === 'nightmare'
        ? 'nightmare'
        : 'normal';
  const curDiff = normalizeHostDifficultyV44(hostSlot);
  const preferCurDiff = curDiff !== null && DIFF_RANK_V44[curDiff] >= DIFF_RANK_V44[minRecDiff];

  if (entry.rarity === 'monster_infrequent') {
    const miSources = findWaypointSourcesByMiCatalogIdV42(entry.catalogId);
    if (miSources.length > 0) {
      const src = miSources[0];
      const diffPick: 'normal' | 'nightmare' | 'hell' =
        preferCurDiff && curDiff && src.eligibleByDifficulty[curDiff]
          ? curDiff
          : src.eligibleByDifficulty[minRecDiff]
            ? minRecDiff
            : src.eligibleByDifficulty.nightmare
              ? 'nightmare'
              : 'hell';
      const unlock = isWaypointUnlockedForSlotV42(hostSlot, src.waypointId, diffPick);
      return {
        waypointId: src.waypointId,
        waypointLabelZh: `第${src.act}幕 · ${src.waypointLabel}`,
        act: src.act,
        recommendedDifficulty: diffPick,
        targetMonsterOrSourceZh: `${src.targetName}（定向特绿 85% 锁定池 · 区域等级 ≥${entry.minAreaLevel}）`,
        unlockedNow: unlock.unlocked,
        unlockHintZh: unlock.reason,
      };
    }
  }

  const recDiff: 'normal' | 'nightmare' | 'hell' = preferCurDiff && curDiff ? curDiff : minRecDiff;

  const actMatch = /第\s*([1-5])\s*[幕章]/.exec(entry.acquisitionSource);
  const preferredAct = actMatch ? (Math.min(5, Math.max(1, Number(actMatch[1]))) as 1 | 2 | 3 | 4 | 5) : null;
  const candidates = WAYPOINT_HUNT_ZONES_V42.filter((wp) => {
    const wpLvl = wp.levels[recDiff];
    return wpLvl >= entry.minAreaLevel && (preferredAct === null || wp.act === preferredAct);
  });
  const fallbackPool =
    candidates.length > 0
      ? candidates
      : WAYPOINT_HUNT_ZONES_V42.filter((wp) => wp.levels[recDiff] >= entry.minAreaLevel);
  const picked =
    fallbackPool.sort((a, b) => (b.boss ? 1 : 0) - (a.boss ? 1 : 0) || a.levels[recDiff] - b.levels[recDiff])[0] ??
    WAYPOINT_HUNT_ZONES_V42[WAYPOINT_HUNT_ZONES_V42.length - 1];
  const unlock = isWaypointUnlockedForSlotV42(hostSlot, picked.waypointId, recDiff);
  const diffZh = recDiff === 'hell' ? '地狱' : recDiff === 'nightmare' ? '噩梦' : '普通';
  return {
    waypointId: picked.waypointId,
    waypointLabelZh: `第${picked.act}幕 · ${picked.label}`,
    act: picked.act,
    recommendedDifficulty: recDiff,
    targetMonsterOrSourceZh: `${diffZh} Lv.${picked.levels[recDiff]}（要求 ${diffZh} 区域等级 ≥${entry.minAreaLevel} · ${entry.acquisitionSource}）`,
    unlockedNow: unlock.unlocked,
    unlockHintZh: unlock.reason,
  };
}

function buildTargetRecordV44(params: {
  readonly kind: GrailOneMissingTargetV44['kind'];
  readonly groupId: string;
  readonly groupTitleZh: string;
  readonly ownedCount: number;
  readonly totalCount: number;
  readonly entry: UnifiedEndgameCatalogEntryV41;
  readonly activeClassId: ClassIdV4;
  readonly activeMasteryId: string;
  readonly hostSlot?: unknown;
}): GrailOneMissingTargetV44 {
  const wp = resolveBestDropWaypointForEntryV44(params.entry, params.hostSlot);
  return {
    kind: params.kind,
    groupId: params.groupId,
    groupTitleZh: params.groupTitleZh,
    ownedCount: params.ownedCount,
    totalCount: params.totalCount,
    isActiveClassMatch: params.entry.classId === params.activeClassId,
    isActiveMasteryMatch: params.entry.targetMasteries.includes(params.activeMasteryId),
    missingCatalogId: params.entry.catalogId,
    missingItemLabelZh: params.entry.label,
    missingRarity: params.entry.rarity,
    minDifficulty: params.entry.minDifficulty,
    minAreaLevel: params.entry.minAreaLevel,
    acquisitionSourceZh: params.entry.acquisitionSource,
    recommendedWaypointId: wp.waypointId,
    recommendedWaypointLabelZh: wp.waypointLabelZh,
    recommendedAct: wp.act,
    recommendedDifficulty: wp.recommendedDifficulty,
    targetMonsterOrSourceZh: wp.targetMonsterOrSourceZh,
    waypointUnlockedNow: wp.unlockedNow,
    unlockHintZh: wp.unlockHintZh,
  };
}

function appendOneMissingSetsAndMasteriesV44(
  targets: GrailOneMissingTargetV44[],
  owned: ReadonlySet<string>,
  activeClassId: ClassIdV4,
  activeMasteryId: string,
  hostSlot?: unknown,
): void {
  for (const s of ALL_18_THREE_PIECE_SETS_V41) {
    const missingPieces = s.pieces.filter((p) => !owned.has(p.catalogId));
    if (missingPieces.length !== 1) continue;
    const entry = getEndgameCatalogEntryByIdV41(missingPieces[0].catalogId);
    if (!entry) continue;
    targets.push(
      buildTargetRecordV44({
        kind: 'three_piece_set', groupId: s.setId, groupTitleZh: `套装 2/3 差 1 件圆满 · 【${s.setLabel}】`,
        ownedCount: 2, totalCount: 3, entry, activeClassId, activeMasteryId, hostSlot,
      }),
    );
  }
  const masteries = Array.from(new Set(ALL_144_ENDGAME_CATALOG_ITEMS_V41.flatMap((e) => e.targetMasteries)));
  for (const mId of masteries) {
    const pool = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => e.targetMasteries.includes(mId));
    const missing = pool.filter((e) => !owned.has(e.catalogId));
    if (missing.length !== 1) continue;
    targets.push(
      buildTargetRecordV44({
        kind: 'mastery_collection', groupId: `mastery:${mId}`,
        groupTitleZh: `${mId} 专精图鉴差 1 件圆满（${pool.length - 1}/${pool.length}）`,
        ownedCount: pool.length - 1, totalCount: pool.length, entry: missing[0], activeClassId, activeMasteryId, hostSlot,
      }),
    );
  }
}

export function evaluateGrailOneMissingTrackerV44(params: {
  readonly session: Pick<
    V41SessionState,
    'build' | 'grail' | 'equippedBySlot' | 'mercEquippedBySlot' | 'inventory' | 'stash'
  >;
  readonly hostSlot?: unknown;
}): readonly GrailOneMissingTargetV44[] {
  const owned = collectDiscoveredAndOwnedCatalogIdsV44(params.session);
  const activeClassId = params.session.build.primaryClassId;
  const activeMasteryId = params.session.build.primaryMasteryId;
  const targets: GrailOneMissingTargetV44[] = [];
  appendOneMissingSetsAndMasteriesV44(targets, owned, activeClassId, activeMasteryId, params.hostSlot);

  // 3. 18 Monster Infrequents at 17/18
  const allMis = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => e.rarity === 'monster_infrequent');
  const missingMis = allMis.filter((e) => !owned.has(e.catalogId));
  if (missingMis.length === 1) {
    targets.push(
      buildTargetRecordV44({
        kind: 'mi_grand_completion',
        groupId: 'all_18_mi',
        groupTitleZh: `${allMis.length} 专属特绿差 1 件大圆满（${allMis.length - 1}/${allMis.length}）`,
        ownedCount: allMis.length - 1,
        totalCount: allMis.length,
        entry: missingMis[0],
        activeClassId,
        activeMasteryId,
        hostSlot: params.hostSlot,
      }),
    );
  }

  // 4. Full 160 Grail at 159/160
  const missingAll = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => !owned.has(e.catalogId));
  if (missingAll.length === 1) {
    targets.push(
      buildTargetRecordV44({
        kind: 'full_grail_completion',
        groupId: 'full_160_grail',
        groupTitleZh: `永恒圣杯总图鉴差 1 件大圆满（${ALL_144_ENDGAME_CATALOG_ITEMS_V41.length - 1}/${ALL_144_ENDGAME_CATALOG_ITEMS_V41.length}）`,
        ownedCount: ALL_144_ENDGAME_CATALOG_ITEMS_V41.length - 1,
        totalCount: ALL_144_ENDGAME_CATALOG_ITEMS_V41.length,
        entry: missingAll[0],
        activeClassId,
        activeMasteryId,
        hostSlot: params.hostSlot,
      }),
    );
  }

  return targets.sort((a, b) => {
    const rank = (x: GrailOneMissingTargetV44) =>
      (x.kind === 'full_grail_completion' ? 100 : 0) +
      (x.isActiveMasteryMatch ? 40 : 0) +
      (x.isActiveClassMatch ? 20 : 0) +
      (x.kind === 'three_piece_set' ? 10 : 0) +
      (x.waypointUnlockedNow ? 5 : 0);
    return rank(b) - rank(a);
  });
}
