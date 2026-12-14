import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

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
        className="fixed inset-0 z-50 bg-[#080B10] text-[#D8CEB6] overflow-hidden select-none flex flex-col justify-between"
      >
        {/* 全屏背景篝火与残垣钟楼画布（Canvas 仅负责画面，交互同步提供等价具名 DOM 控件 >=44x44px） */}
        <div className="absolute inset-0 pointer-events-auto">
          <canvas
            id="campfireHallCanvas"
            className="w-full h-full block cursor-pointer"
            aria-hidden="true"
          ></canvas>
          <div
            className="absolute inset-x-0 bottom-0 h-64 pointer-events-none"
            style="background: linear-gradient(to top, rgba(8,11,16,0.94) 0%, rgba(12,13,16,0.68) 48%, rgba(8,11,16,0) 100%);"
          ></div>
        </div>

        {/* 顶栏：仅留低对比题签与设置/静音，不喧宾夺主 */}
        <header className="relative z-20 px-4 sm:px-8 pt-3.5 flex items-center justify-between">
          <span className="gothic-title tracking-[0.26em] text-xs sm:text-sm text-[#D8CEB6]/65 font-semibold">
            PERPETUAL DUSK
          </span>
          <div className="flex items-center gap-2">
            <button
              id="btnCampfireToggleMute"
              type="button"
              className="min-h-[44px] min-w-[44px] px-3 py-1.5 text-xs text-[#D8CEB6]/80 hover:text-[#FFD18A] bg-[#0C0D10]/70 border border-[#24282A] focus:outline-none focus:border-[#C6A46A]"
            >
              静音
            </button>
            <button
              id="btnCampfireReducedMotionToggle"
              type="button"
              className="min-h-[44px] px-3 py-1.5 text-xs text-[#D8CEB6]/80 hover:text-[#FFD18A] bg-[#0C0D10]/70 border border-[#24282A] focus:outline-none focus:border-[#C6A46A]"
            >
              设置
            </button>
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

        {/* 中央可访问八先驱弧形具名 DOM 选择条（键盘 Tab/方向键/Enter 与触控 >=44x44px，与画布坐标同源） */}
        <div
          id="campfireSceneActorsA11yLayer"
          className="relative z-20 mx-auto w-full max-w-5xl px-3 sm:px-6 my-auto flex flex-col items-center justify-end pointer-events-none"
        >
          <div className="w-full flex items-center justify-between gap-2 pointer-events-auto sm:hidden mb-2">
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

          <div
            id="campfirePrimaryCards"
            role="radiogroup"
            aria-label="八位先驱主专精选择"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
          ></div>
        </div>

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
          </div>

          <div className="pt-3 border-t border-[#24282A] flex items-center justify-between gap-2 mt-2">
            <button
              id="btnCampfireRosterCancel"
              type="button"
              className="min-h-[44px] px-3.5 py-2 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]"
            >
              取消
            </button>
            <div className="flex items-center gap-2">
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

        {/* 下沿暗部交互叠层：互斥呈现 A · 归来 或 C · 初见（四步建角） */}
        <footer className="relative z-20 px-4 sm:px-8 pb-5 pt-2">
          {/* A · 归来（有档首页：单主按钮【继续征途】 + 选择先驱 / 创建先驱） */}
          <div id="campfireReturnHeroOverlay" className="max-w-xl mx-auto text-center space-y-2.5">
            <div id="campfireReturnHeroName" className="gothic-title text-xl sm:text-2xl font-bold text-[#D8CEB6]">
              先驱
            </div>
            <div id="campfireReturnHeroClassLine" className="text-xs sm:text-sm text-[#C6A46A] mono-num">
              Lv.1 · 先驱 · 普通
            </div>
            <div id="campfireReturnHeroProgressLine" className="text-xs text-[#D8CEB6]/75 mono-num">
              普通 · 第1幕 · 罗格营地
            </div>
            <div className="pt-1 flex flex-col items-center gap-2">
              <button
                id="btnResumeCurrentHero"
                type="button"
                className="min-h-[46px] min-w-[200px] px-8 py-2.5 ruin-btn-ember text-sm font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FFD18A]"
              >
                继续征途
              </button>
              <div className="flex items-center justify-center gap-4 text-xs">
                <button
                  id="btnCampfireOpenRoster"
                  type="button"
                  className="min-h-[44px] px-3 py-1.5 text-[#D8CEB6]/85 hover:text-[#FFD18A] underline-offset-4 hover:underline focus:outline-none focus:text-[#FFD18A]"
                >
                  选择先驱
                </button>
                <button
                  id="btnCampfireStartCreateWizard"
                  type="button"
                  className="min-h-[44px] px-3 py-1.5 text-[#D8CEB6]/85 hover:text-[#FFD18A] underline-offset-4 hover:underline focus:outline-none focus:text-[#FFD18A]"
                >
                  创建先驱
                </button>
              </div>
            </div>
          </div>

          {/* C · 初见（四步创建向导：1 选择先驱 → 2 选择副专精 → 3 铭刻姓名 → 4 点燃篝火） */}
          <div
            id="campfireFirstSightWizardOverlay"
            className="hidden max-w-2xl mx-auto bg-[#0C0D10]/88 backdrop-blur-sm border border-[#24282A] px-4 sm:px-6 py-4 text-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24282A] pb-2">
              <div id="campfireWizardStepIndicator" className="text-[11px] mono-num text-[#C6A46A] font-semibold">
                步骤 1 / 4 · 选择先驱
              </div>
              <button
                id="btnCampfireCancelWizard"
                type="button"
                className="min-h-[36px] px-2.5 py-1 text-[11px] text-[#D8CEB6]/75 hover:text-[#D8CEB6]"
              >
                返回
              </button>
            </div>

            {/* 步骤 1：职业名、三个玩法标签、两行故事与确认主专精 */}
            <div id="campfireWizardStep1Pane" className="space-y-2.5 text-center">
              <div id="campfireStep1TitleAndTags" className="text-sm font-bold text-[#D8CEB6]">
                朔风游侠 · 远程攻击 / 箭雨投射 / 元素转换
              </div>
              <p id="campfireStep1StoryLines" className="text-xs text-[#D8CEB6]/80 leading-relaxed whitespace-pre-line">
                她曾在没有月亮的夜里追逐猎物。{'\n'}如今，猎物开始追逐她。
              </p>
              <div id="campfireStep1ClearedSecNotice" className="hidden text-[11px] text-[#FFD18A]"></div>
              <div className="pt-1">
                <button
                  id="btnCampfireConfirmStep1Primary"
                  type="button"
                  className="min-h-[44px] px-6 py-2 ruin-btn-ember font-bold text-xs"
                >
                  选择朔风游侠
                </button>
              </div>
            </div>

            {/* 步骤 2：其余七种副专精、双职名与一条核心机制（点池细节按需展开） */}
            <div id="campfireWizardStep2Pane" className="hidden space-y-2.5">
              <div className="text-[11px] text-[#C6A46A] font-semibold">选择副专精（其余七大修会）：</div>
              <div id="campfireSecondaryPills" className="flex flex-wrap gap-1.5"></div>
              <div
                id="campfireKeystonePreview"
                className="p-2.5 bg-[#121418] border-l-2 border-[#C6A46A] text-[#D8CEB6] space-y-1"
              ></div>
              <div className="flex items-center justify-between pt-1">
                <button
                  id="btnCampfireBackToStep1"
                  type="button"
                  className="min-h-[44px] px-4 py-1.5 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  回看主专精
                </button>
                <button
                  id="btnCampfireConfirmStep2Secondary"
                  type="button"
                  className="min-h-[44px] px-5 py-2 ruin-btn-ember font-bold text-xs"
                >
                  下一步：铭刻姓名
                </button>
              </div>
            </div>

            {/* 步骤 3：铭刻姓名、普通/专家域共享说明与专家永久死亡独立确认 */}
            <div id="campfireWizardStep3Pane" className="hidden space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label htmlFor="inpCampfireHeroName" className="block text-[11px] text-[#D8CEB6]/80 mb-1">
                    铭刻先驱姓名（1–18 字符）
                  </label>
                  <input
                    id="inpCampfireHeroName"
                    type="text"
                    maxLength={18}
                    defaultValue="弗拉维"
                    className="w-full min-h-[44px] bg-[#080B10] border border-[#24282A] px-3 py-2 text-[#D8CEB6] focus:outline-none focus:border-[#C6A46A]"
                  />
                  <div id="campfireHeroNameValidationMsg" className="text-[11px] text-[#D8CEB6]/70 mt-1">
                    姓名可用。
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <span className="block text-[11px] text-[#D8CEB6]/80 mb-1">域与生死规则</span>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="min-h-[44px] flex items-center gap-2 px-3 py-2 border border-[#24282A] bg-[#080B10] cursor-pointer">
                      <input type="radio" name="campfireRealm" value="softcore" defaultChecked={true} />
                      <span className="text-[#D8CEB6] font-semibold">普通模式</span>
                    </label>
                    <label className="min-h-[44px] flex items-center gap-2 px-3 py-2 border border-[#5c2926] bg-[#160d0c] cursor-pointer">
                      <input type="radio" name="campfireRealm" value="hardcore" />
                      <span className="text-[#e0948e] font-semibold">专家模式</span>
                    </label>
                  </div>
                  <div id="campfireRealmEconomyScopeHint" className="text-[11px] text-[#D8CEB6]/70 mt-1">
                    普通域共享公共仓库、金币、材料、圣杯与配方；角色等级与进度独立。
                  </div>
                </div>
              </div>

              <label
                id="campfireExpertPermadeathConfirmRow"
                className="hidden min-h-[44px] flex items-center gap-2 p-2.5 bg-[#1b0f0e] border border-[#7c3430] text-[#f0b5b0] cursor-pointer"
              >
                <input id="chkCampfireExpertPermadeath" type="checkbox" />
                <span>我已知晓专家模式角色阵亡将永久陨落封存，随身装备冻结且不可复活。</span>
              </label>

              <div className="flex items-center justify-between pt-1">
                <button
                  id="btnCampfireBackToStep2"
                  type="button"
                  className="min-h-[44px] px-4 py-1.5 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  上一步
                </button>
                <button
                  id="btnCampfireConfirmStep3Name"
                  type="button"
                  className="min-h-[44px] px-5 py-2 ruin-btn-ember font-bold text-xs"
                >
                  下一步：确认契约
                </button>
              </div>
            </div>

            {/* 步骤 4：汇总确认，唯一提交入口【点燃篝火】 */}
            <div id="campfireWizardStep4Pane" className="hidden space-y-3">
              <div
                id="campfireStep4SummaryCard"
                className="p-3 bg-[#080B10] border border-[#C6A46A]/40 space-y-1 text-[#D8CEB6]"
              ></div>
              <div className="flex items-center justify-between pt-1">
                <button
                  id="btnCampfireBackToStep3"
                  type="button"
                  className="min-h-[44px] px-4 py-1.5 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]"
                >
                  返回修改
                </button>
                <button
                  id="btnStartPureZeroLegacyLv1"
                  type="button"
                  className="min-h-[46px] px-7 py-2.5 ruin-btn-ember font-bold text-sm tracking-wide"
                >
                  点燃篝火
                </button>
              </div>
            </div>
          </div>

          {/* 底角固定双辅入口：左下【圣典】，右下【存档管理】 */}
          <div className="mt-3 flex items-center justify-between text-xs">
            <button
              id="btnCampfireOpenWiki"
              type="button"
              className="min-h-[44px] px-3.5 py-2 bg-[#0C0D10]/80 border border-[#24282A] text-[#C6A46A] hover:border-[#C6A46A] focus:outline-none focus:border-[#FFD18A]"
            >
              圣典
            </button>
            <button
              id="btnCampfireOpenArchiveManage"
              type="button"
              className="min-h-[44px] px-3.5 py-2 bg-[#0C0D10]/80 border border-[#24282A] text-[#D8CEB6]/80 hover:border-[#C6A46A] focus:outline-none focus:border-[#FFD18A]"
            >
              存档管理
            </button>
          </div>
        </footer>

        {/* 独立只读存档管理层（与名册排序分离；本设计不授予删档权限，V2 旧档仅按 Q129 保留、备份或导出） */}
        <div
          id="campfireArchiveManageModal"
          role="dialog"
          aria-modal="true"
          aria-label="存档管理与备份导出"
          className="hidden fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#0C0D10] border border-[#C6A46A]/50 p-4 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#24282A] pb-2">
              <h3 className="gothic-title text-sm font-bold text-[#D8CEB6]">存档管理（只读备份与隔离说明）</h3>
              <button
                id="btnCloseCampfireArchiveManage"
                type="button"
                className="min-h-[36px] px-2.5 py-1 bg-[#1A232B]/50 border border-[#24282A] text-[#D8CEB6]"
              >
                关闭 [Esc]
              </button>
            </div>
            <div id="campfireArchiveManageBody" className="space-y-2 text-[#D8CEB6]/85 leading-relaxed">
              <p>当前 V3 档案采用独立命名空间存储（普通域与专家域物理隔离）。</p>
              <p>旧版 V2 档案已完整保留为只读历史记录，可通过顶栏存档备份功能导出保存；当前营地不开放删档或清档操作。</p>
            </div>
          </div>
        </div>
      </div>
    </Fragment>
  );
}
