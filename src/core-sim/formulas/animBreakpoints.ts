/**
 * Diablo II AnimData.d2 256 Fixed-Point 25fps (40ms/Tick) Breakpoint & Diminishing-Returns Math
 */
import type { ItemEntity } from '../types';

export function randInt(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/**
 * Unbiased Fisher-Yates uniform shuffle (replaces biased `.sort(() => Math.random() - 0.5)`).
 */
export function shuffleArrayUniform<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Unbiased stochastic integer rounding: E[stochasticRound(x)] === x for all x >= 0.
 */
export function stochasticRound(val: number): number {
  if (!(val > 0)) return 0;
  const whole = Math.floor(val);
  return whole + (Math.random() < (val - whole) ? 1 : 0);
}

/**
 * Partition-invariant exact Binomial(trials, p) sampler:
 * Sum of k independent splits Binomial(n_i, p) has the exact same distribution as Binomial(sum n_i, p).
 */
export function sampleBinomialCount(trials: number, p: number): number {
  const n = Math.floor(trials);
  if (n <= 0 || !(p > 0)) return 0;
  if (p >= 1) return n;
  if (n <= 64) {
    let hits = 0;
    for (let i = 0; i < n; i++) {
      if (Math.random() < p) hits += 1;
    }
    return hits;
  }
  const mean = n * p;
  if (mean <= 450 && p < 0.5) {
    const logOneMinusP = Math.log(1 - p);
    let idx = 0;
    let hits = 0;
    while (idx < n) {
      const u = Math.max(1e-15, Math.random());
      const skip = Math.floor(Math.log(u) / logOneMinusP);
      idx += skip + 1;
      if (idx <= n) hits += 1;
    }
    return hits;
  }
  const std = Math.sqrt(n * p * (1 - p));
  const u1 = Math.max(1e-12, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(0, Math.min(n, Math.round(mean + std * z)));
}

let _horadricUidSeq = 0;
export function uid(prefix = 'i') {
  _horadricUidSeq = (_horadricUidSeq + 1) >>> 0;
  return prefix + '_' + _horadricUidSeq.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

// 女巫普通施法（base=14 -> 9/20/37/63/105/200）与闪电独立施法（base=19 -> 7/15/23/35/52/78/117/194 + ★260% 10F雷神巅峰档）
export function calcSorcCastFrames(fcr: number, isLightning: boolean) {
  const f = Math.max(0, fcr || 0);
  if (isLightning && f >= 260) return 10;
  const efcr = Math.min(75, Math.floor((f * 120) / (f + 120)));
  const step = Math.floor((256 * (100 + efcr)) / 100);
  if (isLightning) {
    return Math.max(1, Math.ceil((256 * 19) / step));
  }
  return Math.max(1, Math.ceil((256 * 14) / step) - 1);
}

// v72 双曲线有效攻速/急速边际递减折算：EIAS = floor(150 * v / (v + 150))，告别线性乘算轻易满帧
export function calcHyperbolicEias(val: number): number {
  const v = Math.max(0, val || 0);
  return Math.floor((150 * v) / (v + 150));
}

export function calcBowSpeedScore(ias: number, fcr: number, hasFanat = false): number {
  return calcHyperbolicEias(ias) + Math.floor(calcHyperbolicEias(fcr) * 0.22) + (hasFanat ? 14 : 0);
}

export function calcMartialSpeedScore(ias: number, fcr: number, isTrap = false, hasFanat = false): number {
  const mainE = Math.max(calcHyperbolicEias(ias), Math.floor(calcHyperbolicEias(fcr) * (isTrap ? 0.88 : 0.68)));
  const synE = Math.floor(calcHyperbolicEias(Math.min(Math.max(0, ias || 0), Math.max(0, fcr || 0))) * 0.22);
  return mainE + synE + (hasFanat ? 14 : 0);
}

// 暗黑2各阶盾牌原生基础格挡率与等级挂钩真实格挡公式：floor(ShieldBlock * (Dex - 15) / (2 * cLvl))
export const SHIELD_BASE_BLOCK_MAP: Record<string, number> = {
  kite_shield: 38,
  bone_shield: 40,
  heraldic_shield: 50,
  round_shield: 42,
  grim_shield: 40,
  royal_shield: 55,
  monarch: 42,
  zakarum_shield: 52,
};

export function calcD2ShieldBlockPct(baseShieldBlock: number, bonusBlockPct: number, totalDex: number, heroLvl: number): number {
  const effShield = Math.max(10, (baseShieldBlock || 42) + (bonusBlockPct || 0));
  const dexFactor = Math.max(0, (totalDex || 25) - 15);
  const lvlDenom = Math.max(2, 2 * Math.max(1, heroLvl || 1));
  const raw = Math.floor((effShield * dexFactor) / lvlDenom);
  return Math.max(5, Math.min(75, raw));
}

export function calcRequiredDexForTargetBlock(
  targetBlockPct: number,
  baseShieldBlock: number,
  bonusBlockPct: number,
  postBlockAddPct: number,
  heroLvl: number
): number {
  const goal = Math.max(5, Math.min(75, Math.round(targetBlockPct || 75)));
  const postAdd = Math.max(0, Math.round(postBlockAddPct || 0));
  for (let dex = 15; dex <= 520; dex++) {
    const blk = Math.min(75, calcD2ShieldBlockPct(baseShieldBlock, bonusBlockPct, dex, heroLvl) + postAdd);
    if (blk >= goal) return dex;
  }
  return 520;
}

// 女巫与米山 FHR（AnimData GetHit 50 基准速率：base=8 -> 5/9/14/20/30/42/60/86/142/280）
export function calcSorcFhrFrames(fhr: number) {
  const efhr = Math.floor((Math.max(0, fhr) * 120) / (Math.max(0, fhr) + 120));
  const step = Math.floor((256 * (50 + efhr)) / 100);
  return Math.max(1, Math.ceil((256 * 8) / step) - 1);
}

// 米山武器戳刺帧数（融合装备 IAS 与底材 WSM）
export function calcMercJabFrames(ias: number, wsm: number) {
  const dimIas = Math.floor((Math.max(0, ias) * 120) / (Math.max(0, ias) + 120));
  const eias = Math.max(-85, Math.min(75, dimIas - (wsm || 0)));
  const step = Math.max(38, Math.floor((256 * (100 + eias)) / 100));
  return Math.max(4, Math.ceil((256 * 14) / step) - 1);
}

export function probeNextBp(curVal: number, fn: (value: number) => number) {
  const curF = fn(curVal);
  const maxProbe = Math.max(360, (curVal || 0) + 260);
  for (let v = curVal + 1; v <= maxProbe; v++) {
    if (fn(v) < curF) return { curF, nextVal: v, diff: v - curVal };
  }
  return { curF, nextVal: null, diff: null };
}

// 原版 ilvl -> alvl 公式（含权冠 magicLvl=18 特权）
export function calcAlvl(ilvl: number, base: { qlvl: number; magicLvl: number }) {
  const cl = Math.max(1, Math.min(99, ilvl));
  const eff = Math.max(cl, base.qlvl);
  if (base.magicLvl > 0) return Math.min(99, eff + base.magicLvl);
  const half = Math.floor(base.qlvl / 2);
  return Math.max(1, Math.min(99, eff < 99 - half ? eff - half : 2 * eff - 99));
}

// 暗黑2三档有效 MF 递减公式（暗金因子 250 / 套装因子 500 / 亮金因子 600；蓝色魔法装享受 1:1 线性 MF）
export function calcEffectiveUniqueMf(mf: number) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 250) / (mf + 250));
}
export function calcEffectiveSetMf(mf: number) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 500) / (mf + 500));
}
export function calcEffectiveRareMf(mf: number) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 600) / (mf + 600));
}

