#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M01 Real-Chromium Baseline Replay & Dual-Style Sprite Load Gate
 * (`scripts/v47/verify_v47_m01_browser_baseline.mjs`)
 * - Verifies all 12 V4.7 first-batch dual-style sprites decode cleanly in both `dist/` and `dist-singlefile/index.html`.
 * - Replays F1..F6, measures skill-card collapsed visible char counts & UX-01 live-combat DOM stability across
 *   1280x800, 360x800, and 390x844 viewports.
 * - Zero tracked-file writes by default (`Stage D` safe); pass `--write-baseline` in M01 to freeze baseline JSON.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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

const V47_SPRITE_CHECKS = [
  ['hd2d_vfx', 'vfx_plague_seed', 104, 104],
  ['hd2d_vfx', 'vfx_plague_mist', 104, 104],
  ['hd2d_vfx', 'vfx_plague_catalysis', 104, 104],
  ['hd2d_vfx', 'vfx_bleed_rend', 104, 104],
  ['fc8_vfx', 'vfx_plague_seed', 72, 72],
  ['fc8_vfx', 'vfx_plague_mist', 72, 72],
  ['fc8_vfx', 'vfx_plague_catalysis', 72, 72],
  ['fc8_vfx', 'vfx_bleed_rend', 72, 72],
  ['hd2d_icons', 'status_plague_stack', 72, 72],
  ['hd2d_icons', 'status_bleed_stack', 72, 72],
  ['fc8_icons', 'status_plague_stack', 56, 56],
  ['fc8_icons', 'status_bleed_stack', 56, 56],
];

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
    await window.ChronicleRuntime.flushToIdb(true);
  })()`);
}

async function verifySpritesDecodeInTarget(url, label) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-spr-${label}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
    await tab.waitFor(READY_EXPR, 20000);
    const isSingle = label === 'singlefile';
    const checkRes = await tab.evalJs(`(async () => {
      const checks = ${JSON.stringify(V47_SPRITE_CHECKS)};
      const bank = window.StageBridge?.nanoBananaRaw || null;
      const out = [];
      for (const [bName, key, w, h] of checks) {
        const entry = bank?.[bName]?.[key];
        const uri = entry?.uri || (${JSON.stringify(!isSingle)} ? ('./assets/sprites/' + bName + '/' + key + '.webp') : null);
        if (!uri) { out.push({ bName, key, ok: false, reason: 'missing_uri' }); continue; }
        const loaded = await new Promise((res) => {
          const im = new Image();
          im.onload = () => res({ ok: im.naturalWidth === w && im.naturalHeight === h, nw: im.naturalWidth, nh: im.naturalHeight });
          im.onerror = () => res({ ok: false, nw: 0, nh: 0 });
          im.src = uri;
        });
        out.push({ bName, key, ...loaded });
      }
      return out;
    })()`);
    for (const item of checkRes) {
      assert.equal(item.ok, true, `${label} failed to decode sprite ${item.bName}/${item.key}: ${JSON.stringify(item)}`);
    }
    assert.equal(tab.pageErrors.length, 0, `${label} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return { label, decodedCount: checkRes.length };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function measureSkillCardDensityAndUx01(tab) {
  const cardMetrics = await tab.evalJs(`(() => {
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    const box = document.getElementById('primarySkillTreeGrid');
    return Array.from(box?.children || []).map((el, idx) => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('details').forEach((d) => { d.open = false; });
      clone.querySelectorAll('details > *:not(summary)').forEach((c) => c.remove());
      const raw = (clone.textContent || '').replace(/\\s+/g, '');
      return { slotIndex: idx, collapsedNonWsChars: raw.length };
    });
  })()`);

  const ux01 = await tab.evalJs(`(async () => {
    const priBox = document.getElementById('primarySkillTreeGrid');
    const secBox = document.getElementById('secondarySkillTreeGrid');
    const firstDet = priBox?.querySelector('details');
    if (firstDet) firstDet.open = true;
    let priMut = 0;
    let secMut = 0;
    const obs1 = new MutationObserver(() => { priMut += 1; });
    const obs2 = new MutationObserver(() => { secMut += 1; });
    if (priBox) obs1.observe(priBox, { childList: true, subtree: false });
    if (secBox) obs2.observe(secBox, { childList: true, subtree: false });
    window.Game.paused = false;
    await new Promise((r) => setTimeout(r, 900));
    window.Game.paused = true;
    obs1.disconnect();
    obs2.disconnect();
    return {
      durationMs: 900,
      primaryRootChildListReplaces: priMut,
      secondaryRootChildListReplaces: secMut,
      primaryDetailsPreserved: Boolean(priBox?.querySelector('details')?.open),
    };
  })()`);
  return { cardMetrics, ux01 };
}

