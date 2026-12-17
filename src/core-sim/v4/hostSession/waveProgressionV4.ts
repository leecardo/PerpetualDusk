import { calcLevelXpEfficiencyV4, calcXpRequiredForLevelV4 } from './shellDagAndSlotsV4.js';

export interface EffectiveWaveXpInputV4 {
  readonly mlvl: number;
  readonly isBoss: boolean;
  readonly heroLevel: number;
  readonly waypointXpMult?: number;
  readonly tormentXpMult?: number;
  readonly playersCount?: number;
}

export function waveXpV4(level: number, boss: boolean): number {
  return Math.round((48 + level * 26) * (boss ? 2.4 : 1));
}

export function calcEffectiveWaveXpV4(input: EffectiveWaveXpInputV4): number {
  const eff = calcLevelXpEfficiencyV4(input.heroLevel, input.mlvl);
  if (eff <= 0) return 0;
  const base = waveXpV4(input.mlvl, input.isBoss);
  const wpMult = Number.isFinite(input.waypointXpMult) ? Math.max(0, Number(input.waypointXpMult)) : 1;
  const wtMult = Number.isFinite(input.tormentXpMult) ? Math.max(0, Number(input.tormentXpMult)) : 1;
  const pp = Math.max(1, Math.floor(Number(input.playersCount) || 1));
  const ppMult = 1 + (pp - 1) * 0.15;
  const raw = base * eff * wpMult * wtMult * ppMult;
  return raw <= 0 ? 0 : Math.max(1, Math.round(raw));
}

export function creditWaveXpV4(slot: any, xp: number): boolean {
  const before = slot.level;
  slot.xp = Math.max(0, Number(slot.xp || 0)) + xp;
  while (slot.level < 99) {
    const cost = calcXpRequiredForLevelV4(slot.level);
    if (cost <= 0 || slot.xp < cost) break;
    slot.xp -= cost;
    slot.level++;
  }
  return slot.level !== before;
}

// Only completed combat waves count. A partial wave cannot accelerate the sample.
export function recordClearedWaveV4(slot: any, zone: number, area: number, boss: boolean, players: number): void {
  const ticks = slot.waveTicks;
  slot.waveTicks = 0;
  if (!Number.isSafeInteger(ticks) || ticks <= 0) return;
  const prev = slot.waveSample;
  const same = prev && prev.difficulty === slot.difficulty && prev.zone === zone && prev.area === area &&
    prev.boss === boss && prev.players === players;
  slot.waveSample = {
    difficulty: slot.difficulty, zone, area, boss, players,
    ticks: ticks + (same ? prev.ticks : 0), waves: 1 + (same ? prev.waves : 0),
  };
}