export function crc32Hex(str: string) {
  let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) & 0xff;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function calcDeliriumMetrics(depth: number, basePlayers = 3) {
  const d = Math.max(0, Math.min(15, depth));
  if (d === 0) return { depth: 0, emptyDropPct: 62.5, abyssalStrip: 0, tierMult: 1.0 };
  const exp = (1 + Math.floor((basePlayers - 1) / 2)) + 0.32 * (d - 1);
  const pNew = Math.pow(100 / 160, exp);
  const newNoDrop = Math.max(0, Math.floor((60 * pNew) / Math.max(0.0001, 1 - pNew)));
  return {
    depth: d,
    emptyDropPct: Number(((newNoDrop / (60 + newNoDrop)) * 100).toFixed(1)),
    abyssalStrip: 6 * (d - 1),
    tierMult: Number((1 + 0.16 * (d - 1)).toFixed(2))
  };
}

export function scoreItemForLockbox(it: ItemEntity | null) {
  if (!it) return 0;
  const qScore = it.activeRunewordId ? 20000 : it.quality === 'unique' ? 620 : it.quality === 'set' ? 560 : it.quality === 'crafted' ? 520 : it.quality === 'rare' ? 230 : it.quality === 'superior' ? 120 : 60;
  return (it.locked ? 50000 : 0) + (it._pinnedLockbox ? 10000 : 0) + qScore + (it.corrupted ? 170 : 0) + (it.ilvl || 80);
}

