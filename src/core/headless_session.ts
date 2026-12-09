/**
 * 无头 25fps 舞台战斗仿真会话（HeadlessBattleSession）
 * 实现 IHeadlessSimulationSource：融合 12x3 微缩舞台走位、米山前排顶怪、四相位帧动作、
 * 连锁闪电空间弹跳弹道与《八方旅人》式破免剧场演出信号（PresentationCue），零 UI 依赖！
 */

import {
  CLASS_FRAME_PROFILES,
  TICKS_PER_SECOND,
  calculateAttackTiming,
  calculateCastTiming,
  calculateHitRecoveryFrames,
} from '../engine/d2_combat_gambit_engine.ts';
import { SeededRng } from '../engine/d2_loot_engine.ts';
import type { IHeadlessSimulationSource } from './fixed_clock.ts';
import type {
  ActionPhase,
  ProjectileSnapshot,
  SimulationEvent,
  SkillGeometryKind,
  StagePosition,
  UnitRenderSnapshot,
  WorldSnapshot,
} from './render_protocol.ts';
import { resolveGeometryTargets, stageDistance } from './stage_geometry.ts';
import {
  MASTERY_REGISTRY,
  attemptPenitentCorpseHork,
  createAsymmetricClassBuild,
  evaluateArcanistTemporalState,
  forgeIronGolemFromItem,
  type AsymmetricClassBuild,
  type ForgedIronGolemState,
  type MasteryId,
} from './asymmetric_mastery.ts';
import type { ItemInstance } from '../engine/d2_loot_engine.ts';
import type { CorpseRenderSnapshot, DualMasteryHudSnapshot } from './render_protocol.ts';

interface InternalUnit {
  uid: string;
  name: string;
  assetKey: string;
  team: 'ally' | 'enemy';
  isHero: boolean;
  isMercenary: boolean;
  isElite: boolean;
  isBoss: boolean;
  level: number;
  pos: StagePosition;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  fcr: number;
  ias: number;
  fhr: number;
  wsm: number;
  rawLightRes: number;
  lowerResistTicks: number;
  convictionBrokenLogged: boolean;
  activeSkillName: string;
  activeGeometry: SkillGeometryKind;
  elapsedFrames: number;
  actionFrame: number;
  totalFrames: number;
  firedPayload: boolean;
  fhrRemaining: number;
  targetUid?: string;
}

interface InternalProjectile extends ProjectileSnapshot {
  speedPerTick: number;
  pendingChainUids: string[];
  damagePerHit: [number, number];
}

export class HeadlessBattleSession implements IHeadlessSimulationSource {
  private tick = 0;
  private readonly rng: SeededRng;
  private units: InternalUnit[] = [];
  private projectiles: InternalProjectile[] = [];
  private recentDamage: Array<{ tick: number; dmg: number }> = [];
  private sunderEnabled = true;
  private build: AsymmetricClassBuild;
  private corpses: CorpseRenderSnapshot[] = [];
  private arcaneHeat = 0;
  private penanceFury = 0;
  private starfallCooldownTicks = 0;
  private ironGolemState: ForgedIronGolemState | null = null;

  constructor(
    seed = 20261209,
    primary: MasteryId = 'storm_sorcery',
    secondary: MasteryId = 'necrotic_artifice'
  ) {
    this.rng = new SeededRng(seed);
    this.build = createAsymmetricClassBuild(primary, secondary, {
      st_chain: 20, st_beam: 20, nc_iron_golem: 20, nc_ce: 15, ar_pulse: 20, ar_starfall: 20, zp_martyr_zeal: 20, zp_hork: 20,
    });
    this.resetWave();
  }

  public getActiveBuild(): AsymmetricClassBuild {
    return this.build;
  }

  /** 运行时切换 70/30 主副双专精组合，自动重算合成帧率档案、主修异构资源槽与交汇蜕变节点 */
  public configureDualMastery(
    primary: MasteryId,
    secondary: MasteryId,
    hardPoints: Record<string, number> = {}
  ): AsymmetricClassBuild {
    this.build = createAsymmetricClassBuild(primary, secondary, hardPoints);
    this.arcaneHeat = 0;
    this.penanceFury = 0;
    this.starfallCooldownTicks = 0;
    if (primary !== 'necrotic_artifice') {
      this.ironGolemState = null;
      this.units = this.units.filter((u) => u.uid !== 'summon_iron_golem');
    }
    const hero = this.units.find((u) => u.isHero);
    if (hero) {
      const mDef = MASTERY_REGISTRY[primary];
      hero.name = `${this.build.transmuter.archetypeTitle} (${mDef.name}70%/${MASTERY_REGISTRY[secondary].name}30%)`;
      hero.assetKey = mDef.assetKey;
      hero.elapsedFrames = 0;
    }
    for (const c of this.corpses) {
      c.isLightningPylon = this.build.transmuter.effectKind === 'corpse_lightning_pylon';
    }
    return this.build;
  }

