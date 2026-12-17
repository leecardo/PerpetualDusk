import { calcXpRequiredForLevelV4 } from './shellDagAndSlotsV4.js';

export function waveXpV4(level: number, boss: boolean): number {
  return Math.round((48 + level * 26) * (boss ? 2.4 : 1));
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
