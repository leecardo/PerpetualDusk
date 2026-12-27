import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertRejectedStarterSword } from './starter_smart_wear_assertions.mjs';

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
    if (pm.masteryId === '4A') {
      const score = assertRejectedStarterSword(m, session);
      const sword = session.inventory[0];
      const manual = m.planIntentV41(session, { kind: 'equip_hero_item', expectedRev: session.rev,
        itemUid: sword.itemUid, targetSlot: 'offHand' }, m.FORMAL_CATALOG_V41);
      assert.ok(manual.ok, manual.errorCode);
      const snap = manual.compiledLoadout;
      const before = m.previewCarrierActionV48(session.build, compiled.compiledLoadout, 'P');
      const after = m.previewCarrierActionV48(session.build, snap, 'P');
      assert.equal(after.actions.length, 2);
      assert.ok(after.damagePerSecond < before.damagePerSecond);
      console.log('4A starter single → dual direct DPS', before.damagePerSecond, after.damagePerSecond, score.damageGainPct);
      const w = m.createInitialBattleWorldV4({ build: session.build, rng: m.createRngStreamsV4(1), enemies: [{
        id: 'starter-dummy', x: 1, y: 0, life: 1e6, maxLife: 1e6, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false,
      }] });
      m.applyCompiledLoadoutWithConservationV41(w, snap, {});
      const hands = [];
      for (let i = 0; i < 2; i++) {
        m.commitHeroChosenSlotAction(w, 'P', 'starter-dummy', null, m.createFrameResourceLockTableV4(w.frame), []);
        const action = w.activeAction;
        hands.push(action.activeHand);
        while (action.currentSegment < action.totalSegments) m.stepFrameV4(w, { choose: () => null });
        while (w.activeAction) m.stepFrameV4(w, { choose: () => null });
      }
      assert.deepEqual(hands, ['main', 'off']);
      assert.ok(w.enemies[0].life < 1e6);
      assert.equal(manual.candidateSession.inventory.length, 0);
      assert.deepEqual(Object.values(manual.candidateSession.equippedBySlot).map(i => i.itemUid).sort(), granted.map(i => i.itemUid).sort());
    }
    if (pm.masteryId === '6B') assert.equal(compiled.compiledLoadout.mainHandCarrier.category, 'claw');
    assert.equal(session.inventory.length + Object.keys(session.equippedBySlot).length, granted.length, 'No lost/duplicated items');
    const full = { ...fresh, inventory: Array.from({ length: 48 }, (_, i) => ({ ...armor, itemUid: `full_${i}` })) };
    const rejected = m.planIntentV41(full, { kind: 'claim_starter_provision', expectedRev: 0 }, m.FORMAL_CATALOG_V41);
    assert.equal(rejected.errorCode, 'BAG_CAPACITY_FULL');
    assert.equal(full.heroMeta.starterProvisionClaimed, false);
  }
  console.log('PASS: all 18 starter routes, safe partial-loadout upgrades, required carriers, duplicate claim and full-bag rejection');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
