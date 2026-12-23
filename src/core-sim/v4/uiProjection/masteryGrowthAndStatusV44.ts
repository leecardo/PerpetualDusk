/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Pure Zero-DOM UI Projections:
 *  1. 3D Orthogonal Status System (Activation 6-State × Craft Risk 4-State × Selection 2-State)
 *  2. 5-State Structural Skill Growth Classifier (`T08`)
 *  3. Joint Keystone Deficit Formula (`S05`)
 */

import {
  V4_POINT_BUDGET,
  type ElementV4,
  type MasteryIdV4,
  type PrimarySlotIdV4,
} from '../contracts/index.js';

export type ActivationStateV44 =
  | 'locked'
  | 'selected_uninvested'
  | 'condition_unmet'
  | 'passive_active'
  | 'equipped_ready'
  | 'combat_triggered';

export type CraftRiskTierV44 =
  | 'safe_reversible'
  | 'deterministic_cost'
  | 'random_variance'
  | 'irreversible_hazard';

export type SkillGrowthStateKindV44 =
  | 'continuous_growth'
  | 'interval_growth'
  | 'milestone_growth'
  | 'base_full_effect'
  | 'reached_cap';

export interface StatusBadgeDescriptorV44 {
  readonly state: ActivationStateV44;
  readonly labelZh: string;
  readonly tone: 'slate' | 'taupe' | 'amber' | 'emerald' | 'sapphire' | 'gold';
}

export const ACTIVATION_BADGES_V44: Readonly<Record<ActivationStateV44, StatusBadgeDescriptorV44>> = Object.freeze({
  locked: { state: 'locked', labelZh: '🔒 未解锁', tone: 'slate' },
  selected_uninvested: { state: 'selected_uninvested', labelZh: '○ 已选择 · 未投入', tone: 'taupe' },
  condition_unmet: { state: 'condition_unmet', labelZh: '⚠ 条件未满足', tone: 'amber' },
  passive_active: { state: 'passive_active', labelZh: '✓ 常驻生效', tone: 'emerald' },
  equipped_ready: { state: 'equipped_ready', labelZh: '✓ 已装备', tone: 'sapphire' },
  combat_triggered: { state: 'combat_triggered', labelZh: '✦ 触发中', tone: 'gold' },
});

export const CRAFT_RISK_LABELS_ZH_V44: Readonly<Record<CraftRiskTierV44, string>> = Object.freeze({
  safe_reversible: '安全可逆',
  deterministic_cost: '确定性耗材',
  random_variance: '随机波动（可能降属性）',
  irreversible_hazard: '不可逆高危',
});

export const SELECTION_MARKERS_V44 = Object.freeze({
  current: '● 当前配置',
  candidate: '○ 候选条目',
});

export const ELEM_ZH_V44: Readonly<Record<ElementV4, string>> = Object.freeze({
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '秘法',
});

export interface SkillGrowthClassificationV44 {
  readonly state: SkillGrowthStateKindV44;
  readonly badgeZh: string;
  readonly summaryZh: string;
  readonly buttonTone: 'highlight' | 'normal' | 'muted' | 'disabled';
  readonly nextJumpDeltaLevels: number | null;
  readonly nextMilestoneHardTarget: number | null;
  readonly pointsToNextMilestone: number | null;
}

const FIXED_T_MASTERIES_PRE_M05_V44 = new Set<MasteryIdV4>([
  '1B', '2B', '3A', '3B', '5A', '6B', '7B', '8A', '8C',
]);

export function nextHardMilestoneV44(hardPts: number, targets: readonly number[]): number | null {
  for (const t of targets) {
    if (hardPts < t) return t;
  }
  return null;
}

function mkGrowthResultV44(
  state: SkillGrowthStateKindV44,
  badgeZh: string,
  summaryZh: string,
  buttonTone: SkillGrowthClassificationV44['buttonTone'],
  nextJumpDeltaLevels: number | null = null,
  nextMilestoneHardTarget: number | null = null,
  pointsToNextMilestone: number | null = null,
): SkillGrowthClassificationV44 {
  return { state, badgeZh, summaryZh, buttonTone, nextJumpDeltaLevels, nextMilestoneHardTarget, pointsToNextMilestone };
}

function classifyReplacedTSlotGrowthV44(hardT: number, slotCap: number): SkillGrowthClassificationV44 {
  if (hardT >= slotCap) {
    return mkGrowthResultV44('reached_cap', '达到上限', '已达槽位投入上限（+40% 独立战术倍率 / -20% 冷却缩减）', 'disabled');
  }
  const nextCdTier = nextHardMilestoneV44(hardT, [5, 10, 15]);
  const cdrHint = nextCdTier !== null ? ` · 再投 ${nextCdTier - hardT} 点手动点（至 ${nextCdTier} 点）缩减替换技冷却` : '';
  return mkGrowthResultV44(
    'continuous_growth',
    '连续成长',
    `下一级：替换技独立战术倍率 +${hardT * 2}% → +${(hardT + 1) * 2}%（仅读手动投入，不双吃装备软点）${cdrHint}`,
    'highlight',
    1,
    nextCdTier,
    nextCdTier !== null ? nextCdTier - hardT : null,
  );
}

