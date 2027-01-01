/**
 * PerpetualDusk V4.3 (v4.3.0.15) · In-Game Codex Combat Attributes, Breakpoints & Dual-Mastery Wiki Module
 * Provides structured tables for Four Attributes (`f_soft`), 18-Mastery Quick Reference, 5 Action Carriers,
 * 4 Speed Breakpoint Ladders (25 FPS), Defense Caps & Knight-vs-Druid Armor Comparison, Sunder Rules,
 * 4-Column Secondary Overview (`共鸣/转化/传承/基石`), 3 Stage-3 Conversion Archetypes, and Global Search Index.
 */

import {
  ATTACK_IAS_BREAKPOINTS_V4,
  CAST_FCR_BREAKPOINTS_V4,
  DEPLOY_SPEED_BREAKPOINTS_V4,
  SUMMON_SPEED_BREAKPOINTS_V4,
} from '../../core-sim/v4/foundation/breakpoints';
import { V47_TRIAL_CANDIDATES } from '../../core-sim/v4/math/dotAndPersistentContractsV47';
import {
  V47_2BL_CATALYSIS_TAU_SEC,
  V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC,
} from '../../core-sim/v4/runtime/dotTacticsAndCatalysisV47';
import type { InheritanceOptionSpecV4, MasteryIdV4, SecondaryMasteryDefinitionV4 } from '../../core-sim/v4/contracts';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import { V41_MASTERY_LABELS_ZH } from './v41SanctuaryDomRender';

export interface MasteryCombatQuickRefV43 {
  readonly masteryId: MasteryIdV4;
  readonly attrZh: string;
  readonly carrierZh: string;
  readonly speedZh: string;
  readonly noteZh: string;
}

export interface CodexGuideSearchEntryV43 {
  readonly title: string;
  readonly summaryText: string;
}

