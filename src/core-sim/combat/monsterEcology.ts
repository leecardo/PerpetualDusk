/**
 * 5-Act 20-Species Tactical Monster Ecology (5 Roles, 4 Curses, 3 DoTs),
 * Elite Dual-Immunity Affix Cap, Secret Cow Level, Uber Tristram, Diablo Clone & Auto-Cruise State.
 * 100% Zero-DOM Pure TypeScript.
 */
import { UNIQUES, MONSTER_ECOLOGY_DATA, MASTERY_DEFS, DIFFICULTY_TIERS, BASES, HORADRIC_JEWELS, WAYPOINT_HUNT_ZONES, rollProceduralRareJewel, rollVariableHoradricJewel } from '../data';
import { Game } from '../state';
import { SoundFx, StageBridge, showToast, pushLog, renderAll, switchMainTab, getUiHooks } from '../ports';
import { randInt, uid } from '../formulas/animBreakpoints';
import {
  getActiveDifficultySpec, getActiveMasteryKit, getHeroAggregatedStats,
  getMobilityProfile, syncLiveVitalsToAggregatedCaps, getEffectiveHeroSkillBonus,
  ensureSlotDifficultyFields, ensureSlotWaypointFields, getActiveMercSpec
} from '../formulas/statsAndPierce';
import { createItemFromUnique, createSocketedBase, isT0DropItem, addCustomJewelToVault, sortInventoryContainer } from '../items/itemFactory';
import { drinkBeltPotion, handleHeroDefeat } from './combatTickEngine';
import { BuildSynergyCore, calcSecondaryCrossSkillProfile } from '../formulas/buildSynergyEngine';
import { Stage6Runtime } from '../items/craftingAndCube';
import { ChronicleRuntime } from './chronicleKernel';

