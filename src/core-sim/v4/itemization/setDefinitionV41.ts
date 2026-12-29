import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentStatPayloadV41,
  HeroEquipSlotV41,
} from '../contracts/index.js';

export interface ThreePieceSetPieceDefV41 {
  readonly minDifficulty: DifficultyTierV4;
  readonly minAreaLevel: number;
  readonly acquisitionSource: string;
  readonly catalogId: string;
  readonly setPieceId: string;
  readonly label: string;
  readonly slot: HeroEquipSlotV41;
  readonly baseId: string;
  readonly initialSockets: 0 | 1;
  readonly fixedAffixIds: readonly string[];
  readonly pieceMechanismPayload: EquipmentStatPayloadV41;
}

export interface ThreePieceSetDefinitionV41 {
  readonly setId: string;
  readonly setLabel: string;
  readonly classId: ClassIdV4;
  readonly primaryMasteryId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly acquisitionSource: string;
  readonly pieces: readonly [ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41];
  readonly twoPieceBonusLabel: string;
  readonly twoPieceBonus: EquipmentStatPayloadV41;
  readonly threePieceBonusLabel: string;
  readonly threePieceBonus: EquipmentStatPayloadV41;
  readonly targetGainBandPct: readonly [number, number];
  readonly tradeoffNote: string;
}

export function deriveCatalogMinAreaLevelV41(
  minDifficulty: DifficultyTierV4,
  acquisitionSource: string,
  baseId: string,
): number {
  const baseReq = FORMAL_CATALOG_V41.getBaseById(baseId)?.reqLevel ?? 1;
  const actMatch = /第\s*([1-5])(?:\s*[-–至]\s*[1-5])?\s*章/.exec(acquisitionSource);
  const act = actMatch ? Number(actMatch[1]) : 0;
  let floor = 12;
  if (minDifficulty === 'normal') {
    const byAct = [12, 9, 15, 21, 26, 32];
    floor = byAct[act] ?? 12;
  } else if (minDifficulty === 'nightmare') {
    const byAct = [38, 35, 39, 43, 47, 52];
    floor = byAct[act] ?? 38;
  } else if (minDifficulty === 'hell') {
    const byAct = [64, 60, 65, 70, 75, 80];
    floor = byAct[act] ?? 64;
  } else {
    floor = 82;
  }
  return Math.max(baseReq, floor);
}
function mkPiece(
  catalogId: string,
  setPieceId: string,
  label: string,
  slot: HeroEquipSlotV41,
  baseId: string,
  fixedAffixIds: readonly string[],
  pieceMechanismPayload: EquipmentStatPayloadV41,
) {
  return Object.freeze({
    catalogId,
    setPieceId,
    label,
    slot,
    baseId,
    initialSockets: 1,
    fixedAffixIds,
    pieceMechanismPayload: Object.freeze(pieceMechanismPayload),
  });
}

function mkSet3(
  setId: string,
  setLabel: string,
  classId: ClassIdV4,
  primaryMasteryId: string,
  minDifficulty: DifficultyTierV4,
  acquisitionSource: string,
  pieces: readonly [ReturnType<typeof mkPiece>, ReturnType<typeof mkPiece>, ReturnType<typeof mkPiece>],
  twoPieceBonusLabel: string,
  twoPieceBonus: EquipmentStatPayloadV41,
  threePieceBonusLabel: string,
  threePieceBonus: EquipmentStatPayloadV41,
  tradeoffNote: string,
): ThreePieceSetDefinitionV41 {
  const late = minDifficulty === 'hell';
  // Late sets start with one wearable piece; early sets reserve their last piece for Hell.
  const starter = pieces.find(p => deriveCatalogMinAreaLevelV41('nightmare', acquisitionSource, p.baseId) <= 55);
  if (late && !starter) throw new Error(`No Nightmare starter for ${setId}`);
  function unlock(p: ReturnType<typeof mkPiece>): ThreePieceSetPieceDefV41 {
    const tier = late ? (p === starter ? 'nightmare' : 'hell') : (p === pieces[2] ? 'hell' : minDifficulty);
    const minAreaLevel = deriveCatalogMinAreaLevelV41(tier, acquisitionSource, p.baseId);
    const difficulty = tier === 'normal' ? '普通' : tier === 'nightmare' ? '噩梦' : '地狱';
    return Object.freeze({ ...p, minDifficulty: tier, minAreaLevel, acquisitionSource: `${difficulty} · 区域等级 ${minAreaLevel} 起 · 全域套装池` });
  }
  const drops = [unlock(pieces[0]), unlock(pieces[1]), unlock(pieces[2])] as const;
  return Object.freeze({
    setId,
    setLabel,
    classId,
    primaryMasteryId,
    minDifficulty: late ? 'nightmare' as const : minDifficulty,
    acquisitionSource: late ? '噩梦可收集 1 件，地狱开放其余 2 件' : `${minDifficulty === 'normal' ? '普通' : '噩梦'}可收集 2 件，地狱开放第 3 件`,
    pieces: drops,
    twoPieceBonusLabel,
    twoPieceBonus: Object.freeze(twoPieceBonus),
    threePieceBonusLabel,
    threePieceBonus: Object.freeze(threePieceBonus),
    targetGainBandPct: [18, 28] as const,
    tradeoffNote,
  });
}

export { mkPiece, mkSet3 };
