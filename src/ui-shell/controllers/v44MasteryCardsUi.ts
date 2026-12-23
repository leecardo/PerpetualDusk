/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Mastery Dual-Tab Header, Primary 5-State Growth Cards,
 * Secondary 4-in-1 Capability Cards (Dual-Class & Class-Expertise), and Before/After Switch Diff Modal.
 */

import {
  ACTIVATION_BADGES_V44,
  ACTIVE_SACRIFICE_REPLACEMENT_ID_2A,
  buildPermStatSnapshotV43,
  classifySkillGrowthStateV44,
  computeReplacedTacticalSlotModifiersV44,
  ELEM_ZH_V44,
  evaluateInheritanceSwitchDiffV44,
  evaluateResonanceSwitchDiffV44,
  evaluateSecondaryFourCardsV44,
  evaluateTransmutationSwitchDiffV44,
  resolveActiveInheritedTSlotMetaV44,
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
import { replaceHtmlPreservingDetails } from './detailsState';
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

const SLOT_HEADLINE_ROLE_ZH_V44: Readonly<Record<PrimarySlotIdV4, string>> = {
  P: '起手技能 [6]',
  Q: '核心输出 [7]',
  T: '战术技能 [5]',
  U: '终极强化 [8]',
};

function growthBadgeClsV44(state: string): string {
  if (state === 'continuous_growth') return 'border-emerald-500/75 bg-emerald-950/60 text-emerald-200';
  if (state === 'interval_growth') return 'border-sky-500/75 bg-sky-950/60 text-sky-200';
  if (state === 'milestone_growth') return 'border-amber-500/75 bg-amber-950/60 text-amber-200';
  if (state === 'base_full_effect') return 'border-[#4A3E31] bg-[#1C1814] text-[#B8A992]';
  return 'border-stone-700 bg-stone-900/80 text-stone-400';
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
  const modeBadge = params.isExpertiseMode ? '本职专精深造' : `异职双专精 · ${params.secHeaderNameZh}`;

  const teasers: string[] = [];
  if (priSum < 4) teasers.push(`主系再投 ${4 - priSum} 点开 [5] 战术技能`);
  else if (priSum < 6) teasers.push(`主系再投 ${6 - priSum} 点开 [8] 终极强化`);
  else if (priSum < 10) teasers.push(`主系再投 ${10 - priSum} 点开流派左右分支`);
  else if (priSum < 30) teasers.push(`主系进度 ${priSum}/30 点解锁流派觉醒`);
  else teasers.push('✓ 主专精 30 点流派觉醒已激活');
  if (lv < 10) teasers.push(`角色 Lv.${lv}/10 开放副专精能力`);
  else if (tPts < 10) teasers.push(`转化栏 ${tPts}/10 点解锁第二转化通道`);
  else teasers.push('✓ 双转化通道配比已开放');

  bar.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-bold text-[#F3DFB9]">主修：${esc(params.primaryTitleZh)}</span>
        <span class="px-2 py-0.5 rounded bg-[#1D1812] border border-[#59462F] text-xs text-amber-200">${esc(modeBadge)}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2 mono-num text-xs">
        <span class="px-2.5 py-1 bg-[#1B1814] border border-[#4A3C29] text-[#E9D8B7]">剩余主专精点 <strong class="text-[#D6AC61]">${params.pools.unspentPrimary}</strong> <span class="text-[#9C907E]">(已投 ${priSum}/${params.pools.maxPrimaryPoints} · 终身上限 65)</span></span>
        <span class="px-2.5 py-1 bg-[#1B1814] border border-[#4A3C29] text-[#E9D8B7]">剩余副专精点 <strong class="text-[#D6AC61]">${params.pools.unspentSecondary}</strong> <span class="text-[#9C907E]">(已投 ${secSum}/${params.pools.maxSecondaryPoints} · 终身上限 35)</span></span>
      </div>
    </div>
    <div class="text-xs text-[#B8A992] flex flex-wrap items-center justify-between gap-2">
      <span>渐进解锁：${esc(teasers.join(' ｜ '))}</span>
      <span class="text-[11px] text-[#9C907E]">手动投入决定解锁与里程碑；装备加成放大实际等级（上限 Lv.40）</span>
    </div>
  `;
}

export interface PrimaryCardRenderInputV44 {
  readonly sl: any;
  readonly curDoc: string;
  readonly masteryId: MasteryIdV4;
  readonly activeBrProf: any;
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
  const liveCtx = resolveLiveCompileInputAndSnapV44(inp.sl);
  const build = liveCtx?.compileInput.build;
  const repInh = build ? resolveActiveInheritedTSlotMetaV44(build) : undefined;
  const hasSac = Boolean(inp.sl?.charBuild?.sacrifice) && inp.masteryId === '2A';
  const secCards = liveCtx ? evaluateSecondaryFourCardsV44({ compileInput: liveCtx.compileInput }) : null;
  const guide = skillGuide[inp.masteryId];

  const loopEl = document.getElementById('v44PrimaryLoopFormulaLine');
  if (loopEl) {
    const pName = inp.activeBrProf?.skillNames?.P ?? inp.priEntries[0]?.spec.name ?? '起手技';
    const qName = inp.activeBrProf?.skillNames?.Q ?? inp.priEntries[1]?.spec.name ?? '核心主攻';
    loopEl.textContent = `流派循环：先以［${pName}］铺场/蓄能并凑 5/10/15 硬点协同 → 主力释放［${qName}］输出`;
  }

  const html = inp.priEntries.map(({ slot, idx, spec, role }) => {
    const extra = inp.curDoc === 'C' && (slot === 'Q' || slot === 'U');
    const baseRk = inp.evalCtxV43.hardRanks[slot];
    const maxCap = limits.slotCaps[slot];
    const required = limits.slotUnlockHardPoints[slot];
    const unlocked = inp.priSum >= required;
    const bonus = inp.gearBonus + Math.max(0, Math.floor(Number(inp.st?.v41_slot_soft?.[slot] || 0)));
    const rawRk = 1 + baseRk + bonus;
    const effRk = Math.min(limits.maxEffectiveSkillLevel, rawRk);
    const replacedByInh = slot === 'T' && Boolean(repInh) && !hasSac;
    const growthState = classifySkillGrowthStateV44({
      masteryId: inp.masteryId,
      slot,
      branch: inp.activeBrProf?.branch ?? 'none',
      unlocked,
      hardPoints: baseRk,
      effectiveLevel: effRk,
      replacedTSlotActive: replacedByInh,
    });
    const actBadge = !unlocked
      ? ACTIVATION_BADGES_V44.locked
      : slot === 'U' ? ACTIVATION_BADGES_V44.passive_active : ACTIVATION_BADGES_V44.equipped_ready;
    const rkCapWarn = unlocked && rawRk >= limits.maxEffectiveSkillLevel
      ? `<span data-v43-overflow-badge="skill_slot_${slot}" class="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-500/75 bg-amber-950/65 text-amber-300 text-[11px] mono-num font-semibold">⚠ 主技能[${slot}槽]：已达上限 (有效 Lv.${limits.maxEffectiveSkillLevel} / 溢出 +${Math.max(0, rawRk - limits.maxEffectiveSkillLevel)}级)</span>`
      : '';

    let takeoverBanner = '';
    if (slot === 'T' && unlocked && (replacedByInh || hasSac)) {
      if (hasSac) {
        takeoverBanner = `<div data-v44-t-takeover-banner="sacrifice" class="p-2 rounded bg-sky-950/65 border border-sky-400/75 text-xs text-sky-100 space-y-0.5">
          <div class="font-bold">当前战斗 [5] 槽已由［主动骸骨献祭］接管（原技能效果已停用）</div>
          <div class="text-[11px] text-sky-200/90 mono-num">献祭实际等级 Lv.${effRk} · 基础冷却 150F</div>
        </div>`;
      } else if (repInh && secCards) {
        const mod = computeReplacedTacticalSlotModifiersV44(baseRk);
        const repName = secCards.inheritanceCard.selected?.label ?? repInh.choiceId;
        const repLv = secCards.inheritanceCard.effectiveLevel;
        const repCd = secCards.inheritanceCard.replacedTCooldownFrames ?? repInh.baseCooldownFrames;
        takeoverBanner = `<div data-v44-t-takeover-banner="${esc(repInh.choiceId)}" class="p-2 rounded bg-sky-950/65 border border-sky-400/75 text-xs text-sky-100 space-y-0.5">
          <div class="font-bold">当前战斗 [5] 槽已由［${esc(repName)}］接管（原技能效果已停用）</div>
          <div class="text-[11px] text-sky-200/90 mono-num">替换技实际等级 Lv.${repLv}（读副系传承栏）· 当前冷却 ${repCd}F · 主系[5]手动点赋予 +${Math.round((mod.tacticalHardMult - 1) * 100)}% 独立倍率 / -${Math.round(mod.tacticalCdr * 100)}% 冷却</div>
        </div>`;
      }
    }

    const skEmblem = inp.getEmblemUri(idx);
    const name = inp.activeBrProf?.skillNames?.[slot] ?? spec.name;
    const disablePriBtn = inp.sl?.allocationReview || !unlocked || inp.pools.unspentPrimary < 1 || baseRk >= maxCap;
    const allocAttrs = extra ? `data-alloc-v2-skill="${esc(spec.id)}" data-alloc-v2-route="${esc(inp.curDoc)}"` : `data-alloc-skill="pri" data-skill-idx="${idx}"`;
    const description = inp.activeBrProf && slot === 'Q' ? `${guide.Q} ${guide[inp.activeBrProf.branch]}` : guide[slot];
    const preview = buildSlotPointPreviewV43(inp.evalCtxV43, slot, effRk, Math.max(0, maxCap - baseRk));
    const growthPct = `${Number((skillLevelGrowthMultiplierV4(effRk) * 100).toFixed(1))}%`;
    const btn1Cls = growthState.buttonTone === 'muted'
      ? 'ruin-btn px-2.5 py-1 text-xs text-[#9C907E] opacity-70 disabled:opacity-25 disabled:cursor-not-allowed'
      : 'ruin-btn-ember px-2.5 py-1 text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed';

    return `
      <div data-v44-pri-slot-card="${slot}" class="p-3.5 bg-[#13100D] border border-[#4A3C29] flex flex-col justify-between space-y-2.5">
        <div class="space-y-1.5">
          ${takeoverBanner}
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-2 min-w-0">
              ${skEmblem ? `<span class="w-8 h-8 rounded bg-black/80 border ${unlocked ? 'border-amber-600/60' : 'border-stone-800'} flex items-center justify-center shrink-0"><img src="${skEmblem}" alt="" class="w-7 h-7 object-contain" style="${inp.isPixelTier ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
              <div>
                <div class="text-[11px] text-[#D6AC61] font-semibold">${esc(SLOT_HEADLINE_ROLE_ZH_V44[slot])} · ${esc(role)}</div>
                <div class="text-sm font-bold text-[#EAD7B7]">${esc(name)}</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1 shrink-0">
              ${renderStatusBadgeHtmlV44(actBadge)}
              <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${preview.allocTone}">${esc(preview.allocBadge)}</span>
              <button type="button" data-v44-open-codex-term="${esc(name)}" data-v44-codex-origin="角色专精面板" class="px-1.5 py-0.5 ruin-btn text-[11px] text-[#D6AC61]" title="在先驱圣典中查阅该技能机制并返回原页">📖 圣典</button>
            </div>
          </div>

          <p class="text-sm text-[#D8C7AB] leading-snug"><strong class="text-amber-200">${esc(skillRoles[inp.masteryId][slot])}</strong> · ${esc(description)}</p>
          <div class="text-xs text-[#C8BBA5] mono-num flex flex-wrap items-center justify-between gap-1">
            <span>手动投入 <strong>${baseRk}/${maxCap}</strong> · 装备加成 <strong>+${bonus}</strong> · 实际等级 <strong class="text-emerald-300">Lv.${unlocked ? effRk : 0}</strong>（上限 Lv.40）</span>
            <span>魔力 ${spec.manaCost}${spec.cooldownTicks ? ` · 冷却 ${spec.cooldownTicks / 25}s` : ''}</span>
          </div>

          <div data-v44-growth-state="${growthState.state}" class="p-2 rounded bg-[#0E0C0A] border border-[#32271B] text-xs space-y-1 mono-num">
            <div class="flex flex-wrap items-center justify-between gap-1">
              <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${growthBadgeClsV44(growthState.state)}">${esc(growthState.badgeZh)}</span>
              <span class="text-[#E9D8B7]">${esc(growthState.summaryZh)}</span>
            </div>
            <div class="text-amber-100 flex flex-wrap items-center justify-between gap-1 pt-0.5 border-t border-[#221B14]">
              <span>当前(${unlocked ? `Lv.${effRk}` : '解锁1级'}): <strong>${esc(preview.atCur)}</strong></span>${rkCapWarn}
            </div>
            <div class="text-emerald-300">+1点(${Math.min(limits.maxEffectiveSkillLevel, effRk + 1)}级): ${esc(preview.atPlus1)}</div>
            <div class="text-sky-300">+2点(${Math.min(limits.maxEffectiveSkillLevel, effRk + 2)}级): ${esc(preview.atPlus2)}</div>
          </div>

          ${unlocked ? `<div class="text-xs text-emerald-300/90">技能等级 ${effRk}${bonus ? `（装备 +${bonus}，最高 ${limits.maxEffectiveSkillLevel} 级）` : ''} · 基准表倍率 ${growthPct}</div>
            <details data-detail-key="skill:${esc(spec.id)}" class="text-xs text-[#B8A586]">
              <summary class="cursor-pointer select-none hover:text-amber-200">展开动作帧与载体公式说明</summary>
              <div class="pt-1 space-y-0.5">
                <div>伤害元素：${Object.keys(spec.baseDamageWeights).map((e) => inp.elementNamesCn[e] || e).join(' / ')} · 基础动作 ${spec.baseFrames} 帧</div>
                <div>上方数值已按当前生效载体底伤、P↔Q 硬点协同与实际等级实时折算（固定目标零抗基准）。</div>
              </div>
            </details>` : ''}
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-[#241E18] mono-num">
          <span class="text-xs text-[#B8A586]">${!unlocked ? `主专精再投 ${required - inp.priSum} 点解锁` : baseRk >= maxCap ? '已达槽位上限' : inp.sl?.allocationReview ? '请先确认配点预览' : inp.pools.unspentPrimary < 1 ? '暂无剩余主专精点' : growthState.state === 'base_full_effect' ? '基础满效（防误投弱化）' : '投入手动技能点'}</span>
          <div class="flex items-center gap-1.5">
            <button type="button" ${allocAttrs} data-alloc-amt="1" ${disablePriBtn ? 'disabled' : ''} class="${btn1Cls}">+1</button>
            <button type="button" ${allocAttrs} data-alloc-amt="5" ${disablePriBtn || inp.pools.unspentPrimary < 5 || baseRk + 5 > maxCap ? 'disabled' : ''} class="ruin-btn px-2.5 py-1 text-xs disabled:opacity-25 disabled:cursor-not-allowed">+5</button>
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
        <span>当前主攻最终元素构成（阶段1技能 + 阶段2装备 + 阶段3副系）</span>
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
  const liveCtx = resolveLiveCompileInputAndSnapV44(params.sl);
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
    statusCard.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[#D8C7AB]">副专精四合一能力卡：<strong>共鸣 · 转化 · 传承 · 基石</strong>（切换选项自动保留已投点数，无需洗点）</span>
        <div class="flex flex-wrap items-center gap-1.5">
          ${showSac ? `<button type="button" class="ruin-btn px-2.5 py-1 text-xs" data-sec-choice="sacrifice" aria-pressed="${!!params.b.sacrifice}">主系[5]战术替换：${params.b.sacrifice ? '● 主动骸骨献祭' : '○ 白骨重铸'}</button>` : ''}
          ${showWolf ? `<button type="button" class="ruin-btn px-2.5 py-1 text-xs" data-sec-choice="singleWolf" aria-pressed="${!!params.b.singleWolf}">孤狼契约（基石≥5点）：${params.b.singleWolf ? '● 已启用' : '○ 未启用'}</button>` : ''}
          <button type="button" data-goto-codex-tab="masteries" class="ruin-btn px-2.5 py-1 text-xs text-[#D6AC61]">前往圣典查阅双专精百科 →</button>
        </div>
      </div>
    `;
  }

  const grid = document.getElementById('secondarySkillTreeGrid');
  if (!grid) return;

  const canAllocBase = !params.sl?.allocationReview && Number(params.sl?.level || 1) >= 10 && params.pools.unspentSecondary >= 1;
  const allocBtns = (idx: number, rk: number) => {
    const dis1 = !canAllocBase || rk >= 15;
    const dis5 = dis1 || params.pools.unspentSecondary < 5 || rk > 10;
    return `<div class="flex items-center gap-1.5 mono-num">
      <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="1" ${dis1 ? 'disabled' : ''} class="ruin-btn-ember px-2.5 py-1 text-xs font-bold disabled:opacity-25">+1</button>
      <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="5" ${dis5 ? 'disabled' : ''} class="ruin-btn px-2.5 py-1 text-xs disabled:opacity-25">+5</button>
    </div>`;
  };

  const rc = proj.resonanceCard;
  const card1 = `
    <div data-v44-sec-card="resonance" class="p-3.5 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2.5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <div class="text-sm font-bold text-[#F3DFB9]">◆ 共鸣 · 被动强化</div>
            <div class="text-[11px] text-[#9C907E]">${esc(rc.ruleTagZh)}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">手动投入 ${rc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(rc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-1.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-amber-200">${SELECTION_MARKERS_V44.current}：${esc(rc.selected?.label ?? '未选择共鸣')}</span>
            <button type="button" data-v44-open-sec-diff="resonance" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">更换 ▾</button>
          </div>
          <div class="text-[#D8C7AB]">${rc.activeBenefitLines.length > 0 ? rc.activeBenefitLines.map(esc).join(' · ') : '当前投入 0 点，不产生任何被动收益（投入 ≥1 点立即按细分乘区生效）。'}</div>
          ${rc.nextPointGainLines.length > 0 ? `<div class="text-[11px] text-emerald-300/90 pt-1 border-t border-[#221B14]">下一级预览（${rc.hardPoints + 1}点）：${rc.nextPointGainLines.slice(0, 3).map(esc).join(' · ')}</div>` : ''}
        </div>
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">3 选 1 细分元素/场域/防御共鸣</span>
        ${allocBtns(0, rc.hardPoints)}
      </div>
    </div>
  `;

  const tc = proj.transmutationCard;
  const c1Label = tc.channel1.channel ? channelText(tc.channel1.channel, tc.channel1.allocatedPoints || undefined) : '未选择通道';
  const c2Label = tc.channel2?.channel ? channelText(tc.channel2.channel, tc.channel2.allocatedPoints || undefined) : '未选择第二通道';
  const card2 = `
    <div data-v44-sec-card="transmutation" class="p-3.5 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2.5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <div class="text-sm font-bold text-[#F3DFB9]">◆ 转化 · 伤害与属性转换</div>
            <div class="text-[11px] text-[#9C907E]">${esc(tc.ruleTagZh)}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">手动投入 ${tc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(tc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-2 text-xs">
          ${renderElementShareBarHtml(tc.mainSlotElementSharesPct)}
          <div class="space-y-1 pt-1 border-t border-[#221B14]">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-semibold text-amber-200">通道一（${tc.channel1.allocatedPoints}点）：${esc(c1Label)}</span>
              <button type="button" data-v44-open-sec-diff="transmute1" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">更换 ▾</button>
            </div>
            <div class="text-[#D8C7AB]">${esc(tc.channel1.summaryLineZh)}</div>
          </div>
          ${tc.choices.length < 2 ? `<div class="text-[11px] text-[#9C907E] pt-1 border-t border-[#221B14]">当前路线为单专属转化通道（全部转化点数集中赋能通道一）</div>` : tc.dualUnlocked && tc.channel2 ? `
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
          ` : `<div class="text-[11px] text-[#9C907E] pt-1 border-t border-[#221B14]">转化栏再投 ${Math.max(0, 10 - tc.hardPoints)} 点手动点（满 10 点）解锁第二转化通道配比</div>`}
        </div>
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">阶段3元素转伤 / 42条永久属性跨界折算</span>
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
    <div data-v44-sec-card="inheritance" class="p-3.5 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2.5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <div class="text-sm font-bold text-[#F3DFB9]">◆ 传承 · 跨系额外能力</div>
            <div class="text-[11px] text-[#9C907E]">${esc(ic.ruleTagZh)}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">手动 ${ic.hardPoints}/15${ic.softBonus > 0 ? ` (+软${ic.softBonus} → Lv.${ic.effectiveLevel})` : ''}</span>
            ${renderStatusBadgeHtmlV44(ic.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-600/60 text-sky-200 text-[11px] font-semibold">${esc(ic.formLabelZh)}</span>
              <span class="ml-1.5 font-semibold text-amber-200">当前传承：${esc(ic.selected?.label ?? '未选择')}</span>
            </div>
            <button type="button" data-v44-open-sec-diff="inheritance" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">对比更换 ▾</button>
          </div>
          <div class="text-[#D8C7AB]">${esc(ic.summaryLineZh)}</div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#221B14]">
            <div class="inline-flex items-center gap-1">${lampsHtml}</div>
            <span class="text-[11px] text-[#B8A992]">${ic.pointsToNextTier !== null ? `再投 ${ic.pointsToNextTier} 点手动点解锁下一阶梯` : '全部四阶传承里程碑已满'}</span>
          </div>
          ${inhPills ? `<div class="flex flex-wrap gap-1.5 pt-1 border-t border-[#221B14]">${inhPills}</div>` : ''}
        </div>
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">装备传承软点仅放大激活后等级，不亮阶梯灯</span>
        ${allocBtns(2, ic.hardPoints)}
      </div>
    </div>
  `;

  const kc = proj.keystoneCard;
  const card4 = `
    <div data-v44-sec-card="keystone" class="p-3.5 bg-[#13100D] border border-[#59462F] flex flex-col justify-between space-y-2.5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <div class="text-sm font-bold text-[#F3DFB9]">◆ 基石 · 专精组合特效</div>
            <div class="text-[11px] text-[#9C907E]">${esc(kc.ruleTagZh)}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="mono-num text-xs text-[#D6AC61]">手动投入 ${kc.hardPoints}/15</span>
            ${renderStatusBadgeHtmlV44(kc.badge)}
          </div>
        </div>
        <div class="p-2.5 bg-[#0E0C0A] border border-[#32271B] space-y-1.5 text-xs">
          <div class="font-semibold text-amber-200">${esc(kc.titleZh)}</div>
          <div class="text-[#D8C7AB] leading-snug">${esc(kc.effectSummaryZh)}</div>
          <div data-v44-keystone-deficit="1" class="pt-1 border-t border-[#221B14] font-semibold ${kc.deficit.active ? 'text-emerald-300' : 'text-amber-300'}">
            门槛判定（主≥10 · 副总≥6 · 基石≥1）：${esc(kc.deficit.summaryZh)}
          </div>
        </div>
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-[#241E18]">
        <span class="text-xs text-[#9C907E]">每点提升基石倍率 (+2.5%～+3.0%/点)</span>
        ${allocBtns(3, kc.hardPoints)}
      </div>
    </div>
  `;

  grid.innerHTML = card1 + card2 + card3 + card4;
}

function renderDiffBoxHtmlV44(diff: SwitchDiffViewV44): string {
  const note = diff.isZeroPointPreview
    ? `当前该栏已投 0 点（下方按 5 点手动投入展示机制差异参考；切换后仍为 0 点，不会消耗点数）：`
    : `保留当前已投入的 ${diff.preservedHardPoints} 点手动点免洗点切换，实时得失对比：`;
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
  const liveCtx = resolveLiveCompileInputAndSnapV44(sl);
  if (!modal || !titleEl || !listEl || !diffEl || !liveCtx) return;

  const proj = evaluateSecondaryFourCardsV44({ compileInput: liveCtx.compileInput });
  const build = liveCtx.compileInput.build;
  const permMap = buildPermStatSnapshotV43(build, liveCtx.snap?.commandPerm ?? 0, liveCtx.snap?.liveArmor ?? 360);
  modalStateV44.mode = mode;

  if (mode === 'resonance') {
    const curId = proj.resonanceCard.selected?.choiceId ?? proj.resonanceCard.choices[0]?.choiceId ?? '';
    const candId = candidateOverride ?? proj.resonanceCard.choices.find((c) => c.choiceId !== curId)?.choiceId ?? curId;
    modalStateV44.candidateId = candId;
    titleEl.textContent = `更换共鸣 · 被动强化（当前已投 ${build.secondaryPoints.r} 点）`;
    listEl.innerHTML = proj.resonanceCard.choices.map((c) => {
      const isCur = c.choiceId === curId;
      const isSel = c.choiceId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.choiceId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(c.label)}</span>
        <span class="text-[11px] text-[#9C907E]">${isSel ? '预览对比中' : '点击查看对比'}</span>
      </button>`;
    }).join('');
    diffEl.innerHTML = renderDiffBoxHtmlV44(evaluateResonanceSwitchDiffV44(proj.resonanceCard.selected?.choiceId, candId, build.secondaryPoints.r));
  } else if (mode === 'transmute1' || mode === 'transmute2') {
    const c1Id = proj.transmutationCard.channel1.channel?.channelId ?? '';
    const pool = mode === 'transmute2' ? proj.transmutationCard.choices.filter((c) => c.channelId !== c1Id) : proj.transmutationCard.choices;
    const curCh = mode === 'transmute2' ? proj.transmutationCard.channel2?.channel ?? undefined : proj.transmutationCard.channel1.channel ?? undefined;
    const curId = curCh?.channelId ?? pool[0]?.channelId ?? '';
    const candId = candidateOverride ?? pool.find((c) => c.channelId !== curId)?.channelId ?? curId;
    modalStateV44.candidateId = candId;
    const pts = mode === 'transmute2' ? (proj.transmutationCard.channel2?.allocatedPoints ?? 1) : proj.transmutationCard.channel1.allocatedPoints;
    titleEl.textContent = `更换${mode === 'transmute2' ? '第二' : '第一'}转化通道（保留已分配点数）`;
    listEl.innerHTML = pool.map((c) => {
      const isCur = c.channelId === curId;
      const isSel = c.channelId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.channelId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(channelText(c, pts || undefined))}</span>
        <span class="text-[11px] text-[#9C907E]">${c.kind === 'stage3_conversion' ? '阶段3转伤' : '属性跨界'}</span>
      </button>`;
    }).join('');
    const candCh = pool.find((c) => c.channelId === candId) ?? pool[0];
    if (candCh) diffEl.innerHTML = renderDiffBoxHtmlV44(evaluateTransmutationSwitchDiffV44(curCh, candCh, pts, permMap));
  } else {
    const curSpec = proj.inheritanceCard.selected ?? undefined;
    const curId = curSpec?.choiceId ?? proj.inheritanceCard.choices[0]?.choiceId ?? '';
    const candId = candidateOverride ?? proj.inheritanceCard.choices.find((c) => c.choiceId !== curId)?.choiceId ?? curId;
    modalStateV44.candidateId = candId;
    titleEl.textContent = `更换传承 · 跨系额外能力（当前已投 ${build.secondaryPoints.inh} 点）`;
    listEl.innerHTML = proj.inheritanceCard.choices.map((c) => {
      const isCur = c.choiceId === curId;
      const isSel = c.choiceId === candId;
      return `<button type="button" data-v44-diff-candidate="${esc(c.choiceId)}" class="w-full text-left p-2.5 border text-xs flex items-center justify-between gap-2 ${isSel ? 'bg-[#261D11] border-[#D6AC61] text-[#F7E2B0]' : 'bg-[#12100D] border-[#332A20] text-[#C8BBA5]'}">
        <span class="font-semibold">${isCur ? SELECTION_MARKERS_V44.current : SELECTION_MARKERS_V44.candidate} · ${esc(c.label)}</span>
        <span class="text-[11px] text-sky-300">${c.replacesSlot === 'T' ? '替换 [5] 槽主动技' : '独立跨系能力'}</span>
      </button>`;
    }).join('');
    const candSpec = proj.inheritanceCard.choices.find((c) => c.choiceId === candId) ?? proj.inheritanceCard.choices[0];
    if (candSpec) {
      diffEl.innerHTML = renderDiffBoxHtmlV44(
        evaluateInheritanceSwitchDiffV44(curSpec, candSpec, build.secondaryPoints.inh, liveCtx.snap?.softSkills.inheritanceSpecificSoft ?? 0, build.primaryPoints.T),
      );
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