export const MonsterEcologyRuntime: any = {
  ROLE_META: MONSTER_ECOLOGY_DATA.ROLE_META,
  CURSE_META: MONSTER_ECOLOGY_DATA.CURSE_META,
  DOT_META: MONSTER_ECOLOGY_DATA.DOT_META,
  BESTIARY: MONSTER_ECOLOGY_DATA.BESTIARY,
  ensureCombatStatusContainers(c) {
    if (!c) return;
    if (!c.heroCurses) c.heroCurses = { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 };
    if (!c.mercCurses) c.mercCurses = { amplify: 0, decrepify: 0, lower_resist: 0 };
    if (!c.heroDots) c.heroDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 0, burnDmg: 0 };
    if (!c.mercDots) c.mercDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 0, burnDmg: 0 };
    if (typeof c.heroCleanseWardTicks !== 'number') c.heroCleanseWardTicks = 0;
    if (typeof c.mercCleanseWardTicks !== 'number') c.mercCleanseWardTicks = 0;
    if (typeof c._lastHeroCurseApplyTick !== 'number') c._lastHeroCurseApplyTick = -999;
    if (typeof c._lastMercCurseApplyTick !== 'number') c._lastMercCurseApplyTick = -999;
  },

  getCurseLowerResistStrip(who = 'hero') {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return 0;
    this.ensureCombatStatusContainers(c);
    const bag = who === 'merc' ? c.mercCurses : c.heroCurses;
    if (!bag || (bag.lower_resist || 0) <= 0) return 0;
    const diffId = getActiveDifficultySpec().id;
    return diffId === 'hell' ? 38 : (diffId === 'nightmare' ? 26 : 16);
  },

  getCursePhysDrStrip(who = 'hero') {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return 0;
    this.ensureCombatStatusContainers(c);
    const bag = who === 'merc' ? c.mercCurses : c.heroCurses;
    const diffId = getActiveDifficultySpec().id;
    let strip = 0;
    if ((bag.amplify || 0) > 0 || (who === 'hero' && typeof Stage7Runtime !== 'undefined' && Stage7Runtime.heroAmplifyTicks > 0)) {
      strip += diffId === 'hell' ? 55 : (diffId === 'nightmare' ? 40 : 25);
    }
    if ((bag.decrepify || 0) > 0) {
      strip += diffId === 'hell' ? 24 : 16;
    }
    return strip;
  },

  hasAnyCurse(who = 'hero') {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return false;
    this.ensureCombatStatusContainers(c);
    const curses = who === 'merc' ? c.mercCurses : c.heroCurses;
    const ampLegacy = who === 'hero' && typeof Stage7Runtime !== 'undefined' && Stage7Runtime.heroAmplifyTicks > 0;
    return ampLegacy || Object.values<number>(curses).some(v => v > 0);
  },

  hasAnyCurseOrDot(who = 'hero') {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return false;
    this.ensureCombatStatusContainers(c);
    const dots = who === 'merc' ? c.mercDots : c.heroDots;
    return this.hasAnyCurse(who) || dots.poisonTicks > 0 || dots.bleedTicks > 0 || dots.burnTicks > 0;
  },

  resetZeroedDotDamages(dots) {
    if (!dots) return;
    if ((dots.poisonTicks || 0) <= 0) { dots.poisonTicks = 0; dots.poisonDmg = 0; }
    if ((dots.bleedTicks || 0) <= 0) { dots.bleedTicks = 0; dots.bleedDmg = 0; }
    if ((dots.burnTicks || 0) <= 0) { dots.burnTicks = 0; dots.burnDmg = 0; }
  },

  cleanseTarget(who = 'hero', mode = 'rejuv') {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return;
    this.ensureCombatStatusContainers(c);
    const curses = who === 'merc' ? c.mercCurses : c.heroCurses;
    const dots = who === 'merc' ? c.mercDots : c.heroDots;
    const grantWard = (ticks: number) => {
      if (who === 'merc') c.mercCleanseWardTicks = Math.max(c.mercCleanseWardTicks || 0, ticks);
      else c.heroCleanseWardTicks = Math.max(c.heroCleanseWardTicks || 0, ticks);
    };
    if (mode === 'full') {
      dots.poisonTicks = 0; dots.bleedTicks = 0; dots.burnTicks = 0;
      this.resetZeroedDotDamages(dots);
      for (const k of Object.keys(curses)) curses[k] = 0;
      if (who === 'merc') {
        c.mercCleanseWardTicks = 0;
        if (c.merc) c.merc.fhrLeft = 0;
      } else {
        c.heroCleanseWardTicks = 0;
        if (typeof Stage7Runtime !== 'undefined') Stage7Runtime.heroAmplifyTicks = 0;
        c.heroChillTicks = 0;
        if (c.hero) c.hero.fhrLeft = 0;
      }
    } else if (mode === 'rejuv') {
      // v87 修复：大紫药水 [1] 兑现 HUD「饮大紫[1]可净化」承诺，100% 彻底清空全部诅咒/DoT/冰缓并赋予 2.6s (65帧) 净咒免疫护体！
      dots.poisonTicks = 0; dots.bleedTicks = 0; dots.burnTicks = 0;
      this.resetZeroedDotDamages(dots);
      for (const k of Object.keys(curses)) curses[k] = 0;
      if (who === 'hero') {
        if (typeof Stage7Runtime !== 'undefined') Stage7Runtime.heroAmplifyTicks = 0;
        c.heroChillTicks = 0;
        if (c.hero) c.hero.fhrLeft = 0;
      } else if (c.merc) {
        c.merc.fhrLeft = 0;
      }
      grantWard(65);
    } else if (mode === 'heal') {
      dots.poisonTicks = 0;
      dots.bleedTicks = 0;
      dots.burnTicks = Math.floor((dots.burnTicks || 0) * 0.50);
      this.resetZeroedDotDamages(dots);
      grantWard(25);
    } else if (mode === 'tactical_dash') {
      dots.bleedTicks = 0;
      this.resetZeroedDotDamages(dots);
      if ('decrepify' in curses) curses.decrepify = 0;
      if (who === 'hero') {
        c.heroChillTicks = 0;
        if (c.hero) c.hero.fhrLeft = 0;
      }
      grantWard(35);
    } else if (mode === 'consecration' || mode === 'shadow_fade' || mode === 'arcane_ward') {
      // v87 修复 #2/#3：影散/奉献圣地/奥术护体驱散全部诅咒与流血毒火，并开启 4.0s (100帧) 净咒护体窗口，彻底杜绝刚驱散 0.3s 又被重复秒挂！
      dots.poisonTicks = 0; dots.bleedTicks = 0; dots.burnTicks = 0;
      this.resetZeroedDotDamages(dots);
      for (const k of Object.keys(curses)) curses[k] = 0;
      if (who === 'hero') {
        if (typeof Stage7Runtime !== 'undefined') Stage7Runtime.heroAmplifyTicks = 0;
        c.heroChillTicks = 0;
        if (c.hero) c.hero.fhrLeft = 0;
      } else if (c.merc) {
        c.merc.fhrLeft = 0;
      }
      grantWard(100);
    }
  },

  isDebuffBlockedByCleanseOrFade(targetWho = 'hero', isCurse = true) {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    if (!c) return false;
    this.ensureCombatStatusContainers(c);
    const ward = targetWho === 'merc' ? (c.mercCleanseWardTicks || 0) : (c.heroCleanseWardTicks || 0);
    if (ward > 0) {
      if (isCurse && typeof StageBridge !== 'undefined' && (!c._lastWardDeflectPopTick || c._lastWardDeflectPopTick > c.tick || (c.tick - c._lastWardDeflectPopTick) >= 18)) {
        c._lastWardDeflectPopTick = c.tick;
        const tx = targetWho === 'merc' ? getActiveMercSpec().stageX : 2.35;
        StageBridge.pops.push({ text: '✦净咒免疫!', x: tx, lane: targetWho === 'merc' ? 2 : 0, color: '#5eead4', ttl: 18 });
      }
      return true;
    }
    // 影散疾风护体 / 奉献圣地 / 奥术护体存续期间：75% 概率直接偏斜敌方新施加诅咒与流血毒火
    const hasActiveFieldGuard = targetWho === 'hero'
      ? ((c.shadowFadeTicks || 0) > 0 || (c.consecrationTicks || 0) > 0 || (typeof Stage7Runtime !== 'undefined' && (Stage7Runtime.arcaneWardTicks || 0) > 0))
      : ((c.consecrationTicks || 0) > 0);
    if (hasActiveFieldGuard && Math.random() < 0.75) {
      if (isCurse && typeof StageBridge !== 'undefined' && (!c._lastWardDeflectPopTick || c._lastWardDeflectPopTick > c.tick || (c.tick - c._lastWardDeflectPopTick) >= 22)) {
        c._lastWardDeflectPopTick = c.tick;
        const tx = targetWho === 'merc' ? getActiveMercSpec().stageX : 2.35;
        StageBridge.pops.push({ text: (c.shadowFadeTicks || 0) > 0 ? '🗡影散避咒!' : '✝圣地拒咒!', x: tx, lane: targetWho === 'merc' ? 2 : 0, color: '#5eead4', ttl: 18 });
      }
      return true;
    }
    return false;
  },

  getDurationResistanceScale(targetWho = 'hero', heroStats = null, mercStats = null) {
    const c = (typeof Game !== 'undefined') ? Game.combat : null;
    const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
    let scale = targetWho === 'merc' ? 0.85 : 1.0;
    if (targetWho === 'hero' && sl) {
      if (sl.primaryMastery === 'shadow_assassin') scale *= 0.38;
      // Core-Sim v2: removed unlisted 0-pt secondary Assassin 0.65x off-sheet duration reduction
    }
    if (c) {
      if (targetWho === 'hero' && ((c.shadowFadeTicks || 0) > 0 || (c.consecrationTicks || 0) > 0 || (typeof Stage7Runtime !== 'undefined' && (Stage7Runtime.arcaneWardTicks || 0) > 0))) {
        scale *= 0.45;
      } else if (targetWho === 'merc' && (c.consecrationTicks || 0) > 0) {
        scale *= 0.50;
      }
    }
    const hSt = heroStats || null;
    const mSt = mercStats || null;
    const hasAuraCleanse = Boolean(
      (hSt && ((hSt.cleansing_lr_proc || 0) > 0 || (hSt.prayer_cleanse_aura || 0) > 0)) ||
      (c && c.merc && c.merc.hp > 0 && mSt && ((mSt.cleansing_lr_proc || 0) > 0 || (mSt.prayer_cleanse_aura || 0) > 0))
    );
    if (hasAuraCleanse) scale *= 0.42;
    return Math.max(0.18, scale);
  },

  inflictCurse(enemy, targetWho, curseKey, heroStats = null, mercStats = null) {
    const c = Game.combat;
    this.ensureCombatStatusContainers(c);
    const bag = targetWho === 'merc' ? c.mercCurses : c.heroCurses;
    if (!(curseKey in bag)) return false;
    if (this.isDebuffBlockedByCleanseOrFade(targetWho, true)) return false;

    // 防群怪连环无缝续咒锁死：目标身上已有激活诅咒时，3.2秒 (80帧) 内不重复刷新覆盖
    const lastKey = targetWho === 'merc' ? '_lastMercCurseApplyTick' : '_lastHeroCurseApplyTick';
    const hasExisting = this.hasAnyCurse(targetWho);
    const sinceLast = (c.tick || 0) - (typeof c[lastKey] === 'number' && c[lastKey] <= (c.tick || 0) ? c[lastKey] : -999);
    if (hasExisting && sinceLast < 80) return false;

    const scale = this.getDurationResistanceScale(targetWho, heroStats, mercStats);
    const dur = Math.max(28, Math.round(140 * scale));
    const wasThisZero = (bag[curseKey] || 0) <= 0;
    // 遵循经典暗黑单诅咒互斥铁律：新诅咒覆盖旧诅咒，绝不四咒同屏叠加（杜绝伤害加深+衰老+降抗+血魔同时锁死角色）！
    for (const k of Object.keys(bag)) bag[k] = 0;
    if (targetWho === 'hero' && typeof Stage7Runtime !== 'undefined') {
      Stage7Runtime.heroAmplifyTicks = 0;
    }
    bag[curseKey] = dur;
    c[lastKey] = c.tick || 0;

    const meta = this.CURSE_META[curseKey] || this.CURSE_META.amplify;
    if (typeof StageBridge !== 'undefined') {
      const tx = targetWho === 'merc' ? getActiveMercSpec().stageX : 2.5;
      StageBridge.pops.push({ text: `${meta.icon}${meta.name}!`, x: tx, lane: targetWho === 'merc' ? 2 : 0, color: meta.color, ttl: 24 });
      if (enemy) StageBridge.pushEnemyProjectileFx(enemy, targetWho, 'curse', meta.color);
    }
    if (wasThisZero && targetWho === 'hero' && enemy) {
      pushLog(`🔮 敌方咒术：【${enemy.name}】对先驱施加【${meta.name}】诅咒（持续 ${(dur / 25).toFixed(1)}s，影散/奉献/饮大紫[1]可净化并获净咒护体）！`, 'text-fuchsia-300');
    }
    return true;
  },

  inflictDot(enemy, targetWho, dotKind, rawHitDmg, heroStats, mercStats) {
    const c = Game.combat;
    this.ensureCombatStatusContainers(c);
    if (this.isDebuffBlockedByCleanseOrFade(targetWho, false)) return false;
    const bag = targetWho === 'merc' ? c.mercDots : c.heroDots;
    this.resetZeroedDotDamages(bag);
    const scale = this.getDurationResistanceScale(targetWho, heroStats, mercStats);
    const dur = Math.max(25, Math.round(125 * scale));
    let basePer5f = Math.max(2, Math.round(rawHitDmg * 0.13));
    if (dotKind === 'poison') {
      const pRes = targetWho === 'hero' ? (heroStats.poison_resist ?? 0) : (mercStats.poison_resist ?? mercStats.all_resistances ?? 45);
      const mult = pRes >= 75 ? Math.max(0.25, 0.72 - (pRes - 75) * 0.02) : (0.72 + ((75 - pRes) / 100) * 0.55);
      basePer5f = Math.max(2, Math.round(basePer5f * mult));
      bag.poisonDmg = (bag.poisonTicks || 0) > 0 ? Math.max(bag.poisonDmg || 0, basePer5f) : basePer5f;
      bag.poisonTicks = Math.max(bag.poisonTicks || 0, dur);
    } else if (dotKind === 'bleed') {
      const dr = targetWho === 'hero' ? Math.max(-40, (heroStats.damage_reduced_pct || 0) - this.getCursePhysDrStrip('hero')) : (mercStats.damage_reduced_pct || 8);
      basePer5f = Math.max(2, Math.round(basePer5f * Math.max(0.35, 1 - dr / 100)));
      bag.bleedDmg = (bag.bleedTicks || 0) > 0 ? Math.max(bag.bleedDmg || 0, basePer5f) : basePer5f;
      bag.bleedTicks = Math.max(bag.bleedTicks || 0, dur);
    } else if (dotKind === 'burn') {
      const fRes = targetWho === 'hero' ? (heroStats.fire_resist ?? 0) : (mercStats.fire_resist ?? 45);
      const mult = fRes >= 75 ? Math.max(0.25, 0.72 - (fRes - 75) * 0.02) : (0.72 + ((75 - fRes) / 100) * 0.55);
      basePer5f = Math.max(2, Math.round(basePer5f * mult));
      bag.burnDmg = (bag.burnTicks || 0) > 0 ? Math.max(bag.burnDmg || 0, basePer5f) : basePer5f;
      bag.burnTicks = Math.max(bag.burnTicks || 0, dur);
    }
    return true;
  },

  stepAlliedCursesAndDots(c, heroStats, mercStats, hasPlagueCleansing) {
    this.ensureCombatStatusContainers(c);
    if ((c.heroCleanseWardTicks || 0) > 0) c.heroCleanseWardTicks -= 1;
    if ((c.mercCleanseWardTicks || 0) > 0) c.mercCleanseWardTicks -= 1;
    const decay = hasPlagueCleansing ? 3 : 1;
    for (const k of Object.keys(c.heroCurses)) {
      if (c.heroCurses[k] > 0) c.heroCurses[k] = Math.max(0, c.heroCurses[k] - decay);
    }
    for (const k of Object.keys(c.mercCurses)) {
      if (c.mercCurses[k] > 0) c.mercCurses[k] = Math.max(0, c.mercCurses[k] - decay);
    }
    const applyUnitDots = (unit, dots, isHero, xPos) => {
      if (!unit || unit.hp <= 0) return;
      let totalTickLoss = 0;
      let leadMeta = null;
      for (const [kind, tKey, dKey] of [['poison', 'poisonTicks', 'poisonDmg'], ['bleed', 'bleedTicks', 'bleedDmg'], ['burn', 'burnTicks', 'burnDmg']]) {
        if (dots[tKey] > 0) {
          const snapDmg = dots[dKey] || 0;
          if (c.tick % 5 === 0 && snapDmg > 0) {
            let d = Math.max(1, snapDmg);
            // 撕裂流血在角色高速冲刺/施法中额外加剧 20%
            if (kind === 'bleed' && isHero && unit.state === 'casting') d = Math.round(d * 1.20);
            // 承袭经典剧毒铁律：毒素持续伤害最低将生命扣至 1 点，而流血与烈焰灼烧可直接致死（先过吸收护盾）
            if (isHero && (unit.absorbShield || 0) > 0) {
              const ab = Math.min(unit.absorbShield, d);
              unit.absorbShield -= ab;
              d -= ab;
            }
            if (d > 0) {
              if (kind === 'poison') {
                const nextHp = Math.max(1, unit.hp - d);
                totalTickLoss += (unit.hp - nextHp);
                unit.hp = nextHp;
              } else {
                totalTickLoss += d;
                unit.hp = Math.max(0, unit.hp - d);
              }
              if (!leadMeta) leadMeta = this.DOT_META[kind];
            }
          }
          dots[tKey] = Math.max(0, dots[tKey] - decay);
          if (dots[tKey] <= 0) dots[dKey] = 0;
        }
      }
      if (totalTickLoss > 0 && c.tick % 15 === 0 && leadMeta && typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: `${leadMeta.icon}-${totalTickLoss * 3}`, x: xPos, lane: isHero ? 1 : 2, color: leadMeta.color, ttl: 16 });
      }
    };
    applyUnitDots(c.hero, c.heroDots, true, 2.45);
    if (c.hero.hp <= 0) {
      handleHeroDefeat('深渊疫毒与灼烧侵蚀');
      return true;
    }
    applyUnitDots(c.merc, c.mercDots, false, getActiveMercSpec().stageX);
    if (c.merc.hp === 0 && (c.merc.reviveTicks || 0) <= 0) {
      const dIdDot = getActiveDifficultySpec().id;
      c.merc.reviveTicks = dIdDot === 'hell' ? 250 : (dIdDot === 'nightmare' ? 200 : 150);
      this.cleanseTarget('merc', 'full');
    }
    return false;
  },

  buildActWaveEnemies(curAct, node, diffSpec, effNodeLvl, depthHpScale, pp, ppHpMult, ppDmgMult, isTzAct, depthDmgScale = 1.0) {
    const pool = this.BESTIARY[curAct] || this.BESTIARY[5];
    const seedIdx = Math.abs((node.depth || 1) * 7 + (Game.currentNodeIndex || 0) * 3 + (Game.combat?.tick || 0)) % pool.length;
    // 确保每波由 3 类互补战术职责构成（前锋/疫毒 + 远程弓手/法系 + 咒术巫师/精锐）
    const meleeOrDot = pool.filter(m => m.role === 'melee_bruiser' || m.role === 'dot_inflictor');
    const rangedOrCaster = pool.filter(m => m.role === 'ranged_archer' || m.role === 'ranged_caster');
    const hexers = pool.filter(m => m.role === 'hexer_curser');

    const eliteSpec = (node.type === 'rune')
      ? { id: 'a1_countess', name: '遗忘女伯爵', role: 'hexer_curser', atkElem: 'fire', atkLabel: '暗影火墙(灼烧DoT+降抗咒)', hpM: 1.12, dmgM: 1.08, baseF: 15, resDelta: { phys: 15, light: 15, fire: 38, cold: 55, magic: 25 }, bypassDef: true, cursePool: ['lower_resist', 'amplify'], curseChance: 0.55, dotKind: 'burn', dotChance: 0.60, projStyle: 'fireball', projColor: '#fb923c' }
      : pool[seedIdx];
    const vanguardSpec = meleeOrDot[seedIdx % meleeOrDot.length] || pool[0];
    const backlineSpec = (seedIdx % 2 === 0 && hexers.length > 0)
      ? hexers[seedIdx % hexers.length]
      : (rangedOrCaster[seedIdx % Math.max(1, rangedOrCaster.length)] || pool[(seedIdx + 1) % pool.length]);

    const makeMob = (spec, isEliteUnit, suffixTag) => {
      const baseHp = isEliteUnit ? 56000 : 24000;
      const hp = Math.max(isEliteUnit ? 680 : 260, Math.round(baseHp * (spec.hpM || 1) * depthHpScale * diffSpec.hpMult * ppHpMult));
      const baseMin = isEliteUnit ? 162 : 92;
      const baseMax = isEliteUnit ? 286 : 162;
      const minD = Math.max(9, Math.round(baseMin * (spec.dmgM || 1) * depthDmgScale * diffSpec.dmgMult * (isEliteUnit ? ppDmgMult : 1)));
      const maxD = Math.max(16, Math.round(baseMax * (spec.dmgM || 1) * depthDmgScale * diffSpec.dmgMult * (isEliteUnit ? ppDmgMult : 1)));
      const rBase = isEliteUnit
        ? (node.type === 'elite' ? diffSpec.eliteLightRes + 6 : diffSpec.eliteLightRes - 6)
        : Math.max(8, diffSpec.eliteLightRes - 32);
      const pBase = diffSpec.id === 'hell' ? (isEliteUnit ? 32 : 16) : (diffSpec.id === 'nightmare' ? 16 : 6);
      const rd = spec.resDelta || {};
      const resProfile = {
        phys: Math.max(0, Math.min(95, pBase + (rd.phys || 0))),
        light: Math.max(-25, rBase + (rd.light || 0)),
        fire: Math.max(-25, rBase + (rd.fire || 0)),
        cold: Math.max(-25, rBase + (rd.cold || 0)),
        magic: Math.max(0, (diffSpec.id === 'hell' ? 28 : 10) + (rd.magic || 0))
      };
      // 保留女伯爵地狱冰火高抗特色，同时严格遵守最多双免疫上限
      if (spec.id === 'a1_countess' && diffSpec.id === 'hell') {
        resProfile.fire = 108;
        resProfile.cold = 115;
        if (resProfile.light >= 100) resProfile.light = 75;
      }
      // v87 修复：严格区分普通(0免疫,<=75%)、噩梦(至多单系免疫,次系<=85%)与地狱(至多双系免疫,三系<=95%)，杜绝噩梦无破免板阶段刷出炎雷双免怪锁死角色输出！
      const maxAllowedImm = diffSpec.id === 'normal' ? 0 : (diffSpec.id === 'nightmare' ? 1 : 2);
      const nonImmCap = diffSpec.id === 'normal' ? 75 : (diffSpec.id === 'nightmare' ? 85 : 92);
      let immSeen = 0;
      for (const rk of ['phys', 'light', 'fire', 'cold']) {
        if (resProfile[rk] >= 100) {
          immSeen += 1;
          if (immSeen > maxAllowedImm) resProfile[rk] = nonImmCap;
        }
      }
      const mob = {
        uid: uid('mob'),
        speciesId: spec.id,
        combatRole: spec.role,
        atkElem: spec.atkElem,
        atkLabel: spec.atkLabel,
        bypassDef: Boolean(spec.bypassDef),
        pierceAllies: Boolean(spec.pierceAllies),
        snipeProb: spec.snipeProb || 0,
        manaBurnPct: spec.manaBurnPct || 0,
        cursePool: spec.cursePool || null,
        curseChance: spec.curseChance || 0,
        dotKind: spec.dotKind || null,
        altDotKind: spec.altDotKind || null,
        dotChance: spec.dotChance || 0,
        electricThorns: Boolean(spec.electricThorns),
        projStyle: spec.projStyle || null,
        projColor: spec.projColor || '#f87171',
        name: isEliteUnit
          ? `${isTzAct ? '⚡[恐怖] ' : ''}★${spec.name} (${diffSpec.name}·${pp}PP)`
          : `${spec.name}${suffixTag}`,
        isBoss: false,
        isElite: isEliteUnit,
        isTerrorized: isEliteUnit && isTzAct,
        lvl: isEliteUnit ? effNodeLvl : Math.max(1, effNodeLvl - 2),
        hp,
        maxHp: hp,
        rawLightRes: resProfile.light,
        physRes: resProfile.phys,
        resProfile,
        atkDmg: [minD, maxD],
        elapsed: 0,
        totalF: Math.max(10, spec.baseF || 16),
        lowerResistTicks: 0
      };
      if (isEliteUnit && typeof Stage7Runtime !== 'undefined') {
        Stage7Runtime.decorateSpawnedElite(mob, node);
      }
      return mob;
    };

    const hellOathHere = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? ChronicleRuntime.getActiveHellTormentSpec()
      : { doubleElite: false };
    return [
      makeMob(eliteSpec, true, ''),
      makeMob(vanguardSpec, Boolean(hellOathHere.doubleElite), hellOathHere.doubleElite ? ' · 深渊副统领' : ' · 前锋'),
      makeMob(backlineSpec, false, ' · 后卫')
    ];
  },

  renderHeroAfflictionStripHtml(c) {
    this.ensureCombatStatusContainers(c);
    const pills = [];
    const addCurse = (k, ticks) => {
      if (ticks <= 0) return;
      const m = this.CURSE_META[k];
      const extra = k === 'amplify' ? `-${this.getCursePhysDrStrip('hero')}%物免`
        : (k === 'decrepify' ? '帧率迟缓+26%'
        : (k === 'lower_resist' ? `-${this.getCurseLowerResistStrip()}%四抗` : '施法燃血'));
      pills.push(`<span class="px-1.5 py-0.5 rounded border ${m.cls}">${m.icon}${m.name}(${extra} · ${(ticks / 25).toFixed(1)}s)</span>`);
    };
    const ampTicks = Math.max(c.heroCurses.amplify || 0, (typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.heroAmplifyTicks : 0) || 0);
    addCurse('amplify', ampTicks);
    addCurse('decrepify', c.heroCurses.decrepify || 0);
    addCurse('lower_resist', c.heroCurses.lower_resist || 0);
    addCurse('blood_mana', c.heroCurses.blood_mana || 0);

    for (const [kind, tKey, dKey] of [['poison', 'poisonTicks', 'poisonDmg'], ['bleed', 'bleedTicks', 'bleedDmg'], ['burn', 'burnTicks', 'burnDmg']]) {
      const t = c.heroDots[tKey] || 0;
      if (t > 0) {
        const m = this.DOT_META[kind];
        const dps = (c.heroDots[dKey] || 3) * 5;
        pills.push(`<span class="px-1.5 py-0.5 rounded border ${m.cls}">${m.icon}${m.name}(-${dps}/s · ${(t / 25).toFixed(1)}s)</span>`);
      }
    }
    if (pills.length === 0) return '';
    return `<div class="px-2 py-1 rounded bg-rose-950/35 border border-rose-700/50 flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num">
      <div class="flex flex-wrap items-center gap-1">${pills.join('')}</div>
      <span class="text-rose-300/90">饮大紫[1]可净化</span>
    </div>`;
  },

  renderEnemyTacticalMetaHtml(e) {
    const roleObj = this.ROLE_META[e.combatRole] || (e.isBoss ? { tag: '👑守关魔神', cls: 'bg-red-950 border-red-500/80 text-red-200' } : this.ROLE_META.melee_bruiser);
    const rp = e.resProfile || { phys: e.physRes || 25, light: e.rawLightRes || 50, fire: 50, cold: 50, magic: 25 };
    const atkSig = e.atkLabel || (e.atkElem === 'poison' ? '剧毒喷吐(毒DoT)' : e.atkElem === 'fire' ? '地狱火海(灼烧DoT)' : e.atkElem === 'light' ? '穿透雷暴' : e.atkElem === 'cold' ? '极寒冰刺' : '重装劈砍');
    return `<div class="flex flex-wrap items-center justify-between gap-1 text-[10px] mono-num text-stone-400">
      <div class="flex flex-wrap items-center gap-1">
        <span class="px-1.5 py-0.2 rounded border ${roleObj.cls}">${roleObj.tag}</span>
        <span class="px-1.5 py-0.2 rounded bg-stone-950 border border-stone-700/80 text-amber-200/90">招式: ${atkSig}</span>
      </div>
      <span>原始抗性: <span class="text-stone-300">物${rp.phys ?? 25}%</span> · <span class="text-sky-300">电${rp.light ?? 50}%</span> · <span class="text-orange-300">火${rp.fire ?? 50}%</span> · <span class="text-cyan-300">冰${rp.cold ?? 50}%</span> · <span class="text-fuchsia-300">魔${rp.magic ?? 20}%</span></span>
    </div>`;
  }
};

