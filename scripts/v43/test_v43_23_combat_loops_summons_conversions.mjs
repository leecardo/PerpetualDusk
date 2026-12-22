#!/usr/bin/env node
/**
 * PerpetualDusk V4.3.0.23 · Comprehensive 8-Class 18-Mastery Live Combat Loops,
 * Summons/Constructs & 3-Stage Conversion/Transmutation Regression Suite
 */

import assert from 'node:assert/strict';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

const SEED = 0x20261223;

function rollMaxAffixV41(m, affixId) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  assert.ok(fam, `Unknown affixId ${affixId}`);
  const idx = fam.tierRanges.length - 1;
  const [, hi] = fam.tierRanges[idx];
  return {
    affixId: fam.affixId,
    scope: fam.scope,
    tier: idx + 1,
    reqLevel: fam.tierReqLevels[idx],
    payload: fam.buildPayload(m.quantizeAffixScalarV41(hi, fam)),
  };
}

function syncCanonicalBuildToLiveFixture(m, fx, branch, opts) {
  const canonical = fx.v41.getSession().build;
  const mergedBuild = { ...canonical, ...(opts.extraBuild ?? {}), branchChoice: branch };
  fx.v41.session = { ...fx.v41.getSession(), build: mergedBuild };
  fx.v41.invalidateLoadoutCache?.();
  fx.runtime.sessions[fx.runtime.getActiveDomain()] = { ...fx.runtime.getDomainSnapshot(), build: mergedBuild };
  const fresh = m.createInitialBattleWorldV4({
    build: mergedBuild,
    rng: m.createRngStreamsV4(opts.seed ?? SEED),
    enemies: fx.w.enemies,
    triggers: fx.w.triggers,
  });
  Object.assign(fx.w, {
    build: mergedBuild,
    hero: fresh.hero,
    keystoneConfig: fresh.keystoneConfig,
    companions: fresh.companions,
    activeAction: null,
    persistentObjects: [],
  });
  fx.runtime.syncLoadoutToLiveWorld();
}

function createLiveRun(m, masteryId, branch, opts = {}) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === masteryId);
  assert.ok(pm, `Missing primary mastery ${masteryId}`);
  const fx = createScenarioFixture(m, {
    pm, branch, tier: opts.tier ?? 'rare', mode: opts.mode ?? 'waves', seed: opts.seed ?? SEED,
    level: opts.level ?? 75, difficulty: opts.difficulty ?? 'nightmare',
    gambitPreset: opts.gambitPreset ?? 'balanced',
    extraBuild: opts.extraBuild ?? {}, overrideEquipped: opts.overrideEquipped ?? null,
  });
  syncCanonicalBuildToLiveFixture(m, fx, branch, opts);
  for (const e of fx.c.enemies) { e.hp = Math.max(e.hp, 120000); e.maxHp = e.hp; }
  for (const e of fx.w.enemies) { e.life = 120000; e.maxLife = 120000; }
  const slotCounts = { P: 0, Q: 0, T: 0, U: 0 };
  const slotSeq = [];
  const hitSources = new Set();
  let totalDamage = 0;
  let maxOrbits = 0;
  let maxHammers = 0;
  const origStep = fx.runtime.stepLiveFrame.bind(fx.runtime);
  fx.runtime.stepLiveFrame = (emit, owner, choose) => {
    const prevRoot = fx.w.activeAction?.rootId ?? null;
    const prevCdT = fx.w.cooldownEndFrames.T ?? 0;
    const prevCdU = fx.w.cooldownEndFrames.U ?? 0;
    const res = origStep(emit, owner, choose);
    const curAct = fx.w.activeAction;
    if (curAct && curAct.rootId !== prevRoot) {
      slotCounts[curAct.slot] = (slotCounts[curAct.slot] ?? 0) + 1;
      slotSeq.push(curAct.slot);
    } else {
      if ((fx.w.cooldownEndFrames.T ?? 0) > prevCdT) { slotCounts.T += 1; slotSeq.push('T'); }
      if ((fx.w.cooldownEndFrames.U ?? 0) > prevCdU) { slotCounts.U += 1; slotSeq.push('U'); }
    }
    const activeObjs = fx.w.persistentObjects.filter((o) => o.terminationReason === null);
    maxOrbits = Math.max(maxOrbits, activeObjs.filter((o) => o.kind === 'orbit').length);
    maxHammers = Math.max(maxHammers, activeObjs.filter((o) => o.kind === 'hammer').length);
    for (const h of res.effects?.hits ?? []) {
      assert.ok(Number.isFinite(h.damage) && h.damage >= 0, `Non-finite hit on ${masteryId}-${branch}`);
      if (h.damage > 0) { totalDamage += h.damage; hitSources.add(h.source); }
    }
    return res;
  };
  return {
    ...fx, slotCounts, slotSeq, hitSources,
    getTotalDamage: () => totalDamage,
    getMaxOrbits: () => maxOrbits,
    getMaxHammers: () => maxHammers,
    stepTicks(n) {
      for (let i = 0; i < n; i++) {
        m.stepLiveCombatTickV4(fx.chronicle, fx.runtime);
        assert.ok(Number.isFinite(fx.c.hero.hp) && Number.isFinite(fx.c.hero.mana), `NaN hero pool on ${masteryId}-${branch}`);
        assert.ok(Number.isFinite(fx.w.hero.life) && Number.isFinite(fx.w.hero.mana) && Number.isFinite(fx.w.hero.shield));
      }
    },
  };
}

