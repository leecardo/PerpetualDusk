import { ensureSlotDifficultyFields } from '../../formulas/statsAndPierce.js';
import { renderAll, showToast } from '../../ports.js';
import { calcLevelXpEfficiencyV4, generate15LayerDagV4, nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import { extractBagToStash, spawnWaveForCurrentNode } from './shellLiveActionsV4.js';
import { AutoCruiseCore } from './shellStage7And8FacadeV4.js';
import {
  depositAllUnlockedToV41StashFromHostV4,
  resolveEffectiveZoneAndDropLevelsV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import { isWaypointUnlockedForSlotV42 } from './waypointAndRealmCatalogV42.js';
import { realmNavigationBlockedV42 } from './realmLiveRuntimeV42.js';
import { invalidateLiveOfflineV42 } from './offlineLiveRuntimeV42.js';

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
  if (realmNavigationBlockedV42()) return false;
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
  invalidateLiveOfflineV42('navigation');
  sl._manualCampHold = false;
  sl.battleTrackMode = 'expedition';
  sl.currentNodeId = nodeId;
  AutoCruiseCore.wavesClearedInCurrentNode = 0;
  cr.syncDagToLegacyMapNodes();
  spawnWaveForCurrentNode();
  cr.syncLedgerScopesAndSave();
  renderAll();
  return true;
}

export function executeSwitchSlotDifficultyV43(cr: any, diff: string, extractFirst = false): boolean {
  if (realmNavigationBlockedV42()) return false;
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
  invalidateLiveOfflineV42('navigation');
  if (extractFirst) {
    depositAllUnlockedToV41StashFromHostV4();
    extractBagToStash(true);
  }
  sl.difficulty = diff;
  sl.waypointWaveNumber = 1;
  sl.waypointCycleIndex = 1;
  sl.expeditionStreak = 0;
  AutoCruiseCore.wavesClearedInCurrentNode = 0;
  if (
    sl.battleTrackMode === 'waypoint' &&
    !isWaypointUnlockedForSlotV42(sl, String(sl.activeWaypointId || ''), diff).unlocked
  ) {
    sl.battleTrackMode = 'expedition';
  }
  void syncV41HeroProgressionFromHostSlotV4(sl);
  sl.dagNodes = generate15LayerDagV4(nextDetUint32V4() & 0x7fffffff, diff);
  sl.currentNodeId = 'd0_camp';
  cr.syncDagToLegacyMapNodes();
  spawnWaveForCurrentNode();
  cr.syncLedgerScopesAndSave();
  renderAll();
  return true;
}
