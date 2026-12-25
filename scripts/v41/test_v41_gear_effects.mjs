import { withActionTestLoadout } from './action_test_loadout.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({ stdin: { resolveDir: process.cwd(), contents: `
  export * from './src/core-sim/index.ts';
  export * from './src/core-sim/v4/itemization/combatEffectsV41.ts';
  export * from './src/core-sim/v4/itemization/loadoutConservationV41.ts';
  export * from './src/core-sim/v4/runtime/frameCombatResolution.ts';
  export * from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts';
  export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts';
  export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
  export { Game } from './src/core-sim/state.ts';
  export { getMercAggregatedStats } from './src/core-sim/formulas/statsAndPierce.ts';
  export { V4LiveRuntimeSession } from './src/core-sim/v4/hostSession/v4LiveSession.ts';
` }, bundle: true, platform: 'node', format: 'cjs', write: false });
const module = {};
new Function('module', 'require', bundle.outputFiles[0].text)(module, createRequire(import.meta.url));
const m = module.exports;
const catalog = m.FORMAL_CATALOG_V41;
const hero = { level: 99, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] },
  secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 220, dex: 210, vit: 200, ene: 200 }, activeSlotReplacements: [] };
function compile(equippedBySlot, build = hero, mercEquippedBySlot = {}) {
  return m.compileLoadoutToBattleWorldV4({ build, equippedBySlot, mercEquippedBySlot, catalog,
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] } });
}
const item = (base, extra = {}) => ({ itemUid: base.baseId, baseId: base.baseId, tier: base.tier, rarity: 'normal',
  itemLevel: 99, maxSockets: base.maxSockets, sockets: [], affixes: [], ...extra });
const empty = compile({});
const consumers = ['格挡回血/未格挡', '建热/非热量', '散热/冷态', '触发扣蓝/主动', '持续伤害/直伤', '寒冷累积/非冰',
  '闪避恢复/概率', '毒跳/非毒', '飞行/攻速', '场与机关/直击', '魔力底线/无保留', '自燃/受击'];
const keys = Object.keys(m.EFFECT_LABELS_V41);
const rows = ['|来源|E01 字段|消费者正例/反例|卸装|', '|---|---|---|---|'];
function audit(name, payloads, snap) {
  const expected = m.readCombatEffectsV41({});
  for (const p of payloads) m.readCombatEffectsV41(p, expected);
  const fields = keys.filter(k => expected[k]);
  for (const k of keys) assert.ok(Math.abs(snap.combatEffects[k] - expected[k]) < 1e-8, `${name} ${k}: ${snap.combatEffects[k]} vs ${expected[k]}`);
  const w = { hero: { life: 50, maxLife: 100, maxMana: 100, reservedMana: 20 }, triggers: [] };
  m.syncEquipmentEffectsV41(w, snap);
  m.syncEquipmentEffectsV41(w, snap);
  assert.equal(w.triggers.length, snap.equipmentTriggers.length);
  assert.deepEqual(w.hero.combatEffects, expected);
  assert.equal(w.hero.manaTacticalFloor, Math.ceil(80 * Math.min(100, expected.manaTacticalFloorPct) / 100));
  assert.equal(w.hero.selfBurnEnabled, snap.selfBurnGranted);
  assert.equal(m.combatEffectLinesV41(expected).length, fields.length);
  m.syncEquipmentEffectsV41(w, empty);
  assert.deepEqual(w.hero.combatEffects, empty.combatEffects);
  assert.equal(w.hero.manaTacticalFloor, 0);
  assert.equal(w.hero.life, 50);
  assert.equal(w.triggers.length, 0);
  assert.equal(w.hero.selfBurnEnabled, false);
  rows.push(`|${name}|${fields.map(k => k + '=' + expected[k]).join('、') || '—'}|${fields.map(k => consumers[keys.indexOf(k)]).join('、') || '不涉及'}|回基线|`);
  return fields.length > 0;
}
let uniques = 0, sets = 0;
const entries = m.ALL_160_ENDGAME_CATALOG_ITEMS_V41;
function gear(d) {
  return item(catalog.getBaseById(d.baseId), { itemUid: d.catalogId, catalogRefId: d.catalogId, rarity: d.rarity,
    setId: d.setId, setPieceId: d.setPieceId, affixes: d.fixedAffixIds.map(affixId => {
      const f = m.getAffixFamilyByIdV41(affixId);
      return { affixId, scope: f.scope, tier: 3, reqLevel: 1, payload: f.buildPayload(f.tierRanges[2][0]) };
    }) });
}
for (const d of entries) {
  const base = catalog.getBaseById(d.baseId);
  const slot = base.allowedHeroSlots[0];
  const it = gear(d);
  const snap = compile({ [slot]: it }, { ...hero, primaryClassId: d.classId, primaryMasteryId: d.targetMasteries[0] });
  assert.ok(snap.heroWear.activeSlots.includes(slot), d.label);
  const itemPayloads = [base.implicitPayload, d.mechanismPayload, ...it.affixes.map(a => a.payload)].filter(Boolean);
  if (audit(`${d.label} (${d.catalogId})`, itemPayloads, snap) && d.rarity === 'unique') uniques++;
}
for (const s of m.ALL_18_THREE_PIECE_SETS_V41) {
  const build = { ...hero, primaryClassId: s.classId, primaryMasteryId: s.primaryMasteryId };
  const stages = [];
  for (const n of [0, 1, 2, 3, 2, 1, 0]) {
    const pieces = s.pieces.slice(0, n);
    const eq = Object.fromEntries(pieces.map(p => [p.slot, gear(entries.find(d => d.catalogId === p.catalogId))]));
    const snap = compile(eq, build);
    assert.equal(snap.heroWear.activeSlots.length, n, s.setId);
    if (stages[n]) assert.deepEqual(snap.combatEffects, stages[n]);
    else {
      stages[n] = snap.combatEffects;
      if (n < 2) continue;
      const payloads = [
        ...pieces.flatMap(p => {
          const it = eq[p.slot]; const b = catalog.getBaseById(p.baseId);
          return [b.implicitPayload, p.pieceMechanismPayload, ...it.affixes.map(a => a.payload)];
        }),
        s.twoPieceBonus,
        ...(n === 3 ? [s.threePieceBonus] : []),
      ].filter(Boolean);
      if (audit(`${s.setLabel} ×${n}`, payloads, snap) && n === 3) sets++;
      if (n === 3) {
        eq[pieces[2].slot].affixes.push({ affixId: 'disabled', reqLevel: 100, payload: {} });
        assert.deepEqual(compile(eq, build).combatEffects, stages[2], s.setId);
      }
    }
  }
}
assert.ok(uniques >= 48 && sets >= 16, `Unexpected combatEffects unique/set counts: ${uniques}/${sets}`);
const bases = m.ALL_90_ITEM_BASES_V41;
for (const [kind, defs] of [['gem', m.ALL_24_GEMS_V41], ['rune', m.ALL_24_RUNES_V41]]) {
  for (const d of defs) for (const [host, p] of Object.entries(d.byHost)) {
    if (!keys.some(k => p[k])) continue;
    const base = bases.find(b => b.socketHostContext === host && b.maxSockets);
    const id = kind + 'Id';
    audit(`${d[id]} / ${host}`, [p], compile({ [base.allowedHeroSlots[0]]: item(base, { sockets: [{ kind, [id]: d[id] }] }) }));
  }
}
for (const d of m.ALL_36_RUNEWORDS_V41) {
  const base = bases.find(b => d.allowedCategories.includes(b.category) && b.maxSockets >= d.sequence.length);
  const p = d.buildPayload(d.rollableRange.min);
  audit(d.runewordId, [p], compile({ [base.allowedHeroSlots[0]]: item(base, { activeRunewordId: d.runewordId, runewordPayload: p }) }));
}
for (const d of m.ALL_18_UNIQUE_FACET_JEWELS_V41) {
  const base = bases.find(b => b.maxSockets);
  audit(d.facetDefId, [d.payload], compile({ [base.allowedHeroSlots[0]]: item(base, { sockets: [{ kind: 'jewel', jewel: { ...d, jewelUid: d.facetDefId } }] }) }));
}
function world(mid, label) {
  const d = entries.find(e => e.label === label);
  const build = { ...hero, primaryMasteryId: mid, primaryClassId: entries.find(e => e.targetMasteries.includes(mid)).classId };
  const enemies = [{ id: 'target', x: 30, y: 0, life: 100000, maxLife: 100000, resistances: [0,0,0,0,0,0], ailments: [], deathSettled: false }];
  const w = m.createInitialBattleWorldV4({ build, rng: m.createRngStreamsV4(42), enemies, hasMercenaryRecruited: false });
  const snap = label ? compile({ [catalog.getBaseById(d.baseId).allowedHeroSlots[0]]: gear(d) }, build) : empty;
  m.syncEquipmentEffectsV41(w, withActionTestLoadout(snap, mid));
  return w;
}
function step(w, slot) {
  const effects = { hits: [] };
  m.stepFrameV4(w, { shellEffects: effects, choose: () => slot ? { slot, multiplier: 1 } : null });
  return effects.hits;
}
function dot(label, element) {
  const w = world('2B', label), e = w.enemies[0];
  e.ailments.push({ element, unamplifiedBasePerSec: 100, dotMultiplier: 1, remainingFrames: 50 });
  const effects = { hits: [] };
  while (e.ailments.length && w.frame < 55) { w.frame++; m.stepEnemyAilmentsV4(w, effects); }
  return [w.frame, effects.hits.length, Math.round(e.maxLife - e.life)];
}
assert.deepEqual(dot(null, 'poison'), [50, 10, 200]);
assert.deepEqual(dot('枯萎触须护手', 'poison'), [43, 10, 236]);
assert.deepEqual(dot('蝮蛇影袭短匕', 'poison'), [42, 10, 200]);
assert.deepEqual(dot('蝮蛇影袭短匕', 'fire'), [50, 10, 200]);
for (const label of [null, '双极调相星轨杖']) {
  const w = world('1B', label), e = w.enemies[0];
  m.accumulateChill(w, e, 0);
  assert.ok(!e.chillProgress);
  for (let n = 0; n < 4; n++) m.accumulateChill(w, e, 1);
  assert.equal(Boolean(e.chilledUntil), !!label);
  if (!label) m.accumulateChill(w, e, 1);
  assert.equal(e.chilledUntil, 25);
}
const shield = world('5B', '血荆棘苦修盾');
shield.hero.life = shield.hero.maxLife - 40;
m.resolveGearDefenseEventV41(shield, shield.enemies[0], 'on_shield_broken');
assert.equal(shield.hero.life, shield.hero.maxLife - 40);
m.resolveGearDefenseEventV41(shield, shield.enemies[0], 'on_block');
assert.equal(shield.hero.life, shield.hero.maxLife - 4);
m.resolveGearDefenseEventV41(shield, shield.enemies[0], 'on_block');
assert.equal(shield.hero.life, shield.hero.maxLife);
for (const label of [null, '流星破军武道靴']) {
  const w = world('6B', label);
  m.resolveGearDefenseEventV41(w, w.enemies[0], 'on_dodge');
  assert.equal(w.hero.dodgeReadyFrame, label ? 8 : 10);
}
function firstHit(label) {
  const w = world('7A', label);
  w.enemies[0].x = 16;
  step(w, 'P');
  const end = w.activeAction.endFrame;
  while (w.frame < 60 && w.enemies[0].life === 100000) step(w);
  assert.ok(w.frame < 60);
  return { arrival: w.frame, end };
}
const slow = firstHit(null);
for (const label of ['双子掠影连弩', '远星追猎指环', '星云坍缩指环']) {
  const fast = firstHit(label);
  assert.ok(fast.arrival < slow.arrival && fast.end === slow.end, label);
}
function pulse(label, kind) {
  const w = world('6A', label);
  w.persistentObjects.push({ kind, ownerId: 'hero', nextTickFrame: 1, endFrame: 30, terminationReason: null,
    pos: { x: 30, y: 0 }, radius: 3, basePulseScalar: 100, element: 'magic', remainingCharges: null, periodFrames: 10 });
  return step(w).find(h => h.source === 'pulse').damage;
}
for (const kind of ['field', 'sentry', 'mine', 'hammer']) {
  assert.ok(pulse('星云坍缩指环', kind) > pulse(null, kind), kind);
}
function heat(label, slot, initial) {
  const w = world('3A', label);
  w.hero.secondaryResource = initial;
  step(w, slot);
  return w.hero.secondaryResource;
}
assert.ok(heat('蚀日星环腰带', 'P', 0) > heat(null, 'P', 0));
assert.equal(heat('蚀日星环腰带', 'P', 99), 100);
assert.ok(heat('日冕天体仪', 'T', 60) < heat(null, 'T', 60));
function cool(label) {
  const w = world('3A', label);
  w.hero.secondaryResource = 1;
  while (w.hero.secondaryResource > 0 && w.frame < 100) step(w);
  return w.frame;
}
assert.ok(cool('日冕天体仪') < cool(null));
function activeCost(label) {
  const w = world('1A', label), start = w.hero.mana;
  step(w, 'Q');
  return start - w.hero.mana;
}
assert.ok(activeCost(null) > 0);
assert.equal(activeCost('远星追猎指环'), activeCost(null));
function burn(label) {
  const w = world('4B', label);
  w.hero.selfBurnEnabled = true;
  w.hero.selfBurnState = 'ACTIVE';
  for (let i = 0; i < 5; i++) step(w);
  return w.hero.maxLife - w.hero.life;
}
assert.ok(burn('灰烬圣徒苦修甲') < burn(null));
assert.equal(m.readCombatEffectsV41({ manaTacticalFloorPct: .15 }).manaTacticalFloorPct, 15);
const mp = { hero: { mana: 25, hp: 100 } };
m.applyV41HeroIncomingHitDefenseV4(mp, { v41_mana_shield_ratio: .75 }, 40, 20, false);
assert.deepEqual(mp.hero, { mana: 20, mp: 20, hp: 65 });
for (const hook of ['on_block', 'on_shield_broken', 'on_effective_hit', 'on_crit']) {
  const w = world('1A', '远星追猎指环'), e = w.enemies[0];
  w.hero.mana = 100;
  const proc = { triggerId: 'hero:test', ownerId: 'hero', hook, allowedBases: [], maxDepth: 2, independentManaCost: 50,
    personalIcdFrames: 10, baseChance: 1, damageScalar: 20, element: 'light' };
  w.triggers = [proc];
  const fire = () => hook === 'on_block' || hook === 'on_shield_broken' ? m.resolveGearDefenseEventV41(w, e, hook)
    : m.drainTriggerQueueV4(w, [{ frame: w.frame, rootId: 'test', hook, originKind: 'direct_action', tags: [], depth: 0,
      ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: e.id }]);
  w.hero.manaTacticalFloor = 60;
  fire();
  assert.equal(e.life, e.maxLife);
  w.hero.manaTacticalFloor = 20;
  fire();
  assert.equal(w.hero.mana, 59);
  assert.ok(e.life < e.maxLife);
  const after = e.life;
  m.syncEquipmentEffectsV41(w, empty);
  m.syncEquipmentEffectsV41(w, { ...empty, equipmentTriggers: [proc] });
  fire();
  assert.equal(e.life, after);
  assert.equal(w.resourceLedger.length, 1);
  const [counter] = m.exportTriggerTelemetryV4(w.triggerBook);
  assert.equal(counter.actualExecuted, 1);
  assert.equal(counter.lossByInsufficientCost, 1);
}
const seed = m.createFreshPioneerSessionV41({ accountId: 'gear', domain: 'normal', slotId: 'gear', heroName: '复核', build: hero });
function stats(equippedBySlot, mercEquippedBySlot) {
  const sess = { ...seed, build: hero, equippedBySlot, mercEquippedBySlot };
  const snapshot = compile(equippedBySlot, hero, mercEquippedBySlot);
  m.registerActiveV41SessionForHostV4({ getSession: () => sess, getCatalog: () => catalog, getCompiledLoadout: () => snapshot });
  const st = {};
  m.overlayV41StatsOntoHeroAggregatedV4(st);
  return [st, m.getMercAggregatedStats()];
}
const armor = bases.find(b => b.category === 'body_armor' && b.allowedMercSlots?.includes('mercArmor'));
const hit = (st, attackElement) => m.incomingDamage({ atkDmg: 1000, lvl: 99, attackElement }, st);
function counterLoss(pair, i, attackElement) {
  const rngState = { rng: m.createRngStreamsV4(4206) };
  for (let n = 0; n < 64; n++) {
    const enemy = { id: 'target', hp: 1000, lvl: 99, totalF: 1, atkDmg: 1000, attackElement };
    const c = { rng: rngState.rng, enemies: [enemy], tick: n, belt: {}, hero: { hp: 10000, maxHp: 10000, mana: 100, maxMana: 100 },
      merc: { hp: i ? 10000 : 0, maxHp: 10000 } };
    m.stepEnemyCounterAndPotionsV4(c, {}, { gambitPreset: 'balanced' }, ...pair, c.enemies);
    rngState.rng = c.rng;
    const lost = 10000 - (i ? c.merc : c.hero).hp;
    if (lost) return lost; // Skip dodged hits and attacks on the other target.
  }
  assert.fail('No unblocked hit');
}
for (const [type, category] of Object.entries({ act1_rogue: 'bow', act2_desert: 'polearm', act3_ironwolf: 'wand', act5_barbarian: 'one_hand_sword' })) {
  m.Game.mercType = type;
  const weapon = item(bases.find(b => b.category === category && b.allowedMercSlots?.includes('mercWeapon')));
  const load = (payload, reqLevel = 1) => {
    const body = item(armor, { affixes: [{ affixId: 'control', reqLevel, payload }] });
    return stats({ bodyArmor: body }, { mercArmor: { ...body, itemUid: 'merc' }, mercWeapon: weapon });
  };
  const naked = stats({}, {}), base = load({}), disabled = load({ flatArmor: 5000 }, 100);
  const res = load({ resistances: [0, 100, 0, 0, 0, 0] });
  const cap = load({ resistances: [0, 100, 0, 0, 0, 0], maxResBonus: [0, 40, 0, 0, 0, 0] });
  const high = load({ flatArmor: 5000 }), dr = load({ physDrPct: .8 }), vuln = load({ physVuln: .25 });
  assert.equal(base[1].mercType, type);
  assert.notEqual(base[1].v41HitDamage, naked[1].v41HitDamage);
  for (const i of [0, 1]) {
    assert.equal(hit(naked[i], 'phys'), hit(disabled[i], 'phys'));
    assert.ok(hit(high[i], 'phys') < hit(base[i], 'phys'));
    assert.ok(hit(dr[i], 'phys') < hit(base[i], 'phys'));
    assert.ok(hit(vuln[i], 'phys') > hit(base[i], 'phys'));
    assert.equal(hit(res[i], 'cold'), hit(base[i], 'cold'));
    assert.equal(hit(high[i], 'fire'), hit(base[i], 'fire'));
    assert.equal(hit(res[i], 'fire'), 250);
    assert.equal(hit(cap[i], 'fire'), 50);
    for (const pair of [base, disabled, high, dr, vuln, res, cap]) {
      for (const element of ['phys', 'fire', 'cold']) assert.equal(counterLoss(pair, i, element), hit(pair[i], element));
    }
  }
  assert.equal(stats({}, {})[1].v41HitDamage, naked[1].v41HitDamage);
}
const live = new m.V4LiveRuntimeSession({ accountId: 'gear' });
const battle = live.getLiveWorld(), h = battle.hero;
h.life = 45;
h.mana = 30;
h.reservedMana = 20;
const rng = structuredClone(battle.rng);
const swap = (heroSlots, mercSlots) => {
  stats(heroSlots, mercSlots);
  live.syncLoadoutToLiveWorld();
  assert.deepEqual(battle.rng, rng);
  assert.deepEqual([h.life, h.mana], [45, 30]);
};
swap({}, {});
const baseline = [h.weaponMainPhys, h.shieldBlockChance, h.liveArmor, h.weaponParryChance, h.manaShieldRatio, h.selfBurnEnabled];
const equipped = { offHand: gear(entries.find(d => d.label === '血荆棘苦修盾')),
  mainHand: gear(entries.find(d => d.label === '蝮蛇影袭短匕')),
  bodyArmor: item(armor, { affixes: [{ affixId: 'swap', reqLevel: 1, payload: { grantedSelfBurn: true,
    manaTacticalFloorPct: 15, manaShieldRatio: .5, weaponParryChance: .2 } }] }) };
const aura = { mercArmor: item(armor, { affixes: [{ affixId: 'aura', reqLevel: 1, payload: { allyAuraAuthorized: true, flatArmor: 120 } }] }) };
for (let i = 0; i < 2; i++) {
  swap(equipped, {});
  const before = h.liveArmor;
  swap(JSON.parse(JSON.stringify(equipped)), aura);
  assert.equal(h.liveArmor, before + 120);
  assert.notEqual(h.weaponMainPhys, baseline[0]);
  assert.ok(h.shieldBlockChance > 0 && h.weaponParryChance > 0 && h.manaShieldRatio > 0 && h.selfBurnEnabled);
  assert.equal(h.manaTacticalFloor, Math.ceil((h.maxMana - 20) * .15));
  swap({}, {});
  assert.deepEqual([h.weaponMainPhys, h.shieldBlockChance, h.liveArmor, h.weaponParryChance, h.manaShieldRatio, h.selfBurnEnabled], baseline);
  assert.equal(h.selfBurnState, 'INACTIVE');
  assert.equal(h.manaTacticalFloor, 0);
}
m.registerActiveV41SessionForHostV4(null);
const summary = `${rows.length - 2} loadouts; ${uniques}/88 uniques, ${sets}/18 sets with E01 effects`;
if (process.argv.includes('--table')) {
  console.log(`# v4.1.0.14 装备复核清单\n\n${summary}\n\n由 \`npm run -s test:v41-gear-effects -- --table\` 生成。逐行断言穿戴、同步、卸装；消费者列对应共享战斗对照，不代表逐件通关。— 表示不涉及 E01，并非没有其他效果。\n`);
  console.log(rows.join('\n'));
} else console.log(summary);