export const MASTERY_COMBAT_QUICK_REF_V43: Readonly<Record<MasteryIdV4, MasteryCombatQuickRefV43>> = {
  '1A': {
    masteryId: '1A',
    attrZh: '精力（法术增伤 + 法力池）',
    carrierZh: '法术底伤',
    speedZh: '施法速度',
    noteZh: '精力每有效点+0.4%法术增伤且+3基础法力；副修跨元素或法转物均完整吃法术加成。',
  },
  '1B': {
    masteryId: '1B',
    attrZh: '精力（法术增伤 + 法力池）',
    carrierZh: '法术底伤',
    speedZh: '施法速度',
    noteZh: '冰火交替施法吃施法速度断点与精力增伤，战术极性翻转瞬发点 1 点即可。',
  },
  '2A': {
    masteryId: '2A',
    attrZh: '技能等级 + 统御容量 + 体力',
    carrierZh: '亡灵独立面板（集火读法术底伤）',
    speedZh: '召唤速度（6帧保底）/ 施法速度',
    noteZh: '亡灵攻血随角色等级与号令/军势等级成长，属性满足穿装后优先堆体力、统御与同伴词缀。',
  },
  '2B': {
    masteryId: '2B',
    attrZh: '精力（法术增伤）',
    carrierZh: '法术底伤 + 独立瘟毒/尸爆底值',
    speedZh: '施法速度（提高施毒与催化频率，不加快毒素跳伤）',
    noteZh: `左系单怪最多维持 ${V47_TRIAL_CANDIDATES.plague2BL.maxPrimaryStacksPerEnemy} 层瘟毒，主攻毒雾每次按最多 ${V47_TRIAL_CANDIDATES.plague2BL.maxCatalysisReadStacks} 层、${V47_2BL_CATALYSIS_TAU_SEC.toFixed(1)} 秒等效窗口非消耗催化毒伤（不缩短持续时间）；右系直接引爆遗骸清场，无需先铺毒层。`,
  },
  '2C': {
    masteryId: '2C',
    attrZh: '精力（法术增伤 + 法力池）',
    carrierZh: '法术底伤 + 独立厄咒/剧毒底值',
    speedZh: '施法速度（咒域加快异常跳伤流速）',
    noteZh: '无尸无召纯咒术，破抗/衰弱/苦痛三烙印独立充能泄放，主堆精力、施法速度、诅咒效力与异常幅度。',
  },
  '3A': {
    masteryId: '3A',
    attrZh: '精力（法术增伤）',
    carrierZh: '法术底伤 + 环绕星体脉冲',
    speedZh: '施法速度（控温区额外减2帧）',
    noteZh: '热量35～75控温流或85+过载流均吃精力与施法速度，战术星门散热固定降30热量。',
  },
  '3B': {
    masteryId: '3B',
    attrZh: '精力（伤害/法力）+ 体力（护盾上限）',
    carrierZh: '法术底伤',
    speedZh: '施法速度',
    noteZh: '消耗热量放大奇点倍率并按耗热+实付法力生成熵能护盾，护盾累计上限为最大生命。',
  },
  '4A': {
    masteryId: '4A',
    attrZh: '力量（近战增伤）',
    carrierZh: '左右手武器交替底伤',
    speedZh: '攻击速度（挥击手本地 + 全局）',
    noteZh: '双持近战主加力量，敏捷仅点到穿戴双刃门槛；战术招架有效16级可拿满48%招架率。',
  },
  '4B': {
    masteryId: '4B',
    attrZh: '力量（近战增伤）+ 体力（燃血池）',
    carrierZh: '主手武器底伤 + 流血底值',
    speedZh: '攻击速度（提高渴血猛攻与舍身裂斩频率，不加快流血跳伤）',
    noteZh: `单目标流血上限 ${V47_TRIAL_CANDIDATES.boilingBlood4B.maxPrimaryBleedStacks} 层；预测命中时仍有至少 ${(V47_TRIAL_CANDIDATES.boilingBlood4B.minPredictedBleedRemainingFrames / 25).toFixed(1)} 秒流血且付血（当前生命 8%，至少 10 点）后严格高于安全线才出手兑现 60% 剩余流血；副修瘟疫遗骸时同步催化最多 ${V47_TRIAL_CANDIDATES.boilingBlood4B.maxSepticPoisonStacks} 层败血毒（${V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC.toFixed(2)} 秒窗口）。`,
  },
  '4C': {
    masteryId: '4C',
    attrZh: '力量（近战/震地增伤）',
    carrierZh: '主手/双手重武底伤',
    speedZh: '攻击速度（右系蓄力随终极提速）',
    noteZh: '裂地余震额外继承主手物理底伤52%，优先选择高单发物理底伤重武并主堆力量。',
  },
  '5A': {
    masteryId: '5A',
    attrZh: '精力（法术增伤）',
    carrierZh: '法术底伤 + 祝锤脉冲底值',
    speedZh: '施法速度（祝锤固定12帧脉冲）',
    noteZh: '圣辉祝锤属于纯法术载体（不读武器底伤，无护甲转伤）！吃法术魔法点伤×1.0、精力与施法速度。',
  },
  '5B': {
    masteryId: '5B',
    attrZh: '力量（近战）+ 护甲双段加成',
    carrierZh: '独立盾牌重击底伤',
    speedZh: '攻击速度（盾牌本地 + 全局）',
    noteZh: '完全读取盾牌重击底伤（主手武器仅作属性挂件）；护甲在934/819内放大裁决与盾反并提高觉醒护盾。',
  },
  '5C': {
    masteryId: '5C',
    attrZh: '精力（法术增伤）+ 体力/抗性溢出',
    carrierZh: '固定法术底伤 + 光环火电脉冲',
    speedZh: '施法速度（惩戒光环每20帧/左系15帧脉冲）',
    noteZh: '全部技能固定为法术载体；保留效率只省实际法力不降标称光环伤，18%是留给施法的可用法力下限（非最低锁蓝），觉醒可将四抗溢出值转为最高+24%神圣总伤。',
  },
  '6A': {
    masteryId: '6A',
    attrZh: '精力（法术增伤）',
    carrierZh: '独立机关脉冲底值 + 法术底伤',
    speedZh: '机关部署速度（独立第3速度域）',
    noteZh: '放陷阱的速度只受「机关部署速度」影响（基础14帧，最低5帧），加攻击速度或施法速度都不会加快布设！',
  },
  '6B': {
    masteryId: '6B',
    attrZh: '敏捷（武学增伤）',
    carrierZh: '起手爪武器 / 主攻独立战靴底伤',
    speedZh: '攻击速度（踢击读战靴本地 + 全局）',
    noteZh: '主攻凤凰踢击读取战靴底材踢击伤害而非主手武器，优先升级高阶战靴底材并主加敏捷。',
  },
  '6C': {
    masteryId: '6C',
    attrZh: '敏捷（双爪/匕首增伤）+ 闪避/招架',
    carrierZh: '主副手兵刃底伤 + 毒血双异常催化',
    speedZh: '攻击速度（双爪/双匕起手额外 -1帧）',
    noteZh: '暗影分身复刻英雄直伤（不吃召唤物增伤，不重复挂DoT），暗影消解将闪避+招架折算为DoT减免、物免与四抗。',
  },
  '7A': {
    masteryId: '7A',
    attrZh: '敏捷（远程增伤，力量0%增伤）',
    carrierZh: '弓弩武器底伤',
    speedZh: '攻击速度（弓弩本地 + 全局）',
    noteZh: '弓箭游侠应主加「敏捷」！敏捷提供远程增伤，力量对弓箭是0%增伤，力量仅补至穿甲需求即可。',
  },
  '7B': {
    masteryId: '7B',
    attrZh: '敏捷（远程；重投授权单计最高项）',
    carrierZh: '投掷武器底伤',
    speedZh: '攻击速度（主手本地 + 全局）',
    noteZh: '常规主加敏捷；即便拥有重投力量授权，同一动作也只取单一最高有效属性计算一次，不会双倍叠加。',
  },
  '8A': {
    masteryId: '8A',
    attrZh: '精力（法术增伤）',
    carrierZh: '独立灾变领域底值（物理风+火焰火山）',
    speedZh: '施法速度（投放帧）/ 转化缩周期',
    noteZh: '起手飓风为物理风伤、主攻火山为火焰伤，吃0.65×对应法术点伤与精力增伤，风火重叠脉冲×1.18。',
  },
  '8B': {
    masteryId: '8B',
    attrZh: '狂狼：敏捷/力量 · 巨熊：力量 + 护甲联动',
    carrierZh: '独立变形兽爪底伤',
    speedZh: '全局攻击速度（不读武器本地攻速）',
    noteZh: '变形用独立兽爪底伤；狂狼无护甲转伤，巨熊在938/858护甲内双段放大重掌与余震，且必挂碎甲+18%物理易伤。',
  },
  '8C': {
    masteryId: '8C',
    attrZh: '技能等级 + 统御容量 + 体力',
    carrierZh: '在场存活野兽攻击力总和',
    speedZh: '召唤速度（6帧保底）/ 施法速度',
    noteZh: '群兽奔袭按存活野兽攻击总和结算物理爆发，全力对点主攻与终极技能等级。',
  },
};

