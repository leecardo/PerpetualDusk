#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 (M10) · Joint Browser Acceptance, Item Safety Counterexamples,
 * v4.8.8 Save & pd_power_save 4-State Compatibility, Slow-Write Lease Preemption & Visual Evidence
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { buildFixed230JewelsV49, launchIsolatedPerfBrowserV49 } from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

async function seedM10Hero(br, origin, heroName, jewels) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  await p.evalJs(`(async (heroName, jewels) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('M10 seed timeout');
    };
    await wait(() => Boolean(document.getElementById('btnV41CreateFreshHero')));
    document.getElementById('inpV41HeroName').value = heroName;
    document.getElementById('selV41Domain').value = 'normal';
    document.getElementById('selV41MasteryId').value = '1A';
    document.getElementById('btnV41CreateFreshHero').click();
    await wait(() => PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === heroName);
    const live = PerpetualDuskV41.session;
    Game.paused = true;
    if (live.hasPendingWrites()) await live.waitForPendingWrites();
    const claim = await live.commitIntent({ kind: 'claim_starter_provision', expectedRev: live.getSession().rev });
    if (!claim.ok) throw new Error('Starter claim failed: ' + claim.errorCode);
    const sl = ChronicleRuntime.getActiveSlot();
    sl.level = 60;
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    const cur = live.getSession();
    const armor2Soc = { ...cur.inventory[1], maxSockets: 2, sockets: [{ kind: 'jewel', jewel: jewels[10] }, { kind: 'empty' }] };
    live.session = {
      ...cur,
      inventory: [cur.inventory[0], armor2Soc, ...cur.inventory.slice(2)],
      wallet: {
        ...cur.wallet,
        gold: 5000,
        arcaneDust: 400,
        runes: { ...cur.wallet.runes, R05: 4 },
        gems: { ...cur.wallet.gems, gem_ruby_g1: 9, gem_ruby_g3: 2 },
        jewels: jewels.filter((_, idx) => idx !== 10),
      },
    };
    const lockRes = await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: cur.rev, jewelUids: [jewels[1].jewelUid], locked: true });
    if (!lockRes.ok) throw new Error('Lock seed failed: ' + lockRes.errorCode);
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
  })(${JSON.stringify(heroName)}, ${JSON.stringify(jewels)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
}

async function verifyPowerSaveFaultAndSocketReload(br, origin, expectedLockedIds) {
  const p4 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const psMissingAndFault = await p4.evalJs(`(async () => {
    const missingPs = StageBridge.powerSaveMode;
    const origGet = Storage.prototype.getItem;
    const origSet = Storage.prototype.setItem;
    let toggledOk = false;
    try {
      Storage.prototype.getItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
      Storage.prototype.setItem = () => { throw new DOMException('Quota', 'QuotaExceededError'); };
      document.getElementById('btnTogglePowerSave').click();
      toggledOk = StageBridge.powerSaveMode === true;
      document.getElementById('btnTogglePowerSave').click();
      toggledOk = toggledOk && StageBridge.powerSaveMode === false;
    } finally {
      Storage.prototype.getItem = origGet;
      Storage.prototype.setItem = origSet;
    }
    const live = PerpetualDuskV41.session;
    const eq = live.getSession().inventory.find((it) => it && it.sockets?.some((s) => s.kind === 'empty'));
    const jToSoc = live.getSession().wallet.jewels.find((j) => !j.locked && j.rarity === 'rare').jewelUid;
    const socRes = await live.commitIntent({
      kind: 'socket_item_v41', expectedRev: live.getSession().rev, itemUid: eq.itemUid, insert: { kind: 'jewel', jewelUid: jToSoc },
    });
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
    return { missingPs, toggledOk, socOk: socRes.ok, socErr: socRes.errorCode ?? socRes.status, jToSoc, targetUid: eq.itemUid };
  })()`);
  assert.equal(psMissingAndFault.missingPs, false);
  assert.equal(psMissingAndFault.toggledOk, true);
  assert.equal(psMissingAndFault.socOk, true, String(psMissingAndFault.socErr));
  assert.deepEqual(p4.pageErrors, []);
  await p4.closeTab();

  const p5 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const afterReload = await p5.evalJs(`((uid) => {
    const s = PerpetualDuskV41.session.getSession();
    const eq = s.inventory.find((it) => it && it.itemUid === uid);
    return {
      soc1: eq?.sockets?.[1]?.jewel?.jewelUid ?? '',
      lockedIds: s.wallet.jewels.filter((j) => j.locked).map((j) => j.jewelUid),
    };
  })(${JSON.stringify(psMissingAndFault.targetUid)})`);
  await p5.closeTab();
  assert.equal(afterReload.soc1, psMissingAndFault.jToSoc);
  assert.deepEqual(afterReload.lockedIds, expectedLockedIds);
}

async function verifyV488SaveAndPowerSaveFourStates(origin) {
  const br = await launchIsolatedPerfBrowserV49();
  try {
    const jewels = buildFixed230JewelsV49().slice(0, 12);
    await seedM10Hero(br, origin, '旧档兼容巡检', jewels);
    const p1 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
    const v488Snap = await p1.evalJs(`(async () => {
      const adapter = PerpetualDuskV41.storageAdapter;
      const cur = PerpetualDuskV41.session.getSession();
      const coord = { accountId: cur.accountId, domain: cur.domain, slotId: cur.slotId };
      const loaded = await adapter.loadSlot(coord);
      const sealed = StorageLayer.sealEnvelopeV41({ ...loaded.envelope, appVersion: '4.8.8' });
      await adapter.commitSlotCas(coord, sealed, { expectedRev: loaded.envelope.rev });
      localStorage.setItem('pd_power_save', '1');
      const eq = cur.inventory.find((it) => it && it.sockets?.length > 0);
      return {
        jewelCount: cur.wallet.jewels.length,
        lockedIds: cur.wallet.jewels.filter((j) => j.locked).map((j) => j.jewelUid),
        socketUid: eq?.sockets?.[0]?.jewel?.jewelUid ?? '',
        rngSnap: JSON.stringify(cur.rng),
      };
    })()`);
    await p1.closeTab();

    const p2 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
    const ps1 = await p2.evalJs(`(() => {
      const cur = PerpetualDuskV41.session.getSession();
      const eq = cur.inventory.find((it) => it && it.sockets?.length > 0);
      const res = {
        ps: StageBridge.powerSaveMode, attr: document.documentElement.getAttribute('data-power-save'),
        jewelCount: cur.wallet.jewels.length, lockedIds: cur.wallet.jewels.filter((j) => j.locked).map((j) => j.jewelUid),
        socketUid: eq?.sockets?.[0]?.jewel?.jewelUid ?? '', rngSnap: JSON.stringify(cur.rng),
      };
      localStorage.setItem('pd_power_save', '0');
      return res;
    })()`);
    await p2.closeTab();
    assert.deepEqual(ps1, { ps: true, attr: '1', ...v488Snap });

    const p3 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
    const ps0 = await p3.evalJs(`(() => {
      const r = { ps: StageBridge.powerSaveMode, attr: document.documentElement.getAttribute('data-power-save') };
      localStorage.removeItem('pd_power_save');
      return r;
    })()`);
    await p3.closeTab();
    assert.deepEqual(ps0, { ps: false, attr: '0' });
    await verifyPowerSaveFaultAndSocketReload(br, origin, v488Snap.lockedIds);
  } finally {
    await br.close();
  }
}

async function runJointLiveScenario(br, origin, powerSave) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const res = await p.evalJs(`(async (powerSave) => {
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    Game.speedMult = 5;
    if (Boolean(StageBridge.powerSaveMode) !== powerSave) document.getElementById('btnTogglePowerSave').click();
    Game.paused = false; restartLoopTimer();
    const live = PerpetualDuskV41.session;
    const baseSess = live.getSession();
    const sampleItem = Object.values(baseSess.equippedBySlot).find(Boolean) || baseSess.inventory[0];
    const tag = powerSave ? 'ps' : 'nm';
    const armorKeep = { ...sampleItem, itemUid: 'm10_armor_2soc', maxSockets: 2, sockets: [{ kind: 'empty' }, { kind: 'empty' }] };
    const fillerBag = [armorKeep, ...Array.from({ length: 58 }, (_, i) => ({ ...sampleItem, itemUid: 'm10_fill_' + tag + '_' + i, locked: false, sockets: [], maxSockets: 0 }))];
    live.session = { ...baseSess, inventory: fillerBag };
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="jewels"]').click();
    document.getElementById('btnToggleJewelBatchMode').click();
    const multiGrp = Array.from(document.querySelectorAll('[data-v48-jewel-group-count]')).find((el) => Number(el.getAttribute('data-v48-jewel-group-count')) >= 2);
    multiGrp.querySelector('[data-v49-toggle-group-expand]').click();
    const targetBtn = Array.from(document.querySelectorAll('[data-v49-group-member-index] [data-v49-toggle-select-jewel]')).find((b) => !live.getSession().wallet.jewels.find((j) => j.jewelUid === b.getAttribute('data-v49-toggle-select-jewel'))?.locked);
    const targetCopyUid = targetBtn.getAttribute('data-v49-toggle-select-jewel');
    const dupTemplate = live.getSession().wallet.jewels.find((j) => j.jewelUid === targetCopyUid);
    targetBtn.click();
    document.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
    const dialogOpenBefore = Boolean(document.getElementById('v49JewelConfirmDialog'));
    const cur2 = live.getSession();
    const droppedJewel = { ...dupTemplate, jewelUid: 'm10_drop_' + tag, locked: false };
    const bag60th = { ...sampleItem, itemUid: 'm10_bag60_' + tag, locked: false, sockets: [], maxSockets: 0 };
    live.session = { ...cur2, inventory: [...cur2.inventory, bag60th], wallet: { ...cur2.wallet, jewels: [...cur2.wallet.jewels, droppedJewel] } };
    await live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev, claimId: live.getSession().claimWatermark + 1, areaLevel: 24, goldGain: 50, dustGain: 2, rollEquipmentDrop: false, rollMaterialDrop: false });
    await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: [targetCopyUid], locked: true });
    const waitModalClosed = async () => {
      const end = Date.now() + 5000;
      while (Date.now() < end && document.getElementById('v49JewelConfirmDialog')) await new Promise((r) => setTimeout(r, 30));
    };
    const [dustBefore, cntBefore] = [live.getSession().wallet.arcaneDust, live.getSession().wallet.jewels.length];
    document.getElementById('btnV49JewelConfirmSubmit')?.click();
    await waitModalClosed();
    const staleBlocked = live.getSession().wallet.arcaneDust === dustBefore && live.getSession().wallet.jewels.length === cntBefore;
    await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: [targetCopyUid], locked: false });
    renderAll({ activeTabOnly: true });
    const pressedIds = Array.from(document.querySelectorAll('[data-v49-toggle-select-jewel][aria-pressed="true"]')).map((el) => el.getAttribute('data-v49-toggle-select-jewel'));
    if (!pressedIds.includes(targetCopyUid)) document.querySelector('[data-v49-toggle-select-jewel="' + targetCopyUid + '"]')?.click();
    document.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
    document.getElementById('btnV49JewelConfirmSubmit').click();
    await waitModalClosed();
    const rem = new Set(live.getSession().wallet.jewels.map((j) => j.jewelUid));
    const wmMid = live.getSession().claimWatermark;
    document.querySelector('[data-tab="battle"]').click();
    await new Promise((r) => setTimeout(r, 100));
    Game.paused = true;
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
    return {
      dialogOpenBefore, bagFull60: live.getSession().inventory.length === 60, staleBlocked,
      dropNotAutoSelected: !pressedIds.includes(droppedJewel.jewelUid),
      targetGone: !rem.has(targetCopyUid), lockedKept: rem.has('m00_rare_230_000'), dropKept: rem.has(droppedJewel.jewelUid),
      noDoubleSettleOnReturn: live.getSession().claimWatermark >= wmMid,
    };
  })(${JSON.stringify(powerSave)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
  assert.deepEqual(res, { dialogOpenBefore: true, bagFull60: true, staleBlocked: true, dropNotAutoSelected: true, targetGone: true, lockedKept: true, dropKept: true, noDoubleSettleOnReturn: true });
}

async function evalCounterexamplesOnTabA(tabA) {
  return tabA.evalJs(`(async () => {
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    Game.paused = true;
    const live = PerpetualDuskV41.session;
    const s0 = live.getSession();
    const dupFacet = { ...s0.wallet.jewels.find((j) => j.rarity === 'unique'), jewelUid: 'm10_dup_facet_2', locked: false };
    live.session = { ...s0, wallet: { ...s0.wallet, gold: 5000, arcaneDust: 400, jewels: [dupFacet, ...s0.wallet.jewels] } };
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="jewels"]').click();
    document.querySelector('[data-v48-jewel-rarity="rare"]').click();
    document.getElementById('btnToggleJewelBatchMode').click();
    document.querySelector('[data-v49-jewel-select-all-matched]').click();
    const anyUniqueSelected = Array.from(document.querySelectorAll('[data-v49-toggle-select-jewel][aria-pressed="true"]'))
      .some((el) => live.getSession().wallet.jewels.find((j) => j.jewelUid === el.getAttribute('data-v49-toggle-select-jewel'))?.rarity === 'unique');
    document.querySelector('[data-v49-jewel-clear-selection]').click();

    document.querySelector('[data-v49-jewel-page="inv:1"]').click();
    const btnC = document.querySelector('[data-v48-jewel-grid] [data-v49-toggle-select-jewel]');
    const uidC = btnC.getAttribute('data-v49-toggle-select-jewel');
    btnC.click();
    document.querySelector('[data-v49-jewel-page="inv:0"]').click();
    const p1 = Array.from(document.querySelectorAll('[data-v48-jewel-grid] [data-v49-toggle-select-jewel]'));
    const [uidA, uidB] = [p1[0].getAttribute('data-v49-toggle-select-jewel'), p1[1].getAttribute('data-v49-toggle-select-jewel')];
    document.querySelector('[data-v48-jewel-grid] [data-v49-toggle-select-jewel="' + uidA + '"]').click();
    document.querySelector('[data-v48-jewel-grid] [data-v49-toggle-select-jewel="' + uidB + '"]').click();
    const sortSel = document.getElementById('selInvJewelSort');
    sortSel.value = 'ias_desc'; sortSel.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('[data-v49-open-jewel-confirm="fuse_3_rare"]').click();
    const [gold0, dust0] = [live.getSession().wallet.gold, live.getSession().wallet.arcaneDust];
    const cBtn = document.getElementById('btnV49JewelConfirmSubmit');
    cBtn.click(); cBtn.click();
    const endFuse = Date.now() + 5000;
    while (Date.now() < endFuse && document.getElementById('v49JewelConfirmDialog')) await new Promise((r) => setTimeout(r, 30));
    const afterFuse = live.getSession();
    const idsAfter = new Set(afterFuse.wallet.jewels.map((j) => j.jewelUid));

    document.querySelector('[data-v48-jewel-rarity="all"]').click();
    sortSel.value = 'default'; sortSel.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('btnToggleJewelBatchMode').click();
    const dupGrp = Array.from(document.querySelectorAll('[data-v48-jewel-group-count]')).find((el) => Number(el.getAttribute('data-v48-jewel-group-count')) >= 2);
    if (dupGrp.querySelector('[data-v49-toggle-group-expand]')?.getAttribute('aria-expanded') !== 'true') {
      dupGrp.querySelector('[data-v49-toggle-group-expand]').click();
    }
    const jumpBtns = document.querySelectorAll('[data-v49-group-member-index] [data-v48-socket-jewel-uid]');
    const jumpBtn = jumpBtns[1] || jumpBtns[0];
    const jumpedUid = jumpBtn.getAttribute('data-v48-socket-jewel-uid');
    PerpetualDuskV41.focusedWorkshopItemUid = 'm10_armor_2soc';
    jumpBtn.click();
    const selectedAtAltar = document.getElementById('selV41WsRuneOrJewelParam')?.value ?? '';
    const wsInp = document.getElementById('inpWsJewelSearch');
    wsInp.value = '不存在的筛选词ZZZ'; wsInp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 180));
    const clearedWhenFilteredOut = document.getElementById('selV41WsRuneOrJewelParam')?.value ?? '';
    wsInp.value = ''; wsInp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 180));

    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="jewels"]').click();
    const singleCard = Array.from(document.querySelectorAll('[data-v48-jewel-group-count="1"]')).find((el) => el.querySelector('[data-v48-salvage-jewel-uid]:not(:disabled)'));
    singleCard.querySelector('details')?.setAttribute('open', '');
    singleCard.querySelector('[data-v48-salvage-jewel-uid]').click();
    const origCas = PerpetualDuskV41.storageAdapter.commitSlotCas.bind(PerpetualDuskV41.storageAdapter);
    PerpetualDuskV41.storageAdapter.commitSlotCas = async (...args) => { await new Promise((r) => setTimeout(r, 140)); return origCas(...args); };
    document.dispatchEvent(new Event('visibilitychange'));
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
    return {
      anyUniqueSelected, goldDelta: gold0 - afterFuse.wallet.gold, dustDelta: dust0 - afterFuse.wallet.arcaneDust,
      onlyCBearsResult: idsAfter.has(uidC) && !idsAfter.has(uidA) && !idsAfter.has(uidB),
      selectedAtAltar: selectedAtAltar === 'jewel:' + jumpedUid, clearedWhenFilteredOut: clearedWhenFilteredOut === '',
      jewelCountBeforeTakeover: live.getSession().wallet.jewels.length,
    };
  })()`);
}

async function verifyCrossPageDoubleClickAltarAndTakeover(br, origin) {
  const tabA = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const counterRes = await evalCounterexamplesOnTabA(tabA);
  assert.equal(counterRes.anyUniqueSelected, false);
  assert.equal(counterRes.goldDelta, 60);
  assert.equal(counterRes.dustDelta, 4);
  assert.equal(counterRes.onlyCBearsResult, true);
  assert.equal(counterRes.selectedAtAltar, true);
  assert.equal(counterRes.clearedWhenFilteredOut, true);

  const tabB = await br.openPage(`${origin}/`, { width: 1280, height: 800, allowStandby: true });
  await tabB.evalJs(`(async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end) {
      const s = PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.();
      if (s && s.phase === 'STANDBY' && s.knownOwnerId && s.canRequestTakeover && document.getElementById('btnTabLeaseTakeover')) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    document.getElementById('btnTabLeaseTakeover').click();
  })()`);
  const takeoverRes = await tabB.evalJs(`(async () => {
    const end = Date.now() + 15000;
    while (Date.now() < end && PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase !== 'ACTIVE') await new Promise((r) => setTimeout(r, 50));
    return { phaseB: PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().phase, jewelsB: PerpetualDuskV41.session.getSession().wallet.jewels.length };
  })()`);
  const staleTabAAfterLoss = await tabA.evalJs(`(async () => {
    const before = PerpetualDuskV41.session.getSession().wallet.jewels.length;
    document.getElementById('btnV49JewelConfirmSubmit')?.click();
    await new Promise((r) => setTimeout(r, 100));
    return { after: PerpetualDuskV41.session.getSession().wallet.jewels.length, before };
  })()`);
  assert.equal(takeoverRes.phaseB, 'ACTIVE');
  assert.equal(takeoverRes.jewelsB, counterRes.jewelCountBeforeTakeover);
  assert.equal(staleTabAAfterLoss.after, staleTabAAfterLoss.before);
  assert.deepEqual(tabA.pageErrors, []);
  assert.deepEqual(tabB.pageErrors, []);
  await tabA.closeTab();
  await tabB.closeTab();
}

async function captureM10Screenshots(br, origin) {
  const outDir = path.join(ROOT, 'reports/v49/screenshots');
  fs.mkdirSync(outDir, { recursive: true });
  for (const [tag, vp] of [['desktop', { width: 1280, height: 800, dpr: 1 }], ['mobile390', { width: 390, height: 844, dpr: 3, mobile: true }]]) {
    const p = await br.openPage(`${origin}/`, vp);
    const snap = async (name) => {
      const { data } = await p.sendCdp('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(outDir, `${tag}_${name}.png`), Buffer.from(data, 'base64'));
    };
    await p.evalJs(`(() => { SanctuaryBuildAndCodex?.closeCampfireHall?.(true); document.getElementById('campfireHallModal')?.classList.add('hidden'); if (StageBridge.powerSaveMode) document.getElementById('btnTogglePowerSave').click(); Game.paused = false; })()`);
    await snap('topbar_normal');
    await p.evalJs(`(() => { if (!StageBridge.powerSaveMode) document.getElementById('btnTogglePowerSave').click(); })()`);
    await snap('topbar_powersave');
    await p.evalJs(`(() => { if (StageBridge.powerSaveMode) document.getElementById('btnTogglePowerSave').click(); Game.paused = true; document.querySelector('[data-tab="inventory"]').click(); document.getElementById('btnShowMaterialsTab').click(); document.querySelector('[data-mat-subtab="jewels"]').click(); })()`);
    await snap('jewel_box');
    await p.evalJs(`(() => { const c = Array.from(document.querySelectorAll('[data-v48-jewel-group-count="1"]')).find((el) => el.querySelector('[data-v48-salvage-jewel-uid]:not(:disabled)')); c?.querySelector('details')?.setAttribute('open', ''); c?.querySelector('[data-v48-salvage-jewel-uid]')?.click(); })()`);
    await snap('confirm_modal');
    await p.evalJs(`(() => { document.getElementById('btnV49JewelConfirmCancel')?.click(); document.querySelector('[data-tab="workshop"]').click(); const cr = document.getElementById('selV41WsCraftId'); if (cr) { cr.value = 'W05_JEWEL'; cr.dispatchEvent(new Event('change', { bubbles: true })); } })()`);
    await snap('altar_w05');
    await p.closeTab();
  }
}

const extOrigin = process.env.STATIC_DIST_ORIGIN;
const srv = extOrigin ? null : await startStaticDistServer(path.join(ROOT, 'dist'));
const origin = extOrigin || srv.origin;
try {
  await verifyV488SaveAndPowerSaveFourStates(origin);
  const br = await launchIsolatedPerfBrowserV49();
  try {
    await seedM10Hero(br, origin, '联合验收先驱', buildFixed230JewelsV49());
    await runJointLiveScenario(br, origin, false);
    await runJointLiveScenario(br, origin, true);
    await verifyCrossPageDoubleClickAltarAndTakeover(br, origin);
    await captureM10Screenshots(br, origin);
  } finally {
    await br.close();
  }
  console.log('[V4.9 M10 Joint Browser Acceptance, v4.8.8 Compat & Safety Counterexamples GREEN]');
} finally {
  await srv?.close();
}
