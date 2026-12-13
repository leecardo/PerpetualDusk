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
  const totalRunes = Object.values<number>(Game.drawer.runes).reduce((a, b) => a + b, 0);
  const s7Hud = (typeof Stage7Runtime !== 'undefined') ? Stage7Runtime.renderHudBadgesHtml() : '';
  document.getElementById('hudCurrencyStrip').innerHTML = `
    <button type="button" data-goto-gamble="1" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-amber-950/60 border border-yellow-600/60 text-yellow-300 font-semibold transition" title="点击前往工坊【8. 基德赌博商店】挥霍金币盲赌暗金/绿装与Lv.93蓝链">🪙 金币: ${(m.gold || 0).toLocaleString()} [赌博]</button>
    <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-sky-300">粉尘: ${m.arcane_dust}</span>
    <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-yellow-300">碎块: ${m.blacksmith_shard}</span>
    <span class="px-2 py-0.5 rounded bg-stone-900 border border-red-900/60 q-corrupt">世界石: ${m.worldstone_shard}</span>
    <span class="px-2 py-0.5 rounded bg-stone-900 border border-purple-900/60 q-fused">余烬: ${m.eternal_ember}</span>
    <span class="px-2 py-0.5 rounded bg-stone-900 border border-amber-900/60 q-rune">符文: ${totalRunes}</span>
    ${s7Hud}
  `;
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

