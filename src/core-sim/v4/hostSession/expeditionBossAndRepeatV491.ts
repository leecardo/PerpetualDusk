/**
 * PerpetualDusk V4.9.1 · Expedition Act Boss Combat Templates, Scaling, Run Tracking & Repeat Decay
 * Pure Zero-DOM helpers scoped strictly to `sourceKind === 'expedition'` Boss nodes (`D3/D6/D9/D12/D15`).
 * Never mutates shared `monsters.json` templates or 5-wave waypoint encounters.
 */

import { getActMonsterTemplatesV42, getMonsterTemplateByIdV42, type MonsterTemplateV42 } from './enemyAffixAndCurseRuntimeV42.js';
import type { SingleWaveSettlementInputV42 } from './onlineWaveSettlementV42.js';
import { generate15LayerDagV4, nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import {
  hasDotOrElemEnchantedEliteInWaveV46,
  normalizeTormentTierV42,
  normalizeWaypointDifficultyV42,
  WAYPOINT_WAVE_COUNT_V42,
  type WaypointActV42,
  type WaypointDifficultyV42,
} from './waypointAndRealmCatalogV42.js';
import { getActiveHellTormentOathV42, normalizeWaypointWaveNumberV42 } from './zoneEcologyTypesV42.js';

export const EXPEDITION_BOSS_REPEAT_REWARD_MULT_V491 = 0.5;

const EXPEDITION_ACT_BOSS_OVERRIDES_V491: Readonly<Record<WaypointActV42, {
  readonly baseMonsterId: string;
  readonly override: Partial<MonsterTemplateV42>;
}>> = Object.freeze({
  1: {
    baseMonsterId: 'a1_plague_ghoul',
    override: {
      id: 'exp_boss_a1_andariel_v491',
      atkElem: 'poison',
      atkLabel: '剧毒新星·尸毒侵蚀',
      dotKind: 'poison',
      altDotKind: undefined,
      dotChance: 0.65,
      snipeProb: 0.50,
      bypassDef: false,
      cursePool: undefined,
      curseChance: undefined,
      hpM: 1.12,
      dmgM: 1.04,
      baseF: 16,
    },
  },
  2: {
    baseMonsterId: 'a2_claw_viper',
    override: {
      id: 'exp_boss_a2_duriel_v491',
      atkElem: 'cold',
      atkLabel: '圣冰重击·极寒迟缓',
      dotKind: 'frostbite',
      altDotKind: undefined,
      dotChance: 0.55,
      snipeProb: 0.45,
      bypassDef: false,
      cursePool: undefined,
      curseChance: undefined,
      hpM: 1.18,
      dmgM: 1.10,
      baseF: 15,
    },
  },
  3: {
    baseMonsterId: 'a3_zakarum_hierophant',
    override: {
      id: 'exp_boss_a3_mephisto_v491',
      atkElem: 'light',
      atkLabel: '憎恨雷球·穿防直击',
      bypassDef: true,
      dotKind: undefined,
      altDotKind: undefined,
      dotChance: undefined,
      cursePool: undefined,
      curseChance: undefined,
      snipeProb: 0.58,
      hpM: 1.12,
      dmgM: 1.08,
      baseF: 16,
    },
  },
  4: {
    baseMonsterId: 'a4_venom_pitlord',
    override: {
      id: 'exp_boss_a4_diablo_v491',
      atkElem: 'fire',
      atkLabel: '赤红电火·地狱灼烧',
      dotKind: 'burn',
      altDotKind: undefined,
      dotChance: 0.65,
      bypassDef: false,
      cursePool: undefined,
      curseChance: undefined,
      snipeProb: 0.60,
      hpM: 1.24,
      dmgM: 1.14,
      baseF: 16,
    },
  },
  5: {
    baseMonsterId: 'a5_hellfire_imp',
    override: {
      id: 'exp_boss_a5_baal_v491',
      atkElem: 'fire',
      atkLabel: '毁灭烈焰·穿防灼烧',
      bypassDef: true,
      dotKind: 'burn',
      altDotKind: undefined,
      dotChance: 0.60,
      cursePool: undefined,
      curseChance: undefined,
      snipeProb: 0.60,
      hpM: 1.22,
      dmgM: 1.14,
      baseF: 15,
    },
  },
});

export function getExpeditionActBossTemplateV491(act: WaypointActV42): MonsterTemplateV42 {
  const spec = EXPEDITION_ACT_BOSS_OVERRIDES_V491[act];
  const base = getMonsterTemplateByIdV42(spec.baseMonsterId) ?? getActMonsterTemplatesV42(act)[0];
  return Object.freeze({ ...base, ...spec.override });
}

export function expeditionBossHasEliteEscortV491(difficulty: WaypointDifficultyV42): boolean {
  return difficulty === 'nightmare' || difficulty === 'hell';
}

export function resolveExpeditionBossHpScaleV491(
  tplHpM: number,
  difficulty: WaypointDifficultyV42,
): number {
  if (difficulty === 'hell') return tplHpM * 1.45;
  if (difficulty === 'nightmare') return 1.14;
  return 1.0;
}

export function resolveExpeditionBossDamageScaleV491(
  baseFrames: number,
  legacyFrames: number,
  difficulty: WaypointDifficultyV42,
): number {
  // Retains attack-cadence normalization while removing `0.28 / heroTargetChance` sniper cancellation on Act Bosses,
  // with recalibrated per-difficulty damage budget so higher snipeProb increases direct hero pressure without one-shots.
  const budget = difficulty === 'hell' ? 0.98 : difficulty === 'nightmare' ? 0.85 : 0.72;
  return (baseFrames / legacyFrames) * budget;
}

let _expRunSeqV491 = 0;

export function nextExpeditionRunIdV491(slotId = 'slot'): string {
  _expRunSeqV491 += 1;
  return `exp491:${slotId}:${nextDetUint32V4().toString(16)}:${_expRunSeqV491}`;
}

export function ensureSlotExpeditionRunV491(slot: any): {
  runId: string;
  clearsByKey: Record<string, number>;
} {
  if (!slot || typeof slot !== 'object') {
    return { runId: 'exp491:ephemeral', clearsByKey: {} };
  }
  if (typeof slot.expeditionRunIdV491 !== 'string' || !slot.expeditionRunIdV491.trim()) {
    slot.expeditionRunIdV491 = `exp491:legacy:${String(slot.slotId || 'slot_1')}:${String(slot.difficulty || 'normal')}`;
  }
  if (!slot.expeditionBossClearsInRunV491 || typeof slot.expeditionBossClearsInRunV491 !== 'object' || Array.isArray(slot.expeditionBossClearsInRunV491)) {
    slot.expeditionBossClearsInRunV491 = {};
  }
  return {
    runId: slot.expeditionRunIdV491,
    clearsByKey: slot.expeditionBossClearsInRunV491,
  };
}

export function startNewExpeditionDagRunV491(slot: any, difficultyArg?: string, explicitSeed?: number): string {
  const diff = normalizeWaypointDifficultyV42(difficultyArg ?? slot?.difficulty ?? 'normal');
  const seed = explicitSeed ?? (nextDetUint32V4() & 0x7fffffff);
  slot.dagNodes = generate15LayerDagV4(seed, diff);
  slot.currentNodeId = 'd0_camp';
  slot.expeditionStreak = 0;
  slot.waveTicks = 0;
  slot.waveStatusV46 = null;
  const runId = nextExpeditionRunIdV491(String(slot.slotId || 'slot_1'));
  slot.expeditionRunIdV491 = runId;
  slot.expeditionBossClearsInRunV491 = {};
  return runId;
}

export function resolveExpeditionBossKeyV491(params: {
  readonly runId: string;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly killedBossId?: string | null;
  readonly nodeId?: string;
}): string | null {
  const diff = normalizeWaypointDifficultyV42(params.difficulty);
  const wt = diff === 'hell' ? normalizeTormentTierV42(params.tormentTier) : 0;
  const bossIdentity = params.killedBossId || params.nodeId || '';
  if (!bossIdentity) return null;
  return `${params.runId}:${diff}:wt${wt}:${bossIdentity}`;
}

export function hasClearedExpeditionBossInRunV491(
  slot: any,
  input: { readonly sourceKind: string; readonly isBossWave: boolean; readonly difficulty: string; readonly tormentTier?: number; readonly killedBossId?: string | null; readonly expeditionNodeIdV491?: string },
): boolean {
  if (!slot || input.sourceKind !== 'expedition' || !input.isBossWave) return false;
  const { runId, clearsByKey } = ensureSlotExpeditionRunV491(slot);
  const key = resolveExpeditionBossKeyV491({
    runId,
    difficulty: input.difficulty,
    tormentTier: input.tormentTier,
    killedBossId: input.killedBossId,
    nodeId: input.expeditionNodeIdV491 ?? slot.currentNodeId,
  });
  return Boolean(key && Number(clearsByKey[key] || 0) >= 1);
}

export function markExpeditionBossClearedInRunV491(
  slot: any,
  params: {
    readonly runId?: string;
    readonly difficulty: string;
    readonly tormentTier?: number;
    readonly killedBossId?: string | null;
    readonly nodeId?: string;
  },
): number {
  if (!slot || typeof slot !== 'object') return 0;
  const ensured = ensureSlotExpeditionRunV491(slot);
  const activeRunId = params.runId || ensured.runId;
  const key = resolveExpeditionBossKeyV491({
    runId: activeRunId,
    difficulty: params.difficulty,
    tormentTier: params.tormentTier,
    killedBossId: params.killedBossId,
    nodeId: params.nodeId,
  });
  if (!key) return 0;
  const nextCount = Math.max(0, Math.floor(Number(ensured.clearsByKey[key] || 0))) + 1;
  ensured.clearsByKey[key] = nextCount;
  return nextCount;
}

export function isSlotOnExpeditionDepth15V491(slot: any): boolean {
  if (!slot || slot.battleTrackMode === 'waypoint') return false;
  const curId = String(slot.currentNodeId || '');
  if (/^d15(?:_|$)/i.test(curId)) return true;
  if (Array.isArray(slot.dagNodes)) {
    const node = slot.dagNodes.find((n: any) => n && n.nodeId === curId);
    if (node && Number(node.depth) === 15) return true;
  }
  return false;
}

export function isHellExpeditionD15SourceV491(
  slot: any,
  input: { readonly sourceKind: string; readonly difficulty: string; readonly killedBossId?: string | null; readonly expeditionDepthV491?: number },
): boolean {
  if (input.sourceKind !== 'expedition') return false;
  if (normalizeWaypointDifficultyV42(input.difficulty) !== 'hell') return false;
  if (input.expeditionDepthV491 !== undefined) return Number(input.expeditionDepthV491) === 15;
  if (input.killedBossId === 'boss_act5_baal') return true;
  return isSlotOnExpeditionDepth15V491(slot);
}

export function buildOnlineWaveInputFromCombatV42(params: {
  readonly sl: any; readonly curr: any; readonly combat: any; readonly zoneLevel: number;
  readonly dropLevel: number; readonly isTz: boolean; readonly playersCount: number; readonly rollByte: number;
}): SingleWaveSettlementInputV42 {
  const { sl, curr, combat } = params;
  const isWaypoint = Boolean(sl?.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint);
  const activeWave = combat?.activeWaveV42, spawned = combat?.activeSpawnedWaveV42;
  const enemies: readonly any[] = Array.isArray(combat?.enemies) ? combat.enemies : [];
  const waypointId = isWaypoint ? String(activeWave?.nodeId || curr?.waypointId || sl?.activeWaypointId || '') : undefined;
  const waveNumber = isWaypoint ? normalizeWaypointWaveNumberV42(activeWave?.waveNumber ?? combat?.waypointWaveNumber ?? sl?.waypointWaveNumber ?? 1) : 1;
  const cycleIndex = isWaypoint ? Math.max(1, Math.floor(Number(combat?.waypointCycleIndex ?? sl?.waypointCycleIndex ?? 1) || 1)) : 1;
  const killedEliteCount = enemies.filter((e) => e && e.isElite && !e.isBoss).length;
  const bossUnit = enemies.find((e) => e && e.isBoss);
  const killedBossCount = enemies.filter((e) => e && e.isBoss).length;
  const isFinalWave = isWaypoint ? waveNumber === WAYPOINT_WAVE_COUNT_V42 : curr?.type === 'boss';
  const isBossWave = isWaypoint ? killedBossCount > 0 : curr?.type === 'boss' || killedBossCount > 0;
  const killedNamedMiCatalogIds = isFinalWave
    ? enemies.map((e) => (e && typeof e.namedMiCatalogId === 'string' ? e.namedMiCatalogId : null)).filter((id): id is string => Boolean(id))
    : undefined;
  const oath = spawned?.oath ?? getActiveHellTormentOathV42(sl?.difficulty || 'normal', sl?.hellTormentTier ?? 0);
  return {
    sourceKind: isWaypoint ? 'waypoint' : 'expedition', ...(waypointId ? { waypointId } : {}),
    difficulty: sl?.difficulty || 'normal', tormentTier: oath.tier, heroLevel: Math.max(1, Math.floor(Number(sl?.level || 1))),
    zoneLevel: Math.max(1, Math.floor(params.zoneLevel)), dropLevel: Math.max(1, Math.floor(params.dropLevel)),
    isTz: params.isTz, waveNumber, cycleIndex, isFinalWave, isBossWave,
    playersCount: Math.max(1, Math.floor(params.playersCount || 1)), killedEliteCount, killedBossCount,
    killedBossId: bossUnit?.bossId ?? null, ...(killedNamedMiCatalogIds?.length ? { killedNamedMiCatalogIds } : {}),
    waypointXpMult: spawned?.waypointXpMult ?? curr?.xpMult, tormentXpMult: spawned?.tormentXpMult ?? oath.xpBonusMult,
    miDropMult: oath.miBonusMult, wsBonusMult: oath.wsBonusMult, isOnline: true,
    hasDotOrElemEnchantedElitePack: hasDotOrElemEnchantedEliteInWaveV46(enemies),
    ...(!isWaypoint && curr?.nodeId ? { expeditionNodeIdV491: String(curr.nodeId), expeditionDepthV491: Number(curr.depth || 0) } : {}),
    ...(isBossWave && !isWaypoint && hasClearedExpeditionBossInRunV491(sl, {
      sourceKind: 'expedition', isBossWave, difficulty: sl?.difficulty || 'normal',
      tormentTier: oath.tier, killedBossId: bossUnit?.bossId ?? null, expeditionNodeIdV491: curr?.nodeId,
    }) ? { isRepeatExpeditionBossV491: true } : {}),
    rollByte: params.rollByte,
  };
}
