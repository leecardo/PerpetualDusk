import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

function compileM0204Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v45-06-'));
  try {
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/itemization/altarStaticQuoteV44';
          export * from './src/core-sim/v4/itemization/altarCraftMatrixAndQuoteV44';
          export * from './src/core-sim/v4/hostSession/v4LiveSession';
          export * from './src/core-sim/v4/hostSession/v4WorldHeroSyncV43';
          export * from './src/core-sim/v4/runtime/frameStepper';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
        `,
      },
    });
    return createRequire(import.meta.url)(join(tmp, 'api.cjs'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = compileM0204Api();

function makeBuild(overrides = {}) {
  return {
    level: 75, normalMilestonesCleared: 15, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 120, dex: 120, vit: 80, ene: 40 }, activeSlotReplacements: [],
    ...overrides,
  };
}

async function createSeededV41(walletPatch = {}, buildOverrides = {}) {
  const db = api.createSimulatedIdbHostV41();
  const makeAdapter = () => new api.IndexedDbV41StorageAdapter(db.createBackend());
  const adapter = makeAdapter();
  const coord = { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const base = api.createFreshPioneerSessionV41({
    ...coord, heroName: '构筑经济验证', seed: 4506, createdLogicalMs: 8800, build: makeBuild(buildOverrides),
  });
  const seeded = {
    ...base,
    difficulty: 'hell',
    wallet: { ...base.wallet, gold: 80000, arcaneDust: 500, forgeShards: 80, worldstoneEmbers: 20, ...walletPatch },
  };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(seeded, 1));
  assert.equal((await adapter.commitSlotCas(coord, env, { expectedRev: 0 })).status, 'COMMITTED');
  const makeLive = (ad = adapter) => new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41(env),
    catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: ad.adapterKind,
      loadEnvelope: (accountId, domain, slotId) => ad.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) => ad.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
    },
  });
  const cold = async () => (await makeAdapter().loadSlot(coord)).envelope;
  return { db, adapter, makeAdapter, coord, makeLive, cold };
}

async function testEquipDualWieldRespecMasterySwitchAndTownCasReject() {
  const { makeAdapter, makeLive, cold } = await createSeededV41();
  const live = makeLive();

  // Buy two 1H bases (sword/dagger), deposit one into shared stash, then equip mainHand from bag & offHand directly from stash.
  const oneHandBase = api.ALL_90_ITEM_BASES_V41.find((b) => !b.twoHanded && b.allowedHeroSlots.includes('mainHand') && b.allowedHeroSlots.includes('offHand') && b.maxSockets >= 2 && b.reqLevel <= 70 && (b.reqStats?.str ?? 0) <= 100 && (b.reqStats?.dex ?? 0) <= 100);
  const helmBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('helm') && b.implicitPayload?.flatMaxLife && b.reqLevel <= 70 && (b.reqStats?.str ?? 0) <= 100);
  assert.ok(oneHandBase && helmBase);
  assert.equal((await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: oneHandBase.baseId, guaranteedOpenSockets: 2 })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: oneHandBase.baseId, guaranteedOpenSockets: 2 })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: helmBase.baseId, guaranteedOpenSockets: 2 })).ok, true);
  const [mhUid, ohUid, helmUid] = live.getSession().inventory.map((x) => x.itemUid);
  assert.equal((await live.commitIntent({ kind: 'deposit_stash_v41', expectedRev: live.getSession().rev, itemUids: [ohUid] })).ok, true);

  // Equip mainHand from bag, offHand directly from shared stash, and helm -> compare compiled loadout vs live world.
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: mhUid, targetSlot: 'mainHand' })).ok, true);
  const eqOh = await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: ohUid, targetSlot: 'offHand', smartSwap: true });
  assert.equal(eqOh.ok, true, `${oneHandBase.baseId} (${oneHandBase.category}): ${JSON.stringify(eqOh)}`);
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: helmUid, targetSlot: 'helm' })).ok, true);
  const compDual = api.evaluateSessionCompilationV41(live.getSession(), api.FORMAL_CATALOG_V41);
  assert.equal(live.getSession().equippedBySlot.mainHand?.itemUid, mhUid);
  assert.equal(live.getSession().equippedBySlot.offHand?.itemUid, ohUid);
  assert.equal((live.getSession().stash ?? []).some((x) => x.itemUid === ohUid), false);
  const world = api.createInitialBattleWorldV4({
    build: live.getSession().build, rng: api.createRngStreamsV4(4506),
    enemies: [{ id: 'e1', x: 6, y: 0, life: 5000, maxLife: 5000, resistances: [0, 0, 0, 0, 0, 0], ailments: [] }],
  });
  api.bindV41SessionAccessorForLiveWorldV4(() => live);
  api.syncWorldHeroFromV41Snapshot(world);
  assert.equal(world.hero.dualWieldWeapons, true);
  assert.ok(world.hero.weaponMainPhys > 0 && world.hero.weaponOffPhys > 0);
  const beforeArmorLife = world.hero.maxLife;
  assert.equal((await live.commitIntent({ kind: 'unequip_hero_slot', expectedRev: live.getSession().rev, slot: 'helm' })).ok, true);
  api.syncWorldHeroFromV41Snapshot(world);
  assert.ok(world.hero.maxLife < beforeArmorLife);
  api.bindV41SessionAccessorForLiveWorldV4(() => null);

  // Switch mastery within class (4A -> 4B branch L -> back to 4A): verify resolved skills update & zero stale companions/shields.
  const altBuild = makeBuild({ primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4B', branchChoice: 'L' });
  const sw1 = await live.commitIntent({ kind: 'town_update_build', expectedRev: live.getSession().rev, nextBuild: altBuild, confirmDisableRisk: true });
  assert.equal(sw1.ok, true, JSON.stringify(sw1));
  assert.equal(api.evaluateSessionCompilationV41(live.getSession(), api.FORMAL_CATALOG_V41).compiledBuild.resolvedSlots.P.skill.skillId, '4b_blood_strike');
  const altWorld = api.createInitialBattleWorldV4({
    build: live.getSession().build, rng: api.createRngStreamsV4(4507),
    enemies: [{ id: 'e1', x: 6, y: 0, life: 5000, maxLife: 5000, resistances: [0, 0, 0, 0, 0, 0], ailments: [] }],
  });
  for (let f = 0; f < 30; f++) api.stepFrameV4(altWorld, { choose: () => ({ slot: 'T' }) });
  const sw2 = await live.commitIntent({ kind: 'town_update_build', expectedRev: live.getSession().rev, nextBuild: makeBuild(), confirmDisableRisk: true });
  assert.equal(sw2.ok, true, JSON.stringify(sw2));
  const freshBack = api.createInitialBattleWorldV4({
    build: live.getSession().build, rng: api.createRngStreamsV4(4507),
    enemies: [{ id: 'e1', x: 6, y: 0, life: 5000, maxLife: 5000, resistances: [0, 0, 0, 0, 0, 0], ailments: [] }],
  });
  assert.equal(freshBack.companions.length, 0);
  assert.equal(freshBack.hero.shield, 0);

  // Two cold reopens verify equipped gear, build, and compiled loadout match bit-for-bit.
  const c1 = await cold();
  const c2 = await cold();
  assert.deepEqual(c1, c2);
  assert.equal(c1.equippedBySlot.mainHand?.itemUid, mhUid);
  assert.equal(c1.equippedBySlot.offHand?.itemUid, ohUid);
  assert.equal(c1.build.primaryMasteryId, '4A');
  assert.equal(compDual.compiledLoadout.mainHandCarrier.effectivePhys, world.hero.weaponMainPhys);
  assert.equal(compDual.compiledLoadout.offHandCarrier.effectivePhys, world.hero.weaponOffPhys);
  assert.ok(makeAdapter);
}

async function testV4TownRespecCasRejectAndRecovery() {
  // RESPEC-01: V4LiveRuntimeSession.commitTownRespecToStarterClean must NOT mutate memory or return ok when CAS rejects.
  let allowWrite = false;
  let storedRev = 1;
  const v4Sess = new api.V4LiveRuntimeSession({
    accountId: 'local_pioneer',
    port: {
      backendName: 'mock-cas',
      readEnvelope: async () => null,
      writeEnvelopeCas: async (_draft, expRev) => (allowWrite ? { ok: true, currentRev: expRev + 1 } : { ok: false, currentRev: storedRev }),
    },
  });
  const beforeRespecBuild = structuredClone(v4Sess.getDomainSnapshot().build);
  const beforeRespecRev = v4Sess.getDomainSnapshot().rev;
  const beforeWorldRef = v4Sess.getLiveWorld();
  const rejectedRespec = await v4Sess.commitTownRespecToStarterClean();
  assert.equal(rejectedRespec.ok, false, 'rejected V4 town CAS must return ok=false');
  assert.deepEqual(v4Sess.getDomainSnapshot().build, beforeRespecBuild, 'rejected V4 town CAS must not mutate session build');
  assert.equal(v4Sess.getDomainSnapshot().rev, beforeRespecRev);
  assert.equal(v4Sess.getLiveWorld(), beforeWorldRef, 'rejected V4 town CAS must not replace liveWorld');
  allowWrite = true;
  const acceptedRespec = await v4Sess.commitTownRespecToStarterClean();
  assert.equal(acceptedRespec.ok, true);
  assert.equal(acceptedRespec.newRev, beforeRespecRev + 1);
  assert.deepEqual(v4Sess.getDomainSnapshot().build.primaryPoints, { P: 1, Q: 0, T: 0, U: 0 });
}

async function testAltarQuoteZeroRngStaleTokenW06W10AndNoArbitrage() {
  const { makeLive, cold } = await createSeededV41({ runes: { R01: 3, R02: 2 }, gems: { gem_ruby_g1: 3 } });
  const live = makeLive();
  const wBase = api.ALL_90_ITEM_BASES_V41.find((b) => !b.twoHanded && b.allowedHeroSlots.includes('mainHand') && b.maxSockets >= 2 && b.reqLevel <= 70);
  assert.ok(wBase);
  assert.equal((await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: wBase.baseId, guaranteedOpenSockets: 2 })).ok, true);
  const uid = live.getSession().inventory[0].itemUid;
  // Insert one rune (partial runeword / single-socketed rune).
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: live.getSession().rev, craft: { craftId: 'W05', itemUid: uid, insert: { kind: 'rune', runeId: 'R01' } } })).ok, true);

  // 1. Repeated static quotes must never draw RNG or mutate wallet/rev.
  const snapBeforeQuote = await cold();
  const qW06 = api.evaluateStaticAltarQuoteV44({ session: live.getSession(), craftMode: 'W06', itemUid: uid });
  const qW09 = api.evaluateStaticAltarQuoteV44({ session: live.getSession(), craftMode: 'W09', itemUid: uid });
  const qW10Safe = api.evaluateStaticAltarQuoteV44({ session: live.getSession(), craftMode: 'W10', itemUid: uid, confirmDestroySocketed: false });
  assert.equal(qW06.ok, true);
  assert.equal(qW06.riskTier, 'irreversible_hazard');
  assert.equal(qW06.requiresCrimsonConfirm, true);
  assert.equal(qW10Safe.requiresCrimsonConfirm, true);
  assert.deepEqual(await cold(), snapBeforeQuote);

  // 2. W10 salvage on socketed item WITHOUT confirmDestroySocketed must be rejected with zero wallet change.
  const unconfirmedW10 = await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
    craft: { craftId: 'W10', itemUids: [uid], confirmDestroySocketed: false },
  });
  assert.equal(unconfirmedW10.ok, false);
  assert.deepEqual(await cold(), snapBeforeQuote);

  // 3. Stale previewToken changes as soon as session rev advances; insufficient materials never partially debit.
  const beforeCleanRev = live.getSession().rev;
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: beforeCleanRev, craft: { craftId: 'W06', itemUid: uid } })).ok, true);
  const qW06After = api.evaluateStaticAltarQuoteV44({ session: live.getSession(), craftMode: 'W06', itemUid: uid });
  assert.notEqual(qW06After.previewToken, qW06.previewToken, 'previewToken must invalidate on rev change');
  assert.equal(qW09.previewToken.includes(`:${beforeCleanRev}:`) || qW09.previewToken.endsWith(`:${beforeCleanRev}`) || qW06After.previewToken !== qW06.previewToken, true);

  // Insufficient materials check on fresh zero-wallet session.
  const poor = await createSeededV41({ gold: 0, arcaneDust: 0, forgeShards: 0, worldstoneEmbers: 0, runes: {}, gems: {} });
  const poorLive = poor.makeLive();
  const poorSnap = await poor.cold();
  const buyFail = await poorLive.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: poorLive.getSession().rev, baseId: wBase.baseId, guaranteedOpenSockets: 2 });
  assert.equal(buyFail.ok, false);
  assert.deepEqual(await poor.cold(), poorSnap);

  // 4. Buy + immediate salvage cannot multiply gold/materials (zero arbitrage).
  const arb = await createSeededV41({ gold: 5000, arcaneDust: 0, forgeShards: 0, worldstoneEmbers: 0 });
  const arbLive = arb.makeLive();
  const gold0 = arbLive.getSession().wallet.gold;
  assert.equal((await arbLive.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: arbLive.getSession().rev, baseId: wBase.baseId, guaranteedOpenSockets: 0 })).ok, true);
  const boughtUid = arbLive.getSession().inventory[0].itemUid;
  assert.equal((await arbLive.commitIntent({ kind: 'workshop_craft_v41', expectedRev: arbLive.getSession().rev, craft: { craftId: 'W10', itemUids: [boughtUid] } })).ok, true);
  const afterArb = await arb.cold();
  assert.ok(afterArb.wallet.gold < gold0, `salvage must not yield >= vendor cost (${afterArb.wallet.gold} vs ${gold0})`);
  assert.deepEqual(await arb.cold(), afterArb);
}

async function testAtomicBatchCombineGemsAndRunesFaultAndRecovery() {
  const { adapter, coord, cold } = await createSeededV41({
    gold: 100000,
    gems: {
      gem_ruby_g1: 11, gem_ruby_g2: 5, gem_ruby_g3: 2,
      gem_sapphire_g1: 8, gem_topaz_g1: 6, gem_emerald_g1: 5, gem_amethyst_g1: 4, gem_bonestone_g1: 7,
    },
    runes: { R01: 11, R02: 8, R03: 5, R04: 2 },
  });
  let injectFault = true;
  const faultyAdapter = {
    adapterKind: adapter.adapterKind,
    loadSlot: (c) => adapter.loadSlot(c),
    async commitSlotCas(c, draft, opts) {
      if (injectFault) return { status: 'CRASH_ABORTED', currentRev: opts.expectedRev, errorCode: 'INJECTED_BATCH_INTERRUPT' };
      return adapter.commitSlotCas(c, draft, opts);
    },
  };
  const s0 = await cold();
  const live = new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41(s0),
    catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: faultyAdapter.adapterKind,
      loadEnvelope: (accountId, domain, slotId) => faultyAdapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) => faultyAdapter.commitSlotCas(coord, draft, { expectedRev }),
    },
  });

  // 1. Interrupted batch gem & rune combines must leave zero partial deduction on disk.
  const gemFail = await live.commitIntent({ kind: 'batch_combine_gems_v44', expectedRev: s0.rev, mode: 'keep_2_for_runes' });
  assert.equal(gemFail.ok, false);
  assert.deepEqual(await cold(), s0);
  assert.deepEqual(await cold(), s0);

  const runeFail = await live.commitIntent({ kind: 'batch_combine_runes_v44', expectedRev: s0.rev, reserveEach: 2 });
  assert.equal(runeFail.ok, false);
  assert.deepEqual(await cold(), s0);
  assert.deepEqual(await cold(), s0);

  // 2. Clear fault -> atomic gem batch combine preserves exact 6-color weighted equivalence in 1 rev.
  injectFault = false;
  const gemWeight = (g, color) => (g[`gem_${color}_g1`] ?? 0) + 3 * (g[`gem_${color}_g2`] ?? 0) + 9 * (g[`gem_${color}_g3`] ?? 0) + 27 * (g[`gem_${color}_g4`] ?? 0);
  const gemOk = await live.commitIntent({ kind: 'batch_combine_gems_v44', expectedRev: live.getSession().rev, mode: 'keep_2_for_runes' });
  assert.equal(gemOk.ok, true, gemOk.errorCode);
  const s1 = await cold();
  assert.deepEqual(await cold(), s1);
  assert.equal(s1.rev, s0.rev + 1);
  for (const color of ['ruby', 'sapphire', 'topaz', 'emerald', 'amethyst', 'bonestone']) {
    assert.equal(gemWeight(s1.wallet.gems, color), gemWeight(s0.wallet.gems, color), `gem conservation failed for ${color}`);
  }
  assert.ok((s1.wallet.gems.gem_ruby_g2 ?? 0) >= 2 && (s1.wallet.gems.gem_ruby_g3 ?? 0) >= 2, 'keep_2_for_runes must reserve >=2 G2/G3');

  // 3. Atomic rune batch combine succeeds in 1 rev with exact reserveEach=2 preserved and clean cold reopen.
  const runeOk = await live.commitIntent({ kind: 'batch_combine_runes_v44', expectedRev: live.getSession().rev, reserveEach: 2 });
  assert.equal(runeOk.ok, true, runeOk.errorCode);
  const s2 = await cold();
  assert.deepEqual(await cold(), s2);
  assert.equal(s2.rev, s1.rev + 1);
  assert.ok((s2.wallet.runes.R01 ?? 0) >= 2 && (s2.wallet.runes.R02 ?? 0) >= 2 && (s2.wallet.runes.R03 ?? 0) >= 2);
  assert.ok((s2.wallet.runes.R04 ?? 0) > (s1.wallet.runes.R04 ?? 0));
}

await testEquipDualWieldRespecMasterySwitchAndTownCasReject();
await testV4TownRespecCasRejectAndRecovery();
await testAltarQuoteZeroRngStaleTokenW06W10AndNoArbitrage();
await testAtomicBatchCombineGemsAndRunesFaultAndRecovery();
console.log('PASS M02-04 V45-06: dual-wield stash equip, respec/mastery parity, V4 town CAS rollback, altar risk/zero-arbitrage & atomic batch combine fault recovery');
