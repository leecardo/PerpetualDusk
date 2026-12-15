/**
 * V3 Independent Allied Units: Summons & Formations, Dual-Clock Sentries/Traps & Mercenaries
 * (`src/core-sim/v3/unitsAndSummons.ts`)
 *
 * Implements Q49, Q50, Q51, Q52 across BUILD_V3_COMBAT.md, ROUTES.md §独立单位, and ITEMS.md §作用域裁决:
 *  - Summons (`召唤`):
 *      * Capacity: `min(12, 6 + floor(command / 20) + bonusCap)` (`基容量6，统御每20点+1，硬顶12`)
 *      * 3 Archetypes:
 *          - `skeleton` (`骷髅`): cost 1, period 25F, base `.32S` phys, life `.35 * heroBareLife`, flat eff `.35`
 *          - `wolf` (`狼`): cost 2, period 20F, base `.45S` phys, life `.50 * heroBareLife`, flat eff `.45`
 *          - `golem` (`魔像`): cost 6, period 35F, base `2.4S` phys, life `2.0 * heroBareLife`, flat eff `1.0`
 *      * Strict Whitelist Inheritance (`Q50`): ONLY `summon` / `construct` / `aura_team` scoped effects;
 *        NEVER inherits hero's local ED, self inc/more, crit, ias/fcr, leech, sub-conversion, or triggers
 *      * 5 Formations (`legion | elite | balanced | guardian | custom`) + capacity reduction dismissal
 *        (`按低优先级、最新先遣散，不产尸`)
 *  - Sentries / Traps (`机关`, `Q51`):
 *      * Dual clocks: Deploy base 14F on `deploy_speed` Standard IAS table (non-attack!); independent firing
 *        period `ceil(base / max(0.25, 1 + trapIas)) >= 3F`, finite lifetime, hard cap `4`, 0 summon capacity used
 *      * Whitelist: ONLY `trap` / `construct` / `aura_team`; auto-fire reads P slot `G`, overload reads Q slot `G`
 *  - Mercenaries (`佣兵`, `Q52`):
 *      * Aligned with `data/mercenaries.json` 4 IDs (`act1_rogue`, `act2_desert`, `act3_ironwolf`, `act5_barbarian`)
 *      * Same level as hero, bare life `× [1.0, 1.4, 1.0, 1.6]`, 0 summon capacity used
 *      * Isolated equipment (`merc_weapon`, `merc_off_hand` [A3 shield only], `merc_helm`, `merc_armor`),
 *        weapon family enforcement & unequipped-weapon block (`卸佣兵武器不能继续按旧W攻击`),
 *        removing hero spell gear NEVER changes A3 bare spell (`S = 20 + 4L`)
 *      * A2 Might `+15%` melee team aura, A3 `+10` all-res team aura, A5 `75F` taunt (`2` enemies, `25F`),
 *        `+25%` `inc` vs marked target, `2%/s` regen while alive, downed stops aura, revives at camp for gold
 *  - Unified Ally Target Selector: Marked living enemy first -> nearest -> `unitId` code-point ascending.
 */

import {
  calcActionFramesV3,
  calcPeriodicIntervalFramesV3,
  getWeaponBaseFramesByIdV3,
  UNARMED_BASE_FRAMES_V3,
} from './breakpoints';
import { WeaponHandStatsV3, zeroVec6 } from './combatMath';
import { compareCodePointsV3 } from './cryptoSha256';
import { DefinitionRegistryV3 } from './definitions';
import { calcSkillGrowthFactorGV3 } from './pointsAndPools';
import {
  ELEMENT_ORDER_V3,
  ElementV3,
  EquipSlotV3,
  ItemInstanceV3,
  NormalizedEffectV3,
  Vec6,
} from './types';

export const SUMMON_BASE_CAPACITY_V3 = 6 as const;
export const SUMMON_HARD_CAPACITY_CAP_V3 = 12 as const;
export const SENTRY_HARD_CAP_V3 = 4 as const;

export type SummonKindV3 = 'skeleton' | 'wolf' | 'golem';
export type SummonFormationModeV3 = 'legion' | 'elite' | 'balanced' | 'guardian' | 'custom';
export type MercenaryArchetypeIdV3 =
  | 'act1_rogue'
  | 'act2_desert'
  | 'act3_ironwolf'
  | 'act5_barbarian';

export interface SummonArchetypeSpecV3 {
  kind: SummonKindV3;
  capacityCost: number;
  baseAttackPeriodFrames: number;
  basePhysSpellScaleCoeff: number;
  bareLifeMultiplier: number;
  addedFlatEffectiveness: number;
  baseCritChanceRatio: number;
}

export const SUMMON_ARCHETYPES_V3: Readonly<Record<SummonKindV3, SummonArchetypeSpecV3>> = {
  skeleton: {
    kind: 'skeleton',
    capacityCost: 1,
    baseAttackPeriodFrames: 25,
    basePhysSpellScaleCoeff: 0.32,
    bareLifeMultiplier: 0.35,
    addedFlatEffectiveness: 0.35,
    baseCritChanceRatio: 0.05,
  },
  wolf: {
    kind: 'wolf',
    capacityCost: 2,
    baseAttackPeriodFrames: 20,
    basePhysSpellScaleCoeff: 0.45,
    bareLifeMultiplier: 0.50,
    addedFlatEffectiveness: 0.45,
    baseCritChanceRatio: 0.05,
  },
  golem: {
    kind: 'golem',
    capacityCost: 6,
    baseAttackPeriodFrames: 35,
    basePhysSpellScaleCoeff: 2.40,
    bareLifeMultiplier: 2.00,
    addedFlatEffectiveness: 1.00,
    baseCritChanceRatio: 0.05,
  },
};

/** Hero bare life at level L (initial 10 Vit, zero gear/allocated inflation) per COMBAT.md §5 & ROUTES.md §独立单位 */
export function calcHeroBareLifeV3(level: number): number {
  const lv = Math.max(1, Math.min(99, Math.floor(level)));
  return 80 + 8 * lv + 4 * 10;
}

export function calcHeroBareSpellScaleSV3(level: number): number {
  const lv = Math.max(1, Math.min(99, Math.floor(level)));
  return 20 + 4 * lv;
}

