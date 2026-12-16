/**
 * PerpetualDusk V4 / V4.1 · Pure Zero-DOM Zone-Scaled Live Combat, Wave & Loot Driver
 * Synchronizes V4 / V4.1 kernel frames 1-to-1 with `Game.combat`, `StageBridge` animations/VFX/damage popups,
 * combat logs, XP/level-ups, single-source V4.1 drops (with legacy V4 fallback when unregistered), camp resting, and DAG auto-cruise.
 */

import {
  getActiveMasteryKit,
  getHeroAggregatedStats,
  getMercAggregatedStats,
} from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import { getUiHooks, pushLog, renderAll, SoundFx, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { calcXpRequiredForLevelV4, nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import {
  applySkillHitResourceTransitionV4,
  decayClassBuffTimersV4,
} from './shellClassCombatLoopsV4.js';
import { AutoCruiseCore, ItemProcRuntime } from './shellStage7And8FacadeV4.js';
import {
  BAG_CAPACITY_V41,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  resolveEffectiveZoneAndDropLevelsV4,
  settleWaveLootIntoV41SessionV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import { stepEnemyCounterAndPotionsV4, updateLiveDpsWindowV4 } from './shellLiveDefenseAndPotionsV4.js';
import type { IndependentEffectsV4 } from '../runtime/frameCombatResolution.js';
import { V4_ELEMENTS } from '../contracts/elements.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../runtime/frameCombatResolution.js';
import { settleEnemyDeathV4 } from '../runtime/frameStepper.js';
import { exportTriggerTelemetryV4 } from '../runtime/triggerEngine.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { reviveMercenaryV4, stepMercRevivalV4 } from './shellMercRescueV4.js';
import { stepCommittedActionV4 } from './shellCommittedActionV4.js';

export function monsterResistancesV4(difficulty: string, affinity: number, elite: boolean) {
  const base = difficulty === 'hell' ? 45 : difficulty === 'nightmare' ? 22 : 8;
  // Rotate one strong and one weak element by monster template, without spending another RNG draw.
  return V4_ELEMENTS.map((_, i) => base + (elite ? 15 : 0) +
    (i === affinity ? (difficulty === 'hell' ? 45 : 15) : i === (affinity + 3) % 6 ? -8 : 0));
}
const ACT_MONSTER_ROSTER: Readonly<Record<number, readonly string[]>> = {
  1: ['沉沦魔斥候', '腐化荒野行尸', '鲜血荒地硬毛鼠', '黑暗修道院猎手'],
  2: ['沙丘剧毒秃鹫', '干涸高地骸骨弓手', '碎骨木乃伊卫士', '古墓圣甲虫'],
  3: ['剥皮丛林吹箭手', '库拉斯特狂信徒', '崔凡克堕落长老', '冥河焦骨怨灵'],
  4: ['绝望平原深渊骑士', '火焰之河厄运魔', '混沌遗忘法师', '炼狱剧毒领主'],
  5: ['血腥丘陵狂暴督军', '冰河冥河女妖', '世界之石灵魂行者', '毁灭王座恐魔'],
};

const ACT_BOSS_META: Readonly<Record<number, { readonly name: string; readonly bossId: string }>> = {
  1: { name: '痛楚女王·安达利尔', bossId: 'act_1_andariel' },
  2: { name: '痛苦之王·督瑞尔', bossId: 'act_2_duriel' },
  3: { name: '憎恨之王·墨菲斯托', bossId: 'act_3_mephisto' },
  4: { name: '恐惧之王·迪亚波罗', bossId: 'act_4_diablo' },
  5: { name: '毁灭之王·巴尔', bossId: 'act_5_baal' },
};

const ROLES = ['melee_bruiser', 'ranged_archer', 'ranged_caster', 'hexer_curser'] as const;

let _campMusterTicks = 0;
let _waveSeq = 0;

function isSafeCampNode(sl: any, curr: any): boolean {
  if (!curr) return true;
  if (sl?.battleTrackMode === 'waypoint') return false;
  return (curr.depth || 0) === 0 || curr.type === 'camp';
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
  projectV41LoadoutToHostGameV4();
  const sl = chronicle.getActiveSlot();
  const curr = chronicle.getCurrentDagNode();
  const heroSt = getHeroAggregatedStats();
  const mercSt = getMercAggregatedStats();

  if (isSafeCampNode(sl, curr)) {
    syncVitalsCapsFromGear(c, heroSt, mercSt, true);
    syncHeroVitals(c, sess.getLiveWorld());
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    c.enemies = [];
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

  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  syncHeroVitals(c, sess.getLiveWorld());
  _waveSeq += 1;
  const act = Math.max(1, Math.min(5, Number(curr?.act || Math.ceil((curr?.depth || 1) / 3) || 1)));
  const mlvl = Math.max(1, Number(curr?.lvl || sl?.level || 1));
  const ppHpMult = 1 + ((Game.playersCount || 1) - 1) * 0.45;
  const baseHp = Math.round((38 + mlvl * 22 + Math.pow(mlvl, 1.52) * 3.6) * ppHpMult);
  const baseAtk = Math.max(2, Math.round(2 + mlvl * 1.25 + Math.pow(mlvl, 1.18) * 0.35));
  const isBossNode = curr?.type === 'boss';
  const roster = ACT_MONSTER_ROSTER[act] || ACT_MONSTER_ROSTER[1];
  const count = isBossNode ? 3 : 4;

  const uiEnemies: any[] = [];
  const v4Enemies: any[] = [];
  for (let i = 0; i < count; i++) {
    const isBoss = isBossNode && i === 0;
    const isElite = !isBoss && i === count - 1;
    const hp = Math.round(baseHp * (isBoss ? 3.2 : isElite ? 1.75 : 1.0));
    const atk = Math.round(baseAtk * (isBoss ? 1.65 : isElite ? 1.25 : 1.0));
    const bossMeta = ACT_BOSS_META[act] || ACT_BOSS_META[1];
    const template = (nextDetUint32V4() + i) % roster.length;
    const baseName = roster[template];
    const name = isBoss ? bossMeta.name : isElite ? `★ 精英·${baseName}` : baseName;
    const uid = `mob_w${_waveSeq}_${i}`;
    const affinity = (act + (isBoss ? 4 : template)) % 6;
    const resistances = monsterResistancesV4(sl?.difficulty, affinity, isElite);
    const totalF = isBoss ? 24 : isElite ? 26 : 29 + (i % 3) * 2;
    uiEnemies.push({
      uid, id: uid, name, lvl: isBoss ? mlvl + 2 : isElite ? mlvl + 1 : mlvl,
      hp, maxHp: hp, isBoss, isElite, isUber: false,
      actBossId: isBoss ? bossMeta.bossId : null,
      bossId: isBoss ? bossMeta.bossId : null,
      combatRole: ROLES[i % ROLES.length],
      attackElement: i === 2 ? ['fire', 'cold', 'light', 'poison', 'magic'][act - 1] : i === 3 ? 'magic' : 'phys',
      rawLightRes: resistances[3], resistances,
      resProfile: Object.fromEntries(V4_ELEMENTS.map((el, j) => [el, resistances[j]])),
      lowerResistTicks: 0, poisonDotTicks: 0, bleedDotTicks: 0,
      elapsed: i * 4, totalF, atkDmg: atk, _hitFlashFrames: 0,
    });
    v4Enemies.push({
      id: uid, x: 3.3 + i * 0.45, y: i % 3, life: hp, maxLife: hp,
      isEliteOrBoss: isBoss || isElite,
      resistances,
      ailments: [], attackDamage: atk, attackIntervalFrames: totalF, deathSettled: false,
    });
  }
  c.enemies = uiEnemies;
  sess.getLiveWorld().enemies = v4Enemies;
}

function grantLootOnWaveClear(sl: any, curr: any, mlvl: number): void {
  const isBoss = curr?.type === 'boss';
  const roll = nextDetUint32V4() % 100;
  settleWaveLootIntoV41SessionV4({
    areaLevel: mlvl,
    isBoss,
    playersCount: Game.playersCount || 1,
    rollByte: roll,
  });
  if (isBoss && curr?.act) {
    const actNum = Math.max(1, Math.min(5, Number(curr.act)));
    const diffKey = sl?.difficulty === 'hell' ? 'hell' : sl?.difficulty === 'nightmare' ? 'nightmare' : 'normal';
    if (!sl.unlockedActsByDiff || typeof sl.unlockedActsByDiff !== 'object') {
      sl.unlockedActsByDiff = { normal: [], nightmare: [], hell: [] };
    }
    if (!Array.isArray(sl.unlockedActsByDiff[diffKey])) sl.unlockedActsByDiff[diffKey] = [];
    if (!sl.unlockedActsByDiff[diffKey].includes(actNum)) {
      sl.unlockedActsByDiff[diffKey].push(actNum);
      sl.unlockedActsByDiff[diffKey].sort((a: number, b: number) => a - b);
    }
    if (!Array.isArray(sl.unlockedWaypointActs)) sl.unlockedWaypointActs = [];
    if (!sl.unlockedWaypointActs.includes(actNum)) {
      sl.unlockedWaypointActs.push(actNum);
    }
  }
}

function handleWaveClearedAndCruise(chronicle: any, sess: V4LiveRuntimeSession, sl: any, curr: any): void {
  const { zoneLvl: mlvl, dropLvl } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, curr);
  const xpGain = Math.round((48 + mlvl * 26) * (curr?.type === 'boss' ? 2.4 : 1.0));
  sl.xp = Math.max(0, Number(sl.xp || 0)) + xpGain;

  let leveled = false;
  while (sl.level < 99) {
    const req = calcXpRequiredForLevelV4(sl.level);
    if (req <= 0 || sl.xp < req) break;
    sl.xp -= req;
    sl.level += 1;
    leveled = true;
  }
  if (leveled) {
    sess.advanceLiveLevel(sl.level);
    void syncV41HeroProgressionFromHostSlotV4(sl);
    syncVitalsCapsFromGear(Game.combat, getHeroAggregatedStats(), getMercAggregatedStats(), true);
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    SoundFx.levelUpChime();
    pushLog(`★ 等级提升！${sl.heroName} 晋升至 Lv.${sl.level}（+5 属性点 / +1 技能点，生命法力全满）！`, 'q-unique font-bold');
  }

  grantLootOnWaveClear(sl, curr, dropLvl);
  AutoCruiseCore.wavesClearedInCurrentNode = (AutoCruiseCore.wavesClearedInCurrentNode || 0) + 1;
  const minWaves = AutoCruiseCore.getCurrentNodeMinWaves(curr);
  pushLog(`⚔ 清剿【${curr?.name || '荒野'}】第 ${AutoCruiseCore.wavesClearedInCurrentNode}/${minWaves} 波敌群，经验 +${xpGain}。`, 'text-emerald-300');

  if (sl.battleTrackMode !== 'waypoint' && AutoCruiseCore.wavesClearedInCurrentNode >= minWaves) {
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
      void syncV41HeroProgressionFromHostSlotV4(sl);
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
  chronicle.syncLedgerScopesAndSave?.();
  spawnZoneWaveV4(chronicle, sess);
  renderAll();
}

export function applyHeroHitSustainV4(c: any, heroSt: any, brFeel: any, hitCount: number, heroDmgSum: number): void {
  if (heroDmgSum <= 0) return;
  const lifeLeech = Math.max(0, Number(heroSt.life_leech_pct || 0) + Number(heroSt.spell_vamp_pct || 0) + (brFeel?.leechBonusPct ?? 0));
  const loh = Math.max(0, Number(heroSt.v41_life_on_hit || 0)) * Math.max(1, hitCount);
  if (lifeLeech > 0 || loh > 0) {
    c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + heroDmgSum * (lifeLeech / 100) * 0.35 + loh);
  }
  const manaLeech = Math.max(0, Number(heroSt.mana_leech_pct || 0));
  if (manaLeech > 0) {
    c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + heroDmgSum * (manaLeech / 100) * 0.22);
    c.hero.mp = c.hero.mana;
  }
}

function projectHeroHits(c: any, heroSt: any, brFeel: any, world: ReturnType<V4LiveRuntimeSession['getLiveWorld']>, effects?: IndependentEffectsV4): number {
  let total = 0;
  for (const enemy of world.enemies) {
    const host = c.enemies.find((e: { id: string }) => e.id === enemy.id);
    if (!host) continue;
    const damage = host.hp - enemy.life;
    if (damage > 0) { host._hitFlashFrames = 4; total += damage; }
    host.hp = enemy.life;
  }
  for (const hit of effects?.hits ?? []) {
    if (c.hero.hp > 0 && hit.source === 'action' && hit.damage > 0) applyHeroHitSustainV4(c, heroSt, brFeel, 1, hit.damage);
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
    if (skKey === 'curse_lr') {
      for (const tgt of hitTargets) if (hits.some(h => h.targetId === tgt.id)) tgt.lowerResistTicks = 150;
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

export function stepLiveCombatTickV4(chronicle: any, sess: V4LiveRuntimeSession): void {
  const c = Game.combat;
  if (!c) return;
  if (!chronicle || !chronicle.initialized || !chronicle.hasActiveCharacter()) {
    const stepped = sess.stepLiveFrame(true);
    c.tick = sess.getLiveWorld().frame;
    ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, x) => s + x.actualExecuted, 0);
    return;
  }

  const sl = chronicle.getActiveSlot();
  if (!sl || sl.isStandbyPreview || sl.isFallenHardcore) return;
  const activeV41 = getRegisteredV41SessionForHostV4();
  if (activeV41 && isEquipmentStorageFullV41(activeV41.getSession())) {
    if (sl.currentNodeId !== 'd0_camp' || sl.battleTrackMode === 'waypoint' || !sl._manualCampHold) {
      sl.currentNodeId = 'd0_camp';
      sl.battleTrackMode = 'expedition';
      sl._manualCampHold = true;
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      chronicle.syncDagToLegacyMapNodes();
      chronicle.syncLedgerScopesAndSave?.();
      pushLog('共享仓库已满（500件），已安全返营暂停挂机。装备已保留；清理仓库后可手动继续征战。', 'text-amber-200');
      renderAll();
    }
    c.enemies = [];
    return;
  }
  const curr = chronicle.getCurrentDagNode();

  if (isSafeCampNode(sl, curr)) {
    c.tick = (c.tick || 0) + 1;
    const heroStCamp = getHeroAggregatedStats();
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
    return;
  }

  if (!Array.isArray(c.enemies) || !c.enemies.some((e: any) => e && e.hp > 0)) {
    spawnZoneWaveV4(chronicle, sess);
  }
  sess.syncLoadoutToLiveWorld();
  const heroSt = getHeroAggregatedStats();
  const mercSt = getMercAggregatedStats();
  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  decayClassBuffTimersV4(c);
  const kit = getActiveMasteryKit();
  const cast = stepCommittedActionV4(sess, c, chronicle, sl, heroSt, kit);
  const w = sess.getLiveWorld();
  projectClassResources(c, chronicle, w);
  c.tick = Math.max((c.tick || 0) + 1, w.frame);
  const independentDamage = projectHeroHits(c, heroSt, cast.brFeel, w, cast.stepped.effects);
  const alive = c.enemies.filter((e: any) => e && e.hp > 0);
  stepHeroAndMercOffense(c, chronicle, sl, heroSt, mercSt, alive, independentDamage, cast);
  const stopped = stepEnemyCounterAndPotionsV4(c, chronicle, sl, heroSt, mercSt, alive, w);
  ItemProcRuntime.totalProcTriggers = exportTriggerTelemetryV4(w.triggerBook).reduce((s, x) => s + x.actualExecuted, 0);
  for (const enemy of w.enemies) settleEnemyDeathV4(w, enemy);

  c.hero.mana = Math.min(cast.cap, c.hero.mana);
  syncHeroVitals(c, w);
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
