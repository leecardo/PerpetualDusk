/**
 * 25fps (40ms/Tick) Deterministic Combat State Machine, Gambit Priority Evaluator,
 * ItemProcRuntime (CtC & Battlefield Pulse Auras) & Diablo II TC/NoDrop/3-Tier MF Loot Resolver.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, JEWEL_MAP, AFFIX_POOL, BASE_CLASS_RESTRICTIONS,
  MASTERY_DEFS, MASTERY_DAMAGE_PROFILES, rollWeightedRuneFromPool, rollProceduralRareJewel, rollVariableHoradricJewel,
  getUniqueGrailRarityTier, getSetGrailRarityTier, rollWeightedUniqueFromPool, rollWeightedSetFromPool,
  checkMasteryWeaponRequirement
} from '../data';
import { Game } from '../state';
import {
  SoundFx, StageBridge, showToast, pushLog, renderAll,
  renderInventoryView, renderBattleDynamic, renderHud, getUiHooks
} from '../ports';
import {
  randInt, uid, calcSorcCastFrames, calcSorcFhrFrames, calcMercJabFrames,
  calcEffectiveUniqueMf, calcEffectiveSetMf, calcEffectiveRareMf
} from '../formulas/animBreakpoints';
import { BuildSynergyCore, calcSecondaryCrossSkillProfile } from '../formulas/buildSynergyEngine';
import {
  ALL_ELEMENTS_V2,
  isLowLifeV2,
  calcKeystoneSynergyAuxMultiplier,
  calcSubMasteryMoreMultiplier,
  composeConvertedElementWeights,
  getPrimaryDoctrineV2,
  getSecondaryDoctrineV2,
  resolveKeystoneForTagsV2,
} from '../v2';
import {
  getHeroAggregatedStats, getMercAggregatedStats, getActiveMercSpec,
  getActiveMasteryKey, getActiveMasteryKit, getActiveDoctrineCode,
  getActiveDamageProfile, getActiveDifficultySpec, getGrailBonuses,
  calcMasteryActionFrames, calcMonsterHitChance, calcHeroLevelDamageScale,
  getEffectiveHeroSkillBonus, isRealBlockShieldEquipped, getPrimaryUtilitySkillRanks,
  calcEnemyEffectiveLightRes, calcSkillMitigatedDamage, getMobilityProfile, consumeTeleportChargeIfNeeded,
  rechargeTeleportItemsAtCamp, getDynamicGambitLabel, pickHeroSkillFromGambit,
  GAMBIT_PRESET_SPECS, getActiveGambitPresetId, getGambitThresholdMeta, validateHeroSkillCastEligibility
} from '../formulas/statsAndPierce';
import {
  applyHeroEtherealWear, createItemFromUnique, createItemFromSet,
  createRareItem, createProceduralMagicItem, createSocketedBase, isT0DropItem, addCustomJewelToVault
} from '../items/itemFactory';
import { Stage6Runtime } from '../items/craftingAndCube';
import { MonsterEcologyRuntime, Stage7Runtime, AutoCruiseCore, spawnWaveForCurrentNode } from './monsterEcology';
import { ChronicleRuntime } from './chronicleKernel';
import { InvariantAuditorCore } from './invariantAuditor';

function grantCappedAbsorbShield(heroObj: any, addAmt: number, capRatio: number) {
  if (!heroObj) return;
  const cur = heroObj.absorbShield || 0;
  const cap = Math.round((heroObj.maxHp || 400) * capRatio);
  heroObj.absorbShield = Math.max(cur, Math.min(cap, cur + Math.max(0, addAmt)));
}

export function stepSingleTick() {
  if (Game.paused) return;
  if (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) {
    ChronicleRuntime.lastLiveHeartbeatAtMs = Date.now();
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && !ChronicleRuntime.hasActiveCharacter()) return;
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.isCurrentSlotFallen()) return;
  const c = Game.combat;
  c.tick += 1;
  StageBridge.notifyTick();

  const heroStats = getHeroAggregatedStats();
  const mercStats = getMercAggregatedStats();
  const bo = c.oskillBoSnapshot;
  if (bo && c.tick === bo.startsAt) {
    if (c.hero.hp > 0 && heroStats.maxHp > c.hero.maxHp) {
      c.hero.hp = Math.round(c.hero.hp * heroStats.maxHp / Math.max(1, c.hero.maxHp));
    }
    if (heroStats.maxMana > c.hero.maxMana) {
      c.hero.mana = Math.round(c.hero.mana * heroStats.maxMana / Math.max(1, c.hero.maxMana));
    }
    c.hero.absorbShield = Math.max(c.hero.absorbShield || 0, bo.ward);
    StageBridge.pops.push({ text: `📣CTA战吼(Lv.${bo.level})!`, x: StageBridge.liveHeroPos?.x || 2.3, lane: 0, color: '#fbbf24', ttl: 24 });
  }
  if (bo && (c.tick === bo.startsAt || c.tick >= bo.expiresAt)) {
    c.merc.maxHp = mercStats.maxHp;
    c.merc.hp = Math.min(c.merc.hp, c.merc.maxHp);
    if (c.tick >= bo.expiresAt) c.oskillBoSnapshot = null;
  }
  c.hero.maxHp = heroStats.maxHp;
  c.hero.maxMana = heroStats.maxMana;
  if (c.hero.hp > c.hero.maxHp) c.hero.hp = c.hero.maxHp;

  // 自然回蓝 + 冥思灵气（支持随从持《眼光》或死灵《眼光钢铁石魔》双通道！）+ 装备/精力 mana_regen_pct 百分比放大！
  const activeSlTick = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const heroMedLvl = (heroStats && heroStats.meditation_aura_lvl > 0) ? heroStats.meditation_aura_lvl : 0;
  const mercMedLvl = (c.merc.hp > 0 && mercStats.meditation_aura_lvl > 0) ? mercStats.meditation_aura_lvl : 0;
  const golemMedLvl = (activeSlTick && activeSlTick.ironGolem && (activeSlTick.ironGolem.meditationLvl || 0) > 0) ? activeSlTick.ironGolem.meditationLvl : 0;
  const effMedLvl = Math.max(heroMedLvl, mercMedLvl, golemMedLvl);
  const medBase = effMedLvl > 0 ? (2.5 + effMedLvl * 0.08) : 0.8;
  const medBonus = Number((medBase * (1 + (heroStats.mana_regen_pct || 0) / 100)).toFixed(2));
  c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + medBonus);

  // 递减怪物诅咒持续帧 + 环节07红门魔神自愈/撕裂伤口与伤害加深帧步进
  for (const e of c.enemies) {
    if (e.hp > 0 && e.lowerResistTicks > 0) e.lowerResistTicks -= 1;
    if (e.hp > 0 && (e.weakenTicks || 0) > 0) e.weakenTicks -= 1;
  }
  if (typeof Stage7Runtime !== 'undefined') Stage7Runtime.stepTickHooks(c, heroStats, mercStats);

  const mobProf = getMobilityProfile(heroStats);

  // 斩首速刷巡航 (Elite-Snipe)：拥有传送且处于斩首模式时，只要场上精英/首领伏诛，立即无视残余普通侍从折跃下一波！
  if (Boolean(AutoCruiseCore) && AutoCruiseCore.cruiseMode === 'elite_snipe' && mobProf.hasTeleport && !(typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter)) {
    const aliveElites = c.enemies.filter(e => e.hp > 0 && (e.isElite || e.isBoss));
    const aliveTrash = c.enemies.filter(e => e.hp > 0 && !e.isElite && !e.isBoss);
    if (c.enemies.length > 0 && aliveElites.length === 0 && aliveTrash.length > 0) {
      if (consumeTeleportChargeIfNeeded(mobProf)) {
        for (const tr of aliveTrash) tr.hp = 0;
        if (typeof StageBridge !== 'undefined') {
          StageBridge.portalFrames = Math.max(StageBridge.portalFrames || 0, 14);
          StageBridge.pops.push({ text: `✦斩首跳怪×${aliveTrash.length}!`, x: 2.3, lane: 0, color: '#e879f9', ttl: 24 });
        }
        pushLog(`✦ 斩首速刷折跃：金怪首领已击毙，直接传送掠过 ${aliveTrash.length} 名残余侍从赶往下一处裂隙！`, 'text-fuchsia-300 font-semibold');
      }
    }
  }

  // 存活敌人检查与【波次寻敌/飞图过渡帧】(双武器栏高 FCR / 高跑 FRW 实时压缩跑图真空期！)
  const aliveEnemies = c.enemies.filter(e => e.hp > 0);
  if (aliveEnemies.length === 0) {
    if (c.manualOskillRequested && typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.stepFifthSlotOskill === 'function') {
      ChronicleRuntime.stepFifthSlotOskill([], heroStats, mercStats);
    }
    c.hero.state = 'idle';
    c.hero.fired = false;
    c.hero.isBasicFallback = false;
    if (typeof c.waveTransitLeft !== 'number') {
      c.waveTransitTotal = mobProf.transitFrames;
      c.waveTransitLeft = mobProf.transitFrames;
    }
    if (c.waveTransitLeft > 0) {
      c.waveTransitLeft -= 1;
      c.hero.skillName = mobProf.hasTeleport
        ? `传送飞图寻敌${mobProf.usedOffhandFcr ? `(借副手${mobProf.swapTotalFcr}%FCR)` : ''}`
        : (mobProf.frw >= 15 ? `疾跑冲锋推进(+${mobProf.frw}%FRW)` : '徒步寻敌推进');
      c.hero.totalF = c.waveTransitTotal || 16;
      c.hero.elapsed = (c.waveTransitTotal || 16) - c.waveTransitLeft;
      return;
    }
    c.waveTransitLeft = undefined;
    c.hero.elapsed = 0;
    if (Boolean(AutoCruiseCore) && AutoCruiseCore.onWaveClearedTryAutoCruise()) {
      return;
    }
    const curDagHere = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0)))
      ? ChronicleRuntime.getCurrentDagNode()
      : null;
    const isClearedExpBossGate = Boolean(
      activeSlTick &&
      activeSlTick.battleTrackMode !== 'waypoint' &&
      curDagHere &&
      curDagHere.type === 'boss' &&
      curDagHere.cleared &&
      !(typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter) &&
      Boolean(AutoCruiseCore) &&
      AutoCruiseCore.cruiseMode !== 'manual'
    );
    if (isClearedExpBossGate) {
      if (Boolean(AutoCruiseCore) && AutoCruiseCore.autoPathfindEnabled !== false && AutoCruiseCore.tryOverlevelAutoPathfind(activeSlTick, curDagHere, true)) {
        return;
      }
      c.hero.skillName = '魔神已伏诛 · 待择路推进';
      c.hero.totalF = 16;
      c.hero.elapsed = 0;
      return;
    }
    spawnWaveForCurrentNode();
    return;
  }

  // v85 修复 #7：防止存档持久化带入未来帧号 (g.lastTick > c.tick) 导致新会话中 Gambit 自动喝药/喂随从永久锁死！
  c.merc.maxHp = mercStats.maxHp || c.merc.maxHp || 2700;
  if (c.merc.hp > c.merc.maxHp) c.merc.hp = c.merc.maxHp;
  const isGambitIcdReady = (gRule: any, icdFrames: number) => {
    if (typeof gRule.lastTick !== 'number') return true;
    if (gRule.lastTick > c.tick) {
      gRule.lastTick = -99;
      return true;
    }
    return (c.tick - gRule.lastTick) >= icdFrames;
  };
  const tryRunGambitMercHeal = () => {
    if (!c.merc || c.merc.hp <= 0) return false;
    for (const g of (Game.gambits || [])) {
      if (!g || !g.enabled || g.kind !== 'merc_heal') continue;
      if (!isGambitIcdReady(g, 18)) continue;
      const mercHpPct = (c.merc.hp / Math.max(1, c.merc.maxHp)) * 100;
      if (mercHpPct <= g.threshold) {
        if (drinkBeltPotion('merc', 'rejuv')) {
          g.lastTick = c.tick;
          pushLog(`Gambit【${getDynamicGambitLabel(g)}】触发：给随从喂下救命药水！`, 'text-amber-300');
          return true;
        } else if ((c.tick - (c._lastMercNoPotWarnTick || -999)) >= 125) {
          c._lastMercNoPotWarnTick = c.tick;
          pushLog(`⚠️ 随从生命已低于 ${g.threshold}% 阈值，但腰带大紫与超红药水均已耗尽，无法自动喂药！`, 'text-orange-300');
        }
      }
    }
    return false;
  };

  // 1. 瞬发保命与空间牵引 Gambit 评估
  for (const g of Game.gambits) {
    if (!g.enabled) continue;
    if (g.kind === 'evacuate') {
      const hpPct = (c.hero.hp / c.hero.maxHp) * 100;
      if (hpPct < g.threshold && c.belt.rejuv <= 0 && c.belt.heal <= 0) {
        if (ChronicleRuntime.triggerEmergencyTownPortal(true)) {
          c.hero.hp = c.hero.maxHp;
          c.hero.mana = c.hero.maxMana;
          c.merc.hp = c.merc.maxHp;
          c.belt = { rejuv: 4, heal: 4, mana: 4 };
          return;
        }
      }
    } else if (g.kind === 'self_heal' && isGambitIcdReady(g, 18)) {
      if ((c.hero.hp / c.hero.maxHp) * 100 <= g.threshold) {
        if (drinkBeltPotion('hero', 'rejuv')) {
          g.lastTick = c.tick;
          pushLog(`Gambit【${getDynamicGambitLabel(g)}】触发：瞬间恢复先驱生命与法力！`, 'text-purple-300');
        }
      }
    } else if (g.kind === 'self_mana' && isGambitIcdReady(g, 16)) {
      if (c.hero.maxMana > 0 && (c.hero.mana / c.hero.maxMana) * 100 <= g.threshold && c.belt.mana > 0) {
        if (drinkBeltPotion('hero', 'mana')) {
          g.lastTick = c.tick;
          pushLog(`Gambit【${getDynamicGambitLabel(g)}】触发：瞬饮腰带超蓝药水回充法力池！`, 'text-sky-300');
        }
      }
    } else if (g.kind === 'anti_affix_ward' && isGambitIcdReady(g, 50)) {
      const wardNeedsRefreshOrCleanse = typeof Stage7Runtime !== 'undefined' && (
        (Stage7Runtime.arcaneWardTicks || 0) <= 20 ||
        (Stage7Runtime.heroAmplifyTicks || 0) > 0 ||
        (typeof MonsterEcologyRuntime !== 'undefined' && MonsterEcologyRuntime.hasAnyCurseOrDot('hero'))
      );
      if (wardNeedsRefreshOrCleanse && Stage7Runtime.hasHighThreatAffixOnField() && (c.hero.hp / c.hero.maxHp) * 100 <= g.threshold) {
        Stage7Runtime.activateArcaneWard(c);
        g.lastTick = c.tick;
      }
    } else if (g.kind === 'merc_leash' && c.merc.hp > 0 && isGambitIcdReady(g, 48)) {
      // 承袭经典微操精髓：一脚 TP 把残血佣兵从狂热怪堆里拽回安全位，强制清空全场怪物攻击读条！
      if (mobProf.hasTeleport && (c.merc.hp / c.merc.maxHp) * 100 <= g.threshold) {
        const windingMobs = aliveEnemies.filter(e => e.elapsed >= 2);
        if (windingMobs.length > 0 && consumeTeleportChargeIfNeeded(mobProf)) {
          g.lastTick = c.tick;
          for (const em of aliveEnemies) em.elapsed = -6;
          c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.floor(c.merc.maxHp * 0.12));
          SoundFx.portalWhoosh();
          if (typeof StageBridge !== 'undefined') {
            StageBridge.portalFrames = Math.max(StageBridge.portalFrames || 0, 14);
            StageBridge.pops.push({ text: '✦TP拽回随从!', x: getActiveMercSpec().stageX, lane: 1, color: '#e879f9', ttl: 26 });
          }
          pushLog(`✦ Gambit【相位牵引】微操生效：紫光一闪将残血【${getActiveMercSpec().shortTab}】拽离包围圈，强制打断 ${windingMobs.length} 名怪物攻击读条！`, 'text-fuchsia-300 font-bold');
        }
      }
    } else if (g.kind === 'merc_heal') {
      tryRunGambitMercHeal();
    }
  }

  // 1.8 冰冻迟缓 (Chill)、刺客【影散】/圣堂【奉献圣地】与《瘟疫/治愈》净化灵气帧衰减及 v53 装备脉冲光环步进
  const hasShadowFadeCleanse = (c.shadowFadeTicks || 0) > 0;
  const hasConsecrationCleanse = (c.consecrationTicks || 0) > 0;
  const hasFieldSlowImmunity = hasShadowFadeCleanse || hasConsecrationCleanse;
  const hasPlagueCleansing = hasFieldSlowImmunity || (heroStats.cleansing_lr_proc || 0) > 0 || (heroStats.prayer_cleanse_aura || 0) > 0 || (c.merc.hp > 0 && ((mercStats.cleansing_lr_proc || 0) > 0 || (mercStats.prayer_cleanse_aura || 0) > 0));
  if (typeof ItemProcRuntime !== 'undefined') {
    ItemProcRuntime.stepItemAuras(c, aliveEnemies, heroStats, mercStats);
  }
  if ((heroStats.cannot_be_frozen || 0) > 0 || hasFieldSlowImmunity) {
    c.heroChillTicks = 0;
  } else if ((c.heroChillTicks || 0) > 0) {
    c.heroChillTicks = Math.max(0, c.heroChillTicks - (hasPlagueCleansing ? 3 : 1));
  }
  if (hasPlagueCleansing && typeof Stage7Runtime !== 'undefined' && Stage7Runtime.heroAmplifyTicks > 0) {
    Stage7Runtime.heroAmplifyTicks = Math.max(0, Stage7Runtime.heroAmplifyTicks - 2);
  }
  if (typeof MonsterEcologyRuntime !== 'undefined') {
    if (MonsterEcologyRuntime.stepAlliedCursesAndDots(c, heroStats, mercStats, hasPlagueCleansing)) {
      return;
    }
  }

  // v68/v75 战术瞬步冷却推进 + Gambit 速刷/保命模式自动战术机动协同
  if ((c.tacticalDashCdTicks || 0) > 0) c.tacticalDashCdTicks -= 1;
  if ((c.tacticalBuffTicks || 0) > 0) c.tacticalBuffTicks -= 1;
  const activeGambitMode = getActiveGambitPresetId(activeSlTick);
  if ((c.tacticalDashCdTicks || 0) <= 0 && aliveEnemies.length > 0) {
    if (activeGambitMode === 'speed' && aliveEnemies.some(e => e.isElite || e.isBoss)) {
      triggerTacticalManeuver();
    } else if (activeGambitMode === 'survival' && (c.hero.hp / Math.max(1, c.hero.maxHp)) < 0.72) {
      triggerTacticalManeuver();
    }
  }
  for (const em of aliveEnemies) {
    if ((em._hitFlashFrames || 0) > 0) em._hitFlashFrames -= 1;
  }

  // 2. 八专精异构 25fps 施法/武技帧状态推进（含苦修0蓝耗、圣堂裁决官FCR档位、秘术超频减帧、近战IAS折算与敌方血魔诅咒交互）
  if (c.hero.fhrLeft > 0) {
    c.hero.fhrLeft -= 1;
  } else {
    if (c.hero.state === 'idle') {
      const chosen = pickHeroSkillFromGambit(aliveEnemies, heroStats, mercStats);
      if (chosen) {
        const rawTotalF = calcMasteryActionFrames(chosen.kind, heroStats);
        const totalF = chosen.isManualCast ? Math.max(4, Math.floor(rawTotalF * 0.65)) : rawTotalF;
        const actionF = chosen.isManualCast ? 1 : Math.max(1, Math.floor(totalF * 0.46));
        c.hero.state = 'casting';
        c.hero.skillKind = chosen.kind;
        c.hero.skillName = chosen.name;
        c.hero.isBasicFallback = Boolean(chosen.isBasicFallback);
        c.hero.elapsed = 0;
        c.hero.totalF = totalF;
        c.hero.actionF = actionF;
        c.hero.fired = false;
        if ((heroStats.ks_blood_magic || 0) > 0) {
          if (chosen.mana > 0 && c.hero.hp > Math.ceil(c.hero.maxHp * 0.15)) {
            c.hero.hp = Math.max(1, c.hero.hp - Math.max(2, Math.round(c.hero.hp * 0.02)));
          }
        } else {
          c.hero.mana = Math.max(0, c.hero.mana - chosen.mana);
        }
        if ((heroStats.ks_blood_magic || 0) <= 0 && chosen.mana > 0 && c.heroCurses && (c.heroCurses.blood_mana || 0) > 0 && c.hero.hp > 2) {
          const bmCost = Math.min(c.hero.hp - 1, Math.max(2, Math.round(chosen.mana * 0.35)));
          c.hero.hp -= bmCost;
        }
      }
    }
    if (c.hero.state === 'casting') {
      c.hero.elapsed += 1;
      if (!c.hero.fired && c.hero.elapsed >= c.hero.actionF) {
        c.hero.fired = true;
        executeHeroSkill(c.hero.skillKind, aliveEnemies, heroStats, mercStats);
      }
      if (c.hero.elapsed >= c.hero.totalF) {
        c.hero.state = 'idle';
      }
    }
  }

  // 3. 四大异构契约随从 25fps 帧动作与阵亡确定性帧重整（严格响应暂停与倍速，取代违规 setTimeout）
  const mercSpec = getActiveMercSpec();
  c.merc.maxHp = mercStats.maxHp || 2700;
  if (c.merc.hp > c.merc.maxHp) c.merc.hp = c.merc.maxHp;
  if (c.merc.hp <= 0) {
    c.merc.reviveTicks = (typeof c.merc.reviveTicks === 'number' && c.merc.reviveTicks > 0) ? (c.merc.reviveTicks - 1) : 0;
    if (c.merc.reviveTicks <= 0) {
      c.merc.hp = c.merc.maxHp;
      c.merc.elapsed = 0;
      pushLog(`契约随从【${mercSpec.name}】已在营地祭司看护下重整旗鼓重返战线！`, 'text-emerald-300');
    }
  } else {
    // 四幕契约随从常驻战地体魄自愈 + A2祈祷光环全队百分比续航 + A5亚瑞特蛮族重装自愈
    if (c.tick % 10 === 0) {
      const baseRegenRatio = Game.mercType === 'act5_barbarian' ? 0.015 : (Game.mercType === 'act2_desert' ? 0.009 : 0.007);
      const naturalMercRegen = Math.max(10, Math.round(c.merc.maxHp * baseRegenRatio));
      c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + naturalMercRegen);
      if (Game.mercType === 'act2_desert' && mercStats.aura === 'prayer') {
        c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + Math.round(22 + c.hero.maxHp * 0.012));
        c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.round(24 + c.merc.maxHp * 0.012));
      }
    }

    if (c.merc.fhrLeft > 0) {
      c.merc.fhrLeft -= 1;
    } else {
      const rawMercF = mercSpec.isCaster
        ? calcSorcCastFrames(mercStats.faster_cast_rate || 25, false)
        : calcMercJabFrames(mercStats.increased_attack_speed, mercStats.wsm);
      c.merc.totalF = (heroStats.teleport_oskill || 0) > 0 ? Math.max(6, rawMercF - 1) : rawMercF;
      c.merc.actionF = Math.max(1, Math.floor(c.merc.totalF * 0.45));
      c.merc.elapsed += 1;
      if (c.merc.elapsed === c.merc.actionF) {
        const target = aliveEnemies[0];
        if (target && target.hp > 0) {
          if ((mercStats.open_wounds_chance_pct || 0) > 0 && Math.random() * 100 < mercStats.open_wounds_chance_pct) {
            target.openWoundsTicks = Math.max(target.openWoundsTicks || 0, 125);
          }

          c.merc.comboStep = ((c.merc.comboStep || 0) + 1) % 3;
          const isMercSigSkill = c.merc.comboStep === 0;
          c.merc.isSignatureCast = isMercSigSkill;

          if (Game.mercType === 'act3_ironwolf') {
            // 第三幕铁狼秘法师：常驻元素秘弹 + 每 3 击释放【★双生元素新星 / 极寒冰封球 / 炽炎陨星爆】全场轰击！
            c.merc.skillName = isMercSigSkill
              ? (mercStats.aura === 'glacial_ward' ? '★极寒冰封球' : (mercStats.aura === 'enchant_pack' ? '★炽炎陨星爆' : '★雷暴连锁新星'))
              : '元素穿透弹';
            if (mercStats.aura === 'static_breach' && target.hp > target.maxHp * 0.5) {
              const sCut = Math.max(1, Math.floor(target.hp * (isMercSigSkill ? 0.09 : 0.06)));
              target.hp = Math.max(Math.ceil(target.maxHp * 0.5), target.hp - sCut);
              c.recentDmgWindow.push({ tick: c.tick, dmg: sCut });
            }
            const targets = isMercSigSkill ? aliveEnemies : (mercStats.aura === 'glacial_ward' ? [target] : aliveEnemies.slice(0, 2));
            const sigMult = isMercSigSkill ? 1.48 : 1.0;
            const a3Elem = mercStats.aura === 'glacial_ward' ? 'cold' : (mercStats.aura === 'enchant_pack' ? 'fire' : 'light');
            for (const em of targets) {
              if (mercStats.aura === 'glacial_ward' && isMercSigSkill && !em.isBoss) {
                em.elapsed = Math.max(-6, em.elapsed - Math.round(em.totalF * 0.35));
              }
              const ri = calcEnemyEffectiveLightRes(em, heroStats, mercStats, a3Elem, 'merc');
              if (!ri.immune) {
                const mRaw = Math.round(randInt(mercStats.dmg[0], mercStats.dmg[1]) * sigMult);
                damageEnemy(em, Math.max(1, Math.floor(mRaw * (1 - ri.res / 100))), heroStats);
              }
            }
            if (isMercSigSkill && typeof StageBridge !== 'undefined') {
              const vfxKey = mercStats.aura === 'glacial_ward' ? 'vfx_frozen_orb' : (mercStats.aura === 'enchant_pack' ? 'vfx_meteor_fireball' : 'vfx_lightning_arc');
              StageBridge.pushBurstFx(vfxKey, 7.5, 1, { size: 58, maxAge: 13 });
            }
          } else if (Game.mercType === 'act1_rogue') {
            // 第一幕修女游侠：远程穿刺排箭 + 每 3 击释放【★内视破甲箭雨 / ★霜爆齐射】覆盖全排并削减敌方物抗！
            c.merc.skillName = isMercSigSkill
              ? (mercStats.aura === 'freezing_volley' ? '★极寒霜爆箭雨' : '★内视破甲箭雨')
              : '疾风穿刺箭';
            if (mercStats.aura === 'freezing_volley' || isMercSigSkill) {
              target.elapsed = Math.max(-4, target.elapsed - target.totalF * (isMercSigSkill ? 0.32 : 0.22));
            }
            const targets = isMercSigSkill ? aliveEnemies.slice(0, 3) : aliveEnemies.slice(0, 2);
            const sigMult = isMercSigSkill ? 1.45 : 1.0;
            for (const em of targets) {
              if (isMercSigSkill) em._rogueSightStrip = 10;
              const rawRogue = Math.round(randInt(mercStats.dmg[0], mercStats.dmg[1]) * sigMult);
              const riPhysR = calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'phys', 'merc');
              if (!riPhysR.immune) {
                const effR = Math.max(-20, riPhysR.res - (em._rogueSightStrip || 0));
                const physPart = Math.max(1, Math.floor(rawRogue * (1 - effR / 100)));
                damageEnemy(em, physPart, heroStats);
                const rogueLeechPct = (mercStats.life_leech_pct || 0) + ((em.lifeTapTicks || 0) > 0 ? 12 : 0);
                if (rogueLeechPct > 0 && c.merc.hp > 0) {
                  c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.max(1, Math.floor(physPart * (rogueLeechPct / 200))));
                }
              }
              if (mercStats.aura === 'flame_pierce' && em.hp > 0) {
                const riFireR = calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'fire', 'merc');
                if (!riFireR.immune) {
                  damageEnemy(em, Math.max(1, Math.floor(rawRogue * 0.32 * (1 - riFireR.res / 100))), heroStats);
                }
              }
            }
            if (isMercSigSkill && typeof StageBridge !== 'undefined') {
              StageBridge.pushBurstFx(mercStats.aura === 'freezing_volley' ? 'vfx_frozen_orb' : 'vfx_golden_arrow_volley', 7.45, 1, { size: 56, maxAge: 12 });
            }
          } else if (Game.mercType === 'act5_barbarian') {
            // 第五幕亚瑞特狂卫：重剑猛劈 + 每 3 击释放【★战吼震慑顺劈】双目标重斩并削弱敌方攻击与物抗！
            c.merc.skillName = isMercSigSkill ? '★战吼震慑顺劈' : '亚瑞特重劈';
            const targets = isMercSigSkill ? aliveEnemies.slice(0, 2) : [target];
            let totalDealt = 0;
            for (let ti = 0; ti < targets.length; ti++) {
              const em = targets[ti];
              if (isMercSigSkill) {
                em._mercBattleCryTicks = 100;
              }
              let dmg = Math.round(randInt(mercStats.dmg[0], mercStats.dmg[1]) * (isMercSigSkill ? (ti === 0 ? 1.58 : 1.05) : 1.0));
              if (Math.random() * 100 < (mercStats.crushing_blow_pct || 0) + (isMercSigSkill ? 12 : 0)) {
                const cbDiv = em.isUber ? 28 : (em.isBoss ? 18 : 9);
                dmg += Math.min(Math.floor(em.maxHp * 0.055), Math.floor(em.hp / cbDiv));
              }
              const riBarb = calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'phys', 'merc');
              if (!riBarb.immune) {
                const effPhys = Math.max(-35, riBarb.res - ((em._mercBattleCryTicks || 0) > 0 ? 10 : 0));
                const dealtB = Math.max(1, Math.floor(dmg * (1 - effPhys / 100) * ((heroStats.teleport_oskill || 0) > 0 ? 1.28 : 1.0)));
                damageEnemy(em, dealtB, heroStats);
                totalDealt += dealtB;
              }
            }
            const barbEffLeech = (mercStats.life_leech_pct || 0) + ((target.lifeTapTicks || 0) > 0 ? 14 : 0);
            if (barbEffLeech > 0 && c.merc.hp > 0 && totalDealt > 0) {
              c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.max(1, Math.floor(totalDealt * (barbEffLeech / 195))));
            }
            if (isMercSigSkill && typeof StageBridge !== 'undefined') {
              StageBridge.pushBurstFx('vfx_crimson_cleave', 7.25, 1, { size: 62, maxAge: 12 });
            }
          } else {
            // 第二幕沙漠枪卫：高速戳刺 + 每 3 击释放【★破阵穿云三连刺】贯穿前排并溅射次目标！
            c.merc.skillName = isMercSigSkill ? '★破阵穿云三连刺' : '疾风枪刺';
            const strikeMult = isMercSigSkill ? 1.55 : 1.0;
            let dmg = Math.round(randInt(mercStats.dmg[0], mercStats.dmg[1]) * strikeMult);
            if (Math.random() * 100 < (mercStats.crushing_blow_pct || 0) + (isMercSigSkill ? 10 : 0)) {
              const cbDiv = target.isUber ? 28 : (target.isBoss ? 18 : 9);
              dmg += Math.min(Math.floor(target.maxHp * 0.055), Math.floor(target.hp / cbDiv));
            }
            const tpAmpMerc = (heroStats.teleport_oskill || 0) > 0 ? 1.28 : 1.0;
            const rawMercHit = Math.round(dmg * tpAmpMerc);
            let dealtMerc = 0;
            const riMerc0 = calcEnemyEffectiveLightRes(target, heroStats, mercStats, 'phys', 'merc');
            if (!riMerc0.immune) {
              dealtMerc = Math.max(1, Math.floor(rawMercHit * (1 - Math.max(-30, riMerc0.res) / 100)));
              damageEnemy(target, dealtMerc, heroStats);
            }
            if (isMercSigSkill && aliveEnemies[1] && aliveEnemies[1].hp > 0) {
              const riMerc1 = calcEnemyEffectiveLightRes(aliveEnemies[1], heroStats, mercStats, 'phys', 'merc');
              if (!riMerc1.immune) {
                const pierceSplash = Math.max(1, Math.floor(rawMercHit * 0.65 * (1 - Math.max(-30, riMerc1.res) / 100)));
                damageEnemy(aliveEnemies[1], pierceSplash, heroStats);
                dealtMerc += pierceSplash;
              }
            }
            const spearEffLeech = (mercStats.life_leech_pct || 0) + ((target.lifeTapTicks || 0) > 0 ? 14 : 0);
            if (dealtMerc > 0 && spearEffLeech > 0 && c.merc.hp > 0) {
              const leeched = Math.max(1, Math.floor(dealtMerc * (spearEffLeech / 195)));
              c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + leeched);
            }
            if (isMercSigSkill && typeof StageBridge !== 'undefined') {
              StageBridge.pushBurstFx('vfx_lightning_javelin', 7.25, 1, { size: 54, maxAge: 11 });
            }
          }
          if (typeof ItemProcRuntime !== 'undefined') {
            const remEnemies = aliveEnemies.filter(x => x.hp > 0);
            if (remEnemies.length > 0) ItemProcRuntime.onMercActionHit(remEnemies[0], remEnemies, heroStats, mercStats);
          }
        }
      }
      if (c.merc.elapsed >= c.merc.totalF) c.merc.elapsed = 0;
    }
  }

  // 3.5 死灵钢铁石魔前排打击与双专精异构资源（热量超频 / 苦修怒气 / 女武神 / 德鲁伊兽群）帧步进
  if (typeof ChronicleRuntime !== 'undefined') {
    ChronicleRuntime.stepHeterogeneousResources(aliveEnemies, heroStats, mercStats);
  }

  // 4. 怪物攻击（按随从站位仇恨权重分配：A5蛮卫82%嘲讽 > A2米山68% > A3铁狼34% > A1游侠22%）与 FHR 硬直检定
  const timeSlowMult = (c.timeDilationTicks || 0) > 0 ? 0.68 : 1.0;
  const durielFreezeMult = (heroStats.mi_duriel_holy_freeze || 0) > 0 ? 0.72 : 1.0;
  const speedFactor = (1 + Game.atlasRanks.at_rune_echo * 0.12) * (mercStats.enemySlowFactor || 1.0) * timeSlowMult * durielFreezeMult;
  const baselineWeakenPct = Math.min(25, Math.max(0, heroStats.enemy_dmg_weaken_pct || 0));
  for (const e of aliveEnemies) {
    if (e.hp <= 0) continue;
    e.elapsed += speedFactor * ((e.decrepifySlowTicks || 0) > 0 ? 0.70 : 1.0);
    if (e.elapsed >= e.totalF) {
      e.elapsed = 0;
      // 远程弓弩/吹箭/魅魔具备绕过前排随从直接狙击后排主角的战术威胁；普通难度适度收束绕排与必中咒毒压力以平滑第三幕体验
      const isNormalDiffCombat = getActiveDifficultySpec().id === 'normal';
      const baseAggro = mercSpec.aggroProb || 0.68;
      const effSnipe = e.snipeProb ? (isNormalDiffCombat ? e.snipeProb * 0.55 : e.snipeProb) : 0;
      const effMercAggro = effSnipe > 0 ? Math.max(0.24, baseAggro * (1 - effSnipe)) : (e.bypassDef ? baseAggro * (isNormalDiffCombat ? 0.86 : 0.72) : baseAggro);
      const pierceBoth = Boolean(e.pierceAllies && c.merc.hp > 0);
      const hitMerc = !pierceBoth && c.merc.hp > 0 && Math.random() < effMercAggro;
      const cryWeakenPct = (e.weakenTicks || 0) > 0
        ? (e.weakenPct || 0) * ((e.isBoss || e.isUber) ? (e.weakenBossEff ?? 0.5) : 1.0)
        : 0;
      const mergedWeakenPct = Math.min(25, Math.max(baselineWeakenPct, cryWeakenPct));
      const enemyAtkMult = (mercStats.enemyDmgReductionFactor || 1.0) * (1 - mergedWeakenPct / 100);
      let raw = Math.max(1, Math.round(randInt(e.atkDmg[0], e.atkDmg[1]) * enemyAtkMult * ((e.decrepifySlowTicks || 0) > 0 ? 0.80 : 1.0)));

      if (e.projStyle && typeof StageBridge !== 'undefined') {
        StageBridge.pushEnemyProjectileFx(e, hitMerc ? 'merc' : 'hero', e.projStyle, e.projColor);
      }

      // v87 修复：敌方咒术必须随攻击真正命中对应目标后结算（闪避/格挡/偏斜不再被强挂诅咒；打在前排随从身上的攻击仅检定随从，不再跨排偷挂后排主角！）
      const effCurseChance = (e.curseChance || 0.45) * (isNormalDiffCombat ? 0.68 : 1.0);
      const tryInflictHitCurseOn = (whoTarget: 'hero' | 'merc') => {
        if (e.cursePool && e.cursePool.length > 0 && Math.random() < effCurseChance) {
          const poolForWho = whoTarget === 'merc' ? e.cursePool.filter((ck: string) => ck !== 'blood_mana') : e.cursePool;
          if (poolForWho.length > 0) {
            const pickedCurse = poolForWho[randInt(0, poolForWho.length - 1)];
            MonsterEcologyRuntime.inflictCurse(e, whoTarget, pickedCurse, heroStats, mercStats);
          }
        }
      };

      const calcMercMitigatedIncomingHit = (rawIncoming: number, isPierceBeam: boolean) => {
        const affMerc = e.affixIds || [];
        const mercHitElem = affMerc.includes('fire_enchanted') ? 'fire'
          : (affMerc.includes('lightning_enchanted') ? 'light'
          : (affMerc.includes('cold_enchanted') || affMerc.includes('holy_freeze') ? 'cold'
          : (e.atkElem || 'phys')));
        const mercPhysDr = Math.max(-35, Math.min(50, (mercStats.damage_reduced_pct || 0) - MonsterEcologyRuntime.getCursePhysDrStrip('merc')));
        if (mercHitElem === 'phys') {
          return Math.max(1, Math.floor(rawIncoming * (1 - mercPhysDr / 100)));
        }
        const mercResMap: Record<string, number> = {
          light: mercStats.lightning_resist ?? mercStats.all_resistances ?? 45,
          fire: mercStats.fire_resist ?? mercStats.all_resistances ?? 45,
          cold: mercStats.cold_resist ?? mercStats.all_resistances ?? 45,
          poison: mercStats.poison_resist ?? mercStats.all_resistances ?? 45
        };
        const lrStripMerc = typeof MonsterEcologyRuntime.getCurseLowerResistStrip === 'function'
          ? MonsterEcologyRuntime.getCurseLowerResistStrip('merc')
          : 0;
        const convStripMerc = affMerc.includes('conviction') ? 28 : 0;
        const effMercRes = Math.max(-60, Math.min(mercStats.max_resist_cap || 75, (mercResMap[mercHitElem] ?? 45) - lrStripMerc - convStripMerc));
        // 75%满抗 -> 0.42x 元素伤，50%抗 -> 0.62x，0%抗 -> 1.02x，负抗按比例放大；物理诅咒(伤害加深/衰老)绝不错误放大纯元素部分
        const mercElemMult = Math.max(0.22, 1.02 - effMercRes * 0.008);
        const isPureSpellOrBeam = Boolean(e.bypassDef || isPierceBeam);
        const physRatio = isPureSpellOrBeam ? 0.20 : 0.50;
        const elemRatio = 1 - physRatio;
        const physMitMult = 1 - (isPureSpellOrBeam ? Math.max(-12, mercPhysDr) : mercPhysDr) / 100;
        return Math.max(1, Math.floor(rawIncoming * (physRatio * physMitMult + elemRatio * mercElemMult)));
      };
      const curDiffIdForMerc = getActiveDifficultySpec().id;
      const mercReviveFrames = curDiffIdForMerc === 'hell' ? 250 : (curDiffIdForMerc === 'nightmare' ? 200 : 150);

      // 贯通攻击（电鬼幽冥电束 / 恐惧魔君红电）顺带灼击前排随从（现真实结算随从电/火抗性与物免）
      if (pierceBoth && c.merc.hp > 0) {
        const splashMerc = calcMercMitigatedIncomingHit(Math.round(raw * 0.58), true);
        c.merc.hp = Math.max(0, c.merc.hp - splashMerc);
        if (c.merc.hp > 0) tryRunGambitMercHeal();
        if (c.merc.hp === 0) {
          c.merc.reviveTicks = mercReviveFrames;
          MonsterEcologyRuntime.cleanseTarget('merc', 'full');
          pushLog(`契约随从【${mercSpec.name}】在贯通雷焰下力战负伤退场（${(mercReviveFrames / 25).toFixed(0)}s后重整归队，也可点击顶栏「🪙买活」立即复活）！`, 'text-red-400');
        }
      }

      if (hitMerc) {
        if (!e.bypassDef && (mercSpec.dodgePct || 0) > 0 && Math.random() * 100 < mercSpec.dodgePct) {
          StageBridge.pops.push({ text: '游侠侧闪!', x: mercSpec.stageX, lane: 1, color: '#fde68a', ttl: 16 });
          continue;
        }
        const mercCth = e.bypassDef ? 1.0 : calcMonsterHitChance(e.lvl, heroStats.heroLevel || 85, mercStats.defense || 920, e.isBoss, e.isElite);
        if (!e.isUber && !e.bypassDef && Math.random() > mercCth) {
          if (Math.random() < 0.45) StageBridge.pops.push({ text: '重甲偏斜!', x: mercSpec.stageX, lane: 2, color: '#94a3b8', ttl: 15 });
          continue;
        }
        if ((mercStats.cleansing_lr_proc || 0) > 0 && Math.random() < 0.35) {
          for (const em of aliveEnemies) em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, 250);
          if (typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '☣瘟疫降抗!', x: mercSpec.stageX, lane: 0, color: '#a3e635', ttl: 20 });
        }
        if (typeof ItemProcRuntime !== 'undefined') {
          ItemProcRuntime.onUnitStruck('merc', e, aliveEnemies.filter(x => x.hp > 0), heroStats, mercStats);
        }
        if (typeof Stage7Runtime !== 'undefined') raw = Stage7Runtime.modifyEnemyOutgoingHit(e, raw, 'merc', heroStats, mercStats);
        tryInflictHitCurseOn('merc');
        const mercFinal = calcMercMitigatedIncomingHit(raw, false);
        c.merc.hp = Math.max(0, c.merc.hp - mercFinal);
        if (e.dotKind && Math.random() < (e.dotChance || 0.45)) {
          MonsterEcologyRuntime.inflictDot(e, 'merc', e.dotKind, raw, heroStats, mercStats);
        }
        if (c.merc.hp > 0) tryRunGambitMercHeal();
        if (c.merc.hp === 0) {
          c.merc.reviveTicks = mercReviveFrames;
          MonsterEcologyRuntime.cleanseTarget('merc', 'full');
          pushLog(`契约随从【${mercSpec.name}】力战负伤退场（光环暂断，${(mercReviveFrames / 25).toFixed(0)}s后免费归队，或点「🪙买活」/按[4]立即复活）！`, 'text-red-400');
        }
      } else {
        if ((heroStats.teleport_oskill || 0) > 0 && Math.random() < 0.24) {
          StageBridge.pops.push({ text: '✦谜团折跃!', x: 2.25, lane: 0, color: '#c084fc', ttl: 20 });
          continue;
        }
        // 物理/弓箭攻击检定护甲闪避 (AR vs Total Defense)；普通难度穿透法术保留基础闪避余地，噩梦/地狱无视物理护甲直检元素抗性
        const rawHeroCth = calcMonsterHitChance(e.lvl, heroStats.heroLevel || 85, heroStats.total_defense || 400, e.isBoss, e.isElite);
        const heroCth = e.bypassDef ? (isNormalDiffCombat ? Math.min(0.76, rawHeroCth + 0.14) : 1.0) : rawHeroCth;
        if (!e.isUber && (!e.bypassDef || isNormalDiffCombat) && Math.random() > heroCth) {
          if (Math.random() < 0.5) StageBridge.pops.push({ text: '护甲偏斜!', x: 2.35, lane: 2, color: '#cbd5e1', ttl: 16 });
          continue;
        }
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.tryMasteryBlockOrParry(e, heroStats)) {
          if (ChronicleRuntime._lastDefenseWasBlock && typeof ItemProcRuntime !== 'undefined') {
            ItemProcRuntime.onUnitStruck('hero', e, aliveEnemies.filter(x => x.hp > 0), heroStats, mercStats);
          }
          continue;
        }
        if (typeof ChronicleRuntime === 'undefined' && !e.bypassDef && (heroStats.shield_block_pct || 0) > 0 && Math.random() * 100 < heroStats.shield_block_pct) {
          StageBridge.pops.push({ text: '盾牌格挡!', x: 2.3, lane: 1, color: '#e3c678', ttl: 18 });
          if (typeof ItemProcRuntime !== 'undefined') {
            ItemProcRuntime.onUnitStruck('hero', e, aliveEnemies.filter(x => x.hp > 0), heroStats, mercStats);
          }
          continue;
        }
        const tacDodgeAdd = ((c.tacticalBuffTicks || 0) > 0 && c.tacticalBuffMode === 'evade') ? 35 : 0;
    const effDodgePct = Math.min(82, (heroStats.dex_dodge_pct || 0) + tacDodgeAdd);
    if ((!e.isUber || tacDodgeAdd > 0) && effDodgePct > 0 && Math.random() * 100 < (e.bypassDef ? effDodgePct * 0.65 : effDodgePct)) {
          if (Math.random() < 0.6 && typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: '⚡身法闪避!', x: 2.32, lane: 1, color: '#67e8f9', ttl: 17 });
          }
          continue;
        }
        if (typeof Stage7Runtime !== 'undefined') raw = Stage7Runtime.modifyEnemyOutgoingHit(e, raw, 'hero', heroStats, mercStats);
        tryInflictHitCurseOn('hero');
        if ((e.manaBurnPct || 0) > 0 && getActiveMasteryKey() !== 'zealot_penitent') {
          c.hero.mana = Math.max(0, c.hero.mana - Math.round(c.hero.maxMana * e.manaBurnPct));
        }
        const cursePhysStrip = MonsterEcologyRuntime.getCursePhysDrStrip('hero');
        const maxDrCap = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.getActiveSlot()?.primaryMastery === 'shadow_assassin') ? 60 : 50;
        const dr = Math.max(-60, Math.min(maxDrCap, (heroStats.damage_reduced_pct || 0) - cursePhysStrip));
        // 按怪物元素属性（火强/电强/安姐剧毒/督瑞尔极寒/红电）真实查表结算主角对应火/冰/电/毒抗性减免！
        applyHeroEtherealWear('armor');
        if ((heroStats.cleansing_lr_proc || 0) > 0 && Math.random() < 0.35) {
          for (const em of aliveEnemies) em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, 250);
          if (typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '☣瘟疫降抗!', x: 2.35, lane: 0, color: '#a3e635', ttl: 20 });
        }
        const affList = e.affixIds || [];
        const hitElem = affList.includes('fire_enchanted') ? 'fire'
          : (affList.includes('lightning_enchanted') ? 'light'
          : (affList.includes('cold_enchanted') || affList.includes('holy_freeze') ? 'cold'
          : (e.atkElem || 'phys')));
        if (hitElem === 'cold') {
          const chillImmuneNow = (heroStats.cannot_be_frozen || 0) > 0 || (c.shadowFadeTicks || 0) > 0 || (c.consecrationTicks || 0) > 0 || (c.heroCleanseWardTicks || 0) > 0;
          if (!chillImmuneNow) {
            c.heroChillTicks = Math.max(c.heroChillTicks || 0, hasPlagueCleansing ? 45 : 100);
            if (Math.random() < 0.45 && typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: '❄️冰冻迟缓!', x: 2.3, lane: 0, color: '#38bdf8', ttl: 20 });
            }
          } else if (Math.random() < 0.35 && typeof StageBridge !== 'undefined') {
            const freezeBlockLabel = (c.shadowFadeTicks || 0) > 0 ? '🗡影散免冻!' : ((c.consecrationTicks || 0) > 0 ? '✝圣地免冻!' : '🛡无法冰冻!');
            StageBridge.pops.push({ text: freezeBlockLabel, x: 2.3, lane: 0, color: '#67e8f9', ttl: 18 });
          }
        }
        let finalDmg = 1;
        if (hitElem === 'phys') {
          finalDmg = Math.max(1, Math.floor(raw * (1 - dr / 100)));
        } else {
          const resMap = {
            light: heroStats.lightning_resist ?? 0,
            fire: heroStats.fire_resist ?? 0,
            cold: heroStats.cold_resist ?? 0,
            poison: heroStats.poison_resist ?? 0
          };
          const targetRes = resMap[hitElem] ?? heroStats.lightning_resist ?? 0;
          // 混合打击：45% 物理（吃物免 DR）+ 55% 元素（按 75% 标准抗性归一化减免，负抗如安头 -30% 火抗将承受更高火焰伤害！）
          const physPart = raw * 0.45 * (1 - dr / 100);
          const elemMult = Math.max(0.15, (100 - targetRes) / 35); // 75%抗 -> 0.71x, 0%抗 -> 2.85x? 等比例校准使 75%抗=0.82x、0%抗=1.25x、-50%抗=1.55x
          const calibratedElemMult = targetRes >= 75
            ? Math.max(0.25, 0.85 - (targetRes - 75) * 0.02)
            : (0.85 + ((75 - targetRes) / 100) * 0.62);
          const elemPart = raw * 0.55 * calibratedElemMult;
          finalDmg = Math.max(1, Math.floor(physPart + elemPart));
        }
        if (Boolean(InvariantAuditorCore) && InvariantAuditorCore.traceFormulaEnabled) {
          InvariantAuditorCore.recordIncomingTrace({
            attacker: e.name, cthPct: Math.round(heroCth * 100), totalDef: heroStats.total_defense || 400,
            rawHit: raw, hitElem, drPct: dr, elemRes: hitElem === 'phys' ? dr : (({ light: heroStats.lightning_resist, fire: heroStats.fire_resist, cold: heroStats.cold_resist, poison: heroStats.poison_resist })[hitElem] ?? 0),
            finalDmg, cbf: (heroStats.cannot_be_frozen || 0) > 0
          });
        }
        // 0.8) v66 校准【审判官封印阵 (Inquisitor Seal)】定额伤害吸收：单次最多吸收该击 45% 伤害且遵循等级曲线，克制高频弹幕同时杜绝 1 滴血无敌站桩！
        if (((c.inquisitorSealTicks || 0) > 0 || (heroStats.flat_shield_ward || 0) > 0) && finalDmg > 1) {
          const sealFlat = ((c.inquisitorSealTicks || 0) > 0 ? Math.round(20 + (heroStats.heroLevel || 60) * 1.45) : 0) + Math.max(0, Math.round(heroStats.flat_shield_ward || 0));
          const sealHitCap = Math.floor(finalDmg * 0.45);
          const absorbedSeal = Math.min(finalDmg - 1, sealHitCap, sealFlat);
          if (absorbedSeal > 0) {
            finalDmg = Math.max(1, finalDmg - absorbedSeal);
            if (Math.random() < 0.30 && typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: `🔯审判阵-${absorbedSeal}`, x: 2.34, lane: 1, color: '#fbbf24', ttl: 16 });
            }
          }
        }
        // 1) 苍穹司祭【雷云能量护盾】与 120 精力【赫拉迪姆冥思护盾】法力抵伤（取最高护盾比例，保留15%施法底蓝不哑火，1点伤害仅耗0.8法力）
        const activeStormRatio = (c.stormShieldTicks || 0) > 0 ? (c.stormShieldRatio || 0.25) : 0;
        const activeMedEsRatio = heroStats.meditation_es_ratio || 0;
        const effEsRatio = Math.max(activeStormRatio, activeMedEsRatio);
        const manaFloor = Math.max(6, Math.floor((c.hero.maxMana || 100) * 0.15));
        if (effEsRatio > 0 && c.hero.mana > manaFloor) {
          const rawAbsorb = Math.floor(finalDmg * effEsRatio);
          const maxAbsorbByMana = Math.floor((c.hero.mana - manaFloor) / 0.8);
          const absorbedByEs = Math.max(0, Math.min(rawAbsorb, maxAbsorbByMana));
          if (absorbedByEs > 0) {
            c.hero.mana = Math.max(0, c.hero.mana - Math.max(1, Math.round(absorbedByEs * 0.8)));
            finalDmg = Math.max(1, finalDmg - absorbedByEs);
            if (Math.random() < 0.28 && typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: `🔮冥思盾-${absorbedByEs}`, x: 2.38, lane: 0, color: '#c084fc', ttl: 16 });
            }
          }
        }
        // 1.5) v53 ★基石【心灵昇华 Mind Over Matter】法力分摊（1点法力抵消 1.6 点伤害，保留 10% 底蓝）
        const momPct = Math.min(55, heroStats.ks_mind_over_matter || 0);
        const momFloor = Math.max(5, Math.floor((c.hero.maxMana || 100) * 0.10));
        if (momPct > 0 && c.hero.mana > momFloor && finalDmg > 1) {
          const wantMom = Math.floor(finalDmg * (momPct / 100));
          const maxMomByMana = Math.floor((c.hero.mana - momFloor) * 1.6);
          const momAbsorbed = Math.max(0, Math.min(wantMom, maxMomByMana));
          if (momAbsorbed > 0) {
            c.hero.mana = Math.max(0, c.hero.mana - Math.max(1, Math.round(momAbsorbed / 1.6)));
            finalDmg = Math.max(1, finalDmg - momAbsorbed);
            if (Math.random() < 0.32 && typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: `★心灵昇华-${momAbsorbed}`, x: 2.36, lane: 0, color: '#a5b4fc', ttl: 16 });
            }
          }
        }
        // 2) 死灵白骨护甲 / 德鲁伊极地飓风甲 / 苦修血气护盾 吸收伤害
        if ((c.hero.absorbShield || 0) > 0) {
          const absorbed = Math.min(c.hero.absorbShield, finalDmg);
          c.hero.absorbShield -= absorbed;
          finalDmg -= absorbed;
          if (absorbed > 0 && Math.random() < 0.4 && typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: `🛡护盾-${absorbed}`, x: 2.4, lane: 1, color: '#67e8f9', ttl: 16 });
          }
        }
        if ((e._mercBattleCryTicks || 0) > 0) {
          e._mercBattleCryTicks = Math.max(0, e._mercBattleCryTicks - 12);
          finalDmg = Math.max(1, Math.round(finalDmg * 0.86));
        }
        const gambitTakenMult = GAMBIT_PRESET_SPECS[getActiveGambitPresetId(activeSlTick)]?.dmgTakenMult ?? 1.0;
        if (gambitTakenMult !== 1.0) {
          finalDmg = Math.max(1, Math.round(finalDmg * gambitTakenMult));
        }
        const struckProcRes = (typeof ItemProcRuntime !== 'undefined')
          ? ItemProcRuntime.onUnitStruck('hero', e, aliveEnemies.filter(x => x.hp > 0), heroStats, mercStats)
          : { skipFhr: false };
        c.hero.hp = Math.max(0, c.hero.hp - finalDmg);
        const effAffs = e.affixIds || [];
        const procDotKind = e.dotKind || (effAffs.includes('poison_enchanted') ? 'poison' : (effAffs.includes('fire_enchanted') ? 'burn' : null));
        const effHeroDotChance = (e.dotChance || 0.45) * (isNormalDiffCombat ? 0.68 : 1.0);
        if (procDotKind && Math.random() < effHeroDotChance) {
          MonsterEcologyRuntime.inflictDot(e, 'hero', procDotKind, raw, heroStats, mercStats);
          if (e.altDotKind && Math.random() < 0.45) {
            MonsterEcologyRuntime.inflictDot(e, 'hero', e.altDotKind, Math.round(raw * 0.7), heroStats, mercStats);
          }
        }

        if (c.hero.hp <= 0) {
          handleHeroDefeat(e.name);
          return;
        }
        // 受击超过阈值触发 FHR 硬直（内置 25 帧 1.0s 硬直保护窗 + 影散霸体减免，杜绝伤害加深期间被群怪连环打断前摇导致 DPS 断崖归零）
        const fhrIcdReady = typeof c._lastHeroFhrTick !== 'number' || c._lastHeroFhrTick > c.tick || (c.tick - c._lastHeroFhrTick) >= 25;
        const fhrDmgGate = (c.shadowFadeTicks || 0) > 0 ? (c.hero.maxHp / 6) : (c.hero.maxHp / 12);
        const fhrTriggerProb = (c.shadowFadeTicks || 0) > 0 ? 0.20 : 0.42;
        if (!struckProcRes.skipFhr && fhrIcdReady && finalDmg >= fhrDmgGate && Math.random() < fhrTriggerProb) {
          c._lastHeroFhrTick = c.tick;
          const fhrF = calcSorcFhrFrames(heroStats.faster_hit_recovery);
          const interrupted = c.hero.state === 'casting' && !c.hero.fired;
          c.hero.fhrLeft = fhrF;
          c.hero.state = 'idle';
          if (interrupted) {
            pushLog(`受击重创 (-${finalDmg} HP) 触发 ${fhrF} 帧硬直，先驱招式前摇被打断！`, 'text-orange-300');
          }
        }
      }
    }
  }

  // 清理超过 5 秒（125 帧）的 DPS 滑动窗口
  const cutoff = c.tick - 125;
  while (c.recentDmgWindow.length > 0 && c.recentDmgWindow[0].tick < cutoff) {
    c.recentDmgWindow.shift();
  }
  // 每 100 帧 (4.0 秒) 自动触发静默不变量看门狗巡检
  if (c.tick > 0 && c.tick % 100 === 0 && Boolean(InvariantAuditorCore)) {
    InvariantAuditorCore.runInvariantAudit(true);
  }
}


export const ItemProcRuntime: any = {
  _inProc: false,
  lastTickByProc: {},
  totalProcTriggers: 0,
  lastProcSummary: '',

  canFire(procKey, icdTicks = 10) {
    if (!Game.combat) return false;
    const now = Game.combat.tick || 0;
    if (this.lastTickByProc[procKey] && this.lastTickByProc[procKey] <= now && now - this.lastTickByProc[procKey] < icdTicks) return false;
    this.lastTickByProc[procKey] = now;
    return true;
  },

  recordProc(label, colorCls = 'text-amber-300') {
    this.totalProcTriggers += 1;
    this.lastProcSummary = label;
    if (Game.combat && (this.totalProcTriggers <= 4 || this.totalProcTriggers % 3 === 1)) {
      pushLog(`⚡【圣物威能】${label}`, colorCls);
    }
  },

  getActiveRelicBadges(heroStats, mercStats, forMerc = false) {
    const st = forMerc ? (mercStats || {}) : (heroStats || {});
    const badges = [];
    if (!forMerc) {
      if ((st.ks_elem_overload || 0) > 0) {
        const profNow = typeof getActiveDamageProfile === 'function' ? getActiveDamageProfile() : { elem: 'light' };
        const elemActive = (profNow.elem !== 'phys') || Boolean(profNow.altElem);
        badges.push(elemActive
          ? ['★元素超载×1.38', 'border-fuchsia-500/70 bg-purple-950/90 text-fuchsia-200']
          : ['★元素超载(纯物无加成)', 'border-amber-600/70 bg-stone-900 text-amber-300']);
      }
      if ((st.ks_mind_over_matter || 0) > 0) badges.push([`★心灵昇华${st.ks_mind_over_matter}%`, 'border-indigo-400/70 bg-indigo-950/90 text-indigo-200']);
      if ((st.ks_charge_preserve_pct || 0) > 0) badges.push([`★无相聚气${st.ks_charge_preserve_pct}%`, 'border-teal-400/70 bg-teal-950/90 text-teal-200']);
      if ((st.ks_blood_magic || 0) > 0) badges.push(['★血肉祭礼0蓝', 'border-rose-500/70 bg-rose-950/90 text-rose-200']);
      if ((st.ks_merc_bond || 0) > 0 || (mercStats && mercStats.ks_merc_bond_active)) badges.push(['★授印同心×1.65', 'border-amber-400/70 bg-amber-950/90 text-amber-200']);
    } else if (st.ks_merc_bond_active) {
      badges.push(['★同心强化×1.65', 'border-amber-400/70 bg-amber-950/90 text-amber-200']);
    }
    if ((st.holy_shock_aura_lvl || 0) > 0) badges.push([`⚡神圣冲击Lv.${st.holy_shock_aura_lvl}`, 'border-sky-400/70 bg-sky-950/90 text-sky-200']);
    if ((st.redemption_aura_lvl || 0) > 0) badges.push([`🔥救赎Lv.${st.redemption_aura_lvl}`, 'border-orange-400/70 bg-orange-950/90 text-orange-200']);
    if ((st.sanctuary_aura_lvl || 0) > 0) badges.push([`✴庇护星环Lv.${st.sanctuary_aura_lvl}`, 'border-cyan-300/70 bg-cyan-950/90 text-cyan-100']);
    if ((st.prayer_cleanse_aura || 0) > 0) badges.push(['🌿祈祷净化', 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200']);
    if ((st.proc_decrepify_on_hit || 0) > 0 || (st.proc_decrepify_when_struck || 0) > 0) badges.push(['💀衰老破物免', 'border-stone-400/70 bg-stone-900 text-stone-200']);
    if ((st.proc_lifetap_on_hit || 0) > 0) badges.push(['🩸偷取生命', 'border-red-500/70 bg-red-950/90 text-red-200']);
    if ((st.proc_frozen_orb_on_hit || 0) + (st.proc_frozen_orb_on_cast || 0) > 0) badges.push(['❄️冰封球CtC', 'border-cyan-400/70 bg-cyan-950/90 text-cyan-200']);
    if ((st.proc_firestorm_on_hit || 0) + (st.proc_meteor_on_cast || 0) > 0) badges.push(['🔥火风暴CtC', 'border-orange-500/70 bg-orange-950/90 text-orange-200']);
    if ((st.proc_poison_nova_on_kill || 0) + (st.proc_poison_nova_when_struck || 0) > 0) badges.push(['☣剧毒新星CtC', 'border-lime-500/70 bg-lime-950/90 text-lime-200']);
    if ((st.proc_phoenix_chaos_on_hit || 0) > 0) badges.push(['🦅马赛克混沌', 'border-amber-400/70 bg-amber-950/90 text-amber-200']);
    if ((st.proc_chain_lightning_on_hit || 0) + (st.proc_chain_lightning_on_kill || 0) > 0) badges.push(['⚡雷暴链CtC', 'border-sky-400/70 bg-sky-950/90 text-sky-200']);
    return badges.slice(0, 6);
  },

  calcProcSpellDamage(baseVal, heroStats, mercStats, target, procElem = 'magic', attackerWho: 'hero' | 'merc' = 'hero') {
    const heroLvl = (heroStats && heroStats.heroLevel) || 85;
    const lvlSc = calcHeroLevelDamageScale(heroLvl);
    const sk = getEffectiveHeroSkillBonus(heroStats || {});
    const skMult = 1 + sk * 0.065;
    const ksMult = 1 + Math.min(1.5, ((heroStats && heroStats.keystone_synergy_pct) || 0) / 160);
    const overloadMult = (attackerWho === 'hero' && procElem !== 'phys' && heroStats && (heroStats.ks_elem_overload || 0) > 0) ? 1.32 : 1.0;
    const ri = target ? calcEnemyEffectiveLightRes(target, heroStats, mercStats, procElem, attackerWho) : { res: 25, immune: false };
    if (ri.immune) return 0;
    const raw = baseVal * lvlSc * skMult * ksMult * overloadMult;
    return Math.max(12, Math.round(raw * (1 - Math.min(90, ri.res) / 100)));
  },

  onHeroActionHit(kind, isMartial, aliveEnemies, heroStats, mercStats) {
    if (this._inProc || !aliveEnemies || aliveEnemies.length === 0) return;
    const lead = aliveEnemies[0];
    if (!lead) return;

    // 偷取生命诅咒实时回血（无视红门吸血惩罚！）
    if ((lead.lifeTapTicks || 0) > 0 && Game.combat && Game.combat.hero.hp > 0) {
      const tapHeal = Math.max(12, Math.round(Game.combat.hero.maxHp * 0.055));
      Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + tapHeal);
    }

    this._inProc = true;
    try {
      // 1) 衰老诅咒 (死神丧钟等)
      const decProb = heroStats.proc_decrepify_on_hit || 0;
      if (decProb > 0 && Math.random() * 100 < decProb && this.canFire('hero_decrep', 14)) {
        for (const em of aliveEnemies) em.decrepifySlowTicks = Math.max(em.decrepifySlowTicks || 0, 225);
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_necrotic_curse', 7.4, 1, { size: 76, maxAge: 18 });
          StageBridge.pops.push({ text: '💀衰老破物免-50%!', x: 7.4, lane: 0, color: '#cbd5e1', ttl: 24 });
        }
        this.recordProc('触发【衰老诅咒】：敌群物理抗性 -50% 且行动迟缓 30%！', 'text-stone-300 font-semibold');
      }

      // 2) 卓古拉之握：偷取生命诅咒
      const tapProb = heroStats.proc_lifetap_on_hit || 0;
      if (tapProb > 0 && Math.random() * 100 < tapProb && this.canFire('hero_lifetap', 16)) {
        for (const em of aliveEnemies) em.lifeTapTicks = Math.max(em.lifeTapTicks || 0, 250);
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_crimson_cleave', 7.3, 1, { size: 70, maxAge: 16 });
          StageBridge.pops.push({ text: '🩸偷取生命血咒!', x: 7.3, lane: 1, color: '#f87171', ttl: 24 });
        }
        this.recordProc('触发【偷取生命血咒】：攻击受咒恶魔每次直回 5.5% 最大生命！', 'text-rose-300 font-semibold');
      }

      // 3) 裂隙 / 混沌 / 死亡深度 / 夜翼 / 冰刻面：极寒冰封球
      const orbProb = (heroStats.proc_frozen_orb_on_hit || 0) + (heroStats.proc_frozen_orb_on_cast || 0);
      if (orbProb > 0 && Math.random() * 100 < orbProb && this.canFire('hero_forb', 11)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(365, heroStats, mercStats, em, 'cold');
          if (d > 0) {
            em.elapsed = Math.max(-10, em.elapsed - em.totalF * 0.24);
            damageEnemy(em, d, heroStats);
          }
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_frozen_orb', 7.5, 1, { size: 84, maxAge: 20, rotSpeed: 0.24 });
          StageBridge.pops.push({ text: '❄️圣物·极寒冰封球!', x: 7.5, lane: 0, color: '#67e8f9', ttl: 24 });
        }
        this.recordProc('迸发【极寒冰封球】旋转冰刺横扫全场并冰缓敌军！', 'text-cyan-300');
      }

      // 4) 地狱火炬 / 凤凰 / 火刻面：地狱火风暴 & 九天陨石
      const fireProb = (heroStats.proc_firestorm_on_hit || 0) + (heroStats.proc_meteor_on_cast || 0);
      if (fireProb > 0 && Math.random() * 100 < fireProb && this.canFire('hero_firestorm', 12)) {
        const isMeteor = (heroStats.proc_meteor_on_cast || 0) >= (heroStats.proc_firestorm_on_hit || 0);
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(410, heroStats, mercStats, em, 'fire');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_meteor_fireball', 7.6, 1, { size: 86, maxAge: 20 });
          StageBridge.pops.push({ text: isMeteor ? '☄️圣物·九天陨石!' : '🔥火炬·地狱火风暴!', x: 7.6, lane: 1, color: '#fb923c', ttl: 24 });
        }
        this.recordProc(isMeteor ? '召唤【九天陨石火雨】轰击敌阵！' : '倾泻【深渊地狱火风暴】焚烧敌群！', 'text-orange-300');
      }

      // 5) 马赛克神爪：凤凰三系混沌爆
      const mosProb = heroStats.proc_phoenix_chaos_on_hit || 0;
      if (mosProb > 0 && Math.random() * 100 < mosProb && this.canFire('hero_mosaic', 10)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(445, heroStats, mercStats, em, 'tri_elem');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_phoenix_dragon_claw', 7.35, 1, { size: 86, maxAge: 18, rotSpeed: 0.14 });
          StageBridge.pops.push({ text: '🦅马赛克·凤凰混沌爆!', x: 7.35, lane: 0, color: '#f59e0b', ttl: 24 });
        }
        this.recordProc('马赛克引爆【凤凰冰火雷三系混沌波】！', 'text-amber-300 font-semibold');
      }

      // 6) 泰坦的复仇 / 雷霆圣约：高压连锁闪电
      const clProb = heroStats.proc_chain_lightning_on_hit || 0;
      if (clProb > 0 && Math.random() * 100 < clProb && this.canFire('hero_cl', 11)) {
        for (const em of aliveEnemies.slice(0, 4)) {
          const d = this.calcProcSpellDamage(380, heroStats, mercStats, em, 'light');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.45, 1, { size: 80, maxAge: 16 });
          StageBridge.pops.push({ text: '⚡圣物·连锁雷弧!', x: 7.45, lane: 2, color: '#7dd3fc', ttl: 22 });
        }
        this.recordProc('迸发【高压连锁闪电】在敌群间跳跃电击！', 'text-sky-300');
      }

      // 7) 白色魔杖：白骨魂矛群齐射
      const bsProb = heroStats.proc_bonespear_on_cast || 0;
      if (bsProb > 0 && Math.random() * 100 < bsProb && this.canFire('hero_bspear', 11)) {
        for (const em of aliveEnemies.slice(0, 3)) {
          const d = this.calcProcSpellDamage(395, heroStats, mercStats, em, 'magic');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_bone_spear', 7.4, 1, { size: 78, maxAge: 16 });
          StageBridge.pops.push({ text: '🦴白色·白骨魂矛群!', x: 7.4, lane: 1, color: '#e2e8f0', ttl: 22 });
        }
        this.recordProc('齐射【白骨魂矛群】纯魔贯穿前后排！', 'text-slate-200');
      }

      // 8) 风之力：破阵飓风强力推条
      const wfProb = heroStats.proc_tornado_knock_on_hit || 0;
      if (wfProb > 0 && Math.random() * 100 < wfProb && this.canFire('hero_wftornado', 12)) {
        for (const em of aliveEnemies) {
          em.elapsed = Math.max(-12, em.elapsed - em.totalF * 0.45);
          const d = this.calcProcSpellDamage(320, heroStats, mercStats, em, 'phys');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_primal_tornado', 7.5, 1, { size: 80, maxAge: 18 });
          StageBridge.pops.push({ text: '🌪风之力·破阵飓风!', x: 7.5, lane: 0, color: '#a7f3d0', ttl: 23 });
        }
        this.recordProc('风之力卷起【破阵飓风】强行击退敌群 45% 行动条！', 'text-emerald-300');
      }

      // 9) v65《恐怖黎明》双手原初打击 (Primal Strike)：无副手双手握持重武时 100% 引爆原初雷霆链（同享武器白字ED与闪电法伤乘区！）
      const psProb = heroStats.proc_primal_strike_pct || 0;
      const isTwoHandGrip = !Game.equipped?.shield;
      if (psProb > 0 && isTwoHandGrip && Math.random() * 100 < psProb && this.canFire('hero_primal_strike', 6)) {
        const eqW = Game.equipped?.weapon;
        const wAvg = (eqW && Array.isArray(eqW.weaponDamage)) ? Math.round((eqW.weaponDamage[0] + eqW.weaponDamage[1]) * 0.5) : 95;
        const edBoost = 1 + Math.min(900, heroStats.enhanced_damage_pct || 0) / 360;
        const psBase = Math.round(290 + wAvg * 0.85 * edBoost);
        for (const em of aliveEnemies.slice(0, 4)) {
          const d = this.calcProcSpellDamage(psBase, heroStats, mercStats, em, 'light');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_fist_of_heavens', 7.4, 1, { size: 84, maxAge: 16 });
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.7, 0, { size: 78, maxAge: 15 });
          StageBridge.pops.push({ text: '⚡原初雷霆打击!', x: 7.4, lane: 0, color: '#38bdf8', ttl: 23 });
        }
        this.recordProc('双手神兵引爆【原初雷霆打击 (Primal Strike)】高压连锁雷暴！', 'text-sky-300 font-semibold');
      }

      // 10) v66 校准武器池触发 (WPS - Explosive Rounds)：叠加上限 62% · 10帧内置冷却，使双弩净罪官与悔恨战士/双手守望者保持同档平衡！
      const wpsProb = Math.min(62, heroStats.wps_explosive_rounds_pct || 0);
      if (wpsProb > 0 && Math.random() * 100 < wpsProb && this.canFire('hero_wps_rounds', 10)) {
        for (const em of aliveEnemies.slice(0, 3)) {
          const dFire = this.calcProcSpellDamage(190, heroStats, mercStats, em, 'fire');
          const dLight = this.calcProcSpellDamage(170, heroStats, mercStats, em, 'light');
          const totWps = dFire + dLight;
          if (totWps > 0) damageEnemy(em, totWps, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_fire_blast_trap', 7.45, 1, { size: 76, maxAge: 16 });
          StageBridge.pops.push({ text: '💥WPS爆裂火雷弹!', x: 7.45, lane: 2, color: '#fb923c', ttl: 21 });
        }
      }

      // 11) v65 五幕守关魔神专属【特绿 MI】技能形态异变触发器！
      if ((heroStats.mi_venom_whirl_nova || 0) > 0) {
        Game.combat._miAndyHitSeq = ((Game.combat._miAndyHitSeq || 0) + 1) % 3;
        if (Game.combat._miAndyHitSeq === 0 && this.canFire('mi_andy_nova', 5)) {
          for (const em of aliveEnemies) {
            em.openWoundsTicks = Math.max(em.openWoundsTicks || 0, 160);
            const d = this.calcProcSpellDamage(380, heroStats, mercStats, em, 'poison');
            if (d > 0) damageEnemy(em, d, heroStats);
          }
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.4, 1, { size: 84, maxAge: 18 });
            StageBridge.pops.push({ text: '☣特绿·安姐毒雾新星!', x: 7.4, lane: 1, color: '#a3e635', ttl: 23 });
          }
        }
      }
      if ((heroStats.mi_storm_wolf_chain || 0) > 0 && this.canFire('mi_meph_chain', 8)) {
        for (const em of aliveEnemies.slice(0, 4)) {
          const d = this.calcProcSpellDamage(330, heroStats, mercStats, em, 'light');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.5, 1, { size: 78, maxAge: 15 });
          StageBridge.pops.push({ text: '⚡特绿·憎恨雷链!', x: 7.5, lane: 0, color: '#7dd3fc', ttl: 20 });
        }
      }
      if ((heroStats.mi_hellfire_laser_hose || 0) > 0 && this.canFire('mi_diablo_hose', 8)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(365, heroStats, mercStats, em, 'fire');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_meteor_fireball', 7.6, 1, { size: 80, maxAge: 16 });
          StageBridge.pops.push({ text: '🔥特绿·红电狱火吐息!', x: 7.6, lane: 1, color: '#ef4444', ttl: 22 });
        }
      }
      if ((heroStats.mi_baal_rift_tentacle || 0) > 0 && this.canFire('mi_baal_tentacle', 9)) {
        const lead = aliveEnemies[0];
        if (lead) {
          lead.elapsed = Math.max(-12, lead.elapsed - lead.totalF * 0.18);
          const d = this.calcProcSpellDamage(340, heroStats, mercStats, lead, 'magic');
          if (d > 0) damageEnemy(lead, d, heroStats);
        }
        Game.combat.hero.mana = Math.min(Game.combat.hero.maxMana, Game.combat.hero.mana + Math.max(4, Math.round(Game.combat.hero.maxMana * 0.04)));
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_arcane_singularity', 7.4, 1, { size: 76, maxAge: 16, rotSpeed: -0.25 });
          StageBridge.pops.push({ text: '🌌特绿·巴尔虚空触须!', x: 7.4, lane: 2, color: '#c084fc', ttl: 21 });
        }
      }
    } finally {
      this._inProc = false;
    }
  },

  onMercActionHit(target, aliveEnemies, heroStats, mercStats) {
    if (this._inProc || !target || !mercStats) return;
    if ((target.lifeTapTicks || 0) > 0 && Game.combat && Game.combat.merc.hp > 0) {
      Game.combat.merc.hp = Math.min(Game.combat.merc.maxHp, Game.combat.merc.hp + Math.round(Game.combat.merc.maxHp * 0.06));
    }
    // ★基石【授印同心】：随从共享主角撕裂与击中诅咒
    const shareHero = Boolean(mercStats.ks_merc_bond_active && heroStats);
    if (shareHero && (heroStats.open_wounds_chance_pct || 0) > 0 && Math.random() * 100 < heroStats.open_wounds_chance_pct) {
      target.openWoundsTicks = Math.max(target.openWoundsTicks || 0, 125);
    }
    this._inProc = true;
    try {
      const decProb = (mercStats.proc_decrepify_on_hit || 0) + (shareHero ? (heroStats.proc_decrepify_on_hit || 0) : 0);
      if (decProb > 0 && Math.random() * 100 < decProb && this.canFire('merc_decrep', 13)) {
        for (const em of aliveEnemies) em.decrepifySlowTicks = Math.max(em.decrepifySlowTicks || 0, 240);
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_necrotic_curse', 7.35, 1, { size: 78, maxAge: 18 });
          StageBridge.pops.push({ text: '💀丧钟·衰老-50%物抗!', x: 7.35, lane: 1, color: '#e2e8f0', ttl: 25 });
        }
        this.recordProc('随从【死神的丧钟】触发衰老诅咒：全场物抗 -50% 并减速 30%！', 'text-amber-200 font-semibold');
      }
      const orbProb = (mercStats.proc_frozen_orb_on_hit || 0) + (mercStats.proc_frozen_orb_on_cast || 0);
      if (orbProb > 0 && Math.random() * 100 < orbProb && this.canFire('merc_forb', 12)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(340, heroStats, mercStats, em, 'cold', 'merc');
          if (d > 0) {
            em.elapsed = Math.max(-10, em.elapsed - em.totalF * 0.22);
            damageEnemy(em, d, heroStats);
          }
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_frozen_orb', 7.5, 1, { size: 82, maxAge: 18, rotSpeed: 0.22 });
          StageBridge.pops.push({ text: '❄️随从·裂隙冰封球!', x: 7.45, lane: 0, color: '#67e8f9', ttl: 23 });
        }
        this.recordProc('随从神兵迸发【裂隙冰封球】冰刺弹幕！', 'text-cyan-300');
      }
      const fireProb = (mercStats.proc_firestorm_on_hit || 0) + (mercStats.proc_meteor_on_cast || 0);
      if (fireProb > 0 && Math.random() * 100 < fireProb && this.canFire('merc_fire', 13)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(370, heroStats, mercStats, em, 'fire', 'merc');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_meteor_fireball', 7.5, 1, { size: 80, maxAge: 18 });
          StageBridge.pops.push({ text: '🔥随从·凤凰火风暴!', x: 7.5, lane: 2, color: '#fb923c', ttl: 23 });
        }
        this.recordProc('随从《凤凰》倾泻【地狱火风暴】！', 'text-orange-300');
      }
      const clProb = mercStats.proc_chain_lightning_on_hit || 0;
      if (clProb > 0 && Math.random() * 100 < clProb && this.canFire('merc_cl', 12)) {
        for (const em of aliveEnemies.slice(0, 4)) {
          const d = this.calcProcSpellDamage(350, heroStats, mercStats, em, 'light', 'merc');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.4, 1, { size: 78, maxAge: 16 });
          StageBridge.pops.push({ text: '⚡随从·连锁闪电!', x: 7.4, lane: 1, color: '#7dd3fc', ttl: 22 });
        }
      }
    } finally {
      this._inProc = false;
    }
  },

  onUnitStruck(who, attacker, aliveEnemies, heroStats, mercStats) {
    if (this._inProc || !Game.combat || !aliveEnemies || aliveEnemies.length === 0) return { skipFhr: false };
    const st = who === 'merc' ? (mercStats || {}) : (heroStats || {});
    let skipFhr = false;
    this._inProc = true;
    try {
      // 刚毅：寒冰装甲激发
      if ((st.chilling_armor_proc || 0) > 0) {
        if (who === 'merc') Game.combat.mercChillingArmorTicks = 300;
        else Game.combat.chillingArmorTicks = 300;
        if (attacker) attacker.elapsed = Math.max(-6, attacker.elapsed - attacker.totalF * 0.16);
      }
      // 眼球：奥术相位闪现（免除硬直 + 凝结 15% 法力护盾，遵循护盾不缩水铁律）
      if (who === 'hero' && (st.proc_phase_blink_when_struck || 0) > 0 && Math.random() * 100 < st.proc_phase_blink_when_struck && this.canFire('struck_blink', 18)) {
        skipFhr = true;
        const blinkShield = Math.max(35, Math.round(Game.combat.hero.maxHp * 0.15));
        grantCappedAbsorbShield(Game.combat.hero, blinkShield, 0.55);
        if (typeof StageBridge !== 'undefined') {
          StageBridge.portalFrames = Math.max(StageBridge.portalFrames || 0, 10);
          StageBridge.pops.push({ text: `✦眼球闪现+${blinkShield}盾!`, x: 2.35, lane: 0, color: '#e879f9', ttl: 22 });
        }
        this.recordProc('《眼球》触发【奥术相位闪现】：免疫硬直并凝结护盾！', 'text-fuchsia-300');
      }
      // 雷神之力：天堂之拳反击
      if ((st.proc_foh_when_struck || 0) > 0 && Math.random() * 100 < st.proc_foh_when_struck && this.canFire('struck_foh', 14)) {
        for (const em of aliveEnemies.slice(0, 3)) {
          const d = this.calcProcSpellDamage(420, heroStats, mercStats, em, 'light', who === 'merc' ? 'merc' : 'hero');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_fist_of_heavens', 7.4, 1, { size: 80, maxAge: 16 });
          StageBridge.pops.push({ text: '🌩雷神·天堂之拳!', x: 7.4, lane: 0, color: '#fde047', ttl: 23 });
        }
        this.recordProc('《雷神之力》受击降下【天堂之拳】天罚圣雷！', 'text-yellow-300');
      }
      // 野兽荆棘：受击剧毒新星
      if ((st.proc_poison_nova_when_struck || 0) > 0 && Math.random() * 100 < st.proc_poison_nova_when_struck && this.canFire('struck_pnova', 14)) {
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(385, heroStats, mercStats, em, 'poison', who === 'merc' ? 'merc' : 'hero');
          if (d > 0) {
            em.openWoundsTicks = Math.max(em.openWoundsTicks || 0, 150);
            damageEnemy(em, d, heroStats);
          }
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_poison_corpse_blast', 6.8, 1, { size: 82, maxAge: 18 });
          StageBridge.pops.push({ text: '☣荆棘·剧毒新星!', x: 6.8, lane: 1, color: '#a3e635', ttl: 23 });
        }
        this.recordProc('《野兽荆棘》受击爆发【蚀骨剧毒新星】反噬敌群！', 'text-lime-300');
      }
      // 执念：受击衰老诅咒
      if ((st.proc_decrepify_when_struck || 0) > 0 && Math.random() * 100 < st.proc_decrepify_when_struck && this.canFire('struck_decrep', 16)) {
        for (const em of aliveEnemies) em.decrepifySlowTicks = Math.max(em.decrepifySlowTicks || 0, 220);
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_necrotic_curse', 7.2, 1, { size: 74, maxAge: 16 });
          StageBridge.pops.push({ text: '💀执念·衰老诅咒!', x: 7.2, lane: 1, color: '#cbd5e1', ttl: 22 });
        }
      }
      // 受击自动激活【审判官封印阵】应急护体
      if (who === 'hero' && (st.inquisitor_seal_lvl || 0) > 0 && (Game.combat.inquisitorSealTicks || 0) <= 0) {
        Game.combat.inquisitorSealTicks = 300;
        if (typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '🔯审判官封印展开!', x: 2.35, lane: 1, color: '#fbbf24', ttl: 22 });
      }
      // ★基石【铁壁反震】与《恐怖黎明》RATA 荆棘壁垒：装备 RATA 时反震冷却缩至 2 帧并叠加护甲反伤点伤！
      const hasRata = (st.rata_thorns_pct || 0) > 0;
      const novaIcd = hasRata ? 2 : 11;
      if ((st.proc_holy_nova_when_struck || 0) > 0 && Math.random() * 100 < st.proc_holy_nova_when_struck && this.canFire('struck_holynova', novaIcd)) {
        const rataNovaAdd = hasRata ? Math.round((st.rata_flat_damage || 0) * 1.15) : 0;
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(355 + rataNovaAdd, heroStats, mercStats, em, 'magic', who === 'merc' ? 'merc' : 'hero');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_holy_consecration', 6.5, 1, { size: 78, maxAge: 16 });
          StageBridge.pops.push({ text: hasRata ? '🛡RATA·荆棘铁壁反震!' : '✴铁壁·神圣反震!', x: 6.5, lane: 1, color: '#fde047', ttl: 22 });
        }
      }
    } finally {
      this._inProc = false;
    }
    return { skipFhr };
  },

  onEnemySlainProc(deadEnemy, heroStats, mercStats) {
    if (this._inProc || !Game.combat) return;
    const c = Game.combat;
    const survivors = (c.enemies || []).filter(x => x.hp > 0);
    // 凤凰《救赎灵气》：吞噬亡魂立即恢复 12% 生命与法力（主角或存活随从佩戴均生效）
    const redempLvl = Math.max(heroStats?.redemption_aura_lvl || 0, (c.merc.hp > 0 ? (mercStats?.redemption_aura_lvl || 0) : 0));
    if (redempLvl > 0) {
      c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + Math.round(c.hero.maxHp * 0.12));
      c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.round(c.hero.maxMana * 0.12));
      if (c.merc.hp > 0) c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.round(c.merc.maxHp * 0.12));
      if (Math.random() < 0.35 && typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: '🔥凤凰救赎+12%血蓝', x: 2.5, lane: 0, color: '#fb923c', ttl: 18 });
      }
    }
    if (survivors.length === 0) return;
    this._inProc = true;
    try {
      const pNovaProb = (heroStats?.proc_poison_nova_on_kill || 0) + (c.merc.hp > 0 ? (mercStats?.proc_poison_nova_on_kill || 0) : 0);
      if (pNovaProb > 0 && Math.random() * 100 < pNovaProb && this.canFire('kill_pnova', 10)) {
        for (const sv of survivors) {
          const d = this.calcProcSpellDamage(450, heroStats, mercStats, sv, 'poison', (heroStats?.proc_poison_nova_on_kill || 0) > 0 ? 'hero' : 'merc');
          if (d > 0) {
            sv.openWoundsTicks = Math.max(sv.openWoundsTicks || 0, 150);
            damageEnemy(sv, d, heroStats);
          }
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.7, 1, { size: 88, maxAge: 20 });
          StageBridge.pops.push({ text: '☣击杀·剧毒新星!', x: 7.7, lane: 1, color: '#a3e635', ttl: 24 });
        }
        this.recordProc('击杀爆发 Lv.20【蚀骨剧毒新星】席卷残余敌群！', 'text-lime-300 font-semibold');
      }
      const clKillProb = (heroStats?.proc_chain_lightning_on_kill || 0) + (c.merc.hp > 0 ? (mercStats?.proc_chain_lightning_on_kill || 0) : 0);
      if (clKillProb > 0 && Math.random() * 100 < clKillProb && this.canFire('kill_cl', 10)) {
        for (const sv of survivors) {
          const d = this.calcProcSpellDamage(415, heroStats, mercStats, sv, 'light', (heroStats?.proc_chain_lightning_on_kill || 0) > 0 ? 'hero' : 'merc');
          if (d > 0) damageEnemy(sv, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.6, 1, { size: 84, maxAge: 18 });
          StageBridge.pops.push({ text: '⚡雷刻面·风暴链!', x: 7.6, lane: 0, color: '#7dd3fc', ttl: 23 });
        }
        this.recordProc('雷霆彩虹刻面击杀引爆【雷霆风暴链】！', 'text-sky-300');
      }
    } finally {
      this._inProc = false;
    }
  },

  stepItemAuras(c, aliveEnemies, heroStats, mercStats) {
    if (this._inProc || !c) return;
    if ((c.chillingArmorTicks || 0) > 0) c.chillingArmorTicks -= 1;
    if ((c.mercChillingArmorTicks || 0) > 0) c.mercChillingArmorTicks -= 1;
    for (const em of (c.enemies || [])) {
      if ((em.lifeTapTicks || 0) > 0) em.lifeTapTicks -= 1;
    }

    // 1) 《治愈 Cure》祈祷净化协同灵气：每 10 帧全队回血 + 额外净化负面状态
    const hasCure = (heroStats?.prayer_cleanse_aura || 0) > 0 || (c.merc.hp > 0 && (mercStats?.prayer_cleanse_aura || 0) > 0);
    if (hasCure && c.tick % 10 === 0) {
      c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + Math.max(22, Math.round(c.hero.maxHp * 0.022)));
      if (c.merc.hp > 0) c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.max(30, Math.round(c.merc.maxHp * 0.025)));
      if ((c.heroChillTicks || 0) > 0) c.heroChillTicks = Math.max(0, c.heroChillTicks - 12);
      if (typeof MonsterEcologyRuntime !== 'undefined') {
        MonsterEcologyRuntime.ensureCombatStatusContainers(c);
        for (const ck of Object.keys(c.heroCurses)) if (c.heroCurses[ck] > 0) c.heroCurses[ck] = Math.max(0, c.heroCurses[ck] - 12);
        for (const ck of Object.keys(c.mercCurses)) if (c.mercCurses[ck] > 0) c.mercCurses[ck] = Math.max(0, c.mercCurses[ck] - 12);
        for (const dk of ['poisonTicks', 'bleedTicks', 'burnTicks']) {
          if (c.heroDots[dk] > 0) c.heroDots[dk] = Math.max(0, c.heroDots[dk] - 12);
          if (c.mercDots[dk] > 0) c.mercDots[dk] = Math.max(0, c.mercDots[dk] - 12);
        }
        MonsterEcologyRuntime.resetZeroedDotDamages(c.heroDots);
        MonsterEcologyRuntime.resetZeroedDotDamages(c.mercDots);
      }
    }

    if (!aliveEnemies || aliveEnemies.length === 0) return;
    this._inProc = true;
    try {
      // 2) 《梦境 Dream》神圣冲击灵气（双梦头+盾叠加至 Lv.30！）
      const hsLvl = (heroStats?.holy_shock_aura_lvl || 0) + (c.merc.hp > 0 ? (mercStats?.holy_shock_aura_lvl || 0) : 0);
      if (hsLvl > 0 && c.tick % 18 === 0) {
        const pulseBase = 115 + hsLvl * 18;
        for (const em of aliveEnemies) {
          const d = this.calcProcSpellDamage(pulseBase, heroStats, mercStats, em, 'light', (heroStats?.holy_shock_aura_lvl || 0) > 0 ? 'hero' : 'merc');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.4, 1, { size: hsLvl >= 25 ? 86 : 68, maxAge: 14 });
          if (c.tick % 36 === 0) {
            StageBridge.pops.push({ text: `⚡神圣冲击Lv.${hsLvl}!`, x: 7.4, lane: 0, color: '#38bdf8', ttl: 18 });
          }
        }
      }

      // 3) 《青色忿怒》庇护所星辰灵气：每 22 帧脉冲神圣星火推条
      const sanctLvl = Math.max(heroStats?.sanctuary_aura_lvl || 0, (c.merc.hp > 0 ? (mercStats?.sanctuary_aura_lvl || 0) : 0));
      if (sanctLvl > 0 && c.tick % 22 === 0) {
        for (const em of aliveEnemies) {
          em.elapsed = Math.max(-8, em.elapsed - em.totalF * 0.16);
          const d = this.calcProcSpellDamage(140 + sanctLvl * 12, heroStats, mercStats, em, 'magic', (heroStats?.sanctuary_aura_lvl || 0) > 0 ? 'hero' : 'merc');
          if (d > 0) damageEnemy(em, d, heroStats);
        }
        if (typeof StageBridge !== 'undefined' && c.tick % 44 === 0) {
          StageBridge.pops.push({ text: '✴庇护星辰脉冲!', x: 7.2, lane: 2, color: '#a5f3fc', ttl: 18 });
        }
      }
    } finally {
      this._inProc = false;
    }
  }
};

export function executeHeroSkill(kind, aliveEnemies, heroStats, mercStats) {
  const mKey = getActiveMasteryKey();
  const kit = getActiveMasteryKit();
  const docCodeEarly = kit.doctrine || 'A';
  const eqWep = Game.equipped ? Game.equipped.weapon : null;
  if (kind === 'unarmed_strike') {
    const target0 = aliveEnemies && aliveEnemies[0];
    if (target0 && target0.hp > 0) {
      const riFist = calcEnemyEffectiveLightRes(target0, heroStats, mercStats, 'phys');
      if (!riFist.immune) {
        const fistDmg = Math.max(1, Math.floor(randInt(2, 5) * (1 - riFist.res / 100)));
        damageEnemy(target0, fistDmg, heroStats);
      }
    }
    const cNow = Game.combat;
    if (cNow && (cNow.tick - (cNow._lastUnarmedWarnTick || -999)) >= 125) {
      cNow._lastUnarmedWarnTick = cNow.tick;
      const wRule = checkMasteryWeaponRequirement(mKey, docCodeEarly, 'light_bolt', eqWep);
      pushLog(`⚠️ ${wRule.reason || '当前流派缺少本命武器，专精技能已停用（仅能徒手搏击）'}！请装备对应武器或在【角色加点】页点击当前流派卡片补领默认初始武器。`, 'text-amber-300 font-semibold');
      if (typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: wRule.shortPop || '缺少本命武器!', x: StageBridge.liveHeroPos?.x || 2.2, lane: 0, color: '#fbbf24', ttl: 24 });
      }
    }
    return;
  }
  const wepSkillChk = checkMasteryWeaponRequirement(mKey, docCodeEarly, kind, eqWep);
  if (!wepSkillChk.ok) {
    const cNow = Game.combat;
    if (cNow && (cNow.tick - (cNow._lastUnarmedWarnTick || -999)) >= 50) {
      cNow._lastUnarmedWarnTick = cNow.tick;
      pushLog(`⚠️ 技能释放受阻：${wepSkillChk.reason}！`, 'text-amber-300');
      if (typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: wepSkillChk.shortPop || '武器不符!', x: StageBridge.liveHeroPos?.x || 2.2, lane: 0, color: '#fbbf24', ttl: 20 });
      }
    }
    return;
  }
  const heroLvl = heroStats.heroLevel || 85;
  const lvlScale = calcHeroLevelDamageScale(heroLvl);
  const skillBonus = getEffectiveHeroSkillBonus(heroStats);
  const eqOff = Game.equipped ? Game.equipped.shield : null;
  const wepValid = eqWep && eqWep.identified && !eqWep.ethBroken && Array.isArray(eqWep.weaponDamage);
  const offWepValid = Boolean(heroStats.dual_wield_active && eqOff && eqOff.identified && !eqOff.ethBroken && Array.isArray(eqOff.weaponDamage));
  const mainWepRoll = wepValid ? randInt(eqWep.weaponDamage[0], eqWep.weaponDamage[1]) : 0;
  const offWepRoll = offWepValid ? randInt(eqOff.weaponDamage[0], eqOff.weaponDamage[1]) : 0;
  // 双持合击结算：主手 100% + 副手 55% 白字挥砍贡献，并对超高白字远程弓弩(>330)施加平滑软顶防早熟溢出
  const rawWepRoll = mainWepRoll + Math.round(offWepRoll * 0.55);
  const wepRoll = rawWepRoll <= 330 ? rawWepRoll : 330 + Math.round((rawWepRoll - 330) * 0.48);
  const wepScaleAoe = kit.isMartial ? Math.round(wepRoll * 1.15) : 0;
  const wepScaleSingle = kit.isMartial ? Math.round(wepRoll * 1.72) : 0;
  if (kit.isMartial && !kit.isTrapRanged && kind !== 'curse_lr' && kind !== 'static_field') {
    applyHeroEtherealWear('weapon');
    if (offWepValid) applyHeroEtherealWear('shield');
  }
  const rawGriefFlat = heroStats.flat_grief_damage || 0;
  const effGriefFlat = rawGriefFlat <= 400 ? rawGriefFlat : 400 + Math.round((rawGriefFlat - 400) * 0.55);
  const rataFlatAdd = (heroStats.rata_flat_damage || 0) * 0.65;
  const shieldSmiteAdd = (mKey === 'holy_crusader' && kit.isMartial)
    ? Math.min(340, Math.round(((eqOff && eqOff.identified && !eqOff.ethBroken && eqOff.defense) ? eqOff.defense : 185) * 0.62))
    : 0;
  const griefBonus = (kit.isMartial ? effGriefFlat * 0.62 : 0) + rataFlatAdd + shieldSmiteAdd;
  if ((heroStats.inquisitor_seal_lvl || 0) > 0 && Game.combat && ((Game.combat.inquisitorSealTicks || 0) <= 25 || kind === 'curse_lr')) {
    const wasDown = (Game.combat.inquisitorSealTicks || 0) <= 0;
    Game.combat.inquisitorSealTicks = 300;
    if (wasDown && typeof StageBridge !== 'undefined') {
      StageBridge.pops.push({ text: '🔯审判官封印阵(12s)!', x: StageBridge.liveHeroPos?.x || 2.2, lane: 1, color: '#fbbf24', ttl: 24 });
    }
  }
  const rawEd = heroStats.enhanced_damage_pct || 0;
  // Core-Sim v2 Bucket 2 Additive Pool: unifies Martial Str/ED and Caster Ene/Spell% on equal additive footing!
  const casterAddPct = (heroStats.v2_caster_ene_inc_pct || 0) + (heroStats.inc_dmg_all_v2 || 0);
  const edMult = kit.isMartial
    ? (1 + Math.min(1200, rawEd) / 380 + Math.max(0, rawEd - 1200) / 1100)
    : (1 + Math.min(1200, casterAddPct) / 360 + Math.max(0, casterAddPct - 1200) / 1100);
  let treeMult = 1.0;
  if (Boolean(BuildSynergyCore) && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    treeMult = BuildSynergyCore.calcPrimarySkillMultiplier(ChronicleRuntime.getActiveSlot(), kind, false);
  }
  const docCode = kit.doctrine || 'A';
  // 原创专精词缀与路线A/B专属机制乘区结算（补齐机关哨卫/圣骸炼金师/极地德鲁伊对统御词缀的主攻收益，并平滑防膨胀！）
  let customClassMult = ((kit.isMartial || mKey === 'valkyrie_ranger') && heroStats.dual_wield_active) ? 1.12 : 1.0;
  if (Game.combat && (Game.combat.inquisitorSealTicks || 0) > 0 && (heroStats.inquisitor_seal_lvl || 0) > 0) {
    customClassMult *= 1.14; // 站立于【审判官封印阵】内享 +14% 净罪增伤
  }
  if (!kit.isMartial) {
    customClassMult *= 1.18 * (1 + Math.min(1.22, Math.max(0, skillBonus - 2) * 0.048)); // 纯法系全期法术专精补偿，对齐武学武器白字与ED乘区
  } else if (mKey === 'holy_crusader' && docCode === 'B') {
    customClassMult *= 1.12 * (1 + Math.min(0.85, Math.max(0, skillBonus - 2) * 0.036)); // 圣堂狂热盾击神圣技能等级共鸣
  }
  if (mKey === 'storm_sorcery') {
    const stormCondMult = (Game.combat && (Game.combat.stormShieldTicks || 0) > 0) ? 1.24 : 1.10;
    const lightFrameRefraction = docCode !== 'B' ? 1.44 : 1.18; // 路线A独立12F/11F闪电帧率表电弧折射倍率补偿
    customClassMult *= stormCondMult * lightFrameRefraction;
  }
  if (!kit.isMartial || mKey === 'horadric_arcanist' || mKey === 'storm_sorcery') {
    customClassMult *= (1 + Math.min(1.6, (heroStats.arcane_overclock_pct || 0) / 150));
  }
  if (kit.isMartial || mKey === 'zealot_penitent' || (mKey === 'primal_druid' && docCode === 'B')) {
    const missingHpRatio = Game.combat ? Math.max(0, 1 - (Game.combat.hero.hp / Math.max(1, Game.combat.hero.maxHp))) : 0;
    const furyStat = Math.min(1.45, (heroStats.blood_fury_mult_pct || 0) / 175);
    const berserkBonus = (mKey === 'zealot_penitent' && docCode === 'B') ? (0.20 + missingHpRatio * 0.58) : (missingHpRatio * 0.24);
    customClassMult *= (1 + furyStat + berserkBonus);
  }
  if (mKey === 'shadow_assassin' || mKey === 'necrotic_artifice' || (mKey === 'valkyrie_ranger' && docCode === 'B')) {
    const syncDiv = (mKey === 'valkyrie_ranger' && docCode === 'B') ? 185 : 145;
    customClassMult *= (1 + Math.min(1.4, (heroStats.martial_sentry_sync_pct || 0) / syncDiv));
  }
  if (kit.isTrapRanged || mKey === 'necrotic_artifice' || mKey === 'primal_druid') {
    customClassMult *= (1 + Math.min(1.25, (heroStats.summon_pack_power_pct || 0) / 185));
  }
  // 路线 B 专属出招附加机制（奇点急充炉温、沸血燃血狂暴、凤凰双倍攒球、瘟疫主动尸爆）
  if (docCode === 'B' && kind !== 'curse_lr' && kind !== 'static_field') {
    if (mKey === 'zealot_penitent' && Game.combat.hero.hp > Game.combat.hero.maxHp * 0.55) {
      Game.combat.hero.hp = Math.max(1, Math.round(Game.combat.hero.hp * 0.986));
    } else if (mKey === 'horadric_arcanist' && typeof ChronicleRuntime !== 'undefined') {
      ChronicleRuntime.arcaneHeat = Math.min(100, (ChronicleRuntime.arcaneHeat || 25) + 11);
      for (const em of aliveEnemies) em.elapsed = Math.max(-12, em.elapsed - em.totalF * 0.24);
    } else if (mKey === 'shadow_assassin' && typeof ChronicleRuntime !== 'undefined') {
      ChronicleRuntime.martialCharges = Math.min(3, (ChronicleRuntime.martialCharges || 0) + 1);
    } else if (mKey === 'necrotic_artifice' && typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.corpsesOnStage || 0) > 0) {
      ChronicleRuntime.corpsesOnStage -= 1;
      for (const em of aliveEnemies) {
        const ce = Math.min(Math.round(7200 * lvlScale), Math.max(40, Math.floor(em.maxHp * 0.14)));
        const mrCeB = calcSkillMitigatedDamage(em, ce, heroStats, mercStats, ['phys', 'fire']);
        if (!mrCeB.immune && mrCeB.dmg > 0) damageEnemy(em, mrCeB.dmg, heroStats);
      }
      if (typeof StageBridge !== 'undefined') { StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.8, 1, { size: 80, maxAge: 18 }); StageBridge.pops.push({ text: '☣瘟疫尸爆!', x: 7.8, lane: 1, color: '#a3e635', ttl: 24 }); }
    }
  }
  const gambitOutMult = GAMBIT_PRESET_SPECS[getActiveGambitPresetId()]?.dmgDealtMult ?? 1.0;
  const skillMult = (1 + Math.min(12, skillBonus) * 0.075 + Math.max(0, skillBonus - 12) * 0.038) * gambitOutMult;
  // Core-Sim v2 Bucket 3 Sub-Mastery More Firewall: strictly capped at 1.300x, 100% isolated from `keystone_synergy_pct`!
  const secPtsLive = Math.max(0, Math.min(24, Math.floor(heroStats.sec_allocated_total || 0)));
  const keystoneMult = typeof heroStats.sub_mastery_more_mult === 'number'
    ? heroStats.sub_mastery_more_mult
    : calcSubMasteryMoreMultiplier(secPtsLive);
  const activeDmgProf = getActiveDamageProfile();
  // Core-Sim v2 Elemental Overload: locks Crit strictly to 0%, grants 1.32x constant multiplier on non-physical skills
  const hasElemOverload = (heroStats.ks_elem_overload || 0) > 0;
  const isElemOrMagicSkill = (activeDmgProf.elem !== 'phys') || Boolean(activeDmgProf.altElem);
  const getElemOverloadMultFor = (isElemOrMagic: boolean) => (hasElemOverload && isElemOrMagic) ? 1.32 : 1.0;
  const elemOverloadMult = getElemOverloadMultFor(isElemOrMagicSkill);
  const utilRanksForCrit = getPrimaryUtilitySkillRanks(heroStats);
  const tacCritAdd = (Game.combat && (Game.combat.tacticalBuffTicks || 0) > 0 && Game.combat.tacticalBuffMode === 'assault') ? 25 : 0;
  const markCritBonus = Math.min(52, 20 + (utilRanksForCrit.r0 || 0));
  const markCritAdd = ((aliveEnemies[0] && (aliveEnemies[0].huntersMarkTicks || 0) > 0) ? markCritBonus : 0) + tacCritAdd;
  const critChance = hasElemOverload ? 0 : Math.min(85, (heroStats.crit_deadly_pct || 0) + markCritAdd);
  const isCritRoll = critChance > 0 && Math.random() * 100 < critChance;
  const critRollMult = (!hasElemOverload && isCritRoll) ? (heroStats.dex_136_unlocked ? 1.65 : 1.50) : 1.0;
  const critMult = critRollMult;
  const rawTotalMult = skillMult * edMult * treeMult * keystoneMult * customClassMult * critMult;
  const mult = Number.isFinite(rawTotalMult) ? Math.max(0.1, Math.min(480, rawTotalMult)) : 1.0;

  const utilRanks = getPrimaryUtilitySkillRanks(heroStats);
  const c = Game.combat;
  const cr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime : null;
  const rk0 = utilRanks.r0 || 0;
  const rk1 = utilRanks.r1 || 0;
  const utilCoreSynMult = (Boolean(BuildSynergyCore) && cr && cr.initialized)
    ? BuildSynergyCore.calcUtilityCoreSynergyMultiplier(cr.getActiveSlot())
    : 1.0;

  const liveSlForV2 = cr && cr.initialized ? cr.getActiveSlot() : null;
  const secKeyLiveV2 = liveSlForV2?.secondaryMastery || 'horadric_arcanist';
  const secDocCodeV2 = heroStats.sec_doctrine || liveSlForV2?.charBuild?.secDoctrine || 'A';
  const secDocSpecV2 = getSecondaryDoctrineV2(secKeyLiveV2, secDocCodeV2);
  const priDocSpecV2 = getPrimaryDoctrineV2(mKey, docCode);
  const v2SlotSkillSpec = kind === 'chain_light' ? priDocSpecV2.slots.aoe : priDocSpecV2.slots.single;
  const lowLifeInc = v2SlotSkillSpec.tags.includes('Melee') && isLowLifeV2(c.hero.hp / Math.max(1, c.hero.maxHp))
    ? Math.max(0, heroStats.inc_melee_lowlife_pct || 0) : 0;
  const activeKeystoneV2 = resolveKeystoneForTagsV2(
    mKey,
    secKeyLiveV2,
    v2SlotSkillSpec.archetypeTag,
    secDocSpecV2.infusionTag,
    secPtsLive
  );

  /**
   * Core-Sim v2 Native 25%->30% Conversion & Per-Element Weighted Mitigation:
   * - Below 6 secondary pts: 0% conversion.
   * - At 6..24 secondary pts: converts 25%..30% of raw skill damage into `secDocSpecV2.conversionElement`,
   *   applying each element's own `inc_dmg_by_elem[el]` (zero double-dipping!) and independent `calcEnemyEffectiveLightRes`.
   * - Also fires the 6-pt 4x4 Cross-Tag Keystone Transmuter normalized by `procCoeff` and scaled by `keystone_synergy_pct`!
   */
  const computeV2ConvertedMitigatedDamage = (
    enemyObj: any,
    preResRaw: number,
    explicitBaseElem: string | null = null
  ): { totalDmg: number; anyHit: boolean; primaryRi: any } => {
    const primaryRi = calcEnemyEffectiveLightRes(enemyObj, heroStats, mercStats, explicitBaseElem);
    const baseElemKey = (explicitBaseElem && explicitBaseElem !== 'fire_phys_low')
      ? explicitBaseElem
      : (primaryRi.elem || activeDmgProf.elem || 'light');
    const convElem = heroStats.sub_conversion_elem || secDocSpecV2.conversionElement || null;
    const weights = composeConvertedElementWeights({ [baseElemKey]: 1.0 }, convElem, secPtsLive);
    const incByEl = heroStats.inc_dmg_by_elem || null;

    let totalDmg = 0;
    let anyHit = false;
    for (const el of ALL_ELEMENTS_V2) {
      const w = weights[el];
      if (!(w > 0)) continue;
      const riEl = el === baseElemKey ? primaryRi : calcEnemyEffectiveLightRes(enemyObj, heroStats, mercStats, el);
      if (riEl.immune) continue;
      const elemIncMult = 1 + (Math.max(0, incByEl?.[el] || 0) + lowLifeInc) / 360;
      const partRaw = preResRaw * w * elemIncMult * getElemOverloadMultFor(el !== 'phys');
      const partDmg = Math.max(1, Math.floor(partRaw * (1 - riEl.res / 100)));
      totalDmg += partDmg;
      anyHit = true;
      if (primaryRi.immune && el !== baseElemKey && typeof StageBridge !== 'undefined' && (!c._lastCrossBreachPopTick || c.tick - c._lastCrossBreachPopTick >= 16)) {
        c._lastCrossBreachPopTick = c.tick;
        const elTag = (Boolean(BuildSynergyCore) && BuildSynergyCore.ELEMENT_NAMES_CN[el]) || el;
        StageBridge.pops.push({ text: `❖${elTag}转伤破免-${partDmg}!`, x: 7.45, lane: 1, color: '#5eead4', ttl: 20 });
      }
    }
    return { totalDmg, anyHit, primaryRi };
  };

  const triggerV2KeystoneOnHit = (enemyObj: any) => {
    if (!activeKeystoneV2.awakened || !enemyObj || enemyObj.hp <= 0) return;
    if (c._lastKeystoneProcTick === c.tick && c._lastKeystoneProcUid === enemyObj.uid) return;
    const procProb = Math.min(0.75, v2SlotSkillSpec.procCoeff * 0.65);
    if (Math.random() >= procProb) return;
    c._lastKeystoneProcTick = c.tick;
    c._lastKeystoneProcUid = enemyObj.uid;
    const ksAux = calcKeystoneSynergyAuxMultiplier(heroStats.keystone_synergy_pct || 0);
    const convEl = heroStats.sub_conversion_elem || secDocSpecV2.conversionElement || 'magic';
    const riKs = calcEnemyEffectiveLightRes(enemyObj, heroStats, mercStats, convEl);
    if (!riKs.immune) {
      const ksOvMult = getElemOverloadMultFor(convEl !== 'phys');
      const rawKs = activeKeystoneV2.spec.normalizedProcBasePower * lvlScale * ksAux * ksOvMult;
      const ksDmg = Math.max(4, Math.floor(rawKs * (1 - riKs.res / 100)));
      damageEnemy(enemyObj, ksDmg, heroStats);
    }
    if (activeKeystoneV2.spec.normalizedDefenseWardPct >= 10 && c.hero && c.hero.hp > 0) {
      const wardAdd = Math.round(c.hero.maxHp * 0.035 * Math.min(1.6, ksAux));
      c.hero.absorbShield = Math.min(Math.round(c.hero.maxHp * 0.45), (c.hero.absorbShield || 0) + wardAdd);
    }
  };

  // Legacy call-site shim when primary hit was blocked by immunity: triggers converted off-element share cleanly
  const applyCrossMasteryDiscordStrike = (enemyObj: any, preResRaw: number, primaryWasImmune = false) => {
    if (!primaryWasImmune || !enemyObj || enemyObj.hp <= 0 || secPtsLive < 6) return;
    const convRes = computeV2ConvertedMitigatedDamage(enemyObj, preResRaw, null);
    if (convRes.anyHit && convRes.totalDmg > 0) {
      damageEnemy(enemyObj, convRes.totalDmg, heroStats);
      triggerV2KeystoneOnHit(enemyObj);
    }
  };

  // ==================== 槽位 0：八专精非对称护体/双咒/时空阵/战吼/光环/哨卫塔/印记/飓风盾 ====================
  if (kind === 'curse_lr') {
    c.lastCurseLrTick = c.tick || 0;
    if (mKey === 'storm_sorcery') {
      c.stormShieldTicks = Math.round((14 + rk0 * 0.4) * 25);
      c.stormShieldRatio = Math.min(0.48, (24 + rk0) / 100);
      const stormWard = Math.round((150 + rk0 * 20) * lvlScale);
      grantCappedAbsorbShield(c.hero, stormWard, 0.40);
      c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.round((c.hero.maxMana || 120) * 0.24));
      for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 240);
      pushLog(`${kit.skills.curse_lr.log}`, 'text-sky-300');
    } else if (mKey === 'necrotic_artifice') {
      for (const e of aliveEnemies) {
        e.lowerResistTicks = utilRanks.curseDurationTicks;
        e.decrepifySlowTicks = utilRanks.curseDurationTicks;
      }
      pushLog(`${kit.skills.curse_lr.log} (破抗 -${48 + Math.round(rk0 * 1.2)}% · 攻速-30%)`, 'text-lime-300');
    } else if (mKey === 'horadric_arcanist') {
      if (docCode === 'B') {
        c.gravityWardTicks = Math.round((13 + rk0 * 0.4) * 25);
        const gravShield = Math.round((220 + rk0 * 28) * lvlScale);
        grantCappedAbsorbShield(c.hero, gravShield, 0.50);
        if (cr) cr.arcaneHeat = Math.min(100, (cr.arcaneHeat || 30) + 22);
        for (const e of aliveEnemies) {
          e.elapsed = Math.max(-12, e.elapsed - e.totalF * 0.28);
          e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 260);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pops.push({ text: `🌌引力折跃盾+${gravShield}!`, x: StageBridge.liveHeroPos?.x || 2.3, lane: 1, color: '#fb923c', ttl: 24 });
        }
        pushLog(`${kit.skills.curse_lr.log} (视界吸收盾 +${gravShield})`, 'text-orange-300');
      } else {
        c.timeDilationTicks = Math.round((12 + rk0 * 0.4) * 25);
        const prismShield = Math.round((175 + rk0 * 22) * lvlScale);
        grantCappedAbsorbShield(c.hero, prismShield, 0.45);
        if (cr && (cr.arcaneHeat < 58 || cr.arcaneHeat > 88)) {
          cr.arcaneHeat = 68;
        } else if (cr) {
          cr.arcaneHeat = Math.min(80, Math.max(66, cr.arcaneHeat));
        }
        for (const e of aliveEnemies) {
          e.elapsed = Math.max(-8, e.elapsed - e.totalF * 0.25);
          e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 240);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pops.push({ text: '❄️星轨锁温68°(-2帧)!', x: StageBridge.liveHeroPos?.x || 2.15, lane: 0, color: '#38bdf8', ttl: 24 });
        }
        pushLog(`${kit.skills.curse_lr.log}`, 'text-sky-300');
      }
    } else if (mKey === 'zealot_penitent') {
      c.battleCryBuffTicks = Math.round((16 + rk0 * 0.5) * 25);
      const boShield = Math.round(c.hero.maxHp * (0.16 + rk0 * 0.008));
      grantCappedAbsorbShield(c.hero, boShield, 0.45);
      c.penitentRage = Math.min(100, (c.penitentRage || 0) + 20);
      if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget('hero', 'tactical_dash');
      for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 300);
      pushLog(`${kit.skills.curse_lr.log} (血气护盾 +${boShield})`, 'text-orange-300');
    } else if (mKey === 'holy_crusader') {
      c.holyShieldBuffTicks = Math.round((16 + rk0 * 0.5) * 25);
      for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, c.holyShieldBuffTicks);
      pushLog(`${kit.skills.curse_lr.log}`, 'text-yellow-200');
    } else if (mKey === 'shadow_assassin') {
      if (docCode === 'B') {
        c.shadowFadeTicks = Math.round((15 + rk0 * 0.5) * 25);
        const fadeShield = Math.round((185 + rk0 * 24) * lvlScale);
        grantCappedAbsorbShield(c.hero, fadeShield, 0.50);
        if (cr) {
          cr.activeSentries = 0;
          cr.martialCharges = Math.min(3, (cr.martialCharges || 0) + 1);
        }
        c.heroChillTicks = 0;
        c.hero.fhrLeft = 0;
        if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget('hero', 'shadow_fade');
        StageBridge.pops.push({ text: `🗡影散净咒+${fadeShield}!`, x: StageBridge.liveHeroPos?.x || 5.8, lane: 1, color: '#5eead4', ttl: 24 });
        pushLog(`${kit.skills.curse_lr.log} (暗影护盾 +${fadeShield})`, 'text-teal-300');
      } else {
        if (cr) {
          cr.martialCharges = 0;
          cr.activeSentries = Math.min(5, (cr.activeSentries || 0) + 2);
          cr.trapOverloadCharges = Math.min(3, (cr.trapOverloadCharges || 0) + 1);
        }
        c.shadowFadeTicks = Math.max(c.shadowFadeTicks || 0, Math.round((12 + rk0 * 0.4) * 25));
        c.heroChillTicks = 0;
        if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget('hero', 'shadow_fade');
        const cloakShield = Math.round((155 + rk0 * 20) * lvlScale);
        grantCappedAbsorbShield(c.hero, cloakShield, 0.45);
        for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 240);
        c.sentryDeployCd = 42;
        StageBridge.pops.push({ text: `⚙哨卫塔 ${cr ? cr.activeSentries : 2}/5!`, x: 4.3, lane: 0, color: '#2dd4bf', ttl: 24 });
        pushLog(`${kit.skills.curse_lr.log} (当前在场 ${cr ? cr.activeSentries : 2}/5 座)`, 'text-teal-300');
      }
    } else if (mKey === 'valkyrie_ranger') {
      const dur = Math.round((14 + rk0 * 0.4) * 25);
      for (const e of aliveEnemies) {
        e.huntersMarkTicks = dur;
      }
      pushLog(`${kit.skills.curse_lr.log}`, 'text-amber-300');
    } else if (mKey === 'primal_druid') {
      if (docCode === 'B') {
        const hideAmt = Math.round((260 + rk0 * 32) * lvlScale);
        grantCappedAbsorbShield(c.hero, hideAmt, 0.65);
        c.feralRageTicks = Math.round((15 + rk0 * 0.45) * 25);
        c.hurricaneArmorTicks = 0;
        if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget('hero', 'tactical_dash');
        for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 260);
        StageBridge.pops.push({ text: `🐾狼熊战躯+${hideAmt}!`, x: StageBridge.liveHeroPos?.x || 5.8, lane: 1, color: '#4ade80', ttl: 24 });
        pushLog(`${kit.skills.curse_lr.log} (兽王厚皮盾 ${hideAmt})`, 'text-emerald-300');
      } else {
        const shieldAmt = Math.round((220 + rk0 * 28) * lvlScale);
        grantCappedAbsorbShield(c.hero, shieldAmt, 0.60);
        c.hurricaneArmorTicks = Math.round((14 + rk0 * 0.4) * 25);
        c.feralRageTicks = 0;
        for (const e of aliveEnemies) e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 240);
        pushLog(`${kit.skills.curse_lr.log} (吸收盾 ${shieldAmt})`, 'text-emerald-300');
      }
    }
    return;
  }

  // ==================== 槽位 1：八专精完全异构的核心机制（唯一静电 / 剧毒DoT / 泄热核爆 / 耗怒纯魔断头 / 奉献群疗 / 三球五连踢 / 箭雨区 / 万兽齐扑） ====================
  if (kind === 'static_field') {
    if (mKey === 'storm_sorcery') {
      // 唯一保留百分比削血的女巫专属【静电立场】（固定按闪电抗性结算，并记录每怪施放计数与冷却，彻底杜绝空放连读！）
      c.staticFieldCd = 65;
      c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.round((c.hero.maxMana || 120) * 0.20));
      for (const e of aliveEnemies) {
        e._staticCastCount = (e._staticCastCount || 0) + 1;
        const ri = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'light');
        if (ri.immune) continue;
        const effFloor = e.isUber ? Math.max(0.65, utilRanks.staticFloorRatio) : utilRanks.staticFloorRatio;
        const floorHp = Math.ceil(e.maxHp * effFloor);
        if (e.hp > floorHp) {
          const staticCap = e.isUber ? 750000 : (e.isBoss ? 1150000 : 1600000);
          const cut = Math.min(staticCap, Math.max(1, Math.floor(e.hp * utilRanks.staticCutRatio * (1 - ri.res / 100))));
          const dealt = e.hp - Math.max(floorHp, e.hp - cut);
          if (dealt > 0) damageEnemy(e, dealt, heroStats, true);
        }
      }
      StageBridge.pops.push({ text: '⚡静电立场!', x: 7.4, lane: 1, color: '#7dd3fc', ttl: 20 });
    } else if (mKey === 'necrotic_artifice') {
      // 死灵：挂载持续 8 秒剧毒蚀骨 DoT（每5帧按毒抗结算跳字）+ 白骨吸收护甲！
      c.necroMiasmaCd = 125;
      const tickPoison = Math.max(12, Math.round((95 + rk1 * 12) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * utilCoreSynMult * getElemOverloadMultFor(true)));
      for (const e of aliveEnemies) {
        e.poisonDotTicks = 200;
        e.poisonDotDmg = tickPoison;
        e.openWoundsTicks = Math.max(e.openWoundsTicks || 0, 200);
      }
      const boneShield = Math.round((160 + rk1 * 22) * lvlScale);
      grantCappedAbsorbShield(c.hero, boneShield, 0.50);
      StageBridge.pops.push({ text: `☠蚀骨毒瘴+${boneShield}骨甲!`, x: 7.3, lane: 1, color: '#a3e635', ttl: 24 });
    } else if (mKey === 'horadric_arcanist') {
      const preserveVentPct = Math.min(85, heroStats.ks_charge_preserve_pct || 0);
      const preservedVent = preserveVentPct > 0 && Math.random() * 100 < preserveVentPct;
      if (docCode === 'B') {
        // 路线B【超新星奇点熔毁】：一次性倾泻全部沸腾炉温(≥80)，轰出烈焰+引力物理核爆、附带最大6.5%压碎重创与18%熔火护盾！
        const heatUsed = cr ? Math.max(50, cr.arcaneHeat || 50) : 80;
        if (cr) cr.arcaneHeat = preservedVent ? 56 : 18;
        if (preservedVent && typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '★无相保余烬56°!', x: 5.8, lane: 0, color: '#fbbf24', ttl: 20 });
        const heatSurgeMult = 1.38 + Math.min(0.45, Math.max(0, heatUsed - 80) * 0.022);
        const novaBase = Math.round((560 + rk1 * 30) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * utilCoreSynMult * heatSurgeMult * getElemOverloadMultFor(true));
        const moltenShield = Math.round(c.hero.maxHp * 0.18);
        grantCappedAbsorbShield(c.hero, moltenShield, 0.50);
        c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.round(c.hero.maxMana * 0.18));
        for (const e of aliveEnemies) {
          const riFire = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'fire');
          const riPhys = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'phys');
          const riLow = (!riFire.immune && (riPhys.immune || riFire.res <= riPhys.res)) ? riFire : riPhys;
          e.elapsed = Math.max(-14, e.elapsed - e.totalF * 0.36);
          if (riLow.immune) {
            applyCrossMasteryDiscordStrike(e, novaBase, true);
            continue;
          }
          const cbDiv = e.isUber ? 24 : (e.isBoss ? 15 : 9);
          const crushShock = Math.min(Math.floor(e.maxHp * 0.065), Math.floor(e.hp / cbDiv));
          const effR = riLow.res > 0 ? Math.floor(riLow.res * 0.55) : riLow.res;
          const nDmg = Math.max(1, Math.floor((novaBase + crushShock) * (1 - Math.min(95, effR) / 100)));
          damageEnemy(e, nDmg, heroStats);
        }
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_arcane_singularity', 7.55, 1, { size: 96, maxAge: 22, rotSpeed: -0.26 });
          StageBridge.pushBurstFx('vfx_meteor_fireball', 7.55, 1, { size: 92, maxAge: 20 });
          StageBridge.pops.push({ text: `💥超新星奇点熔毁(${heatUsed}°)!`, x: 7.5, lane: 0, color: '#fb923c', ttl: 30 });
        }
      } else {
        // 路线A【星轨稳态折射炮】：微泄炉温精准维持在 [58..88] 恒温减2帧带，并设 arcanistVentCd 确保破界射线平稳叠层！
        c.arcanistVentCd = 45;
        if (cr && !preservedVent) cr.arcaneHeat = Math.max(60, Math.min(72, (cr.arcaneHeat || 84) - 20));
        else if (cr && preservedVent) {
          cr.arcaneHeat = 74;
          if (typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '★无相稳态恒温74°!', x: 5.8, lane: 0, color: '#5eead4', ttl: 20 });
        }
        c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.round(c.hero.maxMana * 0.24));
        const ventBase = Math.round((480 + rk1 * 24) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * utilCoreSynMult * 1.52 * getElemOverloadMultFor(true));
        for (const e of aliveEnemies) {
          const ri = calcEnemyEffectiveLightRes(e, heroStats, mercStats);
          e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.14);
          if (ri.immune) {
            applyCrossMasteryDiscordStrike(e, ventBase, true);
            continue;
          }
          const effR = ri.res > 0 ? Math.floor(ri.res * 0.5) : ri.res;
          const vDmg = Math.max(1, Math.floor(ventBase * (1 - Math.min(95, effR) / 100)));
          damageEnemy(e, vDmg, heroStats);
        }
        StageBridge.pops.push({ text: '✦星轨稳态折射(-2帧不断档)!', x: 7.5, lane: 0, color: '#38bdf8', ttl: 26 });
      }
    } else if (mKey === 'zealot_penitent') {
      // 苦修：按阈值配置（28~55 怒气）施展【先祖断头处决】—— 纯魔狂暴无视物理免疫 + 必出压碎CB + 持续大流血 DoT！
      const gStaticZeal = Array.isArray(Game.gambits) ? Game.gambits.find((x: any) => x && x.kind === 'static_field') : null;
      const cfgZealRage = getGambitThresholdMeta(gStaticZeal || { kind: 'static_field' }, mKey, docCode, getActiveGambitPresetId()).effectiveVal;
      const rageCostNow = Math.min(55, Math.max(28, cfgZealRage || 55));
      c.penitentRage = Math.max(0, (c.penitentRage || 0) - rageCostNow);
      applyHeroEtherealWear('weapon');
      const target = aliveEnemies[0];
      if (target) {
        const guilRaw = Math.round((360 + (wepScaleSingle + griefBonus) * 0.72) * lvlScale * skillMult * edMult * keystoneMult * customClassMult * utilCoreSynMult * (1 + rk1 * 0.04) * getElemOverloadMultFor(true));
        const riGuil = calcEnemyEffectiveLightRes(target, heroStats, mercStats, 'magic');
        target.bleedDotTicks = 150;
        target.bleedDotDmg = Math.max(18, Math.round(guilRaw * 0.16));
        target.openWoundsTicks = 160;
        let finalGuil = 0;
        if (riGuil.immune) {
          applyCrossMasteryDiscordStrike(target, guilRaw, true);
        } else {
          const cbDiv = target.isUber ? 22 : (target.isBoss ? 14 : 8);
          const cbCut = Math.min(Math.floor(target.maxHp * 0.065), Math.floor(target.hp / cbDiv));
          finalGuil = Math.max(1, Math.floor((guilRaw + cbCut) * (1 - riGuil.res / 100)));
          damageEnemy(target, finalGuil, heroStats);
        }
        if (c.hero.hp > 0) {
          const guilHeal = Math.max(15, Math.round(c.hero.maxHp * 0.10) + Math.floor(finalGuil * ((heroStats.life_leech_pct || 6) / 320)));
          c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + guilHeal);
        }
        StageBridge.pops.push({ text: '💢先祖断头·纯魔撕裂!', x: 7.2, lane: 1, color: '#f97316', ttl: 28 });
      }
    } else if (mKey === 'holy_crusader') {
      // 圣骑：铺设 10 秒【奉献圣地】持续地面圣火 + 立即治疗主角与随从！
      c.consecrationCd = 130;
      c.consecrationTicks = 250;
      c.consecrationDmg = Math.max(14, Math.round((115 + rk1 * 13) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * utilCoreSynMult * getElemOverloadMultFor(true)));
      const healRatio = Math.min(0.30, (14 + rk1 * 0.6) / 100);
      c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + Math.round(c.hero.maxHp * healRatio));
      if (c.merc.hp > 0) c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.round(c.merc.maxHp * (healRatio + 0.05)));
      if (typeof MonsterEcologyRuntime !== 'undefined') {
        MonsterEcologyRuntime.cleanseTarget('hero', 'consecration');
        MonsterEcologyRuntime.cleanseTarget('merc', 'consecration');
      }
      StageBridge.pops.push({ text: '✝奉献圣地·净化群疗!', x: 6.8, lane: 1, color: '#fde047', ttl: 26 });
    } else if (mKey === 'shadow_assassin') {
      if (docCode === 'B') {
        // 路线B【凤凰武学影刃】：倾泻武学聚气球（马赛克/无相聚气最高85%概率保留满3球无限连踢！）
        const preservePct = Math.min(85, heroStats.ks_charge_preserve_pct || 0);
        const preserved = preservePct > 0 && Math.random() * 100 < preservePct;
        if (cr && !preserved) cr.martialCharges = 0;
        else if (preserved && typeof StageBridge !== 'undefined') StageBridge.pops.push({ text: '★无相保球×3!', x: 5.9, lane: 0, color: '#5eead4', ttl: 20 });
        applyHeroEtherealWear('weapon');
        const target = aliveEnemies[0];
        if (target) {
          const perKick = Math.max(18, Math.round((115 + (wepScaleSingle + griefBonus * 0.5) * 0.36) * lvlScale * skillMult * edMult * keystoneMult * customClassMult * utilCoreSynMult * (1 + rk1 * 0.05) * elemOverloadMult));
          let sumKick = 0;
          const totKicks = 4 + Math.max(0, Math.min(2, Math.floor(heroStats.finisher_extra_strikes || 0)));
          const kickCbProb = Math.min(0.85, Math.max(0, (heroStats.crushing_blow_pct || 25) / 100)) * 0.24;
          for (let k = 0; k < totKicks; k++) {
            let kd = perKick;
            if (Math.random() < kickCbProb) {
              const cbDiv = target.isUber ? 36 : (target.isBoss ? 24 : 10);
              kd += Math.min(Math.round(perKick * 6.0), Math.floor(target.hp / cbDiv));
            }
            sumKick += kd;
          }
          const riKick0 = calcEnemyEffectiveLightRes(target, heroStats, mercStats);
          let dealtKick0 = 0;
          if (riKick0.immune) {
            // 双龙爪终结含实体双爪物理踢击：遭遇炎雷双免怪时自动按物理利爪结算 82% 破甲伤害，杜绝武学双爪被双元素免疫锁死在 0 输出！
            const riKickPhys = calcEnemyEffectiveLightRes(target, heroStats, mercStats, 'phys');
            if (!riKickPhys.immune) {
              dealtKick0 = Math.max(1, Math.floor(sumKick * 0.82 * (1 - riKickPhys.res / 100)));
              damageEnemy(target, dealtKick0, heroStats);
            }
            applyCrossMasteryDiscordStrike(target, sumKick, riKickPhys.immune);
          } else {
            dealtKick0 = Math.max(1, Math.floor(sumKick * (1 - riKick0.res / 100)));
            damageEnemy(target, dealtKick0, heroStats);
          }
          if (dealtKick0 > 0 && c.hero.hp > 0) {
            const kickHeal = Math.max(15, Math.round(c.hero.maxHp * 0.10) + Math.floor(dealtKick0 * ((heroStats.life_leech_pct || 6) / 300)));
            c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + kickHeal);
          }
          for (const em of aliveEnemies.slice(1)) {
            const splashKickRaw = Math.round(perKick * 1.65);
            const riKickS = calcEnemyEffectiveLightRes(em, heroStats, mercStats);
            if (riKickS.immune) applyCrossMasteryDiscordStrike(em, splashKickRaw, true);
            else damageEnemy(em, Math.max(1, Math.floor(splashKickRaw * (1 - riKickS.res / 100))), heroStats);
          }
          StageBridge.pushBurstFx('vfx_phoenix_dragon_claw', 7.2, 1, { size: 80, maxAge: 18, rotSpeed: 0.1 });
          StageBridge.pops.push({ text: '🗡三球终结·五连龙爪!', x: 7.2, lane: 1, color: '#f97316', ttl: 28 });
        }
      } else {
        // 路线A【机关亡者哨卫】：零近战突进！远程投掷【火焰爆震簇弹】并驱动场上全部哨卫塔立即同步超载齐射！
        const sents = cr ? Math.max(1, cr.activeSentries || 1) : 2;
        const preserveTrapPct = Math.min(85, heroStats.ks_charge_preserve_pct || 0);
        if (cr) {
          if (!(preserveTrapPct > 0 && Math.random() * 100 < preserveTrapPct)) cr.trapOverloadCharges = 0;
          cr.sentryLaserFrames = 5;
        }
        const trapBoost = 1 + (heroStats.summon_pack_power_pct || 0) / 120;
        const bombBase = Math.max(26, Math.round((265 + rk1 * 14) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * trapBoost * utilCoreSynMult * getElemOverloadMultFor(true)));
        const sentryVolleyBase = Math.max(18, Math.round((78 * sents) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * trapBoost * utilCoreSynMult * (1 + rk1 * 0.04) * getElemOverloadMultFor(true)));
        for (const em of aliveEnemies) {
          // 1) 远程火焰爆震簇弹（火系结算）
          const riFireBomb = calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'fire');
          if (!riFireBomb.immune) {
            damageEnemy(em, Math.max(1, Math.floor(bombBase * (1 - riFireBomb.res / 100))), heroStats);
          } else {
            applyCrossMasteryDiscordStrike(em, bombBase, true);
          }
          // 2) 号令场上全部哨卫塔立即同步超载雷射齐射（电系/转伤主系结算，兑现技能文案承诺！）
          if (em.hp > 0) {
            const riSentry = calcEnemyEffectiveLightRes(em, heroStats, mercStats);
            if (!riSentry.immune) {
              damageEnemy(em, Math.max(1, Math.floor(sentryVolleyBase * (1 - riSentry.res / 100))), heroStats);
            }
          }
        }
        StageBridge.pushBurstFx('vfx_fire_blast_trap', 7.5, 1, { size: 84, maxAge: 20, rotSpeed: 0.08 });
        StageBridge.pops.push({ text: `💣火焰爆震·${sents}塔超载!`, x: 7.4, lane: 0, color: '#2dd4bf', ttl: 28 });
      }
    } else if (mKey === 'valkyrie_ranger') {
      // 游侠：路线A铺设9秒【高空霜火箭雨】，路线B投射9秒【雷云风暴标·天罚电网】，且出手瞬间立即落地造成首波弹幕直伤！
      c.arrowRainCd = 180;
      c.arrowRainTicks = 225;
      c.arrowRainDmg = Math.max(14, Math.round((76 + (wepScaleAoe + griefBonus * 0.45) * 0.38 + rk1 * 9) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * utilCoreSynMult * elemOverloadMult));
      for (const e of aliveEnemies) {
        e.elapsed = Math.max(-8, e.elapsed - e.totalF * 0.22);
        const riAr = calcEnemyEffectiveLightRes(e, heroStats, mercStats);
        if (!riAr.immune) {
          damageEnemy(e, Math.max(1, Math.floor(c.arrowRainDmg * 1.45 * (1 - riAr.res / 100))), heroStats);
        }
      }
      StageBridge.pops.push(docCode === 'B'
        ? { text: '⚡雷云天罚电网!', x: 7.6, lane: 0, color: '#7dd3fc', ttl: 24 }
        : { text: '🏹霜火箭雨覆盖!', x: 7.6, lane: 0, color: '#fbbf24', ttl: 24 });
    } else if (mKey === 'primal_druid') {
      // 德鲁伊：吹响【万兽奔袭统帅令】（5s冷却）—— 狼熊立即双倍齐扑 + 震晕推条 + 撕裂大流血 DoT！
      c.packStampedeCd = 125;
      const sumBoost = 1 + (heroStats.summon_pack_power_pct || 0) / 110;
      const stampDmg = Math.max(28, Math.round((345 + rk1 * 22) * lvlScale * skillMult * edMult * treeMult * keystoneMult * customClassMult * sumBoost * utilCoreSynMult * (1 + rk1 * 0.03)));
      for (const e of aliveEnemies) {
        e.elapsed = Math.max(-8, e.elapsed - e.totalF * 0.35);
        e.bleedDotTicks = 150;
        e.bleedDotDmg = Math.max(15, Math.round(stampDmg * 0.18));
        e.openWoundsTicks = 160;
        const riStamp = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'phys');
        if (riStamp.immune) applyCrossMasteryDiscordStrike(e, stampDmg, true);
        else damageEnemy(e, Math.max(1, Math.floor(stampDmg * (1 - riStamp.res / 100))), heroStats);
      }
      StageBridge.pops.push({ text: '🐺万兽奔袭齐扑!', x: 7.1, lane: 2, color: '#4ade80', ttl: 26 });
    }
    if (mKey !== 'holy_crusader' && typeof ItemProcRuntime !== 'undefined') {
      const stillAliveSf = aliveEnemies.filter(x => x.hp > 0);
      if (stillAliveSf.length > 0) ItemProcRuntime.onHeroActionHit(kind, kit.isMartial, stillAliveSf, heroStats, mercStats);
    }
    return;
  }

  // 主攻与单点技能积攒各专精专属异构资源（苦修怒气 / 武学聚气球 / 死灵产尸引爆 / 游侠印记暴击增幅）
  if (mKey === 'zealot_penitent') {
    c.penitentRage = Math.min(100, (c.penitentRage || 0) + (kind === 'chain_light' ? 22 : 28));
  } else if (mKey === 'shadow_assassin' && cr) {
    if (docCode === 'B') {
      cr.martialCharges = Math.min(3, (cr.martialCharges || 0) + (kind === 'chain_light' ? 2 : 1));
    } else {
      cr.trapOverloadCharges = Math.min(3, (cr.trapOverloadCharges || 0) + 1);
    }
  } else if (mKey === 'necrotic_artifice' && docCode !== 'B' && kind === 'chain_light' && cr && (cr.corpsesOnStage || 0) > 0) {
    cr.corpsesOnStage -= 1;
    for (const em of aliveEnemies) {
      const ce = Math.min(Math.round(7600 * lvlScale), Math.max(45, Math.floor(em.maxHp * 0.16)));
      const mrCeA = calcSkillMitigatedDamage(em, ce, heroStats, mercStats, ['phys', 'fire']);
      if (!mrCeA.immune && mrCeA.dmg > 0) damageEnemy(em, mrCeA.dmg, heroStats);
    }
    StageBridge.pops.push({ text: '💀骸骨尸爆!', x: 7.8, lane: 0, color: '#bef264', ttl: 22 });
  }

  if (kind === 'chain_light') {
    const rawAoe = kit.skills.chain_light.aoeRange || [70, 780];
    const [minD, maxD] = [Math.max(12, Math.round(rawAoe[0] * lvlScale)), Math.max(24, Math.round(rawAoe[1] * lvlScale))];
    const pierceChance = heroStats.pierce_arrow_pct || 0;
    const dualAoeLoneMult = aliveEnemies.length === 1 ? (mKey === 'storm_sorcery' ? 1.88 : (mKey === 'primal_druid' ? 1.65 : 1.38)) : 1.0;
    const dualAoeAmp = (kit.isDualAoeRoute ? ((c.dualAoeZoneTicks || 0) > 0 ? 1.16 : 1.0) * dualAoeLoneMult : 1.0);
    for (const e of aliveEnemies) {
      let raw = Math.floor((randInt(minD, maxD) + wepScaleAoe + griefBonus * 0.75) * mult * dualAoeAmp);
      const aoeElemOverride = (mKey === 'necrotic_artifice' && docCode === 'B') ? 'poison' : null;
      // 朔风游侠特权：路线A多重穿刺折返 vs 路线B泰坦闪电之怒按怪群密度裂变电弧！
      if (mKey === 'valkyrie_ranger') {
        if (docCode === 'B') {
          const splitBonus = 1 + Math.min(0.42, aliveEnemies.length * 0.10);
          raw = Math.floor(raw * splitBonus);
        } else if (Math.random() * 100 < pierceChance) {
          raw = Math.floor(raw * 1.24);
          e.elapsed = Math.max(-12, e.elapsed - e.totalF * 0.22);
        }
      }
      const convAoe = computeV2ConvertedMitigatedDamage(e, raw, aoeElemOverride);
      const ri = convAoe.primaryRi;
      if (!convAoe.anyHit) {
        continue;
      }
      if (mKey === 'storm_sorcery' && docCode === 'B') {
        e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.20); // 凛冬冰封球霜冻迟缓
      } else if (mKey === 'primal_druid' && docCode !== 'B') {
        e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.14); // 极地龙卷风寒流推条
      } else if (mKey === 'horadric_arcanist' && docCode !== 'B') {
        e.elapsed = Math.max(-9, e.elapsed - e.totalF * 0.10); // 星轨棱镜星霜微寒减速
      }
      const dmg = convAoe.totalDmg;
      if (Boolean(InvariantAuditorCore) && InvariantAuditorCore.traceFormulaEnabled && e === aliveEnemies[0]) {
        InvariantAuditorCore.recordOutgoingTrace({
          skill: kit.skills.chain_light.name, target: e.name, baseRange: [minD, maxD], wepAdd: wepScaleAoe, griefAdd: Math.round(griefBonus * 0.75),
          skillBonus, edMult, treeMult, keystoneMult, critMult, raw, elem: getActiveDamageProfile().label, effRes: ri.res, sundered: ri.sunderApplied, cbCut: 0, finalDmg: dmg
        });
      }
      if (activeDmgProf.convertedFromPhys) {
        if (activeDmgProf.elem === 'cold') e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.14);
        else if (activeDmgProf.elem === 'poison') e.openWoundsTicks = Math.max(e.openWoundsTicks || 0, 130);
      }
      damageEnemy(e, dmg, heroStats);
      const drainEffAoe = heroStats.leech_effectiveness_mult ?? 1.0;
      const feralLeechAoe = (mKey === 'primal_druid' && docCode === 'B' && (c.feralRageTicks || 0) > 0) ? 12 : 0;
      const totLeechAoe = (heroStats.life_leech_pct || 0) + feralLeechAoe;
      if (kit.isMartial && totLeechAoe > 0 && c.hero.hp > 0) {
        const aoeLeech = Math.max(1, Math.floor(dmg * drainEffAoe * (totLeechAoe / (aliveEnemies.length > 1 ? 520 : 340))));
        c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + aoeLeech);
      }
      if ((heroStats.spell_vamp_pct || 0) > 0 && (!kit.isMartial || activeDmgProf.elem !== 'phys') && c.hero.hp > 0) {
        const svHeal = Math.max(1, Math.floor(dmg * drainEffAoe * (heroStats.spell_vamp_pct / (aliveEnemies.length > 1 ? 460 : 280))));
        c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + svHeal);
      }
      triggerV2KeystoneOnHit(e);
    }
  } else if (kit.isDualAoeRoute && kit.skills.light_bolt && kit.skills.light_bolt.isTacticalAoe && !(c && c.hero && c.hero.isBasicFallback)) {
    // v57：双范围法术流派的第 2 周期范围领域技能（火山裂 / 九天陨石 / 秽血骨牢阵 / 星辰坍缩阵）——严格受 3.4s~3.8s 冷却与非叠加地火预算约束，杜绝数值膨胀！
    const tacSk = kit.skills.light_bolt;
    c.dualAoeTacticalCd = tacSk.cdTicks || 90;
    c.dualAoeZoneTicks = tacSk.zoneTicks || 95;
    c.dualAoeZoneKind = tacSk.zoneKind || 'druid_fissure';
    const rawTac = tacSk.singleRange || [195, 435];
    const [minT, maxT] = [Math.max(14, Math.round(rawTac[0] * lvlScale)), Math.max(28, Math.round(rawTac[1] * lvlScale))];
    const loneCenterMult = aliveEnemies.length === 1 ? (mKey === 'storm_sorcery' ? 1.98 : (mKey === 'primal_druid' ? 1.75 : 1.45)) : 1.0;
    // v85 修复 #4：双范围流派地面持续伤害（陨石火海 / 秽血骨牢瘴气 / 坍缩阵 / 火山裂）完整接入精力法伤乘区 (edMult) 与元素超载 (×1.38)
    const avgTacBase = Math.round(((minT + maxT) * 0.5) * skillMult * edMult * treeMult * keystoneMult * customClassMult * getElemOverloadMultFor(true));
    c.dualAoeZoneDmg = Math.max(12, Math.round(avgTacBase * 0.24));
    c.dualAoeZoneElem = c.dualAoeZoneKind === 'necro_miasma' ? 'poison' : (tacSk.procElem === 'fire_phys_low' ? 'fire' : (tacSk.procElem || 'fire'));

    if (c.dualAoeZoneKind === 'necro_miasma' && cr) {
      cr.corpsesOnStage = Math.min(6, (cr.corpsesOnStage || 0) + 1);
    } else if (c.dualAoeZoneKind === 'arc_collapse' && cr) {
      cr.arcaneHeat = Math.min(100, (cr.arcaneHeat || 25) + 16);
    }

    for (const e of aliveEnemies) {
      let riTac;
      if (tacSk.procElem === 'fire_phys_low') {
        const riFire = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'fire');
        const riPhys = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'phys');
        riTac = (!riFire.immune && (riPhys.immune || riFire.res <= riPhys.res)) ? riFire : riPhys;
      } else {
        riTac = calcEnemyEffectiveLightRes(e, heroStats, mercStats, tacSk.procElem || null);
      }
      if (c.dualAoeZoneKind === 'druid_fissure') {
        e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.20);
      } else if (c.dualAoeZoneKind === 'necro_miasma') {
        e.openWoundsTicks = Math.max(e.openWoundsTicks || 0, 160);
      } else if (c.dualAoeZoneKind === 'arc_collapse') {
        e.elapsed = Math.max(-10, e.elapsed - e.totalF * 0.22);
      }
      const raw = Math.floor(randInt(minT, maxT) * mult * loneCenterMult);
      const convTac = computeV2ConvertedMitigatedDamage(e, raw, riTac.elem || null);
      if (!convTac.anyHit) {
        continue;
      }
      const dmg = convTac.totalDmg;
      if (Boolean(InvariantAuditorCore) && InvariantAuditorCore.traceFormulaEnabled && e === aliveEnemies[0]) {
        InvariantAuditorCore.recordOutgoingTrace({
          skill: tacSk.name, target: e.name, baseRange: [minT, maxT], wepAdd: 0, griefAdd: 0,
          skillBonus, edMult, treeMult, keystoneMult, critMult, raw, elem: riTac.elemLabel || getActiveDamageProfile().label, effRes: riTac.res, sundered: riTac.sunderApplied, cbCut: 0, finalDmg: dmg
        });
      }
      damageEnemy(e, dmg, heroStats);
      if ((heroStats.spell_vamp_pct || 0) > 0 && c.hero.hp > 0) {
        const drainEffTac = heroStats.leech_effectiveness_mult ?? 1.0;
        const svTac = Math.max(1, Math.floor(dmg * drainEffTac * (heroStats.spell_vamp_pct / 420)));
        c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + svTac);
      }
      triggerV2KeystoneOnHit(e);
    }
    if (typeof StageBridge !== 'undefined') {
      if (c.dualAoeZoneKind === 'druid_fissure') {
        StageBridge.pushBurstFx('vfx_meteor_fireball', 7.45, 1, { size: 92, maxAge: 22 });
        StageBridge.pushBurstFx('vfx_meteor_fireball', 7.15, 0, { size: 74, maxAge: 19 });
        StageBridge.pushBurstFx('vfx_meteor_fireball', 7.95, 2, { size: 76, maxAge: 20 });
        StageBridge.pops.push({ text: '🌋毁天灭地·火山喷发!', x: 7.45, lane: 1, color: '#fb923c', ttl: 26 });
      } else if (c.dualAoeZoneKind === 'sorc_pyre') {
        StageBridge.pushBurstFx('vfx_meteor_fireball', 7.55, 1, { size: 88, maxAge: 20 });
        StageBridge.pops.push({ text: '☄️九天陨石·焦土火海!', x: 7.55, lane: 0, color: '#f97316', ttl: 24 });
      } else if (c.dualAoeZoneKind === 'necro_miasma') {
        StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.5, 1, { size: 82, maxAge: 18 });
        StageBridge.pops.push({ text: '☠秽血骨牢·凝尸疫阵!', x: 7.5, lane: 2, color: '#a3e635', ttl: 24 });
      } else if (c.dualAoeZoneKind === 'arc_collapse') {
        StageBridge.pushBurstFx('vfx_arcane_singularity', 7.5, 1, { size: 88, maxAge: 19, rotSpeed: -0.24 });
        StageBridge.pushBurstFx('vfx_meteor_fireball', 7.55, 1, { size: 78, maxAge: 18 });
        StageBridge.pops.push({ text: '🔥星辰坍缩·日冕重力阵!', x: 7.5, lane: 1, color: '#fb923c', ttl: 24 });
      }
    }
  } else {
    const target = aliveEnemies[0];
    if (!target) return;
    const rawSingle = kit.skills.light_bolt.singleRange || [110, 1180];
    const fbScale = (c && c.hero && c.hero.isBasicFallback && !kit.isMartial) ? 0.52 : 1.0;
    const [minD, maxD] = [Math.max(12, Math.round(rawSingle[0] * lvlScale * fbScale)), Math.max(24, Math.round(rawSingle[1] * lvlScale * fbScale))];
    let raw = Math.floor((randInt(minD, maxD) + wepScaleSingle + griefBonus) * mult);
    const ri = calcEnemyEffectiveLightRes(target, heroStats, mercStats);
    // v83 修复 #4：游侠贯穿后排独立检定后排目标自身抗性与免疫状态（不再复用前排 ri.res，前排免疫时箭矢仍可穿透并独立检定后排）
    if (mKey === 'valkyrie_ranger') {
      if (Math.random() < 0.28) {
        raw = Math.floor(raw * 1.22);
        StageBridge.pops.push(docCode === 'B'
          ? { text: '⚡四重暴击雷矛!', x: 7.4, lane: 1, color: '#7dd3fc', ttl: 22 }
          : { text: '双倍致命箭!', x: 7.4, lane: 1, color: '#fde047', ttl: 22 });
      }
      if (!ri.immune) {
        target.elapsed = Math.max(0, target.elapsed - target.totalF * 0.34);
      }
      if (aliveEnemies[1] && Math.random() * 100 < (heroStats.pierce_arrow_pct || 65)) {
        const backRaw = Math.floor(raw * 0.55);
        const riBack = calcEnemyEffectiveLightRes(aliveEnemies[1], heroStats, mercStats);
        if (riBack.immune) {
          applyCrossMasteryDiscordStrike(aliveEnemies[1], backRaw, true);
        } else {
          const pDmg = Math.max(1, Math.floor(backRaw * (1 - riBack.res / 100)));
          damageEnemy(aliveEnemies[1], pDmg, heroStats);
          applyCrossMasteryDiscordStrike(aliveEnemies[1], backRaw, false);
        }
      }
    }
    if (ri.immune) {
      // 夜帷刺客路线B【双龙爪·虎击双吸爪】自带实体双爪物理撕裂底伤：面对炎雷双免怪时按物理抗性结算双爪挥砍并正常吸血！
      if (mKey === 'shadow_assassin' && docCode === 'B') {
        const riClawPhys = calcEnemyEffectiveLightRes(target, heroStats, mercStats, 'phys');
        if (!riClawPhys.immune) {
          const physClawDmg = Math.max(1, Math.floor(raw * 0.82 * (1 - riClawPhys.res / 100)));
          damageEnemy(target, physClawDmg, heroStats);
          const drainEffClaw = heroStats.leech_effectiveness_mult ?? 1.0;
          const totLeechClaw = heroStats.life_leech_pct || 0;
          if (totLeechClaw > 0 && Game.combat.hero.hp > 0) {
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.max(1, Math.floor(physClawDmg * drainEffClaw * (totLeechClaw / 340))));
          }
          applyCrossMasteryDiscordStrike(target, raw, false);
        } else {
          applyCrossMasteryDiscordStrike(target, raw, true);
        }
      } else {
        applyCrossMasteryDiscordStrike(target, raw, true);
      }
    } else {
      // 苍穹司祭路线A【高压闪电束·电离击穿】：连续轰击同一首领逐层电离感电，每层 +11% 融王伤害（最高5层 +55%！）
      if (mKey === 'storm_sorcery' && docCode !== 'B') {
        target._stormIonizeStacks = Math.min(5, (target._stormIonizeStacks || 0) + 1);
        raw = Math.floor(raw * (1 + target._stormIonizeStacks * 0.11));
      }
      // 司辰秘术师路线A【赫拉迪姆破界射线】：连续聚焦同一目标逐层升温解体，每层 +14% 融王伤害（最高5层 +70%！）
      if (mKey === 'horadric_arcanist' && docCode !== 'B') {
        target._prismFocusStacks = Math.min(5, (target._prismFocusStacks || 0) + 1);
        raw = Math.floor(raw * (1 + target._prismFocusStacks * 0.14));
        if (target._prismFocusStacks >= 3 && typeof StageBridge !== 'undefined' && (target._prismFocusStacks === 5 || Math.random() < 0.45)) {
          StageBridge.pops.push({ text: `✦破界聚焦×${target._prismFocusStacks}(+${target._prismFocusStacks * 14}%)!`, x: 7.35, lane: 1, color: '#38bdf8', ttl: 20 });
        }
      }
      // 圣盾路线B盾击处决额外 +20% 压碎率；游侠路线B充能一击对大体型首领倾泻四重感电雷球！
      if (mKey === 'valkyrie_ranger' && docCode === 'B') {
        raw = Math.floor(raw * (target.isBoss ? 1.05 : 1.02));
      } else if (mKey === 'holy_crusader' && docCode !== 'B' && target.isBoss) {
        raw = Math.floor(raw * 1.24); // 天堂之拳对魔神首领降下圣光审判聚焦加成
      } else if (mKey === 'shadow_assassin' && docCode !== 'B' && target.isBoss) {
        raw = Math.floor(raw * 1.22); // 电能守卫聚能电阱对孤立首领高压锁死加成
      }
      const durielCbAdd = (heroStats.mi_duriel_holy_freeze || 0) > 0 ? 25 : 0;
      // Core-Sim v2 Dual-Locked Crushing Blow: scaled by `v2SlotSkillSpec.procCoeff` AND capped at `6.0x` direct hit!
      const rawCbPct = Math.min(85, (heroStats.crushing_blow_pct || 0) + (mKey === 'holy_crusader' && docCode === 'B' ? 20 : 0) + durielCbAdd);
      const effCbChancePct = rawCbPct * (v2SlotSkillSpec.procCoeff || 0.75);
      const baseDirectRaw = raw;
      let lastCbCut = 0;
      if ((kit.isMartial || mKey === 'holy_crusader' || mKey === 'primal_druid' || durielCbAdd > 0) && effCbChancePct > 0 && Math.random() * 100 < effCbChancePct) {
        const cbDiv = target.isUber ? 36 : (target.isBoss ? 24 : (target.isElite ? 16 : 10));
        lastCbCut = Math.min(Math.round(baseDirectRaw * 6.0), Math.floor(target.hp / cbDiv));
        raw += lastCbCut;
      }
      const convSingle = computeV2ConvertedMitigatedDamage(target, raw, null);
      const dmg = convSingle.anyHit ? convSingle.totalDmg : Math.max(1, Math.floor(raw * (1 - ri.res / 100)));
      if (Boolean(InvariantAuditorCore) && InvariantAuditorCore.traceFormulaEnabled) {
        InvariantAuditorCore.recordOutgoingTrace({
          skill: kit.skills.light_bolt.name, target: target.name, baseRange: [minD, maxD], wepAdd: wepScaleSingle, griefAdd: Math.round(griefBonus),
          skillBonus, edMult, treeMult, keystoneMult, critMult, raw, elem: getActiveDamageProfile().label, effRes: ri.res, sundered: ri.sunderApplied, cbCut: lastCbCut, finalDmg: dmg
        });
      }
      damageEnemy(target, dmg, heroStats);
      triggerV2KeystoneOnHit(target);
      // 圣骑路线A【天堂之拳·圣光裁决】：神圣天雷命中主目标后向周围恶魔溅射纯魔圣光弹（按各溅射目标自身魔抗与免疫独立结算）！
      if (mKey === 'holy_crusader' && docCode !== 'B') {
        StageBridge.pushBurstFx('vfx_fist_of_heavens', 7.4, 1, { size: 78, maxAge: 16 });
        const holyBoltRaw = Math.max(1, Math.round(raw * 0.42));
        for (const extra of aliveEnemies.slice(1, 3)) {
          const riExtra = calcEnemyEffectiveLightRes(extra, heroStats, mercStats, 'magic');
          if (riExtra.immune) applyCrossMasteryDiscordStrike(extra, holyBoltRaw, true);
          else damageEnemy(extra, Math.max(1, Math.floor(holyBoltRaw * (1 - riExtra.res / 100))), heroStats);
        }
      }
      // 影武路线A【电能守卫·聚能电阱】：远程电阱爆发视觉特效
      if (mKey === 'shadow_assassin' && docCode !== 'B') {
        StageBridge.pushBurstFx('vfx_fire_blast_trap', 7.4, 1, { size: 68, maxAge: 15 });
      }
      if (activeDmgProf.convertedFromPhys) {
        if (activeDmgProf.elem === 'cold') target.elapsed = Math.max(-10, target.elapsed - target.totalF * 0.16);
        else if (activeDmgProf.elem === 'poison') target.openWoundsTicks = Math.max(target.openWoundsTicks || 0, 150);
      }
      // 物理/弓系/狼熊战躯享受生命偷取；v65 法系/转伤流派享受【法术伤害吸血 (spell_vamp_pct)】站桩虹吸！
      const drainEffSingle = heroStats.leech_effectiveness_mult ?? 1.0;
      const feralLeechBonus = (mKey === 'primal_druid' && docCode === 'B' && (Game.combat.feralRageTicks || 0) > 0) ? 12 : 0;
      const totLeech = (heroStats.life_leech_pct || 0) + feralLeechBonus;
      if (kit.isMartial && totLeech > 0 && Game.combat.hero.hp > 0) {
        const leech = Math.max(1, Math.floor(dmg * drainEffSingle * (totLeech / 340)));
        Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + leech);
      }
      if ((heroStats.spell_vamp_pct || 0) > 0 && (!kit.isMartial || activeDmgProf.elem !== 'phys') && Game.combat.hero.hp > 0) {
        const svSingle = Math.max(1, Math.floor(dmg * drainEffSingle * (heroStats.spell_vamp_pct / 270)));
        Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + svSingle);
      }
    }
  }
  if (typeof ItemProcRuntime !== 'undefined') {
    const stillAlive = aliveEnemies.filter(x => x.hp > 0);
    if (stillAlive.length > 0) ItemProcRuntime.onHeroActionHit(kind, kit.isMartial, stillAlive, heroStats, mercStats);
  }
}

