import { isTabLeaseActiveForClocks } from './v41TabLeaseUiController';
import { renderMobilityTimingsV48 } from './mobilityUiV48';
import { renderCampfireStep1MasteriesSummaryHtmlV47 } from './v47AllPagesAndStageUi';
import { syncLiveVitalsToAggregatedCaps } from '../../core-sim/formulas/statsAndPierce';
import { offlineRuntimeBlockedV42 } from '../../core-sim/v4/hostSession/offlineLiveRuntimeV42';
import { hasPendingV41SettlementsV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { exportWholeArchiveV42, importWholeArchiveV42 } from './bundleArchiveUiV42';
import { replaceHtmlPreservingDetails } from './detailsState';
import { V4_POINT_BUDGET as limits } from '../../core-sim/v4/contracts/ids';
import { computeSoftOffensivePointsV4 } from '../../core-sim/v4/foundation/softCurves';
import { V4_STATIC_REGISTRY_BUNDLE as registry } from '../../core-sim/v4/masteries/registry';
import { channelText, pairEffect, triggerText } from './masteryCopy';
import { secondaryGuide, skillGuide } from './skillGuide';
import { buildLiveSkillEvalContextV43, MASTERY_ALLOC_ORDER_ZH_V43 } from './skillPointBreakdownV43';
import { secondaryOptionsV4, inspectHostAllocationV4 } from '../../core-sim/v4/hostSession/v41BuildSyncHelperV4';
import { CAMPFIRE_8_ARC_ORDER_V4, CAMPFIRE_8_PIONEER_PROFILES_V3, validateCampfireHeroNameV3, buildCampfireOrderedPairPreviewV3 } from '../../core-sim/v4/hostSession/campfireProfilesV4';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { codexPresentation, type CodexPresentationHost } from './codexPresentation';
import { renderActiveSessionCapBadgesCardHtmlV43 } from './v41EquipCompareAndSmartWear';
import { renderV4BuildTelemetryDom } from './v4UiBridgeController';
import { renderCharacterOverviewAndSourceTreeV44 } from './v44CharacterDiagnosticsUi';
import {
  hasPendingCodexContextReturnV44,
  pushCodexContextSnapshotV44,
  syncCodexReturnButtonDomV44,
} from './v44GrailAndCodexLoopUi';
import {
  openV41InventoryDefeatPrepV44,
  openV41InventoryFilteredToV44,
} from './v41MainInventoryController';
import { openAltarDefeatGemPrepV44 } from './v41MainWorkshopController';
import {
  closeSecSwitchDiffModalV44,
  openOrRefreshSecSwitchDiffModalV44,
  readPendingSecSwitchSelectionV44,
  renderMasteryHeaderBarV44,
  renderPrimarySkillCardsV44,
  renderSecondaryFourCardsDomV44,
  type SecDiffModalModeV44,
} from './v44MasteryCardsUi';
/**
 * Campfire Lobby, 65/35 Character Skill Sheet & Official Horadric Codex UI Controller (`codexAndBuildController.ts`)
 * Extends pure headless `BuildSynergyCore` (`src/core-sim/formulas/buildSynergyEngine.ts`).
 */
import {
  MASTERY_DEFS, MASTERY_SKILL_KITS, getDualClassTitle, isSlotClassExpertiseMode, getSlotEffectiveTitle
} from '../../core-sim/data';
import type { DifficultyId } from '../../core-sim/types';
import { Game } from '../../core-sim/state';
import { renderSafeHtml, renderSafeHtmlIfChanged } from './renderSafeHtml';
import { escHtmlV41 } from './v41ItemFormatterZh';
import { copyTextSafe } from './copyTextSafe';
import {
  BuildSynergyCore, buildDualMasteryAllocationPlan, getHeroAggregatedStats, getEffectiveHeroSkillBonus,
  Stage7Runtime, ChronicleRuntime, syncV41HeroProgressionFromHostSlotV4, ensureSlotQuestRewards,
  computeHeroBreakpointLadder, getHeroXpProgressSnapshot,
  getMasteryPluginV2, getPrimaryDoctrineV2, getSecondaryDoctrineV2,
  getActiveSlotBranchProfileV4, getClassExpertiseViewV4, getMasteryDualBranchSpecsV4, resolveEffectiveBranchChoiceV4,
  listMasteryPluginsV2, syncSlotCharBuildV2,
  hasDuplicateHostSlotsV43, repairDuplicateHostSlotsV43
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll, renderGambitAndAtlasView
} from './hudAndViewsController';
import { switchMainTabUi as switchMainTab, closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';

function campfireProfile(key: string) {
  const profiles = CAMPFIRE_8_PIONEER_PROFILES_V3;
  return Object.prototype.hasOwnProperty.call(profiles, key) ? profiles[key as keyof typeof profiles] : undefined;
}

const controller = Object.assign(BuildSynergyCore, {
  _bpSnapshotsBySlot: Object.create(null) as Record<string, ReturnType<typeof computeHeroBreakpointLadder>>,
  _bpHighWaterBySlot: Object.create(null) as Record<string, {
    bestActionFrames: number;
    bestFhrFrames: number;
    bestMfTierIdx: number;
    flags: Record<string, boolean>;
  }>,
  _recentAscensionsBySlot: Object.create(null) as Record<string, { list: Array<{ key: string; title: string; detail: string; ts: number }>; lastBanner: string }>,

  _computePermanentBreakpointLadderV43(sl: any) {
    const c: any = typeof Game !== 'undefined' ? Game.combat : null;
    const transientKeys = [
      'gravityWardTicks', 'shadowFadeTicks', 'feralRageTicks',
      'battleCryBuffTicks', 'holyShieldBuffTicks', 'inquisitorSealTicks', 'chillingArmorTicks',
    ];
    const saved: Record<string, number> = {};
    if (c) {
      for (const k of transientKeys) {
        if (c[k]) {
          saved[k] = c[k];
          c[k] = 0;
        }
      }
    }
    try {
      return computeHeroBreakpointLadder(null, sl);
    } finally {
      if (c) {
        for (const [k, v] of Object.entries(saved)) c[k] = v;
      }
    }
  },

  _isActiveV41AlignedWithHostSlotV43(sl: any): boolean {
    const v41 = (globalThis as any).PerpetualDuskV41?.session;
    if (!v41 || typeof v41.getSession !== 'function' || !sl || sl.isStandbyPreview) return true;
    const sess = v41.getSession();
    const expectedDomain = sl.realm === 'hardcore' ? 'expert' : 'normal';
    if (sess.domain !== expectedDomain) return false;
    if (sl._v41SlotId && sess.slotId !== sl._v41SlotId) return false;
    return true;
  },

  _buildHighWaterMarkFromLadderV43(bp: any, diff: string) {
    const flags: Record<string, boolean> = {};
    if (diff !== 'normal' && bp.allResCapped) flags[`res_cap:${diff}`] = true;
    if (bp.drMaxed) flags.dr_cap = true;
    if (bp.defAvoidMaxed) flags[`avoid_cap:${bp.defAvoidLabel}`] = true;
    if (bp.str156) flags.str_156 = true;
    if (bp.dex136) flags.dex_136 = true;
    if (bp.ene120) flags.ene_120 = true;
    return {
      bestActionFrames: bp.actionFrames,
      bestFhrFrames: bp.fhrFrames,
      bestMfTierIdx: bp.mfTierIdx,
      flags,
    };
  },

  resetSlotBreakpointBaseline(slotArg: { slotId: string; difficulty?: DifficultyId } | null = null) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    const sl = slotArg || (hasCr ? ChronicleRuntime.getActiveSlot() : null);
    if (!sl) return;
    const bp = this._computePermanentBreakpointLadderV43(sl);
    const hwm = this._buildHighWaterMarkFromLadderV43(bp, sl.difficulty || 'normal');
    this._bpSnapshotsBySlot[sl.slotId] = bp;
    this._bpHighWaterBySlot[sl.slotId] = hwm;
    sl._bpHighWaterV43 = { ...hwm, flags: { ...hwm.flags } };
  },

  evaluateAndCelebrateBreakpoints(forceSilentBaseline = false) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr || this.campfireInFlightCreate) return [];
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore || sl.isStandbyPreview) return [];
    if (!this._isActiveV41AlignedWithHostSlotV43(sl)) return [];

    const cur = this._computePermanentBreakpointLadderV43(sl);
    const diff = sl.difficulty || 'normal';
    let hwm = this._bpHighWaterBySlot[sl.slotId] || (sl._bpHighWaterV43
      ? {
          bestActionFrames: Number(sl._bpHighWaterV43.bestActionFrames ?? cur.actionFrames),
          bestFhrFrames: Number(sl._bpHighWaterV43.bestFhrFrames ?? cur.fhrFrames),
          bestMfTierIdx: Number(sl._bpHighWaterV43.bestMfTierIdx ?? cur.mfTierIdx),
          flags: { ...(sl._bpHighWaterV43.flags || {}) },
        }
      : null);
    this._bpSnapshotsBySlot[sl.slotId] = cur;

    if (!hwm || forceSilentBaseline) {
      const seeded = this._buildHighWaterMarkFromLadderV43(cur, diff);
      this._bpHighWaterBySlot[sl.slotId] = seeded;
      sl._bpHighWaterV43 = { ...seeded, flags: { ...seeded.flags } };
      return [];
    }

    const upgrades: Array<{ key: string; title: string; detail: string }> = [];
    if (cur.actionFrames < hwm.bestActionFrames) {
      const prevBestF = hwm.bestActionFrames;
      hwm.bestActionFrames = cur.actionFrames;
      upgrades.push({
        key: 'action_bp',
        title: `${cur.primaryAxisLabel}晋升 ${cur.actionFrames} 帧!`,
        detail: `主攻帧率由 ${prevBestF}F → ${cur.actionFrames}F (${cur.attacksPerSec}次/秒)`
      });
    }
    if (cur.fhrFrames < hwm.bestFhrFrames) {
      const prevBestFhr = hwm.bestFhrFrames;
      hwm.bestFhrFrames = cur.fhrFrames;
      upgrades.push({
        key: 'fhr_bp',
        title: `打击恢复晋升 ${cur.fhrFrames} 帧档!`,
        detail: `受击硬直由 ${prevBestFhr}F → ${cur.fhrFrames}F (当前 ${cur.curFhr}% FHR)`
      });
    }
    const resFlagKey = `res_cap:${diff}`;
    if (diff !== 'normal' && cur.allResCapped && !hwm.flags[resFlagKey]) {
      hwm.flags[resFlagKey] = true;
      upgrades.push({
        key: 'res_cap',
        title: '四系元素抗性全满达标!',
        detail: `电${cur.res.light.val}% / 火${cur.res.fire.val}% / 冰${cur.res.cold.val}% / 毒${cur.res.pois.val}% 全线封顶`
      });
    }
    if (cur.drMaxed && !hwm.flags.dr_cap) {
      hwm.flags.dr_cap = true;
      upgrades.push({
        key: 'dr_cap',
        title: '物理伤害减免达成 50% 铁壁上限!',
        detail: '正面硬抗深渊重击能力质变'
      });
    }
    const avoidFlagKey = `avoid_cap:${cur.defAvoidLabel}`;
    if (cur.defAvoidMaxed && !hwm.flags[avoidFlagKey]) {
      hwm.flags[avoidFlagKey] = true;
      upgrades.push({
        key: 'avoid_cap',
        title: `${cur.defAvoidLabel}达成 ${cur.defAvoidCap}% 满档极境!`,
        detail: `${cur.defAvoidLabel}已叠满上限 ${cur.defAvoidCap}%`
      });
    }
    if (cur.str156 && !hwm.flags.str_156) {
      hwm.flags.str_156 = true;
      upgrades.push({ key: 'str_156', title: '156 力量【重装君主统御】觉醒!', detail: '解锁 +4%物免 / +8%全抗 / +5%压碎打击' });
    }
    if (cur.dex136 && !hwm.flags.dex_136) {
      hwm.flags.dex_136 = true;
      upgrades.push({ key: 'dex_136', title: '136 敏捷【幻化剑圣极意】觉醒!', detail: '解锁 +10%攻速 / +6%压碎 / 1.62×暴伤' });
    }
    if (cur.ene120 && !hwm.flags.ene_120) {
      hwm.flags.ene_120 = true;
      upgrades.push({ key: 'ene_120', title: '120 精力【赫拉迪姆冥思护盾】觉醒!', detail: '解锁 +6%FCR 与 22%~32% 法力抵伤结界' });
    }
    if (cur.mfTierIdx > hwm.bestMfTierIdx) {
      hwm.bestMfTierIdx = cur.mfTierIdx;
      const hitMf = [100, 200, 300, 400][cur.mfTierIdx - 1] || cur.curMf;
      upgrades.push({ key: 'mf_bp', title: `MF 寻宝突破 ${hitMf}% 黄金圣杯阶!`, detail: `当前 ${cur.curMf}% MF (有效暗金寻宝 +${cur.effUniqMf}%)` });
    }
    this._bpHighWaterBySlot[sl.slotId] = hwm;
    sl._bpHighWaterV43 = { ...hwm, flags: { ...hwm.flags } };

    if (upgrades.length > 0) {
      const nowTs = Date.now();
      const rec = this._recentAscensionsBySlot[sl.slotId] || { list: [], lastBanner: '' };
      for (const u of upgrades) {
        rec.list = [{ ...u, ts: nowTs }, ...rec.list.filter((x: { key: string }) => x.key !== u.key)].slice(0, 6);
      }
      const lead = upgrades[0];
      rec.lastBanner = `${lead.title} · ${lead.detail}`;
      this._recentAscensionsBySlot[sl.slotId] = rec;

      if (typeof SoundFx !== 'undefined') {
        if (typeof SoundFx.forgeAwakenChord === 'function') SoundFx.forgeAwakenChord();
        else if (typeof SoundFx.holyChord === 'function') SoundFx.holyChord();
      }
      if (typeof StageBridge !== 'undefined' && typeof StageBridge.triggerBreakpointAscensionFx === 'function') {
        StageBridge.triggerBreakpointAscensionFx(lead.title, lead.detail);
      }
      pushLog(`⚡【关键档位突破】${upgrades.map(u => `${u.title}（${u.detail}）`).join('；')}！`, 'text-amber-300 font-bold');
      showToast(`⚡ 档位突破！${lead.title} (${lead.detail})`, 'gold');
    }
    return upgrades;
  },

  syncUnspentBadges() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    const pools = this.getPointPools(sl);
    const totalUnspent = pools.unspentStat + pools.unspentSkill;
    for (const badgeId of ['navUnspentPtsBadge', 'dockUnspentPtsBadge']) {
      const badge = document.getElementById(badgeId);
      if (badge) {
        badge.classList.toggle('hidden', totalUnspent <= 0);
        badge.textContent = `+${totalUnspent}`;
      }
    }
  },

  renderBattleCardUnspentAlertHtml() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return '';
    const sl = ChronicleRuntime.getActiveSlot();
    const pools = this.getPointPools(sl);
    if (pools.unspentStat <= 0 && pools.unspentSkill <= 0) return '';
    return `
      <button type="button" data-goto-charsheet="1" class="w-full mt-1 px-2.5 py-1 bg-[#241b0f] hover:bg-[#332615] border border-[#b89252] text-[#f3dc99] text-[11px] mono-num flex items-center justify-between transition">
        <span>✦ 升级待分配：<strong>+${pools.unspentStat} 属性点</strong> · <strong>+${pools.unspentSkill} 技能点</strong></span>
        <span class="underline">前往加点 [C] →</span>
      </button>
    `;
  },

  renderV3CharacterPresetsAndSharePanel(sl: any) {
    const slotsRow = document.getElementById('charV3PresetSlotsRow');
    const diagRow = document.getElementById('charV3PerturbAndGoalRow');
    if (!slotsRow && !diagRow) return;
    const sess = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.v3Session : null;
    if (!sess || !sl || sl.isStandbyPreview) {
      if (slotsRow) {
        slotsRow.innerHTML = `<div class="col-span-full text-[11px] text-[#8F8270]">创建或选择正式先驱后可使用配装方案槽与流派目标分享码。</div>`;
      }
      diagRow?.replaceChildren();
      return;
    }

    const domain = sl.realm === 'hardcore' ? 'expert' : 'normal';
    const snap = sess.getDomainSnapshot(domain);
    const v3Slot = snap.slots[sl.slotId];
    if (!v3Slot) {
      if (slotsRow) {
        slotsRow.innerHTML = `<div class="col-span-full text-[11px] text-[#8F8270]">当前角色为隔离测试档案，不写入正式先驱方案槽。</div>`;
      }
      diagRow?.replaceChildren();
      return;
    }

    const unlockedCnt = (v3Slot.unlockedDifficulty || 'normal') === 'normal' ? 1 : 6;
    if (slotsRow) {
      const cells: string[] = [];
      for (let i = 0; i < 6; i++) {
        const locked = i >= unlockedCnt;
        const presetId = `preset_${i + 1}`;
        const saved = (v3Slot.loadouts || []).find((x: any) => x.loadoutId === presetId);
        if (locked) {
          cells.push(`
            <div class="p-2 bg-[#12100E] border border-[#262019] text-[#786D5E] flex items-center justify-between gap-1">
              <span>🔒 方案槽 ${i + 1}</span>
              <span class="text-[10px]">噩梦解锁</span>
            </div>
          `);
        } else {
          const title = saved ? escHtmlV41(saved.name) : `空槽 ${i + 1}`;
          cells.push(`
            <div class="p-2 bg-[#15120F] border border-[#3B3023] flex flex-wrap items-center justify-between gap-1">
              <span class="font-semibold text-[#E8D7B8] truncate max-w-[110px]">槽${i + 1} · ${title}</span>
              <div class="flex items-center gap-1">
                <button type="button" data-v3-preset-save="${presetId}" class="ruin-btn px-1.5 py-0.5 text-[10px]">存入</button>
                ${saved ? `<button type="button" data-v3-preset-apply="${presetId}" class="ruin-btn-ember px-1.5 py-0.5 text-[10px] font-semibold">启用</button>` : ''}
              </div>
            </div>
          `);
        }
      }
      renderSafeHtml(slotsRow, cells.join(''));
    }

    if (diagRow) {
      sess.selectActiveSlot(domain, sl.slotId);
      const pert = sess.evaluatePerturbations(sl.slotId);
      const diag = sess.diagnoseBuildGoal(sl.slotId);
      const top3 = (pert?.rankings || [])
        .slice(0, 3)
        .map((r: any, idx: number) => `#${idx + 1} ${r.labelZh}(+${Number(r?.dpsGainPct ?? r?.deltaValue ?? 0).toFixed(1)}%)`)
        .join(' · ');
      const goalTitle = diag?.goalDiag?.matchedTemplate
        ? `识别流派【${diag.goalDiag.matchedTemplate.titleZh}】`
        : '默认路线目标';
      const firstGap = diag?.codexGap?.[0]?.gapSummaryZh || '核心机制与抗性基线正常';
      renderSafeHtml(diagRow, `
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="text-[#D9C7A7] font-semibold">📈 边际收益前三：<span class="text-amber-200 mono-num">${top3 || '待采样'}</span></span>
          <button type="button" data-v3-goto-codex-gap="1" class="ruin-btn px-2 py-0.5 text-[10px] text-[#E3C678]">📖 定位圣典缺口 ›</button>
        </div>
        <div class="text-[10px] text-[#A89B87]">🎯 ${goalTitle} · 诊断：${firstGap}</div>
      `);
    }
  },

  renderCharacterSheetView({ deferTelemetry = false } = {}) {
    if (Game.activeTab !== 'character') return;
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl) return;
    const b = this.ensureBuild(sl);
    const pools = this.getPointPools(sl);
    const st = getHeroAggregatedStats();
    const priPlugTop = getMasteryPluginV2(sl.primaryMastery || 'storm_sorcery');
    const secPlugTop = getMasteryPluginV2(sl.secondaryMastery || 'horadric_arcanist');
    const priDef = MASTERY_DEFS[sl.primaryMastery] || { name: priPlugTop.name, short: priPlugTop.shortName, genderSign: '✦', gender: '先驱' };
    const secDef = MASTERY_DEFS[sl.secondaryMastery] || { name: secPlugTop.name, short: secPlugTop.shortName, genderSign: '❖', gender: '辅修' };
    const isPure = (sl.seasonId || 'standard').startsWith('pioneer');

    const hdrLvlEl = document.getElementById('charHeaderLevelBadge');
    if (hdrLvlEl) hdrLvlEl.textContent = `Lv.${sl.level}`;
    const isExpTop = isSlotClassExpertiseMode(sl);
    const effTitleTop = getSlotEffectiveTitle(sl);
    const hdrDualEl = document.getElementById('charHeaderDualClassLine');
    if (hdrDualEl) {
      hdrDualEl.textContent = isExpTop
        ? `${effTitleTop} · ${priDef.name}（本职精研）`
        : `${effTitleTop} · ${priDef.name} / ${secDef.name}`;
    }
    const titleEl = document.getElementById('charSheetTitle');
    if (titleEl) {
      titleEl.textContent = hdrLvlEl
        ? String(sl.heroName || '先驱')
        : isExpTop
          ? `Lv.${sl.level} ${sl.heroName} · 【${effTitleTop}】（${priDef.name} ${priDef.genderSign}${priDef.gender} · 单职宗师）`
          : `Lv.${sl.level} ${sl.heroName} · 【${effTitleTop}】（${priDef.name} ${priDef.genderSign}${priDef.gender} / 辅修${secDef.name}）`;
    }
    const sTag = document.getElementById('charSheetSeasonTag');
    const qr = ensureSlotQuestRewards(sl);
    const qSummary = `章节赐福: 技能书+${qr.bonusSkillPts}/3 · 黄金鸟生命+${qr.bonusBaseLife}/60 · 安雅全抗+${qr.anyaAllRes}%/30% · 拉苏克免材券×${qr.larzukVouchers}`;
    sTag.textContent = `${isPure ? '🔥 纯净开荒' : '常规开荒'} (${sl.realm === 'hardcore' ? '专家模式' : '普通模式'}) · ${qSummary}`;
    document.getElementById('charUnspentSummaryBadge').textContent = `${sl.allocationReview ? '旧档待确认：'+sl.allocationReview.reason+'，请点洗点免费重分配。' : ''}剩余 属性 ${pools.unspentStat}/${pools.freeAttributePoints} · 主 ${pools.unspentPrimary}/${pools.maxPrimaryPoints} · 副 ${pools.unspentSecondary}/${pools.maxSecondaryPoints}（10级解锁）· 普通里程碑 ${pools.normalMilestonesCleared}/5，任务不重复发点`;
    const absTok = (typeof Stage7Runtime !== 'undefined') ? (Stage7Runtime.absolutionTokens || 0) : 0;
    document.getElementById('respecCountLabel').textContent = `${b.respecTokens ?? 3}${absTok > 0 ? ` (+徽章×${absTok})` : ''}`;
    const delHeroBtn = document.getElementById('btnDeleteActiveHero');
    if (delHeroBtn) {
      const armed = ChronicleRuntime.armedDeleteSlotId === sl.slotId;
      delHeroBtn.textContent = armed ? `⚠ 确认删除【${sl.heroName}】?` : '🗑 归隐删除角色';
      delHeroBtn.className = armed
        ? 'px-3 py-1.5 bg-red-800 border border-red-300 text-white font-bold'
        : 'ruin-btn px-3 py-1.5 text-[#e5989b] border-[#6b2d2c]';
    }
    const _stBadge = document.getElementById('statPtsRemainBadge'); if (_stBadge) _stBadge.textContent = `${pools.unspentStat}`;
    const _skBadge = document.getElementById('skillPtsRemainBadge'); if (_skBadge) _skBadge.textContent = `${pools.unspentSkill}`;
    const comboSmartBtn = document.getElementById('btnSmartAllocComboAll');
    if (comboSmartBtn) {
      const livePlan = buildDualMasteryAllocationPlan(sl.primaryMastery, sl.secondaryMastery, b.doctrine || 'A', b.secDoctrine || 'A', sl);
      comboSmartBtn.setAttribute('title', `【${livePlan.archetypeTitle}】一键配点，按当前主副预算分别分配，保留已投点数`);
    }

    const bp = computeHeroBreakpointLadder(st, sl);
    const recAsc = this._recentAscensionsBySlot[sl.slotId] || { list: [], lastBanner: '' };
    const isFreshAsc = (k: string) => recAsc.list.some((x: any) => x.key === k && (Date.now() - x.ts) < 45000);
    const ascBadge = (k: string) => isFreshAsc(k)
      ? '<span class="ml-1 px-1.5 py-0.2 rounded bg-amber-500/25 border border-amber-300 text-amber-200 text-[10px] font-extrabold animate-pulse">★刚突破!</span>'
      : '';

    const xpSnap = getHeroXpProgressSnapshot(sl);
    const xpCardEl = document.getElementById('charSheetXpProgressCard');
    if (xpCardEl) {
      const segTicks = Array.from({ length: 9 }).map((_, idx) => `<span class="absolute top-0 bottom-0 w-px bg-black/65" style="left:${(idx + 1) * 10}%"></span>`).join('');
      const effTone = xpSnap.isMaxLevel
        ? 'text-emerald-300 font-bold'
        : (xpSnap.xpPenaltyState === 'zero_cliff' ? 'text-red-300 font-bold' : (xpSnap.xpPenaltyState === 'warn' ? 'text-amber-300' : 'text-emerald-300'));
      const effNote = xpSnap.isMaxLevel
        ? '★ 已登顶庇护所 Lv.99 满级天梯王座'
        : xpSnap.isCamp
          ? '当前在罗格营地休整 · 出征任意裂隙或古路点即可获取经验'
          : xpSnap.xpPenaltyState === 'zero_cliff'
            ? `⛔ 超过当前区域 (Lv.${xpSnap.effZoneLvl}) ≥13 级触发 0% 经验衰减，请晋升下一幕/难度或开启恐怖地带`
            : `当前区域 Lv.${xpSnap.effZoneLvl}${xpSnap.isTz ? '(⚡TZ+45%)' : ''} · 经验效率 ${xpSnap.xpEffPct}% · 预计约 ~${xpSnap.estWavesToLevel} 波升级 (~${(xpSnap.estXpPerWave || 0).toLocaleString()}/波)`;
      renderSafeHtmlIfChanged(xpCardEl, `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-400/80 text-amber-200 font-extrabold">${xpSnap.isMaxLevel ? '★ Lv.99 MAX' : `Lv.${xpSnap.level} → Lv.${xpSnap.nextLevel}`}</span>
            <span class="text-[#efe0c4] font-bold">${xpSnap.isMaxLevel ? '天梯经验已圆满' : `经验进度 ${xpSnap.pct}%`}</span>
          </div>
          <span class="text-[11px] text-amber-300 font-semibold">${xpSnap.isMaxLevel ? '已解锁全部等级潜能' : `还差 ${xpSnap.remainXp.toLocaleString()} 经验升级`}</span>
        </div>
        <div class="relative w-full h-2.5 rounded-full bg-black/90 border border-amber-700/70 overflow-hidden shadow-inner">
          <div class="h-full bg-gradient-to-r from-amber-700 via-amber-400 to-yellow-200 transition-all duration-200" style="width:${xpSnap.barWidthPct}%"></div>
          ${segTicks}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          <span class="text-[#cbb99d]">当前累计: <strong class="text-amber-100">${xpSnap.isMaxLevel ? 'MAX' : `${xpSnap.curXp.toLocaleString()} / ${xpSnap.reqXp.toLocaleString()}`}</strong></span>
          <span class="text-sky-200">🎯 下一境界: ${xpSnap.nextMilestone.label}</span>
        </div>
        <div class="text-[10px] ${effTone} pt-0.5 border-t border-[#2c2319]">${effNote}</div>
      `);
    }

    const bannerEl = document.getElementById('charBreakpointAscensionBanner');
    if (bannerEl) {
      renderSafeHtmlIfChanged(bannerEl, `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded border text-[11px] font-bold ${bp.powerRank.cls}">${bp.powerRank.title}</span>
            <span class="text-[#d9c7a7] font-semibold">主攻 <strong class="text-amber-300">${bp.actionFrames}帧</strong> (${bp.attacksPerSec}/s) · 硬直 <strong class="text-sky-300">${bp.fhrFrames}帧</strong></span>
          </div>
          <span class="text-[11px] ${(sl.difficulty || 'normal') === 'normal' ? 'text-stone-400' : (bp.allResCapped ? 'text-emerald-300 font-bold' : 'text-amber-300/90')}">${(sl.difficulty || 'normal') === 'normal' ? '普通难度 (0%抗性惩罚)' : (bp.allResCapped ? '★ 四抗已满上限' : '⚠ 四抗未满75%')}</span>
        </div>
        ${recAsc.lastBanner ? `<div class="mt-1.5 pt-1.5 border-t border-amber-500/30 text-[11px] text-amber-200 font-bold flex items-center justify-between gap-2"><span>⚡ 最新档位突破：${recAsc.lastBanner}</span><span class="text-[10px] text-emerald-300 shrink-0">✓ 晋升生效中</span></div>` : `<div class="mt-1 text-[10px] text-[#9b8d77]">提示：换装、镶嵌符文/宝珠、放置护身符或加点跨越任意帧率/满抗/属性阈值时，将触发金翠晋升圣环特效！</div>`}
      `);
    }

    // v70 布局方案 B：渲染角色页 8-Bit 先驱全身神龛与神装异象芯片
    this.renderV3CharacterPresetsAndSharePanel(sl);

    if (typeof StageBridge !== 'undefined' && typeof StageBridge.renderHero8BitPaperDollCanvases === 'function') {
      const pdProf = StageBridge.renderHero8BitPaperDollCanvases() || StageBridge.computeHero8BitPaperDollProfile();
      const animBtn = document.getElementById('btnToggle8BitPaperDollAnim');
      if (animBtn) {
        animBtn.textContent = StageBridge.paperDoll8BitAnimEnabled === false ? '⏸ 动效: 停' : '✨ 动效: 开';
      }
      const metaEl = document.getElementById('charHero8BitMetaBox');
      if (metaEl && pdProf) {
        renderSafeHtmlIfChanged(metaEl, `
          <div class="p-2 rounded bg-[#110f0c] border border-[#30271d] space-y-1">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[#c5b397]">当前形态</span>
              <span class="text-amber-200 font-bold">${pdProf.formLabel} (${pdProf.activeSetNum})</span>
            </div>
            <div class="flex items-center justify-between gap-1">
              <span class="text-[#c5b397]">兵刃握持</span>
              <span class="text-emerald-300 font-semibold">${pdProf.gripLabel}</span>
            </div>
            <div class="flex items-center justify-between gap-1">
              <span class="text-[#c5b397]">披甲轮廓</span>
              <span class="text-[#e8d6b3]">${pdProf.armorThemeLabel}</span>
            </div>
            <div class="flex items-center justify-between gap-1">
              <span class="text-[#c5b397]">护卫 &amp; 潜能</span>
              <span class="text-sky-200">${pdProf.mercShortName || '随从'}${pdProf.hasIronGolem ? '+钢铁石魔' : ''}${pdProf.corruptedCount > 0 ? ` · <span class="q-corrupt">腐×${pdProf.corruptedCount}</span>` : ''}</span>
            </div>
          </div>
        `);
      }
      const chipsEl = document.getElementById('charHero8BitFxChips');
      if (chipsEl && pdProf) {
        if (pdProf.activeRelicFx && pdProf.activeRelicFx.length > 0) {
          renderSafeHtml(chipsEl, pdProf.activeRelicFx.map((fx: any) => {
            const isHl = StageBridge.highlightedRelicFxId === fx.id;
            return `<button type="button" data-relic-fx-id="${fx.id}" class="px-2 py-0.5 rounded border text-[11px] font-semibold transition ${fx.badgeCls} ${isHl ? 'ring-2 ring-amber-300 scale-[1.02]' : 'hover:brightness-110'}" title="${fx.desc}">${fx.name}</button>`;
          }).join(''));
        } else {
          chipsEl.innerHTML = `<span class="text-[11px] text-[#9f917d] bg-[#14110e] border border-[#2d251d] rounded px-2 py-1">尚未激活核心神装光效 · 穿戴暗金专武 / ★T0太古装备 / 凑齐职业三件套即可点亮专属像素光翼与法阵！</span>`;
        }
      }
    }

    const v41AttrBase = typeof st.v41_attr_base === 'number' ? st.v41_attr_base : null;
    const baseStr = v41AttrBase ?? 25;
    const baseDex = v41AttrBase ?? 25;
    const baseVit = v41AttrBase ?? 30;
    const baseEne = v41AttrBase ?? 25;
    const allocStr = st.v41_alloc_attrs ? st.v41_alloc_attrs.str : b.str;
    const allocDex = st.v41_alloc_attrs ? st.v41_alloc_attrs.dex : b.dex;
    const allocVit = st.v41_alloc_attrs ? st.v41_alloc_attrs.vit : b.vit;
    const allocEne = st.v41_alloc_attrs ? st.v41_alloc_attrs.ene : b.ene;
    const strTot = st.total_strength ?? (baseStr + allocStr);
    const dexTot = st.total_dexterity ?? (baseDex + allocDex);
    const vitTot = st.total_vitality ?? (baseVit + allocVit);
    const eneTot = st.total_energy ?? (baseEne + allocEne);
    const attrRows = [
      { key: 'str', ascKey: 'str_156', icon: '⚔', accent: 'text-amber-300', barCls: 'bg-amber-500', name: '力量 STR', base: baseStr, add: allocStr, gear: st.v41_gear_attrs?.str, total: strTot, goal: 156, unlocked: st.monarch_156_unlocked, milestone: '156力·君主重装统御 (+4%物免/+8%全抗/+5%CB)', sub: `+${(Math.max(0, strTot - baseStr) * 0.9).toFixed(0)}% 近战ED · +${Math.round(Math.max(0, strTot - baseStr) * 2.5)} 护甲` },
      { key: 'dex', ascKey: 'dex_136', icon: '🗡', accent: 'text-cyan-300', barCls: 'bg-cyan-400', name: '敏捷 DEX', base: baseDex, add: allocDex, gear: st.v41_gear_attrs?.dex, total: dexTot, goal: 136, unlocked: st.dex_136_unlocked, milestone: '136敏·幻化剑圣极意 (+10%IAS/+6%CB/1.62×暴伤)', sub: `${bp.defAvoidLabel} ${bp.defAvoidVal}%/${bp.defAvoidCap}% (随等级动态折算) · +${Math.min(28, Math.floor(Math.max(0, dexTot - baseDex) * 0.11))}% 暴击` },
      { key: 'vit', ascKey: '', icon: '❤', accent: 'text-rose-300', barCls: 'bg-rose-500', name: '体力 VIT', base: baseVit, add: allocVit, gear: st.v41_gear_attrs?.vit, total: vitTot, goal: 260, unlocked: vitTot >= 260, milestone: '260体·不朽血牛体魄 (吃副手CTA与橡木乘算放大)', sub: `面板总生命 ${st.maxHp.toLocaleString()} · +${Math.floor(Math.max(0, vitTot - baseVit) / 14)}% 打击恢复` },
      { key: 'ene', ascKey: 'ene_120', icon: '🔮', accent: 'text-purple-300', barCls: 'bg-purple-400', name: '精力 ENE', base: baseEne, add: allocEne, gear: st.v41_gear_attrs?.ene, total: eneTot, goal: 120, unlocked: st.ene_120_unlocked, milestone: `120精·冥思护盾 (+6%FCR & ${Math.round((st.meditation_es_ratio || 0.22) * 100)}%法力抵伤)`, sub: `面板总法力 ${st.maxMana.toLocaleString()} · 协同急速与法伤` }
    ];
    if (v41AttrBase !== null) {
      const offensive = (value: number) => `属性加法增伤 +${(computeSoftOffensivePointsV4(value) * 0.4).toFixed(2)}%（按动作标签生效）`;
      const help = [
        `近战/震地：${offensive(strTot)}；兼作装备力量要求`,
        `远程/武学：${offensive(dexTot)}；不直接赠送暴击或格挡`,
        `每点 +5 基础生命；当前总生命 ${st.maxHp.toLocaleString()}`,
        `法术：${offensive(eneTot)}；每点 +3 基础法力，并改善回蓝`,
      ];
      attrRows.forEach((row, i) => {
        row.ascKey = '';
        row.unlocked = false;
        row.sub = help[i];
        row.milestone = '永久四维 = 底值10 + 已投入 + 生效装备/圣物';
      });
    }
    renderSafeHtmlIfChanged(document.getElementById('charAttributesList'), attrRows.map(r => {
      const gearAdd = typeof r.gear === 'number' ? r.gear : Math.max(0, r.total - r.base - r.add);
      const pct = Math.min(100, Math.round((r.total / r.goal) * 100));
      const freshGlow = r.ascKey && isFreshAsc(r.ascKey) ? 'border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.25)]' : (r.unlocked ? 'border-amber-600/60' : 'border-[#2c251d]');
      return `
      <div class="p-2.5 rounded-lg bg-[#12100e] border ${freshGlow} space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span class="text-xs font-bold text-[#efe0c4]">${r.icon} ${r.name}</span>
            <span class="text-base mono-num font-extrabold ${r.accent}">${r.total}</span>
            <span class="text-[10px] mono-num text-[#9a8d7a]">(底${r.base}+点${r.add}${gearAdd > 0 ? `+装${gearAdd}` : ''})</span>
            ${r.ascKey ? ascBadge(r.ascKey) : ''}
          </div>
          <div class="flex items-center gap-1 mono-num shrink-0">
            <button type="button" data-alloc-attr="${r.key}" data-alloc-amt="1" ${pools.unspentStat < 1 ? 'disabled' : ''} class="ruin-btn-ember px-2 py-0.5 text-xs font-bold disabled:opacity-30">+1</button>
            <button type="button" data-alloc-attr="${r.key}" data-alloc-amt="5" ${pools.unspentStat < 1 ? 'disabled' : ''} class="ruin-btn px-2 py-0.5 text-xs font-semibold disabled:opacity-30">+5</button>
          </div>
        </div>
        <div class="flex items-center justify-between text-[10px] mono-num">
          <span class="text-[#b5a690]">${r.sub}</span>
          <span class="${r.unlocked ? 'text-emerald-300 font-bold' : 'text-amber-300/80'}">${v41AttrBase !== null ? '按实际装备需求配点' : r.unlocked ? '★基石已激活' : `距${r.goal}差 ${r.goal - r.total}`}</span>
        </div>
        <div class="${v41AttrBase !== null ? 'hidden' : ''} w-full h-1.5 rounded-full bg-black/80 border border-stone-800 overflow-hidden" title="${r.milestone}">
          <div class="h-full ${r.unlocked ? 'bg-emerald-400' : r.barCls}" style="width:${pct}%"></div>
        </div>
        <div class="text-[10px] ${r.unlocked ? 'text-emerald-200/90' : 'text-[#8e8270]'}">${r.milestone}</div>
      </div>`;
    }).join(''));

    const resItems = [
      { lbl: '⚡闪电抗性', d: bp.res.light, bar: 'bg-amber-400', txt: 'text-amber-300' },
      { lbl: '🔥火焰抗性', d: bp.res.fire,  bar: 'bg-rose-500',  txt: 'text-rose-300' },
      { lbl: '❄冰冷抗性', d: bp.res.cold,  bar: 'bg-cyan-400',  txt: 'text-cyan-300' },
      { lbl: '☣毒素抗性', d: bp.res.pois,  bar: 'bg-lime-400',  txt: 'text-lime-300' }
    ];
    renderSafeHtmlIfChanged(document.getElementById('charDerivedMetricsGrid'), `
      ${renderActiveSessionCapBadgesCardHtmlV43()}
      <!-- Zone 1: 核心生存与爆发四宫格大字卡 -->
      <div class="p-2.5 rounded-lg bg-[#14100e] border border-red-900/50 space-y-0.5">
        <div class="text-[10px] text-[#a89984] flex justify-between"><span>❤ 生命上限 / 吸血续航</span><span class="text-rose-300">物吸${st.life_leech_pct || 0}%·法吸${st.spell_vamp_pct || 0}%</span></div>
        <div class="text-base font-extrabold text-red-300">${st.maxHp.toLocaleString()} <span class="text-[11px] font-normal text-sky-300">/ 💧${st.maxMana.toLocaleString()}蓝</span></div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#131210] border ${isFreshAsc('dr_cap') ? 'border-amber-400' : 'border-stone-800'} space-y-0.5">
        <div class="text-[10px] text-[#a89984] flex justify-between"><span>🛡 护甲 &amp; 物免上限(50%)</span>${ascBadge('dr_cap')}</div>
        <div class="text-sm font-extrabold text-stone-100">${(st.total_defense || 350).toLocaleString()}防 · <span class="${bp.drMaxed ? 'text-emerald-300' : 'text-amber-300'}">${bp.curDr}%物免</span></div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#131210] border ${isFreshAsc('avoid_cap') ? 'border-amber-400' : 'border-stone-800'} space-y-0.5">
        <div class="text-[10px] text-[#a89984] flex justify-between"><span>🔰 ${bp.defAvoidLabel}</span>${ascBadge('avoid_cap')}</div>
        <div class="text-sm font-extrabold ${bp.defAvoidMaxed ? 'text-emerald-300' : 'text-amber-200'}">${bp.defAvoidVal}% <span class="text-[10px] font-normal text-[#9c8e7a]">/ 上限${bp.defAvoidCap}%</span></div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#14110d] border border-amber-900/50 space-y-0.5">
        <div class="text-[10px] text-[#a89984] flex justify-between"><span>💥 暴击 / 压碎CB / 撕裂OW</span><span class="text-purple-300">-${st.enemy_light_res_pierce || 0}%穿抗</span></div>
        <div class="text-sm font-extrabold text-amber-300">${st.crit_deadly_pct || 0}%暴 · ${st.crushing_blow_pct || 0}%CB · ${st.open_wounds_chance_pct || 0}%撕</div>
      </div>

      <div class="col-span-2 p-2.5 rounded-lg bg-[#121417] border border-sky-900/50 space-y-1">
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-sky-200">
          ${renderMobilityTimingsV48(st)}
        </div>
        <div class="text-[11px] text-[#a89984]">节省时间以装备移动速度为 0 时为准。手动停驻和波次间隔不变。机动冷却在施放时确定，闪避成功后才需恢复。</div>
      </div>
      <!-- Zone 2: 四系抗性与地狱深渊溢出储备可视化矩阵 -->
      <div class="col-span-2 p-2.5 rounded-lg bg-[#111310] border ${isFreshAsc('res_cap') ? 'border-amber-400' : (bp.allResCapped ? 'border-emerald-700/60' : 'border-[#2c251d]')} space-y-1.5">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-bold text-[#e5d4b7]">🛡 四系净抗性与深渊溢出储备 ${ascBadge('res_cap')}</span>
          <span class="text-[10px] ${st.cannot_be_frozen ? 'text-cyan-300 font-bold' : 'text-stone-500'}">${st.cannot_be_frozen ? '❄ 无法冰冻已激活' : '⚠ 未防冰冻'}</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          ${resItems.map(ri => {
            const clampedPct = Math.max(0, Math.min(100, Math.round(((ri.d.val + 100) / (ri.d.cap + 100)) * 100)));
            const hitCap = ri.d.val >= ri.d.cap;
            return `
              <div class="p-1.5 rounded bg-black/55 border border-stone-800/90 space-y-1">
                <div class="flex items-center justify-between text-[11px]">
                  <span class="${ri.txt} font-semibold">${ri.lbl}</span>
                  <span class="${ri.d.val < 0 ? 'text-red-400 font-extrabold' : (hitCap ? 'text-emerald-300 font-extrabold' : 'text-stone-100 font-bold')}">${ri.d.val}%/${ri.d.cap}% ${ri.d.over > 0 ? `<span class="text-[10px] text-emerald-400">(溢+${ri.d.over})</span>` : ''}</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-stone-950 overflow-hidden">
                  <div class="h-full ${ri.d.val < 0 ? 'bg-red-600' : (hitCap ? 'bg-emerald-400' : ri.bar)}" style="width:${clampedPct}%"></div>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>

      <!-- Zone 3: 刷宝核心驱动力 —— 四大关键档位阶梯推进器 (FCR/IAS主攻帧档 + FHR硬直档 + MF寻宝黄金档) -->
      <div class="col-span-2 p-2.5 rounded-lg bg-[#15110c] border ${isFreshAsc('action_bp') ? 'border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.28)]' : 'border-amber-700/50'} space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="font-bold text-amber-200">⚡ ${bp.primaryAxisLabel}: 当前 ${bp.primaryVal}% → <strong class="text-sm text-amber-300">${bp.actionFrames} 帧</strong> (${bp.attacksPerSec}次/秒) ${ascBadge('action_bp')}</span>
          <span class="text-[10px] ${bp.nextPrimaryVal === null ? 'text-emerald-300 font-bold' : 'text-amber-300'}">${bp.nextPrimaryVal === null ? '★已达神域极速上限!' : `下一档(${bp.actionFrames - 1}帧): 需 ${bp.nextPrimaryVal}% (差 +${bp.diffPrimaryVal}%)`}</span>
        </div>
        <div class="w-full h-2 rounded-full bg-black border border-amber-900/60 overflow-hidden">
          <div class="h-full bg-gradient-to-r from-amber-600 to-yellow-300" style="width:${bp.primaryPct}%"></div>
        </div>
        <div class="text-[10px] text-[#9e907b] flex justify-between">
          <span>双速面板：施法 FCR ${bp.curFcr}% · 攻速 IAS ${bp.curIas}%</span>
          <span>每突破 1 帧相当于独立总输出直乘 +${Math.round((1 / Math.max(1, bp.actionFrames - 1) - 1 / bp.actionFrames) * bp.actionFrames * 100)}%！</span>
        </div>
      </div>

      <div class="p-2.5 rounded-lg bg-[#121417] border ${isFreshAsc('fhr_bp') ? 'border-amber-300' : 'border-sky-900/50'} space-y-1">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-bold text-sky-200">🧱 打击恢复 FHR ${bp.curFhr}%</span>
          <span class="font-extrabold text-sky-300">${bp.fhrFrames} 帧 ${ascBadge('fhr_bp')}</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-black overflow-hidden">
          <div class="h-full bg-sky-400" style="width:${bp.fhrPct}%"></div>
        </div>
        <div class="text-[10px] text-[#94a3b8]">${bp.nextFhrVal === null ? '★已达最快硬直极限' : `下一档(${bp.fhrFrames - 1}F)需 ${bp.nextFhrVal}% (差+${bp.diffFhrVal}%)`}</div>
      </div>

      <div class="p-2.5 rounded-lg bg-[#15130d] border ${isFreshAsc('mf_bp') ? 'border-amber-300' : 'border-yellow-900/50'} space-y-1">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-bold text-yellow-200">🏆 寻宝率 MF ${bp.curMf}%</span>
          <span class="font-extrabold text-yellow-300">暗金+${bp.effUniqMf}% ${ascBadge('mf_bp')}</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-black overflow-hidden">
          <div class="h-full bg-yellow-400" style="width:${bp.mfPct}%"></div>
        </div>
        <div class="text-[10px] text-[#b5a78c]">${bp.nextMf === null ? '★400%+太古寻宝宗师' : `下一阶 ${bp.nextMf}% 黄金档 (差+${bp.diffMf}%)`}</div>
      </div>

      ${(st.rata_flat_damage || st.spell_vamp_pct || st.inquisitor_seal_lvl) ? `<div class="p-2 rounded-lg bg-[#131610] border border-[#3d4d2c] col-span-2 text-[11px] mono-num"><span class="text-lime-300 font-semibold">★跨系构建特效:</span> ${[st.rata_flat_damage ? `🛡RATA荆棘护甲转攻 +${st.rata_flat_damage} 点伤` : '', st.spell_vamp_pct ? `🩸法术伤害吸血 ${st.spell_vamp_pct}%` : '', st.inquisitor_seal_lvl ? `🔯审判官封印阵 Lv.${st.inquisitor_seal_lvl}(定额减伤≤45%+14%增伤)` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      ${this.renderCharacterDerivedV2SummaryHtml(st, sl)}
    `);
    if (!deferTelemetry) renderV4BuildTelemetryDom();

    // Core-Sim v2 动态可扩展多流派路线切换器 (支持 A / B / C ... 任意数量路线!) + 主专精技能树
    const priPlugV2 = getMasteryPluginV2(sl.primaryMastery || 'storm_sorcery');
    const secPlugV2 = getMasteryPluginV2(sl.secondaryMastery || 'horadric_arcanist');
    const allPriDocCodes = Object.keys(priPlugV2.doctrines);
    const curDoc = priPlugV2.doctrines[b.doctrine] ? b.doctrine : (allPriDocCodes[0] || 'A');
    const {spentSecondary:secSum, spentPrimary:priSum} = pools;
    const priDocLocked = priSum > 0;
    const curPriDocV2 = getPrimaryDoctrineV2(sl.primaryMastery, curDoc);
    const activeBrProf = getActiveSlotBranchProfileV4(sl);
    const curPriTitle = activeBrProf ? `${curPriDocV2.name} · ${activeBrProf.icon}${activeBrProf.titleZh}` : curPriDocV2.name;
    document.getElementById('priTreeHeaderTitle').textContent = `主专精：${priPlugV2.name} · ${curPriTitle} · ${priDocLocked ? '路线已锁定' : '可自由选择'}`;
    const docBar = document.getElementById('priDoctrineSwitchBar');
    if (docBar) {
      docBar.className = allPriDocCodes.length >= 3 ? 'grid grid-cols-1 sm:grid-cols-3 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2';
      const priLockNotice = priDocLocked
        ? `<div class="col-span-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#18130d] border border-amber-700/50 text-[11px] text-amber-200/95"><span>主专精已投入 ${priSum} 点，重置后才能换主路线（满 10 点左右分支可在下方免重置自由切换）。</span><button type="button" data-v44-quick-town-respec="1" class="px-2 py-0.5 ruin-btn text-[11px] text-[#D6AC61]">查看重置</button></div>`
        : '';
      renderSafeHtml(docBar, priLockNotice + this.renderPrimaryDoctrineButtonsHtml(sl, curDoc, priSum));
    }
    const brBar = document.getElementById('priBranchSwitchBar');
    if (brBar) {
      renderSafeHtml(brBar, this.renderPrimaryBranchSelectorHtml(sl, curPriDocV2, priSum)
        + `<div class="mt-2 p-2 rounded bg-[#19140e] border border-amber-700/50 text-[11px] text-amber-200/95">🧭 ${MASTERY_ALLOC_ORDER_ZH_V43[curPriDocV2.masteryCodeV4]}</div>`);
    }
    const gearBonus = getEffectiveHeroSkillBonus(st, sl);
    const mainIndex = curDoc === 'B' ? 4 : 2;
    const priEntries = [
      { slot: 'P', idx: 1, spec: curPriDocV2.slots.core, role: '[6] 起手' },
      { slot: 'Q', idx: mainIndex, spec: curPriDocV2.slots.aoe, role: '[7] 主攻' },
      { slot: 'T', idx: 0, spec: curPriDocV2.slots.ward, role: '[5] 战术' },
      { slot: 'U', idx: mainIndex + 1, spec: curPriDocV2.slots.single, role: '[8] 终极' },
    ] as const;
    syncSlotCharBuildV2(sl);
    const hardBySlot = { P: 0, Q: 0, T: 0, U: 0 };
    const effBySlot = { P: 1, Q: 1, T: 1, U: 1 };
    for (const entry of priEntries) {
      const isEx = curDoc === 'C' && (entry.slot === 'Q' || entry.slot === 'U');
      const hr = isEx ? Number(sl.charBuildV2?.priRanks?.[entry.spec.id]) || 0 : b.priSkills[entry.idx] || 0;
      const bn = gearBonus + Math.max(0, Math.floor(Number(st.v41_slot_soft?.[entry.slot] || 0)));
      hardBySlot[entry.slot] = hr;
      effBySlot[entry.slot] = priSum >= limits.slotUnlockHardPoints[entry.slot]
        ? Math.min(limits.maxEffectiveSkillLevel, 1 + hr + bn)
        : 1;
    }
    const evalCtxV43 = buildLiveSkillEvalContextV43(
      curPriDocV2.masteryCodeV4,
      sl,
      st,
      activeBrProf?.branch ?? 'none',
      priSum >= 30,
      effBySlot,
      hardBySlot,
    );
    renderPrimarySkillCardsV44({
      sl,
      curDoc,
      masteryId: curPriDocV2.masteryCodeV4,
      activeBrProf,
      priSum,
      gearBonus,
      st,
      pools,
      evalCtxV43,
      elementNamesCn: this.ELEMENT_NAMES_CN,
      getEmblemUri: (idx: number) => StageBridge.getSkillEmblemUri(sl.primaryMastery, idx, curDoc, activeBrProf?.branch ?? 'none', b.priSkills),
      isPixelTier: StageBridge.tier === 'fc_8bit',
      priEntries,
    });

    const isExpertiseMode = b.secMode === 'class_expertise';
    const allSecDocCodes = Object.keys(secPlugV2.secDoctrines);
    const curSecDoc = secPlugV2.secDoctrines[b.secDoctrine] ? b.secDoctrine : (allSecDocCodes[0] || 'A');
    const secDocV2Now = isExpertiseMode
      ? getClassExpertiseViewV4(sl.primaryMastery, curDoc, b.secInhChoiceId)
      : getSecondaryDoctrineV2(sl.secondaryMastery, curSecDoc, b.secInhChoiceId);
    const inhChoicesNow = secDocV2Now.inheritanceChoices || [];
    const { def, adaptation, sm } = secondaryOptionsV4(sl);
    const secDocLocked = secSum > 0;
    const secHeaderName = isExpertiseMode ? `${priPlugV2.name}·本职精研` : secDef.name;
    const primary = registry.primaryMasteries.find(m => m.masteryId === curPriDocV2.masteryCodeV4);
    const pair = isExpertiseMode
      ? undefined
      : registry.dualPairs.find(p => p.primaryClassId === primary?.classId && p.secondaryClassId === def?.classId);
    const template = adaptation?.template ?? pair?.variants.find(v => v.secondaryMasteryId === (sm && sm.masteryId))?.template;
    const keystoneTitleZh = isExpertiseMode ? `${secHeaderName} · 本职宗师基石` : (pair?.title ?? `${secHeaderName} · 双职基石`);
    const effect = isExpertiseMode && adaptation
      ? `${adaptation.summary}（${triggerText[adaptation.template] || '解锁本职宗师基石'}）`
      : pair && sm && template
        ? pairEffect(pair.primaryClassId, sm.masteryId, template)
        : template
          ? triggerText[template]
          : '解锁所选职业组合的特殊能力';

    const needPri = Math.max(0, limits.keystoneMinPrimaryPoints - priSum);
    const needK = Math.max(0, limits.keystoneMinColumnPoints - (b.secSkills[3] || 0));
    const needExtraSec = Math.max(0, limits.keystoneMinSecondaryPoints - (secSum + needK));
    const activeKey = needPri === 0 && needK === 0 && needExtraSec === 0;
    const jointHint = activeKey
      ? '已激活'
      : (needPri === 0 && needExtraSec === 0 && needK > 0)
        ? `未激活：再投 ${needK} 点基石即可激活`
        : `未激活：${[needPri > 0 && `主专精还差 ${needPri} 点`, needK > 0 && `基石需投 ${needK} 点`, needExtraSec > 0 && `副专精其余栏还差 ${needExtraSec} 点`].filter(Boolean).join('，')}`;

    document.getElementById('secTreeHeaderTitle').textContent = isExpertiseMode
      ? `副专精：${secDocV2Now.title} · 本职精研（${curPriDocV2.name}） · ${secDocLocked ? '路线已锁定' : '可自由选择'}`
      : `副专精：${secHeaderName} · ${secDocV2Now.title} · ${secDocLocked ? '路线已锁定' : '可自由选择'}`;
    document.getElementById('secInvestedCountBadge').textContent = `${secSum}/${pools.maxSecondaryPoints}`;
    document.getElementById('secKeystoneAwakenHint').textContent = `${keystoneTitleZh} · 基石${jointHint}`;

    renderMasteryHeaderBarV44({
      sl,
      primaryTitleZh: curPriTitle,
      isExpertiseMode,
      secHeaderNameZh: secHeaderName,
      pools,
    });

    const routeDrawer = document.getElementById('v44MasteryRouteManageDrawer');
    if (routeDrawer) {
      const shouldOpen = this._v44RouteDrawerManualOpen !== undefined
        ? Boolean(this._v44RouteDrawerManualOpen)
        : (priSum === 0 && secSum === 0);
      routeDrawer.classList.toggle('hidden', !shouldOpen);
    }

    const secModeBar = document.getElementById('secModeSwitchBar');
    if (secModeBar) {
      renderSafeHtml(secModeBar, this.renderSecondaryModeSwitchHtml(sl, isExpertiseMode, secSum));
    }
    const secDocBar = document.getElementById('secDoctrineSwitchBar');
    if (secDocBar) {
      if (isExpertiseMode) {
        secDocBar.className = 'grid grid-cols-1 gap-2';
        renderSafeHtml(secDocBar, `<div class="p-2.5 rounded border border-amber-600/60 bg-[#1e170f] text-xs text-[#f0dcb0] flex flex-wrap items-center justify-between gap-2">
          <div><strong>⚜ ${secDocV2Now.title}（单职业纯粹宗师路线）</strong><span class="ml-2 text-[11px] text-[#cbb692]">不引入外职技能，专注放大本职业【${curPriDocV2.name}】核心机制与护卫韧性</span></div>
          <span class="text-[11px] px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/60 text-amber-200 mono-num">${secDocLocked ? '🔒路线已锁定' : '0点可切回跨职双修'}</span>
        </div>`);
      } else {
        secDocBar.className = allSecDocCodes.length >= 3 ? 'grid grid-cols-1 sm:grid-cols-3 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2';
        renderSafeHtml(secDocBar, this.renderSecondaryDoctrineButtonsHtml(sl, curSecDoc, secSum));
      }
    }

    renderSecondaryFourCardsDomV44({
      sl,
      b,
      pools,
      isExpertiseMode,
      keystoneTitleZh,
      keystoneEffectZh: effect,
      inhChoicesV2: inhChoicesNow,
    });

    renderCharacterOverviewAndSourceTreeV44({
      sl,
      unspentStatPoints: pools.unspentStat,
      primaryMasteryTitleZh: `${priPlugV2.name} · ${curPriDocV2.name}`,
      branchLabelZh: activeBrProf ? `${activeBrProf.titleZh}` : '基础形态（满10点选分支）',
      keystoneTitleZh,
      keystoneEffectZh: effect,
    });
  },

  renderPrimaryBranchSelectorHtml(sl: any, curPriDocV2: any, priSum: number) {
    const mCode = curPriDocV2?.masteryCodeV4 || '1A';
    const pair = getMasteryDualBranchSpecsV4(mCode);
    if (priSum < 10) {
      return `<div class="px-3 py-2 rounded bg-[#12100d] border border-[#2f261c] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="text-[#b8a78c]">主专精再投 ${limits.branchUnlockHardPoints-priSum} 点，可在【${pair.L.titleZh}】和【${pair.R.titleZh}】之间选择。</div>
        <span class="px-2 py-0.5 rounded bg-black/60 border border-[#3a2f22] mono-num text-amber-300/90 shrink-0">解锁进度 ${priSum} / 10 点</span>
      </div>`;
    }
    const activeBranch = resolveEffectiveBranchChoiceV4(sl);
    const renderCard = (sp: typeof pair.L) => {
      const on = activeBranch === sp.branch;
      return `<button type="button" data-switch-branch="${sp.branch}" class="text-left p-2.5 rounded border transition ${
        on
          ? 'bg-[#261c10] border-amber-400 text-[#faebd0] shadow-[0_0_10px_rgba(245,158,11,0.18)]'
          : 'bg-[#13100d] hover:bg-[#1b1611] border-[#362c20] text-[#b8a890]'
      }">
        <div class="flex items-center justify-between gap-1.5">
          <span class="text-xs font-extrabold ${on ? 'text-amber-200' : 'text-[#e2d2b5]'}">${sp.icon} ${sp.titleZh}</span>
          <span class="text-[10px] px-1.5 py-0.2 rounded border mono-num ${
            on ? 'bg-amber-900/80 border-amber-400 text-amber-100 font-bold' : 'bg-[#1a1612] border-[#3a3024] text-[#9b8d78]'
          }">${on ? '● 当前配置' : '○ 候选条目'}</span>
        </div>
        <div class="mt-1 text-[11px] font-semibold ${on ? 'text-emerald-300' : 'text-amber-300/85'}">⚡ ${sp.rhythmTagZh}</div>
        <p class="mt-0.5 text-[11px] leading-snug ${on ? 'text-[#dfd0b4]' : 'text-[#8e816e]'}">${skillGuide[mCode][sp.branch]}</p>
        <div class="mt-1 pt-1 border-t border-[#292118] text-[10px] text-[#cbb692]">分支技能：${Object.values(sp.skillNames).join('、')}</div>
      </button>`;
    };
    return `<div class="p-2.5 rounded-lg bg-[#0f0d0a] border border-amber-700/45 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span class="font-bold text-amber-200">✦ 流派分支进阶（已解锁 · 二选一定制形态与战斗节奏）</span>
        <span class="text-[#9e907b]">${activeBranch === 'none' ? '💡 请点击下方任一分支激活专属技能形态与立绘特效' : '切换分支即时改变技能形态、立绘与攻防节奏'}</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${renderCard(pair.L)}${renderCard(pair.R)}</div>
    </div>`;
  },

  renderSecondaryModeSwitchHtml(sl: any, isExpertiseMode: boolean, secSum: number) {
    const locked = secSum > 0;
    const allPlugs = listMasteryPluginsV2().filter((p: any) => p.id !== sl.primaryMastery);
    const classPills = !isExpertiseMode && !locked ? `
      <div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#261f17]">
        <span class="text-[11px] text-[#9c8e7b]">0点自由改选副职业：</span>
        ${allPlugs.map((p: any) => {
          const on = p.id === sl.secondaryMastery;
          return `<button type="button" data-switch-sec-class="${p.id}" class="px-2 py-0.5 rounded border text-[11px] transition ${
            on ? 'bg-[#2a2013] border-amber-500 text-amber-200 font-bold' : 'bg-[#14110e] border-[#31281e] text-[#a89982] hover:border-amber-700'
          }">${on ? '◆ ' : ''}${p.name}</button>`;
        }).join('')}
      </div>` : '';
    return `<div class="p-2.5 rounded bg-[#12100d] border border-[#30271d] space-y-1.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-semibold text-[#d8c7ab]">副专精（最多 ${limits.maxSecondaryHardPoints} 点）：</span>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" data-switch-sec-mode="dual_class" ${locked && isExpertiseMode ? 'disabled' : ''} class="px-2.5 py-1 rounded border text-[11px] transition ${
            !isExpertiseMode ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0] font-bold' : 'bg-[#15120e] border-[#332a20] text-[#9c8e7b] disabled:opacity-40'
          }">${!isExpertiseMode ? '● ' : '○ '}跨职双修（学习其他职业能力）</button>
          <button type="button" data-switch-sec-mode="class_expertise" ${locked && !isExpertiseMode ? 'disabled' : ''} class="px-2.5 py-1 rounded border text-[11px] transition ${
            isExpertiseMode ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0] font-bold' : 'bg-[#15120e] border-[#332a20] text-[#9c8e7b] disabled:opacity-40'
          }">${isExpertiseMode ? '● ' : '○ '}本职精研（强化本职业）</button>
        </div>
      </div>
      ${locked ? `<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#261f17] text-[11px] text-amber-200/90"><span>副专精已投入 ${secSum} 点，重置后才能换路线。</span><button type="button" data-v44-quick-town-respec="1" class="px-2 py-0.5 ruin-btn text-[11px] text-[#D6AC61]">查看重置</button></div>` : classPills}
    </div>`;
  },

  renderPrimaryDoctrineButtonsHtml(sl: any, curDoc: string, priSum: number) {
    const priPlugV2 = getMasteryPluginV2(sl?.primaryMastery || 'storm_sorcery');
    const priGuideMap = this.ROUTE_DAMAGE_GUIDE[sl?.primaryMastery] || {};
    const priDocLocked = priSum > 0;
    return Object.keys(priPlugV2.doctrines).map(code => {
      const v2d = priPlugV2.doctrines[code];
      const title = v2d.name;
      const tag = v2d.awakeningLabel || '专精流派';
      const desc = skillGuide[v2d.masteryCodeV4].style;
      const rg = {
        cls: priGuideMap[code]?.cls ?? 'text-amber-200',
        dmgTag: Object.keys(v2d.slots.aoe.baseDamageWeights).map(e => this.ELEMENT_NAMES_CN[e] || e).join(' + '),
        pattern: v2d.weaponRule.labelCn,
        scaling: `起手：${v2d.slots.core.name} → 主攻：${v2d.slots.aoe.name}`,
      };
      const on = curDoc === code;
      const lockedOther = !on && priDocLocked;
      return `<button type="button" data-switch-doctrine="${code}" title="${lockedOther ? `主专精已投 ${priSum} 点，路线已锁定；重置配点后可改选` : '0点状态下可自由切换预选主专精流派'}" class="text-left p-2.5 border transition ${on ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0]' : (lockedOther ? 'bg-[#0f0d0b] border-[#251f18] text-[#786e60] opacity-75 cursor-not-allowed' : 'bg-[#12100d] hover:bg-[#191511] border-[#2c241b] text-[#9c8f7d]')}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold">${on ? (priDocLocked ? '●🔒 ' : '● ') : (lockedOther ? '🔒 ' : '○ ')}${title}</span>
          <span class="text-[10px] px-1.5 py-0.2 mono-num border ${on ? 'bg-[#382914] border-[#b89248] text-[#fde68a]' : 'bg-[#181512] border-[#332a20] text-[#8e8270]'}">${lockedOther ? '洗点后可改选' : tag}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1 mt-1">
          <span class="text-[10px] px-1.5 py-0.2 rounded border font-semibold ${rg.cls}">${rg.dmgTag}</span>
          <span class="text-[10px] px-1.5 py-0.2 rounded border border-[#3e3223] bg-[#17130e] text-[#cbb692] mono-num">${rg.pattern}</span>
        </div>
        <p class="text-[11px] mt-1 leading-snug ${on ? 'text-[#d8c7a8]' : 'text-[#847866]'}">${desc}</p>
        <div class="text-[10px] mt-1 text-[#a89880] leading-snug">${rg.scaling}</div>
      </button>`;
    }).join('');
  },

  renderSecondaryDoctrineButtonsHtml(sl: any, curSecDoc: string, secSum: number) {
    const secPlugV2 = getMasteryPluginV2(sl?.secondaryMastery || 'horadric_arcanist');
    const secDocLocked = secSum > 0;
    return Object.keys(secPlugV2.secDoctrines).map(code => {
      const v2s = secPlugV2.secDoctrines[code];
      const route = registry.secondaryMasteries.find(m => m.masteryId === v2s.masteryCodeV4);
      const title = v2s.title;
      const tag = '副专精';
      const desc = route ? `可选转化：${route.transmutationChannels.map(c => channelText(c)).join('、')}` : v2s.nicheSummary;
      const on = curSecDoc === code;
      const lockedOther = !on && secDocLocked;
      return `<button type="button" data-switch-sec-doctrine="${code}" title="${lockedOther ? `副专精已投 ${secSum} 点，倾向已锁定；重置配点后可改选` : '副专精0点状态下可自由切换倾向并预览4项技能与图标'}" class="text-left p-2.5 border transition ${on ? 'bg-[#221b11] border-[#c4a052] text-[#f0dcb0]' : (lockedOther ? 'bg-[#0f0d0b] border-[#251f18] text-[#786e60] opacity-75 cursor-not-allowed' : 'bg-[#12100d] hover:bg-[#191511] border-[#2c241b] text-[#9c8f7d]')}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold">${on ? (secDocLocked ? '●🔒 ' : '● ') : (lockedOther ? '🔒 ' : '○ ')}${title}</span>
          <span class="text-[10px] px-1.5 py-0.2 mono-num border ${on ? 'bg-[#332512] border-[#a88442] text-[#e6cc8c]' : 'bg-[#181512] border-[#332a20] text-[#8e8270]'}">${lockedOther ? '洗点后可改选' : tag}</span>
        </div>
        <p class="mt-1 text-xs text-[#dfd0b4]">${secondaryGuide[v2s.masteryCodeV4]}</p>
        <div class="mt-1 text-[11px] text-teal-200">可选传承：${v2s.inheritanceChoices.map(c => c.label).join('、')}</div>
        <p class="text-[11px] mt-1 leading-snug ${on ? 'text-[#d4c3a4]' : 'text-[#847866]'}">${desc}</p>
      </button>`;
    }).join('');
  },

  renderCharacterDerivedV2SummaryHtml(st: any, sl: any) {
    const b = this.ensureBuild(sl);
    const priDocV2 = getPrimaryDoctrineV2(sl.primaryMastery, b.doctrine || 'A');
    const {spentSecondary,secondaryPoints} = inspectHostAllocationV4(sl);
    const pByEl = st.pierce_by_elem || { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
    const triAll = st.pierce_all_elem || 0;
    const pierceCells = [
      ['⚔物穿', pByEl.phys || 0, 'text-amber-200'],
      ['🔥火穿', (pByEl.fire || 0) + triAll, 'text-rose-300'],
      ['❄冰穿', (pByEl.cold || 0) + triAll, 'text-cyan-300'],
      ['⚡电穿', (pByEl.light || 0) + triAll, 'text-yellow-300'],
      ['✦魔穿', pByEl.magic || 0, 'text-purple-300'],
      ['☣毒穿', pByEl.poison || 0, 'text-lime-300'],
    ];
    const casterPool = (st.v2_caster_ene_inc_pct || 0) + (st.inc_dmg_all_v2 || 0);
    const mountedOsk = st.mounted_oskill_v2 || null;

    return `
      <!-- Zone 4: Core-Sim v2 六系独立个人穿抗矩阵 & 四桶防火墙仪表盘 -->
      <div class="col-span-2 p-2.5 rounded-lg bg-[#101417] border border-cyan-800/60 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          <span class="font-bold text-cyan-200">🧭 六系本源抗性穿透（目标抗性最低可压至 -75%）</span>
          <span class="text-[10px] mono-num text-cyan-300/90">${triAll > 0 ? `含全元素穿抗 -${triAll}%` : '六系独立结算'}</span>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[11px] mono-num">
          ${pierceCells.map(([lbl, val, cls]) => `
            <div class="px-1.5 py-1 rounded bg-black/65 border border-stone-800 flex items-center justify-between">
              <span class="text-[#a89b87] text-[10px]">${lbl}</span>
              <strong class="${Number(val) > 0 ? cls : 'text-stone-500'}">-${val}%</strong>
            </div>
          `).join('')}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-stone-800/90 text-[10px] mono-num text-[#cbbba2]">
          <span>伤害加成: 兵刃 <strong class="text-amber-200">+${st.enhanced_damage_pct || 0}%</strong> / 法术与全伤 <strong class="text-purple-200">+${casterPool}%</strong></span>
          <span>查看转化效果：专精技能 → 副专精 → 转化</span>
        </div>
        ${(() => {
          const mId = String(st.v41_active_mastery_id || '');
          if (!mId) return '';
          const carrierTag = mId === '5B'
            ? `圣盾猛击底伤 ${st.v41ShieldSmitePhys || 0}${(st.v41ShieldSmiteElemFlatSum || 0) > 0 ? `+元素${st.v41ShieldSmiteElemFlatSum}` : ''}`
            : mId === '6B'
              ? `爪击 ${st.v41WeaponPhys || 0} / 战靴踢伤 ${st.v41BootKickPhys || 0}${(st.v41BootKickElemFlatSum || 0) > 0 ? `+元素${st.v41BootKickElemFlatSum}` : ''}`
              : mId === '8B'
                ? `兽爪身体底伤 ${st.v41ClawBodyPhys || 0}${(st.v41ClawBodyElemFlatSum || 0) > 0 ? `+元素${st.v41ClawBodyElemFlatSum}` : ''} (倍率+${st.v41ClawBodyScalePct || 0}%)`
                : (priDocV2.slots.aoe.speedDriver === 'fcr' && mId !== '6A')
                  ? `法术基准 ${st.v41SpellBaseScalar || 0}${(st.v41SpellAddedFlatSum || 0) > 0 ? ` + 附加法术点伤 ${st.v41SpellAddedFlatSum}` : ''}`
                  : `主手兵刃 ${st.v41WeaponPhys || 0}${(st.v41WeaponElemFlatSum || 0) > 0 ? `+元素${st.v41WeaponElemFlatSum}` : ''}${(st.v41OffWeaponPhys || 0) > 0 ? ` · 副手 ${st.v41OffWeaponPhys}` : ''}`;
          const mechTags = [
            `技能加成 +${st.effective_skill_bonus || 0}${(st.v41_inheritance_soft || 0) > 0 ? `(传承+${st.v41_inheritance_soft})` : ''}`,
            (st.v41_mana_shield_ratio || 0) > 0 ? `法盾吸收 ${Math.round(st.v41_mana_shield_ratio * 100)}%` : '',
            (st.v41_weapon_parry_pct || 0) > 0 ? `武器招架 ${st.v41_weapon_parry_pct}%` : '',
            (st.v41_life_on_hit || 0) > 0 ? `击回 +${st.v41_life_on_hit}` : '',
            (st.life_leech_pct || 0) > 0 || (st.mana_leech_pct || 0) > 0 ? `双吸 ${st.life_leech_pct || 0}%血/${st.mana_leech_pct || 0}%蓝` : '',
            (st.v41_summon_dmg_inc_pct || 0) > 0 ? `召唤增伤 +${st.v41_summon_dmg_inc_pct}%` : '',
            (st.v41_command_perm || 0) > 0 || mId === '2A' || mId === '8C' ? `统御 ${st.v41_command_perm || 0}(召唤上限 ${st.v41_summon_cap || 4})` : '',
            (st.v41_deploy_speed_pct || 0) > 0 || (st.v41_construct_cap || 6) > 6 || mId === '6A' ? `机关上限 ${st.v41_construct_cap || 6}(布设+${st.v41_deploy_speed_pct || 0}%)` : '',
          ].filter(Boolean).join(' · ');
          return `<div class="pt-1 border-t border-stone-800/80 text-[10px] mono-num text-emerald-200/95 flex flex-wrap items-center justify-between gap-1"><span>⚔ 基础伤害来源：<strong>${carrierTag}</strong></span><span class="text-amber-200/95">${mechTags}</span></div>`;
        })()}
        ${mountedOsk ? `<div class="pt-1 border-t border-stone-800/80 text-[10px] mono-num text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>★ 第5主动槽已挂载：【${mountedOsk.spec.name}】实战 Lv.${mountedOsk.effectiveSkillLevel}${mountedOsk.sameClassCappedBaseLevel < mountedOsk.rawGrantedLevel ? ' (同职+3软顶)' : ''}${mountedOsk.requiresWeaponSwapCast ? ` · 副手切手(${mountedOsk.swapFramePenalty}F)` : ''}</span><span class="text-[#9e907b]">${mountedOsk.spec.defaultGambitRuleDesc}</span></div>` : ''}
      </div>
      <div class="col-span-2 text-xs text-[#c7b69b]">${priDocV2.name}：${skillGuide[priDocV2.masteryCodeV4].style}</div>
      <div class="p-2.5 rounded-lg bg-[#111412] border border-teal-600/60 col-span-2 space-y-1">
        <div>副修已投 ${spentSecondary}/35 点</div>
        <div>共鸣 ${secondaryPoints.r} · 转化 ${secondaryPoints.t} · 传承 ${secondaryPoints.inh} · 基石 ${secondaryPoints.k}</div>
      </div>
    `;
  },

  // ==================== 17 · 永暮残火：篝火首页与先驱选择重构 (S5 P0 + S6 P1/P2) ====================
  campfireMode: 'return' as 'return' | 'roster' | 'first_sight',
  campfireWizardStep: 1 as 1 | 2 | 3 | 4,
  campfirePreviewSlotId: null as string | null,
  campfireHoveredPri: null as string | null,
  campfireReducedMotion: false,
  campfireInFlightCreate: false,
  campfireLastClearedSecMsg: '',

  getCampfireArcOrder(allPluginsV2: any[]) {
    const byId = new Map<string, any>();
    for (const p of allPluginsV2) byId.set(p.id, p);
    const ordered: any[] = [];
    for (const id of CAMPFIRE_8_ARC_ORDER_V4) {
      if (byId.has(id)) {
        ordered.push(byId.get(id));
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) ordered.push(rest);
    return ordered;
  },

  getCampfireActorAnchor(mKey: string, selected: boolean) {
    const xFracs = [0.10, 0.20, 0.30, 0.40, 0.60, 0.70, 0.80, 0.90];
    const yFracs = [0.80, 0.71, 0.63, 0.58, 0.58, 0.63, 0.71, 0.80];
    const idx = (CAMPFIRE_8_ARC_ORDER_V4 as readonly string[]).indexOf(mKey);
    const baseX = idx >= 0 ? xFracs[idx] : 0.50;
    const baseY = idx >= 0 ? yFracs[idx] : 0.52;
    const stepX = selected ? (0.50 - baseX) * 0.04 : 0;
    const stepY = selected ? 0.035 : 0;
    return {
      idx: idx >= 0 ? idx : 8,
      xFrac: baseX + stepX,
      yFrac: baseY + stepY,
    };
  },

  openCampfireHall() {
    const slots = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? (ChronicleRuntime.slots || [])
      : [];
    const aliveSlots = slots.filter((s: any) => !s.isFallenHardcore);
    const cur = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.hasActiveCharacter())
      ? ChronicleRuntime.getActiveSlot()
      : null;

    if (cur && !cur.isStandbyPreview && !cur.isFallenHardcore) {
      this.campfireMode = 'return';
      this.campfirePreviewSlotId = cur.slotId;
      this.campfirePri = cur.primaryMastery;
      if (cur.secondaryMastery && cur.secondaryMastery !== this.campfirePri) {
        this.campfireSec = cur.secondaryMastery;
      }
    } else if (slots.length > 0) {
      // 有档但无可靠上次角色或仅有陨落角色 -> 进入名册，不代选出征 (F02, F05)
      this.campfireMode = 'roster';
      const firstPick = aliveSlots[0] || slots[0];
      this.campfirePreviewSlotId = firstPick ? firstPick.slotId : null;
      if (firstPick) this.campfirePri = firstPick.primaryMastery;
    } else {
      // 真空档 -> 初见四步向导 (F01)
      this.campfireMode = 'first_sight';
      this.campfireWizardStep = 1;
      this.campfirePri = this.campfirePri || CAMPFIRE_8_ARC_ORDER_V4[0];
      this.campfireSec = null;
    }

    const modal = document.getElementById('campfireHallModal');
    if (modal) {
      modal.classList.remove('hidden');
      const prefersReduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (prefersReduce) this.campfireReducedMotion = true;
      modal.setAttribute('data-reduced-motion', this.campfireReducedMotion ? '1' : '0');
    }
    if (typeof SoundFx !== 'undefined' && typeof SoundFx.setCampfireAmbience === 'function') {
      SoundFx.setCampfireAmbience(true);
    }
    if (typeof StageBridge !== 'undefined' && typeof StageBridge.preloadCampfireHallAssets === 'function') {
      void StageBridge.preloadCampfireHallAssets();
    }
    this.renderCampfireSelectorUI();
    this.startCampfireLoop();
  },

  closeCampfireHall(allowEmptyForWiki = false) {
    if (!allowEmptyForWiki && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      const cur = ChronicleRuntime.getActiveSlot?.();
      if (!ChronicleRuntime.hasActiveCharacter() || (cur && cur.isFallenHardcore)) {
        showToast('请先选择一位可继续征途的先驱或点燃新篝火创建角色。', 'warn');
        return false;
      }
    }
    const modal = document.getElementById('campfireHallModal');
    if (modal) modal.classList.add('hidden');
    if (typeof SoundFx !== 'undefined' && typeof SoundFx.setCampfireAmbience === 'function') {
      SoundFx.setCampfireAmbience(false);
    }
    if (this.campfireRaf) {
      cancelAnimationFrame(this.campfireRaf);
      this.campfireRaf = null;
    }
    if (typeof StageBridge !== 'undefined') {
      if (!StageBridge.rafId && !StageBridge.pausedByTabLease) StageBridge.startLoopOnce();
      StageBridge.resizeCanvas();
    }
    if (!allowEmptyForWiki && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      if ((Game.combat?.tick ?? 0) === 0) syncLiveVitalsToAggregatedCaps();
      void ChronicleRuntime.accrueOfflineSecondsFromClockGap?.(Date.now());
      renderAll();
    }
    return true;
  },

  renderCampfireHall() { return this.renderCampfireSelectorUI(); },

  renderCampfireSelectorUI() {
    const allPluginsV2 = listMasteryPluginsV2();
    if (!allPluginsV2.some(p => p.id === this.campfirePri)) {
      this.campfirePri = allPluginsV2[0]?.id || 'valkyrie_ranger';
    }
    if (this.campfireSec && (this.campfireSec === this.campfirePri || !allPluginsV2.some(p => p.id === this.campfireSec))) {
      this.campfireSec = allPluginsV2.find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist';
    }

    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && hasDuplicateHostSlotsV43(ChronicleRuntime.slots)) {
      const v41Bridge = (globalThis as any).PerpetualDuskV41;
      if (v41Bridge && typeof v41Bridge.healDuplicateRoster === 'function') {
        if (!this._campfireHealInFlight) {
          this._campfireHealInFlight = true;
          void Promise.resolve(v41Bridge.healDuplicateRoster()).finally(() => {
            this._campfireHealInFlight = false;
          });
        }
      } else {
        repairDuplicateHostSlotsV43(ChronicleRuntime);
      }
    }
    const slots = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? (ChronicleRuntime.slots || [])
      : [];
    let selectedRosterIdx = typeof this.campfirePreviewIndex === 'number'
      && this.campfirePreviewIndex >= 0
      && this.campfirePreviewIndex < slots.length
      && (!this.campfirePreviewSlotId || slots[this.campfirePreviewIndex]?.slotId === this.campfirePreviewSlotId)
      ? this.campfirePreviewIndex
      : -1;
    if (selectedRosterIdx < 0 && this.campfirePreviewSlotId) {
      selectedRosterIdx = slots.findIndex((s: any) => s && s.slotId === this.campfirePreviewSlotId);
    }
    if (selectedRosterIdx < 0 && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.activeSlotId) {
      selectedRosterIdx = slots.findIndex((s: any) => s && s.slotId === ChronicleRuntime.activeSlotId);
    }
    if (selectedRosterIdx < 0 && slots.length > 0) selectedRosterIdx = 0;
    const previewSlot = selectedRosterIdx >= 0 ? slots[selectedRosterIdx] : null;
    const armedRosterIdx = typeof this.campfireArmedDeleteIndex === 'number'
      && this.campfireArmedDeleteIndex >= 0
      && this.campfireArmedDeleteIndex < slots.length
      && this.campfireArmedDeleteSlotId
      && slots[this.campfireArmedDeleteIndex]?.slotId === this.campfireArmedDeleteSlotId
      ? this.campfireArmedDeleteIndex
      : (this.campfireArmedDeleteSlotId ? slots.findIndex((s: any) => s && s.slotId === this.campfireArmedDeleteSlotId) : -1);

    if (this.campfireMode !== 'first_sight' && previewSlot && allPluginsV2.some(p => p.id === previewSlot.primaryMastery)) {
      this.campfirePri = previewSlot.primaryMastery;
    }

    // 1. 与画布八先驱坐标同源的具名 DOM 热区（直接叠于舞台八先驱身上，支持鼠标直选/悬停、Tab/方向键/Enter，兼容动态扩展插件）
    const orderedPlugins: typeof allPluginsV2 = this.getCampfireArcOrder(allPluginsV2);
    const priBox = document.getElementById('campfirePrimaryCards');
    if (priBox) {
      renderSafeHtml(priBox, orderedPlugins.map((plug) => {
        const k = plug.id;
        const on = k === this.campfirePri;
        const v3Prof = campfireProfile(k);
        const tagsText = v3Prof ? v3Prof.gameplayTags.join(' / ') : (plug.loreSummary || plug.shortName);
        const anchor = this.getCampfireActorAnchor(k, on);
        return `
          <button
            type="button"
            role="radio"
            aria-checked="${on ? 'true' : 'false'}"
            aria-label="${plug.name}（${tagsText}）"
            title="${plug.name} · ${tagsText}"
            data-camp-pri="${k}"
            class="campfire-actor-hotspot"
            style="left:${(anchor.xFrac * 100).toFixed(2)}%;top:${(anchor.yFrac * 100).toFixed(2)}%;"
          >
            <span class="sr-only">${plug.name}</span>
          </button>
        `;
      }).join(''));
      const activeIdx = Math.max(0, orderedPlugins.findIndex(p => p.id === this.campfirePri));
      const mobInd = document.getElementById('campfireMobilePioneerIndicator');
      if (mobInd) mobInd.textContent = `${activeIdx + 1} / ${orderedPlugins.length}`;
    }

    // 2. 三互斥状态显隐控制：A 归来 / B 名册 / C 初见
    const returnEl = document.getElementById('campfireReturnHeroOverlay');
    const rosterEl = document.getElementById('campfireRosterDrawer');
    const wizardEl = document.getElementById('campfireFirstSightWizardOverlay');
    if (returnEl) returnEl.classList.toggle('hidden', this.campfireMode !== 'return');
    if (rosterEl) rosterEl.classList.toggle('hidden', this.campfireMode !== 'roster');
    if (wizardEl) wizardEl.classList.toggle('hidden', this.campfireMode !== 'first_sight');

    // A · 归来数据投影（真实进度，未解锁省略）
    if (previewSlot && returnEl) {
      const dualTitle = getSlotEffectiveTitle(previewSlot);
      const modeZh = previewSlot.realm === 'hardcore' ? '专家模式' : '普通模式';
      const diffMap: Record<string, string> = { normal: '普通', nightmare: '噩梦', hell: '地狱' };
      const diffZh = diffMap[previewSlot.difficulty || 'normal'] || '普通';
      const actNum = Math.max(1, Number(previewSlot.act || 1));
      const locName = previewSlot.currentZoneName || '罗格营地';
      const nmEl = document.getElementById('campfireReturnHeroName');
      const clsEl = document.getElementById('campfireReturnHeroClassLine');
      const prgEl = document.getElementById('campfireReturnHeroProgressLine');
      if (nmEl) nmEl.textContent = previewSlot.heroName || '先驱';
      if (clsEl) clsEl.textContent = `Lv.${previewSlot.level || 1} · ${dualTitle} · ${modeZh}`;
      if (prgEl) prgEl.textContent = `${diffZh} · 第${actNum}幕 · ${locName}`;
    }

    // B · 名册列表投影（单击仅更新预览，点继续征途才切换；陨落灰影只读，F03/F05）
    const slotCountEl = document.getElementById('campfireSlotCountBadge');
    if (slotCountEl) slotCountEl.textContent = `${slots.length} 位先驱`;
    const rosterCardsEl = document.getElementById('campfireRosterCards');
    if (rosterCardsEl) {
      renderSafeHtml(rosterCardsEl, slots.length === 0
        ? `<div class="p-3 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]/75">当前域尚无先驱档案，请点击下方「创建先驱」。</div>`
        : slots.map((s: any, idx: number) => {
            const isSelected = idx === selectedRosterIdx;
            const isArmed = idx === armedRosterIdx;
            const isFallen = s.realm === 'hardcore' && Boolean(s.isFallenHardcore);
            const dualT = getSlotEffectiveTitle(s);
            const diffMap: Record<string, string> = { normal: '普通', nightmare: '噩梦', hell: '地狱' };
            const diffZh = diffMap[s.difficulty || 'normal'] || '普通';
            return `
              <div
                class="w-full min-h-[48px] p-2.5 border transition flex items-center justify-between gap-2 ${
                  isFallen
                    ? 'bg-[#0C0D10]/60 border-[#24282A] text-[#D8CEB6]/45'
                    : isSelected
                      ? 'bg-[#1A232B]/85 border-[#C6A46A] text-[#D8CEB6]'
                      : 'bg-[#0C0D10]/85 border-[#24282A] text-[#D8CEB6]/90 hover:border-[#C6A46A]/50'
                }"
              >
                <button
                  type="button"
                  data-camp-preview-slot="${escHtmlV41(s.slotId)}"
                  data-camp-slot-idx="${idx}"
                  class="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div class="flex items-center gap-1.5">
                    <span class="font-bold text-xs truncate">${isSelected ? '◆ ' : isFallen ? '† ' : ''}${escHtmlV41(s.heroName)}</span>
                    <span class="text-[11px] mono-num text-[#C6A46A]">Lv.${s.level || 1}</span>
                    <span class="px-1.5 py-0.2 text-[10px] border ${
                      s.realm === 'hardcore' ? 'border-[#6e2c28] text-[#e0948e]' : 'border-[#24282A] text-[#D8CEB6]/75'
                    }">${s.realm === 'hardcore' ? (isFallen ? '已陨落·只读' : '专家') : '普通'}</span>
                  </div>
                  <div class="text-[11px] text-[#D8CEB6]/65 mono-num truncate mt-0.5">
                    ${dualT} · ${diffZh} · ${isSelected ? '当前选中预览' : '点击预览'}
                  </div>
                </button>
                <button
                  type="button"
                  data-camp-delete-slot="${escHtmlV41(s.slotId)}"
                  data-camp-slot-idx="${idx}"
                  class="shrink-0 min-h-[32px] px-2 py-1 text-[11px] border transition ${
                    isArmed
                      ? 'bg-red-800 border-red-300 text-white font-bold'
                      : 'bg-[#1c1010] hover:bg-[#2b1515] border-rose-800/70 text-rose-200'
                  }"
                  title="点击两次确认删除该先驱角色"
                >
                  ${isArmed ? '⚠ 确认删除' : '删除'}
                </button>
              </div>
            `;
          }).join(''));
      const confirmEnterBtn = document.getElementById('btnCampfireRosterConfirmEnter') as HTMLButtonElement | null;
      const selObj = previewSlot;
      if (confirmEnterBtn) {
        const blocked = !selObj || (selObj.realm === 'hardcore' && Boolean(selObj.isFallenHardcore));
        confirmEnterBtn.disabled = blocked;
        confirmEnterBtn.classList.toggle('opacity-40', blocked);
      }
      const delSelBtn = document.getElementById('btnCampfireRosterDeleteSelected') as HTMLButtonElement | null;
      if (delSelBtn) {
        delSelBtn.disabled = !selObj;
        delSelBtn.classList.toggle('opacity-40', !selObj);
        const armedSel = Boolean(selObj && selectedRosterIdx >= 0 && armedRosterIdx === selectedRosterIdx);
        delSelBtn.textContent = armedSel ? `⚠ 确认删除【${selObj.heroName}】` : '删除角色';
        const warning = document.getElementById('campfireDeleteWarning');
        if (warning) warning.hidden = !armedSel;
      }
    }

    // C · 初见四步向导投影（F06, F07, F09）
    const stepLabels: Record<number, string> = {
      1: '步骤 1 / 4 · 选择先驱',
      2: '步骤 2 / 4 · 选择副专精',
      3: '步骤 3 / 4 · 铭刻姓名',
      4: '步骤 4 / 4 · 点燃篝火',
    };
    const stepInd = document.getElementById('campfireWizardStepIndicator');
    if (stepInd) stepInd.textContent = stepLabels[this.campfireWizardStep] || stepLabels[1];
    for (const stNum of [1, 2, 3, 4]) {
      document.getElementById(`campfireWizardStep${stNum}Pane`)?.classList.toggle('hidden', this.campfireWizardStep !== stNum);
    }

    const priPlugCamp = getMasteryPluginV2(this.campfirePri);
    const v3PriProf = campfireProfile(this.campfirePri);
    const st1Title = document.getElementById('campfireStep1TitleAndTags');
    const st1Story = document.getElementById('campfireStep1StoryLines');
    const st1Btn = document.getElementById('btnCampfireConfirmStep1Primary');
    const st1Notice = document.getElementById('campfireStep1ClearedSecNotice');
    if (st1Title) {
      const tags = v3PriProf ? v3PriProf.gameplayTags.join(' / ') : priPlugCamp.shortName;
      st1Title.textContent = `${priPlugCamp.name} · ${tags}`;
    }
    if (st1Story) {
      st1Story.textContent = v3PriProf
        ? `${v3PriProf.twoLineStory[0]}
