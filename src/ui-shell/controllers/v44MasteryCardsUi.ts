/**
 * PerpetualDusk V4.7 (`v4.7.0` · M03) · Mastery Dual-Tab Header, 4-Line Semantic Primary Cards (-30%..-50% Density),
 * Calibrated `2C / 5C / 6C / 2B / 4B` First-Screen Mechanics, Secondary 4-in-1 Capability Cards, and Switch Diff Modal.
 */

import {
  ACTIVATION_BADGES_V44,
  ACTIVE_SACRIFICE_REPLACEMENT_ID_2A,
  buildPermStatSnapshotV43,
  canRouteHaveSecondTransmuteChannelV47,
  classifySkillGrowthStateV44,
  ChronicleRuntime,
  computeSyncedV4BuildFromHostSlotV4,
  evaluateSkillPoolsV4,
  recomputeHeroManaReservationV46,
  computeReplacedTacticalSlotModifiersV44,
  ELEM_ZH_V44,
  evaluateInheritanceSwitchDiffV44,
  evaluateResonanceSwitchDiffV44,
  evaluateSecondaryFourCardsV44,
  evaluateTransmutationSwitchDiffV44,
  formatFramesToPlayerSecondsV47,
  formatSecondaryModeLabelV47,
  resolveActiveInheritedTSlotMetaV44,
  resolveHeroSlotCostV48,
  V4_STATIC_REGISTRY_BUNDLE,
  resolveCanonicalMasterySlotNameV47,
  SELECTION_MARKERS_V44,
  skillLevelGrowthMultiplierV4,
  V4_ELEMENTS,
  V4_POINT_BUDGET as limits,
  type ElementV4,
  type MasteryIdV4,
  type PrimarySlotIdV4,
  type SecondaryFourCardsProjectionV44,
  type SwitchDiffViewV44,
} from '../../core-sim';
import { evaluate5CTrinityAuraSnapshotV46 } from '../../core-sim/v4/masteries/c5_paladin/hymnAura5C';
import { replaceHtmlPreservingDetails } from './detailsState';
import type { BranchVisualAndCombatProfileV4 } from '../../core-sim/v4/hostSession/v4BranchIdentityV4';
import { renderSafeHtml } from './renderSafeHtml';
import { channelText } from './masteryCopy';
import { skillGuide, skillRoles } from './skillGuide';
import { buildSlotPointPreviewV43, type SkillEvalContextV43 } from './skillPointBreakdownV43';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import { renderStatusBadgeHtmlV44, resolveLiveCompileInputAndSnapV44 } from './v44CharacterDiagnosticsUi';

export type SecDiffModalModeV44 = 'resonance' | 'transmute1' | 'transmute2' | 'inheritance';

interface SecDiffModalStateV44 {
  mode: SecDiffModalModeV44 | null;
  candidateId: string | null;
}

const modalStateV44: SecDiffModalStateV44 = { mode: null, candidateId: null };

const ELEM_BAR_CLS_V44: Readonly<Record<ElementV4, string>> = {
  phys: 'bg-stone-400',
  fire: 'bg-rose-500',
  cold: 'bg-cyan-400',
  light: 'bg-amber-400',
  poison: 'bg-lime-500',
  magic: 'bg-purple-400',
};

const SLOT_HEADLINE_ROLE_ZH_V47: Readonly<Record<PrimarySlotIdV4, string>> = {
  P: '起手 [6]',
  Q: '主攻 [7]',
  T: '战术 [5]',
  U: '终极强化 [8]',
};

function growthBadgeClsV44(state: string): string {
  if (state === 'continuous_growth') return 'border-emerald-500/75 bg-emerald-950/60 text-emerald-200';
  if (state === 'interval_growth') return 'border-sky-500/75 bg-sky-950/60 text-sky-200';
  if (state === 'milestone_growth') return 'border-amber-500/75 bg-amber-950/60 text-amber-200';
  if (state === 'base_full_effect') return 'border-[#4A3E31] bg-[#1C1814] text-[#B8A992]';
  return 'border-stone-700 bg-stone-900/80 text-stone-400';
}

function resolveMasteryContextV44(sl: any) {
  const ctx = resolveLiveCompileInputAndSnapV44(sl);
  if (!ctx) return null;
  // Allocation clicks repaint the slot before the queued V41 settlement updates its build.
  const { nextBuild } = computeSyncedV4BuildFromHostSlotV4(sl, ctx.compileInput.build);
  return { ...ctx, compileInput: { ...ctx.compileInput, build: nextBuild } };
}

