/**
 * PerpetualDusk V4.1 · Milestone M2 Sunder Relics, Satchel 3/6/9 & Golden Vectors Assertions Helper
 * Covers V4.1-M13, M15, M16, M17, M21, M22, Magic Sunder -8% maxMana isolation & Live SimBattleWorldV4 wiring.
 */

import assert from 'node:assert/strict';

export function mkM2Build(level = 70, attrs = { str: 30, dex: 30, vit: 40, ene: 30 }, masteryId = '1A', classId = 'c1_elementalist') {
  return {
    level, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2A', transmutationChannels: [] },
    secondaryPoints: { r: 4, t: 4, inh: 5, k: 2 },
    allocatedAttributes: attrs, activeSlotReplacements: [],
  };
}

export function mkM2FormalItem(uid, baseId, opts = {}) {
  return {
    itemUid: uid, baseId, tier: opts.tier ?? 'normal', rarity: opts.rarity ?? 'rare',
    itemLevel: opts.itemLevel ?? 70, maxSockets: opts.maxSockets ?? 3,
    sockets: opts.sockets ?? [{ kind: 'empty' }], activeRunewordId: null,
    remainingFp: 20, maxInitialFp: 24, corrupted: Boolean(opts.corrupted),
    isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: opts.affixes ?? [], totalGoldInvested: 100, totalDustInvested: 0,
    dropSalvageGold: 0, dropSalvageDust: 0,
  };
}