function assertCasterAndAstromancerMechanics(id, branch, run) {
  const { w, slotCounts, slotSeq, hitSources } = run;
  if (id === '1A') {
    assert.equal(slotCounts.U, 1, `1A-${branch} must cast Mana Shield U once without spam`);
    assert.ok(w.hero.manaShieldRatio > 0.38 && slotCounts.Q > 0 && (slotCounts.P > 0 || slotCounts.T > 0));
  } else if (id === '1B' && branch === 'L') {
    assert.ok(slotCounts.P >= 4 && slotCounts.Q >= 4, `1B-L must alternate P and Q: ${JSON.stringify(slotCounts)}`);
    assert.ok(Math.abs(slotCounts.P - slotCounts.Q) <= 2, `1B-L 1:1 cold/fire alternation drifted: ${slotSeq.join('')}`);
  } else if (id === '1B' && branch === 'R') {
    assert.ok(slotCounts.Q >= 4, '1B-R must cast fused dual-element Q');
  } else if (id === '2A') {
    const undead = w.companions.filter((u) => u.category === 'Undead' && u.state === 'ACTIVE');
    assert.ok(undead.length >= 1 && hitSources.has('companion'), `2A-${branch} undead companions active & dealing damage`);
    if (branch === 'R') assert.ok(undead.some((u) => u.role === 'golem'), '2A-R must deploy Golem');
  } else if (id === '2B') {
    assert.ok(slotCounts.Q >= 1 && (branch === 'L' ? slotCounts.P >= 2 : slotCounts.T >= 1));
  } else if (id === '3A') {
    const orbits = w.persistentObjects.filter((o) => o.kind === 'orbit' && o.terminationReason === null);
    assert.ok(run.getMaxOrbits() >= 2 && orbits.length >= 1 && hitSources.has('pulse'), `3A-${branch} must deploy 2 orbital rings`);
    assert.ok(slotCounts.Q >= 1 && slotCounts.P >= 2);
  } else if (id === '3B') {
    assert.ok(slotCounts.T >= 1 && slotCounts.P >= 2 && slotCounts.Q >= 1, `3B-${branch} gravity loop`);
  }
}

