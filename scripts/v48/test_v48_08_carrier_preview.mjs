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
const preview = (s, snap, slot = 'Q') => m.previewCarrierActionV48(s.build, snap, slot, target);
const compare = (s, a, b) => m.compareCarrierLoadoutsV48(s.build, a, b).join('\n');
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
  m.commitHeroChosenSlotAction(w, slot, 'dummy', null, m.createFrameResourceLockTableV4(0), []);
  const act = w.activeAction;
  const hits = [];
  while (act.currentSegment < act.totalSegments) {
    assert.ok(w.frame < act.endFrame);
    const seg = act.currentSegment;
    m.stepFrameV4(w, { choose: () => null });
    if (act.currentSegment !== seg) hits.push(h.lastSegmentDirectHitV46.preMitByElement.reduce((a, b) => a + b, 0));
  }
  return { frames: act.endFrame - act.startFrame, hits, damage: 1e7 - w.enemies[0].life, dots: w.enemies[0].ailments };
}

// Independent L75 calculation: P/Q hard18 +1, U5 +1, str112/dex174, matched claws, one normal enemy.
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
    const normal = raw * common * 0.78 * 0.8;
    const hit = p.actions[i].segments[0];
    near(hit.normal, normal);
    near(hit.crit, normal * 1.5);
    near(hit.critChance, chance);
    expected.push(normal * (1 + chance * 0.5) * 0.8);
    near(hit.expected, expected[i]);
    near(hit.cloneExpected, expected[i] * cloneScale);
    const actual = fight(s, snap, 'P', 1, hand);
    assert.equal(actual.frames, frames);
    assert.equal(p.actions[i].frames, frames);
    near(actual.hits[0], normal);
    near(actual.dots.find(d => d.element === 'phys').unamplifiedBasePerSec, (14 + 1.4 * 75 + 1.8 * 19 + 0.24 * phys) * 1.09);
    near(q.actions[0].segments[i].normal, raw * common * 1.18 * (i ? 0.65 : 1));
  }
  const directDps = 25 * (expected[0] + expected[1]) / p.frames;
  near(p.damagePerSecond, directDps * (1 + cloneScale));
  assert.equal(q.actions.length, 1);
  assert.equal(q.frames, fight(s, snap, 'Q', 1).frames);
  near(m.measureLoadoutBenefitV41(s, snap).damagePerSecond, (p.damagePerSecond + q.damagePerSecond) * 0.78 / 0.8 * (1 + 24 * 0.002));
}
checkDual(dual, base);
assert.equal(p0.frames, 13);
assert.equal(q0.frames, 9);
for (const [i, slot] of ['mainHand', 'offHand'].entries()) {
  const s = structuredClone(dual);
  const snap = add(s, slot, local);
  const other = i ? 'mainHandCarrier' : 'offHandCarrier';
  assert.deepEqual(snap[other], base[other]);
  assert.deepEqual(preview(s, snap, 'P').actions[1 - i], p0.actions[1 - i]);
  assert.deepEqual(preview(s, snap).actions[0].segments[1 - i], q0.actions[0].segments[1 - i]);
  checkDual(s, snap);
}
const missed = add(structuredClone(dual), 'offHand', { localIasPct: 1 });
assert.deepEqual(m.measureLoadoutBenefitV41(dual, base), m.measureLoadoutBenefitV41(dual, missed));
assert.match(compare(dual, base, missed), /副手攻速未跨断点/);
const tree = m.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: dual.build, loadout: base.compilerLoadout, softSkills: base.softSkills }, snap: base });
assert.match(JSON.stringify(tree[0]), /税前范围.*主手.*副手.*交替周期 13F.*分身/);
assert.deepEqual({ dual, base }, original);

const summon = add(structuredClone(dual), 'helm', { summonDamageInc: 0.5, summonIasPct: 60, summonLifeInc: 0.5, constructCapBonus: 3 }, 'summon_whitelist');
assert.equal(summon.summonDamageInc - base.summonDamageInc, 0.5);
assert.deepEqual(m.measureLoadoutBenefitV41(dual, base), m.measureLoadoutBenefitV41(dual, summon));
assert.deepEqual(preview(dual, summon), q0);
assert.match(compare(dual, base, summon), /均不影响分身/);
assert.deepEqual(fight(dual, summon, 'Q', 460306), fight(dual, base, 'Q', 460306));
const amplified = structuredClone(dual);
add(amplified, 'offHand', local);
const stronger = add(amplified, 'helm', { shadowCloneDamageInc: 0.25, globalIncByElement: [0.6, 0.7, 0, 0, 0, 0] }, 'global_character');
const boosted = preview(amplified, stronger);
near(boosted.cloneExpected, boosted.expected * 2 * 0.456 * 1.41);
for (const snap of [base, stronger]) {
  const actual = fight(dual, snap, 'Q', 460306);
  const noClone = fight(dual, snap, 'Q', 460306, 'main', false);
  const input = actual.hits.reduce((a, b) => a + b, 0);
  near(noClone.damage, input * 0.8);
  near(actual.damage - noClone.damage, input * 0.8 * 2 * 0.456 * (1 + snap.v46Stats.shadowCloneDamageInc));
}

