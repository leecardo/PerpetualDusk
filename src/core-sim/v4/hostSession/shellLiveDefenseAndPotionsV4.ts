/**
 * PerpetualDusk V4 / V4.1 · Live Combat Defense, Potion Automation & DPS Window Helpers (Pure Zero-DOM)
 */

import { pushLog, SoundFx } from '../../ports.js';
import { Game } from '../../state.js';
import { nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import { applyV41HeroIncomingHitDefenseV4 } from './v41SingleSourceBridgeV4.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';

export function updateLiveDpsWindowV4(c: any, heroDmgSum: number, mercDmgSum: number): void {
  const tickDmgSum = heroDmgSum + mercDmgSum;
  if (tickDmgSum > 0) {
    c.recentDmgWindow.push({ tick: c.tick, dmg: tickDmgSum, heroDmg: heroDmgSum, mercDmg: mercDmgSum });
  }
  c.recentDmgWindow = c.recentDmgWindow.filter((x: any) => c.tick - x.tick <= 125);
  const winTotal = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.dmg || 0), 0);
  const winHero = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMerc = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.mercDmg || 0), 0);
  const elapsedSec = Math.max(0.5, Math.min(5, ((c.tick - (c.recentDmgWindow[0]?.tick ?? c.tick)) + 1) / 25));
  if (winTotal > 0) {
    c.liveTotalDps = Math.round(winTotal / elapsedSec);
    c.liveHeroDps = Math.round(winHero / elapsedSec);
    c.liveMercDps = Math.round(winMerc / elapsedSec);
  } else {
    c.liveTotalDps = 0;
    c.liveHeroDps = 0;
    c.liveMercDps = 0;
  }
}

function stepTacticalPotionsAndEscapeV4(c: any, chronicle: any, sl: any, postureNow: string): boolean {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  const potRule = gambits.find((g: any) => g && (g.kind === 'self_heal' || g.kind === 'potion_hp'));
  const defaultPotPct = postureNow === 'survival' ? 65 : postureNow === 'speed' ? 35 : 48;
  const potRatio = potRule && potRule.enabled === false
    ? 0
    : Math.max(15, Math.min(85, Number(potRule?.threshold || defaultPotPct))) / 100;
  if (potRatio > 0 && c.hero.hp > 0 && c.hero.hp <= c.hero.maxHp * potRatio) {
    if (c.belt.heal > 0) {
      c.belt.heal -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.48));
      SoundFx.potionGulp();
      pushLog('🧪 触发战术饮药：先驱饮用超强治疗药水恢复生命。', 'text-rose-300');
    } else if (c.belt.rejuv > 0) {
      c.belt.rejuv -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.65));
      c.hero.mana = Math.min(c.hero.maxMana, Math.round(c.hero.mana + c.hero.maxMana * 0.65));
      SoundFx.potionGulp();
      pushLog('🧪 触发战术饮药：先驱饮用全面回复活力药水！', 'text-purple-300');
    }
  }
  const manaRule = gambits.find((g: any) => g && (g.kind === 'self_mana' || g.kind === 'potion_mana'));
  if (manaRule && manaRule.enabled !== false && c.belt.mana > 0) {
    const manaRatio = Math.max(10, Math.min(75, Number(manaRule.threshold || 25))) / 100;
    if (c.hero.mana <= c.hero.maxMana * manaRatio) {
      c.belt.mana -= 1;
      c.hero.mana = Math.min(c.hero.maxMana, Math.round(c.hero.mana + c.hero.maxMana * 0.52));
      c.hero.mp = c.hero.mana;
      SoundFx.potionGulp();
      pushLog('🧪 触发战术补蓝：先驱饮用法力药水恢复法力。', 'text-sky-300');
    }
  }
  const mercHealRule = gambits.find((g: any) => g && g.kind === 'merc_heal');
  if (mercHealRule && mercHealRule.enabled !== false && c.merc.hp > 0 && (c.belt.rejuv > 0 || c.belt.heal > 0)) {
    const mRatio = Math.max(15, Math.min(75, Number(mercHealRule.threshold || 38))) / 100;
    if (c.merc.hp <= c.merc.maxHp * mRatio) {
      if (c.belt.heal > 0) {
        c.belt.heal -= 1;
        c.merc.hp = Math.min(c.merc.maxHp, Math.round(c.merc.hp + c.merc.maxHp * 0.45));
      } else {
        c.belt.rejuv -= 1;
        c.merc.hp = Math.min(c.merc.maxHp, Math.round(c.merc.hp + c.merc.maxHp * 0.65));
      }
      SoundFx.potionGulp();
      pushLog('🧪 触发战术救护：向佣兵喂服腰带药水稳住前排！', 'text-emerald-300');
    }
  }
  const leashRule = gambits.find((g: any) => g && g.kind === 'merc_leash');
  if (leashRule && leashRule.enabled !== false && c.merc.hp > 0 && (c.mercLeashCd || 0) <= 0) {
    const lRatio = Math.max(10, Math.min(60, Number(leashRule.threshold || 28))) / 100;
    if (c.merc.hp <= c.merc.maxHp * lRatio) {
      c.mercLeashCd = 150;
      c.merc.hp = Math.min(c.merc.maxHp, Math.round(c.merc.hp + c.merc.maxHp * 0.22));
      pushLog('🌀 触发相位牵引：召回濒危佣兵脱离集火并重整站位！', 'text-sky-300');
    }
  }
  if ((c.mercLeashCd || 0) > 0) c.mercLeashCd -= 1;
  const evacRule = gambits.find((g: any) => g && g.kind === 'evacuate');
  if (evacRule && evacRule.enabled !== false && c.hero.hp > 0 && c.belt.heal <= 0 && c.belt.rejuv <= 0) {
    const eRatio = Math.max(10, Math.min(55, Number(evacRule.threshold || 25))) / 100;
    if (c.hero.hp <= c.hero.maxHp * eRatio) {
      sl.currentNodeId = 'd0_camp';
      sl.battleTrackMode = 'expedition';
      sl._manualCampHold = true;
      c.enemies = [];
      c.hero.hp = c.hero.maxHp;
      chronicle.syncDagToLegacyMapNodes?.();
      pushLog('🚪 触发濒危自动回城：生命跌破安全线且腰带告罄，已安全撤回营地！', 'text-amber-300 font-bold');
      return true;
    }
  }
  return false;
}

