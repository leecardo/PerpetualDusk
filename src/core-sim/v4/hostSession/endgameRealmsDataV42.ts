/**
 * PerpetualDusk V4.2 · 5 Special Endgame Realm Static Specifications & Act/TZ Constants
 * Single source of truth for secret_cow, mini_uber, uber_tristram, wt3_pinnacle, world_dclone.
 */

import type { DifficultyTierV4, WaveLootContextV42 } from '../contracts/index.js';

export type WaypointDifficultyV42 = Exclude<DifficultyTierV4, 'torment'>;
export type WaypointActV42 = 1 | 2 | 3 | 4 | 5;
export type WaypointZoneTypeV42 = 'tz' | 'elite' | 'rune' | 'boss';
export type EndgameRealmKindV42 = NonNullable<WaveLootContextV42['realmKind']>;
export type WaypointSpecialtyBiasV42 = NonNullable<WaveLootContextV42['specialtyBias']>;

export interface EndgameRealmTicketSpecV42 {
  readonly kind: 'gold' | 'keys' | 'organs' | 'sigils' | 'embers' | 'world_event';
  readonly amount?: number;
  readonly label: string;
  readonly clearEmbers?: number;
}

export interface MiniUberOrganBossV42 {
  readonly organ: 'horn' | 'eye' | 'brain';
  readonly portalId: string;
  readonly bossId: string;
  readonly bossName: string;
  readonly spriteKey: string;
}

export interface EndgameRealmSpecV42 {
  readonly realmKind: EndgameRealmKindV42;
  readonly label: string;
  readonly stageKey: string;
  readonly decorAct: WaypointActV42;
  readonly levels: Readonly<Record<WaypointDifficultyV42, number>>;
  readonly minDifficulty: WaypointDifficultyV42;
  readonly minTormentTier: 0 | 1 | 2 | 3;
  readonly requiresClearedCurrentDifficulty: boolean;
  readonly isWorldEvent: boolean;
  readonly totalWaves: number;
  readonly allowOffline: false;
  readonly ticket: EndgameRealmTicketSpecV42;
  readonly altTicket: EndgameRealmTicketSpecV42 | null;
  readonly bossSpriteKeys: readonly string[];
  readonly waveUnitSpriteKey?: string;
  readonly unitsPerWave?: number;
  readonly organRotation?: readonly MiniUberOrganBossV42[];
  readonly specialtyBias?: WaypointSpecialtyBiasV42;
  readonly guaranteedNaturalT0?: boolean;
  readonly guaranteedUniqueFacet?: boolean;
  readonly guaranteedEmbersOnClear?: number;
  readonly clearSummary: string;
}

export const WAYPOINT_WAVE_COUNT_V42 = 5 as const;

export const TZ_LEVEL_CAP_BY_DIFF_V42 = Object.freeze({
  normal: 45,
  nightmare: 74,
  hell: Object.freeze([96, 97, 98, 99] as const),
});

export const ACT_META_V42: Readonly<
  Record<WaypointActV42, { readonly title: string; readonly bossDepth: number; readonly bossName: string }>
> = Object.freeze({
  1: Object.freeze({ title: 'A1 修道院', bossDepth: 3, bossName: '痛苦女王·安达利尔' }),
  2: Object.freeze({ title: 'A2 鲁高因', bossDepth: 6, bossName: '痛苦之王·督瑞尔' }),
  3: Object.freeze({ title: 'A3 库拉斯特', bossDepth: 9, bossName: '憎恨之王·墨菲斯托' }),
  4: Object.freeze({ title: 'A4 混沌城', bossDepth: 12, bossName: '深渊之主·恐惧魔君' }),
  5: Object.freeze({ title: 'A5 亚瑞特', bossDepth: 15, bossName: '毁灭之王·巴尔' }),
});

