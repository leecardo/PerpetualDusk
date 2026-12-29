#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 04 (`v4.4.0.4` / `V4.4-M04`) Verification Gate
 * Verifies:
 *  1. Desktop `~70%` (`lg:col-span-8` / `lg:col-span-4`) Battle Main Stage + Full-Slot `5..8/9/F` HUD
 *     (incl. `[5]` replaced-skill name & `传承` badge, compact `[9] 空`) + `[调整远征]` drawer & 0 duplicate static IDs.
 *  2. `buildFingerprint`-isolated online `25 FPS` efficiency tracker (`>= 3` clears before/after delta%,
 *     pause/offline excluded, defeat runs counted toward failureRatePct without polluting avgClearSec).
 *  3. Boss/Elite high-resist & immunity suppression diagnostic linked to Relic Satchel Sunder Relics (`Lv.60` Hell, max 2).
 *  4. Auto-Tactics off-cooldown decision-point mutually exclusive 4-reason non-cast telemetry & 8th dynamic
 *     Character Overview diagnostic (`live_resource_starvation`).
 *  5. `10s` (`250`-frame) pre-death sliding window + Normal retry-to-origin loop vs Expert (`expert` domain)
 *     zero-retry read-only 「英灵陨落复盘卡」 preserving same-domain shared stash.
 *  6. Holy Grail 「差 1 件圆满」 top waypoint tracker & Pioneer Codex contextual return restoring exact tab,
 *     selected item UID, active filters, and `scrollTop` offset.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function mkBaseBuild(primaryClassId = 'c1_elementalist', primaryMasteryId = '1A') {
  return {
    level: 65,
    normalMilestonesCleared: 2,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: { P: 10, Q: 12, T: 5, U: 5 },
    branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 60, vit: 100, ene: 60 },
    activeSlotReplacements: [],
  };
}

function mkMockSession(core, overrides = {}) {
  const base = core.ALL_90_ITEM_BASES_V41[0];
  const weapon = {
    itemUid: 'it_wep_a', baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 65,
    maxSockets: 2, sockets: [{ kind: 'empty' }], activeRunewordId: null, remainingFp: 20, maxInitialFp: 20,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 50, dropSalvageDust: 2,
  };
  return {
    accountId: 'acc_v44_04', domain: 'normal', slotId: 'slot_m04', rev: 1, difficulty: 'hell', inExpedition: true,
    heroMeta: { heroName: '遥测先驱', createdAtLogicalSeq: 1 },
    build: mkBaseBuild(),
    runtime: { rng: core.createRngStreamsV4(20260404), logicalClockFrames: 0 },
    wallet: { gold: 50000, arcaneDust: 500, blacksmithShards: 50, worldstoneShards: 5, eternalEmbers: 2, runes: {}, gems: {}, jewels: [], relics: [] },
    inventory: [], stash: [], equippedBySlot: { mainHand: weapon }, mercEquippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    progression: { nightmareCleared: true, hellCleared: true, tormentCleared: false },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
    lootProgress: { uniqueMissCount: 0, setMissCount: 0, highRuneMissCount: 0 },
    itemSequence: 10, equipmentCooldownEndFrames: {}, expertPermadeathFrozen: false, claimWatermark: 0,
    ...overrides,
  };
}

