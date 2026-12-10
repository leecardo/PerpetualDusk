import assert from 'node:assert/strict';
import {
  FixedStepAccumulator,
  buildWorkerClockScriptSource,
  evaluateSlotOfflineCombatModel,
  runMultiSlotOfflineMonteCarlo,
} from '../src/core/worker_offline_engine.ts';

// 1. 验证固定步长累加器：微抖动精确追帧 vs 超过 3000ms 螺旋死亡熔断移交离线管线
{
  const acc = new FixedStepAccumulator(1, 3000, 'web_worker');
  const initPlan = acc.consumeElapsed(1000, false);
  assert.equal(initPlan.exactTicksToRun, 0);

  // 经过 95ms -> 应精确执行 2 个 40ms 帧，余 15ms (alpha = 0.375)
  const step1 = acc.consumeElapsed(1095, false);
  assert.equal(step1.exactTicksToRun, 2);
  assert.equal(step1.triggeredSpiralGuard, false);
  assert.equal(step1.remainderMs, 15);
  assert.equal(step1.interpolationAlpha, 0.375);

  // 模拟浏览器切后台休眠 120 秒 (120,000ms > 3,000ms) -> 必须触发螺旋死亡熔断，0 同步死循环帧，移交 120s 离线结算！
  const spiral = acc.consumeElapsed(121095, false);
  assert.equal(spiral.exactTicksToRun, 0);
  assert.equal(spiral.triggeredSpiralGuard, true);
  assert.equal(spiral.offlineCatchUpSeconds, 120);
}

// 2. 验证内联 Worker 时钟源码包含完整消息协议
{
  const src = buildWorkerClockScriptSource();
  assert.ok(src.includes('PULSE') && src.includes('START') && src.includes('STOP'));
}

// 3. 验证多角色存档槽并行驻守：软硬核物理分区隔离、英灵殿陨落角色 0 产出、苦修挖尸 1.55x 加成与 HC 离线零冤死安全回城熔断
{
  const slots = [
    {
      slotId: 'sc_sorc',
      heroName: '伊森德拉',
      level: 90,
      realm: 'softcore' as const,
      seasonId: 'standard',
      isFallenHardcore: false,
      primaryMastery: 'storm_sorcery' as const,
      secondaryMastery: 'horadric_arcanist' as const,
      assignedRouteId: 'tz_sanctuary' as const,
      castFrames: 8,
      plusSkillsTotal: 14,
      hasSunderCharm: true,
      enemyLightResPiercePct: 55,
      effectiveHp: 1850,
      uncappedLightningResPct: 145,
      damageReducedPct: 24,
      magicFindPct: 220,
      hasIronGolem: false,
      gambitEvacuateThresholdPct: 35,
    },
    {
      slotId: 'sc_zealot',
      heroName: '崔凡克苦修者',
      level: 89,
      realm: 'softcore' as const,
      seasonId: 'standard',
      isFallenHardcore: false,
      primaryMastery: 'zealot_penitent' as const,
      secondaryMastery: 'necrotic_artifice' as const,
      assignedRouteId: 'travincal_council' as const,
      castFrames: 9,
      plusSkillsTotal: 12,
      hasSunderCharm: true,
      enemyLightResPiercePct: 35,
      effectiveHp: 2100,
      uncappedLightningResPct: 130,
      damageReducedPct: 30,
      magicFindPct: 180,
      hasIronGolem: false,
      gambitEvacuateThresholdPct: 35,
    },
    {
      slotId: 'hc_undergeared',
      heroName: '越级挑战HC新秀',
      level: 82,
      realm: 'hardcore' as const,
      seasonId: 'standard',
      isFallenHardcore: false,
      primaryMastery: 'storm_sorcery' as const,
      secondaryMastery: 'necrotic_artifice' as const,
      assignedRouteId: 'nihlathak_halls' as const, // 推荐战力 128，故意低抗越级测试 HC 紧急回城熔断
      castFrames: 11,
      plusSkillsTotal: 6,
      hasSunderCharm: true,
      enemyLightResPiercePct: 15,
      effectiveHp: 1050,
      uncappedLightningResPct: 10,
      damageReducedPct: 0,
      magicFindPct: 90,
      hasIronGolem: false,
      gambitEvacuateThresholdPct: 35,
    },
    {
      slotId: 'hc_fallen_hero',
      heroName: '已陨落先祖英灵',
      level: 91,
      realm: 'hardcore' as const,
      seasonId: 'standard',
      isFallenHardcore: true,
      primaryMastery: 'necrotic_artifice' as const,
      secondaryMastery: 'storm_sorcery' as const,
      assignedRouteId: 'countess_tower' as const,
      castFrames: 9,
      plusSkillsTotal: 15,
      hasSunderCharm: true,
      enemyLightResPiercePct: 40,
      effectiveHp: 2200,
      uncappedLightningResPct: 160,
      damageReducedPct: 35,
      magicFindPct: 200,
      hasIronGolem: true,
      gambitEvacuateThresholdPct: 40,
    },
  ];

  const zealotEval = evaluateSlotOfflineCombatModel(slots[1]!);
  assert.equal(zealotEval.horkLootMultiplier, 1.55, '苦修狂战驻守崔凡克必须享受 1.55x 挖尸双抽倍率');

  const summary = runMultiSlotOfflineMonteCarlo(slots, 8 * 3600, 20261209);
  assert.equal(summary.slotReports.length, 4);

  const rFallen = summary.slotReports.find((r) => r.slotId === 'hc_fallen_hero')!;
  assert.equal(rFallen.skippedAsFallen, true);
  assert.equal(rFallen.wavesCleared, 0, '已陨落英灵殿角色绝不能产出离线波次');

  const rHcRisk = summary.slotReports.find((r) => r.slotId === 'hc_undergeared')!;
  assert.equal(rHcRisk.hcBailoutTriggered, true, '越级驻守尼拉塞克的低抗 HC 角色必须触发紧急回城零冤死熔断');
  assert.ok(rHcRisk.activeFarmingSeconds < 8 * 3600 && rHcRisk.wavesCleared > 0);

  // 验证软核与专家级收益严格分属两个独立分区账本
  const scLoot = summary.realmTotals['softcore:standard']!;
  const hcLoot = summary.realmTotals['hardcore:standard']!;
  assert.ok(scLoot.arcaneDust > hcLoot.arcaneDust, '软核双槽满时驻守粉尘应高于中途回城待命的HC单槽');
  assert.equal(
    rHcRisk.dustFound,
    hcLoot.arcaneDust,
    '专家级公共库离线入账必须仅来自存活HC角色，绝不混入软核产出'
  );
}

console.log('Stage 08 (Anti-Throttle Worker Accumulator + Multi-Slot Parallel Monte Carlo + HC Safe-Bailout) ALL TESTS PASSED!');
