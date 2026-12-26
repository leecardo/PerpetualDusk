#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M03 Real-Chromium F1 3-Viewport Closed Loop, Card Density & 2C/5C/6C Calibration Gate
 * (`scripts/v47/verify_v47_m03_browser_f1_and_cards.mjs`)
 * Verifies in real Headless Chromium across `1280x800`, `360x800`, and `390x844`:
 *   1. `5C` 4 primary cards collapsed non-whitespace chars drop by 30%–50% vs M01 baseline (`1,138` -> `569..797`).
 *   2. `5C` `7->8` (+3 bonus) simultaneously surfaces `第三道光环已开启` + `可选左右分支`, whereas `4->5` control group
 *      unlocks `可选左右分支` while staying at `2 道光环` without false 3rd-aura claims (`ROADMAP.md` §3.2).
 *   3. `2C`, `6C`, `2B-L`, and `4B` first-screen calibrated mechanics & `SK-01` (2-pt milestone + single-channel expertise)
 *      & `SK-02` (in-place respec preview without leaving `skills` subtab, cancel retention).
 *   4. `F1` closed loop (`征战` 9 pts + 1 unspent -> reminder jump -> preview -> +1 pt -> branch L) in `<= 4` steps with
 *      `neededRouteDrawer: false`, `scrollWidth <= innerWidth + 2`, plus 5 F1 edge cases across all 3 viewports.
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const M01_5C_COLLAPSED_BASELINE = 1138;

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

async function withIsolatedTab(webUrl, vp, fn) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m03-${vp.width}x${vp.height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, vp);
    await tab.waitFor(READY_EXPR, 20000);
    const out = await fn(tab);
    assert.equal(tab.pageErrors.length, 0, `${vp.label || vp.width} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return out;
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function createHeroInTab(tab, heroName, masteryId) {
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
    return Boolean(s && s.heroMeta?.heroName === ${JSON.stringify(heroName)});
  })()`, 15000);
  await tab.evalJs(`(async () => {
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4();
  })()`);
}

async function equip5CPlus3AmuletInTab(tab) {
  await tab.evalJs(`(async () => {
    const live = window.PerpetualDuskV41.session;
    const s0 = live.getSession();
    await live.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
      areaLevel: 25, goldGain: 15000, dustGain: 50, shardGain: 5, emberGain: 0, rollEquipmentDrop: false,
    });
    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_29_amulet_norm', guaranteedOpenSockets: 0,
    });
    const amu = live.getSession().inventory.at(-1);
    amu.rarity = 'magic';
    amu.affixes = [{
      affixId: 'v41_aff_soft_martial_triad', scope: 'soft_skill_bonus', tier: 4, reqLevel: 1,
      payload: { classPrimarySkills: { c4_bloodsworn: 3, c5_paladin: 3, c6_assassin: 3 } },
    }];
    const equip = await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: amu.itemUid, targetSlot: 'amulet' });
    if (!equip.ok) throw new Error('5C fixture equip: ' + equip.errorCode);
  })()`);
}

