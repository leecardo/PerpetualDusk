#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 (M09) · Deterministic + Real-Chromium Browser Copy, Group-5 4-State Source Tree,
 * Endgame 3-State Separation, Multi-Window / Save-Failure / Import Error & 1280 / 390 / 320 / 200%-Zoom A11y Gate
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { launchIsolatedPerfBrowserV49 } from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function verifyGroup5FourStatesCore(api) {
  const baseBuild = {
    level: 65, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 5, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 40, dex: 40, vit: 70, ene: 80 }, activeSlotReplacements: [],
  };
  const gNone = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: baseBuild } })[4];
  assert.equal(gNone.rows.length, 3);
  assert.equal(gNone.rows[2].labelZh, '持续技能与机关');
  assert.equal(gNone.rows[2].valueZh, '暂无加成');
  assert.equal(gNone.rows[2].sourceZh, '');
  assert.doesNotMatch(gNone.headlineZh, /场脉冲/);

  const bOrbit1 = {
    ...baseBuild,
    secondary: { kind: 'dual_class', secondaryClassId: 'c3_arcanist', secondaryMasteryId: '3A', resonanceChoiceId: '3a_r_orbit', transmutationChannels: [] },
    secondaryPoints: { r: 1, t: 0, inh: 0, k: 0 },
  };
  const gOrbit1 = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: bOrbit1 } })[4];
  assert.match(gOrbit1.rows[2].valueZh, /^星轨伤害 \+/);
  assert.doesNotMatch(gOrbit1.rows[2].valueZh, /\+0%/);
  assert.equal(gOrbit1.rows[2].sourceZh, '副专精共鸣');
  assert.ok(gOrbit1.headlineZh.includes(gOrbit1.rows[2].valueZh));

  const secWithPeriod = api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) =>
    m.transmutationChannels.some((c) => c.outputStat === 'field_period_speed'),
  );
  const periodCh = secWithPeriod.transmutationChannels.find((c) => c.outputStat === 'field_period_speed');
  const bPeriod = {
    ...baseBuild,
    secondary: { kind: 'dual_class', secondaryClassId: secWithPeriod.classId, secondaryMasteryId: secWithPeriod.masteryId, transmutationChannels: [{ channelId: periodCh.channelId, points: 10 }] },
    secondaryPoints: { r: 0, t: 10, inh: 0, k: 0 },
  };
  const gPeriod0 = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: bPeriod, commandPerm: 0 } })[4];
  const gPeriod120 = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: bPeriod, commandPerm: 120 } })[4];
  assert.match(gPeriod0.rows[2].valueZh, /^自然领域触发间隔缩短 /);
  assert.equal(gPeriod0.rows[2].sourceZh, '副专精转化');
  assert.notEqual(gPeriod0.rows[2].valueZh, gPeriod120.rows[2].valueZh);

  const b8aResOnly = {
    ...baseBuild,
    secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8A', resonanceChoiceId: '8a_r_field', transmutationChannels: [] },
    secondaryPoints: { r: 10, t: 0, inh: 0, k: 0 },
  };
  const gBothResOnly = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: b8aResOnly } })[4];
  assert.match(gBothResOnly.rows[2].valueZh, /^领域伤害 \+.+ · 自然领域触发间隔缩短 .+/);
  assert.equal(gBothResOnly.rows[2].sourceZh, '副专精共鸣');

  const resNoPeriod = secWithPeriod.resonanceChoices.find((c) => (api.RESONANCE_PROFILES_BY_ID_V44[c.choiceId]?.fieldPulseRatio ?? 0) > 0);
  const bBothSources = {
    ...bPeriod, secondary: { ...bPeriod.secondary, resonanceChoiceId: resNoPeriod.choiceId },
    secondaryPoints: { r: 8, t: 10, inh: 0, k: 0 },
  };
  const gBothSources = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: bBothSources, commandPerm: 80 } })[4];
  assert.match(gBothSources.rows[2].valueZh, /伤害 \+.+ · 自然领域触发间隔缩短 /);
  assert.equal(gBothSources.rows[2].sourceZh, '副专精共鸣、副专精转化');
}

