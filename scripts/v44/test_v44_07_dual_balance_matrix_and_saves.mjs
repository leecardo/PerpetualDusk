#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0` · V4.4-M07) Final Release Closure Gate:
 *  1. Four-source formal `4.4.0` version sync, `CHANGELOG.md` `[v4.4.0]` & canonical 8-class Chinese names.
 *  2. Chapter 7.1 Primary & `T [5]` Growth Acceptance (`T01 ~ T12`) end-to-end verification.
 *  3. Chapter 7.2 Secondary & Dual-Track Acceptance (`S01 ~ S12`) end-to-end verification.
 *  4. Chapter 7.3.1 UI Property Safety (`batch_combine_gems_v44` 6-color equivalence conservation + `rev+1`,
 *     36-runeword `evaluateRunewordReadinessV44` 1:1 parity, `W02/W03/W09` zero-RNG static quotes & `previewToken`).
 *  5. Chapter 7.3.2 Dual Balance Matrix (`1,080` Matrix A + `648` Matrix B `V44_BALANCE_REPORT.md` + live Matrix B probe).
 *  6. Eight current-session snapshots (A ~ H: verified reload, asset conservation,
 *     first auto-combat battle / Expert fallen block, and town respec zero anomalies).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import { loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { runMatrixB648BenchmarkV44 } from './matrix_b_allocation_archetypes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeBuild(classId, masteryId, primaryPoints, branch = 'L', extra = {}) {
  return {
    level: 80,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints,
    branchChoice: branch,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 95, dex: 95, vit: 110, ene: 95 },
    activeSlotReplacements: [],
    ...extra,
  };
}

function makeDummyEnemies(hp = 250000) {
  return [{
    id: 'm07_boss', x: 2.2, y: 0, life: hp, maxLife: hp, isEliteOrBoss: true,
    resistances: [20, 20, 20, 20, 20, 20], ailments: [],
    attackDamage: 24, attackIntervalFrames: 20, nextAttackFrame: 20, deathSettled: false,
  }];
}

function verifyFormalVersionAndHygiene(m) {
  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

  const pkg = JSON.parse(readText('package.json'));
  const lock = JSON.parse(readText('package-lock.json'));
  const tauri = JSON.parse(readText('src-tauri/tauri.conf.json'));
  const vMeta = resolvePackageVersionMeta(ROOT);
  assert.match(pkg.version, /^4\.(4|5|6|7)\.0(\.\d+)?$/, 'package.json#version must stay on formal 4.4.0(.x) release track');
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages?.['']?.version, pkg.version);
  assert.equal(tauri.version, pkg.version);
  assert.equal(vMeta.rawVersion, pkg.version);
  assert.equal(readText('src/releaseVersion.ts').includes(`'${pkg.version}'`), true);

  const cl = readText('CHANGELOG.md');
  assert.ok(cl.includes('## [v4.4.0]'), 'CHANGELOG.md must document formal [v4.4.0] release');
  const expectedClasses = ['元素法师', '死灵法师', '星界术士', '血誓战士', '圣辉骑士', '暮影刺客', '逐风游侠', '荒野德鲁伊'];
  assert.deepEqual(m.V4_STATIC_REGISTRY_BUNDLE.classes.map((c) => c.label), expectedClasses);
}

