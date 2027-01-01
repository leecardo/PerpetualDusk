/**
 * Ruins UX & Inline Horadric Forge Controller (`src/ui-shell/controllers/ruinsUxController.ts`)
 * Renders Mercenary New-vs-Old Gear Comparison via the declarative `<MercEquipDiffCard />` TSX component!
 */
import { h, renderToString } from '../jsx-runtime';
import { MercEquipDiffCard } from '../components/MercEquipDiffCard';
import { buildMercEquipComparisonUi } from './v41MercDiffBridge';
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, HORADRIC_JEWELS,
  CLAW_BASE_IDS, HAND_XBOW_BASE_IDS, isOffhandDualWieldEligible, formatStatLine, matchesRunewordBase
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import { renderSafeHtml } from './renderSafeHtml';
import {
  type DifficultyId, type EquipSlotId, type ItemEntity, type OwnedItemContainerLoc,
  type SpawnedUiEnemyV42, type WaypointActV42, type WaypointZoneTypeV42,
  getHeroAggregatedStats,
  calcMasteryActionFrames, isItemIndestructible, getUsedSocketCount,
  getBaseUpgradeRecipeSpec, upgradeItemBaseToElite, socketRuneIntoItem,
  socketJewelIntoItem, unsocketWithHel, getMercTargetSlotForHeroGear,
  findItemAnywhere, runFpCraft,
  Stage6Runtime, Stage7Runtime, AutoCruiseCore, ChronicleRuntime,
  calcRuneReqLevelForHost, corruptWithWorldstone, ensureSlotDifficultyFields, ensureSlotQuestRewards,
  getMobilityProfile, salvageUnlockedCustomJewels, salvageImperfectCustomJewels, salvageSingleCustomJewel
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll,
  renderHud, renderInventoryView, renderCurrencyDrawer, qualityCssClass
} from './hudAndViewsController';
import { switchMainTabUi as switchMainTab } from './eventRouter';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { getActiveRealmContextInfo, getWaypointByIdV42, hasAmbiguousInventoryUids, resolveWaypointLevelsV42, WAYPOINT_WAVE_COUNT_V42 } from '../../core-sim';
import { formatDiffAndWtLabelV42, formatNoImmuneLabelV42, formatWorldEventStatusBadgeV42 } from './waypointAndCodexUiV42';
import {
  beginInteractiveActionCommitV43,
  bindInteractivePressGuardV43,
  patchInteractiveHtmlV43,
  resolveInteractiveTargetV43,
} from './battleInteractiveDomGuardV43';
import { escHtmlV41 } from './v41ItemFormatterZh';

interface GuideNode {
  nodeId: string;
  nextNodeIds: string[];
  depth: number;
  act: WaypointActV42;
  type: WaypointZoneTypeV42 | 'camp' | 'waypoint' | 'relic';
  name: string;
  cleared: boolean;
}

interface GuideSlot {
  dagNodes: GuideNode[];
  battleTrackMode: 'expedition' | 'waypoint';
  activeWaypointId?: string;
  difficulty: DifficultyId;
  level: number;
  isFallenHardcore: boolean;
}

