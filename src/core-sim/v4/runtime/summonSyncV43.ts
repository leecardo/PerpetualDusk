/**
 * PerpetualDusk V4.4 (`v4.4.0.14`) · Summon Stat Wiring, Domain-4 IAS Breakpoints, P->Q Cross-Synergy & Live Loadout Refresh
 * Connects `commandPerm` (`deriveCommandModelV4`), `summonDamageInc`, `summonIasPct`, `summonLifeInc`,
 * differentiated summon resonances, `unit_ias_quality` / `pack_assist_quality` transmutation, `P -> Q` 5/10/15 hard-point synergy,
 * and `sourcePenetration` across `2A` Undead, `8C` Beasts, `7+8` Lone Wolf, and `2a_inh_undead`.
 */

import type { ElementV4 } from '../contracts/index.js';
import { computeSummonActionFramesV4 } from '../foundation/breakpoints.js';
import { computeHighLevelPeakFactorV48 } from '../foundation/v48BalanceSwitches.js';
import { deriveCommandModelV4 } from '../progression/attributesAndCommand.js';
import {
  evaluateSkillPoolsV4,
  resolveSlotCrossSynergyMultV44,
  type EvaluatedSkillPoolsV4,
} from '../progression/skillPools.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import {
  computeUsedSummonCapacityV4,
  type CompanionEntityV4,
  type CompanionSpeciesOrRoleV4,
} from './unitsAndCorpses.js';

export const KEYSTONE_SINGLE_WOLF_UID_V43 = 'keystone_single_wolf_78';

function resolveEffectiveCommandPermV43(world: SimBattleWorldV4): number {
  if (typeof world.hero.commandPerm === 'number' && Number.isFinite(world.hero.commandPerm)) {
    return Math.max(0, world.hero.commandPerm);
  }
  return Math.max(0, (world.hero.summonCap - 6) * 20);
}

export function computeHeroSummonMultipliersV43(world: SimBattleWorldV4): {
  readonly commandPerm: number;
  readonly unitDamageMult: number;
  readonly unitLifeMult: number;
  readonly totalSummonIas: number;
} {
  const commandPerm = resolveEffectiveCommandPermV43(world);
  const cmd = deriveCommandModelV4({ commandPerm });
  const permArmor = Math.max(world.hero.liveArmor || 0, 360 + Math.max(0, world.build.level - 1) * 14);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(
    world.build,
    commandPerm,
    permArmor,
    {
      fcr: world.hero.globalFcrPct,
      ias: (world.hero.globalIasPct ?? 0) + (world.hero.mainHandLocalIasPct ?? 0),
      deploySpeed: world.hero.deploySpeedPct ?? 0,
      weaponMass: Math.max(world.hero.weaponMainPhys, world.hero.equippedShieldPhys, world.hero.clawBodyOverride ?? 0),
    },
  );
  const isPrimarySummoner = world.build.primaryMasteryId === '2A' || world.build.primaryMasteryId === '8C';
  const pqSummonMult = isPrimarySummoner ? resolveSlotCrossSynergyMultV44(world.build, 'Q') : 1;
  const unitDamageMult =
    passives.resonanceUnitDamageMult *
    pqSummonMult *
    (1 + passives.transmutedPackAssistBonus) *
    (1 + cmd.incUnitDamage + Math.max(0, world.hero.summonDamageInc ?? 0));
  const unitLifeMult =
    (1 + cmd.incUnitLife + Math.max(0, world.hero.summonLifeInc ?? 0)) *
    (1 + Math.min(0.45, passives.unitLifeSurvivalBonus / 100));
  const baseGearAndResIas = Math.max(world.hero.summonIasPct ?? 0, passives.resonanceUnitIasPct);
  const totalSummonIas = Math.max(0, baseGearAndResIas + passives.transmutedUnitIasBonusPct);
  world.hero.unitDamageMult = unitDamageMult;
  world.hero.unitLifeMult = unitLifeMult;
  return { commandPerm, unitDamageMult, unitLifeMult, totalSummonIas };
}

