/**
 * Core-Sim v2 Extensible Mastery Plugin Registry, Single-Pass Stat Aggregator & V1->V2 Migrator
 * (`src/core-sim/v2/masteryRegistry.ts`)
 * Zero `if (secondaryMastery === 'xxx')` branches — 100% Open-Closed Principle compliant.
 */

import {
  AggregatedStatsV2,
  AuraAndCurseStripV2,
  CharBuildV2,
  DoctrineIdV2,
  EnemyTargetV2,
  EquippedOskillSourceV2,
  MasteryPluginId,
  MasteryPluginV2,
  PrimaryDoctrineSpecV2,
  SecondaryDoctrineSpecV2,
} from './types';
import {
  accumulateSecondaryNodeStatsV2,
  createEmptyAggregatedStatsV2,
  STANDARD_SECONDARY_RANKS,
  validateSecondaryRanksV2,
} from './budgetAuditor';
import {
  calcKeystoneSynergyAuxMultiplier,
  FourBucketEvalInputV2,
  resolveEnemyEffectiveResV2,
  resolveFourBucketSkillHitV2,
} from './damageEngine';
import {
  evalKeystoneAuxContributionV2,
  resolveKeystoneForTagsV2,
} from './keystoneMatrix';
import {
  activeOskillEffectsV2,
  FifthSlotGambitRuntimeStateV2,
  resolveAvailableOskillMountsV2,
  selectMountedFifthSlotOskillV2,
} from './oskillEngine';

const masteryRegistry = new Map<string, MasteryPluginV2>();

export function registerMasteryPluginV2(plugin: MasteryPluginV2): void {
  if (!plugin || !plugin.id) {
    throw new Error('MasteryPluginV2 must have a non-empty id');
  }
  masteryRegistry.set(plugin.id, plugin);
}

export function unregisterMasteryPluginV2(masteryId: MasteryPluginId): boolean {
  return masteryRegistry.delete(masteryId);
}

export function getMasteryPluginV2(masteryId: MasteryPluginId): MasteryPluginV2 {
  const found = masteryRegistry.get(masteryId);
  if (!found) {
    const first = masteryRegistry.values().next().value;
    if (!first) throw new Error(`MasteryPluginV2 '${masteryId}' not found and registry is empty`);
    return first;
  }
  return found;
}

export function hasMasteryPluginV2(masteryId: MasteryPluginId): boolean {
  return masteryRegistry.has(masteryId);
}

export function listMasteryPluginsV2(): MasteryPluginV2[] {
  return Array.from(masteryRegistry.values());
}

export function getPrimaryDoctrineV2(
  masteryId: MasteryPluginId,
  doctrineCode: DoctrineIdV2
): PrimaryDoctrineSpecV2 {
  const plugin = getMasteryPluginV2(masteryId);
  if (plugin.doctrines[doctrineCode]) return plugin.doctrines[doctrineCode];
  const firstKey = Object.keys(plugin.doctrines)[0];
  return plugin.doctrines[firstKey];
}

export function getSecondaryDoctrineV2(
  masteryId: MasteryPluginId,
  secDoctrineCode: DoctrineIdV2
): SecondaryDoctrineSpecV2 {
  const plugin = getMasteryPluginV2(masteryId);
  if (plugin.secDoctrines[secDoctrineCode]) return plugin.secDoctrines[secDoctrineCode];
  const firstKey = Object.keys(plugin.secDoctrines)[0];
  return plugin.secDoctrines[firstKey];
}

export function getTotalSecondaryAllocatedPointsV2(
  build: CharBuildV2,
  secDoc: SecondaryDoctrineSpecV2
): number {
  return validateSecondaryRanksV2([...secDoc.passiveNodes, secDoc.crossSkill].map(n => build.secRanks[n.id] ?? 0));
}

/**
 * Clean Schema-v2 Save Migration: converts legacy v1 positional arrays (`priSkills[6]`, `secSkills[4]`)
 * into keyed `CharBuildV2` with dynamic doctrine support and free respec token preservation.
 */
