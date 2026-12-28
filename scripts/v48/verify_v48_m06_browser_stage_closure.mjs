#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M06 (W09) Real-Browser Stage Closure Suite
 * Verifies T01, T06..T09, T17, T18, T20 across 3 viewports, 3 visual styles, low-FX,
 * missing-sprite procedural fallback, 20x enter/exit drain, stress budgets & singlefile.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const captureEvidence = process.argv.includes('--capture-evidence');
const soakMinutes = Number((process.argv.find(a => a.startsWith('--soak-minutes=')) ?? '--soak-minutes=0').split('=')[1]) || 0;
const outDir = path.join(root, 'reports/v48/m06');

async function createHeroInPage(heroName, masteryId) {
  window.confirm = () => true;
  const inp = document.getElementById('inpV41HeroName');
  const sel = document.getElementById('selV41MasteryId');
  if (inp) inp.value = heroName;
  if (sel) { sel.value = masteryId; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  document.getElementById('btnV41CreateFreshHero')?.click();
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const sl = window.ChronicleRuntime?.getActiveSlot?.();
    const sess = window.PerpetualDuskV41?.session?.getSession?.();
    if (window.ChronicleRuntime?.hasActiveCharacter?.() && sl && !sl.isStandbyPreview && sl.heroName === heroName && sess?.heroMeta?.heroName === heroName) break;
    await new Promise(r => setTimeout(r, 40));
  }
  window.SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
  document.getElementById('campfireHallModal')?.classList.add('hidden');
  document.querySelector('[data-tab="battle"]')?.click();
}

function verifyGothicZeroDecodeAndDangerInPage() {
  const sb = window.StageBridge;
  sb.v48Stage.textureDecodeRequests = 0;
  sb.applyThemeToDom('text_gothic', false);
  const decodeBeforeCanvas = sb.v48Stage.textureDecodeRequests;
  const logEl = document.getElementById('battleLog') || document.getElementById('combatLog');
  for (let i = 0; i < 65; i++) window.logCombat?.(`[M06-T09] 哥特战报环形上限压力行 #${i}`);
  const logLines = logEl ? logEl.children.length : 0;
  const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
  return { decodeBeforeCanvas, logLines, overflowPx, tier: sb.tier };
}

function verifyT01CloneAndFormationInPage() {
  const { Game: game, StageBridge: sb, ChronicleRuntime: cr } = window;
  const slot = cr.getActiveSlot();
  slot.level = 75;
  cr.v4Session.syncFromShellSlot(slot);
  const d1 = slot.dagNodes.find(n => n.depth === 1);
  if (d1) cr.advanceToDagNode(d1.nodeId, false);
  game.paused = false;
  window.stepSingleTick();
  game.paused = true;
  const baseX6C = sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'C' });
  const baseX6A = sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'A' });
  const ctrl = sb.v48Stage;
  const c0 = ctrl.resolveShadowClonePlacements([], 6.82, 1).size;
  const c2 = ctrl.resolveShadowClonePlacements(['clone_a', 'clone_b'], 6.82, 1);
  const bPosBefore = c2.get('clone_b');
  const c1After = ctrl.resolveShadowClonePlacements(['clone_b'], 6.82, 1);
  const cloneSlotPreserved = JSON.stringify(c1After.get('clone_b')) === JSON.stringify(bPosBefore);
  return { baseX6C, baseX6A, c0, cloneCount2: c2.size, cloneSlotPreserved };
}

