import { h, Fragment } from '../jsx-runtime';
import { V41CharacterBreakdownCard } from './V41SanctuaryPanels';

/**
 * PerpetualDusk V4 / V4.1 · Build Preview, V4.1 10-Slot Fixed-Point Loadout Status,
 * 3-Stage Conversion Ledger, 4-Counter Trigger Telemetry, +1 Marginal Gain & Town Respec Modal
 */
export function V4BuildTelemetryPanel() {
  return (
    <Fragment>
      <div
        id="v4BuildTelemetryRoot"
        className="d2-card bg-[#14110E] border border-[#6E5638] p-3.5 space-y-3 text-xs text-[#D6C8B0]"
      >
        {/* 1. 三态就绪徽章 + 城镇重配入口 + 圣杯/圣典双向跳转栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="gothic-title text-sm font-bold text-[#EAD8B5]">V4 构筑编译器与实时账本</span>
            <span
              id="v4ReadinessBadge"
              data-readiness="runnable"
              className="px-2.5 py-0.5 rounded border border-emerald-600/70 bg-emerald-950/50 text-emerald-200 font-bold mono-num text-[11px]"
            >
              可出征就绪 (Runnable)
            </span>
          </div>
          <div id="v4GrailCodexJumpBar" className="flex flex-wrap items-center gap-1.5">
            <button
              id="btnV4OpenTownRespecModal"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200 border-amber-700/60"
            >
              城镇重配确认…
            </button>
            <button
              id="btnV4JumpToGrail"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-indigo-200"
            >
              圣杯检索 →
            </button>
            <button
              id="btnV4JumpToCodex"
              type="button"
              className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-[#E3C27A]"
            >
              圣典底材/转伤反查 →
            </button>
          </div>
        </div>

        {/* 1.5 V4.1 M0 十槽无环最小不动点与新档状态切片 */}
        <div id="v41LoadoutTelemetrySection" className="p-2.5 bg-[#17130F] border border-amber-700/40 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-amber-200">
              V4.1 十槽无环穿戴不动点快照（独立存档域 v41）
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                id="btnV41ClaimStarterKit"
                type="button"
                className="px-2 py-0.5 ruin-btn text-[11px] text-emerald-200"
              >
                领取新角起始配给
              </button>
              <button
                id="btnV41EquipNextBagItem"
                type="button"
                className="px-2 py-0.5 ruin-btn text-[11px] text-amber-200"
              >
                穿戴首件行囊装备
              </button>
            </div>
          </div>
          <div id="v41LoadoutSummaryLine" className="text-[11px] mono-num text-[#CBB896]">
            V4.1 会话就绪：激活槽位 0 / 10 · 失活槽位 0 · CAS Rev #0
          </div>
        </div>

        <V41CharacterBreakdownCard />

        {/* 2. 冲突修复指引列表 */}
        <div id="v4RemediationHintsBox" className="p-2.5 bg-[#1A1612] border border-[#3B3125] space-y-1">
          <div className="text-[11px] font-semibold text-[#E5CFA6]">编译诊断与冲突修复指引</div>
          <div id="v4RemediationHintsList" className="text-[11px] text-[#B8AA93] space-y-1 mono-num">
            当前构筑满足五基础底材、单跳转译 DAG 与槽位占用约束（0 阻断冲突）。
          </div>
        </div>

        {/* 3. 三阶段原量转伤账本 */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#E5CFA6]">
              三阶段原量转伤账本（技能 1 阶 → 装备 2 阶 → 副系显式 t 3 阶 · 零自动强转）
            </span>
            <div id="v4ConversionSlotTabs" className="inline-flex items-center gap-1 mono-num text-[11px]">
              <button type="button" data-v4-preview-slot="P" className="px-2 py-0.5 ruin-btn-ember">P</button>
              <button type="button" data-v4-preview-slot="Q" className="px-2 py-0.5 ruin-btn">Q</button>
              <button type="button" data-v4-preview-slot="T" className="px-2 py-0.5 ruin-btn">T</button>
              <button type="button" data-v4-preview-slot="U" className="px-2 py-0.5 ruin-btn">U</button>
            </div>
          </div>
          <div className="overflow-x-auto border border-[#332B21] bg-[#0F0D0B]">
            <table className="w-full text-left text-[11px] mono-num">
              <thead className="bg-[#1B1713] text-[#CBB896] border-b border-[#332B21]">
                <tr>
                  <th className="px-2 py-1">元素</th>
                  <th className="px-2 py-1 text-right">B(0)</th>
                  <th className="px-2 py-1 text-right">R(1)</th>
                  <th className="px-2 py-1 text-right">R(2)</th>
                  <th className="px-2 py-1 text-right">R(3)</th>
                  <th className="px-2 py-1 text-right">转入</th>
                  <th className="px-2 py-1 text-right">终基 B&apos;</th>
                  <th className="px-2 py-1 text-right">溢出浪费</th>
                </tr>
              </thead>
              <tbody id="v4ConversionLedgerTbody"></tbody>
            </table>
          </div>
        </div>

        {/* 4. 触发器四计数器损失遥测 + +1 点边际收益对比 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div className="p-2.5 bg-[#181410] border border-[#332B21] space-y-1.5">
            <div className="text-[11px] font-semibold text-[#E5CFA6]">触发器四计数器损失面板（触发 / 冷却失配 / 缺蓝失配 / 无目标失配）</div>
            <div id="v4TriggerCountersGrid" className="space-y-1 text-[11px] mono-num text-[#C5B79F]"></div>
          </div>
          <div className="p-2.5 bg-[#181410] border border-[#332B21] space-y-1.5">
            <div className="text-[11px] font-semibold text-[#E5CFA6]">+1 硬点边际收益对比预览（只读零消耗）</div>
            <div id="v4PlusOneMarginalTable" className="space-y-1 text-[11px] mono-num text-[#C5B79F]"></div>
          </div>
        </div>
      </div>

      {/* 5. V4 城镇重配二次确认弹窗 */}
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
              城镇安全区重配确认 (V4 状态守恒协议)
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
              确认城镇重配并写入 CAS
            </button>
          </div>
        </div>
      </div>
    </Fragment>
  );
}
