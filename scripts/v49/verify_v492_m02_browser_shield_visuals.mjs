#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.2 (M02) · Real-Chromium Browser Visual Acceptance & Screenshot Harness
 * Drives the real `StageBridge.notifyTick` + `paintBattleCanvasNow` pipeline across FC 8-Bit,
 * HD-2D Diorama, and Power-Save mode (open, sustain, dual shield, break, expire, 5C group hero+merc, re-entry),
 * verifying actual canvas pixel deltas, overhead/HUD indicators, and zero page errors.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { launchIsolatedPerfBrowserV49 } from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = process.env.PD_SCREENSHOT_DIR
  ? path.resolve(process.env.PD_SCREENSHOT_DIR)
  : path.join(ROOT, 'reports/v492/screenshots');

async function seedBattleHero(page, heroName, masteryId) {
  await page.evalJs(`(async (heroName, masteryId) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (fn()) return;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error('M02 browser seed timeout');
    };
    await wait(() => Boolean(document.getElementById('btnV41CreateFreshHero')));
    document.getElementById('inpV41HeroName').value = heroName;
    document.getElementById('selV41Domain').value = 'normal';
    document.getElementById('selV41MasteryId').value = masteryId;
    document.getElementById('btnV41CreateFreshHero').click();
    await wait(() => PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === heroName);
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    Game.paused = true;
    const live = PerpetualDuskV41.session;
    if (live.hasPendingWrites()) await live.waitForPendingWrites();
    const sl = ChronicleRuntime.getActiveSlot();
    sl.level = 70;
    if (sl.charBuild?.doctrine === 'C') {
      sl.charBuild.priSkills = [5, 5, 0, 0, 0, 0];
      sl.charBuildV2 ??= {};
      sl.charBuildV2.priRanks = { '5c_hymn_crescendo': 5, '5c_trinity_auras': 5 };
    } else {
      sl.charBuild.priSkills = [5, 5, 5, 5, 0, 0];
    }
    sl.charBuild.branchChoice = 'R';
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    await window.waitForV41SettlementDrainV4?.();
    await live.waitForPendingWrites?.();
    ChronicleRuntime.v4Session.syncFromShellSlot(sl);
    await StageBridge.preloadNanoBananaAssets?.();
    const d1 = sl.dagNodes.find((n) => n.depth === 1) || sl.dagNodes[1];
    ChronicleRuntime.advanceToDagNode(d1.nodeId, true);
    Game.paused = false;
    window.stepSingleTick();
    Game.paused = true;
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    if (w.build.primaryPoints.Q < 5) {
      throw new Error('M02 browser 5C Q points did not sync: ' + JSON.stringify(w.build.primaryPoints));
    }
    if (!w.companions.some((u) => u.category === 'Mercenary')) {
      w.companions.push({
        uid: 'merc_m02', category: 'Mercenary', role: 'mercenary', summonCapCost: 0, constructCapCost: 0,
        state: 'ACTIVE', life: 1200, maxLife: 1200, attackScalar: 45, actionIntervalFrames: 20,
        nextActionFrame: 999, reviveEndFrame: null, pos: { x: 4.8, y: 0 },
      });
    }
    for (const e of Game.combat.enemies) { e.hp = e.maxHp = 500000; e.elapsed = 0; }
    for (const we of w.enemies) { we.life = we.maxLife = 500000; we.nextAttackFrame = w.frame + 999; }
    Game.combat.hero.hp = Game.combat.hero.maxHp;
    Game.combat.hero.mana = Game.combat.hero.maxMana;
    Game.combat.merc.maxHp = Math.max(1200, Game.combat.merc.maxHp || 1200);
    Game.combat.merc.hp = Game.combat.merc.maxHp;
    renderAll();
  })(${JSON.stringify(heroName)}, ${JSON.stringify(masteryId)})`);
  assert.deepEqual(page.pageErrors, []);
}

async function capturePng(page, fileName) {
  const { data } = await page.sendCdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, fileName), Buffer.from(data, 'base64'));
}

