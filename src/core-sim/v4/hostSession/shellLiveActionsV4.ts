/**
 * PerpetualDusk V4 · Pure Zero-DOM Live Simulation Tick & Hero Action Helpers
 */

import { sortInventoryContainer } from '../../items/itemFactory.js';
import { pushLog, renderAll, showToast } from '../../ports.js';
import { Game } from '../../state.js';
import { computeTacticalManeuverCooldownFramesV48 } from '../foundation/breakpoints.js';
import { getMercBuybackCostV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { MANEUVER_BUFF_FRAMES_V48, equipmentMoveSpeedPctV48, formatMobilityDurationV48 } from './mobilityV48.js';
import { armManualHeroSkillPreemptV43 } from './manualSkillPreemptV43.js';
import { POTION_FAILURE_TEXT_V4, useBeltPotionV4 } from './shellBeltPotionsV4.js';
import { calcXpRequiredForLevelV4 } from './shellDagAndSlotsV4.js';
import { spawnZoneWaveV4, stepLiveCombatTickV4 } from './shellLiveCombatDriverV4.js';
import { isOnlineWaveQueueFullV42 } from './onlineWaveDispatchV42.js';
import { reviveMercenaryV4 } from './shellMercRescueV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { settleOfflineTwoHoursIntoV41V4 } from './v41OfflineClaimCoordinatorV4.js';
import {
  commitMercBuybackV4,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
} from './v41SingleSourceBridgeV4.js';

let _boundChronicle: any = null;
let _getLiveSession: () => V4LiveRuntimeSession = () => {
  throw new Error('V4LiveRuntimeSession not bound');
};

export function bindShellLiveActionHostV4(chronicle: any, getSession: () => V4LiveRuntimeSession): void {
  _boundChronicle = chronicle;
  _getLiveSession = getSession;
}

export function spawnWaveForCurrentNode(): void {
  spawnZoneWaveV4(_boundChronicle, _getLiveSession());
}

export function drinkBeltPotion(_whoOrKind?: string | number, kindArg?: string | boolean): boolean {
  const c = Game.combat;
  const explicitTarget = typeof kindArg === 'string';
  const who = explicitTarget ? String(_whoOrKind) : 'hero';
  const kind = explicitTarget ? kindArg : typeof _whoOrKind === 'string' ? _whoOrKind : 'heal';
  const result = useBeltPotionV4(c, who, kind);
  if (result.ok === false) {
    showToast(POTION_FAILURE_TEXT_V4[result.reason], 'warn');
    return false;
  }
  if (who === 'hero') {
    const w = _getLiveSession().getLiveWorld();
    w.hero.life = Math.min(w.hero.maxLife, c.hero.hp);
    w.hero.mana = Math.min(Math.max(0, w.hero.maxMana - w.hero.reservedMana), c.hero.mana);
  }
  renderAll();
  return true;
}

export function extractBagToStash(_auto?: boolean): number {
  const moved = Array.isArray(Game.bag) ? Game.bag.length : 0;
  if (moved > 0 && Array.isArray(Game.stash)) {
    for (const it of Game.bag) {
      if (it) {
        it._inLockbox = false;
        it._pinnedLockbox = false;
        Game.stash.unshift(it);
      }
    }
    Game.bag.length = 0;
    if (Game.autoSortOnDeposit !== false) {
      sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
    }
    _boundChronicle?.syncLedgerScopesAndSave?.();
    pushLog(`🏛 已将 ${moved} 件战利品安全转入赫拉迪姆公共宝库。`, 'text-emerald-300');
  }
  renderAll();
  return moved;
}

export function getMercBuybackCost(level?: number): number {
  return getMercBuybackCostV41(level ?? getRegisteredV41SessionForHostV4()?.getSession().build.level
    ?? Number(_boundChronicle?.getActiveSlot?.()?.level || 12));
}

export async function reviveMercenaryWithGold(silent?: boolean): Promise<boolean> {
  const merc = Game.combat?.merc;
  const fail = (message: string) => { if (!silent) showToast(message, 'warn'); return false; };
  if (!merc || merc.hp > 0) return fail('仅倒下的佣兵可付费提前复活。');
  if (merc.buybackPending) return fail('佣兵复活结算中，请勿重复支付。');
  const v41 = getRegisteredV41SessionForHostV4();
  const cost = getMercBuybackCost();
  const gold = v41?.getSession().wallet.gold ?? Number(Game.drawer?.materials?.gold || 0);
  if (!Number.isSafeInteger(gold) || gold < cost) return fail(`金币不足：复活佣兵需要 ${cost} 金币（当前 ${gold}）。`);
  merc.buybackPending = true;
  try {
    if (v41) {
      const result = await commitMercBuybackV4(v41);
      if (!result.ok) return fail(`复活未完成，未扣款：${result.errorCode ?? result.status}`);
    } else {
      Game.drawer.materials.gold = gold - cost;
    }
  } catch {
    return fail('复活存档写入失败，请检查存档状态后重试。');
  } finally {
    merc.buybackPending = false;
  }
  // A character switch must not revive or overwrite the new character's projection.
  if (Game.combat?.merc === merc && getRegisteredV41SessionForHostV4() === v41) {
    reviveMercenaryV4(merc);
    if (v41) projectV41LoadoutToHostGameV4(v41);
    if (!silent) pushLog(`🛡 支付 ${cost} 金币提前复活随行佣兵！`, 'text-amber-300');
    renderAll();
  }
  return true;
}

export function stepSingleTick(): void {
  if (isOnlineWaveQueueFullV42()) return;
  stepLiveCombatTickV4(_boundChronicle, _getLiveSession());
}

export function queueManualHeroSkill(slotKey?: string): boolean {
  if (Game.combat && typeof slotKey === 'string') {
    armManualHeroSkillPreemptV43(Game.combat, slotKey);
  }
  return true;
}

export function triggerTacticalManeuver(_kind?: string): boolean {
  const c: any = Game.combat;
  if (!c?.hero || !(c.hero.hp > 0) || _boundChronicle?.getActiveSlot?.()?.isFallenHardcore) return false;
  if ((c.tacticalManeuverCd || 0) > 0) {
    pushLog(`⏳ 战术机动冷却中（剩余 ${formatMobilityDurationV48(c.tacticalManeuverCd)}）。`, 'text-stone-400');
    return false;
  }
  let session: V4LiveRuntimeSession | null;
  try {
    session = _getLiveSession();
  } catch {
    session = null;
  }
  // Equipment may change between the last combat tick and this cast.
  session?.syncLoadoutToLiveWorld();
  const liveWorld = session?.getLiveWorld();
  const liveMovePct = liveWorld?.hero?.moveSpeedPct ?? equipmentMoveSpeedPctV48(Game.heroStats ?? {});
  const cdF = computeTacticalManeuverCooldownFramesV48(liveMovePct);
  c.tacticalManeuverCd = cdF;
  if (liveWorld) liveWorld.hero.tacticalManeuverCdFramesV48 = cdF;
  c.tacticalManeuverBuffTicks = MANEUVER_BUFF_FRAMES_V48;
  c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.06));
  pushLog(`💨 发动战术机动：闪避率 +35% ${formatMobilityDurationV48(c.tacticalManeuverBuffTicks)}，冷却 ${formatMobilityDurationV48(cdF)}，恢复最大生命的 6%！`, 'text-sky-300');
  renderAll();
  return true;
}

