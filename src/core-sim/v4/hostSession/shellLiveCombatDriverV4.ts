/** PerpetualDusk V4.4 · Pure Zero-DOM Live Combat, Wave, Loot & Telemetry Driver */

import {
  getActiveMasteryKit,
  getHeroAggregatedStats,
  getMercAggregatedStats,
} from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import { getUiHooks, pushLog, renderAll, SoundFx, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { drawUint32V4 } from '../foundation/rng.js';
import { creditWaveXpV4 } from './waveProgressionV4.js';
import {
  applySkillHitResourceTransitionV4,
  decayClassBuffTimersV4,
} from './shellClassCombatLoopsV4.js';
import { AutoCruiseCore, ItemProcRuntime, Stage7Runtime } from './shellStage7And8FacadeV4.js';
import {
  BAG_CAPACITY_V41,
  getAlignedV41SessionV4,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  resolveEffectiveZoneAndDropLevelsV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import {
  applyBloodManaOnHeroSpendV42,
  applyHeroMeleeElectricThornsV42,
  stepEnemyCounterAndPotionsV4,
  updateLiveDpsWindowV4,
} from './shellLiveDefenseAndPotionsV4.js';
import {
  applySpawnedWaveToCombatHostV42,
  calcHeroEffectiveLeechHealV42,
  normalizeWaypointWaveNumberV42,
  spawnExpeditionWaveV42,
  spawnWaypointWaveV42,
  WAYPOINT_WAVE_COUNT_V42,
} from './zoneEcologyAndRealmsV42.js';
import {
  buildOnlineWaveInputFromCombatV42,
  planSingleWaveSettlementV42,
} from './onlineWaveSettlementV42.js';
import {
  dispatchOnlineWaveSettlementV42,
  recordActUnlockOnBossClearV42,
} from './onlineWaveDispatchV42.js';
import { captureWaveProgressV45 } from './onlineWaveProgressV45.js';
import type { IndependentEffectsV4 } from '../runtime/frameCombatResolution.js';
import { V4_ELEMENTS } from '../contracts/elements.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../runtime/frameCombatResolution.js';
import { settleEnemyDeathV4 } from '../runtime/frameStepper.js';
import { exportTriggerTelemetryV4 } from '../runtime/triggerEngine.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { reviveMercenaryV4, stepMercRevivalV4 } from './shellMercRescueV4.js';
import { stepCommittedActionV4 } from './shellCommittedActionV4.js';
import { hasLiveRealmV42, prepareLiveRealmTickV42, commitLiveRealmTickV42, restoreLiveRealmV42 } from './realmLiveRuntimeV42.js';
import { offlineRuntimeBlockedV42 } from './offlineLiveRuntimeV42.js';
import { recordOnlineSimulatedFrameHostV44, recordOnlineWaveClearHostV44 } from './liveSessionTelemetryHostV44.js';
import { projectAuthoritativeWorldHeroToHostV44, refreshWaveStartWardShieldV44 } from './v4WorldHeroSyncV43.js';

export function monsterResistancesV4(difficulty: string, affinity: number, elite: boolean) {
  const base = difficulty === 'hell' ? 45 : difficulty === 'nightmare' ? 22 : 8;
  return V4_ELEMENTS.map((_, i) => base + (elite ? 15 : 0) +
    (i === affinity ? (difficulty === 'hell' ? 45 : 15) : i === (affinity + 3) % 6 ? -8 : 0));
}

const MELEE_ACTION_BASES_V42 = new Set<string>(['W', 'B', 'K', 'C']);

let _campMusterTicks = 0;
let _waveSeq = 0;

function isSafeCampNode(sl: any, curr: any): boolean {
  if (!curr) return true;
  if (sl?.battleTrackMode === 'waypoint') return false;
  return (curr.depth || 0) === 0 || curr.type === 'camp';
}

function syncLiveHeroStatsV44(sess: V4LiveRuntimeSession, sl: any): any {
  sess.syncLoadoutToLiveWorld();
  const st = getHeroAggregatedStats();
  projectAuthoritativeWorldHeroToHostV44(sess.getLiveWorld(), st, sl?.difficulty);
  return st;
}

function syncVitalsCapsFromGear(c: any, heroSt: any, mercSt: any, fullHeal: boolean): void {
  const nextHeroMax = Math.max(60, Math.round(heroSt.maxHp || 140));
  const nextManaMax = Math.max(30, Math.round(heroSt.maxMana || 80));
  const nextMercMax = Math.max(120, Math.round(mercSt.maxHp || 420));
  c.hero.maxHp = nextHeroMax;
  c.hero.maxMana = nextManaMax;
  c.merc.maxHp = nextMercMax;
  if (fullHeal) {
    c.hero.hp = nextHeroMax;
    c.hero.mana = nextManaMax;
    if (!c.merc.buybackPending) {
      reviveMercenaryV4(c.merc);
      c.merc.hp = nextMercMax;
    }
  } else {
    c.hero.hp = Math.min(nextHeroMax, Math.max(0, c.hero.hp ?? nextHeroMax));
    c.hero.mana = Math.min(nextManaMax, Math.max(0, c.hero.mana ?? nextManaMax));
    if (c.merc.hp > 0) c.merc.hp = Math.min(nextMercMax, Math.round(c.merc.hp));
  }
  c.hero.mp = c.hero.mana;
  c.hero.maxMp = c.hero.maxMana;
}

export function spawnZoneWaveV4(chronicle: any, sess: V4LiveRuntimeSession): void {
  const c = Game.combat;
  if (!c || !chronicle?.hasActiveCharacter?.()) return;
  c._awaitingWaveClearSettle = false;
  if (hasLiveRealmV42()) { restoreLiveRealmV42(); return; }
  if (offlineRuntimeBlockedV42()) return;
  projectV41LoadoutToHostGameV4();
  const sl = chronicle.getActiveSlot();
  const curr = chronicle.getCurrentDagNode();
  const heroSt = syncLiveHeroStatsV44(sess, sl);
  const mercSt = getMercAggregatedStats();

  if (isSafeCampNode(sl, curr)) {
    syncVitalsCapsFromGear(c, heroSt, mercSt, true);
    syncHeroVitals(c, sess.getLiveWorld());
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    c.enemies = [];
    c.waypointWaveNumber = 1;
    c.activeWaveV42 = null;
    c.activeDisplayV42 = null;
    c.activeSpawnedWaveV42 = null;
    c.hero.state = 'idle';
    c.hero.skillName = '营地整备';
    c.hero.elapsed = 0;
    c.recentDmgWindow = [];
    c.liveTotalDps = 0;
    c.liveHeroDps = 0;
    c.liveMercDps = 0;
    _campMusterTicks = 0;
    return;
  }

  const w = sess.getLiveWorld();
  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  refreshWaveStartWardShieldV44(w, c);
  syncHeroVitals(c, w);
  _waveSeq += 1;
  const isWaypoint = Boolean(sl?.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint);
  if (isWaypoint) {
    const wpId = String(curr?.waypointId || sl?.activeWaypointId || 'wp_a1_crypt');
    const waveNumber = normalizeWaypointWaveNumberV42(sl?.waypointWaveNumber ?? 1);
    const cycleIndex = Math.max(1, Math.floor(Number(sl?.waypointCycleIndex || 1)));
    const spawned = spawnWaypointWaveV42({
      waypointId: wpId,
      difficulty: sl?.difficulty || 'normal',
      tormentTier: sl?.hellTormentTier ?? 0,
      heroLevel: sl?.level ?? 1,
      waveNumber,
      cycleIndex,
      playersCount: Game.playersCount || 1,
      tzUnlocked: Boolean(chronicle?.isTerrorZoneUnlockedForSlot?.(sl)),
      activeTerrorAct: chronicle?.activeTerrorAct,
      streams: w.rng,
      waveSeq: _waveSeq,
    });
    applySpawnedWaveToCombatHostV42(c, w, spawned);
    c.waypointWaveNumber = spawned.waveMeta.waveNumber;
    c.waypointCycleIndex = cycleIndex;
    c.activeSpawnedWaveV42 = spawned;
    sl.waveTicks = 0;
  } else {
    const { zoneLvl, isTz } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, curr);
    const act = Math.max(1, Math.min(5, Number(curr?.act || Math.ceil((curr?.depth || 1) / 3) || 1)));
    const spawned = spawnExpeditionWaveV42({
      act,
      depth: Number(curr?.depth || 1),
      areaLevel: zoneLvl,
      nodeId: curr?.nodeId,
      isBossNode: curr?.type === 'boss',
      difficulty: sl?.difficulty || 'normal',
      tormentTier: sl?.hellTormentTier ?? 0,
      playersCount: Game.playersCount || 1,
      isTz,
      streams: w.rng,
      waveSeq: _waveSeq,
    });
    applySpawnedWaveToCombatHostV42(c, w, spawned);
    c.waypointWaveNumber = 1;
    c.activeSpawnedWaveV42 = spawned;
  }
  sl.waveTicks = 0;
  Stage7Runtime.heroAmplifyTicks = 0;
  Stage7Runtime.arcaneWardTicks = 0;
}

function handleWaveClearedAndCruise(chronicle: any, sess: V4LiveRuntimeSession, sl: any, curr: any): void {
  const before = captureWaveProgressV45(sl);
  recordOnlineWaveClearHostV44(chronicle, sl, curr);
  const { zoneLvl: mlvl, dropLvl, isTz } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, curr);
  const rollDraw = drawUint32V4(sess.getLiveWorld().rng, 'lootAndForge');
  sess.getLiveWorld().rng = rollDraw.streams;
  const rollByte = rollDraw.value % 100;
  const waveInput = buildOnlineWaveInputFromCombatV42({
    sl, curr, combat: Game.combat, zoneLevel: mlvl, dropLevel: dropLvl,
    isTz, playersCount: Game.playersCount || 1, rollByte,
  });
  const plan = planSingleWaveSettlementV42(waveInput);

  const leveledUp = creditWaveXpV4(sl, plan.xpGain);
  if (leveledUp) {
    sess.advanceLiveLevel(sl.level);
    syncVitalsCapsFromGear(Game.combat, getHeroAggregatedStats(), getMercAggregatedStats(), true);
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    SoundFx.levelUpChime();
    pushLog(`★ 等级提升！${sl.heroName} 晋升至 Lv.${sl.level}（+5 属性点 / +1 技能点，生命法力全满）！`, 'q-unique font-bold');
  }
  recordActUnlockOnBossClearV42(sl, curr, waveInput.isBossWave);

  if (waveInput.sourceKind === 'waypoint') {
    sl.waypointWaveNumber = plan.nextWaypointWaveNumber;
    sl.waypointCycleIndex = plan.nextWaypointCycleIndex;
    AutoCruiseCore.wavesClearedInCurrentNode = waveInput.isFinalWave ? 0 : waveInput.waveNumber;
    pushLog(
      `⚔ 清剿【${curr?.name || '古路点'}】第 ${waveInput.waveNumber}/${WAYPOINT_WAVE_COUNT_V42} 波敌群，经验 +${plan.xpGain}。`,
      'text-emerald-300',
    );
  } else {
    AutoCruiseCore.wavesClearedInCurrentNode = (AutoCruiseCore.wavesClearedInCurrentNode || 0) + 1;
    const minWaves = AutoCruiseCore.getCurrentNodeMinWaves(curr);
    pushLog(`⚔ 清剿【${curr?.name || '荒野'}】第 ${AutoCruiseCore.wavesClearedInCurrentNode}/${minWaves} 波敌群，经验 +${plan.xpGain}。`, 'text-emerald-300');
    advanceExpeditionNodeIfCleared(chronicle, sl, curr, minWaves);
  }

  dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan, () => {
    const role = getRegisteredV41SessionForHostV4()?.getSession();
    if (role && (role.build.level !== sl.level || curr?.depth === 15)) void syncV41HeroProgressionFromHostSlotV4(sl);
    if (Game.paused) return;
    const cNow = Game.combat;
    if (!Array.isArray(cNow?.enemies) || !cNow.enemies.some((e: any) => e && e.hp > 0)) {
      spawnZoneWaveV4(chronicle, sess);
      StageBridge.paintBattleCanvasNow?.(0);
    }
  }, true, before);
  const activeV41 = getRegisteredV41SessionForHostV4();
  if (!Game.paused && activeV41 && !isEquipmentStorageFullV41(activeV41.getSession())) {
    spawnZoneWaveV4(chronicle, sess);
  }
  if (leveledUp || curr?.depth === 15 || Game.activeTab !== 'battle') {
    renderAll();
  } else {
    getUiHooks().renderHud();
    getUiHooks().renderExpeditionAndSlotsUI();
    getUiHooks().renderBattleDynamic();
    getUiHooks().renderCombatLogs();
    if (!StageBridge.isVsyncActivelyDriving?.()) StageBridge.paintBattleCanvasNow?.(0);
  }
}

