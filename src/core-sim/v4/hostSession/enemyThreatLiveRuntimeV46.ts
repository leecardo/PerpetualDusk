/**
 * PerpetualDusk V4.6 (M01) · Pure Zero-DOM Live Combat Threat Bridge
 * Connects 4-kind stacked DoTs, frontline splash (`20%` / `0.50`), block/parry graze (`0.25` / half-dur),
 * LE/FE/CE/Teleportation elite affixes, `25F` pending death burst wave-clear barrier & cross-wave half-life
 * into `shellLiveDefenseAndPotionsV4` and `shellLiveCombatDriverV4`.
 */

import type { DifficultyTierV4, RngFourStreamsStateV4, Vec6 } from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { consumeHeroTimedShieldTrackersV48 } from '../runtime/frameAilmentAndDefenseV43.js';
import { recordHostManaShieldAbsorbV492 } from '../runtime/shieldVisualFactsV492.js';
import { cleanseUniversalMostDangerousDotsV46, projectSummaryDotsFromStacksV46 } from './enemyStackedDotsAndAffixesV46.js';
import {
  clearStatusStateOnWaveChangeV42,
  computeHeroStatusModifiersV42,
  createEnemyStatusRuntimeStateV42,
  deserializeEnemyStatusCheckpointV42,
  getActiveEnemyAurasV42,
  isFrontlineSplashSourceV46,
  registerEnemyDeathAffixEventsV46,
  resolveLightningEnchantedOnHeroHitV46,
  resolveThreatPressureForDifficultyV46,
  serializeEnemyStatusCheckpointV42,
  stepPendingEnemyDeathEventsV46,
  transitionStatusAcrossContinuousWaveV46,
  tryTriggerTeleportationOnDamageV46,
  type EnemyStatusCheckpointV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type ActiveEnemyAurasV42,
  type LiveEnemyStatusUnitV42,
  type ThreatPressureConfigV46,
} from './enemyAffixAndCurseRuntimeV42.js';
import { recordCombatHeroHitAndLethalHostV44 } from './liveSessionTelemetryHostV44.js';

export interface CounterStatusCtxV42 {
  readonly enabled: boolean;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly liveUnits: readonly LiveEnemyStatusUnitV42[];
  readonly auras?: ActiveEnemyAurasV42;
  heroMods?: HeroStatusModifiersV42;
}

export function syncStatusMirrorFieldsV42(c: any, state: EnemyStatusRuntimeStateV42, mods: HeroStatusModifiersV42, heroDefense?: HeroStatusDefenseInputV42): void {
  c.enemyStatusV42 = state;
  c.heroStatusModifiersV42 = mods;
  c.arcaneWardTicks = state.arcaneWardTicks;
  c.heroAmplifyTicks = state.curses.amplify;
  if (heroDefense?.potionPoisonPenaltyMult !== undefined) c._v46PotionPoisonPenaltyMult = heroDefense.potionPoisonPenaltyMult;
}

export interface FrozenWaveStatusSnapshotV46 {
  readonly sourceKey: string | null;
  readonly clearedWaveId: string | null;
  readonly checkpoint: EnemyStatusCheckpointV42;
}

export function normalizeLiveDifficultyV46(raw: unknown): Exclude<DifficultyTierV4, 'torment'> {
  return raw === 'hell' || raw === 'torment' ? 'hell' : raw === 'nightmare' ? 'nightmare' : 'normal';
}

export function getActiveThreatPressureV46(c: any, sl: any): ThreatPressureConfigV46 {
  const diff = normalizeLiveDifficultyV46(c?.activeWaveV42?.difficulty ?? sl?.difficulty);
  return resolveThreatPressureForDifficultyV46(diff, c?._threatPressureOverrideV46);
}

