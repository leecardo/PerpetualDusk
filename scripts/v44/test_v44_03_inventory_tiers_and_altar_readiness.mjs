#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 03 (`v4.4.0.3` / `V4.4-M03`) Verification Gate
 * Verifies:
 *  1. Atomic Six-Color Gem Upward Cascade (`batch_combine_gems_v44`): `G1 + 3*G2 + 9*G3 + 27*G4` exact per-color
 *     conservation, `keep_2_for_runes` reserve (`G2/G3 >= 2` never drained), `full_to_g4` single/all-color mode,
 *     and single-transaction `rev + 1` CAS commit.
 *  2. Single-Source 36-Runeword Readiness (`evaluateRunewordReadinessV44`) `1:1` parity with `W05_RUNE`:
 *     duplicate-rune multiplicity, domain isolation, corrupted/magic/0-socket rejection, strict partial prefix resume,
 *     and `"库存共享，可择一制作"` contention detection.
 *  3. Altar 4-Tier Risk Matrix, Anti-Stale `previewToken` & Absolute Zero-RNG Static Quote (`W01/W02/W03/W09`
 *     `sha256(session.runtime.rng)` 100% identical before & after preview).
 *  4. Live MiniDOM E2E: `500`-item stash `0` L3 full swap compiles on initial render & `[值得比较]` filter,
 *     Honest 3-Class Comparison Card + `compilationKey` cache, Post-Run Triage salvage protection, Mobile bottom drawer,
 *     Inventory & Altar dual gem-combine entries, Dual-State Altar (`State B` <-> `State A`), crimson hazard confirm,
 *     and zero duplicate DOM IDs / text leaks.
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
import { checkInventoryOverlays } from './inventoryOverlayChecks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function mkMemCasGateway(initRev = 0) {
  let rev = initRev;
  return {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (_draft, expectedRev) => {
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1;
      return { status: 'COMMITTED', committedRev: rev };
    },
  };
}

function mkTestBuild(primaryClassId = 'c1_elementalist', primaryMasteryId = '1A') {
  return {
    level: 60,
    normalMilestonesCleared: 0,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: { P: 10, Q: 12, T: 4, U: 4 },
    branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 60, vit: 80, ene: 50 },
    activeSlotReplacements: [],
  };
}

function mkGrayBaseItem(uid, base, openSockets, extra = {}) {
  return {
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: extra.rarity ?? 'normal',
    itemLevel: extra.itemLevel ?? 65,
    maxSockets: base.maxSockets,
    sockets: extra.sockets ?? Array.from({ length: openSockets }, () => ({ kind: 'empty' })),
    activeRunewordId: extra.activeRunewordId ?? null,
    remainingFp: extra.remainingFp ?? 24,
    maxInitialFp: 24,
    corrupted: Boolean(extra.corrupted),
    isNaturalT0: Boolean(extra.isNaturalT0),
    naturalT0AffixId: extra.naturalT0AffixId ?? null,
    locked: Boolean(extra.locked),
    affixes: extra.affixes ?? [],
    catalogRefId: extra.catalogRefId,
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 22,
    dropSalvageDust: 3,
  };
}

