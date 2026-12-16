import { h } from '../jsx-runtime';

/**
 * PerpetualDusk V4.1 (M4) · Player-Friendly Responsive TSX Panels
 * - Archive & Fresh-Start Modal (`#v41CampfireAndArchivePanel`, hidden modal dialog, never pinned above pages)
 * - Collapsible Secondary Extension Drawers for V4.1 Relic Satchel / Ten-Craft Console / 144-Item Grail Ledger
 * - Localized Horadric Codex Equipment & Affix Search (full Chinese mastery & carrier names, zero internal code jargon)
 */

export function V41CampfireArchiveBar() {
  return (
    <section
      id="v41CampfireAndArchivePanel"
      role="dialog"
      aria-modal="true"
      aria-label="V4.1 独立营地建角与存档导入导出"
      className="hidden fixed inset-0 z-[58] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
    >
      <div className="d2-card w-full max-w-4xl rounded-md bg-[#110E0C]/98 border border-amber-700/70 p-4 space-y-3 text-xs text-[#DECFAF] overflow-x-hidden shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="gothic-title text-sm font-bold text-amber-200">
              V4.1 先驱建角与独立存档导入导出
            </span>
            <span
              id="v41ActiveHeroBadge"
              className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-amber-100 mono-num text-[11px]"
            >
              暮火新先驱 · 普通模式 · 血誓狂战·赤潮双刃 Lv.1
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="btnV41ReloadFromIdb"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-sky-200"
            >
              读取本地存档
            </button>
            <button
              id="btnV41CloseCampfireToTown"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold"
            >
              进入庇护所城镇
            </button>
            <button
              id="btnV41CloseArchiveOverlay"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-[#D8CEB6]"
            >
              关闭
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* 新建 V4.1 角色 */}
          <div className="p-3 rounded bg-[#181410] border border-[#3B3125] space-y-2.5">
            <div className="text-[11px] font-semibold text-[#EAD8B5]">创建新先驱角色</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <input
                id="inpV41HeroName"
                type="text"
                defaultValue="暮火新先驱"
                aria-label="新角色名称"
                className="min-h-[36px] w-full px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              />
              <select
                id="selV41Domain"
                aria-label="模式选择"
                className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              >
                <option value="normal">普通模式</option>
                <option value="expert">专家模式（永久死亡）</option>
              </select>
              <select
                id="selV41MasteryId"
                aria-label="职业与流派专精"
                className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
              >
                <option value="1A">元素使 · 雷暴导流</option>
                <option value="1B">元素使 · 霜烬调相</option>
                <option value="2A">死灵术士 · 亡灵统御</option>
                <option value="2B">死灵术士 · 腐骨凋零</option>
                <option value="3A">星界秘术 · 曜变星热</option>
                <option value="3B">星界秘术 · 星轨阵列</option>
                <option value="4A">血誓狂战 · 赤潮双刃</option>
                <option value="4B">血誓狂战 · 烬誓苦修</option>
                <option value="4C">血誓狂战 · 碎岳重锤</option>
                <option value="5A">圣堂骑士 · 晨曦圣咏</option>
                <option value="5B">圣堂骑士 · 圣垒盾击</option>
                <option value="6A">暗影刺客 · 夜梭机关</option>
                <option value="6B">暗影刺客 · 涅槃武道</option>
                <option value="7A">朔风游侠 · 苍穹猎弓</option>
                <option value="7B">朔风游侠 · 朔风回旋</option>
                <option value="8A">荒野德鲁伊 · 苍林雷暴</option>
                <option value="8B">荒野德鲁伊 · 血月狂爪</option>
                <option value="8C">荒野德鲁伊 · 万兽古契</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#A89A82]">创建后自动保存至本地独立存档库并直接开始征战</span>
              <button
                id="btnV41CreateFreshHero"
                type="button"
                className="min-h-[36px] px-3 py-1 ruin-btn-ember text-xs font-bold"
              >
                创建角色并开始冒险
              </button>
            </div>
          </div>

          {/* 存档码导入导出 */}
          <div className="p-3 rounded bg-[#181410] border border-[#3B3125] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-semibold text-[#EAD8B5]">V4.1 存档码备份与恢复</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  id="btnV41ExportArchiveCode"
                  type="button"
                  className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200"
                >
                  导出备份码
                </button>
                <button
                  id="btnV41ImportArchiveCode"
                  type="button"
                  className="min-h-[34px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold"
                >
                  导入并恢复
                </button>
              </div>
            </div>
            <textarea
              id="txtV41ArchiveCode"
              rows={2}
              placeholder="在此粘贴 PD-CHRONICLE-V41- 开头的存档备份码"
              className="w-full p-2 rounded bg-[#0B0908] border border-[#403427] text-[11px] mono-num text-amber-100"
            ></textarea>
            <div
              id="v41ArchiveStatusBanner"
              role="status"
              aria-live="polite"
              className="text-[11px] mono-num text-[#CBB896] break-words"
            >
              存档库就绪（普通模式与专家模式独立保存）。
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function V41InventoryAndSatchelPanel() {
  return (
    <details className="d2-card rounded-md bg-[#110E0B] border border-[#3A2F23] text-xs text-[#DECFAF] overflow-x-hidden">
      <summary className="cursor-pointer select-none px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[#D8C6A5] hover:text-amber-200">
        <span className="gothic-title text-xs font-bold">
          ✦ 赫拉迪姆 3×3 破免圣物匣与铁匠底材铺（点击展开）
        </span>
        <span id="v41WalletSummaryLine" className="text-[11px] mono-num text-[#B5A489]">
          金币 300 · 奥术粉尘 0 · 铁匠碎块 0 · 世界石余烬 0
        </span>
      </summary>
      <div id="v41InventoryWorkspacePanel" className="border-t border-[#2E251B] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div id="v41DisabledRemediationBox" className="px-2.5 py-1.5 rounded bg-[#151D15] border border-emerald-700/50 text-[11px] mono-num text-emerald-300 break-words">
            ✓ 全身穿戴与随从装备均满足属性需求，可正常出征。
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button id="btnV41InvClaimStarter" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-emerald-200">
              领取新手开荒装
            </button>
            <button id="btnV41InvRollDrop" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200">
              开启赫拉迪姆补给箱
            </button>
            <button id="btnV41SwapRings" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px]">
              左右戒指互换
            </button>
            <button id="btnV41ClearNightmare" type="button" className="hidden" aria-hidden="true">噩梦扩容</button>
            <button id="btnV41ClearHell" type="button" className="hidden" aria-hidden="true">地狱扩容</button>
          </div>
        </div>

        {/* 铁匠底材直购 */}
        <div className="flex flex-wrap items-center gap-2 p-2 rounded bg-[#181410] border border-[#3B3125]">
          <select
            id="selV41VendorBase"
            aria-label="铁匠铺空白符语底材"
            className="min-h-[36px] flex-1 min-w-[160px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          >
            <option value="v41_base_15_throw_axe_norm:2">2孔 回锋飞斧 (135金币 · 投掷/兵刃符语底材)</option>
            <option value="v41_base_01_broadsword_norm:2">2孔 誓约阔剑 (120金币 · 近战兵刃符语底材)</option>
            <option value="v41_base_16_wand_norm:2">2孔 秘术法杖 (130金币 · 法系施放符语底材)</option>
            <option value="v41_base_19_shield_light_norm:2">2孔 晨曦轻盾 (140金币 · 圣盾符语底材)</option>
            <option value="v41_base_22_boot_light_norm:2">2孔 疾风轻靴 (115金币 · 武道踢击符语底材)</option>
            <option value="v41_base_25_spirit_crown_norm:2">2孔 荒野兽骨冠 (135金币 · 德鲁伊兽爪底材)</option>
          </select>
          <button id="btnV41BuyVendorBase" type="button" className="min-h-[36px] px-3 py-1 ruin-btn-ember text-[11px] font-semibold">
            购买符语底材
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 space-y-1.5">
            <div className="text-[11px] font-semibold text-[#EAD8B5]">独立契石穿戴栏（十部位）</div>
            <div id="v41Hero10SlotsGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mono-num text-[11px]"></div>
          </div>

          <div className="lg:col-span-6 space-y-2.5">
            <div className="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[#EAD8B5]">契约随从装备栏</span>
                <span id="v41MercStatsSummary" className="text-[11px] mono-num text-teal-300">DPS 0 · 护甲 0</span>
              </div>
              <div id="v41Merc3SlotsGrid" className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 mono-num text-[11px]"></div>
            </div>

            <div id="v41RelicSatchelBox" className="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[#EAD8B5]">3×3 圣物与破免契石匣</span>
                <span id="v41RelicSatchelSummary" className="text-[11px] mono-num text-amber-200">已占格 0 / 3 (满阶上限 9)</span>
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

        <div className="space-y-1.5 border-t border-[#332B21] pt-2">
          <div className="text-[11px] font-semibold text-[#EAD8B5]">扩展底材与装备列表</div>
          <div id="v41BagItemsList" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] mono-num"></div>
        </div>
      </div>
    </details>
  );
}

export function V41WorkshopTenCraftPanel() {
  return (
    <details className="d2-card rounded-md bg-[#110E0B] border border-[#3A2F23] mt-3 text-xs text-[#DECFAF] overflow-x-hidden">
      <summary className="cursor-pointer select-none px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[#D8C6A5] hover:text-amber-200">
        <span className="gothic-title text-xs font-bold">
          ⚒ 赫拉迪姆潜能锻造与瓦尔腐化台（十工艺扩展 · 点击展开）
        </span>
        <span id="v41WsWalletQuickBadge" className="text-[11px] mono-num text-[#B5A489]">
          金币 300 · 奥术粉尘 0 · 铁匠碎块 0 · 世界石余烬 0
        </span>
      </summary>
      <div id="v41WorkshopConsolePanel" className="border-t border-[#2E251B] p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            id="selV41WsTargetItem"
            aria-label="工坊目标装备"
            className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          ></select>
          <select
            id="selV41WsCraftId"
            aria-label="选择锻造工艺"
            className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          >
            <option value="W01">定向附加 / 升阶词缀</option>
            <option value="W02">神圣词缀数值重随</option>
            <option value="W03">赫拉迪姆手工橙装铸造</option>
            <option value="W04">铁匠定向打孔 (2孔)</option>
            <option value="W05_GEM">镶嵌宝石</option>
            <option value="W05_RUNE">镶嵌符文 / 激活符文之语</option>
            <option value="W05_JEWEL">镶嵌刻面宝珠</option>
            <option value="W06">海尔清孔退还宝石 / 洗白符语</option>
            <option value="W07_GEM">三颗同阶宝石合成升阶</option>
            <option value="W07_RUNE">符文确定性合成升阶</option>
            <option value="W08">装备底材阶梯晋升 (普通→扩展→精华)</option>
            <option value="W09">世界之石瓦尔腐化</option>
            <option value="W10">装备拆解回收材料</option>
          </select>
          <select
            id="selV41WsAffixOrGemParam"
            aria-label="选择宝石或词缀"
            className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          ></select>
          <select
            id="selV41WsRuneOrJewelParam"
            aria-label="选择符文或宝珠"
            className="min-h-[36px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          ></select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input id="chkV41WsConfirmDisableRisk" type="checkbox" className="accent-amber-500" />
              <span>允许升阶后超出当前角色属性需求</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input id="chkV41WsConfirmDestroySocketed" type="checkbox" className="accent-red-500" />
              <span>确认连同孔内镶嵌物一并拆解</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button id="btnV41WsPreviewQuote" type="button" className="min-h-[36px] px-3 py-1 ruin-btn text-xs text-sky-200">
              预览消耗与属性变化
            </button>
            <button id="btnV41WsCommitCraft" type="button" className="min-h-[36px] px-3.5 py-1 ruin-btn-ember text-xs font-bold">
              执行锻造
            </button>
          </div>
        </div>

        <div id="v41WsPreviewDiffBox" className="p-2 rounded bg-[#181410] border border-[#3B3125] text-[11px] mono-num text-[#CBB896] break-words">
          选择装备与工艺后，可先点击「预览消耗与属性变化」查看战力对比。
        </div>
        <div id="v41WsCommitResultBanner" role="status" className="text-[11px] mono-num text-amber-200 break-words"></div>
      </div>
    </details>
  );
}

export function V41CharacterBreakdownCard() {
  return (
    <div id="v41CharacterBreakdownBox" className="p-2.5 bg-[#17130F] border border-[#463827] space-y-1.5 text-[11px] mono-num">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-amber-200">装备词条来源与职业三件套激活状态</span>
        <span id="v41ExpeditionGateBadge" className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200">
          城镇可保存: 是 · 出征状态: 就绪
        </span>
      </div>
      <div id="v41ActiveSetBonusesLine" className="text-indigo-200 break-words">
        当前激活职业三件套：无
      </div>
      <div id="v41SourceBreakdownList" className="max-h-28 overflow-y-auto text-[#B8AA93] break-words">
        暂无额外装备词条增益
      </div>
    </div>
  );
}

export function V41GrailLedgerPanel() {
  return (
    <details className="d2-card rounded-md bg-[#110E0B] border border-[#3A2F23] text-xs text-[#DECFAF] overflow-x-hidden">
      <summary className="cursor-pointer select-none px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[#D8C6A5] hover:text-amber-200">
        <span className="gothic-title text-xs font-bold">
          ◈ 赛季新篇 144 件终局暗金 / 职业三件套 / 首领特绿分卷（点击展开）
        </span>
        <span id="v41GrailSummaryBadge" className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-amber-100 mono-num text-[11px]">
          普通模式 · 已点亮 0 / 144 (0%)
        </span>
      </summary>
      <div id="v41GrailLedgerPanel" className="border-t border-[#2E251B] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            id="selV41GrailRarityFilter"
            aria-label="筛选圣杯藏品类别"
            className="min-h-[34px] px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          >
            <option value="all">全部 144 件终局藏品</option>
            <option value="unique">72 件暗金传奇装备</option>
            <option value="set">54 件职业三件套部件 (共 18 套)</option>
            <option value="monster_infrequent">18 件章节首领特绿装备</option>
          </select>
          <button id="btnV41GrailToCodex" type="button" className="min-h-[34px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200">
            前往圣典查阅掉落出处 →
          </button>
        </div>
        <div id="v41GrailCatalogGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] mono-num"></div>
      </div>
    </details>
  );
}

export function V41CodexBidirectionalPanel() {
  return (
    <div
      id="v41CodexSearchPanel"
      className="d2-card rounded-md bg-[#13100D] border border-[#4A3B28] p-3.5 space-y-2.5 text-xs text-[#DECFAF] overflow-x-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2">
        <span className="gothic-title text-sm font-bold text-amber-200">
          📖 装备、符文之语与流派专精速查图鉴
        </span>
        <span id="v41CodexResultCount" className="text-[11px] mono-num text-amber-200">共匹配 0 条图鉴</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <select id="selV41CodexSection" aria-label="图鉴分类" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="all">全部分类</option>
          <option value="unique">暗金传奇装备 (72件)</option>
          <option value="set">职业三件套 (18套 / 54件)</option>
          <option value="monster_infrequent">章节首领特绿 (18件)</option>
          <option value="runeword">符文之语配方 (36条)</option>
          <option value="base">三阶装备底材 (90种)</option>
          <option value="affix">装备词缀词条 (64族)</option>
          <option value="gem">镶嵌宝石 (24阶)</option>
          <option value="facet">彩虹刻面宝珠 (18颗)</option>
          <option value="relic">圣物与破免契石 (14种)</option>
          <option value="rune">赫拉迪姆符文 (24枚)</option>
        </select>
        <select id="selV41CodexMastery" aria-label="职业与流派过滤" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="">全部八大职业 / 18 流派</option>
          <option value="1A">元素使 · 雷暴导流</option>
          <option value="1B">元素使 · 霜烬调相</option>
          <option value="2A">死灵术士 · 亡灵统御</option>
          <option value="2B">死灵术士 · 腐骨凋零</option>
          <option value="3A">星界秘术 · 曜变星热</option>
          <option value="3B">星界秘术 · 星轨阵列</option>
          <option value="4A">血誓狂战 · 赤潮双刃</option>
          <option value="4B">血誓狂战 · 烬誓苦修</option>
          <option value="4C">血誓狂战 · 碎岳重锤</option>
          <option value="5A">圣堂骑士 · 晨曦圣咏</option>
          <option value="5B">圣堂骑士 · 圣垒盾击</option>
          <option value="6A">暗影刺客 · 夜梭机关</option>
          <option value="6B">暗影刺客 · 涅槃武道</option>
          <option value="7A">朔风游侠 · 苍穹猎弓</option>
          <option value="7B">朔风游侠 · 朔风回旋</option>
          <option value="8A">荒野德鲁伊 · 苍林雷暴</option>
          <option value="8B">荒野德鲁伊 · 血月狂爪</option>
          <option value="8C">荒野德鲁伊 · 万兽古契</option>
        </select>
        <select id="selV41CodexActionBase" aria-label="装备载体类型" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="all">全部装备与载体类型</option>
          <option value="W">兵刃战技武器</option>
          <option value="S">法术施放法器</option>
          <option value="B">圣盾猛击盾牌</option>
          <option value="K">武道踢击战靴</option>
          <option value="C">变形兽爪与灵冠</option>
          <option value="armor">通用防具与首饰</option>
        </select>
        <div className="flex items-center gap-1.5">
          <input
            id="inpV41CodexKeyword"
            type="text"
            placeholder="输入装备、符文或首领名…"
            aria-label="圣典关键词搜索"
            className="min-h-[36px] flex-1 min-w-0 px-2.5 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
          />
          <button id="btnV41CodexSearch" type="button" className="min-h-[36px] px-3 py-1 ruin-btn-ember text-xs font-semibold shrink-0">
            查询
          </button>
        </div>
      </div>
      <div id="v41CodexResultsGrid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] mono-num"></div>
    </div>
  );
}
