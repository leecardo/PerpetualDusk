/**
 * PerpetualDusk V4 / V4.1 / V4.3 · Pure Zero-DOM Class-Specific Live Combat Skill Rotation & Resource Loops
 * Drives authentic `[5] T` / `[6] P` (builder) / `[7] Q` (spender/release) / `[8] U` (empower) rotations
 * across all 18 V4 primary masteries (1A..8C), checking per-slot readiness before committing and never
 * allowing V3 legacy gambit thresholds on `[6] P` to hijack `[5] T`, `[7] Q`, or `[8] U`.
 */

import { pushLog, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { clearManualHeroSkillQueueV43, isManualSkillGraceExpiredV43 } from './manualSkillPreemptV43.js';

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

function makeLegalSlotCheckV4(ready: (key: HotbarSkillSlotKey) => boolean): (key: HotbarSkillSlotKey) => boolean {
  const rules: any[] = Array.isArray(Game.gambits) ? Game.gambits : [];
  return (key: HotbarSkillSlotKey) => ready(key) && !rules.some((r) => r?.kind === key && r.enabled === false);
}

function enforceGambitSkillFiltersV4(
  candidate: ClassSkillDecisionV4 | null,
  c: any,
  chronicle: any,
  sl: any,
  alive: any[],
  legal: (key: HotbarSkillSlotKey) => boolean,
): ClassSkillDecisionV4 | null {
  const rules: any[] = Array.isArray(Game.gambits) ? Game.gambits : [];
  const ward = rules.find((r) => r?.kind === 'anti_affix_ward' && r.enabled !== false);
  if (
    ward &&
    legal('light_bolt') &&
    c.hero.hp * 100 < c.hero.maxHp * Number(ward.threshold ?? 86) &&
    !(c.hero.absorbShield > 10 || c.stormShieldTicks > 0 || c.holyShieldBuffTicks > 0 || c.gravityWardTicks > 0) &&
    alive.some((e) => e.isUber || e.affixes?.some((a: any) => ['conviction_aura', 'fanaticism_aura', 'cursed'].includes(a.id ?? a)))
  ) {
    return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.02 };
  }
  if (candidate?.skKey === 'chain_light' && String(sl?.primaryMastery || '') === 'shadow_assassin' && legal('static_field')) {
    for (const r of rules) {
      if (!r || r.enabled === false) continue;
      if (r.kind === 'chain_light') break;
      if (r.kind === 'static_field' && !r.id) {
        const doc = sl?.charBuild?.doctrine || 'A';
        const charges = Number(doc === 'B' ? chronicle?.martialCharges : chronicle?.trapOverloadCharges) || 0;
        if (charges >= Math.max(1, Number(r.threshold ?? 2))) {
          return { skKey: 'static_field', targetCount: 3, damageMult: 1.08 };
        }
      }
    }
  }
  if (!candidate) return null;
  if (legal(candidate.skKey)) return candidate;
  if (legal('static_field')) return { skKey: 'static_field', targetCount: 2, damageMult: 1.05 };
  if (legal('chain_light')) return { skKey: 'chain_light', targetCount: 3, damageMult: 1.32 };
  if (legal('light_bolt')) return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
  if (legal('curse_lr')) return { skKey: 'curse_lr', targetCount: 2, damageMult: 1.05 };
  return null;
}