export function damageEnemy(enemy, dmg, heroStats, skipAmbush = false) {
  if (!enemy || enemy.hp <= 0) return;
  let effDmg = Number.isFinite(dmg) ? Math.max(1, Math.min(2500000, Math.round(dmg))) : 1;
  // 赛道 C：暗影潜行切后排 — 开场针对精英首领的首击必出 2.15 倍破甲背刺！
  if (!skipAmbush && Game.combat && Game.combat.shadowAmbushReady && (enemy.isElite || enemy.isBoss)) {
    Game.combat.shadowAmbushReady = false;
    effDmg = Math.round(effDmg * 2.15);
    if (typeof StageBridge !== 'undefined') {
      StageBridge.pops.push({ text: `🗡暗影背刺×2.15!`, x: 7.35, lane: 0, color: '#2dd4bf', ttl: 26 });
    }
  }
  if (heroStats && (heroStats.open_wounds_chance_pct || 0) > 0 && Math.random() * 100 < heroStats.open_wounds_chance_pct) {
    enemy.openWoundsTicks = Math.max(enemy.openWoundsTicks || 0, 125); // 5秒撕裂流血锁死红门自愈
  }
  const overkillRaw = Math.max(0, effDmg - enemy.hp);
  const actual = Math.min(enemy.hp, effDmg);
  enemy.hp -= actual;
  Game.combat.recentDmgWindow.push({ tick: Game.combat.tick, dmg: actual });

  if (typeof Stage7Runtime !== 'undefined' && enemy.hp > 0) {
    Stage7Runtime.onEnemyDamaged(enemy, actual, heroStats);
  }
  if (actual > 0) {
    const heavyRatio = actual / Math.max(1, enemy.maxHp || 100);
    enemy._hitFlashFrames = Math.max(enemy._hitFlashFrames || 0, heavyRatio >= 0.14 ? 3 : 2);
    if (heavyRatio >= 0.22 && (enemy.isElite || enemy.isBoss) && typeof StageBridge !== 'undefined' && typeof StageBridge.triggerImpactShake === 'function') {
      StageBridge.triggerImpactShake(3, 1.8);
    }
  }
  if (enemy.hp <= 0) {
    onMonsterKilled(enemy, heroStats);
    // 赛道 B2：近战先锋破阵顺劈 — 严格限定为近战先锋流派（绝不让穿高跑鞋的远程法师/陷阱刺客触发近战顺劈！）
    const mobNow = getMobilityProfile(heroStats);
    const frw = mobNow.frw || 0;
    if (mobNow.hasMeleeCleave && overkillRaw >= 25 && frw >= 15 && !damageEnemy._inMomentumCleave) {
      const cleaveRatio = Math.min(0.85, 0.30 + frw * 0.008);
      const mercNowClv = getMercAggregatedStats();
      // v85 修复 #1：先将前排溢出伤害还原为未减伤基准值，再严格按后排目标自身的有效抗性 (riClv.res) 与免疫状态独立结算顺劈减伤
      const riKilled = calcEnemyEffectiveLightRes(enemy, heroStats, mercNowClv);
      const killedMitFactor = (!riKilled.immune && riKilled.res < 95) ? Math.max(0.12, 1 - riKilled.res / 100) : 1.0;
      const unmitigatedOverkill = Math.round(overkillRaw / killedMitFactor);
      const rawCleaveBase = Math.round(unmitigatedOverkill * cleaveRatio);
      const nextAlive = Game.combat.enemies.find(x => x.uid !== enemy.uid && x.hp > 0);
      if (nextAlive && rawCleaveBase >= 15) {
        const riClv = calcEnemyEffectiveLightRes(nextAlive, heroStats, mercNowClv);
        if (!riClv.immune) {
          const finalCleaveDmg = Math.max(1, Math.floor(rawCleaveBase * (1 - riClv.res / 100)));
          damageEnemy._inMomentumCleave = true;
          try {
            if (typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: `⚡顺劈+${finalCleaveDmg}`, x: 8.1, lane: 2, color: '#34d399', ttl: 20 });
            }
            damageEnemy(nextAlive, finalCleaveDmg, heroStats);
          } finally {
            damageEnemy._inMomentumCleave = false;
          }
        }
      } else if (!nextAlive && rawCleaveBase >= 20) {
        Game.combat.bankedMomentumDmg = Math.min(22000, rawCleaveBase);
      }
    }
  }
}

