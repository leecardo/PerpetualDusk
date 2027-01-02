/**
 * PerpetualDusk V4.2 (v4.2.0.6) · Regular Zone Ecology, 5-Wave Waypoint Loop,
 * Expedition Wave Spawner & Host Wave Synchronization (Pure Zero-DOM).
 * Special realm encounters (cow/mini-uber/uber/wt3 pinnacle/dclone) are added by v4.2.0.11.
 */

import {
  V4_ELEMENTS,
  type CombatDisplayV42,
  type ElementV4,
  type RngFourStreamsStateV4,
  type WaveLootContextV42,
  type WaveV42,
} from '../contracts/index.js';
import { drawUint32V4 } from '../foundation/rng.js';
import {
  buildWaypointLootContextBaseV42,
  getWaypointByIdV42,
  normalizeWaypointDifficultyV42,
  resolveWaypointLevelsV42,
  WAYPOINT_HUNT_ZONES_V42,
  WAYPOINT_WAVE_COUNT_V42,
  type WaypointActV42,
  type WaypointBossSpecV42,
  type WaypointCatalogEntryV42,
  type WaypointDifficultyV42,
  type WaypointNamedTargetV42,
} from './waypointAndRealmCatalogV42.js';
import {
  computeStressReferenceMonsterBaseAtkV46,
  ENEMY_AFFIX_DEFS_V42,
  getActMonsterTemplatesV42,
  getMonsterTemplateByIdV42,
  MONSTER_ROLE_META_V42,
  resolveMonsterResistancesV42,
  rollEliteAffixesV42,
  type EnemyAffixIdV42,
  type EnemyIdentityKindV42,
  type MonsterTemplateV42,
  type ThreatPressureConfigV46,
} from './enemyAffixAndCurseRuntimeV42.js';
import { applyWaveSpawnStatusTransitionV46 } from './enemyThreatLiveRuntimeV46.js';
import {
  expeditionBossHasEliteEscortV491,
  getExpeditionActBossTemplateV491,
  resolveExpeditionBossDamageScaleV491,
  resolveExpeditionBossHpScaleV491,
} from './expeditionBossAndRepeatV491.js';
import {
  ACT_BOSS_SPEC_V42,
  advanceWaypointWaveCycleV42,
  BOSS_RES_OVERRIDES_V42,
  calcMonsterAttackFramesV42,
  getActiveHellTormentOathV42,
  normalizeWaypointWaveNumberV42,
  WAYPOINT_WAVE_ROLES_V42,
  type ActiveTormentOathV42,
  type SpawnedSimEnemyV42,
  type SpawnedUiEnemyV42,
  type SpawnedWaveResultV42,
  type SpawnExpeditionWaveInputV42,
  type SpawnWaypointWaveInputV42,
  type UnitBlueprintV42,
} from './zoneEcologyTypesV42.js';

export * from './zoneEcologyTypesV42.js';

function resolveResidentPoolV42(wp: WaypointCatalogEntryV42): readonly MonsterTemplateV42[] {
  const templates = wp.monsterIds
    .map((id) => getMonsterTemplateByIdV42(id))
    .filter((m): m is MonsterTemplateV42 => m !== null);
  return templates.length > 0 ? templates : getActMonsterTemplatesV42(wp.act);
}

function drawFromPoolV42<T>(
  pool: readonly T[],
  streams: RngFourStreamsStateV4,
): { readonly item: T; readonly streams: RngFourStreamsStateV4 } {
  const draw = drawUint32V4(streams, 'encounterSpawn');
  return { item: pool[draw.value % pool.length], streams: draw.streams };
}

function makeNormalBlueprintV42(template: MonsterTemplateV42): UnitBlueprintV42 {
  return {
    template, identity: 'normal', name: template.name, spriteKey: template.spriteKey,
    isBoss: false, isElite: false, isNamedMiElite: false, namedMiCatalogId: null,
    bossId: null, actBossId: null,
  };
}

