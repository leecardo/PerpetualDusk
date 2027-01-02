/**
 * PerpetualDusk V4.2 · Waypoint & Special Realm Catalog Query, Level, Unlock & Source Facade
 * Pure Zero-DOM single entry point consumed by virtual nodes, combat, loot, economy & UI.
 */

import type { DifficultyTierV4, V46MaterialDropContext, WaveLootContextV42, WaypointV42 } from '../contracts/index.js';
import { getEndgameCatalogEntryByIdV41 } from '../itemization/catalogUniquesAndSetsV41.js';
import { HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491 } from '../itemization/lootBalancePolicyV44.js';
import {
  ACT_META_V42,
  ENDGAME_REALM_SPECS_V42,
  TZ_LEVEL_CAP_BY_DIFF_V42,
  WAYPOINT_WAVE_COUNT_V42,
  type EndgameRealmKindV42,
  type EndgameRealmSpecV42,
  type WaypointActV42,
  type WaypointDifficultyV42,
  type WaypointSpecialtyBiasV42,
} from './endgameRealmsDataV42.js';
import {
  WAYPOINT_HUNT_ZONES_V42,
  type WaypointBossMaterialDropV42,
  type WaypointCatalogEntryV42,
} from './waypointCatalogDataV42.js';

export * from './endgameRealmsDataV42.js';
export * from './waypointCatalogDataV42.js';

export interface WaypointLevelResolutionV42 {
  readonly waypointId: string;
  readonly act: WaypointActV42;
  readonly difficulty: WaypointDifficultyV42;
  readonly tormentTier: 0 | 1 | 2 | 3;
  readonly baseLevel: number;
  readonly tzCap: number;
  readonly isTz: boolean;
  readonly effectiveLevel: number;
  readonly dropLevel: number;
}

export interface WaypointUnlockStatusV42 {
  readonly unlocked: boolean;
  readonly waypointId: string;
  readonly act: WaypointActV42;
  readonly difficulty: WaypointDifficultyV42;
  readonly requiredDepth: number;
  readonly requiredBossName: string;
  readonly reason: string;
}

export interface MiSourceLookupResultV42 {
  readonly miCatalogId: string;
  readonly miLabel: string;
  readonly masteryId: string;
  readonly waypointId: string;
  readonly act: WaypointActV42;
  readonly waypointLabel: string;
  readonly targetName: string;
  readonly isBossTarget: boolean;
  readonly levels: Readonly<Record<WaypointDifficultyV42, number>>;
  readonly minDifficulty: DifficultyTierV4;
  readonly minAreaLevel: number;
  readonly eligibleByDifficulty: Readonly<Record<WaypointDifficultyV42, boolean>>;
}

export interface WaypointMaterialSourceV42 {
  readonly materialId: string;
  readonly label: string;
  readonly waypointId: string;
  readonly act: WaypointActV42;
  readonly waypointLabel: string;
  readonly minDifficulty: WaypointDifficultyV42;
  readonly minTormentTier: 0 | 1 | 2 | 3;
  readonly minEffectiveAlvl?: number;
  readonly sourceKind: 'boss_material' | 'wt3_sigil' | 'guaranteed_ember';
}

export interface WaypointRewardBreakdownV42 {
  readonly waypointId: string;
  readonly difficulty: WaypointDifficultyV42;
  readonly effectiveAreaLevel: number;
  readonly zoneSpecialty: {
    readonly summary: string;
    readonly specialtyBias: WaypointSpecialtyBiasV42;
    readonly xpMult: number;
  };
  readonly namedMiTargets: readonly {
    readonly catalogId: string;
    readonly label: string;
    readonly masteryId: string;
    readonly targetName: string;
    readonly minDifficulty: DifficultyTierV4;
    readonly minAreaLevel: number;
    readonly eligibleNow: boolean;
  }[];
  readonly bossMaterialDrop: (WaypointBossMaterialDropV42 & {
    readonly bossName: string;
    readonly eligibleNow: boolean;
  }) | null;
  readonly guaranteedClearDrops: readonly { readonly kind: 'ember'; readonly amount: number; readonly label: string }[];
}