export namespace damageEnemy {
  export let _inMomentumCleave = false;
}
// =========================================================================
// 8. 怪物击杀 TC 掉落、现代过滤器现场拆解与圣杯点亮
// =========================================================================
export function onMonsterKilled(enemy, heroStats) {
  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0];
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.grantMonsterKillXp(enemy, node);
  }
  const activeSlForDrop = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const expStreakNow = (activeSlForDrop && activeSlForDrop.battleTrackMode !== 'waypoint') ? Math.min(15, Number(activeSlForDrop.expeditionStreak) || 0) : 0;
  const diffSpec = getActiveDifficultySpec();
  const currDagForBoss = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
    ? ChronicleRuntime.getCurrentDagNode()
    : null;
  if (enemy.isBoss) {
    const isFirstExpBossClear = Boolean(
      activeSlForDrop &&
      activeSlForDrop.battleTrackMode !== 'waypoint' &&
      currDagForBoss &&
      currDagForBoss.type === 'boss' &&
      !currDagForBoss.cleared
    );
    const emberChance = isFirstExpBossClear ? 1.0 : (diffSpec.id === 'hell' ? 0.35 : (diffSpec.id === 'nightmare' ? 0.16 : 0.06));
    const atlasChance = isFirstExpBossClear ? 1.0 : (diffSpec.id === 'hell' ? 0.15 : (diffSpec.id === 'nightmare' ? 0.05 : 0));
    const gotEmber = Math.random() < emberChance;
    const gotAtlas = Math.random() < atlasChance;
    if (gotEmber || gotAtlas) {
      const extraEmber = (gotEmber && expStreakNow >= 9 && Math.random() < 0.35) ? 1 : 0;
      const emberAdd = gotEmber ? (1 + extraEmber) : 0;
      if (emberAdd > 0) Game.drawer.materials.eternal_ember += emberAdd;
      if (gotAtlas) Game.atlasPoints += 1;
      const rewardParts = [];
      if (emberAdd > 0) rewardParts.push(`【永恒余烬 +${emberAdd}】${extraEmber ? '(连斩暴击!)' : ''}`);
      if (gotAtlas) rewardParts.push('【异界星盘点 +1】');
      pushLog(`讨伐魔神【${enemy.name}】成功！获得${rewardParts.join('与')}！`, 'q-fused font-bold');
    }
  }
  // v54 校准版世界之石碎片掉率（修复小怪固定+22%/星盘级泛滥问题；普通难度仅章节魔神低概率初见，噩梦/地狱聚焦恐怖地带精英与首领！）
  const isTzForWs = Boolean(node && (node.type === 'tz' || node.isTz));
  let baseWsProb = 0;
  if (diffSpec.id === 'normal') {
    baseWsProb = enemy.isBoss ? 0.045 : 0;
  } else if (diffSpec.id === 'nightmare') {
    baseWsProb = enemy.isBoss ? 0.065 : (enemy.isElite ? 0.015 : 0.0010);
  } else {
    baseWsProb = enemy.isBoss ? 0.11 : (enemy.isElite ? 0.032 : 0.0024);
  }
  const tzWsMult = isTzForWs ? 1.65 : 1.0;
  const atlasWsMult = 1 + (Game.atlasRanks.at_worldstone || 0) * 0.22;
  const streakWsBonus = (diffSpec.id !== 'normal' && expStreakNow >= 9 && (enemy.isElite || enemy.isBoss)) ? 0.025 : 0;
  const wsChance = baseWsProb > 0 ? Math.min(0.28, baseWsProb * tzWsMult * atlasWsMult + streakWsBonus) : 0;
  if (wsChance > 0 && Math.random() < wsChance) {
    Game.drawer.materials.worldstone_shard += 1;
    pushLog(`裂隙共鸣：【${enemy.name}】掉落了【世界之石碎片 ×1】！`, 'q-corrupt');
  }
  const pp = Math.max(1, Game.playersCount || 1);
  const ppRewardMult = 1 + (pp - 1) * 0.50;
  const isTzKill = Boolean(enemy.isTerrorized) || (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && (node.act || 1) === ChronicleRuntime.activeTerrorAct);

  // 金币掉落结算（受 /players N、深渊连斩 +2.5%/层 与贪婪聚金护符 gold_find_pct 倍率加成）
  const streakGoldMult = 1 + expStreakNow * 0.025;
  const gfMult = 1 + Math.max(0, heroStats.gold_find_pct || 0) / 100;
  const goldMult = (enemy.isBoss ? 8.5 : enemy.isElite ? 3.2 : 1.0) * (1 + (heroStats.magic_find || 0) * 0.0035) * ppRewardMult * streakGoldMult * gfMult;
  const goldGain = Math.max(18, Math.round((26 + (enemy.lvl || 10) * 16) * goldMult));
  Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + goldGain;

  // v53 装备击杀触发与救赎灵气结算
  if (typeof ItemProcRuntime !== 'undefined') {
    ItemProcRuntime.onEnemySlainProc(enemy, heroStats, getMercAggregatedStats());
  }

  // v68 深度校准版：赫拉迪姆宝珠地狱后期低频珍稀掉落（压降暗金/基石珠泛滥率约 80%，亮金珠占 84%、变量暗金刻面占 12.5%、★基石珠占 3.5%）
  const jwlMlvl = enemy.lvl || 10;
  if (diffSpec.id === 'hell' && (enemy.isElite || enemy.isBoss || enemy.isCow) && jwlMlvl >= 68) {
    const baseHellJwlProb = enemy.isCowKing
      ? (jwlMlvl >= 82 ? 0.065 : 0.025)
      : (enemy.isBoss
        ? (jwlMlvl >= 85 ? 0.026 : (jwlMlvl >= 78 ? 0.016 : 0.0075))
        : (enemy.isCow
          ? (jwlMlvl >= 82 ? 0.0032 : 0.0012)
          : (jwlMlvl >= 85 ? 0.0095 : (jwlMlvl >= 78 ? 0.0055 : 0.0020))));
    const jewelProb = Math.min(0.10, baseHellJwlProb * (isTzKill ? 1.30 : 1.0) * (1 + (pp - 1) * 0.06));
    if (Math.random() < jewelProb) {
      const jr = Math.random();
      const allowUniqueFacet = jwlMlvl >= 78;
      const allowKeystone = jwlMlvl >= 85;
      if (!allowUniqueFacet || jr < 0.84) {
        const rareJwl = rollProceduralRareJewel();
        const vRes = addCustomJewelToVault(rareJwl);
        if (rareJwl.isPerfect) {
          SoundFx.t0GrailDrop();
          if (typeof StageBridge !== 'undefined') StageBridge.spawnLootBeam({ tier: 'unique', label: rareJwl.name, subTag: '★满变亮金珠', itemUid: null, isT0: true });
          getUiHooks().triggerT0DropCeremony({ tier: 'unique', title: rareJwl.name, subTag: rareJwl.desc });
        } else {
          SoundFx.uniqueDrop();
        }
        pushLog(`❖ 亮金宝珠掉落：【${enemy.name}】掉落【${rareJwl.name}】(${rareJwl.desc})${vRes.stored ? '，已收入 60 槽宝珠收纳匣' : '（满锁折算粉尘）'}！`, 'q-rare font-semibold');
      } else {
        const ksPool = HORADRIC_JEWELS.filter(j => j.tier === 'keystone');
        const stdPool = HORADRIC_JEWELS.filter(j => j.tier !== 'keystone');
        const jPick = (allowKeystone && jr >= 0.965 && ksPool.length > 0)
          ? ksPool[randInt(0, ksPool.length - 1)]
          : stdPool[randInt(0, stdPool.length - 1)];
        const alreadyHadThisKs = Boolean(
          jPick && jPick.tier === 'keystone' && Array.isArray(Game.drawer.customJewels) &&
          Game.drawer.customJewels.some(x => x && x.templateId === jPick.id)
        );
        const rolledVar = rollVariableHoradricJewel(jPick);
        const vRes = addCustomJewelToVault(rolledVar);
        const isKs = rolledVar.tier === 'keystone';
        if (rolledVar.isPerfect || (isKs && !alreadyHadThisKs)) {
          SoundFx.t0GrailDrop();
          if (typeof StageBridge !== 'undefined') {
            StageBridge.spawnLootBeam({
              tier: isKs ? 'keystone' : 'unique',
              label: rolledVar.name,
              subTag: rolledVar.isPerfect ? '★100%满变神珠' : '★基石机制神珠',
              itemUid: null,
              isT0: true
            });
          }
          getUiHooks().triggerT0DropCeremony({
            tier: isKs ? 'keystone' : 'unique',
            title: rolledVar.name,
            subTag: rolledVar.desc
          });
        } else {
          SoundFx.uniqueDrop();
          if (typeof StageBridge !== 'undefined') {
            StageBridge.spawnLootBeam({ tier: 'unique', label: rolledVar.name, subTag: '地狱变量刻面珠', itemUid: null });
          }
        }
        pushLog(`❖ 宝珠掉落：【${enemy.name}】掉落了【${rolledVar.name}】(${rolledVar.desc})${vRes.autoSalvagedLow ? ` [自动汰换 ${vRes.autoSalvagedLow}]` : ''}，已收入宝珠收纳匣！`, isKs ? 'q-keystone font-bold' : 'q-unique font-semibold');
      }
    }
  }

  // v68 深度校准【破免超大护身符 Sunder Charm】掉率：首块破免板保持顺畅获取（精英1.6%/首领5.5%，恐怖地带×2.0），已持有后压降 >96% 杜绝满屏重复破免板！
  if (diffSpec.allowSunderDrop && (enemy.isElite || enemy.isBoss) && ((enemy.lvl || 75) >= 75 || isTzKill) && typeof Stage6Runtime !== 'undefined') {
    const ownsSunder = Stage6Runtime.ownsAnySunderCharm();
    const sunderProb = ownsSunder
      ? (enemy.isBoss ? 0.0055 : (isTzKill ? 0.0022 : 0.0006))
      : ((enemy.isBoss ? 0.055 : 0.016) * (isTzKill ? 2.0 : 1.0));
    if (Math.random() < sunderProb) {
      const droppedSunder = Stage6Runtime.grantSunderCharmDrop();
      if (droppedSunder && !ownsSunder && typeof StageBridge !== 'undefined') {
        StageBridge.spawnLootBeam({
          tier: 'unique',
          label: droppedSunder.name,
          subTag: '地狱破免超大板',
          itemUid: null
        });
      }
    }
  }

  // v68 深度校准符文掉落密度与高号符文异象门槛（配合 runes.json 22#~33# 陡峭衰减权重，让 26#+ 高符回归真正的刷宝圣杯！）
  const baseRuneProb = enemy.isCowKing
    ? 0.14
    : (enemy.isCow
      ? 0.018
      : (node.type === 'rune'
        ? (enemy.isElite ? 0.118 : 0.010)
        : (enemy.isBoss ? 0.045 : (enemy.isElite ? 0.016 : 0.0052))));
  const isCountessWp = node && node.nodeId === 'wp_a1_countess' && enemy.isElite;
  // v86 对齐星盘【高塔符文共鸣】文案：每级符文掉落率 +35%（怪物攻速惩罚维持 +12%/级）
  const runeChance = Math.min(0.45, baseRuneProb * (isCountessWp ? 2.20 : 1.0) * (1 + (Game.atlasRanks.at_rune_echo || 0) * 0.35));
  if (Math.random() < runeChance) {
    const allowedRunes = RUNES.filter(x => x.order <= diffSpec.maxRuneOrder);
    const picked = rollWeightedRuneFromPool(allowedRunes);
    Game.drawer.runes[picked.id] = (Game.drawer.runes[picked.id] || 0) + 1;
    Game.grail.runes.add(picked.id);
    const isT0Rune = picked.order >= 26;
    if (isT0Rune) SoundFx.t0GrailDrop();
    else SoundFx.runeDrop(picked.order);
    if (picked.order >= 22 && typeof StageBridge !== 'undefined') {
      StageBridge.spawnLootBeam({
        tier: 'rune',
        label: picked.name,
        subTag: isT0Rune ? `★T0 终局大符文 (${picked.order}#)` : `${picked.order}# 高号符文`,
        itemUid: null,
        isT0: isT0Rune
      });
    }
    if (isT0Rune && true) {
      getUiHooks().triggerT0DropCeremony({
        tier: 'rune',
        title: picked.name,
        subTag: `${picked.order}# 赫拉迪姆终局高号符文 · 已自动收入通货抽屉`
      });
    }
    pushLog(`${isT0Rune ? '★【T0 高符异象】' : '符文落地：'}【${picked.name}】已自动收入无限通货抽屉！`, 'q-rune font-bold');
  }

  // 环节07：三钥掉落、次级红门三器官结算、混沌崔斯特瑞姆地狱火炬、地表裂隙魔君毁灭小符结算
  if (typeof Stage7Runtime !== 'undefined') {
    Stage7Runtime.onEnemyKilled(enemy, node);
  }
  // 异构资源联动：生成地面骸骨尸体、荆棘苦修者挖尸（Find Item 无视 NoDrop 二次抽 TC）与魔神节点通关标记
  if (typeof ChronicleRuntime !== 'undefined') {
    ChronicleRuntime.onEnemySlain(enemy, heroStats);
  }
  // 装备 TC 抽取（v60：融合普通拓荒早期 NoDrop 渐进节流曲线 + 15 层深渊原版 1.10+ 幂次衰减，彻底解决前期满地爆装过快问题！）
  const dagMetrics = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getDeliriumMetrics() : { emptyDropPct: 42 };
  const baseEmpty = dagMetrics.emptyDropPct / 100;
  const ppNoDropExp = (Math.max(1, Game.playersCount || 1) - 1) * 0.42;
  const rawNoDrop = enemy.isBoss ? 0.01 : Math.pow(Math.max(0.02, baseEmpty), 1 + Game.atlasRanks.at_pack_size * 0.6 + ppNoDropExp + (enemy.isElite ? 0.85 : 0));
  const mLvlForPacing = enemy.lvl || 10;
  let earlyPacingFloor = 0;
  if (!enemy.isBoss && !enemy.isCow) {
    if (!enemy.isElite) {
      // v71 全等级普通小怪空掉率平滑护栏：前期 ~84% 空掉率，中后期 (mLvl>=52) 进一步收紧至 87.5% 空掉率，根除地狱白怪每波狂爆黄蓝底材占包！
      const baseTrashNoDrop = mLvlForPacing < 36 ? 0.84 : (mLvlForPacing < 68 ? 0.86 : 0.875);
      earlyPacingFloor = baseTrashNoDrop / (1 + ppNoDropExp * 0.18);
    } else {
      // 精英怪同步设 52% 空掉率下限（由原先 ~20% 空掉率提升），大幅降低清包频率
      earlyPacingFloor = 0.46 / (1 + ppNoDropExp * 0.18);
    }
  }
  // v78 修复药水续航断档：药水补给独立于装备 NoDrop 节流判定之前结算，杜绝长线刷图因装备高空掉率导致腰带断药！
  if (Game.combat && Game.combat.belt) {
    const b = Game.combat.belt;
    const potChance = enemy.isBoss ? 0.95 : (enemy.isElite ? 0.65 : 0.34);
    if ((b.rejuv < 4 || b.heal < 4 || b.mana < 4) && Math.random() < potChance) {
      let refilled = '';
      if ((enemy.isBoss || enemy.isElite) && b.rejuv < 4 && Math.random() < 0.58) {
        b.rejuv += 1;
        refilled = '大紫+1';
      } else if (b.heal <= b.mana && b.heal < 4) {
        b.heal += 1;
        refilled = '超红+1';
      } else if (b.mana < 4) {
        b.mana += 1;
        refilled = '超蓝+1';
      } else if (b.rejuv < 4) {
        b.rejuv += 1;
        refilled = '大紫+1';
      }
      if (refilled && (enemy.isElite || enemy.isBoss) && typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: `🧪${refilled}`, x: 2.35, lane: 2, color: '#c084fc', ttl: 22 });
      }
    }
  }

  const noDropProb = enemy.isBoss ? 0 : Math.min(0.92, Math.max(rawNoDrop, earlyPacingFloor));
  if (Math.random() < noDropProb) return;

  // v49 两阶段部位均衡 TC 抽取（保证盾牌/副手在普通→噩梦→地狱全程拥有稳定 ~16% 掉落权重，不再被海量主手武器淹没！）
  const mLvl = enemy.lvl || 10;
  const allBaseKeys = Object.keys(BASES);
  // v75 严格按当前怪物等级平滑限制掉落底材 qlvl 上限，杜绝低级图越级爆出高阶扩展/精华底材与高等级词缀
  const maxQlvlHere = Math.min(99, mLvl + (enemy.isBoss ? 6 : (enemy.isElite ? 4 : 3)));
  const tierFilteredKeys = allBaseKeys.filter(k => {
    const bObj = BASES[k];
    if (bObj.slot === 'amulet') return (bObj.id === 'amulet_base');
    if (bObj.slot === 'ring') return mLvl >= 68 ? true : (bObj.id === 'ring_base');
    if (bObj.slot.startsWith('merc_') && mLvl < 10) return false;
    return (bObj.qlvl || 10) <= maxQlvlHere;
  });
  const basePool = tierFilteredKeys.length > 0 ? tierFilteredKeys : allBaseKeys;
  const allowedBaseSet = new Set<string>(basePool);
  const slotBuckets = [
    { id: 'weapon', w: 21, keys: basePool.filter(k => BASES[k].slot === 'weapon') },
    { id: 'shield', w: 13, keys: basePool.filter(k => BASES[k].slot === 'shield' && BASES[k].subType === 'shield') },
    { id: 'offhand_special', w: 4.5, keys: basePool.filter(k => BASES[k].slot === 'shield' && BASES[k].subType !== 'shield') },
    { id: 'armor', w: 13, keys: basePool.filter(k => BASES[k].slot === 'armor') },
    { id: 'helm', w: 12, keys: basePool.filter(k => BASES[k].slot === 'helm') },
    { id: 'acc_armor', w: 17, keys: basePool.filter(k => ['gloves', 'boots', 'belt_eq'].includes(BASES[k].slot)) },
    { id: 'jewelry', w: 12, keys: basePool.filter(k => ['amulet', 'ring'].includes(BASES[k].slot)) },
    { id: 'merc', w: 9, keys: basePool.filter(k => BASES[k].slot.startsWith('merc_')) }
  ].filter(b => b.keys.length > 0);
  let pickedBucketKeys = basePool;
  let pickedBucketId = 'all';
  if (slotBuckets.length > 0) {
    const effBuckets = slotBuckets.map(b => ({
      ...b,
      effW: b.w * LootEntropyRuntime.getBucketAntiStreakMult(b.id)
    }));
    const totBw = effBuckets.reduce((s, b) => s + b.effW, 0);
    let br = Math.random() * totBw;
    for (const bk of effBuckets) {
      if (br < bk.effW) { pickedBucketKeys = bk.keys; pickedBucketId = bk.id; break; }
      br -= bk.effW;
    }
  }
  // v78+v84 智能职业、等级钟形曲线与防连发熵增底材抽取：消除低级普通底材在噩梦/地狱长期霸榜及单一物品集中连掉问题
  const activePriForLoot = activeSlForDrop ? (activeSlForDrop.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  const activeMercForLoot = activeSlForDrop ? (activeSlForDrop.mercType || Game.mercType || 'act2_desert') : (Game.mercType || 'act2_desert');
  const getBaseClassAffinity = (bKey: string) => {
    const bDef = BASES[bKey];
    const sub = bDef?.subType || '';
    const reqC = BASE_CLASS_RESTRICTIONS[bKey];
    let clsW = 1.0;
    if (reqC) {
      clsW = reqC.includes(activePriForLoot) ? 1.35 : 0.34;
    } else if (sub === 'bow') {
      clsW = activePriForLoot === 'valkyrie_ranger' ? 1.25 : (activeMercForLoot === 'act1_rogue' ? 0.65 : 0.36);
    }
    if (sub === 'quiver' && activePriForLoot !== 'valkyrie_ranger') {
      clsW = 0.22;
    }
    return clsW;
  };
  const weightedBaseId = (() => {
    if (pickedBucketKeys.length <= 1) return pickedBucketKeys[0];
    const subCounts: Record<string, number> = {};
    if (pickedBucketId === 'weapon') {
      for (const k of pickedBucketKeys) {
        const st = BASES[k]?.subType || 'sword';
        subCounts[st] = (subCounts[st] || 0) + 1;
      }
    }
    let wSum = 0;
    const isHighAlvlZone = Boolean(isTzKill && mLvl >= 85);
    const weights = pickedBucketKeys.map(k => {
      const bDef = BASES[k];
      const sub = bDef?.subType || '';
      const clsW = getBaseClassAffinity(k);
      const densityW = (pickedBucketId === 'weapon' && (subCounts[sub] || 1) > 1)
        ? (1.0 / Math.pow(subCounts[sub], 0.45))
        : 1.0;
      const bQlvl = bDef?.qlvl || 15;
      const isJewelryBase = bDef?.slot === 'ring' || bDef?.slot === 'amulet';
      const rawTierW = bQlvl >= 80
        ? (isHighAlvlZone ? 0.15 : 0.085)
        : (bQlvl >= 70 ? 0.28 : (bQlvl >= 43 ? 0.66 : 1.0));
      // 随怪物等级推进平滑衰减早已过时的普通/早期底材权重（如 Lv.50+ 噩梦/地狱不再高频刷出 bQlvl 4 鸢盾与 bQlvl 6 轻铁手）
      const outgrownGap = isJewelryBase ? 0 : Math.max(0, mLvl - bQlvl - 18);
      const outgrownDecay = Math.max(0.18, 1.0 / (1 + outgrownGap * 0.055));
      const antiStreakW = LootEntropyRuntime.getBaseAntiStreakMult(k);
      const w = clsW * densityW * rawTierW * outgrownDecay * antiStreakW;
      wSum += w;
      return w;
    });
    let wr = Math.random() * wSum;
    for (let idx = 0; idx < pickedBucketKeys.length; idx++) {
      if (wr < weights[idx]) return pickedBucketKeys[idx];
      wr -= weights[idx];
    }
    return pickedBucketKeys[0];
  })();
  const baseId = weightedBaseId;
  const base = BASES[baseId];
  const rawMf = Math.max(0, heroStats.magic_find || 0);
  const effUniqueMf = calcEffectiveUniqueMf(rawMf);
  const effSetMf = calcEffectiveSetMf(rawMf);
  const effRareMf = calcEffectiveRareMf(rawMf);
  const lvlMaturity = Math.min(1, Math.max(0, (mLvl - 6) / 74));
  // v69+v84 圣杯长线爆率与普通/噩梦收束校准：杜绝普通/噩梦因候选池窄而高频爆出新月小盾、摩西盾、法拳、娜吉杖
  const bossQMult = enemy.isBoss ? 1.80 : (enemy.isElite ? 0.68 : 0.14);
  const hellGrailUniqScale = diffSpec.id === 'hell' ? 0.010 : (diffSpec.id === 'nightmare' ? 0.035 : 0.082);
  const hellGrailSetScale = diffSpec.id === 'hell' ? 0.010 : (diffSpec.id === 'nightmare' ? 0.042 : 0.105);
  const rawUniqueChance = 0.024 * bossQMult * (1 + effUniqueMf / 160) * hellGrailUniqScale;
  const droughtMult = LootEntropyRuntime.getUniqueDroughtPityMult();
  const uniqueChance = rawUniqueChance * droughtMult;
  const setChance = 0.026 * bossQMult * (1 + effSetMf / 165) * hellGrailSetScale;
  // v60 校准金色(亮金)与蓝色(魔法)金字塔比例：显著下调早期与常规亮金泛滥率，抬升蓝色魔法装为主力过渡与珠宝匠/技能蓝装来源！
  // v71 全面下调亮金(黄装)与魔法(蓝装)出率，配合全等级 NoDrop 护栏减少 ~75%~85% 杂物占包
  const rareBase = enemy.isBoss
    ? (0.10 + 0.04 * lvlMaturity)
    : (enemy.isElite ? (0.048 + 0.028 * lvlMaturity) : (0.022 + 0.016 * lvlMaturity));
  const rareChance = rareBase * (1 + effRareMf / 300);
  const magicBase = enemy.isBoss ? 0.38 : (enemy.isElite ? 0.33 : 0.31);
  const magicChance = magicBase * (1 + Math.min(0.28, rawMf / 540));
  const magicCeiling = Math.min(enemy.isBoss ? 0.88 : 0.54, uniqueChance + setChance + rareChance + magicChance);

  const roll = Math.random();
  let dropped = null;
  const rollMagicOrAutoSalvage = () => {
    const candBlue = createProceduralMagicItem(baseId, mLvl, false);
    if (!candBlue.isMagicKeeper && candBlue.sockets < 4 && Game.filter.salvageMagic) {
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + 95 + mLvl * 10;
      Game.drawer.materials.arcane_dust += 3;
      return null;
    }
    return candBlue;
  };

  // v65 借鉴《恐怖黎明》五幕守关魔神专属【特绿 Monster Infrequent (MI)】定向掉落（支持刷特定幕魔神定点获取技能异变特绿！）
  const hellOathLoot = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
    ? ChronicleRuntime.getActiveHellTormentSpec()
    : { miBonusMult: 1.0, lpBonusMult: 1.0 };
  if (enemy.isBoss && mLvl >= 42) {
    const bossActNum = enemy.actBossId || Math.min(5, Math.max(1, (node && node.act) || Math.ceil(((node && node.depth) || 3) / 3)));
    const bossMiDef = UNIQUES.find(u => u.isMonsterInfrequent && u.miBossAct === bossActNum);
    // v69 同步收束五幕守关魔神特绿 (MI) 长线定点追猎掉率（噩梦 0.12% / 地狱 0.22%~0.41%，已持有同款 ×0.20）
    const baseMiProb = mLvl >= 66 ? 0.0022 : 0.0012;
    const ownsThisMi = Boolean(
      bossMiDef && (
        Game.bag.some(it => it && it.uniqueId === bossMiDef.id) ||
        Game.stash.some(it => it && it.uniqueId === bossMiDef.id) ||
        Object.values(Game.equipped || {}).some((it: any) => it && it.uniqueId === bossMiDef.id)
      )
    );
    const dupDampen = ownsThisMi ? 0.20 : 1.0;
    const miProb = Math.min(0.025, baseMiProb * (hellOathLoot.miBonusMult || 1.0) * dupDampen);
    const maxCapMi = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
    if (bossMiDef && Game.bag.length < maxCapMi && Math.random() < miProb) {
      const lpBoostMi = hellOathLoot.lpBonusMult || 1.0;
      const miLp = mLvl >= 48 ? (Math.random() < 0.08 * lpBoostMi ? 3 : (Math.random() < 0.28 * lpBoostMi ? 2 : 1)) : 0;
      const miItem = createItemFromUnique(bossMiDef.id, true, miLp);
      miItem._isNewLoot = true;
      Game.bag.push(miItem);
      Game.grail.uniques.add(bossMiDef.id);
      if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel(miItem);
      SoundFx.t0GrailDrop();
      if (typeof StageBridge !== 'undefined') {
        StageBridge.spawnLootBeam({ tier: 'set', label: miItem.displayName, subTag: `★第${bossActNum}幕魔神特绿(MI)`, itemUid: miItem.uid, isT0: true });
      }
      pushLog(`★【魔神专属特绿 MI 掉落】击败【${enemy.name}】斩获技能异变特绿：【${miItem.displayName}】${miLp ? ` [★${miLp}LP]` : ''}！`, 'text-lime-300 font-bold');
    }
  }

  const matchesPickedBucket = (bKey: string) => {
    const bObj = BASES[bKey];
    if (!bObj) return false;
    if (pickedBucketId === 'weapon') return bObj.slot === 'weapon';
    if (pickedBucketId === 'shield') return bObj.slot === 'shield' && bObj.subType === 'shield';
    if (pickedBucketId === 'offhand_special') return bObj.slot === 'shield' && bObj.subType !== 'shield';
    if (pickedBucketId === 'armor') return bObj.slot === 'armor';
    if (pickedBucketId === 'helm') return bObj.slot === 'helm';
    if (pickedBucketId === 'acc_armor') return ['gloves', 'boots', 'belt_eq'].includes(bObj.slot);
    if (pickedBucketId === 'jewelry') return ['amulet', 'ring'].includes(bObj.slot);
    if (pickedBucketId === 'merc') return String(bObj.slot || '').startsWith('merc_');
    return true;
  };
  const maxUniqQlvl = mLvl + (enemy.isBoss ? 5 : 3);
  // v86 修复 #5：同部位桶暗金/套装候选必须同时满足 allowedBaseSet.has(baseId)，严格遵守当前怪物等级允许的底材阶梯上限！
  const eligibleSets = SET_ITEMS.filter(si => allowedBaseSet.has(si.baseId) && matchesPickedBucket(si.baseId) && (si.qlvl || 55) <= mLvl + 6);
  if (roll < uniqueChance) {
    const candidates = UNIQUES.filter(u => !u.isMonsterInfrequent && !u.isWt3PinnacleRelic && allowedBaseSet.has(u.baseId) && matchesPickedBucket(u.baseId) && (u.qlvl || 10) <= maxUniqQlvl);
    let matchUniq = null;
    if (candidates.length > 0) {
      const smallPoolDamp = Math.min(1.0, 0.22 + candidates.length * 0.13);
      const candU = rollWeightedUniqueFromPool(candidates, (u: any) => {
        const baseAffinity = u.baseId === baseId ? 1.42 : 1.0;
        const clsAff = getBaseClassAffinity(u.baseId);
        const uGap = Math.max(0, mLvl - (u.qlvl || 20) - 18);
        const lvlFit = Math.max(0.26, 1.0 / (1 + uGap * 0.048));
        const streakMult = LootEntropyRuntime.getUniqueAntiStreakMult(u.id);
        const ownedCnt = LootEntropyRuntime.countOwnedUnique(u.id);
        const ownedDamp = ownedCnt >= 2 ? 0.18 : (ownedCnt === 1 ? 0.42 : 1.0);
        return baseAffinity * clsAff * lvlFit * streakMult * ownedDamp;
      });
      if (candU) {
        const tierInfo = getUniqueGrailRarityTier(candU);
        const bossGateBoost = enemy.isBoss ? 1.22 : (isTzKill ? 1.10 : 1.0);
        const recU = LootEntropyRuntime.recentUniques;
        const nRecU = recU.length;
        const isThirdIdenticalInRow = nRecU >= 2 && recU[nRecU - 1] === candU.id && recU[nRecU - 2] === candU.id;
        const streakGateDamp = isThirdIdenticalInRow ? 0 : (nRecU >= 1 && recU[nRecU - 1] === candU.id ? 0.16 : 1.0);
        if (streakGateDamp > 0 && Math.random() < Math.min(0.95, tierInfo.gate * bossGateBoost * smallPoolDamp * streakGateDamp)) {
          matchUniq = candU;
        }
      }
    }
    if (matchUniq) {
      const lpBonus = getGrailBonuses().lpMult * (node.type === 'tz' ? 1.5 : 1) * (hellOathLoot.lpBonusMult || 1.0);
      const lpRoll = Math.random();
      const lp = mLvl >= 48 ? (lpRoll < 0.05 * lpBonus ? 3 : lpRoll < 0.18 * lpBonus ? 2 : lpRoll < 0.42 * lpBonus ? 1 : 0) : 0;
      dropped = createItemFromUnique(matchUniq.id, false, lp);
      LootEntropyRuntime.recordUniqueDrop(matchUniq.id);
      Game.grail.uniques.add(matchUniq.id);
      SoundFx.uniqueDrop();
    } else if (Math.random() < (mLvl >= 48 ? 0.28 : 0.15)) {
      // 暗金失败降级：仅小比例出高词缀亮金，其余降级为高词缀蓝色魔法装，杜绝无暗金底材把亮金率翻倍！
      dropped = createRareItem(baseId, mLvl, false, mLvl < 20 ? 3 : (mLvl >= 48 ? 5 : 4));
    } else {
      dropped = rollMagicOrAutoSalvage();
      if (!dropped) return;
    }
  } else if (roll < uniqueChance + setChance) {
    const smallSetPoolDamp = Math.min(1.0, 0.42 + eligibleSets.length * 0.08);
    const candSet = eligibleSets.length > 0
      ? rollWeightedSetFromPool(eligibleSets, (si: any) => {
          const baseAffinity = si.baseId === baseId ? 1.40 : 1.0;
          const clsAff = getBaseClassAffinity(si.baseId);
          const streakMult = LootEntropyRuntime.getSetAntiStreakMult(si.id);
          const ownedCnt = LootEntropyRuntime.countOwnedSet(si.id);
          const ownedDamp = ownedCnt >= 2 ? 0.24 : (ownedCnt === 1 ? 0.52 : 1.0);
          return baseAffinity * clsAff * streakMult * ownedDamp;
        })
      : null;
    const setGatePass = candSet
      ? (Math.random() < Math.min(0.95, getSetGrailRarityTier(candSet).gate * (enemy.isBoss ? 1.22 : 1.0) * smallSetPoolDamp))
      : false;
    if (candSet && setGatePass) {
      dropped = createItemFromSet(candSet.id, false);
      LootEntropyRuntime.recordSetDrop(candSet.id);
      Game.grail.sets = Game.grail.sets || new Set();
      Game.grail.sets.add(candSet.id);
      SoundFx.uniqueDrop();
    } else {
      // 还原经典硬核法则：绿色套装底材未命中时降级为双倍耐久蓝色魔法装（绝不穿透落入亮金池导致黄装泛滥！）
      dropped = rollMagicOrAutoSalvage();
      if (!dropped) return;
    }
  } else if (roll < uniqueChance + setChance + rareChance) {
    dropped = createRareItem(baseId, mLvl, false, mLvl < 18 ? 2 : (mLvl >= 48 ? 4 : 3));
  } else if (!enemy.isCow && roll < magicCeiling) {
    // v49 程序化真词缀蓝色魔法装：自动保护 4孔珠宝匠、+2/+3全技能、高MF圣杯戒/链与破冰蓝装！
    const candMagic = createProceduralMagicItem(baseId, mLvl, false);
    if (!candMagic.isMagicKeeper && candMagic.sockets < 4 && Game.filter.salvageMagic) {
      const fGold = 95 + mLvl * 10;
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + fGold;
      Game.drawer.materials.arcane_dust += 3;
      return;
    }
    dropped = candMagic;
  } else {
    // v75 大幅收紧带孔底材与零孔超强/低阶无形白板掉率（此前盾牌 62% 带孔率导致底材泛滥；现常规怪压至 5%~8.5%，保留奶牛关刷底材特色）
    const isShieldOrArm = base.subType === 'shield' || base.subType === 'body_armor';
    const socProb = enemy.isCow ? 0.22 : (base.subType === 'shield' ? 0.085 : (isShieldOrArm ? 0.065 : 0.05));
    const minUsefulSoc = (base.maxSoc >= 2 && Math.random() < (base.subType === 'shield' ? 0.78 : 0.62)) ? 2 : 1;
    const soc = base.maxSoc > 0 && Math.random() < socProb ? randInt(minUsefulSoc, base.maxSoc) : 0;
    const eth = base.canEth && Math.random() < (enemy.isCow ? 0.10 : 0.025);
    const isSup = Math.random() < (enemy.isCow ? 0.10 : 0.025);
    const isHighEliteEthOrBlank = (base.qlvl || 0) >= 72 && base.maxSoc >= 3 && ((eth && soc === 0) || (soc === 0 && Math.random() < 0.02));
    // 开启【无孔白板】过滤时：一切 0~1 孔普通/超强/低阶无形白装全部现场拆解，仅保留 ≥2 孔真实符语底材与地狱高阶无形打孔胚！
    if (soc <= 1 && !isHighEliteEthOrBlank && Game.filter.ignoreWhite) {
      const wGold = 55 + mLvl * 6;
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + wGold;
      Game.drawer.materials.arcane_dust += 2;
      return;
    }
    dropped = createSocketedBase(baseId, soc, isSup ? 'superior' : 'normal', eth, mLvl);
  }

  if (dropped && dropped.quality !== 'unique') {
    LootEntropyRuntime.advanceUniqueDrought(rawUniqueChance * 0.45);
  }
  if (!dropped) {
    LootEntropyRuntime.advanceUniqueDrought(rawUniqueChance * 0.45);
    return;
  }
  LootEntropyRuntime.recordBaseDrop(pickedBucketId, dropped.baseId || baseId);

  const rareMinAffixKeep = mLvl >= 68 ? 5 : 4;
  const isHighSkillRare = dropped.quality === 'rare' && (dropped.modifiers || []).some((m: any) => m.stat === 'all_skills' || m.stat === 'sorceress_skills');
  if (dropped.quality === 'rare' && Game.filter.salvageLowRare && !isHighSkillRare && dropped.affixIds.length < rareMinAffixKeep) {
    const rGold = 230 + mLvl * 18;
    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + rGold;
    Game.drawer.materials.blacksmith_shard += 3;
    pushLog(`过滤器现场拆解了过渡亮金【${base.name}】→ 金币 +${rGold}, 铁匠碎块 +3`, 'text-yellow-300/80');
    return;
  }

  const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
  if (Game.bag.length >= maxBagCap) {
    const oGold = 150 + mLvl * 10;
    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + oGold;
    Game.drawer.materials.arcane_dust += 3;
    pushLog(`随身战利品行囊已满 (${Game.bag.length}/${maxBagCap} 件)！溢出物品自动折算金币 +${oGold} 与粉尘 +3`, 'text-amber-400');
    return;
  }

  if (Boolean(AutoCruiseCore) && AutoCruiseCore.autoIdentifyEnabled && getGrailBonuses().freeId) {
    dropped.identified = true;
  }
  dropped._isNewLoot = true;
    Game.bag.push(dropped);
  if (typeof ChronicleRuntime !== 'undefined') {
    ChronicleRuntime.rebalanceDualSatchel(dropped);
  }
  const qClass = dropped.quality === 'unique' ? 'q-unique font-bold' : dropped.quality === 'set' ? 'q-set font-bold' : dropped.quality === 'rare' ? 'q-rare' : 'q-eth';
  const label = dropped.identified ? dropped.displayName : `未鉴定的 ${base.name}`;
  const lpTag = dropped.legendaryPotential ? ` [★${dropped.legendaryPotential}LP]` : '';
  const socTag = dropped.sockets > 0 ? ` [${dropped.sockets}孔]` : '';
  const ethTag = dropped.ethereal ? ' [无形]' : '';
  const isT0Relic = isT0DropItem(dropped, base);
  if (isT0Relic) SoundFx.t0GrailDrop();
  if ((dropped.quality === 'unique' || dropped.quality === 'set' || isT0Relic) && typeof StageBridge !== 'undefined') {
    StageBridge.spawnLootBeam({
      tier: dropped.quality === 'set' ? 'set' : 'unique',
      label: `${label}${lpTag}`,
      subTag: isT0Relic ? '★T0 圣杯太古遗物' : (dropped.quality === 'set' ? '职业套装圣物' : '暗金圣物'),
      itemUid: dropped.uid,
      isT0: isT0Relic
    });
  }
  if (isT0Relic && true) {
    getUiHooks().triggerT0DropCeremony({
      tier: 'unique',
      title: `${dropped.displayName}${lpTag}`,
      subTag: `${base.name}${ethTag}${socTag} · 已收入随身行囊`,
      itemUid: dropped.uid
    });
  }
  pushLog(`${isT0Relic ? '★【圣杯异象降临】' : '战利品入包：'}${label}${ethTag}${socTag}${lpTag}`, qClass);
}