function decideAssassinSkillV4(
  c: any,
  chronicle: any,
  doctrine: string,
  hasBoss: boolean,
  fast: boolean,
  safe: boolean,
  hpRatio: number,
  legal: (key: HotbarSkillSlotKey) => boolean,
  heroSt?: any,
): ClassSkillDecisionV4 | null {
  if (doctrine === 'B') {
    const orbs = Math.max(0, Number(chronicle?.martialCharges || 0));
    const releaseThreshold = fast ? (hasBoss ? 4 : 2) : safe ? (hasBoss ? 6 : 4) : (hasBoss ? 6 : (c.qiCycleTicks || 0) > 0 ? 5 : 3);
    if (legal('curse_lr') && (c.shadowFadeTicks || 0) <= (safe ? 30 : 0) && (!fast || hpRatio < 0.7)) {
      return { skKey: 'curse_lr', targetCount: 2, damageMult: 0.95 };
    }
    if (legal('light_bolt') && (c.qiCycleTicks || 0) <= 0 && orbs >= (fast ? 3 : 2)) {
      return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.05 };
    }
    if (orbs >= releaseThreshold && legal('chain_light')) {
      return { skKey: 'chain_light', targetCount: 4, damageMult: 1.35 + orbs * 0.34 };
    }
    return legal('static_field') ? { skKey: 'static_field', targetCount: 2, damageMult: 1.05 } : null;
  }
  const targetConstructs = fast ? 2 : 3;
  const sents = Math.max(0, Number(chronicle?.activeSentries || 0));
  const ov = Math.max(0, Number(chronicle?.trapOverloadCharges || 0));
  const weave6A = sents >= 2 && (sents < 5 || ov === 0);
  if (legal('light_bolt') && (c.qiCycleTicks || 0) <= 0 && weave6A) {
    return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.05 };
  }
  if (legal('curse_lr') && weave6A && (c.shadowFadeTicks || 0) <= 0) {
    return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.04 };
  }
  if (sents >= targetConstructs && ov >= (fast ? 1 : 2)) {
    if (legal('chain_light')) return { skKey: 'chain_light', targetCount: 4, damageMult: 1.45 + sents * 0.06 };
    return legal('static_field') && (c.tick || 0) % 8 === 0 ? { skKey: 'static_field', targetCount: 3, damageMult: 1.08 } : null;
  }
  return legal('static_field') ? { skKey: 'static_field', targetCount: 3, damageMult: 1.08 } : null;
}