export function ensureCombatStatusRuntimeModeV46(
  c: any,
  sl: any,
  startFrame = 0,
): EnemyStatusRuntimeStateV42 {
  const pressure = getActiveThreatPressureV46(c, sl);
  const wantStacked = pressure.enableStackedDots;
  const cur: EnemyStatusRuntimeStateV42 | undefined = c?.enemyStatusV42;
  if (!cur) {
    return createEnemyStatusRuntimeStateV42(startFrame, { stackedModeV46: wantStacked });
  }
  if (Boolean(cur.stackedModeV46) === wantStacked) return cur;
  if (!c?.activeWaveV42 && !cur.stackedModeV46 && Object.keys(cur.dots ?? {}).length > 0) return cur;
  if (!wantStacked) return createEnemyStatusRuntimeStateV42(cur.frame, { stackedModeV46: false });
  return Object.freeze({
    ...createEnemyStatusRuntimeStateV42(cur.frame, { stackedModeV46: true }),
    curses: cur.curses,
    arcaneWardTicks: cur.arcaneWardTicks,
    wardCooldownTicks: cur.wardCooldownTicks,
    electricThornsIcdByEnemyId: cur.electricThornsIcdByEnemyId,
  });
}

export function buildWaveThreatSourceKeyV46(waveMeta: any): string | null {
  if (!waveMeta || typeof waveMeta !== 'object') return null;
  const kind = waveMeta.lootContextV42?.sourceKind ?? 'waypoint';
  const nodeId = String(waveMeta.nodeId ?? '');
  const diff = normalizeLiveDifficultyV46(waveMeta.difficulty);
  const wt = diff === 'hell' ? Number(waveMeta.tormentTier ?? 0) : 0;
  if (!nodeId) return null;
  return `${kind}:${nodeId}:${diff}:wt${wt}`;
}

export function hasPendingWaveDeathEventsV46(c: any): boolean {
  return (c?.enemyStatusV42?.pendingDeathEventsV46?.length ?? 0) > 0;
}

export function resolvePlagueWardOnHitCleanseV46(params: {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly streams: RngFourStreamsStateV4;
  readonly currentFrame: number;
  readonly chance: number;
  readonly icdHolder: Record<string, any>;
}): { readonly state: EnemyStatusRuntimeStateV42; readonly streams: RngFourStreamsStateV4; readonly cleansed: boolean } {
  const { state, streams, currentFrame, chance, icdHolder } = params;
  if (chance <= 0 || currentFrame < Number(icdHolder._v46PlagueWardCleanseIcdUntilFrame ?? 0)) {
    return { state, streams, cleansed: false };
  }
  const hasDots = state.stackedModeV46 ? (state.dotStacksV46?.length ?? 0) > 0 : Object.keys(state.dots ?? {}).length > 0;
  if (!hasDots) return { state, streams, cleansed: false };
  const r = rollChanceV4(streams, 'triggerAndProc', Math.min(1, chance));
  if (!r.hit) return { state, streams: r.streams, cleansed: false };
  icdHolder._v46PlagueWardCleanseIcdUntilFrame = currentFrame + 125;
  if (state.stackedModeV46) {
    const cl = cleanseUniversalMostDangerousDotsV46(state.dotStacksV46 ?? [], 1);
    if (!cl.removed.length) return { state, streams: r.streams, cleansed: false };
    return {
      state: Object.freeze({ ...state, dotStacksV46: cl.stacks, dots: projectSummaryDotsFromStacksV46(cl.stacks) }),
      streams: r.streams,
      cleansed: true,
    };
  }
  const firstKey = Object.keys(state.dots ?? {})[0];
  if (!firstKey) return { state, streams: r.streams, cleansed: false };
  const nextDots = { ...state.dots } as Record<string, any>;
  delete nextDots[firstKey];
  return { state: Object.freeze({ ...state, dots: Object.freeze(nextDots) }), streams: r.streams, cleansed: true };
}

