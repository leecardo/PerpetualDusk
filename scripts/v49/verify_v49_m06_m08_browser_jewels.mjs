#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 (M04–M08) · Real Chromium Browser Verification for Jewel Box Layout,
 * DOM Budget (<=650), IME Composition, Keyboard Focus Trap, Cross-Page Selection & 1,000-Jewel Member Pagination
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import {
  buildFixed230JewelsV49,
  buildFixed1000SameGroupJewelsV49,
  launchIsolatedPerfBrowserV49,
} from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

async function seedHeroWith230Jewels(br, origin) {
  const page = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const jewels230 = buildFixed230JewelsV49();
  await page.evalJs(`(async (jewels) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('Wait timeout');
    };
    await wait(() => Boolean(document.getElementById('btnV41CreateFreshHero')));
    document.getElementById('inpV41HeroName').value = '浏览器宝珠验收';
    document.getElementById('selV41Domain').value = 'normal';
    document.getElementById('selV41MasteryId').value = '1A';
    document.getElementById('btnV41CreateFreshHero').click();
    await wait(() => PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '浏览器宝珠验收');
    const live = PerpetualDuskV41.session;
    Game.paused = true;
    if (live.hasPendingWrites()) await live.waitForPendingWrites();
    const claim = await live.commitIntent({ kind: 'claim_starter_provision', expectedRev: live.getSession().rev });
    if (!claim.ok) throw new Error('Starter claim failed: ' + claim.errorCode);
    const cur = live.getSession();
    live.session = { ...cur, wallet: { ...cur.wallet, gold: 5000, arcaneDust: 500, gems: { ...cur.wallet.gems, gem_ruby_g1: 7 }, jewels } };
    const res = await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: cur.rev, jewelUids: [jewels[0].jewelUid], locked: false });
    if (!res.ok) throw new Error('Seed commit failed: ' + res.errorCode);
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
  })(${JSON.stringify(jewels230)})`);
  await page.closeTab();
}