async function sampleUnitCanvasRegionSum(page, who) {
  return page.evalJs(`((who) => {
    const cvs = document.getElementById('stageRenderCanvas');
    const ctx = cvs.getContext('2d');
    const is8Bit = StageBridge.tier === 'fc_8bit';
    const pos = who === 'merc' ? (StageBridge.liveMercPos || { x: 4.2, lane: 1 }) : (StageBridge.liveHeroPos || { x: 2.15, lane: 1 });
    const pt = StageBridge.projectStagePoint(StageBridge.logicalW, StageBridge.logicalH, pos.x, pos.lane ?? 1, is8Bit);
    const dpr = StageBridge.dpr || 1;
    const x = Math.max(0, Math.round((pt.sx - 28) * dpr));
    const y = Math.max(0, Math.round((pt.sy - 68) * dpr));
    const w = Math.min(cvs.width - x, Math.round(56 * dpr));
    const h = Math.min(cvs.height - y, Math.round(70 * dpr));
    const img = ctx.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data;
    let sum = 0;
    for (let i = 0; i < img.length; i += 4) sum += img[i] + img[i + 1] * 2 + img[i + 2] * 3;
    return sum;
  })(${JSON.stringify(who)})`);
}

async function verifyTierOpenAndSustain(page, tier, prefix) {
  await page.evalJs(`((tier) => {
    if (StageBridge.powerSaveMode) document.getElementById('btnTogglePowerSave').click();
    StageBridge.applyThemeToDom(tier, false);
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.hero.shield = 0; w.hero.manaShieldRatio = 0; w.hero.mercShieldV46 = 0; w.hero.mercShieldExpireFrameV46 = 0;
    w.hero.hymnHeroShieldBonusV46 = 0; w.hero.hymnHeroShieldExpireFrameV46 = 0; w.activeAction = null;
    Game.combat.hero.absorbShield = 0; Game.combat.stormShieldTicks = 0; Game.combat.hero.state = 'idle';
    StageBridge.resetStageFeedbackOnBoundaryV47('stage_exit');
    StageBridge.paintBattleCanvasNow(0);
  })(${JSON.stringify(tier)})`);
  const unshieldedHeroSum = await sampleUnitCanvasRegionSum(page, 'hero');
  const unshieldedMercSum = await sampleUnitCanvasRegionSum(page, 'merc');

  const openInfo = await page.evalJs(`(() => {
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.frame += 1;
    w.hero.shield = 320;
    w.hero.mercShieldV46 = 240;
    w.hero.mercShieldExpireFrameV46 = w.frame + 75;
    Game.combat.hero.absorbShield = 320;
    StageBridge.notifyTick({
      stage: { frame: w.frame, events: [] },
      shieldFactsV492: [
        { frame: w.frame, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: 320 },
        { frame: w.frame, unitId: 'merc', kind: 'grant', layer: 'numeric', amount: 240 },
      ],
    });
    renderAll();
    StageBridge.paintBattleCanvasNow(0);
    const paintMs = StageBridge._lastBattlePaintMs;
    return {
      hero: StageBridge.v492Shields.getUnitRenderState('hero', paintMs),
      merc: StageBridge.v492Shields.getUnitRenderState('merc', paintMs),
      badge: document.getElementById('compactHeroShieldBadge')?.textContent?.trim() ?? '',
    };
  })()`);
  assert.equal(openInfo.hero.sustainStyle, 'numeric');
  assert.equal(openInfo.merc.sustainStyle, 'numeric');
  assert.ok(openInfo.hero.openProgress01 !== null, `${prefix} hero open ring must be active`);
  assert.ok(openInfo.merc.openProgress01 !== null, `${prefix} merc open ring must be active`);
  assert.ok(openInfo.badge.includes('护盾 320') && openInfo.badge.includes('随从盾 240'));
  assert.notEqual(await sampleUnitCanvasRegionSum(page, 'hero'), unshieldedHeroSum, `${prefix} hero pixels must change on open`);
  assert.notEqual(await sampleUnitCanvasRegionSum(page, 'merc'), unshieldedMercSum, `${prefix} merc pixels must change on group shield open`);
  await capturePng(page, `${prefix}_01_open_group.png`);

  const sustainInfo = await page.evalJs(`(async () => {
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.frame += 1;
    w.hero.manaShieldRatio = 0.45;
    StageBridge.notifyTick({
      stage: { frame: w.frame, events: [] },
      shieldFactsV492: [{ frame: w.frame, unitId: 'hero', kind: 'grant', layer: 'mana' }],
    });
    await new Promise((r) => setTimeout(r, 320));
    renderAll();
    StageBridge.paintBattleCanvasNow(0);
    const paintMs = StageBridge._lastBattlePaintMs;
    return StageBridge.v492Shields.getUnitRenderState('hero', paintMs);
  })()`);
  assert.equal(sustainInfo.sustainStyle, 'dual');
  assert.equal(sustainInfo.openProgress01, null, `${prefix} steady sustain must finish open ring after 280ms`);
  assert.notEqual(await sampleUnitCanvasRegionSum(page, 'hero'), unshieldedHeroSum, `${prefix} canvas pixels must change in steady sustain`);
  await capturePng(page, `${prefix}_02_sustain_dual.png`);
}