function advanceExpeditionNodeIfCleared(chronicle: any, sl: any, curr: any, minWaves: number): void {
  if (AutoCruiseCore.wavesClearedInCurrentNode < minWaves) return;
  curr.cleared = true;
  sl.expeditionStreak = (sl.expeditionStreak || 0) + 1;
  if (curr.depth === 15) {
    const curDiff = sl.difficulty || 'normal';
    if (!Array.isArray(sl.clearedDifficulties)) sl.clearedDifficulties = [];
    if (!sl.clearedDifficulties.includes(curDiff)) sl.clearedDifficulties.push(curDiff);
    const nextDiff = curDiff === 'normal' ? 'nightmare' : curDiff === 'nightmare' ? 'hell' : null;
    if (nextDiff && Array.isArray(sl.unlockedDifficulties) && !sl.unlockedDifficulties.includes(nextDiff)) {
      sl.unlockedDifficulties.push(nextDiff);
    }
    pushLog(`🏆 击败终章守关魔神【${curr.name}】！已解锁下一难度与圣物匣扩容！`, 'q-unique font-bold');
  }
  const nextIds: string[] = Array.isArray(curr.nextNodeIds) ? curr.nextNodeIds : [];
  const activeV41 = getRegisteredV41SessionForHostV4();
  const curBagLen = activeV41 ? activeV41.getSession().inventory.length : Game.bag.length;
  const bagCap = activeV41 ? BAG_CAPACITY_V41 : (typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48);
  const canAutoStep =
    AutoCruiseCore.cruiseMode !== 'manual' &&
    curBagLen < bagCap &&
    nextIds.length > 0 &&
    (nextIds.length === 1 || AutoCruiseCore.cruiseMode === 'full_auto' || AutoCruiseCore.cruiseMode === 'elite_snipe');
  if (canAutoStep) {
    sl.currentNodeId = nextIds[0];
    AutoCruiseCore.wavesClearedInCurrentNode = 0;
    chronicle.syncDagToLegacyMapNodes();
    const nextNode = chronicle.getCurrentDagNode();
    pushLog(`🧭 自动推进至 D${nextNode?.depth}【${nextNode?.name}】(Lv.${nextNode?.lvl})`, 'text-amber-200 font-semibold');
  }
}

