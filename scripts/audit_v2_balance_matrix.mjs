#!/usr/bin/env node
/**
 * Core-Sim v2 invariants, reachable BP estimates and regression matrix.
 * The three synthetic loadouts are not a calibration report.
 */

import assert from 'node:assert';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const cand of [
    'esbuild',
    '/opt/react-compiler/node_modules/esbuild',
    '/app/node_modules/esbuild',
  ]) {
    try {
      return req(cand);
    } catch {}
  }
  throw new Error('esbuild not found.');
}

const esbuild = loadEsbuild();
const bundleRes = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/core-sim/v2/index.ts')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
});

const mod = { exports: {} };
vm.runInNewContext(bundleRes.outputFiles[0].text, {
  module: mod,
  exports: mod.exports,
  console,
  Math,
});

const V2 = mod.exports;

const stats = V2.createEmptyAggregatedStatsV2();
const dummy = { id: 'dummy', name: '木桩', tier: 'normal', curHp: 100000, maxHp: 100000, resistances: V2.createZeroElementVector6() };
const fireRes = (fire, strip = 0, sunder = false, pierce = 0) => V2.resolveEnemyEffectiveResV2(
  { ...dummy, resistances: { fire } }, 'fire', { ...stats, pierce_fire: pierce },
  { stripByElem: { fire: strip }, sunderElements: sunder ? ['fire'] : [] }
);
assert.equal(fireRes(99).mitigationMult, 0.01);
assert.equal(fireRes(99.5).effectiveRes, 99.5);
assert.equal(fireRes(110, 50, false, 99).mitigationMult, 0);
assert.equal(fireRes(110, 55, false, 4).effectiveRes, 95);
assert.equal(fireRes(110, 55, true, 4).effectiveRes, 80);
assert.equal(fireRes(90, 55, false, 4).effectiveRes, 31);

const routes = { primaryMastery: 'storm_sorcery', secondaryMastery: 'zealot_penitent', priDoctrine: 'A', secDoctrine: 'A' };
const makeBuild = (passiveDistribution) => V2.createStandardEndgameBuildV2({ ...routes, passiveDistribution });
assert.throws(() => makeBuild([12, 12, 12, 0]), /Invalid secondary ranks/);
assert.throws(() => makeBuild([12, 12, 0, 1]), /Invalid secondary ranks/);
assert.throws(() => makeBuild([0.5, 0, 0, 0]), /Invalid secondary ranks/);
const invalid = makeBuild([12, 12, 0, 0]);
invalid.secRanks.sec_pen_a_s2 = 1;
assert.throws(() => V2.aggregateBuildStatsV2({ build: invalid }), /Invalid secondary ranks/);

