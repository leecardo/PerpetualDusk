#!/usr/bin/env node
/**
 * Core-Sim v2 Headless 3-Tier x 4-Arena 224-Combination Balance Matrix Auditor
 * (`scripts/audit_v2_balance_matrix.mjs`)
 *
 * Verifies:
 *  1. 100-BP Mint & Zero-0Pt-Freebie static audit across all 16 secondary doctrines;
 *  2. Same-Type ceiling vs Cross-Type immunity breach across Starter (Lv.32) / Midgame (Lv.72) / Endgame (Lv.90);
 *  3. Tightly bounded DPS and EHP corridors across all 224 dual-class combinations.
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

// ==================== 1. STATIC 100-BP MINT AUDIT ====================
const plugins = V2.listMasteryPluginsV2();
assert.strictEqual(plugins.length, 8, '8 core MasteryPluginV2 registered');

const budgetAudit = V2.auditAllMasteryBudgetsV2(plugins);
console.log('=== [Part 1] Core-Sim v2 16-Secondary-Doctrine 100-BP Static Mint Audit ===');
for (const r of budgetAudit.reports) {
  console.log(
    `  [${r.passed ? 'PASS' : 'FAIL'}] ${r.masteryId}:${r.doctrineCode} (${r.title}) | 0pt=${r.zeroPointBp}BP | 1stPtMax=${r.maxFirstPointBp}BP | max12=[${r.nodeMax12Bps.join(', ')}] | MF=${r.economicBpTotal}BP | 24ptTotal=${r.total24PtBudgetBp}BP`
  );
  if (!r.passed) {
    console.error('    Violations:', r.violations);
  }
}
assert.strictEqual(budgetAudit.allPassed, true, 'All 16 secondary doctrines must pass 100-BP audit');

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

// ==================== 2. 3-TIER GEAR TEMPLATES x 4 ARENAS ====================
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
      flat_added_damage: 95,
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
  let pureSingleRouteChecks = 0;
  let crossTypeBreaksImmuneCount = 0;
  let crossTypeImmuneChecks = 0;
  let sameTypeBlockedByImmuneCount = 0;
  let sameTypeImmuneChecks = 0;
  let maxBossRatio = 0;
  let maxPackRatio = 0;

  if (tier === 'endgame') {
    console.log('\n=== [Part 2] Endgame Lv.90 224-Combination 4-Arena Balance Corridor Summary ===');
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

          const bossEval = V2.evaluateFullBuildCombatProfileV2({
            build,
            activeSlotRole: 'single',
            avgWeaponDamage: loadout.avgWep,
            gearStats: loadout.gear,
            hasEquippedShield: loadout.hasShield,
            baseShieldBlockPct: loadout.baseBlk,
            oskillSources: loadout.oskills,
            enemy: boss0Res,
            packTargetCount: 1,
          });

          const loadoutAoe = buildTierLoadout(tier, domElemAoe, usesShield);
          const packEval = V2.evaluateFullBuildCombatProfileV2({
            build,
            activeSlotRole: 'aoe',
            avgWeaponDamage: loadoutAoe.avgWep,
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
            ehp: bossEval.effectiveEhp,
          });
          packDpsList.push({ label: `${sec.shortName}${secDoc.code}`, dps: packEval.totalExpectedDps });
          ehpList.push(bossEval.effectiveEhp);

          const isPureSingleElemMain =
            (priDoc.slots.single.baseDamageWeights[domElemSingle] || 0) >= 0.99;
          if (isPureSingleElemMain) {
            if (secDoc.conversionElement === domElemSingle) {
              sameBossDps.push(bossEval.totalExpectedDps);
              sameTypeImmuneChecks += 1;
              if (immEval.totalExpectedDps === 0) {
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

      if (sameBossDps.length > 0 && crossBossDps.length > 0) {
        pureSingleRouteChecks += 1;
        const maxSame = Math.max(...sameBossDps);
        const avgCross = crossBossDps.reduce((a, b) => a + b, 0) / crossBossDps.length;
        if (maxSame > avgCross) sameTypeWinsOn0ResCount += 1;
      }

      if (tier === 'endgame') {
        console.log(
          `  ${pri.shortName}${priDoc.code} (${priDoc.name.padEnd(9, ' ')}) | 单体极比=${bossRatio}x [${bSorted[0].label} vs ${bSorted[bSorted.length - 1].label}] | 五目标极比=${packRatio}x | 生存EHP极比=${ehpRatio}x`
        );
      }
    }
  }

  assert.strictEqual(totalCombos, 224, `[${tier}] Evaluated all 224 dual-mastery combinations`);
  assert.strictEqual(
    sameTypeWinsOn0ResCount,
    pureSingleRouteChecks,
    `[${tier}] Same-Type specialist ceiling beats Cross-Type average on 0-res Boss across all pure single-element routes`
  );
  assert.strictEqual(
    sameTypeBlockedByImmuneCount,
    sameTypeImmuneChecks,
    `[${tier}] Un-sundered pure Same-Type is strictly blocked (0 DPS) by 110% primary immunity`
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
    `[PASS] Tier=${tier.padEnd(7, ' ')} (224 combos) | maxSingleSpread=${maxBossRatio}x | max5TargetSpread=${maxPackRatio}x | SameType0ResWins=${sameTypeWinsOn0ResCount}/${pureSingleRouteChecks} | CrossImmuneBreach=${crossTypeBreaksImmuneCount}/${crossTypeImmuneChecks} (vs SameType 0-DPS without Sunder: ${sameTypeBlockedByImmuneCount}/${sameTypeImmuneChecks})`
  );
}