function assertMartialAndDruidMechanics(id, branch, run) {
  const { w, slotCounts, slotSeq, hitSources } = run;
  if (id === '4A') {
    assert.equal(slotCounts.T, 1, `4A-${branch} must enable Blade Parry T once without spam`);
    assert.ok(w.hero.weaponParryChance >= 0.25 && slotCounts.P >= 3 && slotCounts.Q >= 1);
    let consecQ = 0;
    let maxConsecQ = 0;
    for (const s of slotSeq) { consecQ = s === 'Q' ? consecQ + 1 : 0; maxConsecQ = Math.max(maxConsecQ, consecQ); }
    assert.ok(maxConsecQ <= 2, `4A-${branch} must not infinite-spin free Q on multi-target refund (maxConsecQ=${maxConsecQ})`);
  } else if (id === '4B') {
    assert.ok(slotCounts.P >= 1 && slotCounts.Q >= 1, `4B-${branch} must seed bleed via P and rend via Q`);
  } else if (id === '4C') {
    assert.ok((slotCounts.P + slotCounts.T) >= 2 && slotCounts.Q >= 1, `4C-${branch} slam cycle`);
  } else if (id === '5A') {
    assert.equal(slotCounts.U, 1, `5A-${branch} aura U cast once`);
    assert.ok(w.hero.reservedMana > 0 && hitSources.has('pulse') && slotCounts.Q >= 1);
    const hammers = w.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);
    assert.equal(run.getMaxHammers(), branch === 'R' ? 5 : 3, `5A-${branch} peak hammer ring count`);
    assert.ok(hammers.length >= (branch === 'R' ? 4 : 2), `5A-${branch} active hammer maintenance`);
  } else if (id === '5B') {
    assert.equal(slotCounts.U, 1, `5B-${branch} bastion aura U cast once`);
    assert.ok(w.hero.shieldBlockChance >= 0.43);
    if (branch === 'R') assert.ok(slotCounts.T >= 2, '5B-R must fire active thorns outlet T');
  } else if (id === '6A') {
    assert.ok(slotCounts.P >= 3 && slotCounts.Q >= 1 && hitSources.has('pulse'), `6A-${branch} construct deploy & pulse`);
  } else if (id === '6B') {
    assert.ok(slotCounts.P >= 3 && slotCounts.Q >= 1, `6B-${branch} shadow orb buildup -> iron boot kick Q`);
  } else if (id === '7A') {
    assert.ok(slotCounts.T >= 1 && (slotCounts.P + slotCounts.U) >= 2 && slotCounts.Q >= 1, `7A-${branch} mark + aim -> Q`);
  } else if (id === '7B') {
    assert.ok((slotCounts.P + slotCounts.U) >= 2 && slotCounts.Q >= 1, `7B-${branch} momentum -> Q`);
  } else if (id === '8A' && branch === 'L') {
    const fields = w.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    assert.ok(fields.some((f) => f.element === 'phys') && fields.some((f) => f.element === 'fire'),
      '8A-L must maintain simultaneous wind (phys) and fire fields for 1.18x overlap');
  } else if (id === '8A' && branch === 'R') {
    assert.ok(slotCounts.Q >= 1 && slotCounts.P >= 3 && hitSources.has('pulse'), '8A-R caldera + wind');
  } else if (id === '8B') {
    assert.ok(slotCounts.P >= 3 && slotCounts.Q >= 1, `8B-${branch} ferocity buildup -> Q finisher`);
  } else if (id === '8C') {
    const beasts = w.companions.filter((u) => u.category === 'Beast');
    assert.ok(beasts.length >= 2 && slotCounts.P >= 1 && slotCounts.Q >= 2 && hitSources.has('companion'),
      `8C-${branch} mark prey + pack stampede`);
  }
}

async function verifyAll36MasteryCombatLoopsAndPreviews(m) {
  const allMasteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.map((x) => x.masteryId);
  assert.equal(allMasteries.length, 18, 'Must audit all 18 primary masteries across 8 classes');
  for (const id of allMasteries) {
    for (const branch of ['L', 'R']) {
      const run = createLiveRun(m, id, branch, { tier: 'rare', level: 75 });
      const preview = run.runtime.getBuildPreviewModel();
      assert.equal(preview.readinessBadge.status, 'runnable',
        `${id}-${branch} preview readiness must be runnable, got diagnostics: ${JSON.stringify(preview.conflictRemediationHints)}`);
      run.stepTicks(260);
      assert.ok(run.getTotalDamage() > 150, `${id}-${branch} dealt insufficient live damage: ${run.getTotalDamage()}`);
      assertCasterAndAstromancerMechanics(id, branch, run);
      assertMartialAndDruidMechanics(id, branch, run);
    }
  }
}

