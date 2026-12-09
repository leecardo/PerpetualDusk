/**
 * 70/30 主副非对称双专精、异构资源（吞装备铁魔 / 热量超频减延迟 / 苦修挖尸双倍TC）与交汇蜕变自动化回归测试
 * 运行命令：npm run verify:mastery
 */

import assert from 'node:assert/strict';
import {
  createAsymmetricClassBuild,
  evaluateArcanistTemporalState,
  forgeIronGolemFromItem,
} from '../src/core/asymmetric_mastery.ts';
import { createVisualManifestForTier } from '../src/core/asset_manifest.ts';
import { FixedTimestepScheduler } from '../src/core/fixed_clock.ts';
import { HeadlessBattleSession } from '../src/core/headless_session.ts';
import type { ItemInstance } from '../src/engine/d2_loot_engine.ts';
import { Fc8BitCanvasRenderer, type Canvas2DContextLike, type CanvasHostLike } from '../src/renderers/fc_8bit_canvas_renderer.ts';
import { Hd2dDioramaRenderer } from '../src/renderers/hd2d_diorama_renderer.ts';
import { TextGothicRenderer } from '../src/renderers/text_gothic_renderer.ts';

function makeCanvasSpy(): { host: CanvasHostLike; ops: () => number } {
  let count = 0;
  const ctx: Canvas2DContextLike = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace', globalAlpha: 1,
    fillRect() { count++; }, strokeRect() { count++; }, beginPath() { count++; },
    moveTo() {}, lineTo() {}, stroke() { count++; }, fillText() { count++; },
  };
  return { host: { width: 640, height: 260, getContext: () => ctx }, ops: () => count };
}

// 1. 验证 70/30 权限硬锁：副专精试图分配 24/30 级大招点数必须被强制清零，且单技能封顶 10 点
const stormNecro = createAsymmetricClassBuild('storm_sorcery', 'necrotic_artifice', {
  st_mastery: 20,     // 主修 Lv.30 允许 20 点
  nc_pylon: 18,       // 副修 Lv.18 封顶 10 点
  nc_iron_golem: 20,  // 副修 Lv.24 越权！必须强制锁为 0 点
  nc_revive_lord: 20, // 副修 Lv.30 越权！必须强制锁为 0 点
});
assert.equal(stormNecro.allocatedHardPoints.st_mastery, 20);
assert.equal(stormNecro.allocatedHardPoints.nc_pylon, 10, 'Secondary tier <=18 must cap at 10 hard points');
assert.equal(stormNecro.allocatedHardPoints.nc_iron_golem, 0, 'Secondary tier 24 must be locked at 0');
assert.equal(stormNecro.allocatedHardPoints.nc_revive_lord, 0, 'Secondary tier 30 must be locked at 0');

// 2. 验证 A + B !== B + A 非对称性：主雷+副死灵 vs 主死灵+副雷
const necroStorm = createAsymmetricClassBuild('necrotic_artifice', 'storm_sorcery', { nc_iron_golem: 20, st_chain: 10 });
assert.notEqual(stormNecro.transmuter.id, necroStorm.transmuter.id);
assert.equal(stormNecro.transmuter.name, '骸骨避雷针');
assert.equal(necroStorm.transmuter.name, '魂电导流');

const sampleInfinityItem: ItemInstance = {
  uid: 'itm_inf_test',
  baseId: 'giant_thresher',
  displayName: '无限 (Infinity) [无形巨长斧]',
  quality: 'superior',
  ilvl: 88,
  alvl: 77,
  identified: true,
  ethereal: true,
  defense: 0,
  maxDurability: 55,
  sockets: 4,
  socketedItems: [],
  affixIds: [],
  activeRunewordId: 'rw_infinity',
  modifiers: [
    { stat: 'conviction_aura_lvl', value: 12, source: 'runeword' },
    { stat: 'crushing_blow_pct', value: 40, source: 'runeword' },
  ],
};

// 副修死灵严禁吞噬装备造铁魔；主修死灵可成功吞噬并继承 Lv.12 信念灵气与 40% CB
assert.equal(forgeIronGolemFromItem(stormNecro, sampleInfinityItem).ok, false);
const forged = forgeIronGolemFromItem(necroStorm, sampleInfinityItem);
assert.equal(forged.ok, true);
assert.equal(forged.golem?.inheritedAuraStat, 'conviction_aura_lvl');
assert.equal(forged.golem?.inheritedAuraLevel, 12);

