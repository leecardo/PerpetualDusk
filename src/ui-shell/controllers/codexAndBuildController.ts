import { CAMPFIRE_8_PIONEER_PROFILES_V3, validateCampfireHeroNameV3, buildCampfireOrderedPairPreviewV3 } from '../../core-sim/v4/hostSession/campfireProfilesV4';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { renderV41MainCodexChapter } from './v41MainCodexController';
/**
 * Campfire Lobby, 65/35 Character Skill Sheet & Official Horadric Codex UI Controller (`codexAndBuildController.ts`)
 * Extends pure headless `BuildSynergyCore` (`src/core-sim/formulas/buildSynergyEngine.ts`).
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, AFFIX_POOL, MERC_ARCHETYPES, MASTERY_DEFS, MASTERY_SKILL_KITS,
  MASTERY_DOCTRINES, SECONDARY_DOCTRINES, DUAL_CLASS_TITLES, KEYSTONE_MAP,
  WAYPOINT_HUNT_ZONES, DIFFICULTY_TIERS, formatStatLine, formatStatRangeLine, getDualClassTitle,
  getKeystoneInfo, getSecondaryDoctrineSpec, matchesRunewordBase, getMasteryRouteWeaponRule,
  calcRunewordEquipLevelInfo, isOriginalRuneword, formatRunewordAllowedBasesLabel
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  BuildSynergyCore, calcSecondaryCrossSkillProfile, formatSecondaryPassiveLiveLine,
  buildDynamicDualMasteryGuide, buildDualMasteryAllocationPlan, calcSorcCastFrames, calcSorcFhrFrames, calcMercJabFrames,
  probeNextBp, getHeroAggregatedStats, getMercAggregatedStats, getActiveMercSpec,
  getActiveMasteryKit, getActiveDoctrineCode, getActiveDamageProfile,
  calcMasteryActionFrames, getMobilityProfile, getEffectiveHeroSkillBonus,
  isRealBlockShieldEquipped, getGrailBonuses, Stage6Runtime, Stage7Runtime, ChronicleRuntime, syncV41HeroProgressionFromHostSlotV4,
  ensureSlotQuestRewards, getAllOwnedItems, getPrimaryUtilitySkillRanks, getUsedSocketCount,
  computeHeroBreakpointLadder, getHeroXpProgressSnapshot, calcBowSpeedScore, calcMartialSpeedScore,
  getItemEquipRequirements, resolveRunewordEquipStatus,
  auditSecondaryDoctrineBudgetV2, getMasteryPluginV2, getPrimaryDoctrineV2, getSecondaryDoctrineV2,
  getActiveSlotBranchProfileV4, getClassExpertiseViewV4, getMasteryDualBranchSpecsV4, resolveEffectiveBranchChoiceV4,
  KEYSTONE_MATRIX_16_V2, listMasteryPluginsV2, listRegisteredOskillsV2, resolveKeystoneForTagsV2, syncSlotCharBuildV2
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll, renderGambitAndAtlasView
} from './hudAndViewsController';
import { switchMainTabUi as switchMainTab, closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';

export const SanctuaryBuildAndCodex: any = Object.assign(BuildSynergyCore, {
  _bpSnapshotsBySlot: {} as Record<string, any>,
  _recentAscensionsBySlot: {} as Record<string, { list: Array<{ key: string; title: string; detail: string; ts: number }>; lastBanner: string }>,

  resetSlotBreakpointBaseline(slotArg = null) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    const sl = slotArg || (hasCr ? ChronicleRuntime.getActiveSlot() : null);
    if (!sl) return;
    const bp = computeHeroBreakpointLadder(null, sl);
    this._bpSnapshotsBySlot[sl.slotId] = bp;
  },

  evaluateAndCelebrateBreakpoints(forceSilentBaseline = false) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return [];
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return [];
    const cur = computeHeroBreakpointLadder(null, sl);
    const prev = this._bpSnapshotsBySlot[sl.slotId];
    this._bpSnapshotsBySlot[sl.slotId] = cur;
    if (!prev || forceSilentBaseline) return [];

    const upgrades: Array<{ key: string; title: string; detail: string }> = [];
    if (cur.actionFrames < prev.actionFrames) {
      upgrades.push({
        key: 'action_bp',
        title: `${cur.primaryAxisLabel}晋升 ${cur.actionFrames} 帧!`,
        detail: `主攻帧率由 ${prev.actionFrames}F → ${cur.actionFrames}F (${cur.attacksPerSec}次/秒)`
      });
    }
    if (cur.fhrFrames < prev.fhrFrames) {
      upgrades.push({
        key: 'fhr_bp',
        title: `打击恢复晋升 ${cur.fhrFrames} 帧档!`,
        detail: `受击硬直由 ${prev.fhrFrames}F → ${cur.fhrFrames}F (当前 ${cur.curFhr}% FHR)`
      });
    }
    const isNormalDiffNow = (sl.difficulty || 'normal') === 'normal';
    if (!isNormalDiffNow && cur.allResCapped && !prev.allResCapped) {
      upgrades.push({
        key: 'res_cap',
        title: '四系元素抗性全满达标!',
        detail: `电${cur.res.light.val}% / 火${cur.res.fire.val}% / 冰${cur.res.cold.val}% / 毒${cur.res.pois.val}% 全线封顶`
      });
    }
    if (cur.drMaxed && !prev.drMaxed) {
      upgrades.push({
        key: 'dr_cap',
        title: '物理伤害减免达成 50% 铁壁上限!',
        detail: '正面硬抗深渊重击能力质变'
      });
    }
    if (cur.defAvoidMaxed && !prev.defAvoidMaxed) {
      upgrades.push({
        key: 'avoid_cap',
        title: `${cur.defAvoidLabel}达成 ${cur.defAvoidCap}% 满档极境!`,
        detail: `${cur.defAvoidLabel}已叠满上限 ${cur.defAvoidCap}%`
      });
    }
    if (cur.str156 && !prev.str156) {
      upgrades.push({ key: 'str_156', title: '156 力量【重装君主统御】觉醒!', detail: '解锁 +4%物免 / +8%全抗 / +5%压碎打击' });
    }
    if (cur.dex136 && !prev.dex136) {
      upgrades.push({ key: 'dex_136', title: '136 敏捷【幻化剑圣极意】觉醒!', detail: '解锁 +10%攻速 / +6%压碎 / 1.62×暴伤' });
    }
    if (cur.ene120 && !prev.ene120) {
      upgrades.push({ key: 'ene_120', title: '120 精力【赫拉迪姆冥思护盾】觉醒!', detail: '解锁 +6%FCR 与 22%~32% 法力抵伤结界' });
    }
    if (cur.mfTierIdx > prev.mfTierIdx) {
      const hitMf = [100, 200, 300, 400][cur.mfTierIdx - 1] || cur.curMf;
      upgrades.push({ key: 'mf_bp', title: `MF 寻宝突破 ${hitMf}% 黄金圣杯阶!`, detail: `当前 ${cur.curMf}% MF (有效暗金寻宝 +${cur.effUniqMf}%)` });
    }
    if (cur.secManifested && !prev.secManifested) {
      upgrades.push({ key: 'sec_18', title: '副专精 18 点【二阶战场显化】大成!', detail: '跨界副修协战实体已常驻降临战场' });
    } else if (cur.secAwakened && !prev.secAwakened) {
      upgrades.push({ key: 'sec_6', title: '副专精 6 点【双职交汇基石】觉醒!', detail: '65/35 双专精联动乘区正式激活' });
    }

    if (upgrades.length > 0) {
      const nowTs = Date.now();
      const rec = this._recentAscensionsBySlot[sl.slotId] || { list: [], lastBanner: '' };
      for (const u of upgrades) {
        rec.list = [{ ...u, ts: nowTs }, ...rec.list.filter(x => x.key !== u.key)].slice(0, 6);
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
        slotsRow.innerHTML = `<div class="col-span-full text-[11px] text-[#8F8270]">创建或选择正式先驱后可使用 V3 方案槽与 PD3.1 目标分享码。</div>`;
      }
      if (diagRow) diagRow.innerHTML = '';
      return;
    }

    const domain = sl.realm === 'hardcore' ? 'expert' : 'normal';
    const snap = sess.getDomainSnapshot(domain);
    const v3Slot = snap.slots[sl.slotId];
    if (!v3Slot) {
      if (slotsRow) {
        slotsRow.innerHTML = `<div class="col-span-full text-[11px] text-[#8F8270]">当前角色为隔离测试档案，不写入正式 V3 先驱方案槽。</div>`;
      }
      if (diagRow) diagRow.innerHTML = '';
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
          const title = saved ? saved.name : `空槽 ${i + 1}`;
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
      slotsRow.innerHTML = cells.join('');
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
      diagRow.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="text-[#D9C7A7] font-semibold">📈 V3 边际收益 Top3：<span class="text-amber-200 mono-num">${top3 || '待采样'}</span></span>
          <button type="button" data-v3-goto-codex-gap="1" class="ruin-btn px-2 py-0.5 text-[10px] text-[#E3C678]">📖 定位圣典缺口 ›</button>
        </div>
        <div class="text-[10px] text-[#A89B87]">🎯 ${goalTitle} · 诊断：${firstGap}</div>
      `;
    }
  },

  renderCharacterSheetView() {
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
    const kit = MASTERY_SKILL_KITS[sl.primaryMastery] || MASTERY_SKILL_KITS.storm_sorcery;
    const isPure = (sl.seasonId || 'standard').startsWith('pioneer');

    const hdrLvlEl = document.getElementById('charHeaderLevelBadge');
    if (hdrLvlEl) hdrLvlEl.textContent = `Lv.${sl.level}`;
    const hdrDualEl = document.getElementById('charHeaderDualClassLine');
    if (hdrDualEl) hdrDualEl.textContent = `${getDualClassTitle(sl.primaryMastery, sl.secondaryMastery)} · ${priDef.name} / ${secDef.name}`;
    const titleEl = document.getElementById('charSheetTitle');
    if (titleEl) titleEl.textContent = hdrLvlEl ? String(sl.heroName || '先驱') : `Lv.${sl.level} ${sl.heroName} · 【${getDualClassTitle(sl.primaryMastery, sl.secondaryMastery)}】（${priDef.name} ${priDef.genderSign}${priDef.gender} / 辅修${secDef.name}）`;
    const sTag = document.getElementById('charSheetSeasonTag');
    const qr = ensureSlotQuestRewards(sl);
    const qSummary = `章节赐福: 技能书+${qr.bonusSkillPts}/3 · 黄金鸟生命+${qr.bonusBaseLife}/60 · 安雅全抗+${qr.anyaAllRes}%/30% · 拉苏克免材券×${qr.larzukVouchers}`;
    sTag.textContent = `${isPure ? '🔥 纯净开荒域' : '标准沙盒域'} (${sl.realm === 'hardcore' ? '专家HC' : '软核SC'}) · ${qSummary}`;
    document.getElementById('charUnspentSummaryBadge').textContent = `未分配: ${pools.unspentStat} 属性 / ${pools.unspentSkill} 技能`;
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
      comboSmartBtn.setAttribute('title', `【${livePlan.archetypeTitle}】一键配点（${livePlan.shortSummary} · 技能按6点觉醒→双主攻20→18点显化/24满池→双机制20顺序分配）`);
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
      xpCardEl.innerHTML = `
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
      `;
    }

    const bannerEl = document.getElementById('charBreakpointAscensionBanner');
    if (bannerEl) {
      bannerEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded border text-[11px] font-bold ${bp.powerRank.cls}">${bp.powerRank.title}</span>
            <span class="text-[#d9c7a7] font-semibold">主攻 <strong class="text-amber-300">${bp.actionFrames}帧</strong> (${bp.attacksPerSec}/s) · 硬直 <strong class="text-sky-300">${bp.fhrFrames}帧</strong></span>
          </div>
          <span class="text-[11px] ${(sl.difficulty || 'normal') === 'normal' ? 'text-stone-400' : (bp.allResCapped ? 'text-emerald-300 font-bold' : 'text-amber-300/90')}">${(sl.difficulty || 'normal') === 'normal' ? '普通难度 (0%抗性惩罚)' : (bp.allResCapped ? '★ 四抗已满上限' : '⚠ 四抗未满75%')}</span>
        </div>
        ${recAsc.lastBanner ? `<div class="mt-1.5 pt-1.5 border-t border-amber-500/30 text-[11px] text-amber-200 font-bold flex items-center justify-between gap-2"><span>⚡ 最新档位突破：${recAsc.lastBanner}</span><span class="text-[10px] text-emerald-300 shrink-0">✓ 晋升生效中</span></div>` : `<div class="mt-1 text-[10px] text-[#9b8d77]">提示：换装、镶嵌符文/宝珠、放置护身符或加点跨越任意帧率/满抗/属性阈值时，将触发金翠晋升圣环特效！</div>`}
      `;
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
        metaEl.innerHTML = `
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
        `;
      }
      const chipsEl = document.getElementById('charHero8BitFxChips');
      if (chipsEl && pdProf) {
        if (pdProf.activeRelicFx && pdProf.activeRelicFx.length > 0) {
          chipsEl.innerHTML = pdProf.activeRelicFx.map((fx: any) => {
            const isHl = StageBridge.highlightedRelicFxId === fx.id;
            return `<button type="button" data-relic-fx-id="${fx.id}" class="px-2 py-0.5 rounded border text-[11px] font-semibold transition ${fx.badgeCls} ${isHl ? 'ring-2 ring-amber-300 scale-[1.02]' : 'hover:brightness-110'}" title="${fx.desc}">${fx.name}</button>`;
          }).join('');
        } else {
          chipsEl.innerHTML = `<span class="text-[11px] text-[#9f917d] bg-[#14110e] border border-[#2d251d] rounded px-2 py-1">尚未激活核心神装光效 · 穿戴◆T1转伤专武 / ★T0圣物 / 凑齐2+3华戒双满套即可点亮专属像素光翼与法阵！</span>`;
        }
      }
    }

    const strTot = st.total_strength || (25 + b.str);
    const dexTot = st.total_dexterity || (25 + b.dex);
    const vitTot = st.total_vitality || (30 + b.vit);
    const eneTot = st.total_energy || (25 + b.ene);
    const attrRows = [
      { key: 'str', ascKey: 'str_156', icon: '⚔', accent: 'text-amber-300', barCls: 'bg-amber-500', name: '力量 STR', base: 25, add: b.str, total: strTot, goal: 156, unlocked: st.monarch_156_unlocked, milestone: '156力·君主重装统御 (+4%物免/+8%全抗/+5%CB)', sub: `+${(Math.max(0, strTot - 25) * 0.9).toFixed(0)}% 近战ED · +${Math.round(Math.max(0, strTot - 25) * 2.5)} 护甲` },
      { key: 'dex', ascKey: 'dex_136', icon: '🗡', accent: 'text-cyan-300', barCls: 'bg-cyan-400', name: '敏捷 DEX', base: 25, add: b.dex, total: dexTot, goal: 136, unlocked: st.dex_136_unlocked, milestone: '136敏·幻化剑圣极意 (+10%IAS/+6%CB/1.62×暴伤)', sub: `${bp.defAvoidLabel} ${bp.defAvoidVal}%/${bp.defAvoidCap}% (随等级动态折算) · +${Math.min(28, Math.floor(Math.max(0, dexTot - 25) * 0.11))}% 暴击` },
      { key: 'vit', ascKey: '', icon: '❤', accent: 'text-rose-300', barCls: 'bg-rose-500', name: '体力 VIT', base: 30, add: b.vit, total: vitTot, goal: 260, unlocked: vitTot >= 260, milestone: '260体·不朽血牛体魄 (吃副手CTA与橡木乘算放大)', sub: `面板总生命 ${st.maxHp.toLocaleString()} · +${Math.floor(Math.max(0, vitTot - 30) / 14)}% 打击恢复` },
      { key: 'ene', ascKey: 'ene_120', icon: '🔮', accent: 'text-purple-300', barCls: 'bg-purple-400', name: '精力 ENE', base: 25, add: b.ene, total: eneTot, goal: 120, unlocked: st.ene_120_unlocked, milestone: `120精·冥思护盾 (+6%FCR & ${Math.round((st.meditation_es_ratio || 0.22) * 100)}%法力抵伤)`, sub: `面板总法力 ${st.maxMana.toLocaleString()} · 协同急速与法伤` }
    ];
    document.getElementById('charAttributesList').innerHTML = attrRows.map(r => {
      const gearAdd = Math.max(0, r.total - r.base - r.add);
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
          <span class="${r.unlocked ? 'text-emerald-300 font-bold' : 'text-amber-300/80'}">${r.unlocked ? '★基石已激活' : `距${r.goal}差 ${r.goal - r.total}`}</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-black/80 border border-stone-800 overflow-hidden" title="${r.milestone}">
          <div class="h-full ${r.unlocked ? 'bg-emerald-400' : r.barCls}" style="width:${pct}%"></div>
        </div>
        <div class="text-[10px] ${r.unlocked ? 'text-emerald-200/90' : 'text-[#8e8270]'}">${r.milestone}</div>
      </div>`;
    }).join('');

    const synProf = this.getSynergyProfileForSlot(sl);
    const dispAoeMult = this.calcPrimarySkillMultiplier(sl, 'chain_light', true).toFixed(2);
    const dispSinMult = this.calcPrimarySkillMultiplier(sl, 'light_bolt', true).toFixed(2);
    const resItems = [
      { lbl: '⚡闪电抗性', d: bp.res.light, bar: 'bg-amber-400', txt: 'text-amber-300' },
      { lbl: '🔥火焰抗性', d: bp.res.fire,  bar: 'bg-rose-500',  txt: 'text-rose-300' },
      { lbl: '❄冰冷抗性', d: bp.res.cold,  bar: 'bg-cyan-400',  txt: 'text-cyan-300' },
      { lbl: '☣毒素抗性', d: bp.res.pois,  bar: 'bg-lime-400',  txt: 'text-lime-300' }
    ];
    document.getElementById('charDerivedMetricsGrid').innerHTML = `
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
        <div class="text-sm font-extrabold ${bp.defAvoidMaxed ? 'text-emerald-300' : 'text-amber-200'}">${bp.defAvoidVal}% <span class="text-[10px] font-normal text-[#9c8e7a]">/ 上限${bp.defAvoidCap}% · 高跑+${st.faster_run_walk || 0}%</span></div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#14110d] border border-amber-900/50 space-y-0.5">
        <div class="text-[10px] text-[#a89984] flex justify-between"><span>💥 暴击 / 压碎CB / 撕裂OW</span><span class="text-purple-300">-${st.enemy_light_res_pierce || 0}%穿抗</span></div>
        <div class="text-sm font-extrabold text-amber-300">${st.crit_deadly_pct || 0}%暴 · ${st.crushing_blow_pct || 0}%CB · ${st.open_wounds_chance_pct || 0}%撕</div>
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
      ${this.renderCharacterDerivedV2SummaryHtml(st, sl, synProf, dispAoeMult, dispSinMult)}
    `;

    // Core-Sim v2 动态可扩展多流派路线切换器 (支持 A / B / C ... 任意数量路线!) + 主专精技能树
    const priPlugV2 = getMasteryPluginV2(sl.primaryMastery || 'storm_sorcery');
    const secPlugV2 = getMasteryPluginV2(sl.secondaryMastery || 'horadric_arcanist');
    const allPriDocCodes = Object.keys(priPlugV2.doctrines);
    const curDoc = priPlugV2.doctrines[b.doctrine] ? b.doctrine : (allPriDocCodes[0] || 'A');
    const baseKitA = MASTERY_SKILL_KITS[sl.primaryMastery] || MASTERY_SKILL_KITS.storm_sorcery;
    const docMap = MASTERY_DOCTRINES[sl.primaryMastery] || MASTERY_DOCTRINES.storm_sorcery;
    const ovB = docMap.B.overrideKit;
    const secSum = Math.min(24, (b.secSkills || []).reduce((a, x) => a + (x || 0), 0));
    const priSum = Math.max(0, pools.spentSkill - secSum);
    const priDocLocked = priSum > 0;
    const curPriDocV2 = getPrimaryDoctrineV2(sl.primaryMastery, curDoc);
    const activeBrProf = getActiveSlotBranchProfileV4(sl);
    const curPriTitle = activeBrProf ? `${curPriDocV2.name} · ${activeBrProf.icon}${activeBrProf.titleZh}` : curPriDocV2.name;
    document.getElementById('priTreeHeaderTitle').textContent = `主专精：${priPlugV2.name} (65% · ${priDocLocked ? '🔒已定契' : '未加点可自由预选'}【${curPriTitle}】)`;
    const docBar = document.getElementById('priDoctrineSwitchBar');
    if (docBar) {
      docBar.className = allPriDocCodes.length >= 3 ? 'grid grid-cols-1 sm:grid-cols-3 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2';
      docBar.innerHTML = this.renderPrimaryDoctrineButtonsHtml(sl, curDoc, priSum);
    }
    const brBar = document.getElementById('priBranchSwitchBar');
    if (brBar) {
      brBar.innerHTML = this.renderPrimaryBranchSelectorHtml(sl, curPriDocV2, priSum);
    }
    const curActiveKit = getActiveMasteryKit();
    const utilSk0 = curActiveKit.skills.curse_lr;
    const utilSk1 = curActiveKit.skills.static_field;
    const gearBonus = getEffectiveHeroSkillBonus(st, sl);
    const docAV2 = priPlugV2.doctrines.A;
    const docBV2 = priPlugV2.doctrines.B;
    const mNameQ = (code: string, defName: string) => (curDoc === code && activeBrProf ? activeBrProf.skillNames.Q : defName);
    const mNameU = (code: string, defName: string) => (curDoc === code && activeBrProf ? activeBrProf.skillNames.U : defName);
    const priEntries: Array<any> = [
      { idx: 0, maxCap: 20, branch: 'ALL', v2Spec: curPriDocV2.slots.ward, sk: utilSk0, role: `快捷键[5] · 战术技`, effectFn: (rk: number) => `${curPriDocV2.slots.ward.summary} · 投入威力 +${(rk * 5).toFixed(0)}%` },
      { idx: 1, maxCap: 20, branch: 'ALL', v2Spec: curPriDocV2.slots.core, sk: utilSk1, role: `快捷键[6] · 建势主技`, effectFn: (rk: number) => `${curPriDocV2.slots.core.summary} · 投入威力 +${(rk * 6).toFixed(0)}%` },
      { idx: 2, maxCap: 20, branch: 'A', v2Spec: docAV2.slots.aoe, sk: { name: mNameQ('A', docAV2.slots.aoe.name), mana: docAV2.slots.aoe.manaCost }, role: `快捷键[7] · 核心主攻`, effectFn: (rk: number) => `${docAV2.slots.aoe.summary} · 核心伤害 +${(rk * docAV2.synergy.mainSelfPerHardPt * 100).toFixed(1)}%` },
      { idx: 3, maxCap: 15, branch: 'A', v2Spec: docAV2.slots.single, sk: { name: mNameU('A', docAV2.slots.single.name), mana: docAV2.slots.single.manaCost }, role: `快捷键[8] · 终极奥义`, effectFn: (rk: number) => `${docAV2.slots.single.summary} · 终极增幅 +${(rk * docAV2.synergy.mainSelfPerHardPt * 100).toFixed(1)}%` },
    ];
    if (docBV2) {
      priEntries.push(
        { idx: 4, maxCap: 20, branch: 'B', v2Spec: docBV2.slots.aoe, sk: { name: mNameQ('B', docBV2.slots.aoe.name), mana: docBV2.slots.aoe.manaCost }, role: `快捷键[7] · 核心主攻`, effectFn: (rk: number) => `${docBV2.slots.aoe.summary} · 核心伤害 +${(rk * docBV2.synergy.mainSelfPerHardPt * 100).toFixed(1)}%` },
        { idx: 5, maxCap: 15, branch: 'B', v2Spec: docBV2.slots.single, sk: { name: mNameU('B', docBV2.slots.single.name), mana: docBV2.slots.single.manaCost }, role: `快捷键[8] · 终极奥义`, effectFn: (rk: number) => `${docBV2.slots.single.summary} · 终极增幅 +${(rk * docBV2.synergy.mainSelfPerHardPt * 100).toFixed(1)}%` }
      );
    }
    for (const extraCode of allPriDocCodes) {
      if (extraCode === 'A' || extraCode === 'B') continue;
      const dExtra = priPlugV2.doctrines[extraCode];
      priEntries.push(
        {
          idx: -1, maxCap: 20, v2SkillId: dExtra.slots.aoe.id, branch: extraCode,
          sk: { name: mNameQ(extraCode, dExtra.slots.aoe.name), mana: dExtra.slots.aoe.manaCost },
          v2Spec: dExtra.slots.aoe,
          role: `快捷键[7] · 核心主攻`,
          effectFn: (rk: number) => `${dExtra.slots.aoe.summary} · 核心伤害 +${(rk * dExtra.synergy.mainSelfPerHardPt * 100).toFixed(1)}%`
        },
        {
          idx: -1, maxCap: 15, v2SkillId: dExtra.slots.single.id, branch: extraCode,
          sk: { name: mNameU(extraCode, dExtra.slots.single.name), mana: dExtra.slots.single.manaCost },
          v2Spec: dExtra.slots.single,
          role: `快捷键[8] · 终极奥义`,
          effectFn: (rk: number) => `${dExtra.slots.single.summary} · 终极增幅 +${(rk * dExtra.synergy.mainSelfPerHardPt * 100).toFixed(1)}%`
        }
      );
    }
    syncSlotCharBuildV2(sl);
    document.getElementById('primarySkillTreeGrid').innerHTML = priEntries.filter(p => p.branch === 'ALL' || p.branch === curDoc).map(p => {
      const branchActive = p.branch === 'ALL' || p.branch === curDoc;
      const baseRk = branchActive
        ? (p.v2SkillId ? Math.max(0, Number(sl.charBuildV2?.priRanks?.[p.v2SkillId]) || 0) : (b.priSkills[p.idx] || 0))
        : 0;
      const slotCodeHere = p.idx === 0 ? 'T' : p.idx === 1 ? 'P' : (p.role && String(p.role).includes('[7]') ? 'Q' : 'U');
      const slotSoftBonus = Math.max(0, Math.floor(Number(st.v41_slot_soft?.[slotCodeHere] || 0)));
      const effRk = branchActive ? Math.min(35, (baseRk > 0 ? baseRk + gearBonus : gearBonus) + slotSoftBonus) : 0;
      const rawEmbDoc = p.branch === 'ALL' ? curDoc : p.branch;
      const embDoc = rawEmbDoc === 'C' ? 'C' : rawEmbDoc === 'B' ? 'B' : 'A';
      const embSlotIdx = p.idx >= 0 ? p.idx : (slotCodeHere === 'Q' ? 2 : 3);
      const skEmblem = (typeof StageBridge !== 'undefined') ? StageBridge.getSkillEmblemUri(sl.primaryMastery, embSlotIdx, embDoc) : '';
      const isPixEmb = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
      const [dmgLbl, dmgCls] = p.v2Spec
        ? [Object.keys(p.v2Spec.baseDamageWeights).map(e => this.ELEMENT_NAMES_CN[e] || e).join('+') + '伤害', 'text-amber-200 border-amber-500/70 bg-amber-950/80']
        : this.getPrimarySkillDamageBadge(sl.primaryMastery, p.idx, curDoc);
      const maxCap = p.maxCap || 20;
      const disablePriBtn = !branchActive || pools.unspentSkill < 1 || baseRk >= maxCap;
      const allocAttrs = p.v2SkillId
        ? `data-alloc-v2-skill="${p.v2SkillId}" data-alloc-v2-route="${p.branch}"`
        : `data-alloc-skill="pri" data-skill-idx="${p.idx}"`;
      return `
        <div class="p-3 bg-[#13100d] border ${branchActive ? (baseRk >= maxCap ? 'border-[#b88938]' : 'border-[#4a3c29]') : 'border-[#201a14] opacity-60'} flex flex-col justify-between space-y-2">
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex items-center gap-2 min-w-0">
                ${skEmblem ? `<span class="w-8 h-8 rounded bg-black/80 border ${branchActive ? 'border-amber-600/60' : 'border-stone-800'} flex items-center justify-center shrink-0"><img src="${skEmblem}" alt="" class="w-7 h-7 object-contain" style="${isPixEmb ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
                <span class="text-xs font-bold truncate ${branchActive ? 'text-[#ead7b7]' : 'text-[#8c8070]'}">${branchActive ? (p.branch !== 'ALL' ? '⚔ ' : '') : '🔒 '}${p.sk.name}</span>
              </div>
              <span class="text-[10px] px-1.5 py-0.2 bg-[#1e1914] border border-[#45392b] text-[#b8a586] mono-num shrink-0">${p.role}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1 pt-0.5">
              <span class="text-[11px] mono-num ${branchActive ? 'text-[#e3c678]' : 'text-stone-500'}">${branchActive ? `基础 ${baseRk}/${maxCap} · 实战 Lv.${effRk} (蓝耗 ${p.sk.mana})` : `🔒 非当前专精预览 · 当前不参战 (蓝耗 ${p.sk.mana})`}</span>
              <span class="text-[10px] px-1.5 py-0.2 rounded border font-semibold ${dmgCls}">${dmgLbl}</span>
            </div>
            <p class="text-[11px] text-[#9b8f7e]">${p.effectFn(baseRk)}</p>
            ${(() => {
              const [rk0, rk1, rk2, rk3, rk4, rk5] = b.priSkills || [0, 0, 0, 0, 0, 0];
              const pTbl = this.PRI_DOCTRINE_SYNERGY[sl.primaryMastery] || this.PRI_DOCTRINE_SYNERGY.storm_sorcery;
              const pRowHere = pTbl[p.branch === 'B' ? 'B' : 'A'] || pTbl.A;
              if (p.idx === 0) {
                return `<div class="mt-1 px-2 py-1 rounded bg-[#0d110e] border border-[#2a382c] text-[10px] mono-num text-emerald-300/95">🔗 协同输出(仅基础点)：每级为当前路线双主攻与【${utilSk1.name}】+0.8% 协同（当前已提供 <strong>+${(rk0 * 0.8).toFixed(1)}%</strong>）</div>`;
              }
              if (p.idx === 1) {
                const mainPts = curDoc === 'A'
                  ? (rk2 + rk3)
                  : curDoc === 'B'
                  ? (rk4 + rk5)
                  : (Math.max(0, Number(sl.charBuildV2?.priRanks?.[curPriDocV2.slots.aoe.id]) || 0) +
                     Math.max(0, Number(sl.charBuildV2?.priRanks?.[curPriDocV2.slots.single.id]) || 0));
                const recvPct = rk0 * 0.8 + mainPts * 1.2;
                return `<div class="mt-1 px-2 py-1 rounded bg-[#0d110e] border border-[#2a382c] text-[10px] mono-num text-emerald-300/95">🔗 双向协同：受【${utilSk0.name}+当前双主攻】基础点加成 <strong>+${recvPct.toFixed(1)}%</strong> ｜ 已为双主攻提供 <strong>+${(rk1 * 1.1).toFixed(1)}%</strong> (+1.1%/级)</div>`;
              }
              const subMorePct = (((st.sub_mastery_more_mult || 1) - 1) * 100).toFixed(1);
              const convPctHere = Math.round((st.sub_conversion_alpha || 0) * 100);
              const convElLbl = this.ELEMENT_NAMES_CN[st.sub_conversion_elem] || st.sub_conversion_elem || '';
              if (p.v2SkillId) {
                const dEx = priPlugV2.doctrines[p.branch];
                const sibId = p.v2SkillId === dEx.slots.aoe.id ? dEx.slots.single.id : dEx.slots.aoe.id;
                const sibName = p.v2SkillId === dEx.slots.aoe.id ? dEx.slots.single.name : dEx.slots.aoe.name;
                const sibRk = Math.max(0, Number(sl.charBuildV2?.priRanks?.[sibId]) || 0);
                const sibBonus = (sibRk * dEx.synergy.siblingMainPerHardPt * 100).toFixed(1);
                return `<div class="mt-1 px-2 py-1 rounded bg-[#0e1014] border border-[#2c3545] text-[10px] mono-num text-sky-200/95 leading-snug">🔗 技能协同：【${sibName}】+${sibBonus}% · 战术与建势技 +${(rk0 * 0.8 + rk1 * 1.1).toFixed(1)}% · 副修增伤 +${subMorePct}%${convPctHere > 0 ? ` · 转${convElLbl}${convPctHere}%` : ''}</div>`;
              }
              const isBNode = p.branch === 'B';
              const isAoeNode = p.idx === 2 || p.idx === 4;
              const mateDocV2 = isBNode ? (priPlugV2.doctrines.B || priPlugV2.doctrines.A) : priPlugV2.doctrines.A;
              const mateName = isAoeNode ? mateDocV2.slots.single.name : mateDocV2.slots.aoe.name;
              if (!branchActive) {
                const mateSlopePreview = (isAoeNode ? pRowHere[1] : pRowHere[3]) * 100;
                return `<div class="mt-1 px-2 py-1 rounded bg-[#14110f] border border-[#2b241d] text-[10px] mono-num text-stone-400 leading-snug">🔒 切换至【路线${p.branch}】后解锁加点：与【${mateName.split('·')[0]}】享 +${mateSlopePreview.toFixed(1)}%/级互协 + 机制双技最高 +38%</div>`;
              }
              const mateRk = isBNode ? (isAoeNode ? rk5 : rk4) : (isAoeNode ? rk3 : rk2);
              const mateSlope = isAoeNode ? pRowHere[1] : pRowHere[3];
              const mateBonus = mateRk * mateSlope * 100;
              const utilBonus = (rk0 * 0.8 + rk1 * 1.1);
              return `<div class="mt-1 px-2 py-1 rounded bg-[#0e1014] border border-[#2c3545] text-[10px] mono-num text-sky-200/95 leading-snug">🔗 技能协同：【${mateName.split('·')[0]}】+${mateBonus.toFixed(1)}% · 战术与建势技 +${utilBonus.toFixed(1)}% · 副修增伤 +${subMorePct}%${convPctHere > 0 ? ` (${convPctHere}%转${convElLbl})` : ''}</div>`;
            })()}
          </div>
          <div class="flex items-center justify-between pt-1.5 border-t border-[#241e18] mono-num">
            <span class="text-[10px] ${branchActive ? 'text-[#857968]' : 'text-stone-500'}">${!branchActive ? '🔒 需切换流派后可加点' : (baseRk >= maxCap ? `★ 已达基础满级 (${maxCap}/${maxCap})` : '可投入技能点')}</span>
            <div class="flex items-center gap-1">
              <button type="button" ${allocAttrs} data-alloc-amt="1" ${disablePriBtn ? 'disabled' : ''} class="ruin-btn-ember px-2 py-0.5 text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed">+1</button>
              <button type="button" ${allocAttrs} data-alloc-amt="5" ${disablePriBtn ? 'disabled' : ''} class="ruin-btn px-2 py-0.5 text-xs disabled:opacity-25 disabled:cursor-not-allowed">+5</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Core-Sim v2：副专精 35% 多倾向支援树（24点可达配点估值 · 0点=0BP · 6点25%→30%转系&4×4标签基石 · 18点二阶战场显化）
    const isExpertiseMode = b.secMode === 'class_expertise';
    const allSecDocCodes = Object.keys(secPlugV2.secDoctrines);
    const curSecDoc = secPlugV2.secDoctrines[b.secDoctrine] ? b.secDoctrine : (allSecDocCodes[0] || 'A');
    const secDocV2Now = isExpertiseMode
      ? getClassExpertiseViewV4(sl.primaryMastery, curDoc, b.secInhChoiceId)
      : getSecondaryDoctrineV2(sl.secondaryMastery, curSecDoc, b.secInhChoiceId);
    const inhChoicesNow = secDocV2Now.inheritanceChoices || [];
    const activeInhObj = inhChoicesNow.find((x: any) => x.id === b.secInhChoiceId) || inhChoicesNow[0] || null;
    const activeSecSpec = {
      title: secDocV2Now.title,
      tag: `${secDocV2Now.transmutationSummary || secDocV2Now.infusionTag}`,
      desc: secDocV2Now.manifestation.summary,
      manifestTitle: secDocV2Now.manifestation.title,
      manifestDesc: secDocV2Now.manifestation.summary,
      skills: [
        ...secDocV2Now.passiveNodes.map(nd => ({ name: nd.name, desc: nd.desc || formatSecondaryPassiveLiveLine(sl.secondaryMastery, curSecDoc, nd.slotIndex, 1), isActiveCross: false })),
        { name: secDocV2Now.crossSkill.name, desc: activeInhObj ? `【${activeInhObj.label}】${activeInhObj.desc} · ${secDocV2Now.nicheSummary}` : secDocV2Now.nicheSummary, isActiveCross: true },
      ],
    };
    const secList = activeSecSpec.skills;
    const ksTagLive = isExpertiseMode
      ? { displayTitle: `${priPlugV2.name}·本职宗师精研`, mechanicSummary: secDocV2Now.manifestation.summary, spec: { mechanicSummary: secDocV2Now.manifestation.summary } }
      : resolveKeystoneForTagsV2(sl.primaryMastery, sl.secondaryMastery, curPriDocV2.slots.single.archetypeTag, secDocV2Now.infusionTag, secSum);
    const secDocLocked = secSum > 0;
    const secHeaderName = isExpertiseMode ? `${priPlugV2.name}·本职精研` : secDef.name;
    document.getElementById('secTreeHeaderTitle').textContent = `副专精：${secHeaderName} (35% · 上限 24 点 · ${secDocLocked ? '🔒已定契' : '未加点可自由预选'}【${secDocV2Now.title}】)`;
    document.getElementById('secInvestedCountBadge').textContent = `已投入 ${secSum} / 24 点 · ${secSum >= 18 ? '★战场显化已开启' : (secSum >= 6 ? `★契印已激活（再投 ${18 - secSum} 点开启战场显化）` : `满 6 点开启伤害转化与契印`)}`;
    document.getElementById('secKeystoneAwakenHint').textContent = `${isExpertiseMode ? '本职宗师契印' : '双职契印'}【${ksTagLive.displayTitle}】：${secSum >= 6 ? `◆ 已开启 ${Math.round((st.sub_conversion_alpha || 0.25) * 100)}% ${this.ELEMENT_NAMES_CN[secDocV2Now.conversionElement] || ''}伤害转化` : '◇ 投入满 6 点解锁元素伤害转化与契印'} · ${secSum >= 18 ? `❖ 【${secDocV2Now.manifestation.title}】常驻生效` : `◇ 投入满 18 点唤醒【${secDocV2Now.manifestation.title}】`}`;

    const secModeBar = document.getElementById('secModeSwitchBar');
    if (secModeBar) {
      secModeBar.innerHTML = this.renderSecondaryModeSwitchHtml(sl, isExpertiseMode, secSum);
    }
    const secGuidePair = this.SEC_ROUTE_DAMAGE_GUIDE[sl.secondaryMastery] || this.SEC_ROUTE_DAMAGE_GUIDE.horadric_arcanist;
    const secDocBar = document.getElementById('secDoctrineSwitchBar');
    if (secDocBar) {
      if (isExpertiseMode) {
        secDocBar.className = 'grid grid-cols-1 gap-2';
        secDocBar.innerHTML = `<div class="p-2.5 rounded border border-amber-600/60 bg-[#1e170f] text-xs text-[#f0dcb0] flex flex-wrap items-center justify-between gap-2">
          <div><strong>⚜ ${secDocV2Now.title}（单职业纯粹宗师路线）</strong><span class="ml-2 text-[11px] text-[#cbb692]">不引入外职技能，专注放大本职业【${curPriDocV2.name}】核心机制与护卫韧性</span></div>
          <span class="text-[10px] px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/60 text-amber-200 mono-num">${secDocLocked ? '🔒已定契锁定' : '0点可切回双职兼修'}</span>
        </div>`;
      } else {
        secDocBar.className = allSecDocCodes.length >= 3 ? 'grid grid-cols-1 sm:grid-cols-3 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2';
        secDocBar.innerHTML = this.renderSecondaryDoctrineButtonsHtml(sl, curSecDoc, secSum);
      }
    }
    const secManCard = document.getElementById('secManifestStatusCard');
    if (secManCard) {
      const convElCn = this.ELEMENT_NAMES_CN[secDocV2Now.conversionElement] || secDocV2Now.conversionElement;
      const inhPillsHtml = inhChoicesNow.length > 1 ? `
        <div class="pt-1.5 border-t border-[#261f17] flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] text-[#d8c7ab] font-semibold">✦ 传承秘技选择（${inhChoicesNow.length}选1 · 随时可调）：</span>
          <div class="flex flex-wrap gap-1.5">
            ${inhChoicesNow.map((ch: any) => {
              const isOn = activeInhObj && activeInhObj.id === ch.id;
              return `<button type="button" data-switch-sec-inh="${ch.id}" title="${ch.desc}" class="px-2.5 py-0.5 rounded border text-[11px] transition ${isOn ? 'bg-amber-900/75 border-amber-400 text-amber-100 font-bold' : 'bg-[#14110d] border-[#3a3024] text-[#a9987e] hover:border-amber-600/70'}">${isOn ? '★ ' : ''}传承·${ch.label}</button>`;
            }).join('')}
          </div>
        </div>` : '';
      secManCard.innerHTML = `<div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div><strong class="${secSum >= 6 ? 'text-teal-300' : 'text-[#a89a85]'}">${secSum >= 6 ? '◆ 契印与元素转化已激活：' : '◇ 6点契印预览：'}${ksTagLive.displayTitle}</strong> <span class="px-1.5 py-0.2 rounded bg-black/60 border border-teal-700/60 text-[10px] mono-num text-teal-200">${convElCn}伤害转化 ${secSum >= 6 ? `${Math.round((st.sub_conversion_alpha || 0.25) * 100)}%` : '25%~50%'}</span></div>
          <button type="button" data-goto-codex-tab="masteries" class="px-2.5 py-0.5 rounded border border-amber-600/70 bg-amber-950/60 hover:bg-amber-900/70 text-[11px] font-semibold text-amber-200 transition">📖 前往圣典查阅双专精百科 →</button>
        </div>
        <div class="text-[11px] text-[#c7b89e]">${ksTagLive?.spec?.mechanicSummary ?? ksTagLive?.mechanicSummary ?? ''}</div>
        ${inhPillsHtml}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#261f17]">
          <div><strong class="${secSum >= 18 ? 'text-[#e5c883]' : 'text-[#a89a85]'}">${secSum >= 18 ? '❖ 18点战场显化已唤醒：' : '◇ 18点战场显化预览：'}${secDocV2Now.manifestation.title}</strong> — <span>${secDocV2Now.manifestation.summary}</span></div>
          <span class="mono-num px-2 py-0.5 border ${secSum >= 18 ? 'bg-[#162418] border-[#3e6e46] text-[#9ed9a8]' : 'bg-[#1a1612] border-[#3a3024] text-[#9c8e7b]'}">${secSum >= 18 ? '战场光环常驻生效' : `解锁进度 ${secSum}/18 点`}</span>
        </div>
      </div>`;
    }

    const secPoolFull = secSum >= 24;
    document.getElementById('secondarySkillTreeGrid').innerHTML = secList.map((sk, idx) => {
      const rk = b.secSkills[idx] || 0;
      const isCross = Boolean(sk.isActiveCross);
      const secEmblem = (typeof StageBridge !== 'undefined')
        ? StageBridge.getSecondarySkillEmblemUri(isExpertiseMode ? sl.primaryMastery : sl.secondaryMastery, isExpertiseMode ? curDoc : curSecDoc, idx)
        : '';
      const isPixSec = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
      const disableAdd = pools.unspentSkill < 1 || rk >= 12 || secPoolFull;
      return `
        <div class="p-2.5 bg-[#12100e] border ${isCross ? 'border-[#7c5b2b] bg-[#17130d]' : (rk >= 12 ? 'border-[#6e5835]' : 'border-[#2a231c]')} flex flex-col justify-between space-y-2">
          <div>
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex items-center gap-2 min-w-0">
                ${secEmblem ? `<span class="w-7 h-7 rounded bg-black/80 border ${isCross ? 'border-amber-500/70' : 'border-stone-800'} flex items-center justify-center shrink-0"><img src="${secEmblem}" alt="" class="w-6 h-6 object-contain" style="${isPixSec ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
                <span class="text-xs font-bold truncate ${isCross ? 'text-[#e8cc88]' : 'text-[#d8c7ab]'}">${sk.name}</span>
              </div>
              ${isCross ? `<span class="text-[10px] px-1.5 py-0.2 rounded border bg-black/60 font-semibold shrink-0 ${(secGuidePair[curSecDoc] || secGuidePair.A)[1]}">${(secGuidePair[curSecDoc] || secGuidePair.A)[0].split(' + ')[0]}</span>` : `<span class="text-[10px] px-1.5 py-0.2 rounded bg-[#181410] border border-[#342b21] text-[#9e917e] mono-num shrink-0">常驻共鸣被动</span>`}
            </div>
            <div class="text-[11px] mono-num text-[#cbb489] mt-0.5">${(() => {
              if (!isCross) return `投入等级 ${rk} / 12 ${secPoolFull && rk < 12 ? '(总池24点已满)' : ''}`;
              if (isExpertiseMode) {
                return rk > 0 || secSum >= 6
                  ? `本职精研实战 Lv.${Math.max(1, rk + (secSum >= 6 ? 1 : 0) + (secSum >= 18 ? 2 : 0))} · 专注强化本职业核心专精`
                  : `投入 ${rk}/12 · 未激活（点 1 级或精研满 6 点激活）`;
              }
              const cp = calcSecondaryCrossSkillProfile(sl.secondaryMastery, curSecDoc, rk, secSum, st, sl.level || 85);
              if (!cp.active) return `投入 ${rk}/12 · 未激活（点 1 级或副修满 6 点免费觉醒 Lv.1）`;
              const bonusNote = cp.awakenBonus + cp.manifestBonus > 0 ? ` (投入${rk}+觉醒显化${cp.awakenBonus + cp.manifestBonus})` : '';
              return `实战 Lv.${cp.effRank}${bonusNote} · 触发周期 ${cp.cooldownSec}s${rk > 0 ? ` · 圣契谐振 +${cp.ksBonusFromS3}%` : ''}`;
            })()}</div>
            <p class="text-[11px] text-[#948877] mt-1">${sk.desc}</p>
            <div class="mt-1.5 px-2 py-1 rounded bg-[#0c0a08] border border-[#2c241b] text-[10px] mono-num text-[#e3c678] space-y-0.5">${(() => {
              if (isExpertiseMode) {
                if (!isCross) {
                  const nd = secDocV2Now.passiveNodes[idx];
                  const valNow = nd ? `${nd.name}（Lv.${rk}）` : sk.name;
                  return `<div>本职精研共鸣：${valNow} · 每级放大本职业主攻与护卫韧性</div>`;
                }
                const activeLbl = activeInhObj ? `${activeInhObj.label}：${activeInhObj.desc}` : secDocV2Now.nicheSummary;
                return `<div>当前本职精研传承：${activeLbl}</div>`;
              }
              if (!isCross) {
                return `<div>${formatSecondaryPassiveLiveLine(sl.secondaryMastery, curSecDoc, idx, rk)}</div>`;
              }
              const cpNow = calcSecondaryCrossSkillProfile(sl.secondaryMastery, curSecDoc, rk, secSum, st, sl.level || 85);
              const curLine = cpNow.active
                ? `当前生效: ${cpNow.spec.summary}`
                : `Lv.1 预览: ${calcSecondaryCrossSkillProfile(sl.secondaryMastery, curSecDoc, 1, Math.max(1, secSum + 1), st, sl.level || 85).spec.summary}`;
              if (rk >= 12 || secPoolFull) return `<div>${curLine}</div>`;
              const dCdr = Math.round((rk + 1) * 2.2) - Math.round(rk * 2.2);
              const dKs = Math.round((rk + 1) * 1.2) - Math.round(rk * 1.2);
              const nextStats = Object.assign({}, st, {
                cross_skill_cdr_pct: Math.min(55, (st.cross_skill_cdr_pct || 0) + dCdr),
                keystone_synergy_pct: (st.keystone_synergy_pct || 0) + dKs
              });
              const cpNext = calcSecondaryCrossSkillProfile(sl.secondaryMastery, curSecDoc, rk + 1, Math.min(24, secSum + 1), nextStats, sl.level || 85);
              return `<div>${curLine}</div><div class="text-emerald-300/90">下一级(+1) → Lv.${cpNext.effRank} (${cpNext.cooldownSec}s) · ${cpNext.spec.summary} · 谐振+1.2%</div>`;
            })()}</div>
          </div>
          <div class="flex items-center justify-end gap-1 pt-1.5 border-t border-[#221c16] mono-num">
            <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="1" ${disableAdd ? 'disabled' : ''} class="ruin-btn-ember px-2 py-0.5 text-xs font-bold disabled:opacity-30">+1</button>
            <button type="button" data-alloc-skill="sec" data-skill-idx="${idx}" data-alloc-amt="5" ${disableAdd ? 'disabled' : ''} class="ruin-btn px-2 py-0.5 text-xs disabled:opacity-30">+5</button>
          </div>
        </div>
      `;
    }).join('');
  },

  renderPrimaryBranchSelectorHtml(sl: any, curPriDocV2: any, priSum: number) {
    const mCode = curPriDocV2?.masteryCodeV4 || '1A';
    const pair = getMasteryDualBranchSpecsV4(mCode);
    if (priSum < 10) {
      return `<div class="px-3 py-2 rounded bg-[#12100d] border border-[#2f261c] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="text-[#b8a78c]">◇ <strong>流派分支形态进阶</strong>（主专精满 10 点解锁）：届时可在【<span class="text-amber-200">${pair.L.icon} ${pair.L.titleZh}</span>】与【<span class="text-amber-200">${pair.R.icon} ${pair.R.titleZh}</span>】间二选一定制技能形态与实战手感</div>
        <span class="px-2 py-0.5 rounded bg-black/60 border border-[#3a2f22] mono-num text-amber-300/90 shrink-0">解锁进度 ${priSum} / 10 点</span>
      </div>`;
    }
    const activeBranch = resolveEffectiveBranchChoiceV4(sl);
    const renderCard = (sp: any) => {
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
          }">${on ? '★ 当前激活形态' : '点击切换分支'}</span>
        </div>
        <div class="mt-1 text-[11px] font-semibold ${on ? 'text-emerald-300' : 'text-amber-300/85'}">⚡ ${sp.rhythmTagZh}</div>
        <p class="mt-0.5 text-[11px] leading-snug ${on ? 'text-[#dfd0b4]' : 'text-[#8e816e]'}">${sp.tacticalDiffZh}</p>
        <div class="mt-1 pt-1 border-t border-[#292118] text-[10px] mono-num text-[#cbb692]">技能演化：[6]${sp.skillNames.P} · [7]${sp.skillNames.Q} · [8]${sp.skillNames.U}</div>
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
        <span class="text-[11px] font-semibold text-[#d8c7ab]">副修体系路线（35% 预算池）：</span>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" data-switch-sec-mode="dual_class" ${locked && isExpertiseMode ? 'disabled' : ''} class="px-2.5 py-1 rounded border text-[11px] transition ${
            !isExpertiseMode ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0] font-bold' : 'bg-[#15120e] border-[#332a20] text-[#9c8e7b] disabled:opacity-40'
          }">${!isExpertiseMode ? '★ ' : ''}⚔ 双职兼修（跨职契印）</button>
          <button type="button" data-switch-sec-mode="class_expertise" ${locked && !isExpertiseMode ? 'disabled' : ''} class="px-2.5 py-1 rounded border text-[11px] transition ${
            isExpertiseMode ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0] font-bold' : 'bg-[#15120e] border-[#332a20] text-[#9c8e7b] disabled:opacity-40'
          }">${isExpertiseMode ? '★ ' : ''}⚜ 本职精研（纯修深化）</button>
        </div>
      </div>
      ${classPills}
    </div>`;
  },

  renderPrimaryDoctrineButtonsHtml(sl: any, curDoc: string, priSum: number) {
    const priPlugV2 = getMasteryPluginV2(sl?.primaryMastery || 'storm_sorcery');
    const docMap = MASTERY_DOCTRINES[sl?.primaryMastery] || {};
    const priGuideMap = this.ROUTE_DAMAGE_GUIDE[sl?.primaryMastery] || {};
    const priDocLocked = priSum > 0;
    return Object.keys(priPlugV2.doctrines).map(code => {
      const v2d = priPlugV2.doctrines[code];
      const legacyD = docMap[code];
      const rg = priGuideMap[code] || {
        dmgTag: Object.keys(v2d.slots.single.baseDamageWeights).map(e => this.ELEMENT_NAMES_CN[e] || e).join(' + '),
        cls: 'border-amber-500/70 bg-amber-950/80 text-amber-200',
        pattern: `${v2d.slots.aoe.archetypeTag} + ${v2d.slots.single.archetypeTag}`,
        scaling: `主属性(${v2d.primaryAttribute.toUpperCase()})桶2加法池 · ${v2d.synergy.classMechSummary} (×${v2d.synergy.steadyClassMechMore.toFixed(2)})`,
      };
      const title = v2d.name;
      const tag = v2d.awakeningLabel || '专精流派';
      const desc = `[6]建势【${v2d.slots.core.name}】→ [7]主攻【${v2d.slots.aoe.name}】· [5]战术【${v2d.slots.ward.name}】· [8]终极【${v2d.slots.single.name}】（适用：${v2d.weaponRule.labelCn}）`;
      rg.dmgTag = Object.keys(v2d.slots.aoe.baseDamageWeights).map(e => this.ELEMENT_NAMES_CN[e] || e).join(' + ');
      rg.pattern = v2d.weaponRule.labelCn;
      rg.scaling = v2d.branchesSummary || v2d.synergy.classMechSummary;
      const on = curDoc === code;
      const lockedOther = !on && priDocLocked;
      return `<button type="button" data-switch-doctrine="${code}" title="${lockedOther ? `主专精已投 ${priSum} 点，路线已锁定；点击右上【✦ 洗点】后可改选` : '0点状态下可自由切换预选主专精流派'}" class="text-left p-2.5 border transition ${on ? 'bg-[#261d11] border-[#d4af37] text-[#f7e2b0]' : (lockedOther ? 'bg-[#0f0d0b] border-[#251f18] text-[#786e60] opacity-75 cursor-not-allowed' : 'bg-[#12100d] hover:bg-[#191511] border-[#2c241b] text-[#9c8f7d]')}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold">${on ? (priDocLocked ? '★🔒 ' : '★ ') : (lockedOther ? '🔒 ' : '')}${title}</span>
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
    const secDocMap = SECONDARY_DOCTRINES[sl?.secondaryMastery] || {};
    const secGuidePair = this.SEC_ROUTE_DAMAGE_GUIDE[sl?.secondaryMastery] || {};
    const secDocLocked = secSum > 0;
    return Object.keys(secPlugV2.secDoctrines).map(code => {
      const v2s = secPlugV2.secDoctrines[code];
      const legacyS = secDocMap[code];
      const convCn = this.ELEMENT_NAMES_CN[v2s.conversionElement] || v2s.conversionElement;
      const sg = [
        `${convCn}伤害转化`,
        (secGuidePair[code] && secGuidePair[code][1]) || 'border-teal-500/70 text-teal-200',
      ];
      const title = v2s.title;
      const tag = `副专精 · ${convCn}`;
      const desc = `${v2s.nicheSummary}`;
      const on = curSecDoc === code;
      const lockedOther = !on && secDocLocked;
      return `<button type="button" data-switch-sec-doctrine="${code}" title="${lockedOther ? `副专精已投 ${secSum} 点，倾向已锁定；点击右上【✦ 洗点】后可改选` : '副专精0点状态下可自由切换倾向并预览4项技能与图标'}" class="text-left p-2.5 border transition ${on ? 'bg-[#221b11] border-[#c4a052] text-[#f0dcb0]' : (lockedOther ? 'bg-[#0f0d0b] border-[#251f18] text-[#786e60] opacity-75 cursor-not-allowed' : 'bg-[#12100d] hover:bg-[#191511] border-[#2c241b] text-[#9c8f7d]')}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold">${on ? (secDocLocked ? '❖🔒 ' : '❖ ') : (lockedOther ? '🔒 ' : '')}${title}</span>
          <span class="text-[10px] px-1.5 py-0.2 mono-num border ${on ? 'bg-[#332512] border-[#a88442] text-[#e6cc8c]' : 'bg-[#181512] border-[#332a20] text-[#8e8270]'}">${lockedOther ? '洗点后可改选' : tag}</span>
        </div>
        <div class="mt-1"><span class="text-[10px] px-1.5 py-0.2 rounded border bg-black/55 font-semibold ${sg[1]}">${sg[0]}</span></div>
        <p class="text-[11px] mt-1 leading-snug ${on ? 'text-[#d4c3a4]' : 'text-[#847866]'}">${desc}</p>
      </button>`;
    }).join('');
  },

  renderCharacterDerivedV2SummaryHtml(st: any, sl: any, synProfArg: any = null, dispAoeArg: string | null = null, dispSinArg: string | null = null) {
    const b = this.ensureBuild(sl);
    const synProf = synProfArg || this.getSynergyProfileForSlot(sl);
    const dispAoeMult = dispAoeArg || this.calcPrimarySkillMultiplier(sl, 'chain_light', true).toFixed(2);
    const dispSinMult = dispSinArg || this.calcPrimarySkillMultiplier(sl, 'light_bolt', true).toFixed(2);
    const curDocNow = b.doctrine || 'A';
    const curSecNow = b.secDoctrine || 'A';
    const priDocV2 = getPrimaryDoctrineV2(sl.primaryMastery, curDocNow);
    const secDocV2 = getSecondaryDoctrineV2(sl.secondaryMastery, curSecNow);
    const rGuide = (this.ROUTE_DAMAGE_GUIDE[sl.primaryMastery] || {})[curDocNow] || {
      dmgTag: Object.keys(priDocV2.slots.single.baseDamageWeights).map(e => this.ELEMENT_NAMES_CN[e] || e).join('+'),
      cls: 'border-amber-500/70 bg-amber-950/85 text-amber-200',
      pattern: `${priDocV2.slots.aoe.archetypeTag} + ${priDocV2.slots.single.archetypeTag}`,
      isDualAoe: false,
      scaling: `${priDocV2.synergy.classMechSummary} · 主属性 ${priDocV2.primaryAttribute.toUpperCase()}`,
    };
    const secGuide = (this.SEC_ROUTE_DAMAGE_GUIDE[sl.secondaryMastery] || {})[curSecNow] || [
      `${this.ELEMENT_NAMES_CN[secDocV2.conversionElement] || secDocV2.conversionElement} · ${secDocV2.infusionTag}`,
      'border-teal-500/70 text-teal-200',
    ];
    const resP = synProf.resonance;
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
    const subMore = (st.sub_mastery_more_mult || 1).toFixed(3);
    const convPct = Math.round((st.sub_conversion_alpha || 0) * 100);
    const convElCn = this.ELEMENT_NAMES_CN[st.sub_conversion_elem || secDocV2.conversionElement] || '';
    const casterPool = (st.v2_caster_ene_inc_pct || 0) + (st.inc_dmg_all_v2 || 0);
    const overloadOn = (st.ks_elem_overload || 0) > 0;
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
          <span>副修总增伤: <strong class="text-emerald-300">×${subMore}</strong>（契印强化 +${st.keystone_synergy_pct || 0}%）</span>
          <span>${overloadOn ? '<strong class="text-fuchsia-300">★元素超载 ×1.32</strong>' : (convPct > 0 ? `副修转化: <strong class="text-teal-300">${convPct}% 转为${convElCn}</strong>` : '副修转化: 投入满 6 点开启')}</span>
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
          return `<div class="pt-1 border-t border-stone-800/80 text-[10px] mono-num text-emerald-200/95 flex flex-wrap items-center justify-between gap-1"><span>⚔ 实战动作载体：<strong>${carrierTag}</strong></span><span class="text-amber-200/95">${mechTags}</span></div>`;
        })()}
        ${mountedOsk ? `<div class="pt-1 border-t border-stone-800/80 text-[10px] mono-num text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>★ 第5主动槽已挂载：【${mountedOsk.spec.name}】实战 Lv.${mountedOsk.effectiveSkillLevel}${mountedOsk.sameClassCappedBaseLevel < mountedOsk.rawGrantedLevel ? ' (同职+3软顶)' : ''}${mountedOsk.requiresWeaponSwapCast ? ` · 副手切手(${mountedOsk.swapFramePenalty}F)` : ''}</span><span class="text-[#9e907b]">${mountedOsk.spec.defaultGambitRuleDesc}</span></div>` : ''}
      </div>
      <div class="p-2 rounded bg-[#12100e] border border-[#2f3b28]"><span class="text-[#8e8270]">${rGuide.isDualAoe ? '高频范围主攻协同:' : '群体主攻协同:'}</span> <strong class="text-emerald-300">×${dispAoeMult} 倍</strong> <span class="text-[10px] text-[#9c8f7d]">(${synProf.biasTag})</span></div>
      <div class="p-2 rounded bg-[#12100e] border border-[#253646]"><span class="text-[#8e8270]">${rGuide.isDualAoe ? '周期领域范围协同:' : '单体点杀协同:'}</span> <strong class="text-sky-300">×${dispSinMult} 倍</strong> <span class="text-[10px] text-[#9c8f7d]">(${synProf.secBiasTag})</span></div>
      <div class="p-2.5 rounded-lg bg-[#15110d] border border-[#524028] col-span-2 space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[#b8a586] font-semibold">流派伤害构成:</span>
          <span class="px-1.5 py-0.2 rounded border text-[11px] font-bold ${rGuide.cls}">${rGuide.dmgTag}</span>
          <span class="px-1.5 py-0.2 rounded border border-[#4a3a25] bg-[#211a11] text-[#e6cc8c] text-[10px] mono-num">${rGuide.pattern}</span>
          <span class="px-1.5 py-0.2 rounded border bg-black/50 text-[10px] ${secGuide[1]}">辅修: ${secGuide[0]}</span>
        </div>
        <div class="text-[11px] text-[#c7b69b] leading-snug">${rGuide.scaling}</div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#111412] border ${resP.isSameType ? 'border-amber-600/60' : 'border-teal-600/60'} col-span-2 space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${resP.badgeCls}">${resP.title}</span>
          <span class="text-[10px] mono-num text-[#a89b87]">副修已投 ${resP.pts}/24 点 · 圣殿铁律：技能互协仅计基础投入点</span>
        </div>
        <div class="text-[11px] text-[#ded0b6] leading-snug">${resP.summary}</div>
        <div class="text-[10px] text-[#9b907e] leading-snug">⚖ 平衡法则：${resP.balanceRule}</div>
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
    const standardOrder = [
      'valkyrie_ranger',
      'storm_sorcery',
      'necrotic_artifice',
      'horadric_arcanist',
      'primal_druid',
      'holy_crusader',
      'zealot_penitent',
      'shadow_assassin',
    ];
    const byId = new Map<string, any>();
    for (const p of allPluginsV2) byId.set(p.id, p);
    const ordered: any[] = [];
    for (const id of standardOrder) {
      if (byId.has(id)) {
        ordered.push(byId.get(id));
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) ordered.push(rest);
    return ordered;
  },

  getCampfireActorAnchor(mKey: string, selected: boolean) {
    const standardOrder = [
      'valkyrie_ranger',
      'storm_sorcery',
      'necrotic_artifice',
      'horadric_arcanist',
      'primal_druid',
      'holy_crusader',
      'zealot_penitent',
      'shadow_assassin',
    ];
    const xFracs = [0.10, 0.20, 0.30, 0.40, 0.60, 0.70, 0.80, 0.90];
    const yFracs = [0.80, 0.71, 0.63, 0.58, 0.58, 0.63, 0.71, 0.80];
    const idx = standardOrder.indexOf(mKey);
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
      this.campfirePri = this.campfirePri || 'valkyrie_ranger';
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
    if (typeof StageBridge !== 'undefined') StageBridge.resizeCanvas();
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

    const slots = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? (ChronicleRuntime.slots || [])
      : [];
    const previewSlot = slots.find((s: any) => s.slotId === this.campfirePreviewSlotId)
      || (typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null)
      || slots[0]
      || null;

    if (this.campfireMode !== 'first_sight' && previewSlot && allPluginsV2.some(p => p.id === previewSlot.primaryMastery)) {
      this.campfirePri = previewSlot.primaryMastery;
    }

    // 1. 与画布八先驱坐标同源的具名 DOM 热区（直接叠于舞台八先驱身上，支持鼠标直选/悬停、Tab/方向键/Enter，兼容动态扩展插件）
    const orderedPlugins = this.getCampfireArcOrder(allPluginsV2);
    const priBox = document.getElementById('campfirePrimaryCards');
    if (priBox) {
      priBox.innerHTML = orderedPlugins.map((plug) => {
        const k = plug.id;
        const on = k === this.campfirePri;
        const v3Prof = (CAMPFIRE_8_PIONEER_PROFILES_V3 as Record<string, any>)[k];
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
      }).join('');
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
      const dualTitle = getDualClassTitle(previewSlot.primaryMastery, previewSlot.secondaryMastery);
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
      rosterCardsEl.innerHTML = slots.length === 0
        ? `<div class="p-3 bg-[#0C0D10] border border-[#24282A] text-[#D8CEB6]/75">当前域尚无先驱档案，请点击下方「创建先驱」。</div>`
        : slots.map((s: any) => {
            const isSelected = s.slotId === (this.campfirePreviewSlotId || ChronicleRuntime?.activeSlotId);
            const isFallen = s.realm === 'hardcore' && Boolean(s.isFallenHardcore);
            const dualT = getDualClassTitle(s.primaryMastery, s.secondaryMastery);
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
                  data-camp-preview-slot="${s.slotId}"
                  class="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div class="flex items-center gap-1.5">
                    <span class="font-bold text-xs truncate">${isSelected ? '◆ ' : isFallen ? '† ' : ''}${s.heroName}</span>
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
                  data-camp-delete-slot="${s.slotId}"
                  class="shrink-0 min-h-[32px] px-2 py-1 text-[11px] border transition ${
                    this.campfireArmedDeleteSlotId === s.slotId
                      ? 'bg-red-800 border-red-300 text-white font-bold'
                      : 'bg-[#1c1010] hover:bg-[#2b1515] border-rose-800/70 text-rose-200'
                  }"
                  title="点击两次确认删除该先驱角色"
                >
                  ${this.campfireArmedDeleteSlotId === s.slotId ? '⚠ 确认删除' : '删除'}
                </button>
              </div>
            `;
          }).join('');
      const confirmEnterBtn = document.getElementById('btnCampfireRosterConfirmEnter') as HTMLButtonElement | null;
      const selObj = slots.find((x: any) => x.slotId === this.campfirePreviewSlotId) || previewSlot;
      if (confirmEnterBtn) {
        const blocked = !selObj || (selObj.realm === 'hardcore' && Boolean(selObj.isFallenHardcore));
        confirmEnterBtn.disabled = blocked;
        confirmEnterBtn.classList.toggle('opacity-40', blocked);
      }
      const delSelBtn = document.getElementById('btnCampfireRosterDeleteSelected') as HTMLButtonElement | null;
      if (delSelBtn) {
        delSelBtn.disabled = !selObj;
        delSelBtn.classList.toggle('opacity-40', !selObj);
        const armedSel = Boolean(selObj && this.campfireArmedDeleteSlotId === selObj.slotId);
        delSelBtn.textContent = armedSel ? `⚠ 确认删除【${selObj.heroName}】` : '删除角色';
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
    const v3PriProf = (CAMPFIRE_8_PIONEER_PROFILES_V3 as Record<string, any>)[this.campfirePri];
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
      routePillsEl.innerHTML = docCodesCamp
        .map((rc) => {
          const dView = priPlugCamp.doctrines[rc];
          const on = rc === this.campfireRoute;
          return `<button type="button" data-camp-route="${rc}" class="min-h-[34px] px-2.5 py-1 text-[11px] border transition ${
            on ? 'ruin-btn-ember font-bold' : 'bg-[#080B10] border-[#24282A] text-[#D8CEB6] hover:border-[#C6A46A]'
          }">${on ? '★ ' : ''}${dView.name}</button>`;
        })
        .join('');
    }
    const activeRouteView = priPlugCamp.doctrines[this.campfireRoute] || priPlugCamp.doctrines.A;
    const quickStartBtn = document.getElementById('btnCampfireQuickStartLv1');
    if (quickStartBtn) quickStartBtn.textContent = `🔥 选择 ${priPlugCamp.name}（${activeRouteView.name}）立即启程`;
    if (st1Btn) st1Btn.textContent = `自定义副专精与模式 ›`;
    if (st1Notice) {
      st1Notice.textContent = this.campfireLastClearedSecMsg || '';
      st1Notice.classList.toggle('hidden', !this.campfireLastClearedSecMsg);
    }

    // 步骤 2：其余七种副专精与 V3 PAIRS.md 56 有序双职预览
    const recommendedSecId = allPluginsV2.find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist';
    const effSecId = (this.campfireSec && this.campfireSec !== this.campfirePri)
      ? this.campfireSec
      : recommendedSecId;
    const secBox = document.getElementById('campfireSecondaryPills');
    if (secBox) {
      secBox.innerHTML = allPluginsV2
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
        }).join('');
    }

    const ksBox = document.getElementById('campfireKeystonePreview');
    if (ksBox) {
      const v3Pair = (
        (CAMPFIRE_8_PIONEER_PROFILES_V3 as Record<string, any>)[this.campfirePri] &&
        (CAMPFIRE_8_PIONEER_PROFILES_V3 as Record<string, any>)[effSecId]
      )
        ? buildCampfireOrderedPairPreviewV3(this.campfirePri as any, effSecId as any)
        : null;
      if (v3Pair && !('ok' in v3Pair && v3Pair.ok === false)) {
        const p = v3Pair as any;
        ksBox.innerHTML = `
          <div class="font-bold text-xs text-[#FFD18A]">双职阶位：${p.dualClassTitle}（主修 ${p.primaryName} · 副修 ${p.secondaryName}）</div>
          <div class="text-xs text-[#D8CEB6]/85">${p.coreMechanicOneLiner}</div>
          <details class="pt-1 text-[11px] text-[#D8CEB6]/70">
            <summary class="cursor-pointer text-[#C6A46A]">展开主副专精点池与元素转化流派预览（完整数值可进游戏查阅【圣典】）</summary>
            <div class="pt-1 space-y-0.5">
              <div>· 主专精上限 ${p.pointPoolsAndThresholdsDetail.primaryMaxHardPoints} 点 / 副专精上限 ${p.pointPoolsAndThresholdsDetail.secondaryMaxHardPoints} 点</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.keystoneUnlockRequirement}</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.transmutationBranchA}</div>
              <div>· ${p.pointPoolsAndThresholdsDetail.transmutationBranchB}</div>
            </div>
          </details>
        `;
      } else {
        const secPlugCamp = getMasteryPluginV2(effSecId);
        ksBox.innerHTML = `<div class="font-bold text-xs text-[#FFD18A]">双职阶位：${getDualClassTitle(this.campfirePri, effSecId)}（主修 ${priPlugCamp.name} · 副修 ${secPlugCamp.name}）</div>`;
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
        ? '专家域：经济与普通域完全隔离；阵亡后角色与随身装备永久冻结封存，仅专家域公共仓保留。'
        : '普通域：共享公共仓库、金币、12类材料、符文、圣杯与配方；角色等级与任务独立。';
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
      st4Card.innerHTML = `
        <div class="font-bold text-sm text-[#FFD18A]">${nmVal.normalizedName || '未命名'} · ${dualT}</div>
        <div class="text-xs text-[#D8CEB6]/85">主专精：${priPlugCamp.name}（${(priPlugCamp.doctrines[this.campfireRoute] || priPlugCamp.doctrines.A).name}） · 副专精：${secPlug.name}</div>
        <div class="text-xs text-[#D8CEB6]/85">规则域：${isHc ? '专家模式（永久死亡已确认 · 独立专家仓库）' : '普通模式（同域角色共享仓库、材料与圣杯）'}</div>
        <div class="text-[11px] text-[#D8CEB6]/65">开局状态：Lv.1 罗格营地启程 · 自带 1 次免费洗点</div>
      `;
    }
  },
  startCampfireLoop() {
    if (this.campfireRaf) cancelAnimationFrame(this.campfireRaf);
    const tickDraw = () => {
      const modal = document.getElementById('campfireHallModal');
      if (!modal || modal.classList.contains('hidden')) return;
      this.campfireRaf = requestAnimationFrame(tickDraw);
      const cvs = document.querySelector<HTMLCanvasElement>('#campfireHallCanvas');
      if (!cvs) return;
      const cDpr = Math.min(2.5, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1));
      const cW = cvs.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 920;
      const cH = cvs.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720) || 480;
      if (cvs.clientWidth > 0 && (cvs.width !== Math.round(cW * cDpr) || cvs.height !== Math.round(cH * cDpr))) {
        cvs.width = Math.round(cW * cDpr);
        cvs.height = Math.round(cH * cDpr);
      }
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(cDpr, 0, 0, cDpr, 0, 0);
      if (typeof StageBridge !== 'undefined') StageBridge.dpr = cDpr;
      if (!this.campfireReducedMotion) this.campfireFrame += 1;
      this.drawCampfireScene(ctx, cW, cH);
    };
    tickDraw();
  },

  drawCampfireScene(ctx, w, h) {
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
      const keys = ['valkyrie_ranger', 'storm_sorcery', 'necrotic_artifice', 'horadric_arcanist', 'primal_druid', 'holy_crusader', 'zealot_penitent', 'shadow_assassin'];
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

    const keys = ['valkyrie_ranger', 'storm_sorcery', 'necrotic_artifice', 'horadric_arcanist', 'primal_druid', 'holy_crusader', 'zealot_penitent', 'shadow_assassin'];
    this.campfireHitBoxes = [];
    const labelsToDraw = [];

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
      if ((Game as any)._crossPageOriginStack?.length > 0 && Game.activeTab === 'codex') {
        crossRetBtn.classList.remove('hidden');
      } else {
        crossRetBtn.classList.add('hidden');
      }
    }
    document.querySelectorAll('.codex-tab-btn').forEach(b => {
      const t = b.getAttribute('data-codex-tab') || '';
      const on = !hasQuery && t === activeTab;
      b.setAttribute('aria-current', on ? 'page' : 'false');
      b.className = on
        ? 'codex-tab-btn w-full text-left px-2.5 py-1.5 rounded bg-[#241c13] border border-[#d5a65c] border-l-2 text-[#e4c99b] font-bold'
        : 'codex-tab-btn w-full text-left px-2.5 py-1.5 rounded bg-transparent border border-transparent text-[#d2c6b4] hover:bg-[#1c1713] hover:text-[#e4c99b]';
    });
  },

  renderCodexView(forceRedraw = false) {
    if (Game.activeTab !== 'codex') return;
    const box = document.getElementById('codexContentContainer');
    if (!box) return;
    const validTabs = ['walkthrough', 'runewords', 'masteries', 'breakpoints', 'mechanics', 'catalog_search', 'class_sets', 'build_master_guide', 'proprietary_systems'];
    if (!validTabs.includes(this.codexTab)) {
      this.codexTab = 'walkthrough';
    }
    this.syncCodexTabButtonsUI();
    if (renderV41MainCodexChapter(this.codexTab, String(this.codexQuery || ''))) return;
    const hasRealHero = Boolean(
      typeof ChronicleRuntime !== 'undefined' &&
      (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0)) &&
      (typeof ChronicleRuntime.hasActiveCharacter !== 'function' || ChronicleRuntime.hasActiveCharacter()) &&
      ChronicleRuntime.getActiveSlot()
    );
    const rawSl = hasRealHero ? ChronicleRuntime.getActiveSlot() : null;
    const sl = rawSl || { heroName: '', level: 1, primaryMastery: 'storm_sorcery', secondaryMastery: 'horadric_arcanist', difficulty: 'normal', hellTormentTier: 0 };
    const clvl = rawSl ? (rawSl.level || 1) : 1;
    const rawQ = String(this.codexQuery || '');
    const q = rawQ.trim().toLowerCase();

    const runeSig = Object.entries((Game.drawer && Game.drawer.runes) || {}).map(([k, v]) => `${k}:${v}`).join(',');
    const renderSig = [
      this.codexTab,
      rawQ,
      this.codexRwFilter,
      this.codexPropSection,
      this.codexSelectedPri,
      this.codexSelectedSec,
      this.codexSelectedDoc,
      this.codexSelectedSecDoc,
      hasRealHero ? `${rawSl.slotId}:${clvl}:${rawSl.unspentStats || 0}:${rawSl.unspentSkills || 0}` : 'NO_HERO',
      Game.bag.length,
      Game.stash.length,
      runeSig,
    ].join('||');
    if (!forceRedraw && this._lastCodexRenderSig === renderSig && box.innerHTML.length > 0) {
      return;
    }
    this._lastCodexRenderSig = renderSig;

    // 若输入了全局搜索词，直接跨章节智能汇总匹配项
    if (q.length > 0) {
      box.innerHTML = this.renderCodexGlobalSearchHtml(q, clvl);
      return;
    }

    if (this.codexTab === 'walkthrough') {
      const stages = [
        {
          range: [1, 35],
          title: '阶段一：普通拓荒 (Lv.1 – Lv.35 · 0全抗惩罚) · 初级符语与首通晋阶',
          zones: '普通难度 D1~D15（D2 遗忘高塔女伯爵掉 1#~11# 符文 · D15 讨伐巴尔并安全入库解锁噩梦）',
          goal: '收集 2 孔非魔法底材刷女伯爵做初级符文之语（隐秘 / 知识头 / 韵律盾 / 冰裂）；主专精投入 10 硬点开启 L/R 互斥节点；击败普通 D15 巴尔并安全回营入库晋升噩梦难度。'
        },
        {
          range: [36, 70],
          title: '阶段二：噩梦成型 (Lv.36 – Lv.70 · -20全抗惩罚) · 手工橙装、套装与随从协同',
          zones: '噩梦难度 D1~D15（最高掉 22# 符文 · 首幕入库可选转伤珠 · D15 通关入库解锁地狱）',
          goal: '结合噩梦符语与十项手工橙装配方（如元素手套 40% 物转冰/火/电/毒）补齐流派机制；副专精投入 ≥6 硬点唤醒双职有序基石，签约四章随从并通关噩梦 D15。'
        },
        {
          range: [71, 92],
          title: '阶段三：地狱破免 (Lv.71 – Lv.92 · -40全抗惩罚) · 破免护符与苦痛 WT 阶梯',
          zones: '地狱难度 D1~D15 / 每有效小时轮替恐怖地带（产出破免超大板、恐惧之钥与世界石）',
          goal: '获取对应元素【破免超大护身符】置入 10×4 护符区破除 110 免疫至 95（自身同系抗性 -40）；追猎 ilvl≥80 天然 ★T0 超越词缀与特绿 MI，逐档击败 D15 解锁 WT1 → WT2 → WT3。'
        },
        {
          range: [93, 99],
          title: '阶段四：终局登顶 (Lv.93 – Lv.99) · 三大终局挑战与 397 圣杯圆满',
          zones: '地表超级暗黑（1世界石） / 红门三魔神连战（3钥） / 绝望巅峰死神（WT2+ 3世界石）',
          goal: '利用星核结晶完成每物单次 T2→T1 升档，审慎执行终局腐化封印（30%全抗+8 / 20%+1合法孔 / 20%血上限-5%），讨伐三大终局挑战收集限定圣物，达成永恒圣杯全齐。'
        }
      ];
      const escapedHeroName = String(rawSl?.heroName || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
      box.innerHTML = `
        <div class="space-y-2.5 text-xs">
          <div class="p-3 bg-[#17130f] border border-[#4f3f29] text-[#e3cfa8] flex flex-wrap items-center justify-between gap-2">
            <span>${
              hasRealHero
                ? `当前出战先驱：<strong>Lv.${clvl} ${escapedHeroName}</strong>（系统已按等级高亮对应推荐阶段）`
                : '新手指南 · <strong>尚未创建角色（静态查阅模式 · 推荐从第一阶段 Lv.1–35 阅读）</strong>'
            }</span>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-codex-jump="proprietary_systems" class="ruin-btn px-2.5 py-1 text-[11px] font-semibold text-cyan-200 border-cyan-600/60">📖 阅读特有构建百科 (共鸣/解锁/谐振/升华) →</button>
              <button type="button" data-codex-jump="runewords" class="ruin-btn-ember px-2.5 py-1 text-[11px] font-semibold">查看我当前能做的符文之语 →</button>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${stages.map((s, idx) => {
              const isHere = hasRealHero && clvl >= s.range[0] && clvl <= s.range[1];
              const isNoviceRec = !hasRealHero && idx === 0;
              return `
                <div class="p-3.5 bg-[#15110e] border ${isHere || isNoviceRec ? 'border-[#d5a65c] bg-[#1c1713]' : 'border-[#403427]'} space-y-1.5 rounded">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-[#e4c99b]">${s.title}</span>
                    ${isHere ? '<span class="px-2 py-0.5 text-[10px] mono-num bg-[#7a561c] text-[#fff6db] font-bold shrink-0">★ 当前阶段</span>' : isNoviceRec ? '<span class="px-2 py-0.5 text-[10px] mono-num bg-[#2b2114] border border-[#80623b] text-[#e4c99b] font-bold shrink-0">新手推荐</span>' : ''}
                  </div>
                  <div class="text-[11px] mono-num text-[#b89f74]">推荐刷宝区：${s.zones}</div>
                  <p class="text-[#a89b88] leading-relaxed">${s.goal}</p>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (this.codexTab === 'runewords') {
      box.innerHTML = this.renderCodexRunewordsHtml('');
    } else if (this.codexTab === 'masteries') {
      const pri = this.codexSelectedPri || sl.primaryMastery;
      const sec = (!this.codexSelectedSec || this.codexSelectedSec === pri) ? (Object.keys(MASTERY_DEFS).find(k => k !== pri) || 'horadric_arcanist') : this.codexSelectedSec;
      const doc = this.codexSelectedDoc || (sl.charBuild?.doctrine || 'A');
      const secDoc = this.codexSelectedSecDoc || (sl.charBuild?.secDoctrine || 'A');
      const docMap = MASTERY_DOCTRINES[pri];
      const secSpecA = getSecondaryDoctrineSpec(sec, 'A');
      const secSpecB = getSecondaryDoctrineSpec(sec, 'B');
      const dyn = buildDynamicDualMasteryGuide(pri, sec, doc, secDoc);
      const rGuide = (this.ROUTE_DAMAGE_GUIDE[pri] || this.ROUTE_DAMAGE_GUIDE.storm_sorcery)[doc];
      const secGuidePair = ((this.SEC_ROUTE_DAMAGE_GUIDE[sec] || this.SEC_ROUTE_DAMAGE_GUIDE.horadric_arcanist)[secDoc]) || ['✦ 跨界协同', 'border-amber-500/60 text-amber-200'];
      const aoeIdx = doc === 'B' ? 4 : 2;
      const sinIdx = doc === 'B' ? 5 : 3;
      const fmtNodeBadge = (nodeIdx) => {
        const [lbl, cls] = this.getPrimarySkillDamageBadge(pri, nodeIdx, doc);
        return `<span class="px-1.5 py-0.5 text-[10px] border ${cls}">${lbl}</span>`;
      };
      box.innerHTML = `
        <div class="space-y-3 text-xs">
          <div class="p-3 bg-[#13100d] border border-[#352b20] space-y-2">
            <div class="grid grid-cols-1 sm:grid-cols-[128px_1fr] items-center gap-1.5">
              <span class="text-[#cbb692] font-semibold">主专精修会 (65%)：</span>
              <div class="flex flex-wrap items-center gap-1.5">
                ${Object.entries(MASTERY_DEFS).map(([k, d]) => `<button type="button" data-codex-pri="${k}" class="${k === pri ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1">${d.name}</button>`).join('')}
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-[128px_1fr] items-center gap-1.5">
              <span class="text-[#d8be8c] font-semibold">主修流派分支：</span>
              <div class="flex flex-wrap items-center gap-1.5">
                ${['A', 'B'].map(c => `<button type="button" data-codex-doc="${c}" class="${c === doc ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1">${docMap[c].title} (${docMap[c].tag})</button>`).join('')}
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-[128px_1fr] items-center gap-1.5">
              <span class="text-[#b8a586] font-semibold">副专精修会 (35%)：</span>
              <div class="flex flex-wrap items-center gap-1.5">
                ${Object.entries(MASTERY_DEFS).filter(([k]) => k !== pri).map(([k, d]) => `<button type="button" data-codex-sec="${k}" class="${k === sec ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1">副: ${d.name}</button>`).join('')}
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-[128px_1fr] items-center gap-1.5">
              <span class="text-[#a89b88] font-semibold">副修支援倾向：</span>
              <div class="flex flex-wrap items-center gap-1.5">
                ${[['A', secSpecA], ['B', secSpecB]].map(([c, sp]) => `<button type="button" data-codex-secdoc="${c}" class="${c === secDoc ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1">${sp.title} (${sp.tag})</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div class="lg:col-span-6 p-3.5 bg-[#12100e] border border-[#332a20] flex flex-col justify-between space-y-2">
              <div class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <div class="text-sm font-bold text-[#ead7b7]">【${getDualClassTitle(pri, sec)}】· ${MASTERY_DEFS[pri].name}(${MASTERY_DEFS[pri].genderSign}) [${docMap[doc].title}] × 辅修${MASTERY_DEFS[sec].name}</div>
                  <span class="px-2 py-0.5 text-[10px] font-bold border ${rGuide.cls}">${rGuide.dmgTag} · ${rGuide.pattern}</span>
                </div>
                <div class="text-[11px] text-[#cbb489] leading-relaxed">复合破格特权：${dyn.combinedPriv}</div>
                <div class="text-[11px] text-[#a9c3b0] bg-[#0e1411] border border-[#24382c] px-2.5 py-1.5">${rGuide.scaling}</div>
              </div>
              <div class="space-y-1.5 text-[11px] text-[#a89b88] pt-2 border-t border-[#241e18]">
                <div>· <strong>[主·机制I] ${dyn.util0Sk.name}</strong> ${fmtNodeBadge(0)}：${dyn.util0Sk.gambit}</div>
                <div>· <strong>[主·机制II] ${dyn.util1Sk.name}</strong> ${fmtNodeBadge(1)}：${dyn.util1Sk.gambit}</div>
                <div>· <strong>[主·${doc}${dyn.isDualAoe ? '高频范围' : '群攻'}] ${dyn.aoeName}</strong> ${fmtNodeBadge(aoeIdx)}：${dyn.aoeSk.gambit}</div>
                <div>· <strong>[主·${doc}${dyn.isDualAoe ? '周期范围阵' : '攻坚终结'}] ${dyn.sinName}</strong> ${fmtNodeBadge(sinIdx)}：${dyn.sinSk.gambit}</div>
                <div class="text-[#f3d58d]">· <strong>[副·${secDoc}倾向跨界技] ${dyn.crossSk.name}</strong> <span class="px-1.5 py-0.5 text-[10px] border bg-[#141210] ${secGuidePair[1]}">${secGuidePair[0]}</span>：${dyn.crossSk.desc}</div>
              </div>
            </div>
            <div class="lg:col-span-6 p-3.5 bg-[#12100e] border border-[#4a3b27] flex flex-col justify-between space-y-2">
              <div class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-sm font-bold text-[#e8ca88]">65% 主修 / 35% 副修 蜕变基石：${dyn.ks.name}</div>
                  <span class="px-2 py-0.5 text-[10px] mono-num bg-[#1e1810] border border-[#524028] text-[#dfc48c]">主修无上限 · 副修24点池(6点觉醒/18点显化)</span>
                </div>
                <p class="text-[#cfc1ab] leading-relaxed">${dyn.ks.desc}</p>
                <div class="p-2.5 bg-[#0e0c0a] border border-[#2a2219] text-[11px] text-[#b9aa94]">
                  <strong class="text-[#e8ca88]">18点二阶战场显化（${dyn.secDocSpec.manifestTitle}）：</strong>${dyn.secDocSpec.manifestDesc}
                </div>
                ${(() => {
                  const codexRes = this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, 24);
                  const pTblC = this.PRI_DOCTRINE_SYNERGY[pri] || this.PRI_DOCTRINE_SYNERGY.storm_sorcery;
                  const pRowC = pTblC[doc] || pTblC.A;
                  return `
                    <div class="p-2.5 bg-[#0d1210] border ${codexRes.isSameType ? 'border-amber-600/60' : 'border-teal-600/60'} text-[11px] space-y-1">
                      <div class="flex flex-wrap items-center justify-between gap-1">
                        <span class="px-1.5 py-0.2 rounded border text-[10px] font-bold ${codexRes.badgeCls}">${codexRes.title} [满24点预览]</span>
                        <span class="text-[10px] mono-num text-[#b8a890]">本系4技硬点互协: 伙伴+${(pRowC[1]*2000).toFixed(0)}%~+${(pRowC[3]*2000).toFixed(0)}% · 机制双技+38%</span>
                      </div>
                      <div class="text-[#dfd1b8] leading-snug">${codexRes.summary}</div>
                      <div class="text-[10px] text-[#9b907e] leading-snug">⚖ ${codexRes.balanceRule}</div>
                    </div>
                  `;
                })()}
              </div>
              <div class="pt-2 border-t border-[#262019] space-y-1.5 text-[11px] text-[#a99b87]">
                <div><strong class="text-[#d8c39e]">动态 10 槽毕业配装（随路线与副专精联动）：</strong>${dyn.dynamicBis}</div>
                <div><strong class="text-[#d8c39e]">推荐 Gambit 战术链：</strong><span class="mono-num text-[#cbb48c]">${dyn.dynamicGambit}</span></div>
              </div>
            </div>
          </div>

          ${(() => {
            const isMyCombo = Boolean(sl && sl.primaryMastery === pri && sl.secondaryMastery === sec);
            const ap = buildDualMasteryAllocationPlan(pri, sec, doc, secDoc, isMyCombo ? sl : null);
            const myPools = (sl && typeof this.getPointPools === 'function') ? this.getPointPools(sl) : { unspentStat: 0, unspentSkill: 0 };
            const myDualName = sl ? getDualClassTitle(sl.primaryMastery, sl.secondaryMastery) : '';
            return `
              <div class="p-3.5 bg-[#13100c] border border-[#614c2d] space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2418] pb-2">
                  <div class="space-y-0.5">
                    <div class="text-sm font-bold text-[#ffe39c]">📐 【${getDualClassTitle(pri, sec)}】（主${MASTERY_DEFS[pri].short}${doc} × 辅${MASTERY_DEFS[sec].short}${secDoc}）专属四维属性 &amp; 65/35 技能加点蓝图</div>
                    <div class="text-[11px] text-[#cbb692]">推荐构筑定式：<strong class="text-amber-300">${ap.archetypeTitle}</strong> <span class="mono-num text-[#a89880]">(${ap.shortSummary})</span></div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 mono-num text-[11px]">
                    ${isMyCombo ? `
                      <span class="px-2 py-1 bg-[#22190e] border border-[#6e5227] text-[#f3d893]">当前角色可用: <strong>+${myPools.unspentStat}</strong>属性 / <strong>+${myPools.unspentSkill}</strong>技能</span>
                      <button type="button" data-codex-apply-plan="all" data-plan-doc="${doc}" data-plan-secdoc="${secDoc}" class="ruin-btn-ember px-2.5 py-1 font-bold text-[#fef08a]" title="将当前可用属性点与技能点按此双职蓝图自动分配（若主/副修尚未投点则自动切至当前检视的${doc}/${secDoc}路线）">★ 一键套用加点 (属性+技能)</button>
                      <button type="button" data-codex-apply-plan="stat" data-plan-doc="${doc}" data-plan-secdoc="${secDoc}" class="ruin-btn px-2 py-1 text-[#fcd34d]" title="仅按此双职方案分配剩余四维属性点">仅配四维</button>
                      <button type="button" data-codex-goto-char="1" class="ruin-btn px-2 py-1 text-[#d4a373]">角色页/洗点 [C] →</button>
                    ` : `
                      <span class="px-2 py-1 bg-[#181410] border border-[#3a2f22] text-[#a89880]">当前出战为【${myDualName}】</span>
                      <button type="button" data-codex-sync-my-hero="1" class="ruin-btn-ember px-2.5 py-1 font-semibold">定位回我当前角色【${myDualName}】并一键配点 →</button>
                    `}
                  </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  <div class="lg:col-span-6 space-y-2">
                    <div class="text-xs font-bold text-[#ebd5a7]">◈ 四维属性目标阈值与专精收益拆解 <span class="text-[10px] font-normal text-[#9c8e7a]">(底值 力25/敏25/体30/精25 · 含装备与任务加成达标即可)</span></div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div class="p-2.5 bg-[#0e0c0a] border border-[#33281c] space-y-1">
                        <div class="flex items-center justify-between"><span class="font-bold text-amber-300">⚔ 力量 STR</span><span class="px-1.5 py-0.2 mono-num text-[11px] bg-amber-950/80 border border-amber-600/60 text-amber-200 font-bold">${ap.strTargetLabel}</span></div>
                        <p class="text-[11px] text-[#b5a690] leading-snug">${ap.strReason}</p>
                      </div>
                      <div class="p-2.5 bg-[#0e0c0a] border border-[#33281c] space-y-1">
                        <div class="flex items-center justify-between"><span class="font-bold text-cyan-300">🗡 敏捷 DEX</span><span class="px-1.5 py-0.2 mono-num text-[11px] bg-cyan-950/80 border border-cyan-600/60 text-cyan-200 font-bold">${ap.dexTargetLabel}</span></div>
                        <p class="text-[11px] text-[#b5a690] leading-snug">${ap.dexReason}</p>
                      </div>
                      <div class="p-2.5 bg-[#0e0c0a] border border-[#33281c] space-y-1">
                        <div class="flex items-center justify-between"><span class="font-bold text-rose-300">❤ 体力 VIT</span><span class="px-1.5 py-0.2 mono-num text-[11px] bg-rose-950/80 border border-rose-600/60 text-rose-200 font-bold">${ap.vitTargetLabel}</span></div>
                        <p class="text-[11px] text-[#b5a690] leading-snug">${ap.vitReason}</p>
                      </div>
                      <div class="p-2.5 bg-[#0e0c0a] border border-[#33281c] space-y-1">
                        <div class="flex items-center justify-between"><span class="font-bold text-purple-300">🔮 精力 ENE</span><span class="px-1.5 py-0.2 mono-num text-[11px] bg-purple-950/80 border border-purple-600/60 text-purple-200 font-bold">${ap.eneTargetLabel}</span></div>
                        <p class="text-[11px] text-[#b5a690] leading-snug">${ap.eneReason}</p>
                      </div>
                    </div>
                    <div class="p-2.5 bg-[#0d120f] border border-[#284232] text-[11px] text-[#bfe3ca] space-y-1">
                      ${ap.comboSynergyNotes.map(n => `<div>${n}</div>`).join('')}
                    </div>
                  </div>

                  <div class="lg:col-span-6 flex flex-col justify-between space-y-2">
                    <div class="space-y-2">
                      <div class="text-xs font-bold text-[#ebd5a7]">🌳 65% 主修 (80点) + 35% 副修 (24点) 满级技能硬点配比 <span class="text-[10px] font-normal text-[#9c8e7a]">(亲手投入硬点触发协同增伤)</span></div>
                      <div class="p-2.5 bg-[#0e0c0a] border border-[#33281c] space-y-1.5">
                        <div class="flex items-center justify-between text-[11px]">
                          <span class="font-bold text-[#e8cf9c]">主专精【${docMap[doc].title}】4 参战槽目标</span>
                          <span class="mono-num text-[10px] text-amber-300">非当前路线2槽保持 0 点</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mono-num text-[11px]">
                          ${ap.priNodeLabels.map(pn => `
                            <div class="px-2 py-1 bg-[#16130f] border border-[#2c241b] flex items-center justify-between gap-1">
                              <span class="truncate text-[#dfd1b8]">[${pn.role}] ${pn.name}</span>
                              <span class="text-amber-300 font-bold shrink-0">${pn.target}/20</span>
                            </div>
                          `).join('')}
                        </div>
                      </div>

                      <div class="p-2.5 bg-[#0e0c0a] border border-[#3f3220] space-y-1.5">
                        <div class="flex items-center justify-between text-[11px]">
                          <span class="font-bold text-[#e8cf9c]">副专精【${dyn.secDocSpec.title}】24 点封顶黄金拆解</span>
                          <span class="mono-num text-[10px] text-emerald-300">6点觉醒圣契 · 18点降临显化</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mono-num text-[11px]">
                          ${ap.secNodeLabels.map(sn => `
                            <div class="px-2 py-1 bg-[#16130f] border ${sn.isCross ? 'border-amber-600/60' : 'border-[#2c241b]'} flex items-center justify-between gap-1">
                              <span class="truncate ${sn.isCross ? 'text-[#f5d88e] font-semibold' : 'text-[#cfc0a8]'}">${sn.name}</span>
                              <span class="${sn.target > 0 ? 'text-emerald-300 font-bold' : 'text-stone-500'} shrink-0">${sn.target}/12${sn.isCross ? ` (实战Lv.${sn.target + 3})` : ''}</span>
                            </div>
                          `).join('')}
                        </div>
                        <div class="text-[11px] text-[#b8a78e] leading-snug">· <strong>配比依据</strong>：${ap.secRationale}。</div>
                      </div>
                    </div>

                    <div class="p-2.5 bg-[#16120d] border border-[#4a3a24] text-[11px] text-[#d6c5a9] leading-relaxed">
                      <strong class="text-[#ffe39c]">📈 升级投点先后顺序（Lv.1 → Lv.99）</strong>：① <strong>开荒起手(Lv.1~15)</strong> 主修4参战技各点1级，随即优先将<strong>副修凑满 6 点</strong>(跨界技1+核心被动5)第一时间激活 1.12× 双职基石 → ② <strong>中期成型(Lv.16~56)</strong> 集中点满主修<strong>双主攻 20+20</strong> → ③ <strong>显化质变(Lv.57~75)</strong> 副修补至 <strong>18 点召唤二阶显化</strong>并灌满 24 点 → ④ <strong>终局大成(Lv.76~99)</strong> 补满主修前 2 个机制槽(享 +38% 硬点互协与满额破抗/护盾)。
                    </div>
                  </div>
                </div>
              </div>
            `;
          })()}

          <!-- v58 对齐修正：8×8 主副非对称（A+B ≠ B+A）56 双职阶位全景速查矩阵（横行=65%主修 · 纵列=35%辅修 · 等宽列网格严格对齐） -->
          <div class="p-3.5 bg-[#110f0c] border border-[#352b20] space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-xs text-[#ebd5a7]">🏛 56 种主副非对称（A+B ≠ B+A）双职晋升阶位 8×8 全景速查矩阵 <span class="text-[11px] font-normal text-[#b5a58d]">（横行 = 65% 主专精修会 · 纵列 = 35% 副专精修会 · 点击任意格即刻切换详情）</span></div>
              <span class="text-[10px] mono-num text-[#e6c88a]">当前检视：【${getDualClassTitle(pri, sec)}】（主：${MASTERY_DEFS[pri].short} 65% × 辅：${MASTERY_DEFS[sec].short} 35%）</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[940px] table-fixed border-collapse text-[11px]">
                <colgroup>
                  <col class="w-[136px]" />
                  ${Object.keys(MASTERY_DEFS).map(() => `<col class="w-[102px]" />`).join('')}
                </colgroup>
                <thead>
                  <tr class="bg-[#191510] text-[#cbb692] border-b border-[#33291e]">
                    <th class="px-2 py-1.5 text-left align-middle border border-[#292118] whitespace-nowrap">主修 65% ＼ 辅修 35%</th>
                    ${Object.entries(MASTERY_DEFS).map(([, d]) => `<th class="px-1.5 py-1.5 text-center align-middle border border-[#292118] whitespace-nowrap">辅 · ${d.short}<span class="text-[9px] opacity-75 ml-0.5">${d.genderSign}</span></th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${Object.entries(MASTERY_DEFS).map(([rk, rd]) => `
                    <tr>
                      <td class="px-2 py-1.5 font-bold align-middle bg-[#17130f] border border-[#292118] text-[#ebd8b5] whitespace-nowrap">
                        <div class="leading-tight">${rd.name}</div>
                        <div class="text-[9px] font-normal text-[#a5957e] mono-num">${rd.genderSign}${rd.gender} · 主修 65%</div>
                      </td>
                      ${Object.entries(MASTERY_DEFS).map(([ck]) => {
                        if (rk === ck) {
                          return `<td class="p-1.5 text-center align-middle bg-[#0c0a09] border border-[#221b14] text-[#5c5246] mono-num">— 同修 —</td>`;
                        }
                        const activeCell = rk === pri && ck === sec;
                        const dt = getDualClassTitle(rk, ck);
                        const ksCell = getKeystoneInfo(rk, ck);
                        return `<td class="p-1.5 align-middle border border-[#292118] ${activeCell ? 'bg-[#2e2211] ring-1 ring-inset ring-[#e6b94f]' : 'bg-[#13100d] hover:bg-[#1e1812]'} transition">
                          <button type="button" data-codex-pair="${rk}+${ck}" class="w-full text-center leading-snug" title="${dt} — ${ksCell.name}：${ksCell.desc}">
                            <div class="font-bold ${activeCell ? 'text-[#ffe39c]' : 'text-[#e2cca0]'} truncate">${dt}</div>
                            <div class="text-[9px] text-[#9c8e7a] truncate">${ksCell.name.replace(/[【】]/g, '')}</div>
                          </button>
                        </td>`;
                      }).join('')}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else if (this.codexTab === 'class_sets') {
      const ownedSetMap = new Set(getAllOwnedItems().filter(e => e.item.quality === 'set' && e.item.identified).map(e => e.item.setItemId));
      const heroActiveSlots = ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots', 'ring', 'ring_2'];
      const equippedSetMap = new Set(heroActiveSlots.map(sk => Game.equipped[sk]).filter(it => it && it.identified && !it.ethBroken && it.quality === 'set').map(it => it.setItemId));
      const isPix = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
      const imgStyle = isPix ? 'image-rendering:pixelated;' : '';
      box.innerHTML = `
        <div class="space-y-3 text-xs">
          <div class="p-3 bg-[#111913] border border-[#2f5d38] text-[#c7e6ce] flex flex-wrap items-center justify-between gap-2">
            <span>✦ <strong>十三套绿装与跨系双职契约全书（8大职业主套 + 5套双职2件契约套 · 共 13 套 53 件）</strong>：佩戴暗金【赫拉迪姆皇家华戒】（套装需求-1，最低2件生效）即可实现<strong>「2件双职契约套 + (N-1)件职业主套 = 双满套金光圣环同屏激活」</strong>，并腾出关键神兵槽穿戴暗金/符语/五幕魔神特绿(MI)！</span>
            <span class="mono-num text-emerald-300 font-bold">当前已持有 ${ownedSetMap.size} / ${SET_ITEMS.length} 件</span>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
            ${Object.values(SET_FAMILIES).map(fam => {
              const pieces = SET_ITEMS.filter(si => si.setId === fam.id);
              const eqCnt = pieces.filter(p => equippedSetMap.has(p.id)).length;
              const hasGrandeurCodex = ['ring', 'ring_2', 'amulet'].some(sk => Game.equipped?.[sk]?.identified && (Game.equipped[sk]?.modifiers || []).some(m => m.stat === 'set_req_reduce' && m.value > 0));
              const effEqCnt = (eqCnt >= 2 && hasGrandeurCodex) ? (eqCnt + 1) : eqCnt;
              const ownCnt = pieces.filter(p => ownedSetMap.has(p.id)).length;
              const mName = (fam.mastery && typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[fam.mastery]) ? MASTERY_DEFS[fam.mastery].name : '跨系通用';
              return `<div class="p-3.5 bg-[#111512] border ${effEqCnt >= fam.fullPieces ? 'border-amber-400 shadow-lg' : 'border-[#27422c]'} space-y-2">
                <div class="flex items-center justify-between gap-2 border-b border-[#203324] pb-1.5">
                  <div>
                    <div class="font-bold text-sm q-set">${fam.name}</div>
                    <div class="text-[11px] text-[#9ab59f]">本命专精：<strong class="text-amber-200">${mName}</strong> (A/B 双流派兼容)</div>
                  </div>
                  <span class="px-2 py-0.5 mono-num text-[10px] border ${effEqCnt >= fam.fullPieces ? 'bg-amber-950 border-amber-400 text-amber-200 font-bold' : 'bg-[#152418] border-[#35633e] text-emerald-200'}">满套门槛 ${fam.fullPieces}件 (已穿 ${eqCnt}${eqCnt >= 2 && hasGrandeurCodex ? '+1👑' : ''} · 候选库藏 ${ownCnt}/${pieces.length})</span>
                </div>
                <div class="space-y-1.5">
                  ${pieces.map(p => {
                    const ic = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ baseId: p.baseId }) : '';
                    const isEq = equippedSetMap.has(p.id);
                    const isOwn = ownedSetMap.has(p.id);
                    return `<div class="p-2 bg-[#0c100d] border ${isEq ? 'border-emerald-400/80' : 'border-[#1d2b20]'} flex items-start gap-2">
                      ${ic ? `<img src="${ic}" alt="" class="w-7 h-7 rounded bg-black/80 border border-emerald-800/60 p-0.5 object-contain shrink-0 mt-0.5" style="${imgStyle}" />` : ''}
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-1">
                          <span class="font-bold q-set truncate">${p.name} <span class="text-[10px] text-stone-400 font-normal">(${BASES[p.baseId]?.name.split(' ')[0] || p.baseId})</span></span>
                          <span class="text-[10px] mono-num shrink-0 ${isEq ? 'text-amber-300 font-bold' : (isOwn ? 'text-emerald-300' : 'text-stone-500')}">${isEq ? '★穿戴中' : (isOwn ? '✓已拥有' : '待收集')}</span>
                        </div>
                        <div class="text-[11px] mono-num text-[#9bc7a4]">${p.mods.map(([st, v]) => formatStatLine(st, v)).join(' · ')}</div>
                        ${p.partialMods.length > 0 ? `<div class="text-[10px] mono-num text-emerald-400/90">${p.partialMods.map(pm => pm.label).join(' | ')}</div>` : ''}
                      </div>
                    </div>`;
                  }).join('')}
                </div>
                <div class="pt-1 border-t border-[#203324] space-y-0.5 mono-num text-[11px]">
                  ${fam.tiers.map(t => `<div class="${t.isFullAura ? 'text-amber-300 font-bold' : 'text-[#8ab893]'}">${t.label}</div>`).join('')}${fam.adaptiveFull ? `<div class="text-sky-300">${fam.adaptiveFull.A.label}</div><div class="text-orange-300">${fam.adaptiveFull.B.label}</div>` : ''}
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>
      `;
    } else if (this.codexTab === 'build_master_guide') {
      box.innerHTML = this.renderCodexBuildMasterGuideHtml(sl, clvl);
    } else if (this.codexTab === 'proprietary_systems') {
      box.innerHTML = this.renderCodexProprietarySystemsHtml(sl, clvl);
    } else if (this.codexTab === 'breakpoints') {
      const st = getHeroAggregatedStats();
      const mercSt = getMercAggregatedStats();
      const fcr = Math.round(st.faster_cast_rate || 0);
      const ias = Math.round(st.increased_attack_speed || 0);
      const fhr = Math.round(st.faster_hit_recovery || 0);
      const cbf = (st.cannot_be_frozen || 0) > 0;
      const activePri = sl?.primaryMastery || 'storm_sorcery';
      const activeKit = getActiveMasteryKit();
      const activeDoc = activeKit.doctrine || 'A';
      const curActF = calcMasteryActionFrames('chain_light', st);

      // 全部 8 职业 16 流派的 6 套双曲线 EIAS/EFCR 速度断点表（与 calcMasteryActionFrames 100% 同源，含神域巅峰追梦帧！）
      const hasFanatCodex = Boolean(st.fanaticism_active || (st.fanaticism_aura_lvl || 0) > 0);
      const bowHybridScore = calcBowSpeedScore(ias, fcr, hasFanatCodex);
      const martialHybridScore = calcMartialSpeedScore(ias, fcr, Boolean(activeKit.isTrapRanged), hasFanatCodex);

      const speedTables = [
        {
          id: 'sorc_light',
          match: activePri === 'storm_sorcery' && activeDoc !== 'B',
          title: '① 元素法师（路线A·电弧风暴）独立闪电施法表',
          statName: '快速施法 FCR',
          curVal: fcr,
          unitHint: '无免费裸装 FCR · 260% 解锁 ★10帧雷神巅峰档',
          gearAdvice: '精神剑/盾(+25~35%)、蛇皮甲(+30%)、法师之拳(+20%)、格里风(+25%)、蜘蛛之网(+20%)、Lv.93 2/20施法橙链(+20%)；中期卡 117% (12帧)，后期冲 194% (11帧)，瓦尔腐化满配追梦 260% (★10帧)！',
          tiers: [[0,19],[7,18],[15,17],[23,16],[35,15],[52,14],[78,13],[117,12],[194,11],[260,10]]
        },
        {
          id: 'std_caster',
          match: (activePri === 'storm_sorcery' && activeDoc === 'B') || activePri === 'necrotic_artifice' || activePri === 'horadric_arcanist',
          title: '② 凛冬陨火女巫(B) / 死灵法师(A&B) / 星界术士(A&B) 标准法系表',
          statName: '快速施法 FCR',
          curVal: fcr,
          unitHint: activePri === 'horadric_arcanist' ? (activeDoc === 'B' ? '吃 FCR（路线B奇点熔炉 ≥75° 沸腾加速 1 帧，满 80° 引爆超新星！）' : '吃 FCR（路线A星轨棱镜恒温 [58..88] 常驻再减 2 帧，最低 7 帧！）') : '每 +1% FCR = +1 点进度',
          gearAdvice: '双精神(+55~70% FCR)、橡树之心(+40%)、法师之拳(+20%)、蛇皮甲(+30%)、蜘蛛之网(+20%)；开荒卡 63% (9帧)，中期卡 105% (8帧)，终局极限追梦 200% (★7帧)！',
          tiers: [[0,13],[9,12],[20,11],[37,10],[63,9],[105,8],[200,7]]
        },
        {
          id: 'druid_caster',
          match: activePri === 'primal_druid' && activeDoc !== 'B',
          title: '③ 荒野德鲁伊（路线A·极地风火元素德）人形态施法表',
          statName: '快速施法 FCR',
          curVal: fcr,
          unitHint: '99% 黄金档 → 163% 大师档 → ★225% 7帧万兽天灾档',
          gearAdvice: '橡树之心(+40%) + 精神盾(+35%) + 法师之拳(+20%) + 蜘蛛之网(+20%) 稳站 99% (9帧)；换 2/20 头环+2/20 橙链冲 163% (8帧)，满腐化极限追梦 225% (★7帧)！',
          tiers: [[0,13],[20,12],[46,11],[68,10],[99,9],[163,8],[225,7]]
        },
        {
          id: 'pala_fcr',
          match: activePri === 'holy_crusader' && activeDoc !== 'B',
          title: '④ 圣辉骑士（路线A·撒卡兰姆祝锤）神圣施法表',
          statName: '快速施法 FCR',
          curVal: fcr,
          unitHint: '75% 成型档 → 125% 经典档 → ★185% 8帧撒卡兰姆神域档',
          gearAdvice: '橡树之心(+40%) + 精神圣盾(+35%) + 法师之拳(+20%) + 蜘蛛之网(+20%) + 10%戒 = 125% (9帧)；搭配 2/20 头环+2/20 橙链+FCR腐化可冲击 185% (★8帧)！',
          tiers: [[0,15],[9,14],[18,13],[30,12],[48,11],[75,10],[125,9],[185,8]]
        },
        {
          id: 'ranger_bow_jav',
          match: activePri === 'valkyrie_ranger',
          title: '⑤ 逐风游侠（路线A风之力弓 / 路线B泰坦雷霆标枪）双曲线 EIAS 投射表',
          statName: '双曲线有效射速 EIAS (floor(150×IAS/(IAS+150)) + 狂热直加成)',
          curVal: bowHybridScore,
          unitHint: '受双曲线边际递减约束 · 【信心】狂热灵气额外直加 +14 EIAS！',
          gearAdvice: '88级起步装约 80% IAS (8帧)；大君(+20%)+安置手(+20%)+裂隙箭袋(+20%)+红白狂热宝珠凑 ~140% IAS 进 7 帧；搭配【信心】狂热佣兵+满速腐化冲击 96 EIAS (★6帧神域极速)！',
          tiers: [[0,11],[16,10],[33,9],[52,8],[72,7],[96,6]]
        },
        {
          id: 'martial_trap',
          match: activePri === 'zealot_penitent' || activePri === 'shadow_assassin' || (activePri === 'holy_crusader' && activeDoc === 'B') || (activePri === 'primal_druid' && activeDoc === 'B'),
          title: '⑥ 苦修蛮(A&B) / 圣堂剑盾(B) / 刺客哨卫与武学(A&B) / 狼熊变形(B) 双曲线 EIAS 武技表',
          statName: '双曲线有效武技速 EIAS (主吃 IAS 双曲线 + FCR 协同 + 狂热直加)',
          curVal: martialHybridScore,
          unitHint: '告别线性乘算秒满档 · 【信心】/狂热铁魔额外直加 +14 EIAS！',
          gearAdvice: '悔恨(+38%)+安置手(+20%) 起步约 9~8 帧；补背信(+45%)/大君(+20%)/15IAS宝珠达 ~150% IAS 进 7 帧；终局配合狂热灵气与瓦尔攻速腐化冲击 98 EIAS (★6帧神域极速)！',
          tiers: [[0,12],[10,11],[21,10],[37,9],[55,8],[75,7],[98,6]]
        }
      ];

      const mySpdTb = speedTables.find(t => t.match) || speedTables[0];
      let myTierIdx = 0;
      mySpdTb.tiers.forEach(([req], idx) => { if (mySpdTb.curVal >= req) myTierIdx = idx; });
      const curBaseF = mySpdTb.tiers[myTierIdx][1];
      const nextSpdTier = mySpdTb.tiers[myTierIdx + 1] || null;
      const prevSpdReq = mySpdTb.tiers[myTierIdx][0];
      const wastedPts = mySpdTb.curVal - prevSpdReq;
      const needPts = nextSpdTier ? Math.max(1, nextSpdTier[0] - mySpdTb.curVal) : 0;
      const nextDpsGainPct = nextSpdTier ? (((curBaseF / nextSpdTier[1]) - 1) * 100).toFixed(1) : '0.0';
      const needRawHint = mySpdTb.id === 'ranger_bow_jav'
        ? `（约需再堆 +${Math.ceil(needPts / 1.45)}% IAS 攻速）`
        : mySpdTb.id === 'martial_trap'
        ? `（约需再堆 +${Math.ceil(needPts / 1.38)}% IAS 攻速）`
        : `（需再凑 +${needPts}% FCR 快速施法）`;

      const fhrTiers = [[0,15],[5,14],[9,13],[14,12],[20,11],[30,10],[42,9],[60,8],[86,7],[142,6]];
      let myFhrIdx = 0;
      fhrTiers.forEach(([req], idx) => { if (fhr >= req) myFhrIdx = idx; });
      const curFhrF = fhrTiers[myFhrIdx][1];
      const nextFhrTier = fhrTiers[myFhrIdx + 1] || null;

      const renderBpChips = (tiers, curVal) => {
        let activeIdx = 0;
        tiers.forEach(([req], idx) => { if (curVal >= req) activeIdx = idx; });
        return tiers.map(([req, fr], idx) => {
          const on = idx === activeIdx;
          const isNext = idx === activeIdx + 1;
          return `<span class="px-2 py-1 border mono-num text-[11px] ${on ? 'bg-[#2e2211] border-[#e6b94f] text-[#fef08a] font-bold' : isNext ? 'bg-[#171d18] border-[#3d6b47] text-[#a7f3d0]' : 'bg-[#141210] border-[#2a231c] text-[#8e8270]'}">${req}% → ${fr}帧 (${(25 / fr).toFixed(2)}次/s)${on ? ' ★当前' : isNext ? ` [下一档 差+${req - curVal}]` : ''}</span>`;
        }).join('');
      };

      // 实时破免与抗性穿透三场景演算（与 resolveEnemyEffectiveRes 100% 同源公式）
      const dmgProf = getActiveDamageProfile();
      const mainElem = dmgProf.elem;
      const elemCnMap = { light: '闪电', fire: '火焰', cold: '冰冷', poison: '毒素', magic: '纯魔法', phys: '物理' };
      const mainElemCn = elemCnMap[mainElem] || dmgProf.label;
      const mercAliveCodex = !Game.combat || !Game.combat.merc || Game.combat.merc.hp > 0;
      const heroConv = st.conviction_aura_lvl || 0;
      const mercConv = mercAliveCodex ? (mercSt.conviction_aura_lvl || 0) : 0;
      const golemConv = (sl?.ironGolem?.convictionLvl || 0);
      const effConv = Math.max(heroConv, mercConv, golemConv);
      const utilRk = getPrimaryUtilitySkillRanks(st);

      let liveAuraPierce = 0;
      let auraSourceDesc = '';
      if (mainElem === 'phys') {
        const mStrip = mercAliveCodex ? (mercSt.enemyPhysResStrip || 0) : 0;
        const cStrip = Math.max(utilRk.cursePhysPierce || 0, ((st.ctc_decrepify_pct || 0) > 0 || (mercSt.ctc_decrepify_pct || 0) > 0) ? 50 : 0);
        const hasSanct = (st.sanctuary_aura_lvl || 0) > 0 || (mercAliveCodex && (mercSt.sanctuary_aura_lvl || 0) > 0);
        liveAuraPierce = mStrip + cStrip + (hasSanct ? 35 : 0);
        auraSourceDesc = `战吼/内视/诅咒/衰老/庇护合计 -${liveAuraPierce}% 物抗`;
      } else if (mainElem === 'magic') {
        liveAuraPierce = utilRk.curseMagicPierce || 0;
        auraSourceDesc = `修会诅咒/印记 -${liveAuraPierce}% 魔抗（地狱99%怪物原生0魔抗，天生极少免疫）`;
      } else {
        const convP = effConv > 0 ? Math.min(150, 25 + effConv * 5) : 0;
        const lrP = utilRk.curseElemPierce || 0;
        liveAuraPierce = convP + lrP;
        auraSourceDesc = `${effConv > 0 ? `Lv.${effConv}信念(-${convP}%) + ` : ''}修会印记/降抗(-${lrP}%) = 合计 -${liveAuraPierce}%`;
      }
      const gearDirectPierce = Math.round((st.enemy_light_res_pierce || 0) + (mercAliveCodex ? (mercSt.mercArcanePierce || 0) : 0));

      const simEnemyCase = (title, rawRes) => {
        let r = rawRes;
        let note = '';
        let immune = false;
        if (r >= 100) {
          if (Game.sunderEnabled) {
            const cut = Math.floor(liveAuraPierce / 5);
            r = 95 - cut;
            note = `破免板锁95% → 光环诅咒1/5(-${cut}%)`;
          } else {
            const cut = Math.floor(liveAuraPierce / 5);
            r = r - cut;
            if (r >= 100) {
              immune = true;
              note = `未带破免板且光环1/5(-${cut}%)不足破百 → 完全免疫！`;
            } else {
              note = `光环诅咒按1/5硬撬破百(-${cut}%)`;
            }
          }
        } else {
          r = r - liveAuraPierce;
          note = `非免疫：光环诅咒100%全额(-${liveAuraPierce}%)`;
        }
        if (!immune) {
          const gearEff = mainElem === 'phys' ? Math.round(gearDirectPierce * 0.5) : (mainElem === 'magic' ? Math.round(gearDirectPierce * 0.45) : gearDirectPierce);
          r = Math.max(-100, Math.min(99, r - gearEff));
          if (gearEff > 0) note += ` → 装备减抗全额(-${gearEff}%)`;
        }
        const dmgMult = immune ? 0 : Math.round(100 - r);
        return { title, rawRes, finalRes: immune ? rawRes : r, immune, dmgMult, note };
      };

      const simCases = [
        simEnemyCase('普通恶魔喽啰', 25),
        simEnemyCase('地狱守关魔神 (巴尔/大菠萝)', 75),
        simEnemyCase(`地狱【${mainElemCn}免疫】金怪`, 110)
      ];

      const nextPierceTip = (!Game.sunderEnabled && simCases[2].immune)
        ? `🔥 第一优先级：通关噩梦踏入地狱刷出并勾选启用【${dmgProf.sunderTag}】（或切换双系/混伤技能），否则遇到${mainElemCn}免疫精英只能打 0 伤害（仅靠随从硬啃）！`
        : (gearDirectPierce < 20 && mainElem !== 'phys' && mainElem !== 'magic')
        ? `⚡ 最高增伤捷径：你当前装备直接「-%敌方抗性」仅 -${gearDirectPierce}%！镶嵌【5/5 彩虹刻面宝珠】或穿戴【格里风/新月/凤凰/死亡之网/双生破界】，破免后每 -15% 敌抗就能让打原免疫怪的真实伤害翻 2~4 倍！`
        : (effConv <= 0 && (mainElem === 'light' || mainElem === 'fire' || mainElem === 'cold'))
        ? `👑 终局质变目标：给 A2 米山（或钢铁石魔）打造 4 孔长柄【无限 Infinity】(30#+23#+30#+24#)，常驻 Lv.12 信念光环 (-85% 敌火冰电抗)，对首领与破免怪伤害直接起飞！`
        : (mainElem === 'phys' && liveAuraPierce < 45)
        ? `🪓 物理破甲核心：给随从配备【死神丧钟】（33%击中触发衰老诅咒 -50%物抗，按1/5可直接硬撬105%物理免疫！）或搭配【青色忿怒】庇护光环、【碎骨裂隙】破物免大板与压碎性打击(CB)！`
        : `✦ 你的破免与减抗乘区已高度成型！继续堆高「+所有技能等级」与暴击/压碎(CB)即可碾压 P8 恐怖地带与红门三魔神。`;

      box.innerHTML = `
        <div class="space-y-3.5 text-xs">
          <!-- 第一部分：大白话看懂 25fps 帧率断点 + 当前角色实时提速诊断 -->
          <div class="p-3.5 bg-[#14110d] border border-[#4a3b27] space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b2218] pb-2">
              <div class="text-sm font-bold text-[#f3d796]">⏱ 一分钟看懂「25fps 帧率断点」：它到底是什么？怎么提升角色性能？</div>
              <span class="px-2 py-0.5 mono-num text-[11px] bg-[#211a11] border border-[#5b472b] text-[#e7ca88]">1 秒 = 25 帧 (1帧 = 0.04秒)</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] leading-relaxed">
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#ebd5a7] mb-1">① 帧数越少 = 每秒出手越快（独立总乘区）</div>
                <p class="text-[#a99b88]">引擎每秒固定跳动 <strong>25 帧</strong>，每次放技能必须耗时<strong>整数帧</strong>。例如从 <strong>10帧</strong>（2.50次/秒）提速到 <strong>9帧</strong>（2.78次/秒），你的<strong>每秒总伤害、吸血吸蓝、聚气与装备 CtC 特效触发率全部独立暴涨 +11.1%</strong>！</p>
              </div>
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#fbbf24] mb-1">② 为什么叫「断点」？没跨线 = 白堆 0 收益！</div>
                <p class="text-[#a99b88]">因为帧数不能有小数（没有 8.5 帧），<strong>没凑够下一档门槛前，多出来的速度完全不生效</strong>！例如法系 63% 是 9 帧、105% 才是 8 帧——堆 <strong>63% 和堆 104% 实战一模一样都是 9 帧</strong>，多堆的 41% 纯属浪费词缀。</p>
              </div>
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#6ee7b7] mb-1">③ 高手配装秘诀：「卡准档位线就停手」</div>
                <p class="text-[#a99b88]">先用装备刚好卡在 <strong>档位门槛数字上</strong>（如法系 63% / 105%、圣骑 75% / 125%、弓标武技 8 帧 / 7 帧），把多余溢出的速度装果断换成 <strong>+技能等级、-%敌抗、暴击或压碎(CB)</strong>，角色输出与坦度立刻质变！</p>
              </div>
            </div>

            <!-- 当前出战角色实时提速诊断卡 -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              <div class="lg:col-span-8 p-3 bg-[#19140e] border border-[#614b2d] space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-bold text-[#ffe39c]">★ 你当前流派提速诊断：${MASTERY_DEFS[activePri].name} [${MASTERY_DOCTRINES[activePri][activeDoc].title}]</span>
                  <span class="mono-num text-[11px] text-[#d8c39e]">面板 FCR <strong>${fcr}%</strong> · IAS <strong>${ias}%</strong> → 实战周期 <strong class="text-[#fef08a]">${curActF} 帧 (${(25 / curActF).toFixed(2)} 次/秒)</strong></span>
                </div>
                <div class="text-[11px] text-[#dfd0b8]">
                  · 适用表：<strong>${mySpdTb.title}</strong>（当前${mySpdTb.statName} = <strong class="mono-num text-amber-300">${mySpdTb.curVal}%</strong>${wastedPts > 0 && nextSpdTier ? `，当前档位已溢出 <span class="mono-num text-amber-200">${wastedPts}%</span>` : ''}）
                </div>
                <div class="text-[11px] ${nextSpdTier ? 'text-emerald-300' : 'text-amber-300'} font-semibold">
                  ${nextSpdTier
                    ? `🚀 下一步提速目标：再凑 +${needPts} 点${needRawHint}跨入【${nextSpdTier[0]}% → ${nextSpdTier[1]}帧】，全技能每秒输出立竿见影独立提升 +${nextDpsGainPct}%！`
                    : `👑 恭喜！你已抵达当前流派 25fps 物理引擎最高极速满档（${curBaseF} 帧 · ${(25 / curBaseF).toFixed(2)} 次/秒），无需再堆任何速度词缀！`}
                </div>
                <div class="text-[11px] text-[#b8a78e]">· <strong>凑档装备直通车</strong>：${mySpdTb.gearAdvice}</div>
              </div>

              <div class="lg:col-span-4 p-3 bg-[#13110f] border border-[#362c21] flex flex-col justify-between space-y-1.5">
                <div>
                  <div class="font-bold text-[#d8c5a3] mb-1">🛡 防掉档与受击硬直 (FHR ${fhr}%)</div>
                  <p class="text-[11px] text-[#a89b88] leading-relaxed">单次挨重击掉血 &gt;1/12 最大生命会触发 <strong>${curFhrF} 帧发呆硬直</strong>打断出手。${nextFhrTier ? `再凑 <strong class="text-amber-200">+${nextFhrTier[0] - fhr}% FHR</strong> 进 ${nextFhrTier[1]} 帧（精神盾自带+55% FHR 一步毕业）。` : 'FHR 已满档 6 帧！'}</p>
                </div>
                <div class="p-2 border ${cbf ? 'bg-[#0f1d14] border-[#2f6841] text-[#a7f3d0]' : 'bg-[#241313] border-[#7f2d2d] text-[#fecaca]'} text-[11px]">
                  ${cbf
                    ? '✓ 已具备【无法冰冻】：免疫寒冰打击 +35% 慢动作掉档！'
                    : '⚠ 缺少【无法冰冻】：挨冰伤时动作帧恶化 +35% 严重掉档！建议穿【乌鸦之霜 / 韵律盾 / 冰冻之眼 / 32#查姆】。'}
                </div>
              </div>
            </div>
          </div>

          <!-- 全部八大职业 6 套速度档位表 + 受击硬直表（自动高亮当前职业适用表） -->
          <div class="grid grid-cols-1 gap-2">
            ${speedTables.map(tb => `
              <div class="p-2.5 bg-[#12100e] border ${tb.match ? 'border-[#d4af37] bg-[#19150f]' : 'border-[#2a231b]'} space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="font-bold ${tb.match ? 'text-[#ffe39c]' : 'text-[#d8c5a3]'}">${tb.title} ${tb.match ? '<span class="ml-1 px-1.5 py-0.5 text-[10px] bg-[#7a561c] text-[#fff6db]">★ 你当前流派适用</span>' : ''}</div>
                  <span class="text-[10px] mono-num text-[#9c8e7a]">${tb.unitHint}</span>
                </div>
                <div class="flex flex-wrap gap-1.5">${renderBpChips(tb.tiers, tb.curVal)}</div>
              </div>
            `).join('')}
            <div class="p-2.5 bg-[#12100e] border border-[#2a231b] space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-bold text-[#d8c5a3]">⑦ 全职业通用 · 受击硬直恢复档位表 (FHR · 防止被精英围殴连续打断抬手)</div>
                <span class="text-[10px] mono-num text-[#9c8e7a]">精神盾(+55%) / 沙暴靴(+20%) / 蚀肉靴 / 7%FHR宝珠</span>
              </div>
              <div class="flex flex-wrap gap-1.5">${renderBpChips(fhrTiers, fhr)}</div>
            </div>
          </div>

          <!-- 第二部分：大白话看懂破免数学 + 当前角色三类怪物实时伤害倍率表 -->
          <div class="p-3.5 bg-[#14110e] border border-[#4f3b27] space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b2218] pb-2">
              <div class="text-sm font-bold text-[#f3d796]">⚡ 一分钟看懂「抗性、免疫(≥100%)与破免数学」：为什么打怪刮痧？怎么把伤害翻 3~12 倍？</div>
              <span class="px-2 py-0.5 mono-num text-[11px] bg-[#211815] border border-[#6b3e2e] text-[#fca5a5]">真实伤害 = 面板伤害 × (100% - 怪物最终抗性)</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] leading-relaxed">
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#fca5a5] mb-1">第一步：敲碎免疫（抗性 ≥100% 时打不动）</div>
                <p class="text-[#a99b88]">地狱金怪抗性常达 100%~125%（<strong>免疫 = 受 0 伤害</strong>）。注意：<strong>普通装备上的「-%敌方抗性」不能破免</strong>！必须先靠 ① 背包启用<strong>【破免大板】</strong>（无条件把免疫怪敲碎锁在 <strong>95%</strong>）；或 ② 靠<strong>信念光环 / 降低抵抗 / 衰老诅咒</strong>按 <strong>1/5 效率</strong>硬撬到 100% 以下。</p>
              </div>
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#fde047] mb-1">第二步：光环与诅咒削抗（非免全额 / 破免1/5）</div>
                <p class="text-[#a99b88]">对原生非免疫怪（如 75% 抗首领），信念光环(-85%)与降抗诅咒 <strong>100% 全额扣除</strong>，一发直接压成负抗秒杀！对刚被破免板敲碎到 95% 的怪，信念与诅咒按破免折减铁律打 <strong>1/5 折</strong>（如 -85%÷5 = 再减 <strong>17%</strong> → 压到 78%）。</p>
              </div>
              <div class="p-2.5 bg-[#0e0c0a] border border-[#292118]">
                <div class="font-bold text-[#7dd3fc] mb-1">第三步：装备「-%敌抗」100% 全额倍增（质变！）</div>
                <p class="text-[#a99b88]">只要怪抗被破到 99% 以下，<strong>格里风、新月、死亡之网、凤凰、彩虹刻面宝珠</strong>上的「-X% 敌方抗性」就 <strong>100% 全额扣除</strong>！刚破免 95% 抗时只吃 <strong>5%</strong> 伤（刮痧）；凑 <strong>-35% 装备减抗</strong>压到 60% 抗，怪吃 <strong>40%</strong> 伤 = <strong>真实伤害瞬间暴涨 8 倍</strong>！</p>
              </div>
            </div>

            <!-- 当前角色实时破免穿透演算表 -->
            <div class="p-3 bg-[#100d0b] border border-[#3a2e21] space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="font-bold text-[#ffe39c]">★ 你当前主攻系别【${dmgProf.label}】实时穿透面板：破免大板 ${Game.sunderEnabled ? '<span class="text-emerald-300">✓已置入</span>' : '<span class="text-rose-300">✗未启用</span>'} · ${auraSourceDesc} · 装备直接减抗 <span class="mono-num text-sky-300">-${gearDirectPierce}%</span></span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full min-w-[640px] table-fixed border-collapse text-[11px]">
                  <colgroup>
                    <col class="w-[24%]" />
                    <col class="w-[13%]" />
                    <col class="w-[36%]" />
                    <col class="w-[13%]" />
                    <col class="w-[14%]" />
                  </colgroup>
                  <thead>
                    <tr class="bg-[#1a1510] text-[#cbb692] border-b border-[#33291e]">
                      <th class="px-2.5 py-1.5 text-left border border-[#292118]">实战目标类型</th>
                      <th class="px-2 py-1.5 text-right border border-[#292118]">原始${mainElemCn}抗</th>
                      <th class="px-2.5 py-1.5 text-left border border-[#292118]">你当前的破免与减抗结算链路</th>
                      <th class="px-2 py-1.5 text-right border border-[#292118]">结算后怪抗</th>
                      <th class="px-2 py-1.5 text-right border border-[#292118]">实际伤害倍率</th>
                    </tr>
                  </thead>
                  <tbody class="mono-num">
                    ${simCases.map(sc => `
                      <tr class="bg-[#13100d] border-b border-[#251e16]">
                        <td class="px-2.5 py-1.5 font-sans font-semibold text-[#ead7b7] border border-[#292118]">${sc.title}</td>
                        <td class="px-2 py-1.5 text-right text-[#cbb48c] border border-[#292118]">${sc.rawRes}%</td>
                        <td class="px-2.5 py-1.5 font-sans text-[#a89b88] border border-[#292118]">${sc.note}</td>
                        <td class="px-2 py-1.5 text-right ${sc.immune ? 'text-rose-400 font-bold' : sc.finalRes < 0 ? 'text-sky-300 font-bold' : 'text-amber-200'} border border-[#292118]">${sc.immune ? `${sc.finalRes}%(免疫)` : `${sc.finalRes}%`}</td>
                        <td class="px-2 py-1.5 text-right font-bold ${sc.immune ? 'text-rose-400' : sc.dmgMult >= 120 ? 'text-emerald-300' : 'text-[#fef08a]'} border border-[#292118]">${sc.immune ? '0% (打不动)' : `${sc.dmgMult}% (${(sc.dmgMult / 100).toFixed(2)}x)`}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
              <div class="text-[11px] text-[#e7cf9b] pt-0.5">${nextPierceTip}</div>
            </div>
          </div>
        </div>
      `;
    } else {
      // mechanics: Cube, Caster Craft, FP Reforge, Vaal Corruption, Red Portal
      const blueIlvl = Math.max(1, Math.min(99, clvl >= 93 ? 94 : clvl));
      const cIlvl = Math.floor(clvl / 2) + Math.floor(blueIlvl / 2);
      box.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div class="p-3.5 bg-[#12100e] border border-[#382d21] space-y-1.5">
            <div class="font-bold text-[#e8ca88]">1. 赫拉迪姆方块 1d6 随机打孔 vs 拉苏克任务打孔</div>
            <p class="text-[#a89b88]">· <strong>方块打孔</strong>：仅限<strong>普通白色/无形灰色 0 孔底材</strong>（带「超强 Superior」前缀禁方块打孔！）。系统投掷 1~6 等概率骰子并向底材最大孔数截断——因此最大 4 孔的君主盾投出 4/5/6 均得 4 孔（<strong>50% 满孔率</strong>）！</p>
            <p class="text-[#a89b88]">· <strong>拉苏克必满孔</strong>：消耗 1 枚永恒余烬，白/灰/超强底材 100% 必出最大孔数；暗金/绿装/亮金固定打 1 孔。</p>
          </div>
          <div class="p-3.5 bg-[#12100e] border border-[#382d21] space-y-1.5">
            <div class="font-bold text-[#f59f5b]">2. Lv.93 橙色手工施法者项链 (2/20 毕业公式 · 实时测算)</div>
            <p class="text-[#a89b88]">· 公式：<code class="text-[#e3c678]">craftedIlvl = floor(角色等级/2) + floor(赌博蓝链ilvl/2)</code>，需 <strong>≥ 90</strong> 方可解锁【+2 全技能】词缀池！</p>
            <p class="mono-num ${cIlvl >= 90 ? 'text-emerald-300' : 'text-amber-300'}">· 你当前角色 Lv.${clvl} → 合成 ilvl = ${cIlvl} ${cIlvl >= 90 ? '（★已达标！可放心去工坊冲刺 +2技能/+20%FCR 橙链）' : `（尚未达 90 线，建议升至 Lv.93 再大量搓橙链）`}</p>
          </div>
          <div class="p-3.5 bg-[#12100e] border border-[#382d21] space-y-1.5">
            <div class="font-bold text-[#c084fc]">3. 地狱超越 ★T0 词缀 & 终局腐化封印</div>
            <p class="text-[#a89b88]">· <strong>天然超越 ★T0</strong>：地狱 ilvl≥80 掉落的亮金与特绿每条 T1 词缀有独立机会跃升为 ★T0 超越档（单件最高双超越），工坊默认保护。</p>
            <p class="text-[#a89b88]">· <strong>瓦尔腐化</strong>：28% 觉醒 +1全技/+10%FCR/-8%敌抗神级基底，24% 满孔/+15%全抗，24% 词缀超载 +25%，<strong>24% 惨遭砖化退化为黄装</strong>（重要毕业装请务必先点亮 <span class="text-[#e3c678]">🔒 锁定保护</span>）！</p>
          </div>
          <div class="p-3.5 bg-[#12100e] border border-[#382d21] space-y-1.5">
            <div class="font-bold text-[#f87171]">4. 红门三魔神、地表裂隙魔君、秘密奶牛关 & 四精华赦免徽章</div>
            <p class="text-[#a89b88]">· <strong>红门与地表魔君</strong>：三钥夺三器官决战超级墨菲斯托（Lv.20 信念剥离 -125% 火/冰/电抗）赢取 1×2【地狱火炬】，献祭乔丹之石或世界石召地表魔君必掉 1×1【毁灭小符】！</p>
            <p class="text-[#a89b88]">· <strong>🐄 秘密奶牛关与赦免徽章</strong>：通关当前难度 D15 巴尔后可用 15,000 金（维特之脚+回城书）开启 5 波双倍密度哞哞牧场专刷多孔无形精英底材与高号符文；讨伐地狱四幕魔王集齐四色精华可在【祭坛 · 终局秘境】熔铸【赦免徽章】无限洗点！</p>
          </div>
          <div class="md:col-span-2 p-3.5 bg-[#151118] border border-[#5d3d7a] space-y-1.5">
            <div class="font-bold text-[#e9d5ff]">5. 文字/25fps 帧轴三系机动革命：《谜团》空间折跃 vs《刚毅/猎神》高跑顺劈风筝 vs《背信/巴特克》暗影切后排</div>
            <p class="text-[#c4b5fd]">· <strong>空间折跃系（《谜团》/ 法系天生 / 副手挂《娜吉69发传送杖》或基德黑市 6,500G《卓格南33发传送杖》）</strong>：解锁远征地图紫色<strong>「✦ 传送越层折跃 (D(n)→D(n+2))」</strong>石碑与巡航第4模式<strong>「✦ 斩首金怪跳小怪」</strong>；Gambit 新增<strong>「相位牵引 (TP救随从)」</strong>在随从濒危被集火时清空全场怪物攻击读条；波次飞图自动读取<strong>第 I/II 套武器栏中更高的 FCR 档位（最快 7 帧）</strong>！</p>
            <p class="text-[#a89b88]">· <strong>高跑冲锋系（+FRW% · 刚毅/隐秘/暮光猎神套）& 暗影突袭系（背信/巴特克/影武）</strong>：高跑令远程角色开场拉开距离赋予近战怪<strong>负向追击空帧（风筝推条）</strong>，令近战角色将<strong>击杀溢出伤害顺劈轰入其余敌人或蓄势轰入下一波</strong>；暗影突袭则越过前排侍从直锁首领打出 <strong>2.15 倍破甲背刺</strong>！</p>
          </div>
          <div class="md:col-span-2 p-3.5 bg-[#12100d] border border-[#5c482c] space-y-1">
            <div class="font-bold text-[#f3dc99]">6. 五幕多维恶魔生态：远程穿刺 / 穿透法系 / 四系死灵诅咒 / 三系持续 DoT 与净化反制</div>
            <p class="text-[#cfc1ab]">· <strong>五大战术兵种同屏协同</strong>：怪物编队由<strong>🛡重装冲锋前锋</strong>、<strong>🏹后排远程齐射</strong>（45%概率绕过随从狙击后排，吃护甲闪避与盾牌格挡）、<strong>⚡穿透元素法系</strong>（无视物理防御直检四系抗性，如电鬼贯通电束与崔凡克九头火蛇）、<strong>🔮死灵咒术巫师</strong>（施放【伤害加深 -物免】【衰老 -攻速-物免】【降低抵抗 -四抗】【血魔诅咒 耗蓝扣血】）与<strong>☣持续疫毒源</strong>（【剧毒瘴气】【撕裂大流血】【地狱烈焰灼烧】每5帧真实跳血）共同构成。</p>
            <p class="text-[#a89b88]">· <strong>正统净化反制</strong>：饮用腰带<strong>大紫瓶 [1]</strong> 可立即清除全部持续 DoT 并大幅削减诅咒时长；穿戴<strong>《瘟疫》净化灵气</strong>、刺客<strong>【影散】</strong>、圣骑施放<strong>【奉献圣地】</strong>或触发 Gambit<strong>【高危词缀与诅咒护体】</strong>均可强效驱散敌方诅咒与疫毒！</p>
          </div>
        </div>
      `;
    }
  },

  renderCodexRunewordsHtml(filterStr = '') {
    const activeSl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0)))
      ? ChronicleRuntime.getActiveSlot()
      : null;
    const clvl = activeSl?.level || 85;
    const grail = typeof getGrailBonuses === 'function' ? getGrailBonuses() : { rwRollFloorRatio: 0 };
    const rwFlt = filterStr ? 'all' : (this.codexRwFilter || 'all');
    const allOwnedBases = [...Game.bag, ...Game.stash, ...Object.values(Game.equipped).filter(Boolean)];
    const eqStatusByRwId = new Map<string, ReturnType<typeof resolveRunewordEquipStatus>>(
      RUNEWORDS.map(r => [r.id, resolveRunewordEquipStatus(r, clvl, allOwnedBases)])
    );

    const rows = RUNEWORDS.filter(rw => {
      const lvlInfo = calcRunewordEquipLevelInfo(rw);
      const eqStatus = eqStatusByRwId.get(rw.id) || resolveRunewordEquipStatus(rw, clvl, allOwnedBases);
      const isOrig = isOriginalRuneword(rw);
      if (filterStr) {
        const hay = `${rw.name} ${rw.desc} lv.${lvlInfo.reqLvl} ${lvlInfo.reqLvl}级 lv.${eqStatus.effectiveReqLvl} ${eqStatus.effectiveReqLvl}级 ${isOrig ? '原创' : '经典原版'} ${formatRunewordAllowedBasesLabel(rw)}`.toLowerCase();
        return hay.includes(filterStr);
      }
      if (rwFlt === 'usable_now') return eqStatus.usableNow;
      if (rwFlt === 'classic') return !isOrig;
      if (rwFlt === 'original') return isOrig;
      if (rwFlt === 'craftable') {
        const needMap: Record<string, number> = {};
        for (const rid of rw.seq) needMap[rid] = (needMap[rid] || 0) + 1;
        return Object.entries(needMap).every(([rid, n]) => (Game.drawer.runes[rid] || 0) >= n);
      }
      return true;
    });

    const classicCnt = RUNEWORDS.filter(r => !isOriginalRuneword(r)).length;
    const origCnt = RUNEWORDS.filter(r => isOriginalRuneword(r)).length;
    const usableCnt = RUNEWORDS.filter(r => (eqStatusByRwId.get(r.id) || resolveRunewordEquipStatus(r, clvl, allOwnedBases)).usableNow).length;
    const floorPct = Math.round(Math.min(0.25, grail.rwRollFloorRatio || 0) * 100);

    const filterBarHtml = filterStr ? '' : `
      <div class="flex flex-wrap items-center justify-between gap-2 p-2 bg-[#13100d] border border-[#352b20]">
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="text-[#b8a586] font-semibold">快速筛选：</span>
          ${[
            ['all', `全部符语 (${RUNEWORDS.length})`],
            ['usable_now', `✓ 当前Lv.${clvl}可穿戴 (${usableCnt})`],
            ['craftable', '★ 符文已凑齐'],
            ['classic', `经典原版 (${classicCnt})`],
            ['original', `★ 庇护所原创 (${origCnt})`],
          ].map(([k, lbl]) => `<button type="button" data-codex-rw-filter="${k}" class="${rwFlt === k ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2 py-0.5">${lbl}</button>`).join('')}
        </div>
        <span class="mono-num text-[11px] text-amber-200/90">当前角色 Lv.${clvl}${floorPct > 0 ? ` · 圣杯变量保底抬升 +${floorPct}%` : ' · 纯随机区间掷骰'}</span>
      </div>
    `;

    if (rows.length === 0) {
      return `${filterBarHtml}<div class="py-6 text-center text-xs text-[#8e8270]">当前筛选条件下未检索到匹配的符文之语</div>`;
    }
    return `
      <div class="space-y-2.5 text-xs">
        <div class="p-2.5 bg-[#171310] border border-[#4a3b27] text-[11px] text-[#cbb48c] space-y-1">
          <div>✦ <strong>原版防废底材铁律</strong>：符文之语<strong>仅在普通白色 / 无形灰色 / 超强底材</strong>且<strong>总孔数严格等于符文颗数</strong>时生效！蓝色魔法带孔装、亮金、暗金镶入符文不会激活符文之语；镶错可用 <span class="q-rune">15# 海尔 (Hel)</span> 洗空重来。</div>
          <div class="text-[#a8c7e0]">🎲 <strong>穿戴等级限制 &amp; 随机变量生成规则</strong>：穿戴门槛取 <code class="text-amber-200 mono-num">max(最高号符文需求等级, 宿主底材需求等级)</code>（初始 <code class="mono-num">ilvl≤5</code> 新手装镶 1~13# 享 Lv.1 免门槛特权）。<strong>全部 ${classicCnt} 款经典符语与 ${origCnt} 款原创符语均非固定满变</strong>——标有 <span class="text-amber-300 font-semibold">[最低~最高]</span> 的词条在铭刻唤醒瞬间逐条独立随机掷骰（全满时额外授予 <span class="text-yellow-300 font-bold">[★满变]</span> 印记）！</div>
        </div>
        ${filterBarHtml}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${rows.map(rw => {
            const needMap: Record<string, number> = {};
            for (const rid of rw.seq) needMap[rid] = (needMap[rid] || 0) + 1;
            const allRunesOk = Object.entries(needMap).every(([rid, n]) => (Game.drawer.runes[rid] || 0) >= n);
            const lvlInfo = calcRunewordEquipLevelInfo(rw);
            const eqStatus = eqStatusByRwId.get(rw.id) || resolveRunewordEquipStatus(rw, clvl, allOwnedBases);
            const readyBase = eqStatus.bestEmptyReadyBase;
            const effReadyLvl = eqStatus.bestEmptyReadyReqLvl;
            const isOrig = isOriginalRuneword(rw);

            let lvlBadge = '';
            if (eqStatus.hasConcreteItem) {
              const srcTag = eqStatus.concreteKind === 'crafted' ? '当前成装' : '当前底材';
              const badgeTxt = eqStatus.usableNow
                ? (eqStatus.starterExemptApplied
                    ? `✓ ${srcTag}需 Lv.${eqStatus.effectiveReqLvl} (新手免门槛·常规Lv.${lvlInfo.reqLvl})`
                    : (eqStatus.effectiveReqLvl > lvlInfo.reqLvl
                        ? `✓ ${srcTag}需 Lv.${eqStatus.effectiveReqLvl} (常规Lv.${lvlInfo.reqLvl})`
                        : `✓ 需 Lv.${eqStatus.effectiveReqLvl}`))
                : `🔒 ${srcTag}需 Lv.${eqStatus.effectiveReqLvl} (差${eqStatus.effectiveReqLvl - clvl}级)`;
              const badgeTitle = eqStatus.starterExemptApplied
                ? `已检测到新手免门槛${eqStatus.concreteKind === 'crafted' ? '成装' : '底材'}【${eqStatus.bestConcreteItem?.displayName || ''}】（ilvl≤5 镶 1~13# 实际需 Lv.${eqStatus.effectiveReqLvl}；常规符文需求为 Lv.${lvlInfo.reqLvl}）`
                : `按当前已持有${eqStatus.concreteKind === 'crafted' ? '成装' : '底材'}【${eqStatus.bestConcreteItem?.displayName || ''}】计算的实际穿戴等级（最高号符文【${lvlInfo.maxRuneName}】常规需求 Lv.${lvlInfo.reqLvl}）`;
              lvlBadge = `<span class="px-1.5 py-0.5 border mono-num text-[10px] font-bold ${eqStatus.usableNow ? 'bg-[#102317] border-emerald-600/70 text-emerald-300' : 'bg-[#281316] border-rose-600/70 text-rose-300'}" title="${badgeTitle}">${badgeTxt}</span>`;
            } else {
              const genericNote = lvlInfo.starterBaseLv1Eligible && clvl < lvlInfo.reqLvl ? ' (ilvl≤5新手底材Lv.1)' : '';
              const genericCls = clvl >= lvlInfo.reqLvl
                ? 'bg-[#102317] border-emerald-600/70 text-emerald-300'
                : 'bg-[#1f1a12] border-[#6b5531] text-[#e2c893]';
              const genericTitle = `当前未持有对应孔数底材或成装，此处显示最高号符文【${lvlInfo.maxRuneName}】的常规需求等级 Lv.${lvlInfo.reqLvl}${lvlInfo.starterBaseLv1Eligible ? '（若选用 ilvl≤5 新手底材制作则实际仅需 Lv.1）' : '（实际穿戴等级取决于最终选用底材）'}`;
              lvlBadge = `<span class="px-1.5 py-0.5 border mono-num text-[10px] font-bold ${genericCls}" title="${genericTitle}">常规需求 Lv.${lvlInfo.reqLvl}${genericNote}</span>`;
            }
            const originBadge = `<span class="px-1.5 py-0.5 border text-[10px] ${isOrig ? 'bg-cyan-950/75 border-cyan-500/60 text-cyan-200 font-semibold' : 'bg-[#1d1812] border-[#4b3c28] text-[#d6be93]'}">${isOrig ? '★原创' : '经典'}</span>`;

            const statusBadge = (allRunesOk && readyBase)
              ? `<button type="button" data-codex-autofill-item="${readyBase.uid}" class="px-2 py-0.5 bg-[#142919] border border-[#3ca35c] text-[#7bf0a0] font-bold mono-num text-[10px]" title="检测到可用底材【${readyBase.displayName}】（成装预计需 Lv.${effReadyLvl}）">★ 齐备 · 去镶嵌${effReadyLvl > clvl ? `(成装Lv.${effReadyLvl})` : ''}</button>`
              : allRunesOk
              ? `<span class="px-2 py-0.5 bg-[#241d10] border border-[#7a5d29] text-[#e3c678] mono-num text-[10px]">符文已齐 · 待寻${rw.seq.length}孔底材</span>`
              : `<span class="px-2 py-0.5 bg-[#171412] border border-[#332b22] text-[#8e8270] mono-num text-[10px]">收集符文中</span>`;

            const seqChips = rw.seq.map((rid, idx) => {
              const r = RUNE_MAP[rid];
              const owned = Game.drawer.runes[rid] || 0;
              const reqCnt = rw.seq.slice(0, idx + 1).filter(x => x === rid).length;
              const ok = owned >= reqCnt;
              return `<span class="px-1.5 py-0.5 border mono-num text-[10px] ${ok ? 'bg-[#172419] border-[#3d6e46] text-[#8ce09a]' : 'bg-[#181411] border-[#382f26] text-[#9c8e7b]'}">${idx + 1}. ${r ? r.order + '#' + r.name.split(' ')[1] : rid} (${owned})</span>`;
            }).join(' → ');

            const modChipsHtml = rw.mods.map(([st, mn, mx]) => {
              const isVar = mn < mx;
              const txt = formatStatRangeLine(st, mn, mx);
              return isVar
                ? `<span class="inline-block mr-2 text-[#fcd34d]" title="打造时在 ${mn}~${mx} 区间内随机生成">🎲 ${txt}</span>`
                : `<span class="inline-block mr-2 text-[#8bb8da]">${txt}</span>`;
            }).join('');

            return `
              <div data-grail-tip="rw:${rw.id}" class="p-3 bg-[#12100e] border ${allRunesOk ? 'border-[#6e562e]' : 'border-[#2a231b]'} space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-[#e6c987]">${rw.name}</span>
                    ${originBadge}
                    ${lvlBadge}
                  </div>
                  ${statusBadge}
                </div>
                <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num text-[#c7b391] bg-[#0d0b09] border border-[#241d15] px-2 py-0.5">
                  <span>限定底材：<strong>${rw.seq.length}孔</strong> 非魔法 <strong>${formatRunewordAllowedBasesLabel(rw)}</strong></span>
                  <span class="text-amber-300/90">随机变量 ${lvlInfo.variableModCount} 项${lvlInfo.hasHelAttrDiscount ? ' · 含15#力敏需求-20%' : ''}</span>
                </div>
                <div class="text-[11px] text-[#a99b88]">${rw.desc}</div>
                <div class="flex flex-wrap items-center gap-1 pt-0.5">${seqChips}</div>
                <div class="text-[11px] mono-num leading-relaxed pt-1 border-t border-[#221c16]">${modChipsHtml}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  renderCodexBuildMasterGuideHtml(sl, clvl) {
    const curPri = sl?.primaryMastery || 'storm_sorcery';
    const bisMatrix = [
      {
        pri: 'storm_sorcery',
        archetype: '① 元素法师 · 雷火虹吸法皇',
        dualTitle: '鲜血雷鸣使 (主修苍穹65% + 辅修圣骸/司辰35%)',
        pactSet: '鲜血秘仪师之契 2/2 (汲魂骨杖[主手] + 鲜血圣匣[副手])',
        classSet: '塔·拉夏的外袍 4+1👑=5/5 (纹章[头] + 漆甲[胸] + 判决[项链] + 织带[腰])',
        freeBiS: '手套:法师之拳 · 靴子:沙暴之旅 · 副戒:乔丹之石 · 宝珠:★元素超载/电刻面 · 随从:A2米山《无限》',
        coreMech: '+20%法术吸血站桩虹吸 + 5/5塔拉夏全系-15%穿抗与+65%FCR + 双满套+6全技能，兼顾高MF刷宝与法坦生存'
      },
      {
        pri: 'necrotic_artifice',
        archetype: '② 死灵法师 · 冥河血咒统领',
        dualTitle: '秘仪死灵师 (主修圣骸65% + 辅修苍穹/古祭司35%)',
        pactSet: '鲜血秘仪师之契 2/2 (汲魂骨杖[主手] + 鲜血圣匣[副手])',
        classSet: '塔格奥的化身 3+1👑=4/4 (骸骨外罩[头] + 冥河鳞甲[胸] + 毒牙之爪[手])',
        freeBiS: '项链:Lv.93手工2/20橙链 · 腰带:蜘蛛之网 · 靴子:骨髓行走 · 副戒:乔丹之石 · 随从:A3铁狼(构装附魔)',
        coreMech: '双满套叠加 +130%构装召唤统御 + 20%法吸 + 施法30%齐射白骨魂矛群，召唤大军抗线同时本体高频爆破'
      },
      {
        pri: 'horadric_arcanist',
        archetype: '③ 星界术士 · 星轨奇点法坦',
        dualTitle: '虚空奥术官 (主修司辰65% + 辅修苍穹/圣骸35%)',
        pactSet: '鲜血秘仪师之契 2/2 (汲魂骨杖[主手] + 鲜血圣匣[副手]；极限爆发可换巴尔特绿虚空珠)',
        classSet: '佐敦·库勒秘库 2+1👑=3/3 (时之冠冕[头] + 星轨战袍[胸])',
        freeBiS: '项链:2/20手工橙链 · 手套:法师之拳 · 腰带:蜘蛛之网 · 靴子:战争旅者 · 宝珠:★不灭星骸 · 随从:A2《无限》',
        coreMech: '仅占4件绿装即凑齐双满套！路线A锁[58..88]恒温减2帧射破界激光；路线B蓄满80°引爆火+物双系超新星奇点'
      },
      {
        pri: 'zealot_penitent',
        archetype: '④-A 血誓战士 · 冰冷双持渗透狂战',
        dualTitle: '凛冬渗透者 (主修苦修65%路线A + 辅修影武/游侠35%)',
        pactSet: '夜刃渗透者之契 2/2 (寒霜夜刃[主手] + 霜影护手[手套])',
        classSet: '不朽之王的意志 3+1👑=4/4 (先祖战盔[头] + 灵魂牢笼[胸] + 熔炉重扣[腰])',
        freeBiS: '副手双持:冰裂魔刃(或《悔恨》/安姐特绿毒刃) · 项链:大君之怒 · 靴子:蚀肉骑士 · 宝珠:★元素超载(×1.38)',
        coreMech: '★100%物理旋风转冰冷伤害！吃冰破免板+元素超载1.38×+双持招架回怒+不朽满套30%物免，控场与爆发兼备'
      },
      {
        pri: 'zealot_penitent',
        archetype: '④-B 血誓战士 · 双手原初雷霆狂战',
        dualTitle: '雷霆守望者 (主修苦修65% + 辅修苍穹/古祭司35%)',
        pactSet: '原初守望者之契 2/2 (原初雷霆戟[双手重武] + 巨兽图腾铠[胸])',
        classSet: '不朽之王的意志 3+1👑=4/4 (先祖战盔[头] + 熔炉重扣[腰] + 踏云重靴[鞋])',
        freeBiS: '项链:大君之怒 · 手套:20IAS/10CB鲜血橙手 · 副戒:乌鸦之霜 · 宝珠:电彩虹刻面 · 随从:A2《无限》',
        coreMech: '无副手双手握持100%引爆原初雷霆链！同享武器白字ED与闪电穿抗双乘区，面板血量破4000、硬吃红门重击'
      },
      {
        pri: 'holy_crusader',
        archetype: '⑤ 圣教铁卫 · 铁壁RATA荆棘战领',
        dualTitle: '撒卡兰姆战领 (主修圣教65%路线B + 辅修苦修35%)',
        pactSet: '铁壁战领之契 2/2 (荆棘铁腕[手套] + 誓约重带[腰带])',
        classSet: '格瑞斯华尔德救赎 3+1👑=4/4 (救赎权杖[主手] + 勇气皇冠[头] + 圣堂战甲[胸])',
        freeBiS: '副手神盾:★荆棘壁垒·撒卡兰姆铁盾(+32% RATA) · 项链:马拉万花筒 · 靴子:蚀肉骑士 · 宝珠:★铁壁反震',
        coreMech: '腾出盾牌位叠满60% RATA！上万护甲与75%满格挡按边际曲线折算+460全域点伤(媲美悔恨)，受击2帧高频圣光反震'
      },
      {
        pri: 'shadow_assassin',
        archetype: '⑥ 影武机关师 · 双爪寒霜/剧毒夜刃',
        dualTitle: '无相影舞者 (主修影武65%路线B + 辅修游侠/圣教35%)',
        pactSet: '夜刃渗透者之契 2/2 (凛冬面甲[头] + 霜影护手[手套] —— ★双爪主副手100%腾空！)',
        classSet: '娜塔亚的暗影非难 2+1👑=3/3 (暗影鳞甲[胸] + 织网战靴[鞋])',
        freeBiS: '主副手双爪:双《马赛克》神爪 或 蛇毒暗影爪+安姐特绿毒刃 · 项链:大君 · 腰带:维尔登戈 · 宝珠:★蚀骨毒舞/★元素超载',
        coreMech: '头+手+胸+鞋4件即激活双满套！主副手彻底解放双持马赛克或双毒爪，享50%+十字双爪格挡与凤凰三系混沌爆'
      },
      {
        pri: 'valkyrie_ranger',
        archetype: '⑦ 逐风游侠 · 双弩净罪审判官',
        dualTitle: '净罪审判官 (主修游侠65% + 辅修圣教/影武35%)',
        pactSet: '净罪审判官之契 2/2 (烈焰连发手弩[主手] + 审判圣印徽[项链])',
        classSet: '暮光猎神之羽 2+1👑=3/3 (影袭战衣[胸] + 机括扣带[腰带])',
        freeBiS: '副手双弩:★达加隆的净罪双弩(或恐惧魔君特绿狱火弩) · 头盔:格利风之眼 · 手套:安置手 · 靴子:旅者',
        coreMech: '脚下常驻12s审判官封印阵(吸收≤45%高频弹幕伤+14%增伤)，双弩叠满62% WPS火雷爆裂弹+100%穿刺排箭清屏'
      },
      {
        pri: 'primal_druid',
        archetype: '⑧-A 荒野德鲁伊 · 双手原初雷狼/雷熊守望',
        dualTitle: '荒野雷霆守望 (主修古祭司65%路线B + 辅修苦修/苍穹35%)',
        pactSet: '原初守望者之契 2/2 (原初雷霆戟[双手重武] + 巨兽图腾铠[胸])',
        classSet: '荒野万兽古契 3+1👑=4/4 (苍鹿王冠[头] + 血脉圣徽[项链] + 荒野图腾带[腰带])',
        freeBiS: '手套:卓古拉之握(偷命血咒) · 靴子:蚀肉骑士 · 副戒:乌鸦之霜 · 宝珠:★授印同心 · 随从:A5蛮卫(战吼+25%血)',
        coreMech: '万兽4/4满套自带【12级信念破抗光环(-85%敌抗)】直接喂饱原初守望者100%雷霆链！橡木智者+兽群分摊36%伤肉度天花板'
      },
      {
        pri: 'primal_druid',
        archetype: '⑧-B 荒野德鲁伊 · 鲜血极地风暴法坦',
        dualTitle: '荒野秘仪祭司 (主修古祭司65%路线A + 辅修苍穹/圣骸35%)',
        pactSet: '鲜血秘仪师之契 2/2 (汲魂骨杖[主手] + 鲜血圣匣[副手])',
        classSet: '荒野万兽古契 3+1👑=4/4 (苍鹿王冠/墨菲斯托特绿狼头 + 血脉圣徽[项链] + 荒野图腾带[腰])',
        freeBiS: '胸甲:《谜团》执政官甲(解锁飞图折跃!) · 手套:法拳 · 靴子:沙暴 · 副戒:乔丹 · 宝珠:冰/火刻面',
        coreMech: '腾出胸甲位直接穿《谜团》飞图！龙卷风+火山裂双范围法术享20%法术吸血+万兽满套12级信念破抗+兽群前排抗线'
      }
    ];

    return `
      <div class="space-y-4 text-xs">
        <!-- 第一板块：萌新进游戏3分钟零迷茫 5 步总纲 -->
        <div class="p-3.5 bg-[#17130e] border border-[#7c5d2b] space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#332718] pb-2">
            <div class="text-sm font-bold text-[#ffe39c]">🧭 新玩家进游戏不迷路：3 分钟看懂《庇护所编年史》Build 构建 5 步底层逻辑</div>
            <span class="px-2 py-0.5 mono-num text-[11px] bg-[#2a1f10] border border-[#8c6830] text-[#f5d796]">主修定动作(65%) × 辅修凑破抗或保命(35%) × 2+3+华戒双满套</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-5 gap-2 text-[11px] leading-relaxed">
            <div class="p-2.5 bg-[#100d0a] border border-[#2d2419]">
              <div class="font-bold text-amber-300 mb-1">第1步：选主修(65%)与A/B派</div>
              <p class="text-[#b5a793]">主修决定你的<strong>武器骨架与主攻技能</strong>。升级后在【角色加点】锁定路线A或路线B（只能专精一条主攻线，选错随时用阿卡拉洗点重置，前期大胆试错！）。</p>
            </div>
            <div class="p-2.5 bg-[#100d0a] border border-[#2d2419]">
              <div class="font-bold text-emerald-300 mb-1">第2步：选辅修(35%)激活共鸣</div>
              <p class="text-[#b5a793]">辅修投满 6 点觉醒<strong>双职基石</strong>，投满 18 点召唤<strong>二阶战场显化</strong>（总池 24 点封顶）。主辅同伤害系触发<strong>【同系极化：额外穿抗+增伤】</strong>；不同系触发<strong>【异系破壁：急速+减伤+破免追击】</strong>，绝不废点！</p>
            </div>
            <div class="p-2.5 bg-[#100d0a] border border-[#2d2419]">
              <div class="font-bold text-sky-300 mb-1">第3步：三阶段平滑换装</div>
              <p class="text-[#b5a793]"><strong>普通(1~35)</strong>刷女伯爵做2孔《隐秘甲/知识头/钢铁》；<strong>噩梦(36~70)</strong>做4孔《精神剑》配佣兵《眼光》；<strong>地狱(71+)</strong>刷精英拿<strong>【破免大板】</strong>敲碎怪物免疫！</p>
            </div>
            <div class="p-2.5 bg-[#100d0a] border border-[#2d2419]">
              <div class="font-bold text-fuchsia-300 mb-1">第4步：吃透等级差经验铁律</div>
              <p class="text-[#b5a793]">角色与区域等级差 <strong>±5级内享100%满额经验</strong>；高出地图 10 级仅剩 5%，<strong>高出 ≥13 级直接 0% 经验</strong>！顶栏变红时请立刻往深层推图，通关D15巴尔开启<strong>⚡恐怖地带</strong>追平等级。</p>
            </div>
            <div class="p-2.5 bg-[#100d0a] border border-[#2d2419]">
              <div class="font-bold text-orange-300 mb-1">第5步：2+3+华戒双满套毕业</div>
              <p class="text-[#b5a793]">戴上暗金<strong>【赫拉迪姆皇家华戒】</strong>（套装需求-1，最低2件生效），穿<strong>2件双职契约套 + (N-1)件职业主套</strong>同时点亮<strong>双满套圣环</strong>，空余槽位镶转伤宝珠或刷五幕魔神特绿(MI)！</p>
            </div>
          </div>
        </div>

        <!-- 第二板块：全8职业10大毕业流派「2件双职契约套 + 3件主套 + 皇家华戒」零冲突速查表 -->
        <div class="p-3.5 bg-[#12100d] border border-[#4a3b27] space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-sm font-bold text-[#ead7b7]">👑 全 8 职业 10 流派「2件双职契约套 + (N-1)件职业主套 + 皇家华戒」双满套毕业混搭速查表</div>
            <span class="text-[11px] mono-num text-emerald-300">★ 已为你自动高亮当前出战主修【${MASTERY_DEFS[curPri]?.name || curPri}】推荐方案（注意：2件契约套仍需实穿2件，华戒将3/4/5件主套减1！）</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[880px] border-collapse text-[11px]">
              <thead>
                <tr class="bg-[#1b1610] text-[#d6be96] border-b border-[#3a2e20]">
                  <th class="p-2 text-left border border-[#2a2218] w-[17%]">职业流派 &amp; 双职阶位</th>
                  <th class="p-2 text-left border border-[#2a2218] w-[20%]">2件双职契约套 (实穿2件满套)</th>
                  <th class="p-2 text-left border border-[#2a2218] w-[22%]">职业主套 (穿N-1件+👑华戒满套)</th>
                  <th class="p-2 text-left border border-[#2a2218] w-[21%]">腾空核心神兵槽 &amp; 基石宝珠/随从</th>
                  <th class="p-2 text-left border border-[#2a2218] w-[20%]">化学反应与联动爽点</th>
                </tr>
              </thead>
              <tbody>
                ${bisMatrix.map(row => {
                  const isMine = row.pri === curPri;
                  return `<tr class="${isMine ? 'bg-[#251d11] ring-1 ring-inset ring-amber-500/70' : 'bg-[#110f0c] hover:bg-[#191510]'} border-b border-[#241d15]">
                    <td class="p-2 border border-[#261f16] align-top">
                      <div class="font-bold ${isMine ? 'text-amber-300' : 'text-[#e5d2b0]'}">${isMine ? '★ ' : ''}${row.archetype}</div>
                      <div class="text-[10px] text-[#9e8f7a] mt-0.5">${row.dualTitle}</div>
                    </td>
                    <td class="p-2 border border-[#261f16] align-top q-set font-semibold">${row.pactSet}</td>
                    <td class="p-2 border border-[#261f16] align-top text-emerald-300">${row.classSet}</td>
                    <td class="p-2 border border-[#261f16] align-top text-[#9ec5e6]">${row.freeBiS}</td>
                    <td class="p-2 border border-[#261f16] align-top text-[#bfb19c]">${row.coreMech}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- 第三板块：地狱终局深渊苦痛誓约 (WT0~WT3) 与五幕魔神特绿 (MI) 定点刷宝指南 -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="p-3.5 bg-[#141012] border border-[#5e3444] space-y-1.5">
            <div class="font-bold text-rose-200">🔥 地狱终局进阶：四阶【地狱深渊苦痛誓约 (WT0~WT3)】不靠血牛靠机制</div>
            <p class="text-[11px] text-[#c4b4ba] leading-relaxed">进入地狱难度后，征战石碑顶部解锁 <strong>🔥 誓约切换器</strong>：无需承受上百倍无脑血量膨胀（WT0→WT3 怪物血量仅 1.0×→2.85×），而是考验<strong>抗性溢出储备（额外 -15%~-45% 剥离）</strong>、<strong>断疗手段（撕裂伤口/剧毒抑制怪物 1.2%~2.8%/s 自愈）</strong>与<strong>四词缀双精英走位</strong>。作为回报，魔神特绿(MI)爆率最高提升至 <strong>74%</strong>、普通掉落机会倍率最高 <strong>×1.30</strong>，且恐怖地带上限直达 <strong>Lv.99</strong>，助你冲击 Lv.93 手工橙链与 Lv.99 天梯巅峰！</p>
          </div>
          <div class="p-3.5 bg-[#101511] border border-[#32573a] space-y-1.5">
            <div class="font-bold text-lime-300">☣ 五幕守关魔神定点刷宝：专属【特绿 Monster Infrequents (MI)】速查</div>
            <p class="text-[11px] text-[#b5cab9] leading-relaxed">· <strong>第1幕 安达利尔</strong>：【安达利尔的剧毒魔刃】(100%物转毒 · 每3击爆毒雾新星) → 毒双持苦修/刺客<br/>· <strong>第2幕 督瑞尔</strong>：【督瑞尔的极寒虫壳】(+320护甲 · 无法冰冻 · +20% RATA) → 全开荒防冰冻神甲/圣教战领<br/>· <strong>第3幕 墨菲斯托</strong>：【墨菲斯托的憎恨雷狼首】(+3古祭司 · 扑击附憎恨雷链) → 雷狼/风暴古祭司<br/>· <strong>第4幕 恐惧魔君</strong>：【恐惧魔君的狱火连弩】(100%物转火 · 射击喷红电狱火束) → 双弩净罪游侠<br/>· <strong>第5幕 巴尔</strong>：【巴尔的虚空裂隙宝珠】(+3全技 · +15%法吸 · 虚空触须推条回蓝) → 司辰/苍穹/圣骸三法系</p>
          </div>
        </div>
      </div>
    `;
  },

  renderCodexProprietarySystemsHtml(sl, clvl) {
    const pri = sl?.primaryMastery || 'storm_sorcery';
    const sec = (!sl?.secondaryMastery || sl.secondaryMastery === pri)
      ? (Object.keys(MASTERY_DEFS).find(k => k !== pri) || 'horadric_arcanist')
      : sl.secondaryMastery;
    const priPlugCodex = getMasteryPluginV2(pri);
    const secPlugCodex = getMasteryPluginV2(sec);
    const rawDoc = sl?.charBuild?.doctrine || 'A';
    const rawSecDoc = sl?.charBuild?.secDoctrine || 'A';
    const doc = priPlugCodex.doctrines[rawDoc] ? rawDoc : 'A';
    const secDoc = secPlugCodex.secDoctrines[rawSecDoc] ? rawSecDoc : 'A';
    const st = getHeroAggregatedStats();
    const bp = computeHeroBreakpointLadder(st, sl);
    const grail = getGrailBonuses();
    const secSpent = Array.isArray(sl?.charBuild?.secSkills)
      ? sl.charBuild.secSkills.reduce((a: number, b: number) => a + Math.max(0, Number(b) || 0), 0)
      : 0;
    const priDocSpecCodex = getPrimaryDoctrineV2(pri, doc);
    const secDocSpecCodex = getSecondaryDoctrineV2(sec, secDoc);
    const liveTagKs = resolveKeystoneForTagsV2(pri, sec, priDocSpecCodex.slots.single.archetypeTag, secDocSpecCodex.infusionTag, secSpent);
    const resLive = this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, secSpent);
    const resFull24 = this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, 24);
    const wepRule = getMasteryRouteWeaponRule(pri, doc);
    const curWep = Game.equipped?.weapon || null;
    const wepOkNow = !wepRule.enforced || wepRule.matches(curWep);
    const ksInfo = getKeystoneInfo(pri, sec);
    const activeSec = this.codexPropSection || 'all';
    const showSec = (key: string) => activeSec === 'all' || activeSec === key;

    const priName = MASTERY_DEFS[pri]?.name || priPlugCodex.name;
    const secName = MASTERY_DEFS[sec]?.name || secPlugCodex.name;
    const docTitle = MASTERY_DOCTRINES[pri]?.[doc]?.title || priDocSpecCodex.name;
    const dualTitle = getDualClassTitle(pri, sec);
    const runeEchoLv = Game.atlasRanks?.at_rune_echo || 0;
    const hasGrandeurNow = ['ring', 'ring_2', 'amulet'].some(sk => Game.equipped?.[sk]?.identified && (Game.equipped[sk]?.modifiers || []).some((m: any) => m.stat === 'set_req_reduce' && m.value > 0));

    const nextPlainAction = !wepOkNow
      ? `⚠ 你当前选择了【${priName} · ${docTitle}】，但主手没拿【${wepRule.reqLabel}】，对应专精技能已被锁定只能徒手普攻！请去【✦ 角色】页点一下当前路线卡片自动补领默认武器，或在【❖ 行囊】换上${wepRule.reqLabel}。`
      : secSpent < 6
      ? `💡 你的副专精【${secName}】目前只投了 ${secSpent} 点（未满 6 点前双职基石沉睡不生效）！升级拿到技能点后，优先去【✦ 角色】页把右边副专精点满 6 点，立刻白拿 1.12 倍独立伤害！`
      : secSpent < 18
      ? `🚀 你的 6 点双职基石已点亮！下一步随着升级把右边副专精从 ${secSpent} 点补到 18 点，就能召唤【二阶协战实体】在战场上全自动帮你打怪！`
      : `★ 你的主副双修（副修 ${secSpent}/24 点）与专武均已成型！下一步可去刷【赫拉迪姆皇家华戒】凑「2+3 双满套」，并在【⚒ 祭坛】用定向精铸与终局腐化冲击毕业神装。`;

    return `
      <div class="space-y-4 text-xs">
        <!-- 模块零：10 秒人话速懂表（把四个玄学词翻译成大白话） -->
        <div class="p-3.5 bg-[#10161b] border border-cyan-600/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/60 pb-2">
            <div>
              <div class="text-sm font-bold text-cyan-200">📖 零门槛人话指南：10 秒分清「共鸣 · 解锁 · 谐振 · 升华」到底是什么</div>
              <div class="text-[11px] text-stone-300 mt-0.5">不用背术语！这四个词其实就是角色变强的 <strong>4 个阶段开关</strong>——先看下面四句话就全懂了：</div>
            </div>
            <span class="px-2.5 py-1 mono-num text-[11px] bg-cyan-950/90 border border-cyan-500/60 text-cyan-100 font-semibold">当前角色：Lv.${clvl} 【${dualTitle}】 · 圣杯 ${grail.completionPct}%</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px] leading-relaxed">
            <div class="p-2.5 bg-[#0b0f13] border border-amber-600/50 space-y-1">
              <div class="font-bold text-amber-300 text-xs">① 共鸣 =「后台白送的常驻光环」</div>
              <p class="text-[#d6c9b4]"><strong>不用按任何技能！</strong>只要你选了主副两个职业、点了异界星盘、或者收集了图鉴装备，系统就在后台<strong>全自动给你加穿透、加伤害或加掉率</strong>。</p>
              <div class="text-[10px] mono-num text-amber-200/90 pt-1 border-t border-stone-800">你当前：${secSpent > 0 ? `${resLive.isSameType ? '同系共鸣' : '异系互补'}(${resLive.sharedLabel} · 倍率+${resLive.skillBonusPct}%)` : `双职共鸣待激活(副修0/24点 · 投点即开${resLive.isSameType ? '同系' : '异系'})`} · 星盘符文+${runeEchoLv * 35}%</div>
            </div>
            <div class="p-2.5 bg-[#0b0f13] border border-emerald-600/50 space-y-1">
              <div class="font-bold text-emerald-300 text-xs">② 解锁 =「功能门槛与武器规矩」</div>
              <p class="text-[#c5dcd0]">回答<strong>「为什么这个功能灰着 / 为什么放不出技能」</strong>：副修点够 <strong>6点/18点</strong> 才开双职大招；特定流派<strong>必须拿对武器</strong>（如弓马必拿弓弩）；工坊高级配方需达到对应等级难度。</p>
              <div class="text-[10px] mono-num ${wepOkNow ? 'text-emerald-300' : 'text-rose-300 font-bold'} pt-1 border-t border-stone-800">你当前：副修 ${secSpent}/24点 · 专武${wepRule.enforced ? `[${wepRule.reqLabel}] ${wepOkNow ? '✓正常' : '⚠不符'}` : '自由不限'}</div>
            </div>
            <div class="p-2.5 bg-[#0b0f13] border border-purple-600/50 space-y-1">
              <div class="font-bold text-purple-300 text-xs">③ 谐振 =「1+1&gt;2 的配装化学反应」</div>
              <p class="text-[#d3c5df]">教你<strong>怎么搭配让伤害翻几倍</strong>：亲手加的技能点互相增伤、戴<strong>【皇家华戒】</strong>同时穿出两套满绿装、用<strong>基石宝珠</strong>把物理砍击 100% 变成冰/火/毒吃双倍加成。</p>
              <div class="text-[10px] mono-num text-purple-200/90 pt-1 border-t border-stone-800">你当前：基石${ksInfo.name} · 华戒 ${hasGrandeurNow ? '✓已佩戴' : '未佩戴'}</div>
            </div>
            <div class="p-2.5 bg-[#0b0f13] border border-rose-600/50 space-y-1">
              <div class="font-bold text-rose-300 text-xs">④ 升华 =「属性跨线奖 &amp; 神装四步改造」</div>
              <p class="text-[#dfc6c2]">分两块：一是人物<strong>力量到156 / 敏捷到136 / 精力到120</strong> 或攻速跨档时直接送隐藏被动；二是工坊把一件普通装备按<strong>「升阶→锁词洗练→崇高精铸→瓦尔腐化」</strong>四步做成神装。</p>
              <div class="text-[10px] mono-num text-rose-200/90 pt-1 border-t border-stone-800">你当前：动作 ${bp.actionFrames}帧(${bp.attacksPerSec}次/秒) · ${[bp.str156 ? '156力✓' : '', bp.dex136 ? '136敏✓' : '', bp.ene120 ? '120精✓' : ''].filter(Boolean).join('/') || '四维待跨线'}</div>
            </div>
          </div>

          <div class="p-2.5 bg-[#161c22] border border-cyan-700/50 text-[11px] text-cyan-100 leading-relaxed">
            ${nextPlainAction}
          </div>

          <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span class="text-[11px] text-stone-400 font-semibold mr-1">点击分章精读（也可切到上方 1~7 页再随时切回来）：</span>
            ${[
              ['all', '📑 展开全部四章'],
              ['resonance', '① 只看【共鸣】怎么白拿加成'],
              ['unlocks', '② 只看【解锁与专武】怎么开功能'],
              ['synergy', '③ 只看【谐振】怎么凑双满套/转伤'],
              ['ascension', '④ 只看【升华】属性线与四步做神装'],
            ].map(([k, lbl]) => `<button type="button" data-codex-prop-sec="${k}" class="${activeSec === k ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1 text-[11px]">${lbl}</button>`).join('')}
          </div>
        </div>

        ${showSec('resonance') ? `
        <!-- 第一章：共鸣体系详解 -->
        <div class="p-3.5 bg-[#14110d] border border-amber-700/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2418] pb-2">
            <div class="text-sm font-bold text-amber-300">第一章 · 【共鸣 Resonance】详解 —— 选完职业/刷图就自动生效的 3 种后台增益</div>
            <span class="text-[11px] mono-num text-amber-200">查看位置：【✦ 角色】右上角共鸣徽章 / 【⚒ 祭坛→异界星盘】 / 【🏆 圣杯】</span>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11px] leading-relaxed">
            <div class="p-3 bg-[#0e0c0a] border border-[#33271a] space-y-1.5">
              <div class="font-bold text-amber-200 text-xs">1. 主副双职业共鸣（同系 vs 异系，怎么选都不亏！）</div>
              <p class="text-[#c8baa5]"><strong>大白话原理</strong>：建号时你选了「65%主职业」和「35%副职业」。系统自动看这两个职业主打的伤害属性是不是同一种（你往副职业每投 1 点技能就强一分，24 点拉满）：</p>
              <div class="p-2 bg-[#16120d] border border-amber-800/50 space-y-1 text-[#ebd9b9]">
                <div>· <strong>情况 A【同系纯度共鸣】</strong>（主副元素一致，如<strong>主电法 + 辅电标游侠</strong>）：保持 <strong>100% 单系伤害纯度</strong>，吃满全身单系增伤与单系穿抗（负抗下限 <strong>-75% / 1.75×</strong>），在 0 抗或已破免首领攻坚中拥有最高理论上限，满 24 点享唯一副修桶 3 乘区 <strong>×1.300</strong>！</div>
                <div>· <strong>情况 B【异系原生转系】</strong>（主副元素不同，如<strong>主电法 + 辅火系司辰</strong>）：<strong>取消一切人工双速/减伤补贴</strong>，满 <strong>6 点基石</strong>开启主攻 <strong>25.0% → 30.0% 原生副系元素转系</strong>（按六系独立穿抗各自结算、零双吃），无需破免大板即可自然破除地狱单系百抗免疫！</div>
              </div>
              <div class="text-[10px] mono-num text-emerald-300">★ 你当前组合【${dualTitle}】满24点效果：${resFull24.summary}</div>
            </div>

            <div class="p-3 bg-[#0e0c0a] border border-[#33271a] space-y-1.5">
              <div class="font-bold text-purple-300 text-xs">2. 异界星盘共鸣（打赢关底Boss送星盘点，全角色共享）</div>
              <p class="text-[#c8baa5]"><strong>在哪点开</strong>：点顶部<strong>【⚒ 祭坛】→ 切到【异界星盘】子页</strong>。每次首通普通/噩梦/地狱的守关魔王都会送星盘点，点亮后永久提高刷宝产出：</p>
              <div class="p-2 bg-[#141018] border border-purple-900/50 space-y-1 text-[#dcd0e8] mono-num">
                <div>· <strong>高塔符文共鸣</strong>：每升 1 级 = 在线打怪和离线挂机的符文掉率 <strong>+35%</strong>（点满刷高号符文快一倍多）。</div>
                <div>· <strong>恐怖裂隙涌动</strong>：每升 1 级 = 恐怖地带怪物等级与高阶词缀产出权重显著提升。</div>
                <div>· <strong>深渊怪群扩张</strong>：每升 1 级 = 每波刷出来的怪物数量 <strong>+1 只</strong>（经验与掉落双双变多）。</div>
                <div>· <strong>世界石碎片共鸣</strong>：显著提高后期地图掉落「世界之石碎片」的概率。</div>
              </div>
            </div>

            <div class="p-3 bg-[#0e0c0a] border border-[#33271a] space-y-1.5">
              <div class="font-bold text-yellow-200 text-xs">3. 圣杯图鉴共鸣（打到新装备自动点亮，存档内全号永久变强）</div>
              <p class="text-[#c8baa5]"><strong>在哪点开</strong>：点顶部<strong>【🏆 圣杯】</strong>。只要你打到过或做出过某件暗金、绿装、符文之语或符文（哪怕后来分解了），图鉴就永久点亮并累加奖励：</p>
              <div class="p-2 bg-[#17140d] border border-yellow-800/50 space-y-1 text-[#ece0be] mono-num">
                <div>· <strong>散件收集奖</strong>：每多解锁 1 种新圣物，永久加全局 <strong>+MF 寻宝率</strong> 与装备初始 <strong>FP 锻造潜能</strong>。</div>
                <div>· <strong>35% 学者里程碑</strong>：全局总伤 <strong>+8%</strong> · 符文之语随机变量底线抬高 <strong>6%</strong> · 离线挂机上限升至 <strong>9小时</strong>。</div>
                <div>· <strong>65% 大贤者里程碑</strong>：全局总伤 <strong>+12%</strong> · 符文之语变量底线抬高 <strong>12%</strong> · 离线挂机上限升至 <strong>10.5小时</strong>。</div>
                <div>· <strong>90% 冠冕宗师里程碑</strong>：全局总伤 <strong>+15%</strong> · 符文之语变量底线抬高 <strong>20%</strong> · 基德赌博出暗金绿装率 <strong>×1.60</strong> · 离线挂机上限 <strong>12小时+</strong>！</div>
              </div>
            </div>
          </div>
        </div>
        ` : ''}

        ${showSec('unlocks') ? `
        <!-- 第二章：解锁与专武体系详解 -->
        <div class="p-3.5 bg-[#101513] border border-emerald-700/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f3329] pb-2">
            <div class="text-sm font-bold text-emerald-300">第二章 · 【解锁 Unlocks &amp; 流派专武】详解 —— 几点开双职大招？拿错武器为什么不能放技能？</div>
            <span class="text-[11px] mono-num text-emerald-200">操作位置：【✦ 角色】加点面板 / 【⚒ 祭坛】各打造页</span>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px] leading-relaxed">
            <div class="p-3 bg-[#0b0f0d] border border-[#1f3328] space-y-2">
              <div class="font-bold text-emerald-200 text-xs">1. 角色技能树「A/B 路线定契」与「副修 6 点 / 18 点两档解锁」</div>
              <p class="text-[#c5dcd0]">打开<strong>【✦ 角色】</strong>页你会看到左边是<strong>主专精（占65%核心战力，每个技能可点到 20 级）</strong>，右边是<strong>副专精（占35%辅助战力，总共最多投 24 点，单个技能上限 12 级）</strong>：</p>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-[11px] mono-num">
                  <thead>
                    <tr class="bg-[#132019] text-emerald-200">
                      <th class="p-1.5 text-left border border-[#233b2e]">关键节点</th>
                      <th class="p-1.5 text-left border border-[#233b2e]">触发条件</th>
                      <th class="p-1.5 text-left border border-[#233b2e]">大白话效果（前 vs 后）</th>
                    </tr>
                  </thead>
                  <tbody class="font-sans text-[#d5e6dc]">
                    <tr>
                      <td class="p-1.5 border border-[#1f3328] font-bold text-amber-200">主修 A/B 定契</td>
                      <td class="p-1.5 border border-[#1f3328]">主修投入第 1 点技能</td>
                      <td class="p-1.5 border border-[#1f3328]">锁定当前选的路线 A 或 B（另一条路线技能不可加点，防加歪；想换路线随时点<strong>【✦ 阿卡拉洗点】</strong>即可重选）。</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#1f3328] font-bold text-emerald-300">副修 6 点觉醒</td>
                      <td class="p-1.5 border border-[#1f3328]">右边副修累计投满 <strong>6 点</strong></td>
                      <td class="p-1.5 border border-[#1f3328]"><strong>5点时 = 0加成</strong>；点下<strong>第 6 点瞬间</strong>点亮专属【双职蜕变基石】（总伤害立刻独立 <strong>×1.12 起步</strong>）并解锁副修常驻被动！</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#1f3328] font-bold text-cyan-300">副修 18 点显化</td>
                      <td class="p-1.5 border border-[#1f3328]">右边副修累计投满 <strong>18 点</strong></td>
                      <td class="p-1.5 border border-[#1f3328]">战场上<strong>永久多出一个全自动替你轰炸/抗怪的二阶协战实体</strong>（如元素法阵、钢铁构装体、圣光审判剑、荒野灵狼或暗影机关雷）！</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#1f3328] font-bold text-yellow-200">Lv.30/60/90 突破</td>
                      <td class="p-1.5 border border-[#1f3328]">角色升到 30 / 60 / 90 级</td>
                      <td class="p-1.5 border border-[#1f3328]">每跨过一档永久白送 <strong>+1 所有技能等级</strong>（90级共白送 +3 全技能）！</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="p-3 bg-[#0b0f0d] border border-[#1f3328] space-y-2">
              <div class="font-bold text-amber-200 text-xs">2. 流派本命专武限制（拿错武器不能放技能 · 切路线自动发默认武器！）</div>
              <p class="text-[#c5dcd0]">就像弓箭手没拿弓射不出多重箭一样，所有<strong>绑定特定兵器的武技流派</strong>都有严格的武器校验——<strong>没拿对应武器时，专精技能会自动置灰禁用（角色只能打普通徒手搏击），装备栏也会阻止穿错武器</strong>：</p>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-[11px]">
                  <thead>
                    <tr class="bg-[#1b1a12] text-amber-200">
                      <th class="p-1.5 text-left border border-[#2c2a1e]">职业与路线</th>
                      <th class="p-1.5 text-left border border-[#2c2a1e]">必须装备的主手武器</th>
                      <th class="p-1.5 text-left border border-[#2c2a1e]">自动配发默认初始化武器</th>
                    </tr>
                  </thead>
                  <tbody class="text-[#dfd7c5]">
                    <tr>
                      <td class="p-1.5 border border-[#262419] font-bold text-emerald-200">逐风游侠 · 路线 A (弓马)</td>
                      <td class="p-1.5 border border-[#262419]"><strong>弓 或 弩</strong>（副手仅限箭袋或双持手弩）</td>
                      <td class="p-1.5 border border-[#262419]">猎人短弓 + 粗皮箭袋</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#262419] font-bold text-cyan-200">逐风游侠 · 路线 B (标枪马)</td>
                      <td class="p-1.5 border border-[#262419]"><strong>亚马逊标枪 或 战矛</strong>（可配盾牌）</td>
                      <td class="p-1.5 border border-[#262419]">罗格猎杀标枪</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#262419] font-bold text-purple-200">暮影刺客 · 路线 B (凤凰武学)</td>
                      <td class="p-1.5 border border-[#262419]"><strong>刺客拳爪</strong>（支持双爪双持格挡）</td>
                      <td class="p-1.5 border border-[#262419]">影铁腕爪</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#262419] font-bold text-amber-200">苦修蛮(A/B) / 圣堂(B) / 古祭司(B)</td>
                      <td class="p-1.5 border border-[#262419]"><strong>近战刀剑锤斧长柄 / 变形兽杖</strong>（禁拿弓弩）</td>
                      <td class="p-1.5 border border-[#262419]">苦修阔剑 / 圣堂连枷 / 铁木兽杖</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#262419] text-stone-300">苍穹 / 圣骸 / 司辰 / 圣堂A / 刺客A / 古祭司A</td>
                      <td class="p-1.5 border border-[#262419]">法系与机关流：<strong>自由法器/剑盾</strong>（精神剑、橡树连枷等通用）</td>
                      <td class="p-1.5 border border-[#262419]">学徒法球 / 祭司短剑等</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="text-[11px] text-amber-200/95">💡 <strong>防卡手贴心机制</strong>：建号或切换路线 A/B 时，系统会<strong>优先从你背包/仓库穿上符合该路线的最强武器，没有就免费发一把 0 门槛默认武器</strong>！万一不小心把武器拆了，去【✦ 角色】页点一下当前路线卡片就能立刻免费补领。</div>
            </div>
          </div>

          <div class="p-2.5 bg-[#0c120f] border border-[#233b2e] text-[11px] text-[#c7ddd0] leading-relaxed">
            <strong class="text-sky-300">🔓 难度与工坊高级配方解锁等级表</strong>：
            <strong>普通难度(Lv.1~35)</strong> 怪无免疫、最高掉 12# 符文，15粉尘搓黄宝珠 →
            <strong>通关普通D15巴尔进噩梦(推荐Lv.36+)</strong> 最高掉 21# 符文，15粉尘解锁 <strong>12%暗金彩虹刻面宝珠</strong> →
            <strong>Lv.60+</strong> 工坊解锁 <code class="text-amber-200 mono-num">45粉尘+1世界石</code> <strong>100%必出基石神珠</strong> →
            <strong>通关噩梦D15进地狱(推荐Lv.71+)</strong> 解锁 <strong>33#全符文、六系破免大板、红门三钥、四色洗点精华、WT0~WT3苦痛誓约</strong> →
            <strong>通关当前难度D15</strong> 解锁 <strong>⚡恐怖地带</strong> 与 <strong>🐄秘密奶牛关</strong> →
            <strong>Lv.93+</strong> 基德赌蓝项链合成必进 <code class="text-amber-200 mono-num">+2全技能/+20%FCR</code> 毕业手工橙链池！
          </div>
        </div>
        ` : ''}

        ${showSec('synergy') ? `
        <!-- 第三章：谐振体系详解 -->
        <div class="p-3.5 bg-[#141018] border border-purple-700/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2138] pb-2">
            <div class="text-sm font-bold text-purple-200">第三章 · 【谐振 Harmonic Synergy】详解 —— 老手伤害比新手高 10 倍的 4 个乘算秘诀</div>
            <span class="text-[11px] mono-num text-purple-300">核心口诀：硬点互协 × 职业资源锁档 × 2+3+华戒双满套 × 100%转伤超载</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] leading-relaxed">
            <div class="p-3 bg-[#0d0a10] border border-[#2c1f38] space-y-1.5">
              <div class="font-bold text-purple-300 text-xs">1. 技能「硬点互协谐振」—— 为什么要把同路线另外 3 个技能也点满？</div>
              <p class="text-[#cfc3da]"><strong>大白话区别</strong>：技能等级分两种——① 你升级<strong>亲手点进去的点数（叫「硬点」，最多 20 点）</strong>；② 装备词条加的 <code class="text-amber-200 mono-num">+所有技能</code>（叫「软点」）。<strong>只有亲手点的硬点会给同路线的伙伴技能提供独立百分比乘算增伤！</strong></p>
              <div class="p-2 bg-[#16111c] border border-purple-800/50 text-[#e4d7f2] mono-num">
                <strong>算账举例</strong>：电法只点满 20 级连锁闪电，单发打 <strong>1,000</strong> 伤；当你把同路线的【闪电箭】也亲手点满 20 级（每点送 +1.8% 独立协同 = <strong>+36%</strong>），再点满前两个机制技（再送 <strong>+38%</strong>），连锁闪电直接变成 <code class="text-amber-300">1000 × 1.36 × 1.38 = 1,877</code> 伤！
              </div>
            </div>

            <div class="p-3 bg-[#0d0a10] border border-[#2c1f38] space-y-1.5">
              <div class="font-bold text-emerald-300 text-xs">2. 「2+3+皇家华戒」双满套谐振 —— 为什么毕业装能同时亮两套满绿装？</div>
              <p class="text-[#cfc3da]">暗金戒指<strong>【赫拉迪姆皇家华戒】</strong>特效是：<strong>只要你身上某套绿装实穿了 ≥2 件，这套绿装所需的件数就自动 -1</strong>（最低仍需穿 2 件）。利用它就能拼出全游戏最强的<strong>「双满套同屏金光」</strong>：</p>
              <div class="p-2 bg-[#101813] border border-emerald-800/50 text-[#d1ece0] mono-num">
                <strong>算账举例（以刺客为例）</strong>：穿 <strong>2 件【夜刃渗透者之契】</strong>（头+手，原本就是2件满套）+ 穿 <strong>2 件【娜塔亚套】</strong>（胸+鞋，靠👑华戒 +1 直接达成 <strong>3/3 满套</strong>！）= <strong>只用 4 个防具格就拿齐两套满套大招</strong>，主手和副手两把武器槽 100% 腾空去拿双《马赛克》神爪！（第7页有全8职业抄作业表）
              </div>
            </div>

            <div class="p-3 bg-[#0d0a10] border border-[#2c1f38] space-y-1.5">
              <div class="font-bold text-orange-300 text-xs">3. 「100% 跨系转伤 + ★元素超载」谐振 —— 近战怎么吃法系破抗？</div>
              <p class="text-[#cfc3da]">在装备孔里镶嵌基石神珠<strong>【★凛冬夜刃(物转冰)】【★蚀骨毒舞(转毒)】【★炎誓裁决(物转火)】</strong>（或穿转伤暗金/特绿MI），你的旋风斩、盾击、双持砍击会 <strong>100% 从物理伤害变成对应的冰/毒/火元素伤害</strong>！</p>
              <div class="p-2 bg-[#1a120e] border border-orange-800/50 text-[#f2dccb] mono-num">
                <strong>算账举例</strong>：原本苦修蛮旋风斩砍「物理免疫怪」打 <strong>0 伤害</strong>；镶一颗【★凛冬夜刃】变成 100% 冰旋风后，不仅直接吃【冰破免大板】和随从《无限》<strong>-85% 减抗</strong>，如果副修选了冰系古祭司还会自动保持 <strong>100% 同系纯度吃满冰系独立穿抗与增伤</strong>，再镶一颗<strong>【★元素超载】</strong>（封印暴击换非物理直伤独立 <strong>×1.32</strong> 稳定乘区），输出稳定性与破壁效率质变！
              </div>
            </div>

            <div class="p-3 bg-[#0d0a10] border border-[#2c1f38] space-y-1.5">
              <div class="font-bold text-sky-300 text-xs">4. 职业专属能量条闭环谐振（恒温减帧 / 保球无限连踢）</div>
              <p class="text-[#cfc3da]">每个职业都有独特的战斗能量机制，卡准区间就能触发恐怖的循环质变：</p>
              <div class="p-2 bg-[#0f161c] border border-sky-800/50 text-[#cfe6f7] space-y-1">
                <div>· <strong>星界术士【炉温谐振】</strong>：路线 A 用 Gambit 把奥术炉温控在 <strong>58°~88° 黄金带</strong>，施法动作直接<strong>常驻快 2 帧</strong>（例如 9帧变 7帧 = 每秒出手快 28.6%）并白送 <code class="text-amber-200 mono-num">+35%FCR / +14%暴击 / -10%穿抗</code>；路线 B 蓄到 75°+ 提速 1 帧、满 80° 炸全场超新星！</div>
                <div>· <strong>暮影刺客【无相保球谐振】</strong>：正常放终结技会清空 3 颗武学聚气球；双持符文之语<strong>《马赛克》</strong>或镶<strong>【★无相聚气】</strong>后，最高 <strong>85% 概率放终结技不扣球</strong>，实现满 3 球凤凰炎雷风暴无限连踢！</div>
              </div>
            </div>
          </div>
        </div>
        ` : ''}

        ${showSec('ascension') ? `
        <!-- 第四章：升华体系详解 -->
        <div class="p-3.5 bg-[#16110e] border border-rose-700/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#36221c] pb-2">
            <div class="text-sm font-bold text-rose-200">第四章 · 【升华 Ascension】详解 —— 四维属性点到多少送隐藏被动？一件普通装备怎么四步变神装？</div>
            <span class="text-[11px] mono-num text-rose-300">跨线瞬间头顶自动弹出金翠【阶位升华圣环】庆典提示</span>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px] leading-relaxed">
            <div class="p-3 bg-[#0f0c0a] border border-[#33211b] space-y-2">
              <div class="font-bold text-amber-200 text-xs">1. 人物四维属性「隐藏觉醒线」与 25fps 帧率升华（含装备加成凑够总值即生效！）</div>
              <p class="text-[#d6c3b8]">加属性点不只是为了穿装备！当你面板上的<strong>总力量 / 总敏捷 / 总精力（底值 + 升级加点 + 装备护符加成）</strong>跨过下面 3 条金线时，系统立刻永久激活隐藏升华被动：</p>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-[11px]">
                  <thead>
                    <tr class="bg-[#211612] text-amber-200">
                      <th class="p-1.5 text-left border border-[#36231c]">总属性门槛</th>
                      <th class="p-1.5 text-left border border-[#36231c]">谁最该凑？</th>
                      <th class="p-1.5 text-left border border-[#36231c]">跨线白送的隐藏升华奖励</th>
                    </tr>
                  </thead>
                  <tbody class="text-[#e6d5cb]">
                    <tr>
                      <td class="p-1.5 border border-[#2e1e18] font-bold mono-num text-amber-300">⚔ 总力量 ≥ 156</td>
                      <td class="p-1.5 border border-[#2e1e18]">拿精神统盾法系 / 重装近战</td>
                      <td class="p-1.5 border border-[#2e1e18]">激活<strong>【重装君主统御】</strong>：<strong>+4% 物理减伤(DR) + 8% 四系全抗 + 5% 压碎打击(CB)</strong>，且刚好穿起 4 孔统治者大盾！</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#2e1e18] font-bold mono-num text-cyan-300">🗡 总敏捷 ≥ 136</td>
                      <td class="p-1.5 border border-[#2e1e18]">幻化剑近战 / 弓标游侠 / 圣盾格挡流</td>
                      <td class="p-1.5 border border-[#2e1e18]">激活<strong>【幻化剑圣极意】</strong>：<strong>+10% 攻速(IAS) + 6% 压碎(CB) + 暴击伤害倍率从 1.50× 提升至 1.65×</strong>！（游侠堆到 <strong>183 敏捷</strong>再升华 <strong>100% 满穿刺箭</strong>；持真盾职业按敏捷动态追满 <strong>75% 格挡上限</strong>）</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#2e1e18] font-bold mono-num text-purple-300">🔮 总精力 ≥ 120</td>
                      <td class="p-1.5 border border-[#2e1e18]">苍穹 / 圣骸 / 司辰等法系流派</td>
                      <td class="p-1.5 border border-[#2e1e18]">激活<strong>【赫拉迪姆冥思护盾】</strong>：<strong>+6% 快速施法(FCR) + 22%~32% 挨打由法力条代扣生命</strong>，且每点精力按 <strong>+1.0%</strong> 汇入桶 2 法系加法增伤池（与力量/敏捷严格平权）！</td>
                    </tr>
                    <tr>
                      <td class="p-1.5 border border-[#2e1e18] font-bold mono-num text-emerald-300">⏱ 速度跨帧断点</td>
                      <td class="p-1.5 border border-[#2e1e18]">全职业通用（详见第 4 页）</td>
                      <td class="p-1.5 border border-[#2e1e18]">FCR 或 IAS 每跨过一档降低 1 帧（如 8帧→7帧），每秒出手次数立刻独立提升 <strong>+14.3%</strong>！其余点数全灌<strong>体力 VIT</strong>撑高血池。</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="p-3 bg-[#0f0c0a] border border-[#33211b] space-y-2">
              <div class="font-bold text-fuchsia-200 text-xs">2. 装备圣物「四步终局锻造升华流水线」（在【⚒ 祭坛】或行囊原地铁匠台操作）</div>
              <p class="text-[#d6c3b8]">打到一件好暗金或黄装只是开始！按下面 <strong>1 → 2 → 3 → 4 顺序</strong>改造（<strong>注意：第 4 步瓦尔腐化一旦执行就会彻底封死结构，所以一定要留到最后一步再点！</strong>）：</p>
              <div class="space-y-1.5 text-[11px]">
                <div class="p-2 bg-[#17120e] border border-[#38291e]">
                  <strong class="text-amber-300">第 1 步 · 底材二段升阶（提白字底伤/基础护甲）</strong>：低级图掉的暗金武器/防具白字低？去工坊用 <code class="mono-num text-amber-200">8#+10#+3碎块</code> 升为<strong>扩展级</strong>，再用 <code class="mono-num text-amber-200">18#+21#+5碎块</code> 升为<strong>精华级</strong>！<em>神级技巧：无形次元剑升阶为【幻化之刃】后，既保留 1.5 倍无形高白字，又获得幻化之刃天生永不磨损！</em>
                </div>
                <div class="p-2 bg-[#17120e] border border-[#38291e]">
                  <strong class="text-orange-300">第 2 步 · FP 锻造潜能精铸（做好黄装/橙装狗粮）</strong>：亮金装和 Lv.93 手工橙装自带 <code class="mono-num text-amber-200">FP 锻造潜能</code>，可在工坊定向升级词缀数值或洗掉废词缀，打造出 4 条极品词缀的「祭品黄装」。
                </div>
                <div class="p-2 bg-[#17101c] border border-purple-800/60">
                  <strong class="text-purple-300">第 3 步 · 特绿 (MI) 定点刷取与套装同套转换</strong>：五幕家族与首领掉落带固定机制的专属特绿（支持 FP 洗练随机栏），重复套装部件可在工坊同套转换补齐缺件！
                </div>
                <div class="p-2 bg-[#1d1014] border border-rose-800/60">
                  <strong class="text-rose-300">第 4 步 · 世界之石瓦尔腐化（终极赌神运一锤定音）</strong>：消耗 1 枚世界之石碎片对未上锁装备腐化——<strong>28%</strong> 觉醒 <code class="mono-num text-amber-200">+1全技能 / +10%FCR / -8%敌抗</code> 逆天基底；<strong>24%</strong> 满孔或 <code class="mono-num text-amber-200">+15%全抗</code>；<strong>24%</strong> 全词缀数值直接膨胀 <code class="mono-num text-amber-200">+25%</code>；<strong>24% 惨遭砖化退化成普通黄装</strong>（只有一件的命根子装备请务必先点亮 <span class="text-amber-300 font-bold">🔒 锁定保护</span> 防止误点）！
                </div>
              </div>
            </div>
          </div>
        </div>
        ` : ''}

        <!-- 第五章：Core-Sim v2 4×4 跨标签形态蜕变基石矩阵 & 第 5 主动槽 oskill 图鉴 -->
        <div class="p-3.5 bg-[#0f1318] border border-teal-700/60 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-teal-900/60 pb-2">
            <div class="text-sm font-bold text-teal-200">第五章 · Core-Sim v2 【4×4 跨标签蜕变基石全景矩阵】与【第 5 主动槽 oskill 图鉴】</div>
            <span class="text-[11px] mono-num text-teal-300">当前命中：${liveTagKs.matrixKey} → ${liveTagKs.displayTitle} (${secSpent >= 6 ? '★已激活' : `差${6 - secSpent}点激活`} · 统一预算 20BP)</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-[11px]">
              <thead>
                <tr class="bg-[#131d24] text-teal-200 mono-num">
                  <th class="p-1.5 text-left border border-[#243642]">主攻投射 \ 副修赋能</th>
                  <th class="p-1.5 text-left border border-[#243642]">⚡ Tempest (疾风超频)</th>
                  <th class="p-1.5 text-left border border-[#243642]">☄ Cataclysm (灾变坍缩)</th>
                  <th class="p-1.5 text-left border border-[#243642]">🩸 Slaughter (杀戮处决)</th>
                  <th class="p-1.5 text-left border border-[#243642]">🛡 Bastion (壁垒统御)</th>
                </tr>
              </thead>
              <tbody>
                ${(['Strike', 'Barrage', 'Field', 'Command'] as const).map(dTag => {
                  const rowLabels: Record<string, string> = {
                    Strike: '⚔ Strike (近战打击)',
                    Barrage: '🏹 Barrage (弹幕齐射)',
                    Field: '🔯 Field (领域力场)',
                    Command: '🐺 Command (统御构装)',
                  };
                  const cols = (['Tempest', 'Cataclysm', 'Slaughter', 'Bastion'] as const).map(iTag => {
                    const mKey = `${dTag}×${iTag}`;
                    const cellSpec = KEYSTONE_MATRIX_16_V2[mKey];
                    const isHit = liveTagKs.matrixKey === mKey;
                    return `<td class="p-1.5 border ${isHit ? 'border-amber-400 bg-amber-950/65 text-amber-100' : 'border-[#1f2e38] bg-[#0b0f13] text-[#c8d5de]'} align-top">
                      <div class="font-bold ${isHit ? 'text-amber-300' : 'text-teal-200'}">${isHit ? `★ ${liveTagKs.displayTitle}` : cellSpec.defaultTitle}</div>
                      <div class="text-[10px] opacity-90 mt-0.5">${cellSpec.mechanicSummary}</div>
                    </td>`;
                  }).join('');
                  return `<tr><td class="p-1.5 border border-[#243642] bg-[#10171d] font-bold text-amber-200 mono-num">${rowLabels[dTag]}</td>${cols}</tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="pt-1 space-y-1.5">
            <div class="text-xs font-bold text-amber-200">★ 第 5 主动技能槽（装备赋予 <code class="mono-num text-amber-300">oskill</code>）首批 7 大跨职技能与切手防火墙（同职封顶 +3 · 仅增益/聚气允许 4 帧副手切手施放）：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              ${listRegisteredOskillsV2().map(osk => `
                <div class="p-2 rounded bg-[#0b0e12] border border-[#27323d] space-y-0.5">
                  <div class="flex items-center justify-between gap-1">
                    <strong class="text-amber-200">${osk.name}</strong>
                    <span class="text-[10px] mono-num px-1.5 py-0.2 rounded border ${osk.allowWeaponSwapCast ? 'border-cyan-600/70 bg-cyan-950/70 text-cyan-200' : 'border-amber-700/70 bg-amber-950/70 text-amber-200'}">${osk.allowWeaponSwapCast ? `允许副手(${osk.swapCastCostFrames}F)` : '限主手激活栏'}</span>
                  </div>
                  <div class="text-[10px] text-[#9fb1bf]">${osk.defaultGambitRuleDesc}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderCodexGlobalSearchHtml(q, clvl) {
    const rwHtml = this.renderCodexRunewordsHtml(q);
    const uniqHits = UNIQUES.filter(u =>
      u.name.toLowerCase().includes(q) ||
      BASES[u.baseId].name.toLowerCase().includes(q) ||
      u.mods.some(([st, , mx]) => formatStatLine(st, mx).toLowerCase().includes(q))
    );
    const setHits = SET_ITEMS.filter(si => {
      const fam = SET_FAMILIES[si.setId];
      return si.name.toLowerCase().includes(q) ||
        (fam && fam.name.toLowerCase().includes(q)) ||
        BASES[si.baseId].name.toLowerCase().includes(q) ||
        si.mods.some(([st, mx]) => formatStatLine(st, mx).toLowerCase().includes(q));
    });
    const jewelHits = HORADRIC_JEWELS.filter(jw =>
      jw.name.toLowerCase().includes(q) || jw.short.toLowerCase().includes(q) || jw.desc.toLowerCase().includes(q)
    );
    const craftAndEndgameGuides = [
      { title: '共鸣体系总览：双职同系极化共鸣 / 异系破壁共鸣 / 星盘符文共鸣(+35%/级) / 圣杯冠冕共鸣', tag: '圣典第8页 · 特有构建百科', body: '主副同伤害元素触发【同系极化共鸣】(最高-12%穿抗+28%独立增伤，支持100%跨系转伤动态匹配)；不同系触发【异系破壁共鸣】(+急速/+10%减伤+主系免疫时自动异系破免追击)；星盘高塔符文共鸣每级+35%符文掉率；圣杯收集达35%/65%/90%解锁+8%~15%总增伤与符语保底（离线挂机上限固定72h，不受圣杯增幅）！' },
      { title: '解锁与专武规则：副修6点基石觉醒 / 18点二阶显化 / 流派本命专武限制与默认配武 / 工坊难度门禁', tag: '圣典第8页 · 特有构建百科', body: '副修满6点解锁双职基石(1.12×独立乘区)，满18点解锁跨界实体二阶战场显化；游侠A必持弓弩、游侠B必持标枪、刺客B必持拳爪、苦修/圣堂B/古祭司B必持近战或变形兵刃(未装备时禁放对应武技，切换路线自动配发默认初始武器)；噩梦Lv.36+解锁15粉尘刻面池，Lv.60+解锁世界石凝练基石珠，地狱解锁破免板与苦痛誓约WT0~WT3！' },
      { title: '谐振体系总览：技能硬点互协谐振 / 司辰恒温减帧 & 马赛克保球谐振 / 2+3+华戒双满套 / 基石转伤超载', tag: '圣典第8页 · 特有构建百科', body: '亲手投入的基础技能硬点(1~20)触发同路线双主攻(+20%~36%)与机制槽(+38%)互协谐振；司辰A锁[58..88]恒温直减2帧，马赛克/无相聚气85%不耗球连踢；皇家华戒使套装需求-1实现2件双职套+(N-1)件主套双满套同屏谐振；★元素超载关闭暴击换非物理直伤×1.32稳定独立乘区！' },
      { title: '升华体系总览：四维觉醒(156力/136敏/120精)与25fps档位突破升华 + 圣物四重锻造升华链', tag: '圣典第8页 · 特有构建百科', body: '跨越156力/136敏(1.62×暴伤)/120精或更低FCR/IAS/FHR动作帧即触发阶位升华圣环；装备可通过①底材二段升阶(普通→扩展→精华) → ②FP潜能精铸 → ③特绿定点精铸与地狱天然★T0超越追猎 → ④世界之石瓦尔腐化(28%神级+1技能/-8%敌抗基底)完成四重终局升华！' },
      { title: '56双职组合四维属性与65/35技能加点总纲 (156力/136敏/120精)', tag: '圣典第3页 · 一键配点', body: '156力激活【君主统御】(+4%物免/+8%全抗/+5%CB)；136敏激活【剑圣极意】(+10%IAS/+6%CB/1.62×暴伤，主修游侠额外享远程ED与183敏100%满穿刺)；120精激活【冥思护盾】(22%~32%法力抵伤+6%FCR，每点精力+1.0%汇入桶2法系加法池与武学/远程平权，镶★元素超载时0敏捷)；体力享CTA施放120s快照与古祭司橡木/苦修战旗(+12%)乘算。切至第3页可查看全部56种组合精确配比并一键套用！' },
      { title: '施法者手工橙链 (2/20 神链配方)', tag: '祭坛 · 手工铸造', body: '8# 拉尔 (Ral) + 12 奥术粉尘 · 角色达 Lv.93 配合基德蓝链使 craftedIlvl ≥ 90 解锁 +2 全技能与最高 +20% FCR，现支持 FP 定向锁词洗练与升档！' },
      { title: '鲜血压碎手套 (20IAS/10CB 屠魔橙手)', tag: '祭坛 · 手工铸造', body: '9# 欧特 (Ort) + 10 奥术粉尘 · 固定附带 6%~10% 压碎打击 (CB) + 吸血 + 生命，可随出 +20% IAS 冲击物理/弓马毕业护手！' },
      { title: '鲜血系吸血橙戒 & 断疗重扣带', tag: '祭坛 · 手工铸造', body: '鲜血戒 (12# Sol + 10粉尘：吸血+力量+生命) · 鲜血重腰带 (7# Tal + 10粉尘：15~35% 撕裂流血锁死红门三魔神回血 + 24%FHR)！' },
      { title: '地狱四色首领精华 & 赦免徽章 (无限洗点)', tag: '祭坛 · 终局秘境', body: '地狱难度击败 D5 安达利尔/督瑞尔(扭曲精华)、D10 墨菲斯托(充能精华)、混沌恐惧魔君(燃烧精华)、D15 巴尔(腐败精华)，四色各1枚在祭坛【终局秘境】熔铸【赦免徽章】(+1 洗点次数)！' },
      { title: '🐄 秘密奶牛关 (哞哞牧场底材圣地)', tag: '祭坛 · 终局秘境', body: '当前难度通关 D15 巴尔后在祭坛【终局秘境】开启（5波高密狂牛+牛魔王），82% 高多孔率专产 3~4 孔执政官/君主盾/6孔无形巨神之刃与彩虹刻面宝珠！' },
      { title: '赫拉迪姆同套绿装定向转换祭坛', tag: '祭坛 · 手工铸造', body: '消耗任意未上锁闲置绿色套装部件 + 10 奥术粉尘 + 2 铁匠碎块，必定重铸为同套装家族（8大职业主套 + 4套跨专精双职2件契约套）的其他缺失部位！' },
      { title: '★100% 跨系伤害转化 & 双职 2 件契约套', tag: 'v65 · 跨系构建', body: '镶嵌【★凛冬夜刃 / ★蚀骨毒舞 / ★炎誓裁决】基石宝珠或穿戴转伤暗金/2件双职套，可将双持/旋风/盾击 100% 转化为冰冷/剧毒/烈焰伤害，动态激活元素破免板、同系纯度穿抗与 ★元素超载(×1.32)！' },
      { title: '⚡双手原初雷霆 · 🔯双弩审判封印 · 🛡RATA反伤 · 🩸法吸与五幕魔神特绿(MI)', tag: 'v65 · 五大流派', body: '双手重武《原初雷怒》100%引爆雷霆链；游侠双持《净罪连发手弩》铺设脚下审判封印阵并发射WPS爆裂火雷弹；《荆棘壁垒》将总护甲与格挡折算入主攻(RATA)；《鲜血盛宴》赋予法术吸血；击败第1~5幕魔神更可定点刷出专属技能异变【特绿MI】！' }
    ].filter(g => (g.title + g.tag + g.body).toLowerCase().includes(q));
    const ksHits = Object.entries(KEYSTONE_MAP).filter(([k, v]) => v.name.toLowerCase().includes(q) || v.desc.toLowerCase().includes(q));
    return `
      <div class="space-y-3 text-xs">
        <div class="flex items-center justify-between text-[#cbb48c]">
          <span>圣典全局检索「<strong>${String(this.codexQuery || q).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}</strong>」匹配结果：</span>
          <button type="button" id="btnClearCodexSearch" class="ruin-btn px-2 py-0.5 text-[11px]">清除检索返回原章节</button>
        </div>
        ${rwHtml}
        ${uniqHits.length > 0 ? `
          <div class="space-y-1.5 pt-2 border-t border-[#2a231b]">
            <div class="font-bold text-[#d8c39e]">匹配的传世暗金装备 (${uniqHits.length})：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${uniqHits.map(u => `<div class="p-2.5 bg-[#12100e] border border-[#2c241c]"><div class="q-unique font-bold">${u.name} (${BASES[u.baseId].name} · qlvl ${u.qlvl})</div><div class="text-[11px] mono-num text-[#8ab4d6] mt-0.5">${u.mods.map(([st, mn, mx]) => formatStatLine(st, mx)).join(' · ')}</div></div>`).join('')}
            </div>
          </div>
        ` : ''}
        ${setHits.length > 0 ? `
          <div class="space-y-1.5 pt-2 border-t border-[#2a231b]">
            <div class="font-bold q-set">匹配的绿色职业套装 (${setHits.length})：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${setHits.map(si => {
                const fam = SET_FAMILIES[si.setId];
                return `<div class="p-2.5 bg-[#111712] border border-[#28472e]"><div class="q-set font-bold">${si.name} [${fam ? fam.name.split(' ')[0] : si.setId}]</div><div class="text-[11px] mono-num text-[#9ed6a8] mt-0.5">${si.mods.map(([st, v]) => formatStatLine(st, v)).join(' · ')}</div></div>`;
              }).join('')}
            </div>
          </div>
        ` : ''}
        ${jewelHits.length > 0 ? `
          <div class="space-y-1.5 pt-2 border-t border-[#2a231b]">
            <div class="font-bold text-fuchsia-300">匹配的赫拉迪姆终局宝珠 (${jewelHits.length})：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${jewelHits.map(jw => `<div class="p-2.5 bg-[#16111a] border border-purple-800/60"><div class="${jw.cls} font-bold">${jw.name}</div><div class="text-[11px] text-stone-300 mt-0.5">${jw.desc}</div></div>`).join('')}
            </div>
          </div>
        ` : ''}
        ${craftAndEndgameGuides.length > 0 ? `
          <div class="space-y-1.5 pt-2 border-t border-[#2a231b]">
            <div class="font-bold q-crafted">匹配的手工橙装配方与终局秘境机制 (${craftAndEndgameGuides.length})：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${craftAndEndgameGuides.map(g => `<div class="p-2.5 bg-[#17120e] border border-orange-800/50"><div class="flex items-center justify-between"><span class="q-crafted font-bold">${g.title}</span><span class="text-[10px] text-amber-300 mono-num">${g.tag}</span></div><div class="text-[11px] text-stone-300 mt-0.5">${g.body}</div></div>`).join('')}
            </div>
          </div>
        ` : ''}
        ${ksHits.length > 0 ? `
          <div class="space-y-1.5 pt-2 border-t border-[#2a231b]">
            <div class="font-bold text-[#d8c39e]">匹配的 65/35 双专精蜕变基石 (${ksHits.length})：</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${ksHits.map(([, v]) => `<div class="p-2.5 bg-[#12100e] border border-[#3a2f22]"><div class="text-[#e8ca88] font-bold">${v.name}</div><div class="text-[11px] text-[#a99b88] mt-0.5">${v.desc}</div></div>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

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
      this.renderCampfireSelectorUI();
    });
    document.getElementById('btnCampfireRosterConfirmEnter')?.addEventListener('click', () => {
      if (typeof ChronicleRuntime === 'undefined' || !this.campfirePreviewSlotId) return;
      const target = (ChronicleRuntime.slots || []).find((s: any) => s.slotId === this.campfirePreviewSlotId);
      if (!target || (target.realm === 'hardcore' && target.isFallenHardcore)) {
        showToast('已陨落的专家先驱为只读纪念档案，不可继续征途。', 'warn');
        return;
      }
      if (typeof SoundFx !== 'undefined' && SoundFx.campfireConfirmStep) SoundFx.campfireConfirmStep('armor_clink');
      ChronicleRuntime.loadSlotIntoLiveGame(target.slotId, false);
      this.closeCampfireHall();
      switchMainTab('battle');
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
    document.getElementById('btnCampfireQuickStartLv1')?.addEventListener('click', () => {
      if (this.campfireInFlightCreate) return;
      const defaultName = MASTERY_DEFS[this.campfirePri]?.defaultHero || '奥尔德林';
      const secId = (this.campfireSec && this.campfireSec !== this.campfirePri)
        ? this.campfireSec
        : (listMasteryPluginsV2().find(p => p.id !== this.campfirePri)?.id || 'horadric_arcanist');
      const chosenRoute = this.campfireRoute || 'A';
      this.campfireInFlightCreate = true;
      try {
        if (ChronicleRuntime.createNewCharacterSlot(defaultName, 'softcore', this.campfirePri, secId, 'pure_zero_legacy_lv1', chosenRoute)) {
          const v41Bridge = (globalThis as any).PerpetualDuskV41;
          if (v41Bridge && typeof v41Bridge.syncV41FromHostHero === 'function') {
            void v41Bridge.syncV41FromHostHero(defaultName, 'softcore', this.campfirePri, chosenRoute);
          }
          if (typeof SoundFx !== 'undefined' && SoundFx.forgeAwakenChord) SoundFx.forgeAwakenChord();
          this.closeCampfireHall();
          switchMainTab('battle');
          pushLog(`新先驱「${defaultName}」点燃篝火踏入罗格营地（Lv.1 推荐开局）。`, 'q-unique font-bold');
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
    const syncCampfireArchiveModalFields = () => {
      const txt = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode');
      const hint = document.getElementById('campfireArchiveStatusHint');
      if (typeof ChronicleRuntime !== 'undefined') {
        const code = typeof ChronicleRuntime.exportArchiveString === 'function' ? ChronicleRuntime.exportArchiveString() : '';
        if (txt) txt.value = code;
        if (hint) {
          const cnt = Array.isArray(ChronicleRuntime.slots) ? ChronicleRuntime.slots.length : 0;
          hint.textContent = `当前名册: ${cnt} 位先驱 · CRC32: ${ChronicleRuntime.lastCrc32 || '00000000'}`;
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
    document.getElementById('btnCampfireExportArchive')?.addEventListener('click', () => {
      if (typeof ChronicleRuntime === 'undefined' || typeof ChronicleRuntime.exportArchiveString !== 'function') return;
      const code = ChronicleRuntime.exportArchiveString();
      const txt = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode');
      if (txt) {
        txt.value = code;
        txt.focus();
        txt.select();
      }
      syncCampfireArchiveModalFields();
      try { navigator.clipboard?.writeText?.(code); } catch {}
      showToast('已生成带 CRC32 校验的全库存档码！', 'gold');
    });
    document.getElementById('btnCampfireImportArchive')?.addEventListener('click', async () => {
      if (typeof ChronicleRuntime === 'undefined' || typeof ChronicleRuntime.importArchiveString !== 'function') return;
      const raw = document.querySelector<HTMLTextAreaElement>('#txtCampfireArchiveCode')?.value || '';
      const ok = await ChronicleRuntime.importArchiveString(raw);
      if (ok) {
        document.getElementById('campfireArchiveManageModal')?.classList.add('hidden');
        this.openCampfireHall();
      }
    });

    const stepPioneer = (delta: number) => {
      const allP = this.getCampfireArcOrder(listMasteryPluginsV2());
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
        if (!sid) return;
        if (this.campfireArmedDeleteSlotId !== sid) {
          this.campfireArmedDeleteSlotId = sid;
          this.campfirePreviewSlotId = sid;
          this.renderCampfireSelectorUI();
          return;
        }
        this.campfireArmedDeleteSlotId = null;
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.deleteSingleHeroEverywhere === 'function') {
          void v41Bridge.deleteSingleHeroEverywhere(sid);
        }
        return;
      }
      if ((e.target as HTMLElement).closest('#btnCampfireRosterDeleteSelected')) {
        const slotsNow = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? (ChronicleRuntime.slots || []) : [];
        const selObj = slotsNow.find((x: any) => x.slotId === this.campfirePreviewSlotId) || slotsNow[0];
        if (!selObj) return;
        if (this.campfireArmedDeleteSlotId !== selObj.slotId) {
          this.campfireArmedDeleteSlotId = selObj.slotId;
          this.campfirePreviewSlotId = selObj.slotId;
          this.renderCampfireSelectorUI();
          return;
        }
        this.campfireArmedDeleteSlotId = null;
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.deleteSingleHeroEverywhere === 'function') {
          void v41Bridge.deleteSingleHeroEverywhere(selObj.slotId);
        }
        return;
      }
      const prevSlotBtn = (e.target as HTMLElement).closest('[data-camp-preview-slot]');
      if (prevSlotBtn) {
        // 单击仅更新预览，不切换实际角色槽 (F03)
        this.campfireArmedDeleteSlotId = null;
        this.campfirePreviewSlotId = prevSlotBtn.getAttribute('data-camp-preview-slot');
        this.renderCampfireSelectorUI();
        return;
      }
      const enterBtn = (e.target as HTMLElement).closest('[data-camp-enter-slot]');
      if (enterBtn && typeof ChronicleRuntime !== 'undefined') {
        const sid = enterBtn.getAttribute('data-camp-enter-slot');
        ChronicleRuntime.loadSlotIntoLiveGame(sid, false);
        this.closeCampfireHall();
        switchMainTab('battle');
        return;
      }
    });

    // 步骤 4 唯一正式创建提交点【点燃篝火】（单在途锁防重 F09，正式开局零沙盒资产 F07）
    document.getElementById('btnStartPureZeroLegacyLv1')?.addEventListener('click', () => {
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
        if (ChronicleRuntime.createNewCharacterSlot(nmVal.normalizedName, realm, this.campfirePri, secId, 'pure_zero_legacy_lv1', chosenRoute)) {
          const v41Bridge = (globalThis as any).PerpetualDuskV41;
          if (v41Bridge && typeof v41Bridge.syncV41FromHostHero === 'function') {
            void v41Bridge.syncV41FromHostHero(nmVal.normalizedName, realm, this.campfirePri, chosenRoute);
          }
          if (typeof SoundFx !== 'undefined' && SoundFx.forgeAwakenChord) SoundFx.forgeAwakenChord();
          this.closeCampfireHall();
          switchMainTab('battle');
          pushLog(`新先驱「${nmVal.normalizedName}」点燃篝火踏入罗格营地（Lv.1 正式域开局）。`, 'q-unique font-bold');
        }
      } finally {
        this.campfireInFlightCreate = false;
      }
    });

    // 战场经验条与角色卡点击一键跳转 [C] 角色面板
    document.getElementById('view-battle')?.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('[data-goto-charsheet]')) {
        switchMainTab('character');
      }
    });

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
      this._pendingCharUiPlanKind = planKind;
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="font-semibold text-[#E9D8B7]">待确认方案预览：${summaryZh}</div>
        <div class="text-[11px] text-[#9C907E]">确认前不会修改角色属性、技能或消耗资源；点击取消将原样返回。</div>
        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" data-char-plan-cancel="1" class="min-h-[36px] px-3 py-1 bg-[#151310] border border-[#332C23] text-[#C8BBA5]">取消</button>
          <button type="button" data-char-plan-confirm="1" class="min-h-[36px] px-3.5 py-1 ruin-btn-ember font-bold text-xs">确认执行</button>
        </div>
      `;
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
      openCharAllocPreview('str156', '重装流配点（力量补至 156，其余剩余属性点投入体力；不消耗技能点）')
    );
    document.getElementById('btnSmartAlloc136DexVit')?.addEventListener('click', () =>
      openCharAllocPreview('dex136', '敏捷流配点（敏捷补至 136，其余剩余属性点投入体力；不消耗技能点）')
    );
    document.getElementById('btnSmartAlloc120EneVit')?.addEventListener('click', () =>
      openCharAllocPreview('ene120', '秘法流配点（精力补至 120，其余剩余属性点投入体力；不消耗技能点）')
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
        }
        void syncV41HeroProgressionFromHostSlotV4(ChronicleRuntime.getActiveSlot()).then(() => renderAll());
        return;
      }
      const docBtn = target.closest('[data-switch-doctrine]');
      if (docBtn) {
        this.switchDoctrine(docBtn.getAttribute('data-switch-doctrine'));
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
        this.codexTab = target;
        this.codexQuery = '';
        const _codexSearchEl = document.querySelector<HTMLInputElement>('#inpInGameCodexSearch');
        if (_codexSearchEl) _codexSearchEl.value = '';
        switchMainTab('codex');
        this.syncCodexTabButtonsUI();
        this.renderCodexView(true);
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
            showToast('已按 V3 方案槽规则完成切换！', 'gold');
            this.renderCharacterSheetView();
          } else {
            showToast(res.reason || '方案切换条件未满足', 'warn');
          }
          return;
        }

        if ((e.target as HTMLElement).closest('[data-v3-goto-codex-gap]')) {
          const gAny = Game as any;
          if (!Array.isArray(gAny._crossPageOriginStack)) gAny._crossPageOriginStack = [];
          gAny._crossPageOriginStack.push({
            tab: 'character',
            identitySig: `${sl.realm}:${sl.slotId}`,
            codexTab: this.codexTab || 'walkthrough',
            codexQuery: this.codexQuery || '',
            scrollY: typeof window !== 'undefined' ? window.scrollY || 0 : 0,
          });
          if (gAny._crossPageOriginStack.length > 8) gAny._crossPageOriginStack.shift();
          sess.locationStack.navigateTo({
            domain,
            slotId: sl.slotId,
            contentRev: sess.getDomainSnapshot(domain).contentRev,
            target: {
              page: 'codex',
              section: 'proprietary_systems',
              entryKind: 'mastery',
              entryId: sl.primaryMastery,
              anchor: null,
              filter: {},
              scroll: 0,
              focusKey: 'codex:proprietary_systems',
            },
          });
          this.codexTab = 'proprietary_systems';
          this.codexSelectedPri = sl.primaryMastery;
          this.codexSelectedSec = sl.secondaryMastery;
          switchMainTab('codex');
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
          const g = globalThis as any;
          if (typeof g.copyTextSafe === 'function') g.copyTextSafe(enc.shareCode);
          showMsg('✓ 已导出标准 PD3.1 构筑分享码并复制（纯目标描述，不含任何造物指令）。', true);
          showToast('已导出 PD3.1 构筑目标分享码！', 'gold');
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
            showToast('已将 PD3.1 分享码导入为当前角色构筑目标草稿！', 'gold');
            this.renderV3CharacterPresetsAndSharePanel(sl);
          } else {
            showMsg(`✕ ${commitGoal.reason}`, false);
          }
        }
      });
    }
  }
});
