/**
 * Core-Sim v2 Extensible Mastery Plugin Registry, Single-Pass Stat Aggregator & V1->V2 Migrator
 * (`src/core-sim/v2/masteryRegistry.ts`)
 * Zero `if (secondaryMastery === 'xxx')` branches — 100% Open-Closed Principle compliant.
 */

import {
  AggregatedStatsV2,
  ALL_ELEMENTS_V2,
  AuraAndCurseStripV2,
  CharBuildV2,
  DoctrineIdV2,
  ElementId,
  ElementVector6,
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
  createZeroElementVector6,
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
      : priId === 'storm_sorcery'
      ? 'horadric_arcanist'
      : 'storm_sorcery';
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
    [priDoc.slots.aoe.id]: Math.max(
      0,
      Math.min(20, Math.floor((isLegacyB ? priArr[4] : priArr[2]) || 0))
    ),
    [priDoc.slots.single.id]: Math.max(
      0,
      Math.min(20, Math.floor((isLegacyB ? priArr[5] : priArr[3]) || 0))
    ),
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
    mountedOskillId: legacySlot?.charBuildV2?.mountedOskillId ?? lb.mountedOskillId ?? null,
    respecTokens: Math.max(3, Math.floor(lb.respecTokens || 0)),
  };
}

/**
 * Live transactional synchronization between `slot.charBuild` (consumed by existing UI views)
 * and `slot.charBuildV2` (authoritative Core-Sim v2 keyed schema).
 * Preserves extensible v2 doctrines (e.g. 'C') and `mountedOskillId` while reflecting live rank changes.
 */
export function syncSlotCharBuildV2(slot: any): CharBuildV2 {
  if (!slot || typeof slot !== 'object') {
    return migrateLegacySlotToCharBuildV2({});
  }
  const priId: MasteryPluginId = slot.primaryMastery || 'storm_sorcery';
  const secId: MasteryPluginId =
    slot.secondaryMastery && slot.secondaryMastery !== priId
      ? slot.secondaryMastery
      : priId === 'storm_sorcery'
      ? 'horadric_arcanist'
      : 'storm_sorcery';

  const lb = slot.charBuild || {};
  const existingV2: CharBuildV2 | null =
    slot.charBuildV2 && slot.charBuildV2.schemaVersion === 2 ? slot.charBuildV2 : null;

  // Allow v2 doctrines beyond A/B (e.g. 'C') when set on charBuild.doctrine or charBuildV2.priDoctrine
  const priDocCode: DoctrineIdV2 =
    lb.doctrine || existingV2?.priDoctrine || 'A';
  const secDocCode: DoctrineIdV2 =
    lb.secDoctrine || existingV2?.secDoctrine || 'A';

  const priDoc = getPrimaryDoctrineV2(priId, priDocCode);
  const secDoc = getSecondaryDoctrineV2(secId, secDocCode);

  const priArr: number[] = Array.isArray(lb.priSkills) ? lb.priSkills : [0, 0, 0, 0, 0, 0];
  let secArr: number[] = Array.isArray(lb.secSkills) ? lb.secSkills : [0, 0, 0, 0];

  // Enforce 24-point secondary cap
  let s0 = Math.max(0, Math.min(12, Math.floor(secArr[0] || 0)));
  let s1 = Math.max(0, Math.min(12, Math.floor(secArr[1] || 0)));
  let s2 = Math.max(0, Math.min(12, Math.floor(secArr[2] || 0)));
  let s3 = Math.max(0, Math.min(12, Math.floor(secArr[3] || 0)));
  if (s0 + s1 + s2 + s3 > 24) {
    let rem = 24;
    s0 = Math.min(s0, rem); rem -= s0;
    s1 = Math.min(s1, rem); rem -= s1;
    s2 = Math.min(s2, rem); rem -= s2;
    s3 = Math.min(s3, rem);
  }
  secArr = [s0, s1, s2, s3];

  const priRanks: Record<string, number> = {
    ...(existingV2 && existingV2.primaryMastery === priId ? existingV2.priRanks : {}),
  };
  if (priDocCode === 'A' || priDocCode === 'B') {
    const isB = priDocCode === 'B';
    priRanks[priDoc.slots.ward.id] = Math.max(0, Math.min(20, Math.floor(priArr[0] || 0)));
    priRanks[priDoc.slots.core.id] = Math.max(0, Math.min(20, Math.floor(priArr[1] || 0)));
    priRanks[priDoc.slots.aoe.id] = Math.max(
      0,
      Math.min(20, Math.floor((isB ? priArr[4] : priArr[2]) || 0))
    );
    priRanks[priDoc.slots.single.id] = Math.max(
      0,
      Math.min(20, Math.floor((isB ? priArr[5] : priArr[3]) || 0))
    );
  } else {
    for (const role of ['ward', 'core', 'aoe', 'single'] as const) {
      const skId = priDoc.slots[role].id;
      if (typeof priRanks[skId] !== 'number') {
        priRanks[skId] = Math.max(0, Math.min(20, Math.floor(priArr[role === 'ward' ? 0 : role === 'core' ? 1 : role === 'aoe' ? 2 : 3] || 0)));
      }
    }
  }

  const secRanks: Record<string, number> = {
    [secDoc.passiveNodes[0].id]: s0,
    [secDoc.passiveNodes[1].id]: s1,
    [secDoc.passiveNodes[2].id]: s2,
    [secDoc.crossSkill.id]: s3,
  };

  const synced: CharBuildV2 = {
    schemaVersion: 2,
    primaryMastery: priId,
    secondaryMastery: secId,
    level: Math.max(1, Math.min(99, Math.floor(slot.level || 1))),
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
    mountedOskillId: lb.mountedOskillId ?? existingV2?.mountedOskillId ?? null,
    respecTokens: typeof lb.respecTokens === 'number' ? lb.respecTokens : 3,
  };

  slot.schemaVersion = 2;
  slot.charBuildV2 = synced;
  return synced;
}

