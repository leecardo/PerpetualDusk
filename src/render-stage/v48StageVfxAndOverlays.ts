/**
 * PerpetualDusk V4.8 · M06 (W09) Stage VFX Procedural Fallbacks, Emphasis Rings & Pop Renderer
 * Implements Spec §6.2–§6.4 & §7.3 across HD-2D, FC 8-Bit, Low-FX, Missing-Sprite & Gothic Text.
 */

import type { NonDamageStageAlertV48, VisibleCombatPopV48 } from './v48UnifiedPopAggregator.js';
import type { EmphasisRingStateV48, UnitCadenceSnapshotV48 } from './v48VisualCadenceGovernor.js';

const C_CLASS_VFX_KEYS_V48: ReadonlySet<string> = new Set([
  'vfx_hex_doom_collapse',
  'vfx_holy_bolt_lance',
  'vfx_holy_hymn_rings',
  'vfx_shadow_deathmark_slash',
  'vfx_sentry_overload_beam',
  'vfx_ranger_wind_crest',
  'vfx_twin_blade_flurry',
  'vfx_frost_nova_ring',
  'vfx_holy_pulse_wave',
  'vfx_parry_counter_flash',
]);

export function isCClassVfxKeyV48(vfxKey: string): boolean {
  return C_CLASS_VFX_KEYS_V48.has(vfxKey);
}

function drawProceduralSlashOrCross(ctx: CanvasRenderingContext2D, r: number, mode: 'deathmark' | 'parry' | 'twin', polarity = 0): void {
  if (mode === 'deathmark') {
    ctx.strokeStyle = '#a855f7';
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.8); ctx.lineTo(r, r * 0.8);
    ctx.moveTo(r, -r * 0.8); ctx.lineTo(-r, r * 0.8);
    ctx.stroke();
    ctx.strokeStyle = '#2dd4bf';
    ctx.strokeRect(-r * 0.28, -r * 0.28, r * 0.56, r * 0.56);
    return;
  }
  if (mode === 'parry') {
    ctx.strokeStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.7, 0);
    ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, r * 0.7);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.65); ctx.lineTo(r * 0.85, -r * 0.65);
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = polarity === 0 ? '#f97316' : '#e2e8f0';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, -0.9, 1.05);
  ctx.stroke();
  ctx.strokeStyle = polarity === 0 ? '#e2e8f0' : '#f97316';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 2.1, 4.1);
  ctx.stroke();
}

