import { h, Fragment } from '../jsx-runtime';
import { V41CharacterBreakdownCard } from './V41SanctuaryPanels';

/**
 * PerpetualDusk V4.1 / V4.3 · Player-Friendly Advanced Combat Breakdown, Cap/Overflow Monitor & Element Conversion Sheet
 * Tucked inside Character -> `战斗详情` collapsible advanced drawer (zero raw B(0)/R(1)/CAS debug jargon).
 */
export function V4BuildTelemetryPanel() {
  return (
    <Fragment>
      <div
        id="v4BuildTelemetryRoot"
        className="d2-card bg-[#14110E] border border-[#6E5638] p-3.5 space-y-3 text-xs text-[#D6C8B0]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="gothic-title text-sm font-bold text-[#EAD8B5]">高阶构筑检定与元素转伤明细</span>
            <span
              id="v4ReadinessBadge"
              data-readiness="runnable"
              className="px-2.5 py-0.5 rounded border border-emerald-600/70 bg-emerald-950/50 text-emerald-200 font-bold mono-num text-[11px]"
            >
              出征状态就绪
            </span>
          </div>
          <div id="v4GrailCodexJumpBar" className="flex flex-wrap items-center gap-1.5">
            <button
              id="btnV4OpenTownRespecModal"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200 border-amber-700/60"
            >
              城镇构筑重置…
            </button>
            <button
              id="btnV4JumpToGrail"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-indigo-200"
            >
              前往圣杯图鉴 →
            </button>
            <button
              id="btnV4JumpToCodex"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-[#E3C27A]"
            >
              查阅圣典转伤规则 →
            </button>
          </div>
        </div>

        <div id="v41LoadoutTelemetrySection" className="p-2.5 bg-[#17130F] border border-amber-700/40 space-y-1">
          <div className="text-[11px] font-semibold text-amber-200">全身十部位穿戴生效概览</div>
          <div id="v41LoadoutSummaryLine" className="text-[11px] mono-num text-[#CBB896]">
            生效部位 0 / 10 · 属性不足失活 0 · 背包藏品 0 件 · 出征状态：就绪
          </div>
        </div>

        <div id="v43OverflowWarningsBox" className="p-2.5 bg-[#19140E] border border-amber-700/45 space-y-1.5">
          <div className="text-[11px] font-semibold text-amber-200">有效上限与溢出截断提示（转伤 / 帧底线 / Lv.40 / 硬上限）</div>
          <div id="v43OverflowWarningsList" className="flex flex-wrap gap-1.5 text-[11px] mono-num text-[#B8AA93]">
            ✓ 当前全身词缀均处于有效收益区间，无上限截断或帧底线溢出。
          </div>
        </div>

        <V41CharacterBreakdownCard />

        <div id="v4RemediationHintsBox" className="p-2.5 bg-[#1A1612] border border-[#3B3125] space-y-1">
          <div className="text-[11px] font-semibold text-[#E5CFA6]">配装与技能契合度检查</div>
          <div id="v4RemediationHintsList" className="text-[11px] text-[#B8AA93] space-y-1 mono-num">
            ✓ 当前武器、伤害转换和技能搭配没有冲突。
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#E5CFA6]">
              三阶段元素伤害转化构成（技能自带转化 → 装备词条转化 → 副专精转化）
            </span>
            <div id="v4ConversionSlotTabs" className="inline-flex items-center gap-1 text-[11px]">
              <button type="button" data-v4-preview-slot="P" className="px-2 py-0.5 ruin-btn-ember">主攻一</button>
              <button type="button" data-v4-preview-slot="Q" className="px-2 py-0.5 ruin-btn">主攻二</button>
              <button type="button" data-v4-preview-slot="T" className="px-2 py-0.5 ruin-btn">战术技</button>
              <button type="button" data-v4-preview-slot="U" className="px-2 py-0.5 ruin-btn">终极技</button>
            </div>
          </div>
          <div className="overflow-x-auto border border-[#332B21] bg-[#0F0D0B]">
            <table className="w-full text-left text-[11px] mono-num">
              <thead className="bg-[#1B1713] text-[#CBB896] border-b border-[#332B21]">
                <tr>
                  <th className="px-2 py-1">伤害属性</th>
                  <th className="px-2 py-1 text-right">原始基数</th>
                  <th className="px-2 py-1 text-right">技能转后</th>
                  <th className="px-2 py-1 text-right">装备转后</th>
                  <th className="px-2 py-1 text-right">副系转后</th>
                  <th className="px-2 py-1 text-right">跨系转入</th>
                  <th className="px-2 py-1 text-right">最终结算</th>
                  <th className="px-2 py-1 text-right">溢出损耗</th>
                </tr>
              </thead>
              <tbody id="v4ConversionLedgerTbody"></tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div className="p-2.5 bg-[#181410] border border-[#332B21] space-y-1.5">
            <div className="text-[11px] font-semibold text-[#E5CFA6]">装备特效触发统计（实际释放 / 冷却中 / 法力不足 / 无目标）</div>
            <div id="v4TriggerCountersGrid" className="space-y-1 text-[11px] mono-num text-[#C5B79F]"></div>
          </div>
          <div className="p-2.5 bg-[#181410] border border-[#332B21] space-y-1.5">
            <div className="text-[11px] font-semibold text-[#E5CFA6]">下一技能点成长收益预估（只读预览）</div>
            <div id="v4PlusOneMarginalTable" className="space-y-1 text-[11px] mono-num text-[#C5B79F]"></div>
          </div>
        </div>
      </div>

      <div
        id="v4TownRespecConfirmModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="v4TownRespecModalTitle"
        className="hidden fixed inset-0 z-[89] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div className="d2-card rounded-xl max-w-md w-full p-4 border border-amber-600/75 space-y-3 text-xs text-[#DECFAF]">
          <div className="flex items-center justify-between border-b border-[#332B21] pb-2">
            <h3 id="v4TownRespecModalTitle" className="gothic-title text-sm font-bold text-amber-200">
              城镇安全区构筑重置确认
            </h3>
            <button id="btnCloseV4TownRespecModal" type="button" className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700">
              ✕
            </button>
          </div>
          <div id="v4TownRespecModalSummary" className="p-2.5 bg-[#17130F] border border-[#3B3125] mono-num space-y-1"></div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button id="btnCancelV4TownRespec" type="button" className="ruin-btn px-3 py-1.5 text-xs">
              取消保留
            </button>
            <button
              id="btnConfirmV4TownRespec"
              type="button"
              className="ruin-btn-ember px-3.5 py-1.5 text-xs font-bold"
            >
              确认重置技能与配点
            </button>
          </div>
        </div>
      </div>
    </Fragment>
  );
}
