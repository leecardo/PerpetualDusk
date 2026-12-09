/**
 * 25fps（40ms 固定逻辑步长）+ 高刷渲染插值（Alpha Interpolation）双缓冲时钟调度器
 * 支持运行时零丢状态热切换 IRenderAdapter（Text <-> FC 8-Bit <-> HD-2D）
 */

import type {
  IRenderAdapter,
  SimulationEvent,
  VisualAssetManifest,
  WorldSnapshot,
} from './render_protocol.ts';

export const LOGIC_TICK_MS = 40; // 25 Ticks/sec 原版暗黑2帧率基准
export const MAX_CATCHUP_TICKS_PER_FRAME = 8;

export interface IHeadlessSimulationSource {
  getCurrentSnapshot(): WorldSnapshot;
  stepLogicTick(): { snapshot: WorldSnapshot; events: SimulationEvent[] };
}

export class FixedTimestepScheduler {
  private accumulatorMs = 0;
  private prevSnapshot: WorldSnapshot;
  private currSnapshot: WorldSnapshot;
  private activeAdapter: IRenderAdapter | null = null;
  private hostContainer: unknown | null = null;
  private speedMultiplier = 1;
  private paused = false;

  private readonly sim: IHeadlessSimulationSource;
  constructor(sim: IHeadlessSimulationSource) {
    this.sim = sim;
    const initial = sim.getCurrentSnapshot();
    this.prevSnapshot = initial;
    this.currSnapshot = initial;
  }

  /**
   * 运行时无缝热插拔渲染适配器（不重置 tick、不丢失飞行弹道与硬直帧状态！）
   */
  public hotSwapAdapter(
    nextAdapter: IRenderAdapter,
    container: unknown | null,
    manifest: VisualAssetManifest
  ): void {
    if (this.activeAdapter) {
      this.activeAdapter.unmount();
    }
    this.hostContainer = container;
    this.activeAdapter = nextAdapter;
    this.activeAdapter.mount(this.hostContainer, manifest);
    // 挂载后立即用当前双缓冲快照渲染首帧，实现 0 闪烁切换
    const alpha = Math.max(0, Math.min(0.999, this.accumulatorMs / LOGIC_TICK_MS));
    this.activeAdapter.renderFrame(this.prevSnapshot, this.currSnapshot, alpha);
  }

  public setSpeedMultiplier(mult: 1 | 2 | 5): void {
    this.speedMultiplier = mult;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public getActiveAdapter(): IRenderAdapter | null {
    return this.activeAdapter;
  }

  /**
   * 由外部 requestAnimationFrame(dt) 或测试驱动器推进任意毫秒数 deltaMs：
   * - 每满 40ms 触发一次确定性逻辑帧并派发领域事件
   * - 余数折算为 alpha in [0, 1) 驱动高刷平滑插值渲染
   */
  public advanceClock(realDeltaMs: number): { ticksExecuted: number; alpha: number } {
    if (this.paused) {
      const frozenAlpha = Math.max(0, Math.min(0.999, this.accumulatorMs / LOGIC_TICK_MS));
      if (this.activeAdapter) {
        this.activeAdapter.renderFrame(this.prevSnapshot, this.currSnapshot, frozenAlpha);
      }
      return { ticksExecuted: 0, alpha: frozenAlpha };
    }

    const scaledDelta = Math.max(0, realDeltaMs) * this.speedMultiplier;
    this.accumulatorMs += scaledDelta;

    let ticksExecuted = 0;
    while (this.accumulatorMs >= LOGIC_TICK_MS && ticksExecuted < MAX_CATCHUP_TICKS_PER_FRAME) {
      this.prevSnapshot = this.currSnapshot;
      const { snapshot, events } = this.sim.stepLogicTick();
      this.currSnapshot = snapshot;
      this.accumulatorMs -= LOGIC_TICK_MS;
      ticksExecuted += 1;

      if (this.activeAdapter && events.length > 0) {
        this.activeAdapter.onSimulationEvents(events, this.currSnapshot);
      }
    }

    // 防止标签页长时间休眠唤醒后卡顿堆积（超长离线走蒙特卡洛结算器）
    if (this.accumulatorMs >= LOGIC_TICK_MS * MAX_CATCHUP_TICKS_PER_FRAME) {
      this.accumulatorMs = 0;
    }

    const alpha = Math.max(0, Math.min(0.999, this.accumulatorMs / LOGIC_TICK_MS));
    if (this.activeAdapter) {
      this.activeAdapter.renderFrame(this.prevSnapshot, this.currSnapshot, alpha);
    }
    return { ticksExecuted, alpha };
  }
}