export async function assertVectorsM13M15M16M21(mod) {
  const {
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41,
    compileLoadoutToBattleWorldV4, evaluateSkillPoolsV4, stepFrameV4,
  } = mod;

  const customBaseChest85 = { ...FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_norm'), baseId: 'm13_formal_chest85', reqStats: { str: 85 } };
  const customBaseShield98 = { ...FORMAL_CATALOG_V41.getBaseById('v41_base_21_shield_tower_norm'), baseId: 'm13_formal_sh98', reqStats: { str: 98 } };
  const catM13 = {
    ...FORMAL_CATALOG_V41,
    getBaseById: (id) => (id === 'm13_formal_chest85' ? customBaseChest85 : id === 'm13_formal_sh98' ? customBaseShield98 : FORMAL_CATALOG_V41.getBaseById(id)),
  };
  const b5B = mkM2Build(60, { str: 76, dex: 20, vit: 20, ene: 20 }, '5B', 'c5_paladin');
  const sM13 = createFreshPioneerSessionV41({ accountId: 'm13', domain: 'normal', slotId: 's_m13', heroName: '圣盾', build: b5B });
  const liveM13 = new V41LiveSession({
    initialSession: {
      ...sM13,
      wallet: { ...sM13.wallet, gold: 500, gems: { gem_amethyst_g4: 1 } },
      equippedBySlot: {
        bodyArmor: mkM2FormalItem('c85', 'm13_formal_chest85', { sockets: [{ kind: 'empty' }] }),
        offHand: mkM2FormalItem('sh98', 'm13_formal_sh98', {
          sockets: [],
          affixes: [{ affixId: 'v41_aff_core_perm_str', scope: 'global_character', tier: 2, reqLevel: 1, payload: { permStats: { str: 10 } } }],
        }),
      },
    },
    catalog: catM13,
  });
  assert.deepEqual(liveM13.getCompiledLoadout().heroWear.disabledSlots, ['offHand']);
  assert.equal((await liveM13.commitIntent({
    kind: 'socket_item_v41', expectedRev: 0, itemUid: 'c85', insert: { kind: 'gem', gemId: 'gem_amethyst_g4' },
  })).ok, true);
  assert.deepEqual(liveM13.getCompiledLoadout().heroWear.activeSlots, ['offHand', 'bodyArmor']);

  const unconfirmed = await liveM13.commitIntent({ kind: 'unsocket_clean_v41', expectedRev: 1, itemUid: 'c85', goldCost: 50 });
  assert.equal(unconfirmed.errorCode, 'CHANGE_WILL_DISABLE_EQUIPPED_ITEM');
  assert.equal((await liveM13.commitIntent({
    kind: 'unsocket_clean_v41', expectedRev: 1, itemUid: 'c85', goldCost: 50, confirmDisableRisk: true,
  })).ok, true);
  assert.equal(liveM13.getCompiledLoadout().heroWear.bySlot.offHand.missingStats.str, 12);
  assert.equal(liveM13.getSession().wallet.gems.gem_amethyst_g4, 1);

  assertVectorsM15AndM16( { FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41, compileLoadoutToBattleWorldV4, evaluateSkillPoolsV4, stepFrameV4 });
}

function assertVectorsM15AndM16(deps) {
  const { FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41, compileLoadoutToBattleWorldV4, evaluateSkillPoolsV4, stepFrameV4 } = deps;
  const b8B = mkM2Build(50, { str: 30, dex: 30, vit: 30, ene: 30 }, '8B', 'c8_druid');
  const emptySatchel = { capacity: 9, unlockedCapacity: 3, equippedRelics: [] };
  const crown60 = mkM2FormalItem('cr60', 'v41_base_25_spirit_crown_norm', {
    affixes: [{ affixId: 'v41_aff_body_claw_scale', scope: 'claw_body_special', tier: 3, reqLevel: 1, payload: { clawBodyScale: 0.48 } }],
  });
  const threeRubies = [{ kind: 'gem', gemId: 'gem_ruby_g4' }, { kind: 'gem', gemId: 'gem_ruby_g4' }, { kind: 'gem', gemId: 'gem_ruby_g4' }];
  const snap8BW = compileLoadoutToBattleWorldV4({
    build: b8B, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { helm: crown60, mainHand: mkM2FormalItem('w3r', 'v41_base_06_greatsword_norm', { sockets: threeRubies }) },
  });
  const snap8BS = compileLoadoutToBattleWorldV4({
    build: b8B, relicSatchel: emptySatchel, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: { helm: crown60, mainHand: mkM2FormalItem('s3r', 'v41_base_17_staff_norm', { sockets: threeRubies }) },
  });
  assert.ok(Math.abs(snap8BW.clawBodyScale - 0.60) < 1e-9);
  assert.deepEqual(snap8BW.clawBodyFlat, [0, 0, 0, 0, 0, 0]);
  assert.equal(snap8BS.spellAddedFlat[1], 54);
  assert.deepEqual(snap8BS.clawBodyFlat, [0, 0, 0, 0, 0, 0]);

  const buildA = { ...mkM2Build(80), primaryPoints: { P: 25, Q: 10, T: 0, U: 0 }, secondaryPoints: { r: 5, t: 6, inh: 1, k: 2 } };
  const buildB = { ...mkM2Build(80), primaryPoints: { P: 3, Q: 0, T: 0, U: 0 }, secondaryPoints: { r: 5, t: 6, inh: 0, k: 2 } };
  const poolA = evaluateSkillPoolsV4(buildA, { allSkills: 12 });
  const poolB = evaluateSkillPoolsV4(buildB, { allSkills: 12 });
  assert.deepEqual(poolA.effectiveSlotLevels, { P: 35, Q: 23, T: 13, U: 13 });
  assert.equal(poolA.awakeningUnlocked, true);
  assert.deepEqual(poolB.effectiveSlotLevels, { P: 16, Q: 13, T: 0, U: 0 });
  assert.equal(poolB.awakeningUnlocked, false);
  assert.deepEqual(poolA.effectiveSecondaryColumns, { r: 5, t: 6, k: 2 });
  assert.deepEqual(poolB.effectiveSecondaryColumns, { r: 5, t: 6, k: 0 });

  const sCasterBase = createFreshPioneerSessionV41({ accountId: 'm16_live', domain: 'normal', slotId: 's_live', heroName: '元素师', build: mkM2Build(40) });
  const liveNoSoft = new V41LiveSession({ initialSession: sCasterBase, catalog: FORMAL_CATALOG_V41 });
  const liveWithSoft = new V41LiveSession({
    initialSession: {
      ...sCasterBase,
      equippedBySlot: {
        amulet: mkM2FormalItem('amu_soft', 'v41_base_29_amulet_norm', {
          affixes: [{ affixId: 'v41_aff_soft_all_primary', scope: 'soft_skill_bonus', tier: 5, reqLevel: 1, payload: { allPrimarySkills: 6 } }],
        }),
      },
    },
    catalog: FORMAL_CATALOG_V41,
  });
  for (let i = 0; i < 20; i++) {
    stepFrameV4(liveNoSoft.getLiveWorld(), { emitStageProjection: false });
    stepFrameV4(liveWithSoft.getLiveWorld(), { emitStageProjection: false });
  }
  assert.ok(liveWithSoft.getLiveWorld().enemies[0].life < liveNoSoft.getLiveWorld().enemies[0].life);
}

export async function assertSatchelCapacityAndSunderCaps(mod) {
  const {
    auditRelicsAndSunderCatalogV41, instantiateSunderRelicV41, instantiateRelicByDefIdV41,
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41,
  } = mod;

  const rAudit = auditRelicsAndSunderCatalogV41();
  assert.equal(rAudit.ok, true, rAudit.errors.join('; '));

  const heroBuild = mkM2Build(75, { str: 40, dex: 40, vit: 40, ene: 40 });
  const initSess = createFreshPioneerSessionV41({ accountId: 'm2_rel', domain: 'normal', slotId: 's_rel', heroName: '破免者', build: heroBuild });
  const live = new V41LiveSession({ initialSession: initSess, catalog: FORMAL_CATALOG_V41 });

  assert.equal(live.getSession().relicSatchel.unlockedCapacity, 3);
  assert.equal((await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 0, clearedDifficulty: 'normal' })).ok, true);
  assert.equal(live.getSession().relicSatchel.unlockedCapacity, 3);

  const sFire1 = instantiateSunderRelicV41('fire', 'rel_sf_1');
  const sFireDup = instantiateSunderRelicV41('fire', 'rel_sf_dup');
  const sPhys = instantiateSunderRelicV41('phys', 'rel_sp_1');
  const sMagic = instantiateSunderRelicV41('magic', 'rel_sm_1');

  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 1, relic: sFire1 })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 2, relic: sPhys })).errorCode, 'SATCHEL_CAPACITY_EXCEEDED');

  assert.equal((await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 2, clearedDifficulty: 'nightmare' })).ok, true);
  assert.equal(live.getSession().relicSatchel.unlockedCapacity, 6);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 3, relic: sFireDup })).errorCode, 'RELIC_FAMILY_CAP_EXCEEDED');
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 3, relic: sPhys })).ok, true);

  assert.equal((await live.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 4, clearedDifficulty: 'hell' })).ok, true);
  assert.equal(live.getSession().relicSatchel.unlockedCapacity, 9);
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 5, relic: sMagic })).errorCode, 'SUNDER_RELIC_LIMIT_EXCEEDED');

  const std1 = instantiateRelicByDefIdV41('v41_relic_small_vitality', 'std_l1');
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: 5, relic: std1 })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'unequip_relic', expectedRev: 6, relicUid: 'std_l1' })).ok, true);
}

