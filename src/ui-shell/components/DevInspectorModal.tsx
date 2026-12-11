import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface DevInspectorModalProps {
  snapshot?: SimSnapshot;
}

export function DevInspectorModal(_props: DevInspectorModalProps) {
  return (
    <Fragment>
{/* 环节 v25：赫拉迪姆开发者自检看门狗、实时伤害公式拆解与沙盒调试台 (快捷键 [~]) */}
<div id="devInspectorModal" className="hidden fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
  <div className="d2-card rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-5 border border-emerald-500/60 space-y-3.5 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
      <div>
        <h2 className="gothic-title text-base font-bold text-emerald-200">🛠 赫拉迪姆开发者自检看门狗 & 伤害公式拆解台 [快捷键 ~]</h2>
        <p className="text-[11px] text-stone-400">每 100 帧自动静默巡检 7 大引擎不变量 · 捕获全局异常 · 实时拆解每一次出招与受击公式</p>
      </div>
      <div className="flex items-center gap-2">
        <button id="btnDevRunAudit" type="button" className="px-2.5 py-1 rounded font-bold bg-emerald-900/85 hover:bg-emerald-800 border border-emerald-400/70 text-emerald-100">🔍 立即全量体检</button>
        <button id="btnDevFastForward1000" type="button" className="px-2.5 py-1 rounded font-bold bg-amber-900/85 hover:bg-amber-800 border border-amber-400/70 text-amber-100">⏩ 快进1000帧压测</button>
        <button id="btnCloseDevInspector" type="button" className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200">关闭 [Esc]</button>
      </div>
    </div>

    {/* 1. 7大引擎不变量体检报告 + JS异常捕获池 */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <div className="lg:col-span-7 p-3 rounded-lg bg-stone-950/90 border border-stone-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-emerald-300">① 7 大核心引擎不变量看门狗 (Invariant Watchdog)</span>
          <span id="devWatchdogStamp" className="text-[11px] mono-num text-stone-400">尚未执行</span>
        </div>
        <div id="devAuditReportBox" className="space-y-1 mono-num text-[11px]"></div>
      </div>
      <div className="lg:col-span-5 p-3 rounded-lg bg-stone-950/90 border border-stone-800 flex flex-col justify-between space-y-2">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-rose-300">② 运行时异常与告警捕获栈</span>
            <button id="btnDevClearAlerts" type="button" className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300">清空告警</button>
          </div>
          <div id="devAlertsList" className="max-h-36 overflow-y-auto space-y-1 mono-num text-[11px] text-stone-400"></div>
        </div>
        <div id="devLiveSnapshotStrip" className="p-2 rounded bg-black/70 border border-stone-800/90 mono-num text-[10px] text-stone-300"></div>
      </div>
    </div>

    {/* 2. 战斗伤害与防御命中率 CtH 公式逐帧拆解流 */}
    <div className="p-3 rounded-lg bg-stone-950/90 border border-sky-800/50 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sky-200">③ 战斗伤害乘区 & 怪物 CtH 命中/四抗减免逐击拆解流</span>
          <button id="btnDevToggleFormulaTrace" type="button" className="px-2.5 py-0.5 rounded font-bold bg-stone-800 border border-sky-500/60 text-sky-200">📐 公式拆解: 关</button>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] text-stone-300 cursor-pointer">
            <input id="chkDevMirrorCombatLog" type="checkbox" className="rounded bg-stone-900 border-stone-600" />
            <span>同步打印至主战场日志</span>
          </label>
          <button id="btnDevClearTraces" type="button" className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300">清空明细</button>
        </div>
      </div>
      <div id="devFormulaTraceBox" className="max-h-44 overflow-y-auto space-y-1 p-2 rounded bg-black/80 border border-stone-800 mono-num text-[11px] text-stone-300">
        <div className="text-stone-500">点击上方「📐 公式拆解: 关」开启后，先驱每次出招的底伤/武器均伤/技能/ED/基石/暴击/破免实抗及每次受击 CtH 检定将实时在此逐条展开。</div>
      </div>
    </div>

    {/* 3. 沙盒快捷调级、补给与定向发装测试台 */}
    <div className="p-3 rounded-lg bg-stone-950/90 border border-amber-700/50 space-y-2.5">
      <div className="font-bold text-amber-200">④ 沙盒边界测试控制台（免开 F12 一键构造任意测试场景）</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-stone-400 mr-1">角色等级跳变:</span>
        <button type="button" data-dev-set-lvl="1" className="dev-lvl-btn px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 mono-num">设为 Lv.1</button>
        <button type="button" data-dev-set-lvl="36" className="dev-lvl-btn px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 mono-num">设为 Lv.36(噩梦)</button>
        <button type="button" data-dev-set-lvl="75" className="dev-lvl-btn px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 mono-num">设为 Lv.75(地狱)</button>
        <button type="button" data-dev-set-lvl="93" className="dev-lvl-btn px-2 py-1 rounded bg-amber-950 hover:bg-amber-900 border border-amber-500/60 text-amber-200 font-semibold mono-num">设为 Lv.93(2/20橙链门槛)</button>
        <button type="button" data-dev-set-lvl="99" className="dev-lvl-btn px-2 py-1 rounded bg-purple-950 hover:bg-purple-900 border border-purple-500/60 text-purple-200 font-semibold mono-num">设为 Lv.99(满级)</button>
        <button id="btnDevGrantAllMats" type="button" className="ml-auto px-2.5 py-1 rounded font-bold bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/70 text-emerald-200">📦 补满全26符文+通货+红门钥+四精华</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-800/80">
        <span className="text-[11px] text-stone-400">定向发放军械/底材:</span>
        <select id="selDevSpawnItem" className="flex-1 min-w-[220px] px-2.5 py-1.5 rounded bg-stone-900 border border-stone-700 text-amber-100 mono-num text-xs"></select>
        <button id="btnDevSpawnSelected" type="button" className="px-3 py-1.5 rounded font-bold bg-amber-800 hover:bg-amber-700 text-amber-50">✨ 发放至大箱子/行囊</button>
      </div>
    </div>
  </div>
</div>

    </Fragment>
  );
}