const WAYPOINT_BY_ID_V42 = new Map<string, WaypointCatalogEntryV42>(
  WAYPOINT_HUNT_ZONES_V42.map((w) => [w.waypointId, w]),
);
const REALM_BY_KIND_V42 = new Map<EndgameRealmKindV42, EndgameRealmSpecV42>(
  ENDGAME_REALM_SPECS_V42.map((r) => [r.realmKind, r]),
);
const DIFF_RANK_V42: Readonly<Record<DifficultyTierV4, number>> = Object.freeze({
  normal: 0,
  nightmare: 1,
  hell: 2,
  torment: 3,
});

export function normalizeWaypointDifficultyV42(diff?: string): WaypointDifficultyV42 {
  if (diff === 'hell' || diff === 'torment') return 'hell';
  if (diff === 'nightmare') return 'nightmare';
  return 'normal';
}

export function normalizeTormentTierV42(tier?: number): 0 | 1 | 2 | 3 {
  const n = Math.floor(Number(tier) || 0);
  if (n >= 3) return 3;
  if (n === 2) return 2;
  if (n === 1) return 1;
  return 0;
}

export function getWaypointByIdV42(waypointId: string): WaypointCatalogEntryV42 | undefined {
  return WAYPOINT_BY_ID_V42.get(waypointId);
}

export function getWaypointsByActV42(act: WaypointActV42): readonly WaypointCatalogEntryV42[] {
  return WAYPOINT_HUNT_ZONES_V42.filter((w) => w.act === act);
}

export function getRealmSpecByKindV42(realmKind: EndgameRealmKindV42): EndgameRealmSpecV42 | undefined {
  return REALM_BY_KIND_V42.get(realmKind);
}

export function toWaypointV42Projection(wp: WaypointCatalogEntryV42): WaypointV42 {
  return {
    waypointId: wp.waypointId,
    act: wp.act,
    label: wp.label,
    stageKey: wp.stageKey,
    levels: wp.levels,
    noImmuneElements: wp.noImmuneElements,
    monsterIds: wp.monsterIds,
  };
}

export function getTzLevelCapV42(difficulty: string, tormentTier = 0): number {
  const diff = normalizeWaypointDifficultyV42(difficulty);
  if (diff === 'normal') return TZ_LEVEL_CAP_BY_DIFF_V42.normal;
  if (diff === 'nightmare') return TZ_LEVEL_CAP_BY_DIFF_V42.nightmare;
  return TZ_LEVEL_CAP_BY_DIFF_V42.hell[normalizeTormentTierV42(tormentTier)];
}

export function getWaypointBaseLevelV42(
  waypointOrId: string | WaypointCatalogEntryV42,
  difficulty: string,
): number {
  const wp = typeof waypointOrId === 'string' ? WAYPOINT_BY_ID_V42.get(waypointOrId) : waypointOrId;
  if (!wp) return 1;
  return wp.levels[normalizeWaypointDifficultyV42(difficulty)];
}

export function resolveWaypointLevelsV42(params: {
  readonly waypointId: string;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly heroLevel: number;
  readonly tzUnlocked: boolean;
  readonly activeTerrorAct?: number | null;
}): WaypointLevelResolutionV42 {
  const wp = WAYPOINT_BY_ID_V42.get(params.waypointId) ?? WAYPOINT_HUNT_ZONES_V42[0];
  const difficulty = normalizeWaypointDifficultyV42(params.difficulty);
  const tormentTier = difficulty === 'hell' ? normalizeTormentTierV42(params.tormentTier) : 0;
  const heroLevel = Math.max(1, Math.min(99, Math.floor(Number(params.heroLevel) || 1)));
  const baseLevel = wp.levels[difficulty];
  const tzCap = getTzLevelCapV42(difficulty, tormentTier);
  // 01 §1.2 & 06 §1: TZ depends strictly on unlocked TZ + rotated act, never wp.type === 'tz'.
  const isTz = Boolean(params.tzUnlocked && params.activeTerrorAct === wp.act);
  const effectiveLevel = isTz ? Math.min(tzCap, Math.max(baseLevel, heroLevel + 2)) : baseLevel;
  const dropLevel = !isTz && (difficulty === 'normal' || difficulty === 'nightmare') && effectiveLevel > heroLevel + 2
    ? Math.max(1, heroLevel + 2)
    : effectiveLevel;
  return {
    waypointId: wp.waypointId,
    act: wp.act,
    difficulty,
    tormentTier,
    baseLevel,
    tzCap,
    isTz,
    effectiveLevel,
    dropLevel,
  };
}

