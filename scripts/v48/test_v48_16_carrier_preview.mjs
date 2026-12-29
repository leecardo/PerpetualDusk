import assert from 'node:assert/strict';
import { progression } from './progression.mjs';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const m = await loadBalanceCoreModule();
const catalog = m.FORMAL_CATALOG_V41;
const target = Array(6).fill(20);
const near = (x, y) => assert.ok(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)), `${x} != ${y}`);
function rare(id) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  return structuredClone(createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }).v41.getSession());
}
const compile = s => m.compileLoadoutToBattleWorldV4({ ...s, catalog });
{
  const s = rare('4A');
  s.build.secondary = { kind: 'dual_class', secondaryMasteryId: '6C', resonanceChoiceId: '6c_r_clone', transmutationChannels: [] };
  s.build.secondaryPoints = { r: 10, t: 0, inh: 0, k: 0 };
  const snap = { ...compile(s), weaponParryChance: 0 };
  const w = m.createInitialBattleWorldV4({ build: s.build, rng: m.createRngStreamsV4(17), enemies: [] });
  const passive = w.hero.weaponParryChance;
  assert.ok(passive > 0 && passive < 0.25, '6C passive only: ' + passive);
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  near(w.hero.weaponParryChance, passive);
  assert.equal(w.hero.parry4AWindowEndFrame ?? 0, 0);
  w.hero.parry4AWindowEndFrame = 50;
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  const active = w.hero.weaponParryChance;
  assert.ok(active > passive && active <= 0.5);
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  near(w.hero.weaponParryChance, active);
}
{
  const s = rare('4A');
  s.build.secondary = { kind: 'dual_class', secondaryMasteryId: '5B', resonanceChoiceId: '5b_r_bastion', transmutationChannels: [] };
  s.build.secondaryPoints = { r: 10, t: 0, inh: 0, k: 0 };
  const snap = compile(s);
  const w = m.createInitialBattleWorldV4({ build: s.build, rng: m.createRngStreamsV4(18), enemies: [] });
  assert.ok(w.hero.shieldBlockChance > 0);
  assert.notEqual(snap.offHandCarrier?.actionBaseKind, 'B');
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  near(w.hero.shieldBlockChance, 0);
}
const preview = (s, snap, slot = 'Q', shadowCloneCountOverride) => m.measureAnalyticalSlotCycleV48(s, snap, slot, {
  targetResOverride: target, shadowCloneCountOverride,
});
function add(s, slot, payload, scope = 'local') {
  s.equippedBySlot[slot].affixes.push({ affixId: 'probe', scope, tier: 1, reqLevel: 1, payload });
  return compile(s);
}
function fight(s, snap, slot, seed, hand = 'main', clones = true) {
  const w = m.createInitialBattleWorldV4({ build: s.build, rng: m.createRngStreamsV4(seed), enemies: [{
    id: 'dummy', life: 1e7, maxLife: 1e7, resistances: target, x: 1, y: 0, ailments: [], deathSettled: false,
  }] });
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  const h = w.hero;
  h.life = h.maxLife;
  h.mana = h.maxMana - h.reservedMana;
  h.activeHandToggle = hand;
  if (slot === 'Q') h.secondaryResource = h.secondaryResourceMax;
  if (clones && s.build.primaryMasteryId === '6C') h.shadowClonesV46 = { count: s.build.branchChoice === 'L' ? 2 : 1, endFrame: 250 };
  m.stepFrameV4(w, { choose: () => ({ slot, multiplier: 1 }) });
  const act = w.activeAction;
  assert.equal(act?.slot, slot);
  const hits = [];
  while (act.currentSegment < act.totalSegments) {
    assert.ok(w.frame < act.endFrame);
    const seg = act.currentSegment;
    m.stepFrameV4(w, { choose: () => null });
    if (act.currentSegment !== seg) hits.push(h.lastSegmentDirectHitV46.preMitByElement.reduce((a, b) => a + b, 0));
  }
  return { frames: act.endFrame - act.startFrame, hits, damage: 1e7 - w.enemies[0].life };
}

