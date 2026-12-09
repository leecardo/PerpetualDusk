/**
 * 阶段二渲染器：FC 红白机 8-Bit 复古像素画布适配器（Fc8BitCanvasRenderer）
 * - 消费 prevSnapshot / currSnapshot + alpha 做 60/144Hz 精灵平滑插值
 * - 使用 8x8 位图掩码绘制像素角色、四相位跳帧姿态、折线像素电弧、像素跳字与 CRT 扫描线
 */

import type {
  IRenderAdapter,
  SimulationEvent,
  UnitRenderSnapshot,
  VisualAssetManifest,
  WorldSnapshot,
} from '../core/render_protocol.ts';
import { lerpStagePosition } from '../core/stage_geometry.ts';

/** 最小化 Canvas 2D 上下文结构契约（支持真实浏览器 Canvas 与 Node 无头录制桩） */
export interface Canvas2DContextLike {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  globalAlpha: number;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
}

export interface CanvasHostLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): Canvas2DContextLike | null;
}

interface FloatingPixelPop {
  text: string;
  x: number;
  lane: number;
  color: string;
  ttlFrames: number;
}

export class Fc8BitCanvasRenderer implements IRenderAdapter {
  public readonly tier = 'fc_8bit' as const;
  public readonly displayName = 'FC 8-Bit 复古像素舞台';

  private canvas: CanvasHostLike | null = null;
  private ctx: Canvas2DContextLike | null = null;
  private manifest: VisualAssetManifest | null = null;
  private pops: FloatingPixelPop[] = [];
  private frameDraws = 0;

  public mount(container: unknown | null, manifest: VisualAssetManifest): void {
    this.manifest = manifest;
    if (container && typeof (container as CanvasHostLike).getContext === 'function') {
      this.canvas = container as CanvasHostLike;
      this.ctx = this.canvas.getContext('2d');
    }
  }

  public onSimulationEvents(events: SimulationEvent[], _snapshot: WorldSnapshot): void {
    for (const ev of events) {
      if (ev.type === 'DAMAGE_APPLIED') {
        this.pops.push({
          text: ev.isCrushingBlow ? `CB!-${ev.amount}` : `-${ev.amount}`,
          x: ev.targetPos.x,
          lane: ev.targetPos.lane,
          color: ev.isCrushingBlow ? '#facc15' : '#7dd3fc',
          ttlFrames: 24,
        });
      } else if (ev.type === 'IMMUNITY_BROKEN') {
        this.pops.push({
          text: 'BREAK!',
          x: ev.targetPos.x,
          lane: ev.targetPos.lane,
          color: '#e879f9',
          ttlFrames: 40,
        });
      } else if (ev.type === 'CORPSE_HORKED_DOUBLE_TC') {
        this.pops.push({ text: 'HORK!★', x: ev.pos.x, lane: ev.pos.lane, color: '#fbbf24', ttlFrames: 42 });
      } else if (ev.type === 'ARCANE_HEAT_DISCHARGE') {
        this.pops.push({ text: `HEAT-${ev.heatReleased}!`, x: 2.2, lane: 1, color: '#fb923c', ttlFrames: 36 });
      } else if (ev.type === 'IRON_GOLEM_FORGED') {
        this.pops.push({ text: 'GOLEM!', x: ev.pos.x, lane: ev.pos.lane, color: '#cbd5e1', ttlFrames: 42 });
      }
    }
  }

  public renderFrame(prevSnapshot: WorldSnapshot, currSnapshot: WorldSnapshot, alpha: number): void {
    this.frameDraws += 1;
    if (!this.canvas || !this.ctx || !this.manifest) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. NES 暗夜地牢背景与三条像素石砖跑道
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.manifest.stageStyle.skyTopHex;
    ctx.fillRect(0, 0, w, Math.floor(h * 0.34));
    ctx.fillStyle = this.manifest.stageStyle.floorStoneHex;
    ctx.fillRect(0, Math.floor(h * 0.34), w, Math.ceil(h * 0.66));

    for (let lane = 0; lane < 3; lane++) {
      const ly = this.laneToScreenY(lane, h);
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, ly - 14, w - 24, 24);
    }

    // 1.5 绘制地面亡骸与【骸骨避雷针】像素骨桩 + 顶部 8-Bit 异构资源槽
    for (const corpse of currSnapshot.corpses) {
      const cx = this.stageXToScreen(corpse.pos.x, w);
      const cy = this.laneToScreenY(corpse.pos.lane, h);
      ctx.fillStyle = corpse.isLightningPylon ? '#c084fc' : (corpse.horked ? '#57534e' : '#d6d3d1');
      ctx.fillRect(cx - 8, cy - 6, 16, 6);
      if (corpse.isLightningPylon) ctx.fillRect(cx - 2, cy - 18, 4, 12);
    }
    if (currSnapshot.dualMastery) {
      const dm = currSnapshot.dualMastery;
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(12, 8, 220, 14);
      const ratio = Math.max(0, Math.min(1, dm.resourceCurrent / Math.max(1, dm.resourceMax)));
      ctx.fillStyle = dm.isOverclocked ? '#fb923c' : '#38bdf8';
      ctx.fillRect(14, 10, Math.round(216 * ratio), 10);
    }

