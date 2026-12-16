/**
 * PerpetualDusk V4 / V4.1 · Pure Zero-DOM Class-Specific Live Combat Skill Rotation & Resource Loops
 * Drives authentic `[5] T` / `[6] P` (builder) / `[7] Q` (spender/release) / `[8] U` (empower) rotations
 * across all 18 V4 primary masteries (1A..8C), including Assassin 6B Phoenix Charge (`0..6`) build-and-spend.
 */

import { getGambitThresholdMeta } from '../../formulas/statsAndPierce.js';
import { pushLog, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { nextDetUint32V4 } from './shellDagAndSlotsV4.js';

export type HotbarSkillSlotKey = 'curse_lr' | 'static_field' | 'chain_light' | 'light_bolt';

export interface ClassSkillDecisionV4 {
  readonly skKey: HotbarSkillSlotKey;
  readonly targetCount: number;
  readonly damageMult: number;
}

export function decayClassBuffTimersV4(c: any): void {
  const timerKeys = [
    'stormShieldTicks', 'gravityWardTicks', 'timeDilationTicks',
    'holyShieldBuffTicks', 'consecrationTicks', 'shadowFadeTicks',
    'qiCycleTicks', 'arrowRainTicks', 'packStampedeCd',
    'hurricaneArmorTicks', 'feralRageTicks',
    'tacticalManeuverCd', 'tacticalManeuverBuffTicks', 'absorbShieldTicks',
  ];
  for (const tk of timerKeys) {
    if ((c[tk] || 0) > 0) c[tk] -= 1;
  }
  if ((c.hero?.absorbShield || 0) > 0) {
    if ((c.absorbShieldTicks || 0) <= 0) {
      const decay = Math.max(1, Math.ceil(c.hero.absorbShield * 0.04));
      c.hero.absorbShield = Math.max(0, c.hero.absorbShield - decay);
    }
  }
  for (const e of c.enemies || []) {
    if ((e.huntersMarkTicks || 0) > 0) e.huntersMarkTicks -= 1;
    if ((e.poisonDotTicks || 0) > 0) e.poisonDotTicks -= 1;
    if ((e.bleedDotTicks || 0) > 0) e.bleedDotTicks -= 1;
  }
  if ((StageBridge as any)?.sentryLaserFrames > 0) {
    (StageBridge as any).sentryLaserFrames -= 1;
  }
}

type TacticalPostureV4 = 'speed' | 'balanced' | 'survival';

function resolveActiveTacticalPostureV4(sl: any): TacticalPostureV4 {
  const raw = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  return raw === 'speed' || raw === 'survival' ? raw : 'balanced';
}

function isGambitSkillRuleTriggeredV4(
  r: any,
  c: any,
  chronicle: any,
  sl: any,
  alive: any[],
): boolean {
  if (!r || r.enabled === false) return false;
  const th = Number(r.threshold ?? 0);
  const pri = String(sl?.primaryMastery || 'storm_sorcery');
  if (r.kind === 'chain_light') return alive.length >= Math.max(1, th);
  if (r.kind === 'static_field') {
    const doc = sl?.charBuild?.doctrine || 'A';
    const threshold = getGambitThresholdMeta(r, pri, doc, resolveActiveTacticalPostureV4(sl)).effectiveVal;
    if (pri === 'shadow_assassin') return (doc === 'B' ? chronicle.martialCharges : chronicle.trapOverloadCharges) >= threshold;
    if (pri === 'horadric_arcanist') return chronicle.arcaneHeat >= threshold;
    if (pri === 'zealot_penitent') return c.penitentRage >= threshold;
    if (pri === 'holy_crusader') return [c.hero, c.merc].some(u => u?.hp > 0 && u.hp * 100 <= u.maxHp * threshold);
    return pri === 'storm_sorcery' && alive.some(e => (e.isBoss || e.isElite) && e.hp * 100 >= e.maxHp * threshold);
  }
  if (r.kind === 'light_bolt') {
    if (th > 0 && th <= 100) {
      const hpPct = ((c.hero?.hp || 1) / Math.max(1, c.hero?.maxHp || 1)) * 100;
      if (hpPct <= th && (c.hero?.absorbShield || 0) <= 20) return true;
    }
    return false;
  }
  if (r.kind === 'curse_lr') {
    if (th > 0) return alive.length >= Math.min(4, Math.max(1, th)) && (alive[0]?.lowerResistTicks || 0) <= 0;
    return false;
  }
  return false;
}

function enforceGambitSkillFiltersV4(
  candidate: ClassSkillDecisionV4,
  c: any,
  chronicle: any,
  sl: any,
  alive: any[],
  ready: (key: HotbarSkillSlotKey) => boolean,
): ClassSkillDecisionV4 | null {
  const rules: any[] = Array.isArray(Game.gambits) ? Game.gambits : [];
  const legal = (key: HotbarSkillSlotKey) => ready(key) && !rules.some(r => r?.kind === key && r.enabled === false);
  const ward = rules.find(r => r?.kind === 'anti_affix_ward' && r.enabled !== false);
  if (ward && legal('light_bolt') && c.hero.hp * 100 < c.hero.maxHp * Number(ward.threshold ?? 86)
    && !(c.hero.absorbShield > 10 || c.stormShieldTicks > 0 || c.holyShieldBuffTicks > 0 || c.gravityWardTicks > 0)
    && alive.some(e => e.isUber || e.affixes?.some((a: any) => ['conviction_aura', 'fanaticism_aura', 'cursed'].includes(a.id ?? a)))) {
    return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.02 };
  }
  for (const r of rules) {
    if (!r || !['curse_lr', 'static_field', 'chain_light', 'light_bolt'].includes(r.kind) || !legal(r.kind)) continue;
    if (r.kind === candidate.skKey) break;
    if (isGambitSkillRuleTriggeredV4(r, c, chronicle, sl, alive)) {
      return { skKey: r.kind, targetCount: r.kind === 'chain_light' ? 4 : 2, damageMult: r.kind === 'chain_light' ? 1.38 : 1.05 };
    }
  }
  if (legal(candidate.skKey)) return candidate;
  return legal('static_field') ? { skKey: 'static_field', targetCount: 2, damageMult: 1.05 } : null;
}