export function getHeroXpProgressSnapshot(slot?: any): any {
  const sl = slot || _boundChronicle?.getActiveSlot?.();
  const level = Math.max(1, Math.min(99, Number(sl?.level || 1)));
  const isMaxLevel = level >= 99;
  const reqXp = isMaxLevel ? 0 : Math.max(1, calcXpRequiredForLevelV4(level));
  const curXp = isMaxLevel ? 0 : Math.max(0, Math.min(reqXp, Math.round(Number(sl?.xp || 0))));
  const remainXp = isMaxLevel ? 0 : Math.max(0, reqXp - curXp);
  const pct = isMaxLevel ? 100 : Math.min(99.9, Number(((curXp / reqXp) * 100).toFixed(1)));
  const curr = _boundChronicle?.getCurrentDagNode?.();
  const isCamp = Boolean(!curr || (curr.depth || 0) === 0 || curr.type === 'camp');
  const overInfo = _boundChronicle?.getZoneOverlevelXpInfo?.(sl) ?? {
    zoneXpPct: 100, effMlvl: level, levelGap: 0, isOverleveledSevere: false,
  };
  const xpEffPct = isCamp || isMaxLevel ? 100 : overInfo.zoneXpPct;
  const xpPenaltyState = isMaxLevel ? 'max' : (isCamp ? 'camp' : (xpEffPct <= 0 ? 'zero_cliff' : (xpEffPct < 75 ? 'warn' : 'normal')));
  const estXpPerWave = isMaxLevel || isCamp || xpEffPct <= 0 ? 0 : 48 + Math.max(1, Number(curr?.lvl || level)) * 26;
  const estWavesToLevel = isMaxLevel || estXpPerWave <= 0 ? null : Math.max(1, Math.ceil(remainXp / estXpPerWave));
  const nextMilestone = level < 30
    ? { lvl: 30, label: 'Lv.30 宗师突破 (+1全技能)' }
    : level < 60
      ? { lvl: 60, label: 'Lv.60 传奇突破 (+1全技能)' }
      : level < 90
        ? { lvl: 90, label: 'Lv.90 神选突破 (+1全技能)' }
        : level < 93
          ? { lvl: 93, label: 'Lv.93 必出2/20手工橙链词缀线' }
          : level < 99
            ? { lvl: 99, label: 'Lv.99 庇护所天梯满级巅峰' }
            : { lvl: 99, label: '★已登顶 Lv.99 天梯满级巅峰' };
  return {
    level, nextLevel: Math.min(99, level + 1), isMaxLevel,
    curXp, reqXp, remainXp, currentXp: curXp, nextLevelXp: reqXp,
    pct, barWidthPct: isMaxLevel ? 100 : Math.max(curXp > 0 ? 1.5 : 0, Math.min(100, pct)),
    progressPct: pct, xpEffPct, effZoneLvl: overInfo.effMlvl,
    zoneXpPct: overInfo.zoneXpPct, levelGap: overInfo.levelGap ?? 0,
    isOverleveledSevere: Boolean(overInfo.isOverleveledSevere),
    isTz: false, isCamp, estXpPerWave, estWavesToLevel,
    xpPenaltyState, nextMilestone,
  };
}

export function simulateOfflineTwoHours(_hours?: number) {
  const v41 = getRegisteredV41SessionForHostV4();
  if (v41 && isEquipmentStorageFullV41(v41.getSession())) {
    return { castF: 12, avgClearSec: 0, clearWaves: 0, uniquesFound: 0, runesFound: 0, wsGained: 0, dustGained: 0, shardsGained: 0 };
  }
  const res = _getLiveSession().settleOfflineFrames(180000);
  settleOfflineTwoHoursIntoV41V4(_boundChronicle);
  renderAll();
  return {
    castF: 12, avgClearSec: 4.5, clearWaves: Math.max(1, Math.floor(res.framesSettled / 112)),
    uniquesFound: Math.max(1, Math.floor(res.lootDropsCount / 25)),
    runesFound: Math.max(1, Math.floor(res.lootDropsCount / 15)),
    wsGained: 2, dustGained: 24, shardsGained: 12,
  };
}

export function exportCurrentBuildCode(): string {
  return `PD_V4_BUILD:${_getLiveSession().getDomainSnapshot().build.primaryMasteryId}`;
}

export function summonPhantomFromCode(_code?: string): boolean {
  return true;
}
