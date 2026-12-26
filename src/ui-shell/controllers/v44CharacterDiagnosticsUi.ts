/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Character Overview Active Mastery Build Card,
 * 7 Deterministic Static Diagnostics (`[加至目标]` quick-allocate), and 6-Group Expandable Stat Source Tree UI.
 */

import {
  ChronicleRuntime,
  computeItemEffectiveReqsAndPermV41,
  getLiveDynamicResourceDiagnosticHostV44,
  evaluateActiveMasteryOverviewV44,
  evaluateSixGroupStatSourceTreeV44,
  evaluateStaticCharacterDiagnosticsV44,
  formatEquipmentDisplayNameV41,
  type CompileBuildInputV4,
  type CompiledLoadoutSnapshotV41,
  type EquipmentInstanceV41,
  type StatusBadgeDescriptorV44,
  type TargetGearAttrRequirementV44,
  type V41LiveSession,
} from '../../core-sim';
import { replaceHtmlPreservingDetails } from './detailsState';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';

export function statusBadgeClsV44(tone: StatusBadgeDescriptorV44['tone']): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-600/80 bg-emerald-950/60 text-emerald-200';
    case 'sapphire':
      return 'border-sky-500/80 bg-sky-950/60 text-sky-200';
    case 'amber':
      return 'border-amber-500/80 bg-amber-950/60 text-amber-200';
    case 'gold':
      return 'border-[#D6AC61] bg-[#2B2011] text-[#F7E2B0]';
    case 'taupe':
      return 'border-[#4A3E31] bg-[#1C1814] text-[#B8A992]';
    default:
      return 'border-stone-700 bg-stone-900/80 text-stone-400';
  }
}

export function renderStatusBadgeHtmlV44(badge: StatusBadgeDescriptorV44, extraAttr = ''): string {
  return `<span ${extraAttr} data-v44-status-state="${esc(badge.state)}" class="inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold mono-num ${statusBadgeClsV44(badge.tone)}">${esc(badge.labelZh)}</span>`;
}

function getLiveV41Session(): V41LiveSession | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.session as V41LiveSession | undefined) ?? null;
}

export function resolveLiveCompileInputAndSnapV44(
  fallbackSlot?: any,
): { compileInput: CompileBuildInputV4; snap: CompiledLoadoutSnapshotV41 | null; difficulty: 'normal' | 'nightmare' | 'hell' | 'torment'; targetGear: TargetGearAttrRequirementV44[] } | null {
  const v41 = getLiveV41Session();
  if (!v41) return null;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const catalog = v41.getCatalog();
  const diffRaw = (fallbackSlot?.difficulty ?? sess.difficulty ?? 'normal') as string;
  const difficulty = (['normal', 'nightmare', 'hell', 'torment'].includes(diffRaw) ? diffRaw : 'normal') as
    | 'normal' | 'nightmare' | 'hell' | 'torment';

  const targetGear: TargetGearAttrRequirementV44[] = [];
  const pushItemReq = (it: EquipmentInstanceV41 | undefined) => {
    if (!it) return;
    const eff = computeItemEffectiveReqsAndPermV41(it, catalog);
    const reqStr = eff.effectiveReqStats.str ?? 0;
    const reqDex = eff.effectiveReqStats.dex ?? 0;
    if (reqStr > 0 || reqDex > 0) {
      targetGear.push({ itemNameZh: formatEquipmentDisplayNameV41(it, catalog), reqStr, reqDex });
    }
  };
  for (const eq of Object.values(sess.equippedBySlot)) {
    pushItemReq(eq);
  }
  for (const it of sess.inventory) {
    if (it.locked) pushItemReq(it);
  }

  const compileInput: CompileBuildInputV4 = {
    build: sess.build,
    loadout: snap.compilerLoadout,
    permGear: {
      str: Math.max(0, snap.heroWear.finalPermStats.str - (10 + sess.build.allocatedAttributes.str)),
      dex: Math.max(0, snap.heroWear.finalPermStats.dex - (10 + sess.build.allocatedAttributes.dex)),
      vit: Math.max(0, snap.heroWear.finalPermStats.vit - (10 + sess.build.allocatedAttributes.vit)),
      ene: Math.max(0, snap.heroWear.finalPermStats.ene - (10 + sess.build.allocatedAttributes.ene)),
    },
    liveArmor: snap.liveArmor,
    fcr: snap.globalFcrPct,
    ias: snap.globalIasPct,
    deploySpeed: snap.deploySpeedPct,
    softSkills: snap.softSkills,
    stage1And2Conversions: snap.stage2Conversions,
    commandPerm: snap.commandPerm,
    hasCompanionOrMercenaryConfigured: Object.values(sess.mercEquippedBySlot).some(Boolean) || Boolean(fallbackSlot?.mercenary?.hired ?? true),
  };
  return { compileInput, snap, difficulty, targetGear };
}

