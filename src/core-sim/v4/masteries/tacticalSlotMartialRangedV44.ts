/**
 * PerpetualDusk V4.4 (`v4.4.0`) · Martial/Shield (`4A..5B`) & Assassin/Ranger/Druid (`6A..8C`)
 * Native T-Slot (`[5]`) Continuous (`effLv = 1..40`) & `◆5 / ◆10 / ◆15` Milestone Pure Helpers.
 */

import type { Vec6 } from '../contracts/index.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/battleWorld.js';

function clampEffLv(rawLv: number): number {
  return Math.max(1, Math.min(40, Math.floor(rawLv || 1)));
}

export function compute4AParryChanceV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.48, Math.round((0.25 + 0.015 * lv) * 10000) / 10000);
}

export function compute4AParryOverflowCounterBonusV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  if (lv <= 16) return 0;
  return Math.min(0.24, Math.round(0.012 * (lv - 16) * 10000) / 10000);
}

export function compute4BMissingLifeHealRatioV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.14, Math.round((0.04 + 0.004 * (lv - 1)) * 10000) / 10000);
}

export function compute4CShockwaveSlowPctV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.18, Math.round((0.06 + 0.005 * (lv - 1)) * 10000) / 10000);
}

export function compute5ASanctumPulseRatioV44(effectiveLevelT: number, hammerCount = 1): number {
  const lv = clampEffLv(effectiveLevelT);
  const count = Math.max(1, Math.floor(hammerCount || 1));
  return Math.round((0.45 + 0.015 * (lv - 1)) * (1 + 0.12 * (count - 1)) * 10000) / 10000;
}

export function compute5BLeftArmorBonusPctV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.round((0.18 + 0.01 * (lv - 1)) * 10000) / 10000;
}

export function compute6AReloadAmmoV44(effectiveLevelT: number, milestoneTier: 0 | 5 | 10 | 15 = 0): number {
  const lv = clampEffLv(effectiveLevelT);
  return 10 + Math.floor(lv / 2) + (milestoneTier >= 5 ? 2 : 0);
}

export function compute6ASentryVolleyBonusV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.20, Math.round(0.008 * lv * 10000) / 10000);
}

export function compute6AMinePenetrationPctV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(12, Math.round(0.5 * lv * 10000) / 10000);
}

export function compute6BDodgeBonusV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.round((0.10 + 0.007 * (lv - 1)) * 10000) / 10000;
}

export function compute7APreyMarkResDebuffPctV44(effectiveLevelT: number, isEliteOrBoss = false): number {
  const lv = clampEffLv(effectiveLevelT);
  const raw = Math.min(20, Math.round((8 + 0.48 * (lv - 1)) * 10000) / 10000);
  return isEliteOrBoss ? Math.round(raw * 0.5 * 10000) / 10000 : raw;
}

export function compute7BTetherRetentionBonusV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.16, Math.round(0.006 * lv * 10000) / 10000);
}

export function compute8AStormPulseBonusV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.18, Math.round(0.007 * lv * 10000) / 10000);
}

export function compute8BRoarAttackDebuffRatioV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(0.14, Math.round((0.05 + 0.0035 * (lv - 1)) * 10000) / 10000);
}

export function compute8CReviveLifeRatioV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.min(1.0, Math.round((0.85 + 0.006 * (lv - 1)) * 10000) / 10000);
}

export function compute8CHealInjuredRatioV44(effectiveLevelT: number): number {
  const lv = clampEffLv(effectiveLevelT);
  return Math.round((0.20 + 0.007 * (lv - 1)) * 10000) / 10000;
}

export function resolveEnemyTargetResDebuffVecV44(frame: number, enemy: SimEnemyEntityV4): Vec6 | undefined {
  const inhActive = (enemy.inhResistStripEndFrame ?? 0) > frame ? (enemy.inhResistStripPct ?? 0) : 0;
  const rawHost = enemy.inhResistStripEndFrame !== undefined && enemy.hostResistStrip === enemy.inhResistStripPct
    ? 0
    : (enemy.hostResistStrip ?? 0);
  const strip = Math.max(rawHost, inhActive);
  const markActive = Boolean(enemy.markedPrey) && (enemy.preyMarkEndFrame === undefined || enemy.preyMarkEndFrame > frame);
  const preyDebuff = markActive ? (enemy.preyMarkResDebuffPct ?? 0) : 0;
  if (strip <= 0 && preyDebuff <= 0) return undefined;
  const physElem = strip + preyDebuff;
  return [physElem, physElem, physElem, physElem, physElem, strip];
}

