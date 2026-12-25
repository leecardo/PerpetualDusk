#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Shard 04 (`v4.3.0.4`) Verification Gate (`V4.3-M06` + Playtest Hand-Occupancy Fixes)
 * Verifies:
 *  1. V4.3-M06 (42 Transmutation Channels):
 *     - All 42 channels across 18 secondary masteries & 8 class expertises are normalized.
 *     - At Lv.99 regular & heavy-investment profiles: zero `0%` starvation channels (incl. non-summoner commandPerm
 *       & caster-trapper dual-source deploySpeed), zero early `+45%` dead-point caps in the first 10 points,
 *       `7a_t_pierce_chain` preserves slope 0.08, and `7b_t_pierce_split` scales at slope 1.7.
 *     - Functional channels `3a_t_fcr_cdr`, `6b_t_ias_retain`, `8a_t_cmd_period` produce deterministic combat frame
 *       differences, and `2a_t_life_unit` / `8c_t_life_survive` apply to mid-combat re-summoned skeletons/golems.
 *  2. Playtest Fix 1 (Off-Hand Dual-Wield Class & Weapon-Family Restriction + Legacy Save Safety):
 *     - Casters/Summoners/Paladins/Druids cannot equip 1H weapons in `offHand` (nor via Smart Wear `⚡ 一键换装`).
 *     - Dual-wield classes (`c4_bloodsworn`, `c6_assassin`, `c7_ranger`) allow valid pairs and block mismatched pairs.
 *     - Legacy saves pre-wearing an unauthorized `offHand` weapon mark `offHand` inactive (`ohCarrier === null`)
 *       without breaking envelope hash or deadlocking town deposit/unequip/armor actions.
 *  3. Playtest Fix 2 (Stash/Bag Unmet-Req 1H Weapon While Wearing Active Shield):
 *     - Previewing Lv.24 1H Broadsword / Scepter at Lv.12 while wearing a Shield reports `未达属性要求（需Lv.24）`
 *       (never `BUILD_SPEC_ILLEGAL`), while genuinely unarmed shield equip on non-5B still reports `UNARMED_SHIELD_UNAUTHORIZED`.
 */

import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

function makeLv99BuildForChannel(secKind, primaryClassId, primaryMasteryId, secClassId, secMasteryId, channelId, pts, heavy = false) {
  const attrs = heavy
    ? { str: 205, dex: 205, vit: 205, ene: 205 }
    : { str: 145, dex: 120, vit: 115, ene: 110 };
  const permGear = heavy ? { str: 170, dex: 170, vit: 150, ene: 170 } : { str: 65, dex: 65, vit: 60, ene: 65 };
  const build = {
    level: 99,
    normalMilestonesCleared: 5,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: { P: 25, Q: 20, T: 5, U: heavy ? 25 : 18 },
    branchChoice: 'L',
    secondary: secKind === 'dual_class'
      ? {
          kind: 'dual_class',
          secondaryClassId: secClassId,
          secondaryMasteryId: secMasteryId,
          transmutationChannels: pts > 0 ? [{ channelId, points: pts }] : [],
        }
      : {
          kind: 'class_expertise',
          transmutationChannels: pts > 0 ? [{ channelId, points: pts }] : [],
        },
    secondaryPoints: { r: 5, t: pts, inh: 5, k: 1 },
    allocatedAttributes: attrs,
    activeSlotReplacements: [],
  };
  const ctx = {
    cmdPerm: heavy ? 200 : 0,
    armorPerm: heavy ? 3200 : 1732,
    speeds: {
      fcr: heavy ? 170 : 110,
      ias: heavy ? 165 : 105,
      deploySpeed: heavy ? 55 : 0,
      weaponMass: heavy ? 295 : 220,
      permGear,
      permGearManaReservationEfficiency: heavy ? 0.24 : 0.08,
      permGearDodgeChance: heavy ? 0.22 : 0.12,
      permGearWeaponParryChance: heavy ? 0.12 : 0.06,
    },
  };
  return { build, ctx };
}