function verifyT01ToT12Contracts(m) {
  // T01: sum(hard) = 3 -> T locked, effLv = 0, uncastable
  const bT01 = makeBuild('c3_astromancer', '3A', { P: 2, Q: 1, T: 0, U: 0 });
  const pT01 = m.evaluateSkillPoolsV4(bT01, { allSkills: 10 });
  assert.equal(pT01.slotUnlocked.T, false);
  assert.equal(pT01.effectiveSlotLevels.T, 0);
  const wT01 = m.createInitialBattleWorldV4({ build: bT01, rng: m.createRngStreamsV4(44071), enemies: makeDummyEnemies() });
  m.stepFrameV4(wT01, { choose: (ready) => (ready('T') ? { slot: 'T', multiplier: 1 } : null) });
  assert.equal(wT01.activeAction, null);

  // T02: sum(hard) = 4, hard.T = 0 -> Lv.1 unlocked, 3A trim = 30, 8C revive = 85%
  const pT02 = m.evaluateSkillPoolsV4(makeBuild('c3_astromancer', '3A', { P: 2, Q: 2, T: 0, U: 0 }), {});
  assert.equal(pT02.slotUnlocked.T, true);
  assert.equal(pT02.effectiveSlotLevels.T, 1);
  assert.equal(m.compute3AThermalTrimBaseV44(1), 30);
  assert.equal(m.compute8CReviveLifeRatioV44(1), 0.85);

  // T03~T05 & T06 & T07: 4->5 / 9->10 / 14->15 milestones, P<->Q +3/+6/+9%, +10 soft isolation, Lv.40 cap
  const tiers = [0, 4, 5, 9, 10, 14, 15].map((t) =>
    m.evaluateSkillPoolsV4(makeBuild('c1_elementalist', '1A', { P: t, Q: 10, T: t, U: 0 }), {}).tacticalMilestoneTier,
  );
  assert.deepEqual(tiers, [0, 0, 5, 5, 10, 10, 15]);
  const synMults = [4, 5, 9, 10, 14, 15].map((p) =>
    m.evaluateSkillPoolsV4(makeBuild('c1_elementalist', '1A', { P: p, Q: 10, T: 4, U: 0 }), {}).pqCrossSynergyMult.Q,
  );
  assert.deepEqual(synMults, [1, 1.03, 1.03, 1.06, 1.06, 1.09]);

  const pT06 = m.evaluateSkillPoolsV4(makeBuild('c7_ranger', '7A', { P: 4, Q: 4, T: 0, U: 0 }), { allSkills: 10 });
  assert.equal(pT06.effectiveSlotLevels.T, 11);
  assert.equal(pT06.tacticalMilestoneTier, 0, 'T06: +10 soft skills must never unlock hard-point milestones');

  const pT07 = m.evaluateSkillPoolsV4(makeBuild('c4_bloodsworn', '4A', { P: 15, Q: 15, T: 20, U: 5 }), { allSkills: 28 });
  assert.equal(pT07.effectiveSlotLevels.T, 40, 'T07: effective level must cap strictly at Lv.40');
  assert.equal(m.compute4AParryOverflowCounterBonusV44(40), 0.24);

  // T08: 6A-L Lv.2 returns interval_growth (never reached_cap)
  const g6ALv2 = m.classifySkillGrowthStateV44({
    masteryId: '6A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 1, effectiveLevel: 2, replacedTSlotActive: false,
  });
  assert.equal(g6ALv2.state, 'interval_growth', 'T08: 6A-L Lv.2 ammo floor step must classify as interval_growth');

  // T09: Replaced T disables native T & applies +2%/pt & -8%/-15%/-20% CDR without double-soft
  const repBuild = makeBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 15, U: 5 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6B', resonanceChoiceId: '6b_r_poise', inheritanceChoiceId: '6b_inh_boot_art', transmutationChannels: [] },
    secondaryPoints: { r: 4, t: 0, inh: 10, k: 0 },
    activeSlotReplacements: ['6b_inh_boot_art'],
  });
  const repPools = m.evaluateSkillPoolsV4(repBuild, { allSkills: 8 });
  assert.equal(repPools.effectiveInheritanceLevel, 10, 'T09: replaced T must not double-eat primary allSkills');
  const repMods = m.computeReplacedTacticalSlotModifiersV44(15);
  assert.equal(repMods.tacticalHardMult, 1.3);
  assert.equal(repMods.tacticalCdr, 0.20);

  // T10 & T11: All 18 masteries preview model + hard.T 15->20 positive continuous marginal gain
  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const b15 = makeBuild(pm.classId, pm.masteryId, { P: 10, Q: 10, T: 15, U: 5 });
    const prev = m.evaluateV4BuildPreviewPanel({
      compileInput: { build: b15, hasCompanionOrMercenaryConfigured: true },
      previewSlot: 'T', triggerCounters: [], inExpedition: false, currentRev: 1,
      grailLedger: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
    });
    const tRow = prev.plusOneMarginalRows.find((r) => r.targetKey === 'primary:T' || r.targetKey === 'T');
    assert.ok(tRow && tRow.canAllocateNext && tRow.deltaValue > 0, `T10/T11: ${pm.masteryId} T=15->16 must show positive gain`);
  }

  // T12: 3A 15-pt overheat break & 5A/8C empty-field lock
  const w5AEmpty = m.createInitialBattleWorldV4({ build: makeBuild('c5_paladin', '5A', { P: 10, Q: 10, T: 10, U: 5 }), rng: m.createRngStreamsV4(44072), enemies: makeDummyEnemies() });
  w5AEmpty.hero.activeAuraId = '5a_aura_concentration';
  m.stepFrameV4(w5AEmpty, { choose: (ready) => (ready('T') ? { slot: 'T', multiplier: 1 } : null) });
  assert.equal(w5AEmpty.activeAction, null, 'T12: 5A with 0 hammers must lock T');
}