export function migrateLegacySlotToCharBuildV2(legacySlot: any): CharBuildV2 {
  const priId: MasteryPluginId = legacySlot?.primaryMastery || 'storm_sorcery';
  const secId: MasteryPluginId =
    legacySlot?.secondaryMastery && legacySlot.secondaryMastery !== priId
      ? legacySlot.secondaryMastery
      : 'horadric_arcanist';
  const level = Math.max(1, Math.min(99, Math.floor(legacySlot?.level || 1)));
  const lb = legacySlot?.charBuild || {};
  const priDocCode: DoctrineIdV2 = lb.doctrine || 'A';
  const secDocCode: DoctrineIdV2 = lb.secDoctrine || 'A';

  const priDoc = getPrimaryDoctrineV2(priId, priDocCode);
  const secDoc = getSecondaryDoctrineV2(secId, secDocCode);

  const priArr: number[] = Array.isArray(lb.priSkills) ? lb.priSkills : [0, 0, 0, 0, 0, 0];
  const secArr: number[] = Array.isArray(lb.secSkills) ? lb.secSkills : [0, 0, 0, 0];
  const isLegacyB = priDocCode === 'B';

  const priRanks: Record<string, number> = {
    [priDoc.slots.ward.id]: Math.max(0, Math.min(20, Math.floor(priArr[0] || 0))),
    [priDoc.slots.core.id]: Math.max(0, Math.min(20, Math.floor(priArr[1] || 0))),
    [priDoc.slots.aoe.id]: Math.max(0, Math.min(20, Math.floor((isLegacyB ? priArr[4] : priArr[2]) || 0))),
    [priDoc.slots.single.id]: Math.max(0, Math.min(20, Math.floor((isLegacyB ? priArr[5] : priArr[3]) || 0))),
  };

  const secRanks: Record<string, number> = {};
  let remaining = 24;
  for (const [i, node] of [...secDoc.passiveNodes, secDoc.crossSkill].entries()) {
    const rank = Number.isFinite(secArr[i]) ? Math.floor(secArr[i]) : 0;
    secRanks[node.id] = Math.max(0, Math.min(node.maxRank, remaining, rank));
    remaining -= secRanks[node.id];
  }

  return {
    schemaVersion: 2,
    primaryMastery: priId,
    secondaryMastery: secId,
    level,
    stats: {
      str: Math.max(0, Math.floor(lb.str || 0)),
      dex: Math.max(0, Math.floor(lb.dex || 0)),
      vit: Math.max(0, Math.floor(lb.vit || 0)),
      ene: Math.max(0, Math.floor(lb.ene || 0)),
    },
    priDoctrine: priDoc.code,
    secDoctrine: secDoc.code,
    priRanks,
    secRanks,
    mountedOskillId: null,
    // Grant +2 free beta migration respec tokens so players can freely re-allocate under v2 rules
    respecTokens: Math.max(3, Math.floor(lb.respecTokens || 0) + 2),
  };
}

/**
 * Generates a deterministic maxed Lv.88+ `CharBuildV2` allocation (`80` primary hard points,
 * `24` secondary points = `[8, 6, 7]` passives + `3` cross-skill, plus balanced Str/Dex/Vit/Ene)
 * for any arbitrary `priMastery x secMastery x priDoc x secDoc` (including dynamically added classes & Route C!).
 */