function verifyInheritedTSlotsAnd2ASacrifice(m) {
  const sacrificeRun = createLiveRun(m, '2A', 'L', {
    extraBuild: {
      primaryPoints: { P: 15, Q: 14, T: 12, U: 4 },
      activeSlotReplacements: ['rep_2a_active_sacrifice'],
    },
  });
  assert.equal(sacrificeRun.runtime.getBuildPreviewModel().readinessBadge.status, 'runnable');
  sacrificeRun.stepTicks(220);
  assert.ok(sacrificeRun.slotCounts.T >= 1, '2A active sacrifice T must detonate once undead >= 2');

  const inhCases = [
    { pri: '1A', kind: 'class_expertise', adapt: 'ce_c1_1A', res: '1_exp_res_pen', inh: '1_exp_inh_elemental_echo', ch: '1_exp_ch_ene_cast' },
    { pri: '3A', secClass: 'c1_elementalist', secId: '1B', kind: 'dual_class', res: '1b_res_fusion', inh: '1b_inh_bipolar', ch: '1b_ch_cold_fire' },
    { pri: '4A', secClass: 'c5_paladin', secId: '5B', kind: 'dual_class', res: '5b_res_bastion', inh: '5b_inh_shield_art', ch: '5b_ch_armor_thorns', needShield: true },
    { pri: '6A', kind: 'class_expertise', adapt: 'ce_c6_6A', res: '6_exp_res_crit', inh: '6_exp_inh_trap_rig', ch: '6_exp_ch_dex_crit' },
  ];
  for (const tc of inhCases) {
    const secondary = tc.kind === 'class_expertise'
      ? { kind: 'class_expertise', keystoneAdaptationId: tc.adapt, resonanceChoiceId: tc.res, inheritanceChoiceId: tc.inh, transmutationChannels: [{ channelId: tc.ch, points: 5 }] }
      : { kind: 'dual_class', secondaryClassId: tc.secClass, secondaryMasteryId: tc.secId, resonanceChoiceId: tc.res, inheritanceChoiceId: tc.inh, transmutationChannels: [{ channelId: tc.ch, points: 5 }] };
    let overrideEquipped = null;
    if (tc.needShield) {
      const baseRun = createLiveRun(m, tc.pri, 'L');
      const shieldBase = m.FORMAL_CATALOG_V41.getBaseById('v41_base_20_shield_round_exc');
      overrideEquipped = {
        ...baseRun.v41.getSession().equippedBySlot,
        offHand: {
          itemUid: 'test_inh_shield', baseId: shieldBase.baseId, tier: shieldBase.tier, rarity: 'normal',
          itemLevel: 75, maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
          corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
          totalGoldInvested: 100, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
        },
      };
    }
    const run = createLiveRun(m, tc.pri, 'L', {
      overrideEquipped,
      extraBuild: {
        secondary,
        secondaryPoints: { r: 5, t: 5, inh: 10, k: 5 },
        activeSlotReplacements: tc.inh.includes('_inh_') ? [tc.inh] : [],
      },
    });
    run.stepTicks(180);
    assert.ok(run.getTotalDamage() > 100, `Secondary/inheritance case ${tc.pri}+${tc.inh} must run cleanly`);
    if (tc.inh === '1b_inh_bipolar' || tc.inh === '5b_inh_shield_art') {
      assert.ok(run.slotCounts.T >= 1, `Inherited T-slot ${tc.inh} must fire in live combat`);
    }
  }
}

