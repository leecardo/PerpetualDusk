#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 4 Integration (v4.3.0.11) Verification Gate (`V4.3-M11`)
 * Verifies:
 *  1. Zero virtual dodge/block injection in `scripts/v41/balance_extended_audits.mjs`
 *     and 18-mastery x 5-tier loadout legality (`disabledSlots === 0`, `3A` aligned to `magic`).
 *  2. `docs/v4.3/V43_BALANCE_REPORT.md` integrity & locked `V4.3-M11` quantitative bounds:
 *     - 0 disabled slots, 100.0% graduation boss kill rate, 0 equipped hero death rate (/100 waves),
 *     - Graduation waves (3.16x) & solo_boss (4.07x) TTK spreads both inside [3.0x, 4.3x] (<= 4.5x),
 *     - 64/64 representative dual/expertise + 300/300 no-cheat validation cards GREEN,
 *     - 6/6 Hell 105% raw-immune elements reachable only with matching Sunder.
 *  3. Live 6-element 105% immunity vs Sunder verification & Hell Waypoint 1.56x HP pacing alignment
 *     (preserving Campaign/Expedition HP invariance and M16 keywarden direct < dust exchange ordering).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalHeroBuild,
  buildTierLoadoutForMastery,
  getMasteryUiMeta,
} from '../v41/balance_loadout_presets.mjs';
import { runSingleCombatSeed, BALANCE_SEEDS, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { ROOT_V43 } from './_auditHelpersV43.mjs';

function verifyNoCheatAuditSourceAndPresets(m) {
  const auditSrc = fs.readFileSync(path.join(ROOT_V43, 'scripts/v41/balance_extended_audits.mjs'), 'utf8');
  assert.equal(
    auditSrc.includes('Math.max(world.hero.shieldBlockChance'),
    false,
    'Virtual 0.35 shieldBlockChance injection must be removed from balance_extended_audits.mjs',
  );
  assert.equal(
    auditSrc.includes('Math.max(world.hero.dodgeChance'),
    false,
    'Virtual 0.25 dodgeChance injection must be removed from balance_extended_audits.mjs',
  );
  assert.equal(getMasteryUiMeta('3A').mainElem, 'magic', '3A preset mainElem must be aligned to magic');

  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const build = buildCanonicalHeroBuild(m, pm, 'L', 85);
    for (const tier of ['naked', 'rare', 'unique', 'set', 'graduation']) {
      const preset = buildTierLoadoutForMastery(m, pm, tier, build, { includeSunder: tier === 'graduation' });
      const compiled = m.compileLoadoutToBattleWorldV4({
        build,
        equippedBySlot: preset.equippedBySlot,
        mercEquippedBySlot: {},
        relicSatchel: preset.relicSatchel,
        catalog: m.FORMAL_CATALOG_V41,
      });
      assert.equal(
        compiled.heroWear.disabledSlots.length,
        0,
        `${pm.masteryId}/${tier} preset must have 0 disabled slots`,
      );
    }
  }
}

