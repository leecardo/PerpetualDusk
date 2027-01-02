/**
 * PerpetualDusk V4.6 · Extracted Pure Zero-DOM Tactical Potion, Evacuation & Camp Tick Helpers
 * Keeps `shellLiveDefenseAndPotionsV4.ts` and `shellLiveCombatDriverV4.ts` well below 24 KB.
 */

import { getMercAggregatedStats } from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import { BAG_CAPACITY_V41, getRegisteredV41SessionForHostV4, syncV41HeroProgressionFromHostSlotV4 } from './v41SingleSourceBridgeV4.js';
import { pushLog, renderAll, StageBridge } from '../../ports.js';
import { isEquipmentStorageFullV41 } from '../itemization/index.js';
import { hasPendingWaveDeathEventsV46 } from './enemyThreatLiveRuntimeV46.js';
import { Game } from '../../state.js';
import { baseCampFramesV48, equipmentMoveSpeedPctV48 } from './mobilityV48.js';
import { computeCampDepartureFramesV48 } from '../foundation/breakpoints.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { createEnemyStatusRuntimeStateV42 } from './enemyStatusCheckpointV42.js';
import { computeHeroStatusModifiersV42 } from './enemyAffixAndCurseRuntimeV42.js';
import { syncStatusMirrorFieldsV42 } from './enemyThreatLiveRuntimeV46.js';
import { captureOnlineDefeatPostMortemHostV44 } from './liveSessionTelemetryHostV44.js';
import { musterSlotBeltAtCampV491 } from './beltPersistenceV491.js';
import { ensureSlotExpeditionRunV491, startNewExpeditionDagRunV491 } from './expeditionBossAndRepeatV491.js';
import { holdSlotAtCampV4 } from './shellDagAndSlotsV4.js';
import { POTION_FAILURE_TEXT_V4, useBeltPotionV4 } from './shellBeltPotionsV4.js';
import { AutoCruiseCore } from './shellStage7And8FacadeV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';

export function tryAutomaticPotionV46(c: any, who: string, kind: string): void {
  const result = useBeltPotionV4(c, who, kind, true);
  if (result.ok === false && result.reason === 'cooldown') return;
  c.autoRescueStatus ??= {};
  const status = result.ok === true ? `used_${result.kind}` : result.reason;
  if (result.ok === true || c.autoRescueStatus[`${who}:${kind}`] !== status) {
    const name = who === 'merc' ? '佣兵' : '先驱';
    pushLog(result.ok === true ? `🧪 战术救护：${name}使用腰带药水。`
      : `🧪 战术救护：${name}${POTION_FAILURE_TEXT_V4[result.reason]}（共享库存：先驱优先）`, 'text-emerald-300');
  }
  c.autoRescueStatus[`${who}:${kind}`] = status;
}

export function stepTacticalPotionsV46(c: any, postureNow: string): void {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  const potRule = gambits.find((g: any) => g && (g.kind === 'self_heal' || g.kind === 'potion_hp'));
  const defaultPotPct = postureNow === 'survival' ? 65 : postureNow === 'speed' ? 35 : 48;
  const potRatio = potRule && potRule.enabled === false ? 0 : Math.max(15, Math.min(85, Number(potRule?.threshold ?? defaultPotPct))) / 100;
  if (potRatio > 0 && c.hero.hp > 0 && c.hero.hp <= c.hero.maxHp * potRatio) tryAutomaticPotionV46(c, 'hero', 'heal');
  const manaRule = gambits.find((g: any) => g && (g.kind === 'self_mana' || g.kind === 'potion_mana'));
  if (manaRule && manaRule.enabled !== false && c.hero.hp > 0) {
    if (c.hero.mana <= c.hero.maxMana * (Math.max(10, Math.min(75, Number(manaRule.threshold ?? 25))) / 100)) tryAutomaticPotionV46(c, 'hero', 'mana');
  }
  const mercHealRule = gambits.find((g: any) => g && g.kind === 'merc_heal');
  if (mercHealRule && mercHealRule.enabled !== false && c.merc?.hp > 0) {
    if (c.merc.hp <= c.merc.maxHp * (Math.max(15, Math.min(75, Number(mercHealRule.threshold ?? 38))) / 100)) tryAutomaticPotionV46(c, 'merc', 'heal');
  }
}

