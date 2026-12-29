import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const TABS = ['battle', 'character', 'inventory', 'workshop', 'grail', 'codex'];
const VIEWPORTS = [
  { name: 'mobile_360', width: 360, height: 800, mobile: true },
  { name: 'mobile_390', width: 390, height: 844, mobile: true },
  { name: 'mobile_430', width: 430, height: 932, mobile: true },
  { name: 'desktop_1280', width: 1280, height: 800, mobile: false },
];

async function checkAllTabsOverflow(browser, url, vp) {
  const tab = await browser.openTab(url, vp);
  await tab.waitFor(`window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === 'ACTIVE'`);
  await tab.evalJs(`if (!ChronicleRuntime.hasActiveCharacter()) { inpV41HeroName.value = 'R12Hero'; btnV41CreateFreshHero.click(); }`);
  await tab.waitFor(`ChronicleRuntime.hasActiveCharacter()`);
  const overflows = await tab.evalJs(`(async () => {
    Game.paused = true;
    const out = {};
    for (const t of ${JSON.stringify(TABS)}) {
      document.querySelector('[data-tab="' + t + '"]')?.click();
      renderAll();
      await new Promise((r) => setTimeout(r, 40));
      out[t] = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    }
    return out;
  })()`);
  for (const t of TABS) {
    assert.ok(overflows[t] <= 1, `${vp.name}.${t} horizontal overflow: ${overflows[t]}px`);
  }
  assert.deepEqual(tab.pageErrors, []);
  await tab.close();
  return overflows;
}

async function checkMobileInventoryLogEscAndWorkshop(browser, url) {
  const tab = await browser.openTab(url, { width: 390, height: 844, mobile: true });
  await tab.waitFor(`window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === 'ACTIVE'`);
  await tab.evalJs(`if (!ChronicleRuntime.hasActiveCharacter()) { inpV41HeroName.value = 'R12UX'; btnV41CreateFreshHero.click(); }`);
  await tab.waitFor(`ChronicleRuntime.hasActiveCharacter()`);

  const invAndEsc = await exerciseInventoryAndLog(tab);
  checkMobileResult(invAndEsc);
  assert.deepEqual(tab.pageErrors, []);
  await tab.close();
  return invAndEsc;
}