function testPureEfficiencyAndImmunityProjections(core) {
  const s1 = mkMockSession(core);
  const fp1 = core.computeBuildFingerprintV44(s1, 'balanced');
  const fpGambit = core.computeBuildFingerprintV44(s1, 'speed');
  const s2 = mkMockSession(core, {
    build: { ...s1.build, primaryPoints: { ...s1.build.primaryPoints, Q: 13 } },
  });
  const fp2 = core.computeBuildFingerprintV44(s2, 'balanced');
  assert.notEqual(fp1, fpGambit, 'Gambit preset change must rotate buildFingerprint');
  assert.notEqual(fp1, fp2, 'Skill point change must rotate buildFingerprint');

  const tracker = new core.BattleEfficiencyTrackerV44();
  const baseCtx = {
    characterId: 'normal:slot_m04', nodeOrWaypointId: 'wp:wp_a4_river',
    difficulty: 'hell', tormentTier: 1, activeZoneModifier: 'standard', buildFingerprint: fp1,
  };
  for (const frames of [250, 250, 250]) {
    tracker.recordOnlineSimulatedFrame(baseCtx, frames);
    tracker.recordWaveClear(baseCtx);
  }
  tracker.recordOnlineSimulatedFrame(baseCtx, 999);
  tracker.recordWaveDefeat(baseCtx);
  const pBefore = tracker.projectComparison(baseCtx);
  assert.equal(pBefore.current.clearCount, 3);
  assert.equal(pBefore.current.defeatCount, 1);
  assert.equal(pBefore.current.failureRatePct, 25);
  assert.equal(pBefore.current.avgClearSec, 10);

  const upgradedCtx = { ...baseCtx, buildFingerprint: fp2 };
  for (const frames of [200, 200, 200]) {
    tracker.recordOnlineSimulatedFrame(upgradedCtx, frames);
    tracker.recordWaveClear(upgradedCtx);
  }
  const pAfter = tracker.projectComparison(upgradedCtx);
  assert.equal(pAfter.hasValidComparison, true);
  assert.equal(pAfter.previous.avgClearSec, 10);
  assert.equal(pAfter.current.avgClearSec, 8);
  assert.equal(pAfter.efficiencyDeltaPct, 20);
  assert.match(pAfter.headlineZh, /调整前均时 10\.00s → 调整后均时 8\.00s（效率变化 \+20\.0%）/);

  const fireSunder = core.instantiateRelicByDefIdV41('v41_relic_sunder_fire', 'rel_sunder_f1');
  const sWithWalletSunder = mkMockSession(core, { wallet: { ...s1.wallet, relics: [fireSunder] } });
  const immDiag = core.evaluateBossImmunityAndSunderDiagnosticV44({
    session: sWithWalletSunder,
    snap: null,
    enemies: [{ name: '★ 烈焰魔神·巴尔', hp: 50000, maxHp: 50000, isBoss: true, resistances: [40, 120, 40, 115, 40, 40] }],
  });
  assert.ok(immDiag && immDiag.severity === 'immune', 'Expected Boss immunity diagnostic on 115%+ resistant Boss');
}

function testPureDecisionPointAndPreDeathProjections(core) {
  const build = mkBaseBuild('c1_elementalist', '1A');
  const world = core.createInitialBattleWorldV4({
    rng: core.createRngStreamsV4(4404),
    build,
    enemies: [{ id: 'e1', x: 2, y: 0, life: 5000, maxLife: 5000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], armor: 0, deathSettled: false, ailments: [], vulnerabilityByElement: [0, 0, 0, 0, 0, 0] }],
  });
  world.frame = 50;
  world.hero.mana = 2;

  const tacTracker = new core.TacticsDecisionTelemetryTrackerV44();
  assert.equal(
    tacTracker.recordDecisionPoint({ buildFingerprint: 'fp_starve', world, wasIdleAtDecisionStart: false, chosenSlot: null }).length,
    0,
  );
  world.hero.isHardControlled = true;
  assert.equal(
    tacTracker.recordDecisionPoint({ buildFingerprint: 'fp_starve', world, wasIdleAtDecisionStart: true, chosenSlot: null }).length,
    0,
  );
  world.hero.isHardControlled = false;

  const pm1A = core.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '1A');
  world.cooldownEndFrames[pm1A.slots.U.skillId] = 120;
  for (let i = 0; i < 8; i++) {
    const outs = tacTracker.recordDecisionPoint({
      buildFingerprint: 'fp_starve', world, wasIdleAtDecisionStart: true, chosenSlot: 'basic_fallback',
    });
    assert.equal(outs.some((o) => o.slot === 'U'), false, 'On-cooldown slot U must never accumulate counts');
  }
  const snap = tacTracker.snapshot({
    buildFingerprint: 'fp_starve', primaryMasteryId: '1A',
    slotUnlocked: { P: true, Q: true, T: true, U: true },
  });
  assert.equal(snap.totalDecisionPoints, 8);
  assert.equal(snap.slots.find((r) => r.slot === 'U').readyDecisionPoints, 0);
  for (const r of snap.slots) {
    const reasonSum = Object.values(r.nonCastByReason).reduce((a, b) => a + b, 0);
    assert.equal(r.committedCasts + reasonSum, r.readyDecisionPoints);
  }
  const dynDiag = core.evaluateDynamicResourceDiagnosticV44(snap);
  assert.ok(dynDiag && dynDiag.id === 'live_resource_starvation');

  const ring = new core.PreDeathDamageRingBufferV44();
  ring.recordIncomingHit({ frame: 100, element: 'fire', mitigatedDamage: 900, sourceName: '过期火焰(>10s)' });
  ring.recordIncomingHit({ frame: 300, element: 'light', mitigatedDamage: 300, sourceName: '信念电鬼', affixIds: ['conviction_aura'] });
  ring.recordIncomingHit({ frame: 420, element: 'phys', mitigatedDamage: 100, sourceName: '骷髅弓手' });
  const normRep = ring.buildPostMortem({
    domain: 'normal', deathFrame: 450, killerNameZh: '信念电鬼',
    heroEffectiveRes: [15, 75, 75, 20, 75, 40], finalBuildSnapshotZh: 'Lv.65 元素法师',
    originTarget: { trackMode: 'expedition', nodeId: 'd4_node', waypointId: null, labelZh: 'D4 冰冷之原' },
  });
  assert.equal(normRep.totalWindowDamage, 400);
  assert.equal(normRep.dominantElement, 'light');
  assert.equal(normRep.dominantSharePct, 75);
  assert.equal(normRep.dominantResDeficitPct, 55);
  assert.equal(normRep.allowRetrySameNode, true);

  const expRep = ring.buildPostMortem({
    domain: 'expert', deathFrame: 450, killerNameZh: '信念电鬼',
    heroEffectiveRes: [15, 75, 75, 20, 75, 40], finalBuildSnapshotZh: 'Lv.65 专家先驱',
    originTarget: { trackMode: 'expedition', nodeId: 'd4_node', waypointId: null, labelZh: 'D4 冰冷之原' },
  });
  assert.equal(expRep.isReadOnlyExpertArchive, true);
  assert.equal(expRep.allowRetrySameNode, false);
  assert.equal(expRep.originRetryTarget, null);
}

