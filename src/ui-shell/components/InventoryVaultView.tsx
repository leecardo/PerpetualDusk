import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface InventoryVaultViewProps {
  snapshot?: SimSnapshot;
}

export function InventoryVaultView(_props: InventoryVaultViewProps) {
  return (
    <Fragment>
      {/* ==================== TAB 2: 行囊与共享仓库（v101 双栏四态容器重构） ==================== */}
      <section id="view-inventory" className="hidden space-y-2.5">
        {/* 顶部：常用通货摘要与规则弹层入口 */}
        <div className="d2-card px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="gothic-title text-xs font-bold text-[#e5cf9e] shrink-0">行囊</span>
            <div id="hudCurrencyStrip" className="flex flex-wrap items-center gap-1.5 text-xs mono-num text-[#cfc6b8]"></div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <span id="invRulesSummaryBadge" className="text-[11px] mono-num text-[#b8a78c] hidden sm:inline">过滤：白</span>
            <button
              id="btnOpenInvRulesModal"
              type="button"
              className="ruin-btn px-2.5 py-1 text-xs font-semibold flex items-center gap-1 pd-touch-target"
              aria-haspopup="dialog"
              title="配置拾取自动分解、迪卡·凯恩自动辨识与入库自动整理规则"
            >
              <span>规则</span>
              <span aria-hidden="true">⚙</span>
            </button>
          </div>
        </div>

        {/* 主工作区：PC >=1024px 左 40% (5列) / 右 60% (7列) 同屏独立布局；<1024px 单栏原位切换 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* ==================== 左列 (~40%)：主角/随从配装 + 只读护符摘要 + 统一检视台 ==================== */}
          <div id="invLeftColumnPane" className="pd-inv-left-col lg:col-span-5 space-y-2.5">
            {/* <1024px 穿戴子页顶部返回栏 */}
            <div className="lg:hidden d2-card px-3 py-2 flex items-center justify-between gap-2 border border-amber-700/50">
              <button
                id="btnCloseMobEquipPane"
                type="button"
                className="ruin-btn-ember px-3 py-1.5 text-xs font-semibold pd-touch-target"
              >
                ← 返回物品列表
              </button>
              <span className="gothic-title text-xs font-bold text-amber-200">角色穿戴与契约随从</span>
            </div>

            <div className="d2-card rounded-xl p-3 space-y-2.5">
              {/* 第一行：主角装备 / 契约随从 分栏切换 + 主角专属快捷操作 */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-stone-800 pb-2">
                <div id="invActorSwitchBar" className="inline-flex items-center gap-1" role="tablist" aria-label="配装对象">
                  <button
                    id="btnInvActorHero"
                    type="button"
                    data-inv-actor="hero"
                    role="tab"
                    aria-selected="true"
                    className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
                  >
                    主角装备
                  </button>
                  <button
                    id="btnInvActorMerc"
                    type="button"
                    data-inv-actor="merc"
                    role="tab"
                    aria-selected="false"
                    className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                  >
                    契约随从
                  </button>
                </div>

                {/* 主角专属操作（切到随从分栏时自动隐藏） */}
                <div id="invHeroHeaderActions" className="flex flex-wrap items-center gap-1.5">
                  <button
                    id="btnSwapWeaponSet"
                    type="button"
                    className="ruin-btn px-2 py-1 text-[11px] mono-num pd-touch-target"
                    title="一键交换左戒与右戒槽位"
                  >
                    ⇄ 互换左右戒
                  </button>
                  <button
                    id="btnAutoEquipBag"
                    type="button"
                    className="px-2.5 py-1 rounded text-[11px] mono-num font-semibold bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 transition pd-touch-target"
                    title="比较背包里的可用装备，自动换上更适合当前流派的装备"
                  >
                    ⚡ 一键换装
                  </button>
                </div>
              </div>

              {/* 主角纸娃娃与 12 穿戴槽面板 */}
              <div id="invHeroEquipSection" className="space-y-2">
                <div id="invHero8BitPaperDollWrap" className="flex flex-col xl:flex-row items-center xl:items-start gap-2.5 pt-0.5">
                  <div className="w-full xl:w-[158px] shrink-0 p-2 rounded-lg bg-[#090807] border border-[#463827] flex flex-col items-center gap-1.5">
                    <canvas
                      id="invHero8BitPaperDollCanvas"
                      width={160}
                      height={200}
                      className="w-[128px] h-[160px] xl:w-[144px] xl:h-[180px] pixel-art-canvas block cursor-pointer"
                      title="点击纸娃娃演练 8-Bit 攻击战姿与本命技能特效"
                    ></canvas>
                    <div id="invHero8BitGripBadge" className="w-full text-center text-[11px] mono-num text-amber-200 font-semibold truncate px-1"></div>
                    <div id="invHero8BitFxChips" className="w-full flex flex-wrap justify-center gap-1"></div>
                  </div>
                  <div id="equippedSlotsGrid" className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-1.5"></div>
                </div>
              </div>

              {/* 随从契约、复活、自动高亮提示与 3 穿戴槽面板 */}
              <div id="invMercEquipSection" className="hidden space-y-2">
                <div id="v44InvMercImmunityBanner" className="hidden p-2.5 rounded-lg bg-[#101C1B] border border-teal-500/75 text-xs space-y-1.5"></div>
                <div id="invMercQuickSwitchBar" className="p-2 rounded-lg bg-[#12100d] border border-stone-800 space-y-2 text-[11px] mono-num"></div>
                <div id="invMercHighlightHintBar" className="px-2.5 py-1.5 rounded-lg bg-teal-950/35 border border-teal-700/50 flex flex-wrap items-center justify-between gap-1.5 text-[11px] mono-num"></div>
                <div id="equippedMercSlotsGrid" className="grid grid-cols-1 gap-1.5"></div>
              </div>

              {/* 只读护符占用与破免实际状态摘要（点击打开右侧护符页，不改装备或破免开关） */}
              <button
                id="invLeftCharmSummaryBtn"
                type="button"
                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#13100c] hover:bg-[#1b1610] border border-[#3a2f21] hover:border-amber-600/60 transition flex items-center justify-between gap-2 text-[11px] mono-num pd-touch-target"
                title="打开圣物匣，查看已用格数和破免契石。打开页面不会改变装备。"
              >
                <span id="invLeftCharmSummaryText" className="truncate text-[#d8c7a8]">🧿 圣物匣 0/3 格 · 破免未激活</span>
                <span className="text-amber-300 font-semibold shrink-0">圣物匣 →</span>
              </button>
            </div>

            {/* 窄屏底部详情弹层遮罩 + 统一检视台（PC 固定于左列下半区独立滚动；<1024px 点选物品升起为底部弹层） */}
            <div id="mobInvSheetBackdrop" className="hidden lg:hidden fixed inset-0 z-[79] bg-black/75 backdrop-blur-[2px]"></div>
            <div
              id="itemInspectorBox"
              className="d2-tooltip-box rounded-xl p-3.5 text-center min-h-[180px] flex flex-col justify-between pd-inv-inspector-card"
            ></div>
          </div>

          {/* ==================== 右列 (~60%)：四页签原位容器（背包 / 仓库 / 护符 / 材料） ==================== */}
          <div id="invRightColumnPane" className="lg:col-span-7">
            <div className="d2-card rounded-xl p-3 space-y-2.5">
              {/* 工具栏第 1 行：四容器页签 + 情境动作（按需显示全部鉴定 / 共享域标签） */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-stone-800 pb-2">
                <div id="invContainerTabsBar" className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="库存容器">
                  <button
                    id="btnShowBagTab"
                    type="button"
                    data-inv-pane="bag"
                    role="tab"
                    aria-selected="true"
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60 pd-touch-target"
                  >
                    背包 <span className="mono-num">(<span id="bagCountLabel">0</span>/<span id="bagMaxCapLabel">48</span>)</span>
                  </button>
                  <button
                    id="btnShowStashTab"
                    type="button"
                    data-inv-pane="stash"
                    role="tab"
                    aria-selected="false"
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700 pd-touch-target"
                  >
                    仓库 <span className="mono-num">(<span id="stashCountLabel">0</span>)</span>
                  </button>
                  <button
                    id="btnShowCharmsTab"
                    type="button"
                    data-inv-pane="charms"
                    role="tab"
                    aria-selected="false"
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700 pd-touch-target"
                  >
                    圣物匣 <span className="mono-num">(<span id="charmTabOccLabel">0/3</span>)</span>
                  </button>
                  <button
                    id="btnShowMaterialsTab"
                    type="button"
                    data-inv-pane="materials"
                    role="tab"
                    aria-selected="false"
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700 pd-touch-target"
                  >
                    材料
                  </button>
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  <span
                    id="stashRealmTag"
                    className="hidden text-[11px] px-1.5 py-0.5 rounded bg-stone-900 border border-stone-800 text-emerald-300 mono-num"
                  >
                    [普通模式仓库]
                  </span>
                  <button
                    id="btnIdentifyAll"
                    type="button"
                    className="hidden px-2.5 py-1 rounded text-xs font-semibold bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/70 text-indigo-100 pd-touch-target"
                    title="鉴定当前容器内的全部未鉴定装备"
                  >
                    全部鉴定
                  </button>
                </div>
              </div>

              {/* <1024px 专属单栏快捷行（角色/随从穿戴入口 + 同屏唯一换装入口 + 手机全部入库） */}
              <div id="invMobileContextBar" className="lg:hidden flex flex-wrap items-center justify-between gap-1.5">
                <button
                  id="btnOpenMobEquipPane"
                  type="button"
                  className="ruin-btn px-2.5 py-1.5 text-xs font-semibold pd-touch-target"
                >
                  🛡 角色/随从 ›
                </button>
                <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                  <button
                    id="btnAutoEquipBagRight"
                    type="button"
                    className="px-2.5 py-1.5 rounded text-xs font-semibold bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 transition pd-touch-target"
                    title="智能流派一键换装（无需先打开穿戴页）"
                  >
                    ⚡ 一键换装
                  </button>
                  <button
                    id="btnQuickDepositAllMobile"
                    type="button"
                    data-trigger-deposit-all="1"
                    className="ruin-btn-ember px-2.5 py-1.5 text-xs font-semibold pd-touch-target"
                  >
                    全部入库
                  </button>
                </div>
              </div>

              {/* ==================== 子容器 A/B：背包 & 共享仓库共用装备工作区 ==================== */}
              <div id="invEquipmentContainerPane" className="space-y-2">
                {/* 工具栏第 2 行：紧凑单行合并快捷决策芯片 + 五部位分类 + PC 背包全部入库 */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div id="invDecisionFilters" className="flex flex-wrap gap-1 text-[11px]" role="group" aria-label="装备决策筛选"></div>
                    <div id="inventoryFilterBar" className="flex flex-wrap items-center gap-1 text-[11px] mono-num" role="group" aria-label="装备部位筛选">
                      <button type="button" data-inv-filter="all" className="inv-flt-btn ruin-btn-ember px-2 py-1 font-semibold pd-touch-target">全部</button>
                      <button type="button" data-inv-filter="weapon" className="inv-flt-btn ruin-btn px-2 py-1 pd-touch-target">武器</button>
                      <button type="button" data-inv-filter="offhand" className="inv-flt-btn ruin-btn px-2 py-1 pd-touch-target">副手</button>
                      <button type="button" data-inv-filter="armor" className="inv-flt-btn ruin-btn px-2 py-1 pd-touch-target">防具</button>
                      <button type="button" data-inv-filter="jewelry" className="inv-flt-btn ruin-btn px-2 py-1 pd-touch-target">首饰</button>
                    </div>
                  </div>
                  <button
                    id="btnQuickDepositAll"
                    type="button"
                    className="hidden lg:inline-flex ruin-btn-ember px-2.5 py-1 text-xs font-semibold items-center justify-center"
                    title="在营地或古路点将随身背包内的全部战利品存入共享仓库"
                  >
                    全部入库
                  </button>
                </div>

                {/* 工具栏第 3 行：渐进折叠低频搜索/品质/复合寻猎筛选栏 */}
                <details id="invSecondaryFilterDrawer" open={true} className="rounded-lg bg-[#110e0b] border border-[#2f261c] px-2.5 py-1.5">
                  <summary className="cursor-pointer text-[11px] text-[#cbb894] font-semibold select-none">
                    筛选与整理工具栏（关键词搜索 · 品质用途 · 高级复合筛选）
                  </summary>
                  <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                  <div className="relative flex-1 min-w-[148px]">
                    <input
                      id="inpInventorySearch"
                      type="text"
                      placeholder="搜索装备名 / 施法速度 / 攻速 / 4孔 / 太古 / 腐化…"
                      aria-label="搜索当前容器装备"
                      className="w-full pl-2.5 pr-7 py-1 rounded bg-[#0c0a09] border border-[#383027] text-xs text-[#e5d4b7] placeholder-[#786d5e] focus:outline-none focus:border-[#b89252] pd-touch-target"
                    />
                    <button
                      id="btnClearInvSearch"
                      type="button"
                      aria-label="清空搜索关键词"
                      title="仅清空搜索关键词"
                      className="hidden absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-xs text-stone-400 hover:text-amber-200"
                    >
                      ✕
                    </button>
                  </div>

                  <select
                    id="selInvQualityOrPurpose"
                    aria-label="品质或快捷用途筛选"
                    className="px-2 py-1 rounded bg-[#14110e] border border-[#4a3c2a] text-xs text-[#ead7b7] focus:outline-none focus:border-[#c99e52] pd-touch-target"
                  >
                    <optgroup label="装备品质">
                      <option value="all">品质/用途: 全部</option>
                      <option value="unique">暗金</option>
                      <option value="set">套装</option>
                      <option value="runeword">符文之语</option>
                      <option value="crafted">手工</option>
                      <option value="rare">亮金</option>
                      <option value="magic">魔法</option>
                      <option value="normal_superior">普通 / 超强</option>
                    </optgroup>
                    <optgroup label="快捷用途">
                      <option value="purpose:runeword_base">符语底材</option>
                      <option value="purpose:pending_socket_base">待打孔底材</option>
                    </optgroup>
                  </select>

                  <button
                    id="btnOpenInvHuntSheet"
                    type="button"
                    aria-haspopup="dialog"
                    className="ruin-btn px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 pd-touch-target"
                    title="按使用对象、状态、底材特性、总孔数与核心词缀组合寻猎"
                  >
                    <span>高级筛选</span>
                    <span id="invHuntCountBadge" className="hidden px-1.5 py-0.2 rounded-full bg-amber-600/90 text-[#120e09] text-[10px] mono-num font-bold">0</span>
                  </button>

                  <button
                    id="btnOpenInvSortMenu"
                    type="button"
                    className="ruin-btn px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 pd-touch-target"
                    title="按品质、等级与底材一键整理当前容器"
                  >
                    <span id="invSortBtnLabel">⇅ 整理</span>
                  </button>
                  </div>
                </details>

                {/* V4.4 Wave 1 UI-01: 战败/抗性整备模式横幅 */}
                <div
                  id="v44InvDefeatPrepBanner"
                  className="hidden p-2.5 rounded-lg bg-[#1E1410] border border-amber-500/80 text-xs space-y-2"
                ></div>

                {/* V4.4-M03 刷宝收获分类整理条（值得比较 / 圣杯底材锁保保留 / 安全分解过渡装） */}
                <div
                  id="invPostRunTriageBar"
                  className="hidden px-2.5 py-2 rounded-lg bg-[#15110c] border border-amber-700/45 text-xs"
                ></div>

                {/* 按需出现：激活条件摘要 / 命中计数 / 清除全部 */}
                <div
                  id="invActiveConditionsBar"
                  className="hidden px-2.5 py-1.5 rounded-lg bg-[#120f0c] border border-[#33291e] flex flex-wrap items-center justify-between gap-1.5 text-[11px] mono-num"
                ></div>

                {/* 按需出现：P2 多选管理动作条（零勾选时禁用全部提交按钮，绝不回退整仓） */}
                <div
                  id="invMultiSelectBar"
                  className="hidden px-2.5 py-1.5 rounded-lg bg-[#19140d] border border-amber-600/60 flex flex-wrap items-center justify-between gap-1.5 text-[11px] mono-num"
                ></div>

                {/* 自适应剩余视口高度的可滚动装备列表（彻底移除 max-h-[430px] 硬编码） */}
                <div id="inventoryItemsGrid" className="pd-inv-scroll-list grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1"></div>
                <div id="invEquipmentPager" className="flex flex-wrap items-center justify-center gap-2 text-[11px]" aria-label="装备分页"></div>

                {/* 底部栏：容量/整仓收藏摘要 + 多选 / 视图 / 批量管理菜单 */}
                <div className="pt-2 border-t border-stone-800/90 flex flex-wrap items-center justify-between gap-2">
                  <div id="vaultTrophySummaryStrip" className="text-[11px] mono-num text-[#cbb894] min-w-0"></div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <button
                      id="btnToggleInvMultiSelect"
                      type="button"
                      className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                      title="开启多选后，点装备卡片即可选中或取消。卡片上的操作按钮仍可单独使用。"
                    >
                      多选
                    </button>
                    <button
                      id="btnOpenInvViewMenu"
                      type="button"
                      aria-haspopup="dialog"
                      className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                      title="切换词缀详列卡 / 博物架网格与部位分区标题"
                    >
                      视图 ▾
                    </button>
                    <button
                      id="btnOpenInvBatchMenu"
                      type="button"
                      aria-haspopup="dialog"
                      className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
                      title="在当前筛选范围内执行带预览复核的批量分解、同款去重、锁定珍品或仓库管理"
                    >
                      <span id="invBatchMenuBtnLabel">批量管理 ▾</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* ==================== 子容器 C：护符（10×4 矩阵 + 破免状态 + 备用匣 + 祭坛直达） ==================== */}
              <div id="charmMatrixCard" className="hidden space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
                  <div>
                    <h3 className="gothic-title text-sm font-bold text-amber-200">10×4 护身符生效矩阵</h3>
                    <p id="charmSpaceReadout" className="text-[11px] text-stone-400 mono-num">0/40 格 · 拾取上限 48</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-amber-200 cursor-pointer pd-touch-target" title="方块占 2×2=4 格，折叠空间净增战利品拾取上限">
                      <input id="chkCarryCubeInBag" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
                      <span>携带方块盒(2×2)</span>
                    </label>
                    <label id="sunderCheckboxLabelWrap" className="flex items-center gap-1.5 text-xs text-red-300 cursor-pointer pd-touch-target" title="开启后需将破免超大护身符置入 10×4 矩阵方可实际生效">
                      <input id="chkSunderCharm" type="checkbox" className="rounded border-stone-600 bg-stone-900 text-red-600" defaultChecked={true} />
                      <span>破免开关</span>
                    </label>
                    <span id="sunderEffectiveStatusPill" className="px-2 py-0.5 rounded text-[11px] mono-num border border-stone-700 bg-stone-900 text-stone-300">
                      未生效
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-goto-altar-create="charm_infuse"
                      className="px-2.5 py-1 rounded text-xs font-semibold bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/60 text-indigo-200 pd-touch-target"
                      title="前往赫拉迪姆祭坛消耗 6 奥术粉尘灌注新护身符（完成后可一键原路返回）"
                    >
                      ✦ 祭坛：护符灌注 →
                    </button>
                    <button
                      type="button"
                      data-goto-altar-create="charm_reroll_gc"
                      className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-950/80 hover:bg-amber-900 border border-amber-600/60 text-amber-200 pd-touch-target"
                      title="前往赫拉迪姆祭坛消耗 4 奥术粉尘洗练 1×3 超大型护身符（完成后可一键原路返回）"
                    >
                      ↻ 祭坛：大板洗练 →
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      id="btnSalvageNormalCharms"
                      type="button"
                      className="ruin-btn px-2.5 py-1 text-xs text-amber-200 pd-touch-target"
                      title="拆解备用匣内未锁定的普通过渡护身符（自动保护唯一圣物、+1技能大板与锁定极品，每枚 +3 粉尘）"
                    >
                      🧹 拆普通符
                    </button>
                    <button
                      id="btnDedupeUniqueCharms"
                      type="button"
                      className="px-2.5 py-1 rounded text-xs font-semibold border border-amber-600/70 bg-amber-950/75 hover:bg-amber-900/80 text-amber-200 transition pd-touch-target"
                      title="保留并自动加锁每组唯一护身符中最高属性的第 1 名，拆解备用匣内未锁次级重复圣物符"
                    >
                      ♻ 去重唯一符
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#a99b86]">
                  提示：点击护身符可查看完整属性并在详情区摆入、卸下、锁定或送祭坛洗练；左右滑动矩阵不会误触卸下。
                </p>

                <div id="charmGridScrollViewport" className="overflow-x-auto">
                  <div id="charmGrid10x4" className="grid grid-cols-10 gap-1 p-1.5 rounded-lg bg-black/75 border border-stone-800 select-none"></div>
                </div>

                <div id="charmAggStatsBar" className="text-[11px] mono-num text-emerald-300 bg-stone-950/80 rounded px-2.5 py-1.5 border border-stone-800"></div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#c9b798]">备用护符匣（不占 10×4 空间、不生效）：</div>
                  <div id="charmReserveList" className="pd-inv-charm-reserve-scroll flex flex-wrap gap-1.5 max-h-[280px] overflow-y-auto pr-1"></div>
                </div>
              </div>

              {/* ==================== 子容器 D：材料（符文 / 宝石 / 宝珠 / 通货与底材 四子页） ==================== */}
              <div id="invMaterialsPane" className="hidden space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
                  <div id="invMaterialSubTabsBar" className="flex flex-wrap items-center gap-1" role="tablist" aria-label="材料分类">
                    <button
                      type="button"
                      data-mat-subtab="runes"
                      role="tab"
                      aria-selected="true"
                      className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
                    >
                      符文
                    </button>
                    <button
                      type="button"
                      data-mat-subtab="gems"
                      role="tab"
                      aria-selected="false"
                      className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                    >
                      宝石 <span id="matGemCountBadge" className="mono-num text-[11px]">(0)</span>
                    </button>
                    <button
                      type="button"
                      data-mat-subtab="jewels"
                      role="tab"
                      aria-selected="false"
                      className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                    >
                      宝珠 <span id="matJewelCountBadge" className="mono-num text-[11px]">(0)</span>
                    </button>
                    <button
                      type="button"
                      data-mat-subtab="currencies"
                      role="tab"
                      aria-selected="false"
                      className="ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target"
                    >
                      通货与底材
                    </button>
                  </div>
                </div>

                {/* 材料子页 1：符文（默认仅显示已拥有 + 保留2枚批量合阶 + 选中检视单次合阶） */}
                <div id="invMatRunesSection" className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-[#d6c5a9] cursor-pointer pd-touch-target">
                      <input id="chkRunesOwnedOnly" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
                      <span>仅显示已拥有符文</span>
                    </label>
                    <button
                      id="btnBulkCombineRunes"
                      type="button"
                      className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
                      title="每种符文保留 2 枚，其余向上合成（R09~R16 需无瑕宝石 G3，R17~R24 需完美宝石 G4 与粉尘）"
                    >
                      ⚡ 每种保留 2 枚，其余合成
                    </button>
                  </div>
                  <div id="invRuneCombineRuleBanner" className="px-2.5 py-1.5 rounded bg-[#14100c] border border-stone-800 text-[11px] text-[#b5a388]">
                    规则：R01→R08 仅需 3 合 1；R08→R16 每步需 1 颗无瑕宝石(G3)；R16→R24 每步需 2 合 1 + 1 颗完美宝石(G4) + 奥术粉尘。
                  </div>
                  <div id="currencyDrawerGrid" className="pd-inv-scroll-list grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 pr-1"></div>
                </div>

                {/* 材料子页 2：宝石（24种静态五宿主宝石 + 一键合成高阶宝石 + 祭坛宝石合成直达） */}
                <div id="invMatGemsSection" className="hidden space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs text-[#cbb894] font-semibold">六色四阶宝石（24 种五部位属性 · 3 合 1 升阶）</span>
                    <button
                      type="button"
                      data-goto-altar-create="gem_combine"
                      className="px-2.5 py-1 text-xs font-semibold rounded border border-amber-600/60 bg-amber-950/70 hover:bg-amber-900 text-amber-200 transition pd-touch-target"
                      title="前往赫拉迪姆祭坛将宝石镶嵌进装备空孔或合成升阶"
                    >
                      ★ 前往祭坛：宝石合成 →
                    </button>
                  </div>
                  <div id="invGemsBatchBar"></div>
                  <div id="invGemsGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-1.5"></div>
                </div>

                {/* 材料子页 3：宝珠（独立分页收纳匣 + 精确分组 + 批量管理与二次确认） */}
                <div id="invMatJewelsSection" className="hidden space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span id="jewelDrawerHeading" tabIndex={-1} className="text-xs text-[#cbb894] font-semibold focus:outline-none">宝珠匣（独特刻面与亮金宝珠）</span>
                    <button
                      type="button"
                      data-goto-altar-create="jewel_socket"
                      className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target"
                      title="前往赫拉迪姆祭坛将持有宝珠镶嵌进装备空孔"
                    >
                      ❖ 前往祭坛：镶嵌宝珠 →
                    </button>
                  </div>
                  <div id="jewelDrawerStrip" className="space-y-2"></div>
                </div>

                {/* 材料子页 4：通货与底材明细 */}
                <div id="invMatCurrenciesSection" className="hidden space-y-2">
                  <div id="invCurrenciesDetailBox" className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mono-num"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
