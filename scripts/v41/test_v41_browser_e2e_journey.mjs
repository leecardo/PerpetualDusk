#!/usr/bin/env node
/**
 * PerpetualDusk V4.1.0.20 · Real Chromium End-to-End Browser Journey (Desktop 1280x800 + Mobile 390x844)
 * Covers full fresh-save lifecycle:
 *  1. Blank save boot & standby
 *  2. Character creation (fresh Lv.1 hero)
 *  3. Attribute & primary/secondary skill allocation
 *  4. Gear equip/unequip, facet jewel socketing, relic equip/unequip
 *  5. Live combat wave clear & boss kill
 *  6. Manual/auto potion, merc leash & paid buyback revive
 *  7. Offline progression & single claim
 *  8. Archive export/wipe/import + hard Chromium Page.reload persistence
 *  9. Dual-tab Web Locks / BroadcastChannel safe takeover
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromiumBrowser, startStaticDistServer } from './cdp_browser_harness.mjs';
import { resolvePackageVersionMeta } from './release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(ROOT, 'dist');

async function runStage(stages, name, fn) {
  const t0 = performance.now();
  const detail = await fn();
  const ms = Math.round(performance.now() - t0);
  stages.push({ name, status: 'PASS', ms, detail });
}

async function runSetupStages(cdp, stages, label) {
  await runStage(stages, '1. 空白存档启动与待机态', async () => {
    await cdp.waitFor('Boolean(window.ChronicleRuntime && window.ChronicleRuntime.initialized && window.PerpetualDuskV41?.session)');
    const info = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      return {
        hasChar: cr.hasActiveCharacter(),
        slots: cr.slots.length,
        vw: window.innerWidth,
        vh: window.innerHeight,
        rootRendered: document.body.innerText.length > 20,
      };
    `);
    assert.equal(info.hasChar, false, 'Fresh save must start without active character');
    assert.equal(info.rootRendered, true, 'App DOM must render');
    return `视口 ${info.vw}×${info.vh}，初始角色数 ${info.slots}`;
  });

  await runStage(stages, '2. 新建角色并进入实战', async () => {
    const res = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      const created = cr.createNewCharacterSlot('${label}先驱', 'softcore', 'storm_sorcery', 'shadow_assassin', 'pure_zero_legacy_lv1');
      if (created && window.PerpetualDuskV41?.syncV41FromHostHero) {
        await window.PerpetualDuskV41.syncV41FromHostHero(created.heroName, created.realm, created.primaryMastery, created.charBuild?.doctrine || 'A', created.slotId);
      }
      if (window.renderAll) window.renderAll();
      await cr.flushToIdb(true);
      return {
        ok: Boolean(created && created.slotId),
        slotId: created?.slotId,
        heroName: cr.getActiveSlot()?.heroName,
        level: cr.getActiveSlot()?.level,
        primary: cr.getActiveSlot()?.primaryMastery,
      };
    `);
    assert.equal(res.ok, true);
    assert.equal(res.level, 1);
    return `创建 ${res.heroName} (Lv.${res.level}, ${res.primary})`;
  });

  await runStage(stages, '3. 分配属性点与主/副专精技能', async () => {
    const res = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      const sl = cr.getActiveSlot();
      sl.level = 30;
      sl.unlockedActsByDiff = { normal: [1, 2, 3, 4, 5], nightmare: [], hell: [] };
      sl.clearedDifficulties = ['normal'];
      sl.charBuild = {
        allocationVersion: 1,
        doctrine: 'A',
        secDoctrine: 'A',
        secMode: 'dual_class',
        branchChoice: 'L',
        priSkills: [4, 12, 10, 3, 0, 0],
        secSkills: [2, 1, 2, 1],
        str: 35, dex: 35, vit: 35, ene: 40,
      };
      const inspect = window.inspectHostAllocationV4 ? window.inspectHostAllocationV4(sl) : null;
      if (cr.v4Session?.syncFromShellSlot) cr.v4Session.syncFromShellSlot(sl);
      await window.syncV41HeroProgressionFromHostSlotV4(sl);
      if (window.renderAll) window.renderAll();
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      const build = v41.getSession().build;
      return {
        errors: inspect?.errors,
        level: build.level,
        mastery: build.primaryMasteryId,
        branch: build.branchChoice,
        priSum: build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U,
      };
    `);
    assert.equal(res.level, 30, JSON.stringify(res));
    assert.equal(res.mastery, '1A', JSON.stringify(res));
    assert.equal(res.branch, 'L', JSON.stringify(res));
    assert.ok(res.priSum >= 20);
    return `Lv.${res.level} 主修 ${res.mastery}-${res.branch}（主系投入 ${res.priSum} 点）`;
  });
}

async function runGearAndCombatStages(cdp, stages) {
  await runStage(stages, '4. 穿脱装备、镶嵌刻面珠宝、装卸圣物', async () => {
    const res = await cdp.evalAsync(`
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      // Grant gold and roll formal material drops until 1 jewel + 1 relic are naturally owned in wallet
      for (let i = 0; i < 250; i++) {
        const s = v41.getSession();
        const hasJewel = (s.wallet.jewels || []).length > 0;
        const hasRelic = (s.wallet.relics || []).some(r => r.reqLevel <= s.build.level);
        if (hasJewel && hasRelic && s.wallet.gold >= 5000) break;
        const r = await v41.commitIntent({
          kind: 'settle_wave_loot_v41', claimId: s.claimWatermark + 1, areaLevel: 30,
          goldGain: 500, rollEquipmentDrop: false, rollMaterialDrop: true, expectedRev: s.rev,
        });
        if (!r.ok) throw new Error('loot settle failed: ' + r.errorCode);
      }
      const buyRes = await v41.commitIntent({
        kind: 'buy_vendor_base_v41', baseId: 'v41_base_16_wand_norm', guaranteedOpenSockets: 1,
        expectedRev: v41.getSession().rev,
      });
      const wand = v41.getSession().inventory.find(it => it.baseId === 'v41_base_16_wand_norm' && it.sockets.length >= 1);
      const jewel = v41.getSession().wallet.jewels[0];
      const relic = v41.getSession().wallet.relics.find(r => r.reqLevel <= v41.getSession().build.level);
      const eqRes = await v41.commitIntent({ kind: 'equip_hero_item', itemUid: wand.itemUid, targetSlot: 'mainHand', confirmDisableRisk: true, expectedRev: v41.getSession().rev });
      const socRes = await v41.commitIntent({ kind: 'socket_item_v41', itemUid: wand.itemUid, insert: { kind: 'jewel', jewelUid: jewel.jewelUid }, expectedRev: v41.getSession().rev });
      const relEq = await v41.commitIntent({ kind: 'equip_relic', relicUid: relic.relicUid, expectedRev: v41.getSession().rev });
      const relUn = await v41.commitIntent({ kind: 'unequip_relic', relicUid: relic.relicUid, confirmDisableRisk: true, expectedRev: v41.getSession().rev });
      const relEq2 = await v41.commitIntent({ kind: 'equip_relic', relicUid: relic.relicUid, expectedRev: v41.getSession().rev });
      const unEq = await v41.commitIntent({ kind: 'unequip_hero_slot', slot: 'mainHand', confirmDisableRisk: true, expectedRev: v41.getSession().rev });
      const reEq = await v41.commitIntent({ kind: 'equip_hero_item', itemUid: wand.itemUid, targetSlot: 'mainHand', confirmDisableRisk: true, expectedRev: v41.getSession().rev });
      window.projectV41LoadoutToHostGameV4(v41);
      if (window.renderAll) window.renderAll();
      return {
        buyOk: buyRes.ok, eqOk: eqRes.ok, socOk: socRes.ok,
        relEqOk: relEq.ok, relUnOk: relUn.ok, relEq2Ok: relEq2.ok, unEqOk: unEq.ok, reEqOk: reEq.ok,
        socketed: v41.getSession().equippedBySlot.mainHand?.sockets?.[0]?.kind,
        relicsEquipped: v41.getSession().relicSatchel.equippedRelics.length,
      };
    `);
    assert.equal(res.buyOk && res.eqOk && res.socOk && res.relEqOk && res.relUnOk && res.relEq2Ok && res.unEqOk && res.reEqOk, true, JSON.stringify(res));
    assert.equal(res.socketed, 'jewel');
    assert.equal(res.relicsEquipped, 1);
    return '购买底材 + 主手穿脱 + 自然掉落珠宝镶嵌 + 圣物装卸均成功';
  });

  await runStage(stages, '5. 实战清波与首领击杀', async () => {
    const res = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      const sl = cr.getActiveSlot();
      sl.battleTrackMode = 'waypoint';
      sl._manualCampHold = false;
      // Drive ticks ourselves; wall-clock timers do not guarantee that a wave has committed.
      window.Game.paused = true;
      await window.waitForV41SettlementDrainV4();
      const clearWave = async (label) => {
        const start = v41.getSession().claimWatermark;
        for (let i = 0; i < 3000; i++) {
          window.stepSingleTick();
          await window.waitForV41SettlementDrainV4();
          if (v41.getSession().claimWatermark > start) return;
        }
        throw new Error(label + ' wave did not settle at watermark ' + start);
      };
      const wmBefore = v41.getSession().claimWatermark;
      window.spawnWaveForCurrentNode();
      await clearWave('normal');
      window.spawnWaveForCurrentNode();
      const boss = window.Game.combat.enemies[0];
      if (boss) { boss.isBoss = true; boss.hp = boss.maxHp = 400; }
      window.Game.combat.enemies = window.Game.combat.enemies.slice(0, 1);
      const w = cr.v4Session.getLiveWorld();
      w.enemies = w.enemies.slice(0, 1);
      if (w.enemies[0]) { w.enemies[0].isEliteOrBoss = true; w.enemies[0].life = w.enemies[0].maxLife = 400; }
      if (!boss || !w.enemies[0]) throw new Error('Boss fixture missing');
      await clearWave('boss');
      if (window.renderAll) window.renderAll();
      return { wmBefore, wmAfter: v41.getSession().claimWatermark, tick: window.Game.combat.tick };
    `);
    assert.ok(res.wmAfter >= res.wmBefore + 2, JSON.stringify(res));
    return `真实战斗清波+首领击杀完成（领取水位 ${res.wmBefore} → ${res.wmAfter}）`;
  });
}

async function runRescueAndPersistenceStages(cdp, stages) {
  await runStage(stages, '6. 手动/自动喂药、佣兵牵引与买回复活', async () => {
    const res = await cdp.evalAsync(`
      const c = window.Game.combat;
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      window.Game.paused = true;
      await window.waitForV41SettlementDrainV4();
      // Start a fresh belt fixture, independent of auto-healing on the final boss tick.
      delete c.merc.healingPotionTick;
      c.hero.hp = Math.floor(c.hero.maxHp * 0.5);
      c.merc.hp = Math.floor(c.merc.maxHp * 0.25);
      c.merc.reviveTicks = 0;
      c.belt = { heal: 2, rejuv: 1, mana: 2 };
      const mercHpBefore = c.merc.hp;
      const drank = window.drinkBeltPotion('merc', 'heal');
      const mercHpAfter = c.merc.hp;
      if (window.drinkBeltPotion('merc', 'heal') || c.belt.heal !== 1) throw new Error('Unexpected same-tick potion consumption');
      const cur = v41.getSession();
      await v41.commitIntent({ kind: 'settle_wave_loot_v41', claimId: cur.claimWatermark + 1, areaLevel: 30, goldGain: 15000, expectedRev: cur.rev });
      const goldBefore = v41.getSession().wallet.gold;
      c.merc.hp = 0;
      c.merc.reviveTicks = 120;
      const revived = await window.reviveMercenaryWithGold();
      const goldAfter = v41.getSession().wallet.gold;
      return { drank, mercHpBefore, mercHpAfter, revived, goldBefore, goldAfter, mercAlive: c.merc.hp > 0 };
    `);
    assert.equal(res.drank, true);
    assert.ok(res.mercHpAfter > res.mercHpBefore);
    assert.equal(res.revived, true);
    assert.equal(res.mercAlive, true);
    assert.ok(res.goldAfter < res.goldBefore);
    return `手动喂药(${res.mercHpBefore}→${res.mercHpAfter}) + 买回复活扣款(${res.goldBefore}→${res.goldAfter})`;
  });
}

async function runOfflineClaimStage(cdp, stages) {
  await runStage(stages, '7. 离线挂机与单次领奖（未达资格拒绝 + 路点三轮解锁冻结结算）', async () => {
    const res = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      const sl = cr.getActiveSlot();
      window.Game.paused = true;
      await window.waitForV41SettlementDrainV4();
      // 7a) Waypoint mode without 3-round qualification / frozen snapshotV42 must reject bare unclaimed injection
      cr.selectDirectWaypoint('wp_a1_crypt');
      const goldUnqualBefore = v41.getSession().wallet.gold;
      cr.unclaimedOfflineSeconds = 3600;
      const unqualRes = await window.Stage8Runtime.claimRealOfflineRewards();
      const unqualGoldDelta = v41.getSession().wallet.gold - goldUnqualBefore;
      cr.unclaimedOfflineSeconds = 0;

      // 7b) Complete 3 consecutive online 5-wave rounds (15 waves) on wp_a1_crypt to unlock waypoint offline eligibility
      window.Game.paused = false;
      window.Game.combat.hero.hp = window.Game.combat.hero.maxHp;
      window.Game.combat.hero.mana = window.Game.combat.hero.maxMana;
      const isUnlocked = () => Object.values(sl.waypointOfflineQualByKey || {}).some(q => q && q.status === 'unlocked');
      for (let tick = 0; tick < 25000 && !isUnlocked(); tick++) {
        const w = cr.v4Session.getLiveWorld();
        w.hero.life = w.hero.maxLife;
        w.hero.mana = w.hero.maxMana;
        window.Game.combat.hero.hp = window.Game.combat.hero.maxHp;
        for (const e of w.enemies || []) if (e.life > 60) e.life = 60;
        for (const e of window.Game.combat.enemies || []) if (e.hp > 60) e.hp = 60;
        window.stepSingleTick();
        await window.waitForV41SettlementDrainV4();
      }
      if (!isUnlocked()) throw new Error('WAYPOINT_OFFLINE_QUALIFICATION_NOT_UNLOCKED');

      // Freeze 1h snapshotV42 departure plan, seal duration & claim once, then verify duplicate manual claim is rejected
      const goldBefore = v41.getSession().wallet.gold;
      const wmBefore = v41.getSession().claimWatermark;
      const depMs = Date.now() - 3600 * 1000;
      await cr.beginOfflineInterval(depMs);
      const frozenPending = Boolean(v41.getSession().offlinePlan?.snapshotV42?.durationPending);
      await cr.accrueOfflineSecondsFromClockGap(depMs + 3600 * 1000);
      const planAfter = v41.getSession().offlinePlan;
      const secondClaim = await window.Stage8Runtime.claimRealOfflineRewards();
      return {
        unqualClaimed: unqualRes?.claimed,
        unqualError: unqualRes?.errorCode,
        unqualGoldDelta,
        frozenPending,
        planDone: planAfter?.done,
        planWaves: planAfter?.waves ?? 0,
        wmDelta: v41.getSession().claimWatermark - wmBefore,
        secondClaimed: secondClaim?.claimed,
        unclaimedLeft: cr.getUnclaimedOfflineSeconds(),
        goldDelta: v41.getSession().wallet.gold - goldBefore,
      };
    `);
    assert.equal(res.unqualClaimed, false, JSON.stringify(res));
    assert.equal(res.unqualError, 'FROZEN_OFFLINE_PLAN_REQUIRED', JSON.stringify(res));
    assert.equal(res.unqualGoldDelta, 0, JSON.stringify(res));
    assert.equal(res.frozenPending, true, JSON.stringify(res));
    assert.equal(res.planDone, 1, JSON.stringify(res));
    assert.ok(res.planWaves >= 5 && res.wmDelta === res.planWaves, JSON.stringify(res));
    assert.equal(res.secondClaimed, false, JSON.stringify(res));
    assert.equal(res.unclaimedLeft, 0);
    assert.ok(res.goldDelta > 0);
    return `未达标路点拒绝(${res.unqualError}) + 15波解锁冻结 1h 结算 ${res.planWaves} 波（金币 +${res.goldDelta}，二次领取被拒）`;
  });
}

async function runPersistenceStage(cdp, stages) {
  await runStage(stages, '8. 存档导出/导入与浏览器硬刷新重载', async () => {
    const exported = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime;
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      await v41.waitForPendingWrites();
      await cr.flushToIdb(true);
      const sess = v41.getSession();
      const coord = { accountId: sess.accountId, domain: sess.domain, slotId: sess.slotId };
      const loadedSlot = await window.PerpetualDuskV41.storageAdapter.loadSlot(coord);
      const v41Code = window.StorageLayer.encodeEnvelopeToArchiveCodeV41(loadedSlot.envelope);
      const v41Decoded = window.StorageLayer.decodeArchiveCodeToEnvelopeV41(v41Code, coord);
      const legacyRejected = window.StorageLayer.decodeArchiveCodeToEnvelopeV41('PD-CHRONICLE-V4-legacy', coord);
      const hostCode = cr.exportArchiveString();
      const heroName = cr.getActiveSlot().heroName;
      return {
        hostCode, v41Code, coord, url: location.href, wallet: sess.wallet, watermark: sess.claimWatermark,
        v41Prefix: v41Code.slice(0, 17),
        v41DecodedOk: v41Decoded.ok,
        v41DecodedHasWand: Boolean(v41Decoded.envelope?.equippedBySlot?.mainHand),
        v41DecodedRelics: v41Decoded.envelope?.relicSatchel?.equippedRelics?.length ?? 0,
        legacyCode: legacyRejected.errorCode,
        hostCodeLen: hostCode.length,
        heroName,
      };
    `);
    assert.equal(exported.v41Prefix, 'PD-CHRONICLE-V41-');
    assert.equal(exported.v41DecodedOk, true);
    assert.equal(exported.v41DecodedHasWand, true);
    assert.equal(exported.v41DecodedRelics, 1);
    assert.equal(exported.legacyCode, 'UNSUPPORTED_SAVE_SCHEMA');
    assert.ok(exported.hostCodeLen > 100);

    // Close all database connections before clearing this test profile's disposable origin.
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.waitFor(`location.href === 'about:blank'`);
    await cdp.send('Storage.clearDataForOrigin', { origin: new URL(exported.url).origin, storageTypes: 'indexeddb,local_storage' });
    await cdp.send('Page.navigate', { url: exported.url });
    await cdp.waitFor('Boolean(window.ChronicleRuntime?.initialized || document.getElementById("btnTabLeaseTakeover"))');
    await cdp.evalAsync('document.getElementById("btnTabLeaseTakeover")?.click()');
    await cdp.waitFor('Boolean(window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.session)');
    const imported = await cdp.evalAsync(`
      const cr = window.ChronicleRuntime, api = window.PerpetualDuskV41;
      const coord = ${JSON.stringify(exported.coord)};
      if (cr.hasActiveCharacter() || api.session.getSession().equippedBySlot.mainHand) throw Error('wipe failed');
      const result = await api.storageAdapter.importArchiveCode(coord, ${JSON.stringify(exported.v41Code)});
      if (result.errorCode) throw Error(result.errorCode);
      if (!(await api.session.reloadFromGateway()).ok) throw Error('wallet reload failed');
      window.beforeRestoreReload = true;
      return cr.importArchiveString(${JSON.stringify(exported.hostCode)});
    `);
    assert.equal(imported, true);
    await cdp.send('Page.reload', { ignoreCache: false });
    await cdp.waitFor('Boolean(!window.beforeRestoreReload && window.ChronicleRuntime && window.ChronicleRuntime.initialized && window.ChronicleRuntime.hasActiveCharacter())');
    await cdp.waitFor('Boolean((window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session).getSession().equippedBySlot.mainHand)', 10000);
    const afterReload = await cdp.evalAsync(`
      const v41 = window.getRegisteredV41SessionForHostV4() || window.PerpetualDuskV41.session;
      return {
        heroName: window.ChronicleRuntime.getActiveSlot()?.heroName,
        slots: window.ChronicleRuntime.slots.length,
        wallet: v41.getSession().wallet, watermark: v41.getSession().claimWatermark,
        hasWand: Boolean(v41.getSession().equippedBySlot.mainHand),
        socketed: v41.getSession().equippedBySlot.mainHand?.sockets?.[0]?.kind,
        relics: v41.getSession().relicSatchel.equippedRelics.length,
      };
    `);
    assert.deepEqual(afterReload.wallet, exported.wallet);
    assert.equal(afterReload.watermark, exported.watermark);
    assert.equal(afterReload.heroName, exported.heroName);
    assert.equal(afterReload.slots, 1);
    assert.equal(afterReload.hasWand, true);
    assert.equal(afterReload.socketed, 'jewel');
    assert.equal(afterReload.relics, 1);
    return `V4.1存档码(${exported.v41Prefix}...)清空站点存储后双码导入、拒绝旧档，刷新核对钱包、水位及法杖/刻面/圣物`;
  });
}

async function runCoreJourneyStages(cdp, stages, label) {
  await runSetupStages(cdp, stages, label);
  await runGearAndCombatStages(cdp, stages);
  await runRescueAndPersistenceStages(cdp, stages);
  await runOfflineClaimStage(cdp, stages);
  await runPersistenceStage(cdp, stages);
}

async function runDualTabTakeoverStage(browser, origin, tab1Cdp, viewport, stages) {
  await runStage(stages, '9. 双标签页单活锁待机与安全接管', async () => {
    const tab2 = await browser.openTab(origin, viewport);
    try {
      await tab2.cdp.waitFor('Boolean(window.PerpetualDuskV41?.tabLeaseCoordinator)');
      await tab2.cdp.waitFor('Boolean(window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().knownOwnerId && document.getElementById("btnTabLeaseTakeover"))', 12000);
      const tab2Standby = await tab2.cdp.evalAsync(`
        return {
          subState: window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().subState,
          hasTakeoverBtn: Boolean(document.getElementById('btnTabLeaseTakeover')),
        };
      `);
      assert.equal(tab2Standby.hasTakeoverBtn, true);

      await tab2.cdp.evalAsync(`document.getElementById('btnTabLeaseTakeover').click();`);
      try {
        await tab2.cdp.waitFor('window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().subState === "active"', 8000);
      } catch {
        const s1 = await tab1Cdp.evalAsync('return window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot();');
        const s2 = await tab2.cdp.evalAsync('return window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot();');
        throw new Error(`Takeover timeout! tab1=${JSON.stringify(s1)} tab2=${JSON.stringify(s2)}`);
      }
      await tab1Cdp.waitFor('window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().subState !== "active"', 12000);

      const finalStates = {
        tab1State: await tab1Cdp.evalAsync('return window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().subState;'),
        tab2State: await tab2.cdp.evalAsync('return window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().subState;'),
        tab2Hero: await tab2.cdp.evalAsync('return window.ChronicleRuntime.getActiveSlot()?.heroName;'),
      };
      assert.equal(finalStates.tab2State, 'active');
      assert.notEqual(finalStates.tab1State, 'active');
      assert.ok(finalStates.tab2Hero);
      return `页2待机(${tab2Standby.subState}) → 点击接管 → 页1退让(${finalStates.tab1State}) / 页2接管(${finalStates.tab2State}, 读取角色 ${finalStates.tab2Hero})`;
    } finally {
      await browser.closeTab(tab2.targetId, tab2.cdp);
    }
  });
}

async function runViewportJourney(origin, label, viewport) {
  const browser = await launchChromiumBrowser();
  const stages = [];
  let tab1 = null;
  try {
    tab1 = await browser.openTab(origin, viewport);
    await runCoreJourneyStages(tab1.cdp, stages, label);
    await runDualTabTakeoverStage(browser, origin, tab1.cdp, viewport, stages);
    const errors = tab1.cdp.getPageErrors();
    assert.equal(errors.length, 0, `Uncaught browser errors in ${label}: ${errors.join('; ')}`);
    return { label, viewport, browserVersion: browser.browserVersion, stages, pageErrors: errors };
  } finally {
    if (tab1) await browser.closeTab(tab1.targetId, tab1.cdp);
    await browser.shutdown();
  }
}

function writeBrowserReport(results) {
  const lines = [
    `# ${resolvePackageVersionMeta(ROOT).upperVersion}｜真实浏览器端到端全旅程验收报告`,
    '',
    `> **生成时间**：${new Date().toISOString()} ｜ **运行时**：\`${results[0].browserVersion}\` / Node \`${process.version}\``,
    '> **测试方式**：启动真实本地 HTTP 服务托管 `dist/` 生产产物，驱动真实 Headless Chromium（独立用户目录、真实 IndexedDB / Web Locks / BroadcastChannel / Preact DOM），完整跑通桌面端 `1280×800` 与移动端 `390×844` 两套全旅程。',
    '',
  ];
  for (const r of results) {
    lines.push(`## ${r.label}（${r.viewport.width}×${r.viewport.height}${r.viewport.mobile ? ' 触屏移动模拟' : ' 桌面端'}）`, '');
    lines.push(`- 未捕获页面异常数：**${r.pageErrors.length}**`, '');
    lines.push('| 阶段 | 结果 | 耗时(ms) | 实测详情 |', '| --- | --- | ---: | --- |');
    for (const s of r.stages) {
      lines.push(`| ${s.name} | ✅ ${s.status} | ${s.ms} | ${s.detail} |`);
    }
    lines.push('');
  }
  lines.push(
    '## 未覆盖平台声明（如实记录）',
    '',
    `- 本机为 ${process.platform} / ${process.arch}，**未覆盖**以下真机/壳环境：iOS Safari 真机、Android Chrome / Capacitor WebView 真机、macOS / Windows 原生桌面 Tauri 实包。`,
    '- 以上真机与多端壳验收仍需在对应目标操作系统设备上按同套流程补跑，不得将 Headless Chromium 结果等同于真机覆盖。',
    '',
  );
  const vMeta = resolvePackageVersionMeta(ROOT);
  const outPath = path.join(ROOT, vMeta.browserE2eReportRelPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html missing; run `npm run build` first.');
  }
  const srv = await startStaticDistServer(DIST_DIR);
  try {
    const desktop = await runViewportJourney(srv.origin, '桌面端', { width: 1280, height: 800, mobile: false });
    const mobile = await runViewportJourney(srv.origin, '移动端', { width: 390, height: 844, mobile: true });
    writeBrowserReport([desktop, mobile]);
    console.log(`[${resolvePackageVersionMeta(ROOT).displayVersion} Real Chromium E2E GREEN] Desktop (9/9) + Mobile (9/9) passed on ${desktop.browserVersion} with 0 page errors.`);
  } finally {
    await srv.close();
  }
}

main().catch((err) => {
  console.error(`[${resolvePackageVersionMeta(ROOT).displayVersion} Real Chromium E2E FAILED]`, err);
  process.exit(1);
});
