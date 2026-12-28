#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const m = await loadBalanceCoreModule();
const extra = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../..', import.meta.url)),
    contents: `export { computeMasteryWeightedCompositeGainPctV48 } from './src/core-sim/v4/itemization/equipmentEvalV46Helpers.ts';
      export { measureLoadoutBenefitV41 } from './src/core-sim/v4/itemization/equipmentEvaluationV41.ts';
      export { applyCraftW04AddSocketsV41 } from './src/core-sim/v4/itemization/workshopForgeAndSocketsV41.ts';
      export { rollSingleRuneDropV42 } from './src/core-sim/v4/itemization/targetedLootResolverV42.ts';`,
  },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const ex = await import(`data:text/javascript;base64,${Buffer.from(extra.outputFiles[0].contents).toString('base64')}`);
const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '1A');
const s = createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, level: 82 }).v41.getSession();
const rolls = Array.from({ length: 100 }, (_, i) => m.waveRewardsV41(82, false, 1, i));
assert.equal(rolls.filter(r => r.rollEquipmentDrop).length, 20);
assert.equal(rolls.filter(r => r.rollMaterialDrop).length, 8);
assert.ok(rolls.some(r => r.rollEquipmentDrop && r.rollMaterialDrop));
function waves(isBoss) {
  const lootContextV42 = { sourceKind: 'expedition' };
  let rngStreams = m.createRngStreamsV4(4821), { lootProgress, grail } = s;
  const totals = { gear: 0, dust: 0, shards: 0, special: 0 };
  for (let i = 0; i < 10000; i++) {
    const r = m.waveRewardsForContextV42({ areaLevel: 82, isBoss, playersCount: 1, rollByte: i % 256, lootContextV42 });
    totals.dust += r.dustGain;
    totals.shards += r.shardGain;
    if (!r.rollEquipmentDrop) continue;
    const drop = m.rollExpeditionLootV41({ areaLevel: 82, difficulty: 'hell', magicFind: 150, isBossEncounter: isBoss,
      lootContextV42, rngStreams, lootProgress, grail, nextItemSequence: i + 1 });
    rngStreams = drop.nextRng;
    lootProgress = drop.nextLootProgress;
    grail = drop.nextGrail;
    totals.gear++;
    if (['unique', 'set'].includes(drop.item.rarity)) totals.special++;
  }
  return totals;
}
const boss = waves(true), trash = waves(false);
for (const key of ['gear', 'dust', 'shards']) assert.ok(boss[key] > trash[key], key);
assert.ok(trash.special > 0 && boss.special >= 1.5 * trash.special, JSON.stringify({ boss, trash }));
const rune = (sample01, highRuneMissCount) => ex.rollSingleRuneDropV42({ areaLevel: 82, sample01, highRuneMissCount, allowHighPity: true });
const ids = Array.from({ length: 10000 }, (_, i) => rune(i / 10000, 0).runeId);
const count = id => ids.filter(x => x === id).length;
assert.ok(count('R24') > 0 && count('R17') >= 3.5 * count('R24'));
const pity = rune(0, 44);
assert.match(pity.runeId, /^R(1[789]|2[0-4])$/);
assert.equal(pity.nextHighRuneMissCount, 0);
function mid(id, level) {
  const rw = m.getRunewordByIdV41(`v41_rw_${id}`);
  assert.equal(rw.reqLevel, level);
  return rw.buildPayload((rw.rollableRange.min + rw.rollableRange.max) / 2);
}
const oath = mid('a1_oath_edge', 14), steel = mid('a2_steel_tempo', 9);
assert.ok(oath.localEd > steel.localEd && oath.localFlat[0] > (steel.localFlat?.[0] ?? 0));
for (const rarity of ['rare', 'unique', 'set']) {
  const helm = { ...s.equippedBySlot.helm, rarity, sockets: [], affixes: [], remainingFp: 5 };
  const session = { ...s, equippedBySlot: { ...s.equippedBySlot, helm },
    wallet: { ...s.wallet, gold: 300, forgeShards: 10, worldstoneEmbers: 10, arcaneDust: 100 } };
  const itemUid = helm.itemUid;
  if (rarity === 'rare') {
    assert.equal(m.evaluateAltarItemCraftMatrixV44(session, itemUid).find(r => r.craftMode === 'W01').available, false);
    continue;
  }
  const q = m.evaluateStaticAltarQuoteV44({ session, itemUid, craftMode: 'W04', targetSockets: 1 });
  assert.ok(q.ok, JSON.stringify(q));
  assert.match(q.costSummaryZh, /60.*1.*1/);
  const { next } = ex.applyCraftW04AddSocketsV41(session, itemUid, 'deterministic_target', 1, m.FORMAL_CATALOG_V41);
  assert.deepEqual(next.wallet, { ...session.wallet, gold: 240, forgeShards: 9, worldstoneEmbers: 9 });
}
// WO-C: 7B & 1A shield damping + 1A zero spell-leech EHP + 2C projectile awk2CMult
assert.ok(ex.computeMasteryWeightedCompositeGainPctV48('7B', 100, 100, 100, 160, true) < ex.computeMasteryWeightedCompositeGainPctV48('7B', 100, 100, 100, 160, false));
assert.ok(ex.computeMasteryWeightedCompositeGainPctV48('1A', 100, 100, 100, 160, true) < ex.computeMasteryWeightedCompositeGainPctV48('5A', 100, 100, 100, 160, true));
const snapBase = m.compileLoadoutToBattleWorldV4({ ...s, catalog: m.FORMAL_CATALOG_V41 });
const snapLeech = { ...snapBase, lifeOnHit: snapBase.lifeOnHit + 80, lifeLeechPct: snapBase.lifeLeechPct + 12 };
assert.equal(ex.measureLoadoutBenefitV41(s, snapLeech).effectiveLife, ex.measureLoadoutBenefitV41(s, snapBase).effectiveLife);
const fcrSrc = readFileSync(new URL('../../src/core-sim/v4/runtime/frameCombatResolution.ts', import.meta.url), 'utf8');
assert.equal((fcrSrc.match(/awk2CMult/g) ?? []).length >= 4, true);

const ui = path => readFileSync(new URL(`../../src/ui-shell/${path}`, import.meta.url), 'utf8');
assert.match(ui('controllers/hudAndViewsController.ts'), /pd-kb-hint/);
const router = ui('controllers/eventRouter.ts');
assert.match(router, /data-slot-locked|dataset\.slotLocked/);
assert.match(router, /btnRefillBelt[\s\S]{0,600}(combat|battle|expedition)/i);
const decision = ui('controllers/v44InventoryDecisionUi.ts');
assert.match(decision, /lock[\s\S]{0,300}return/i);
assert.match(decision, /equip_merc/);
assert.match(decision, /—/);
assert.ok(ui('components/MobileTacticalDock.tsx').includes('max-h-[75dvh]'));
console.log('[PASS] test_v48_21 review remediation');