const martial = V2.getPrimaryDoctrineV2('zealot_penitent', 'A');
const attack = { ...martial.slots.aoe, flatDamageCurve: { baseAtLv1: 0 }, weaponScaleAtLv1: 1, procCoeff: 1 };
const hitInput = {
  skill: attack, effectiveSlvl: 1, primaryAttribute: 'str', attributeValues: {}, avgWeaponDamage: 100,
  stats, synergy: { ...martial.synergy, steadyClassMechMore: 1 }, hardRanks: {},
  secConversionElem: null, secAllocatedPts: 0, enemy: dummy, rollMode: 'expected',
};
const hit = (overrides) => V2.resolveFourBucketSkillHitV2({ ...hitInput, ...overrides });
const fury = { stats: { ...stats, inc_melee_lowlife_pct: 50 }, skill: { ...attack, tags: ['Melee'] } };
assert.equal(hit(fury).directDamagePerAction, 100);
assert.equal(hit({ ...fury, heroHpRatio: 0.35 }).directDamagePerAction, 150);
assert.equal(hit({ ...fury, heroHpRatio: 0.36 }).directDamagePerAction, 100);
const mixed = { addedDamage: { fire: 50 }, stats: { ...stats, ks_elem_overload: 1, crit_pct: 85, inc_dmg_fire: 100 } };
assert.equal(hit(mixed).directDamagePerAction, 232);
assert.equal(hit({ ...mixed, enemy: { ...dummy, resistances: { fire: 100 } } }).directDamagePerAction, 100);
assert.equal(hit({ ...mixed, skill: { ...attack, procCoeff: 0 } }).directDamagePerAction, 232);
assert.equal(hit({ ...mixed, skill: { ...attack, addedDamageScale: 0.5 } }).directDamagePerAction, 166);
const converted = hit({ ...mixed, secConversionElem: 'cold', secAllocatedPts: 24 });
assert.equal(converted.baseByElement.phys, 70);
assert.equal(converted.baseByElement.fire, 35);
assert.equal(converted.baseByElement.cold, 45);
const six = { phys: 12, fire: 3, cold: 8, light: 15, magic: 1, poison: 5 };
const typed = hit({ weaponDamage: six, addedDamage: { magic: 4 }, stats: { ...stats, inc_dmg_poison: 100 } });
assert.deepStrictEqual({ ...typed.baseByElement }, { ...six, magic: 5 });
assert.equal(typed.directDamagePerAction, 53);
const spell = { ...attack, tags: ['Spell'], speedDriver: 'fcr', weaponScaleAtLv1: 0, weaponScalePerLvl: 0, baseFrames: 16, flatDamageCurve: { baseAtLv1: 100 } };
assert.equal(hit({ skill: spell, addedDamage: { light: 10 } }).directDamagePerAction, 110);
const fast = hit({ skill: spell, stats: { ...stats, fcr_pct: 100 } });
assert.equal(fast.directDamagePerAction, 100);
assert.ok(fast.actionsPerSecond > hit({ skill: spell }).actionsPerSecond);
const crit = { ...stats, crit_pct: 85, crit_mult_bonus_pct: 22 };
assert.equal(hit({ stats: crit }).directDamagePerAction, 161.2);
const rolls = [0, 0.99];
const actual = hit({ stats: crit, skill: { ...attack, strikesPerAction: 2 }, rollMode: 'stochastic', rng: () => rolls.shift() });
assert.equal(actual.directDamagePerAction, 272);
assert.equal(actual.criticalStrikes, 1);
const cb = { stats: { ...crit, cb_pct: 200 }, enemy: { ...dummy, resistances: { phys: 50 } }, rollMode: 'stochastic', rng: () => 0 };
assert.equal(hit(cb).cbDamagePerAction, 300);
assert.equal(hit({ ...cb, enemy: { ...dummy, curHp: 500 } }).cbDamagePerAction, 50);
assert.equal(hit({ ...cb, skill: { ...attack, strikesPerAction: 4, procCoeff: 2 } }).cbDamagePerAction, 300);
assert.equal(hit({ ...cb, skill: { ...attack, procCoeff: -1 } }).cbDamagePerAction, 0);
for (const source of ['trigger', 'dot', 'minion']) {
  assert.equal(hit({ ...cb, source }).cbDamagePerAction, 0);
  assert.equal(hit({ ...mixed, source }).directDamagePerAction, 200);
}

// ==================== 1. REACHABLE ALLOCATIONS ====================
const plugins = V2.listMasteryPluginsV2();
assert.strictEqual(plugins.length, 8, '8 core MasteryPluginV2 registered');

const budgetAudit = V2.auditAllMasteryBudgetsV2(plugins);
console.log('=== [Part 1] 24-point reachable builds (provisional BP, not calibrated) ===');
for (const r of budgetAudit.reports) {
  console.log(
    `  [${r.passed ? 'PASS' : 'FAIL'}] ${r.masteryId}:${r.doctrineCode} (${r.title}) | n=${r.allocationCount} | estimated BP: min=${r.min24.estimatedBp} [${r.min24.ranks}] standard=${r.standard24.estimatedBp} max=${r.max24.estimatedBp} [${r.max24.ranks}]`
  );
  if (!r.passed) {
    console.error('    Violations:', r.violations);
  }
}
assert.strictEqual(budgetAudit.allPassed, true, 'All secondary doctrines must pass legality checks');
for (const inflate of [
  spec => { spec.manifestation.basePulsePower = 1e12; },
  spec => { spec.manifestation.passiveBonusesAt18[0].value = 1e6; },
  spec => { spec.crossSkill.powerPerEffRank = 1e6; },
]) {
  const spec = structuredClone(V2.getSecondaryDoctrineV2('storm_sorcery', 'A'));
  inflate(spec);
  assert.equal(V2.auditSecondaryDoctrineBudgetV2('storm_sorcery', spec).passed, false);
}

