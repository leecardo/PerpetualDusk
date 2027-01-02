import { ensureSlotDifficultyFields } from '../../formulas/statsAndPierce.js';
import { renderAll, showToast, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { isEquipmentStorageFullV41 } from '../itemization/index.js';
import { flushCoalescedOnlineWavesNowV43 } from './onlineWaveCoalescerV43.js';
import {
  convertSlotBeltDifficultyRemainderV491,
  isAtD0CampMusterV491,
  musterSlotBeltAtCampV491,
  projectSlotBeltToCombatV491,
} from './beltPersistenceV491.js';
import { startNewExpeditionDagRunV491 } from './expeditionBossAndRepeatV491.js';
import { bumpSlotNavEpochV48 } from './onlineWaveProgressV45.js';
import { calcLevelXpEfficiencyV4, generate15LayerDagV4, nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import { extractBagToStash, spawnWaveForCurrentNode } from './shellLiveActionsV4.js';
import { AutoCruiseCore } from './shellStage7And8FacadeV4.js';
import {
  depositAllUnlockedToV41StashFromHostV4,
  getRegisteredV41SessionForHostV4,
  resolveEffectiveZoneAndDropLevelsV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import {
  getWaypointByIdV42,
  isWaypointUnlockedForSlotV42,
  resolveUnlockedActsForSlotV42,
  WAYPOINT_HUNT_ZONES_V42,
} from './waypointAndRealmCatalogV42.js';
import { realmNavigationBlockedV42 } from './realmLiveRuntimeV42.js';
import { invalidateLiveOfflineV42 } from './offlineLiveRuntimeV42.js';

export function prepareHostNavigationTurnV43(notifyToast = true): boolean {
  flushCoalescedOnlineWavesNowV43();
  return !realmNavigationBlockedV42(notifyToast);
}

function isCombatDepartureBlockedByFullStorageV43(): boolean {
  const v41 = getRegisteredV41SessionForHostV4();
  if (v41 && isEquipmentStorageFullV41(v41.getSession())) {
    showToast('随身行囊(48)与共享仓库(500)均已满载！请先前往行囊清理装备后再出征。', 'warn');
    return true;
  }
  return false;
}

function finalizeHostNavigationRefreshV43(cr: any, trackedNodeId?: string): void {
  bumpSlotNavEpochV48(cr.getActiveSlot?.());
  AutoCruiseCore.wavesClearedInCurrentNode = 0;
  AutoCruiseCore.pauseBannerMsg = '';
  if (trackedNodeId) AutoCruiseCore.lastTrackedNodeId = trackedNodeId;
  cr.syncDagToLegacyMapNodes();
  spawnWaveForCurrentNode();
  cr.syncLedgerScopesAndSave();
  renderAll();
  StageBridge.paintBattleCanvasNow?.(0);
}

export function getZoneOverlevelXpInfoV42(cr: any, slotArg?: any) {
  const sl = slotArg || cr.getActiveSlot();
  const effMlvl = resolveEffectiveZoneAndDropLevelsV4(cr, sl, cr.getCurrentDagNode()).zoneLvl;
  const efficiency = calcLevelXpEfficiencyV4(sl?.level || 1, effMlvl);
  const zoneXpPct = Math.round(efficiency * 100);
  const levelGap = (sl?.level || 1) - effMlvl;
  return {
    efficiency,
    penaltyPct: Math.max(0, 100 - zoneXpPct),
    zoneXpPct,
    effMlvl,
    levelGap,
    isMaxLevel: (sl?.level || 1) >= 99,
    isOverleveledSevere: levelGap >= 7 && zoneXpPct <= 62,
    label: `${zoneXpPct}%`,
  };
}

export function executeAdvanceToDagNodeV43(cr: any, nodeId: string, isTeleportSkip = false): boolean {
  if (!prepareHostNavigationTurnV43(true)) return false;
  const sl = cr.getActiveSlot();
  if (!sl || sl.isStandbyPreview) {
    renderAll();
    return false;
  }
  const nodes: any[] = Array.isArray(sl.dagNodes) ? sl.dagNodes : [];
  const targetNode = nodes.find((n) => n && n.nodeId === nodeId);
  if (!targetNode) return false;
  const dagCurr = nodes.find((n) => n && n.nodeId === sl.currentNodeId) || nodes[0];
  if (dagCurr && dagCurr.nodeId !== nodeId) {
    if ((dagCurr.depth || 0) > 0 && !dagCurr.cleared) {
      showToast('需先清剿当前节点敌群，方可推进至下一层分支！', 'warn');
      return false;
    }
    const isDirectNext = Array.isArray(dagCurr.nextNodeIds) && dagCurr.nextNodeIds.includes(nodeId);
    const midIsBoss = nodes.some((n) => n && n.depth === (dagCurr.depth || 0) + 1 && n.type === 'boss');
    const isTeleportSkipOk = Boolean(
      isTeleportSkip &&
      dagCurr.depth >= 1 &&
      dagCurr.depth <= 13 &&
      !midIsBoss &&
      targetNode.depth === dagCurr.depth + 2,
    );
    if (!isDirectNext && !isTeleportSkipOk) {
      showToast('目标远征节点不在当前可达分支路径上！', 'warn');
      return false;
    }
  }
  if ((targetNode.depth || 0) > 0 && isCombatDepartureBlockedByFullStorageV43()) return false;
  invalidateLiveOfflineV42('navigation');
  sl._manualCampHold = false;
  sl.battleTrackMode = 'expedition';
  sl.currentNodeId = nodeId;
  sl.waveTicks = 0;
  finalizeHostNavigationRefreshV43(cr, nodeId);
  return true;
}

export function executeSelectDirectWaypointV43(cr: any, wpId: string): boolean {
  const sl = cr.getActiveSlot();
  if (!sl || sl.isStandbyPreview) return false;
  if (!prepareHostNavigationTurnV43(true)) return false;
  const diffSpec = ensureSlotDifficultyFields(sl);
  const unlock = isWaypointUnlockedForSlotV42(sl, wpId, diffSpec.id);
  if (!unlock.unlocked) {
    showToast(unlock.reason, 'warn');
    return false;
  }
  if (isCombatDepartureBlockedByFullStorageV43()) return false;
  invalidateLiveOfflineV42('navigation');
  sl._manualCampHold = false;
  sl.battleTrackMode = 'waypoint';
  sl.activeWaypointId = wpId;
  sl.waypointWaveNumber = 1;
  sl.waypointCycleIndex = 1;
  sl.waveTicks = 0;
  finalizeHostNavigationRefreshV43(cr, wpId);
  const wp = getWaypointByIdV42(wpId);
  if (wp) showToast(`已传送至古路点：第${wp.act}幕 · ${wp.label}（第 1/5 波开启）`, 'info');
  return true;
}

export function executeSetBattleTrackModeV43(cr: any, mode: 'expedition' | 'waypoint'): boolean {
  const sl = cr.getActiveSlot();
  if (!sl || sl.isStandbyPreview) return false;
  if (!prepareHostNavigationTurnV43(true)) return false;
  const diffSpec = ensureSlotDifficultyFields(sl);
  if (mode === 'waypoint') {
    const curId = String(sl.activeWaypointId || '');
    let targetId = isWaypointUnlockedForSlotV42(sl, curId, diffSpec.id).unlocked ? curId : '';
    if (!targetId) {
      const acts = resolveUnlockedActsForSlotV42(sl, diffSpec.id);
      targetId = WAYPOINT_HUNT_ZONES_V42.find((w) => acts.includes(w.act))?.waypointId || '';
    }
    if (!targetId) {
      showToast('当前难度尚未解锁任何古路点，请先击败首幕守关魔神。', 'warn');
      return false;
    }
    if (isCombatDepartureBlockedByFullStorageV43()) return false;
    sl._manualCampHold = false;
    sl.activeWaypointId = targetId;
    sl.waypointWaveNumber = 1;
    sl.waypointCycleIndex = 1;
  }
  invalidateLiveOfflineV42('navigation');
  sl.battleTrackMode = mode;
  sl.waveTicks = 0;
  finalizeHostNavigationRefreshV43(cr, mode === 'waypoint' ? sl.activeWaypointId : sl.currentNodeId);
  return true;
}

export function executeSwitchSlotDifficultyV43(cr: any, diff: string, extractFirst = false): boolean {
  if (!prepareHostNavigationTurnV43(true)) return false;
  const sl = cr.getActiveSlot();
  if (!sl || sl.isStandbyPreview) {
    renderAll();
    return false;
  }
  ensureSlotDifficultyFields(sl);
  if (!Array.isArray(sl.unlockedDifficulties) || !sl.unlockedDifficulties.includes(diff)) {
    showToast('需先击败前一难度 D15【毁灭之王·巴尔】方可解锁该难度！', 'warn');
    return false;
  }
  const prevDiff = sl.difficulty || 'normal';
  if (prevDiff === diff && !extractFirst) {
    renderAll();
    return true;
  }
  invalidateLiveOfflineV42('navigation');
  if (extractFirst) {
    void depositAllUnlockedToV41StashFromHostV4();
    extractBagToStash(true);
  }
  sl.difficulty = diff;
  if (diff !== 'hell') sl.hellTormentTier = 0;
  convertSlotBeltDifficultyRemainderV491(sl, prevDiff, diff);
  sl.waypointWaveNumber = 1;
  sl.waypointCycleIndex = 1;
  sl.expeditionStreak = 0;
  if (
    sl.battleTrackMode === 'waypoint' &&
    !isWaypointUnlockedForSlotV42(sl, String(sl.activeWaypointId || ''), diff).unlocked
  ) {
    sl.battleTrackMode = 'expedition';
  }
  void syncV41HeroProgressionFromHostSlotV4(sl);
  startNewExpeditionDagRunV491(sl, diff);
  if (isAtD0CampMusterV491(sl)) musterSlotBeltAtCampV491(sl, Game.combat);
  else projectSlotBeltToCombatV491(sl, Game.combat);
  finalizeHostNavigationRefreshV43(cr, 'd0_camp');
  return true;
}