// Independent L75 calculation: P/Q hard18 +1, U5 +1, str109.6/dex159.2, matched claws, one normal enemy.
const dual = rare('6C');
const base = compile(dual);
const original = structuredClone({ dual, base });
const local = { localEd: 0.5, localFlat: [11, 2, 0, 0, 0, 0], localIasPct: 17, localCritChance: 0.125 };
const p0 = preview(dual, base, 'P');
const q0 = preview(dual, base);
const cloneScale = 2 * (0.42 + 0.006 * 6) * 1.16;
const common = 1.09 * 1.99 * (1 + (109.6 + 159.2) * 0.004);
near(base.mainHandCarrier.effectivePhys, 212.0872);
near(base.offHandCarrier.effectivePhys, 129);
function checkDual(s, snap) {
  const p = preview(s, snap, 'P');
  const q = preview(s, snap);
  const expected = [];
  for (const [i, hand] of ['main', 'off'].entries()) {
    const carrier = snap[`${hand}HandCarrier`];
    const phys = carrier.basePhys * (1 + carrier.localEd) + carrier.localFlat[0];
    const raw = phys + carrier.localFlat[1];
    const chance = 0.05 + carrier.localCritChance;
    const frames = 8 - [10, 25, 45, 75].filter(bp => 13.16 + carrier.localIasPct >= bp).length;
    const normal = raw * common * 0.78 * 0.96;
    const expectedCrit = 1 + chance * 0.5;
    expected.push(normal * expectedCrit * 0.8);
    const actual = fight(s, snap, 'P', 1, hand);
    assert.equal(actual.frames, frames);
    assert.equal(i ? p.fOff : p.fMain, frames);
    near(actual.hits[0], normal);
    near(i ? p.eOff : p.eMain, expected[i]);
    near(i ? q.eOff : q.eMain, raw * common * 1.18 * (i ? 0.65 : 1) * expectedCrit * 0.8);
  }
  assert.equal(p.alternatesHands, true);
  near(p.cycleDps, 25 * (expected[0] + expected[1]) / (p.fMain + p.fOff));
  assert.equal(q.alternatesHands, false);
  assert.equal(q.fMain, fight(s, snap, 'Q', 1).frames);
  near(q.cycleDps, 25 * (q.eMain + q.eOff) / q.fMain);
  // The separate 24% dual-ailment heuristic is a build rating, not direct hit or clone damage.
  for (const c of [p, q]) near(c.slotDps, c.cycleDps * (1 + cloneScale) * (1 + 24 * 0.002));
}
checkDual(dual, base);
assert.equal(p0.fMain + p0.fOff, 13);
assert.equal(q0.fMain, 9);
for (const slot of ['mainHand', 'offHand']) {
  const s = structuredClone(dual);
  const snap = add(s, slot, local);
  const other = slot === 'mainHand' ? 'offHandCarrier' : 'mainHandCarrier';
  assert.deepEqual(snap[other], base[other]);
  checkDual(s, snap);
}
const mixed = structuredClone(dual);
mixed.equippedBySlot.offHand.baseId = 'v41_base_05_dagger_exc';
const dagger = compile(mixed);
assert.equal(preview(dual, dagger, 'P').fMain, fight(mixed, dagger, 'P', 1).frames);
assert.equal(preview(dual, dagger, 'P').fMain, p0.fMain + 1);
const slow = structuredClone(dual);
const missed = add(slow, 'offHand', { localIasPct: 1 });
const evaluated = m.createEquipmentEvaluatorV41(dual)({ ...slow.equippedBySlot.offHand, itemUid: 'slow_off' });
assert.equal(evaluated.bestSlot, 'offHand');
assert.equal(evaluated.damageGainPct, 0);
assert.ok(evaluated.reasonsV48.some(r => r.code === 'sub_breakpoint_zero_frame_delta'));
assert.ok(evaluated.reasonsV48.some(r => r.messageZh.includes('65%')));
const below = add(structuredClone(dual), 'helm', { globalIasPct: 14.8 }, 'global_character');
const track = m.evaluatePrimarySpeedTrackV44(dual.build, below);
assert.equal(track.currentFrames, q0.fMain);
near(track.deltaToNextPct, 0.16);
assert.deepEqual(m.measureLoadoutBenefitV41(dual, base), m.measureLoadoutBenefitV41(dual, missed));
const capped = add(structuredClone(dual), 'offHand', { localCritChance: 2 });
near(preview(dual, capped).eOff, q0.eOff * 1.4 / 1.025);
near(preview(dual, capped).eMain, q0.eMain);
const unarmed = structuredClone(dual);
delete unarmed.equippedBySlot.mainHand;
delete unarmed.equippedBySlot.offHand;
for (const slot of ['P', 'Q']) assert.equal(preview(unarmed, compile(unarmed), slot), null);

