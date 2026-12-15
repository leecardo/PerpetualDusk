#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Milestone M3 Acceptance Gate (`test:v41-m3`)
 * Verifies:
 *  1. 24 Formal Runes (R01..R24 x 5 hosts) & Product-Segmented Zero-RNG Synthesis (W07)
 *  2. 36 All-Carrier Runewords aligned strictly to 01 socket caps, global (category, sequence) non-ambiguity,
 *     and guaranteed 2-socket R01..R08 Normal starter runeword path for every action base
 *  3. Golden Vector V4.1-M18 (R04+R09 on ① 2-soc gray, ② 3-soc gray, ③ 2-soc magic throwing axes + reload + W06 wipe)
 *  4. Golden Vectors V4.1-M19 & V4.1-M20 + W01..W10 state machine (0-gold W10 confirmDestroySocketed, W09 50/50)
 *  5. Full-Asset Positive Weight Vector v(.) & Psi(S) per-recipe local non-arbitrage + 1,000-round mixed craft audit
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import {
  assertPsiNonArbitrageAnd1000MixedCrafts,
  assertVectorM19AndZeroAffixCorruption,
  assertVectorM20AndForgeEdgeCases,
  mkM3Build,
  mkM3Item,
} from './m3_workshop_and_arbitrage_assertions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildM3Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-m3-'));
  const entryTs = path.join(tmpDir, 'm3_entry.ts');
  const outMjs = path.join(tmpDir, 'm3_bundle.mjs');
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

async function testRunes24AndSegmentedZeroRngSynthesis(mod) {
  const {
    ALL_24_RUNES_V41, V41_RUNE_UPGRADE_RECIPES, SOCKET_HOST_CONTEXTS_V41,
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41,
  } = mod;

  assert.equal(ALL_24_RUNES_V41.length, 24);
  assert.equal(V41_RUNE_UPGRADE_RECIPES.length, 23);
  for (const r of ALL_24_RUNES_V41) {
    assert.ok(!r.isTestFixture);
    assert.equal(FORMAL_CATALOG_V41.getRuneById(r.runeId), r);
    for (const ctx of SOCKET_HOST_CONTEXTS_V41) {
      assert.ok(Object.keys(r.byHost[ctx]).length > 0);
    }
  }

  // Verify product-segmented rules: R02..R08 (3 runes), R09..R16 (3 runes + G3), R17..R24 (2 runes + G4 + dust)
  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    const num = Number(rec.outputRuneId.slice(1));
    if (num <= 8) {
      assert.equal(rec.inputRuneCount, 3);
      assert.equal(rec.requiredGemId, null);
      assert.equal(rec.dustCost, 0);
    } else if (num <= 16) {
      assert.equal(rec.inputRuneCount, 3);
      assert.ok(rec.requiredGemId && rec.requiredGemId.endsWith('_g3'));
      assert.equal(rec.dustCost, 0);
    } else {
      assert.equal(rec.inputRuneCount, 2);
      assert.ok(rec.requiredGemId && rec.requiredGemId.endsWith('_g4'));
      assert.ok(rec.dustCost > 0);
    }
  }

  const sess0 = createFreshPioneerSessionV41({
    accountId: 'm3_rune', domain: 'normal', slotId: 'sr', heroName: '符文匠', build: mkM3Build(),
  });
  const live = new V41LiveSession({
    initialSession: {
      ...sess0,
      wallet: {
        ...sess0.wallet, arcaneDust: 50,
        runes: { R01: 3, R08: 3, R16: 2, R24: 3 },
        gems: { gem_ruby_g3: 1, gem_ruby_g4: 1 },
      },
    },
    catalog: FORMAL_CATALOG_V41,
  });
  const rngBefore = { ...live.getSession().runtime.rng };
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId: 'R01' } } })).errorCode, 'RUNE_DOWNGRADE_FORBIDDEN');
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId: 'R02' } } })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId: 'R09' } } })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 2, craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId: 'R17' } } })).ok, true);
  assert.equal(live.getSession().wallet.runes.R02, 1);
  assert.equal(live.getSession().wallet.runes.R09, 1);
  assert.equal(live.getSession().wallet.runes.R17, 1);
  assert.deepEqual(live.getSession().runtime.rng, rngBefore, 'W07 rune synthesis must draw 0 RNG');
}

