/**
 * PerpetualDusk V4.2 (v4.2.0.6) · Zone Ecology Types, Boss Resistance Templates
 * & Hell Torment Oath Scaling Helpers (Pure Zero-DOM).
 */

import type {
  CombatDisplayV42,
  ElementV4,
  RngFourStreamsStateV4,
  Vec6,
  WaveV42,
} from '../contracts/index.js';
import { HELL_TORMENT_OATHS_V4 } from './shellDagAndSlotsV4.js';
import {
  normalizeTormentTierV42,
  normalizeWaypointDifficultyV42,
  WAYPOINT_WAVE_COUNT_V42,
  type WaypointActV42,
  type WaypointBossSpecV42,
} from './waypointAndRealmCatalogV42.js';
import type {
  CurseKindV42,
  DotKindV42,
  EnemyAffixIdV42,
  EnemyIdentityKindV42,
  MonsterRoleKeyV42,
  MonsterTemplateV42,
  ThreatPressureConfigV46,
} from './enemyAffixAndCurseRuntimeV42.js';

export type WaypointWaveRoleV42 =
  | 'standard_ecology'
  | 'mixed_ecology'
  | 'high_density'
  | 'empowered_elites'
  | 'final_signature';

export interface ActiveTormentOathV42 {
  readonly tier: 0 | 1 | 2 | 3;
  readonly id: string;
  readonly hpMult: number;
  readonly dmgMult: number;
  readonly resStrip: number;
  readonly leechMult: number;
  readonly affixCount: number;
  readonly speedBonus: number;
  readonly regenPctPerSec: number;
  readonly miBonusMult: number;
  readonly wsBonusMult: number;
  readonly xpBonusMult: number;
  readonly tzCap: number;
  readonly doubleElite: boolean;
}

export interface SpawnedUiEnemyV42 {
  readonly uid: string;
  readonly id: string;
  readonly monsterId: string;
  readonly name: string;
  readonly lvl: number;
  hp: number;
  maxHp: number;
  readonly isBoss: boolean;
  readonly isElite: boolean;
  readonly isNamedMiElite: boolean;
  readonly namedMiCatalogId: string | null;
  readonly isUber: boolean;
  readonly identity: EnemyIdentityKindV42;
  readonly actBossId: string | null;
  readonly bossId: string | null;
  readonly spriteKey: string;
  readonly combatRole: MonsterRoleKeyV42;
  readonly attackElement: ElementV4;
  readonly atkLabel: string;
  readonly rawLightRes: number;
  readonly resistances: Vec6;
  readonly resProfile: Readonly<Record<ElementV4, number>>;
  readonly immuneElements: readonly ElementV4[];
  readonly affixes: readonly EnemyAffixIdV42[];
  readonly affixIds: readonly EnemyAffixIdV42[];
  readonly regenPctPerSec: number;
  readonly dotKind?: DotKindV42;
  readonly altDotKind?: DotKindV42;
  readonly dotChance?: number;
  readonly cursePool?: readonly CurseKindV42[];
  readonly curseChance?: number;
  readonly electricThorns?: boolean;
  readonly manaBurnPct?: number;
  readonly bypassDef?: boolean;
  readonly pierceAllies?: boolean;
  readonly snipeProb?: number;
  readonly projStyle?: string;
  readonly projColor?: string;
  lowerResistTicks: number;
  poisonDotTicks: number;
  bleedDotTicks: number;
  elapsed: number;
  totalF: number;
  atkDmg: number;
  _hitFlashFrames: number;
}

export interface SpawnedSimEnemyV42 {
  readonly id: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  readonly isEliteOrBoss: boolean;
  readonly isBoss?: boolean;
  readonly resistances: Vec6;
  ailments: unknown[];
  readonly attackDamage: number;
  readonly attackIntervalFrames: number;
  deathSettled: boolean;
}

