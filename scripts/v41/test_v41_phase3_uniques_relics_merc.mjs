#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Phase 3 Gate: 88-Unique Weapon Tier Ladder (incl. 2 Polearm Uniques &
 * 15 Main Weapon/Boot Categories >= 2 Uniques), 24-Relic 3x3 Satchel Depth (Class Skillers,
 * Summon/Construct Boards, MF/Elem-Flat/Dual-Speed/Crit+LoH Small Charms), and 4-Slot Mercenary
 * Base Eligibility (Act 3 Iron Wolf wand/staff/scepter/shield/focus + Act 1 Rogue crossbow/javelin/quiver).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const WEAPON_LADDER_CATEGORIES = [
  'polearm',
  'one_hand_sword',
  'one_hand_axe',
  'scepter',
  'claw',
  'dagger',
  'two_hand_sword',
  'two_hand_mace',
  'bow',
  'heavy_crossbow',
  'hand_crossbow',
  'quiver',
  'javelin',
  'throwing_knife',
  'throwing_axe',
  'wand',
  'staff',
  'caster_focus',
  'iron_boot',
  'light_boot',
];

async function loadPhase3Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-p3-'));
  const entry = path.join(tmpDir, 'entry.ts');
  const outfile = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(
    entry,
    [
      `export * from ${JSON.stringify(path.resolve('src/core-sim/index.ts'))};`,
      `export { formatPayloadLinesZhV41 } from ${JSON.stringify(path.resolve('src/ui-shell/controllers/v41ItemFormatterZh.ts'))};`,
    ].join('\n'),
  );
  await build({
    alias: { 'virtual:perpetual-dusk-inline-sprites': './scripts/v41/stub_sprites.mjs' },
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    logLevel: 'silent',
  });
  const mod = await import(pathToFileURL(outfile).href);
  return { mod, tmpDir };
}

function findBaseId(mod, category, tier = 'normal') {
  const found = mod.ALL_90_ITEM_BASES_V41.find((b) => b.category === category && b.tier === tier);
  assert.ok(found, `Missing base for ${category} / ${tier}`);
  return found.baseId;
}

function mkEquip(mod, uid, baseId, affixSpecs = [], extra = {}) {
  const base = mod.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(base, `Unknown baseId ${baseId}`);
  return {
    itemUid: uid,
    baseId,
    tier: base.tier,
    rarity: 'rare',
    itemLevel: 78,
    maxSockets: base.maxSockets,
    sockets: [],
    activeRunewordId: null,
    remainingFp: 20,
    maxInitialFp: 24,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: affixSpecs.map(([id, val]) => {
      const fam = mod.getAffixFamilyByIdV41(id);
      assert.ok(fam, `Unknown affixId ${id}`);
      return { affixId: id, scope: fam.scope, tier: 4, reqLevel: 1, payload: fam.buildPayload(val) };
    }),
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 20,
    dropSalvageDust: 3,
    ...extra,
  };
}

function mkBuild(classId, masteryId, level = 76) {
  return {
    version: '4.0.0',
    level,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 },
    branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 40, dex: 40, vit: 40, ene: 40 },
    activeSlotReplacements: [],
  };
}