function verifySummonTankingRevivalAndGearSwapConservation(m) {
  const beastRun = createLiveRun(m, '8C', 'L');
  beastRun.stepTicks(35);
  const frontlineBeast = beastRun.w.companions.find(
    (u) => u.category === 'Beast' && u.state === 'ACTIVE' && (u.role === 'bear' || u.role === 'wolf'),
  );
  assert.ok(frontlineBeast, '8C must deploy active frontline beast companions');
  beastRun.c.merc.hp = 0;
  beastRun.c.merc.reviveTicks = 999;
  beastRun.w.cooldownEndFrames['8c_nature_revive'] = beastRun.w.frame + 120;
  for (const b of beastRun.w.companions) if (b.category === 'Beast') b.life = 10;
  for (const e of beastRun.c.enemies) { e.atkDmg = 180; e.totalF = 2; e.elapsed = 1; }
  beastRun.stepTicks(6);
  const downedBeast = beastRun.w.companions.find((u) => u.category === 'Beast' && u.state === 'DOWNED_IN_PLACE');
  assert.ok(downedBeast, 'Frontline beast must intercept lethal live enemy attack and enter DOWNED_IN_PLACE');
  for (const e of beastRun.c.enemies) { e.totalF = 999; e.elapsed = 0; }
  beastRun.w.cooldownEndFrames['8c_nature_revive'] = 0;
  beastRun.stepTicks(35);
  assert.equal(downedBeast.state, 'ACTIVE', '8C-T must automatically revive DOWNED_IN_PLACE beast in live combat');
  assert.ok(downedBeast.life > 0, 'Revived beast must have positive life');

  for (const mId of ['1A', '4A', '5B']) {
    const run = createLiveRun(m, mId, 'L');
    run.stepTicks(45);
    const msBefore = run.w.hero.manaShieldRatio;
    const parryBefore = run.w.hero.weaponParryChance;
    const blockBefore = run.w.hero.shieldBlockChance;
    run.v41.invalidateLoadoutCache?.();
    run.runtime.syncLoadoutToLiveWorld();
    if (mId === '1A') assert.ok(run.w.hero.manaShieldRatio >= msBefore - 1e-6 && msBefore > 0.38, '1A MS preserved across gear sync');
    if (mId === '4A') assert.ok(run.w.hero.weaponParryChance >= parryBefore - 1e-6 && parryBefore >= 0.25, '4A Parry preserved across gear sync');
    if (mId === '5B') assert.ok(run.w.hero.shieldBlockChance >= blockBefore - 1e-6 && blockBefore >= 0.43, '5B Block preserved across gear sync');
  }

  const loneWolfRun = createLiveRun(m, '7A', 'L', {
    extraBuild: {
      secondary: {
        kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8C',
        resonanceChoiceId: '8c_res_pack_cmd', inheritanceChoiceId: '8c_inh_pack_spirit',
        enableSingleWolfPath: true, transmutationChannels: [{ channelId: '8c_ch_cmd_pack_dmg', points: 4 }],
      },
      secondaryPoints: { r: 4, t: 4, inh: 5, k: 5 },
    },
  });
  loneWolfRun.stepTicks(90);
  assert.ok(
    loneWolfRun.w.companions.some((u) => u.category === 'Beast' && u.role === 'wolf' && u.state === 'ACTIVE'),
    '7+8 Lone Wolf companion must be active and fighting',
  );
  assert.ok(loneWolfRun.hitSources.has('companion'), '7+8 Lone Wolf must contribute companion hits');
}