export const ENDGAME_REALM_SPECS_V42: readonly EndgameRealmSpecV42[] = Object.freeze([
  Object.freeze({
    realmKind: 'secret_cow',
    label: '秘密奶牛牧场',
    stageKey: 'stage_end_secret_cow',
    decorAct: 1,
    levels: Object.freeze({ normal: 32, nightmare: 61, hell: 84 }),
    minDifficulty: 'normal',
    minTormentTier: 0,
    requiresClearedCurrentDifficulty: true,
    isWorldEvent: false,
    totalWaves: 3,
    allowOffline: false,
    ticket: Object.freeze({ kind: 'gold', amount: 15000, label: '15,000 金币' }),
    altTicket: null,
    bossSpriteKeys: Object.freeze(['boss_cow_king']),
    waveUnitSpriteKey: 'mob_hell_cow',
    unitsPerWave: 8,
    specialtyBias: Object.freeze({ baseSocketedWeightMult: 3, suppressMagicRareToBase: true, runeMult: 1.5, gemMult: 1.5 }),
    clearSummary: '压低蓝黄染色率，2～6 孔灰白符语底材 ×3.0 + 符文/宝石群落连爆',
  }),
  Object.freeze({
    realmKind: 'mini_uber',
    label: '次级红门三魔窟',
    stageKey: 'stage_end_uber_tristram',
    decorAct: 4,
    levels: Object.freeze({ normal: 86, nightmare: 86, hell: 86 }),
    minDifficulty: 'hell',
    minTormentTier: 0,
    requiresClearedCurrentDifficulty: false,
    isWorldEvent: false,
    totalWaves: 1,
    allowOffline: false,
    ticket: Object.freeze({ kind: 'keys', amount: 1, label: '恐惧/憎恨/毁灭三钥各 1' }),
    altTicket: null,
    bossSpriteKeys: Object.freeze(['boss_uber_lilith', 'boss_frost_duriel', 'boss_uber_izual']),
    organRotation: Object.freeze([
      Object.freeze({ organ: 'horn', portalId: 'matrons_den', bossId: 'boss_uber_lilith', bossName: '主母莉莉丝', spriteKey: 'boss_uber_lilith' }),
      Object.freeze({ organ: 'eye', portalId: 'forgotten_sands', bossId: 'boss_act2_duriel', bossName: '寒冰督瑞尔', spriteKey: 'boss_frost_duriel' }),
      Object.freeze({ organ: 'brain', portalId: 'furnace_of_pain', bossId: 'boss_uber_izual', bossName: '熔炉衣卒尔', spriteKey: 'boss_uber_izual' }),
    ]),
    clearSummary: '100% 必掉 1 枚当前最缺的魔神器官（角 → 眼 → 脑缺口补齐）',
  }),
  Object.freeze({
    realmKind: 'uber_tristram',
    label: '混沌崔斯特瑞姆',
    stageKey: 'stage_end_uber_tristram',
    decorAct: 4,
    levels: Object.freeze({ normal: 88, nightmare: 88, hell: 88 }),
    minDifficulty: 'hell',
    minTormentTier: 0,
    requiresClearedCurrentDifficulty: false,
    isWorldEvent: false,
    totalWaves: 1,
    allowOffline: false,
    ticket: Object.freeze({ kind: 'organs', amount: 1, label: '魔神三器官各 1', clearEmbers: 3 }),
    altTicket: null,
    bossSpriteKeys: Object.freeze(['boss_act3_mephisto', 'boss_act5_baal', 'boss_act4_diablo']),
    guaranteedEmbersOnClear: 3,
    clearSummary: '首通自选 1 枚未收集破免契石，后续随机补缺（全齐转职业技能圣板）+ 世界石余烬 +3',
  }),
  Object.freeze({
    realmKind: 'wt3_pinnacle',
    label: '绝望死神圣坛',
    stageKey: 'stage_end_reaper_altar',
    decorAct: 5,
    levels: Object.freeze({ normal: 92, nightmare: 92, hell: 92 }),
    minDifficulty: 'hell',
    minTormentTier: 3,
    requiresClearedCurrentDifficulty: false,
    isWorldEvent: false,
    totalWaves: 2,
    allowOffline: false,
    ticket: Object.freeze({ kind: 'sigils', amount: 3, label: '3 枚绝望圣印', clearEmbers: 5 }),
    altTicket: Object.freeze({ kind: 'embers', amount: 6, label: '6 世界石余烬代付（不返余烬）', clearEmbers: 0 }),
    bossSpriteKeys: Object.freeze(['boss_pinnacle_reaper']),
    guaranteedNaturalT0: true,
    guaranteedUniqueFacet: true,
    clearSummary: '100% 必掉 1 件天然 ★T0 超限词缀装 + 1 颗暗金刻面宝珠（未拥有优先）；圣印入场返 5 余烬，代付不产余烬',
  }),
  Object.freeze({
    realmKind: 'world_dclone',
    label: '地表裂隙魔君',
    stageKey: 'stage_end_reaper_altar',
    decorAct: 5,
    levels: Object.freeze({ normal: 90, nightmare: 90, hell: 90 }),
    minDifficulty: 'hell',
    minTormentTier: 0,
    requiresClearedCurrentDifficulty: false,
    isWorldEvent: true,
    totalWaves: 1,
    allowOffline: false,
    ticket: Object.freeze({ kind: 'world_event', amount: 100, label: '地狱世界事件进度 100%', clearEmbers: 3 }),
    altTicket: null,
    bossSpriteKeys: Object.freeze(['boss_act4_diablo']),
    guaranteedEmbersOnClear: 3,
    clearSummary: '100% 必掉 1 枚高阶圣物（棱彩方尖 / 技能圣板 / 未收集破免契石）+ 世界石余烬 +3，清零事件进度',
  }),
]);