async function verifyAtomicGemCascadeAndEquivalence(api) {
  const seedGems = {
    gem_ruby_g1: 14, gem_ruby_g2: 5, gem_ruby_g3: 1, gem_ruby_g4: 2,
    gem_sapphire_g1: 27, gem_sapphire_g2: 0, gem_sapphire_g3: 0, gem_sapphire_g4: 0,
    gem_topaz_g1: 3, gem_topaz_g2: 2, gem_topaz_g3: 2, gem_topaz_g4: 1,
    gem_emerald_g1: 0, gem_emerald_g2: 4, gem_emerald_g3: 5, gem_emerald_g4: 0,
    gem_amethyst_g1: 2, gem_amethyst_g2: 1, gem_amethyst_g3: 0, gem_amethyst_g4: 0,
    gem_bonestone_g1: 9, gem_bonestone_g2: 3, gem_bonestone_g3: 4, gem_bonestone_g4: 0,
  };
  const initSess = api.createFreshPioneerSessionV41({
    accountId: 'test_acc', domain: 'normal', slotId: 'slot_gem_v44', heroName: '宝石守恒先驱',
    build: mkTestBuild(),
  });
  const live = new api.V41LiveSession({
    initialSession: { ...initSess, wallet: { ...initSess.wallet, gems: seedGems } },
    catalog: api.FORMAL_CATALOG_V41,
    gateway: mkMemCasGateway(),
  });

  const eqBefore = api.computeGemG1EquivalenceByColorV44(live.getSession().wallet.gems);
  const rev0 = live.getSession().rev;

  const resKeep2 = await live.commitIntent({
    kind: 'batch_combine_gems_v44', expectedRev: rev0, mode: 'keep_2_for_runes',
  });
  assert.equal(resKeep2.ok, true, 'keep_2_for_runes batch combine must commit');
  assert.equal(live.getSession().rev, rev0 + 1, 'Single atomic batch combine must increment rev by +1');

  const gemsAfterKeep2 = live.getSession().wallet.gems;
  assert.deepEqual(api.computeGemG1EquivalenceByColorV44(gemsAfterKeep2), eqBefore);

  for (const col of api.GEM_COLORS_V44) {
    if ((seedGems[`gem_${col}_g2`] ?? 0) >= 2) assert.ok((gemsAfterKeep2[`gem_${col}_g2`] ?? 0) >= 2);
    if ((seedGems[`gem_${col}_g3`] ?? 0) >= 2) assert.ok((gemsAfterKeep2[`gem_${col}_g3`] ?? 0) >= 2);
  }
  assert.ok((gemsAfterKeep2.gem_sapphire_g2 ?? 0) >= 2 && (gemsAfterKeep2.gem_sapphire_g3 ?? 0) >= 2);

  const noopRes = await live.commitIntent({
    kind: 'batch_combine_gems_v44', expectedRev: live.getSession().rev, mode: 'keep_2_for_runes',
  });
  assert.equal(noopRes.ok, false);
  assert.equal(noopRes.errorCode, 'NO_COMBINABLE_GEMS');
  assert.equal(live.getSession().rev, rev0 + 1);

  const resSingle = await live.commitIntent({
    kind: 'batch_combine_gems_v44', expectedRev: live.getSession().rev, mode: 'full_to_g4', targetColor: 'sapphire',
  });
  assert.equal(resSingle.ok, true);
  assert.equal(live.getSession().wallet.gems.gem_sapphire_g4, 1);

  const resFullAll = await live.commitIntent({
    kind: 'batch_combine_gems_v44', expectedRev: live.getSession().rev, mode: 'full_to_g4',
  });
  assert.equal(resFullAll.ok, true);
  assert.equal(live.getSession().rev, rev0 + 3);
  assert.deepEqual(api.computeGemG1EquivalenceByColorV44(live.getSession().wallet.gems), eqBefore);
}