export interface SpawnedWaveResultV42 {
  readonly waveMeta: WaveV42;
  readonly combatDisplay: CombatDisplayV42;
  readonly uiEnemies: readonly SpawnedUiEnemyV42[];
  readonly v4Enemies: readonly SpawnedSimEnemyV42[];
  readonly oath: ActiveTormentOathV42;
  readonly waveRole: WaypointWaveRoleV42 | 'expedition_combat' | 'expedition_boss' | 'realm';
  readonly waypointXpMult: number;
  readonly tormentXpMult: number;
  readonly nextWaveNumber: number;
  readonly streams: RngFourStreamsStateV4;
}

export interface SpawnWaypointWaveInputV42 {
  readonly waypointId: string;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly heroLevel: number;
  readonly waveNumber: number;
  readonly cycleIndex?: number;
  readonly playersCount?: number;
  readonly tzUnlocked?: boolean;
  readonly activeTerrorAct?: number | null;
  readonly streams: RngFourStreamsStateV4;
  readonly waveSeq?: number;
  readonly threatPressureV46?: Partial<ThreatPressureConfigV46>;
}

export interface SpawnExpeditionWaveInputV42 {
  readonly act: number;
  readonly depth: number;
  readonly areaLevel: number;
  readonly nodeId?: string;
  readonly isBossNode: boolean;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly playersCount?: number;
  readonly isTz?: boolean;
  readonly streams: RngFourStreamsStateV4;
  readonly waveSeq?: number;
  readonly threatPressureV46?: Partial<ThreatPressureConfigV46>;
}

export interface UnitBlueprintV42 {
  readonly template: MonsterTemplateV42;
  readonly identity: EnemyIdentityKindV42;
  readonly name: string;
  readonly spriteKey: string;
  readonly isBoss: boolean;
  readonly isElite: boolean;
  readonly isNamedMiElite: boolean;
  readonly namedMiCatalogId: string | null;
  readonly bossId: string | null;
  readonly actBossId: string | null;
  readonly bossBaseOverrides?: Partial<Readonly<Record<ElementV4, number>>>;
}

export const ACT_BOSS_SPEC_V42: Readonly<Record<WaypointActV42, WaypointBossSpecV42>> = Object.freeze({
  1: { bossId: 'boss_act1_andariel', spriteKey: 'boss_act1_andariel', name: '痛苦女王·安达利尔', kind: 'act_boss', actBossNum: 1 },
  2: { bossId: 'boss_act2_duriel', spriteKey: 'boss_act2_duriel', name: '痛苦之王·督瑞尔', kind: 'act_boss', actBossNum: 2 },
  3: { bossId: 'boss_act3_mephisto', spriteKey: 'boss_act3_mephisto', name: '憎恨之王·墨菲斯托', kind: 'act_boss', actBossNum: 3 },
  4: { bossId: 'boss_act4_diablo', spriteKey: 'boss_act4_diablo', name: '深渊之主·恐惧魔君', kind: 'act_boss', actBossNum: 4 },
  5: { bossId: 'boss_act5_baal', spriteKey: 'boss_act5_baal', name: '毁灭之王·巴尔', kind: 'act_boss', actBossNum: 5 },
});

export const BOSS_RES_OVERRIDES_V42: Readonly<Record<string, Partial<Readonly<Record<ElementV4, number>>>>> = Object.freeze({
  boss_act1_andariel: { phys: 35, fire: -50, cold: 55, light: 55, poison: 75, magic: 45 },
  boss_act2_duriel: { phys: 45, fire: 45, cold: 80, light: 45, poison: 65, magic: 45 },
  boss_act3_mephisto: { phys: 40, fire: 45, cold: 75, light: 75, poison: 75, magic: 50 },
  boss_act4_diablo: { phys: 45, fire: 80, cold: 45, light: 75, poison: 65, magic: 45 },
  boss_act5_baal: { phys: 45, fire: 70, cold: 70, light: 45, poison: 70, magic: 55 },
  boss_mini_countess: { phys: 35, fire: 75, cold: 75, light: 35, poison: 50, magic: 35 },
  boss_mini_summoner: { phys: 30, fire: 40, cold: 40, light: 40, poison: 55, magic: 75 },
  boss_mini_high_priest: { phys: 35, fire: 75, cold: 35, light: 65, poison: 55, magic: 45 },
  boss_mini_nihlathak: { phys: 45, fire: 40, cold: 75, light: 40, poison: 65, magic: 60 },
});

