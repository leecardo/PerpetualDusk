#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Milestone M2 Acceptance Gate (`test:v41-m2`)
 * Verifies 24x5=120 Gems, Rare & 18 Unique Facet Jewels, 3x3 Relic Satchel (3/6/9),
 * 6 Elemental Sunder Relics, and Golden Vectors V4.1-M13..M17, M21..M22.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import {
  assertSatchelCapacityAndSunderCaps,
  assertSunderVectorsM17M22AndMagicMana,
  assertVectorsM13M15M16M21,
  mkM2Build,
  mkM2FormalItem,
} from './m2_sunder_and_vectors_assertions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildM2Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-m2-'));
  const entryTs = path.join(tmpDir, 'm2_entry.ts');
  const outMjs = path.join(tmpDir, 'm2_bundle.mjs');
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

function testGemTable120Rounding(mod) {
  const {
    auditGemsAndJewelsCatalogV41, ALL_24_GEMS_V41, SOCKET_HOST_CONTEXTS_V41,
    FORMAL_CATALOG_V41, scaleGemFloorMin1V41, scaleGemPctPointsV41,
    scaleGemDecimalRatioV41, scaleGemPerSecV41,
  } = mod;

  const audit = auditGemsAndJewelsCatalogV41();
  assert.equal(audit.ok, true, audit.errors.join('; '));
  assert.equal(audit.gemCount, 24);
  assert.equal(audit.hostCellCount, 120);
  assert.equal(audit.uniqueFacetCount, 18);

  let verifiedCells = 0;
  for (const g of ALL_24_GEMS_V41) {
    const r = g.scaleRatio;
    assert.equal(FORMAL_CATALOG_V41.getGemById(g.gemId), g);
    for (const ctx of SOCKET_HOST_CONTEXTS_V41) {
      assert.ok(Object.isFrozen(g.byHost[ctx]));
      verifiedCells += 1;
    }
    if (g.color === 'ruby') {
      assert.equal(g.byHost.W_weapon.localFlat[1], scaleGemFloorMin1V41(22, r));
      assert.equal(g.byHost.S_caster.spellAddedFlat[1], scaleGemFloorMin1V41(18, r));
      assert.equal(g.byHost.A_armor_jewelry.flatMaxLife, scaleGemFloorMin1V41(65, r));
      assert.equal(g.byHost.A_armor_jewelry.resistances[1], scaleGemPctPointsV41(16, r));
    } else if (g.color === 'sapphire') {
      assert.equal(g.byHost.S_caster.manaRegenPerSec, scaleGemPerSecV41(2.4, r));
      assert.equal(g.byHost.B_shield.maxResBonus[2], scaleGemPctPointsV41(3, r));
    } else if (g.color === 'emerald') {
      assert.equal(g.byHost.A_armor_jewelry.permStats.dex, scaleGemFloorMin1V41(14, r));
      assert.equal(g.byHost.B_shield.localBlockBonus, scaleGemDecimalRatioV41(0.06, r));
    } else if (g.color === 'amethyst') {
      assert.equal(g.byHost.W_weapon.localEd, scaleGemDecimalRatioV41(0.28, r));
      assert.equal(g.byHost.A_armor_jewelry.commandPerm, scaleGemFloorMin1V41(12, r));
    } else if (g.color === 'bonestone') {
      assert.equal(g.byHost.S_caster.permStats.ene, scaleGemFloorMin1V41(10, r));
      assert.equal(g.byHost.A_armor_jewelry.flatArmor, scaleGemFloorMin1V41(75, r));
    }
  }
  assert.equal(verifiedCells, 120);
}

