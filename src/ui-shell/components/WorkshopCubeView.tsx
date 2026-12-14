import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface WorkshopCubeViewProps {
  snapshot?: SimSnapshot;
}

export function WorkshopCubeView(_props: WorkshopCubeViewProps) {
  return (
    <Fragment>
      {/* ==================== TAB 3: 赫拉迪姆祭坛（现代工坊 + 护符/宝珠造物 + 异界星盘） ==================== */}
      <section id="view-workshop" className="hidden space-y-3">
        <div className="d2-card rounded-xl p-3.5 space-y-3">
          {/* v101 §4.2：从行囊直达祭坛时的上下文返回横幅（恢复原容器/子页/配装对象/筛选/滚动/有效UID） */}
          <div
            id="workshopReturnContextBanner"
            className="hidden px-3 py-2 rounded-lg bg-[#1c160d] border border-amber-500/70 flex flex-wrap items-center justify-between gap-2 text-xs"
          ></div>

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
              <button type="button" data-ws="relic_creation" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-indigo-200 border border-stone-800" title="护符粉尘灌注、1×3超大板洗练、宝珠雕琢与世界石基石凝练">
                护符/宝珠造物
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
              <button type="button" data-ws="pandemonium" data-ws-tier="late" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-red-950/80 text-red-200 border border-red-600/70" title="红门三魔神地狱火炬与地表裂隙魔君">
                红门讨伐
              </button>
              <button type="button" data-ws="atlas_embed" data-ws-tier="mid" className="ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-purple-200 border border-stone-800" title="快捷键 Alt+4：庇护所异界星盘天赋树">
                ✦ 异界星盘
              </button>
              <button type="button" data-goto-top-grail="1" className="px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-950/50 hover:bg-amber-900/60 text-amber-200 border border-amber-700/60 transition" title="快捷键 Alt+5：前往顶栏独立【🏆 圣杯】图鉴殿堂">
                🏆 圣杯图鉴
              </button>
            </div>
          </div>

          {/* 工坊各大工艺动态渲染区 */}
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
        </div>
      </section>
    </Fragment>
  );
}