const infCount = { Tempest: 0, Cataclysm: 0, Slaughter: 0, Bastion: 0 };
const elemCount = { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
for (const p of plugins) {
  for (const sd of Object.values(p.secDoctrines)) {
    infCount[sd.infusionTag] += 1;
    elemCount[sd.conversionElement] += 1;
  }
}
assert.deepStrictEqual(
  infCount,
  { Tempest: 4, Cataclysm: 4, Slaughter: 4, Bastion: 4 },
  'InfusionArchetypeTag must be uniformly 4+4+4+4 across 16 secondary doctrines'
);
assert.deepStrictEqual(
  elemCount,
  { phys: 4, light: 3, magic: 3, cold: 2, fire: 2, poison: 2 },
  '6-element secondary conversion coverage must match approved 4/3/3/2/2/2 distribution'
);

// ==================== 2. SYNTHETIC SINGLE-ELEMENT LOADOUTS ====================
function getDominantElement(weights) {
  let bestEl = 'phys';
  let bestW = -1;
  for (const [el, w] of Object.entries(weights)) {
    if (w > bestW) {
      bestW = w;
      bestEl = el;
    }
  }
  return bestEl;
}

function buildTierLoadout(tier, mainElem, usesShield) {
  const pierceKey = `pierce_${mainElem}`;
  const incKey = `inc_dmg_${mainElem}`;
  if (tier === 'starter') {
    return {
      level: 32,
      secPts: 6,
      avgWep: 68,
      hasShield: usesShield,
      baseBlk: usesShield ? 42 : 0,
      gear: {
        all_skills: 1,
        inc_dmg_all: 35,
        [incKey]: 20,
        fcr_pct: 20,
        ias_pct: 20,
        all_res_pct: 25,
        crit_pct: 8,
        cb_pct: 5,
      },
      oskills: [],
    };
  }
  if (tier === 'midgame') {
    return {
      level: 72,
      secPts: 18,
      avgWep: 175,
      hasShield: usesShield,
      baseBlk: usesShield ? 48 : 0,
      gear: {
        all_skills: 5,
        inc_dmg_all: 110,
        [incKey]: 50,
        [pierceKey]: 14,
        fcr_pct: 50,
        ias_pct: 50,
        all_res_pct: 55,
        crit_pct: 20,
        cb_pct: 15,
        phys_dr_pct: 6,
        keystone_synergy_pct: 18,
      },
      oskills: [],
    };
  }
  return {
    level: 90,
    secPts: 24,
    avgWep: 320,
    hasShield: usesShield,
    baseBlk: usesShield ? 54 : 0,
    gear: {
      all_skills: 12,
      inc_dmg_all: 185,
      [incKey]: 95,
      [pierceKey]: 32,
      fcr_pct: 85,
      ias_pct: 85,
      all_res_pct: 75,
      crit_pct: 42,
      crit_mult_bonus_pct: 18,
      cb_pct: 24,
      phys_dr_pct: 12,
      keystone_synergy_pct: 42,
    },
    oskills: [
      {
        itemId: 'rw_cta_swap',
        itemName: '战争召唤 (CTA)',
        slotGroup: 'weapon_swap',
        oskillId: 'oskill_battle_orders',
        rawGrantedLevel: 5,
      },
    ],
  };
}

const boss0Res = {
  id: 'boss_0res',
  name: '0抗标准首领木桩',
  tier: 'boss',
  curHp: 450000,
  maxHp: 450000,
  resistances: { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 },
};

const hellPackEnemy = {
  id: 'hell_pack_5',
  name: '地狱标准五目标怪群',
  tier: 'normal',
  curHp: 65000,
  maxHp: 65000,
  resistances: { phys: 35, fire: 50, cold: 50, light: 50, magic: 35, poison: 50 },
};

for (const tier of ['starter', 'midgame', 'endgame']) {
  let totalCombos = 0;
  let sameTypeWinsOn0ResCount = 0;
  let maxEhpRatio = 0;
  let pureSingleRouteChecks = 0;
  let crossTypeBreaksImmuneCount = 0;
  let crossTypeImmuneChecks = 0;
  let sameTypeBlockedByImmuneCount = 0;
  let sameTypeImmuneChecks = 0;
  let maxBossRatio = 0;
  let maxPackRatio = 0;

  if (tier === 'endgame') {
    console.log('\n=== [Part 2] Endgame Lv.90 224-Combination Regression Summary ===');
  }

  for (const pri of plugins) {
    for (const priDoc of Object.values(pri.doctrines)) {
      const domElemSingle = getDominantElement(priDoc.slots.single.baseDamageWeights);
      const domElemAoe = getDominantElement(priDoc.slots.aoe.baseDamageWeights);
      const usesShield =
        priDoc.slots.single.tags.includes('Shield') || priDoc.slots.aoe.tags.includes('Shield');
      const loadout = buildTierLoadout(tier, domElemSingle, usesShield);

      const bossDpsList = [];
      const packDpsList = [];
      const ehpList = [];
      const sameBossDps = [];
      const crossBossDps = [];

      const immuneElite = {
        id: 'immune_elite',
        name: '主系百抗单免精英',
        tier: 'elite',
        curHp: 160000,
        maxHp: 160000,
        resistances: {
          phys: 35,
          fire: 40,
          cold: 40,
          light: 40,
          magic: 35,
          poison: 40,
          [domElemSingle]: 110,
        },
      };

      for (const sec of plugins) {
        if (sec.id === pri.id) continue;
        for (const secDoc of Object.values(sec.secDoctrines)) {
          totalCombos += 1;
          const build = V2.createStandardEndgameBuildV2({
            primaryMastery: pri.id,
            secondaryMastery: sec.id,
            priDoctrine: priDoc.code,
            secDoctrine: secDoc.code,
            level: loadout.level,
            secondaryPointsCap: loadout.secPts,
          });

          assert.equal([...Object.values(build.priRanks), ...Object.values(build.secRanks)].reduce((a,b) => a+b), loadout.level);
          assert.equal(Object.values(build.stats).reduce((a,b) => a+b), 5 * loadout.level);
          const bossInput = {
            build,
            activeSlotRole: 'single',
            avgWeaponDamage: loadout.avgWep,
            weaponDamage: { [domElemSingle]: loadout.avgWep },
            addedDamage: { [domElemSingle]: tier === 'endgame' ? 95 : 0 },
            gearStats: loadout.gear,
            hasEquippedShield: loadout.hasShield,
            baseShieldBlockPct: loadout.baseBlk,
            oskillSources: loadout.oskills,
            enemy: boss0Res,
            packTargetCount: 1,
          };
          const bossEval = V2.evaluateFullBuildCombatProfileV2(bossInput);
          const pressure = V2.evaluateFullBuildCombatProfileV2({ ...bossInput, enemy: hellPackEnemy, incomingPhysicalShare: 0.8 });

          const loadoutAoe = buildTierLoadout(tier, domElemAoe, usesShield);
          const packEval = V2.evaluateFullBuildCombatProfileV2({
            build,
            activeSlotRole: 'aoe',
            avgWeaponDamage: loadoutAoe.avgWep,
            weaponDamage: { [domElemAoe]: loadoutAoe.avgWep },
            addedDamage: { [domElemAoe]: tier === 'endgame' ? 95 : 0 },
            gearStats: loadoutAoe.gear,
            hasEquippedShield: loadoutAoe.hasShield,
            baseShieldBlockPct: loadoutAoe.baseBlk,
            oskillSources: loadoutAoe.oskills,
            enemy: hellPackEnemy,
            packTargetCount: 5,
          });

          const immEval = V2.evaluateFullBuildCombatProfileV2({
            build,
            activeSlotRole: 'single',
            avgWeaponDamage: loadout.avgWep,
            weaponDamage: { [domElemSingle]: loadout.avgWep },
            addedDamage: { [domElemSingle]: tier === 'endgame' ? 95 : 0 },
            gearStats: loadout.gear,
            hasEquippedShield: loadout.hasShield,
            baseShieldBlockPct: loadout.baseBlk,
            oskillSources: loadout.oskills,
            enemy: immuneElite,
            packTargetCount: 1,
          });

          bossDpsList.push({
            label: `${sec.shortName}${secDoc.code}`,
            dps: bossEval.totalExpectedDps,
          });
          packDpsList.push({ label: `${sec.shortName}${secDoc.code}`, dps: packEval.totalExpectedDps });
          ehpList.push(pressure.effectiveEhp);

          const isPureSingleElemMain =
            (priDoc.slots.single.baseDamageWeights[domElemSingle] || 0) >= 0.99;
          if (isPureSingleElemMain) {
            if (secDoc.conversionElement === domElemSingle) {
              sameBossDps.push(bossEval.totalExpectedDps);
              sameTypeImmuneChecks += 1;
              if (immEval.mainPackDps === 0) {
                sameTypeBlockedByImmuneCount += 1;
              }
            } else {
              crossBossDps.push(bossEval.totalExpectedDps);
              crossTypeImmuneChecks += 1;
              // Cross-type converts 25%~30% of main skill + fires cross-skill & keystone in off-element -> deals substantial non-zero breach DPS (>12% of full 0-res Boss DPS even vs 40% off-res Hell Elite!)
              if (
                immEval.mainPackDps > 0 &&
                immEval.totalExpectedDps >= bossEval.totalExpectedDps * 0.12
              ) {
                crossTypeBreaksImmuneCount += 1;
              }
            }
          }
        }
      }

      const bSorted = [...bossDpsList].sort((a, b) => b.dps - a.dps);
      const pSorted = [...packDpsList].sort((a, b) => b.dps - a.dps);
      const bossRatio = Number((bSorted[0].dps / bSorted[bSorted.length - 1].dps).toFixed(2));
      const packRatio = Number((pSorted[0].dps / pSorted[pSorted.length - 1].dps).toFixed(2));
      maxBossRatio = Math.max(maxBossRatio, bossRatio);
      maxPackRatio = Math.max(maxPackRatio, packRatio);

      const minEhp = Math.min(...ehpList);
      const maxEhp = Math.max(...ehpList);
      const ehpRatio = Number((maxEhp / minEhp).toFixed(2));
      maxEhpRatio = Math.max(maxEhpRatio, maxEhp / minEhp);

      if (sameBossDps.length > 0 && crossBossDps.length > 0) {
        pureSingleRouteChecks += 1;
        const maxSame = Math.max(...sameBossDps);
        if (maxSame > Math.max(...crossBossDps)) sameTypeWinsOn0ResCount += 1;
        else {
          console.warn(`[${tier}] ${pri.id}:${priDoc.code} cross wins: ${bSorted[0].label} ${bSorted[0].dps} vs ${maxSame}`);
          assert.ok(tier === 'starter' && pri.id === 'storm_sorcery' && priDoc.code === 'B' && bSorted[0].dps <= maxSame * 1.01,
            'Unexpected cross-type win or starter cold gap above 1%');
        }
      }

      if (tier === 'endgame') {
        console.log(
          `  ${pri.shortName}${priDoc.code} (${priDoc.name.padEnd(9, ' ')}) | 单体极比=${bossRatio}x [${bSorted[0].label} vs ${bSorted[bSorted.length - 1].label}] | 五目标极比=${packRatio}x | 生存EHP极比=${ehpRatio}x`
        );
      }
    }
  }

  assert.strictEqual(totalCombos, 224, `[${tier}] Evaluated all 224 dual-mastery combinations`);
  assert.equal(pureSingleRouteChecks, 6);
  assert.ok(maxEhpRatio <= 1.65, `[${tier}] Pressure EHP spread ${maxEhpRatio} exceeds 1.65`);
  assert.strictEqual(
    sameTypeBlockedByImmuneCount,
    sameTypeImmuneChecks,
    `[${tier}] Un-sundered pure Same-Type main hit is strictly blocked (0 DPS) by 110% primary immunity`
  );
  assert.strictEqual(
    crossTypeBreaksImmuneCount,
    crossTypeImmuneChecks,
    `[${tier}] Every Cross-Type secondary cleanly breaches 110% primary-immune elites via 25%~30% conversion!`
  );
  assert.ok(
    maxBossRatio <= 1.65 && maxPackRatio <= 1.68,
    `[${tier}] DPS spread within healthy offense-vs-tank corridor (maxBoss=${maxBossRatio}x, maxPack=${maxPackRatio}x)`
  );

  console.log(
    `[PASS] Tier=${tier.padEnd(7, ' ')} (224 combos) | maxSingleSpread=${maxBossRatio}x | max5TargetSpread=${maxPackRatio}x | maxPressureEhp=${maxEhpRatio.toFixed(2)}x | SameType0ResWins=${sameTypeWinsOn0ResCount}/${pureSingleRouteChecks} | CrossImmuneBreach=${crossTypeBreaksImmuneCount}/${crossTypeImmuneChecks} (vs SameType main 0-DPS without Sunder: ${sameTypeBlockedByImmuneCount}/${sameTypeImmuneChecks})`
  );
}

// ==================== 3. ONE BOSS, TWO ROTATIONS ====================
const arena = { activeSlotRole: 'single', avgWeaponDamage: 120, enemy: boss0Res, packTargetCount: 1 };
const bone = { ...arena, enemy: dummy, build: V2.createStandardEndgameBuildV2({ ...routes, secondaryMastery: 'necrotic_artifice', passiveDistribution: [12, 12, 0, 0] }) };
const boneNormal = V2.evaluateFullBuildCombatProfileV2(bone);
const boneImmune = V2.evaluateFullBuildCombatProfileV2({ ...bone, enemy: { ...dummy, resistances: { magic: 110 } } });
assert.ok(boneNormal.manifestationPackDps > 0);
assert.ok(Math.abs(boneImmune.manifestationPackDps * 2 - boneNormal.manifestationPackDps) < 0.02);
const guard = { ...arena, build: makeBuild([0, 12, 12, 0]), enemy: dummy };
const defense = V2.evaluateFullBuildCombatProfileV2(guard);
assert.equal(defense.stats.phys_dr_pct, 10);
assert.equal(defense.physicalTakenDuringWarcry, 0.765);
assert.equal(defense.weakenUptime, 50 / 76);
assert.equal(defense.elementalTaken, 1 - 15 * defense.weakenUptime / 100);
assert.equal(defense.physicalTaken, 0.9 * defense.elementalTaken);
const bossGuard = V2.evaluateFullBuildCombatProfileV2({ ...guard, enemy: boss0Res });
assert.equal(bossGuard.physicalTakenDuringWarcry, 0.9 * (1 - 0.075));
const stronger = V2.evaluateFullBuildCombatProfileV2({ ...guard, gearStats: { enemy_dmg_weaken_pct: 20 } });
assert.equal(stronger.elementalTaken, 0.8);
const resonant = V2.evaluateFullBuildCombatProfileV2({ ...guard, gearStats: { keystone_synergy_pct: 100 } });
assert.equal(resonant.effectiveEhp, defense.effectiveEhp);
assert.equal(resonant.mainPackDps, defense.mainPackDps);
assert.ok(resonant.manifestationPackDps > defense.manifestationPackDps);
assert.ok(V2.formatSecondaryNodeLiveTextV2(defense.secDoc.passiveNodes[2], 12).includes(`+${defense.stats.pierce_phys}% 物理穿透`));
assert.equal(hit({ skill: { ...spell, strikesPerAction: 2, referenceTargets: 2 } }).directDamagePerAction, 50);
assert.equal(actual.expectedSingleTargetDps, hit({ stats: crit, skill: { ...attack, strikesPerAction: 2 } }).expectedSingleTargetDps);
const pack = { ...guard, activeSlotRole: 'aoe', packTargetCount: 5 };
const group = V2.evaluateFullBuildCombatProfileV2(pack);
const solo = V2.evaluateFullBuildCombatProfileV2({ ...pack, packTargetCount: 1 });
assert.equal(group.hitResolution.directDamagePerAction, solo.hitResolution.directDamagePerAction);
assert.ok(group.hitResolution.cbDamagePerAction > 0);
assert.ok(Math.abs(group.mainPackDps - solo.mainPackDps - 4 * group.hitResolution.directDamagePerAction * group.hitResolution.actionsPerSecond) < 0.02);

const cta = buildTierLoadout('endgame', 'phys', false).oskills[0];
const meteor = { itemId: 'trang', itemName: '塔格奥', slotGroup: 'main_active', oskillId: 'oskill_vampire_meteor', rawGrantedLevel: 10 };
const blink = { ...meteor, itemId: 'enigma', oskillId: 'oskill_teleport', rawGrantedLevel: 1 };
const step = V2.advanceCombatActionV2;
const ctx = { ...arena, build: makeBuild(), oskillSources: [cta, meteor, blink], state: V2.createCombatStateV2(15) };
ctx.state.heroUnderDanger = true;
assert.equal(step(ctx, () => 1).kind, 'main'); // even in danger, no implicit cast
assert.equal(ctx.state.effects.length, 0);
assert.equal(ctx.state.mana, 15);
ctx.build.mountedOskillId = blink.oskillId;
assert.equal(step(ctx).frames, 9);
assert.equal(ctx.state.heroUnderDanger, false);
assert.equal(ctx.state.mana, 0);
ctx.state.heroUnderDanger = true;
assert.equal(step(ctx, () => 1).kind, 'main');
ctx.build.mountedOskillId = null;
ctx.state.mercHpRatio = 0.2;
ctx.oskillSources = [{ ...blink, oskillId: 'oskill_teleport_charge', curCharges: 1, passiveRescue: { actionFrames: 2 } }];
const rescue = step(ctx);
assert.equal(rescue.kind, 'passive');
assert.equal(rescue.frames, 2);
assert.equal(ctx.state.mercRecalled, true);
assert.equal(ctx.state.charges[blink.itemId], 0);
ctx.state.heroUnderDanger = true;
assert.equal(step(ctx, () => 1).kind, 'main');

const opening = { ...arena, build: { ...makeBuild(), preparationOskillId: cta.oskillId, mountedOskillId: meteor.oskillId },
  oskillSources: [cta, meteor], state: V2.createCombatStateV2() };
const before = V2.aggregateBuildStatsV2(opening).stats.life_more_aura_pct;
assert.equal(step(opening).kind, 'preparation');
assert.equal(opening.state.currentTick, 4 + 12);
opening.oskillSources = [meteor];
assert.ok(V2.aggregateBuildStatsV2(opening).stats.life_more_aura_pct > before);
const cast = step(opening, () => 1);
assert.equal(cast.kind, 'mounted');
assert.equal(cast.hit.bucket3TotalMore, 1);
assert.equal(opening.state.currentTick, 16 + cast.hit.actionFrames);
opening.oskillSources = [{ ...meteor, itemId: 'replacement' }];
assert.equal(step(opening, () => 1).kind, 'main'); // same SkillId, new item, still on cooldown
assert.equal(opening.state.readyAt.sorc_meteor_pyre, 16 + 50);
opening.state.currentTick = 16 + 120 * 25;
opening.oskillSources = [];
assert.equal(V2.aggregateBuildStatsV2(opening).stats.life_more_aura_pct, before);
assert.equal(step(opening, () => 1).kind, 'main');
for (const oskillId of ['oskill_ancient_grizzly', 'oskill_inquisitor_seal']) {
  const bound = { ...arena, build: { ...makeBuild(), mountedOskillId: oskillId },
    oskillSources: [{ ...meteor, oskillId }], state: V2.createCombatStateV2() };
  assert.equal(step(bound).kind, 'mounted');
  assert.equal(V2.aggregateBuildStatsV2(bound).effects.length, 1);
  step({ ...bound, oskillSources: [] }, () => 1);
  assert.equal(bound.state.effects.length, 0);
}

// Only completed actions within 250 ticks count. Periodic supports are estimated separately below.
function runArena(build) {
  const state = V2.createCombatStateV2();
  const enemy = { ...boss0Res, curHp: 10000000, maxHp: 10000000 };
  const input = { ...arena, build, enemy, state, oskillSources: [cta, meteor], gearStats: { crit_pct: 25, cb_pct: 10 } };
  let seed = 97;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const damage = { main: 0, mounted: 0, cb: 0 };
  const counts = { main: 0, preparation: 0, mounted: 0 };
  while (state.currentTick < 250) {
    const { kind, hit, frames } = step(input, rng);
    assert.ok(frames > 0);
    if (state.currentTick > 250) break;
    counts[kind]++;
    if (!hit) continue;
    damage[kind] += hit.directDamagePerAction;
    damage.cb += hit.cbDamagePerAction;
    enemy.curHp -= hit.totalDamagePerAction;
  }
  assert.ok(enemy.curHp > 0);
  return { counts, damage };
}

console.log('\n=== [Part 3] 250-tick sampled actions (seed 97) / separate steady-state estimates ===');
for (const pair of [routes, { ...routes, primaryMastery: routes.secondaryMastery, secondaryMastery: routes.primaryMastery }]) {
  const build = V2.createStandardEndgameBuildV2(pair);
  const bare = runArena(build);
  const prepared = runArena({ ...build, preparationOskillId: cta.oskillId });
  const configured = { ...build, preparationOskillId: cta.oskillId, mountedOskillId: meteor.oskillId };
  const result = runArena(configured);
  assert.deepStrictEqual(runArena(configured), result);
  assert.equal(result.counts.preparation, 1);
  assert.ok(result.counts.mounted > 1 && result.damage.mounted > 0);
  assert.deepStrictEqual([bare.counts.main, prepared.counts.main, result.counts.main, result.counts.mounted],
    pair.primaryMastery === 'storm_sorcery' ? [17, 16, 12, 4] : [22, 21, 16, 4]);
  const profile = V2.evaluateFullBuildCombatProfileV2({ ...arena, build });
  const zero = V2.evaluateFullBuildCombatProfileV2({ ...arena, build: { ...build, secRanks: {} } });
  const net = profile.totalExpectedDps - zero.totalExpectedDps;
  const mainDelta = profile.mainPackDps - zero.mainPackDps;
  assert.ok(Math.abs(net - mainDelta - profile.keystonePackDps - profile.crossSkillPackDps - profile.manifestationPackDps) < 0.03);
  const h = profile.hitResolution;
  console.log(`  [PASS] ${pair.primaryMastery} main casts (empty/CTA/both)=${bare.counts.main}/${prepared.counts.main}/${result.counts.main}, meteor=${result.counts.mounted}, damage main/meteor/CB=${Object.values(result.damage).map(n => n.toFixed(2)).join('/')}`);
  console.log(`    Panel (no oskills) More=${h.bucket3TotalMore}x throughput=${h.throughputFactor}x | 0→24 DPS ${zero.totalExpectedDps}→${profile.totalExpectedDps}, net=${net.toFixed(2)} (main Δ=${mainDelta.toFixed(2)}, keystone=${profile.keystonePackDps}, cross=${profile.crossSkillPackDps}, manifestation=${profile.manifestationPackDps})`);
}