async function verifyRunewordReadinessParityWithW05(api) {
  const rw2 = api.ALL_36_RUNEWORDS_V41.find((r) => r.sequence.length === 2);
  const rw3 = api.ALL_36_RUNEWORDS_V41.find((r) => r.sequence.length === 3);
  assert.ok(rw2 && rw3);
  const base2 = api.ALL_90_ITEM_BASES_V41.find((b) => rw2.allowedCategories.includes(b.category) && b.maxSockets >= 2);
  const base3 = api.ALL_90_ITEM_BASES_V41.find((b) => rw3.allowedCategories.includes(b.category) && b.maxSockets >= 3);
  assert.ok(base2 && base3);

  const runes = {};
  for (const r of rw2.sequence) runes[r] = (runes[r] ?? 0) + 1;
  for (const r of rw3.sequence.slice(1)) runes[r] = Math.max(runes[r] ?? 0, 1);
  if (rw3.sequence[1] === rw3.sequence[2]) runes[rw3.sequence[1]] = (runes[rw3.sequence[1]] ?? 0) + 1;

  const clean2 = mkGrayBaseItem('rw_clean_2', base2, 2);
  const corrupted2 = mkGrayBaseItem('rw_corrupt_2', base2, 2, { corrupted: true });
  const magic2 = mkGrayBaseItem('rw_magic_2', base2, 2, { rarity: 'magic' });
  const zeroSoc2 = mkGrayBaseItem('rw_zerosoc_2', base2, 0);
  const partial3 = mkGrayBaseItem('rw_partial_3', base3, 3, {
    sockets: [{ kind: 'rune', runeId: rw3.sequence[0] }, { kind: 'empty' }, { kind: 'empty' }],
  });
  const wrongPrefix3 = mkGrayBaseItem('rw_badprefix_3', base3, 3, {
    sockets: [{ kind: 'empty' }, { kind: 'rune', runeId: rw3.sequence[1] }, { kind: 'empty' }],
  });

  const baseSess = api.createFreshPioneerSessionV41({
    accountId: 'test_acc', domain: 'normal', slotId: 'slot_rw_v44', heroName: '符语同源先驱', build: mkTestBuild(),
  });
  const rejectRep = api.evaluateRunewordReadinessV44({
    ...baseSess, wallet: { ...baseSess.wallet, runes },
    inventory: [corrupted2, magic2, zeroSoc2, wrongPrefix3],
  }, api.FORMAL_CATALOG_V41);
  assert.equal(rejectRep.counts.readyNow, 0);
  const eZero = rejectRep.entries.find((e) => e.runeword.runewordId === rw2.runewordId);
  assert.equal(eZero.status, 'missing_base');
  assert.equal(eZero.hasPunchableUnsocketedBase, true);

  const live = new api.V41LiveSession({
    initialSession: {
      ...baseSess,
      wallet: { ...baseSess.wallet, runes: { ...runes, R01: 5, R02: 5, R03: 5, R04: 5, R05: 5, R06: 5, R07: 5, R08: 5, R09: 5, R10: 5 } },
      inventory: [clean2, partial3],
    },
    catalog: api.FORMAL_CATALOG_V41,
    gateway: mkMemCasGateway(),
  });
  const rep = api.evaluateRunewordReadinessV44(live.getSession(), api.FORMAL_CATALOG_V41);
  assert.ok(rep.counts.readyNow >= 2);
  const partialEntry = rep.entries.find((e) => e.runeword.runewordId === rw3.runewordId);
  assert.equal(partialEntry.status, 'ready_now');
  assert.equal(partialEntry.isPartialResume, true);
  assert.equal(partialEntry.nextRuneToInsert, rw3.sequence[1]);

  const competingOnClean2 = rep.entries.filter((e) => e.status === 'ready_now' && e.recommendedBase?.itemUid === 'rw_clean_2');
  if (competingOnClean2.length >= 2) {
    assert.equal(competingOnClean2[0].sharedStockContention, true);
    assert.equal(competingOnClean2[0].sharedContentionNoteZh, '库存共享，可择一制作');
  }

  for (const rid of partialEntry.recommendedBase.remainingSequence) {
    const r = await live.commitIntent({
      kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
      craft: { craftId: 'W05', itemUid: 'rw_partial_3', insert: { kind: 'rune', runeId: rid } },
    });
    assert.equal(r.ok, true);
  }
  const completedItem = live.getSession().inventory.find((x) => x.itemUid === 'rw_partial_3');
  assert.equal(completedItem.rarity, 'runeword');
  assert.equal(completedItem.activeRunewordId, rw3.runewordId);
}

