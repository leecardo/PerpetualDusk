/**
 * PerpetualDusk V4 · Stage Visual & Procedural Audio Mapping Table
 * Covers all V4 Phase 5 new action bases & battlefield entities:
 *  - Shield Bash (B base) & Boot Kick (K base)
 *  - Wolf / Bear Permanent Shapeshift & Feral Burst (C base)
 *  - Astral Orbits (3A) & Blessed Hammer Array (5A)
 *  - Four Beast Species (wolf, bear, raven, vine) & Constructs (sentry, trap, mine, blade)
 */

import type { BaseKindV4, SimBattleWorldV4 } from '../core-sim/v4/index.js';

export type V4ActionVisualCueId =
  | 'shield_bash_B'
  | 'boot_kick_K'
  | 'morph_wolf_permanent'
  | 'morph_bear_permanent'
  | 'feral_burst_C'
  | 'astral_orbit'
  | 'blessed_hammer_array'
  | 'beast_wolf'
  | 'beast_bear'
  | 'beast_raven'
  | 'beast_vine'
  | 'construct_sentry'
  | 'construct_trap'
  | 'construct_mine'
  | 'construct_blade';

export interface V4StageVisualSpec {
  readonly cueId: V4ActionVisualCueId;
  readonly labelZh: string;
  readonly spriteKey: string;
  readonly fallbackColorHex: string;
  readonly audioFreqHz: number;
  readonly audioSlideHz: number;
  readonly audioWave: OscillatorType;
  readonly audioDurationSec: number;
}

export const V4_STAGE_VISUAL_AND_AUDIO_SPECS: Readonly<Record<V4ActionVisualCueId, V4StageVisualSpec>> = Object.freeze({
  shield_bash_B: {
    cueId: 'shield_bash_B', labelZh: '重盾猛击 (B基础)', spriteKey: 'vfx_holy_consecration',
    fallbackColorHex: '#e2c07d', audioFreqHz: 148, audioSlideHz: 72, audioWave: 'triangle', audioDurationSec: 0.14,
  },
  boot_kick_K: {
    cueId: 'boot_kick_K', labelZh: '裂甲铁靴踢 (K基础)', spriteKey: 'vfx_whirlwind_warcry',
    fallbackColorHex: '#f97316', audioFreqHz: 230, audioSlideHz: 96, audioWave: 'sawtooth', audioDurationSec: 0.11,
  },
  morph_wolf_permanent: {
    cueId: 'morph_wolf_permanent', labelZh: '常驻猎血狼形', spriteKey: 'sum_dire_wolf',
    fallbackColorHex: '#ef4444', audioFreqHz: 185, audioSlideHz: 260, audioWave: 'sawtooth', audioDurationSec: 0.22,
  },
  morph_bear_permanent: {
    cueId: 'morph_bear_permanent', labelZh: '常驻撼地熊形', spriteKey: 'sum_grizzly',
    fallbackColorHex: '#b45309', audioFreqHz: 96, audioSlideHz: 54, audioWave: 'triangle', audioDurationSec: 0.28,
  },
  feral_burst_C: {
    cueId: 'feral_burst_C', labelZh: '兽爪狂袭爆发 (C基础)', spriteKey: 'vfx_whirlwind_warcry',
    fallbackColorHex: '#dc2626', audioFreqHz: 310, audioSlideHz: 120, audioWave: 'sawtooth', audioDurationSec: 0.16,
  },
  astral_orbit: {
    cueId: 'astral_orbit', labelZh: '司辰轨道星体', spriteKey: 'vfx_arcane_singularity',
    fallbackColorHex: '#a855f7', audioFreqHz: 523.25, audioSlideHz: 659.25, audioWave: 'sine', audioDurationSec: 0.18,
  },
  blessed_hammer_array: {
    cueId: 'blessed_hammer_array', labelZh: '撒卡兰姆祝锤阵列', spriteKey: 'vfx_blessed_hammer',
    fallbackColorHex: '#facc15', audioFreqHz: 440, audioSlideHz: 587.33, audioWave: 'triangle', audioDurationSec: 0.19,
  },
  beast_wolf: {
    cueId: 'beast_wolf', labelZh: '荒野猎狼', spriteKey: 'sum_dire_wolf',
    fallbackColorHex: '#cbd5e1', audioFreqHz: 280, audioSlideHz: 210, audioWave: 'triangle', audioDurationSec: 0.15,
  },
  beast_bear: {
    cueId: 'beast_bear', labelZh: '荒野巨熊', spriteKey: 'sum_grizzly',
    fallbackColorHex: '#92400e', audioFreqHz: 112, audioSlideHz: 68, audioWave: 'sawtooth', audioDurationSec: 0.21,
  },
  beast_raven: {
    cueId: 'beast_raven', labelZh: '渡鸦群掠', spriteKey: 'vfx_necrotic_curse',
    fallbackColorHex: '#38bdf8', audioFreqHz: 880, audioSlideHz: 640, audioWave: 'sine', audioDurationSec: 0.10,
  },
  beast_vine: {
    cueId: 'beast_vine', labelZh: '荆棘毒藤', spriteKey: 'vfx_poison_corpse_blast',
    fallbackColorHex: '#22c55e', audioFreqHz: 164, audioSlideHz: 130, audioWave: 'sine', audioDurationSec: 0.16,
  },
  construct_sentry: {
    cueId: 'construct_sentry', labelZh: '雷光哨卫机关', spriteKey: 'vfx_lightning_arc',
    fallbackColorHex: '#38bdf8', audioFreqHz: 740, audioSlideHz: 480, audioWave: 'square', audioDurationSec: 0.09,
  },
  construct_trap: {
    cueId: 'construct_trap', labelZh: '烈焰捕兽阱', spriteKey: 'vfx_meteor_fireball',
    fallbackColorHex: '#fb923c', audioFreqHz: 420, audioSlideHz: 220, audioWave: 'triangle', audioDurationSec: 0.11,
  },
  construct_mine: {
    cueId: 'construct_mine', labelZh: '尸爆诡雷', spriteKey: 'vfx_necrotic_curse',
    fallbackColorHex: '#f43f5e', audioFreqHz: 190, audioSlideHz: 64, audioWave: 'sawtooth', audioDurationSec: 0.18,
  },
  construct_blade: {
    cueId: 'construct_blade', labelZh: '回旋刃轮机关', spriteKey: 'vfx_golden_arrow_volley',
    fallbackColorHex: '#94a3b8', audioFreqHz: 980, audioSlideHz: 760, audioWave: 'triangle', audioDurationSec: 0.08,
  },
});