const summon = add(structuredClone(dual), 'helm', { summonDamageInc: 0.5, summonIasPct: 60, summonLifeInc: 0.5, constructCapBonus: 3 }, 'summon_whitelist');
assert.equal(summon.summonDamageInc - base.summonDamageInc, 0.5);
assert.deepEqual(m.measureLoadoutBenefitV41(dual, base), m.measureLoadoutBenefitV41(dual, summon));
assert.deepEqual(preview(dual, summon), q0);
assert.deepEqual(fight(dual, summon, 'Q', 460306), fight(dual, base, 'Q', 460306));
const amplified = structuredClone(dual);
add(amplified, 'offHand', local);
const stronger = add(amplified, 'helm', { shadowCloneDamageInc: 0.25, globalIncByElement: [0.6, 0.7, 0, 0, 0, 0] }, 'global_character');
const boosted = preview(amplified, stronger);
const directAndClones = q => q.slotDps / (1 + 24 * 0.002);
near(directAndClones(boosted), boosted.cycleDps * (1 + 2 * 0.456 * 1.41));
for (const branchChoice of ['L', 'R']) {
  const s = { ...dual, build: { ...dual.build, branchChoice } };
  const scale = branchChoice === 'L' ? 2 * (0.42 + 0.006 * 6) : 0.55 + 0.008 * 6;
  for (const snap of [base, stronger]) {
    const actual = fight(s, snap, 'Q', 460306);
    const noClone = fight(s, snap, 'Q', 460306, 'main', false);
    near(noClone.damage, actual.hits.reduce((a, b) => a + b, 0) * 0.8);
    const multiplier = 1 + scale * (1 + snap.v46Stats.shadowCloneDamageInc);
    near(actual.damage, noClone.damage * multiplier);
    const q = preview(s, snap);
    near(directAndClones(q), q.cycleDps * multiplier);
    near(directAndClones(preview(s, snap, 'Q', 0)), q.cycleDps);
  }
}

// Matched seeds, only the direct Q root and its clones; no marks, DoTs or extra actions.
function interval(label, samples, theory) {
  const n = samples.length;
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const half = 1.96 * Math.sqrt(samples.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1) / n);
  console.log(label, { n, mean, ci95: [mean - half, mean + half], theory });
  assert.ok(Math.abs(mean - theory) <= half);
}
const paired = Array.from({ length: 4096 }, (_, i) => [base, stronger].map(snap => {
  const f = fight(dual, snap, 'Q', 460306 + i);
  return f.damage * 25 / f.frames;
}));
interval('6C-L Q before', paired.map(([x]) => x), directAndClones(q0));
interval('6C-L Q after', paired.map(([, y]) => y), directAndClones(boosted));
interval('6C-L Q paired delta', paired.map(([x, y]) => y - x), directAndClones(boosted) - directAndClones(q0));