function makeEliteBlueprintV42(template: MonsterTemplateV42, namedTarget?: WaypointNamedTargetV42): UnitBlueprintV42 {
  return {
    template, identity: 'elite',
    name: namedTarget ? namedTarget.name : `★ 精英·${template.name}`,
    spriteKey: template.spriteKey, isBoss: false, isElite: true,
    isNamedMiElite: Boolean(namedTarget), namedMiCatalogId: namedTarget?.miCatalogId ?? null,
    bossId: null, actBossId: null,
  };
}

function makeBossBlueprintV42(
  boss: WaypointBossSpecV42,
  fallbackTemplate: MonsterTemplateV42,
  namedTarget?: WaypointNamedTargetV42,
): UnitBlueprintV42 {
  const identity: EnemyIdentityKindV42 = boss.kind === 'keywarden' ? 'key_boss' : 'boss';
  return {
    template: fallbackTemplate, identity, name: boss.name, spriteKey: boss.spriteKey,
    isBoss: true, isElite: false, isNamedMiElite: Boolean(namedTarget || boss.miCatalogId),
    namedMiCatalogId: namedTarget?.miCatalogId ?? boss.miCatalogId ?? null,
    bossId: boss.bossId, actBossId: boss.kind === 'act_boss' ? boss.bossId : null,
    bossBaseOverrides: BOSS_RES_OVERRIDES_V42[boss.bossId],
  };
}

function getWaypointWaveCountsV42(
  wp: WaypointCatalogEntryV42,
  waveNumber: 1 | 2 | 3 | 4,
  isWt3: boolean,
): { readonly totalCount: number; readonly eliteCount: number } {
  const basePack = wp.wavePackSize ?? 4;
  if (waveNumber === 1) return { totalCount: basePack, eliteCount: isWt3 ? 1 : 0 };
  if (waveNumber === 2) return { totalCount: Math.max(basePack, 4), eliteCount: 1 };
  if (waveNumber === 3) return { totalCount: Math.max(basePack + 2, 6), eliteCount: 1 };
  return { totalCount: Math.max(basePack, 4), eliteCount: isWt3 ? 2 : 1 };
}

function buildWaypointFinalWaveBlueprintsV42(
  wp: WaypointCatalogEntryV42,
  pool: readonly MonsterTemplateV42[],
): readonly UnitBlueprintV42[] {
  const out: UnitBlueprintV42[] = [];
  if (wp.boss) {
    const bossNamed = wp.namedTargets.find((t) => t.isBossTarget);
    const bossTpl = (bossNamed ? getMonsterTemplateByIdV42(bossNamed.monsterId) : null) ?? pool[0];
    out.push(makeBossBlueprintV42(wp.boss, bossTpl, bossNamed));
    const escortNamed = wp.namedTargets.filter((t) => !t.isBossTarget);
    for (const target of escortNamed) {
      out.push(makeEliteBlueprintV42(getMonsterTemplateByIdV42(target.monsterId) ?? pool[0], target));
    }
    const escortCount = Math.max(2, (wp.wavePackSize ?? 3) - 1);
    for (let i = escortNamed.length; i < escortCount; i++) out.push(makeNormalBlueprintV42(pool[i % pool.length]));
    return out;
  }
  if (wp.namedTargets.length > 0) {
    for (const target of wp.namedTargets) {
      const tpl = getMonsterTemplateByIdV42(target.monsterId) ?? pool[0];
      out.push(makeEliteBlueprintV42(tpl, target));
    }
    const targetTotal = Math.max(wp.wavePackSize ?? 4, wp.namedTargets.length + 2);
    for (let i = out.length; i < targetTotal; i++) out.push(makeNormalBlueprintV42(pool[i % pool.length]));
    return out;
  }
  out.push(makeEliteBlueprintV42(pool[0]));
  const throneTotal = Math.max(wp.wavePackSize ?? 5, pool.length + 2);
  for (let i = 1; i < throneTotal; i++) out.push(makeNormalBlueprintV42(pool[i % pool.length]));
  return out;
}