export function assertSunderVectorsM17M22AndMagicMana(mod) {
  const {
    instantiateSunderRelicV41, resolveEntityHitAgainstMonsterWithSunderV41,
    resolveIncomingPlayerHitWithLoadoutV41, compileLoadoutToBattleWorldV4,
    FORMAL_CATALOG_V41, createInitialBattleWorldV4,
    applyCompiledLoadoutWithConservationV41, stepFrameV4, createRngStreamsV4,
  } = mod;

  const heroBuild = mkM2Build(75, { str: 40, dex: 40, vit: 40, ene: 40 });
  const sFire = instantiateSunderRelicV41('fire', 'v_sf');
  const sPhys = instantiateSunderRelicV41('phys', 'v_sp');
  const sMagic = instantiateSunderRelicV41('magic', 'v_sm');
  const monsterRes115 = [0, 115, 0, 0, 0, 0];
  const noMask = [false, false, false, false, false, false];
  const fireMask = [false, true, false, false, false, false];

  assert.equal(resolveEntityHitAgainstMonsterWithSunderV41({
    attackerKind: 'hero', attackerLevel: 75, preMitByElement: [0, 100, 0, 0, 0, 0],
    heroSunderMask: noMask, attackerOwnSourcePenetration: [0, 25, 0, 0, 0, 0], monsterResistances: monsterRes115,
  }).totalMitigatedDamage, 0);
  assert.ok(Math.abs(resolveEntityHitAgainstMonsterWithSunderV41({
    attackerKind: 'hero', attackerLevel: 75, preMitByElement: [0, 100, 0, 0, 0, 0],
    heroSunderMask: fireMask, attackerOwnSourcePenetration: [0, 25, 0, 0, 0, 0], monsterResistances: monsterRes115,
  }).totalMitigatedDamage - 10) < 1e-9);
  assert.ok(Math.abs(resolveEntityHitAgainstMonsterWithSunderV41({
    attackerKind: 'summon', attackerLevel: 75, preMitByElement: [0, 100, 0, 0, 0, 0],
    heroSunderMask: fireMask, attackerOwnSourcePenetration: [0, 0, 0, 0, 0, 0], monsterResistances: monsterRes115,
  }).totalMitigatedDamage - 5) < 1e-9);
  assert.ok(Math.abs(resolveEntityHitAgainstMonsterWithSunderV41({
    attackerKind: 'construct', attackerLevel: 75, preMitByElement: [0, 100, 0, 0, 0, 0],
    heroSunderMask: fireMask, attackerOwnSourcePenetration: [0, 10, 0, 0, 0, 0], monsterResistances: monsterRes115,
  }).totalMitigatedDamage - 7) < 1e-9);

  const mkResRing = (uid, fireRes) => mkM2FormalItem(uid, 'v41_base_30_ring_norm', {
    affixes: [{ affixId: 'v41_aff_core_res_fire', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { resistances: [0, fireRes, 0, 0, 0, 0] } }],
  });
  const snap60 = compileLoadoutToBattleWorldV4({
    build: heroBuild, catalog: FORMAL_CATALOG_V41, equippedBySlot: { ringLeft: mkResRing('r60', 54) },
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [sFire] },
  });
  const snap120 = compileLoadoutToBattleWorldV4({
    build: heroBuild, catalog: FORMAL_CATALOG_V41, equippedBySlot: { ringLeft: mkResRing('r1', 54), ringRight: mkResRing('r2', 54) },
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [sFire] },
  });
  assert.equal(snap60.effectiveResistances[1], 25);
  assert.equal(snap120.uncappedResistances[1], 85);
  assert.equal(snap120.effectiveResistances[1], 75);

  const snapNoMagic = compileLoadoutToBattleWorldV4({
    build: heroBuild, catalog: FORMAL_CATALOG_V41, equippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [] },
  });
  const snapMagic = compileLoadoutToBattleWorldV4({
    build: heroBuild, catalog: FORMAL_CATALOG_V41, equippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [sMagic] },
  });
  assert.equal(snapMagic.nakedBaseMana, snapNoMagic.nakedBaseMana);
  assert.equal(snapMagic.maxMana, Math.floor(snapNoMagic.nakedBaseMana * 0.92));

  assertVectorM22AndLiveWorld({ heroBuild, sPhys, resolveIncomingPlayerHitWithLoadoutV41, compileLoadoutToBattleWorldV4, FORMAL_CATALOG_V41, createInitialBattleWorldV4, applyCompiledLoadoutWithConservationV41, stepFrameV4, createRngStreamsV4 });
}

