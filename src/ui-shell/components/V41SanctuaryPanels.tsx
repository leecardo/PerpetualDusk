import { h } from '../jsx-runtime';

/**
 * PerpetualDusk V4.1 (M4) · Full UI Cutover Responsive TSX Panels (Desktop 1280px+ & Mobile 390px)
 * Covers:
 *  1. Campfire & Isolated v41 New-Start Creation + PD-CHRONICLE-V41- Import/Export & Legacy Rejection
 *  2. Inventory 10 Hero Slots (Active/Disabled Remediation) + 3 Merc Slots + 3x3 Relic Satchel (3/6/9) + Wallet Drawer
 *  3. Workshop W01..W10 Ten-Craft Console (Read-Only Quote, Before/After Diff, Disable Risk & Zero-Gold Salvage Confirm)
 *  4. Character Build Preview Source Breakdown & Active 2pc/3pc Set Telemetry
 *  5. Holy Grail Domain-Isolated 144-Item Ledger (72 Uniques + 54 Set Pieces + 18 MIs + ★T0 Counter)
 *  6. Horadric Codex Bidirectional Search (Mastery / Action Base W,S,B,K,C / Category / Keyword)
 */

export function V41CampfireArchiveBar() {
  return (
    <section
      id="v41CampfireAndArchivePanel"
      aria-label="V4.1 全新开档营地与独立存档管理"
      className="relative z-[55] w-full max-w-7xl mx-auto px-3 pt-2"
    >
      <div className="d2-card rounded-md bg-[#110E0C]/95 border border-amber-700/60 p-3 space-y-2.5 text-xs text-[#DECFAF] overflow-x-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="gothic-title text-sm font-bold text-amber-200">
              V4.1 全新开档先驱营地（独立库 PerpetualDuskChronicleDB_v41）
            </span>
            <span
              id="v41ActiveHeroBadge"
              className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-amber-100 mono-num text-[11px]"
            >
              暮火新先驱 · normal · Rev #0
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="btnV41ReloadFromIdb"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-sky-200"
            >
              从 v41 库重载恢复
            </button>
            <button
              id="btnV41CloseCampfireToTown"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold"
            >
              进入庇护所城镇
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {/* 新建 V4.1 角色（normal / expert 域物理隔离） */}
          <div className="p-2.5 rounded bg-[#181410] border border-[#3B3125] space-y-2">
            <div className="text-[11px] font-semibold text-[#EAD8B5]">新建 V4.1 纯净角色（零旧档迁移）</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <input
                id="inpV41HeroName"
                type="text"
                defaultValue="暮火新先驱"
                aria-label="V4.1 新角色名称"
                className="min-h-[36px] w-full px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              />
              <select
                id="selV41Domain"
                aria-label="V4.1 存档域"
                className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              >
                <option value="normal">标准域 (normal)</option>
                <option value="expert">专家域 (expert)</option>
              </select>
              <select
                id="selV41MasteryId"
                aria-label="V4.1 主专精选择"
                className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              >
                <option value="1A">1A 雷暴导流 (C1)</option>
                <option value="1B">1B 霜烬调相 (C1)</option>
                <option value="2A">2A 亡灵统御 (C2)</option>
                <option value="2B">2B 腐骨凋零 (C2)</option>
                <option value="3A">3A 曜变星热 (C3)</option>
                <option value="3B">3B 星轨阵列 (C3)</option>
                <option value="4A">4A 赤潮双刃 (C4)</option>
                <option value="4B">4B 烬誓苦修 (C4)</option>
                <option value="4C">4C 碎岳重锤 (C4)</option>
                <option value="5A">5A 晨曦圣咏 (C5)</option>
                <option value="5B">5B 圣垒盾击 (C5)</option>
                <option value="6A">6A 夜梭机关 (C6)</option>
                <option value="6B">6B 涅槃武道 (C6)</option>
                <option value="7A">7A 苍穹猎弓 (C7)</option>
                <option value="7B">7B 朔风回旋 (C7)</option>
                <option value="8A">8A 苍林雷暴 (C8)</option>
                <option value="8B">8B 血月狂爪 (C8)</option>
                <option value="8C">8C 万兽古契 (C8)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#A89A82]">建角后自动以 CAS Rev #1 落盘独立 v41 槽位</span>
              <button
                id="btnV41CreateFreshHero"
                type="button"
                className="min-h-[36px] px-3 py-1 ruin-btn-ember text-xs font-bold"
              >
                创建 V4.1 先驱并落盘
              </button>
            </div>
          </div>

          {/* PD-CHRONICLE-V41- 独立存档码导入导出与旧版本明确拒绝 */}
          <div className="p-2.5 rounded bg-[#181410] border border-[#3B3125] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-semibold text-[#EAD8B5]">PD-CHRONICLE-V41- 存档码导入与导出</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  id="btnV41ExportArchiveCode"
                  type="button"
                  className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200"
                >
                  导出 V4.1 存档码
                </button>
                <button
                  id="btnV41ImportArchiveCode"
                  type="button"
                  className="min-h-[34px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold"
                >
                  校验并导入 V4.1 码
                </button>
              </div>
            </div>
            <textarea
              id="txtV41ArchiveCode"
              rows={2}
              placeholder="仅接受 PD-CHRONICLE-V41- 存档码（粘贴旧版 4.0.0 / V4 / V2 存档将明确拒绝且零修改）"
              className="w-full p-2 rounded bg-[#0B0908] border border-[#403427] text-[11px] mono-num text-amber-100"
            ></textarea>
            <div
              id="v41ArchiveStatusBanner"
              role="status"
              aria-live="polite"
              className="text-[11px] mono-num text-[#CBB896] break-words"
            >
              状态就绪：仅识别 PD_CHRONICLE_V41 (4.1.0) 信封。
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function V41InventoryAndSatchelPanel() {
  return (
    <div
      id="v41InventoryWorkspacePanel"
      className="d2-card rounded-md bg-[#13100D] border border-amber-700/55 p-3 space-y-3 text-xs text-[#DECFAF] overflow-x-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
        <div className="space-y-0.5 min-w-0">
          <div className="gothic-title text-sm font-bold text-amber-200">
            V4.1 十角色槽 · 三佣兵槽 · 3×3 圣物匣 · 材料抽屉
          </div>
          <div id="v41WalletSummaryLine" className="text-[11px] mono-num text-[#CBB896] break-words">
            金币 300 · 粉尘 0 · 碎块 0 · 余烬 0 · 符文 0 · 宝石 0 · 宝珠 0
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button id="btnV41InvClaimStarter" type="button" className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-emerald-200">
            起始配给
          </button>
          <button id="btnV41InvRollDrop" type="button" className="min-h-[36px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold">
            远征掉落拾取
          </button>
          <button id="btnV41SwapRings" type="button" className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200">
            左右戒互换
          </button>
          <button id="btnV41ClearNightmare" type="button" className="min-h-[36px] px-2 py-1 ruin-btn text-[11px] text-sky-200">
            首通噩梦(匣6)
          </button>
          <button id="btnV41ClearHell" type="button" className="min-h-[36px] px-2 py-1 ruin-btn text-[11px] text-indigo-200">
            首通地狱(匣9)
          </button>
        </div>
      </div>

      {/* 铁匠底材直购与城镇工坊补给（供入门符语/打孔/升阶操作） */}
      <div className="flex flex-wrap items-center gap-2 p-2 rounded bg-[#181410] border border-[#3B3125]">
        <select
          id="selV41VendorBase"
          aria-label="选择购买 V4.1 正式灰白底材"
          className="min-h-[36px] flex-1 min-w-[160px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        >
          <option value="v41_base_15_throw_axe_norm:2">2孔 回锋飞斧 (135G · W入门符语底材)</option>
          <option value="v41_base_01_broadsword_norm:2">2孔 誓约阔剑 (120G · W近战符语底材)</option>
          <option value="v41_base_16_wand_norm:2">2孔 秘术法杖 (130G · S法系符语底材)</option>
          <option value="v41_base_19_shield_light_norm:2">2孔 晨曦轻盾 (140G · B盾击符语底材)</option>
          <option value="v41_base_22_boot_light_norm:2">2孔 疾风轻靴 (115G · K踢击符语底材)</option>
          <option value="v41_base_25_spirit_crown_norm:2">2孔 荒野兽骨冠 (135G · C兽爪符语底材)</option>
        </select>
        <button id="btnV41BuyVendorBase" type="button" className="min-h-[36px] px-3 py-1 ruin-btn text-[11px] text-amber-200">
          购买灰白底材
        </button>
      </div>

      {/* 失活槽位修复指引 */}
      <div id="v41DisabledRemediationBox" className="p-2 rounded bg-[#1A1512] border border-[#463626] text-[11px] mono-num text-emerald-300 break-words">
        ✓ 十角色槽与三佣兵槽无失活装备，允许出征。
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* 十角色穿戴槽 */}
        <div className="lg:col-span-6 space-y-1.5">
          <div className="text-[11px] font-semibold text-[#EAD8B5]">角色十穿戴槽（最小不动点激活状态）</div>
          <div id="v41Hero10SlotsGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mono-num text-[11px]"></div>
        </div>

        {/* 三佣兵槽 + 3x3 圣物匣 */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-[#EAD8B5]">契约佣兵独立三槽</span>
              <span id="v41MercStatsSummary" className="text-[11px] mono-num text-teal-300">DPS 0 · 护甲 0</span>
            </div>
            <div id="v41Merc3SlotsGrid" className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 mono-num text-[11px]"></div>
          </div>

          <div id="v41RelicSatchelBox" className="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-[#EAD8B5]">3×3 圣物匣（按进度解锁 3 / 6 / 9）</span>
              <span id="v41RelicSatchelSummary" className="text-[11px] mono-num text-amber-200">已用 0 / 3 (上限 9)</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                id="selV41RelicCatalog"
                aria-label="选择佩挂圣物或破免契石"
                className="min-h-[34px] flex-1 min-w-[140px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-[11px] text-amber-100"
              ></select>
              <button id="btnV41EquipRelic" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200">
                佩挂圣物
              </button>
            </div>
            <div id="v41EquippedRelicsList" className="space-y-1 text-[11px] mono-num"></div>
          </div>
        </div>
      </div>

      {/* 行囊背包列表（穿戴主角 / 穿戴佣兵 / 送入工坊） */}
      <div className="space-y-1.5 border-t border-[#332B21] pt-2">
        <div className="text-[11px] font-semibold text-[#EAD8B5]">V4.1 行囊背包列表（点击穿戴或送往工坊）</div>
        <div id="v41BagItemsList" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] mono-num"></div>
      </div>
    </div>
  );
}

export function V41WorkshopTenCraftPanel() {
  return (
    <div
      id="v41WorkshopConsolePanel"
      className="d2-card rounded-md bg-[#13100D] border border-amber-700/55 p-3 mb-3 space-y-2.5 text-xs text-[#DECFAF] overflow-x-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
        <span className="gothic-title text-sm font-bold text-amber-200">
          V4.1 赫拉迪姆十工艺状态机（W01～W10 · 只读预演对比 · CAS 原子落盘）
        </span>
        <span id="v41WsWalletQuickBadge" className="text-[11px] mono-num text-[#CBB896]">
          金币 300 · 粉尘 0 · 碎块 0 · 余烬 0
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <select
          id="selV41WsTargetItem"
          aria-label="工坊目标装备"
          className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        ></select>
        <select
          id="selV41WsCraftId"
          aria-label="选择十工艺 W01 至 W10"
          className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        >
          <option value="W01">W01 有限潜能定向添/升词缀</option>
          <option value="W02">W02 神圣数值区间重随</option>
          <option value="W03">W03 赫拉迪姆手工橙装铸造</option>
          <option value="W04">W04 确定性装备打孔 (2孔)</option>
          <option value="W05_GEM">W05 镶嵌孔内宝石</option>
          <option value="W05_RUNE">W05 镶嵌符文 / 激活符语</option>
          <option value="W05_JEWEL">W05 镶嵌孔内宝珠</option>
          <option value="W06">W06 清孔退宝石 / 符语洗白(耗R08毁符文)</option>
          <option value="W07_GEM">W07 宝石 3→1 确定性合成</option>
          <option value="W07_RUNE">W07 符文确定性升阶合成</option>
          <option value="W08">W08 底材阶梯晋升 (普→扩→精)</option>
          <option value="W09">W09 世界之石瓦尔腐化封死</option>
          <option value="W10">W10 装备拆解回收 (支持0金币毁嵌拆解)</option>
        </select>
        <select
          id="selV41WsAffixOrGemParam"
          aria-label="工艺词缀或宝石参数"
          className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        ></select>
        <select
          id="selV41WsRuneOrJewelParam"
          aria-label="工艺符文或宝珠参数"
          className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        ></select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input id="chkV41WsConfirmDisableRisk" type="checkbox" className="accent-amber-500" />
            <span>确认承担穿戴失活风险 (confirmDisableRisk)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input id="chkV41WsConfirmDestroySocketed" type="checkbox" className="accent-red-500" />
            <span>确认连同孔内物销毁拆解 (confirmDestroySocketed)</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button id="btnV41WsPreviewQuote" type="button" className="min-h-[36px] px-3 py-1 ruin-btn text-xs text-sky-200">
            只读报价与前后对比
          </button>
          <button id="btnV41WsCommitCraft" type="button" className="min-h-[36px] px-3.5 py-1 ruin-btn-ember text-xs font-bold">
            执行工艺并提交 CAS
          </button>
        </div>
      </div>

      <div id="v41WsPreviewDiffBox" className="p-2 rounded bg-[#181410] border border-[#3B3125] text-[11px] mono-num text-[#CBB896] break-words">
        点击「只读报价与前后对比」可零消耗预演报价、失活风险码与前后战力变化。
      </div>
      <div id="v41WsCommitResultBanner" role="status" className="text-[11px] mono-num text-amber-200 break-words"></div>
    </div>
  );
}

export function V41CharacterBreakdownCard() {
  return (
    <div id="v41CharacterBreakdownBox" className="p-2.5 bg-[#17130F] border border-[#463827] space-y-1.5 text-[11px] mono-num">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-amber-200">V4.1 属性来源明细与三件套激活遥测</span>
        <span id="v41ExpeditionGateBadge" className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200">
          城镇可保存: 是 · 出征允许: 是
        </span>
      </div>
      <div id="v41ActiveSetBonusesLine" className="text-indigo-200 break-words">
        当前激活三件套：无
      </div>
      <div id="v41SourceBreakdownList" className="max-h-28 overflow-y-auto text-[#B8AA93] break-words">
        暂无穿戴来源条目
      </div>
    </div>
  );
}

export function V41GrailLedgerPanel() {
  return (
    <div
      id="v41GrailLedgerPanel"
      className="d2-card rounded-md bg-[#13100D] border border-amber-700/55 p-3 space-y-2.5 text-xs text-[#DECFAF] overflow-x-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
        <span className="gothic-title text-sm font-bold text-amber-200">
          V4.1 域隔离圣杯图鉴（72 机制暗金 + 54 三件套部件 + 18 特绿 = 144 正式藏品）
        </span>
        <span id="v41GrailSummaryBadge" className="px-2.5 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-amber-100 mono-num">
          normal 域 · 0 / 144 (0%) · 天然 ★T0: 0
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="selV41GrailRarityFilter"
          aria-label="筛选 V4.1 圣杯分卷"
          className="min-h-[34px] px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
        >
          <option value="all">全部 144 件终局藏品</option>
          <option value="unique">72 件机制暗金</option>
          <option value="set">54 件紧凑三件套部件 (18套)</option>
          <option value="monster_infrequent">18 件章节精英特绿 (MI)</option>
        </select>
        <button id="btnV41GrailToCodex" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200">
          前往圣典双向反查 →
        </button>
      </div>
      <div id="v41GrailCatalogGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] mono-num"></div>
    </div>
  );
}

export function V41CodexBidirectionalPanel() {
  return (
    <div
      id="v41CodexSearchPanel"
      className="d2-card rounded-md bg-[#13100D] border border-amber-700/55 p-3 mb-3 space-y-2.5 text-xs text-[#DECFAF] overflow-x-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
        <span className="gothic-title text-sm font-bold text-amber-200">
          V4.1 赫拉迪姆圣典双向检索（按专精 / 动作基础 W·S·B·K·C / 类别 / 关键词）
        </span>
        <span id="v41CodexResultCount" className="text-[11px] mono-num text-amber-200">匹配 0 条</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <select id="selV41CodexSection" aria-label="圣典分类" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="all">全部分类</option>
          <option value="unique">72 机制暗金</option>
          <option value="set">18 套三件套 (54件)</option>
          <option value="monster_infrequent">18 特绿 (MI)</option>
          <option value="runeword">36 符文之语</option>
          <option value="base">90 三阶底材</option>
          <option value="affix">64 隔离词缀族</option>
          <option value="gem">24 五维宝石</option>
          <option value="facet">18 独特刻面珠</option>
          <option value="relic">14 圣物与破免契石</option>
          <option value="rune">24 符文</option>
        </select>
        <select id="selV41CodexMastery" aria-label="专精过滤" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="">全部 18 主专精</option>
          <option value="1A">1A</option><option value="1B">1B</option>
          <option value="2A">2A</option><option value="2B">2B</option>
          <option value="3A">3A</option><option value="3B">3B</option>
          <option value="4A">4A</option><option value="4B">4B</option><option value="4C">4C</option>
          <option value="5A">5A</option><option value="5B">5B</option>
          <option value="6A">6A</option><option value="6B">6B</option>
          <option value="7A">7A</option><option value="7B">7B</option>
          <option value="8A">8A</option><option value="8B">8B</option><option value="8C">8C</option>
        </select>
        <select id="selV41CodexActionBase" aria-label="动作基础过滤" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="all">全部动作基础</option>
          <option value="W">W 武器载体</option>
          <option value="S">S 施法载体</option>
          <option value="B">B 盾击载体</option>
          <option value="K">K 踢击载体</option>
          <option value="C">C 兽爪身体专项</option>
          <option value="armor">通用防具/首饰</option>
        </select>
        <div className="flex items-center gap-1.5">
          <input
            id="inpV41CodexKeyword"
            type="text"
            placeholder="输入名称/符文/首领…"
            aria-label="V4.1 圣典关键词"
            className="min-h-[36px] flex-1 min-w-0 px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          />
          <button id="btnV41CodexSearch" type="button" className="min-h-[36px] px-2.5 py-1 ruin-btn-ember text-xs font-semibold shrink-0">
            检索
          </button>
        </div>
      </div>
      <div id="v41CodexResultsGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] mono-num"></div>
    </div>
  );
}
