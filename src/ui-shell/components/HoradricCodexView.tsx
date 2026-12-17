import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { V41CodexBidirectionalPanel } from './V41SanctuaryPanels';

export interface HoradricCodexViewProps {
  snapshot?: SimSnapshot;
}

export function HoradricCodexView(_props: HoradricCodexViewProps) {
  return (
    <Fragment>
      {/* ==================== 独立页：赫拉迪姆圣典 (16_CODEX_REFACTOR.md C01–C22) ==================== */}
      <section id="view-codex" className="hidden pd-codex-section space-y-3">
        <div className="d2-card rounded-md p-3 sm:p-3.5 space-y-3 border border-[#403427]">
          {/* §2.1 紧凑顶栏 (52–64px)：明确区分普通返回、跨页来源返回、手机目录抽屉开关 (<=48px) 与常驻搜索 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#403427] pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                id="btnCodexBackToBattle"
                type="button"
                aria-label="返回征战主视图"
                className="ruin-btn-ember px-2.5 py-1.5 text-xs font-semibold shrink-0 pd-touch-target"
              >
                ← 返回征战
              </button>
              <button
                id="btnCodexCrossPageReturn"
                type="button"
                className="hidden ruin-btn px-2.5 py-1.5 text-xs font-semibold text-[#d5a65c] border-[#80623b] shrink-0 pd-touch-target"
              >
                ← 返回跨页来源
              </button>
              <h2 className="gothic-title text-base sm:text-lg font-bold text-[#e4c99b] truncate">赫拉迪姆圣典</h2>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[290px]">
              <button
                id="btnToggleCodexNavDrawer"
                type="button"
                aria-expanded="false"
                aria-controls="codexSubTabNav"
                className="lg:hidden ruin-btn px-2.5 py-1.5 text-xs font-semibold text-[#e4c99b] shrink-0 pd-touch-target"
              >
                目录 ☰
              </button>
              <div className="relative flex-1">
                <input
                  id="inpInGameCodexSearch"
                  type="text"
                  placeholder="搜技能、搭配、装备或问题，如「回蓝」…"
                  aria-label="全局检索赫拉迪姆圣典"
                  className="w-full bg-[#0b0908] border border-[#403427] pl-3 pr-7 py-1.5 text-xs text-[#e4c99b] placeholder-[#786d5e] rounded focus:outline-none focus:border-[#d5a65c]"
                />
                <button
                  id="btnClearCodexInputX"
                  type="button"
                  aria-label="清空圣典检索词"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-xs text-[#a4937d] hover:text-[#e4c99b]"
                >
                  ×
                </button>
              </div>
            </div>
          </div>

          {/* §3.1 单一导航树：桌面左分组侧栏 (190–220px) + 手机抽屉共用同一 #codexSubTabNav（无重复按钮 ID） */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            <nav
              id="codexSubTabNav"
              aria-label="赫拉迪姆圣典目录"
              className="hidden lg:flex lg:col-span-3 flex-col gap-3 p-2.5 rounded bg-[#15110e] border border-[#403427] text-xs"
            >
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-bold text-[#a4937d] uppercase tracking-wider">新手指南</div>
                <button
                  type="button"
                  data-codex-tab="walkthrough"
                  aria-current="page"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded font-semibold"
                >
                  新手入门
                </button>
                <button
                  type="button"
                  data-codex-tab="build_master_guide"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  职业与流派
                </button>
              </div>

              <div className="space-y-1 pt-2 border-t border-[#403427]/60">
                <div className="px-2 text-[11px] font-bold text-[#a4937d] uppercase tracking-wider">装备与配方</div>
                <button
                  type="button"
                  data-codex-tab="runewords"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  符文之语
                </button>
                <button
                  type="button"
                  data-codex-tab="class_sets"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  职业套装
                </button>
                <button
                  type="button"
                  data-codex-tab="mechanics"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  装备打造与圣物
                </button>
                <button
                  type="button"
                  data-codex-tab="catalog_search"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  装备与材料图鉴
                </button>
              </div>

              <div className="space-y-1 pt-2 border-t border-[#403427]/60">
                <div className="px-2 text-[11px] font-bold text-[#a4937d] uppercase tracking-wider">职业与机制</div>
                <button
                  type="button"
                  data-codex-tab="masteries"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  副专精与职业搭配
                </button>
                <button
                  type="button"
                  data-codex-tab="breakpoints"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  战斗属性
                </button>
                <button
                  type="button"
                  data-codex-tab="proprietary_systems"
                  className="codex-tab-btn w-full text-left px-2.5 py-1.5 rounded"
                >
                  常见问题
                </button>
              </div>
            </nav>

            <div className="lg:col-span-9 min-w-0">
              <div id="codexBreadcrumbBar" className="text-xs text-[#a4937d] mb-2 flex items-center justify-between">
                <span id="codexActiveBreadcrumbLabel">新手指南 / 新手入门</span>
                <span id="codexSearchStatusLive" aria-live="polite" className="mono-num"></span>
              </div>
              <div id="codexContentContainer" className="pd-codex-content"></div>
              <div id="codexCatalogSearchPane" className="hidden">
                <V41CodexBidirectionalPanel />
              </div>
            </div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
