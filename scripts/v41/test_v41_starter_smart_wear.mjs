import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-starter-'));
try {
  const outfile = path.join(tmp, 'core.mjs');
  await build({ stdin: { contents: `export * from './src/core-sim/v4/index.ts';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile });
  const m = await import(pathToFileURL(outfile));
  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const spec = { level: 1, normalMilestonesCleared: 0, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
      primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [] };
    const fresh = m.createFreshPioneerSessionV41({ accountId: 'starter', domain: 'normal', slotId: 's', heroName: 'starter', build: spec });
    const claim = m.planIntentV41(fresh, { kind: 'claim_starter_provision', expectedRev: 0 }, m.FORMAL_CATALOG_V41);
    assert.ok(claim.ok, pm.masteryId);
    let session = claim.candidateSession;
    const granted = session.inventory;
    assert.equal(m.planIntentV41(session, { kind: 'claim_starter_provision', expectedRev: 0 }, m.FORMAL_CATALOG_V41).errorCode, 'STARTER_ALREADY_CLAIMED');
    const armor = granted.find(i => m.FORMAL_CATALOG_V41.getBaseById(i.baseId).category === 'body_armor');
    assert.ok(m.createEquipmentEvaluatorV41(session)(armor).upgrade, `${pm.masteryId}: missing weapon must not block safe armor upgrades`);
    for (let guard = 0; guard < 12; guard++) {
      const evaluate = m.createEquipmentEvaluatorV41(session);
      const pick = session.inventory.map(item => ({ item, score: evaluate(item) })).filter(x => x.score.upgrade).sort((a, b) => b.score.gain - a.score.gain)[0];
      if (!pick) break;
      const result = m.planIntentV41(session, { kind: 'equip_hero_item', expectedRev: session.rev, itemUid: pick.item.itemUid, targetSlot: pick.score.bestSlot }, m.FORMAL_CATALOG_V41);
      assert.ok(result.ok, `${pm.masteryId}: ${result.errorCode}`);
      session = result.candidateSession;
    }
    const compiled = m.evaluateSessionCompilationV41(session, m.FORMAL_CATALOG_V41);
    assert.equal(compiled.compiledBuild.readiness, 'runnable', `${pm.masteryId}: ${JSON.stringify(compiled.compiledBuild.diagnostics)}`);
    assert.equal(compiled.compiledLoadout.heroWear.disabledSlots.length, 0);
    assert.ok(session.equippedBySlot.bodyArmor && session.equippedBySlot.boots, pm.masteryId);
    if (pm.masteryId === '7A') assert.equal(compiled.compiledLoadout.mainHandCarrier.category, 'bow');
    if (pm.masteryId === '7B') assert.equal(compiled.compiledLoadout.mainHandCarrier.category, 'javelin');
    if (pm.masteryId === '5B') assert.equal(compiled.compiledLoadout.offHandCarrier.actionBaseKind, 'B');
    if (pm.masteryId === '4A') assert.ok(session.equippedBySlot.mainHand && session.equippedBySlot.offHand);
    if (pm.masteryId === '6B') assert.equal(compiled.compiledLoadout.mainHandCarrier.category, 'claw');
    assert.equal(session.inventory.length + Object.keys(session.equippedBySlot).length, granted.length, 'No lost/duplicated items');
    const full = { ...fresh, inventory: Array.from({ length: 48 }, (_, i) => ({ ...armor, itemUid: `full_${i}` })) };
    const rejected = m.planIntentV41(full, { kind: 'claim_starter_provision', expectedRev: 0 }, m.FORMAL_CATALOG_V41);
    assert.equal(rejected.errorCode, 'BAG_CAPACITY_FULL');
    assert.equal(full.heroMeta.starterProvisionClaimed, false);
  }
  console.log('PASS: all 18 starter routes, safe partial-loadout upgrades, required carriers, duplicate claim and full-bag rejection');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
