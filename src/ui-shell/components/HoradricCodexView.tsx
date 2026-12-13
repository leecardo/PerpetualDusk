import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface HoradricCodexViewProps {
  snapshot?: SimSnapshot;
}

export function HoradricCodexView(_props: HoradricCodexViewProps) {
  return (
    <Fragment>
  {/* ==================== 独立浮层页：赫拉迪姆攻略圣典（右上角 📖 按钮直达） ==================== */}
  <section id="view-codex" className="hidden space-y-3.5">
    <div className="d2-card p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2b241c] pb-2.5">
        <div className="flex items-center gap-2.5">
          <button id="btnCodexBackToBattle" type="button" className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold">← 返回征战</button>
          <h2 className="gothic-title text-base font-bold text-[#ead9bc]">赫拉迪姆攻略圣典</h2>
        </div>
        <div className="w-full sm:w-72">
          <input id="inpInGameCodexSearch" type="text" placeholder="检索共鸣 / 解锁 / 谐振 / 升华 / 专武 / 符文之语..." className="w-full bg-[#090807] border border-[#3d3328] px-3 py-1.5 text-xs text-[#ead9bc] focus:outline-none focus:border-[#b89252]" />
        </div>
      </div>

      <div id="codexSubTabNav" className="flex flex-wrap items-center gap-1.5 text-xs">
        <button type="button" data-codex-tab="walkthrough" className="codex-tab-btn ruin-btn-ember px-3 py-1.5 font-semibold">1. 零基础开荒路线 (Lv.1→99)</button>
        <button type="button" data-codex-tab="runewords" className="codex-tab-btn ruin-btn px-3 py-1.5">2. 符文之语全书 (实时比对库存)</button>
        <button type="button" data-codex-tab="masteries" className="codex-tab-btn ruin-btn px-3 py-1.5">3. 8修会×56双职阶位速查矩阵</button>
        <button type="button" data-codex-tab="breakpoints" className="codex-tab-btn ruin-btn px-3 py-1.5">4. 25fps帧率断点与破免数学</button>
        <button type="button" data-codex-tab="mechanics" className="codex-tab-btn ruin-btn px-3 py-1.5">5. 方块配方 / Lv.93橙链 / 红门Boss</button>
        <button type="button" data-codex-tab="class_sets" className="codex-tab-btn ruin-btn px-3 py-1.5">6. 十三套绿装与双职契约 (53件)</button>
        <button type="button" data-codex-tab="build_master_guide" className="codex-tab-btn ruin-btn px-3 py-1.5 text-amber-200 border-amber-600/60">7. ★萌新Build总纲 &amp; 2+3+华戒毕业表</button>
        <button type="button" data-codex-tab="proprietary_systems" className="codex-tab-btn ruin-btn px-3 py-1.5 text-cyan-200 border-cyan-600/60 font-semibold">8. ★特有构建百科 (共鸣/解锁/谐振/升华)</button>
      </div>

      <div id="codexContentContainer" className="pt-1"></div>
    </div>
  </section>

    </Fragment>
  );
}