export function stepTacticalEscapeV46(c: any, chronicle: any, sl: any): boolean {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  if (c.activeWaveV42?.lootContextV42?.sourceKind === 'realm') return false;
  const evacRule = gambits.find((g: any) => g && g.kind === 'evacuate');
  if (evacRule && evacRule.enabled !== false && c.hero.hp > 0 && c.belt.heal <= 0 && c.belt.rejuv <= 0) {
    const eRatio = Math.max(10, Math.min(55, Number(evacRule.threshold || 25))) / 100;
    if (c.hero.hp <= c.hero.maxHp * eRatio) {
      chronicle.invalidateOfflineQualification?.('retreat');
      holdSlotAtCampV4(sl);
      sl.waveStatusV46 = null;
      c.enemies = [];
      c.hero.hp = c.hero.maxHp;
      c.hero.mp = c.hero.mana = c.hero.maxMana;
      musterSlotBeltAtCampV491(sl, c);
      c.enemyStatusV42 = createEnemyStatusRuntimeStateV42(c.tick ?? 0);
      chronicle.syncDagToLegacyMapNodes?.();
      pushLog('🚪 触发濒危自动回城：生命跌破安全线且腰带告罄，已安全撤回营地！', 'text-amber-300 font-bold');
      return true;
    }
  }
  return false;
}

export function stepSafeCampTickHelperV46(params: {
  readonly c: any;
  readonly chronicle: any;
  readonly sess: V4LiveRuntimeSession;
  readonly sl: any;
  readonly curr: any;
  readonly campMusterTicks: number;
  readonly syncLiveHeroStats: (sess: V4LiveRuntimeSession, sl: any) => any;
  readonly syncVitalsCaps: (c: any, heroSt: any, mercSt: any, fullHeal: boolean) => void;
  readonly syncHeroVitals: (c: any, w: SimBattleWorldV4) => void;
  readonly spawnZoneWave: (chronicle: any, sess: V4LiveRuntimeSession) => void;
}): number {
  const { c, chronicle, sess, sl, curr } = params;
  c.tick = (c.tick || 0) + 1;
  const isManualHold = Boolean(sl._manualCampHold || AutoCruiseCore.cruiseMode === 'manual');
  const beltFull = Boolean(c.belt && c.belt.rejuv === 4 && c.belt.heal === 4 && c.belt.mana === 4);
  const hasResidualWaveOrStatus = Boolean(
    c.activeWaveV42 || c.activeDisplayV42 || c.activeSpawnedWaveV42 || c.heroStatusModifiersV42
    || (c.enemyStatusV42 && (Object.values(c.enemyStatusV42.curses || {}).some((v: any) => Number(v) > 0)
      || Object.keys(c.enemyStatusV42.dots || {}).length > 0
      || (c.enemyStatusV42.dotStacksV46?.length ?? 0) > 0
      || (c.enemyStatusV42.mercDotStacksV46?.length ?? 0) > 0
      || (c.enemyStatusV42.pendingDeathEventsV46?.length ?? 0) > 0)),
  );
  const alreadyRested = isManualHold && !hasResidualWaveOrStatus
    && (!Array.isArray(c.enemies) || c.enemies.length === 0)
    && beltFull
    && c.hero.maxHp > 0 && c.hero.hp >= c.hero.maxHp
    && c.hero.maxMana > 0 && c.hero.mana >= c.hero.maxMana
    && c.liveTotalDps === 0
    && (!Array.isArray(c.recentDmgWindow) || c.recentDmgWindow.length === 0);
  if (alreadyRested) return params.campMusterTicks;
  const heroStCamp = params.syncLiveHeroStats(sess, sl);
  params.syncVitalsCaps(c, heroStCamp, getMercAggregatedStats(), true);
  params.syncHeroVitals(c, sess.getLiveWorld());
  if (!beltFull) musterSlotBeltAtCampV491(sl, c, false);
  if (c.enemies.length > 0) c.enemies = [];
  if (hasResidualWaveOrStatus) {
    Object.assign(c, { activeWaveV42: null, activeDisplayV42: null, activeSpawnedWaveV42: null, heroStatusModifiersV42: null, _v46StatusSourceKey: null, _v46LastHalvedWaveId: null });
    if (c.enemyStatusV42) c.enemyStatusV42 = createEnemyStatusRuntimeStateV42(c.tick ?? 0, { stackedModeV46: Boolean(c.enemyStatusV42.stackedModeV46) });
    if (sl) sl.waveStatusV46 = null;
  }
  if (c.recentDmgWindow.length > 0 || c.liveTotalDps !== 0 || c.liveHeroDps !== 0 || c.liveMercDps !== 0) {
    Object.assign(c, { recentDmgWindow: [], liveTotalDps: 0, liveHeroDps: 0, liveMercDps: 0 });
  }
  if (isManualHold) return params.campMusterTicks;
  const nextTicks = params.campMusterTicks + 1;
  const musterReq = computeCampDepartureFramesV48(baseCampFramesV48(heroStCamp), equipmentMoveSpeedPctV48(heroStCamp));
  const nextIds: string[] = Array.isArray(curr?.nextNodeIds) ? curr.nextNodeIds : [];
  if (nextTicks >= musterReq && nextIds.length > 0) {
    sl.currentNodeId = nextIds[0];
    sl.waveStatusV46 = null;
    sl.navEpochV48 = Math.max(0, Math.floor(Number(sl.navEpochV48 || 0))) + 1;
    AutoCruiseCore.wavesClearedInCurrentNode = 0;
    chronicle.syncDagToLegacyMapNodes();
    const dest = chronicle.getCurrentDagNode();
    pushLog(`⚔ 先驱「${sl.heroName}」拔营出征，踏入 D${dest?.depth}【${dest?.name}】(Lv.${dest?.lvl})！`, 'text-amber-200 font-semibold');
    params.spawnZoneWave(chronicle, sess);
    renderAll();
    return 0;
  }
  return nextTicks;
}