async function eval5CDensityAndControls(tab, withPlus3Bonus) {
  if (withPlus3Bonus) await equip5CPlus3AmuletInTab(tab);
  return tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const uCard = () => document.querySelector('[data-v44-pri-slot-card="U"]');
    const auraState = () => {
      const { hero } = window.ChronicleRuntime.v4Session.getLiveWorld();
      return {
        text: uCard().innerText, badge: uCard().querySelector('[data-v44-status-state]').dataset.v44StatusState,
        active: Boolean(hero.hymnTrinityActiveV46), reserved: hero.reservedMana, maxMana: hero.maxMana,
      };
    };
    const activate = async () => {
      await window.waitForV41SettlementDrainV4();
      window.Game.paused = false;
      try {
        for (let i = 0; i < 100 && !window.ChronicleRuntime.v4Session.getLiveWorld().hero.hymnTrinityActiveV46; i++) window.stepSingleTick();
      } finally {
        window.Game.paused = true;
      }
      window.renderAll();
      return auraState();
    };
    sl.level = 11;
    sl.charBuild.secMode = 'class_expertise';
    sl.charBuild.secSkills = [0, 0, 0, 0];
    await window.syncV41HeroProgressionFromHostSlotV4(sl);
    document.querySelector('[data-tab="character"]').click();
    document.querySelector('[data-char-subtab="skills"]').click();
    window.renderAll();
    const locked = auraState();
    const hdrAt0Pri = document.getElementById('v44MasteryBuildHeaderBar').textContent;
      document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      const hdrAt1Pri = document.getElementById('v44MasteryBuildHeaderBar')?.textContent || '';
      document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.click();
      await window.waitForV41SettlementDrainV4();
      window.renderAll();
      const inactive = auraState();
      window.ChronicleRuntime.advanceToDagNode(sl.dagNodes.find(n => n.depth === 1).nodeId, false);
      const before = await activate();
      const cards = Array.from(document.getElementById('primarySkillTreeGrid')?.children || []);
      const perCardChars = cards.map((el) => {
        const clone = el.cloneNode(true);
        clone.querySelectorAll('details').forEach((d) => { d.open = false; });
        clone.querySelectorAll('details > *:not(summary)').forEach((c) => c.remove());
        return (clone.textContent || '').replace(/\\s+/g, '').length;
      });
      const totalCollapsedChars = perCardChars.reduce((a, b) => a + b, 0);
      uCard().querySelector('button[data-alloc-amt="1"]').click();
      const after = await activate();
      const hdrAfter10 = document.getElementById('v44MasteryBuildHeaderBar').textContent;
      sl.level = 30;
      document.querySelector('[data-v44-toggle-route-drawer="1"]').click();
      document.querySelector('[data-switch-sec-mode="dual_class"]').click();
      await window.waitForV41SettlementDrainV4();
      document.querySelector('[data-switch-sec-mode="class_expertise"]').click();
      document.querySelector('[data-char-tree-toggle="secondary"]')?.click();
      for (let i = 0; i < 9; i++) {
        document.querySelector('#secondarySkillTreeGrid [data-alloc-skill="sec"][data-skill-idx="1"][data-alloc-amt="1"]')?.click();
      }
      const hdrAt9Expertise = document.getElementById('v44MasteryBuildHeaderBar').textContent;
      const spentExpertise = sl.charBuild.secSkills[1];
      await window.waitForV41SettlementDrainV4();
      const settledExpertise = window.PerpetualDuskV41.session.getSession().build.secondary;
      const settledHeader = document.getElementById('v44MasteryBuildHeaderBar').textContent;

      if (document.getElementById('v44MasteryRouteManageDrawer').classList.contains('hidden')) document.querySelector('[data-v44-toggle-route-drawer="1"]').click();
      document.querySelector('[data-v44-quick-town-respec="1"]').click();
      const bannerOpen = !document.getElementById('charAllocPreviewConfirmBanner')?.classList.contains('hidden');
      const bannerText = document.getElementById('charAllocPreviewConfirmBanner')?.textContent || '';
      const skillsStillVisibleDuringPreview = !document.getElementById('charPaneSkills')?.classList.contains('hidden');
      document.querySelector('[data-char-plan-cancel="1"]')?.click();
      const skillsStillVisibleAfterCancel = !document.getElementById('charPaneSkills')?.classList.contains('hidden');

      return {
        primaryTitle: document.getElementById('priTreeHeaderTitle')?.textContent || '',
        perCardChars, totalCollapsedChars, hdrAt0Pri, hdrAt1Pri,
        locked, inactive, before, after, hdrAfter10, hdrAt9Expertise, spentExpertise, settledExpertise, settledHeader,
        sk02: { bannerOpen, bannerText, skillsStillVisibleDuringPreview, skillsStillVisibleAfterCancel },
      };
  })()`);
}

async function verifyMasteryCardCopy(webUrl, masteryId, expectedSnippets) {
  const txt = await withIsolatedTab(webUrl, { label: masteryId, width: 1280, height: 800, mobile: false }, async (tab) => {
    await createHeroInTab(tab, `M03_${masteryId}`, masteryId);
    return tab.evalJs(`(() => {
      const sl = window.ChronicleRuntime.getActiveSlot();
      sl.level = 16;
      document.querySelector('[data-tab="character"]')?.click();
      document.querySelector('[data-char-subtab="skills"]')?.click();
      window.renderAll?.();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.click();
      return document.getElementById('primarySkillTreeGrid')?.textContent || '';
    })()`);
  });
  for (const s of expectedSnippets) {
    assert.ok(txt.includes(s), `${masteryId} card missing "${s}": ${txt}`);
  }
}

async function evalMainF1FlowInTab(tab, isMobile) {
  return tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    sl.level = 11;
    sl.charBuild.str = 50; sl.charBuild.dex = 0; sl.charBuild.vit = 0; sl.charBuild.ene = 0;
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.click();

    document.getElementById('v44MasteryRouteManageDrawer')?.classList.add('hidden');
    document.querySelector('[data-tab="character"] [data-char-subtab="overview"]')?.click();
    document.querySelector('[data-tab="battle"]')?.click();
    window.renderAll?.();

    let steps = 0;
    const badge = document.getElementById(${JSON.stringify(isMobile ? 'dockUnspentPtsBadge' : 'navUnspentPtsBadge')});
    if (badge && !badge.classList.contains('hidden')) badge.click();
    else document.querySelector('#view-battle [data-goto-charsheet="1"]')?.click();
    steps += 1;

    const landedOnPrimarySkills = !document.getElementById('charPaneSkills')?.classList.contains('hidden')
      && !document.getElementById('charPrimaryTreeContainer')?.classList.contains('hidden');
    const qDet = document.querySelector('[data-v44-pri-slot-card="Q"] details');
    if (qDet) { qDet.open = true; steps += 1; }
    const qPlus1 = document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]');
    if (qPlus1 && !qPlus1.disabled) { qPlus1.click(); steps += 1; }
    const drawerHidden = Boolean(document.getElementById('v44MasteryRouteManageDrawer')?.classList.contains('hidden'));
    const brBtnL = document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]');
    const branchVisibleWithoutDrawer = Boolean(brBtnL && brBtnL.offsetParent !== null && drawerHidden);
    if (brBtnL) { brBtnL.click(); steps += 1; }
    await window.waitForV41SettlementDrainV4();
    const branchActive = (document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.textContent || '').includes('当前配置');
    const qCardTextAfterL = document.querySelector('[data-v44-pri-slot-card="Q"]')?.textContent || '';
    return {
      steps, landedOnPrimarySkills, branchVisibleWithoutDrawer, branchActive, qCardTextAfterL,
      scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    };
  })()`);
}

