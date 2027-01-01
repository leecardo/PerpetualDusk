/**
 * PerpetualDusk V4.4 / V4.6 · Pure Zero-DOM UI Projections:
 *  1. 3D Orthogonal Status System
 *  2. 5-State Structural Skill Growth Classifier (All 21 `1A..8C` T-slot 5/10/15 milestones + `8C-P` continuous scaling)
 *  3. Joint Keystone Deficit Formula (`S05`)
 */

import {
  V4_POINT_BUDGET,
  type ElementV4,
  type MasteryIdV4,
  type PrimarySlotIdV4,
} from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import {
  compute4AParryChanceV44,
  compute4AParryOverflowCounterBonusV44,
  compute4BMissingLifeHealRatioV44,
  compute4CShockwaveSlowPctV44,
  compute5ASanctumPulseRatioV44,
  compute5BLeftArmorBonusPctV44,
  compute5CVowHealRatioV46,
  compute6AMinePenetrationPctV44,
  compute6AReloadAmmoV44,
  compute6ASentryVolleyBonusV44,
  compute6BDodgeBonusV44,
  compute7APreyMarkResDebuffPctV44,
  compute7BTetherRetentionBonusV44,
  compute8AStormPulseBonusV44,
  compute8BRoarAttackDebuffRatioV44,
  compute8CHealInjuredRatioV44,
  compute8CReviveLifeRatioV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { computeHunterMarkFocusMultV44 } from '../progression/skillPools.js';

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
    return mkGrowthResultV44('reached_cap', '达到上限', '已达槽位投入上限（+40% 独立战术伤害加成 / -20% 冷却缩减）', 'disabled');
  }
  const nextCdTier = nextHardMilestoneV44(hardT, [5, 10, 15]);
  const cdrHint = nextCdTier !== null ? ` · 再投入 ${nextCdTier - hardT} 点（已投入达 ${nextCdTier} 点）可缩短替换技能冷却` : '';
  return mkGrowthResultV44(
    'continuous_growth',
    '连续成长',
    `下一级：替换技能伤害加成 +${hardT * 2}% → +${(hardT + 1) * 2}%（仅按已投入点数计算，不含装备额外等级）${cdrHint}`,
    'highlight',
    1,
    nextCdTier,
    nextCdTier !== null ? nextCdTier - hardT : null,
  );
}

