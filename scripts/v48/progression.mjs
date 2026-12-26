import assert from 'node:assert/strict';

// Depth is the next encounter; only earlier bosses grant normal milestone points.
export const checkpoints = [[1, 1], [5, 2], [10, 2], [20, 8], [35, 14], [50, 8]];
const gear = { 5: ['normal'], 10: ['normal', 'magic'], 20: ['magic', 'rare'], 35: ['rare'], 50: ['rare'] };

export function progression(m, pm, level, depth) {
  const difficulty = level === 50 ? 'nightmare' : 'normal';
  const dag = m.generate15LayerDagV4(4801, difficulty);
  const path = [dag[0]];
  while (path.length <= depth) path.push(dag.find(n => n.nodeId === path.at(-1).nextNodeIds[0]));
  const node = path.pop();
  const normalMilestonesCleared = difficulty === 'nightmare' ? 5 : path.filter(n => n.type === 'boss').length;
  const { maxPrimaryPoints: points, freeAttributePoints } = m.computeSkillPointBudgetsV4(level, normalMilestonesCleared);
  const P = Math.min(25, Math.max(Math.min(2, points), Math.ceil(points * 0.6)));
  const Q = Math.min(25, points - P);
  const str = Math.floor(freeAttributePoints / 3);
  const build = { level, normalMilestonesCleared, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
    primaryPoints: { P, Q, T: points - P - Q, U: 0 }, branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str, dex: str, vit: freeAttributePoints - 2 * str, ene: 0 }, activeSlotReplacements: [] };
  let session = m.createFreshPioneerSessionV41({ accountId: 'bal_audit', domain: 'normal', slotId: `C_${pm.masteryId}`, heroName: '开荒', build });
  function apply(intent) {
    const result = m.planIntentV41(session, { ...intent, expectedRev: session.rev }, m.FORMAL_CATALOG_V41);
    assert.ok(result.ok, `${pm.masteryId}/${level}: ${result.errorCode}`);
    session = result.candidateSession;
  }
  if (level === 1) apply({ kind: 'claim_starter_provision' });
  else {
    let rngStreams = m.createRngStreamsV4(4801 + level);
    const inventory = [];
    let { lootProgress, grail } = session;
    for (let seq = 1; seq <= 320; seq++) {
      const drop = m.rollExpeditionLootV41({ difficulty, areaLevel: path.at(-1).lvl, nextItemSequence: seq, rngStreams, lootProgress, grail,
        heroClassId: pm.classId, heroPrimaryMasteryId: pm.masteryId, magicFind: 0 });
      rngStreams = drop.nextRng;
      lootProgress = drop.nextLootProgress;
      grail = drop.nextGrail;
      if (gear[level].includes(drop.item.rarity)) inventory.push(drop.item);
    }
    session = { ...session, difficulty, inventory };
  }
  for (let i = 0; i < 12; i++) {
    const evaluate = m.createEquipmentEvaluatorV41(session);
    const required = gear[level]?.[i];
    const pick = session.inventory.filter(item => !required || item.rarity === required)
      .map(item => ({ item, score: evaluate(item) }))
      .filter(x => x.score.upgrade && !session.equippedBySlot[x.score.bestSlot])
      .sort((a,b) => b.score.gain - a.score.gain)[0];
    if (!pick) break;
    apply({ kind: 'equip_hero_item', itemUid: pick.item.itemUid, targetSlot: pick.score.bestSlot });
  }
  const { compiledBuild, compiledLoadout } = m.evaluateSessionCompilationV41(session, m.FORMAL_CATALOG_V41);
  assert.equal(compiledBuild.readiness, 'runnable', `${pm.masteryId}/${level}: ${JSON.stringify(compiledBuild.diagnostics)}`);
  assert.deepEqual(compiledLoadout.heroWear.disabledSlots, []);
  if (level !== 1) assert.deepEqual(new Set(Object.values(session.equippedBySlot).map(item => item.rarity)), new Set(gear[level]));
  const branches = points < m.V4_POINT_BUDGET.branchUnlockHardPoints ? ['none'] : ['L', 'R'];
  return { build, equippedBySlot: session.equippedBySlot, difficulty, node, path, branches };
}