async function testVectorM14AndGemSynthesis(mod) {
  const { FORMAL_CATALOG_V41, compileLoadoutToBattleWorldV4, V41LiveSession, createFreshPioneerSessionV41 } = mod;
  const emptySatchel = { capacity: 9, unlockedCapacity: 3, equippedRelics: [] };
  const b4A = mkM2Build(60, { str: 30, dex: 30, vit: 30, ene: 30 }, '4A', 'c4_bloodsworn');
  const emSock = [{ kind: 'gem', gemId: 'gem_emerald_g4' }];

  const snapW = compileLoadoutToBattleWorldV4({
    build: b4A, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: {
      mainHand: mkM2FormalItem('m14_w', 'v41_base_01_broadsword_norm', { sockets: emSock }),
      offHand: mkM2FormalItem('m14_oh', 'v41_base_02_waraxe_norm', { sockets: [] }),
    },
  });
  assert.equal(snapW.mainHandCarrier.localFlat[4], 20);
  assert.equal(snapW.mainHandCarrier.localIasPct, 10);
  assert.equal(snapW.offHandCarrier.localFlat[4], 0);
  assert.equal(snapW.offHandCarrier.localIasPct, 0);

  const snapB = compileLoadoutToBattleWorldV4({
    build: b4A, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: {
      mainHand: mkM2FormalItem('m14_sw', 'v41_base_01_broadsword_norm', { sockets: [] }),
      offHand: mkM2FormalItem('m14_b', 'v41_base_19_shield_light_norm', { sockets: emSock }),
    },
  });
  assert.ok(Math.abs(snapB.offHandCarrier.blockChance - 0.34) < 1e-9);
  assert.equal(snapB.offHandCarrier.localIasPct, 10);

  const snapK = compileLoadoutToBattleWorldV4({
    build: b4A, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { boots: mkM2FormalItem('m14_k', 'v41_base_22_boot_light_norm', { sockets: emSock }) },
  });
  assert.equal(snapK.bootCarrier.localBootIasPct, 12);
  assert.equal(snapK.moveSpeedPct, 8);

  const snapA = compileLoadoutToBattleWorldV4({
    build: b4A, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { bodyArmor: mkM2FormalItem('m14_a', 'v41_base_26_body_armor_norm', { sockets: emSock }) },
  });
  assert.equal(snapA.heroWear.finalPermStats.dex, 10 + 30 + 14);
  assert.equal(snapA.uncappedResistances[4], 6 + 16);

  const sess0 = createFreshPioneerSessionV41({ accountId: 'm2_gem', domain: 'normal', slotId: 's1', heroName: '宝石匠', build: b4A });
  const live = new V41LiveSession({
    initialSession: { ...sess0, wallet: { ...sess0.wallet, gems: { gem_ruby_g1: 3, gem_ruby_g4: 3 } } },
    catalog: FORMAL_CATALOG_V41,
  });
  const rngBefore = { ...live.getSession().runtime.rng };
  assert.equal((await live.commitIntent({ kind: 'combine_gems_3to1_v41', expectedRev: 0, gemId: 'gem_ruby_g1' })).ok, true);
  assert.equal(live.getSession().wallet.gems.gem_ruby_g1, 0);
  assert.equal(live.getSession().wallet.gems.gem_ruby_g2, 1);
  assert.equal((await live.commitIntent({ kind: 'combine_gems_3to1_v41', expectedRev: 1, gemId: 'gem_ruby_g4' })).errorCode, 'GEM_ALREADY_MAX_GRADE');
  assert.deepEqual(live.getSession().runtime.rng, rngBefore);
}

function testRareJewelsRngAndHostAgnostic(mod) {
  const { createRngStreamsV4, rollRareJewelV41, compileLoadoutToBattleWorldV4, FORMAL_CATALOG_V41 } = mod;
  const initRng = createRngStreamsV4(0x77221100);
  let rng = initRng;
  let lastJewel = null;
  for (let i = 0; i < 50; i++) {
    const r = rollRareJewelV41({ rngStreams: rng, jewelUid: `rj_${i}`, itemLevel: 65 });
    rng = r.nextRng;
    lastJewel = r.jewel;
  }
  assert.equal(rng.combatHitAndCrit, initRng.combatHitAndCrit);
  assert.equal(rng.triggerAndProc, initRng.triggerAndProc);
  assert.equal(rng.encounterSpawn, initRng.encounterSpawn);
  assert.notEqual(rng.lootAndForge, initRng.lootAndForge);

  const b = mkM2Build(70);
  const emptySatchel = { capacity: 9, unlockedCapacity: 3, equippedRelics: [] };
  const inW = compileLoadoutToBattleWorldV4({
    build: b, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { mainHand: mkM2FormalItem('jw', 'v41_base_01_broadsword_norm', { sockets: [{ kind: 'jewel', jewel: lastJewel }] }) },
  });
  const inA = compileLoadoutToBattleWorldV4({
    build: b, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { ringLeft: mkM2FormalItem('ja', 'v41_base_30_ring_norm', { maxSockets: 1, sockets: [{ kind: 'jewel', jewel: lastJewel }] }) },
  });
  assert.deepEqual(inW.globalIncByElement, inA.globalIncByElement);
  assert.equal(inW.globalIasPct, inA.globalIasPct);
}

