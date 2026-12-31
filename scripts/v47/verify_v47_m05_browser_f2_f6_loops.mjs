#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M05 Real-Chromium 3-Viewport F1~F6 Closed Loops, ALT-01 & NAV-01 Gate
 * (`scripts/v47/verify_v47_m05_browser_f2_f6_loops.mjs`)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getFreePort,
  launchChromiumCdp,
  removeBrowserProfile,
  startVitePreviewServer,
} from '../v41/cdp_browser_helper.mjs';
import { getSafeGitHead, reportPath } from '../v41/release_version_meta.mjs';
import { verifyThreeCodexOriginsInTab } from './m05CodexOriginHelpers.mjs';

const waitUntil = async (check, label) => {
  const deadline = performance.now() + 5000;
  while (!check()) {
    if (performance.now() >= deadline) throw new Error(`Timed out: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const M01_UI_BASELINE = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json'), 'utf8'),
);

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

async function withIsolatedTab(webUrl, vp, fn) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m05-${vp.width}x${vp.height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, vp);
    await tab.waitFor(READY_EXPR, 20000);
    await tab.evalJs(`window.waitUntilM05 = ${waitUntil}; true`);
    const out = await fn(tab);
    assert.equal(tab.pageErrors.length, 0, `${vp.label} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return out;
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function createHeroInTab(tab, heroName, masteryId, hardcore = false) {
  await tab.evalJs(`(async () => {
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    const domSel = document.getElementById('selV41Domain');
    if (inp) inp.value = ${JSON.stringify(heroName)};
    if (sel) sel.value = ${JSON.stringify(masteryId)};
    if (domSel) domSel.value = ${JSON.stringify(hardcore ? 'expert' : 'normal')};
    document.getElementById('btnV41CreateFreshHero')?.click();
  })()`);
  await tab.waitFor(`(() => {
    const s = window.PerpetualDuskV41?.session?.getSession?.();
    return Boolean(s && s.heroMeta?.heroName === ${JSON.stringify(heroName)});
  })()`, 15000);
  await tab.evalJs(`(async () => {
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
  })()`);
}

async function replayF1AndF6InTab(tab, isMobile) {
  return tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    sl.level = 11; sl.charBuild.str = 50; sl.charBuild.dex = 0; sl.charBuild.vit = 0; sl.charBuild.ene = 0;
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.click();
    document.querySelector('[data-char-subtab="overview"]')?.click();
    document.querySelector('[data-tab="battle"]')?.click();
    window.renderAll?.();
    let f1Steps = 0;
    const badge = document.getElementById(${JSON.stringify(isMobile ? 'dockUnspentPtsBadge' : 'navUnspentPtsBadge')});
    if (badge && !badge.classList.contains('hidden')) badge.click();
    else document.querySelector('#view-battle [data-goto-charsheet="1"]')?.click();
    f1Steps += 1;
    const qPreviewOnFace = Boolean(document.querySelector('[data-v44-pri-slot-card="Q"] [data-v44-growth-state]'));
    document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click(); f1Steps += 1;
    document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.click(); f1Steps += 1;
    await new Promise((r) => setTimeout(r, 30));
    const f1BranchActive = (document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.textContent || '').includes('当前配置');
    const qDet = document.querySelector('[data-v44-pri-slot-card="Q"] details');
    if (qDet) qDet.open = true;
    let f6Steps = 0;
    const qSelector = '[data-v44-pri-slot-card="Q"] [data-v44-open-codex-term]';
    document.querySelector(qSelector).focus(); window.scrollTo(0, 155);
    const characterY = window.scrollY;
    document.querySelector(qSelector).click(); f6Steps += 1;
    if (window.Game.activeTab !== 'codex') throw new Error('F6 did not open codex');
    document.querySelector('[data-codex-tab="mechanics"]')?.click(); window.scrollTo(0, 0);
    if (${JSON.stringify(isMobile)}) {
      document.getElementById('btnToggleCodexNavDrawer')?.click();
      const openBefore = !document.getElementById('codexSubTabNav')?.classList.contains('hidden');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (!openBefore || window.Game.activeTab !== 'codex') throw new Error('Mobile Esc must close codexSubTabNav first');
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); f6Steps += 1;
    const f6ReturnedToCharacter = window.Game.activeTab === 'character';
    const f6DetailsStillOpen = Boolean(document.querySelector('[data-v44-pri-slot-card="Q"] details')?.open);
    if (!document.activeElement.matches(qSelector) || !characterY || window.scrollY !== characterY) throw new Error('F6 character focus or scroll lost');
    return { f1: { steps: f1Steps, qPreviewOnFace, f1BranchActive }, f6: { steps: f6Steps, f6ReturnedToCharacter, f6DetailsStillOpen } };
  })()`);
}

async function replayF2InTab(tab) {
  return tab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime, sl = cr.getActiveSlot(), live = window.PerpetualDuskV41.session;
    await live.commitIntent({ kind: 'claim_starter_provision', expectedRev: live.getSession().rev });
    const st = live.getSession();
    await live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: st.rev, claimId: st.claimWatermark + 1, areaLevel: 78, goldGain: 25000, dustGain: 400, shardGain: 25, emberGain: 0, rollEquipmentDrop: false });
    live.getSession().wallet.miasmaEssence = 6; live.getSession().wallet.stygianSigil = 4;
    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0,
    });
    const resArmor = live.getSession().inventory.at(-1);
    resArmor.rarity = 'rare';
    resArmor.itemLevel = 75;
    resArmor.affixes = [{ affixId: 'v41_aff_core_res_fire', scope: 'conversion_and_pen', tier: 4, reqLevel: 1, payload: { resistances: [0, 36, 0, 0, 0, 0] } }];
    const d1 = sl.dagNodes.find((n) => n.depth === 1);
    cr.advanceToDagNode(d1.nodeId, true);
    window.Game.combat.tick = (window.Game.combat.tick || 0) + 500;
    cr.settleDefeat('灰烬炎魔', { name: '灰烬炎魔', element: 'fire', affixes: ['fire_enchanted'] });
    document.querySelector('[data-tab="battle"]')?.click();
    window.renderAll?.();
    let f2Steps = 0;
    const f2PrimaryKind = document.querySelector('[data-v47-defeat-primary-kind]')?.getAttribute('data-v47-defeat-primary-kind') || '';
    document.getElementById('btnV47DefeatPrimaryAction')?.click();
    f2Steps += 1;
    await new Promise((r) => setTimeout(r, 30));
    const prevBodyUid = live.getSession().equippedBySlot.bodyArmor?.itemUid || '';
    document.querySelector('#itemInspectorBox [data-v41-equip-hero="' + resArmor.itemUid + '"]').click();
    f2Steps += 1;
    await window.waitUntilM05(() => live.getSession().equippedBySlot.bodyArmor?.itemUid === resArmor.itemUid, 'F2 equip');
    const oldReturnedToBag = !prevBodyUid || live.getSession().inventory.some((x) => x.itemUid === prevBodyUid);
    document.querySelector('#v44CrossPageDefeatRetryBar [data-v44-defeat-act="retry_origin"]').click();
    f2Steps += 1;
    const f2RetriedOrigin = window.Game.activeTab === 'battle' && cr.getCurrentDagNode()?.nodeId === d1.nodeId && !window.Game.paused;
    // Retry resumes combat. Drain settlements before F3 so its vendor purchase cannot race a revision change.
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
    return { resArmorUid: resArmor.itemUid, f2: { steps: f2Steps, f2PrimaryKind, oldReturnedToBag, f2RetriedOrigin } };
  })()`);
}