function drawProceduralRingsOrBeam(ctx: CanvasRenderingContext2D, key: string, r: number): void {
  if (key === 'vfx_hex_doom_collapse') {
    ctx.strokeStyle = '#7e22ce';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#e879f9';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2); ctx.stroke();
  } else if (key === 'vfx_holy_hymn_rings') {
    for (const [sc, col] of [[0.95, '#fde047'], [0.68, '#f59e0b'], [0.42, '#fef9c3']] as const) {
      ctx.strokeStyle = col;
      ctx.beginPath(); ctx.ellipse(0, 0, r * sc, r * sc * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (key === 'vfx_sentry_overload_beam') {
    ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  } else if (key === 'vfx_ranger_wind_crest') {
    ctx.strokeStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(0, 2, r * 0.72, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(0, -5, r * 0.54, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else if (key === 'vfx_frost_nova_ring') {
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 0.92 : r * 0.64;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.stroke();
  } else if (key === 'vfx_holy_pulse_wave') {
    ctx.strokeStyle = '#fde047';
    ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.85, -0.75, 0.75); ctx.stroke();
    ctx.strokeStyle = '#fef9c3';
    ctx.beginPath(); ctx.moveTo(r * 0.35, -6); ctx.lineTo(r * 0.35, 6); ctx.moveTo(r * 0.35 - 6, 0); ctx.lineTo(r * 0.35 + 6, 0); ctx.stroke();
  } else {
    ctx.fillStyle = '#fef08a'; ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(r * 0.9, 0); ctx.lineTo(-r * 0.5, -r * 0.32); ctx.lineTo(-r * 0.85, 0); ctx.lineTo(-r * 0.5, r * 0.32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

export function drawVfxWithProceduralFallbackV48(
  ctx: CanvasRenderingContext2D,
  bridge: any,
  vfxKey: string,
  x: number,
  y: number,
  opts: Record<string, any> = {},
): boolean {
  if (bridge.drawVfxSprite(ctx, vfxKey, x, y, opts)) return true;
  if (!C_CLASS_VFX_KEYS_V48.has(vfxKey)) return false;
  if (bridge.v48Stage) bridge.v48Stage.fallbackDrawsCount += 1;
  if (bridge.v47Feedback?.lastTelemetry) bridge.v47Feedback.lastTelemetry.fallbackDrawsCount += 1;
  const is8Bit = Boolean(opts.is8Bit);
  const r = Math.max(10, Math.round(((opts.size || (is8Bit ? 40 : 54)) as number) * 0.42));
  ctx.save();
  ctx.globalAlpha = opts.alpha != null ? Math.max(0.12, Math.min(1, opts.alpha)) : 0.88;
  ctx.translate(Math.round(x), Math.round(y));
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.lineWidth = is8Bit ? 1.8 : 2.3;
  if (vfxKey === 'vfx_shadow_deathmark_slash') drawProceduralSlashOrCross(ctx, r, 'deathmark');
  else if (vfxKey === 'vfx_parry_counter_flash') drawProceduralSlashOrCross(ctx, r, 'parry');
  else if (vfxKey === 'vfx_twin_blade_flurry') drawProceduralSlashOrCross(ctx, r, 'twin', opts.arcPolarity ?? 0);
  else drawProceduralRingsOrBeam(ctx, vfxKey, r);
  ctx.restore();
  return true;
}

const RING_COLOR_BY_ACCENT: Readonly<Record<string, string>> = Object.freeze({
  slot_U: '#fde047',
  slot_T: '#38bdf8',
  catalysis_2B: '#84cc16',
  bleed_rend_4B: '#f43f5e',
  hex_collapse_2C: '#c084fc',
  major_gear_nova: '#7dd3fc',
});

export function drawV48EmphasisRingsAndFlurryOverlay(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bridge: any;
  readonly rings: readonly EmphasisRingStateV48[];
  readonly heroSnap: UnitCadenceSnapshotV48 | null;
  readonly heroPt: { readonly sx: number; readonly sy: number };
  readonly projPt: (x: number, lane: number) => { sx: number; sy: number; sc?: number };
  readonly is8Bit: boolean;
  readonly lowFxMode: boolean;
}): void {
  const { ctx, bridge, rings, heroSnap, heroPt, projPt, is8Bit, lowFxMode } = params;
  for (const ring of rings) {
    let pt = ring.targetId === 'hero' ? heroPt : null;
    if (!pt) {
      const ep = bridge.liveEnemyPositions?.find((p: any) => p.uid === ring.targetId);
      if (ep) pt = projPt(ep.x, ep.lane);
    }
    if (!pt) continue;
    const t = Math.max(0, Math.min(1, ring.ageMs / Math.max(1, ring.durationMs)));
    const col = RING_COLOR_BY_ACCENT[ring.kind] || '#fde047';
    const rx = lowFxMode ? (is8Bit ? 18 : 24) : Math.round((is8Bit ? 16 : 22) * (0.86 + t * 0.34));
    const ry = Math.max(5, Math.round(rx * 0.46));
    ctx.save();
    ctx.globalAlpha = lowFxMode ? 0.72 : Math.max(0.16, (1 - t) * 0.85);
    ctx.strokeStyle = col;
    ctx.lineWidth = is8Bit ? 1.6 : 2.1;
    ctx.beginPath();
    ctx.ellipse(Math.round(pt.sx), Math.round(pt.sy - 3), rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (!lowFxMode && heroSnap?.cadenceStyle === 'Flurry' && heroSnap.isMeleeEngaged) {
    const r = is8Bit ? 18 : 25;
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.translate(Math.round(heroPt.sx + (is8Bit ? 14 : 20)), Math.round(heroPt.sy - (is8Bit ? 22 : 32)));
    ctx.lineWidth = is8Bit ? 2 : 2.6;
    drawProceduralSlashOrCross(ctx, r, 'twin', heroSnap.arcPolarity);
    ctx.restore();
  }
}

function drawSingleCultTextLine(
  ctx: CanvasRenderingContext2D,
  bridge: any,
  txt: string,
  sx: number,
  sy: number,
  color: string,
  isImportant: boolean,
  alpha: number,
  is8Bit: boolean,
): void {
  const hasCJK = /[\u4e00-\u9fff]/.test(txt);
  const pal = bridge.temperCultTextColor(color || '#c2a673', isImportant);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (is8Bit) {
    ctx.font = !hasCJK && /^[\x20-\x7E]+$/.test(txt)
      ? `400 ${isImportant ? 10 : 8}px "Press Start 2P", "Fusion Pixel 12px Monospaced SC", "SimSun", monospace`
      : '400 12px "Fusion Pixel 12px Proportional SC", "Fusion Pixel 12px Monospaced SC", "SimSun", "Noto Serif CJK SC", serif';
    ctx.fillStyle = '#080706';
    ctx.fillText(txt, sx - 1, sy); ctx.fillText(txt, sx + 1, sy);
    ctx.fillText(txt, sx, sy - 1); ctx.fillText(txt, sx, sy + 1);
    ctx.fillStyle = pal.mid;
    ctx.fillText(txt, sx, sy);
    return;
  }
  const fontSize = hasCJK ? (isImportant ? 14 : 12.5) : (isImportant ? 15 : 13.5);
  ctx.font = `${isImportant ? 700 : 600} ${fontSize}px "Cinzel", "EB Garamond", "Noto Serif CJK SC", "Songti SC", "SimSun", serif`;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.fillStyle = 'rgba(4, 3, 2, 0.74)';
  ctx.fillText(txt, sx, sy + 1.2);
  ctx.lineWidth = isImportant ? 2.8 : 2.3;
  ctx.strokeStyle = 'rgba(11, 8, 6, 0.90)';
  ctx.strokeText(txt, sx, sy);
  const grad = ctx.createLinearGradient(sx, sy - fontSize * 0.52, sx, sy + fontSize * 0.52);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, pal.bot);
  ctx.fillStyle = grad;
  ctx.fillText(txt, sx, sy);
}

export function drawV48UnifiedCombatPopsAndAlerts(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bridge: any;
  readonly w: number;
  readonly h: number;
  readonly pops: readonly VisibleCombatPopV48[];
  readonly alerts: readonly NonDamageStageAlertV48[];
  readonly nowMs: number;
  readonly is8Bit: boolean;
}): void {
  const { ctx, bridge, w, h, pops, alerts, nowMs, is8Bit } = params;
  if (pops.length === 0 && alerts.length === 0) return;
  const headBase = is8Bit ? 66 : 92;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of pops) {
    const pt = bridge.projectStagePoint(w, h, p.pos.x, p.pos.lane, is8Bit);
    const dur = Math.max(1, p.expiresAtMs - p.spawnedAtMs);
    const prog = Math.max(0, Math.min(1, (nowMs - p.spawnedAtMs) / dur));
    const heroSideDx = p.isHeroSideTrajectory ? (p.subtype === 'heal' ? -22 : 22) : 0;
    const sx = Math.max(28, Math.min(w - 28, Math.round(pt.sx + heroSideDx)));
    const rise = Math.round(prog * (is8Bit ? 18 : 24));
    const sy = Math.max(16, Math.round(pt.sy - headBase + p.offsetYPx - rise));
    const fadeOut = prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1;
    const isImp = p.priority <= 2;
    const txt = bridge.formatCultBattleText(p.text);
    drawSingleCultTextLine(ctx, bridge, txt, sx, sy, p.color, isImp, (isImp ? 0.94 : 0.88) * fadeOut, is8Bit);
  }
  for (let i = 0; i < alerts.length; i++) {
    const al = alerts[i];
    const ep = bridge.liveEnemyPositions?.find((e: any) => e.uid === al.targetId);
    const coord = ep ? { x: ep.x, lane: ep.lane } : (bridge.liveHeroPos || { x: 6.2, lane: 1 });
    const pt = bridge.projectStagePoint(w, h, coord.x, coord.lane, is8Bit);
    const dur = Math.max(1, al.expiresAtMs - al.spawnedAtMs);
    const prog = Math.max(0, Math.min(1, (nowMs - al.spawnedAtMs) / dur));
    const sx = Math.max(36, Math.min(w - 36, Math.round(pt.sx)));
    const sy = Math.max(14, Math.round(pt.sy - headBase - 38 - i * 15));
    const txt = bridge.formatCultBattleText(al.label);
    drawSingleCultTextLine(ctx, bridge, txt, sx, sy, '#f0abfc', true, 0.95 * (1 - prog * 0.45), is8Bit);
  }
  ctx.restore();
}

export function formatGothicTextDangerBannerHtmlV48(
  pendingEvents: readonly any[] | undefined,
  currentTick: number,
): string {
  if (!Array.isArray(pendingEvents) || pendingEvents.length === 0) return '';
  const items: string[] = [];
  for (const ev of pendingEvents) {
    const rem = typeof ev.remainingFrames === 'number'
      ? ev.remainingFrames
      : Math.max(0, Number(ev.dueFrame ?? 0) - currentTick);
    if (rem <= 0) continue;
    const srcName = String(ev.sourceName || ev.enemyName || '精英残骸');
    const dangerLabel = ev.kind === 'fire_enchanted_burst' ? '熔火余烬爆炸预警' : '死亡词缀预警';
    items.push(`<span class="px-2 py-0.5 rounded bg-orange-950/90 border border-orange-500/80 text-amber-200 font-semibold mono-num">⚠ ${srcName} · ${dangerLabel} · 剩余 ${Math.ceil(rem)}F</span>`);
  }
  if (items.length === 0) return '';
  return `<div data-v48-danger-text-banner="1" class="p-2 rounded bg-red-950/70 border border-orange-500/70 flex flex-wrap items-center gap-1.5 text-xs">${items.join('')}</div>`;
}