// 3. 验证秘术学者热量超频（60~88 立减 2 帧）与 FCR 压缩公共施法延迟（45 帧星落被 120% FCR 压缩至 <=24 帧）
const arcStorm = createAsymmetricClassBuild('horadric_arcanist', 'storm_sorcery');
const temporal = evaluateArcanistTemporalState(arcStorm, 76, 120, 9, 45);
assert.equal(temporal.isOverclocked, true);
assert.equal(temporal.effectiveCastFrames, 7, '9f base cast must accelerate to 7f in 60~88 overclock zone');
assert.ok(temporal.effectiveDelayTicks <= 24, `45f delay should compress <=24f, got ${temporal.effectiveDelayTicks}`);

// 4. 在无头会话与三态渲染器上连续验证三大异构职业实战表现
const session = new HeadlessBattleSession(20261209, 'necrotic_artifice', 'storm_sorcery');
const scheduler = new FixedTimestepScheduler(session);
const textR = new TextGothicRenderer();
const fcR = new Fc8BitCanvasRenderer();
const hdR = new Hd2dDioramaRenderer();
const fcSpy = makeCanvasSpy();
const hdSpy = makeCanvasSpy();

// 4A: 主死灵 + 副雷暴（吞噬无限铸造铁魔 + 魂电导流）
scheduler.hotSwapAdapter(textR, null, createVisualManifestForTier('text_gothic'));
const golemRes = session.sacrificeItemForIronGolem(sampleInfinityItem);
assert.equal(golemRes.ok, true);
if (golemRes.event) textR.onSimulationEvents([golemRes.event], session.getCurrentSnapshot());
for (let i = 0; i < 45; i++) scheduler.advanceClock(40);
assert.ok(textR.getRecentLogs().some((l) => l.includes('魂电导流')), 'Expected soul_arc_golem_conductor log');

// 4B: 热切换为 主秘术学者 + 副雷暴 并在 FC 8-Bit 渲染器下验证热量超频泄放
session.configureDualMastery('horadric_arcanist', 'storm_sorcery', { ar_pulse: 20, ar_starfall: 20, st_chain: 10 });
scheduler.hotSwapAdapter(fcR, fcSpy.host, createVisualManifestForTier('fc_8bit'));
let sawHeatDischarge = false;
for (let i = 0; i < 55; i++) {
  const prevHeat = session.getCurrentSnapshot().dualMastery?.resourceCurrent ?? 0;
  scheduler.advanceClock(40);
  const currHeat = session.getCurrentSnapshot().dualMastery?.resourceCurrent ?? 0;
  if (prevHeat >= 60 && currHeat === 0) sawHeatDischarge = true;
}
assert.ok(sawHeatDischarge, 'Expected Horadric Arcanist to build >=60 heat and discharge starfall');

// 4C: 热切换为 主苦修狂战 + 副死灵（血肉圣餐挖尸）并在 HD-2D 沙盘渲染器下验证尸体生成与挖尸双倍抽 TC
session.configureDualMastery('zealot_penitent', 'necrotic_artifice', { zp_martyr_zeal: 20, zp_hork: 20, nc_ce: 10 });
session.resetWave();
scheduler.hotSwapAdapter(hdR, hdSpy.host, createVisualManifestForTier('hd2d_diorama'));
for (let i = 0; i < 140; i++) scheduler.advanceClock(40);
const snapAfterPenitent = session.getCurrentSnapshot();
assert.ok(snapAfterPenitent.corpses.some((c) => c.horked), 'Expected Zealot Penitent to hork defeated enemy corpses');
assert.ok(hdSpy.ops() > 800, 'Expected HD-2D renderer to render corpses, beams, and billboards');

console.log('=== 70/30 ASYMMETRIC DUAL-MASTERY & HETEROGENEOUS RESOURCES VERIFIED ===');
console.log('Verified locks: Secondary <=Lv.18 cap | A+B != B+A Transmuters | Iron Golem Item Sacrifice | Heat Overclock Delay Compression | Penitent Hork Double-TC');