export function getRealmAreaLevelV42(realmKind: EndgameRealmKindV42, difficulty = 'hell'): number {
  const spec = REALM_BY_KIND_V42.get(realmKind);
  if (!spec) return 85;
  return spec.levels[normalizeWaypointDifficultyV42(difficulty)];
}

function addActsUpTo(setActs: Set<WaypointActV42>, maxAct: number): void {
  const capped = Math.min(5, Math.max(1, Math.floor(maxAct)));
  for (let k = 1; k <= capped; k++) setActs.add(k as WaypointActV42);
}

export function resolveUnlockedActsForSlotV42(sl: any, difficultyArg?: string): readonly WaypointActV42[] {
  if (!sl) return [];
  const diff = normalizeWaypointDifficultyV42(difficultyArg ?? sl.difficulty);
  const isPioneer = (sl.seasonId || 'standard').startsWith('pioneer')
    || sl.startMode === 'lv1_pioneer'
    || sl.startMode === 'pure_zero_legacy_lv1';
  const isEndgameSandbox = !isPioneer && (Number(sl.level) || 85) >= 75;
  if (isEndgameSandbox) return [1, 2, 3, 4, 5];

  const setActs = new Set<WaypointActV42>();
  if (Array.isArray(sl.clearedDifficulties) && sl.clearedDifficulties.includes(diff)) addActsUpTo(setActs, 5);
  const stored = sl.unlockedActsByDiff?.[diff];
  if (Array.isArray(stored)) {
    for (const a of stored) {
      if (a >= 1 && a <= 5) setActs.add(Math.floor(a) as WaypointActV42);
    }
  }
  const qr = Array.isArray(sl.questRewards?.completed) ? sl.questRewards.completed : [];
  if (qr.includes(`${diff}:d3`)) addActsUpTo(setActs, 1);
  if (qr.includes(`${diff}:d5`) || qr.includes(`${diff}:d6`)) addActsUpTo(setActs, 2);
  if (qr.includes(`${diff}:d9`) || qr.includes(`${diff}:d10`)) addActsUpTo(setActs, 3);
  if (qr.includes(`${diff}:d12`)) addActsUpTo(setActs, 4);
  if (qr.includes(`${diff}:d15`)) addActsUpTo(setActs, 5);

  if (normalizeWaypointDifficultyV42(sl.difficulty) === diff && Array.isArray(sl.dagNodes)) {
    for (const n of sl.dagNodes) {
      if (n && n.type === 'boss' && n.cleared) addActsUpTo(setActs, n.act || Math.ceil((n.depth || 3) / 3));
    }
  }
  return Array.from(setActs).sort((a, b) => a - b);
}

export function isTerrorZoneUnlockedForSlotV42(sl: any, difficultyArg?: string): boolean {
  if (!sl) return false;
  const diff = normalizeWaypointDifficultyV42(difficultyArg ?? sl.difficulty);
  if (Array.isArray(sl.clearedDifficulties) && sl.clearedDifficulties.includes(diff)) return true;
  const qr = Array.isArray(sl.questRewards?.completed) ? sl.questRewards.completed : [];
  if (qr.includes(`${diff}:d15`)) return true;
  if (normalizeWaypointDifficultyV42(sl.difficulty) === diff && Array.isArray(sl.dagNodes)) {
    return sl.dagNodes.some((n: any) => n && n.type === 'boss' && n.depth === 15 && n.cleared);
  }
  return false;
}

