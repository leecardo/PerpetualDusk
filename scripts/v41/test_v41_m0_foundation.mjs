#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Milestone M0 Acceptance Gate (`test:v41-m0`)
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildM0Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-m0-'));
  const entryTs = path.join(tmpDir, 'm0_entry.ts');
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  const outMjs = path.join(tmpDir, 'm0_bundle.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  fs.writeFileSync(
    entryTs,
    [
      `export * from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/v41/index.ts'))};`,
      `export * from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/index.ts'))};`,
      `export { renderV41LoadoutSummaryDom } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v4UiBridgeController.ts'))};`,
      `export { V4BuildTelemetryPanel } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/components/V4BuildTelemetryPanel.tsx'))};`,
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

function mkBuild(level = 40, strAlloc = 0, masteryId = '4A', classId = 'c4_bloodsworn') {
  const isEarly = level < 33;
  return {
    level, normalMilestonesCleared: isEarly ? 2 : 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: isEarly ? { P: 6, Q: 4, T: 2, U: 0 } : { P: 10, Q: 10, T: 4, U: 4 },
    branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: isEarly ? { str: strAlloc, dex: 10, vit: 20, ene: 10 } : { str: strAlloc, dex: 20, vit: 30, ene: 10 },
    activeSlotReplacements: [],
  };
}

function mkItem(uid, baseId, opts = {}) {
  return {
    itemUid: uid, baseId, tier: opts.tier ?? 'normal', rarity: opts.rarity ?? 'rare',
    itemLevel: opts.itemLevel ?? 40, maxSockets: opts.maxSockets ?? 3, sockets: opts.sockets ?? [],
    activeRunewordId: null, remainingFp: opts.remainingFp ?? 20, maxInitialFp: opts.maxInitialFp ?? 24,
    corrupted: Boolean(opts.corrupted), isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: opts.affixes ?? [], totalGoldInvested: opts.totalGoldInvested ?? 0, totalDustInvested: 0,
    dropSalvageGold: opts.dropSalvageGold ?? 0, dropSalvageDust: opts.dropSalvageDust ?? 0,
    isTestFixture: true,
  };
}

function mkPlusStrAffix(strVal) {
  return { affixId: `aff_test_str_${strVal}`, scope: 'global_character', tier: 3, reqLevel: 1, payload: { permStats: { str: strVal } } };
}

function testCyclesAnd10SlotOrderInvariance(mod) {
  const { HERO_EQUIP_SLOTS_V41, M0_TEST_FIXTURE_CATALOG_V41, solveWearLeastFixedPointV41 } = mod;
  const chainBases = HERO_EQUIP_SLOTS_V41.map((slot, idx) => ({
    baseId: `chain_base_${idx}`, prototypeId: `p_${idx}`, label: `Chain#${idx}`, tier: 'normal',
    allowedHeroSlots: [slot], category: 'ring', actionBaseKind: 'armor', socketHostContext: 'A_armor_jewelry',
    twoHanded: false, reqLevel: 1, reqStats: { str: 10 + idx * 5 }, basePhys: 0, baseFrames: 0,
    baseArmor: 10, baseBlockChance: 0, maxSockets: 2, initialFpMin: 20, initialFpMax: 20, vendorBuyGold: 50,
    isTestFixture: true,
  }));
  const cycleBase20 = { ...chainBases[0], baseId: 'cycle_req20', allowedHeroSlots: ['helm', 'bodyArmor', 'gloves'], reqStats: { str: 20 } };
  const customCatalog = {
    getBaseById: (id) => id === 'cycle_req20' ? cycleBase20 : chainBases.find((b) => b.baseId === id) ?? M0_TEST_FIXTURE_CATALOG_V41.getBaseById(id),
    getNextTierBase: (id) => M0_TEST_FIXTURE_CATALOG_V41.getNextTierBase(id),
    getGemById: (id) => M0_TEST_FIXTURE_CATALOG_V41.getGemById(id),
    getRuneById: (id) => M0_TEST_FIXTURE_CATALOG_V41.getRuneById(id),
  };

  const singleRes = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41,
    equippedBySlot: { helm: mkItem('self_1', 'cycle_req20', { affixes: [mkPlusStrAffix(15)] }) },
    level: 30, initialIndependentPermStats: { str: 10, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  assert.deepEqual(singleRes.disabledSlots, ['helm']);

  const eq2Cycle = {
    helm: mkItem('cyc2_a', 'cycle_req20', { affixes: [mkPlusStrAffix(10)] }),
    bodyArmor: mkItem('cyc2_b', 'cycle_req20', { affixes: [mkPlusStrAffix(10)] }),
  };
  const cyc2Fail = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: eq2Cycle,
    level: 30, initialIndependentPermStats: { str: 10, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  assert.deepEqual(cyc2Fail.disabledSlots, ['helm', 'bodyArmor']);

  const cyc2Pass = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: eq2Cycle,
    level: 30, initialIndependentPermStats: { str: 20, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  assert.deepEqual(cyc2Pass.activeSlots, ['helm', 'bodyArmor']);

  const cyc3Fail = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41,
    equippedBySlot: { ...eq2Cycle, gloves: mkItem('cyc3_c', 'cycle_req20', { affixes: [mkPlusStrAffix(10)] }) },
    level: 30, initialIndependentPermStats: { str: 10, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  assert.equal(cyc3Fail.disabledSlots.length, 3);

  const forward10 = {};
  const reverse10 = {};
  HERO_EQUIP_SLOTS_V41.forEach((slot, idx) => { forward10[slot] = mkItem(`ch_${idx}`, `chain_base_${idx}`, { affixes: [mkPlusStrAffix(5)] }); });
  [...HERO_EQUIP_SLOTS_V41].reverse().forEach((slot) => { reverse10[slot] = forward10[slot]; });
  const chainFwd = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: forward10,
    level: 30, initialIndependentPermStats: { str: 10, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  const chainRev = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: reverse10,
    level: 30, initialIndependentPermStats: { str: 10, dex: 10, vit: 10, ene: 10 }, catalog: customCatalog,
  });
  assert.equal(chainFwd.activeSlots.length, 10);
  assert.equal(chainFwd.roundsExecuted, 11);
  assert.deepEqual(chainFwd.activeSlots, chainRev.activeSlots);
  assert.deepEqual(chainFwd.finalPermStats, chainRev.finalPermStats);
}

function testGoldenVectorM13AndReqReduction(mod) {
  const { HERO_EQUIP_SLOTS_V41, M0_TEST_FIXTURE_CATALOG_V41, solveWearLeastFixedPointV41, computeItemEffectiveReqsAndPermV41 } = mod;

  const chestWithGem = mkItem('m13_chest', 'm0_fix_armor_plate', { sockets: [{ kind: 'gem', gemId: 'gem_amethyst_g4' }] });
  const shieldSelf10 = mkItem('m13_shield', 'm0_fix_shield_tower', { affixes: [mkPlusStrAffix(10)] });
  const m13Active = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: { offHand: shieldSelf10, bodyArmor: chestWithGem },
    level: 40, initialIndependentPermStats: { str: 86, dex: 20, vit: 20, ene: 20 }, catalog: M0_TEST_FIXTURE_CATALOG_V41,
  });
  assert.deepEqual(m13Active.activeSlots, ['offHand', 'bodyArmor']);
  assert.equal(m13Active.finalPermStats.str, 110);

  const chestNoGem = mkItem('m13_chest', 'm0_fix_armor_plate', { sockets: [{ kind: 'empty' }] });
  const m13Unsocketed = solveWearLeastFixedPointV41({
    canonicalSlotOrder: HERO_EQUIP_SLOTS_V41, equippedBySlot: { offHand: shieldSelf10, bodyArmor: chestNoGem },
    level: 40, initialIndependentPermStats: { str: 86, dex: 20, vit: 20, ene: 20 }, catalog: M0_TEST_FIXTURE_CATALOG_V41,
  });
  assert.deepEqual(m13Unsocketed.activeSlots, ['bodyArmor']);
  assert.deepEqual(m13Unsocketed.disabledSlots, ['offHand']);
  assert.equal(m13Unsocketed.bySlot.offHand.missingStats.str, 12);

  const maulDualRed = mkItem('maul_red', 'm0_fix_maul_exc', {
    maxSockets: 4,
    sockets: [
      { kind: 'rune', runeId: 'R05' },
      { kind: 'jewel', jewel: { jewelUid: 'j_red1', label: '-15%珠', rarity: 'rare', reqLevel: 35, payload: { hostReqReductionPct: 0.15 } } },
    ],
  });
  const reqCheck = computeItemEffectiveReqsAndPermV41(maulDualRed, M0_TEST_FIXTURE_CATALOG_V41);
  assert.equal(reqCheck.effectiveReqLevel, 35);
  assert.equal(reqCheck.effectiveReqStats.str, Math.ceil(105 * 0.70));
}

async function testRiskSeparationAndConservation(mod) {
  const { V41LiveSession, createFreshPioneerSessionV41 } = mod;
  const initSess = createFreshPioneerSessionV41({
    accountId: 'acc_m20', domain: 'normal', slotId: 'slot_m20', heroName: '破军测试者',
    build: mkBuild(60, 100, '4C', 'c4_bloodsworn'),
  });
  const live = new V41LiveSession({ initialSession: initSess });
  live.injectInventoryItemForTownTest(mkItem('maul_m20', 'm0_fix_maul_exc'));
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: 0, itemUid: 'maul_m20', targetSlot: 'mainHand' })).ok, true);

  const unconfirmed = await live.commitIntent({ kind: 'upgrade_item_base_tier', expectedRev: 1, itemUid: 'maul_m20', goldCost: 100 });
  assert.equal(unconfirmed.ok, false);
  assert.equal(unconfirmed.errorCode, 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM');
  assert.equal(live.getSession().wallet.gold, 300);

  const confirmed = await live.commitIntent({
    kind: 'upgrade_item_base_tier', expectedRev: 1, itemUid: 'maul_m20', goldCost: 100, confirmDisableRisk: true,
  });
  assert.equal(confirmed.ok, true);
  assert.equal(live.getCompiledLoadout().heroWear.bySlot.mainHand.missingStats.str, 28);
  assert.equal(live.getCompiledBuild().canSaveInTown, true);
  assert.equal(live.getCompiledBuild().canStartExpedition, false);
  assert.equal(live.getLiveWorld().hero.weaponMainPhys, 0);

  live.injectInventoryItemForTownTest(mkItem('illegal_sh', 'm0_fix_shield_light'));
  const occErr = await live.commitIntent({
    kind: 'equip_hero_item', expectedRev: 2, itemUid: 'illegal_sh', targetSlot: 'offHand', confirmDisableRisk: true,
  });
  assert.equal(occErr.errorCode, 'TWO_HAND_OFFHAND_CONFLICT');

  for (const size of [47, 48]) {
    const inventory = Array.from({ length: size }, (_, i) => mkItem(`bag_${i}`, 'm0_fix_ring'));
    const swap = new V41LiveSession({ initialSession: {
      ...initSess, inventory, stash: [mkItem('two', 'm0_fix_maul_exc')],
      equippedBySlot: { mainHand: mkItem('one', 'm0_fix_sword_norm'), offHand: mkItem('shield', 'm0_fix_shield_light') },
    } });
    const intent = { kind: 'equip_hero_item', expectedRev: 0, itemUid: 'two', targetSlot: 'mainHand', smartSwap: true };
    assert.equal((await swap.commitIntent(intent)).ok, true);
    const after = swap.getSession();
    assert.equal(after.rev, 1);
    assert.deepEqual(after.inventory, inventory);
    assert.deepEqual(after.stash.map(it => it.itemUid), ['one', 'shield']);
    assert.equal(after.equippedBySlot.mainHand.itemUid, 'two');
    assert.equal(after.equippedBySlot.offHand, undefined);
    assert.equal((await swap.commitIntent({ ...intent, itemUid: 'shield', targetSlot: 'offHand' })).ok, false);
    assert.equal(swap.getSession(), after);
  }

  const f1 = { jewelUid: 'jf_1', label: '刻面1', rarity: 'unique', reqLevel: 1, uniqueJewelFamilyId: 'facet_light', payload: {} };
  const f2 = { jewelUid: 'jf_2', label: '刻面2', rarity: 'unique', reqLevel: 1, uniqueJewelFamilyId: 'facet_light', payload: {} };
  live.injectInventoryItemForTownTest(mkItem('ring_f1', 'm0_fix_ring', { maxSockets: 1, sockets: [{ kind: 'jewel', jewel: f1 }] }));
  live.injectInventoryItemForTownTest(mkItem('ring_f2', 'm0_fix_ring', { maxSockets: 1, sockets: [{ kind: 'jewel', jewel: f2 }] }));
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: 2, itemUid: 'ring_f1', targetSlot: 'ringLeft' })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: 3, itemUid: 'ring_f2', targetSlot: 'ringRight' })).errorCode, 'DUPLICATE_UNIQUE_FACET_FAMILY');

  const w = live.getLiveWorld();
  w.hero.life = 150;
  w.triggerBook.personalIcdEnd['hero:ring_f1:affix:proc1:bolt'] = 500;
  live.injectInventoryItemForTownTest(mkItem('life_arm', 'm0_fix_armor_starter', { sockets: [{ kind: 'gem', gemId: 'gem_ruby_g4' }] }));
  const maxBefore = w.hero.maxLife;
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: 3, itemUid: 'life_arm', targetSlot: 'bodyArmor' })).ok, true);
  assert.equal(w.hero.maxLife, maxBefore + 65);
  assert.equal(w.hero.life, 150);
  assert.equal((await live.commitIntent({ kind: 'swap_rings', expectedRev: 4 })).ok, true);
  assert.equal(live.getSession().equipmentCooldownEndFrames['hero:ring_f1:affix:proc1:bolt'], 500);
}

