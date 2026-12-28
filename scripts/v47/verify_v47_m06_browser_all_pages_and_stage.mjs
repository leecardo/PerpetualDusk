#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M06 Real-Chromium 3-Viewport All-Page & Stage Gate
 * (`scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs`)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
import {
  getFreePort,
  launchChromiumCdp,
  removeBrowserProfile,
  startVitePreviewServer,
} from '../v41/cdp_browser_helper.mjs';
import {
  verify4BPostureSyncAndOfflineModalReadOnlyInBrowser,
  verifyLiveTacticsTelemetryInBrowser,
} from './m06OfflineAndTacticsBrowserHelpers.mjs';

const VIEWPORTS = [
  { label: 'desktop_1280x800', width: 1280, height: 800, mobile: false },
  { label: 'mobile_360x800', width: 360, height: 800, mobile: true },
  { label: 'mobile_390x844', width: 390, height: 844, mobile: true },
];

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

async function createHeroInTab(tab, heroName, masteryId, hardcore = false) {
  await tab.evalJs(`(async () => {
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    const domSel = document.getElementById('selV41Domain');
    if (inp) inp.value = ${JSON.stringify(heroName)};
    if (sel) {
      sel.value = ${JSON.stringify(masteryId)};
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (domSel) domSel.value = ${JSON.stringify(hardcore ? 'expert' : 'normal')};
    document.getElementById('btnV41CreateFreshHero')?.click();
  })()`);
  await tab.waitFor(
    `window.ChronicleRuntime?.hasActiveCharacter?.() && window.PerpetualDuskV41?.session?.getSession?.().build?.primaryMasteryId === ${JSON.stringify(masteryId)}`,
    12000,
  );
}

