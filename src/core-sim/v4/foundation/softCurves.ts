/**
 * PerpetualDusk V4 · Offensive Attribute Piecewise Soft-Diminishing Curve (f_soft),
 * 8B Claw Body Hyperbolic Compression, and Unified Crit Cap Foundation Constants.
 * Enforces 100 / 80 / 60 / 40 / 25% slopes and single-count anti-double-dipping
 * (e.g. melee + slam counts Strength ONCE -> V4-M07).
 */

export const ATTRIBUTE_INC_PER_EFFECTIVE_PT_V4 = 0.004;
export const UNIFIED_CRIT_CHANCE_CAP_V43 = 0.80;

export function compressClawBodyScaleV43(rawClawScale: number): number {
  const safe = Math.max(0, rawClawScale || 0);
  if (safe <= 0.6) return safe;
  return 0.6 + (safe - 0.6) / (1 + (safe - 0.6) * 1.4);
}

export function evaluateEffectiveClawBodyPhysV43(level: number, rawClawScale: number, flatPhys = 0): number {
  const lvl = Math.max(1, level);
  const effScale = compressClawBodyScaleV43(rawClawScale);
  return (18 + 2.7 * (lvl - 1)) * (1 + effScale) + flatPhys;
}

export function resolveBaseDifficultyLeechMultV43(difficulty?: string): number {
  return difficulty === 'hell' || difficulty === 'torment' ? 0.45 : 1.0;
}

export function computeSoftOffensivePointsV4(rawAttribute: number): number {
  if (!Number.isFinite(rawAttribute) || rawAttribute <= 0) return 0;
  const x = rawAttribute;
  const band1 = Math.min(x, 100);
  const band2 = 0.8 * Math.max(0, Math.min(x - 100, 100));
  const band3 = 0.6 * Math.max(0, Math.min(x - 200, 100));
  const band4 = 0.4 * Math.max(0, Math.min(x - 300, 100));
  const band5 = 0.25 * Math.max(0, x - 400);
  return band1 + band2 + band3 + band4 + band5;
}

export function computeSoftCommandPointsV4(rawCommand: number): number {
  if (!Number.isFinite(rawCommand) || rawCommand <= 0) return 0;
  if (rawCommand <= 200) return rawCommand;
  const above200 = rawCommand - 200;
  return 200 + 0.6 * Math.min(above200, 100) + 0.35 * Math.max(0, above200 - 100);
}

export interface AttributeGenericIncBreakdownV4 {
  readonly effectiveStrPoints: number;
  readonly effectiveDexPoints: number;
  readonly effectiveEnePoints: number;
  readonly strInc: number;
  readonly dexInc: number;
  readonly vitInc: 0;
  readonly eneInc: number;
  readonly totalAttributeInc: number;
}

const STR_OFFENSIVE_TAGS = new Set(['melee', 'slam', 'heavy_throw_str_authorized']);
const DEX_OFFENSIVE_TAGS = new Set(['ranged', 'martial']);

export function computeGenericAttributeIncV4(
  totalAttributes: Readonly<{ str: number; dex: number; vit: number; ene: number }>,
  actionTags: readonly string[],
): AttributeGenericIncBreakdownV4 {
  let matchesStr = false;
  let matchesDex = false;
  let matchesSpell = false;

  for (const tag of actionTags) {
    if (STR_OFFENSIVE_TAGS.has(tag)) matchesStr = true;
    if (DEX_OFFENSIVE_TAGS.has(tag)) matchesDex = true;
    if (tag === 'spell') matchesSpell = true;
  }

  const effectiveStrPoints = matchesStr ? computeSoftOffensivePointsV4(totalAttributes.str) : 0;
  const effectiveDexPoints = matchesDex ? computeSoftOffensivePointsV4(totalAttributes.dex) : 0;
  const effectiveEnePoints = matchesSpell ? computeSoftOffensivePointsV4(totalAttributes.ene) : 0;

  const strInc = effectiveStrPoints * ATTRIBUTE_INC_PER_EFFECTIVE_PT_V4;
  const dexInc = effectiveDexPoints * ATTRIBUTE_INC_PER_EFFECTIVE_PT_V4;
  const eneInc = effectiveEnePoints * ATTRIBUTE_INC_PER_EFFECTIVE_PT_V4;

  return {
    effectiveStrPoints,
    effectiveDexPoints,
    effectiveEnePoints,
    strInc,
    dexInc,
    vitInc: 0,
    eneInc,
    totalAttributeInc: strInc + dexInc + eneInc,
  };
}