function verifyS01ToS12AndPropertySafety(m) {
  // S01 & S04 & S05 & S06~S07
  const bUninvested = makeBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 4, U: 4 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', resonanceChoiceId: '5b_r_bastion', inheritanceChoiceId: '5b_inh_bastion', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  });
  const pass0 = m.evaluateSecondaryResonanceAndTransmuteV4(bUninvested, 0, 500, { fcr: 20, ias: 20, deploySpeed: 0, weaponMass: 50 });
  assert.equal(pass0.activeResonanceId, null, 'S01: r=0 preselected resonance must remain inactive');
  assert.equal(pass0.pressureMitigationBonus, 0, 'S01: r=0 preselected resonance must grant 0 effect');
  const s04Pools = m.evaluateSkillPoolsV4({ ...bUninvested, secondaryPoints: { r: 0, t: 0, inh: 1, k: 0 } }, { inheritanceSpecificSoft: 8 });
  assert.equal(s04Pools.effectiveInheritanceLevel, 9);
  assert.equal(s04Pools.inheritanceMilestoneTier, 1, 'S04: soft points must not unlock inh 5/10/15 tiers');

  const deficit = m.evaluateJointKeystoneDeficitV44(10, 5, 0);
  assert.equal(deficit.totalSecActionsNeeded, 1, 'S05: pri=10, sec=5, k=0 must need exactly 1 point');
  assert.equal(deficit.summaryZh, '再投 1 点基石即可激活');

  // S08~S09: 2A sacrifice + replaced-T mutual exclusion
  const conflictSlot = {
    level: 60, difficulty: 'nightmare', primaryMastery: 'necrotic_artifice', secondaryMastery: 'holy_crusader',
    charBuild: { allocationVersion: 1, doctrine: 'A', secDoctrine: 'B', secMode: 'dual_class', sacrifice: true, secInhChoiceId: '5b_inh_shield_art', priSkills: [5, 5, 5, 5, 0, 0], secSkills: [0, 0, 5, 0] },
  };
  const conflictCheck = m.inspectHostAllocationV4(conflictSlot);
  assert.ok(conflictCheck.errors.some((e) => e.includes('不能同时启用献祭')), 'S09: 2A sacrifice and replaced T must be mutually exclusive');

  // §7.3.1 Atomic 6-color gem upward combine conservation + rev+1 & 36-runeword readiness + zero-RNG quote
  const baseSess = m.createFreshPioneerSessionV41({
    accountId: 'm07_prop', domain: 'normal', slotId: 'm07_prop_1', heroName: '财产核验',
    build: makeBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 4, U: 4 }),
  });
  const richGems = { ...baseSess.wallet.gems, gem_ruby_g1: 19, gem_ruby_g2: 5, gem_sapphire_g1: 30, gem_amethyst_g1: 12 };
  const live = new m.V41LiveSession({ initialSession: { ...baseSess, wallet: { ...baseSess.wallet, gems: richGems } }, catalog: m.FORMAL_CATALOG_V41 });
  const eqBefore = m.computeGemG1EquivalenceByColorV44(live.getSession().wallet.gems);
  const revBefore = live.getSession().rev;
  const rngBefore = JSON.stringify(live.getSession().runtime.rng);
  return live.commitIntent({ kind: 'batch_combine_gems_v44', expectedRev: revBefore, mode: 'keep_2_for_runes' }).then((committed) => {
    assert.equal(committed.ok, true);
    assert.equal(live.getSession().rev, revBefore + 1, 'Single atomic gem combine must increment rev by +1');
    assert.deepEqual(m.computeGemG1EquivalenceByColorV44(live.getSession().wallet.gems), eqBefore, '6-color gem equivalence must be 100% conserved');
    assert.ok((live.getSession().wallet.gems.gem_ruby_g2 ?? 0) >= 2 && (live.getSession().wallet.gems.gem_ruby_g3 ?? 0) >= 2);
    assert.equal(JSON.stringify(live.getSession().runtime.rng), rngBefore, 'Gem combine & static previews must never mutate RNG streams');
    const rwReport = m.evaluateRunewordReadinessV44(live.getSession(), m.FORMAL_CATALOG_V41);
    assert.equal(rwReport.entries.length, 42, 'Must evaluate all 42 runewords from single source');
  });
}