const T_MILESTONE_HINTS_V44: Readonly<Record<MasteryIdV4, readonly [string, string, string]>> = {
  '1A': ['单次叠满 3 层感电', '冷却 -25F 并回流 12 魔力', '单目标下 1 次 Q +2 折射'],
  '1B': ['调相零耗蓝并回 8% 魔力', '下 1 次 Q 热冲击/碎冰 +45%', '冷却 -25F 且 2s 冰火抗 +8%'],
  '2A': ['重铸亡灵 18% 减伤 / 献祭 +1 骨储', '解锁献祭魔像', '军团零耗骨补员 / 魔像返 50% 蓝与白骨盾'],
  '2B': ['单次生成 2 具遗骸', '冷却 -25F 且施加 10%/5% 毒火易伤', '单首领无自然尸返 Q 45% 魔力'],
  '2C': ['每类 DoT 净化层数提升至 2 层', '锁定精英/首领 4s 禁止闪现脱战', '成功净化时按层数结成最高 24% 生命厄咒护盾'],
  '3A': ['散热回流 10% 魔力', '稳态窗星体 3 次脉冲 +16%', '过载停机期可破例强解过载'],
  '3B': ['牵引减速 + 8%/4% 秘法易伤', '冷却 -25F 且命中首领安全补热 +10', '按热量结成最高 14% 生命熵盾'],
  '4A': ['开启 +2 怒气且招架窗口 +20F', '首次招架反击延长 +20F（限 1 次）', '招架期免硬直且 2s 内旋风斩怒耗 -1'],
  '4B': ['延长流血时长 +1.8s', '2.5s 内获 15% 直伤减免', '对 <35% 生命敌人 +18% 处决且返 Q 50% 血耗'],
  '4C': ['落地命中获 +2 怒气', '右系下次 Q 蓄力帧×0.72 / 左系 2 次横扫半径 +18%', '跃击及落地 30F 护甲 +25% 且免硬直'],
  '5A': ['在场祝锤恢复 +30F 寿命（限 1 次）', '冷却 -25F 且下次 P 铸锤零耗蓝', '在场祝锤接续 3 次脉冲缩至 10F'],
  '5B': ['施放立即叠 +1 层圣盾裁决', '左系下次 Q +16% 破甲直伤 / 右系冷却 -25F', '获 2.5s 12% 生命圣盾与 +8% 元素抗性'],
  '5C': ['额外解除自身 1 个诅咒，基础冷却缩短 0.6 秒', '四系最大抗性 +4%，持续 4 秒（本职专精适配后 6 秒）', '每净化 1 层获得 2 枚音节，并使下次圣歌齐奏伤害提高 18%；未净化时仅获得 1 枚音节'],
  '6A': ['左系重装弹药 +2 发 / 右系未满上限时补 1 雷', '冷却 -20F 并集火锁定首领/精英', '2.5s 内机关部署速度 +18%'],
  '6B': ['立即获 +1 颗聚气球', '下次 Q 逐球保留率 +10%（必耗至少 1 球）', '解除冰缓减速且下次 Q 踢击 +15%'],
  '6C': ['净化各 2 层流血/中毒并给主目标 +2 层死印', '对精英/首领施加 4s 心智迷乱（降攻与元素附魔伤）', '4s 免冰缓/冻伤减速且闪避率 +12%'],
  '7A': ['施放额外获 +1 层瞄准层', '印记目标阵亡跳传 6m 内最近存活目标', '对印记目标下 2 次 Q 暴击率 +8%'],
  '7B': ['立即获 +1 层破空势能', '左系下次 Q +1 连锁 / 右系触发接斧增益并回 8 蓝', '冷却 -20F 且单目标无分裂 Q +16% 专注'],
  '8A': ['在场领域恢复 +25F 寿命（单场限 1 次）', '冷却 -20F 且单系场免费补 3s 互补交叠场', '身处自身领域内获 14% 减伤'],
  '8B': ['命中 +1 野性并回复 4% 最大生命', '狼形 2.5s 兽爪攻速 +14% / 熊形 16% 护甲震地盾', '下次满野性 Q 释放期间免硬直打断'],
  '8C': ['受复苏/治疗野兽 2.5s 22% 减伤与免控', '冷却 -25F 且单次同时复苏/治疗 2 只野兽', '在场存活野兽 2.5s +12% 攻速'],
};

function describeTSlotMilestoneHintV44(masteryId: MasteryIdV4, target: number): string {
  const row = T_MILESTONE_HINTS_V44[masteryId] ?? T_MILESTONE_HINTS_V44['1A'];
  return target === 5 ? row[0] : target === 10 ? row[1] : row[2];
}

function describeTriMasteryTSlotSummaryV46(masteryId: MasteryIdV4, effLv: number): string | null {
  if (masteryId === '2C') return `下一级：转嫁逆咒每秒毒底伤 +3.4（当前基础 +${(3.4 * effLv).toFixed(1)}）且 ◆15 护盾上限系数 +0.2%`;
  if (masteryId === '5C') return `净世誓言：恢复最大生命的 ${(compute5CVowHealRatioV46(effLv) * 100).toFixed(1)}%（每级 +0.4 个百分点，最高 22%）`;
  if (masteryId === '6C') return `下一级：心智迷雾震爆秘法底伤 +4.2（当前基础 +${(4.2 * effLv).toFixed(1)}）并推迟周围敌方出招`;
  return null;
}

