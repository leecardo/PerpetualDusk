/** Shared target validation, bottle selection and consumption for live belt actions. */
import { SoundFx } from '../../ports.js';

type PotionKind = 'heal' | 'mana' | 'rejuv';

export function grantsEliteBeltBonusV4(difficulty?: string, tormentTier = 0): boolean {
  return difficulty !== 'hell' || tormentTier > 0;
}

export function supplyClearedWavesV4(
  belt: Record<PotionKind, number> | null | undefined,
  waves: readonly { isBossWave: boolean; killedEliteCount: number; difficulty?: string; tormentTier?: number }[],
  count = 1, nextIndex = 0,
): void {
  if (!belt || waves.length === 0 || count <= 0) return;
  // 离线模板循环使用，从下一波往回数本次实际结算的波次。
  let index = nextIndex;
  for (let i = 0; i < count; i++) {
    index = (index + waves.length - 1) % waves.length;
    const wave = waves[index];
    if (wave.isBossWave) {
      belt.heal = belt.mana = belt.rejuv = 4;
      return;
    }
    const elite = wave.killedEliteCount > 0 && grantsEliteBeltBonusV4(wave.difficulty, wave.tormentTier);
    belt.heal = Math.min(4, belt.heal + (elite ? 2 : 1));
    belt.mana = Math.min(4, belt.mana + 2);
    if (elite) belt.rejuv = Math.min(4, belt.rejuv + 1);
    if (belt.heal === 4 && belt.mana === 4 && belt.rejuv === 4) return;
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
  const choices: PotionKind[] = requested === 'rejuv' ? ['rejuv', 'heal']
    : requested === 'heal' && automatic ? ['heal', 'rejuv'] : [requested as PotionKind];
  const applicable = choices.filter(kind => kind === 'mana' ? needsMana : kind === 'heal' ? needsHp : needsHp || needsMana);
  if (applicable.length === 0) return { ok: false, reason: 'full' };
  const kind = applicable.find(kind => c?.belt?.[kind] > 0);
  if (!kind) return { ok: false, reason: 'empty' };
  const tick = c.tick ?? 0;
  const restoresHp = kind !== 'mana' && needsHp;
  const restoresMana = kind !== 'heal' && needsMana;
  if ((restoresHp && target.healingPotionTick === tick) || (restoresMana && target.manaPotionTick === tick)) {
    return { ok: false, reason: 'cooldown' };
  }
  c.belt[kind] -= 1;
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
    delete target.healingPotionTick;
    delete target.manaPotionTick;
  }
  delete c.autoRescueStatus;
}
