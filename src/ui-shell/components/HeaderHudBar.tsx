import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { APP_RELEASE_VERSION } from '../../releaseVersion';

export interface HeaderHudBarProps {
  snapshot?: SimSnapshot;
}

export function HeaderHudBar(_props: HeaderHudBarProps) {
  return (
    <Fragment>
{/* HD-2D 剧场四周暗角渐变层（纯展示 pointer-events-none，哥特与8-Bit模式自动隐藏） */}
<div id="hd2dVignetteOverlay" aria-hidden="true"></div>

{/* v74 单排合一紧凑圣殿顶栏（全档位字号锁定单行不折行：左先驱切换 | 中六大主导航 | 右暂停/倍速/视图/字体/引擎控制） */}
<header className="pd-topbar-shell sticky top-0 z-30 border-b border-[#2c251e] bg-[#0c0b09]/95 backdrop-blur-md">
  <div className="pd-topbar-row mx-auto px-2.5 min-h-[46px] py-1 flex items-center justify-between gap-1.5">
    {/* 左：紧凑先驱铭牌 + 篝火入口 */}
    <div className="flex items-center gap-1.5 min-w-0 shrink-0">
      <div className="hidden 2xl:flex w-6 h-6 bg-[#1c1713] border border-[#6e5638] items-center justify-center text-[#c9a86a] font-bold gothic-title text-xs shadow-inner shrink-0">
        ☬
      </div>
      <span id="hudTopReleaseVersionBadge" data-release-version={APP_RELEASE_VERSION} className="hidden xl:inline-block pd-tb-badge px-1.5 py-0.5 rounded bg-[#1b150e] border border-amber-500/65 text-amber-200 font-bold mono-num shrink-0" title={`当前运行版本 ${APP_RELEASE_VERSION}`}>
        {APP_RELEASE_VERSION}
      </span>
      <button id="btnToggleRosterDrawer" type="button" className="ruin-btn px-2 py-1 flex items-center gap-1.5 text-left min-w-0" title="切换角色、安排驻守或备份存档">
        <span id="hudHeroLevelBadge" className="pd-tb-badge px-1.5 py-0.2 bg-amber-950/90 border border-amber-500/70 text-amber-200 font-bold mono-num shrink-0">Lv.1 · 0%</span>
        <div className="flex flex-col min-w-0">
          <span id="hudHeroSub" className="pd-tb-sub text-[#e6d5b8] mono-num truncate max-w-[108px] xl:max-w-[165px]">尚未创建角色</span>
          <div className="w-full h-1 rounded-full bg-black/85 border border-[#3a2f22] overflow-hidden mt-0.5">
            <div id="hudHeroXpMiniBar" className="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-200 transition-all" style="width:0%"></div>
          </div>
        </div>
        <span id="hudTzBadge" className="hidden 2xl:inline-block pd-tb-badge px-1.5 py-0.2 bg-[#1e1a16] border border-[#4a3e31] text-[#d6be96] mono-num shrink-0">区域 Lv.1</span>
        <span className="text-[#a88958] pd-tb-badge shrink-0">▾</span>
      </button>
      <button id="btnOpenCampfireHall" type="button" className="ruin-btn-ember pd-tb-btn px-2 py-1 font-semibold shrink-0" title="快捷键 H：返回篝火，选择或创建角色">
        🔥 选人
      </button>
    </div>

    {/* 中：六大核心主导航（征战 / 角色 / 行囊 / 祭坛 / 圣杯 / 圣典 一排直达） */}
    <nav id="mainTabNav" className="flex items-center gap-1 shrink-0">
      <button type="button" data-tab="battle" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn-ember" title="快捷键 Alt+1：推进远征，或传送到已解锁的古路点反复战斗">
        ⚔ 征战
      </button>
      <button type="button" data-tab="character" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn" title="快捷键 C：分配属性点、学习专精技能。按 Alt+4 直接设置自动战术">
        ✦ 角色<span id="navUnspentPtsBadge" className="hidden ml-1 px-1 bg-[#85581a] border border-[#e3c678] text-[#fff6db] mono-num pd-tb-mini">+0</span>
      </button>
      <button type="button" data-tab="inventory" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn" title="快捷键 Alt+2：穿戴装备、整理背包和仓库、管理圣物匣与材料">
        ❖ 行囊
      </button>
      <button id="navTabWorkshopBtn" type="button" data-tab="workshop" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn" title="快捷键 Alt+3：给装备打孔、镶嵌符文或洗练词缀">
        ⚒ 祭坛
      </button>
      <button id="navTabGrailBtn" type="button" data-tab="grail" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn text-amber-200" title="快捷键 Alt+5：查看暗金、职业套装和特绿装备的收集进度与掉落地点">
        🏆 圣杯<span id="navGrailPctBadge" className="ml-1 px-1 bg-[#2a2013] border border-[#8c6d32] text-[#f3d796] mono-num pd-tb-mini">0%</span>
      </button>
      <button id="btnTopOpenCodex" type="button" data-tab="codex" className="tab-btn pd-tb-btn px-2 xl:px-2.5 py-1 font-semibold ruin-btn text-[#d6be8a]" title="快捷键 W：查技能、职业搭配和符文配方">
        📖 圣典
      </button>
    </nav>

    {/* 右：单排内嵌播放、倍速、视图、字体与系统控制组（不再折落至第二排） */}
    <div className="flex items-center gap-1 pl-1.5 border-l border-[#2c241b] shrink-0">
      <button id="btnTogglePause" type="button" className="ruin-btn pd-tb-btn px-2 py-1 font-medium" title="快捷键 Space：暂停或恢复战斗">
        暂停
      </button>
      <button id="btnCycleSpeed" type="button" className="ruin-btn pd-tb-btn px-1.5 py-1 mono-num" title="快捷键 S：切换 1x / 2x / 5x 挂机倍速">
        1x
      </button>
      <button
        id="btnTogglePowerSave"
        type="button"
        aria-pressed="false"
        aria-label="省电挂机：已关闭（点击开启，冻结战斗画面降低功耗）"
        className="ruin-btn pd-tb-btn px-2 py-1 font-medium text-sky-200"
        title="开启省电挂机：冻结战斗画面（0 FPS）并合并常规状态刷新，不改变战斗倍速与收益"
      >
        <span data-power-save-full="1" className="hidden xl:inline">省电挂机: 关</span>
        <span data-power-save-compact="1" className="xl:hidden">省电:关</span>
      </button>
      <button id="btnCycleRenderTier" type="button" className="ruin-btn-ember pd-tb-btn px-2 py-1 font-semibold" title="快捷键 G：切换战斗画面（HD-2D、8-Bit、纯文字）">
        HD-2D
      </button>
      <button id="btnCycleFontScale" type="button" className="ruin-btn pd-tb-btn px-2 py-1 font-semibold text-amber-200" title="切换字号：舒适、超大、紧凑">
        Aa 舒适
      </button>
      <button id="btnToggleSanctuaryMenu" type="button" className="ruin-btn pd-tb-btn px-1.5 py-1 text-[#c7b089]" title="设置界面、特效和音效，查看快捷键或模拟离线收益">
        ⚙
      </button>
    </div>
  </div>

  {/* 按需展开抽屉 A：多角色先驱名册、改名、排序与存档导入导出 */}
  <div id="rosterCollapseDrawer" className="hidden border-t border-[#2c251e] bg-[#110f0d]/98">
    <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs gothic-title text-[#b59c73] mr-1">先驱名册:</span>
        <div id="slotSwitcherPills" className="flex flex-wrap items-center gap-1.5"></div>
        <button id="btnOpenNewSlotModal" type="button" className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold">
          + 新建存档角色
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <div id="topRosterSortBar" className="inline-flex items-center gap-1 mr-1">
          <span className="text-[11px] text-[#8f8270]">排序:</span>
          <button type="button" data-roster-sort="level_desc" className="ruin-btn px-2 py-0.5 text-[11px]" title="按角色等级从高到低排序">等级↓</button>
          <button type="button" data-roster-sort="realm_group" className="ruin-btn px-2 py-0.5 text-[11px]" title="按游戏模式分组">模式</button>
          <button type="button" data-roster-sort="mastery" className="ruin-btn px-2 py-0.5 text-[11px]" title="按主专精分组">主专精</button>
        </div>
        <button id="btnOpenDispatchOnly" type="button" className="ruin-btn px-2.5 py-1">
          派遣角色驻守
        </button>
        <button id="btnOpenArchiveModal" type="button" className="hidden ruin-btn px-2.5 py-1">
          存档库 / 导入导出 / 英灵殿
        </button>
        <button id="btnHudOpenV41Panel" type="button" className="ruin-btn px-2.5 py-1 text-amber-200">
          存档备份与新建角色
        </button>
      </div>
    </div>
  </div>

  {/* 按需展开抽屉 B：常用偏好、离线推演、声学控制与折叠式高级诊断（保持主界面清爽无仪表盘噪音） */}
  <div id="sanctuaryEngineDrawer" className="hidden border-t border-[#2c251e] bg-[#110f0d]/98">
    <div className="max-w-7xl mx-auto px-4 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div id="hudBreakpoints" className="flex flex-wrap items-center gap-1.5 text-xs mono-num"></div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs mono-num">
          <button id="btnToggleUiCleanMode" type="button" className="ruin-btn px-2.5 py-1 text-[#e3c678]" title="按进度显示功能入口，或始终显示全部入口。不会改变游戏难度。">
            界面：按进度显示
          </button>
          <button id="btnOfflineSim" type="button" className="ruin-btn-ember px-2.5 py-1 font-semibold">
            模拟离线 2 小时
          </button>
          <button id="btnToggleLowFx" type="button" className="ruin-btn px-2.5 py-1 text-sky-200" title="低特效/减动态开关：关闭震屏、频闪与拖尾，保留清晰轮廓、数字与预警（绝不改变战斗结算）">
            特效: 标准
          </button>
          <button id="btnToggleAudio" type="button" className="ruin-btn px-2.5 py-1">
            音效: 关
          </button>
          <button id="btnOpenTacticalDrawerTop" type="button" className="ruin-btn px-2.5 py-1">
            音量与快捷键 [D]
          </button>
          <button id="btnOpenWipeAllFromDrawer" type="button" className="hidden px-2 py-1 rounded bg-red-950/75 hover:bg-red-900 border border-red-700/70 text-red-200 font-semibold transition" aria-hidden="true">
            ☠ 清空全部存档
          </button>
        </div>
      </div>
      <details className="pt-1.5 border-t border-[#251f19] text-xs mono-num">
        <summary className="cursor-pointer select-none text-[11px] text-[#8f8270] hover:text-[#c7b089]">
          存档状态与开发者工具
        </summary>
        <div className="pt-2 flex flex-wrap items-center gap-1.5">
          <span id="workerClockBadge" className="px-2 py-1 bg-[#181512] border border-[#332c24] text-[#9b8f7e]">
            Worker: 启动中...
          </span>
          <span id="idbStatusBadge" className="px-2 py-1 bg-[#181512] border border-[#332c24] text-[#9b8f7e]">
            IDB: 初始化中...
          </span>
          <button id="btnFlushSaveNow" type="button" className="ruin-btn px-2 py-1">
            立即保存
          </button>
          <button id="btnOpenDevInspector" type="button" className="ruin-btn px-2.5 py-1 text-emerald-300 border-emerald-800/70" title="快捷键 [~]：开发者看门狗、伤害公式拆解与沙盒测试台">
            🛠 开发者调试台 [~]
          </button>
        </div>
      </details>
    </div>
  </div>
</header>

    </Fragment>
  );
}