async function replayF3F4AndF5InTab(tab, resArmorUid) {
  return tab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const sl = cr.getActiveSlot();
    const live = window.PerpetualDuskV41.session;

    const purchase = await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 1,
    });
    if (!purchase.ok) throw new Error('F3 vendor fixture: ' + purchase.errorCode);
    const upgradeArmor = live.getSession().inventory.at(-1);
    upgradeArmor.rarity = 'rare';
    upgradeArmor.itemLevel = 80;
    upgradeArmor.affixes = [
      { affixId: 'v41_aff_core_res_fire', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { resistances: [0, 44, 0, 0, 0, 0] } },
      { affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 3, reqLevel: 1, payload: { flatMaxLife: 110 } },
    ];
    document.querySelector('[data-tab="inventory"]').click();
    window.renderAll?.();
    let f3Steps = 0;
    const harvestChip = document.querySelector('[data-v47-harvest-compare-uid="' + upgradeArmor.itemUid + '"]')
      || document.querySelector('[data-v41-select-uid="' + upgradeArmor.itemUid + '"]');
    harvestChip.click();
    f3Steps += 1;
    const comparison = document.getElementById('itemInspectorBox').textContent;
    const f3HasNetCompare = comparison.includes('生命') && comparison.includes('净有效抗性') && comparison.includes('+8%');
    document.querySelector('#itemInspectorBox [data-v41-equip-hero="' + upgradeArmor.itemUid + '"]').click();
    f3Steps += 1;
    await window.waitUntilM05(() => live.getSession().equippedBySlot.bodyArmor?.itemUid === upgradeArmor.itemUid, 'F3 equip');
    const f3Equipped = live.getSession().equippedBySlot.bodyArmor?.itemUid === upgradeArmor.itemUid;
    const f3PrevReturnedToBag = live.getSession().inventory.some((x) => x.itemUid === ${JSON.stringify(resArmorUid)});

    const f4Item = live.getSession().inventory.find((x) => x.itemUid === ${JSON.stringify(resArmorUid)});
    document.querySelector('[data-v41-select-uid="' + f4Item.itemUid + '"]').click();
    let f4Steps = 0;
    const miasmaBefore = live.getSession().wallet.miasmaEssence;
    document.querySelector('[data-v47-focus-ws-w11="' + f4Item.itemUid + '"]').click();
    f4Steps += 1;
    const totalW11PoolButtons = document.querySelectorAll('[data-ws-submode^="W11_"]').length;
    const affSel = document.getElementById('selV41WsAffixOrGemParam');
    affSel.selectedIndex = 1;
    affSel.dispatchEvent(new Event('change', { bubbles: true }));
    f4Steps += 1;
    document.getElementById('btnV41WsCommitCraft').click();
    f4Steps += 1;
    await window.waitUntilM05(() => document.querySelector('#v41WsCommitResultBanner [data-v46-w11-result="1"]'), 'F4 commit');
    const f4Committed = live.getSession().wallet.miasmaEssence === miasmaBefore - 2
      && Boolean(document.querySelector('#v41WsCommitResultBanner [data-v46-w11-result="1"]'));

    const sG = live.getSession();
    const grail = await live.commitIntent({ kind: 'sync_host_meta_v41', expectedRev: sG.rev, sharedGrail: { ...sG.grail, discoveredCatalogIds: ['v41_set_1A_helm', 'v41_set_1A_belt'] } });
    if (!grail.ok) throw new Error('F5 grail fixture: ' + grail.errorCode);
    sl.unlockedDifficulties = ['normal', 'nightmare'];
    sl.unlockedWaypointActs = [1, 2, 3];
    sl.unlockedActsByDiff = { normal: [1, 2, 3], nightmare: [1, 2, 3], hell: [] };
    sl.difficulty = 'nightmare';
    let f5Steps = 0;
    document.querySelector('[data-tab="grail"]')?.click();
    f5Steps += 1;
    window.renderAll?.();
    const huntBtn = document.querySelector('[data-v44-grail-hunt-wp]');
    const targetWpId = huntBtn?.getAttribute('data-v44-grail-hunt-wp') || '';
    huntBtn?.click();
    f5Steps += 1;
    const f5LandedOnWp = window.Game.activeTab === 'battle' && sl.activeWaypointId === targetWpId;

    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      f3: { steps: f3Steps, f3HasNetCompare, f3Equipped, f3PrevReturnedToBag },
      f4: { steps: f4Steps, totalW11PoolButtons, f4Committed },
      f5: { steps: f5Steps, f5LandedOnWp },
    };
  })()`);
}

async function verifyAltarAndGrailEdgesInTab(tab) {
  return tab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const sl = cr.getActiveSlot();
    const live = window.PerpetualDuskV41.session;
    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0,
    });
    const craftTarget = live.getSession().inventory.at(-1);
    craftTarget.rarity = 'magic';
    craftTarget.itemLevel = 5;
    craftTarget.remainingFp = 28;
    craftTarget.affixes = [{ affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 1, reqLevel: 1, payload: { flatLife: 20 } }];
    document.querySelector('[data-tab="inventory"]')?.click();
    window.renderAll?.();
    document.querySelector('[data-v41-select-uid="' + craftTarget.itemUid + '"]')?.click();
    document.querySelector('[data-v47-focus-ws-w11="' + craftTarget.itemUid + '"]')?.click();
    const lowIlvlRedirect = Boolean(document.querySelector('[data-v47-w11-pathfinding="redirect_w01"]'));
    craftTarget.itemLevel = 58;
    live.getSession().wallet.miasmaEssence = 1;
    const diffBefore = sl.difficulty;
    const wpBefore = sl.activeWaypointId;
    document.getElementById('btnV41WsPreviewQuote')?.click();
    document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click();
    const hasT3GuaranteedBadge = (document.querySelector('[data-v46-w11-workbench]')?.textContent || '').includes('100.00%');
    const matDeficitPanel = document.querySelector('[data-v47-w11-pathfinding="material_deficit"]');
    const srcDrawer = matDeficitPanel?.querySelector('details[data-v47-w11-source-drawer]');
    if (srcDrawer) srcDrawer.open = true;
    const readOnlySourcePreservedTarget = sl.difficulty === diffBefore && sl.activeWaypointId === wpBefore;
    live.getSession().wallet.miasmaEssence = 6;
    // Mutex conflict UI check first: add existing fire max-res affix conflicting with v46_aff_max_elem_ward
    craftTarget.affixes = [{ affixId: 'v41_aff_max_fire_res', scope: 'conversion_and_pen', tier: 3, reqLevel: 1, payload: { maxResBonus: [0, 2, 0, 0, 0, 0] } }];
    document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click();
    const affSelEdge = document.getElementById('selV41WsAffixOrGemParam');
    if (affSelEdge) {
      affSelEdge.value = 'v46_aff_max_elem_ward';
      affSelEdge.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const mutexConflictNamedInUi = Boolean(document.querySelector('[data-v47-w11-pathfinding="mutex_conflict"]'));
    craftTarget.affixes = [{ affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 1, reqLevel: 1, payload: { flatLife: 20 } }];
    if (affSelEdge) {
      affSelEdge.value = 'v46_aff_dot_mitigation';
      affSelEdge.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await live.commitIntent({ kind: 'toggle_lock_v41', expectedRev: live.getSession().rev, itemUid: craftTarget.itemUid });
    const postLockTarget = live.getSession().inventory.find((x) => x.itemUid === craftTarget.itemUid);
    postLockTarget.rarity = 'magic';
    postLockTarget.itemLevel = 58;
    postLockTarget.maxInitialFp = Math.max(postLockTarget.maxInitialFp || 0, 28); postLockTarget.remainingFp = 28;
    postLockTarget.affixes = [{ affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 1, reqLevel: 1, payload: { flatLife: 20 } }];
    live.getSession().wallet.miasmaEssence = 6;
    document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click(); // renders enabled button & locks previewToken
    postLockTarget.affixes = [{ affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 1, reqLevel: 1, payload: { flatLife: 24 } }]; // invalidates fingerprint!
    const miasmaPreStale = live.getSession().wallet.miasmaEssence;
    document.getElementById('btnV41WsCommitCraft')?.click();
    await new Promise((r) => setTimeout(r, 30));
    const staleBlockedZeroCost = live.getSession().wallet.miasmaEssence === miasmaPreStale
      && (document.getElementById('v41WsCommitResultBanner')?.textContent || '').includes('STALE_PREVIEW_TOKEN');
    // 无关库存变更推进 rev，不应要求再次确认相同的报价。
    const prevRev = live.getSession().rev;
    const unrelated = await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: prevRev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0 });
    if (!unrelated.ok || live.getSession().rev <= prevRev) throw new Error('unrelated commit failed: ' + unrelated.errorCode);
    const commitBtn = document.getElementById('btnV41WsCommitCraft'), banner = document.getElementById('v41WsCommitResultBanner');
    banner.textContent = ''; commitBtn?.click();
    if (banner.textContent.includes('STALE_PREVIEW_TOKEN')) throw new Error('unrelated revision blocked forge');
    commitBtn?.click(); await live.waitForPendingWrites();
    const doubleClickSingleDeduct = live.getSession().wallet.miasmaEssence === miasmaPreStale - 2;
    document.querySelector('[data-ws-submode="W11_MASTERY"]')?.click();
    const switchedToMastery = document.getElementById('selV41WsCraftId')?.value === 'W11_MASTERY';
    sl.difficulty = 'normal';
    sl.unlockedDifficulties = ['normal', 'nightmare'];
    const curNodeId = cr.getCurrentDagNode()?.nodeId;
    document.querySelector('[data-tab="grail"]')?.click();
    window.renderAll?.();
    const nmHuntBtn = document.querySelector('[data-v44-grail-hunt-diff="nightmare"]');
    nmHuntBtn?.click();
    const diffModalOpened = Boolean(document.getElementById('v44GrailDiffConfirmDialog'));
    document.querySelector('[data-v44-grail-confirm-cancel="1"]')?.click();
    const cancelPreservedDiff = sl.difficulty === 'normal' && cr.getCurrentDagNode()?.nodeId === curNodeId;
    nmHuntBtn?.click();
    document.querySelector('[data-v44-grail-confirm-track]')?.click();
    const trackOnlyPreservedDiff = sl.difficulty === 'normal' && cr.getCurrentDagNode()?.nodeId === curNodeId;
    return {
      lowIlvlRedirect, mutexConflictNamedInUi, hasT3GuaranteedBadge, hasMatDeficitPanel: Boolean(matDeficitPanel),
      readOnlySourcePreservedTarget, staleBlockedZeroCost, doubleClickSingleDeduct, switchedToMastery,
      diffModalOpened, cancelPreservedDiff, trackOnlyPreservedDiff,
    };
  })()`);
}