export function isWaypointUnlockedForSlotV42(
  sl: any,
  waypointId: string,
  difficultyArg?: string,
): WaypointUnlockStatusV42 {
  const wp = WAYPOINT_BY_ID_V42.get(waypointId);
  const diff = normalizeWaypointDifficultyV42(difficultyArg ?? sl?.difficulty);
  if (!wp) {
    return {
      unlocked: false, waypointId, act: 1, difficulty: diff,
      requiredDepth: 3, requiredBossName: ACT_META_V42[1].bossName, reason: '未知路点 ID',
    };
  }
  const unlocked = resolveUnlockedActsForSlotV42(sl, diff).includes(wp.act);
  const meta = ACT_META_V42[wp.act];
  return {
    unlocked, waypointId: wp.waypointId, act: wp.act, difficulty: diff,
    requiredDepth: meta.bossDepth, requiredBossName: meta.bossName,
    reason: unlocked ? '已解锁' : `需先在当前难度击败第 ${wp.act} 幕守关魔神 D${meta.bossDepth}（${meta.bossName}）`,
  };
}

function isCatalogEntryEligible(
  minDifficulty: DifficultyTierV4,
  minAreaLevel: number,
  difficulty: WaypointDifficultyV42,
  areaLevel: number,
): boolean {
  return DIFF_RANK_V42[difficulty] >= DIFF_RANK_V42[minDifficulty] && areaLevel >= minAreaLevel;
}

export function getEligibleNamedMiIdsForWaypointV42(
  waypointId: string,
  difficulty: string,
  effectiveAreaLevel: number,
): readonly string[] {
  const wp = WAYPOINT_BY_ID_V42.get(waypointId);
  if (!wp || wp.namedMiCatalogIds.length === 0) return [];
  const diff = normalizeWaypointDifficultyV42(difficulty);
  const out: string[] = [];
  for (const id of wp.namedMiCatalogIds) {
    const entry = getEndgameCatalogEntryByIdV41(id);
    if (entry && isCatalogEntryEligible(entry.minDifficulty, entry.minAreaLevel, diff, effectiveAreaLevel)) {
      out.push(id);
    }
  }
  return out;
}

export function findWaypointSourcesByMiCatalogIdV42(miCatalogId: string): readonly MiSourceLookupResultV42[] {
  const entry = getEndgameCatalogEntryByIdV41(miCatalogId);
  if (!entry || entry.rarity !== 'monster_infrequent') return [];
  const results: MiSourceLookupResultV42[] = [];
  for (const wp of WAYPOINT_HUNT_ZONES_V42) {
    const target = wp.namedTargets.find((t) => t.miCatalogId === miCatalogId);
    if (!target) continue;
    results.push({
      miCatalogId, miLabel: entry.label, masteryId: target.masteryId,
      waypointId: wp.waypointId, act: wp.act, waypointLabel: wp.label,
      targetName: target.name, isBossTarget: Boolean(target.isBossTarget),
      levels: wp.levels, minDifficulty: entry.minDifficulty, minAreaLevel: entry.minAreaLevel,
      eligibleByDifficulty: {
        normal: isCatalogEntryEligible(entry.minDifficulty, entry.minAreaLevel, 'normal', wp.levels.normal),
        nightmare: isCatalogEntryEligible(entry.minDifficulty, entry.minAreaLevel, 'nightmare', wp.levels.nightmare),
        hell: isCatalogEntryEligible(entry.minDifficulty, entry.minAreaLevel, 'hell', wp.levels.hell),
      },
    });
  }
  return results;
}