export function renderMasteryHeaderTagsHtmlV43(masteryId: MasteryIdV4): string {
  const ref = MASTERY_COMBAT_QUICK_REF_V43[masteryId];
  if (!ref) return '';
  return `<div class="flex flex-wrap gap-1 pt-0.5 text-[10px]">
    <span class="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-700/50 text-amber-200">主属性：${esc(ref.attrZh)}</span>
    <span class="px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-700/50 text-sky-200">攻击方式：${esc(ref.carrierZh)}</span>
    <span class="px-1.5 py-0.5 rounded bg-teal-950/60 border border-teal-700/50 text-teal-200">速度：${esc(ref.speedZh)}</span>
  </div>`;
}

function renderSimpleTableV43(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const thHtml = headers.map((h) => `<th class="p-1.5 text-left font-bold text-amber-200 bg-black/40">${esc(h)}</th>`).join('');
  const trHtml = rows
    .map(
      (r) =>
        `<tr class="align-top">${r
          .map((c, idx) => `<td class="p-1.5 border-t border-stone-800 ${idx === 0 ? 'font-semibold text-amber-100 whitespace-nowrap' : 'text-[#d8c8ad]'}">${esc(c)}</td>`)
          .join('')}</tr>`,
    )
    .join('');
  return `<div class="overflow-x-auto"><table class="w-full text-[11px] border border-stone-800 rounded overflow-hidden"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table></div>`;
}

function renderPanelAttributesAnd18RefHtmlV43(): string {
  const softRows = [
    ['1 ～ 100 点', '100% 效率', '+0.40% / 点', '累计 +40.0% 加法增伤'],
    ['101 ～ 200 点', '80% 效率', '+0.32% / 点', '累计 +72.0% 加法增伤'],
    ['201 ～ 300 点', '60% 效率', '+0.24% / 点', '累计 +96.0% 加法增伤'],
    ['301 ～ 400 点', '40% 效率', '+0.16% / 点', '累计 +112.0% 加法增伤'],
    ['401 点以上', '25% 效率', '+0.10% / 点', '500 点时累计 +122.0%（平滑递减，无硬截断）'],
  ];
  const attrMapRows = [
    ['力量', '近战、震地、获重投力量授权的投掷', '穿戴重甲/巨盾/重武；对弓箭射击与纯法术为 0% 增伤'],
    ['敏捷', '远程（弓弩/投枪）、武学（爪/战靴踢击）', '穿戴弓弩/爪/敏系底材；弓箭游侠核心输出属性'],
    ['精力', '法术（直伤法术、祝锤、毒雾、灾变、机关）', '每点额外 +3 基础最大法力并提高基础每秒法力回复'],
    ['体力', '不直接增加伤害（0% 动作增伤）', '每点 +5 基础最大生命，同时提高护盾容量上限与燃血安全线'],
  ];
  const masteryRows = (Object.keys(MASTERY_COMBAT_QUICK_REF_V43) as MasteryIdV4[]).map((id) => {
    const r = MASTERY_COMBAT_QUICK_REF_V43[id];
    return [V41_MASTERY_LABELS_ZH[id] ?? id, r.attrZh, r.carrierZh, r.speedZh, r.noteZh];
  });

  return `<div class="p-3 rounded-lg bg-[#15110d] border border-amber-700/60 space-y-2">
    <div class="font-bold text-amber-200 text-sm">一、人物四维属性如何影响伤害与生存？（含 21 专精速查）</div>
    <p><strong>永久四维 = 底值 10 + 手动投入 + 已生效装备/圣物固定属性。</strong>装备穿戴门槛只认「除该件自身以外」的永久属性（不能靠装备自带力量满足自身穿戴要求，旧版 156 力阈值觉醒已取消）。当动作命中对应标签时，属性经过分段软曲线折算后按 <strong>每有效点 +0.4%</strong> 进入通用加法增伤池；若同一动作同时带多个标签，<strong>只按单一有效属性计入一次，绝不双倍叠加</strong>。</p>
    ${renderSimpleTableV43(['属性名称', '增伤生效的技能标签', '生存 / 穿戴与常见误区说明'], attrMapRows)}
    ${renderSimpleTableV43(['对应属性区间', '边际折算效率', '每点实际加法增伤', '阶段累计总增伤'], softRows)}
    <details data-detail-key="bp:18-mastery-ref" class="pt-1">
      <summary class="cursor-pointer font-bold text-sky-200">展开查看：全 21 专精「主加属性 · 攻击方式 · 出手速度」完整速查表</summary>
      <div class="mt-1.5">${renderSimpleTableV43(['专精路线', '主加属性', '攻击方式与伤害来源', '出手速度来源', '配装与加点核心提示'], masteryRows)}</div>
    </details>
  </div>`;
}