export function calcSummonCapacityV3(commandAttr: number, bonusCapCount = 0): number {
  const cmdBonus = Math.floor((Math.max(0, commandAttr) + 1e-12) / 20);
  const raw = SUMMON_BASE_CAPACITY_V3 + cmdBonus + Math.floor(bonusCapCount);
  return Math.min(SUMMON_HARD_CAPACITY_CAP_V3, Math.max(0, raw));
}

export interface CompiledSummonWhitelistProfileV3 {
  summonIasRatio: number;
  golemIasRatio: number;
  summonLifeIncRatio: number;
  summonResBonusPctPts: Vec6;
  summonCritChanceBonusRatio: number;
  personalPiercePctPts: Vec6;
  activeSunders: Partial<Record<ElementV3, boolean>>;
  /** Strictly whitelisted effects (`summon`, `construct`, `aura_team`) passed to damage engine */
  combatEffects: NormalizedEffectV3[];
}

/**
 * Enforces Q50 strict summon whitelist inheritance:
 * ONLY effects scoped to `summon`, `construct`, or `aura_team` (or explicit summon keys) are inherited.
 * Hero's `local_ed`, `self` damage/crit/ias/fcr/leech/triggers are 100% excluded.
 */
export function compileSummonWhitelistProfileV3(
  heroEffects: readonly NormalizedEffectV3[]
): CompiledSummonWhitelistProfileV3 {
  let summonIasRatio = 0;
  let golemIasRatio = 0;
  let summonLifeIncRatio = 0;
  const summonResBonusPctPts = zeroVec6();
  let summonCritChanceBonusRatio = 0;
  const personalPiercePctPts = zeroVec6();
  const activeSunders: Partial<Record<ElementV3, boolean>> = {};
  const combatEffects: NormalizedEffectV3[] = [];
  const seen = new Set<string>();

  for (const eff of heroEffects) {
    if (seen.has(eff.id)) continue;

    const isExplicitSummonKey =
      eff.key === 'dmg_summon' ||
      eff.key === 'dmg_construct' ||
      eff.key === 'summon_ias' ||
      eff.key === 'golem_ias' ||
      eff.key === 'summon_life' ||
      eff.key === 'summon_res_all' ||
      eff.key === 'summon_crit_chance' ||
      eff.key.startsWith('flat_summon_');

    const isWhitelistedScope =
      eff.scope === 'summon' || eff.scope === 'construct' || eff.scope === 'aura_team';

    if (!isExplicitSummonKey && !isWhitelistedScope) {
      continue;
    }
    // Never inherit hero trigger/local_ed/leech even if mis-tagged
    if (
      eff.key === 'local_ed' ||
      eff.key === 'attack_leech' ||
      eff.key === 'spell_leech' ||
      eff.op === 'trigger'
    ) {
      continue;
    }

    seen.add(eff.id);
    const pctPts = eff.unit === 'pct_point' ? eff.rawValue : eff.normalizedValue * 100;

    if (eff.key === 'summon_ias') {
      summonIasRatio += eff.normalizedValue;
    } else if (eff.key === 'golem_ias') {
      golemIasRatio += eff.normalizedValue;
    } else if (eff.key === 'summon_life') {
      summonLifeIncRatio += eff.normalizedValue;
    } else if (eff.key === 'summon_res_all') {
      for (let i = 0; i < 6; i++) summonResBonusPctPts[i] += pctPts;
    } else if (eff.key === 'res_all' && isWhitelistedScope) {
      for (let i = 0; i < 6; i++) summonResBonusPctPts[i] += pctPts;
    } else if (eff.key === 'summon_crit_chance') {
      summonCritChanceBonusRatio += eff.normalizedValue;
      combatEffects.push({
        ...eff,
        key: 'crit_chance',
        op: 'flat',
      });
    } else {
      let handledResOrPierce = false;
      for (let i = 0; i < 6; i++) {
        const el = ELEMENT_ORDER_V3[i];
        if (eff.key === `res_${el}` && isWhitelistedScope) {
          summonResBonusPctPts[i] += pctPts;
          handledResOrPierce = true;
        } else if (eff.key === `pierce_${el}` && (eff.scope === 'summon' || eff.scope === 'construct')) {
          personalPiercePctPts[i] += pctPts;
          handledResOrPierce = true;
        } else if (eff.key === `sunder_${el}` && eff.scope === 'summon' && eff.normalizedValue > 0) {
          activeSunders[el] = true;
          handledResOrPierce = true;
        }
      }
      if (!handledResOrPierce) {
        combatEffects.push(eff);
      }
    }
  }

  return {
    summonIasRatio,
    golemIasRatio,
    summonLifeIncRatio,
    summonResBonusPctPts,
    summonCritChanceBonusRatio,
    personalPiercePctPts,
    activeSunders,
    combatEffects,
  };
}

export interface SummonUnitInstanceV3 {
  unitId: string;
  ownerId: string;
  kind: SummonKindV3;
  creationOrder: number;
  capacityCost: number;
  maxLife: number;
  currentLife: number;
  currentWard?: number;
  wardCap?: number;
  attackPeriodFrames: number;
  nextAttackFrame: number;
  basePhysDamage: number;
  addedFlatEffectiveness: number;
  effectiveSlvl: number;
  growthG: number;
  resistancesPctPts: Vec6;
  damageMultiplierBonus: number;
  x: number;
  y: number;
}

export interface FormationUnlockRulesV3 {
  unlockedKinds: ReadonlySet<SummonKindV3>;
  maxWolfCount?: number;
  maxGolemCount?: number;
  golemForbidden?: boolean;
  soloGolemOnly?: boolean;
  golemBaseDamageMult?: number;
}

export interface CustomFormationOrderEntryV3 {
  kind: SummonKindV3;
  count: number;
}

export interface PlannedFormationResultV3 {
  mode: SummonFormationModeV3;
  totalCapacity: number;
  usableCapacity: number;
  plannedKinds: SummonKindV3[];
  totalPlannedCost: number;
  skippedIllegalEntries: string[];
  emptyPlanWarning: boolean;
}

/**
 * Computes auto-formation unit list for the 5 formation modes (`军团/精锐/均衡/守护/自定义`).
 */