export function renderMasteryHeaderBarV44(params: {
  readonly sl: any;
  readonly primaryTitleZh: string;
  readonly isExpertiseMode: boolean;
  readonly secHeaderNameZh: string;
  readonly pools: any;
}): void {
  const bar = document.getElementById('v44MasteryBuildHeaderBar');
  if (!bar) return;
  const priSum = Number(params.pools.spentPrimary || 0);
  const secSum = Number(params.pools.spentSecondary || 0);
  const lv = Number(params.sl?.level || 1);
  const tPts = Number(params.sl?.charBuild?.secSkills?.[1] || 0);

  const liveCtx = resolveMasteryContextV44(params.sl);
  const secProj = liveCtx ? evaluateSecondaryFourCardsV44({ compileInput: liveCtx.compileInput }) : null;
  const candLen = secProj?.transmutationCard.choices.length ?? (params.isExpertiseMode ? 1 : 2);
  const canDualChannel = liveCtx
    ? canRouteHaveSecondTransmuteChannelV47(liveCtx.compileInput.build, candLen)
    : (!params.isExpertiseMode && candLen >= 2);
  const modeLabel = liveCtx
    ? formatSecondaryModeLabelV47(liveCtx.compileInput.build, params.secHeaderNameZh)
    : (params.isExpertiseMode ? '本职精研' : `跨职双修 · ${params.secHeaderNameZh}`);
  const modeBadge = !canDualChannel && lv >= 10 ? `${modeLabel} · 单通道` : modeLabel;

  const curBranch = liveCtx?.compileInput.build.branchChoice ?? (params.sl?.charBuild?.branch === 'L' || params.sl?.charBuild?.branch === 'R' ? params.sl.charBuild.branch : 'none');
  let priGoalZh = curBranch === 'none' ? '已达 30 点觉醒，请在下方选定左右分支' : '✓ 30 点流派觉醒已生效';
  if (priSum < 2) priGoalZh = `主专精已投 ${priSum} 点，再投 ${2 - priSum} 点开放主攻技能`;
  else if (priSum < 4) priGoalZh = `主专精已投 ${priSum} 点，再投 ${4 - priSum} 点开放战术技能`;
  else if (priSum < 6) priGoalZh = `主专精已投 ${priSum} 点，再投 ${6 - priSum} 点开放终极强化`;
  else if (priSum < 10) priGoalZh = `主专精已投 ${priSum} 点，再投 ${10 - priSum} 点可选左右分支`;
  else if (curBranch === 'none') priGoalZh = `已满 10 点可选左右分支（当前 ${priSum}/30 点推进流派觉醒）`;
  else if (priSum < 30) priGoalZh = `主专精已投 ${priSum}/30 点解锁流派觉醒`;

  let secGoalZh = '单通道集中转化';
  if (lv < 10) secGoalZh = `角色 ${lv}/10 级开放副专精`;
  else if (canDualChannel && tPts < 10) secGoalZh = `转化栏 ${tPts}/10 点开放第二转化通道`;
  else if (canDualChannel) secGoalZh = '✓ 双转化通道配比已开放';

  renderSafeHtml(bar, `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-bold text-[#F3DFB9]">主专精：${esc(params.primaryTitleZh)}</span>
        <span class="px-2 py-0.5 rounded bg-[#1D1812] border border-[#59462F] text-xs text-amber-200">副专精：${esc(modeBadge)}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2 mono-num text-xs">
        <span class="px-2 py-0.5 bg-[#1B1814] border border-[#4A3C29] text-[#E9D8B7]">可用：主专精 <strong class="text-[#D6AC61]">${params.pools.unspentPrimary}</strong> 点 <span class="text-[#9C907E]">(${priSum}/${params.pools.maxPrimaryPoints})</span></span>
        <span class="px-2 py-0.5 bg-[#1B1814] border border-[#4A3C29] text-[#E9D8B7]">副专精 <strong class="text-[#D6AC61]">${params.pools.unspentSecondary}</strong> 点 <span class="text-[#9C907E]">(${secSum}/${params.pools.maxSecondaryPoints})</span></span>
      </div>
    </div>
    <div class="text-xs text-[#B8A992] flex flex-wrap items-center justify-between gap-2">
      <span>${esc(priGoalZh)} ｜ ${esc(secGoalZh)}</span>
      <div class="flex items-center gap-1.5">
        <button type="button" data-v44-toggle-route-drawer="1" class="px-2 py-0.5 ruin-btn text-[11px] text-[#D6AC61]">查看路线与重置</button>
      </div>
    </div>
  `);
}

function buildCompactPurposeLineV47(
  masteryId: MasteryIdV4,
  slot: PrimarySlotIdV4,
  branch: 'none' | 'L' | 'R',
  effRk: number,
): string {
  if (masteryId === '2B' && slot === 'Q') {
    return branch === 'L'
      ? '毒雾会催化已有瘟毒，额外造成毒伤，不缩短持续时间。'
      : '引爆遗骸造成范围毒伤，不依赖前置毒层。';
  }
  if (masteryId === '4B' && slot === 'Q') {
    const floorPct = branch === 'R' ? 28 : 42;
    return `流血充足且付血后生命高于 ${floorPct}% 安全线，才会用舍身裂斩兑现流血。`;
  }
  if (masteryId === '2C') {
    if (slot === 'U') {
      const inDomainCap = branch === 'L' || effRk >= 12 ? 3 : 2;
      return `目标在深渊巫域外最多保留 1 枚烙印（当前域外 0/1 枚 · 域内上限 ${inDomainCap} 枚 · 满充 100%）。`;
    }
    if (slot === 'Q') {
      const keepPct = branch === 'R' ? 25 : 55;
      return `按烙印充能引爆秘法直伤与剧毒，命中后每枚充能至多保留 ${keepPct}%（非层数比例）。`;
    }
  }
  if (masteryId === '6C' && slot === 'U') {
    const cloneCnt = branch === 'L' ? 2 : 1;
    return `唤出 ${cloneCnt} 具分身复刻直接伤害，召唤物伤害加成对分身无效。`;
  }
  const full = branch !== 'none' && slot === 'Q'
    ? `${skillGuide[masteryId].Q} ${skillGuide[masteryId][branch]}`
    : skillGuide[masteryId][slot];
  const clauses = String(full || '').split(/[；。]/).filter(Boolean);
  const joined = clauses.slice(0, 2).join('；');
  return joined.length > 68 ? `${joined.slice(0, 67)}…` : `${joined}。`;
}

function buildCompactNextDeltaV47(
  masteryId: MasteryIdV4,
  slot: PrimarySlotIdV4,
  branch: 'none' | 'L' | 'R',
  unlocked: boolean,
  effRk: number,
  nextEffRk: number,
  growthSummaryZh: string,
  previewPlus1: string,
): string {
  if (!unlocked) return '解锁后基础 1 级生效';
  if (masteryId === '5C' && slot === 'U') {
    const curAuras = effRk >= 8 ? 3 : 2;
    const nextAuras = nextEffRk >= 8 ? 3 : 2;
    if (curAuras < 3 && nextAuras === 3) {
      return `下一级 ${effRk} → ${nextEffRk} 级：光环 2 → 3 个（第三道缩短叠层持续伤害时间，不额外占用法力）`;
    }
    return `下一级 ${effRk} → ${nextEffRk} 级：光环 ${nextAuras} 个${nextAuras < 3 ? '（8 级开第三道）' : ''}，脉冲与抗性提升`;
  }
  if (effRk >= limits.maxEffectiveSkillLevel) {
    return growthSummaryZh;
  }
  const cleanPlus1 = String(previewPlus1 || '').split('｜')[0]?.trim() || growthSummaryZh;
  const trimmed = cleanPlus1.length > 36 ? `${cleanPlus1.slice(0, 35)}…` : cleanPlus1;
  void branch;
  return `下一级 ${effRk} → ${nextEffRk} 级：${trimmed}`;
}

