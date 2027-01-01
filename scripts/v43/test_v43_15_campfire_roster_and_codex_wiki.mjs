#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Shard 15 Regression Gate (`v4.3.0.15`)
 * Verifies:
 *  1. Campfire Roster (`先驱名册`) Cross-Reload Unique `slotId` Allocation, Corrupted 7-Hero Duplicate-`slotId`
 *     Save Self-Heal, Strictly Single-Row Preview & Arm-Delete Highlight, Single-Hero Deletion, and Post-Heal Bundle Export.
 *  2. In-Game Codex (`圣典` Wiki) Full Overhaul (`breakpoints` 5 panels, `masteries` 4 pillars + 3 conversion archetypes,
 *     `build_master_guide` 18-mastery header tags, `Lv.40` skill preview cap, 0 `'尚未接入战斗'`, and Global Search).
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function installDomCanvasExtensions() {
  const proto = MiniElement.prototype;
  if (proto._v4315Patched) return;
  proto._v4315Patched = true;
  const grad = { addColorStop() { return this; } };
  proto.getContext = function (kind) {
    if (kind !== '2d') return null;
    if (!this._ctx2d) {
      this._ctx2d = new Proxy(
        {
          canvas: this, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
          measureText: (t) => ({ width: String(t ?? '').length * 7 }),
          createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
          getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
          putImageData() {},
        },
        { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } },
      );
    }
    return this._ctx2d;
  };
  proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 });
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
  proto.click = function () { return this.triggerAsync('click'); };
}

function buildAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v4315-gate-'));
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
      `export * as V41Sanctuary from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41SanctuaryController.ts'))};`,
      `export * as SkillPreview from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/skillPointBreakdownV43.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
      `--alias:dompurify=${path.join(ROOT, 'scripts/v41/mini_dom_purify_stub.mjs')}`,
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
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4315Gate' },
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
  });
  return ctx.document;
}

async function verifyColdReloadUniqueSlotAllocation(mod) {
  const cr = globalThis.ChronicleRuntime;

  await mod.V41Sanctuary.wipeDomainOrAllSavesV41('all');

  // 1) Simulate 4 cold reloads where _slotSeq resets to 0 before each new hero creation
  const specs = [
    ['塔·拉夏门徒', 'horadric_arcanist', 'storm_sorcery', 'A', 33],
    ['弗拉维', 'valkyrie_ranger', 'necrotic_artifice', 'A', 32],
    ['祖尔', 'necrotic_artifice', 'horadric_arcanist', 'A', 1],
    ['祖尔', 'necrotic_artifice', 'horadric_arcanist', 'B', 23],
    ['娜塔亚', 'shadow_assassin', 'storm_sorcery', 'A', 1],
    ['娜塔亚', 'shadow_assassin', 'primal_druid', 'A', 1],
    ['娜塔亚', 'shadow_assassin', 'valkyrie_ranger', 'B', 21],
  ];
  for (const [nm, pri, sec, docCode, lvl] of specs) {
    cr._slotSeq = 0; // Simulate cold page refresh resetting unpersisted _slotSeq
    const created = cr.createNewCharacterSlot(nm, 'softcore', pri, sec, 'pure_zero_legacy_lv1', docCode);
    assert.ok(created, `Failed creating ${nm}`);
    created.level = lvl;
    await mod.V41Sanctuary.syncV41SessionFromHostHero(nm, 'softcore', pri, docCode, created.slotId);
  }
  assert.equal(cr.slots.length, 7);
  assert.equal(new Set(cr.slots.map((s) => s.slotId)).size, 7, 'All 7 heroes across cold _slotSeq resets must get unique slotIds');
  assert.equal(new Set(cr.slots.map((s) => s._v41SlotId)).size, 7, 'All 7 heroes must get unique _v41SlotIds');

}

async function verifyCorrupted7HeroSelfHealAndSingleDelete(doc, mod) {
  const cr = globalThis.ChronicleRuntime;
  const sbc = mod.UiShell.SanctuaryBuildAndCodex;
  const { hasDuplicateHostSlotsV43 } = mod.CoreSim;
  // 2) Inject the exact legacy duplicate-slotId corruption from <= v4.3.0.14 screenshots:
  //    rows [0, 2, 4] collide on slotId_A, rows [3, 5] collide on slotId_B!
  const dupIdA = cr.slots[0].slotId;
  const dupV41A = cr.slots[0]._v41SlotId;
  cr.slots[2].slotId = dupIdA;
  cr.slots[2]._v41SlotId = dupV41A;
  cr.slots[4].slotId = dupIdA;
  cr.slots[4]._v41SlotId = dupV41A;

  const dupIdB = cr.slots[3].slotId;
  const dupV41B = cr.slots[3]._v41SlotId;
  cr.slots[5].slotId = dupIdB;
  cr.slots[5]._v41SlotId = dupV41B;
  assert.equal(hasDuplicateHostSlotsV43(cr.slots), true, 'Corrupted roster must be detected by hasDuplicateHostSlotsV43');

  // Even BEFORE async IDB envelope heal finishes, synchronous roster render must NEVER multi-select or multi-arm!
  sbc.campfireMode = 'roster';
  sbc.campfirePreviewSlotId = dupIdA;
  sbc.campfirePreviewIndex = -1;
  sbc.renderCampfireSelectorUI();
  const countSelectedRows = () =>
    doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-preview-slot]')
      .filter((btn) => String(btn.textContent || '').includes('当前选中预览')).length;
  const countArmedRows = () =>
    doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-delete-slot]')
      .filter((btn) => String(btn.textContent || '').includes('确认删除')).length;

  assert.equal(countSelectedRows(), 1, 'Roster UI must highlight strictly 1 previewed hero even on legacy duplicate slotIds');

  // Wait for self-heal to complete and verify all 7 heroes are split into unique IDs + persisted V41 envelopes
  await mod.V41Sanctuary.healDuplicateRosterAndEnvelopesV43();
  assert.equal(hasDuplicateHostSlotsV43(cr.slots), false, 'Self-heal must eliminate all duplicate slotIds and _v41SlotIds');
  assert.equal(cr.slots.length, 7);
  assert.equal(new Set(cr.slots.map((s) => s.slotId)).size, 7);
  assert.equal(new Set(cr.slots.map((s) => s._v41SlotId)).size, 7);

  // 3) Click preview on row 3 (祖尔 Lv.23) -> strictly 1 row selected
  sbc.renderCampfireSelectorUI();
  const previewBtns = doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-preview-slot]');
  assert.equal(previewBtns.length, 7);
  await previewBtns[3].click();
  assert.equal(countSelectedRows(), 1);
  assert.ok(
    doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-preview-slot]')[3].textContent.includes('当前选中预览'),
    'Row 3 (祖尔 Lv.23) must be the sole previewed row',
  );

  // 4) Click delete once on row 5 (娜塔亚 Lv.1, 荒野诡师) -> strictly 1 row armed; second click deletes ONLY row 5 (7 -> 6)!
  let delBtns = doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-delete-slot]');
  await delBtns[5].click();
  assert.equal(countArmedRows(), 1, 'Arming delete on row 5 must arm strictly 1 row');
  assert.equal(countSelectedRows(), 1, 'Arming delete on row 5 must select strictly 1 row');
  delBtns = doc.getElementById('campfireRosterCards').querySelectorAll('[data-camp-delete-slot]');
  assert.ok(delBtns[5].textContent.includes('确认删除'));

  await delBtns[5].click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cr.slots.length, 6, 'Confirming delete must remove strictly 1 hero (7 -> 6)');
  const remainingSummary = cr.slots.map((s) => `${s.heroName}:${s.level}:${s.secondaryMastery}`);
  assert.deepEqual(remainingSummary, [
    '塔·拉夏门徒:33:storm_sorcery',
    '弗拉维:32:necrotic_artifice',
    '祖尔:1:horadric_arcanist',
    '祖尔:23:horadric_arcanist',
    '娜塔亚:1:storm_sorcery',
    '娜塔亚:21:valkyrie_ranger',
  ]);

  // 5) Whole-bundle archive export (`PD-CHRONICLE-V41-BUNDLE-`) must validate 100% cleanly after self-heal + single delete!
  const bundleCode = await globalThis.PerpetualDuskV41.exportBundleArchive();
  assert.ok(typeof bundleCode === 'string' && bundleCode.startsWith('PD-CHRONICLE-V41-BUNDLE-'), 'Bundle export must succeed post-heal');
}

function verifyCodexWikiOverhaulAndSearch(doc, mod) {
  mod.CoreSim.Game.activeTab = 'codex';
  const sbc = mod.UiShell.SanctuaryBuildAndCodex;
  const box = doc.getElementById('codexContentContainer');

  // 1) Breakpoints (`战斗属性`) 5-panel overhaul
  sbc.codexQuery = '';
  sbc.codexTab = 'breakpoints';
  sbc.renderCodexView(true);
  const bpTxt = box.textContent || '';
  assert.doesNotMatch(bpTxt, /undefined|NaN/);
  for (const token of [
    '人物四维属性如何影响伤害与生存',
    '五种攻击方式的伤害来源',
    '哪些攻击可以偷取生命？',
    '25 帧动作时间轴',
    '机关部署速度',
    '第0档:0%（省0帧） → 第1档:15%（省1帧）',
    '熊德护甲 vs 骑士护甲',
    '934 护甲吃满',
    '819 护甲吃满',
    '938 护甲吃满',
    '858 护甲吃满',
    '1/5 穿透规则',
    '弓箭游侠应主加「敏捷」',
  ]) {
    assert.ok(bpTxt.includes(token), `Missing expected Combat Attributes Wiki content: ${token}`);
  }

  // 2) Masteries (`副专精与职业搭配`) 4-pillar + 3 conversion archetypes + 0 stale '尚未接入战斗' + 0 raw 1A..8C
  sbc.codexTab = 'masteries';
  sbc.renderCodexView(true);
  const masTxt = box.textContent || '';
  assert.doesNotMatch(masTxt, /undefined|NaN/);
  assert.equal(masTxt.includes('尚未接入战斗'), false, 'Masteries Wiki must have 0 stale 尚未接入战斗 placeholders');
  assert.equal(/\b[1-8][ABC]\b/.test(masTxt), false, 'Masteries Wiki must have 0 raw 1A..8C route codes');
  for (const token of [
    '副专精四大核心支柱',
    '路线 A · 物理 → 元素',
    '路线 B · 法系跨元素互转',
    '路线 C · 法系 → 物理',
    '法系→物理转伤',
    '可替换战术键',
    '借用第二资源',
  ]) {
    assert.ok(masTxt.includes(token), `Missing expected Dual-Mastery Wiki content: ${token}`);
  }

  // 3) Build Master Guide (`职业与流派`) 21 cards with header tags & calibrated 5A/6A/8A/8B/Lv.40 preview
  sbc.codexTab = 'build_master_guide';
  sbc.renderCodexView(true);
  const guideTxt = box.textContent || '';
  assert.doesNotMatch(guideTxt, /undefined|NaN/);
  assert.equal(guideTxt.split('主属性：').length - 1, 21, 'All 21 primary mastery cards must render 主属性 badge');
  assert.equal(guideTxt.split('攻击方式：').length - 1, 21, 'All 21 primary mastery cards must render 攻击方式 badge');
  assert.equal(guideTxt.split('速度：').length - 1, 21, 'All 21 primary mastery cards must render 速度 badge');
  for (const token of ['每0.48秒造成一次秘法伤害', '左哨卫12帧/次', '右地雷第8帧首次触发，之后每13帧一次', '凝神持续 3 秒', '物理风伤', '火焰火山伤', '1.58+min(150,护甲×0.16)÷180']) {
    assert.ok(guideTxt.includes(token), `Missing calibrated formula in Build Master Guide: ${token}`);
  }

  const ctx5A = mod.SkillPreview.createWikiBaselineContextV43('5A');
  const prev38 = mod.SkillPreview.buildSlotPointPreviewV43(ctx5A, 'P', 38, 2);
  assert.notEqual(prev38.atPlus1, '已达等级/投入上限', 'Lv.38 -> Lv.39 preview must remain active under V4.3 Lv.40 cap');
  assert.notEqual(prev38.atPlus2, '已达等级/投入上限', 'Lv.38 -> Lv.40 preview must remain active under V4.3 Lv.40 cap');

  // 4) Global Search (`codexQuery`) across all new player questions
  const searchChecks = [
    ['弓箭', '敏捷'],
    ['机关部署', '第3速度域'],
    ['熊德', '938'],
    ['法系转物理', '碎甲'],
    ['共鸣', '传承'],
  ];
  for (const [kw, expectHit] of searchChecks) {
    sbc.codexQuery = kw;
    sbc.renderCodexView(true);
    const resTxt = box.textContent || '';
    assert.ok(!resTxt.includes('未找到') && resTxt.includes(expectHit), `Codex search "${kw}" must hit "${expectHit}"`);
  }
  sbc.codexQuery = '';
}

function verifyNoHeroCampfireCodexFallback(doc, mod) {
  mod.CoreSim.Game.activeTab = 'codex';
  const sbc = mod.UiShell.SanctuaryBuildAndCodex;
  const box = doc.getElementById('codexContentContainer');
  const savedSession = globalThis.PerpetualDuskV41?.session;
  try {
    if (globalThis.PerpetualDuskV41) globalThis.PerpetualDuskV41.session = null;
    sbc.codexTab = 'proprietary_systems';
    sbc.renderCodexView(true);
    assert.ok((box.textContent || '').includes('没有额外阈值奖励'), 'Campfire no-hero codex must render V4.1 FAQ');
    sbc.codexTab = 'catalog_search';
    sbc.renderCodexView(true);
    assert.equal(doc.getElementById('codexCatalogSearchPane')?.classList.contains('hidden'), false);
    assert.ok((doc.getElementById('v41CodexResultCount')?.textContent || '').includes('共匹配'));
  } finally {
    if (globalThis.PerpetualDuskV41) globalThis.PerpetualDuskV41.session = savedSession;
  }
}

const { tmpDir, outMjs } = buildAppBundle();
try {
  const doc = mountGlobals();
  const mod = await import(pathToFileURL(outMjs).href);
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  await verifyColdReloadUniqueSlotAllocation(mod);
  await verifyCorrupted7HeroSelfHealAndSingleDelete(doc, mod);
  verifyCodexWikiOverhaulAndSearch(doc, mod);
  verifyNoHeroCampfireCodexFallback(doc, mod);
  console.log('[V4.3.0.15 Gate GREEN] Campfire Roster Unique slotId + 7-Hero Duplicate Self-Heal + Single-Row Preview/Delete + Codex Wiki Full Overhaul ALL PASSED.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
process.exit(0);