async function testLegacyRejectionAndDbIsolation(mod) {
  const { createSimulatedIdbHostV41, IndexedDbV41StorageAdapter, V41_IDB_DATABASE_NAME, assertNoTestFixturesInFormalListV41 } = mod;
  assert.throws(() => assertNoTestFixturesInFormalListV41([{ baseId: 'm0_fix_sword_norm', isTestFixture: true }]));

  const idbHost = createSimulatedIdbHostV41();
  const idbAdapter = new IndexedDbV41StorageAdapter(idbHost.createBackend());
  assert.deepEqual(Array.from(idbHost.openedDatabases), [V41_IDB_DATABASE_NAME]);

  const coord = { accountId: 'pioneer_v41', domain: 'normal', slotId: 'slot_1' };
  for (const badJson of [
    JSON.stringify({ magic: 'PD_CHRONICLE_V4', schemaVersion: '4.0.0', accountId: 'pioneer_v41', domain: 'normal', slotId: 'slot_1', rev: 1 }),
    JSON.stringify({ magic: 'PD_CHRONICLE_V41', schemaVersion: '4.2.0', accountId: 'pioneer_v41', domain: 'normal', slotId: 'slot_1', rev: 1 }),
  ]) {
    assert.equal((await idbAdapter.importWholeSaveJson(coord, badJson)).status, 'UNSUPPORTED_SAVE_SCHEMA');
  }
  for (const badCode of ['PD-CHRONICLE-V4-eyJ2Ijo0MH0=', 'PD-CHRONICLE-V2-eyJ2IjoyNn0=', 'D2CHRONICLE-V2-abc']) {
    assert.equal((await idbAdapter.importArchiveCode(coord, badCode)).status, 'UNSUPPORTED_SAVE_SCHEMA');
  }
  assert.equal((await idbAdapter.loadSlot(coord)).status, 'EMPTY');
  return { idbAdapter, coord };
}

