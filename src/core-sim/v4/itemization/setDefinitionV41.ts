import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentStatPayloadV41,
  HeroEquipSlotV41,
} from '../contracts/index.js';

export interface ThreePieceSetPieceDefV41 {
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

function mkPiece(
  catalogId: string,
  setPieceId: string,
  label: string,
  slot: HeroEquipSlotV41,
  baseId: string,
  fixedAffixIds: readonly string[],
  pieceMechanismPayload: EquipmentStatPayloadV41,
): ThreePieceSetPieceDefV41 {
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
  pieces: readonly [ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41],
  twoPieceBonusLabel: string,
  twoPieceBonus: EquipmentStatPayloadV41,
  threePieceBonusLabel: string,
  threePieceBonus: EquipmentStatPayloadV41,
  tradeoffNote: string,
): ThreePieceSetDefinitionV41 {
  return Object.freeze({
    setId,
    setLabel,
    classId,
    primaryMasteryId,
    minDifficulty,
    acquisitionSource,
    pieces,
    twoPieceBonusLabel,
    twoPieceBonus: Object.freeze(twoPieceBonus),
    threePieceBonusLabel,
    threePieceBonus: Object.freeze(threePieceBonus),
    targetGainBandPct: [18, 28] as const,
    tradeoffNote,
  });
}

export { mkPiece, mkSet3 };