function testRunewords36SocketCapAlignment(mod) {
  const { auditRunewordsMatrixV41, ALL_36_RUNEWORDS_V41, ALL_90_ITEM_BASES_V41 } = mod;
  const audit = auditRunewordsMatrixV41();
  assert.equal(audit.ok, true, audit.errors.join('; '));
  assert.equal(audit.runewordCount, 36);
  assert.ok(audit.normalStarterRunewordCount >= 7);

  // Spot check offhand caster_focus: 1 socket in normal, 2 sockets in exceptional/elite -> 2-soc focus runewords only match exc/eli
  const focusRws = ALL_36_RUNEWORDS_V41.filter((rw) => rw.allowedCategories.includes('caster_focus'));
  assert.ok(focusRws.length >= 2);
  for (const rw of focusRws) {
    assert.equal(rw.sequence.length, 2);
    const normFocus = ALL_90_ITEM_BASES_V41.find((b) => b.category === 'caster_focus' && b.tier === 'normal');
    const excFocus = ALL_90_ITEM_BASES_V41.find((b) => b.category === 'caster_focus' && b.tier === 'exceptional');
    assert.ok(normFocus.maxSockets < rw.sequence.length && excFocus.maxSockets >= rw.sequence.length);
  }

  // Spot check 3-socket boot / throwing / hand_xbow runewords: unlock strictly on elite tier (2/2/3 caps)
  for (const [cat, rwId] of [['iron_boot', 'v41_rw_f3_phoenix_greaves'], ['javelin', 'v41_rw_c4_thunder_sky'], ['hand_crossbow', 'v41_rw_b4_gemini_star']]) {
    const rw = ALL_36_RUNEWORDS_V41.find((x) => x.runewordId === rwId);
    assert.equal(rw.sequence.length, 3);
    const validTiers = ALL_90_ITEM_BASES_V41.filter((b) => b.category === cat && b.maxSockets >= 3).map((b) => b.tier);
    assert.deepEqual(validTiers, ['elite']);
  }
}

