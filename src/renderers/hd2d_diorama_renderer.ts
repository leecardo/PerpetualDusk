/**
 * 阶段三渲染器：《八方旅人》风格 HD-2D 微缩剧场沙盘适配器（Hd2dDioramaRenderer）
 * 核心视觉特征：
 * 1. 2.5D 梯形透视微缩石板沙盘（Diorama Perspective：近宽远窄纵深投影）
 * 2. 地面动态点光源叠加层（米山脚下信念翠绿光池、飞行电弧实时照亮石板地面）
 * 3. 像素立绘纸片人（Billboard）斜长地面投影 + 前后景移轴虚化（Tilt-Shift Bokeh）飘浮萤火
 * 4. 响应 PRESENTATION_CUE ('octopath_break_flash') 触发非阻塞破防压暗聚光爆闪与相机微震！
 */

import type {
  IRenderAdapter,
  PresentationCue,
  SimulationEvent,
  StagePosition,
  UnitRenderSnapshot,
  VisualAssetManifest,
  WorldSnapshot,
} from '../core/render_protocol.ts';
import { lerpStagePosition } from '../core/stage_geometry.ts';
import type { Canvas2DContextLike, CanvasHostLike } from './fc_8bit_canvas_renderer.ts';

interface ActiveVisualCue {
  cue: PresentationCue;
  remainingFrames: number;
  totalFrames: number;
}

export class Hd2dDioramaRenderer implements IRenderAdapter {
  public readonly tier = 'hd2d_diorama' as const;
  public readonly displayName = 'HD-2D 八方剧场沙盘视图';

  private canvas: CanvasHostLike | null = null;
  private ctx: Canvas2DContextLike | null = null;
  private manifest: VisualAssetManifest | null = null;
  private activeCues: ActiveVisualCue[] = [];
  private frameCount = 0;

  public mount(container: unknown | null, manifest: VisualAssetManifest): void {
    this.manifest = manifest;
    if (container && typeof (container as CanvasHostLike).getContext === 'function') {
      this.canvas = container as CanvasHostLike;
      this.ctx = this.canvas.getContext('2d');
    }
  }

  public onSimulationEvents(events: SimulationEvent[], _snapshot: WorldSnapshot): void {
    for (const ev of events) {
      if (ev.type === 'CORPSE_HORKED_DOUBLE_TC') {
        this.activeCues.push({
          cue: { cueType: 'unique_beam', focusPos: ev.pos, intensity: 1.0, visualDurationMs: 650, label: 'HORK' },
          remainingFrames: 36,
          totalFrames: 36,
        });
      } else if (ev.type === 'PRESENTATION_CUE') {
        const frames = Math.max(8, Math.round(ev.cue.visualDurationMs / 16.67));
        this.activeCues.push({
          cue: ev.cue,
          remainingFrames: frames,
          totalFrames: frames,
        });
      }
    }
  }