export function renderInventoryView() {
  if (Game.activeTab !== 'inventory') return;
  document.getElementById('bagCountLabel').textContent = String(Game.bag.length);
  const bagMaxEl = document.getElementById('bagMaxCapLabel');
  if (bagMaxEl && typeof Stage6Runtime !== 'undefined') bagMaxEl.textContent = String(Stage6Runtime.getEffectiveBagCapacity());
  document.getElementById('stashCountLabel').textContent = String(Game.stash.length);

  const swapBtn = document.getElementById('btnSwapWeaponSet');
  if (swapBtn) {
    const heroStNow = getHeroAggregatedStats();
    swapBtn.textContent = `⇄ 切主副手 [X] (当前: ${Game.activeWeaponSet === 2 ? 'II套' : 'I套'}${heroStNow.cta_from_swap ? ' · 副手CTA生效' : ''})`;
  }
  const setTagCur = Game.activeWeaponSet === 2 ? 'II套当前' : 'I套主战';
  const setTagAlt = Game.activeWeaponSet === 2 ? 'I套后台' : 'II套战吼/备用';
  const slotNames = {
    weapon: `主手武器 [${setTagCur}]`,
    shield: (Game.equipped.shield && BASES[Game.equipped.shield.baseId]?.slot === 'weapon')
      ? `${CLAW_BASE_IDS.includes(Game.equipped.shield.baseId) ? '副手双爪' : (HAND_XBOW_BASE_IDS.includes(Game.equipped.shield.baseId) ? '副手双弩' : '副手双持')} [${setTagCur}]`
      : `副手护具 [${setTagCur}]`,
    alt_weapon: `II套副武 [${setTagAlt}]`,
    alt_shield: (Game.equipped.alt_shield && BASES[Game.equipped.alt_shield.baseId]?.slot === 'weapon')
      ? `II套双持 [${setTagAlt}]`
      : `II套副盾 [${setTagAlt}]`,
    helm: '头盔 / 头环',
    armor: '胸甲',
    amulet: '项链',
    belt_eq: '腰带',
    gloves: '手套',
    boots: '战靴',
    ring: '左戒 ①',
    ring_2: '右戒 ②',
    merc_weapon: `${getActiveMercSpec().shortTab} · 武器`,
    merc_helm: `${getActiveMercSpec().shortTab} · 头盔`,
    merc_armor: `${getActiveMercSpec().shortTab} · 胸甲`
  };
  if (typeof Stage6Runtime !== 'undefined') Stage6Runtime.renderCharmMatrixUI();
  const invMercBar = document.getElementById('invMercQuickSwitchBar');
  if (invMercBar) {
    const curMSpec = getActiveMercSpec();
    const wepHint = { act1_rogue: '弓', act2_desert: '长柄', act3_ironwolf: '剑/球', act5_barbarian: '剑/斧/锤' };
    const invBuyCost = getMercBuybackCost();
    const mercDeadInv = Boolean(Game.combat?.merc && Game.combat.merc.hp <= 0);
    invMercBar.innerHTML = `
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-stone-400" title="切换佣兵时，头盔与胸甲直接保留，不兼容武器自动退回公共大箱子">契约随从 (${curMSpec.shortTab}·用${wepHint[curMSpec.id]}):</span>
        ${mercDeadInv
          ? `<button type="button" data-merc-buyback="1" class="px-2 py-0.5 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold cursor-pointer">🪙 立即买活 (${invBuyCost.toLocaleString()}金)</button>`
          : `<span class="text-[10px] text-emerald-300">在场 HP ${Math.round(Game.combat?.merc?.hp || 0)}/${Game.combat?.merc?.maxHp || 0}</span>`}
      </div>
      <div class="flex flex-wrap items-center gap-1">
        ${Object.values(MERC_ARCHETYPES).map(ma => `<button type="button" data-merc-type="${ma.id}" class="px-2 py-0.5 rounded border transition ${Game.mercType === ma.id ? 'ruin-btn-ember font-bold' : 'ruin-btn text-[10px]'}" title="${ma.name} · ${ma.roleTag}">${ma.shortTab}</button>`).join('')}
      </div>
    `;
  }
  const activeSlForEqGrid = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const activePriForEqGrid = activeSlForEqGrid ? (activeSlForEqGrid.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  document.getElementById('equippedSlotsGrid').innerHTML = Object.entries(slotNames).map(([slot, label]) => {
    const it = Game.equipped[slot];
    const sel = it && it.uid === Game.selectedItemUid;
    const iconUri = (typeof StageBridge !== 'undefined') ? StageBridge.getRelicIconUri(it, slot) : '';
    const isPixelIcon = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
    let emptySlotHint = '空置';
    if (!it && (slot === 'shield' || slot === 'alt_shield')) {
      const pairedMain = Game.equipped[slot === 'alt_shield' ? 'alt_weapon' : 'weapon'];
      const pairInfo = checkWeaponOffhandPairCompat(pairedMain, null, activePriForEqGrid);
      if (pairInfo.lockBadge === '双手武器占用副手') {
        emptySlotHint = '<span class="text-amber-400/90">[双手武器占用副手]</span>';
      } else if (pairInfo.lockBadge === '弓弩副手·仅限箭袋') {
        emptySlotHint = '<span class="text-emerald-300/90">[空置 · 仅限挂载箭袋]</span>';
      }
    }
    return `
      <button type="button" data-select-uid="${it ? it.uid : ''}" class="item-select-btn text-left p-2 rounded-lg bg-stone-900/90 border ${sel ? 'border-amber-400' : 'border-stone-800'} hover:border-stone-600 transition flex items-center gap-2.5">
        ${iconUri ? `<div class="w-9 h-9 rounded bg-black/70 border ${it ? (it.quality === 'unique' || it.activeRunewordId ? 'border-amber-600/70' : it.quality === 'set' ? 'border-emerald-600/70' : it.quality === 'crafted' ? 'border-orange-500/70' : 'border-stone-700') : 'border-stone-800/80'} flex items-center justify-center shrink-0 overflow-hidden"><img src="${iconUri}" alt="" class="w-8 h-8 object-contain ${it ? '' : 'opacity-25 grayscale'}" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" /></div>` : ''}
        <div class="min-w-0 flex-1">
          <div class="text-[10px] text-stone-500 truncate">${label}</div>
          <div class="text-xs font-semibold truncate ${qualityCssClass(it)}">${it ? `${it.locked ? '<span class="text-[#e5c46b]" title="已开启圣物防误操作锁">🔒 </span>' : ''}${it.displayName}` : emptySlotHint}</div>
          ${it ? `<div class="text-[10px] text-stone-400 mono-num mt-0.5 truncate">${it.sockets > 0 ? `[${getUsedSocketCount(it)}/${it.sockets}孔] ` : ''}${it.legendaryPotential ? `★${it.legendaryPotential}LP ` : ''}${it.corrupted ? '<span class="q-corrupt">[已腐化]</span>' : ''}</div>` : ''}
        </div>
      </button>
    `;
  }).join('');

  // v70 布局方案 B：同步刷新 [I] 行囊穿戴栏左侧 8-Bit 动态全身纸娃娃、武器握持徽记与神装异象芯片
  if (typeof StageBridge !== 'undefined' && typeof StageBridge.renderHero8BitPaperDollCanvases === 'function') {
    const pdProfInv = StageBridge.renderHero8BitPaperDollCanvases() || StageBridge.computeHero8BitPaperDollProfile();
    const gripBadgeEl = document.getElementById('invHero8BitGripBadge');
    if (gripBadgeEl && pdProfInv) {
      gripBadgeEl.textContent = `${pdProfInv.activeSetNum} · ${pdProfInv.gripLabel}`;
      gripBadgeEl.title = `${pdProfInv.formLabel} · ${pdProfInv.armorThemeLabel}`;
    }
    const invChipsEl = document.getElementById('invHero8BitFxChips');
    if (invChipsEl && pdProfInv) {
      if (pdProfInv.activeRelicFx && pdProfInv.activeRelicFx.length > 0) {
        invChipsEl.innerHTML = pdProfInv.activeRelicFx.map((fx: any) => {
          const isHl = StageBridge.highlightedRelicFxId === fx.id;
          return `<button type="button" data-relic-fx-id="${fx.id}" class="px-1.5 py-0.5 rounded border text-[10px] font-semibold transition ${fx.badgeCls} ${isHl ? 'ring-1 ring-amber-300' : ''}" title="${fx.desc}">${fx.name}</button>`;
        }).join('');
      } else {
        invChipsEl.innerHTML = `<span class="text-[10px] text-[#9f917d] text-center">穿戴核心T1/T0或满套点亮异象</span>`;
      }
    }
  }

  // 赫拉迪姆六页分类大箱子宝库 + 博物架/词缀名录双视图渲染
  const rawList = Game.inventoryTab === 'bag' ? Game.bag : Game.stash;
  const ux = (typeof RuinsUxRuntime !== 'undefined') ? RuinsUxRuntime : { vaultPage: 'all', vaultViewMode: 'detail', invFilter: 'all' };
  const vaultPage = Game.inventoryTab === 'stash' ? (ux.vaultPage || 'all') : 'all';
  const viewMode = ux.vaultViewMode || 'detail';

  const matchVaultPage = (it, pg) => {
    if (pg === 'all') return true;
    if (pg === 'uniques') return it.quality === 'unique' && !it.activeRunewordId;
    if (pg === 'sets') return it.quality === 'set';
    if (pg === 'runewords_bases') return Boolean(it.activeRunewordId) || it.quality === 'normal' || it.quality === 'superior';
    if (pg === 'crafted_rares') return it.quality === 'crafted' || it.quality === 'rare' || it.quality === 'magic';
    if (pg === 'locked_lp') return Boolean(it.locked) || (it.legendaryPotential || 0) > 0 || Boolean(it.isLegendaryFused);
    return true;
  };

  // 更新大箱子战利品总览条与六大分类宝库页签
  const sumEl = document.getElementById('vaultTrophySummaryStrip');
  const tabsEl = document.getElementById('stashVaultTabsBar');
  if (sumEl) {
    const allOwnedStash = Game.stash;
    const uCnt = allOwnedStash.filter(x => x.quality === 'unique').length;
    const sCnt = allOwnedStash.filter(x => x.quality === 'set').length;
    const rwCnt = allOwnedStash.filter(x => x.activeRunewordId).length;
    const lpCnt = allOwnedStash.filter(x => (x.legendaryPotential || 0) > 0 || x.isLegendaryFused).length;
    const newCnt = rawList.filter(x => x._isNewLoot).length;
    const ownedSetIds = new Set(getAllOwnedItems().filter(e => e.item.quality === 'set').map(e => e.item.setItemId));
    const completedSets = Object.values(SET_FAMILIES).filter(fam => SET_ITEMS.filter(si => si.setId === fam.id).every(si => ownedSetIds.has(si.id))).length;
    sumEl.innerHTML = Game.inventoryTab === 'stash'
      ? `🏛 <strong>永久宝库藏品总览</strong>：暗金 <span class="q-unique font-bold">${uCnt}</span> · 绿装 <span class="q-set font-bold">${sCnt}</span> (集齐 <span class="text-emerald-300 font-bold">${completedSets}/8</span> 套) · 符语 <span class="text-amber-300 font-bold">${rwCnt}</span> · ★LP潜能 <span class="q-fused font-bold">${lpCnt}</span>${newCnt > 0 ? ` · <span class="text-yellow-300 font-bold">✨新战利品 ${newCnt}</span>` : ''}`
      : (() => { const lbC = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.LOCKBOX_CAPACITY) ? ChronicleRuntime.LOCKBOX_CAPACITY : 4; const totC = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48; return `🎒 <strong>随身扩容行囊 (${Game.bag.length}/${totC})</strong>：保底保险匣 <span class="text-yellow-300 font-bold">${Game.bag.filter(x => x._inLockbox).length}/${lbC}</span> · 次元脏包 <span class="text-orange-300 font-bold">${Game.bag.filter(x => !x._inLockbox).length}/${Math.max(16, totC - lbC)}</span>${newCnt > 0 ? ` · <span class="text-yellow-300 font-bold">✨新掉落 ${newCnt}</span>` : ''}`; })();
  }
  const modeBtn = document.getElementById('btnToggleVaultViewMode');
  if (modeBtn) {
    modeBtn.textContent = viewMode === 'gallery' ? '☰ 切为词缀详列卡' : '▦ 切为博物架大图标';
  }
  if (tabsEl) {
    if (Game.inventoryTab === 'stash') {
      const pages = [
        ['all', '🏛 全部宝库', Game.stash.length, 'text-[#e5d4b7]'],
        ['uniques', '🏆 传世暗金', Game.stash.filter(x => matchVaultPage(x, 'uniques')).length, 'q-unique'],
        ['sets', '🌿 职业绿装套', Game.stash.filter(x => matchVaultPage(x, 'sets')).length, 'q-set'],
        ['runewords_bases', '📜 符语&底材', Game.stash.filter(x => matchVaultPage(x, 'runewords_bases')).length, 'text-amber-200'],
        ['crafted_rares', '🔶 手工橙&亮金', Game.stash.filter(x => matchVaultPage(x, 'crafted_rares')).length, 'q-crafted'],
        ['locked_lp', '🔒 镇库&★LP', Game.stash.filter(x => matchVaultPage(x, 'locked_lp')).length, 'q-fused']
      ];
      tabsEl.innerHTML = pages.map(([pid, lbl, cnt, cls]) => {
        const on = vaultPage === pid;
        return `<button type="button" data-vault-page="${pid}" class="px-2 py-1 rounded border transition ${on ? 'bg-[#2a2013] border-[#d4af37] font-bold shadow-sm' : 'bg-[#15120f] hover:bg-[#1d1814] border-[#2c241c] opacity-85'} ${cls}">${lbl} (${cnt})</button>`;
      }).join('');
    } else {
      tabsEl.innerHTML = `<span class="text-[11px] text-[#9e917e]">提示：点击上方「赫拉迪姆永久箱」可开启 <strong>6 页分类宝库页签（暗金 / 八大绿套 / 符语底材 / 手工橙 / 镇库★LP）</strong>；踩古路点可一键入库。</span>`;
    }
  }

  // v72 同步五维整理控件状态 + 同款暗金/套装重复比对分析 + 部位筛选条实时计数徽章
  const selSortEl = document.querySelector<HTMLSelectElement>('#selInventorySortMode');
  if (selSortEl && selSortEl.value !== (Game.invSortMode || 'slot_category')) {
    selSortEl.value = Game.invSortMode || 'slot_category';
  }
  const chkAutoSortEl = document.querySelector<HTMLInputElement>('#chkAutoSortOnDeposit');
  if (chkAutoSortEl) chkAutoSortEl.checked = Game.autoSortOnDeposit !== false;
  const btnGrpHdrEl = document.getElementById('btnToggleInvGroupHeaders');
  if (btnGrpHdrEl) {
    const grpOn = Game.invGroupHeaders !== false;
    btnGrpHdrEl.textContent = grpOn ? '▤ 分区:开' : '▤ 分区:关';
    btnGrpHdrEl.className = grpOn
      ? 'ruin-btn-ember px-2 py-1 text-[11px] mono-num font-semibold'
      : 'ruin-btn px-2 py-1 text-[11px] mono-num text-stone-400';
  }

  const dupRelicMap = analyzeDuplicateRelics(rawList);
  let salvageableDupCount = 0;
  for (const dm of dupRelicMap.values()) {
    if (!dm.isBest && dm.canAutoSalvage) salvageableDupCount += 1;
  }
  const btnDedupeEl = document.getElementById('btnDedupeInferiorRelics');
  if (btnDedupeEl) {
    btnDedupeEl.textContent = salvageableDupCount > 0 ? `♻ 去重次级(${salvageableDupCount})` : '♻ 一键去重次级';
  }
  const btnOpenClearStashEl = document.getElementById('btnOpenClearStashModal');
  if (btnOpenClearStashEl) {
    btnOpenClearStashEl.classList.toggle('hidden', Game.inventoryTab === 'bag');
  }
  const btnQuickDepEl = document.getElementById('btnQuickDepositAll');
  if (btnQuickDepEl) {
    btnQuickDepEl.classList.toggle('hidden', Game.inventoryTab !== 'bag');
  }

  const pageScopedList = rawList.filter(it => matchVaultPage(it, vaultPage));
  const matchSlotFilter = (it: any, flt: string): boolean => {
    if (flt === 'all') return true;
    const baseDef = BASES[it.baseId];
    const sl = baseDef?.slot || '';
    if (flt === 'weapon_grp') return sl === 'weapon';
    if (flt === 'offhand_grp') return sl === 'shield';
    if (flt === 'armor_grp') return sl === 'helm' || sl === 'armor' || sl === 'belt_eq' || sl === 'gloves' || sl === 'boots';
    if (flt === 'jewelry_grp') return sl === 'amulet' || sl === 'ring';
    if (flt === 'merc_grp') return sl.startsWith('merc_') || isItemCompatibleWithActiveMercWeapon(it);
    if (flt === 'socket_base') return (it.sockets > 0 && !it.activeRunewordId) || it.quality === 'normal' || it.quality === 'superior';
    if (flt === 'high_tier') return it.quality === 'unique' || it.quality === 'set' || it.quality === 'crafted' || Boolean(it.activeRunewordId);
    if (flt === 'duplicates') return dupRelicMap.has(it.uid);
    return true;
  };

  const activeFlt = ux.invFilter || 'all';
  const fltBarEl = document.getElementById('inventoryFilterBar');
  if (fltBarEl) {
    const fltBaseLabels: Record<string, string> = {
      all: '全部',
      weapon_grp: '主手武器',
      offhand_grp: '副手',
      armor_grp: '防具',
      jewelry_grp: '首饰',
      merc_grp: '随从装',
      socket_base: '有孔底材',
      high_tier: '暗金/绿/符语',
      duplicates: '♻ 重复收藏',
    };
    fltBarEl.querySelectorAll<HTMLElement>('.inv-flt-btn').forEach(b => {
      const fid = b.getAttribute('data-inv-filter') || 'all';
      const cnt = pageScopedList.filter(x => matchSlotFilter(x, fid)).length;
      const baseLbl = fltBaseLabels[fid] || b.textContent || fid;
      b.textContent = `${baseLbl}(${cnt})`;
      const on = fid === activeFlt;
      b.className = on
        ? 'inv-flt-btn ruin-btn-ember px-2 py-0.5 font-semibold'
        : 'inv-flt-btn ruin-btn px-2 py-0.5' + (fid === 'high_tier' ? ' text-[#d6be8a]' : (fid === 'duplicates' ? ' text-amber-200' : ''));
    });
  }

  const list = pageScopedList.filter(it => matchSlotFilter(it, activeFlt)).filter(it => {
    const kw = (Game.invSearchQuery || '').trim().toLowerCase();
    if (!kw) return true;
    const bObj = BASES[it.baseId] || { name: '' };
    const famObj = (it.quality === 'set' && it.setId && SET_FAMILIES[it.setId]) ? SET_FAMILIES[it.setId].name : '';
    const hay = [
      it.identified ? it.displayName : `未鉴定的 ${bObj.name}`,
      bObj.name,
      famObj,
      it.sockets > 0 ? `${it.sockets}孔` : '0孔',
      it.ethereal ? '无形 eth' : '',
      it.legendaryPotential ? `${it.legendaryPotential}lp lp` : '',
      it.corrupted ? '已腐化' : '',
      it.quality === 'unique' ? '暗金' : it.quality === 'set' ? '绿装 套装' : it.quality === 'rare' ? '亮金 黄装' : it.quality === 'crafted' ? '手工 橙装' : '白板 底材',
      ...(it.identified ? (it.modifiers || []).map(m => formatStatLine(m.stat, m.value)) : [])
    ].join(' ').toLowerCase();
    return hay.includes(kw);
  });
  // v38：核心词缀一键高亮与多词缀交集寻猎（如同时点选 ⚡FCR + 👑技能 寻猎 2/20 极品法系装，或 ⚔IAS + 🔨压碎CB 寻猎物理弑神装）
  if (!Array.isArray(ux.affixHighlights)) ux.affixHighlights = [];
  if (!ux.affixFilterMode) ux.affixFilterMode = 'highlight'; // 'highlight' (高亮浮现+暗化未命中) | 'strict' (仅显命中)
  const AFFIX_HIGHLIGHT_DEFS = [
    { id: 'fcr', label: '⚡施法FCR', stats: ['faster_cast_rate'], badge: m => `⚡+${m.value}%FCR` },
    { id: 'ias', label: '⚔攻速IAS', stats: ['increased_attack_speed'], badge: m => `⚔+${m.value}%IAS` },
    { id: 'skills', label: '👑技能等级', stats: ['all_skills', 'sorceress_skills', 'teleport_oskill', 'battle_orders_oskill'], badge: m => m.stat === 'teleport_oskill' ? `👑+${m.value}传送` : `👑+${m.value}技能` },
    { id: 'cb', label: '🔨压碎CB', stats: ['crushing_blow_pct'], badge: m => `🔨+${m.value}%CB` },
    { id: 'crit_ow', label: '🩸暴击/撕裂', stats: ['crit_deadly_pct', 'open_wounds_chance_pct'], badge: m => m.stat === 'crit_deadly_pct' ? `🩸+${m.value}%暴击` : `🩸+${m.value}%撕裂` },
    { id: 'res', label: '🛡全抗/单抗', stats: ['all_resistances', 'lightning_resist', 'fire_resist', 'cold_resist', 'poison_resist', 'max_light_res_cap_bonus'], badge: m => m.stat === 'all_resistances' ? `🛡+${m.value}%全抗` : `🛡+${m.value}%抗` },
    { id: 'pierce_aura', label: '🌩破抗/光环', stats: ['enemy_light_res_pierce', 'conviction_aura_lvl', 'fanaticism_aura_lvl', 'meditation_aura_lvl', 'cleansing_lr_proc'], badge: m => m.stat === 'enemy_light_res_pierce' ? `🌩-${Math.abs(m.value)}%敌抗` : `🌩光环Lv.${m.value || 15}` },
    { id: 'mf', label: '🍀寻宝MF', stats: ['magic_find'], badge: m => `🍀+${m.value}%MF` },
    { id: 'ctc_ks', label: '⚡特效/基石', special: it => (it.modifiers || []).some(m => m.stat.startsWith('proc_') || m.stat.startsWith('ks_') || ['holy_shock_aura_lvl', 'redemption_aura_lvl', 'sanctuary_aura_lvl', 'prayer_cleanse_aura', 'chilling_armor_proc'].includes(m.stat)), specialBadge: () => '⚡圣物机制' },
    { id: 'lp_soc', label: '★LP/多孔', special: it => (it.legendaryPotential || 0) > 0 || (it.sockets || 0) >= 3, specialBadge: it => (it.legendaryPotential || 0) > 0 ? `★${it.legendaryPotential}LP潜能` : `◈${it.sockets}孔底材` }
  ];
  const activeAffixIds = ux.affixHighlights;
  const evalAffixHighlight = (it) => {
    if (!activeAffixIds.length) return { matched: false, badges: [] };
    if (!it.identified && !(activeAffixIds.length === 1 && activeAffixIds[0] === 'lp_soc')) {
      return { matched: false, badges: [] };
    }
    const matchedBadges = [];
    for (const aid of activeAffixIds) {
      const def = AFFIX_HIGHLIGHT_DEFS.find(d => d.id === aid);
      if (!def) continue;
      if (def.special) {
        if (!def.special(it)) return { matched: false, badges: [] };
        matchedBadges.push(def.specialBadge(it));
      } else {
        const hitMods = (it.modifiers || []).filter(m => def.stats.includes(m.stat));
        if (!hitMods.length) return { matched: false, badges: [] };
        matchedBadges.push(def.badge(hitMods[0]));
      }
    }
    return { matched: true, badges: matchedBadges };
  };

  const affixEvalMap = new Map();
  let affixHitCount = 0;
  for (const it of list) {
    const res = evalAffixHighlight(it);
    affixEvalMap.set(it.uid, res);
    if (res.matched) affixHitCount++;
  }

  const affixBarEl = document.getElementById('vaultAffixHighlightBar');
  if (affixBarEl) {
    const chipsHtml = AFFIX_HIGHLIGHT_DEFS.map(d => {
      const on = activeAffixIds.includes(d.id);
      return `<button type="button" data-affix-hl="${d.id}" class="px-1.5 py-0.5 rounded border transition ${on ? 'bg-[#30230f] border-[#f0c35e] text-[#fce39c] font-bold shadow-[0_0_8px_rgba(240,195,94,0.28)]' : 'bg-[#171310] border-[#2e261e] text-[#a99b86] hover:border-[#574736] hover:text-[#e2d2b7]'}">${d.label}</button>`;
    }).join('');
    affixBarEl.innerHTML = `
      <div class="flex flex-wrap items-center gap-1">
        <button type="button" data-affix-hl="clear" class="px-1.5 py-0.5 rounded border transition ${activeAffixIds.length === 0 ? 'bg-[#251e16] border-[#a8864c] text-[#ebd6af] font-semibold' : 'bg-[#15120f] border-[#2c241c] text-stone-400 hover:text-stone-200'}" title="清空所有词缀高亮条件">✦ 不限</button>
        ${chipsHtml}
      </div>
      <div class="flex items-center gap-1.5 shrink-0 ml-auto">
        ${activeAffixIds.length > 0 ? `<span class="px-1.5 py-0.5 rounded bg-[#261c0e] border border-[#7d5e29] text-[#f5d487] font-bold">命中 ${affixHitCount}/${list.length}</span>` : `<span class="text-[10px] text-[#7c7060]">点选可叠加高亮词缀</span>`}
        <button type="button" id="btnToggleAffixHlMode" class="px-1.5 py-0.5 rounded border ${ux.affixFilterMode === 'strict' ? 'bg-[#291713] border-[#b86b43] text-[#f3bea0] font-bold' : 'bg-[#171411] border-[#362d23] text-[#b8a993]'}" title="在「✨高亮浮现（保留全页，命中金框发光、未命中暗化）」与「🎯仅显命中（只保留同时满足所选词缀的装备）」之间切换">
          ${ux.affixFilterMode === 'strict' ? '🎯 仅显命中' : '✨ 高亮浮现'}
        </button>
      </div>
    `;
    affixBarEl.querySelectorAll<HTMLElement>('[data-affix-hl]').forEach(btn => {
      btn.onclick = () => {
        const aid = btn.getAttribute('data-affix-hl');
        if (aid === 'clear') {
          ux.affixHighlights = [];
        } else {
          const idx = ux.affixHighlights.indexOf(aid);
          if (idx >= 0) ux.affixHighlights.splice(idx, 1);
          else ux.affixHighlights.push(aid);
        }
        renderInventoryView();
      };
    });
    const modeToggleBtn = document.getElementById('btnToggleAffixHlMode');
    if (modeToggleBtn) {
      modeToggleBtn.onclick = () => {
        ux.affixFilterMode = ux.affixFilterMode === 'strict' ? 'highlight' : 'strict';
        renderInventoryView();
      };
    }
  }

  const displayList = (activeAffixIds.length > 0 && ux.affixFilterMode === 'strict')
    ? list.filter(it => affixEvalMap.get(it.uid)?.matched)
    : list;
  ux._lastFilteredVaultUids = displayList.map(x => x.uid);

  const summarizeTopAffixes = (it, limit = 3) => {
    if (!it.identified) return ['待迪卡·凯恩辨识'];
    const chips = [];
    if (it.weaponDamage) chips.push(`伤${it.weaponDamage[0]}-${it.weaponDamage[1]}`);
    else if (it.defense) chips.push(`防${it.defense}`);
    const shortMap = {
      all_skills: v => `+${v}全技`,
      sorceress_skills: v => `+${v}法技`,
      faster_cast_rate: v => `+${v}%FCR`,
      increased_attack_speed: v => `+${v}%IAS`,
      faster_run_walk: v => `+${v}%高跑`,
      enhanced_damage_pct: v => `+${v}%ED`,
      flat_grief_damage: v => `+${v}悔恨伤`,
      all_resistances: v => `+${v}%全抗`,
      enemy_light_res_pierce: v => `-${v}%敌抗`,
      crushing_blow_pct: v => `+${v}%压碎`,
      crit_deadly_pct: v => `+${v}%暴击`,
      damage_reduced_pct: v => `${v}%物免`,
      summon_pack_power_pct: v => `+${v}%统御`,
      arcane_overclock_pct: v => `+${v}%超频`,
      blood_fury_mult_pct: v => `+${v}%沸血`,
      martial_sentry_sync_pct: v => `+${v}%共鸣`,
      keystone_synergy_pct: v => `+${v}%基石`,
      conviction_aura_lvl: v => `Lv.${v}信念`,
      fanaticism_aura_lvl: v => `Lv.${v}狂热`,
      meditation_aura_lvl: v => `Lv.${v}冥思`,
      teleport_oskill: v => `+${v}传送`,
      cannot_be_frozen: () => `防冰冻`,
      indestructible: () => `永不磨损`,
      magic_find: v => `+${v}%MF`,
      life_leech_pct: v => `${v}%吸血`,
      max_life: v => `+${v}生命`
    };
    for (const m of (it.modifiers || [])) {
      if (chips.length >= limit) break;
      const fn = shortMap[m.stat];
      if (fn) chips.push(fn(m.value));
    }
    if (chips.length === 0 && it.sockets > 0) chips.push(`${it.sockets}孔底材`);
    return chips.slice(0, limit);
  };

  const auraBorderForQuality = (it, sel) => {
    const hl = affixEvalMap.get(it.uid);
    const hlCls = activeAffixIds.length > 0
      ? (hl?.matched ? ' ring-1 ring-[#f3c969] !border-[#eab949] shadow-[0_0_14px_rgba(234,179,8,0.34)]' : ' opacity-35 hover:opacity-80')
      : '';
    if (sel) return 'border-amber-300 bg-[#241b10] shadow-[0_0_14px_rgba(245,158,11,0.30)]' + hlCls;
    if (it.isLegendaryFused) return 'border-purple-500/75 bg-[#17111d] hover:border-purple-400' + hlCls;
    if (it.activeRunewordId) return 'border-amber-600/75 bg-[#18140e] hover:border-amber-400' + hlCls;
    if (it.quality === 'unique') return 'border-[#6e5326] bg-[#16130e] hover:border-amber-500' + hlCls;
    if (it.quality === 'set') return 'border-emerald-700/75 bg-[#0f1712] hover:border-emerald-400' + hlCls;
    if (it.quality === 'crafted') return 'border-orange-600/70 bg-[#18120d] hover:border-orange-400' + hlCls;
    return 'border-stone-800 bg-stone-900/90 hover:border-stone-600' + hlCls;
  };

  const grid = document.getElementById('inventoryItemsGrid');
  grid.className = viewMode === 'gallery'
    ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 max-h-[430px] overflow-y-auto pr-1'
    : 'grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[430px] overflow-y-auto pr-1';

  const renderDupBadgeHtml = (it: any, compact = false) => {
    const dm = dupRelicMap.get(it.uid);
    if (!dm) return '';
    if (dm.isBest) {
      return compact
        ? `<span class="px-1 rounded bg-emerald-950/90 border border-emerald-500/70 text-[8px] text-emerald-200 font-bold" title="同款 ${dm.total} 件中词缀/LP综合评分第 1 名">★最佳1/${dm.total}</span>`
        : `<span class="px-1 rounded bg-emerald-950/90 border border-emerald-500/70 text-[10px] text-emerald-200 font-bold" title="同款 ${dm.total} 件中词缀/LP综合评分第 1 名（一键去重时自动加锁保留）">★同款最佳(1/${dm.total})</span>`;
    }
    return compact
      ? `<span class="px-1 rounded bg-amber-950/85 border border-amber-700/70 text-[8px] text-amber-300" title="同款第 ${dm.rank}/${dm.total} 名次级重复件">次级${dm.rank}/${dm.total}</span>`
      : `<span class="px-1 rounded bg-amber-950/85 border border-amber-700/70 text-[10px] text-amber-300" title="同款第 ${dm.rank}/${dm.total} 名次级重复件${dm.canAutoSalvage ? '（可一键去重拆解）' : '（已上锁或已镶嵌保护）'}">同款次级(${dm.rank}/${dm.total})</span>`;
  };

  const renderSingleInvCard = (it: any) => {
    const base = BASES[it.baseId] || { name: it.baseId, slot: '' };
    const sel = it.uid === Game.selectedItemUid;
    const iconUri = (typeof StageBridge !== 'undefined') ? StageBridge.getRelicIconUri(it, base.slot || '') : '';
    const isPixelIcon = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
    const hl = affixEvalMap.get(it.uid);
    if (viewMode === 'gallery') {
      const title = it.identified ? it.displayName : `未鉴定 ${base.name}`;
      const chips = (hl?.matched && hl.badges.length) ? hl.badges.slice(0, 2) : summarizeTopAffixes(it, 2);
      const usedS = getUsedSocketCount(it);
      const socDots = it.sockets > 0 ? Array.from({ length: Math.min(6, it.sockets) }).map((_, i) => i < usedS ? '●' : '○').join('') : '';
      return `
        <div data-select-uid="${it.uid}" class="item-select-btn cursor-pointer relative p-2 rounded-lg border transition flex flex-col items-center text-center justify-between gap-1 ${auraBorderForQuality(it, sel)}">
          <div class="w-full flex items-center justify-between text-[9px] mono-num gap-0.5">
            <span class="${it._isNewLoot ? 'px-1 rounded bg-yellow-500/20 border border-yellow-400 text-yellow-200 font-bold' : 'text-stone-500'}">${it._isNewLoot ? '✨新' : `L${it.ilvl}`}</span>
            ${renderDupBadgeHtml(it, true)}
            <button type="button" data-quick-lock="${it.uid}" class="px-1 rounded hover:bg-black/60 ${it.locked ? 'text-[#f3dc99]' : 'text-stone-600 hover:text-stone-300'}" title="${it.locked ? '已上锁保护（点击解锁）' : '点击快速锁定保护'}">${it.locked ? '🔒' : '🔓'}</button>
          </div>
          <div class="relative w-12 h-12 rounded-lg bg-black/80 border border-stone-700/70 flex items-center justify-center">
            ${iconUri ? `<img src="${iconUri}" alt="" class="w-10 h-10 object-contain" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" />` : ''}
            ${it.legendaryPotential ? `<span class="absolute -bottom-1 -right-1 px-1 rounded bg-purple-950 border border-purple-400 text-[9px] mono-num q-fused font-bold">${it.legendaryPotential}LP</span>` : ''}
            ${it.ethereal ? `<span class="absolute -top-1 -left-1 px-1 rounded bg-sky-950/90 border border-sky-500/60 text-[8px] mono-num text-sky-200">无形</span>` : ''}
            ${(() => {
              const reqCls = getItemAllowedClasses(it);
              if (!reqCls) return '';
              const curPri = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot()) ? ChronicleRuntime.getActiveSlot().primaryMastery : 'storm_sorcery';
              const okC = reqCls.includes(curPri);
              return `<span class="absolute -bottom-1 -left-1 px-1 rounded border text-[8px] mono-num font-bold ${okC ? 'bg-amber-950/95 border-amber-500/60 text-amber-200' : 'bg-red-950/95 border-red-500/70 text-red-200'}" title="仅限 ${formatAllowedClassesLabel(reqCls, false)}">限${formatAllowedClassesLabel(reqCls, true).split(' / ')[0]}</span>`;
            })()}
          </div>
          <div class="w-full min-w-0">
            <div class="text-[11px] font-bold truncate ${qualityCssClass(it)}" title="${title}">${title}</div>
            <div class="text-[10px] mono-num ${hl?.matched ? 'text-[#fde08d] font-bold' : 'text-[#b8ab96]'} truncate">${chips.join(' · ')}</div>
            ${socDots ? `<div class="text-[9px] mono-num text-amber-300/90 tracking-tighter">${socDots}</div>` : ''}
          </div>
        </div>
      `;
    }
    const title = it.identified ? it.displayName : `未鉴定的 ${base.name}`;
    const baseChips = summarizeTopAffixes(it, 3);
    return `
      <div data-select-uid="${it.uid}" class="item-select-btn cursor-pointer text-left p-2 rounded-lg border transition flex items-start gap-2.5 ${auraBorderForQuality(it, sel)}">
        ${iconUri ? `<div class="w-9 h-9 rounded bg-black/75 border border-stone-700/80 flex items-center justify-center shrink-0 mt-0.5"><img src="${iconUri}" alt="" class="w-8 h-8 object-contain" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" /></div>` : ''}
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-semibold truncate ${qualityCssClass(it)}">${it._isNewLoot ? '<span class="px-1 mr-1 rounded bg-yellow-500/20 border border-yellow-400 text-[9px] text-yellow-200 font-bold">✨新</span>' : ''}${title}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${!it.identified ? '<span class="text-[10px] px-1 rounded bg-red-950 text-red-300 border border-red-700/50">未鉴定</span>' : ''}
              <button type="button" data-quick-lock="${it.uid}" class="px-1 py-0.2 rounded text-[11px] hover:bg-black/60 ${it.locked ? 'text-[#f3dc99]' : 'text-stone-600 hover:text-stone-300'}" title="${it.locked ? '已开启圣物锁（点击解锁）' : '点击一键上锁保护'}">${it.locked ? '🔒' : '🔓'}</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1 text-[10px] mono-num text-[#c7b89e] mt-0.5">
            ${(hl?.matched ? hl.badges.map((b: string) => `<span class="px-1.5 py-0.1 rounded bg-[#36270e] border border-[#f2c45a] text-[#ffe59e] font-bold">${b}</span>`) : []).concat(baseChips.map((c: string) => `<span class="px-1.5 py-0.1 rounded bg-black/55 border border-stone-800">${c}</span>`)).slice(0, 4).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] mono-num text-stone-400 mt-1">
            <span>${base.name.split(' ')[0]} · ilvl ${it.ilvl}</span>
            ${renderDupBadgeHtml(it, false)}
            ${(() => {
              const reqCls = getItemAllowedClasses(it);
              if (!reqCls) return '';
              const curPri = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot()) ? ChronicleRuntime.getActiveSlot().primaryMastery : 'storm_sorcery';
              const okC = reqCls.includes(curPri);
              return `<span class="${okC ? 'text-amber-300' : 'text-red-400 font-semibold'}">[仅限:${formatAllowedClassesLabel(reqCls, true)}]</span>`;
            })()}
            ${it._inLockbox && Game.inventoryTab === 'bag' ? '<span class="text-yellow-300 font-semibold">[★保险匣]</span>' : ''}
            ${it.ethereal ? (it.ethBroken ? '<span class="text-red-400 font-bold">[无形破损]</span>' : `<span class="q-eth">[无形${isItemIndestructible(it) ? '·不灭' : ` ${it.ethDur ?? 36}/${it.ethMaxDur ?? 36}`}]</span>`) : ''}
            ${it.sockets > 0 ? `<span class="text-stone-300">[${getUsedSocketCount(it)}/${it.sockets}孔]</span>` : ''}
            ${it.legendaryPotential ? `<span class="q-fused font-bold">★${it.legendaryPotential}LP</span>` : ''}
            ${it.forgingPotential !== undefined && !it.corrupted ? `<span class="text-amber-300">FP ${it.forgingPotential}</span>` : ''}
            ${it.corrupted ? '<span class="q-corrupt font-bold">[已腐化]</span>' : ''}
          </div>
        </div>
      </div>
    `;
  };

  if (displayList.length === 0) {
    if (rawList.length === 0 && Game.inventoryTab === 'bag' && Game.stash.length > 0) {
      const stashRwCnt = Game.stash.filter(x => x.activeRunewordId).length;
      const lastDep = Number((Game as any)._lastDepositedToStashCount) || 0;
      const rwHint = stashRwCnt > 0 ? `（含 <span class="text-amber-300 font-bold">${stashRwCnt} 件符文之语</span>）` : '';
      const depHint = lastDep > 0 ? `刚转入的 ${lastDep} 件装备及历史藏品均安全保存在「赫拉迪姆永久箱」中。` : '此前撤离或一键转入的战利品均安全保存在「赫拉迪姆永久箱」中。';
      grid.innerHTML = `<div class="col-span-full py-7 px-4 text-center text-xs text-stone-400 space-y-2.5 rounded-lg bg-[#120f0c] border border-[#33291e]">
        <div>随身战利品行囊当前为空（新战斗掉落将进入此处）。</div>
        <div class="text-[#cbb894]">${depHint}当前永久箱共存有 <strong class="text-emerald-300">${Game.stash.length} 件</strong> 装备${rwHint}。</div>
        <div><button type="button" id="btnEmptyBagJumpToStash" class="ruin-btn-ember px-3 py-1 text-xs font-semibold">→ 切至「赫拉迪姆永久箱」查看 (${Game.stash.length})</button></div>
      </div>`;
      setTimeout(() => {
        document.getElementById('btnEmptyBagJumpToStash')?.addEventListener('click', () => {
          document.getElementById('btnShowStashTab')?.click();
        });
      }, 0);
    } else {
      grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-stone-500">${rawList.length === 0 ? '当前容器为空（战斗掉落将自动进入随身战利品包）' : '当前宝库分卷/词缀筛选下暂无命中藏品（可点「✦ 不限」或切换至「✨ 高亮浮现」模式）'}</div>`;
    }
  } else if (Game.invGroupHeaders !== false) {
    const bucketOrder = ['weapon_main', 'offhand', 'armor_core', 'jewelry', 'other'];
    const buckets = new Map<string, { title: string; items: any[] }>();
    for (const it of displayList) {
      const cat = getItemSlotCategoryMeta(it);
      const b = buckets.get(cat.groupKey) || { title: cat.title, items: [] };
      b.items.push(it);
      buckets.set(cat.groupKey, b);
    }
    const sectionsHtml: string[] = [];
    for (const gk of bucketOrder) {
      const b = buckets.get(gk);
      if (!b || b.items.length === 0) continue;
      sectionsHtml.push(`<div class="inv-category-group-header col-span-full px-2.5 py-1 rounded bg-[#16120e] border border-[#3a2e21] flex items-center justify-between text-[11px] mono-num"><span class="gothic-title font-bold text-[#e6cf9e]">${b.title}</span><span class="text-[#a89880]">${b.items.length} 件</span></div>`);
      for (const it of b.items) sectionsHtml.push(renderSingleInvCard(it));
    }
    grid.innerHTML = sectionsHtml.join('');
  } else {
    grid.innerHTML = displayList.map(it => renderSingleInvCard(it)).join('');
  }

  renderItemInspector();
  renderCurrencyDrawer();
  if (typeof refreshAutoEquipButtonsUI === 'function') refreshAutoEquipButtonsUI();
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
  const box = document.getElementById('itemInspectorBox');
  const backdrop = document.getElementById('mobInvSheetBackdrop');
  const found = Game.selectedItemUid ? findItemAnywhere(Game.selectedItemUid) : null;
  if (!found) {
    if (box) box.removeAttribute('data-mob-sheet-open');
    if (backdrop) backdrop.classList.add('hidden');
    box.innerHTML = `<div class="my-auto text-xs text-stone-500">点击任意已穿戴或仓库内的装备，查看圣殿对称词缀检视卡片</div>`;
    return;
  }
  const { item, loc } = found;
  if (item._isNewLoot) delete item._isNewLoot;
  const base = BASES[item.baseId];
  const title = item.identified ? item.displayName : `未鉴定的 ${base.name}`;
  const browseList = (typeof RuinsUxRuntime !== 'undefined' && Array.isArray(RuinsUxRuntime._lastFilteredVaultUids)) ? RuinsUxRuntime._lastFilteredVaultUids : [];
  const browseIdx = browseList.indexOf(item.uid);

  let statsHtml = '';
  if (!item.identified) {
    statsHtml = `<div class="py-6 text-red-400 text-xs font-semibold">未鉴定 · 使用辨识卷轴揭晓随机变量与潜能</div>`;
  } else {
    const modLines = item.modifiers.map(m => {
      const cls = m.source === 'legendary_fused'
        ? 'q-fused font-semibold'
        : m.source === 'worldstone_corrupt'
          ? 'q-corrupt font-semibold'
          : 'q-magic';
      const prefix = m.source === 'legendary_fused' ? '◆ ' : m.source === 'worldstone_corrupt' ? '❖ ' : '';
      const rwRng = resolveRunewordModifierRange(item, m);
      const rngBadge = rwRng
        ? ` <span class="text-[10px] ${m.value >= rwRng[1] ? 'text-amber-300 font-bold' : 'text-stone-400'}">[${rwRng[0]}~${rwRng[1]}${m.value >= rwRng[1] ? ' ★满' : ''}]</span>`
        : '';
      return `<div class="${cls}">${prefix}${formatStatLine(m.stat, m.value, item)}${rngBadge}</div>`;
    }).join('');

    const filledTokens = [
      ...(item.socketedRunes || []).map(rid => {
        const r = RUNE_MAP[rid];
        return r ? { label: r.name.split(' ')[0] + ' ' + r.name.split(' ')[1], cls: 'border-amber-500 bg-amber-950/80 q-rune' } : null;
      }).filter(Boolean),
      ...(item.socketedJewels || []).map(jid => {
        const jw = JEWEL_MAP[jid];
        return jw ? { label: jw.short, cls: 'border-fuchsia-400 bg-purple-950/85 text-fuchsia-200 font-semibold' } : null;
      }).filter(Boolean)
    ];
    const runeCircles = item.sockets > 0
      ? `<div class="flex flex-wrap items-center justify-center gap-1.5 my-2">
          ${Array.from({ length: item.sockets }).map((_, idx) => {
            const tok = filledTokens[idx];
            return `<span class="px-2 py-0.5 rounded-full text-[10px] mono-num border ${tok ? tok.cls : 'border-stone-600 bg-stone-900 text-stone-500'}">${tok ? tok.label : '空孔'}</span>`;
          }).join('')}
        </div>`
      : '';

    statsHtml = `
      <div class="space-y-0.5 text-xs mono-num my-2">
        ${item.defense ? `<div class="text-stone-200">防御力: <span class="text-white font-bold">${item.defense}</span></div>` : ''}
        ${item.weaponDamage ? `<div class="text-stone-200">武器伤害: <span class="text-white font-bold">${item.weaponDamage[0]} - ${item.weaponDamage[1]}</span></div>` : ''}
        <div class="text-[11px] text-stone-400">物品等级 ilvl ${item.ilvl} · 词缀等级 alvl ${item.alvl}</div>
        ${(() => {
          const chk = checkCanEquipToTarget(item, base.slot);
          const r = chk.req;
          const classLine = chk.reqClassLabel
            ? `<div class="text-[11px] font-bold ${chk.okClass ? 'text-amber-300' : 'text-red-400'}">${chk.okClass ? `✦ (仅限 ${chk.reqClassLabel})` : `⚠ (仅限 ${chk.reqClassLabel} · 当前为 ${chk.activePriName || chk.actorLabel})`}</div>`
            : '';
          const parts = [`需等级 Lv.${r.reqLvl}${chk.curLvl < r.reqLvl ? ` (当前${chk.curLvl})` : ''}`];
          if (r.reqStr > 0) parts.push(`需力量 ${r.reqStr}${chk.curStr < r.reqStr ? ` (当前${chk.curStr})` : ''}`);
          if (r.reqDex > 0) parts.push(`需敏捷 ${r.reqDex}${chk.curDex < r.reqDex ? ` (当前${chk.curDex})` : ''}`);
          const statOk = chk.curLvl >= r.reqLvl && chk.curStr >= r.reqStr && chk.curDex >= r.reqDex;
          return `${classLine}<div class="text-[11px] font-semibold ${statOk ? 'text-stone-300' : 'text-red-400'}">${statOk ? '' : '⚠ 属性/等级未达标 · '}${parts.join(' · ')}</div>`;
        })()}
        ${item.ethereal ? `<div class="${item.ethBroken ? 'text-red-400 font-bold' : 'q-eth'} text-[11px]">无形的 (防/伤×1.5 · ${isItemIndestructible(item) ? '★永不磨损' : item.ethBroken ? `⚠耐久 0/${item.ethMaxDur || 36} 已破损失效，镶 33#Zod 可重铸不灭` : `耐久 ${item.ethDur ?? 36}/${item.ethMaxDur || 36} · 随从穿戴零损耗`})</div>` : ''}
        ${item.legendaryPotential ? `<div class="q-fused text-[11px] font-bold">★ 传奇潜能: ${item.legendaryPotential} LP ${item.isLegendaryFused ? '(已完成吞噬融合)' : '(可在工坊吞噬同部位亮金)'}</div>` : ''}
        ${item.activeRunewordId && typeof item.rwRollQualityPct === 'number' ? `<div class="text-amber-200 text-[11px]">符文之语随机变量品级: <span class="font-bold ${item.isPerfectRoll ? 'text-yellow-300' : 'text-amber-300'}">${item.rwRollQualityPct}%${item.isPerfectRoll ? ' ★神品满变' : ''}</span></div>` : ''}
        ${item.forgingPotential !== undefined ? `<div class="text-amber-300 text-[11px]">赫拉迪姆锻造潜能: ${item.forgingPotential} FP</div>` : ''}
      </div>
      ${runeCircles}
      <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-2">${modLines || '<div class="text-stone-500">无魔法词缀（优质符文之语底材）</div>'}</div>
      ${item.quality === 'set' ? renderSetInspectorBlock(item) : ''}
      ${item.corrupted ? `<div class="mt-2 text-xs font-bold q-corrupt tracking-wider">[ 已腐化 · ${item.corruptionTag || '世界之石印记'} ]</div>` : ''}
    `;
  }

  const actions = [];
  actions.push(`<button type="button" data-act="toggle_item_lock" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold border ${item.locked ? 'bg-[#2b2212] border-[#cbb474] text-[#f3dc99]' : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'}" title="开启后免疫单件分解、批量分解、瓦尔腐化砖化、LP祭品吞噬与铁魔献祭">${item.locked ? '🔒 已锁保护 (点击解锁)' : '🔓 锁定保护'}</button>`);
  if (!item.identified) {
    const free = getGrailBonuses().freeId;
    actions.push(`<button type="button" data-act="identify" class="insp-act-btn px-3 py-1.5 rounded text-xs font-bold bg-indigo-900 hover:bg-indigo-800 text-indigo-100">${free ? '辨识鉴定 (圣杯特权免费)' : '消耗辨识卷轴鉴定'}</button>`);
  } else {
    if (loc !== 'equipped') {
      if (base.slot === 'ring') {
        actions.push(`<button type="button" data-act="equip" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-800 hover:bg-amber-700 text-amber-100">戴左戒①</button>`);
        actions.push(`<button type="button" data-act="equip_ring_2" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-900/90 hover:bg-amber-800 border border-amber-500/60 text-amber-100">戴右戒②</button>`);
      } else {
        actions.push(`<button type="button" data-act="equip" class="insp-act-btn px-3 py-1.5 rounded text-xs font-semibold bg-amber-800 hover:bg-amber-700 text-amber-100">${base.slot.startsWith('merc_') ? `给【${getActiveMercSpec().shortTab}】穿戴` : '主角穿戴'}</button>`);
      }
      if (CLAW_BASE_IDS.includes(item.baseId) && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.getActiveSlot()?.primaryMastery === 'shadow_assassin') {
        actions.push(`<button type="button" data-act="equip_offhand_claw" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-teal-900/90 hover:bg-teal-800 border border-teal-400/70 text-teal-100" title="夜帷刺客专属特权：将第二把刺客腕爪装备至副手槽组成双持双爪（享副爪55%白字合击 + 16%攻速 + 44%~60%十字双爪格挡！）">🗡 装备副手双爪</button>`);
      } else if (WARRIOR_DUAL_WIELD_BASE_IDS.includes(item.baseId) && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.getActiveSlot()?.primaryMastery === 'zealot_penitent') {
        actions.push(`<button type="button" data-act="equip_offhand_dual" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-orange-900/90 hover:bg-orange-800 border border-amber-400/75 text-amber-100" title="荆棘苦修者(亚瑞特狂战)专属特权：将单手剑/连枷/巨神之刃装备至副手槽组成双持（享副手55%白字合击 + 20%狂乱攻速 + 28%~42%双刃招架！）">⚔ 装备副手双持</button>`);
      } else if (HAND_XBOW_BASE_IDS.includes(item.baseId) && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.getActiveSlot()?.primaryMastery === 'valkyrie_ranger') {
        actions.push(`<button type="button" data-act="equip_offhand_dual" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-900/90 hover:bg-amber-800 border border-yellow-400/75 text-yellow-100" title="朔风游侠(净罪枪手)专属特权：将第二把单手机括手弩装备至副手槽组成双持连弩（享副弩55%白字合击 + 22%连发攻速 + 18%穿刺 + 叠加WPS爆裂火雷弹！）">🏹 装备副手双弩</button>`);
      }
      if (base.slot === 'weapon' || base.slot === 'shield') {
        actions.push(`<button type="button" data-act="equip_alt_swap" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-950/90 hover:bg-amber-900 border border-amber-500/60 text-amber-200" title="放入后台副手套装栏（若放入战争召唤CTA+精神盾，无需切枪即可常驻生效战斗体制BO！）">挂入副手II栏(CTA)</button>`);
      }
      if (base.slot === 'weapon' && isItemCompatibleWithActiveMercWeapon(item)) {
        actions.push(`<button type="button" data-act="equip_merc_wep" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-500/60 text-emerald-100">授予【${getActiveMercSpec().shortTab}】为主武</button>`);
      } else if ((base.slot === 'helm' || base.slot === 'armor') && !getItemAllowedClasses(item)) {
        actions.push(`<button type="button" data-act="equip_merc_gear" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-500/60 text-emerald-100">授予【${getActiveMercSpec().shortTab}】穿戴</button>`);
      }
      actions.push(`<button type="button" data-act="send_ws" class="insp-act-btn px-3 py-1.5 rounded text-xs bg-purple-950 hover:bg-purple-900 border border-purple-600/60 text-purple-200">送入工坊改造</button>`);
      if (loc === 'stash') {
        actions.push(`<button type="button" data-act="to_bag" class="insp-act-btn px-2.5 py-1.5 rounded text-xs bg-teal-950 hover:bg-teal-900 border border-teal-600/60 text-teal-200" title="在营地或安全路点将该装备从公共大箱子取出至当前角色随身行囊">取出至随身行囊</button>`);
      }
      if (loc === 'bag') {
        const inLb = item._inLockbox;
        actions.push(`<button type="button" data-act="toggle_lockbox" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold ${inLb ? 'bg-yellow-800 text-yellow-100 border border-yellow-400' : 'bg-stone-800 hover:bg-stone-700 text-yellow-200 border border-yellow-700/50'}">${inLb ? '★ 已在4格保险匣 (点击取消固定)' : '☆ 锁入4格赫拉迪姆保险匣'}</button>`);
        actions.push(`<button type="button" data-act="to_stash" class="insp-act-btn px-2.5 py-1.5 rounded text-xs bg-emerald-950 hover:bg-emerald-900 text-emerald-200">路点存公共箱</button>`);
      }
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.canSacrificeForIronGolem()) {
        actions.push(`<button type="button" data-act="forge_iron_golem" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-bold bg-amber-950 hover:bg-amber-900 border border-amber-500/70 text-amber-200 ${item.locked ? 'opacity-40' : ''}">献祭吞噬铸造【钢铁石魔】</button>`);
      }
      if (item.uniqueId === 'uniq_soj') {
        actions.push(`<button type="button" data-act="sell_soj_dclone" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-bold bg-purple-900 hover:bg-purple-800 border border-amber-400 text-amber-100 ${item.locked ? 'opacity-40' : ''}">★ 献祭乔丹之石召唤【地表裂隙魔君】</button>`);
      }
      actions.push(`<button type="button" data-act="salvage" class="insp-act-btn px-2.5 py-1.5 rounded text-xs bg-red-950/80 hover:bg-red-900 text-red-200 ${item.locked ? 'opacity-40' : ''}">分解</button>`);
    } else {
      const canStashHere = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
      actions.push(`<button type="button" data-act="unequip_item" class="insp-act-btn px-3 py-1.5 rounded text-xs font-semibold bg-stone-800 hover:bg-stone-700 border border-amber-600/50 text-amber-100">${canStashHere ? '卸下至公共大箱子' : '卸下至随身行囊'}</button>`);
      if (!found.slot.startsWith('merc_') && getMercTargetSlotForHeroGear(item)) {
        actions.push(`<button type="button" data-act="transfer_to_merc" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-500/60 text-emerald-100">转授【${getActiveMercSpec().shortTab}】穿戴</button>`);
      } else if (found.slot.startsWith('merc_') && (base.slot === 'weapon' || base.slot === 'helm' || base.slot === 'armor')) {
        actions.push(`<button type="button" data-act="transfer_to_hero" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-900/90 hover:bg-amber-800 border border-amber-500/60 text-amber-100">转交主角穿戴</button>`);
      }
      actions.push(`<button type="button" data-act="send_ws" class="insp-act-btn px-3 py-1.5 rounded text-xs bg-purple-950 hover:bg-purple-900 border border-purple-600/60 text-purple-200">在工坊强化/腐化</button>`);
    }
  }

  const inspIconUri = (typeof StageBridge !== 'undefined') ? StageBridge.getRelicIconUri(item, base?.slot || '') : '';
  const inspIsPixel = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
  const browseNavHtml = browseIdx >= 0 && browseList.length > 1 ? `
    <div class="w-full flex items-center justify-between text-[11px] mono-num text-[#a89a85] pb-2 mb-2 border-b border-stone-800/80">
      <button type="button" data-browse-step="-1" class="ruin-btn px-2 py-0.5">◀ 上一件藏品</button>
      <span>宝库鉴赏 <strong class="text-amber-200">${browseIdx + 1}</strong> / ${browseList.length}</span>
      <button type="button" data-browse-step="1" class="ruin-btn px-2 py-0.5">下一件藏品 ▶</button>
    </div>
  ` : '';
  box.innerHTML = `
    <div class="flex md:hidden items-center justify-between pb-2 mb-2 border-b border-[#3a2f22] sticky top-0 bg-[#0d0c0a]/95 z-10">
      <span class="gothic-title text-xs font-bold text-amber-200">📜 圣物检视与快捷操作</span>
      <button type="button" data-close-mob-inspector="1" class="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs">✕ 收起</button>
    </div>
    ${browseNavHtml}
    <div class="flex flex-col items-center">
      ${inspIconUri ? `<div class="w-14 h-14 mb-1.5 rounded-lg bg-black/80 border ${item.quality === 'unique' || item.activeRunewordId ? 'border-amber-500/80 shadow-[0_0_14px_rgba(217,119,6,0.28)]' : item.quality === 'set' ? 'border-emerald-500/80' : item.quality === 'crafted' ? 'border-orange-500/80' : 'border-stone-700'} flex items-center justify-center"><img src="${inspIconUri}" alt="" class="w-12 h-12 object-contain" style="${inspIsPixel ? 'image-rendering:pixelated;' : ''}" /></div>` : ''}
      <div class="gothic-title text-base font-bold ${qualityCssClass(item)}">${title}</div>
      <div class="text-xs text-stone-400">${base.name} (${loc === 'equipped' ? '当前角色已穿戴' : loc === 'stash' ? '同域公共大箱子' : (item._inLockbox ? '★赫拉迪姆4格保底保险匣' : '随身风险脏包')})</div>
    </div>
    ${statsHtml}
    ${(typeof RuinsUxRuntime !== 'undefined') ? RuinsUxRuntime.renderEquipDiffAndInlineForgeHtml(item, loc, found.slot || null) : ''}
    <div class="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-[#2a231c] mt-2">${actions.join('')}</div>
  `;
}