export function planSummonAutoFormationV3(params: {
  mode: SummonFormationModeV3;
  totalCapacity: number;
  rules: FormationUnlockRulesV3;
  customEntries?: readonly CustomFormationOrderEntryV3[];
}): PlannedFormationResultV3 {
  const totalCap = Math.min(SUMMON_HARD_CAPACITY_CAP_V3, Math.max(0, Math.floor(params.totalCapacity)));
  const usableCap = params.mode === 'guardian' ? Math.max(0, totalCap - 2) : totalCap;

  const wolfCap = params.rules.soloGolemOnly ? 0 : Math.max(0, params.rules.maxWolfCount ?? 1);
  const golemCap = params.rules.golemForbidden
    ? 0
    : Math.max(0, params.rules.maxGolemCount ?? 1);
  const skeletonCap = params.rules.soloGolemOnly ? 0 : SUMMON_HARD_CAPACITY_CAP_V3;

  const isKindLegal = (k: SummonKindV3, counts: Record<SummonKindV3, number>, remCap: number): boolean => {
    if (!params.rules.unlockedKinds.has(k)) return false;
    const cost = SUMMON_ARCHETYPES_V3[k].capacityCost;
    if (cost > remCap) return false;
    if (k === 'golem' && counts.golem >= golemCap) return false;
    if (k === 'wolf' && counts.wolf >= wolfCap) return false;
    if (k === 'skeleton' && counts.skeleton >= skeletonCap) return false;
    return true;
  };

  const planned: SummonKindV3[] = [];
  const counts: Record<SummonKindV3, number> = { skeleton: 0, wolf: 0, golem: 0 };
  const skippedIllegalEntries: string[] = [];
  let rem = usableCap;

  const tryPush = (k: SummonKindV3): boolean => {
    if (!isKindLegal(k, counts, rem)) return false;
    planned.push(k);
    counts[k] += 1;
    rem -= SUMMON_ARCHETYPES_V3[k].capacityCost;
    return true;
  };

  if (params.mode === 'legion') {
    const order: SummonKindV3[] = ['skeleton', 'wolf', 'golem'];
    let progressed = true;
    while (progressed && rem > 0) {
      progressed = false;
      for (const k of order) {
        if (tryPush(k)) {
          progressed = true;
          break;
        }
      }
    }
  } else if (params.mode === 'elite') {
    const order: SummonKindV3[] = ['golem', 'wolf', 'skeleton'];
    let progressed = true;
    while (progressed && rem > 0) {
      progressed = false;
      for (const k of order) {
        if (tryPush(k)) {
          progressed = true;
          break;
        }
      }
    }
  } else if (params.mode === 'balanced') {
    // One of each legal unlocked type first, then fill with cheapest
    for (const k of ['skeleton', 'wolf', 'golem'] as const) {
      tryPush(k);
    }
    let progressed = true;
    while (progressed && rem > 0) {
      progressed = false;
      for (const k of ['skeleton', 'wolf', 'golem'] as const) {
        if (tryPush(k)) {
          progressed = true;
          break;
        }
      }
    }
  } else if (params.mode === 'guardian') {
    // Reserves 2 capacity (already reflected in usableCap) and prioritizes wolves
    while (tryPush('wolf')) {
      // fill wolves first
    }
    let progressed = true;
    while (progressed && rem > 0) {
      progressed = false;
      for (const k of ['skeleton', 'golem'] as const) {
        if (tryPush(k)) {
          progressed = true;
          break;
        }
      }
    }
  } else {
    // custom: ordered entries, skip illegal without charging
    for (const entry of params.customEntries || []) {
      if (
        (entry.kind !== 'skeleton' && entry.kind !== 'wolf' && entry.kind !== 'golem') ||
        !Number.isInteger(entry.count) ||
        entry.count <= 0
      ) {
        skippedIllegalEntries.push(`${String(entry.kind)}:${String(entry.count)}`);
        continue;
      }
      let addedForEntry = 0;
      for (let c = 0; c < entry.count; c++) {
        if (tryPush(entry.kind)) {
          addedForEntry += 1;
        } else {
          break;
        }
      }
      if (addedForEntry < entry.count) {
        skippedIllegalEntries.push(`${entry.kind}:${entry.count - addedForEntry}_unfilled`);
      }
    }
  }

  return {
    mode: params.mode,
    totalCapacity: totalCap,
    usableCapacity: usableCap,
    plannedKinds: planned,
    totalPlannedCost: usableCap - rem,
    skippedIllegalEntries,
    emptyPlanWarning: planned.length === 0,
  };
}

function getFormationPriorityRank(mode: SummonFormationModeV3, kind: SummonKindV3): number {
  // Higher rank = higher priority (kept); Lower rank = dismissed first!
  if (mode === 'elite') {
    return kind === 'golem' ? 3 : kind === 'wolf' ? 2 : 1;
  }
  if (mode === 'guardian') {
    return kind === 'wolf' ? 3 : kind === 'skeleton' ? 2 : 1;
  }
  // legion / balanced / custom default: keep core/higher-priority units or legion priority
  if (mode === 'legion') {
    return kind === 'skeleton' ? 3 : kind === 'wolf' ? 2 : 1;
  }
  return kind === 'golem' ? 3 : kind === 'wolf' ? 2 : 1;
}

/**
 * Previews or executes capacity-reduction dismissal (`减容量先预览，确认后按低优先级、最新先遣散，不产尸`).
 */
export function reconcileSummonCapacityReductionV3(params: {
  activeSummons: readonly SummonUnitInstanceV3[];
  newCapacity: number;
  formationMode: SummonFormationModeV3;
  previewOnly?: boolean;
}): {
  occupiedBefore: number;
  occupiedAfter: number;
  dismissedUnitIds: string[];
  keptSummons: SummonUnitInstanceV3[];
  corpsesGenerated: 0;
} {
  const newCap = Math.min(SUMMON_HARD_CAPACITY_CAP_V3, Math.max(0, Math.floor(params.newCapacity)));
  let occupied = params.activeSummons.reduce((s, u) => s + u.capacityCost, 0);
  const occupiedBefore = occupied;
  if (occupied <= newCap) {
    return {
      occupiedBefore,
      occupiedAfter: occupiedBefore,
      dismissedUnitIds: [],
      keptSummons: [...params.activeSummons],
      corpsesGenerated: 0,
    };
  }

  // Sort candidates for dismissal: lowest priority first, then newest creationOrder DESCENDING ("按低优先级、最新先遣散")
  const dismissOrder = [...params.activeSummons].sort((a, b) => {
    const pa = getFormationPriorityRank(params.formationMode, a.kind);
    const pb = getFormationPriorityRank(params.formationMode, b.kind);
    if (pa !== pb) return pa - pb;
    return b.creationOrder - a.creationOrder;
  });

  const dismissedSet = new Set<string>();
  const dismissedUnitIds: string[] = [];
  for (const cand of dismissOrder) {
    if (occupied <= newCap) break;
    dismissedSet.add(cand.unitId);
    dismissedUnitIds.push(cand.unitId);
    occupied -= cand.capacityCost;
  }

  const keptSummons = params.previewOnly
    ? [...params.activeSummons]
    : params.activeSummons.filter(u => !dismissedSet.has(u.unitId));

  return {
    occupiedBefore,
    occupiedAfter: occupied,
    dismissedUnitIds,
    keptSummons,
    corpsesGenerated: 0,
  };
}