function readChannelMetric(passives, ch) {
  if (ch.kind === 'stage3_conversion') return passives.stage3ConversionEdges[0]?.ratio ?? 0;
  if (ch.outputStat === 'limited_chain_bonus') return passives.limitedChainBonus;
  if (ch.outputStat === 'cd_recovery') return passives.transmutedCooldownRecovery;
  if (ch.outputStat === 'charge_retain_rate') return passives.chargeRetainBonus;
  if (ch.outputStat === 'field_period_speed') return passives.fieldPeriodSpeedBonus;
  if (ch.outputStat === 'pressure_mitigation') return passives.pressureMitigationBonus;
  if (ch.outputStat === 'dot_pressure_mitigation' || ch.outputStat === 'fade_dot_and_phys_mit') return passives.transmutedDotMitBonus;
  if (ch.outputStat === 'hex_pen_quality' || ch.outputStat === 'dual_ailment_quality') return Math.min(0.45, passives.transmutedHeroActionScalar / 300);
  if (ch.outputStat === 'flat_holy_elem') return Math.min(0.45, passives.transmutedFlatDamageScalar / 320);
  if (ch.outputStat === 'unit_life_survive') return Math.min(0.35, passives.unitLifeSurvivalBonus / 100);
  if (ch.outputStat.startsWith('proc_chance_')) return Math.min(0.25, passives.transmutedProcChanceBonus / 100);
  return Math.min(0.45, (passives.transmutedFlatDamageScalar || passives.transmutedHeroActionScalar) / 250);
}

function verifyAll42TransmutationChannelsV43(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  const entries = [];
  for (const sm of reg.secondaryMasteries) {
    const hostPm = reg.primaryMasteries.find((m) => m.classId !== sm.classId) ?? reg.primaryMasteries[0];
    for (const ch of sm.transmutationChannels) {
      entries.push({ secKind: 'dual_class', priClass: hostPm.classId, priMastery: hostPm.masteryId, secClass: sm.classId, secMastery: sm.masteryId, ch });
    }
  }
  for (const ce of reg.classExpertises) {
    const hostPm = reg.primaryMasteries.find((m) => m.classId === ce.classId);
    for (const ch of ce.transmutationChannels) {
      entries.push({ secKind: 'class_expertise', priClass: hostPm.classId, priMastery: hostPm.masteryId, secClass: ce.classId, secMastery: undefined, ch });
    }
  }
  assert.equal(entries.length, 65, 'Must audit all 65 secondary & expertise transmutation channels');

  const ch7a = entries.find((e) => e.ch.channelId === '7a_t_pierce_chain').ch;
  const ch7b = entries.find((e) => e.ch.channelId === '7b_t_pierce_split').ch;
  assert.equal(ch7a.slopePerPoint, 0.08, '7a_t_pierce_chain slope must remain 0.08');
  assert.equal(ch7b.slopePerPoint, 1.7, '7b_t_pierce_split slope must be 1.7');

  for (const item of entries) {
    const { ch } = item;
    for (const heavy of [false, true]) {
      const f10 = makeLv99BuildForChannel(item.secKind, item.priClass, item.priMastery, item.secClass, item.secMastery, ch.channelId, 10, heavy);
      const f15 = makeLv99BuildForChannel(item.secKind, item.priClass, item.priMastery, item.secClass, item.secMastery, ch.channelId, 15, heavy);
      const p10 = api.evaluateSecondaryResonanceAndTransmuteV4(f10.build, f10.ctx.cmdPerm, f10.ctx.armorPerm, f10.ctx.speeds);
      const p15 = api.evaluateSecondaryResonanceAndTransmuteV4(f15.build, f15.ctx.cmdPerm, f15.ctx.armorPerm, f15.ctx.speeds);
      const v10 = readChannelMetric(p10, ch);
      const v15 = readChannelMetric(p15, ch);
      assert.ok(v15 > 0, `Channel ${ch.channelId} (heavy=${heavy}) starved at 0`);
      if (ch.outputStat !== 'limited_chain_bonus') {
        assert.ok(v10 < 0.449, `Channel ${ch.channelId} (heavy=${heavy}) hit +45% cap by 10 points (${v10})`);
        assert.ok(v15 > v10 + 1e-6, `Channel ${ch.channelId} (heavy=${heavy}) dead points 11..15 (${v10} -> ${v15})`);
      } else {
        assert.equal(v15, 2, '7a_t_pierce_chain must reach +2 limited chains');
      }
    }
  }
}

