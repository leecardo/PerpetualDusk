import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface HolyGrailSanctuaryViewProps {
  snapshot?: SimSnapshot;
}

export function HolyGrailSanctuaryView(_props: HolyGrailSanctuaryViewProps) {
  return (
    <Fragment>
      {/* ==================== TOP-LEVEL TAB: 赫拉迪姆圣杯图鉴殿堂 (Holy Grail Sanctuary) ==================== */}
      <section id="view-grail" className="hidden space-y-3.5">
        {/* 顶部总进度冠冕横幅与四大里程碑神恩 */}
        <div className="d2-card rounded-xl p-4 space-y-3 border border-amber-600/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
            <div>
              <h2 className="gothic-title text-base font-bold text-amber-200">
                🏆 赫拉迪姆永恒圣杯殿堂 (Holy Grail Compendium)
              </h2>
              <p className="text-[11px] text-stone-400 mt-0.5">
                首次掉落暗金、五幕魔神特绿(MI)、13套绿装、唤醒符文之语或拾取古符文即永久点亮同域圣杯，跨角色共享全局寻宝与变量防垫底神恩
              </p>
            </div>
            <span
              id="grailProgressBadge"
              className="text-xs mono-num px-2.5 py-1 rounded bg-amber-950/85 border border-amber-500/60 text-amber-200 font-semibold"
            >
              圣杯总进度 0%
            </span>
          </div>

          {/* 进度条 + 四阶里程碑刻度 */}
          <div className="space-y-1.5">
            <div className="w-full h-3 rounded-full bg-black/80 border border-stone-800 overflow-hidden p-0.5">
              <div
                id="grailProgressBarFill"
                className="h-full rounded-full bg-gradient-to-r from-amber-700 via-yellow-500 to-amber-200 transition-all duration-300"
                style="width: 0%"
              ></div>
            </div>
            <div id="grailMilestoneSteps" className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] mono-num"></div>
          </div>

          <div
            id="grailBonusesSummary"
            className="p-2.5 rounded-lg bg-stone-900/90 border border-amber-900/50 text-xs text-amber-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
          ></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* 左 8 列：分类圣杯名录、已点亮/未收集掉落出处检索 */}
          <div className="lg:col-span-8 d2-card rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div id="grailCategoryTabs" className="flex flex-wrap items-center gap-1 text-xs mono-num"></div>
              <div id="grailStatusFilterBar" className="flex items-center gap-1 text-[11px] mono-num"></div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                id="inpGrailSearch"
                type="text"
                placeholder="🔍 搜索圣物名称 / 套装家族 / 掉落魔神 / 底材 / 符文号数..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-[#0c0a09] border border-[#383027] text-xs text-[#e5d4b7] placeholder-[#786d5e] focus:outline-none focus:border-[#d4af37]"
              />
              <button
                id="btnClearGrailSearch"
                type="button"
                className="ruin-btn px-2.5 py-1.5 text-xs text-stone-300"
              >
                清空筛选
              </button>
            </div>

            <div
              id="grailCollectionGrid"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 max-h-[560px] overflow-y-auto pr-1"
            ></div>
          </div>

          {/* 右 4 列：各分类收集统计看板 + 堕落奈非天幻影构建挑战码 */}
          <div className="lg:col-span-4 space-y-3">
            <div id="grailCategoryBreakdownCard" className="d2-card rounded-xl p-3.5 space-y-2 text-xs"></div>

            <div className="d2-card rounded-xl p-3.5 space-y-3">
              <div className="border-b border-stone-800 pb-2">
                <h3
                  className="gothic-title text-sm font-bold text-red-200"
                  title="导出当前毕业配装分享码，或解析他人分享码召唤高爆率幻影强敌乱入战场"
                >
                  ⚔ 堕落奈非天幻影构建码
                </h3>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  导出当前圣杯毕业构建码分享，或召唤满配奈非天幻影切磋试炼
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="btnExportBuildCode"
                    type="button"
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-amber-900/60 hover:bg-amber-800/70 border border-amber-600/60 text-amber-100"
                  >
                    导出当前构建码
                  </button>
                  <button
                    id="btnLoadPresetBuildCode"
                    type="button"
                    className="px-3 py-1.5 rounded text-xs bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200"
                  >
                    填入满配电法码
                  </button>
                </div>
                <textarea
                  id="txtBuildCode"
                  rows="4"
                  placeholder="粘贴 PD-BUILD-... 构建分享码"
                  className="w-full rounded-lg bg-black/80 border border-stone-700 p-2.5 text-xs mono-num text-amber-200 focus:outline-none focus:border-amber-500"
                ></textarea>
                <button
                  id="btnChallengeBuildCode"
                  type="button"
                  className="w-full py-2 rounded-lg text-xs font-bold bg-red-950 hover:bg-red-900 border border-red-600/70 text-red-100 transition"
                >
                  召唤【堕落奈非天幻影】切磋
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
