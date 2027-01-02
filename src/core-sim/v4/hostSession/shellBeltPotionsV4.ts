/** Shared target validation, bottle selection and consumption for live belt actions. */
import { SoundFx } from '../../ports.js';
import {
  applyBeltDeltaToStateV491,
  beltSupplyIntervalForDifficultyV491,
  cloneBeltStateV491,
  computeSingleWaveBeltDeltaV491,
  ensureSlotBeltStateV491,
  isValidBeltSupplyProgressV491,
  syncConsumedPotionToBoundSlotV491,
  type SlotBeltSupplyProgressV491,
} from './beltPersistenceV491.js';

type PotionKind = 'heal' | 'mana' | 'rejuv';
export const MERC_AUTO_HEAL_COOLDOWN_FRAMES_V491 = 75;
const BELT_PROGRESS_SYM_V491 = Symbol('v491BeltSupplyProgress');

export function grantsEliteBeltBonusV4(_difficulty?: string, _tormentTier = 0): boolean {
  return false;
}

export function supplyClearedWavesV4(
  belt: Record<PotionKind, number> | null | undefined,
  waves: readonly { isBossWave: boolean; killedEliteCount: number; difficulty?: string; tormentTier?: number }[],
  count = 1, nextIndex = 0, slot?: any,
): void {
  if (!belt || waves.length === 0 || count <= 0) return;
  const startIdx = (((nextIndex - count) % waves.length) + waves.length) % waves.length;
  let progress: SlotBeltSupplyProgressV491;
  if (slot && typeof slot === 'object') {
    progress = ensureSlotBeltStateV491(slot).beltSupplyWaveProgress;
  } else {
    const carrier = belt as Record<string | symbol, unknown>;
    const cur = carrier[BELT_PROGRESS_SYM_V491];
    progress = isValidBeltSupplyProgressV491(cur)
      ? cur
      : { remainder: 0, interval: beltSupplyIntervalForDifficultyV491(waves[startIdx]?.difficulty) };
  }
  for (let i = 0; i < count; i++) {
    const wave = waves[(startIdx + i) % waves.length];
    const delta = computeSingleWaveBeltDeltaV491(progress, wave);
    applyBeltDeltaToStateV491(belt, delta);
    progress = delta.nextProgress;
  }
  if (slot && typeof slot === 'object') {
    slot.beltSupplyWaveProgress = progress;
    slot.beltState = cloneBeltStateV491(belt);
  } else {
    Object.defineProperty(belt, BELT_PROGRESS_SYM_V491, {
      value: progress, writable: true, configurable: true, enumerable: false,
    });
  }
}
type PotionFailure = 'invalid_target' | 'dead' | 'invalid_kind' | 'full' | 'empty' | 'cooldown';
export type BeltPotionResultV4 = { ok: true; kind: PotionKind } | { ok: false; reason: PotionFailure };