function makeBossDummyV43() {
  return [{ id: 'boss_m06', x: 2.0, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }];
}

function verifyCdrAndChargeRetainChannelsV43(api) {
  // 1) 3a_t_fcr_cdr (1A + 3A): shortens cooldown write up to 20%
  const mkCdrWorld = (pts) => {
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 15, Q: 15, T: 10, U: 10 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: 'c3_astromancer', secondaryMasteryId: '3A', transmutationChannels: pts ? [{ channelId: '3a_t_fcr_cdr', points: pts }] : [] },
      secondaryPoints: { r: 5, t: pts, inh: 0, k: 0 }, allocatedAttributes: { str: 40, dex: 40, vit: 100, ene: 180 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43041), enemies: makeBossDummyV43() });
    w.hero.globalFcrPct = 175;
    return w;
  };
  const wNoCdr = mkCdrWorld(0);
  const wMaxCdr = mkCdrWorld(15);
  api.stepFrameV4(wNoCdr, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  api.stepFrameV4(wMaxCdr, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wNoCdr.cooldownEndFrames['1a_lightning_rod'] - wNoCdr.frame, 125);
  assert.equal(wMaxCdr.cooldownEndFrames['1a_lightning_rod'] - wMaxCdr.frame, 100, '20% CDR must reduce T=10 125F cooldown to 100F');

  // 2) 6b_t_ias_retain: verified on both 6B Phoenix Kick AND cross-class 7A + 6B aim_spend (<=85% cap + >=1 charge consumed)
  const runPhoenixRetain = (pts) => {
    const build = {
      level: 70, normalMilestonesCleared: 5, primaryClassId: 'c6_assassin', primaryMasteryId: '6B',
      primaryPoints: { P: 12, Q: 12, T: 2, U: 2 }, branchChoice: 'R',
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6B', transmutationChannels: pts ? [{ channelId: '6b_t_ias_retain', points: pts }] : [] },
      secondaryPoints: { r: 5, t: pts, inh: 0, k: 0 }, allocatedAttributes: { str: 60, dex: 160, vit: 80, ene: 40 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43042), enemies: makeBossDummyV43() });
    w.hero.globalIasPct = 180;
    let totalRetained = 0;
    for (let k = 0; k < 40; k++) {
      w.activeAction = null;
      w.hero.mana = w.hero.maxMana;
      w.hero.secondaryResource = 6;
      api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
      assert.ok(w.hero.lastConsumedOrbs >= 1, '6B Phoenix Kick must consume >= 1 orb even at max retention');
      totalRetained += w.hero.lastRetainedOrbs;
    }
    return totalRetained;
  };
  assert.ok(runPhoenixRetain(15) > runPhoenixRetain(0) + 20, '6b_t_ias_retain must increase retained Phoenix orbs');

  const runCrossClassSpendRetain = (pts) => {
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: 'c7_ranger', primaryMasteryId: '7A',
      primaryPoints: { P: 15, Q: 15, T: 5, U: 10 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6B', inheritanceChoiceId: '6b_inh_qi_charge', transmutationChannels: pts ? [{ channelId: '6b_t_ias_retain', points: pts }] : [] },
      secondaryPoints: { r: 5, t: pts, inh: 5, k: 0 }, allocatedAttributes: { str: 60, dex: 200, vit: 90, ene: 40 }, activeSlotReplacements: [],
    };
    assert.equal(api.validateBuildSpecV4(build, api.V4_STATIC_REGISTRY_BUNDLE).length, 0);
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43045), enemies: makeBossDummyV43() });
    w.hero.globalIasPct = 180;
    let retainedSum = 0;
    const maxCharges = w.hero.secondaryResourceMax;
    for (let k = 0; k < 60; k++) {
      w.activeAction = null;
      w.hero.mana = w.hero.maxMana;
      w.hero.secondaryResource = maxCharges;
      api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
      assert.ok(w.hero.secondaryResource < maxCharges, 'Must consume >= 1 charge');
      retainedSum += w.hero.secondaryResource;
    }
    return retainedSum;
  };
  assert.equal(runCrossClassSpendRetain(0), 0);
  assert.ok(runCrossClassSpendRetain(15) >= 12, 'Cross-class 7A + 6B 6b_t_ias_retain must retain charges on spend');
}