export function spawnSummonInstanceV3(params: {
  unitId: string;
  ownerId: string;
  kind: SummonKindV3;
  creationOrder: number;
  currentFrame: number;
  heroLevel: number;
  summonSlotEffectiveSlvl: number;
  whitelist: CompiledSummonWhitelistProfileV3;
  difficultyBaseResAllowancePctPts?: number;
  baseDamageMultOverride?: number;
  golemBaseDamageMult?: number;
  x?: number;
  y?: number;
}): SummonUnitInstanceV3 {
  const spec = SUMMON_ARCHETYPES_V3[params.kind];
  const bareLife = calcHeroBareLifeV3(params.heroLevel);
  const bareS = calcHeroBareSpellScaleSV3(params.heroLevel);
  const dmgMult = params.baseDamageMultOverride ?? params.golemBaseDamageMult ?? 1.0;

  const maxLife =
    bareLife * spec.bareLifeMultiplier * Math.max(0.05, 1 + params.whitelist.summonLifeIncRatio);
  const kindIasBonus = params.kind === 'golem' ? params.whitelist.golemIasRatio : 0;
  const attackPeriodFrames = calcPeriodicIntervalFramesV3(
    spec.baseAttackPeriodFrames,
    params.whitelist.summonIasRatio + kindIasBonus
  );
  const growthG = calcSkillGrowthFactorGV3(params.summonSlotEffectiveSlvl);

  // ROUTES.md: "抗按难度前30点" + inherited summon resistances capped at 75%
  const baseDiffRes = Math.min(30, Math.max(0, params.difficultyBaseResAllowancePctPts ?? 30));
  const resistancesPctPts = zeroVec6();
  for (let i = 0; i < 6; i++) {
    resistancesPctPts[i] = Math.min(
      75,
      Math.max(-100, baseDiffRes + params.whitelist.summonResBonusPctPts[i])
    );
  }

  return {
    unitId: params.unitId,
    ownerId: params.ownerId,
    kind: params.kind,
    creationOrder: params.creationOrder,
    capacityCost: spec.capacityCost,
    maxLife,
    currentLife: maxLife,
    currentWard: 0,
    wardCap: maxLife * 0.5,
    attackPeriodFrames,
    nextAttackFrame: params.currentFrame + attackPeriodFrames,
    basePhysDamage: bareS * spec.basePhysSpellScaleCoeff * dmgMult,
    addedFlatEffectiveness: spec.addedFlatEffectiveness,
    effectiveSlvl: params.summonSlotEffectiveSlvl,
    growthG,
    resistancesPctPts,
    damageMultiplierBonus: dmgMult,
    x: params.x ?? 0,
    y: params.y ?? 0,
  };
}

// ==================== Dual-Clock Sentries / Traps (`机关`, Q51) ====================

export interface CompiledTrapWhitelistProfileV3 {
  deployFrames: number;
  trapIasRatio: number;
  trapDurationIncRatio: number;
  bonusSentryCap: number;
  personalPiercePctPts: Vec6;
  activeSunders: Partial<Record<ElementV3, boolean>>;
  combatEffects: NormalizedEffectV3[];
}

export function compileTrapWhitelistProfileV3(
  heroEffects: readonly NormalizedEffectV3[],
  heroDeploySpeedPctPts: number,
  deployFlatFrameDelta = 0
): CompiledTrapWhitelistProfileV3 {
  let trapIasRatio = 0;
  let trapDurationIncRatio = 0;
  let bonusSentryCap = 0;
  const personalPiercePctPts = zeroVec6();
  const activeSunders: Partial<Record<ElementV3, boolean>> = {};
  const combatEffects: NormalizedEffectV3[] = [];
  const seen = new Set<string>();

  for (const eff of heroEffects) {
    if (seen.has(eff.id)) continue;
    if (eff.key === 'sentry_cap' && (eff.op === 'flat' || eff.op === 'grant')) {
      seen.add(eff.id);
      bonusSentryCap += Math.floor(eff.normalizedValue);
      continue;
    }
    if (eff.key === 'trap_duration' && eff.op === 'inc') {
      seen.add(eff.id);
      trapDurationIncRatio += eff.normalizedValue;
      continue;
    }
    if (eff.key === 'trap_ias') {
      seen.add(eff.id);
      trapIasRatio += eff.normalizedValue;
      continue;
    }

    const isExplicitTrapKey =
      eff.key === 'dmg_trap' ||
      eff.key === 'dmg_construct' ||
      eff.key.startsWith('flat_trap_');
    const isWhitelistedScope =
      eff.scope === 'trap' || eff.scope === 'construct' || eff.scope === 'aura_team';

    if (!isExplicitTrapKey && !isWhitelistedScope) continue;
    if (
      eff.key === 'local_ed' ||
      eff.key === 'attack_leech' ||
      eff.key === 'spell_leech' ||
      eff.op === 'trigger'
    ) {
      continue;
    }

    seen.add(eff.id);
    const pctPts = eff.unit === 'pct_point' ? eff.rawValue : eff.normalizedValue * 100;
    let handledPierce = false;
    for (let i = 0; i < 6; i++) {
      const el = ELEMENT_ORDER_V3[i];
      if (eff.key === `pierce_${el}` && (eff.scope === 'trap' || eff.scope === 'construct')) {
        personalPiercePctPts[i] += pctPts;
        handledPierce = true;
      } else if (eff.key === `sunder_${el}` && eff.scope === 'trap' && eff.normalizedValue > 0) {
        activeSunders[el] = true;
        handledPierce = true;
      }
    }
    if (!handledPierce) {
      combatEffects.push(eff);
    }
  }

  const deployFrames = calcActionFramesV3({
    driver: 'deploy',
    speedPctPts: heroDeploySpeedPctPts,
    flatFrameDelta: deployFlatFrameDelta,
  });

  return {
    deployFrames,
    trapIasRatio,
    trapDurationIncRatio,
    bonusSentryCap,
    personalPiercePctPts,
    activeSunders,
    combatEffects,
  };
}