export function mapActionBaseToV4Cue(baseKind: BaseKindV4, primaryMasteryId: string): V4ActionVisualCueId | null {
  if (baseKind === 'B') return 'shield_bash_B';
  if (baseKind === 'K') return 'boot_kick_K';
  if (baseKind === 'C') return 'feral_burst_C';
  if (primaryMasteryId === '3A') return 'astral_orbit';
  if (primaryMasteryId === '5A') return 'blessed_hammer_array';
  return null;
}

export function playV4ActionAudioCue(soundFx: any, cueId: V4ActionVisualCueId): boolean {
  const spec = V4_STAGE_VISUAL_AND_AUDIO_SPECS[cueId];
  if (!spec || !soundFx || typeof soundFx.canTriggerCue !== 'function') return false;
  if (!soundFx.canTriggerCue(`v4_${cueId}`, 75)) return false;
  soundFx.playTone(spec.audioFreqHz, spec.audioDurationSec, spec.audioWave, 0.09, spec.audioSlideHz);
  if (cueId === 'shield_bash_B' || cueId === 'boot_kick_K' || cueId === 'feral_burst_C') {
    soundFx.playNoiseBurst(0.06, 0.05, 1900, 620);
  }
  return true;
}

export function extractActiveV4StageCues(world: SimBattleWorldV4): V4ActionVisualCueId[] {
  const cues: V4ActionVisualCueId[] = [];
  if (world.build.primaryMasteryId === '8B') {
    cues.push(world.build.branchChoice === 'R' ? 'morph_bear_permanent' : 'morph_wolf_permanent');
  }
  if (world.activeAction) {
    const mapped = mapActionBaseToV4Cue(world.activeAction.baseKind, world.build.primaryMasteryId);
    if (mapped) cues.push(mapped);
  }
  if (world.build.primaryMasteryId === '3A') cues.push('astral_orbit');
  if (world.build.primaryMasteryId === '5A') cues.push('blessed_hammer_array');

  for (const unit of world.companions) {
    if (unit.state !== 'ACTIVE') continue;
    if (unit.role === 'wolf' && !cues.includes('beast_wolf')) cues.push('beast_wolf');
    if (unit.role === 'bear' && !cues.includes('beast_bear')) cues.push('beast_bear');
    if (unit.role === 'raven' && !cues.includes('beast_raven')) cues.push('beast_raven');
    if (unit.role === 'vine' && !cues.includes('beast_vine')) cues.push('beast_vine');
  }
  for (const obj of world.persistentObjects) {
    if (obj.terminationReason !== null) continue;
    if (obj.kind === 'sentry' && !cues.includes('construct_sentry')) cues.push('construct_sentry');
    if (obj.kind === 'field_hit' && world.build.primaryMasteryId === '6A' && !cues.includes('construct_trap')) {
      cues.push('construct_trap');
    }
  }
  return cues;
}

export function renderV4StageActionOverlays(
  ctx: CanvasRenderingContext2D | null | undefined,
  heroX: number,
  heroY: number,
  frameSeq: number,
  world: SimBattleWorldV4 | null | undefined,
  is8Bit = false,
): readonly V4ActionVisualCueId[] {
  if (!world) return [];
  const cues = extractActiveV4StageCues(world);
  if (!ctx) return cues;

  ctx.save();
  for (let i = 0; i < cues.length; i++) {
    const spec = V4_STAGE_VISUAL_AND_AUDIO_SPECS[cues[i]];
    const angle = frameSeq * 0.1 + (i * Math.PI * 2) / Math.max(1, cues.length);
    const rx = is8Bit ? 26 : 38;
    const ry = is8Bit ? 10 : 15;
    const ox = Math.round(heroX + Math.cos(angle) * rx);
    const oy = Math.round(heroY - (is8Bit ? 24 : 36) + Math.sin(angle) * ry);
    ctx.fillStyle = spec.fallbackColorHex;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(ox, oy, is8Bit ? 3 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return cues;
}