function renderPanelCarriersAndLeechHtmlV43(): string {
  const carrierRows = [
    ['武器攻击', '主手或双手武器基础伤害（双持为左右手交替）', '挥击手武器局部攻速 + 全局攻击速度', '可偷取生命/魔力，也可触发击中回复'],
    ['法术施放', '技能等级基础伤害 + 装备「附加法术伤害」', '仅按施法速度（武器攻速与武器基础伤害均无效）', '不可触发攻击偷取（靠每秒恢复、护盾或法术转物理沸血汲取）'],
    ['盾牌重击', '副手盾牌独立重击基础伤害（圣盾裁决专属）', '盾牌局部攻速 + 全局攻击速度', '可偷取生命/魔力，也可触发击中回复'],
    ['战靴踢击', '战靴独立踢击基础伤害（凤凰武学主攻专属）', '战靴局部攻速 + 全局攻击速度', '可偷取生命/魔力，也可触发击中回复'],
    ['变形兽爪', '角色等级与荒野变形兽爪基础伤害（狼/熊）', '仅按全局攻击速度（主手武器局部攻速不计入）', '可偷取生命/魔力，也可触发击中回复与终极每段回血'],
  ];
  return `<div class="p-3 rounded-lg bg-[#14100d] border border-[#3a2f22] space-y-2">
    <div class="font-bold text-amber-200 text-sm">二、五种攻击方式的伤害来源与「哪些攻击可以偷取生命？」</div>
    <p>每项技能固定采用五种<strong>攻击方式</strong>之一：武器附加伤害只对物理/元素攻击生效，「附加法术伤害」只对法术与按比例继承法术加成的持续技能生效（圣辉祝锤 100%、机关诡术 72%、自然灾变 65%）。<strong>哪些攻击可以偷取生命？武器、盾击、踢击与变形兽爪四类攻击均可触发攻击生命/魔力偷取与击中回复，纯法术不能偷取</strong>；在<strong>地狱与折磨难度下，生命与魔力偷取效果按 45% 折算</strong>，固定数值的「击中生命回复」与「每秒恢复」不受难度折减。</p>
    ${renderSimpleTableV43(['攻击方式', '基础伤害来源', '出手速度来源', '能否偷取生命/魔力与击中回复'], carrierRows)}
  </div>`;
}

function renderPanelSpeedBreakpointsHtmlV43(): string {
  const fmtLadder = (arr: readonly number[]) => arr.map((v, i) => `第${i}档:${v}%（省${i}帧）`).join(' → ');
  const deployExample = DEPLOY_SPEED_BREAKPOINTS_V4
    .map((bp, idx) => `${bp}%→${Math.max(5, 14 - idx)}帧(${((Math.max(5, 14 - idx)) * 0.04).toFixed(2)}秒)`)
    .join(' · ');
  const speedRows = [
    ['① 施法速度', '全部法术直伤、祝锤投放、灾变投放、法系主动传承战术技', '4 帧 (0.16秒)', fmtLadder(CAST_FCR_BREAKPOINTS_V4)],
    ['② 攻击速度', '武器挥击/射击/投掷、圣盾裁决、战靴踢击、狼熊变形爪击', '4 帧 (0.16秒)', fmtLadder(ATTACK_IAS_BREAKPOINTS_V4)],
    ['③ 机关部署速度', '暮影刺客 · 机关诡术（布设哨卫/地雷与激发引爆，基础均14帧）', '5 帧 (0.20秒)', `${fmtLadder(DEPLOY_SPEED_BREAKPOINTS_V4)}｜实战14帧变化：${deployExample}`],
    ['④ 召唤速度', '亡灵统御与兽群统御的主动召唤/重召动作', '6 帧 (0.24秒)', fmtLadder(SUMMON_SPEED_BREAKPOINTS_V4)],
  ];
  return `<div class="p-3 rounded-lg bg-[#14100d] border border-[#3a2f22] space-y-2">
    <div class="font-bold text-amber-200 text-sm">三、25 帧动作时间轴（1 秒 = 25 帧，1 帧 = 40 毫秒）与四大速度断点表</div>
    <p>游戏战斗内核以<strong>每秒 25 帧固定步进</strong>运行，动作耗时只按整帧结算：属性未跨过下一档断点前帧数不变，刚好省下 1 帧的阈值即为「断点」。<strong>特别注意刺客放陷阱（机关诡术）：它属于独立的第 3 速度域，只吃装备与词缀上的「机关部署速度」，堆攻击速度或施法速度都不会加快放陷阱！</strong>（仅在副修机关诡术走「部署→穿透/连锁」属性转化时，永久部署速度支持攻速与 0.6×施法速度双源折算。）</p>
    ${renderSimpleTableV43(['速度域', '适用技能范围', '最快帧数下限', '完整断点阶梯（每跨一档减少 1 帧动作耗时）'], speedRows)}
    <p class="text-[11px] text-[#cbb894]"><strong>固定脉冲与触发冷却说明：</strong>场上已布设的持续物按各自固有脉冲周期跳字——圣辉祝锤每 12 帧（0.48秒）一次、机关左系哨卫每 12 帧 / 右系地雷布设 8 帧后首次触发，之后每 13 帧一次、星轨环绕星体每 15 帧一次、自然灾变领域默认每 15 帧一次（可通过副修转化缩短至最低 8 帧）；双职基石冷却类模板固定 25 帧（1.00秒），不受急速词缀缩短。</p>
  </div>`;
}