export interface SentryTrapInstanceV3 {
  trapId: string;
  ownerId: string;
  skillId: string;
  creationOrder: number;
  startFrame: number;
  /** Half-open `[startFrame, endFrame)` */
  endFrame: number;
  firePeriodFrames: number;
  nextFireFrame: number;
  element: ElementV3;
  autoFireSpellScaleCoeff: number;
  autoFireAddedEffectiveness: number;
  /** Auto-shot reads P slot effective slvl; Overload reads Q slot effective slvl (ITEMS.md §作用域裁决) */
  autoFireEffectiveSlvlP: number;
  overloadEffectiveSlvlQ: number;
  x: number;
  y: number;
}

export function calcEffectiveSentryCapV3(baseSkillSentryCap: number, bonusSentryCap: number): number {
  return Math.min(SENTRY_HARD_CAP_V3, Math.max(1, Math.floor(baseSkillSentryCap + bonusSentryCap)));
}

// ==================== Mercenaries (`佣兵`, Q52, `data/mercenaries.json`) ====================

export interface MercenaryArchetypeSpecV3 {
  id: MercenaryArchetypeIdV3;
  bareLifeMultiplier: number;
  mode: 'attack' | 'spell';
  forms: readonly ('melee' | 'ranged' | 'projectile')[];
  spellElement?: ElementV3;
  routeCoeff: number;
  baseSpellFrames?: number;
  allowedWeaponFamilies: readonly string[];
  canEquipShield: boolean;
  innatePierceChanceRatio: number;
  teamAura:
    | { auraId: string; key: 'dmg_melee'; valuePctPts: 15 }
    | { auraId: string; key: 'res_all'; valuePctPts: 10 }
    | null;
  tauntSpec: { intervalFrames: 75; maxTargets: 2; durationFrames: 25 } | null;
}

export const MERCENARY_ARCHETYPES_V3: Readonly<Record<MercenaryArchetypeIdV3, MercenaryArchetypeSpecV3>> = {
  act1_rogue: {
    id: 'act1_rogue',
    bareLifeMultiplier: 1.0,
    mode: 'attack',
    forms: ['ranged', 'projectile'],
    routeCoeff: 1.0,
    allowedWeaponFamilies: ['b10', 'b11', 'b12'], // Bows (`A1弓每动作1W穿刺50%`)
    canEquipShield: false,
    innatePierceChanceRatio: 0.50,
    teamAura: null,
    tauntSpec: null,
  },
  act2_desert: {
    id: 'act2_desert',
    bareLifeMultiplier: 1.4,
    mode: 'attack',
    forms: ['melee'],
    routeCoeff: 1.3,
    allowedWeaponFamilies: ['b16', 'b32'], // Spear / Polearm (`A2长柄/矛1.3W，力量光环近战+15%`)
    canEquipShield: false,
    innatePierceChanceRatio: 0,
    teamAura: { auraId: 'merc_act2_might', key: 'dmg_melee', valuePctPts: 15 },
    tauntSpec: null,
  },
  act3_ironwolf: {
    id: 'act3_ironwolf',
    bareLifeMultiplier: 1.0,
    mode: 'spell',
    forms: ['projectile'],
    spellElement: 'cold',
    routeCoeff: 1.1,
    baseSpellFrames: 14,
    allowedWeaponFamilies: ['b01', 'b17'], // 1H Sword / Orb (`A3单剑/法球可盾1.1S冰每14F，队抗+10`)
    canEquipShield: true,
    innatePierceChanceRatio: 0,
    teamAura: { auraId: 'merc_act3_resist', key: 'res_all', valuePctPts: 10 },
    tauntSpec: null,
  },
  act5_barbarian: {
    id: 'act5_barbarian',
    bareLifeMultiplier: 1.6,
    mode: 'attack',
    forms: ['melee'],
    routeCoeff: 1.4,
    allowedWeaponFamilies: ['b01', 'b02', 'b03', 'b04', 'b05', 'b23'], // Sword / Axe / Mace / Hammer (`A5剑锤斧1.4W每75F嘲讽2敌25F`)
    canEquipShield: false,
    innatePierceChanceRatio: 0,
    teamAura: null,
    tauntSpec: { intervalFrames: 75, maxTargets: 2, durationFrames: 25 },
  },
};

export interface CompiledMercenarySheetV3 {
  readonly mercId: MercenaryArchetypeIdV3;
  readonly unitId: string;
  readonly ownerId: string;
  readonly level: number;
  readonly maxLife: number;
  readonly regenLifePerSec: number;
  readonly armor: number;
  readonly resistancesPctPts: Vec6;
  readonly hasShieldEquipped: boolean;
  readonly blockRatio: number;
  readonly bareSpellScaleS: number;
  readonly weaponValidForAttack: boolean;
  readonly weaponRejectReason: string | null;
  readonly weaponHandStats: WeaponHandStatsV3;
  readonly actionFrames: number;
  readonly pierceChanceRatio: number;
  readonly personalPiercePctPts: Vec6;
  readonly activeSunders: Partial<Record<ElementV3, boolean>>;
  readonly combatEffects: NormalizedEffectV3[];
  readonly markedTargetBonusIncRatio: 0.25;
  readonly reviveCostGold: number;
}

const MERC_EQUIP_SLOTS: readonly EquipSlotV3[] = [
  'merc_weapon',
  'merc_off_hand',
  'merc_helm',
  'merc_armor',
];

