/**
 * PerpetualDusk V4.6 · Extracted Pure Zero-DOM Tactical Potion, Evacuation & Camp Tick Helpers
 * Keeps `shellLiveDefenseAndPotionsV4.ts` and `shellLiveCombatDriverV4.ts` well below 24 KB.
 */

import { getMercAggregatedStats } from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import { BAG_CAPACITY_V41, getRegisteredV41SessionForHostV4 } from './v41SingleSourceBridgeV4.js';
import { pushLog, renderAll } from '../../ports.js';
import { Game } from '../../state.js';
import { computeCampDepartureFramesV48 } from '../foundation/breakpoints.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { createEnemyStatusRuntimeStateV42 } from './enemyStatusCheckpointV42.js';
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
      Object.assign(sl, { currentNodeId: 'd0_camp', battleTrackMode: 'expedition', _manualCampHold: true, waveStatusV46: null });
      c.enemies = [];
      c.hero.hp = c.hero.maxHp;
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
  const heroStCamp = params.syncLiveHeroStats(sess, sl);
  params.syncVitalsCaps(c, heroStCamp, getMercAggregatedStats(), true);
  params.syncHeroVitals(c, sess.getLiveWorld());
  c.enemies = [];
  Object.assign(c, { recentDmgWindow: [], liveTotalDps: 0, liveHeroDps: 0, liveMercDps: 0 });
  if (sl._manualCampHold || AutoCruiseCore.cruiseMode === 'manual') return params.campMusterTicks;
  const nextTicks = params.campMusterTicks + 1;
  const equipMovePct = Math.max(0, Number(heroStCamp.v41_move_speed_pct_raw ?? heroStCamp.v41_move_speed_pct ?? 0));
  const nonEquipFrw = Math.max(0, Number(heroStCamp.faster_run_walk || 0) - Number(heroStCamp.v41_move_speed_pct || 0));
  const baseCampF = Math.max(4, 8 - Math.floor(nonEquipFrw / 20));
  const musterReq = computeCampDepartureFramesV48(baseCampF, equipMovePct);
  const nextIds: string[] = Array.isArray(curr?.nextNodeIds) ? curr.nextNodeIds : [];
  if (nextTicks >= musterReq && nextIds.length > 0) {
    sl.currentNodeId = nextIds[0];
    sl.waveStatusV46 = null;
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

export function advanceExpeditionNodeIfClearedV46(chronicle: any, sl: any, curr: any, minWaves: number): void {
  if (AutoCruiseCore.wavesClearedInCurrentNode < minWaves) return;
  curr.cleared = true;
  sl.expeditionStreak = (sl.expeditionStreak || 0) + 1;
  if (curr.depth === 15) {
    const curDiff = sl.difficulty || 'normal';
    if (!Array.isArray(sl.clearedDifficulties)) sl.clearedDifficulties = [];
    if (!sl.clearedDifficulties.includes(curDiff)) sl.clearedDifficulties.push(curDiff);
    const nextDiff = curDiff === 'normal' ? 'nightmare' : curDiff === 'nightmare' ? 'hell' : null;
    if (nextDiff && Array.isArray(sl.unlockedDifficulties) && !sl.unlockedDifficulties.includes(nextDiff)) {
      sl.unlockedDifficulties.push(nextDiff);
    }
    pushLog(`🏆 击败终章守关魔神【${curr.name}】！已解锁下一难度与圣物匣扩容！`, 'q-unique font-bold');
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
}