function renderPanelCapsAndArmorCompareHtmlV43(): string {
  const capRows = [
    ['四系元素与毒素抗性', '默认上限 75%（最高抗性词缀可提至 95% 硬上限）', '噩梦 -40% 全抗、地狱 -100% 全抗、折磨深渊 -120% 全抗'],
    ['物理伤害减免', '总上限 50%', '包含护甲对同级怪物的物理减伤折算与固定物理减伤词缀合计'],
    ['闪避 / 招架 / 盾牌格挡', '闪避 60% · 双刃招架 48% · 盾牌格挡 75%', '格挡需实际穿戴盾牌生效；三者按分层独立规避顺序判定'],
    ['魔力护盾 / 保留效率 / 暴击率', '法盾分摊上限 75% · 魔力保留减免上限 60% · 暴击率统一上限 80%', '所有流派暴击率统一封顶 80%，溢出部分可改堆暴击伤害或穿透'],
  ];
  const armorCompareRows = [
    [
      '通用物理护甲减伤（全职业一致）',
      '防御减伤公式相同',
      '物理减伤比 = 护甲 ÷ (护甲 + 35 × 怪物等级)',
      '无封顶（最终与固定物免合计受 50% 物理减伤总上限约束）',
    ],
    [
      '圣辉骑士 · 圣辉祝锤',
      '无额外护甲转伤（纯法术载体）',
      '祝锤与主攻仅吃法术底伤、精力与光环倍率，护甲只提供常规物理防御',
      '无护甲转伤上限',
    ],
    [
      '圣辉骑士 · 圣盾荆棘',
      '独立盾牌底伤 + 护甲双段转伤 + 觉醒护盾',
      '① 主攻裁决路线倍率 +min(140, 护甲×0.15)÷200；② 右分支战术荆棘盾反基础物伤 +min(180, 护甲×0.22)；③ 非右觉醒主攻获 round(32 + 护甲×0.04) 护盾',
      '主攻在 934 护甲吃满 (+70%路线倍率)；右系盾反在 819 护甲吃满 (+180基础物伤)；护盾受 40% 最大生命上限约束',
    ],
    [
      '荒野德鲁伊 · 荒野变形（左分支狂狼）',
      '独立变形兽爪底伤（无护甲转伤）',
      '4 段高频连袭，靠终极技能每段固定回血与高攻速/闪避续航，护甲仅作常规物理减伤',
      '无护甲转伤上限',
    ],
    [
      '荒野德鲁伊 · 荒野变形（右分支巨熊）',
      '独立变形兽爪底伤 + 护甲双段转伤 + 必挂碎甲',
      '① 主攻重掌倍率 = 1.58 + min(150, 护甲×0.16)÷180；② 震地余震附加 +min(120, 护甲×0.14) 物理底伤；③ 命中必定施加「碎甲」（目标物理承伤 +18%），无护甲转护盾',
      '重掌在 938 护甲吃满 (达 2.41×路线倍率)；余震在 858 护甲吃满 (+120余震底伤)',
    ],
  ];
  return `<div class="p-3 rounded-lg bg-[#14100d] border border-[#3a2f22] space-y-2">
    <div class="font-bold text-amber-200 text-sm">四、全局攻防上限与「熊德护甲 vs 骑士护甲」加成差异对比</div>
    <p>基础物理防御层面上，所有职业的护甲减伤公式完全相同；但<strong>熊德（荒野变形右分支）与盾骑（圣盾荆棘）的额外护甲加成机制并不一样</strong>：盾骑绑定<strong>盾牌重击底伤</strong>且带护甲护盾与荆棘盾反（934 / 819 护甲吃满），巨熊绑定<strong>变形兽爪底伤</strong>、拥有重掌与余震双段护甲增伤（938 / 858 护甲吃满）且自带<strong>必挂 18% 碎甲物理易伤</strong>，而祝锤骑士与狂狼德鲁伊则没有额外护甲转伤。</p>
    ${renderSimpleTableV43(['路线 / 形态', '伤害载体与联动定位', '护甲额外加成精确公式', '吃满阈值与上限边界'], armorCompareRows)}
    ${renderSimpleTableV43(['防御 / 机制维度', '全局硬上限', '实战规则补充'], capRows)}
  </div>`;
}

