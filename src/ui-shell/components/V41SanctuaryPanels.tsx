import { h } from '../jsx-runtime';

/**
 * PerpetualDusk V4.1 · Player-Friendly Responsive TSX Panels (Post-P0 Single-Source Cutover)
 * - Archive & Fresh-Start Modal (`#v41CampfireAndArchivePanel`, hidden modal dialog)
 * - Character Stat Breakdown & 3-Piece Set Card (`#v41CharacterBreakdownBox`, inside Character Details)
 * - Localized Horadric Codex Equipment & Affix Search (`#v41CodexSearchPanel`, full Chinese labels)
 * Note: All transitional bottom `<details>` drawers (`V41InventoryAndSatchelPanel`, `V41WorkshopTenCraftPanel`,
 * `V41GrailLedgerPanel`) have been permanently retired after P0 single-source main-view cutover.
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
                <option value="1A">元素法师 · 1A 雷霆秘术</option>
                <option value="1B">元素法师 · 1B 冰火塑能</option>
                <option value="2A">死灵法师 · 2A 亡灵统御</option>
                <option value="2B">死灵法师 · 2B 瘟疫遗骸</option>
                <option value="3A">星界术士 · 3A 星轨运转</option>
                <option value="3B">星界术士 · 3B 引力坍缩</option>
                <option value="4A">血誓战士 · 4A 双刃狂舞</option>
                <option value="4B">血誓战士 · 4B 沸血狂战</option>
                <option value="4C">血誓战士 · 4C 破军巨武</option>
                <option value="5A">圣辉骑士 · 5A 神圣祝锤</option>
                <option value="5B">圣辉骑士 · 5B 圣盾裁决</option>
                <option value="6A">暮影刺客 · 6A 机关诡术</option>
                <option value="6B">暮影刺客 · 6B 凤凰武学</option>
                <option value="7A">逐风游侠 · 7A 穿云箭术</option>
                <option value="7B">逐风游侠 · 7B 裂变投掷</option>
                <option value="8A">荒野德鲁伊 · 8A 自然灾变</option>
                <option value="8B">荒野德鲁伊 · 8B 野性变形</option>
                <option value="8C">荒野德鲁伊 · 8C 野兽统御</option>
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

export function V41CharacterBreakdownCard() {
  return (
    <div id="v41CharacterBreakdownBox" className="p-2.5 bg-[#17130F] border border-[#463827] space-y-1.5 text-[11px] mono-num">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-amber-200">装备词条来源与职业三件套激活状态</span>
        <span id="v41CharExpeditionGateBadge" className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200">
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
          <option value="1A">元素法师 · 1A 雷霆秘术</option>
          <option value="1B">元素法师 · 1B 冰火塑能</option>
          <option value="2A">死灵法师 · 2A 亡灵统御</option>
          <option value="2B">死灵法师 · 2B 瘟疫遗骸</option>
          <option value="3A">星界术士 · 3A 星轨运转</option>
          <option value="3B">星界术士 · 3B 引力坍缩</option>
          <option value="4A">血誓战士 · 4A 双刃狂舞</option>
          <option value="4B">血誓战士 · 4B 沸血狂战</option>
          <option value="4C">血誓战士 · 4C 破军巨武</option>
          <option value="5A">圣辉骑士 · 5A 神圣祝锤</option>
          <option value="5B">圣辉骑士 · 5B 圣盾裁决</option>
          <option value="6A">暮影刺客 · 6A 机关诡术</option>
          <option value="6B">暮影刺客 · 6B 凤凰武学</option>
          <option value="7A">逐风游侠 · 7A 穿云箭术</option>
          <option value="7B">逐风游侠 · 7B 裂变投掷</option>
          <option value="8A">荒野德鲁伊 · 8A 自然灾变</option>
          <option value="8B">荒野德鲁伊 · 8B 野性变形</option>
          <option value="8C">荒野德鲁伊 · 8C 野兽统御</option>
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