async function testGoldenVectorM18RunewordActivationReloadAndWipe(mod) {
  const {
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41,
    createSimulatedIdbHostV41, IndexedDbV41StorageAdapter,
  } = mod;

  const idbHost = createSimulatedIdbHostV41();
  const idbAdapter = new IndexedDbV41StorageAdapter(idbHost.createBackend());
  const gateway = {
    adapterKind: 'indexeddb',
    loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };

  const b7B = mkM3Build(65, { str: 40, dex: 60, vit: 40, ene: 20 }, '7B', 'c7_ranger');
  const baseSess = createFreshPioneerSessionV41({ accountId: 'm3_m18', domain: 'normal', slotId: 's_m18', heroName: '投斧手', build: b7B });

  const axe1Gray2Soc = mkM3Item('axe_1_gray2', 'v41_base_15_throw_axe_norm', {
    rarity: 'normal', maxSockets: 2, sockets: [{ kind: 'empty' }, { kind: 'empty' }],
  });
  const axe2Gray3Soc = mkM3Item('axe_2_gray3', 'v41_base_15_throw_axe_eli', {
    tier: 'elite', rarity: 'normal', maxSockets: 3, sockets: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'empty' }],
  });
  const axe3Magic2Soc = mkM3Item('axe_3_magic2', 'v41_base_15_throw_axe_norm', {
    rarity: 'magic', maxSockets: 2, sockets: [{ kind: 'empty' }, { kind: 'empty' }],
    affixes: [{ affixId: 'v41_aff_local_wep_ias', scope: 'local_weapon', tier: 1, reqLevel: 1, payload: { localIasPct: 11 } }],
  });

  const live = new V41LiveSession({
    initialSession: {
      ...baseSess,
      wallet: { ...baseSess.wallet, gold: 1000, runes: { R04: 3, R09: 3, R08: 1 } },
      equippedBySlot: { mainHand: axe1Gray2Soc },
      inventory: [axe2Gray3Soc, axe3Magic2Soc],
    },
    catalog: FORMAL_CATALOG_V41,
    gateway,
  });

  // Insert R04 then R09 into ①, ②, and ③
  for (const uid of ['axe_1_gray2', 'axe_2_gray3', 'axe_3_magic2']) {
    for (const rid of ['R04', 'R09']) {
      const rev = live.getSession().rev;
      assert.equal((await live.commitIntent({
        kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W05', itemUid: uid, insert: { kind: 'rune', runeId: rid } },
      })).ok, true);
    }
  }

  // Only ① promoted to runeword; ② (3-socket) and ③ (magic) only apply single-rune stats
  const eq1 = live.getSession().equippedBySlot.mainHand;
  const bag2 = live.getSession().inventory.find((x) => x.itemUid === 'axe_2_gray3');
  const bag3 = live.getSession().inventory.find((x) => x.itemUid === 'axe_3_magic2');
  assert.equal(eq1.rarity, 'runeword');
  assert.equal(eq1.activeRunewordId, 'v41_rw_c2_gale_return');
  assert.ok(eq1.runewordPayload && eq1.runewordPayload.localEd >= 0.45);
  assert.equal(bag2.rarity, 'normal');
  assert.equal(bag2.activeRunewordId, null);
  assert.equal(bag3.rarity, 'magic');
  assert.equal(bag3.activeRunewordId, null);

  // Single-rune R04 (+0.16 ED) + R09 (+12 flat phys) + base implicit (+0.08 ED) + runeword ED all active on ①
  const effPhysBeforeReload = live.getCompiledLoadout().mainHandCarrier.effectivePhys;
  const rngBeforeReload = { ...live.getSession().runtime.rng };

  const reloaded = new V41LiveSession({ initialSession: baseSess, catalog: FORMAL_CATALOG_V41, gateway });
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.deepEqual(reloaded.getSession().equippedBySlot.mainHand.runewordPayload, eq1.runewordPayload);
  assert.equal(reloaded.getCompiledLoadout().mainHandCarrier.effectivePhys, effPhysBeforeReload);
  assert.deepEqual(reloaded.getSession().runtime.rng, rngBeforeReload);

  // Execute W06 on ① (spends 120 gold + 1 R08): restores 2-empty-socket gray base, destroys R04 & R09, activeRunewordId = null
  const revW06 = reloaded.getSession().rev;
  assert.equal((await reloaded.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: revW06, craft: { craftId: 'W06', itemUid: 'axe_1_gray2' },
  })).ok, true);
  const wiped1 = reloaded.getSession().equippedBySlot.mainHand;
  assert.equal(wiped1.rarity, 'normal');
  assert.equal(wiped1.activeRunewordId, null);
  assert.equal(wiped1.runewordPayload, undefined);
  assert.deepEqual(wiped1.sockets, [{ kind: 'empty' }, { kind: 'empty' }]);
  assert.equal(reloaded.getSession().wallet.runes.R04, 0);
  assert.equal(reloaded.getSession().wallet.runes.R09, 0);
  assert.equal(reloaded.getSession().wallet.runes.R08, 0);
}

async function main() {
  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

  const { tmpDir, outMjs } = buildM3Bundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await testRunes24AndSegmentedZeroRngSynthesis(mod);
    testRunewords36SocketCapAlignment(mod);
    await testGoldenVectorM18RunewordActivationReloadAndWipe(mod);
    await assertVectorM19AndZeroAffixCorruption(mod);
    await assertVectorM20AndForgeEdgeCases(mod);
    await assertPsiNonArbitrageAnd1000MixedCrafts(mod);
    console.log(
      `[V4.1 M3 Gate GREEN] Hygiene (${hygiene.checkedFiles} files) + 24 Runes & Zero-RNG Segmented Synthesis + 36 Socket-Cap-Aligned Runewords + W01..W10 State Machine + Golden Vectors V4.1-M18..M20 + Full-Asset Psi(S) Audit & 1000-Round Mixed-Craft Non-Arbitrage ALL PASSED.`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 M3 Gate FAILED]', err);
  process.exit(1);
});