function buildWaypointWaveBlueprintsV42(
  wp: WaypointCatalogEntryV42,
  waveNumber: 1 | 2 | 3 | 4 | 5,
  isWt3: boolean,
  streams: RngFourStreamsStateV4,
): { readonly blueprints: readonly UnitBlueprintV42[]; readonly streams: RngFourStreamsStateV4 } {
  const pool = resolveResidentPoolV42(wp);
  if (waveNumber === 5) return { blueprints: buildWaypointFinalWaveBlueprintsV42(wp, pool), streams };
  const { totalCount, eliteCount } = getWaypointWaveCountsV42(wp, waveNumber, isWt3);
  const out: UnitBlueprintV42[] = [];
  let nextStreams = streams;
  for (let i = 0; i < totalCount; i++) {
    const picked = drawFromPoolV42(pool, nextStreams);
    nextStreams = picked.streams;
    out.push(i >= totalCount - eliteCount ? makeEliteBlueprintV42(picked.item) : makeNormalBlueprintV42(picked.item));
  }
  return { blueprints: out, streams: nextStreams };
}

function buildSingleWaveUnitV42(params: {
  readonly bp: UnitBlueprintV42;
  readonly index: number;
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly difficulty: WaypointDifficultyV42;
  readonly oath: ActiveTormentOathV42;
  readonly mlvl: number;
  readonly baseHp: number;
  readonly baseAtk: number;
  readonly noImmuneElements: readonly ElementV4[];
  readonly waveSeq: number;
  readonly streams: RngFourStreamsStateV4;
  readonly enableReworkedAffixesV46?: boolean;
}): {
  readonly uiEnemy: SpawnedUiEnemyV42;
  readonly v4Enemy: SpawnedSimEnemyV42;
  readonly streams: RngFourStreamsStateV4;
} {
  const { bp, index: i } = params;
  const tpl = bp.template;
  let nextStreams = params.streams;
  let affixIds: readonly EnemyAffixIdV42[] = Object.freeze([]);
  if (bp.isElite) {
    const rolled = rollEliteAffixesV42(nextStreams, params.difficulty, params.oath.tier, [], {
      identity: bp.identity,
      enableReworkedAffixesV46: params.enableReworkedAffixesV46,
    });
    affixIds = rolled.affixIds;
    nextStreams = rolled.streams;
  }

  const resOut = resolveMonsterResistancesV42({
    resDelta: tpl.resDelta, difficulty: params.difficulty, tormentTier: params.oath.tier,
    sourceKind: params.sourceKind, identity: bp.identity,
    noImmuneElements: params.noImmuneElements, affixIds,
    bossBaseOverrides: bp.bossBaseOverrides, streams: nextStreams,
  });
  if (resOut.streams) nextStreams = resOut.streams;

  let affixPhysMult = 1;
  let affixSpeedMult = 1;
  for (const id of affixIds) {
    const def = ENEMY_AFFIX_DEFS_V42[id];
    if (!def || id === 'fanaticism_aura') continue;
    affixPhysMult *= def.physMult;
    affixSpeedMult *= def.speed;
  }

  const isExpBoss = params.sourceKind === 'expedition' && bp.isBoss;
  const waypointHpScale = params.sourceKind === 'waypoint'
    ? tpl.hpM * (params.difficulty === 'hell' ? 1.56 : 1)
    : isExpBoss ? resolveExpeditionBossHpScaleV491(tpl.hpM, params.difficulty) : 1;
  const hp = Math.max(1, Math.round(params.baseHp * waypointHpScale * (bp.isBoss ? 3.2 : bp.isElite ? 1.75 : 1.0)));
  const baseFrames = bp.isBoss ? Math.min(tpl.baseF, 20) : tpl.baseF;
  const legacyFrames = bp.isBoss ? 24 : bp.isElite ? 26 : 29 + (i % 3) * 2;
  const heroTargetChance = tpl.snipeProb ? 1 - 0.72 * (1 - tpl.snipeProb) : 0.28;
  // Normalize campaign cadence/targeting; expedition Act Bosses use explicit per-difficulty sniper budget.
  const campaignDamageScale = params.sourceKind === 'expedition'
    ? (isExpBoss
      ? resolveExpeditionBossDamageScaleV491(baseFrames, legacyFrames, params.difficulty)
      : baseFrames / legacyFrames * 0.28 / heroTargetChance * 0.8)
    : 1;
  const atk = Math.max(1, Math.round(params.baseAtk * tpl.dmgM * (bp.isBoss ? 1.65 : bp.isElite ? 1.25 : 1.0) * affixPhysMult * campaignDamageScale));
  const totalF = calcMonsterAttackFramesV42(baseFrames, params.oath.speedBonus, affixSpeedMult);
  const uid = `mob_w${params.waveSeq}_${i}`;
  const lvl = bp.isBoss ? params.mlvl + 2 : bp.isElite ? params.mlvl + 1 : params.mlvl;
  const roleOffset = bp.isBoss ? 0 : (MONSTER_ROLE_META_V42[tpl.role]?.stageXOffset ?? 0);

  const uiEnemy: SpawnedUiEnemyV42 = {
    uid, id: uid, monsterId: tpl.id, name: bp.name, lvl, hp, maxHp: hp,
    isBoss: bp.isBoss, isElite: bp.isElite, isNamedMiElite: bp.isNamedMiElite,
    namedMiCatalogId: bp.namedMiCatalogId, isUber: false, identity: bp.identity,
    actBossId: bp.actBossId, bossId: bp.bossId, spriteKey: bp.spriteKey,
    combatRole: tpl.role, attackElement: tpl.atkElem, atkLabel: tpl.atkLabel,
    rawLightRes: resOut.resistances[3], resistances: resOut.resistances,
    resProfile: resOut.resProfile, immuneElements: resOut.immuneElements,
    affixes: affixIds, affixIds, regenPctPerSec: params.oath.regenPctPerSec,
    dotKind: tpl.dotKind, altDotKind: tpl.altDotKind, dotChance: tpl.dotChance,
    cursePool: tpl.cursePool, curseChance: tpl.curseChance, electricThorns: tpl.electricThorns,
    manaBurnPct: tpl.manaBurnPct, bypassDef: tpl.bypassDef, pierceAllies: tpl.pierceAllies,
    snipeProb: tpl.snipeProb, projStyle: tpl.projStyle, projColor: tpl.projColor,
    lowerResistTicks: 0, poisonDotTicks: 0, bleedDotTicks: 0,
    elapsed: (i * 3) % totalF, totalF, atkDmg: atk, _hitFlashFrames: 0,
  };
  const v4Enemy: SpawnedSimEnemyV42 = {
    id: uid, x: Number((3.3 + i * 0.45 + roleOffset).toFixed(2)), y: i % 3,
    life: hp, maxLife: hp, isEliteOrBoss: bp.isBoss || bp.isElite,
    resistances: resOut.resistances, ailments: [], attackDamage: atk,
    attackIntervalFrames: totalF, deathSettled: false,
  };
  return { uiEnemy, v4Enemy, streams: nextStreams };
}