function decideMartialOrHybridSkillV4(
  c: any,
  chronicle: any,
  pri: string,
  doctrine: string,
  alive: any[],
  posture: TacticalPostureV4,
  heroSt?: any,
): ClassSkillDecisionV4 {
  const hasBoss = alive.some((e) => e.isBoss || e.isElite);
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  const hpRatio = (c.hero?.hp || 1) / Math.max(1, c.hero?.maxHp || 1);

  if (pri === 'shadow_assassin') {
    if (doctrine === 'B') {
      const orbs = Math.max(0, Number(chronicle?.martialCharges || 0));
      const releaseThreshold = fast ? (hasBoss ? 4 : 2) : safe ? (hasBoss ? 6 : 4) : (hasBoss ? 6 : (c.qiCycleTicks || 0) > 0 ? 5 : 3);
      if ((c.shadowFadeTicks || 0) <= (safe ? 30 : 0) && (!fast || hpRatio < 0.7)) return { skKey: 'curse_lr', targetCount: 2, damageMult: 0.95 };
      if (!fast && (c.qiCycleTicks || 0) <= 0 && orbs >= 2) return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.05 };
      if (orbs < releaseThreshold) return { skKey: 'static_field', targetCount: 2, damageMult: 1.05 };
      return { skKey: 'chain_light', targetCount: 4, damageMult: 1.35 + orbs * 0.34 };
    }
    const maxSentries = Math.max(5, Number(heroSt?.v41_construct_cap || 6) - 1);
    const sents = Math.max(0, Number(chronicle?.activeSentries || 0));
    const ov = Math.max(0, Number(chronicle?.trapOverloadCharges || 0));
    return sents < (fast ? 3 : maxSentries) || ov < (fast ? 2 : 3)
      ? { skKey: 'static_field', targetCount: 3, damageMult: 1.08 }
      : { skKey: 'chain_light', targetCount: 4, damageMult: 1.45 + sents * 0.06 };
  }
  if (pri === 'zealot_penitent') {
    const rage = Math.max(0, Number(c.penitentRage || 0));
    const slamStage = Math.max(0, Number(c.heavySlamStage || 0));
    if ((c.hero.absorbShield || 0) <= (safe ? 25 : 0) && (!fast || hpRatio < 0.65) && c.tick % 125 < 18) {
      return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
    }
    if (doctrine === 'C') {
      if (c.tick % 130 < 15) return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.2 };
      return slamStage < (fast ? 1 : 2) || rage < (fast ? 30 : 45)
        ? { skKey: 'static_field', targetCount: 3, damageMult: 1.18 }
        : { skKey: 'chain_light', targetCount: 4, damageMult: 1.85 };
    }
    return rage < (fast ? 35 : safe ? 62 : 55)
      ? { skKey: 'static_field', targetCount: 2, damageMult: 1.1 }
      : { skKey: 'chain_light', targetCount: 4, damageMult: 1.48 };
  }
  if (pri === 'holy_crusader') {
    if ((c.holyShieldBuffTicks || 0) <= (safe ? 35 : 0) && (!fast || hpRatio < 0.65)) return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
    if (!fast && (c.consecrationTicks || 0) <= 0 && c.tick % 110 < 14) return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.05 };
    if (doctrine === 'B') {
      return Number(chronicle?.smiteCounter || 0) < (fast ? 1 : 2)
        ? { skKey: 'static_field', targetCount: 1, damageMult: 1.24 }
        : { skKey: 'chain_light', targetCount: 3, damageMult: 1.58 };
    }
    return Number(chronicle?.orbitingHammers || 0) < (fast ? 2 : 4)
      ? { skKey: 'static_field', targetCount: 3, damageMult: 1.14 }
      : { skKey: 'chain_light', targetCount: 4, damageMult: 1.42 };
  }
  const marked = alive[0] && (alive[0].huntersMarkTicks || 0) > 0;
  if (!marked && (!fast || hasBoss)) return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.02 };
  return Number(c.rangerPoiseStacks || 0) < (fast ? 1 : 2)
    ? { skKey: 'static_field', targetCount: 2, damageMult: 1.12 }
    : { skKey: 'chain_light', targetCount: 4, damageMult: 1.44 };
}

