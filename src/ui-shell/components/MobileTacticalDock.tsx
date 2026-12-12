import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface MobileTacticalDockProps {
  snapshot?: SimSnapshot;
}

export function MobileTacticalDock(_props: MobileTacticalDockProps) {
  return (
    <Fragment>
{/* 环节 09：底部上滑式快捷战术与哥特声学调音抽屉 */}
<div id="tacticalQuickDrawer" className="hidden fixed inset-x-0 bottom-12 z-40 border-t border-amber-600/60 bg-stone-950/95 backdrop-blur-md shadow-2xl">
  <div className="max-w-7xl mx-auto p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
    {/* 左：免滚动单手远征推进与营地整备 */}
    <div className="lg:col-span-4 p-3 rounded-xl bg-stone-900/90 border border-stone-800 space-y-2">
      <div className="flex items-center justify-between">
        <span className="gothic-title font-bold text-amber-200">单手远征快捷推进 (免回顶滚动)</span>
        <span id="drawerNodeBadge" className="mono-num text-[11px] text-emerald-300">D0 营地</span>
      </div>
      <div id="drawerNextBranchesBox" className="flex flex-wrap gap-1.5"></div>
      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-800">
        <button type="button" id="btnDrawerRefill" className="px-2.5 py-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200">补满药水腰带</button>
        <button type="button" id="btnDrawerQuickFlush" className="px-2.5 py-1.5 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200">立即落盘IDB</button>
      </div>
    </div>

    {/* 中：程序化哥特 Web Audio 调音台与四大标志性音色试听 */}
    <div className="lg:col-span-5 p-3 rounded-xl bg-stone-900/90 border border-amber-800/50 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="gothic-title font-bold text-amber-200">哥特程序化 Web Audio 调音与试听台</span>
        <label className="flex items-center gap-1.5 text-[11px] text-rose-200 cursor-pointer">
          <input id="chkAmbientDrone" type="checkbox" className="rounded bg-stone-950 border-stone-600" />
          <span>裂隙低频深渊环境脉动 (-28dB)</span>
        </label>
      </div>
      <div className="flex items-center gap-2 text-[11px] mono-num">
        <span className="text-stone-400">主总线音量:</span>
        <input id="rngMasterVolume" type="range" min="0" max="100" value="75" className="flex-1 accent-amber-500 cursor-pointer" />
        <span id="lblMasterVolume" className="w-10 text-right text-amber-300">75%</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
        <button type="button" data-audition="high_rune" className="audition-sfx-btn px-2 py-1.5 rounded bg-amber-950/80 hover:bg-amber-900 border border-amber-500/60 text-amber-200 font-semibold">试听:30#贝石磬</button>
        <button type="button" data-audition="unique_gong" className="audition-sfx-btn px-2 py-1.5 rounded bg-yellow-950/80 hover:bg-yellow-900 border border-yellow-600/60 text-yellow-200 font-semibold">试听:暗金铜钟</button>
        <button type="button" data-audition="break_shatter" className="audition-sfx-btn px-2 py-1.5 rounded bg-fuchsia-950/80 hover:bg-fuchsia-900 border border-fuchsia-500/60 text-fuchsia-200 font-semibold">试听:破免碎裂</button>
        <button type="button" data-audition="cube_chime" className="audition-sfx-btn px-2 py-1.5 rounded bg-sky-950/80 hover:bg-sky-900 border border-sky-500/60 text-sky-200 font-semibold">试听:方块琶音</button>
      </div>
    </div>

    {/* 右：桌面端全局键盘快捷键速查表 */}
    <div className="lg:col-span-3 p-3 rounded-xl bg-stone-900/90 border border-stone-800 flex flex-col justify-between space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="gothic-title font-bold text-stone-200">全键盘热键矩阵</span>
        <button type="button" id="btnCloseTacticalDrawer" className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[11px]">收起 ▼</button>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] mono-num text-stone-300">
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-amber-300">Space</kbd> 暂停/继续</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-amber-300">S</kbd> 1x/2x/5x倍速</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-purple-300">G</kbd> 切三态渲染</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-sky-300">1~4</kbd> 药水/喂随从</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-emerald-300">E</kbd> 路点完美入库</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-rose-300">T</kbd> 捏回城卷轴</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-stone-200">M</kbd> 音效静音开关</div>
        <div><kbd className="px-1 rounded bg-black border border-stone-700 text-amber-200">Alt+1~5</kbd> 切面板</div>
      </div>
    </div>
  </div>
</div>

{/* 环节 09：响应式移动端/桌面常驻底部单手战术底栏 (Thumb-Zone Quick Dock) */}
<footer id="bottomTacticalDock" className="fixed bottom-0 inset-x-0 z-30 border-t border-stone-800 bg-stone-950/95 backdrop-blur px-2.5 py-1.5">
  <div className="pd-dock-inner max-w-7xl mx-auto flex items-center justify-between gap-2 overflow-x-auto text-xs mono-num">
    <div className="pd-dock-tabs flex items-center gap-1 shrink-0">
      <button type="button" data-dock-tab="battle" className="dock-tab-btn px-2.5 py-1 rounded bg-amber-900/60 text-amber-200 border border-amber-600/60 font-semibold">征战</button>
      <button type="button" data-dock-tab="character" className="dock-tab-btn px-2.5 py-1 rounded bg-stone-900 text-stone-300 border border-stone-800">角色</button>
      <button type="button" data-dock-tab="inventory" className="dock-tab-btn px-2.5 py-1 rounded bg-stone-900 text-stone-300 border border-stone-800">行囊</button>
      <button type="button" data-dock-tab="workshop" className="dock-tab-btn px-2.5 py-1 rounded bg-stone-900 text-stone-300 border border-stone-800">祭坛</button>
      <button type="button" data-dock-tab="grail" className="dock-tab-btn px-2.5 py-1 rounded bg-stone-900 text-amber-200 border border-stone-800" title="赫拉迪姆圣杯图鉴">🏆圣杯</button>
      <button type="button" data-dock-tab="codex" className="dock-tab-btn px-2 py-1 rounded bg-stone-900 text-[#d6be8a] border border-stone-800" title="赫拉迪姆攻略圣典">📖</button>
    </div>

    <div id="dockLiveVitals" className="pd-dock-vitals flex items-center gap-1.5 text-[11px] text-stone-300 shrink-0">
      <span id="dockHeroWrap" title="当前出战角色"><span id="dockHeroLabel">先驱</span> <strong id="dockHeroHpPct" className="text-red-300">100%</strong></span>
      <span>·</span>
      <span id="dockMercWrap" title="当前契约随从"><span id="dockMercLabel">随从</span> <strong id="dockMercHpPct" className="text-emerald-300">100%</strong></span>
    </div>

    <div className="pd-dock-actions flex items-center gap-1.5 shrink-0">
      <button type="button" id="btnDockRejuv" className="ruin-btn px-2 py-1" title="快捷键 1：瞬饮大紫药水">大紫<span className="pd-kb-hint">[1]</span></button>
      <button type="button" id="btnDockFeedMerc" className="ruin-btn px-2 py-1" title="快捷键 4：给当前契约随从喂药">随从<span className="pd-kb-hint">[4]</span></button>
      <button type="button" id="btnDockExtract" className="ruin-btn px-2 py-1 text-[#a5c89e]" title="快捷键 E：路点/营地完美入库">入库<span className="pd-kb-hint">[E]</span></button>
      <button type="button" id="btnDockTp" className="ruin-btn px-2 py-1 text-[#b8c4d0]" title="快捷键 T：捏碎回城卷轴保底撤离">回城<span className="pd-kb-hint">[T]</span></button>
      <button type="button" id="btnToggleTacticalDrawer" className="ruin-btn-ember px-2.5 py-1 font-semibold">战术抽屉 ▲</button>
    </div>
  </div>
</footer>
    </Fragment>
  );
}
