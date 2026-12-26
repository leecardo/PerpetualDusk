/**
 * PerpetualDusk V4.7 · M06 Canvas2D Dual-Style Overlay Renderers (`FX01..FX04` + `UI01..UI02` + Procedural Fallbacks)
 * (`src/render-stage/v47StageCanvasOverlays.ts`)
 */

import type { SimBattleWorldV4 } from '../core-sim/v4/index.js';
import { V47_TRIAL_CANDIDATES } from '../core-sim/v4/math/dotAndPersistentContractsV47.js';
import type { StageFeedbackAggregatorV47 } from './v47StageFeedbackAggregator.js';

export function drawPlagueSeedWithFallbackV47(
  ctx: CanvasRenderingContext2D,
  bridge: any,
  x: number,
  y: number,
  rot: number,
  size: number,
  is8Bit: boolean,
  alpha: number,
  agg?: StageFeedbackAggregatorV47,
): void {
  const drew = bridge.drawVfxSprite(ctx, 'vfx_plague_seed', x, y, { is8Bit, size, rot, alpha, additive: !bridge.lowFxMode });
  if (drew) return;
  if (agg) agg.lastTelemetry.fallbackDrawsCount += 1;
  const drewBlast = bridge.drawVfxSprite(ctx, 'vfx_poison_corpse_blast', x, y, {
    is8Bit, size: Math.max(12, Math.round(size * 0.62)), rot, alpha,
  });
  if (drewBlast) return;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(rot);
  ctx.fillStyle = '#4d7c0f';
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = is8Bit ? 1.5 : 2;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-7, -4);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawV47GroundPlagueMistLayer(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bridge: any;
  readonly world: SimBattleWorldV4 | null | undefined;
  readonly agg: StageFeedbackAggregatorV47;
  readonly projPt: (x: number, lane: number) => { sx: number; sy: number; sc?: number };
  readonly is8Bit: boolean;
}): number {
  const { ctx, bridge, world, agg, projPt, is8Bit } = params;
  if (!world) {
    agg.lastTelemetry.activeMistTargets = 0;
    return 0;
  }
  const readyMin = V47_TRIAL_CANDIDATES.plague2BL.minReadyStacksByPosture.balanced;
  let drawnCount = 0;
  const seenTargets = new Set<string>();
  for (const enemy of world.enemies) {
    if (enemy.life <= 0 || seenTargets.has(enemy.id)) continue;
    const stacks = enemy.ailments.filter(
      (a) => a.remainingFrames > 0 && (a.instanceId.startsWith('plague_') || a.instanceId.startsWith('septic_') || a.element === 'poison'),
    ).length;
    if (stacks <= 0) continue;
    seenTargets.add(enemy.id);
    const pos = bridge.liveEnemyPositions?.find((p: any) => p.uid === enemy.id);
    if (!pos) continue;
    const pt = projPt(pos.x, pos.lane);
    const isReadyTier = stacks >= readyMin;
    const tierAlpha = isReadyTier ? (is8Bit ? 0.85 : 0.78) : (is8Bit ? 0.50 : 0.42);
    const drew = bridge.drawVfxSprite(ctx, 'vfx_plague_mist', pt.sx, pt.sy - (is8Bit ? 6 : 9), {
      is8Bit, size: is8Bit ? 42 : 58, squashY: 0.52, alpha: tierAlpha, additive: false,
    });
    if (!drew) {
      agg.lastTelemetry.fallbackDrawsCount += 1;
      ctx.save();
      ctx.globalAlpha = tierAlpha;
      ctx.strokeStyle = isReadyTier ? '#84cc16' : '#4d7c0f';
      ctx.lineWidth = is8Bit ? 1.5 : 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(Math.round(pt.sx), Math.round(pt.sy - 4), is8Bit ? 16 : 22, is8Bit ? 5 : 7, 0, 0, Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#bef264';
      ctx.font = '600 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`×${stacks}`, Math.round(pt.sx), Math.round(pt.sy + 4));
      ctx.restore();
    }
    drawnCount += 1;
  }
  agg.lastTelemetry.activeMistTargets = drawnCount;
  return drawnCount;
}

function drawHeroSelfAndConstructCuesV47(
  ctx: CanvasRenderingContext2D,
  bridge: any,
  world: SimBattleWorldV4 | null | undefined,
  agg: StageFeedbackAggregatorV47,
  heroX: number,
  heroY: number,
  is8Bit: boolean,
): void {
  for (const cue of agg.selfLifePayCues) {
    const t = cue.age / Math.max(1, cue.maxAge);
    const r = (is8Bit ? 12 : 17) * (1 - t * 0.25);
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, (1 - t) * 0.78);
    ctx.strokeStyle = '#991b1b';
    ctx.fillStyle = 'rgba(127, 29, 29, 0.28)';
    ctx.lineWidth = is8Bit ? 2 : 2.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(heroX), Math.round(heroY - (is8Bit ? 18 : 26)), r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const rec of agg.hammerRecallCues) {
    const t = rec.age / Math.max(1, rec.maxAge);
    const dist = (1 - t) * (is8Bit ? 36 : 52);
    for (let k = 0; k < 2; k++) {
      const ang = (1 - t) * Math.PI * 1.8 + k * Math.PI;
      const hx = Math.round(heroX + Math.cos(ang) * dist);
      const hy = Math.round(heroY - (is8Bit ? 22 : 32) + Math.sin(ang) * dist * 0.42);
      if (!bridge.drawVfxSprite(ctx, 'vfx_blessed_hammer', hx, hy, { is8Bit, size: is8Bit ? 20 : 28, rot: -ang, alpha: 0.85 })) {
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  if (!world) return;
  for (const obj of world.persistentObjects) {
    if (obj.terminationReason !== null || obj.endFrame <= world.frame) continue;
    if (obj.kind === 'mine') {
      const charges = Math.max(1, Math.min(3, Number(obj.remainingCharges ?? 2)));
      const mx = Math.round(heroX + (is8Bit ? 32 : 46));
      const my = Math.round(heroY - 4);
      ctx.save();
      ctx.fillStyle = '#fb923c';
      for (let c = 0; c < charges; c++) ctx.fillRect(mx + c * 5 - 5, my, 3, 3);
      ctx.restore();
    }
    if (agg.renewHighlights.has(obj.uid)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(heroX), Math.round(heroY - 4), is8Bit ? 16 : 22, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawV47TargetActionEffectsLayer(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bridge: any;
  readonly world: SimBattleWorldV4 | null | undefined;
  readonly agg: StageFeedbackAggregatorV47;
  readonly projPt: (x: number, lane: number) => { sx: number; sy: number; sc?: number };
  readonly heroX: number;
  readonly heroY: number;
  readonly is8Bit: boolean;
  readonly advanceAge: boolean;
}): void {
  const { ctx, bridge, world, agg, projPt, heroX, heroY, is8Bit, advanceAge } = params;
  const lowFx = Boolean(bridge.lowFxMode);
  drawHeroSelfAndConstructCuesV47(ctx, bridge, world, agg, heroX, heroY, is8Bit);

  for (const ring of agg.catalysisRingsByTarget.values()) {
    const pos = bridge.liveEnemyPositions?.find((p: any) => p.uid === ring.targetId);
    if (!pos) continue;
    const pt = projPt(pos.x, pos.lane);
    const t = ring.age / Math.max(1, ring.maxAge);
    const factor = ring.reverse ? (1.24 - t * 0.52) : (0.76 + t * 0.42);
    const sz = Math.round((is8Bit ? 44 : 62) * ring.scale * factor);
    const alpha = Math.max(0.12, (1 - t * 0.82) * 0.9);
    const cy = Math.round(pt.sy - (is8Bit ? 24 : 36));
    const drew = bridge.drawVfxSprite(ctx, 'vfx_plague_catalysis', pt.sx, cy, { is8Bit, size: sz, alpha, additive: !lowFx });
    if (!drew) {
      agg.lastTelemetry.fallbackDrawsCount += 1;
      const rOuter = Math.max(6, Math.round(sz * 0.36));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#84cc16';
      ctx.lineWidth = is8Bit ? 1.8 : 2.2;
      ctx.beginPath();
      ctx.arc(Math.round(pt.sx), cy, rOuter, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#365314';
      ctx.beginPath();
      ctx.arc(Math.round(pt.sx), cy, Math.max(3, rOuter - 5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const sl of agg.bleedRendSlashes) {
    const pos = bridge.liveEnemyPositions?.find((p: any) => p.uid === sl.targetId);
    if (!pos) continue;
    const pt = projPt(pos.x, pos.lane);
    const t = sl.age / Math.max(1, sl.maxAge);
    const alpha = Math.max(0.15, (1 - t * 0.8) * 0.94);
    const cy = Math.round(pt.sy - (is8Bit ? 24 : 38));
    const sz = is8Bit ? 46 : 64;
    const drew = bridge.drawVfxSprite(ctx, 'vfx_bleed_rend', pt.sx, cy, { is8Bit, size: sz, alpha, additive: !lowFx });
    if (!drew) {
      agg.lastTelemetry.fallbackDrawsCount += 1;
      bridge.drawVfxSprite(ctx, 'vfx_crimson_cleave', pt.sx, cy, { is8Bit, size: Math.round(sz * 0.85), alpha });
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = is8Bit ? 2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(Math.round(pt.sx - 14), cy - 12);
      ctx.lineTo(Math.round(pt.sx + 14), cy + 12);
      ctx.stroke();
      ctx.restore();
    }
    if (sl.hasSepticGreenRing) {
      const gSz = Math.round(sz * 0.56);
      if (!bridge.drawVfxSprite(ctx, 'vfx_plague_catalysis', pt.sx, cy, { is8Bit, size: gSz, alpha: alpha * 0.85 })) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = '#84cc16';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(Math.round(pt.sx), cy, Math.max(6, Math.round(gSz * 0.34)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  agg.lastTelemetry.activeCatalysisRings = agg.catalysisRingsByTarget.size;
  agg.lastTelemetry.activeBleedSlashes = agg.bleedRendSlashes.length;
  agg.lastTelemetry.activeSelfLifePayCues = agg.selfLifePayCues.length;
  if (advanceAge) agg.stepAges();
}

export function drawV47EnemyAilmentPlateChips(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bridge: any;
  readonly world: SimBattleWorldV4 | null | undefined;
  readonly enemyId: string;
  readonly cx: number;
  readonly plateTopY: number;
  readonly is8Bit: boolean;
}): number {
  const { ctx, bridge, world, enemyId, cx, plateTopY, is8Bit } = params;
  if (!world || !enemyId) return 0;
  const enemy = world.enemies.find((e) => e.id === enemyId && e.life > 0);
  if (!enemy || !enemy.ailments.length) return 0;

  const poisonAils = enemy.ailments.filter(
    (a) => a.remainingFrames > 0 && (a.instanceId.startsWith('plague_') || a.instanceId.startsWith('septic_') || a.element === 'poison'),
  );
  const bleedAils = enemy.ailments.filter(
    (a) => a.remainingFrames > 0 && (a.instanceId.startsWith('bleed_') || a.element === 'phys'),
  );
  const chips: { iconKey: 'status_plague_stack' | 'status_bleed_stack'; text: string; borderCol: string; expiring: boolean }[] = [];
  if (poisonAils.length > 0) {
    chips.push({
      iconKey: 'status_plague_stack',
      text: `瘟毒×${poisonAils.length}`,
      borderCol: '#84cc16',
      expiring: Math.max(...poisonAils.map((a) => a.remainingFrames)) < 35,
    });
  }
  if (bleedAils.length > 0) {
    chips.push({
      iconKey: 'status_bleed_stack',
      text: `流血×${bleedAils.length}`,
      borderCol: '#f43f5e',
      expiring: Math.max(...bleedAils.map((a) => a.remainingFrames)) < 35,
    });
  }
  if (chips.length === 0) return 0;

  const iconBank = is8Bit ? bridge.imgCache?.fc8_icons : bridge.imgCache?.hd2d_icons;
  const chipH = 13;
  const y = Math.max(14, Math.round(plateTopY - 19));
  ctx.save();
  ctx.font = is8Bit ? '400 10px monospace' : '600 10px "Noto Serif CJK SC", "SimSun", serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const widths = chips.map((c) => Math.ceil(ctx.measureText(c.text).width) + 18);
  const totalW = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 4;
  let curX = Math.round(cx - totalW / 2);

  chips.forEach((chip, idx) => {
    const w = widths[idx];
    ctx.fillStyle = 'rgba(10, 9, 8, 0.90)';
    ctx.fillRect(curX, y, w, chipH);
    ctx.strokeStyle = chip.borderCol;
    ctx.lineWidth = 1;
    ctx.setLineDash(chip.expiring ? [3, 2] : []);
    ctx.strokeRect(curX, y, w, chipH);
    ctx.setLineDash([]);

    const ic = iconBank?.[chip.iconKey];
    const img = ic?.img ?? ic;
    if (img && img.complete && img.naturalWidth > 0) ctx.drawImage(img, curX + 2, y + 1, 11, 11);
    else {
      ctx.fillStyle = chip.borderCol;
      ctx.fillRect(curX + 4, y + 4, 5, 5);
    }
    ctx.fillStyle = '#e7dcc8';
    ctx.fillText(chip.text, curX + 14, y + chipH / 2 + 0.5);
    curX += w + 4;
  });
  ctx.restore();
  return chips.length;
}