  /** 主修死灵构装独占：永久献祭一件真实装备铸造战场前排钢铁石魔 */
  public sacrificeItemForIronGolem(item: ItemInstance): { ok: boolean; reason?: string; event?: SimulationEvent } {
    const res = forgeIronGolemFromItem(this.build, item);
    if (!res.ok || !res.golem) {
      return { ok: false, reason: res.reason };
    }
    this.ironGolemState = res.golem;
    this.units = this.units.filter((u) => u.uid !== 'summon_iron_golem');
    const golemPos = { x: 5.5, lane: 1 as const };
    this.units.push({
      uid: 'summon_iron_golem',
      name: `钢铁石魔 [${res.golem.consumedItemName}]`,
      assetKey: 'summon_iron_golem',
      team: 'ally',
      isHero: false,
      isMercenary: false,
      isElite: false,
      isBoss: false,
      level: 89,
      pos: golemPos,
      hp: res.golem.hp,
      maxHp: res.golem.maxHp,
      mana: 0,
      maxMana: 0,
      fcr: 0,
      ias: this.build.transmuter.effectKind === 'chrono_golem_overdrive' ? 85 : 35,
      fhr: 50,
      wsm: -10,
      rawLightRes: 85,
      lowerResistTicks: 0,
      convictionBrokenLogged: false,
      activeSkillName: '构装重锤',
      activeGeometry: 'melee_front',
      elapsedFrames: 0,
      actionFrame: 5,
      totalFrames: 11,
      firedPayload: false,
      fhrRemaining: 0,
    });
    const auraLabel = res.golem.inheritedAuraStat === 'conviction_aura_lvl'
      ? `继承 Lv.${res.golem.inheritedAuraLevel} 信念灵气`
      : res.golem.inheritedAuraStat === 'meditation_aura_lvl'
        ? `继承 Lv.${res.golem.inheritedAuraLevel} 冥思灵气`
        : `继承 ${res.golem.crushingBlowPct}% CB与护甲`;
    const ev: SimulationEvent = {
      type: 'IRON_GOLEM_FORGED',
      tick: this.tick,
      consumedItemName: res.golem.consumedItemName,
      auraLabel,
      golemHp: res.golem.maxHp,
      pos: golemPos,
    };
    return { ok: true, event: ev };
  }

  public setSunderEnabled(enabled: boolean): void {
    this.sunderEnabled = enabled;
  }

  public resetWave(): void {
    this.projectiles = [];
    this.corpses = [];
    const pDef = MASTERY_REGISTRY[this.build.primary];
    const sDef = MASTERY_REGISTRY[this.build.secondary];
    this.units = [
      {
        uid: 'hero_sorc',
        name: `${this.build.transmuter.archetypeTitle} (${pDef.name}70%/${sDef.name}30%)`,
        assetKey: pDef.assetKey,
        team: 'ally',
        isHero: true,
        isMercenary: false,
        isElite: false,
        isBoss: false,
        level: 89,
        pos: { x: 2.1, lane: 1 }, // 后排中轴安全施法位
        hp: 1480,
        maxHp: 1480,
        mana: 960,
        maxMana: 960,
        fcr: 120, // 跨越 117% 闪电 12 帧档位
        ias: 0,
        fhr: 60,  // 跨越 60% 8 帧硬直档位
        wsm: 0,
        rawLightRes: 75,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '待命',
        activeGeometry: 'chain_bounce',
        elapsedFrames: 0,
        actionFrame: 6,
        totalFrames: 12,
        firedPayload: false,
        fhrRemaining: 0,
      },
      {
        uid: 'merc_mishan',
        name: '米山 (无形无限枪兵)',
        assetKey: 'merc_act2_guard',
        team: 'ally',
        isHero: false,
        isMercenary: true,
        isElite: false,
        isBoss: false,
        level: 89,
        pos: { x: 4.8, lane: 1 }, // 前排顶线拦截位
        hp: 2700,
        maxHp: 2700,
        mana: 0,
        maxMana: 0,
        fcr: 0,
        ias: 45,
        fhr: 42,
        wsm: -10,
        rawLightRes: 75,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '双连戳刺',
        activeGeometry: 'melee_front',
        elapsedFrames: 0,
        actionFrame: 5,
        totalFrames: 10,
        firedPayload: false,
        fhrRemaining: 0,
      },
      {
        uid: 'mob_boss_1',
        name: '闪电强化·死神领主',
        assetKey: 'mob_death_lord_elite',
        team: 'enemy',
        isHero: false,
        isMercenary: false,
        isElite: true,
        isBoss: true,
        level: 89,
        pos: { x: 7.4, lane: 1 },
        hp: 21000,
        maxHp: 21000,
        mana: 0,
        maxMana: 0,
        fcr: 0,
        ias: 30,
        fhr: 30,
        wsm: 0,
        rawLightRes: 118,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '狂热劈砍',
        activeGeometry: 'melee_front',
        elapsedFrames: 0,
        actionFrame: 7,
        totalFrames: 14,
        firedPayload: false,
        fhrRemaining: 0,
      },
      {
        uid: 'mob_sub_top',
        name: '地狱死神侍从·上翼',
        assetKey: 'mob_minion_hell',
        team: 'enemy',
        isHero: false,
        isMercenary: false,
        isElite: false,
        isBoss: false,
        level: 87,
        pos: { x: 8.6, lane: 0 },
        hp: 8200,
        maxHp: 8200,
        mana: 0,
        maxMana: 0,
        fcr: 0,
        ias: 15,
        fhr: 20,
        wsm: 0,
        rawLightRes: 105,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '顺劈',
        activeGeometry: 'melee_front',
        elapsedFrames: 0,
        actionFrame: 8,
        totalFrames: 16,
        firedPayload: false,
        fhrRemaining: 0,
      },
      {
        uid: 'mob_sub_bot',
        name: '地狱死神侍从·下翼',
        assetKey: 'mob_minion_hell',
        team: 'enemy',
        isHero: false,
        isMercenary: false,
        isElite: false,
        isBoss: false,
        level: 87,
        pos: { x: 9.1, lane: 2 },
        hp: 8200,
        maxHp: 8200,
        mana: 0,
        maxMana: 0,
        fcr: 0,
        ias: 15,
        fhr: 20,
        wsm: 0,
        rawLightRes: 65,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '顺劈',
        activeGeometry: 'melee_front',
        elapsedFrames: 0,
        actionFrame: 8,
        totalFrames: 16,
        firedPayload: false,
        fhrRemaining: 0,
      },
    ];
    if (this.ironGolemState && this.build.primary === 'necrotic_artifice') {
      this.units.push({
        uid: 'summon_iron_golem',
        name: `钢铁石魔 [${this.ironGolemState.consumedItemName}]`,
        assetKey: 'summon_iron_golem',
        team: 'ally',
        isHero: false,
        isMercenary: false,
        isElite: false,
        isBoss: false,
        level: 89,
        pos: { x: 5.5, lane: 1 },
        hp: this.ironGolemState.maxHp,
        maxHp: this.ironGolemState.maxHp,
        mana: 0,
        maxMana: 0,
        fcr: 0,
        ias: this.build.transmuter.effectKind === 'chrono_golem_overdrive' ? 85 : 35,
        fhr: 50,
        wsm: -10,
        rawLightRes: 85,
        lowerResistTicks: 0,
        convictionBrokenLogged: false,
        activeSkillName: '构装重锤',
        activeGeometry: 'melee_front',
        elapsedFrames: 0,
        actionFrame: 5,
        totalFrames: 11,
        firedPayload: false,
        fhrRemaining: 0,
      });
    }
  }