export function apply7APreyMarkToEnemyV44(
  enemy: SimEnemyEntityV4,
  frame: number,
  effectiveLevelT: number,
  milestoneTier: 0 | 5 | 10 | 15,
): void {
  const rawPct = compute7APreyMarkResDebuffPctV44(effectiveLevelT, false);
  enemy.markedPrey = true;
  enemy.preyMarkEndFrame = frame + 150;
  enemy.preyMarkRawPct = rawPct;
  enemy.preyMarkResDebuffPct = enemy.isEliteOrBoss ? Math.round(rawPct * 0.5 * 10000) / 10000 : rawPct;
  enemy.preyMarkTransferOnDeath = milestoneTier >= 10;
}

export function transfer7APreyMarkOnDeathV44(w: SimBattleWorldV4, deadEnemy: SimEnemyEntityV4): SimEnemyEntityV4 | null {
  const remEnd = deadEnemy.preyMarkEndFrame ?? 0;
  const canTransfer = Boolean(deadEnemy.markedPrey && deadEnemy.preyMarkTransferOnDeath && remEnd > w.frame);
  const rawPct = deadEnemy.preyMarkRawPct ?? 8;
  deadEnemy.markedPrey = false;
  deadEnemy.preyMarkEndFrame = undefined;
  deadEnemy.preyMarkResDebuffPct = undefined;
  deadEnemy.preyMarkTransferOnDeath = false;
  if (!canTransfer) return null;

  const candidates = w.enemies
    .filter((e) => e.life > 0 && e.id !== deadEnemy.id && Math.hypot(e.x - deadEnemy.x, e.y - deadEnemy.y) <= 6)
    .sort((a, b) => {
      const eliteDiff = (b.isEliteOrBoss ? 1 : 0) - (a.isEliteOrBoss ? 1 : 0);
      if (eliteDiff !== 0) return eliteDiff;
      const distDiff = Math.hypot(a.x - deadEnemy.x, a.y - deadEnemy.y) - Math.hypot(b.x - deadEnemy.x, b.y - deadEnemy.y);
      return distDiff !== 0 ? distDiff : (a.id < b.id ? -1 : 1);
    });
  if (candidates.length === 0) return null;
  const next = candidates[0];
  next.markedPrey = true;
  next.preyMarkEndFrame = remEnd;
  next.preyMarkRawPct = rawPct;
  next.preyMarkResDebuffPct = next.isEliteOrBoss ? Math.round(rawPct * 0.5 * 10000) / 10000 : rawPct;
  next.preyMarkTransferOnDeath = true;
  return next;
}

export function isHeroHardControlImmuneV44(w: Pick<SimBattleWorldV4, 'frame' | 'hero' | 'activeAction'>): boolean {
  const h = w.hero;
  if ((h.parry4AHardControlImmune && (h.parry4AWindowEndFrame ?? 0) > w.frame)) return true;
  if ((h.leap4CArmorAndImmuneEndFrame ?? 0) > w.frame) return true;
  if (w.activeAction && h.feral8BUninterruptibleRootId && w.activeAction.rootId === h.feral8BUninterruptibleRootId) {
    return true;
  }
  return false;
}

export function resolveEffectiveHeroLiveArmorV44(w: Pick<SimBattleWorldV4, 'frame' | 'hero'>): number {
  let mult = 1;
  if ((w.hero.leap4CArmorAndImmuneEndFrame ?? 0) > w.frame) mult += 0.25;
  if ((w.hero.bastion5BArmorEndFrame ?? 0) > w.frame) mult += w.hero.bastion5BArmorBonusPct ?? 0;
  return Math.round(Math.max(0, w.hero.liveArmor) * mult);
}