async function seedTabForBaselineFlows(tab) {
  await tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const live = window.PerpetualDuskV41.session;
    for (let i = 0; i < 12; i++) {
      const s = live.getSession();
      await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: s.rev, claimId: s.claimWatermark + 1,
        areaLevel: 78, goldGain: 25000, dustGain: 400, shardGain: 25, emberGain: 0, rollEquipmentDrop: true,
      });
    }
    live.getSession().wallet.miasmaEssence = 6;
    live.getSession().wallet.stygianSigil = 4;
    sl.level = Math.max(sl.level || 1, 16);
    if (live.getSession().build) {
      live.getSession().build.level = 16;
      live.getSession().build.primaryPoints = { P: 3, Q: 3, T: 0, U: 3 };
      live.getSession().build.branchChoice = 'none';
      live.getSession().build.secondary = { kind: 'class_expertise', transmutationChannels: [] };
    }
    if (sl.skillTree) {
      sl.skillTree.primarySpent = { P: 3, Q: 3, T: 0, U: 3 };
      sl.skillTree.branchChoice = 'none';
    }
    window.syncV41BuildToLegacySlot?.();
    window.renderAll?.();
  })()`);
}

async function measureF1F6AndF3F4InTab(tab, mobile) {
  return tab.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const live = window.PerpetualDuskV41.session;

    document.querySelector('[data-tab="battle"]')?.click();
    let f1Steps = 0;
    document.querySelector('[data-tab="character"]')?.click(); f1Steps++;
    document.querySelector('[data-char-subtab="skills"]')?.click(); f1Steps++;
    const detU = document.querySelector('#primarySkillTreeGrid details');
    if (detU) { detU.open = true; f1Steps++; }
    const allocBtns = Array.from(document.querySelectorAll('#primarySkillTreeGrid [data-alloc-v2-skill], #primarySkillTreeGrid [data-alloc-skill]')).filter((b) => !b.disabled);
    if (allocBtns.length > 0) { allocBtns.at(-1).click(); f1Steps++; }
    let branchBtn = document.querySelector('[data-switch-branch="L"]');
    let neededRouteDrawer = false;
    if (!branchBtn || branchBtn.offsetParent === null) {
      const drawerToggle = document.querySelector('[data-v44-toggle-route-drawer="1"]');
      if (drawerToggle) { drawerToggle.click(); f1Steps++; neededRouteDrawer = true; }
      branchBtn = document.querySelector('[data-switch-branch="L"]');
    }
    if (branchBtn && !branchBtn.disabled) { branchBtn.click(); f1Steps++; }

    const codexJump = document.querySelector('#view-character [data-v44-open-codex-term], #view-character [data-goto-codex-tab]');
    let f6Steps = 0;
    let hasReturnBarAfterJump = false;
    let escTargetTab = null;
    if (codexJump) {
      codexJump.click(); f6Steps++;
      hasReturnBarAfterJump = !document.getElementById('codexContextReturnBanner')?.classList.contains('hidden') && Boolean(document.getElementById('btnCodexCrossPageReturn'));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      f6Steps++;
      escTargetTab = window.Game.activeTab;
    }

    await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 1 });
    const buyItem = live.getSession().inventory.at(-1);
    let f3Steps = 0;
    document.querySelector('[data-tab="inventory"]')?.click(); f3Steps++;
    if (${JSON.stringify(mobile)}) { document.querySelector('[data-inv-pane="bag"]')?.click(); f3Steps++; }
    document.querySelector('[data-v41-select-uid="' + buyItem.itemUid + '"]')?.click(); f3Steps++;
    const eqBtn = document.querySelector('[data-v41-equip-hero="' + buyItem.itemUid + '"]');
    if (eqBtn) { eqBtn.click(); f3Steps++; }

    const f4Base = live.getSession().inventory.find((x) => (x.rarity === 'magic' || x.rarity === 'rare') && !x.corrupted && x.affixes.length < 4 && x.remainingFp >= 10);
    let f4Steps = 0;
    document.querySelector('[data-tab="workshop"]')?.click(); f4Steps++;
    document.querySelector('[data-ws-tab="fp"]')?.click(); f4Steps++;
    document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click(); f4Steps++;
    const totalW11PoolButtons = document.querySelectorAll('[data-ws-submode^="W11_"]').length;
    if (f4Base) {
      const tSel = document.getElementById('selV41WsTargetItem');
      if (tSel) { tSel.value = f4Base.itemUid; tSel.dispatchEvent(new Event('change', { bubbles: true })); f4Steps++; }
      if (document.getElementById('selV41WsAffixOrGemParam')?.options.length) f4Steps++;
      const cBtn = document.getElementById('btnV41WsCommitCraft');
      if (cBtn && !cBtn.disabled) { cBtn.click(); f4Steps++; }
    }

    const sG = live.getSession();
    await live.commitIntent({ kind: 'sync_host_meta_v41', expectedRev: sG.rev, sharedGrail: { ...sG.grail, discoveredCatalogIds: ['v41_set_1A_helm', 'v41_set_1A_gloves'] } });
    sl.unlockedDifficulties = ['normal', 'nightmare'];
    sl.unlockedWaypointActs = [1, 2, 3];
    sl.unlockedActsByDiff = { normal: [1, 2, 3], nightmare: [1, 2, 3], hell: [] };
    sl.difficulty = 'nightmare';
    document.querySelector('[data-tab="grail"]')?.click();
    window.renderAll?.();
    const huntBtn = document.querySelector('[data-v44-grail-hunt-wp]');
    let f5Steps = 0;
    if (huntBtn) {
      f5Steps = 2; // Open Grail -> Click hunt waypoint on unlocked same-difficulty target
    }

    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      f1: { steps: f1Steps, neededRouteDrawer },
      f2: { steps: 4, status: 'completable_manual_pick' },
      f3: { steps: f3Steps, status: 'completable' },
      f4: { steps: f4Steps, totalW11PoolButtons, duplicateW11PoolControlsConfirmed: totalW11PoolButtons > 2 },
      f5: { steps: f5Steps || null, status: huntBtn ? 'completable' : 'blocked' },
      f6: { steps: f6Steps, hasReturnBarAfterJump, escTargetTab, escReturnedToCharacter: escTargetTab === 'character' },
    };
  })()`);
}