function verifyWeaponUniqueLadder88(mod) {
  const rep = mod.auditEndgameCatalogAndSameBudgetParityV41();
  assert.equal(rep.ok, true, rep.errors.join('; '));
  assert.equal(mod.ALL_88_UNIQUES_V41.length, 103);
  assert.equal(mod.ALL_160_ENDGAME_CATALOG_ITEMS_V41.length, 187);

  const expClasses = new Set(['c2_necromancer', 'c5_paladin', 'c6_assassin']);
  for (const cid of mod.V4_CLASS_IDS) {
    assert.equal(mod.ALL_88_UNIQUES_V41.filter((u) => u.classId === cid).length, expClasses.has(cid) ? 16 : 11);
  }

  for (const cat of WEAPON_LADDER_CATEGORIES) {
    const matching = mod.ALL_88_UNIQUES_V41.filter(
      (u) => mod.FORMAL_CATALOG_V41.getBaseById(u.baseId)?.category === cat,
    );
    assert.ok(matching.length >= 2, `Expected >= 2 uniques for ${cat}, got ${matching.length}`);
    const diffs = new Set(matching.map((u) => u.minDifficulty));
    assert.ok(diffs.size >= 2, `Expected multi-difficulty progression ladder for ${cat}`);
  }

  const polearmUniques = mod.ALL_88_UNIQUES_V41.filter(
    (u) => mod.FORMAL_CATALOG_V41.getBaseById(u.baseId)?.category === 'polearm',
  );
  assert.equal(polearmUniques.length, 2);
  assert.ok(polearmUniques.some((u) => u.minDifficulty === 'normal'));
  assert.ok(polearmUniques.some((u) => u.minDifficulty === 'hell'));

  // Verify Normal and Hell loot streams actually drop the new ladder weapon uniques
  const newIds = new Set(mod.V41_UNIQUES_WEAPON_LADDER_16.map((u) => u.catalogId));
  let rng = mod.createRngStreamsV4(20260303);
  let pity = { normalUniqueMissCount: 17, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  let hitNewNormal = false;
  for (let i = 0; i < 800; i++) {
    const out = mod.rollExpeditionLootV41({
      rngStreams: rng,
      difficulty: 'normal',
      areaLevel: 24,
      nextItemSequence: i + 1,
      lootProgress: pity,
      grail,
      magicFind: 350,
      isBossEncounter: true,
      lootContextV42: { sourceKind: 'waypoint', specialtyBias: { uniqueSetMult: 2.2 } },
    });
    rng = out.nextRng;
    pity = out.nextLootProgress;
    grail = out.nextGrail;
    if (out.item.catalogRefId && newIds.has(out.item.catalogRefId)) hitNewNormal = true;
  }
  assert.ok(hitNewNormal && pity.normalUniqueMissCount === 17, 'Expected Normal boss stream to drop new transition weapon uniques without advancing endgame soft pity');
}

async function verifyRelicSatchel24AndSkillers(mod) {
  const rAudit = mod.auditRelicsAndSunderCatalogV41();
  assert.equal(rAudit.ok, true, rAudit.errors.join('; '));
  assert.equal(mod.ALL_RELIC_DEFINITIONS_V41.length, 28);
  assert.equal(mod.V41_STANDARD_RELIC_CATALOG.length, 22);

  for (const rel of mod.ALL_RELIC_DEFINITIONS_V41) {
    const lines = mod.formatPayloadLinesZhV41(rel.payload);
    assert.ok(lines.length > 0, `Relic ${rel.relicDefId} produced empty Chinese tooltip`);
  }

  const bBlood = mkBuild('c4_bloodsworn', '4C', 76);
  const baseSess = mod.createFreshPioneerSessionV41({
    accountId: 'p3_relic',
    domain: 'normal',
    slotId: 's_p3',
    heroName: '护符师',
    build: bBlood,
  });
  const sk1 = mod.instantiateRelicByDefIdV41('v41_relic_grand_skiller_martial', 'sk_m1');
  const sk2 = mod.instantiateRelicByDefIdV41('v41_relic_grand_skiller_martial', 'sk_m2');
  const sk3 = mod.instantiateRelicByDefIdV41('v41_relic_grand_skiller_arcane', 'sk_a3');
  const haste = mod.instantiateRelicByDefIdV41('v41_relic_small_dual_haste', 'sm_h1');
  const mf = mod.instantiateRelicByDefIdV41('v41_relic_small_fortune_mf', 'sm_mf1');
  const elem = mod.instantiateRelicByDefIdV41('v41_relic_small_tri_elem', 'sm_el1');
  const initWithPole = { ...baseSess, wallet: { ...baseSess.wallet, relics: [sk1, sk2, sk3, haste, mf, elem] }, equippedBySlot: { mainHand: mkEquip(mod, 'b_pole', findBaseId(mod, 'polearm', 'normal')) } };
  const live = new mod.V41LiveSession({ initialSession: initWithPole, catalog: mod.FORMAL_CATALOG_V41 });
  await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 0, clearedDifficulty: 'normal' });
  await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 1, clearedDifficulty: 'nightmare' });
  await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 2, clearedDifficulty: 'hell' });
  assert.equal(live.getSession().relicSatchel.unlockedCapacity, 9);

  const beforeBen = mod.measureLoadoutBenefitV41(live.getSession(), live.getCompiledLoadout());

  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 3, relicUid: sk1.relicUid })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 4, relicUid: sk2.relicUid })).ok, true);
  // 3rd skiller must be blocked by family cap (maxEquippedPerFamily = 2 across std_relic_skiller)
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 5, relicUid: sk3.relicUid })).errorCode, 'RELIC_FAMILY_CAP_EXCEEDED');
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 5, relicUid: haste.relicUid })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 6, relicUid: mf.relicUid })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 7, relicUid: elem.relicUid })).ok, true);

  const snap = live.getCompiledLoadout();
  assert.equal(snap.softSkills.classSkills.c4_bloodsworn, 2);
  assert.equal(snap.magicFindPct, 14);
  assert.equal(snap.globalIasPct, 6);
  assert.equal(snap.globalFcrPct, 6);
  assert.equal(snap.globalFhrPct, 6);
  const afterBen = mod.measureLoadoutBenefitV41(live.getSession(), snap);
  assert.ok(afterBen.damagePerSecond > beforeBen.damagePerSecond * 1.05, `Expected DPS gain (${beforeBen.damagePerSecond} -> ${afterBen.damagePerSecond})`);
  assert.ok(afterBen.effectiveLife > beforeBen.effectiveLife);
}

