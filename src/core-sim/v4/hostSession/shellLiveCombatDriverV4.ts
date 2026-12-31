/** PerpetualDusk V4.4 / V4.6 · Pure Zero-DOM Live Combat, Wave, Loot & Telemetry Driver */

import {
  getActiveMasteryKit,
  getHeroAggregatedStats,
  getMercAggregatedStats,
} from '../../formulas/statsAndPierce.js';

import { getUiHooks, pushLog, renderAll, SoundFx, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { supplyClearedWavesV4 } from './shellBeltPotionsV4.js';
import { drawUint32V4 } from '../foundation/rng.js';
import { creditWaveXpV4 } from './waveProgressionV4.js';
import {
  applySkillHitResourceTransitionV4,
  decayClassBuffTimersV4,
} from './shellClassCombatLoopsV4.js';
import { AutoCruiseCore, ItemProcRuntime, Stage7Runtime } from './shellStage7And8FacadeV4.js';
import {

  getAlignedV41SessionV4,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  resolveEffectiveZoneAndDropLevelsV4,
} from './v41SingleSourceBridgeV4.js';
import {
  applyBloodManaOnHeroSpendV42,
  applyHeroMeleeElectricThornsV42,
  stepEnemyCounterAndPotionsV4,
  updateLiveDpsWindowV4,
} from './shellLiveDefenseAndPotionsV4.js';
import {
  applyHeroHitLightningEnchantedBoltsV46,
  ensureCombatStatusRuntimeModeV46,
  freezeWaveClearStatusTransitionV46,
  hasPendingWaveDeathEventsV46,
  syncEnemyDamageAffixesAndDeathsV46,
} from './enemyThreatLiveRuntimeV46.js';
import { createEnemyStatusRuntimeStateV42 } from './enemyAffixAndCurseRuntimeV42.js';
import {
  advanceExpeditionNodeIfClearedV46,
  handleWaveDrainedAfterSettleV46,
  stepSafeCampTickHelperV46,
} from './liveDefenseTacticalHelpersV46.js';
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
import { recordWindowAllyDamageV48 } from '../runtime/triggerContributionWindowV48.js';
import { exportTriggerTelemetryV4 } from '../runtime/triggerEngine.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { reviveMercenaryV4, stepMercRevivalV4 } from './shellMercRescueV4.js';
import { groupHeroHitsV4, stepCommittedActionV4 } from './shellCommittedActionV4.js';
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
    Object.assign(c, {
      belt: { rejuv: 4, heal: 4, mana: 4 }, enemies: [], waypointWaveNumber: 1,
      activeWaveV42: null, activeDisplayV42: null, activeSpawnedWaveV42: null,
      enemyStatusV42: createEnemyStatusRuntimeStateV42(c.tick ?? 0),
      _v46StatusSourceKey: null, _v46LastHalvedWaveId: null,
      recentDmgWindow: [], liveTotalDps: 0, liveHeroDps: 0, liveMercDps: 0,
    });
    if (sl) sl.waveStatusV46 = null;
    Object.assign(c.hero, { state: 'idle', skillName: '营地整备', elapsed: 0 });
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
      waypointId: wpId, difficulty: sl?.difficulty || 'normal', tormentTier: sl?.hellTormentTier ?? 0,
      heroLevel: sl?.level ?? 1, waveNumber, cycleIndex, playersCount: Game.playersCount || 1,
      tzUnlocked: Boolean(chronicle?.isTerrorZoneUnlockedForSlot?.(sl)), activeTerrorAct: chronicle?.activeTerrorAct,
      streams: w.rng, waveSeq: _waveSeq, threatPressureV46: c._threatPressureOverrideV46,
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
      act, depth: Number(curr?.depth || 1), areaLevel: zoneLvl, nodeId: curr?.nodeId,
      isBossNode: curr?.type === 'boss', difficulty: sl?.difficulty || 'normal',
      tormentTier: sl?.hellTormentTier ?? 0, playersCount: Game.playersCount || 1,
      isTz, streams: w.rng, waveSeq: _waveSeq, threatPressureV46: c._threatPressureOverrideV46,
    });
    applySpawnedWaveToCombatHostV42(c, w, spawned);
    c.waypointWaveNumber = 1;
    c.activeSpawnedWaveV42 = spawned;
  }
  c.enemyStatusV42 = ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0);
  sl.waveTicks = 0;
  Stage7Runtime.heroAmplifyTicks = c.enemyStatusV42?.curses.amplify ?? 0;
  Stage7Runtime.arcaneWardTicks = c.enemyStatusV42?.arcaneWardTicks ?? 0;
}