export function materializeWaveUnitsV42(params: {
  readonly blueprints: readonly UnitBlueprintV42[];
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly difficulty: WaypointDifficultyV42;
  readonly oath: ActiveTormentOathV42;
  readonly areaLevel: number;
  readonly playersCount: number;
  readonly noImmuneElements: readonly ElementV4[];
  readonly waveSeq: number;
  readonly streams: RngFourStreamsStateV4;
  readonly threatPressureV46?: Partial<ThreatPressureConfigV46>;
}): {
  readonly uiEnemies: readonly SpawnedUiEnemyV42[];
  readonly v4Enemies: readonly SpawnedSimEnemyV42[];
  readonly streams: RngFourStreamsStateV4;
} {
  const pp = Math.max(1, Math.floor(Number(params.playersCount) || 1));
  const mlvl = Math.max(1, Math.floor(params.areaLevel));
  const baseHp = (38 + mlvl * 22 + Math.pow(mlvl, 1.52) * 3.6) * (1 + (pp - 1) * 0.45) * params.oath.hpMult;
  const baseAtk = params.threatPressureV46?.useStressReferenceAtkCurve
    ? computeStressReferenceMonsterBaseAtkV46(mlvl, params.difficulty, params.oath.tier, pp)
    : Math.max(2, (2 + mlvl * 1.25 + Math.pow(mlvl, 1.18) * 0.35) * params.oath.dmgMult);

  const uiEnemies: SpawnedUiEnemyV42[] = [];
  const v4Enemies: SpawnedSimEnemyV42[] = [];
  let nextStreams = params.streams;
  for (let i = 0; i < params.blueprints.length; i++) {
    const unit = buildSingleWaveUnitV42({
      bp: params.blueprints[i], index: i, sourceKind: params.sourceKind,
      difficulty: params.difficulty, oath: params.oath, mlvl, baseHp, baseAtk,
      noImmuneElements: params.noImmuneElements, waveSeq: params.waveSeq, streams: nextStreams,
      enableReworkedAffixesV46: params.threatPressureV46?.enableReworkedAffixes,
    });
    uiEnemies.push(unit.uiEnemy);
    v4Enemies.push(unit.v4Enemy);
    nextStreams = unit.streams;
  }
  return { uiEnemies: Object.freeze(uiEnemies), v4Enemies: Object.freeze(v4Enemies), streams: nextStreams };
}

