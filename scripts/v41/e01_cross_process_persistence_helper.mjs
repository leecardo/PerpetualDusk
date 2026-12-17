/**
 * PerpetualDusk V4.1 · E01/E02 Cross-Process Persistence Verification Helper (18-B / .14 Sign-off)
 * Verifies key E01 mechanism uniques (including the 6 signature uniques), 3-piece set bonuses,
 * and E02 full defense mitigation survive full dual-store IDB persist -> teardown -> cold reload -> unequip -> reload.
 */

import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { launchChromiumBrowser, startStaticDistServer } from './cdp_browser_harness.mjs';

export async function runE01E02CrossProcessPersistenceTest(m) {
  const bundle = await build({ entryPoints: ['src/storage-adapter/index.ts'], bundle: true, globalName: 'storage', write: false });
  const server = await startStaticDistServer('dist');
  let browser, tab;
  const call = (method, ...args) => tab.cdp.evalAsync(`return ${method}(...${JSON.stringify(args)})`);
  async function openColdAdapter() {
    if (tab) tab.cdp.close();
    browser = browser ? await browser.restart() : await launchChromiumBrowser();
    tab = await browser.openTab(`${server.origin}/empty-idb-test`);
    await tab.cdp.waitFor(`location.origin === '${server.origin}' && document.readyState === 'complete'`);
    await tab.cdp.evalAsync(`${bundle.outputFiles[0].text}\n
      window.gear = new storage.IndexedDbV41StorageAdapter();
      window.host = storage.createV4BackedPlatformStorageAdapter(new storage.IndexedDbV4StorageAdapter(), { accountId: 'e01_persist' });`);
    return {
      adapterKind: 'indexeddb',
      loadSlot: (...args) => call('gear.loadSlot', ...args),
      commitSlotCas: (...args) => call('gear.commitSlotCas', ...args),
    };
  }
  try {
    return await verifyPersistence(m, openColdAdapter, {
      saveRollingBuffer: (...args) => call('host.saveRollingBuffer', ...args),
      loadRollingBuffer: (...args) => call('host.loadRollingBuffer', ...args),
    });
  } finally {
    tab?.cdp.close();
    await browser?.shutdown();
    await server.close();
  }
}