export function buildHeroDefenseInputV46(st: any, branchDr = 0, w?: SimBattleWorldV4): HeroStatusDefenseInputV42 {
  const res = st?.v41Res ?? [0, 0, 0, 0, 0, 0];
  const uncapped: Vec6 = typeof st?.uncapped_fire_resist === 'number'
    ? [
        res[0] ?? 0,
        st.uncapped_fire_resist,
        st.uncapped_cold_resist ?? res[2] ?? 0,
        st.uncapped_lightning_resist ?? res[3] ?? 0,
        st.uncapped_poison_resist ?? res[4] ?? 0,
        st.uncapped_magic_resist ?? st.magic_resist ?? res[5] ?? 0,
      ]
    : [res[0] ?? 0, res[1] ?? 0, res[2] ?? 0, res[3] ?? 0, res[4] ?? 0, res[5] ?? 0];
  const maxResCaps: Vec6 = [
    50,
    Number(st?.max_fire_resist_cap ?? 75),
    Number(st?.max_cold_resist_cap ?? 75),
    Number(st?.max_lightning_resist_cap ?? 75),
    Number(st?.max_poison_resist_cap ?? 75),
    Number(st?.max_magic_resist_cap ?? 75),
  ];
  const hAny = (w?.hero ?? {}) as Record<string, any>;
  const frameNow = w?.frame ?? 0;
  const tempChillImmune = (hAny.tempChillImmuneEndFrame ?? 0) > frameNow;
  const fadeActive = Boolean(w?.build && w.build.primaryMasteryId === '6C' && (
    (w.hero?.shadowClonesV46 && frameNow < w.hero.shadowClonesV46.endFrame && w.hero.shadowClonesV46.count > 0) ||
    (w.hero?.fade6CEndFrameV46 ?? 0) > frameNow || evaluateSkillPoolsV4(w.build, w.hero?.softSkills).awakeningUnlocked
  ));
  const weakenExtraRed = (w?.hero?.v46Stats?.hexWeakenExtraEnemyDotRedPct ?? 0) > 0 &&
    w?.enemies?.some((e) => e.life > 0 && e.hexBrandsV46?.some((b) => b.kind === 'weaken' && b.endFrame > frameNow))
      ? w!.hero.v46Stats!.hexWeakenExtraEnemyDotRedPct
      : 0;
  return {
    uncappedResistances: uncapped,
    maxResCaps,
    armor: st?.totalDefense ?? st?.defense ?? 0,
    physDr: st?.v41PhysDr ?? (st?.damage_reduced_pct || 0) / 100,
    genericDr: branchDr / 100,
    basePhysVuln: st?.v41PhysVuln ?? 0,
    dotMitigationPct: Number(st?.v46_dot_mitigation ?? hAny.dotMitigationPct ?? 0),
    gearDotMitigationPct: Number(st?.v46_gear_dot_mitigation ?? w?.hero?.v46Stats?.gearDotMitigationRatio ?? 0),
    masteryDotMitigationPct: Number(st?.v46_mastery_dot_mitigation ?? 0) + Number(hAny.masteryDotMitigationPct ?? 0) / 100,
    buffDotMitigationPct: Number(st?.v46_buff_dot_mitigation ?? hAny.buffDotMitigationPct ?? 0) + weakenExtraRed,
    dotDurationRedPct: Number(st?.v46_dot_duration_red ?? hAny.dotDurationRedPct ?? 0),
    dotDurationRedByKind: st?.v46_dot_duration_red_by_kind,
    curseResistPct: Number(st?.v46_curse_resist ?? w?.hero?.v46Stats?.curseResistRatio ?? 0) + Number(hAny.curseResistPct ?? 0) / 100,
    chillImmune: Boolean(st?.v46_chill_immune || hAny.chillImmune || tempChillImmune),
    frostbiteSlowRedPct: Number(st?.v46_frostbite_slow_red ?? hAny.frostbiteSlowRedPct ?? 0),
    frostbiteManaRedPct: Number(st?.v46_frostbite_mana_red ?? hAny.frostbiteManaRedPct ?? 0),
    burnArmorMeltMult: Number(st?.v46_burn_armor_melt_mult ?? 1.0),
    burnShieldDrainMult: Number(st?.v46_burn_shield_drain_mult ?? hAny.burnShieldDrainMult ?? 1.25),
    maxBleedStacksDelta: Number(st?.v46_max_bleed_stacks_delta ?? 0),
    bleedActionAmpImmune: Boolean(
      st?.v46_bleed_action_amp_immune || hAny.bleedActionAmpImmune ||
      (fadeActive && (st?.v46_bleed_amp_immune_on_fade || w?.hero.v46Stats?.bleedActionAmpImmuneOnFade))
    ),
    potionPoisonPenaltyMult: Number(st?.v46_potion_poison_penalty_mult ?? 1.0),
    manaShieldRatio: Number(st?.v41_mana_shield_ratio ?? st?.meditation_es_ratio ?? w?.hero.manaShieldRatio ?? 0),
    manaTacticalFloor: Number(w?.hero.manaTacticalFloor ?? 0),
  };
}

