/**
 * 无头核心 + 三态渲染器（Text / FC 8-Bit / HD-2D）热插拔与双缓冲插值自动化回归测试
 * 直接在 WSL 执行：node scripts/verify_headless_architecture.ts
 */

import assert from 'node:assert/strict';
import { createVisualManifestForTier } from '../src/core/asset_manifest.ts';
import { FixedTimestepScheduler } from '../src/core/fixed_clock.ts';
import { HeadlessBattleSession } from '../src/core/headless_session.ts';
import { Fc8BitCanvasRenderer, type Canvas2DContextLike, type CanvasHostLike } from '../src/renderers/fc_8bit_canvas_renderer.ts';
import { Hd2dDioramaRenderer } from '../src/renderers/hd2d_diorama_renderer.ts';
import { TextGothicRenderer } from '../src/renderers/text_gothic_renderer.ts';

/** 无头录制型 Canvas 2D 桩：在无浏览器的纯 Node CLI 中统计像素/光影绘制调用次数 */
function createHeadlessCanvasSpy(): { host: CanvasHostLike; getDrawOps: () => number } {
  let ops = 0;
  const ctx: Canvas2DContextLike = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px monospace',
    globalAlpha: 1,
    fillRect() { ops++; },
    strokeRect() { ops++; },
    beginPath() { ops++; },
    moveTo() {},
    lineTo() {},
    stroke() { ops++; },
    fillText() { ops++; },
  };
  return {
    host: {
      width: 640,
      height: 260,
      getContext: () => ctx,
    },
    getDrawOps: () => ops,
  };
}

const session = new HeadlessBattleSession(20261209);
const scheduler = new FixedTimestepScheduler(session);

const textRenderer = new TextGothicRenderer();
const fc8BitRenderer = new Fc8BitCanvasRenderer();
const hd2dRenderer = new Hd2dDioramaRenderer();
const spy8Bit = createHeadlessCanvasSpy();
const spyHd2d = createHeadlessCanvasSpy();

// 阶段 1：挂载纯文字摸鱼渲染器，按 60Hz (16.67ms/frame) 推进 90 个屏幕渲染帧（= 1500ms -> 37 个 40ms 逻辑帧）
scheduler.hotSwapAdapter(textRenderer, null, createVisualManifestForTier('text_gothic'));
let nonZeroAlphaCount = 0;
for (let f = 0; f < 90; f++) {
  const { alpha } = scheduler.advanceClock(16.67);
  if (alpha > 0.01 && alpha < 0.99) nonZeroAlphaCount++;
}
const tickAfterText = session.getCurrentSnapshot().tick;
assert.equal(tickAfterText, 37, `Expected 37 logic ticks at 1500.3ms, got ${tickAfterText}`);
assert.ok(nonZeroAlphaCount > 50, 'Expected fractional alpha interpolation between 40ms ticks');
assert.ok(textRenderer.getRecentLogs().some((l) => l.includes('破除免疫')), 'Expected TextRenderer to capture IMMUNITY_BROKEN event');
const textSnapshot = session.getCurrentSnapshot();
const summaryLines = textRenderer.getLatestSummary().split('\n');
assert.equal(summaryLines[0], `Tick #${textSnapshot.tick} | DPS ${textSnapshot.dps}`);
assert.equal(summaryLines.length, 1 + (textSnapshot.dualMastery ? 1 : 0) + textSnapshot.units.filter((u) => u.alive).length,
  'Expected separate header, mastery and living-unit lines in the text summary');

// 阶段 2：在战斗中途（第 37 逻辑帧，弹道飞行中！）热插拔切换至 FC 8-Bit 像素渲染器
scheduler.hotSwapAdapter(fc8BitRenderer, spy8Bit.host, createVisualManifestForTier('fc_8bit'));
assert.equal(session.getCurrentSnapshot().tick, 37, 'Hot-swap must preserve exact logic tick without reset');
for (let f = 0; f < 90; f++) {
  scheduler.advanceClock(16.67);
}
const tickAfter8Bit = session.getCurrentSnapshot().tick;
assert.equal(tickAfter8Bit, 75, `Expected 75 logic ticks after second 1.5s window, got ${tickAfter8Bit}`);
assert.ok(spy8Bit.getDrawOps() > 500, 'Expected FC 8-Bit renderer to emit pixel sprite & lightning draw calls');

// 阶段 3：再次在战斗中途无缝热切换至《八方旅人》风 HD-2D 剧场沙盘渲染器
scheduler.hotSwapAdapter(hd2dRenderer, spyHd2d.host, createVisualManifestForTier('hd2d_diorama'));
assert.equal(session.getCurrentSnapshot().tick, 75, 'Second hot-swap must preserve exact logic tick');
for (let f = 0; f < 90; f++) {
  scheduler.advanceClock(16.67);
}
const finalSnap = session.getCurrentSnapshot();
assert.equal(finalSnap.tick, 112, `Expected 112 total logic ticks, got ${finalSnap.tick}`);
assert.ok(spyHd2d.getDrawOps() > 500, 'Expected HD-2D diorama renderer to emit perspective lighting & billboard draw calls');

console.log('=== HEADLESS + MULTI-TIER RENDER ADAPTER VERIFICATION PASSED ===');
console.log(`Logic Ticks Executed: ${finalSnap.tick} (${finalSnap.timeSec}s) | Live DPS: ${finalSnap.dps}`);
console.log(`Text Logs Captured:   ${textRenderer.getRecentLogs().length} (Sample: ${textRenderer.getRecentLogs()[0]})`);
console.log(`FC 8-Bit Draw Calls:  ${spy8Bit.getDrawOps()} across ${fc8BitRenderer.getFrameDrawCount()} 60Hz frames`);
console.log(`HD-2D Diorama Calls:  ${spyHd2d.getDrawOps()} across ${hd2dRenderer.getRenderedFrames()} 60Hz frames`);