async function verifyImportErrorsAndEndgameThreeStates(api) {
  const fmtErr = api.formatArchiveImportErrorForPlayerV49(new Error('PD-CHRONICLE 格式错误'));
  const conflictErr = api.formatArchiveImportErrorForPlayerV49(new Error('本地已有不同记录'));
  const quotaErr = api.formatArchiveImportErrorForPlayerV49(new Error('QuotaExceededError'));
  assert.match(fmtErr, /格式不支持/);
  assert.match(conflictErr, /不同的存档记录/);
  assert.match(quotaErr, /存储空间不足/);

  const ctx = createIsolatedViewportContext('<div id="v42EndgameWorkbench"></div>', 1280, 800);
  installMiniDomParserV42(ctx, 1280, 800);
  MiniElement.prototype.focus = () => {};
  MiniElement.prototype.remove = function () { this.parentNode?.removeChild?.(this); };
  ctx.document.body.append = (...nodes) => nodes.forEach((n) => ctx.document.body.appendChild(n));
  const savedDoc = globalThis.document;
  globalThis.document = ctx.document;
  try {
    const ui = new api.EndgameUiV42();
    // 1) Unbound / unavailable quote -> '暂时无法查看费用，无法开启秘境'
    ui.bind(null);
    const unavailTxt = ctx.document.getElementById('v42EndgameWorkbench').textContent;
    assert.ok(unavailTxt.includes('暂时无法查看费用，无法开启秘境'));
    assert.doesNotMatch(unavailTxt, /\.15|驱动尚未接线|等待内核补钥/);

    // 2) Paid awaiting recovery + 3) Unknown commit outcome -> '上次操作的结果尚未确认，请勿重复支付' + recovery pointer
    const state = {
      scopeId: 'normal:s1:h1', hasActiveLease: true, quotes: [], keyQuotes: [],
      encounter: { runId: 'r1', title: '混沌红门', phase: 'active', waveNumber: 2, totalWaves: 3, pendingRewards: [] },
      entitlement: null, offline: null,
    };
    ui.bind({
      read: () => state,
      execute: async () => { throw new Error('network_interrupt'); },
    });
    const paidTxt = ctx.document.getElementById('v42EndgameWorkbench').textContent;
    assert.ok(paidTxt.includes('已支付场次：混沌红门') && paidTxt.includes('第 2/3 波'));
    ui.handle('resume', ctx.document.getElementById('v42EndgameWorkbench'));
    await ui.commit();
    const unknownTxt = ctx.document.getElementById('v42EndgameWorkbench').textContent;
    assert.ok(unknownTxt.includes('上次操作的结果尚未确认，请勿重复支付'));
    assert.ok(unknownTxt.includes('已支付场次'));
  } finally {
    globalThis.document = savedDoc;
  }
}

async function verifyDeterministicM09Rules() {
  const { api, cleanup } = loadCoreSimBundleV43(`
    export { formatArchiveImportErrorForPlayerV49 } from './src/ui-shell/controllers/bundleArchiveUiV42.ts';
    export { EndgameUiV42 } from './src/ui-shell/controllers/endgameUiV42.ts';
  `);
  try {
    verifyGroup5FourStatesCore(api);
    await verifyImportErrorsAndEndgameThreeStates(api);
  } finally {
    cleanup();
  }
}

async function seedM09HeroOnce(br, origin) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800, dpr: 1 });
  const campArchText = await p.evalJs(`(async () => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('Seed wait timeout: hasChar=' + ChronicleRuntime?.hasActiveCharacter?.() + ' hero=' + PerpetualDuskV41?.session?.getSession?.()?.heroMeta?.heroName + ' toast=' + (document.getElementById('toastContainer')?.innerText ?? ''));
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase === 'ACTIVE'));
    document.getElementById('btnCampfireOpenArchiveManage')?.click();
    await wait(() => (document.getElementById('campfireArchiveStatusHint')?.textContent ?? '').includes('完整存档备份'));
    const archTxt = document.getElementById('campfireArchiveManageModal')?.innerText ?? '';
    document.getElementById('btnCloseCampfireArchiveManage')?.click();
    if (!ChronicleRuntime.hasActiveCharacter()) {
      document.getElementById('inpV41HeroName').value = '文案巡检员';
      document.getElementById('selV41Domain').value = 'normal';
      document.getElementById('selV41MasteryId').value = '8C';
      document.getElementById('btnV41CreateFreshHero').click();
    }
    await wait(() => Boolean(ChronicleRuntime.hasActiveCharacter() && PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '文案巡检员'));
    const sl = ChronicleRuntime.getActiveSlot();
    sl.level = 30;
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    await PerpetualDuskV41.session?.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb(true);
    return archTxt;
  })()`);
  assert.ok(campArchText.includes('完整存档备份'));
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
}