export interface AdvanceExpeditionNodeResultV46 {
  readonly autoPromoteTo: 'nightmare' | 'hell' | null;
  readonly hellFinaleRunIdV491?: string | null;
}

export function advanceExpeditionNodeIfClearedV46(
  chronicle: any,
  sl: any,
  curr: any,
  minWaves: number,
): AdvanceExpeditionNodeResultV46 {
  if (AutoCruiseCore.wavesClearedInCurrentNode < minWaves) return { autoPromoteTo: null };
  curr.cleared = true;
  sl.expeditionStreak = (sl.expeditionStreak || 0) + 1;
  if (curr.depth === 15) {
    const curDiff = sl.difficulty || 'normal';
    if (!Array.isArray(sl.clearedDifficulties)) sl.clearedDifficulties = [];
    if (!sl.clearedDifficulties.includes(curDiff)) sl.clearedDifficulties.push(curDiff);
    if (!Array.isArray(sl.unlockedDifficulties)) sl.unlockedDifficulties = ['normal'];
    const nextDiff = curDiff === 'normal' ? 'nightmare' : curDiff === 'nightmare' ? 'hell' : null;
    if (nextDiff && !sl.unlockedDifficulties.includes(nextDiff)) {
      sl.unlockedDifficulties.push(nextDiff);
    }
    pushLog(`🏆 击败终章守关魔神【${curr.name}】！已解锁下一难度与圣物匣扩容！`, 'q-unique font-bold');
    if (!nextDiff && curDiff === 'hell') {
      const { runId } = ensureSlotExpeditionRunV491(sl);
      sl.pendingHellD15FinaleReturnV491 = runId;
      return { autoPromoteTo: null, hellFinaleRunIdV491: runId };
    }
    // 结算保护：D15 通关时不提前切难度或重建 DAG，待跨仓波次结算提交成功后再触发自动晋升。
    const autoPromoteTo = nextDiff && AutoCruiseCore.cruiseMode !== 'manual' && !sl._manualCampHold ? nextDiff : null;
    return { autoPromoteTo };
  }
  const nextIds: string[] = Array.isArray(curr.nextNodeIds) ? curr.nextNodeIds : [];
  const activeV41 = getRegisteredV41SessionForHostV4();
  const curBagLen = activeV41 ? activeV41.getSession().inventory.length : Game.bag.length;
  const bagCap = activeV41 ? BAG_CAPACITY_V41 : (typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48);
  const canAutoStep = AutoCruiseCore.cruiseMode !== 'manual' && curBagLen < bagCap && nextIds.length > 0 &&
    (nextIds.length === 1 || AutoCruiseCore.cruiseMode === 'full_auto' || AutoCruiseCore.cruiseMode === 'elite_snipe');
  if (canAutoStep) {
    sl.currentNodeId = nextIds[0];
    sl.waveStatusV46 = null;
    AutoCruiseCore.wavesClearedInCurrentNode = 0;
    chronicle.syncDagToLegacyMapNodes();
    const nextNode = chronicle.getCurrentDagNode();
    pushLog(`🧭 自动推进至 D${nextNode?.depth}【${nextNode?.name}】(Lv.${nextNode?.lvl})`, 'text-amber-200 font-semibold');
  }
  return { autoPromoteTo: null };
}