  public getCurrentSnapshot(): WorldSnapshot {
    const mercAlive = this.units.some((u) => u.isMercenary && u.hp > 0);
    const cutoff = this.tick - 125;
    const sumDmg = this.recentDamage
      .filter((d) => d.tick >= cutoff)
      .reduce((s, d) => s + d.dmg, 0);

    return {
      tick: this.tick,
      timeSec: Number((this.tick / TICKS_PER_SECOND).toFixed(2)),
      biomeAssetKey: 'biome_cold_plains_tz',
      zoneName: '冰冷之原 · 恐怖地带',
      areaLevel: 89,
      isTerrorZone: true,
      dps: Math.round(sumDmg / 5),
      units: this.units.map((u) => this.toUnitRenderSnapshot(u, mercAlive)),
      projectiles: this.projectiles.map((p) => ({
        id: p.id,
        assetKey: p.assetKey,
        element: p.element,
        geometry: p.geometry,
        fromPos: { ...p.fromPos },
        toPos: { ...p.toPos },
        progress01: p.progress01,
        chainIndex: p.chainIndex,
      })),
      groundZones: [],
      corpses: this.corpses.map((c) => ({ ...c, pos: { ...c.pos } })),
      dualMastery: this.buildDualMasteryHud(this.units.find((u) => u.isHero)),
    };
  }