export function spawnWaveForCurrentNode(customPhantom = null) {
  if (typeof ChronicleRuntime !== 'undefined') {
    ChronicleRuntime.corpsesOnStage = 0;
  }
  const node = Game.mapNodes[Game.currentNodeIndex] || Game.mapNodes[0];
  if (customPhantom) {
    Game.combat.enemies = [customPhantom];
    pushLog(`警告：异步构建入侵！【${customPhantom.name}】携带玩家战术乱入战场！`, 'q-corrupt font-bold');
    return;
  }
  if (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.tryMaintainOrCompleteSpecialEncounter()) {
    return;
  }

  const diffSpec = getActiveDifficultySpec();
  const hellOath = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
    ? ChronicleRuntime.getActiveHellTormentSpec()
    : { tier: 0, short: '标准地狱', hpMult: 1.0, dmgMult: 1.0, tzCap: 96 };
  const pp = Math.max(1, Game.playersCount || 1);
  const ppHpMult = (1 + (pp - 1) * 0.50) * (hellOath.hpMult || 1.0);
  const ppDmgMult = (1 + (pp - 1) * 0.0625) * (hellOath.dmgMult || 1.0);
  const tzUnlocked = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) && ChronicleRuntime.isTerrorZoneUnlockedForSlot();
  const isTzAct = tzUnlocked && ((node.act || 1) === ChronicleRuntime.activeTerrorAct) && (node.depth || 0) > 0;
  const heroCurLvl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot()) ? (ChronicleRuntime.getActiveSlot().level || 1) : 85;
  const tzCap = diffSpec.id === 'hell' ? (hellOath.tzCap || 96) : (diffSpec.id === 'nightmare' ? 74 : 45);
  const effNodeLvl = isTzAct ? Math.min(tzCap, Math.max(node.lvl, heroCurLvl + 2)) : node.lvl;
  const actBossMap = {
    1: '痛苦女王·安达利尔',
    2: '痛苦之王·督瑞尔',
    3: '憎恨之王·墨菲斯托',
    4: '深渊之主·恐惧魔君',
    5: '毁灭之王·巴尔'
  };
  const curAct = node.act || 5;
  const nodeDepth = Math.max(1, Math.min(15, node.depth || (curAct * 3)));
  // v70 陡峭化章节纵深血量与攻击梯度 + 守关魔神装备检验门槛，激活前中期低中号符语、亮金与手工过渡装价值
  const depthHpScale = 0.52 + Math.pow(nodeDepth / 15, 1.18) * 1.18;
  const depthDmgScale = 0.76 + (nodeDepth / 15) * 0.58;
  const bossHpGearCheck = 1.22;
  const bossDmgGearCheck = 1.14;
  const bossBaseName = actBossMap[curAct] || '毁灭之王·巴尔';
  const bossAtkElemMap = { 1: 'poison', 2: 'cold', 3: 'light', 4: 'fire', 5: 'cold' };
  if (node.type === 'boss') {
    const bHp = Math.max(3200, Math.round(240000 * depthHpScale * bossHpGearCheck * diffSpec.hpMult * ppHpMult));
    const bMin = Math.max(28, Math.round(210 * depthDmgScale * bossDmgGearCheck * diffSpec.dmgMult * ppDmgMult));
    const bMax = Math.max(48, Math.round(360 * depthDmgScale * bossDmgGearCheck * diffSpec.dmgMult * ppDmgMult));
    const bPhys = diffSpec.id === 'hell' ? 50 : (diffSpec.id === 'nightmare' ? 30 : 15);
    const bElemBase = diffSpec.id === 'hell' ? 75 : (diffSpec.id === 'nightmare' ? 50 : 25);
    Game.combat.enemies = [
      {
        uid: uid('mob'),
        actBossId: curAct,
        atkElem: bossAtkElemMap[curAct] || 'fire',
        name: `${isTzAct ? '⚡[恐怖地带] ' : ''}${bossBaseName} (${diffSpec.name}·${pp}PP)`,
        isBoss: true,
        isElite: true,
        isTerrorized: isTzAct,
        lvl: effNodeLvl,
        hp: bHp,
        maxHp: bHp,
        rawLightRes: curAct === 3 ? diffSpec.bossLightRes : bElemBase,
        physRes: bPhys,
        resProfile: {
          phys: bPhys,
          light: curAct === 3 ? diffSpec.bossLightRes : bElemBase,
          fire: (curAct === 1 ? Math.max(-20, bElemBase - 50) : (curAct === 4 ? diffSpec.bossLightRes : bElemBase)), // 还原安姐怕火(-50%火抗)！
          cold: (curAct === 2 || curAct === 5) ? diffSpec.bossLightRes : bElemBase,
          magic: diffSpec.id === 'hell' ? 45 : 20
        },
        combatRole: curAct === 3 || curAct === 5 ? 'hexer_curser' : (curAct === 4 ? 'ranged_caster' : 'dot_inflictor'),
        atkLabel: ({
          1: '剧毒新星喷吐(强效剧毒DoT)',
          2: '神圣冰冻冲撞(冰缓+撕裂流血)',
          3: '颅骨电球+降低抵抗诅咒',
          4: '绯红闪电吐息(穿排+地狱火灼烧)',
          5: '霜冻巨浪燃蓝+衰老/血魔双咒'
        })[curAct] || '魔神毁灭吐息',
        bypassDef: curAct >= 3,
        pierceAllies: curAct === 4,
        manaBurnPct: curAct === 5 ? 0.16 : 0,
        cursePool: curAct === 3 ? ['lower_resist'] : (curAct === 5 ? ['decrepify', 'blood_mana'] : null),
        curseChance: (curAct === 3 || curAct === 5) ? 0.55 : 0,
        dotKind: curAct === 1 ? 'poison' : (curAct === 2 ? 'bleed' : (curAct === 4 ? 'burn' : null)),
        dotChance: (curAct === 1 || curAct === 2 || curAct === 4) ? 0.68 : 0,
        projStyle: curAct === 4 ? 'beam' : (curAct >= 3 ? 'orb' : null),
        projColor: curAct === 1 ? '#84cc16' : (curAct === 3 ? '#7dd3fc' : (curAct === 4 ? '#ef4444' : '#c084fc')),
        atkDmg: [bMin, bMax],
        elapsed: 0,
        totalF: 17,
        lowerResistTicks: 0
      }
    ];
  } else {
    Game.combat.enemies = MonsterEcologyRuntime.buildActWaveEnemies(
      curAct, node, diffSpec, effNodeLvl, depthHpScale, pp, ppHpMult, ppDmgMult, isTzAct, depthDmgScale
    );
  }
  // v70 普通难度分幕平滑与抗越级硬门槛：D1~D2 保护 Lv.1 白手开荒体验，Act 2(D4+) 起强制锁定章节下限，禁止低级白板裸奔速通！
  const activeSl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  if (diffSpec.id === 'normal' && activeSl && (activeSl.level || 1) < 26 && nodeDepth < 10) {
    const clvl = Math.max(1, activeSl.level || 1);
    const actMinFloor = nodeDepth <= 2 ? 0.22 : (nodeDepth === 3 ? 0.42 : (nodeDepth <= 6 ? 0.62 : 0.82));
    const earlyScale = Math.max(actMinFloor, Math.min(1.0, 0.20 + (clvl / 26) * 0.80));
    for (const em of Game.combat.enemies) {
      em.maxHp = Math.max(165, Math.round(em.maxHp * earlyScale));
      em.hp = em.maxHp;
      em.atkDmg = [Math.max(7, Math.round(em.atkDmg[0] * earlyScale)), Math.max(14, Math.round(em.atkDmg[1] * earlyScale))];
    }
  }

  // === 三系机动赛道开场状态注入 ===
  const hStSpawn = getHeroAggregatedStats();
  const mobProf = getMobilityProfile(hStSpawn);
  const c = Game.combat;

  // 赛道 C：暗影潜行切后排 — 强制将精英/首领提至目标队列第 0 号位并预备开场 2.15 倍破甲背刺！
  if (mobProf.hasShadowAmbush && c.enemies.length > 0) {
    c.enemies.sort((a, b) => Number(b.isBoss || b.isElite) - Number(a.isBoss || a.isElite));
    c.shadowAmbushReady = true;
  } else {
    c.shadowAmbushReady = false;
  }

  // 赛道 A：谜团骑脸叠罗汉 (Tele-stomp) — 开场第 1 帧随从直接预充能至出手前 1 帧，实现零发呆同步齐射！
  if (mobProf.enigmaTele && c.merc && c.merc.hp > 0) {
    c.merc.elapsed = Math.max(0, (c.merc.actionF || 4) - 1);
  }

  // 赛道 B1：远程高跑风筝推条 (FRW Kiting) — 仅限远程/陷阱/法系阵地流派拉开交战身位，近战流派绝不误推条！
  if (!mobProf.hasTeleport && mobProf.frw >= 15 && mobProf.isRangedKiter) {
    const kiteFrames = Math.min(12, Math.max(3, Math.floor(mobProf.frw / 5)));
    for (const em of c.enemies) {
      em.elapsed = -kiteFrames;
    }
  }

  // 赛道 B2：近战先锋破阵余威 — 仅限近战先锋流派将上一波击杀溢出的蓄势伤害轰在开场首怪身上！
  if (!mobProf.isMeleeBuild) c.bankedMomentumDmg = 0;
  if (mobProf.isMeleeBuild && (c.bankedMomentumDmg || 0) > 0 && c.enemies[0] && c.enemies[0].hp > 0) {
    const slam = Math.min(c.bankedMomentumDmg, Math.floor(c.enemies[0].maxHp * 0.45));
    c.bankedMomentumDmg = 0;
    if (slam >= 20) {
      c.enemies[0].hp = Math.max(1, c.enemies[0].hp - slam);
      c.recentDmgWindow.push({ tick: c.tick, dmg: slam });
      if (typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: `⚡破阵冲锋-${slam}!`, x: 7.2, lane: 1, color: '#34d399', ttl: 24 });
      }
    }
  }
}

// 自适应五系有效抗性解算（按当前主专精伤害系别自动匹配 物理/火焰/冰冷/闪电/纯魔毒，支持破免板锁95%、随从+无限钢铁石魔 1/5 信念破免与衰老破物免！）