export function stepEnemyCounterAndPotionsV4(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[]): boolean {
  const postureNow = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const postureTakenMult = postureNow === 'speed' ? 1.10 : postureNow === 'survival' ? 0.88 : 1.0;
  const brDr = getActiveSlotBranchProfileV4(sl)?.combatFeel.drBonusPct ?? 0;
  const netDrPct = Math.max(-50, Math.min(55, Number(heroSt.damage_reduced_pct || 0) + brDr));
  const drMult = (1 - netDrPct / 100) * postureTakenMult;
  const maneuverDodgeBonus = (c.tacticalManeuverBuffTicks || 0) > 0 ? 35 : 0;
  const effectiveHeroSt = maneuverDodgeBonus > 0
    ? { ...heroSt, v41_dodge_pct: Math.min(75, Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12) + maneuverDodgeBonus) }
    : heroSt;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    e.elapsed = (e.elapsed || 0) + 1;
    if (e.elapsed >= e.totalF) {
      e.elapsed = 0;
      const hitMerc = c.merc.hp > 0 && (nextDetUint32V4() % 100) < 72;
      const rawHit = Math.max(1, Math.round((e.atkDmg || 4) * drMult));
      if (hitMerc) {
        const mBlk = Math.min(75, Math.max(0, Number(mercSt?.v41BlockPct || 0)));
        if (mBlk > 0 && (nextDetUint32V4() % 100) < mBlk) continue;
        const mDr = Math.max(0, Math.min(50, Number(mercSt?.damage_reduced_pct || 0)));
        const mHit = Math.max(1, Math.round((e.atkDmg || 4) * (1 - mDr / 100)));
        c.merc.hp = Math.max(0, c.merc.hp - mHit);
        if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
      } else {
        applyV41HeroIncomingHitDefenseV4(c, effectiveHeroSt, rawHit);
      }
    }
  }
  if (stepTacticalPotionsAndEscapeV4(c, chronicle, sl, postureNow)) return true;
  if (c.hero.hp <= 0) {
    if (sl.realm === 'hardcore') {
      chronicle.settleDefeat(alive[0]?.name || '深渊敌群');
      return true;
    }
    c.hero.hp = c.hero.maxHp;
    c.hero.mana = c.hero.maxMana;
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    pushLog('⚜ 先驱触发营地圣光庇护，重整旗鼓恢复全部生命与药水！', 'text-amber-300');
  }
  return false;
}