function verifyBalanceReportBounds() {
  const reportPath = path.join(ROOT_V43, 'docs/v4.3/V43_BALANCE_REPORT.md');
  assert.equal(fs.existsSync(reportPath), true, 'docs/v4.3/V43_BALANCE_REPORT.md must exist');
  const md = fs.readFileSync(reportPath, 'utf8');

  assert.ok(md.includes('1080 次实战模拟'), 'Report must cover 1080 (360x3) battle simulations');
  assert.ok(md.includes('| 合法装备失活槽位数 | `= 0` | ✅ 0 失活 |'), 'Report must confirm 0 disabled slots');
  assert.ok(md.includes('| 毕业装单体首领击杀率 | `= 100%` | 100.0% |'), 'Report must confirm 100% boss kill rate');
  assert.ok(md.includes('| 全档位英雄百波死亡率上限 | `<= 0` | 0 |'), 'Report must confirm 0 hero deaths/100 waves');
  assert.ok(md.includes('| 越界异常总数 | `= 0` | **0 项** |'), 'Report must have 0 bound violations');
  assert.ok(md.includes('通过 **300/300**，失活配装 **0**，零触发基石 **0**，零收益基石 **0**，秒伤倒挂 **0**'), 'Report must record 300/300 no-cheat matrix');
  assert.ok(md.includes('地狱六系免疫可达性（**6/6 全可达**）'), 'Report must record 6/6 Hell 105% Sunder reachability');

  const extractTierSpread = (tier, mode) => {
    const re = new RegExp(`\\|\\s*${tier}\\s*\\|\\s*${mode}\\s*\\|\\s*36\\s*\\|[^|]+\\|[^|]+\\|[^|]+\\|\\s*([0-9.]+)x\\s*\\|`);
    const match = md.match(re);
    assert.ok(match, `Missing tier summary row for ${tier}/${mode}`);
    return Number(match[1]);
  };
  const gradWavesSpread = extractTierSpread('graduation', 'waves');
  const gradBossSpread = extractTierSpread('graduation', 'solo_boss');
  assert.ok(
    gradWavesSpread >= 3.0 && gradWavesSpread <= 4.3,
    `Graduation waves spread ${gradWavesSpread}x must sit in [3.0x, 4.3x]`,
  );
  assert.ok(
    gradBossSpread >= 3.0 && gradBossSpread <= 4.3,
    `Graduation solo_boss spread ${gradBossSpread}x must sit in [3.0x, 4.3x]`,
  );
  assert.ok(extractTierSpread('set', 'waves') <= 5.0 && extractTierSpread('set', 'solo_boss') <= 5.0);
  assert.ok(extractTierSpread('unique', 'waves') <= 5.5 && extractTierSpread('unique', 'solo_boss') <= 5.5);
  assert.ok(extractTierSpread('rare', 'waves') <= 6.0 && extractTierSpread('rare', 'solo_boss') <= 6.0);
}

