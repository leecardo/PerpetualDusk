/** V4.2.0.11 · Special realm composition; reuses the regular unit materializer. */
import type { ElementV4, RngFourStreamsStateV4, Vec6, WaveLootContextV42 } from '../contracts/index.js';
import { getActMonsterTemplatesV42 } from './enemyAffixAndCurseRuntimeV42.js';
import { getRealmSpecByKindV42, type EndgameRealmKindV42, type MiniUberOrganBossV42 } from './waypointAndRealmCatalogV42.js';
import type { RealmPaymentKindV42 } from './paymentQuotesAndEmbersV42.js';
import { materializeWaveUnitsV42 } from './zoneEcologyAndRealmsV42.js';
import { getActiveHellTormentOathV42, type SpawnedWaveResultV42, type UnitBlueprintV42 } from './zoneEcologyTypesV42.js';

export interface RealmWaveInputV42 {
  readonly realmKind: EndgameRealmKindV42;
  readonly runId: string;
  readonly difficulty: 'normal' | 'nightmare' | 'hell';
  readonly tormentTier: 0 | 1 | 2 | 3;
  readonly waveNumber: number;
  readonly paymentKind: RealmPaymentKindV42;
  readonly targetOrganBoss: MiniUberOrganBossV42 | null;
  readonly streams: RngFourStreamsStateV4;
  readonly playersCount: number;
}

function realmBlueprintV42(kind: EndgameRealmKindV42, spriteKey: string, name: string, boss: boolean): UnitBlueprintV42 {
  const spec = getRealmSpecByKindV42(kind)!;
  const template = getActMonsterTemplatesV42(spec.decorAct)[0];
  return {
    template: { ...template, id: spriteKey, spriteKey, name, atkElem: boss ? 'fire' : 'phys' },
    identity: boss ? 'boss' : 'guard', name, spriteKey,
    isBoss: boss, isElite: false, isNamedMiElite: false, namedMiCatalogId: null,
    bossId: boss ? spriteKey : null, actBossId: null,
  };
}

function realmBlueprintsV42(input: RealmWaveInputV42): readonly UnitBlueprintV42[] {
  const kind = input.realmKind;
  const guard = () => realmBlueprintV42(kind, kind === 'wt3_pinnacle' ? 'mob_a4_oblivion_knight' : 'mob_a4_doom_knight', '秘境守卫', false);
  if (kind === 'secret_cow') {
    return Array.from({ length: 8 }, (_, i) => realmBlueprintV42(kind,
      input.waveNumber === 3 && i === 7 ? 'boss_cow_king' : 'mob_hell_cow',
      input.waveNumber === 3 && i === 7 ? '奶牛王' : '地狱奶牛', input.waveNumber === 3 && i === 7));
  }
  if (kind === 'mini_uber') {
    if (!input.targetOrganBoss) throw new Error('MINI_UBER_TARGET_REQUIRED');
    const t = input.targetOrganBoss;
    return [realmBlueprintV42(kind, t.spriteKey, t.bossName, true), guard(), guard()];
  }
  if (kind === 'uber_tristram') {
    return ['boss_act3_mephisto', 'boss_act5_baal', 'boss_act4_diablo'].map((key, i) =>
      realmBlueprintV42(kind, key, ['超级墨菲斯托', '超级巴尔', '超级迪亚波罗'][i], true));
  }
  if (kind === 'wt3_pinnacle') {
    return input.waveNumber === 1 ? [guard(), guard()] : [realmBlueprintV42(kind, 'boss_pinnacle_reaper', '绝望巅峰死神', true), guard(), guard()];
  }
  return [realmBlueprintV42(kind, 'boss_act4_diablo', '地表裂隙魔君', true)];
}

export function buildRealmLootContextV42(input: RealmWaveInputV42, firstUberVictory = false): WaveLootContextV42 {
  const spec = getRealmSpecByKindV42(input.realmKind)!;
  const final = input.waveNumber === spec.totalWaves;
  const paymentKind = input.paymentKind === 'world_event' ? undefined : input.paymentKind;
  return {
    sourceKind: 'realm', realmKind: input.realmKind, paymentKind,
    specialtyBias: spec.specialtyBias,
    ...(final ? { guaranteedRealmReward: {
      ...(input.realmKind === 'uber_tristram' ? { sunderMode: firstUberVictory ? 'choose_missing' as const : 'random_missing' as const, bonusStygianSigils: 1 } : {}),
      guaranteedNaturalT0: spec.guaranteedNaturalT0,
      guaranteedUniqueFacet: spec.guaranteedUniqueFacet,
      bonusEmbers: input.realmKind === 'wt3_pinnacle' ? (input.paymentKind === 'sigils' ? 5 : 0) : spec.guaranteedEmbersOnClear ?? 0,
    } } : {}),
  };
}