export const WAYPOINT_WAVE_ROLES_V42: readonly WaypointWaveRoleV42[] = Object.freeze([
  'standard_ecology', 'mixed_ecology', 'high_density', 'empowered_elites', 'final_signature',
]);

export function normalizeWaypointWaveNumberV42(waveNumber: number): 1 | 2 | 3 | 4 | 5 {
  const n = Math.floor(Number(waveNumber) || 1);
  if (n <= 1) return 1;
  if (n >= WAYPOINT_WAVE_COUNT_V42) return 5;
  return n as 1 | 2 | 3 | 4 | 5;
}

export function advanceWaypointWaveCycleV42(
  currentWaveNumber: number,
  cycleIndex = 1,
): { readonly nextWaveNumber: 1 | 2 | 3 | 4 | 5; readonly nextCycleIndex: number; readonly completedCycle: boolean } {
  const cur = normalizeWaypointWaveNumberV42(currentWaveNumber);
  const cyc = Math.max(1, Math.floor(Number(cycleIndex) || 1));
  if (cur >= WAYPOINT_WAVE_COUNT_V42) {
    return { nextWaveNumber: 1, nextCycleIndex: cyc + 1, completedCycle: true };
  }
  return { nextWaveNumber: (cur + 1) as 1 | 2 | 3 | 4 | 5, nextCycleIndex: cyc, completedCycle: false };
}

export function getActiveHellTormentOathV42(difficulty: string, tormentTier = 0): ActiveTormentOathV42 {
  const diff = normalizeWaypointDifficultyV42(difficulty);
  if (diff !== 'hell') {
    return Object.freeze({
      tier: 0, id: diff, hpMult: 1, dmgMult: 1, resStrip: 0, leechMult: 1,
      affixCount: diff === 'nightmare' ? 2 : 1, speedBonus: 1, regenPctPerSec: 0,
      miBonusMult: 1, wsBonusMult: 1, xpBonusMult: 1,
      tzCap: diff === 'nightmare' ? 74 : 45, doubleElite: false,
    });
  }
  const src = HELL_TORMENT_OATHS_V4[normalizeTormentTierV42(tormentTier)] ?? HELL_TORMENT_OATHS_V4[0];
  return Object.freeze({
    tier: src.tier as 0 | 1 | 2 | 3, id: src.id, hpMult: src.hpMult, dmgMult: src.dmgMult,
    resStrip: src.resStrip, leechMult: src.leechMult, affixCount: src.affixCount,
    speedBonus: src.speedBonus, regenPctPerSec: src.regenPctPerSec, miBonusMult: src.miBonusMult,
    wsBonusMult: src.wsBonusMult, xpBonusMult: src.xpBonusMult, tzCap: src.tzCap,
    doubleElite: src.doubleElite,
  });
}

export function calcMonsterAttackFramesV42(baseF: number, speedBonus = 1, affixSpeedMult = 1): number {
  const safeBase = Math.max(8, Number(baseF) || 16);
  const mult = Math.max(0.1, (Number(speedBonus) || 1) * (Number(affixSpeedMult) || 1));
  return Math.max(8, Math.round(safeBase / mult));
}

export function calcHeroEffectiveLeechHealV42(params: {
  readonly damageDealt: number;
  readonly lifeLeechPct: number;
  readonly lifeOnHit?: number;
  readonly hitCount?: number;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly healEfficiencyMult?: number;
  readonly baseLeechCoeff?: number;
}): number {
  if (params.damageDealt <= 0) return 0;
  const oath = getActiveHellTormentOathV42(params.difficulty, params.tormentTier ?? 0);
  const baseCoeff = params.baseLeechCoeff ?? 0.35;
  const healEff = Math.max(0, params.healEfficiencyMult ?? 1);
  const leech = Math.max(0, params.lifeLeechPct) / 100;
  const loh = Math.max(0, params.lifeOnHit ?? 0) * Math.max(1, params.hitCount ?? 1);
  return (params.damageDealt * leech * baseCoeff * oath.leechMult + loh) * healEff;
}