export function decideNextHeroSkillV4(
  c: any,
  chronicle: any,
  sl: any,
  doctrine: string,
  alive: any[],
  heroSt: any,
  ready: (key: HotbarSkillSlotKey) => boolean,
): ClassSkillDecisionV4 | null {
  if (c.queuedManualSkill) {
    const qk = c.queuedManualSkill as HotbarSkillSlotKey;
    c.queuedManualSkill = null;
    if (ready(qk)) return { skKey: qk, targetCount: qk === 'chain_light' ? 4 : 2, damageMult: 1.12 };
  }
  const posture = resolveActiveTacticalPostureV4(sl);
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  const hpRatio = (c.hero?.hp || 1) / Math.max(1, c.hero?.maxHp || 1);
  const pri = String(sl?.primaryMastery || 'storm_sorcery');

  let rawDecision: ClassSkillDecisionV4;
  if (pri === 'shadow_assassin' || pri === 'zealot_penitent' || pri === 'holy_crusader' || pri === 'valkyrie_ranger') {
    rawDecision = decideMartialOrHybridSkillV4(c, chronicle, pri, doctrine, alive, posture, heroSt);
  } else if (pri === 'horadric_arcanist') {
    const heat = Number(chronicle?.arcaneHeat ?? 30);
    if (doctrine === 'B') {
      rawDecision = (c.gravityWardTicks || 0) <= (safe ? 30 : 0) && (!fast || hpRatio < 0.7)
        ? { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 }
        : heat < (fast ? 65 : 80)
          ? { skKey: 'static_field', targetCount: 3, damageMult: 1.08 }
          : { skKey: 'chain_light', targetCount: 4, damageMult: 1.72 };
    } else if ((c.timeDilationTicks || 0) <= (safe ? 30 : 0) && (!fast || hpRatio < 0.7)) {
      rawDecision = { skKey: 'light_bolt', targetCount: 3, damageMult: 1.05 };
    } else if (heat > 88) {
      rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.05 };
    } else {
      rawDecision = heat < (fast ? 48 : 62)
        ? { skKey: 'static_field', targetCount: 2, damageMult: 1.06 }
        : { skKey: 'chain_light', targetCount: 4, damageMult: 1.38 };
    }
  } else if (pri === 'necrotic_artifice') {
    rawDecision = (c.hero.absorbShield || 0) < (safe ? 35 : 18) && (!fast || hpRatio < 0.65) && c.tick % 115 < 14
      ? { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 }
      : Number(chronicle?.corpsesOnStage || 0) < (fast ? 1 : 2)
        ? { skKey: 'static_field', targetCount: 3, damageMult: 1.08 }
        : { skKey: 'chain_light', targetCount: 4, damageMult: 1.46 };
  } else if (pri === 'primal_druid') {
    rawDecision = (c.hero.absorbShield || 0) < (safe ? 35 : 15) && (!fast || hpRatio < 0.65) && c.tick % 120 < 14
      ? { skKey: 'light_bolt', targetCount: 2, damageMult: 1.02 }
      : Number(c.druidPrimalStacks || 0) < (fast ? 1 : 2)
        ? { skKey: 'static_field', targetCount: 3, damageMult: 1.12 }
        : { skKey: 'chain_light', targetCount: 4, damageMult: 1.48 };
  } else if ((c.stormShieldTicks || 0) <= (safe ? 35 : 0) && (!fast || hpRatio < 0.7)) {
    rawDecision = { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
  } else if (!fast && c.tick % 110 < 14) {
    rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.08 };
  } else {
    rawDecision = Number(c.elemBuildStacks || 0) < (fast ? 1 : 2)
      ? { skKey: 'static_field', targetCount: 2, damageMult: 1.1 }
      : { skKey: 'chain_light', targetCount: 4, damageMult: 1.4 };
  }
  return enforceGambitSkillFiltersV4(rawDecision, c, chronicle, sl, alive, ready);
}