export function renderCurrencyDrawer() {
  const jBox = document.getElementById('jewelDrawerStrip');
  if (jBox) {
    const ownedLegacyStatic = HORADRIC_JEWELS.filter(jw => ((Game.drawer.jewels && Game.drawer.jewels[jw.id]) || 0) > 0);
    const rawCustom = Array.isArray(Game.drawer.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];
    const tierOrder = (t: string) => (t === 'keystone' ? 3 : (t === 'unique' ? 2 : 1));
    const sortedCustom = [...rawCustom].sort((a, b) => {
      if (Boolean(b.isPerfect) !== Boolean(a.isPerfect)) return b.isPerfect ? 1 : -1;
      if (tierOrder(b.tier || 'rare') !== tierOrder(a.tier || 'rare')) return tierOrder(b.tier || 'rare') - tierOrder(a.tier || 'rare');
      return (b.rollQualityPct ?? 50) - (a.rollQualityPct ?? 50);
    });
    const jwlFlt = (Game as any).jewelVaultFilter || 'all';
    const filteredCustom = sortedCustom.filter(cj => {
      if (jwlFlt === 'keystone_facet') return cj.tier === 'keystone' || cj.tier === 'unique';
      if (jwlFlt === 'rare') return !cj.tier || cj.tier === 'rare';
      if (jwlFlt === 'perfect') return Boolean(cj.isPerfect);
      return true;
    });
    const ksFacetCnt = sortedCustom.filter(x => x.tier === 'keystone' || x.tier === 'unique').length;
    const rareCnt = sortedCustom.filter(x => !x.tier || x.tier === 'rare').length;
    const perfCnt = sortedCustom.filter(x => x.isPerfect).length;
    const imperfectUnlockedCnt = sortedCustom.filter(x => !x.locked && !x.isPerfect).length;

    const legacyHtml = ownedLegacyStatic.length > 0 ? `
      <div class="p-2 rounded-lg bg-[#141018] border border-purple-800/50 space-y-1">
        <div class="text-[10px] text-purple-300 font-semibold">🏛 传承典藏整珠库存（点击带孔装备可直接镶嵌）：</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          ${ownedLegacyStatic.map(jw => {
            const cnt = (Game.drawer.jewels && Game.drawer.jewels[jw.id]) || 0;
            const isKs = jw.tier === 'keystone';
            return `
              <div data-hover-jewel="static:${jw.id}" class="px-2 py-1.5 rounded border ${isKs ? 'border-fuchsia-500/70 bg-[#1a0f20]' : 'border-purple-800/50 bg-[#161218]'} hover:border-fuchsia-400/90 cursor-help transition flex items-center justify-between gap-1 text-[11px] mono-num">
                <span class="${jw.cls} font-bold truncate">${jw.short}</span>
                <span class="text-stone-200 font-semibold shrink-0">×${cnt}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const fltPills = [
      ['all', `全部 (${sortedCustom.length}/60)`],
      ['keystone_facet', `★基石/刻面 (${ksFacetCnt})`],
      ['rare', `亮金珠 (${rareCnt})`],
      ['perfect', `★满变 (${perfCnt})`]
    ].map(([fid, lbl]) => {
      const on = jwlFlt === fid;
      return `<button type="button" data-jewel-vault-filter="${fid}" class="px-2 py-0.5 rounded border text-[10px] transition ${on ? 'bg-[#2a2013] border-[#d4af37] text-amber-200 font-bold' : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'}">${lbl}</button>`;
    }).join('');

    const vaultHtml = `
      <div class="p-2.5 rounded-lg bg-[#15120e] border border-[#4a3b24] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1">${fltPills}</div>
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-salvage-imperfect-jewels="1" class="px-2 py-0.5 rounded border border-emerald-600/60 bg-emerald-950/80 hover:bg-emerald-900 text-[10px] text-emerald-200 font-semibold" title="一键拆解所有未加锁且非100%满变的过渡宝珠（自动保留全部★满变与🔒已锁宝珠，返还 8~18 粉尘/颗）">♻ 拆解未锁非满变 (${imperfectUnlockedCnt})</button>
            <button type="button" data-salvage-rare-jewels="1" class="ruin-btn px-2 py-0.5 text-[10px] text-amber-200" title="仅拆解未上锁的普通亮金宝珠 (+8粉尘/颗)">🧹 拆未锁黄珠</button>
          </div>
        </div>
        ${filteredCustom.length > 0 ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
            ${filteredCustom.map(cj => {
              const isKs = cj.tier === 'keystone';
              const isUniq = cj.tier === 'unique';
              const nameCls = isKs ? 'q-keystone' : (isUniq ? 'q-unique' : 'q-rare');
              const cardBorder = cj.isPerfect
                ? 'border-yellow-400/90 bg-[#1d170b]'
                : (isKs ? 'border-fuchsia-500/70 bg-[#180d1e]' : (isUniq ? 'border-amber-600/55 bg-[#16120c]' : 'border-stone-800 bg-black/60'));
              const jwIconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(cj, 'jewel') : '';
              return `
                <div data-hover-jewel="custom:${cj.uid}" class="px-2 py-1.5 rounded border ${cardBorder} hover:border-amber-400/75 transition flex items-center justify-between gap-1.5 text-[11px] mono-num">
                  ${jwIconUri ? `<img src="${jwIconUri}" alt="" class="w-6 h-6 object-contain shrink-0 rounded bg-black/50 p-0.5 border border-stone-800" />` : ''}
                  <div class="min-w-0 flex-1">
                    <div class="${nameCls} font-bold truncate">${cj.name}</div>
                    <div class="text-[10px] text-stone-300 truncate">${cj.desc}</div>
                  </div>
                  <div class="shrink-0 flex items-center gap-1">
                    <button type="button" data-lock-rare-jewel="${cj.uid}" class="px-1.5 py-0.5 rounded border ${cj.locked ? 'border-amber-500 bg-amber-950/70 text-amber-200' : 'border-stone-700 bg-stone-900 text-stone-400'} text-[10px]" title="锁定防拆解">${cj.locked ? '🔒' : '🔓'}</button>
                    <button type="button" data-salvage-single-jewel="${cj.uid}" class="px-1.5 py-0.5 rounded border border-red-800/60 bg-red-950/70 hover:bg-red-900 text-red-200 text-[10px] ${cj.locked ? 'opacity-35' : ''}" title="${cj.locked ? '请先解锁再拆解' : '拆解单颗宝珠回收奥术粉尘'}">拆</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-[11px] text-stone-500 py-1.5 text-center">${sortedCustom.length === 0 ? '宝珠收纳匣为空（宝珠将在【地狱难度后期 mLvl≥78】逐步开始掉落，亦可用粉尘/世界石雕琢；所有刻面与基石均具独立变量，满变自动加锁！）' : '当前筛选分类下暂无宝珠'}</div>`}
      </div>
    `;
    jBox.innerHTML = legacyHtml + vaultHtml;
  }
  const box = document.getElementById('currencyDrawerGrid');
  box.innerHTML = RUNES.map((r, idx) => {
    const cnt = Game.drawer.runes[r.id] || 0;
    const nextRune = RUNES[idx + 1];
    const need = r.order >= 21 ? 2 : 3;
    const canUpgrade = cnt >= need && nextRune && r.order < 33;
    const runeIconUri = (typeof StageBridge !== 'undefined') ? StageBridge.getRelicIconUri(r, 'rune') : '';
    return `
      <div data-hover-rune="${r.id}" class="p-2 rounded-lg bg-stone-900/90 border ${r.order >= 20 ? 'border-amber-700/60' : 'border-stone-800'} hover:border-amber-500/75 cursor-help transition flex flex-col justify-between text-xs mono-num">
        <div class="flex items-center gap-1.5 min-w-0">
          ${runeIconUri ? `<img src="${runeIconUri}" alt="" class="w-4 h-4 object-contain shrink-0" />` : ''}
          <span class="q-rune font-semibold truncate">${r.name}</span>
        </div>
        <div class="flex items-center justify-between mt-1.5">
          <span class="text-stone-300">×${cnt}</span>
          ${canUpgrade ? `<button type="button" data-up-rune="${r.id}" class="up-rune-btn text-[10px] px-1.5 py-0.5 rounded bg-amber-900/70 hover:bg-amber-800 text-amber-100">${need}合1升阶</button>` : `<span class="text-[10px] text-stone-600">${r.order < 33 ? `${need}合1` : '最高阶'}</span>`}
        </div>
      </div>
    `;
  }).join('');
}

// 渲染赫拉迪姆祭坛（8大工艺 + 内嵌异界星盘 + 内嵌圣杯图鉴/幻影码）
export function renderWorkshopView() {
  if (Game.activeTab !== 'workshop') return;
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