  public renderFrame(prevSnapshot: WorldSnapshot, currSnapshot: WorldSnapshot, alpha: number): void {
    this.frameCount += 1;
    if (!this.canvas || !this.ctx || !this.manifest) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 检查是否有《八方旅人》式破免特写激活（计算镜头微震与背景压暗系数）
    const breakCue = this.activeCues.find((c) => c.cue.cueType === 'octopath_break_flash');
    const shakeX = breakCue ? Math.round(Math.sin(this.frameCount * 1.9) * 3) : 0;

    // 1. 远景哥特夜空与视差废墟暗影
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.manifest.stageStyle.skyTopHex;
    ctx.fillRect(0, 0, w, h);

    // 2. 2.5D 梯形透视石板舞台（上窄下宽营造微缩模型 Diorama 立体感）
    ctx.fillStyle = this.manifest.stageStyle.floorStoneHex;
    ctx.fillRect(16 + shakeX, Math.floor(h * 0.36), w - 32, Math.floor(h * 0.54));

    // 破免演出期间压暗环境背景以凸显高饱和聚光特效
    if (breakCue) {
      ctx.globalAlpha = 0.45 * (breakCue.remainingFrames / breakCue.totalFrames);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    // 3. 地面动态点光源光池（米山信念灵气绿光、飞行电弧地面蓝白反光）
    const prevMap = new Map<string, UnitRenderSnapshot>(prevSnapshot.units.map((u) => [u.uid, u]));
    for (const u of currSnapshot.units) {
      if (!u.alive) continue;
      const hd = this.manifest.entries[u.assetKey]?.hd2d;
      if (!hd?.emissiveHex) continue;
      const p = lerpStagePosition((prevMap.get(u.uid) ?? u).pos, u.pos, alpha);
      const pt = this.projectDiorama({ x: p.x, lane: Math.round(p.laneFloat) as 0 | 1 | 2 }, w, h, p.laneFloat);
      ctx.globalAlpha = u.phase === 'active' ? 0.34 : 0.18;
      ctx.fillStyle = hd.emissiveHex;
      ctx.fillRect(pt.sx - 28 + shakeX, pt.sy - 8, 56, 16);
    }

    for (const proj of currSnapshot.projectiles) {
      const lx = proj.fromPos.x + (proj.toPos.x - proj.fromPos.x) * proj.progress01;
      const ll = proj.fromPos.lane + (proj.toPos.lane - proj.fromPos.lane) * proj.progress01;
      const pt = this.projectDiorama({ x: lx, lane: 1 }, w, h, ll);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(pt.sx - 22 + shakeX, pt.sy - 6, 44, 12);
    }
    ctx.globalAlpha = 1;

    // 3.5 绘制 2.5D 透视地面亡骸骨桩点光源与苦修挖尸通天暗金光柱
    for (const corpse of currSnapshot.corpses) {
      const cp = this.projectDiorama(corpse.pos, w, h);
      ctx.globalAlpha = corpse.isLightningPylon ? 0.42 : 0.25;
      ctx.fillStyle = corpse.isLightningPylon ? '#a855f7' : '#78716c';
      ctx.fillRect(cp.sx - 12 + shakeX, cp.sy - (corpse.isLightningPylon ? 18 : 5), 24, corpse.isLightningPylon ? 18 : 5);
    }
    for (const ac of this.activeCues) {
      if (ac.cue.cueType === 'unique_beam') {
        const bp = this.projectDiorama(ac.cue.focusPos, w, h);
        ctx.globalAlpha = 0.35 * (ac.remainingFrames / ac.totalFrames);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(bp.sx - 6 + shakeX, 12, 12, bp.sy - 12);
      }
    }
    ctx.globalAlpha = 1;

    // 4. 按 Z 轴深度（lane 从后往前）绘制斜长投影与纸片人立牌（Billboard）
    const sortedUnits = [...currSnapshot.units]
      .filter((u) => u.alive)
      .sort((a, b) => a.pos.lane - b.pos.lane);

    for (const u of sortedUnits) {
      const interp = lerpStagePosition((prevMap.get(u.uid) ?? u).pos, u.pos, alpha);
      const pt = this.projectDiorama(u.pos, w, h, interp.laneFloat, interp.x);
      const hd = this.manifest.entries[u.assetKey]?.hd2d;
      const bh = Math.round((hd?.billboardHeightUnits ?? 1.6) * 24 * pt.depthScale);
      const bw = Math.round(bh * 0.62);

      // 地面斜长阴影
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = '#000000';
      ctx.fillRect(pt.sx - bw / 2 - 8 + shakeX, pt.sy - 4, bw + 14, 7);
      ctx.globalAlpha = 1;

      // 纸片人立绘剪影与受光高光描边
      ctx.fillStyle = u.phase === 'hit_stun' ? '#ffffff' : (hd?.tintHex ?? '#e7e5e4');
      ctx.fillRect(pt.sx - Math.round(bw / 2) + shakeX, pt.sy - bh, bw, bh);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1;
      ctx.strokeRect(pt.sx - Math.round(bw / 2) + shakeX, pt.sy - bh, bw, bh);
    }

    // 5. 高亮电弧主线与破免扩散光环
    for (const proj of currSnapshot.projectiles) {
      const f = this.projectDiorama(proj.fromPos, w, h, proj.fromPos.lane, proj.fromPos.x);
      const t = this.projectDiorama(proj.toPos, w, h, proj.toPos.lane, proj.toPos.x);
      const cx = f.sx + (t.sx - f.sx) * proj.progress01;
      const cy = f.sy - 22 + (t.sy - 22 - (f.sy - 22)) * proj.progress01;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(f.sx + shakeX, f.sy - 22);
      ctx.lineTo(cx + shakeX, cy);
      ctx.stroke();
    }

    // 6. 前景移轴虚化 Bokeh 飘浮光尘与演出队列衰减
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = this.manifest.stageStyle.bokehParticleHex;
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 137 + this.frameCount * 0.7) % w);
      const by = h * 0.16 + Math.sin(this.frameCount * 0.03 + i) * 18;
      ctx.fillRect(Math.round(bx), Math.round(by), 8, 8);
    }
    ctx.globalAlpha = 1;

    this.activeCues = this.activeCues
      .map((c) => ({ ...c, remainingFrames: c.remainingFrames - 1 }))
      .filter((c) => c.remainingFrames > 0);
  }

  public getRenderedFrames(): number {
    return this.frameCount;
  }

  public getActiveCueCount(): number {
    return this.activeCues.length;
  }

  public unmount(): void {
    this.activeCues = [];
    this.ctx = null;
    this.canvas = null;
  }

  /** 2.5D 梯形透视投影：后排（lane=0）收缩偏远，前排（lane=2）放大贴近镜头 */
  private projectDiorama(
    pos: StagePosition,
    w: number,
    h: number,
    laneFloat: number = pos.lane,
    xFloat: number = pos.x
  ): { sx: number; sy: number; depthScale: number } {
    const depth01 = Math.max(0, Math.min(1, laneFloat / 2));
    const depthScale = 0.82 + depth01 * 0.32;
    const rowWidth = (w - 72) * (0.82 + depth01 * 0.18);
    const rowLeft = (w - rowWidth) / 2;
    const normX = (xFloat - 0.5) / 11.0;
    const sx = Math.round(rowLeft + normX * rowWidth);
    const sy = Math.round(h * 0.46 + depth01 * (h * 0.34));
    return { sx, sy, depthScale };
  }
}
