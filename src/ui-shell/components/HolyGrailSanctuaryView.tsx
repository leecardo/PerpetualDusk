import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface HolyGrailSanctuaryViewProps {
  snapshot?: SimSnapshot;
}

export function HolyGrailSanctuaryView(_props: HolyGrailSanctuaryViewProps) {
  return (
    <Fragment>
      {/* ==================== TOP-LEVEL TAB: 永恒圣杯 (15_GRAIL_REFACTOR.md G01–G18) ==================== */}
      <section id="view-grail" className="hidden pd-grail-section space-y-3">
        {/* 跨页返回提示条（仅由圣典定位进入时展示，返回恢复原筛选与位置） */}
        <div
          id="grailCrossPageReturnBar"
          className="hidden px-3 py-1.5 rounded bg-[#1c1713] border border-[#80623b] text-xs text-[#e4c99b] flex items-center justify-between gap-2"
        >
          <span id="grailCrossPageReturnLabel">来自圣典跨页定位</span>
          <button
            id="btnGrailReturnOrigin"
            type="button"
            className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
          >
            ← 返回来源
          </button>
        </div>

        {/* §3 紧凑首屏横幅：单一总量、比例里程碑刻度轴、下一目标与可折叠神恩详情 */}
        <header className="pd-grail-banner d2-card rounded-md p-3 sm:p-3.5 space-y-2 border border-[#80623b]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2 min-w-0">
              <h2 className="gothic-title text-base sm:text-lg font-bold text-[#e4c99b]">◈ 永恒圣杯</h2>
              <span id="grailActiveCrownDomainLabel" className="text-xs text-[#d2c6b4] truncate">
                圣殿寻宝学徒
              </span>
            </div>
            <span
              id="grailProgressBadge"
              className="mono-num text-sm sm:text-base px-2.5 py-0.5 rounded bg-[#1c1713] border border-[#80623b] text-[#e4c99b] font-bold"
            >
              0 / 0 · 0%
            </span>
          </div>

          {/* 真实比例里程碑轴 (35% / 65% / 90% / 100%) */}
          <div className="space-y-1">
            <div className="relative w-full h-2.5 rounded-full bg-[#0b0908] border border-[#403427] overflow-hidden">
              <div
                id="grailProgressBarFill"
                className="h-full bg-gradient-to-r from-[#80623b] via-[#b88946] to-[#e4c99b]"
                style="width: 0%"
              ></div>
            </div>
            <div
              id="grailMilestoneSteps"
              className="relative w-full h-5 text-[11px] mono-num text-[#a4937d]"
              aria-label="圣杯里程碑进度刻度"
            ></div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
            <div id="grailNextTargetHint" className="text-[#d2c6b4] mono-num">
              下一阶 25% · 赫拉迪姆学者（收集满 40 件终局藏品）
            </div>
            <button
              id="btnToggleGrailBlessingsDrawer"
              type="button"
              aria-expanded="false"
              aria-controls="grailBonusesDrawer"
              className="text-xs font-semibold text-[#d5a65c] hover:underline pd-touch-target"
            >
              神恩详情 ›
            </button>
          </div>

          <div
            id="grailBonusesDrawer"
            className="hidden pt-2 border-t border-[#403427] space-y-2 text-xs text-[#d2c6b4]"
          >
            <div
              id="grailBonusesSummary"
              className="p-2.5 rounded bg-[#1c1713] border border-[#403427] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
            ></div>
          </div>
        </header>

        {/* V4.4-M04 §5.5.3 圣杯置顶「差 1 件圆满」与真实掉落古路点追踪 */}
        <div id="v44GrailOneMissingTracker" className="hidden pd-grail-banner d2-card rounded-md p-3 space-y-2 border border-amber-600/70"></div>

        {/* 手机紧凑分卷触发器 + 独立幻影挑战入口 */}
        <div className="flex lg:hidden items-center justify-between gap-2">
          <button
            id="btnToggleGrailVolumeDrawer"
            type="button"
            aria-expanded="false"
            aria-controls="grailSidebarPanel"
            className="flex-1 px-3 py-2 rounded bg-[#15110e] border border-[#403427] text-xs text-[#e4c99b] font-semibold text-left mono-num pd-touch-target"
          >
            <span id="grailMobileVolumeSummary">全部藏品 ▾</span>
          </button>
          <button
            type="button"
            data-toggle-phantom-drawer="1"
            className="px-3 py-2 rounded bg-[#1c1713] border border-[#80623b] text-xs text-[#e4c99b] font-semibold shrink-0 pd-touch-target"
          >
            幻影挑战 ›
          </button>
        </div>

        {/* §2.1 双栏主工作区：左侧单一分卷目录 (200–240px)，右侧自然滚动图鉴（无 560px 内滚陷阱） */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <aside
            id="grailSidebarPanel"
            className="hidden lg:block lg:col-span-3 d2-card rounded-md p-2.5 space-y-2.5 border border-[#403427]"
          >
            <div className="text-xs font-bold text-[#e4c99b] px-1">圣杯分卷</div>
            <nav
              id="grailCategoryTabs"
              aria-label="圣杯分卷目录"
              className="flex flex-col gap-1 text-xs mono-num"
            ></nav>
            <div className="pt-2 border-t border-[#403427]">
              <button
                id="btnTogglePhantomChallengeDrawer"
                type="button"
                data-toggle-phantom-drawer="1"
                aria-expanded="false"
                aria-controls="grailPhantomChallengeDrawer"
                className="w-full px-2.5 py-2 rounded bg-[#1c1713] hover:bg-[#251e18] border border-[#403427] text-xs text-[#e4c99b] font-semibold flex items-center justify-between pd-touch-target"
              >
                <span>⚔ 幻影挑战</span>
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </aside>

          <div className="lg:col-span-9 d2-card rounded-md p-3 space-y-2.5 border border-[#403427]">
            {/* 搜索与状态筛选栏 */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[190px]">
                <input
                  id="inpGrailSearch"
                  type="text"
                  placeholder="搜索名称、底材、家族、魔神、符文号数…"
                  aria-label="搜索圣杯藏品"
                  className="w-full pl-2.5 pr-7 py-1.5 rounded bg-[#0b0908] border border-[#403427] text-xs text-[#e4c99b] placeholder-[#786d5e] focus:outline-none focus:border-[#d5a65c]"
                />
                <button
                  id="btnClearGrailQueryOnly"
                  type="button"
                  aria-label="清空搜索词"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-xs text-[#a4937d] hover:text-[#e4c99b]"
                >
                  ×
                </button>
              </div>
              <button
                id="btnClearGrailSearch"
                type="button"
                className="ruin-btn px-2.5 py-1.5 text-xs text-[#d2c6b4] pd-touch-target"
              >
                重置筛选
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#403427]">
              <div id="grailStatusFilterBar" className="flex flex-wrap items-center gap-1 text-xs mono-num"></div>
              <span id="grailResultCountLabel" className="text-xs mono-num text-[#a4937d]">
                结果 0 件
              </span>
            </div>

            {/* 固定阅读详情面板（点击或回车打开，Esc 关闭并归位焦点） */}
            <div
              id="grailPinnedDetailPanel"
              role="region"
              aria-label="圣杯藏品固定详情"
              className="hidden p-3 rounded bg-[#1c1713] border border-[#80623b] text-xs text-[#d2c6b4] space-y-2"
            ></div>

            {/* 自然页面滚动藏品网格（已彻底移除 max-h-[560px] overflow-y-auto 双重滚动冲突！） */}
            <div
              id="grailCollectionGrid"
              className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 gap-2.5"
            ></div>
          </div>
        </div>

        {/* §5.1 独立幻影挑战抽屉（保留原有全部 4 个控件 ID，不常驻占据右栏） */}
        <div
          id="grailPhantomChallengeDrawer"
          role="dialog"
          aria-modal="false"
          aria-label="堕落奈非天幻影构建试炼"
          className="hidden d2-card rounded-md p-3.5 space-y-3 border border-[#80623b]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#403427] pb-2">
            <div>
              <h3 className="gothic-title text-sm font-bold text-[#e4c99b]">⚔ 幻影挑战 · 构筑分享码试炼</h3>
              <p className="text-xs text-[#a4937d] mt-0.5">
                导出当前角色构建码、填入预设或粘贴合法分享码发起切磋；打开、粘贴或导出不会自动触发战斗。
              </p>
            </div>
            <button
              id="btnClosePhantomChallengeDrawer"
              type="button"
              className="ruin-btn px-2.5 py-1 text-xs text-[#d2c6b4]"
            >
              收起 ✕
            </button>
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btnExportBuildCode"
                type="button"
                className="px-3 py-1.5 rounded text-xs font-semibold bg-amber-900/60 hover:bg-amber-800/70 border border-amber-600/60 text-amber-100 pd-touch-target"
              >
                导出当前构建码
              </button>
              <button
                id="btnLoadPresetBuildCode"
                type="button"
                className="px-3 py-1.5 rounded text-xs bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 pd-touch-target"
              >
                填入满配电法码
              </button>
            </div>
            <textarea
              id="txtBuildCode"
              rows="3"
              placeholder="粘贴构筑分享码（纯文本校验，非法码不会清空输入）"
              className="w-full rounded bg-[#0b0908] border border-[#403427] p-2.5 text-xs mono-num text-[#e4c99b] focus:outline-none focus:border-[#d5a65c]"
            ></textarea>
            <div id="grailBuildCodeErrorNotice" className="hidden text-xs text-red-300"></div>
            <button
              id="btnChallengeBuildCode"
              type="button"
              className="w-full py-2 rounded text-xs font-bold bg-red-950 hover:bg-red-900 border border-red-600/70 text-red-100 transition pd-touch-target"
            >
              召唤【堕落奈非天幻影】切磋
            </button>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