export function handleHeroDefeat(killerName = '深渊精英重击') {
  if (typeof ChronicleRuntime !== 'undefined') {
    ChronicleRuntime.settleDefeat(killerName);
    return;
  }
}

export function extractBagToStash(isEmergency = false) {
  if (typeof ChronicleRuntime !== 'undefined') {
    if (isEmergency) ChronicleRuntime.triggerEmergencyTownPortal(true);
    else ChronicleRuntime.extractAtWaypointOrCamp();
    return;
  }
}

// =========================================================================
// v84 战利品防连发熵增引擎 (LootEntropyRuntime) & 契约随从统一金币买活内核 API
// =========================================================================
export const LootEntropyRuntime = {
  recentBuckets: [] as string[],
  recentBases: [] as string[],
  recentUniques: [] as string[],
  recentSets: [] as string[],
  uniqueDroughtProgress: 0,

  reset() {
    this.recentBuckets = [];
    this.recentBases = [];
    this.recentUniques = [];
    this.recentSets = [];
    this.uniqueDroughtProgress = 0;
  },

  advanceUniqueDrought(expectedUnitStep: number) {
    if (expectedUnitStep > 0 && Number.isFinite(expectedUnitStep)) {
      this.uniqueDroughtProgress = Math.min(8.0, this.uniqueDroughtProgress + expectedUnitStep);
    }
  },

  getUniqueDroughtPityMult(): number {
    // 低于 1.6 倍期望击杀数时轻微收束 0.94x 保持长线总均值不变；超过 1.6 倍期望仍未出货时平滑抬升概率，斩断极端万次空窗黑脸长尾
    if (this.uniqueDroughtProgress <= 1.6) return 0.94;
    return Math.min(4.5, 1.0 + (this.uniqueDroughtProgress - 1.6) * 0.85);
  },

  recordBaseDrop(bucketId: string, bId: string) {
    if (bucketId) {
      this.recentBuckets.push(bucketId);
      if (this.recentBuckets.length > 4) this.recentBuckets.shift();
    }
    if (bId) {
      this.recentBases.push(bId);
      if (this.recentBases.length > 10) this.recentBases.shift();
    }
  },

  recordUniqueDrop(uId: string) {
    this.uniqueDroughtProgress = 0;
    if (!uId) return;
    this.recentUniques.push(uId);
    if (this.recentUniques.length > 12) this.recentUniques.shift();
  },

  recordSetDrop(sId: string) {
    if (!sId) return;
    this.recentSets.push(sId);
    if (this.recentSets.length > 10) this.recentSets.shift();
  },

  getBucketAntiStreakMult(bucketId: string): number {
    if (!bucketId || this.recentBuckets.length === 0) return 1.0;
    const last1 = this.recentBuckets[this.recentBuckets.length - 1] === bucketId;
    const last2 = this.recentBuckets.length >= 2 && this.recentBuckets[this.recentBuckets.length - 2] === bucketId;
    if (last1 && last2) return 0.36;
    if (last1) return 0.72;
    return 1.0;
  },

  getBaseAntiStreakMult(bId: string): number {
    if (!bId || this.recentBases.length === 0) return 1.0;
    const tail4 = this.recentBases.slice(-4);
    if (tail4.includes(bId)) return 0.25;
    if (this.recentBases.includes(bId)) return 0.52;
    return 1.0;
  },

  getUniqueAntiStreakMult(uId: string): number {
    if (!uId || this.recentUniques.length === 0) return 1.0;
    const tail4 = this.recentUniques.slice(-4);
    if (tail4.includes(uId)) return 0.08;
    if (this.recentUniques.includes(uId)) return 0.18;
    return 1.0;
  },

  getSetAntiStreakMult(sId: string): number {
    if (!sId || this.recentSets.length === 0) return 1.0;
    if (this.recentSets.slice(-4).includes(sId)) return 0.14;
    if (this.recentSets.includes(sId)) return 0.32;
    return 1.0;
  },

  countOwnedUnique(uId: string): number {
    if (!uId) return 0;
    let cnt = 0;
    for (const it of (Game.bag || [])) { if (it && it.uniqueId === uId) cnt += 1; }
    for (const it of (Game.stash || [])) { if (it && it.uniqueId === uId) cnt += 1; }
    for (const it of Object.values(Game.equipped || {}) as any[]) { if (it && it.uniqueId === uId) cnt += 1; }
    return cnt;
  },

  countOwnedSet(sId: string): number {
    if (!sId) return 0;
    let cnt = 0;
    for (const it of (Game.bag || [])) { if (it && it.setItemId === sId) cnt += 1; }
    for (const it of (Game.stash || [])) { if (it && it.setItemId === sId) cnt += 1; }
    for (const it of Object.values(Game.equipped || {}) as any[]) { if (it && it.setItemId === sId) cnt += 1; }
    return cnt;
  }
};