    // 2. 按战线顺序绘制 8x8 像素点阵角色（带 alpha 帧间位移平滑与四相位动作偏移）
    const prevMap = new Map<string, UnitRenderSnapshot>(prevSnapshot.units.map((u) => [u.uid, u]));
    const aliveSorted = [...currSnapshot.units]
      .filter((u) => u.alive)
      .sort((a, b) => a.pos.lane - b.pos.lane);

    for (const unit of aliveSorted) {
      const prevU = prevMap.get(unit.uid) ?? unit;
      const interp = lerpStagePosition(prevU.pos, unit.pos, alpha);
      const sx = this.stageXToScreen(interp.x, w);
      const sy = this.laneToScreenY(interp.laneFloat, h);
      this.draw8BitUnit(ctx, unit, sx, sy);
    }

    // 3. 绘制像素锯齿连锁闪电弹道
    for (const proj of currSnapshot.projectiles) {
      const fx = this.stageXToScreen(proj.fromPos.x, w);
      const fy = this.laneToScreenY(proj.fromPos.lane, h) - 12;
      const tx = this.stageXToScreen(proj.toPos.x, w);
      const ty = this.laneToScreenY(proj.toPos.lane, h) - 12;
      const cx = fx + (tx - fx) * proj.progress01;
      const cy = fy + (ty - fy) * proj.progress01;

      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo((fx + cx) * 0.5, (fy + cy) * 0.5 - 8);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }

    // 4. 像素伤害跳字与 CRT 扫描线
    ctx.font = 'bold 11px monospace';
    const nextPops: FloatingPixelPop[] = [];
    for (const p of this.pops) {
      const px = this.stageXToScreen(p.x, w) - 16;
      const py = this.laneToScreenY(p.lane, h) - 28 - (24 - p.ttlFrames);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, px, py);
      p.ttlFrames -= 1;
      if (p.ttlFrames > 0) nextPops.push(p);
    }
    this.pops = nextPops;
  }

  public getFrameDrawCount(): number {
    return this.frameDraws;
  }

  public unmount(): void {
    this.pops = [];
    this.ctx = null;
    this.canvas = null;
  }

  private draw8BitUnit(ctx: Canvas2DContextLike, u: UnitRenderSnapshot, sx: number, sy: number): void {
    const entry = this.manifest?.entries[u.assetKey];
    const cfg = entry?.fc8Bit;
    const scale = cfg?.scale ?? 4;
    const rows = cfg?.spriteRows8x8 ?? [0x3c, 0x7e, 0xff, 0xff, 0x7e, 0x3c, 0x66, 0xc3];

    // 四相位像素姿态反馈：windup 上浮蓄力，active 前冲，hit_stun 后仰白闪
    const lungeX = u.phase === 'active' ? (u.facing === 'right' ? 6 : -6) : u.phase === 'hit_stun' ? (u.facing === 'right' ? -5 : 5) : 0;
    const bobY = u.phase === 'windup' ? -4 : 0;
    const color = u.phase === 'hit_stun' ? '#ffffff' : (cfg?.primaryHex ?? '#60a5fa');

    const left = Math.round(sx - (8 * scale) / 2 + lungeX);
    const top = Math.round(sy - 8 * scale + bobY);

    ctx.fillStyle = color;
    for (let r = 0; r < rows.length; r++) {
      const mask = rows[r];
      for (let c = 0; c < 8; c++) {
        const bitCol = u.facing === 'right' ? 7 - c : c;
        if ((mask >> bitCol) & 1) {
          ctx.fillRect(left + c * scale, top + r * scale, scale, scale);
        }
      }
    }

    // 头顶复古血条
    const barW = 30;
    const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = '#000000';
    ctx.fillRect(Math.round(sx - barW / 2), top - 8, barW, 4);
    ctx.fillStyle = u.team === 'ally' ? '#22c55e' : '#ef4444';
    ctx.fillRect(Math.round(sx - barW / 2), top - 8, Math.round(barW * hpRatio), 4);
  }

  private stageXToScreen(x: number, width: number): number {
    return Math.round(28 + ((x - 0.5) / 11.0) * (width - 56));
  }

  private laneToScreenY(laneFloat: number, height: number): number {
    const topBase = height * 0.48;
    const laneGap = height * 0.19;
    return Math.round(topBase + laneFloat * laneGap);
  }
}
