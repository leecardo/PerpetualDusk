/**
 * Core-Sim v2 secondary allocation auditor (`src/core-sim/v2/budgetAuditor.ts`)
 * Single Source of Truth for:
 *  1) Evaluating secondary node modifiers into AggregatedStatsV2;
 *  2) Rendering live UI tooltip lines from the exact same modifier definitions;
 *  3) Enumerating reachable allocations. BP rates are provisional, not balance guarantees.
 */

import {
  AggregatedStatsV2,
  MasteryPluginV2,
  NodeStatModifierV2,
  SecondaryDoctrineSpecV2,
  SecondaryPassiveNodeSpecV2,
  V2StatKey,
} from './types';

export interface StatMintMetaV2 {
  bpPerUnit: number;
  labelCn: string;
  unitSuffix: string;
  signPrefix: '+' | '-';
  isEconomicStat?: boolean;
}

export const V2_STAT_MINT_TABLE: Record<V2StatKey, StatMintMetaV2> = {
  pierce_phys:              { bpPerUnit: 1.45, labelCn: '物理穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_fire:              { bpPerUnit: 1.15, labelCn: '敌方火抗穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_cold:              { bpPerUnit: 1.15, labelCn: '敌方冰抗穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_light:             { bpPerUnit: 1.15, labelCn: '敌方电抗穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_magic:             { bpPerUnit: 1.45, labelCn: '纯魔抗性穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_poison:            { bpPerUnit: 1.15, labelCn: '敌方毒抗穿透', unitSuffix: '%', signPrefix: '+' },
  pierce_all_elem:          { bpPerUnit: 2.55, labelCn: '全元素抗性穿透', unitSuffix: '%', signPrefix: '+' },

  inc_dmg_all:              { bpPerUnit: 0.32, labelCn: '全域伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_phys:             { bpPerUnit: 0.25, labelCn: '物理伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_fire:             { bpPerUnit: 0.25, labelCn: '火焰伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_cold:             { bpPerUnit: 0.25, labelCn: '冰冷伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_light:            { bpPerUnit: 0.25, labelCn: '闪电伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_magic:            { bpPerUnit: 0.25, labelCn: '纯魔伤害', unitSuffix: '%', signPrefix: '+' },
  inc_dmg_poison:           { bpPerUnit: 0.25, labelCn: '剧毒伤害', unitSuffix: '%', signPrefix: '+' },
  inc_minion_construct_pct: { bpPerUnit: 0.285, labelCn: '召唤与构装统御', unitSuffix: '%', signPrefix: '+' },
  inc_melee_lowlife_pct:    { bpPerUnit: 0.27, labelCn: '沸血近战增伤', unitSuffix: '%', signPrefix: '+' },

  fcr_pct:                  { bpPerUnit: 0.75, labelCn: '施法速度(FCR)', unitSuffix: '%', signPrefix: '+' },
  ias_pct:                  { bpPerUnit: 0.75, labelCn: '攻击速度(IAS)', unitSuffix: '%', signPrefix: '+' },
  frw_pct:                  { bpPerUnit: 0.36, labelCn: '高跑机动(FRW)', unitSuffix: '%', signPrefix: '+' },
  fhr_pct:                  { bpPerUnit: 0.30, labelCn: '打击恢复(FHR)', unitSuffix: '%', signPrefix: '+' },

  crit_pct:                 { bpPerUnit: 1.05, labelCn: '致命暴击率', unitSuffix: '%', signPrefix: '+' },
  crit_mult_bonus_pct:      { bpPerUnit: 0.45, labelCn: '暴击伤害加成', unitSuffix: '%', signPrefix: '+' },
  cb_pct:                   { bpPerUnit: 1.15, labelCn: '压碎打击(CB)', unitSuffix: '%', signPrefix: '+' },
  open_wounds_pct:          { bpPerUnit: 0.40, labelCn: '撕裂禁疗', unitSuffix: '%', signPrefix: '+' },
  projectile_pierce_pct:    { bpPerUnit: 0.52, labelCn: '投射贯穿率', unitSuffix: '%', signPrefix: '+' },

  phys_dr_pct:              { bpPerUnit: 1.60, labelCn: '物理伤害减免', unitSuffix: '%', signPrefix: '+' },
  dodge_pct:                { bpPerUnit: 1.20, labelCn: '无硬直侧闪', unitSuffix: '%', signPrefix: '+' },
  pack_intercept_pct:       { bpPerUnit: 1.20, labelCn: '兽群护主分摊', unitSuffix: '%', signPrefix: '+' },
  life_more_aura_pct:       { bpPerUnit: 1.35, labelCn: '最大生命光环乘区', unitSuffix: '%', signPrefix: '+' },
  flat_life:                { bpPerUnit: 0.083, labelCn: '基础生命', unitSuffix: '', signPrefix: '+' },
  flat_mana:                { bpPerUnit: 0.045, labelCn: '基础法力', unitSuffix: '', signPrefix: '+' },
  flat_shield_ward:         { bpPerUnit: 0.085, labelCn: '护盾吸收容量', unitSuffix: '', signPrefix: '+' },
  mana_regen_pct:           { bpPerUnit: 0.26, labelCn: '法力再生', unitSuffix: '%', signPrefix: '+' },
  mana_shield_absorb_pct:   { bpPerUnit: 0.95, labelCn: '法力抵伤率', unitSuffix: '%', signPrefix: '+' },
  life_leech_pct:           { bpPerUnit: 1.00, labelCn: '生命偷取', unitSuffix: '%', signPrefix: '+' },
  enhanced_defense_pct:     { bpPerUnit: 0.11, labelCn: '全局防御加成', unitSuffix: '%', signPrefix: '+' },
  shield_block_post_pct:    { bpPerUnit: 0.85, labelCn: '持盾额外格挡率', unitSuffix: '%', signPrefix: '+' },

  all_res_pct:              { bpPerUnit: 0.67, labelCn: '全元素抗性', unitSuffix: '%', signPrefix: '+' },
  fire_res_pct:             { bpPerUnit: 0.28, labelCn: '火焰抗性', unitSuffix: '%', signPrefix: '+' },
  cold_res_pct:             { bpPerUnit: 0.28, labelCn: '冰冷抗性', unitSuffix: '%', signPrefix: '+' },
  light_res_pct:            { bpPerUnit: 0.28, labelCn: '闪电抗性', unitSuffix: '%', signPrefix: '+' },
  poison_res_pct:           { bpPerUnit: 0.26, labelCn: '毒素抗性', unitSuffix: '%', signPrefix: '+' },
  max_all_res_pct:          { bpPerUnit: 2.85, labelCn: '四系最大抗上限', unitSuffix: '%', signPrefix: '+' },
  enemy_dmg_weaken_pct:     { bpPerUnit: 0.90, labelCn: '挫志削敌伤害', unitSuffix: '%', signPrefix: '-' },

  orbit_capacity_bonus:     { bpPerUnit: 6.50, labelCn: '环绕构装数量上限', unitSuffix: '', signPrefix: '+' },
  construct_tick_haste_pct: { bpPerUnit: 0.65, labelCn: '构装与力场跳伤急速', unitSuffix: '%', signPrefix: '+' },
  finisher_extra_strikes:   { bpPerUnit: 11.00, labelCn: '终结技额外打击段数', unitSuffix: '', signPrefix: '+' },
  corpse_blast_amp_pct:     { bpPerUnit: 0.42, labelCn: '耗尸爆破增幅', unitSuffix: '%', signPrefix: '+' },
  cross_skill_cdr_pct:      { bpPerUnit: 0.48, labelCn: '跨界支援技冷却缩减', unitSuffix: '%', signPrefix: '+' },

  keystone_synergy_pct:     { bpPerUnit: 0.40, labelCn: '双专精基石谐振', unitSuffix: '%', signPrefix: '+' },
  ks_elem_overload:         { bpPerUnit: 0.00, labelCn: '元素超载基石', unitSuffix: '', signPrefix: '+' },
  all_skills:               { bpPerUnit: 12.00, labelCn: '所有技能等级', unitSuffix: '', signPrefix: '+' },
  flat_added_damage:        { bpPerUnit: 0.15, labelCn: '附加基础点伤', unitSuffix: '', signPrefix: '+' },
  magic_find_pct:           { bpPerUnit: 0.167, labelCn: '寻宝率(MF)', unitSuffix: '%', signPrefix: '+', isEconomicStat: true },
};

export function createEmptyAggregatedStatsV2(): AggregatedStatsV2 {
  const out = {} as AggregatedStatsV2;
  for (const key of Object.keys(V2_STAT_MINT_TABLE) as V2StatKey[]) {
    out[key] = 0;
  }
  return out;
}

export function evalNodeModifierAtRank(mod: NodeStatModifierV2, rank: number): number {
  const r = Math.max(0, Math.min(12, Math.floor(rank || 0)));
  if (r <= 0) return 0;
  if (mod.mode === 'milestone') {
    const req = Math.max(1, mod.unlockAtRank || 12);
    return r >= req ? mod.value : 0;
  }
  if (mod.mode === 'step_every') {
    const step = Math.max(1, mod.stepRanks || 4);
    return Math.floor(r / step) * mod.value;
  }
  const raw = r * mod.value;
  if (mod.rounding === 'floor') return Math.floor(raw);
  if (mod.rounding === 'exact') return Number(raw.toFixed(2));
  return Math.round(raw);
}

export function accumulateSecondaryNodeStatsV2(
  node: SecondaryPassiveNodeSpecV2,
  rank: number,
  target: AggregatedStatsV2,
  hasEquippedShield = true
): void {
  const r = Math.max(0, Math.min(node.maxRank, Math.floor(rank || 0)));
  if (r <= 0) return;
  for (const mod of node.modifiers) {
    if (mod.conditionTag === 'requires_shield' && !hasEquippedShield) continue;
    const val = evalNodeModifierAtRank(mod, r);
    if (val !== 0) {
      target[mod.stat] = (target[mod.stat] || 0) + val;
    }
  }
}

/**
 * Single-Source-of-Truth UI live text renderer: reads directly from `node.modifiers`
 * (automatically coalescing multi-step milestones on the same stat).
 */
export function formatSecondaryNodeLiveTextV2(
  node: SecondaryPassiveNodeSpecV2,
  rank: number
): string {
  const r = Math.max(0, Math.min(node.maxRank, Math.floor(rank || 0)));
  if (r <= 0) {
    return '当前未投入（0点严格零加成，投入技能点后按级生效）';
  }
  const grouped = new Map<
    V2StatKey,
    { sumVal: number; condPrefix: string; nextHint: string | null }
  >();
  for (const mod of node.modifiers) {
    const val = evalNodeModifierAtRank(mod, r);
    const condPrefix = mod.conditionTag === 'requires_shield' ? '持盾' : '';
    const prev = grouped.get(mod.stat) || { sumVal: 0, condPrefix, nextHint: null };
    prev.sumVal += val;
    if (val <= 0 && mod.mode === 'milestone' && mod.unlockAtRank && !prev.nextHint) {
      prev.nextHint = `满${mod.unlockAtRank}级解锁`;
    } else if (val <= 0 && mod.mode === 'step_every' && mod.stepRanks && !prev.nextHint) {
      prev.nextHint = `每${mod.stepRanks}级递增`;
    }
    grouped.set(mod.stat, prev);
  }
  const parts: string[] = [];
  for (const [stat, info] of grouped.entries()) {
    const meta = V2_STAT_MINT_TABLE[stat];
    if (info.sumVal > 0) {
      parts.push(`${info.condPrefix}${meta.signPrefix}${info.sumVal}${meta.unitSuffix} ${meta.labelCn}`);
    } else if (info.nextHint) {
      parts.push(`(${info.nextHint} ${meta.labelCn})`);
    }
  }
  return `当前生效: ${parts.join(' · ')}`;
}

export function calcSecondaryNodeBpAtRank(
  node: SecondaryPassiveNodeSpecV2,
  rank: number
): { combatBp: number; economicBp: number; totalBp: number } {
  let combatBp = 0;
  let economicBp = 0;
  for (const mod of node.modifiers) {
    const val = evalNodeModifierAtRank(mod, rank);
    if (val <= 0) continue;
    const meta = V2_STAT_MINT_TABLE[mod.stat];
    const bp = val * meta.bpPerUnit;
    if (meta.isEconomicStat) economicBp += bp;
    else combatBp += bp;
  }
  return {
    combatBp: Number(combatBp.toFixed(2)),
    economicBp: Number(economicBp.toFixed(2)),
    totalBp: Number((combatBp + economicBp).toFixed(2)),
  };
}

export type SecondaryRanksV2 = [number, number, number, number];
export const STANDARD_SECONDARY_RANKS = [8, 6, 7, 3] as const;

export function validateSecondaryRanksV2(ranks: number[], cap = 24): number {
  const total = ranks.reduce((sum, rank) => sum + rank, 0);
  if (ranks.length !== 4 || !Number.isInteger(cap) || cap < 0 || cap > 24 || total > cap ||
      ranks.some(rank => !Number.isInteger(rank) || rank < 0 || rank > 12)) {
    throw new RangeError(`Invalid secondary ranks [${ranks}] (cap ${cap})`);
  }
  return total;
}

interface AllocationEstimate {
  ranks: SecondaryRanksV2;
  estimatedBp: number;
}
export interface SecondaryDoctrineAuditReportV2 {
  masteryId: string;
  doctrineCode: string;
  title: string;
  zeroPointBp: number;
  maxFirstPointBp: number;
  nodeMax12Bps: [number, number, number];
  economicBpTotal: number;
  allocationCount: number;
  min24: AllocationEstimate;
  max24: AllocationEstimate;
  standard24: AllocationEstimate;
  passed: boolean;
  violations: string[];
}

export function auditSecondaryDoctrineBudgetV2(
  masteryId: string,
  spec: SecondaryDoctrineSpecV2
): SecondaryDoctrineAuditReportV2 {
  const violations: string[] = [];

  // 1. Zero-point zero-freebie audit
  const zeroBps = spec.passiveNodes.map((n) => calcSecondaryNodeBpAtRank(n, 0).totalBp);
  const zeroPointBp = zeroBps.reduce((a, b) => a + b, 0);
  if (zeroPointBp !== 0) {
    violations.push(`0-point passive BP must be 0, got ${zeroPointBp}`);
  }

  // 2. First-point cliff protection audit (must not exceed 2.85 BP on point 1)
  const firstPtBps = spec.passiveNodes.map((n) => calcSecondaryNodeBpAtRank(n, 1).totalBp);
  const maxFirstPointBp = Math.max(...firstPtBps);
  if (maxFirstPointBp > 2.85) {
    violations.push(`1-point cliff detected: max first-point BP ${maxFirstPointBp} > 2.85`);
  }

  // 3. Per-node 12-rank parity audit (target 24.5 BP, corridor [22.8, 26.2])
  const nodeReports = spec.passiveNodes.map((n) => calcSecondaryNodeBpAtRank(n, 12));
  const nodeMax12Bps: [number, number, number] = [
    nodeReports[0].totalBp,
    nodeReports[1].totalBp,
    nodeReports[2].totalBp,
  ];
  let economicBpTotal = 0;
  nodeReports.forEach((rep, idx) => {
    economicBpTotal += rep.economicBp;
    if (rep.totalBp < 22.8 || rep.totalBp > 26.2) {
      violations.push(
        `Node s${idx} (${spec.passiveNodes[idx].name}) 12-pt BP=${rep.totalBp} outside [22.8, 26.2]`
      );
    }
  });

  // Check 18-pt manifestation for forbidden economic MF stats as well
  let bonusBp = 0;
  for (const bonus of spec.manifestation.passiveBonusesAt18) {
    bonusBp += bonus.value * V2_STAT_MINT_TABLE[bonus.stat].bpPerUnit;
    if (V2_STAT_MINT_TABLE[bonus.stat]?.isEconomicStat) {
      economicBpTotal += bonus.value * V2_STAT_MINT_TABLE[bonus.stat].bpPerUnit;
    }
  }
  if (economicBpTotal > 0) {
    violations.push(`Forbidden MF/economic budget sink detected (${economicBpTotal.toFixed(2)} BP)`);
  }

  // Price each reachable allocation, not the sum of three incompatible maxima.
  const nodes = [...spec.passiveNodes, spec.crossSkill];
  if (new Set(nodes.map(n => n.id)).size !== 4 || nodes.some(n => n.maxRank !== 12)) {
    violations.push('Expected four distinct 12-rank nodes');
  }
  const costs = spec.passiveNodes.map(node =>
    Array.from({ length: 13 }, (_, rank) => calcSecondaryNodeBpAtRank(node, rank).combatBp)
  );
  // Neutral equipment, equal weight for boss and pack. Keystone allowance remains manual.
  const mf = spec.manifestation, cs = spec.crossSkill;
  const pulseDps = mf.basePulsePower * 25 / Math.max(10, mf.tickPeriod) * (1 + mf.targetCap) / 2;
  const manifestationBp = bonusBp + pulseDps * 0.04;
  if (!(manifestationBp >= 10 && manifestationBp <= 40)) violations.push(`Manifestation BP ${manifestationBp} outside [10,40]`);
  function estimate(ranks: SecondaryRanksV2): AllocationEstimate {
    const [a, b, c, cross] = ranks;
    // At 24 points the cross skill is active even at rank zero (+1 awakened, +2 manifested).
    const crossDps = (cs.basePowerAtLv1 + (cross + 3) * cs.powerPerEffRank) * 25 / Math.max(28, cs.baseCooldownTicks);
    const bp = costs[0][a] + costs[1][b] + costs[2][c] + crossDps * 0.08 + 20 + manifestationBp;
    return { ranks, estimatedBp: Number(bp.toFixed(2)) };
  }
  const standard24 = estimate([...STANDARD_SECONDARY_RANKS]);
  let min24 = standard24, max24 = standard24, allocationCount = 0;
  for (let a = 0; a <= 12; a++) {
    for (let b = 0; b <= 12; b++) {
      for (let c = 0; c <= 12; c++) {
        const cross = 24 - a - b - c;
        if (cross < 0 || cross > 12) continue;
        const allocation = estimate([a, b, c, cross]);
        allocationCount++;
        if (allocation.estimatedBp < min24.estimatedBp) min24 = allocation;
        if (allocation.estimatedBp > max24.estimatedBp) max24 = allocation;
      }
    }
  }
  if (!(standard24.estimatedBp >= 85 && standard24.estimatedBp <= 115 && min24.estimatedBp >= 70 && max24.estimatedBp <= 125)) {
    violations.push('Expected standard BP in [85,115] and every allocation in [70,125]');
  }
  return {
    masteryId,
    doctrineCode: spec.code,
    title: spec.title,
    zeroPointBp,
    maxFirstPointBp,
    nodeMax12Bps,
    economicBpTotal: Number(economicBpTotal.toFixed(2)),
    allocationCount,
    min24,
    max24,
    standard24,
    passed: violations.length === 0,
    violations,
  };
}

export function auditAllMasteryBudgetsV2(plugins: MasteryPluginV2[]): {
  allPassed: boolean;
  reports: SecondaryDoctrineAuditReportV2[];
} {
  const reports: SecondaryDoctrineAuditReportV2[] = [];
  for (const plugin of plugins) {
    for (const secCode of Object.keys(plugin.secDoctrines)) {
      reports.push(auditSecondaryDoctrineBudgetV2(plugin.id, plugin.secDoctrines[secCode]));
    }
  }
  return {
    allPassed: reports.every((r) => r.passed),
    reports,
  };
}
