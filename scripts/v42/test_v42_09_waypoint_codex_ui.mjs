#!/usr/bin/env node
/**
 * PerpetualDusk V4.2.0.9 · Waypoint & Codex UI Verification (M03 UI + M20 Flows)
 * 1. Verifies zero UI level duplication (hellAlvl85IdsUi & linear formula removed).
 * 2. Verifies 20 maps x 3 diffs UI rendering, TZ caps (96..99), locked preview,
 *    reward separation, offline qualification states, confirm/cancel guards,
 *    all 18 MI Codex reverse lookups & dual-named highlight isolation, and combat status badges.
 * 3. Drives real headless Chromium at Desktop (1280x800) & Mobile (390x844) over dist/
 *    for locked preview, Codex locate -> waypoint preview -> return restoration,
 *    Escape/cancel switch-map zero-side-effect, and confirmed waypoint switch.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-09-'));

async function runUnitChecks() {
  const ceremonySrc = readFileSync(join(root, 'src/ui-shell/controllers/ceremonyAndStageUiController.ts'), 'utf8');
  assert.doesNotMatch(ceremonySrc, /hellAlvl85IdsUi/, 'hellAlvl85IdsUi must be deleted');
  assert.doesNotMatch(ceremonySrc, /diffSpecWp\.lvlBase\s*\+\s*w\.depth/, 'Linear waypoint level formula must be deleted');

  const outfile = join(tmp, 'wp_ui.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/ui-shell/controllers/waypointAndCodexUiV42';
        export { WAYPOINT_HUNT_ZONES_V42, resolveWaypointLevelsV42 } from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export { ALL_18_MONSTER_INFREQUENTS_V41 } from './src/core-sim/v4/itemization/monsterInfrequents18V41';
        export { ALL_22_MONSTERS_V42 } from './src/core-sim/v4/hostSession/monsterEcologyAndResistV42';
      `,
    },
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    platform: 'node',
    bundle: true,
    outfile,
  });

  const ui = createRequire(import.meta.url)(outfile);

  for (const monster of ui.ALL_22_MONSTERS_V42) {
    assert.equal(ui.formatMonsterNamesZhV42([monster.id]), monster.name);
  }
  assert.equal(ui.formatMonsterNamesZhV42(['unknown_monster']), 'unknown_monster');
  // 1. 20 maps x 3 diffs UI level consistency + TZ WT3 Lv.99 + non-TZ type:'tz' isolation
  const unlockedSlot = {
    seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 99,
    difficulty: 'hell', clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'waypoint', activeWaypointId: 'wp_a2_tunnels',
  };
  for (const diff of ['normal', 'nightmare', 'hell']) {
    for (const wp of ui.WAYPOINT_HUNT_ZONES_V42) {
      ui.resetWaypointUiStateV42();
      ui.selectWaypointPreviewCardV42(wp.waypointId);
      const html = ui.renderWaypointDirectPanelHtmlV42({
        sl: { ...unlockedSlot, difficulty: diff },
        difficulty: diff, tormentTier: 0, heroLevel: 99,
        tzUnlocked: false, activeTerrorAct: 1,
        discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
      });
      const expected = ui.resolveWaypointLevelsV42({
        waypointId: wp.waypointId, difficulty: diff, tormentTier: 0,
        heroLevel: 99, tzUnlocked: false, activeTerrorAct: 1,
      });
      assert.ok(html.includes(`Lv.${expected.effectiveLevel}`), `${wp.waypointId}@${diff} missing Lv.${expected.effectiveLevel}`);
      assert.doesNotMatch(html, /⚡TZ 生效/, 'TZ badge must not appear when tzUnlocked is false');
    }
  }

  // Hell WT3 Lv.99 TZ on Act 5 reaches Lv.99, while non-rotated Act 1 pit stays Lv.85 without TZ badge
  ui.resetWaypointUiStateV42();
  ui.selectWaypointPreviewCardV42('wp_a5_worldstone');
  const tz99Html = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 3, heroLevel: 99,
    tzUnlocked: true, activeTerrorAct: 5,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: true,
  });
  assert.ok(tz99Html.includes('Lv.99'));
  assert.ok(tz99Html.includes('⚡TZ 生效（基础 Lv.85）'));
  assert.ok(tz99Html.includes('基础经验 ×1.55'));
  assert.match(tz99Html, /冠名目标专属特绿/, 'Worldstone hosts V4.6 6C MI target');
  ui.selectWaypointPreviewCardV42('wp_a5_nihlathak');
  const nihlHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 3, heroLevel: 99,
    tzUnlocked: true, activeTerrorAct: 5,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: true,
  });
  assert.doesNotMatch(nihlHtml, /冠名目标专属特绿/, 'Nihlathak must not show fake MI targets');

  ui.selectWaypointPreviewCardV42('wp_a1_pit');
  const nonTzPitHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 3, heroLevel: 99,
    tzUnlocked: true, activeTerrorAct: 5,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(nonTzPitHtml.includes('Lv.85'));
  assert.doesNotMatch(nonTzPitHtml, /⚡TZ 生效/, 'type:tz map outside activeTerrorAct must not claim TZ active');

  verifyWaypointLockedQualAndConfirmGuards(ui, unlockedSlot);
  verifyCodexMiReverseLookupAndBadges(ui, unlockedSlot);
  console.log('[V4.2.0.9 Unit GREEN] M03 UI parity, 18 MI reverse lookups, offline qual & combat status badges passed.');
}

function verifyWaypointLockedQualAndConfirmGuards(ui, unlockedSlot) {
  // 2. Locked map preview + reward separation + MI threshold note
  const lockedPioneer = {
    seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 12,
    difficulty: 'normal', clearedDifficulties: [], unlockedActsByDiff: { normal: [], nightmare: [], hell: [] },
    battleTrackMode: 'expedition',
  };
  ui.resetWaypointUiStateV42();
  ui.selectWaypointPreviewCardV42('wp_a1_crypt');
  const lockedHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: lockedPioneer, difficulty: 'normal', tormentTier: 0, heroLevel: 12,
    tzUnlocked: false, activeTerrorAct: 1,
    discoveredCatalogIds: new Set(['v41_mi_2A_cryptlord_wand']), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(lockedHtml.includes('🔒 未解锁'));
  assert.ok(lockedHtml.includes('D3'));
  assert.ok(lockedHtml.includes('★已收集'));
  assert.ok(lockedHtml.includes('当前可掉'));
  assert.ok(lockedHtml.includes('当前难度/等级暂不可掉'));
  assert.ok(lockedHtml.includes('不等于“无该系抗性”'));

  const lowLevelHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: { ...lockedPioneer, level: 1 }, difficulty: 'normal', tormentTier: 0, heroLevel: 1,
    tzUnlocked: false, activeTerrorAct: 1, discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.doesNotMatch(lowLevelHtml, /当前可掉/, 'Lv.9 map with Lv.1 hero drops at Lv.3, below both named MI thresholds');
  ui.selectWaypointPreviewCardV42('wp_a1_countess');
  const countessHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 0, heroLevel: 85,
    tzUnlocked: false, activeTerrorAct: 1,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(countessHtml.includes('首领材料（仅关底首领）'));
  assert.ok(countessHtml.includes('恐惧之钥'));

  ui.selectWaypointPreviewCardV42('wp_a5_baal');
  const baalHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 0, heroLevel: 85,
    tzUnlocked: false, activeTerrorAct: 1,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(baalHtml.includes('清关固定保底'));
  assert.ok(baalHtml.includes('世界石余烬 +1'));

  verifyWaypointQualAndSwitchConfirmGuards(ui, unlockedSlot);
}

function verifyWaypointQualAndSwitchConfirmGuards(ui, unlockedSlot) {
  // 3a. Normal/NM preserves 3-round (15-wave) initial & 1-round (5-wave) build-change reverify
  const nmCases = [
    [{}, 'locked', '尚未解锁 0/3', false],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:nightmare:wt0': { status: 'verifying', completedRounds: 2 } } }, 'verifying', '验证中 2/3：再稳定完成 1 轮', false],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:nightmare:wt0': { status: 'unlocked', completedRounds: 3 } } }, 'unlocked', '已解锁，离线收益正常', true],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:nightmare:wt0': { status: 'reverify_build_changed', completedRounds: 3, reverifyCompletedWaves: 4 } } }, 'reverify_build_changed', '构筑已变更', false],
  ];
  for (const [slotPatch, expStatus, expSub, expCan] of nmCases) {
    const q = ui.resolveWaypointOfflineQualificationViewV42(slotPatch, 'wp_a2_tunnels', 'nightmare', 0);
    assert.equal(q.status, expStatus);
    assert.equal(q.canSettleOffline, expCan);
    assert.ok(q.detailText.includes(expSub), q.detailText);
  }
  // 3b. Hell v4.9.1 tiered view: 9 rounds (45w) initial & defeat reverify, 3 rounds (15w) build-change reverify
  const qualCases = [
    [{}, 'locked', '尚未解锁 0/9', false],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:hell:wt0': { status: 'verifying', completedRounds: 2 } } }, 'verifying', '验证中 2/9：再稳定完成 7 轮', false],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:hell:wt0': { status: 'unlocked', completedRounds: 9 } } }, 'unlocked', '已解锁，离线收益正常', true],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:hell:wt0': { status: 'reverify_build_changed', completedRounds: 9, reverifyCompletedWaves: 14 } } }, 'reverify_build_changed', '构筑已变更', false],
    [{ waypointOfflineQualByKey: { 'wp_a2_tunnels:hell:wt0': { status: 'reverify_defeat', completedRounds: 9, reverifyCompletedWaves: 0 } } }, 'reverify_defeat', '最近战斗失败', false],
  ];
  for (const [slotPatch, expStatus, expSub, expCan] of qualCases) {
    const q = ui.resolveWaypointOfflineQualificationViewV42(slotPatch, 'wp_a2_tunnels', 'hell', 0);
    assert.equal(q.status, expStatus);
    assert.equal(q.canSettleOffline, expCan);
    assert.ok(q.detailText.includes(expSub), q.detailText);
    if (expStatus === 'reverify_build_changed') {
      assert.equal(q.completedRounds, 9);
      assert.ok(q.detailText.includes('在线稳定完成 3 轮后恢复（14/15 波）'), q.detailText);
    }
    if (expStatus === 'reverify_defeat') {
      assert.equal(q.completedRounds, 9);
      assert.ok(q.detailText.includes('在线稳定完成 9 轮后恢复（0/45 波）'), q.detailText);
    }
  }

  // 4. Confirm/cancel switch guards (locked, stale diff/WT, active special encounter)
  ui.resetWaypointUiStateV42();
  ui.openWaypointSwitchConfirmV42('wp_a2_tunnels', 'hell', 0);
  assert.equal(
    ui.validateWaypointSwitchCommitV42({
      sl: unlockedSlot, draft: ui.getWaypointUiStateV42().confirmDraft,
      currentDifficulty: 'hell', currentTormentTier: 0, activeSpecialEncounter: { kind: 'uber_tristram' },
    }).ok,
    false,
    'Must block waypoint switch during active special encounter',
  );
  assert.equal(
    ui.validateWaypointSwitchCommitV42({
      sl: unlockedSlot, draft: ui.getWaypointUiStateV42().confirmDraft,
      currentDifficulty: 'hell', currentTormentTier: 3, activeSpecialEncounter: null,
    }).ok,
    false,
    'Must reject stale WT confirmation',
  );
  assert.equal(
    ui.validateWaypointSwitchCommitV42({
      sl: unlockedSlot, draft: ui.getWaypointUiStateV42().confirmDraft,
      currentDifficulty: 'hell', currentTormentTier: 0, activeSpecialEncounter: null,
    }).ok,
    true,
  );
  assert.equal(ui.cancelWaypointSwitchConfirmV42(), '[data-wp-request-go="wp_a2_tunnels"]');
  assert.equal(ui.getWaypointUiStateV42().confirmDraft, null);

}

function verifyCodexMiReverseLookupAndBadges(ui, unlockedSlot) {
  // 5. All 18 MIs Codex reverse-lookup + dual-named highlight isolation + return restoration
  for (const mi of ui.ALL_18_MONSTER_INFREQUENTS_V41) {
    const btnHtml = ui.renderCodexMiSourceButtonHtmlV42(mi.catalogId);
    assert.ok(btnHtml.includes(`data-codex-locate-mi="${mi.catalogId}"`), `Missing locate button for ${mi.catalogId}`);
    const retCtx = {
      sourcePane: 'catalog_search', codexTab: 'catalog_search', globalQuery: '',
      section: 'monster_infrequent', mastery: '', actionBase: 'all', keyword: mi.label.slice(0, 4), miCatalogId: mi.catalogId,
    };
    const res = ui.openWaypointPreviewFromCodexV42(mi.catalogId, retCtx);
    assert.equal(res.ok, true, `Reverse lookup failed for ${mi.catalogId}`);
    assert.equal(ui.getWaypointUiStateV42().highlightedMiCatalogId, mi.catalogId);
    assert.equal(ui.getWaypointUiStateV42().previewPanelOpen, true);
    const restored = ui.consumeCodexReturnContextV42();
    assert.deepEqual(restored, retCtx);
    assert.equal(ui.getWaypointUiStateV42().lastReturnedMiId, mi.catalogId);
  }
  // Dual-named highlight isolation on wp_a1_crypt (2A vs 8C)
  ui.openWaypointPreviewFromCodexV42('v41_mi_8C_totem_amulet', {
    sourcePane: 'catalog_search', codexTab: 'catalog_search', globalQuery: '',
    section: 'monster_infrequent', mastery: '', actionBase: 'all', keyword: '8C', miCatalogId: 'v41_mi_8C_totem_amulet',
  });
  const cryptHiHtml = ui.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 0, heroLevel: 85,
    tzUnlocked: false, activeTerrorAct: 1,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.match(cryptHiHtml, /data-wp-mi-item="v41_mi_8C_totem_amulet"[^>]*ring-1 ring-amber-300/);
  assert.doesNotMatch(cryptHiHtml, /data-wp-mi-item="v41_mi_2A_cryptlord_wand"[^>]*ring-1 ring-amber-300/);

  // 6. Combat status & wave summary badges (icons + text, countdowns, world event offline cap)
  const wpSummary = ui.formatCompactWaveSummaryV42({
    sl: { difficulty: 'hell', battleTrackMode: 'waypoint', activeWaypointId: 'wp_a2_tunnels' },
    curr: { depth: 4, name: '遗失古城·古代通道' },
    combat: { waypointWaveNumber: 3, enemies: [{ name: '雷鸣执政官', hp: 500, maxHp: 1000, isElite: true }] },
    tormentTier: 2, activeSpecialEncounter: null, wavesClearedInNode: 2,
  });
  assert.ok(wpSummary.includes('WT2') && wpSummary.includes('第3/5波'));
  const immBadge = ui.formatEnemyResistanceStatusBadgeV42({ immune: true, res: 110, rawBase: 110, elemLabel: '电' });
  const sunBadge = ui.formatEnemyResistanceStatusBadgeV42({ immune: false, res: 85, rawBase: 110, elemLabel: '电' });
  assert.ok(immBadge.includes('🛡 免疫') && immBadge.includes('data-status-kind="immune"'));
  assert.ok(sunBadge.includes('⚡ 已破免') && sunBadge.includes('data-status-kind="sundered"'));
  const timed = ui.formatEnemyTimedStatusesHtmlV42({ lowerResistTicks: 75, poisonDotTicks: 50, burnDotTicks: 25 });
  assert.ok(timed.includes('☠ 降抗 3.0s') && timed.includes('🧪 剧毒 2.0s') && timed.includes('🔥 灼烧 1.0s'));
  assert.ok(ui.formatWorldEventStatusBadgeV42('hell', 100, true).includes('待上线遭遇'));
  assert.equal(ui.formatWorldEventStatusBadgeV42('normal', 100, true), '');
}

async function runBrowserFlow(browser, origin, viewport, label) {
  const { targetId, cdp } = await browser.openTab(`${origin}/`, viewport);
  const evalJs = (expr) => cdp.evalAsync(`return (${expr});`);
  try {
    await cdp.waitFor(`Boolean(document.getElementById('campfireHallModal') || document.getElementById('btnTrackModeWaypoint'))`, 15000);
    // Start a fresh Lv1 character if campfire modal is open
    await evalJs(`(() => {
      const modal = document.getElementById('campfireHallModal');
      if (modal && !modal.classList.contains('hidden')) {
        document.getElementById('btnStartCampfireJourney')?.click();
        document.getElementById('btnConfirmCreateHero')?.click();
      }
      return true;
    })()`);
    await cdp.waitFor(`Boolean(document.getElementById('btnTrackModeWaypoint') && window.ChronicleRuntime?.initialized)`, 15000);

    // A. Locked preview: click waypoint tab without changing expedition combat
    const beforeTrack = await evalJs(`window.ChronicleRuntime.getActiveSlot().battleTrackMode`);
    await evalJs(`document.getElementById('btnTrackModeWaypoint').click()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-browser-root="1"]'))`, 5000);
    const afterPreviewTrack = await evalJs(`window.ChronicleRuntime.getActiveSlot().battleTrackMode`);
    assert.equal(afterPreviewTrack, beforeTrack, `${label}: preview must not mutate battleTrackMode`);

    // Browse Act 2 locked card -> detail opens, go button disabled
    await evalJs(`document.querySelector('[data-wp-act-tab="2"]').click()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-preview="wp_a2_tunnels"]'))`, 5000);
    await evalJs(`document.querySelector('[data-wp-preview="wp_a2_tunnels"]').click()`);
    const lockedGoDisabled = await evalJs(`Boolean(document.querySelector('[data-wp-request-go="wp_a2_tunnels"]')?.disabled)`);
    assert.equal(lockedGoDisabled, true, `${label}: locked waypoint go button must be disabled`);

    // B. Codex 18-MI reverse lookup -> lands on wp_a1_crypt highlighting 8C -> return restores filter!
    await evalJs(`(() => {
      document.querySelector('[data-tab="codex"]')?.click();
      document.querySelector('[data-codex-tab="catalog_search"]')?.click();
      const sec = document.getElementById('selV41CodexSection');
      if (sec) { sec.value = 'monster_infrequent'; sec.dispatchEvent(new Event('change')); }
      return true;
    })()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-codex-locate-mi="v41_mi_8C_totem_amulet"]'))`, 5000);
    await evalJs(`document.querySelector('[data-codex-locate-mi="v41_mi_8C_totem_amulet"]').click()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-detail-card="wp_a1_crypt"]') && document.querySelector('[data-wp-return-codex="1"]'))`, 5000);
    const hasHighlight8C = await evalJs(`document.querySelector('[data-wp-mi-item="v41_mi_8C_totem_amulet"]')?.className.includes('ring-amber-300')`);
    assert.equal(hasHighlight8C, true, `${label}: 8C must be highlighted after Codex reverse lookup`);
    await evalJs(`document.querySelector('[data-wp-return-codex="1"]').click()`);
    await cdp.waitFor(`document.getElementById('selV41CodexSection')?.value === 'monster_infrequent'`, 5000);

    // C. Unlock Act 1 in Normal, open confirm modal -> Escape cancels with zero side effects -> confirm switches!
    await evalJs(`(() => {
      document.querySelector('[data-tab="battle"]')?.click();
      const sl = window.ChronicleRuntime.getActiveSlot();
      sl.unlockedActsByDiff = sl.unlockedActsByDiff || { normal: [], nightmare: [], hell: [] };
      sl.unlockedActsByDiff.normal = [1];
      window.ChronicleRuntime.renderExpeditionAndSlotsUI();
      document.getElementById('btnTrackModeWaypoint')?.click();
      document.querySelector('[data-wp-act-tab="1"]')?.click();
      document.querySelector('[data-wp-preview="wp_a1_crypt"]')?.click();
      return true;
    })()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-request-go="wp_a1_crypt"]') && !document.querySelector('[data-wp-request-go="wp_a1_crypt"]').disabled)`, 5000);
    await evalJs(`document.querySelector('[data-wp-request-go="wp_a1_crypt"]').click()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-confirm-modal="1"]'))`, 5000);

    // Cancel via Escape -> keeps expedition mode and restores focus
    await evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await cdp.waitFor(`!document.querySelector('[data-wp-confirm-modal="1"]')`, 5000);
    assert.equal(await evalJs(`window.ChronicleRuntime.getActiveSlot().battleTrackMode`), 'expedition', `${label}: Escape cancel must keep original mode`);

    // Re-open & confirm -> switches to waypoint mode on wp_a1_crypt Lv.9!
    await evalJs(`document.querySelector('[data-wp-request-go="wp_a1_crypt"]').click()`);
    await cdp.waitFor(`Boolean(document.querySelector('[data-wp-confirm-go="wp_a1_crypt"]'))`, 5000);
    await evalJs(`document.querySelector('[data-wp-confirm-go="wp_a1_crypt"]').click()`);
    await cdp.waitFor(`window.ChronicleRuntime.getActiveSlot().battleTrackMode === 'waypoint' && window.ChronicleRuntime.getActiveSlot().activeWaypointId === 'wp_a1_crypt'`, 5000);

    // Check no horizontal overflow on 390px and zero runtime errors
    const overflowPx = await evalJs(`Math.max(0, document.documentElement.scrollWidth - window.innerWidth)`);
    assert.ok(overflowPx <= 2, `${label}: horizontal overflow ${overflowPx}px`);
    assert.deepEqual(cdp.getPageErrors(), [], `${label}: unexpected page errors`);
    console.log(`[V4.2.0.9 Browser GREEN] ${label} (${viewport.width}x${viewport.height}) M20 flows passed (overflow=${overflowPx}px).`);
  } finally {
    await browser.closeTab(targetId, cdp);
  }
}

try {
  await runUnitChecks();
  const distDir = join(root, 'dist');
  if (!existsSync(join(distDir, 'index.html'))) {
    throw new Error('dist/index.html missing — run `npm run build` before browser verification.');
  }
  const server = await startStaticDistServer(distDir);
  try {
    for (const [viewport, label] of [
      [{ width: 1280, height: 800, mobile: false }, 'Desktop'],
      [{ width: 390, height: 844, mobile: true }, 'Mobile-390px'],
    ]) {
      const browser = await launchChromiumBrowser();
      try {
        await runBrowserFlow(browser, server.origin, viewport, label);
      } finally {
        await browser.shutdown();
      }
    }
  } finally {
    await server.close();
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