async function auditLayoutAndA11yOnViewport(br, origin, vp, minStatWidthPx) {
  const p = await br.openPage(`${origin}/`, vp);
  const res = await p.evalJs(`(async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end && (PerpetualDuskV41.session?.getSession?.()?.wallet?.jewels?.length ?? 0) !== 230) {
      await new Promise((r) => setTimeout(r, 40));
    }
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    Game.paused = false;
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    const runesTab = document.querySelector('[data-mat-subtab="runes"]');
    runesTab.focus();
    runesTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const gemsSelected = document.querySelector('[data-mat-subtab="gems"]').getAttribute('aria-selected') === 'true';
    const gemBadgeTxt = document.getElementById('matGemCountBadge')?.textContent ?? '';
    const jewelBadgeTxt = document.getElementById('matJewelCountBadge')?.textContent ?? '';
    document.querySelector('[data-mat-subtab="jewels"]').click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const grid = document.querySelector('[data-v48-jewel-grid]');
    const strip = document.getElementById('jewelDrawerStrip');
    const gridDescendants = grid ? grid.querySelectorAll('*').length : -1;
    const firstStat = grid?.querySelector('[data-v49-jewel-stats]');
    const statWidthPx = firstStat ? Math.round(firstStat.getBoundingClientRect().width) : 0;
    const docOverflowPx = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const hasLeakedUid = /m00_rare_230_|m00_facet_fire_0/.test(strip?.textContent ?? '');
    const inp = document.getElementById('inpInvJewelSearch');
    inp.focus();
    const pausedBeforeSpace = Game.paused;
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    const pausedAfterSpace = Game.paused;
    const matchEl = strip.querySelector('[data-v49-jewel-match-readout]');
    inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    inp.value = 'gong su';
    inp.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    const midImeMatchTxt = matchEl?.textContent ?? '';
    inp.value = '攻速';
    inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '攻速' }));
    const postImeMatchTxt = matchEl?.textContent ?? '';
    document.getElementById('btnClearInvJewelSearch').click();

    // Open two-step confirm dialog -> verify default Cancel focus, Tab trap, Esc close & focus restore
    const singleCard = Array.from(grid.querySelectorAll('[data-v48-jewel-group-count="1"]'))[1];
    const moreSummary = singleCard.querySelector('summary');
    singleCard.querySelector('details')?.setAttribute('open', '');
    const salvageBtn = singleCard.querySelector('[data-v48-salvage-jewel-uid]');
    salvageBtn.focus();
    salvageBtn.click();
    const defaultFocusId = document.activeElement?.id ?? '';
    const dialog = document.getElementById('v49JewelConfirmDialog');
    const dialogOverflowPx = dialog ? Math.max(0, dialog.scrollWidth - dialog.clientWidth) : 0;
    const submitBtn = document.getElementById('btnV49JewelConfirmSubmit');
    submitBtn.focus();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    const wrappedFocusId = document.activeElement?.id ?? '';
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const modalClosedOnEsc = document.getElementById('v49JewelConfirmModal').classList.contains('hidden');
    const activeAfterEsc = (document.activeElement?.tagName || '') + '#' + (document.activeElement?.id || '');
    const restoredToTrigger = document.activeElement === salvageBtn || document.activeElement === moreSummary;

    return {
      gemsSelected, gemBadgeTxt, jewelBadgeTxt, gridDescendants, statWidthPx, docOverflowPx, hasLeakedUid,
      pausedBeforeSpace, pausedAfterSpace, midImeMatchTxt, postImeMatchTxt,
      defaultFocusId, dialogOverflowPx, wrappedFocusId, modalClosedOnEsc, restoredToTrigger, activeAfterEsc,
    };
  })()`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();

  assert.equal(res.gemsSelected, true, 'ArrowRight from Runes tab must select Gems tab');
  assert.equal(res.gemBadgeTxt, '(7)');
  assert.equal(res.jewelBadgeTxt, '(230)');
  assert.ok(res.gridDescendants > 0 && res.gridDescendants <= 650, `Expected <=650 grid descendants, got ${res.gridDescendants}`);
  assert.ok(res.statWidthPx >= minStatWidthPx, `Expected statWidthPx >= ${minStatWidthPx} on ${vp.width}w, got ${res.statWidthPx}`);
  assert.equal(res.docOverflowPx, 0, `Horizontal overflow on ${vp.width}x${vp.height}: ${res.docOverflowPx}px`);
  assert.equal(res.hasLeakedUid, false, 'Internal jewelUid must never leak into visible text');
  assert.equal(res.pausedAfterSpace, res.pausedBeforeSpace, 'Space key in jewel search must not toggle battle pause');
  assert.doesNotMatch(res.midImeMatchTxt, /匹配 0 枚/, 'IME composition intermediate input must not filter list');
  assert.equal(res.postImeMatchTxt, '匹配 229 枚', 'compositionend with 攻速 must match 229 rare jewels');
  assert.equal(res.defaultFocusId, 'btnV49JewelConfirmCancel', 'Confirm dialog must focus Cancel by default');
  assert.equal(res.dialogOverflowPx, 0);
  assert.equal(res.wrappedFocusId, 'btnV49JewelConfirmCancel', 'Tab from last button must wrap within dialog');
  assert.equal(res.modalClosedOnEsc, true);
  assert.equal(res.restoredToTrigger, true, `Escape must restore focus to triggering button, got ${res.activeAfterEsc}`);
  return res;
}

async function auditBrowserSafetyRegressionsV49(br, origin) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800, dpr: 1 });
  const res = await p.evalJs(`(async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end && (PerpetualDuskV41.session?.getSession?.()?.wallet?.jewels?.length ?? 0) !== 230) {
      await new Promise((r) => setTimeout(r, 40));
    }
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="jewels"]').click();
    const strip = document.getElementById('jewelDrawerStrip');
    document.getElementById('btnToggleJewelBatchMode').click();
    strip.querySelector('[data-v49-toggle-select-jewel="m00_facet_fire_0"]').click();
    const r01BatchSalvageDisabled = strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').disabled;
    strip.querySelector('[data-v49-jewel-clear-selection]').click();
    strip.querySelector('[data-v49-toggle-select-jewel="m00_rare_230_003"]').click();
    strip.querySelector('[data-v49-batch-lock-selected="1"]').click();
    await new Promise((r) => setTimeout(r, 60));
    const chkLocked = document.getElementById('chkInvJewelOnlyLocked');
    chkLocked.checked = true;
    chkLocked.dispatchEvent(new Event('change', { bubbles: true }));
    strip.querySelector('[data-v49-jewel-select-page="1"]').click();
    strip.querySelector('[data-v49-batch-lock-selected="0"]').click();
    await new Promise((r) => setTimeout(r, 60));
    const r03PanelTxt = strip.querySelector('[data-v49-jewel-batch-panel]')?.textContent ?? '';
    const r03SalvageDisabled = strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').disabled;
    chkLocked.checked = false;
    chkLocked.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('[data-tab="battle"]').click();
    document.querySelector('[data-tab="inventory"]').click();
    const r05BatchExited = document.getElementById('btnToggleJewelBatchMode').getAttribute('aria-pressed') === 'false';
    return { r01BatchSalvageDisabled, r03PanelTxt, r03SalvageDisabled, r05BatchExited };
  })()`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
  assert.equal(res.r01BatchSalvageDisabled, true, 'V49-R01 browser: 1-item batch salvage of last facet must be disabled');
  assert.match(res.r03PanelTxt, /已明确选择\s*0\s*枚/, 'V49-R03 browser: unlock under onlyLocked must clear selection to 0');
  assert.equal(res.r03SalvageDisabled, true, 'V49-R03 browser: salvage must disable when selection drops out of filter');
  assert.equal(res.r05BatchExited, true, 'V49-R05 browser: leaving inventory main tab must exit batch mode');
}