export function applyHeroHitSustainV4(
  c: any,
  heroSt: any,
  brFeel: any,
  hitCount: number,
  heroDmgSum: number,
  sl?: any,
  baseKind?: string,
): void {
  if (heroDmgSum <= 0) return;
  const isSpell = baseKind === 'S';
  const atkLeech = isSpell ? 0 : Math.max(0, Number(heroSt.life_leech_pct || 0) + (brFeel?.leechBonusPct ?? 0));
  const lifeLeech = atkLeech + Math.max(0, Number(heroSt.spell_vamp_pct || 0));
  const loh = isSpell ? 0 : Math.max(0, Number(heroSt.v41_life_on_hit || 0));
  if (lifeLeech > 0 || loh > 0) {
    const heal = calcHeroEffectiveLeechHealV42({
      damageDealt: heroDmgSum,
      lifeLeechPct: lifeLeech,
      lifeOnHit: loh,
      hitCount: Math.max(1, hitCount),
      difficulty: sl?.difficulty || 'normal',
      tormentTier: sl?.hellTormentTier ?? 0,
      healEfficiencyMult: c.heroStatusModifiersV42?.healEfficiencyMult ?? 1,
    });
    c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + heal);
  }
  const manaLeech = isSpell ? 0 : Math.max(0, Number(heroSt.mana_leech_pct || 0));
  if (manaLeech > 0) {
    c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + heroDmgSum * (manaLeech / 100) * 0.22);
    c.hero.mp = c.hero.mana;
  }
}