async function evalF1EdgeCasesInTab(tab, isMobile) {
  return tab.evalJs(`(() => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const clickReminderFromBattle = () => {
      document.getElementById('charAllocPreviewConfirmBanner')?.classList.add('hidden');
      document.querySelector('[data-tab="battle"]')?.click();
      window.renderAll?.();
      const badge = document.getElementById(${JSON.stringify(isMobile ? 'dockUnspentPtsBadge' : 'navUnspentPtsBadge')});
      if (badge && !badge.classList.contains('hidden')) badge.click();
      else document.querySelector('#view-battle [data-goto-charsheet="1"]')?.click();
    };

    const wipeAlloc = (lv) => {
      sl.allocationReview = null;
      sl.level = lv;
      if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
      sl.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
      sl.charBuild.secSkills = [0, 0, 0, 0];
      sl.charBuild.branchChoice = 'none';
      sl.charBuild.str = 0; sl.charBuild.dex = 0; sl.charBuild.vit = 0; sl.charBuild.ene = 0;
      return window.SanctuaryBuildAndCodex.getPointPools(sl);
    };

    // Edge 1: First point at Lv.2 (0 primary spent, 1 unspent)
    const pLv2 = wipeAlloc(2);
    sl.charBuild.str = pLv2.freeAttributePoints;
    clickReminderFromBattle();
    const firstPointShows2PtUnlock = (document.querySelector('[data-v44-pri-slot-card="Q"]')?.textContent || '').includes('再投 2 点开放');

    // Edge 2: Only attribute points left (Lv.4: spend all primary points, 0 stats spent) -> jumps to overview
    const pLv4 = wipeAlloc(4);
    sl.charBuild.priSkills = [0, 2, 0, 0, Math.max(0, pLv4.maxPrimaryPoints - 2), 0];
    if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
    clickReminderFromBattle();
    const attrOnlyLandedOverview = !document.getElementById('charPaneOverview')?.classList.contains('hidden');

    // Edge 3: Only secondary points left (Lv.14: spend all primary & all stat points, 0 sec spent) -> jumps to skills > secondary
    const pLv14 = wipeAlloc(14);
    sl.charBuild.priSkills = [0, 5, 0, 0, 5, Math.max(0, pLv14.maxPrimaryPoints - 10)];
    if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
    sl.charBuild.str = pLv14.freeAttributePoints;
    clickReminderFromBattle();
    const secOnlyLandedSecondary = !document.getElementById('charPaneSkills')?.classList.contains('hidden')
      && !document.getElementById('charSecondaryTreeContainer')?.classList.contains('hidden');

    // Edge 4: At slot cap (U = 15/15 at Lv.26) -> shows 已达投入上限 & disabled
    const pLv26 = wipeAlloc(29);
    sl.charBuild.priSkills = [0, 4, 0, 0, 4, 15];
    if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
    sl.charBuild.str = pLv26.freeAttributePoints;
    clickReminderFromBattle();
    const uAtCapBtnDisabled = Boolean(document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.disabled);
    const uAtCapShowsReason = (document.querySelector('[data-v44-pri-slot-card="U"]')?.textContent || '').includes('已达投入上限');

    // Edge 5: Legacy allocationReview -> jumps to skills & opens free respec preview banner
    sl.allocationReview = { reason: '旧版配点超上限', spentPrimary: 20, spentSecondary: 5, spentStat: 60 };
    clickReminderFromBattle();
    const reviewBanner = document.getElementById('charAllocPreviewConfirmBanner');
    const reviewBannerVisible = Boolean(reviewBanner && !reviewBanner.classList.contains('hidden'));
    const reviewBannerIsFree = Boolean(reviewBanner?.textContent?.includes('旧档待确认免费重配'));
    return {
      firstPointShows2PtUnlock, attrOnlyLandedOverview, secOnlyLandedSecondary,
      uAtCapBtnDisabled, uAtCapShowsReason, reviewBannerVisible, reviewBannerIsFree,
    };
  })()`);
}