function classifyThresholdTSlotV44(masteryId: MasteryIdV4, branch: 'none' | 'L' | 'R', effLv: number): SkillGrowthClassificationV44 | null {
  if (masteryId === '6A' && branch !== 'R') {
    const curAmmo = 10 + Math.floor(effLv / 2);
    const nextAmmo = 10 + Math.floor(Math.min(40, effLv + 1) / 2);
    if (nextAmmo > curAmmo) {
      return mkGrowthResultV44('continuous_growth', '连续成长', `下一级：哨卫装弹 ${curAmmo} → ${nextAmmo} 发`, 'highlight', 1);
    }
    if (effLv + 2 <= 40) {
      return mkGrowthResultV44('interval_growth', '间隔成长', `下一级装弹不变 · 再升 2 级：哨卫装弹 ${curAmmo} → ${curAmmo + 1} 发`, 'normal', 2);
    }
  }
  if (masteryId === '1A') {
    if (effLv < 6) {
      const gap = 6 - effLv;
      return gap === 1
        ? mkGrowthResultV44('continuous_growth', '连续成长', '下一级：折光直伤提升且感电由 2 层升至 3 层', 'highlight', 1)
        : mkGrowthResultV44('interval_growth', '间隔成长', `下一级直伤提升 · 再升 ${gap} 级（至 Lv.6）：单次叠满 3 层感电`, 'normal', gap);
    }
    return mkGrowthResultV44('continuous_growth', '连续成长', '下一级：折光闪电直伤按等级倍率持续成长（3 层感电已满）', 'highlight', 1);
  }
  if (masteryId === '7A') {
    if (effLv < 5) {
      const gap = 5 - effLv;
      return mkGrowthResultV44(
        gap === 1 ? 'continuous_growth' : 'interval_growth',
        gap === 1 ? '连续成长' : '间隔成长',
        gap === 1 ? '下一级（至 Lv.5）：解锁标记额外 +1 层瞄准' : `再升 ${gap} 级（至 Lv.5）：解锁标记额外 +1 层瞄准`,
        gap === 1 ? 'highlight' : 'normal',
        gap,
      );
    }
    return mkGrowthResultV44('base_full_effect', '基础满效', '已达 Lv.5 额外瞄准层满效 · 继续投入无额外收益', 'muted');
  }
  return null;
}

function classifyNativeTSlotGrowthV44(
  masteryId: MasteryIdV4,
  branch: 'none' | 'L' | 'R',
  hardPts: number,
  effLv: number,
): SkillGrowthClassificationV44 {
  const th = classifyThresholdTSlotV44(masteryId, branch, effLv);
  if (th) return th;
  if (masteryId === '2A') {
    const nextSac = hardPts < 12 ? 12 : null;
    const sacTail = nextSac !== null ? ` · 再投 ${12 - hardPts} 点手动点开主动献祭` : '';
    return mkGrowthResultV44('continuous_growth', '连续成长', `下一级：全体亡灵回血 +14 点${sacTail}`, 'highlight', 1, nextSac, nextSac !== null ? 12 - hardPts : null);
  }
  if (masteryId === '4A' || masteryId === '4B' || masteryId === '4C' || masteryId === '8B' || (masteryId === '5B' && branch === 'R')) {
    const desc = masteryId === '4A' && effLv < 16 ? '下一级：反击物伤提升 + 武器招架率 +1.5%' : '下一级：战术技直伤随技能等级持续提升';
    return mkGrowthResultV44('continuous_growth', '连续成长', desc, 'highlight', 1);
  }
  if (FIXED_T_MASTERIES_PRE_M05_V44.has(masteryId) || masteryId === '5B' || masteryId === '6A') {
    return mkGrowthResultV44('base_full_effect', '基础满效', '基础功能已完整解锁（自带 Lv.1）· 继续投入无额外收益', 'muted');
  }
  return mkGrowthResultV44('continuous_growth', '连续成长', '下一级：技能数值持续提升', 'highlight', 1);
}