function renderPanelImmunityAndSunderHtmlV43(sunderCostZh: string): string {
  return `<div class="p-3 rounded-lg bg-[#181110] border border-rose-800/60 space-y-1.5">
    <div class="font-bold text-rose-200 text-sm">五、怪物免疫（抗性 ≥ 100%）、破免契石与 1/5 穿透折算</div>
    <p>当地狱或折磨深渊怪物的某一系抗性达到 <strong>100% 及以上</strong>时，直接免疫该系直伤与持续伤害（未破免前常规减抗与穿透无法撼动免疫）。应对方式有两种：① 通过<strong>副专精阶段 3 转伤</strong>（如物转元素、跨元素互转、法系转物理）开辟第二伤害属性；② 在 3×3 圣物匣放入对应元素的<strong>破免契石</strong>（每枚占 2 格，同角色最多同时佩挂 2 枚异系破免）。</p>
    <p><strong>破免后的 1/5 穿透规则：</strong>破免契石会将免疫怪物的该系抗性<strong>强制锁定至 95%</strong>；此后你的抗性穿透、彩虹刻面宝珠减抗与诅咒/标记减抗对被破免目标<strong>按 1/5（20%）效率生效</strong>。例如拥有 25% 火焰穿透时，破免目标火抗由 95% 降至 90%，实际承受火伤从 5% 翻倍至 10%！代价：${esc(sunderCostZh)}</p>
  </div>`;
}

export function renderCombatAttributesWikiChapterHtmlV43(sunderCostZh: string): string {
  return `<div class="space-y-3 text-xs text-[#d6c5a9] leading-relaxed">
    ${renderPanelAttributesAnd18RefHtmlV43()}
    ${renderPanelCarriersAndLeechHtmlV43()}
    ${renderPanelSpeedBreakpointsHtmlV43()}
    ${renderPanelCapsAndArmorCompareHtmlV43()}
    ${renderPanelImmunityAndSunderHtmlV43(sunderCostZh)}
  </div>`;
}

export function renderSecondaryFourPillarsAndConversionGuideHtmlV43(): string {
  const pillars = [
    [
      '① 共鸣 · 常驻属性加成（上限 15 点 · 3 选 1）',
      '提供常驻面板加成：进攻向最高放大 +32% 动作增伤，防御向提供开战固定护盾与每秒生命回复，法系提供每秒法力回复，统御向最高提供 1.29× 同伴独立伤害倍率。仅计亲手投入的技能点，不受装备 +技能影响。',
    ],
    [
      '② 转化 · 伤害转元素与属性折算（上限 15 点 · 满 10 点开放双通道）',
      '包含两类能力：(A)「伤害转元素」按比例将主攻与持续脉冲/引爆转为新元素（转出后享受目标元素的增伤与穿透，用来破除免疫）；(B)「属性折算」将永久四维、护甲、施速/攻速、部署速度或统御折算为增伤、最高 +18% 额外物免、+20% 冷却缩减、+15% 资源保留率或最高 +25% 灾变脉冲提速。法系主职跨修物理副专精时自动按 0.78×精力 / 0.75×施法速度双源折算。',
    ],
    [
      '③ 传承 · 向副职业借一招招牌能力（上限 15 点 · 1/5/10/15 点四档强化）',
      '分为三种生效方式：［主动·替换 [5] 号技能］直接顶替原 [5] 号键施放跨职招式；［被动·攻击自动触发］在攻击/施法命中时自动追加飞弹或特效；［常驻·自动维持］提供武器/法术附魔、护盾、光环、召唤伙伴或借用副职业资源每秒蓄能（最高 +42% 独立增伤）。装备「+传承等级」可额外放大当前等级数值（最高 40 级），但 1/5/10/15 四档强度倍率（0.60×/0.85×/1.15×/1.45×）须靠亲手投入点数解锁。',
    ],
    [
      '④ 基石 · 主副职业联动终极被动（主专精≥10 + 副专精合计≥6 + 基石≥1 激活）',
      '主副组合的终极联动大天赋（本职精研专注强化自身循环，跨职双修解锁双职业化学反应），每多投 1 点额外提升 +2.5%（防反类 +3.0%）终极被动威力。如双刃引爆元素雷弧、剧毒联动机关尸爆、长弓召唤自然独狼、盾卫格挡触发雷盾新星、星界联动机关聚变泄热等，专属联动效果优先于通用追伤且不重复叠加。',
    ],
  ];
  const convRoutes = [
    [
      '路线 A · 物理 → 元素 / 剧毒 / 秘法（魔武破障满转）',
      '近战、弓弩、投掷或变形主职副修元素/死灵/星界/圣骑/刺客/游侠，单通道即可将物理底伤最高 60% 转为目标系，与装备阶段2转伤同向相加直达 100% 纯元素；兵刃、箭袋与重盔可刷出「魔武破障（全元素增伤+全元素穿透）」。',
    ],
    [
      '路线 B · 法系跨元素互转与双系合流（冰火塑能 / 自然灾变）',
      '全职业副专精均已升级为多源合一通道（如万疫归毒可将物/火/冰/电/秘一并转毒）；冰火塑能【双极织法】与自然灾变【灾变合流】采用单通道双系合流——异系底伤 30%+30% 对半双转，原生属其中一系时 60% 全转入互补另一系！',
    ],
    [
      '路线 C · 法系 → 物理（100% 满转 + 施法物理双吸）',
      '任意法系副修血誓战士（狂怒血刃/沸血汲取/碎岳碎甲+18%易伤）、圣盾裁决（圣裁护盾）、猎影投掷（破甲弹片）或野性变形（兽魂扑杀）均可单通道将全元素 60% 转物理；搭配魔杖/法器/手套/项链「归元凝铁（阶段2全元素转物理）」或符文普尔(R16)直达 100% 纯物理，法杖可出「陨铁塑能（物理法术点伤）」与「裂界塑法（物增+物穿）」，且物理法术实伤按 0.55 系数享受装备吸血/吸蓝/击回！',
    ],
  ];

  return `<div class="p-3 rounded-lg bg-[#14100d] border border-teal-800/60 space-y-2">
    <div class="font-bold text-teal-200 text-sm">副专精四大核心支柱（共鸣 · 转化 · 传承 · 基石）机制细解</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
      ${pillars.map(([t, d]) => `<div class="p-2.5 rounded bg-[#18130e] border border-[#3a2f22]"><div class="font-bold text-amber-200">${esc(t)}</div><div class="text-[11px] text-[#d5c3a3] mt-0.5">${esc(d)}</div></div>`).join('')}
    </div>
    <div class="pt-1 font-bold text-amber-200 text-xs">阶段 3 转伤不可逆管线（技能内转 → 装备转伤 → 副专精转伤，持续脉冲与引爆同步继承）</div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
      ${convRoutes.map(([t, d]) => `<div class="p-2.5 rounded bg-[#17120e] border border-amber-800/50"><div class="font-bold text-emerald-200">${esc(t)}</div><div class="text-[11px] text-[#cbb894] mt-0.5">${esc(d)}</div></div>`).join('')}
    </div>
  </div>`;
}