// 8B uses the same C body even with neither a W claw nor an armor crown equipped.
const feral = rare('8B');
const gear = feral.equippedBySlot;
const claw = { ...gear.mainHand, baseId: 'v41_base_04_claw_exc', affixes: [] };
const crown = { ...gear.helm, affixes: [] };
delete gear.mainHand;
delete gear.helm;
function checkBody(scale, phys, fire = 0) {
  for (const branchChoice of ['L', 'R']) {
    const s = { ...feral, build: { ...feral.build, branchChoice } };
    const snap = compile(s);
    near(snap.clawBodyScale, scale);
    assert.deepEqual(snap.clawBodyFlat, [phys, fire, 0, 0, 0, 0]);
    const q = preview(s, snap);
    const wolf = branchChoice === 'L';
    const compressed = scale <= 0.6 ? scale : 0.6 + (scale - 0.6) / (1 + (scale - 0.6) * 1.4);
    const raw = (18 + 2.7 * 74) * (1 + compressed) + phys + fire;
    const mult = wolf ? 0.42 : 1.58 + Math.min(150, 0.16 * snap.liveArmor) / 180;
    const normal = raw * 1.45 * 1.09 * 1.99 * (1 + 6 * 0.028) * mult * (1 + 159.2 * 0.004);
    const n = wolf ? 4 : 1;
    const frames = (wolf ? 15 : 12) - [10, 25, 45].filter(bp => snap.globalIasPct >= bp).length;
    const actual = fight(s, snap, 'Q', 1);
    assert.equal(actual.hits.length, n);
    assert.equal(q.fMain, frames);
    assert.equal(actual.frames, frames);
    assert.equal(m.evaluatePrimarySpeedTrackV44(s.build, snap).currentFrames, frames);
    near(actual.hits[0], normal);
    const quake = wolf ? 0 : (20 + 75 * 1.85 + 19 * 3.2 + Math.min(120, 0.14 * snap.liveArmor)) * 1.15 * 1.09 * 0.78;
    const mitigation = 0.8 + snap.sourcePenetration[0] / 100;
    near(actual.damage, (normal * n + quake) * mitigation);
    near(q.eMain, (normal * n * 1.025 + quake) * mitigation);
  }
}
checkBody(0, 0);
const body = { clawBodyScale: 0.25, clawBodyFlat: [13, 0, 0, 0, 0, 0] };
gear.mainHand = claw;
add(feral, 'mainHand', body, 'claw_body_special');
checkBody(0.25, 13);
gear.helm = crown;
add(feral, 'helm', body, 'claw_body_special');
checkBody(0.72, 26);
delete gear.mainHand;
checkBody(0.47, 13);
gear.mainHand = claw;
const twoSources = compile(feral);
assert.deepEqual(preview(feral, twoSources), preview(feral, add(feral, 'mainHand', local)));
// C also supplies attack, dodge and parry proc bases; a W local roll cannot boost them.
for (const grantedTrigger of [
  m.getAffixFamilyByIdV41('v41_aff_grant_onhit_arc').buildPayload(75).grantedTrigger,
  m.getV48CatalogUpgradeEntry('v41_uniq_c6_shadowveil_garb').grantedTrigger,
  m.getV48CatalogUpgradeEntry('v41_uniq_c4_ragnarok_blade').grantedTrigger,
]) {
  const druid = structuredClone(feral);
  const procBase = add(druid, 'helm', { grantedTrigger }, 'global_character');
  const procLocal = add(druid, 'mainHand', local);
  const benefit = snap => m.measureLoadoutBenefitV41(druid, snap).damagePerSecond;
  assert.ok(benefit(procBase) > benefit(twoSources));
  near(benefit(procLocal), benefit(procBase));
}
const set = m.getThreePieceSetByIdV41('v41_set_8B_bloodmoon_claw');
for (const piece of set.pieces) {
  Object.assign(gear[piece.slot], { setId: set.setId, setPieceId: piece.setPieceId, catalogRefId: piece.catalogId });
}
const three = compile(feral);
assert.equal(three.activeSetCounts[set.setId], 3);
checkBody(1.18, 54, 28);
gear.belt = rare('8B').equippedBySlot.belt;
checkBody(1.18, 26);
assert.equal(compile(feral).activeSetCounts[set.setId], 2);

// The off-hand exception for kicks is bounded and separate from K's own speed and crit.
const kick = rare('6B');
const k0 = compile(kick);
const k1 = add(kick, 'offHand', local);
const qKick = preview(kick, k1);
const kickBonus = 1 + 0.06 + k0.offHandCarrier.localIasPct * 0.003 + k0.offHandCarrier.localEd * 0.08;
near(qKick.slotDps / preview(kick, k0).slotDps, 1.18 / kickBonus);
assert.equal(qKick.fMain, preview(kick, k0).fMain);
assert.equal(qKick.eMain, preview(kick, k0).eMain);
const warrior = rare('4A');
const sword = { ...warrior.equippedBySlot.mainHand, baseId: 'v41_base_06_greatsword_exc', itemUid: 'great' };
const shield = { ...warrior.equippedBySlot.offHand, baseId: 'v41_base_20_shield_round_exc', itemUid: 'shield' };
const dw = compile(warrior);
function swapped(item, slot) {
  const swap = m.simulateEquipmentSwapV41(warrior.equippedBySlot, item, slot, catalog, warrior.build);
  return compile({ ...warrior, equippedBySlot: swap.nextEquipped });
}
const great = swapped(sword, 'mainHand');
const guarded = swapped(shield, 'offHand');
assert.equal(great.offHandCarrier, null);
assert.equal(preview(warrior, dw, 'P').alternatesHands, true);
assert.equal(preview(warrior, great, 'P').alternatesHands, false);
assert.equal(preview(warrior, guarded, 'P').alternatesHands, false);
const single = compile({ ...warrior, equippedBySlot: { mainHand: warrior.equippedBySlot.mainHand } });
assert.equal(preview(warrior, single, 'P').alternatesHands, false);
const primaryOnly = rare('4B');
primaryOnly.equippedBySlot.mainHand = warrior.equippedBySlot.mainHand;
primaryOnly.equippedBySlot.offHand = warrior.equippedBySlot.offHand;
const old = compile(primaryOnly);
assert.equal(old.offHandCarrier.actionBaseKind, 'W');
const withLocal = add(primaryOnly, 'offHand', local);
assert.deepEqual(preview(primaryOnly, old), preview(primaryOnly, withLocal));
assert.deepEqual(m.measureLoadoutBenefitV41(primaryOnly, old), m.measureLoadoutBenefitV41(primaryOnly, withLocal));

