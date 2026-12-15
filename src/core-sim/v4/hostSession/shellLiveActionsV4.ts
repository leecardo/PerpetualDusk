/**
 * PerpetualDusk V4 · Pure Zero-DOM Live Simulation Tick & Hero Action Helpers
 */

import { sortInventoryContainer } from '../../items/itemFactory.js';
import { renderAll } from '../../ports.js';
import { Game } from '../../state.js';
import { calcXpRequiredForLevelV4 } from './shellDagAndSlotsV4.js';
import { ItemProcRuntime } from './shellStage7And8FacadeV4.js';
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
  _getLiveSession().stepLiveFrame(true);
}

export function drinkBeltPotion(_kindOrIdx?: string | number, _reasonOrManual?: string | boolean): boolean {
  const w = _getLiveSession().getLiveWorld();
  w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.maxLife * 0.35);
  w.hero.mana = Math.min(Math.max(0, w.hero.maxMana - w.hero.reservedMana), w.hero.mana + w.hero.maxMana * 0.35);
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
  }
  renderAll();
  return moved;
}

export function getMercBuybackCost(level = 12): number {
  return Math.min(50000, Math.max(150, level * 180));
}

export function reviveMercenaryWithGold(_silent?: boolean): boolean {
  if (Game.combat?.merc) Game.combat.merc.hp = Game.combat.merc.maxHp || 600;
  renderAll();
  return true;
}

export function stepSingleTick(): void {
  const sess = _getLiveSession();
  const stepped = sess.stepLiveFrame(true);
  const w = sess.getLiveWorld();
  if (Game.combat) {
    Game.combat.tick = w.frame;
    if (Game.combat.hero) {
      Game.combat.hero.hp = Math.round(w.hero.life);
      Game.combat.hero.maxHp = Math.round(w.hero.maxLife);
      Game.combat.hero.mana = Math.round(w.hero.mana);
      Game.combat.hero.maxMana = Math.round(w.hero.maxMana);
      (Game.combat.hero as any).mp = Math.round(w.hero.mana);
      (Game.combat.hero as any).maxMp = Math.round(w.hero.maxMana);
    }
  }
  ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, c) => s + c.actualExecuted, 0);
}

export function queueManualHeroSkill(_slotKey?: string): boolean {
  stepSingleTick();
  return true;
}

export function triggerTacticalManeuver(_kind?: string): boolean {
  stepSingleTick();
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
  const estXpPerWave = isMaxLevel || isCamp || xpEffPct <= 0 ? 0 : 150;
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
  const res = _getLiveSession().settleOfflineFrames(180000);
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
