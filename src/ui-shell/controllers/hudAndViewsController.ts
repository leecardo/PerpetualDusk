/**
 * Reactive View Reconcilers (`src/ui-shell/controllers/hudAndViewsController.ts`)
 * Driven unidirectionally by `coreSimStore` snapshot updates.
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, JEWEL_MAP, AFFIX_POOL, ATLAS_NODES, MERC_ARCHETYPES,
  MASTERY_DEFS, MASTERY_DOCTRINES, DIFFICULTY_TIERS, formatStatLine,
  getUniqueGrailRarityTier, getSetGrailRarityTier, calcRunewordEquipLevelInfo, isOriginalRuneword,
  matchesRunewordBase
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import { coreSimStore } from '../../core-sim/store';
import {
  calcSorcCastFrames, calcSorcFhrFrames, calcMercJabFrames, probeNextBp,
  getGrailBonuses, getActiveDifficultySpec, checkCanEquipToTarget,
  getActiveMercSpec, isItemCompatibleWithActiveMercWeapon, getMercTargetSlotForHeroGear,
  getActiveDoctrineCode, getActiveDamageProfile, calcMonsterHitChance,
  getEffectiveHeroSkillBonus, getHeroAggregatedStats, getMercAggregatedStats,
  getActiveMasteryKit, getDynamicGambitLabel, calcMasteryActionFrames,
  getMobilityProfile, isItemIndestructible, getUsedSocketCount,
  resolveSocketedJewelLabel, formatAllowedClassesLabel, getItemAllowedClasses,
  CLAW_BASE_IDS, WARRIOR_DUAL_WIELD_BASE_IDS, HAND_XBOW_BASE_IDS, checkWeaponOffhandPairCompat, isCraftableRareOrOrange, findItemAnywhere, getAllOwnedItems,
  Stage6Runtime, GheedGambleRuntime, MonsterEcologyRuntime, Stage7Runtime,
  ItemProcRuntime, ChronicleRuntime, calcEffectiveUniqueMf,
  calcEnemyEffectiveLightRes, getActiveMasteryKey, uid,
  getHeroXpProgressSnapshot, getItemSlotCategoryMeta, analyzeDuplicateRelics, GAMBIT_PRESET_SPECS, getActiveGambitPresetId,
  getMercBuybackCost, getGambitThresholdMeta, resolveRunewordModifierRange,
  getMasteryPluginV2, getPrimaryDoctrineV2
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { ProgressiveUiRuntime, Stage9Runtime, refreshAutoEquipButtonsUI } from './ceremonyAndStageUiController';
import { RuinsUxRuntime } from './ruinsUxController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { InventoryWorkspace, hasInventoryUiDeps, registerInventoryUiDeps } from './inventoryWorkspaceController';
import { switchMainTabUi, syncWorkshopTabStyles } from './eventRouter';

export function pushLog(msg, cls = 'text-stone-300') {
  const sec = (Game.combat.tick / 25).toFixed(1);
  Game.combat.logs.unshift({ sec, msg, cls });
  if (Game.combat.logs.length > 45) Game.combat.logs.pop();
  renderCombatLogs();
}

export function showToast(text, tone = 'info') {
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  const borderMap = {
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

export function qualityCssClass(item) {
  if (!item) return 'text-stone-400';
  if (item.isMonsterInfrequent) return 'text-lime-300 font-bold';
  if (item.activeRunewordId) return 'q-unique';
  return 'q-' + item.quality;
}

export function renderHud() {
  const bagCntGlobal = document.getElementById('bagCountLabel');
  if (bagCntGlobal) bagCntGlobal.textContent = String(Game.bag.length);
  const bagMaxGlobal = document.getElementById('bagMaxCapLabel');
  if (bagMaxGlobal && typeof Stage6Runtime !== 'undefined') bagMaxGlobal.textContent = String(Stage6Runtime.getEffectiveBagCapacity());
  const st = getHeroAggregatedStats();
  const castBp = probeNextBp(st.faster_cast_rate, v => calcSorcCastFrames(v, false));
  const lightBp = probeNextBp(st.faster_cast_rate, v => calcSorcCastFrames(v, true));
  const fhrBp = probeNextBp(st.faster_hit_recovery, v => calcSorcFhrFrames(v));
  const effMf = calcEffectiveUniqueMf(st.magic_find);

  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0];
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

  const mKeyHud = getActiveMasteryKey();
  const kitHud = getActiveMasteryKit();
  const mDefHud = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[mKeyHud]) ? MASTERY_DEFS[mKeyHud] : { short: '先驱', name: '苍穹司祭' };
  const mainActF = calcMasteryActionFrames('chain_light', st);
  const mobHud = getMobilityProfile(st);
  const primaryBpPill = mKeyHud === 'storm_sorcery'
    ? (kitHud.doctrine === 'B'
      ? `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="凛冬陨火标准冰火FCR档位：9/20/37/63/105/200">冰火施法 ${castBp.curF}帧 (${st.faster_cast_rate}%${castBp.nextVal ? ` · 差${castBp.diff}%升档` : ' · 200满档'})</span>
         <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200" title="法系天生心灵传送飞图档位">传送机动 ${mobHud.transitFrames}帧</span>`
      : `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="雷暴闪电系独立FCR档位：7/15/23/35/52/78/117/194">闪电 ${lightBp.curF}帧 (${st.faster_cast_rate}%${lightBp.nextVal ? ` · 下档${lightBp.nextVal}%` : ' · 满档'})</span>
         <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200" title="传送飞图标准FCR档位：9/20/37/63/105/200">传送 ${castBp.curF}帧</span>`)
    : (kitHud.isTrapRanged
      ? `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="古修会正统：机关哨卫与爆震投掷帧率以 IAS 攻速为主轴（兼受 FCR 协同）">机关布设 ${mainActF}帧 (IAS ${st.increased_attack_speed || 0}%)</span>
         <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200" title="后排风筝跨波机动帧数">机动 ${mobHud.transitFrames}帧 (${mobHud.hasTeleport ? '传送' : `风筝FRW ${mobHud.frw}%`})</span>`
      : (kitHud.isMartial
        ? `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="${mDefHud.name}当前近战/弓标攻击帧数（受 IAS 攻速折算）">${kitHud.isShapeshift ? '狼熊攻速' : `${mDefHud.short}攻速`} ${mainActF}帧 (IAS ${st.increased_attack_speed || 0}%)</span>
           <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200" title="跨波冲锋/折跃帧数">机动 ${mobHud.transitFrames}帧 (${mobHud.hasTeleport ? '传送' : `FRW ${mobHud.frw}%`})</span>`
        : `<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-amber-200" title="${mDefHud.name}专属施法动作档位">${mDefHud.short}施法 ${mainActF}帧 (FCR ${st.faster_cast_rate || 0}%)</span>
           <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-sky-200" title="跨波寻敌/传送折跃帧数">机动 ${mobHud.transitFrames}帧 (${mobHud.hasTeleport ? '传送' : `FRW ${mobHud.frw}%`})</span>`));
  document.getElementById('hudBreakpoints').innerHTML = `
    ${primaryBpPill}
    <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-emerald-200" title="快速打击恢复档位：5/9/14/20/30/42/60/86/142">
      FHR ${fhrBp.curF}帧 (${st.faster_hit_recovery}%)
    </span>
    <span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-yellow-200">
      MF ${st.magic_find}% (暗金有效+${effMf}%)
    </span>
  `;

  const m = Game.drawer.materials;
  const stripEl = document.getElementById('hudCurrencyStrip');
  if (stripEl) {
    stripEl.innerHTML = `
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-yellow-300">金币 ${(m.gold || 0).toLocaleString()}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-sky-300">粉尘 ${m.arcane_dust || 0}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-amber-300">碎块 ${m.blacksmith_shard || 0}</span>
      <span class="px-2 py-0.5 rounded bg-stone-900 border border-red-900/60 q-corrupt">世界石 ${m.worldstone_shard || 0}</span>
      <span class="hidden sm:inline px-2 py-0.5 rounded bg-stone-900 border border-purple-900/60 q-fused">余烬 ${m.eternal_ember || 0}</span>
    `;
  }
}

export function renderBattleDynamic() {
  if (Game.activeTab !== 'battle') return;
  const c = Game.combat;
  const heroStats = getHeroAggregatedStats();
  const mercStats = getMercAggregatedStats();

  document.getElementById('tickCounterBadge').textContent = `Tick #${c.tick} (${(c.tick / 25).toFixed(1)}s)`;
  document.getElementById('expeditionBagCount').textContent = String(Game.bag.length);
  if (typeof refreshAutoEquipButtonsUI === 'function') refreshAutoEquipButtonsUI();
  document.getElementById('potCountRejuv').textContent = String(c.belt.rejuv);
  document.getElementById('potCountHeal').textContent = String(c.belt.heal);
  document.getElementById('potCountMana').textContent = String(c.belt.mana);

  if (typeof Stage9Runtime !== 'undefined') Stage9Runtime.updateDockVitals();
  const windowDmg = c.recentDmgWindow.reduce((s, x) => s + x.dmg, 0);
  const dps = Math.round(windowDmg / 5);
  document.getElementById('dpsReadout').textContent = `DPS: ${dps.toLocaleString()}`;

  // 女巫帧动作卡片 + 舞台底栏单行紧凑生命/法力/随从/波次同步
  const hHpPct = Math.max(0, Math.min(100, Math.round((c.hero.hp / Math.max(1, c.hero.maxHp)) * 100)));
  const hMpPct = Math.max(0, Math.min(100, Math.round((c.hero.mana / Math.max(1, c.hero.maxMana)) * 100)));
  const mHpPctCompact = c.merc.hp <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100)));
  // v75 修复瞬发技能按钮点击失效：仅在专精/教义切换时挂载按钮 DOM，25fps 帧刷新仅原位更新 className/文案，彻底杜绝 innerHTML 高频重建吞掉鼠标点击！
  const tacStrip = document.getElementById('tacticalActiveSkillStrip');
  if (tacStrip) {
    const kitNow = getActiveMasteryKit();
    const heroStTac = getHeroAggregatedStats();
    const mountedOskTac = heroStTac.mounted_oskill_v2 || null;
    const availOskTac = Array.isArray(heroStTac.available_oskills_v2) ? heroStTac.available_oskills_v2 : [];
    const blockedOskTac = !mountedOskTac ? availOskTac.find((x: any) => !x.eligibleToActivate) : null;
    const isMeleeTac = Boolean(kitNow.isMartial && !kitNow.isTrapRanged && !kitNow.isRangedBow);
    const skOrder: Array<[string, string]> = [
      ['curse_lr', '5'],
      ['static_field', '6'],
      ['chain_light', '7'],
      ['light_bolt', '8']
    ];
    const oskSig = mountedOskTac
      ? `osk:${mountedOskTac.oskillId}:${mountedOskTac.effectiveSkillLevel}`
      : (blockedOskTac ? `blk:${blockedOskTac.oskillId}` : 'osk:none');
    const kitSig = `${getActiveMasteryKey()}:${kitNow.doctrine || 'A'}:${oskSig}`;
    if (tacStrip.getAttribute('data-kit-sig') !== kitSig || !tacStrip.querySelector('[data-tactical-dash]') || !tacStrip.querySelector('[data-manual-oskill]')) {
      tacStrip.setAttribute('data-kit-sig', kitSig);
      const btnsHtml = skOrder.map(([k, hk]) => {
        const skObj = kitNow.skills?.[k];
        if (!skObj) return '';
        return `<button type="button" data-manual-skill="${k}" class="px-2 py-0.5 rounded border transition cursor-pointer select-none bg-[#15120e] hover:bg-[#211b14] border-[#423525] text-[#d6c5a9]" title="快捷键 ${hk} / F${Number(hk) - 4}：立即抢断瞬发【${skObj.name}】(蓝耗 ${skObj.mana || 0})"><span class="pd-kb-hint">[${hk}] </span>${skObj.name}</button>`;
      }).join('');
      const oskTitle = mountedOskTac
        ? `快捷键 9 / F5：第 5 主动槽【${mountedOskTac.spec.name}】实战 Lv.${mountedOskTac.effectiveSkillLevel}（来源：${mountedOskTac.sourceItemName}${mountedOskTac.requiresWeaponSwapCast ? ` · 副手切手 ${mountedOskTac.swapFramePenalty} 帧` : ''} · 自动规则：${mountedOskTac.spec.defaultGambitRuleDesc}）`
        : (blockedOskTac
          ? `🔒 第 5 槽切手防火墙拦截【${blockedOskTac.spec.name}】：${blockedOskTac.ineligibleReason}`
          : '第 5 主动槽 (oskill)：穿戴《战争召唤》《谜团》《百兽盟约》《娜吉秘杖》《混沌》等赋予跨职技能的装备后在角色页 Gambit 面板手动挂载');
      tacStrip.innerHTML = `
        <div class="flex flex-wrap items-center gap-1">
          <span class="text-[10px] text-[#8f7f68] mr-0.5">瞬发技:</span>
          ${btnsHtml}
          <button type="button" data-manual-oskill="1" class="px-2 py-0.5 rounded border transition cursor-pointer select-none" title="${oskTitle}"></button>
        </div>
        <button type="button" data-tactical-dash="1" class="px-2.5 py-0.5 rounded border transition cursor-pointer select-none" title="快捷键 F / Q：取消攻击前后摇、挣脱冰缓并锁定首领，近战获 +25% 致命暴击突袭，远程获 +35% 闪避与 14% 护盾滑步"></button>
      `;
    }
    for (const [k, hk] of skOrder) {
      const skObj = kitNow.skills?.[k];
      const btnEl = tacStrip.querySelector<HTMLButtonElement>(`[data-manual-skill="${k}"]`);
      if (!btnEl || !skObj) continue;
      const isCastingThis = c.hero.state === 'casting' && c.hero.skillKind === k;
      const isQueuedThis = c.queuedManualSkill === k;
      const nextCls = `px-2 py-0.5 rounded border transition cursor-pointer select-none ${(isCastingThis || isQueuedThis)
        ? 'bg-amber-900/90 border-amber-300 text-amber-100 font-bold'
        : 'bg-[#15120e] hover:bg-[#211b14] border-[#423525] text-[#d6c5a9]'}`;
      if (btnEl.className !== nextCls) btnEl.className = nextCls;
      const nextLbl = `[${hk}] ${skObj.name}`;
      if (btnEl.textContent !== nextLbl) btnEl.textContent = nextLbl;
    }
    const oskBtnEl = tacStrip.querySelector<HTMLButtonElement>('[data-manual-oskill="1"]');
    if (oskBtnEl) {
      let oskLbl = '[9] 第5槽:空';
      let oskCls = 'px-2 py-0.5 rounded border transition cursor-pointer select-none bg-[#100e0c] border-dashed border-[#332a20] text-[#786d5d]';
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
    if (dashBtnEl) {
      const cdTicks = c.tacticalDashCdTicks || 0;
      const buffTicks = c.tacticalBuffTicks || 0;
      const dashLabel = buffTicks > 0
        ? (isMeleeTac ? `⚡突袭爆发(${(buffTicks / 25).toFixed(1)}s)` : `💨滑步闪避(${(buffTicks / 25).toFixed(1)}s)`)
        : (cdTicks > 0
          ? `[F] 冷却 ${(cdTicks / 25).toFixed(1)}s`
          : (isMeleeTac ? '[F] ⚡破阵突袭' : '[F] 💨幻影滑步'));
      const dashCls = `px-2.5 py-0.5 rounded border transition cursor-pointer select-none ${buffTicks > 0
        ? 'bg-cyan-900/90 border-cyan-300 text-cyan-100 font-bold'
        : (cdTicks > 0
          ? 'bg-stone-950 border-stone-800 text-stone-500'
          : 'bg-sky-950/85 hover:bg-sky-900 border-sky-500/75 text-sky-100 font-semibold')}`;
      if (dashBtnEl.textContent !== dashLabel) dashBtnEl.textContent = dashLabel;
      if (dashBtnEl.className !== dashCls) dashBtnEl.className = dashCls;
    }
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
    const mStanceCur = mSpecCur.stances.find(s => s[0] === mercStats.aura) || mSpecCur.stances[0];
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
  const buyCostHud = getMercBuybackCost(heroStats.heroLevel || 1);
  if (quickBuyBtn) {
    if (c.merc.hp <= 0) {
      quickBuyBtn.classList.remove('hidden');
      quickBuyBtn.textContent = `🪙 买活(${buyCostHud.toLocaleString()}金)`;
    } else {
      quickBuyBtn.classList.add('hidden');
    }
  }
  const beltFeedBtnHud = document.getElementById('btnFeedMerc');
  if (beltFeedBtnHud) {
    const mShort = getActiveMercSpec().shortTab;
    if (c.merc.hp <= 0) {
      beltFeedBtnHud.textContent = `🪙 买活[4]`;
      beltFeedBtnHud.className = 'px-2 py-1 rounded bg-amber-800/90 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold transition';
      beltFeedBtnHud.title = `快捷键 4：花费 ${buyCostHud.toLocaleString()} 金币立即满血买活随从并恢复光环`;
    } else {
      beltFeedBtnHud.textContent = `喂${mShort}`;
      beltFeedBtnHud.className = 'px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/50 text-amber-200 text-[11px] transition';
      beltFeedBtnHud.title = `快捷键 4：给【${getActiveMercSpec().name}】喂药`;
    }
  }
  const mercQDrawer = document.getElementById('compactMercQuickDrawer');
  if (mercQDrawer && !mercQDrawer.classList.contains('hidden')) {
    const mSpecQ = getActiveMercSpec();
    const mWepIt = Game.equipped.merc_weapon;
    const mHlmIt = Game.equipped.merc_helm;
    const mArmIt = Game.equipped.merc_armor;
    const buyCost = Math.min(50000, 350 + (heroStats.heroLevel || 1) * 180);
    const wepAllowedNames = { act1_rogue: '弓弩', act2_desert: '长柄/枪', act3_ironwolf: '单手剑/法球', act5_barbarian: '剑/斧/锤' };
    mercQDrawer.innerHTML = `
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
            ${mSpecQ.stances.map(([k, lbl, tip]) => `
              <button type="button" data-merc-aura="${k}" title="${tip}" class="merc-aura-btn px-2 py-0.5 rounded border text-[11px] ${mercStats.aura === k ? 'bg-emerald-950 border-emerald-500 text-emerald-100 font-bold' : 'bg-stone-950 border-stone-700 text-stone-400 hover:text-stone-200'}">${lbl}</button>
            `).join('')}
            ${c.merc.hp <= 0 ? `<button type="button" data-merc-buyback="1" class="ml-1 px-2 py-0.5 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold">立即买活(${buyCost}金)</button>` : ''}
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-stone-400">随从装备:</span>
            <button type="button" data-merc-goto-equip="${mWepIt ? mWepIt.uid : ''}" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 ${qualityCssClass(mWepIt)}">武: ${mWepIt ? mWepIt.displayName : `空(${wepAllowedNames[mSpecQ.id]})`}</button>
            <button type="button" data-merc-goto-equip="${mHlmIt ? mHlmIt.uid : ''}" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 ${qualityCssClass(mHlmIt)}">头: ${mHlmIt ? mHlmIt.displayName : '空'}</button>
            <button type="button" data-merc-goto-equip="${mArmIt ? mArmIt.uid : ''}" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 ${qualityCssClass(mArmIt)}">甲: ${mArmIt ? mArmIt.displayName : '空'}</button>
          </div>
          <span class="text-[10px] text-[#968977]">切佣兵时头甲原位保留，不兼容武器自动存入公共大箱子</span>
        </div>
      </div>
    `;
  }
  if (cwSum) {
    const aliveE = (c.enemies || []).filter(e => e.hp > 0);
    const leadBoss = aliveE.find(e => e.isBoss || e.isUber) || aliveE[0];
    cwSum.textContent = leadBoss
      ? `${leadBoss.name.replace(/\s*\(.*?\)/, '')} ${aliveE.length > 1 ? `×${aliveE.length}` : `${Math.max(0, Math.round((leadBoss.hp / Math.max(1, leadBoss.maxHp)) * 100))}%`}`
      : '清场待刷新';
  }
  const clampedHeroElapsed = Math.max(0, c.hero.elapsed || 0);
  const hFramePct = c.hero.totalF > 0 ? Math.max(0, Math.min(100, Math.round((clampedHeroElapsed / c.hero.totalF) * 100))) : 0;
  document.getElementById('heroBattleCard').innerHTML = `
    <div class="flex items-center justify-between text-xs">
      <span class="font-bold text-amber-200">${(() => {
        if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return '苍穹司祭·奥尔德林';
        const slNow = ChronicleRuntime.getActiveSlot();
        const priKey = slNow.primaryMastery;
        const docCodeNow = getActiveDoctrineCode();
        const docObj = MASTERY_DOCTRINES[priKey]?.[docCodeNow];
        const v2Plug = getMasteryPluginV2(priKey);
        const v2Doc = getPrimaryDoctrineV2(priKey, docCodeNow);
        const shortCls = MASTERY_DEFS[priKey]?.short || v2Plug?.shortName || priKey;
        const shortDoc = docObj?.shortTitle || (docObj?.title ? docObj.title.replace(/^路线[A-Z]\s*·\s*/, '') : (v2Doc?.name || v2Plug?.name || priKey));
        return `${slNow.heroName} [${shortCls}·${shortDoc}]`;
      })()} ${Game.sunderEnabled ? `<span class="text-[10px] px-1 rounded bg-red-950 text-red-300 border border-red-700/50">${heroStats.sunderBadgeTag || '破免大板'}</span>` : ''}${heroStats.hasFullSetAura ? `<span class="ml-1 text-[10px] px-1 rounded bg-yellow-900/80 text-yellow-200 border border-yellow-400 font-bold">★${heroStats.activeSetSummary}满套金光</span>` : (heroStats.activeSetSummary ? `<span class="ml-1 text-[10px] px-1 rounded bg-emerald-950 q-set border border-emerald-500/60">${heroStats.activeSetSummary}</span>` : '')}${heroStats.battle_orders_pct ? `<span class="ml-1 text-[10px] px-1 rounded bg-amber-950 text-amber-200 border border-amber-500/60">CTA血蓝+${heroStats.battle_orders_pct}%</span>` : ''}${getMobilityProfile(heroStats).badgeHtml}${(typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot().ironGolem) ? `<span class="ml-1 text-[10px] px-1 rounded bg-lime-950 text-lime-300 border border-lime-700/60">铁魔在场</span>` : ''}</span>
      <span class="mono-num text-[11px] ${c.hero.fhrLeft > 0 ? 'text-red-400 font-bold' : 'text-sky-300'}">
        ${c.hero.fhrLeft > 0 ? `受击硬直中 (${c.hero.fhrLeft}帧)` : `${c.hero.skillName} [${clampedHeroElapsed}/${c.hero.totalF}帧]`}
      </span>
    </div>
    ${(() => {
      if (typeof ItemProcRuntime === 'undefined') return '';
      const rBadges = ItemProcRuntime.getActiveRelicBadges(heroStats, mercStats, false);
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
        const pCnt = c.enemies.filter(e => e.hp > 0 && (e.poisonDotTicks || 0) > 0).length;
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
        const dwTag = heroStats.dual_wield_active ? '★双持合击激活' : (docNow === 'B' ? '燃血狂暴破免' : '双刃旋风挖尸');
        stateHtml = `💢 苦修怒气: ${rage}/100 ${rage >= 55 ? '[★先祖断头处决就绪!]' : '[前排挥砍攒怒]'} · 战吼血盾: ${c.hero.absorbShield || 0} (${dwTag})`;
      } else if (mk === 'holy_crusader') {
        const hamInfo = docNow === 'B'
          ? `前排必中盾击连段: ${(cr?.smiteCounter || 0)}/3`
          : `螺旋祝锤在场: ${cr ? (cr.orbitingHammers || 0) : 0}柄`;
        stateHtml = `✝ 神圣信念盾: ${(c.holyShieldBuffTicks || 0) > 0 ? `${(c.holyShieldBuffTicks / 25).toFixed(1)}s` : '待举盾'} · ${hamInfo} · 奉献圣火: ${(c.consecrationTicks || 0) > 0 ? `${(c.consecrationTicks / 25).toFixed(1)}s` : '待铺设'}`;
      } else if (mk === 'shadow_assassin') {
        if (docNow === 'B') {
          const orbs = cr ? (cr.martialCharges || 0) : 0;
          stateHtml = `🗡 武学聚气球: ${'●'.repeat(orbs)}${'○'.repeat(Math.max(0, 3 - orbs))} (${orbs}/3${orbs >= 3 ? '·★双龙爪终结就绪' : ''}) · 影散疾风护体: ${(c.shadowFadeTicks || 0) > 0 ? `${(c.shadowFadeTicks / 25).toFixed(1)}s` : '待开启'} (前排切后排)`;
        } else {
          const sents = cr ? (cr.activeSentries || 0) : 0;
          const ovChg = cr ? (cr.trapOverloadCharges || 0) : 0;
          stateHtml = `⚙ 雷光亡者哨卫: ${sents}/5座 · 爆震超载充能: ${'●'.repeat(ovChg)}${'○'.repeat(Math.max(0, 3 - ovChg))} (${ovChg}/3${ovChg >= 3 ? '·★火焰爆震齐射就绪' : ''}) · 后排零反伤阵地`;
        }
      } else if (mk === 'valkyrie_ranger') {
        const marked = c.enemies[0] && (c.enemies[0].huntersMarkTicks || 0) > 0;
        stateHtml = docNow === 'B'
          ? `⚡ 内视雷霆印记: ${marked ? '已感电(+22%暴击)' : '待标记'} · 雷云天罚电网: ${(c.arrowRainTicks || 0) > 0 ? `${(c.arrowRainTicks / 25).toFixed(1)}s` : '待覆盖'} (中排裂变雷标)`
          : `🏹 内视死穴印记: ${marked ? '已锁定(+22%暴击)' : '待标记'} · 高空霜火箭雨: ${(c.arrowRainTicks || 0) > 0 ? `${(c.arrowRainTicks / 25).toFixed(1)}s` : '待覆盖'} (后排满穿排箭)`;
      } else if (mk === 'primal_druid') {
        if (docNow === 'B') {
          const formNow = (c.hero.skillKind === 'light_bolt' || c.hero.skillKind === 'static_field') ? '披甲巨熊态' : '狂怒狼人态';
          stateHtml = `🐾 狼熊变形真身: [${formNow}] · 野性厚皮护盾: ${c.hero.absorbShield || 0} · 万兽奔袭: ${(c.packStampedeCd || 0) > 0 ? `冷却${(c.packStampedeCd / 25).toFixed(1)}s` : '★号角就绪'}`;
        } else {
          stateHtml = `🌪 极地飓风吸收盾: ${c.hero.absorbShield || 0} · 万兽统帅齐扑: ${(c.packStampedeCd || 0) > 0 ? `冷却${(c.packStampedeCd / 25).toFixed(1)}s` : '★号角就绪'} (后排风暴法系)`;
        }
      }
      return `<div class="px-2 py-1 rounded bg-stone-950/90 border border-stone-800 text-[10px] mono-num text-amber-200/90">${stateHtml}</div>`;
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
        <span class="font-semibold truncate">⚙ 持久化钢铁石魔【${ig.sourceName}】</span>
        <span>${auras} · ${ig.cbPct || 25}%CB · HP ${ig.hp || ig.maxHp}/${ig.maxHp}</span>
      </div>`;
    })()}
    ${(typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.renderHeroXpStripHtml() : ''}
    ${(typeof SanctuaryBuildAndCodex !== 'undefined') ? SanctuaryBuildAndCodex.renderBattleCardUnspentAlertHtml() : ''}
  `;

  // 四大异构契约随从卡片（支持一键改签 A1远程游侠 / A2沙漠米山 / A3铁狼法师 / A5亚瑞特蛮卫）
  const mSpec = getActiveMercSpec();
  const mStanceObj = mSpec.stances.find(s => s[0] === mercStats.aura) || mSpec.stances[0];
  const mHpPct = Math.max(0, Math.min(100, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100)));
  const mFramePct = c.merc.totalF > 0 ? Math.min(100, Math.round((c.merc.elapsed / c.merc.totalF) * 100)) : 0;
  const wepName = Game.equipped.merc_weapon ? Game.equipped.merc_weapon.displayName : '未配武器';
  const hlmName = Game.equipped.merc_helm ? Game.equipped.merc_helm.displayName.split(' ')[0] : '无头盔';
  const armName = Game.equipped.merc_armor ? Game.equipped.merc_armor.displayName.split(' ')[0] : '无胸甲';
  const gearAuraTag = (mercStats.conviction_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.conviction_aura_lvl}信念`
    : (mercStats.fanaticism_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.fanaticism_aura_lvl}狂热`
    : (mercStats.meditation_aura_lvl > 0 && c.merc.hp > 0) ? `Lv.${mercStats.meditation_aura_lvl}冥思`
    : `仇恨${Math.round(mSpec.aggroProb * 100)}%`;

  document.getElementById('mercBattleCard').innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#26201a] text-[11px] mono-num">
      <span class="text-[#9e917e]">契约随从:</span>
      <div class="flex flex-wrap items-center gap-1">
        ${Object.values(MERC_ARCHETYPES).map(ma => `<button type="button" data-merc-type="${ma.id}" class="px-1.5 py-0.5 border transition ${Game.mercType === ma.id ? 'ruin-btn-ember font-bold' : 'ruin-btn text-[10px]'}" title="${ma.name} · ${ma.roleTag}">${ma.shortTab}</button>`).join('')}
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-1 text-xs">
      <span class="font-bold text-[#e6d5b8]">${mSpec.name} (${c.merc.totalF}帧 · ${mSpec.isCaster ? `${mercStats.faster_cast_rate}%FCR` : `${mercStats.increased_attack_speed}%IAS`}${c.merc.skillName ? ` · <span class="${c.merc.skillName.startsWith('★') ? 'text-amber-300' : 'text-stone-300'}">${c.merc.skillName}</span>` : ''})</span>
      <span class="text-[11px] text-emerald-300 mono-num">${gearAuraTag}</span>
    </div>
    <div class="text-[11px] text-stone-400 truncate">装备：<span class="q-unique">${wepName}</span> · <span class="text-amber-200">${hlmName}</span> · <span class="text-emerald-200">${armName}</span></div>
    <div class="text-[10px] mono-num text-stone-400 flex flex-wrap items-center justify-between gap-1">
      <span>防御 <strong class="text-stone-200">${mercStats.defense || 920}</strong> · 物免 <strong class="text-amber-200">${mercStats.damage_reduced_pct || 0}%</strong> · 吸血 <strong class="text-rose-300">${mercStats.life_leech_pct || 0}%</strong></span>
      <span>火<span class="text-orange-300">${mercStats.fire_resist ?? 45}%</span>·电<span class="text-sky-300">${mercStats.lightning_resist ?? 45}%</span>·冰<span class="text-cyan-300">${mercStats.cold_resist ?? 45}%</span>·毒<span class="text-lime-300">${mercStats.poison_resist ?? 45}%</span></span>
    </div>
    ${(() => {
      if (typeof ItemProcRuntime === 'undefined') return '';
      const mBadges = ItemProcRuntime.getActiveRelicBadges(heroStats, mercStats, true);
      if (!mBadges.length) return '';
      return `<div class="flex flex-wrap items-center gap-1">${mBadges.map(([txt, cls]) => `<span class="text-[10px] px-1.5 py-0.5 rounded border mono-num ${cls}">${txt}</span>`).join('')}</div>`;
    })()}
    <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num text-stone-300">
      <span class="text-[#b8a78e] truncate max-w-[210px]" title="${mStanceObj[2]}">${mStanceObj[2]}</span>
      <div class="flex items-center gap-1">
        ${mSpec.stances.map(([k, lbl, tip]) => `<button type="button" data-merc-aura="${k}" title="${tip}" class="merc-aura-btn px-1.5 py-0.5 border ${mercStats.aura === k ? 'bg-emerald-950 border-emerald-500 text-emerald-100 font-bold' : 'bg-stone-950 border-stone-700 text-stone-400'}">${lbl}</button>`).join('')}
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
    <div class="h-1.5 rounded bg-stone-950 overflow-hidden"><div class="h-full bg-emerald-400" style="width:${mFramePct}%"></div></div>
  `;

  if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.renderExpeditionAutoGuide === 'function') {
    RuinsUxRuntime.renderExpeditionAutoGuide();
  }
  // 怪物列表与实时破免抗性计算展示
  document.getElementById('enemiesContainer').innerHTML = c.enemies.map(e => {
    const hpPct = Math.max(0, Math.min(100, Math.round((e.hp / e.maxHp) * 100)));
    const ri = calcEnemyEffectiveLightRes(e, heroStats, mercStats);
    const eLbl = ri.elemLabel || '电';
    const rawB = ri.rawBase ?? e.rawLightRes;
    let resBadge = '';
    if (ri.immune) {
      resBadge = `<span class="px-1.5 py-0.5 rounded bg-yellow-950 border border-yellow-600 text-yellow-300 font-bold">${eLbl}免疫 (${ri.res}%)</span>`;
    } else if (rawB >= 100) {
      resBadge = `<span class="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-500 text-purple-200">已破${eLbl}免 (${rawB}% → ${ri.res}%)</span>`;
    } else {
      resBadge = `<span class="px-1.5 py-0.5 rounded bg-stone-800 text-stone-300">有效${eLbl}抗 ${ri.res}%</span>`;
    }
    const lrBadge = e.lowerResistTicks > 0
      ? `<span class="px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-500 text-indigo-200">降低抵抗 ${(e.lowerResistTicks / 25).toFixed(0)}s</span>`
      : '';
    return `
      <div class="p-2.5 rounded-lg bg-stone-900/90 border ${e.isBoss ? 'border-red-600/60' : e.isElite ? 'border-amber-700/50' : 'border-stone-800'} space-y-1.5 ${e.hp <= 0 ? 'opacity-40' : ''}">
        <div class="flex flex-wrap items-center justify-between gap-1 text-xs">
          <span class="font-bold ${e.isUber ? 'text-rose-300' : e.isBoss ? 'text-red-300' : e.isElite ? 'text-amber-300' : 'text-stone-200'}">${e.name} (Lv.${e.lvl})</span>
          <div class="flex items-center gap-1 text-[11px] mono-num">${e.hp > 0 ? (e.elapsed < 0 ? `<span class="px-1.5 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-500/70 text-fuchsia-200 font-semibold">✦脱锁追击(${Math.abs(Math.floor(e.elapsed))}f)</span>` : `<span class="px-1.5 py-0.5 rounded bg-stone-950 border border-stone-800 text-stone-400">攻帧 ${Math.floor(e.elapsed)}/${e.totalF}f</span>`) : ''}${lrBadge}${resBadge}</div>
        </div>
        ${(typeof MonsterEcologyRuntime !== 'undefined') ? MonsterEcologyRuntime.renderEnemyTacticalMetaHtml(e) : ''}
        ${(typeof Stage7Runtime !== 'undefined') ? Stage7Runtime.renderEnemyAffixRowHtml(e) : ''}
        <div class="flex items-center gap-2 text-[11px] mono-num">
          <div class="flex-1 h-2.5 rounded bg-stone-950 overflow-hidden">
            <div class="h-full ${e.isBoss ? 'bg-gradient-to-r from-red-800 to-amber-600' : 'bg-red-700'}" style="width:${hpPct}%"></div>
          </div>
          <span class="w-28 text-right text-stone-300">${Math.max(0, e.hp).toLocaleString()} / ${e.maxHp.toLocaleString()}</span>
        </div>
      </div>
    `;
  }).join('');
}

export function renderRoguelikeMap() {
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    return;
  }
  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0];
  if (!node) return;
  document.getElementById('currentZoneTitle').textContent = `当前区域：${node.name} (Lv.${node.lvl})`;
  document.getElementById('currentZoneMod').textContent = node.mod;
}

export function renderCombatLogs() {
  const box = document.getElementById('combatLogList');
  if (!box) return;
  box.innerHTML = Game.combat.logs.map(l =>
    `<div class="${l.cls}"><span class="text-stone-500">[${l.sec}s]</span> ${l.msg}</div>`
  ).join('');
}

function ensureStandaloneInventoryDeps(): void {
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
  });
}

export function renderInventoryView() {
  ensureStandaloneInventoryDeps();
  InventoryWorkspace.renderFullInventoryWorkspace();
}

// 暗黑2居中对称装备悬浮/详情卡片
export function renderSetInspectorBlock(item) {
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
  const pLines = (def ? def.partialMods : []).map(pm =>
    `<div class="${cnt >= pm.minPieces ? 'q-set font-semibold' : 'text-stone-600'}">${pm.label}</div>`
  ).join('');
  const gLines = fam.tiers.map(t =>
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
  ensureStandaloneInventoryDeps();
  InventoryWorkspace.renderUnifiedInspector();
}

export function renderCurrencyDrawer() {
  ensureStandaloneInventoryDeps();
  if (Game.activeTab === 'inventory' && InventoryWorkspace.rightPane === 'materials') {
    InventoryWorkspace.renderMaterialsContainerPane();
  }
}

// 渲染赫拉迪姆祭坛（8大工艺 + 内嵌异界星盘 + 内嵌圣杯图鉴/幻影码）
export function renderWorkshopView() {
  if (Game.activeTab !== 'workshop') return;
  ensureStandaloneInventoryDeps();
  InventoryWorkspace.renderWorkshopReturnBanner();
  const area = document.getElementById('workshopContentArea');
  const embedAtlas = document.getElementById('view-gambit');
  const isAtlasTab = Game.workshopTab === 'atlas_embed';
  if (area) area.classList.toggle('hidden', isAtlasTab);
  if (embedAtlas) embedAtlas.classList.toggle('hidden', !isAtlasTab);
  if (isAtlasTab) {
    renderGambitAndAtlasView();
    return;
  }
  const allOwned = getAllOwnedItems().filter(x => x.item.identified);

  if (Game.workshopTab === 'runeword') {
    const socketables = allOwned.filter(x => x.item.sockets > 0);
    if (!socketables.some(x => x.item.uid === Game.wsSelectedHostUid) && socketables.length > 0) {
      Game.wsSelectedHostUid = socketables[0].item.uid;
    }
    const hostEntry = socketables.find(x => x.item.uid === Game.wsSelectedHostUid);
    const host = hostEntry ? hostEntry.item : null;

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 space-y-2.5">
          <div class="text-xs font-semibold text-amber-200">步骤 A：选择有孔宿主底材（特意包含一件蓝色4孔统盾供测试原版防坑铁律）</div>
          <div class="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            ${socketables.map(({ item, tag }) => `
              <button type="button" data-ws-host="${item.uid}" class="ws-host-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedHostUid ? 'border-amber-400 bg-amber-950/30' : 'border-stone-800 bg-stone-900'} text-xs">
                <div class="flex justify-between">
                  <span class="font-bold ${qualityCssClass(item)}">${item.displayName}</span>
                  <span class="text-[10px] text-stone-400">${tag} · ${item.socketedRunes.length}/${item.sockets}孔</span>
                </div>
              </button>
            `).join('') || '<div class="text-xs text-stone-500">暂无带孔装备</div>'}
          </div>
          <div class="p-2.5 rounded-lg bg-black/50 border border-stone-800 text-[11px] text-stone-300 space-y-1">
            <div class="font-bold text-amber-300">经典符文之语顺序速查：</div>
            ${RUNEWORDS.map(rw => {
              const li = calcRunewordEquipLevelInfo(rw);
              return `<div>· <span class="q-unique font-semibold">${rw.name}</span> <span class="mono-num text-amber-300/90">[常规Lv.${li.reqLvl}${li.starterBaseLv1Eligible ? '/新手底材Lv.1' : ''}]</span>：${rw.desc}</div>`;
            }).join('')}
          </div>
        </div>

        <div class="lg:col-span-7 space-y-3">
          ${host ? `
            <div class="p-3.5 rounded-xl bg-stone-900/90 border border-stone-700 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-sm font-bold ${qualityCssClass(host)}">${host.displayName}</div>
                  <div class="text-xs text-stone-400">成色: ${host.quality} · 插槽进度: ${getUsedSocketCount(host)} / ${host.sockets}</div>
                </div>
                <button type="button" id="btnHelUnsocket" class="px-3 py-1.5 rounded text-xs bg-red-950 hover:bg-red-900 border border-red-700/60 text-red-200">
                  消耗 15# Hel 洗空插槽 (余 ${Game.drawer.runes.rune_15_hel || 0})
                </button>
              </div>
              <div class="flex flex-wrap gap-2 py-1">
                ${(() => {
                  const filled = [
                    ...(host.socketedRunes || []).map(rid => ({
                      text: RUNE_MAP[rid] ? RUNE_MAP[rid].name : rid,
                      cls: 'border-amber-500 bg-amber-950 q-rune'
                    })),
                    ...(host.socketedJewels || []).map(jid => ({
                      text: `❖ ${resolveSocketedJewelLabel(host, jid)}`,
                      cls: 'border-fuchsia-500 bg-purple-950 text-fuchsia-200 font-semibold'
                    }))
                  ];
                  return Array.from({ length: host.sockets }).map((_, i) => {
                    const tok = filled[i];
                    return `<span class="px-3 py-1 rounded-full text-xs mono-num border ${tok ? tok.cls : 'border-stone-600 bg-black text-stone-500'}">${tok ? tok.text : `插槽 #${i + 1} (待镶符文/宝珠)`}</span>`;
                  }).join('');
                })()}
              </div>
              <div class="text-xs text-stone-300 space-y-0.5 mono-num border-t border-stone-800 pt-2">
                ${host.modifiers.map(m => `<div class="q-magic">${formatStatLine(m.stat, m.value)}</div>`).join('') || '<div class="text-stone-500">等待按顺序镶入符文...</div>'}
              </div>
            </div>
            <div>
              <div class="text-xs font-semibold text-amber-200 mb-2">步骤 B：点击通货抽屉中的符文按顺序镶入孔槽</div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                ${RUNES.filter(r => r.id !== 'rune_15_hel').map(r => {
                  const cnt = Game.drawer.runes[r.id] || 0;
                  return `
                    <button type="button" data-insert-rune="${r.id}" ${cnt <= 0 ? 'disabled' : ''} class="insert-rune-btn p-2 rounded-lg border text-left text-xs mono-num transition ${cnt > 0 ? 'bg-stone-900 hover:bg-amber-950/40 border-stone-700 q-rune' : 'bg-stone-950 border-stone-900 text-stone-600 cursor-not-allowed'}">
                      <div class="font-semibold">${r.name}</div>
                      <div class="text-[10px] text-stone-400">库存 ×${cnt}</div>
                    </button>
                  `;
                }).join('')}
              </div>
              <div class="text-xs font-semibold text-fuchsia-200 mt-3 mb-1.5">步骤 C（可选）：镶嵌彩虹刻面、★基石机制神珠或随机亮金宝珠</div>
              <div class="grid grid-cols-2 gap-2">
                ${HORADRIC_JEWELS.filter(jw => ((Game.drawer.jewels && Game.drawer.jewels[jw.id]) || 0) > 0).map(jw => {
                  const jCnt = (Game.drawer.jewels && Game.drawer.jewels[jw.id]) || 0;
                  return `
                    <button type="button" data-insert-jewel="${jw.id}" class="insert-jewel-btn p-2 rounded-lg border text-left text-xs mono-num transition bg-[#17121a] hover:bg-purple-950/60 border-purple-600/60 text-fuchsia-200">
                      <div class="font-bold ${jw.cls} truncate">${jw.name} (×${jCnt})</div>
                      <div class="text-[10px] text-stone-400 truncate">${jw.desc.split('（')[0]}</div>
                    </button>
                  `;
                }).join('')}
                ${(Array.isArray(Game.drawer.customJewels) ? [...Game.drawer.customJewels].sort((a, b) => ((b.rollQualityPct ?? 50) - (a.rollQualityPct ?? 50))) : []).map(cj => {
                  const jCls = cj.tier === 'keystone' ? 'q-keystone' : (cj.tier === 'unique' ? 'q-unique' : 'q-rare');
                  const bCls = cj.tier === 'keystone' ? 'border-fuchsia-500/70 bg-[#180d1e]' : (cj.tier === 'unique' ? 'border-amber-500/70 bg-[#19140d]' : 'border-stone-700 bg-[#171410]');
                  return `
                    <button type="button" data-insert-jewel="${cj.uid}" class="insert-jewel-btn p-2 rounded-lg border ${bCls} hover:brightness-115 text-left text-xs mono-num transition">
                      <div class="font-bold ${jCls} truncate">${cj.name}</div>
                      <div class="text-[10px] text-stone-300 truncate">${cj.desc}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : '<div class="text-xs text-stone-500">请先在左侧选择一件带孔底材</div>'}
        </div>
      </div>
    `;
  } else if (Game.workshopTab === 'fp') {
    const rares = allOwned.filter(x => isCraftableRareOrOrange(x.item));
    if (!rares.some(x => x.item.uid === Game.wsSelectedHostUid) && rares.length > 0) {
      Game.wsSelectedHostUid = rares[0].item.uid;
    }
    const host = (rares.find(x => x.item.uid === Game.wsSelectedHostUid) || {}).item;

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 space-y-1.5 max-h-80 overflow-y-auto">
          <div class="text-xs font-semibold text-amber-200 mb-1">选择要定向洗练的亮金 / 手工橙色装备（橙装自动锁定固有基底）：</div>
          ${rares.map(({ item, tag }) => `
            <button type="button" data-ws-host="${item.uid}" class="ws-host-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedHostUid ? 'border-amber-400 bg-amber-950/30' : 'border-stone-800 bg-stone-900'} text-xs">
              <div class="flex justify-between">
                <span class="${qualityCssClass(item)} font-bold">${item.displayName}</span>
                <span class="mono-num text-amber-300">${item.forgingPotential || 0} FP (${tag})</span>
              </div>
            </button>
          `).join('') || '<div class="text-xs text-stone-500">暂无已鉴定的亮金装备</div>'}
        </div>
        <div class="lg:col-span-7">
          ${host ? `
            <div class="p-4 rounded-xl bg-stone-900/90 border border-yellow-700/50 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-sm font-bold ${qualityCssClass(host)}">${host.displayName}</span>
                <span class="px-2.5 py-1 rounded bg-amber-950 border border-amber-600/60 text-amber-200 text-xs mono-num font-bold">剩余锻造潜能: ${host.forgingPotential || 0} FP</span>
              </div>
              <div class="d2-affix-list space-y-0.5 mono-num border-y border-stone-800 py-2">
                ${host.modifiers.map(m => `<div class="q-magic">${formatStatLine(m.stat, m.value)}</div>`).join('')}
              </div>
              <p class="text-[11px] text-stone-400">每次工艺消耗 5~11 点潜能（有 18% 概率触发赫拉迪姆暴击 0 潜能消耗！），潜能归零即封盘定型。</p>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button type="button" data-fp-mode="lock_prefix" class="fp-craft-btn p-2.5 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-600/60 text-amber-100 text-xs font-semibold">
                  锁前缀 · 重铸后缀<div class="text-[10px] text-stone-300 font-normal mt-0.5">耗 10粉尘 + 3碎块</div>
                </button>
                <button type="button" data-fp-mode="lock_suffix" class="fp-craft-btn p-2.5 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-600/60 text-amber-100 text-xs font-semibold">
                  锁后缀 · 重铸前缀<div class="text-[10px] text-stone-300 font-normal mt-0.5">耗 10粉尘 + 3碎块</div>
                </button>
                <button type="button" data-fp-mode="divine" class="fp-craft-btn p-2.5 rounded-lg bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-600/60 text-indigo-100 text-xs font-semibold">
                  神圣数值重Roll<div class="text-[10px] text-stone-300 font-normal mt-0.5">耗 6粉尘 + 1碎块</div>
                </button>
              </div>
            </div>
          ` : '<div class="text-xs text-stone-500">请先拥有一件已鉴定亮金装备</div>'}
        </div>
      </div>
    `;
  } else if (Game.workshopTab === 'lp') {
    const lpUniques = allOwned.filter(x => x.item.quality === 'unique' && (x.item.legendaryPotential || 0) > 0 && !x.item.isLegendaryFused);
    if (!lpUniques.some(x => x.item.uid === Game.wsSelectedHostUid) && lpUniques.length > 0) {
      Game.wsSelectedHostUid = lpUniques[0].item.uid;
    }
    const host = (lpUniques.find(x => x.item.uid === Game.wsSelectedHostUid) || {}).item;
    const hostSlot = host ? BASES[host.baseId].slot : null;
    const matchingRares = allOwned.filter(x => x.tag !== '已穿戴' && !x.item.locked && isCraftableRareOrOrange(x.item) && (!hostSlot || BASES[x.item.baseId].slot === hostSlot));
    if (!matchingRares.some(x => x.item.uid === Game.wsSelectedDonorUid) && matchingRares.length > 0) {
      Game.wsSelectedDonorUid = matchingRares[0].item.uid;
    }

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 space-y-2">
          <div class="text-xs font-semibold q-fused">1. 选择带 LP 传奇潜能的暗金宿主（如鉴定永久箱里的 2LP 军帽）：</div>
          <div class="space-y-1.5 max-h-48 overflow-y-auto">
            ${lpUniques.map(({ item, tag }) => `
              <button type="button" data-ws-host="${item.uid}" class="ws-host-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedHostUid ? 'border-purple-400 bg-purple-950/30' : 'border-stone-800 bg-stone-900'} text-xs">
                <div class="flex justify-between">
                  <span class="q-unique font-bold">${item.displayName}</span>
                  <span class="q-fused font-bold">★ ${item.legendaryPotential} LP (${tag})</span>
                </div>
              </button>
            `).join('') || '<div class="text-xs text-stone-500 p-2 bg-stone-900 rounded">暂无带 LP 的已鉴定暗金（先去仓库鉴定那顶未鉴定的军帽！）</div>'}
          </div>
          <div class="text-xs font-semibold q-rare pt-2">2. 选择同部位未穿戴且未上锁的亮金 / 手工橙装祭品（将被吞噬销毁 · 🔒上锁受保护）：</div>
          <div class="space-y-1.5 max-h-48 overflow-y-auto">
            ${matchingRares.map(({ item, tag }) => `
              <button type="button" data-ws-donor="${item.uid}" class="ws-donor-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedDonorUid ? 'border-yellow-400 bg-yellow-950/20' : 'border-stone-800 bg-stone-900'} text-xs">
                <div class="flex justify-between">
                  <span class="${qualityCssClass(item)} font-bold">${item.displayName}</span>
                  <span class="text-stone-400">${item.modifiers.length}词条 (${tag})</span>
                </div>
              </button>
            `).join('') || '<div class="text-xs text-stone-500 p-2 bg-stone-900 rounded">暂无同部位未穿戴亮金祭品</div>'}
          </div>
        </div>
        <div class="lg:col-span-7 flex flex-col justify-center">
          <div class="p-5 rounded-xl bg-gradient-to-b from-purple-950/40 to-stone-950 border border-purple-700/60 text-center space-y-3">
            <div class="gothic-title text-base font-bold text-purple-200">永恒传奇融合祭坛（盘活全系传世暗金）</div>
            <p class="text-xs text-stone-300">消耗 1 枚【永恒余烬】（当前拥有: <span class="q-fused font-bold">${Game.drawer.materials.eternal_ember}</span>），将亮金祭品随机 <span class="q-fused font-bold">${host ? host.legendaryPotential : 'N'}</span> 条词缀永久拓印到暗金宿主上，铸就独一无二的紫色传奇神装！</p>
            <button type="button" id="btnExecuteLpFuse" class="px-5 py-2.5 rounded-lg text-xs font-bold bg-purple-800 hover:bg-purple-700 border border-purple-400/60 text-white shadow-lg transition">
              启动永恒传奇吞噬融合
            </button>
          </div>
        </div>
      </div>
    `;
  } else if (Game.workshopTab === 'cube_socket') {
    Stage6Runtime.renderCubeSocketWorkshop(area, allOwned);
  } else if (Game.workshopTab === 'caster_craft') {
    Stage6Runtime.renderCasterCraftWorkshop(area);
  } else if (Game.workshopTab === 'pandemonium') {
    Stage7Runtime.renderPandemoniumWorkshop(area);
  } else if (Game.workshopTab === 'relic_creation') {
    InventoryWorkspace.renderRelicCreationWorkshop(area);
  } else if (Game.workshopTab === 'gamble') {
    GheedGambleRuntime.renderGambleWorkshop(area);
  } else {
    // 世界之石腐化祭坛
    const corruptibles = allOwned.filter(x => !x.item.corrupted);
    if (!corruptibles.some(x => x.item.uid === Game.wsSelectedHostUid) && corruptibles.length > 0) {
      Game.wsSelectedHostUid = corruptibles[0].item.uid;
    }
    const host = (corruptibles.find(x => x.item.uid === Game.wsSelectedHostUid) || {}).item;

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 space-y-1.5 max-h-80 overflow-y-auto">
          <div class="text-xs font-semibold q-corrupt mb-1">选择要投入世界之石裂隙的装备（不可逆！）：</div>
          ${corruptibles.map(({ item, tag }) => `
            <button type="button" data-ws-host="${item.uid}" class="ws-host-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedHostUid ? 'border-red-500 bg-red-950/30' : 'border-stone-800 bg-stone-900'} text-xs">
              <div class="flex justify-between">
                <span class="font-bold ${qualityCssClass(item)}">${item.displayName}</span>
                <span class="text-stone-400">${tag}</span>
              </div>
            </button>
          `).join('') || '<div class="text-xs text-stone-500">所有装备均已腐化</div>'}
        </div>
        <div class="lg:col-span-7">
          <div class="p-5 rounded-xl bg-gradient-to-b from-red-950/40 to-stone-950 border border-red-700/60 space-y-3">
            <div class="flex items-center justify-between">
              <span class="gothic-title text-base font-bold text-red-200">世界之石腐化祭坛 (Vaal 终局博弈)</span>
              <span class="text-xs mono-num q-corrupt">碎片库存: ${Game.drawer.materials.worldstone_shard}</span>
            </div>
            ${host ? `<div class="p-3 rounded bg-black/60 border border-stone-800 text-xs"><div class="font-bold ${qualityCssClass(host)} mb-1">${host.displayName}</div><div class="text-stone-400 mono-num">${host.modifiers.map(m => formatStatLine(m.stat, m.value)).join(' · ')}</div></div>` : ''}
            <div class="grid grid-cols-2 gap-2 text-[11px] text-stone-300">
              <div class="p-2 rounded bg-stone-900/80 border border-stone-800">· 28% 觉醒神级基底 (+1全技能 / +10%FCR / -8%敌电抗)</div>
              <div class="p-2 rounded bg-stone-900/80 border border-stone-800">· 24% 强行冲开底材满孔 或 +15%全抗基底</div>
              <div class="p-2 rounded bg-stone-900/80 border border-stone-800">· 24% 随机一条核心词缀突破上限 +25%</div>
              <div class="p-2 rounded bg-red-950/50 border border-red-900/70 text-red-300">· 24% 【惨遭砖化】原有暗金/符文崩解退化为随机亮金！</div>
            </div>
            <button type="button" id="btnExecuteCorrupt" class="w-full py-2.5 rounded-lg text-xs font-bold bg-red-900 hover:bg-red-800 border border-red-400/60 text-white shadow-lg transition">
              献祭 1 枚世界之石碎片 · 执行不可逆腐化！
            </button>
          </div>
        </div>
      </div>
    `;
  }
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
        <span class="font-bold text-amber-200/90">★ 第 5 主动技能槽 (装备赋予 oskill 跨职槽 · 快捷键 [9])</span>
        <span class="text-[10px] mono-num px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-400">当前未检出 oskill 装备</span>
      </div>
      <div class="text-[11px] text-[#9e907d]">穿戴《战争召唤》(副手切手4帧战吼)、《谜团》(相位传送)、《百兽盟约/古树魂匣》(古树巨熊)、《娜吉秘杖》(69发聚气传送)、《混沌》(魔影旋风) 或《塔格奥4件》(冥河陨石) 后手动选择挂载，接入 25fps Gambit 调度。</div>
    `;
  }
  const pillsHtml = avail.map(m => {
    const isSelected = mounted && mounted.oskillId === m.oskillId && mounted.sourceItemId === m.sourceItemId;
    const softCapped = m.sameClassCappedBaseLevel < m.rawGrantedLevel;
    const swapTag = m.slotGroup === 'weapon_swap'
      ? (m.eligibleToActivate ? `副手切手(${m.swapFramePenalty}F)` : '🔒副手防火墙拦截')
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
    return `<button type="button" data-mount-oskill="${m.oskillId}" ${!m.eligibleToActivate ? 'disabled' : ''} title="${btnTitle}" class="px-2.5 py-1 rounded border text-[11px] mono-num transition text-left ${cls}">
      <span>${isSelected ? '★已挂载 ' : (m.eligibleToActivate ? '◇可切换 ' : '🔒 ')}${m.spec.name}</span>
      <span class="text-[10px] opacity-90 ml-1">Lv.${m.effectiveSkillLevel}${softCapped ? '(本职+3顶)' : ''} · ${swapTag}${chargeTag}</span>
    </button>`;
  }).join('');

  const unmountBtnHtml = (mounted || staleMount)
    ? `<button type="button" data-unmount-oskill="1" title="卸下第 5 主动槽挂载技能并恢复空槽（不占用本命技能动作帧）" class="px-2 py-1 rounded border border-stone-700 bg-stone-900/90 hover:bg-stone-800 text-[11px] mono-num text-stone-300 cursor-pointer transition">✕ ${mounted ? '卸下置空' : '清除失效指定'}</button>`
    : '';

  let liveStatus = avail.some(m => m.eligibleToActivate)
    ? (staleMount
      ? '原指定挂载的 oskill 当前未穿戴或受限（当前按空槽运行）：请点击上方可用技能切换或点击右侧清除'
      : '尚未挂载 oskill：请点击上方技能手动选择')
    : '所有检出 oskill 均处于未满足激活条件状态（详见上方拦截原因）';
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
    liveStatus = `当前 Gambit 自动规则 (${mounted.sourceItemName})：${mounted.spec.defaultGambitRuleDesc}${activeNotes.length > 0 ? ` ｜ ★ ${activeNotes.join(' · ')}` : ''}`;
  }

  const mountBadgeLabel = mounted ? '手动指定挂载' : (staleMount ? '原指定装备未激活(空槽)' : '尚未指定挂载');

  return `
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-bold text-amber-200">★ 第 5 主动技能槽 (oskill 跨职装备技能 · 快捷键 [9] / 自动 Gambit)</span>
      <span class="text-[10px] mono-num ${staleMount ? 'text-amber-300' : 'text-teal-300'}">${mountBadgeLabel} · 检出 ${avail.length} 项</span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">${pillsHtml}${unmountBtnHtml}</div>
    <div class="text-[11px] text-[#c7b79d] mono-num">${liveStatus}</div>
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
    fifthSlotCardEl.innerHTML = renderFifthSlotOskillGambitHtml(heroStGam, slGam);
  }
  const gMKey = getActiveMasteryKey();
  const gDocB = getActiveDoctrineCode() === 'B';
  const isPixGam = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
  document.getElementById('gambitRulesList').innerHTML = Game.gambits.map((g, idx) => {
    const gEmbIdx = g.kind === 'curse_lr' ? 0 : g.kind === 'static_field' ? 1 : g.kind === 'chain_light' ? (gDocB ? 4 : 2) : g.kind === 'light_bolt' ? (gDocB ? 5 : 3) : -1;
    const gEmbUri = (gEmbIdx >= 0 && typeof StageBridge !== 'undefined') ? StageBridge.getSkillEmblemUri(gMKey, gEmbIdx) : '';
    const thMeta = getGambitThresholdMeta(g, gMKey, gDocB ? 'B' : 'A', activePreset);
    return `
    <div class="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2">
        <input type="checkbox" data-gambit-toggle="${idx}" ${g.enabled ? 'checked' : ''} class="gambit-chk rounded bg-stone-950 border-stone-600" />
        <span class="mono-num text-amber-400 font-bold">#${idx + 1}</span>
        ${gEmbUri ? `<span class="w-6 h-6 rounded bg-black/75 border border-stone-700/80 inline-flex items-center justify-center shrink-0"><img src="${gEmbUri}" alt="" class="w-5 h-5 object-contain" style="${isPixGam ? 'image-rendering:pixelated;' : ''}" /></span>` : ''}
        <span class="${g.enabled ? 'text-stone-200' : 'text-stone-500 line-through'}">${getDynamicGambitLabel(g)}</span>
      </div>
      <div class="flex items-center gap-2">
        ${thMeta.editable ? `
          <label class="flex items-center gap-1 text-[11px] text-stone-400 mono-num">
            <span>${thMeta.label}:</span>
            <input type="number" data-gambit-th="${idx}" value="${thMeta.effectiveVal}" min="${thMeta.min}" max="${thMeta.max}" class="gambit-th-input w-14 px-1.5 py-0.5 rounded bg-black border border-stone-700 text-amber-200 text-center" />
          </label>
        ` : ''}
        <button type="button" data-gambit-up="${idx}" ${idx === 0 ? 'disabled' : ''} class="gambit-up-btn px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-[11px] disabled:opacity-30">上移</button>
        <button type="button" data-gambit-down="${idx}" ${idx === Game.gambits.length - 1 ? 'disabled' : ''} class="gambit-down-btn px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-[11px] disabled:opacity-30">下移</button>
      </div>
    </div>`;
  }).join('');

  document.getElementById('atlasPointsBadge').textContent = String(Game.atlasPoints);
  document.getElementById('atlasNodesList').innerHTML = ATLAS_NODES.map(n => {
    const rk = Game.atlasRanks[n.id] || 0;
    return `
      <div class="p-3 rounded-lg bg-stone-900/90 border ${rk > 0 ? 'border-purple-600/60' : 'border-stone-800'} space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-purple-200">${n.name} (${rk}/${n.maxRank})</span>
          <button type="button" data-atlas-id="${n.id}" ${rk >= n.maxRank || Game.atlasPoints <= 0 ? 'disabled' : ''} class="atlas-alloc-btn px-2.5 py-1 rounded text-[11px] font-semibold bg-purple-900 hover:bg-purple-800 text-purple-100 disabled:opacity-30">
            点亮星盘 (+1)
          </button>
        </div>
        <p class="text-[11px] text-stone-400">${n.desc}</p>
      </div>
    `;
  }).join('');
}

export function renderGrailView() {
  const b = getGrailBonuses();
  const navPctEl = document.getElementById('navGrailPctBadge');
  if (navPctEl) navPctEl.textContent = `${b.completionPct}%`;
  if (Game.activeTab !== 'grail') return;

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

  const badgeEl = document.getElementById('grailProgressBadge');
  if (badgeEl) {
    badgeEl.textContent = `总收集 ${gotAll}/${totalAll} (${b.completionPct}%) · 暗金 ${regUniqGot + miGot + pinGot}/${UNIQUES.length} · 绿装 ${setGot}/${SET_ITEMS.length} · 符语 ${rwGot}/${RUNEWORDS.length} · 符文 ${runeGot}/${RUNES.length}`;
  }
  const fillEl = document.getElementById('grailProgressBarFill');
  if (fillEl) fillEl.style.width = `${b.completionPct}%`;

  const stepsEl = document.getElementById('grailMilestoneSteps');
  if (stepsEl) {
    const milestones = [
      [35, '35% 赫拉迪姆学者', '符语下限+6% · 赌博×1.18'],
      [65, '65% 庇护所大贤者', '符语下限+12% · 基石谐振+8%'],
      [90, '90% 圣杯冠冕宗师', '符语下限+20% · 基石谐振+15%'],
      [100, '100% 永恒圣杯大圆满', '全图鉴点亮 · 不朽刷宝冠冕']
    ] as const;
    stepsEl.innerHTML = milestones.map(([th, title, desc]) => {
      const hit = b.completionPct >= th;
      return `
        <div class="px-2.5 py-1.5 rounded border ${hit ? 'bg-amber-950/45 border-amber-500/70 text-amber-200' : 'bg-stone-950/75 border-stone-800 text-stone-500'}">
          <div class="font-bold">${hit ? '★ ' : '🔒 '}${title}</div>
          <div class="text-[10px] ${hit ? 'text-amber-100/85' : 'text-stone-500'}">${desc}</div>
        </div>
      `;
    }).join('');
  }

  const sumEl = document.getElementById('grailBonusesSummary');
  if (sumEl) {
    sumEl.innerHTML = `
      <div>· 圣杯冠冕：<span class="font-bold q-unique">${b.milestoneTitle}</span></div>
      <div>· 符语变量神恩：<span class="font-bold text-amber-200">${b.rwRollFloorRatio > 0 ? `防极低垫底 +${Math.round(b.rwRollFloorRatio * 100)}%` : '集满35%解锁'}</span></div>
      <div>· 基德赌博欧气：<span class="font-bold text-emerald-300">暗金/绿装 ×${b.gheedLuckMult}</span></div>
      <div>· 锻造/LP倍率：<span class="font-bold q-fused">+${b.bonusFp} FP / LP×${b.lpMult}</span></div>
      <div>· 全局寻宝/离线：<span class="font-bold text-yellow-300">+${b.bonusMf}% MF · ${b.maxOfflineHrs}h</span></div>
    `;
  }

  const actBossNames: Record<number, string> = {
    1: '第1幕魔神·安达利尔',
    2: '第2幕魔神·督瑞尔',
    3: '第3幕魔神·墨菲斯托',
    4: '第4幕魔神·恐惧魔君',
    5: '第5幕魔神·巴尔'
  };
  const allCards = [
    ...regUniques.map(u => {
      const ql = u.qlvl || 30;
      const rTier = getUniqueGrailRarityTier(u);
      const tierHint = rTier.tier === 'T0'
        ? '地狱 85+ 高危区 / 恐怖地带 (太古圣杯级极低掉率)'
        : (rTier.tier === 'T1' ? '地狱精英与守关魔神 (流派核心级稀有掉率)' : (ql >= 52 ? '噩梦后期 / 地狱精英与魔神' : '普通后期 / 噩梦各幕首领'));
      return {
        cat: 'uniques',
        tipKey: `uniq:${u.id}`,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
        name: u.name,
        sub: `${BASES[u.baseId]?.name || u.baseId} · ${rTier.badge} (qlvl ${ql})`,
        sourceHint: `掉落出处：怪物等级 mLvl ≥ ${Math.max(1, ql - 4)} · ${tierHint}`,
        ok: Game.grail.uniques.has(u.id),
        cls: rTier.tier === 'T0' ? 'text-amber-300' : 'q-unique'
      };
    }),
    ...pinUniques.map(u => ({
      cat: 'pinnacle',
      tipKey: `uniq:${u.id}`,
      iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
      name: u.name,
      sub: `${BASES[u.baseId]?.name || u.baseId} · 💀绝望深渊III巅峰限定圣物`,
      sourceHint: `巅峰限定：地狱【绝望深渊 III (WT3)】讨伐 Lv.115 堕天死神·马萨伊尔 100% 专属掉落（保底 2~3 LP）`,
      ok: Game.grail.uniques.has(u.id),
      cls: 'text-cyan-300'
    })),
    ...miUniques.map(u => {
      const actNo = u.miBossAct || 1;
      return {
        cat: 'mis',
        tipKey: `uniq:${u.id}`,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'unique', uniqueId: u.id, baseId: u.baseId }, BASES[u.baseId]?.slot || '') : '',
        name: u.name,
        sub: `${BASES[u.baseId]?.name || u.baseId} · ☣魔神专属特绿(MI)`,
        sourceHint: `定点掉落：${actBossNames[actNo] || '守关魔神'}（噩梦 0.12% / 地狱 0.22%~0.41% 长线追猎）`,
        ok: Game.grail.uniques.has(u.id),
        cls: 'text-lime-300'
      };
    }),
    ...SET_ITEMS.map(si => {
      const fam = SET_FAMILIES[si.setId];
      const famShort = fam ? fam.name.split(' ')[0] : '职业绿装';
      const ql = si.qlvl || 55;
      const sTier = getSetGrailRarityTier(si);
      return {
        cat: 'sets',
        tipKey: `set:${si.id}`,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri({ quality: 'set', setItemId: si.id, baseId: si.baseId }, BASES[si.baseId]?.slot || '') : '',
        name: si.name,
        sub: `${famShort} (${fam ? `${fam.fullPieces}件满套` : '套装'}) · ${BASES[si.baseId]?.name || si.baseId} · ${sTier.badge}`,
        sourceHint: `掉落出处：mLvl ≥ ${Math.max(1, ql - 6)} 精英/魔神${sTier.tier === 'T1' ? ' (核心重器稀有)' : ''}，或祭坛同套转换`,
        ok: Boolean(Game.grail.sets && Game.grail.sets.has(si.id)),
        cls: 'q-set'
      };
    }),
    ...RUNEWORDS.map(rw => {
      const seqStr = (rw.seq || []).map((rid: string) => {
        const rObj = RUNE_MAP[rid];
        return rObj ? `${rObj.order}#${rObj.name.split(' ')[1] || ''}` : rid;
      }).join(' + ');
      const rwBase = Object.values(BASES).find((bObj: any) => bObj && matchesRunewordBase(rw, bObj) && (bObj.maxSoc || 0) >= (rw.seq || []).length)
        || Object.values(BASES).find((bObj: any) => bObj && matchesRunewordBase(rw, bObj));
      const rwLi = calcRunewordEquipLevelInfo(rw);
      return {
        cat: 'runewords',
        tipKey: `rw:${rw.id}`,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(rwBase ? { baseId: (rwBase as any).id } : null, (rwBase as any)?.slot || 'weapon') : '',
        name: rw.name,
        sub: `${(rw.seq || []).length}孔${isOriginalRuneword(rw) ? '★原创' : '经典'}符语 · 常规Lv.${rwLi.reqLvl}${rwLi.starterBaseLv1Eligible ? '(新手底材Lv.1)' : ''} · [${seqStr}]`,
        sourceHint: `唤醒方式：在祭坛/原地铁匠台向 ${(rw.seq || []).length} 孔非魔法底材按序镶入上述符文`,
        ok: Game.grail.runewords.has(rw.id),
        cls: 'q-crafted'
      };
    }),
    ...RUNES.map(r => {
      const dropWhere = r.order <= 12
        ? '普通/噩梦/地狱全境 & 高塔女伯爵'
        : (r.order <= 20 ? '噩梦/地狱女伯爵、灵魂熔炉或 3合1 升阶' : '地狱高阶裂隙/牛场/恐怖地带或 2合1 升阶');
      return {
        cat: 'runes',
        tipKey: `rune:${r.id}`,
        iconUri: typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(r, 'rune') : '',
        name: r.name,
        sub: `第 ${r.order}# 号赫拉迪姆古符文`,
        sourceHint: `获取途径：${dropWhere}`,
        ok: Game.grail.runes.has(r.id),
        cls: 'q-rune'
      };
    })
  ];

  const curCat = (Game as any).grailCategoryFilter || 'all';
  const curStatus = (Game as any).grailStatusFilter || 'all';
  const kw = String((Game as any).grailSearchQuery || '').trim().toLowerCase();

  const catTabsEl = document.getElementById('grailCategoryTabs');
  if (catTabsEl) {
    const catDefs = [
      ['all', `🏆 全部 (${gotAll}/${totalAll})`],
      ['pinnacle', `💀 绝望III圣物 (${pinGot}/${pinUniques.length})`],
      ['uniques', `⚔ 传世暗金 (${regUniqGot}/${regUniques.length})`],
      ['mis', `☣ 魔神特绿MI (${miGot}/${miUniques.length})`],
      ['sets', `🌿 13套绿装 (${setGot}/${SET_ITEMS.length})`],
      ['runewords', `📜 符文之语 (${rwGot}/${RUNEWORDS.length})`],
      ['runes', `◈ 古符文 (${runeGot}/${RUNES.length})`]
    ];
    catTabsEl.innerHTML = catDefs.map(([cid, lbl]) => {
      const on = curCat === cid;
      return `<button type="button" data-grail-cat="${cid}" class="px-2.5 py-1 rounded border transition ${on ? 'ruin-btn-ember font-bold' : 'ruin-btn'}">${lbl}</button>`;
    }).join('');
  }

  const statusEl = document.getElementById('grailStatusFilterBar');
  if (statusEl) {
    const stDefs = [
      ['all', '全部'],
      ['collected', `★已点亮 (${gotAll})`],
      ['missing', `🔒未收集 (${totalAll - gotAll})`]
    ];
    statusEl.innerHTML = stDefs.map(([sid, lbl]) => {
      const on = curStatus === sid;
      return `<button type="button" data-grail-status="${sid}" class="px-2 py-1 rounded border transition ${on ? 'bg-[#2a2013] border-[#d4af37] text-amber-200 font-bold' : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'}">${lbl}</button>`;
    }).join('');
  }

  const breakdownEl = document.getElementById('grailCategoryBreakdownCard');
  if (breakdownEl) {
    const rows = [
      ['绝望III巅峰限定圣物', pinGot, pinUniques.length, 'text-cyan-300'],
      ['传世暗金圣物', regUniqGot, regUniques.length, 'q-unique'],
      ['五幕魔神特绿 (MI)', miGot, miUniques.length, 'text-lime-300'],
      ['13套职业与双职绿装', setGot, SET_ITEMS.length, 'q-set'],
      ['赫拉迪姆符文之语', rwGot, RUNEWORDS.length, 'q-crafted'],
      ['33号太古符文序列', runeGot, RUNES.length, 'q-rune']
    ] as const;
    breakdownEl.innerHTML = `
      <div class="gothic-title text-sm font-bold text-amber-200 border-b border-stone-800 pb-1.5">📊 五大圣杯分卷完成度</div>
      <div class="space-y-2 pt-0.5 mono-num">
        ${rows.map(([lbl, g, t, cls]) => {
          const pct = Math.round((g / Math.max(1, t)) * 100);
          return `
            <div class="space-y-0.5">
              <div class="flex justify-between text-[11px]">
                <span class="${cls} font-semibold">${lbl}</span>
                <span class="text-stone-300">${g} / ${t} (${pct}%)</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-black/80 overflow-hidden">
                <div class="h-full bg-amber-500/85" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const filtered = allCards.filter(c => {
    if (curCat !== 'all' && c.cat !== curCat) return false;
    if (curStatus === 'collected' && !c.ok) return false;
    if (curStatus === 'missing' && c.ok) return false;
    if (kw && !`${c.name} ${c.sub} ${c.sourceHint}`.toLowerCase().includes(kw)) return false;
    return true;
  });

  const gridEl = document.getElementById('grailCollectionGrid');
  if (gridEl) {
    gridEl.innerHTML = filtered.length > 0
      ? filtered.map(c => `
        <div data-grail-tip="${c.tipKey}" class="p-2.5 rounded-lg border ${c.ok ? 'bg-amber-950/25 border-amber-600/60 shadow-sm' : 'bg-stone-950/90 border-stone-800/90 opacity-80'} hover:border-amber-400/85 hover:opacity-100 cursor-help transition text-xs space-y-1">
          <div class="flex items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
              ${(c as any).iconUri ? `<img src="${(c as any).iconUri}" alt="" class="w-5 h-5 object-contain shrink-0 rounded bg-black/50 p-0.5 border border-stone-800/90" />` : ''}
              <span class="font-bold ${c.cls} truncate">${c.ok ? '★ ' : '🔒 '}${c.name}</span>
            </div>
            <span class="text-[10px] shrink-0 px-1.5 py-0.2 rounded ${c.ok ? 'bg-amber-900/60 text-amber-200 border border-amber-600/50' : 'bg-stone-900 text-stone-400 border border-stone-800'}">${c.ok ? '已点亮' : '待收集'}</span>
          </div>
          <div class="text-[10px] text-stone-300 truncate">${c.sub}</div>
          <div class="text-[10px] ${c.ok ? 'text-emerald-300/85' : 'text-amber-300/80'}">${c.sourceHint}</div>
        </div>
      `).join('')
      : '<div class="col-span-full py-6 text-center text-xs text-stone-500">当前筛选条件下没有匹配的圣杯条目</div>';
  }
}

export function renderAll() {
  if (typeof ProgressiveUiRuntime !== 'undefined') ProgressiveUiRuntime.sync();
  renderHud();
  if (typeof Stage9Runtime !== 'undefined') Stage9Runtime.updateDockVitals();
  renderRoguelikeMap();
  renderBattleDynamic();
  renderCombatLogs();
  renderInventoryView();
  renderWorkshopView();
  renderGambitAndAtlasView();
  renderGrailView();
  if (typeof SanctuaryBuildAndCodex !== 'undefined') {
    if (typeof SanctuaryBuildAndCodex.evaluateAndCelebrateBreakpoints === 'function') {
      SanctuaryBuildAndCodex.evaluateAndCelebrateBreakpoints(false);
    }
    SanctuaryBuildAndCodex.syncUnspentBadges();
    SanctuaryBuildAndCodex.renderCharacterSheetView();
    SanctuaryBuildAndCodex.renderCodexView();
  }
}


export const pushLogUi = pushLog;
export const showToastUi = showToast;
export function renderAllUi(): void {
  renderAll();
  coreSimStore.notify();
}