async function verifyViewportMasteriesAndPages(tab, vp) {
  const masteryCheck = await tab.evalJs(`(() => {
    const sel = document.getElementById('selV41MasteryId');
    const box = document.getElementById('newSlotMasteryPlaystyleBox');
    const seenNewSlot = [];
    for (const opt of Array.from(sel.options)) {
      sel.value = opt.value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const txt = (box?.textContent || '').trim();
      if (txt.length > 15 && box?.getAttribute('data-v47-newslot-mastery') === opt.value) seenNewSlot.push(opt.value);
    }
    const campIds = [];
    const classKeys = ['storm_sorcery','necrotic_artifice','horadric_arcanist','zealot_penitent','holy_crusader','shadow_assassin','valkyrie_ranger','primal_druid'];
    for (const ck of classKeys) {
      window.SanctuaryBuildAndCodex.campfirePri = ck;
      window.SanctuaryBuildAndCodex.campfireWizardStep = 1;
      window.SanctuaryBuildAndCodex.renderCampfireSelectorUI();
      document.querySelectorAll('#campfireStep1MasteryPlaystyleCard [data-v47-campfire-mastery-summary]').forEach((el) => {
        campIds.push(el.getAttribute('data-v47-campfire-mastery-summary'));
      });
    }
    return { newSlotCount: seenNewSlot.length, campUniqueCount: new Set(campIds).size };
  })()`);
  assert.equal(masteryCheck.newSlotCount, 21, `${vp.label}: #newSlotModal 21 masteries`);
  assert.equal(masteryCheck.campUniqueCount, 21, `${vp.label}: Campfire 21 masteries`);

  await createHeroInTab(tab, '疫毒行者', '2B', false);
  const uiAudit = await tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    sl.level = 20;
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    for (let i = 0; i < 6; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 4; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
    document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.click();
    await window.waitForV41SettlementDrainV4?.();
    await new Promise(r => setTimeout(r, 40));

    document.getElementById('btnHudOpenV41Panel')?.click();
    const v41States = Array.from(document.querySelectorAll('#v41ArchiveBoundaryBannerV47 [data-v47-archive-state]')).map(e => e.getAttribute('data-v47-archive-state'));
    document.getElementById('btnV41CloseArchiveOverlay')?.click();

    window.Stage8Runtime.openOfflineDispatchModal(0);
    const offReasons = Array.from(document.querySelectorAll('#offlineModalBody [data-v47-off-reason]')).map(e => e.getAttribute('data-v47-off-reason'));
    document.getElementById('btnCloseOfflineModal')?.click();

    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="details"]')?.click();
    window.renderAll?.();
    const treeText = document.getElementById('charSixGroupSourceTree')?.textContent || '';
    const hasExactFramesDetails = Boolean(document.querySelector('#charSixGroupSourceTree details[data-v47-exact-frames="1"]'));
    return { v41States, offReasons, treeText, hasExactFramesDetails };
  })()`);

  assert.deepEqual(uiAudit.v41States, ['import_overwrite', 'lease_readonly', 'crash_recovery', 'slot_delete', 'expert_permadeath']);
  assert.deepEqual(uiAudit.offReasons, ['unqualified', 'frozen', 'source_non_producing', 'rng_zero_drop']);
  assert.ok(uiAudit.treeText.includes('施法速度提高施毒和催化频率，不加快毒素跳伤'), `${vp.label}: speed-vs-DoT rule missing`);
  assert.ok(uiAudit.treeText.includes('2.4 秒') && !uiAudit.treeText.includes('有损毒爆'), `${vp.label}: tau 2.4s / no lossy wording`);
  assert.equal(uiAudit.hasExactFramesDetails, true);
}

async function verifyViewportStageRendering(tab, vp) {
  const stageAudit = await tab.evalJs(`(async () => {
    document.querySelector('[data-tab="battle"]')?.click();
    const sb = window.StageBridge;
    await sb.preloadNanoBananaAssets();
    const checkKeys = ['vfx_plague_seed', 'vfx_plague_mist', 'vfx_plague_catalysis', 'vfx_bleed_rend'];
    const hdLoaded = checkKeys.every(k => sb.imgCache.hd2d_vfx[k]?.img?.naturalWidth > 0);
    const fcLoaded = checkKeys.every(k => sb.imgCache.fc8_vfx[k]?.img?.naturalWidth > 0);
    const iconsLoaded = ['status_plague_stack', 'status_bleed_stack'].every(
      k => sb.imgCache.hd2d_icons[k]?.naturalWidth > 0 && sb.imgCache.fc8_icons[k]?.naturalWidth > 0
    );

    const sl = window.ChronicleRuntime.getActiveSlot();
    const d1 = sl.dagNodes.find(n => n.depth === 1);
    if (d1) window.ChronicleRuntime.advanceToDagNode(d1.nodeId, false);
    window.Game.paused = false;
    window.stepSingleTick();
    const liveW = window.ChronicleRuntime.v4Session?.getLiveWorld?.();
    if (liveW?.enemies?.length && window.Game.combat?.enemies?.length) {
      for (const e of window.Game.combat.enemies) { e.hp = 6000; e.maxHp = 6000; }
      for (const we of liveW.enemies) { we.life = 6000; we.maxLife = 6000; }
    }
    let sawEnemyDotHud = false;
    for (let i = 0; i < 65; i++) {
      window.stepSingleTick();
      const htmlNow = document.getElementById('enemiesContainer')?.innerHTML || '';
      if (htmlNow.includes('瘟毒 ×') && htmlNow.includes('剩余伤害量')) { sawEnemyDotHud = true; break; }
    }

    window.Game.combat.enemyStatusV42 = {
      ...(window.Game.combat.enemyStatusV42 || {}),
      pendingDeathEventsV46: [{ kind: 'fire_enchanted_burst', remainingFrames: 18, dueFrame: (window.Game.combat.tick || 0) + 18 }],
    };
    sb.applyThemeToDom('hd2d_diorama', false);
    sb.paintBattleCanvasNow?.(0.5);
    const emberHd = sb._lastEmberRingTelemetryV46?.drawnCount || 0;
    sb.applyThemeToDom('fc_8bit', false);
    sb.paintBattleCanvasNow?.(0.5);
    const emberFc = sb._lastEmberRingTelemetryV46?.drawnCount || 0;

    const savedMist = sb.imgCache.fc8_vfx.vfx_plague_mist;
    delete sb.imgCache.fc8_vfx.vfx_plague_mist;
    const beforeFb = sb.v47Feedback.lastTelemetry.fallbackDrawsCount;
    sb.paintBattleCanvasNow?.(0.5);
    const afterFb = sb.v47Feedback.lastTelemetry.fallbackDrawsCount;
    sb.imgCache.fc8_vfx.vfx_plague_mist = savedMist;

    sb.setLowFxMode(true, false);
    const lowFxAttr = document.documentElement.getAttribute('data-low-fx');
    sb.triggerImpactShake(5, 3);
    const shakeUnderLowFx = sb.impactShakeFrames;
    sb.setLowFxMode(false, false);

    return {
      hdLoaded, fcLoaded, iconsLoaded, emberHd, emberFc, fallbackTriggered: afterFb > beforeFb,
      maxPopsBounded: sb.pops.length <= (window.innerWidth < 768 ? 8 : 12),
      maxRingsPerTargetOk: sb.v47Feedback.catalysisRingsByTarget.size <= Math.max(1, window.Game.combat.enemies?.length || 1),
      lowFxAttr, shakeUnderLowFx, hasEnemyDotHud: sawEnemyDotHud,
    };
  })()`);

  assert.equal(stageAudit.hdLoaded && stageAudit.fcLoaded && stageAudit.iconsLoaded, true, `${vp.label}: sprites loaded`);
  assert.ok(stageAudit.emberHd >= 1 && stageAudit.emberFc >= 1, `${vp.label}: 1.0s ember warning ring`);
  assert.equal(stageAudit.fallbackTriggered, true, `${vp.label}: missing-sprite fallback`);
  assert.equal(stageAudit.maxPopsBounded && stageAudit.maxRingsPerTargetOk, true, `${vp.label}: bounded overlays`);
  assert.equal(stageAudit.lowFxAttr, '1', `${vp.label}: lowFxMode attr`);
  assert.equal(stageAudit.shakeUnderLowFx, 0, `${vp.label}: lowFxMode suppresses shake`);
  assert.equal(stageAudit.hasEnemyDotHud, true, `${vp.label}: live enemy DoT HUD`);
}

async function verifyViewportCodexInputFocus(tab, vp) {
  const focusRes = await tab.evalJs(`(() => {
    document.getElementById('btnTopOpenCodex')?.click();
    const topInp = document.getElementById('inpInGameCodexSearch');
    topInp?.focus();
    if (topInp) { topInp.value = '宿命崩解'; topInp.dispatchEvent(new Event('input', { bubbles: true })); }
    for (let i = 0; i < 6; i++) window.stepSingleTick();
    const topFocusKept = document.activeElement === topInp && topInp?.value === '宿命崩解';

    document.querySelector('[data-codex-tab="catalog_search"]')?.click();
    const kwInp = document.getElementById('inpV41CodexKeyword');
    kwInp?.focus();
    if (kwInp) { kwInp.value = '谜团'; kwInp.dispatchEvent(new Event('input', { bubbles: true })); }
    for (let i = 0; i < 6; i++) window.stepSingleTick();
    const catFocusKept = document.activeElement === kwInp && kwInp?.value === '谜团';

    document.querySelector('[data-tab="battle"]')?.click();
    window.renderAll?.();
    return {
      focusKept: topFocusKept && catFocusKept,
      docOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    };
  })()`);
  assert.equal(focusRes.focusKept, true, `${vp.label}: live-combat input focus stability`);
  assert.equal(focusRes.docOverflowPx, 0, `${vp.label}: zero horizontal overflow`);
}

async function verifyViewportPagesAndStage(webUrl, vp) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m06-${vp.width}x${vp.height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, vp);
    await tab.waitFor(READY_EXPR, 20000);
    await verifyViewportMasteriesAndPages(tab, vp);
    await verifyLiveTacticsTelemetryInBrowser(tab, '2B-L');
    await verifyViewportStageRendering(tab, vp);
    await verifyViewportCodexInputFocus(tab, vp);
    assert.equal(tab.pageErrors.length, 0, `${vp.label} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function verifyFullStashAndSameSlotAfterRealmFailure(tabA) {
  const fullStashRes = await tabA.evalJs(`(async () => {
    const v41 = window.PerpetualDuskV41.session;
    const sess = v41.getSession();
    const template = sess.inventory[0] || Object.values(sess.equippedBySlot).find(Boolean) || {
      itemUid: 'it_seed_0', baseId: 'v41_base_01_broadsword_norm', rarity: 'magic', ilvl: 10,
      qualityPct: 0, ethereal: false, corrupted: false, remainingFp: 20, maxSockets: 0, sockets: [], affixes: [],
    };
    const inv60 = Array.from({ length: 60 }, (_, i) => ({ ...template, itemUid: 'full_inv_' + i }));
    const st500 = Array.from({ length: 500 }, (_, i) => ({ ...template, itemUid: 'full_st_' + i }));
    const origGetSession = v41.getSession.bind(v41);
    v41.getSession = () => ({ ...origGetSession(), inventory: inv60, stash: st500 });
    try {
      window.ChronicleRuntime.unclaimedOfflineSeconds = 3600;
      window.Stage8Runtime.openOfflineDispatchModal(0);
      document.getElementById('btnClaimRealOffline')?.click();
      await new Promise(r => setTimeout(r, 150));
      const repHtml = document.querySelector('#offlineModalBody [data-v43-off-report]')?.innerHTML || '';
      const remSec = window.ChronicleRuntime.getUnclaimedOfflineSeconds();
      document.getElementById('btnCloseOfflineModal')?.click();
      window.ChronicleRuntime.unclaimedOfflineSeconds = 0;
      return { repHtml, remSec };
    } finally {
      v41.getSession = origGetSession;
    }
  })()`);
  assert.ok(fullStashRes.repHtml.includes('pending_full_stash') && fullStashRes.repHtml.includes('满仓待领'));
  assert.ok(!fullStashRes.repHtml.includes('已完整核销'));
  assert.equal(fullStashRes.remSec, 3600);

  const sameSlotRealmRes = await tabA.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const firstV41SlotId = window.PerpetualDuskV41.session.getSession().slotId;
    window.Stage7Runtime.activeSpecialEncounter = { runId: 'failed_realm_run_1', title: '红门崔斯特瑞姆', waveNumber: 1, totalWaves: 3 };
    const oldSlotId = cr.getActiveSlot().slotId;
    cr.handleSafeDeleteSlotClick(oldSlotId);
    await cr.handleSafeDeleteSlotClick(oldSlotId);
    return { firstV41SlotId, slotsAfterDel: cr.slots.length };
  })()`);
  assert.equal(sameSlotRealmRes.slotsAfterDel, 0);

  await createHeroInTab(tabA, '同槽继任者', '1A', false);
  const deploy = await tabA.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const newV41SlotId = window.PerpetualDuskV41.session.getSession().slotId;
    const specialCleared = window.Stage7Runtime.activeSpecialEncounter === null;
    const d1 = cr.getActiveSlot().dagNodes.find(n => n.depth === 1);
    cr.advanceToDagNode(d1.nodeId, false);
    for (let i = 0; i < 12; i++) window.stepSingleTick();
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
    await cr.flushToIdb(true);
    return {
      newV41SlotId, specialCleared, currentDepth: cr.getCurrentDagNode()?.depth,
      heroAlive: window.Game.combat.hero.hp > 0,
      enemiesSpawned: (window.Game.combat.enemies?.length || 0) > 0,
    };
  })()`);
  assert.equal(deploy.newV41SlotId, sameSlotRealmRes.firstV41SlotId);
  assert.equal(deploy.specialCleared && deploy.heroAlive && deploy.enemiesSpawned, true);
  assert.equal(deploy.currentDepth, 1);
}