function buildGearInstance(m, entry, uid) {
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: entry.rarity, itemLevel: 90,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
    affixes: entry.fixedAffixIds.map((affixId) => {
      const f = m.getAffixFamilyByIdV41(affixId);
      return { affixId, scope: f.scope, tier: 4, reqLevel: 1, payload: f.buildPayload(f.tierRanges[3][0]) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 40, dropSalvageDust: 6,
  };
}

function makeGateway(v41Adapter) {
  return {
    adapterKind: v41Adapter.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => v41Adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      v41Adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
}

function measurePoisonDot(m, sess) {
  const enemies = [{ id: 't0', x: 10, y: 0, life: 100000, maxLife: 100000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }];
  const w = m.createInitialBattleWorldV4({ build: sess.getSession().build, rng: m.createRngStreamsV4(9001), enemies, hasMercenaryRecruited: false });
  m.syncEquipmentEffectsV41(w, sess.getCompiledLoadout());
  w.enemies[0].ailments.push({ element: 'poison', unamplifiedBasePerSec: 100, dotMultiplier: 1, remainingFrames: 50 });
  const fx = { hits: [] };
  while (w.enemies[0].ailments.length > 0 && w.frame < 60) {
    w.frame += 1;
    m.stepEnemyAilmentsV4(w, fx);
  }
  return { frames: w.frame, ticks: fx.hits.length, dmg: Math.round(w.enemies[0].maxLife - w.enemies[0].life) };
}

function measureExtendedCombatAndDefense(m, sess) {
  const snap = sess.getCompiledLoadout();
  const poison = measurePoisonDot(m, sess);
  const heroSt = {};
  m.applyV41FullOverlayToHeroStatsV4(heroSt, sess.getSession(), snap);
  const incomingFire = m.resolveResistancesAndArmorV4({
    preMitByElement: [0, 1000, 0, 0, 0, 0], attackerLevel: 90,
    target: {
      isMonster: false, resistances: snap.effectiveResistances, maxResistances: snap.maxResCaps,
      armor: snap.liveArmor, physDrPct: snap.physDrPct, currentShield: 0, currentMana: 0, currentLife: 10000,
    },
  });
  const incomingPhys = m.resolveResistancesAndArmorV4({
    preMitByElement: [1000, 0, 0, 0, 0, 0], attackerLevel: 90,
    target: {
      isMonster: false, resistances: snap.effectiveResistances, maxResistances: snap.maxResCaps,
      armor: snap.liveArmor, physDrPct: snap.physDrPct, currentShield: 0, currentMana: 0, currentLife: 10000,
    },
  });
  return {
    combatEffects: { ...snap.combatEffects },
    activeSlots: [...snap.heroWear.activeSlots].sort(),
    liveArmor: snap.liveArmor,
    maxLife: snap.maxLife,
    projectedDefense: heroSt.totalDefense,
    poison,
    incomingFireDmg: Math.round(incomingFire.totalMitigatedDamage * 100) / 100,
    incomingPhysDmg: Math.round(incomingPhys.totalMitigatedDamage * 100) / 100,
  };
}

async function createAndColdReloadSession(m, v41Adapter, baseSeedSession) {
  const fresh = new m.V41LiveSession({
    initialSession: baseSeedSession, catalog: m.FORMAL_CATALOG_V41, gateway: makeGateway(v41Adapter),
  });
  const loaded = await fresh.reloadFromGateway();
  assert.equal(loaded.ok, true, `cold reload must succeed: ${loaded.errorCode}`);
  return fresh;
}

async function verifyFiveSignatureUniquesPersistence(m, idbHostV41, idbHostV4, build2B, byLabel) {
  const v41Adapter1 = await idbHostV41();
  const hostPlatform1 = idbHostV4;
  const sigLabels = ['枯萎触须护手', '蝮蛇影袭短匕', '蚀日星环腰带', '星云坍缩指环', '远星追猎指环'];
  const slotMap = { 枯萎触须护手: 'gloves', 蝮蛇影袭短匕: 'mainHand', 蚀日星环腰带: 'belt', 星云坍缩指环: 'ringLeft', 远星追猎指环: 'ringRight' };
  const seedSession = m.createFreshPioneerSessionV41({
    accountId: 'e01_persist', domain: 'normal', slotId: 'v41_normal_slot_e01', heroName: '跨进程审计者', build: build2B, rngSeed: 551122,
  });
  const sess1 = new m.V41LiveSession({
    initialSession: { ...seedSession, inventory: sigLabels.map((lbl, idx) => buildGearInstance(m, byLabel(lbl), `e01_sig_${idx}`)) },
    catalog: m.FORMAL_CATALOG_V41, gateway: makeGateway(v41Adapter1),
  });
  const baseline = measureExtendedCombatAndDefense(m, sess1);
  for (let idx = 0; idx < sigLabels.length; idx++) {
    const r = await sess1.commitIntent({
      kind: 'equip_hero_item', expectedRev: sess1.getSession().rev, itemUid: `e01_sig_${idx}`, targetSlot: slotMap[sigLabels[idx]], smartSwap: true,
    });
    assert.equal(r.ok, true, `equip ${sigLabels[idx]}: ${r.errorCode}`);
  }
  assert.equal(await hostPlatform1.saveRollingBuffer('A', { version: 4, activeSlotId: 'v41_normal_slot_e01', marker: 'equipped_5_sigs', rev: sess1.getSession().rev }), true);
  const preReloadEquipped = measureExtendedCombatAndDefense(m, sess1);
  assert.ok(preReloadEquipped.poison.frames < baseline.poison.frames && preReloadEquipped.poison.dmg > baseline.poison.dmg);
  assert.ok(
    preReloadEquipped.combatEffects.heatGenEfficiencyPct > 0 &&
      preReloadEquipped.combatEffects.fieldAndConstructInc > 0 &&
      preReloadEquipped.combatEffects.triggerManaCostReductionPct > 0,
  );
  assert.ok(preReloadEquipped.incomingPhysDmg <= baseline.incomingPhysDmg);

  const sess2 = await createAndColdReloadSession(m, await idbHostV41(), seedSession);
  assert.equal((await hostPlatform1.loadRollingBuffer('A'))?.marker, 'equipped_5_sigs');
  assert.deepEqual(measureExtendedCombatAndDefense(m, sess2), preReloadEquipped);
  sess2.stepCombatFrames(50);
  assert.ok(Number.isFinite(sess2.getLiveWorld().hero.life) && sess2.getLiveWorld().frame >= 50);

  for (const lbl of sigLabels) {
    assert.equal((await sess2.commitIntent({ kind: 'unequip_hero_slot', expectedRev: sess2.getSession().rev, slot: slotMap[lbl] })).ok, true);
  }
  const sess3 = await createAndColdReloadSession(m, await idbHostV41(), seedSession);
  assert.deepEqual(measureExtendedCombatAndDefense(m, sess3), baseline);
  return { baseline, preReloadEquipped };
}

async function verifySetAndSixthSignaturePersistence(m, idbHostV41, build2B, entries, byLabel) {
  const setWithE01 = m.ALL_18_THREE_PIECE_SETS_V41.find((s) => Object.keys(s.threePieceBonus).length > 0);
  assert.ok(setWithE01);
  const setBuild = { ...build2B, primaryClassId: setWithE01.classId, primaryMasteryId: setWithE01.primaryMasteryId };
  const setSeed = m.createFreshPioneerSessionV41({
    accountId: 'e01_persist', domain: 'normal', slotId: 'v41_normal_slot_set', heroName: '套装审计者', build: setBuild, rngSeed: 662233,
  });
  const setItems = setWithE01.pieces.map((p, idx) => buildGearInstance(m, entries.find((e) => e.catalogId === p.catalogId), `set_p_${idx}`));
  const twinXbow = buildGearInstance(m, byLabel('双子掠影连弩'), 'sig_xbow');
  const sessSet1 = new m.V41LiveSession({
    initialSession: { ...setSeed, inventory: [...setItems, twinXbow] },
    catalog: m.FORMAL_CATALOG_V41, gateway: makeGateway(await idbHostV41()),
  });
  for (let i = 0; i < setWithE01.pieces.length; i++) {
    assert.equal((await sessSet1.commitIntent({
      kind: 'equip_hero_item', expectedRev: sessSet1.getSession().rev, itemUid: `set_p_${i}`, targetSlot: setWithE01.pieces[i].slot, smartSwap: true,
    })).ok, true);
  }
  const preSetSnap = { ...sessSet1.getCompiledLoadout().combatEffects };
  const sessSet2 = await createAndColdReloadSession(m, await idbHostV41(), setSeed);
  assert.deepEqual(sessSet2.getCompiledLoadout().combatEffects, preSetSnap);
  assert.equal((await sessSet2.commitIntent({
    kind: 'equip_hero_item', expectedRev: sessSet2.getSession().rev, itemUid: 'sig_xbow', targetSlot: 'mainHand', smartSwap: true,
  })).ok, true);
  const preXbowTravel = sessSet2.getCompiledLoadout().combatEffects.projectileSpeedPct;
  assert.ok(preXbowTravel > 0);
  const sessSet3 = await createAndColdReloadSession(m, await idbHostV41(), setSeed);
  assert.equal(sessSet3.getCompiledLoadout().combatEffects.projectileSpeedPct, preXbowTravel);
  return setWithE01.setId;
}

async function verifyPersistence(m, idbHostV41, idbHostV4) {
  const build2B = {
    level: 99, normalMilestonesCleared: 5, primaryClassId: 'c2_necromancer', primaryMasteryId: '2B',
    primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 120, dex: 120, vit: 120, ene: 120 }, activeSlotReplacements: [],
  };
  const entries = m.ALL_160_ENDGAME_CATALOG_ITEMS_V41;
  const byLabel = (label) => {
    const found = entries.find((e) => e.label === label);
    assert.ok(found, `signature unique ${label} must exist`);
    return found;
  };
  const { baseline, preReloadEquipped } = await verifyFiveSignatureUniquesPersistence(m, idbHostV41, idbHostV4, build2B, byLabel);
  const verifiedSetId = await verifySetAndSixthSignaturePersistence(m, idbHostV41, build2B, entries, byLabel);
  return {
    verifiedSignatureUniques: 6,
    verifiedSetId,
    poisonBaselineFrames: baseline.poison.frames,
    poisonEquippedFrames: preReloadEquipped.poison.frames,
    poisonBaselineDmg: baseline.poison.dmg,
    poisonEquippedDmg: preReloadEquipped.poison.dmg,
  };
}