  public stepLogicTick(): { snapshot: WorldSnapshot; events: SimulationEvent[] } {
    this.tick += 1;
    const events: SimulationEvent[] = [];

    const enemiesAlive = this.units.filter((u) => u.team === 'enemy' && u.hp > 0);
    if (enemiesAlive.length === 0) {
      this.resetWave();
    }

    const hero = this.units.find((u) => u.isHero)!;
    const merc = this.units.find((u) => u.isMercenary)!;
    hero.mana = Math.min(hero.maxMana, hero.mana + 2.4);

    // 1. 推进敌方朝前排米山或女巫压境微移（体现真实空间走位！）
    for (const enemy of this.units) {
      if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
      if (enemy.lowerResistTicks > 0) enemy.lowerResistTicks -= 1;

      const anchorAlly = merc.hp > 0 ? merc : hero;
      if (enemy.pos.x - anchorAlly.pos.x > 1.35 && enemy.fhrRemaining <= 0) {
        enemy.pos = {
          ...enemy.pos,
          x: Number(Math.max(anchorAlly.pos.x + 1.15, enemy.pos.x - 0.045).toFixed(3)),
        };
      }
    }

    // 2. 检测破免并发射《八方旅人》式破防聚光演出信号（PRESENTATION_CUE）
    const mercAlive = merc.hp > 0;
    for (const enemy of this.units) {
      if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
      const resInfo = this.evalLightRes(enemy, mercAlive);
      if (enemy.rawLightRes >= 100 && !resInfo.immune && !enemy.convictionBrokenLogged) {
        enemy.convictionBrokenLogged = true;
        events.push({
          type: 'IMMUNITY_BROKEN',
          tick: this.tick,
          targetUid: enemy.uid,
          targetName: enemy.name,
          targetPos: { ...enemy.pos },
          rawRes: enemy.rawLightRes,
          brokenRes: resInfo.effective,
          sourceLabel: this.sunderEnabled ? '破空裂隙 + 12级信念灵气' : '12级信念灵气 + 降低抵抗',
        });
        events.push({
          type: 'PRESENTATION_CUE',
          tick: this.tick,
          cue: {
            cueType: 'octopath_break_flash',
            focusPos: { ...enemy.pos },
            intensity: 1.0,
            visualDurationMs: 420,
            label: 'IMMUNITY SHATTERED',
          },
        });
      }
    }

    // 3. 推进飞行中的闪电弹道与空间邻近折线弹跳（chain_bounce）
    const remainingProj: InternalProjectile[] = [];
    for (const proj of this.projectiles) {
      proj.progress01 = Math.min(1, proj.progress01 + proj.speedPerTick);
      if (proj.progress01 < 1) {
        remainingProj.push(proj);
        continue;
      }
      // 抵达当前弹跳目标，结算伤害并继续飞向下一跳邻居
      const hitUid = proj.pendingChainUids[0];
      const target = this.units.find((u) => u.uid === hitUid && u.hp > 0);
      if (target) {
        const resInfo = this.evalLightRes(target, mercAlive);
        if (!resInfo.immune) {
          const raw = this.rng.nextInt(proj.damagePerHit[0], proj.damagePerHit[1]);
          const dmg = Math.max(1, Math.floor(raw * (1 - resInfo.effective / 100)));
          this.applyUnitDamage(target, hero.uid, dmg, 'lightning', false, events);
        }
      }
      const restUids = proj.pendingChainUids.slice(1);
      const nextTarget = this.units.find((u) => u.uid === restUids[0] && u.hp > 0);
      if (target && nextTarget) {
        remainingProj.push({
          ...proj,
          id: `${proj.id}_b${proj.chainIndex + 1}`,
          fromPos: { ...target.pos },
          toPos: { ...nextTarget.pos },
          progress01: 0,
          chainIndex: proj.chainIndex + 1,
          pendingChainUids: restUids,
        });
      }
    }
    this.projectiles = remainingProj;

    // 4. 推进女巫、米山与敌军的四相位帧状态机
    if (this.starfallCooldownTicks > 0) this.starfallCooldownTicks -= 1;
    const golemUnit = this.units.find((u) => u.uid === 'summon_iron_golem' && u.hp > 0);
    const hasConviction = mercAlive || (golemUnit !== undefined && this.ironGolemState?.inheritedAuraStat === 'conviction_aura_lvl');
    this.stepHeroUnit(hero, hasConviction, events);
    if (merc.hp > 0) {
      this.stepMercUnit(merc, events);
    }
    if (golemUnit) {
      this.stepIronGolemUnit(golemUnit, events);
    }
    for (const enemy of this.units) {
      if (enemy.team === 'enemy' && enemy.hp > 0) {
        this.stepEnemyUnit(enemy, hero, merc, events);
      }
    }

    const cutoff = this.tick - 125;
    this.recentDamage = this.recentDamage.filter((d) => d.tick >= cutoff);

    return {
      snapshot: this.getCurrentSnapshot(),
      events,
    };
  }