export function toLiveEnemyStatusUnitV46(e: any): LiveEnemyStatusUnitV42 {
  const affixIds = Array.isArray(e?.affixIds) ? e.affixIds : Array.isArray(e?.affixes) ? e.affixes : undefined;
  return {
    id: String(e?.id ?? e?.uid ?? ''),
    name: typeof e?.name === 'string' ? e.name : undefined,
    hp: Number(e?.hp ?? 0),
    maxHp: typeof e?.maxHp === 'number' ? e.maxHp : undefined,
    lvl: e?.lvl,
    atkDmg: Number(e?.atkDmg ?? 0),
    combatRole: e?.combatRole,
    isUber: Boolean(e?.isUber),
    isUberMephisto: Boolean(e?.isUberMephisto),
    convictionStrip: e?.convictionStrip,
    affixIds,
    cursePool: e?.cursePool,
    curseChance: e?.curseChance,
    dotKind: e?.dotKind,
    altDotKind: e?.altDotKind,
    dotChance: e?.dotChance,
    electricThorns: e?.electricThorns,
    manaBurnPct: e?.manaBurnPct,
  };
}

export function freezeWaveClearStatusTransitionV46(c: any, sl: any): void {
  if (!c) return;
  const activeWave = c.activeWaveV42;
  const sourceKey = buildWaveThreatSourceKeyV46(activeWave);
  const diff = normalizeLiveDifficultyV46(activeWave?.difficulty ?? sl?.difficulty);
  if (!c.enemyStatusV42 || diff === 'normal' || !sourceKey) {
    if (sl) sl.waveStatusV46 = null;
    return;
  }
  const clearedWaveId = String(activeWave?.waveId ?? '');
  if (clearedWaveId && c._v46LastHalvedWaveId === clearedWaveId) {
    return;
  }
  const extraHero = Number(c._v46ExtraWaveHeroCleanse ?? 0);
  const extraMerc = Number(c._v46ExtraWaveMercCleanse ?? 0);
  const transitioned = transitionStatusAcrossContinuousWaveV46(c.enemyStatusV42, {
    preserveHeroWard: false,
    extraHeroCleanseCount: extraHero,
    extraMercCleanseCount: extraMerc,
  });
  c.enemyStatusV42 = transitioned;
  c.arcaneWardTicks = transitioned.arcaneWardTicks;
  c.heroAmplifyTicks = transitioned.curses.amplify;
  c._v46LastHalvedWaveId = clearedWaveId || null;
  c._v46StatusSourceKey = sourceKey;
  if (sl) {
    const frozen: FrozenWaveStatusSnapshotV46 = {
      sourceKey,
      clearedWaveId: clearedWaveId || null,
      checkpoint: serializeEnemyStatusCheckpointV42(transitioned),
    };
    sl.waveStatusV46 = frozen;
  }
}

export function restoreCombatStatusFromSlotSnapshotV46(c: any, sl: any): void {
  if (!c || !sl) return;
  const snap = sl.waveStatusV46 as FrozenWaveStatusSnapshotV46 | null | undefined;
  if (!snap || !snap.checkpoint) {
    if (c.enemyStatusV42) {
      c.enemyStatusV42 = clearStatusStateOnWaveChangeV42(c.enemyStatusV42);
      c.arcaneWardTicks = 0;
      c.heroAmplifyTicks = 0;
    }
    c._v46LastHalvedWaveId = null;
    c._v46StatusSourceKey = null;
    return;
  }
  const restored = deserializeEnemyStatusCheckpointV42(snap.checkpoint);
  c.enemyStatusV42 = restored;
  c.arcaneWardTicks = restored.arcaneWardTicks;
  c.heroAmplifyTicks = restored.curses.amplify;
  c._v46LastHalvedWaveId = snap.clearedWaveId;
  c._v46StatusSourceKey = snap.sourceKey;
}