export function spawnRealmWaveV42(input: RealmWaveInputV42): SpawnedWaveResultV42 {
  const spec = getRealmSpecByKindV42(input.realmKind)!;
  if (!Number.isInteger(input.waveNumber) || input.waveNumber < 1 || input.waveNumber > spec.totalWaves) throw new Error('INVALID_REALM_WAVE');
  const oath = getActiveHellTormentOathV42(input.difficulty, input.tormentTier);
  const areaLevel = spec.levels[input.difficulty];
  const units = materializeWaveUnitsV42({
    blueprints: realmBlueprintsV42(input), sourceKind: 'realm', difficulty: input.difficulty,
    oath, areaLevel, playersCount: input.playersCount, noImmuneElements: [],
    waveSeq: input.waveNumber, streams: input.streams,
  });
  const uiEnemies = units.uiEnemies.map((u) => {
    let res: Vec6 = [...u.resistances];
    let affixes = u.affixIds;
    if (input.realmKind === 'secret_cow') {
      res = [25, 15, 15, 15, 15, 15];
      if (u.isBoss) affixes = ['lightning_enchanted'];
    }
    if (input.realmKind === 'uber_tristram' && u.spriteKey === 'boss_act3_mephisto') affixes = ['conviction_aura'];
    if (input.realmKind === 'world_dclone') res = [50, 85, 60, 85, 60, 50];
    if (input.realmKind === 'wt3_pinnacle' && u.isBoss) res = [50, 110, 110, 50, 50, 50];
    const elements: readonly ElementV4[] = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'];
    return { ...u, uid: `${input.runId}:${u.uid}`, id: `${input.runId}:${u.id}`,
      isUber: input.realmKind !== 'secret_cow', resistances: res, rawLightRes: res[3], affixes, affixIds: affixes,
      isUberMephisto: input.realmKind === 'uber_tristram' && u.spriteKey === 'boss_act3_mephisto',
      convictionStrip: input.realmKind === 'uber_tristram' && u.spriteKey === 'boss_act3_mephisto' ? 80 : undefined,
      resProfile: Object.fromEntries(elements.map((el, i) => [el, res[i]])) as Record<ElementV4, number>,
      immuneElements: elements.filter((_, i) => res[i] >= 100),
      regenPctPerSec: input.realmKind === 'wt3_pinnacle' && u.isBoss ? 2.8 : 0,
    };
  });
  const waveId = `${input.runId}:${input.waveNumber}`;
  return {
    waveMeta: { waveId, nodeId: input.realmKind, difficulty: input.difficulty, tormentTier: oath.tier,
      waveNumber: input.waveNumber, areaLevel, isTz: false, isFinalWave: input.waveNumber === spec.totalWaves,
      lootContextV42: buildRealmLootContextV42(input) },
    combatDisplay: { waveId, stageKey: spec.stageKey, units: uiEnemies.map((u) => ({
      id: u.id, monsterId: u.monsterId, spriteKey: u.spriteKey, isNamedMiElite: false, name: u.name,
    })) },
    uiEnemies, v4Enemies: units.v4Enemies.map((e, i) => ({ ...e, id: uiEnemies[i].id, resistances: uiEnemies[i].resistances })),
    oath, waveRole: 'realm', waypointXpMult: 1, tormentXpMult: oath.xpBonusMult,
    nextWaveNumber: input.waveNumber === spec.totalWaves ? 0 : input.waveNumber + 1, streams: units.streams,
  };
}

/** Caller supplies elapsed combat frames, never wall clock; poison/bleed halves regeneration. */
export function reaperMechanicsV42(frame: number, maxLife: number, suppressed: boolean): {
  readonly resistances: Vec6; readonly regen: number; readonly percentStrike: number;
} {
  const elements = [1, 2, 3, 4, 5];
  const phase = Math.floor(Math.max(0, frame) / 125) % elements.length;
  const resistances: [number, number, number, number, number, number] = [50, 50, 50, 50, 50, 50];
  resistances[elements[phase]] = 110;
  resistances[elements[(phase + 1) % elements.length]] = 110;
  return { resistances, regen: maxLife * 0.028 / 25 * (suppressed ? 0.5 : 1), percentStrike: 0.15 };
}