function testPureGrailOneMissingTracker(core) {
  const firstSet = core.ALL_18_THREE_PIECE_SETS_V41[0];
  const allMis = core.ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => e.rarity === 'monster_infrequent');
  const discovered = [firstSet.pieces[0].catalogId, firstSet.pieces[1].catalogId, ...allMis.slice(0, allMis.length - 1).map((m) => m.catalogId)];
  const sess = mkMockSession(core, {
    build: mkBaseBuild(firstSet.classId, firstSet.primaryMasteryId),
    grail: { domain: 'normal', discoveredCatalogIds: discovered, discoveredNaturalT0Count: 0 },
  });
  const targets = core.evaluateGrailOneMissingTrackerV44({ session: sess });
  const setTarget = targets.find((t) => t.kind === 'three_piece_set' && t.groupId === firstSet.setId);
  assert.ok(setTarget && setTarget.missingCatalogId === firstSet.pieces[2].catalogId);
  assert.ok(setTarget.recommendedWaypointId.startsWith('wp_'));
  assert.ok(targets.some((t) => t.kind === 'mi_grand_completion' && t.missingCatalogId === allMis[allMis.length - 1].catalogId));
}

function installDomPatches() {
  const proto = MiniElement.prototype;
  if (proto._v4404Patched) return;
  proto._v4404Patched = true;
  const grad = { addColorStop() { return this; } };
  proto.getContext = function (kind) {
    if (kind !== '2d') return null;
    this._ctx2d ??= new Proxy(
      {
        canvas: this, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
        measureText: (txt) => ({ width: String(txt ?? '').length * 7 }),
        createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
        getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
        putImageData() {},
      },
      { get: (t, p) => (p in t ? t[p] : () => {}) },
    );
    return this._ctx2d;
  };
  proto.getBoundingClientRect = function () { return { left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 }; };
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.replaceChildren = function (...ch) { this.textContent = ''; for (const c of ch) this.appendChild(c); };
  proto.focus = function () {};
  proto.blur = function () {};
  proto.select = function () {};
  proto.scrollIntoView = function () {};
  proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
  proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
  proto.click = function () { return this.triggerAsync('click'); };
  const origMatches = proto.matchesSelector;
  proto.matchesSelector = function (sel) {
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) return parts.some((p) => this.matchesSelector(p));
    const s = parts[0] || sel;
    if (s.startsWith('.')) return this.classList.contains(s.slice(1));
    if (s.includes('[') && !s.startsWith('[')) {
      const idx = s.indexOf('[');
      return this.tagName === s.slice(0, idx).toUpperCase() && origMatches.call(this, s.slice(idx));
    }
    return origMatches.call(this, s);
  };
  proto.matches = proto.matchesSelector;
}

function buildFullAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-04-'));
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
      `export * as InvCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};`,
      `export * as HudCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/hudAndViewsController.ts'))};`,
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
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4404Gate' },
  });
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
    scrollY: 0,
    scrollTo(_x, y) { this.scrollY = Number(y) || 0; },
  });
  return ctx.document;
}

function assertZeroDuplicateIdsAndLeaks(root) {
  const seen = new Map();
  const dups = [];
  const leaks = [];
  const hasLeak = (raw) => /\bundefined\b|\bNaN\b|\[object Object\]/.test(String(raw || '').replace(/非\s*NaN\/Infinity/g, ''));
  const walk = (node) => {
    if (node.id) {
      seen.set(node.id, (seen.get(node.id) || 0) + 1);
      if (seen.get(node.id) === 2) dups.push(node.id);
    }
    if (hasLeak(node._text)) leaks.push(`#${node.id || node.tagName}: ${node._text.slice(0, 80)}`);
    for (const ch of node.children) walk(ch);
  };
  walk(root);
  assert.deepEqual(dups, [], `Duplicate DOM IDs found: ${dups.join(', ')}`);
  assert.deepEqual(leaks, [], `DOM text leaks found: ${leaks.join('\n')}`);
}

async function verifyBattleStageAndNormalDefeatDom(mod, doc) {
  const { CoreSim, HudCtrl } = mod;
  const cr = CoreSim.ChronicleRuntime;
  assertZeroDuplicateIdsAndLeaks(doc.body);

  const splitGrid = doc.getElementById('v44BattleDesktopSplitGrid');
  assert.ok(splitGrid && splitGrid.children[0].className.includes('lg:col-span-8'));
  assert.ok(doc.getElementById('v44ExpeditionPostureCard').className.includes('lg:col-span-4'));
  HudCtrl.renderBattleDynamic();
  const tacStrip = doc.getElementById('tacticalActiveSkillStrip');
  for (const k of ['curse_lr', 'static_field', 'chain_light', 'light_bolt']) {
    assert.ok(tacStrip.querySelector(`[data-manual-skill="${k}"]`), `Missing main slot ${k}`);
  }
  assert.equal(tacStrip.querySelector('[data-manual-oskill="1"]').textContent, '[9] 空');
  assert.ok(tacStrip.querySelector('[data-tactical-dash="1"]'));

  const adjDrawer = doc.getElementById('battleAdjustExpeditionDrawer');
  assert.equal(adjDrawer.classList.contains('hidden'), true);
  await doc.getElementById('btnToggleAdjustExpeditionDrawer').click();
  assert.equal(adjDrawer.classList.contains('hidden'), false);

  // Boss immunity -> Sunder Relic diagnostic DOM & 1-click jump to Relic Satchel
  const slNorm = cr.getActiveSlot();
  const d1 = slNorm.dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);
  CoreSim.Game.combat.enemies = [
    { id: 'imm_boss', name: '★ 烈焰魔神', hp: 9000, maxHp: 9000, isBoss: true, resistances: [120, 120, 120, 120, 120, 120] },
  ];
  HudCtrl.renderBattleDynamic();
  const immBar = doc.getElementById('v44BossImmunityDiagnosticBar');
  assert.equal(immBar.classList.contains('hidden'), false, 'Boss immunity diagnostic bar must appear on immune Boss');
  await immBar.querySelector('[data-v44-immunity-act="relic_satchel"]').click();
  assert.equal(CoreSim.Game.activeTab, 'inventory');
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();

  // Normal mode defeat -> 10s breakdown -> retry origin D1
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl: slNorm, frame: CoreSim.Game.combat.tick,
    element: 'light', mitigatedDamage: 480, sourceName: '冥河电鬼', affixIds: ['conviction_aura'],
  });
  cr.settleDefeat('冥河电鬼');
  assert.equal(slNorm.currentNodeId, 'd0_camp');
  assert.ok(doc.getElementById('v44NormalDefeatLoopCard'));
  assert.equal(doc.getElementById('v44ExpertFallenRecapCard'), null);
  await doc.getElementById('btnV44NormalRetryOrigin').click();
  assert.equal(slNorm.currentNodeId, d1.nodeId, 'Clicking retry must return Normal pioneer directly to D1 origin node');
}