export function renderSecondaryFeatureBadgesHtmlV43(sm: SecondaryMasteryDefinitionV4): string {
  const badges: string[] = [];
  if (sm.transmutationChannels.some((c) => c.kind === 'stage3_conversion' && (c.toElements?.length ?? 0) === 2)) {
    badges.push('<span class="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-600/60 text-amber-200">单通道双系合流</span>');
  } else if (sm.transmutationChannels.some((c) => c.kind === 'stage3_conversion' && c.toElements?.[0] === 'phys')) {
    badges.push('<span class="px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-600/60 text-rose-200">法系→物理转伤（全元素归元）</span>');
  } else if (sm.transmutationChannels.some((c) => c.kind === 'stage3_conversion')) {
    badges.push('<span class="px-1.5 py-0.5 rounded bg-purple-950/70 border border-purple-600/60 text-purple-200">多源合一转伤</span>');
  }
  const hasTReplace = sm.inheritanceChoices.some((i: InheritanceOptionSpecV4) => i.replacesSlot === 'T');
  if (hasTReplace) {
    badges.push('<span class="px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-600/60 text-sky-200">可替换战术键</span>');
  }
  const hasBorrow = sm.inheritanceChoices.some((i: InheritanceOptionSpecV4) => Boolean(i.grantsSecondResource));
  if (hasBorrow) {
    badges.push('<span class="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-600/60 text-emerald-200">借用第二资源</span>');
  }
  return badges.length > 0 ? `<div class="flex flex-wrap gap-1 text-[10px]">${badges.join('')}</div>` : '';
}