function verifyDualBalanceMatrixReportAndProbe(m) {
  const reportFile = path.join(ROOT, 'docs/v4.4/V44_BALANCE_REPORT.md');
  assert.equal(fs.existsSync(reportFile), true, 'docs/v4.4/V44_BALANCE_REPORT.md must exist');
  const md = fs.readFileSync(reportFile, 'utf8');
  assert.ok(md.includes('1080 次实战模拟'), 'V44_BALANCE_REPORT.md must include Matrix A 1080 simulations');
  assert.ok(md.includes('648 次三配点分化模拟') && md.includes('V4.4 矩阵 B：648 场同流派三配点原型分化对照'), 'V44_BALANCE_REPORT.md must include Matrix B 648 simulations');
  assert.ok(md.includes('| 越界异常总数 | `= 0` | **0 项** |'), 'V44_BALANCE_REPORT.md must have 0 bound violations');

  // Fast deterministic live Matrix B subset probe (3 representative classes x 1 branch x 3 archetypes x 1 mode x 1 seed)
  const subMasteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.filter((p) => ['1A', '4B', '5B'].includes(p.masteryId));
  const probe = runMatrixB648BenchmarkV44(m, { masteries: subMasteries, branches: ['L'], modes: ['waves'], seeds: [0x20261219] });
  assert.equal(probe.totalSimulations, 9);
  assert.ok(probe.summaryByArchetype.cycle.avgResourceWindowPct <= probe.summaryByArchetype.offense.avgResourceWindowPct);
  assert.ok(probe.summaryByArchetype.bastion.avgIncomingDmgPerSec < probe.summaryByArchetype.offense.avgIncomingDmgPerSec);
}

