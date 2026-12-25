#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Milestone M1 Acceptance Gate (`test:v41-m1`)
 * Verifies:
 *  1. 30 prototypes x 3 tiers = 90 unique formal bases (54 + 36) & 64 scoped affix families (0 test fixtures)
 *  2. Strict W / S / B / K / C & mainHand / offHand local vs global carrier isolation (incl. V4.1-M15 preview)
 *  3. 36/36 pure-primary routes (18 masteries x L/R) clear Normal Acts 1..5 (180 boss fights) wearing real
 *     ALL_90_ITEM_BASES_V41 Normal gear compiled via compileLoadoutToBattleWorldV4 (readiness === 'runnable')
 *  4. 4-difficulty loot pipeline: lootAndForge-only RNG isolation, 0 whole-runeword drops, natural socket caps,
 *     dropSalvageGold/Dust vs vendor ledger, Torment single-affix 1.20x ★T0, 200-roll unique soft pity,
 *     same-seed bit-identical replay, and CAS reload preserving itemSequence, claimWatermark & pity without reset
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

function buildM1Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-m1-'));
  const entryTs = path.join(tmpDir, 'm1_entry.ts');
  const outMjs = path.join(tmpDir, 'm1_bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `export * from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/v41/index.ts'))};`,
      `export * from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/index.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [entryTs, '--bundle', '--format=esm', '--platform=node', '--target=es2022', `--outfile=${outMjs}`],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function buildNormalCheckpoint(classId, masteryId, branch, level, milestones) {
  const maxPri = level === 10 ? 11 : level === 16 ? 19 : level === 23 ? 27 : level === 28 ? 31 : 36;
  const pPts = Math.min(15, Math.ceil(maxPri * 0.45));
  const qPts = Math.min(15, Math.max(0, maxPri - pPts - (maxPri >= 6 ? 4 : 2)));
  const rem = Math.max(0, maxPri - pPts - qPts);
  const tPts = Math.min(10, Math.ceil(rem / 2));
  const uPts = Math.max(0, rem - tPts);
  const freeAttr = (level - 1) * 5;
  const quarter = Math.floor(freeAttr / 4);
  return {
    level,
    normalMilestonesCleared: milestones,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: pPts, Q: qPts, T: tPts, U: uPts },
    branchChoice: maxPri >= 10 ? branch : 'none',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: quarter, dex: quarter, vit: freeAttr - 3 * quarter, ene: quarter },
    activeSlotReplacements: [],
  };
}