export function resolveEffectiveHeroGenericDrV44(
  w: Pick<SimBattleWorldV4, 'frame' | 'hero' | 'persistentObjects' | 'build'>,
): number {
  let dr = 0;
  if ((w.hero.crimson4BDrEndFrame ?? 0) > w.frame) dr = Math.max(dr, 0.15);
  if ((w.hero.feralStanceTransitionDrEndFrame ?? 0) > w.frame) dr = Math.max(dr, 0.06);
  const in8AField =
    (w.hero.storm8AFieldDrEndFrame ?? 0) > w.frame &&
    w.persistentObjects.some(
      (o) =>
        o.maxCountGroup === '8a_cataclysm_fields' &&
        o.terminationReason === null &&
        Math.hypot(o.pos.x - w.hero.pos.x, o.pos.y - w.hero.pos.y) <= o.radius + 0.5,
    );
  if (in8AField) dr = Math.max(dr, 0.14);
  return dr;
}

export function resolveEffectiveHeroDodgeChanceV44(w: Pick<SimBattleWorldV4, 'frame' | 'hero'>): number {
  const base = w.hero.dodgeChance ?? 0;
  const bonus = (w.hero.poise6BDodgeEndFrame ?? 0) > w.frame ? (w.hero.poise6BDodgeBonus ?? 0) : 0;
  return Math.min(0.60, Math.max(0, base + bonus));
}

export function overlayLiveHostTacticalDefenseV44(
  heroSt: any,
  brDrPct: number,
  w?: Pick<SimBattleWorldV4, 'frame' | 'hero' | 'persistentObjects' | 'build'>,
): { readonly heroStEff: any; readonly brDrEffPct: number } {
  if (!w) return { heroStEff: heroSt, brDrEffPct: brDrPct };
  const tacDrPct = resolveEffectiveHeroGenericDrV44(w) * 100;
  let armorMult = 1;
  if ((w.hero.leap4CArmorAndImmuneEndFrame ?? 0) > w.frame) armorMult += 0.25;
  if ((w.hero.bastion5BArmorEndFrame ?? 0) > w.frame) armorMult += w.hero.bastion5BArmorBonusPct ?? 0;
  const has1BRes = (w.hero.temp1BFireColdResEndFrame ?? 0) > w.frame;
  const has5BRes = (w.hero.temp5BAllElemResEndFrame ?? 0) > w.frame;
  if (armorMult === 1 && !has1BRes && !has5BRes) {
    return { heroStEff: heroSt, brDrEffPct: Math.min(50, brDrPct + tacDrPct) };
  }
  const nextSt = { ...heroSt };
  if (armorMult > 1) {
    const rawDef = Number(heroSt?.totalDefense ?? heroSt?.defense ?? 0);
    nextSt.totalDefense = Math.round(rawDef * armorMult);
    nextSt.defense = nextSt.totalDefense;
  }
  if (has1BRes || has5BRes) {
    const baseRes: number[] = Array.isArray(heroSt?.v41Res) ? [...heroSt.v41Res] : [0, 0, 0, 0, 0, 0];
    const addFc = (has1BRes ? 8 : 0) + (has5BRes ? 8 : 0);
    const addOther = has5BRes ? 8 : 0;
    nextSt.v41Res = [
      baseRes[0] ?? 0,
      Math.min(Number(heroSt?.max_fire_resist_cap ?? 75), (baseRes[1] ?? 0) + addFc),
      Math.min(Number(heroSt?.max_cold_resist_cap ?? 75), (baseRes[2] ?? 0) + addFc),
      Math.min(Number(heroSt?.max_lightning_resist_cap ?? 75), (baseRes[3] ?? 0) + addOther),
      Math.min(Number(heroSt?.max_poison_resist_cap ?? 75), (baseRes[4] ?? 0) + addOther),
      Math.min(Number(heroSt?.max_magic_resist_cap ?? 75), (baseRes[5] ?? 0) + addOther),
    ];
  }
  return { heroStEff: nextSt, brDrEffPct: Math.min(50, brDrPct + tacDrPct) };
}