export function tryAutoPromoteDifficultyAfterClearV46(params: {
  readonly chronicle: any;
  readonly sl: any;
  readonly originDiff: string;
  readonly targetDiff: 'nightmare' | 'hell';
  readonly isStorageFull: boolean;
  readonly inRealm: boolean;
}): boolean {
  const { chronicle, sl, originDiff, targetDiff, isStorageFull, inRealm } = params;
  if (
    Game.paused || inRealm || isStorageFull ||
    sl._manualCampHold || AutoCruiseCore.cruiseMode === 'manual' ||
    sl.battleTrackMode === 'waypoint' ||
    (sl.difficulty || 'normal') !== originDiff ||
    !Array.isArray(sl.clearedDifficulties) || !sl.clearedDifficulties.includes(originDiff) ||
    !Array.isArray(sl.unlockedDifficulties) || !sl.unlockedDifficulties.includes(targetDiff)
  ) {
    return false;
  }
  const switched = typeof chronicle?.switchSlotDifficulty === 'function'
    ? Boolean(chronicle.switchSlotDifficulty(targetDiff))
    : false;
  if (!switched) return false;
  sl._manualCampHold = false;
  const diffZh = targetDiff === 'nightmare' ? '噩梦' : '地狱';
  pushLog(`🚀 终章结算完成，自动晋升至【${diffZh}】难度（罗格先祖营地 D0 整备出征）！`, 'q-unique font-bold');
  return true;
}

export function completeHellExpeditionD15FinaleV491(params: {
  readonly chronicle: any;
  readonly sess: V4LiveRuntimeSession;
  readonly sl: any;
  readonly expectedRunId: string;
  readonly isStorageFull: boolean;
  readonly inRealm: boolean;
  readonly spawnZoneWave: (chronicle: any, sess: V4LiveRuntimeSession) => void;
}): boolean {
  const { chronicle, sess, sl, expectedRunId, isStorageFull, inRealm, spawnZoneWave } = params;
  if (
    !sl || sl.isFallenHardcore || inRealm ||
    chronicle?.getActiveSlot?.() !== sl ||
    sl.battleTrackMode === 'waypoint' ||
    (sl.difficulty || 'normal') !== 'hell' ||
    sl.pendingHellD15FinaleReturnV491 !== expectedRunId
  ) {
    return false;
  }
  sl.pendingHellD15FinaleReturnV491 = null;
  const wasManualHold = Boolean(sl._manualCampHold);
  startNewExpeditionDagRunV491(sl, 'hell');
  sl.battleTrackMode = 'expedition';
  sl.navEpochV48 = Math.max(0, Math.floor(Number(sl.navEpochV48 || 0))) + 1;
  musterSlotBeltAtCampV491(sl, Game.combat, true);
  AutoCruiseCore.wavesClearedInCurrentNode = 0;

  if (AutoCruiseCore.cruiseMode === 'manual') {
    sl._manualCampHold = true;
    chronicle.syncDagToLegacyMapNodes?.();
    spawnZoneWave(chronicle, sess);
    chronicle.syncLedgerScopesAndSave?.();
    pushLog('🏛 地狱远征终章结算完成，已返营整备（4/4/4）！定点刷巴尔请前往已解锁五波古路点【毁灭王座 (wp_a5_baal)】。', 'q-unique font-bold');
    renderAll();
    return true;
  }
  if (Game.paused || isStorageFull || wasManualHold) {
    sl._manualCampHold = wasManualHold || isStorageFull;
    chronicle.syncDagToLegacyMapNodes?.();
    spawnZoneWave(chronicle, sess);
    chronicle.syncLedgerScopesAndSave?.();
    pushLog('🏛 地狱远征终章结算完成，已返营整备（4/4/4），解除暂停或清理仓库后将开启新一轮远征！', 'text-amber-200 font-semibold');
    renderAll();
    return true;
  }
  sl._manualCampHold = false;
  const d1 = Array.isArray(sl.dagNodes) ? sl.dagNodes.find((n: any) => n && n.depth === 1) : null;
  if (d1) sl.currentNodeId = d1.nodeId;
  chronicle.syncDagToLegacyMapNodes?.();
  spawnZoneWave(chronicle, sess);
  chronicle.syncLedgerScopesAndSave?.();
  pushLog(`🚀 地狱远征终章结算完成：已返营整备（4/4/4）并开启新一轮 15 层远征，踏入 D1【${d1?.name || '冰冷之原'}】出征！`, 'q-unique font-bold');
  renderAll();
  return true;
}

