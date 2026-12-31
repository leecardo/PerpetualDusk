import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { V4BuildTelemetryPanel } from './V4BuildTelemetryPanel';

export interface CharacterMasteryViewProps {
  snapshot?: SimSnapshot;
}

/**
 * V4.4-M02 (`v4.4.0.2`) · 角色与专精界面产品化重构
 * 一个统一角色页头、一条四页导航（角色概览 / 专精技能 / 战斗详情 / 自动战术）、一个可见内容区（桌面与手机共用同一棵 DOM 树，静态 ID 零重复）。
 */
export function CharacterMasteryView(_props: CharacterMasteryViewProps) {
  return (
    <Fragment>
      <section id="view-character" className="hidden space-y-4 text-[#C8BBA5]">
        {/* 统一页头与四页导航 */}
        <header className="d2-card bg-[#151310] border border-[#59462F] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <span id="charHeaderLevelBadge" className="mono-num text-sm font-bold text-[#D6AC61]">
                  Lv.1
                </span>
                <h2 id="charSheetTitle" className="gothic-title text-lg sm:text-xl font-bold text-[#E9D8B7] break-words">
                  先驱
                </h2>
              </div>
              <div className="text-xs text-[#9C907E] flex flex-wrap items-center gap-1.5">
                <span id="charHeaderDualClassLine">双职称号 · 主专精 / 副专精</span>
                <span>·</span>
                <span id="charSheetSeasonTag" className="mono-num text-[#C8BBA5]">
                  普通模式
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs mono-num relative">
              <span id="charUnspentSummaryBadge" className="sr-only">
                未分配: 0 属性 / 0 技能
              </span>
              <button
                id="btnCharJumpToAttrs"
                type="button"
                data-char-nav-jump="overview"
                className="min-h-[40px] px-3 py-1.5 bg-[#1B1814] border border-[#59462F] text-[#E9D8B7] hover:border-[#D6AC61]"
              >
                属性点 <strong id="statPtsRemainBadge" className="text-[#D6AC61]">0</strong>
              </button>
              <button
                id="btnCharJumpToSkills"
                type="button"
                data-char-nav-jump="skills"
                className="min-h-[40px] px-3 py-1.5 bg-[#1B1814] border border-[#59462F] text-[#E9D8B7] hover:border-[#D6AC61]"
              >
                技能点 <strong id="skillPtsRemainBadge" className="text-[#D6AC61]">0</strong>
              </button>

              <div className="relative">
                <button
                  id="btnCharToggleMoreMenu"
                  type="button"
                  aria-haspopup="true"
                  aria-expanded="false"
                  className="min-h-[40px] px-3 py-1.5 ruin-btn text-xs text-[#C8BBA5]"
                >
                  更多
                </button>
                <div
                  id="charHeaderMoreDropdown"
                  className="hidden absolute right-0 mt-1 w-48 z-30 bg-[#151310] border border-[#59462F] p-1.5 shadow-xl space-y-1 text-xs"
                >
                  <button
                    id="btnRenameActiveHero"
                    type="button"
                    className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                  >
                    修改角色名称
                  </button>
                  <button
                    id="btnToggle8BitPaperDollAnim"
                    type="button"
                    className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#C8BBA5]"
                  >
                    纸娃娃动效: 开
                  </button>
                  <div className="border-t border-[#332C23] my-1"></div>
                  <button
                    id="btnDeleteActiveHero"
                    type="button"
                    className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#241211] text-[#C97868]"
                  >
                    归隐当前角色
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div id="charSheetXpProgressCard" className="text-[11px] mono-num text-[#9C907E] space-y-1"></div>

          <nav
            id="mobCharSubTabBar"
            role="tablist"
            aria-label="角色栏分页导航"
            className="grid grid-cols-4 gap-1.5 pt-1 border-t border-[#332C23]"
          >
            <button
              type="button"
              role="tab"
              aria-selected="true"
              data-char-subtab="overview"
              data-mob-char-tab="stats"
              className="min-h-[42px] ruin-btn-ember px-2 py-2 text-xs font-semibold"
            >
              角色概览
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              data-char-subtab="skills"
              data-mob-char-tab="skills"
              className="min-h-[42px] ruin-btn px-2 py-2 text-xs font-semibold"
            >
              专精技能
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              data-char-subtab="details"
              data-mob-char-tab="details"
              className="min-h-[42px] ruin-btn px-2 py-2 text-xs font-semibold"
            >
              战斗详情
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              data-char-subtab="tactics"
              data-mob-char-tab="gambit"
              className="min-h-[42px] ruin-btn px-2 py-2 text-xs font-semibold"
            >
              自动战术
            </button>
          </nav>
        </header>

        <div
          id="charAllocPreviewConfirmBanner"
          className="hidden p-3 bg-[#1B1814] border border-[#D6AC61] text-xs space-y-2"
        ></div>

        {/* ==================== 1. 角色概览 (`overview`) ==================== */}
        <div
          id="charPaneOverview"
          role="tabpanel"
          data-char-pane="overview"
          data-mob-char-pane="stats"
          className="d2-card bg-[#151310] border border-[#59462F] p-4 space-y-4"
        >
          {/* V4.4-M02 §5.3.1 当前生效专精构筑卡 & §5.3.2 七项静态确定性短板诊断 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start border-b border-[#332C23] pb-4">
            <div id="charActiveMasteryBuildCard" className="lg:col-span-6 space-y-2 text-xs"></div>
            <div id="charStaticDiagnosticsPanel" className="lg:col-span-6 space-y-2 text-xs"></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div id="charHero8BitShrineCard" className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#332C23] pb-1.5">
                <span className="gothic-title text-sm font-bold text-[#E9D8B7]">先驱全身像与神装异象</span>
                <button
                  id="btnTrigger8BitPosePreview"
                  type="button"
                  className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] mono-num text-[#D6AC61]"
                >
                  战姿演武
                </button>
              </div>
              <div className="flex flex-col items-center gap-2.5 p-2 bg-[#0D0C0A] border border-[#332C23]">
                <canvas
                  id="charHero8BitShrineCanvas"
                  width={192}
                  height={240}
                  className="w-[144px] h-[180px] lg:w-[216px] lg:h-[270px] pixel-art-canvas block cursor-pointer"
                  aria-label="先驱像素全身像，点击演武"
                ></canvas>
                <div id="charHero8BitMetaBox" className="w-full text-xs mono-num space-y-1"></div>
                <div id="charHero8BitFxChips" className="w-full flex flex-wrap gap-1.5"></div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-2">
                <span className="gothic-title text-sm font-bold text-[#E9D8B7]">基础属性与配点</span>
                <div className="relative">
                  <button
                    id="btnToggleSmartAllocMenu"
                    type="button"
                    aria-haspopup="true"
                    className="min-h-[40px] px-3 py-1.5 ruin-btn-ember text-xs font-semibold"
                  >
                    推荐配点与洗点 ▾
                  </button>
                  <div
                    id="charSmartAllocDropdown"
                    className="hidden absolute right-0 mt-1 w-60 z-30 bg-[#151310] border border-[#59462F] p-1.5 shadow-xl space-y-1 text-xs"
                  >
                    <button
                      id="btnSmartAllocComboAll"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#D6AC61] font-semibold"
                    >
                      智能推荐配点（预览明细）
                    </button>
                    <button
                      id="btnSmartAlloc156Vit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      重甲力量配点（力量补至 156，其余体力）
                    </button>
                    <button
                      id="btnSmartAlloc136DexVit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      敏捷达标配点（敏捷补至 136，其余体力）
                    </button>
                    <button
                      id="btnSmartAlloc120EneVit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      施法续航配点（精力补至 120，其余体力）
                    </button>
                    <div className="border-t border-[#332C23] my-1"></div>
                    <button
                      id="btnAkaraRespec"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#C8BBA5]"
                    >
                      阿卡拉洗点 (剩余免费: <span id="respecCountLabel">1</span>)
                    </button>
                  </div>
                </div>
              </div>

              <div id="charAttributesList" className="space-y-2"></div>
            </div>
          </div>
        </div>

        {/* ==================== 2. 专精技能 (`skills` · V4.4-M02 双页签与四合一能力卡) ==================== */}
        <div
          id="charPaneSkills"
          role="tabpanel"
          data-char-pane="skills"
          data-mob-char-pane="skills"
          className="hidden d2-card bg-[#151310] border border-[#59462F] p-4 space-y-3.5"
        >
          {/* V4.4-M02 §3.1 页头构筑栏（主专精/副路线模式/65与35预算/渐进解锁预告） */}
          <div id="v44MasteryBuildHeaderBar" className="space-y-2 border-b border-[#332C23] pb-2.5 text-xs"></div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-2">
            <div id="charMasteryTreeSwitchBar" className="inline-flex items-center gap-1.5">
              <button
                type="button"
                data-char-tree-toggle="primary"
                className="min-h-[40px] px-3.5 py-1.5 ruin-btn-ember text-sm font-semibold"
              >
                <span>[主专精技能]</span>{' '}
                <span id="priTreeHeaderTitle" className="text-xs font-normal text-[#E9D8B7]">主专精</span>
              </button>
              <button
                type="button"
                data-char-tree-toggle="secondary"
                className="min-h-[40px] px-3.5 py-1.5 ruin-btn text-sm font-semibold"
              >
                <span>[副专精能力]</span>{' '}
                <span id="secTreeHeaderTitle" className="sr-only">副专精</span>
                <span id="secInvestedCountBadge" className="mono-num text-xs text-[#D6AC61]">
                  0/35
                </span>
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                id="btnV44ToggleRouteDrawer"
                type="button"
                data-v44-toggle-route-drawer="1"
                className="min-h-[36px] px-2.5 py-1 ruin-btn text-xs text-[#D6AC61]"
              >
                流派路线与城镇洗点 ▾
              </button>
            </div>
          </div>

          {/* 低频流派/副职业路线切换与洗点抽屉（保持单 DOM 树内原有容器 ID 零破坏） */}
          <div id="v44MasteryRouteManageDrawer" className="hidden p-3 bg-[#110F0C] border border-[#3B3022] space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B2319] pb-1.5">
              <span className="font-semibold text-[#E9D8B7]">更换主修或副专精路线：未加点可直接更换，已加点请先回城洗点。</span>
              <button
                id="btnV44DrawerTownRespec"
                type="button"
                data-v44-quick-town-respec="1"
                className="min-h-[34px] px-2.5 py-1 ruin-btn-ember text-xs font-semibold"
              >
                城镇重置配点
              </button>
            </div>
            <div id="priDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            <div id="secModeSwitchBar"></div>
            <div id="secDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
          </div>

          {/* [主专精技能] 页签 */}
          <div id="charPrimaryTreeContainer" className="space-y-3">
            <div id="priBranchSwitchBar"></div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span id="v44PrimaryLoopFormulaLine" className="text-xs text-[#D8C7AB]"></span>
              <button
                id="btnPrimarySkillWiki"
                type="button"
                data-goto-codex-tab="build_master_guide"
                className="ruin-btn px-2.5 py-1.5 text-xs"
              >
                圣典：技能逐级数值与分支说明
              </button>
            </div>
            <div id="primarySkillTreeGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
          </div>

          {/* [副专精能力] 页签（四合一能力卡） */}
          <div id="charSecondaryTreeContainer" className="hidden space-y-3">
            <div id="v44CharImmunityGuidanceBanner" className="hidden p-2.5 rounded-lg bg-[#221512] border border-amber-500/80 text-xs space-y-1.5"></div>
            <p id="secKeystoneAwakenHint" className="text-xs text-[#C8BBA5]"></p>
            <div id="secManifestStatusCard" className="p-2.5 bg-[#181511] border border-[#332C23] text-xs"></div>
            <div id="secondarySkillTreeGrid" className="grid grid-cols-1 lg:grid-cols-2 gap-3"></div>
          </div>

          {/* V4.4-M02 §3.3 副专精能力切换前后得失对比弹窗（保留已投点数免洗点切换） */}
          <div
            id="v44SecSwitchDiffModal"
            role="dialog"
            aria-modal="true"
            aria-label="副专精能力切换前后对比"
            className="hidden fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3"
          >
            <div className="w-full max-w-xl bg-[#151310] border border-[#D6AC61] p-4 shadow-2xl space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-[#332C23] pb-2">
                <h3 id="v44SecSwitchDiffTitle" className="gothic-title text-base font-bold text-[#E9D8B7]">
                  更换副专精能力（保留已投点数）
                </h3>
                <button
                  id="btnV44CloseSecSwitchDiff"
                  type="button"
                  data-v44-close-sec-diff="1"
                  className="px-2.5 py-1 ruin-btn text-xs"
                >
                  关闭
                </button>
              </div>
              <div id="v44SecSwitchCandidateList" className="space-y-1.5 max-h-56 overflow-y-auto"></div>
              <div id="v44SecSwitchBeforeAfterBox" className="p-3 bg-[#0E0C0A] border border-[#3A2F22] space-y-2 text-xs"></div>
              <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#332C23]">
                <button type="button" data-v44-close-sec-diff="1" className="min-h-[38px] px-3 py-1.5 ruin-btn text-xs">
                  取消
                </button>
                <button
                  id="btnV44ConfirmSecSwitchDiff"
                  type="button"
                  data-v44-confirm-sec-diff="1"
                  className="min-h-[38px] px-3.5 py-1.5 ruin-btn-ember text-xs font-bold"
                >
                  确认切换（保留已投点数）
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ==================== 3. 战斗详情 (`details` · 六组可展开属性来源树) ==================== */}
        <div
          id="charPaneDetails"
          role="tabpanel"
          data-char-pane="details"
          data-mob-char-pane="details"
          className="hidden d2-card bg-[#151310] border border-[#59462F] p-4 space-y-3.5"
        >
          <div id="charBreakpointAscensionBanner" className="hidden p-2.5 bg-[#1B1814] border border-[#D6AC61]/60 text-xs mono-num"></div>
          <div className="flex items-center justify-between border-b border-[#332C23] pb-2">
            <span className="gothic-title text-sm font-bold text-[#E9D8B7]">战斗详情 · 六组属性来源树与档位面板</span>
            <button
              id="btnCharJumpCodexConversionGap"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-[#D6AC61]"
            >
              去圣典了解战斗属性 →
            </button>
          </div>
          <div id="v48CharTriggerContribHost"></div>
          {/* V4.4-M02 §5.3.3 六组可展开属性来源树 */}
          <div id="charSixGroupSourceTree" className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs"></div>
          <div id="charDerivedMetricsGrid" className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs mono-num"></div>
          <details className="rounded bg-[#110E0B] border border-[#332C23] text-xs">
            <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-[#C8B79B] hover:text-amber-200">
              查看三阶段伤害转化实算台账与 +1 点边际收益
            </summary>
            <div className="p-2 border-t border-[#2A231B]">
              <V4BuildTelemetryPanel />
            </div>
          </details>
        </div>

        {/* ==================== 4. 自动战术与 6 方案管理 (`tactics`) ==================== */}
        <div
          id="charPaneTactics"
          role="tabpanel"
          data-char-pane="tactics"
          data-mob-char-pane="gambit"
          className="hidden d2-card bg-[#151310] border border-[#59462F] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="gothic-title text-sm font-bold text-[#E9D8B7]">自动战术与配装方案</span>
              <div id="gambitPresetBtnGroup" className="inline-flex flex-wrap items-center gap-1.5 text-xs">
                <button type="button" data-gambit-preset="speed" className="min-h-[38px] ruin-btn px-2.5 py-1 text-xs">
                  速刷清场
                </button>
                <button type="button" data-gambit-preset="balanced" className="min-h-[38px] ruin-btn-ember px-2.5 py-1 text-xs">
                  均衡推进
                </button>
                <button type="button" data-gambit-preset="survival" className="min-h-[38px] ruin-btn px-2.5 py-1 text-xs">
                  稳健保命
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                id="btnResetGambitsDefault"
                type="button"
                className="min-h-[38px] px-2.5 py-1 bg-[#1B1814] border border-[#332C23] text-xs text-[#C8BBA5]"
              >
                恢复专精默认
              </button>
              <button
                id="btnToggleCharGambitDrawer"
                type="button"
                className="min-h-[38px] ruin-btn px-3 py-1 text-xs text-[#D6AC61]"
              >
                高级条件规则 ▾
              </button>
            </div>
          </div>

          <p
            id="gambitActivePostureReadout"
            className="text-xs text-[#C8BBA5] mono-num bg-[#1B1814] border border-[#332C23] px-3 py-2"
          >
            选择一种战术，决定自动战斗时优先清怪、攻击首领还是保护自己。
          </p>

          <div id="gambitFifthSlotCard" className="p-3 bg-[#1B1814] border border-[#59462F] text-xs space-y-1.5"></div>

          {/* V4.4-M04 §5.5.1 自动战术「就绪决策点」未释放互斥统计 */}
          <div id="v44TacticsDecisionTelemetryPanel" className="p-3 bg-[#1B1814] border border-[#59462F] text-xs space-y-2"></div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-amber-200">速刷清场（推荐普通/日常割草）</div>
              <div className="text-[#9C907E]">更早使用范围攻击清怪，较晚喝药。</div>
            </div>
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-[#E9D8B7]">均衡推进（开荒默认免操心）</div>
              <div className="text-[#9C907E]">兼顾防护和攻击，先积攒力量，再释放主攻技能。</div>
            </div>
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-emerald-300">稳健保命（推荐首领攻坚/专家模式）</div>
              <div className="text-[#9C907E]">优先维持护盾和减伤，更早喝药，降低阵亡风险。</div>
            </div>
          </div>

          <details
            id="charV3PresetsAndShareBox"
            className="p-3 bg-[#1B1814] border border-[#332C23] text-xs space-y-2.5 rounded"
          >
            <summary className="cursor-pointer font-semibold text-[#E9D8B7] flex flex-wrap items-center justify-between gap-2">
              <span>保存或分享流派方案（噩梦解锁全部 6 个位置）</span>
              <span className="text-[11px] mono-num text-[#D6AC61]">点击展开 / 收起 ▾</span>
            </summary>
            <div className="pt-2.5 space-y-2.5">
              <div id="charV3PresetSlotsRow" className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"></div>
              <div id="charV3PerturbAndGoalRow" className="p-2 bg-[#13110E] border border-[#2C251D] text-[11px] space-y-1"></div>
              <div className="space-y-1.5 pt-1 border-t border-[#2C251D]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button id="btnCharExportPd31" type="button" className="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold">
                    导出当前流派分享码
                  </button>
                  <button id="btnCharImportPd31" type="button" className="ruin-btn px-2.5 py-1 text-[11px] font-semibold text-emerald-200 border-emerald-800/70">
                    导入流派目标参考
                  </button>
                </div>
                <input
                  id="inpCharPd31ShareCode"
                  type="text"
                  placeholder="粘贴流派目标分享码（仅作为配点参考草稿，不会凭空生成装备）"
                  className="w-full bg-[#0B0908] border border-[#3B3125] px-2.5 py-1.5 text-[11px] mono-num text-[#E4C99B] focus:outline-none focus:border-[#C89D54]"
                />
                <div id="charPd31ValidationMsg" className="hidden text-[11px]"></div>
              </div>
            </div>
          </details>

          <div id="charGambitRulesDrawer" className="hidden pt-2 border-t border-[#332C23]">
            <div id="gambitRulesList" className="space-y-1.5"></div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
