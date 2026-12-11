import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface CampfireLobbyModalProps {
  snapshot?: SimSnapshot;
}

export function CampfireLobbyModal(_props: CampfireLobbyModalProps) {
  return (
    <Fragment>
{/* 荒野残垣篝火 · 先驱选人与纯净零遗产开荒大厅（首屏引导 & 随时按 H 唤出） */}
<div id="campfireHallModal" className="fixed inset-0 z-50 bg-[#070605]/95 backdrop-blur-md overflow-y-auto p-3 sm:p-5">
  <div className="max-w-6xl mx-auto d2-card p-4 sm:p-5 space-y-4 border border-[#5e4b32]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2b241d] pb-3">
      <div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-[11px] mono-num bg-[#241a10] border border-[#7a5a32] text-[#e3c678]">SANCTUARY CAMPFIRE</span>
          <h1 className="gothic-title text-base sm:text-lg font-bold text-[#eadbc2]">荒野残垣篝火 · 先驱选人与零基础开荒大厅</h1>
        </div>
        <p className="text-xs text-[#9c9080] mt-0.5">围坐邪典残垣篝火遴选八大异端修会阶位（固定 4男 / 4女 宿命阵容 · 56 种主副异构组合晋升专属双职阶位）—— 支持开启「Lv.1 纯净零遗产开荒纪元」</p>
      </div>
      <div className="flex items-center gap-2">
        <button id="btnCampfireOpenWiki" type="button" className="ruin-btn px-3 py-1.5 text-xs text-[#d6be8a]">
          📖 先看开荒攻略圣典
        </button>
        <button id="btnResumeCurrentHero" type="button" className="ruin-btn-ember px-3.5 py-1.5 text-xs font-bold">
          ▶ 继续当前先驱征途 [Esc]
        </button>
      </div>
    </div>

    {/* 顶部：实时动态篝火六专精 2.5D 剪影立牌剧场 */}
    <div className="w-full overflow-hidden border border-[#2f261e] bg-[#080706] relative">
      <canvas id="campfireHallCanvas" className="w-full h-44 sm:h-48 block cursor-pointer" title="点击篝火旁任意一位先驱立牌可直接切换主专精预览"></canvas>
    </div>

    {/* 下部左右分栏：左侧从零建号（纯净开荒 vs 终局速测），右侧已有先驱角色名册 */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      {/* 左：新建角色与 65/35 双专精定轨 */}
      <div className="lg:col-span-7 p-3.5 bg-[#12100e] border border-[#2f271f] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262019] pb-2">
          <span className="gothic-title text-sm font-bold text-[#e2cfa9]">点燃新灵魂之火 · 定制 65/35 双专精先驱</span>
          <span className="text-[11px] mono-num text-[#9e917f]">65/35 双核 · 主修单槽 Lv.20 · 副修总池 24 点封顶 (6点觉醒/18点显化)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <label htmlFor="inpCampfireHeroName" className="block text-[11px] text-[#a99c8a] mb-1">新先驱名号</label>
            <input id="inpCampfireHeroName" type="text" maxLength="18" value="奥尔德林" className="w-full bg-[#090807] border border-[#3a3127] px-2.5 py-1.5 text-[#ebd9bc] focus:outline-none focus:border-[#b89252]" />
          </div>
          <div className="sm:col-span-6">
            <span className="block text-[11px] text-[#a99c8a] mb-1">生死规则域（软硬核物理隔离）</span>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 border border-[#364a32] bg-[#141a13] cursor-pointer">
                <input type="radio" name="campfireRealm" value="softcore" defaultChecked={true} />
                <span className="text-[#a8cfa0] font-semibold">普通软核 SC</span>
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 border border-[#5c2926] bg-[#1d1110] cursor-pointer">
                <input type="radio" name="campfireRealm" value="hardcore" />
                <span className="text-[#e0948e] font-semibold">专家一命 HC</span>
              </label>
            </div>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#c7b38e] font-semibold mb-1.5">① 选择主专精 (65% 权重 · 决定核心技能树、站位帧率、立牌形象与破格特权)：</div>
          <div id="campfirePrimaryCards" className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"></div>
        </div>

        <div>
          <div className="text-[11px] text-[#a89b88] font-semibold mb-1.5">② 选择副专精 (35% 权重 · 总池 24 点封顶 · 可切 A/B 支援倾向并在 18 点解锁战场二阶显化)：</div>
          <div id="campfireSecondaryPills" className="flex flex-wrap gap-1.5"></div>
        </div>

        <div id="campfireKeystonePreview" className="p-2.5 bg-[#171310] border-l-2 border-[#c2954e] text-[#dfd0b8] space-y-0.5"></div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button id="btnStartPureZeroLegacyLv1" type="button" className="ruin-btn-ember py-2.5 px-3 font-bold text-xs text-center" title="进入完全独立的纯净开荒分区：Lv.1 起步、空公共大箱子、0初始高符，送 5 属性点 + 1 技能点与 2 孔白板开荒装，原汁原味从刷女伯爵凑【隐秘】甲开始！">
            🔥 开启 Lv.1 纯净零遗产开荒 (独立空箱)
          </button>
          <button id="btnStartEndgameSandbox88" type="button" className="ruin-btn py-2.5 px-3 font-semibold text-xs text-center text-[#cfc4b2]" title="直接以 Lv.88 满配本命武器/副手/防具踏入标准沙盒域，沙盒公共大箱子预置全套 40 件 N+1 弹性职业绿装与核心暗金底材，快速体验深渊、符文之语与红门三魔神">
            ⚡ 创建 Lv.88 终局沙盒速测号
          </button>
        </div>
      </div>

      {/* 右：当前账号已保存角色存档槽列表 */}
      <div className="lg:col-span-5 p-3.5 bg-[#12100e] border border-[#2f271f] flex flex-col justify-between space-y-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#262019] pb-2">
            <div className="flex items-center gap-2">
              <span className="gothic-title text-sm font-bold text-[#d8c39e]">篝火旁待命的先驱档案</span>
              <span id="campfireSlotCountBadge" className="text-[11px] mono-num text-[#968977]">0 位先驱</span>
            </div>
            <div id="campfireRosterSortBar" className="inline-flex flex-wrap items-center gap-1 text-[11px]">
              <button type="button" data-roster-sort="level_desc" className="ruin-btn px-1.5 py-0.5 text-[10px]" title="按等级从高到低排序">等级↓</button>
              <button type="button" data-roster-sort="realm_group" className="ruin-btn px-1.5 py-0.5 text-[10px]" title="按开荒域/沙盒域与软硬核分组">按域</button>
              <button type="button" data-roster-sort="mastery" className="ruin-btn px-1.5 py-0.5 text-[10px]" title="按八大主修会排序">修会</button>
              <button id="btnOpenWipeAllFromCampfire" type="button" className="px-1.5 py-0.5 rounded bg-red-950/70 hover:bg-red-900 border border-red-800/70 text-red-200 text-[10px] font-semibold" title="彻底抹除全部角色、公共仓库、符文、宝珠、粉尘与图鉴存档">☠清空存档</button>
            </div>
          </div>
          <div id="campfireRosterCards" className="space-y-2 max-h-[340px] overflow-y-auto pr-1"></div>
        </div>
        <div className="p-2.5 bg-[#171411] border border-[#2b241d] text-[11px] text-[#9c8f7d] space-y-1">
          <div className="text-[#cbb489] font-semibold">✦ 零基础开荒三步上手提示：</div>
          <div>1. 点击左下方「开启 Lv.1 纯净零遗产开荒」踏入罗格营地，先按 <kbd className="px-1 bg-black border border-[#3a3126] text-[#e3c678]">C</kbd> 分配初始 5 属性点与 1 技能点。</div>
          <div>2. 推进 D1「遗忘高塔第五层」刷齐 <span className="q-rune">7#塔尔 + 5#爱斯</span>，在随身 2 孔布甲上原地一键镶嵌开荒神甲【隐秘 (+25%FCR)】。</div>
          <div>3. 随时点击顶栏「攻略圣典[W]」，系统会实时扫描你的箱子提示当前可合成的符文之语与下一帧率断点！</div>
        </div>
      </div>
    </div>
  </div>
</div>

    </Fragment>
  );
}