function projectHeroHits(c: any, sl: any, heroSt: any, brFeel: any, world: ReturnType<V4LiveRuntimeSession['getLiveWorld']>, effects?: IndependentEffectsV4): number {
  let total = 0;
  for (const enemy of world.enemies) {
    const host = c.enemies.find((e: { id: string }) => e.id === enemy.id);
    if (!host) continue;
    const damage = host.hp - enemy.life;
    if (damage > 0) { host._hitFlashFrames = 4; total += damage; }
    host.hp = enemy.life;
  }
  for (const hit of effects?.hits ?? []) {
    if (c.hero.hp > 0 && hit.source === 'action' && hit.damage > 0 && !hit.kernelSustainApplied) {
      applyHeroHitSustainV4(c, heroSt, brFeel, 1, hit.damage, sl, hit.baseKind);
    }
  }
  return total;
}

function stepHeroAndMercOffense(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[], independentDamage: number, cast: ReturnType<typeof stepCommittedActionV4>): void {
  const { decision, targetId, cap, doctrine } = cast;
  const { brFeel } = cast;

  const manaPerTick = Math.max(0.35, Number(heroSt.v41_mana_regen_per_sec || c.hero.maxMana * 0.3) / 25);
  const lifePerTick = Math.max(0, Number(heroSt.v41_life_regen_per_sec || 0) / 25);
  c.hero.mana = Math.min(cap, c.hero.mana + manaPerTick);
  if (lifePerTick > 0 && c.hero.hp > 0) c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + lifePerTick);

  for (const e of c.enemies) {
    if ((e._hitFlashFrames || 0) > 0) e._hitFlashFrames -= 1;
    if ((e.lowerResistTicks || 0) > 0) e.lowerResistTicks -= 1;
  }

  let mercDmgSum = 0;
  // A lethal kernel hit still consumes the cast's one-time class transition.
  const primary = c.enemies.find((e: any) => e.id === targetId);
  if (decision && primary) {
    const { skKey } = decision;
    const effTargetCap = Math.max(1, decision.targetCount + (skKey === 'chain_light' ? (brFeel?.extraTargets ?? 0) : 0));
    const hitTargets = [primary, ...alive.filter(e => e !== primary)].slice(0, effTargetCap);
    const hits = cast.stepped.effects?.hits.filter(h => h.source === 'action' && h.rootId === cast.rootId) ?? [];
    const damage = hits.reduce((sum, hit) => sum + hit.damage, 0);

    const isMeleeCast = MELEE_ACTION_BASES_V42.has(String(cast.world.activeAction?.baseKind ?? ''));
    if (isMeleeCast && damage > 0) {
      for (const tgt of hitTargets) {
        if (tgt.electricThorns && hits.some(h => h.targetId === tgt.id && h.damage > 0)) {
          applyHeroMeleeElectricThornsV42(c, heroSt, tgt, alive, brFeel?.drBonusPct ?? 0);
        }
      }
    }
    const loggedByClassLoop = applySkillHitResourceTransitionV4(c, chronicle, sl, heroSt, doctrine, skKey, hitTargets, damage);
    const v4Cue =
      sl?.primaryMastery === 'holy_crusader' && doctrine === 'B' ? 'shield_bash_B'
      : sl?.primaryMastery === 'holy_crusader' ? 'blessed_hammer_array'
      : sl?.primaryMastery === 'shadow_assassin' && doctrine === 'B' && skKey === 'chain_light' ? 'boot_kick_K'
      : sl?.primaryMastery === 'shadow_assassin' ? 'construct_sentry'
      : sl?.primaryMastery === 'primal_druid' && doctrine === 'B' ? 'feral_burst_C'
      : sl?.primaryMastery === 'horadric_arcanist' ? 'astral_orbit'
      : null;
    if (v4Cue && typeof (SoundFx as any).playV4ActionCue === 'function') (SoundFx as any).playV4ActionCue(v4Cue);
    if (damage > 0 && !loggedByClassLoop && c.tick % (c.hero.totalF * 3) < c.hero.totalF) {
      pushLog(`⚡ 【${c.hero.skillName}】命中 ${primary.name}，造成 ${Math.round(damage)} 点伤害！`, 'text-stone-300');
    }
  }

  if (c.merc.hp > 0 && (c.mercLeashEndTick ?? 0) <= (c.tick ?? 0) && alive.length > 0) {
    c.merc.totalF = Math.max(6, Number(mercSt.v41AttackFrames || c.merc.totalF || 12));
    c.merc.actionF = Math.max(3, Math.floor(c.merc.totalF * 0.5));
    c.merc.elapsed = ((c.merc.elapsed || 0) + 1) % c.merc.totalF;
    if (c.merc.elapsed === c.merc.actionF) {
      const mDmg = mercSt.v41HitDamage != null
        ? Math.max(1, mercSt.v41HitDamage)
        : Math.max(8, Math.round((10 + (sl.level || 1) * 6.5) * (1 + Number(mercSt.enhanced_damage_pct || 0) / 100)));
      const target = alive.find(e => e.hp > 0);
      const enemy = cast.world.enemies.find(e => e.id === target?.id);
      if (target && enemy) {
        mercDmgSum = Math.min(enemy.life, resolveSubEntityDamageAgainstEnemyV4(cast.world, enemy, mDmg, 'phys', undefined, false));
        enemy.life -= mercDmgSum;
        target.hp = enemy.life;
        target._hitFlashFrames = 3;
      }
    }
  }
  stepMercRevivalV4(c);

  updateLiveDpsWindowV4(c, independentDamage, mercDmgSum);
}

