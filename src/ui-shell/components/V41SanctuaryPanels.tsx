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
      aria-label="存档管理 · 本地备份、恢复与清理"
      className="hidden fixed inset-0 z-[58] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
    >
      <div className="d2-card w-full max-w-3xl rounded-md bg-[#110E0C]/98 border border-amber-700/70 p-4 space-y-3 text-xs text-[#DECFAF] overflow-x-hidden shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="gothic-title text-sm font-bold text-amber-200">
              存档管理 · 备份导出、导入恢复与删档重置
            </span>
            <span
              id="v41ActiveHeroBadge"
              className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-amber-100 mono-num text-[11px]"
            >
              当前未加载先驱
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" data-v47-toggle-lowfx="1" className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-amber-200" title="切换低特效/减动态模式（关闭震屏、频闪与拖尾，不改变任何战斗结算）">切换低特效</button>
            <button
              id="btnV41ReloadFromIdb"
              type="button"
              className="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-sky-200"
            >
              读取本地存档
            </button>
            <button
              id="btnV41CloseArchiveOverlay"
              type="button"
              className="min-h-[36px] px-3 py-1 ruin-btn text-[11px] text-[#D8CEB6]"
            >
              关闭
            </button>
          </div>
        </div>

        <div id="v41ArchiveBoundaryBannerV47"></div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="p-3 rounded bg-[#181410] border border-[#3B3125] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-semibold text-[#EAD8B5]">存档码备份与导入恢复</span>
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
              rows={3}
              placeholder="在此粘贴 PD-CHRONICLE-V41- 开头的存档备份码"
              className="w-full p-2 rounded bg-[#0B0908] border border-[#403427] text-[11px] mono-num text-amber-100"
            ></textarea>
            <div
              id="v41ArchiveStatusBanner"
              role="status"
              aria-live="polite"
              className="text-[11px] mono-num text-[#CBB896] break-words"
            >
              存档库就绪（普通模式与专家模式物理隔离保存）。
            </div>
          </div>

          <div className="p-3 rounded bg-[#181210] border border-[#522D28] space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-rose-200">删除存档与清空本地数据（两步确认防误触）</div>
              <p className="text-[11px] text-[#B8A692] leading-relaxed">
                若只需删除单个角色，请在篝火「选择先驱」名册中点击对应角色的删除按钮；下方操作用于清空整域公共仓库或彻底重置全部本地存档。
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                id="btnV41DeleteCurrentDomainSave"
                type="button"
                className="w-full min-h-[36px] px-3 py-1.5 rounded bg-[#241513] hover:bg-[#321B18] border border-rose-700/70 text-rose-200 text-xs font-semibold transition"
              >
                清空当前模式存档（含该模式角色与公共仓库）
              </button>
              <button
                id="btnV41WipeAllLocalSaves"
                type="button"
                className="w-full min-h-[36px] px-3 py-1.5 rounded bg-[#2C1212] hover:bg-[#3D1717] border border-red-500/80 text-red-100 text-xs font-bold transition"
              >
                🗑 彻底删除全部本地存档（重置至初见篝火）
              </button>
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
          <option value="unique">暗金传奇装备 (103件)</option>
          <option value="set">职业三件套 (21套 / 63件)</option>
          <option value="monster_infrequent">章节首领特绿 (21件)</option>
          <option value="runeword">符文之语配方 (42条)</option>
          <option value="base">三阶装备底材 (99种)</option>
          <option value="affix">装备词缀词条 (109族)</option>
          <option value="gem">镶嵌宝石 (24阶)</option>
          <option value="facet">彩虹刻面宝珠 (21颗)</option>
          <option value="relic">圣物与破免契石 (28种)</option>
          <option value="rune">赫拉迪姆符文 (24枚)</option>
        </select>
        <select id="selV41CodexMastery" aria-label="职业与流派过滤" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="">全部八大职业 / 21 流派</option>
          <option value="1A">元素法师 · 雷霆秘术</option>
          <option value="1B">元素法师 · 冰火塑能</option>
          <option value="2A">死灵法师 · 亡灵统御</option>
          <option value="2B">死灵法师 · 瘟疫遗骸</option>
          <option value="2C">死灵法师 · 厄咒巫仪</option>
          <option value="3A">星界术士 · 星轨运转</option>
          <option value="3B">星界术士 · 引力坍缩</option>
          <option value="4A">血誓战士 · 双刃狂舞</option>
          <option value="4B">血誓战士 · 沸血狂战</option>
          <option value="4C">血誓战士 · 破军巨武</option>
          <option value="5A">圣辉骑士 · 神圣祝锤</option>
          <option value="5B">圣辉骑士 · 圣盾裁决</option>
          <option value="5C">圣辉骑士 · 圣歌光环</option>
          <option value="6A">暮影刺客 · 机关诡术</option>
          <option value="6B">暮影刺客 · 凤凰武学</option>
          <option value="6C">暮影刺客 · 暗影诡道</option>
          <option value="7A">逐风游侠 · 穿云箭术</option>
          <option value="7B">逐风游侠 · 裂变投掷</option>
          <option value="8A">荒野德鲁伊 · 自然灾变</option>
          <option value="8B">荒野德鲁伊 · 野性变形</option>
          <option value="8C">荒野德鲁伊 · 野兽统御</option>
        </select>
        <select id="selV41CodexActionBase" aria-label="装备类型" className="min-h-[36px] px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="all">全部装备类型</option>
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