function assertVectorM22AndLiveWorld(deps) {
  const { heroBuild, sPhys, resolveIncomingPlayerHitWithLoadoutV41, compileLoadoutToBattleWorldV4, FORMAL_CATALOG_V41, createInitialBattleWorldV4, applyCompiledLoadoutWithConservationV41, stepFrameV4, createRngStreamsV4 } = deps;
  const z6 = [0, 0, 0, 0, 0, 0];
  const c75 = [75, 75, 75, 75, 75, 75];
  assert.ok(Math.abs(resolveIncomingPlayerHitWithLoadoutV41({ preMitByElement: [100, 0, 0, 0, 0, 0], attackerLevel: 75, effectiveResistances: z6, maxResCaps: c75, liveArmor: 0, physDrPct: 0, physVuln: 0.12 }).totalMitigatedDamage - 112) < 1e-9);
  assert.ok(Math.abs(resolveIncomingPlayerHitWithLoadoutV41({ preMitByElement: [100, 0, 0, 0, 0, 0], attackerLevel: 75, effectiveResistances: z6, maxResCaps: c75, liveArmor: 0, physDrPct: 0.50, physVuln: 0.12 }).totalMitigatedDamage - 56) < 1e-9);
  assert.ok(Math.abs(resolveIncomingPlayerHitWithLoadoutV41({ preMitByElement: [100, 0, 0, 0, 0, 0], attackerLevel: 75, effectiveResistances: z6, maxResCaps: c75, liveArmor: 0, physDrPct: 0, physVuln: 0 }).totalMitigatedDamage - 100) < 1e-9);
  assert.ok(Math.abs(resolveIncomingPlayerHitWithLoadoutV41({ preMitByElement: [100, 0, 0, 0, 0, 0], attackerLevel: 75, effectiveResistances: z6, maxResCaps: c75, liveArmor: 0, physDrPct: 0.50, physVuln: 0 }).totalMitigatedDamage - 50) < 1e-9);

  const snapM22 = compileLoadoutToBattleWorldV4({
    build: heroBuild, catalog: FORMAL_CATALOG_V41,
    equippedBySlot: {
      amulet: mkM2FormalItem('amu_dr50', 'v41_base_29_amulet_norm', {
        affixes: [{ affixId: 'v41_aff_loop_phys_dr', scope: 'mastery_loop', tier: 5, reqLevel: 1, payload: { physDrPct: 0.50 } }],
      }),
    },
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [sPhys] },
  });
  const worldM22 = createInitialBattleWorldV4({
    build: heroBuild, rng: createRngStreamsV4(9022), hasMercenaryRecruited: false,
    enemies: [{ id: 'm22_hitter', x: 1.5, y: 0, life: 99999, maxLife: 99999, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 100, attackIntervalFrames: 1, nextAttackFrame: 1, deathSettled: false }],
  });
  applyCompiledLoadoutWithConservationV41(worldM22, snapM22, {});
  worldM22.hero.lifeRegenPerSec = 0;
  const lifeStart = worldM22.hero.maxLife;
  worldM22.hero.life = lifeStart;
  stepFrameV4(worldM22, { emitStageProjection: false });
  assert.ok(Math.abs((lifeStart - worldM22.hero.life) - 56) < 1e-9);
}