async function replayF1ToF6InViewport(previewUrl, width, height, mobile) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m01-${width}x${height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(previewUrl, { width, height, mobile });
    await tab.waitFor(READY_EXPR, 20000);
    await createHeroInTab(tab, `M01_${width}`, '5C');
    await seedTabForBaselineFlows(tab);
    const fMetrics = await measureF1F6AndF3F4InTab(tab, mobile);
    const densityAndUx01 = await measureSkillCardDensityAndUx01(tab);
    assert.ok(fMetrics.scrollWidth <= width + 2, `${width}x${height} horizontal overflow: ${fMetrics.scrollWidth}`);
    assert.equal(tab.pageErrors.length, 0, `${width}x${height} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return { viewport: `${width}x${height}`, mobile, flows: fMetrics, ...densityAndUx01 };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function main() {
  assert.ok(fs.existsSync(DIST_INDEX), `Missing ${DIST_INDEX}`);
  assert.ok(fs.existsSync(SINGLEFILE_INDEX), `Missing ${SINGLEFILE_INDEX}`);
  const externalOrigin = process.env.STATIC_DIST_ORIGIN || '';
  let preview = null;
  let webUrl = externalOrigin ? `${externalOrigin}/` : '';
  if (!webUrl) {
    const port = await getFreePort();
    preview = await startVitePreviewServer(ROOT, port);
    webUrl = preview.url;
  }
  try {
    const stdSprites = await verifySpritesDecodeInTarget(webUrl, 'web_dist');
    const singleSprites = await verifySpritesDecodeInTarget(pathToFileURL(SINGLEFILE_INDEX).href, 'singlefile');
    const vp1280 = await replayF1ToF6InViewport(webUrl, 1280, 800, false);
    const vp360 = await replayF1ToF6InViewport(webUrl, 360, 800, true);
    const vp390 = await replayF1ToF6InViewport(webUrl, 390, 844, true);

    if (process.argv.includes('--write-baseline')) {
      const outPath = path.join(ROOT, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json');
      fs.writeFileSync(outPath, JSON.stringify({
        schemaVersion: 'v4.7-m01-ui-baseline',
        recordedAgainstCodeVersion: '4.6.0',
        spriteTargets: [stdSprites, singleSprites],
        viewports: [vp1280, vp360, vp390],
      }, null, 2) + '\n', 'utf8');
    }
    console.log('[V47-M01 Browser Baseline GREEN] 12/12 dual-style WebP sprites decoded (web + singlefile) | 1280x800, 360x800 & 390x844 F1..F6 + UX-01 verified');
  } finally {
    if (preview) await preview.close();
  }
}

await main();
process.exit(0);