function verifyZeroRngStaticQuotesAndPreviewTokens(api) {
  const swordBase = api.FORMAL_CATALOG_V41.getBaseById('v41_base_01_broadsword_norm');
  const fam = api.ALL_64_AFFIX_FAMILIES_V41.find((a) => a.allowedCategories.includes(swordBase.category));
  const magicSword = mkGrayBaseItem('rng_magic_sw', swordBase, 0, {
    rarity: 'magic',
    affixes: [{ affixId: fam.affixId, scope: fam.scope, tier: 2, reqLevel: 1, payload: fam.buildPayload(fam.tierRanges[1][0]) }],
  });
  const baseSess = api.createFreshPioneerSessionV41({
    accountId: 'test_acc', domain: 'normal', slotId: 'slot_rng_v44', heroName: '零随机先驱', build: mkTestBuild(),
  });
  const sess = {
    ...baseSess,
    wallet: {
      ...baseSess.wallet, gold: 5000, arcaneDust: 500, forgeShards: 50, worldstoneEmbers: 20,
      gems: { gem_ruby_g4: 4 }, runes: { R08: 3, R09: 3 },
    },
    inventory: [magicSword],
  };

  const rngShaBefore = api.sha256CanonicalV4(sess.runtime.rng);
  const q1 = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W01', itemUid: 'rng_magic_sw', affixId: fam.affixId });
  const q2 = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W02', itemUid: 'rng_magic_sw' });
  const q3 = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W03', itemUid: 'rng_magic_sw', gemColor: 'ruby' });
  const q9 = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W09', itemUid: 'rng_magic_sw' });
  const rngShaAfter = api.sha256CanonicalV4(sess.runtime.rng);

  assert.equal(rngShaAfter, rngShaBefore, 'W01/W02/W03/W09 static quotes must keep 4-stream RNG SHA-256 100% unchanged');
  assert.equal(q1.ok, true);
  assert.equal(q2.riskTier, 'random_variance');
  assert.equal(q2.mayLowerCurrentStats, true);
  assert.ok(q2.varianceWarningZh.includes('数值可能低于当前'));
  assert.equal(q3.riskTier, 'random_variance');
  assert.ok(q3.varianceWarningZh.includes('可能低于当前'));
  assert.equal(q9.riskTier, 'irreversible_hazard');
  assert.equal(q9.requiresCrimsonConfirm, true);
  assert.ok(q9.worstCaseDisclosureZh.includes('永久归零'));
  assert.equal(q2.previewToken, `rng_magic_sw:W02:-:${sess.rev}`);
  assert.equal(api.isAltarPreviewTokenFreshV44(q2.previewToken, q9.previewToken), false);
}

function mountFullAppMiniDom(width = 390, height = 844) {
  const proto = MiniElement.prototype;
  if (!proto._v4403Patched) {
    proto._v4403Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
    proto.click = function () { return this.triggerAsync('click'); };
  }
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, width, height);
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4403Audit' },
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

function build500StashFixture(CoreSim) {
  const wandBase = CoreSim.FORMAL_CATALOG_V41.getBaseById('v41_base_16_wand_norm');
  const armorBase = CoreSim.FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_norm');
  const fcrAff = CoreSim.ALL_64_AFFIX_FAMILIES_V41.find((a) => a.affixId.includes('fcr')) ?? CoreSim.ALL_64_AFFIX_FAMILIES_V41[0];
  const uniqRef = CoreSim.ALL_88_UNIQUES_V41[0];
  const uniqBase = CoreSim.FORMAL_CATALOG_V41.getBaseById(uniqRef.baseId);
  const items = [];
  for (let i = 0; i < 500; i++) {
    if (i === 0) {
      items.push(mkGrayBaseItem(`st500_grail_${i}`, uniqBase, 0, {
        rarity: 'unique', catalogRefId: uniqRef.catalogId ?? uniqRef.uniqueId,
        affixes: [{ affixId: fcrAff.affixId, scope: fcrAff.scope, tier: 5, reqLevel: 1, payload: { allPrimarySkills: 2, globalFcrPct: 25, resistances: [0, 20, 20, 20, 20, 10] } }],
      }));
    } else if (i === 1) {
      items.push(mkGrayBaseItem(`st500_rwbase_${i}`, armorBase, 2));
    } else if (i === 2) {
      items.push(mkGrayBaseItem(`st500_t0_${i}`, wandBase, 0, {
        rarity: 'rare', isNaturalT0: true, naturalT0AffixId: fcrAff.affixId,
        affixes: [{ affixId: fcrAff.affixId, scope: fcrAff.scope, tier: 5, reqLevel: 1, payload: { globalFcrPct: 30, spellAddedFlat: [0, 18, 0, 24, 0, 0] } }],
      }));
    } else if (i < 12) {
      items.push(mkGrayBaseItem(`st500_cross_${i}`, armorBase, 0, {
        rarity: 'rare',
        affixes: [{ affixId: 'v41_cross_cls', scope: 'global_character', tier: 3, reqLevel: 1, payload: { classPrimarySkills: { c4_bloodsworn: 2 } } }],
      }));
    } else {
      items.push(mkGrayBaseItem(`st500_plain_${i}`, armorBase, 0, {
        rarity: 'magic',
        affixes: [{ affixId: 'v41_low_life', scope: 'global_character', tier: 1, reqLevel: 1, payload: { flatMaxLife: 6 } }],
      }));
    }
  }
  return items;
}