export function useBeltPotionV4(c: any, who: string, requested: string, automatic = false): BeltPotionResultV4 {
  if (who !== 'hero' && who !== 'merc') return { ok: false, reason: 'invalid_target' };
  const target = c?.[who];
  if (!target || !(target.maxHp > 0)) return { ok: false, reason: 'invalid_target' };
  if (!(target.hp > 0)) return { ok: false, reason: 'dead' };
  if (!['heal', 'mana', 'rejuv'].includes(requested) || (who === 'merc' && requested === 'mana')) {
    return { ok: false, reason: 'invalid_kind' };
  }
  const needsHp = target.hp < target.maxHp;
  const needsMana = who === 'hero' && target.mana < target.maxMana;
  const isAutoMerc = automatic && who === 'merc';
  const choices: PotionKind[] = isAutoMerc
    ? (requested === 'heal' ? ['heal'] : [])
    : requested === 'rejuv' ? ['rejuv', 'heal']
    : requested === 'heal' && automatic ? ['heal', 'rejuv'] : [requested as PotionKind];
  const rawApplicable: PotionKind[] = requested === 'mana'
    ? (needsMana ? ['mana'] : [])
    : requested === 'heal' ? (needsHp ? ['heal'] : [])
    : (needsHp || needsMana ? ['rejuv'] : []);
  if (rawApplicable.length === 0) return { ok: false, reason: 'full' };
  const applicable = choices.filter(kind => kind === 'mana' ? needsMana : kind === 'heal' ? needsHp : needsHp || needsMana);
  const minRequired = isAutoMerc ? 1 : 0;
  const kind = applicable.find(k => (c?.belt?.[k] ?? 0) > minRequired);
  if (!kind) return { ok: false, reason: 'empty' };
  const tick = c.tick ?? 0;
  if (isAutoMerc && typeof target.mercAutoHealReadyTick === 'number') {
    if (typeof target.mercAutoHealObservedTick === 'number' && tick < target.mercAutoHealObservedTick) {
      const rem = Math.max(0, target.mercAutoHealReadyTick - target.mercAutoHealObservedTick);
      target.mercAutoHealReadyTick = tick + rem;
    }
    target.mercAutoHealObservedTick = tick;
    if (tick < target.mercAutoHealReadyTick) return { ok: false, reason: 'cooldown' };
  }
  const restoresHp = kind !== 'mana' && needsHp;
  const restoresMana = kind !== 'heal' && needsMana;
  if ((restoresHp && target.healingPotionTick === tick) || (restoresMana && target.manaPotionTick === tick)) {
    return { ok: false, reason: 'cooldown' };
  }
  c.belt[kind] -= 1;
  syncConsumedPotionToBoundSlotV491(c);
  c._v46PotionsConsumed = (c._v46PotionsConsumed || 0) + 1;
  if (restoresHp) {
    const ratio = kind === 'rejuv' ? 0.65 : automatic && who === 'hero' ? 0.48 : 0.45;
    let poisonPenalty = 1;
    if (who === 'hero' && c?.enemyStatusV42) {
      if (c.enemyStatusV42.stackedModeV46) {
        const pCnt = (c.enemyStatusV42.dotStacksV46 ?? []).filter((s: any) => s.kind === 'poison' && s.remainingFrames > 0).length;
        const penMult = Math.max(0, Math.min(1, Number(c._v46PotionPoisonPenaltyMult ?? 1)));
        poisonPenalty = Math.max(0, 1 - Math.min(0.35, pCnt * 0.07) * penMult);
      } else if ((c.enemyStatusV42.dots?.poison?.remainingFrames ?? 0) > 0) {
        poisonPenalty = 0.65;
      }
    }
    target.hp = Math.min(target.maxHp, Math.round(target.hp + target.maxHp * ratio * poisonPenalty));
    target.healingPotionTick = tick;
    if (isAutoMerc) {
      target.mercAutoHealReadyTick = tick + MERC_AUTO_HEAL_COOLDOWN_FRAMES_V491;
      target.mercAutoHealObservedTick = tick;
    }
  }
  if (restoresMana) {
    const ratio = kind === 'rejuv' ? 0.65 : automatic ? 0.52 : 0.5;
    target.mana = Math.min(target.maxMana, Math.round(target.mana + target.maxMana * ratio));
    target.mp = target.mana;
    target.manaPotionTick = tick;
  }
  SoundFx.potionGulp();
  return { ok: true, kind };
}

export const POTION_FAILURE_TEXT_V4: Record<PotionFailure, string> = {
  invalid_target: '用药失败：目标无效。', dead: '用药失败：死亡目标不能靠药水复活。',
  invalid_kind: '用药失败：该目标不能使用这种药水。', full: '用药失败：目标无需回复。',
  empty: '用药失败：腰带中没有适用药水。', cooldown: '用药失败：该目标本帧已使用回复药水。',
};

export function resetBeltPotionUseV4(c: any): void {
  for (const target of [c.hero, c.merc]) {
    if (!target) continue;
    delete target.healingPotionTick;
    delete target.manaPotionTick;
    delete target.mercAutoHealReadyTick;
    delete target.mercAutoHealObservedTick;
  }
  delete c.autoRescueStatus;
}