function describeTSlotContinuousSummaryV44(masteryId: MasteryIdV4, branch: 'none' | 'L' | 'R', effLv: number): string {
  const triSummary = describeTriMasteryTSlotSummaryV46(masteryId, effLv);
  if (triSummary) return triSummary;
  switch (masteryId) {
    case '1A': return `下一级：折光闪电直伤与感电持续帧持续提升（当前 ${Math.min(175, 100 + 3 * (effLv - 1))}F）`;
    case '1B': return `下一级：调相后下 1 次异色法术元素穿透提升（当前 +${Math.min(14, Number((0.45 * effLv).toFixed(2)))}%，封顶 +14%）`;
    case '2A': return '下一级：全体亡灵重铸治疗 +14 点、献祭爆破倍率 +2.5%';
    case '2B': return `下一级：4s 单次「疫源催化」增幅提升（当前 +${Math.min(18, Number((0.6 * effLv).toFixed(1)))}%，封顶 +18%）`;
    case '3A': return `下一级：基础散热量提升（当前 ${Math.min(58, Number((30 + 1.1 * (effLv - 1)).toFixed(1)))} 点，封顶 58 点）`;
    case '3B': return `下一级：引力聚拢半径（当前 ${Math.min(4.4, Number((3.2 + 0.04 * (effLv - 1)).toFixed(2)))}m）与安全蓄热提升`;
    case '4A':
      return effLv < 16
        ? `下一级：反击物伤提升 + 武器招架率 ${(compute4AParryChanceV44(effLv) * 100).toFixed(1)}% → ${(compute4AParryChanceV44(effLv + 1) * 100).toFixed(1)}%`
        : `下一级：反击基础倍率提升 + 超额反击直伤 +${(compute4AParryOverflowCounterBonusV44(effLv) * 100).toFixed(1)}%`;
    case '4B': return `下一级：突进物伤与已损生命回复比例提升（当前 ${(compute4BMissingLifeHealRatioV44(effLv) * 100).toFixed(1)}%，封顶 14%）`;
    case '4C': return `下一级：跳斩物伤与落地冲击波减速提升（当前 ${(compute4CShockwaveSlowPctV44(effLv) * 100).toFixed(1)}%，封顶 18%）`;
    case '5A': return `下一级：合一圣环脉冲倍率提升（当前单锤 ${(compute5ASanctumPulseRatioV44(effLv, 1) * 100).toFixed(1)}%）`;
    case '5B':
      return branch === 'R'
        ? `下一级：主动荆棘盾反基础点伤 +6（当前 +${6 * effLv}）`
        : `下一级：举盾姿态 3s 护甲加成提升（当前 +${(compute5BLeftArmorBonusPctV44(effLv) * 100).toFixed(1)}%）`;
    case '6A':
      return branch === 'R'
        ? `下一级：在场诡雷引爆火穿提升（当前 +${compute6AMinePenetrationPctV44(effLv).toFixed(1)}%，封顶 +12%）`
        : `下一级：哨卫重装装弹与下 2 发齐射增幅提升（当前 +${(compute6ASentryVolleyBonusV44(effLv) * 100).toFixed(1)}%）`;
    case '6B': return `下一级：3 秒凝神闪避增益提升（当前 +${(compute6BDodgeBonusV44(effLv) * 100).toFixed(1)}%）`;
    case '7A': return `下一级：猎物印记降抗幅度提升（当前 -${compute7APreyMarkResDebuffPctV44(effLv, false).toFixed(2)}%，首领折半，Lv.26 封顶 -20%）`;
    case '7B': return `下一级：接续 3 次投掷分裂/回程伤害保持率提升（当前 +${(compute7BTetherRetentionBonusV44(effLv) * 100).toFixed(1)}%，封顶 +16%）`;
    case '8A': return `下一级：在场灾变领域接续 2 次脉冲增幅提升（当前 +${(compute8AStormPulseBonusV44(effLv) * 100).toFixed(1)}%，封顶 +18%）`;
    case '8B': return `下一级：猛扑兽爪物伤与咆哮降攻幅度提升（当前 -${(compute8BRoarAttackDebuffRatioV44(effLv) * 100).toFixed(2)}%，封顶 -14%）`;
    default: return `下一级：复苏血量（当前 ${(compute8CReviveLifeRatioV44(effLv) * 100).toFixed(1)}%）与伤兽治疗（当前 ${(compute8CHealInjuredRatioV44(effLv) * 100).toFixed(1)}%）持续提升`;
  }
}

function resolveTSlotContinuousCapLevelV44(masteryId: MasteryIdV4, branch: 'none' | 'L' | 'R'): number {
  if (masteryId === '7A' || masteryId === '8A') return 26;
  if (masteryId === '7B' || masteryId === '3A') return 27;
  if (masteryId === '6A' && branch === 'R') return 24;
  if (masteryId === '2B') return 30;
  if (masteryId === '1B') return 32;
  return 40;
}

