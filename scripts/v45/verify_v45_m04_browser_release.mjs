#!/usr/bin/env node
/**
 * PerpetualDusk V4.5 · M04-02 / M04-03 Real Chromium Release Acceptance Suite
 * Verifies:
 *  1. Standard Web (`dist/`) & Single-File (`dist-singlefile/index.html`) boot -> create -> save -> cold reopen smoke.
 *  2. Same-origin dual-tab lease handover: A owns -> B takes over -> B commits -> A attempts stale writes -> cold reopen C sees ONLY B's authoritative state.
 *  3. Narrow viewports (360x800 and 390x844 CSS px): defeat resist prep, altar gem socket, cross-page retry origin, grail hunt cancel, and batch inventory move.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import {
  getFreePort,
  launchChromiumCdp,
  removeBrowserProfile,
  startVitePreviewServer,
} from '../v41/cdp_browser_helper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const SINGLEFILE_INDEX = path.join(ROOT, 'dist-singlefile', 'index.html');

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

function assertElementVisibleAndClickableExpr(selector) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return { ok: false, reason: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width >= 20 && r.height >= 20;
    const inHoriz = r.left >= -2 && r.right <= window.innerWidth + 2;
    return {
      ok: visible && inHoriz && !el.disabled,
      width: Math.round(r.width), height: Math.round(r.height),
      left: Math.round(r.left), right: Math.round(r.right),
      innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
      disabled: Boolean(el.disabled),
    };
  })()`;
}

async function createHeroViaUi(tab, heroName, masteryId = '4A') {
  await tab.evalJs(`(async () => {
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    const btn = document.getElementById('btnV41CreateFreshHero');
    if (inp) inp.value = ${JSON.stringify(heroName)};
    if (sel) sel.value = ${JSON.stringify(masteryId)};
    if (btn) btn.click();
  })()`);
  await tab.waitFor(`(() => {
    const s = window.PerpetualDuskV41?.session?.getSession?.();
    return Boolean(s && s.heroMeta?.heroName === ${JSON.stringify(heroName)} && window.ChronicleRuntime.getActiveSlot()?._v41SlotId === s.slotId);
  })()`, 15000);
  await tab.evalJs(`(async () => {
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
    await window.ChronicleRuntime.waitForPendingHostSaves?.();
    await window.ChronicleRuntime.flushToIdb(true);
  })()`);
}

async function verifyArtifactSmoke(url, label) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v45-m04-smoke-${label}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab1 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
    await tab1.waitFor(READY_EXPR, 20000);
    const versionText = await tab1.evalJs('String(window.APP_RELEASE_VERSION || document.body.textContent || "")');
    const expectedVer = resolvePackageVersionMeta(ROOT).rawVersion;
    assert.ok(versionText.includes(expectedVer), `${label}: expected version ${expectedVer} in runtime/DOM`);
    const heroName = `封版冒烟_${label}`;
    await createHeroViaUi(tab1, heroName, '4A');
    const before = await tab1.evalJs(`(async () => {
      const live = window.PerpetualDuskV41.session;
      const res = await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev,
        claimId: live.getSession().claimWatermark + 1, areaLevel: 12,
        goldGain: 777, dustGain: 15, shardGain: 3, emberGain: 0, rollEquipmentDrop: false,
      });
      if (!res.ok) throw new Error('smoke commit failed: ' + JSON.stringify(res));
      await window.ChronicleRuntime.flushToIdb(true);
      const s = live.getSession();
      const cap = window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().capabilityMode;
      return { heroName: s.heroMeta.heroName, rev: s.rev, gold: s.wallet.gold, capabilityMode: cap };
    })()`);
    assert.equal(tab1.pageErrors.length, 0, `${label} tab1 pageErrors: ${tab1.pageErrors.join('; ')}`);
    await tab1.close();

    const tab2 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
    await tab2.waitFor(READY_EXPR, 20000);
    const after = await tab2.evalJs(`(() => {
      const s = window.PerpetualDuskV41.session.getSession();
      return { heroName: s.heroMeta.heroName, rev: s.rev, gold: s.wallet.gold, activeSlot: window.ChronicleRuntime.activeSlotId };
    })()`);
    assert.equal(after.heroName, heroName, `${label}: reopened heroName mismatch`);
    assert.equal(after.rev, before.rev, `${label}: reopened rev mismatch`);
    assert.equal(after.gold, before.gold, `${label}: reopened gold mismatch`);
    assert.equal(tab2.pageErrors.length, 0, `${label} tab2 pageErrors: ${tab2.pageErrors.join('; ')}`);
    await tab2.close();
    return { label, browser: browser.version.product, capabilityMode: before.capabilityMode, rev: after.rev, gold: after.gold };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function verifyDualTabAuthoritativeHandover(previewUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v45-m04-dualtab-'));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tabA = await browser.openTab(previewUrl, { width: 1280, height: 800, mobile: false });
    await tabA.waitFor(READY_EXPR, 20000);
    await createHeroViaUi(tabA, '双标签权威先驱', '4A');
    const aCommit = await tabA.evalJs(`(async () => {
      const live = window.PerpetualDuskV41.session;
      const r = await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev,
        claimId: live.getSession().claimWatermark + 1, areaLevel: 15,
        goldGain: 500, dustGain: 10, shardGain: 2, emberGain: 0, rollEquipmentDrop: false,
      });
      if (!r.ok) throw new Error('Tab A commit failed');
      await window.ChronicleRuntime.flushToIdb(true);
      return { rev: live.getSession().rev, gold: live.getSession().wallet.gold };
    })()`);

    const tabB = await browser.openTab(previewUrl, { width: 1280, height: 800, mobile: false });
    await tabB.waitFor(`(() => {
      const s = window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.();
      return Boolean(s && s.phase === 'STANDBY' && s.subState === 'standby' && s.knownOwnerId && document.getElementById('btnTabLeaseTakeover'));
    })()`, 15000);
    await tabB.evalJs(`document.getElementById('btnTabLeaseTakeover')?.click()`);
    await tabB.waitFor(READY_EXPR, 20000);
    await tabA.waitFor(`window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase === 'SUSPENDED'`, 15000);

    const bCommit = await tabB.evalJs(`(async () => {
      window.Game.paused = true;
      const live = window.PerpetualDuskV41.session;
      const r = await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev,
        claimId: live.getSession().claimWatermark + 1, areaLevel: 15,
        goldGain: 1234, dustGain: 20, shardGain: 5, emberGain: 0, rollEquipmentDrop: false,
      });
      if (!r.ok) throw new Error('Tab B commit failed: ' + JSON.stringify(r));
      await window.ChronicleRuntime.flushToIdb(true);
      return { rev: live.getSession().rev, gold: live.getSession().wallet.gold };
    })()`);
    assert.equal(bCommit.rev, aCommit.rev + 1);
    assert.equal(bCommit.gold, aCommit.gold + 1234);

    // Bring suspended Tab A to front and attempt unauthorized writes (host + V4.1)
    await tabA.bringToFront();
    const staleAttempt = await tabA.evalJs(`(async () => {
      const hostOk = await window.ChronicleRuntime.flushToIdb(true);
      const live = window.PerpetualDuskV41.session;
      const v41Res = await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev,
        claimId: live.getSession().claimWatermark + 1, areaLevel: 15,
        goldGain: 99999, dustGain: 0, shardGain: 0, emberGain: 0, rollEquipmentDrop: false,
      });
      return { phase: window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().phase, timerId: window.Game.timerId, hostOk, v41Ok: v41Res.ok, v41Status: v41Res.status };
    })()`);
    assert.deepEqual(staleAttempt, { phase: 'SUSPENDED', timerId: null, hostOk: false, v41Ok: false, v41Status: 'LEASE_CONTENTION' });
    assert.equal(tabA.pageErrors.length + tabB.pageErrors.length, 0);
    await tabA.close();
    await tabB.close();

    // Cold reopen Tab C -> verify ONLY Tab B's authoritative state persisted
    const tabC = await browser.openTab(previewUrl, { width: 1280, height: 800, mobile: false });
    await tabC.waitFor(READY_EXPR, 20000);
    const cold = await tabC.evalJs(`(() => {
      const s = window.PerpetualDuskV41.session.getSession();
      return { heroName: s.heroMeta.heroName, rev: s.rev, gold: s.wallet.gold };
    })()`);
    assert.equal(cold.heroName, '双标签权威先驱');
    assert.equal(cold.rev, bCommit.rev);
    assert.equal(cold.gold, bCommit.gold);
    assert.equal(tabC.pageErrors.length, 0);
    await tabC.close();
    return { browser: browser.version.product, aRev: aCommit.rev, bRev: bCommit.rev, coldRev: cold.rev, coldGold: cold.gold };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function seedNarrowViewportScenario(tab) {
  return tab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const sl = cr.getActiveSlot();
    const live = window.PerpetualDuskV41.session;
    // Fund gold + earn grade-1 (reqLevel 1) gems of every color via production settle_wave_loot_v41 intents
    const colors = ['ruby', 'sapphire', 'topaz', 'emerald', 'amethyst', 'bonestone'];
    for (let i = 0; i < 160; i++) {
      const s = live.getSession();
      const gems = s.wallet.gems || {};
      const allColorsOwned = colors.every((c) => (gems['gem_' + c + '_g1'] || 0) > 0);
      if (i > 0 && allColorsOwned && s.wallet.gold >= 10000) break;
      const r = await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: s.rev, claimId: s.claimWatermark + 1,
        areaLevel: 5, goldGain: i === 0 ? 50000 : 100, dustGain: 10, shardGain: 2, emberGain: 0,
        rollEquipmentDrop: false, rollMaterialDrop: true,
      });
      if (!r.ok) throw new Error('fund/gem roll failed: ' + JSON.stringify(r));
    }
    const rBuy1 = await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 1,
    });
    if (!rBuy1.ok) throw new Error('buy armor failed: ' + JSON.stringify(rBuy1));
    const armorUid = live.getSession().inventory.at(-1).itemUid;
    const rEq = await live.commitIntent({
      kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: armorUid, targetSlot: 'bodyArmor',
    });
    if (!rEq.ok) throw new Error('equip armor failed: ' + JSON.stringify(rEq));
    for (let i = 0; i < 2; i++) {
      const rB = await live.commitIntent({
        kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_27_gloves_norm', guaranteedOpenSockets: 0,
      });
      if (!rB.ok) throw new Error('buy bag gloves failed');
    }
    // Seed 2/3 pieces of 1A nightmare set via production sync_host_meta_v41 so the real 1-missing Grail hunt bar renders
    const sGrail = live.getSession();
    const rGrail = await live.commitIntent({
      kind: 'sync_host_meta_v41', expectedRev: sGrail.rev,
      sharedGrail: {
        ...sGrail.grail,
        discoveredCatalogIds: Array.from(new Set([...(sGrail.grail.discoveredCatalogIds || []), 'v41_set_1A_helm', 'v41_set_1A_gloves'])),
      },
    });
    if (!rGrail.ok) throw new Error('grail seed failed: ' + JSON.stringify(rGrail));
    // Place hero on combat node and trigger real fire defeat so defeat card + cross-page retry bar appear
    sl.unlockedDifficulties = ['normal', 'nightmare'];
    sl.unlockedWaypointActs = [1, 2, 3];
    sl.unlockedActsByDiff = { normal: [1, 2, 3], nightmare: [1, 2, 3], hell: [] };
    sl.difficulty = 'normal';
    sl.expeditionStreak = 4;
    const combatNode = sl.dagNodes.find((n) => (n.depth || 0) >= 1) || sl.dagNodes[1];
    sl.currentNodeId = combatNode.nodeId;
    sl.battleTrackMode = 'expedition';
    cr.syncDagToLegacyMapNodes();
    cr.settleDefeat('深渊炽炎督军', { id: 'e_fire', name: '深渊炽炎督军', affixes: ['fire_enchanted'] });
    await window.waitForV41SettlementDrainV4?.();
    await cr.flushToIdb(true);
    window.renderAll?.();
    return { originNodeId: combatNode.nodeId, rev: live.getSession().rev, bagCount: live.getSession().inventory.length };
  })()`);
}

async function verifyNarrowDefeatAndAltarFlows(tab, seeded, width, height) {
  // 1. Defeat resist prep: button visible & clickable -> inventory + defeat prep banner + no overflow
  await tab.waitFor(`Boolean(document.querySelector('[data-v44-defeat-act="filter_inv_res"]'))`, 10000);
  const prepBtnCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('[data-v44-defeat-act="filter_inv_res"]'));
  assert.equal(prepBtnCheck.ok, true, `${width}x${height} filter_inv_res not clickable: ${JSON.stringify(prepBtnCheck)}`);
  assert.ok(prepBtnCheck.scrollWidth <= width + 2, `${width}x${height} horizontal overflow on battle: ${prepBtnCheck.scrollWidth}`);
  await tab.evalJs(`document.querySelector('[data-v44-defeat-act="filter_inv_res"]').click()`);
  await tab.waitFor(`window.Game.activeTab === 'inventory' && !document.getElementById('v44InvDefeatPrepBanner')?.classList.contains('hidden')`, 10000);

  // 2. Defeat gem socket: return to review -> click goto_altar_gem -> commit once -> rev +1 exactly
  await tab.evalJs(`document.querySelector('[data-v44-defeat-act="goto_battle_review"]').click()`);
  await tab.waitFor(`Boolean(document.querySelector('[data-v44-defeat-act="goto_altar_gem"]'))`, 10000);
  const gemBtnCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('[data-v44-defeat-act="goto_altar_gem"]'));
  assert.equal(gemBtnCheck.ok, true, `${width}x${height} goto_altar_gem not clickable`);
  await tab.evalJs(`document.querySelector('[data-v44-defeat-act="goto_altar_gem"]').click()`);
  await tab.waitFor(`window.Game.activeTab === 'workshop' && document.getElementById('selV41WsCraftId')?.value === 'W05_GEM'`, 10000);
  const revBeforeGem = await tab.evalJs('window.PerpetualDuskV41.session.getSession().rev');
  const wsCommitCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('#btnV41WsCommitCraft'));
  assert.equal(wsCommitCheck.ok, true, `${width}x${height} #btnV41WsCommitCraft not clickable: ${JSON.stringify(wsCommitCheck)}`);
  await tab.evalJs(`document.getElementById('btnV41WsCommitCraft').click()`);
  await tab.waitFor(`window.PerpetualDuskV41.session.getSession().rev === ${revBeforeGem + 1}`, 10000);
  const revAfterGem = await tab.evalJs('window.PerpetualDuskV41.session.getSession().rev');
  assert.equal(revAfterGem, revBeforeGem + 1, `${width}x${height} gem socket single click must commit exactly once`);

  // 3. Cross-page return & retry origin: visible & clickable -> returns to battle on origin node, hides bar
  const retryCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('#v44CrossPageDefeatRetryBar [data-v44-defeat-act="retry_origin"]'));
  assert.equal(retryCheck.ok, true, `${width}x${height} cross-page retry button not clickable`);
  await tab.evalJs(`document.querySelector('#v44CrossPageDefeatRetryBar [data-v44-defeat-act="retry_origin"]').click()`);
  await tab.waitFor(`window.Game.activeTab === 'battle' && window.ChronicleRuntime.getActiveSlot().currentNodeId === ${JSON.stringify(seeded.originNodeId)}`, 10000);
  const barHidden = await tab.evalJs(`document.getElementById('v44CrossPageDefeatRetryBar').classList.contains('hidden')`);
  assert.equal(barHidden, true, `${width}x${height} retry bar must hide after retry`);
}

async function verifyNarrowGrailAndBatchFlows(tab, seeded, width, height) {
  // 4. Grail cross-difficulty hunt cancel: modal opens -> cancel exits cleanly -> difficulty/streak/node unchanged
  await tab.evalJs(`(() => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    sl.difficulty = 'normal';
    sl.expeditionStreak = 6;
    const btn = document.querySelector('[data-tab="grail"]');
    if (btn) btn.click();
  })()`);
  await tab.waitFor(`window.Game.activeTab === 'grail' && Boolean(document.querySelector('[data-v44-grail-hunt-wp]'))`, 10000);
  const huntBtnCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('[data-v44-grail-hunt-wp]'));
  assert.equal(huntBtnCheck.ok, true, `${width}x${height} grail hunt button not clickable: ${JSON.stringify(huntBtnCheck)}`);
  await tab.evalJs(`document.querySelector('[data-v44-grail-hunt-wp]').click()`);
  await tab.waitFor(`Boolean(document.getElementById('v44GrailDiffConfirmDialog'))`, 10000);
  const cancelCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('[data-v44-grail-confirm-cancel]'));
  assert.equal(cancelCheck.ok, true, `${width}x${height} grail cancel button not clickable`);
  await tab.evalJs(`document.querySelector('[data-v44-grail-confirm-cancel]').click()`);
  await tab.waitFor(`!document.getElementById('v44GrailDiffConfirmDialog')`, 10000);
  const afterCancel = await tab.evalJs(`(() => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    return { difficulty: sl.difficulty, streak: sl.expeditionStreak, nodeId: sl.currentNodeId };
  })()`);
  assert.equal(afterCancel.difficulty, 'normal', `${width}x${height} cancel must not change difficulty`);
  assert.equal(afterCancel.streak, 6, `${width}x${height} cancel must not change expeditionStreak`);
  assert.equal(afterCancel.nodeId, seeded.originNodeId, `${width}x${height} cancel must not change currentNodeId`);

  // 5. Batch inventory move (bag -> stash) with single click + UID uniqueness
  await tab.evalJs(`document.querySelector('[data-tab="inventory"]').click()`);
  await tab.waitFor(`window.Game.activeTab === 'inventory'`, 10000);
  const batchBefore = await tab.evalJs(`(() => {
    const s = window.PerpetualDuskV41.session.getSession();
    return { bag: s.inventory.length, stash: (s.stash || []).length, rev: s.rev };
  })()`);
  assert.ok(batchBefore.bag >= 2, `${width}x${height} expected >=2 bag items for batch move`);
  await tab.evalJs(`(() => {
    const v = document.getElementById('view-inventory');
    if (v) v.removeAttribute('data-mob-equip-mode');
    document.querySelector('[data-v44-exit-defeat-prep]')?.click();
    document.querySelector('[data-inv-pane="bag"]')?.click();
    document.getElementById('btnToggleInvMultiSelect')?.click();
  })()`);
  await tab.waitFor(`Boolean(document.getElementById('btnV41MultiSelectPage'))`, 10000);
  await tab.evalJs(`document.getElementById('btnV41MultiSelectPage').click()`);
  await tab.waitFor(`Boolean(document.getElementById('btnV41MultiMoveContainer') && !document.getElementById('btnV41MultiMoveContainer').disabled)`, 10000);
  const moveBtnCheck = await tab.evalJs(assertElementVisibleAndClickableExpr('#btnV41MultiMoveContainer'));
  assert.equal(moveBtnCheck.ok, true, `${width}x${height} batch move button not clickable: ${JSON.stringify(moveBtnCheck)}`);
  await tab.evalJs(`document.getElementById('btnV41MultiMoveContainer').click()`);
  await tab.waitFor(`window.PerpetualDuskV41.session.getSession().inventory.length === 0`, 10000);
  const batchAfter = await tab.evalJs(`(() => {
    const s = window.PerpetualDuskV41.session.getSession();
    const stash = s.stash || [];
    const uids = [...s.inventory, ...stash, ...Object.values(s.equippedBySlot).filter(Boolean)].map((x) => x.itemUid);
    return {
      bag: s.inventory.length, stash: stash.length, rev: s.rev,
      uniqueUids: new Set(uids).size, totalUids: uids.length,
      scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    };
  })()`);
  assert.equal(batchAfter.stash, batchBefore.stash + batchBefore.bag);
  assert.equal(batchAfter.uniqueUids, batchAfter.totalUids);
  assert.ok(batchAfter.scrollWidth <= width + 2, `${width}x${height} horizontal overflow on inventory: ${batchAfter.scrollWidth}`);
  return { movedBag: batchBefore.bag, finalRev: batchAfter.rev };
}

async function verifyNarrowViewportFlows(previewUrl, width, height) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v45-m04-vp-${width}x${height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(previewUrl, { width, height, mobile: true });
    await tab.waitFor(READY_EXPR, 20000);
    await createHeroViaUi(tab, `窄屏_${width}`, '4A');
    const seeded = await seedNarrowViewportScenario(tab);
    await verifyNarrowDefeatAndAltarFlows(tab, seeded, width, height);
    const batch = await verifyNarrowGrailAndBatchFlows(tab, seeded, width, height);
    assert.equal(tab.pageErrors.length, 0, `${width}x${height} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return { viewport: `${width}x${height}`, browser: browser.version.product, ...batch };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function main() {
  assert.ok(fs.existsSync(DIST_INDEX), `Missing ${DIST_INDEX}; run npm run build first`);
  assert.ok(fs.existsSync(SINGLEFILE_INDEX), `Missing ${SINGLEFILE_INDEX}; run npm run build:singlefile first`);
  const port = await getFreePort();
  const preview = await startVitePreviewServer(ROOT, port);
  try {
    const stdSmoke = await verifyArtifactSmoke(preview.url, 'standard');
    const singleSmoke = await verifyArtifactSmoke(pathToFileURL(SINGLEFILE_INDEX).href, 'singlefile');
    const dualTab = await verifyDualTabAuthoritativeHandover(preview.url);
    const vp360 = await verifyNarrowViewportFlows(preview.url, 360, 800);
    const vp390 = await verifyNarrowViewportFlows(preview.url, 390, 844);
    const summary = { ok: true, stdSmoke, singleSmoke, dualTab, viewports: [vp360, vp390] };
    if (process.argv.includes('--json')) console.log(JSON.stringify(summary, null, 2));
    else console.log(`[V45-M04 Browser Release GREEN] ${stdSmoke.browser} | std+singlefile smoke, dual-tab handover, 360x800 & 390x844 flows passed`);
  } finally {
    preview.close();
  }
}

main().catch((err) => {
  console.error('[V45-M04 Browser Release FAILED]', err);
  process.exit(1);
});