async function testUniqueFacetActiveDisabledBagAndMercIsolation(mod) {
  const {
    instantiateUniqueFacetJewelV41, FORMAL_CATALOG_V41, V41LiveSession,
    createFreshPioneerSessionV41, createSimulatedIdbHostV41, IndexedDbV41StorageAdapter,
  } = mod;
  const jf1 = instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'uid_facet_fire_1');
  const jf2 = instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'uid_facet_fire_2');
  const jfMerc = instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'uid_facet_fire_merc');

  const idbHost = createSimulatedIdbHostV41();
  const idbAdapter = new IndexedDbV41StorageAdapter(idbHost.createBackend());
  const gateway = {
    adapterKind: 'indexeddb',
    loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };

  const lowStrBuild = mkM2Build(70, { str: 0, dex: 30, vit: 30, ene: 30 });
  const baseSess = createFreshPioneerSessionV41({ accountId: 'm2_jf', domain: 'normal', slotId: 'slot_jf', heroName: '刻面师', build: lowStrBuild });
  const live = new V41LiveSession({
    initialSession: {
      ...baseSess,
      wallet: { ...baseSess.wallet, gold: 1000, jewels: [jf1, jf2, jfMerc] },
      inventory: [
        mkM2FormalItem('bag_ring', 'v41_base_30_ring_norm', { maxSockets: 1, sockets: [{ kind: 'empty' }] }),
        mkM2FormalItem('merc_helm', 'v41_base_24_helm_heavy_norm', { maxSockets: 2, sockets: [{ kind: 'empty' }] }),
      ],
      equippedBySlot: {
        ringLeft: mkM2FormalItem('eq_ringL', 'v41_base_30_ring_norm', { maxSockets: 1, sockets: [{ kind: 'empty' }] }),
        bodyArmor: mkM2FormalItem('eq_disabled_eli', 'v41_base_26_body_armor_eli', { tier: 'elite', maxSockets: 4, sockets: [{ kind: 'empty' }] }),
      },
    },
    catalog: FORMAL_CATALOG_V41,
    gateway,
  });
  assert.deepEqual(live.getCompiledLoadout().heroWear.disabledSlots, ['bodyArmor']);

  assert.equal((await live.commitIntent({ kind: 'socket_item_v41', expectedRev: 0, itemUid: 'eq_ringL', insert: { kind: 'jewel', jewelUid: 'uid_facet_fire_1' } })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'socket_item_v41', expectedRev: 1, itemUid: 'bag_ring', insert: { kind: 'jewel', jewelUid: 'uid_facet_fire_2' } })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', expectedRev: 2, itemUid: 'bag_ring', targetSlot: 'ringRight' })).errorCode, 'DUPLICATE_UNIQUE_FACET_FAMILY');

  assert.equal((await live.commitIntent({ kind: 'unsocket_clean_v41', expectedRev: 2, itemUid: 'bag_ring', goldCost: 25 })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'socket_item_v41', expectedRev: 3, itemUid: 'eq_disabled_eli', insert: { kind: 'jewel', jewelUid: 'uid_facet_fire_2' } })).errorCode, 'DUPLICATE_UNIQUE_FACET_FAMILY');

  assert.equal((await live.commitIntent({ kind: 'socket_item_v41', expectedRev: 3, itemUid: 'merc_helm', insert: { kind: 'jewel', jewelUid: 'uid_facet_fire_merc' } })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 4, itemUid: 'merc_helm', targetSlot: 'mercHelm' })).ok, true);

  const reloaded = new V41LiveSession({ initialSession: baseSess, catalog: FORMAL_CATALOG_V41, gateway });
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.equal(reloaded.getSession().wallet.jewels.length, 1);
}

async function main() {
  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

  const { tmpDir, outMjs } = buildM2Bundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    testGemTable120Rounding(mod);
    await testVectorM14AndGemSynthesis(mod);
    testRareJewelsRngAndHostAgnostic(mod);
    await testUniqueFacetActiveDisabledBagAndMercIsolation(mod);
    await assertVectorsM13M15M16M21(mod);
    await assertSatchelCapacityAndSunderCaps(mod);
    assertSunderVectorsM17M22AndMagicMana(mod);
    console.log(
      `[V4.1 M2 Gate GREEN] Hygiene (${hygiene.checkedFiles} files) + 24x5=120 Static Gems & 3->1 Synthesis + Rare & 18 Unique Facet Jewels (Active/Disabled Uniqueness & Merc Isolation) + 3x3 Relic Satchel (3/6/9) & 6 Sunder Relics + Golden Vectors V4.1-M13..M17, M21..M22 & Live Combat Wiring ALL PASSED.`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 M2 Gate FAILED]', err);
  process.exit(1);
});