  private stepHeroUnit(hero: InternalUnit, hasConviction: boolean, events: SimulationEvent[]): void {
    if (hero.fhrRemaining > 0) {
      hero.fhrRemaining -= 1;
      return;
    }
    const aliveEnemies = this.units.filter((u) => u.team === 'enemy' && u.hp > 0);
    if (aliveEnemies.length === 0) return;

    const prim = this.build.primary;
    const prof = this.build.synthesizedFrameProfile;

    if (hero.elapsedFrames === 0) {
      if (prim === 'zealot_penitent') {
        const furyIas = Math.floor(this.penanceFury * 0.45);
        const timing = calculateAttackTiming(hero.ias + furyIas, -10, 0, prof);
        hero.activeSkillName = '狂热审判连击';
        hero.activeGeometry = 'melee_front';
        hero.pos = { x: 5.2, lane: 1 }; // 苦修主专精亲自顶上前排肉搏
        hero.totalFrames = timing.totalFrames;
        hero.actionFrame = timing.actionFrame;
      } else if (prim === 'horadric_arcanist') {
        hero.pos = { x: 2.1, lane: 1 };
        const baseTiming = calculateCastTiming(hero.fcr, prof, false);
        const canStarfall = this.arcaneHeat >= 60 && this.starfallCooldownTicks <= 0;
        const temp = evaluateArcanistTemporalState(
          this.build,
          this.arcaneHeat,
          hero.fcr,
          baseTiming.totalFrames,
          canStarfall ? 45 : 0
        );
        hero.activeSkillName = canStarfall ? '裂隙湮灭星落 (超频泄放)' : '奥术升温脉冲';
        hero.activeGeometry = canStarfall ? 'ring_nova' : 'chain_bounce';
        hero.totalFrames = temp.effectiveCastFrames;
        hero.actionFrame = Math.max(2, Math.floor(hero.totalFrames * 0.45));
      } else {
        hero.pos = { x: 2.1, lane: 1 };
        const isLight = prim === 'storm_sorcery';
        const timing = calculateCastTiming(hero.fcr, prof, isLight);
        hero.activeSkillName = prim === 'necrotic_artifice' ? '骨矛构装引导' : (aliveEnemies.length >= 2 ? '连锁闪电' : '极光贯穿束');
        hero.activeGeometry = aliveEnemies.length >= 2 ? 'chain_bounce' : 'pierce_line';
        hero.totalFrames = timing.totalFrames;
        hero.actionFrame = timing.actionFrame;
      }
      hero.firedPayload = false;
      events.push({
        type: 'SKILL_WINDUP',
        tick: this.tick,
        actorUid: hero.uid,
        actorName: hero.name,
        skillName: hero.activeSkillName,
        totalFrames: hero.totalFrames,
        actionFrame: hero.actionFrame,
      });
    }

    hero.elapsedFrames += 1;
    if (!hero.firedPayload && hero.elapsedFrames >= hero.actionFrame) {
      hero.firedPayload = true;
      const enemySnaps = aliveEnemies.map((e) => this.toUnitRenderSnapshot(e, hasConviction));
      const kt = this.build.transmuter;

      // 分支 A：苦修狂战近战重击 + 怒气积累
      if (prim === 'zealot_penitent') {
        this.penanceFury = Math.min(100, this.penanceFury + 18);
        const front = resolveGeometryTargets('melee_front', hero.pos, enemySnaps)[0];
        const target = front ? this.units.find((u) => u.uid === front.uid) : undefined;
        if (target) {
          const isCb = this.rng.nextFloat() < 0.45;
          let dmg = this.rng.nextInt(1450, 2950) + (isCb ? Math.floor(target.hp / 6) : 0);
          this.applyUnitDamage(target, hero.uid, dmg, 'physical', isCb, events);
          if (isCb && kt.effectKind === 'tempest_fury_strikes') {
            events.push({ type: 'TRANSMUTER_TRIGGERED', tick: this.tick, transmuterName: kt.name, summary: '压碎打击迸射雷霆电弧！', pos: { ...target.pos } });
            for (const other of aliveEnemies.slice(0, 3)) {
              this.applyUnitDamage(other, hero.uid, this.rng.nextInt(900, 1800), 'lightning', false, events);
            }
          }
        }
      }
      // 分支 B：赫拉迪姆秘术学者热量超频与 FCR 施法延迟压缩泄放
      else if (prim === 'horadric_arcanist') {
        if (hero.activeSkillName.includes('星落')) {
          const released = this.arcaneHeat;
          const temp = evaluateArcanistTemporalState(this.build, released, hero.fcr, hero.totalFrames, 45);
          this.arcaneHeat = 0;
          this.starfallCooldownTicks = temp.effectiveDelayTicks;
          events.push({
            type: 'ARCANE_HEAT_DISCHARGE',
            tick: this.tick,
            heatReleased: released,
            compressedDelayTicks: temp.effectiveDelayTicks,
            skillName: '裂隙湮灭星落',
          });
          events.push({
            type: 'PRESENTATION_CUE',
            tick: this.tick,
            cue: { cueType: 'octopath_break_flash', focusPos: { ...aliveEnemies[0].pos }, intensity: 1.0, visualDurationMs: 360, label: 'TEMPORAL DISCHARGE' },
          });
          const heatMult = 1 + released * 0.015;
          for (const en of aliveEnemies) {
            const dmg = Math.round(this.rng.nextInt(2200, 3800) * heatMult);
            this.applyUnitDamage(en, hero.uid, dmg, 'lightning', false, events);
          }
        } else {
          this.arcaneHeat = Math.min(100, this.arcaneHeat + 24);
          if (this.arcaneHeat >= 100 && kt.effectKind !== 'penitent_heat_conversion') {
            hero.fhrRemaining = 8;
            this.arcaneHeat = 35;
          }
          const targets = resolveGeometryTargets('chain_bounce', hero.pos, enemySnaps, undefined, { maxBounceCount: 3 });
          if (targets.length > 0) {
            this.projectiles.push({
              id: `prj_${this.tick}`,
              assetKey: 'vfx_chain_lightning',
              element: 'lightning',
              geometry: 'chain_bounce',
              fromPos: { ...hero.pos },
              toPos: { ...targets[0].pos },
              progress01: 0,
              chainIndex: 0,
              speedPerTick: 0.42,
              pendingChainUids: targets.map((t) => t.uid),
              damagePerHit: [1050, 2400],
            });
          }
        }
      }
      // 分支 C：主死灵 + 副雷暴【魂电导流】——闪电打向己方钢铁石魔触发全屏雷暴新星！
      else if (prim === 'necrotic_artifice' && kt.effectKind === 'soul_arc_golem_conductor') {
        const golem = this.units.find((u) => u.uid === 'summon_iron_golem' && u.hp > 0);
        if (golem) {
          events.push({
            type: 'TRANSMUTER_TRIGGERED',
            tick: this.tick,
            transmuterName: kt.name,
            summary: `闪电注入【${golem.name}】体内引爆过载雷暴新星！`,
            pos: { ...golem.pos },
          });
          for (const en of aliveEnemies) {
            this.applyUnitDamage(en, golem.uid, this.rng.nextInt(1850, 3600), 'lightning', false, events);
          }
        } else {
          this.applyUnitDamage(aliveEnemies[0], hero.uid, this.rng.nextInt(1200, 2100), 'lightning', false, events);
        }
      }
      // 分支 D：雷暴元素（含主雷暴 + 副死灵【骸骨避雷针】地面尸体二次折射！）
      else {
        const maxB = kt.effectKind === 'capacitor_mana_loop' ? 6 : 4;
        const chainTargets = resolveGeometryTargets(hero.activeGeometry, hero.pos, enemySnaps, undefined, { maxBounceCount: maxB });
        if (chainTargets.length > 0) {
          events.push({
            type: 'SKILL_RELEASE',
            tick: this.tick,
            actorUid: hero.uid,
            actorName: hero.name,
            skillName: hero.activeSkillName,
            geometry: hero.activeGeometry,
            element: 'lightning',
          });
          this.projectiles.push({
            id: `prj_${this.tick}`,
            assetKey: 'vfx_chain_lightning',
            element: 'lightning',
            geometry: hero.activeGeometry,
            fromPos: { ...hero.pos },
            toPos: { ...chainTargets[0].pos },
            progress01: 0,
            chainIndex: 0,
            speedPerTick: 0.36,
            pendingChainUids: chainTargets.map((t) => t.uid),
            damagePerHit: hero.activeGeometry === 'chain_bounce' ? [950, 3100] : [1400, 4800],
          });
        }
        // 【骸骨避雷针】蜕变：场上每具导电骨桩同步向最近存活怪物折射次级电弧！
        if (kt.effectKind === 'corpse_lightning_pylon' && this.corpses.length > 0) {
          events.push({
            type: 'TRANSMUTER_TRIGGERED',
            tick: this.tick,
            transmuterName: kt.name,
            summary: `${this.corpses.length} 座地面骸骨避雷针同步折射次级高压电弧！`,
            pos: { ...this.corpses[0].pos },
          });
          for (const corpse of this.corpses.slice(0, 3)) {
            const target = aliveEnemies[0];
            if (target) {
              this.projectiles.push({
                id: `pylon_${this.tick}_${corpse.id}`,
                assetKey: 'vfx_chain_lightning',
                element: 'lightning',
                geometry: 'single',
                fromPos: { ...corpse.pos },
                toPos: { ...target.pos },
                progress01: 0,
                chainIndex: 1,
                speedPerTick: 0.5,
                pendingChainUids: [target.uid],
                damagePerHit: [780, 1950],
              });
            }
          }
        }
      }
    }

    if (hero.elapsedFrames >= hero.totalFrames) {
      hero.elapsedFrames = 0;
    }
  }