async function verifyTierBreakAndExpire(page, prefix) {
  const breakAndExpire = await page.evalJs(`(() => {
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.frame += 1;
    w.hero.shield = 0;
    w.hero.mercShieldV46 = 0;
    w.hero.mercShieldExpireFrameV46 = 0;
    Game.combat.hero.absorbShield = 0;
    StageBridge.notifyTick({
      stage: {
        frame: w.frame,
        events: [{ frame: w.frame, eventSeq: 1, rootId: 'def_m02', parentEventId: null, kind: 'shield_broken', actorId: 'hero', detail: 'on_shield_broken' }],
      },
      shieldFactsV492: [
        { frame: w.frame, unitId: 'hero', kind: 'absorb', layer: 'numeric', amount: 320 },
        { frame: w.frame, unitId: 'hero', kind: 'break', layer: 'numeric' },
        { frame: w.frame, unitId: 'merc', kind: 'expire', layer: 'numeric' },
      ],
    });
    renderAll();
    StageBridge.paintBattleCanvasNow(0);
    const paintMs = StageBridge._lastBattlePaintMs;
    return {
      heroStyle: StageBridge.v492Shields.getUnitRenderState('hero', paintMs).sustainStyle,
      heroHit: StageBridge.v492Shields.getUnitRenderState('hero', paintMs).hitFlashProgress01,
      heroExit: StageBridge.v492Shields.getUnitRenderState('hero', paintMs).activeExits[0]?.kind,
      mercExit: StageBridge.v492Shields.getUnitRenderState('merc', paintMs).activeExits[0]?.kind,
      manaBadge: document.getElementById('compactHeroShieldBadge')?.textContent?.trim() ?? '',
    };
  })()`);
  assert.equal(breakAndExpire.heroStyle, 'mana', 'Remaining mana shield must keep contour active');
  assert.ok(breakAndExpire.heroHit !== null, `${prefix} hit flash must be active on absorption`);
  assert.equal(breakAndExpire.heroExit, 'break');
  assert.equal(breakAndExpire.mercExit, 'expire');
  assert.equal(breakAndExpire.manaBadge, '法盾生效 45%');
  await capturePng(page, `${prefix}_03_break_and_expire.png`);
}

async function verifyTierLifecycleAndCapture(page, tier, prefix) {
  await verifyTierOpenAndSustain(page, tier, prefix);
  await verifyTierBreakAndExpire(page, prefix);
}

