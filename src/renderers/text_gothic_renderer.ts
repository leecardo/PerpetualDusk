/**
 * 阶段一渲染器：纯文字暗黑哥特摸鱼适配器（TextGothicRenderer）
 * - 彻底忽略 alpha 高刷插值，按逻辑帧低功耗消费方位标签与高价值领域事件
 * - 兼容 Node 无界面测试（container = null）与浏览器 DOM 容器挂载
 */

import type {
  IRenderAdapter,
  SimulationEvent,
  VisualAssetManifest,
  WorldSnapshot,
} from '../core/render_protocol.ts';
import { describePositionInText } from '../core/stage_geometry.ts';

interface DomElementLike {
  innerHTML: string;
}

export class TextGothicRenderer implements IRenderAdapter {
  public readonly tier = 'text_gothic' as const;
  public readonly displayName = '哥特纯文字摸鱼视图';

  private container: DomElementLike | null = null;
  private manifest: VisualAssetManifest | null = null;
  private logs: string[] = [];
  private lastRenderedTick = -1;
  private latestSummary = '';

  public mount(container: unknown | null, manifest: VisualAssetManifest): void {
    this.container = (container as DomElementLike) ?? null;
    this.manifest = manifest;
    this.lastRenderedTick = -1;
  }

  public onSimulationEvents(events: SimulationEvent[], _snapshot: WorldSnapshot): void {
    for (const ev of events) {
      const sec = (ev.tick / 25).toFixed(1);
      switch (ev.type) {
        case 'IMMUNITY_BROKEN':
          this.pushLine(`[${sec}s] ⚡ 破除免疫：${ev.targetName} 闪电抗性由 ${ev.rawRes}% 撕裂至 ${ev.brokenRes}%（${ev.sourceLabel}）`);
          break;
        case 'HIT_RECOVERY_INTERRUPT':
          this.pushLine(`[${sec}s] ⚠ 硬直打断：${ev.victimName} 触发 ${ev.fhrFrames} 帧受击硬直，【${ev.interruptedSkill}】前摇中断！`);
          break;
        case 'UNIT_KILLED':
          this.pushLine(`[${sec}s] ☠ 讨伐击杀：${ev.victimName} 倒在了血泊中！`);
          break;
        case 'LOOT_DROPPED':
          this.pushLine(`[${sec}s] ★ 战利品落地：【${ev.itemName}】${ev.lp ? ` (★${ev.lp}LP)` : ''}`);
          break;
        case 'IRON_GOLEM_FORGED':
          this.pushLine(`[${sec}s] ⚙ 铁魔铸造：吞噬【${ev.consumedItemName}】苏醒（${ev.auraLabel} | HP ${ev.golemHp}）`);
          break;
        case 'ARCANE_HEAT_DISCHARGE':
          this.pushLine(`[${sec}s] ⏳ 时序超频泄放：倾泻 ${ev.heatReleased} 点奥术热量施放【${ev.skillName}】（冷却被 FCR 压缩至 ${ev.compressedDelayTicks} 帧）`);
          break;
        case 'CORPSE_HORKED_DOUBLE_TC':
          this.pushLine(`[${sec}s] 🩸 苦修挖尸（无视NoDrop）：搜刮 ${ev.corpseName} 亡骸额外爆出【${ev.bonusLootName}】${ev.triggeredExplosion ? ' 并触发血肉圣餐尸爆！' : ''}`);
          break;
        case 'TRANSMUTER_TRIGGERED':
          this.pushLine(`[${sec}s] ❖ 交汇蜕变【${ev.transmuterName}】：${ev.summary}`);
          break;
        default:
          break;
      }
    }
  }

  public renderFrame(_prevSnapshot: WorldSnapshot, currSnapshot: WorldSnapshot, _alpha: number): void {
    // 纯文字模式无需 60fps 重复刷 DOM，仅在逻辑帧推进时更新一次文本摘要
    if (currSnapshot.tick === this.lastRenderedTick) return;
    this.lastRenderedTick = currSnapshot.tick;

    const unitLines = currSnapshot.units
      .filter((u) => u.alive)
      .map((u) => {
        const entry = this.manifest?.entries[u.assetKey];
        const glyph = entry?.text.glyph ?? '•';
        const posTag = describePositionInText(u.pos, u.team);
        return `${glyph} ${u.name} [${posTag}] HP:${u.hp}/${u.maxHp} (${u.phase} ${u.elapsedFrames}/${u.totalFrames}f)`;
      });

    const dm = currSnapshot.dualMastery;
    const dmHeader = dm
      ? `[${dm.primaryName}70% + ${dm.secondaryName}30% | 蜕变:${dm.transmuterName}] ${dm.resourceLabel}: ${dm.resourceCurrent}/${dm.resourceMax} | 地面亡骸:${dm.corpseCount}${dm.ironGolemItemName ? ` | 铁魔:${dm.ironGolemItemName}` : ''}\n`
      : '';
    this.latestSummary = `Tick #${currSnapshot.tick} | DPS ${currSnapshot.dps}\n` + dmHeader + unitLines.join('\n');

    if (this.container) {
      this.container.innerHTML = `<pre style="margin:0;font-size:12px;line-height:1.5;color:#e7e5e4;">${this.latestSummary}</pre>`;
    }
  }

  public getRecentLogs(): readonly string[] {
    return this.logs;
  }

  public getLatestSummary(): string {
    return this.latestSummary;
  }

  public unmount(): void {
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.container = null;
  }

  private pushLine(line: string): void {
    this.logs.unshift(line);
    if (this.logs.length > 30) this.logs.pop();
  }
}