async function verifyDualTabAndReload(browser, tabA, webUrl) {
  const tabB = await browser.openTab(webUrl, VIEWPORTS[0]);
  await tabB.waitFor(
    `(() => { const s = window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.(); return s && s.phase === 'STANDBY' && s.subState === 'standby' && s.knownOwnerId ? s : null; })()`,
    15000,
  );
  await tabB.evalJs(`document.getElementById('btnTabLeaseTakeover')?.click()`);
  await tabB.waitFor(READY_EXPR, 20000);
  await tabA.waitFor(
    `window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'SUSPENDED'`,
    15000,
  );
  await tabA.close();

  await tabB.evalJs(`(async () => {
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
    await window.ChronicleRuntime.flushToIdb(true);
  })()`);
  const dummyTab = await browser.openTab('about:blank', VIEWPORTS[0]);
  await tabB.close();
  const tabC = await browser.openTab(webUrl, VIEWPORTS[0]);
  await dummyTab.close();
  await tabC.waitFor(READY_EXPR, 20000);
  const reloadedHero = await tabC.evalJs(`window.PerpetualDuskV41.session.getSession().heroMeta.heroName`);
  assert.equal(reloadedHero, '同槽继任者');
  assert.equal(tabC.pageErrors.length, 0);
  await tabC.close();
}

