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
    cueId: 'shield_bash_B', labelZh: '重盾猛击 (B基础)', spriteKey: 'vfx_shield_bash',
    fallbackColorHex: '#e2c07d', audioFreqHz: 148, audioSlideHz: 72, audioWave: 'triangle', audioDurationSec: 0.14,
  },
  boot_kick_K: {
    cueId: 'boot_kick_K', labelZh: '裂甲铁靴踢 (K基础)', spriteKey: 'vfx_dragon_kick',
    fallbackColorHex: '#f97316', audioFreqHz: 230, audioSlideHz: 96, audioWave: 'sawtooth', audioDurationSec: 0.11,
  },
  morph_wolf_permanent: {
    cueId: 'morph_wolf_permanent', labelZh: '常驻猎血狼形', spriteKey: 'druid_werewolf',
    fallbackColorHex: '#ef4444', audioFreqHz: 185, audioSlideHz: 260, audioWave: 'sawtooth', audioDurationSec: 0.22,
  },
  morph_bear_permanent: {
    cueId: 'morph_bear_permanent', labelZh: '常驻撼地熊形', spriteKey: 'druid_werebear',
    fallbackColorHex: '#b45309', audioFreqHz: 96, audioSlideHz: 54, audioWave: 'triangle', audioDurationSec: 0.28,
  },
  feral_burst_C: {
    cueId: 'feral_burst_C', labelZh: '兽爪狂袭爆发 (C基础)', spriteKey: 'vfx_feral_claw_rend',
    fallbackColorHex: '#dc2626', audioFreqHz: 310, audioSlideHz: 120, audioWave: 'sawtooth', audioDurationSec: 0.16,
  },
  astral_orbit: {
    cueId: 'astral_orbit', labelZh: '司辰轨道星体', spriteKey: 'vfx_astral_orbit',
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
    cueId: 'beast_raven', labelZh: '渡鸦群掠', spriteKey: 'sum_raven',
    fallbackColorHex: '#38bdf8', audioFreqHz: 880, audioSlideHz: 640, audioWave: 'sine', audioDurationSec: 0.10,
  },
  beast_vine: {
    cueId: 'beast_vine', labelZh: '荆棘毒藤', spriteKey: 'sum_poison_vine',
    fallbackColorHex: '#22c55e', audioFreqHz: 164, audioSlideHz: 130, audioWave: 'sine', audioDurationSec: 0.16,
  },
  construct_sentry: {
    cueId: 'construct_sentry', labelZh: '雷光哨卫机关', spriteKey: 'sum_sentry_turret',
    fallbackColorHex: '#38bdf8', audioFreqHz: 740, audioSlideHz: 480, audioWave: 'square', audioDurationSec: 0.09,
  },
  construct_trap: {
    cueId: 'construct_trap', labelZh: '烈焰捕兽阱', spriteKey: 'sum_clockwork_trap',
    fallbackColorHex: '#fb923c', audioFreqHz: 420, audioSlideHz: 220, audioWave: 'triangle', audioDurationSec: 0.11,
  },
  construct_mine: {
    cueId: 'construct_mine', labelZh: '尸爆诡雷', spriteKey: 'sum_fire_mine',
    fallbackColorHex: '#f43f5e', audioFreqHz: 190, audioSlideHz: 64, audioWave: 'sawtooth', audioDurationSec: 0.18,
  },
  construct_blade: {
    cueId: 'construct_blade', labelZh: '回旋刃轮机关', spriteKey: 'sum_blade_sentinel',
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
  if (!soundFx.canTriggerCue(`v4_${cueId}`, 95)) return false;
  soundFx.playTone(spec.audioFreqHz, spec.audioDurationSec, spec.audioWave, 0.09, spec.audioSlideHz);
  if (cueId === 'shield_bash_B' || cueId === 'boot_kick_K' || cueId === 'feral_burst_C') {
    soundFx.playNoiseBurst(0.06, 0.05, 1900, 620);
  }
  return true;
}

const entityCues: Record<string, V4ActionVisualCueId> = {
  wolf: 'beast_wolf', bear: 'beast_bear', raven: 'beast_raven', vine: 'beast_vine',
  sentry: 'construct_sentry', heavy_sentry: 'construct_sentry', trap: 'construct_trap', mine: 'construct_mine', blade: 'construct_blade',
};
const undead: Record<string, string> = {
  skeleton_warrior: 'sum_bone_warrior', skeleton_guard: 'sum_bone_guard', skeleton_mage: 'sum_bone_mage', golem: 'sum_bone_colossus',
};

export function activeStageUnits(world: SimBattleWorldV4) {
  const units = [];
  for (const u of world.companions) {
    if (u.state !== 'ACTIVE' || u.life <= 0 || u.role === 'mercenary') continue;
    const cue = entityCues[u.role];
    const summonKey = cue ? V4_STAGE_VISUAL_AND_AUDIO_SPECS[cue].spriteKey : undead[u.role];
    if (!summonKey) continue;
    const untilAttack = u.nextActionFrame - world.frame;
    units.push({ id: u.uid, summonKey, hp: u.life, maxHp: u.maxLife, isTurret: !!cue?.startsWith('construct_'),
      isFloatingTotem: u.role === 'raven', attacking: untilAttack >= 0 && untilAttack < 3 });
  }
  const clones = world.hero.shadowClonesV46;
  if (clones && world.frame < clones.endFrame && clones.count > 0) {
    const rawIds = clones.instanceIds && clones.instanceIds.length > 0
      ? clones.instanceIds.slice(0, clones.count)
      : Array.from({ length: Math.min(2, clones.count) }, (_, i) => `shadow_clone_${clones.endFrame}_${i + 1}`);
    const heroAttacking = Boolean(world.activeAction && world.activeAction.actorId === 'hero');
    for (let idx = 0; idx < rawIds.length; idx++) {
      units.push({
        id: rawIds[idx], summonKey: 'sum_shadow_clone', hp: 1, maxHp: 1,
        isTurret: false, isFloatingTotem: false, isShadowClone: true, cloneSlotIndex: idx,
        attacking: heroAttacking,
      });
    }
  }
  for (const o of world.persistentObjects) {
    const cue = entityCues[o.kind];
    if (!cue || o.terminationReason !== null || o.endFrame <= world.frame) continue;
    units.push({ id: o.uid, summonKey: V4_STAGE_VISUAL_AND_AUDIO_SPECS[cue].spriteKey, hp: 1, maxHp: 1,
      isTurret: true, isFloatingTotem: false, attacking: false });
  }
  return units;
}

// The hero, strikes and summons already have their own stage pass. Only orbiting objects belong here.
export function extractActiveV4StageCues(world: SimBattleWorldV4): V4ActionVisualCueId[] {
  const cues: V4ActionVisualCueId[] = [];
  for (const obj of world.persistentObjects) {
    if (obj.terminationReason !== null || obj.endFrame <= world.frame) continue;
    if (obj.kind === 'hammer') cues.push('blessed_hammer_array');
    if (obj.kind === 'orbit') cues.push('astral_orbit');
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
  drawSprite?: (key: string, x: number, y: number, angle: number) => boolean,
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
    if (drawSprite?.(spec.spriteKey, ox, oy, angle)) continue;
    ctx.fillStyle = spec.fallbackColorHex;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(ox, oy, is8Bit ? 3 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return cues;
}