export function createStandardEndgameBuildV2(params: {
  primaryMastery: MasteryPluginId;
  secondaryMastery: MasteryPluginId;
  priDoctrine: DoctrineIdV2;
  secDoctrine: DoctrineIdV2;
  level?: number;
  secondaryPointsCap?: number;
  passiveDistribution?: [number, number, number, number];
}): CharBuildV2 {
  const level = params.level ?? 88;
  const priDoc = getPrimaryDoctrineV2(params.primaryMastery, params.priDoctrine);
  const secDoc = getSecondaryDoctrineV2(params.secondaryMastery, params.secDoctrine);

  const priRanks: Record<string, number> = {
    [priDoc.slots.ward.id]: 20,
    [priDoc.slots.core.id]: 20,
    [priDoc.slots.aoe.id]: 20,
    [priDoc.slots.single.id]: 20,
  };

  const cap = params.secondaryPointsCap ?? 24;
  let dist: [number, number, number, number] = params.passiveDistribution ?? [...STANDARD_SECONDARY_RANKS];
  if (!params.passiveDistribution && cap < 24) {
    if (cap === 0) dist = [0, 0, 0, 0];
    else if (cap === 1) dist = [1, 0, 0, 0];
    else {
      const s3 = cap >= 6 ? 1 : 0;
      const rem = cap - s3;
      const a = Math.ceil(rem / 3);
      const b = Math.ceil((rem - a) / 2);
      const c = Math.max(0, rem - a - b);
      dist = [a, b, c, s3];
    }
  }

  validateSecondaryRanksV2(dist, cap);
  const secRanks: Record<string, number> = {
    [secDoc.passiveNodes[0].id]: dist[0],
    [secDoc.passiveNodes[1].id]: dist[1],
    [secDoc.passiveNodes[2].id]: dist[2],
    [secDoc.crossSkill.id]: dist[3],
  };

  const totalAttrBudget = Math.max(0, (level - 1) * 5 + 15);
  const pa = priDoc.primaryAttribute;
  const primaryInvest = Math.round(totalAttrBudget * 0.42);
  const vitInvest = totalAttrBudget - primaryInvest;

  return {
    schemaVersion: 2,
    primaryMastery: params.primaryMastery,
    secondaryMastery: params.secondaryMastery,
    level,
    stats: {
      str: pa === 'str' ? primaryInvest : 0,
      dex: pa === 'dex' ? primaryInvest : 0,
      vit: vitInvest,
      ene: pa === 'ene' ? primaryInvest : 0,
    },
    priDoctrine: priDoc.code,
    secDoctrine: secDoc.code,
    priRanks,
    secRanks,
    mountedOskillId: null,
    respecTokens: 3,
  };
}

export interface AggregateBuildContextV2 {
  build: CharBuildV2;
  gearStats?: Partial<AggregatedStatsV2>;
  hasEquippedShield?: boolean;
  activeMainWeaponTag?: string | null;
  oskillSources?: EquippedOskillSourceV2[];
  state?: FifthSlotGambitRuntimeStateV2;
}

