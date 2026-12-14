import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface WorkshopCubeViewProps {
  snapshot?: SimSnapshot;
}

export function WorkshopCubeView(_props: WorkshopCubeViewProps) {
  return (
    <Fragment>
      {/* ==================== TAB 3: 赫拉迪姆祭坛（v102 四分类十子页工坊重构） ==================== */}
      <section id="view-workshop" className="hidden pd-ws-section">
        {/* §4.2 行囊联动返回条（位于导航外，切换工坊页后仍可原路返回；无有效上下文时完全隐藏不占位） */}
        <div
          id="workshopReturnContextBanner"
          className="hidden pd-ws-return-banner"
          role="region"
          aria-label="行囊返回上下文"
        ></div>

        <div id="workshopShellGrid" className="pd-ws-shell">
          {/* 单一响应式导航树：宽屏左栏分组（组标题非按钮不响应点击）；<1024px 顶部分类栏 + 当前分类子页（单页分类自动隐藏重复子页行） */}
          <nav id="workshopSubNav" className="pd-ws-nav" aria-label="赫拉迪姆祭坛工艺导航">
            {/* <1024px 顶部分类切换栏（桌面 >=1024px 自动隐藏；活动分类完全由 Game.workshopTab 唯一推导） */}
            <div id="workshopCatBar" className="pd-ws-cat-bar" role="tablist" aria-label="工坊分类">
              <button
                id="wsCatBtn_forge"
                type="button"
                data-ws-cat="forge"
                role="tab"
                aria-selected="true"
                className="pd-ws-cat-btn"
              >
                锻造
              </button>
              <button
                id="wsCatBtn_ritual"
                type="button"
                data-ws-cat="ritual"
                role="tab"
                aria-selected="false"
                className="pd-ws-cat-btn"
              >
                秘仪
              </button>
              <button
                id="wsCatBtn_trade"
                type="button"
                data-ws-cat="trade"
                role="tab"
                aria-selected="false"
                className="pd-ws-cat-btn"
              >
                交易
              </button>
              <button
                id="wsCatBtn_endgame"
                type="button"
                data-ws-cat="endgame"
                role="tab"
                aria-selected="false"
                className="pd-ws-cat-btn"
              >
                终局
              </button>
            </div>

            {/* 分类 1：锻造（5 页） */}
            <div id="wsNavGroup_forge" data-ws-group="forge" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">锻造</div>
              <div className="pd-ws-group-btns">
                <button
                  id="wsNavBtn_runeword"
                  type="button"
                  data-ws="runeword"
                  aria-current="page"
                  className="ws-btn pd-ws-tab-btn"
                  title="符文镶嵌、宝珠镶嵌、配方核对与 15# 海尔洗孔"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">符文镶嵌</span>
                </button>
                <button
                  id="wsNavBtn_cube_socket"
                  type="button"
                  data-ws="cube_socket"
                  className="ws-btn pd-ws-tab-btn"
                  title="装备打孔（方块 1d6 对照拉苏克任务）与普通→扩展→精华底材升阶"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">打孔升阶</span>
                </button>
                <button
                  id="wsNavBtn_fp"
                  type="button"
                  data-ws="fp"
                  className="ws-btn pd-ws-tab-btn"
                  title="锻造潜能 (FP) 锁前缀、锁后缀与神圣数值重随"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">潜能洗练</span>
                </button>
                <button
                  id="wsNavBtn_caster_craft"
                  type="button"
                  data-ws="caster_craft"
                  data-ws-tier="mid"
                  className="ws-btn pd-ws-tab-btn"
                  title="施法/鲜血/圣护三系手工橙装制作与同套绿装定向转化"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">手工铸造</span>
                </button>
                <button
                  id="wsNavBtn_relic_creation"
                  type="button"
                  data-ws="relic_creation"
                  className="ws-btn pd-ws-tab-btn"
                  title="护符灌注、1×3 大板洗练、宝珠雕琢与基石凝练"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">圣物造物</span>
                </button>
              </div>
            </div>

            {/* 分类 2：秘仪（2 页） */}
            <div id="wsNavGroup_ritual" data-ws-group="ritual" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">秘仪</div>
              <div className="pd-ws-group-btns">
                <button
                  id="wsNavBtn_lp"
                  type="button"
                  data-ws="lp"
                  data-ws-tier="late"
                  className="ws-btn pd-ws-tab-btn"
                  title="LP 暗金宿主吞噬同部位亮金或手工橙装祭品合成传奇紫装"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">传奇熔合</span>
                </button>
                <button
                  id="wsNavBtn_corrupt"
                  type="button"
                  data-ws="corrupt"
                  data-ws-tier="late"
                  className="ws-btn pd-ws-tab-btn"
                  title="世界之石碎片四分支不可逆腐化博弈"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">世界腐化</span>
                </button>
              </div>
            </div>

            {/* 分类 3：交易（1 页） */}
            <div id="wsNavGroup_trade" data-ws-group="trade" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">交易</div>
              <div className="pd-ws-group-btns">
                <button
                  id="wsNavBtn_gamble"
                  type="button"
                  data-ws="gamble"
                  className="ws-btn pd-ws-tab-btn"
                  title="基德金币盲赌神秘装备与卓格南传送聚气长杖直购"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">基德黑市</span>
                </button>
              </div>
            </div>

            {/* 分类 4：终局（2 页） */}
            <div id="wsNavGroup_endgame" data-ws-group="endgame" className="pd-ws-group">
              <div className="pd-ws-group-heading" aria-hidden="true">终局</div>
              <div className="pd-ws-group-btns">
                <button
                  id="wsNavBtn_pandemonium"
                  type="button"
                  data-ws="pandemonium"
                  data-ws-tier="late"
                  className="ws-btn pd-ws-tab-btn"
                  title="红门讨伐、地表裂隙魔君、绝望巅峰圣殿、秘密奶牛关与四魔王精华"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">终局秘境</span>
                </button>
                <button
                  id="wsNavBtn_atlas_embed"
                  type="button"
                  data-ws="atlas_embed"
                  data-ws-tier="mid"
                  className="ws-btn pd-ws-tab-btn"
                  title="快捷键 Alt+4：庇护所异界星盘生态定制与洗点"
                >
                  <span className="pd-ws-tab-marker" aria-hidden="true">◆</span>
                  <span className="pd-ws-tab-label">异界星盘</span>
                  <span id="wsNavAtlasPtsPill" className="hidden pd-ws-nav-pill mono-num">0</span>
                </button>
              </div>
            </div>
          </nav>

          {/* 右侧主工艺工作区：#workshopContentArea 与 #view-gambit 严格互斥 */}
          <div id="workshopMainStage" className="pd-ws-stage">
            <div id="workshopContentArea" className="pd-ws-content-area"></div>

            {/* §5.10 异界星盘（保留 #view-gambit / #atlasPointsBadge / #btnResetAtlas / #atlasNodesList，取消重复外层 d2-card 框） */}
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
                <button
                  id="btnResetAtlas"
                  type="button"
                  className="pd-ws-btn pd-ws-btn-secondary shrink-0"
                >
                  重置全部星盘点
                </button>
              </div>
            </div>

            {/* 非打断式无障碍结算状态播报区 */}
            <div id="workshopLiveStatusRegion" role="status" aria-live="polite" className="sr-only"></div>
          </div>
        </div>

        {/* 候选装备 / 祭品 / 大板选择抽屉（窄屏、中屏窄操作区及秘仪「更换」按钮共用） */}
        <div
          id="workshopPickerModal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workshopPickerModalTitle"
          className="hidden fixed inset-0 z-[84] bg-black/80 backdrop-blur-[2px] flex items-end lg:items-center justify-center lg:p-4"
        >
          <div className="pd-ws-dialog-card w-full max-w-xl rounded-t-2xl lg:rounded-xl max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#3A3023] bg-[#151310]">
              <h3 id="workshopPickerModalTitle" className="gothic-title pd-ws-section-title">选择目标装备</h3>
              <button
                id="btnCloseWorkshopPicker"
                type="button"
                className="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
              >
                取消关闭
              </button>
            </div>
            <div
              id="workshopPickerModalBody"
              className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-4 overflow-y-auto space-y-2 flex-1"
            ></div>
          </div>
        </div>

        {/* §4.1 不可逆工艺二次复核确认框（海尔洗孔 / LP 吞噬祭品 / 世界石腐化 / 套装部件转化；默认焦点置于取消） */}
        <div
          id="workshopConfirmModal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workshopConfirmModalTitle"
          className="hidden fixed inset-0 z-[87] bg-black/84 backdrop-blur-sm flex items-end lg:items-center justify-center lg:p-4"
        >
          <div className="pd-ws-dialog-card w-full max-w-lg rounded-t-2xl lg:rounded-xl max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#3A3023] bg-[#151310]">
              <h3 id="workshopConfirmModalTitle" className="gothic-title pd-ws-section-title">确认执行不可逆工艺</h3>
              <button
                id="btnCloseWorkshopConfirmX"
                type="button"
                className="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
                aria-label="取消并关闭确认框"
              >
                ✕
              </button>
            </div>
            <div
              id="workshopConfirmModalBody"
              className="p-4 overflow-y-auto space-y-3 flex-1"
            ></div>
            <div className="px-4 py-3 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] lg:pb-3 border-t border-[#3A3023] bg-[#151310] flex flex-wrap items-center justify-end gap-2.5">
              <button
                id="btnCancelWorkshopConfirm"
                type="button"
                className="pd-ws-btn pd-ws-btn-secondary"
              >
                取消（不消耗）
              </button>
              <button
                id="btnCommitWorkshopConfirm"
                type="button"
                className="pd-ws-btn pd-ws-btn-danger"
              >
                确认执行
              </button>
            </div>
          </div>
        </div>
      </section>
    </Fragment>
  );
}
