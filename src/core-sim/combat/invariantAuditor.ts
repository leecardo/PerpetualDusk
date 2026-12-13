/**
 * Headless 7-Invariant Engine Watchdog, Per-Hit Formula Trace Recorder & Fast-Forward Stress Runner.
 * 100% Zero-DOM Pure TypeScript.
 */
import { BASES, RUNES, UNIQUES, SET_ITEMS, HORADRIC_JEWELS } from '../data';
import { Game } from '../state';
import { SoundFx, showToast, pushLog, renderAll, nowMonotonicMs, getUiHooks } from '../ports';
import { syncLiveVitalsToAggregatedCaps, getHeroAggregatedStats, getMercAggregatedStats } from '../formulas/statsAndPierce';
import { BuildSynergyCore, calcSecondaryCrossSkillProfile } from '../formulas/buildSynergyEngine';
import { getMasteryPluginV2 } from '../v2';
import { createItemFromUnique, createItemFromSet, createSocketedBase, getUsedSocketCount, isItemIndestructible } from '../items/itemFactory';
import { getAllOwnedItems, Stage6Runtime } from '../items/craftingAndCube';
import { Stage7Runtime } from './monsterEcology';
import { stepSingleTick } from './combatTickEngine';
import { ChronicleRuntime } from './chronicleKernel';