async function verifyViewportF1Suite(webUrl, vp) {
  return withIsolatedTab(webUrl, vp, async (tab) => {
    await createHeroInTab(tab, `F1_${vp.width}`, '2B');
    const mainF1 = await evalMainF1FlowInTab(tab, vp.mobile);
    const edges = await evalF1EdgeCasesInTab(tab, vp.mobile);
    assert.equal(mainF1.landedOnPrimarySkills, true, `${vp.label}: reminder must jump straight to skills > primary`);
    assert.equal(mainF1.branchVisibleWithoutDrawer, true, `${vp.label}: branch selector must be visible without route drawer`);
    assert.equal(mainF1.branchActive, true, `${vp.label}: branch L must activate immediately`);
    assert.ok(mainF1.qCardTextAfterL.includes('催化已有瘟毒'), `${vp.label}: 2B-L Q card must reflect non-consuming catalysis`);
    assert.ok(mainF1.steps <= 4, `${vp.label}: F1 steps (${mainF1.steps}) must be <= 4`);
    assert.ok(mainF1.scrollWidth <= mainF1.innerWidth + 2, `${vp.label}: overflow ${mainF1.scrollWidth} > ${mainF1.innerWidth + 2}`);
    for (const [k, v] of Object.entries(edges)) {
      assert.equal(v, true, `${vp.label}: F1 edge case ${k} failed (${JSON.stringify(edges)})`);
    }
    return { viewport: vp.label, steps: mainF1.steps, scrollWidth: mainF1.scrollWidth, innerWidth: mainF1.innerWidth };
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
    const c5Ctrl = await withIsolatedTab(webUrl, { label: '5C_ctrl', width: 1280, height: 800, mobile: false }, async (tab) => {
      await createHeroInTab(tab, 'M03Hymn5CCtrl', '5C');
      return eval5CDensityAndControls(tab, false);
    });
    const c5Pos = await withIsolatedTab(webUrl, { label: '5C_pos', width: 1280, height: 800, mobile: false }, async (tab) => {
      await createHeroInTab(tab, 'M03Hymn5CPos', '5C');
      return eval5CDensityAndControls(tab, true);
    });

    assert.ok(c5Ctrl.primaryTitle.includes('圣歌光环'), `5C hero creation failed, got ${c5Ctrl.primaryTitle}`);
    const minTarget = Math.ceil(M01_5C_COLLAPSED_BASELINE * 0.5);
    const maxTarget = Math.floor(M01_5C_COLLAPSED_BASELINE * 0.7);
    assert.ok(
      c5Ctrl.totalCollapsedChars >= minTarget && c5Ctrl.totalCollapsedChars <= maxTarget,
      `5C 4-card collapsed chars (${c5Ctrl.totalCollapsedChars}) outside -30%..-50% target (${minTarget}..${maxTarget})`,
    );
    assert.ok(c5Ctrl.hdrAt0Pri.includes('再投 2 点开放主攻技能'), `0-pt header missing 2-pt milestone: ${c5Ctrl.hdrAt0Pri}`);
    assert.ok(c5Ctrl.hdrAt1Pri.includes('再投 1 点开放主攻技能'), `1-pt header missing 2-pt milestone: ${c5Ctrl.hdrAt1Pri}`);
    assert.equal(c5Ctrl.hdrAt9Expertise.includes('第二转化通道'), false, 'class_expertise must never preview 2nd channel');
    assert.ok(c5Ctrl.hdrAt9Expertise.includes('本职精研 · 单通道'), `Header missing 本职精研 · 单通道: ${c5Ctrl.hdrAt9Expertise}`);
    assert.ok(c5Ctrl.settledHeader.includes('本职精研 · 单通道'), `Settled header missing 本职精研 · 单通道: ${c5Ctrl.settledHeader}`);

    assert.equal(c5Ctrl.locked.active, false, '5C locked U must not report active');
    assert.equal(c5Ctrl.locked.reserved, 0, '5C locked U must reserve 0 mana');
    assert.ok(!c5Ctrl.locked.text.includes('当前开启 2 道光环'), `New hero must NOT claim 2 active auras: ${c5Ctrl.locked.text}`);
    assert.equal(c5Ctrl.inactive.active, false, '5C uncast U must stay inactive before cast');
    assert.equal(c5Ctrl.inactive.reserved, 0, '5C uncast U preview must not spend/reserve mana');
    assert.ok(c5Ctrl.inactive.text.includes('尚未开启') && c5Ctrl.inactive.text.includes('开启后预计占用'), `5C inactive preview missing: ${c5Ctrl.inactive.text}`);

    assert.equal(c5Ctrl.after.active, true);
    assert.equal(c5Ctrl.after.text.includes('第三道光环已开启'), false, '5C 4->5 control must NOT claim 3rd aura opened');
    assert.ok(c5Ctrl.after.text.includes('当前开启 2 道光环'), `5C 4->5 control must stay at 2 auras: ${c5Ctrl.after.text}`);
    assert.ok(c5Ctrl.hdrAfter10.includes('可选左右分支'), `5C 9->10 control header missing branch choice: ${c5Ctrl.hdrAfter10}`);

    assert.ok(c5Pos.before.text.includes('7 → 8 级：光环 2 → 3 个'), `5C 7->8 preview missing: ${c5Pos.before.text}`);
    assert.equal(c5Pos.after.active, true);
    assert.ok(c5Pos.after.text.includes('第三道光环已开启'), `5C 7->8 positive missing 3rd aura active: ${c5Pos.after.text}`);
    assert.ok(c5Pos.hdrAfter10.includes('可选左右分支'), `5C 9->10 positive header missing branch choice: ${c5Pos.hdrAfter10}`);

    assert.equal(c5Ctrl.sk02.bannerOpen, true);
    assert.equal(c5Ctrl.sk02.skillsStillVisibleDuringPreview, true);
    assert.equal(c5Ctrl.sk02.skillsStillVisibleAfterCancel, true);

    await verifyMasteryCardCopy(webUrl, '2C', ['目标在深渊巫域外最多保留 1 枚烙印', '至多保留 55%']);
    await verifyMasteryCardCopy(webUrl, '6C', ['分身复刻直接伤害，召唤物伤害加成对分身无效']);
    await verifyMasteryCardCopy(webUrl, '4B', ['高于 42% 安全线']);

    const viewports = [
      { label: 'desktop_1280x800', width: 1280, height: 800, mobile: false },
      { label: 'mobile_360x800', width: 360, height: 800, mobile: true },
      { label: 'mobile_390x844', width: 390, height: 844, mobile: true },
    ];
    const f1Results = [];
    for (const vp of viewports) f1Results.push(await verifyViewportF1Suite(webUrl, vp));
    const dropPct = Number((((M01_5C_COLLAPSED_BASELINE - c5Ctrl.totalCollapsedChars) / M01_5C_COLLAPSED_BASELINE) * 100).toFixed(1));
    const cardMetricsOut = reportPath('V47_CARD_METRICS.json', ROOT);
    fs.mkdirSync(path.dirname(cardMetricsOut), { recursive: true });
    fs.writeFileSync(cardMetricsOut, JSON.stringify({
      gitHead: getSafeGitHead(ROOT),
      generatedAtMs: Date.now(),
      baseline5CCollapsedChars: M01_5C_COLLAPSED_BASELINE,
      measured5CCollapsedChars: c5Ctrl.totalCollapsedChars,
      perCardChars: c5Ctrl.perCardChars,
      reductionPct: dropPct,
      f1Viewports: f1Results,
    }, null, 2) + '\n');
    console.log(`[V4.7-M03 Browser Gate GREEN] 5C collapsed chars ${M01_5C_COLLAPSED_BASELINE} -> ${c5Ctrl.totalCollapsedChars} (-${dropPct}%), 5C 7->8 vs 4->5 control, 2C/6C/4B/SK-01/SK-02, and F1 3-viewport closed loop (${f1Results.map((r) => `${r.viewport}:${r.steps}steps`).join(', ')}) ALL PASSED.`);
  } finally {
    if (preview) await preview.close();
  }
}

await main();
process.exit(0);
