#!/usr/bin/env node
/**
 * PerpetualDusk V4.6 · Milestone M06 Gate (`test_v46_06_ui_telemetry_and_codex_projection.mjs`)
 * Verifies V4.6 Master Roadmap §7.6:
 *  1. Waypoint threat warning badges (dominant DoTs & NM+/Hell reworked elite affix hints on cards & detail view)
 *  2. HUD 4-color stacked DoT badges (`poison`/`bleed`/`burn`/`frostbite`) + Stage `25F` molten ember countdown ring
 *  3. Defeat post-mortem DoT lethal share (`dotSharePct`), `25F` burst attribution, gap diagnosis & 1-click jump to Altar `W11`
 *  4. Altar `W11` dual-pool (`W11_DEFENSE` `2×miasmaEssence` / `W11_MASTERY` `1×stygianSigil`) preview, lock-safe commit & result banner
 *  5. Grail (`187`) & Codex (`21` masteries, `42` runewords w/ `['S','W']` cross-host, `99` bases, `109` affixes, `21` facets, `28` relics) UI indexing
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';

const ROOT = path.resolve(import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function buildM06AppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v46-m06-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubMjs = path.join(tmpDir, 'stub.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubMjs, 'export const INLINE_SPRITE_URIS = {}; export default INLINE_SPRITE_URIS;\n');
  fs.writeFileSync(
    entryTs,
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};
export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};
export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};
export * as StageMod from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};
export * as HudCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/hudAndViewsController.ts'))};
export * as InvCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};
export * as WsCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainWorkshopController.ts'))};
export * as DefeatCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v44BattleTelemetryAndDefeatUi.ts'))};
export * as WpCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/waypointAndCodexUiV42.ts'))};
export * as CodexCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainCodexController.ts'))};
export * as GrailCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainGrailController.ts'))};
export * as PlayerCat from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/playerCatalog.ts'))};
export * as V46Ui from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v46ThreatAndAltarUi.ts'))};
`,
  );
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022', `--outfile=${outMjs}`,
      '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubMjs}`,
      `--alias:dompurify=${path.join(ROOT, 'scripts/v41/mini_dom_purify_stub.mjs')}`,
    ],
    { stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function mountMiniDom() {
  const proto = MiniElement.prototype;
  if (!proto._v46M06Patched) {
    proto._v46M06Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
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
  const ctx = createIsolatedViewportContext('', 1280, 800);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, 1280, 800);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V46M06Gate' },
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
    scrollY: 0, scrollTo(_x, y) { this.scrollY = Number(y) || 0; }, confirm: () => true,
  });
  return ctx.document;
}

function mkMagicBodyArmorForW11(core) {
  const base = core.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'elite');
  assert.ok(base, 'Expected elite body armor base');
  const lifeFam = core.getAffixFamilyByIdV41('v41_aff_core_max_life');
  const fResFam = core.getAffixFamilyByIdV41('v41_aff_core_res_fire');
  return {
    itemUid: 'itm_v46_m06_w11_armor',
    baseId: base.baseId,
    tier: base.tier,
    itemLevel: 82,
    rarity: 'magic',
    catalogRefId: null,
    setId: null,
    setPieceId: null,
    activeRunewordId: null,
    runewordReqLevel: null,
    runewordPayload: null,
    maxInitialFp: 20,
    remainingFp: 20,
    corrupted: false,
    corruptionPayload: null,
    isNaturalT0: false,
    naturalT0AffixId: null,
    sockets: [],
    maxSockets: base.maxSockets,
    affixes: [
      { affixId: lifeFam.affixId, scope: lifeFam.scope, tier: 2, reqLevel: 40, payload: lifeFam.buildPayload(60) },
      { affixId: fResFam.affixId, scope: fResFam.scope, tier: 2, reqLevel: 40, payload: fResFam.buildPayload(28) },
    ],
    locked: true,
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 35,
    dropSalvageDust: 3,
  };
}

function verifyWaypointThreatWarnings(mod) {
  const { CoreSim, WpCtrl } = mod;
  const wpAndy = CoreSim.getWaypointByIdV42('wp_a1_andariel');
  const wpDiablo = CoreSim.getWaypointByIdV42('wp_a4_diablo');
  assert.ok(wpAndy && wpDiablo);

  const normProj = CoreSim.evaluateWaypointThreatWarningV46(wpAndy, 'normal', 0);
  assert.equal(normProj.stackedDotsActive, false);
  assert.equal(normProj.highRiskAffixWarnings.length, 0);
  assert.ok(normProj.dominantDotKinds.includes('poison'), 'Andariel zone must flag poison DoT');

  const hellProj = CoreSim.evaluateWaypointThreatWarningV46(wpDiablo, 'hell', 2);
  assert.equal(hellProj.stackedDotsActive, true);
  assert.ok(hellProj.dominantDotKinds.includes('burn'));
  const affIds = hellProj.highRiskAffixWarnings.map((a) => a.affixId);
  for (const id of ['fire_enchanted', 'lightning_enchanted', 'cold_enchanted', 'teleportation', 'conviction_aura']) {
    assert.ok(affIds.includes(id), `Expected Hell waypoint threat projection to include ${id}`);
  }

  const sl = CoreSim.ChronicleRuntime.getActiveSlot();
  const panelHtml = WpCtrl.renderWaypointDirectPanelHtmlV42({
    sl, difficulty: 'hell', tormentTier: 2, heroLevel: 85, tzUnlocked: true, activeTerrorAct: 4,
    discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(panelHtml.includes('data-v46-wp-threat='), 'Waypoint cards must render V4.6 threat badge container');
  assert.ok(panelHtml.includes('data-v46-wp-detail-threat='), 'Waypoint detail view must render V4.6 threat row');
  const feWarn = hellProj.highRiskAffixWarnings.find((a) => a.affixId === 'fire_enchanted');
  assert.equal(feWarn?.delayFrames, 25, 'Kernel projection must retain exact 25-frame molten ember delay');
  assert.ok(panelHtml.includes('1秒熔火余烬') && panelHtml.includes('延迟 1 秒（25 帧）引爆熔火余烬'), 'Hell waypoint panel must surface 1s player-readable molten ember warning');
}

function verifyHudStackedDotsAnd25fCanvasRing(mod, doc) {
  const { CoreSim, StageMod, V46Ui } = mod;
  const tickNow = 200;
  CoreSim.Game.combat.tick = tickNow;
  CoreSim.Game.combat.enemyStatusV42 = Object.freeze({
    frame: tickNow,
    stackedModeV46: true,
    curses: { amplify: 0, decrepify: 0, lower_resist: 100, blood_mana: 0 },
    dots: {},
    arcaneWardTicks: 0,
    wardCooldownTicks: 0,
    electricThornsIcdByEnemyId: {},
    dotStacksV46: [
      { kind: 'poison', sourceEnemyId: 'e1', sourceName: '冥河毒蛛', attackerLevel: 80, mountSeq: 1, rawTickDamage: 90, remainingFrames: 100, nextTickInFrames: 15 },
      { kind: 'poison', sourceEnemyId: 'e2', sourceName: '安达利尔侍从', attackerLevel: 80, mountSeq: 2, rawTickDamage: 85, remainingFrames: 95, nextTickInFrames: 15 },
      { kind: 'poison', sourceEnemyId: 'e3', sourceName: '疫病行者', attackerLevel: 80, mountSeq: 3, rawTickDamage: 80, remainingFrames: 80, nextTickInFrames: 15 },
      { kind: 'bleed', sourceEnemyId: 'e4', sourceName: '血誓狂斧', attackerLevel: 80, mountSeq: 4, rawTickDamage: 110, remainingFrames: 75, nextTickInFrames: 10 },
      { kind: 'bleed', sourceEnemyId: 'e5', sourceName: '裂骨处刑者', attackerLevel: 80, mountSeq: 5, rawTickDamage: 95, remainingFrames: 70, nextTickInFrames: 10 },
      { kind: 'burn', sourceEnemyId: 'e6', sourceName: '熔火魔君', attackerLevel: 80, mountSeq: 6, rawTickDamage: 105, remainingFrames: 60, nextTickInFrames: 20 },
      { kind: 'frostbite', sourceEnemyId: 'e7', sourceName: '凛冬魂使', attackerLevel: 80, mountSeq: 7, rawTickDamage: 70, remainingFrames: 50, nextTickInFrames: 20 },
    ],
    pendingDeathEventsV46: [
      {
        eventSeq: 1, kind: 'fire_enchanted_burst', sourceEnemyId: 'e_fe', sourceName: '灰烬领主',
        attackerLevel: 82, atkDmg: 260, dueFrame: tickNow + 25, affixIds: ['fire_enchanted'],
      },
    ],
  });

  V46Ui.syncBattleThreatHudStripDomV46();
  const hudEl = doc.getElementById('v46BattleThreatHudStrip');
  assert.ok(hudEl && !hudEl.classList.contains('hidden'), 'HUD threat strip must become visible');
  const html = hudEl.innerHTML;
  assert.ok(html.includes('data-v46-hud-dot="poison" data-v46-dot-stacks="3"'), 'Poison ×3 badge missing');
  assert.ok(html.includes('data-v46-hud-dot="bleed" data-v46-dot-stacks="2"'), 'Bleed ×2 badge missing');
  assert.ok(html.includes('data-v46-hud-dot="burn" data-v46-dot-stacks="1"'), 'Burn ×1 badge missing');
  assert.ok(html.includes('data-v46-hud-dot="frostbite" data-v46-dot-stacks="1"'), 'Frostbite ×1 badge missing');
  assert.ok(html.includes('data-v46-hud-curse="lower_resist"'), 'Active curse badge missing');
  assert.ok(html.includes('data-v46-hud-ember="fire_enchanted_burst" data-v46-ember-frames="25"'), '25F molten ember HUD pill missing');

  const arcCalls = [];
  const recCtx = {
    strokeStyle: '', fillStyle: '', lineWidth: 1,
    save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
    arc(x, y, r, s, e) { arcCalls.push({ x, y, r, s, e }); },
  };
  const snapStart = StageMod.drawMoltenEmberWarningRingsV46(recCtx, 800, 320, 'hd2d_diorama');
  assert.equal(snapStart.drawnCount, 1);
  assert.equal(snapStart.minRemainingFrames, 25);
  assert.equal(snapStart.progress01, 0);
  assert.equal(arcCalls.length, 3, 'Expected outer circle + inner fill + countdown arc');

  CoreSim.Game.combat.tick = tickNow + 15;
  const snapMid = StageMod.drawMoltenEmberWarningRingsV46(recCtx, 800, 320, 'fc_8bit');
  assert.equal(snapMid.drawnCount, 1);
  assert.equal(snapMid.minRemainingFrames, 10);
  assert.equal(snapMid.progress01, 0.6);

  CoreSim.Game.combat.tick = tickNow + 25;
  const snapDone = StageMod.drawMoltenEmberWarningRingsV46(recCtx, 800, 320, 'hd2d_diorama');
  assert.equal(snapDone.drawnCount, 0);
  CoreSim.Game.combat.enemyStatusV42 = CoreSim.createEnemyStatusRuntimeStateV42(0);
  V46Ui.syncBattleThreatHudStripDomV46();
  assert.equal(hudEl.classList.contains('hidden'), true, 'HUD threat strip must hide when clear');
}

async function verifyDefeatPostMortemDotShareAndJumpToW11(mod, doc) {
  const { CoreSim } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const v41 = globalThis.PerpetualDuskV41.session;
  await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
  const sl = cr.getActiveSlot();
  const d1 = sl.dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);

  CoreSim.clearAllDefeatPostMortemsForTestV44();
  const f0 = 300;
  CoreSim.Game.combat.tick = f0 + 20;
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: f0, element: 'phys', mitigatedDamage: 200,
    sourceName: '深渊重锤手', damageSourceKind: 'direct',
  });
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: f0 + 10, element: 'poison', mitigatedDamage: 350,
    sourceName: '冥河毒母·持续异常', damageSourceKind: 'dot', dotKind: 'poison',
  });
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: f0 + 15, element: 'phys', mitigatedDamage: 150,
    sourceName: '裂骨处刑者·持续异常', damageSourceKind: 'dot', dotKind: 'bleed',
  });
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: f0 + 20, element: 'fire', mitigatedDamage: 100,
    sourceName: '灰烬领主·熔火余烬爆炸', affixIds: ['fire_enchanted'], damageSourceKind: 'death_burst',
  });

  cr.settleDefeat('冥河毒母·持续异常');
  const rep = CoreSim.getLastDefeatPostMortemHostV44(cr);
  assert.ok(rep, 'Expected defeat post-mortem report');
  assert.equal(rep.totalWindowDamage, 800);
  assert.equal(rep.dotDiagnosticsV46.dotWindowDamage, 500);
  assert.equal(rep.dotDiagnosticsV46.dotSharePct, 62.5);
  assert.equal(rep.dotDiagnosticsV46.deathBurstDamage, 100);
  assert.equal(rep.dotDiagnosticsV46.deathBurstSharePct, 12.5);
  assert.equal(rep.dotDiagnosticsV46.dominantDotKind, 'poison');
  assert.equal(rep.dotDiagnosticsV46.recommendW11DefenseForge, true);

  const card = doc.getElementById('v44NormalDefeatLoopCard');
  assert.ok(card, 'Normal defeat loop card must render');
  const dotEl = card.querySelector('[data-v46-defeat-dot-summary]');
  assert.equal(dotEl?.getAttribute('data-v46-dot-share'), '62.5', `Defeat card must display 62.5% DoT share, html=${card.innerHTML}`);
  assert.ok(card.innerHTML.includes('持续异常致死占比 62.5%'), 'Defeat card must render gap diagnosis headline');
  assert.ok(card.innerHTML.includes('亡语余烬/新星 12.5%'), 'Defeat card must render 25F burst share chip');

  const w11JumpBtn = doc.querySelector('[data-v44-defeat-act="goto_altar_w11_def"]');
  assert.ok(w11JumpBtn, 'Expected 1-click jump button to Altar W11 Defense Pool');
  await w11JumpBtn.click();
  assert.equal(CoreSim.Game.activeTab, 'workshop');
  assert.equal(CoreSim.Game.workshopTab, 'fp');
  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W11_DEFENSE');
}

async function verifyAltarW11DualPoolUiAndLockSafeCommit(mod, doc) {
  const { CoreSim, WsCtrl, InvCtrl } = mod;
  const v41 = globalThis.PerpetualDuskV41.session;
  await v41.commitIntent({
    kind: 'settle_wave_loot_v41',
    expectedRev: v41.getSession().rev,
    claimId: v41.getSession().claimWatermark + 1,
    areaLevel: 82,
    goldGain: 6000,
    dustGain: 600,
    shardGain: 30,
    rollEquipmentDrop: false,
  });
  v41.getSession().wallet.miasmaEssence = 4;
  v41.getSession().wallet.stygianSigil = 2;
  const magicArmor = mkMagicBodyArmorForW11(CoreSim);
  v41.getSession().inventory.push(magicArmor);

  // Open inventory currencies subtab to verify miasmaEssence & stygianSigil display
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'materials' });
  const curSubBtn = doc.querySelector('[data-mat-subtab="currencies"]');
  assert.ok(curSubBtn, 'Expected [data-mat-subtab="currencies"] button');
  await curSubBtn.click();
  const curBox = doc.getElementById('invCurrenciesDetailBox');
  assert.equal(curBox?.querySelector('[data-v41-cur-val="miasmaEssence"]')?.textContent, '4', 'Inventory currency box must display miasmaEssence=4');
  assert.equal(curBox?.querySelector('[data-v41-cur-val="stygianSigil"]')?.textContent, '2', 'Inventory currency box must display stygianSigil=2');
  assert.ok((curBox?.textContent ?? '').includes('99 种三阶灰白底材'), 'Inventory blacksmith copy must reflect 99 bases');

  // Switch to Altar W11 Defense Pool on the locked 2-affix magic armor
  CoreSim.Game.activeTab = 'workshop';
  CoreSim.Game.workshopTab = 'fp';
  globalThis.PerpetualDuskV41.focusedWorkshopItemUid = magicArmor.itemUid;
  const craftSel = doc.getElementById('selV41WsCraftId');
  craftSel.value = 'W11_DEFENSE';
  WsCtrl.renderV41MainWorkshopBench(v41);

  const walletBadgeTxt = doc.getElementById('v41WsWalletQuickBadge')?.textContent ?? '';
  assert.ok(walletBadgeTxt.includes('渊瘴凝粹 4') && walletBadgeTxt.includes('冥河咒印 2'), `Wallet badge missing V4.6 materials: ${walletBadgeTxt}`);

  const subBench = doc.getElementById('v41WsDynamicSubBench');
  assert.equal(subBench?.querySelector('[data-v46-w11-workbench]')?.getAttribute('data-v46-w11-workbench'), 'defense', 'W11 defense workbench must render');
  assert.ok(subBench?.querySelector('[data-v46-w11-tier="T3"]') && (subBench?.textContent ?? '').includes('55.00%'), 'W11 T3 55% tier pill must render');
  assert.ok(subBench?.querySelector('[data-v46-w11-magic-promote="1"]'), 'Magic 3rd-affix -> Rare promotion badge must render');
  assert.ok(subBench?.querySelector('[data-v46-w11-lock-allowed="1"]'), 'Locked item allowed badge must render');

  const commitBtn = doc.getElementById('btnV41WsCommitCraft');
  assert.equal(commitBtn.disabled, false, 'W11 commit button must be enabled on locked uncorrupted item');
  assert.ok(commitBtn.getAttribute('data-preview-token')?.startsWith('W11:'), 'W11 previewToken must be bound');

  await commitBtn.click();
  const afterDef = v41.getSession().inventory.find((x) => x.itemUid === magicArmor.itemUid);
  assert.ok(afterDef);
  assert.equal(afterDef.locked, true, 'Item lock must remain intact after W11 forge');
  assert.equal(afterDef.rarity, 'rare', `Magic item with 3rd affix forged via W11 must promote to rare; banner=${doc.getElementById('v41WsCommitResultBanner')?.textContent}; affLen=${afterDef.affixes.length}; selAff=${doc.getElementById('selV41WsAffixOrGemParam')?.value}`);
  assert.equal(afterDef.affixes.length, 3);
  assert.ok([3, 4, 5].includes(afterDef.affixes[2].tier), 'W11 rolled tier must be in T3..T5');
  assert.equal(afterDef.remainingFp, 10);
  assert.equal(v41.getSession().wallet.miasmaEssence, 2);

  const resBanner = doc.getElementById('v41WsCommitResultBanner');
  assert.ok(resBanner?.querySelector('[data-v46-w11-result="1"]'), `Expected W11 result banner, got: ${resBanner?.textContent}`);
  assert.ok((resBanner?.textContent ?? '').includes('蓝装满 3 词已晋升亮金'), 'Result banner must announce magic -> rare promotion');

  // Switch to W11 Mastery Pool via sub-mode button and commit 4th affix
  const masBtn = doc.querySelector('[data-ws-submode="W11_MASTERY"]');
  assert.ok(masBtn, 'Expected W11_MASTERY sub-mode toggle');
  await masBtn.click();
  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W11_MASTERY');
  assert.equal(doc.getElementById('v41WsDynamicSubBench')?.querySelector('[data-v46-w11-workbench]')?.getAttribute('data-v46-w11-workbench'), 'mastery');

  await doc.getElementById('btnV41WsCommitCraft').click();
  const afterMas = v41.getSession().inventory.find((x) => x.itemUid === magicArmor.itemUid);
  assert.equal(afterMas.affixes.length, 4);
  assert.equal(afterMas.remainingFp, 0);
  assert.equal(v41.getSession().wallet.stygianSigil, 1);
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true, 'Full 4-affix item must disable W11 commit');
}

function verifyGrailAndCodex21Masteries187Catalog(mod, doc) {
  const { CoreSim, CodexCtrl, GrailCtrl, PlayerCat } = mod;
  const v41 = globalThis.PerpetualDuskV41.session;

  // 1. V41SanctuaryPanels dropdown options
  const secOptsTxt = doc.getElementById('selV41CodexSection')?.textContent ?? '';
  for (const token of ['(103件)', '(21套 / 63件)', '(21件)', '(42条)', '(99种)', '(109族)', '(21颗)', '(28种)']) {
    assert.ok(secOptsTxt.includes(token), `Codex section selector missing count ${token}`);
  }
  const masSel = doc.getElementById('selV41CodexMastery');
  assert.ok((masSel?.textContent ?? '').includes('21 流派'));
  const masOptVals = new Set((masSel?.options ?? []).map((o) => o.value));
  for (const mId of ['2C', '5C', '6C']) {
    assert.ok(masOptVals.has(mId), `Codex mastery selector missing ${mId}`);
  }

  // 2. Exact catalog & cross-host runeword queries
  assert.equal(PlayerCat.playerCatalog({ section: 'unique' }).length, 103);
  assert.equal(PlayerCat.playerCatalog({ section: 'set' }).length, 63);
  assert.equal(PlayerCat.playerCatalog({ section: 'monster_infrequent' }).length, 21);
  assert.equal(PlayerCat.playerCatalog({ section: 'runeword' }).length, 42);
  assert.equal(PlayerCat.playerCatalog({ section: 'base' }).length, 99);
  assert.equal(PlayerCat.playerCatalog({ section: 'affix' }).length, 109);
  assert.equal(PlayerCat.playerCatalog({ section: 'facet' }).length, 21);
  assert.equal(PlayerCat.playerCatalog({ section: 'relic' }).length, 28);

  const rwCaster = PlayerCat.playerCatalog({ section: 'runeword', actionBaseKind: 'S' });
  const rwWeapon = PlayerCat.playerCatalog({ section: 'runeword', actionBaseKind: 'W' });
  assert.ok(rwCaster.some((r) => r.entryId === 'v46_rw_plague_ward'), 'Plague Ward must appear under S caster filter');
  assert.ok(rwWeapon.some((r) => r.entryId === 'v46_rw_plague_ward'), 'Plague Ward must appear under W weapon filter');

  // 3. Codex chapters: runewords cross-host badge, class_sets 21 sets, masteries/breakpoints 0 raw route codes
  CodexCtrl.renderV41MainCodexChapter('runewords', '');
  const codexBox = doc.getElementById('codexContentContainer');
  assert.ok((codexBox?.textContent ?? '').includes('共 42 道符文之语') && codexBox?.querySelector('[data-v46-codex-rw-cross-host="1"]'));

  CodexCtrl.renderV41MainCodexChapter('mechanics', '');
  const mechHtml = doc.getElementById('codexContentContainer')?.innerHTML ?? '';
  assert.ok(mechHtml.includes('咒印直铸') && mechHtml.includes('辟邪小护符'));

  for (const tab of ['masteries', 'breakpoints']) {
    CodexCtrl.renderV41MainCodexChapter(tab, '');
    const html = doc.getElementById('codexContentContainer')?.innerHTML ?? '';
    assert.equal(/\b[1-8][ABC]\b/.test(html), false, `Codex tab ${tab} leaked raw route code`);
  }
  CodexCtrl.renderV41MainCodexChapter('walkthrough', '厄咒巫仪');
  assert.ok((doc.getElementById('codexContentContainer')?.innerHTML ?? '').includes('厄咒巫仪'));

  // 4. Grail 187 progress summary
  const grailSum = CoreSim.computeGrailProgressSummaryV41(v41.getSession().grail);
  assert.equal(grailSum.totalCatalogCount, 187);
  CoreSim.Game.activeTab = 'grail';
  GrailCtrl.renderV41MainGrailSanctuary(v41);
  const grailBadge = doc.getElementById('grailProgressBadge')?.textContent ?? '';
  assert.ok(grailBadge.includes('/ 187'), `Expected Grail progress badge to show / 187, got: ${grailBadge}`);
  const grailTabsTxt = doc.getElementById('grailCategoryTabs')?.textContent ?? '';
  assert.ok(grailTabsTxt.includes('/103') && grailTabsTxt.includes('(21套)') && grailTabsTxt.includes('/63') && grailTabsTxt.includes('/21'), `Expected Grail category tabs to show 103/63(21套)/21, got: ${grailTabsTxt}`);
}

async function main() {
  const doc = mountMiniDom();
  const { tmpDir, outMjs } = buildM06AppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = 'M06闭环先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    verifyWaypointThreatWarnings(mod);
    verifyHudStackedDotsAnd25fCanvasRing(mod, doc);
    await verifyDefeatPostMortemDotShareAndJumpToW11(mod, doc);
    await verifyAltarW11DualPoolUiAndLockSafeCommit(mod, doc);
    verifyGrailAndCodex21Masteries187Catalog(mod, doc);
    console.log('[V4.6-M06 PASS] Waypoint threat badges, HUD 4-color stacked DoTs + 25F canvas ember ring, Defeat DoT diagnostics, Altar W11 dual-pool UI, and 187-Grail/21-Mastery Codex indexing verified.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
process.exit(0);
