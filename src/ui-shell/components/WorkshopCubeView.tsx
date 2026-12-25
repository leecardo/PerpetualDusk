import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface WorkshopCubeViewProps {
  snapshot?: SimSnapshot;
}

export function WorkshopCubeView(_props: WorkshopCubeViewProps) {
  return (
    <Fragment>
      {/* ==================== TAB 3: 赫拉迪姆祭坛（V4.1 单源 W01..W10 十工艺主工作台） ==================== */}
      <section id="view-workshop" className="hidden pd-ws-section">
        <div
          id="workshopReturnContextBanner"
          className="hidden pd-ws-return-banner"
          role="region"
          aria-label="行囊返回上下文"
        ></div>

        <div id="workshopShellGrid" className="pd-ws-shell">
          <nav id="workshopSubNav" className="pd-ws-nav" aria-label="赫拉迪姆祭坛工艺导航">
            <div id="workshopCatBar" className="pd-ws-cat-bar" role="tablist" aria-label="工坊分类">
              <button id="wsCatBtn_forge" type="button" data-ws-cat="forge" role="tab" aria-selected="true" className="pd-ws-cat-btn">
                锻造
              </button>
              <button id="wsCatBtn_ritual" type="button" data-ws-cat="ritual" role="tab" aria-selected="false" className="pd-ws-cat-btn">
                秘仪
              </button>
              <button id="wsCatBtn_trade" type="button" data-ws-cat="trade" role="tab" aria-selected="false" className="pd-ws-cat-btn">
                拆解与底材
              </button>
              <button id="wsCatBtn_endgame" type="button" data-ws-cat="endgame" role="tab" aria-selected="false" className="pd-ws-cat-btn">
                终局
              </button>
            </div>

            <div id="wsNavGroup_forge" data-ws-group="forge" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">潜能与符语锻造</div>
              <div className="pd-ws-group-btns">
                <button id="wsNavBtn_runeword" type="button" data-ws="runeword" aria-current="page" className="ws-btn pd-ws-tab-btn" title="镶嵌符文、宝石与宝珠，激活 42 条符文之语或清孔退还">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">符语与镶嵌</span>
                </button>
                <button id="wsNavBtn_cube_socket" type="button" data-ws="cube_socket" className="ws-btn pd-ws-tab-btn" title="铁匠定向打孔与普通→扩展→精华底材晋升">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">打孔与底材升阶</span>
                </button>
                <button id="wsNavBtn_fp" type="button" data-ws="fp" className="ws-btn pd-ws-tab-btn" title="消耗锻造潜能定向附加/升阶词缀或重随词缀数值">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">潜能定向洗练</span>
                </button>
                <button id="wsNavBtn_caster_craft" type="button" data-ws="caster_craft" className="ws-btn pd-ws-tab-btn" title="使用完美宝石与符文铸造赫拉迪姆手工橙装">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">手工橙装铸造</span>
                </button>
                <button id="wsNavBtn_relic_creation" type="button" data-ws="relic_creation" className="ws-btn pd-ws-tab-btn" title="三同阶宝石 3 合 1 升阶与符文向上合成">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">宝石符文合成</span>
                </button>
              </div>
            </div>

            <div id="wsNavGroup_ritual" data-ws-group="ritual" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">世界石秘仪</div>
              <div className="pd-ws-group-btns">
                <button id="wsNavBtn_corrupt" type="button" data-ws="corrupt" className="ws-btn pd-ws-tab-btn" title="消耗世界石余烬执行不可逆瓦尔腐化洗礼">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">世界石瓦尔腐化</span>
                </button>
              </div>
            </div>

            <div id="wsNavGroup_trade" data-ws-group="trade" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">回收与铁匠铺</div>
              <div className="pd-ws-group-btns">
                <button id="wsNavBtn_gamble" type="button" data-ws="gamble" className="ws-btn pd-ws-tab-btn" title="装备拆解回收金币粉尘与灰白底材铁匠直购">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">拆解与底材铺</span>
                </button>
              </div>
            </div>

            <div id="wsNavGroup_endgame" data-ws-group="endgame" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">终局圣坛</div>
              <div className="pd-ws-group-btns">
                <button id="wsNavBtn_pandemonium" type="button" data-ws="pandemonium" className="ws-btn pd-ws-tab-btn" title="秘境门票、恢复、首通自选与离线待领">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">秘境与终局奖励</span>
                </button>
                <button id="wsNavBtn_atlas_embed" type="button" data-ws="atlas_embed" className="ws-btn pd-ws-tab-btn" title="庇护所异界星盘生态定制与洗点">
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">异界星盘</span>
                  <span id="wsNavAtlasPtsPill" className="hidden pd-ws-nav-pill mono-num">0</span>
                </button>
              </div>
            </div>
          </nav>

          <div id="workshopMainStage" className="pd-ws-stage">
            {/* 主工艺工作台：单一导航驱动十工艺内核 */}
            <div id="workshopContentArea" className="pd-ws-content-area space-y-3">
              <div id="v42EndgameWorkbench" className="hidden space-y-3" aria-label="秘境与终局奖励"></div>
              <div id="v41WorkshopCraftBench" className="d2-card rounded-xl p-3.5 space-y-3 border border-[#463827]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332B21] pb-2.5">
                  <div>
                    <h2 id="v41WsActiveCraftTitle" className="gothic-title text-sm sm:text-base font-bold text-amber-200">
                      符文镶嵌与符文之语激活
                    </h2>
                    <p id="v41WsActiveCraftRule" className="text-xs text-[#b5a388] mt-0.5">
                      将符文按序填入灰白有孔底材，填满匹配序列即刻激活符文之语
                    </p>
                  </div>
                  <span id="v41WsWalletQuickBadge" className="px-2.5 py-1 rounded bg-[#15110d] border border-[#3c3022] text-[11px] mono-num text-amber-100">
                    金币 300 · 奥术粉尘 0 · 铁匠碎块 0 · 世界石余烬 0
                  </span>
                </div>

                {/* V4.4 Wave 1 UI-02: 战败宝石补抗整备引导横幅 */}
                <div id="v44AltarDefeatGemBanner" className="hidden p-2.5 rounded-lg bg-[#1D1510] border border-sky-500/75 text-xs space-y-2"></div>

                {/* V4.4 Wave 1 UI-07: 符文之语配方连续制作模式横幅 */}
                <div id="v44AltarRunewordModeBanner" className="hidden p-2.5 rounded-lg bg-[#18130E] border border-amber-500/80 text-xs space-y-2"></div>

                {/* 页内子模式分段条（单一事实源：同工艺分组下按需显示 2~4 个按钮，取代重复的 13 项大下拉框） */}
                <div id="v41WsSubModeBar" className="pd-ws-seg-bar hidden" role="tablist" aria-label="当前工艺子模式"></div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                  {/* 左栏：当前目标装备完整属性检视卡 */}
                  <div id="v41WsSelectedItemCard" className="lg:col-span-5 p-3 rounded-lg bg-[#0f0c09] border border-[#3a2f22] min-h-[172px]"></div>

                  {/* 右栏：工艺参数、情境安全确认框、只读预演对比与原子提交 */}
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div id="wsParamWrapTargetItem" className="space-y-1">
                        <label htmlFor="selV41WsTargetItem" className="text-[11px] text-[#cbb894] font-semibold">目标装备（在身 / 随从 / 背包 / 共享仓库）</label>
                        <select
                          id="selV41WsTargetItem"
                          aria-label="祭坛目标装备"
                          className="min-h-[38px] w-full px-2.5 py-1.5 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
                        ></select>
                      </div>
                      {/* 隐藏状态同步器：由左侧导航与页内子模式条单一驱动，不与左侧导航冲突 */}
                      <div className="hidden" aria-hidden="true">
                        <select id="selV41WsCraftId" aria-label="当前锻造工艺">
                          <option value="W05_RUNE">镶嵌符文 / 激活符文之语</option>
                          <option value="W05_GEM">镶嵌属性宝石</option>
                          <option value="W04">铁匠定向开启镶孔</option>
                          <option value="W06">无损退还宝石宝珠 / 洗白符语底材</option>
                          <option value="W07_GEM">三同阶宝石 3 合 1 升阶</option>
                          <option value="W07_RUNE">符文向上合成</option>
                          <option value="W10">拆解装备回收金币与粉尘</option>
                          <option value="W01">定向附加 / 升阶词缀</option>
                          <option value="W02">重随装备词缀数值区间</option>
                          <option value="W11_DEFENSE">咒印直铸 · 防御池</option>
                          <option value="W11_MASTERY">咒印直铸 · 专精池</option>
                          <option value="W11">咒印直铸</option>
                          <option value="W03">完美宝石手工橙装铸造</option>
                          <option value="W05_JEWEL">镶嵌亮金或刻面宝珠</option>
                          <option value="W08">底材阶梯晋升</option>
                          <option value="W09">世界之石瓦尔腐化洗礼</option>
                        </select>
                      </div>
                      <div id="wsParamWrapAffixOrGem" className="space-y-1">
                        <label id="lblV41WsAffixOrGemParam" htmlFor="selV41WsAffixOrGemParam" className="text-[11px] text-[#cbb894] font-semibold">选择词缀或六色宝石</label>
                        <select
                          id="selV41WsAffixOrGemParam"
                          aria-label="选择宝石或词缀"
                          className="min-h-[38px] w-full px-2.5 py-1.5 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
                        ></select>
                      </div>
                      <div id="wsParamWrapRuneOrJewel" className="space-y-1">
                        <label id="lblV41WsRuneOrJewelParam" htmlFor="selV41WsRuneOrJewelParam" className="text-[11px] text-[#cbb894] font-semibold">选择符文或宝珠</label>
                        <select
                          id="selV41WsRuneOrJewelParam"
                          aria-label="选择符文或宝珠"
                          className="min-h-[38px] w-full px-2.5 py-1.5 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100"
                        ></select>
                      </div>
                    </div>

                    <div
                      id="wsCrimsonRiskConfirmPanel"
                      className="hidden p-2.5 rounded-lg bg-rose-950/55 border border-rose-500/80 space-y-1.5 text-xs text-rose-100"
                    >
                      <div id="txtV44WsCrimsonWorstCase" className="font-semibold text-rose-200">
                        绯红不可逆高危警示：此工艺执行后不可撤销，请先核对最坏结果。
                      </div>
                      <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-rose-100 pd-touch-target">
                        <input id="chkV44WsConfirmIrreversibleRisk" type="checkbox" className="accent-rose-500" />
                        <span>我已核对最坏结果，确认执行此不可逆高危工艺</span>
                      </label>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#16120e] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#d8c7a8]">
                        <label id="wsRiskWrapDisable" className="hidden inline-flex items-center gap-1.5 cursor-pointer pd-touch-target">
                          <input id="chkV41WsConfirmDisableRisk" type="checkbox" className="accent-amber-500" />
                          <span>允许升阶后暂时超出当前角色属性需求</span>
                        </label>
                        <label id="wsRiskWrapDestroySocketed" className="hidden inline-flex items-center gap-1.5 cursor-pointer pd-touch-target">
                          <input id="chkV41WsConfirmDestroySocketed" type="checkbox" className="accent-red-500" />
                          <span>确认连同孔内镶嵌物一并拆解</span>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 ml-auto">
                        <button id="btnV41WsPreviewQuote" type="button" className="min-h-[38px] px-3 py-1.5 ruin-btn text-xs text-sky-200 font-semibold">
                          预览报价与战力变化
                        </button>
                        <button id="btnV41WsCommitCraft" type="button" className="min-h-[38px] px-4 py-1.5 ruin-btn-ember text-xs font-bold">
                          ⚒ 执行祭坛锻造
                        </button>
                      </div>
                    </div>

                    <div id="v41WsPreviewDiffBox" className="p-2.5 rounded-lg bg-[#14110d] border border-[#3B3125] text-xs mono-num text-[#d8c6a4] break-words">
                      选择目标装备与材料后，点击「预览报价与战力变化」可零消耗核对耗材与面板属性增减。
                    </div>
                    <div id="v41WsCommitResultBanner" role="status" className="text-xs mono-num text-amber-200 font-semibold break-words"></div>
                  </div>
                </div>

              </div>
              {/* 情境辅助工作台：符语、底材与已持有圣物佩挂 */}
              <div id="v41WsDynamicSubBench" className="pt-2 border-t border-[#2f261c]"></div>
            </div>

            {/* 异界星盘子页 */}
            <div id="view-gambit" className="hidden pd-ws-atlas-pane">
              <div className="pd-ws-page-header">
                <div>
                  <h2 className="gothic-title pd-ws-page-title">异界星盘</h2>
                  <p className="pd-ws-helper-text">击败精英与守关首领获取星盘点，按需定制恐怖地带怪等、符文掉率、世界石裂隙与群落密度。</p>
                </div>
                <div className="pd-ws-header-res mono-num">
                  <span className="pd-ws-res-chip">
                    可用星盘点：<strong id="atlasPointsBadge" className="text-[#E6CF9E]">0</strong>
                  </span>
                  <span className="pd-ws-res-chip">
                    已投点数：<strong id="atlasSpentPointsBadge" className="text-[#B69AD9]">0</strong>
                  </span>
                </div>
              </div>
              <div id="atlasNodesList" className="space-y-4"></div>
              <div className="pd-ws-secondary-panel pd-ws-atlas-reset-bar">
                <div className="space-y-0.5">
                  <div className="pd-ws-item-title">星盘生态洗点重置</div>
                  <div id="atlasResetImpactText" className="pd-ws-helper-text">
                    免费重置：全额退还已投入的星盘点（零金币/材料消耗），并立即刷新当前恐怖地带远征生态。
                  </div>
                </div>
                <button id="btnResetAtlas" type="button" className="pd-ws-btn pd-ws-btn-secondary shrink-0">
                  重置全部星盘点
                </button>
              </div>
            </div>

            <div id="workshopLiveStatusRegion" role="status" aria-live="polite" className="sr-only"></div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