function projectClassResources(c: any, chronicle: any, w: ReturnType<V4LiveRuntimeSession['getLiveWorld']>): void {
  const value = w.hero.secondaryResource;
  switch (w.build.primaryMasteryId) {
    case '2A': chronicle.boneSupply = value; break;
    case '2B': {
      chronicle.corpsesOnStage = w.corpses.filter(o => o.consumedByEventSeq === null && o.expireFrame > w.frame).length;
      c.poisonLayers = w.enemies.find(e => e.life > 0)?.ailments.filter(a => a.element === 'poison').length ?? 0;
      break;
    }
    case '3A': case '3B': chronicle.arcaneHeat = value; break;
    case '5A': chronicle.orbitingHammers = (StageBridge as any).orbitingHammers = w.persistentObjects.filter(o => o.kind === 'hammer' && !o.terminationReason).length; break;
    case '5B': chronicle.smiteCounter = value; break;
    case '6A': chronicle.activeSentries = (StageBridge as any).activeSentries = w.persistentObjects.filter(o => (o.kind === 'sentry' || o.kind === 'mine') && !o.terminationReason).length; break;
    case '6B': chronicle.martialCharges = (StageBridge as any).martialCharges = value; break;
    case '7A': case '7B': c.rangerPoiseStacks = value; break;
  }
}
function syncHeroVitals(c: any, w: ReturnType<V4LiveRuntimeSession['getLiveWorld']>): void {
  w.hero.life = c.hero.hp;
  w.hero.maxLife = c.hero.maxHp;
  w.hero.mana = c.hero.mp = c.hero.mana;
  w.hero.maxMana = c.hero.maxMana;
  w.hero.shield = c.hero.absorbShield ?? 0;
}