  private stepIronGolemUnit(golem: InternalUnit, events: SimulationEvent[]): void {
    if (golem.elapsedFrames === 0) golem.firedPayload = false;
    golem.elapsedFrames += 1;
    if (!golem.firedPayload && golem.elapsedFrames >= golem.actionFrame) {
      golem.firedPayload = true;
      const aliveEnemies = this.units.filter((u) => u.team === 'enemy' && u.hp > 0);
      if (aliveEnemies.length > 0) {
        const target = aliveEnemies[0];
        const cbChance = this.ironGolemState?.crushingBlowPct ?? 0;
        const isCb = cbChance > 0 && this.rng.nextInt(1, 100) <= cbChance;
        let dmg = this.rng.nextInt(680, 1420) + (isCb ? Math.floor(target.hp / 6) : 0);
        dmg += this.ironGolemState?.thornsReflectDamage ?? 0;
        this.applyUnitDamage(target, golem.uid, dmg, 'physical', isCb, events);
      }
    }
    if (golem.elapsedFrames >= golem.totalFrames) golem.elapsedFrames = 0;
  }

  private buildDualMasteryHud(hero?: InternalUnit): DualMasteryHudSnapshot {
    const pDef = MASTERY_REGISTRY[this.build.primary];
    const sDef = MASTERY_REGISTRY[this.build.secondary];
    const kind = pDef.resourceKind;
    if (kind === 'arcane_heat') {
      const oc = this.arcaneHeat >= 60 && this.arcaneHeat <= 88;
      return {
        primaryId: pDef.id, primaryName: pDef.name, secondaryId: sDef.id, secondaryName: sDef.name,
        archetypeTitle: this.build.transmuter.archetypeTitle, transmuterName: this.build.transmuter.name,
        resourceKind: kind, resourceLabel: oc ? '奥术热量 [超频-2帧]' : '奥术热量',
        resourceCurrent: this.arcaneHeat, resourceMax: 100, isOverclocked: oc, corpseCount: this.corpses.length,
      };
    }
    if (kind === 'penance_fury') {
      return {
        primaryId: pDef.id, primaryName: pDef.name, secondaryId: sDef.id, secondaryName: sDef.name,
        archetypeTitle: this.build.transmuter.archetypeTitle, transmuterName: this.build.transmuter.name,
        resourceKind: kind, resourceLabel: '苦修怒气',
        resourceCurrent: this.penanceFury, resourceMax: 100, isOverclocked: this.penanceFury >= 50, corpseCount: this.corpses.length,
      };
    }
    if (kind === 'corpse_and_golem') {
      return {
        primaryId: pDef.id, primaryName: pDef.name, secondaryId: sDef.id, secondaryName: sDef.name,
        archetypeTitle: this.build.transmuter.archetypeTitle, transmuterName: this.build.transmuter.name,
        resourceKind: kind, resourceLabel: '战场亡骸池',
        resourceCurrent: this.corpses.length, resourceMax: 12, isOverclocked: this.ironGolemState !== null,
        corpseCount: this.corpses.length, ironGolemItemName: this.ironGolemState?.consumedItemName,
      };
    }
    return {
      primaryId: pDef.id, primaryName: pDef.name, secondaryId: sDef.id, secondaryName: sDef.name,
      archetypeTitle: this.build.transmuter.archetypeTitle, transmuterName: this.build.transmuter.name,
      resourceKind: 'arcane_mana', resourceLabel: '奥术法力',
      resourceCurrent: Math.round(hero?.mana ?? 960), resourceMax: hero?.maxMana ?? 960,
      isOverclocked: false, corpseCount: this.corpses.length,
    };
  }