export function applyWaveSpawnStatusTransitionV46(combat: any, prevWaveMeta: any, nextWaveMeta: any): void {
  if (!combat) return;
  const nextDiff = normalizeLiveDifficultyV46(nextWaveMeta?.difficulty);
  const wantStacked = resolveThreatPressureForDifficultyV46(nextDiff, combat._threatPressureOverrideV46).enableStackedDots;
  const prevKey = combat._v46StatusSourceKey ?? buildWaveThreatSourceKeyV46(prevWaveMeta);
  const nextKey = buildWaveThreatSourceKeyV46(nextWaveMeta);

  if (!combat.enemyStatusV42) {
    combat.enemyStatusV42 = createEnemyStatusRuntimeStateV42(combat.tick ?? 0, { stackedModeV46: wantStacked });
    combat._v46StatusSourceKey = nextKey;
    return;
  }

  if (!wantStacked || !prevKey || !nextKey || prevKey !== nextKey) {
    combat.enemyStatusV42 = clearStatusStateOnWaveChangeV42(combat.enemyStatusV42, { keepStackedModeV46: wantStacked });
    combat.arcaneWardTicks = 0;
    combat.heroAmplifyTicks = 0;
    combat._v46LastHalvedWaveId = null;
    combat._v46StatusSourceKey = nextKey;
    return;
  }

  const prevWaveId = String(prevWaveMeta?.waveId ?? '');
  if (!prevWaveId || combat._v46LastHalvedWaveId !== prevWaveId) {
    const transitioned = transitionStatusAcrossContinuousWaveV46(combat.enemyStatusV42, {
      preserveHeroWard: false,
      extraHeroCleanseCount: Number(combat._v46ExtraWaveHeroCleanse ?? 0),
      extraMercCleanseCount: Number(combat._v46ExtraWaveMercCleanse ?? 0),
    });
    combat.enemyStatusV42 = transitioned;
    combat.arcaneWardTicks = 0;
    combat.heroAmplifyTicks = 0;
    combat._v46LastHalvedWaveId = prevWaveId || null;
  }
  combat._v46StatusSourceKey = nextKey;
}

export function syncEnemyDamageAffixesAndDeathsV46(
  c: any,
  sl: any,
  w?: SimBattleWorldV4,
): void {
  if (!c || !Array.isArray(c.enemies)) return;
  const pressure = getActiveThreatPressureV46(c, sl);
  if (!pressure.enableReworkedAffixes || !pressure.enableStackedDots) return;
  let state = ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0);
  const wt = (normalizeLiveDifficultyV46(c.activeWaveV42?.difficulty ?? sl?.difficulty) === 'hell'
    ? Math.max(0, Math.min(3, Math.floor(Number(c.activeWaveV42?.tormentTier ?? sl?.hellTormentTier ?? 0))))
    : 0) as 0 | 1 | 2 | 3;

  for (const e of c.enemies) {
    if (!e) continue;
    const affixes = Array.isArray(e.affixIds) ? e.affixIds : Array.isArray(e.affixes) ? e.affixes : [];
    const simE = w?.enemies.find((x) => x.id === e.id) as Record<string, any> | undefined;
    if (e.hp > 0 && affixes.includes('teleportation')) {
      const noBlink = Boolean(simE && (simE.hexNoBlinkUntilFrame ?? 0) > (w?.frame ?? 0));
      const tp = tryTriggerTeleportationOnDamageV46({
        state,
        enemy: { id: String(e.id), hp: Number(e.hp), maxHp: Number(e.maxHp || e.hp), affixIds: affixes },
        tormentTier: wt,
        noBlinkLocked: noBlink,
      });
      state = tp.state;
      if (tp.triggered) {
        e.hp = tp.nextEnemyHp;
        if (simE) simE.life = tp.nextEnemyHp;
      }
    } else if (e.hp <= 0 && !e._v46DeathAffixRegistered) {
      e._v46DeathAffixRegistered = true;
      state = registerEnemyDeathAffixEventsV46(state, toLiveEnemyStatusUnitV46(e), c.tick ?? 0);
    }
  }
  c.enemyStatusV42 = state;
}

