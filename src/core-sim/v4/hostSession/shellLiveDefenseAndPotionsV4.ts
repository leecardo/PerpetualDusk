/**
 * PerpetualDusk V4 / V4.1 · Live Combat Defense, Potion Automation & DPS Window Helpers (Pure Zero-DOM)
 */

import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { pushLog } from '../../ports.js';
import { POTION_FAILURE_TEXT_V4, useBeltPotionV4 } from './shellBeltPotionsV4.js';
import { Game } from '../../state.js';
import { nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import { applyV41HeroIncomingHitDefenseV4 } from './v41SingleSourceBridgeV4.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';

import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { resolveDefenseReactionV4 } from '../runtime/frameCombatResolution.js';
import { stepMercLeashV4 } from './shellMercRescueV4.js';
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

function tryAutomaticPotionV4(c: any, who: string, kind: string): void {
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

function stepTacticalPotionsV4(c: any, postureNow: string): void {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  const potRule = gambits.find((g: any) => g && (g.kind === 'self_heal' || g.kind === 'potion_hp'));
  const defaultPotPct = postureNow === 'survival' ? 65 : postureNow === 'speed' ? 35 : 48;
  const potRatio = potRule && potRule.enabled === false
    ? 0 : Math.max(15, Math.min(85, Number(potRule?.threshold ?? defaultPotPct))) / 100;
  if (potRatio > 0 && c.hero.hp > 0 && c.hero.hp <= c.hero.maxHp * potRatio) {
    tryAutomaticPotionV4(c, 'hero', 'heal');
  }
  const manaRule = gambits.find((g: any) => g && (g.kind === 'self_mana' || g.kind === 'potion_mana'));
  if (manaRule && manaRule.enabled !== false && c.hero.hp > 0) {
    const manaRatio = Math.max(10, Math.min(75, Number(manaRule.threshold ?? 25))) / 100;
    if (c.hero.mana <= c.hero.maxMana * manaRatio) tryAutomaticPotionV4(c, 'hero', 'mana');
  }
  const mercHealRule = gambits.find((g: any) => g && g.kind === 'merc_heal');
  if (mercHealRule && mercHealRule.enabled !== false && c.merc?.hp > 0) {
    const mRatio = Math.max(15, Math.min(75, Number(mercHealRule.threshold ?? 38))) / 100;
    if (c.merc.hp <= c.merc.maxHp * mRatio) tryAutomaticPotionV4(c, 'merc', 'heal');
  }
}

function stepTacticalEscapeV4(c: any, chronicle: any, sl: any): boolean {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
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

function applyLiveReaction(c: any, w: SimBattleWorldV4, attacker: any,
  event: Parameters<typeof resolveDefenseReactionV4>[2]): void {
  const enemy = w.enemies.find(e => e.id === attacker.id);
  if (!enemy) return;
  w.hero.life = c.hero.hp;
  w.hero.mana = c.hero.mana;
  w.hero.shield = c.hero.absorbShield ?? 0;
  const before = w.enemies.reduce((sum, e) => sum + e.life, 0);
  resolveDefenseReactionV4(w, enemy, event, c.defenseEvents);
  c.hero.hp = w.hero.life;
  c.hero.mp = c.hero.mana = w.hero.mana;
  c.hero.absorbShield = w.hero.shield;
  // A chained proc may retarget after its attacker dies.
  for (const target of c.enemies) {
    const sim = w.enemies.find(e => e.id === target.id);
    if (sim) target.hp = sim.life;
  }
  const damage = before - w.enemies.reduce((sum, e) => sum + e.life, 0);
  if (damage > 0) updateLiveDpsWindowV4(c, damage, 0);
}

export function incomingDamage(e: any, st: any, posture = 1, branchDr = 0): number {
  const d = (e.atkDmg || 4) * posture;
  const type = e.attackElement ?? 'phys';
  const dr = st.v41PhysDr ?? (st.damage_reduced_pct || 0) / 100;
  const result = resolveResistancesAndArmorV4({
    attackerLevel: e.lvl ?? 1,
    preMitByElement: [type === 'phys' ? d : 0, type === 'fire' ? d : 0, type === 'cold' ? d : 0,
      type === 'light' ? d : 0, type === 'poison' ? d : 0, type === 'magic' ? d : 0],
    target: {
      isMonster: false, resistances: st.v41Res ?? [0, 0, 0, 0, 0, 0],
      // Already capped by the wearer's own projection, including maximum-resistance bonuses.
      playerMaxResCaps: [75, 95, 95, 95, 95, 95], armor: st.totalDefense ?? st.defense ?? 0,
      physDr: dr, genericDr: branchDr / 100, vulnerabilityByElement: [st.v41PhysVuln ?? 0, 0, 0, 0, 0, 0],
      currentLife: 0, currentShield: 0, currentMana: 0,
    },
  });
  return Math.max(1, Math.round(result.totalMitigatedDamage));
}

export function stepEnemyCounterAndPotionsV4(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[], w?: SimBattleWorldV4): boolean {
  const postureNow = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const postureTakenMult = postureNow === 'speed' ? 1.10 : postureNow === 'survival' ? 0.88 : 1.0;
  const brDr = getActiveSlotBranchProfileV4(sl)?.combatFeel.drBonusPct ?? 0;
  const maneuverDodgeBonus = (c.tacticalManeuverBuffTicks || 0) > 0 ? 35 : 0;
  const effectiveHeroSt = maneuverDodgeBonus > 0
    ? { ...heroSt, v41_dodge_pct: Math.min(75, Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12) + maneuverDodgeBonus) }
    : heroSt;
  c.defenseEvents = [];
  const defense = { ...effectiveHeroSt };
  if (w && c.stormShieldTicks > 0) defense.v41_mana_shield_ratio = Math.max(w.hero.manaShieldRatio, c.stormShieldRatio || 0, Number(heroSt.v41_mana_shield_ratio || 0));
  if (w && c.holyShieldBuffTicks > 0) defense.shield_block_pct = Math.max(Number(heroSt.shield_block_pct || 0), w.hero.shieldBlockChance * 100);
  if ((c.mercLeashCd || 0) > 0) c.mercLeashCd -= 1;
  stepMercLeashV4(c);
  stepTacticalPotionsV4(c, postureNow);
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    const enemy = w?.enemies.find(t => t.id === e.id);
    e.elapsed = (e.elapsed || 0) + (w && (enemy?.chilledUntil ?? 0) > w.frame ? 0.8 : 1);
    if (e.elapsed >= e.totalF) {
      e.elapsed = 0;
      const hitMerc = c.merc.hp > 0 && (c.mercLeashEndTick ?? 0) <= (c.tick ?? 0) && (nextDetUint32V4() % 100) < 72;
      if (hitMerc) {
        const mBlk = Math.min(75, Math.max(0, Number(mercSt?.v41BlockPct || 0)));
        if (mBlk > 0 && (nextDetUint32V4() % 100) < mBlk) {
          c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + (mercSt.v41BlockHeal ?? 0));
          continue;
        }
        const mHit = incomingDamage(e, mercSt);
        c.merc.hp = Math.max(0, c.merc.hp - mHit);
        if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
      } else {
        const { event } = applyV41HeroIncomingHitDefenseV4(c, defense, incomingDamage(e, heroSt, postureTakenMult, brDr),
          w?.hero.manaTacticalFloor, !w || w.frame >= (w.hero.dodgeReadyFrame ?? 0));
        if (w && event) applyLiveReaction(c, w, e, event);
      }
      stepMercLeashV4(c);
      stepTacticalPotionsV4(c, postureNow);
    }
  }
  if (stepTacticalEscapeV4(c, chronicle, sl)) return true;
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