async function verifySinglefileSpritesAndIcons(singlefileUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m06-singlefile-'));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tabSf = await browser.openTab(singlefileUrl, VIEWPORTS[0]);
    await tabSf.waitFor(READY_EXPR, 20000);
    const sfSpritesOk = await tabSf.evalJs(`(async () => {
      const sb = window.StageBridge;
      await sb.preloadNanoBananaAssets();
      const vfxOk = ['vfx_plague_seed', 'vfx_plague_mist', 'vfx_plague_catalysis', 'vfx_bleed_rend'].every(
        k => String(sb.nanoBananaRaw.hd2d_vfx[k]?.uri || '').startsWith('data:image/webp;base64,') &&
             String(sb.nanoBananaRaw.fc8_vfx[k]?.uri || '').startsWith('data:image/webp;base64,')
      );
      const iconsOk = ['status_plague_stack', 'status_bleed_stack'].every(
        k => String(sb.nanoBananaRaw.hd2d_icons[k]?.uri || '').startsWith('data:image/webp;base64,') &&
             String(sb.nanoBananaRaw.fc8_icons[k]?.uri || '').startsWith('data:image/webp;base64,')
      );
      return vfxOk && iconsOk;
    })()`);
    assert.equal(sfSpritesOk, true);
    assert.equal(tabSf.pageErrors.length, 0);
    await tabSf.close();
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function verifyLifecycleSuite(webUrl, singlefileUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m06-lifecycle-'));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tabA = await browser.openTab(webUrl, VIEWPORTS[0]);
    await tabA.waitFor(READY_EXPR, 20000);
    await createHeroInTab(tabA, '初战先驱', '4B', false);
    const tabAfterModal = await verify4BPostureSyncAndOfflineModalReadOnlyInBrowser(browser, tabA, webUrl, VIEWPORTS[0], READY_EXPR);
    await verifyFullStashAndSameSlotAfterRealmFailure(tabAfterModal);
    await verifyLiveTacticsTelemetryInBrowser(tabAfterModal, null);
    await verifyDualTabAndReload(browser, tabAfterModal, webUrl);
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
  await verifySinglefileSpritesAndIcons(singlefileUrl);
}

async function main() {
  const externalOrigin = process.env.STATIC_DIST_ORIGIN || '';
  let previewWeb = null;
  let webUrl = externalOrigin ? `${externalOrigin}/` : '';
  if (!webUrl) {
    const portWeb = await getFreePort();
    previewWeb = await startVitePreviewServer(ROOT, portWeb);
    webUrl = previewWeb.url;
  }
  const singlefileUrl = pathToFileURL(path.join(ROOT, 'dist-singlefile', 'index.html')).href;
  try {
    for (const vp of VIEWPORTS) await verifyViewportPagesAndStage(webUrl, vp);
    await verifyLifecycleSuite(webUrl, singlefileUrl);
    console.log('[V4.7 M06 Browser Gate GREEN] 3-viewport pages, HD2D/FC8/singlefile FX01..04 & UI01..02, dual-tab takeover, reload, full-stash pending & post-realm-fail same-slot deployment verified.');
  } finally {
    if (previewWeb) await previewWeb.close();
  }
}

main().catch((err) => {
  console.error('[V4.7 M06 Browser Gate FAILED]', err);
  process.exit(1);
});