// Independent stats → amulet → crown → claw; removal disables both downstream carriers.
const chain = rare('8B');
chain.build.allocatedAttributes.ene = 0;
chain.build.allocatedAttributes.dex = 0;
chain.equippedBySlot = { amulet: { ...gear.amulet, affixes: [] }, helm: { ...crown, affixes: [] }, mainHand: claw };
add(chain, 'helm', { ...body, permStats: { dex: 40 } }, 'global_character');
const enabled = add(chain, 'amulet', { permStats: { ene: 40 }, sunderElement: 'fire', maxResBonus: [0, 5, 0, 0, 0, 0] }, 'global_character');
assert.notEqual(enabled.mainHandCarrier, null);
chain.equippedBySlot.amulet.affixes = [];
const disabled = add(chain, 'amulet', { grantedTrigger: { effectId: 'probe', hook: 'on_effective_hit', allowedBases: ['C'], personalIcdFrames: 10,
  independentManaCost: 1e6, baseChance: 1, damageScalar: 100, element: 'light' } }, 'global_character');
assert.deepEqual([...disabled.heroWear.disabledSlots].sort(), ['helm', 'mainHand']);
assert.equal(disabled.clawBodyScale, 0);
assert.equal(disabled.clawBodyFlat[0], 0);
assert.equal(disabled.mainHandCarrier, null);
assert.equal(disabled.maxResCaps[1], enabled.maxResCaps[1] - 5);
assert.equal(enabled.sunderAuthorizedMask[1], true);
assert.equal(disabled.sunderAuthorizedMask[1], false);
const reasons = m.explainEquipmentComparisonV48({ session: chain, beforeSnap: enabled, afterSnap: disabled,
  targetSlot: 'amulet', displacedExtraSlot: null, unpayableTriggerIds: [], frameChanged: false, speedStatChanged: false });
assert.ok(reasons.some(r => r.code === 'chain_requirement_disabled'));

// Before Q and U unlock, both the comparison and live character use P and no clones.
for (const id of ['6C', '8B']) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  const s = { ...rare(id), ...progression(m, pm, 1, 1), relicSatchel: { equippedRelics: [] }, mercEquippedBySlot: {} };
  const snap = compile(s);
  const p = preview(s, snap, 'P');
  assert.deepEqual(p, preview(s, snap, 'P', 0));
  assert.equal(preview(s, snap), null);
  assert.equal(p.fMain, fight(s, snap, 'P', 1, 'main', false).frames);
  assert.equal(m.evaluatePrimarySpeedTrackV44(s.build, snap).currentFrames, p.fMain);
}

// Same candidate UID and affix count, different values must not reuse stale L3 results.
const item = structuredClone(dual.equippedBySlot.helm);
item.itemUid = 'probe_helm';
const inventory = () => m.evaluateInventoryItemL3V44({ session: dual, compilationKey: 't05', beforeSnap: base, item });
const l3 = inventory();
assert.equal(l3.wearable, true);
assert.equal(inventory().cacheHit, true);
item.affixes[0].payload.globalIasPct = 100;
const faster = inventory();
assert.equal(faster.cacheHit, false);
assert.ok(faster.exactPanel.afterFrames < l3.exactPanel.afterFrames);
assert.deepEqual({ dual, base }, original);
console.log('V4.8 T05: independent dual-hand, clone, wolf/bear, full-swap and immutability checks passed');