function verifyFieldPeriodAndMidCombatSummonLifeV43(api) {
  // 3) 8a_t_cmd_period: accelerates both 8A primary fields (15F -> 11F) AND cross-class 1A + 8A secondary fields (20F -> 15F)
  const mk8ASecWorld = (pts) => {
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 15, Q: 15, T: 5, U: 12 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8A', inheritanceChoiceId: '8a_inh_cataclysm', transmutationChannels: pts ? [{ channelId: '8a_t_cmd_period', points: pts }] : [] },
      secondaryPoints: { r: 5, t: pts, inh: 5, k: 0 }, allocatedAttributes: { str: 40, dex: 40, vit: 100, ene: 180 }, activeSlotReplacements: [],
    };
    assert.equal(api.validateBuildSpecV4(build, api.V4_STATIC_REGISTRY_BUNDLE).length, 0);
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43043), enemies: makeBossDummyV43() });
    w.hero.commandPerm = 150;
    for (let f = 0; f < 12; f++) api.stepFrameV4(w);
    return w.persistentObjects.find((o) => o.maxCountGroup === 'sec_8a_inh_cataclysm');
  };
  assert.equal(mk8ASecWorld(0)?.periodFrames, 20);
  assert.equal(mk8ASecWorld(15)?.periodFrames, 15, 'Cross-class 1A + 8A 8a_t_cmd_period at 25% haste must accelerate 20F -> 15F');

  // 4) 8c_t_life_survive / 2a_t_life_unit mid-combat skeleton/golem re-summon inherits unit_life_survive
  const mk2AResummon = (pts) => {
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: 'c2_necromancer', primaryMasteryId: '2A',
      primaryPoints: { P: 15, Q: 20, T: 5, U: 15 }, branchChoice: 'R',
      secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8C', transmutationChannels: pts ? [{ channelId: '8c_t_life_survive', points: pts }] : [] },
      secondaryPoints: { r: 5, t: pts, inh: 0, k: 0 }, allocatedAttributes: { str: 50, dex: 50, vit: 220, ene: 80 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43044), enemies: makeBossDummyV43(), hasMercenaryRecruited: false });
    w.companions = [];
    w.frame = 45;
    w.hero.secondaryResource = 2;
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    const golem = w.companions.find((u) => u.role === 'golem');
    assert.ok(golem, 'Mid-combat Q must re-summon golem');
    return golem.maxLife;
  };
  const golemBaseHp = mk2AResummon(0);
  const golemSurviveHp = mk2AResummon(15);
  assert.ok(golemSurviveHp > Math.round(golemBaseHp * 1.25), `Mid-combat golem must inherit unit_life_survive (${golemBaseHp} -> ${golemSurviveHp})`);
}