  private stepMercUnit(merc: InternalUnit, events: SimulationEvent[]): void {
    if (merc.fhrRemaining > 0) {
      merc.fhrRemaining -= 1;
      return;
    }
    const enemySnaps = this.units
      .filter((u) => u.team === 'enemy' && u.hp > 0)
      .map((e) => this.toUnitRenderSnapshot(e, true));
    if (enemySnaps.length === 0) return;

    if (merc.elapsedFrames === 0) {
      const timing = calculateAttackTiming(merc.ias, merc.wsm, 0, CLASS_FRAME_PROFILES.act2_mercenary);
      merc.totalFrames = timing.totalFrames;
      merc.actionFrame = timing.actionFrame;
      merc.firedPayload = false;
    }
    merc.elapsedFrames += 1;

    if (!merc.firedPayload && merc.elapsedFrames >= merc.actionFrame) {
      merc.firedPayload = true;
      const front = resolveGeometryTargets('melee_front', merc.pos, enemySnaps)[0];
      const target = front ? this.units.find((u) => u.uid === front.uid) : undefined;
      if (target && stageDistance(merc.pos, target.pos) <= 3.6) {
        const isCb = this.rng.nextInt(1, 100) <= 40;
        let dmg = this.rng.nextInt(520, 1180);
        if (isCb) dmg += Math.floor(target.hp / (target.isBoss ? 8 : 4));
        this.applyUnitDamage(target, merc.uid, dmg, 'physical', isCb, events);
      }
    }
    if (merc.elapsedFrames >= merc.totalFrames) {
      merc.elapsedFrames = 0;
    }
  }

  private stepEnemyUnit(
    enemy: InternalUnit,
    hero: InternalUnit,
    merc: InternalUnit,
    events: SimulationEvent[]
  ): void {
    if (enemy.fhrRemaining > 0) {
      enemy.fhrRemaining -= 1;
      return;
    }
    if (enemy.elapsedFrames === 0) {
      enemy.firedPayload = false;
    }
    enemy.elapsedFrames += 1;

    if (!enemy.firedPayload && enemy.elapsedFrames >= enemy.actionFrame) {
      enemy.firedPayload = true;
      // 几何拦截规则：米山存活且站在前排时，优先拦截近战劈砍
      const victim = merc.hp > 0 && this.rng.nextFloat() < 0.78 ? merc : hero;
      const dmg = this.rng.nextInt(95, 215);
      victim.hp = Math.max(220, victim.hp - dmg); // 演示会话保底喝药不中断循环

      if (dmg >= victim.maxHp / 12 && this.rng.nextFloat() < 0.35) {
        const prof = victim.isHero ? CLASS_FRAME_PROFILES.sorceress : CLASS_FRAME_PROFILES.act2_mercenary;
        const fhrF = calculateHitRecoveryFrames(victim.fhr, prof);
        const wasWindup = victim.elapsedFrames > 0 && !victim.firedPayload;
        victim.fhrRemaining = fhrF;
        victim.elapsedFrames = 0;
        if (wasWindup) {
          events.push({
            type: 'HIT_RECOVERY_INTERRUPT',
            tick: this.tick,
            victimUid: victim.uid,
            victimName: victim.name,
            victimPos: { ...victim.pos },
            fhrFrames: fhrF,
            interruptedSkill: victim.activeSkillName,
          });
        }
      }
    }
    if (enemy.elapsedFrames >= enemy.totalFrames) {
      enemy.elapsedFrames = 0;
    }
  }