function buildCombatDisplayV42(
  waveId: string,
  stageKey: string,
  uiEnemies: readonly SpawnedUiEnemyV42[],
): CombatDisplayV42 {
  return Object.freeze({
    waveId, stageKey,
    units: Object.freeze(uiEnemies.map((u) => Object.freeze({
      id: u.id, monsterId: u.monsterId, spriteKey: u.spriteKey,
      isNamedMiElite: u.isNamedMiElite, name: u.name,
    }))),
  });
}

export function spawnWaypointWaveV42(input: SpawnWaypointWaveInputV42): SpawnedWaveResultV42 {
  const wp = getWaypointByIdV42(input.waypointId) ?? WAYPOINT_HUNT_ZONES_V42[0];
  const difficulty = normalizeWaypointDifficultyV42(input.difficulty);
  const oath = getActiveHellTormentOathV42(difficulty, input.tormentTier ?? 0);
  const waveNumber = normalizeWaypointWaveNumberV42(input.waveNumber);
  const cycleIndex = Math.max(1, Math.floor(Number(input.cycleIndex) || 1));
  const levels = resolveWaypointLevelsV42({
    waypointId: wp.waypointId, difficulty, tormentTier: oath.tier,
    heroLevel: input.heroLevel, tzUnlocked: Boolean(input.tzUnlocked), activeTerrorAct: input.activeTerrorAct,
  });

  const { blueprints, streams: bpStreams } = buildWaypointWaveBlueprintsV42(wp, waveNumber, oath.doubleElite, input.streams);
  const waveSeq = Math.max(1, Math.floor(Number(input.waveSeq) || ((cycleIndex - 1) * 5 + waveNumber)));
  const materialized = materializeWaveUnitsV42({
    blueprints, sourceKind: 'waypoint', difficulty, oath, areaLevel: levels.effectiveLevel,
    playersCount: input.playersCount ?? 1, noImmuneElements: wp.noImmuneElements, waveSeq, streams: bpStreams,
    threatPressureV46: input.threatPressureV46,
  });

  const isFinalWave = waveNumber === WAYPOINT_WAVE_COUNT_V42;
  const waveId = `${wp.waypointId}:${cycleIndex}:${waveNumber}`;
  const lootContextV42 = buildWaypointLootContextBaseV42({
    waypointId: wp.waypointId, difficulty, effectiveAreaLevel: levels.effectiveLevel,
    isFinalWave, tormentTier: oath.tier, miDropMult: oath.miBonusMult, wsBonusMult: oath.wsBonusMult,
  });
  const waveMeta: WaveV42 = Object.freeze({
    waveId, nodeId: wp.waypointId, difficulty, tormentTier: oath.tier,
    waveNumber, areaLevel: levels.effectiveLevel, isTz: levels.isTz, isFinalWave, lootContextV42,
  });
  const { nextWaveNumber } = advanceWaypointWaveCycleV42(waveNumber, cycleIndex);

  return {
    waveMeta, combatDisplay: buildCombatDisplayV42(waveId, wp.stageKey, materialized.uiEnemies),
    uiEnemies: materialized.uiEnemies, v4Enemies: materialized.v4Enemies, oath,
    waveRole: WAYPOINT_WAVE_ROLES_V42[waveNumber - 1],
    waypointXpMult: wp.xpMult, tormentXpMult: oath.xpBonusMult, nextWaveNumber, streams: materialized.streams,
  };
}