export function getMercBuybackCost(heroLvlOverride?: number): number {
  const lvl = typeof heroLvlOverride === 'number' && heroLvlOverride > 0
    ? heroLvlOverride
    : (getHeroAggregatedStats().heroLevel || 1);
  return Math.min(50000, 350 + Math.max(1, lvl) * 180);
}

export function reviveMercenaryWithGold(): { ok: boolean; cost: number; mercName: string; reason?: string } {
  const spec = getActiveMercSpec();
  const cost = getMercBuybackCost();
  if (!Game.combat || !Game.combat.merc || Game.combat.merc.hp > 0) {
    return { ok: false, cost, mercName: spec.name, reason: 'already_alive' };
  }
  const curGold = Game.drawer?.materials?.gold || 0;
  if (curGold < cost) {
    showToast(`金币不足 ${cost.toLocaleString()}（当前 ${curGold.toLocaleString()}）！等待重整倒计时结束亦可免费归队`, 'warn');
    return { ok: false, cost, mercName: spec.name, reason: 'insufficient_gold' };
  }
  Game.drawer.materials.gold = curGold - cost;
  const mSt = getMercAggregatedStats();
  Game.combat.merc.maxHp = mSt.maxHp || 2700;
  Game.combat.merc.hp = Game.combat.merc.maxHp;
  Game.combat.merc.reviveTicks = 0;
  Game.combat.merc.elapsed = 0;
  Game.combat.merc.fhrLeft = 0;
  if (typeof MonsterEcologyRuntime !== 'undefined') {
    MonsterEcologyRuntime.cleanseTarget('merc', 'full');
  }
  SoundFx.potionGulp();
  pushLog(`🪙 营地募兵买活：花费 ${cost.toLocaleString()} 金币立即复活【${spec.name}】满血重返战线（光环即刻恢复）！`, 'text-emerald-300 font-bold');
  showToast(`已花费 ${cost.toLocaleString()} 金币立即买活【${spec.shortTab}】！`, 'gold');
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  renderAll();
  return { ok: true, cost, mercName: spec.name };
}