export function applyHeroHitLightningEnchantedBoltsV46(params: {
  readonly c: any;
  readonly sl: any;
  readonly heroSt: any;
  readonly hitTargets: readonly any[];
  readonly hitTargetIdsWithDamage: ReadonlySet<string>;
  readonly isMeleeCast: boolean;
  readonly brDr: number;
  readonly w?: SimBattleWorldV4;
}): void {
  const { c, sl, heroSt, hitTargets, hitTargetIdsWithDamage, isMeleeCast, brDr, w } = params;
  const pressure = getActiveThreatPressureV46(c, sl);
  if (!pressure.enableReworkedAffixes || !pressure.enableStackedDots || c.hero.hp <= 0) return;

  let state = ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0);
  const heroDefense = buildHeroDefenseInputV46(heroSt, brDr, w);
  const liveUnits = (Array.isArray(c.enemies) ? c.enemies : []).filter((x: any) => x && x.hp > 0).map(toLiveEnemyStatusUnitV46);
  const mods = computeHeroStatusModifiersV42(state, heroDefense, liveUnits);

  for (const tgt of hitTargets) {
    if (!tgt || c.hero.hp <= 0 || !hitTargetIdsWithDamage.has(String(tgt.id))) continue;
    const affs = Array.isArray(tgt.affixIds) ? tgt.affixIds : Array.isArray(tgt.affixes) ? tgt.affixes : [];
    if (!affs.includes('lightning_enchanted')) continue;
    const simE = w?.enemies.find((x) => x.id === tgt.id) as Record<string, any> | undefined;
    const confused = Boolean(simE && (simE.mindVeilConfuseEndFrame ?? 0) > (w?.frame ?? 0));
    const hpBefore = c.hero.hp;
    const res = resolveLightningEnchantedOnHeroHitV46({
      state,
      currentFrame: c.tick ?? 0,
      isMeleeHit: isMeleeCast,
      leTriggerChanceMult: confused ? 0.5 : 1.0,
      streams: (w ?? c).rng,
      heroHp: hpBefore,
      heroShield: c.hero.absorbShield ?? 0,
      heroMana: c.hero.mana ?? 0,
      heroDefense,
      mods,
      enemy: toLiveEnemyStatusUnitV46(tgt),
    });
    state = res.state;
    if (res.streams) {
      if (w?.rng) w.rng = res.streams;
      else c.rng = res.streams;
    }
    if (res.triggered) {
      const shieldBeforeLe = c.hero.absorbShield ?? 0;
      const manaBeforeLe = c.hero.mana ?? 0;
      c.hero.hp = res.nextHeroHp;
      c.hero.absorbShield = res.nextHeroShield;
      c.hero.mana = c.hero.mp = res.nextHeroMana;
      consumeHeroTimedShieldTrackersV48(w, Math.max(0, shieldBeforeLe - (c.hero.absorbShield ?? 0)), c.hero.absorbShield ?? 0);
      if ((heroDefense.manaShieldRatio ?? 0) > 0 && manaBeforeLe - res.nextHeroMana > 1e-6) {
        recordHostManaShieldAbsorbV492(w, manaBeforeLe - res.nextHeroMana, res.nextHeroMana, w?.hero.manaTacticalFloor ?? 0);
      }
      if (w) {
        w.hero.life = c.hero.hp;
        w.hero.shield = c.hero.absorbShield;
        w.hero.mana = c.hero.mana;
      }
      recordCombatHeroHitAndLethalHostV44(
        c,
        hpBefore,
        c.hero.hp,
        'light',
        `${String(tgt.name || '闪电强化精英')}·充能弹`,
        tgt,
        affs,
      );
    }
  }
  c.enemyStatusV42 = state;
}

export function stepFramePendingDeathBurstsLiveV46(
  c: any,
  sl: any,
  heroSt: any,
  brDr: number,
  w?: SimBattleWorldV4,
): void {
  if (!hasPendingWaveDeathEventsV46(c) || c.hero.hp <= 0) return;
  const state = ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0);
  const heroDefense = buildHeroDefenseInputV46(heroSt, brDr, w);
  const liveUnits = (Array.isArray(c.enemies) ? c.enemies : []).filter((x: any) => x && x.hp > 0).map(toLiveEnemyStatusUnitV46);
  const mods = computeHeroStatusModifiersV42(state, heroDefense, liveUnits);
  const stepped = stepPendingEnemyDeathEventsV46({
    state,
    currentFrame: c.tick ?? 0,
    heroHp: c.hero.hp,
    heroMaxHp: c.hero.maxHp,
    heroShield: c.hero.absorbShield ?? 0,
    heroMana: c.hero.mana ?? 0,
    heroDefense,
    mods,
  });
  if (stepped.resolvedEvents.length === 0) return;
  let runningHp = c.hero.hp;
  for (const ev of stepped.resolvedEvents) {
    const nextHp = Math.max(0, runningHp - ev.lifeLost);
    const label = ev.event.kind === 'fire_enchanted_burst'
      ? `${ev.event.sourceName}·熔火余烬爆炸`
      : `${ev.event.sourceName}·寒霜新星`;
    recordCombatHeroHitAndLethalHostV44(
      c,
      runningHp,
      nextHp,
      ev.element,
      label,
      { name: label, attackElement: ev.element, affixIds: ev.event.affixIds },
      ev.event.affixIds,
      'death_burst',
    );
    runningHp = nextHp;
  }
  const shieldBeforeBurst = c.hero.absorbShield ?? 0;
  const manaBeforeBurst = c.hero.mana ?? 0;
  c.hero.hp = stepped.heroHp;
  c.hero.absorbShield = stepped.heroShield;
  c.hero.mana = c.hero.mp = stepped.heroMana;
  consumeHeroTimedShieldTrackersV48(w, Math.max(0, shieldBeforeBurst - (c.hero.absorbShield ?? 0)), c.hero.absorbShield ?? 0);
  if ((heroDefense.manaShieldRatio ?? 0) > 0 && manaBeforeBurst - stepped.heroMana > 1e-6) {
    recordHostManaShieldAbsorbV492(w, manaBeforeBurst - stepped.heroMana, stepped.heroMana, w?.hero.manaTacticalFloor ?? 0);
  }
  if (w) {
    w.hero.life = c.hero.hp;
    w.hero.shield = c.hero.absorbShield;
    w.hero.mana = c.hero.mana;
  }
  const nextMods = computeHeroStatusModifiersV42(stepped.state, heroDefense, liveUnits);
  c.enemyStatusV42 = stepped.state;
  c.heroStatusModifiersV42 = nextMods;
  c.arcaneWardTicks = stepped.state.arcaneWardTicks;
  c.heroAmplifyTicks = stepped.state.curses.amplify;
}