export function aggregateBuildStatsV2(ctx: AggregateBuildContextV2) {
  const {
    build,
    gearStats = {},
    hasEquippedShield = false,
    activeMainWeaponTag = null,
    oskillSources = [],
  } = ctx;

  const stats = createEmptyAggregatedStatsV2();

  // 1. Base gear stats
  for (const [k, v] of Object.entries(gearStats)) {
    if (typeof v === 'number' && k in stats) {
      stats[k as keyof AggregatedStatsV2] += v;
    }
  }

  // 2. Declarative secondary mastery passive nodes (0 points -> strictly 0 stats!)
  const secDoc = getSecondaryDoctrineV2(build.secondaryMastery, build.secDoctrine);
  const secAllocatedTotal = getTotalSecondaryAllocatedPointsV2(build, secDoc);
  for (const node of secDoc.passiveNodes) {
    const rk = build.secRanks[node.id] ?? 0;
    accumulateSecondaryNodeStatsV2(node, rk, stats, hasEquippedShield);
  }

  const crossRank = build.secRanks[secDoc.crossSkill.id] ?? 0;
  if (crossRank > 0) {
    stats.cross_skill_cdr_pct = Math.min(55, (stats.cross_skill_cdr_pct || 0) + Math.round(crossRank * 2.2));
    stats.keystone_synergy_pct = (stats.keystone_synergy_pct || 0) + Math.round(crossRank * 1.2);
  }

  // 3. 18-point Battlefield Manifestation passive bonuses (strictly gated at >= 18!)
  const isManifested = secAllocatedTotal >= 18;
  if (isManifested) {
    for (const bonus of secDoc.manifestation.passiveBonusesAt18) {
      if (bonus.stat === 'shield_block_post_pct' && !hasEquippedShield) continue;
      stats[bonus.stat] = (stats[bonus.stat] || 0) + bonus.value;
    }
  }

  // 4. 5th-Slot Oskill resolution & active buff injection
  const availableOskills = resolveAvailableOskillMountsV2({
    nativeRanks: build.priRanks,
    allSkillsBonus: stats.all_skills || 0,
    sources: oskillSources.map(src => {
      const remaining = ctx.state?.charges[src.itemId];
      return remaining === undefined ? src : { ...src, curCharges: remaining };
    }),
    activeMainWeaponTag,
  });
  const mountedOskill = selectMountedFifthSlotOskillV2(availableOskills, build.mountedOskillId);
  const preparation = selectMountedFifthSlotOskillV2(availableOskills, build.preparationOskillId);
  const passiveRescue = availableOskills.find(m => m.passiveRescue && m.eligibleToActivate) ?? null;
  const effects = ctx.state ? activeOskillEffectsV2(ctx.state, availableOskills) : [];
  for (const { mount } of effects) {
    const buffMods = mount.spec.activeBuffEffects?.(mount.effectiveSkillLevel) ?? {};
    for (const [bk, bv] of Object.entries(buffMods)) {
      if (typeof bv === 'number' && bk in stats) {
        stats[bk as keyof AggregatedStatsV2] += bv;
      }
    }
  }

  // 5. Hard caps
  const drCap = build.primaryMastery === 'shadow_assassin' ? 55 : 50;
  stats.phys_dr_pct = Math.max(0, Math.min(drCap, stats.phys_dr_pct));
  stats.dodge_pct = Math.max(0, Math.min(45, stats.dodge_pct));
  stats.pack_intercept_pct = Math.max(0, Math.min(45, stats.pack_intercept_pct));
  stats.crit_pct = Math.max(0, Math.min(85, stats.crit_pct));
  stats.cb_pct = Math.max(0, Math.min(85, stats.cb_pct));
  stats.cross_skill_cdr_pct = Math.max(0, Math.min(55, stats.cross_skill_cdr_pct));

  return {
    stats,
    secDoc,
    secAllocatedTotal,
    isAwakened: secAllocatedTotal >= 6,
    isManifested,
    crossRank,
    availableOskills,
    mountedOskill,
    preparation: preparation?.spec.allowPreparation ? preparation : null,
    passiveRescue,
    effects,
  };
}

/**
 * Computes full combat performance (Main Skill 4-Bucket DPS + 6-pt Keystone Proc DPS +
 * 4th-Slot Cross-Active DPS + 18-pt Manifestation Entity DPS + Effective Health EHP)
 * for any combination on any target scenario.
 */
export interface CombatProfileInputV2 extends AggregateBuildContextV2 {
  activeSlotRole: 'aoe' | 'single';
  avgWeaponDamage: number;
  weaponDamage?: FourBucketEvalInputV2['weaponDamage'];
  addedDamage?: FourBucketEvalInputV2['addedDamage'];
  baseShieldBlockPct?: number;
  enemy: EnemyTargetV2;
  packTargetCount: number;
  auraCurse?: AuraAndCurseStripV2;
}

