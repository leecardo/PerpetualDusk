import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface SystemModalsAndBannersProps {
  snapshot?: SimSnapshot;
}

export function SystemModalsAndBanners(_props: SystemModalsAndBannersProps) {
  return (
    <Fragment>
{/* 浮动消息提示框（替代 alert） */}
<div id="toastContainer" className="fixed bottom-16 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"></div>

{/* v73：全局暗黑2悬浮装备/圣杯图鉴/护身符/宝珠/符文详情浮窗（PC 鼠标悬停专用，pointer-events-none 视口自适应防遮挡） */}
<div id="horadricHoverTooltip" aria-hidden="true" className="hidden fixed z-[95] pointer-events-none d2-tooltip-box d2-hover-tooltip p-3 text-center text-xs"></div>

{/* v81：移动端触屏专属底部详情抽屉（替代无悬停态的鼠标 Tooltip，PC 端不触发，零键鼠干扰） */}
<div id="mobileTouchTooltipModal" className="hidden fixed inset-0 z-[96] bg-black/75 backdrop-blur-[2px] flex items-end justify-center">
  <div id="mobileTouchTooltipCard" className="w-full max-w-lg d2-tooltip-box border-t-2 border-[#8c7046] rounded-t-2xl p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-h-[80dvh] overflow-y-auto text-xs shadow-2xl">
    <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-800 sticky top-0 bg-[#0d0c0a]/95 z-10">
      <span className="gothic-title text-xs font-bold text-amber-200">📜 圣物与词缀详单</span>
      <button id="btnCloseMobileTouchTooltip" type="button" className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs">✕ 收起</button>
    </div>
    <div id="mobileTouchTooltipBody" className="space-y-1.5 text-left"></div>
  </div>
</div>

{/* v101：行囊拾取与整理规则弹层（收纳原常驻自动分解、凯恩自动辨识、入库自动整理开关；PC 居中 / 窄屏底部弹层） */}
<div id="invRulesSheetModal" role="dialog" aria-modal="true" aria-labelledby="invRulesModalTitle" className="hidden fixed inset-0 z-[82] bg-black/80 backdrop-blur-[2px] flex items-end lg:items-center justify-center lg:p-4">
  <div className="d2-card w-full max-w-lg rounded-t-2xl lg:rounded-xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-4 border border-[#7c6139] max-h-[85dvh] overflow-y-auto space-y-3 text-xs shadow-2xl">
    <div className="flex items-center justify-between border-b border-stone-800 pb-2 sticky top-0 bg-[#120f0c]/95 z-10">
      <h3 id="invRulesModalTitle" className="gothic-title text-sm font-bold text-amber-200">⚙ 拾取过滤与自动整理规则</h3>
      <button id="btnCloseInvRulesModal" type="button" className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 pd-touch-target">✕ 关闭</button>
    </div>

    <div className="space-y-2">
      <div className="text-[11px] font-semibold text-amber-200/90">掉落现场自动分解（不影响已有背包/仓库手动筛选）</div>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-stone-800 cursor-pointer">
        <input id="chkFilterWhite" type="checkbox" defaultChecked={true} className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-stone-200">自动分解普通无孔/1孔及非符语灰白底材</div>
          <div className="text-[11px] text-stone-400">V4.1 全部 36 条符文之语均为 2~4 孔，1 孔白材无锻造价值（自动保护 ≥2 孔合法符语底材、暗金、套装、特绿与橙装）</div>
        </div>
      </label>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-stone-800 cursor-pointer">
        <input id="chkFilterMagic" type="checkbox" className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-sky-200">自动分解普通魔法蓝装（化为奥术粉尘）</div>
          <div className="text-[11px] text-stone-400">自动保护：4 孔蓝色盾牌等高价值特例底材</div>
        </div>
      </label>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-stone-800 cursor-pointer">
        <input id="chkFilterRare" type="checkbox" className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-yellow-200">自动分解低词缀过渡亮金黄装（化为铁匠碎块）</div>
          <div className="text-[11px] text-stone-400">阈值：普通/噩梦少于 4 词缀、地狱少于 5 词缀时自动分解；自动保留带 +全技能 的极品黄装</div>
        </div>
      </label>
    </div>

    <div className="space-y-2 border-t border-stone-800 pt-2.5">
      <div className="text-[11px] font-semibold text-amber-200/90">辨识与入库自动化</div>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-emerald-800/60 cursor-pointer">
        <input id="chkAutoStashValuableBases" type="checkbox" defaultChecked={true} className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-emerald-200">有价值符语底材自动入库</div>
          <div className="text-[11px] text-stone-400">掉落 ≥2 孔合法符语灰白底材时直接存入同域共享仓库，不占用 48 格随身背包</div>
        </div>
      </label>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-stone-800 cursor-pointer">
        <input id="chkAutoIdentify" type="checkbox" defaultChecked={true} className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-[#e5d4b7]">迪卡·凯恩自动免费辨识</div>
          <div className="text-[11px] text-stone-400">新掉落与回营装备自动辨识；若容器内仍有存量未鉴定物品，工具栏仍会按需提供手动全部鉴定</div>
        </div>
      </label>
      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#14110e] border border-stone-800 cursor-pointer">
        <input id="chkAutoSortOnDeposit" type="checkbox" defaultChecked={true} className="mt-0.5 rounded bg-stone-900 border-stone-600" />
        <div>
          <div className="font-semibold text-[#e5d4b7]">入库时自动按当前规则整理仓库</div>
          <div className="text-[11px] text-stone-400">回城撤离或点击「全部入库」时，自动按所选整理模式排序共享仓库</div>
        </div>
      </label>
    </div>
  </div>
</div>

{/* v101：寻猎高级复合筛选弹层（使用对象 / 状态 / 底材特性 / 总孔数并集 / 核心词缀交集与仅显vs高亮） */}
<div id="invHuntSheetModal" role="dialog" aria-modal="true" aria-labelledby="invHuntModalTitle" className="hidden fixed inset-0 z-[82] bg-black/80 backdrop-blur-[2px] flex items-end lg:items-center justify-center lg:p-4">
  <div className="d2-card w-full max-w-xl rounded-t-2xl lg:rounded-xl border border-[#8c6d3f] max-h-[86dvh] flex flex-col text-xs shadow-2xl overflow-hidden">
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-800 bg-[#120f0c]">
      <h3 id="invHuntModalTitle" className="gothic-title text-sm font-bold text-amber-200">🎯 寻猎高级条件（当前容器独立保存）</h3>
      <button id="btnCloseInvHuntModal" type="button" className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 pd-touch-target">✕ 关闭</button>
    </div>
    <div id="invHuntModalBody" className="p-4 overflow-y-auto space-y-3 flex-1"></div>
    <div className="px-4 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))] lg:pb-2.5 border-t border-stone-800 bg-[#120f0c] flex items-center justify-between gap-2">
      <span id="invHuntLiveMatchReadout" className="text-[11px] mono-num text-[#d8c7a8]">匹配 0 件</span>
      <div className="flex items-center gap-2">
        <button id="btnResetInvHuntOnly" type="button" className="ruin-btn px-3 py-1.5 text-xs pd-touch-target">重置寻猎</button>
        <button id="btnApplyCloseInvHunt" type="button" className="ruin-btn-ember px-3.5 py-1.5 text-xs font-bold pd-touch-target">查看结果</button>
      </div>
    </div>
  </div>
</div>

{/* v101：通用轻量上下文弹层（排序菜单 / 视图菜单 / 批量管理菜单 / 戒指双持穿戴选位 / 可制符语查看与确认） */}
<div id="invContextActionModal" role="dialog" aria-modal="true" aria-labelledby="invContextModalTitle" className="hidden fixed inset-0 z-[83] bg-black/75 backdrop-blur-[2px] flex items-end lg:items-center justify-center lg:p-4">
  <div className="d2-card w-full max-w-md rounded-t-2xl lg:rounded-xl border border-[#7c6139] max-h-[84dvh] flex flex-col text-xs shadow-2xl overflow-hidden">
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-800 bg-[#120f0c]">
      <h3 id="invContextModalTitle" className="gothic-title text-sm font-bold text-amber-200">操作菜单</h3>
      <button id="btnCloseInvContextModal" type="button" className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 pd-touch-target">✕ 关闭</button>
    </div>
    <div id="invContextModalBody" className="p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-3.5 overflow-y-auto space-y-2"></div>
  </div>
</div>

{/* v101 P0 发布门槛：批量管理只读预览与二次复核提交弹窗（严格隔离于整仓清空） */}
<div id="invBatchPreviewModal" role="dialog" aria-modal="true" aria-labelledby="invBatchPreviewTitle" className="hidden fixed inset-0 z-[85] bg-black/82 backdrop-blur-sm flex items-end lg:items-center justify-center lg:p-4">
  <div className="d2-card w-full max-w-lg rounded-t-2xl lg:rounded-xl border border-amber-600/75 max-h-[88dvh] flex flex-col text-xs shadow-2xl overflow-hidden">
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-800 bg-[#14100c]">
      <h3 id="invBatchPreviewTitle" className="gothic-title text-sm font-bold text-amber-200">批量操作预览与范围确认</h3>
      <button id="btnCloseInvBatchPreview" type="button" className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 pd-touch-target">✕ 取消</button>
    </div>
    <div id="invBatchPreviewBody" className="p-4 overflow-y-auto space-y-2.5 flex-1 mono-num"></div>
    <div className="px-4 py-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:pb-2.5 border-t border-stone-800 bg-[#14100c] flex items-center justify-end gap-2">
      <button id="btnCancelInvBatchPreview" type="button" className="ruin-btn px-3.5 py-1.5 text-xs pd-touch-target">取消（零改动）</button>
      <button id="btnConfirmInvBatchCommit" type="button" className="px-4 py-1.5 rounded text-xs font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 disabled:opacity-35 disabled:cursor-not-allowed transition pd-touch-target">
        确认执行
      </button>
    </div>
  </div>
</div>

{/* v53：T0 圣杯神物出货全屏边缘流光层 */}
<div id="t0RelicScreenEdgePulse" aria-hidden="true" className="hidden fixed inset-0 z-[55] pointer-events-none"></div>

{/* v53：T0 圣杯降临顶部悬浮碑刻铭牌 */}
<div id="t0RelicDropBanner" className="hidden fixed top-14 left-1/2 -translate-x-1/2 z-[56] max-w-md w-[92vw] sm:w-auto"></div>

{/* v53：赫拉迪姆符文之语共鸣 / 传奇吞噬 / 瓦尔觉醒铭刻仪式横幅 */}
<div id="horadricForgeCeremonyBanner" className="hidden fixed top-24 left-1/2 -translate-x-1/2 z-[57] max-w-lg w-[94vw] sm:w-auto"></div>

{/* v54 / v101 §6.1：独立深层入口 —— 一键清空当前共享域整仓二次确认弹窗（与搜索/多选严格隔离） */}
<div id="clearStashConfirmModal" role="dialog" aria-modal="true" className="hidden fixed inset-0 z-[86] bg-black/82 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-md w-full p-4 sm:p-5 border border-red-700/70 space-y-3.5 text-xs">
    <div className="flex items-center justify-between border-b border-[#2c241c] pb-2">
      <h3 className="gothic-title text-sm font-bold text-red-200">🗑 确认清空当前共享域整座仓库</h3>
      <button id="btnCloseClearStashModal" type="button" className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-400 hover:text-stone-200">✕</button>
    </div>
    <div id="clearStashSummaryBox" className="p-3 rounded-lg bg-[#14100d] border border-[#3a2a22] space-y-1.5 mono-num text-[#d8cab4]"></div>
    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-red-950/35 border border-red-800/50 text-red-200 cursor-pointer select-none">
      <input id="chkClearStashIncludeLocked" type="checkbox" className="rounded bg-stone-950 border-red-600" />
      <span>连同 <strong>🔒 已上锁装备</strong> 及 <strong>未上锁的符文之语 / 暗金 / 套装 / 手工橙装 / 已融合与已镶嵌珍品</strong> 也一并强制清空（默认全部保护，谨慎勾选）</span>
    </label>
    <div className="p-2 rounded bg-stone-950/90 border border-stone-800 text-[11px] text-stone-400 flex flex-wrap items-center justify-between gap-2">
      <span>提示：此处仅清理当前共享域整仓装备并折算材料（不受搜索与多选过滤限制）；如需抹除全部存档：</span>
      <button id="btnJumpToWipeAllFromClearStash" type="button" className="hidden px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-600/70 text-red-200 font-semibold" aria-hidden="true">☠ 清空全部存档 →</button>
    </div>
    <div className="flex items-center justify-end gap-2 pt-1">
      <button id="btnCancelClearStash" type="button" className="ruin-btn px-3 py-1.5 text-xs">取消保留</button>
      <button id="btnConfirmClearStash" type="button" className="px-3.5 py-1.5 rounded text-xs font-bold bg-red-900 hover:bg-red-800 border border-red-500 text-red-50 transition">确认清空整仓并折算</button>
    </div>
  </div>
</div>

{/* v56：彻底清空全部存档（出厂归零）双重确认弹窗 */}
<div id="wipeAllChronicleModal" className="hidden fixed inset-0 z-[88] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-lg w-full p-4 sm:p-5 border-2 border-red-600/80 shadow-[0_0_40px_rgba(185,28,28,0.35)] space-y-3.5 text-xs">
    <div className="flex items-center justify-between border-b border-red-950 pb-2">
      <h3 className="gothic-title text-sm sm:text-base font-bold text-red-200">☠ 彻底清空全部存档 · 重置庇护所编年史</h3>
      <button id="btnCloseWipeAllModal" type="button" className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-400 hover:text-stone-200">✕</button>
    </div>
    <p className="text-[#d6c5ae] leading-relaxed">
      此操作将<strong>彻底抹除</strong>当前浏览器 IndexedDB 双缓冲账本中的<strong>全部存档数据</strong>（区别于仅拆解装备的「一键清空仓库」），恢复至首次打开游戏的纯净零存档状态：
    </p>
    <div id="wipeAllSummaryBox" className="p-3 rounded-lg bg-[#140d0d] border border-red-900/60 space-y-1.5 mono-num text-[#e6d5c3]"></div>
    <label className="flex items-start gap-2 p-2.5 rounded-lg bg-red-950/45 border border-red-700/70 text-red-100 cursor-pointer select-none">
      <input id="chkConfirmWipeAllChronicle" type="checkbox" className="mt-0.5 rounded bg-stone-950 border-red-500" />
      <span>我已知晓此操作<strong>不可撤销</strong>（如需留档请先在「存档库」导出存档码），确认彻底抹除全部角色、装备、符文、宝珠、粉尘金币与圣杯进度</span>
    </label>
    <div className="flex items-center justify-end gap-2 pt-1">
      <button id="btnCancelWipeAllChronicle" type="button" className="ruin-btn px-3 py-1.5 text-xs">取消保留</button>
      <button id="btnConfirmWipeAllChronicle" type="button" disabled={true} className="px-3.5 py-1.5 rounded text-xs font-bold bg-red-800 hover:bg-red-700 border border-red-400 text-white disabled:opacity-35 disabled:cursor-not-allowed transition">☠ 确认彻底清空全部存档</button>
    </div>
  </div>
</div>

{/* v47：先驱角色碑刻重命名弹窗 */}
<div id="renameHeroModal" className="hidden fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-md w-full p-4 sm:p-5 border border-[#8c6d3f] space-y-3.5 text-xs">
    <div className="flex items-center justify-between border-b border-[#2c241c] pb-2">
      <h3 className="gothic-title text-sm font-bold text-[#ead9bc]">✎ 重铸先驱碑刻名号</h3>
      <button id="btnCloseRenameHeroX" type="button" className="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-400">✕</button>
    </div>
    <div id="renameHeroTargetMeta" className="text-[11px] text-[#b5a58d] mono-num"></div>
    <div className="space-y-1.5">
      <label htmlFor="inpRenameHeroValue" className="block text-[11px] text-[#a99c8a]">新名号（1~18 字符，支持按 Enter 立即保存）</label>
      <input id="inpRenameHeroValue" type="text" maxLength="18" placeholder="输入新的先驱名号..." className="w-full bg-[#090807] border border-[#4d3e2d] px-3 py-2 text-sm text-[#f3e3c6] focus:outline-none focus:border-[#c89d54]" />
    </div>
    <div id="renameQuickTagBar" className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] text-[#8e806e]">快捷铭文:</span>
      <button type="button" data-rename-tag="random_lore" className="ruin-btn px-2 py-0.5 text-[11px]">🎲 随机修会名</button>
      <button type="button" data-rename-tag="prefix_pioneer" className="ruin-btn px-2 py-0.5 text-[11px]">+[开荒]</button>
      <button type="button" data-rename-tag="prefix_mf" className="ruin-btn px-2 py-0.5 text-[11px]">+[速刷]</button>
      <button type="button" data-rename-tag="prefix_uber" className="ruin-btn px-2 py-0.5 text-[11px]">+[红门]</button>
      <button type="button" data-rename-tag="strip_tag" className="ruin-btn px-2 py-0.5 text-[11px]">去前缀</button>
    </div>
    <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#262019]">
      <button id="btnCancelRenameHero" type="button" className="ruin-btn px-3 py-1.5">取消</button>
      <button id="btnConfirmRenameHero" type="button" className="ruin-btn-ember px-3.5 py-1.5 font-bold">确认铭刻</button>
    </div>
  </div>
</div>

{/* 环节 08：多角色并行驻守派遣与蒙特卡洛离线挂机结算中心 */}
<div id="offlineModal" className="hidden fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-5 border border-indigo-500/60">
    <div className="flex items-center justify-between border-b border-stone-800 pb-3 mb-3">
      <div>
        <h2 className="gothic-title text-base font-bold text-amber-200">多角色并行驻守派遣 & 蒙特卡洛离线结算中心</h2>
        <p className="text-[11px] text-stone-400">软核与专家级收益严格按分区入账 · 专家级(HC)角色内置濒危自动回城零冤死熔断保护</p>
      </div>
      <button id="btnCloseOfflineModal" type="button" className="text-xs px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200">关闭</button>
    </div>
    <div id="offlineModalBody" className="space-y-3 text-xs text-stone-300"></div>
  </div>
</div>

{/* 新建角色存档弹窗 */}
<div id="newSlotModal" className="hidden fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-lg w-full p-5 border border-amber-600/60 space-y-3.5">
    <div className="flex items-center justify-between border-b border-stone-800 pb-2.5">
      <h2 className="gothic-title text-base font-bold text-amber-200">创建新先驱角色（V4 65/35 主副双专精）</h2>
      <button id="btnCloseNewSlotModal" type="button" className="text-xs px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300">关闭</button>
    </div>
    <div className="p-2.5 rounded bg-[#17130f] border border-amber-800/50 space-y-2 text-xs">
      <div className="text-[11px] font-semibold text-amber-200">按 18 专精路线一键建角开荒</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        <input id="inpV41HeroName" type="text" defaultValue="暮火新先驱" aria-label="新角色名称" className="min-h-[34px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100" />
        <select id="selV41Domain" aria-label="模式选择" className="min-h-[34px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="normal">普通模式</option>
          <option value="expert">专家模式（永久死亡）</option>
        </select>
        <select id="selV41MasteryId" aria-label="职业与流派专精" className="min-h-[34px] w-full px-2 py-1 rounded bg-[#0B0908] border border-[#403427] text-xs text-amber-100">
          <option value="1A">元素法师 · 雷霆秘术</option>
          <option value="1B">元素法师 · 冰火塑能</option>
          <option value="2A">死灵法师 · 亡灵统御</option>
          <option value="2B">死灵法师 · 瘟疫遗骸</option>
          <option value="3A">星界术士 · 星轨运转</option>
          <option value="3B">星界术士 · 引力坍缩</option>
          <option value="4A">血誓战士 · 双刃狂舞</option>
          <option value="4B">血誓战士 · 沸血狂战</option>
          <option value="4C">血誓战士 · 破军巨武</option>
          <option value="5A">圣辉骑士 · 神圣祝锤</option>
          <option value="5B">圣辉骑士 · 圣盾裁决</option>
          <option value="6A">暮影刺客 · 机关诡术</option>
          <option value="6B">暮影刺客 · 凤凰武学</option>
          <option value="7A">逐风游侠 · 穿云箭术</option>
          <option value="7B">逐风游侠 · 裂变投掷</option>
          <option value="8A">荒野德鲁伊 · 自然灾变</option>
          <option value="8B">荒野德鲁伊 · 野性变形</option>
          <option value="8C">荒野德鲁伊 · 野兽统御</option>
        </select>
      </div>
      <div className="flex items-center justify-end">
        <button id="btnV41CreateFreshHero" type="button" className="min-h-[34px] px-3 py-1 ruin-btn-ember text-xs font-bold">按所选路线立即创建并开始冒险</button>
      </div>
    </div>
    <div className="space-y-3 text-xs">
      <div>
        <label htmlFor="inpNewHeroName" className="block text-stone-300 mb-1">角色名号</label>
        <input id="inpNewHeroName" type="text" maxLength="18" value="卡兰图的守望者" className="w-full rounded bg-black/80 border border-stone-700 px-2.5 py-1.5 text-amber-100 focus:outline-none focus:border-amber-500" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="selPrimaryMastery" className="block text-amber-200 font-semibold mb-1">主专精 (65% · 单槽 Lv.20 + 破格特权)</label>
          <select id="selPrimaryMastery" className="w-full rounded bg-stone-900 border border-amber-700/60 px-2 py-1.5 text-amber-100">
            <option value="storm_sorcery">元素法师 (雷霆秘术 · 冰火塑能)</option>
            <option value="necrotic_artifice" selected={true}>死灵法师 (亡灵统御 · 瘟疫遗骸)</option>
            <option value="horadric_arcanist">星界术士 (星轨运转 · 引力坍缩)</option>
            <option value="zealot_penitent">血誓战士 (双刃狂舞 · 沸血狂战 · 破军巨武)</option>
            <option value="holy_crusader">圣辉骑士 (神圣祝锤 · 圣盾裁决)</option>
            <option value="shadow_assassin">暮影刺客 (机关诡术 · 凤凰武学)</option>
            <option value="valkyrie_ranger">逐风游侠 (穿云箭术 · 裂变投掷)</option>
            <option value="primal_druid">荒野德鲁伊 (自然灾变 · 野性变形 · 野兽统御)</option>
          </select>
        </div>
        <div>
          <label htmlFor="selSecondaryMastery" className="block text-stone-300 font-semibold mb-1">副专精 (35% · 总池 24 点封顶 · 含 A/B 倾向与 18 点二阶显化)</label>
          <select id="selSecondaryMastery" className="w-full rounded bg-stone-900 border border-stone-700 px-2 py-1.5 text-stone-200">
            <option value="storm_sorcery" selected={true}>元素法师 (副修：雷霆秘术 / 冰火塑能)</option>
            <option value="necrotic_artifice">死灵法师 (副修：亡灵统御 / 瘟疫遗骸)</option>
            <option value="horadric_arcanist">星界术士 (副修：星轨运转 / 引力坍缩)</option>
            <option value="zealot_penitent">血誓战士 (副修：双刃狂舞 / 沸血狂战 / 破军巨武)</option>
            <option value="holy_crusader">圣辉骑士 (副修：神圣祝锤 / 圣盾裁决)</option>
            <option value="shadow_assassin">暮影刺客 (副修：机关诡术 / 凤凰武学)</option>
            <option value="valkyrie_ranger">逐风游侠 (副修：穿云箭术 / 裂变投掷)</option>
            <option value="primal_druid">荒野德鲁伊 (副修：自然灾变 / 野性变形 / 野兽统御)</option>
          </select>
        </div>
      </div>
      <div id="keystonePreviewBox" className="p-2.5 rounded-lg bg-indigo-950/50 border border-indigo-600/50 text-indigo-200 space-y-1"></div>
      <div>
        <span className="block text-stone-300 mb-1">建号模式（V3 正式版仅开放 Lv.1 纯净先驱开荒，普通/专家双域严格物理隔离）</span>
        <div className="grid grid-cols-1 gap-2">
          <label className="flex items-center gap-2 p-2 rounded border border-[#5e4b32] bg-[#1a1612] cursor-pointer">
            <input type="radio" name="newSlotStartMode" value="pure_zero_legacy_lv1" defaultChecked={true} />
            <span><strong className="text-[#e3c678]">🔥 Lv.1 纯净零遗产开荒</strong><br /><span className="text-[10px] text-stone-400">普通域共享仓库通货，角色等级与任务独立；专家域完全物理隔离（Q130）</span></span>
          </label>
          <label className="hidden items-center gap-2 p-2 rounded border border-stone-700 bg-stone-900/80" aria-hidden="true">
            <input type="radio" name="newSlotStartMode" value="lv88_endgame" disabled={true} />
            <span>Lv.88 隔离测试沙盒</span>
          </label>
        </div>
      </div>
      <div>
        <span className="block text-stone-300 mb-1">存档分区模式（同模式共享公共大箱子与通货，软硬核严格物理隔离）</span>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center gap-2 p-2 rounded border border-emerald-700/50 bg-emerald-950/30 cursor-pointer">
            <input type="radio" name="newSlotRealm" value="softcore" defaultChecked={true} />
            <span><strong className="text-emerald-300">普通模式 (Softcore)</strong><br /><span className="text-[10px] text-stone-400">阵亡仅掉随身脏包与铁魔</span></span>
          </label>
          <label className="flex items-center gap-2 p-2 rounded border border-red-700/60 bg-red-950/40 cursor-pointer">
            <input type="radio" name="newSlotRealm" value="hardcore" />
            <span><strong className="text-red-300">专家级 (Hardcore)</strong><br /><span className="text-[10px] text-stone-400">一命通关 · 陨落入英灵殿留遗物</span></span>
          </label>
        </div>
      </div>
      <button id="btnConfirmCreateSlot" type="button" className="w-full py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-500 text-amber-50 transition">
        创建角色并切换至该存档槽
      </button>
    </div>
  </div>
</div>

{/* IndexedDB 存档账本管理 / 导入导出 / 英灵殿纪念碑弹窗 */}
<div id="archiveManagerModal" className="hidden fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
  <div className="d2-card rounded-xl max-w-2xl w-full p-5 border border-indigo-500/60 space-y-3.5 max-h-[90vh] overflow-y-auto">
    <div className="flex items-center justify-between border-b border-stone-800 pb-2.5">
      <div>
        <h2 className="gothic-title text-base font-bold text-indigo-200">V4 双域隔离账本 (PerpetualDuskChronicleDB_v4) · CAS 原子校验与档案管理</h2>
        <p id="archiveTelemetryLine" className="text-[11px] text-stone-400 mono-num">A/B 双缓冲滚动校验正常</p>
      </div>
      <button id="btnCloseArchiveModal" type="button" className="text-xs px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300">关闭</button>
    </div>
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-amber-200">角色存档槽（支持改名、上下调序与切换）</span>
          <button type="button" data-roster-sort="level_desc" className="ruin-btn px-1.5 py-0.5 text-[10px]">等级↓</button>
          <button type="button" data-roster-sort="realm_group" className="ruin-btn px-1.5 py-0.5 text-[10px]">按域</button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button id="btnExportLegacyV2ReadOnly" type="button" className="px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-indigo-500/60 text-indigo-200 text-[11px] font-semibold" title="V4 纯净双域隔离账本状态概览（零旧库读写）">
            📦 查看 V4 隔离账本摘要
          </button>
          <button id="btnResetPureSeason" type="button" className="hidden" aria-hidden="true">重置</button>
          <button id="btnOpenWipeAllFromArchive" type="button" className="hidden" aria-hidden="true">清空</button>
        </div>
      </div>
      <div id="archiveSlotsTable" className="space-y-1.5"></div>
    </div>
    <div className="space-y-1.5 text-xs border-t border-stone-800 pt-2.5">
      <div className="font-semibold text-red-300">专家级英灵殿纪念碑（Hall of the Fallen · 遗物已自动转入专家公共大箱子）</div>
      <div id="hallOfFallenList" className="space-y-1 text-[11px] text-stone-400"></div>
    </div>
    <div className="space-y-2 text-xs border-t border-stone-800 pt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-indigo-200">全库存档码（含所有角色槽、软硬核公共大箱子与 CRC32 校验头）</span>
        <div className="flex items-center gap-1.5">
          <button id="btnExportChronicle" type="button" className="px-2.5 py-1 rounded bg-amber-900/70 hover:bg-amber-800 border border-amber-500/60 text-amber-100 font-semibold">
            导出并复制编年史全库存档码
          </button>
          <button id="btnImportChronicle" type="button" className="px-2.5 py-1 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200 font-semibold">
            校验并导入上方存档码
          </button>
        </div>
      </div>
      <textarea id="txtChronicleCode" rows="3" placeholder="在此生成或粘贴 PD_CHRONICLE_V4 全库存档码" className="w-full rounded bg-black/80 border border-stone-700 p-2 text-[11px] mono-num text-indigo-200 focus:outline-none focus:border-indigo-500"></textarea>
    </div>
  </div>
</div>

    </Fragment>
  );
}
