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

export interface WaveLootContextV42 {
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly waypointId?: string;
  readonly realmKind?: 'secret_cow' | 'mini_uber' | 'uber_tristram' | 'wt3_pinnacle' | 'world_dclone';
  readonly namedMiCatalogIds?: readonly string[];   // 当前波次击杀的冠名精英绑定 MI ID（0..2）
  readonly tormentTier?: 0 | 1 | 2 | 3;             // 苦痛阶位 WT0..WT3（驱动 WT1~3 天然 ★T0 1%/2%/3% 梯度）
  readonly miDropMult?: number;                     // 来自苦痛誓约 oath.miBonusMult（1.0..1.85）
  readonly wsBonusMult?: number;                    // 仅随机余烬；圣印由宿主使用同源倍率
  readonly paymentKind?: 'gold' | 'keys' | 'organs' | 'sigils' | 'embers';
  readonly specialtyBias?: {
    readonly namedMiBaseChance?: number;             // 可选单图冠名基础入池率微调（缺省走全局 NAMED_MI_BASE_POOL_CHANCE_V42）
    readonly goldMult?: number;
    readonly dustMult?: number;
    readonly shardMult?: number;
    readonly runeMult?: number;
    readonly runeMaxOrd?: number;                   // 如女伯爵独立双抽封顶 R18
    readonly extraRuneRoll?: boolean;               // 女伯爵独立符文双抽
    readonly gemMult?: number;
    readonly allowG4Gem?: boolean;                  // 地狱 alvl >= 80 或剥皮腐沼地狱开启 G4 完美宝石
    readonly baseSocketedWeightMult?: number;       // 灰白多孔底材权重加成（地穴 / 古代通道 / 奶牛关）
    readonly suppressMagicRareToBase?: boolean;     // 奶牛关压低蓝黄染色率，放大 2~6 孔灰白符语底材
    readonly preferCategories?: readonly string[];  // 优先底材/暗金类别（如首饰/盾甲/爪弓/双手重兵）
    readonly uniqueSetMult?: number;
    readonly preferChaseUniques?: boolean;
    readonly relicWeightMult?: number;
    readonly relicFilter?: 'small_only' | 'skiller_only' | 'summon_construct_only' | 'all';
    readonly jewelWeightMult?: number;
    readonly facetWeightMult?: number;              // 星界断层平原 18 刻面珠 ×2.6
  };
  readonly guaranteedRealmReward?: {
    readonly sunderMode?: 'choose_missing' | 'random_missing' | 'skiller';
    readonly guaranteedNaturalT0?: boolean;         // WT3 死神圣坛必掉 1 件天然 ★T0 超限词缀装
    readonly guaranteedUniqueFacet?: boolean;       // WT3 死神圣坛必掉 1 颗暗金刻面宝珠（未拥有优先）
    readonly bonusEmbers?: number;
  };
}