function classifyNativeTSlotGrowthV44(
  masteryId: MasteryIdV4,
  branch: 'none' | 'L' | 'R',
  hardPts: number,
  effLv: number,
): SkillGrowthClassificationV44 {
  const nextTier = nextHardMilestoneV44(hardPts, [5, 10, 15]);
  const tierNote = nextTier !== null
    ? ` · 再投入 ${nextTier - hardPts} 点（已投入达 ${nextTier} 点，不含装备额外等级）：${describeTSlotMilestoneHintV44(masteryId, nextTier)}`
    : '';

  if (masteryId === '6A' && branch !== 'R') {
    const curTier: 0 | 5 | 10 | 15 = hardPts >= 15 ? 15 : hardPts >= 10 ? 10 : hardPts >= 5 ? 5 : 0;
    const nxtTier: 0 | 5 | 10 | 15 = (hardPts + 1) >= 15 ? 15 : (hardPts + 1) >= 10 ? 10 : (hardPts + 1) >= 5 ? 5 : 0;
    const curAmmo = compute6AReloadAmmoV44(effLv, curTier);
    const nextAmmo = compute6AReloadAmmoV44(Math.min(40, effLv + 1), nxtTier);
    if (nextAmmo > curAmmo) {
      return mkGrowthResultV44(
        'continuous_growth',
        '连续成长',
        `下一级：哨卫装弹 ${curAmmo} → ${nextAmmo} 发（下 2 发齐射 +${(compute6ASentryVolleyBonusV44(Math.min(40, effLv + 1)) * 100).toFixed(1)}%）${tierNote}`,
        'highlight',
        1,
        nextTier,
        nextTier !== null ? nextTier - hardPts : null,
      );
    }
    if (effLv + 2 <= 40) {
      return mkGrowthResultV44(
        'interval_growth',
        '间隔成长',
        `下一级装弹不变（齐射增幅 +0.8%）· 再升 2 级：哨卫装弹 ${curAmmo} → ${curAmmo + 1} 发${tierNote}`,
        'normal',
        2,
        nextTier,
        nextTier !== null ? nextTier - hardPts : null,
      );
    }
  }

  const contCap = resolveTSlotContinuousCapLevelV44(masteryId, branch);
  if (effLv >= contCap) {
    if (nextTier !== null) {
      return mkGrowthResultV44(
        'milestone_growth',
        '阶段成长',
        `连续成长项已达上限 · 再投入 ${nextTier - hardPts} 点（已投入达 ${nextTier} 点，不含装备额外等级）：${describeTSlotMilestoneHintV44(masteryId, nextTier)}`,
        'normal',
        null,
        nextTier,
        nextTier - hardPts,
      );
    }
    return mkGrowthResultV44('base_full_effect', '基础满效', '连续成长上限与 5/10/15 点阶段效果均已解锁 · 继续投入无额外收益', 'muted');
  }

  return mkGrowthResultV44(
    'continuous_growth',
    '连续成长',
    `${describeTSlotContinuousSummaryV44(masteryId, branch, effLv)}${tierNote}`,
    'highlight',
    1,
    nextTier,
    nextTier !== null ? nextTier - hardPts : null,
  );
}