function handleWaveClearedAndCruise(chronicle: any, sess: V4LiveRuntimeSession, sl: any, curr: any): void {
  const before = captureWaveProgressV45(sl);
  freezeWaveClearStatusTransitionV46(Game.combat, sl);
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
  } else {
    supplyClearedWavesV4(Game.combat.belt, [waveInput]);
  }
  recordActUnlockOnBossClearV42(sl, curr, waveInput.isBossWave);

  const originDiff = sl.difficulty || 'normal';
  let autoPromoteTo: 'nightmare' | 'hell' | null = null;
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
    autoPromoteTo = advanceExpeditionNodeIfClearedV46(chronicle, sl, curr, minWaves).autoPromoteTo;
  }

  if (autoPromoteTo && Game.combat) Game.combat._awaitingWaveClearSettle = true;
  dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan, () => {
    handleWaveDrainedAfterSettleV46({
      chronicle, sess, sl, curr, originDiff, autoPromoteTo, inRealm: hasLiveRealmV42(), spawnZoneWave: spawnZoneWaveV4,
    });
  }, true, before);
  const activeV41 = getRegisteredV41SessionForHostV4();
  if (!autoPromoteTo && !Game.paused && activeV41 && !isEquipmentStorageFullV41(activeV41.getSession())) {
    spawnZoneWaveV4(chronicle, sess);
  }
  if (leveledUp || curr?.depth === 15) renderAll();
  else if (Game.activeTab !== 'battle') {
    const t = Game.combat?.tick ?? 0, last = (Game as any)._lastBgWaveTick ?? -Infinity;
    if (t < last || t - last >= 25 * (Game.speedMult || 1)) { (Game as any)._lastBgWaveTick = t; renderAll(); }
    else getUiHooks().renderHud();
  } else {
    const ui = getUiHooks();
    ui.renderHud(); ui.renderExpeditionAndSlotsUI(); ui.renderBattleDynamic(true); ui.renderCombatLogs();
    if (!StageBridge.isVsyncActivelyDriving?.()) StageBridge.paintBattleFrameIfDue?.(0);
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
): number {
  if (heroDmgSum <= 0) return 0;
  const isSpell = baseKind === 'S';
  const atkLeech = isSpell ? 0 : Math.max(0, Number(heroSt.life_leech_pct || 0) + (brFeel?.leechBonusPct ?? 0));
  const lifeLeech = atkLeech + Math.max(0, Number(heroSt.spell_vamp_pct || 0));
  const loh = isSpell ? 0 : Math.max(0, Number(heroSt.v41_life_on_hit || 0));
  let actualHealed = 0;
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
    const beforeHp = c.hero.hp;
    c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + heal);
    actualHealed = Math.max(0, c.hero.hp - beforeHp);
  }
  const manaLeech = isSpell ? 0 : Math.max(0, Number(heroSt.mana_leech_pct || 0));
  if (manaLeech > 0) {
    c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + heroDmgSum * (manaLeech / 100) * 0.22);
    c.hero.mp = c.hero.mana;
  }
  return actualHealed;
}

function projectHeroHits(c: any, sl: any, heroSt: any, brFeel: any, world: ReturnType<V4LiveRuntimeSession['getLiveWorld']>, effects?: IndependentEffectsV4): { total: number; hostLeechHeal: number } {
  let total = 0;
  let hostLeechHeal = 0;
  for (const enemy of world.enemies) {
    const host = c.enemies.find((e: { id: string }) => e.id === enemy.id);
    if (!host) continue;
    const damage = host.hp - enemy.life;
    if (damage > 0) { host._hitFlashFrames = 4; total += damage; }
    host.hp = enemy.life;
  }
  for (const hit of effects?.hits ?? []) {
    if (c.hero.hp > 0 && hit.source === 'action' && hit.damage > 0 && !hit.kernelSustainApplied) {
      hostLeechHeal += applyHeroHitSustainV4(c, heroSt, brFeel, 1, hit.damage, sl, hit.baseKind);
    }
  }
  return { total, hostLeechHeal };
}

