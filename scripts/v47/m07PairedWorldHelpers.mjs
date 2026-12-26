/**
 * PerpetualDusk V4.7fix · M07 Independent Paired-World Browser Replay & Fresh Stage D Metrics Validator
 * (`scripts/v47/m07PairedWorldHelpers.mjs`)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchChromiumCdp, removeBrowserProfile } from '../v41/cdp_browser_helper.mjs';
import { getSafeGitHead, reportPath } from '../v41/release_version_meta.mjs';

export function verifyFreshStageDUiAndFlowMetrics(rootDir) {
  const expectedHead = getSafeGitHead(rootDir);
  const nowMs = Date.now();
  const maxAgeMs = 45 * 60 * 1000;

  const m01Ui = JSON.parse(fs.readFileSync(path.join(rootDir, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json'), 'utf8'));
  const m01Chars = m01Ui.viewports[0].cardMetrics.reduce((acc, c) => acc + c.collapsedNonWsChars, 0);
  assert.equal(m01Chars, 1138, 'Frozen M01 5C collapsed chars baseline must be 1,138');

  const cardFile = reportPath('V47_CARD_METRICS.json', rootDir);
  const flowFile = reportPath('V47_FLOW_METRICS.json', rootDir);
  assert.ok(fs.existsSync(cardFile), `Missing fresh M03 Stage D artifact: ${cardFile}`);
  assert.ok(fs.existsSync(flowFile), `Missing fresh M05 Stage D artifact: ${flowFile}`);

  const card = JSON.parse(fs.readFileSync(cardFile, 'utf8'));
  const flow = JSON.parse(fs.readFileSync(flowFile, 'utf8'));

  assert.equal(card.gitHead, expectedHead, `Stale V47_CARD_METRICS.json gitHead (${card.gitHead} !== ${expectedHead})`);
  assert.equal(flow.gitHead, expectedHead, `Stale V47_FLOW_METRICS.json gitHead (${flow.gitHead} !== ${expectedHead})`);
  assert.ok(Number.isFinite(card.generatedAtMs) && nowMs - card.generatedAtMs <= maxAgeMs, 'Stale V47_CARD_METRICS.json timestamp');
  assert.ok(Number.isFinite(flow.generatedAtMs) && nowMs - flow.generatedAtMs <= maxAgeMs, 'Stale V47_FLOW_METRICS.json timestamp');

  assert.equal(card.baseline5CCollapsedChars, m01Chars);
  assert.ok(Array.isArray(card.perCardChars) && card.perCardChars.length === 4, 'V47_CARD_METRICS must measure all 4 primary cards');
  const charDrop = 1 - card.measured5CCollapsedChars / m01Chars;
  assert.ok(charDrop >= 0.30 && charDrop <= 0.50, `Live M03 card char drop ${(charDrop * 100).toFixed(2)}% outside 30%..50%`);
  for (const vpLabel of ['desktop_1280x800', 'mobile_360x800', 'mobile_390x844']) {
    const row = (card.f1Viewports || []).find((r) => r.viewport === vpLabel);
    assert.ok(row && row.steps <= 4, `V47_CARD_METRICS missing or invalid F1 viewport ${vpLabel}`);
  }

  assert.equal(flow.f6ThreeOriginsClosedLoop, true, 'V47_FLOW_METRICS must confirm 3-origin F6 closed loop');
  for (const m01Vp of m01Ui.viewports) {
    const oldComp = m01Vp.flows.f1.steps + m01Vp.flows.f2.steps + m01Vp.flows.f3.steps + m01Vp.flows.f4.steps + m01Vp.flows.f5.steps;
    const row = (flow.measurements || []).find((r) => r.viewport === m01Vp.viewport);
    assert.ok(row, `V47_FLOW_METRICS missing viewport ${m01Vp.viewport}`);
    assert.equal(row.oldComparableTotal, oldComp);
    const stepDrop = 1 - row.newComparableTotal / oldComp;
    assert.ok(stepDrop >= 0.30, `${m01Vp.viewport} live step reduction ${(stepDrop * 100).toFixed(2)}% < 30%`);
    assert.equal(row.f6EscSteps, 2, `${m01Vp.viewport} F6 Esc steps must be 2`);
    assert.deepEqual(row.origins, { character: true, inventory: true, altar: true }, `${m01Vp.viewport} incomplete F6 origins`);
  }
  return { card, flow };
}

function probeFeedback(sb, stageOff) {
  let ingested = 0;
  const feedback = sb.v47Feedback;
  const ingest = feedback.ingestWorldStep.bind(feedback);
  feedback.ingestWorldStep = (...args) => { ingested++; return ingest(...args); };
  if (stageOff) sb.notifyTick = () => {};
  return () => ingested;
}
export async function runOneIndependentReplayVariant(webUrl, readyExpr, seedBundleCode, variant, onAfterReplay) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v47-m07-${variant.id}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, { width: 1280, height: 800, mobile: false });
    await tab.waitFor(readyExpr, 20000);
    const res = await tab.evalJs(`(async () => {
      const variant = ${JSON.stringify(variant)};
      window.Game.paused = true;
      window.confirm = () => true;
      const imp = await window.PerpetualDuskV41.importBundleArchive(${JSON.stringify(seedBundleCode)});
      if (imp !== true && !imp?.ok) throw new Error('Failed to import seed archive: ' + JSON.stringify(imp));
      await window.waitForV41SettlementDrainV4?.();
      window.SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
      document.getElementById('campfireHallModal')?.classList.add('hidden');
      const sb = window.StageBridge;
      await sb.preloadNanoBananaAssets();
      sb.applyThemeToDom(variant.theme, false);
      sb.setLowFxMode(Boolean(variant.lowFx), false);
      if (variant.missingSprites) {
        delete sb.imgCache.fc8_vfx.vfx_plague_mist;
        delete sb.imgCache.fc8_vfx.vfx_plague_catalysis;
      }
      if (variant.stageOff) document.querySelector('[data-tab="character"]')?.click();
      else document.querySelector('[data-tab="battle"]')?.click();

      const readIngested = (${probeFeedback.toString()})(sb, variant.stageOff);
      const cr = window.ChronicleRuntime;
      const sl = cr.getActiveSlot();
      cr.v4Session.syncFromShellSlot(sl);
      const d1 = sl.dagNodes.find((n) => n.depth === 1);
      cr.advanceToDagNode(d1.nodeId, false);
      window.Game.paused = false;
      window.stepSingleTick();
      const liveW = cr.v4Session.getLiveWorld();
      if (!liveW?.enemies?.length || !window.Game.combat.enemies?.length) {
        throw new Error('Paired replay failed to spawn active battle wave enemies');
      }
      liveW.rng = { combatHitAndCrit: 470771, triggerAndProc: 470772, lootAndForge: 470773, encounterSpawn: 470774 };
      for (const e of window.Game.combat.enemies) { e.hp = 15000; e.maxHp = 15000; }
      for (const we of liveW.enemies) { we.life = 15000; we.maxLife = 15000; }
      sb.pops.length = 0;
      sb.v47Feedback.resetOnBoundary?.('wave_change');
      const fbBefore = sb.v47Feedback.lastTelemetry.fallbackDrawsCount;

      let peakPops = 0;
      let peakRings = 0;
      window.Game.speedMult = variant.speedMult;
      const bursts = 120 / variant.speedMult;
      for (let b = 0; b < bursts; b++) {
        for (let s = 0; s < variant.speedMult; s++) window.stepSingleTick();
        if (!variant.stageOff) sb.paintBattleCanvasNow?.(0.5);
        peakPops = Math.max(peakPops, sb.pops.length);
        peakRings = Math.max(peakRings, sb.v47Feedback.catalysisRingsByTarget.size);
      }
      window.Game.paused = true;
      window.Game.speedMult = 1;
      const fbAfter = sb.v47Feedback.lastTelemetry.fallbackDrawsCount;
      return {
        id: variant.id,
        ingested: readIngested(),
        digest: {
          combatTick: window.Game.combat.tick,
          worldFrame: liveW.frame,
          heroHp: Math.round(window.Game.combat.hero.hp * 1000) / 1000,
          heroMana: Math.round(window.Game.combat.hero.mana * 1000) / 1000,
          worldHeroLife: liveW.hero.life,
          worldHeroMana: liveW.hero.mana,
          enemyHps: window.Game.combat.enemies.map((e) => Math.round(e.hp * 1000) / 1000),
          worldEnemyLives: liveW.enemies.map((e) => e.life),
          worldRng: { ...liveW.rng },
          ailments: liveW.enemies.map((e) => e.ailments.map((a) => [a.instanceId, a.remainingFrames, a.tickProgress])),
        },
        peakPops,
        peakRings,
        enemyCount: window.Game.combat.enemies.length,
        fallbackDrawsDelta: fbAfter - fbBefore,
      };
    })()`);
    if (onAfterReplay) await onAfterReplay(tab, res);
    assert.equal(tab.pageErrors.length, 0, `${variant.id} pageErrors: ${tab.pageErrors.join('; ')}`);
    await tab.close();
    return res;
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

export async function verifyMultiWaveDrainInTab(tab) {
  return tab.evalJs(`(async () => {
    window.Game.paused = false;
    const sb = window.StageBridge;
    const liveW = window.ChronicleRuntime.v4Session.getLiveWorld();
    const wave1Ids = liveW.enemies.map((e) => String(e.id));
    for (const e of window.Game.combat.enemies) e.hp = 1;
    for (const we of liveW.enemies) we.life = 1;
    let peakPops = 0;
    let nextIds = [];
    for (let i = 0; i < 300; i++) {
      window.stepSingleTick();
      window.Game.paused = true;
      await window.waitForV41SettlementDrainV4();
      sb.paintBattleCanvasNow(0.5);
      peakPops = Math.max(peakPops, sb.pops.length);
      const now = window.ChronicleRuntime.v4Session.getLiveWorld();
      nextIds = now.enemies.filter(e => e.life > 0).map(e => String(e.id));
      if (nextIds.length && nextIds.every(id => !wave1Ids.includes(id))) break;
      window.Game.paused = false;
    }
    window.Game.paused = true;
    const staleRings = wave1Ids.filter(id => sb.v47Feedback.catalysisRingsByTarget.has(id)).length;
    return { wave1Ids, nextIds, staleRings, staleMiasma: sb.v47Feedback.lastTelemetry.activeMistTargets, peakPops };
  })()`);
}