export function drinkBeltPotion(who, type) {
  if (who === 'merc' && Game.combat?.merc && Game.combat.merc.hp <= 0) {
    return false;
  }
  const b = Game.combat.belt;
  let use = type;
  if (b[use] <= 0) {
    if (b.rejuv > 0) use = 'rejuv';
    else if (b.heal > 0 && who !== 'mana') use = 'heal';
    else return false;
  }
  b[use] -= 1;
  SoundFx.potionGulp();
  const target = who === 'merc' ? Game.combat.merc : Game.combat.hero;
  if (use === 'rejuv') {
    target.hp = target.maxHp;
    if (target.maxMana) target.mana = target.maxMana;
    if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget(who === 'merc' ? 'merc' : 'hero', 'rejuv');
  } else if (use === 'heal') {
    target.hp = Math.min(target.maxHp, target.hp + Math.floor(target.maxHp * 0.5));
    if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget(who === 'merc' ? 'merc' : 'hero', 'heal');
  } else {
    Game.combat.hero.mana = Math.min(Game.combat.hero.maxMana, Game.combat.hero.mana + Math.floor(Game.combat.hero.maxMana * 0.55));
  }
  return true;
}



// =========================================================================
// 9. v68 主动战术瞬发操控与破阵突袭/幻影滑步手感引擎（零延迟后摇取消 + 预输入缓冲）
// =========================================================================
export function queueManualHeroSkill(skillKind: string) {
  const c = Game.combat;
  if (!c || !c.hero) return false;
  const kit = getActiveMasteryKit();
  const sk = kit?.skills?.[skillKind];
  if (!sk) return false;
  const aliveEnemies = Array.isArray(c.enemies) ? c.enemies.filter((e: any) => e && e.hp > 0) : [];

  if (aliveEnemies.length === 0) {
    c.queuedManualSkill = skillKind;
    showToast(`已预装瞬发【${sk.name}】：当前位于安全营地，进入战斗节点后按规则校验施放`, 'info');
    return true;
  }
  if (Game.paused) {
    c.queuedManualSkill = skillKind;
    showToast(`战斗已暂停：已预装【${sk.name}】，恢复战斗后校验施放`, 'info');
    return true;
  }

  // v88 修复 B3：严格执行 8 帧（0.32s）瞬发公共防宏间隔（移除 c.hero.fired 绕过漏洞）+ 完整校验技能独立冷却与怒气/聚气/炉温资源！
  const sinceLastManual = (c.tick || 0) - (c.lastManualCastTick ?? -99);
  if (sinceLastManual < 8) {
    return false;
  }
  const elig = validateHeroSkillCastEligibility(skillKind, aliveEnemies);
  if (!elig.ok) {
    if (typeof StageBridge !== 'undefined') {
      StageBridge.pops.push({ text: elig.shortPop || '冷却/资源不足!', x: StageBridge.liveHeroPos?.x || 2.2, lane: 1, color: '#60a5fa', ttl: 18 });
    }
    return false;
  }

  c.queuedManualSkill = skillKind;
  if (c.hero.state === 'casting') {
    c.hero.state = 'idle';
    c.hero.elapsed = 0;
    c.lastManualInterruptTick = c.tick || 0;
  }
  if (typeof StageBridge !== 'undefined') {
    StageBridge.pops.push({ text: `⚡瞬发:${sk.name}`, x: StageBridge.liveHeroPos?.x || 2.2, lane: 0, color: '#fde047', ttl: 18 });
  }
  return true;
}