function decideMartialOrHybridSkillV4(
  c: any,
  chronicle: any,
  pri: string,
  doctrine: string,
  branch: string,
  alive: any[],
  posture: TacticalPostureV4,
  legal: (key: HotbarSkillSlotKey) => boolean,
  heroSt?: any,
): ClassSkillDecisionV4 | null {
  const hasBoss = alive.some((e) => e.isBoss || e.isElite);
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  const hpRatio = (c.hero?.hp || 1) / Math.max(1, c.hero?.maxHp || 1);

  if (pri === 'shadow_assassin') {
    return decideAssassinSkillV4(c, chronicle, doctrine, hasBoss, fast, safe, hpRatio, legal, heroSt);
  }

  if (pri === 'zealot_penitent') {
    const rage = Math.max(0, Number(c.penitentRage || 0));
    const slamStage = Math.max(0, Number(c.heavySlamStage || 0));
    if (legal('light_bolt') && (c.hero.absorbShield || 0) <= (safe ? 25 : 0) && (c.absorbShieldTicks || 0) <= 0) {
      return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
    }
    if (legal('curse_lr') && (c.consecrationTicks || 0) <= 0) {
      return { skKey: 'curse_lr', targetCount: doctrine === 'C' ? 3 : 2, damageMult: doctrine === 'C' ? 1.2 : 1.08 };
    }
    if (doctrine === 'C') {
      if (slamStage >= (fast ? 1 : 2) && rage >= (fast ? 30 : 45) && legal('chain_light')) {
        return { skKey: 'chain_light', targetCount: 4, damageMult: 1.85 };
      }
      return legal('static_field') ? { skKey: 'static_field', targetCount: 3, damageMult: 1.18 } : null;
    }
    if (rage >= (fast ? 35 : safe ? 62 : 55) && legal('chain_light')) {
      return { skKey: 'chain_light', targetCount: 4, damageMult: 1.48 };
    }
    return legal('static_field') ? { skKey: 'static_field', targetCount: 2, damageMult: 1.1 } : null;
  }

  if (pri === 'holy_crusader') {
    const hammers = Number(chronicle?.orbitingHammers || 0);
    if (legal('light_bolt') && (c.holyShieldBuffTicks || 0) <= (safe ? 35 : 0)) {
      return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
    }
    if (legal('curse_lr') && (c.consecrationTicks || 0) <= 0 && (doctrine === 'B' || hammers >= 2)) {
      return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.1 };
    }
    if (doctrine === 'B') {
      if (Number(chronicle?.smiteCounter || 0) >= (fast ? 1 : 2) && legal('chain_light')) {
        return { skKey: 'chain_light', targetCount: 3, damageMult: 1.58 };
      }
      return legal('static_field') ? { skKey: 'static_field', targetCount: 1, damageMult: 1.24 } : null;
    }
    const hammerGoal = fast ? 2 : 3;
    if (hammers >= hammerGoal) {
      if (legal('chain_light')) return { skKey: 'chain_light', targetCount: 4, damageMult: 1.42 };
      return legal('static_field') && (c.tick || 0) % 9 === 0 ? { skKey: 'static_field', targetCount: 3, damageMult: 1.14 } : null;
    }
    return legal('static_field') ? { skKey: 'static_field', targetCount: 3, damageMult: 1.14 } : null;
  }

  const marked = alive[0] && (alive[0].huntersMarkTicks || 0) > 0;
  if (legal('curse_lr') && !marked) return { skKey: 'curse_lr', targetCount: 3, damageMult: 1.02 };
  if (legal('light_bolt') && (c.qiCycleTicks || 0) <= 0) return { skKey: 'light_bolt', targetCount: 2, damageMult: 1.04 };
  if (Number(c.rangerPoiseStacks || 0) >= (fast ? 1 : 2) && legal('chain_light')) {
    return { skKey: 'chain_light', targetCount: 4, damageMult: 1.44 };
  }
  return legal('static_field') ? { skKey: 'static_field', targetCount: 2, damageMult: 1.12 } : null;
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
    if (ready(qk)) {
      clearManualHeroSkillQueueV43(c);
      return { skKey: qk, targetCount: qk === 'chain_light' ? 4 : 2, damageMult: 1.12 };
    }
    if (isManualSkillGraceExpiredV43(c)) {
      clearManualHeroSkillQueueV43(c);
    }
  }
  const legal = makeLegalSlotCheckV4(ready);
  const posture = resolveActiveTacticalPostureV4(sl);
  const fast = posture === 'speed';
  const safe = posture === 'survival';
  const pri = String(sl?.primaryMastery || 'storm_sorcery');
  const branch = String(sl?.charBuild?.branchChoice || 'none');

  let rawDecision: ClassSkillDecisionV4 | null = null;
  if (pri === 'shadow_assassin' || pri === 'zealot_penitent' || pri === 'holy_crusader' || pri === 'valkyrie_ranger') {
    rawDecision = decideMartialOrHybridSkillV4(c, chronicle, pri, doctrine, branch, alive, posture, legal, heroSt);
  } else if (pri === 'horadric_arcanist') {
    const heat = Number(chronicle?.arcaneHeat ?? 30);
    const shouldTrim3A = branch === 'R'
      ? ((heat <= 25 && (c.consecrationTicks || 0) <= 0) || (heat > 92 && !legal('chain_light')))
      : heat > 88;
    if (doctrine === 'B') {
      if (legal('light_bolt') && (c.gravityWardTicks || 0) <= (safe ? 30 : 0)) rawDecision = { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
      else if (legal('curse_lr') && (c.consecrationTicks || 0) <= 0) rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.05 };
      else if (heat >= (fast ? 65 : 80) && legal('chain_light')) rawDecision = { skKey: 'chain_light', targetCount: 4, damageMult: 1.72 };
      else if (legal('static_field')) rawDecision = { skKey: 'static_field', targetCount: 3, damageMult: 1.08 };
    } else if (legal('light_bolt') && (c.timeDilationTicks || 0) <= (safe ? 30 : 0)) {
      rawDecision = { skKey: 'light_bolt', targetCount: 3, damageMult: 1.05 };
    } else if (legal('curse_lr') && shouldTrim3A) {
      rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.05 };
    } else if (heat >= (branch === 'R' ? (fast ? 76 : 85) : (fast ? 48 : 62)) && legal('chain_light')) {
      rawDecision = { skKey: 'chain_light', targetCount: 4, damageMult: 1.38 };
    } else if (legal('static_field')) {
      rawDecision = { skKey: 'static_field', targetCount: 2, damageMult: 1.06 };
    }
  } else if (pri === 'necrotic_artifice') {
    const canSpend = doctrine === 'A' ? Boolean(chronicle.boneSupply) : branch === 'L' ? c.poisonLayers >= 3 : Boolean(chronicle.corpsesOnStage);
    const readyCurse2 = doctrine === 'A' || Number(c.poisonLayers || 0) >= 1 || Number(c.tick || 0) >= 18;
    if (legal('light_bolt') && (c.hero.absorbShield || 0) < (safe ? 35 : 18) && (c.absorbShieldTicks || 0) <= 0) {
      rawDecision = { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
    } else if (legal('curse_lr') && readyCurse2 && (doctrine === 'A' || !canSpend || Number(c.poisonLayers || 0) >= 2) && (c.consecrationTicks || 0) <= 0) {
      rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.05 };
    } else if (canSpend && legal('chain_light')) {
      rawDecision = { skKey: 'chain_light', targetCount: 4, damageMult: 1.46 };
    } else if (legal('static_field')) {
      rawDecision = { skKey: 'static_field', targetCount: 3, damageMult: 1.08 };
    }
  } else if (pri === 'primal_druid') {
    if (legal('light_bolt') && (c.hero.absorbShield || 0) < (safe ? 35 : 15) && (c.absorbShieldTicks || 0) <= 0) {
      rawDecision = { skKey: 'light_bolt', targetCount: 2, damageMult: 1.02 };
    } else if (legal('curse_lr') && (c.consecrationTicks || 0) <= 0 && (doctrine !== 'B' || c.tick >= 45)) {
      rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.06 };
    } else if (Number(c.druidPrimalStacks || 0) >= (fast ? 1 : 2) && legal('chain_light')) {
      rawDecision = { skKey: 'chain_light', targetCount: 4, damageMult: 1.48 };
    } else if (legal('static_field')) {
      rawDecision = { skKey: 'static_field', targetCount: 3, damageMult: 1.12 };
    }
  } else if (legal('light_bolt') && (c.stormShieldTicks || 0) <= (safe ? 35 : 0)) {
    rawDecision = { skKey: 'light_bolt', targetCount: 2, damageMult: 1.0 };
  } else if (legal('curse_lr') && (c.consecrationTicks || 0) <= 0) {
    rawDecision = { skKey: 'curse_lr', targetCount: 3, damageMult: 1.08 };
  } else if (Number(c.elemBuildStacks || 0) >= (fast ? 1 : 2) && legal('chain_light')) {
    rawDecision = { skKey: 'chain_light', targetCount: 4, damageMult: 1.4 };
  } else if (legal('static_field')) {
    rawDecision = { skKey: 'static_field', targetCount: 2, damageMult: 1.1 };
  }
  return enforceGambitSkillFiltersV4(rawDecision, c, chronicle, sl, alive, legal);
}