export function evaluateFullBuildCombatProfileV2(params: CombatProfileInputV2) {
  const {
    build,
    activeSlotRole,
    avgWeaponDamage,
    hasEquippedShield = false,
    baseShieldBlockPct = 0,
    enemy,
    packTargetCount,
    auraCurse,
  } = params;

  const priDoc = getPrimaryDoctrineV2(build.primaryMastery, build.priDoctrine);
  const agg = aggregateBuildStatsV2(params);

  const mainSkill = priDoc.slots[activeSlotRole];
  const sibSkill = priDoc.slots[activeSlotRole === 'aoe' ? 'single' : 'aoe'];

  const keystone = resolveKeystoneForTagsV2(
    build.primaryMastery,
    build.secondaryMastery,
    mainSkill.archetypeTag,
    agg.secDoc.infusionTag,
    agg.secAllocatedTotal
  );

  const hardRanks = {
    mainSelf: build.priRanks[mainSkill.id] || 0,
    siblingMain: build.priRanks[sibSkill.id] || 0,
    ward: build.priRanks[priDoc.slots.ward.id] || 0,
    core: build.priRanks[priDoc.slots.core.id] || 0,
  };

  const effectiveSlvl = Math.max(1, hardRanks.mainSelf + (agg.stats.all_skills || 0));
  const attributeValues = {
    str: 25 + build.stats.str,
    dex: 25 + build.stats.dex,
    vit: 25 + build.stats.vit,
    ene: 25 + build.stats.ene,
  };

  const mainHitInput: FourBucketEvalInputV2 = {
    weaponDamage: params.weaponDamage,
    addedDamage: params.addedDamage,
    skill: mainSkill,
    effectiveSlvl,
    primaryAttribute: priDoc.primaryAttribute,
    attributeValues,
    avgWeaponDamage,
    stats: agg.stats,
    synergy: priDoc.synergy,
    hardRanks,
    secConversionElem: agg.secDoc.conversionElement,
    secAllocatedPts: agg.secAllocatedTotal,
    enemy,
    auraCurse,
    keystoneThroughputBonusPct: keystone.awakened ? keystone.spec.normalizedThroughputBonusPct : 0,
    rollMode: 'expected',
  };
  const hitRes = resolveFourBucketSkillHitV2(mainHitInput);

  const targetsHitByMain = Math.min(Math.max(1, packTargetCount), mainSkill.aoeTargetCap);
  const mainPackDps = (hitRes.directDamagePerAction * targetsHitByMain + hitRes.cbDamagePerAction) * hitRes.actionsPerSecond;

  // 6-pt Keystone Proc contribution
  const ksContrib = evalKeystoneAuxContributionV2({
    keystone,
    mainSkill,
    actionsPerSecond: hitRes.actionsPerSecond,
    heroLevel: build.level,
    secConversionElem: agg.secDoc.conversionElement,
    stats: agg.stats,
    enemy,
    auraCurse,
  });
  const keystonePackDps =
    ksContrib.keystoneProcDps * Math.min(Math.max(1, packTargetCount), 2);

  // 4th-Slot Cross-Active Support Skill (active only if crossRank > 0 or secAllocatedTotal >= 6)
  let crossSkillPackDps = 0;
  const crossActive = agg.crossRank > 0 || agg.secAllocatedTotal >= 6;
  const ksAuxMult = calcKeystoneSynergyAuxMultiplier(agg.stats.keystone_synergy_pct || 0);
  const lvlScale = 1 + Math.max(0, build.level - 1) * 0.085;

  let weakenUptime = 0;
  let warcryWeaken = 0;
  if (crossActive) {
    const cs = agg.secDoc.crossSkill;
    const effCrossRank = agg.crossRank + (agg.isAwakened ? 1 : 0) + (agg.isManifested ? 2 : 0);
    const cdrRatio = Math.min(0.55, (agg.stats.cross_skill_cdr_pct || 0) / 100);
    const periodTicks = Math.max(28, Math.round(cs.baseCooldownTicks * (1 - cdrRatio)));
    if (cs.weaken) {
      weakenUptime = Math.min(1, cs.weaken.durationTicks / periodTicks);
      const boss = enemy.tier === 'boss' || enemy.tier === 'uber';
      warcryWeaken = cs.weaken.pct * (boss ? cs.weaken.bossEffectiveness : 1);
    }
    const rawCross = (cs.basePowerAtLv1 + effCrossRank * cs.powerPerEffRank) * lvlScale * ksAuxMult;
    const crossRes = resolveEnemyEffectiveResV2(enemy, agg.secDoc.conversionElement, agg.stats, auraCurse);
    const crossSingleDps = rawCross * crossRes.mitigationMult * (25 / periodTicks);
    crossSkillPackDps = crossSingleDps * Math.min(Math.max(1, packTargetCount), 3);
  }

  // 18-pt Battlefield Manifestation Entity / Aura DPS (strictly 0 below 18 points!)
  let manifestationPackDps = 0;
  if (agg.isManifested) {
    const mf = agg.secDoc.manifestation;
    const summonScale = 1 + Math.max(0, agg.stats.inc_minion_construct_pct || 0) / 160;
    const rawMf = mf.basePulsePower * lvlScale * ksAuxMult * summonScale;
    const mfRes = resolveEnemyEffectiveResV2(enemy, agg.secDoc.conversionElement, agg.stats, auraCurse);
    const mfSingleDps = rawMf * mfRes.mitigationMult * (25 / Math.max(10, mf.tickPeriod));
    manifestationPackDps = mfSingleDps * Math.min(Math.max(1, packTargetCount), mf.targetCap);
  }

  const totalExpectedDps = Number(
    (mainPackDps + keystonePackDps + crossSkillPackDps + manifestationPackDps).toFixed(2)
  );

  // Effective Health Pool (EHP) integrating MaxLife, LifeMoreAura, PhysDR, Elemental Resists, Block, Dodge, Intercept & Mana/Ward Shields
  const baseLife = 260 + build.level * 8 + attributeValues.vit * 3.5 + (agg.stats.flat_life || 0) * 1.8;
  const maxHp = Math.round(
    (baseLife + (agg.stats.flat_shield_ward || 0)) * (1 + (agg.stats.life_more_aura_pct || 0) / 100)
  );
  const resCap = Math.min(90, 75 + (agg.stats.max_all_res_pct || 0));
  const avgElemRes = Math.min(
    resCap,
    Math.max(
      -50,
      (agg.stats.all_res_pct || 0) +
        ((agg.stats.fire_res_pct || 0) +
          (agg.stats.cold_res_pct || 0) +
          (agg.stats.light_res_pct || 0) +
          (agg.stats.poison_res_pct || 0)) /
          4
    )
  );
  const baselineWeaken = Math.min(25, Math.max(0, agg.stats.enemy_dmg_weaken_pct));
  const activeWeaken = Math.min(25, Math.max(baselineWeaken, warcryWeaken));
  const enemyOutput = 1 - (baselineWeaken + (activeWeaken - baselineWeaken) * weakenUptime) / 100;
  const physicalTaken = (1 - agg.stats.phys_dr_pct / 100) * enemyOutput;
  const elementalTaken = (1 - avgElemRes / 100) * enemyOutput;
  const blendedMitFactor = 1 / (0.55 * physicalTaken + 0.45 * elementalTaken);

  const shieldBlk = hasEquippedShield
    ? Math.min(75, Math.max(0, baseShieldBlockPct + (agg.stats.shield_block_post_pct || 0)))
    : 0;
  const avoidChance =
    1 -
    (1 - shieldBlk / 100) *
      (1 - (agg.stats.dodge_pct || 0) / 100) *
      (1 - (agg.stats.pack_intercept_pct || 0) / 100);
  const avoidMult = 1 / Math.max(0.22, 1 - Math.min(0.78, avoidChance));
  const manaWardMult = 1 + Math.min(0.35, (agg.stats.mana_shield_absorb_pct || 0) / 100);

  const effectiveEhp = Math.round(
    maxHp * blendedMitFactor * avoidMult * manaWardMult * ksContrib.defenseWardMoreMult
  );

  return {
    priDoc,
    secDoc: agg.secDoc,
    stats: agg.stats,
    secAllocatedTotal: agg.secAllocatedTotal,
    keystone,
    mountedOskill: agg.mountedOskill,
    preparation: agg.preparation,
    passiveRescue: agg.passiveRescue,
    effects: agg.effects,
    mainHitInput,
    weakenUptime,
    physicalTaken,
    elementalTaken,
    physicalTakenDuringWarcry: (1 - agg.stats.phys_dr_pct / 100) * (1 - activeWeaken / 100),
    hitResolution: hitRes,
    mainPackDps: Number(mainPackDps.toFixed(2)),
    keystonePackDps: Number(keystonePackDps.toFixed(2)),
    crossSkillPackDps: Number(crossSkillPackDps.toFixed(2)),
    manifestationPackDps: Number(manifestationPackDps.toFixed(2)),
    totalExpectedDps,
    maxHp,
    effectiveEhp,
  };
}
