/**
 * PerpetualDusk V4 · Pure Zero-DOM Live Simulation Tick & Hero Action Helpers
 */

import { sortInventoryContainer } from '../../items/itemFactory.js';
import { pushLog, renderAll, showToast, SoundFx } from '../../ports.js';
import { Game } from '../../state.js';
import { calcXpRequiredForLevelV4 } from './shellDagAndSlotsV4.js';
import { spawnZoneWaveV4, stepLiveCombatTickV4 } from './shellLiveCombatDriverV4.js';
import { getRegisteredV41SessionForHostV4, isEquipmentStorageFullV41, settleOfflineTwoHoursIntoV41V4 } from './v41SingleSourceBridgeV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';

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
  const kind = typeof kindArg === 'string' ? kindArg : typeof _whoOrKind === 'string' ? _whoOrKind : 'heal';
  if (c?.belt) {
    if (kind === 'mana' && c.belt.mana > 0) {
      c.belt.mana -= 1;
      c.hero.mana = Math.min(c.hero.maxMana, Math.round(c.hero.mana + c.hero.maxMana * 0.5));
      SoundFx.potionGulp();
    } else if (kind === 'rejuv' && c.belt.rejuv > 0) {
      c.belt.rejuv -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.65));
      c.hero.mana = Math.min(c.hero.maxMana, Math.round(c.hero.mana + c.hero.maxMana * 0.65));
      if (_whoOrKind === 'merc' && c.merc) c.merc.hp = Math.min(c.merc.maxHp, Math.round(c.merc.hp + c.merc.maxHp * 0.65));
      SoundFx.potionGulp();
    } else if (c.belt.heal > 0) {
      c.belt.heal -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.45));
      SoundFx.potionGulp();
    }
  }
  const w = _getLiveSession().getLiveWorld();
  if (c?.hero) {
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

export function getMercBuybackCost(level = 12): number {
  return Math.min(50000, Math.max(150, level * 180));
}

export function reviveMercenaryWithGold(silent?: boolean): boolean {
  const sl = _boundChronicle?.getActiveSlot?.();
  const lvl = Math.max(1, Number(sl?.level || 12));
  const cost = getMercBuybackCost(lvl);
  const availGold = Math.max(0, Number(Game.drawer?.materials?.gold || 0));
  if (availGold < cost) {
    if (!silent) showToast(`金币不足：复活佣兵需要 ${cost} 金币（当前 ${availGold}）。`, 'warn');
    return false;
  }
  if (Game.drawer?.materials) {
    Game.drawer.materials.gold = Math.max(0, availGold - cost);
  }
  if (Game.combat?.merc) {
    Game.combat.merc.hp = Game.combat.merc.maxHp || 600;
    Game.combat.merc.reviveTicks = 0;
  }
  if (!silent) pushLog(`🛡 支付 ${cost} 金币复活随行佣兵重返前线！`, 'text-amber-300');
  renderAll();
  return true;
}

export function stepSingleTick(): void {
  stepLiveCombatTickV4(_boundChronicle, _getLiveSession());
}

export function queueManualHeroSkill(slotKey?: string): boolean {
  if (Game.combat && typeof slotKey === 'string') {
    Game.combat.queuedManualSkill = slotKey;
  }
  return true;
}

export function triggerTacticalManeuver(_kind?: string): boolean {
  const c: any = Game.combat;
  if (!c?.hero) return false;
  if ((c.tacticalManeuverCd || 0) > 0) {
    const remSec = ((c.tacticalManeuverCd || 0) / 25).toFixed(1);
    pushLog(`⏳ 战术机动冷却中（剩余 ${remSec}s）。`, 'text-stone-400');
    return false;
  }
  c.tacticalManeuverCd = 150;
  c.tacticalManeuverBuffTicks = 50;
  c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.06));
  pushLog('💨 发动战术机动：闪避率 +35%（2s），冷却 6s，恢复 6% 生命！', 'text-sky-300');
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