function verifySixElementSunderAndWaypointEcology(m) {
  const repByElem = [
    ['4A', 'phys'],
    ['8A', 'fire'],
    ['1B', 'cold'],
    ['1A', 'light'],
    ['2B', 'poison'],
    ['5A', 'magic'],
  ];
  for (let elemIdx = 0; elemIdx < 6; elemIdx++) {
    const [mid, elem] = repByElem[elemIdx];
    const immVec = [45, 45, 45, 45, 45, 45];
    immVec[elemIdx] = 105;

    const blocked = m.resolveResistancesAndArmorV4({
      preMitByElement: m.V4_ELEMENTS.map((_, i) => (i === elemIdx ? 1200 : 0)),
      attackerLevel: 90,
      sunderAuthorized: [false, false, false, false, false, false],
      sourcePenetration: [30, 30, 30, 30, 30, 30],
      target: { isMonster: true, resistances: immVec, currentShield: 0, currentMana: 0, currentLife: 10000 },
    });
    assert.equal(blocked.totalMitigatedDamage, 0, `${elem} 105% immunity without Sunder must deal strictly 0 damage`);

    const sunderMask = m.V4_ELEMENTS.map((_, i) => i === elemIdx);
    const pierced = m.resolveResistancesAndArmorV4({
      preMitByElement: m.V4_ELEMENTS.map((_, i) => (i === elemIdx ? 1200 : 0)),
      attackerLevel: 90,
      sunderAuthorized: sunderMask,
      sourcePenetration: [25, 25, 25, 25, 25, 25],
      target: { isMonster: true, resistances: immVec, currentShield: 0, currentMana: 0, currentLife: 10000 },
    });
    assert.ok(pierced.totalMitigatedDamage >= 100, `${elem} 105% immunity with Sunder + pen must deal real mitigated damage`);
  }

  // Verify live Phys Sunder on 8A against 105% Phys-Immune Hell boss AND Cold Sunder on 1B against 105% Cold-Immune Hell boss
  const pm8A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '8A');
  const phys8AKill = runSingleCombatSeed(m, {
    pm: pm8A,
    branch: 'L',
    tier: 'graduation',
    mode: 'solo_boss',
    maxFrames: 2500,
    level: 90,
    monsterLevel: 85,
    difficulty: 'hell',
    seed: BALANCE_SEEDS[0],
    includeSunder: true,
    sunderElem: 'phys',
    customResistances: [105, 45, 45, 45, 45, 45],
  });
  assert.equal(phys8AKill.bossKilled, true, '8A with Phys Sunder must kill 105% Phys-Immune Hell boss');
  assert.equal(phys8AKill.heroDeaths, 0);

  const pm1B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '1B');
  const cold1BKill = runSingleCombatSeed(m, {
    pm: pm1B,
    branch: 'L',
    tier: 'graduation',
    mode: 'solo_boss',
    maxFrames: 2500,
    level: 90,
    monsterLevel: 85,
    difficulty: 'hell',
    seed: BALANCE_SEEDS[0],
    includeSunder: true,
    sunderElem: 'cold',
    customResistances: [45, 45, 105, 45, 45, 45],
  });
  assert.equal(cold1BKill.bossKilled, true, '1B with Cold Sunder must kill 105% Cold-Immune Hell boss');
  assert.equal(cold1BKill.heroDeaths, 0);

  // Verify Campaign Expedition regular monster HP invariance + V4.9.1 Act 3 Boss scaling vs Hell Waypoint 1.56x V4.3 pacing
  const s0 = m.createRngStreamsV4(431101);
  const expTrashHell = m.spawnExpeditionWaveV42({ act: 3, depth: 8, areaLevel: 55, isBossNode: false, difficulty: 'hell', streams: s0 });
  const expTrashNorm = m.spawnExpeditionWaveV42({ act: 3, depth: 8, areaLevel: 55, isBossNode: false, difficulty: 'normal', streams: s0 });
  assert.equal(expTrashHell.uiEnemies[0].maxHp, expTrashNorm.uiEnemies[0].maxHp, 'Regular campaign expedition monster HP must remain invariant across difficulty');
  const expHell = m.spawnExpeditionWaveV42({ act: 3, depth: 9, areaLevel: 55, isBossNode: true, difficulty: 'hell', streams: s0 });
  const baseHp55 = 38 + 55 * 22 + Math.pow(55, 1.52) * 3.6;
  assert.equal(expHell.uiEnemies[0].maxHp, Math.round(baseHp55 * 1.12 * 1.45 * 3.2), 'Hell Act 3 expedition boss HP must reflect V4.9.1 1.12 * 1.45 scale');

  const wpNm = m.spawnWaypointWaveV42({ waypointId: 'wp_a1_countess', difficulty: 'nightmare', heroLevel: 75, waveNumber: 5, streams: s0 });
  const wpHell = m.spawnWaypointWaveV42({ waypointId: 'wp_a1_countess', difficulty: 'hell', heroLevel: 75, waveNumber: 5, streams: s0 });
  assert.ok(wpHell.uiEnemies[0].maxHp > wpNm.uiEnemies[0].maxHp * 2.5, 'Hell waypoint boss HP must reflect V4.3 pacing scale');
}

async function main() {
  const m = await loadBalanceCoreModule();
  verifyNoCheatAuditSourceAndPresets(m);
  verifyBalanceReportBounds();
  verifySixElementSunderAndWaypointEcology(m);
  console.log('[V4.3.0.11 Gate GREEN] V4.3-M11 (Zero-Cheat 300-Card & 1080-Battle Bounds + 6-Elem 105% Sunder + Hell Waypoint M16 Alignment) PASSED.');
}

main().catch((err) => {
  console.error('[V4.3.0.11 Gate FAILED]', err);
  process.exit(1);
});