async function evalViewportCopyFlow(p, zoomCss) {
  return p.evalJs(`(async (zoomCss) => {
    if (zoomCss) document.documentElement.style.zoom = zoomCss;
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('Wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.session?.getSession?.()?.heroMeta?.heroName === '文案巡检员'));
    SanctuaryBuildAndCodex?.openCampfireHall?.();
    document.getElementById('btnCampfireOpenArchiveManage')?.click();
    await wait(() => (document.getElementById('campfireArchiveStatusHint')?.textContent ?? '').includes('完整存档备份'));
    const campArchText = document.getElementById('campfireArchiveManageModal')?.innerText ?? '';
    document.getElementById('btnCloseCampfireArchiveManage')?.click();
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    const pauseBtn = document.getElementById('btnTogglePause');
    const speedBtn = document.getElementById('btnCycleSpeed');
    const psBtn = document.getElementById('btnTogglePowerSave');
    const topbarReachable = [pauseBtn, speedBtn, psBtn].every((b) => b && b.getBoundingClientRect().width >= 24 && b.getBoundingClientRect().height >= 24);
    Game.paused = false;
    pauseBtn.click();
    const toastPause = document.getElementById('toastContainer')?.innerText ?? '';
    pauseBtn.click();
    const toastResume = document.getElementById('toastContainer')?.innerText ?? '';
    Game.paused = true;
    const tickBadgeTxt = document.getElementById('tickCounterBadge')?.textContent ?? '';
    const sl = ChronicleRuntime.getActiveSlot();
    sl.level = 30;
    sl.secondaryMastery = '';
    sl.charBuild.allocationVersion = 1;
    sl.charBuild.secSkills = [0, 0, 0, 0];
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    document.querySelector('[data-tab="character"]').click();
    SanctuaryBuildAndCodex.renderCharacterSheetView();
    const charOvTxt = document.getElementById('charStaticDiagnosticsPanel')?.innerText ?? '';
    document.querySelector('[data-char-subtab="details"]').click();
    const charDetailsBefore = document.getElementById('charPaneDetails')?.innerText ?? '';
    const g5BeforeEl = document.querySelector('[data-detail-key="v44-source-tree:summon_and_fields"]');
    if (g5BeforeEl) g5BeforeEl.open = true;
    const g5BeforeTxt = g5BeforeEl?.innerText ?? '';
    sl.secondaryMastery = 'horadric_arcanist';
    sl.charBuild.allocationVersion = 1;
    sl.charBuild.secMode = 'dual_class';
    sl.charBuild.secDoctrine = 'A';
    sl.charBuild.secResId = '3a_r_orbit';
    sl.charBuild.secSkills = [6, 0, 0, 0];
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    SanctuaryBuildAndCodex.renderCharacterSheetView();
    const g5El = document.querySelector('[data-detail-key="v44-source-tree:summon_and_fields"]');
    if (g5El) g5El.open = true;
    const g5AfterOrbit = g5El?.innerText ?? '';
    const live = PerpetualDuskV41.session;
    const cur = live.getSession();
    live.session = { ...cur, wallet: { ...cur.wallet, runes: { ...cur.wallet.runes, R08: 5 }, gems: {} } };
    document.querySelector('[data-tab="inventory"]').click();
    document.getElementById('btnShowMaterialsTab').click();
    document.querySelector('[data-mat-subtab="runes"]').click();
    renderAll();
    const runeBannerTxt = document.getElementById('invRuneCombineRuleBanner')?.textContent ?? '';
    document.querySelector('[data-mat-subtab="gems"]').click();
    const gemsPaneTxt = document.getElementById('invMatGemsSection')?.innerText ?? '';
    document.querySelector('[data-mat-subtab="jewels"]').click();
    const jewelsPaneTxt = document.getElementById('invMatJewelsSection')?.innerText ?? '';
    document.querySelector('[data-tab="workshop"]').click();
    document.querySelector('[data-ws="pandemonium"]').click();
    const prodEgTxt = document.getElementById('v42EndgameWorkbench')?.innerText ?? '';
    const docOverflowPx = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const forbiddenVisible = /Rev #|25fps|Tick #|单活租约|双库整档|双域隔离|已提交水位|驱动尚未接线|等待 \\.15|等待内核补钥|持久化后端|回读校验/.test(
      [campArchText, charOvTxt, charDetailsBefore, g5BeforeTxt, g5AfterOrbit, runeBannerTxt, gemsPaneTxt, jewelsPaneTxt, prodEgTxt].join('\\n'),
    );
    return { campArchText, topbarReachable, toastPause, toastResume, tickBadgeTxt, charOvTxt, charDetailsBefore, g5BeforeTxt, g5AfterOrbit, runeBannerTxt, gemsPaneTxt, jewelsPaneTxt, prodEgTxt, docOverflowPx, forbiddenVisible };
  })(${JSON.stringify(zoomCss)})`);
}

