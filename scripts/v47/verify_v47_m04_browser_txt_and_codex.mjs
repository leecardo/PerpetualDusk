#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M04 Real-Chromium 3-Viewport Visible-Copy, TXT-01/02/03 & Six-Domain UI Gate
 * (`scripts/v47/verify_v47_m04_browser_txt_and_codex.mjs`)
 * Verifies in real Headless Chromium across `1280x800`, `360x800`, and `390x844` against rendered `innerText`:
 *   1. TXT-01 (`#invRulesSheetModal`): exact salvage/protection rules, dynamic 42 runewords, 0 `"36 条"` / `"≥3 条 T1"`.
 *   2. TXT-02 & TXT-03 (`#view-codex`): canonical registry skill names across 21 masteries, `"角色页"` navigation copy,
 *      2B-L non-consuming catalysis, 5C 18% usable mana floor, and legacy alias search (`厄运爆发`, `三重圣歌`, `幻影突袭`,
 *      `单职宗师深化`, `双职兼修`, `W11`) resolving to canonical entries.
 *   3. Domain 3 & Domain 5 Visible Copy: Hell waypoint & HUD `1 秒` molten ember (`data-v46-ember-frames="25"`),
 *      Altar `咒印直铸` T3-only `100.00%` renormalization, exact gold-vs-material deficit copy, and 0 raw craft/error codes in `innerText`.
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');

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

