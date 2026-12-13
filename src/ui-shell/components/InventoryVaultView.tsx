import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface InventoryVaultViewProps {
  snapshot?: SimSnapshot;
}

export function InventoryVaultView(_props: InventoryVaultViewProps) {
  return (
    <Fragment>
  {/* ==================== TAB 2: 行囊与原地赫拉迪姆铁匠台（二合一零跳转） ==================== */}
  <section id="view-inventory" className="hidden space-y-3.5">
    {/* 通货与信物条 */}
    <div className="d2-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
      <span className="gothic-title text-xs font-bold text-[#c9b28a]">通货与信物</span>
      <div id="hudCurrencyStrip" className="flex flex-wrap items-center gap-2 text-xs mono-num text-[#cfc6b8]"></div>
    </div>

    {/* v81 移动端专属行囊分段切换条（PC >=768px 完全隐藏，左右双栏原样同屏并排） */}
    <div id="mobInvSubTabBar" className="grid grid-cols-3 gap-1.5 md:hidden">
      <button type="button" data-mob-inv-tab="vault" className="ruin-btn-ember py-2 text-xs font-semibold">🎒 背包与仓库</button>
      <button type="button" data-mob-inv-tab="equip" className="ruin-btn py-2 text-xs font-semibold">🛡 穿戴与随从</button>
      <button type="button" data-mob-inv-tab="charms" className="ruin-btn py-2 text-xs font-semibold">🧿 10×4 护符匣</button>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 左：穿戴栏 + 检视台 + 10×4 护身符矩阵 */}
      <div className="lg:col-span-6 space-y-3">
        <div data-mob-inv-pane="equip" className="mob-pane-hidden d2-card rounded-xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="gothic-title text-sm font-bold text-amber-200">穿戴装备</h2>
              <button id="btnSwapWeaponSet" type="button" className="ruin-btn-ember px-2 py-0.5 text-[11px] mono-num font-semibold" title="快捷键 [X]：切换主战 I 套与副手战吼 II 套（副手挂战争召唤 CTA 可常驻生效战斗体制）">
                ⇄ I / II 套 <span className="pd-kb-hint">[X]</span>
              </button>
              <button id="btnAutoEquipBag" type="button" className="px-2 py-0.5 rounded text-[11px] mono-num font-semibold bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 transition" title="智能流派一键换装：实时模拟候选装备替换后的专精真实帧率/秒伤、抗性缺口有效生命(EHP)、套装共鸣与关键机制特性（防冰冻/谜团传送/双持&双手权衡），不再死板限制 iLvl 高低，自动拒绝高 iLvl 废词缀与空白符语底材误替">
                ⚡ 一键换装
              </button>
            </div>
            <label id="sunderCheckboxLabelWrap" className="flex items-center gap-1.5 text-xs text-red-300 cursor-pointer" title="需拥有破免超大护身符并置入 10×4 矩阵方可激活（地狱精英/恐怖地带掉落）">
              <input id="chkSunderCharm" type="checkbox" className="rounded border-stone-600 bg-stone-900 text-red-600" defaultChecked={true} />
              <span>破免板激活</span>
            </label>
          </div>
          {/* v70 布局方案 B：行囊穿戴栏同步嵌入实时 8-Bit 动态全身纸娃娃与神装异象芯片 */}
          <div id="invHero8BitPaperDollWrap" className="flex flex-col xl:flex-row items-center xl:items-start gap-3 pt-1">
            <div className="w-full xl:w-[176px] shrink-0 p-2 rounded-lg bg-[#090807] border border-[#463827] flex flex-col items-center gap-1.5">
              <canvas id="invHero8BitPaperDollCanvas" width={160} height={200} className="w-[144px] h-[180px] xl:w-[160px] xl:h-[200px] pixel-art-canvas block cursor-pointer" title="点击纸娃娃演练 8-Bit 攻击战姿与本命技能特效 · 左下/右下纹章实时同步主副手装备"></canvas>
              <div id="invHero8BitGripBadge" className="w-full text-center text-[11px] mono-num text-amber-200 font-semibold truncate px-1"></div>
              <div id="invHero8BitFxChips" className="w-full flex flex-wrap justify-center gap-1"></div>
            </div>
            <div id="equippedSlotsGrid" className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
          </div>
          <div id="invMercQuickSwitchBar" className="pt-2 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-1.5 text-[11px] mono-num"></div>
        </div>

        <div id="mobInvSheetBackdrop" className="hidden md:hidden fixed inset-0 z-[79] bg-black/75 backdrop-blur-[2px]"></div>
        <div id="itemInspectorBox" className="d2-tooltip-box rounded-xl p-4 text-center min-h-[240px] flex flex-col justify-between"></div>

        <div id="charmMatrixCard" data-mob-inv-pane="charms" className="mob-pane-hidden d2-card rounded-xl p-3.5 space-y-2 border border-amber-700/50">
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-stone-800 pb-2">
            <div>
              <h3 className="gothic-title text-sm font-bold text-amber-200" title="置入 10×4 矩阵的护身符实时生效；点击已摆入格子可卸下，塞太满会压缩随身拾取上限">10×4 护身符矩阵</h3>
              <p id="charmSpaceReadout" className="text-[11px] text-stone-400 mono-num">0/40 格 · 拾取上限 48</p>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1 text-[11px] text-amber-200 cursor-pointer" title="方块占 2×2=4 格，折叠空间净增 +4 件战利品容量">
                <input id="chkCarryCubeInBag" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
                <span>方块盒(2×2)</span>
              </label>
              <button id="btnRollNewCharm" type="button" className="px-2 py-1 rounded text-[11px] font-semibold bg-indigo-950 hover:bg-indigo-900 border border-indigo-500/60 text-indigo-200" title="消耗 6 点奥术粉尘灌注鉴定一枚随机 1×1 / 1×2 / 1×3 魔法护身符（11类前缀 × 7类后缀独立变量抽取，极品/技能板自动加锁！）">
                + 灌注护符(6尘)
              </button>
              <button id="btnSalvageNormalCharms" type="button" className="ruin-btn px-2 py-1 text-[11px] text-amber-200" title="一键拆解备用匣内未锁定的普通过渡护身符（自动保护唯一火炬/毁灭/破免板、+1技能大板与★极品锁定符）">
                🧹 拆普通符(+3尘)
              </button>
              <button id="btnDedupeUniqueCharms" type="button" className="px-2 py-1 rounded text-[11px] font-semibold border border-amber-600/70 bg-amber-950/75 hover:bg-amber-900/80 text-amber-200 transition" title="自动保留并上锁每类破免板/各职业火炬/毁灭/死神低语/基德中属性最高的第 1 名，一键拆解未锁定的多余同组唯一圣物护符">
                ♻ 去重圣物符
              </button>
              <button id="btnToggleMobCharmInspect" type="button" className="md:hidden px-2 py-1 rounded text-[11px] font-semibold border border-sky-600/60 bg-stone-900 text-sky-200">
                🔍 点检:关
              </button>
            </div>
          </div>
          <p className="md:hidden text-[11px] text-[#a99b86]">提示：手指左右滑动可精准点选 10×4 矩阵；长按护符（或开启「🔍点检」）可查看完整词缀不误卸。</p>
          <div id="charmGridScrollViewport" className="overflow-x-auto">
            <div id="charmGrid10x4" className="grid grid-cols-10 gap-1 p-1.5 rounded-lg bg-black/75 border border-stone-800 select-none"></div>
          </div>
          <div id="charmAggStatsBar" className="text-[11px] mono-num text-emerald-300 bg-stone-950/80 rounded px-2.5 py-1.5 border border-stone-800"></div>
          <div>
            <div className="text-[11px] text-stone-400 mb-1" title="放在备用匣中不占格也不生效，点击自动塞入上方 10×4 矩阵">备用护符匣（点击摆入）：</div>
            <div id="charmReserveList" className="flex flex-wrap gap-1.5"></div>
          </div>
        </div>
      </div>

      {/* 右：拾取过滤 + 随身包 / 永久共享大箱子 */}
      <div data-mob-inv-pane="vault" className="lg:col-span-6 space-y-3">
        <div className="d2-card rounded-xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="gothic-title text-xs font-bold text-amber-200" title="掉落现场自动拆解低价值杂物，自动保护≥2孔底材、4孔蓝盾、无形/超强与暗金绿装">拾取自动分解</span>
            <div className="flex flex-wrap items-center gap-3 text-xs text-stone-300">
              <label className="flex items-center gap-1 cursor-pointer" title="自动分解无孔或劣质普通白板">
                <input id="chkFilterWhite" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
                <span>无孔白板</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer" title="自动分解非 4 孔普通蓝装为奥术粉尘">
                <input id="chkFilterMagic" type="checkbox" className="rounded bg-stone-900 border-stone-600" />
                <span>普通蓝装</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer" title="自动分解普通/噩梦少于 4 词缀、地狱少于 5 词缀（自动保留+全技能极品）的过渡黄装为铁匠碎块">
                <input id="chkFilterRare" type="checkbox" className="rounded bg-stone-900 border-stone-600" />
                <span>过渡黄装</span>
              </label>
            </div>
          </div>
        </div>

        {/* 随身战利品 vs 永久共享储藏箱 */}
        <div className="d2-card rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
            <div className="flex items-center gap-2">
              <button id="btnShowBagTab" type="button" className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60">
                随身战利品 (<span id="bagCountLabel">0</span>/<span id="bagMaxCapLabel">48</span>)
              </button>
              <button id="btnShowStashTab" type="button" className="px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700">
                赫拉迪姆永久箱 (<span id="stashCountLabel">0</span>)
              </button>
              <span id="stashRealmTag" className="text-[11px] px-1.5 py-0.5 rounded bg-stone-900 border border-stone-800 text-emerald-300">[软核SC同域共享]</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-[#c7b48e] cursor-pointer" title="开启后新掉落与回营装备由迪卡·凯恩自动免费辨识，免去手动逐件鉴定">
                <input id="chkAutoIdentify" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
                <span>凯恩自动辨识</span>
              </label>
              <button id="btnAutoEquipBagRight" type="button" className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 transition" title="智能流派一键换装：自动辨识并按当前专精流派真实攻防帧率、抗性缺口、套装与核心词缀契合度择优换装（不限 iLvl 高低，自动保护空白符语底材）">
                ⚡ 一键换装
              </button>
              <button id="btnIdentifyAll" type="button" className="ruin-btn px-2.5 py-1 text-xs">
                凯恩一键全鉴定
              </button>
              <button id="btnQuickDepositAll" type="button" className="ruin-btn-ember px-2.5 py-1 text-xs font-semibold">
                全部转入永久箱
              </button>
            </div>
          </div>
          {/* 赫拉迪姆六页分类大箱子宝库页签 + 藏品统计与博物架/名录双视图切换 */}
          <div id="stashVaultHeaderPanel" className="p-2.5 rounded-lg bg-[#110f0d] border border-[#32291f] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div id="vaultTrophySummaryStrip" className="text-[11px] mono-num text-[#cbb894]">宝库清点中…</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button id="btnAutoLockValuables" type="button" className="ruin-btn px-2 py-0.5 text-[11px] text-[#e8cf8c]" title="一键为包内与大箱子中所有暗金、职业绿装、符文之语及手工橙装开启🔒圣物保护锁">🔒 一键锁暗金/绿/符语</button>
                <button id="btnToggleVaultViewMode" type="button" className="ruin-btn-ember px-2 py-0.5 text-[11px] mono-num font-semibold" title="在「词缀详列卡（直接预览核心词缀）」与「战利品博物架（大图标网格鉴赏）」之间切换">▦ 切为博物架大图标</button>
              </div>
            </div>
            <div id="stashVaultTabsBar" className="flex flex-wrap items-center gap-1 text-[11px] mono-num"></div>
          </div>

          {/* 单行部位/品质快筛条 + 一键分解未锁过渡装（严格保护🔒已锁与暗金/绿装/符语/3+孔底材） */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1">
            <div id="inventoryFilterBar" className="flex flex-wrap items-center gap-1 text-[11px] mono-num">
              <button type="button" data-inv-filter="all" className="inv-flt-btn ruin-btn-ember px-2 py-0.5 font-semibold">全部</button>
              <button type="button" data-inv-filter="weapon_grp" className="inv-flt-btn ruin-btn px-2 py-0.5" title="仅显示主手武器（剑/锤/弓弩/法球/图腾杖/刃爪）">主手武器</button>
              <button type="button" data-inv-filter="offhand_grp" className="inv-flt-btn ruin-btn px-2 py-0.5" title="仅显示副手装备（盾牌/猎鹰箭袋/骸骨魂匣/星盘仪）">副手(盾/箭袋/魂匣)</button>
              <button type="button" data-inv-filter="armor_grp" className="inv-flt-btn ruin-btn px-2 py-0.5" title="头盔/头环/胸甲/腰带/手套/战靴">防具</button>
              <button type="button" data-inv-filter="jewelry_grp" className="inv-flt-btn ruin-btn px-2 py-0.5" title="项链与左右戒指">首饰</button>
              <button type="button" data-inv-filter="merc_grp" className="inv-flt-btn ruin-btn px-2 py-0.5" title="随从专用与当前契约随从可穿戴的武器/头盔/胸甲">随从装</button>
              <button type="button" data-inv-filter="socket_base" className="inv-flt-btn ruin-btn px-2 py-0.5">有孔底材</button>
              <button type="button" data-inv-filter="high_tier" className="inv-flt-btn ruin-btn px-2 py-0.5 text-[#d6be8a]">暗金/绿/符语</button>
              <button type="button" data-inv-filter="duplicates" className="inv-flt-btn ruin-btn px-2 py-0.5 text-amber-200" title="仅显示当前容器内拥有 ≥2 件同款的暗金或套装装备，自动标注 ★同款最佳 与 同款次级">♻ 重复收藏</button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button id="btnDedupeInferiorRelics" type="button" className="px-2 py-0.5 rounded border border-amber-700/70 bg-amber-950/75 hover:bg-amber-900/80 text-[11px] text-amber-200 font-semibold transition" title="自动为每组重复暗金/绿装中评分最高的第 1 名开启 🔒圣物锁，并一键拆解其余未上锁、未镶嵌、未融合的同款次级重复件（≥2LP重复暗金额外返还永恒余烬）">
                ♻ 一键去重次级
              </button>
              <button id="btnBulkSalvageUnlocked" type="button" className="ruin-btn px-2 py-0.5 text-[11px] text-[#c98b86]" title="一键分解当前列表内未上锁(🔒)的普通亮金/蓝装/无孔白板（自动跳过🔒已锁、暗金、绿装、手工橙装、符文之语、保险匣与≥2孔优质底材）">
                一键分解未锁黄蓝白
              </button>
              <button id="btnOpenClearStashModal" type="button" className="px-2 py-0.5 rounded border border-red-800/70 bg-red-950/60 hover:bg-red-900/70 text-[11px] text-red-200 transition" title="打开二次确认弹窗，一键清空永久公共仓库中的全部闲置装备（默认保留🔒上锁装备并自动折算金币/粉尘/碎块）">
                🗑 一键清空仓库
              </button>
            </div>
          </div>
          {/* v72 关键词实时检索 + 五维分类智能整理引擎 + 分区标题开关 + 入库自动整理 */}
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            <input id="inpInventorySearch" type="text" placeholder="🔍 搜装备名 / 词缀(FCR/IAS/全抗/穿刺) / 4孔 / 无形 / LP..." className="flex-1 min-w-[165px] px-2.5 py-1 rounded bg-[#0c0a09] border border-[#383027] text-xs text-[#e5d4b7] placeholder-[#786d5e] focus:outline-none focus:border-[#b89252]" />
            <button id="btnClearInvSearch" type="button" className="ruin-btn px-2 py-1 text-[11px] text-stone-400" title="清空搜索词与词缀高亮">清空</button>
            <select id="selInventorySortMode" className="px-2 py-1 rounded bg-[#14110e] border border-[#4a3c2a] text-[11px] text-[#ead7b7] focus:outline-none focus:border-[#c99e52]" title="选择背包与公共大箱子的智能整理规则">
              <option value="slot_category">部位分类聚合 (武→盾→防→饰)</option>
              <option value="tier_lp">品质与★LP潜能优先</option>
              <option value="build_fit">当前流派契合度优先</option>
              <option value="base_sockets">符语底材 &amp; 孔数优先</option>
              <option value="ilvl_desc">物品等级 (iLvl) 降序</option>
            </select>
            <button id="btnSortInventory" type="button" className="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold" title="按当前选定的智能排序模式立即整理当前容器并持久化顺序">
              ⇅ 立即整理
            </button>
            <button id="btnToggleInvGroupHeaders" type="button" className="ruin-btn px-2 py-1 text-[11px] mono-num text-amber-200" title="在列表/博物架中显示或隐藏「主手兵刃 / 副手护具 / 防具 / 首饰」分区标题栏">
              ▤ 分区:开
            </button>
            <label className="flex items-center gap-1 text-[11px] text-[#cbb894] cursor-pointer px-1.5 py-0.5 rounded bg-[#14110d] border border-[#30271d]" title="开启后每次回城撤离或一键转入永久大箱子时，自动按所选整理模式归类排序大箱子">
              <input id="chkAutoSortOnDeposit" type="checkbox" defaultChecked={true} className="rounded bg-stone-900 border-stone-600" />
              <span>入库自动理</span>
            </label>
          </div>
          {/* v38：六页大箱子核心词缀一键高亮/复合筛选条（支持多词缀叠加寻猎如 FCR+技能 / IAS+压碎CB，支持「高亮浮现」与「仅显命中」双模式） */}
          <div id="vaultAffixHighlightBar" className="p-1.5 mb-1.5 rounded bg-[#110e0c] border border-[#2d241c] flex flex-wrap items-center justify-between gap-1 text-[11px] mono-num"></div>
          <div id="inventoryItemsGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[430px] overflow-y-auto pr-1"></div>
        </div>

        {/* 无限堆叠通货抽屉 */}
        <div className="d2-card rounded-xl p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="gothic-title text-sm font-bold text-amber-200">无限堆叠符文抽屉 &amp; 60槽变量宝珠收纳匣（地狱后期掉落 · 零背包占用）</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button id="btnBulkCombineRunes" type="button" className="ruin-btn px-2.5 py-1 text-[11px] text-amber-200 font-semibold" title="自动为 1#~28# 每种符文保留 2 枚常用符文之语底材余量（防 7#/8#/10#/15# 断粮），将超出余量的低中号符文一键向上批量合成高阶符文！">
                ⚡ 保留2枚一键合阶
              </button>
              <button id="btnCarveRandomJewel" type="button" className="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold" title="消耗 15 奥术粉尘雕琢 1 颗宝珠（随角色难度与等级解锁阶梯：普通出 2~3词缀过渡黄珠；噩梦 Lv.36+ 解锁 12% 彩虹刻面/40-15暗金珠；地狱 Lv.75+ 额外开放 1.2% 惊喜★基石珠）">
                ❖ 15粉尘雕琢宝珠
              </button>
              <button id="btnCarveKeystoneJewel" type="button" className="px-2.5 py-1 text-[11px] font-semibold rounded border border-fuchsia-500/70 bg-purple-950/80 hover:bg-purple-900 text-fuchsia-200 transition" title="Lv.60+ 终局定向凝练（消耗 45 奥术粉尘 + 1 世界之石碎片）：100% 必出【★基石机制神珠】或【四系 5/5 彩虹刻面特效珠】！">
                ★ 45尘+1世界石凝练基石珠
              </button>
            </div>
          </div>
          <div id="jewelDrawerStrip" className="space-y-2 mb-2.5"></div>
          <div id="currencyDrawerGrid" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2"></div>
        </div>
      </div>
    </div>
  </section>

    </Fragment>
  );
}