function materializeMercItemEffects(
  item: ItemInstanceV3,
  equipSlot: EquipSlotV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3,
  seenKeystoneJewelDefIds?: Set<string>
): NormalizedEffectV3[] {
  if (item.durability && item.durability.current <= 0) {
    return [];
  }
  const originHand: 'main' | 'off' | 'global' =
    equipSlot === 'merc_weapon' ? 'main' : equipSlot === 'merc_off_hand' ? 'off' : 'global';
  const out: NormalizedEffectV3[] = [];

  const pushFromDef = (defId: string, tag: string, rollRawOverride?: number) => {
    const def = registry.byId.get(defId);
    if (!def) return;
    for (const eff of def.effects) {
      const rawVal = rollRawOverride !== undefined ? rollRawOverride : eff.rawValue;
      const normVal =
        rollRawOverride !== undefined
          ? eff.unit === 'pct_point'
            ? rollRawOverride / 100
            : rollRawOverride
          : eff.normalizedValue;
      out.push({
        ...eff,
        id: `${tag}::${eff.id}`,
        sourceId: item.uid,
        rawValue: rawVal,
        normalizedValue: normVal,
        originHand,
      });
    }
  };

  const hasBaseInnateRoll = item.implicit.some(r => r.group === 'base_innate');
  if (!hasBaseInnateRoll) {
    pushFromDef(item.baseId, `${item.uid}:base`);
  }
  if (item.defId !== item.baseId) pushFromDef(item.defId, `${item.uid}:def`);
  item.implicit.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:imp${idx}`, r.rawValue));
  item.fixed.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:fix${idx}`, r.rawValue));
  item.rolls.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:roll${idx}`, r.rawValue));

  const isSuperiorBase =
    item.quality === 'superior' ||
    (item.quality === 'runeword' && typeof item.origin === 'string' && item.origin.startsWith('runeword_superior:'));
  if (isSuperiorBase) {
    const bm = registry.byId.get(item.baseId)?.baseMeta;
    const isWeapon = bm?.slotGroup === 'weapon_1h' || bm?.slotGroup === 'weapon_2h';
    if (isWeapon) {
      out.push({
        id: `${item.uid}:superior::local_ed`,
        key: 'local_ed',
        scope: 'local_weapon',
        op: 'inc',
        rawValue: 15,
        normalizedValue: 0.15,
        unit: 'pct_point',
        condition: { kind: 'always' },
        group: 'default',
        limit: null,
        sourceId: item.uid,
        refId: null,
        fromElement: null,
        toElement: null,
        matchTags: [],
        icdFrames: null,
        cooldownFrames: null,
        originHand,
      });
    }
    // Superior armor +15% is applied locally to that piece's baseArmor during merc armor aggregation (ECONOMY.md line 18).
  }

  // S5 Corruption modifier (`ECONOMY.md` line 35: "30%全抗+8 ... 20%血上限−5%") for mercenary equipment
  if (item.flags.corrupted && item.flags.corruptModEffectId === 'res_all_8') {
    out.push({
      id: `${item.uid}:corrupt::res_all_8`,
      key: 'res_all',
      scope: 'self',
      op: 'flat',
      rawValue: 8,
      normalizedValue: 0.08,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: item.uid,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand,
    });
  } else if (item.flags.corrupted && item.flags.corruptModEffectId === 'max_life_minus_5pct') {
    out.push({
      id: `${item.uid}:corrupt::max_life_minus_5pct`,
      key: 'life',
      scope: 'self',
      op: 'inc',
      rawValue: -5,
      normalizedValue: -0.05,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: item.uid,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand,
    });
  }

  // Active runeword replaces single-rune effects!
  if (item.quality !== 'runeword') {
    item.sockets.forEach((cUid, sIdx) => {
      if (!cUid) return;
      const child = ledger[cUid];
      if (!child) return;
      const childDef = registry.byId.get(child.defId);
      if (childDef?.tags.includes('keystone_jewel') && seenKeystoneJewelDefIds) {
        if (seenKeystoneJewelDefIds.has(child.defId)) return;
        seenKeystoneJewelDefIds.add(child.defId);
      }
      pushFromDef(child.defId, `${item.uid}:soc${sIdx}:${child.uid}`);
      child.rolls.forEach((r, rIdx) =>
        pushFromDef(r.affixDefId, `${item.uid}:soc${sIdx}:${child.uid}:r${rIdx}`, r.rawValue)
      );
    });
  }

  return out;
}

export function compileMercenarySheetV3(params: {
  mercId: MercenaryArchetypeIdV3;
  ownerId: string;
  heroLevel: number;
  equippedUids: Partial<Record<EquipSlotV3, string>>;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
  /** Hero's compiled effects — ONLY `scope: 'mercenary' | 'aura_team'` or `mercenary_*` keys are read! */
  heroEffects?: readonly NormalizedEffectV3[];
}): CompiledMercenarySheetV3 {
  const spec = MERCENARY_ARCHETYPES_V3[params.mercId];
  const level = Math.max(1, Math.min(99, Math.floor(params.heroLevel)));
  const bareLife = calcHeroBareLifeV3(level) * spec.bareLifeMultiplier;
  // Bare spell scale S depends ONLY on level — removing hero's spell items NEVER changes A3's bare spell!
  const bareSpellScaleS = calcHeroBareSpellScaleSV3(level);

  let flatArmor = 0;
  let incArmor = 0;
  let flatLife = 0;
  let incLife = 0;
  const resPctPts = zeroVec6();
  const personalPiercePctPts = zeroVec6();
  const activeSunders: Partial<Record<ElementV3, boolean>> = {};
  let mercIasPctPts = 0;
  let mercFcrPctPts = 0;
  let blockRatio = 0;
  let pierceChanceRatio = spec.innatePierceChanceRatio;

  const ownEffectsBySlot: Partial<Record<EquipSlotV3, NormalizedEffectV3[]>> = {};
  const allMercSelfEffects: NormalizedEffectV3[] = [];

  // Validate merc weapon & shield legality
  const weaponUid = params.equippedUids.merc_weapon;
  const weaponItem = weaponUid ? params.ledger[weaponUid] : undefined;
  const weaponBaseDef = weaponItem ? params.registry.byId.get(weaponItem.baseId) : undefined;
  const weaponFamily = weaponBaseDef?.baseMeta?.familyCode ?? null;

  let weaponValidForAttack = false;
  let weaponRejectReason: string | null = null;

  const weaponBroken = Boolean(weaponItem?.durability && weaponItem.durability.current <= 0);
  if (spec.mode === 'attack') {
    if (!weaponItem || !weaponBaseDef) {
      weaponValidForAttack = false;
      weaponRejectReason = 'MERC_WEAPON_UNEQUIPPED';
    } else if (weaponBroken) {
      weaponValidForAttack = false;
      weaponRejectReason = 'MERC_WEAPON_BROKEN_DURABILITY';
    } else if (!weaponFamily || !spec.allowedWeaponFamilies.includes(weaponFamily)) {
      weaponValidForAttack = false;
      weaponRejectReason = `MERC_ILLEGAL_WEAPON_FAMILY:${String(weaponFamily)}`;
    } else {
      weaponValidForAttack = true;
    }
  } else {
    // A3 spell caster: bare spell works unarmed, or with allowed b01/b17; illegal weapon rejected
    if (!weaponItem) {
      weaponValidForAttack = true;
    } else if (!weaponFamily || !spec.allowedWeaponFamilies.includes(weaponFamily)) {
      weaponValidForAttack = false;
      weaponRejectReason = `MERC_ILLEGAL_WEAPON_FAMILY:${String(weaponFamily)}`;
    } else {
      weaponValidForAttack = true;
    }
  }

  const offUid = params.equippedUids.merc_off_hand;
  const offItem = offUid ? params.ledger[offUid] : undefined;
  const offBaseDef = offItem ? params.registry.byId.get(offItem.baseId) : undefined;
  const offBroken = Boolean(offItem?.durability && offItem.durability.current <= 0);
  const hasShieldEquipped =
    spec.canEquipShield && !offBroken && offBaseDef?.baseMeta?.slotGroup === 'shield';

  const seenMercKeystoneJewelDefIds = new Set<string>();
  for (const eqSlot of MERC_EQUIP_SLOTS) {
    if (eqSlot === 'merc_weapon' && weaponItem && !weaponValidForAttack) continue;
    if (eqSlot === 'merc_off_hand' && !hasShieldEquipped) continue;
    const uid = params.equippedUids[eqSlot];
    if (!uid) continue;
    const it = params.ledger[uid];
    if (!it || (it.durability && it.durability.current <= 0)) continue;
    const bDef = params.registry.byId.get(it.baseId);
    if (bDef?.baseMeta?.baseArmor) {
      const isSuperiorArmor =
        it.quality === 'superior' ||
        (it.quality === 'runeword' &&
          typeof it.origin === 'string' &&
          it.origin.startsWith('runeword_superior:'));
      flatArmor +=
        bDef.baseMeta.baseArmor * (it.flags.ethereal ? 1.5 : 1.0) * (isSuperiorArmor ? 1.15 : 1.0);
    }
    const effs = materializeMercItemEffects(
      it,
      eqSlot,
      params.ledger,
      params.registry,
      seenMercKeystoneJewelDefIds
    );
    ownEffectsBySlot[eqSlot] = effs;
    allMercSelfEffects.push(...effs);
  }

  // Build merc weapon hand stats strictly from current merc_weapon (never caching old W when unequipped!)
  let weaponHandStats: WeaponHandStatsV3 = {
    hand: 'main',
    weaponUid: null,
    familyCode: null,
    physBase: 0,
    localEdRatio: 0,
    innateNonPhys: zeroVec6(),
    baseFrames: UNARMED_BASE_FRAMES_V3,
  };

  if (weaponItem && weaponBaseDef && weaponValidForAttack && !weaponBroken) {
    const bm = weaponBaseDef.baseMeta;
    let physBase = (bm?.basePhysDamage ?? 0) * (weaponItem.flags.ethereal ? 1.5 : 1.0);
    let localEdRatio = 0;
    const innateNonPhys = zeroVec6();
    for (const eff of ownEffectsBySlot.merc_weapon ?? []) {
      if (eff.key === 'weapon_phys_base' && eff.op === 'flat') physBase += eff.normalizedValue;
      else if (eff.key === 'local_ed' && eff.op === 'inc') localEdRatio += eff.normalizedValue;
      else {
        for (let i = 1; i < 6; i++) {
          const el = ELEMENT_ORDER_V3[i];
          if (eff.key === `flat_innate_weapon_${el}` && eff.op === 'flat') {
            innateNonPhys[i] += eff.normalizedValue;
          }
        }
      }
    }
    weaponHandStats = {
      hand: 'main',
      weaponUid: weaponItem.uid,
      familyCode: bm?.familyCode ?? null,
      physBase,
      localEdRatio,
      innateNonPhys,
      baseFrames: bm?.baseFrames || getWeaponBaseFramesByIdV3(weaponItem.baseId),
    };
  }

  const combatEffects: NormalizedEffectV3[] = [];
  const consumeMercEffect = (eff: NormalizedEffectV3, isFromHero: boolean) => {
    const pctPts = eff.unit === 'pct_point' ? eff.rawValue : eff.normalizedValue * 100;
    switch (eff.key) {
      case 'life':
        if (!isFromHero) {
          if (eff.op === 'flat') flatLife += eff.normalizedValue;
          else if (eff.op === 'inc') incLife += eff.normalizedValue;
        }
        break;
      case 'mercenary_life':
        incLife += eff.normalizedValue;
        break;
      case 'armor':
        if (!isFromHero) {
          if (eff.op === 'flat') flatArmor += eff.normalizedValue;
          else if (eff.op === 'inc') incArmor += eff.normalizedValue;
        }
        break;
      case 'res_all':
        for (let i = 0; i < 6; i++) resPctPts[i] += pctPts;
        break;
      case 'mercenary_res_all':
        for (let i = 0; i < 6; i++) resPctPts[i] += pctPts;
        break;
      case 'ias':
        if (!isFromHero) mercIasPctPts += pctPts;
        break;
      case 'fcr':
        if (!isFromHero) mercFcrPctPts += pctPts;
        break;
      case 'mercenary_ias':
        // ITEMS.md §作用域裁决: "佣兵物攻按本手IAS表叠佣兵攻速，法术按普通FCR表叠佣兵攻速"
        mercIasPctPts += pctPts;
        mercFcrPctPts += pctPts;
        break;
      case 'block':
        if (!isFromHero) blockRatio += eff.normalizedValue;
        break;
      case 'pierce_chance':
        if (!isFromHero) pierceChanceRatio += eff.normalizedValue;
        break;
      case 'dmg_mercenary':
        combatEffects.push({
          ...eff,
          key: 'dmg_all',
        });
        break;
      default: {
        for (let i = 0; i < 6; i++) {
          const el = ELEMENT_ORDER_V3[i];
          if (eff.key === `res_${el}`) {
            resPctPts[i] += pctPts;
            return;
          }
          if (eff.key === `pierce_${el}` && !isFromHero) {
            personalPiercePctPts[i] += pctPts;
            return;
          }
          if (eff.key === `sunder_${el}` && !isFromHero && eff.normalizedValue > 0) {
            activeSunders[el] = true;
            return;
          }
        }
        if (!isFromHero || eff.scope === 'aura_team' || eff.scope === 'mercenary') {
          combatEffects.push(eff);
        }
      }
    }
  };

  // 1. Merc's own gear effects (ITEMS.md: "佣兵自穿同条也只给自己一次" — handled once via ownEffects)
  const seenIds = new Set<string>();
  for (const eff of allMercSelfEffects) {
    if (seenIds.has(eff.id)) continue;
    seenIds.add(eff.id);
    consumeMercEffect(eff, false);
  }

  // 2. Hero effects strictly limited to `scope === 'mercenary' || scope === 'aura_team'` or explicit `mercenary_*` / `dmg_mercenary`
  for (const eff of params.heroEffects || []) {
    if (seenIds.has(eff.id)) continue;
    const isExplicitMercKey =
      eff.key === 'dmg_mercenary' ||
      eff.key === 'mercenary_ias' ||
      eff.key === 'mercenary_res_all' ||
      eff.key === 'mercenary_life';
    if (!isExplicitMercKey && eff.scope !== 'mercenary' && eff.scope !== 'aura_team') {
      continue;
    }
    seenIds.add(eff.id);
    consumeMercEffect(eff, true);
  }

  // A3 own resistance aura (+10 all-res to team including self while alive)
  if (spec.teamAura?.key === 'res_all') {
    for (let i = 0; i < 6; i++) resPctPts[i] += spec.teamAura.valuePctPts;
  }
  if (spec.teamAura?.key === 'dmg_melee') {
    combatEffects.push({
      id: 'merc_aura::act2_might_self',
      key: 'dmg_melee',
      scope: 'aura_team',
      op: 'inc',
      rawValue: spec.teamAura.valuePctPts,
      normalizedValue: spec.teamAura.valuePctPts / 100,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: spec.teamAura.auraId,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  const maxLife = (bareLife + flatLife) * Math.max(0.05, 1 + incLife);
  const armor = Math.max(0, flatArmor * Math.max(0, 1 + incArmor));
  const clampedRes = zeroVec6();
  for (let i = 0; i < 6; i++) {
    clampedRes[i] = Math.min(75, Math.max(-100, resPctPts[i]));
  }

  const actionFrames =
    spec.mode === 'spell'
      ? calcActionFramesV3({
          driver: 'fcr_normal',
          baseFrames: spec.baseSpellFrames ?? 14,
          speedPctPts: mercFcrPctPts,
        })
      : calcActionFramesV3({
          driver: 'ias',
          baseFrames: weaponHandStats.baseFrames,
          speedPctPts: mercIasPctPts,
        });

  return {
    mercId: params.mercId,
    unitId: `merc:${params.mercId}`,
    ownerId: params.ownerId,
    level,
    maxLife,
    regenLifePerSec: maxLife * 0.02,
    armor,
    resistancesPctPts: clampedRes,
    hasShieldEquipped,
    blockRatio: hasShieldEquipped ? Math.min(0.75, Math.max(0, blockRatio)) : 0,
    bareSpellScaleS,
    weaponValidForAttack,
    weaponRejectReason,
    weaponHandStats,
    actionFrames,
    pierceChanceRatio: Math.min(1.0, Math.max(0, pierceChanceRatio)),
    personalPiercePctPts,
    activeSunders,
    combatEffects,
    markedTargetBonusIncRatio: 0.25,
    reviveCostGold: 250 + 25 * level,
  };
}

export function getActiveMercenaryTeamAuraEffectV3(
  mercId: MercenaryArchetypeIdV3 | null,
  mercAlive: boolean,
  auraEffectBonusRatio = 0
): NormalizedEffectV3 | null {
  if (!mercId || !mercAlive) return null;
  const spec = MERCENARY_ARCHETYPES_V3[mercId];
  if (!spec.teamAura) return null;
  // ITEMS.md §作用域裁决: "光环效果放大数值不放大授权"
  const scaledPctPts = spec.teamAura.valuePctPts * Math.max(0, 1 + auraEffectBonusRatio);
  return {
    id: `merc_team_aura::${spec.teamAura.auraId}`,
    key: spec.teamAura.key,
    scope: 'aura_team',
    op: spec.teamAura.key === 'dmg_melee' ? 'inc' : 'flat',
    rawValue: scaledPctPts,
    normalizedValue: scaledPctPts / 100,
    unit: 'pct_point',
    condition: { kind: 'always' },
    group: 'default',
    limit: null,
    sourceId: spec.teamAura.auraId,
    refId: null,
    fromElement: null,
    toElement: null,
    matchTags: [],
    icdFrames: null,
    cooldownFrames: null,
    originHand: 'global',
  };
}

export interface SelectableEnemyTargetV3 {
  targetId: string;
  x: number;
  y: number;
  isAlive: boolean;
  isMarked: boolean;
}

/**
 * ROUTES.md §独立单位: "所有单位先标记敌再最近敌，平手用ID"
 */
export function selectAllyTargetDeterministicV3(
  allyX: number,
  allyY: number,
  enemies: readonly SelectableEnemyTargetV3[]
): SelectableEnemyTargetV3 | null {
  const alive = enemies.filter(e => e.isAlive);
  if (alive.length === 0) return null;
  alive.sort((a, b) => {
    if (a.isMarked !== b.isMarked) return a.isMarked ? -1 : 1;
    const da = Math.hypot(a.x - allyX, a.y - allyY);
    const db = Math.hypot(b.x - allyX, b.y - allyY);
    if (Math.abs(da - db) > 1e-9) return da - db;
    return compareCodePointsV3(a.targetId, b.targetId);
  });
  return alive[0];
}