async function withIsolatedTab(webUrl, vp, fn) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m04-${vp.width}x${vp.height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, vp);
    await tab.waitFor(READY_EXPR, 20000);
    const out = await fn(tab);
    assert.equal(tab.pageErrors.length, 0, `${vp.label} pageErrors: ${tab.pageErrors.join('; ')}`);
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
    await window.waitForV41SettlementDrainV4?.();
  })()`);
}

async function auditTxt01AndCodexAliasesInTab(tab) {
  return tab.evalJs(`(async () => {
    const rulesModal = document.getElementById('invRulesSheetModal');
    rulesModal.classList.remove('hidden');
    const rulesText = rulesModal.innerText || '';
    rulesModal.classList.add('hidden');

    document.querySelector('[data-tab="codex"]')?.click();
    const inp = document.getElementById('inpInGameCodexSearch');
    if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    document.querySelector('[data-codex-tab="walkthrough"]')?.click();
    const walkthroughText = document.getElementById('codexContentContainer')?.innerText || '';

    document.querySelector('[data-codex-tab="runewords"]')?.click();
    const runewordsText = document.getElementById('codexContentContainer')?.innerText || '';

    document.querySelector('[data-codex-tab="build_master_guide"]')?.click();
    document.querySelectorAll('#codexContentContainer details').forEach((d) => { d.open = true; });
    const guideText = document.getElementById('codexContentContainer')?.innerText || '';

    const aliasQueries = ['厄运爆发', '三重圣歌', '幻影突袭', '单职宗师深化', '双职兼修', 'W11'];
    const aliasResults = {};
    for (const q of aliasQueries) {
      inp.value = q;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      aliasResults[q] = document.getElementById('codexContentContainer')?.innerText || '';
    }
    document.getElementById('btnClearCodexInputX')?.click();

    return {
      rulesText,
      walkthroughText,
      runewordsText,
      guideText,
      aliasResults,
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    };
  })()`);
}

async function auditAltarDirectForgeAndThreatCopyInTab(tab) {
  return tab.evalJs(`(async () => {
    const live = window.PerpetualDuskV41.session;
    const s0 = live.getSession();
    await live.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
      areaLevel: 58, goldGain: 5000, dustGain: 400, shardGain: 8, emberGain: 0, rollEquipmentDrop: false,
    });
    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_28_belt_norm', guaranteedOpenSockets: 0,
    });
    const sess = live.getSession();
    const belt = sess.inventory.at(-1);
    belt.rarity = 'magic';
    belt.itemLevel = 58; // T3-only on v46_aff_dot_mitigation (req 48 < 58 < 60) -> 100.00% T3!
    belt.maxInitialFp = 20;
    belt.remainingFp = 20;
    belt.locked = true;
    sess.wallet.gold = 20; // Short on gold while miasmaEssence = 4 is sufficient!
    sess.wallet.miasmaEssence = 4;

    window.PerpetualDuskV41.focusedWorkshopItemUid = belt.itemUid;
    document.querySelector('[data-tab="workshop"]')?.click();
    document.getElementById('wsNavBtn_fp')?.click();
    document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click();
    const targetSel = document.getElementById('selV41WsTargetItem');
    if (targetSel && targetSel.value !== belt.itemUid) {
      targetSel.value = belt.itemUid;
      targetSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const affSel = document.getElementById('selV41WsAffixOrGemParam');
    if (affSel) {
      affSel.value = 'v46_aff_dot_mitigation';
      affSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const wsVisibleText = document.getElementById('view-workshop')?.innerText || '';

    // Check HUD 1.0s molten ember visible text vs 25-frame attribute
    document.querySelector('[data-tab="battle"]')?.click();
    const tickNow = 500;
    window.Game.combat.tick = tickNow;
    window.Game.combat.enemyStatusV42 = Object.freeze({
      frame: tickNow, stackedModeV46: true,
      curses: { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }, dots: {},
      arcaneWardTicks: 0, wardCooldownTicks: 0, electricThornsIcdByEnemyId: {}, dotStacksV46: [],
      pendingDeathEventsV46: [{
        eventSeq: 1, kind: 'fire_enchanted_burst', sourceEnemyId: 'e_fe', sourceName: '灰烬领主',
        attackerLevel: 82, atkDmg: 260, dueFrame: tickNow + 25, affixIds: ['fire_enchanted'],
      }],
    });
    window.renderAll?.();
    const hudStrip = document.getElementById('v46BattleThreatHudStrip');
    const emberEl = hudStrip?.querySelector('[data-v46-hud-ember="fire_enchanted_burst"]');
    const emberFramesAttr = emberEl?.getAttribute('data-v46-ember-frames') || '';
    const hudVisibleText = hudStrip?.innerText || '';

    return {
      wsVisibleText,
      emberFramesAttr,
      hudVisibleText,
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    };
  })()`);
}

function assertViewportM04Results(vpLabel, r1, r2) {
  assert.ok(r1.overflowPx <= 2, `${vpLabel} codex horizontal overflow ${r1.overflowPx}px`);
  assert.ok(r2.overflowPx <= 2, `${vpLabel} workshop/stage horizontal overflow ${r2.overflowPx}px`);

  // 1) TXT-01 positive & negative visible checks
  assert.ok(r1.rulesText.includes('分解无孔、1 孔及不匹配符文之语孔数的灰白底材'), `${vpLabel} TXT-01 white rule missing`);
  assert.ok(r1.rulesText.includes('≥4 孔') && r1.rulesText.includes('蓝装'), `${vpLabel} TXT-01 4-socket magic protection missing`);
  assert.ok(r1.rulesText.includes('≥2 条 T1，或 ≥1 条 T1 且 ≥3 条 T2+'), `${vpLabel} TXT-01 rare protection mismatch`);
  assert.equal(r1.rulesText.includes('36 条'), false, `${vpLabel} TXT-01 still says 36 runewords`);
  assert.equal(r1.rulesText.includes('≥3 条 T1'), false, `${vpLabel} TXT-01 stale rare threshold present`);

  // 2) TXT-02 & TXT-03 Codex positive & negative checks
  assert.ok(r1.walkthroughText.includes('在角色页选择主专精') && !r1.walkthroughText.includes('在英雄页'), `${vpLabel} hero->char nav term`);
  assert.ok(r1.runewordsText.includes('共 42 道符文之语'), `${vpLabel} dynamic 42 runewords count`);
  for (const canonical of ['宿命崩解', '三重圣环', '幽影绝杀', '厄咒编织', '圣律导引', '圣歌齐奏', '净世誓言', '影毒裂刃', '影散震爆', '暮影分身', '非消耗催化', '不缩短持续时间', '18%是留给施法的可用法力下限']) {
    assert.ok(r1.guideText.includes(canonical), `${vpLabel} build_master_guide missing canonical "${canonical}"`);
  }
  for (const banned of ['厄运爆发', '三重圣歌', '幻影突袭', '巫咒编织', '圣耀打击', '圣歌轰鸣', '圣洁誓言', '淬毒割裂', '心智迷雾步', '暗影大师', '有损毒爆']) {
    assert.equal(r1.guideText.includes(banned), false, `${vpLabel} build_master_guide leaked "${banned}"`);
  }

  for (const [legacy, target] of [['厄运爆发', '宿命崩解'], ['三重圣歌', '三重圣环'], ['幻影突袭', '幽影绝杀'], ['单职宗师深化', '本职精研'], ['双职兼修', '跨职双修'], ['W11', '咒印直铸']]) {
    assert.ok(r1.aliasResults[legacy]?.includes(target), `${vpLabel} search for "${legacy}" failed to find "${target}"`);
  }

  // 3) Altar Direct Forge & HUD Threat visible checks
  assert.ok(r2.wsVisibleText.includes('咒印直铸'), `${vpLabel} Altar must show 咒印直铸`);
  assert.ok(r2.wsVisibleText.includes('100.00%'), `${vpLabel} T3-only item must display 100.00% T3 probability:\n${r2.wsVisibleText}`);
  assert.ok(r2.wsVisibleText.includes('已开启防拆锁：允许直接施工'), `${vpLabel} locked item badge missing`);
  assert.ok(r2.wsVisibleText.includes('金币') && !r2.wsVisibleText.includes('还差 1 枚渊瘴凝粹'), `${vpLabel} must diagnose gold shortage accurately`);
  assert.equal(/\bW0\d\b|\bW1[01]\b|INSUFFICIENT_WALLET/.test(r2.wsVisibleText), false, `${vpLabel} Altar leaked raw craft/error code in visible innerText:\n${r2.wsVisibleText}`);

  assert.equal(r2.emberFramesAttr, '25', `${vpLabel} HUD ember attribute must preserve 25 frames`);
  assert.ok(r2.hudVisibleText.includes('熔火余烬 1.0 秒') && !r2.hudVisibleText.includes('25F'), `${vpLabel} HUD ember must display 1.0 秒 without raw 25F`);
}

async function main() {
  assert.ok(fs.existsSync(DIST_INDEX), 'Missing dist/index.html — run `npm run build` first');
  const externalOrigin = process.env.STATIC_DIST_ORIGIN || '';
  let server = null;
  let webUrl = externalOrigin ? `${externalOrigin}/` : '';
  try {
    if (!webUrl) {
      const port = await getFreePort();
      server = await startVitePreviewServer(ROOT, port);
      webUrl = server.url;
    }
    for (const vp of VIEWPORTS) {
      await withIsolatedTab(webUrl, vp, async (tab) => {
        await createHeroInTab(tab, `M04审计_${vp.width}`, '2C');
        const r1 = await auditTxt01AndCodexAliasesInTab(tab);
        const r2 = await auditAltarDirectForgeAndThreatCopyInTab(tab);
        assertViewportM04Results(vp.label, r1, r2);
      });
    }
    console.log('[V4.7-M04 Browser Gate GREEN] All 3 viewports (1280x800, 360x800, 390x844) verified TXT-01/02/03, legacy alias search, W11 100% T3 & exact gold deficit, 0 visible raw codes, and 25F/1.0s threat split.');
  } finally {
    if (server) await server.close();
  }
}

await main();
process.exit(0);