function get5CAuraCardStateV47(unlocked: boolean, effRk: number) {
  if (!unlocked) return { active: false, cost: '未占用法力', purpose: '解锁并施放后开启光环。' };
  const world = ChronicleRuntime.v4Session?.getLiveWorld?.();
  const previewCount = effRk >= 8 ? 3 : 2;
  const purpose = `尚未开启，施放后可开启 ${previewCount} 道光环。`;
  if (world?.build.primaryMasteryId !== '5C') return { active: false, cost: '待施放', purpose };
  const { hero, build } = world;
  const pools = evaluateSkillPoolsV4(build, hero.softSkills);
  const aura = evaluate5CTrinityAuraSnapshotV46(world, pools);
  const actual = `实占 ${hero.reservedMana} · 可用 ${hero.maxMana - hero.reservedMana}`;
  if (!aura.active) {
    if (!pools.slotUnlocked.U) return { active: false, cost: actual, purpose };
    // The ledger writes to its hero; a preview must not activate the live aura or spend mana.
    const projected = recomputeHeroManaReservationV46({ build, hero: { ...hero, hymnTrinityActiveV46: true } });
    return { active: false, cost: `${actual} · 开启后预计占用 ${projected.reservedMana}`, purpose };
  }
  const state = aura.auraCount === 3 ? '第三道光环已开启（缩短叠层持续伤害时间）' : '当前开启 2 道光环';
  return {
    active: true,
    cost: `标称 ${Math.round(aura.rhoRes * 100)}% · ${actual}`,
    purpose: `${state}；保留效率能省法力，不降低按标称比例计算的光环伤害。`,
  };
}

export interface PrimaryCardRenderInputV44 {
  readonly sl: any;
  readonly curDoc: string;
  readonly masteryId: MasteryIdV4;
  readonly activeBrProf: BranchVisualAndCombatProfileV4 | null;
  readonly priSum: number;
  readonly gearBonus: number;
  readonly st: any;
  readonly pools: any;
  readonly evalCtxV43: SkillEvalContextV43;
  readonly elementNamesCn: Readonly<Record<string, string>>;
  readonly getEmblemUri: (idx: number) => string;
  readonly isPixelTier: boolean;
  readonly priEntries: readonly { readonly slot: PrimarySlotIdV4; readonly idx: number; readonly spec: any; readonly role: string }[];
}

