/**
 * Diablo II AnimData.d2 256 Fixed-Point 25fps (40ms/Tick) Breakpoint & Diminishing-Returns Math
 */
import { RUNE_MAP } from '../data';

export function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

let _horadricUidSeq = 0;
export function uid(prefix = 'i') {
  _horadricUidSeq = (_horadricUidSeq + 1) >>> 0;
  return prefix + '_' + _horadricUidSeq.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

// 女巫普通施法（base=14 -> 9/20/37/63/105/200）与闪电独立施法（base=19 -> 7/15/23/35/52/78/117/194）
export function calcSorcCastFrames(fcr, isLightning) {
  const efcr = Math.min(75, Math.floor((Math.max(0, fcr) * 120) / (Math.max(0, fcr) + 120)));
  const step = Math.floor((256 * (100 + efcr)) / 100);
  if (isLightning) {
    return Math.max(1, Math.ceil((256 * 19) / step));
  }
  return Math.max(1, Math.ceil((256 * 14) / step) - 1);
}

// 女巫与米山 FHR（AnimData GetHit 50 基准速率：base=8 -> 5/9/14/20/30/42/60/86/142/280）
export function calcSorcFhrFrames(fhr) {
  const efhr = Math.floor((Math.max(0, fhr) * 120) / (Math.max(0, fhr) + 120));
  const step = Math.floor((256 * (50 + efhr)) / 100);
  return Math.max(1, Math.ceil((256 * 8) / step) - 1);
}

// 米山武器戳刺帧数（融合装备 IAS 与底材 WSM）
export function calcMercJabFrames(ias, wsm) {
  const dimIas = Math.floor((Math.max(0, ias) * 120) / (Math.max(0, ias) + 120));
  const eias = Math.max(-85, Math.min(75, dimIas - (wsm || 0)));
  const step = Math.max(38, Math.floor((256 * (100 + eias)) / 100));
  return Math.max(4, Math.ceil((256 * 14) / step) - 1);
}

export function probeNextBp(curVal, fn) {
  const curF = fn(curVal);
  for (let v = curVal + 1; v <= 300; v++) {
    if (fn(v) < curF) return { curF, nextVal: v, diff: v - curVal };
  }
  return { curF, nextVal: null, diff: null };
}

// 原版 ilvl -> alvl 公式（含权冠 magicLvl=18 特权）
export function calcAlvl(ilvl, base) {
  const cl = Math.max(1, Math.min(99, ilvl));
  const eff = Math.max(cl, base.qlvl);
  if (base.magicLvl > 0) return Math.min(99, eff + base.magicLvl);
  const half = Math.floor(base.qlvl / 2);
  return Math.max(1, Math.min(99, eff < 99 - half ? eff - half : 2 * eff - 99));
}

// 暗黑2三档有效 MF 递减公式（暗金因子 250 / 套装因子 500 / 亮金因子 600；蓝色魔法装享受 1:1 线性 MF）
export function calcEffectiveUniqueMf(mf) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 250) / (mf + 250));
}
export function calcEffectiveSetMf(mf) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 500) / (mf + 500));
}
export function calcEffectiveRareMf(mf) {
  if (mf <= 10) return Math.max(0, mf);
  return Math.floor((mf * 600) / (mf + 600));
}

export function crc32Hex(str) {
  let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) & 0xff;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function calcDeliriumMetrics(depth, basePlayers = 3) {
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

export function scoreItemForLockbox(it) {
  if (!it) return 0;
  const qScore = it.activeRunewordId ? 650 : it.quality === 'unique' ? 460 : it.quality === 'rare' ? 230 : it.quality === 'superior' ? 120 : 60;
  return (it._pinnedLockbox ? 10000 : 0) + qScore + (it.legendaryPotential || 0) * 170 + (it.ilvl || 80);
}