export function buildCodexCombatAndMasterySearchEntriesV43(sunderCostZh: string): readonly CodexGuideSearchEntryV43[] {
  return [
    {
      title: '弓箭游侠应该加力量还是敏捷？（四维属性增伤与穿戴规则）',
      summaryText: '弓箭游侠（穿云长弓）应主加敏捷！敏捷强化远程与武学技能（每有效点+0.4%进入加法增伤池，按100%/80%/60%/40%/25%分段递减），力量对弓箭是0%增伤，力量只需补到能够穿戴护甲装备即可。永久四维=底值10+已投入+生效装备/圣物。',
    },
    {
      title: '刺客放陷阱的速度受什么影响？（机关部署速度与25帧断点）',
      summaryText: '暮影刺客的机关诡术（放哨卫与地雷、激发引爆）属于独立的第3速度域，只受「机关部署速度」影响（基础14帧，断点0/15/35/60/95/140/195，最快5帧），加攻击速度或施法速度都不会加快放陷阱！每秒25帧，刚好省下一帧的速度叫断点。',
    },
    {
      title: '熊德的护甲和骑士的护甲加成一样吗？（护甲转伤与碎甲对比）',
      summaryText: '基础物理减伤公式相同，但额外护甲加成不同：圣盾荆棘骑士绑定盾牌底伤，934护甲吃满主攻+70%倍率、819护甲吃满右系盾反+180物伤且觉醒带护甲护盾；荒野变形右分支巨熊德鲁伊绑定变形兽爪底伤，938护甲吃满重掌2.41×倍率、858护甲吃满余震+120底伤，且命中必定施加碎甲（目标物理承伤+18%）；圣辉祝锤与左分支狂狼无额外护甲转伤。',
    },
    {
      title: '法系转物理路线怎么玩？（碎甲施法者与沸血汲取血法师）',
      summaryText: '全法系10级后副修狂怒撕裂、沸血战躯、碎岳重击、圣盾裁决、猎影投掷或野性变形任一物理副专精均可单通道将火/冰/电/毒/秘60%转物理（碎岳附碎甲+18%易伤、沸血附流血与汲取、圣盾附护佑、投掷附破甲弹片），与法杖/法器/手套/项链「归元凝铁」或R16符文阶段2转伤同向相加可达100%满转；施法载体可出「陨铁塑能（物理法术平伤）」与「裂界塑法（物增+物穿）」，且物理法术实伤按0.55折算触发装备吸血/吸蓝/击回！',
    },
    {
      title: '副专精的共鸣、转化、传承、基石四大效果详解',
      summaryText: '10级解锁副专精（最多30实际投入点数，每栏最多15点）：①共鸣择一提供常驻增伤、每秒回蓝/回血、开战护盾或同伴倍率；②转化提供阶段3伤害属性转化（投入10点开双通道）与永久属性斜率转译；③传承在1/5/10/15投入点数四阶跃迁，支持自适应法术附魔、4法力低耗飞弹、借用第二资源（最高+42%独立增伤）及替换战术键主动秘技；④基石在主修≥10、副修≥6、基石≥1时激活跨职定向终极联动。',
    },
    {
      title: '生命偷取（吸血）和击中回复有什么不同？法力不够用选什么属性？',
      summaryText: '生命偷取与法力偷取只对武器、盾牌、战靴、变形兽爪四大攻击载体按伤害比例生效，地狱与折磨难度偷取效率×0.45；击中回复每次攻击命中恢复固定生命，不受难度削减。纯元素法术不触发攻击偷取，但法术造成物理实伤（如法转物或自然灾变物理龙卷风）时按物理实伤占比×0.55触发装备吸血、吸蓝与击中回复。',
    },
    {
      title: '打不动免疫敌人，怎么破免？（破免契石与1/5穿透）',
      summaryText: `敌人抗性达到100%时免疫对应伤害。可通过副专精阶段3转伤切换伤害类型，或在圣物匣放入破免契石（占2格，最多2枚异系）将敌人抗性锁至95%，破免后抗性穿透按五分之一（20%）生效。${sunderCostZh}`,
    },
    {
      title: '装备词缀阶级 T5 到 T1 与 ★T0 太古是如何划分的？（109词缀族与咒印直铸）',
      summaryText: '全游戏109个随机词缀族统一按暗黑直觉分级：T5（最低入门阶）→ T4 → T3 → T2 → T1（常规锻造最高阶）→ ★T0太古（仅折磨难度或死神圣坛自然掉落，数值锁定为T1满值的1.20倍）。祭坛咒印直铸支持消耗渊瘴凝粹或冥河咒印在空词位按55/35/10权重直接抽取合法的T3至T1词缀（55% T3 / 35% T2 / 10% T1）。',
    },
    {
      title: '跨波四类叠层异常（剧毒/流血/灼烧/霜蚀）与熔火余烬如何应对？',
      summaryText: '噩梦与地狱难度下，剧毒、流血、灼烧、霜蚀支持跨波半衰保留与多层叠加；火焰强化精英阵亡后会产生25帧（1.0秒）倒计时熔火余烬预警环并延迟引爆。可通过提高对应元素抗性上限、持续异常减免、异常持续缩短、佩挂辟邪小护符、制作净疫符文之语或在祭坛使用防御池咒印直铸定向反制。',
    },
    {
      title: '厄咒巫仪、圣歌光环与暗影诡道三大新流派核心机制是什么？',
      summaryText: '死灵法师厄咒巫仪为无尸无召纯咒术，依靠破抗、衰弱、苦痛三枚厄咒烙印充能引爆并压制首领伤害；圣辉骑士圣歌光环全部技能固定为法术载体，魔力保留始终留出18%战术余量且觉醒将溢出抗性转为神圣总伤；暮影刺客暗影诡道召唤复刻英雄直伤的暗影分身（不吃召唤物词缀，不重复挂异常），并通过暗影消解将闪避与招架折算为异常减免、物免与四抗。',
    },
  ];
}
