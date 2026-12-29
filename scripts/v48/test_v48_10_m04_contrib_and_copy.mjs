#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M04 (W07) Deterministic Gate 10:
 *  1. 750F (30s) bounded incremental window exact entry/retention/expiry at F, F+749, F+750 & '暂无样本' zero-denominator rule
 *  2. T20 accounting: overkill truncation, effective heal (no overheal), actual shield absorbed vs granted,
 *     control count, actual mana paid, inheritance exclusion from gear rows, and TriggerBook gate conservation
 *  3. Gear swap UID isolation (old source never attributed to new item, old label preserved) & hero switch clear
 *  4. Unified player copy & invalid-reason diagnostics across Inspector, Battle Details, Grail, Codex & Search Aliases
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../..');

function loadW07Bundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-w07-'));
  const stub = path.join(tmp, 'vs.mjs');
  fs.writeFileSync(stub, 'export default {};\n');
  const out = path.join(tmp, 'w07.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': stub },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43';
        export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4';
        export * from './src/ui-shell/controllers/v41ItemFormatterZh';
        export * from './src/ui-shell/controllers/playerCatalog';
        export * from './src/ui-shell/controllers/v48TriggerInspectAndContribUi';
        export * from './src/ui-shell/controllers/skillPointBreakdownV43';
      `,
    },
  });
  return { mod: createRequire(import.meta.url)(out), cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

function mkBuild(primaryClassId = 'c1_elementalist', primaryMasteryId = '1A', level = 85) {
  return {
    level, normalMilestonesCleared: 5, primaryClassId, primaryMasteryId,
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 200, dex: 200, vit: 200, ene: 200 },
    activeSlotReplacements: [],
  };
}

function mkCatalogInstance(m, uid, catalogId) {
  const entry = m.getEndgameCatalogEntryByIdV41(catalogId);
  assert.ok(entry, `Missing catalog entry ${catalogId}`);
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const fixed = entry.fixedAffixIds.map((aid) => {
    const fam = m.getAffixFamilyByIdV41(aid);
    const [lo, hi] = fam.tierRanges[3];
    return { affixId: aid, scope: fam.scope, tier: 4, reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload(Math.round((lo + hi) / 2)) };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: entry.rarity, itemLevel: 80,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 24, maxInitialFp: 32, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: true, affixes: fixed,
    totalGoldInvested: 120, totalDustInvested: 15, dropSalvageGold: 40, dropSalvageDust: 5,
    catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
  };
}

function verify750FBoundaryAndZeroSampleRule(m) {
  const win = m.createTriggerContributionWindowV48();
  const tid = 'hero:itm_surge_1:catalog:v41_uniq_c1_surge_gloves:proc_arc_bolt';
  const active = [{ triggerId: tid, effectId: 'proc_arc_bolt' }];

  // Zero sample before any event -> null rates -> '暂无样本' (never '0%' or '0.0%')
  const s0 = m.exportTriggerContributionWindowSnapshotV48(win, 10, active);
  assert.equal(s0.rows.length, 1);
  assert.equal(s0.rows[0].actualTriggerRate, null);
  assert.equal(s0.rows[0].conditionalHitRate, null);
  assert.equal(s0.rows[0].damageShareRatio, null);
  assert.equal(m.formatTriggerRateOrNoSampleZhV48(s0.rows[0].actualExecuted, s0.rows[0].theoreticalOpportunities), '暂无样本');
  assert.equal(m.formatTriggerRateOrNoSampleZhV48(s0.rows[0].actualExecuted, s0.rows[0].qualifiedCandidates), '暂无样本');
  assert.equal(m.formatTriggerRateOrNoSampleZhV48(s0.rows[0].postMitDamage, s0.totalAllyPostMitDamage), '暂无样本');

  // Record first event at frame F = 100
  const F = 100;
  m.recordWindowAllyDamageV48(win, F, 1000);
  m.recordWindowTriggerGateOutcomeV48(win, F, tid, 'proc_arc_bolt', 'opportunity');
  m.recordWindowTriggerGateOutcomeV48(win, F, tid, 'proc_arc_bolt', 'qualified');
  m.recordWindowTriggerGateOutcomeV48(win, F, tid, 'proc_arc_bolt', 'executed', 3);
  m.recordWindowTriggerCombatOutcomeV48(win, F, tid, 'proc_arc_bolt', { postMitDamage: 250 });

  // 1) At F = 100: entered
  const atF = m.exportTriggerContributionWindowSnapshotV48(win, F, active);
  assert.equal(atF.rows[0].actualExecuted, 1);
  assert.ok(Math.abs(atF.rows[0].postMitDamage - 250) <= 1e-9);
  assert.ok(Math.abs(atF.rows[0].damageShareRatio - 0.25) <= 1e-9);
  assert.equal(atF.rows[0].actualManaPaid, 3);

  // 2) At F + 749 = 849: retained
  const atF749 = m.exportTriggerContributionWindowSnapshotV48(win, F + 749, active);
  assert.equal(atF749.rows[0].actualExecuted, 1, 'F+749 must retain frame F entry');
  assert.ok(Math.abs(atF749.rows[0].postMitDamage - 250) <= 1e-9);
  assert.ok(Math.abs(atF749.rows[0].damageShareRatio - 0.25) <= 1e-9);

  // 3) At F + 750 = 850: expired -> reverts cleanly to '暂无样本'
  const atF750 = m.exportTriggerContributionWindowSnapshotV48(win, F + 750, active);
  assert.equal(atF750.rows[0].actualExecuted, 0, 'F+750 must expire frame F entry');
  assert.equal(atF750.rows[0].postMitDamage, 0);
  assert.equal(atF750.totalAllyPostMitDamage, 0);
  assert.equal(atF750.rows[0].actualTriggerRate, null);
  assert.equal(atF750.rows[0].conditionalHitRate, null);
  assert.equal(atF750.rows[0].damageShareRatio, null);
  assert.equal(m.formatTriggerRateOrNoSampleZhV48(atF750.rows[0].actualExecuted, atF750.rows[0].theoreticalOpportunities), '暂无样本');

  // Bounded ring capacity over 2200 frames
  for (let f = 900; f < 3100; f++) {
    m.recordWindowAllyDamageV48(win, f, 10);
    m.recordWindowTriggerGateOutcomeV48(win, f, tid, 'proc_arc_bolt', 'opportunity');
  }
  const sEnd = m.exportTriggerContributionWindowSnapshotV48(win, 3099, active);
  assert.equal(win.buckets.length, 750);
  assert.equal(sEnd.rows[0].theoreticalOpportunities, 750);
  assert.ok(Math.abs(sEnd.totalAllyPostMitDamage - 7500) <= 1e-6);
}

function verifyT20AccountingHealShieldControlAndInheritance(m) {
  const cat = m.FORMAL_CATALOG_V41;
  const satchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  const frostArmor = mkCatalogInstance(m, 'u_frost_1', 'v41_uniq_c1_frostfire_mantle');
  const cathShield = mkCatalogInstance(m, 'u_cath_1', 'v41_set_cathedral_shield');
  const surgeGloves = mkCatalogInstance(m, 'u_surge_1', 'v41_uniq_c1_surge_gloves');
  const b = mkBuild('c5_paladin', '5B', 85);
  const snap = m.compileLoadoutToBattleWorldV4({
    build: b, equippedBySlot: { bodyArmor: frostArmor, offHand: cathShield, gloves: surgeGloves }, relicSatchel: satchel, catalog: cat,
  });
  const w = m.createInitialBattleWorldV4({
    build: b, rng: m.createRngStreamsV4(480701),
    enemies: [
      { id: 'e_overkill', x: 1.5, y: 0, life: 1, maxLife: 2000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 120, attackIntervalFrames: 10, deathSettled: false },
      { id: 'e_tank', x: 2.2, y: 0, life: 20000, maxLife: 20000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 140, attackIntervalFrames: 10, deathSettled: false },
    ],
  });
  m.syncEquipmentEffectsV41(w, snap);
  w.triggers.push({
    triggerId: 'inh_secondary_test_arc', effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: 50,
    hook: 'on_effective_hit', allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 2,
    personalIcdFrames: 10, independentManaCost: 0, baseChance: 1.0, damageScalar: 100, element: 'light',
  });
  m.snapshotSessionTriggerSourceLabelsV48(w, { equippedBySlot: { bodyArmor: frostArmor, offHand: cathShield, gloves: surgeGloves }, relicSatchel: satchel });
  w.frame = 20;
  w.hero.maxLife = 2000;
  w.hero.life = 1990; // Only 10 HP missing -> proc_holy_pulse 2.5% (50) must truncate to effectiveHeal = 10!
  w.hero.liveArmor = 4000;
  w.hero.mana = 500;
  w.hero.maxMana = 500;

  // 1) Fire inheritance + surge proc_arc_bolt against 1-HP e_overkill + e_tank
  const surgeTrig = w.triggers.find((t) => t.effectId === 'proc_arc_bolt' && t.triggerId.startsWith('hero:'));
  surgeTrig.baseChance = 1.0;
  m.drainTriggerQueueV4(w, [{
    frame: 20, eventSeq: 1, rootId: 'r_hit_1', hook: 'on_effective_hit', originKind: 'direct_action',
    baseKind: 'B', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1,
    hasValidTarget: true, targetId: 'e_overkill', targetAliveV48: true,
  }]);
  assert.equal(w.enemies[0].life, 0, '1-HP enemy truncated to 0 without negative HP');

  // 2) Fire block reaction -> triggers proc_holy_pulse (effectiveHeal = 10, no overheal) & uniq_c1_shield_frost (chills living e_tank + grants 240 shield)
  const holyTrig = w.triggers.find((t) => t.effectId === 'proc_holy_pulse');
  holyTrig.baseChance = 1.0;
  m.drainTriggerQueueV4(w, [{
    frame: 20, eventSeq: 2, rootId: 'r_blk_1', hook: 'on_block', originKind: 'direct_action',
    baseKind: 'B', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1,
    hasValidTarget: true, targetId: 'e_tank', targetAliveV48: true,
  }]);
  m.recordWindowAllyDamageV48(w.triggerContribWindowV48, 20, 20000 - w.enemies[1].life + 1);

  const sGrant = m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, 20, w.triggers);
  assert.equal(sGrant.rows.some((r) => r.triggerId === 'inh_secondary_test_arc'), false, 'Inheritance must NOT appear as gear trigger row');
  const holyRow = sGrant.rows.find((r) => r.effectId === 'proc_holy_pulse');
  assert.ok(Math.abs(holyRow.effectiveHeal - 10) <= 1e-6, `Overheal excluded: expected 10, got ${holyRow.effectiveHeal}`);
  const frostRow = sGrant.rows.find((r) => r.effectId === 'uniq_c1_shield_frost');
  assert.equal(frostRow.shieldGranted, 240);
  assert.equal(frostRow.shieldAbsorbed, 0, 'Shield grant alone must report 0 absorbed');
  assert.equal(frostRow.controlCount, 1, 'Chilling living e_tank increments controlCount by 1');

  // 3) Simulate partial frost shield absorption (95 absorbed out of 240) and subsequent expiry
  const cStub = { hero: { absorbShield: w.hero.shield, hp: w.hero.life, mana: w.hero.mana, mp: w.hero.mana } };
  m.applyV41HeroIncomingHitDefenseV4(cStub, { v41_dodge_pct: 0, shield_block_pct: 0, v41_weapon_parry_pct: 0 }, 95, 0, true, w);
  const sAfterHit = m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, 21, w.triggers);
  const frostAfterHit = sAfterHit.rows.find((r) => r.effectId === 'uniq_c1_shield_frost');
  assert.equal(frostAfterHit.shieldAbsorbed, 95, 'Actual absorbed damage recorded');
  // Stop enemy attacks and advance past 125F shield duration so unconsumed 145 expires without being hit
  w.enemies[1].life = 0;
  for (let step = 0; step < 130; step++) m.stepFrameV4(w, { emitStageProjection: false });
  const sAfterExp = m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, w.frame, w.triggers);
  const frostAfterExp = sAfterExp.rows.find((r) => r.effectId === 'uniq_c1_shield_frost');
  assert.equal(frostAfterExp.shieldAbsorbed, 95, 'Expired unconsumed shield must NOT inflate shieldAbsorbed');

  // TriggerBook gate conservation check across all rows
  for (const r of sAfterExp.rows) {
    const sumGates = r.qualifiedCandidates + r.lossByCooldown + r.lossByBudget + r.lossByInsufficientCost + r.lossByReentrancyOrInvalidTarget;
    assert.equal(r.theoreticalOpportunities, sumGates, `${r.triggerId} opportunity conservation`);
    assert.equal(r.qualifiedCandidates, r.actualExecuted + r.lossByProcMiss, `${r.triggerId} qualified conservation`);
  }
}

function verifyGearSwapUidIsolationAndHeroSwitchClear(m) {
  const cat = m.FORMAL_CATALOG_V41;
  const satchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  const b = mkBuild('c1_elementalist', '1A', 85);
  const glovesA = mkCatalogInstance(m, 'uid_gloves_old', 'v41_uniq_c1_surge_gloves');
  const glovesB = mkCatalogInstance(m, 'uid_gloves_new', 'v41_uniq_c4_crimson_gauntlets');
  const w = m.createInitialBattleWorldV4({
    build: b, rng: m.createRngStreamsV4(480702),
    enemies: [{ id: 'e0', x: 2.0, y: 0, life: 9000, maxLife: 9000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 10, attackIntervalFrames: 25, deathSettled: false }],
  });
  const snapA = m.compileLoadoutToBattleWorldV4({ build: b, equippedBySlot: { gloves: glovesA }, relicSatchel: satchel, catalog: cat });
  m.syncEquipmentEffectsV41(w, snapA);
  m.snapshotSessionTriggerSourceLabelsV48(w, { equippedBySlot: { gloves: glovesA }, relicSatchel: satchel });
  w.triggers[0].baseChance = 1.0;
  w.frame = 50;
  m.drainTriggerQueueV4(w, [{
    frame: 50, eventSeq: 1, rootId: 'r_old', hook: 'on_effective_hit', originKind: 'direct_action',
    baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1,
    hasValidTarget: true, targetId: 'e0', targetAliveV48: true,
  }]);
  m.recordWindowAllyDamageV48(w.triggerContribWindowV48, 50, 500);

  // Swap to glovesB: new item must NOT inherit old item's hits; old item keeps its original name marked unequipped
  const snapB = m.compileLoadoutToBattleWorldV4({ build: b, equippedBySlot: { gloves: glovesB }, relicSatchel: satchel, catalog: cat });
  m.syncEquipmentEffectsV41(w, snapB);
  m.snapshotSessionTriggerSourceLabelsV48(w, { equippedBySlot: { gloves: glovesB }, relicSatchel: satchel });
  const sSwapped = m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, 55, w.triggers);
  const newRow = sSwapped.rows.find((r) => r.currentlyEquipped);
  const oldRow = sSwapped.rows.find((r) => !r.currentlyEquipped);
  assert.equal(newRow.actualExecuted, 0, 'New item starts with 0 executions');
  assert.equal(newRow.actualTriggerRate, null, 'New item shows 暂无样本');
  assert.equal(oldRow.actualExecuted, 1, 'Old item retains its own historical execution');
  const oldTitle = m.resolveTriggerInstanceDisplayTitleZhV48(oldRow);
  const newTitle = m.resolveTriggerInstanceDisplayTitleZhV48(newRow);
  assert.ok(oldTitle.includes('感电脉搏护手') && oldTitle.includes('已卸下'), `Old title preserved: ${oldTitle}`);
  assert.ok(newTitle.includes('沸血断筋战手') && !newTitle.includes('感电脉搏护手'), `New title isolated: ${newTitle}`);

  // Hero switch clears window immediately
  m.clearTriggerContributionWindowV48(w.triggerContribWindowV48);
  const sCleared = m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, 56, []);
  assert.equal(sCleared.rows.length, 0);
  assert.equal(sCleared.totalAllyPostMitDamage, 0);
}

const FORBIDDEN_RAW_TOKENS = [
  'on_effective_hit', 'on_ailment_catalysis', 'on_shield_broken', 'proc_arc_bolt', 'proc_frost_nova',
  'proc_holy_pulse', 'rw_thunder_sky_arc', 'uniq_c1_shield_frost', 'proc_parry_riposte', 'proc_dodge_shadow_dart',
  'proc_kill_soul_feast', 'proc_catalysis_spore_bloom', 'allowedBases', 'personalIcdFrames', 'independentManaCost',
  'manaTacticalFloor', 'allyDefenseAuraAuthorized', 'damageScalar', 'Ckill', 'liveArmor',
];

function assertZeroRawTokens(text, label) {
  for (const tok of FORBIDDEN_RAW_TOKENS) {
    assert.equal(text.includes(tok), false, `${label} leaked raw field token "${tok}"`);
  }
}

function verifyPlayerCopyParityAndInvalidReasons(m) {
  const base = m.createWikiBaselineContextV43('5A');
  const ctx = m.buildLiveSkillEvalContextV43('5A', { level: 20 }, {
    v41SpellAddedFlat: [0, 100, 0, 0, 0, 16], v41SpellAddedFlatSum: 116, inc_dmg_by_elem: { magic: 10 },
  }, 'L', true, base.effLevels, base.hardRanks);
  const p = m.buildSlotPointPreviewV43(ctx, 'P', 1, 2);
  for (const [i, text] of [p.atCur, p.atPlus1, p.atPlus2].entries()) {
    const pulse = (24 + 1.56 * 20 + 4.3 * (1 + i) + 16 * 2.3) * 1.10 * 1.165 * 1.22;
    assert.ok(text.includes(`${Math.round(pulse)} 魔伤`), text);
  }
  assert.match(m.buildSlotPointPreviewV43(ctx, 'Q', 1, 0).atCur, /85%/);
  assert.doesNotMatch(m.buildSlotPointPreviewV43({ ...ctx, branch: 'R' }, 'Q', 1, 0).atCur, /引爆/);
  const mine = { ...m.createWikiBaselineContextV43('6A'), branch: 'R' };
  const blast = m.buildSlotPointPreviewV43(mine, 'Q', 1, 1);
  assert.doesNotMatch(blast.atCur, /直伤/);
  assert.match(blast.atCur, /88.4%/);
  assert.match(blast.atPlus1, /91.8%/);
  const kick = { ...m.createWikiBaselineContextV43('6B'), branch: 'L', awakened: true };
  assert.match(m.buildSlotPointPreviewV43(kick, 'T', 1, 0).atCur, /3 秒/);
  assert.match(m.buildSlotPointPreviewV43(kick, 'Q', 1, 0).atCur, /2 珠.*28%/);
  for (const entry of m.V48_REPRESENTATIVE_CATALOG_MANIFEST) {
    const card = m.describeGrantedTriggerForPlayerV48(entry.grantedTrigger);
    assertZeroRawTokens(card.summaryLineZh, `${entry.id} summary`);
    assert.ok(card.icdSecondsZh.includes('秒'), `${entry.id} ICD must be in seconds`);
    if (entry.category !== 'runeword' && entry.triggerOrigin !== 'set_3pc_bonus') {
      const catId = entry.id === 'v41_set_cathedral' ? 'v41_set_cathedral_shield' : entry.id;
      const inst = mkCatalogInstance(m, `insp_${catId}`, catId);
      const tipHtml = m.renderFullItemTooltipHtmlV41(inst, { v41_set_cathedral: 3 });
      const grailBox = m.renderCatalogEntryTriggerBoxHtmlV48(m.getEndgameCatalogEntryByIdV41(catId));
      const codexRows = m.playerCatalog({ keyword: inst.catalogRefId });
      assert.ok(tipHtml.includes('装备特效') && tipHtml.includes(card.effectTitleZh), `${catId} inspector box`);
      assert.ok(grailBox.includes(card.effectTitleZh), `${catId} Grail shared effect title`);
      assert.ok(codexRows.some((r) => r.summaryText.includes(card.effectTitleZh)), `${catId} Codex shared effect title`);
      assertZeroRawTokens(tipHtml.replace(/data-v48-[a-z0-9-]+="[^"]*"/g, ''), `${catId} inspector visible copy`);
    }
  }
  // Explicit invalid / restriction reasons
  const specOf = (id) => m.V48_REPRESENTATIVE_CATALOG_MANIFEST.find((e) => e.id === id).grantedTrigger;
  const mercDefOnly = m.describeGrantedTriggerForPlayerV48(specOf('v46_rw_exile_vow'), { actor: 'merc', allyDefenseAuraAuthorized: true, allyAuraAuthorized: false });
  assert.ok(mercDefOnly.invalidReasonsZh.some((r) => r.includes('仅向先驱共享防御光环')));
  const mercUnauth = m.describeGrantedTriggerForPlayerV48(specOf('v41_rw_a4_blood_echo'), { actor: 'merc', allyAuraAuthorized: false });
  assert.ok(mercUnauth.invalidReasonsZh.some((r) => r.includes('未获协同光环授权')));
  const badCarrier = m.describeGrantedTriggerForPlayerV48(specOf('v41_rw_c4_thunder_sky'), { actor: 'hero', build: mkBuild('c1_elementalist', '1A', 80) });
  assert.ok(badCarrier.invalidReasonsZh.some((r) => r.includes('仅限兵刃攻击')));
  const setSpec = specOf('v41_set_2B_venom_ossuary');
  const set2of3 = m.describeGrantedTriggerForPlayerV48(setSpec, { actor: 'hero', isSetThreePieceBonus: true, activeSetCount: 2 });
  assert.ok(set2of3.invalidReasonsZh.some((r) => r.includes('2/3')));
  assert.ok(m.resolveSearchAliasTermsV47('毒镖').includes('影遁双毒镖'));
  assert.ok(m.resolveSearchAliasTermsV47('ICD').includes('触发冷却'));
}

const loaded = loadW07Bundle();
try {
  verify750FBoundaryAndZeroSampleRule(loaded.mod);
  verifyT20AccountingHealShieldControlAndInheritance(loaded.mod);
  verifyGearSwapUidIsolationAndHeroSwitchClear(loaded.mod);
  verifyPlayerCopyParityAndInvalidReasons(loaded.mod);
  console.log('[V4.8 M04 Gate 10 GREEN] 750F contribution window (F/F+749/F+750), T20 accounting, swap/switch isolation & unified player copy verified.');
} finally {
  loaded.cleanup();
}
