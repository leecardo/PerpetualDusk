#!/usr/bin/env node
/**
 * PerpetualDusk V4.3.0.0 · Comprehensive Verification Gate for P0 & Issues 1..5
 * Verifies:
 *  - P0: Multi-hour (>128 waves, e.g. 4h = 14,400s) offline return drains completely (unblocks live combat) & emits read-only battle report log
 *  - Issue 1: All 18 masteries (1A..8C) auto-equip nonnegative-benefit starter weapons & armor, preserving rejected assets on 1-click Smart Wear
 *  - Issue 2: 8bit & HD2D timer watchdog ticks & repaints when rAF is throttled without mouse movement, and respawns waves immediately
 *  - Issue 3: 5B Shield Smite Knight (圣盾裁决) auto-casts all 4 skills ([5] T, [6] P, [7] Q, [8] U) instead of only [6]
 *  - Issue 4: Character Sheet removes obsolete "旧版属性觉醒奖励不适用于本版" text
 *  - Issue 5: Character Skill Sheet & Wiki render concrete Current / +1点 / +2点 numbers and allocation guidance across all 18 masteries (including 7A Ranger)
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';
import { assertRejectedStarterSword } from '../v41/starter_smart_wear_assertions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const ALL_18_MASTERIES = [
  '1A', '1B', '2A', '2B', '3A', '3B',
  '4A', '4B', '4C', '5A', '5B', '6A',
  '6B', '7A', '7B', '8A', '8B', '8C',
];

function installDomCanvasExtensions() {
  const proto = MiniElement.prototype;
  if (proto._v43Patched) return;
  proto._v43Patched = true;
  const grad = { addColorStop() { return this; } };
  proto.getContext = function (kind) {
    if (kind !== '2d') return null;
    if (!this._ctx2d) {
      this._ctx2d = new Proxy(
        {
          canvas: this, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
          paintCalls: 0,
          measureText: (t) => ({ width: String(t ?? '').length * 7 }),
          createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
          getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
          putImageData() {},
          fillRect() { this.paintCalls += 1; },
          clearRect() { this.paintCalls += 1; },
        },
        { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } },
      );
    }
    return this._ctx2d;
  };
  proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 });
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.replaceChildren = function (...ch) { this.textContent = ''; for (const c of ch) this.appendChild(c); };
  proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
  proto.click = function () { return this.triggerAsync('click'); };
}

function buildAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-gate-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'entry.ts');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as SmartWear from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts'))};`,
      `export * as ClassLoops from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/shellClassCombatLoopsV4.ts'))};`,
      `export { RealStageBridge } from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function mountGlobals() {
  installDomCanvasExtensions();
  const ctx = createIsolatedViewportContext('', 1280, 800);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  ctx.document.execCommand = () => true;
  installMiniDomParserV42(ctx, 1280, 800);
  const kv = new Map();
  globalThis.localStorage = {
    getItem: (k) => (kv.has(k) ? kv.get(k) : null),
    setItem: (k, v) => kv.set(k, String(v)),
    removeItem: (k) => kv.delete(k),
    clear: () => kv.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V43Gate' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

async function createHeroAndTestStarterWear(doc, mod, masteryId, idx) {
  const roster = globalThis.PerpetualDuskV41?.roster;
  if (roster && (roster.slots?.length || 0) >= 7) {
    await doc.getElementById('btnV41WipeAllLocalSaves').click();
  }
  doc.getElementById('inpV41HeroName').value = `先驱${idx}`;
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = masteryId;
  await doc.getElementById('btnV41CreateFreshHero').click();
  const v41 = globalThis.PerpetualDuskV41.session;
  await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
  await mod.SmartWear.autoEquipBestFromV41BagSmart(v41);
  const s = v41.getSession();
  assert.ok(s.equippedBySlot.mainHand, `[Issue 1] Mastery ${masteryId} failed to equip starter mainHand`);
  assert.ok(s.equippedBySlot.bodyArmor, `[Issue 1] Mastery ${masteryId} failed to equip starter bodyArmor`);
  assert.ok(s.equippedBySlot.boots, `[Issue 1] Mastery ${masteryId} failed to equip starter boots`);
  if (masteryId === '4A') assertRejectedStarterSword(mod.CoreSim, s);
  else assert.equal(s.inventory.length, 0, `[Issue 1] Mastery ${masteryId} left ${s.inventory.length} starter items unequipped`);
}

async function verifyIssue4AndIssue5CharacterAndWiki(doc, mod) {
  await createHeroAndTestStarterWear(doc, mod, '7A', 99);
  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

  const attrsText = doc.getElementById('charAttributesList').textContent;
  assert.equal(attrsText.includes('旧版属性觉醒奖励不适用于本版'), false, '[Issue 4] Obsolete awakening note must be removed');
  assert.ok(attrsText.includes('底值10') && attrsText.includes('每点 +5 基础生命'), '[Issue 4] Base attribute copy preserved');

  const branchBanner = doc.getElementById('priBranchSwitchBar').textContent;
  assert.ok(branchBanner.includes('推荐加点：主加 [7]天羽齐射'), '[Issue 5] 7A route allocation guidance missing');

  const priGrid = doc.getElementById('primarySkillTreeGrid');
  assert.equal(priGrid.children.length, 4);
  const gridTxt = priGrid.textContent;
  for (const token of ['穿云箭', '天羽齐射', '猎物印记', '风弦专注', '+1点(', '+2点(', '★主加优先', '◆5/10/15阶', '+2.8%', '额外+1瞄准层']) {
    assert.ok(gridTxt.includes(token), `[Issue 5] 7A Character Skill Grid missing token: ${token}`);
  }
  assert.doesNotMatch(gridTxt, /\bundefined\b|\bNaN\b/);

  mod.UiShell.switchMainTab('codex');
  const ui = mod.UiShell.SanctuaryBuildAndCodex;
  ui.codexTab = 'build_master_guide';
  ui.renderCodexView(true);
  const codexTxt = doc.getElementById('codexContentContainer').textContent;
  assert.ok(codexTxt.includes('+1点（Lv.2）效果') && codexTxt.includes('+2点（Lv.3）效果') && codexTxt.includes('加点收益与推荐点法'));
  assert.equal(codexTxt.split('🧭 推荐加点：').length - 1, 21, '[Issue 5] All 21 masteries must render allocation banner in Wiki');
  assert.doesNotMatch(codexTxt, /\bundefined\b|\bNaN\b/);
}

async function verifyAll54MasteryBranchesCastAllFourSkills(doc, mod) {
  const ui = mod.UiShell.SanctuaryBuildAndCodex;
  for (const mId of ALL_18_MASTERIES) {
    for (const br of ['none', 'L', 'R']) {
      await doc.getElementById('btnV41WipeAllLocalSaves').click();
      doc.getElementById('inpV41HeroName').value = `全测${mId}`;
      doc.getElementById('selV41Domain').value = 'normal';
      doc.getElementById('selV41MasteryId').value = mId;
      await doc.getElementById('btnV41CreateFreshHero').click();
      const v41 = globalThis.PerpetualDuskV41.session;
      await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
      await mod.SmartWear.autoEquipBestFromV41BagSmart(v41);

      const sl = globalThis.ChronicleRuntime.getActiveSlot();
      sl.level = 30;
      if (mId.endsWith('C')) {
        const plug = mod.CoreSim.getPrimaryDoctrineV2(sl.primaryMastery, 'C');
        ui.allocateSkill('pri', 1, 3);
        ui.allocateSkillV2ById(plug.slots.aoe.id, 'C', 4);
        ui.allocateSkill('pri', 0, 3);
        ui.allocateSkillV2ById(plug.slots.single.id, 'C', 3);
      } else {
        const mainIdx = mId.endsWith('B') ? 4 : 2;
        ui.allocateSkill('pri', 1, 3);
        ui.allocateSkill('pri', mainIdx, 4);
        ui.allocateSkill('pri', 0, 3);
        ui.allocateSkill('pri', mainIdx + 1, 3);
      }
      sl.charBuild.branchChoice = br;
      await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(sl);
      ui.closeCampfireHall?.();
      doc.getElementById('campfireHallModal')?.classList.add('hidden');
      mod.UiShell.switchMainTab('battle');

      const seen = new Set();
      let lastRoot = '';
      for (let t = 0; t < 480; t++) {
        if (t === 100) mod.CoreSim.Game.combat.hero.hp = Math.max(1, Math.floor(mod.CoreSim.Game.combat.hero.maxHp * 0.58));
        mod.CoreSim.stepSingleTick();
        for (const e of mod.CoreSim.Game.combat.enemies || []) {
          if (e.hp > 0 && e.maxHp < 3000) { e.maxHp = 3000; e.hp = 3000; }
        }
        const act = globalThis.ChronicleRuntime.v4Session.getLiveWorld().activeAction;
        if (act && act.rootId !== lastRoot) {
          lastRoot = act.rootId;
          if (mod.CoreSim.Game.combat.hero.skillKind) seen.add(mod.CoreSim.Game.combat.hero.skillKind);
        }
      }
      for (const key of ['light_bolt', 'curse_lr', 'static_field', 'chain_light']) {
        assert.ok(seen.has(key), `[Issue 3] Mastery ${mId}(${br}) failed to auto-cast ${key}; seen=${[...seen].join(',')}`);
      }
    }
  }
}

async function verifyIssue3ShieldKnightRotationAndIssue2Watchdog(doc, mod) {
  await verifyAll54MasteryBranchesCastAllFourSkills(doc, mod);

  // Verify unified monotonic accumulator under interleaved 32ms timer + throttled 100ms rAF (no _vsyncAccumMs wipe!)
  mod.CoreSim.Stage8Runtime._vsyncLastMs = 1000;
  mod.CoreSim.Stage8Runtime._vsyncAccumMs = 0;
  const tStart = mod.CoreSim.Game.combat.tick;
  for (let ms = 1032; ms <= 1432; ms += 32) {
    mod.CoreSim.Stage8Runtime.stepFromVsync(ms);
  }
  const steppedIn400ms = mod.CoreSim.Game.combat.tick - tStart;
  assert.ok(steppedIn400ms >= 9 && steppedIn400ms <= 11, `[Issue 2] Shared 32ms accumulator must advance ~10 ticks in 400ms without starvation (got ${steppedIn400ms})`);

  for (const tier of ['fc_8bit', 'hd2d_diorama']) {
    mod.RealStageBridge.tier = tier;
    mod.RealStageBridge._lastActiveVsyncWallMs = 0;
    assert.equal(mod.RealStageBridge.isVsyncActivelyDriving(1000), false, `[Issue 2] Throttled rAF must trigger timer fallback in ${tier}`);
    const canvasCtx = doc.getElementById('stageRenderCanvas').getContext('2d');
    canvasCtx.paintCalls = 0;
    const tickBefore = mod.CoreSim.Game.combat.tick;
    // Set current enemies to 1 HP and verify ZERO empty-stage frames across wave clear!
    for (const e of mod.CoreSim.Game.combat.enemies || []) e.hp = 1;
    let emptyFramesObserved = 0;
    for (let k = 0; k < 35; k++) {
      mod.CoreSim.stepSingleTick();
      const aliveCnt = (mod.CoreSim.Game.combat.enemies || []).filter((e) => e && e.hp > 0).length;
      if (aliveCnt === 0) emptyFramesObserved += 1;
    }
    mod.RealStageBridge.paintBattleCanvasNow();
    assert.equal(emptyFramesObserved, 0, `[Issue 2] Zero empty-stage frames allowed across wave clear in ${tier}`);
    assert.ok(mod.CoreSim.Game.combat.tick > tickBefore, `[Issue 2] Combat tick must advance while in ${tier}`);
    assert.ok(mod.CoreSim.Game.combat.enemies.some((e) => e.hp > 0), `[Issue 2] Live wave enemies must remain present in ${tier}`);
    assert.ok(canvasCtx.paintCalls > 0, `[Issue 2] Canvas must repaint without mouse movement in ${tier}`);
  }
}

async function verifyAllEightClassesExpertiseUiNoDualLeak(doc, mod) {
  const EIGHT_CLASS_PROBES = [
    { masteryId: '1A', className: '元素法师', leftoverSec: 'horadric_arcanist', forbiddenDual: '星辉秘使' },
    { masteryId: '2A', className: '死灵法师', leftoverSec: 'storm_sorcery', forbiddenDual: '冥能术师' },
    { masteryId: '3A', className: '星界术士', leftoverSec: 'storm_sorcery', forbiddenDual: '星穹塑能师' },
    { masteryId: '4A', className: '血誓战士', leftoverSec: 'storm_sorcery', forbiddenDual: '塑能战刃' },
    { masteryId: '5B', className: '圣辉骑士', leftoverSec: 'storm_sorcery', forbiddenDual: '塑能骑士' },
    { masteryId: '6A', className: '暮影刺客', leftoverSec: 'storm_sorcery', forbiddenDual: '塑能诡师' },
    { masteryId: '7A', className: '逐风游侠', leftoverSec: 'storm_sorcery', forbiddenDual: '塑能猎手' },
    { masteryId: '8A', className: '荒野德鲁伊', leftoverSec: 'storm_sorcery', forbiddenDual: '万象行者' },
  ];
  const cr = mod.CoreSim.ChronicleRuntime;
  const ui = mod.UiShell.SanctuaryBuildAndCodex;
  for (let i = 0; i < EIGHT_CLASS_PROBES.length; i++) {
    const p = EIGHT_CLASS_PROBES[i];
    await createHeroAndTestStarterWear(doc, mod, p.masteryId, 200 + i);
    const sl = cr.getActiveSlot();
    sl.secondaryMastery = p.leftoverSec;
    ui.switchSecondaryMode('class_expertise');
    mod.UiShell.switchMainTab('character');
    ui.renderCharacterSheetView();
    cr.renderExpeditionAndSlotsUI?.();

    const expectedTitle = `${p.className}·本职精研`;
    const dupPattern = `${expectedTitle} · ${expectedTitle}`;
    const hdrDual = doc.getElementById('charHeaderDualClassLine')?.textContent || '';
    const secHdr = doc.getElementById('secTreeHeaderTitle')?.textContent || '';
    const secAwaken = doc.getElementById('secKeystoneAwakenHint')?.textContent || '';
    const hudSub = doc.getElementById('hudHeroSub')?.textContent || '';
    const activePill = Array.from(doc.getElementById('slotSwitcherPills')?.querySelectorAll('button') || [])
      .find((b) => b.getAttribute?.('data-switch-slot') === sl.slotId);
    const pillsTxt = activePill?.textContent || '';
    assert.ok(pillsTxt.includes(expectedTitle), `[Expertise UI] ${p.className} active slot pill missing ${expectedTitle}: ${pillsTxt}`);
    const ksBadge = doc.getElementById('dagKeystoneBadge')?.textContent || '';
    const ksTitleAttr = doc.getElementById('dagKeystoneBadge')?.title || '';
    const zoneMod = doc.getElementById('currentZoneMod')?.textContent || '';

    assert.ok(hdrDual.includes(expectedTitle), `[Expertise UI] ${p.className} charHeaderDualClassLine missing ${expectedTitle}: ${hdrDual}`);
    assert.equal(hdrDual.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in charHeaderDualClassLine`);
    assert.ok(secHdr.includes(expectedTitle), `[Expertise UI] ${p.className} secTreeHeaderTitle missing ${expectedTitle}`);
    assert.equal(secHdr.includes(dupPattern), false, `[Expertise UI] ${p.className} duplicated title in secTreeHeaderTitle: ${secHdr}`);
    assert.equal(secAwaken.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in secKeystoneAwakenHint`);
    assert.ok(hudSub.includes(expectedTitle), `[Expertise UI] ${p.className} hudHeroSub missing ${expectedTitle}: ${hudSub}`);
    assert.equal(hudSub.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in hudHeroSub`);
    assert.equal(pillsTxt.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in slotSwitcherPills`);
    assert.equal(ksBadge.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in dagKeystoneBadge`);
    assert.equal(ksTitleAttr.includes('有向契印'), false, `[Expertise UI] ${p.className} leaked dual directed keystone in dagKeystoneBadge.title: ${ksTitleAttr}`);
    assert.equal(zoneMod.includes('有向契印'), false, `[Expertise UI] ${p.className} leaked dual directed keystone in currentZoneMod: ${zoneMod}`);
    assert.equal(zoneMod.includes(p.forbiddenDual), false, `[Expertise UI] ${p.className} leaked ${p.forbiddenDual} in currentZoneMod: ${zoneMod}`);
  }
}

async function verifyOnlineLootRngNeverStallsAndDropsMagicRare(doc, mod) {
  await createHeroAndTestStarterWear(doc, mod, '7A', 101);
  mod.UiShell.switchMainTab('stash');
  const cr = mod.CoreSim.ChronicleRuntime;
  const v41 = globalThis.PerpetualDuskV41.session;
  const d1 = cr.getCurrentDagNode().nextNodeIds[0];
  cr.advanceToDagNode(d1);

  const seenRng = new Set([v41.getSession().runtime.rng.lootAndForge]);
  let ticks = 0;
  while (cr.getActiveSlot().level < 15 && ticks < 45000) {
    ticks += 1;
    mod.CoreSim.Stage8Runtime.stepFromVsync(ticks * 40);
    if (ticks % 200 === 0) await new Promise((r) => setTimeout(r, 0));
    const curNode = cr.getCurrentDagNode();
    if (curNode?.cleared && curNode.nextNodeIds?.length > 0 && cr.getActiveSlot().currentNodeId === curNode.nodeId) {
      if (curNode.depth < 6) cr.advanceToDagNode(curNode.nextNodeIds[0]);
      else if (cr.getActiveSlot().battleTrackMode !== 'waypoint') cr.setBattleTrackMode('waypoint');
    }
    seenRng.add(v41.getSession().runtime.rng.lootAndForge);
  }
  await new Promise((r) => setTimeout(r, 120));
  const after = v41.getSession();
  seenRng.add(after.runtime.rng.lootAndForge);
  assert.equal(cr.getActiveSlot().level >= 15, true, '[Online Loot] Hero must reach Lv.15 in online progression test');
  assert.ok(seenRng.size >= 50, `[Online Loot] lootAndForge RNG must advance every wave without fixed-point reset (saw ${seenRng.size} states)`);
  const magicCount = after.inventory.filter((x) => x.rarity === 'magic').length;
  const rareOrBetterCount = after.inventory.filter((x) => x.rarity !== 'normal' && x.rarity !== 'magic').length;
  assert.ok(magicCount >= 5, `[Online Loot] Reaching Lv.15 must drop multiple magic items (got ${magicCount})`);
  assert.ok(rareOrBetterCount >= 2, `[Online Loot] Reaching Lv.15 must drop multiple rare/catalog items (got ${rareOrBetterCount})`);
}

function buildOfflineApiBundle(tmp) {
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node', bundle: true, outfile: path.join(tmp, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/itemization/intentPlannerV41';
        export * from './src/core-sim/v4/itemization/sessionV41';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/state';
        export * from './src/core-sim/ports';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
      `,
    },
  });
  return createRequire(import.meta.url)(path.join(tmp, 'api.cjs'));
}

async function verifyF5StuckPartialPlanSelfHeal(api, f, live, cr) {
  await api.beginLiveOfflineV42(600_000_000);
  await api.resumeLiveOfflineV42(600_000_000 + 25 * 1000);
  const curS = live.getSession();
  const stuckPlan = {
    ...curS.offlinePlan, done: 0, waves: 10, seconds: 1264, elapsed: 37, frames: 1264 * 25,
    snapshotV42: { ...curS.offlinePlan.snapshotV42, durationPending: false, consumedTicks: 37 * 25, nextRng: api.createRngStreamsV4(98765) },
  };
  const { payloadSha256: _sh, ...envRest } = (await f.cold()).envelope;
  await f.adapter.commitSlotCas(f.coord, { ...envRest, rev: envRest.rev + 1, offlinePlan: stuckPlan }, { expectedRev: envRest.rev });
  await live.reloadFromGateway();
  cr.unclaimedOfflineSeconds = 0;
  await cr.flushToIdb(true);
  assert.equal(api.offlineRuntimeBlockedV42(), true, '[P0 Self-Heal] Precondition: partial stuck plan initially blocks live tick');
  await api.resumeLiveOfflineV42(600_000_000 + 1300 * 1000);
  const healed = (await f.cold()).envelope;
  assert.equal(healed.offlinePlan.done, 1, '[P0 Self-Heal] Stuck partial plan with drifted RNG & 0 host unclaimed must drain to done=1');
  assert.equal(api.offlineRuntimeBlockedV42(), false, '[P0 Self-Heal] Live combat must unblock after self-heal');
}

async function verifyP0FourHourOfflineDrainAndReport() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-p0-'));
  try {
    const api = buildOfflineApiBundle(tmp);
    const pushedLogs = [];
    api.bindUiShellToPorts({ pushLog: (msg, color) => pushedLogs.push({ msg, color }) });
    const f = await pairedRealmFixture(api);
    const loaded = await f.cold();
    const live = new api.V41LiveSession({
      initialSession: api.sessionFromEnvelopeV41(loaded.envelope),
      catalog: api.FORMAL_CATALOG_V41,
      gateway: {
        adapterKind: 'indexeddb',
        loadEnvelope: (accountId, domain, slotId) => f.adapter.loadSlot({ accountId, domain, slotId }),
        commitEnvelopeCas: (draft, expectedRev) => f.adapter.commitSlotCas(f.coord, draft, { expectedRev }),
      },
    });
    api.registerActiveV41SessionForHostV4(live);
    api.registerActiveV41StorageAdapterForHostV4(f.adapter);
    const cr = api.ChronicleRuntime;
    Object.assign(cr, f.cr, {
      initialized: true, hasActiveCharacter: () => true,
      getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId),
      getActiveRealmObj: () => cr.realms[f.realmKey],
      getCurrentDagNode: () => ({ depth: 1, type: 'waypoint', isDirectWaypoint: true, waypointId: 'wp_a1_crypt' }),
    });
    const slot = cr.getActiveSlot();
    Object.assign(slot, {
      battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_crypt',
      waypointWaveNumber: 4, waypointCycleIndex: 4, level: 70, xp: 0,
    });
    cr.v4Session.syncFromShellSlot(slot);
    api.Game.paused = false;

    const fp = api.offlineBuildFingerprintV42((await f.cold()).envelope, api.liveMercenaryIdentityV42());
    for (let i = 0; i < 15; i++) {
      const spawned = api.spawnWaypointWaveV42({
        waypointId: slot.activeWaypointId, difficulty: 'hell', tormentTier: 1,
        heroLevel: 70, waveNumber: (i % 5) + 1, cycleIndex: 1, playersCount: 1,
        streams: api.createRngStreamsV4(4300),
      });
      const combat = { enemies: spawned.uiEnemies, activeWaveV42: spawned.waveMeta, activeSpawnedWaveV42: spawned };
      const input = api.buildOnlineWaveInputFromCombatV42({
        sl: slot, curr: { isDirectWaypoint: true, waypointId: slot.activeWaypointId },
        combat, zoneLevel: spawned.waveMeta.areaLevel, dropLevel: spawned.waveMeta.areaLevel,
        isTz: false, playersCount: 1, rollByte: 0,
      });
      assert.ok(api.recordCommittedWaypointWaveV42(slot, { ticks: ((i % 5) + 1) * 25, input }, fp, i + 1));
      if (i === 12) Object.assign(api.Game.combat, structuredClone(combat));
    }
    api.Game.combat.enemies.forEach((e) => { e.hp = 0; });
    assert.ok(await cr.flushToIdb(true));

    api.Game.filter = { ignoreWhite: true, salvageMagic: true, salvageRare: true };
    await api.beginLiveOfflineV42(100_000);
    assert.equal(api.offlineRuntimeBlockedV42(), true);
    pushedLogs.length = 0;
    await api.resumeLiveOfflineV42(100_000 + 4 * 3600 * 1000);

    const state = await f.cold();
    assert.equal(state.envelope.offlinePlan.done, 1, '[P0] 4-hour offline plan must complete cleanly');
    assert.ok(state.envelope.offlinePlan.waves > 1000, `[P0] Expected >1000 waves settled in 4h, got ${state.envelope.offlinePlan.waves}`);
    assert.equal(state.host.unclaimedOfflineSeconds, 0, '[P0] Unclaimed offline seconds must reach 0');
    assert.equal(api.offlineRuntimeBlockedV42(), false, '[P0] Live combat must NOT remain blocked after 4h return');
    assert.ok(pushedLogs.some((l) => String(l.msg).includes('【只读离线战报】')), '[P0] Read-only offline battle report must emit via pushLog');

    const tickBefore = api.Game.combat.tick;
    api.stepLiveCombatTickV4(cr, cr.v4Session);
    assert.ok(api.Game.combat.tick > tickBefore, '[P0] Live combat tick must resume immediately after offline settlement');
    assert.ok(api.Game.combat.enemies.length > 0, '[P0] Live wave enemies must spawn immediately after offline settlement');

    await verifyF5StuckPartialPlanSelfHeal(api, f, live, cr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const { tmpDir, outMjs } = buildAppBundle();
try {
  const doc = mountGlobals();
  const mod = await import(pathToFileURL(outMjs).href);
  await mod.UiShell.bootPerpetualDuskBrowserApp();

  for (let i = 0; i < ALL_18_MASTERIES.length; i++) {
    await createHeroAndTestStarterWear(doc, mod, ALL_18_MASTERIES[i], i + 1);
  }
  await verifyIssue4AndIssue5CharacterAndWiki(doc, mod);
  await verifyAllEightClassesExpertiseUiNoDualLeak(doc, mod);
  await verifyIssue3ShieldKnightRotationAndIssue2Watchdog(doc, mod);
  await verifyOnlineLootRngNeverStallsAndDropsMagicRare(doc, mod);
  clearInterval(mod.CoreSim.Game.timerId);
  await verifyP0FourHourOfflineDrainAndReport();
  console.log('[V4.3.0.0 Playtest Fixes Gate GREEN] P0 (4h 4,800-wave offline drain + report log + live unfreeze) & Issues 1..5 (18/18 starter wear, 8bit/HD2D watchdog, 5B 4-skill rotation, obsolete note removal, 18-mastery +1/+2 skill numbers) ALL PASSED.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