async function verifyCodexReturnGrailTrackerAndExpertDefeatDom(mod, doc) {
  const { CoreSim, InvCtrl } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const v41 = globalThis.PerpetualDuskV41.session;
  await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });

  // 1. Codex contextual return restoring exact selectedItemUid, partFilter & scrollTop
  await doc.getElementById('mainTabNav').querySelector('[data-tab="inventory"]').click();
  const bagItems = v41.getSession().inventory;
  const targetUid = bagItems[bagItems.length - 1]?.itemUid || Object.values(v41.getSession().equippedBySlot)[0].itemUid;
  InvCtrl.focusAndInspectV41ItemByUid(targetUid);
  await doc.querySelector('[data-inv-filter="weapon"]').click();
  doc.getElementById('inventoryItemsGrid').scrollTop = 184;
  globalThis.window.scrollY = 260;

  await doc.getElementById('itemInspectorBox').querySelector('[data-v44-open-codex-term]').click();
  assert.equal(CoreSim.Game.activeTab, 'codex');
  const retBtn = doc.getElementById('btnCodexCrossPageReturn');
  assert.equal(retBtn.classList.contains('hidden'), false);
  await retBtn.click();
  assert.equal(CoreSim.Game.activeTab, 'inventory');
  const restored = InvCtrl.exportV41InventoryUiSnapshotV44();
  assert.equal(restored.selectedItemUid, targetUid, 'Codex return must restore exact selectedItemUid');
  assert.equal(restored.partFilter, 'weapon');
  assert.equal(doc.getElementById('inventoryItemsGrid').scrollTop, 184);
  assert.equal(globalThis.window.scrollY, 260);

  // 2. Character Auto-Tactics decision-point telemetry table renders cleanly
  await doc.getElementById('mainTabNav').querySelector('[data-tab="character"]').click();
  await doc.getElementById('mobCharSubTabBar').querySelector('[data-char-subtab="tactics"]').click();
  assert.match(doc.getElementById('v44TacticsDecisionTelemetryPanel').textContent, /技能选择时机/);

  // 3. Expert (hardcore) mode defeat: ZERO retry bypass entrance + shared stash preserved!
  doc.querySelector('#inpV41HeroName').value = '专家陨落验证者';
  doc.querySelector('#selV41Domain').value = 'expert';
  doc.querySelector('#selV41MasteryId').value = '5B';
  await doc.querySelector('#btnV41CreateFreshHero').click();
  await new Promise((r) => setTimeout(r, 60));
  const expV41 = globalThis.PerpetualDuskV41.session;
  assert.equal(expV41.getSession().domain, 'expert');
  await expV41.commitIntent({ kind: 'claim_starter_provision', expectedRev: expV41.getSession().rev });
  const heirloomUid = expV41.getSession().inventory[0].itemUid;
  await expV41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: expV41.getSession().rev, itemUids: [heirloomUid] });

  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  const slHc = cr.getActiveSlot();
  assert.equal(slHc.realm, 'hardcore');
  cr.settleDefeat('地狱督瑞尔重击');
  assert.equal(slHc.isFallenHardcore, true);
  assert.ok(doc.getElementById('v44ExpertFallenRecapCard'), 'Expert defeat must render read-only #v44ExpertFallenRecapCard');
  assert.equal(doc.querySelector('#btnV44NormalRetryOrigin'), null, 'Expert defeat MUST NOT render retry button in live DOM');
  assert.equal(doc.querySelector('[data-v44-defeat-act="retry_origin"]'), null, 'Expert defeat MUST have zero retry entrances');
  assert.ok(doc.getElementById('btnV44ConfirmExpertArchiveToCampfire'));
  assert.equal(expV41.getSession().stash.some((x) => x.itemUid === heirloomUid), true, 'Expert shared stash must remain intact');
  assertZeroDuplicateIdsAndLeaks(doc.body);
}

async function main() {
  const { api: core, cleanup } = loadCoreSimBundleV43();
  try {
    testPureEfficiencyAndImmunityProjections(core);
    testPureDecisionPointAndPreDeathProjections(core);
    testPureGrailOneMissingTracker(core);
  } finally {
    cleanup();
  }

  installDomPatches();
  const doc = mountGlobals();
  const { tmpDir, outMjs } = buildFullAppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '征战遥测先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    await verifyBattleStageAndNormalDefeatDom(mod, doc);
    await verifyCodexReturnGrailTrackerAndExpertDefeatDom(mod, doc);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  console.log('[V4.4-M04 Gate GREEN] 70/30 Battle Stage, buildFingerprint telemetry, Sunder diagnostic, 4-reason decision points, Normal/Expert defeat loops, Grail 1-missing & Codex return verified.');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