export function buildHeroSummonUnitV43(
  world: SimBattleWorldV4,
  spec: {
    readonly uid: string;
    readonly category: 'Beast' | 'Undead';
    readonly role: CompanionSpeciesOrRoleV4;
    readonly summonCapCost: number;
    readonly unscaledMaxLife: number;
    readonly unscaledAttackScalar: number;
    readonly baseActionIntervalFrames: number;
    readonly attackElement?: ElementV4;
    readonly nextActionDelayFrames: number;
    readonly pos: { x: number; y: number };
  },
): CompanionEntityV4 {
  const mults = computeHeroSummonMultipliersV43(world);
  const scaledLife = Math.max(1, Math.round(spec.unscaledMaxLife * mults.unitLifeMult));
  const scaledAtk = Math.max(1, Math.round(spec.unscaledAttackScalar));
  const interval = computeSummonActionFramesV4(spec.baseActionIntervalFrames, mults.totalSummonIas);
  return {
    uid: spec.uid,
    category: spec.category,
    role: spec.role,
    summonCapCost: spec.summonCapCost,
    constructCapCost: 0,
    state: 'ACTIVE',
    life: scaledLife,
    maxLife: scaledLife,
    attackScalar: scaledAtk,
    ...(spec.attackElement ? { attackElement: spec.attackElement } : {}),
    sourcePenetration: world.hero.sourcePenetration,
    actionIntervalFrames: interval,
    baseUnscaledMaxLife: spec.unscaledMaxLife,
    baseUnscaledAttackScalar: spec.unscaledAttackScalar,
    baseActionIntervalFrames: spec.baseActionIntervalFrames,
    nextActionFrame: world.frame + spec.nextActionDelayFrames,
    reviveEndFrame: null,
    pos: { x: spec.pos.x, y: spec.pos.y },
  };
}

function inheritanceFactorLocal(tier: 0 | 1 | 5 | 10 | 15, effInhLevel: number): number {
  if (tier === 0 || effInhLevel <= 0) return 0;
  const base = tier === 15 ? 1.45 : tier === 10 ? 1.15 : tier === 5 ? 0.85 : 0.60;
  return base * (1 + Math.min(39, effInhLevel - 1) * 0.03);
}