export function triggerTacticalManeuver() {
  const c = Game.combat;
  if (!c || !c.hero) return { ok: false, reason: '未在战斗中' };
  if ((c.tacticalDashCdTicks || 0) > 0) {
    const remSec = ((c.tacticalDashCdTicks || 0) / 25).toFixed(1);
    showToast(`战术位移冷却中（剩余 ${remSec}s）`, 'info');
    return { ok: false, reason: 'cooldown', remTicks: c.tacticalDashCdTicks };
  }
  const kit = getActiveMasteryKit();
  const isMeleeStyle = Boolean(kit.isMartial && !kit.isTrapRanged && !kit.isRangedBow);
  c.tacticalDashCdTicks = 125; // 5.0s 冷却
  c.tacticalBuffTicks = 55;    // 2.2s 爆发/闪避窗口
  c.tacticalBuffMode = isMeleeStyle ? 'assault' : 'evade';
  c.heroChillTicks = 0;        // 瞬间挣脱冰缓、流血与衰老迟缓
  if (typeof MonsterEcologyRuntime !== 'undefined') {
    MonsterEcologyRuntime.cleanseTarget('hero', 'tactical_dash');
  }

  // 后摇取消 + 首领/精英斩首集火锁定（将场上首领或最高危精英置顶为第一主目标！）
  if (c.hero.state === 'casting' && c.hero.fired) {
    c.hero.state = 'idle';
    c.hero.elapsed = 0;
  }
  if (Array.isArray(c.enemies) && c.enemies.length > 1) {
    c.enemies.sort((a, b) => {
      const sa = (a.hp > 0 ? 100 : 0) + (a.isBoss ? 40 : (a.isElite ? 20 : 0));
      const sb = (b.hp > 0 ? 100 : 0) + (b.isBoss ? 40 : (b.isElite ? 20 : 0));
      return sb - sa;
    });
  }

  if (!isMeleeStyle) {
    const shieldAdd = Math.max(45, Math.round((c.hero.maxHp || 400) * 0.14));
    grantCappedAbsorbShield(c.hero, shieldAdd, 0.65);
  }
  if (typeof StageBridge !== 'undefined') {
    StageBridge.dashGhostFrames = 12;
    StageBridge.dashDir = isMeleeStyle ? 1 : -1;
    if (typeof StageBridge.triggerImpactShake === 'function') StageBridge.triggerImpactShake(3, 2.0);
    StageBridge.pops.push({
      text: isMeleeStyle ? '⚡破阵突袭(+25%暴击/锁定首领)!' : '💨幻影滑步(+35%闪避/+14%护盾)!',
      x: StageBridge.liveHeroPos?.x || 2.2,
      lane: 1,
      color: isMeleeStyle ? '#fb923c' : '#38bdf8',
      ttl: 24
    });
  }
  SoundFx.portalWhoosh ? SoundFx.portalWhoosh() : SoundFx.socketClink();
  return { ok: true, mode: c.tacticalBuffMode };
}