export const InvariantAuditorCore: any = {
  alerts: [] as any[],
  formulaTraces: [] as any[],
  lastChecks: [] as any[],
  anomalyCount: 0,
  traceFormulaEnabled: false,
  mirrorToCombatLog: false,
  lastAuditTick: 0,

  pushAlert(kind: string, msg: string) {
    const stamp = `Tick #${Game?.combat?.tick ?? 0}`;
    this.alerts.unshift({ kind, msg: String(msg || '未知异常'), stamp });
    if (this.alerts.length > 30) this.alerts.length = 30;
    getUiHooks().updateDevInspectorBadgeUI();
    getUiHooks().renderDevModalIfOpen();
  },

  runInvariantAudit(silent = true) {
    const checks = [];
    let fails = 0;
    const addCheck = (name, ok, detail) => {
      if (!ok) fails++;
      checks.push({ name, ok, detail });
    };

    try {
      // 1. 主角与随从合成属性非 NaN / Infinity 检定
      const hSt = getHeroAggregatedStats();
      const mSt = getMercAggregatedStats();
      const badHeroKeys = Object.entries(hSt).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k);
      const badMercKeys = Object.entries(mSt).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k);
      addCheck(
        '合成属性非 NaN/Infinity',
        badHeroKeys.length === 0 && badMercKeys.length === 0,
        badHeroKeys.length + badMercKeys.length === 0
          ? `主角 ${Object.keys(hSt).length} 项 / 随从 ${Object.keys(mSt).length} 项数值全部有限合法`
          : `异常字段: Hero[${badHeroKeys.join(',')}] Merc[${badMercKeys.join(',')}]`
      );

      // 2. 战斗血蓝与腰带药水边界检定
      const c = Game.combat;
      const vitalsOk = Number.isFinite(c.hero.hp) && c.hero.hp >= 0 && c.hero.hp <= c.hero.maxHp * 1.05 &&
        Number.isFinite(c.hero.mana) && c.hero.mana >= 0 && c.hero.mana <= c.hero.maxMana * 1.05 &&
        ['rejuv', 'heal', 'mana'].every(k => Number.isInteger(c.belt[k]) && c.belt[k] >= 0 && c.belt[k] <= 4);
      addCheck(
        '血蓝与腰带药水上下界',
        vitalsOk,
        `HP ${Math.round(c.hero.hp)}/${c.hero.maxHp} · MP ${Math.round(c.hero.mana)}/${c.hero.maxMana} · 腰带[${c.belt.rejuv}/${c.belt.heal}/${c.belt.mana}]`
      );

      // 3. 活跃装备底材合法性、孔数与唯一 UID 检定
      const eqItems = Object.values(Game.equipped).filter(Boolean);
      const allLive = [...eqItems, ...Game.bag, ...Game.stash];
      const uidSet = new Set();
      let dupUid = 0, badBase = 0, badSoc = 0;
      for (const it of allLive) {
        if (uidSet.has(it.uid)) dupUid++;
        uidSet.add(it.uid);
        if (!BASES[it.baseId]) badBase++;
        if (getUsedSocketCount(it) > (it.sockets || 0)) badSoc++;
      }
      addCheck(
        '活跃军械 UID/底材/插槽一致性',
        dupUid === 0 && badBase === 0 && badSoc === 0,
        `穿戴 ${eqItems.length} + 行囊 ${Game.bag.length} + 大箱 ${Game.stash.length} = ${allLive.length} 件 (重复UID:${dupUid} 坏底材:${badBase} 溢孔:${badSoc})`
      );

      // 4. 无形装备耐久与永不磨损状态自洽检定
      const ethItems = allLive.filter(it => it.ethereal);
      const badEth = ethItems.filter(it =>
        typeof it.ethDur !== 'number' || it.ethDur < 0 ||
        (isItemIndestructible(it) && it.ethBroken) ||
        (it.ethDur === 0 && !isItemIndestructible(it) && !it.ethBroken)
      );
      addCheck(
        '无形耐久与 33#Zod 不灭自洽',
        badEth.length === 0,
        `活跃无形装备 ${ethItems.length} 件，不灭/破损状态异常 ${badEth.length} 件`
      );

      // 5. 10×4 护身符网格零重叠碰撞检定
      let charmOverlap = false;
      if (typeof Stage6Runtime !== 'undefined') {
        const occ = Array.from({ length: 4 }, () => Array(10).fill(0));
        if (Stage6Runtime.carriesCubeInBag) {
          for (let r = 0; r < 2; r++) for (let col = 8; col < 10; col++) occ[r][col]++;
        }
        for (const p of Stage6Runtime.placedCharms) {
          for (let dr = 0; dr < p.charm.h; dr++) {
            const rr = p.row + dr, cc = p.col;
            if (rr < 0 || rr >= 4 || cc < 0 || cc >= 10) charmOverlap = true;
            else { occ[rr][cc]++; if (occ[rr][cc] > 1) charmOverlap = true; }
          }
        }
      }
      addCheck(
        '10×4 护身符矩阵零越界/零重叠',
        !charmOverlap,
        `在用护身符 ${Stage6Runtime?.placedCharms?.length || 0} 枚 · 备用匣 ${Stage6Runtime?.reserveCharms?.length || 0} 枚`
      );

      // 6. 三层分区账本与赛季域物理隔离检定
      let crossRealmLeak = 0;
      let totalLedgerCount = 0;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        const sl = ChronicleRuntime.getActiveSlot();
        const expectedRealmKey = `${sl.realm}:${sl.seasonId || 'standard'}`;
        totalLedgerCount = Object.keys(ChronicleRuntime.itemsLedger).length;
        for (const it of Game.stash) {
          if (it.realmKey && it.realmKey !== expectedRealmKey) crossRealmLeak++;
        }
      }
      addCheck(
        '软硬核/纯净开荒赛季域物理隔离',
        crossRealmLeak === 0,
        `全账本持久化物品 ${totalLedgerCount} 件 · 跨赛季串域污染 ${crossRealmLeak} 件`
      );

      // 7. A/B 双缓冲 CRC32 校验戳检定
      const crc = ChronicleRuntime?.lastCrc32 || '';
      const crcOk = /^[0-9a-f]{8}$/i.test(crc);
      addCheck('双缓冲存档 CRC32 校验签名', crcOk, `当前最新落盘签名 CRC32 = ${crc || '未生成'}`);

      // 8. v43 65/35 双核技能树配额守恒检定
      let quotaOk = true;
      let quotaDetail = '未初始化角色';
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && Boolean(BuildSynergyCore)) {
        const slNow = ChronicleRuntime.getActiveSlot();
        const bNow = BuildSynergyCore.ensureBuild(slNow);
        const poolsNow = BuildSynergyCore.getPointPools(slNow);
        const priValid = bNow.priSkills.length === 6 && bNow.priSkills.every(v => Number.isInteger(v) && v >= 0 && v <= 20);
        const secValid = bNow.secSkills.length === 4 && bNow.secSkills.every(v => Number.isInteger(v) && v >= 0 && v <= 12);
        const secSumNow = bNow.secSkills.reduce((a, x) => a + x, 0);
        const priPlugAudit = getMasteryPluginV2(slNow.primaryMastery || 'storm_sorcery');
        const secPlugAudit = getMasteryPluginV2(slNow.secondaryMastery || 'horadric_arcanist');
        const docValid = Boolean(priPlugAudit.doctrines[bNow.doctrine]) && Boolean(secPlugAudit.secDoctrines[bNow.secDoctrine]);
        const multAoe = BuildSynergyCore.calcPrimarySkillMultiplier(slNow, 'chain_light', true);
        const multSin = BuildSynergyCore.calcPrimarySkillMultiplier(slNow, 'light_bolt', true);
        const multOk = Number.isFinite(multAoe) && multAoe >= 1 && multAoe <= 18 && Number.isFinite(multSin) && multSin >= 1 && multSin <= 18;
        quotaOk = priValid && secValid && secSumNow <= 24 && poolsNow.unspentSkill >= 0 && poolsNow.spentSkill <= poolsNow.totalSkillEarned && docValid && multOk;
        quotaDetail = `主修[${bNow.doctrine}] · 副修[${bNow.secDoctrine}] ${secSumNow}/24点 (${hSt.sec_manifested ? '二阶显化' : hSt.keystone_awakened ? '一阶觉醒' : '未觉醒'}) · 余点${poolsNow.unspentSkill} · 乘区(${multAoe.toFixed(2)}x/${multSin.toFixed(2)}x)`;
      }
      addCheck('65/35 双核技能配额守恒', quotaOk, quotaDetail);

      // 9. 四抗真实上限与百分比属性防溢出护栏检定（与技能配额解耦，精准定位抗性/护栏越界）
      const rawMaxResCap = hSt.max_resist_cap ?? 75;
      const effMaxResCap = Math.min(95, Math.max(75, rawMaxResCap));
      const resCapValid = rawMaxResCap >= 75 && rawMaxResCap <= 95 &&
        hSt.lightning_resist >= -100 && hSt.lightning_resist <= effMaxResCap &&
        hSt.fire_resist >= -100 && hSt.fire_resist <= effMaxResCap &&
        hSt.cold_resist >= -100 && hSt.cold_resist <= effMaxResCap &&
        hSt.poison_resist >= -100 && hSt.poison_resist <= effMaxResCap;
      const pctCapsValid = hSt.damage_reduced_pct >= -100 && hSt.damage_reduced_pct <= 60 &&
        (hSt.shield_block_pct || 0) >= 0 && (hSt.shield_block_pct || 0) <= 75 &&
        (hSt.crushing_blow_pct || 0) <= 95 && (hSt.crit_deadly_pct || 0) <= 100 && (hSt.pierce_arrow_pct || 0) <= 100 &&
        (hSt.cross_skill_cdr_pct || 0) <= 55;
      addCheck(
        '四抗上限与百分比防溢出护栏',
        resCapValid && pctCapsValid,
        `四抗[${hSt.fire_resist}/${hSt.cold_resist}/${hSt.lightning_resist}/${hSt.poison_resist}] (上限 ${effMaxResCap}%) · DR ${hSt.damage_reduced_pct}% · 格挡 ${hSt.shield_block_pct || 0}% · CB ${hSt.crushing_blow_pct || 0}%`
      );
    } catch (err) {
      fails++;
      checks.push({ name: '看门狗自身执行异常', ok: false, detail: err?.message || String(err) });
    }

    this.lastChecks = checks;
    this.lastAuditTick = Game?.combat?.tick ?? 0;
    if (fails > 0 && fails !== this.anomalyCount) {
      const failedNames = checks.filter(c => !c.ok).map(c => c.name).join(' / ');
      this.pushAlert('WATCHDOG', `不变量偏离 (${fails}项): ${failedNames}`);
    }
    this.anomalyCount = fails;
    getUiHooks().updateDevInspectorBadgeUI();
    if (!silent && this.isOpen()) this.renderModal();
    return { ok: fails === 0, fails, checks };
  },

  recordOutgoingTrace(info) {
    const tick = Game?.combat?.tick ?? 0;
    const line = `[T#${tick} 出招] 【${info.skill}】→ ${info.target} | 底伤(${info.baseRange[0]}~${info.baseRange[1]}) + 武器折算(${info.wepAdd}) + 附加平伤(${info.griefAdd}) | 乘区: 技能(+${info.skillBonus})×${(1 + info.skillBonus * 0.2).toFixed(2)} · ED/法强×${info.edMult.toFixed(2)} · 协同×${info.treeMult.toFixed(2)} · 基石×${info.keystoneMult.toFixed(2)}${info.critMult > 1 ? ` · ★暴击×${info.critMult}` : ''}${info.cbCut > 0 ? ` + 压碎CB(${info.cbCut})` : ''} = 原始 ${info.raw.toLocaleString()} | 敌${info.elem}实抗 ${info.effRes}%${info.sundered ? '[已破免]' : ''} → 实伤 ${info.finalDmg.toLocaleString()}`;
    this.formulaTraces.unshift({ kind: 'out', line });
    if (this.formulaTraces.length > 24) this.formulaTraces.length = 24;
    if (this.mirrorToCombatLog) pushLog(`📐 ${line}`, 'text-sky-300/90');
    getUiHooks().renderDevModalIfOpen();
  },

  recordIncomingTrace(info) {
    const tick = Game?.combat?.tick ?? 0;
    const line = `[T#${tick} 受击] ${info.attacker} → 先驱 | 命中率 CtH=${info.cthPct}% (总防 ${info.totalDef}) | 原始 ${info.rawHit} · 属性=${info.hitElem} · 物免=${info.drPct}% · 对应抗性=${info.elemRes}%${info.hitElem === 'cold' ? (info.cbf ? ' [🛡防冰免疫迟缓]' : ' [❄️触发+35%冰冻迟缓]') : ''} → 实扣 -${info.finalDmg} HP`;
    this.formulaTraces.unshift({ kind: 'in', line });
    if (this.formulaTraces.length > 24) this.formulaTraces.length = 24;
    if (this.mirrorToCombatLog) pushLog(`🛡 ${line}`, 'text-amber-300/90');
    getUiHooks().renderDevModalIfOpen();
  },


  spawnSelectedSandboxItem(specStr) {
    if (!specStr) return null;
    let item = null;
    if (specStr.startsWith('uniq:')) {
      const uidKey = specStr.slice(5);
      item = createItemFromUnique(uidKey, true, 2);
      Game.grail.uniques.add(uidKey);
    } else if (specStr.startsWith('set:')) {
      const sidKey = specStr.slice(4);
      item = createItemFromSet(sidKey, true);
      if (Game.grail.sets) Game.grail.sets.add(sidKey);
    } else if (specStr.startsWith('base:')) {
      const [, bId, socStr, ethFlag] = specStr.split(':');
      item = createSocketedBase(bId, Number(socStr) || 0, ethFlag === 'norm' ? 'superior' : 'normal', ethFlag === 'eth');
      item.ilvl = 88;
    }
    if (!item) return null;
    const canStash = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
    if (canStash) Game.stash.unshift(item);
    else Game.bag.unshift(item);
    Game.selectedItemUid = item.uid;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    showToast(`✨ 沙盒已发放【${item.displayName}】至${canStash ? '公共大箱子' : '随身行囊'}！`, 'gold');
    renderAll();
    this.runInvariantAudit(true);
    if (this.isOpen()) getUiHooks().renderDevModalIfOpen();
    return item;
  },

  grantAllSandboxMaterials() {
    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + 1000000;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + 500;
    Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + 200;
    Game.drawer.materials.worldstone_shard = (Game.drawer.materials.worldstone_shard || 0) + 30;
    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + 30;
    for (const r of RUNES) {
      Game.drawer.runes[r.id] = (Game.drawer.runes[r.id] || 0) + 5;
      Game.grail.runes.add(r.id);
    }
    for (const jw of HORADRIC_JEWELS) {
      Game.drawer.jewels[jw.id] = (Game.drawer.jewels[jw.id] || 0) + 3;
    }
    if (typeof Stage7Runtime !== 'undefined') {
      Stage7Runtime.keys = { terror: (Stage7Runtime.keys.terror || 0) + 3, hate: (Stage7Runtime.keys.hate || 0) + 3, destruction: (Stage7Runtime.keys.destruction || 0) + 3 };
      Stage7Runtime.essences = {
        twisted: (Stage7Runtime.essences?.twisted || 0) + 3,
        charged: (Stage7Runtime.essences?.charged || 0) + 3,
        burning: (Stage7Runtime.essences?.burning || 0) + 3,
        festering: (Stage7Runtime.essences?.festering || 0) + 3
      };
    }
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    showToast('📦 已补满全 26 号符文(各+5)、四宝珠、百万金币、余烬/世界石、红门三钥与四色首领精华！', 'gold');
    renderAll();
    if (this.isOpen()) getUiHooks().renderDevModalIfOpen();
  },

  setSandboxHeroLevel(targetLvl) {
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    if (!sl) return;
    sl.level = Math.max(1, Math.min(99, Number(targetLvl) || 88));
    sl.xp = 0;
    if (sl.level >= 75) {
      sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    } else if (sl.level >= 36 && !sl.unlockedDifficulties.includes('nightmare')) {
      sl.unlockedDifficulties.push('nightmare');
    }
    const st = getHeroAggregatedStats();
    Game.combat.hero.maxHp = st.maxHp;
    Game.combat.hero.maxMana = st.maxMana;
    Game.combat.hero.hp = st.maxHp;
    Game.combat.hero.mana = st.maxMana;
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`已将当前先驱【${sl.heroName}】等级设为 Lv.${sl.level}（血蓝与加点上限已实时重算）！`, 'gold');
    renderAll();
    if (this.isOpen()) getUiHooks().renderDevModalIfOpen();
  },

  runFastForwardStress(ticks = 1000) {
    const t0 = nowMonotonicMs();
    const startTick = Game.combat.tick;
    for (let i = 0; i < ticks; i++) {
      stepSingleTick();
    }
    const elapsedMs = (nowMonotonicMs() - t0).toFixed(1);
    const audit = this.runInvariantAudit(false);
    renderAll();
    getUiHooks().renderDevModalIfOpen();
    showToast(`⏩ 无头快进 ${Game.combat.tick - startTick} 帧完成 (耗时 ${elapsedMs}ms · 体检异常 ${audit.fails} 项)！`, audit.ok ? 'gold' : 'error');
    return audit;
  },
};