export function shouldGenerateFrontlineSplashV46(c: any, sl: any, enemy: any): boolean {
  if (enemy?.pierceAllies) return false;
  const pressure = getActiveThreatPressureV46(c, sl);
  if (!pressure.enableFrontlineSplash) return false;
  const affs = Array.isArray(enemy?.affixIds) ? enemy.affixIds : Array.isArray(enemy?.affixes) ? enemy.affixes : undefined;
  return isFrontlineSplashSourceV46({ combatRole: enemy?.combatRole, affixIds: affs });
}


export function recordHeroDotStepHitsV46(c: any, hpBefore: number, stepRes: any, curState: EnemyStatusRuntimeStateV42): void {
  const totalLost = hpBefore - Number(stepRes?.heroHp ?? hpBefore);
  if (!(totalLost > 0)) return;
  const ticks: readonly any[] = Array.isArray(stepRes?.dotTicks) ? stepRes.dotTicks.filter((t: any) => (t?.lifeLost ?? t?.mitigatedDamage ?? 0) > 0) : [];
  if (ticks.length <= 1) {
    const attrib = stepRes?.lethalAttributionV46;
    const t0 = ticks[0];
    const dotKind = attrib?.dotKind ?? t0?.kind ?? (curState.dots.poison ? 'poison' : curState.dots.burn ? 'burn' : curState.dots.frostbite ? 'frostbite' : 'bleed');
    const dotEl = attrib?.element ?? t0?.element ?? (dotKind === 'poison' ? 'poison' : dotKind === 'burn' ? 'fire' : dotKind === 'frostbite' ? 'cold' : 'phys');
    recordCombatHeroHitAndLethalHostV44(
      c, hpBefore, stepRes.heroHp, dotEl, `${attrib?.sourceName ?? t0?.sourceName ?? '持续异常伤害'}·持续异常`,
      undefined, undefined, 'dot', dotKind,
    );
    return;
  }
  const tickSum = ticks.reduce((s, t) => s + Number(t.lifeLost ?? t.mitigatedDamage ?? 0), 0);
  let runningHp = hpBefore;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i];
    const share = i === ticks.length - 1 ? runningHp - stepRes.heroHp : (totalLost * Number(t.lifeLost ?? t.mitigatedDamage ?? 0)) / Math.max(1, tickSum);
    const nextHp = Math.max(stepRes.heroHp, runningHp - share);
    const dk = t.kind ?? 'poison';
    const el = t.element ?? (dk === 'poison' ? 'poison' : dk === 'burn' ? 'fire' : dk === 'frostbite' ? 'cold' : 'phys');
    recordCombatHeroHitAndLethalHostV44(
      c, runningHp, nextHp, el, `${t.sourceName ?? '持续异常伤害'}·持续异常`,
      undefined, undefined, 'dot', dk,
    );
    runningHp = nextHp;
  }
}

export { getActiveEnemyAurasV42 };