function stepSafeCampTickV4(c: any, chronicle: any, sess: V4LiveRuntimeSession, sl: any, curr: any): void {
  c.tick = (c.tick || 0) + 1;
  const heroStCamp = syncLiveHeroStatsV44(sess, sl);
  syncVitalsCapsFromGear(c, heroStCamp, getMercAggregatedStats(), true);
  syncHeroVitals(c, sess.getLiveWorld());
  c.enemies = [];
  c.recentDmgWindow = [];
  c.liveTotalDps = 0;
  c.liveHeroDps = 0;
  c.liveMercDps = 0;
  if (!sl._manualCampHold && AutoCruiseCore.cruiseMode !== 'manual') {
    _campMusterTicks += 1;
    const musterReq = Math.max(4, 8 - Math.floor(Number(heroStCamp.faster_run_walk || 0) / 20));
    const nextIds: string[] = Array.isArray(curr?.nextNodeIds) ? curr.nextNodeIds : [];
    if (_campMusterTicks >= musterReq && nextIds.length > 0) {
      _campMusterTicks = 0;
      sl.currentNodeId = nextIds[0];
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      chronicle.syncDagToLegacyMapNodes();
      const dest = chronicle.getCurrentDagNode();
      pushLog(`⚔ 先驱「${sl.heroName}」拔营出征，踏入 D${dest?.depth}【${dest?.name}】(Lv.${dest?.lvl})！`, 'text-amber-200 font-semibold');
      spawnZoneWaveV4(chronicle, sess);
      renderAll();
    }
  }
}