export function classifySkillGrowthStateV44(params: {
  readonly masteryId: MasteryIdV4;
  readonly slot: PrimarySlotIdV4;
  readonly branch: 'none' | 'L' | 'R';
  readonly unlocked: boolean;
  readonly hardPoints: number;
  readonly effectiveLevel: number;
  readonly replacedTSlotActive?: boolean;
}): SkillGrowthClassificationV44 {
  const slotCap = V4_POINT_BUDGET.slotCaps[params.slot];
  const maxLv = V4_POINT_BUDGET.maxEffectiveSkillLevel;
  if (!params.unlocked) {
    return mkGrowthResultV44('milestone_growth', '未解锁', `主专精累计投入满 ${V4_POINT_BUDGET.slotUnlockHardPoints[params.slot]} 点手动点后自动解锁 Lv.1`, 'disabled');
  }
  if (params.slot === 'T' && params.replacedTSlotActive) {
    return classifyReplacedTSlotGrowthV44(params.hardPoints, slotCap);
  }
  const pqSynTarget = params.slot === 'P' || params.slot === 'Q' ? nextHardMilestoneV44(params.hardPoints, [5, 10, 15]) : null;
  if (params.hardPoints >= slotCap) {
    return mkGrowthResultV44('reached_cap', '达到上限', `已达槽位手动投入上限（${slotCap}/${slotCap}）`, 'disabled');
  }
  if (params.slot === 'P' && params.masteryId === '8C') {
    return pqSynTarget !== null
      ? mkGrowthResultV44(
          'milestone_growth',
          '阶段成长',
          `标记倍率当前固定 ×1.18 · 再投 ${pqSynTarget - params.hardPoints} 点手动点（至 ${pqSynTarget} 点）：赋予 [7] 主攻 +${(pqSynTarget / 5) * 3}% 跨槽协同`,
          'normal',
          null,
          pqSynTarget,
          pqSynTarget - params.hardPoints,
        )
      : mkGrowthResultV44('base_full_effect', '基础满效', '跨槽 +9% 协同已拿满且标记倍率已完整生效 · 继续投入无额外收益', 'muted');
  }
  if (params.effectiveLevel >= maxLv) {
    const tSacTarget = params.slot === 'T' && params.masteryId === '2A' && params.hardPoints < 12 ? 12 : null;
    const target = pqSynTarget ?? tSacTarget;
    if (target !== null) {
      const desc = pqSynTarget !== null ? `赋予对向主槽 +${(target / 5) * 3}% 跨槽协同` : '解锁主动骸骨献祭模式';
      return mkGrowthResultV44('milestone_growth', '阶段成长', `实际等级已达 Lv.40 封顶 · 再投 ${target - params.hardPoints} 点手动点（至 ${target} 点）：${desc}`, 'normal', null, target, target - params.hardPoints);
    }
    return mkGrowthResultV44('reached_cap', '达到上限', '实际等级已达 Lv.40 封顶且全部硬点里程碑已解锁', 'disabled');
  }
  if (params.slot === 'T') {
    return classifyNativeTSlotGrowthV44(params.masteryId, params.branch, params.hardPoints, params.effectiveLevel);
  }
  const synNote = pqSynTarget !== null
    ? ` · 再投 ${pqSynTarget - params.hardPoints} 点手动点（至 ${pqSynTarget} 点）额外激活对向主槽 +${(pqSynTarget / 5) * 3}% 协同`
    : '';
  return mkGrowthResultV44(
    'continuous_growth',
    '连续成长',
    `下一级（Lv.${params.effectiveLevel} → Lv.${params.effectiveLevel + 1}）：技能核心倍率与直伤持续提升${synNote}`,
    'highlight',
    1,
    pqSynTarget,
    pqSynTarget !== null ? pqSynTarget - params.hardPoints : null,
  );
}

export interface JointKeystoneDeficitV44 {
  readonly active: boolean;
  readonly needPri: number;
  readonly needK: number;
  readonly needExtraSec: number;
  readonly totalSecActionsNeeded: number;
  readonly summaryZh: string;
}

export function evaluateJointKeystoneDeficitV44(
  totalPrimaryHard: number,
  totalSecondaryHard: number,
  hardK: number,
): JointKeystoneDeficitV44 {
  const needPri = Math.max(0, V4_POINT_BUDGET.keystoneMinPrimaryPoints - Math.max(0, Math.floor(totalPrimaryHard)));
  const needK = Math.max(0, V4_POINT_BUDGET.keystoneMinColumnPoints - Math.max(0, Math.floor(hardK)));
  const secNow = Math.max(0, Math.floor(totalSecondaryHard));
  const needExtraSec = Math.max(0, V4_POINT_BUDGET.keystoneMinSecondaryPoints - (secNow + needK));
  const totalSecActionsNeeded = needK + needExtraSec;
  const active = needPri === 0 && needK === 0 && needExtraSec === 0;
  if (active) {
    return { active: true, needPri: 0, needK: 0, needExtraSec: 0, totalSecActionsNeeded: 0, summaryZh: '已满足全部联合门槛，基石特效生效中' };
  }
  if (needK > 0 && needExtraSec === 0 && needPri === 0) {
    return { active: false, needPri, needK, needExtraSec, totalSecActionsNeeded, summaryZh: `再投 ${needK} 点基石即可激活` };
  }
  const parts: string[] = [];
  if (needPri > 0) parts.push(`主专精还差 ${needPri} 点手动点`);
  if (needK > 0) parts.push(`基石栏需投 ${needK} 点`);
  if (needExtraSec > 0) parts.push(`副专精其余栏还需补 ${needExtraSec} 点`);
  return { active: false, needPri, needK, needExtraSec, totalSecActionsNeeded, summaryZh: `未激活：${parts.join('，')}` };
}