async function verifyPowerSaveAndReentry(page) {
  const psRes = await page.evalJs(`(() => {
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.hero.shield = 260;
    w.hero.manaShieldRatio = 0.40;
    Game.combat.hero.absorbShield = 260;
    document.getElementById('btnTogglePowerSave').click();
    const seqFrozen = StageBridge.frameSeq;
    StageBridge.paintBattleFrameIfDue(0.5);
    const overlayVisible = !document.getElementById('stagePowerSaveFreezeOverlay').classList.contains('hidden');
    const psStatus = document.getElementById('stagePowerSaveShieldStatus')?.textContent?.trim() ?? '';
    return { seqUnchanged: StageBridge.frameSeq === seqFrozen, overlayVisible, psStatus };
  })()`);
  assert.equal(psRes.seqUnchanged, true, 'Power-save must keep 0 canvas paints');
  assert.equal(psRes.overlayVisible, true);
  assert.ok(psRes.psStatus.includes('护盾 260') && psRes.psStatus.includes('法盾生效 40%'));
  await capturePng(page, 'powersave_04_static_shield_badge.png');

  const resumeRes = await page.evalJs(`(() => {
    document.getElementById('btnResumeStageFromPowerSave').click();
    const st = StageBridge.v492Shields.getUnitRenderState('hero', StageBridge._lastBattlePaintMs);
    return { sustainStyle: st.sustainStyle, openProgress01: st.openProgress01 };
  })()`);
  assert.equal(resumeRes.sustainStyle, 'dual');
  assert.equal(resumeRes.openProgress01, null, 'Resuming from power-save must restore steady sustain without open burst');
}

async function verifyLive5CTickEndToEnd(page) {
  const liveTick = await page.evalJs(`(() => {
    StageBridge.applyThemeToDom('fc_8bit', false);
    const w = ChronicleRuntime.v4Session.getLiveWorld();
    w.hero.shield = 0; w.hero.manaShieldRatio = 0; w.hero.mercShieldV46 = 0; w.hero.mercShieldExpireFrameV46 = 0;
    w.hero.hymnHeroShieldBonusV46 = 0; w.hero.hymnHeroShieldExpireFrameV46 = 0;
    w.hero.hymnTrinityActiveV46 = true;
    w.hero.secondaryResource = 4; w.cooldownEndFrames = {}; w.activeAction = null;
    Game.combat.hero.hp = Game.combat.hero.maxHp;
    Game.combat.hero.mana = Game.combat.hero.maxMana;
    Game.combat.hero.absorbShield = 0; Game.combat.stormShieldTicks = 0; Game.combat.hero.state = 'idle';
    Game.combat.merc.hp = Game.combat.merc.maxHp;
    StageBridge.resetStageFeedbackOnBoundaryV47('stage_exit');
    StageBridge.paintBattleCanvasNow(0);
    Game.paused = false;
    window.stepSingleTick();
    Game.paused = true;
    StageBridge.paintBattleCanvasNow(0);
    const paintMs = StageBridge._lastBattlePaintMs;
    return {
      hero: StageBridge.v492Shields.getUnitRenderState('hero', paintMs),
      merc: StageBridge.v492Shields.getUnitRenderState('merc', paintMs),
    };
  })()`);
  assert.equal(liveTick.hero.sustainStyle, 'numeric', 'Live 5C Q tick must activate hero shield sustain');
  assert.equal(liveTick.merc.sustainStyle, 'numeric', 'Live 5C Q tick must activate merc group shield sustain');
  assert.ok(liveTick.hero.openProgress01 !== null, 'Live 5C Q tick must keep hero open ring active after paint');
  assert.ok(liveTick.merc.openProgress01 !== null, 'Live 5C Q tick must keep merc open ring active after paint');
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const extOrigin = process.env.STATIC_DIST_ORIGIN;
const srv = extOrigin ? null : await startStaticDistServer(path.join(ROOT, 'dist'));
const origin = extOrigin || srv.origin;
try {
  const br = await launchIsolatedPerfBrowserV49();
  try {
    const page = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
    await seedBattleHero(page, '护盾视觉验收先驱', '5C');
    await verifyLive5CTickEndToEnd(page);
    await verifyTierLifecycleAndCapture(page, 'fc_8bit', 'fc8');
    await verifyTierLifecycleAndCapture(page, 'hd2d_diorama', 'hd2d');
    await verifyPowerSaveAndReentry(page);
    assert.deepEqual(page.pageErrors, []);
    await page.closeTab();
  } finally {
    await br.close();
  }
  console.log(`[V4.9.2 M02 Real-Chromium FC8/HD2D/PowerSave Shield Visual Acceptance GREEN] -> ${OUT_DIR}`);
} finally {
  await srv?.close();
}
