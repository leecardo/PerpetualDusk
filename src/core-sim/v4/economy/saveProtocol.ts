/**
 * PerpetualDusk V4 · Domain Session Envelope Builder & Checksummed Save Protocol
 */

import type {
  CharacterBuildSpecV4,
  ChronicleSaveEnvelopeV4,
  DifficultyTierV4,
  SaveDomainV4,
  SimRuntimeStateV4,
} from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import type { EconomyWalletV4, EquipmentInstanceV4 } from './fpWorkshop.js';
import { createEmptyGrailLedgerV4, type GrailDomainLedgerV4 } from './grailAndCodex.js';

export interface V4DomainSessionState {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly rev: number;
  readonly difficulty: DifficultyTierV4;
  readonly inExpedition: boolean;
  readonly claimWatermark: number;
  readonly build: CharacterBuildSpecV4;
  readonly runtime: SimRuntimeStateV4;
  readonly wallet: EconomyWalletV4;
  readonly inventory: readonly EquipmentInstanceV4[];
  readonly equippedBySlot: Readonly<Record<string, EquipmentInstanceV4>>;
  readonly grail: GrailDomainLedgerV4;
}

export function createNewSessionStateV4(params: {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly build: CharacterBuildSpecV4;
  readonly runtime: SimRuntimeStateV4;
  readonly initialGold?: number;
}): V4DomainSessionState {
  return {
    accountId: params.accountId,
    domain: params.domain,
    slotId: params.slotId,
    rev: 0,
    difficulty: 'normal',
    inExpedition: false,
    claimWatermark: 0,
    build: params.build,
    runtime: params.runtime,
    wallet: { gold: params.initialGold ?? 600, arcaneDust: 30, forgeShards: 10 },
    inventory: [],
    equippedBySlot: {},
    grail: createEmptyGrailLedgerV4(params.domain),
  };
}

export function toSaveEnvelopeDraftV4(
  session: V4DomainSessionState,
  nextRev: number,
): Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'> {
  return {
    magic: 'PD_CHRONICLE_V4',
    schemaVersion: '4.0.0',
    accountId: session.accountId,
    domain: session.domain,
    slotId: session.slotId,
    rev: nextRev,
    difficulty: session.difficulty,
    build: session.build,
    runtime: session.runtime,
    claimWatermark: session.claimWatermark,
  };
}

export function hashSessionStateV4(session: V4DomainSessionState): string {
  return sha256CanonicalV4(session);
}