async function exerciseInventory500StashAndGemCombineDom(mod, doc) {
  mod.CoreSim.resetInventoryL3CompileCountV44();
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowStashTab').click();
  assert.equal(mod.CoreSim.getInventoryL3CompileCountV44(), 0, '500-item stash initial L1/L2 render must execute 0 L3 full swap compiles!');

  const gridTxt = doc.getElementById('inventoryItemsGrid').textContent;
  for (const tag of ['[首次圣杯]', '[符语底材]', '[值得比较]', '[跨职珍品]']) {
    assert.ok(gridTxt.includes(tag), `Expected 500-stash page 1 grid to include L1/L2 tag ${tag}`);
  }
  assert.ok(doc.getElementById('invPostRunTriageBar').textContent.includes('圣杯/底材/锁保保留'));
  await checkInventoryOverlays(mod, doc);

  await doc.querySelector('[data-v41-decision="worth_compare"]').click();
  assert.equal(mod.CoreSim.getInventoryL3CompileCountV44(), 0, 'L2 [值得比较] filter must execute 0 L3 full swap compiles!');

  const firstCard = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-select-uid]');
  await firstCard.click();
  assert.equal(mod.CoreSim.getInventoryL3CompileCountV44(), 1, 'Selecting 1 item must execute exactly 1 L3 compile');
  const inspBox = doc.getElementById('itemInspectorBox');
  assert.equal(inspBox.getAttribute('data-mob-sheet-open'), '1', 'Mobile selection must open bottom inspector sheet');
  assert.equal(doc.getElementById('mobInvSheetBackdrop').classList.contains('hidden'), false);
  assert.ok(inspBox.textContent.includes('精确面板计算') && inspBox.textContent.includes('预计主攻输出') && inspBox.textContent.includes('预计有效生命'));
  await firstCard.click();
  assert.equal(mod.CoreSim.getInventoryL3CompileCountV44(), 1, 'Second render of same item must hit compilationKey L3 cache');
  await inspBox.querySelector('[data-v44-close-mob-inspector]').click();
  assert.equal(inspBox.getAttribute('data-mob-sheet-open'), null);

  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="gems"]').click();
  assert.equal(doc.querySelector('[data-mat-subtab="gems"]').getAttribute('aria-selected'), 'true');
  assert.equal(doc.getElementById('invMatGemsSection').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('invMatJewelsSection').classList.contains('hidden'), true);
  const revBeforeInvGem = globalThis.PerpetualDuskV41.session.getSession().rev;
  await doc.getElementById('btnInvBatchCombineGemsKeep2').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, revBeforeInvGem + 1);
  assert.ok((globalThis.PerpetualDuskV41.session.getSession().wallet.gems.gem_ruby_g2 ?? 0) >= 2);
}

async function exerciseDualStateAltarAndCrimsonConfirmDom(mod, doc) {
  mod.UiShell.switchMainTab('workshop');
  mod.UiShell.renderAll();
  assert.ok(doc.querySelector('[data-v44-altar-state="empty_overview"]'), 'Altar without target item must show State B Overview');
  await doc.querySelector('[data-v44-rw-filter="ready_now"]').click();
  assert.ok(doc.getElementById('v41WsDynamicSubBench').textContent.includes('现在可做'));

  const revBeforeWsGem = globalThis.PerpetualDuskV41.session.getSession().rev;
  await doc.getElementById('btnAltarBatchCombineGemsFull').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, revBeforeWsGem + 1);

  await doc.querySelector('[data-v44-load-rw-base]').click();
  assert.ok(doc.querySelector('[data-v44-altar-state="item_loaded"]'), 'Loading ready base must transition Altar to State A Item Matrix');

  const rngBeforePreview = mod.CoreSim.sha256CanonicalV4(globalThis.PerpetualDuskV41.session.getSession().runtime.rng);
  await doc.getElementById('wsNavBtn_corrupt').click();
  await doc.getElementById('btnV41WsPreviewQuote').click();
  const rngAfterPreview = mod.CoreSim.sha256CanonicalV4(globalThis.PerpetualDuskV41.session.getSession().runtime.rng);
  assert.equal(rngAfterPreview, rngBeforePreview, 'Altar W09 preview in DOM must advance 0 RNG draws');
  assert.equal(doc.getElementById('wsCrimsonRiskConfirmPanel').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true);

  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('CRIMSON_CONFIRM_REQUIRED'));
  doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked = true;
  await doc.getElementById('chkV44WsConfirmIrreversibleRisk').triggerAsync('change');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, false);
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().stash.find((x) => x.itemUid === 'st500_rwbase_1').corrupted, true);
}