export function renderCharacterOverviewAndSourceTreeV44(params: {
  readonly sl: any;
  readonly unspentStatPoints: number;
  readonly primaryMasteryTitleZh: string;
  readonly branchLabelZh: string;
  readonly keystoneTitleZh: string;
  readonly keystoneEffectZh: string;
}): void {
  if (typeof document === 'undefined') return;
  const ctx = resolveLiveCompileInputAndSnapV44(params.sl);
  if (!ctx) return;

  const ovBox = document.getElementById('charActiveMasteryBuildCard');
  if (ovBox) {
    const ov = evaluateActiveMasteryOverviewV44({
      compileInput: ctx.compileInput,
      primaryMasteryTitleZh: params.primaryMasteryTitleZh,
      branchLabelZh: params.branchLabelZh,
      keystoneTitleZh: params.keystoneTitleZh,
      keystoneEffectZh: params.keystoneEffectZh,
    });
    ovBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-1.5">
        <span class="gothic-title text-sm font-bold text-[#E9D8B7]">当前生效专精构筑</span>
        <button type="button" data-char-nav-jump="skills" class="min-h-[34px] px-2.5 py-1 ruin-btn-ember text-xs font-semibold">调整专精 →</button>
      </div>
      <div class="p-3 bg-[#110F0C] border border-[#362C20] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <span class="text-sm font-bold text-[#F3DFB9]">${esc(ov.primaryMasteryTitleZh)}</span>
            <span class="ml-1.5 text-xs text-amber-200">${esc(ov.branchLabelZh)}</span>
            ${ov.awakened ? '<span class="ml-1.5 px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/70 text-[11px] text-amber-200 font-semibold">30点觉醒生效</span>' : ''}
          </div>
          <span class="mono-num text-xs text-[#D6AC61]">主系 ${ov.spentPrimary}/${ov.maxPrimary} · 副系 ${ov.spentSecondary}/${ov.maxSecondary}</span>
        </div>
        <div class="text-xs text-[#C8BBA5] mono-num">${esc(ov.pqCrossSynergySummaryZh)} · ${esc(ov.secondaryModeLabelZh)}</div>
        ${ov.replacedTSlotBannerZh ? `<div class="px-2.5 py-1.5 rounded bg-sky-950/55 border border-sky-500/70 text-xs text-sky-200 font-semibold">${esc(ov.replacedTSlotBannerZh)}</div>` : ''}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-[#282118]">
          ${ov.secondaryColumns.map((col) => `
            <div class="p-2 bg-[#16130F] border border-[#2C241B] space-y-1">
              <div class="flex items-center justify-between gap-1">
                <span class="font-semibold text-[#E9D8B7]">${esc(col.titleZh)} <span class="mono-num text-[#D6AC61]">(${col.points})</span></span>
                ${renderStatusBadgeHtmlV44(col.badge)}
              </div>
              <div class="text-[12px] text-[#B8A992] leading-snug">${esc(col.summaryZh)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  const diagBox = document.getElementById('charStaticDiagnosticsPanel');
  if (diagBox) {
    const staticDiags = evaluateStaticCharacterDiagnosticsV44({
      compileInput: ctx.compileInput,
      snap: ctx.snap,
      difficulty: ctx.difficulty,
      targetGearRequirements: ctx.targetGear,
    });
    const dynDiag = typeof ChronicleRuntime !== 'undefined' ? getLiveDynamicResourceDiagnosticHostV44(ChronicleRuntime) : null;
    const diags = dynDiag ? [...staticDiags, dynDiag] : staticDiags;
    diagBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-1.5">
        <span class="gothic-title text-sm font-bold text-[#E9D8B7]">角色短板诊断（7项静态面板 + 实战资源遥测）</span>
        <button type="button" data-char-nav-jump="details" class="min-h-[34px] px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]">查看六组来源树 →</button>
      </div>
      <div class="space-y-1.5">
        ${diags.length === 0
          ? '<div class="p-3 bg-[#101612] border border-emerald-800/60 text-emerald-200 text-xs">✓ 当前抗性上限、穿戴属性、三轨速度档位、主载体与主副专精配置均处于有效区间，未检出静态短板或上限溢出。</div>'
          : diags.map((d) => {
              const tone = d.severity === 'critical'
                ? 'border-red-600/75 bg-red-950/35 text-red-200'
                : d.severity === 'warn'
                  ? 'border-amber-600/70 bg-amber-950/30 text-amber-100'
                  : 'border-[#3E3325] bg-[#14110D] text-[#D8C7AB]';
              const actionBtns: string[] = [];
              if (d.quickAllocAttr && params.unspentStatPoints > 0) {
                actionBtns.push(
                  `<button type="button" data-v44-fill-attr="${d.quickAllocAttr.attr}" data-v44-fill-need="${d.quickAllocAttr.missingPoints}" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-chip">加至目标 +${Math.min(params.unspentStatPoints, d.quickAllocAttr.missingPoints)} ${d.quickAllocAttr.attr === 'str' ? '力量' : '敏捷'}</button>`,
                );
              }
              if (d.id === 'res_cap_deficit') {
                const worstEl = d.worstResistElement ?? 'fire';
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="res_prep" data-v44-diag-el="${esc(worstEl)}" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-chip">🛡 去行囊补抗装备 →</button>`,
                  `<button type="button" data-v44-diag-act="res_gem" data-v44-diag-el="${esc(worstEl)}" class="px-2.5 py-1 ruin-btn text-xs text-sky-200 pd-touch-chip">💎 去祭坛镶嵌抗性宝石 →</button>`,
                );
              } else if (d.id === 'equip_attr_deficit') {
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="inv_wearable" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61] pd-touch-chip">查看可穿戴替换装 →</button>`,
                );
              } else if (d.id === 'speed_track_breakpoint') {
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="inv_hunt_speed" class="px-2.5 py-1 ruin-btn text-xs text-sky-200 pd-touch-chip">寻猎速度词缀装备 →</button>`,
                );
              } else if (d.id === 'special_carrier_lag') {
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="altar_upgrade" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-chip">去祭坛升级底材 →</button>`,
                  `<button type="button" data-v44-diag-act="inv_wearable" class="px-2.5 py-1 ruin-btn text-xs pd-touch-chip">去行囊选载体装备 →</button>`,
                );
              } else if (d.id === 'skill_level_overflow') {
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="skills_primary" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61] pd-touch-chip">调整主专精配点 →</button>`,
                );
              } else if (d.id === 'secondary_idle_or_keystone_gap' || d.id === 'stage3_transmute_mismatch_or_overflow') {
                actionBtns.push(
                  `<button type="button" data-v44-diag-act="skills_secondary" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-chip">前往副专精配置 →</button>`,
                );
              } else if (d.id === 'live_resource_starvation') {
                actionBtns.push(
                  `<button type="button" data-char-nav-jump="tactics" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-chip">查看就绪决策点统计 →</button>`,
                  `<button type="button" data-v44-diag-act="inv_hunt_mana" class="px-2.5 py-1 ruin-btn text-xs text-sky-200 pd-touch-chip">寻猎回蓝/续航装备 →</button>`,
                  `<button type="button" data-v44-diag-act="skills_secondary" class="px-2.5 py-1 ruin-btn text-xs text-[#D6AC61] pd-touch-chip">查看副系续航联动 →</button>`,
                );
              }
              const quickBtn = actionBtns.length > 0
                ? `<div class="flex flex-wrap items-center gap-1.5 pt-1">${actionBtns.join('')}</div>`
                : '';
              return `<div data-v44-diag-id="${esc(d.id)}" class="p-2.5 border ${tone} space-y-0.5">
                <div class="font-bold text-xs">${esc(d.titleZh)}</div>
                <div class="text-xs opacity-95 leading-snug">${esc(d.detailZh)}</div>
                <div class="text-[11px] text-[#B8A992]">建议：${esc(d.actionHintZh)}</div>
                ${quickBtn}
              </div>`;
            }).join('')}
      </div>
    `;
  }

  const treeBox = document.getElementById('charSixGroupSourceTree');
  if (treeBox) {
    const groups = evaluateSixGroupStatSourceTreeV44({ compileInput: ctx.compileInput, snap: ctx.snap });
    replaceHtmlPreservingDetails(
      treeBox,
      groups.map((g, idx) => `
        <details data-detail-key="v44-source-tree:${esc(g.groupId)}" ${idx < 2 ? 'open' : ''} class="bg-[#110F0C] border border-[#362C20] text-xs">
          <summary class="cursor-pointer select-none px-3 py-2 flex flex-wrap items-center justify-between gap-1.5 font-semibold text-[#E9D8B7] hover:text-amber-200">
            <span>${esc(g.titleZh)}</span>
            <span class="mono-num text-[11px] text-[#D6AC61]">${esc(g.headlineZh)}</span>
          </summary>
          <div class="px-3 py-2 border-t border-[#261F17] space-y-1.5">
            ${g.rows.map((r) => `
              <div class="pb-1.5 border-b border-[#1E1913] last:border-b-0 last:pb-0">
                <div class="flex flex-wrap items-baseline justify-between gap-1">
                  <span class="text-[#C8BBA5] font-semibold">${esc(r.labelZh)}</span>
                  <span class="mono-num font-bold text-[#F3DFB9]">${esc(r.valueZh)}</span>
                </div>
                <div class="text-[11px] text-[#9C907E] leading-snug">来源：${esc(r.sourceZh)}</div>
                ${r.technicalDetailZh ? `<details data-v47-exact-frames="1" class="pt-0.5 text-[11px] text-[#8F8372]"><summary class="cursor-pointer text-[#C6A46A]">查看精确帧档位</summary><div class="pt-0.5 mono-num">${esc(r.technicalDetailZh)}</div></details>` : ''}
              </div>
            `).join('')}
          </div>
        </details>
      `).join(''),
    );
  }
}
