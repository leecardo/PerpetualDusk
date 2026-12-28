#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.18) · Performance Root-Cause Gate:
 *  1. Domain Shared Vault Split (`vault43:${accountId}:${domain}:shared`) & Slim Character Envelope (<8KB vs 568KB),
 *     Multi-Character Shared Stash Sync, Tamper READONLY_RECOVERY & Backup Restore, <15ms Wave Commit.
 *  2. Online Wave Coalescer (`onlineWaveCoalescerV43`) & `waitForV41SettlementDrainV4()` Zero-Loss Barrier.
 *  3. 500-Item Persistent Evaluator Cache (`getCompilationKeyV43`), O(1) Item Lookup, CSS Containment & Scroll Hover Guard.
 *  4. True Manual Skill Preemption (`立即抢断瞬发`), AI Mana Tactical Floor Bypass & 20-Tick Anti-Drop Grace Buffer.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildTestBundle(tmp) {
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: path.join(tmp, 'v43_18_bundle.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/hostSession/onlineWaveCoalescerV43';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
        export * from './src/core-sim/v4/hostSession/manualSkillPreemptV43';
        export * from './src/core-sim/v4/hostSession/shellClassCombatLoopsV4';
        export * from './src/core-sim/v4/hostSession/shellCommittedActionV4';
        export * from './src/core-sim/v4/hostSession/v4LiveSession';
        export * from './src/storage-adapter/v41/index';
        export * from './src/ui-shell/controllers/v41EquipCompareAndSmartWear';
        export * from './src/ui-shell/controllers/hoverTooltipController';
        export * from './src/releaseVersion';
      `,
    },
  });
  return createRequire(import.meta.url)(path.join(tmp, 'v43_18_bundle.cjs'));
}

function makeGatewayForAdapter(adapter) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas(
      { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
      draft,
      { expectedRev },
    ),
  };
}

function generate500RareStashItems(api) {
  let rng = api.createRngStreamsV4(20261222);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const items = [];
  for (let i = 1; i <= 500; i++) {
    const r = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'hell', areaLevel: 85, nextItemSequence: i,
      lootProgress: pity, grail, magicFind: 180, isBossEncounter: i % 5 === 0,
    });
    rng = r.nextRng;
    pity = r.nextLootProgress;
    grail = r.nextGrail;
    items.push(r.item);
  }
  return items;
}

function makeSampleBuild(classId, masteryId) {
  return {
    level: 60, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 15, Q: 10, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 65, dex: 65, vit: 65, ene: 65 }, activeSlotReplacements: [],
  };
}

async function verifyDomainSharedVaultSplit(api) {
  assert.match(api.APP_VERSION_RAW, /^4\.(3|4|5|6|7|8)\.0(\.\d+)?$/, 'APP_VERSION_RAW must follow 4.3.0(.x) version track');
  const adapter = new api.MemoryV41StorageAdapter();
  const gateway = makeGatewayForAdapter(adapter);
  const stash500 = generate500RareStashItems(api);

  const init1 = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'hero_slot_1',
    heroName: '元素法师一号', build: makeSampleBuild('c1_elementalist', '1A'), seed: 101,
  });
  const hero1 = new api.V41LiveSession({
    initialSession: { ...init1, stash: stash500 }, catalog: api.FORMAL_CATALOG_V41, gateway,
  });
  assert.equal((await hero1.commitIntent({ kind: 'sort_container_v41', expectedRev: 0, container: 'stash' })).ok, true);
  assert.equal(hero1.getSession().stash.length, 500, 'Hero 1 must observe all 500 shared stash items');

  const coord1 = { accountId: 'local_pioneer', domain: 'normal', slotId: 'hero_slot_1' };
  const charRec = adapter.inspectRawRecord(coord1);
  const vaultRec = adapter.inspectDomainVaultRecord({ accountId: 'local_pioneer', domain: 'normal' });
  const rawCharBank = charRec?.bankA ?? charRec?.bankB;
  const rawVaultBank = vaultRec?.bankA ?? vaultRec?.bankB;
  assert.ok(rawCharBank && rawCharBank.length < 8192, `Slim character bank expected <8KB, got ${rawCharBank?.length}B`);
  assert.ok(rawVaultBank && rawVaultBank.length > 150000, 'Shared vault bank must hold 500-item payload');
  const parsedChar = JSON.parse(rawCharBank);
  assert.equal(Object.hasOwn(parsedChar, 'stash'), false, 'Character bank on disk must omit inline 500-item stash');
  assert.equal(parsedChar.vaultSha256?.length, 64);

  const init2 = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'hero_slot_2',
    heroName: '血誓战士二号', build: makeSampleBuild('c4_bloodsworn', '4B'), seed: 202,
  });
  const hero2 = new api.V41LiveSession({ initialSession: init2, catalog: api.FORMAL_CATALOG_V41, gateway });
  assert.equal((await hero2.commitIntent({ kind: 'sort_container_v41', expectedRev: 0, container: 'inventory' })).ok, true);
  await hero2.reloadFromGateway();
  assert.equal(hero2.getSession().stash.length, 500, 'Brand-new Hero 2 slot creation must inherit 500-item shared domain vault');
  return { adapter, gateway, hero1, hero2, coord1 };
}

async function verifyVaultCommitSpeedSyncAndRecovery(api, adapter, gateway, hero1, coord1) {
  const init3 = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'hero_slot_3',
    heroName: '死灵法师三号', build: makeSampleBuild('c2_necromancer', '2A'), seed: 303,
  });
  const hero3 = new api.V41LiveSession({ initialSession: init3, catalog: api.FORMAL_CATALOG_V41, gateway });
  assert.equal((await hero3.commitIntent({ kind: 'sort_container_v41', expectedRev: 0, container: 'inventory' })).ok, true);
  await hero3.reloadFromGateway();
  assert.equal(hero3.getSession().stash.length, 500);

  // Withdraw 1 item on Hero 3 (500 -> 499) and verify Hero 1 observes 499 immediately on reload
  const movedUid = hero3.getSession().stash[0].itemUid;
  const wRes = await hero3.commitIntent({
    kind: 'withdraw_stash_v41', expectedRev: hero3.getSession().rev, itemUid: movedUid,
  });
  assert.equal(wRes.ok, true);
  assert.equal(hero3.getSession().stash.length, 499);
  await hero1.reloadFromGateway();
  assert.equal(hero1.getSession().stash.length, 499, 'Hero 1 reload must reflect Hero 3 shared vault withdrawal');

  // Benchmark 10 consecutive non-stash wave commits on Hero 1 with 499-item shared vault
  const vaultSnapBefore = JSON.stringify(adapter.inspectDomainVaultRecord({ accountId: 'local_pioneer', domain: 'normal' }));
  const t0 = performance.now();
  for (let i = 1; i <= 10; i++) {
    const cur = hero1.getSession();
    const r = await hero1.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: cur.rev, claimId: cur.claimWatermark + 1,
      areaLevel: 60, goldGain: 150, rollEquipmentDrop: false,
    });
    assert.equal(r.ok, true, `Wave commit ${i} failed: ${r.errorCode}`);
  }
  const avgCommitMs = (performance.now() - t0) / 10;
  const vaultSnapAfter = JSON.stringify(adapter.inspectDomainVaultRecord({ accountId: 'local_pioneer', domain: 'normal' }));
  assert.equal(vaultSnapAfter, vaultSnapBefore, 'Non-stash wave commits must skip rewriting vault43 banks');
  assert.ok(avgCommitMs < 15, `Expected slim wave commit <15ms with 499-item stash, got ${avgCommitMs.toFixed(2)}ms`);

  const backupJson = await adapter.exportWholeSaveJson(coord1);
  assert.ok(backupJson && backupJson.length > 150000, 'Standalone JSON export must bundle full 499-item stash');
  adapter.tamperVaultBankForTest({ accountId: 'local_pioneer', domain: 'normal' }, 'A', '{"corrupt":true}');
  adapter.tamperVaultBankForTest({ accountId: 'local_pioneer', domain: 'normal' }, 'B', '{"corrupt":true}');
  const loadTampered = await adapter.loadSlot(coord1);
  assert.equal(loadTampered.status, 'READONLY_RECOVERY', 'Tampered shared vault must enter READONLY_RECOVERY');

  const restored = await adapter.importWholeSaveJson(coord1, backupJson);
  assert.equal(restored.status, 'COMMITTED');
  await hero1.reloadFromGateway();
  assert.equal(hero1.getSession().stash.length, 499, 'Importing backup JSON must restore shared domain vault items');
}

async function verifyOnlineWaveCoalescerAndDrainBarrier(api) {
  let scheduledCb = null;
  let flushedCount = 0;
  api.bindOnlineWaveFlushSchedulerV43((flushNow) => {
    scheduledCb = flushNow;
    return () => { scheduledCb = null; };
  });

  try {
    const mkPlan = (overrides = {}) => ({
      input: { isBossWave: false, isFinalWave: false, ...overrides.input },
      completedWaypointCycle: Boolean(overrides.completedWaypointCycle),
      v41Rewards: { goldGain: 100, dustGain: 1, shardGain: 0, emberGain: 0, rollEquipmentDrop: true, rollMaterialDrop: false, ...overrides.v41Rewards },
      emberSettlement: { guaranteedEmber: 0, ...overrides.emberSettlement },
    });

    assert.equal(api.shouldFlushWaveImmediatelyV43(mkPlan(), 120, 4), false);
    assert.equal(api.shouldFlushWaveImmediatelyV43(mkPlan({ input: { isBossWave: true } }), 120, 4), true);
    assert.equal(api.shouldFlushWaveImmediatelyV43(mkPlan({ v41Rewards: { emberGain: 1 } }), 120, 4), true);
    assert.equal(api.shouldFlushWaveImmediatelyV43(mkPlan(), 497, 4), true);

    // Same-frame multi-tick burst coalesces until microtask checkpoint, drain barrier, or 3-wave cap
    api.scheduleOrFlushOnlineWaveTaskV43(false, () => { flushedCount += 1; });
    api.scheduleOrFlushOnlineWaveTaskV43(false, () => { flushedCount += 1; });
    assert.equal(flushedCount, 0, 'Same-frame burst waves coalesce before microtask checkpoint');
    assert.equal(api.getQueuedOnlineWaveFlushCountV43(), 2);
    assert.equal(typeof scheduledCb, 'function');

    await api.waitForV41SettlementDrainV4();
    assert.equal(flushedCount, 2, 'waitForV41SettlementDrainV4 must flush all coalesced waves');
    assert.equal(api.getQueuedOnlineWaveFlushCountV43(), 0);

    api.scheduleOrFlushOnlineWaveTaskV43(false, () => { flushedCount += 1; });
    api.scheduleOrFlushOnlineWaveTaskV43(false, () => { flushedCount += 1; });
    assert.equal(flushedCount, 2);
    api.scheduleOrFlushOnlineWaveTaskV43(false, () => { flushedCount += 1; });
    assert.equal(flushedCount, 5, '3rd coalesced trash wave must trigger immediate batch flush');
  } finally {
    api.bindOnlineWaveFlushSchedulerV43(null);
  }
}

async function verifyUiEvaluatorCacheAndHoverScrollLock(api, hero1) {
  const eval1 = api.getEquipmentEvaluatorForSessionV41(hero1);
  for (const it of hero1.getSession().stash) eval1(it);

  await hero1.reloadFromGateway();
  const eval2 = api.getEquipmentEvaluatorForSessionV41(hero1);
  assert.equal(eval2, eval1, 'Evaluator instance must persist across reloadFromGateway when compilationKey is unchanged');

  const tWarm = performance.now();
  for (const it of hero1.getSession().stash) {
    const res = eval2(it);
    assert.equal(typeof res.wearable, 'boolean');
  }
  const warmMs = performance.now() - tWarm;
  assert.ok(warmMs < 25, `Warm 499-item evaluation pass expected <25ms via statKey cache, got ${warmMs.toFixed(2)}ms`);

  const sampleItem = hero1.getSession().stash[321];
  const hit = api.findOwnedEquipmentFastV43(hero1, sampleItem.itemUid);
  assert.ok(hit && hit.location === 'stash' && hit.item.itemUid === sampleItem.itemUid);

  const tip = api.HoradricHoverTooltip;
  tip._scrollingUntilMs = Date.now() + 5000;
  tip._isPointerDragging = true;
  tip.scheduleHoverForEvent({ target: null, clientX: 10, clientY: 10 });
  assert.equal(tip._hoverIntentTimer, null, 'Hover tooltip debounce must be suppressed during active scroll/drag');
  tip._scrollingUntilMs = 0;
  tip._isPointerDragging = false;

  const css = fs.readFileSync(path.join(ROOT, 'src/ui-shell/styles/gothicTheme.css'), 'utf8');
  assert.ok(css.includes('.pd-inv-scroll-list') && css.includes('contain: content'));
  assert.ok(css.includes('.pd-inv-item-card') && css.includes('content-visibility: auto'));

  const stageSrc = fs.readFileSync(path.join(ROOT, 'src/render-stage/stageBridge.ts'), 'utf8');
  const auraSlice = stageSrc.slice(stageSrc.indexOf('drawGroundRelicAurasLayer('), stageSrc.indexOf('drawGroundRelicAurasLayer(') + 1600);
  assert.ok(!auraSlice.includes('getHeroAggregatedStats(') && !auraSlice.includes('getMercAggregatedStats('));
  assert.ok(stageSrc.includes('sorc.prog >= 0.08'));
}

function verifyManualSkillImmediatePreemptAndGraceBuffer(api) {
  const live = new api.V4LiveRuntimeSession({ accountId: 'test_pioneer' });
  const w = live.getLiveWorld();
  assert.ok(w.enemies.length > 0 && w.enemies[0].life > 0);
  w.enemies[0].life = 500000;
  w.enemies[0].maxLife = 500000;
  const pm1A = live.registry.primaryMasteries.find((m) => m.masteryId === '1A');
  const qSkillId = pm1A.slots.Q.skillId;
  const qCost = pm1A.slots.Q.manaCost;

  const combat = {
    tick: 100,
    hero: { hp: 500, maxHp: 500, mana: 350, maxMana: 400 },
    enemies: [{ id: w.enemies[0].id, hp: 500000, maxHp: 500000 }],
    queuedManualSkill: null,
    manualSkillCds: {},
  };

  // Start a real engine auto-cast on non-Q by temporarily holding Q/T/U on cooldown for frame 0
  w.cooldownEndFrames[qSkillId] = w.frame + 50;
  w.cooldownEndFrames[pm1A.slots.T.skillId] = w.frame + 50;
  w.cooldownEndFrames[pm1A.slots.U.skillId] = w.frame + 50;
  api.stepCommittedActionV4(live, combat, {}, { level: 33 }, {}, {});
  assert.equal(w.activeAction?.slot, 'P', 'Engine must start an authentic multi-frame P auto-cast');
  assert.ok(w.activeAction.endFrame - w.frame >= 4);

  // Release Q cooldown, set mana affordable for raw Q cost while violating AI manaTacticalFloor
  w.cooldownEndFrames[qSkillId] = 0;
  w.hero.manaTacticalFloor = 180;
  combat.hero.mana = qCost + 10;
  assert.ok(combat.hero.mana - qCost < w.hero.manaTacticalFloor);

  api.armManualHeroSkillPreemptV43(combat, 'chain_light');
  assert.equal(combat.manualCastFlashFrames, 6);
  combat.tick += 1;
  api.stepCommittedActionV4(live, combat, {}, { level: 33 }, {}, {});
  assert.equal(w.activeAction?.slot, 'Q', 'Manual chain_light (Q) must immediately preempt mid-cast P on tick+1');
  assert.equal(combat.hero.skillKind, 'chain_light');
  assert.equal(combat.queuedManualSkill, null);

  // Cooldown boundary anti-drop grace buffer: 3 frames left on Q cooldown while auto-cast P runs
  w.activeAction = null;
  combat.hero.mana = 350;
  w.cooldownEndFrames[qSkillId] = w.frame + 3;
  api.armManualHeroSkillPreemptV43(combat, 'chain_light');

  combat.tick += 1;
  api.stepCommittedActionV4(live, combat, {}, { level: 33 }, {}, {});
  assert.notEqual(w.activeAction?.slot, 'Q');
  assert.equal(combat.queuedManualSkill, 'chain_light', 'Grace buffer must retain manual skill with 2f cooldown left');

  combat.tick += 1;
  api.stepCommittedActionV4(live, combat, {}, { level: 33 }, {}, {});
  assert.notEqual(w.activeAction?.slot, 'Q');
  assert.equal(combat.queuedManualSkill, 'chain_light', 'Grace buffer must retain manual skill with 1f cooldown left');

  combat.tick += 1;
  api.stepCommittedActionV4(live, combat, {}, { level: 33 }, {}, {});
  assert.equal(w.activeAction?.slot, 'Q', 'Buffered manual skill must preempt P and fire on exact cooldown-ready frame');
  assert.equal(combat.hero.skillKind, 'chain_light');
  assert.equal(combat.queuedManualSkill, null);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-18-'));
  try {
    const api = buildTestBundle(tmp);
    const { adapter, gateway, hero1, coord1 } = await verifyDomainSharedVaultSplit(api);
    await verifyVaultCommitSpeedSyncAndRecovery(api, adapter, gateway, hero1, coord1);
    await verifyOnlineWaveCoalescerAndDrainBarrier(api);
    await verifyUiEvaluatorCacheAndHoverScrollLock(api, hero1);
    verifyManualSkillImmediatePreemptAndGraceBuffer(api);
    console.log('[PASS] v4.3.0.18 domain vault43 split, wave coalescer, 500-item evaluator cache & manual skill preemption verified.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[FAIL] test_v43_18_performance_vault_and_preempt:', err);
  process.exit(1);
});