${v3PriProf.twoLineStory[1]}`
        : (priPlugCamp.loreSummary || '');
    }
    const docCodesCamp = Object.keys(priPlugCamp.doctrines);
    if (!this.campfireRoute || !priPlugCamp.doctrines[this.campfireRoute]) {
      this.campfireRoute = docCodesCamp[0] || 'A';
    }
    const routePillsEl = document.getElementById('campfireStep1RoutePills');
    if (routePillsEl) {
      renderSafeHtml(routePillsEl, docCodesCamp
        .map((rc) => {
          const dView = priPlugCamp.doctrines[rc];
          const on = rc === this.campfireRoute;
          return `<button type="button" data-camp-route="${rc}" class="min-h-[34px] px-2.5 py-1 text-[11px] border transition ${
            on ? 'ruin-btn-ember font-bold' : 'bg-[#080B10] border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]'
          }">${on ? '★ ' : ''}${dView.name}</button>`;
        })
        .join(''));
    }
    const st1PlaystyleCard = document.getElementById('campfireStep1MasteryPlaystyleCard');
    if (st1PlaystyleCard) {
      renderSafeHtml(st1PlaystyleCard, renderCampfireStep1MasteriesSummaryHtmlV47(this.campfirePri, this.campfireRoute));
    }
    const activeRouteView = priPlugCamp.doctrines[this.campfireRoute] || priPlugCamp.doctrines.A;
    const quickStartBtn = document.getElementById('btnCampfireQuickStartLv1');
    if (quickStartBtn) quickStartBtn.textContent = `🔥 选择 ${priPlugCamp.name}（${activeRouteView.name}）立即启程`;
    if (st1Btn) st1Btn.textContent = `自定义副专精与模式 ›`;
    if (st1Notice) {
      st1Notice.textContent = this.campfireLastClearedSecMsg || '';
      st1Notice.classList.toggle('hidden', !this.campfireLastClearedSecMsg);
    }

    // 步骤 2：其余七种副专精与 V3 PAIRS.md 56 有序双职预览（严格遵循篝火八职业展示顺序）
    const recommendedSecId = orderedPlugins.find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist';
    const effSecId = (this.campfireSec && this.campfireSec !== this.campfirePri)
      ? this.campfireSec
      : recommendedSecId;
    const secBox = document.getElementById('campfireSecondaryPills');
    if (secBox) {
      renderSafeHtml(secBox, orderedPlugins
        .filter(plug => plug.id !== this.campfirePri)
        .map(plug => {
          const on = plug.id === effSecId;
          const isRec = plug.id === recommendedSecId;
          return `
            <button
              type="button"
              data-camp-sec="${plug.id}"
              class="min-h-[40px] px-3 py-1.5 text-xs border transition ${
                on ? 'ruin-btn-ember font-bold' : 'bg-[#080B10] border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]'
              }"
            >
              ${on ? '◆ ' : ''}${plug.name}${isRec ? ' · 推荐' : ''}
            </button>
          `;
        }).join(''));
    }

    const ksBox = document.getElementById('campfireKeystonePreview');
    if (ksBox) {
      const v3Pair = (
        v3PriProf && campfireProfile(effSecId)
      )
        ? buildCampfireOrderedPairPreviewV3(this.campfirePri as any, effSecId as any)
        : null;
      if (v3Pair && !('ok' in v3Pair && v3Pair.ok === false)) {
        const p = v3Pair as any;
        replaceHtmlPreservingDetails(ksBox, `
          <div class="font-bold text-xs text-[#FFD18A]">双职阶位：${p.dualClassTitle}（主修 ${p.primaryName} · 副修 ${p.secondaryName}）</div>
          <div class="text-xs text-[#D8CEB6]/85">${p.coreMechanicOneLiner}</div>
          <details data-detail-key="camp:${this.campfirePri}:${effSecId}" class="pt-1 text-[11px] text-[#D8CEB6]/70">
            <summary class="cursor-pointer text-[#C6A46A]">展开主副专精点池与元素转化流派预览（完整数值可进游戏查阅【圣典】）</summary>
            <div class="pt-1 space-y-0.5">
              <div>· 主专精上限 ${p.pointPoolsAndThresholdsDetail.primaryMaxHardPoints} 点 / 副专精上限 ${p.pointPoolsAndThresholdsDetail.secondaryMaxHardPoints} 点</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.keystoneUnlockRequirement}</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.transmutationBranchA}</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.transmutationBranchB}</div>
            </div>
          </details>
        `);
      } else {
        const secPlugCamp = getMasteryPluginV2(effSecId);
        renderSafeHtml(ksBox, `<div class="font-bold text-xs text-[#FFD18A]">双职阶位：${getDualClassTitle(this.campfirePri, effSecId)}（主修 ${priPlugCamp.name} · 副修 ${secPlugCamp.name}）</div>`);
      }
    }

    // 步骤 3 & 4：姓名校验、模式确认与契约汇总
    const inpNm = document.querySelector<HTMLInputElement>('#inpCampfireHeroName');
    const realmVal = document.querySelector<HTMLInputElement>('input[name="campfireRealm"]:checked')?.value || 'softcore';
    const isHc = realmVal === 'hardcore';
    const expRow = document.getElementById('campfireExpertPermadeathConfirmRow');
    if (expRow) expRow.classList.toggle('hidden', !isHc);
    const scopeHint = document.getElementById('campfireRealmEconomyScopeHint');
    if (scopeHint) {
      scopeHint.textContent = isHc
        ? '专家域：与普通域完全隔离；阵亡后角色与随身装备永久封存，同域共享仓库与圣杯，不继承角色钱包。'
        : '普通域：同域共享公共仓库与圣杯；角色钱包、等级与任务独立。';
    }
    const nmVal = validateCampfireHeroNameV3(inpNm?.value || '');
    const nmMsgEl = document.getElementById('campfireHeroNameValidationMsg');
    if (nmMsgEl) {
      nmMsgEl.textContent = nmVal.reasonMessageZh;
      nmMsgEl.className = `text-[11px] mt-1 ${nmVal.valid ? 'text-[#D8CEB6]/70' : 'text-[#e0948e]'}`;
    }

    const st4Card = document.getElementById('campfireStep4SummaryCard');
    if (st4Card) {
      const secPlug = getMasteryPluginV2(effSecId);
      const dualT = getDualClassTitle(this.campfirePri, effSecId);
      renderSafeHtml(st4Card, `
        <div class="font-bold text-sm text-[#FFD18A]"></div>
        <div class="text-xs text-[#D8CEB6]/85">主专精：${priPlugCamp.name}（${(priPlugCamp.doctrines[this.campfireRoute] || priPlugCamp.doctrines.A).name}） · 副专精：${secPlug.name}</div>
        <div class="text-xs text-[#D8CEB6]/85">规则域：${isHc ? '专家模式（永久死亡已确认 · 独立专家仓库）' : '普通模式（同域角色共享仓库与圣杯）'}</div>
        <div class="text-[11px] text-[#D8CEB6]/65">从 1 级罗格营地出发。洗点前可在角色页查看剩余免费次数。</div>
      `);
      st4Card.firstElementChild!.textContent = `${nmVal.valid ? nmVal.normalizedName : '未命名'} · ${dualT}`;
    }
  },
  stopCampfireLoop() {
    if (this.campfireRaf) {
      cancelAnimationFrame(this.campfireRaf);
      this.campfireRaf = null;
    }
  },
  startCampfireLoop() {
    (globalThis as any).__pdStopCampfireLoopV48 = () => this.stopCampfireLoop();
    (globalThis as any).__pdResumeCampfireLoopV48 = () => {
      const m = typeof document !== 'undefined' ? document.getElementById('campfireHallModal') : null;
      if (m && !m.classList.contains('hidden') && !this.campfireRaf) this.startCampfireLoop();
    };
    if (this.campfireRaf) cancelAnimationFrame(this.campfireRaf);
    this.campfireRaf = null;
    let lastPaintMs = -Infinity;
    let lastStaticSig = '';
    const tickDraw = (nowMs = performance.now()) => {
      const leasePhase = (globalThis as any).PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase;
      if ((typeof StageBridge !== 'undefined' && StageBridge.pausedByTabLease) || !isTabLeaseActiveForClocks() || leasePhase === 'STANDBY' || leasePhase === 'SUSPENDED' || leasePhase === 'SAVING' || leasePhase === 'WAITING' || leasePhase === 'ERROR') {
        this.campfireRaf = null;
        return;
      }
      const modal = document.getElementById('campfireHallModal');
      if (!modal || modal.classList.contains('hidden')) {
        this.campfireRaf = null;
        return;
      }
      this.campfireRaf = requestAnimationFrame(tickDraw);
      if (nowMs - lastPaintMs < 80) return;
      if ((typeof document !== 'undefined' && document.hidden) || offlineRuntimeBlockedV42() || hasPendingV41SettlementsV4()) return;
      const cvs = document.querySelector<HTMLCanvasElement>('#campfireHallCanvas');
      if (!cvs) return;
      const cW = cvs.clientWidth;
      const cH = cvs.clientHeight;
      if (cW <= 0 || cH <= 0) return;
      const cDpr = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1));
      const targetW = Math.round(cW * cDpr);
      const targetH = Math.round(cH * cDpr);
      const resized = cvs.width !== targetW || cvs.height !== targetH;
      if (resized) {
        cvs.width = targetW;
        cvs.height = targetH;
      }
      if (this.campfireReducedMotion) {
        const tierNow = typeof StageBridge !== 'undefined' ? StageBridge.tier : '';
        const powerSaveNow = typeof StageBridge !== 'undefined' ? Boolean(StageBridge.powerSaveMode) : false;
        const isSpriteReady = (s: any): boolean => {
          const im = s && typeof s === 'object' && 'img' in s ? s.img : s;
          if (!im) return false;
          if (typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement) return im.width > 0;
          if ('complete' in im && !im.complete) return false;
          return ('naturalWidth' in im ? Number(im.naturalWidth || 0) : Number(im.width || 0)) > 0;
        };
        const unitBank = typeof StageBridge !== 'undefined' ? (tierNow === 'fc_8bit' ? StageBridge.imgCache?.fc8_units : StageBridge.imgCache?.hd2d_units) : null;
        const stageBank = typeof StageBridge !== 'undefined' ? (tierNow === 'fc_8bit' ? StageBridge.imgCache?.fc8_stages : StageBridge.imgCache?.hd2d_stages) : null;
        const readyUnits = unitBank
          ? Object.values(unitBank).reduce((n: number, s: any) => n + (isSpriteReady(s) ? 1 : 0), 0)
          : 0;
        const stage1Ready = isSpriteReady(stageBank?.['1']) ? 1 : 0;
        const staticSig = `${this.campfirePri}|${this.campfireHoveredPri || ''}|${targetW}x${targetH}|${tierNow}|${powerSaveNow ? 1 : 0}|${readyUnits}|${stage1Ready}`;
        if (!resized && staticSig === lastStaticSig) {
          lastPaintMs = nowMs;
          return;
        }
        lastStaticSig = staticSig;
      } else {
        lastStaticSig = '';
      }
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(cDpr, 0, 0, cDpr, 0, 0);
      if (typeof StageBridge !== 'undefined') StageBridge.dpr = cDpr;
      if (!this.campfireReducedMotion) this.campfireFrame += 1;
      lastPaintMs = nowMs;
      this.drawCampfireScene(ctx, cW, cH);
    };
    tickDraw();
  },

  drawCampfireScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.campfireLogicalW = w;
    this.campfireLogicalH = h;
    const isFc8Camp = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
    if (isFc8Camp || typeof StageBridge === 'undefined') {
      if (typeof StageBridge !== 'undefined' && StageBridge.drawStageBackdropImage(ctx, w, h, 0, 'fc_8bit', 1)) {
        // 8-Bit Act 1 pixel backdrop
      } else {
        ctx.fillStyle = '#080B10';
        ctx.fillRect(0, 0, w, h);
      }
      const fireX = Math.round(w * 0.50);
      const fireY = Math.round(h * 0.78);
      const keys = [...CAMPFIRE_8_ARC_ORDER_V4];
      this.campfireHitBoxes = [];
      keys.forEach((mKey, idx) => {
        const selected = mKey === this.campfirePri;
        const hovered = mKey === this.campfireHoveredPri && !selected;
        const anchor = this.getCampfireActorAnchor(mKey, selected);
        const sx = Math.round(w * anchor.xFrac);
        const sy = Math.round(h * anchor.yFrac);
        const kit = MASTERY_SKILL_KITS[mKey] || MASTERY_SKILL_KITS.storm_sorcery;
        this.campfireHitBoxes.push({ mKey, cx: sx, cy: sy - 28, x0: sx - 44, x1: sx + 44, y0: sy - 88, y1: sy + 28 });
        if (typeof StageBridge !== 'undefined') {
          StageBridge.drawPaperStandee(ctx, {
            id: mKey, kind: 'sorc', mastery: mKey, team: idx < 4 ? 'ally' : 'enemy',
            x: idx, lane: 1, hp: 100, maxHp: 100, phase: selected ? 'windup' : 'idle',
            color: kit.fxColor, scale: selected ? 1.22 : (hovered ? 1.06 : 1.0), hideOverheadBars: true
          }, { sx, sy, sc: 1.0 });
        }
        ctx.font = `${selected ? '700' : '600'} 12px "Fusion Pixel 12px Proportional SC", "Fusion Pixel 12px Monospaced SC", "SimSun", "Songti SC", serif`;
        const lbl = `${MASTERY_DEFS[mKey].name}`;
        const tw = ctx.measureText(lbl).width;
        const padX = 6;
        const pillW = Math.round(tw + padX * 2);
        const pillX = Math.round(sx - pillW / 2);
        const pillY = sy + 5;
        ctx.fillStyle = selected ? 'rgba(28, 20, 10, 0.90)' : (hovered ? 'rgba(20, 16, 11, 0.88)' : 'rgba(9, 8, 7, 0.84)');
        ctx.fillRect(pillX, pillY, pillW, 17);
        ctx.strokeStyle = selected ? 'rgba(246, 198, 104, 0.92)' : (hovered ? 'rgba(222, 186, 118, 0.82)' : 'rgba(176, 154, 122, 0.48)');
        ctx.lineWidth = 1;
        ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, 16);
        const lx = Math.round(sx - tw / 2);
        ctx.fillStyle = '#040302';
        ctx.fillText(lbl, lx + 1, sy + 18);
        ctx.fillStyle = selected ? '#ffe699' : (hovered ? '#f8e6be' : '#f4ebd9');
        ctx.fillText(lbl, lx, sy + 17);
      });
      const fireAsset = (typeof StageBridge !== 'undefined') ? StageBridge.imgCache.fc8_units.campfire_prop : null;
      if (fireAsset && fireAsset.img && fireAsset.img.complete && fireAsset.img.naturalWidth > 0) {
        const fhDraw = 58;
        const fwDraw = Math.round(58 * (fireAsset.w / fireAsset.h));
        const slowBreath = 0.72 + 0.16 * (0.5 + 0.5 * Math.sin(this.campfireFrame * 0.020));
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = slowBreath;
        ctx.drawImage(fireAsset.img, Math.round(fireX - fwDraw / 2), Math.round(fireY + 8 - fhDraw), fwDraw, fhDraw);
        ctx.restore();
      }
      return;
    }

    // HD-2D 模式篝火大厅：接入 WebGL GLSL 移轴散景 + 中央篝火 HDR 动态点光源 + 八先驱向外辐射斜切长影 + 暖金盔甲火光边缘受光！
    StageBridge.frameSeq = (StageBridge.frameSeq || 0) + 1;
    const bufs = StageBridge.ensureOffscreenBuffers(w, h);
    const sCtx = (bufs && bufs.sCtx) ? bufs.sCtx : ctx;
    const eCtx = (bufs && bufs.eCtx) ? bufs.eCtx : null;
    if (sCtx !== ctx) sCtx.clearRect(0, 0, w, h);
    if (eCtx) {
      eCtx.globalCompositeOperation = 'source-over';
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);
      eCtx.globalCompositeOperation = 'lighter';
    }

    StageBridge.drawRuinedCathedralBackdrop(sCtx, w, h, 0, 1);

    const fireX = Math.round(w * 0.50);
    const fireY = Math.round(h * 0.78);
    // v52：安静、若隐若现的缓慢余烬呼吸（~0.20Hz 约5秒一息，消除高频闪烁与跳动）
    const slowT = this.campfireFrame * 0.021;
    const emberWave = 0.5 + 0.5 * (0.65 * Math.sin(slowT) + 0.35 * Math.sin(slowT * 0.47 + 1.1));
    const flick = 0.94 + emberWave * 0.07;

    // 注册中央沉静余烬点光源 + 两侧修道院冷蓝月光
    StageBridge.frameLights = [
      { x: fireX, y: fireY - 16, radius: Math.round(w * 0.42), r: 242, g: 146, b: 66, intensity: 1.16 * flick },
      { x: w * 0.04, y: h * 0.25, radius: 160, r: 120, g: 156, b: 205, intensity: 0.45 },
      { x: w * 0.96, y: h * 0.25, radius: 160, r: 120, g: 156, b: 205, intensity: 0.45 }
    ];
    StageBridge.drawWetStoneLightReflections(sCtx, eCtx, w, h);

    if (eCtx) {
      const haloAlpha = (0.14 + emberWave * 0.13).toFixed(3);
      const midAlpha = (0.05 + emberWave * 0.06).toFixed(3);
      const fg = eCtx.createRadialGradient(fireX, fireY - 18, 2, fireX, fireY - 16, Math.round(52 + emberWave * 8));
      fg.addColorStop(0, `rgba(245, 158, 72, ${haloAlpha})`);
      fg.addColorStop(0.55, `rgba(198, 82, 28, ${midAlpha})`);
      fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      eCtx.fillStyle = fg;
      eCtx.fillRect(fireX - 72, fireY - 82, 144, 98);
    }

    const keys = [...CAMPFIRE_8_ARC_ORDER_V4];
    this.campfireHitBoxes = [];
    const labelsToDraw: Array<{ sx: number; sy: number; selected: boolean; hovered: boolean; lbl: string }> = [];

    keys.forEach((mKey, idx) => {
      const selected = mKey === this.campfirePri;
      const hovered = mKey === this.campfireHoveredPri && !selected;
      const anchor = this.getCampfireActorAnchor(mKey, selected);
      const sx = Math.round(w * anchor.xFrac);
      const sy = Math.round(h * anchor.yFrac);
      const kit = MASTERY_SKILL_KITS[mKey] || MASTERY_SKILL_KITS.storm_sorcery;
      this.campfireHitBoxes.push({ mKey, cx: sx, cy: sy - 32, x0: sx - 44, x1: sx + 44, y0: sy - 92, y1: sy + 28 });

      if (selected) {
        StageBridge.drawHdrBoostRunicCircle(sCtx, eCtx, sx, sy + 4, 22, '238,192,98', 0.52);
        const sg = sCtx.createLinearGradient(sx, 10, sx, sy + 4);
        sg.addColorStop(0, 'rgba(227, 192, 112, 0)');
        sg.addColorStop(1, 'rgba(227, 192, 112, 0.18)');
        sCtx.fillStyle = sg;
        sCtx.fillRect(sx - 18, 10, 36, sy - 6);
      } else if (hovered) {
        StageBridge.drawHdrBoostRunicCircle(sCtx, eCtx, sx, sy + 4, 17, '218,180,112', 0.24);
      }

      StageBridge.drawHd2dLitUnit(sCtx, eCtx, {
        id: mKey, kind: 'sorc', mastery: mKey, team: idx < 4 ? 'ally' : 'enemy',
        x: idx, lane: 1, hp: 100, maxHp: 100, phase: selected ? 'windup' : 'idle',
        color: kit.fxColor, scale: selected ? 1.18 : (hovered ? 1.03 : 0.96), hideOverheadBars: true
      }, { sx, sy, sc: 1.0 });

      labelsToDraw.push({ sx, sy, selected, hovered, lbl: `${MASTERY_DEFS[mKey].name}` });
    });

    // 中央石圈焦木篝火：底座完全静止不抖动，火光呈若隐若现的静谧明灭，伴随零星缓慢飘散的微弱火花
    const fireAsset = StageBridge.imgCache.hd2d_units.campfire_prop;
    if (fireAsset && fireAsset.img && fireAsset.img.complete && fireAsset.img.naturalWidth > 0) {
      const fhDraw = 66;
      const fwDraw = Math.round(66 * (fireAsset.w / fireAsset.h));
      const drawX = Math.round(fireX - fwDraw / 2);
      const drawY = Math.round(fireY + 8 - fhDraw);
      sCtx.save();
      sCtx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      sCtx.beginPath();
      sCtx.ellipse(fireX, fireY + 5, Math.round(fwDraw * 0.45), 5.5, 0, 0, Math.PI * 2);
      sCtx.fill();
      sCtx.globalAlpha = 0.64 + emberWave * 0.22; // 0.64 ~ 0.86 若隐若现呼吸
      sCtx.drawImage(fireAsset.img, drawX, drawY, fwDraw, fhDraw);
      sCtx.restore();
      if (eCtx) {
        eCtx.save();
        eCtx.globalAlpha = 0.09 + emberWave * 0.14; // 极柔和余烬辉光
        eCtx.drawImage(fireAsset.img, drawX, drawY, fwDraw, fhDraw);
        eCtx.restore();
      }
    }
    // 零星火花（共 5 缕长周期稀疏微火星，同一时刻仅 2~3 点微光缓缓升起并自然隐没）
    const sparkCycles = [310, 370, 430, 340, 410];
    const sparkOffsets = [17, 139, 251, 83, 311];
    for (let i = 0; i < 5; i++) {
      const cyc = sparkCycles[i];
      const phase = ((this.campfireFrame + sparkOffsets[i]) % cyc) / cyc;
      if (phase > 0.46) continue; // 过半时间静默留白，营造偶发零星感
      const localP = phase / 0.46; // 0 -> 1
      const fade = Math.sin(Math.PI * localP); // 平滑淡入并缓缓隐没
      const driftX = (i - 2) * 3.5 + Math.sin(localP * 3.2 + i * 2.1) * (3 + localP * 7);
      const ex = fireX + driftX;
      const ey = (fireY - 14) - localP * (h * 0.26);
      const er = 0.65 + (1 - localP * 0.5) * 0.65;
      if (eCtx) {
        eCtx.fillStyle = `rgba(245, ${155 + (i % 3) * 22}, 78, ${(fade * 0.42).toFixed(3)})`;
        eCtx.beginPath(); eCtx.arc(ex, ey, er * 1.25, 0, Math.PI * 2); eCtx.fill();
      }
      sCtx.fillStyle = `rgba(252, 214, 146, ${(fade * 0.62).toFixed(3)})`;
      sCtx.beginPath(); sCtx.arc(ex, ey, er, 0, Math.PI * 2); sCtx.fill();
    }

    StageBridge.drawCultArchitecturalOverlay(sCtx, w, h, 0, false, 1);

    if (sCtx !== ctx && eCtx) {
      StageBridge.compositeHd2dToScreen(ctx, bufs.sCvs, bufs.eCvs, w, h);
    }

    // 在 WebGL 光学散景之后绘制高对比度暗底描边修会铭牌（去除性别符号，清晰区分石砖地面与文字）
    for (const item of labelsToDraw) {
      ctx.font = `${item.selected ? '700' : '600'} 12px "Cinzel", "EB Garamond", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "Songti SC", serif`;
      const tw = ctx.measureText(item.lbl).width;
      const padX = 7;
      const pillW = Math.round(tw + padX * 2);
      const pillH = 18;
      const pillX = Math.round(item.sx - pillW / 2);
      const pillY = item.sy + 4;
      ctx.save();
      ctx.fillStyle = item.selected ? 'rgba(32, 22, 11, 0.90)' : (item.hovered ? 'rgba(22, 17, 11, 0.88)' : 'rgba(10, 8, 7, 0.84)');
      ctx.strokeStyle = item.selected ? 'rgba(248, 200, 104, 0.95)' : (item.hovered ? 'rgba(222, 186, 118, 0.84)' : 'rgba(182, 160, 128, 0.50)');
      ctx.lineWidth = 1.1;
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 4);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(pillX, pillY, pillW, pillH);
        ctx.strokeRect(pillX, pillY, pillW, pillH);
      }
      ctx.restore();
      const lx = Math.round(item.sx - tw / 2);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(4, 3, 2, 0.95)';
      ctx.strokeText(item.lbl, lx, item.sy + 17);
      ctx.fillStyle = item.selected ? '#ffe699' : (item.hovered ? '#faebc7' : '#f4ebd9');
      ctx.fillText(item.lbl, lx, item.sy + 17);
    }
  },

  // ==================== 内嵌实时联动《赫拉迪姆攻略圣典》 ====================
  codexPropSection: 'all',
  codexRwFilter: 'all',
  _lastCodexRenderSig: '',

  syncCodexTabButtonsUI() {
    if (typeof document === 'undefined') return;
    const activeTab = this.codexTab || 'walkthrough';
    const hasQuery = Boolean((this.codexQuery || '').trim());
    const breadcrumbMap: Record<string, string> = {
      walkthrough: '新手指南 / 成长路线',
      build_master_guide: '新手指南 / 构筑指南',
      runewords: '装备与配方 / 符文之语',
      class_sets: '装备与配方 / 职业套装',
      mechanics: '装备与配方 / 方块与挑战',
      masteries: '职业与机制 / 双职矩阵',
      breakpoints: '职业与机制 / 战斗断点',
      proprietary_systems: '职业与机制 / 特有机制',
    };
    const bcEl = document.getElementById('codexActiveBreadcrumbLabel');
    if (bcEl) {
      bcEl.textContent = hasQuery ? `全局搜索结果（原章节：${breadcrumbMap[activeTab] || '成长路线'}）` : (breadcrumbMap[activeTab] || '新手指南 / 成长路线');
    }
    const crossRetBtn = document.getElementById('btnCodexCrossPageReturn');
    if (crossRetBtn) {
      if (hasPendingCodexContextReturnV44() && Game.activeTab === 'codex') {
        syncCodexReturnButtonDomV44();
      } else if ((Game as any)._crossPageOriginStack?.length > 0 && Game.activeTab === 'codex') {
        crossRetBtn.classList.remove('hidden');
      } else {
        crossRetBtn.classList.add('hidden');
      }
    }
    document.querySelectorAll('.codex-tab-btn').forEach(b => {
      const t = b.getAttribute('data-codex-tab') || '';
      const on = !hasQuery && t === activeTab;
      const current = on ? 'page' : 'false';
      if (b.getAttribute('aria-current') !== current) b.setAttribute('aria-current', current);
      const nextClass = on
        ? 'codex-tab-btn w-full text-left px-2.5 py-1.5 rounded bg-[#241c13] border border-[#d5a65c] border-l-2 text-[#e4c99b] font-bold'
        : 'codex-tab-btn w-full text-left px-2.5 py-1.5 rounded bg-transparent border border-transparent text-[#d2c6b4] hover:bg-[#1c1713] hover:text-[#e4c99b]';
      if (b.className !== nextClass) b.className = nextClass;
    });
  },

  ...codexPresentation,
  bindEvents() {
    // 17 · 篝火首页与先驱选择交互绑定（全部采用空安全委托，支持键盘、触控、四步建角与分层返回）
    document.getElementById('btnOpenCampfireHall')?.addEventListener('click', () => {
      closeTopHeaderDrawers();
      this.openCampfireHall();
    });
    document.getElementById('btnResumeCurrentHero')?.addEventListener('click', () => {
      if (typeof SoundFx !== 'undefined' && SoundFx.campfireConfirmStep) SoundFx.campfireConfirmStep('footstep_leather');
      this.closeCampfireHall();
    });
    document.getElementById('btnCampfireOpenWiki')?.addEventListener('click', () => {
      this._campfireSuspendedForWiki = {
        mode: this.campfireMode,
        step: this.campfireWizardStep,
        pri: this.campfirePri,
        sec: this.campfireSec,
        previewSlotId: this.campfirePreviewSlotId,
      };
      this.closeCampfireHall(true);
      switchMainTab('codex');
    });
    document.getElementById('btnCampfireOpenRoster')?.addEventListener('click', () => {
      this.campfireMode = 'roster';
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireStartCreateWizard')?.addEventListener('click', () => {
      this.campfireMode = 'first_sight';
      this.campfireWizardStep = 1;
      this.campfireSec = null;
      this.campfireLastClearedSecMsg = '';
      const inpNm = document.querySelector<HTMLInputElement>('#inpCampfireHeroName');
      if (inpNm) inpNm.value = MASTERY_DEFS[this.campfirePri]?.defaultHero || '奥尔德林';
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireRosterCancel')?.addEventListener('click', () => {
      const cur = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
      if (cur && !cur.isFallenHardcore) {
        this.campfirePreviewSlotId = cur.slotId;
        this.campfireMode = 'return';
        this.renderCampfireSelectorUI();
      }
    });
    document.getElementById('btnCampfireRosterCreateNew')?.addEventListener('click', () => {
      this.campfireMode = 'first_sight';
      this.campfireWizardStep = 1;
      this.campfireSec = null;
      const inpNm = document.querySelector<HTMLInputElement>('#inpCampfireHeroName');
      if (inpNm) inpNm.value = MASTERY_DEFS[this.campfirePri]?.defaultHero || '奥尔德林';
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireRosterConfirmEnter')?.addEventListener('click', async () => {
      if (this.campfireInFlightCreate || typeof ChronicleRuntime === 'undefined') return;
      const slotsNow = ChronicleRuntime.slots || [];
      const idxNow = typeof this.campfirePreviewIndex === 'number' && this.campfirePreviewIndex >= 0 && this.campfirePreviewIndex < slotsNow.length
        ? this.campfirePreviewIndex
        : slotsNow.findIndex((s: any) => s && s.slotId === this.campfirePreviewSlotId);
      const target = idxNow >= 0 ? slotsNow[idxNow] : null;
      if (!target || (target.realm === 'hardcore' && target.isFallenHardcore)) {
        showToast('已陨落的专家先驱为只读纪念档案，不可继续征途。', 'warn');
        return;
      }
      this.campfireInFlightCreate = true;
      try {
        if (typeof SoundFx !== 'undefined' && SoundFx.campfireConfirmStep) SoundFx.campfireConfirmStep('armor_clink');
        ChronicleRuntime.loadSlotIntoLiveGame(target.slotId, false);
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.switchOrSyncActiveHostSlot === 'function') {
          await v41Bridge.switchOrSyncActiveHostSlot();
        }
        this.resetSlotBreakpointBaseline(ChronicleRuntime.getActiveSlot());
        this.closeCampfireHall();
        switchMainTab('battle');
      } finally {
        this.campfireInFlightCreate = false;
      }
    });

    // 初见四步向导按钮
    document.getElementById('btnCampfireCancelWizard')?.addEventListener('click', () => {
      const slots = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.slots) || [];
      const cur = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
      if (cur && !cur.isFallenHardcore) {
        this.campfireMode = 'return';
      } else if (slots.length > 0) {
        this.campfireMode = 'roster';
      }
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireConfirmStep1Primary')?.addEventListener('click', () => {
      if (!this.campfireSec || this.campfireSec === this.campfirePri) {
        const allP = listMasteryPluginsV2();
        this.campfireSec = allP.find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist';
      }
      this.campfireWizardStep = 2;
      if (typeof SoundFx !== 'undefined' && SoundFx.campfireConfirmStep) SoundFx.campfireConfirmStep('footstep_leather');
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireBackToStep1')?.addEventListener('click', () => {
      this.campfireWizardStep = 1;
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireConfirmStep2Secondary')?.addEventListener('click', () => {
      if (!this.campfireSec || this.campfireSec === this.campfirePri) {
        const allP = listMasteryPluginsV2();
        this.campfireSec = allP.find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist';
      }
      this.campfireWizardStep = 3;
      this.renderCampfireSelectorUI();
      document.querySelector<HTMLInputElement>('#inpCampfireHeroName')?.focus();
    });
    document.getElementById('btnCampfireBackToStep2')?.addEventListener('click', () => {
      this.campfireWizardStep = 2;
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireConfirmStep3Name')?.addEventListener('click', () => {
      const inp = document.querySelector<HTMLInputElement>('#inpCampfireHeroName');
      const v = validateCampfireHeroNameV3(inp?.value || '');
      if (!v.valid) {
        showToast(v.reasonMessageZh, 'warn');
        this.renderCampfireSelectorUI();
        return;
      }
      const isHc = (document.querySelector<HTMLInputElement>('input[name="campfireRealm"]:checked')?.value || 'softcore') === 'hardcore';
      const hcChk = document.querySelector<HTMLInputElement>('#chkCampfireExpertPermadeath');
      if (isHc && !hcChk?.checked) {
        showToast('专家模式存在永久死亡，请先勾选独立永久死亡确认项。', 'warn');
        return;
      }
      this.campfireWizardStep = 4;
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireBackToStep3')?.addEventListener('click', () => {
      this.campfireWizardStep = 3;
      this.renderCampfireSelectorUI();
    });
    document.querySelector<HTMLInputElement>('#inpCampfireHeroName')?.addEventListener('input', () => {
      this.renderCampfireSelectorUI();
    });
    document.querySelectorAll<HTMLInputElement>('input[name="campfireRealm"]').forEach(rad => {
      rad.addEventListener('change', () => {
        // F07: 改模式重验资格、撤销旧确认
        const hcChk = document.querySelector<HTMLInputElement>('#chkCampfireExpertPermadeath');
        if (hcChk) hcChk.checked = false;
        this.renderCampfireSelectorUI();
      });
    });

    // 顶栏静音、减少动效与只读存档管理
    document.getElementById('btnCampfireToggleMute')?.addEventListener('click', e => {
      SoundFx.enabled = !SoundFx.enabled;
      SoundFx.setCampfireAmbience(SoundFx.enabled);
      (e.currentTarget as HTMLElement).textContent = SoundFx.enabled ? '音效: 开' : '静音';
    });
    document.getElementById('btnCampfireReducedMotionToggle')?.addEventListener('click', e => {
      this.campfireReducedMotion = !this.campfireReducedMotion;
      document.getElementById('campfireHallModal')?.setAttribute('data-reduced-motion', this.campfireReducedMotion ? '1' : '0');
      (e.currentTarget as HTMLElement).textContent = this.campfireReducedMotion ? '动效: 精简' : '动效: 开';
    });
    document.getElementById('btnCampfireQuickStartLv1')?.addEventListener('click', async () => {
      if (this.campfireInFlightCreate) return;
      const defaultName = MASTERY_DEFS[this.campfirePri]?.defaultHero || '奥尔德林';
      const secId = (this.campfireSec && this.campfireSec !== this.campfirePri)
        ? this.campfireSec
        : (listMasteryPluginsV2().find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist');
      const chosenRoute = this.campfireRoute || 'A';
      this.campfireInFlightCreate = true;
      try {
        const created = ChronicleRuntime.createNewCharacterSlot(defaultName, 'softcore', this.campfirePri, secId, 'pure_zero_legacy_lv1', chosenRoute);
        if (created) {
          this.campfirePreviewSlotId = created.slotId;
          this.campfireMode = 'return';
          const v41Bridge = (globalThis as any).PerpetualDuskV41;
          if (v41Bridge && typeof v41Bridge.syncV41FromHostHero === 'function') {
            await v41Bridge.syncV41FromHostHero(created.heroName || defaultName, 'softcore', this.campfirePri, chosenRoute, created.slotId);
          }
          this.resetSlotBreakpointBaseline(created);
          if (typeof SoundFx !== 'undefined' && SoundFx.forgeAwakenChord) SoundFx.forgeAwakenChord();
          this.closeCampfireHall();
          switchMainTab('battle');
          pushLog(`新先驱「${created.heroName || defaultName}」点燃篝火踏入罗格营地（Lv.1 推荐开局）。`, 'q-unique font-bold');
        }
      } finally {
        this.campfireInFlightCreate = false;
      }
    });
    document.getElementById('btnNewSlotGotoCampfireWizard')?.addEventListener('click', () => {
      document.getElementById('newSlotModal')?.classList.add('hidden');
      this.campfireMode = 'first_sight';
      this.campfireWizardStep = 1;
      this.openCampfireHall();
      this.campfireMode = 'first_sight';
      this.campfireWizardStep = 1;
      this.renderCampfireSelectorUI();
    });
    const syncCampfireArchiveModalFields = async () => {
      const txt = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode');
      const hint = document.getElementById('campfireArchiveStatusHint');
      if (typeof ChronicleRuntime !== 'undefined') {
        const code = await exportWholeArchiveV42();
        if (!code) return;
        if (txt) txt.value = code;
        if (hint) {
          const cnt = Array.isArray(ChronicleRuntime.slots) ? ChronicleRuntime.slots.length : 0;
          hint.textContent = `当前名册: ${cnt} 位先驱 · 双库整档 · SHA-256 校验`;
        }
      }
    };
    document.getElementById('btnCampfireOpenArchiveManage')?.addEventListener('click', () => {
      syncCampfireArchiveModalFields();
      document.getElementById('campfireArchiveManageModal')?.classList.remove('hidden');
    });
    document.getElementById('btnCloseCampfireArchiveManage')?.addEventListener('click', () => {
      document.getElementById('campfireArchiveManageModal')?.classList.add('hidden');
      document.getElementById('btnCampfireOpenArchiveManage')?.focus();
    });
    document.getElementById('btnCampfireExportArchive')?.addEventListener('click', async () => {
      const code = await exportWholeArchiveV42();
      if (!code) return;
      const txt = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode');
      if (txt) {
        txt.value = code;
        txt.focus();
        txt.select();
      }
      const copied = await copyTextSafe(code);
      showToast(copied ? '已复制带 SHA-256 校验的双库整档码！' : '已生成双库整档码，请从文本框手动复制。', copied ? 'gold' : 'info');
    });
    document.getElementById('btnCampfireImportArchive')?.addEventListener('click', async () => {
      const raw = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode')?.value || '';
      const ok = await importWholeArchiveV42(raw);
      if (ok) {
        document.getElementById('campfireArchiveManageModal')?.classList.add('hidden');
        this.openCampfireHall();
      }
    });

    const stepPioneer = (delta: number) => {
      const allP: ReturnType<typeof listMasteryPluginsV2> = this.getCampfireArcOrder(listMasteryPluginsV2());
      if (!allP.length) return;
      const curIdx = Math.max(0, allP.findIndex(p => p.id === this.campfirePri));
      const nextIdx = (curIdx + delta + allP.length) % allP.length;
      this._selectCampfirePrimaryPreview(allP[nextIdx].id);
    };
    document.getElementById('btnCampfirePrevPioneer')?.addEventListener('click', () => stepPioneer(-1));
    document.getElementById('btnCampfireNextPioneer')?.addEventListener('click', () => stepPioneer(1));

    this._selectCampfirePrimaryPreview = (nextPriId: string) => {
      if (!nextPriId) return;
      this.campfirePri = nextPriId;
      if (this.campfireSec && this.campfireSec === this.campfirePri) {
        this.campfireSec = null;
        this.campfireLastClearedSecMsg = '已切换主专精，原同名副专精已清除，请在下一步重新选择。';
      } else {
        this.campfireLastClearedSecMsg = '';
      }
      const inpNm = document.querySelector<HTMLInputElement>('#inpCampfireHeroName');
      if (inpNm) {
        const starterNames = new Set(['荒野拓荒者·艾丹', '先驱·艾丹', '弗拉维', ...Object.values(MASTERY_DEFS).map((d: any) => d.defaultHero)]);
        if (!inpNm.value.trim() || starterNames.has(inpNm.value.trim())) {
          inpNm.value = MASTERY_DEFS[this.campfirePri]?.defaultHero || '奥尔德林';
        }
      }
      this.renderCampfireSelectorUI();
    };

    // 点击与悬停篝火画布上的先驱剪影（坐标与 DOM 热区同源）
    const resolveCampfireCanvasHit = (clientX: number, clientY: number, cvs: HTMLCanvasElement) => {
      const rect = cvs.getBoundingClientRect();
      const logW = this.campfireLogicalW || rect.width || 1;
      const logH = this.campfireLogicalH || rect.height || 1;
      const mx = (clientX - rect.left) * (logW / Math.max(1, rect.width));
      const my = (clientY - rect.top) * (logH / Math.max(1, rect.height));
      const candidates = this.campfireHitBoxes.filter((b: any) => mx >= b.x0 && mx <= b.x1 && my >= b.y0 && my <= b.y1);
      candidates.sort((a: any, b: any) => Math.hypot(mx - (a.cx ?? (a.x0 + a.x1) / 2), my - (a.cy ?? (a.y0 + a.y1) / 2)) - Math.hypot(mx - (b.cx ?? (b.x0 + b.x1) / 2), my - (b.cy ?? (b.y0 + b.y1) / 2)));
      return candidates[0] || null;
    };
    const campCvs = document.querySelector<HTMLCanvasElement>('#campfireHallCanvas');
    if (campCvs) {
      campCvs.addEventListener('click', e => {
        const hit = resolveCampfireCanvasHit(e.clientX, e.clientY, campCvs);
        if (hit) {
          if (this.campfireMode !== 'first_sight') {
            this.campfireMode = 'first_sight';
            this.campfireWizardStep = 1;
          }
          this._selectCampfirePrimaryPreview(hit.mKey);
        }
      });
      campCvs.addEventListener('mousemove', e => {
        const hit = resolveCampfireCanvasHit(e.clientX, e.clientY, campCvs);
        this.campfireHoveredPri = hit ? hit.mKey : null;
      });
      campCvs.addEventListener('mouseleave', () => {
        this.campfireHoveredPri = null;
      });
    }
    const campPriContainer = document.getElementById('campfirePrimaryCards');
    if (campPriContainer) {
      campPriContainer.addEventListener('mouseover', e => {
        const btn = (e.target as HTMLElement).closest('[data-camp-pri]');
        this.campfireHoveredPri = btn ? btn.getAttribute('data-camp-pri') : null;
      });
      campPriContainer.addEventListener('mouseout', e => {
        const rel = e.relatedTarget as HTMLElement | null;
        if (!rel || !rel.closest?.('[data-camp-pri]')) {
          this.campfireHoveredPri = null;
        }
      });
      campPriContainer.addEventListener('focusin', e => {
        const btn = (e.target as HTMLElement).closest('[data-camp-pri]');
        this.campfireHoveredPri = btn ? btn.getAttribute('data-camp-pri') : null;
      });
      campPriContainer.addEventListener('focusout', e => {
        const rel = e.relatedTarget as HTMLElement | null;
        if (!rel || !rel.closest?.('[data-camp-pri]')) {
          this.campfireHoveredPri = null;
        }
      });
    }

    // 篝火大厅委托点击与方向键导航 (F11)
    const campModalEl = document.getElementById('campfireHallModal');
    campModalEl?.addEventListener('keydown', e => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return; // 姓名键入不抢快捷键 (F11)
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPioneer(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPioneer(1);
      }
    });

    campModalEl?.addEventListener('click', e => {
      const priBtn = (e.target as HTMLElement).closest('[data-camp-pri]');
      if (priBtn) {
        if (this.campfireMode !== 'first_sight') {
          this.campfireMode = 'first_sight';
          this.campfireWizardStep = 1;
        }
        this._selectCampfirePrimaryPreview(priBtn.getAttribute('data-camp-pri') || '');
        return;
      }
      const secBtn = (e.target as HTMLElement).closest('[data-camp-sec]');
      if (secBtn) {
        this.campfireSec = secBtn.getAttribute('data-camp-sec');
        this.renderCampfireSelectorUI();
        return;
      }
      const routeBtn = (e.target as HTMLElement).closest('[data-camp-route]');
      if (routeBtn) {
        this.campfireRoute = routeBtn.getAttribute('data-camp-route') || 'A';
        this.renderCampfireSelectorUI();
        return;
      }
      const delSlotBtn = (e.target as HTMLElement).closest('[data-camp-delete-slot]');
      if (delSlotBtn) {
        const sid = delSlotBtn.getAttribute('data-camp-delete-slot') || '';
        const rawIdx = Number(delSlotBtn.getAttribute('data-camp-slot-idx'));
        const rowIdx = Number.isInteger(rawIdx) && rawIdx >= 0 ? rawIdx : -1;
        if (!sid && rowIdx < 0) return;
        const sameArmed = this.campfireArmedDeleteSlotId === sid && (rowIdx < 0 || this.campfireArmedDeleteIndex === rowIdx);
        if (!sameArmed) {
          this.campfireArmedDeleteSlotId = sid;
          this.campfireArmedDeleteIndex = rowIdx;
          this.campfirePreviewSlotId = sid;
          this.campfirePreviewIndex = rowIdx;
          this.renderCampfireSelectorUI();
          return;
        }
        this.campfireArmedDeleteSlotId = null;
        this.campfireArmedDeleteIndex = -1;
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.deleteSingleHeroEverywhere === 'function') {
          void v41Bridge.deleteSingleHeroEverywhere(sid, rowIdx >= 0 ? rowIdx : undefined);
        }
        return;
      }
      if ((e.target as HTMLElement).closest('#btnCampfireRosterDeleteSelected')) {
        const slotsNow = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? (ChronicleRuntime.slots || []) : [];
        let selIdx = typeof this.campfirePreviewIndex === 'number' && this.campfirePreviewIndex >= 0 && this.campfirePreviewIndex < slotsNow.length
          ? this.campfirePreviewIndex
          : slotsNow.findIndex((x: any) => x && x.slotId === this.campfirePreviewSlotId);
        if (selIdx < 0 && slotsNow.length > 0) selIdx = 0;
        const selObj = selIdx >= 0 ? slotsNow[selIdx] : null;
        if (!selObj) return;
        const sameArmed = this.campfireArmedDeleteSlotId === selObj.slotId && this.campfireArmedDeleteIndex === selIdx;
        if (!sameArmed) {
          this.campfireArmedDeleteSlotId = selObj.slotId;
          this.campfireArmedDeleteIndex = selIdx;
          this.campfirePreviewSlotId = selObj.slotId;
          this.campfirePreviewIndex = selIdx;
          this.renderCampfireSelectorUI();
          return;
        }
        this.campfireArmedDeleteSlotId = null;
        this.campfireArmedDeleteIndex = -1;
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.deleteSingleHeroEverywhere === 'function') {
          void v41Bridge.deleteSingleHeroEverywhere(selObj.slotId, selIdx);
        }
        return;
      }
      const prevSlotBtn = (e.target as HTMLElement).closest('[data-camp-preview-slot]');
      if (prevSlotBtn) {
        // 单击仅更新预览，不切换实际角色槽 (F03)
        const rawIdx = Number(prevSlotBtn.getAttribute('data-camp-slot-idx'));
        this.campfireArmedDeleteSlotId = null;
        this.campfireArmedDeleteIndex = -1;
        this.campfirePreviewSlotId = prevSlotBtn.getAttribute('data-camp-preview-slot');
        this.campfirePreviewIndex = Number.isInteger(rawIdx) && rawIdx >= 0 ? rawIdx : -1;
        this.renderCampfireSelectorUI();
        return;
      }
      const enterBtn = (e.target as HTMLElement).closest('[data-camp-enter-slot]');
      if (enterBtn && typeof ChronicleRuntime !== 'undefined' && !this.campfireInFlightCreate) {
        const sid = enterBtn.getAttribute('data-camp-enter-slot');
        this.campfireInFlightCreate = true;
        void (async () => {
          try {
            ChronicleRuntime.loadSlotIntoLiveGame(sid, false);
            const v41Bridge = (globalThis as any).PerpetualDuskV41;
            if (v41Bridge && typeof v41Bridge.switchOrSyncActiveHostSlot === 'function') {
              await v41Bridge.switchOrSyncActiveHostSlot();
            }
            this.resetSlotBreakpointBaseline(ChronicleRuntime.getActiveSlot());
            this.closeCampfireHall();
            switchMainTab('battle');
          } finally {
            this.campfireInFlightCreate = false;
          }
        })();
        return;
      }
    });

    // 步骤 4 唯一正式创建提交点【点燃篝火】（单在途锁防重 F09，正式开局零沙盒资产 F07）
    document.getElementById('btnStartPureZeroLegacyLv1')?.addEventListener('click', async () => {
      if (this.campfireInFlightCreate) return;
      const rawName = document.querySelector<HTMLInputElement>('#inpCampfireHeroName')?.value || '';
      const nmVal = validateCampfireHeroNameV3(rawName);
      if (!nmVal.valid) {
        showToast(nmVal.reasonMessageZh, 'warn');
        return;
      }
      const realm = document.querySelector<HTMLInputElement>('input[name="campfireRealm"]:checked')?.value || 'softcore';
      if (realm === 'hardcore' && !document.querySelector<HTMLInputElement>('#chkCampfireExpertPermadeath')?.checked) {
        showToast('请先确认专家模式永久死亡规则。', 'warn');
        return;
      }
      const secId = (this.campfireSec && this.campfireSec !== this.campfirePri)
        ? this.campfireSec
        : (listMasteryPluginsV2().find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist');
      this.campfireInFlightCreate = true;
      try {
        const chosenRoute = this.campfireRoute || 'A';
        const created = ChronicleRuntime.createNewCharacterSlot(nmVal.normalizedName, realm, this.campfirePri, secId, 'pure_zero_legacy_lv1', chosenRoute);
        if (created) {
          this.campfirePreviewSlotId = created.slotId;
          this.campfireMode = 'return';
          const v41Bridge = (globalThis as any).PerpetualDuskV41;
          if (v41Bridge && typeof v41Bridge.syncV41FromHostHero === 'function') {
            await v41Bridge.syncV41FromHostHero(created.heroName || nmVal.normalizedName, realm, this.campfirePri, chosenRoute, created.slotId);
          }
          this.resetSlotBreakpointBaseline(created);
          if (typeof SoundFx !== 'undefined' && SoundFx.forgeAwakenChord) SoundFx.forgeAwakenChord();
          this.closeCampfireHall();
          switchMainTab('battle');
          pushLog(`新先驱「${created.heroName || nmVal.normalizedName}」点燃篝火踏入罗格营地（Lv.1 正式域开局）。`, 'q-unique font-bold');
        }
      } finally {
        this.campfireInFlightCreate = false;
      }
    });

    // 战场经验条与角色卡点击一键跳转 [C] 角色面板
    const jumpToBestUnspentCharPane = () => {
      const hero = ChronicleRuntime.getActiveSlot?.();
      const pools = hero ? this.getPointPools(hero) : null;
      switchMainTab('character');
      if (hero?.allocationReview) {
        switchCharFourSubTab('skills');
        openCharAllocPreview('respec', '');
        return;
      }
      if (pools && pools.unspentPrimary > 0) {
        switchCharFourSubTab('skills');
        document.querySelector<HTMLElement>('[data-char-tree-toggle="primary"]')?.click();
        return;
      }
      if (pools && Number(hero?.level || 1) >= 10 && pools.unspentSecondary > 0) {
        switchCharFourSubTab('skills');
        document.querySelector<HTMLElement>('[data-char-tree-toggle="secondary"]')?.click();
        return;
      }
      switchCharFourSubTab('overview');
    };
    document.getElementById('view-battle')?.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('[data-goto-charsheet]')) {
        jumpToBestUnspentCharPane();
      }
    });
    for (const badgeId of ['navUnspentPtsBadge', 'dockUnspentPtsBadge']) {
      document.getElementById(badgeId)?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        jumpToBestUnspentCharPane();
      });
    }

    // ==================== 13 · 角色栏统一四页、更多菜单、配点/洗点预览确认与主副同位切换 ====================
    const switchCharFourSubTab = (subKey: string) => {
      const norm = subKey === 'stats' ? 'overview' : subKey === 'gambit' ? 'tactics' : subKey;
      this._activeCharFourTab = norm;
      document.querySelectorAll('#view-character [data-char-pane]').forEach(p => {
        const match = p.getAttribute('data-char-pane') === norm;
        p.classList.toggle('hidden', !match);
      });
      document.querySelectorAll('#mobCharSubTabBar [data-char-subtab]').forEach(b => {
        const on = b.getAttribute('data-char-subtab') === norm;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.className = on
          ? 'min-h-[42px] ruin-btn-ember px-2 py-2 text-xs font-semibold'
          : 'min-h-[42px] ruin-btn px-2 py-2 text-xs font-semibold';
      });
      if (norm === 'tactics') renderGambitAndAtlasView();
    };

    const openCharAllocPreview = (planKind: 'combo' | 'str156' | 'dex136' | 'ene120' | 'respec', summaryZh: string) => {
      document.getElementById('charSmartAllocDropdown')?.classList.add('hidden');
      const box = document.getElementById('charAllocPreviewConfirmBanner');
      if (!box) return;
      const hero = ChronicleRuntime.getActiveSlot();
      let canExecutePlan = true;
      if (planKind === 'respec' && hero) {
        const p = this.getPointPools(hero);
        const bCur = this.ensureBuild(hero);
        const freeLeft = Number(bCur.respecTokens ?? 3);
        const absLeft = typeof Stage7Runtime !== 'undefined' ? Number(Stage7Runtime.absolutionTokens || 0) : 0;
        if (hero.allocationReview) {
          const old = hero.allocationReview;
          summaryZh = `旧档待确认免费重配：原投入 主专精 ${Number(old.spentPrimary)} / 副专精 ${Number(old.spentSecondary)} / 属性 ${Number(old.spentStat)} → 退回合法可分配 主 ${p.maxPrimaryPoints} / 副 ${p.maxSecondaryPoints} / 属性 ${p.freeAttributePoints}（免费，不消耗次数或徽章）。`;
        } else if (p.spentStat === 0 && p.spentSkill === 0) {
          canExecutePlan = false;
          summaryZh = '当前尚未投入任何属性点或专精点，无需重置（0 点下可直接切换路线）。';
        } else {
          const costZh = freeLeft > 0
            ? `消耗 1 次阿卡拉免费重置（当前剩余 ${freeLeft} 次）`
            : absLeft > 0
              ? `免费次数已用尽，将消耗 1 枚赦免徽章（当前持有 ${absLeft} 枚）`
              : '免费重置次数已用尽且暂无赦免徽章（请先在祭坛终局秘境合成赦免徽章）';
          if (freeLeft <= 0 && absLeft <= 0) canExecutePlan = false;
          summaryZh = `重置配点预览：将退回属性 ${p.spentStat} 点、主专精 ${p.spentPrimary} 点、副专精 ${p.spentSecondary} 点，并解除主/副专精路线锁（已解锁分支与觉醒将随点数退回重新待选）｜代价：${costZh}。`;
        }
      }
      this._pendingCharUiPlanKind = planKind;
      box.classList.remove('hidden');
      renderSafeHtml(box, `
        <div class="font-semibold text-[#E9D8B7]"></div>
        <div class="text-[11px] text-[#9C907E]">确认前不会修改角色属性、技能或消耗资源；点击取消将留在当前子页。</div>
        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" data-char-plan-cancel="1" class="min-h-[36px] px-3 py-1 bg-[#151310] border border-[#332C23] text-[#C8BBA5]">取消</button>
          <button type="button" data-char-plan-confirm="1" ${canExecutePlan ? '' : 'disabled'} class="min-h-[36px] px-3.5 py-1 ruin-btn-ember font-bold text-xs disabled:opacity-30 disabled:cursor-not-allowed">确认执行</button>
        </div>
      `);
      box.firstElementChild!.textContent = `待确认方案预览：${summaryZh}`;
    };

    document.getElementById('btnCharToggleMoreMenu')?.addEventListener('click', e => {
      const dd = document.getElementById('charHeaderMoreDropdown');
      if (!dd) return;
      const open = dd.classList.contains('hidden');
      dd.classList.toggle('hidden', !open);
      (e.currentTarget as HTMLElement).setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.getElementById('btnToggleSmartAllocMenu')?.addEventListener('click', () => {
      document.getElementById('charSmartAllocDropdown')?.classList.toggle('hidden');
    });
    document.getElementById('btnCharJumpCodexConversionGap')?.addEventListener('click', () => {
      this.codexTab = 'runewords';
      this.codexQuery = '转';
      switchMainTab('codex');
      this.renderCodexView(true);
    });

    document.getElementById('btnSmartAllocComboAll')?.addEventListener('click', () =>
      openCharAllocPreview('combo', '双职推荐配点（按当前主副路线分配剩余属性点与技能点）')
    );
    document.getElementById('btnSmartAlloc156Vit')?.addEventListener('click', () =>
      openCharAllocPreview('str156', '重装流配点（力量补至 156，其余剩余属性点投入体力；不消耗技能点；156只是预设目标，不附赠旧版觉醒奖励）')
    );
    document.getElementById('btnSmartAlloc136DexVit')?.addEventListener('click', () =>
      openCharAllocPreview('dex136', '敏捷流配点（敏捷补至 136，其余剩余属性点投入体力；不消耗技能点；136只是预设目标，不附赠旧版觉醒奖励）')
    );
    document.getElementById('btnSmartAlloc120EneVit')?.addEventListener('click', () =>
      openCharAllocPreview('ene120', '秘法流配点（精力补至 120，其余剩余属性点投入体力；不消耗技能点；120只是预设目标，不附赠旧版觉醒奖励）')
    );
    document.getElementById('btnAkaraRespec')?.addEventListener('click', () =>
      openCharAllocPreview('respec', '阿卡拉洗点（退回全部已投入属性与主副技能点，并解除双路线锁；优先消耗免费次数）')
    );

    document.getElementById('btnDeleteActiveHero')?.addEventListener('click', () => {
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        const cur = ChronicleRuntime.getActiveSlot();
        if (cur) ChronicleRuntime.handleSafeDeleteSlotClick(cur.slotId, () => this.renderCharacterSheetView());
      }
    });

    document.getElementById('view-character')?.addEventListener('click', e => {
      const target = e.target as HTMLElement;
      const navTabBtn = target.closest('[data-char-subtab]');
      if (navTabBtn) {
        switchCharFourSubTab(navTabBtn.getAttribute('data-char-subtab') || 'overview');
        return;
      }
      const navJumpBtn = target.closest('[data-char-nav-jump]');
      if (navJumpBtn) {
        switchCharFourSubTab(navJumpBtn.getAttribute('data-char-nav-jump') || 'overview');
        return;
      }
      if (target.closest('[data-v44-toggle-route-drawer]')) {
        const drawer = document.getElementById('v44MasteryRouteManageDrawer');
        const nextOpen = drawer ? drawer.classList.contains('hidden') : true;
        this._v44RouteDrawerManualOpen = nextOpen;
        drawer?.classList.toggle('hidden', !nextOpen);
        return;
      }
      if (target.closest('[data-v44-quick-town-respec]')) {
        openCharAllocPreview('respec', '');
        return;
      }
      const openDiffBtn = target.closest('[data-v44-open-sec-diff]');
      if (openDiffBtn) {
        const mode = openDiffBtn.getAttribute('data-v44-open-sec-diff') as SecDiffModalModeV44;
        openOrRefreshSecSwitchDiffModalV44(ChronicleRuntime.getActiveSlot(), mode);
        return;
      }
      const candBtn = target.closest('[data-v44-diff-candidate]');
      if (candBtn) {
        const stModal = readPendingSecSwitchSelectionV44();
        if (stModal.mode) {
          openOrRefreshSecSwitchDiffModalV44(ChronicleRuntime.getActiveSlot(), stModal.mode, candBtn.getAttribute('data-v44-diff-candidate') || undefined);
        }
        return;
      }
      if (target.closest('[data-v44-close-sec-diff]')) {
        closeSecSwitchDiffModalV44();
        return;
      }
      if (target.closest('[data-v44-confirm-sec-diff]')) {
        const hero = ChronicleRuntime.getActiveSlot();
        const stModal = readPendingSecSwitchSelectionV44();
        if (hero && !hero.isFallenHardcore && !hero.allocationReview && stModal.mode && stModal.candidateId) {
          if (stModal.mode === 'inheritance') {
            this.switchSecondaryInheritance(stModal.candidateId);
          } else {
            const bCur = this.ensureBuild(hero);
            const next = { ...bCur };
            if (stModal.mode === 'resonance') next.secResId = stModal.candidateId;
            else if (stModal.mode === 'transmute1') {
              next.secChannelId = stModal.candidateId;
              if (next.secChannel2 === stModal.candidateId) {
                delete next.secChannel2;
                next.secSplit = 0;
              }
            } else if (stModal.mode === 'transmute2') {
              next.secChannel2 = stModal.candidateId;
              if (typeof next.secSplit !== 'number') next.secSplit = 0;
            }
            const { errors } = inspectHostAllocationV4({ ...hero, charBuild: next });
            if (errors.length) {
              showToast(errors.join('；'), 'warn');
              return;
            }
            hero.charBuild = next;
            ChronicleRuntime.syncLedgerScopesAndSave();
          }
          closeSecSwitchDiffModalV44();
          void syncV41HeroProgressionFromHostSlotV4(hero).then(() => renderAll());
        } else {
          closeSecSwitchDiffModalV44();
        }
        return;
      }
      const fillAttrBtn = target.closest('[data-v44-fill-attr]');
      if (fillAttrBtn) {
        const attrKey = fillAttrBtn.getAttribute('data-v44-fill-attr') || 'str';
        const needPts = Math.max(1, Number(fillAttrBtn.getAttribute('data-v44-fill-need')) || 1);
        this.allocateAttr(attrKey, needPts);
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const diagActBtn = target.closest('[data-v44-diag-act]');
      if (diagActBtn) {
        const act = diagActBtn.getAttribute('data-v44-diag-act') || '';
        const el = (diagActBtn.getAttribute('data-v44-diag-el') || 'fire') as any;
        if (act === 'res_prep') {
          openV41InventoryDefeatPrepV44(el);
        } else if (act === 'res_gem') {
          openAltarDefeatGemPrepV44(el);
        } else if (act === 'inv_wearable') {
          openV41InventoryFilteredToV44({ rightPane: 'bag', decisionFilter: 'wearable', clearFilters: true });
        } else if (act === 'inv_hunt_speed') {
          openV41InventoryFilteredToV44({ rightPane: 'bag', huntStatFocus: 'speed', clearFilters: true });
        } else if (act === 'inv_hunt_mana') {
          openV41InventoryFilteredToV44({ rightPane: 'bag', huntStatFocus: 'resource', clearFilters: true });
        } else if (act === 'altar_upgrade') {
          Game.workshopTab = 'cube_socket';
          const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
          if (craftSel) craftSel.value = 'W08';
          switchMainTab('workshop');
        } else if (act === 'skills_primary') {
          switchCharFourSubTab('skills');
          document.querySelector<HTMLElement>('[data-char-tree-toggle="primary"]')?.click();
        } else if (act === 'skills_secondary') {
          switchCharFourSubTab('skills');
          document.querySelector<HTMLElement>('[data-char-tree-toggle="secondary"]')?.click();
        }
        return;
      }
      const treeTog = target.closest('[data-char-tree-toggle]');
      if (treeTog) {
        const which = treeTog.getAttribute('data-char-tree-toggle') || 'primary';
        document.getElementById('charPrimaryTreeContainer')?.classList.toggle('hidden', which !== 'primary');
        document.getElementById('charSecondaryTreeContainer')?.classList.toggle('hidden', which !== 'secondary');
        document.querySelectorAll('#charMasteryTreeSwitchBar [data-char-tree-toggle]').forEach(b => {
          const on = b.getAttribute('data-char-tree-toggle') === which;
          b.className = on
            ? 'min-h-[40px] px-3.5 py-1.5 ruin-btn-ember text-xs font-semibold'
            : 'min-h-[40px] px-3.5 py-1.5 ruin-btn text-xs font-semibold';
        });
        return;
      }
      if (target.closest('[data-char-plan-cancel]')) {
        this._pendingCharUiPlanKind = null;
        document.getElementById('charAllocPreviewConfirmBanner')?.classList.add('hidden');
        return;
      }
      if (target.closest('[data-char-plan-confirm]')) {
        const kind = this._pendingCharUiPlanKind;
        this._pendingCharUiPlanKind = null;
        document.getElementById('charAllocPreviewConfirmBanner')?.classList.add('hidden');
        if (kind === 'combo') this.smartAllocateCurrentCombo({ applyStats: true, applySkills: true });
        else if (kind === 'str156' || kind === 'dex136' || kind === 'ene120') {
          this.smartAllocateArchetype(kind);
          this.evaluateAndCelebrateBreakpoints(false);
        } else if (kind === 'respec') {
          this.executeAkaraRespec();
          this.resetSlotBreakpointBaseline(ChronicleRuntime.getActiveSlot());
        }
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const docBtn = target.closest('[data-switch-doctrine]');
      if (docBtn) {
        this.switchDoctrine(docBtn.getAttribute('data-switch-doctrine'));
        this.resetSlotBreakpointBaseline(ChronicleRuntime.getActiveSlot());
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const secDocBtn = target.closest('[data-switch-sec-doctrine]');
      if (secDocBtn) {
        this.switchSecDoctrine(secDocBtn.getAttribute('data-switch-sec-doctrine'));
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const brBtn = target.closest('[data-switch-branch]');
      if (brBtn) {
        this.switchBranchChoice(brBtn.getAttribute('data-switch-branch') || 'none');
        renderAll();
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const secModeBtn = target.closest('[data-switch-sec-mode]');
      if (secModeBtn) {
        this.switchSecondaryMode(secModeBtn.getAttribute('data-switch-sec-mode') || 'dual_class');
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const secClsBtn = target.closest('[data-switch-sec-class]');
      if (secClsBtn) {
        this.switchSecondaryClassInGame(secClsBtn.getAttribute('data-switch-sec-class') || '');
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const choice = target.closest('[data-sec-choice]');
      if (choice) {
        const hero = ChronicleRuntime.getActiveSlot();
        if (!hero || hero.isFallenHardcore || hero.allocationReview) return;
        const b = this.ensureBuild(hero);
        const next = {...b};
        const kind = choice.getAttribute('data-sec-choice');
        if (kind === 'plus' || kind === 'minus') {
          next.secSplit = Math.max(0, Math.min(b.secSkills[1] || 0, (b.secSplit ?? 0) + (kind === 'plus' ? 1 : -1)));
        } else if (kind === 'singleWolf' || kind === 'sacrifice') {
          next[kind] = !b[kind];
        } else if (['secResId','secChannelId','secChannel2'].includes(kind)) {
          next[kind] = choice.getAttribute('data-choice-id');
          if (kind === 'secChannel2') next.secSplit ||= 1;
        } else return;
        const {errors} = inspectHostAllocationV4({...hero,charBuild:next});
        if (errors.length) return showToast(errors.join('；'),'warn');
        hero.charBuild = next;
        ChronicleRuntime.syncLedgerScopesAndSave();
        void syncV41HeroProgressionFromHostSlotV4(hero).then(() => renderAll());
        return;
      }
      const secInhBtn = target.closest('[data-switch-sec-inh]');
      if (secInhBtn) {
        this.switchSecondaryInheritance(secInhBtn.getAttribute('data-switch-sec-inh') || '');
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const attrBtn = target.closest('[data-alloc-attr]');
      if (attrBtn) {
        this.allocateAttr(attrBtn.getAttribute('data-alloc-attr'), Number(attrBtn.getAttribute('data-alloc-amt')) || 1);
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const v2SkBtn = target.closest('[data-alloc-v2-skill]');
      if (v2SkBtn) {
        this.allocateSkillV2ById(
          v2SkBtn.getAttribute('data-alloc-v2-skill') || '',
          v2SkBtn.getAttribute('data-alloc-v2-route') || 'A',
          Number(v2SkBtn.getAttribute('data-alloc-amt')) || 1
        );
        renderAll();
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const skBtn = target.closest('[data-alloc-skill]');
      if (skBtn) {
        this.allocateSkill(
          skBtn.getAttribute('data-alloc-skill'),
          Number(skBtn.getAttribute('data-skill-idx')) || 0,
          Number(skBtn.getAttribute('data-alloc-amt')) || 1
        );
        renderAll();
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
      }
    });
    // 内嵌赫拉迪姆攻略圣典事件委托
    const codexSearchInp = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch');
    if (codexSearchInp) {
      let codexComposing = false;
      codexSearchInp.addEventListener('compositionstart', () => {
        codexComposing = true;
      });
      codexSearchInp.addEventListener('compositionend', e => {
        codexComposing = false;
        this.codexQuery = (e.target as HTMLInputElement).value || '';
        this.renderCodexView(true);
      });
      codexSearchInp.addEventListener('input', e => {
        if (codexComposing) return;
        this.codexQuery = (e.target as HTMLInputElement).value || '';
        this.renderCodexView(true);
      });
    }
    (document.body || document).addEventListener('click', e => {
      const gotoBtn = (e.target as HTMLElement | null)?.closest?.('[data-goto-codex-tab]');
      if (gotoBtn) {
        const target = gotoBtn.getAttribute('data-goto-codex-tab') || 'masteries';
        pushCodexContextSnapshotV44(undefined, gotoBtn as HTMLElement);
        this.codexTab = target;
        this.codexQuery = '';
        const _codexSearchEl = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch');
        if (_codexSearchEl) _codexSearchEl.value = '';
        switchMainTab('codex');
        this.syncCodexTabButtonsUI();
        this.renderCodexView(true);
        syncCodexReturnButtonDomV44();
      }
    });
    document.getElementById('view-codex').addEventListener('click', e => {
      const tabBtn = (e.target as HTMLElement).closest('[data-codex-tab]');
      if (tabBtn) {
        this.codexTab = tabBtn.getAttribute('data-codex-tab') || 'walkthrough';
        this.codexQuery = '';
        const _codexSearchEl = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch'); if (_codexSearchEl) _codexSearchEl.value = '';
        this.syncCodexTabButtonsUI();
        this.renderCodexView(true);
        return;
      }
      const jumpBtn = (e.target as HTMLElement).closest('[data-codex-jump]');
      if (jumpBtn) {
        const target = jumpBtn.getAttribute('data-codex-jump') || 'walkthrough';
        this.codexTab = target;
        this.codexQuery = '';
        const _codexSearchEl = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch'); if (_codexSearchEl) _codexSearchEl.value = '';
        this.syncCodexTabButtonsUI();
        this.renderCodexView(true);
        return;
      }
      const propSecBtn = (e.target as HTMLElement).closest('[data-codex-prop-sec]');
      if (propSecBtn) {
        this.codexPropSection = propSecBtn.getAttribute('data-codex-prop-sec') || 'all';
        this.renderCodexView(true);
        return;
      }
      const rwFltBtn = (e.target as HTMLElement).closest('[data-codex-rw-filter]');
      if (rwFltBtn) {
        this.codexRwFilter = rwFltBtn.getAttribute('data-codex-rw-filter') || 'all';
        this.renderCodexView(true);
        return;
      }
      if ((e.target as HTMLElement).closest('#btnClearCodexSearch')) {
        this.codexQuery = '';
        const _codexSearchEl = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch'); if (_codexSearchEl) _codexSearchEl.value = '';
        this.renderCodexView(true);
        return;
      }
      const cPri = (e.target as HTMLElement).closest('[data-codex-pri]');
      if (cPri) {
        this.codexSelectedPri = cPri.getAttribute('data-codex-pri');
        this.renderCodexView(true);
        return;
      }
      const cDoc = (e.target as HTMLElement).closest('[data-codex-doc]');
      if (cDoc) {
        this.codexSelectedDoc = cDoc.getAttribute('data-codex-doc');
        this.renderCodexView(true);
        return;
      }
      const cSec = (e.target as HTMLElement).closest('[data-codex-sec]');
      if (cSec) {
        this.codexSelectedSec = cSec.getAttribute('data-codex-sec');
        this.renderCodexView(true);
        return;
      }
      const cSecDoc = (e.target as HTMLElement).closest('[data-codex-secdoc]');
      if (cSecDoc) {
        this.codexSelectedSecDoc = cSecDoc.getAttribute('data-codex-secdoc');
        this.renderCodexView(true);
        return;
      }
      const cPair = (e.target as HTMLElement).closest('[data-codex-pair]');
      if (cPair) {
        const [pKey, sKey] = (cPair.getAttribute('data-codex-pair') || '').split('+');
        if (pKey && sKey && pKey !== sKey) {
          this.codexSelectedPri = pKey;
          this.codexSelectedSec = sKey;
          this.renderCodexView(true);
        }
        return;
      }
      const applyPlanBtn = (e.target as HTMLElement).closest('[data-codex-apply-plan]');
      if (applyPlanBtn) {
        const mode = applyPlanBtn.getAttribute('data-codex-apply-plan') || 'all';
        const tDoc = applyPlanBtn.getAttribute('data-plan-doc') || '';
        const tSecDoc = applyPlanBtn.getAttribute('data-plan-secdoc') || '';
        this.smartAllocateCurrentCombo({
          applyStats: true,
          applySkills: mode === 'all',
          targetDoc: tDoc,
          targetSecDoc: tSecDoc
        });
        this.renderCodexView(true);
        return;
      }
      if ((e.target as HTMLElement).closest('[data-codex-sync-my-hero]')) {
        const curSl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
        if (curSl) {
          this.codexSelectedPri = curSl.primaryMastery;
          this.codexSelectedSec = curSl.secondaryMastery;
          this.codexSelectedDoc = curSl.charBuild?.doctrine || 'A';
          this.codexSelectedSecDoc = curSl.charBuild?.secDoctrine || 'A';
          this.renderCodexView(true);
        }
        return;
      }
      if ((e.target as HTMLElement).closest('[data-codex-goto-char]')) {
        switchMainTab('character');
        return;
      }
      const autofillBtn = (e.target as HTMLElement).closest('[data-codex-autofill-item]');
      if (autofillBtn) {
        Game.selectedItemUid = autofillBtn.getAttribute('data-codex-autofill-item');
        InventoryWorkspace.syncPaneToSelectedItemIfExternal();
        switchMainTab('inventory');
        showToast('已为你定位至该有孔底材！在左侧检视框点击「★ 一键镶嵌」即可直接成装', 'gold');
      }
    });

    const v3Box = document.getElementById('charV3PresetsAndShareBox');
    if (v3Box) {
      v3Box.addEventListener('click', async e => {
        const sess = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.v3Session : null;
        const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
        if (!sess || !sl || sl.isStandbyPreview) return;
        const domain = sl.realm === 'hardcore' ? 'expert' : 'normal';
        sess.selectActiveSlot(domain, sl.slotId);
        const msgEl = document.getElementById('charPd31ValidationMsg');
        const showMsg = (txt: string, ok: boolean) => {
          if (!msgEl) return;
          msgEl.textContent = txt;
          msgEl.className = `text-[11px] ${ok ? 'text-emerald-300' : 'text-red-300'}`;
        };

        const saveBtn = (e.target as HTMLElement).closest('[data-v3-preset-save]');
        if (saveBtn) {
          const presetId = saveBtn.getAttribute('data-v3-preset-save') || 'preset_1';
          const idxNum = Number(presetId.replace('preset_', '')) || 1;
          await ChronicleRuntime.flushToIdb(true);
          const res = await sess.commitIntent({
            domain,
            slot: sl.slotId,
            kind: 'save_loadout',
            args: { loadoutId: presetId, name: `${sl.heroName}方案${idxNum}` },
          });
          if (res.ok) {
            showToast(`已保存当前配点与穿戴引用至【方案槽 ${idxNum}】！`, 'gold');
            this.renderV3CharacterPresetsAndSharePanel(sl);
          } else {
            showToast(res.reason || '方案保存失败', 'warn');
          }
          return;
        }

        const applyBtn = (e.target as HTMLElement).closest('[data-v3-preset-apply]');
        if (applyBtn) {
          const presetId = applyBtn.getAttribute('data-v3-preset-apply') || 'preset_1';
          const res = await sess.commitIntent({
            domain,
            slot: sl.slotId,
            kind: 'apply_loadout',
            args: { loadoutId: presetId },
          });
          if (res.ok) {
            ChronicleRuntime.applyV3SessionPatchToChronicle();
            ChronicleRuntime.loadSlotIntoLiveGame(sl.slotId, true);
            await ChronicleRuntime.flushToIdb(true);
            showToast('已按方案槽规则完成切换！', 'gold');
            this.renderCharacterSheetView();
          } else {
            showToast(res.reason || '方案切换条件未满足', 'warn');
          }
          return;
        }

        if ((e.target as HTMLElement).closest('[data-v3-goto-codex-gap]')) {
          pushCodexContextSnapshotV44('角色专精面板');
          this.codexTab = 'proprietary_systems';
          this.codexSelectedPri = sl.primaryMastery;
          this.codexSelectedSec = sl.secondaryMastery;
          switchMainTab('codex');
          syncCodexReturnButtonDomV44();
          this.syncCodexTabButtonsUI();
          this.renderCodexView(true);
          return;
        }

        if ((e.target as HTMLElement).closest('#btnCharExportPd31')) {
          await ChronicleRuntime.flushToIdb(true);
          const enc = sess.encodeShareCodePD31(sl.slotId);
          if (!enc) return;
          const inp = document.getElementById('inpCharPd31ShareCode') as HTMLInputElement | null;
          if (inp) inp.value = enc.shareCode;
          const copied = await copyTextSafe(enc.shareCode);
          showMsg(`✓ 已导出流派目标分享码（纯配点参考，不会凭空生成装备）。${copied ? '已复制。' : '请手动复制。'}`, true);
          showToast(copied ? '已复制流派目标分享码！' : '请从文本框手动复制分享码。', copied ? 'gold' : 'info');
          return;
        }

        if ((e.target as HTMLElement).closest('#btnCharImportPd31')) {
          const inp = document.getElementById('inpCharPd31ShareCode') as HTMLInputElement | null;
          const raw = inp ? inp.value : '';
          const dec = sess.decodeShareCodePD31(raw, sl.slotId);
          if (!dec.ok) {
            showMsg(`✕ ${dec.reasonZh}（原始输入已保留）`, false);
            showToast(dec.reasonZh, 'warn');
            return;
          }
          const commitGoal = await sess.commitIntent({
            domain,
            slot: sl.slotId,
            kind: 'set_build_goal',
            args: { goal: dec.draftGoalToCreateOnConfirm },
          });
          if (commitGoal.ok) {
            const missCnt = dec.missingDefIdsInLocalInventory.length;
            showMsg(
              `✓ 已导入为构筑目标草稿（需求 Lv.${dec.payload.reqLevel} · 本地缺件 ${missCnt} 项 · 零造物写入）。`,
              true
            );
            showToast('已将分享码导入为当前角色流派目标参考！', 'gold');
            this.renderV3CharacterPresetsAndSharePanel(sl);
          } else {
            showMsg(`✕ ${commitGoal.reason}`, false);
          }
        }
      });
    }
  }
}) satisfies CodexPresentationHost & typeof codexPresentation;

export const SanctuaryBuildAndCodex: typeof controller & {
  campfirePreviewIndex?: number;
  campfireArmedDeleteSlotId?: string | null;
  campfireArmedDeleteIndex?: number;
} = controller;
