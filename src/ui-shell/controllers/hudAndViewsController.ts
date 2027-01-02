import { patchInteractiveHtmlV43 } from './battleInteractiveDomGuardV43';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import { renderMobilityTimingsV48, syncManeuverButtonV48 } from './mobilityUiV48';
import { renderLiveEnemyDotStatusHtmlV47 } from './v47AllPagesAndStageUi';
import { syncV48TriggerContributionPanelsDom } from './v48TriggerInspectAndContribUi';
import { syncBattleThreatHudStripDomV46 } from './v46ThreatAndAltarUi';
import { renderV41MainWorkshopBench } from './v41MainWorkshopController';
import { renderV41MainInventoryWorkspace } from './v41MainInventoryController';
import { renderV41MainGrailSanctuary } from './v41MainGrailController';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A, evaluateSkillPoolsV4, resolveActiveInheritedTSlotMetaV44,
  resolveNativeSlotManaCostV44, V4_POINT_BUDGET, V4_STATIC_REGISTRY_BUNDLE } from '../../core-sim';
import type { SimBattleWorldV4 } from '../../core-sim/v4/runtime/battleWorld';
import type { ItemEntity } from '../../core-sim/types';
import { hasLiveRealmV42 } from '../../core-sim/v4/hostSession/realmLiveRuntimeV42';
import {
  beltSupplyIntervalForDifficultyV491,
  isAtD0CampMusterV491,
  isValidBeltSupplyProgressV491,
  musterSlotBeltAtCampV491,
} from '../../core-sim/v4/hostSession/beltPersistenceV491';
import type { SpawnedUiEnemyV42 } from '../../core-sim/v4/hostSession/zoneEcologyTypesV42';
import { resolveActionFramesByDomainV43, resolveHeroEffectiveSpeedsV44, resolveCarrierAttackIasPctV43 } from '../../core-sim/v4/runtime/actionTimingRouterV43';
import { canDetonateMineV48, requiredKickOrbs6BV48, resolveAssassinConstructCapLimitV43 } from '../../core-sim/v4/masteries/c6_assassin/assassinHandlers6A6B';
import { evaluate6CFadeStateV46 } from '../../core-sim/v4/masteries/triMasteryStatusHelpersV46';
import { HOTBAR_TO_V4_SLOT } from '../../core-sim/v4/hostSession/v41BridgeCombatProjectionV4';
import {
  extractAuthoritativeShieldSnapshotsV492,
  formatStaticShieldStatusLabelV492,
} from '../../core-sim/v4/runtime/shieldVisualFactsV492';
import { renderBattleTelemetryAndDefeatUiV44, renderTacticsDecisionTelemetryPanelV44 } from './v44BattleTelemetryAndDefeatUi';
import {
  ensureGlobalFocusGuardFlushBoundV43,
  isInteractiveControlFocusedInsideV43,
  markPassiveFocusGuardDeferredV43,
  syncInputValuePreservingFocusV43,
} from './selectDomPreserverV43';
/**
 * Reactive View Reconcilers (`src/ui-shell/controllers/hudAndViewsController.ts`)
 * Driven unidirectionally by `coreSimStore` snapshot updates.
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  MERC_ARCHETYPES, MASTERY_DEFS, getUniqueGrailRarityTier, calcRunewordEquipLevelInfo,
  matchesRunewordBase
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import { coreSimStore } from '../../core-sim/store';
import {
  calcSorcCastFrames, calcSorcFhrFrames, probeNextBp,
  getGrailBonuses, getActiveDifficultySpec, getActiveMercSpec, getActiveDoctrineCode,
  getHeroAggregatedStats, getMercAggregatedStats,
  getActiveMasteryKit, getDynamicGambitLabel, calcMasteryActionFrames,
  Stage6Runtime, MonsterEcologyRuntime, Stage7Runtime,
  ItemProcRuntime, ChronicleRuntime, calcEffectiveUniqueMf,
  calcEnemyEffectiveLightRes, getActiveMasteryKey,
  getHeroXpProgressSnapshot, GAMBIT_PRESET_SPECS, getActiveGambitPresetId,
  getMercBuybackCost, getGambitThresholdMeta,
  getMasteryPluginV2, getPrimaryDoctrineV2, getActiveSlotBranchProfileV4
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { nowMonotonicMs } from '../../core-sim/ports';
import { ProgressiveUiRuntime, Stage9Runtime, refreshAutoEquipButtonsUI, syncHudText } from './ceremonyAndStageUiController';
import { RuinsUxRuntime } from './ruinsUxController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { InventoryWorkspace, hasInventoryUiDeps, registerInventoryUiDeps } from './inventoryWorkspaceController';
import { WorkshopWorkspace, hasWorkshopUiDeps, registerWorkshopUiDeps } from './workshopWorkspaceController';
import { switchMainTabUi, syncWorkshopTabStyles } from './eventRouter';
import { renderV4BuildTelemetryDom } from './v4UiBridgeController';
import { GOTHIC_LOG_RING_CAP_V48 } from '../../render-stage/v48StageRuntimeController';
import { formatGothicTextDangerBannerHtmlV48 } from '../../render-stage/v48StageVfxAndOverlays';
import {
  formatCompactWaveSummaryV42,
  formatEnemyResistanceStatusBadgeV42,
  formatEnemyTimedStatusesHtmlV42,
} from './waypointAndCodexUiV42';
import {
  isCriticalCombatLogV49,
  markActiveUiInteractionV49,
  notifyCriticalUiEventV49,
  requestPassiveUiChannelV49,
  syncStagePowerSaveFreezeOverlayV49,
} from './powerSaveUiSchedulerV49';

export function pushLog(msg: string, cls = 'text-stone-300') {
  const sec = (Game.combat.tick / 25).toFixed(1);
  Game.combat.logs.unshift({ sec, msg, cls });
  while (Game.combat.logs.length > GOTHIC_LOG_RING_CAP_V48) Game.combat.logs.pop();
  if (StageBridge.powerSaveMode) {
    requestPassiveUiChannelV49('combatLogs', isCriticalCombatLogV49(msg, cls));
    return;
  }
  if (Game.activeTab === 'battle') renderCombatLogs(true);
}

export function showToast(text: string, tone = 'info') {
  if (StageBridge.powerSaveMode && (tone === 'error' || tone === 'warn' || tone === 'gold')) {
    notifyCriticalUiEventV49();
  }
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  const borderMap: Record<string, string> = {
    gold: 'border-amber-500/80 bg-amber-950/95 text-amber-100',
    error: 'border-red-500/80 bg-red-950/95 text-red-100',
    warn: 'border-yellow-600/80 bg-stone-900/95 text-yellow-200',
    info: 'border-stone-600 bg-stone-900/95 text-stone-100'
  };
  el.className = `px-3.5 py-2.5 rounded-lg border text-xs shadow-xl transition-opacity duration-300 ${borderMap[tone] || borderMap.info}`;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 2800);
}

import { BAG_CAPACITY_V41 } from '../../core-sim';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

export function qualityCssClass(item: (Pick<ItemEntity, 'quality' | 'activeRunewordId'> & { isMonsterInfrequent?: boolean }) | null | undefined) {
  if (!item) return 'text-stone-400';
  if (item.isMonsterInfrequent) return 'text-lime-300 font-bold';
  if (item.activeRunewordId) return 'q-unique';
  return 'q-' + item.quality;
}

function assassinTimingV48(w: SimBattleWorldV4): string {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === w.build.primaryMasteryId);
  if (!pm || !['6A', '6B', '6C'].includes(pm.masteryId)) return '';
  const deploy = pm.masteryId === '6A';
  const sk = deploy ? pm.slots.P : pm.slots.Q;
  const speeds = resolveHeroEffectiveSpeedsV44(w);
  const kind = sk.components[0].baseKind;
  const frames = resolveActionFramesByDomainV43(sk, speeds, kind);
  const bonus = deploy ? `部署速度 ${speeds.deploySpeedPct}` : `攻速 ${resolveCarrierAttackIasPctV43(speeds, kind)}`;
  return `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200">${esc(sk.label)} ${frames}帧 (${bonus}%)</span>`;
}

function assassinStatusV48(w: SimBattleWorldV4, pools: ReturnType<typeof evaluateSkillPoolsV4>): string {
  const { hero, frame, build } = w;
  if (build.primaryMasteryId === '6A') {
    const mine = pools.activeBranch === 'R';
    const cap = resolveAssassinConstructCapLimitV43(w, mine);
    const count = w.persistentObjects.filter(o => mine ? canDetonateMineV48(w, o) : o.kind === 'sentry' && !o.terminationReason && o.endFrame > frame).length;
    return mine ? `地雷 ${count}/${cap} · ${count ? '可引爆' : '先布雷再引爆'}` : `哨卫 ${count}/${cap} · 超载伤害 +${12 * count}%`;
  }
  if (build.primaryMasteryId === '6B') {
    const missing = requiredKickOrbs6BV48(pools.activeBranch) - hero.secondaryResource;
    const poise = (hero.poise6BDodgeEndFrame ?? 0) - frame;
    return `聚气珠 ${hero.secondaryResource}/6 · 踢击${missing > 0 ? `还差 ${missing} 珠` : '珠数已满足'}${poise > 0 ? ` · 凝神 ${(poise / 25).toFixed(1)} 秒` : ''}`;
  }
  if (build.primaryMasteryId !== '6C') return '';
  const clones = hero.shadowClonesV46;
  const fade = evaluate6CFadeStateV46(w, pools, 0).active;
  return `分身 ${clones && clones.endFrame > frame ? clones.count : 0} · 影散${fade ? '生效' : '未生效'}`;
}

export function renderHud(passive = false) {
  const v41Hud = getActiveV41LiveSession();
  const curBagLen = v41Hud ? v41Hud.getSession().inventory.length : Game.bag.length;
  const curBagCap = v41Hud ? BAG_CAPACITY_V41 : (typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : BAG_CAPACITY_V41);
  const bagCntGlobal = document.getElementById('bagCountLabel');
  if (bagCntGlobal) bagCntGlobal.textContent = String(curBagLen);
  const bagMaxGlobal = document.getElementById('bagMaxCapLabel');
  if (bagMaxGlobal) bagMaxGlobal.textContent = String(curBagCap);
  const st = getHeroAggregatedStats();

  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0] || { lvl: 1, depth: 0, act: 1, type: 'camp' };
  const tzUnlockedHud = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.isTerrorZoneUnlockedForSlot() : false;
  const hellOathHud = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveHellTormentSpec() : { tier: 0, short: '标准地狱', tzCap: 96 };
  const diffSpecHud = getActiveDifficultySpec();
  const tzCapHud = diffSpecHud.id === 'hell' ? (hellOathHud.tzCap || 96) : (diffSpecHud.id === 'nightmare' ? 74 : 45);
  const tzAct = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.activeTerrorAct : 1;
  const inTz = tzUnlockedHud && (node.depth || 0) > 0 && ((node.act || 1) === tzAct || node.type === 'tz');
  const effZoneLvl = (st.heroLevel && inTz) ? Math.min(tzCapHud, Math.max(node.lvl, st.heroLevel + 2)) : node.lvl;
  const isCampNode = node.type === 'camp' || (node.depth || 0) === 0;
  const rawXpEff = (!isCampNode && typeof ChronicleRuntime !== 'undefined')
    ? ChronicleRuntime.calcLevelXpEfficiency(st.heroLevel || 1, effZoneLvl)
    : 1.0;
  const xpEffPct = Math.round(rawXpEff * 100);
  const hasHeroHud = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.hasActiveCharacter();
  const xpSnapHud = getHeroXpProgressSnapshot();
  const hudLvlBadge = document.getElementById('hudHeroLevelBadge');
  const hudXpMini = document.getElementById('hudHeroXpMiniBar');
  if (hudLvlBadge) {
    if (!hasHeroHud) {
      hudLvlBadge.textContent = '待建号';
      hudLvlBadge.title = '点击【🔥 选人】创建先驱角色';
    } else if (xpSnapHud.isMaxLevel) {
      hudLvlBadge.textContent = 'Lv.99 MAX';
      hudLvlBadge.title = '★已登顶庇护所 Lv.99 天梯满级巅峰！';
    } else {
      hudLvlBadge.textContent = `Lv.${xpSnapHud.level} · ${Math.floor(xpSnapHud.pct)}%`;
      hudLvlBadge.title = `升级经验: ${xpSnapHud.curXp.toLocaleString()} / ${xpSnapHud.reqXp.toLocaleString()} (${xpSnapHud.pct}%) · 还差 ${xpSnapHud.remainXp.toLocaleString()}${xpSnapHud.estWavesToLevel ? ` · 约 ~${xpSnapHud.estWavesToLevel} 波升级` : ''} · 下一境界: ${xpSnapHud.nextMilestone.label}`;
    }
  }
  if (hudXpMini) {
    hudXpMini.style.width = `${hasHeroHud ? xpSnapHud.barWidthPct : 0}%`;
  }
  const hudTz = document.getElementById('hudTzBadge');
  if (hudTz) {
    const xpTag = isCampNode
      ? '营地休整'
      : (xpEffPct <= 0 ? '⛔碾压·经验0%' : (xpEffPct < 75 ? `⚠越级·经验${xpEffPct}%` : `经验${xpEffPct}%`));
    const oathSuffix = (diffSpecHud.id === 'hell' && hellOathHud.tier > 0) ? ` · ${hellOathHud.short}` : '';
    hudTz.textContent = `${inTz ? `⚡TZ·第${tzAct}幕` : `区域`} Lv.${effZoneLvl} · ${xpTag} · ${Game.playersCount || 1}PP${oathSuffix}`;
    hudTz.className = (!isCampNode && xpEffPct <= 0)
      ? 'text-[11px] px-1.5 py-0.2 bg-red-950 border border-red-500 text-red-200 font-bold mono-num'
      : (!isCampNode && xpEffPct < 75)
        ? 'text-[11px] px-1.5 py-0.2 bg-amber-950 border border-amber-500 text-amber-200 font-semibold mono-num'
        : inTz
          ? 'text-[11px] px-1.5 py-0.2 bg-purple-950 border border-purple-400 text-purple-200 font-bold mono-num'
          : 'text-[11px] px-1.5 py-0.2 bg-[#1e1a16] border border-[#4a3e31] text-[#b8a58b] mono-num';
  }

  const engineDrawerEl = document.getElementById('sanctuaryEngineDrawer');
  const engineDrawerHidden = Boolean(engineDrawerEl?.classList.contains('hidden'));
  const bpEl = document.getElementById('hudBreakpoints');
  if (bpEl && (!passive || !engineDrawerHidden)) {
    const castBp = probeNextBp(st.faster_cast_rate, (v: number) => calcSorcCastFrames(v, false));
    const lightBp = probeNextBp(st.faster_cast_rate, (v: number) => calcSorcCastFrames(v, true));
    const fhrBp = probeNextBp(st.faster_hit_recovery, (v: number) => calcSorcFhrFrames(v));
    const effMf = calcEffectiveUniqueMf(st.magic_find);
    const mKeyHud = getActiveMasteryKey();
    const kitHud = getActiveMasteryKit();
    const mDefHud = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[mKeyHud]) ? MASTERY_DEFS[mKeyHud] : { short: '法师', name: '元素法师' };
    const live = mKeyHud === 'shadow_assassin' && v41Hud ? ChronicleRuntime?.v4Session?.getLiveWorld?.() : null;
    const assassinTiming = live && live.build.primaryMasteryId === v41Hud?.getSession().build.primaryMasteryId ? assassinTimingV48(live) : '';
    const primaryBpPill = assassinTiming || (mKeyHud === 'storm_sorcery'
      ? (kitHud.doctrine === 'B'
        ? `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="凛冬陨火标准冰火FCR档位：9/20/37/63/105/200">冰火施法 ${castBp.curF}帧 (${st.faster_cast_rate}%${castBp.nextVal ? ` · 差${castBp.diff}%升档` : ' · 200满档'})</span>`
        : `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="雷暴闪电系独立FCR档位：7/15/23/35/52/78/117/194">闪电 ${lightBp.curF}帧 (${st.faster_cast_rate}%${lightBp.nextVal ? ` · 下档${lightBp.nextVal}%` : ' · 满档'})</span>`)
      : (kitHud.isMartial
          ? `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="${mDefHud.name}当前近战/弓标攻击帧数（受 IAS 攻速折算）">${kitHud.isShapeshift ? '狼熊攻速' : `${mDefHud.short}攻速`} ${calcMasteryActionFrames('chain_light', st)}帧 (IAS ${st.increased_attack_speed || 0}%)</span>`
          : `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="${mDefHud.name}专属施法动作档位">${mDefHud.short}施法 ${calcMasteryActionFrames('chain_light', st)}帧 (FCR ${st.faster_cast_rate || 0}%)</span>`));
    patchInteractiveHtmlV43(bpEl, `
      ${primaryBpPill}
      <span class="flex flex-wrap gap-x-3 gap-y-1 px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200">
        ${renderMobilityTimingsV48(st)}
      </span>
      <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-emerald-200" title="快速打击恢复档位：5/9/14/20/30/42/60/86/142">
        FHR ${fhrBp.curF}帧 (${st.faster_hit_recovery}%)
      </span>
      <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-yellow-200">
        MF ${st.magic_find}% (暗金有效+${effMf}%)
      </span>
    `);
  }
  syncStagePowerSaveFreezeOverlayV49();

  const m = Game.drawer.materials;
  const stripEl = document.getElementById('hudCurrencyStrip');
  if (stripEl && !v41Hud) {
    patchInteractiveHtmlV43(stripEl, `
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-yellow-300">金币 ${(m.gold || 0).toLocaleString()}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-sky-300">粉尘 ${m.arcane_dust || 0}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-amber-300">碎块 ${m.blacksmith_shard || 0}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-red-900/60 q-corrupt">世界石 ${m.worldstone_shard || 0}</span>
      <span class="hidden sm:inline px-2 py-0.5 rounded bg-stone-900 border border-purple-900/60 q-fused">余烬 ${m.eternal_ember || 0}</span>
    `);
  }
}

export function beltInBattle(): boolean {
  const c = Game.combat;
  return Boolean((!c.inRestPhase && c.enemies?.some((e: any) => e?.hp > 0)) || hasLiveRealmV42());
}

export function canFreeRefillBeltAtCampUi(): boolean {
  if (beltInBattle()) return false;
  if (!ChronicleRuntime.initialized || !ChronicleRuntime.hasActiveCharacter?.()) return false;
  const sl = ChronicleRuntime.getActiveSlot?.();
  return isAtD0CampMusterV491(sl, ChronicleRuntime.getCurrentDagNode?.());
}

export function tryFreeRefillBeltAtCampUi(): boolean {
  if (!canFreeRefillBeltAtCampUi()) return false;
  const sl = ChronicleRuntime.getActiveSlot?.();
  musterSlotBeltAtCampV491(sl, Game.combat);
  ChronicleRuntime.syncLedgerScopesAndSave?.();
  return true;
}

export function renderBattleDynamic(passive = false) {
  if (Game.activeTab !== 'battle') return;
  if (StageBridge.isBattleStageStaticIdle?.() ?? Game.paused) StageBridge.invalidateBattleFrame();
  (Game as any)._lastBgHudSyncMsV43 = nowMonotonicMs();
  const c = Game.combat;
  const heroStats = getHeroAggregatedStats();
  const mercStats = getMercAggregatedStats();

  syncHudText('tickCounterBadge', `战斗时间 ${(c.tick / 25).toFixed(1)} 秒`);
  const v41Bat = getActiveV41LiveSession();
  const liveBagItems = v41Bat ? v41Bat.getSession().inventory : Game.bag;
  syncHudText('expeditionBagCount', String(liveBagItems.length));
  if (v41Bat) {
    const locked = liveBagItems.reduce((count: number, item: { locked?: boolean }) => count + Number(Boolean(item.locked)), 0);
    syncHudText('lockboxCountHud', `${locked}件`);
    syncHudText('dirtyBagCountHud', `${liveBagItems.length - locked}件`);
  }
  if (typeof refreshAutoEquipButtonsUI === 'function') refreshAutoEquipButtonsUI();
  const bGamBar = document.getElementById('battleGambitQuickBar');
  if (bGamBar) {
    const curPreset = getActiveGambitPresetId();
    bGamBar.querySelectorAll<HTMLElement>('[data-gambit-preset]').forEach((btn) => {
      const on = btn.getAttribute('data-gambit-preset') === curPreset;
      const nextClass = on
        ? 'px-1.5 py-0.5 rounded bg-amber-900/75 text-amber-100 font-bold transition'
        : 'px-1.5 py-0.5 rounded text-stone-400 hover:text-amber-200 transition';
      if (btn.className !== nextClass) btn.className = nextClass;
    });
  }
  syncHudText('potCountRejuv', `${c.belt.rejuv}/4`);
  syncHudText('potCountHeal', `${c.belt.heal}/4`);
  syncHudText('potCountMana', `${c.belt.mana}/4`);
  const fighting = beltInBattle();
  const atCampMuster = canFreeRefillBeltAtCampUi();
  const full = c.belt.rejuv === 4 && c.belt.heal === 4 && c.belt.mana === 4;
  const beltSlot = ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot?.() : null;
  const diffIdHud = typeof beltSlot?.difficulty === 'string' ? beltSlot.difficulty : getActiveDifficultySpec()?.id;
  const supplyInterval = beltSupplyIntervalForDifficultyV491(diffIdHud);
  const rawProg = beltSlot?.beltSupplyWaveProgress;
  const supplyRem = isValidBeltSupplyProgressV491(rawProg)
    ? (rawProg.interval === supplyInterval
      ? rawProg.remainder
      : Math.min(supplyInterval - 1, Math.max(0, Math.floor((rawProg.remainder * supplyInterval) / rawProg.interval))))
    : 0;
  const wavesToSupply = Math.max(1, supplyInterval - supplyRem);
  const supplyCountdownZh = `再清 ${wavesToSupply} 波：红+1 蓝+1`;
  const supply = hasLiveRealmV42() ? '秘境按返回地整备' : supplyCountdownZh;
  for (const id of ['btnRefillBelt', 'btnDrawerRefill']) {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    if (!button) continue;
    const disabled = fighting || !atCampMuster || full;
    if (button.disabled !== disabled) button.disabled = disabled;
    const remAttr = String(wavesToSupply);
    if (button.getAttribute?.('data-belt-supply-rem') !== remAttr) {
      button.setAttribute?.('data-belt-supply-rem', remAttr);
    }
    syncHudText(id, fighting ? supply : !atCampMuster ? `${supplyCountdownZh}（回营补满）` : full ? '已补满' : '免费补满');
  }

  const buyCostHud = getMercBuybackCost(heroStats.heroLevel || 1);
  if (typeof Stage9Runtime !== 'undefined') Stage9Runtime.updateDockVitals(buyCostHud);
  const recent: readonly { tick: number; dmg: number; heroDmg?: number; mercDmg?: number }[] = c.recentDmgWindow;
  const windowDmg = recent.reduce((s, x) => s + (x.dmg || 0), 0);
  const winHeroDmg = recent.reduce((s, x) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMercDmg = recent.reduce((s, x) => s + (x.mercDmg || 0), 0);
  const spanSec = recent.length > 0
    ? Math.max(1, Math.min(5, ((c.tick - recent[0].tick) + 12) / 25))
    : 5;
  const dps = windowDmg > 0 ? Math.round(windowDmg / spanSec) : Math.max(0, Number(c.liveTotalDps || 0));
  const heroDps = windowDmg > 0 ? Math.round(winHeroDmg / spanSec) : Math.max(0, Number(c.liveHeroDps || 0));
  const mercDps = windowDmg > 0 ? Math.round(winMercDmg / spanSec) : Math.max(0, Number(c.liveMercDps || 0));
  syncHudText('dpsReadout', dps > 0
    ? `当前秒伤 DPS: ${dps.toLocaleString()} (主角 ${heroDps.toLocaleString()} · 随从 ${mercDps.toLocaleString()})`
    : '当前秒伤 DPS: 0');
  syncHudText('battleHeaderDpsBadge', `⚔ 实时秒伤 ${dps.toLocaleString()} DPS`);

  // 女巫帧动作卡片 + 舞台底栏单行紧凑生命/法力/随从/波次同步
  const hHpPct = Math.max(0, Math.min(100, Math.round((c.hero.hp / Math.max(1, c.hero.maxHp)) * 100)));
  const hMpPct = Math.max(0, Math.min(100, Math.round((c.hero.mana / Math.max(1, c.hero.maxMana)) * 100)));
  const mHpPctCompact = c.merc.hp <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100)));
  // 保留技能按钮节点，避免战斗刷新打断点击。
  const v41BuildNow = v41Bat?.getSession().build;
  const poolsTac = v41BuildNow ? evaluateSkillPoolsV4(v41BuildNow) : null;
  const world = ChronicleRuntime?.v4Session?.getLiveWorld?.();
  const tacStrip = document.getElementById('tacticalActiveSkillStrip');
  if (tacStrip) {
    const kitNow = getActiveMasteryKit();
    const mountedOskTac = heroStats.mounted_oskill_v2 || null;
    const availOskTac = Array.isArray(heroStats.available_oskills_v2) ? heroStats.available_oskills_v2 : [];
    const blockedOskTac = !mountedOskTac ? availOskTac.find((x: any) => !x.eligibleToActivate) : null;
    const skOrder: Array<[string, string]> = [
      ['curse_lr', '5'],
      ['static_field', '6'],
      ['chain_light', '7'],
      ['light_bolt', '8']
    ];
    const liveFrameNow = world?.frame ?? c.tick ?? 0;
    const mastery = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === v41BuildNow?.primaryMasteryId);
    const has2ASac = Boolean(v41BuildNow?.activeSlotReplacements?.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A));
    const inhTMeta = !has2ASac && v41BuildNow ? resolveActiveInheritedTSlotMetaV44(v41BuildNow) : undefined;
    const tReplaceDisplay = has2ASac
      ? { nameZh: '骸骨献祭', tagZh: '献祭' }
      : inhTMeta
        ? { nameZh: inhTMeta.label, tagZh: '传承' }
        : null;
    const oskSig = mountedOskTac
      ? `osk:${mountedOskTac.oskillId}:${mountedOskTac.effectiveSkillLevel}`
      : (blockedOskTac ? `blk:${blockedOskTac.oskillId}:${blockedOskTac.ineligibleReason}` : 'osk:none');
    const kitSig = `${getActiveMasteryKey()}:${kitNow.doctrine || 'A'}:${oskSig}:${tReplaceDisplay ? `${tReplaceDisplay.tagZh}:${tReplaceDisplay.nameZh}` : 't:orig'}`;
    if (tacStrip.getAttribute('data-kit-sig') !== kitSig || !tacStrip.querySelector('[data-tactical-dash]') || !tacStrip.querySelector('[data-manual-oskill]')) {
      tacStrip.setAttribute('data-kit-sig', kitSig);
      const btnsHtml = skOrder.map(([k]) => kitNow.skills?.[k]
        ? `<button type="button" data-manual-skill="${k}"></button>` : '').join('');
      const oskTitle = mountedOskTac
        ? `快捷键 9 / F5：第 5 主动槽【${mountedOskTac.spec.name}】实战 Lv.${mountedOskTac.effectiveSkillLevel}（来源：${mountedOskTac.sourceItemName}${mountedOskTac.requiresWeaponSwapCast ? ` · 副手切手 ${mountedOskTac.swapFramePenalty} 帧` : ''} · 自动规则：${mountedOskTac.spec.defaultGambitRuleDesc}）`
        : (blockedOskTac
          ? `🔒 暂时无法切换武器施放【${blockedOskTac.spec.name}】：${blockedOskTac.ineligibleReason}`
          : '第 5 主动槽：穿戴能提供跨职业技能的装备后，在角色页的自动战术面板选择技能');
      patchInteractiveHtmlV43(tacStrip, `
        <div class="flex flex-wrap items-center gap-1">
          <span class="text-[10px] text-[#8f7f68] mr-0.5">手动施放：</span>
          ${btnsHtml}
          <button type="button" data-manual-oskill="1"></button>
        </div>
        <button type="button" data-tactical-dash="1" aria-keyshortcuts="F Q"></button>
      `, true);
      const osk = tacStrip.querySelector<HTMLButtonElement>('[data-manual-oskill="1"]');
      if (osk) osk.title = oskTitle;
    }
    for (const [k, hk] of skOrder) {
      const skObj = kitNow.skills?.[k];
      const btnEl = tacStrip.querySelector<HTMLButtonElement>(`[data-manual-skill="${k}"]`);
      if (!btnEl || !skObj) continue;
      const isCastingThis = c.hero.state === 'casting' && c.hero.skillKind === k;
      const isQueuedThis = c.queuedManualSkill === k;
      const isReplaced5 = hk === '5' && tReplaceDisplay !== null;
      const v4Slot = HOTBAR_TO_V4_SLOT[k as keyof typeof HOTBAR_TO_V4_SLOT];
      const locked = poolsTac && !poolsTac.slotUnlocked[v4Slot];
      const name = isReplaced5 ? tReplaceDisplay.nameZh : skObj.name;
      const mana = v4Slot === 'T' && inhTMeta ? inhTMeta.manaCost
        : mastery && poolsTac && v41BuildNow && world?.build.primaryMasteryId === mastery.masteryId
          ? resolveNativeSlotManaCostV44({ build: v41BuildNow, hero: world.hero }, v4Slot, mastery.slots[v4Slot], poolsTac)
          : skObj.mana ?? 0;
      const reqPts = V4_POINT_BUDGET.slotUnlockHardPoints[v4Slot];
      const pulse = c.instantSkillPulseV48;
      const isInstantPulsing = Boolean(pulse && pulse.skKey === k && liveFrameNow < pulse.untilFrame);
      if ((btnEl.getAttribute('data-instant-pulse') === '1') !== isInstantPulsing) {
        if (isInstantPulsing) btnEl.setAttribute('data-instant-pulse', '1');
        else btnEl.removeAttribute('data-instant-pulse');
      }
      if ((btnEl.getAttribute('data-slot-locked') === '1') !== Boolean(locked)) {
        if (locked) btnEl.setAttribute('data-slot-locked', '1');
        else btnEl.removeAttribute('data-slot-locked');
      }
      const title = locked
        ? `【${name}】主专精再投入 ${reqPts - poolsTac.totalPrimaryHard} 点解锁`
        : `快捷键 ${hk} / F${Number(hk) - 4}：优先施放【${name}】（法力 ${mana}）`;
      if (btnEl.title !== title) btnEl.title = title;
      const nextCls = `px-2 py-0.5 rounded border transition cursor-pointer select-none ${locked
        ? 'bg-[#12100d] border-dashed border-[#3a3024] text-[#7c7060] opacity-80'
        : (isCastingThis || isQueuedThis || isInstantPulsing)
        ? 'bg-amber-900/90 border-amber-300 text-amber-100 font-bold'
        : isReplaced5
          ? 'bg-sky-950/75 hover:bg-sky-900/80 border-sky-500/75 text-sky-100 font-semibold'
          : 'bg-[#15120e] hover:bg-[#211b14] border-[#423525] text-[#d6c5a9]'}`;
      if (btnEl.className !== nextCls) btnEl.className = nextCls;
      const bodyTxt = locked
        ? `${name} 🔒(${poolsTac.totalPrimaryHard}/${reqPts}点)`
        : isReplaced5
        ? `✦${name}·${tReplaceDisplay.tagZh}`
        : name;
      const sig = `${hk}|${bodyTxt}`;
      if (btnEl.getAttribute('data-lbl-sig') !== sig) {
        btnEl.setAttribute('data-lbl-sig', sig);
        const hintEl = document.createElement('span');
        hintEl.className = 'pd-kb-hint';
        hintEl.textContent = `[${hk}] `;
        const lblEl = document.createElement('span');
        lblEl.textContent = bodyTxt;
        btnEl.replaceChildren(hintEl, lblEl);
      }
    }
    const oskBtnEl = tacStrip.querySelector<HTMLButtonElement>('[data-manual-oskill="1"]');
    if (oskBtnEl) {
      let oskLbl = '[9] 空';
      let oskCls = 'px-1.5 py-0.5 rounded border transition cursor-pointer select-none bg-[#100e0c] border-dashed border-[#332a20] text-[#786d5d] text-[11px] opacity-85';
      if (mountedOskTac) {
        const oid = mountedOskTac.oskillId;
        const shortN = mountedOskTac.spec.name.split(' ')[0];
        let stateSuffix = mountedOskTac.requiresWeaponSwapCast ? '·切4F' : '';
        let activeGlow = false;
        if (oid === 'oskill_battle_orders' && heroStats.battle_orders_pct > 0) {
          stateSuffix = `·${Math.ceil((c.oskillBoSnapshot.expiresAt - c.tick) / 25)}s`;
          activeGlow = true;
        } else if (oid === 'oskill_inquisitor_seal' && (c.inquisitorSealTicks || 0) > 0) {
          stateSuffix = `·阵${Math.ceil(c.inquisitorSealTicks / 25)}s`;
          activeGlow = true;
        } else if (oid === 'oskill_ancient_grizzly' && c.oskillGrizzlyAlive) {
          stateSuffix = '·🐻驻场';
          activeGlow = true;
        } else if (mountedOskTac.spec.isChargeBased) {
          stateSuffix = `·${mountedOskTac.curCharges ?? 0}发`;
        }
        oskLbl = `[9] ★${shortN} Lv.${mountedOskTac.effectiveSkillLevel}${stateSuffix}`;
        oskCls = `px-2 py-0.5 rounded border transition cursor-pointer select-none ${activeGlow
          ? 'bg-teal-950/90 border-teal-400 text-teal-100 font-bold'
          : 'bg-[#1b160e] hover:bg-[#282012] border-amber-500/75 text-amber-200 font-semibold'}`;
      } else if (blockedOskTac) {
        const shortBlk = blockedOskTac.spec.name.split(' ')[0];
        oskLbl = `[9] 🔒${shortBlk}(受限)`;
        oskCls = 'px-2 py-0.5 rounded border transition cursor-pointer select-none bg-red-950/45 border-red-800/65 text-red-300/90';
      }
      if (oskBtnEl.textContent !== oskLbl) oskBtnEl.textContent = oskLbl;
      if (oskBtnEl.className !== oskCls) oskBtnEl.className = oskCls;
    }
    const dashBtnEl = tacStrip.querySelector<HTMLButtonElement>('[data-tactical-dash="1"]');
    if (dashBtnEl) syncManeuverButtonV48(dashBtnEl, c, heroStats);
  }

  const chpBar = document.getElementById('compactHeroHpBar');
  const chpTxt = document.getElementById('compactHeroHpText');
  const cmpBar = document.getElementById('compactHeroMpBar');
  const cmpTxt = document.getElementById('compactHeroMpText');
  const cmPill = document.getElementById('compactMercHpPill');
  const cwSum = document.getElementById('compactWaveSummary');
  if (chpBar) chpBar.style.width = `${hHpPct}%`;
  if (chpTxt) chpTxt.textContent = `${Math.max(0, Math.round(c.hero.hp))}`;
  if (cmpBar) cmpBar.style.width = `${hMpPct}%`;
  if (cmpTxt) cmpTxt.textContent = `${Math.max(0, Math.round(c.hero.mana))}`;
  const shieldHudLbl = formatStaticShieldStatusLabelV492(
    extractAuthoritativeShieldSnapshotsV492({ world, combat: c, heroStats }),
  );
  for (const shElId of ['compactHeroShieldBadge', 'stagePowerSaveShieldStatus']) {
    const shEl = document.getElementById(shElId);
    if (!shEl) continue;
    shEl.classList.toggle('hidden', !shieldHudLbl);
    if (shieldHudLbl && shEl.textContent !== shieldHudLbl) shEl.textContent = shieldHudLbl;
  }
  syncBattleThreatHudStripDomV46();
  const xpSnapBat = getHeroXpProgressSnapshot();
  const cLvlEl = document.getElementById('compactHeroLvlLabel');
  const cXpBarEl = document.getElementById('compactHeroXpBar');
  const cXpTxtEl = document.getElementById('compactHeroXpText');
  const xpStripBtn = document.getElementById('battleHeroXpStrip');
  const fmtShortXp = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : (n >= 10_000 ? `${(n / 1_000).toFixed(1)}K` : n.toLocaleString());
  if (cLvlEl) cLvlEl.textContent = `Lv.${xpSnapBat.level}`;
  if (cXpBarEl) cXpBarEl.style.width = `${xpSnapBat.barWidthPct}%`;
  if (cXpTxtEl) {
    if (xpSnapBat.isMaxLevel) {
      cXpTxtEl.textContent = '★满级 MAX';
      cXpTxtEl.className = 'text-[11px] text-emerald-300 font-bold';
    } else if (xpSnapBat.xpPenaltyState === 'zero_cliff') {
      cXpTxtEl.textContent = `${xpSnapBat.pct}% · ⛔低级图0%经验`;
      cXpTxtEl.className = 'text-[11px] text-red-300 font-bold';
    } else {
      cXpTxtEl.textContent = `${xpSnapBat.pct}% (差${fmtShortXp(xpSnapBat.remainXp)}${xpSnapBat.estWavesToLevel ? `·~${xpSnapBat.estWavesToLevel}波` : ''})`;
      cXpTxtEl.className = 'text-[11px] text-amber-200';
    }
  }
  if (xpStripBtn) {
    xpStripBtn.title = xpSnapBat.isMaxLevel
      ? '★已达 Lv.99 满级巅峰（点击查看角色面板）'
      : `Lv.${xpSnapBat.level} → Lv.${xpSnapBat.nextLevel} 经验: ${xpSnapBat.curXp.toLocaleString()} / ${xpSnapBat.reqXp.toLocaleString()} (${xpSnapBat.pct}%) · 还差 ${xpSnapBat.remainXp.toLocaleString()} 经验${xpSnapBat.estWavesToLevel ? ` · 当前效率 ${xpSnapBat.xpEffPct}% 预计约 ~${xpSnapBat.estWavesToLevel} 波升级` : (xpSnapBat.isCamp ? ' · 当前在营地休整' : ' · 当前怪物等级过低经验为0%，请推进下一幕或开启恐怖地带')}（点击打开 [C] 角色面板）`;
  }
  if (cmPill) {
    const mSpecCur = getActiveMercSpec();
    const mStanceCur = mSpecCur.stances.find((s: readonly string[]) => s[0] === mercStats.aura) || mSpecCur.stances[0];
    const eqMercWep = Game.equipped.merc_weapon;
    const rwTag = eqMercWep && eqMercWep.activeRunewordId
      ? `·${(RUNEWORDS.find(r => r.id === eqMercWep.activeRunewordId)?.name || '').replace(/\s*\(.*?\)/, '')}`
      : '';
    const qDrw = document.getElementById('compactMercQuickDrawer');
    const arrow = (qDrw && !qDrw.classList.contains('hidden')) ? '▴' : '▾';
    cmPill.textContent = c.merc.hp <= 0
      ? `🛡 ${mSpecCur.shortTab} 重整(${(c.merc.reviveTicks / 25).toFixed(0)}s) ${arrow}`
      : `🛡 ${mSpecCur.shortTab}[${mStanceCur[1]}${rwTag}${c.merc.skillName && c.merc.skillName.startsWith('★') ? '·' + c.merc.skillName : ''}] ${mHpPctCompact}% ${arrow}`;
    cmPill.className = c.merc.hp <= 0
      ? 'text-[11px] px-2 py-0.5 rounded bg-red-950/85 hover:bg-red-900/80 border border-red-600/70 text-red-200 transition cursor-pointer'
      : 'text-[11px] px-2 py-0.5 rounded bg-[#141813] hover:bg-[#1c241a] border border-[#384d33] text-emerald-300 transition cursor-pointer';
  }
  const quickBuyBtn = document.getElementById('btnQuickBuybackMerc');
  if (quickBuyBtn) {
    if (c.merc.hp <= 0) {
      quickBuyBtn.classList.remove('hidden');
      quickBuyBtn.textContent = `🪙 买活(${buyCostHud.toLocaleString()}金)`;
    } else {
      quickBuyBtn.classList.add('hidden');
    }
  }
  const mercQDrawer = document.getElementById('compactMercQuickDrawer');
  if (mercQDrawer && !mercQDrawer.classList.contains('hidden')) {
    const mSpecQ = getActiveMercSpec();
    const mWepIt = Game.equipped.merc_weapon;
    const mHlmIt = Game.equipped.merc_helm;
    const mArmIt = Game.equipped.merc_armor;
    const buyCost = Math.min(50000, 350 + (heroStats.heroLevel || 1) * 180);
    const wepAllowedNames: Record<string, string> = { act1_rogue: '弓/重弩/投枪', act2_desert: '长柄/投枪', act3_ironwolf: '剑/法杖/权杖+盾球', act5_barbarian: '剑/斧/锤' };
    patchInteractiveHtmlV43(mercQDrawer, `
      <div class="p-2.5 rounded-lg bg-[#110f0c] border border-[#362e23] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[#c7b38e] font-semibold">切换佣兵:</span>
            ${Object.values(MERC_ARCHETYPES).map(ma => `
              <button type="button" data-merc-type="${ma.id}" class="px-2 py-0.5 rounded border transition ${Game.mercType === ma.id ? 'ruin-btn-ember font-bold' : 'ruin-btn text-[11px]'}" title="${ma.name} · 适配武器: ${wepAllowedNames[ma.id]}（切换时不兼容武器自动安全退回公共大箱子，头甲直接保留）">
                ${ma.shortTab}(${wepAllowedNames[ma.id]})
              </button>
            `).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-stone-400 text-[11px]">姿态:</span>
            ${mSpecQ.stances.map(([k, lbl, tip]: readonly string[]) => `
              <button type="button" data-merc-aura="${k}" title="${tip}" class="merc-aura-btn px-2 py-0.5 rounded border text-[11px] ${mercStats.aura === k ? 'bg-emerald-950 border-emerald-500 text-emerald-100 font-bold' : 'bg-stone-950 border-stone-700 text-stone-400 hover:text-stone-200'}">${lbl}</button>
            `).join('')}
            ${c.merc.hp <= 0 ? `<button type="button" data-merc-buyback="1" class="ml-1 px-2 py-0.5 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold">立即买活(${buyCost}金)</button>` : ''}
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-stone-400">随从装备:</span>
            ${([[mWepIt, '武', `空(${wepAllowedNames[mSpecQ.id]})`], [mHlmIt, '头', '空'], [mArmIt, '甲', '空']] as const).map(([item, label, empty]) =>
              `<button type="button" data-merc-goto-equip="${esc(item?.uid)}" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 ${esc(qualityCssClass(item))}">${label}: ${esc(item?.displayName ?? empty)}</button>`
            ).join('')}
          </div>
          <span class="text-[10px] text-[#968977]">切佣兵时头甲原位保留，不兼容武器自动存入公共大箱子</span>
        </div>
      </div>
    `);
  }
  if (cwSum) {
    const slWave = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot?.() : null;
    const currWave = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getCurrentDagNode?.() : null;
    const oathWave = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveHellTormentSpec?.(slWave) : null;
    cwSum.textContent = formatCompactWaveSummaryV42({
      sl: slWave,
      curr: currWave,
      combat: c,
      tormentTier: oathWave?.tier ?? 0,
      activeSpecialEncounter: typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.activeSpecialEncounter : null,
      wavesClearedInNode: typeof RuinsUxRuntime !== 'undefined' ? Number(RuinsUxRuntime.wavesClearedInCurrentNode || 0) : 0,
    });
  }
  const detailsDrawerEl = document.getElementById('battleDetailsDrawer');
  const detailsDrawerHidden = Boolean(detailsDrawerEl?.classList.contains('hidden'));
  const curDrawerWaveSig = `${c.activeWaveV42?.waveId ?? ''}:${c.enemies?.length ?? 0}:${c.enemies?.[0]?.id ?? ''}`;
  const drawerWaveChanged = (c as any)._lastDrawerWaveSigV48 !== curDrawerWaveSig;
  const skipHiddenDrawerCards = passive
    && detailsDrawerHidden
    && (Boolean(StageBridge.powerSaveMode) || (!drawerWaveChanged && (c.tick % (10 * Math.max(1, Game.speedMult || 1)) !== 0)));
  if (!skipHiddenDrawerCards) {
    (c as any)._lastDrawerWaveSigV48 = curDrawerWaveSig;
  const clampedHeroElapsed = Math.max(0, c.hero.elapsed || 0);
  const hFramePct = c.hero.totalF > 0 ? Math.max(0, Math.min(100, Math.round((clampedHeroElapsed / c.hero.totalF) * 100))) : 0;
  patchInteractiveHtmlV43(document.getElementById('heroBattleCard'), `
    <div class="flex items-center justify-between text-xs">
      <span class="font-bold text-amber-200">${(() => {
        if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return '元素法师·奥尔德林';
        const slNow = ChronicleRuntime.getActiveSlot();
        if (!slNow) return '暮火新先驱';
        const priKey = slNow.primaryMastery;
        const docCodeNow = getActiveDoctrineCode();
        const v2Plug = getMasteryPluginV2(priKey);
        const v2Doc = getPrimaryDoctrineV2(priKey, docCodeNow);
        const shortCls = v2Plug?.shortName || MASTERY_DEFS[priKey]?.short || priKey;
        const shortDoc = v2Doc?.name || v2Plug?.name || priKey;
        return esc(`${slNow.heroName} [${shortCls}·${shortDoc}]`);
      })()} ${Game.sunderEnabled ? `<span class="text-[10px] px-1 rounded bg-red-950 text-red-300 border border-red-700/50">${esc(heroStats.sunderBadgeTag || '破免大板')}</span>` : ''}${heroStats.hasFullSetAura ? `<span class="ml-1 text-[10px] px-1 rounded bg-yellow-900/80 text-yellow-200 border border-yellow-400 font-bold">★${esc(heroStats.activeSetSummary)}满套金光</span>` : (heroStats.activeSetSummary ? `<span class="ml-1 text-[10px] px-1 rounded bg-emerald-950 q-set border border-emerald-500/60">${esc(heroStats.activeSetSummary)}</span>` : '')}${heroStats.battle_orders_pct ? `<span class="ml-1 text-[10px] px-1 rounded bg-amber-950 text-amber-200 border border-amber-500/60">CTA血蓝+${heroStats.battle_orders_pct}%</span>` : ''}${(typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot()?.ironGolem) ? `<span class="ml-1 text-[10px] px-1 rounded bg-lime-950 text-lime-300 border border-lime-700/60">铁魔在场</span>` : ''}</span>
      <span class="mono-num text-[11px] ${c.hero.fhrLeft > 0 ? 'text-red-400 font-bold' : 'text-sky-300'}">
        ${c.hero.fhrLeft > 0 ? `受击硬直中 (${c.hero.fhrLeft}帧)` : `${esc(c.hero.skillName)} [${clampedHeroElapsed}/${c.hero.totalF}帧]`}
      </span>
    </div>
    ${(() => {
      if (typeof ItemProcRuntime === 'undefined') return '';
      const rBadges: readonly [string, string][] = ItemProcRuntime.getActiveRelicBadges(heroStats, mercStats, false);
      if (!rBadges.length && !ItemProcRuntime.totalProcTriggers) return '';
      return `<div class="flex flex-wrap items-center gap-1 pt-0.5">
        ${rBadges.map(([txt, cls]) => `<span class="text-[10px] px-1.5 py-0.5 rounded border mono-num font-semibold ${cls}">${txt}</span>`).join('')}
        ${ItemProcRuntime.totalProcTriggers > 0 ? `<span class="text-[10px] text-amber-300/90 mono-num ml-auto">⚡威能触发 ×${ItemProcRuntime.totalProcTriggers}</span>` : ''}
      </div>`;
    })()}
    <div class="grid grid-cols-2 gap-2 text-[11px] mono-num">
      <div>
        <div class="flex justify-between text-red-300 mb-0.5"><span>生命</span><span>${Math.round(c.hero.hp)}/${c.hero.maxHp}</span></div>
        <div class="h-2 rounded bg-stone-950 overflow-hidden"><div class="h-full bg-red-600 transition-all duration-75" style="width:${hHpPct}%"></div></div>
      </div>
      <div>
        <div class="flex justify-between text-blue-300 mb-0.5"><span>法力</span><span>${Math.round(c.hero.mana)}/${c.hero.maxMana}</span></div>
        <div class="h-2 rounded bg-stone-950 overflow-hidden"><div class="h-full bg-blue-600 transition-all duration-75" style="width:${hMpPct}%"></div></div>
      </div>
    </div>
    <div data-goto-charsheet="1" class="pt-0.5 cursor-pointer group" title="点击打开 [C] 角色页查看升级详情与里程碑">
      <div class="flex flex-wrap items-center justify-between text-[10px] mono-num text-amber-200/95 mb-0.5">
        <span>✦ 经验 Lv.${xpSnapBat.level}${xpSnapBat.isMaxLevel ? ' (★天梯满级)' : ` → Lv.${xpSnapBat.nextLevel} (${xpSnapBat.pct}%)`}</span>
        <span class="${xpSnapBat.xpPenaltyState === 'zero_cliff' ? 'text-red-300 font-bold' : 'text-[#d8c49e]'}">${xpSnapBat.isMaxLevel ? 'MAX 99' : `${xpSnapBat.curXp.toLocaleString()} / ${xpSnapBat.reqXp.toLocaleString()} (差 ${xpSnapBat.remainXp.toLocaleString()}${xpSnapBat.estWavesToLevel ? ` · ~${xpSnapBat.estWavesToLevel}波` : (xpSnapBat.xpPenaltyState === 'zero_cliff' ? ' · ⛔0%经验' : '')})`}</span>
      </div>
      <div class="h-1.5 rounded bg-stone-950 border border-amber-900/60 overflow-hidden">
        <div class="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-200 transition-all duration-150" style="width:${xpSnapBat.barWidthPct}%"></div>
      </div>
    </div>
    <div>
      <div class="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[10px] text-stone-400 mono-num mb-0.5">
        <span>防御 <strong class="text-stone-200">${heroStats.total_defense || 350}</strong> (闪避${heroStats.est_evade_pct || 18}%${heroStats.shield_block_pct ? ` · 盾格挡${heroStats.shield_block_pct}%` : (heroStats.weapon_block_pct ? ` · <strong class="text-amber-200">${heroStats.dual_wield_mode === 'dual_claw' ? '双爪格挡' : (heroStats.dual_wield_mode === 'dual_xbow' ? '双弩侧闪' : '双刃招架')}${heroStats.weapon_block_pct}%</strong>` : '')}${heroStats.rata_flat_damage ? ` · <strong class="text-amber-300">🛡RATA+${heroStats.rata_flat_damage}</strong>` : ''}${heroStats.spell_vamp_pct ? ` · <strong class="text-rose-300">🩸法吸${heroStats.spell_vamp_pct}%</strong>` : ''}${(c.inquisitorSealTicks || 0) > 0 ? ` · <strong class="text-amber-200">🔯审判阵${(c.inquisitorSealTicks / 25).toFixed(0)}s</strong>` : ''} · 物免${heroStats.damage_reduced_pct || 0}%)</span>
        <span>
          <span class="${heroStats.lightning_resist < 25 ? 'text-red-400 font-bold' : 'text-sky-300'}">电${heroStats.lightning_resist}%</span> ·
          <span class="${heroStats.fire_resist < 25 ? 'text-red-400 font-bold' : 'text-orange-300'}">火${heroStats.fire_resist}%</span> ·
          <span class="${heroStats.cold_resist < 25 ? 'text-red-400 font-bold' : 'text-cyan-300'}">冰${heroStats.cold_resist}%</span> ·
          <span class="${heroStats.poison_resist < 25 ? 'text-red-400 font-bold' : 'text-lime-300'}">毒${heroStats.poison_resist}%</span>
          <span class="text-stone-500">(上限${heroStats.max_resist_cap || 75}%${heroStats.enemy_conviction_strip ? ` · 信念-${heroStats.enemy_conviction_strip}%` : ''}${heroStats.enemy_lr_curse_strip ? ` · <strong class="text-fuchsia-300">降抗咒-${heroStats.enemy_lr_curse_strip}%</strong>` : ''}${(c.heroChillTicks || 0) > 0 && (heroStats.cannot_be_frozen || 0) <= 0 ? ` · <strong class="text-cyan-300">❄️冰冻迟缓(${c.heroChillTicks}f)</strong>` : ((heroStats.cannot_be_frozen || 0) > 0 ? ' · <span class="text-cyan-200">🛡防冰</span>' : '')})</span>
        </span>
      </div>
      <div class="flex items-center justify-between text-[10px] mono-num text-amber-200/85 mb-0.5">
        <span>技能动作帧进度 (${clampedHeroElapsed}/${c.hero.totalF}帧)</span>
        <span>主角实时秒伤 <strong class="text-amber-200">${heroDps.toLocaleString()} DPS</strong></span>
      </div>
      <div class="h-1.5 rounded bg-stone-950 overflow-hidden"><div class="h-full bg-amber-400" style="width:${hFramePct}%"></div></div>
    </div>
    ${(typeof MonsterEcologyRuntime !== 'undefined') ? MonsterEcologyRuntime.renderHeroAfflictionStripHtml(c) : ''}
    ${(() => {
      const mk = getActiveMasteryKey();
      const docNow = getActiveDoctrineCode();
      const cr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime : null;
      let stateHtml = '';
      if (mk === 'storm_sorcery') {
        const modeTag = docNow === 'B' ? '冰火双修取敌低抗 · 标准FCR档' : '纯电连锁折射 · 117/194闪电档';
        stateHtml = `⚡ 雷云法力盾: ${(c.stormShieldTicks || 0) > 0 ? `${(c.stormShieldTicks / 25).toFixed(1)}s (分担${Math.round((c.stormShieldRatio || 0.25) * 100)}%伤)` : '待开启'} · ${modeTag}`;
      } else if (mk === 'necrotic_artifice') {
        const pCnt = c.enemies.filter((e: SpawnedUiEnemyV42) => e.hp > 0 && (e.poisonDotTicks || 0) > 0).length;
        stateHtml = `☠ 蚀骨毒瘴: ${pCnt}敌 · 白骨护盾: ${c.hero.absorbShield || 0} · 舞台骸骨: ${cr ? (cr.corpsesOnStage || 0) : 0}具 (${docNow === 'B' ? '瘟疫连环尸爆' : '纯魔骨矛构装'})`;
      } else if (mk === 'horadric_arcanist') {
        const heat = cr ? (cr.arcaneHeat || 20) : 20;
        if (docNow === 'B') {
          stateHtml = `🔥 奇点熔炉蓄热: ${heat}/100 ${heat >= 80 ? '[★沸点可爆超新星奇点熔毁!]' : (heat >= 75 ? '[沸腾加速-1帧]' : '[聚怪猛灌炉温]')} · 引力折跃盾: ${(c.gravityWardTicks || 0) > 0 ? `${(c.gravityWardTicks / 25).toFixed(1)}s(+15%减伤)` : '待展开'}`;
        } else {
          stateHtml = `❄️✦ 星轨恒温炉心: ${heat}/100 ${(heat >= 58 && heat <= 88) ? '[★恒温超频-2帧激活!]' : (heat > 88 ? '[稳态微泄中]' : '[校准升温中]')} · 棱镜时空界: ${(c.timeDilationTicks || 0) > 0 ? `${(c.timeDilationTicks / 25).toFixed(1)}s` : '待展开'}`;
        }
      } else if (mk === 'zealot_penitent') {
        const rage = c.penitentRage || 0;
        const slamStg = c.heavySlamStage || 0;
        const routeNote = docNow === 'C'
          ? `破军巨武·蓄势阶 ${slamStg}/3`
          : (docNow === 'B' ? '沸血狂战·燃血撕裂' : '双刃狂舞·交替旋风');
        stateHtml = `💢 战士怒气: ${rage}/100 ${rage >= 55 ? '[★高怒释放就绪!]' : '[[6]建势攒怒中]'} · 战吼护盾: ${c.hero.absorbShield || 0} (${routeNote})`;
      } else if (mk === 'holy_crusader') {
        const hamInfo = docNow === 'B'
          ? `圣盾猛击连段: ${(cr?.smiteCounter || 0)}/3`
          : `神圣祝锤在场: ${cr ? (cr.orbitingHammers || 0) : 0}柄`;
        stateHtml = `✝ 圣辉护盾: ${(c.holyShieldBuffTicks || 0) > 0 ? `${(c.holyShieldBuffTicks / 25).toFixed(1)}s` : '待开启'} · ${hamInfo} · 阵地圣印: ${(c.consecrationTicks || 0) > 0 ? `${(c.consecrationTicks / 25).toFixed(1)}s` : '待铺设'}`;
      } else if (mk === 'shadow_assassin') {
        if (world && poolsTac && world.build.primaryMasteryId === v41BuildNow?.primaryMasteryId) {
          stateHtml = esc(assassinStatusV48(world, poolsTac));
        }
      } else if (mk === 'valkyrie_ranger') {
        const marked = c.enemies[0] && (c.enemies[0].huntersMarkTicks || 0) > 0;
        const poise = c.rangerPoiseStacks || 0;
        stateHtml = docNow === 'B'
          ? `⚡ 裂变投掷 · 引索锁定: ${marked ? '已锁定' : '待标记'} · 疾掷建势 ${poise}/3 · 裂变回旋场: ${(c.arrowRainTicks || 0) > 0 ? `${(c.arrowRainTicks / 25).toFixed(1)}s` : '待释放'}`
          : `🏹 穿云箭术 · 猎物印记: ${marked ? '已标记(+暴击)' : '待标记'} · 穿云建势 ${poise}/3 · 天羽齐射: ${(c.arrowRainTicks || 0) > 0 ? `${(c.arrowRainTicks / 25).toFixed(1)}s` : '待覆盖'}`;
      } else if (mk === 'primal_druid') {
        const pStk = c.druidPrimalStacks || 0;
        if (docNow === 'C') {
          stateHtml = `🐺 野兽统御 · 猎手印记层数: ${pStk}/3 · 自然护盾: ${c.hero.absorbShield || 0} · 群兽奔袭: ${(c.packStampedeCd || 0) > 0 ? `协同冲锋中(${(c.packStampedeCd / 25).toFixed(1)}s)` : '★奔袭就绪'}`;
        } else if (docNow === 'B') {
          const druBr = getActiveSlotBranchProfileV4(cr?.getActiveSlot?.());
          const formBanner = druBr?.branch === 'R' ? '🐻 撼地巨熊形态 (+14%物免·裂地重掌)' : druBr?.branch === 'L' ? '🐺 猎血狼人形态 (-2帧疾爪·嗜血连袭)' : '🐾 野性变形 (满10点可选狼/熊)';
          stateHtml = `${formBanner} · 建势层数: ${pStk}/3 · 兽心护盾: ${c.hero.absorbShield || 0}`;
        } else {
          stateHtml = `🌪 自然灾变 · 龙卷风径建势: ${pStk}/3 · 灾变风盾: ${c.hero.absorbShield || 0} · 火山地裂: ${(c.packStampedeCd || 0) > 0 ? `持续灼烧(${(c.packStampedeCd / 25).toFixed(1)}s)` : '★可爆发'}`;
        }
      }
      const activeBrHud = getActiveSlotBranchProfileV4(cr?.getActiveSlot?.());
      const brTagHtml = activeBrHud && !(mk === 'primal_druid' && docNow === 'B')
        ? `<span class="mr-1.5 px-1.5 py-0.2 rounded bg-amber-950/90 border border-amber-500/60 text-amber-200 font-bold">${activeBrHud.icon} ${activeBrHud.titleZh}</span>`
        : '';
      return `<div class="px-2 py-1 rounded bg-stone-950/90 border border-stone-800 text-[10px] mono-num text-amber-200/90">${brTagHtml}${stateHtml}</div>`;
    })()}
    ${(() => {
      const ig = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot()?.ironGolem : null;
      if (!ig) return '';
      const auras = [
        ig.meditationLvl ? `Lv.${ig.meditationLvl}冥思回蓝` : '',
        ig.convictionLvl ? `Lv.${ig.convictionLvl}信念破免` : '',
        ig.fanaticismLvl ? `Lv.${ig.fanaticismLvl}狂热攻速` : ''
      ].filter(Boolean).join(' · ') || '金属荆棘构装';
      return `<div class="px-2 py-1 rounded bg-lime-950/45 border border-lime-700/50 flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num text-lime-200">
        <span class="font-semibold truncate">⚙ 持久化钢铁石魔【${esc(ig.sourceName)}】</span>
        <span>${auras} · ${ig.cbPct || 25}%CB · HP ${ig.hp || ig.maxHp}/${ig.maxHp}</span>
      </div>`;
    })()}
    ${(typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.renderHeroXpStripHtml() : ''}
    ${(typeof SanctuaryBuildAndCodex !== 'undefined') ? SanctuaryBuildAndCodex.renderBattleCardUnspentAlertHtml() : ''}
  `);

  // 四大异构契约随从卡片（支持一键改签 A1远程游侠 / A2沙漠米山 / A3铁狼法师 / A5亚瑞特蛮卫）
  const mSpec = getActiveMercSpec();
  const mStanceObj = mSpec.stances.find((s: readonly string[]) => s[0] === mercStats.aura) || mSpec.stances[0];
  const mHpPct = Math.max(0, Math.min(100, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100)));
  const mFramePct = c.merc.totalF > 0 ? Math.min(100, Math.round((c.merc.elapsed / c.merc.totalF) * 100)) : 0;
  const wepName = Game.equipped.merc_weapon ? Game.equipped.merc_weapon.displayName : '未配武器';
  const hlmName = Game.equipped.merc_helm ? Game.equipped.merc_helm.displayName.split(' ')[0] : '无头盔';
  const armName = Game.equipped.merc_armor ? Game.equipped.merc_armor.displayName.split(' ')[0] : '无胸甲';
  const gearAuraTag = (mercStats.conviction_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.conviction_aura_lvl}信念`
    : (mercStats.fanaticism_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.fanaticism_aura_lvl}狂热`
    : (mercStats.meditation_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.meditation_aura_lvl}冥思`
    : `仇恨${Math.round(mSpec.aggroProb * 100)}%`;

  patchInteractiveHtmlV43(document.getElementById('mercBattleCard'), `
    <div class="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#26201a] text-[11px] mono-num">
      <span class="text-[#9e917e]">契约随从:</span>
      <div class="flex flex-wrap items-center gap-1">
        ${Object.values(MERC_ARCHETYPES).map(ma => `<button type="button" data-merc-type="${ma.id}" class="px-1.5 py-0.5 border transition ${Game.mercType === ma.id ? 'ruin-btn-ember font-bold' : 'ruin-btn text-[10px]'}" title="${ma.name} · ${ma.roleTag}">${ma.shortTab}</button>`).join('')}
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-1 text-xs">
      <span class="font-bold text-[#e6d5b8]">${mSpec.name} (${c.merc.totalF}帧 · ${mSpec.isCaster ? `${mercStats.faster_cast_rate}%FCR` : `${mercStats.increased_attack_speed}%IAS`}${c.merc.skillName ? ` · <span class="${c.merc.skillName.startsWith('★') ? 'text-amber-300' : 'text-stone-300'}">${esc(c.merc.skillName)}</span>` : ''})</span>
      <span class="text-[11px] text-emerald-300 mono-num">${gearAuraTag}</span>
    </div>
    <div class="text-[11px] text-stone-400 truncate">装备：<span class="q-unique">${esc(wepName)}</span> · <span class="text-amber-200">${esc(hlmName)}</span> · <span class="text-emerald-200">${esc(armName)}</span></div>
    <div class="text-[10px] mono-num text-stone-400 flex flex-wrap items-center justify-between gap-1">
      <span>防御 <strong class="text-stone-200">${mercStats.defense || 920}</strong> · 物免 <strong class="text-amber-200">${mercStats.damage_reduced_pct || 0}%</strong> · 吸血 <strong class="text-rose-300">${mercStats.life_leech_pct || 0}%</strong></span>
      <span>火<span class="text-orange-300">${mercStats.fire_resist ?? 45}%</span>·电<span class="text-sky-300">${mercStats.lightning_resist ?? 45}%</span>·冰<span class="text-cyan-300">${mercStats.cold_resist ?? 45}%</span>·毒<span class="text-lime-300">${mercStats.poison_resist ?? 45}%</span></span>
    </div>
    ${(() => {
      if (typeof ItemProcRuntime === 'undefined') return '';
      const mBadges: readonly [string, string][] = ItemProcRuntime.getActiveRelicBadges(heroStats, mercStats, true);
      if (!mBadges.length) return '';
      return `<div class="flex flex-wrap items-center gap-1">${mBadges.map(([txt, cls]) => `<span class="text-[10px] px-1.5 py-0.5 rounded border mono-num ${cls}">${txt}</span>`).join('')}</div>`;
    })()}
    <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num text-stone-300">
      <span class="text-[#b8a78e] truncate max-w-[210px]" title="${mStanceObj[2]}">${mStanceObj[2]}</span>
      <div class="flex items-center gap-1">
        ${mSpec.stances.map(([k, lbl, tip]: readonly string[]) => `<button type="button" data-merc-aura="${k}" title="${tip}" class="merc-aura-btn px-1.5 py-0.5 border ${mercStats.aura === k ? 'bg-emerald-950 border-emerald-500 text-emerald-100 font-bold' : 'bg-stone-950 border-stone-700 text-stone-400'}">${lbl}</button>`).join('')}
      </div>
    </div>
    <div class="text-[11px] mono-num">
      <div class="flex flex-wrap items-center justify-between gap-1 text-red-300 mb-0.5">
        <span>随从生命 (${mSpec.roleTag})</span>
        ${c.merc.hp > 0
          ? `<span>${Math.round(c.merc.hp)}/${c.merc.maxHp}</span>`
          : `<span class="flex items-center gap-1.5 text-amber-300">重整 ${((c.merc.reviveTicks || 0) / 25).toFixed(1)}s <button type="button" data-merc-buyback="1" class="px-1.5 py-0.2 rounded bg-amber-900 hover:bg-amber-800 border border-amber-400 text-amber-50 text-[10px] font-bold">🪙 卡夏买活 (${Math.min(50000, 350 + (heroStats.heroLevel || 1) * 180).toLocaleString()}金)</button></span>`}
      </div>
      <div class="h-2 rounded bg-stone-950 overflow-hidden"><div class="h-full bg-red-700" style="width:${mHpPct}%"></div></div>
    </div>
    <div>
      <div class="flex items-center justify-between text-[10px] mono-num text-emerald-300/90 mb-0.5">
        <span>随从攻击动作进度 (${c.merc.elapsed || 0}/${c.merc.totalF || 12}帧 · 满绿条自动出手)</span>
        <span>随从实时秒伤 <strong class="text-emerald-200">${mercDps.toLocaleString()} DPS</strong></span>
      </div>
      <div class="h-1.5 rounded bg-stone-950 overflow-hidden" title="契约随从攻击蓄力帧进度条：从 0% 蓄满至 100% 时发动一次射击或近战攻击"><div class="h-full bg-emerald-400" style="width:${mFramePct}%"></div></div>
    </div>
  `);
  }

  syncV48TriggerContributionPanelsDom();
  if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.renderExpeditionAutoGuide === 'function') {
    RuinsUxRuntime.renderExpeditionAutoGuide();
  }
  if (!skipHiddenDrawerCards) {
  // 怪物列表与实时破免抗性计算展示（含纯文字哥特 25F 熔火余烬等价目标/危险/剩余逻辑帧预警）
  const dangerBannerHtml = formatGothicTextDangerBannerHtmlV48(c.enemyStatusV42?.pendingDeathEventsV46, c.tick || 0);
  patchInteractiveHtmlV43(document.getElementById('enemiesContainer'), dangerBannerHtml + c.enemies.map((e: SpawnedUiEnemyV42) => {
    const hpPct = Math.max(0, Math.min(100, Math.round((e.hp / e.maxHp) * 100)));
    const ri = calcEnemyEffectiveLightRes(e, heroStats, mercStats);
    const resBadge = formatEnemyResistanceStatusBadgeV42({
      immune: ri.immune,
      res: ri.res,
      rawBase: ri.rawBase ?? e.rawLightRes,
      elemLabel: ri.elemLabel || '电',
    });
    const timedBadges = formatEnemyTimedStatusesHtmlV42(e);
    return `
      <div class="p-2.5 rounded-lg bg-stone-900/90 border ${e.isBoss ? 'border-red-600/60' : e.isElite ? 'border-amber-700/50' : 'border-stone-800'} space-y-1.5 ${e.hp <= 0 ? 'opacity-40' : ''}">
        <div class="flex flex-wrap items-center justify-between gap-1 text-xs">
          <span class="font-bold ${e.isUber ? 'text-rose-300' : e.isBoss ? 'text-red-300' : e.isElite ? 'text-amber-300' : 'text-stone-200'}">${esc(e.name)} (Lv.${esc(e.lvl)})</span>
          <div class="flex flex-wrap items-center gap-1 text-[11px] mono-num">${e.hp > 0 ? (e.elapsed < 0 ? `<span class="px-1.5 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-500/70 text-fuchsia-200 font-semibold">✦脱锁追击(${Math.abs(Math.floor(e.elapsed))}f)</span>` : `<span class="px-1.5 py-0.5 rounded bg-stone-950 border border-stone-800 text-stone-400">攻帧 ${Math.floor(e.elapsed)}/${e.totalF}f</span>`) : ''}${timedBadges}${resBadge}</div>
        </div>
        ${(typeof MonsterEcologyRuntime !== 'undefined') ? MonsterEcologyRuntime.renderEnemyTacticalMetaHtml(e) : ''}
        ${(typeof Stage7Runtime !== 'undefined') ? Stage7Runtime.renderEnemyAffixRowHtml(e) : ''}
        ${e.hp > 0 ? renderLiveEnemyDotStatusHtmlV47(ChronicleRuntime?.v4Session?.getLiveWorld?.(), String(e.id ?? e.uid ?? '')) : ''}
        <div class="flex items-center gap-2 text-[11px] mono-num">
          <div class="flex-1 h-2.5 rounded bg-stone-950 overflow-hidden">
            <div class="h-full ${e.isBoss ? 'bg-gradient-to-r from-red-800 to-amber-600' : 'bg-red-700'}" style="width:${hpPct}%"></div>
          </div>
          <span class="w-28 text-right text-stone-300">${Math.max(0, e.hp).toLocaleString()} / ${e.maxHp.toLocaleString()}</span>
        </div>
      </div>
    `;
  }).join(''));
  }
  renderBattleTelemetryAndDefeatUiV44();
  syncStagePowerSaveFreezeOverlayV49();
}

export function renderRoguelikeMap() {
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    return;
  }
  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0] || { lvl: 1, depth: 0, act: 1, type: 'camp' };
  if (!node) return;
  document.getElementById('currentZoneTitle').textContent = `当前区域：${node.name} (Lv.${node.lvl})`;
  document.getElementById('currentZoneMod').textContent = node.mod;
  const chapterBadge = document.getElementById('narrativeChapterBadge');
  if (chapterBadge) {
    chapterBadge.textContent = (node.depth || 0) === 0 ? `营地 · ${node.name}` : `第${node.act || 1}幕 · ${node.name} (Lv.${node.lvl})`;
  }
}

// Log entries are prepended and never edited. Reuse rows while the ring advances.
const logRows = new WeakMap<object, HTMLElement>();
export function renderCombatLogs(passive = false) {
  if (passive && typeof document !== 'undefined') {
    const drw = document.getElementById('battleDetailsDrawer');
    if (drw && drw.classList.contains('hidden')) return;
  }
  const box = document.getElementById('combatLogList');
  if (!box) return;
  const logs = Game.combat.logs;
  if (box.childElementCount === logs.length && (!logs.length || box.firstElementChild === logRows.get(logs[0]))) return;
  const prevScrollTop = box.scrollTop;
  const anchor = prevScrollTop > 8 ? box.firstElementChild as HTMLElement | null : null;
  const oldTop = anchor?.offsetTop ?? 0;
  for (const [i, entry] of logs.entries()) {
    let row = logRows.get(entry);
    if (!row) {
      row = document.createElement('div');
      row.className = entry.cls;
      const timestamp = document.createElement('span');
      timestamp.className = 'text-stone-500';
      timestamp.textContent = `[${entry.sec}s]`;
      row.appendChild(timestamp);
      row.appendChild(document.createElement('span')).textContent = ` ${entry.msg}`;
      logRows.set(entry, row);
    }
    if (box.children[i] !== row) box.insertBefore(row, box.children[i] ?? null);
  }
  while (box.childElementCount > logs.length) box.lastElementChild!.remove();
  if (anchor && anchor.parentElement === box) {
    box.scrollTop = prevScrollTop + anchor.offsetTop - oldTop;
  }
}

function ensureStandaloneInventoryDeps(): void {
  if (!hasWorkshopUiDeps()) {
    registerWorkshopUiDeps({
      showToast,
      pushLog,
      qualityCssClass,
      renderAll: () => renderAll(),
      switchMainTab: switchMainTabUi,
      isExpertShowAll: () => Boolean(typeof ProgressiveUiRuntime !== 'undefined' && ProgressiveUiRuntime.expertShowAll),
    });
  }
  if (hasInventoryUiDeps()) return;
  registerInventoryUiDeps({
    showToast,
    pushLog,
    qualityCssClass,
    renderSetInspectorBlock,
    renderAll: () => renderAll(),
    renderInventoryView,
    renderWorkshopView,
    switchMainTab: switchMainTabUi,
    syncWorkshopTabStyles,
    refreshAutoEquipButtonsUI: typeof refreshAutoEquipButtonsUI === 'function' ? refreshAutoEquipButtonsUI : () => {},
    getRuinsUx: () => (typeof RuinsUxRuntime !== 'undefined' ? RuinsUxRuntime : null),
    onNavigateToAltarWorkshop: (craftKind, targetUid, workshopTabOverride) => {
      WorkshopWorkspace.applyDirectEntryFromInventory(craftKind, targetUid, workshopTabOverride);
    },
    onLeaveAltarWorkshop: () => {
      WorkshopWorkspace.closeConfirmModal(false);
      WorkshopWorkspace.closePickerModal(false);
    },
  });
}

export function renderInventoryView(passive = false) {
  if (renderV41MainInventoryWorkspace(undefined, passive)) return;
  ensureStandaloneInventoryDeps();
  InventoryWorkspace.renderFullInventoryWorkspace();
}

// 暗黑2居中对称装备悬浮/详情卡片
export function renderSetInspectorBlock(item: Pick<ItemEntity, 'setItemId'>) {
  const def = SET_ITEMS.find(x => x.id === item.setItemId);
  const famId = def ? def.setId : 'tal_rasha';
  const fam = SET_FAMILIES[famId] || SET_FAMILIES.tal_rasha;
  const famItems = SET_ITEMS.filter(x => x.setId === famId);
  const equippedPieces = new Set();
  for (const slot of ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots', 'ring', 'ring_2']) {
    const eq = Game.equipped[slot];
    if (eq && eq.identified && eq.quality === 'set' && eq.setItemId) {
      const eqDef = SET_ITEMS.find(x => x.id === eq.setItemId);
      if (eqDef && eqDef.setId === famId) equippedPieces.add(eq.setItemId);
    }
  }
  const rawCnt = equippedPieces.size;
  const hasGrandeur = ['ring', 'ring_2', 'amulet'].some(sk => Game.equipped[sk]?.identified && (Game.equipped[sk]?.modifiers || []).some(m => m.stat === 'set_req_reduce' && m.value > 0));
  const cnt = rawCnt >= 2 && hasGrandeur ? rawCnt + 1 : rawCnt;
  const curDocNow = typeof getActiveDoctrineCode === 'function' ? getActiveDoctrineCode() : 'A';
  const pLines = (def ? def.partialMods : []).map((pm: { minPieces: number; label: string }) =>
    `<div class="${cnt >= pm.minPieces ? 'q-set font-semibold' : 'text-stone-600'}">${pm.label}</div>`
  ).join('');
  const gLines = fam.tiers.map((t: { req: number; label: string }) =>
    `<div class="${cnt >= t.req ? 'q-unique font-semibold' : 'text-stone-600'}">${t.label}</div>`
  ).join('');
  const adaptObj = fam.adaptiveFull ? fam.adaptiveFull[curDocNow] : null;
  const adaptLine = adaptObj
    ? `<div class="${cnt >= fam.fullPieces ? 'text-amber-300 font-bold' : 'text-stone-600'}">${adaptObj.label}</div>`
    : '';
  const checklist = famItems.map(si => {
    const shortLbl = si.name.replace(/^(塔·拉夏的|塔格奥的|库勒的|不朽之王的|格瑞斯华尔德的|娜塔亚的|暮光猎神的|万兽古契的)/, '');
    return `<span class="${equippedPieces.has(si.id) ? 'q-set font-bold' : 'text-stone-600'}">${equippedPieces.has(si.id) ? '✓' : '·'}${shortLbl}${si.branchTag ? `<span class="text-[9px] opacity-75">[${si.branchTag.slice(0,3)}]</span>` : ''}</span>`;
  }).join(' ');
  return `
    <div class="d2-affix-list mt-2 pt-2 border-t border-stone-800 space-y-0.5 mono-num">
      <div class="q-set font-bold">${fam.name} (已穿 ${rawCnt}${rawCnt >= 2 && hasGrandeur ? '+1👑华戒' : ''}/${fam.fullPieces} 件满套 · 候选池 ${famItems.length} 件)</div>
      ${pLines}
      <div class="pt-1 flex flex-wrap justify-center gap-1.5">${checklist}</div>
      <div class="pt-1">${gLines}${adaptLine}</div>
    </div>
  `;
}

export function renderItemInspector() {
  if (renderV41MainInventoryWorkspace()) return;
  ensureStandaloneInventoryDeps();
  InventoryWorkspace.renderUnifiedInspector();
}

export function renderCurrencyDrawer() {
  if (renderV41MainInventoryWorkspace()) return;
  ensureStandaloneInventoryDeps();
  if (Game.activeTab === 'inventory' && InventoryWorkspace.rightPane === 'materials') {
    InventoryWorkspace.renderMaterialsContainerPane();
  }
}

// 渲染赫拉迪姆祭坛（v102 四分类十子页重构：明确区分十页与未知路由回退 runeword，星盘与普通容器严格互斥）
export function renderWorkshopView() {
  if (renderV41MainWorkshopBench()) return;
  ensureStandaloneInventoryDeps();
  WorkshopWorkspace.renderActiveWorkshopPage();
}

export function renderFifthSlotOskillGambitHtml(heroStats: any, sl: any = null): string {
  const avail: Array<any> = Array.isArray(heroStats?.available_oskills_v2) ? heroStats.available_oskills_v2 : [];
  const mounted = heroStats?.mounted_oskill_v2 || null;
  const c = Game.combat;
  const savedOskId = sl?.charBuildV2?.mountedOskillId || sl?.charBuild?.mountedOskillId || null;
  const staleMount = Boolean(savedOskId && !mounted);
  if (avail.length === 0 && !staleMount) {
    return `
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-amber-200/90">★ 第 5 主动技能槽 · 装备技能 [9]</span>
        <span class="text-[10px] mono-num px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-400">当前装备未提供可选技能</span>
      </div>
      <div class="text-[11px] text-[#9e907d]">穿上能提供跨职业技能的装备（如《战争召唤》或《谜团》），再在这里选择技能。选好后可按 [9] 手动施放，也可交给自动战术。</div>
    `;
  }
  const pillsHtml = avail.map(m => {
    const isSelected = mounted && mounted.oskillId === m.oskillId && mounted.sourceItemId === m.sourceItemId;
    const softCapped = m.sameClassCappedBaseLevel < m.rawGrantedLevel;
    const swapTag = m.slotGroup === 'weapon_swap'
      ? (m.eligibleToActivate ? `副手切手(${m.swapFramePenalty}F)` : '🔒暂时无法切换武器')
      : '主手激活栏';
    const chargeTag = m.spec.isChargeBased ? ` · 聚气 ${m.curCharges ?? 0}发` : '';
    const cls = !m.eligibleToActivate
      ? 'bg-red-950/40 border-red-800/70 text-red-300 opacity-85 cursor-not-allowed'
      : (isSelected
        ? 'bg-amber-950/90 border-amber-400 text-amber-100 font-bold shadow-sm cursor-pointer'
        : 'bg-[#16130f] hover:bg-[#221c14] border-[#453827] text-[#d6c4a5] cursor-pointer');
    const btnTitle = !m.eligibleToActivate
      ? `不可激活：${m.ineligibleReason}`
      : (isSelected
        ? `当前已挂载【${m.spec.name}】（再次点击或点右侧按钮可卸下置空）`
        : `点击挂载【${m.spec.name}】至第 5 主动槽（来源：${m.sourceItemName}）`);
    return `<button type="button" data-mount-oskill="${esc(m.oskillId)}" ${!m.eligibleToActivate ? 'disabled' : ''} title="${esc(btnTitle)}" class="px-2.5 py-1 rounded border text-[11px] mono-num transition text-left ${cls}">
      <span>${isSelected ? '★已挂载 ' : (m.eligibleToActivate ? '◇可切换 ' : '🔒 ')}${esc(m.spec.name)}</span>
      <span class="text-[10px] opacity-90 ml-1">Lv.${m.effectiveSkillLevel}${softCapped ? '(本职+3顶)' : ''} · ${swapTag}${chargeTag}</span>
    </button>`;
  }).join('');

  const unmountBtnHtml = (mounted || staleMount)
    ? `<button type="button" data-unmount-oskill="1" title="卸下第 5 主动槽挂载技能并恢复空槽（不占用本命技能动作帧）" class="px-2 py-1 rounded border border-stone-700 bg-stone-900/90 hover:bg-stone-800 text-[11px] mono-num text-stone-300 cursor-pointer transition">✕ ${mounted ? '卸下置空' : '清除失效指定'}</button>`
    : '';

  let liveStatus = avail.some(m => m.eligibleToActivate)
    ? (staleMount
      ? '原技能已不可用，当前技能槽为空。请选择其他技能或清除原选择。'
      : '点击上方技能，放入第 5 主动技能槽。')
    : '当前装备提供的技能都无法使用，请查看对应技能的限制。';
  if (mounted) {
    const activeNotes: string[] = [];
    if (mounted.oskillId === 'oskill_battle_orders' && heroStats.battle_orders_pct > 0) {
      activeNotes.push(`战斗体制生效中 (${Math.ceil((c.oskillBoSnapshot.expiresAt - c.tick) / 25)}s)`);
    }
    if (mounted.oskillId === 'oskill_ancient_grizzly' && c && c.oskillGrizzlyAlive) {
      activeNotes.push('古树巨熊驻场协战中');
    }
    if (mounted.oskillId === 'oskill_inquisitor_seal' && c && (c.inquisitorSealTicks || 0) > 0) {
      activeNotes.push(`净罪圣印生效中 (${Math.ceil(c.inquisitorSealTicks / 25)}s)`);
    }
    liveStatus = `自动施放条件 (${mounted.sourceItemName})：${mounted.spec.defaultGambitRuleDesc}${activeNotes.length > 0 ? ` ｜ ★ ${activeNotes.join(' · ')}` : ''}`;
  }

  const mountBadgeLabel = mounted ? '手动指定挂载' : (staleMount ? '原指定装备未激活(空槽)' : '尚未指定挂载');

  return `
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-bold text-amber-200">★ 第 5 主动技能槽 · 装备技能 [9] / 自动战术</span>
      <span class="text-[10px] mono-num ${staleMount ? 'text-amber-300' : 'text-teal-300'}">${mountBadgeLabel} · 检出 ${avail.length} 项</span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">${pillsHtml}${unmountBtnHtml}</div>
    <div class="text-[11px] text-[#c7b79d] mono-num">${esc(liveStatus)}</div>
  `;
}

export function renderGambitAndAtlasView() {
  const showGambitInChar = Game.activeTab === 'character';
  const showAtlasInAltar = (Game.activeTab === 'workshop' && Game.workshopTab === 'atlas_embed') || Game.activeTab === 'gambit';
  if (!showGambitInChar && !showAtlasInAltar) return;
  const activePreset = getActiveGambitPresetId();
  const pSpec = GAMBIT_PRESET_SPECS[activePreset] || GAMBIT_PRESET_SPECS.balanced;
  const grpEl = document.getElementById('gambitPresetBtnGroup');
  if (grpEl) {
    grpEl.querySelectorAll<HTMLElement>('[data-gambit-preset]').forEach(b => {
      const on = b.getAttribute('data-gambit-preset') === activePreset;
      b.className = on ? 'ruin-btn-ember px-2 py-0.5 text-[11px] font-bold' : 'ruin-btn px-2 py-0.5 text-[11px]';
    });
  }
  const postureReadoutEl = document.getElementById('gambitActivePostureReadout');
  if (postureReadoutEl) {
    postureReadoutEl.textContent = `当前战术姿态：${pSpec.desc}`;
  }
  const fifthSlotCardEl = document.getElementById('gambitFifthSlotCard');
  if (fifthSlotCardEl) {
    const heroStGam = getHeroAggregatedStats();
    const slGam = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    patchInteractiveHtmlV43(fifthSlotCardEl, renderFifthSlotOskillGambitHtml(heroStGam, slGam));
  }
  const gMKey = getActiveMasteryKey();
  const gDocB = getActiveDoctrineCode() === 'B';
  const isPixGam = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
  const gambitListEl = document.getElementById('gambitRulesList');
  if (gambitListEl) {
    const gambits: readonly { kind: string; enabled: boolean; threshold?: number }[] = Game.gambits;
    const rowMetas = gambits.map((g, idx) => {
      const gEmbIdx = g.kind === 'curse_lr' ? 0 : g.kind === 'static_field' ? 1 : g.kind === 'chain_light' ? (gDocB ? 4 : 2) : g.kind === 'light_bolt' ? (gDocB ? 5 : 3) : -1;
      const gEmbUri = (gEmbIdx >= 0 && typeof StageBridge !== 'undefined') ? StageBridge.getSkillEmblemUri(gMKey, gEmbIdx) : '';
      const thMeta = getGambitThresholdMeta(g, gMKey, gDocB ? 'B' : 'A', activePreset);
      return { g, idx, gEmbUri, thMeta };
    });
    const gambitSig = rowMetas.map(({ g, thMeta, gEmbUri }) => `${g.kind}:${thMeta.editable ? 1 : 0}:${gEmbUri ? 1 : 0}`).join('|');
    if (gambitListEl.getAttribute('data-v43-gambit-sig') !== gambitSig) {
      patchInteractiveHtmlV43(gambitListEl, rowMetas.map(({ g, idx, gEmbUri, thMeta }) => `
      <div class="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2">
          <input type="checkbox" data-gambit-toggle="${idx}" ${g.enabled ? 'checked' : ''} class="gambit-chk rounded bg-stone-950 border-stone-600" />
          <span class="mono-num text-amber-400 font-bold">#${idx + 1}</span>
          ${gEmbUri ? `<span class="w-6 h-6 rounded bg-black/75 border border-stone-700/80 inline-flex items-center justify-center shrink-0"><img data-v43-gambit-img="${idx}" src="${esc(gEmbUri)}" alt="" class="w-5 h-5 object-contain" style="${isPixGam ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
          <span data-v43-gambit-lbl="${idx}" class="${g.enabled ? 'text-stone-200' : 'text-stone-500 line-through'}">${esc(getDynamicGambitLabel(g))}</span>
        </div>
        <div class="flex items-center gap-2">
          ${thMeta.editable ? `
            <label class="flex items-center gap-1 text-[11px] text-stone-400 mono-num">
              <span data-v43-gambit-th-lbl="${idx}">${thMeta.label}:</span>
              <input type="number" data-gambit-th="${idx}" value="${esc(thMeta.effectiveVal)}" min="${thMeta.min}" max="${thMeta.max}" class="gambit-th-input w-14 px-1.5 py-0.5 rounded bg-black border border-stone-700 text-amber-200 text-center" />
            </label>
          ` : ''}
          <button type="button" data-gambit-up="${idx}" ${idx === 0 ? 'disabled' : ''} class="gambit-up-btn px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-[11px] disabled:opacity-30">上移</button>
          <button type="button" data-gambit-down="${idx}" ${idx === Game.gambits.length - 1 ? 'disabled' : ''} class="gambit-down-btn px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-[11px] disabled:opacity-30">下移</button>
        </div>
      </div>`).join(''), true);
      gambitListEl.setAttribute('data-v43-gambit-sig', gambitSig);
    } else {
      for (const { g, idx, gEmbUri, thMeta } of rowMetas) {
        const chk = gambitListEl.querySelector(`[data-gambit-toggle="${idx}"]`) as HTMLInputElement | null;
        if (chk && chk.checked !== Boolean(g.enabled)) chk.checked = Boolean(g.enabled);
        const img = gambitListEl.querySelector(`[data-v43-gambit-img="${idx}"]`) as HTMLImageElement | null;
        if (img && gEmbUri && img.getAttribute('src') !== gEmbUri) img.setAttribute('src', gEmbUri);
        const lbl = gambitListEl.querySelector(`[data-v43-gambit-lbl="${idx}"]`) as HTMLElement | null;
        if (lbl) {
          lbl.className = g.enabled ? 'text-stone-200' : 'text-stone-500 line-through';
          const nextText = getDynamicGambitLabel(g);
          if (lbl.textContent !== nextText) lbl.textContent = nextText;
        }
        if (thMeta.editable) {
          const thLbl = gambitListEl.querySelector(`[data-v43-gambit-th-lbl="${idx}"]`) as HTMLElement | null;
          if (thLbl && thLbl.textContent !== `${thMeta.label}:`) thLbl.textContent = `${thMeta.label}:`;
          const inp = gambitListEl.querySelector(`[data-gambit-th="${idx}"]`) as HTMLInputElement | null;
          syncInputValuePreservingFocusV43(inp, String(thMeta.effectiveVal), { min: thMeta.min, max: thMeta.max });
        }
        const upBtn = gambitListEl.querySelector(`[data-gambit-up="${idx}"]`) as HTMLButtonElement | null;
        if (upBtn) upBtn.disabled = idx === 0;
        const downBtn = gambitListEl.querySelector(`[data-gambit-down="${idx}"]`) as HTMLButtonElement | null;
        if (downBtn) downBtn.disabled = idx === Game.gambits.length - 1;
      }
    }
  }

  renderTacticsDecisionTelemetryPanelV44();
  if (showAtlasInAltar) {
    ensureStandaloneInventoryDeps();
    WorkshopWorkspace.renderAtlasWorkshopPane();
  }
}

let _lastGrailRenderSig = '';

export function renderGrailView(forceRedraw = false) {
  if (renderV41MainGrailSanctuary()) return;
  const b = getGrailBonuses();
  const pinUniques = UNIQUES.filter(u => u.isWt3PinnacleRelic);
  const regUniques = UNIQUES.filter(u => !u.isMonsterInfrequent && !u.isWt3PinnacleRelic);
  const miUniques = UNIQUES.filter(u => u.isMonsterInfrequent);
  const pinGot = pinUniques.filter(u => Game.grail.uniques.has(u.id)).length;
  const regUniqGot = regUniques.filter(u => Game.grail.uniques.has(u.id)).length;
  const miGot = miUniques.filter(u => Game.grail.uniques.has(u.id)).length;
  const setGot = Game.grail.sets ? Game.grail.sets.size : 0;
  const rwGot = Game.grail.runewords.size;
  const runeGot = Game.grail.runes.size;
  const totalAll = UNIQUES.length + SET_ITEMS.length + RUNEWORDS.length + RUNES.length;
  const gotAll = regUniqGot + miGot + pinGot + setGot + rwGot + runeGot;
  const isFullAll = totalAll > 0 && gotAll === totalAll;
  // G05 & ECONOMY.md line 49: Strict integer completion — 201/202 or 396/397 NEVER displays 100%!
  const displayPct = totalAll <= 0 || gotAll <= 0 ? 0 : isFullAll ? 100 : Math.min(99, Math.floor((gotAll * 100) / totalAll));

  const navPctEl = document.getElementById('navGrailPctBadge');
  if (navPctEl) navPctEl.textContent = `${displayPct}%`;
  if (Game.activeTab !== 'grail') return;

  const curCat = (Game as any).grailCategoryFilter || 'all';
  const curStatus = (Game as any).grailStatusFilter || 'all';
  const rawQuery = String((Game as any).grailSearchQuery || '');
  const kw = rawQuery.trim().toLowerCase();
  const deepLinkTipKey = String((Game as any)._grailDeepLinkTipKey || '');
  const pinnedTipKey = String((Game as any)._grailPinnedTipKey || '');
  const activeSlotId = typeof ChronicleRuntime !== 'undefined' ? String(ChronicleRuntime.activeSlotId || '') : '';
  const realmLabel =
    typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.getActiveSlot?.()?.realm === 'hardcore'
      ? '专家共享域'
      : '当前共享域';

  const sig = [
    activeSlotId,
    realmLabel,
    gotAll,
    totalAll,
    pinGot,
    regUniqGot,
    miGot,
    setGot,
    rwGot,
    runeGot,
    curCat,
    curStatus,
    rawQuery,
    deepLinkTipKey,
    pinnedTipKey,
  ].join('||');
  if (!forceRedraw && sig === _lastGrailRenderSig) {
    return;
  }
  _lastGrailRenderSig = sig;

  const crownTitle = isFullAll
    ? '永恒圣杯大圆满'
    : b.completionPct >= 90
      ? '圣杯冠冕宗师'
      : b.completionPct >= 65
        ? '庇护所大贤者'
        : b.completionPct >= 35
          ? '赫拉迪姆学者'
          : '圣殿寻宝学徒';

  const crownEl = document.getElementById('grailActiveCrownDomainLabel');
  if (crownEl) {
    crownEl.textContent = `${crownTitle} · ${realmLabel}`;
  }

  const badgeEl = document.getElementById('grailProgressBadge');
  if (badgeEl) {
    badgeEl.textContent = `${gotAll} / ${totalAll} · ${displayPct}%${!isFullAll && totalAll - gotAll <= 3 && totalAll > 0 ? `（还差 ${totalAll - gotAll} 件）` : ''}`;
  }
  const fillEl = document.getElementById('grailProgressBarFill');
  if (fillEl) fillEl.style.width = `${displayPct}%`;

  const milestones = [
    { th: 35, title: '赫拉迪姆学者', desc: '符语下限提升至 6% · 赌博 ×1.18', reached: b.completionPct >= 35 },
    { th: 65, title: '庇护所大贤者', desc: '符语下限提升至 12% · 赌博 ×1.35 · 谐振 8%', reached: b.completionPct >= 65 },
    { th: 90, title: '圣杯冠冕宗师', desc: '符语下限提升至 20% · 赌博 ×1.60 · 谐振 15%', reached: b.completionPct >= 90 },
    { th: 100, title: '永恒圣杯大圆满', desc: '全图鉴点亮纪念成就（不影响 72h 离线时长）', reached: isFullAll },
  ];

  const stepsEl = document.getElementById('grailMilestoneSteps');
  if (stepsEl) {
    let markedNext = false;
    patchInteractiveHtmlV43(stepsEl, milestones
      .map(m => {
        const isNext = !m.reached && !markedNext;
        if (isNext) markedNext = true;
        const marker = m.reached ? '◆' : isNext ? '◈' : '◇';
        const cls = m.reached ? 'text-[#e4c99b] font-bold' : isNext ? 'text-[#d5a65c] font-semibold' : 'text-[#a4937d]';
        const alignStyle =
          m.th === 100 ? 'right:0;' : m.th === 90 ? 'left:88%;transform:translateX(-50%);' : `left:${m.th}%;transform:translateX(-50%);`;
        return `<span class="absolute top-0 whitespace-nowrap ${cls}" style="${alignStyle}" title="${esc(m.title)}：${esc(m.desc)}">${marker} ${m.th}%</span>`;
      })
      .join(''));
  }

  const nextHintEl = document.getElementById('grailNextTargetHint');
  if (nextHintEl) {
    const nextM = milestones.find(m => !m.reached);
    nextHintEl.textContent =
      totalAll === 0
        ? '暂无藏品'
        : isFullAll
          ? '★ 全图鉴点亮 · 永恒圣杯大圆满'
          : nextM
            ? `下一阶 ${nextM.th}% · ${nextM.title}（${nextM.desc}）${totalAll - gotAll === 1 ? ' · 还差 1 件' : ''}`
            : `还差 ${totalAll - gotAll} 件达成全图鉴点亮`;
  }

  const sumEl = document.getElementById('grailBonusesSummary');
  if (sumEl) {
    patchInteractiveHtmlV43(sumEl, `
      <div>· 当前冠冕：<span class="font-bold q-unique">${esc(crownTitle)}</span></div>
      <div>· 符语变量下限：<span class="font-bold text-amber-200">${b.rwRollFloorRatio > 0 ? `提升至 ${Math.round(b.rwRollFloorRatio * 100)}%` : '未达 35%（当前 0%）'}</span></div>
      <div>· 基德赌博倍率：<span class="font-bold text-emerald-300">×${b.gheedLuckMult}</span></div>
      <div>· 锻造潜能神恩：<span class="font-bold q-fused">+${b.bonusFp} FP</span></div>
      <div>· 双职基石谐振：<span class="font-bold text-cyan-200">${b.grailSynergyPct ? `${b.grailSynergyPct}%` : '未达 65%（当前 0%）'}</span></div>
      <div>· 全局寻宝 / 离线：<span class="font-bold text-yellow-300">+${b.bonusMf}% MF · 固定 ${b.offlineCapHours || 72}h</span></div>
    `);
  }

  const actBossNames: Record<number, string> = {
    1: '第1幕·安达利尔',
    2: '第2幕·督瑞尔',
    3: '第3幕·墨菲斯托',
    4: '第4幕·迪亚波罗',
    5: '第5幕·巴尔',
  };

  interface GrailUiCard {
    cat: string;
    tipKey: string;
    rawId: string;
    setId?: string;
    iconUri: string;
    name: string;
    sub: string;
    shortSource: string;
    sourceHint: string;
    ok: boolean;
    cls: string;
    codexJumpTab: string | null;
    codexJumpLabel: string | null;
  }

  const allCards: GrailUiCard[] = [
    ...pinUniques.map(u => ({
      cat: 'pinnacle',
      tipKey: `uniq:${u.id}`,
      rawId: u.id,
      iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
      name: u.name,
      sub: `${BASES[u.baseId]?.name || u.baseId} · 巅峰限定圣物`,
      shortSource: '地狱 WT2+ 巅峰死神挑战限定',
      sourceHint: '巅峰限定：地狱绝望巅峰讨伐堕天死神·马萨伊尔专属掉落（终局限定圣物）',
      ok: Game.grail.uniques.has(u.id),
      cls: 'text-cyan-300',
      codexJumpTab: 'mechanics',
      codexJumpLabel: '查看终局挑战 ›',
    })),
    ...regUniques.map(u => {
      const ql = u.qlvl || 30;
      const rTier = getUniqueGrailRarityTier(u);
      const shortSrc = rTier.tier === 'T0' ? '地狱 85+ / 恐怖区' : ql >= 52 ? '噩梦后期 / 地狱首领' : '普通后期 / 噩梦首领';
      return {
        cat: 'uniques',
        tipKey: `uniq:${u.id}`,
        rawId: u.id,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
        name: u.name,
        sub: `${BASES[u.baseId]?.name || u.baseId} · ${rTier.badge}`,
        shortSource: `${shortSrc} (mLvl≥${Math.max(1, ql - 4)})`,
        sourceHint: `掉落出处：怪物等级 mLvl ≥ ${Math.max(1, ql - 4)} · ${shortSrc}`,
        ok: Game.grail.uniques.has(u.id),
        cls: rTier.tier === 'T0' ? 'text-amber-300' : 'q-unique',
        codexJumpTab: 'build_master_guide',
        codexJumpLabel: '查看构筑指南 ›',
      };
    }),
    ...miUniques.map(u => {
      const actNo = u.miBossAct || 1;
      return {
        cat: 'mis',
        tipKey: `uniq:${u.id}`,
        rawId: u.id,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
        name: u.name,
        sub: `${BASES[u.baseId]?.name || u.baseId} · 魔神特绿 (MI)`,
        shortSource: `定点：${actBossNames[actNo] || '守关魔神'}`,
        sourceHint: `定点掉落：${actBossNames[actNo] || '守关魔神'}（固定机制 + 随机词缀栏，已点亮仍可持续追踪刷词缀）`,
        ok: Game.grail.uniques.has(u.id),
        cls: 'text-lime-300',
        codexJumpTab: 'mechanics',
        codexJumpLabel: '查看特绿机制 ›',
      };
    }),
    ...SET_ITEMS.map(si => {
      const fam = SET_FAMILIES[si.setId];
      const famShort = fam ? fam.name.split(' ')[0] : '职业套装';
      const ql = si.qlvl || 55;
      return {
        cat: 'sets',
        tipKey: `set:${si.id}`,
        rawId: si.id,
        setId: si.setId,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'set', setItemId: si.id, baseId: si.baseId }, BASES[si.baseId]?.slot || '') : '',
        name: si.name,
        sub: `${famShort} · ${BASES[si.baseId]?.name || si.baseId}`,
        shortSource: `噩梦+ 首领 / 工坊同套转换`,
        sourceHint: `掉落出处：mLvl ≥ ${Math.max(1, ql - 6)} 精英/魔神，或在工坊执行同套转换`,
        ok: Boolean(Game.grail.sets && Game.grail.sets.has(si.id)),
        cls: 'q-set',
        codexJumpTab: 'class_sets',
        codexJumpLabel: '查看套装效果 ›',
      };
    }),
    ...RUNEWORDS.map(rw => {
      const seqStr = (rw.seq || [])
        .map((rid: string) => {
          const rObj = RUNE_MAP[rid];
          return rObj ? `${rObj.order}#` : rid;
        })
        .join('→');
      const rwBase =
        Object.values(BASES).find((bObj: any) => bObj && matchesRunewordBase(rw, bObj) && (bObj.maxSoc || 0) >= (rw.seq || []).length) ||
        Object.values(BASES).find((bObj: any) => bObj && matchesRunewordBase(rw, bObj));
      const rwLi = calcRunewordEquipLevelInfo(rw);
      return {
        cat: 'runewords',
        tipKey: `rw:${rw.id}`,
        rawId: rw.id,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(rwBase ? { baseId: (rwBase as any).id } : null, (rwBase as any)?.slot || 'weapon') : '',
        name: rw.name,
        sub: `${(rw.seq || []).length}孔 · Lv.${rwLi.reqLvl} · [${seqStr}]`,
        shortSource: `${(rw.seq || []).length}孔白灰底按序唤醒`,
        sourceHint: `唤醒方式：在营地工坊向 ${(rw.seq || []).length} 孔未腐化非魔法底材按序镶入 [${seqStr}]`,
        ok: Game.grail.runewords.has(rw.id),
        cls: 'q-crafted',
        codexJumpTab: 'runewords',
        codexJumpLabel: '查看符语配方 ›',
      };
    }),
    ...RUNES.map(r => {
      const dropWhere =
        r.order <= 11 ? '普通+ 全境 & D2 女伯爵' : r.order <= 22 ? '噩梦+ 女伯爵或三合一升阶' : '地狱高危区或三合一升阶';
      return {
        cat: 'runes',
        tipKey: `rune:${r.id}`,
        rawId: r.id,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(r, 'rune') : '',
        name: r.name,
        sub: `第 ${r.order}# 号古符文`,
        shortSource: dropWhere,
        sourceHint: `获取途径：${dropWhere}`,
        ok: Game.grail.runes.has(r.id),
        cls: 'q-rune',
        codexJumpTab: 'runewords',
        codexJumpLabel: '查关联符语 ›',
      };
    }),
  ];

  // Single unified volume catalog (`15_GRAIL_REFACTOR.md §4.1`)
  const catSpecs = [
    { id: 'all', label: '全部藏品', got: gotAll, tot: totalAll },
    { id: 'pinnacle', label: '巅峰圣物', got: pinGot, tot: pinUniques.length },
    { id: 'uniques', label: '传世暗金', got: regUniqGot, tot: regUniques.length },
    { id: 'mis', label: '魔神特绿', got: miGot, tot: miUniques.length },
    { id: 'sets', label: '职业套装', got: setGot, tot: SET_ITEMS.length },
    { id: 'runewords', label: '符文之语', got: rwGot, tot: RUNEWORDS.length },
    { id: 'runes', label: '古符文', got: runeGot, tot: RUNES.length },
  ];

  const catTabsEl = document.getElementById('grailCategoryTabs');
  if (catTabsEl) {
    patchInteractiveHtmlV43(catTabsEl, catSpecs
      .map(cs => {
        const on = curCat === cs.id;
        const pct = cs.tot <= 0 ? 0 : cs.got >= cs.tot ? 100 : Math.min(99, Math.floor((cs.got * 100) / cs.tot));
        return `
          <button
            type="button"
            data-grail-cat="${cs.id}"
            aria-current="${on ? 'true' : 'false'}"
            class="w-full text-left px-2.5 py-1.5 rounded border transition ${
              on
                ? 'bg-[#241c13] border-[#d5a65c] border-l-2 text-[#e4c99b] font-bold'
                : 'bg-[#15110e] border-[#403427]/60 text-[#d2c6b4] hover:border-[#80623b]'
            }"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="truncate">${on ? '◆ ' : '◇ '}${cs.label}</span>
              <span class="text-[11px] text-[#a4937d] shrink-0">${cs.got}/${cs.tot}</span>
            </div>
            <div class="w-full h-1 mt-1 rounded-full bg-[#0b0908] overflow-hidden">
              <div class="h-full bg-[#d5a65c]" style="width:${pct}%"></div>
            </div>
          </button>
        `;
      })
      .join(''));
  }

  const mobVolEl = document.getElementById('grailMobileVolumeSummary');
  if (mobVolEl) {
    const activeSpec = catSpecs.find(c => c.id === curCat) || catSpecs[0];
    mobVolEl.textContent = `${activeSpec.label} ${activeSpec.got}/${activeSpec.tot} ▾`;
  }

  // Filter Step 1: category ∩ searchQuery (before status filter!)
  const afterCatAndSearch = allCards.filter(c => {
    if (curCat !== 'all' && c.cat !== curCat) return false;
    if (kw && !`${c.name} ${c.sub} ${c.sourceHint} ${c.rawId}`.toLowerCase().includes(kw)) return false;
    return true;
  });
  const countCollectedPre = afterCatAndSearch.filter(c => c.ok).length;
  const countMissingPre = afterCatAndSearch.length - countCollectedPre;

  // Filter Step 2: statusFilter
  const filtered = afterCatAndSearch.filter(c => {
    if (curStatus === 'collected' && !c.ok) return false;
    if (curStatus === 'missing' && c.ok) return false;
    return true;
  });

  // Temporary deep-link reveal (`UI.md` line 7 & X06: "深链目标被过滤时临时显示并注明“来自定位”，返回不污染原筛选")
  let tempDeepCard: GrailUiCard | null = null;
  if (deepLinkTipKey && !filtered.some(c => c.tipKey === deepLinkTipKey)) {
    tempDeepCard = allCards.find(c => c.tipKey === deepLinkTipKey) || null;
  }
  const displayList = tempDeepCard ? [tempDeepCard, ...filtered] : filtered;

  const statusEl = document.getElementById('grailStatusFilterBar');
  if (statusEl) {
    const stDefs = [
      ['all', `全部 (${afterCatAndSearch.length})`],
      ['collected', `已点亮 (${countCollectedPre})`],
      ['missing', `未收集 (${countMissingPre})`],
    ];
    patchInteractiveHtmlV43(statusEl, stDefs
      .map(([sid, lbl]) => {
        const on = curStatus === sid;
        return `<button type="button" data-grail-status="${sid}" aria-pressed="${on ? 'true' : 'false'}" class="px-2.5 py-1 rounded border transition pd-touch-target ${
          on
            ? 'bg-[#2a2013] border-[#d5a65c] text-[#e4c99b] font-bold'
            : 'bg-[#15110e] border-[#403427] text-[#a4937d] hover:text-[#e4c99b]'
        }">${lbl}</button>`;
      })
      .join(''));
  }

  const resCountEl = document.getElementById('grailResultCountLabel');
  if (resCountEl) {
    resCountEl.textContent = `结果 ${filtered.length} 件`;
  }

  // Pinned Detail Panel (`G12, G17`)
  const pinnedEl = document.getElementById('grailPinnedDetailPanel');
  if (pinnedEl) {
    const pCard = pinnedTipKey ? allCards.find(c => c.tipKey === pinnedTipKey) : null;
    if (!pCard) {
      pinnedEl.classList.add('hidden');
      patchInteractiveHtmlV43(pinnedEl, '', true);
    } else {
      pinnedEl.classList.remove('hidden');
      patchInteractiveHtmlV43(pinnedEl, `
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="font-bold text-sm ${pCard.cls}">${pCard.ok ? '✓ ' : '◇ '}${esc(pCard.name)}</div>
            <div class="text-[11px] text-[#a4937d] mt-0.5">${esc(pCard.sub)}</div>
          </div>
          <button type="button" id="btnCloseGrailPinnedDetail" class="ruin-btn px-2 py-0.5 text-xs text-[#d2c6b4]">关闭 ✕</button>
        </div>
        <div class="text-xs text-[#d2c6b4]">${esc(pCard.sourceHint)}</div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#403427]">
          <span class="text-[11px] mono-num ${pCard.ok ? 'text-emerald-300' : 'text-[#d5a65c]'}">${
            pCard.ok ? '状态：同域圣杯永久点亮' : '状态：尚未点亮（安全入库或营地制作后点亮）'
          }</span>
          ${
            pCard.codexJumpTab
              ? `<button type="button" data-grail-goto-codex="${pCard.codexJumpTab}" data-grail-goto-id="${esc(pCard.rawId)}" class="ruin-btn-ember px-2.5 py-1 text-xs font-semibold">${esc(pCard.codexJumpLabel)}</button>`
              : ''
          }
        </div>
      `);
    }
  }

  // Return banner visibility
  const retBar = document.getElementById('grailCrossPageReturnBar');
  if (retBar) {
    if ((Game as any)._crossPageOriginStack?.length > 0 && Game.activeTab === 'grail') {
      retBar.classList.remove('hidden');
    } else {
      retBar.classList.add('hidden');
    }
  }

  const gridEl = document.getElementById('grailCollectionGrid');
  if (gridEl) {
    if (displayList.length === 0) {
      const activeSpec = catSpecs.find(c => c.id === curCat) || catSpecs[0];
      const volCompleteEmpty = !kw && curStatus === 'missing' && activeSpec.tot > 0 && activeSpec.got === activeSpec.tot;
      patchInteractiveHtmlV43(gridEl, volCompleteEmpty
        ? `<div class="col-span-full py-6 text-center text-xs text-emerald-300">✓ 本卷已集齐（${activeSpec.got}/${activeSpec.tot}）</div>`
        : `<div class="col-span-full py-6 text-center text-xs text-[#a4937d]">当前条件无匹配藏品${kw ? `（查询：「${esc(rawQuery.trim())}」）` : ''}，可点击右上「重置筛选」恢复全部</div>`);
    } else {
      patchInteractiveHtmlV43(gridEl, displayList
        .map(c => {
          const isTemp = tempDeepCard && c.tipKey === tempDeepCard.tipKey;
          const isPinned = pinnedTipKey === c.tipKey;
          return `
            <div
              tabindex="0"
              role="button"
              data-grail-tip="${esc(c.tipKey)}"
              data-grail-card-open="${esc(c.tipKey)}"
              aria-expanded="${isPinned ? 'true' : 'false'}"
              class="pd-grail-card p-2.5 rounded border ${
                isTemp
                  ? 'bg-[#261d12] border-[#d5a65c] ring-1 ring-[#d5a65c]'
                  : c.ok
                    ? 'bg-[#1c1713] border-[#80623b]'
                    : 'bg-[#15110e] border-[#403427]'
              } hover:border-[#d5a65c] transition text-xs flex flex-col sm:flex-row items-center sm:items-start gap-2.5 text-center sm:text-left cursor-pointer"
            >
              <div class="w-11 h-11 rounded bg-[#0b0908] border border-[#403427] flex items-center justify-center shrink-0 ${c.ok ? '' : 'grayscale opacity-75'}">
                ${
                  c.iconUri
                    ? `<img src="${esc(c.iconUri)}" alt="" class="w-9 h-9 object-contain" />`
                    : `<span class="text-sm text-[#a4937d]">◈</span>`
                }
              </div>
              <div class="min-w-0 flex-1 space-y-0.5 w-full">
                <div class="flex items-center justify-center sm:justify-between gap-1">
                  <span class="font-bold ${c.ok ? c.cls : 'text-[#e4c99b]'} truncate">${esc(c.name)}</span>
                  <span class="text-[11px] shrink-0 ${c.ok ? 'text-emerald-300 font-bold' : 'text-[#a4937d]'}">${c.ok ? '✓' : '◇'}</span>
                </div>
                <div class="text-[11px] text-[#a4937d] truncate">${esc(c.sub)}</div>
                <div class="text-[11px] ${c.ok ? 'text-[#d2c6b4]' : 'text-[#d5a65c]'} truncate">${
                  isTemp ? '【来自定位】' : c.ok ? '已点亮' : `未收集 · ${esc(c.shortSource)}`
                }</div>
              </div>
            </div>
          `;
        })
        .join(''));
    }
  }
}

let _lastSyncedActiveTabV43 = '';
let scrollIdleTimer: ReturnType<typeof setTimeout> | undefined;
let pendingScrollRender = false;

function onViewScroll(ev: Event) {
  if ((ev.target as HTMLElement)?.id === 'combatLogList') return;
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => {
    scrollIdleTimer = undefined;
    if (pendingScrollRender) renderAll({ passiveBackgroundTick: true });
  }, 160);
}

export function renderAll(options?: { readonly passiveBackgroundTick?: boolean; readonly activeTabOnly?: boolean }) {
  ensureGlobalFocusGuardFlushBoundV43(() => {
    renderAll();
  });
  const passive = Boolean(options?.passiveBackgroundTick);
  if (!passive) markActiveUiInteractionV49();
  const activeTab = String(Game.activeTab || 'battle');
  const onlyActive = Boolean(options?.activeTabOnly) && ['battle', 'character', 'inventory', 'workshop', 'gambit', 'grail', 'codex'].includes(activeTab);
  const tabChanged = activeTab !== _lastSyncedActiveTabV43;

  if (!_lastSyncedActiveTabV43) document.addEventListener('scroll', onViewScroll, { passive: true, capture: true });
  if (passive && !tabChanged && scrollIdleTimer !== undefined) {
    pendingScrollRender = true;
    return;
  }
  pendingScrollRender = false;
  if (typeof ProgressiveUiRuntime !== 'undefined') ProgressiveUiRuntime.sync(passive && !tabChanged && activeTab === 'battle');
  renderHud(passive && !tabChanged);
  if (activeTab !== 'battle' && typeof Stage9Runtime !== 'undefined') Stage9Runtime.updateDockVitals();
  if ((!passive && !onlyActive) || tabChanged && activeTab === 'battle' || activeTab === 'battle') renderRoguelikeMap();
  if (!onlyActive || activeTab === 'battle') renderBattleDynamic(passive && !tabChanged);
  if ((!passive && !onlyActive) || activeTab === 'battle') renderCombatLogs(passive && !tabChanged);

  const runTabView = (viewDomIds: readonly string[], allowedTabs: readonly string[], fn: () => void) => {
    if ((onlyActive || (passive && !tabChanged)) && !allowedTabs.includes(activeTab)) return;
    if (passive && typeof document !== 'undefined') {
      for (const vid of viewDomIds) {
        if (isInteractiveControlFocusedInsideV43(document.getElementById(vid))) {
          markPassiveFocusGuardDeferredV43();
          return;
        }
      }
    }
    fn();
  };

  runTabView(['view-inventory'], ['inventory'], () => renderInventoryView(passive && !tabChanged));
  runTabView(['view-workshop'], ['workshop', 'gambit'], () => renderWorkshopView());
  runTabView(['view-character', 'view-workshop', 'view-gambit'], ['character', 'workshop', 'gambit'], () => renderGambitAndAtlasView());
  runTabView(['view-grail'], ['grail'], () => renderGrailView());
  if (typeof SanctuaryBuildAndCodex !== 'undefined') {
    if (typeof SanctuaryBuildAndCodex.evaluateAndCelebrateBreakpoints === 'function') {
      SanctuaryBuildAndCodex.evaluateAndCelebrateBreakpoints(false);
    }
    SanctuaryBuildAndCodex.syncUnspentBadges();
    runTabView(['view-character'], ['character'], () => SanctuaryBuildAndCodex.renderCharacterSheetView({ deferTelemetry: true }));
    runTabView(['view-codex'], ['codex'], () => SanctuaryBuildAndCodex.renderCodexView());
  }
  if ((!passive && !onlyActive) || activeTab === 'character' || activeTab === 'codex' ||
      document.getElementById('v41CampfireAndArchivePanel')?.classList.contains('hidden') === false) {
    renderV4BuildTelemetryDom();
  }
  _lastSyncedActiveTabV43 = activeTab;
}


export const pushLogUi = pushLog;
export const showToastUi = showToast;
export function renderAllUi(options?: { readonly passiveBackgroundTick?: boolean; readonly activeTabOnly?: boolean }): void {
  renderAll(options);
  coreSimStore.notify();
}