function applyAssassinHitResourceV4(
  c: any,
  chronicle: any,
  heroSt: any,
  doctrine: string,
  skKey: HotbarSkillSlotKey,
): boolean {
  if (doctrine === 'B') {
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
    return false;
  }
  const maxSentries = Math.max(5, Number(heroSt?.v41_construct_cap || 6) - 1);
  if (skKey === 'curse_lr') c.shadowFadeTicks = 180;
  if (skKey === 'light_bolt') c.qiCycleTicks = 200;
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
  if (pri === 'shadow_assassin') return applyAssassinHitResourceV4(c, chronicle, heroSt, doctrine, skKey);
  if (pri === 'zealot_penitent') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.2); c.absorbShieldTicks = 175; }
    else if (skKey === 'curse_lr') { c.consecrationTicks = 160; }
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
    else if (skKey === 'curse_lr') c.consecrationTicks = 160;
    return false;
  }
  if (pri === 'holy_crusader') {
    if (skKey === 'light_bolt') c.holyShieldBuffTicks = 220;
    else if (skKey === 'curse_lr') c.consecrationTicks = 180;
    return false;
  }
  if (pri === 'necrotic_artifice') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.22); c.absorbShieldTicks = 175; }
    else if (skKey === 'curse_lr') c.consecrationTicks = 160;
    return false;
  }
  if (pri === 'valkyrie_ranger') {
    if (skKey === 'curse_lr') { for (const t of hitTargets) t.huntersMarkTicks = 200; }
    else if (skKey === 'light_bolt') c.qiCycleTicks = 180;
    else if (skKey === 'chain_light') c.arrowRainTicks = 125;
    return false;
  }
  if (pri === 'primal_druid') {
    if (skKey === 'light_bolt') { c.hero.absorbShield = Math.round(c.hero.maxHp * 0.2); c.absorbShieldTicks = 175; }
    else if (skKey === 'curse_lr') c.consecrationTicks = 160;
    else if (skKey === 'static_field') c.druidPrimalStacks = Math.min(3, Number(c.druidPrimalStacks || 0) + 1);
    else if (skKey === 'chain_light') { c.druidPrimalStacks = 0; c.packStampedeCd = 75; }
    return false;
  }
  if (skKey === 'light_bolt') { c.stormShieldTicks = 220; c.stormShieldRatio = 0.28; }
  else if (skKey === 'curse_lr') c.consecrationTicks = 160;
  else if (skKey === 'static_field') c.elemBuildStacks = Math.min(3, Number(c.elemBuildStacks || 0) + 1);
  else if (skKey === 'chain_light') c.elemBuildStacks = 0;
  return false;
}