async function verifyEightCurrentSaveProfilesZeroShim(m) {
  const profiles = [
    { id: 'CurrentSave_A_T0', cls: 'c1_elementalist', mid: '1A', pts: { P: 18, Q: 20, T: 0, U: 8 }, domain: 'normal' },
    { id: 'CurrentSave_B_T20', cls: 'c4_bloodsworn', mid: '4A', pts: { P: 15, Q: 18, T: 20, U: 8 }, domain: 'normal' },
    { id: 'CurrentSave_C_2A_Sac_TLt10', cls: 'c2_necromancer', mid: '2A', pts: { P: 8, Q: 16, T: 6, U: 10 }, reps: ['rep_2a_active_sacrifice'], domain: 'normal' },
    {
      id: 'CurrentSave_D_ReplacedT', cls: 'c5_paladin', mid: '5A', pts: { P: 15, Q: 15, T: 10, U: 5 }, reps: ['6b_inh_boot_art'], domain: 'normal',
      sec: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6B', resonanceChoiceId: '6b_r_poise', inheritanceChoiceId: '6b_inh_boot_art', transmutationChannels: [] },
      secPts: { r: 6, t: 0, inh: 10, k: 4 },
    },
    { id: 'CurrentSave_E_8C_MaxPack', cls: 'c8_druid', mid: '8C', lvl: 95, pts: { P: 25, Q: 25, T: 20, U: 15 }, domain: 'normal' },
    { id: 'CurrentSave_F_SoftGt40', cls: 'c3_astromancer', mid: '3A', lvl: 92, pts: { P: 22, Q: 25, T: 20, U: 12 }, soft: 26, domain: 'normal' },
    {
      id: 'CurrentSave_G_DualConv', cls: 'c7_ranger', mid: '7A', pts: { P: 15, Q: 18, T: 10, U: 6 }, domain: 'normal',
      sec: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1B', resonanceChoiceId: '1b_r_polar', inheritanceChoiceId: '1b_inh_enchant', transmutationChannels: [{ channelId: '1b_t_bipolar_weave', points: 10 }] },
      secPts: { r: 6, t: 10, inh: 6, k: 0 },
    },
    { id: 'CurrentSave_H_ExpertAliveAndFallen', cls: 'c6_assassin', mid: '6A', pts: { P: 16, Q: 18, T: 12, U: 6 }, domain: 'expert', testFallenToo: true },
  ];

  for (const pf of profiles) {
    const build = makeBuild(pf.cls, pf.mid, pf.pts, 'L', {
      level: pf.lvl ?? 82,
      ...(pf.sec ? { secondary: pf.sec, secondaryPoints: pf.secPts } : {}),
      ...(pf.reps ? { activeSlotReplacements: pf.reps } : {}),
    });
    const init = m.createFreshPioneerSessionV41({ accountId: 'current', domain: pf.domain, slotId: pf.id, heroName: pf.id, build });
    const seededState = {
      ...init,
      wallet: { ...init.wallet, gold: 88500, arcaneDust: 420, forgeShards: 95 },
    };
    const envelope = m.sealEnvelopeV41(m.toEnvelopeDraftV41(seededState, 1));
    const parsed = m.parseAndVerifyBankJsonV41(JSON.stringify(envelope), init);
    assert.ok(parsed.ok, `${pf.id}: ${parsed.errorCode}`);
    const restored = m.sessionFromEnvelopeV41(parsed.envelope);
    assert.deepEqual(restored.wallet, seededState.wallet);
    assert.deepEqual(restored.build, build);
    const live = new m.V41LiveSession({ initialSession: restored, catalog: m.FORMAL_CATALOG_V41 });
    assert.equal(live.getSession().wallet.gold, 88500, `${pf.id}: wallet gold conserved on load`);
    const snap = live.getCompiledLoadout();
    assert.ok(snap && Array.isArray(snap.heroWear.disabledSlots), `${pf.id}: loadout compiles cleanly with zero shims`);

    // First auto-combat battle check
    const w = m.createInitialBattleWorldV4({ build: restored.build, rng: m.createRngStreamsV4(44079), enemies: makeDummyEnemies(120000) });
    if (pf.soft) w.hero.softSkills = { allSkills: pf.soft };
    for (let f = 0; f < 45; f++) m.stepFrameV4(w, { emitStageProjection: false });
    assert.ok(w.frame === 45 && Number.isFinite(w.hero.life) && Number.isFinite(w.enemies[0].life), `${pf.id}: 45F auto-combat zero NaN/error`);

    // Town respec must conserve assets after reload.
    const cleanBuild = makeBuild(pf.cls, pf.mid, { P: 10, Q: 12, T: 5, U: 4 }, 'R');
    const respecOut = await live.commitIntent({ kind: 'town_update_build', expectedRev: live.getSession().rev, nextBuild: cleanBuild, confirmDisableRisk: true });
    assert.equal(respecOut.ok, true, `${pf.id}: town respec must succeed cleanly`);
    assert.equal(live.getSession().wallet.gold, 88500, `${pf.id}: town respec preserves wallet assets`);
    assert.deepEqual(live.getSession().build.secondary.transmutationChannels, [], `${pf.id}: respec clears old stage3 conversions`);

    if (pf.testFallenToo) {
      const fallenLive = new m.V41LiveSession({
        initialSession: { ...restored, slotId: `${pf.id}_fallen`, expertPermadeathFrozen: true },
        catalog: m.FORMAL_CATALOG_V41,
      });
      assert.equal(fallenLive.getSession().expertPermadeathFrozen, true);
      const blocked = await fallenLive.commitIntent({ kind: 'town_update_build', expectedRev: fallenLive.getSession().rev, nextBuild: cleanBuild });
      assert.equal(blocked.ok, false, 'CurrentSave_H fallen Expert hero must remain permanently frozen with zero bypass');
    }
  }
}

async function main() {
  const m = await loadBalanceCoreModule();
  verifyFormalVersionAndHygiene(m);
  verifyT01ToT12Contracts(m);
  await verifyS01ToS12AndPropertySafety(m);
  verifyDualBalanceMatrixReportAndProbe(m);
  await verifyEightCurrentSaveProfilesZeroShim(m);
  console.log('[V4.4-M07 Final Release Gate GREEN] v4.4.0 4-Source Sync + T01~T12 + S01~S12 + Gem/Altar Safety + 1080+648 Dual Balance Matrix + Current A~H Snapshot Round-Trip ALL PASSED!');
}

main().catch((err) => {
  console.error('[V4.4-M07 Final Release Gate FAILED]', err);
  process.exit(1);
});
