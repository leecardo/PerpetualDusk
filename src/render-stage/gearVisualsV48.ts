import type { IndependentEffectsV4 } from '../core-sim/v4/runtime/frameAilmentAndDefenseV43';

export const gearSprites = new Map([
  ['proc_arc_bolt', 'vfx_lightning_arc'],
  ['proc_frost_nova', 'vfx_frost_nova_ring'],
  ['proc_holy_pulse', 'vfx_holy_pulse_wave'],
  ['rw_thunder_sky_arc', 'vfx_lightning_arc'],
  ['uniq_c1_shield_frost', 'vfx_frost_nova_ring'],
  ['proc_parry_riposte', 'vfx_parry_counter_flash'],
  ['proc_dodge_shadow_dart', 'vfx_splitting_knives'],
  ['proc_kill_soul_feast', 'vfx_necrotic_curse'],
  ['proc_catalysis_spore_bloom', 'vfx_plague_catalysis'],
]);

type Position = { x: number; lane: number };
export class GearVisualsV48 {
  readonly active: (Position & { sprite: string; effectId: string; ttl: number })[] = [];

  reset() { this.active.length = 0; }

  ingest(hits: IndependentEffectsV4['hits'] = [], positions: (Position & { uid: string })[]) {
    for (const { effectId, damage, targetId } of hits) {
      if (!effectId || !(damage > 0)) continue;
      const sprite = gearSprites.get(effectId);
      const target = positions.find(p => p.uid === targetId);
      if (!sprite || !target) continue;
      if (this.active.length >= 12) this.active.shift();
      this.active.push({ sprite, effectId, x: target.x, lane: target.lane, ttl: 10 });
    }
  }

  draw(ctx: CanvasRenderingContext2D, project: (x: number, lane: number) => { sx: number; sy: number },
    sprite: (key: string, x: number, y: number, alpha: number) => void) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      const { sx, sy } = project(fx.x, fx.lane);
      const y = sy - 22;
      sprite(fx.sprite, sx, y, fx.ttl / 10);
      ctx.save();
      ctx.globalAlpha *= fx.ttl / 10;
      if (fx.effectId === 'rw_thunder_sky_arc') {
        ctx.strokeStyle = '#bae6fd';
        ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + 12, y - 14);
        ctx.lineTo(sx + 8, y - 14); ctx.lineTo(sx + 20, y - 28); ctx.stroke();
      } else if (fx.effectId === 'proc_catalysis_spore_bloom') {
        ctx.strokeStyle = '#bef264'; ctx.beginPath(); ctx.arc(sx, y, 18, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fb7185'; ctx.beginPath(); ctx.arc(sx, y, 22, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      if (--fx.ttl === 0) this.active.splice(i, 1);
    }
  }
}