export function spawnExpeditionWaveV42(input: SpawnExpeditionWaveInputV42): SpawnedWaveResultV42 {
  const act = Math.max(1, Math.min(5, Math.floor(Number(input.act) || 1))) as WaypointActV42;
  const difficulty = normalizeWaypointDifficultyV42(input.difficulty);
  const oath = getActiveHellTormentOathV42(difficulty, input.tormentTier ?? 0);
  const pool = getActMonsterTemplatesV42(act);
  let nextStreams = input.streams;
  const blueprints: UnitBlueprintV42[] = [];

  if (input.isBossNode) {
    blueprints.push(makeBossBlueprintV42(ACT_BOSS_SPEC_V42[act], getExpeditionActBossTemplateV491(act)));
    const hasEliteEscort = expeditionBossHasEliteEscortV491(difficulty);
    for (let i = 0; i < 2; i++) {
      const picked = drawFromPoolV42(pool, nextStreams);
      nextStreams = picked.streams;
      blueprints.push(i === 0 && hasEliteEscort ? makeEliteBlueprintV42(picked.item) : makeNormalBlueprintV42(picked.item));
    }
  } else {
    const totalCount = 4;
    const eliteCount = oath.doubleElite ? 2 : 1;
    for (let i = 0; i < totalCount; i++) {
      const picked = drawFromPoolV42(pool, nextStreams);
      nextStreams = picked.streams;
      blueprints.push(i >= totalCount - eliteCount ? makeEliteBlueprintV42(picked.item) : makeNormalBlueprintV42(picked.item));
    }
  }

  const waveSeq = Math.max(1, Math.floor(Number(input.waveSeq) || 1));
  const areaLevel = Math.max(1, Math.floor(Number(input.areaLevel) || 1));
  const materialized = materializeWaveUnitsV42({
    blueprints, sourceKind: 'expedition', difficulty, oath, areaLevel,
    playersCount: input.playersCount ?? 1, noImmuneElements: Object.freeze([]), waveSeq, streams: nextStreams,
    threatPressureV46: input.threatPressureV46,
  });

  const nodeId = input.nodeId || `d${Math.max(1, Math.floor(Number(input.depth) || 1))}`;
  const waveId = `exp:${nodeId}:${waveSeq}`;
  const lootContextV42: WaveLootContextV42 = Object.freeze({
    sourceKind: 'expedition', ...(oath.tier > 0 ? { tormentTier: oath.tier } : {}), miDropMult: oath.miBonusMult, wsBonusMult: oath.wsBonusMult,
  });
  const waveMeta: WaveV42 = Object.freeze({
    waveId, nodeId, difficulty, tormentTier: oath.tier,
    waveNumber: 1, areaLevel, isTz: Boolean(input.isTz), isFinalWave: input.isBossNode, lootContextV42,
  });

  return {
    waveMeta, combatDisplay: buildCombatDisplayV42(waveId, String(act), materialized.uiEnemies),
    uiEnemies: materialized.uiEnemies, v4Enemies: materialized.v4Enemies, oath,
    waveRole: input.isBossNode ? 'expedition_boss' : 'expedition_combat',
    waypointXpMult: 1, tormentXpMult: oath.xpBonusMult, nextWaveNumber: 1, streams: materialized.streams,
  };
}

export function applySpawnedWaveToCombatHostV42(
  combat: any,
  world: any,
  spawned: SpawnedWaveResultV42,
): void {
  if (combat) {
    const prevWave = combat.activeWaveV42;
    combat.enemies = spawned.uiEnemies.map((u) => ({ ...u }));
    combat.activeWaveV42 = spawned.waveMeta;
    combat.activeDisplayV42 = spawned.combatDisplay;
    applyWaveSpawnStatusTransitionV46(combat, prevWave, spawned.waveMeta);
  }
  if (world) {
    world.enemies = spawned.v4Enemies.map((e) => ({ ...e, ailments: [...e.ailments] }));
    if (world.rng) world.rng = spawned.streams;
  }
}

export { V4_ELEMENTS, WAYPOINT_WAVE_COUNT_V42 };