export function findWaypointSourcesByMaterialV42(materialId: string): readonly WaypointMaterialSourceV42[] {
  const out: WaypointMaterialSourceV42[] = [];
  if (materialId === 'despair_sigil' || materialId === 'despairSigils') {
    return WAYPOINT_HUNT_ZONES_V42.map((wp) => ({
      materialId: 'despair_sigil', label: '绝望圣印', waypointId: wp.waypointId,
      act: wp.act, waypointLabel: wp.label, minDifficulty: 'hell',
      minTormentTier: 3, minEffectiveAlvl: 85, sourceKind: 'wt3_sigil',
    }));
  }
  for (const wp of WAYPOINT_HUNT_ZONES_V42) {
    if (wp.bossMaterialDrop && wp.bossMaterialDrop.materialId === materialId) {
      out.push({
        materialId: wp.bossMaterialDrop.materialId, label: wp.bossMaterialDrop.label,
        waypointId: wp.waypointId, act: wp.act, waypointLabel: wp.label,
        minDifficulty: wp.bossMaterialDrop.minDifficulty, minTormentTier: 0, sourceKind: 'boss_material',
      });
    }
    if ((materialId === 'worldstone_ember' || materialId === 'eternal_ember') && wp.guaranteedEmbers > 0) {
      out.push({
        materialId: 'worldstone_ember', label: '世界石余烬', waypointId: wp.waypointId,
        act: wp.act, waypointLabel: wp.label, minDifficulty: 'normal',
        minTormentTier: 0, sourceKind: 'guaranteed_ember',
      });
    }
  }
  return out;
}

export function resolveWaypointSpecialtyBiasV42(
  wp: WaypointCatalogEntryV42,
  difficulty: string,
  tormentTier?: number,
): WaypointSpecialtyBiasV42 {
  const diff = normalizeWaypointDifficultyV42(difficulty);
  let bias = wp.specialtyBias;
  if (wp.waypointId === 'wp_a3_mephisto' && difficulty === 'hell' && tormentTier === 0) {
    bias = { ...bias, uniqueSetMult: HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491 };
  }
  if (wp.allowG4GemInHell && diff === 'hell') return { ...bias, allowG4Gem: true };
  return bias;
}

export function resolveWaypointSpecialtySummaryV42(
  wp: WaypointCatalogEntryV42,
  difficulty: string,
  tormentTier?: number,
): string {
  if (wp.waypointId === 'wp_a3_mephisto' && difficulty === 'hell' && tormentTier === 0) {
    return `日用暗金与 21 套职业绿装 ×${HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491.toFixed(1)}`;
  }
  return wp.specialtySummary;
}

export function getWaypointRewardBreakdownV42(
  waypointId: string,
  difficulty: string,
  effectiveAreaLevel: number,
  tormentTier?: number,
): WaypointRewardBreakdownV42 | null {
  const wp = WAYPOINT_BY_ID_V42.get(waypointId);
  if (!wp) return null;
  const diff = normalizeWaypointDifficultyV42(difficulty);
  const namedMiTargets = wp.namedTargets.flatMap((t) => {
    const entry = getEndgameCatalogEntryByIdV41(t.miCatalogId);
    if (!entry) return [];
    return [{
      catalogId: t.miCatalogId, label: entry.label, masteryId: t.masteryId, targetName: t.name,
      minDifficulty: entry.minDifficulty, minAreaLevel: entry.minAreaLevel,
      eligibleNow: isCatalogEntryEligible(entry.minDifficulty, entry.minAreaLevel, diff, effectiveAreaLevel),
    }];
  });
  const bossMaterialDrop = wp.bossMaterialDrop
    ? {
        ...wp.bossMaterialDrop,
        bossName: wp.boss?.name ?? wp.label,
        eligibleNow: DIFF_RANK_V42[diff] >= DIFF_RANK_V42[wp.bossMaterialDrop.minDifficulty],
      }
    : null;
  const guaranteedClearDrops = wp.guaranteedEmbers > 0
    ? [{ kind: 'ember' as const, amount: wp.guaranteedEmbers, label: `世界石余烬 +${wp.guaranteedEmbers}` }]
    : [];
  return {
    waypointId: wp.waypointId, difficulty: diff, effectiveAreaLevel,
    zoneSpecialty: {
      summary: resolveWaypointSpecialtySummaryV42(wp, difficulty, tormentTier),
      specialtyBias: resolveWaypointSpecialtyBiasV42(wp, difficulty, tormentTier),
      xpMult: wp.xpMult,
    },
    namedMiTargets, bossMaterialDrop, guaranteedClearDrops,
  };
}

