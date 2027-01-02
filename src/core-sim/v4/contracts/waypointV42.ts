import type { DifficultyTierV4, SaveDomainV4 } from './ids.js';
import type { ElementV4 } from './elements.js';
import type { RngFourStreamsStateV4 } from './snapshot.js';

export interface WaypointV42 {
  readonly waypointId: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly stageKey: string;
  readonly levels: Readonly<Record<Exclude<DifficultyTierV4, 'torment'>, number>>;
  readonly noImmuneElements: readonly ElementV4[];
  readonly monsterIds: readonly string[];
}

export interface WaveV42 {
  readonly waveId: string;
  readonly nodeId: string;
  readonly difficulty: Exclude<DifficultyTierV4, 'torment'>;
  readonly tormentTier: 0 | 1 | 2 | 3;
  readonly waveNumber: number; // 1-based; only waypoints cycle at five
  readonly areaLevel: number;
  readonly isTz: boolean;
  readonly isFinalWave: boolean;
  readonly lootContextV42: WaveLootContextV42;
}

export interface CombatDisplayV42 {
  readonly waveId: string;
  readonly stageKey: string;
  readonly units: readonly {
    readonly id: string;
    readonly monsterId: string;
    readonly spriteKey: string | null;
    readonly isNamedMiElite: boolean;
    readonly name: string;
  }[];
}

export interface TransactionReceiptV42 {
  readonly transactionId: string;
  readonly payloadHash: string;
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly characterId: string;
  readonly runOrBatchId: string;
  readonly phase: string;
  readonly sequence: number;
  readonly hostRevision: number;
  readonly v41Revision: number;
  readonly status: 'pending' | 'committed' | 'aborted';
}

export interface WaveSampleV42 extends Pick<WaveV42, 'waveId' | 'nodeId' | 'difficulty' | 'tormentTier' | 'waveNumber'> {
  readonly characterId: string;
  readonly buildFingerprint: string;
  readonly elapsedFrames: number;
  readonly source: ({ readonly sourceKind: 'expedition' } | { readonly sourceKind: 'waypoint'; readonly waypointId: string })
    & Pick<WaveLootContextV42, 'miDropMult' | 'wsBonusMult'>;
}

export interface OfflinePlanV42 {
  readonly characterId: string;
  readonly batchId: string;
  readonly nextWaveNumber: number;
  readonly samples: readonly WaveSampleV42[];
  readonly heroLevel: number;
  readonly areaLevel: number;
  readonly isTz: boolean;
  readonly rngStart: RngFourStreamsStateV4;
}

export interface V46MaterialDropContext {
  readonly isOnline: boolean;
  readonly actBossId?: string | null;
  readonly hasDotOrElemEnchantedElitePack?: boolean;
  readonly isTzOnline?: boolean;
}

export interface WaveLootContextV42 {
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly waypointId?: string;
  readonly realmKind?: 'secret_cow' | 'mini_uber' | 'uber_tristram' | 'wt3_pinnacle' | 'world_dclone';
  readonly namedMiCatalogIds?: readonly string[];
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly miDropMult?: number;
  readonly wsBonusMult?: number;
  readonly paymentKind?: 'gold' | 'keys' | 'organs' | 'sigils' | 'embers';
  readonly repeatExpeditionBossMultV491?: number;
  readonly v46MaterialDropCtx?: V46MaterialDropContext;
  readonly specialtyBias?: {
    readonly namedMiBaseChance?: number;
    readonly goldMult?: number;
    readonly dustMult?: number;
    readonly shardMult?: number;
    readonly runeMult?: number;
    readonly runeMaxOrd?: number;
    readonly extraRuneRoll?: boolean;
    readonly gemMult?: number;
    readonly allowG4Gem?: boolean;
    readonly baseSocketedWeightMult?: number;
    readonly suppressMagicRareToBase?: boolean;
    readonly preferCategories?: readonly string[];
    readonly uniqueSetMult?: number;
    readonly preferChaseUniques?: boolean;
    readonly relicWeightMult?: number;
    readonly relicFilter?: 'small_only' | 'skiller_only' | 'summon_construct_only' | 'all';
    readonly jewelWeightMult?: number;
    readonly facetWeightMult?: number;
  };
  readonly guaranteedRealmReward?: {
    readonly sunderMode?: 'choose_missing' | 'random_missing' | 'skiller';
    readonly guaranteedNaturalT0?: boolean;
    readonly guaranteedUniqueFacet?: boolean;
    readonly bonusEmbers?: number;
    readonly bonusStygianSigils?: number;
  };
}