async function audit1000SameGroupAndAltarPagination(br, origin) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const same1000 = buildFixed1000SameGroupJewelsV49();
  const res = await p.evalJs(`(async (same1000) => {
    const end = Date.now() + 10000;
    while (Date.now() < end && !PerpetualDuskV41.session?.getSession?.()) await new Promise((r) => setTimeout(r, 40));
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    Game.paused = true;

    // 1) Altar W05_JEWEL paginated cards without full <option> dump
    document.querySelector('[data-tab="workshop"]').click();
    const targetSel = document.getElementById('selV41WsTargetItem');
    if (targetSel.options.length > 1) {
      targetSel.value = targetSel.options[1].value;
      targetSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const craftSel = document.getElementById('selV41WsCraftId');
    craftSel.value = 'W05_JEWEL';
    craftSel.dispatchEvent(new Event('change', { bubbles: true }));
    const wsOptionCount = document.getElementById('selV41WsRuneOrJewelParam').options.length;
    const wsGroupCardsPage1 = document.querySelectorAll('[data-v49-ws-jewel-group]').length;

    // 2) 1,000 identical jewels in Inventory -> expanding group mounts only 20 rows & reaches #1000
    const live = PerpetualDuskV41.session;
    const cur = live.getSession();
    live.session = { ...cur, wallet: { ...cur.wallet, jewels: same1000 } };
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="jewels"]').click();
    renderAll();
    document.querySelector('[data-v49-toggle-group-expand]').click();
    const grid = document.querySelector('[data-v48-jewel-grid]');
    const expandedDescendants = grid.querySelectorAll('*').length;
    const visibleMemberRows = grid.querySelectorAll('[data-v49-group-member-index]').length;
    for (let i = 0; i < 49; i++) {
      grid.querySelectorAll('[data-v49-group-member-page]')[1].click();
    }
    const lastCopyVisible = Boolean(grid.querySelector('[data-v49-group-member-index="1000"]'));
    return { wsOptionCount, wsGroupCardsPage1, expandedDescendants, visibleMemberRows, lastCopyVisible };
  })(${JSON.stringify(same1000)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();

  assert.equal(res.wsOptionCount, 1, 'Altar W05_JEWEL must not build a full 228-option <select> list');
  assert.equal(res.wsGroupCardsPage1, 30, 'Altar W05_JEWEL must paginate at 30 group cards/page');
  assert.equal(res.visibleMemberRows, 20, '1,000-copy group expansion must segment at 20 member rows');
  assert.ok(res.expandedDescendants <= 650, `Expanded 1,000-copy group must stay <=650 nodes, got ${res.expandedDescendants}`);
  assert.equal(res.lastCopyVisible, true, '1,000th copy in same-attribute group must be reachable');
  return res;
}

const extOrigin = process.env.STATIC_DIST_ORIGIN;
const srv = extOrigin ? null : await startStaticDistServer(path.join(ROOT, 'dist'));
const origin = extOrigin || srv.origin;
const br = await launchIsolatedPerfBrowserV49();
try {
  await seedHeroWith230Jewels(br, origin);
  const desktop = await auditLayoutAndA11yOnViewport(br, origin, { width: 1280, height: 800, dpr: 1 }, 240);
  const mobile390 = await auditLayoutAndA11yOnViewport(br, origin, { width: 390, height: 844, dpr: 3, mobile: true }, 240);
  const narrow320 = await auditLayoutAndA11yOnViewport(br, origin, { width: 320, height: 640, dpr: 2, mobile: true }, 190);
  await auditBrowserSafetyRegressionsV49(br, origin);
  const stress = await audit1000SameGroupAndAltarPagination(br, origin);
  console.log('[V4.9 M06-M08 Browser Gate GREEN]', {
    desktopStatW: desktop.statWidthPx,
    mobile390StatW: mobile390.statWidthPx,
    narrow320StatW: narrow320.statWidthPx,
    gridDescendants: desktop.gridDescendants,
    stress,
  });
} finally {
  await br.close();
  await srv?.close();
}
