import type { EquipmentStatPayloadV41 } from '../contracts/itemizationV41.js';

export const EFFECT_LABELS_V41 = {
  onBlockHealFlat: '格挡回血', heatGenEfficiencyPct: '热量生成', heatDissipationPct: '散热速度',
  triggerManaCostReductionPct: '触发减耗', ailmentMagnitudePct: '异常强度', chillBuildUpPct: '冻伤累积',
  dodgeRecoveryPct: '闪避恢复速度', poisonFasterTickPct: '毒跳速度', projectileSpeedPct: '投射物速度',
  fieldAndConstructInc: '领域与机关伤害', manaTacticalFloorPct: '魔力战术底线', selfBurnDrainReductionPct: '自燃消耗减免',
  manaPoolToSpellFlatPct: '奥能燃点转化', shapeshiftStanceCyclePct: '狼熊流转增幅', dualAilmentReactionPct: '双异常催化反应',
};
type EffectKey = keyof typeof EFFECT_LABELS_V41;
export type CombatEffectsV41 = Record<EffectKey, number>;
const keys = Object.keys(EFFECT_LABELS_V41) as EffectKey[];

// Keep Pct in percentage points, Inc in ratios and Flat in life points (including old socket saves).
export function readCombatEffectsV41(p: EquipmentStatPayloadV41, into = {} as CombatEffectsV41): CombatEffectsV41 {
  for (const key of keys) {
    let n = p[key] ?? 0;
    if (key === 'manaTacticalFloorPct' && n > 0 && n < 1) n *= 100;
    into[key] = (into[key] ?? 0) + n;
  }
  return into;
}

export function combatEffectLinesV41(p: EquipmentStatPayloadV41): string[] {
  const values = readCombatEffectsV41(p);
  return keys.filter(k => values[k]).map(k => {
    const n = k === 'fieldAndConstructInc' ? Math.round(values[k] * 100) : Number(values[k].toFixed(1));
    return `${EFFECT_LABELS_V41[k]} +${n}${k === 'onBlockHealFlat' ? '' : '%'}`;
  });
}

export function tacticalFloorV41(usableMax: number, effects?: CombatEffectsV41): number {
  return Math.ceil(usableMax * Math.min(100, effects?.manaTacticalFloorPct ?? 0) / 100);
}