async function runSingleT08BrowserVariantInPage(seedCode, v) {
  const { Game: game, StageBridge: sb, ChronicleRuntime: cr, PerpetualDuskV41: v41 } = window;
  game.paused = true;
  window.confirm = () => true;
  const imp = await v41.importBundleArchive(seedCode);
  if (imp !== true && !imp?.ok) throw new Error('importBundleArchive failed');
  await window.waitForV41SettlementDrainV4?.();
  window.SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
  document.getElementById('campfireHallModal')?.classList.add('hidden');
  document.querySelector('[data-tab="battle"]')?.click();
  if (v.tier !== 'text_gothic') await sb.preloadNanoBananaAssets();
  sb.applyThemeToDom(v.tier, false);
  sb.setLowFxMode(v.lowFx, false);
  sb.setCadenceMergeEnabledV48(v.merge);
  sb.setStageFeedbackEnabledV48(v.fb);
  sb.v48Stage.onBoundaryReset('stage_exit');
  sb.v48Stage.ingestedTicksCount = 0;
  sb.v48Stage.failedSpriteKeys.clear();
  if (v.miss && sb.imgCache?.hd2d_vfx) {
    delete sb.imgCache.hd2d_vfx.vfx_shadow_deathmark_slash;
    sb.v48Stage.markSpriteFailedOnce('hd2d_vfx:vfx_shadow_deathmark_slash');
  }
  const sl = cr.getActiveSlot();
  cr.v4Session.syncFromShellSlot(sl);
  const d1 = sl.dagNodes.find(n => n.depth === 1);
  if (d1) cr.advanceToDagNode(d1.nodeId, false);
  game.paused = false;
  window.stepSingleTick();
  const w = cr.v4Session.getLiveWorld();
  w.rng = { combatHitAndCrit: 0x480608, triggerAndProc: 0x480609, lootAndForge: 0x48060a, encounterSpawn: 0x48060b };
  for (const e of game.combat.enemies) { e.hp = 850000; e.maxHp = 850000; }
  for (const we of w.enemies) { we.life = 850000; we.maxLife = 850000; }
  game.speedMult = v.speed;
  const arr = [];
  let peakPops = 0;
  for (let f = 1; f <= 1500; f++) {
    if (w.hero.mana < 120) { w.hero.mana = 900; game.combat.hero.mana = 900; }
    window.stepSingleTick();
    if (f % (v.speed * 5) === 0 && v.tier !== 'text_gothic' && v.fb) {
      sb._lastSnapWallMs = 0; sb.frameDtSec = 0.04;
      sb.paintBattleCanvasNow(0.5);
    }
    peakPops = Math.max(peakPops, sb.pops.length);
    arr.push(`${w.frame}:${w.nextEventSeq}:${w.resourceLedger.length}:${w.hero.life.toFixed(4)}:${w.hero.mana.toFixed(4)}:${w.enemies.reduce((s, e) => s + Math.max(0, e.life), 0).toFixed(4)}:${w.rng.combatHitAndCrit}:${w.rng.triggerAndProc}:${w.rng.lootAndForge}`);
  }
  game.paused = true;
  game.speedMult = 1;
  return {
    trace: arr,
    stat: { ingested: sb.v48Stage.ingestedTicksCount, peakPops, failedKeys: sb.v48Stage.failedSpriteKeys.size, fallbackDraws: sb.v48Stage.fallbackDrawsCount },
  };
}

async function saveEvidencePng(tab, filename) {
  fs.mkdirSync(outDir, { recursive: true });
  const b64 = await tab.screenshot();
  const out = path.join(outDir, filename);
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  assert.ok(fs.statSync(out).size > 4096, `Empty screenshot ${filename}`);
}

