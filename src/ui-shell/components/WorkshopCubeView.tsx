import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface WorkshopCubeViewProps {
  snapshot?: SimSnapshot;
}

export function WorkshopCubeView(_props: WorkshopCubeViewProps) {
  return (
    <Fragment>
  {/* ==================== TAB 3: 赫拉迪姆现代工坊 ==================== */}
  {/* ==================== TAB: 赫拉迪姆祭坛（合并现代工坊 + 异界星盘 + 圣杯图鉴/幻影码） ==================== */}
  <section id="view-workshop" className="hidden space-y-3">
    <div className="d2-card rounded-xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5" id="workshopSubNav">
          <button type="button" data-ws="runeword" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60" title="符文镶嵌与 15# 海尔洗孔">
            符文镶嵌
          </button>
          <button type="button" data-ws="cube_socket" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-sky-300 border border-stone-800" title="方块 1d6 打孔、拉苏克满孔与底材升阶">
            打孔升阶
          </button>
          <button type="button" data-ws="fp" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-800" title="FP 锻造潜能定向洗练">
            FP洗练
          </button>
          <button type="button" data-ws="gamble" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-yellow-300 border border-yellow-700/60" title="基德金币赌博与传送聚气杖商店">
            基德赌博
          </button>
          <button type="button" data-ws="caster_craft" data-ws-tier="mid" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 q-crafted border border-stone-800" title="手工施法橙装与职业绿装转换">
            橙装绿套
          </button>
          <button type="button" data-ws="lp" data-ws-tier="late" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-800" title="LP 暗金吞噬高阶亮金合成永恒紫装">
            LP吞噬
          </button>
          <button type="button" data-ws="corrupt" data-ws-tier="late" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-red-300 border border-stone-800" title="世界之石碎片腐化祭坛">
            腐化祭坛
          </button>
          <button type="button" data-ws="pandemonium" data-ws-tier="late" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-red-950/80 text-red-200 border border-red-600/70" title="红门三魔神地狱火炬与地表超级暗黑">
            红门讨伐
          </button>
          <button type="button" data-ws="atlas_embed" data-ws-tier="mid" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-purple-200 border border-stone-800" title="快捷键 Alt+4：庇护所异界星盘天赋树">
            ✦ 异界星盘
          </button>
          <button type="button" data-ws="grail_embed" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-amber-200 border border-stone-800" title="快捷键 Alt+5：赫拉迪姆圣杯图鉴与异步幻影挑战码">
            🏆 圣杯图鉴
          </button>
        </div>
      </div>

      {/* 工坊 8 大工艺动态渲染区 */}
      <div id="workshopContentArea"></div>

      {/* 内嵌子页：庇护所异界星盘（原 #view-gambit 右侧，保留完整 ID） */}
      <div id="view-gambit" className="hidden pt-1">
        <div className="d2-card rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
            <h2 className="gothic-title text-sm font-bold text-purple-200" title="击败精英与守关魔神获取星盘点，永久定制刷宝生态">庇护所异界星盘</h2>
            <div>
              <span className="text-xs text-stone-400">可用星盘点：</span>
              <span id="atlasPointsBadge" className="text-sm font-bold text-purple-300 mono-num">0</span>
              <button id="btnResetAtlas" type="button" className="ml-2 text-[11px] px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300">洗点</button>
            </div>
          </div>
          <div id="atlasNodesList" className="grid grid-cols-1 md:grid-cols-2 gap-2"></div>
        </div>
      </div>

      {/* 内嵌子页：圣杯图鉴与幻影构建码（原 #view-grail，保留完整 ID） */}
      <div id="view-grail" className="hidden pt-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 d2-card rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-stone-800 pb-2">
              <h2 className="gothic-title text-sm font-bold text-amber-200" title="首次掉落暗金、绿装或合成符文之语自动点亮跨周目永久加成">赫拉迪姆圣杯图鉴</h2>
              <span id="grailProgressBadge" className="text-xs mono-num px-2 py-1 rounded bg-amber-950/80 border border-amber-700/50 text-amber-200">进度 0/11</span>
            </div>
            <div id="grailBonusesSummary" className="p-2.5 rounded-lg bg-stone-900/90 border border-amber-900/50 text-xs text-amber-100 grid grid-cols-2 sm:grid-cols-3 gap-2"></div>
            <div id="grailCollectionGrid" className="grid grid-cols-2 sm:grid-cols-3 gap-2"></div>
          </div>

          <div className="lg:col-span-5 d2-card rounded-xl p-3.5 space-y-3">
            <div className="border-b border-stone-800 pb-2">
              <h2 className="gothic-title text-sm font-bold text-red-200" title="导出当前配装分享码，或解析他人分享码召唤高爆率幻影强敌乱入战场">堕落奈非天幻影码</h2>
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button id="btnExportBuildCode" type="button" className="px-3 py-1.5 rounded text-xs font-semibold bg-amber-900/60 hover:bg-amber-800/70 border border-amber-600/60 text-amber-100">
                  导出当前构建码
                </button>
                <button id="btnLoadPresetBuildCode" type="button" className="px-3 py-1.5 rounded text-xs bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200">
                  填入满配电法码
                </button>
              </div>
              <textarea id="txtBuildCode" rows="4" placeholder="粘贴 D2R-IDLE-... 构建分享码" className="w-full rounded-lg bg-black/80 border border-stone-700 p-2.5 text-xs mono-num text-amber-200 focus:outline-none focus:border-amber-500"></textarea>
              <button id="btnChallengeBuildCode" type="button" className="w-full py-2 rounded-lg text-xs font-bold bg-red-950 hover:bg-red-900 border border-red-600/70 text-red-100 transition">
                召唤【堕落奈非天幻影】切磋
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

    </Fragment>
  );
}