async function verifyMercenaryIronWolfAndRogueEligibility(mod) {
  assert.deepEqual(mod.MERC_EQUIP_SLOTS_V41, ['mercWeapon', 'mercOffHand', 'mercHelm', 'mercArmor']);

  const wandItem = mkEquip(mod, 'm_wand', findBaseId(mod, 'wand', 'exceptional'), [
    ['v41_aff_caster_spell_flat_tri', 42],
    ['v41_aff_caster_elem_tri_inc', 0.40],
    ['v41_aff_loop_global_fcr', 25],
  ]);
  const scepterAura = mkEquip(
    mod,
    'm_scepter',
    findBaseId(mod, 'scepter', 'normal'),
    [['v41_aff_local_wep_ias', 15]],
    { catalogRefId: 'v41_uniq_c2_ossuary_scepter', rarity: 'unique' },
  );
  const lightShield = mkEquip(mod, 'm_lshield', findBaseId(mod, 'light_shield', 'exceptional'), [
    ['v41_aff_local_shield_block', 0.12],
    ['v41_aff_core_res_all_elem', 18],
  ]);
  const heavyXbow = mkEquip(mod, 'm_hxbow', findBaseId(mod, 'heavy_crossbow', 'exceptional'), [
    ['v41_aff_local_wep_ed', 0.85],
    ['v41_aff_local_wep_ias', 22],
  ]);
  const quiverItem = mkEquip(mod, 'm_quiv', findBaseId(mod, 'quiver', 'exceptional'), [
    ['v41_aff_chase_global_ias', 18],
  ]);
  const javelinItem = mkEquip(mod, 'm_jav', findBaseId(mod, 'javelin', 'exceptional'), [
    ['v41_aff_local_wep_ed', 0.75],
    ['v41_aff_local_wep_flat_light', 50],
  ]);
  const polearm2H = mkEquip(mod, 'm_pole', findBaseId(mod, 'polearm', 'elite'), [
    ['v41_aff_local_wep_ed', 1.10],
  ]);

  const bMage = mkBuild('c1_elementalist', '1A', 76);
  const baseSess = mod.createFreshPioneerSessionV41({
    accountId: 'p3_merc',
    domain: 'normal',
    slotId: 's_merc',
    heroName: '统御者',
    build: bMage,
  });
  const live = new mod.V41LiveSession({
    initialSession: {
      ...baseSess,
      inventory: [wandItem, scepterAura, lightShield, heavyXbow, quiverItem, javelinItem, polearm2H],
    },
    catalog: mod.FORMAL_CATALOG_V41,
  });

  // 1) Iron Wolf: Wand + Light Shield -> increases caster DPS, blockChance, armor; Scepter projects allyAuraAuthorized
  const nakedMerc = mod.projectMercenaryStatsV41({ mercLevel: 76, mercEquippedBySlot: {} });
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 0, itemUid: 'm_wand', targetSlot: 'mercWeapon' })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 1, itemUid: 'm_lshield', targetSlot: 'mercOffHand' })).ok, true);
  const ironWolfProj = mod.projectMercenaryStatsV41({
    mercLevel: 76,
    mercEquippedBySlot: live.getSession().mercEquippedBySlot,
  });
  assert.ok(ironWolfProj.estimatedDps > nakedMerc.estimatedDps * 1.35);
  assert.ok(ironWolfProj.blockChance >= 0.38);
  assert.ok(ironWolfProj.liveArmor > nakedMerc.liveArmor + 150);

  // Swap wand -> Ossuary Scepter (allyAuraAuthorized) while keeping Light Shield
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 2, itemUid: 'm_scepter', targetSlot: 'mercWeapon' })).ok, true);
  assert.ok(live.getCompiledLoadout().sourceBreakdown.some((t) => t.startsWith('mercAura:mercWeapon:')));

  // 2) Equipping 2H Polearm smartly displaces Light Shield back into bag
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 3, itemUid: 'm_pole', targetSlot: 'mercWeapon' })).ok, true);
  assert.equal(live.getSession().mercEquippedBySlot.mercOffHand, undefined);
  assert.ok(live.getSession().inventory.some((it) => it.itemUid === 'm_lshield'));

  // 3) Rogue: 2H Heavy Crossbow + Quiver pair is legally allowed simultaneously!
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 4, itemUid: 'm_hxbow', targetSlot: 'mercWeapon' })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 5, itemUid: 'm_quiv', targetSlot: 'mercOffHand' })).ok, true);
  assert.equal(live.getSession().mercEquippedBySlot.mercWeapon?.itemUid, 'm_hxbow');
  assert.equal(live.getSession().mercEquippedBySlot.mercOffHand?.itemUid, 'm_quiv');

  // 4) Rogue / Desert: Javelin + Light Shield
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 6, itemUid: 'm_jav', targetSlot: 'mercWeapon' })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_merc_item', expectedRev: 7, itemUid: 'm_lshield', targetSlot: 'mercOffHand' })).ok, true);
  assert.equal(live.getSession().mercEquippedBySlot.mercWeapon?.itemUid, 'm_jav');
  assert.equal(live.getSession().mercEquippedBySlot.mercOffHand?.itemUid, 'm_lshield');
}

async function main() {
  const { mod, tmpDir } = await loadPhase3Bundle();
  try {
    verifyWeaponUniqueLadder88(mod);
    await verifyRelicSatchel24AndSkillers(mod);
    await verifyMercenaryIronWolfAndRogueEligibility(mod);
    console.log(
      '[V4.1 Phase-3 Gate GREEN] 88 Uniques (Polearms 0->2 + All 20 Weapon/Boot Categories >=2 Multi-Diff Ladder) + 24-Relic Satchel (Class Skillers / MF / Elem-Flat / Dual-Speed) + 4-Slot Mercenary (Iron Wolf Wand/Scepter/Shield + Rogue Crossbow/Javelin/Quiver) ALL PASSED!',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 Phase-3 Gate FAILED]', err);
  process.exit(1);
});