async function verifyCodexDefeatAndSalvageEdgesInTab(tab) {
  const threeOrigins = await verifyThreeCodexOriginsInTab(tab);
  const rest = await tab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const sl = cr.getActiveSlot();
    const live = window.PerpetualDuskV41.session;

    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0,
    });
    const tempItem = live.getSession().inventory.at(-1);
    document.querySelector('[data-tab="inventory"]')?.click();
    window.renderAll?.();
    document.querySelector('[data-v41-select-uid="' + tempItem.itemUid + '"]')?.click();
    document.querySelector('#itemInspectorBox [data-v44-open-codex-term]')?.click();
    await live.commitIntent({
      kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
      craft: { craftId: 'W10', itemUids: [tempItem.itemUid], confirmDestroySocketed: false },
    });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const missingItemSafeFallback = window.Game.activeTab === 'inventory'
      && Boolean(document.querySelector('#itemInspectorBox [data-v47-stale-item-fallback="1"]'));

    document.getElementById('btnTopOpenCodex')?.click();
    const directOpenHidesReturn = Boolean(document.getElementById('btnCodexCrossPageReturn')?.classList.contains('hidden'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const directOpenEscToBattle = window.Game.activeTab === 'battle';

    live.getSession().wallet.miasmaEssence = 0;
    live.getSession().inventory = [];
    live.getSession().stash = [];
    sl.difficulty = 'hell';
    window.Game.combat.tick = (window.Game.combat.tick || 0) + 500;
    cr.settleDefeat('极寒冰妖', { name: '极寒冰妖', element: 'cold', affixes: ['cold_enchanted'] });
    document.querySelector('[data-tab="battle"]')?.click();
    window.renderAll?.();
    const noExecCard = document.querySelector('#v44NormalDefeatLoopCard [data-v47-defeat-no-exec="1"]');
    const f2ZeroOptionHonest = Boolean(noExecCard) && !(noExecCard?.textContent || '').includes('最优');

    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0,
    });
    const bagCountPreCancel = live.getSession().inventory.length;
    document.querySelector('[data-tab="inventory"]')?.click();
    window.renderAll?.();
    document.getElementById('btnV44BagTriageSalvage')?.click();
    document.querySelector('#workshopConfirmModal [data-ws-confirm-cancel], #v41BatchSalvageCancelBtn, #workshopConfirmModal button')?.click();
    const f3SalvageCancelSafe = live.getSession().inventory.length === bagCountPreCancel;

    return { missingItemSafeFallback, directOpenHidesReturn, directOpenEscToBattle, f2ZeroOptionHonest, f3SalvageCancelSafe };
  })()`);
  return { ...threeOrigins, ...rest };
}

async function verifySameSlotRecreationAndExpertFallen(webUrl) {
  return withIsolatedTab(webUrl, { label: 'recreate_and_hc', width: 1280, height: 800, mobile: false }, async (tab) => {
    await createHeroInTab(tab, 'SlotHeroA', '5C', false);
    await tab.evalJs(`(() => {
      document.querySelector('[data-tab="character"]')?.click();
      document.querySelector('[data-char-subtab="skills"]')?.click();
      window.renderAll?.();
      document.querySelector('[data-v44-pri-slot-card="P"] [data-v44-open-codex-term]')?.click();
    })()`);
    await createHeroInTab(tab, 'SlotHeroHC', '2B', true);
    const res = await tab.evalJs(`(() => {
      document.getElementById('btnTopOpenCodex')?.click();
      const returnHiddenAfterHeroChange = Boolean(document.getElementById('btnCodexCrossPageReturn')?.classList.contains('hidden'));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      window.ChronicleRuntime.settleDefeat('深渊毁灭领主', { name: '深渊毁灭领主', element: 'fire' });
      window.renderAll?.();
      const expertCard = document.getElementById('v44ExpertFallenRecapCard');
      const expertNoRetry = Boolean(expertCard)
        && (expertCard?.textContent || '').includes('无重战入口')
        && !document.getElementById('btnV44NormalRetryOrigin');
      return { returnHiddenAfterHeroChange, expertNoRetry };
    })()`);
    assert.equal(res.returnHiddenAfterHeroChange, true, 'Cross-character / cross-domain switch must clear stale Codex return stack');
    assert.equal(res.expertNoRetry, true, 'Expert fallen recap must have no retry button');
  });
}

async function main() {
  assert.ok(fs.existsSync(DIST_INDEX), `Missing ${DIST_INDEX}`);
  const externalOrigin = process.env.STATIC_DIST_ORIGIN || '';
  let preview = null;
  let webUrl = externalOrigin ? `${externalOrigin}/` : '';
  if (!webUrl) {
    const port = await getFreePort();
    preview = await startVitePreviewServer(ROOT, port);
    webUrl = preview.url;
  }
  try {
    const viewports = [
      { label: '1280x800', width: 1280, height: 800, mobile: false },
      { label: '360x800', width: 360, height: 800, mobile: true },
      { label: '390x844', width: 390, height: 844, mobile: true },
    ];
    const summaryRows = [];
    for (const vp of viewports) {
      const m01Vp = M01_UI_BASELINE.viewports.find((v) => v.viewport === vp.label).flows;
      const oldComparableTotal = m01Vp.f1.steps + m01Vp.f2.steps + m01Vp.f3.steps + m01Vp.f4.steps + m01Vp.f5.steps;
      const { flows, edges } = await withIsolatedTab(webUrl, vp, async (tab) => {
        await createHeroInTab(tab, `M05_${vp.width}`, '5C', false);
        const partA = { ...(await replayF1AndF6InTab(tab, vp.mobile)), ...(await replayF2InTab(tab)) };
        const partB = await replayF3F4AndF5InTab(tab, partA.resArmorUid);
        const ed = vp.width === 1280
          ? { ...(await verifyAltarAndGrailEdgesInTab(tab)), ...(await verifyCodexDefeatAndSalvageEdgesInTab(tab)) }
          : await verifyThreeCodexOriginsInTab(tab);
        return { flows: { ...partA, ...partB }, edges: ed };
      });

      assert.ok(flows.scrollWidth <= vp.width + 2, `${vp.label} horizontal overflow: ${flows.scrollWidth}`);
      assert.equal(flows.f1.qPreviewOnFace && flows.f1.f1BranchActive, true, `${vp.label} F1 failed: ${JSON.stringify(flows.f1)}`);
      assert.equal(flows.f2.f2PrimaryKind, 'swap_gear', `${vp.label} F2 must rank swap_gear #1`);
      assert.equal(flows.f2.oldReturnedToBag && flows.f2.f2RetriedOrigin, true, `${vp.label} F2 retry/bag failed: ${JSON.stringify(flows.f2)}`);
      assert.equal(flows.f3.f3HasNetCompare && flows.f3.f3Equipped && flows.f3.f3PrevReturnedToBag, true, `${vp.label} F3 failed: ${JSON.stringify(flows.f3)}`);
      assert.equal(flows.f4.totalW11PoolButtons, 2, `${vp.label} ALT-01 must render exactly 2 W11 pool buttons, got ${flows.f4.totalW11PoolButtons}`);
      assert.equal(flows.f4.f4Committed, true, `${vp.label} F4 commit failed`);
      assert.equal(flows.f5.f5LandedOnWp, true, `${vp.label} F5 waypoint hunt failed`);
      assert.equal(flows.f6.f6ReturnedToCharacter && flows.f6.f6DetailsStillOpen, true, `${vp.label} F6 Esc return failed: ${JSON.stringify(flows.f6)}`);

      const newComparableTotal = flows.f1.steps + flows.f2.steps + flows.f3.steps + flows.f4.steps + flows.f5.steps;
      const reductionPct = Number(((1 - newComparableTotal / oldComparableTotal) * 100).toFixed(2));
      assert.ok(reductionPct >= 30, `${vp.label} step reduction ${reductionPct}% < 30% (${oldComparableTotal} -> ${newComparableTotal})`);
      summaryRows.push({ viewport: vp.label, oldComparableTotal, newComparableTotal, reductionPct, f6EscSteps: flows.f6.steps, origins: { character: edges.charBtnReturnOk, inventory: edges.invOriginReturnOk, altar: edges.wsEscReturnOk } });

      if (edges) {
        for (const [k, v] of Object.entries(edges)) {
          assert.equal(v, true, `M05 edge case "${k}" failed: ${JSON.stringify(edges)}`);
        }
      }
    }

    await verifySameSlotRecreationAndExpertFallen(webUrl);
    const output = reportPath('V47_FLOW_METRICS.json', ROOT);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify({ gitHead: getSafeGitHead(ROOT), generatedAtMs: Date.now(), f6ThreeOriginsClosedLoop: summaryRows.every(r => r.origins.character && r.origins.inventory && r.origins.altar), measurements: summaryRows }, null, 2) + '\n');
    console.log(
      `[V47-M05 Browser F2~F6, ALT-01 & NAV-01 GREEN] ${summaryRows.map((r) => `${r.viewport}: ${r.oldComparableTotal}->${r.newComparableTotal} (-${r.reductionPct}%, F6 Esc=${r.f6EscSteps}步)`).join(' | ')}`,
    );
  } finally {
    if (preview) await preview.close();
  }
}

await main();
process.exit(0);