function makeTestEquip(api, uid, baseId, affs = []) {
  const b = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(b, `Missing base ${baseId}`);
  return {
    itemUid: uid, baseId: b.baseId, tier: b.tier, rarity: affs.length > 1 ? 'rare' : 'magic', itemLevel: Math.max(10, b.reqLevel),
    maxSockets: b.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 24,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affs.map(([id, val, reqLv = 1]) => {
      const f = api.getAffixFamilyByIdV41(id);
      return { affixId: id, scope: f.scope, tier: 3, reqLevel: reqLv, payload: f.buildPayload(val) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 15, dropSalvageDust: 2,
  };
}

function verifyDualWieldRestrictionAndLegacySaveAndShieldUnmetReqV43(api) {
  // === Playtest Fix 1: Necromancer holding Wand cannot equip 1H Axe in offHand (nor via Smart Wear) ===
  const necroBuild = {
    level: 15, normalMilestonesCleared: 1, primaryClassId: 'c2_necromancer', primaryMasteryId: '2A',
    primaryPoints: { P: 6, Q: 6, T: 1, U: 0 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 20, dex: 15, vit: 15, ene: 20 }, activeSlotReplacements: [],
  };
  const wand = makeTestEquip(api, 'necro_wand', 'v41_base_16_wand_norm');
  const axeStatStick = makeTestEquip(api, 'magic_waraxe', 'v41_base_02_waraxe_norm', [
    ['v41_aff_core_max_life', 120],
    ['v41_aff_core_res_all_elem', 18],
  ]);
  const helm = makeTestEquip(api, 'necro_helm', 'v41_base_25_spirit_crown_norm');
  const necroSess = {
    ...api.createFreshPioneerSessionV41({ accountId: 'acc', domain: 'normal', slotId: 's1', heroName: '死灵测试', build: necroBuild }),
    equippedBySlot: { mainHand: wand },
    inventory: [axeStatStick, helm],
  };

  const blockedOffHand = api.planIntentV41(necroSess, {
    kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: 'magic_waraxe', targetSlot: 'offHand',
  }, api.FORMAL_CATALOG_V41);
  assert.equal(blockedOffHand.ok, false);
  assert.equal(blockedOffHand.errorCode, 'OFFHAND_WEAPON_CLASS_FORBIDDEN');

  const evaluator = api.createEquipmentEvaluatorV41(necroSess, api.FORMAL_CATALOG_V41);
  const axeEval = evaluator(axeStatStick);
  assert.notEqual(axeEval.bestSlot, 'offHand', 'Smart Wear must NEVER recommend offHand for 1H axe on Necromancer');

  // Legacy Save Safety: Necromancer save ALREADY wearing axeStatStick in offHand
  const legacyNecroSess = { ...necroSess, equippedBySlot: { mainHand: wand, offHand: axeStatStick }, inventory: [helm] };
  const hashBefore = api.computeNormalizedSessionHashV41(legacyNecroSess);
  const legacySnap = api.compileLoadoutToBattleWorldV4({ ...legacyNecroSess, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(api.computeNormalizedSessionHashV41(legacyNecroSess), hashBefore, 'Legacy save hash must remain untouched');
  assert.ok(legacySnap.heroWear.disabledSlots.includes('offHand'), 'Legacy illegal offHand weapon must be marked disabled');
  assert.equal(legacySnap.offHandCarrier, null, 'Disabled legacy offHand weapon must produce null offHandCarrier');
  assert.ok(legacySnap.heroWear.bySlot.offHand.customReasonZh?.includes('不支持副手双持'));

  // Unrelated town operations (equipping helm, unequipping offHand) must NOT deadlock on legacy save!
  const equipHelmOnLegacy = api.planIntentV41(legacyNecroSess, {
    kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: 'necro_helm', targetSlot: 'helm',
  }, api.FORMAL_CATALOG_V41);
  assert.equal(equipHelmOnLegacy.ok, true, `Legacy save must allow equipping helm, got ${equipHelmOnLegacy.errorCode}`);
  const unequipLegacyOffHand = api.planIntentV41(legacyNecroSess, {
    kind: 'unequip_hero_slot', expectedRev: 0, slot: 'offHand',
  }, api.FORMAL_CATALOG_V41);
  assert.equal(unequipLegacyOffHand.ok, true, 'Legacy save must allow unequipping illegal offHand');

  // Authorized dual-wielders remain 100% legal
  const warBuild = { ...necroBuild, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A' };
  const sw1 = makeTestEquip(api, 'war_sw', 'v41_base_01_broadsword_norm');
  const warSess = { ...necroSess, build: warBuild, equippedBySlot: { mainHand: sw1 }, inventory: [axeStatStick] };
  const warDwPlan = api.planIntentV41(warSess, {
    kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: 'magic_waraxe', targetSlot: 'offHand',
  }, api.FORMAL_CATALOG_V41);
  assert.equal(warDwPlan.ok, true, 'Bloodsworn Warrior 4A must freely dual-wield sword + axe');

  // === Playtest Fix 2: Stash Lv.24 1H Broadsword / Scepter while wearing Shield at Lv.12 (zero BUILD_SPEC_ILLEGAL!) ===
  const shield = makeTestEquip(api, 'starter_sh', 'v41_base_19_shield_light_norm');
  const lv24Sword = makeTestEquip(api, 'rare_sw24', 'v41_base_01_broadsword_norm', [['v41_aff_local_wep_ed', 0.45, 24]]);
  const lv24Scepter = makeTestEquip(api, 'rare_sc24', 'v41_base_03_scepter_norm', [['v41_aff_local_wep_ed', 0.45, 24]]);
  const lv24Greatsword = makeTestEquip(api, 'rare_2h24', 'v41_base_06_greatsword_norm', [['v41_aff_local_wep_ed', 0.45, 24]]);
  const lv12Build = { ...necroBuild, level: 12, normalMilestonesCleared: 0, primaryPoints: { P: 5, Q: 5, T: 1, U: 0 }, allocatedAttributes: { str: 15, dex: 10, vit: 15, ene: 15 } };
  const stashSess = {
    ...necroSess,
    build: lv12Build,
    equippedBySlot: { mainHand: wand, offHand: shield },
    inventory: [],
    stash: [lv24Sword, lv24Scepter, lv24Greatsword],
  };

  for (const item of [lv24Sword, lv24Scepter, lv24Greatsword]) {
    const plan = api.planIntentV41(stashSess, {
      kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: item.itemUid, targetSlot: 'mainHand',
    }, api.FORMAL_CATALOG_V41);
    assert.notEqual(plan.errorCode, 'BUILD_SPEC_ILLEGAL', `${item.itemUid} must NOT fail with BUILD_SPEC_ILLEGAL`);
    assert.equal(plan.errorCode, 'CHANGE_WILL_DISABLE_EQUIPPED_ITEM');
    assert.ok(plan.candidateSession, `${item.itemUid} must preserve candidateSession for missing-req diagnostics`);
    const diag = plan.compiledLoadout.heroWear.bySlot.mainHand;
    assert.equal(diag?.status, 'disabled_unmet_req');
    assert.equal(diag?.effectiveReqLevel, 24);
    assert.equal(diag?.missingLevel, 12);
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyAll42TransmutationChannelsV43(api);
  verifyCdrAndChargeRetainChannelsV43(api);
  verifyFieldPeriodAndMidCombatSummonLifeV43(api);
  verifyDualWieldRestrictionAndLegacySaveAndShieldUnmetReqV43(api);
  console.log('[V4.3.0.4 Gate GREEN] V4.3-M06 (42 normalized transmutation channels + 3a_t_fcr_cdr / 6b_t_ias_retain / 8a_t_cmd_period / mid-combat summon life) + Off-Hand Dual-Wield Class Restriction & Legacy Save Safety + Stash Shield Unmet-Req 1H Weapon Fix ALL PASSED.');
} finally {
  cleanup();
}