/**
 * Classifies per-item resistance pierce & elemental damage modifiers into strict 6-element v2 vectors.
 * Eliminates the legacy single-bucket omni-pierce exploit where lightning gear pierced off-element magic/cold/fire!
 */
export function classifyEquippedElemPierceAndIncV2(
  equipped: Record<string, any>,
  heroPrimaryElem: ElementId
): {
  gearPierceByElem: ElementVector6;
  gearPierceAllElem: number;
  gearIncByElem: ElementVector6;
} {
  const gearPierceByElem = createZeroElementVector6();
  const gearIncByElem = createZeroElementVector6();
  let gearPierceAllElem = 0;

  if (!equipped || typeof equipped !== 'object') {
    return { gearPierceByElem, gearPierceAllElem, gearIncByElem };
  }

  const inferItemElement = (it: any): ElementId | 'all_elem' => {
    const idStr = `${it.uniqueId || ''} ${it.activeRunewordId || ''} ${it.setItemId || ''} ${it.baseId || ''} ${it.displayName || ''}`.toLowerCase();
    if (/griffon|thunder|storm|lightning|light|格里风|雷霆|闪电|电/.test(idStr)) return 'light';
    if (/fathom|nightwing|frost|glacial|rift|cold|ice|死亡深度|夜翼|冰|霜|寒/.test(idStr)) return 'cold';
    if (/phoenix|flicker|hellfire|eschuta|meteor|fire|flame|凤凰|摇曳|狱火|脾气|火|焰/.test(idStr)) return 'fire';
    if (/dweb|bramble|venom|trang|plague|poison|破隐|荆棘|塔格奥|瘟疫|毒/.test(idStr)) return 'poison';
    if (/white|obsession|ossuary|astral|kulle|magic|arcane|白色|执念|骨|星轨|库勒|奥术|纯魔/.test(idStr)) return 'magic';
    if (/reaper|grief|executioner|guillotine|warlord|phys|丧钟|悔恨|断头|战领|物理/.test(idStr)) return 'phys';
    if (/infinity|sunder_all|prism|无限|全元素|棱镜/.test(idStr)) return 'all_elem';
    return heroPrimaryElem || 'light';
  };

  const activeSlots = [
    'weapon',
    'helm',
    'armor',
    'shield',
    'amulet',
    'belt_eq',
    'gloves',
    'boots',
    'ring',
    'ring_2',
  ];

  for (const slot of activeSlots) {
    const it = equipped[slot];
    if (!it || !it.identified || it.ethBroken || !Array.isArray(it.modifiers)) continue;
    const inferredElem = inferItemElement(it);

    for (const m of it.modifiers) {
      if (!m || !(m.value > 0)) continue;
      const st = m.stat;
      if (st === 'pierce_phys') gearPierceByElem.phys += m.value;
      else if (st === 'pierce_fire') gearPierceByElem.fire += m.value;
      else if (st === 'pierce_cold') gearPierceByElem.cold += m.value;
      else if (st === 'pierce_light') gearPierceByElem.light += m.value;
      else if (st === 'pierce_magic') gearPierceByElem.magic += m.value;
      else if (st === 'pierce_poison') gearPierceByElem.poison += m.value;
      else if (st === 'pierce_all_elem') gearPierceAllElem += m.value;
      else if (st === 'enemy_light_res_pierce') {
        if (inferredElem === 'all_elem') {
          gearPierceAllElem += Math.max(1, Math.round(m.value * 0.45));
        } else {
          gearPierceByElem[inferredElem] += m.value;
        }
      } else if (st === 'inc_dmg_phys') gearIncByElem.phys += m.value;
      else if (st === 'inc_dmg_fire') gearIncByElem.fire += m.value;
      else if (st === 'inc_dmg_cold') gearIncByElem.cold += m.value;
      else if (st === 'inc_dmg_light') gearIncByElem.light += m.value;
      else if (st === 'inc_dmg_magic') gearIncByElem.magic += m.value;
      else if (st === 'inc_dmg_poison') gearIncByElem.poison += m.value;
    }
  }

  return { gearPierceByElem, gearPierceAllElem, gearIncByElem };
}

