import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { V4BuildTelemetryPanel } from './V4BuildTelemetryPanel';

export interface CharacterMasteryViewProps {
  snapshot?: SimSnapshot;
}

/**
 * 13 · 角色栏重构 (`docs/13_CHARACTER_REFACTOR.md` + `docs/v3/UI.md`, `13:C01–C15`)
 * 一个统一角色页头、一条四页导航（角色概览 / 专精技能 / 战斗详情 / 自动战术）、一个可见内容区（桌面与手机共用 DOM，无重复 ID）。
 */
export function CharacterMasteryView(_props: CharacterMasteryViewProps) {
  return (
    <Fragment>
      <section id="view-character" className="hidden space-y-4 text-[#C8BBA5]">
        {/* §2 统一页头与四页导航 */}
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
                  标准域
                </span>
              </div>
            </div>

            {/* 点数快捷直达与「更多」管理入口（洗点归配点菜单，不与归隐相邻） */}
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

          {/* 单条细经验进度条（3–5px，满级显示「已满级」） */}
          <div id="charSheetXpProgressCard" className="text-[11px] mono-num text-[#9C907E] space-y-1"></div>

          {/* 四页统一导航（桌面与窄屏共用同一套按钮与 aria-selected，支持方向键/Home/End） */}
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

        {/* ==================== 1. 角色概览与配点 (`overview`, 桌面 38:62 单外框) ==================== */}
        <div
          id="charPaneOverview"
          role="tabpanel"
          data-char-pane="overview"
          data-mob-char-pane="stats"
          className="d2-card bg-[#151310] border border-[#59462F] p-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* 左 38%（5/12）：像素全身像与神装异象 */}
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

            {/* 右 62%（7/12）：四维属性表 + 推荐配点/洗点确认菜单 + 核心生存四抗摘要 */}
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-2">
                <span className="gothic-title text-sm font-bold text-[#E9D8B7]">基础属性与里程碑（力量156 · 敏捷136 · 体力260 · 精力120）</span>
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
                      双职推荐配点（预览明细）
                    </button>
                    <button
                      id="btnSmartAlloc156Vit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      重装流（力量 156 余投体力）
                    </button>
                    <button
                      id="btnSmartAlloc136DexVit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      敏捷流（敏捷 136 余投体力）
                    </button>
                    <button
                      id="btnSmartAlloc120EneVit"
                      type="button"
                      className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-[#1B1814] text-[#E9D8B7]"
                    >
                      秘法流（精力 120 余投体力）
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

              {/* 配点/洗点预览确认面板（选择后先看增量与消耗，确认才写入） */}
              <div
                id="charAllocPreviewConfirmBanner"
                className="hidden p-3 bg-[#1B1814] border border-[#D6AC61] text-xs space-y-2"
              ></div>

              <div id="charAttributesList" className="space-y-2"></div>

              <div className="pt-2 border-t border-[#332C23] flex items-center justify-between">
                <span className="text-xs text-[#9C907E]">生命 / 法力 / 护甲 / 主攻速度与四系净抗详见战斗详情</span>
                <button
                  id="btnOverviewGotoCombatDetails"
                  type="button"
                  data-char-nav-jump="details"
                  className="min-h-[40px] px-3 py-1.5 text-xs text-[#D6AC61] hover:underline"
                >
                  查看战斗详情 →
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ==================== 2. 专精技能 (`skills`, 主副同位切换 + 路线独立锁定保护) ==================== */}
        <div
          id="charPaneSkills"
          role="tabpanel"
          data-char-pane="skills"
          data-mob-char-pane="skills"
          className="hidden d2-card bg-[#151310] border border-[#59462F] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-2">
            <div id="charMasteryTreeSwitchBar" className="inline-flex items-center gap-1.5">
              <button
                type="button"
                data-char-tree-toggle="primary"
                className="min-h-[40px] px-3.5 py-1.5 ruin-btn-ember text-xs font-semibold"
              >
                <span id="priTreeHeaderTitle">主专精</span>
              </button>
              <button
                type="button"
                data-char-tree-toggle="secondary"
                className="min-h-[40px] px-3.5 py-1.5 ruin-btn text-xs font-semibold"
              >
                <span id="secTreeHeaderTitle">副专精</span>{' '}
                <span id="secInvestedCountBadge" className="mono-num text-[11px] text-[#D6AC61]">
                  0/24
                </span>
              </button>
            </div>
            <span className="text-xs text-[#9C907E]">首次投入基础点后独立锁定对应专精路线（装备软点不计入协同门槛）</span>
          </div>

          {/* 主专精面板 */}
          <div id="charPrimaryTreeContainer" className="space-y-3">
            <div id="priDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            <div id="priBranchSwitchBar"></div>
            <div id="primarySkillTreeGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
          </div>

          {/* 副专精面板（同位切换，不上下堆叠两棵树） */}
          <div id="charSecondaryTreeContainer" className="hidden space-y-3">
            <div id="secModeSwitchBar"></div>
            <p id="secKeystoneAwakenHint" className="text-xs text-[#9C907E]">
              6 点一阶觉醒 → 18 点二阶显化 → 24 点上限（仅基础投入点解锁契印与转伤）
            </p>
            <div id="secDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            <div id="secManifestStatusCard" className="p-2.5 bg-[#1B1814] border border-[#332C23] text-xs"></div>
            <div id="secondarySkillTreeGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
          </div>
        </div>

        {/* ==================== 3. 战斗详情 (`details`, 五组对齐数值表 + V3 六行转换缺口与实测/估算分栏) ==================== */}
        <div
          id="charPaneDetails"
          role="tabpanel"
          data-char-pane="details"
          data-mob-char-pane="details"
          className="hidden d2-card bg-[#151310] border border-[#59462F] p-4 space-y-3.5"
        >
          <div id="charBreakpointAscensionBanner" className="hidden p-2.5 bg-[#1B1814] border border-[#D6AC61]/60 text-xs mono-num"></div>
          <div className="flex items-center justify-between border-b border-[#332C23] pb-2">
            <span className="gothic-title text-sm font-bold text-[#E9D8B7]">战斗详情 · 攻防续航、抗性上限、档位断点与转伤协同</span>
            <button
              id="btnCharJumpCodexConversionGap"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-[#D6AC61]"
            >
              前往圣典反查转伤/断点缺口 →
            </button>
          </div>
          <div id="charDerivedMetricsGrid" className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs mono-num"></div>
          <details className="rounded bg-[#110E0B] border border-[#332C23] text-xs">
            <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-[#C8B79B] hover:text-amber-200">
              高阶伤害转译与边际收益推演账本（点击展开）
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
              <span className="gothic-title text-sm font-bold text-[#E9D8B7]">自动战术与构筑方案</span>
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

          {/* 实时优先级规则摘要 */}
          <p
            id="gambitActivePostureReadout"
            className="text-xs text-[#C8BBA5] mono-num bg-[#1B1814] border border-[#332C23] px-3 py-2"
          >
            当前战术姿态：维持专精增益起手，多敌范围清场、单首领切高倍率主攻（血量 ≤25% 触发紧急饮药）
          </p>

          {/* 第五主动跨职技能槽 */}
          <div id="gambitFifthSlotCard" className="p-3 bg-[#1B1814] border border-[#59462F] text-xs space-y-1.5"></div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-amber-200">⚡ 速刷清场（推荐普通/日常割草）</div>
              <div className="text-[#9C907E]">降低攒能门槛提前释放范围主攻，压缩增益前摇，血线 ≤35% 再饮药。</div>
            </div>
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-[#E9D8B7]">⚖ 均衡推进（开荒默认免操心）</div>
              <div className="text-[#9C907E]">自动维持护体增益、建势满层释放核心技能，血线 ≤48% 自动饮药。</div>
            </div>
            <div className="p-2.5 rounded bg-[#181410] border border-[#332C23] space-y-0.5">
              <div className="font-bold text-emerald-300">🛡 稳健保命（推荐首领攻坚/专家模式）</div>
              <div className="text-[#9C907E]">优先提前续满护盾与减伤战术技，血线 ≤65% 提前饮药防暴毙。</div>
            </div>
          </div>

          {/* 进阶构筑多方案槽与流派分享码（普通开荒默认折叠减负，噩梦后期按需展开） */}
          <details
            id="charV3PresetsAndShareBox"
            className="p-3 bg-[#1B1814] border border-[#332C23] text-xs space-y-2.5 rounded"
          >
            <summary className="cursor-pointer font-semibold text-[#E9D8B7] flex flex-wrap items-center justify-between gap-2">
              <span>进阶：多套构筑方案保存与流派分享码（噩梦解锁全部 6 槽）</span>
              <span className="text-[11px] mono-num text-[#D6AC61]">点击展开 / 收起 ▾</span>
            </summary>
            <div className="pt-2.5 space-y-2.5">
              <div id="charV3PresetSlotsRow" className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"></div>
              <div id="charV3PerturbAndGoalRow" className="p-2 bg-[#13110E] border border-[#2C251D] text-[11px] space-y-1"></div>
              <div className="space-y-1.5 pt-1 border-t border-[#2C251D]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    id="btnCharExportPd31"
                    type="button"
                    className="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold"
                  >
                    导出当前流派分享码
                  </button>
                  <button
                    id="btnCharImportPd31"
                    type="button"
                    className="ruin-btn px-2.5 py-1 text-[11px] font-semibold text-emerald-200 border-emerald-800/70"
                  >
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