export function stepLiveCombatTickV4(chronicle: any, sess: V4LiveRuntimeSession): void {
  const c = Game.combat;
  if (!c) return;
  if (!chronicle || !chronicle.initialized || !chronicle.hasActiveCharacter()) {
    const stepped = sess.stepLiveFrame(true);
    c.tick = sess.getLiveWorld().frame;
    ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, x) => s + x.actualExecuted, 0);
    return;
  }
  if (offlineRuntimeBlockedV42() || !prepareLiveRealmTickV42()) return;
  const inRealm = hasLiveRealmV42();
  const sl = chronicle.getActiveSlot();
  if (!sl || sl.isStandbyPreview || sl.isFallenHardcore) return;
  const activeV41 = getAlignedV41SessionV4();
  if (!activeV41 && getRegisteredV41SessionForHostV4()) return;
  if (!inRealm && activeV41 && isEquipmentStorageFullV41(activeV41.getSession())) {
    if (sl.currentNodeId !== 'd0_camp' || sl.battleTrackMode === 'waypoint' || !sl._manualCampHold) {
      Object.assign(sl, { currentNodeId: 'd0_camp', battleTrackMode: 'expedition', _manualCampHold: true });
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      chronicle.syncDagToLegacyMapNodes();
      chronicle.syncLedgerScopesAndSave?.();
      pushLog('共享仓库已满（500件），已安全返营暂停挂机；清理仓库后可继续征战。', 'text-amber-200');
      renderAll();
    }
    c.enemies = [];
    return;
  }
  const curr = chronicle.getCurrentDagNode();
  if (!inRealm && isSafeCampNode(sl, curr)) {
    stepSafeCampTickV4(c, chronicle, sess, sl, curr);
    return;
  }

  if (!Array.isArray(c.enemies) || !c.enemies.some((e: any) => e && e.hp > 0)) {
    spawnZoneWaveV4(chronicle, sess);
  }
  sl.waveTicks = (sl.waveTicks || 0) + 1;
  recordOnlineSimulatedFrameHostV44(chronicle, sl, curr);
  const heroSt = syncLiveHeroStatsV44(sess, sl);
  const prevMax = c.hero.maxHp || heroSt.maxHp;
  const mercSt = getMercAggregatedStats();
  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  if (c.hero.maxHp > prevMax && c.hero.hp >= prevMax - 0.5) c.hero.hp = c.hero.maxHp;
  decayClassBuffTimersV4(c);
  const kit = getActiveMasteryKit();
  const manaBeforeCast = c.hero.mana;
  const cast = stepCommittedActionV4(sess, c, chronicle, sl, heroSt, kit);
  const w = sess.getLiveWorld();
  if (c.heroStatusModifiersV42?.bloodManaActive && manaBeforeCast - c.hero.mana > 0.01) {
    applyBloodManaOnHeroSpendV42(c, manaBeforeCast - c.hero.mana);
  }
  projectClassResources(c, chronicle, w);
  c.tick = Math.max((c.tick || 0) + 1, w.frame);
  const independentDamage = projectHeroHits(c, sl, heroSt, cast.brFeel, w, cast.stepped.effects);
  const alive = c.enemies.filter((e: any) => e && e.hp > 0);
  stepHeroAndMercOffense(c, chronicle, sl, heroSt, mercSt, alive, independentDamage, cast);
  const stopped = stepEnemyCounterAndPotionsV4(c, chronicle, sl, heroSt, mercSt, alive, w);
  Stage7Runtime.heroAmplifyTicks = c.heroAmplifyTicks ?? 0;
  Stage7Runtime.arcaneWardTicks = c.arcaneWardTicks ?? 0;
  ItemProcRuntime.totalProcTriggers = exportTriggerTelemetryV4(w.triggerBook).reduce((s, x) => s + x.actualExecuted, 0);
  for (const enemy of w.enemies) settleEnemyDeathV4(w, enemy);

  c.hero.mana = Math.min(cast.cap, c.hero.mana);
  syncHeroVitals(c, w);
  if (inRealm) { commitLiveRealmTickV42(); StageBridge.notifyTick(); return; }
  if (stopped) return;

  StageBridge.notifyTick();
  if (!c.enemies.some((e: any) => e.hp > 0)) {
    handleWaveClearedAndCruise(chronicle, sess, sl, curr);
    getUiHooks().renderBattleDynamic();
    return;
  }
  if (c.tick % 2 === 0) getUiHooks().renderBattleDynamic();
  if (c.tick % 10 === 0) getUiHooks().renderHud();
}