async function testPostCasPublishAndVerticalSlice(mod, idbAdapter, coord) {
  const {
    MemoryV41StorageAdapter, TauriFsV41StorageAdapter, MiniGameV41StorageAdapter,
    V41LiveSession, createFreshPioneerSessionV41, computeNormalizedSessionHashV41, renderV41LoadoutSummaryDom,
  } = mod;

  let injectFault = true;
  const gateway = {
    adapterKind: 'indexeddb',
    loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev, faultQuotaExceeded: injectFault }),
  };

  const startSess = createFreshPioneerSessionV41({
    accountId: coord.accountId, domain: coord.domain, slotId: coord.slotId,
    heroName: '灰烬新先驱', build: mkBuild(15, 10, '4A', 'c4_bloodsworn'),
  });
  const unarmedTest = new V41LiveSession({ initialSession: startSess });
  unarmedTest.stepCombatFrames(30);
  const bossLifeUnarmed = unarmedTest.getLiveWorld().enemies[0].life;

  const liveA = new V41LiveSession({ initialSession: startSess, gateway });
  const failedClaim = await liveA.commitIntent({ kind: 'claim_starter_provision', expectedRev: 0 });
  assert.equal(failedClaim.status, 'QUOTA_EXCEEDED');
  assert.equal(liveA.getSession().rev, 0);
  assert.equal(liveA.getSession().inventory.length, 0);

  injectFault = false;
  assert.equal((await liveA.commitIntent({ kind: 'claim_starter_provision', expectedRev: 0 })).committedRev, 1);
  assert.equal((await liveA.commitIntent({ kind: 'claim_starter_provision', expectedRev: 1 })).errorCode, 'STARTER_ALREADY_CLAIMED');

  await liveA.commitIntent({ kind: 'equip_hero_item', expectedRev: 1, itemUid: 'v41_item_1', targetSlot: 'mainHand' });
  await liveA.commitIntent({ kind: 'equip_hero_item', expectedRev: 2, itemUid: 'v41_item_2', targetSlot: 'bodyArmor' });
  await liveA.commitIntent({ kind: 'equip_hero_item', expectedRev: 3, itemUid: 'v41_item_3', targetSlot: 'boots' });
  assert.equal(liveA.getLiveWorld().hero.weaponMainPhys, 88);
  assert.equal(liveA.getLiveWorld().hero.liveArmor, 170);

  liveA.stepCombatFrames(30);
  assert.ok(liveA.getLiveWorld().enemies[0].life < bossLifeUnarmed);

  assert.equal((await liveA.commitIntent({ kind: 'town_update_build', expectedRev: 4, nextBuild: liveA.getSession().build })).committedRev, 5);
  const expectedHash = computeNormalizedSessionHashV41(liveA.getSession());

  const liveReloaded = new V41LiveSession({ initialSession: startSess, gateway });
  assert.equal((await liveReloaded.reloadFromGateway()).ok, true);
  assert.equal(computeNormalizedSessionHashV41(liveReloaded.getSession()), expectedHash);
  assert.deepEqual(liveReloaded.getSession().runtime.rng, liveA.getSession().runtime.rng);

  const archiveCode = await idbAdapter.exportArchiveCode(coord);
  assert.ok(archiveCode && archiveCode.startsWith('PD-CHRONICLE-V41-'));
  for (const targetAdapter of [new MemoryV41StorageAdapter(), new TauriFsV41StorageAdapter(), new MiniGameV41StorageAdapter()]) {
    assert.equal((await targetAdapter.importArchiveCode(coord, archiveCode)).status, 'COMMITTED');
    assert.equal((await targetAdapter.loadSlot(coord)).envelope.equippedBySlot.mainHand.itemUid, 'v41_item_1');
  }

  const fakeLine = { textContent: '' };
  globalThis.document = { getElementById: (id) => (id === 'v41LoadoutSummaryLine' ? fakeLine : null) };
  globalThis.PerpetualDuskV41 = { session: liveReloaded };
  try {
    renderV41LoadoutSummaryDom();
    assert.ok(
      !fakeLine.textContent.includes('Rev #') &&
      fakeLine.textContent.includes('装备生效 3/10') &&
      (fakeLine.textContent.includes('已达最快速度上限') || fakeLine.textContent.includes('距下一速度档位还差')),
    );
  } finally {
    delete globalThis.document;
    delete globalThis.PerpetualDuskV41;
  }
}

async function main() {
  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

  const { tmpDir, outMjs } = buildM0Bundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    testCyclesAnd10SlotOrderInvariance(mod);
    testGoldenVectorM13AndReqReduction(mod);
    await testRiskSeparationAndConservation(mod);
    const { idbAdapter, coord } = await testLegacyRejectionAndDbIsolation(mod);
    await testPostCasPublishAndVerticalSlice(mod, idbAdapter, coord);
    console.log(
      `[V4.1 M0 Foundation GREEN] Hygiene (${hygiene.checkedFiles} files) + Empty-Set Fixed-Point (1/2/3-cycles, 10-chain, M13, M21) + Risk Separation (M20) + Town Conservation + 4-Platform v41 Isolation & Vertical Slice ALL PASSED.`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 M0 Foundation FAILED]', err);
  process.exit(1);
});
