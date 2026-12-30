import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-quality-'));
try {
  const out = path.join(tmp, 'core.mjs');
  await build({ stdin: { contents: `export * from './src/core-sim/v4/index.ts'; export * from './src/storage-adapter/v41/index.ts';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: out });
  const m = await import(pathToFileURL(out));
  const baseBuild = { level: 60, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A', primaryPoints: { P: 15, Q: 10, T: 5, U: 5 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 65, dex: 65, vit: 65, ene: 65 }, activeSlotReplacements: [] };
  const session = m.createFreshPioneerSessionV41({ accountId: 'quality', domain: 'normal', slotId: 'slot1', heroName: 'test', build: baseBuild });
  const ring = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'ring' && b.tier === 'normal');
  const item = (uid, payload, reqLevel = 1) => ({ itemUid: uid, baseId: ring.baseId, tier: ring.tier, rarity: 'rare', itemLevel: 60, maxSockets: ring.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10, corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [{ affixId: 'test', scope: 'global', tier: 1, reqLevel, payload }], totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 3, dropSalvageDust: 1, isTestFixture: false });
  const good = item('good', { spellAddedFlat: [0, 0, 0, 90, 0, 0] });
  const wrong = item('wrong', { globalIncByElement: [0, 0, 0.1, 0, 0, 0] });
  const evaluate = m.createEquipmentEvaluatorV41(session);
  assert.ok(evaluate(good).upgrade, 'Relevant lightning spell flat must improve caster');
  assert.ok(evaluate(good).damageGainPct > evaluate(wrong).damageGainPct, 'Primary lightning damage must beat a small off-build elemental bonus');
  const primaryOnly = { ...session, build: { ...baseBuild, primaryPoints: { P: 15, Q: 0, T: 0, U: 0 } },
    equippedBySlot: { ringLeft: item('plain-left', {}), ringRight: item('plain-right', {}) } };
  assert.equal(m.createEquipmentEvaluatorV41(primaryOnly)(wrong).damageGainPct, 0, 'Unused cold bonus must not inflate lightning-only build DPS');
  assert.equal(m.createEquipmentEvaluatorV41(primaryOnly)(wrong).upgrade, false);
  assert.equal(evaluate(item('locked-level', { flatMaxLife: 999 }, 99)).wearable, false);
  const highRequirement = { ...session, build: { ...baseBuild, allocatedAttributes: { str: 0, dex: 0, vit: 260, ene: 0 } } };
  const heavy = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'two_hand_mace' && b.tier === 'elite');
  assert.equal(m.createEquipmentEvaluatorV41(highRequirement)({ ...good, itemUid: 'heavy', baseId: heavy.baseId, affixes: [] }).wearable, false);
  const twoHand = { ...good, itemUid: 'two-hand', baseId: heavy.baseId, affixes: [] };
  const shieldBase = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'light_shield' && b.tier === 'normal');
  const shield = { ...good, itemUid: 'shield', baseId: shieldBase.baseId, affixes: [] };
  const swapped = m.simulateEquipmentSwapV41({ offHand: shield }, twoHand, 'mainHand');
  assert.equal(swapped.displacedExtraSlot, 'offHand');
  assert.equal(swapped.nextEquipped.offHand, undefined);
  const bowBase = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'bow' && b.tier === 'normal');
  const quiverBase = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'quiver' && b.tier === 'normal');
  const bow = { ...twoHand, itemUid: 'bow', baseId: bowBase.baseId };
  const quiver = { ...shield, itemUid: 'quiver', baseId: quiverBase.baseId };
  assert.equal(m.simulateEquipmentSwapV41({ offHand: quiver }, bow, 'mainHand').displacedExtraSlot, null);
  const weaker = { ...good, itemUid: 'lower', itemLevel: 99, affixes: [{ ...good.affixes[0], payload: {} }] };
  const bothGood = { ...session, equippedBySlot: { ringLeft: good, ringRight: { ...good, itemUid: 'second-good' } } };
  assert.equal(m.createEquipmentEvaluatorV41(bothGood)(weaker).upgrade, false, 'High item level cannot outweigh lost combat benefit');
  assert.deepEqual(session.inventory, [], 'Evaluation must be read-only');
  const eq = { ...session, equippedBySlot: { ringLeft: good, ringRight: wrong } };
  assert.equal(m.createEquipmentEvaluatorV41(eq)(item('replacement', { spellAddedFlat: [0, 0, 0, 30, 0, 0] })).bestSlot, 'ringRight');
  const hash = m.computeNormalizedSessionHashV41(session);
  evaluate(good);
  assert.equal(m.computeNormalizedSessionHashV41(session), hash);
  console.log('PASS: build-relevant damage, requirements, best ring slot and read-only evaluation');
  const copy = (uid) => ({ ...good, itemUid: uid });
  const fullBag = { ...session, inventory: Array.from({ length: 48 }, (_, i) => copy(`bag_${i}`)) };
  const at499 = { ...fullBag, stash: Array.from({ length: 499 }, (_, i) => copy(`stash_${i}`)) };
  const wave = { kind: 'settle_wave_loot_v41', expectedRev: 0, claimId: 1, areaLevel: 60, goldGain: 0, rollEquipmentDrop: true };
  const filled = m.applyStashOrCombatIntentV41(at499, wave).next;
  assert.equal(filled.inventory.length, 48);
  assert.equal(filled.stash.length, 500, 'Last drop must be retained, never forced-salvaged');
  assert.equal(m.applyStashOrCombatIntentV41(filled, { ...wave, claimId: 2 }).errorCode, 'STASH_CAPACITY_FULL');
  assert.equal(m.applyClaimExpeditionDropIntentV41(filled, 2, 60).errorCode, 'STASH_CAPACITY_FULL');
  assert.equal(m.applyStashOrCombatIntentV41(at499, { kind: 'deposit_stash_v41', expectedRev: 0, allUnlocked: true }).errorCode, 'STASH_CAPACITY_FULL');
  assert.equal(m.applyStashOrCombatIntentV41(filled, { kind: 'withdraw_stash_v41', expectedRev: 0, itemUid: 'stash_0' }).errorCode, 'BAG_CAPACITY_FULL');
  const cleaned = m.applyStashOrCombatIntentV41({ ...filled, inventory: [] }, { kind: 'withdraw_stash_v41', expectedRev: 0, itemUid: 'stash_0' }).next;
  assert.equal(m.isEquipmentStorageFullV41(cleaned), false);
  const legacy = { ...session, stash: Array.from({ length: 5000 }, (_, i) => copy(`legacy_${i}`)) };
  assert.equal(m.applyStashOrCombatIntentV41(legacy, { kind: 'sort_container_v41', expectedRev: 0, container: 'stash' }).next.stash.length, 5000);
  const salvage = (state, ids) => m.applyCraftW10SalvageV41(state, ids, false);
  const protectedItems = [{ ...copy('lock'), locked: true }, { ...copy('gem'), sockets: [{ kind: 'gem' }] }];
  const mixed = { ...fullBag, stash: [...legacy.stash, ...protectedItems] };
  const ids = [...mixed.inventory, ...legacy.stash].map(it => it.itemUid);
  const before = JSON.stringify(mixed);
  for (const [uid, error] of [['lock', 'ITEM_LOCKED'], ['gem', 'SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM'], ['missing', 'ITEM_NOT_FOUND'], [ids[0], 'DUPLICATE_SALVAGE_UID']]) {
    assert.deepEqual(salvage(mixed, [...ids, uid]), { errorCode: error });
  }
  assert.deepEqual(salvage({ ...mixed, stash: [{ ...copy(ids[0]), locked: true }] }, [ids[0]]), { errorCode: 'DUPLICATE_SALVAGE_UID' });
  const result = salvage(mixed, ids).next;
  assert.deepEqual(result.inventory, []);
  assert.deepEqual(result.stash, protectedItems);
  const yieldPerItem = m.computeSalvageYieldV41(good);
  assert.equal(result.wallet.gold - mixed.wallet.gold, ids.length * yieldPerItem.goldReturned);
  assert.equal(result.wallet.arcaneDust - mixed.wallet.arcaneDust, ids.length * yieldPerItem.dustReturned);
  assert.equal(JSON.stringify(mixed), before, 'Salvage must not mutate input even on failure');
  const host = m.createSimulatedIdbHostV41();
  const adapter = new m.IndexedDbV41StorageAdapter(host.createBackend());
  const gateway = { adapterKind: 'indexeddb',
    loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }) };
  const persisted = new m.V41LiveSession({ initialSession: { ...session, stash: legacy.stash.slice(0, 500) }, catalog: m.FORMAL_CATALOG_V41, gateway });
  assert.ok((await persisted.commitIntent({ kind: 'sort_container_v41', expectedRev: 0, container: 'stash' })).ok);
  const reloaded = new m.V41LiveSession({ initialSession: session, catalog: m.FORMAL_CATALOG_V41, gateway });
  assert.ok((await reloaded.reloadFromGateway()).ok);
  assert.equal(reloaded.getSession().stash.length, 500, 'Dual-bank CAS reload retains stash');
  assert.equal(m.computeNormalizedSessionHashV41(reloaded.getSession()), m.computeNormalizedSessionHashV41(persisted.getSession()));
  const itemUids = persisted.getSession().stash.map(it => it.itemUid);
  const batch = (kind, ids, locked = true) => persisted.commitIntent({ kind, expectedRev: persisted.getSession().rev, itemUids: ids, locked });
  assert.equal((await batch('set_locks_v48', itemUids)).ok, true);
  assert.equal(persisted.getSession().rev, 2);
  assert.ok(persisted.getSession().stash.every(it => it.locked));
  const lockedState = persisted.getSession();
  for (const kind of ['withdraw_many_v48', 'set_locks_v48']) {
    for (const invalid of [[itemUids[0], 'missing'], [itemUids[0], itemUids[0]], []]) {
      assert.equal((await batch(kind, invalid, false)).ok, false);
      assert.deepEqual(persisted.getSession(), lockedState);
    }
  }
  assert.equal((await batch('withdraw_many_v48', itemUids.slice(0, 49))).ok, false);
  const take = itemUids.slice(0, 48).reverse();
  assert.equal((await batch('withdraw_many_v48', take)).ok, true);
  assert.equal(persisted.getSession().rev, 3);
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.deepEqual(reloaded.getSession().inventory.map(it => it.itemUid), take);
  assert.equal(reloaded.getSession().stash.length, 452);
  assert.ok(reloaded.getSession().inventory.every(it => it.locked));
  assert.equal((await batch('deposit_stash_v41', [...take, 'missing'])).ok, false);
  assert.equal((await batch('deposit_stash_v41', take)).ok, true);
  assert.equal(persisted.getSession().rev, 4);
  assert.equal(new Set(persisted.getSession().stash.map(it => it.itemUid)).size, 500);
  const coord = { accountId: session.accountId, domain: session.domain, slotId: session.slotId };
  const oldEnvelope = m.sealEnvelopeV41(m.toEnvelopeDraftV41(session, 1));
  assert.equal(Object.hasOwn(oldEnvelope, 'stash'), false);
  assert.ok(m.parseAndVerifyBankJsonV41(JSON.stringify(oldEnvelope), coord).ok, 'Saves without stash remain compatible');
  for (const count of [0, 500, 2000, 5000]) {
    const candidate = { ...session, stash: legacy.stash.slice(0, count) };
    const start = performance.now();
    const envelope = m.sealEnvelopeV41(m.toEnvelopeDraftV41(candidate, 1));
    const json = JSON.stringify(envelope);
    const savedMs = performance.now() - start;
    const readStart = performance.now();
    const loaded = m.parseAndVerifyBankJsonV41(json, coord);
    const loadedMs = performance.now() - readStart;
    assert.ok(loaded.ok, loaded.errorCode);
    assert.equal(loaded.envelope.stash?.length ?? 0, count);
    const code = m.encodeEnvelopeToArchiveCodeV41(envelope);
    const imported = m.decodeArchiveCodeToEnvelopeV41(code, coord);
    assert.ok(imported.ok, imported.errorCode);
    assert.equal(imported.envelope.stash?.length ?? 0, count);
    if (count) {
      const altered = JSON.parse(json); altered.stash[0].remainingFp--;
      assert.equal(m.parseAndVerifyBankJsonV41(JSON.stringify(altered), coord).errorCode, 'CHECKSUM_TAMPERED');
    }
    console.log(JSON.stringify({ count, jsonKiB: +(Buffer.byteLength(json) / 1024).toFixed(1), archiveKiB: +(Buffer.byteLength(code) / 1024).toFixed(1), saveMs: +savedMs.toFixed(1), loadMs: +loadedMs.toFixed(1) }));
  }
  console.log('PASS: capacity, last-drop retention, legacy overcap, save/archive round-trip and stash tamper rejection');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