function resolveOppositePrimarySkillLabelZhV49(masteryId: MasteryIdV4, slot: PrimarySlotIdV4): string {
  const oppSlot: PrimarySlotIdV4 = slot === 'P' ? 'Q' : 'P';
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === masteryId);
  const label = pm?.slots[oppSlot]?.label;
  if (label) return label;
  return oppSlot === 'Q' ? '主攻 [7]' : '起手 [6]';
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
    return mkGrowthResultV44('milestone_growth', '未解锁', `主专精累计已投入满 ${V4_POINT_BUDGET.slotUnlockHardPoints[params.slot]} 点（不含装备额外等级）后自动解锁 Lv.1`, 'disabled');
  }
  if (params.slot === 'T' && params.replacedTSlotActive) {
    return classifyReplacedTSlotGrowthV44(params.hardPoints, slotCap);
  }
  const pqSynTarget = params.slot === 'P' || params.slot === 'Q' ? nextHardMilestoneV44(params.hardPoints, [5, 10, 15]) : null;
  const oppSkillName = params.slot === 'P' || params.slot === 'Q'
    ? resolveOppositePrimarySkillLabelZhV49(params.masteryId, params.slot)
    : '';
  if (params.hardPoints >= slotCap) {
    return mkGrowthResultV44('reached_cap', '达到上限', `已达技能点数投入上限（${slotCap}/${slotCap}，不含装备额外等级）`, 'disabled');
  }
  if (params.slot === 'P' && params.masteryId === '8C') {
    if (params.effectiveLevel < 25) {
      const curPct = Number(((computeHunterMarkFocusMultV44(params.effectiveLevel) - 1) * 100).toFixed(1));
      const nxtPct = Number(((computeHunterMarkFocusMultV44(params.effectiveLevel + 1) - 1) * 100).toFixed(1));
      const synNote = pqSynTarget !== null
        ? ` · 再投入 ${pqSynTarget - params.hardPoints} 点，${oppSkillName}伤害加成提高至 ${(pqSynTarget / 5) * 3}%`
        : '';
      return mkGrowthResultV44(
        'continuous_growth',
        '连续成长',
        `下一级：猎手印记集火增幅 +${curPct}% → +${nxtPct}%（Lv.25 封顶 +30%）${synNote}`,
        'highlight',
        1,
        pqSynTarget,
        pqSynTarget !== null ? pqSynTarget - params.hardPoints : null,
      );
    }
    return pqSynTarget !== null
      ? mkGrowthResultV44(
          'milestone_growth',
          '阶段成长',
          `猎手印记集火已达 +30% 上限 · 再投入 ${pqSynTarget - params.hardPoints} 点，${oppSkillName}伤害加成提高至 ${(pqSynTarget / 5) * 3}%`,
          'normal',
          null,
          pqSynTarget,
          pqSynTarget - params.hardPoints,
        )
      : mkGrowthResultV44('base_full_effect', '基础满效', `猎手印记 +30% 集火与${oppSkillName} +9% 伤害加成均已拿满 · 继续投入无额外收益`, 'muted');
  }
  if (params.effectiveLevel >= maxLv) {
    const tMilestone = params.slot === 'T' ? nextHardMilestoneV44(params.hardPoints, [5, 10, 15]) : null;
    const target = pqSynTarget ?? tMilestone;
    if (target !== null) {
      const desc = pqSynTarget !== null
        ? `${oppSkillName}伤害加成提高至 ${(target / 5) * 3}%`
        : describeTSlotMilestoneHintV44(params.masteryId, target);
      return mkGrowthResultV44('milestone_growth', '阶段成长', `有效等级已达 Lv.40 上限 · 再投入 ${target - params.hardPoints} 点（已投入达 ${target} 点，不含装备额外等级），${desc}`, 'normal', null, target, target - params.hardPoints);
    }
    return mkGrowthResultV44('reached_cap', '达到上限', '有效等级已达 Lv.40 上限且全部已投入点数阶段加成均已解锁', 'disabled');
  }
  if (params.slot === 'T') {
    return classifyNativeTSlotGrowthV44(params.masteryId, params.branch, params.hardPoints, params.effectiveLevel);
  }
  const synNote = pqSynTarget !== null
    ? ` · 再投入 ${pqSynTarget - params.hardPoints} 点，${oppSkillName}伤害加成提高至 ${(pqSynTarget / 5) * 3}%`
    : '';
  return mkGrowthResultV44(
    'continuous_growth',
    '连续成长',
    `下一级（Lv.${params.effectiveLevel} → Lv.${params.effectiveLevel + 1}）：技能核心伤害倍率提升${synNote}`,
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
  if (needPri > 0) parts.push(`主专精还差 ${needPri} 点已投入点数`);
  if (needK > 0) parts.push(`基石栏需投 ${needK} 点`);
  if (needExtraSec > 0) parts.push(`副专精其余栏还需补 ${needExtraSec} 点`);
  return { active: false, needPri, needK, needExtraSec, totalSecActionsNeeded, summaryZh: `未激活：${parts.join('，')}` };
}