export function buildWaypointLootContextBaseV42(params: {
  readonly waypointId: string;
  readonly difficulty: string;
  readonly effectiveAreaLevel: number;
  readonly isFinalWave: boolean;
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly miDropMult?: number;
  readonly wsBonusMult?: number;
}): WaveLootContextV42 {
  const wp = WAYPOINT_BY_ID_V42.get(params.waypointId) ?? WAYPOINT_HUNT_ZONES_V42[0];
  const diff = normalizeWaypointDifficultyV42(params.difficulty);
  const specialtyBias = resolveWaypointSpecialtyBiasV42(wp, params.difficulty, params.tormentTier);
  const namedMiCatalogIds = params.isFinalWave
    ? getEligibleNamedMiIdsForWaypointV42(wp.waypointId, diff, params.effectiveAreaLevel)
    : undefined;
  const includeTormentTier = params.tormentTier !== undefined && (params.tormentTier > 0 || params.difficulty === 'hell');
  return {
    sourceKind: 'waypoint',
    waypointId: wp.waypointId,
    ...(namedMiCatalogIds && namedMiCatalogIds.length > 0 ? { namedMiCatalogIds } : {}),
    ...(includeTormentTier ? { tormentTier: params.tormentTier } : {}),
    ...(params.miDropMult !== undefined ? { miDropMult: params.miDropMult } : {}),
    ...(params.wsBonusMult !== undefined ? { wsBonusMult: params.wsBonusMult } : {}),
    ...(Object.keys(specialtyBias).length > 0 ? { specialtyBias } : {}),
  };
}

export function hasDotOrElemEnchantedEliteInWaveV46(enemies: readonly any[]): boolean {
  const elemAffs = new Set(['fire_enchanted', 'cold_enchanted', 'lightning_enchanted', 'poison_enchanted']);
  return enemies.some((e) => {
    if (!e || !e.isElite || e.isBoss) return false;
    if (e.dotKind || e.altDotKind) return true;
    const affs: readonly string[] = Array.isArray(e.affixIds) ? e.affixIds : Array.isArray(e.affixes) ? e.affixes : [];
    return affs.some((a) => elemAffs.has(a));
  });
}

export function buildWaveV46MaterialDropCtxV46(params: {
  readonly sourceKind: 'expedition' | 'waypoint';
  readonly waypointId?: string;
  readonly isFinalWave: boolean;
  readonly isOnline?: boolean;
  readonly isTz?: boolean;
  readonly killedBossId?: string | null;
  readonly hasDotOrElemEnchantedElitePack?: boolean;
}): V46MaterialDropContext | undefined {
  const isOnline = Boolean(params.isOnline);
  let actBossId: string | null = null;
  if (params.sourceKind === 'waypoint' && params.isFinalWave && params.waypointId) {
    const wp = WAYPOINT_BY_ID_V42.get(params.waypointId);
    if (wp?.boss?.kind === 'act_boss') actBossId = wp.boss.bossId;
  } else if (params.sourceKind === 'expedition' && isOnline && params.killedBossId) {
    actBossId = params.killedBossId;
  }
  const hasPack = Boolean(isOnline && params.hasDotOrElemEnchantedElitePack && !actBossId);
  const isTzOnline = Boolean(isOnline && params.sourceKind === 'waypoint' && params.isTz);
  if (!actBossId && !hasPack && !isTzOnline) return undefined;
  return {
    isOnline,
    ...(actBossId ? { actBossId } : {}),
    ...(hasPack ? { hasDotOrElemEnchantedElitePack: true } : {}),
    ...(isTzOnline ? { isTzOnline: true } : {}),
  };
}

export { WAYPOINT_WAVE_COUNT_V42 };