export const Stage7Runtime: any = {
  AFFIX_DEFS: {
    extra_fast:          { id: 'extra_fast', name: '特别快速', tag: '极速×1.42', cls: 'bg-sky-950 border-sky-500/70 text-sky-200', speed: 1.42, physMult: 1.0, res: {} },
    fanaticism_aura:     { id: 'fanaticism_aura', name: '狂热灵气', tag: '狂热光环(+85%伤)', cls: 'bg-orange-950 border-orange-500 text-orange-200 font-bold', auraHex: '#f97316', speed: 1.31, physMult: 1.85, res: {} },
    conviction_aura:     { id: 'conviction_aura', name: '信念灵气', tag: '信念光环(-80%抗)', cls: 'bg-emerald-950 border-emerald-400 text-emerald-200 font-bold', auraHex: '#22c55e', speed: 1.0, physMult: 1.0, strip: 80, res: {} },
    lightning_enchanted: { id: 'lightning_enchanted', name: '闪电强化', tag: '充能弹LE(+75%电)', cls: 'bg-yellow-950 border-yellow-500/80 text-yellow-200', speed: 1.0, physMult: 1.0, bolt: 58, res: { light: 75 } },
    fire_enchanted:      { id: 'fire_enchanted', name: '火焰强化', tag: '火焰强化(+75%火)', cls: 'bg-rose-950 border-rose-500/70 text-rose-200', speed: 1.0, physMult: 1.15, res: { fire: 75 } },
    cursed:              { id: 'cursed', name: '特别诅咒', tag: '伤害加深(-100%物免)', cls: 'bg-fuchsia-950 border-fuchsia-500 text-fuchsia-200 font-bold', speed: 1.0, physMult: 1.1, ampChance: 0.5, res: {} },
    stone_skin:          { id: 'stone_skin', name: '皮肤硬化', tag: '皮肤硬化(+50%物抗)', cls: 'bg-stone-800 border-stone-500 text-stone-200', speed: 1.0, physMult: 1.0, res: { phys: 50 } },
    mana_burn:           { id: 'mana_burn', name: '法力燃烧', tag: '法力燃烧(燃蓝26%)', cls: 'bg-blue-950 border-blue-500/80 text-blue-200', speed: 1.0, physMult: 1.0, manaBurn: 0.26, res: { light: 20 } },
    magic_resistant:     { id: 'magic_resistant', name: '魔法抵抗', tag: '魔法抵抗(+40%三抗)', cls: 'bg-purple-950 border-purple-500/70 text-purple-200', speed: 1.0, physMult: 1.0, res: { light: 40, fire: 40, cold: 40 } },
    cold_enchanted:      { id: 'cold_enchanted', name: '冰冷强化', tag: '冰冷强化(+75%冰·冰缓新星)', cls: 'bg-cyan-950 border-cyan-500/80 text-cyan-200', speed: 1.0, physMult: 1.08, res: { cold: 75 } },
    poison_enchanted:    { id: 'poison_enchanted', name: '剧毒强化', tag: '剧毒强化(腐蚀毒瘴DoT)', cls: 'bg-lime-950 border-lime-500/80 text-lime-200', speed: 1.0, physMult: 1.05, res: { magic: 35 } },
    teleportation:       { id: 'teleportation', name: '传送闪烁', tag: '残血闪烁回血', cls: 'bg-indigo-950 border-indigo-500/70 text-indigo-200', speed: 1.0, physMult: 1.0, blink: true, res: {} }
  },

  keys: { terror: 1, hate: 1, destruction: 1 },
  organs: { horn: 0, eye: 0, brain: 0 },
  essences: { twisted: 1, charged: 1, burning: 1, festering: 1 },
  absolutionTokens: 0,
  cowsCleared: 0,
  openedMiniPortals: [],
  worldEventPct: 0,
  _dcloneGuaranteedAnni: false,
  ubersSlain: 0,
  dcloneSlain: 0,
  despairSigils: 0,
  pinnacleSlain: 0,
  activeSpecialEncounter: null, // { kind: 'mini_uber' | 'uber_tristram' | 'world_dclone' | 'wt3_pinnacle', title, portalId?, organKey? }
  heroAmplifyTicks: 0,
  arcaneWardTicks: 0,
  boltSparkFrames: 0,
  lastDroppedTorch: null,
  lastDroppedAnni: null,
  lastDroppedReaperCharm: null,
  lastDroppedReaperRelic: null,

  initStage7() {
    // 注入高危词缀反制 Gambit 规则（若尚未存在）
    if (!Game.gambits.some(g => g.kind === 'anti_affix_ward')) {
      Game.gambits.splice(2, 0, {
        id: 'g_anti_affix',
        kind: 'anti_affix_ward',
        enabled: true,
        threshold: 72,
        label: '遭遇【信念/狂热/红门魔神】且生命 < 阈值% → 净化诅咒并激活5秒奥术减伤护体 (+25%物免/+35%抗)'
      });
    }
  },

  // 严格执行难度分级免疫上限法则：普通 0 免疫 (<=75%) · 噩梦至多单免疫 (第2系封顶85%) · 地狱至多双免疫 (第3系封顶95%)
  applyDualImmunityCap(resProfile, addMap, diffIdOpt = null) {
    const dId = diffIdOpt || getActiveDifficultySpec().id;
    const maxImm = dId === 'normal' ? 0 : (dId === 'nightmare' ? 1 : 2);
    const capVal = dId === 'normal' ? 75 : (dId === 'nightmare' ? 85 : 95);
    let cappedExtra = false;
    for (const k of ['phys', 'light', 'fire', 'cold']) {
      const add = addMap[k] || 0;
      if (add <= 0) continue;
      const immCnt = ['phys', 'light', 'fire', 'cold'].filter(x => resProfile[x] >= 100).length;
      if (resProfile[k] >= 100) {
        if (immCnt > maxImm) {
          resProfile[k] = capVal;
          cappedExtra = true;
        } else {
          resProfile[k] += add;
        }
      } else if (resProfile[k] + add >= 100) {
        if (immCnt >= maxImm) {
          resProfile[k] = Math.min(capVal, Math.max(resProfile[k], capVal));
          cappedExtra = true;
        } else {
          resProfile[k] += add;
        }
      } else {
        resProfile[k] += add;
      }
    }
    return cappedExtra;
  },

  decorateSpawnedElite(elite, node) {
    const diffId = getActiveDifficultySpec().id;
    const mLvl = Number(node?.lvl || 5);
    const hellOath = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? ChronicleRuntime.getActiveHellTormentSpec()
      : { affixCount: 3, speedBonus: 1.0 };
    const targetAffixCnt = diffId === 'normal' ? 1 : (diffId === 'nightmare' ? 2 : (hellOath.affixCount || 3));
    const pool = Object.keys(this.AFFIX_DEFS).filter(id => !(id === 'conviction_aura' && diffId === 'normal' && mLvl < 28));
    const picked = [];
    let hasAura = false;
    while (picked.length < targetAffixCnt && pool.length > 0) {
      const idx = randInt(0, pool.length - 1);
      const id = pool.splice(idx, 1)[0];
      const isAura = (id === 'fanaticism_aura' || id === 'conviction_aura');
      if (isAura && hasAura) continue;
      if (isAura) hasAura = true;
      picked.push(id);
    }

    const resProfile = {
      phys: elite.resProfile?.phys ?? elite.physRes ?? 35,
      light: elite.resProfile?.light ?? elite.rawLightRes ?? (diffId === 'hell' ? 105 : 75),
      fire: elite.resProfile?.fire ?? (node.lvl >= 88 ? 105 : 65),
      cold: elite.resProfile?.cold ?? 60,
      magic: elite.resProfile?.magic ?? 30
    };
    let cappedThird = false;
    let speedMult = 1.0;
    let physMult = 1.0;

    for (const id of picked) {
      const d = this.AFFIX_DEFS[id];
      if (this.applyDualImmunityCap(resProfile, d.res, diffId)) cappedThird = true;
      speedMult *= d.speed;
      physMult *= d.physMult;
    }

    elite.affixIds = picked;
    elite.resProfile = resProfile;
    elite.rawLightRes = resProfile.light;
    elite.physRes = Math.min(95, resProfile.phys);
    elite.totalF = Math.max(7, Math.round(elite.totalF / (speedMult * (hellOath.speedBonus || 1.0))));
    elite.atkDmg = [Math.round(elite.atkDmg[0] * physMult), Math.round(elite.atkDmg[1] * physMult)];
    elite.dualCapTriggered = cappedThird;
    elite.convictionStrip = picked.includes('conviction_aura') ? (diffId === 'hell' ? 80 : (diffId === 'nightmare' ? 50 : 25)) : 0;
    elite.auraHex = picked.includes('conviction_aura') ? '#22c55e' : (picked.includes('fanaticism_aura') ? '#f97316' : null);

    const set = new Set(picked);
    if (set.has('conviction_aura') && set.has('lightning_enchanted')) {
      elite.comboWarn = '极危·信念电鬼';
    } else if (set.has('fanaticism_aura') && set.has('cursed')) {
      elite.comboWarn = '极危·狂热诅咒';
    } else if (set.has('fanaticism_aura') && set.has('extra_fast')) {
      elite.comboWarn = '极危·极速狂热';
    }
  },

  getActiveEnemyConvictionStrip() {
    if (!Game.combat || !Game.combat.enemies) return 0;
    let maxStrip = 0;
    for (const e of Game.combat.enemies) {
      if (e.hp > 0 && (e.convictionStrip || 0) > maxStrip) {
        maxStrip = e.convictionStrip;
      }
    }
    return maxStrip;
  },

  hasHighThreatAffixOnField() {
    const hasCurseOrDot = (typeof MonsterEcologyRuntime !== 'undefined') && MonsterEcologyRuntime.hasAnyCurseOrDot('hero');
    return hasCurseOrDot || Game.combat.enemies.some(e => e.hp > 0 && (
      e.isUber || e.convictionStrip > 0 || (e.affixIds && (e.affixIds.includes('fanaticism_aura') || e.affixIds.includes('cursed')))
    )) || this.heroAmplifyTicks > 0;
  },

  activateArcaneWard(_c) {
    this.arcaneWardTicks = 25 * 5; // 持续5秒（药水恢复统一由 self_heal 濒危饮药规则独立按血线管控，杜绝护体期间重复吞药）
    this.heroAmplifyTicks = 0;
    if (typeof MonsterEcologyRuntime !== 'undefined') MonsterEcologyRuntime.cleanseTarget('hero', 'arcane_ward');
    pushLog('Gambit【高危词缀与诅咒反制】触发：净化全部敌方诅咒/持续DoT并开启 5 秒奥术净咒护体 (+25%物免 / +35%抗性补偿)！', 'text-emerald-300 font-bold');
  },

  applyHeroStatusModifiers(st) {
    if (this.arcaneWardTicks > 0) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 25;
      st.lightning_resist = (st.lightning_resist || 0) + 35;
      st.fire_resist = (st.fire_resist || 0) + 35;
      st.cold_resist = (st.cold_resist || 0) + 35;
      st.poison_resist = (st.poison_resist || 0) + 35;
    }
  },

  stepTickHooks(c, heroStats, mercStats) {
    if (this.heroAmplifyTicks > 0) this.heroAmplifyTicks -= 1;
    if (this.arcaneWardTicks > 0) this.arcaneWardTicks -= 1;

    for (const e of c.enemies) {
      if (e.hp <= 0) continue;
      // 红门魔神高频自然回血 vs 撕裂伤口（Open Wounds）断回血机制
      const hasOpenWounds = (e.openWoundsTicks || 0) > 0;
      if (hasOpenWounds) {
        e.openWoundsTicks -= 1;
        e._owActiveTick = c.tick;
        if (e.regenPerTick > 0) {
          e.hp = Math.max(1, e.hp - 26);
        }
      } else if (e.regenPerTick > 0) {
        e.hp = Math.min(e.maxHp, e.hp + e.regenPerTick);
      }
      // 传送闪烁词缀：残血 < 45% 且未受米山神圣冰冻压制时偶发回血闪烁
      if (e.affixIds && e.affixIds.includes('teleportation') && (e.hp / e.maxHp) < 0.45 && c.tick % 75 === 0) {
        if (mercStats.aura !== 'holy_freeze' || c.merc.hp <= 0) {
          const heal = Math.floor(e.maxHp * 0.05);
          e.hp = Math.min(e.maxHp, e.hp + heal);
          StageBridge.pops.push({ text: '闪烁回血', x: 7.8, lane: 1, color: '#818cf8', ttl: 24 });
        }
      }
    }
  },

  onEnemyDamaged(enemy, dealtDmg, heroStats) {
    // 命中红门魔神刷新【撕裂伤口/高频奥术灼烧】75帧（3秒），抑制魔神每帧自愈！
    if (enemy.regenPerTick > 0 && !enemy.isWt3Pinnacle) {
      enemy.openWoundsTicks = 75;
    }
    // v68 绝望深渊III巅峰首领【堕天死神·马萨伊尔】50% 血量二阶段觉醒：夺魂黑雾爆发 + 攻速狂暴（13帧→10帧）+ 一次性夺魂骨盾！
    if (enemy.bossId === 'wt3_pinnacle_malthael' && !enemy._reaperPhase2Triggered && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.50) {
      enemy._reaperPhase2Triggered = true;
      const shroudAdd = Math.round(enemy.maxHp * 0.16);
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + shroudAdd);
      enemy.totalF = Math.max(9, (enemy.totalF || 13) - 3);
      enemy.lowerResistTicks = 0;
      enemy.name = '堕天死神·马萨伊尔 [★二阶段·终焉夺魂之雾 · -145%抗]';
      if (typeof StageBridge !== 'undefined') {
        StageBridge.breakFlashFrames = 22;
        if (typeof StageBridge.triggerImpactShake === 'function') StageBridge.triggerImpactShake(5, 3.2);
        StageBridge.pops.push({ text: '💀死神二阶段·夺魂终焉!', x: enemy.x || 7.6, lane: 1, color: '#67e8f9', ttl: 32 });
      }
      SoundFx.corruptSlam(false);
      pushLog('💀【绝望巅峰二阶段觉醒】马萨伊尔张开双翼释放终焉夺魂黑雾，凝聚 16% 灵魂障壁并进入极速镰斩姿态！', 'text-cyan-300 font-bold');
    }
    // 闪电强化（LE）受击放射充能弹反伤（夜帷刺客刺客的 5 座哨卫属于独立召唤物，本体零反伤！）
    const curPri = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot()?.primaryMastery : null;
    if (curPri !== 'shadow_assassin' && (enemy.electricThorns || (enemy.affixIds && enemy.affixIds.includes('lightning_enchanted'))) && Math.random() < 0.28) {
      this.boltSparkFrames = 10;
      const resFactor = Math.max(0.25, 1 - (heroStats.lightning_resist || 0) / 100);
      const boltDmg = Math.max(4, Math.round(46 * resFactor));
      if (Game.combat.merc.hp > 0) {
        Game.combat.merc.hp = Math.max(1, Game.combat.merc.hp - boltDmg);
      } else {
        Game.combat.hero.hp = Math.max(1, Game.combat.hero.hp - boltDmg);
      }
    }
  },

  modifyEnemyOutgoingHit(enemy, rawDmg, targetKind, heroStats = null, mercStats = null) {
    const aff = enemy.affixIds || [];
    // v87 修复：特别诅咒统一走 MonsterEcologyRuntime.inflictCurse 单诅咒互斥与净咒护体/影散偏斜管线，不再绕过驱散独立叠层！
    if ((targetKind === 'hero' || targetKind === 'merc') && aff.includes('cursed') && Math.random() < 0.42) {
      if (typeof MonsterEcologyRuntime !== 'undefined') {
        MonsterEcologyRuntime.inflictCurse(enemy, targetKind, 'amplify', heroStats, mercStats);
      }
    }
    // 法力燃烧（荆棘苦修者 0 蓝怒气流免疫燃蓝！）
    const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot() : null;
    if (targetKind === 'hero' && (aff.includes('mana_burn') || enemy.bossId === 'uber_baal')) {
      if (!sl || sl.primaryMastery !== 'zealot_penitent') {
        const burned = Math.floor(Game.combat.hero.mana * 0.24);
        Game.combat.hero.mana = Math.max(0, Game.combat.hero.mana - burned);
      }
    }
    return rawDmg;
  },

  onEnemyKilled(enemy, node) {
    // 1. 仅限【地狱难度 Hell】常规远征精英/首领掉落红门三把钥匙 + 累积地表魔君世界事件进度（保护普通/噩梦开荒不被 Lv.99 地表魔君乱入秒杀！）
    const diffAllowUbers = getActiveDifficultySpec().allowUberKeys;
    if (diffAllowUbers && !enemy.isUber && (enemy.isElite || enemy.isBoss)) {
      const depth = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
        ? ChronicleRuntime.getCurrentDagNode().depth : 1;
      const isKeyWardenWp = Boolean(node && ['wp_a1_countess', 'wp_a2_arcane', 'wp_a5_nihlathak'].includes(node.nodeId));
      // v68 校准红门钥匙掉率：常规散刷低概率惊喜（精英1.8%/首领7.5%），三大钥匙守卫路点享 ×2.8 定点追猎收益！
      const keyDropProb = Math.min(0.24, (enemy.isBoss ? 0.075 : 0.018) * (isKeyWardenWp ? 2.8 : 1.0));
      if (Math.random() < keyDropProb) {
        let keyType = 'terror';
        let keyLabel = '恐惧之钥 (女伯爵印记)';
        if (node && node.nodeId === 'wp_a5_nihlathak') { keyType = 'destruction'; keyLabel = '毁灭之钥 (尼拉塞克印记)'; }
        else if (node && node.nodeId === 'wp_a2_arcane') { keyType = 'hate'; keyLabel = '憎恨之钥 (召唤者印记)'; }
        else if (depth >= 11) { keyType = 'destruction'; keyLabel = '毁灭之钥 (尼拉塞克印记)'; }
        else if (depth >= 6) { keyType = 'hate'; keyLabel = '憎恨之钥 (召唤者印记)'; }
        this.keys[keyType] += 1;
        SoundFx.runeDrop();
        pushLog(`红门信物掉落：斩获【${keyLabel} ×1】（集齐三钥可在【祭坛 · 终局秘境】开启次级红门）！`, 'text-rose-300 font-bold');
      }
      // v68 地狱绝望深渊 III (WT3) 专属信物【绝望死神印记】掉落：WT3 D15巴尔必掉，WT3其他幕首领 42%，WT3四词缀双精英 3.2%
      const activeTormentNow = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
        ? ChronicleRuntime.getActiveHellTormentSpec()
        : null;
      if (activeTormentNow && activeTormentNow.tier === 3 && !this.activeSpecialEncounter) {
        const isBaalKill = Boolean(enemy.isBoss && ((enemy.actBossId === 5) || (node && (node.act === 5 && node.type === 'boss')) || depth >= 15));
        const sigilProb = isBaalKill ? 1.0 : (enemy.isBoss ? 0.42 : 0.032);
        if (Math.random() < sigilProb) {
          this.despairSigils = (this.despairSigils || 0) + 1;
          SoundFx.runeDrop(24);
          pushLog(`💀【绝望深渊 III 信物】斩获【绝望死神印记 ×1】（当前持有 ${this.despairSigils} 枚 · 可开启巅峰死神马萨伊尔挑战）！`, 'text-cyan-300 font-bold');
        }
      }
      // v69 彻底根除挂机自动刷出地表魔君与毁灭小护身符泛滥：
      // 1) 仅地狱 mLvl>=85 精英/首领极低速积累裂隙共鸣（+0.006%/精英、+0.045%/首领，约16小时地狱挂机满一次，已持有毁灭时再×0.25）；
      // 2) 共鸣满 100% 严禁在挂机中自动乱入刷出地表魔君！必须由玩家在【工坊→终局红门】主动献祭仪式或售出【乔丹之石】召唤！
      if (!this.activeSpecialEncounter && (enemy.lvl || 75) >= 85 && this.worldEventPct < 100) {
        const ownsAnniAlready = (this.dcloneSlain || 0) > 0 || (
          typeof Stage6Runtime !== 'undefined' && typeof Stage6Runtime.ownsAnyAnnihilus === 'function'
            ? Stage6Runtime.ownsAnyAnnihilus()
            : false
        );
        const rawGain = (enemy.isBoss ? 0.045 : 0.006) * (ownsAnniAlready ? 0.25 : 1.0);
        const prevPct = this.worldEventPct;
        this.worldEventPct = Math.min(100, Math.round((this.worldEventPct + rawGain) * 1000) / 1000);
        if (this.worldEventPct >= 100 && prevPct < 100) {
          pushLog('🔥【乔丹裂隙共鸣已满 100%】不会打断当前挂机！可随时前往【祭坛 → 终局秘境】投入 5 枚世界石碎片举行地表魔君召唤仪式！', 'text-purple-300 font-bold');
          showToast('乔丹裂隙共鸣满 100%！可在工坊终局红门页手动开启地表魔君仪式', 'gold');
        }
      }
    }

    // 2. 次级红门魔神器官掉落
    if (enemy.dropsOrgan) {
      const names = { horn: '恐惧魔君之角', eye: '巴尔之眼', brain: '墨菲斯托之脑' };
      this.organs[enemy.dropsOrgan] += 1;
      this.activeSpecialEncounter = null;
      SoundFx.uniqueDrop();
      pushLog(`次级红门讨伐大捷！摘取魔神器官【${names[enemy.dropsOrgan]} ×1】！`, 'q-unique font-bold');
      showToast(`成功夺取魔神器官：【${names[enemy.dropsOrgan]}】！`, 'gold');
    }

    // 3. 地表裂隙魔君破坏神结算：首杀或献祭真【乔丹之石】100%必掉毁灭小符；常规碎片/共鸣复刷为 28% 稀有掉率（未出毁灭时奖励永恒余烬+2）
    if (enemy.bossId === 'uber_diablo_clone') {
      const isFirstOrSoj = (this.dcloneSlain || 0) === 0 || Boolean(this._dcloneGuaranteedAnni);
      this.dcloneSlain += 1;
      this._dcloneGuaranteedAnni = false;
      this.activeSpecialEncounter = null;
      if (isFirstOrSoj || Math.random() < 0.28) {
        this.awardRolledAnnihilus();
      } else {
        Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + 2;
        SoundFx.uniqueDrop();
        pushLog('【地表裂隙魔君伏诛】本次裂隙投影未凝结出毁灭小护身符（复刷掉率 28%，献祭乔丹之石为 100%），额外斩获【永恒余烬 ×2】！', 'text-purple-300 font-bold');
        showToast('击败地表裂隙魔君！获得【永恒余烬 ×2】（复刷毁灭掉率 28%）', 'info');
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        renderAll();
      }
    }

    // 4. 混沌崔斯特瑞姆三魔神全部阵亡时必掉 1×2 地狱火炬 (Hellfire Torch)
    if (this.activeSpecialEncounter && this.activeSpecialEncounter.kind === 'uber_tristram') {
      const remainingUbers = Game.combat.enemies.filter(x => x.hp > 0 && x.uid !== enemy.uid);
      if (remainingUbers.length === 0) {
        this.ubersSlain += 1;
        this.activeSpecialEncounter = null;
        this.awardRolledHellfireTorch();
      }
    }

    // 4B. v68 地狱绝望深渊 III (WT3) 专属巅峰首领【堕天死神·马萨伊尔】讨伐胜利：必掉 1×1 限定【夺魂圣匣】+ 1 件 WT3 绝望限定暗金圣物 (保底 2~3 LP)！
    if (this.activeSpecialEncounter && this.activeSpecialEncounter.kind === 'wt3_pinnacle') {
      const remainingReapers = Game.combat.enemies.filter(x => x.hp > 0 && x.uid !== enemy.uid);
      if (remainingReapers.length === 0) {
        this.pinnacleSlain = (this.pinnacleSlain || 0) + 1;
        this.activeSpecialEncounter = null;
        this.awardWt3PinnacleSpoils();
      }
    }

    // 5. 地狱难度五大章节守关魔王真实掉落四色精华（安姐扭曲 / 督瑞尔·墨菲充能 / 暗黑燃烧 / 巴尔腐败 → 方块熔铸【赦免徽章】无限洗点！）
    const curDiff = getActiveDifficultySpec();
    if (curDiff.id === 'hell' && enemy.isBoss && !enemy.isUber && !enemy.isCow) {
      const actId = enemy.actBossId || (node && node.act) || 5;
      const essDropProb = enemy.isTerrorized ? 1.0 : 0.72;
      if (Math.random() < essDropProb) {
        const essMap = {
          1: ['twisted', '扭曲精华 (安达利尔·蓝)'],
          2: ['charged', '充能精华 (督瑞尔·黄)'],
          3: ['charged', '充能精华 (墨菲斯托·黄)'],
          4: ['burning', '燃烧精华 (恐惧魔君·红)'],
          5: ['festering', '腐败精华 (巴尔·绿)']
        };
        const [eKey, eName] = essMap[actId] || essMap[5];
        this.essences[eKey] = (this.essences[eKey] || 0) + 1;
        SoundFx.runeDrop(20);
        pushLog(`✦【地狱魔王精华】讨伐首领掉落【${eName} ×1】（集齐四色精华可在【祭坛 · 终局秘境】熔铸【赦免徽章】洗点）！`, 'text-amber-300 font-bold');
      }
    }

    // 6. 秘密奶牛关【牛魔王 The Cow King】终极波击杀奖励对应难度多孔符文底材（仅地狱难度额外有 35% 概率掉落变量宝珠！）
    if (enemy.isCowKing) {
      this.cowsCleared = (this.cowsCleared || 0) + 1;
      const cowBasePool = curDiff.id === 'hell'
        ? ['archon_plate', 'monarch', 'giant_thresher', 'grand_matron_bow', 'phase_blade', 'sacred_armor']
        : (curDiff.id === 'nightmare'
          ? ['serpentskin', 'round_shield', 'dimensional_blade', 'razor_bow', 'bec_de_corbin_merc']
          : ['crystal_sword', 'flail', 'kite_shield', 'quilted_armor', 'hunter_bow']);
      const bPick = cowBasePool[randInt(0, cowBasePool.length - 1)];
      const maxS = BASES[bPick].maxSoc || 4;
      const socRoll = bPick === 'archon_plate' ? (Math.random() < 0.55 ? 3 : 4) : (bPick === 'phase_blade' ? 5 : Math.min(4, maxS));
      const cowBase = createSocketedBase(bPick, socRoll, 'superior', Boolean(BASES[bPick].canEth && bPick === 'giant_thresher'));
      cowBase.displayName = `牛魔王御赐·${cowBase.displayName} [${socRoll}孔]`;
      Game.stash.unshift(cowBase);
      let jwlBonusNote = '';
      if (curDiff.id === 'hell' && Math.random() < 0.12) {
        const stdFacets = HORADRIC_JEWELS.filter(j => j.tier !== 'keystone');
        const rolledCowJwl = Math.random() < 0.80
          ? rollProceduralRareJewel()
          : rollVariableHoradricJewel(stdFacets[randInt(0, stdFacets.length - 1)]);
        addCustomJewelToVault(rolledCowJwl);
        jwlBonusNote = ` 与【${rolledCowJwl.name}】`;
      }
      if (typeof StageBridge !== 'undefined') {
        StageBridge.spawnLootBeam({ tier: 'unique', label: cowBase.displayName, subTag: '牛魔王满品底材', itemUid: cowBase.uid });
      }
      SoundFx.uniqueDrop();
      pushLog(`🐄【哞哞牧场凯旋】牛魔王伏诛！额外奖励精品底材【${cowBase.displayName}】(已直存入库)${jwlBonusNote}！`, 'q-unique font-bold');
      showToast(`击败牛魔王！获得【${cowBase.displayName}】${jwlBonusNote}！`, 'gold');
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    }
  },

  canOpenSecretCowLevel() {
    const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
    if (!sl || sl.isFallenHardcore) return false;
    const diff = ensureSlotDifficultyFields(sl);
    const isPure = (sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer';
    // 纯净开荒域严格要求先通关当前难度 D15 巴尔；终局沙盒 Lv.85+ 默认已解锁牧场体验
    return (sl.clearedDifficulties || []).includes(diff.id) || (!isPure && (sl.level || 85) >= 85);
  },

  spawnCowWave(isFinalKingWave = false) {
    const diffSpec = getActiveDifficultySpec();
    const pp = Math.max(1, Game.playersCount || 1);
    const ppHpMult = 1 + (pp - 1) * 0.50;
    const ppDmgMult = 1 + (pp - 1) * 0.0625;
    const cowLvl = diffSpec.id === 'hell' ? 88 : (diffSpec.id === 'nightmare' ? 64 : 32);
    const cowHp = Math.max(950, Math.round(42000 * diffSpec.hpMult * ppHpMult));
    const cowDmg = [Math.max(14, Math.round(125 * diffSpec.dmgMult * ppDmgMult)), Math.max(25, Math.round(215 * diffSpec.dmgMult * ppDmgMult))];
    const list = [];
    if (isFinalKingWave) {
      const kingHp = Math.round(cowHp * 3.4);
      list.push({
        uid: uid('cow_king'),
        name: `🐄 牛魔王 · The Cow King [闪电强化 · ${diffSpec.name}${pp}PP]`,
        isBoss: true, isElite: true, isCow: true, isCowKing: true,
        atkElem: 'light',
        affixIds: ['lightning_enchanted', 'extra_fast'],
        lvl: cowLvl + 3,
        hp: kingHp, maxHp: kingHp,
        rawLightRes: diffSpec.id === 'hell' ? 115 : 75,
        physRes: diffSpec.id === 'hell' ? 35 : 15,
        resProfile: { phys: diffSpec.id === 'hell' ? 35 : 15, light: diffSpec.id === 'hell' ? 115 : 75, fire: 45, cold: 45, magic: 25 },
        atkDmg: [Math.round(cowDmg[0] * 1.45), Math.round(cowDmg[1] * 1.45)],
        elapsed: 0, totalF: 14, lowerResistTicks: 0,
        auraHex: '#facc15', comboWarn: '哞哞霸主·闪电强化'
      });
    }
    const herdCount = isFinalKingWave ? 4 : 6; // 双倍怪群密度！
    for (let i = 0; i < herdCount; i++) {
      list.push({
        uid: uid('cow'),
        name: `🐄 地狱长戟狂牛 #${i + 1} (哞~)`,
        isBoss: false, isElite: i === 0 && !isFinalKingWave, isCow: true,
        atkElem: 'phys',
        lvl: cowLvl,
        hp: i === 0 && !isFinalKingWave ? Math.round(cowHp * 1.45) : cowHp,
        maxHp: i === 0 && !isFinalKingWave ? Math.round(cowHp * 1.45) : cowHp,
        rawLightRes: diffSpec.id === 'hell' ? 50 : 25,
        physRes: diffSpec.id === 'hell' ? 35 : 10,
        resProfile: { phys: diffSpec.id === 'hell' ? 35 : 10, light: 50, fire: 50, cold: 50, magic: 33 },
        atkDmg: cowDmg,
        elapsed: randInt(0, 4), totalF: 17, lowerResistTicks: 0
      });
    }
    Game.combat.enemies = list;
  },

  openSecretCowLevel() {
    if (!this.canOpenSecretCowLevel()) {
      const diff = getActiveDifficultySpec();
      showToast(`尚未解锁【${diff.name}·秘密奶牛关】！请先击败当前难度 D15 毁灭之王·巴尔夺取通关资格`, 'warn');
      return false;
    }
    const costGold = 15000;
    if ((Game.drawer.materials.gold || 0) < costGold) {
      showToast(`开启秘密奶牛关需 ${costGold.toLocaleString()} 金币购置【维特之脚 + 回城之书】（当前金币不足）`, 'warn');
      return false;
    }
    Game.drawer.materials.gold -= costGold;
    this.activeSpecialEncounter = { kind: 'secret_cow_level', title: '🐄 秘密奶牛关 (Moo Moo Farm · 5波高密寻材牧场)', wavesLeft: 4 };
    this.spawnCowWave(false);
    if (typeof StageBridge !== 'undefined') StageBridge.portalFrames = 36;
    SoundFx.portalWhoosh();
    if (typeof StageBridge !== 'undefined' && StageBridge.playNarrativeScroll) StageBridge.playNarrativeScroll('隐藏牧场 · 秘密奶牛关', '维特之脚与回城古卷化作绯红漩涡，远处传来震耳欲聋的“哞——”声与长戟破风声……');
    pushLog('🐄【红色传送门开启】维特之脚 + 回城之书在方块中共鸣！已踏入【秘密奶牛关 (第 1/5 波 · 6头高密狂牛)】（多孔底材/符文/宝珠爆率翻倍）！', 'text-red-300 font-bold');
    showToast('🐄 秘密奶牛关已开启（共5波，末波迎战牛魔王）！', 'gold');
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    switchMainTab('battle');
    renderAll();
    return true;
  },

  cubeTokenOfAbsolution() {
    const es = this.essences || { twisted: 0, charged: 0, burning: 0, festering: 0 };
    if ((es.twisted || 0) < 1 || (es.charged || 0) < 1 || (es.burning || 0) < 1 || (es.festering || 0) < 1) {
      showToast('四色精华不足：需集齐地狱【扭曲(安姐) + 充能(墨菲) + 燃烧(恐惧) + 腐败(巴尔)】精华各 1 枚！', 'warn');
      return false;
    }
    this.essences.twisted -= 1;
    this.essences.charged -= 1;
    this.essences.burning -= 1;
    this.essences.festering -= 1;
    this.absolutionTokens = (this.absolutionTokens || 0) + 1;
    SoundFx.cubeTransmute();
    pushLog(`✦【赫拉迪姆方块共鸣】四魔王精华熔铸为【赦免徽章 ×1】（当前持有 ${this.absolutionTokens} 枚，可在角色加点页无限重塑属性与技能）！`, 'q-unique font-bold');
    showToast(`成功熔铸【赦免徽章 ×1】（持有: ${this.absolutionTokens} 枚）！`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
    return true;
  },

  tryMaintainOrCompleteSpecialEncounter() {
    if (!this.activeSpecialEncounter) return false;
    if (this.activeSpecialEncounter.kind === 'secret_cow_level' && (this.activeSpecialEncounter.wavesLeft || 0) > 0) {
      this.activeSpecialEncounter.wavesLeft -= 1;
      const isKing = this.activeSpecialEncounter.wavesLeft === 0;
      const waveNo = 5 - this.activeSpecialEncounter.wavesLeft;
      this.spawnCowWave(isKing);
      pushLog(`🐄 秘密奶牛关推进至【第 ${waveNo}/5 波】${isKing ? '—— 牧场霸主【牛魔王】率亲卫现身！' : '（哞~ 哞~ 高密牛群涌来）'}`, isKing ? 'text-amber-300 font-bold' : 'text-stone-300');
      return true;
    }
    // 若特殊红门或5波奶牛关已全灭，回归正常远征刷怪
    this.activeSpecialEncounter = null;
    return false;
  },

  openNextMiniUberPortal() {
    if (this.keys.terror < 1 || this.keys.hate < 1 || this.keys.destruction < 1) {
      showToast('钥匙不足：开启次级红门需【恐惧之钥 ×1 + 憎恨之钥 ×1 + 毁灭之钥 ×1】', 'error');
      return;
    }
    this.keys.terror -= 1;
    this.keys.hate -= 1;
    this.keys.destruction -= 1;

    const all = [
      { id: 'matrons_den', zone: '主母之巢 (次级红门)', name: '痛苦主母·莉莉丝 [剧毒新星]', atkElem: 'poison', resProfile: { phys: 40, light: 75, fire: 75, cold: 75, magic: 110 }, hp: 210000, lightRes: 75, physRes: 40, organ: 'horn', dmg: [235, 390] },
      { id: 'forgotten_sands', zone: '遗忘沙丘 (次级红门)', name: '痛苦之王·超级都瑞尔 [神圣冰冻]', atkElem: 'cold', affixIds: ['holy_freeze'], resProfile: { phys: 50, light: 75, fire: 75, cold: 115, magic: 75 }, hp: 230000, lightRes: 75, physRes: 50, organ: 'eye', dmg: [230, 380] },
      { id: 'furnace_of_pain', zone: '痛苦熔炉 (次级红门)', name: '堕落天使·超级衣卒尔 [霜雷冰刃]', atkElem: 'cold', resProfile: { phys: 35, light: 85, fire: 75, cold: 115, magic: 60 }, hp: 220000, lightRes: 85, physRes: 35, organ: 'brain', dmg: [220, 370] }
    ];
    if (this.openedMiniPortals.length >= 3) this.openedMiniPortals = [];
    const candidates = all.filter(p => !this.openedMiniPortals.includes(p.id));
    const picked = candidates[randInt(0, candidates.length - 1)];
    this.openedMiniPortals.push(picked.id);

    this.activeSpecialEncounter = { kind: 'mini_uber', title: picked.zone };
    Game.combat.enemies = [{
      uid: uid('uber'),
      bossId: picked.id,
      name: picked.name,
      atkElem: picked.atkElem,
      affixIds: picked.affixIds || [],
      resProfile: picked.resProfile,
      isBoss: true,
      isElite: true,
      isUber: true,
      lvl: 110,
      hp: picked.hp,
      maxHp: picked.hp,
      rawLightRes: picked.lightRes,
      physRes: picked.physRes,
      regenPerTick: 65,
      openWoundsTicks: 0,
      dropsOrgan: picked.organ,
      atkDmg: picked.dmg,
      elapsed: 0,
      totalF: 14,
      lowerResistTicks: 0,
      auraHex: '#dc2626'
    }];
    SoundFx.corruptSlam(false);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    pushLog(`赫拉迪姆方块撕裂绯红裂隙：【${picked.zone}】已开启，迎战 Lv.110【${picked.name}】！`, 'text-rose-400 font-bold');
    showToast(`次级红门【${picked.zone}】已开启！已切回战场迎战魔神`, 'gold');
    switchMainTab('battle');
  },

  openUberTristramPortal() {
    if (this.organs.horn < 1 || this.organs.eye < 1 || this.organs.brain < 1) {
      showToast('魔神器官不足：需集齐【恐惧之角 + 巴尔之眼 + 墨菲斯托之脑】各 1 件！', 'error');
      return;
    }
    this.organs.horn -= 1;
    this.organs.eye -= 1;
    this.organs.brain -= 1;
    this.openedMiniPortals = [];

    this.activeSpecialEncounter = { kind: 'uber_tristram', title: '混沌崔斯特瑞姆 (红门三魔神终局)' };
    Game.combat.enemies = [
      {
        uid: uid('uber_meph'),
        bossId: 'uber_mephisto',
        name: '超级墨菲斯托 [Lv.20信念 · 剥离-125%抗 · 充能闪电]',
        atkElem: 'light',
        resProfile: { phys: 25, light: 110, fire: 75, cold: 75, magic: 75 },
        isBoss: true, isElite: true, isUber: true, lvl: 110,
        hp: 260000, maxHp: 260000, rawLightRes: 110, physRes: 25,
        convictionStrip: 125, regenPerTick: 90, openWoundsTicks: 0,
        atkDmg: [265, 430], elapsed: 0, totalF: 14, lowerResistTicks: 0,
        auraHex: '#22c55e', comboWarn: 'Lv.20信念审判(-125%火冰电抗)'
      },
      {
        uid: uid('uber_baal'),
        bossId: 'uber_baal',
        name: '超级巴尔 [极寒冰楔 · 燃蓝吐息]',
        atkElem: 'cold',
        resProfile: { phys: 50, light: 75, fire: 75, cold: 110, magic: 65 },
        isBoss: true, isElite: true, isUber: true, lvl: 110,
        hp: 280000, maxHp: 280000, rawLightRes: 75, physRes: 50,
        convictionStrip: 0, regenPerTick: 95, openWoundsTicks: 0,
        atkDmg: [250, 415], elapsed: 0, totalF: 16, lowerResistTicks: 0,
        auraHex: '#38bdf8'
      },
      {
        uid: uid('uber_diablo'),
        bossId: 'uber_diablo_pandemonium',
        name: '混沌裂隙恐惧魔君 [深渊烈焰红电]',
        atkElem: 'fire',
        resProfile: { phys: 50, light: 75, fire: 110, cold: 75, magic: 65 },
        isBoss: true, isElite: true, isUber: true, lvl: 110,
        hp: 310000, maxHp: 310000, rawLightRes: 75, physRes: 50,
        convictionStrip: 0, regenPerTick: 105, openWoundsTicks: 0,
        atkDmg: [275, 445], elapsed: 0, totalF: 15, lowerResistTicks: 0,
        auraHex: '#ef4444'
      }
    ];
    StageBridge.breakFlashFrames = 26;
    SoundFx.corruptSlam(false);
    if (typeof StageBridge !== 'undefined' && StageBridge.playNarrativeScroll) StageBridge.playNarrativeScroll('终局红门 · 混沌崔斯特瑞姆', '三魔神器官在烈焰中熔合，焦黑的崔斯特瑞姆废墟上空降下审判雷暴！');
    pushLog('【终局红门开启】混沌崔斯特瑞姆降临！超级墨菲斯托 (Lv.20信念 -125%抗)、超级巴尔、裂隙魔君同屏现身！', 'text-rose-400 font-bold');
    showToast('混沌崔斯特瑞姆终极红门开启！击败三魔神必掉 1×2 地狱火炬！', 'gold');
    switchMainTab('battle');
  },

  triggerWorldEventDiabloClone(manualCost = false, fromSojSacrifice = false) {
    if (manualCost && !fromSojSacrifice) {
      if ((this.worldEventPct || 0) >= 100) {
        if ((Game.drawer.materials.worldstone_shard || 0) < 5) {
          showToast('裂隙共鸣虽已满 100%，仍需献祭 5 枚【世界之石碎片】作为降临锚点！', 'error');
          return;
        }
        Game.drawer.materials.worldstone_shard -= 5;
      } else {
        if ((Game.drawer.materials.worldstone_shard || 0) < 16 || (Game.drawer.materials.eternal_ember || 0) < 3) {
          showToast('共鸣未满 100% 时强行召唤需献祭 16 枚【世界之石碎片】+ 3 枚【永恒余烬】（或直接售出 1 枚乔丹之石）！', 'error');
          return;
        }
        Game.drawer.materials.worldstone_shard -= 16;
        Game.drawer.materials.eternal_ember -= 3;
      }
    }
    this._dcloneGuaranteedAnni = Boolean(fromSojSacrifice);
    this.worldEventPct = 0;
    this.activeSpecialEncounter = { kind: 'world_dclone', title: '世界事件 · 地表裂隙魔君降临' };
    Game.combat.enemies = [{
      uid: uid('dclone'),
      bossId: 'uber_diablo_clone',
      name: '地表裂隙恐惧魔君 (World Event · 四抗95%)',
      atkElem: 'fire',
      resProfile: { phys: 50, light: 95, fire: 95, cold: 95, magic: 50 },
      isBoss: true, isElite: true, isUber: true, lvl: 110,
      hp: 275000, maxHp: 275000, rawLightRes: 95, physRes: 50,
      convictionStrip: 0, regenPerTick: 85, openWoundsTicks: 0,
      atkDmg: [255, 425], elapsed: 0, totalF: 14, lowerResistTicks: 0,
      auraHex: '#a855f7', comboWarn: '世界事件·必掉毁灭小符'
    }];
    StageBridge.breakFlashFrames = 24;
    SoundFx.uniqueDrop();
    pushLog('【世界事件广播】大地震颤——“深渊恐惧魔君降临地表了！”', 'text-amber-300 font-bold');
    showToast('深渊恐惧魔君降临地表了！击败他必掉唯一 1×1【毁灭小护身符】！', 'gold');
    if (manualCost) switchMainTab('battle');
    else renderAll();
  },

  awardRolledHellfireTorch() {
    const mKeys = Object.keys(MASTERY_DEFS);
    const pickedKey = mKeys[randInt(0, mKeys.length - 1)];
    const mName = MASTERY_DEFS[pickedKey].name;
    const attr = randInt(12, 20);
    const res = randInt(12, 20);
    const is2020 = (attr === 20 && res === 20);
    const torch = {
      uid: uid('torch'),
      name: `地狱火炬 [${mName}+3 · ${attr}属/${res}抗${is2020 ? ' ★满变' : ''}]`,
      short: `火炬${attr}/${res}`,
      w: 1, h: 2,
      color: 'bg-orange-950/95 border-orange-400 text-orange-200',
      uniqueGroup: 'torch',
      stats: { skills: 3, torchMastery: pickedKey, allRes: res, life: attr * 3 },
      desc: `1×2 唯一红门大符：+3 ${mName}专精(副修+2)，+${attr} 全属性(+${attr * 3}生命)，+${res}% 全抗`
    };
    this.lastDroppedTorch = torch;
    Stage6Runtime.reserveCharms.unshift(torch);
    Game.drawer.materials.eternal_ember += 2;
    if (typeof SoundFx.t0GrailDrop === 'function') SoundFx.t0GrailDrop();
    else SoundFx.uniqueDrop();
    if (true) {
      getUiHooks().triggerT0DropCeremony({
        tier: 'unique',
        title: torch.name,
        subTag: is2020 ? '混沌崔斯特瑞姆 ★20/20 完美满变火炬' : '混沌崔斯特瑞姆 · 唯一红门圣物大符',
        itemUid: null
      });
    }
    if (typeof StageBridge !== 'undefined') {
      StageBridge.spawnLootBeam({ tier: 'unique', isT0: true, label: torch.name, subTag: is2020 ? '★20/20满变火炬' : '★T0红门火炬', itemUid: null });
    }
    pushLog(`【混沌崔斯特瑞姆通关】斩获唯一暗金大型护身符【${torch.name}】！已放入 10×4 备用护身符匣（点击即可原位以旧换新）！`, 'q-crafted font-bold');
    showToast(`红门三魔神讨伐成功！掉落【${torch.name}】！`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  awardRolledAnnihilus() {
    const attr = randInt(12, 20);
    const res = randInt(12, 20);
    const mf = randInt(5, 10);
    const isPerf = (attr === 20 && res === 20 && mf === 10);
    const anni = {
      uid: uid('anni'),
      name: `毁灭小符 [+1全技 · ${attr}/${res}/${mf}${isPerf ? ' ★满变' : ''}]`,
      short: `毁灭${attr}/${res}`,
      w: 1, h: 1,
      color: 'bg-purple-950/95 border-purple-400 text-purple-200',
      uniqueGroup: 'anni',
      stats: { allSkills: 1, allRes: res, life: attr * 2, mf },
      desc: `1×1 唯一地表魔君小符：+1 所有技能，+${attr} 全属性，+${res}% 全抗，+${mf}% MF`
    };
    this.lastDroppedAnni = anni;
    Stage6Runtime.reserveCharms.unshift(anni);
    if (typeof SoundFx.t0GrailDrop === 'function') SoundFx.t0GrailDrop();
    else SoundFx.uniqueDrop();
    if (true) {
      getUiHooks().triggerT0DropCeremony({
        tier: 'unique',
        title: anni.name,
        subTag: isPerf ? '地表裂隙魔君 ★20/20/10 完美满变毁灭' : '世界事件 · 唯一地表魔君圣物小符',
        itemUid: null
      });
    }
    if (typeof StageBridge !== 'undefined') {
      StageBridge.spawnLootBeam({ tier: 'unique', isT0: true, label: anni.name, subTag: isPerf ? '★20/20/10毁灭' : '★T0毁灭小符', itemUid: null });
    }
    pushLog(`【地表裂隙魔君讨伐成功】掉落唯一暗金小符【${anni.name}】！已存入 10×4 备用护身符匣！`, 'q-fused font-bold');
    showToast(`击败地表裂隙魔君！获得【${anni.name}】！`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  canOpenWt3PinnacleBoss() {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    const sl = hasCr ? ChronicleRuntime.getActiveSlot() : null;
    if (!sl || sl.isFallenHardcore) return { ok: false, reason: '无有效角色' };
    const diff = getActiveDifficultySpec();
    if (diff.id !== 'hell') return { ok: false, reason: '需先进入地狱难度' };
    const oath = hasCr ? ChronicleRuntime.getActiveHellTormentSpec(sl) : null;
    if (!oath || oath.tier < 3) return { ok: false, reason: '需切换至地狱【绝望深渊 III (WT3)】誓约' };
    const hasSigil = (this.despairSigils || 0) >= 1;
    const hasAltMat = (Game.drawer.materials.worldstone_shard || 0) >= 3 && (Game.drawer.materials.eternal_ember || 0) >= 1;
    if (!hasSigil && !hasAltMat) {
      return { ok: false, reason: '需 1 枚【绝望死神印记】（或 3 世界之石碎片 + 1 永恒余烬）' };
    }
    return { ok: true, useSigil: hasSigil };
  },

  openWt3PinnacleBoss() {
    const chk = this.canOpenWt3PinnacleBoss();
    if (!chk.ok) {
      showToast(`无法开启绝望巅峰圣殿：${chk.reason}`, 'warn');
      return false;
    }
    if (chk.useSigil) {
      this.despairSigils = Math.max(0, (this.despairSigils || 0) - 1);
    } else {
      Game.drawer.materials.worldstone_shard -= 3;
      Game.drawer.materials.eternal_ember -= 1;
    }

    this.activeSpecialEncounter = { kind: 'wt3_pinnacle', title: '混沌要塞王座 · 绝望深渊III巅峰死神' };
    Game.combat.enemies = [
      {
        uid: uid('wt3_malthael'),
        bossId: 'wt3_pinnacle_malthael',
        name: '堕天死神·马萨伊尔 [绝望III巅峰王 · 夺魂黑雾 -145%抗]',
        atkElem: 'cold',
        resProfile: { phys: 55, light: 95, fire: 95, cold: 115, magic: 80 },
        isBoss: true, isElite: true, isUber: true, isWt3Pinnacle: true, lvl: 115,
        hp: 460000, maxHp: 460000, rawLightRes: 95, physRes: 55,
        convictionStrip: 145, regenPerTick: 0, regenPctPerSec: 3.2, openWoundsTicks: 0,
        atkDmg: [305, 485], elapsed: 0, totalF: 13, lowerResistTicks: 0,
        affixIds: ['extra_strong', 'spectral_hit', 'cursed', 'mana_burn'],
        auraHex: '#22d3ee', comboWarn: '绝望III巅峰·50%血二阶段·3.2%/s灵魂虹吸(需断疗)'
      },
      {
        uid: uid('wt3_reaper_guard_1'),
        bossId: 'wt3_reaper_guard',
        name: '夺魂冥卫·右翼死神侍从 [狂热+幽灵一击]',
        atkElem: 'magic',
        resProfile: { phys: 45, light: 85, fire: 85, cold: 95, magic: 85 },
        isBoss: false, isElite: true, isUber: true, isWt3Pinnacle: true, lvl: 112,
        hp: 165000, maxHp: 165000, rawLightRes: 85, physRes: 45,
        convictionStrip: 0, regenPerTick: 0, regenPctPerSec: 2.2, openWoundsTicks: 0,
        atkDmg: [220, 355], elapsed: 0, totalF: 15, lowerResistTicks: 0,
        affixIds: ['fanaticism_aura', 'spectral_hit', 'extra_fast', 'stone_skin'],
        auraHex: '#38bdf8'
      },
      {
        uid: uid('wt3_reaper_guard_2'),
        bossId: 'wt3_reaper_guard',
        name: '夺魂冥卫·左翼死神侍从 [冰冷强化+法力燃烧]',
        atkElem: 'cold',
        resProfile: { phys: 40, light: 85, fire: 85, cold: 105, magic: 75 },
        isBoss: false, isElite: true, isUber: true, isWt3Pinnacle: true, lvl: 112,
        hp: 165000, maxHp: 165000, rawLightRes: 85, physRes: 40,
        convictionStrip: 0, regenPerTick: 0, regenPctPerSec: 2.2, openWoundsTicks: 0,
        atkDmg: [215, 345], elapsed: 0, totalF: 16, lowerResistTicks: 0,
        affixIds: ['cold_enchanted', 'mana_burn', 'teleportation', 'cursed'],
        auraHex: '#818cf8'
      }
    ];
    if (typeof StageBridge !== 'undefined') {
      StageBridge.breakFlashFrames = 24;
      if (typeof StageBridge.triggerImpactShake === 'function') StageBridge.triggerImpactShake(6, 3.4);
      if (StageBridge.playNarrativeScroll) {
        StageBridge.playNarrativeScroll('绝望深渊 III 巅峰圣殿 · 混沌要塞之巅', '“无人能逃脱死亡……” 堕天智天使马萨伊尔挥动夺魂双镰自冥雾中降临！');
      }
    }
    SoundFx.corruptSlam(false);
    pushLog('💀【绝望深渊 III 巅峰首领降临】混沌要塞大门开启！迎战 Lv.115【堕天死神·马萨伊尔】与双翼夺魂冥卫（击败必掉限定 1×1 夺魂圣匣 + 2~3LP 绝望巅峰圣物）！', 'text-cyan-300 font-bold');
    showToast('绝望巅峰王【堕天死神·马萨伊尔】降临！已切回战场迎敌', 'gold');
    switchMainTab('battle');
    return true;
  },

  awardWt3PinnacleSpoils() {
    // 1. 必掉 1×1 唯一巅峰圣物护身符【马萨伊尔的夺魂圣匣】(uniqueGroup: 'reaper')
    const sk = Math.random() < 0.36 ? 2 : 1;
    const res = randInt(14, 20);
    const ed = randInt(20, 35);
    const life = randInt(32, 50);
    const mf = randInt(18, 30);
    const isPerf = (sk === 2 && res === 20 && ed >= 34 && life >= 48);
    const reaperCharm = {
      uid: uid('reaper_sc'),
      name: `夺魂圣匣 [+${sk}全技 · ${res}抗/${ed}ED/${life}命${isPerf ? ' ★满变' : ''}]`,
      short: `死神+${sk}/${res}抗`,
      w: 1, h: 1,
      color: 'bg-cyan-950/95 border-cyan-300 text-cyan-100',
      uniqueGroup: 'reaper',
      locked: !Stage6Runtime.ownsAnyReaperCharm(),
      stats: { allSkills: sk, allRes: res, ed, life, mf },
      desc: `1×1 绝望III限定巅峰圣物符：+${sk} 所有技能，+${res}% 全抗，+${ed}% 增强伤害，+${life} 生命，+${mf}% MF`
    };
    this.lastDroppedReaperCharm = reaperCharm;
    Stage6Runtime.reserveCharms.unshift(reaperCharm);

    // 2. 必掉 1 件绝望深渊 III 专属限定暗金圣物 (优先点亮未收集圣杯，保底 ★2~3 LP！)
    const pinnaclePool = UNIQUES.filter(u => u.isWt3PinnacleRelic);
    let droppedRelic = null;
    if (pinnaclePool.length > 0) {
      const unownedPool = pinnaclePool.filter(u => !Game.grail.uniques.has(u.id));
      const pickPool = unownedPool.length > 0 ? unownedPool : pinnaclePool;
      const chosenDef = pickPool[randInt(0, pickPool.length - 1)];
      droppedRelic = createItemFromUnique(chosenDef.id, true, 0);
      if (BASES[chosenDef.baseId]?.maxSoc >= 2) {
        droppedRelic.sockets = Math.min(2, BASES[chosenDef.baseId].maxSoc);
      }
      droppedRelic.locked = true;
      droppedRelic._isNewLoot = true;
      Game.grail.uniques.add(chosenDef.id);
      const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
      if (Game.stash.length < 160) {
        Game.stash.unshift(droppedRelic);
      } else if (Game.bag.length < maxBagCap) {
        Game.bag.push(droppedRelic);
      }
      this.lastDroppedReaperRelic = droppedRelic;
    }

    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + 3;
    if (typeof SoundFx.t0GrailDrop === 'function') SoundFx.t0GrailDrop();
    else SoundFx.uniqueDrop();

    const relicTitle = droppedRelic ? (droppedRelic.legendaryPotential ? `${droppedRelic.displayName} [★${droppedRelic.legendaryPotential}LP]` : droppedRelic.displayName) : reaperCharm.name;
    getUiHooks().triggerT0DropCeremony({
      tier: 'unique',
      title: relicTitle,
      subTag: `💀 绝望深渊 III 巅峰讨伐大捷 · 同步斩获【${reaperCharm.name}】`,
      itemUid: droppedRelic ? droppedRelic.uid : null
    });
    if (typeof StageBridge !== 'undefined') {
      StageBridge.spawnLootBeam({
        tier: 'keystone',
        isT0: true,
        label: relicTitle,
        subTag: '💀绝望III限定圣物',
        itemUid: droppedRelic ? droppedRelic.uid : null
      });
    }
    pushLog(`💀【绝望深渊 III 巅峰首领伏诛】斩杀马萨伊尔！斩获限定巅峰暗金【${relicTitle}】（已入公共大箱子）、唯一 1×1【${reaperCharm.name}】（已入护身符备用匣）与【永恒余烬 +3】！`, 'text-cyan-300 font-bold');
    showToast(`讨伐死神马萨伊尔成功！获得【${relicTitle}】与【夺魂圣匣】！`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

};

export const AutoCruiseCore: any = {
  cruiseMode: 'pause_on_choice', // 'pause_on_choice' (岔路/路点/魔神驻停) | 'full_auto' (仅路点有脏包或魔神驻停) | 'manual' (驻留刷怪)
  autoPathfindEnabled: true,     // v79 经验严重扣减时自动寻路进入下一张地图（默认开启）
  autoIdentifyEnabled: true,
  vaultPage: 'all',
  vaultViewMode: 'detail',
  _lastFilteredVaultUids: [],
  wavesClearedInCurrentNode: 0,
  lastTrackedNodeId: null,
  pauseBannerMsg: '',

  getCurrentNodeMinWaves(curr) {
    const mobProfCruise = getMobilityProfile(getHeroAggregatedStats());
    const fastWarp = mobProfCruise.enigmaTele || (this.cruiseMode === 'elite_snipe' && mobProfCruise.hasTeleport);
    return (!curr || curr.depth === 0 || curr.type === 'boss' || fastWarp) ? 1 : 2;
  },
  syncCruiseButtonUI() { getUiHooks().syncCruiseButtonUI(); },

  autoBankBagAtSafeNode() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return 0;
    if (Game.bag.length <= 0 || !ChronicleRuntime.canAccessSharedStashHere() || Game.stash.length >= 220) return 0;
    let moved = 0;
    while (Game.bag.length > 0 && Game.stash.length < 220) {
      const it = Game.bag.shift();
      it._inLockbox = false;
      it._pinnedLockbox = false;
      Game.stash.unshift(it);
      moved += 1;
    }
    if (moved > 0) {
      (Game as any)._lastDepositedToStashCount = moved;
      if (Game.autoSortOnDeposit !== false) {
        sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
      }
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    return moved;
  },

  tryOverlevelAutoPathfind(slArg = null, currArg = null, forceImmediate = false) {
    if (this.autoPathfindEnabled === false) return false;
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return false;
    if (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter) return false;
    const sl = slArg || ChronicleRuntime.getActiveSlot();
    const curr = currArg || ChronicleRuntime.getCurrentDagNode();
    if (!sl || !curr || sl.isFallenHardcore || (sl.level || 1) >= 99) return false;
    if (!forceImmediate && this.wavesClearedInCurrentNode < 1) return false;

    const xpInfo = ChronicleRuntime.getZoneOverlevelXpInfo(sl);
    if (!xpInfo.isOverleveledSevere) return false;

    const diffSpec = ensureSlotDifficultyFields(sl);
    const nextDiffId = diffSpec.id === 'normal' ? 'nightmare' : (diffSpec.id === 'nightmare' ? 'hell' : null);

    // A. 古路点直传模式 (battleTrackMode === 'waypoint')
    if (sl.battleTrackMode === 'waypoint') {
      const bankedWp = this.autoBankBagAtSafeNode();
      const wpInfo = ensureSlotWaypointFields(sl);
      const higherWps = WAYPOINT_HUNT_ZONES
        .filter(w => wpInfo.unlockedActs.includes(w.act) && w.depth > (curr.depth || 0))
        .sort((a, b) => a.depth - b.depth);

      if (higherWps.length > 0) {
        // 选择下一个更高等级的已解锁古路点（若下一锚点依然被碾压过多则直接跃迁至首个接近角色等级的锚点）
        let targetWp = higherWps[0];
        for (const cand of higherWps) {
          const candLvl = Math.round(diffSpec.lvlBase + cand.depth * diffSpec.lvlStep);
          targetWp = cand;
          if ((sl.level || 1) - candLvl < (ChronicleRuntime.OVERLEVEL_ADVANCE_GAP_THRESHOLD || 7)) break;
        }
        sl.activeWaypointId = targetWp.id;
        this.lastTrackedNodeId = targetWp.id;
        this.wavesClearedInCurrentNode = 0;
        if (typeof StageBridge !== 'undefined') StageBridge.portalFrames = 22;
        SoundFx.portalWhoosh();
        ChronicleRuntime.syncDagToLegacyMapNodes();
        spawnWaveForCurrentNode();
        ChronicleRuntime.syncLedgerScopesAndSave();
        const bankNote = bankedWp > 0 ? `（顺带安全入库 ${bankedWp} 件战利品）` : '';
        pushLog(`🧭【自动寻路跃迁】在【${curr.name}】等级偏高（Lv.${sl.level} vs 区域Lv.${xpInfo.effMlvl}，经验仅剩 ${xpInfo.zoneXpPct}%），已自动进入下一古路点【${targetWp.name}】${bankNote}！`, 'text-cyan-300 font-bold');
        showToast(`🧭 经验衰减至 ${xpInfo.zoneXpPct}% → 已自动寻路前往【${targetWp.name}】`, 'gold');
        renderAll();
        return true;
      }

      // 当前已解锁的最高古路点依然等级过低：若下一难度已解锁则自动晋升难度，否则自动切回深渊远征推主线开新幕！
      if (nextDiffId && Array.isArray(sl.unlockedDifficulties) && sl.unlockedDifficulties.includes(nextDiffId)) {
        sl.battleTrackMode = 'expedition';
        pushLog(`🧭【自动寻路跨难度晋升】当前难度古路点等级偏低（Lv.${sl.level} vs 区域Lv.${xpInfo.effMlvl}，经验仅剩 ${xpInfo.zoneXpPct}%），已自动晋升至下一难度！`, 'text-amber-300 font-bold');
        ChronicleRuntime.switchSlotDifficulty(nextDiffId, true);
        return true;
      }

      const maxUnlockedAct = wpInfo.unlockedActs.length > 0 ? Math.max(...wpInfo.unlockedActs) : 1;
      const dagNow = Array.isArray(sl.dagNodes) ? sl.dagNodes : [];
      const curDagObj = dagNow.find(n => n.nodeId === sl.currentNodeId) || dagNow[0];
      const frontierBoss = dagNow.find(n => n.type === 'boss' && (n.act || Math.ceil((n.depth || 3) / 3)) === maxUnlockedAct && n.cleared);
      const frontierWp = dagNow.find(n => n.type === 'waypoint' && (n.act || Math.ceil((n.depth || 2) / 3)) === maxUnlockedAct);
      const jumpAnchor = (frontierBoss && (!curDagObj || frontierBoss.depth > curDagObj.depth))
        ? frontierBoss
        : ((frontierWp && (!curDagObj || frontierWp.depth > curDagObj.depth)) ? frontierWp : curDagObj);
      if (jumpAnchor) {
        const nextFromAnchor = (jumpAnchor.nextNodeIds || []).map(id => dagNow.find(n => n.nodeId === id)).filter(Boolean);
        sl.battleTrackMode = 'expedition';
        sl.currentNodeId = nextFromAnchor.length > 0 ? nextFromAnchor[0].nodeId : jumpAnchor.nodeId;
        this.lastTrackedNodeId = sl.currentNodeId;
        this.wavesClearedInCurrentNode = 0;
        this.pauseBannerMsg = '';
        ChronicleRuntime.syncDagToLegacyMapNodes();
        spawnWaveForCurrentNode();
        ChronicleRuntime.syncLedgerScopesAndSave();
        const destName = ChronicleRuntime.getCurrentDagNode()?.name || '下一章节裂隙';
        pushLog(`🧭【自动寻路推进主线】已解锁古路点经验衰减至 ${xpInfo.zoneXpPct}%，已自动切回深渊主线进入【${destName}】开拓新章节！`, 'text-cyan-300 font-bold');
        showToast(`🧭 已自动切回深渊主线开拓新地图【${destName}】`, 'gold');
        renderAll();
        return true;
      }
      return false;
    }

    // B. 15 层深渊远征模式 (battleTrackMode === 'expedition')
    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    if (nextNodes.length > 0) {
      const bossCand = nextNodes.find(n => n.type === 'boss');
      if (bossCand && sl._autoPathBossCooldownNodeId === bossCand.nodeId) {
        const nowTick = (Game.combat && Game.combat.tick) || 0;
        if (nowTick < (sl._autoPathBossCooldownUntilTick || 0) && (sl.level || 1) < (sl._autoPathBossRetryAtLvl || 999)) {
          return false;
        }
      }
      const bankedExp = this.autoBankBagAtSafeNode();
      const priority: Record<string, number> = { boss: 5, waypoint: 4, relic: 3, rune: 2, elite: 1, tz: 1 };
      const bestNext = [...nextNodes].sort((a, b) => (priority[b.type] || 1) - (priority[a.type] || 1))[0];
      this.pauseBannerMsg = '';
      this.wavesClearedInCurrentNode = 0;
      this.lastTrackedNodeId = bestNext.nodeId;
      const bankNote = bankedExp > 0 ? `（顺带路点入库 ${bankedExp} 件战利品）` : '';
      pushLog(`🧭【自动寻路推进】在【${curr.name}】等级偏高（Lv.${sl.level} vs 区域Lv.${xpInfo.effMlvl}，经验仅剩 ${xpInfo.zoneXpPct}%），已自动进入下一地图【${bestNext.name}】${bankNote}！`, 'text-cyan-300 font-bold');
      showToast(`🧭 经验衰减至 ${xpInfo.zoneXpPct}% → 已自动寻路进入【${bestNext.name}】`, 'gold');
      ChronicleRuntime.advanceToDagNode(bestNext.nodeId);
      getUiHooks().syncCruiseButtonUI();
      return true;
    }

    // D15 终章巴尔已击败且当前难度经验严重衰减：自动入库晋升下一难度（普通→噩梦 / 噩梦→地狱）
    if (curr.depth === 15 && curr.cleared && nextDiffId && Array.isArray(sl.unlockedDifficulties) && sl.unlockedDifficulties.includes(nextDiffId)) {
      this.autoBankBagAtSafeNode();
      pushLog(`🧭【自动寻路跨难度晋升】本难度终章经验已衰减至 ${xpInfo.zoneXpPct}%（Lv.${sl.level} vs 区域Lv.${xpInfo.effMlvl}），已自动满载入库并晋升下一难度！`, 'text-amber-300 font-bold');
      ChronicleRuntime.switchSlotDifficulty(nextDiffId, true);
      return true;
    }

    return false;
  },

  onWaveClearedTryAutoCruise() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return false;
    if (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter) return false;

    const sl = ChronicleRuntime.getActiveSlot();
    const curr = ChronicleRuntime.getCurrentDagNode();
    if (!sl || !curr) return false;

    if (this.lastTrackedNodeId !== curr.nodeId) {
      this.lastTrackedNodeId = curr.nodeId;
      this.wavesClearedInCurrentNode = 0;
    }
    this.wavesClearedInCurrentNode += 1;

    // v79 经验衰减自动寻路：当角色在该地图挂机等级偏高导致经验严重扣减 (≤62%，高出怪物 ≥7 级) 时，自动突破当前驻留进入下一张地图！
    if (this.autoPathfindEnabled !== false && this.tryOverlevelAutoPathfind(sl, curr, false)) {
      return true;
    }

    // 方案 B 古路点直传模式：满包自动安全转入大箱子 + 可选自动追随恐怖地带，永不卡波次无限连刷！
    if (sl.battleTrackMode === 'waypoint') {
      const maxCapWp = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
      const wpAutoBankThreshold = Math.min(18, maxCapWp);
      if (Game.bag.length >= wpAutoBankThreshold && Game.stash.length < 160) {
        let movedCnt = 0;
        while (Game.bag.length > 0 && Game.stash.length < 160) {
          const it = Game.bag.shift();
          it._inLockbox = false;
          it._pinnedLockbox = false;
          Game.stash.unshift(it);
          movedCnt += 1;
        }
        if (movedCnt > 0) {
          ChronicleRuntime.syncLedgerScopesAndSave();
          pushLog(`🏛【古路点自动入库】随身包满载，已将 ${movedCnt} 件战利品零损转入公共大箱子，继续无缝速刷！`, 'text-emerald-300 font-semibold');
        }
      }
      if (sl.autoFollowTzWaypoint && ChronicleRuntime.isTerrorZoneUnlockedForSlot(sl)) {
        const wpInfo = ensureSlotWaypointFields(sl);
        const tzAct = ChronicleRuntime.activeTerrorAct;
        if (curr.act !== tzAct && wpInfo.unlockedActs.includes(tzAct)) {
          const tzCands = WAYPOINT_HUNT_ZONES.filter(w => w.act === tzAct);
          const pickWp = tzCands[tzCands.length - 1];
          if (pickWp && pickWp.id !== sl.activeWaypointId) {
            sl.activeWaypointId = pickWp.id;
            this.lastTrackedNodeId = pickWp.id;
            this.wavesClearedInCurrentNode = 0;
            ChronicleRuntime.syncDagToLegacyMapNodes();
            ChronicleRuntime.syncLedgerScopesAndSave();
            pushLog(`⚡【追随恐怖地带】恐怖裂隙轮换至第 ${tzAct} 幕，已自动传送至【${pickWp.name}】！`, 'text-purple-300 font-bold');
          }
        }
      }
      return false;
    }

    if (this.cruiseMode === 'manual') return false;
    // 在每个节点默认打满 2 波（营地 D0 或穿戴《谜团 Enigma》拥有 +1 传送时清完 1 波即可折跃下一层！）
    const mobProfCruise = getMobilityProfile(getHeroAggregatedStats());
    const fastWarp = mobProfCruise.enigmaTele || (this.cruiseMode === 'elite_snipe' && mobProfCruise.hasTeleport);
    const minWaves = (curr.depth === 0 || curr.type === 'boss' || fastWarp) ? 1 : 2;
    if (this.wavesClearedInCurrentNode < minWaves) return false;

    const dirtyCount = Game.bag.filter(x => !x._inLockbox).length;
    const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;

    // 1. 满包保护驻停
    if (Game.bag.length >= maxBagCap) {
      this.pauseBannerMsg = `行囊已满载 (${Game.bag.length}/${maxBagCap}) — 巡航已驻停，请先在路点入库、整理护身符或捏回城卷轴。`;
      getUiHooks().syncCruiseButtonUI();
      return false;
    }

    // 2. 古路点（D2/D5/D8/D11/D14）携带未锁定脏包战利品时自动驻停问询撤离
    if (curr.type === 'waypoint' && dirtyCount > 0) {
      this.pauseBannerMsg = `已抵达【${curr.name}】安全路点，随身携 ${dirtyCount} 件风险脏包战利品 — 可点【路点完美入库】零损撤离，或点击下方分支继续赌命深入！`;
      getUiHooks().syncCruiseButtonUI();
      return false;
    }

    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    if (nextNodes.length === 0) {
      if (curr.depth === 15 && curr.cleared) {
        this.pauseBannerMsg = '已讨伐第五幕终局巴尔！点击下方【凯旋传送门】即可 100% 携全部战利品返回营地。';
        getUiHooks().syncCruiseButtonUI();
      }
      return false;
    }

    // 3. 下一层是守关魔神（D3/D6/D9/D12/D15）前自动驻停整备
    if (nextNodes.some(n => n.type === 'boss')) {
      this.pauseBannerMsg = `前方抵达【${nextNodes[0].name}】魔神殿大门 — 巡航已在门前驻停，确认药水与配装后点击石碑踏入讨伐！`;
      getUiHooks().syncCruiseButtonUI();
      return false;
    }

    // 4. 遇到多条分支岔路
    if (nextNodes.length > 1 && this.cruiseMode === 'pause_on_choice') {
      this.pauseBannerMsg = `前方出现 ${nextNodes.length} 条荒野岔路（D${nextNodes[0].depth}）— 请点击下方任一石碑抉择路线，选定后继续自动巡航。`;
      getUiHooks().syncCruiseButtonUI();
      return false;
    }

    // 自动择优推进（路点优先 > 神殿遗迹 > 符文深渊 > 常规精英）
    const priority = { waypoint: 4, relic: 3, rune: 2, elite: 1, tz: 1 };
    const bestNext = [...nextNodes].sort((a, b) => (priority[b.type] || 1) - (priority[a.type] || 1))[0];
    this.pauseBannerMsg = '';
    this.wavesClearedInCurrentNode = 0;
    this.lastTrackedNodeId = bestNext.nodeId;
    ChronicleRuntime.advanceToDagNode(bestNext.nodeId);
    getUiHooks().syncCruiseButtonUI();
    return true;
  },

};