// Carrier absence is not an unarmed W fallback; crit capping stays per hand.
const unarmed = structuredClone(dual);
delete unarmed.equippedBySlot.mainHand;
delete unarmed.equippedBySlot.offHand;
const noWeapon = compile(unarmed);
assert.equal(preview(unarmed, noWeapon, 'P'), null);
assert.equal(preview(unarmed, noWeapon), null);
const capped = add(structuredClone(dual), 'offHand', { localCritChance: 2 });
const cappedQ = preview(dual, capped);
near(cappedQ.actions[0].segments[0].critChance, q0.actions[0].segments[0].critChance);
near(cappedQ.actions[0].segments[1].critChance, 0.8);
const offHit = cappedQ.actions[0].segments[1];
near(offHit.expected, (offHit.normal * 0.2 + offHit.crit * 0.8) * 0.8);

// R has one clone and its own kappa; the copied input is still taxed only once.
const right = structuredClone(dual);
right.build.branchChoice = 'R';
const rightSnap = compile(right);
const rightQ = preview(right, rightSnap);
const rightScale = (0.55 + 0.008 * 6) * 1.16;
near(rightQ.cloneExpected, rightQ.expected * rightScale);
const rightActual = fight(right, rightSnap, 'Q', 460306);
const rightDirect = fight(right, rightSnap, 'Q', 460306, 'main', false);
near(rightActual.damage - rightDirect.damage, rightDirect.damage * rightScale);

// Matched seeds, only the direct Q root and its clones; no marks, DoTs or extra actions.
function interval(label, samples, theory) {
  const n = samples.length;
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const half = 1.96 * Math.sqrt(samples.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1) / n);
  console.log(label, { n, mean, ci95: [mean - half, mean + half], theory });
  assert.ok(Math.abs(mean - theory) <= half);
}
// The first 1024 seeds had excess crits (before mean 7478.11, 95% [7430.60,7525.62], theory 7424.35).
// Keep that prefix and extend both arms to 4096, with identical target and seed pairing.
const paired = Array.from({ length: 4096 }, (_, i) => [base, stronger].map(snap => {
  const f = fight(dual, snap, 'Q', 460306 + i);
  return f.damage * 25 / f.frames;
}));
interval('6C-L Q before', paired.map(([x]) => x), q0.damagePerSecond);
interval('6C-L Q after', paired.map(([, y]) => y), boosted.damagePerSecond);
interval('6C-L Q paired delta', paired.map(([x, y]) => y - x), boosted.damagePerSecond - q0.damagePerSecond);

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
    assert.equal(q.actions[0].segments.length, n);
    assert.equal(q.frames, frames);
    assert.equal(actual.frames, frames);
    assert.equal(m.evaluatePrimarySpeedTrackV44(s.build, snap).currentFrames, frames);
    near(q.actions[0].segments[0].normal, normal);
    near(actual.hits[0], normal);
    near(q.expected, normal * n * 1.025 * (0.8 + snap.sourcePenetration[0] / 100));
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
const set = m.getThreePieceSetByIdV41('v41_set_8B_bloodmoon_claw');
for (const piece of set.pieces) {
  Object.assign(gear[piece.slot], { setId: set.setId, setPieceId: piece.setPieceId, catalogRefId: piece.catalogId });
}
const three = compile(feral);
assert.equal(three.activeSetCounts[set.setId], 3);
checkBody(1.18, 54, 28);
gear.belt = rare('8B').equippedBySlot.belt;
checkBody(1.18, 26);
assert.match(compare(feral, three, compile(feral)), /3→2 件/);

// The off-hand exception for kicks is bounded and separate from K's own speed and crit.
const kick = rare('6B');
const k0 = compile(kick);
const k1 = add(kick, 'offHand', local);
const qKick = preview(kick, k1);
near(qKick.actions[0].kickBonus, 0.18);
assert.equal(qKick.frames, preview(kick, k0).frames);
near(qKick.actions[0].segments[0].critChance, preview(kick, k0).actions[0].segments[0].critChance);
assert.match(compare(kick, k0, k1), /副手踢击补偿/);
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
assert.match(compare(warrior, dw, great), /双持 → 双手武器/);
assert.match(compare(warrior, great, guarded), /双手武器 → 武器盾牌/);
assert.match(compare(warrior, guarded, dw), /武器盾牌 → 双持/);
assert.match(compare(warrior, dw, guarded), /仅主手，副手局部词条无效/);
const primaryOnly = rare('4B');
primaryOnly.equippedBySlot.mainHand = warrior.equippedBySlot.mainHand;
primaryOnly.equippedBySlot.offHand = warrior.equippedBySlot.offHand;
const old = compile(primaryOnly);
assert.equal(old.offHandCarrier.actionBaseKind, 'W');
const withLocal = add(primaryOnly, 'offHand', local);
assert.deepEqual(preview(primaryOnly, old), preview(primaryOnly, withLocal));
assert.match(compare(primaryOnly, old, withLocal), /仅主手，副手局部词条无效/);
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
const reasons = compare(chain, enabled, disabled);
for (const text of [/破免/, /抗上限/, /触发不可支付/]) assert.match(reasons, text);
// Recreate the M01 C starter checkpoints without regenerating the reports.
for (const id of ['6C', '8B']) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  const checkpoint = progression(m, pm, 1, 1);
  const s = { ...rare(id), ...checkpoint, relicSatchel: { equippedRelics: [] }, mercEquippedBySlot: {} };
  const snap = compile(s);
  const p = preview(s, snap, 'P');
  assert.equal(p.cloneExpected, 0);
  assert.equal(preview(s, snap), null);
  assert.equal(p.frames, fight(s, snap, 'P', 1, 'main', false).frames);
  assert.equal(m.evaluatePrimarySpeedTrackV44(s.build, snap).currentFrames, p.frames);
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
