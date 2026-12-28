import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface MobileTacticalDockProps {
  snapshot?: SimSnapshot;
}

/**
 * 底部常驻导航与征战页按需应急固定栏 (`docs/14_BATTLE_REFACTOR.md` §7, `14:B19`)
 * 在征战页主 HUD 可见时自动收起重复血量与快捷药水/入库按钮，滚动离开主 HUD 后平滑展开紧凑应急操作条；
 * 其他主页面保持原表现不变。
 */
export function MobileTacticalDock(_props: MobileTacticalDockProps) {
  return (
    <Fragment>
      <div
        id="tacticalQuickDrawer"
        className="hidden fixed inset-x-0 bottom-12 z-40 max-h-[75dvh] overflow-y-auto border-t border-amber-600/60 bg-stone-950/95 backdrop-blur-md shadow-2xl"
      >
        <div className="max-w-7xl mx-auto p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
          <div className="lg:col-span-4 p-3 bg-stone-900/90 border border-stone-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="gothic-title font-bold text-amber-200">单手远征快捷推进</span>
              <span id="drawerNodeBadge" className="mono-num text-[11px] text-emerald-300">
                D0 营地
              </span>
            </div>
            <div id="drawerNextBranchesBox" className="flex flex-wrap gap-1.5"></div>
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-800">
              <button
                type="button"
                id="btnDrawerRefill"
                className="min-h-[38px] px-2.5 py-1.5 bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200"
              >
                补满药水腰带
              </button>
              <button
                type="button"
                id="btnDrawerQuickFlush"
                className="min-h-[38px] px-2.5 py-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200"
              >
                立即保存进度
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 p-3 bg-stone-900/90 border border-amber-800/50 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="gothic-title font-bold text-amber-200">程序化 Web Audio 音量与试听</span>
              <label className="flex items-center gap-1.5 text-[11px] text-rose-200 cursor-pointer">
                <input id="chkAmbientDrone" type="checkbox" className="bg-stone-950 border-stone-600" />
                <span>深渊环境低频脉动 (-28dB)</span>
              </label>
            </div>
            <div className="flex items-center gap-2 text-[11px] mono-num">
              <span className="text-stone-400">主总线音量:</span>
              <input
                id="rngMasterVolume"
                type="range"
                min="0"
                max="100"
                value="75"
                className="flex-1 accent-amber-500 cursor-pointer"
              />
              <span id="lblMasterVolume" className="w-10 text-right text-amber-300">
                75%
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
              <button
                type="button"
                data-audition="high_rune"
                className="audition-sfx-btn min-h-[36px] px-2 py-1.5 bg-amber-950/80 border border-amber-500/60 text-amber-200 font-semibold"
              >
                试听:高符石磬
              </button>
              <button
                type="button"
                data-audition="unique_gong"
                className="audition-sfx-btn min-h-[36px] px-2 py-1.5 bg-yellow-950/80 border border-yellow-600/60 text-yellow-200 font-semibold"
              >
                试听:暗金铜钟
              </button>
              <button
                type="button"
                data-audition="break_shatter"
                className="audition-sfx-btn min-h-[36px] px-2 py-1.5 bg-fuchsia-950/80 border border-fuchsia-500/60 text-fuchsia-200 font-semibold"
              >
                试听:破免碎裂
              </button>
              <button
                type="button"
                data-audition="cube_chime"
                className="audition-sfx-btn min-h-[36px] px-2 py-1.5 bg-sky-950/80 border border-sky-500/60 text-sky-200 font-semibold"
              >
                试听:方块琶音
              </button>
            </div>
          </div>

          <div className="lg:col-span-3 p-3 bg-stone-900/90 border border-stone-800 flex flex-col justify-between space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="gothic-title font-bold text-stone-200">全键盘热键矩阵</span>
              <button
                type="button"
                id="btnCloseTacticalDrawer"
                className="min-h-[32px] px-2 py-0.5 bg-stone-800 hover:bg-stone-700 text-stone-300 text-[11px]"
              >
                收起 ▼
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] mono-num text-stone-300">
              <div><kbd className="px-1 bg-black border border-stone-700 text-amber-300">Space</kbd> 暂停/继续</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-amber-300">S</kbd> 1x/2x/5x倍速</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-purple-300">G</kbd> 切三态渲染</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-sky-300">1~4</kbd> 药水/随从</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-emerald-300">E</kbd> 安全入库</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-rose-300">T</kbd> 紧急回城</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-stone-200">H / W</kbd> 篝火 / 圣典</div>
              <div><kbd className="px-1 bg-black border border-stone-700 text-amber-200">Alt+1~5</kbd> 切面板</div>
            </div>
          </div>
        </div>
      </div>

      <footer
        id="bottomTacticalDock"
        data-battle-hud-visible="1"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-stone-800 bg-stone-950/95 backdrop-blur px-2.5 py-1.5"
        style="padding-bottom: max(0.375rem, env(safe-area-inset-bottom));"
      >
        <div className="pd-dock-inner max-w-7xl mx-auto flex items-center justify-between gap-2 overflow-x-auto text-xs mono-num">
          <div className="pd-dock-tabs flex items-center gap-1 shrink-0 md:hidden">
            <button
              type="button"
              data-dock-tab="battle"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-amber-900/60 text-amber-200 border border-amber-600/60 font-semibold"
            >
              征战
            </button>
            <button
              type="button"
              data-dock-tab="character"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-stone-900 text-stone-300 border border-stone-800"
            >
              角色<span id="dockUnspentPtsBadge" className="hidden ml-0.5 px-1 bg-[#85581a] border border-[#e3c678] text-[#fff6db] mono-num text-[10px]">+0</span>
            </button>
            <button
              type="button"
              data-dock-tab="inventory"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-stone-900 text-stone-300 border border-stone-800"
            >
              行囊
            </button>
            <button
              type="button"
              data-dock-tab="workshop"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-stone-900 text-stone-300 border border-stone-800"
            >
              祭坛
            </button>
            <button
              type="button"
              data-dock-tab="grail"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-stone-900 text-amber-200 border border-stone-800"
            >
              圣杯<span id="dockGrailPctBadge" className="hidden ml-0.5 text-[10px] text-[#f3d796] mono-num">0%</span>
            </button>
            <button
              type="button"
              data-dock-tab="codex"
              className="dock-tab-btn min-h-[38px] px-2.5 py-1 bg-stone-900 text-[#d6be8a] border border-stone-800"
            >
              圣典
            </button>
          </div>

          <div
            id="dockLiveVitals"
            className="pd-dock-vitals flex items-center gap-1.5 text-[11px] text-stone-300 shrink-0"
          >
            <span id="dockHeroWrap">
              <span id="dockHeroLabel">先驱</span>{' '}
              <strong id="dockHeroHpPct" className="text-red-300">
                100%
              </strong>
            </span>
            <span>·</span>
            <span id="dockMercWrap">
              <span id="dockMercLabel">随从</span>{' '}
              <strong id="dockMercHpPct" className="text-emerald-300">
                100%
              </strong>
            </span>
          </div>

          <div className="pd-dock-actions flex items-center gap-1.5 shrink-0">
            <div id="dockEmergencyButtonsGroup" className="inline-flex items-center gap-1.5">
              <button type="button" id="btnDockRejuv" className="min-h-[38px] ruin-btn px-2 py-1">
                大紫<span className="pd-kb-hint">[1]</span>
              </button>
              <button type="button" id="btnDockFeedMerc" className="min-h-[38px] ruin-btn px-2 py-1">
                随从<span className="pd-kb-hint">[4]</span>
              </button>
              <button type="button" id="btnDockExtract" className="min-h-[38px] ruin-btn px-2 py-1 text-[#79AD89]">
                入库<span className="pd-kb-hint">[E]</span>
              </button>
              <button type="button" id="btnDockTp" className="min-h-[38px] ruin-btn px-2 py-1 text-[#CF6860]">
                回城<span className="pd-kb-hint">[T]</span>
              </button>
            </div>
            <button
              type="button"
              id="btnToggleTacticalDrawer"
              className="min-h-[38px] ruin-btn-ember px-2.5 py-1 font-semibold"
            >
              战术抽屉 ▲
            </button>
          </div>
        </div>
      </footer>
    </Fragment>
  );
}