function applyAssassinHitResourceV4(
  c: any,
  chronicle: any,
  heroSt: any,
  doctrine: string,
  skKey: HotbarSkillSlotKey,
  hitTargets: any[],
  tickDmgSum: number,
): boolean {
  if (doctrine === 'B') {
    const prevOrbs = Math.max(0, Number(chronicle.martialCharges || 0));
    if (skKey === 'curse_lr') {
      c.shadowFadeTicks = 200;
      return false;
    }
    if (skKey === 'light_bolt') {
      c.qiCycleTicks = 200;
      c.hero.absorbShield = Math.round(c.hero.maxHp * 0.16);
      c.absorbShieldTicks = 175;
      return false;
    }
    if (skKey === 'static_field') {
      const bonusOrb = Number(heroSt.increased_attack_speed || 0) >= 35 && (nextDetUint32V4() % 100) < 40 ? 2 : 1;
      const nextOrbs = Math.min(6, prevOrbs + bonusOrb);
      chronicle.martialCharges = nextOrbs;
      (StageBridge as any).martialCharges = nextOrbs;
      pushLog(`🗡 【聚势爪击】连击攒气 +${nextOrbs - prevOrbs}：当前凤凰聚气球 ${nextOrbs}/6 枚！`, 'text-amber-200');
      return true;
    }
    if (skKey === 'chain_light' && prevOrbs > 0) {
      const retainChance = Math.min(85, 25 + ((c.qiCycleTicks || 0) > 0 ? 30 : 0) + Math.floor(Number(heroSt.increased_attack_speed || 0) * 0.25));
      let retained = 0;
      for (let i = 0; i < prevOrbs; i++) {
        if ((nextDetUint32V4() % 100) < retainChance) retained += 1;
      }
      const spent = Math.max(1, prevOrbs - retained);
      const remain = Math.max(0, prevOrbs - spent);
      chronicle.martialCharges = remain;
      (StageBridge as any).martialCharges = remain;
      pushLog(`🔥 【凤凰踢击释放】消耗 ${spent} 枚聚气球（回环保留 ${remain} 枚），命中 ${hitTargets[0]?.name || '敌群'} 造成 ${tickDmgSum} 点终结伤害！`, 'text-orange-300 font-semibold');
      return true;
    }
    return false;
  }
  const maxSentries = Math.max(5, Number(heroSt?.v41_construct_cap || 6) - 1);
  if (skKey === 'static_field' || skKey === 'light_bolt') {
    chronicle.trapOverloadCharges = Math.min(3, Number(chronicle.trapOverloadCharges || 0) + 1);
  }
  if (skKey === 'static_field') {
    chronicle.activeSentries = Math.min(maxSentries, Number(chronicle.activeSentries || 0) + 1);
    (StageBridge as any).activeSentries = chronicle.activeSentries;
    (StageBridge as any).sentryLaserFrames = 18;
  } else if (skKey === 'chain_light') {
    chronicle.trapOverloadCharges = 0;
    (StageBridge as any).sentryLaserFrames = 24;
  }
  return false;
}