async function verifyBrowserFlowsOnViewport(br, origin, vp, zoomCss = '') {
  const p = await br.openPage(`${origin}/`, vp);
  const res = await evalViewportCopyFlow(p, zoomCss);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
  assert.ok(res.campArchText.includes('完整存档备份'));
  assert.equal(res.topbarReachable, true, `Topbar buttons must be reachable on ${vp.width}w`);
  assert.ok(res.toastPause.includes('战斗已暂停'));
  assert.ok(res.toastResume.includes('战斗已继续'));
  assert.match(res.tickBadgeTxt, /^战斗时间 \d+\.\d 秒$/);
  assert.ok(res.charOvTxt.includes('查看战斗详情'));
  assert.ok(res.charDetailsBefore.includes('战斗属性与加成详情'));
  assert.ok(res.g5BeforeTxt.includes('暂无加成'));
  assert.ok(res.g5AfterOrbit.includes('星轨伤害 +') && res.g5AfterOrbit.includes('来源：副专精共鸣') && !res.g5AfterOrbit.includes('暂无加成'));
  assert.ok(res.runeBannerTxt.includes('还缺'));
  assert.ok(res.gemsPaneTxt.includes('一键合成高阶宝石') && !res.gemsPaneTxt.includes('原子'));
  assert.ok(!res.jewelsPaneTxt.includes('60 槽'));
  assert.equal(res.docOverflowPx, 0, `Horizontal overflow on ${vp.width}x${vp.height} (zoom=${zoomCss || '1'}): ${res.docOverflowPx}px`);
  assert.equal(res.forbiddenVisible, false);
}

async function verifyDualWindowSaveErrorAndExpertBoundary(br, origin) {
  const tabA = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const tabB = await br.openPage(`${origin}/`, { width: 390, height: 844, dpr: 3, mobile: true, allowStandby: true });
  const standbyInfo = await tabB.evalJs(`(async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end) {
      const s = PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.();
      if (s && s.phase === 'STANDBY' && s.knownOwnerId) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const ov = document.getElementById('v41TabLeaseOverlay');
    return {
      text: ov?.innerText ?? '',
      hasTakeover: Boolean(document.getElementById('btnTabLeaseTakeover')),
      overflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    };
  })()`);
  assert.ok(standbyInfo.text.includes('游戏正在另一窗口运行'));
  assert.equal(standbyInfo.hasTakeover, true);
  assert.equal(standbyInfo.overflowPx, 0);

  await tabA.evalJs(`(() => { window.__origFlushM09 = ChronicleRuntime.flushToIdb.bind(ChronicleRuntime); ChronicleRuntime.flushToIdb = async () => false; })()`);
  await tabB.evalJs(`document.getElementById('btnTabLeaseTakeover')?.click()`);
  const saveErrInfo = await tabA.evalJs(`(async () => {
    const end = Date.now() + 10000;
    while (Date.now() < end) {
      const s = PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.();
      if (s && s.subState === 'save_error') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    ChronicleRuntime.flushToIdb = window.__origFlushM09;
    const ov = document.getElementById('v41TabLeaseOverlay');
    return { text: ov?.innerText ?? '', hasRetrySave: Boolean(document.getElementById('btnTabLeaseRetrySave')) };
  })()`);
  assert.ok(saveErrInfo.text.includes('进度尚未保存，请勿关闭此窗口'));
  assert.equal(saveErrInfo.hasRetrySave, true);
  assert.doesNotMatch(saveErrInfo.text, /RETURNED_FALSE|持久化后端|回读校验/);

  await tabA.evalJs(`document.getElementById('btnTabLeaseRetrySave')?.click()`);
  const expertBoundaryTxt = await tabA.evalJs(`(async () => {
    const end = Date.now() + 8000;
    while (Date.now() < end && PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase !== 'ACTIVE') await new Promise((r) => setTimeout(r, 40));
    document.getElementById('btnHudOpenV41Panel')?.click();
    return document.getElementById('v41ArchiveBoundaryBannerV47')?.innerText ?? '';
  })()`);
  assert.ok(expertBoundaryTxt.includes('普通与专家模式分别记录') && expertBoundaryTxt.includes('上次保存的进度'));
  assert.deepEqual(tabA.pageErrors, []);
  assert.deepEqual(tabB.pageErrors, []);
  await tabB.closeTab();
  await tabA.closeTab();
}

await verifyDeterministicM09Rules();
const extOrigin = process.env.STATIC_DIST_ORIGIN;
const srv = extOrigin ? null : await startStaticDistServer(path.join(ROOT, 'dist'));
const origin = extOrigin || srv.origin;
const br = await launchIsolatedPerfBrowserV49();
try {
  await seedM09HeroOnce(br, origin);
  await verifyBrowserFlowsOnViewport(br, origin, { width: 1280, height: 800, dpr: 1 });
  await verifyBrowserFlowsOnViewport(br, origin, { width: 390, height: 844, dpr: 3, mobile: true });
  await verifyBrowserFlowsOnViewport(br, origin, { width: 320, height: 640, dpr: 2, mobile: true });
  await verifyBrowserFlowsOnViewport(br, origin, { width: 1280, height: 800, dpr: 1 }, '2');
  await verifyDualWindowSaveErrorAndExpertBoundary(br, origin);
  console.log('[V4.9 M09 Copy, Narrow-Screen & A11y Browser Gate GREEN]');
} finally {
  await br.close();
  await srv?.close();
}