  private applyUnitDamage(
    target: InternalUnit,
    attackerUid: string,
    amount: number,
    element: 'lightning' | 'physical',
    isCb: boolean,
    events: SimulationEvent[]
  ): void {
    if (target.hp <= 0) return;
    const actual = Math.min(target.hp, amount);
    target.hp -= actual;
    this.recentDamage.push({ tick: this.tick, dmg: actual });

    events.push({
      type: 'DAMAGE_APPLIED',
      tick: this.tick,
      attackerUid,
      targetUid: target.uid,
      targetName: target.name,
      targetPos: { ...target.pos },
      amount: actual,
      element,
      isCrushingBlow: isCb,
    });

    if (isCb) {
      events.push({
        type: 'PRESENTATION_CUE',
        tick: this.tick,
        cue: {
          cueType: 'heavy_hitstop',
          focusPos: { ...target.pos },
          intensity: 0.7,
          visualDurationMs: 140,
          label: 'CRUSHING BLOW',
        },
      });
    }

    if (target.hp <= 0) {
      events.push({
        type: 'UNIT_KILLED',
        tick: this.tick,
        victimUid: target.uid,
        victimName: target.name,
        victimPos: { ...target.pos },
        isElite: target.isElite,
        isBoss: target.isBoss,
      });
      if (target.team === 'enemy') {
        const corpse: CorpseRenderSnapshot = {
          id: `corpse_${this.tick}_${target.uid}`,
          monsterName: target.name,
          pos: { ...target.pos },
          isElite: target.isElite,
          horked: false,
          isLightningPylon: this.build.transmuter.effectKind === 'corpse_lightning_pylon',
        };
        this.corpses.push(corpse);
        // 若主专精为苦修狂战，立即对新鲜亡骸执行【圣物搜刮（Find Item）】无视 NoDrop 二次抽 TC！
        const hork = attemptPenitentCorpseHork(this.build, target.isElite, this.rng);
        if (hork.attempted) {
          corpse.horked = true;
          if (hork.horkSuccess) {
            const lootName = hork.bonusRuneOrUniqueTier === 'high_rune'
              ? '31# 乔 (Jah) [挖尸双倍暴击]'
              : hork.bonusRuneOrUniqueTier === 'unique_item'
                ? '未鉴定的 格利风之眼 [挖尸产出]'
                : '世界之石碎片 ×2 [挖尸产出]';
            events.push({
              type: 'CORPSE_HORKED_DOUBLE_TC',
              tick: this.tick,
              corpseName: target.name,
              bonusLootName: lootName,
              triggeredExplosion: hork.triggersSacramentExplosion,
              pos: { ...target.pos },
            });
            if (hork.triggersSacramentExplosion) {
              for (const other of this.units.filter((u) => u.team === 'enemy' && u.hp > 0)) {
                other.hp = Math.max(1, other.hp - 2400);
              }
            }
          }
        }
      }
      if (target.isElite || this.rng.nextFloat() < 0.45) {
        const isRune = this.rng.nextFloat() < 0.4;
        events.push({
          type: 'LOOT_DROPPED',
          tick: this.tick,
          itemName: isRune ? '30# 贝 (Ber)' : '未鉴定的 权冠',
          quality: isRune ? 'crafted' : 'unique',
          isRune,
          dropPos: { ...target.pos },
          lp: isRune ? undefined : 2,
        });
        events.push({
          type: 'PRESENTATION_CUE',
          tick: this.tick,
          cue: {
            cueType: 'unique_beam',
            focusPos: { ...target.pos },
            intensity: 1.0,
            visualDurationMs: 900,
          },
        });
      }
    }
  }

  private evalLightRes(enemy: InternalUnit, mercAlive: boolean): { effective: number; immune: boolean } {
    let base = enemy.rawLightRes;
    const sundered = this.sunderEnabled && base >= 100;
    if (sundered) base = 95;
    const conv = mercAlive ? 85 : 0;
    const lr = enemy.lowerResistTicks > 0 ? 41 : 0;
    let working = base;
    if (base >= 100) {
      working = base - Math.floor((conv + lr) / 5);
      if (working >= 100) return { effective: working, immune: true };
    } else if (sundered) {
      working = base - Math.floor((conv + lr) / 5);
    } else {
      working = base - (conv + lr);
    }
    working = Math.max(-100, Math.min(99, working - 20)); // 格利风 -20% 电抗
    return { effective: working, immune: false };
  }

  private resolvePhase(u: InternalUnit): ActionPhase {
    if (u.hp <= 0) return 'idle';
    if (u.fhrRemaining > 0) return 'hit_stun';
    if (u.elapsedFrames <= 0) return 'idle';
    if (u.elapsedFrames < u.actionFrame) return 'windup';
    if (u.elapsedFrames === u.actionFrame) return 'active';
    return 'recovery';
  }

  private toUnitRenderSnapshot(u: InternalUnit, mercAlive: boolean): UnitRenderSnapshot {
    const res = u.team === 'enemy' ? this.evalLightRes(u, mercAlive) : { effective: 75, immune: false };
    return {
      uid: u.uid,
      name: u.name,
      assetKey: u.assetKey,
      team: u.team,
      facing: u.team === 'ally' ? 'right' : 'left',
      isHero: u.isHero,
      isMercenary: u.isMercenary,
      isElite: u.isElite,
      isBoss: u.isBoss,
      level: u.level,
      pos: { ...u.pos },
      hp: u.hp,
      maxHp: u.maxHp,
      mana: u.mana,
      maxMana: u.maxMana,
      alive: u.hp > 0,
      phase: this.resolvePhase(u),
      activeSkillName: u.activeSkillName,
      elapsedFrames: u.elapsedFrames,
      actionFrame: u.actionFrame,
      totalFrames: u.totalFrames,
      animProgress01: u.totalFrames > 0 ? Number((u.elapsedFrames / u.totalFrames).toFixed(3)) : 0,
      rawLightningResist: u.rawLightRes,
      effectiveLightningResist: res.effective,
      isLightningImmune: res.immune,
      immunityBroken: u.rawLightRes >= 100 && !res.immune,
      activeAuraKey: u.isMercenary && u.hp > 0 ? 'aura_conviction_12' : undefined,
      activeCurseKey: u.lowerResistTicks > 0 ? 'curse_lower_resist' : undefined,
    };
  }
}