export function applySkillHitResourceTransitionV4(
  c: any,
  chronicle: any,
  sl: any,
  heroSt: any,
  doctrine: string,
  skKey: HotbarSkillSlotKey,
  hitTargets: any[],
  tickDmgSum: number,
): boolean {
  if (!chronicle) return false;
  const pri = String(sl?.primaryMastery || 'storm_sorcery');
  if (pri === 'shadow_assassin') return applyAssassinHitResourceV4(c, chronicle, heroSt, doctrine, skKey, hitTargets, tickDmgSum);
  if (pri === 'zealot_penitent') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.2); c.absorbShieldTicks = 175; }
    else if (skKey === 'static_field') {
      c.penitentRage = Math.min(100, Number(c.penitentRage || 0) + 28);
      c.heavySlamStage = Math.min(3, Number(c.heavySlamStage || 0) + 1);
    } else if (skKey === 'chain_light') {
      const wasMaxSlam = doctrine === 'C' && Number(c.heavySlamStage || 0) >= 2;
      c.penitentRage = Math.max(0, Number(c.penitentRage || 0) - 45);
      c.heavySlamStage = 0;
      if (wasMaxSlam) {
        pushLog(`🪓 【蓄势重击·破军余震】满阶巨武震地命中 ${hitTargets[0]?.name || '敌群'}，造成 ${tickDmgSum} 点破甲重创！`, 'text-amber-300 font-semibold');
        return true;
      }
    }
    return false;
  }
  if (pri === 'horadric_arcanist') {
    if (skKey === 'light_bolt') { if (doctrine === 'B') c.gravityWardTicks = 200; else c.timeDilationTicks = 200; }
    else if (skKey === 'curse_lr') chronicle.arcaneHeat = Math.max(58, Number(chronicle.arcaneHeat || 50) - 18);
    else if (skKey === 'static_field') chronicle.arcaneHeat = Math.min(96, Number(chronicle.arcaneHeat || 25) + 22);
    else if (skKey === 'chain_light') chronicle.arcaneHeat = doctrine === 'B' ? 28 : Math.min(84, Math.max(62, Number(chronicle.arcaneHeat || 70) - 6));
    return false;
  }
  if (pri === 'holy_crusader') {
    if (skKey === 'light_bolt') c.holyShieldBuffTicks = 220;
    else if (skKey === 'curse_lr') c.consecrationTicks = 180;
    else if (skKey === 'static_field') {
      if (doctrine === 'B') chronicle.smiteCounter = Math.min(3, Number(chronicle.smiteCounter || 0) + 1);
      else { chronicle.orbitingHammers = Math.min(6, Number(chronicle.orbitingHammers || 0) + 2); (StageBridge as any).orbitingHammers = chronicle.orbitingHammers; }
    } else if (skKey === 'chain_light') {
      if (doctrine === 'B') chronicle.smiteCounter = 0;
      else { chronicle.orbitingHammers = Math.max(2, Number(chronicle.orbitingHammers || 4) - 2); (StageBridge as any).orbitingHammers = chronicle.orbitingHammers; }
    }
    return false;
  }
  if (pri === 'necrotic_artifice') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.22); c.absorbShieldTicks = 175; }
    else if (skKey === 'static_field') { chronicle.corpsesOnStage = Math.min(6, Number(chronicle.corpsesOnStage || 0) + 2); for (const t of hitTargets) t.poisonDotTicks = 125; }
    else if (skKey === 'chain_light') chronicle.corpsesOnStage = Math.max(0, Number(chronicle.corpsesOnStage || 0) - 2);
    return false;
  }
  if (pri === 'valkyrie_ranger') {
    if (skKey === 'curse_lr') { for (const t of hitTargets) t.huntersMarkTicks = 200; }
    else if (skKey === 'static_field' || skKey === 'light_bolt') c.rangerPoiseStacks = Math.min(3, Number(c.rangerPoiseStacks || 0) + 1);
    else if (skKey === 'chain_light') { c.rangerPoiseStacks = 0; c.arrowRainTicks = 125; }
    return false;
  }
  if (pri === 'primal_druid') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.2); c.absorbShieldTicks = 175; }
    else if (skKey === 'static_field') c.druidPrimalStacks = Math.min(3, Number(c.druidPrimalStacks || 0) + 1);
    else if (skKey === 'chain_light') { c.druidPrimalStacks = 0; c.packStampedeCd = 75; }
    return false;
  }
  if (skKey === 'light_bolt') { c.stormShieldTicks = 220; c.stormShieldRatio = 0.28; }
  else if (skKey === 'static_field') c.elemBuildStacks = Math.min(3, Number(c.elemBuildStacks || 0) + 1);
  else if (skKey === 'chain_light') c.elemBuildStacks = 0;
  return false;
}