export const RuinsUxRuntime: any = Object.assign(AutoCruiseCore, {
  vaultPage: 'all',
  vaultViewMode: 'detail',
  _lastFilteredVaultUids: [] as string[],

  renderExpeditionAutoGuide() {
    const box = document.getElementById('expeditionAutoGuideStrip');
    if (!box || typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl: GuideSlot | null = ChronicleRuntime.getActiveSlot();
    const curr: GuideNode | null = ChronicleRuntime.getCurrentDagNode();
    if (!sl || !curr) return;

    if (this.lastTrackedNodeId !== curr.nodeId) {
      this.lastTrackedNodeId = curr.nodeId;
      this.wavesClearedInCurrentNode = 0;
    }

    const xpOverInfo = ChronicleRuntime.getZoneOverlevelXpInfo(sl);
    const overlevelBadgeHtml = !xpOverInfo.isMaxLevel && xpOverInfo.zoneXpPct < 100
      ? (xpOverInfo.isOverleveledSevere
        ? (this.autoPathfindEnabled !== false
          ? `<span class="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-400/75 text-cyan-200 font-bold">🧭 等级偏高(经验${xpOverInfo.zoneXpPct}%) · 本波后自动寻路进下一图</span>`
          : `<span class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/75 text-amber-200 font-semibold">⚠ 等级偏高(经验仅${xpOverInfo.zoneXpPct}% · 开「🧭寻路」可自动进下一图)</span>`)
        : `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-600/50 text-amber-200/90">经验效率 ${xpOverInfo.zoneXpPct}%${this.autoPathfindEnabled !== false ? ' (≤62%自动寻路)' : ''}</span>`)
      : '';

    if (sl.battleTrackMode === 'waypoint') {
      const wpDef = getWaypointByIdV42(sl.activeWaypointId);
      const oathWp = ChronicleRuntime.getActiveHellTormentSpec?.(sl);
      const tzUnlockedWp = ChronicleRuntime.isTerrorZoneUnlockedForSlot(sl);
      const lvlWp = resolveWaypointLevelsV42({
        waypointId: wpDef?.waypointId ?? sl.activeWaypointId ?? 'wp_a1_countess',
        difficulty: sl.difficulty || 'normal',
        tormentTier: oathWp?.tier ?? 0,
        heroLevel: Number(sl.level || 1),
        tzUnlocked: tzUnlockedWp,
        activeTerrorAct: Number(ChronicleRuntime.activeTerrorAct || 1),
      });
      const waveInCycle = Math.max(1, Math.min(WAYPOINT_WAVE_COUNT_V42, Number((Game.combat as any)?.waypointWaveNumber || ((this.wavesClearedInCurrentNode % WAYPOINT_WAVE_COUNT_V42) + 1))));
      const diffWtLbl = formatDiffAndWtLabelV42(sl.difficulty || 'normal', oathWp?.tier ?? 0);
      const weBadge = formatWorldEventStatusBadgeV42(sl.difficulty || 'normal', typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.worldEventPct || 0 : 0);
      const maxCapWp = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
      const autoBankCap = Math.min(18, maxCapWp);
      patchInteractiveHtmlV43(box, `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded bg-sky-950 border border-sky-400/70 text-sky-200 font-bold">✦ 古路点 · 第 ${waveInCycle}/${WAYPOINT_WAVE_COUNT_V42} 波</span>
            <span class="text-[#ead9bc] font-semibold">第 ${lvlWp.act} 幕 · ${escHtmlV41(wpDef?.label ?? curr.name)} Lv.${lvlWp.effectiveLevel} · ${diffWtLbl}</span>
            ${wpDef ? `<span class="text-emerald-200 text-[11px]">${formatNoImmuneLabelV42(wpDef.noImmuneElements)}</span>` : ''}
            ${lvlWp.isTz ? `<span class="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-400 text-purple-200 font-bold">⚡TZ 生效(基础Lv.${lvlWp.baseLevel})</span>` : ''}
            ${weBadge}
            ${overlevelBadgeHtml}
          </div>
          <div class="flex items-center gap-2 text-[11px] text-stone-400">
            <span>已清 <strong class="text-sky-300">${this.wavesClearedInCurrentNode}</strong> 波 · 满 ${autoBankCap} 件 (${Game.bag.length}/${maxCapWp}) 自动入库</span>
            ${Game.bag.length > 0 ? `<button type="button" data-guide-act="extract_now" class="px-2 py-0.5 rounded bg-emerald-900/80 hover:bg-emerald-800 border border-emerald-400/70 text-emerald-100 font-semibold">立即入库(${Game.bag.length})</button>` : ''}
          </div>
        </div>
      `);
      const pBanner = document.getElementById('cruisePauseBanner');
      if (pBanner) pBanner.classList.add('hidden');
      return;
    }

    const actNames: Record<number, string> = { 1: '第一幕·修女盲眼修道院', 2: '第二幕·鲁·高因黄沙古墓', 3: '第三幕·库拉斯特憎恨神庙', 4: '第四幕·混沌避难所熔炉', 5: '第五幕·亚瑞特世界之石' };
    const actId = curr.depth === 0 ? 1 : (curr.act || Math.min(5, Math.ceil(curr.depth / 3)));
    const overallPct = Math.min(100, Math.round((curr.depth / 15) * 100));

    // 查找下一个古路点 (D2/D5/D8/D11/D14) 与本幕/下一守关魔神 (D3/D6/D9/D12/D15)
    const futureNodes = (sl.dagNodes || []).filter(n => n.depth > curr.depth).sort((a, b) => a.depth - b.depth);
    const nextWp = futureNodes.find(n => n.type === 'waypoint');
    const nextBoss = futureNodes.find(n => n.type === 'boss');

    // 计算当前层波次推进百分比（已完成波数 + 当前波怪物损血比例）
    const minWaves = this.getCurrentNodeMinWaves(curr);
    const enemies: SpawnedUiEnemyV42[] = (Game.combat && Array.isArray(Game.combat.enemies)) ? Game.combat.enemies : [];
    const aliveCnt = enemies.filter(e => e.hp > 0).length;
    const totHp = enemies.reduce((a, e) => a + Math.max(1, e.maxHp || 1), 0);
    const curHp = enemies.reduce((a, e) => a + Math.max(0, e.hp || 0), 0);
    const curWaveDmgFrac = totHp > 0 ? Math.max(0, Math.min(1, 1 - curHp / totHp)) : 0;
    const doneW = Math.min(minWaves, this.wavesClearedInCurrentNode || 0);
    const nodePushPct = doneW >= minWaves
      ? 100
      : Math.min(99, Math.round(((doneW + curWaveDmgFrac) / Math.max(1, minWaves)) * 100));

    // 判定当前自动推图状态机与一键破阻快捷动作
    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    const dirtyCount = Game.bag.filter((x: ItemEntity) => !x._inLockbox).length;
    const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
    const specialEnc = (typeof Stage7Runtime !== 'undefined') ? Stage7Runtime.activeSpecialEncounter : null;

    let statePill = '';
    let stateDetail = '';
    let quickActionBtns = '';

    if (sl.isFallenHardcore) {
      statePill = `<span class="px-2 py-0.5 rounded bg-red-950 border border-red-500 text-red-200 font-bold">✝ 英灵封存</span>`;
      stateDetail = '当前专家级英雄已陨落封存，可在篝火大厅创建新角色继承公共宝库。';
    } else if (specialEnc) {
      statePill = `<span class="px-2 py-0.5 rounded bg-rose-950 border border-rose-400 text-rose-100 font-bold">🔥 秘境讨伐中</span>`;
      stateDetail = `正在攻略【${specialEnc.title}】${specialEnc.wavesLeft !== undefined ? `（剩余 ${specialEnc.wavesLeft + 1}/5 波）` : ''}，清剿完毕自动回归远征主线。`;
    } else if (curr.depth === 15 && curr.cleared) {
      const diffSpec = ensureSlotDifficultyFields(sl);
      const nextDiffId = diffSpec.id === 'normal' ? 'nightmare' : (diffSpec.id === 'nightmare' ? 'hell' : null);
      statePill = `<span class="px-2 py-0.5 rounded bg-amber-900 border border-amber-300 text-amber-100 font-bold">🏆 本难度已通关</span>`;
      stateDetail = `已击溃第五幕终章巴尔！可一键满载入库并晋升下一难度或开启新周目。`;
      quickActionBtns = nextDiffId
        ? `<button type="button" data-guide-act="promote_next_diff" class="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-600 border border-amber-300 text-black font-bold">🏆 一键入库并晋升下一难度</button>`
        : `<button type="button" data-guide-act="recycle_same_diff" class="px-2.5 py-1 rounded bg-emerald-800 hover:bg-emerald-700 border border-emerald-400 text-emerald-50 font-bold">↻ 满载入库开启新周目</button>`;
    } else if (this.cruiseMode === 'manual') {
      statePill = `<span class="px-2 py-0.5 rounded bg-stone-800 border border-stone-600 text-stone-300 font-semibold">○ 手动驻留刷宝</span>`;
      stateDetail = curr.depth === 0
        ? `当前驻留在【${curr.name}】整备，可点击下方分支或一键出发踏入 D1 荒野。`
        : `当前固定在 D${curr.depth}【${curr.name}】循环刷怪寻宝，不会自动跳层。`;
      quickActionBtns = `${nextNodes.length >= 1 && curr.depth === 0 ? `<button type="button" data-guide-act="force_step_next" class="ruin-btn-ember px-2.5 py-1 font-semibold">▶ 立即出发 D1 →</button>` : ''}<button type="button" data-guide-act="enable_full_auto" class="ruin-btn px-2.5 py-1 font-bold text-[#e3c678]">▶ 一键开启全自动推图</button>`;
    } else if (Game.bag.length >= maxBagCap) {
      statePill = `<span class="px-2 py-0.5 rounded bg-orange-950 border border-orange-400 text-orange-200 font-bold">⏸ 满包保护驻停</span>`;
      stateDetail = `随身行囊已满 (${Game.bag.length}/${maxBagCap})，自动推图已暂停防漏捡暗金。`;
      quickActionBtns = ChronicleRuntime.canAccessSharedStashHere()
        ? `<button type="button" data-guide-act="extract_now" class="px-2.5 py-1 rounded bg-emerald-800 hover:bg-emerald-700 border border-emerald-400 text-emerald-50 font-bold">🏛 立即完美入库并继续</button>`
        : `<button type="button" data-guide-act="open_bag_clean" class="ruin-btn-ember px-2.5 py-1 font-semibold">🎒 打开背包清理/捏卷轴</button>`;
    } else if (curr.type === 'waypoint' && dirtyCount > 0 && doneW >= minWaves) {
      statePill = `<span class="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-400 text-emerald-200 font-bold">⏸ 古路点入库决策</span>`;
      stateDetail = `已抵达 D${curr.depth} 安全路点，还有 ${dirtyCount} 件随身战利品未入库（战败有损失风险，保险匣物品不受影响）！`;
      quickActionBtns = `
        <button type="button" data-guide-act="extract_now" class="px-2.5 py-1 rounded bg-emerald-800 hover:bg-emerald-700 border border-emerald-400 text-emerald-50 font-bold">🏛 100%完美入库回营</button>
        <button type="button" data-guide-act="force_step_next" class="ruin-btn-ember px-2.5 py-1 font-semibold">⚔ 携包继续推进 D${escHtmlV41(curr.depth + 1)} →</button>
      `;
    } else if (nextNodes.some(n => n.type === 'boss') && doneW >= minWaves) {
      const bossNode = nextNodes.find(n => n.type === 'boss') || nextNodes[0];
      statePill = `<span class="px-2 py-0.5 rounded bg-red-950 border border-red-400 text-red-200 font-bold">⏸ 魔神殿门前驻停</span>`;
      stateDetail = `本层已清完，前方即为 D${bossNode.depth} 守关魔神【${bossNode.name}】！`;
      quickActionBtns = `<button type="button" data-guide-act="force_step_next" class="px-2.5 py-1 rounded bg-red-900 hover:bg-red-800 border border-amber-400 text-amber-100 font-bold">⚔ 立即踏入讨伐魔神 →</button>`;
    } else if (nextNodes.length > 1 && this.cruiseMode === 'pause_on_choice' && doneW >= minWaves) {
      statePill = `<span class="px-2 py-0.5 rounded bg-amber-950 border border-amber-400 text-amber-200 font-bold">⏸ 岔路抉择驻停</span>`;
      stateDetail = `前方 D${curr.depth + 1} 出现 ${nextNodes.length} 条分支路线，点下方石碑或一键自动择优突破。`;
      quickActionBtns = `
        <button type="button" data-guide-act="force_step_next" class="ruin-btn-ember px-2.5 py-1 font-bold">▶ 自动择优突破此岔路</button>
        <button type="button" data-guide-act="enable_full_auto" class="ruin-btn px-2 py-1 text-[#e3c678]">★ 切为全程自动择优</button>
      `;
    } else {
      const modeLbl = this.cruiseMode === 'elite_snipe' ? '✦ 斩首速推中' : (this.cruiseMode === 'full_auto' ? '★ 全自动推图中' : '▶ 智能自动推图中');
      statePill = `<span class="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/80 text-emerald-200 font-bold">${modeLbl}</span>`;
      const targetNext = nextNodes[0] ? `D${nextNodes[0].depth}【${nextNodes[0].name}】` : '下一层';
      stateDetail = `清满本层 ${doneW}/${minWaves} 波（本波残敌 ${aliveCnt}/${enemies.length || 1}）即自动推进至 ${targetNext}`;
      if (nextNodes.length >= 1 && curr.depth === 0) {
        quickActionBtns = `<button type="button" data-guide-act="force_step_next" class="ruin-btn-ember px-2.5 py-1 font-semibold">▶ 立即出发 D1 →</button>`;
      }
    }

    const wpHint = nextWp ? `下个安全路点: <strong class="text-emerald-300">D${escHtmlV41(nextWp.depth)}</strong>(差${nextWp.depth - curr.depth}层)` : '已越过全部路点';
    const bossHint = nextBoss ? `下一魔神: <strong class="text-red-300">D${escHtmlV41(nextBoss.depth)} ${escHtmlV41(nextBoss.name.split('·').pop())}</strong>(差${nextBoss.depth - curr.depth}层)` : (curr.type === 'boss' ? `<strong class="text-red-300">★当前正迎战守关魔神</strong>` : '终章巴尔前夕');

    patchInteractiveHtmlV43(box, `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          ${statePill}
          <span class="text-[#e5d4b7] font-semibold">${actNames[actId] || '庇护所荒野'} · 层级 D${escHtmlV41(curr.depth)}/15 (${overallPct}%)</span>
          ${overlevelBadgeHtml}
        </div>
        <div class="text-[11px] text-[#a89a84]">${wpHint} · ${bossHint}</div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
        <div class="md:col-span-5 space-y-1">
          <div class="flex justify-between text-[10px] text-[#9e917e]">
            <span>五幕总远征进度 (D0→D15巴尔)</span>
            <span class="text-amber-300 font-bold">${escHtmlV41(curr.depth)} / 15 层</span>
          </div>
          <div class="h-2 rounded bg-black/80 border border-stone-800 overflow-hidden">
            <div class="h-full bg-gradient-to-r from-amber-800 via-amber-500 to-yellow-300 transition-all duration-200" style="width:${overallPct}%"></div>
          </div>
        </div>
        <div class="md:col-span-7 space-y-1">
          <div class="flex justify-between text-[10px] text-[#9e917e]">
            <span>本层自动跳层清剿进度 (${doneW}/${minWaves} 波 · 当前波残敌 ${aliveCnt} 只)</span>
            <span class="text-emerald-300 font-bold">${nodePushPct}%</span>
          </div>
          <div class="h-2 rounded bg-black/80 border border-stone-800 overflow-hidden">
            <div class="h-full bg-gradient-to-r from-emerald-800 via-emerald-500 to-teal-300 transition-all duration-150" style="width:${nodePushPct}%"></div>
          </div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span class="text-[11px] text-[#d6c5a9]">🧭 ${escHtmlV41(stateDetail)}</span>
        ${quickActionBtns ? `<div class="flex flex-wrap items-center gap-1.5">${quickActionBtns}</div>` : ''}
      </div>
    `);
  },

  handleAutoGuideAction(act: string | null) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl: GuideSlot | null = ChronicleRuntime.getActiveSlot();
    const curr: GuideNode | null = ChronicleRuntime.getCurrentDagNode();
    if (!sl || !curr) return;

    if (act === 'enable_full_auto') {
      this.cruiseMode = 'full_auto';
      this.pauseBannerMsg = '';
      this.syncCruiseButtonUI();
      showToast('已切换为【★ 全自动择优深入】：普通岔路将自动择优推进！', 'gold');
      this.renderExpeditionAutoGuide();
    } else if (act === 'extract_now') {
      this.pauseBannerMsg = '';
      ChronicleRuntime.extractAtWaypointOrCamp();
    } else if (act === 'open_bag_clean') {
      switchMainTab('inventory');
    } else if (act === 'force_step_next') {
      const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
      if (nextNodes.length > 0) {
        const priority: Partial<Record<GuideNode['type'], number>> = { boss: 5, waypoint: 4, relic: 3, rune: 2, elite: 1, tz: 1 };
        const bestNext = [...nextNodes].sort((a, b) => (priority[b.type] || 1) - (priority[a.type] || 1))[0];
        this.pauseBannerMsg = '';
        this.wavesClearedInCurrentNode = 0;
        this.lastTrackedNodeId = bestNext.nodeId;
        ChronicleRuntime.advanceToDagNode(bestNext.nodeId);
        this.syncCruiseButtonUI();
      }
    } else if (act === 'promote_next_diff') {
      const diffSpec = ensureSlotDifficultyFields(sl);
      const nextDiffId = diffSpec.id === 'normal' ? 'nightmare' : (diffSpec.id === 'nightmare' ? 'hell' : null);
      if (nextDiffId) ChronicleRuntime.switchSlotDifficulty(nextDiffId, true);
    } else if (act === 'recycle_same_diff') {
      const diffSpec = ensureSlotDifficultyFields(sl);
      ChronicleRuntime.switchSlotDifficulty(diffSpec.id, true);
    }
  },

  cycleCruiseMode() {
    const order = ['pause_on_choice', 'full_auto', 'elite_snipe', 'manual'];
    this.cruiseMode = order[(order.indexOf(this.cruiseMode) + 1) % order.length];
    if (this.cruiseMode === 'elite_snipe' && !getMobilityProfile(getHeroAggregatedStats()).hasTeleport) {
      showToast('提示：当前角色尚未穿戴《谜团》或副手挂载《聚气传送杖》，斩首模式暂按全自动推进（装备传送后击杀金怪将自动跳过小怪！）', 'warn');
    }
    this.pauseBannerMsg = '';
    this.syncCruiseButtonUI();
    const labels: Record<string, string> = {
      pause_on_choice: '已开启【智能巡航】：清完当前节点自动推进，遇岔路、古路点入库或魔神门前自动驻停',
      full_auto: '已开启【全自动择优巡航】：普通岔路自动择优深入，仅在路点有未入库战利品或魔神前驻停',
      elite_snipe: '已开启【✦ 斩首金怪速刷】：具备传送能力时，击毙场上金怪/首领即刻传送跳过残余白怪直扑下一层！',
      manual: '已切换为【手动驻留】：留在当前层反复刷宝，点击石碑才推进'
    };
    showToast(labels[this.cruiseMode], this.cruiseMode === 'elite_snipe' ? 'gold' : 'info');
  },

  toggleAutoPathfind() {
    this.autoPathfindEnabled = !(this.autoPathfindEnabled !== false);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      const sl = ChronicleRuntime.getActiveSlot();
      if (sl) sl.autoPathfindEnabled = this.autoPathfindEnabled;
      ChronicleRuntime.syncLedgerScopesAndSave();
      if (this.autoPathfindEnabled) {
        const curr = ChronicleRuntime.getCurrentDagNode();
        if (sl && curr && this.tryOverlevelAutoPathfind(sl, curr, this.wavesClearedInCurrentNode >= 1 || (curr.type === 'boss' && curr.cleared))) {
          this.syncCruiseButtonUI();
          return;
        }
      }
    }
    this.syncCruiseButtonUI();
    this.renderExpeditionAutoGuide();
    showToast(
      this.autoPathfindEnabled
        ? '🧭 已开启【经验衰减自动寻路】：当前图等级偏高导致经验扣减至 ≤62%（高出怪物 ≥7 级）时，将自动进入下一张地图！'
        : '已关闭【经验衰减自动寻路】：角色将严格按当前巡航/驻留设置停留在所选地图',
      this.autoPathfindEnabled ? 'gold' : 'info'
    );
  },

  syncCruiseButtonUI() {
    const pfBtn = document.getElementById('btnToggleAutoPathfind');
    if (pfBtn) {
      const pfOn = this.autoPathfindEnabled !== false;
      pfBtn.textContent = pfOn ? '🧭 寻路:开' : '🧭 寻路:关';
      pfBtn.className = pfOn
        ? 'px-2.5 py-1 rounded text-xs font-semibold bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/70 text-cyan-200 transition'
        : 'ruin-btn px-2.5 py-1 text-xs text-stone-400';
    }
    const btn = document.getElementById('btnToggleAutoCruise');
    if (!btn) return;
    const map: Record<string, string> = {
      pause_on_choice: '● 巡航: 岔路/路点驻停',
      full_auto: '★ 巡航: 全自动择优深入',
      elite_snipe: '✦ 巡航: 斩首金怪跳小怪',
      manual: '○ 巡航: 手动驻留刷宝'
    };
    btn.textContent = map[this.cruiseMode];
    btn.className = this.cruiseMode === 'manual'
      ? 'ruin-btn px-3 py-1.5 text-xs font-medium'
      : 'ruin-btn-ember px-3 py-1.5 text-xs font-semibold';

    const banner = document.getElementById('cruisePauseBanner');
    const txt = document.getElementById('cruisePauseReasonText');
    if (banner && txt) {
      banner.classList.toggle('hidden', !this.pauseBannerMsg);
      if (this.pauseBannerMsg) txt.textContent = this.pauseBannerMsg;
    }
  },


  buildSingleSlotDiffBlock(item: ItemEntity, cur: ItemEntity, slot: EquipSlotId, slotPrefix = '') {
    const sumStat = (it: ItemEntity, keys: string[]) => (!it || it.ethBroken || !Array.isArray(it.modifiers)) ? 0 : it.modifiers.filter(m => keys.includes(m.stat)).reduce((s, m) => s + m.value, 0);
    const avgWep = (it: ItemEntity) => (it && !it.ethBroken && Array.isArray(it.weaponDamage)) ? Math.round((it.weaponDamage[0] + it.weaponDamage[1]) / 2) : 0;
    const diffs = [];
    const dWep = avgWep(item) - avgWep(cur);
    const slDiff = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const canUseSorcSk = !slDiff || slDiff.primaryMastery === 'storm_sorcery' || slDiff.primaryMastery === 'horadric_arcanist';
    const skKeys = canUseSorcSk ? ['all_skills', 'sorceress_skills'] : ['all_skills'];
    const dSk = sumStat(item, skKeys) - sumStat(cur, skKeys);
    const dFcr = sumStat(item, ['faster_cast_rate']) - sumStat(cur, ['faster_cast_rate']);
    const dIas = sumStat(item, ['increased_attack_speed']) - sumStat(cur, ['increased_attack_speed']);
    const dEd = sumStat(item, ['enhanced_damage_pct']) - sumStat(cur, ['enhanced_damage_pct']);
    const dAllRes = sumStat(item, ['all_resistances']) - sumStat(cur, ['all_resistances']);
    const dLRes = sumStat(item, ['lightning_resist']) - sumStat(cur, ['lightning_resist']);
    const dFRes = sumStat(item, ['fire_resist']) - sumStat(cur, ['fire_resist']);
    const dCRes = sumStat(item, ['cold_resist']) - sumStat(cur, ['cold_resist']);
    const dPRes = sumStat(item, ['poison_resist']) - sumStat(cur, ['poison_resist']);
    const dFrw = sumStat(item, ['faster_run_walk']) - sumStat(cur, ['faster_run_walk']);
    const dDef = (item.ethBroken ? 0 : (item.defense || 0)) - (cur.ethBroken ? 0 : (cur.defense || 0));
    const dPierce = sumStat(item, ['enemy_light_res_pierce', 'pierce_arrow_pct']) - sumStat(cur, ['enemy_light_res_pierce', 'pierce_arrow_pct']);
    const dCb = sumStat(item, ['crushing_blow_pct', 'crit_deadly_pct']) - sumStat(cur, ['crushing_blow_pct', 'crit_deadly_pct']);
    const dSum = sumStat(item, ['summon_pack_power_pct', 'keystone_synergy_pct']) - sumStat(cur, ['summon_pack_power_pct', 'keystone_synergy_pct']);
    const dCbf = (sumStat(item, ['cannot_be_frozen']) > 0 ? 1 : 0) - (sumStat(cur, ['cannot_be_frozen']) > 0 ? 1 : 0);
    const dInd = (isItemIndestructible(item) ? 1 : 0) - (isItemIndestructible(cur) ? 1 : 0);

    const fmt = (lbl: string, v: number, suffix = '') => v === 0 ? '' : `<span class="${v > 0 ? 'text-[#7fd18b]' : 'text-[#d97777]'}">${lbl} ${v > 0 ? '+' : ''}${v}${suffix} ${v > 0 ? '▲' : '▼'}</span>`;
    for (const chip of [
      fmt('武器均伤', dWep), fmt('技能', dSk), fmt('FCR', dFcr, '%'), fmt('IAS', dIas, '%'), fmt('增伤ED', dEd, '%'),
      fmt('全抗', dAllRes, '%'), fmt('电抗', dLRes, '%'), fmt('火抗', dFRes, '%'), fmt('冰抗', dCRes, '%'), fmt('毒抗', dPRes, '%'),
      fmt('高跑FRW', dFrw, '%'), fmt('穿透', dPierce, '%'), fmt('CB/暴击', dCb, '%'), fmt('召唤/谐振', dSum, '%'), fmt('防御', dDef)
    ]) {
      if (chip) diffs.push(chip);
    }
    if (dCbf > 0) diffs.push('<span class="text-[#67e8f9] font-semibold">+无法冰冻 ▲</span>');
    else if (dCbf < 0) diffs.push('<span class="text-[#d97777]">失去防冰冻 ▼</span>');
    if (dInd > 0 && (item.ethereal || cur.ethereal)) diffs.push('<span class="text-[#fde68a] font-semibold">+永不磨损 ▲</span>');
    else if (dInd < 0 && cur.ethereal) diffs.push('<span class="text-[#d97777]">失去不灭 ▼</span>');

    if ((dFcr !== 0 || dIas !== 0) && !slot.startsWith('merc_')) {
      const heroSt = getHeroAggregatedStats();
      const curFrames = calcMasteryActionFrames('chain_light', heroSt);
      const nextStats = Object.assign({}, heroSt, {
        faster_cast_rate: Math.max(0, (heroSt.faster_cast_rate || 0) + dFcr),
        increased_attack_speed: Math.max(0, (heroSt.increased_attack_speed || 0) + dIas)
      });
      const nextFrames = calcMasteryActionFrames('chain_light', nextStats);
      if (nextFrames !== curFrames) {
        diffs.unshift(`<span class="font-bold ${nextFrames < curFrames ? 'text-[#e8c67a]' : 'text-[#d97777]'}">专精档位 ${curFrames}帧→${nextFrames}帧 ${nextFrames < curFrames ? '★升档▲' : '▼'}</span>`);
      }
    }

    const headerLbl = `对比${slotPrefix}【${cur.displayName}】：`;
    if (diffs.length === 0) {
      return `<div class="text-[#8f8577]">${headerLbl}核心攻防档位持平</div>`;
    }
    return `
      <div class="space-y-0.5">
        <div class="text-[#968b7a]">${headerLbl}</div>
        <div class="flex flex-wrap gap-x-3 gap-y-0.5">${diffs.join('')}</div>
      </div>
    `;
  },

  // v62：契约佣兵换装【当前候选新装备 vs 佣兵在穿旧装备】并排词缀明细 + 真实 25fps 帧率/秒伤/生存/光环净变化对比卡

  buildMercEquipDiffHtml(item: any, mercSlot: string, headerTitle = '契约随从换装对比', _sourceEquippedHeroSlot: string | null = null): string {
    const comp = buildMercEquipComparisonUi(item, mercSlot, headerTitle);
    if (!comp) return '';
    return renderToString(h(MercEquipDiffCard, { diff: comp }));
  },

  buildHeroSingleSlotDiffCard(item: ItemEntity, slot: EquipSlotId, titlePrefix = '主角同部位已穿戴') {
    const cur = Game.equipped[slot];
    if (!cur) {
      return `<div class="mt-2 px-2.5 py-1.5 bg-[#161c14] border border-[#364a32] text-[11px] text-[#9ec796] mono-num">▲ ${titlePrefix}（【${slot}】当前为空）：可直接穿戴并获得该装备属性</div>`;
    }
    const curBase = BASES[cur.baseId] || { name: '' };
    const curMetric = cur.weaponDamage ? `武器伤 ${cur.weaponDamage[0]}-${cur.weaponDamage[1]}` : (cur.defense ? `防御 ${cur.defense}` : curBase.name);
    const curTopMods = (cur.modifiers || []).slice(0, 4).map(m => formatStatLine(m.stat, m.value, cur)).join(' · ');
    return `<div class="mt-2 p-2.5 bg-[#13110e] border border-[#3a3024] text-[11px] mono-num space-y-1.5 text-left">
      <div class="flex flex-wrap items-center justify-between gap-1 pb-1 border-b border-stone-800/90">
        <span class="text-stone-400">⇄ ${titlePrefix}：<strong class="${qualityCssClass(cur)}">${cur.displayName}</strong> <span class="text-[10px] text-stone-500">(iLvl ${cur.ilvl || 1})</span></span>
        <span class="text-stone-400">${curMetric}${cur.sockets > 0 ? ` · [${getUsedSocketCount(cur)}/${cur.sockets}孔]` : ''}</span>
      </div>
      ${curTopMods ? `<div class="text-[10px] text-[#8ca6bf] leading-snug">在穿词缀：${curTopMods}</div>` : ''}
      <div class="pt-0.5">${this.buildSingleSlotDiffBlock(item, cur, slot, '换装净变化')}</div>
    </div>`;
  },

  buildEquipDiffHtml(item: ItemEntity) {
    const base = BASES[item.baseId];
    if (!base) return '';
    const slot = base.slot;

    // 1) 随从专属底材（merc_weapon / merc_helm / merc_armor）：直接展示随从新旧装备双栏完整对比
    if (slot.startsWith('merc_')) {
      return this.buildMercEquipDiffHtml(item, slot, '契约随从换装对比');
    }

    // 2) 双戒指槽对比
    if (slot === 'ring') {
      const r1 = Game.equipped.ring;
      const r2 = Game.equipped.ring_2;
      if (!r1 && !r2) {
        return `<div class="mt-2 px-2.5 py-1.5 bg-[#161c14] border border-[#364a32] text-[11px] text-[#9ec796] mono-num">▲ 换装预览：左右戒指栏当前均为空，可直接穿戴并获得该戒指属性</div>`;
      }
      const blocks = [];
      if (!r1 || !r2) {
        blocks.push(`<div class="text-[#9ec796]">▲ ${!r1 ? '左戒①' : '右戒②'}槽位当前为空，可直接穿戴</div>`);
      }
      if (r1) blocks.push(this.buildSingleSlotDiffBlock(item, r1, 'ring', '左戒①'));
      if (r2) blocks.push(this.buildSingleSlotDiffBlock(item, r2, 'ring', '右戒②'));
      return `<div class="mt-2 px-2.5 py-1.5 bg-[#141210] border border-[#332b22] text-[11px] mono-num space-y-1.5 text-left">${blocks.join('<div class="border-t border-stone-800/80 pt-1"></div>')}</div>`;
    }

    // 3) 主角常规部位对比（若为刺客双爪或苦修狂战双持武器，同步展示副手双持槽对比！）+ 可授予随从时附上紧凑版随从对比
    const heroDiffHtml = this.buildHeroSingleSlotDiffCard(item, slot, '主角同部位已穿戴');
    const activeSl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const activePri = activeSl ? activeSl.primaryMastery : '';
    const canOffhandDw = slot === 'weapon' && isOffhandDualWieldEligible(item.baseId, activePri);
    const offhandDiffHtml = canOffhandDw
      ? this.buildHeroSingleSlotDiffCard(item, 'shield', CLAW_BASE_IDS.includes(item.baseId) ? '副手双爪槽在穿' : (HAND_XBOW_BASE_IDS.includes(item.baseId) ? '副手双弩槽在穿' : '副手双持槽在穿'))
      : '';
    const mercTargetSlot = typeof getMercTargetSlotForHeroGear === 'function' ? getMercTargetSlotForHeroGear(item) : null;
    const mercDiffHtml = mercTargetSlot ? this.buildMercEquipDiffHtml(item, mercTargetSlot, '授予随从换装对比') : '';
    return heroDiffHtml + offhandDiffHtml + mercDiffHtml;
  },

  // 核心交互升级：在装备详情框内直接渲染【主角/随从新旧换装对比 + 原地上下文智能铁匠台】（无需跳转赫拉迪姆工坊页！）
  renderEquipDiffAndInlineForgeHtml(item: ItemEntity, loc: OwnedItemContainerLoc, eqSlot: EquipSlotId | null = null) {
    const { diffHtml, forgeSections } = this.buildSplitDiffAndForgeSections(item, loc, eqSlot);
    const forgeBox = forgeSections.length > 0 ? `
      <div class="mt-2.5 pt-2.5 border-t border-[#2c251e] space-y-1.5">
        <div class="text-[11px] gothic-title text-[#b59c73] text-left">⚒ 装备改造</div>
        ${forgeSections.join('')}
      </div>
    ` : '';
    return diffHtml + forgeBox;
  },

  buildSplitDiffAndForgeSections(item: ItemEntity, loc: OwnedItemContainerLoc, eqSlot: EquipSlotId | null = null) {
    if (!item.identified) return { diffHtml: '', forgeSections: [] };
    const base = BASES[item.baseId];
    let diffHtml = '';
    if (loc !== 'equipped') {
      diffHtml = this.buildEquipDiffHtml(item);
    } else if (base && eqSlot) {
      // 已穿戴装备支持一键「转授随从」或「转交主角」时，实时显示目标穿戴者的新旧装备对比！
      if (!eqSlot.startsWith('merc_')) {
        const mercTarget = typeof getMercTargetSlotForHeroGear === 'function' ? getMercTargetSlotForHeroGear(item) : null;
        if (mercTarget) {
          diffHtml = this.buildMercEquipDiffHtml(item, mercTarget, '转授随从换装对比', eqSlot);
        }
      } else if (base.slot === 'weapon' || base.slot === 'helm' || base.slot === 'armor') {
        diffHtml = this.buildHeroSingleSlotDiffCard(item, base.slot, '转交主角同部位在穿');
      }
    }
    const forgeSections = [];

    // AA. 赫拉迪姆方块「普通 → 扩展 → 精华」两段底材升阶
    const upSpec = typeof getBaseUpgradeRecipeSpec === 'function' ? getBaseUpgradeRecipeSpec(item) : null;
    if (upSpec && BASES[upSpec.to]) {
      const upBase = BASES[upSpec.to];
      const previewRange = upBase.baseDef ? `基底防 ${upBase.baseDef[0]}~${upBase.baseDef[1]}` : (upBase.baseDamage ? `基底伤 ${upBase.baseDamage[0]}~${upBase.baseDamage[1]}` : upBase.name);
      forgeSections.push(`
        <div class="flex flex-wrap items-center justify-between gap-1.5 p-2 bg-[#16140f] border border-[#5e4b28] text-left">
          <div class="text-[11px]">
            <div class="text-[#ebd298] font-semibold">⬆ 底材升阶 [${upSpec.stageTag}] → 【${upBase.name}】(${previewRange})</div>
            <div class="text-[10px] text-[#9e907a] mono-num">耗 ${upSpec.r1Name}(${Game.drawer.runes[upSpec.r1] || 0}) + ${upSpec.r2Name}(${Game.drawer.runes[upSpec.r2] || 0}) + ${upSpec.shards}碎块(${Game.drawer.materials.blacksmith_shard || 0}) · 保留词缀与插槽</div>
          </div>
          <button type="button" data-inline-forge="upgrade_elite_base" class="${upSpec.canAfford ? 'ruin-btn-ember font-bold' : 'ruin-btn opacity-55'} px-2.5 py-1 text-[11px]">${upSpec.btnLabel}</button>
        </div>
      `);
    }

    // A. 0孔装备：原地打孔（普通白/灰可 1d6 方块打孔 + 拉苏克；超强/黄/暗金/绿装可拉苏克打孔）
    if (item.sockets === 0 && base.maxSoc > 0 && !item.corrupted) {
      const canCube = item.quality === 'normal';
      forgeSections.push(`
        <div class="flex flex-wrap items-center justify-between gap-1.5 p-2 bg-[#161310] border border-[#332b22]">
          <span class="text-[11px] text-[#b8a88f]">打孔改造 (上限 ${base.maxSoc} 孔)</span>
          <div class="flex flex-wrap gap-1.5">
            ${canCube ? `<button type="button" data-inline-forge="cube_socket" class="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold">方块 1d6 随机打孔</button>` : `<span class="text-[11px] text-[#8a7e6e]">${item.quality === 'superior' ? '超强禁方块打孔' : '特殊品质'}</span>`}
            <button type="button" data-inline-forge="larzuk_socket" class="ruin-btn px-2.5 py-1 text-[11px]">拉苏克必出 ${item.quality === 'normal' || item.quality === 'superior' ? base.maxSoc : 1} 孔 (${((typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? (ensureSlotQuestRewards(ChronicleRuntime.getActiveSlot()).larzukVouchers || 0) : 0) > 0 ? '★免材打孔券' : '1余烬'})</button>
          </div>
        </div>
      `);
    }

    // B. 有空闲孔位：智能推荐当前底材可做的【符文之语一键按序镶嵌】+ 赫拉迪姆宝珠镶嵌 + 快捷单颗符文 + 15#洗孔
    if (item.sockets > 0 && !item.corrupted) {
      const openSlots = item.sockets - getUsedSocketCount(item);
      let rwQuickBtns = '';
      if ((item.quality === 'normal' || item.quality === 'superior') && getUsedSocketCount(item) === 0) {
        const matchingRws = RUNEWORDS.filter(rw => rw.seq.length === item.sockets && matchesRunewordBase(rw, base));
        if (matchingRws.length > 0) {
          rwQuickBtns = matchingRws.map(rw => {
            const needCounts: Record<string, number> = {};
            for (const rid of rw.seq) needCounts[rid] = (needCounts[rid] || 0) + 1;
            const affordable = Object.entries(needCounts).every(([rid, n]) => (Game.drawer.runes[rid] || 0) >= n);
            return `<button type="button" data-open-rw-confirm="${rw.id}" data-rw-host-uid="${item.uid}" class="${affordable ? 'ruin-btn-ember font-semibold' : 'ruin-btn opacity-65'} px-2.5 py-1 text-[11px]" title="${rw.desc}">★ 查看并制作：${rw.name.split(' ')[0]} ${affordable ? '(材料齐全)' : '(查看缺口)'}</button>`;
          }).join('');
        }
      }

      let manualRuneChips = '';
      if (openSlots > 0) {
        const ownedJewels = HORADRIC_JEWELS.filter(j => ((Game.drawer.jewels && Game.drawer.jewels[j.id]) || 0) > 0);
        const customJwls = Array.isArray(Game.drawer.customJewels)
          ? [...Game.drawer.customJewels].sort((a, b) => ((b.rollQualityPct ?? 50) - (a.rollQualityPct ?? 50))).slice(0, 10)
          : [];
        const jewelChips = ownedJewels.map(j =>
          `<button type="button" data-inline-jewel="${j.id}" class="px-2 py-0.5 rounded ${j.tier === 'keystone' ? 'bg-[#2a0f33] border-fuchsia-400 text-fuchsia-200' : 'bg-purple-950/90 border-fuchsia-500/70 text-fuchsia-200'} hover:brightness-115 border text-[11px] mono-num font-semibold" title="${j.desc}">+${j.short}(×${Game.drawer.jewels[j.id]})</button>`
        ).join('') + customJwls.map(cj => {
          const pillStyle = cj.tier === 'keystone'
            ? 'bg-[#2a0f33] hover:bg-fuchsia-950 border-fuchsia-400 text-fuchsia-200'
            : (cj.tier === 'unique'
              ? 'bg-[#24180c] hover:bg-amber-950 border-amber-400 q-unique'
              : 'bg-[#241c10] hover:bg-amber-950 border-amber-500/70 q-rare');
          return `<button type="button" data-inline-jewel="${cj.uid}" class="px-2 py-0.5 rounded ${pillStyle} border text-[11px] mono-num font-semibold" title="${cj.name} · ${cj.desc}">+${cj.short}</button>`;
        }).join('');
        const ownedRunes = RUNES.filter(r => (Game.drawer.runes[r.id] || 0) > 0);
        manualRuneChips = jewelChips + ownedRunes.slice(0, 8).map(r =>
          `<button type="button" data-inline-rune="${r.id}" class="ruin-btn px-1.5 py-0.5 text-[11px] mono-num q-rune" title="单颗手动镶入 (${Game.drawer.runes[r.id]}颗)">+${r.order}#${r.name.split(' ')[1]}</button>`
        ).join('');
      }

      forgeSections.push(`
        <div class="p-2 bg-[#161310] border border-[#332b22] space-y-1.5 text-left">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-[#c7b38e] font-semibold">原地符文与宝珠镶嵌台 (${getUsedSocketCount(item)}/${item.sockets} 孔)</span>
            ${getUsedSocketCount(item) > 0 ? `<button type="button" data-inline-forge="hel_unsocket" class="ruin-btn px-2 py-0.5 text-[11px] text-[#d69e66]">15# Hel 洗空插槽</button>` : ''}
          </div>
          ${rwQuickBtns ? `<div class="flex flex-wrap gap-1.5">${rwQuickBtns}</div>` : ''}
          ${manualRuneChips ? `<div class="flex flex-wrap gap-1 pt-0.5">${manualRuneChips}</div>` : ''}
        </div>
      `);
    }

    // C. 亮金/手工橙装且有锻造潜能 FP > 0：原地洗练
    if ((item.forgingPotential || 0) > 0 && !item.corrupted) {
      forgeSections.push(`
        <div class="flex flex-wrap items-center justify-between gap-1.5 p-2 bg-[#161310] border border-[#332b22]">
          <span class="text-[11px] text-[#c7b38e]">FP 锻造洗练 (余 ${item.forgingPotential} FP)</span>
          <div class="flex flex-wrap gap-1">
            <button type="button" data-inline-fp="divine" class="ruin-btn px-2 py-1 text-[11px]">神圣洗数值</button>
            <button type="button" data-inline-fp="lock_prefix" class="ruin-btn px-2 py-1 text-[11px]">锁前洗后</button>
            <button type="button" data-inline-fp="lock_suffix" class="ruin-btn px-2 py-1 text-[11px]">锁后洗前</button>
          </div>
        </div>
      `);
    }

    // E. 未腐化装备：原地世界之石瓦尔腐化（若已上锁🔒则灰置防误点砖化）
    if (!item.corrupted) {
      forgeSections.push(`
        <div class="flex items-center justify-between gap-2 p-2 bg-[#181110] border border-[#472522]">
          <span class="text-[11px] text-[#c98b86]">${item.locked ? '🔒 已开启圣物防砖化保护（解锁后可腐化）' : `世界之石裂隙 (库存 ${Game.drawer.materials.worldstone_shard} · 24%砖化风险)`}</span>
          <button type="button" data-inline-forge="corrupt_vaal" class="px-2.5 py-1 text-[11px] font-semibold bg-[#3b1715] hover:bg-[#52201d] border border-[#803732] text-[#f2c9c6] ${item.locked ? 'opacity-40' : ''}">原地瓦尔腐化</button>
        </div>
      `);
    }

    return { diffHtml, forgeSections };
  },

  executeAutoFillRuneword(hostItem: ItemEntity | null, rwId: string | null) {
    const rw = RUNEWORDS.find(x => x.id === rwId);
    if (!rw || !hostItem) return false;
    if (hostItem.corrupted) {
      showToast('已腐化装备结构已封锁，无法镶嵌符文之语', 'error');
      return false;
    }
    const base = BASES[hostItem.baseId];
    if (!base || (hostItem.quality !== 'normal' && hostItem.quality !== 'superior') || hostItem.sockets !== rw.seq.length || getUsedSocketCount(hostItem) !== 0 || !matchesRunewordBase(rw, base)) {
      showToast('底材不符合符文之语四重铁律（需未镶嵌的白/灰/超强底材且总孔数精确匹配）', 'error');
      return false;
    }
    const needCounts: Record<string, number> = {};
    for (const rid of rw.seq) needCounts[rid] = (needCounts[rid] || 0) + 1;
    for (const [rid, n] of Object.entries(needCounts)) {
      if ((Game.drawer.runes[rid] || 0) < n) {
        showToast(`缺少符文：【${RUNE_MAP[rid]?.name || rid}】（需 ${n} 颗，当前 ${Game.drawer.runes[rid] || 0} 颗）`, 'error');
        return false;
      }
    }
    // 原子预检：若宿主正穿在身上，先一次性校验整串符文中最高等级门槛，杜绝镶到一半因最后一颗高号符文等级不足而吞掉前置符文！
    const locInfo = typeof findItemAnywhere === 'function' ? findItemAnywhere(hostItem.uid) : null;
    if (locInfo && locInfo.loc === 'equipped') {
      const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
      const heroLvl = sl ? (sl.level || 85) : 85;
      let maxReqLvl = 1;
      let blockingRune = null;
      for (const rid of rw.seq) {
        const rObj = RUNE_MAP[rid];
        const rLvl = calcRuneReqLevelForHost(hostItem, rObj);
        if (rLvl > maxReqLvl) { maxReqLvl = rLvl; blockingRune = rObj; }
      }
      if (maxReqLvl > heroLvl && blockingRune) {
        showToast(`防卡手保护：一键制作【${rw.name}】需镶入【${blockingRune.name}】（穿戴门槛 Lv.${maxReqLvl}，当前 Lv.${heroLvl}）！请先升级或在背包备用底材上制作`, 'warn');
        return false;
      }
    }
    for (let i = 0; i < rw.seq.length; i++) {
      const isLast = i === rw.seq.length - 1;
      if (!socketRuneIntoItem(hostItem, rw.seq[i], !isLast)) return false;
    }
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
    return true;
  },

  bindRuinsUxEvents() {
    // 同步默认展开的 HD-2D 废墟剧场画布尺寸与按钮标题 + 绑定通天光柱试演与点击直达检视
    let savedTheme = 'hd2d_diorama';
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const st = localStorage.getItem('pd_ui_theme_v23');
        if (st && ['text_gothic', 'fc_8bit', 'hd2d_diorama'].includes(st)) savedTheme = st;
      }
    } catch {
      console.warn('无法读取本地主题设置，使用默认主题。');
    }
    StageBridge.applyThemeToDom(savedTheme, false);
    StageBridge.startLoopOnce();
    setTimeout(() => StageBridge.resizeCanvas(), 80);

    const btnPreviewBeams = document.getElementById('btnPreviewLootBeams');
    if (btnPreviewBeams) {
      btnPreviewBeams.addEventListener('click', () => StageBridge.triggerDemoLootBeams());
    }
    const btnSpriteStyle = document.getElementById('btnToggleHd2dSpriteStyle');
    if (btnSpriteStyle) {
      btnSpriteStyle.addEventListener('click', () => StageBridge.toggleHd2dSpriteStyle());
    }
    const btnCultGrade = document.getElementById('btnToggleCultGrade');
    if (btnCultGrade) {
      btnCultGrade.addEventListener('click', () => StageBridge.toggleCultVisualGrade());
    }
    const guideStrip = document.getElementById('expeditionAutoGuideStrip');
    if (guideStrip) {
      bindInteractivePressGuardV43(guideStrip);
      guideStrip.addEventListener('click', e => {
        const target = resolveInteractiveTargetV43(guideStrip, e);
        const gBtn = target?.closest?.('[data-guide-act]');
        if (gBtn) {
          beginInteractiveActionCommitV43(guideStrip);
          this.handleAutoGuideAction(gBtn.getAttribute('data-guide-act'));
        }
      });
    }
    const btnViewMode = document.getElementById('btnToggleVaultViewMode');
    if (btnViewMode) {
      btnViewMode.addEventListener('click', () => {
        this.vaultViewMode = this.vaultViewMode === 'gallery' ? 'detail' : 'gallery';
        renderInventoryView();
      });
    }
    const btnAutoLock = document.getElementById('btnAutoLockValuables');
    if (btnAutoLock) {
      btnAutoLock.addEventListener('click', () => {
        let lockedNow = 0;
        for (const it of [...Game.bag, ...Game.stash]) {
          if (!it.locked && (it.quality === 'unique' || it.quality === 'set' || it.quality === 'crafted' || it.activeRunewordId)) {
            it.locked = true;
            lockedNow += 1;
          }
        }
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(lockedNow > 0 ? `🔒 已一键锁定保护 ${lockedNow} 件暗金/套装/符语/橙装珍品！` : '所有高阶珍品均已处于🔒保护状态', 'gold');
        renderInventoryView();
      });
    }
    const recentDropsBar = document.getElementById('stageRecentDropsBar');
    if (recentDropsBar) {
      recentDropsBar.addEventListener('click', e => {
        if (getActiveV41LiveSession()) return;
        const btn = (e.target as HTMLElement).closest('[data-beam-inspect]');
        if (!btn) return;
        const targetUid = btn.getAttribute('data-beam-inspect');
        const found = findItemAnywhere(targetUid);
        if (!found) {
          showToast('该战利品已被拆解、融合或不在当前角色行囊/公共箱中', 'info');
          return;
        }
        Game.selectedItemUid = targetUid;
        InventoryWorkspace.syncPaneToSelectedItemIfExternal();
        switchMainTab('inventory');
        renderAll();
        showToast(`已直达检视圣物：【${found.item.identified ? found.item.displayName : '未鉴定的圣物'}】`, 'gold');
      });
    }

    // 顶栏两大折叠抽屉（先驱名册 vs 圣殿引擎/离线）互斥开关
    const rosterDrawer = document.getElementById('rosterCollapseDrawer');
    const engineDrawer = document.getElementById('sanctuaryEngineDrawer');
    document.getElementById('btnToggleRosterDrawer').addEventListener('click', () => {
      const willOpen = rosterDrawer.classList.contains('hidden');
      rosterDrawer.classList.toggle('hidden', !willOpen);
      engineDrawer.classList.add('hidden');
    });
    document.getElementById('btnToggleSanctuaryMenu').addEventListener('click', () => {
      const willOpen = engineDrawer.classList.contains('hidden');
      engineDrawer.classList.toggle('hidden', !willOpen);
      rosterDrawer.classList.add('hidden');
      if (willOpen) renderHud();
    });

    // 切换角色后自动收起名册抽屉，保持视野干净
    document.getElementById('slotSwitcherPills').addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.slot-pill-btn')) rosterDrawer.classList.add('hidden');
    });

    // 战场智能巡航开关、经验衰减自动寻路开关与次级更多折叠抽屉
    document.getElementById('btnToggleAutoCruise').addEventListener('click', () => this.cycleCruiseMode());
    document.getElementById('btnToggleAutoPathfind')?.addEventListener('click', () => this.toggleAutoPathfind());
    document.getElementById('btnToggleMoreExpedition').addEventListener('click', e => {
      const extra = document.getElementById('expeditionExtraDrawer');
      const open = extra.classList.contains('hidden');
      extra.classList.toggle('hidden', !open);
      (e.currentTarget as HTMLElement).textContent = open ? '收起 ▴' : '更多 ▾';
    });

    // 手动点击分支推进后自动清除驻停提示条
    document.getElementById('roguelikeMapGrid').addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.dag-branch-btn')) {
        this.pauseBannerMsg = '';
        this.wavesClearedInCurrentNode = 0;
        this.syncCruiseButtonUI();
      }
    });

    // v101：规则开关、部位/搜索/宝珠交互及独立整仓清空二次确认弹窗
    this.invFilter = 'all';
    const chkAutoId = document.getElementById('chkAutoIdentify');
    if (chkAutoId) {
      chkAutoId.addEventListener('change', e => {
        this.autoIdentifyEnabled = (e.target as HTMLInputElement).checked;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        InventoryWorkspace.syncRulesSummaryBadge();
        showToast(this.autoIdentifyEnabled ? '已开启迪卡·凯恩自动免费辨识' : '已切换为手动辨识鉴定', 'info');
        renderInventoryView();
      });
    }
    const fltBar = document.getElementById('inventoryFilterBar');
    if (fltBar) {
      fltBar.addEventListener('click', e => {
        if (getActiveV41LiveSession()) return;
        const btn = (e.target as HTMLElement).closest('[data-inv-filter]');
        if (!btn) return;
        const nextSlot = (btn.getAttribute('data-inv-filter') || 'all') as any;
        const cid = InventoryWorkspace.getActiveEquipContainer();
        InventoryWorkspace.updateFilterState(cid, prev => ({ ...prev, slot: nextSlot }), true);
      });
    }
    const jwlStripBox = document.getElementById('jewelDrawerStrip');
    if (jwlStripBox) {
      jwlStripBox.addEventListener('click', e => {
        if (getActiveV41LiveSession()) return;
        const fltBtn = (e.target as HTMLElement).closest('[data-jewel-vault-filter]');
        if (fltBtn) {
          (Game as any).jewelVaultFilter = fltBtn.getAttribute('data-jewel-vault-filter') || 'all';
          renderCurrencyDrawer();
          return;
        }
        if ((e.target as HTMLElement).closest('[data-salvage-imperfect-jewels]')) {
          salvageImperfectCustomJewels();
          return;
        }
        if ((e.target as HTMLElement).closest('[data-salvage-rare-jewels]')) {
          salvageUnlockedCustomJewels();
          return;
        }
        const singleSalvBtn = (e.target as HTMLElement).closest('[data-salvage-single-jewel]');
        if (singleSalvBtn) {
          const jUid = singleSalvBtn.getAttribute('data-salvage-single-jewel') || '';
          if (jUid) salvageSingleCustomJewel(jUid);
          return;
        }
        const lockBtn = (e.target as HTMLElement).closest('[data-lock-rare-jewel]');
        if (lockBtn && Array.isArray(Game.drawer.customJewels)) {
          e.stopPropagation();
          const targetUid = lockBtn.getAttribute('data-lock-rare-jewel');
          const foundJ = Game.drawer.customJewels.find((x: { uid: string }) => x && x.uid === targetUid);
          if (foundJ) {
            foundJ.locked = !foundJ.locked;
            if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
              ChronicleRuntime.syncLedgerScopesAndSave();
            }
            renderInventoryView();
          }
          return;
        }
        const selJewelEl = (e.target as HTMLElement).closest('[data-select-jewel]') as HTMLElement | null;
        if (selJewelEl) {
          const ref = selJewelEl.getAttribute('data-select-jewel') || '';
          if (ref) InventoryWorkspace.selectSpecialObject({ kind: 'jewel', ref }, selJewelEl);
        }
      });
    }

    const inpInvSearch = document.querySelector<HTMLInputElement>('#inpInventorySearch');
    if (inpInvSearch) {
      inpInvSearch.addEventListener('compositionstart', () => {
        if (getActiveV41LiveSession()) return;
        InventoryWorkspace.isSearchComposing = true;
      });
      inpInvSearch.addEventListener('compositionend', e => {
        if (getActiveV41LiveSession()) return;
        InventoryWorkspace.isSearchComposing = false;
        const val = (e.target as HTMLInputElement).value || '';
        const cid = InventoryWorkspace.getActiveEquipContainer();
        InventoryWorkspace.updateFilterState(cid, prev => ({ ...prev, searchQuery: val }), true);
      });
      inpInvSearch.addEventListener('input', e => {
        if (getActiveV41LiveSession() || InventoryWorkspace.isSearchComposing) return;
        const val = (e.target as HTMLInputElement).value || '';
        const cid = InventoryWorkspace.getActiveEquipContainer();
        InventoryWorkspace.updateFilterState(cid, prev => ({ ...prev, searchQuery: val }), true);
      });
    }
    const btnClrSearch = document.getElementById('btnClearInvSearch');
    if (btnClrSearch) {
      btnClrSearch.addEventListener('click', () => {
        if (getActiveV41LiveSession()) return;
        // §3.1 清空输入只清关键词，不清除寻猎词缀或其他筛选条件！
        if (inpInvSearch) {
          inpInvSearch.value = '';
          inpInvSearch.focus();
        }
        const cid = InventoryWorkspace.getActiveEquipContainer();
        InventoryWorkspace.updateFilterState(cid, prev => ({ ...prev, searchQuery: '' }), true);
      });
    }
    const chkAutoSortDep = document.querySelector<HTMLInputElement>('#chkAutoSortOnDeposit');
    if (chkAutoSortDep) {
      chkAutoSortDep.addEventListener('change', e => {
        Game.autoSortOnDeposit = (e.target as HTMLInputElement).checked;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        showToast(Game.autoSortOnDeposit ? '已开启【入库自动整理】' : '已关闭入库自动整理', 'info');
      });
    }

    // §6.1 独立深层入口：清空当前共享域整座公共仓库（与搜索、筛选及多选严格隔离）
    const clearModal = document.getElementById('clearStashConfirmModal');
    const clearChk = document.querySelector<HTMLInputElement>('#chkClearStashIncludeLocked');
    const clearSummary = document.getElementById('clearStashSummaryBox');
    const isHighRelicForStashGuard = (it: any) => Boolean(
      it && (it.locked || it.activeRunewordId || it.quality === 'unique' || it.quality === 'set' || it.quality === 'crafted' || getUsedSocketCount(it) > 0)
    );
    let clearFingerprint: string | null = null;
    const getClearStashPlan = () => {
      const realmInfo = getActiveRealmContextInfo();
      const includeProtected = Boolean(clearChk && clearChk.checked);
      const totalCnt = Game.stash.length;
      const kept = includeProtected ? [] : Game.stash.filter(isHighRelicForStashGuard);
      const protectedCnt = includeProtected ? Game.stash.filter(isHighRelicForStashGuard).length : kept.length;
      const targetList = includeProtected ? Game.stash : Game.stash.filter((it: ItemEntity) => !isHighRelicForStashGuard(it));
      const invalid = hasAmbiguousInventoryUids(Game.stash.map((it: ItemEntity) => it?.uid));
      let estGold = 0, estDust = 0, estShard = 0;
      for (const it of targetList) {
        const isHigh = it.quality === 'unique' || it.quality === 'set' || it.quality === 'crafted' || Boolean(it.activeRunewordId);
        estGold += (isHigh ? 950 : 320) + (it.ilvl || 25) * 28;
        estDust += isHigh ? 8 : 4;
        estShard += isHigh ? 4 : 2;
      }
      const fingerprint = JSON.stringify([realmInfo.slotId, realmInfo.realmKey, includeProtected,
        Game.stash.map((it: ItemEntity) => [it.uid, !!it.locked, isHighRelicForStashGuard(it)]), estGold, estDust, estShard]);
      return { realmInfo, includeProtected, totalCnt, protectedCnt, targetList, kept, estGold, estDust, estShard, fingerprint, invalid };
    };
    const updateClearStashPreview = () => {
      if (!clearSummary) return;
      const { realmInfo, includeProtected, totalCnt, protectedCnt, targetList, estGold, estDust, estShard, fingerprint, invalid } = getClearStashPlan();
      clearFingerprint = invalid ? null : fingerprint;
      renderSafeHtml(clearSummary, `
        ${invalid ? '<div class="text-red-300">装备 UID 缺失或重复，禁止清仓。</div>' : ''}
        <div>· 当前作用共享域：<strong class="text-emerald-300">${realmInfo.realmLabel}</strong>（另一共享域完全隔离不受影响）</div>
        <div>· 作用范围：<strong class="text-red-300">整座共享仓库全部 ${totalCnt} 件装备</strong>（与当前搜索词、筛选条件或多选无关）</div>
        <div>· 受保护珍品/已锁装备：<strong class="text-yellow-300">${protectedCnt} 件</strong>（${includeProtected ? '⚠ 已勾选强制一并销毁' : '默认安全保留'}）</div>
        <div>· 本次即将清空销毁：<strong class="${targetList.length > 0 ? 'text-red-300' : 'text-stone-400'}">${targetList.length} 件</strong> · 保留 <strong>${totalCnt - targetList.length} 件</strong></div>
        <div class="pt-1 border-t border-[#2c221c] text-emerald-300">· 预计回收折算：金币 +${estGold.toLocaleString()} · 奥术粉尘 +${estDust} · 铁匠碎块 +${estShard}</div>
      `);
      const confirmBtn = document.querySelector<HTMLButtonElement>('#btnConfirmClearStash');
      if (confirmBtn) confirmBtn.disabled = invalid || targetList.length === 0;
    };
    const closeClearStashModal = (restoreFocus = true) => {
      clearFingerprint = null;
      if (clearModal) clearModal.classList.add('hidden');
      if (restoreFocus) InventoryWorkspace.restoreOverlayFocus();
    };
    this.closeClearStashModalSafe = (restoreFocus = true) => closeClearStashModal(restoreFocus);
    this.openClearStashModalSafe = (triggerEl?: HTMLElement | null) => {
      if (getActiveV41LiveSession()) return;
      if (InventoryWorkspace.rightPane !== 'stash') {
        showToast('仅在共享仓库页签下可进入清空仓库管理', 'warn');
        return;
      }
      if (Game.stash.length === 0) {
        showToast('当前共享域仓库已为空，无需清空', 'info');
        return;
      }
      InventoryWorkspace.closeAllInventoryOverlays(false);
      InventoryWorkspace.rememberTrigger(triggerEl || null);
      if (clearChk) clearChk.checked = false;
      updateClearStashPreview();
      if (clearModal) clearModal.classList.remove('hidden');
    };
    if (clearChk) {
      clearChk.addEventListener('change', () => {
        if (getActiveV41LiveSession()) return;
        updateClearStashPreview();
      });
    }
    document.getElementById('btnCloseClearStashModal')?.addEventListener('click', () => {
      if (getActiveV41LiveSession()) return;
      closeClearStashModal(true);
    });
    document.getElementById('btnCancelClearStash')?.addEventListener('click', () => {
      if (getActiveV41LiveSession()) return;
      closeClearStashModal(true);
    });
    if (clearModal) {
      clearModal.addEventListener('click', ev => {
        if (getActiveV41LiveSession()) return;
        if (ev.target === clearModal) closeClearStashModal();
      });
    }
    document.getElementById('btnConfirmClearStash')?.addEventListener('click', () => {
      if (getActiveV41LiveSession()) return;
      if (!clearFingerprint || !clearModal || clearModal.classList.contains('hidden')) return;
      const { realmInfo, kept, targetList, estGold, estDust, estShard, fingerprint, invalid } = getClearStashPlan();
      if (InventoryWorkspace.rightPane !== 'stash' || invalid || fingerprint !== clearFingerprint) {
        closeClearStashModal();
        showToast('仓库、保护状态或共享域已变化，已取消清仓，请重新预览', 'warn');
        return;
      }
      const cleared = targetList.length;
      for (const it of targetList) {
        if (typeof ChronicleRuntime !== 'undefined') delete ChronicleRuntime.itemsLedger[it.uid];
        if (Game.selectedItemUid === it.uid) Game.selectedItemUid = null;
      }
      closeClearStashModal();
      if (cleared <= 0) {
        showToast('仓库内均为受保护珍品，未清空任何物品', 'info');
        return;
      }
      Game.stash = kept;
      InventoryWorkspace.exitMultiSelect();
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + estGold;
      Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + estDust;
      Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + estShard;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
      SoundFx.socketClink();
      pushLog(`🗑【共享仓库清空 · ${realmInfo.realmLabel}】清理 ${cleared} 件装备（保留 ${kept.length} 件）→ 金币 +${estGold.toLocaleString()}，粉尘 +${estDust}，碎块 +${estShard}`, 'text-amber-300 font-bold');
      showToast(`已清空当前域仓库 ${cleared} 件装备（保留 ${kept.length} 件）→ 金币+${estGold.toLocaleString()} / 粉尘+${estDust} / 碎块+${estShard}`, 'gold');
      renderAll();
    });

    // 原地上下文智能铁匠台事件委托（0切页完成打孔、镶嵌、洗孔、FP洗练、手工精铸与瓦尔腐化！）
    document.getElementById('itemInspectorBox').addEventListener('click', e => {
      if (getActiveV41LiveSession()) return;
      const found = Game.selectedItemUid ? findItemAnywhere(Game.selectedItemUid) : null;
      if (!found) return;
      const host = found.item;
      Game.wsSelectedHostUid = host.uid;

      const autoRwBtn = (e.target as HTMLElement).closest('[data-inline-autofill-rw]');
      if (autoRwBtn) {
        this.executeAutoFillRuneword(host, autoRwBtn.getAttribute('data-inline-autofill-rw'));
        return;
      }
      const inlineJewelBtn = (e.target as HTMLElement).closest('[data-inline-jewel]');
      if (inlineJewelBtn) {
        socketJewelIntoItem(host, inlineJewelBtn.getAttribute('data-inline-jewel'), false);
        renderAll();
        return;
      }
      const runeBtn = (e.target as HTMLElement).closest('[data-inline-rune]');
      if (runeBtn) {
        socketRuneIntoItem(host, runeBtn.getAttribute('data-inline-rune'), false);
        renderAll();
        return;
      }
      const fpBtn = (e.target as HTMLElement).closest('[data-inline-fp]');
      if (fpBtn) {
        runFpCraft(host.uid, fpBtn.getAttribute('data-inline-fp'));
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        return;
      }
      const forgeAct = (e.target as HTMLElement).closest('[data-inline-forge]');
      if (!forgeAct) return;
      const kind = forgeAct.getAttribute('data-inline-forge');
      if (kind === 'cube_socket') {
        Stage6Runtime.executeCubeSocketRoll();
      } else if (kind === 'larzuk_socket') {
        Stage6Runtime.executeLarzukQuestSocket();
      } else if (kind === 'hel_unsocket') {
        unsocketWithHel(host);
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        renderAll();
      } else if (kind === 'upgrade_elite_base') {
        upgradeItemBaseToElite(host.uid);
      } else if (kind === 'corrupt_vaal') {
        corruptWithWorldstone(host.uid);
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
      }
    });
  }
});