function recomputeSummonUnscaledBaseV43(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  unit: CompanionEntityV4,
): { readonly hp: number; readonly atk: number } {
  const uid = String(unit.uid ?? '');
  if (uid === KEYSTONE_SINGLE_WOLF_UID_V43) {
    const hK = pools.effectiveSecondaryColumns.k;
    const lvlScale = 1 + Math.max(0, world.build.level - 1) * 0.042;
    const secBoost = (1 + (hK - 5) * 0.06 + pools.effectiveSecondaryColumns.r * 0.03) * lvlScale;
    const loneWolfMod = world.hero.v41DefenseWired ? computeHighLevelPeakFactorV48(world.build.level, 0.58) : 1;
    return { hp: Math.round(240 * secBoost), atk: Math.round(38 * secBoost * loneWolfMod) };
  }
  if (uid.startsWith('sec_undead_')) {
    const factor = inheritanceFactorLocal(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
    const lvlScale = 0.65 + (world.build.level - 1) * 0.025;
    if (factor > 0) {
      return { hp: Math.round(115 * factor * lvlScale), atk: Math.round(19 * factor * lvlScale) };
    }
  }
  const lvlScale = 0.55 + (world.build.level - 1) * 0.032;
  const skillScale = 1 + pools.effectiveSlotLevels.Q * 0.045 + pools.effectiveSlotLevels.U * 0.035;
  const unitScale = Math.max(0.65, lvlScale * skillScale);

  if (world.build.primaryMasteryId === '2A' && unit.category === 'Undead') {
    if (unit.role === 'golem' && uid.startsWith('golem_')) {
      const excessCap = Math.max(0, world.hero.summonCap - 6);
      const qualityScale = (1 + Math.min(0.72, excessCap * 0.12)) * unitScale;
      return { hp: Math.round(320 * qualityScale), atk: Math.round(50 * qualityScale) };
    }
    if (uid.startsWith('skeleton_')) {
      const baseHp = unit.role === 'skeleton_guard' ? 190 : 105;
      const baseAtk = unit.role === 'skeleton_mage' ? 38 : 27;
      return { hp: Math.round(baseHp * unitScale), atk: Math.round(baseAtk * unitScale) };
    }
  }
  if (world.build.primaryMasteryId === '8C' && unit.category === 'Beast') {
    if (uid.startsWith('wolf_pack_')) {
      const packMod = computeHighLevelPeakFactorV48(world.build.level, 0.22);
      return { hp: Math.round(155 * unitScale), atk: Math.round(27 * unitScale * packMod) };
    }
    const symTable: Readonly<Record<string, readonly [number, number]>> = {
      wolf_sym_1: [145, 25],
      bear_sym_1: [310, 32],
      raven_sym_1: [78, 16],
      vine_sym_1: [92, 13],
    };
    const sym = symTable[uid];
    if (sym) return { hp: Math.round(sym[0] * unitScale), atk: Math.round(sym[1] * unitScale) };
  }
  return {
    hp: unit.baseUnscaledMaxLife ?? unit.maxLife,
    atk: unit.baseUnscaledAttackScalar ?? unit.attackScalar,
  };
}

export function ensure8CPackRosterV43(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): void {
  const beasts = world.companions.filter((u) => u.category === 'Beast');
  const hasCustomBeast =
    beasts.length > 0 &&
    !beasts.some((b) => { const bid = String(b.uid ?? ''); return bid.startsWith('wolf_pack_') || bid.endsWith('_sym_1') || bid === KEYSTONE_SINGLE_WOLF_UID_V43; });
  if (hasCustomBeast) return;

  const cap = world.hero.summonCap;
  const lvlScale = 0.55 + (world.build.level - 1) * 0.032;
  const skillScale = 1 + pools.effectiveSlotLevels.Q * 0.045 + pools.effectiveSlotLevels.U * 0.035;
  const unitScale = Math.max(0.65, lvlScale * skillScale);

  if (pools.activeBranch === 'R') {
    const roster: ReadonlyArray<readonly [string, 'wolf' | 'bear' | 'raven' | 'vine', number, number, number]> = [
      ['wolf_sym_1', 'wolf', 2, Math.round(145 * unitScale), Math.round(25 * unitScale)],
      ['bear_sym_1', 'bear', 3, Math.round(310 * unitScale), Math.round(32 * unitScale)],
      ['raven_sym_1', 'raven', 1, Math.round(78 * unitScale), Math.round(16 * unitScale)],
      ['vine_sym_1', 'vine', 1, Math.round(92 * unitScale), Math.round(13 * unitScale)],
    ];
    for (const [uid, role, cost, hp, atk] of roster) {
      if (world.companions.some((u) => u.uid === uid)) continue;
      if (computeUsedSummonCapacityV4(world.companions) + cost > cap) break;
      world.companions.push(
        buildHeroSummonUnitV43(world, {
          uid, category: 'Beast', role, summonCapCost: cost,
          unscaledMaxLife: hp, unscaledAttackScalar: atk,
          baseActionIntervalFrames: 14, nextActionDelayFrames: 5, pos: { x: 1.5, y: 0 },
        }),
      );
    }
    return;
  }

  const maxWolvesByInvest =
    world.build.level < 10 && pools.effectiveSlotLevels.Q < 3
      ? Math.max(1, 1 + Math.floor(pools.effectiveSlotLevels.Q / 2))
      : 6;
  const packPeakMod = computeHighLevelPeakFactorV48(world.build.level, 0.20);
  for (let wolfIdx = 1; wolfIdx <= maxWolvesByInvest; wolfIdx++) {
    const uid = `wolf_pack_${wolfIdx}`;
    if (world.companions.some((u) => u.uid === uid)) continue;
    if (computeUsedSummonCapacityV4(world.companions) + 2 > cap) break;
    world.companions.push(
      buildHeroSummonUnitV43(world, {
        uid, category: 'Beast', role: 'wolf', summonCapCost: 2,
        unscaledMaxLife: Math.round(155 * unitScale), unscaledAttackScalar: Math.round(27 * unitScale * packPeakMod),
        baseActionIntervalFrames: 13, nextActionDelayFrames: 4, pos: { x: 1.5, y: 0.5 },
      }),
    );
  }
}

export function syncActiveCompanionStatsOnLoadoutChangeV43(world: SimBattleWorldV4): void {
  const mults = computeHeroSummonMultipliersV43(world);
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  for (const unit of world.companions) {
    if (unit.category !== 'Beast' && unit.category !== 'Undead') continue;
    const base = recomputeSummonUnscaledBaseV43(world, pools, unit);
    unit.baseUnscaledMaxLife = base.hp;
    unit.baseUnscaledAttackScalar = base.atk;
    const baseFrames = unit.baseActionIntervalFrames ?? unit.actionIntervalFrames;
    unit.baseActionIntervalFrames = baseFrames;

    const prevMax = unit.maxLife > 0 ? unit.maxLife : 1;
    const ratio = unit.state === 'DOWNED_IN_PLACE' ? 0 : Math.min(1, Math.max(0, unit.life / prevMax));
    const nextMax = Math.max(1, Math.round(base.hp * mults.unitLifeMult));
    unit.maxLife = nextMax;
    if (unit.state !== 'DOWNED_IN_PLACE') {
      unit.life = Math.max(1, Math.min(nextMax, Math.round(nextMax * ratio)));
    }
    unit.attackScalar = Math.max(1, Math.round(base.atk));
    unit.actionIntervalFrames = computeSummonActionFramesV4(baseFrames, mults.totalSummonIas);
    if (world.frame === 0 && unit.uid === KEYSTONE_SINGLE_WOLF_UID_V43 && world.hero.v41DefenseWired && computeHighLevelPeakFactorV48(world.build.level, 0.58) < 1) {
      unit.nextActionFrame = Math.max(unit.nextActionFrame, 8);
    }
    unit.nextActionFrame = Math.min(unit.nextActionFrame, world.frame + unit.actionIntervalFrames);
    unit.sourcePenetration = world.hero.sourcePenetration;
  }
  if (world.build.primaryMasteryId === '8C' && world.companions.some((u) => u.category === 'Beast')) {
    ensure8CPackRosterV43(world, pools);
  }
}