function verifyConversionsOverflowAndRespecCleanup(m, uiApi) {
  const base4C = createLiveRun(m, '4C', 'L');
  const eq = { ...base4C.v41.getSession().equippedBySlot };
  const glovesBase = m.FORMAL_CATALOG_V41.getBaseById('v41_base_27_gloves_exc');
  const amuletBase = m.FORMAL_CATALOG_V41.getBaseById('v41_base_29_amulet_exc');
  const s2ConvAff = rollMaxAffixV41(m, 'v41_aff_conv_s2_phys_fire');
  const allSkillAff = rollMaxAffixV41(m, 'v41_aff_soft_all_primary');
  eq.gloves = {
    itemUid: 'conv_gloves_s2', baseId: glovesBase.baseId, tier: glovesBase.tier, rarity: 'rare',
    itemLevel: 78, maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 12, maxInitialFp: 12,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [s2ConvAff],
    totalGoldInvested: 200, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
  eq.amulet = {
    itemUid: 'conv_amulet_s2', baseId: amuletBase.baseId, tier: amuletBase.tier, rarity: 'rare',
    itemLevel: 78, maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 12, maxInitialFp: 12,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [s2ConvAff, allSkillAff],
    totalGoldInvested: 200, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
  const sec5A = m.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((s) => s.masteryId === '5A');
  const physCh = sec5A.transmutationChannels.find((c) => (c.fromElements ?? []).includes('phys'));
  assert.ok(physCh, '5A must provide phys->magic Stage-3 conversion channel');
  const convRun = createLiveRun(m, '4C', 'L', {
    overrideEquipped: eq,
    extraBuild: {
      secondary: {
        kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5A',
        resonanceChoiceId: sec5A.resonanceChoices[0].choiceId, inheritanceChoiceId: sec5A.inheritanceChoices[0].choiceId,
        transmutationChannels: [{ channelId: physCh.channelId, points: 15 }],
      },
      secondaryPoints: { r: 3, t: 15, inh: 2, k: 2 },
    },
  });
  const preview = convRun.runtime.getBuildPreviewModel();
  const sumFinalBase = preview.conversionLedgerRows.reduce((acc, r) => acc + r.finalBase, 0);
  assert.ok(Math.abs(sumFinalBase - 100) < 0.05, `3-stage conversion must strictly conserve 100 base damage, got ${sumFinalBase}`);
  const fireRow = preview.conversionLedgerRows.find((r) => r.element === 'fire');
  assert.ok(fireRow && fireRow.finalBase > 0, 'Stage-2 gear phys->fire conversion must appear in Character Sheet preview ledger');
  assert.ok(
    preview.conflictRemediationHints.some((d) => d.code === 'CONVERSION_RATIO_OVER_100_SCALED'),
    'Same-source Stage-2 (56% phys->fire) + Stage-3 (75% phys->magic) > 100% must emit CONVERSION_RATIO_OVER_100_SCALED warning',
  );
  const baseNoSoft = uiApi.evaluateV4BuildPreviewPanel({
    compileInput: { build: convRun.w.build, loadout: convRun.v41.getCompiledLoadout().compilerLoadout },
    previewSlot: 'P',
  });
  assert.notEqual(
    preview.plusOneMarginalRows.find((r) => r.targetKey === 'primary:P')?.beforeValue,
    baseNoSoft.plusOneMarginalRows.find((r) => r.targetKey === 'primary:P')?.beforeValue,
    'Character Sheet +1 marginal preview must reflect gear +Skills softSkills',
  );
  assert.ok((convRun.w.hero.stage3Conversions?.length ?? 0) > 0, 'Stage-3 conversions populated before respec');
  const cleanBuild = {
    ...convRun.w.build,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  };
  convRun.v41.session = { ...convRun.v41.getSession(), build: cleanBuild };
  convRun.v41.invalidateLoadoutCache?.();
  convRun.w.build = cleanBuild;
  convRun.runtime.syncLoadoutToLiveWorld();
  assert.equal(convRun.w.hero.stage3Conversions, undefined, 'Respec to secondary=none must clear stale stage3Conversions');
}

function verifyColdPulseChillAnd5BShieldBreakdownParity(m, uiApi) {
  const sec1B = m.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((s) => s.masteryId === '1B');
  const coldCh = sec1B.transmutationChannels.find((c) => (c.fromElements ?? []).includes('fire') && (c.toElements ?? []).includes('cold'));
  assert.ok(coldCh, '1B must provide fire->cold transmutation channel');
  const chillRun = createLiveRun(m, '8A', 'R', {
    extraBuild: {
      secondary: {
        kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1B',
        resonanceChoiceId: sec1B.resonanceChoices[0].choiceId, inheritanceChoiceId: sec1B.inheritanceChoices[0].choiceId,
        transmutationChannels: [{ channelId: coldCh.channelId, points: 12 }],
      },
      secondaryPoints: { r: 3, t: 12, inh: 2, k: 2 },
    },
  });
  chillRun.stepTicks(120);
  assert.ok(
    chillRun.w.enemies.some((e) => (e.chillProgress ?? 0) > 0 || (e.chilledUntil ?? 0) > 0),
    '8A Volcano fire->cold converted persistent pulse must accumulate Chill on hit enemies',
  );

  const run5BR = createLiveRun(m, '5B', 'R');
  const handler5B = uiApi.getPrimaryMasteryHandlerV4('5B');
  const target = run5BR.w.enemies[0];
  target.resistances = [0, 0, 0, 0, 0, 0];
  run5BR.w.hero.equippedShieldPhys = 40;
  run5BR.w.hero.equippedShieldLocalEd = 0;
  const hp0 = target.life;
  handler5B.customizeActionCreate(run5BR.w, m.evaluateSkillPoolsV4(run5BR.w.build, run5BR.w.hero.softSkills), 'T', {
    slot: 'T', baseKind: 'B', totalActionFrames: 10, hitFrames: [5], routeMultiplier: 1,
    spawnsProjectile: false, nativeElement: 'phys',
  });
  const lowShieldDmg = hp0 - target.life;
  run5BR.w.hero.equippedShieldPhys = 240;
  const hp1 = target.life;
  handler5B.customizeActionCreate(run5BR.w, m.evaluateSkillPoolsV4(run5BR.w.build, run5BR.w.hero.softSkills), 'T', {
    slot: 'T', baseKind: 'B', totalActionFrames: 10, hitFrames: [5], routeMultiplier: 1,
    spawnsProjectile: false, nativeElement: 'phys',
  });
  const highShieldDmg = hp1 - target.life;
  assert.ok(highShieldDmg > lowShieldDmg * 1.45,
    `5B-R T active thorns must scale with shield carrier phys (${lowShieldDmg.toFixed(1)} -> ${highShieldDmg.toFixed(1)})`);
  const baseCtx = uiApi.createWikiBaselineContextV43('5B');
  const lowUi = uiApi.buildSlotPointPreviewV43({ ...baseCtx, branch: 'R', shieldScalar: 40 }, 'T', 10, 1).atCur;
  const highUi = uiApi.buildSlotPointPreviewV43({ ...baseCtx, branch: 'R', shieldScalar: 240 }, 'T', 10, 1).atCur;
  assert.ok(lowUi.includes('荆棘盾反') && lowUi.includes('75%溅射') && lowUi !== highUi,
    `5B-R T UI breakdown must scale dynamically with shieldScalar: ${lowUi} -> ${highUi}`);
}

const m = await loadBalanceCoreModule();
const { api: uiApi, cleanup } = loadCoreSimBundleV43(
  `export * from './src/ui-shell/controllers/skillPointBreakdownV43';\n  export * from './src/core-sim/v4/masteries/handlerRegistry';`,
);
try {
  await verifyAll36MasteryCombatLoopsAndPreviews(m);
  verifyInheritedTSlotsAnd2ASacrifice(m);
  verifySummonTankingRevivalAndGearSwapConservation(m);
  verifyConversionsOverflowAndRespecCleanup(m, uiApi);
  verifyColdPulseChillAnd5BShieldBreakdownParity(m, uiApi);
  console.log('[V4.3.0.23 Combat Loops, Summons & Conversions Regression GREEN] 8 classes / 18 masteries x L/R (36 live loops), inherited T & 2A sacrifice, frontline summon tanking & 8C revival, gear-swap buff conservation, and 3-stage conversion/preview parity ALL PASSED.');
} finally {
  cleanup();
}