export function handleWaveDrainedAfterSettleV46(params: {
  readonly chronicle: any;
  readonly sess: V4LiveRuntimeSession;
  readonly sl: any;
  readonly curr: any;
  readonly originDiff: string;
  readonly autoPromoteTo: 'nightmare' | 'hell' | null;
  readonly hellFinaleRunIdV491?: string | null;
  readonly inRealm: boolean;
  readonly spawnZoneWave: (chronicle: any, sess: V4LiveRuntimeSession) => void;
}): void {
  const { chronicle, sess, sl, curr, originDiff, autoPromoteTo, hellFinaleRunIdV491, inRealm, spawnZoneWave } = params;
  if (Game.combat) Game.combat._awaitingWaveClearSettle = false;
  const activeNow = getRegisteredV41SessionForHostV4();
  const storageFull = Boolean(activeNow && isEquipmentStorageFullV41(activeNow.getSession()));
  if (hellFinaleRunIdV491 && completeHellExpeditionD15FinaleV491({
    chronicle, sess, sl, expectedRunId: hellFinaleRunIdV491, isStorageFull: storageFull, inRealm, spawnZoneWave,
  })) {
    return;
  }
  if (autoPromoteTo && tryAutoPromoteDifficultyAfterClearV46({
    chronicle, sl, originDiff, targetDiff: autoPromoteTo, isStorageFull: storageFull, inRealm,
  })) {
    return;
  }
  const role = activeNow?.getSession();
  if (role && (role.build.level !== sl.level || curr?.depth === 15)) void syncV41HeroProgressionFromHostSlotV4(sl);
  if (Game.paused) return;
  const cNow = Game.combat;
  if ((!Array.isArray(cNow?.enemies) || !cNow.enemies.some((e: any) => e && e.hp > 0)) && !hasPendingWaveDeathEventsV46(cNow)) {
    spawnZoneWave(chronicle, sess);
    StageBridge.paintBattleFrameIfDue?.(0);
  }
}

export function applySafeCampSpawnResetV491(c: any, sl: any): void {
  musterSlotBeltAtCampV491(sl, c, false);
  Object.assign(c, {
    enemies: [], waypointWaveNumber: 1,
    activeWaveV42: null, activeDisplayV42: null, activeSpawnedWaveV42: null,
    enemyStatusV42: createEnemyStatusRuntimeStateV42(c.tick ?? 0),
    _v46StatusSourceKey: null, _v46LastHalvedWaveId: null,
    recentDmgWindow: [], liveTotalDps: 0, liveHeroDps: 0, liveMercDps: 0,
  });
  if (sl) sl.waveStatusV46 = null;
  Object.assign(c.hero, { state: 'idle', skillName: '营地整备', elapsed: 0 });
}

export function holdAtCampOnFullStorageV491(c: any, chronicle: any, sl: any): void {
  if (sl.currentNodeId !== 'd0_camp' || sl.battleTrackMode === 'waypoint' || !sl._manualCampHold) {
    holdSlotAtCampV4(sl);
    sl.waveStatusV46 = null;
    musterSlotBeltAtCampV491(sl, c);
    AutoCruiseCore.wavesClearedInCurrentNode = 0;
    chronicle.syncDagToLegacyMapNodes();
    chronicle.syncLedgerScopesAndSave?.();
    pushLog('共享仓库已满（500件），已安全返营暂停挂机；清理仓库后可继续征战。', 'text-amber-200');
    renderAll();
  }
  c.enemies = [];
}

export function applySoftcoreShelterResetV491(
  c: any, chronicle: any, sl: any, killer: any, stackedMode: boolean, heroDefense: any, liveUnits: any,
): void {
  captureOnlineDefeatPostMortemHostV44(chronicle, killer?.name || '深渊敌群', killer);
  const cleanState = createEnemyStatusRuntimeStateV42(c.tick ?? 0, { stackedModeV46: stackedMode });
  if (sl) sl.waveStatusV46 = null;
  syncStatusMirrorFieldsV42(c, cleanState, computeHeroStatusModifiersV42(cleanState, heroDefense, liveUnits), heroDefense);
  c.hero.hp = c.hero.maxHp;
  c.hero.mp = c.hero.mana = c.hero.maxMana;
  musterSlotBeltAtCampV491(sl, c);
  pushLog('⚜ 先驱触发营地圣光庇护，重整旗鼓恢复全部生命与药水！', 'text-amber-300');
}