/**
 * Quest-free benchmark: one shared skill point and five attribute points per level.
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

  if (!Number.isInteger(level) || level < 1 || level > 99) throw new RangeError('Invalid build level');
  const cap = params.secondaryPointsCap ?? Math.min(24, level - 1);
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

  const spent = validateSecondaryRanksV2(dist, cap);
  if (spent > level) throw new RangeError('Secondary ranks exceed shared skill budget');
  const priRanks: Record<string, number> = {};
  const roles = ['single', 'aoe', 'core', 'ward'] as const;
  for (const [i, role] of roles.entries()) {
    priRanks[priDoc.slots[role].id] = Math.min(20, Math.floor((level - spent + 3 - i) / 4));
  }
  const secRanks: Record<string, number> = {
    [secDoc.passiveNodes[0].id]: dist[0],
    [secDoc.passiveNodes[1].id]: dist[1],
    [secDoc.passiveNodes[2].id]: dist[2],
    [secDoc.crossSkill.id]: dist[3],
  };

  const totalAttrBudget = level * 5;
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
  heroHpRatio?: number;
  incomingPhysicalShare?: number;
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
    heroHpRatio: params.heroHpRatio,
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

  function weightedMitigation(weights: Partial<ElementVector6>) {
    let factor = 0;
    for (const el of ALL_ELEMENTS_V2) {
      const weight = weights[el] ?? 0;
      if (weight > 0) factor += weight * resolveEnemyEffectiveResV2(enemy, el, agg.stats, auraCurse).mitigationMult;
    }
    return factor;
  }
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
    const crossSingleDps = rawCross * weightedMitigation(cs.elementWeights) * (25 / periodTicks);
    crossSkillPackDps = crossSingleDps * Math.min(Math.max(1, packTargetCount), 3);
  }

  // 18-pt Battlefield Manifestation Entity / Aura DPS (strictly 0 below 18 points!)
  let manifestationPackDps = 0;
  if (agg.isManifested) {
    const mf = agg.secDoc.manifestation;
    const summonScale = 1 + Math.max(0, agg.stats.inc_minion_construct_pct || 0) / 160;
    const rawMf = mf.basePulsePower * lvlScale * ksAuxMult * summonScale;
    const mfSingleDps = rawMf * weightedMitigation(mf.elementWeights) * (25 / Math.max(10, mf.tickPeriod));
    manifestationPackDps = mfSingleDps * Math.min(Math.max(1, packTargetCount), mf.targetCap);
  }

  const totalExpectedDps = Number(
    (mainPackDps + keystonePackDps + crossSkillPackDps + manifestationPackDps).toFixed(2)
  );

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
  const physShare = params.incomingPhysicalShare ?? 0.55;
  if (!(physShare >= 0 && physShare <= 1)) throw new RangeError('Invalid incoming physical share');
  const blendedMitFactor = 1 / (physShare * physicalTaken + (1 - physShare) * elementalTaken);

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
