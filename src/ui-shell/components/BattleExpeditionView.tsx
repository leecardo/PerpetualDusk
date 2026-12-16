import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface BattleExpeditionViewProps {
  snapshot?: SimSnapshot;
}

/**
 * 14 · 征战页面重构 (`docs/14_BATTLE_REFACTOR.md` + `docs/v3/UI.md`, `14:B01–B22`)
 * 仅保留【战场】与【远征】两大外框：
 *  - 两行清晰战场页头（真实地图名 + 运行/最优先风险状态 + 战场设置；技术读数收入设置诊断区）
 *  - 固定槽位 HUD（角色血蓝经验、`5–8` 技能、`9` 第五槽、`F` 位移、`1–4` 药水与随从）
 *  - 定高近期战利品单行
 *  - 单条五幕 `D0–D15` 路线轴 + 下一路点/下一魔神 + 单条本层清剿进度 + 物理分隔的紧急回城 [T] 与安全入库 [E]
 *  - 纯文字模式隐藏画布零空白并默认展开实战/三维分账/只读离线战报详情（不新增玩家训练场）
 */
export function BattleExpeditionView(_props: BattleExpeditionViewProps) {
  return (
    <Fragment>
      <section id="view-battle" className="space-y-3 text-[#D2C6B4]">
        {/* 专家陨落只读封存横幅 */}
        <div
          id="fallenHcBanner"
          className="hidden p-3.5 bg-[#261110] border-2 border-[#CF6860] text-[#f5d0cc] flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <div className="gothic-title text-sm font-bold">英灵殿封存档案 · 专家先驱已光荣陨落（只读纪念态）</div>
            <p id="fallenHcEpitaphText" className="text-xs opacity-90 mt-0.5"></p>
          </div>
          <button
            id="btnCreateSuccessorHc"
            type="button"
            className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold ruin-btn-ember"
          >
            前往篝火创建新先驱继承专家公共仓
          </button>
        </div>

        {/* ==================== 主卡一：战场与固定槽位 HUD ==================== */}
        <div id="visualStageWrapper" className="d2-card bg-[#15110E] border border-[#403427] p-3 space-y-2.5">
          {/* 4.1 标题两行（位于画布块之外，确保纯文字模式隐藏画布时标题与状态完整保留！） */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#403427]/70 pb-2">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="narrativeChapterBadge" className="gothic-title text-base sm:text-lg font-bold text-[#E4C99B]">
                  营地 · 罗格先祖营地
                </h2>
                <span
                  id="stageMasteryKitBadge"
                  className="px-2 py-0.5 text-[11px] mono-num bg-[#1C1713] border border-[#403427] text-[#D2C6B4]"
                >
                  元素法师 · 雷霆秘术
                </span>
                <span
                  id="battleHeaderDpsBadge"
                  className="hidden px-2 py-0.5 text-[11px] mono-num bg-[#221A11] border border-[#9E783E] text-[#FFD18A] font-bold"
                  title="近 5 秒窗口主角与契约随从合计实时秒伤 (DPS)"
                >
                  ⚔ 实时秒伤 0 DPS
                </span>
              </div>
              <div className="text-xs mono-num text-[#A4937D] flex flex-wrap items-center gap-1.5">
                <span id="deliriumMetricsHud">深渊远征 D0/15</span>
                <span>·</span>
                <span id="dagRealmBadge" className="text-[#79AD89] font-semibold">
                  普通 SC
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 relative">
              <span
                id="stageTierBadge"
                className="hidden px-2 py-1 text-[11px] mono-num bg-[#1C1713] border border-[#80623B] text-[#E4C99B]"
                title="按 G 切换 HD-2D / FC 8-Bit / 纯文字"
              >
                HD-2D
              </span>
              <details className="relative">
                <summary className="list-none min-h-[36px] px-2.5 py-1 ruin-btn text-xs text-[#D2C6B4] cursor-pointer flex items-center">
                  战场设置
                </summary>
                <div className="absolute right-0 mt-1 w-56 z-30 bg-[#15110E] border border-[#80623B] p-2 shadow-xl space-y-1.5 text-xs">
                  <button
                    id="btnToggleHd2dSpriteStyle"
                    type="button"
                    className="w-full min-h-[36px] text-left px-2 py-1 ruin-btn text-[11px]"
                  >
                    切换立绘风格
                  </button>
                  <button
                    id="btnToggleCultGrade"
                    type="button"
                    className="w-full min-h-[36px] text-left px-2 py-1 ruin-btn text-[11px]"
                  >
                    切换冷铁色调
                  </button>
                  <details className="pt-1 border-t border-[#403427]">
                    <summary className="cursor-pointer select-none text-[11px] text-[#8f8270] hover:text-[#D2C6B4] py-0.5">
                      画面调试与诊断
                    </summary>
                    <div className="pt-1.5 space-y-1.5">
                      <button
                        id="btnPreviewLootBeams"
                        type="button"
                        className="w-full min-h-[34px] text-left px-2 py-1 ruin-btn text-[11px]"
                      >
                        试演光柱（不产生物品）
                      </button>
                      <div className="text-[11px] mono-num text-[#A4937D] flex items-center justify-between px-1">
                        <span>渲染诊断:</span>
                        <span id="stageTelemetry">60fps</span>
                      </div>
                    </div>
                  </details>
                </div>
              </details>
            </div>
          </div>

          {/* 战斗画布 + 底部暗角不拦截指针覆盖层（左下 DPS，右下 波次/残敌） */}
          <div id="graphicalStageCanvasBlock" className="relative w-full overflow-hidden border border-[#403427] bg-[#0B0908]">
            <canvas id="stageRenderCanvas" className="w-full h-44 sm:h-60 md:h-72 block"></canvas>
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 px-3 py-1.5 flex items-center justify-between text-xs mono-num"
              style="background: linear-gradient(to top, rgba(11,9,8,0.86), rgba(11,9,8,0));"
            >
              <span id="dpsReadout" className="text-[#FFD18A] font-bold">
                当前秒伤 DPS: 0
              </span>
              <span id="compactWaveSummary" className="text-[#D2C6B4]">
                待命
              </span>
            </div>
          </div>

          <div id="narrativeStageBanner" className="hidden">
            <span id="narrativeTypewriterText"></span>
            <span id="activeThemePillBadge">HD-2D</span>
          </div>

          {/* 4.2 固定分区 HUD（生命/法力/经验 + 5–8/9/F 固定技能槽 + 1–4 药水与随从） */}
          <div id="compactBattleHudStrip" className="pt-2 border-t border-[#403427]/70 space-y-2 text-xs mono-num">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* 左：角色血蓝 */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[#D2C6B4]">生命</span>
                  <div className="w-20 sm:w-24 h-2.5 bg-[#0B0908] border border-[#403427] overflow-hidden">
                    <div id="compactHeroHpBar" className="h-full bg-[#A83232]" style="width:100%"></div>
                  </div>
                  <span id="compactHeroHpText" className="text-xs text-[#E4C99B]">
                    100%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[#D2C6B4]">法力</span>
                  <div className="w-16 sm:w-20 h-2.5 bg-[#0B0908] border border-[#403427] overflow-hidden">
                    <div id="compactHeroMpBar" className="h-full bg-[#356D99]" style="width:100%"></div>
                  </div>
                  <span id="compactHeroMpText" className="text-xs text-[#D2C6B4]">
                    100%
                  </span>
                </div>
              </div>

              {/* 右：1–4 腰带与随从补药/买活 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  id="btnDrinkRejuv"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 bg-[#1C1713] border border-[#80623B] text-[#E4C99B] text-xs"
                  title="快捷键 1：大紫药水"
                >
                  紫 <span id="potCountRejuv">4</span>
                </button>
                <button
                  id="btnDrinkHeal"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 bg-[#1C1713] border border-[#A83232] text-[#f2c6c2] text-xs"
                  title="快捷键 2：生命药水"
                >
                  红 <span id="potCountHeal">4</span>
                </button>
                <button
                  id="btnDrinkMana"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 bg-[#1C1713] border border-[#356D99] text-[#c2ddf2] text-xs"
                  title="快捷键 3：法力药水"
                >
                  蓝 <span id="potCountMana">4</span>
                </button>
                <button
                  id="btnFeedMerc"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 bg-[#1C1713] border border-[#403427] text-[#D2C6B4] text-xs"
                  title="快捷键 4：喂随从"
                >
                  随从药
                </button>
                <button
                  id="btnQuickBuybackMerc"
                  type="button"
                  data-merc-buyback="1"
                  className="hidden min-h-[38px] px-2.5 py-1 ruin-btn-ember text-xs font-bold"
                >
                  买活随从
                </button>
                <button
                  id="compactMercHpPill"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 bg-[#1C1713] border border-[#403427] text-[#79AD89] text-xs"
                >
                  随从 100% ▾
                </button>
                <button
                  id="btnRefillBelt"
                  type="button"
                  className="min-h-[38px] px-2.5 py-1 ruin-btn text-xs text-[#E4C99B]"
                >
                  补药
                </button>
              </div>
            </div>

            {/* 中：固定槽位技能栏（5–8 + 9 跨职第五槽 + F 位移） */}
            <div
              id="tacticalActiveSkillStrip"
              className="pt-1.5 border-t border-[#403427]/50 flex flex-wrap items-center justify-between gap-1.5 text-xs mono-num"
            ></div>

            {/* 底：贯穿式经验进度条 */}
            <button
              id="battleHeroXpStrip"
              type="button"
              data-goto-charsheet="1"
              className="w-full flex items-center justify-between gap-2 px-2 py-1 bg-[#1C1713] border border-[#403427] hover:border-[#D5A65C] text-[11px]"
            >
              <span id="compactHeroLvlLabel" className="font-bold text-[#E4C99B]">
                Lv.1
              </span>
              <div className="flex-1 h-1.5 bg-[#0B0908] overflow-hidden">
                <div id="compactHeroXpBar" className="h-full bg-[#D5A65C]" style="width:0%"></div>
              </div>
              <span id="compactHeroXpText" className="text-[#D2C6B4]">
                经验 0%
              </span>
            </button>
          </div>

          <div id="compactMercQuickDrawer" className="hidden pt-2 border-t border-[#403427] text-xs mono-num"></div>
        </div>

        {/* 4.3 定高单行近期战利品条（无记录同高显示“暂无高价值掉落”、秒拆开关与日志详情入口） */}
        <div className="min-h-[40px] px-3 py-1.5 bg-[#15110E] border border-[#403427] flex flex-wrap items-center justify-between gap-2 text-xs mono-num">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[#A4937D] shrink-0">近期战利品</span>
            <div id="stageRecentDropsBar" className="flex flex-wrap items-center gap-1.5 min-w-0 text-[11px] text-[#A4937D]">
              暂无高价值掉落
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="btnQuickToggleLootFilter" 
              type="button"
              className="min-h-[34px] px-2.5 py-1 bg-[#1C1713] border border-[#403427] text-[#79AD89] text-[11px]"
            >
              秒拆: 开
            </button>
            <button
              id="btnToggleBattleDetailsDrawer"
              type="button"
              aria-expanded="false"
              className="min-h-[34px] ruin-btn px-2.5 py-1 text-[11px] text-[#E4C99B]"
            >
              实战分析与日志 ▾
            </button>
          </div>
        </div>

        {/* 4.4 详情、三维实战分账与只读离线战报（纯文字模式自动展开为主视窗；不设离线领取按钮、不加训练场） */}
        <div id="battleDetailsDrawer" className="hidden grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div id="mobBattleDetailSubTabBar" className="grid grid-cols-3 gap-1.5 md:hidden">
            <button type="button" data-mob-bdet-tab="allies" className="min-h-[38px] ruin-btn-ember py-1.5 text-xs font-semibold">
              先驱与随从
            </button>
            <button type="button" data-mob-bdet-tab="enemies" className="min-h-[38px] ruin-btn py-1.5 text-xs font-semibold">
              敌群抗性
            </button>
            <button type="button" data-mob-bdet-tab="logs" className="min-h-[38px] ruin-btn py-1.5 text-xs font-semibold">
              实战与战报
            </button>
          </div>

          <div data-mob-bdet-pane="allies" className="lg:col-span-5 d2-card bg-[#15110E] border border-[#403427] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#403427] pb-1.5">
              <span id="friendlyPanelHeaderTitle" className="gothic-title text-xs font-bold text-[#E4C99B]">
                先驱与随从状态及三维分账（战斗 / 近60秒 / 挂机）
              </span>
              <span id="tickCounterBadge" className="text-[11px] mono-num text-[#A4937D]">
                Tick #0
              </span>
            </div>
            <div id="heroBattleCard" className="p-2.5 bg-[#1C1713] border border-[#403427] space-y-2 text-xs"></div>
            <div id="mercBattleCard" className="p-2.5 bg-[#1C1713] border border-[#403427] space-y-2 text-xs"></div>
          </div>

          <div data-mob-bdet-right="1" className="lg:col-span-7 d2-card bg-[#15110E] border border-[#403427] p-3.5 space-y-3">
            <div data-mob-bdet-pane="enemies" className="mob-pane-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#403427] pb-1.5 mb-2">
                <div>
                  <h3 id="currentZoneTitle" className="gothic-title text-xs font-bold text-[#E4C99B]">
                    当前区域敌群与抗性
                  </h3>
                  <p id="currentZoneMod" className="text-[11px] text-[#A4937D]"></p>
                </div>
              </div>
              <div id="enemiesContainer" className="space-y-2"></div>
            </div>

            <div data-mob-bdet-pane="logs" className="mob-pane-hidden pt-2 border-t border-[#403427] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-[#E4C99B]">战斗日志与只读离线战报（72h 上限 · 已结算只读）</span>
                <button id="btnClearLog" type="button" className="text-[11px] text-[#A4937D] hover:text-[#E4C99B]">
                  清空日志
                </button>
              </div>
              <div
                id="combatLogList"
                className="h-40 overflow-y-auto bg-[#0B0908] border border-[#403427] p-2.5 space-y-1 text-xs mono-num"
              ></div>
            </div>
          </div>
        </div>

        {/* ==================== 主卡二：远征与古路点直传 ==================== */}
        <div className="d2-card bg-[#15110E] border border-[#403427] p-3.5 space-y-3">
          {/* 5.1 控制首行：模式切换 + 巡航策略 + 自动寻路 + 远征设置 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#403427]/70 pb-2">
            <div id="battleTrackModeBar" className="inline-flex border border-[#80623B] bg-[#0B0908] text-xs">
              <button
                type="button"
                id="btnTrackModeExpedition"
                data-track-mode="expedition"
                className="min-h-[38px] px-3 py-1.5 font-semibold bg-[#80623B]/40 text-[#E4C99B]"
              >
                深渊远征
              </button>
              <button
                type="button"
                id="btnTrackModeWaypoint"
                data-track-mode="waypoint"
                className="min-h-[38px] px-3 py-1.5 font-semibold text-[#D2C6B4] hover:text-[#E4C99B]"
              >
                古路点直传 <span id="waypointUnlockCountBadge" className="mono-num text-[11px] text-[#D5A65C]">(0/5幕)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div id="battleGambitQuickBar" className="inline-flex items-center rounded bg-[#14100d] border border-[#3e3224] p-0.5 text-[11px] mono-num" title="一键切换挂机战术姿态（速刷清场 / 均衡推进 / 稳健保命）">
                <button type="button" data-gambit-preset="speed" className="min-h-[34px] px-2 py-0.5 rounded text-stone-400 hover:text-amber-200 transition">⚡速刷</button>
                <button type="button" data-gambit-preset="balanced" className="min-h-[34px] px-2 py-0.5 rounded bg-amber-900/70 text-amber-100 font-bold transition">⚖均衡</button>
                <button type="button" data-gambit-preset="survival" className="min-h-[34px] px-2 py-0.5 rounded text-stone-400 hover:text-emerald-200 transition">🛡稳健</button>
              </div>
              <button id="btnToggleAutoCruise" type="button" className="min-h-[38px] ruin-btn-ember px-3 py-1 text-xs font-semibold">
                巡航: 岔路驻停
              </button>
              <button
                id="btnToggleAutoPathfind"
                type="button"
                className="min-h-[38px] px-3 py-1 bg-[#1C1713] border border-[#403427] text-xs font-semibold text-[#D2C6B4]"
              >
                寻路: 开
              </button>

              <details className="relative">
                <summary className="list-none min-h-[38px] px-3 py-1 ruin-btn text-xs text-[#D2C6B4] cursor-pointer flex items-center">
                  远征设置
                </summary>
                <div className="absolute right-0 mt-1 w-64 z-30 bg-[#15110E] border border-[#80623B] p-2.5 shadow-xl space-y-2 text-xs">
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#A4937D]">难度切换:</span>
                    <div id="dagDifficultySelector" className="flex flex-wrap items-center gap-1 mono-num"></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#403427]">
                    <button id="btnCyclePlayersCount" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-xs mono-num">
                      1PP
                    </button>
                    <button id="btnRotateTerrorZone" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-xs mono-num">
                      TZ:第1幕
                    </button>
                    <button id="btnCycleHellTorment" type="button" className="hidden min-h-[34px] px-2.5 py-1 ruin-btn text-xs mono-num">
                      誓约:标准
                    </button>
                    <button id="btnChallengeWt3Pinnacle" type="button" className="hidden min-h-[34px] px-2.5 py-1 ruin-btn-ember text-xs mono-num">
                      巅峰死神
                    </button>
                  </div>
                  <span id="dagKeystoneBadge" className="block text-[11px] text-[#A4937D] mono-num">
                    双专精基石已同步
                  </span>
                </div>
              </details>
            </div>
          </div>

          {/* 5.2 单条五幕 D0–D15 路线轴 + 本层清剿单条进度 */}
          <div id="dagDepthStepper" className="flex flex-wrap items-center gap-1 text-[11px] mono-num"></div>
          <div
            id="expeditionAutoGuideStrip"
            className="px-3 py-2 bg-[#1C1713] border border-[#403427] space-y-1.5 text-xs mono-num"
          ></div>

          {/* 6.1 古路点直传原位替换区 */}
          <div id="waypointDirectPanel" className="hidden space-y-2 pt-1"></div>

          {/* 5.3 情境决策提示与候选路线 */}
          <div
            id="cruisePauseBanner"
            className="hidden px-3 py-2 bg-[#211910] border-l-2 border-[#D5A65C] text-xs text-[#E4C99B] flex flex-wrap items-center justify-between gap-2"
          >
            <span id="cruisePauseReasonText">前方出现岔路石碑，请抉择路线。</span>
            <span className="text-[11px] text-[#A4937D] mono-num">选定后恢复推进</span>
          </div>
          <div id="roguelikeMapGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"></div>

          {/* 6.2 底部容量与物理分隔的【紧急回城 T】与【安全入库 E】（不同样式，防误触） */}
          <div className="pt-2 border-t border-[#403427]/70 flex flex-wrap items-center justify-between gap-2 text-xs mono-num">
            <div className="flex flex-wrap items-center gap-2 text-[#A4937D]">
              <span>
                行囊 <strong id="expeditionBagCount" className="text-[#E4C99B]">0</strong> (保险匣{' '}
                <span id="lockboxCountHud" className="text-[#D5A65C]">0/4</span> · 普通区{' '}
                <span id="dirtyBagCountHud" className="text-[#D2C6B4]">0/44</span>)
              </span>
              <button
                id="btnToggleMoreExpedition"
                type="button"
                className="min-h-[34px] px-2 py-0.5 ruin-btn text-[11px] text-[#A4937D]"
              >
                远征详情 ▾
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btnBattleQuickAutoEquip"
                type="button"
                className="min-h-[40px] px-3 py-1.5 ruin-btn text-xs font-semibold text-emerald-200 border-emerald-700/60"
                title="智能流派一键换装：自动对比背包内可穿戴提升装备并换装"
              >
                ⚡ 一键换装
              </button>
              <button
                id="btnEmergencyTp"
                type="button"
                className="min-h-[40px] px-3 py-1.5 bg-[#241210] border border-[#CF6860] text-[#f2c6c2] text-xs font-semibold mr-2"
                title="快捷键 T：有损紧急撤离回营地"
              >
                紧急回城 [T] (<span id="tpScrollCountLabel">3</span>)
              </button>
              <button
                id="btnExtractToStash"
                type="button"
                className="min-h-[40px] px-4 py-1.5 bg-[#162219] border border-[#79AD89] text-[#d3ebd9] text-xs font-bold"
                title="快捷键 E：在营地或古路点 100% 安全入库并点亮圣杯"
              >
                安全入库 [E]
              </button>
            </div>
          </div>

          <div id="expeditionExtraDrawer" className="hidden pt-2 border-t border-[#403427] space-y-2">
            <div id="dualSatchelPreview" className="grid grid-cols-1 lg:grid-cols-12 gap-2 text-xs"></div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details className="text-xs">
                <summary className="cursor-pointer select-none text-[11px] text-[#8f8270] hover:text-[#D2C6B4]">
                  进阶演练与复盘测试
                </summary>
                <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                  <button id="btnSpawnPhantom" type="button" className="min-h-[34px] ruin-btn px-2.5 py-1 text-xs">
                    构筑对练模拟
                  </button>
                  <button id="btnSimulateLethal" type="button" className="min-h-[34px] ruin-btn px-2.5 py-1 text-xs text-[#CF6860]">
                    致死复盘测试
                  </button>
                </div>
              </details>
              <button id="btnNewExpedition" type="button" className="min-h-[36px] ruin-btn px-2.5 py-1 text-xs ml-auto">
                重置远征轮次
              </button>
            </div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