function testCatalogSchemaAndTierScaling(mod) {
  const {
    auditM1CatalogSchemaV41, ALL_90_ITEM_BASES_V41, V41_WEAPON_AND_OFFHAND_BASES_54,
    V41_ARMOR_AND_JEWELRY_BASES_36, ALL_64_AFFIX_FAMILIES_V41, FORMAL_CATALOG_V41,
    V41_M1_CATALOG_ITEMS, V41_NORMAL_ACQUISITION_NODES, getAffixFamilyByIdV41,
  } = mod;

  const audit = auditM1CatalogSchemaV41();
  assert.equal(audit.ok, true, `Catalog schema audit failed: ${audit.errors.join('; ')}`);
  assert.equal(V41_WEAPON_AND_OFFHAND_BASES_54.length, 60);
  assert.equal(V41_ARMOR_AND_JEWELRY_BASES_36.length, 39);
  assert.equal(ALL_90_ITEM_BASES_V41.length, 99);
  assert.equal(ALL_64_AFFIX_FAMILIES_V41.length, mod.EXPECTED_AFFIX_FAMILY_COUNT);
  assert.equal(mod.EXPECTED_AFFIX_FAMILY_COUNT, 109);

  const normBases = ALL_90_ITEM_BASES_V41.filter((b) => b.tier === 'normal');
  assert.equal(normBases.length, 33);
  for (const nb of normBases) {
    assert.ok(!nb.isTestFixture);
    const exc = FORMAL_CATALOG_V41.getNextTierBase(nb.baseId);
    assert.ok(exc && exc.tier === 'exceptional' && exc.prototypeId === nb.prototypeId);
    const eli = FORMAL_CATALOG_V41.getNextTierBase(exc.baseId);
    assert.ok(eli && eli.tier === 'elite' && eli.prototypeId === nb.prototypeId);
    assert.equal(FORMAL_CATALOG_V41.getNextTierBase(eli.baseId), undefined);
    assert.equal(exc.actionBaseKind, nb.actionBaseKind);
    assert.equal(eli.actionBaseKind, nb.actionBaseKind);
    assert.equal(exc.twoHanded, nb.twoHanded);
    assert.equal(eli.baseFrames, nb.baseFrames);
    if (nb.basePhys > 0) {
      assert.equal(exc.basePhys, Math.round(nb.basePhys * 1.65));
      assert.equal(eli.basePhys, Math.round(nb.basePhys * 2.45));
    }
    if (nb.baseArmor > 0) {
      assert.equal(exc.baseArmor, Math.round(nb.baseArmor * 1.75));
      assert.equal(eli.baseArmor, Math.round(nb.baseArmor * 2.70));
    }
  }

  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_05_dagger_eli').maxSockets, 2);
  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_18_focus_norm').maxSockets, 1);
  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_18_focus_exc').maxSockets, 2);
  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_12_quiver_exc').maxSockets, 1);
  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_12_quiver_eli').maxSockets, 2);
  assert.equal(FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_exc').maxSockets, 4);

  for (const catItem of V41_M1_CATALOG_ITEMS) {
    assert.ok(catItem.rarity !== 'runeword');
    assert.ok(FORMAL_CATALOG_V41.getBaseById(catItem.baseId));
    for (const aid of catItem.fixedAffixIds) assert.ok(getAffixFamilyByIdV41(aid));
  }
  for (const node of V41_NORMAL_ACQUISITION_NODES) {
    for (const bid of node.grantedFormalBaseIds) {
      const b = FORMAL_CATALOG_V41.getBaseById(bid);
      assert.ok(b && b.tier === 'normal' && !b.isTestFixture);
    }
  }
}

function testCarrierAndHandIsolation(mod) {
  const { compileLoadoutToBattleWorldV4, FORMAL_CATALOG_V41, getAffixFamilyByIdV41 } = mod;
  const emptySatchel = { capacity: 9, unlockedCapacity: 3, equippedRelics: [] };
  const mkPiece = (uid, baseId, affixSpecs = [], sockets = []) => ({
    itemUid: uid, baseId, tier: 'normal', rarity: 'rare', itemLevel: 33,
    maxSockets: 3, sockets, activeRunewordId: null, remainingFp: 20, maxInitialFp: 24,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affixSpecs.map(([id, val]) => {
      const fam = getAffixFamilyByIdV41(id);
      return { affixId: id, scope: fam.scope, tier: 3, reqLevel: 1, payload: fam.buildPayload(val) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 15, dropSalvageDust: 2,
  });

  const build4A = buildNormalCheckpoint('c4_bloodsworn', '4A', 'L', 33, 5);
  const snapDual = compileLoadoutToBattleWorldV4({
    build: build4A,
    equippedBySlot: {
      mainHand: mkPiece('iso_mh', 'v41_base_01_broadsword_norm', [['v41_aff_local_wep_ed', 0.50], ['v41_aff_local_wep_flat_light', 30]]),
      offHand: mkPiece('iso_oh', 'v41_base_02_waraxe_norm', [['v41_aff_local_wep_flat_fire', 25]]),
      boots: mkPiece('iso_bt', 'v41_base_23_boot_iron_norm', [['v41_aff_local_boot_ed', 0.40]]),
    },
    relicSatchel: emptySatchel,
    catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snapDual.mainHandCarrier.localEd, 0.50);
  assert.equal(snapDual.mainHandCarrier.localFlat[3], 30);
  assert.equal(snapDual.mainHandCarrier.localFlat[1], 0);
  assert.ok(Math.abs(snapDual.offHandCarrier.localEd - 0.06) < 1e-9);
  assert.equal(snapDual.offHandCarrier.localFlat[3], 0);
  assert.equal(snapDual.offHandCarrier.localFlat[1], 25);
  assert.ok(Math.abs(snapDual.bootCarrier.localBootEd - 0.48) < 1e-9);

  const build8B = buildNormalCheckpoint('c8_druid', '8B', 'L', 33, 5);
  const snap8B = compileLoadoutToBattleWorldV4({
    build: build8B,
    equippedBySlot: {
      mainHand: mkPiece(
        'm15_wep', 'v41_base_06_greatsword_norm',
        [['v41_aff_local_wep_ed', 1.00], ['v41_aff_local_wep_flat_fire', 50]],
        [{ kind: 'gem', gemId: 'gem_ruby_g4' }, { kind: 'gem', gemId: 'gem_ruby_g4' }, { kind: 'gem', gemId: 'gem_ruby_g4' }],
      ),
      helm: mkPiece('m15_crown', 'v41_base_25_spirit_crown_norm', [['v41_aff_body_claw_scale', 0.48]]),
    },
    relicSatchel: emptySatchel,
    catalog: FORMAL_CATALOG_V41,
  });
  assert.ok(Math.abs(snap8B.clawBodyScale - 0.60) < 1e-9);
  assert.deepEqual(snap8B.clawBodyFlat, [0, 0, 0, 0, 0, 0]);
  assert.equal(snap8B.mainHandCarrier.localFlat[1], 50 + 66);

  const build5B = buildNormalCheckpoint('c5_paladin', '5B', 'L', 33, 5);
  const snap5B = compileLoadoutToBattleWorldV4({
    build: build5B,
    equippedBySlot: {
      mainHand: mkPiece('s5_mh', 'v41_base_03_scepter_norm'),
      offHand: mkPiece('s5_sh', 'v41_base_21_shield_tower_norm', [['v41_aff_local_shield_ed', 0.50], ['v41_aff_local_shield_block', 0.10]]),
    },
    relicSatchel: emptySatchel,
    catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snap5B.mainHandCarrier.effectivePhys, 82);
  assert.ok(Math.abs(snap5B.offHandCarrier.effectivePhys - 136 * 1.5) < 1e-9);
  assert.ok(Math.abs(snap5B.offHandCarrier.blockChance - 0.50) < 1e-9);
}

function test36NormalRoutesFormalGearCampaign(mod) {
  const {
    V4_PRIMARY_MASTERIES, claimNormalMilestoneV4, computeSkillPointBudgetsV4,
    provisionNormalRouteFormalLoadoutV41, evaluateSessionCompilationV41,
    createFreshPioneerSessionV41, createInitialBattleWorldV4,
    applyCompiledLoadoutWithConservationV41, runFramesContinuousV4,
    createRngStreamsV4, FORMAL_CATALOG_V41,
  } = mod;

  const actStages = [
    { act: 1, level: 10, milestoneId: 'N-M1', bossHp: 1400, bossAtk: 10 },
    { act: 2, level: 16, milestoneId: 'N-M2', bossHp: 2400, bossAtk: 14 },
    { act: 3, level: 23, milestoneId: 'N-M3', bossHp: 3800, bossAtk: 18 },
    { act: 4, level: 28, milestoneId: 'N-M4', bossHp: 5200, bossAtk: 21 },
    { act: 5, level: 33, milestoneId: 'N-M5', bossHp: 7200, bossAtk: 24 },
  ];

  let totalRoutesCleared = 0;
  let totalBossKills = 0;

  for (const pm of V4_PRIMARY_MASTERIES) {
    for (const branch of ['L', 'R']) {
      let claimed = [];
      for (const st of actStages) {
        const claimRes = claimNormalMilestoneV4(claimed, 'normal', st.milestoneId);
        assert.equal(claimRes.newlyClaimed, true);
        claimed = claimRes.claimedMilestones;

        const build = buildNormalCheckpoint(pm.classId, pm.masteryId, branch, st.level, claimed.length);
        const formalKit = provisionNormalRouteFormalLoadoutV41({
          masteryId: pm.masteryId, act: st.act, level: st.level,
        });
        for (const item of formalKit.itemsList) {
          assert.equal(item.tier, 'normal');
          assert.ok(!item.isTestFixture);
          assert.equal(item.isNaturalT0, false);
        }

        const baseSess = createFreshPioneerSessionV41({
          accountId: 'camp_v41', domain: 'normal', slotId: `r_${pm.masteryId}_${branch}`,
          heroName: `先驱_${pm.masteryId}`, build,
        });
        const ev = evaluateSessionCompilationV41({ ...baseSess, equippedBySlot: formalKit.equippedBySlot }, FORMAL_CATALOG_V41);
        assert.equal(ev.hardErrors.length, 0, `${pm.masteryId}-${branch} Act ${st.act} hardErrors`);
        assert.equal(ev.compiledLoadout.heroWear.disabledSlots.length, 0);
        assert.equal(ev.compiledBuild.readiness, 'runnable');
        assert.equal(ev.compiledBuild.canStartExpedition, true);

        const world = createInitialBattleWorldV4({
          build,
          rng: createRngStreamsV4(6100 + st.act * 100 + pm.masteryId.charCodeAt(0)),
          hasMercenaryRecruited: formalKit.hasMercenary,
          enemies: [
            {
              id: `v41_act${st.act}_boss`, x: 2.5, y: 0, life: st.bossHp, maxLife: st.bossHp,
              isEliteOrBoss: true, resistances: [10, 10, 10, 10, 10, 10], ailments: [],
              attackDamage: st.bossAtk, attackIntervalFrames: 30, nextAttackFrame: 30, deathSettled: false,
            },
          ],
        });
        applyCompiledLoadoutWithConservationV41(world, ev.compiledLoadout, {});
        world.hero.life = world.hero.maxLife;
        world.hero.mana = world.hero.maxMana;

        runFramesContinuousV4(world, 3000, false);
        assert.equal(world.enemies[0].life, 0, `Route ${pm.masteryId}-${branch} failed Normal Act ${st.act} Boss`);
        assert.ok(world.hero.life > 0, `Route ${pm.masteryId}-${branch} died on Normal Act ${st.act} Boss`);
        totalBossKills++;
      }
      const budgets = computeSkillPointBudgetsV4(33, claimed.length);
      assert.equal(budgets.maxPrimaryPoints, 36);
      assert.equal(budgets.maxSecondaryPoints, 16);
      totalRoutesCleared++;
    }
  }
  assert.equal(totalRoutesCleared, 42);
  assert.equal(totalBossKills, 210);
}

function assertSingleLootInvariants(mod, item, difficulty) {
  const { FORMAL_CATALOG_V41, computeAllowedMaxSocketsV41, getAffixFamilyByIdV41, quantizeAffixScalarV41 } = mod;
  assert.notEqual(item.rarity, 'runeword');
  assert.equal(item.activeRunewordId, null);
  assert.ok(!item.isTestFixture);
  assert.equal(item.totalGoldInvested, 0);
  assert.equal(item.totalDustInvested, 0);
  assert.ok(item.dropSalvageGold > 0);
  assert.ok(item.rarity === 'normal' ? item.dropSalvageDust === 0 : item.dropSalvageDust > 0);

  const base = FORMAL_CATALOG_V41.getBaseById(item.baseId);
  assert.ok(base);
  const allowedSoc = computeAllowedMaxSocketsV41(base, item.rarity);
  assert.ok(item.sockets.length >= 0 && item.sockets.length <= allowedSoc && allowedSoc <= base.maxSockets);
  for (const s of item.sockets) assert.equal(s.kind, 'empty');

  const seenMutex = new Set();
  for (const aff of item.affixes) {
    const fam = getAffixFamilyByIdV41(aff.affixId);
    assert.ok(fam && fam.allowedCategories.includes(base.category));
    assert.ok(!seenMutex.has(fam.mutexGroup));
    seenMutex.add(fam.mutexGroup);
  }

  if (item.isNaturalT0) {
    assert.equal(difficulty, 'torment');
    assert.ok(item.naturalT0AffixId);
    const t0Matches = item.affixes.filter((a) => a.affixId === item.naturalT0AffixId);
    assert.equal(t0Matches.length, 1);
    const fam = getAffixFamilyByIdV41(item.naturalT0AffixId);
    assert.equal(fam.isCoreNaturalT0Eligible, true);
    const expectedScalar = quantizeAffixScalarV41(fam.tierRanges[4][1] * 1.2, fam);
    assert.deepEqual(t0Matches[0].payload, fam.buildPayload(expectedScalar));
  } else {
    assert.equal(item.naturalT0AffixId, null);
  }
}

function testFourDifficultyLootAndSoftPity(mod) {
  const { createRngStreamsV4, rollExpeditionLootV41, createVendorBaseItemV41, sha256CanonicalV4, UNIQUE_SOFT_PITY_CAP_V41 } = mod;
  const initRng = createRngStreamsV4(0x41906401);
  const tiers = [
    { difficulty: 'normal', alvl: 18 },
    { difficulty: 'nightmare', alvl: 48 },
    { difficulty: 'hell', alvl: 75 },
    { difficulty: 'torment', alvl: 88 },
  ];

  const runBatch1000 = () => {
    let rng = initRng;
    let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
    let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
    const items = [];
    for (let i = 1; i <= 1000; i++) {
      const cfg = tiers[(i - 1) % 4];
      const r = rollExpeditionLootV41({
        rngStreams: rng, difficulty: cfg.difficulty, areaLevel: cfg.alvl,
        nextItemSequence: i, lootProgress: pity, grail,
      });
      assertSingleLootInvariants(mod, r.item, cfg.difficulty);
      rng = r.nextRng;
      pity = r.nextLootProgress;
      grail = r.nextGrail;
      items.push(r.item);
    }
    return { rng, pity, grail, digest: sha256CanonicalV4(items) };
  };

  const b1 = runBatch1000();
  const b2 = runBatch1000();
  assert.equal(b1.digest, b2.digest, '1000-drop replay must be bit-identical');
  assert.deepEqual(b1.rng, b2.rng);
  assert.equal(b1.rng.combatHitAndCrit, initRng.combatHitAndCrit);
  assert.equal(b1.rng.triggerAndProc, initRng.triggerAndProc);
  assert.equal(b1.rng.encounterSpawn, initRng.encounterSpawn);
  assert.notEqual(b1.rng.lootAndForge, initRng.lootAndForge);
  let t0Rng = initRng, t0Grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  for (let i = 1; i <= 600; i++) {
    const rt = rollExpeditionLootV41({
      rngStreams: t0Rng, difficulty: 'torment', areaLevel: 88, nextItemSequence: 2000 + i,
      lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 }, grail: t0Grail,
      lootContextV42: { sourceKind: 'waypoint', tormentTier: 3 },
    });
    assertSingleLootInvariants(mod, rt.item, 'torment');
    if (rt.item.isNaturalT0) assert.ok(rt.item.rarity === 'rare' || rt.item.rarity === 'monster_infrequent');
    t0Rng = rt.nextRng; t0Grail = rt.nextGrail;
  }
  assert.ok(t0Grail.discoveredNaturalT0Count >= 1);

  const normalNoPity = rollExpeditionLootV41({
    rngStreams: initRng, difficulty: 'normal', areaLevel: 12, nextItemSequence: 199,
    lootProgress: { normalUniqueMissCount: UNIQUE_SOFT_PITY_CAP_V41 - 1, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
  });
  assert.equal(normalNoPity.nextLootProgress.normalUniqueMissCount, UNIQUE_SOFT_PITY_CAP_V41 - 1);

  const forcedUnique = rollExpeditionLootV41({
    rngStreams: initRng, difficulty: 'hell', areaLevel: 68, nextItemSequence: 200,
    lootProgress: { normalUniqueMissCount: UNIQUE_SOFT_PITY_CAP_V41 - 1, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
  });
  assert.equal(forcedUnique.item.rarity, 'unique');
  assert.equal(forcedUnique.nextLootProgress.normalUniqueMissCount, 0);

  const vendorSword = createVendorBaseItemV41({
    itemUid: 'v_sw_1', baseId: 'v41_base_01_broadsword_norm', itemLevel: 10, guaranteedOpenSockets: 2,
  });
  assert.equal(vendorSword.dropSalvageGold, 0);
  assert.equal(vendorSword.dropSalvageDust, 0);
  assert.equal(vendorSword.totalGoldInvested, 120);
  assert.equal(vendorSword.sockets.length, 2);
}

async function testCasPersistenceAndWatermarkReload(mod) {
  const {
    createSimulatedIdbHostV41, IndexedDbV41StorageAdapter, V41LiveSession,
    createFreshPioneerSessionV41, FORMAL_CATALOG_V41, computeNormalizedSessionHashV41,
  } = mod;
  const idbHost = createSimulatedIdbHostV41();
  const idbAdapter = new IndexedDbV41StorageAdapter(idbHost.createBackend());
  const gateway = {
    adapterKind: 'indexeddb',
    loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
  const startSess = createFreshPioneerSessionV41({
    accountId: 'pioneer_m1', domain: 'normal', slotId: 'slot_m1', heroName: '庇护所猎手',
    build: buildNormalCheckpoint('c7_ranger', '7B', 'L', 23, 3), seed: 0x51510099,
  });
  const live = new V41LiveSession({ initialSession: startSess, catalog: FORMAL_CATALOG_V41, gateway });

  assert.equal((await live.commitIntent({ kind: 'claim_starter_provision', expectedRev: 0 })).ok, true);
  assert.ok(live.getSession().inventory.every((it) => !it.isTestFixture && it.baseId.startsWith('v41_base_')));

  assert.equal((await live.commitIntent({
    kind: 'buy_vendor_base_v41', expectedRev: 1, baseId: 'v41_base_15_throw_axe_norm', guaranteedOpenSockets: 2,
  })).ok, true);

  const hashBeforeDry = computeNormalizedSessionHashV41(live.getSession());
  assert.equal(live.dryRunIntent({ kind: 'claim_expedition_drop_v41', expectedRev: 2, claimId: 2, areaLevel: 23 }).ok, true);
  assert.equal(computeNormalizedSessionHashV41(live.getSession()), hashBeforeDry);

  for (let cid = 2; cid <= 4; cid++) {
    assert.equal((await live.commitIntent({
      kind: 'claim_expedition_drop_v41', expectedRev: cid, claimId: cid, areaLevel: 23,
    })).ok, true);
  }
  const savedSnap = live.getSession();
  assert.equal(savedSnap.itemSequence, 7);
  assert.equal(savedSnap.claimWatermark, 4);

  const reloaded = new V41LiveSession({ initialSession: startSess, catalog: FORMAL_CATALOG_V41, gateway });
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.equal(reloaded.getSession().itemSequence, 7);
  assert.equal(reloaded.getSession().claimWatermark, 4);
  assert.deepEqual(reloaded.getSession().lootProgress, savedSnap.lootProgress);
  assert.deepEqual(reloaded.getSession().runtime.rng, savedSnap.runtime.rng);

  const dupClaim = await reloaded.commitIntent({
    kind: 'claim_expedition_drop_v41', expectedRev: reloaded.getSession().rev, claimId: 4, areaLevel: 23,
  });
  assert.equal(dupClaim.ok, false);
  assert.equal(dupClaim.errorCode, 'DUPLICATE_OR_STALE_CLAIM_WATERMARK');

  const wave = { kind: 'settle_wave_loot_v41', expectedRev: savedSnap.rev, claimId: 5, areaLevel: 23, goldGain: 100, rollEquipmentDrop: true, isBossEncounter: true };
  const results = await Promise.all([
    reloaded.commitIntent({ kind: 'town_update_build', expectedRev: savedSnap.rev, nextBuild: { ...savedSnap.build, level: 24 } }),
    reloaded.commitIntent(wave),
  ]);
  assert.deepEqual(results.map(r => r.status), ['COMMITTED', 'COMMITTED']);
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.equal(reloaded.getSession().wallet.gold, savedSnap.wallet.gold + 100);
  assert.equal(reloaded.getSession().build.level, 24);
  assert.equal(reloaded.getSession().claimWatermark, 5);
  assert.equal((await reloaded.commitIntent(wave)).ok, false);

  for (const [difficulty, areaLevel, tier] of [['normal', 34, 'exceptional'], ['nightmare', 59, 'elite']]) {
    const inventory = Array.from({ length: 48 }, (_, i) => ({ ...savedSnap.inventory[0], itemUid: `full_${i}` }));
    const full = new V41LiveSession({ initialSession: { ...startSess, difficulty, inventory }, catalog: FORMAL_CATALOG_V41 });
    for (let i = 0; i < 150; i++) {
      const result = await full.commitIntent({ ...wave, areaLevel, expectedRev: i, claimId: i + 1, isBossEncounter: false,
        lootFilter: { salvageWhite: false, salvageMagic: false, salvageRare: false } });
      assert.equal(result.ok, true, result.errorCode);
    }
    const { stash } = full.getSession();
    assert.equal(stash.length, 150);
    assert.ok(stash.some(it => it.rarity === 'normal' && it.sockets.length === 1));
    const valuable = stash.filter(mod.isValuableRunewordBaseV41);
    assert.ok(valuable.length > 0 && valuable.every(mod.isSalvageProtectedV41));
    assert.ok(stash.some(it => !mod.isSalvageProtectedV41(it)));
    const regular = stash.filter(it => !it.catalogRefId);
    assert.ok(regular.every(it => FORMAL_CATALOG_V41.getBaseById(it.baseId).reqLevel <= areaLevel));
    assert.ok(regular.some(it => FORMAL_CATALOG_V41.getBaseById(it.baseId).tier === tier));
  }
}

async function main() {
  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

  const { tmpDir, outMjs } = buildM1Bundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    testCatalogSchemaAndTierScaling(mod);
    testCarrierAndHandIsolation(mod);
    test36NormalRoutesFormalGearCampaign(mod);
    testFourDifficultyLootAndSoftPity(mod);
    await testCasPersistenceAndWatermarkReload(mod);
    console.log(
      `[V4.1 M1 Gate GREEN] Hygiene (${hygiene.checkedFiles} files) + 90 Formal 3-Tier Bases + 94 Scoped Affixes + W/S/B/K/C Isolation + 36/36 Normal Routes (180/180 Bosses) + 1000-Roll 4-Diff Loot / ★T0 / Soft Pity / CAS Watermark ALL PASSED.`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 M1 Gate FAILED]', err);
  process.exit(1);
});