function exerciseInventoryAndLog(tab) {
  return tab.evalJs(`(async () => {
    Game.paused = true;
    await waitForV41SettlementDrainV4();
    const live = PerpetualDuskV41.session;
    const s0 = live.getSession();
    await live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
      areaLevel: 65, goldGain: 30000, dustGain: 100, shardGain: 10, emberGain: 0, rollEquipmentDrop: false });
    for (let i = 0; i < 4; i++) {
      await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_27_gloves_norm', guaranteedOpenSockets: 0 });
    }
    document.querySelector('[data-tab="inventory"]').click();
    renderAll();
    const grid = document.getElementById('inventoryItemsGrid');
    const cards = () => [...grid.querySelectorAll('.pd-inv-item-card')];
    const total = cards().length;
    btnToggleInvMultiSelect.click();
    cards()[0].click();
    const afterOne = document.querySelectorAll('.pd-inv-item-card input:checked').length;
    document.getElementById('btnV41MultiInvertPage').click();
    const afterInvert = document.querySelectorAll('.pd-inv-item-card input:checked').length;
    document.getElementById('btnV41MultiClearSelection').click();
    const afterClear = document.querySelectorAll('.pd-inv-item-card input:checked').length;

    // Test Esc modal dismissal & focus restore on invRulesSheetModal
    const rulesBtn = document.getElementById('btnOpenInvRulesModal');
    rulesBtn.click();
    const rulesOpen = !document.getElementById('invRulesSheetModal').classList.contains('hidden');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const rulesClosed = document.getElementById('invRulesSheetModal').classList.contains('hidden');
    const focusRestored = document.activeElement === rulesBtn;
    const confirmOnce = async (button) => {
      const rev = live.getSession().rev;
      if (button.disabled) throw new Error('unexpected disabled: ' + button.id);
      button.click();
      if (!button.disabled) throw new Error('not locked: ' + button.id);
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await live.waitForPendingWrites();
      await new Promise(r => setTimeout(r, 20));
      if (button.disabled || live.getSession().rev !== rev + 1) throw new Error('bad commit: ' + button.id);
    };
    cards()[0].click();
    btnV41MultiSalvagePreview.click();
    await confirmOnce(btnConfirmInvBatchCommit);
    await live.commitIntent({ kind: 'deposit_stash_v41', expectedRev: live.getSession().rev, itemUids: [live.getSession().inventory[0].itemUid] });
    document.querySelector('#view-inventory [data-inv-pane="stash"]').click();
    btnOpenInvBatchMenu.click();
    document.querySelector('[data-v41-batch-op="clear_stash_modal"]').click();
    await confirmOnce(btnConfirmClearStash);
    if (live.getSession().stash.length) throw new Error('stash not cleared');

    // Test battle combatLogList preserves manual scroll position when new log prepends
    document.querySelector('[data-tab="battle"]').click();
    renderAll();
    const bToggle = document.getElementById('btnToggleBattleDetailsDrawer');
    const bDrawer = document.getElementById('battleDetailsDrawer');
    if (bDrawer?.classList.contains('hidden') && bToggle) bToggle.click();
    document.querySelector('[data-mob-bdet-tab="logs"]').click();
    const logBox = document.getElementById('combatLogList');
    const logs = Game.combat.logs;
    logs.length = 0;
    for (let i = 0; i < 40; i++) logs.unshift({ sec: i, msg: 'R12 历史战报 #' + i, cls: 'text-stone-300' });
    renderCombatLogs();
    logBox.style.overflowAnchor = 'none';
    logBox.scrollTop = 60;
    const beforeScroll = logBox.scrollTop;
    const anchor = logBox.children[5], top = anchor.getBoundingClientRect().top;
    logs.unshift({ sec: 99, msg: 'R12 新战报插入不应拉回顶部'.repeat(5), cls: 'text-amber-300' });
    logs.pop();
    renderCombatLogs();
    const afterScroll = logBox.scrollTop, drift = anchor.getBoundingClientRect().top - top;
    return { total, afterOne, afterInvert, afterClear, rulesOpen, rulesClosed, focusRestored, beforeScroll, afterScroll, drift };
  })()`);
}

function checkMobileResult(invAndEsc) {

  assert.ok(invAndEsc.total >= 4);
  assert.equal(invAndEsc.afterOne, 1);
  assert.equal(invAndEsc.afterInvert, invAndEsc.total - 1);
  assert.equal(invAndEsc.afterClear, 0);
  assert.equal(invAndEsc.rulesOpen, true);
  assert.equal(invAndEsc.rulesClosed, true);
  assert.equal(invAndEsc.focusRestored, true);
  assert.ok(invAndEsc.beforeScroll > 8 && invAndEsc.afterScroll > invAndEsc.beforeScroll, JSON.stringify(invAndEsc));
  assert.ok(Math.abs(invAndEsc.drift) <= 1, JSON.stringify(invAndEsc));
}

const server = await startVitePreviewServer(process.cwd(), await getFreePort());
const profile = mkdtempSync(join(tmpdir(), 'pd-r12-ux-'));
let browser;
try {
  browser = await launchChromiumCdp(profile);
  const vpResults = {};
  for (const vp of VIEWPORTS) vpResults[vp.name] = await checkAllTabsOverflow(browser, server.url, vp);
  const ux = await checkMobileInventoryLogEscAndWorkshop(browser, server.url);
  console.log('PASS: R12 browser mobile and pages UX', JSON.stringify({ vpResults, ux }));
} finally {
  await browser?.close();
  removeBrowserProfile(profile);
  await server.close();
}