export function renderPrimarySkillCardsV44(inp: PrimaryCardRenderInputV44): void {
  const liveCtx = resolveMasteryContextV44(inp.sl);
  const build = liveCtx?.compileInput.build;
  const repInh = build ? resolveActiveInheritedTSlotMetaV44(build) : undefined;
  const hasSac = inp.masteryId === '2A' && Boolean(build?.activeSlotReplacements?.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A));
  const liveWorld = ChronicleRuntime.v4Session?.getLiveWorld?.();
  const world = build && liveWorld?.build.primaryMasteryId === inp.masteryId ? { ...liveWorld, build } : null;
  const pools = world && evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const mastery = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === inp.masteryId);
  const secCards = liveCtx ? evaluateSecondaryFourCardsV44({ compileInput: liveCtx.compileInput }) : null;
  const guide = skillGuide[inp.masteryId];
  const branch: 'none' | 'L' | 'R' = inp.activeBrProf?.branch ?? 'none';

  const loopEl = document.getElementById('v44PrimaryLoopFormulaLine');
  if (loopEl) {
    const pName = inp.activeBrProf?.skillNames?.P ?? (resolveCanonicalMasterySlotNameV47(inp.masteryId, 'P') || inp.priEntries[0]?.spec.name || '起手');
    const qName = inp.activeBrProf?.skillNames?.Q ?? (resolveCanonicalMasterySlotNameV47(inp.masteryId, 'Q') || inp.priEntries[1]?.spec.name || '主攻');
    loopEl.textContent = `流派循环：先用［${pName}］铺场或蓄能（5/10/15 点强化主攻），再用［${qName}］兑现输出`;
  }

  const html = inp.priEntries.map(({ slot, idx, spec }) => {
    const extra = inp.curDoc === 'C' && (slot === 'Q' || slot === 'U');
    const baseRk = inp.evalCtxV43.hardRanks[slot];
    const maxCap = limits.slotCaps[slot];
    const required = limits.slotUnlockHardPoints[slot];
    const unlocked = inp.priSum >= required;
    const bonus = inp.gearBonus + Math.max(0, Math.floor(Number(inp.st?.v41_slot_soft?.[slot] || 0)));
    const rawRk = 1 + baseRk + bonus;
    const effRk = Math.min(limits.maxEffectiveSkillLevel, rawRk);
    const nextEffRk = Math.min(limits.maxEffectiveSkillLevel, effRk + 1);
    const replacedByInh = slot === 'T' && Boolean(repInh) && !hasSac;
    const cost = world && pools && mastery ? resolveHeroSlotCostV48(world, mastery.slots[slot], pools) : null;
    const manaCost = cost?.manaCost ?? (replacedByInh ? repInh?.manaCost : spec.manaCost);
    const cooldown = cost?.cooldownFrames ?? (replacedByInh ? secCards?.inheritanceCard.replacedTCooldownFrames : spec.cooldownTicks);
    const growthState = classifySkillGrowthStateV44({
      masteryId: inp.masteryId, slot, branch, unlocked, hardPoints: baseRk, effectiveLevel: effRk, replacedTSlotActive: replacedByInh,
    });
    const aura = inp.masteryId === '5C' && slot === 'U' ? get5CAuraCardStateV47(unlocked, effRk) : null;
    const actBadge = !unlocked
      ? ACTIVATION_BADGES_V44.locked
      : slot === 'U' && (!aura || aura.active) ? ACTIVATION_BADGES_V44.passive_active : ACTIVATION_BADGES_V44.equipped_ready;
    const rkCapWarn = unlocked && rawRk >= limits.maxEffectiveSkillLevel
      ? `<span data-v43-overflow-badge="skill_slot_${slot}" class="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-500/75 bg-amber-950/65 text-amber-300 text-[11px] mono-num font-semibold">已到40级上限(+${Math.max(0, rawRk - limits.maxEffectiveSkillLevel)})</span>`
      : '';

    const regCanonicalName = resolveCanonicalMasterySlotNameV47(inp.masteryId, slot);
    const name = inp.activeBrProf?.skillNames?.[slot] ?? (regCanonicalName || spec.name);

    let takeoverBanner = '';
    if (slot === 'T' && unlocked && (replacedByInh || hasSac)) {
      if (hasSac) {
        takeoverBanner = `<div data-v44-t-takeover-banner="sacrifice" class="p-2 rounded bg-sky-950/65 border border-sky-400/75 text-xs text-sky-100">
          <strong>当前战斗 [5] 槽已由［主动骸骨献祭］接管（原技能效果已停用）</strong> · 当前 ${effRk} 级
        </div>`;
      } else if (repInh && secCards) {
        const mod = computeReplacedTacticalSlotModifiersV44(baseRk);
        const repName = secCards.inheritanceCard.selected?.label ?? repInh.choiceId;
        const repLv = secCards.inheritanceCard.effectiveLevel;
        takeoverBanner = `<div data-v44-t-takeover-banner="${esc(repInh.choiceId)}" class="p-2 rounded bg-sky-950/65 border border-sky-400/75 text-xs text-sky-100">
          <strong>当前战斗 [5] 槽已由［${esc(repName)}］接管（原技能效果已停用）</strong> · 替换技 ${repLv} 级 · 原槽已投入仍提供 +${Math.round((mod.tacticalHardMult - 1) * 100)}% 伤害 / -${Math.round(mod.tacticalCdr * 100)}% 冷却
        </div>`;
      }
    }

    const skEmblem = inp.getEmblemUri(idx);
    const disablePriBtn = inp.sl?.allocationReview || !unlocked || inp.pools.unspentPrimary < 1 || baseRk >= maxCap;
    const allocAttrs = extra ? `data-alloc-v2-skill="${esc(spec.id)}" data-alloc-v2-route="${esc(inp.curDoc)}"` : `data-alloc-skill="pri" data-skill-idx="${idx}"`;
    const fullDescription = inp.activeBrProf && slot === 'Q' ? `${guide.Q} ${guide[inp.activeBrProf.branch]}` : guide[slot];
    const preview = buildSlotPointPreviewV43(inp.evalCtxV43, slot, effRk, Math.max(0, maxCap - baseRk));
    const growthPct = `${Number((skillLevelGrowthMultiplierV4(effRk) * 100).toFixed(1))}%`;
    const btn1Cls = growthState.buttonTone === 'muted'
      ? 'ruin-btn px-2.5 py-1 text-xs text-[#9C907E] opacity-75 disabled:opacity-25 disabled:cursor-not-allowed'
      : 'ruin-btn-ember px-2.5 py-1 text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed';

    const costChip = aura?.cost ?? `法力 ${manaCost}${cooldown ? ` · 冷却 ${formatFramesToPlayerSecondsV47(cooldown)}` : ''}`;
    const purposeLine = aura?.purpose ?? buildCompactPurposeLineV47(inp.masteryId, slot, branch, effRk);
    const effectLabel = slot === 'T' && (replacedByInh || hasSac) ? '原技能（已停用）' : aura && !aura.active ? '开启后预览' : '当前效果';
    const nextDeltaLine = buildCompactNextDeltaV47(inp.masteryId, slot, branch, unlocked, effRk, nextEffRk, growthState.summaryZh, preview.atPlus1);
    const disableReason = !unlocked
      ? `主专精再投 ${required - inp.priSum} 点开放`
      : baseRk >= maxCap
        ? '已达投入上限'
        : inp.sl?.allocationReview
          ? '请先确认旧档配点'
          : inp.pools.unspentPrimary < 1
            ? '可用点 0'
            : growthState.state === 'base_full_effect'
              ? '基础已满效'
              : '';

    return `
      <div data-v44-pri-slot-card="${slot}" class="p-3 bg-[#13100D] border border-[#4A3C29] flex flex-col justify-between space-y-2">
        <div class="space-y-1.5">
          ${takeoverBanner}
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-2 min-w-0">
              ${skEmblem ? `<span class="w-8 h-8 rounded bg-black/80 border ${unlocked ? 'border-amber-600/60' : 'border-stone-800'} flex items-center justify-center shrink-0"><img src="${skEmblem}" alt="" class="w-7 h-7 object-contain" style="${inp.isPixelTier ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
              <div>
                <div class="text-[11px] text-[#D6AC61] font-semibold">${esc(SLOT_HEADLINE_ROLE_ZH_V47[slot])} · ${esc(skillRoles[inp.masteryId][slot])}</div>
                <div class="text-sm font-bold text-[#EAD7B7]">${esc(name)}</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1 shrink-0">
              ${renderStatusBadgeHtmlV44(actBadge)}
              <button type="button" data-v44-open-codex-term="${esc(name)}" data-v44-codex-origin="角色专精面板" class="px-1.5 py-0.5 ruin-btn text-[11px] text-[#D6AC61]">📖 圣典</button>
            </div>
          </div>

          <div class="text-xs text-[#C8BBA5] mono-num flex flex-wrap items-center justify-between gap-1">
            <span>已投入 <strong>${baseRk}/${maxCap}</strong> 点${bonus > 0 ? ` · 额外 <strong>+${bonus}</strong> 级` : ''} · 当前 <strong class="text-emerald-300">${unlocked ? effRk : 0} 级</strong></span>
            <span>${esc(costChip)}</span>
          </div>

          <p class="text-xs text-[#D8C7AB] leading-snug">${esc(purposeLine)} <span class="mono-num text-amber-200/95">${effectLabel}：${esc((preview.atCur || '').slice(0, 58))}</span></p>

          <div data-v44-growth-state="${growthState.state}" class="px-2 py-1.5 rounded bg-[#0E0C0A] border border-[#32271B] text-xs flex flex-wrap items-center justify-between gap-1 mono-num">
            <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${growthBadgeClsV44(growthState.state)}">${esc(growthState.badgeZh)}</span>
            <span class="text-emerald-300 flex-1 min-w-0">${esc(nextDeltaLine)}</span>
            ${rkCapWarn}
          </div>

          <details data-detail-key="skill:${esc(spec.id)}" class="text-xs text-[#B8A586]">
            <summary class="cursor-pointer select-none hover:text-amber-200">查看完整效果与公式详情</summary>
            <div class="pt-1.5 space-y-1 mono-num">
              <div class="text-[#E9D8B7]">${slot === 'Q' ? '★主加优先 · ' : slot === 'T' ? '◆5/10/15阶 · ' : ''}${esc(growthState.summaryZh)}</div>
              <div>${esc(fullDescription)}</div>
              <div class="text-amber-100">${effectLabel}(${unlocked ? `${effRk}级` : '1级'}): ${esc(preview.atCur)}</div>
              <div class="text-emerald-300">+1点(${nextEffRk}级): ${esc(preview.atPlus1)}</div>
              <div class="text-sky-300">+2点(${Math.min(limits.maxEffectiveSkillLevel, effRk + 2)}级): ${esc(preview.atPlus2)}</div>
              <div>元素：${Object.keys(spec.baseDamageWeights).map((e) => inp.elementNamesCn[e] || e).join(' / ')} · 基础动作 ${formatFramesToPlayerSecondsV47(spec.baseFrames, { includeExactFramesInParens: true })} · 等级倍率 ${growthPct}（固定零抗目标基准）</div>
            </div>
          </details>
        </div>

        <div class="flex items-center justify-between pt-1.5 border-t border-[#241E18] mono-num">
          <span class="text-xs text-[#B8A586]">${esc(disableReason)}</span>
          <div class="flex items-center gap-1.5">
            <button type="button" ${allocAttrs} data-alloc-amt="1" ${disablePriBtn ? 'disabled' : ''} class="${btn1Cls}">投入 1 点</button>
            <button type="button" ${allocAttrs} data-alloc-amt="5" ${disablePriBtn || inp.pools.unspentPrimary < 5 || baseRk + 5 > maxCap ? 'disabled' : ''} class="ruin-btn px-2 py-1 text-xs disabled:opacity-25 disabled:cursor-not-allowed">+5</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  replaceHtmlPreservingDetails(document.getElementById('primarySkillTreeGrid'), html);
}

function renderElementShareBarHtml(shares: Readonly<Record<ElementV4, number>>): string {
  const active = V4_ELEMENTS.filter((e) => shares[e] > 0);
  if (active.length === 0) return '';
  return `
    <div class="space-y-1">
      <div class="flex items-center justify-between text-[11px] text-[#B8A992]">
        <span>主攻最终元素构成</span>
        <span class="mono-num text-[#E9D8B7]">${active.map((e) => `${ELEM_ZH_V44[e]} ${shares[e]}%`).join(' · ')}</span>
      </div>
      <div class="w-full h-2 rounded bg-black/80 border border-[#2F261C] overflow-hidden flex">
        ${active.map((e) => `<div class="${ELEM_BAR_CLS_V44[e]} h-full" style="width:${shares[e]}%"></div>`).join('')}
      </div>
    </div>
  `;
}

export function renderSecondaryFourCardsDomV44(params: {
  readonly sl: any;
  readonly b: any;
  readonly pools: any;
  readonly isExpertiseMode: boolean;
  readonly keystoneTitleZh: string;
  readonly keystoneEffectZh: string;
  readonly inhChoicesV2: readonly any[];
}): void {
  const liveCtx = resolveMasteryContextV44(params.sl);
  if (!liveCtx) return;
  const proj: SecondaryFourCardsProjectionV44 = evaluateSecondaryFourCardsV44({
    compileInput: liveCtx.compileInput,
    commandPerm: liveCtx.snap?.commandPerm ?? 0,
    armorPerm: liveCtx.snap?.liveArmor ?? 360,
    keystoneTitleZh: params.keystoneTitleZh,
    keystoneEffectZh: params.keystoneEffectZh,
  });

  const statusCard = document.getElementById('secManifestStatusCard');
  if (statusCard) {
    const showSac = params.sl?.primaryMastery === 'necrotic_artifice' && params.b?.doctrine === 'A';
    const showWolf = params.sl?.primaryMastery === 'valkyrie_ranger' && params.sl?.secondaryMastery === 'primal_druid' && !params.isExpertiseMode;
    const wolfReady = proj.keystoneCard.hardPoints >= 5 && params.pools.totalPrimaryHard >= 10;
    renderSafeHtml(statusCard, `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="space-y-0.5"><div class="text-[#D8C7AB]">副专精能力：<strong>共鸣 · 转化 · 传承 · 基石</strong>（栏内更换自动保留已投点数，无需重置）</div><div class="text-[11px] text-[#B8A992]">路线指引：<strong class="text-amber-200">本职精研</strong> = 强化自身循环与本职韧性 ｜ <strong class="text-sky-200">跨职双修</strong> = 借用副职业招牌能力并解锁双职业联动终极被动</div></div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${showSac ? `<button type="button" class="ruin-btn px-2.5 py-1 text-xs" data-sec-choice="sacrifice" aria-pressed="${!!params.b.sacrifice}">战术槽替换：${params.b.sacrifice ? '● 主动骸骨献祭' : '○ 白骨重铸'}</button>` : ''}
          ${showWolf ? (wolfReady ? `<button type="button" class="ruin-btn px-2.5 py-1 text-xs" data-sec-choice="singleWolf" aria-pressed="${!!params.b.singleWolf}">孤狼契约（基石≥5点）：${params.b.singleWolf ? '● 已启用' : '○ 未启用'}</button>` : `<button type="button" disabled class="ruin-btn px-2.5 py-1 text-xs opacity-50 cursor-not-allowed" title="需主专精≥10点且基石投入≥5点解锁">🔒 孤狼契约（基石 ${proj.keystoneCard.hardPoints}/5点）</button>`) : ''}
          <button type="button" data-goto-codex-tab="masteries" class="ruin-btn px-2.5 py-1 text-xs text-[#D6AC61]">查阅圣典双专精规则 →</button>
        </div>
      </div>
    `);
  }

  const grid = document.getElementById('secondarySkillTreeGrid');
  if (!grid) return;

  const lv = Number(params.sl?.level || 1);
  const canAllocBase = !params.sl?.allocationReview && lv >= 10 && params.pools.unspentSecondary >= 1;
  const secReason = params.sl?.allocationReview ? '路线复核锁定中（请在上方确认或取消复核）' : lv < 10 ? `角色 ${lv}/10 级开放` : params.pools.unspentSecondary < 1 ? '可用副专精点 0' : '';
  const allocBtns = (idx: number, rk: number) => {
    const dis1 = !canAllocBase || rk >= 15;
    const dis5 = dis1 || params.pools.unspentSecondary < 5 || rk > 10;
    return `<div class="flex items-center gap-1.5 mono-num">
      <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="1" ${dis1 ? 'disabled' : ''} class="ruin-btn-ember px-2.5 py-1 text-xs font-bold disabled:opacity-25">投入 1 点</button>
      <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="5" ${dis5 ? 'disabled' : ''} class="ruin-btn px-2 py-1 text-xs disabled:opacity-25">+5</button>
    </div>`;
  };

  const rc = proj.resonanceCard;
  const card1 = `
    <div data-v44-sec-card="resonance" class="p-3 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="text-sm font-bold text-[#F3DFB9]">◆ 共鸣 · 常驻属性加成（3 选 1）</div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">已投入 ${rc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(rc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-1.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-amber-200">${SELECTION_MARKERS_V44.current}：${esc(rc.selected?.label ?? '未选择共鸣')}</span>
            <button type="button" data-v44-open-sec-diff="resonance" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">更换 ▾</button>
          </div>
          <div class="text-[#D8C7AB]">${rc.activeBenefitLines.length > 0 ? rc.activeBenefitLines.map(esc).join(' · ') : (rc.nextPointGainLines.length > 0 ? `当前 0 点未激活 · 投 1 点即获：${rc.nextPointGainLines.slice(0, 3).map(esc).join(' · ')}` : '当前 0 点未激活（投入 1 点立即生效）')}</div>
          ${rc.hardPoints > 0 && rc.nextPointGainLines.length > 0 ? `<div class="text-[11px] text-emerald-300/90 pt-1 border-t border-[#221B14]">下一级（${rc.hardPoints + 1}点）：${rc.nextPointGainLines.slice(0, 3).map(esc).join(' · ')}</div>` : ''}
        </div>
      </div>
      <div class="flex items-center justify-between pt-1.5 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">${esc(rkReasonOrHint(rc.hardPoints, secReason, '3 选 1 被动强化'))}</span>
        ${allocBtns(0, rc.hardPoints)}
      </div>
    </div>
  `;

  const tc = proj.transmutationCard;
  const c1Label = tc.channel1.channel ? channelText(tc.channel1.channel, tc.channel1.allocatedPoints || undefined) : '未选择通道';
  const c2Label = tc.channel2?.channel ? channelText(tc.channel2.channel, tc.channel2.allocatedPoints || undefined) : '未选择第二通道';
  const canDual = canRouteHaveSecondTransmuteChannelV47(liveCtx.compileInput.build, tc.choices.length);
  const card2 = `
    <div data-v44-sec-card="transmutation" class="p-3 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="text-sm font-bold text-[#F3DFB9]">◆ 转化 · 伤害转元素与属性折算</div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">已投入 ${tc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(tc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-2 text-xs">
          ${renderElementShareBarHtml(tc.mainSlotElementSharesPct)}
          <div class="space-y-1 pt-1 border-t border-[#221B14]">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-semibold text-amber-200">通道一（${tc.channel1.allocatedPoints}点）：${esc(c1Label)}</span>
              ${tc.choices.length > 1 ? `<button type="button" data-v44-open-sec-diff="transmute1" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">更换 ▾</button>` : ''}
            </div>
            <div class="text-[#D8C7AB]">${esc(tc.channel1.summaryLineZh)}</div>
          </div>
          ${!canDual ? `<div class="text-[11px] text-[#9C907E] pt-1 border-t border-[#221B14]">本路线固定为单通道，全部已投入点数集中作用于通道一</div>` : tc.dualUnlocked && tc.channel2 ? `
            <div class="space-y-1 pt-1.5 border-t border-[#221B14]">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="font-semibold text-sky-200">通道二（${tc.channel2.allocatedPoints}点）：${esc(c2Label)} ${renderStatusBadgeHtmlV44(tc.channel2.badge)}</span>
                <div class="flex items-center gap-1">
                  <button type="button" class="px-2 py-0.5 ruin-btn text-xs mono-num" data-sec-choice="minus">−1</button>
                  <button type="button" class="px-2 py-0.5 ruin-btn text-xs mono-num" data-sec-choice="plus">+1</button>
                  <button type="button" data-v44-open-sec-diff="transmute2" class="px-2 py-0.5 ruin-btn text-xs text-[#D6AC61]">更换 ▾</button>
                </div>
              </div>
              <div class="text-[#C8BBA5]">${esc(tc.channel2.summaryLineZh)}</div>
            </div>
          ` : `<div class="text-[11px] text-[#9C907E] pt-1 border-t border-[#221B14]">转化栏再投 ${Math.max(0, 10 - tc.hardPoints)} 点（满 10 点）开放第二转化通道配比</div>`}
        </div>
      </div>
      <div class="flex items-center justify-between pt-1.5 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">${esc(rkReasonOrHint(tc.hardPoints, secReason, '分配总数不超过本栏已投入点数'))}</span>
        ${allocBtns(1, tc.hardPoints)}
      </div>
    </div>
  `;

  const ic = proj.inheritanceCard;
  const lampsHtml = ic.milestoneLamps.map((m) =>
    `<span data-v44-inh-lamp="${m.tier}" data-lit="${m.lit ? '1' : '0'}" class="px-2 py-0.5 rounded border mono-num text-[11px] font-bold ${m.lit ? 'border-amber-400 bg-amber-950/80 text-amber-200' : 'border-stone-700 bg-stone-900/70 text-stone-500'}">${m.lit ? '◆' : '◇'}${m.tier}</span>`,
  ).join('<span class="text-stone-600">━</span>');
  const inhPills = params.inhChoicesV2.map((ch: any) => {
    const isOn = ic.selected?.choiceId === ch.id;
    return `<button type="button" data-switch-sec-inh="${esc(ch.id)}" class="px-2 py-0.5 rounded border text-xs transition ${isOn ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0] font-semibold' : 'bg-[#14110D] border-[#3A3024] text-[#A9987E] hover:border-amber-600/70'}">${isOn ? '● ' : '○ '}${esc(ch.label)}</button>`;
  }).join('');
  const card3 = `
    <div data-v44-sec-card="inheritance" class="p-3 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="text-sm font-bold text-[#F3DFB9]">◆ 传承 · 向副职业借一招招牌能力</div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">已投入 ${ic.hardPoints}/15${ic.softBonus > 0 ? ` · 额外 +${ic.softBonus} → 当前 ${ic.effectiveLevel}级` : ''}</span>
            ${renderStatusBadgeHtmlV44(ic.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-1.5 py-0.5 rounded border text-[11px] font-semibold ${ic.formLabelZh.startsWith('主动') ? 'bg-sky-950/85 border-sky-400/80 text-sky-100' : ic.formLabelZh.startsWith('被动') ? 'bg-violet-950/80 border-violet-400/75 text-violet-100' : 'bg-emerald-950/80 border-emerald-500/75 text-emerald-100'}">${esc(ic.formLabelZh)}</span>
              <span class="font-semibold text-amber-200">当前传承：${esc(ic.selected?.label ?? '未选择')}</span>
              ${ic.previewCooldownSec !== null ? `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-600/60 text-amber-200 mono-num text-[11px]">⏱ 冷却 ${ic.previewCooldownSec}s</span>` : ''}
            </div>
            <button type="button" data-v44-open-sec-diff="inheritance" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">对比更换 ▾</button>
          </div>
          <div class="text-[#D8C7AB]">${esc(ic.summaryLineZh)}</div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#221B14]">
            <div class="inline-flex items-center gap-1">${lampsHtml}</div>
            <span class="text-[11px] text-[#B8A992]">${ic.pointsToNextTier !== null ? `再投 ${ic.pointsToNextTier} 点升至下一档` : '四档强化已满'}</span>
          </div>
          <div class="text-[11px] text-[#9C907E]">${esc(ic.milestoneGuideZh)}</div>
          ${inhPills ? `<div class="flex flex-wrap gap-1.5 pt-1 border-t border-[#221B14]">${inhPills}</div>` : ''}
        </div>
      </div>
      <div class="flex items-center justify-between pt-1.5 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">${esc(rkReasonOrHint(ic.hardPoints, secReason, '额外等级仅放大当前等级，不替代投入门槛'))}</span>
        ${allocBtns(2, ic.hardPoints)}
      </div>
    </div>
  `;

  const kc = proj.keystoneCard;
  const card4 = `
    <div data-v44-sec-card="keystone" class="p-3 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="text-sm font-bold text-[#F3DFB9]">◆ 基石 · 主副职业联动终极被动</div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">已投入 ${kc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(kc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-1.5 text-xs">
          <div class="font-semibold text-amber-200">${esc(kc.titleZh)}</div>
          <div class="text-[#D8C7AB] leading-snug">${esc(kc.effectSummaryZh)}</div>
          <div data-v44-keystone-deficit="1" class="pt-1 border-t border-[#221B14] font-semibold ${kc.deficit.active ? 'text-emerald-300' : 'text-amber-300'}">
            解锁条件（主专精≥10 · 副专精合计≥6 · 基石≥1）：${esc(kc.deficit.summaryZh)}
          </div>
        </div>
      </div>
      <div class="flex items-center justify-between pt-1.5 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">${esc(rkReasonOrHint(kc.hardPoints, secReason, '每点提升基石效果 (+2.5%～+3.0%)'))}</span>
        ${allocBtns(3, kc.hardPoints)}
      </div>
    </div>
  `;

  replaceHtmlPreservingDetails(grid, card1 + card2 + card3 + card4);
}

function rkReasonOrHint(rk: number, secReason: string, fallback: string): string {
  if (rk >= 15) return '已达本栏上限';
  return secReason || fallback;
}

function renderDiffBoxHtmlV44(diff: SwitchDiffViewV44): string {
  const note = diff.isZeroPointPreview
    ? '当前该栏已投入 0 点（下方按假设投入 5 点预览差异；切换后仍为 0 点，不消耗点数）：'
    : `保留当前已投入 ${diff.preservedHardPoints} 点直接切换（无需重置配点），前后差异：`;
  return `
    <div class="text-xs text-[#C8BBA5]">${esc(note)}</div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
      <div class="p-2.5 bg-[#1B1110] border border-red-800/60 space-y-1">
        <div class="font-bold text-rose-300">🔻 失去属性</div>
        ${diff.lostLines.length > 0 ? diff.lostLines.map((l) => `<div class="text-rose-100/90">• ${esc(l)}</div>`).join('') : '<div class="text-stone-400">无失去项（当前未生效或同项）</div>'}
      </div>
      <div class="p-2.5 bg-[#101913] border border-emerald-800/60 space-y-1">
        <div class="font-bold text-emerald-300">🔺 获得属性</div>
        ${diff.gainedLines.length > 0 ? diff.gainedLines.map((l) => `<div class="text-emerald-100/95">• ${esc(l)}</div>`).join('') : '<div class="text-stone-400">与当前配置一致</div>'}
      </div>
    </div>
  `;
}

export function openOrRefreshSecSwitchDiffModalV44(
  sl: any,
  mode: SecDiffModalModeV44,
  candidateOverride?: string,
): void {
  const modal = document.getElementById('v44SecSwitchDiffModal');
  const titleEl = document.getElementById('v44SecSwitchDiffTitle');
  const listEl = document.getElementById('v44SecSwitchCandidateList');
  const diffEl = document.getElementById('v44SecSwitchBeforeAfterBox');
  const liveCtx = resolveMasteryContextV44(sl);
  if (!modal || !titleEl || !listEl || !diffEl || !liveCtx) return;

  const proj = evaluateSecondaryFourCardsV44({ compileInput: liveCtx.compileInput });
  const build = liveCtx.compileInput.build;
  const permMap = buildPermStatSnapshotV43(build, liveCtx.snap?.commandPerm ?? 0, liveCtx.snap?.liveArmor ?? 360);
  modalStateV44.mode = mode;

  if (mode === 'resonance') {
    const curId = proj.resonanceCard.selected?.choiceId ?? proj.resonanceCard.choices[0]?.choiceId ?? '';
    const candId = candidateOverride ?? proj.resonanceCard.choices.find((c) => c.choiceId !== curId)?.choiceId ?? curId;
    modalStateV44.candidateId = candId;
    titleEl.textContent = `更换共鸣 · 被动强化（已投入 ${build.secondaryPoints.r} 点保留）`;
    renderSafeHtml(listEl, proj.resonanceCard.choices.map((c) => {
      const isCur = c.choiceId === curId;
      const isSel = c.choiceId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.choiceId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(c.label)}</span>
        <span class="text-[11px] text-[#9C907E]">${isSel ? '预览对比中' : '点击查看对比'}</span>
      </button>`;
    }).join(''));
    renderSafeHtml(diffEl, renderDiffBoxHtmlV44(evaluateResonanceSwitchDiffV44(proj.resonanceCard.selected?.choiceId, candId, build.secondaryPoints.r)));
  } else if (mode === 'transmute1' || mode === 'transmute2') {
    const c1Id = proj.transmutationCard.channel1.channel?.channelId ?? '';
    const pool = mode === 'transmute2' ? proj.transmutationCard.choices.filter((c) => c.channelId !== c1Id) : proj.transmutationCard.choices;
    const curCh = mode === 'transmute2' ? proj.transmutationCard.channel2?.channel ?? undefined : proj.transmutationCard.channel1.channel ?? undefined;
    const curId = curCh?.channelId ?? pool[0]?.channelId ?? '';
    const candId = candidateOverride ?? pool.find((c) => c.channelId !== curId)?.channelId ?? curId;
    modalStateV44.candidateId = candId;
    const pts = mode === 'transmute2' ? (proj.transmutationCard.channel2?.allocatedPoints ?? 1) : proj.transmutationCard.channel1.allocatedPoints;
    titleEl.textContent = `更换${mode === 'transmute2' ? '第二' : '第一'}转化通道（保留已分配点数）`;
    renderSafeHtml(listEl, pool.map((c) => {
      const isCur = c.channelId === curId;
      const isSel = c.channelId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.channelId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(channelText(c, pts || undefined))}</span>
        <span class="text-[11px] text-[#9C907E]">${c.kind === 'stage3_conversion' ? '阶段3转伤' : '属性跨界'}</span>
      </button>`;
    }).join(''));
    const candCh = pool.find((c) => c.channelId === candId) ?? pool[0];
    if (candCh) renderSafeHtml(diffEl, renderDiffBoxHtmlV44(evaluateTransmutationSwitchDiffV44(curCh, candCh, pts, permMap)));
  } else {
    const curSpec = proj.inheritanceCard.selected ?? undefined;
    const curId = curSpec?.choiceId ?? proj.inheritanceCard.choices[0]?.choiceId ?? '';
    const candId = candidateOverride ?? proj.inheritanceCard.choices.find((c) => c.choiceId !== curId)?.choiceId ?? curId;
    modalStateV44.candidateId = candId;
    titleEl.textContent = `更换传承 · 跨系额外能力（已投入 ${build.secondaryPoints.inh} 点保留）`;
    renderSafeHtml(listEl, proj.inheritanceCard.choices.map((c) => {
      const isCur = c.choiceId === curId;
      const isSel = c.choiceId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.choiceId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(c.label)}</span>
        <span class="text-[11px] text-sky-300">${c.replacesSlot === 'T' ? '接管战术槽 [5]' : '独立跨系能力'}</span>
      </button>`;
    }).join(''));
    const candSpec = proj.inheritanceCard.choices.find((c) => c.choiceId === candId) ?? proj.inheritanceCard.choices[0];
    if (candSpec) {
      renderSafeHtml(diffEl, renderDiffBoxHtmlV44(
        evaluateInheritanceSwitchDiffV44(curSpec, candSpec, build.secondaryPoints.inh, liveCtx.snap?.softSkills.inheritanceSpecificSoft ?? 0, build.primaryPoints.T),
      ));
    }
  }
  modal.classList.remove('hidden');
}

export function closeSecSwitchDiffModalV44(): void {
  modalStateV44.mode = null;
  modalStateV44.candidateId = null;
  document.getElementById('v44SecSwitchDiffModal')?.classList.add('hidden');
}

export function readPendingSecSwitchSelectionV44(): Readonly<SecDiffModalStateV44> {
  return { mode: modalStateV44.mode, candidateId: modalStateV44.candidateId };
}