function verifyT09T17T18AndT20InPage() {
  const { Game: game, StageBridge: sb, SoundFx: sfx } = window;
  const ctrl = sb.v48Stage;
  let flashLit = 0;
  for (let ms = 0; ms < 1650; ms += 5) {
    ctrl.triggerUnitHitFlash('b_hot', ms, false, 'hd2d_diorama');
    if (ctrl.isUnitHitFlashing('b_hot', ms, false, 'hd2d_diorama')) flashLit++;
  }
  const flashDuty = flashLit / 330;
  const lowFxFlash = ctrl.isUnitHitFlashing('b_hot', 20, true, 'hd2d_diorama');

  sfx.enabled = true; sfx.masterVol = 0.75; sfx.lastCueMs = {};
  const firstCue = sfx.canTriggerCue('m06_probe_cue', 15);
  const immediateRepeat = sfx.canTriggerCue('m06_probe_cue', 15);

  document.querySelector('[data-tab="battle"]')?.click();
  sb.applyThemeToDom('hd2d_diorama', false); sb.setLowFxMode(false, false);
  game.combat.enemyStatusV42 = { ...(game.combat.enemyStatusV42 || {}), pendingDeathEventsV46: [{ kind: 'fire_enchanted_burst', remainingFrames: 25, dueFrame: (game.combat.tick || 0) + 25 }] };
  sb.paintBattleCanvasNow(0.5);
  const emberStd = sb._lastEmberRingTelemetryV46?.drawnCount || 0;
  sb.applyThemeToDom('fc_8bit', false); sb.setLowFxMode(true, false);
  sb.paintBattleCanvasNow(0.5);
  const emberLowFx = sb._lastEmberRingTelemetryV46?.drawnCount || 0;
  const lowFxDecorative = (sb.vfxParticles?.length || 0) + (sb.shockwaves?.length || 0);

  document.getElementById('sanctuaryEngineDrawer')?.classList.remove('hidden');
  const btnLow = document.getElementById('btnToggleLowFx');
  const btnBattle = document.querySelector('button[data-tab="battle"]');
  const checkHit = (el) => { const r = el?.getBoundingClientRect(); const h = r && r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null; return Boolean(el && h && (h === el || el.contains(h))); };
  const buttonClickable = checkHit(btnBattle) && checkHit(btnLow);
  document.getElementById('sanctuaryEngineDrawer')?.classList.add('hidden');

  let singleMarkReturns = 0, peakTransientVfx = 0;
  ctrl.failedSpriteKeys.clear();
  for (let cycle = 0; cycle < 20; cycle++) {
    document.querySelector('[data-tab="battle"]')?.click();
    sb.setLowFxMode(cycle % 2 === 1, false);
    game.speedMult = cycle % 3 === 0 ? 5 : (cycle % 2 === 0 ? 2 : 1);
    if (ctrl.markSpriteFailedOnce('hd2d_vfx:vfx_holy_pulse_wave')) singleMarkReturns++;
    game.paused = false;
    window.stepSingleTick(); window.stepSingleTick();
    sb._lastSnapWallMs = 0; sb.frameDtSec = 0.04;
    sb.paintBattleCanvasNow(0.5);
    const curVfx = (sb.vfxParticles?.length || 0) + (sb.burstFx?.length || 0) + (sb.shockwaves?.length || 0) + (sb.v47Feedback?.bleedRendSlashes?.length || 0);
    peakTransientVfx = Math.max(peakTransientVfx, curVfx);
    game.paused = true;
    document.querySelector('[data-tab="character"]')?.click();
    sb.v48Stage.onBoundaryReset('stage_exit');
    sb.vfxParticles = []; sb.burstFx = []; sb.shockwaves = [];
    if (sb.v47Feedback?.bleedRendSlashes) sb.v47Feedback.bleedRendSlashes.length = 0;
    sfx.drainTransientStageAudioV48?.();
  }
  const acct = ctrl.popAgg.getAccountingSnapshot().total;
  const consErr = Math.abs(acct.displayedRaw + acct.pendingRaw + acct.visuallyOmittedRaw - acct.ingestedRaw);
  const drainedVfx = (sb.vfxParticles?.length || 0) + (sb.burstFx?.length || 0) + (sb.shockwaves?.length || 0) + (sb.v47Feedback?.bleedRendSlashes?.length || 0);
  return {
    flashDuty, lowFxFlash, firstCue, immediateRepeat, emberStd, emberLowFx, lowFxDecorative,
    buttonClickable, singleMarkReturns, peakTransientVfx, drainedVfx,
    drainedPendingRaw: acct.pendingRaw, drainedAudio: sfx.activeTransientNodeCountV48 || 0, consErr,
  };
}

