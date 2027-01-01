import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { APP_RELEASE_VERSION } from '../../releaseVersion';

export interface CampfireLobbyModalProps {
  snapshot?: SimSnapshot;
}

/**
 * 17 · 永暮残火：篝火首页与先驱选择重构 (`docs/17_CAMPFIRE_REFACTOR.md`, `17:F01–F12`)
 * 一处全屏营地（夜空 `#080B10` · 残墙雾 `#1A232B` · 火芯 `#FFD18A/#B65322` · 骨白 `#D8CEB6` / 暗金 `#C6A46A`），
 * 三个互斥状态：`A 归来`、`B 名册`、`C 初见（四步向导）`，外加读取/异常/只读恢复提示。
 * 无教程墙、无机制数字墙、无装饰 Emoji、无清档按钮、无正式域并列 Lv.88 速测按钮。
 */
export function CampfireLobbyModal(_props: CampfireLobbyModalProps) {
  return (
    <Fragment>
      <div
        id="campfireHallModal"
        role="dialog"
        aria-modal="true"
        aria-label="永暮残火 · 营地先驱选择"
        className="fixed inset-0 z-50 bg-[#050608] text-[#D8CEB6] overflow-y-auto overflow-x-hidden select-none flex flex-col justify-between"
      >
        {/* 顶栏：仅留低对比题签、设置/静音与版本徽标，置于顶部黑框内不喧宾夺主 */}
        <header className="relative z-20 shrink-0 px-3 sm:px-8 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="gothic-title tracking-[0.2em] sm:tracking-[0.26em] text-xs sm:text-sm text-[#D8CEB6]/65 font-semibold shrink-0">
            永暮 · PERPETUAL DUSK
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <button
              id="btnCampfireToggleMute"
              type="button"
              className="min-h-[40px] min-w-[44px] px-3 py-1.5 text-xs text-[#D8CEB6]/80 hover:text-[#FFD18A] bg-[#0C0D10]/80 border border-[#24282A] focus:outline-none focus:border-[#C6A46A]"
            >
              静音
            </button>
            <button
              id="btnCampfireReducedMotionToggle"
              type="button"
              title="切换篝火动画与界面过渡精简模式"
              className="min-h-[40px] px-3 py-1.5 text-xs text-[#D8CEB6]/80 hover:text-[#FFD18A] bg-[#0C0D10]/80 border border-[#24282A] focus:outline-none focus:border-[#C6A46A]"
            >
              动效: 开
            </button>
            <span
              id="campfireReleaseVersion"
              title={`当前发布版本 ${APP_RELEASE_VERSION}`}
              className="min-h-[40px] px-2 sm:px-2.5 py-1.5 inline-flex items-center text-[11px] mono-num tracking-wider text-[#D8CEB6]/55 bg-[#0C0D10]/65 border border-[#24282A]/80 whitespace-nowrap select-text"
            >
              {APP_RELEASE_VERSION}
            </span>
          </div>
        </header>

        {/* F01：读取中 / 失败 / 只读恢复非空档提示层（不自动建档、不覆盖、不开战） */}
        <div
          id="campfireBootExceptionBanner"
          className="hidden relative z-30 max-w-lg mx-auto my-auto px-5 py-4 bg-[#0C0D10]/95 border border-[#C6A46A]/60 text-xs space-y-3"
          role="alert"
        >
          <div id="campfireBootExceptionTitle" className="gothic-title text-sm font-bold text-[#D8CEB6]">
            正在读取先驱档案
          </div>
          <p id="campfireBootExceptionReason" className="text-[#D8CEB6]/80 leading-relaxed"></p>
          <div className="flex items-center justify-end gap-2">
            <button
              id="btnCampfireBootRetry"
              type="button"
              className="min-h-[44px] px-4 py-2 bg-[#1A232B] border border-[#C6A46A] text-[#D8CEB6] font-semibold"
            >
              重新读取
            </button>
          </div>
        </div>

        {/* 中央留黑框营地舞台：背景与八先驱、篝火居中呈现在深黑留白之中，四周自然暗角融入黑框 */}
        <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-10 md:px-14 py-2 gap-2">
          <div
            id="campfireStageFrame"
            className="campfire-stage-frame relative w-full max-w-[1120px] min-h-[168px] sm:min-h-[220px] h-[clamp(200px,46vh,500px)] mx-auto overflow-hidden bg-[#080B10] border border-[#24282A]/75 shadow-[0_0_96px_rgba(0,0,0,0.95)]"
          >
            <canvas
              id="campfireHallCanvas"
              className="w-full h-full block cursor-pointer"
              aria-hidden="true"
            ></canvas>
            <div
              className="campfire-stage-vignette absolute inset-0 pointer-events-none"
              aria-hidden="true"
            ></div>
            {/* 与画布八先驱坐标同源的具名 DOM 热区（>=44x44px，鼠标悬停/直选与键盘 Tab/方向键/Enter 全可达） */}
            <div
              id="campfirePrimaryCards"
              role="radiogroup"
              aria-label="八位先驱主专精选择"
              className="absolute inset-0 z-10 pointer-events-none"
            ></div>
          </div>

          {/* 窄屏触控辅助切换条（宽屏直接点选舞台八先驱或使用键盘方向键） */}
          <div
            id="campfireSceneActorsA11yLayer"
            className="relative z-20 mx-auto w-full max-w-[1120px] sm:hidden flex items-center justify-between gap-2"
          >
            <button
              id="btnCampfirePrevPioneer"
              type="button"
              aria-label="上一位先驱"
              className="min-h-[44px] min-w-[44px] px-3 bg-[#0C0D10]/85 border border-[#24282A] text-[#D8CEB6] focus:border-[#C6A46A]"
            >
              上一位
            </button>
            <span id="campfireMobilePioneerIndicator" className="text-xs text-[#C6A46A] mono-num">
              1 / 8
            </span>
            <button
              id="btnCampfireNextPioneer"
              type="button"
              aria-label="下一位先驱"
              className="min-h-[44px] min-w-[44px] px-3 bg-[#0C0D10]/85 border border-[#24282A] text-[#D8CEB6] focus:border-[#C6A46A]"
            >
              下一位
            </button>
          </div>
        </main>

        {/* B · 名册（桌面左侧半透明旧纸抽屉，手机底抽屉，独立滚动；单击仅预览，点继续征途才切换） */}
        <aside
          id="campfireRosterDrawer"
          aria-label="先驱名册"
          className="hidden fixed z-30 inset-x-0 bottom-0 max-h-[72vh] sm:inset-y-14 sm:left-6 sm:right-auto sm:w-88 sm:max-h-none bg-[#12100E]/92 backdrop-blur-sm border-t sm:border border-[#C6A46A]/35 flex flex-col justify-between p-4 text-xs"
        >
          <div className="space-y-2.5 min-h-0 flex flex-col flex-1">
            <div className="flex items-center justify-between gap-2 border-b border-[#24282A] pb-2">
              <div className="flex items-center gap-2">
                <h2 className="gothic-title text-sm font-bold text-[#D8CEB6]">先驱名册</h2>
                <span id="campfireSlotCountBadge" className="text-[11px] mono-num text-[#D8CEB6]/65">
                  0 位先驱
                </span>
              </div>
              <div id="campfireRosterSortBar" className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-roster-sort="level_desc"
                  className="min-h-[36px] px-2 py-1 bg-[#0C0D10] border border-[#24282A] text-[11px] text-[#D8CEB6] focus:border-[#C6A46A]"
                >
                  等级
                </button>
                <button
                  type="button"
                  data-roster-sort="realm_group"
                  className="min-h-[36px] px-2 py-1 bg-[#0C0D10] border border-[#24282A] text-[11px] text-[#D8CEB6] focus:border-[#C6A46A]"
                >
                  按域
                </button>
                <button
                  type="button"
                  data-roster-sort="mastery"
                  className="min-h-[36px] px-2 py-1 bg-[#0C0D10] border border-[#24282A] text-[11px] text-[#D8CEB6] focus:border-[#C6A46A]"
                >
                  修会
                </button>
              </div>
            </div>

            <div id="campfireRosterCards" className="space-y-1.5 overflow-y-auto pr-1 flex-1 min-h-[140px]"></div>
            <p id="campfireDeleteWarning" hidden className="text-xs text-rose-200" role="alert">
              删除会移除随身装备和钱包。删除同域最后一个角色将清空该域仓库与圣杯；删除全档最后一个角色将重置全部存档。
            </p>
          </div>

          <div className="pt-3 border-t border-[#24282A] flex flex-wrap items-center justify-between gap-1.5 mt-2">
            <div className="flex items-center gap-1.5">
              <button
                id="btnCampfireRosterCancel"
                type="button"
                className="min-h-[40px] px-3 py-1.5 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]"
              >
                返回
              </button>
              <button
                id="btnCampfireRosterDeleteSelected"
                type="button"
                className="min-h-[40px] px-2.5 py-1.5 bg-[#221110] border border-rose-700/70 text-rose-200 hover:bg-[#311715]"
              >
                删除角色
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                id="btnCampfireRosterCreateNew"
                type="button"
                className="min-h-[44px] px-3.5 py-2 bg-[#1A232B]/70 border border-[#C6A46A]/50 text-[#D8CEB6]"
              >
                创建先驱
              </button>
              <button
                id="btnCampfireRosterConfirmEnter"
                type="button"
                className="min-h-[44px] px-4 py-2 ruin-btn-ember font-bold text-xs"
              >
                继续征途
              </button>
            </div>
          </div>
        </aside>

        {/* 下沿暗部交互区（独立位于留黑框舞台下方，永不遮挡篝火与八位先驱） */}
        <footer className="relative z-20 shrink-0 px-4 sm:px-8 pb-4 pt-1">
          {/* A · 归来（有档首页：单主按钮【继续征途】 + 选择先驱 / 创建先驱） */}
          <div id="campfireReturnHeroOverlay" className="max-w-lg mx-auto text-center space-y-1.5">
            <div id="campfireReturnHeroName" className="gothic-title text-lg sm:text-xl font-bold text-[#D8CEB6]">
              先驱
            </div>
            <div id="campfireReturnHeroClassLine" className="text-xs text-[#C6A46A] mono-num">
              Lv.1 · 先驱 · 普通
            </div>
            <div id="campfireReturnHeroProgressLine" className="text-[11px] text-[#D8CEB6]/75 mono-num">
              普通 · 第1幕 · 罗格营地
            </div>
            <div className="pt-1 flex flex-col items-center gap-1">
              <button
                id="btnResumeCurrentHero"
                type="button"
                className="min-h-[42px] min-w-[188px] px-7 py-2 ruin-btn-ember text-sm font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FFD18A]"
              >
                继续征途
              </button>
              <div className="flex items-center justify-center gap-4 text-xs">
                <button
                  id="btnCampfireOpenRoster"
                  type="button"
                  className="min-h-[38px] px-3 py-1 text-[#D8CEB6]/85 hover:text-[#FFD18A] underline-offset-4 hover:underline focus:outline-none focus:text-[#FFD18A]"
                >
                  选择先驱
                </button>
                <button
                  id="btnCampfireStartCreateWizard"
                  type="button"
                  className="min-h-[38px] px-3 py-1 text-[#D8CEB6]/85 hover:text-[#FFD18A] underline-offset-4 hover:underline focus:outline-none focus:text-[#FFD18A]"
                >
                  创建先驱
                </button>
              </div>
            </div>
          </div>

          {/* C · 初见（紧凑四步创建向导：1 选择先驱 → 2 选择副专精 → 3 铭刻姓名 → 4 点燃篝火） */}
          <div
            id="campfireFirstSightWizardOverlay"
            className="hidden max-w-lg w-full mx-auto bg-[#0C0D10]/85 border border-[#C6A46A]/25 px-4 py-2.5 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282A]/80 pb-1.5">
              <div id="campfireWizardStepIndicator" className="text-[11px] mono-num text-[#C6A46A] font-semibold">
                步骤 1 / 4 · 选择先驱
              </div>
              <button
                id="btnCampfireCancelWizard"
                type="button"
                className="min-h-[30px] px-2 py-0.5 text-[11px] text-[#D8CEB6]/75 hover:text-[#D8CEB6]"
              >
                返回
              </button>
            </div>

            {/* 步骤 1：职业名、三个玩法标签、两行故事与确认主专精 */}
            <div id="campfireWizardStep1Pane" className="space-y-1.5 text-center">
              <div id="campfireStep1TitleAndTags" className="text-[13px] font-bold text-[#E6D9BE]">
                逐风游侠 · 穿云箭术 / 裂变投掷 / 猎物印记
              </div>
              <p id="campfireStep1StoryLines" className="text-[11px] text-[#D8CEB6]/78 leading-snug whitespace-pre-line">
                她曾在没有月亮的夜里追逐猎物。{'\n'}如今，猎物开始追逐她。
              </p>
              <div id="campfireStep1ClearedSecNotice" className="hidden text-[11px] text-[#FFD18A]"></div>
              <div id="campfireStep1RoutePills" className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5"></div>
              <div id="campfireStep1MasteryPlaystyleCard"></div>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  id="btnCampfireQuickStartLv1"
                  type="button"
                  className="min-h-[40px] px-5 py-1.5 ruin-btn-ember font-bold text-xs tracking-wide"
                  title="采用该职业推荐副专精与默认名号，直接以普通模式踏入罗格营地（营地可免费改名与洗点）"
                >
                  🔥 立即点燃篝火（推荐开局）
                </button>
                <button
                  id="btnCampfireConfirmStep1Primary"
                  type="button"
                  className="min-h-[40px] px-4 py-1.5 bg-[#0C0D10] hover:bg-[#16191F] border border-[#C6A46A]/55 text-[#D8CEB6] hover:text-[#FFD18A] font-semibold text-xs"
                >
                  自定义副专精与模式 ›
                </button>
              </div>
              <div className="text-[11px] text-[#D8CEB6]/60">
                新玩家推荐直接点燃篝火；副专精、姓名与构筑路线进入营地后均可免费调整
              </div>
            </div>

            {/* 步骤 2：其余七种副专精、双职名与一条核心机制（点池细节按需展开） */}
            <div id="campfireWizardStep2Pane" className="hidden space-y-2">
              <div className="text-[11px] text-[#C6A46A] font-semibold">选择副专精（其余七大修会）：</div>
              <div id="campfireSecondaryPills" className="flex flex-wrap gap-1.5"></div>
              <div
                id="campfireKeystonePreview"
                className="p-2 bg-[#121418] border-l-2 border-[#C6A46A] text-[#D8CEB6] space-y-1"
              ></div>
              <div className="flex items-center justify-between pt-0.5">
                <button
                  id="btnCampfireBackToStep1"
                  type="button"
                  className="min-h-[38px] px-3.5 py-1 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  回看主专精
                </button>
                <button
                  id="btnCampfireConfirmStep2Secondary"
                  type="button"
                  className="min-h-[38px] px-4 py-1.5 ruin-btn-ember font-bold text-xs"
                >
                  下一步：铭刻姓名
                </button>
              </div>
            </div>

            {/* 步骤 3：铭刻姓名、普通/专家域共享说明与专家永久死亡独立确认 */}
            <div id="campfireWizardStep3Pane" className="hidden space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6">
                  <label htmlFor="inpCampfireHeroName" className="block text-[11px] text-[#D8CEB6]/80 mb-1">
                    铭刻先驱姓名（1–18 字符）
                  </label>
                  <input
                    id="inpCampfireHeroName"
                    type="text"
                    maxLength={18}
                    defaultValue="弗拉维"
                    className="w-full min-h-[38px] bg-[#080B10] border border-[#24282A] px-2.5 py-1.5 text-[#D8CEB6] focus:outline-none focus:border-[#C6A46A]"
                  />
                  <div id="campfireHeroNameValidationMsg" className="text-[11px] text-[#D8CEB6]/70 mt-1">
                    姓名可用。
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <span className="block text-[11px] text-[#D8CEB6]/80 mb-1">域与生死规则</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 border border-[#24282A] bg-[#080B10] cursor-pointer">
                      <input type="radio" name="campfireRealm" value="softcore" defaultChecked={true} />
                      <span className="text-[#D8CEB6] font-semibold">普通模式</span>
                    </label>
                    <label className="min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 border border-[#5c2926] bg-[#160d0c] cursor-pointer">
                      <input type="radio" name="campfireRealm" value="hardcore" />
                      <span className="text-[#e0948e] font-semibold">专家模式</span>
                    </label>
                  </div>
                  <div id="campfireRealmEconomyScopeHint" className="text-[11px] text-[#D8CEB6]/70 mt-1">
                    普通域共享公共仓库与圣杯；角色钱包、等级与进度独立。
                  </div>
                </div>
              </div>

              <label
                id="campfireExpertPermadeathConfirmRow"
                className="hidden min-h-[38px] flex items-center gap-2 p-2 bg-[#1b0f0e] border border-[#7c3430] text-[#f0b5b0] cursor-pointer"
              >
                <input id="chkCampfireExpertPermadeath" type="checkbox" />
                <span>我已知晓专家模式角色阵亡将永久陨落封存，随身装备冻结且不可复活。</span>
              </label>

              <div className="flex items-center justify-between pt-0.5">
                <button
                  id="btnCampfireBackToStep2"
                  type="button"
                  className="min-h-[38px] px-3.5 py-1 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  上一步
                </button>
                <button
                  id="btnCampfireConfirmStep3Name"
                  type="button"
                  className="min-h-[38px] px-4 py-1.5 ruin-btn-ember font-bold text-xs"
                >
                  下一步：确认契约
                </button>
              </div>
            </div>

            {/* 步骤 4：汇总确认，唯一提交入口【点燃篝火】 */}
            <div id="campfireWizardStep4Pane" className="hidden space-y-2">
              <div
                id="campfireStep4SummaryCard"
                className="p-2.5 bg-[#080B10] border border-[#C6A46A]/40 space-y-1 text-[#D8CEB6]"
              ></div>
              <div className="flex items-center justify-between pt-0.5">
                <button
                  id="btnCampfireBackToStep3"
                  type="button"
                  className="min-h-[38px] px-3.5 py-1 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  返回修改
                </button>
                <button
                  id="btnStartPureZeroLegacyLv1"
                  type="button"
                  className="min-h-[42px] px-6 py-2 ruin-btn-ember font-bold text-sm tracking-wide"
                >
                  点燃篝火
                </button>
              </div>
            </div>
          </div>

          {/* 底角固定双辅入口：宽屏贴左右下角黑框内不占中区高度，窄屏自动排布下方 */}
          <div className="mt-2.5 md:mt-0 flex items-center justify-between text-xs md:pointer-events-none md:absolute md:inset-x-8 md:bottom-4">
            <button
              id="btnCampfireOpenWiki"
              type="button"
              className="pointer-events-auto min-h-[40px] px-3.5 py-1.5 bg-[#0C0D10]/85 border border-[#24282A] text-[#C6A46A] hover:border-[#C6A46A] focus:outline-none focus:border-[#FFD18A]"
            >
              圣典
            </button>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                id="btnCampfireFooterOpenV41Panel"
                type="button"
                className="min-h-[40px] px-3.5 py-1.5 bg-[#16110B]/90 border border-[#C6A46A]/65 text-[#FFD18A] hover:border-[#FFD18A] focus:outline-none"
              >
                存档管理
              </button>
              <button
                id="btnCampfireOpenArchiveManage"
                type="button"
                className="hidden min-h-[40px] px-3.5 py-1.5 bg-[#0C0D10]/85 border border-[#24282A] text-[#D8CEB6]/80 hover:border-[#C6A46A] focus:outline-none focus:border-[#FFD18A]"
              >
                存档管理
              </button>
            </div>
          </div>
        </footer>

        {/* 营地存档导入/导出管理层（支持首屏零角色恢复或导出双库 SHA-256 整档码） */}
        <div
          id="campfireArchiveManageModal"
          role="dialog"
          aria-modal="true"
          aria-label="存档管理与导入导出"
          className="hidden fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-[#0C0D10] border border-[#C6A46A]/60 p-4 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#24282A] pb-2">
              <h3 className="gothic-title text-sm font-bold text-[#FFD18A]">存档管理 · 完整存档备份导入与导出</h3>
              <button
                id="btnCloseCampfireArchiveManage"
                type="button"
                className="min-h-[36px] px-2.5 py-1 bg-[#1A232B]/50 border border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]"
              >
                关闭 [Esc]
              </button>
            </div>
            <div id="campfireArchiveManageBody" className="space-y-2.5 text-[#D8CEB6]/85 leading-relaxed">
              <p className="text-[11px] text-[#D8CEB6]/75">
                完整存档备份包含全部角色进度、地图、装备、通货、共享仓库、圣杯、待领奖励与上次保存的离线进度。普通与专家模式分别记录（同模式共享仓库与圣杯，角色个人钱包不共享；专家死亡不可逆；删除同模式最后一位角色会清空该模式仓库与圣杯）。本地存在不同记录冲突时拒绝覆盖，原档不改动。
              </p>
              <textarea
                id="txtCampfireArchiveCode"
                rows={4}
                placeholder="粘贴完整存档码以恢复存档，或点击下方导出按钮生成备份"
                className="w-full p-2.5 bg-[#050608] border border-[#24282A] focus:border-[#C6A46A] focus:outline-none text-[11px] mono-num text-[#FFD18A] resize-y select-text"
              ></textarea>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span id="campfireArchiveStatusHint" className="text-[11px] mono-num text-[#D8CEB6]/65"></span>
                <div className="flex items-center gap-2">
                  <button
                    id="btnCampfireExportArchive"
                    type="button"
                    className="min-h-[38px] px-3.5 py-1.5 bg-[#1A232B] hover:bg-[#222E38] border border-[#C6A46A]/75 text-[#FFD18A] font-semibold"
                  >
                    导出当前存档码
                  </button>
                  <button
                    id="btnCampfireImportArchive"
                    type="button"
                    className="min-h-[38px] px-4 py-1.5 ruin-btn-ember font-bold"
                  >
                    导入并恢复存档
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Fragment>
  );
}