function stepHeroAndMercOffense(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[], independentDamage: number, cast: ReturnType<typeof stepCommittedActionV4>): { targetId: string; damage: number } | null {
  const { decision, targetId, cap, doctrine, brFeel } = cast;
  const manaRegenMult = c.heroStatusModifiersV42?.manaRegenMult ?? 1;
  const manaPerTick = Math.max(0.35, Number(heroSt.v41_mana_regen_per_sec || c.hero.maxMana * 0.3) / 25) * manaRegenMult;
  const lifePerTick = Math.max(0, Number(heroSt.v41_life_regen_per_sec || 0) / 25);
  c.hero.mana = Math.min(cap, c.hero.mana + manaPerTick);
  if (lifePerTick > 0 && c.hero.hp > 0) c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + lifePerTick);

  for (const e of c.enemies) {
    if ((e._hitFlashFrames || 0) > 0) e._hitFlashFrames -= 1;
    if ((e.lowerResistTicks || 0) > 0) e.lowerResistTicks -= 1;
  }

  let mercDmgSum = 0;
  let mercHitTargetId = '';
  const groups = cast.stepped.effects?.hits.length ? groupHeroHitsV4(c.enemies, cast.stepped.effects.hits) : null;
  groups?.forEach(({ targets, ids, baseKind }) => {
    const isMeleeCast = MELEE_ACTION_BASES_V42.has(baseKind ?? '');
    if (isMeleeCast) {
      for (const tgt of targets) {
        if (tgt.electricThorns) applyHeroMeleeElectricThornsV42(c, heroSt, tgt, alive, brFeel?.drBonusPct ?? 0);
      }
    }
    applyHeroHitLightningEnchantedBoltsV46({
      c, sl, heroSt, hitTargets: targets, hitTargetIdsWithDamage: ids,
      isMeleeCast, brDr: brFeel?.drBonusPct ?? 0, w: cast.world,
    });
  });
  const primary = decision && c.enemies.find((e: any) => e.id === targetId);
  if (decision && primary) {
    const { skKey } = decision;
    const group = cast.rootId && groups?.get(cast.rootId);
    const damage = group ? group.damage : 0;
    const hitTargets = group ? group.targets : [primary, ...alive.filter(e => e !== primary)].slice(0, Math.max(1, decision.targetCount));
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
      pushLog(`⚡ 【${c.hero.skillName}】命中 ${hitTargets.length === 1 ? hitTargets[0].name : `${hitTargets.length} 个敌人`}，共造成 ${Math.round(damage)} 点伤害！`, 'text-stone-300');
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
        mercHitTargetId = enemy.id;
      }
    }
  }
  syncEnemyDamageAffixesAndDeathsV46(c, sl, cast.world);
  stepMercRevivalV4(c);
  updateLiveDpsWindowV4(c, independentDamage, mercDmgSum);
  return mercDmgSum > 0 && mercHitTargetId ? { targetId: mercHitTargetId, damage: mercDmgSum } : null;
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
  _campMusterTicks = stepSafeCampTickHelperV46({
    c, chronicle, sess, sl, curr, campMusterTicks: _campMusterTicks,
    syncLiveHeroStats: syncLiveHeroStatsV44, syncVitalsCaps: syncVitalsCapsFromGear,
    syncHeroVitals, spawnZoneWave: spawnZoneWaveV4,
  });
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
      Object.assign(sl, { currentNodeId: 'd0_camp', battleTrackMode: 'expedition', _manualCampHold: true, waveStatusV46: null });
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
  if (!inRealm && c._awaitingWaveClearSettle) return;

  if ((!Array.isArray(c.enemies) || !c.enemies.some((e: any) => e && e.hp > 0)) && !hasPendingWaveDeathEventsV46(c)) {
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
  const { total: independentDamage, hostLeechHeal } = projectHeroHits(c, sl, heroSt, cast.brFeel, w, cast.stepped.effects);
  const alive = c.enemies.filter((e: any) => e && e.hp > 0);
  const hpPreHost = alive.reduce((s: number, e: any) => s + Math.max(0, e.hp || 0), 0);
  const hostMercHit = stepHeroAndMercOffense(c, chronicle, sl, heroSt, mercSt, alive, independentDamage, cast);
  const extraHostDmg = Math.max(0, hpPreHost - alive.reduce((s: number, e: any) => s + Math.max(0, e.hp || 0), 0));
  if (extraHostDmg > 0) recordWindowAllyDamageV48(w.triggerContribWindowV48, w.frame, extraHostDmg);
  const hpBeforeDef = c.hero.hp;
  const stopped = stepEnemyCounterAndPotionsV4(c, chronicle, sl, heroSt, mercSt, c.enemies.filter((e: any) => e && e.hp > 0), w);
  const hostEffectiveHeal = hostLeechHeal + Math.max(0, c.hero.hp - hpBeforeDef);
  syncEnemyDamageAffixesAndDeathsV46(c, sl, w);
  Stage7Runtime.heroAmplifyTicks = c.heroAmplifyTicks ?? 0;
  Stage7Runtime.arcaneWardTicks = c.arcaneWardTicks ?? 0;
  ItemProcRuntime.totalProcTriggers = exportTriggerTelemetryV4(w.triggerBook).reduce((s, x) => s + x.actualExecuted, 0);
  for (const enemy of w.enemies) settleEnemyDeathV4(w, enemy);

  c.hero.mana = Math.min(cast.cap, c.hero.mana);
  syncHeroVitals(c, w);
  const notifyPayload = { ...cast.stepped, hostMercHit, hostEffectiveHeal };
  if (inRealm) { commitLiveRealmTickV42(); StageBridge.notifyTick(notifyPayload); return; }
  if (stopped) return;

  StageBridge.notifyTick(notifyPayload);
  if (!c.enemies.some((e: any) => e.hp > 0) && !hasPendingWaveDeathEventsV46(c) && c.hero.hp > 0) {
    handleWaveClearedAndCruise(chronicle, sess, sl, curr);
    return;
  }
  // 保持约 12.5 次/秒（HUD 约 2.5 次/秒），避免倍速同时放大 DOM 刷新频率。
  if (c.tick % (2 * Game.speedMult) === 0) getUiHooks().renderBattleDynamic(true);
  if (c.tick % (10 * Game.speedMult) === 0) getUiHooks().renderHud();
}