async function verifyDesktopClosureAndComparisonFrames(webUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m06-desk-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, { width: 1280, height: 800, mobile: false });
    await tab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
    await tab.evalJs(`(${createHeroInPage.toString()})('暮影验真', '6C')`);
    const gothic = await tab.evalJs(`(${verifyGothicZeroDecodeAndDangerInPage.toString()})()`);
    assert.equal(gothic.decodeBeforeCanvas, 0, 'Gothic text mode must trigger 0 texture decode requests');
    assert.ok(gothic.logLines <= 40, `Gothic battle log ring buffer ${gothic.logLines} > 40`);
    assert.equal(gothic.overflowPx, 0);
    await saveEvidencePng(tab, '05_same_build_gothic_text_1280x800.png');

    const t01 = await tab.evalJs(`(${verifyT01CloneAndFormationInPage.toString()})()`);
    assert.equal(t01.baseX6C, 5.82);
    assert.equal(t01.baseX6A, 2.05);
    assert.equal(t01.c0, 0);
    assert.equal(t01.cloneCount2, 2);
    assert.equal(t01.cloneSlotPreserved, true);

    const seedCode = await tab.evalJs(`(async () => {
      await window.ChronicleRuntime.flushToIdb(true);
      return window.PerpetualDuskV41.exportBundleArchive();
    })()`);
    const variants = [
      { id: '1x_hd2d', speed: 1, tier: 'hd2d_diorama', lowFx: false, merge: true, fb: true, miss: false, png: '01_same_build_hd2d_1280x800.png' },
      { id: '2x_gothic', speed: 2, tier: 'text_gothic', lowFx: false, merge: true, fb: true, miss: false, png: null },
      { id: '5x_fc8', speed: 5, tier: 'fc_8bit', lowFx: false, merge: true, fb: true, miss: false, png: '02_same_build_fc8_1280x800.png' },
      { id: 'merge_off', speed: 5, tier: 'hd2d_diorama', lowFx: false, merge: false, fb: true, miss: false, png: null },
      { id: 'low_fx', speed: 5, tier: 'hd2d_diorama', lowFx: true, merge: true, fb: true, miss: false, png: '03_same_build_lowfx_1280x800.png' },
      { id: 'missing_sprite', speed: 2, tier: 'hd2d_diorama', lowFx: false, merge: true, fb: true, miss: true, png: '04_same_build_missing_sprite_1280x800.png' },
      { id: 'stage_off', speed: 5, tier: 'hd2d_diorama', lowFx: false, merge: true, fb: false, miss: false, png: null },
    ];
    const t09 = await tab.evalJs(`(${verifyT09T17T18AndT20InPage.toString()})()`);
    assert.ok(t09.flashDuty <= 1 / 3 + 1e-6 && !t09.lowFxFlash);
    assert.ok(t09.firstCue && !t09.immediateRepeat, 'SoundFx >=95ms throttle');
    assert.ok(t09.emberStd >= 1 && t09.emberLowFx >= 1, '25F danger preserved in lowFx');
    assert.equal(t09.lowFxDecorative, 0);
    assert.equal(t09.buttonClickable, true);
    assert.equal(t09.singleMarkReturns, 1, 'Missing sprite marked once across 20 cycles');
    assert.ok(t09.peakTransientVfx <= 36, `Desktop transient VFX ${t09.peakTransientVfx} > 36`);
    assert.deepEqual([t09.drainedVfx, t09.drainedPendingRaw, t09.drainedAudio], [0, 0, 0]);
    assert.ok(t09.consErr <= 1e-6);
    assert.deepEqual(tab.pageErrors, []);
    await browser.close();
    browser = null;

    const traces = {}, stats = {};
    for (const v of variants) {
      const vProf = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v48-m06-${v.id}-`));
      let vBr;
      try {
        vBr = await launchChromiumCdp(vProf);
        const vTab = await vBr.openTab(webUrl, { width: 1280, height: 800, mobile: false });
        await vTab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
        const r = await vTab.evalJs(`(${runSingleT08BrowserVariantInPage.toString()})(${JSON.stringify(seedCode)}, ${JSON.stringify(v)})`);
        traces[v.id] = r.trace; stats[v.id] = r.stat;
        if (v.png) await saveEvidencePng(vTab, v.png);
        assert.ok(r.stat.peakPops <= 12, `${v.id} desktop peakPops ${r.stat.peakPops} > 12`);
        assert.deepEqual(vTab.pageErrors, []);
      } finally {
        await vBr?.close();
        removeBrowserProfile(vProf);
      }
    }
    assert.equal(stats['2x_gothic'].ingested, 0);
    assert.equal(stats['stage_off'].ingested, 0);
    const ref = traces['1x_hd2d'];
    for (const v of variants.slice(1)) {
      const idx = ref.findIndex((row, i) => row !== traces[v.id][i]);
      assert.equal(idx, -1, `T08 browser divergence in ${v.id} at frame ${idx + 1}: ${ref[idx]} vs ${traces[v.id][idx]}`);
    }
    return { gothic, t01, stats, t09 };
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

async function verifyViewportAndSinglefile(url, width, height, isSinglefile) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m06-vp-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url, { width, height, mobile: width < 500 });
    await tab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
    await tab.evalJs(`(${createHeroInPage.toString()})('窄屏验真', '6C')`);
    const res = await tab.evalJs(`(async () => {
      const { Game: g, StageBridge: sb, ChronicleRuntime: cr } = window;
      await sb.preloadNanoBananaAssets();
      const sl = cr.getActiveSlot();
      cr.v4Session.syncFromShellSlot(sl);
      const d1 = sl.dagNodes.find(n => n.depth === 1);
      if (d1) cr.advanceToDagNode(d1.nodeId, false);
      g.speedMult = 5; g.paused = false;
      let peakPops = 0, peakVfx = 0;
      for (let i = 0; i < 60; i++) {
        window.stepSingleTick();
        if (i % 5 === 0) { sb._lastSnapWallMs = 0; sb.frameDtSec = 0.04; sb.paintBattleCanvasNow(0.5); }
        peakPops = Math.max(peakPops, sb.pops.length);
        peakVfx = Math.max(peakVfx, (sb.vfxParticles?.length || 0) + (sb.burstFx?.length || 0) + (sb.shockwaves?.length || 0) + (sb.v47Feedback?.bleedRendSlashes?.length || 0));
      }
      g.paused = true;
      const sampleUri = sb.nanoBananaRaw?.hd2d_units?.assassin_shadow_6c?.uri || '';
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      return { peakPops, peakVfx, inlineData: sampleUri.startsWith('data:'), overflowPx };
    })()`);
    assert.equal(res.overflowPx, 0, `Overflow at ${width}x${height}`);
    assert.ok(res.peakPops <= (width < 768 ? 8 : 12));
    assert.ok(res.peakVfx <= (width < 768 ? 22 : 36));
    if (isSinglefile) assert.equal(res.inlineData, true);
    if (width === 390) await saveEvidencePng(tab, '06_narrow_stage_390x844.png');
    assert.deepEqual(tab.pageErrors, []);
    return { width, height, isSinglefile, ...res };
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

const origin = process.env.STATIC_DIST_ORIGIN;
const preview = origin ? null : await startVitePreviewServer(root, await getFreePort());
try {
  const webUrl = origin || preview.url;
  const desk = await verifyDesktopClosureAndComparisonFrames(webUrl);
  const vp360 = await verifyViewportAndSinglefile(webUrl, 360, 800, false);
  const vp390 = await verifyViewportAndSinglefile(webUrl, 390, 844, false);
  const single = await verifyViewportAndSinglefile(pathToFileURL(path.join(root, 'dist-singlefile/index.html')).href, 1280, 800, true);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'm06-stage-closure-summary.json'), JSON.stringify({ generatedAt: new Date().toISOString(), desk, vp360, vp390, single }, null, 2) + '\n');
  console.log('[V4.8-M06 W09 Browser Stage Closure GREEN] T01 + T06..T09 (1500Fx7 zero-divergence) + T17/T18 (20x drain) + T20 + 3-viewport/3-style/singlefile + 6 comparison PNGs verified.');
} finally {
  await preview?.close();
}