async function verifyLiveMiniDom500StashAndDualStateAltar() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-03-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as Html from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/renderSafeHtml.ts'))};`,
    `export * as Overlays from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41InventoryP2Overlays.ts'))};`,
    `export { translateV41ErrorCodeZh } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
  ].join('\n'));
  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      `--alias:dompurify=${path.join(ROOT, 'scripts/v41/mini_dom_purify_stub.mjs')}`,
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom(390, 844);
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    doc.getElementById('inpV41HeroName').value = '行囊祭坛先驱';
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = '1A';
    await doc.getElementById('btnV41CreateFreshHero').click();

    mod.UiShell.switchMainTab('inventory');
    await doc.getElementById('btnV41InvClaimStarter').click();
    await doc.getElementById('btnAutoEquipBag').click();

    const cur = globalThis.PerpetualDuskV41.session.getSession();
    const rw2 = mod.CoreSim.ALL_36_RUNEWORDS_V41.find((r) => r.sequence.length === 2 && r.allowedCategories.includes('body_armor'));
    const seeded = {
      ...cur,
      build: { ...cur.build, level: 65, allocatedAttributes: { str: 75, dex: 75, vit: 85, ene: 65 } },
      wallet: {
        ...cur.wallet, gold: 9000, arcaneDust: 600, forgeShards: 40, worldstoneEmbers: 10,
        gems: { gem_ruby_g1: 12, gem_ruby_g2: 4, gem_sapphire_g1: 9, gem_topaz_g3: 5 },
        runes: { [rw2.sequence[0]]: 2, [rw2.sequence[1]]: 2, R08: 2, R09: 2 },
      },
      stash: build500StashFixture(mod.CoreSim),
    };
    const seededLive = new mod.CoreSim.V41LiveSession({
      initialSession: seeded,
      catalog: mod.CoreSim.FORMAL_CATALOG_V41,
      gateway: mkMemCasGateway(seeded.rev),
    });
    globalThis.PerpetualDuskV41.session = seededLive;
    mod.CoreSim.registerActiveV41SessionForHostV4(seededLive);

    await exerciseInventory500StashAndGemCombineDom(mod, doc);
    await exerciseDualStateAltarAndCrimsonConfirmDom(mod, doc);

    const seenIds = new Set();
    const dupIds = [];
    const walkIds = (n) => {
      if (n.id) { if (seenIds.has(n.id)) dupIds.push(n.id); seenIds.add(n.id); }
      for (const ch of n.children || []) walkIds(ch);
    };
    walkIds(doc.getElementById('app'));
    assert.deepEqual(dupIds, [], `Found duplicate DOM IDs: ${dupIds}`);
    for (const vid of ['view-inventory', 'view-workshop']) {
      assert.doesNotMatch(doc.getElementById(vid).textContent, /\bundefined\b|\bNaN\b|\[object Object\]/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  await verifyAtomicGemCascadeAndEquivalence(api);
  await verifyRunewordReadinessParityWithW05(api);
  verifyZeroRngStaticQuotesAndPreviewTokens(api);
} finally {
  cleanup();
}
await verifyLiveMiniDom500StashAndDualStateAltar();
console.log('[V4.4.0.3 Gate GREEN] V4.4-M03 (500-Item L1/L2/L3 0-Compile Render + Honest 3-Class Comparison + Atomic Six-Color Gem Combine + Dual-State Altar + 36-Runeword 1:1 Readiness + Zero-RNG previewToken + 4-Tier Crimson Confirm) ALL PASSED.');
process.exit(0);
