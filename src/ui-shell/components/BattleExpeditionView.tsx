import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface BattleExpeditionViewProps {
  snapshot?: SimSnapshot;
}

export function BattleExpeditionView(_props: BattleExpeditionViewProps) {
  return (
    <Fragment>
  {/* ==================== TAB 1: 远征与 25fps 战场 ==================== */}
  <section id="view-battle" className="space-y-3">
    {/* 专家级陨落英灵殿封存横幅（仅当查看已陨落 HC 角色槽时显示） */}
    <div id="fallenHcBanner" className="hidden rounded-xl p-3.5 bg-red-950/80 border-2 border-red-600/80 text-red-100 flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="gothic-title text-sm font-bold text-red-200">英灵殿封存档案 · 专家级奈非天已光荣陨落（只读纪念态）</div>
        <p id="fallenHcEpitaphText" className="text-xs text-red-300 mt-0.5"></p>
      </div>
      <button id="btnCreateSuccessorHc" type="button" className="px-3 py-1.5 rounded text-xs font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50">
        创建新角色继承专家公共箱遗物
      </button>
    </div>

    {/* 视觉重心：末世废墟剧场舞台（纯文字哥特态自动收起动画画布并原位展开英雄/佣兵/怪物详单，保留底栏腰带与佣兵快切） */}
    <div id="visualStageWrapper" className="d2-card p-3 space-y-2">
      <div id="graphicalStageCanvasBlock" className="w-full overflow-hidden border border-[#2b241d] bg-[#070605]">
        <div className="px-2.5 py-1 bg-[#100d0a] border-b border-[#241e18] flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span id="stageTierBadge" className="px-1.5 py-0.2 bg-[#1f1a15] border border-[#5e4b32] text-[#d6be96] font-semibold mono-num" title="按快捷键 G 可切换 HD-2D / FC 8-Bit / 纯文字">HD-2D 剧场</span>
            <span id="stageMasteryKitBadge" className="px-1.5 py-0.2 bg-[#171411] border border-[#3a3126] text-[#c7b38e] mono-num">苍穹司祭</span>
            <span id="narrativeChapterBadge" className="gothic-title px-1.5 py-0.2 bg-[#201810] border border-[#5e492f] text-[#dec79e]">序章 · 罗格营地</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button id="btnToggleHd2dSpriteStyle" type="button" className="ruin-btn px-1.5 py-0.2 text-[11px] text-[#e6cfa3]" title="切换「哥特冷铁写实立绘」与「八方高精像素立绘」">⚔ 写实立绘</button>
            <button id="btnToggleCultGrade" type="button" className="ruin-btn px-1.5 py-0.2 text-[11px] text-[#b9c7d4]" title="切换 ACES 冷铁暗调与余烬原色">🎨 冷铁色调</button>
            <button id="btnPreviewLootBeams" type="button" className="ruin-btn px-1.5 py-0.2 text-[11px] text-[#cbb474]" title="试演暗金/绿装/高号符文通天光柱">✦ 光柱</button>
            <span id="stageTelemetry" className="hidden sm:inline text-[11px] mono-num text-[#8f7c5e] ml-0.5">60fps</span>
          </div>
        </div>
        <canvas id="stageRenderCanvas" className="w-full h-48 sm:h-64 md:h-72 block"></canvas>
      </div>
      {/* 隐藏保留叙事打字机与主题徽标节点（供章节切换与脚本零报错驱动） */}
      <div id="narrativeStageBanner" className="hidden px-2.5 py-1 bg-[#14110e] border border-[#3a2e20] text-[11px] text-[#c7b79e] flex items-center justify-between gap-2">
        <span id="narrativeTypewriterText" className="truncate">篝火余烬在残垣间摇曳。</span>
        <span id="activeThemePillBadge" className="text-[10px] mono-num text-[#9e8a6b] shrink-0">HD-2D</span>
      </div>
      {/* 爆装光柱胶囊条：无高价值掉落时静默收窄，掉落暗金/绿装/20#+时亮起可点击胶囊 */}
      <div id="stageRecentDropsBar" className="hidden flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] mono-num text-[#8e8373]"></div>

      {/* 舞台底栏：单行紧凑实时状态条 + 4格腰带 + 战术详单折叠开关 */}
      <div id="compactBattleHudStrip" className="pt-1.5 border-t border-[#26201a] flex flex-wrap items-center justify-between gap-2 text-xs mono-num">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5" title="先驱当前生命值">
            <span className="text-[11px] text-[#c9b79c]">血</span>
            <div className="w-16 sm:w-20 h-2 rounded bg-stone-950 border border-stone-800 overflow-hidden">
              <div id="compactHeroHpBar" className="h-full bg-red-700 transition-all" style="width:100%"></div>
            </div>
            <span id="compactHeroHpText" className="text-[11px] text-red-200">100%</span>
          </div>
          <div className="flex items-center gap-1.5" title="先驱当前法力值">
            <span className="text-[11px] text-[#9cb3c9]">蓝</span>
            <div className="w-12 sm:w-16 h-2 rounded bg-stone-950 border border-stone-800 overflow-hidden">
              <div id="compactHeroMpBar" className="h-full bg-sky-700 transition-all" style="width:100%"></div>
            </div>
            <span id="compactHeroMpText" className="text-[11px] text-sky-200">100%</span>
          </div>
          <button id="battleHeroXpStrip" type="button" data-goto-charsheet="1" className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#15120d] hover:bg-[#211b13] border border-[#493822] transition cursor-pointer" title="当前角色等级与升级经验进度（点击打开 [C] 角色页查看详细升级差值与境界里程碑）">
            <span id="compactHeroLvlLabel" className="text-[11px] font-bold text-amber-300">Lv.1</span>
            <div className="w-16 sm:w-20 h-2 rounded bg-stone-950 border border-amber-900/60 overflow-hidden">
              <div id="compactHeroXpBar" className="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-200 transition-all" style="width:0%"></div>
            </div>
            <span id="compactHeroXpText" className="text-[11px] text-amber-200">经验 0%</span>
          </button>
          <button id="compactMercHpPill" type="button" className="text-[11px] px-2 py-0.5 rounded bg-[#141813] hover:bg-[#1c241a] border border-[#384d33] text-emerald-300 transition cursor-pointer" title="点击展开/收起契约佣兵快捷切换、光环姿态与穿戴装备面板">🛡 随从 100% ▾</button>
          <button id="btnQuickBuybackMerc" type="button" data-merc-buyback="1" className="hidden text-[11px] px-2 py-0.5 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 font-bold transition cursor-pointer shadow-sm" title="花费金币立即满血买活契约随从并恢复光环（随从阵亡时按快捷键 [4] 亦可直接买活）">🪙 买活</button>
          <span id="dpsReadout" className="text-[11px] px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-amber-300">DPS: 0</span>
          <span id="compactWaveSummary" className="text-[11px] text-[#b5a793] truncate max-w-[180px] sm:max-w-[240px]">待命</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button id="btnDrinkRejuv" type="button" className="px-2 py-1 rounded bg-purple-950/70 hover:bg-purple-900/80 border border-purple-600/50 text-purple-200 text-[11px] transition" title="快捷键 1：饮用大紫瞬回满血蓝">
            紫×<span id="potCountRejuv">4</span>
          </button>
          <button id="btnDrinkHeal" type="button" className="px-2 py-1 rounded bg-red-950/70 hover:bg-red-900/80 border border-red-700/50 text-red-200 text-[11px] transition" title="快捷键 2：饮用超红恢复生命">
            红×<span id="potCountHeal">4</span>
          </button>
          <button id="btnDrinkMana" type="button" className="px-2 py-1 rounded bg-blue-950/70 hover:bg-blue-900/80 border border-blue-700/50 text-blue-200 text-[11px] transition" title="快捷键 3：饮用超蓝恢复法力">
            蓝×<span id="potCountMana">4</span>
          </button>
          <button id="btnFeedMerc" type="button" className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/50 text-amber-200 text-[11px] transition" title="快捷键 4：给契约随从喂药">
            喂佣兵
          </button>
          <button id="btnRefillBelt" type="button" className="px-1.5 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-[11px] text-amber-300" title="补满腰带药水">补药</button>
          <button id="btnQuickToggleLootFilter" type="button" className="px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-600/60 text-[11px] text-emerald-200 transition" title="自动分解劣质白板与普通蓝装为金币粉尘（自动保护多孔底材、无形/超强与黄绿暗金）">🧹秒拆:开</button>
          <button id="btnToggleBattleDetailsDrawer" type="button" className="ruin-btn px-2 py-1 text-[11px] text-[#d6be96]" title="展开/收起帧动作面板、怪物抗性词缀明细与战斗掉落日志">
            详单与日志 ▾
          </button>
        </div>
      </div>

      {/* v68：主动战术瞬发技能与破阵突袭/幻影滑步操控条（支持鼠标点击或 5/6/7/8 + F 热键零后摇瞬发，与 Gambit 自动巡航无缝共存） */}
      <div id="tacticalActiveSkillStrip" className="pt-1.5 border-t border-[#221c16] flex flex-wrap items-center justify-between gap-1.5 text-[11px] mono-num"></div>

      {/* v48：主战场一键展开契约佣兵总控条（无需翻找折叠日志，直接改签四幕佣兵、切光环姿态、买活或点检佣兵装备） */}
      <div id="compactMercQuickDrawer" className="hidden pt-2 border-t border-[#2b241c] text-xs mono-num"></div>
    </div>

    {/* v52：战术帧动作详单、佣兵面板、怪物抗性词缀与战斗日志（纯文字哥特态自动展开作为主视窗；8-Bit/HD-2D 有动画默认收起） */}
    <div id="battleDetailsDrawer" className="hidden grid grid-cols-1 lg:grid-cols-12 gap-3">
      <div id="mobBattleDetailSubTabBar" className="grid grid-cols-3 gap-1.5 md:hidden">
        <button type="button" data-mob-bdet-tab="allies" className="ruin-btn-ember py-1.5 text-xs font-semibold">🛡 先驱&amp;随从</button>
        <button type="button" data-mob-bdet-tab="enemies" className="ruin-btn py-1.5 text-xs font-semibold">👹 敌群抗性</button>
        <button type="button" data-mob-bdet-tab="logs" className="ruin-btn py-1.5 text-xs font-semibold">📜 掉落日志</button>
      </div>
      {/* 左：友方双核帧动作详单 */}
      <div data-mob-bdet-pane="allies" className="lg:col-span-5 d2-card rounded-xl p-3.5 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-stone-800 pb-1.5">
            <span id="friendlyPanelHeaderTitle" className="gothic-title text-xs font-bold text-amber-200">先驱与随从帧级状态</span>
            <span id="tickCounterBadge" className="text-[11px] mono-num text-stone-400">Tick #0 (0.0s)</span>
          </div>
          <div id="heroBattleCard" className="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 space-y-2"></div>
          <div id="mercBattleCard" className="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 space-y-2"></div>
        </div>
      </div>

      {/* 右：怪物抗性词缀明细与战斗掉落日志 */}
      <div data-mob-bdet-right="1" className="lg:col-span-7 d2-card rounded-xl p-3.5 flex flex-col justify-between space-y-3">
        <div data-mob-bdet-pane="enemies" className="mob-pane-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-1.5 mb-2">
            <div>
              <h3 id="currentZoneTitle" className="gothic-title text-xs font-bold text-amber-200">当前区域</h3>
              <p id="currentZoneMod" className="text-[11px] text-[#a59884]"></p>
            </div>
          </div>
          <div id="enemiesContainer" className="space-y-2"></div>
        </div>

        <div data-mob-bdet-pane="logs" className="mob-pane-hidden pt-2 border-t border-stone-800">
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            <span className="text-xs font-semibold text-stone-300">战斗与高价值掉落日志</span>
            <button id="btnClearLog" type="button" className="text-[11px] text-stone-400 hover:text-stone-200">清空日志</button>
          </div>
          <div id="combatLogList" className="h-40 overflow-y-auto rounded-lg bg-black/70 border border-stone-800/90 p-2.5 space-y-1 text-xs mono-num"></div>
        </div>
      </div>
    </div>

    {/* 双轨征战石碑：方案 B【古路点直传速刷（12大五幕地标） + 15层深渊连斩远征】 */}
    <div className="d2-card p-3.5 space-y-2.5">
      {/* 顶行：双轨模式切换器 + 难度 / 多人PP / 恐怖地带 / 撤离控制 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div id="battleTrackModeBar" className="inline-flex rounded overflow-hidden border border-[#5a462c] bg-[#120f0c] text-xs">
            <button type="button" id="btnTrackModeExpedition" data-track-mode="expedition" className="px-2.5 py-1 font-semibold bg-amber-900/80 text-amber-100 transition" title="15层随机分支推进：每深入1层享 +6% MF 与 +2.5% 经验金币连斩加成，击败每幕守关魔神永久点亮对应幕古路点">
              🗺 深渊远征
            </button>
            <button type="button" id="btnTrackModeWaypoint" data-track-mode="waypoint" className="px-2.5 py-1 font-semibold text-stone-300 hover:text-amber-200 transition" title="直接传送至已通关章节的标志性刷宝地标（女伯爵/安姐/劳模/超市/巴尔），无限循环刷宝且享 100% 安全随时入库">
              ✦ 古路点直传 <span id="waypointUnlockCountBadge" className="mono-num text-[10px] text-[#cbb474]">(0/5幕)</span>
            </button>
          </div>

          <span id="dagRealmBadge" className="text-[11px] px-2 py-0.5 font-semibold mono-num bg-[#1a2018] border border-[#3d5238] text-[#a5c89e]">SC</span>
          <div id="dagDifficultySelector" className="inline-flex items-center gap-1 text-[11px] mono-num"></div>
          <button id="btnCyclePlayersCount" type="button" className="px-2 py-0.5 rounded text-[11px] font-bold mono-num bg-amber-950/80 hover:bg-amber-900 border border-amber-500/70 text-amber-200 transition" title="切换 /players 1 / 3 / 5 / 8 多人难度（提高怪物血量与经验金币，压低空掉率）">
            👥 1PP
          </button>
          <button id="btnCycleHellTorment" type="button" className="hidden px-2 py-0.5 rounded text-[11px] font-bold mono-num bg-stone-900 hover:bg-stone-800 border border-stone-600/70 text-stone-200 transition" title="地狱终局深渊苦痛誓约（标准地狱 / 苦痛I / 苦痛II / 绝望III：提升精锐词缀数、自愈与抗性剥离，换取更高魔神特绿MI率、2~3LP潜能率、世界石与最高Lv.99恐怖地带上限）">
            🔥 誓约:标准
          </button>
          <button id="btnChallengeWt3Pinnacle" type="button" className="hidden px-2 py-0.5 rounded text-[11px] font-bold mono-num bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-400/80 text-cyan-100 transition" title="地狱【绝望深渊 III (WT3)】专属巅峰挑战：消耗 1 枚绝望死神印记（或 3 世界石 + 1 余烬）迎战 Lv.115 堕天死神·马萨伊尔，必掉限定 1×1【夺魂圣匣】与保底 2~3LP 绝望限定圣物！">
            💀 巅峰死神
          </button>
          <button id="btnRotateTerrorZone" type="button" className="px-2 py-0.5 rounded text-[11px] font-semibold mono-num bg-purple-950/85 hover:bg-purple-900 border border-purple-500/70 text-purple-200 transition" title="通关当前难度D15巴尔后解锁：恐怖地带怪物等级动态追平 角色Lv+2，经验+45%，破免板与宝珠高爆；点击主动轮换下一幕">
            ⚡ TZ:第1幕
          </button>
          <span id="dagKeystoneBadge" className="hidden xl:inline-block text-[11px] px-2 py-0.5 mono-num bg-[#1d1915] border border-[#4a3e30] text-[#cbb48c]">双专精</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#9c9182] mono-num mr-1" title="随身行囊战利品（4格赫拉迪姆保险匣保底 + 44格扩容次元脏包，满护符仍保底≥34格）">
            行囊 <strong id="expeditionBagCount" className="text-[#e2c68d]">0</strong>
            <span className="hidden sm:inline">(<span id="lockboxCountHud" className="text-[#cbb474]">0/4</span>·<span id="dirtyBagCountHud" className="text-[#c98a5b]">0/44</span>)</span>
          </span>
          <button id="btnBattleQuickAutoEquip" type="button" className="ruin-btn px-2 py-1 text-xs font-semibold text-emerald-300 border-emerald-700/60" title="智能流派一键换装：基于当前主副专精流派（法系FCR/技能/破抗 vs 物理白字/IAS/暴击CB）、急速帧断点、抗性缺口EHP、套装共鸣与核心特效（防冰冻/传送）综合模拟全身净战力，无需更高 iLvl 亦可精准换上更契合的神装，并自动保护未镶嵌符语底材">
            ⚡ 换装
          </button>
          <button id="btnToggleAutoCruise" type="button" className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold" title="切换自动巡航策略（岔路/路点驻停、全自动推进、手动驻留刷怪）">
            ● 巡航
          </button>
          <button id="btnToggleAutoPathfind" type="button" className="px-2.5 py-1 rounded text-xs font-semibold bg-cyan-950/85 hover:bg-cyan-900 border border-cyan-500/65 text-cyan-200 transition" title="经验衰减自动寻路：开启后，当角色在当前地图挂机等级偏高、获取经验因等级差扣减至 ≤62%（高出区域怪物 ≥7 级）时，自动跨过驻留/岔路/路点/魔神门前限制进入下一张地图（在安全路点自动顺带入库）">
            🧭 寻路:开
          </button>
          <button id="btnExtractToStash" type="button" className="ruin-btn px-2.5 py-1 text-xs font-semibold" title="快捷键 E：在营地/古路点/已杀王节点将随身战利品 100% 存入公共宝库">
            回城入库
          </button>
          <button id="btnEmergencyTp" type="button" className="ruin-btn px-2 py-1 text-xs mono-num" title="快捷键 T：紧急捏碎回城卷轴，保底抢救 4 格赫拉迪姆保险匣高价值战利品退回营地">
            回城卷(<span id="tpScrollCountLabel">3</span>)
          </button>
          <button id="btnToggleMoreExpedition" type="button" className="ruin-btn px-2 py-1 text-xs text-[#968b7b]" title="展开深渊指标、保险匣预览与压测工具">
            ▾
          </button>
        </div>
      </div>

      {/* 远征/速刷单行进度与快捷破阻条 */}
      <div id="expeditionAutoGuideStrip" className="px-3 py-2 rounded-lg bg-[#110f0d] border border-[#3a3024] space-y-1.5 text-xs mono-num"></div>

      {/* 古路点直传面板（仅在 battleTrackMode === 'waypoint' 时显示） */}
      <div id="waypointDirectPanel" className="hidden space-y-2 pt-1"></div>

      {/* 巡航驻停提示条 */}
      <div id="cruisePauseBanner" className="hidden px-3 py-1.5 bg-[#211910] border-l-2 border-[#c28e46] text-xs text-[#e8d5b5] flex flex-wrap items-center justify-between gap-2">
        <span id="cruisePauseReasonText">前方出现岔路石碑，请抉择路线。</span>
        <span className="text-[11px] text-[#a39176] mono-num">选定后自动恢复</span>
      </div>

      {/* 15 层简洁圆点步进轴 */}
      <div id="dagDepthStepper" className="flex flex-wrap items-center gap-1 text-[11px] mono-num"></div>

      {/* 当前所在层与下一步可达分支石碑 */}
      <div id="roguelikeMapGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"></div>

      {/* 次级折叠抽屉：深渊剥离读数、双轨保险匣明细与压测按钮 */}
      <div id="expeditionExtraDrawer" className="hidden pt-2 border-t border-[#26201a] space-y-2">
        <p id="deliriumMetricsHud" className="text-[11px] text-[#a89b89] mono-num">深渊 D0</p>
        <div id="dualSatchelPreview" className="grid grid-cols-1 lg:grid-cols-12 gap-2 text-xs"></div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button id="btnSpawnPhantom" type="button" className="ruin-btn px-2.5 py-1 text-xs">召唤幻影乱入</button>
          <button id="btnSimulateLethal" type="button" className="ruin-btn px-2.5 py-1 text-xs text-[#c77b7b]">测试致死结算</button>
          <button id="btnNewExpedition" type="button" className="ruin-btn px-2.5 py-1 text-xs">重置远征轮次</button>
        </div>
      </div>
    </div>

  </section>

    </Fragment>
  );
}
