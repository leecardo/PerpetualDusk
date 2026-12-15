/**
 * PerpetualDusk V3 · S6 Combat Projections, Single-Variable Attribute Perturbation,
 * Complete Page 13 (`13:C01–C15`), Complete Page 14 (`14:B01–B22`), Page 11 `X09` & Page 16 Goal-Gap Read-Models
 * (`src/core-sim/v3/combatProjectionsAndPerturbation.ts`)
 *
 * Implements:
 *  - `AUTOMATION.md` §实战投影 (`Q103–Q106, Q127`, `X10`):
 *      * 3-Scope (`encounter / recent60s / session`) × 3-Dimension (`element / source / mode`) combat ledger
 *        projection + 5s death timeline recap (`BattleAnalyticsLedgerV3`).
 *      * Isolated single-variable attribute perturbation (`+max(1, round(T1_upper * 0.10))` & discrete `+1`,
 *        distance to next speed breakpoint, key authorization removal, single real item swap), strict
 *        separation of `measured_combat` vs `estimated_perturbation` (`X10`), zero combat log pollution,
 *        and zero player training ground (`不新增训练入口`).
 *  - `docs/13_CHARACTER_REFACTOR.md` (`13:C01–C15`) & `UI.md` (`X01, X04, X10`):
 *      * Unified character header, single visible 4-tab controller (`overview | skills | details | tactics`),
 *        milestone 4-attribute breakdown (`156 / 136 / 260 / 120`), `+1 / +min(5,rem)` truncation,
 *        preview-before-commit smart allocation & respec (`STALE` diff retention `X04`), independent A/B route
 *        lock protection, hard vs gear-soft rank separation, 5-group aligned combat details + 6-row conversion
 *        gap jump (`X01`) + Measured/Estimated split (`X10`), and Auto Tactics + 6-Preset + 5th oskill + `PD3.1.` share.
 *  - `docs/14_BATTLE_REFACTOR.md` (`14:B01–B22`) & `UI.md` (`X05, X08, X11`):
 *      * 2-line battle header (top risk/stop reason, diagnostics collapsed), 3 render tiers (`hd2d | fc_8bit | text`
 *        with zero blank canvas in `text` & auto-expanded 3-column details), fixed-slot HUD (`5–8`, `9` tri-state,
 *        `F`, `1–4` potions & merc buyback), fixed-height recent loot bar (UID-based inspect), single 5-act `D0–D15`
 *        route axis + 9 contextual decision states, Ancient Waypoint direct mode in-place swap, unified extraction
 *        (`E` safe deposit vs `T` lossy emergency retreat), read-only offline report viewer (`无领取按钮`), and
 *        battle-only dynamic emergency dock (`B19`).
 *  - `UI.md` `X09` (Page 11 Sunder charm removal resistance/immunity risk & 3rd keystone conflict block) &
 *    Page 16 Codex Goal-Gap diagnosis (`S6 接入目标缺口`).
 *
 * Zero-DOM pure TypeScript module.
 */

import { type BattleAnalyticsLedgerV3, type BattleLedgerProjectionV3, type DeathRecap5sReportV3 } from './battleLedger';
import {
  BLEED_BASE_COEFF_PER_SEC_V3,
  IGNITE_BASE_COEFF_PER_SEC_V3,
  POISON_BASE_COEFF_PER_SEC_V3,
} from './ailmentsAndReactions';
import {
  type ActionSpeedDriverV3,
  calcActionFramesV3,
  calcCooldownFramesV3,
  calcPeriodicIntervalFramesV3,
  inspectSpeedBreakpointV3,
} from './breakpoints';
import { computeWeaponHandVectorWV3, resolveTargetResistanceStep6V3, sumVec6, type TargetDefenseProfileV3, zeroVec6 } from './combatMath';
import {
  compileCharacterSnapshotV3,
  type CompiledCharacterSheetV3,
  evaluateCompiledSkillHitV3,
} from './compiler';
import { compareCodePointsV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import {
  buildDefaultRouteGoalV3,
  computeRawRowConversionRatiosV3,
  recognizeOrResolveBuildGoalV3,
} from './goalAndOptimizer';
import {
  buildPage16FullCodexReadModelV3,
  type CrossPageLocationStackV3,
  escapeHtmlPureV3,
} from './grailAndCodexProjections';
import { ALL_AFFIX_ENTRIES_V3 } from './itemAffixPool';
import { ALL_10_ORANGE_CRAFT_RECIPES_V3, ALL_72_RUNEWORDS_V3, ORDINARY_136_UNIQUES_V3 } from './itemCatalog';
import { previewCharmRemovalRiskV3, validateComprehensiveSlotLoadoutV3 } from './itemFactoryV3';
import {
  buildPage13CharacterMasteryPreviewV3,
  type Page13CharacterMasteryReadModelV3,
} from './masteryProjections';
import { getRouteKitV3, MASTERY_IDENTITY_CATALOG_V3 } from './masteryRoutes';
import { getOrderedPairKeystoneV3 } from './pairKeystones';
import {
  calcLevelPointBudgetV3,
  MAX_HERO_LEVEL_V3,
  PRIMARY_SLOT_HARD_CAPS_V3,
  resolvePrimarySkillTreeV3,
  resolveSecondaryPoolV3,
} from './pointsAndPools';
import {
  buildDefaultTacticsConfigForRouteV3,
  calcRespecGoldCostV3,
  createDefaultAutomationAuthV3,
  getUnlockedPresetSlotCountV3,
} from './presetsAndTactics';
import {
  calcCumulativeXpForLevelV3,
  calcMapMonsterLevelV3,
  depositExpeditionLootAtCampV3,
  type DifficultyIdV3,
  HIGH_VALUE_STAGING_CAP_V3,
  MAP_NODE_BY_ID_V3,
  MAP_NODES_D0_TO_D15_V3,
  resolveCurrentTerrorZoneNodeIdV3,
  retreatWithExpeditionLossV3,
} from './progressionAndLoot';
import { readCommittedOfflineReportReadOnlyV3 } from './offlineStateMachine';
import { deepCloneV3, signDomainSnapshotV3 } from './saveProtocol';
import {
  type CharacterSlotV3,
  type CharmPlacementV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  type ElementV3,
  type EquipSlotV3,
  type IntentFailureV3,
  type ItemInstanceV3,
  type NormalizedEffectV3,
  type RouteBranchV3,
  type SkillSlotKeyV3,
  V3_CONTENT_REV_S6,
  type Vec6,
} from './types';
import {
  calcEffectiveSentryCapV3,
  calcHeroBareSpellScaleSV3,
  calcSummonCapacityV3,
  compileMercenarySheetV3,
  compileSummonWhitelistProfileV3,
  compileTrapWhitelistProfileV3,
} from './unitsAndSummons';

// ==================== 1. Single-Variable Attribute Perturbation (`Q105, Q127, X10`) ====================

export interface PerturbationRankingRowV3 {
  statKey: string;
  labelZh: string;
  sourceKind: 'estimated_perturbation';
  perturbationDeltaApplied: number;
  relativeClearGainRatio: number;
  relativeBossGainRatio: number;
  relativeObjectiveGainRatio: number;
  crossesSpeedBreakpoint: boolean;
  scenarioNoteZh: string;
}

export interface CombatAnalyticsAndPerturbationViewV3 {
  compiledDigestSha256: string;
  hasTrainingGroundEntry: false;
  measuredCombat: {
    sourceKind: 'measured_combat';
    ledgerProjection: BattleLedgerProjectionV3;
    deathRecap5s: DeathRecap5sReportV3 | null;
  };
  estimatedPerturbation: {
    sourceKind: 'estimated_perturbation';
    sampleScenarioZh: string;
    topRankedStats: PerturbationRankingRowV3[];
    nextSpeedBreakpointDeltaPctPts: number | null;
    keyAuthorizationRemovalLossRatio: number;
  };
}

/**
 * Computes isolated single-variable perturbations (`+max(1, round(T1_upper * 0.10))`) on a disposable
 * snapshot clone (`只在副本作单变量扰动，标注估算、场景和样本，不写实战日志，不新增训练入口`, `Q105, Q127, X10`).
 * Strictly filters out `0`-impact stats (`零影响不填榜`) and breaks ties by ASCII `statKey`.
 */
function makePerturbationSyntheticEffectV3(spec: {
  id: string;
  key: string;
  scope?: NormalizedEffectV3['scope'];
  op: NormalizedEffectV3['op'];
  rawValue: number;
  normalizedValue: number;
  unit: NormalizedEffectV3['unit'];
}): NormalizedEffectV3 {
  return {
    id: spec.id,
    key: spec.key,
    scope: spec.scope ?? 'self',
    op: spec.op,
    rawValue: spec.rawValue,
    normalizedValue: spec.normalizedValue,
    unit: spec.unit,
    condition: { kind: 'always' },
    group: 'perturbation_probe',
    limit: null,
    sourceId: 'perturbation_clone_probe',
    refId: null,
    fromElement: null,
    toElement: null,
    matchTags: [],
    icdFrames: null,
    cooldownFrames: null,
    originHand: 'global',
  };
}

export function evaluateAttributePerturbationsV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  liveLedger?: BattleAnalyticsLedgerV3 | null;
  lastDeathFrame?: number | null;
}): CombatAnalyticsAndPerturbationViewV3 {
  const slotOrig = params.snapshot.slots[params.slotId];
  if (!slotOrig) {
    throw new Error(`[V3 Perturbation] Missing slot "${params.slotId}"`);
  }
  const baseCompiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
  const kit = getRouteKitV3(baseCompiled.primaryMastery, baseCompiled.routeBranch);
  const routeKey = `${baseCompiled.primaryMastery}.${baseCompiled.routeBranch}`;
  const activeMutex = baseCompiled.primaryTree.activeMutexNode;
  const pSkill = kit.skills.P;
  const qSkill = kit.skills.Q;
  const pTags = pSkill.tagProfile;
  const qTags = qSkill.tagProfile;
  const hasSummonSkillInKit = Object.values(kit.skills).some(sk => sk.tagProfile.mode === 'summon');
  const isSummonRoute =
    routeKey === 'necrotic_artifice.A' ||
    (hasSummonSkillInKit && routeKey !== 'primal_druid.B');
  const isTrapRoute = pTags.mode === 'trap' || qTags.mode === 'trap';
  const isSpellRoute = pTags.mode === 'spell' && !isSummonRoute && !isTrapRoute;
  const isDotFocused =
    pTags.nature === 'dot' ||
    qTags.nature === 'dot' ||
    routeKey === 'necrotic_artifice.B' ||
    (routeKey === 'storm_sorcery.B' && slotOrig.routePolarity === 'fire') ||
    (routeKey === 'primal_druid.B' && activeMutex === 'L') ||
    baseCompiled.effects.some(
      e =>
        e.key === 'dmg_dot' ||
        e.key === 'dmg_bleed' ||
        e.key === 'dmg_ignite' ||
        e.key === 'dmg_poison_dot' ||
        e.key === 'ignite_chance' ||
        e.key === 'bleed_chance' ||
        e.key === 'poison_chance'
    );

  const curNode = MAP_NODE_BY_ID_V3[slotOrig.currentMapId] ?? MAP_NODE_BY_ID_V3.D1;
  const mlvl = calcMapMonsterLevelV3({
    nodeNumber: Math.max(1, curNode.nodeNumber),
    difficulty: slotOrig.unlockedDifficulty ?? 'normal',
    worldTier: slotOrig.unlockedWorldTier ?? 0,
    isTerrorZone: false,
  });

  const primaryDriver: ActionSpeedDriverV3 = isTrapRoute
    ? 'deploy'
    : isSpellRoute
      ? routeKey === 'storm_sorcery.A'
        ? 'fcr_arc'
        : 'fcr_normal'
      : 'ias';

  const getDriverSpeedPct = (c: CompiledCharacterSheetV3, drv: ActionSpeedDriverV3): number =>
    drv === 'ias' ? c.speedsPctPts.ias : drv === 'deploy' ? c.speedsPctPts.deploy : c.speedsPctPts.fcr;

  // Dominant active hero element (accounting for actual raw-row conversions & route polarity)
  const detectDominantElement = (c: CompiledCharacterSheetV3): ElementV3 => {
    const convTargets = new Map<ElementV3, number>();
    for (const e of c.effects) {
      if (e.op === 'convert' && e.toElement && e.normalizedValue > 0) {
        if (isSummonRoute && e.scope === 'summon') {
          convTargets.set(e.toElement, (convTargets.get(e.toElement) ?? 0) + e.normalizedValue);
        } else if (!isSummonRoute && e.scope !== 'summon') {
          convTargets.set(e.toElement, (convTargets.get(e.toElement) ?? 0) + e.normalizedValue);
        }
      }
    }
    let bestConvEl: ElementV3 | null = null;
    let bestConvVal = 0;
    for (const [el, v] of convTargets.entries()) {
      if (v > bestConvVal) {
        bestConvVal = v;
        bestConvEl = el;
      }
    }
    if (bestConvEl && bestConvVal >= 0.4) return bestConvEl;
    if (routeKey === 'storm_sorcery.B') {
      return slotOrig.routePolarity === 'fire' ? 'fire' : 'cold';
    }
    if (routeKey === 'valkyrie_ranger.B') return 'light';
    if (routeKey === 'primal_druid.A') return activeMutex === 'R' ? 'fire' : 'cold';
    const flatByEl: Record<ElementV3, number> = { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
    for (const e of c.effects) {
      if (e.op === 'flat') {
        for (const el of ELEMENT_ORDER_V3) {
          if (e.key === `flat_attack_${el}` || e.key === `flat_spell_${el}` || e.key === `flat_generic_${el}`) {
            flatByEl[el] += e.normalizedValue;
          }
        }
      }
    }
    let bestFlatEl: ElementV3 | null = null;
    let bestFlat = 15;
    for (const el of ELEMENT_ORDER_V3) {
      if (el !== 'phys' && flatByEl[el] > bestFlat) {
        bestFlat = flatByEl[el];
        bestFlatEl = el;
      }
    }
    if (bestFlatEl) return bestFlatEl;
    const qNonPhys = qTags.nativeElements.find(el => el !== 'phys');
    if (qNonPhys && pTags.nativeElements[0] === 'phys' && qTags.mode === 'spell') return qNonPhys;
    return pTags.nativeElements[0] ?? qTags.nativeElements[0] ?? 'phys';
  };

  const domElem = detectDominantElement(baseCompiled);

  const evaluateTrueMechanicalClearAndBoss = (
    c: CompiledCharacterSheetV3,
    snapForMerc: DomainSnapshotV3
  ): { clearScore: number; bossScore: number; frames: number; nextDelta: number | null } => {
    const sl = snapForMerc.slots[params.slotId]!;
    const bp = inspectSpeedBreakpointV3(
      primaryDriver,
      getDriverSpeedPct(c, primaryDriver),
      primaryDriver === 'ias' ? c.mainHandWeapon.baseFrames : undefined
    );
    const activeRouteCond = (eff: NormalizedEffectV3): boolean =>
      eff.condition.kind === 'always' ||
      (eff.condition.kind === 'route_is' && eff.condition.routeKey === routeKey) ||
      (eff.condition.kind === 'node_is' && eff.condition.choice === activeMutex);

    const sumStat = (key: string, scopeFilter?: NormalizedEffectV3['scope']): number => {
      let s = 0;
      for (const e of c.effects) {
        if (e.key !== key) continue;
        if (scopeFilter && e.scope !== scopeFilter) continue;
        if (!activeRouteCond(e)) continue;
        s += e.normalizedValue;
      }
      return s;
    };
    const hasGrant = (key: string): boolean =>
      c.effects.some(e => e.key === key && e.normalizedValue > 0 && activeRouteCond(e));

    const clearTarget: TargetDefenseProfileV3 = {
      targetId: 'pert_pack_mob',
      targetKind: 'monster',
      level: mlvl,
      armor: mlvl * 14,
      baseResPctPts: [20, 30, 30, 30, 30, 25] as Vec6,
      currentLife: 50000,
      maxLife: 50000,
      currentWard: 0,
      isBoss: false,
      isElite: false,
    };
    const bossTarget: TargetDefenseProfileV3 = {
      targetId: 'pert_act_boss',
      targetKind: 'monster',
      level: mlvl + 3,
      armor: (mlvl + 3) * 28,
      baseResPctPts: [35, 55, 55, 55, 55, 45] as Vec6,
      currentLife: 250000,
      maxLife: 250000,
      currentWard: 0,
      isBoss: true,
      isElite: true,
    };
    const calcElemResMult = (
      el: ElementV3,
      tgt: TargetDefenseProfileV3,
      pierceVec: Vec6,
      sunders: Readonly<Partial<Record<ElementV3, boolean>>>
    ): number => {
      const unitPre = zeroVec6();
      const idx = ELEMENT_INDEX_V3[el];
      unitPre[idx] = 1;
      return resolveTargetResistanceStep6V3(unitPre, tgt, pierceVec, sunders, c.level).resMultiplier[idx];
    };

    const hpFloorRatio = sl.activeGoalConfig?.hpFloor ?? (routeKey === 'zealot_penitent.B' && activeMutex === 'R' ? 0.2 : 1.0);
    const condBase = {
      hpRatio: hpFloorRatio,
      resources: {
        fury: routeKey.startsWith('zealot_penitent') ? 60 : 0,
        heat: routeKey === 'horadric_arcanist.A' ? 54 : routeKey === 'horadric_arcanist.B' ? 90 : 0,
        charge: routeKey === 'shadow_assassin.B' ? 3 : 0,
        bone: routeKey.startsWith('necrotic_artifice') ? 4 : 0,
      },
      activeWeaponFamily: c.mainHandWeapon.familyCode,
    };

    let clearDps = 0;
    let bossDps = 0;

    // 1. Direct / DoT / Field / Trigger evaluation for hero's unlocked P & Q skills (unless pure summon primary)
    if (!c.quarantined && !isSummonRoute && !isTrapRoute) {
      const evalSlotExpectedHit = (
        skSlot: 'P' | 'Q',
        routeCoeff: number,
        addedEff: number,
        tgt: typeof clearTarget,
        enemyCount: number
      ) => {
        if (!c.primaryTree.slots[skSlot].unlocked) return { hitDmg: 0, rawPreDef: [0, 0, 0, 0, 0, 0] as Vec6, actionFrames: bp.currentFrames };
        const skSpec = kit.skills[skSlot];
        const drv: ActionSpeedDriverV3 =
          skSpec.tagProfile.mode === 'spell'
            ? routeKey === 'storm_sorcery.A'
              ? 'fcr_arc'
              : 'fcr_normal'
            : 'ias';
        const nonCrit = evaluateCompiledSkillHitV3({
          compiled: c,
          skillSlot: skSlot,
          actionId: skSpec.skillId,
          tagProfile: skSpec.tagProfile,
          routeCoeff,
          addedDamageEffectiveness: addedEff,
          speedDriver: drv,
          target: { ...tgt },
          conditionContext: { ...condBase, enemyCount, isBoss: tgt.isBoss, isElite: tgt.isElite },
          rolls: { critRoll: 0.999999 },
        });
        const crit = evaluateCompiledSkillHitV3({
          compiled: c,
          skillSlot: skSlot,
          actionId: skSpec.skillId,
          tagProfile: skSpec.tagProfile,
          routeCoeff,
          addedDamageEffectiveness: addedEff,
          speedDriver: drv,
          target: { ...tgt },
          conditionContext: { ...condBase, enemyCount, isBoss: tgt.isBoss, isElite: tgt.isElite },
          rolls: { critRoll: 0.0 },
        });
        const pCrit = skSpec.tagProfile.nature === 'dot' ? 0 : nonCrit.hitResult.critChanceUsed;
        const expectedHit =
          (1 - pCrit) * nonCrit.hitResult.effectiveTotal +
          pCrit * crit.hitResult.effectiveTotal;
        const dualWieldBonus =
          skSpec.tagProfile.mode === 'attack' &&
          c.offHandWeapon.weaponUid &&
          c.offHandWeapon.physBase > 0
            ? 1.08
            : 1.0;
        return {
          hitDmg: expectedHit * dualWieldBonus,
          rawPreDef: nonCrit.hitResult.ailmentBase,
          actionFrames: nonCrit.actionFrames,
        };
      };

      const pClear = evalSlotExpectedHit('P', 1.15, 1.0, clearTarget, 6);
      const pBoss = evalSlotExpectedHit('P', 1.15, 1.0, bossTarget, 1);
      const qUnlocked = c.primaryTree.slots.Q.unlocked;
      const qClear = qUnlocked ? evalSlotExpectedHit('Q', 1.55, 1.25, clearTarget, 6) : pClear;
      const qBoss = qUnlocked ? evalSlotExpectedHit('Q', 1.55, 1.25, bossTarget, 1) : pBoss;

      // Multi-target coverage from projectiles, bow/ranged pierce, chain, split, return & AoE
      const projBonus = Math.max(0, sumStat('projectile_count'));
      const chainBonus = Math.max(0, sumStat('chain_count'));
      const splitBonus = Math.max(0, sumStat('split_count'));
      const usesBowPierce = routeKey === 'valkyrie_ranger.A';
      const usesChainMechanic = routeKey === 'storm_sorcery.A' || routeKey === 'valkyrie_ranger.B';
      const usesSplitMechanic = routeKey === 'valkyrie_ranger.B';
      const usesMultiProj =
        routeKey === 'valkyrie_ranger.A' ||
        routeKey === 'horadric_arcanist.A' ||
        routeKey === 'holy_crusader.A';
      const isAoePrimary =
        routeKey === 'storm_sorcery.B' ||
        routeKey === 'horadric_arcanist.B' ||
        routeKey === 'necrotic_artifice.B' ||
        routeKey === 'primal_druid.A' ||
        routeKey === 'zealot_penitent.B';
      const hasProj = pTags.forms.includes('projectile') || qTags.forms.includes('projectile');
      const hasField =
        pTags.forms.includes('field') ||
        qTags.forms.includes('field') ||
        routeKey === 'holy_crusader.A' ||
        routeKey === 'primal_druid.A';

      const pierceRatio = usesBowPierce
        ? c.playerCaps.pierceChanceRatio + Math.min(0.4, Math.max(0, sumStat('pierce_count')) * 0.15)
        : 0;
      const aoeIncBonus = isAoePrimary ? Math.max(0, sumStat('dmg_aoe')) : 0;
      const reactionBonus =
        routeKey === 'storm_sorcery.B'
          ? Math.max(0, sumStat('dmg_reaction')) * 1.4 + Math.max(0, sumStat('chill_gain')) * 0.55
          : routeKey === 'storm_sorcery.A' || routeKey === 'valkyrie_ranger.B'
            ? Math.max(0, sumStat('shock_duration')) * 0.65
            : 0;

      const clearCoverage = isAoePrimary
        ? Math.min(
            6.5,
            (2.7 + (hasGrant('authorize_shatter') ? 0.45 : 0) + (hasGrant('authorize_thermal_shock') ? 0.45 : 0)) *
              (1 + aoeIncBonus + reactionBonus * 0.5)
          )
        : hasProj
          ? Math.min(
              6.5,
              (1 + (usesMultiProj ? projBonus * 0.65 : 0)) *
                (1 + pierceRatio * 0.85) +
                (usesChainMechanic ? chainBonus * 0.75 : 0) +
                (usesSplitMechanic ? splitBonus * 0.70 : 0) +
                reactionBonus +
                (hasGrant('authorize_shatter') ? 0.35 : 0)
            )
          : 1.45;

      // Route-authentic mechanic multipliers (whirlwind + leech/fury on 4A; slam + paid-life/maxLife/ward on 4B; heat singularity + CD/ward on 3B; charge retention on 6B)
      const routeStyleMult =
        routeKey === 'zealot_penitent.A'
          ? (1 + Math.max(0, sumStat('dmg_whirlwind')) * 1.15) *
            (1 + Math.max(0, sumStat('attack_leech')) * 1.8 + Math.max(0, sumStat('fury_gain')) * 0.55)
          : routeKey === 'zealot_penitent.B'
            ? (1 + Math.max(0, sumStat('dmg_slam')) * 1.25 + Math.max(0, sumStat('dmg_low_life')) * 0.85) *
              (1 + (c.maxLife / 2400) * 0.55 + Math.max(0, sumStat('life_paid_to_ward_ratio')) * 1.2)
            : routeKey === 'horadric_arcanist.B'
              ? (1 + Math.max(0, sumStat('heat_gain')) * 1.35 + aoeIncBonus * 0.9) *
                (1 + (c.playerCaps.wardCap / 1200) * 0.35)
              : routeKey === 'shadow_assassin.B'
                ? 1 + 0.95 * c.playerCaps.chargeRetentionRatio + Math.max(0, sumStat('dmg_martial')) * 0.8
                : 1.0 + reactionBonus * 0.35;

      const bossMultiHit =
        routeStyleMult *
        (1 +
          (hasProj && hasGrant('authorize_return') && !hasGrant('disable_return') ? 0.4 : 0) +
          (hasProj && hasGrant('authorize_special_scatter') && !hasGrant('disable_special_scatter') ? 0.35 : 0));

      // Cadence factoring cast/attack frames, cooldown recovery (3B / 4B / 7B / 6A Q-burst), and field period/duration
      const usesCdBurst =
        routeKey === 'horadric_arcanist.B' ||
        routeKey === 'zealot_penitent.B' ||
        routeKey === 'valkyrie_ranger.B';
      const cdFrames = calcCooldownFramesV3(100, c.speedsPctPts.cdRecovery / 100);
      const cdThroughputRaw = usesCdBurst ? 1 + (100 / Math.max(25, cdFrames) - 1) * (routeKey === 'horadric_arcanist.B' ? 2.4 : 0.85) : 1.0;
      const cdThroughputMult = cdThroughputRaw;
      const qWeight = qUnlocked ? Math.min(0.65, (usesCdBurst ? 35 : 25) / Math.max(35, cdFrames)) : 0;
      const fieldPeriodMult =
        (hasField
          ? (25 / Math.max(5, calcPeriodicIntervalFramesV3(25, c.speedsPctPts.period / 100))) *
            (1 + Math.max(0, sumStat('field_duration')) * 0.45)
          : 1.0) * cdThroughputMult;

      // RATA shield/armor scaling for holy_crusader.B & primal_druid.B bear (`36 RATA盾击` / `27 重甲巨熊`)
      const rataBonus =
        routeKey === 'holy_crusader.B'
          ? (c.hasShieldEquipped ? 1.35 : 0.65) *
            (1 + (c.armor / Math.max(200, mlvl * 30)) * 0.55 + c.playerCaps.blockRatio * 0.65)
          : routeKey === 'primal_druid.B' && activeMutex === 'R'
            ? 1 + (c.armor / Math.max(200, mlvl * 35)) * 0.45
            : 1.0;
      const reflectDps =
        sumStat('reflect_phys') > 0
          ? sumStat('reflect_phys') *
            (1 + Math.max(0, sumStat('dmg_phys')) + Math.max(0, sumStat('dmg_all'))) *
            (c.hasShieldEquipped ? 1.3 : 1.0) *
            0.8
          : 0;

      // Triggered spell contribution (`08 法术触发弓`, `10 双持手弩`, `1A/6A` trigger chance)
      const trigChanceSum = c.effects
        .filter(e => e.op === 'trigger' || e.key === 'elem_trigger_chance' || e.key === 'hit_trigger_chance')
        .reduce((acc, e) => acc + Math.max(0, e.normalizedValue), 0);
      const triggerDpsBonus =
        trigChanceSum > 0
          ? Math.min(1.5, trigChanceSum) *
            c.spellScaleS *
            (1 + c.attributes.ene * 0.004 + Math.max(0, sumStat(`dmg_${domElem}`)) + Math.max(0, sumStat('dmg_all'))) *
            (25 / Math.max(4, pClear.actionFrames))
          : 0;

      const pActionsPerSec = 25 / Math.max(4, pClear.actionFrames);
      const qActionsPerSec = 25 / Math.max(4, qClear.actionFrames);
      clearDps +=
        (((1 - qWeight) * pClear.hitDmg * pActionsPerSec + qWeight * qClear.hitDmg * qActionsPerSec) *
          clearCoverage *
          routeStyleMult *
          fieldPeriodMult *
          rataBonus) +
        reflectDps * 2.5 +
        triggerDpsBonus * 1.6;
      bossDps +=
        (((1 - qWeight) * pBoss.hitDmg * pActionsPerSec + qWeight * qBoss.hitDmg * qActionsPerSec) *
          bossMultiHit *
          fieldPeriodMult *
          rataBonus) +
        reflectDps +
        triggerDpsBonus;

      // DoT DPS (`bleed`, `ignite`, `poison`): strictly independent of player crit (`持续不强制暴击`, Q127)!
      const dotIncCommon = Math.max(0, sumStat('dmg_all')) + Math.max(0, sumStat('dmg_dot'));
      const dotMoreMult = c.effects
        .filter(e => e.op === 'more' && (e.key === 'dmg_all' || e.key === 'dmg_dot' || e.key === `dmg_${domElem}`))
        .reduce((m, e) => m * Math.max(0, 1 + e.normalizedValue), 1);
      const dotDurMult = 1 + Math.max(0, sumStat('ailment_duration')) * 0.25;

      for (const [elIdx, coeff, chKey, spKey, maxStacks] of [
        [0, BLEED_BASE_COEFF_PER_SEC_V3, 'bleed_chance', 'dmg_bleed', 3],
        [1, IGNITE_BASE_COEFF_PER_SEC_V3, 'ignite_chance', 'dmg_ignite', 1],
        [4, POISON_BASE_COEFF_PER_SEC_V3, 'poison_chance', 'dmg_poison_dot', 8],
      ] as const) {
        const el = ELEMENT_ORDER_V3[elIdx];
        const baseB = Math.max(pBoss.rawPreDef[elIdx], qBoss.rawPreDef[elIdx]);
        if (baseB <= 0) continue;
        const appChance = Math.min(1, 0.20 + Math.max(0, sumStat(chKey)));
        const expectedStacks = Math.min(maxStacks, appChance * pActionsPerSec * 4 * dotDurMult);
        if (expectedStacks <= 0.05) continue;
        const incTot = 1 + dotIncCommon + Math.max(0, sumStat(`dmg_${el}`)) + Math.max(0, sumStat(spKey));
        const resMultClear = calcElemResMult(el, clearTarget, c.personalPiercePctPts, c.activeSunders);
        const resMultBoss = calcElemResMult(el, bossTarget, c.personalPiercePctPts, c.activeSunders);
        const rawDotDps = coeff * baseB * incTot * dotMoreMult * Math.max(1, expectedStacks);
        clearDps += rawDotDps * resMultClear * (el === 'poison' && routeKey === 'necrotic_artifice.B' ? 3.2 : 1.5);
        bossDps += rawDotDps * resMultBoss * dotDurMult;
      }
    }

    // 2. Summon Whitelist DPS (`19 骷髅军团`, `20 单体魔像`, `21 元素召唤`, `28 雷霆兽群`): strictly independent of hero non-whitelist spell/crit gear (`召唤不依赖本体法装`, Q127)!
    if (isSummonRoute || routeKey === 'primal_druid.B') {
      const sumWl = compileSummonWhitelistProfileV3(c.effects);
      const bareS = calcHeroBareSpellScaleSV3(c.level);
      const bonusCap = c.effects
        .filter(e => (e.key === 'summon_cap' || e.key === 'wolf_cap') && (e.op === 'flat' || e.op === 'grant'))
        .reduce((acc, e) => acc + Math.floor(e.normalizedValue), 0);
      const cmdAttr = Math.max(0, sumStat('command')) + Math.floor(c.level / 15);
      const totalUnits = isSummonRoute
        ? activeMutex === 'R'
          ? 1 // Elite single golem (`20 单体巨型魔像`)
          : calcSummonCapacityV3(cmdAttr, bonusCap)
        : Math.max(1, 2 + bonusCap);
      const isSingleGolemFocus = isSummonRoute && activeMutex === 'R';
      const unitQuality = isSingleGolemFocus
        ? 4.8 * (1 + sumWl.golemIasRatio * 1.4) * (1 + sumWl.summonLifeIncRatio * 0.55)
        : 1.0;

      const sumElem: ElementV3 = sumWl.combatEffects.some(
        e => e.op === 'convert' && e.toElement === 'cold' && e.normalizedValue > 0
      )
        ? 'cold'
        : routeKey === 'primal_druid.B'
          ? 'light'
          : 'phys';
      const sumElIdx = ELEMENT_INDEX_V3[sumElem];

      let sumInc = 1 + cmdAttr * 0.02;
      let sumFlat = 0;
      let sumMore = 1;
      for (const se of sumWl.combatEffects) {
        if (se.op === 'inc' && (se.key === 'dmg_summon' || se.key === 'dmg_construct' || se.key === `dmg_${sumElem}` || se.key === 'dmg_all')) {
          sumInc += se.normalizedValue;
        } else if (se.op === 'more' && (se.key === 'dmg_summon' || se.key === 'dmg_construct' || se.key === `dmg_${sumElem}`)) {
          sumMore *= Math.max(0, 1 + se.normalizedValue);
        } else if (se.op === 'flat' && se.key.startsWith('flat_summon_')) {
          sumFlat += se.normalizedValue;
        }
      }
      const sumCrit = Math.min(0.75, 0.05 + sumWl.summonCritChanceBonusRatio);
      const effSumIas = isSingleGolemFocus ? sumWl.golemIasRatio : sumWl.summonIasRatio;
      const sumAps = 25 / Math.max(6, Math.ceil(22 / Math.max(0.25, 1 + effSumIas)));
      const resMultClear = calcElemResMult(sumElem, clearTarget, sumWl.personalPiercePctPts, sumWl.activeSunders);
      const resMultBoss = calcElemResMult(sumElem, bossTarget, sumWl.personalPiercePctPts, sumWl.activeSunders);
      const rawSumDps =
        totalUnits *
        unitQuality *
        (bareS * 1.15 + sumFlat) *
        Math.max(0.1, sumInc) *
        sumMore *
        (1 + sumCrit * 0.5) *
        sumAps *
        (isSummonRoute ? 1.0 : 0.45);
      const summonSurvival = 1 + Math.min(0.4, sumWl.summonLifeIncRatio * 0.25);
      clearDps += rawSumDps * resMultClear * (totalUnits > 1 ? 1.25 : 0.95);
      bossDps += rawSumDps * resMultBoss * summonSurvival;
    }

    // 3. Trap / Sentry Whitelist Dual-Clock DPS (`38 机关陷阱`)
    if (isTrapRoute) {
      const trapWl = compileTrapWhitelistProfileV3(c.effects, c.speedsPctPts.deploy);
      const bareS = calcHeroBareSpellScaleSV3(c.level);
      const cap = calcEffectiveSentryCapV3(3, trapWl.bonusSentryCap);
      const fireInterval = calcPeriodicIntervalFramesV3(25, trapWl.trapIasRatio);
      const deployFrames = calcActionFramesV3({ driver: 'deploy', speedPctPts: c.speedsPctPts.deploy });
      const uptimeFactor = Math.min(
        1.0,
        ((200 * (1 + trapWl.trapDurationIncRatio)) / Math.max(1, cap * deployFrames + 40)) * 0.65
      );
      const trapElem: ElementV3 = domElem === 'phys' ? 'light' : domElem;
      const trapElIdx = ELEMENT_INDEX_V3[trapElem];
      let trapInc = 1;
      let trapFlat = 0;
      let trapMore = 1;
      for (const te of trapWl.combatEffects) {
        if (te.op === 'inc' && (te.key === 'dmg_trap' || te.key === 'dmg_construct' || te.key === `dmg_${trapElem}` || te.key === 'dmg_all')) {
          trapInc += te.normalizedValue;
        } else if (te.op === 'more' && (te.key === 'dmg_trap' || te.key === 'dmg_construct' || te.key === `dmg_${trapElem}`)) {
          trapMore *= Math.max(0, 1 + te.normalizedValue);
        } else if (te.op === 'flat' && te.key.startsWith('flat_trap_')) {
          trapFlat += te.normalizedValue;
        }
      }
      const resMultClear = calcElemResMult(trapElem, clearTarget, trapWl.personalPiercePctPts, trapWl.activeSunders);
      const resMultBoss = calcElemResMult(trapElem, bossTarget, trapWl.personalPiercePctPts, trapWl.activeSunders);
      const overloadCdMult = 1 + (100 / Math.max(30, calcCooldownFramesV3(100, c.speedsPctPts.cdRecovery / 100)) - 1) * 0.35;
      const rawTrapDps =
        cap *
        uptimeFactor *
        overloadCdMult *
        (bareS * 1.1 + trapFlat) *
        Math.max(0.1, trapInc) *
        trapMore *
        (25 / Math.max(5, fireInterval));
      clearDps += rawTrapDps * resMultClear * 2.1;
      bossDps += rawTrapDps * resMultBoss * 1.15;
    }

    // 4. Mercenary Independent Sheet Contribution (`40 佣兵主输出` & active companion DPS)
    if (sl.activeMercenaryId && sl.mercenaryAlive !== false) {
      const mercSheet = compileMercenarySheetV3({
        mercId: sl.activeMercenaryId,
        ownerId: `hero:${params.slotId}`,
        heroLevel: c.level,
        equippedUids: sl.equippedUids,
        ledger: snapForMerc.ledger,
        registry: params.registry,
        heroEffects: c.effects,
      });
      const mercElem: ElementV3 = mercSheet.mercId === 'act3_ironwolf' ? 'cold' : 'phys';
      const mercW = computeWeaponHandVectorWV3(mercSheet.weaponHandStats);
      const mercBase =
        mercSheet.mercId === 'act3_ironwolf'
          ? mercSheet.bareSpellScaleS * 1.25
          : Math.max(mercSheet.bareSpellScaleS * 0.85, sumVec6(mercW));
      const mercInc =
        1 +
        mercSheet.combatEffects
          .filter(e => e.op === 'inc' && (e.key === 'dmg_mercenary' || e.key === 'dmg_all' || e.key === `dmg_${mercElem}`))
          .reduce((a, e) => a + e.normalizedValue, 0);
      const mercAps = 25 / Math.max(6, mercSheet.actionFrames);
      const resMultBoss = calcElemResMult(mercElem, bossTarget, mercSheet.personalPiercePctPts, mercSheet.activeSunders);
      const mercDps = mercBase * Math.max(0.1, mercInc) * mercAps * resMultBoss;
      clearDps += mercDps * 1.15;
      bossDps += mercDps * 1.25;
    }

    // 5. Boss encounter EHP stability multiplier (life, ward, mana shield, resistances, block, armor)
    const avgElemRes =
      (c.playerCaps.resistancesPctPts.fire +
        c.playerCaps.resistancesPctPts.cold +
        c.playerCaps.resistancesPctPts.light +
        c.playerCaps.resistancesPctPts.poison) /
      4;
    const manaShieldPool = hasGrant('mana_shield_enable') ? c.maxMana * 0.4 : 0;
    const ehpPool =
      (c.maxLife + c.playerCaps.wardCap * 0.35 + manaShieldPool) *
      (1 + Math.max(-0.5, avgElemRes / 200)) *
      (1 + c.playerCaps.physDrRatio * 0.5 + c.playerCaps.blockRatio * 0.35);
    const bossSurvivalFactor = 1 + Math.min(0.45, Math.log1p(Math.max(0, ehpPool) / 1500) * 0.14);

    return {
      clearScore: Math.max(1e-6, clearDps),
      bossScore: Math.max(1e-6, bossDps * bossSurvivalFactor),
      frames: bp.currentFrames,
      nextDelta: bp.deltaToNextPctPts,
    };
  };

  const baseScores = evaluateTrueMechanicalClearAndBoss(baseCompiled, params.snapshot);

  const evalWithGearAttributeDelta = (attr: 'str' | 'dex' | 'vit' | 'ene', delta: number) =>
    evalWithInjectedCompiledEffect(
      [
        makePerturbationSyntheticEffectV3({
          id: `pert::attr_${attr}_${delta}`,
          key: attr,
          op: 'flat',
          rawValue: delta,
          normalizedValue: delta,
          unit: 'point',
        }),
      ],
      c => {
        c.attributes[attr] = c.attributes[attr] + delta;
        if (attr === 'vit') {
          const incLife = c.effects
            .filter(e => e.key === 'life' && e.op === 'inc')
            .reduce((s, e) => s + e.normalizedValue, 0);
          (c as { maxLife: number }).maxLife = c.maxLife + 4 * delta * Math.max(0.01, 1 + incLife);
        } else if (attr === 'ene') {
          const incMana = c.effects
            .filter(e => e.key === 'mana' && e.op === 'inc')
            .reduce((s, e) => s + e.normalizedValue, 0);
          (c as { maxMana: number }).maxMana = c.maxMana + 2 * delta * Math.max(0, 1 + incMana);
        } else if (attr === 'dex') {
          c.playerCaps.dodgeRatio = Math.min(0.60, c.playerCaps.dodgeRatio + delta * 0.001);
        }
      }
    );

  const evalWithInjectedCompiledEffect = (
    effectsToAdd: NormalizedEffectV3[],
    extraPatch?: (cClone: CompiledCharacterSheetV3) => void
  ) => {
    const cClone: CompiledCharacterSheetV3 = {
      ...baseCompiled,
      attributes: { ...baseCompiled.attributes },
      mainHandWeapon: {
        ...baseCompiled.mainHandWeapon,
        innateNonPhys: [...baseCompiled.mainHandWeapon.innateNonPhys] as Vec6,
      },
      offHandWeapon: {
        ...baseCompiled.offHandWeapon,
        innateNonPhys: [...baseCompiled.offHandWeapon.innateNonPhys] as Vec6,
      },
      speedsPctPts: { ...baseCompiled.speedsPctPts },
      playerCaps: {
        ...baseCompiled.playerCaps,
        resistancesPctPts: { ...baseCompiled.playerCaps.resistancesPctPts },
        resistanceCapsPctPts: { ...baseCompiled.playerCaps.resistanceCapsPctPts },
      },
      personalPiercePctPts: [...baseCompiled.personalPiercePctPts] as Vec6,
      activeSunders: { ...baseCompiled.activeSunders },
      effects: [...baseCompiled.effects, ...effectsToAdd],
    };
    if (extraPatch) extraPatch(cClone);
    return evaluateTrueMechanicalClearAndBoss(cClone, params.snapshot);
  };

  // Single-variable `+max(1, round(T1_upper * 0.10))` & discrete `+1` perturbation candidates (`Q105, Q127`)
  const candidates: Array<{
    key: string;
    label: string;
    t1Upper: number;
    discrete?: boolean;
    apply: () => { clearScore: number; bossScore: number; frames: number };
  }> = [
    {
      key: 'attr.str',
      label: '力量 (+6 / +10% T1)',
      t1Upper: 60,
      apply: () => evalWithGearAttributeDelta('str', 6),
    },
    {
      key: 'attr.dex',
      label: '敏捷 (+6 / +10% T1)',
      t1Upper: 60,
      apply: () => evalWithGearAttributeDelta('dex', 6),
    },
    {
      key: 'attr.ene',
      label: '精力 (+6 / +10% T1)',
      t1Upper: 60,
      apply: () => evalWithGearAttributeDelta('ene', 6),
    },
    {
      key: 'attr.vit',
      label: '体力 (+6 / +10% T1)',
      t1Upper: 60,
      apply: () => evalWithGearAttributeDelta('vit', 6),
    },
    {
      key: 'mod.local_weapon_ed',
      label: '本地武器物理增强 (+14%)',
      t1Upper: 140,
      apply: () =>
        baseCompiled.mainHandWeapon.physBase <= 0
          ? baseScores
          : evalWithInjectedCompiledEffect([], c => {
              c.mainHandWeapon.localEdRatio += 0.14;
            }),
    },
    {
      key: `mod.flat_attack_${domElem}`,
      label: `攻击${domElem}附加点伤 (+12)`,
      t1Upper: 120,
      apply: () =>
        evalWithInjectedCompiledEffect([
          makePerturbationSyntheticEffectV3({
            id: `pert::flat_atk_${domElem}`,
            key: `flat_attack_${domElem}`,
            op: 'flat',
            rawValue: 12,
            normalizedValue: 12,
            unit: 'point',
          }),
        ]),
    },
    {
      key: `mod.flat_spell_${domElem}`,
      label: `法术${domElem}附加点伤 (+12)`,
      t1Upper: 120,
      apply: () =>
        evalWithInjectedCompiledEffect([
          makePerturbationSyntheticEffectV3({
            id: `pert::flat_spl_${domElem}`,
            key: `flat_spell_${domElem}`,
            op: 'flat',
            rawValue: 12,
            normalizedValue: 12,
            unit: 'point',
          }),
        ]),
    },
    {
      key: 'mod.ias_pct',
      label: '攻击速度 IAS (+4%)',
      t1Upper: 40,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: 'pert::ias_4',
              key: 'ias',
              op: 'inc',
              rawValue: 4,
              normalizedValue: 0.04,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.speedsPctPts.ias += 4;
          }
        ),
    },
    {
      key: 'mod.fcr_pct',
      label: '施法速度 FCR (+4%)',
      t1Upper: 40,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: 'pert::fcr_4',
              key: 'fcr',
              op: 'inc',
              rawValue: 4,
              normalizedValue: 0.04,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.speedsPctPts.fcr += 4;
          }
        ),
    },
    {
      key: 'mod.deploy_speed',
      label: '机关部署速度 (+4%)',
      t1Upper: 40,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: 'pert::deploy_4',
              key: 'deploy_speed',
              op: 'inc',
              rawValue: 4,
              normalizedValue: 0.04,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.speedsPctPts.deploy += 4;
          }
        ),
    },
    {
      key: 'mod.period_and_field',
      label: '持续场周期频率与持续 (+5%)',
      t1Upper: 50,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: 'pert::field_dur_5',
              key: 'field_duration',
              op: 'inc',
              rawValue: 5,
              normalizedValue: 0.05,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.speedsPctPts.period += 5;
          }
        ),
    },
    {
      key: 'mod.crit_chance',
      label: '暴击率 (+3%)',
      t1Upper: 30,
      apply: () =>
        isDotFocused && pTags.nature === 'dot'
          ? baseScores
          : evalWithInjectedCompiledEffect([], c => {
              c.playerCaps.critChanceRatio = Math.min(
                c.playerCaps.critChanceCapRatio,
                c.playerCaps.critChanceRatio + 0.03
              );
            }),
    },
    {
      key: 'mod.crit_damage',
      label: '暴击伤害 (+6%)',
      t1Upper: 60,
      apply: () =>
        isDotFocused && pTags.nature === 'dot'
          ? baseScores
          : evalWithInjectedCompiledEffect([], c => {
              c.playerCaps.critMultiplier += 0.06;
            }),
    },
    {
      key: 'mod.dot_damage_multi',
      label: '持续异常伤害加成 (+6%)',
      t1Upper: 60,
      apply: () =>
        !isDotFocused
          ? baseScores
          : evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::dmg_dot_6',
                key: 'dmg_dot',
                op: 'inc',
                rawValue: 6,
                normalizedValue: 0.06,
                unit: 'pct_point',
              }),
            ]),
    },
    {
      key: 'mod.ailment_chance',
      label: '异常施加几率与持续 (+4%)',
      t1Upper: 40,
      apply: () =>
        !isDotFocused
          ? baseScores
          : evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::ail_ch_4',
                key: domElem === 'fire' ? 'ignite_chance' : domElem === 'poison' ? 'poison_chance' : 'bleed_chance',
                op: 'flat',
                rawValue: 4,
                normalizedValue: 0.04,
                unit: 'pct_point',
              }),
              makePerturbationSyntheticEffectV3({
                id: 'pert::ail_dur_4',
                key: 'ailment_duration',
                op: 'inc',
                rawValue: 4,
                normalizedValue: 0.04,
                unit: 'pct_point',
              }),
            ]),
    },
    {
      key: `mod.pierce_${domElem}`,
      label: `${domElem}抗性穿透 (+2%)`,
      t1Upper: 20,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: `pert::pierce_${domElem}_2`,
              key: `pierce_${domElem}`,
              scope: isSummonRoute ? 'summon' : 'self',
              op: 'flat',
              rawValue: 2,
              normalizedValue: 0.02,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.personalPiercePctPts[ELEMENT_INDEX_V3[domElem]] += 2;
          }
        ),
    },
    {
      key: 'mod.projectile_count',
      label: '额外投射物数量 (+1 离散)',
      t1Upper: 1,
      discrete: true,
      apply: () =>
        pTags.forms.includes('projectile') || qTags.forms.includes('projectile')
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::proj_1',
                key: 'projectile_count',
                op: 'flat',
                rawValue: 1,
                normalizedValue: 1,
                unit: 'count',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.pierce_chance',
      label: '投射物穿刺几率 (+5%)',
      t1Upper: 50,
      apply: () =>
        routeKey === 'valkyrie_ranger.A'
          ? evalWithInjectedCompiledEffect([], c => {
              c.playerCaps.pierceChanceRatio = Math.min(1.0, c.playerCaps.pierceChanceRatio + 0.05);
            })
          : baseScores,
    },
    {
      key: 'mod.chain_count',
      label: '投射物连锁次数 (+1 离散)',
      t1Upper: 1,
      discrete: true,
      apply: () =>
        routeKey === 'storm_sorcery.A' || routeKey === 'valkyrie_ranger.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::chain_1',
                key: 'chain_count',
                op: 'flat',
                rawValue: 1,
                normalizedValue: 1,
                unit: 'count',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.split_count',
      label: '投射物分裂数量 (+1 离散)',
      t1Upper: 1,
      discrete: true,
      apply: () =>
        routeKey === 'valkyrie_ranger.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::split_1',
                key: 'split_count',
                op: 'flat',
                rawValue: 1,
                normalizedValue: 1,
                unit: 'count',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.aoe_damage',
      label: '范围技能伤害 (+8%)',
      t1Upper: 80,
      apply: () =>
        !(pTags.forms.includes('aoe') || (qTags.forms.includes('aoe') && !pTags.forms.includes('projectile')) || routeKey === 'storm_sorcery.B' || routeKey === 'horadric_arcanist.B' || routeKey === 'necrotic_artifice.B')
          ? baseScores
          : evalWithInjectedCompiledEffect([
          makePerturbationSyntheticEffectV3({
            id: 'pert::dmg_aoe_8',
            key: 'dmg_aoe',
            op: 'inc',
            rawValue: 8,
            normalizedValue: 0.08,
            unit: 'pct_point',
          }),
        ]),
    },
    {
      key: 'mod.reaction_or_shock',
      label: '元素反应/感电增幅 (+8%)',
      t1Upper: 80,
      apply: () =>
        routeKey === 'storm_sorcery.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::dmg_react_8',
                key: 'dmg_reaction',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : routeKey === 'storm_sorcery.A' || routeKey === 'valkyrie_ranger.B'
            ? evalWithInjectedCompiledEffect([
                makePerturbationSyntheticEffectV3({
                  id: 'pert::shock_dur_8',
                  key: 'shock_duration',
                  op: 'inc',
                  rawValue: 8,
                  normalizedValue: 0.08,
                  unit: 'pct_point',
                }),
              ])
            : baseScores,
    },
    {
      key: 'mod.heat_gain',
      label: '奥术炉温获取效率 (+8%)',
      t1Upper: 80,
      apply: () =>
        routeKey === 'horadric_arcanist.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::heat_gain_8',
                key: 'heat_gain',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.cd_recovery',
      label: '冷却恢复速度 (+6%)',
      t1Upper: 60,
      apply: () =>
        evalWithInjectedCompiledEffect(
          [
            makePerturbationSyntheticEffectV3({
              id: 'pert::cd_rec_6',
              key: 'cd_recovery',
              op: 'flat',
              rawValue: 6,
              normalizedValue: 0.06,
              unit: 'pct_point',
            }),
          ],
          c => {
            c.speedsPctPts.cdRecovery += 6;
          }
        ),
    },
    {
      key: 'mod.ward_cap',
      label: '护盾上限与吸收池 (+80)',
      t1Upper: 800,
      apply: () =>
        routeKey === 'horadric_arcanist.B' || routeKey === 'zealot_penitent.B'
          ? evalWithInjectedCompiledEffect([], c => {
              c.playerCaps.wardCap += 80;
            })
          : baseScores,
    },
    {
      key: 'mod.whirlwind_damage',
      label: '旋风斩专精增伤 (+8%)',
      t1Upper: 80,
      apply: () =>
        routeKey === 'zealot_penitent.A'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::dmg_ww_8',
                key: 'dmg_whirlwind',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.attack_leech',
      label: '攻击生命偷取 (+3%)',
      t1Upper: 30,
      apply: () =>
        routeKey === 'zealot_penitent.A'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::atk_leech_3',
                key: 'attack_leech',
                op: 'flat',
                rawValue: 3,
                normalizedValue: 0.03,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.slam_damage',
      label: '重击技能增伤 (+10%)',
      t1Upper: 100,
      apply: () =>
        routeKey === 'zealot_penitent.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::dmg_slam_10',
                key: 'dmg_slam',
                op: 'inc',
                rawValue: 10,
                normalizedValue: 0.10,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.paid_life_to_ward',
      label: '燃血转化护盾系数 (+6%)',
      t1Upper: 60,
      apply: () =>
        routeKey === 'zealot_penitent.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::paid_ward_6',
                key: 'life_paid_to_ward_ratio',
                op: 'flat',
                rawValue: 6,
                normalizedValue: 0.06,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.charge_retention',
      label: '聚气球保留率 (+5%)',
      t1Upper: 50,
      apply: () =>
        routeKey === 'shadow_assassin.B'
          ? evalWithInjectedCompiledEffect([], c => {
              c.playerCaps.chargeRetentionRatio = Math.min(0.85, c.playerCaps.chargeRetentionRatio + 0.05);
            })
          : baseScores,
    },
    {
      key: 'mod.summon_cap',
      label: '召唤单位容量上限 (+1 离散)',
      t1Upper: 1,
      discrete: true,
      apply: () =>
        isSummonRoute && activeMutex !== 'R'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sum_cap_1',
                key: 'summon_cap',
                scope: 'summon',
                op: 'flat',
                rawValue: 1,
                normalizedValue: 1,
                unit: 'count',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.command',
      label: '统御属性 (+6 / +10% T1)',
      t1Upper: 60,
      apply: () =>
        isSummonRoute && activeMutex !== 'R'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::cmd_6',
                key: 'command',
                op: 'flat',
                rawValue: 6,
                normalizedValue: 6,
                unit: 'point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.summon_damage',
      label: '召唤白名单伤害 (+8%)',
      t1Upper: 80,
      apply: () =>
        isSummonRoute || routeKey === 'primal_druid.B'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sum_dmg_8',
                key: 'dmg_summon',
                scope: 'summon',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.summon_ias',
      label: '军团召唤攻速 (+6%)',
      t1Upper: 60,
      apply: () =>
        isSummonRoute && activeMutex !== 'R'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sum_ias_6',
                key: 'summon_ias',
                scope: 'summon',
                op: 'inc',
                rawValue: 6,
                normalizedValue: 0.06,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.golem_ias',
      label: '巨型魔像攻速 (+8%)',
      t1Upper: 80,
      apply: () =>
        isSummonRoute && activeMutex === 'R'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::golem_ias_8',
                key: 'golem_ias',
                scope: 'summon',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.summon_life',
      label: '召唤生物最大生命 (+10%)',
      t1Upper: 100,
      apply: () =>
        isSummonRoute
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sum_life_10',
                key: 'summon_life',
                scope: 'summon',
                op: 'inc',
                rawValue: 10,
                normalizedValue: 0.10,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.summon_crit_chance',
      label: '召唤生物暴击率 (+5%)',
      t1Upper: 50,
      apply: () =>
        isSummonRoute && activeMutex === 'R'
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sum_crit_5',
                key: 'summon_crit_chance',
                scope: 'summon',
                op: 'flat',
                rawValue: 5,
                normalizedValue: 0.05,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.sentry_cap',
      label: '哨卫塔数量上限 (+1 离散)',
      t1Upper: 1,
      discrete: true,
      apply: () =>
        isTrapRoute
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::sentry_cap_1',
                key: 'sentry_cap',
                scope: 'trap',
                op: 'flat',
                rawValue: 1,
                normalizedValue: 1,
                unit: 'count',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.trap_damage',
      label: '机关白名单伤害 (+8%)',
      t1Upper: 80,
      apply: () =>
        isTrapRoute
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::trap_dmg_8',
                key: 'dmg_trap',
                scope: 'trap',
                op: 'inc',
                rawValue: 8,
                normalizedValue: 0.08,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.trap_ias',
      label: '哨卫独立发射频率 (+6%)',
      t1Upper: 60,
      apply: () =>
        isTrapRoute
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::trap_ias_6',
                key: 'trap_ias',
                scope: 'trap',
                op: 'inc',
                rawValue: 6,
                normalizedValue: 0.06,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.flat_trap_elem',
      label: '哨卫附加元素点伤 (+12)',
      t1Upper: 120,
      apply: () =>
        isTrapRoute
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::flat_trap_12',
                key: `flat_trap_${domElem === 'phys' ? 'light' : domElem}`,
                scope: 'trap',
                op: 'flat',
                rawValue: 12,
                normalizedValue: 12,
                unit: 'point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.armor_and_block',
      label: '护甲与持盾格挡 (+10% T1)',
      t1Upper: 80,
      apply: () =>
        evalWithInjectedCompiledEffect([], c => {
          (c as { armor: number }).armor = Math.round(c.armor * 1.08 + 60);
          if (c.hasShieldEquipped) {
            c.playerCaps.blockRatio = Math.min(0.75, c.playerCaps.blockRatio + 0.04);
          }
        }),
    },
    {
      key: 'mod.reflect_thorns',
      label: '荆棘物理反伤 (+15)',
      t1Upper: 150,
      apply: () =>
        routeKey === 'holy_crusader.B' || baseCompiled.effects.some(e => e.key === 'reflect_phys')
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::reflect_15',
                key: 'reflect_phys',
                op: 'flat',
                rawValue: 15,
                normalizedValue: 15,
                unit: 'point',
              }),
            ])
          : baseScores,
    },
    {
      key: 'mod.mercenary_power',
      label: '佣兵伤害与光环协同 (+10%)',
      t1Upper: 100,
      apply: () =>
        slotOrig.activeMercenaryId
          ? evalWithInjectedCompiledEffect([
              makePerturbationSyntheticEffectV3({
                id: 'pert::merc_dmg_10',
                key: 'dmg_mercenary',
                scope: 'mercenary',
                op: 'inc',
                rawValue: 10,
                normalizedValue: 0.10,
                unit: 'pct_point',
              }),
            ])
          : baseScores,
    },
  ];

  const objPref = slotOrig.activeGoalConfig?.objective ?? 'balanced';
  const clearWeight = objPref === 'clear' ? 0.75 : objPref === 'boss' ? 0.30 : objPref === 'safety' ? 0.40 : 0.55;
  const bossWeight = 1 - clearWeight;

  const rows: PerturbationRankingRowV3[] = [];
  for (const c of candidates) {
    const deltaAmt = c.discrete ? 1 : Math.max(1, Math.round(c.t1Upper * 0.10));
    const res = c.apply();
    const clearGain = baseScores.clearScore > 0 ? (res.clearScore - baseScores.clearScore) / baseScores.clearScore : 0;
    const bossGain = baseScores.bossScore > 0 ? (res.bossScore - baseScores.bossScore) / baseScores.bossScore : 0;
    const objGain = clearWeight * clearGain + bossWeight * bossGain;
    // Strictly omit zero-impact attributes (`零影响不填榜`)
    if (Math.abs(objGain) <= 1e-6) continue;
    rows.push({
      statKey: c.key,
      labelZh: c.label,
      sourceKind: 'estimated_perturbation',
      perturbationDeltaApplied: deltaAmt,
      relativeClearGainRatio: Math.round(clearGain * 10000) / 10000,
      relativeBossGainRatio: Math.round(bossGain * 10000) / 10000,
      relativeObjectiveGainRatio: Math.round(objGain * 10000) / 10000,
      crossesSpeedBreakpoint: res.frames < baseScores.frames,
      scenarioNoteZh: '副本单变量扰动估算（6怪群清 60s + 单首领 120s 真实编译命中模型，未写入实战日志）',
    });
  }

  rows.sort((a, b) => {
    if (Math.abs(b.relativeObjectiveGainRatio - a.relativeObjectiveGainRatio) > 1e-9) {
      return b.relativeObjectiveGainRatio - a.relativeObjectiveGainRatio;
    }
    return compareCodePointsV3(a.statKey, b.statKey);
  });

  const ledgerProj: BattleLedgerProjectionV3 = params.liveLedger
    ? params.liveLedger.buildProjection()
    : {
        currentFrame: params.snapshot.clock.logicalFrame,
        encounter: {
          totalEffectiveDamage: 0,
          byElement: [0, 0, 0, 0, 0, 0],
          bySource: {},
          byMode: { reflect: 0, reaction: 0, dot: 0, triggered: 0, direct: 0 },
          auxiliaryNonAdditive: { overkillTotal: 0, enemyWardAbsorbedSubTotal: 0, immuneBlockedTotal: 0 },
        },
        recent60s: {
          totalEffectiveDamage: 0,
          byElement: [0, 0, 0, 0, 0, 0],
          bySource: {},
          byMode: { reflect: 0, reaction: 0, dot: 0, triggered: 0, direct: 0 },
          auxiliaryNonAdditive: { overkillTotal: 0, enemyWardAbsorbedSubTotal: 0, immuneBlockedTotal: 0 },
        },
        session: {
          totalEffectiveDamage: 0,
          byElement: [0, 0, 0, 0, 0, 0],
          bySource: {},
          byMode: { reflect: 0, reaction: 0, dot: 0, triggered: 0, direct: 0 },
          auxiliaryNonAdditive: { overkillTotal: 0, enemyWardAbsorbedSubTotal: 0, immuneBlockedTotal: 0 },
        },
        detailedEventsRecordedTotal: 0,
        detailedEventsBufferLength: 0,
        incomingHitsRecordedTotal: 0,
        incomingHitsBufferLength: 0,
      };

  const deathRecap =
    params.liveLedger && typeof params.lastDeathFrame === 'number'
      ? params.liveLedger.buildDeathRecap5s(params.lastDeathFrame)
      : null;

  // Compute true key-authorization / core-enabler removal loss ratio on an isolated clone (`关键授权移除`)
  const strippedAuthCompiled: CompiledCharacterSheetV3 = {
    ...baseCompiled,
    hasShieldEquipped: routeKey === 'holy_crusader.B' ? false : baseCompiled.hasShieldEquipped,
    activeSunders: {},
    effects: baseCompiled.effects.filter(
      e =>
        !e.key.startsWith('authorize_') &&
        !e.key.startsWith('sunder_') &&
        e.key !== 'mana_shield_enable' &&
        e.op !== 'convert'
    ),
  };
  const strippedScores = evaluateTrueMechanicalClearAndBoss(strippedAuthCompiled, params.snapshot);
  const baseCombined = clearWeight * baseScores.clearScore + bossWeight * baseScores.bossScore;
  const strippedCombined = clearWeight * strippedScores.clearScore + bossWeight * strippedScores.bossScore;
  const computedAuthLoss =
    baseCombined > 0
      ? Math.max(0, Math.min(0.99, Math.round(((baseCombined - strippedCombined) / baseCombined) * 10000) / 10000))
      : 0;

  return {
    compiledDigestSha256: baseCompiled.compiledDigestSha256,
    hasTrainingGroundEntry: false,
    measuredCombat: {
      sourceKind: 'measured_combat',
      ledgerProjection: ledgerProj,
      deathRecap5s: deathRecap,
    },
    estimatedPerturbation: {
      sourceKind: 'estimated_perturbation',
      sampleScenarioZh: '副本单变量 +10% T1 上限扰动（6敌清场 + 单首领，与实战分账严格分栏）',
      topRankedStats: rows,
      nextSpeedBreakpointDeltaPctPts: baseScores.nextDelta,
      keyAuthorizationRemovalLossRatio: computedAuthLoss,
    },
  };
}

// ==================== 2. Page 11 Sunder Removal Risk & 3rd Keystone Guard (`X09`) ====================

export function evaluatePage11CharmAndKeystoneMutationV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  action:
    | { kind: 'remove_charm'; charmUid: string; sampleEnemyBaseResVec6?: Vec6 }
    | { kind: 'insert_socket_or_equip'; targetItemUid: string; childUid?: string; equipSlot?: EquipSlotV3 };
}): {
  allowed: boolean;
  riskWarningsZh: string[];
  resistDeltaByElementPctPts?: Record<ElementV3, number>;
  sunderBrokenElementLost?: ElementV3 | null;
  enemyEffectiveResBeforeAfter?: { before: number; after: number; becomesUnbreakableImmune: boolean } | null;
  blockingConflictSources?: string[];
  error?: IntentFailureV3;
} {
  const slot = params.snapshot.slots[params.slotId];
  if (params.action.kind === 'remove_charm') {
    const actRemove = params.action;
    const risk = previewCharmRemovalRiskV3({
      snapshot: params.snapshot,
      slotId: params.slotId,
      charmUid: actRemove.charmUid,
      registry: params.registry,
    });
    const beforeComp = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);

    let enemyBeforeAfter: { before: number; after: number; becomesUnbreakableImmune: boolean } | null = null;
    const lostSunderEl = risk.lostSunders[0] ?? null;
    if (lostSunderEl) {
      const elIdx = ELEMENT_INDEX_V3[lostSunderEl];
      const enemyBase = actRemove.sampleEnemyBaseResVec6?.[elIdx] ?? 110;
      const pierce = beforeComp.personalPiercePctPts[elIdx];
      const beforeEnemyEff = enemyBase >= 100 ? Math.max(-100, 95 - pierce * 0.2) : Math.max(-100, enemyBase - pierce);
      const afterEnemyEff = enemyBase >= 100 ? enemyBase : enemyBase - pierce;
      enemyBeforeAfter = {
        before: beforeEnemyEff,
        after: afterEnemyEff,
        becomesUnbreakableImmune: afterEnemyEff >= 100,
      };
    }

    const notices: string[] = [...risk.breakpointChanges];
    if (lostSunderEl) {
      notices.push(`移除破免护身符将失去 ${lostSunderEl} 破免（110% 免疫怪抗性将从 95% 恢复为不可击穿免疫）`);
    }
    for (const [el, d] of Object.entries(risk.resistanceDeltasPctPts)) {
      if (d < 0) notices.push(`${el} 抗性变化 ${d}%`);
    }

    return {
      allowed: true,
      riskWarningsZh: notices,
      resistDeltaByElementPctPts: risk.resistanceDeltasPctPts,
      sunderBrokenElementLost: lostSunderEl,
      enemyEffectiveResBeforeAfter: enemyBeforeAfter,
    };
  }

  // `insert_socket_or_equip`: check S4 comprehensive rules including max 2 distinct keystones (`X09: 插入第三基石禁止提交并解释冲突来源`)
  const probe = deepCloneV3(params.snapshot);
  const probeSlot = probe.slots[params.slotId];
  if (params.action.childUid) {
    const parent = probe.ledger[params.action.targetItemUid];
    if (parent) {
      const nextSockets = [...parent.sockets];
      const emptyIdx = nextSockets.findIndex(s => s === null);
      if (emptyIdx >= 0) nextSockets[emptyIdx] = params.action.childUid;
      else nextSockets.push(params.action.childUid);
      parent.sockets = nextSockets;
      probe.ledger[params.action.childUid].location = {
        kind: 'socketed',
        parentUid: parent.uid,
        socketIndex: emptyIdx >= 0 ? emptyIdx : nextSockets.length - 1,
      };
    }
  } else if (params.action.equipSlot) {
    probeSlot.equippedUids[params.action.equipSlot] = params.action.targetItemUid;
  }

  const compVal = validateComprehensiveSlotLoadoutV3({
    slot: probeSlot,
    ledger: probe.ledger,
    registry: params.registry,
  });

  if (!compVal.valid && compVal.blockingErrors.length > 0) {
    const err0 = compVal.blockingErrors[0];
    return {
      allowed: false,
      riskWarningsZh: [err0.detail, ...compVal.warnings],
      blockingConflictSources: [...compVal.activeKeystoneJewelIds, ...compVal.overCapKeystoneJewelIds],
      error: {
        ok: false,
        code: 'ILLEGAL',
        field: err0.field,
        required: 'max_2_distinct_keystones',
        actual: err0.code,
        reason: `${err0.detail}（冲突基石来源：${[...compVal.activeKeystoneJewelIds, ...compVal.overCapKeystoneJewelIds].join('、') || err0.detail}）`,
      },
    };
  }

  return {
    allowed: true,
    riskWarningsZh: compVal.warnings,
    blockingConflictSources: [],
  };
}

// ==================== 3. Page 16 S6 Goal-Gap Diagnosis & Explicit Track Replacement (`UI.md` §16) ====================

export interface CodexGoalGapRecommendationV3 {
  gapKind: 'conversion' | 'resistance' | 'required_effect' | 'breakpoint';
  deficitSummaryZh: string;
  minimumStage: 'normal' | 'nightmare' | 'hell' | 'endgame';
  legalBaseFamilies: string[];
  candidates: Array<{
    entryId: string;
    nameZh: string;
    category: 'runeword' | 'orange_recipe' | 'unique';
    sourceSummaryZh: string;
    qualificationNoteZh: string;
  }>;
}

export function diagnosePage16GoalGapWithCodexV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
}): {
  compiledDigestSha256: string;
  currentTrackedTargetId: string | null;
  gaps: CodexGoalGapRecommendationV3[];
} {
  const diag = recognizeOrResolveBuildGoalV3({
    snapshot: params.snapshot,
    slotId: params.slotId,
    registry: params.registry,
  });
  const compiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
  const gaps: CodexGoalGapRecommendationV3[] = [];

  for (const cd of diag.conversionDeficits) {
    const cands: CodexGoalGapRecommendationV3['candidates'] = ALL_72_RUNEWORDS_V3.filter(rw =>
      rw.summaryDesc.includes('转') || ['rw.N03', 'rw.N04', 'rw.N05', 'rw.N06'].includes(rw.id)
    )
      .slice(0, 3)
      .map(rw => ({
        entryId: rw.id,
        nameZh: rw.displayName,
        category: 'runeword' as const,
        sourceSummaryZh: `普通 D2 女伯爵符文塔（孔序 ${rw.runeNumbers.join('#+')}#）`,
        qualificationNoteZh: `需 ${rw.requiredSockets} 孔白/灰合法底材`,
      }));
    const orangeGlove = ALL_10_ORANGE_CRAFT_RECIPES_V3.find(r => r.familyCode === 'b43' || r.requiresElementChoice);
    if (orangeGlove) {
      cands.push({
        entryId: orangeGlove.recipeId,
        nameZh: orangeGlove.directionName,
        category: 'orange_recipe',
        sourceSummaryZh: '噩梦营地工坊手工配方（蓝色手套 + 粉尘 + 元素精华）',
        qualificationNoteZh: '噩梦难度解锁，固定提供 40% 指定元素转换',
      });
    }
    gaps.push({
      gapKind: 'conversion',
      deficitSummaryZh: `${cd.fromElement} 转换缺口 ${(cd.deficitRatio * 100).toFixed(0)}%`,
      minimumStage: 'normal',
      legalBaseFamilies: diag.recognizedGoal.weaponFamilies.slice(0, 4),
      candidates: cands,
    });
  }

  for (const rd of diag.resistDeficits) {
    gaps.push({
      gapKind: 'resistance',
      deficitSummaryZh: `${rd.element} 抗性缺口 ${rd.deficitPctPts}%`,
      minimumStage: 'normal',
      legalBaseFamilies: ['b26', 'b30', 'b40', 'b43', 'b46'],
      candidates: [
        {
          entryId: 'rw.N09',
          nameZh: '先祖之誓 / 抗性符语与工坊空位补抗',
          category: 'runeword',
          sourceSummaryZh: '普通 D2 女伯爵 + 营地工坊定向防御词缀',
          qualificationNoteZh: '空后缀位且 FP ≥ 2 即可定向补抗',
        },
      ],
    });
  }

  for (const effKey of diag.missingRequiredEffects) {
    const uni = ORDINARY_136_UNIQUES_V3.find(u => u.id === 'u.U10' || u.id === 'u.U23') ?? ORDINARY_136_UNIQUES_V3[0];
    gaps.push({
      gapKind: 'required_effect',
      deficitSummaryZh: `缺少核心机制：${effKey}`,
      minimumStage: 'nightmare',
      legalBaseFamilies: diag.recognizedGoal.weaponFamilies.slice(0, 3),
      candidates: [
        {
          entryId: uni.id,
          nameZh: uni.displayName,
          category: 'unique',
          sourceSummaryZh: '噩梦/地狱对应首领倾向池或同子池 ×1.35 圣杯追踪',
          qualificationNoteZh: '查看地图不自动启程；替换追踪需独立确认',
        },
      ],
    });
  }

  return {
    compiledDigestSha256: compiled.compiledDigestSha256,
    currentTrackedTargetId: params.snapshot.account.trackedTargetId ?? null,
    gaps,
  };
}

// ==================== 4. Complete Page 13 Controller & Read-Model (`13:C01–C15`, `X01, X04, X10`) ====================

export type Page13SubTabIdV3 = 'overview' | 'skills' | 'details' | 'tactics';

export const MILESTONE_4_ATTRS_SPEC_V3 = [
  { key: 'str' as const, labelZh: '力量', target: 156, benefitZh: '君主统御重装门槛（156 力量穿戴统治者大盾与高阶重甲）' },
  { key: 'dex' as const, labelZh: '敏捷', target: 136, benefitZh: '幻化敏捷门槛（136 敏捷满足菁英弓/爪握持与格挡闪避成长）' },
  { key: 'vit' as const, labelZh: '体力', target: 260, benefitZh: '生命基石展示里程碑（每点提高基础生命上限，无虚构额外晋升奖励）' },
  { key: 'ene' as const, labelZh: '精力', target: 120, benefitZh: '赫拉迪姆秘法门槛（120 精力提高法力池上限与自然回蓝）' },
] as const;

export type SmartAllocPlanKindV3 = 'smart_combo' | 'str156' | 'dex136' | 'ene120' | 'akara_respec';

export interface SmartAllocPreviewPlanV3 {
  kind: SmartAllocPlanKindV3;
  basedOnRev: number;
  slotId: string;
  attrDeltas: { str: number; dex: number; vit: number; ene: number };
  priSkillDeltas: Record<SkillSlotKeyV3, number>;
  secSkillDeltas: { r: number; t: number; k: number };
  locksPrimaryRoute: RouteBranchV3 | null;
  locksSecondaryRoute: RouteBranchV3 | null;
  unlocksBothRoutesOnRespec: boolean;
  consumesFreeRespec: boolean;
  goldCost: number;
  remainingAttrPointsAfter: number;
  remainingPriSkillPointsAfter: number;
  remainingSecSkillPointsAfter: number;
  canExecute: boolean;
  reasonZh: string;
}

export class Page13CharacterControllerV3 {
  private activeSubTab: Page13SubTabIdV3 = 'overview';
  private boundSlotKey: string | null = null;
  private expandedAttrKey: 'str' | 'dex' | 'vit' | 'ene' | null = null;
  private activeSkillTreeTab: 'primary' | 'secondary' = 'primary';
  private selectedSkillKey = 'P';
  private mobileSkillDrawerOpen = false;
  private paperDollAnimEnabled = true;
  private selectedPaperDollFxChip: string | null = null;
  private pendingAllocPlan: SmartAllocPreviewPlanV3 | null = null;
  private pendingFirstPointRouteConfirm: { tree: 'primary' | 'secondary'; branch: RouteBranchV3 } | null = null;
  private pendingRetireStep: 0 | 1 = 0;
  private celebratedMilestonesBySlot = new Set<string>();

  /**
   * Binds or switches character slot (`切换角色时关闭浮层、丢弃待确认操作和旧技能选择，新角色回概览`, `13:C01, C06`).
   */
  syncCharacterContext(domain: DomainIdV3, slotId: string | null): void {
    const nextKey = slotId ? `${domain}:${slotId}` : null;
    if (nextKey !== this.boundSlotKey) {
      this.boundSlotKey = nextKey;
      this.activeSubTab = 'overview';
      this.expandedAttrKey = null;
      this.activeSkillTreeTab = 'primary';
      this.selectedSkillKey = 'P';
      this.mobileSkillDrawerOpen = false;
      this.pendingAllocPlan = null;
      this.pendingFirstPointRouteConfirm = null;
      this.pendingRetireStep = 0;
    }
  }

  switchSubTab(tab: Page13SubTabIdV3 | 'stats' | 'gambit'): Page13SubTabIdV3 {
    const normalized: Page13SubTabIdV3 =
      tab === 'stats' ? 'overview' : tab === 'gambit' ? 'tactics' : tab;
    this.activeSubTab = normalized;
    return this.activeSubTab;
  }

  clickHeaderPointsShortcut(kind: 'attr' | 'skill'): Page13SubTabIdV3 {
    // Clicking skill badge navigates to `skills` WITHOUT auto-spending points (`点技能角标直达，不自动投入`, `13:C02`)
    this.activeSubTab = kind === 'attr' ? 'overview' : 'skills';
    return this.activeSubTab;
  }

  toggleAttrDetailAccordion(attr: 'str' | 'dex' | 'vit' | 'ene'): 'str' | 'dex' | 'vit' | 'ene' | null {
    // Only one expanded at a time (`同一时间只展开一项`, §3.1)
    this.expandedAttrKey = this.expandedAttrKey === attr ? null : attr;
    return this.expandedAttrKey;
  }

  selectSkillRow(tree: 'primary' | 'secondary', skillKey: string, isMobileViewport = false): void {
    this.activeSkillTreeTab = tree;
    this.selectedSkillKey = skillKey;
    this.mobileSkillDrawerOpen = isMobileViewport;
  }

  closeMobileSkillDrawer(): void {
    this.mobileSkillDrawerOpen = false;
  }

  /**
   * Plans smart allocation or respec on a read-only clone (`预览和提交共用同一套分配规则；关闭或取消零写入`, `13:C04, C05`).
   */
  planAllocationOrRespec(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    kind: SmartAllocPlanKindV3;
  }): SmartAllocPreviewPlanV3 {
    const slot = params.snapshot.slots[params.slotId];
    const budget = calcLevelPointBudgetV3(slot.level);
    const attrSpent =
      slot.allocatedAttrs.str + slot.allocatedAttrs.dex + slot.allocatedAttrs.vit + slot.allocatedAttrs.ene;
    const attrRem = Math.max(0, budget.attributePointsMax - attrSpent);
    const priSpent = slot.priHardRanks.P + slot.priHardRanks.Q + slot.priHardRanks.T + slot.priHardRanks.U;
    const priRem = Math.max(0, budget.primaryPoolMax - priSpent);
    const secSpent = slot.secHardRanks.r + slot.secHardRanks.t + slot.secHardRanks.k;
    const secRem = Math.max(0, budget.secondaryPoolMax - secSpent);

    if (params.kind === 'akara_respec') {
      const totalInvested = attrSpent + priSpent + secSpent;
      if (totalInvested === 0) {
        this.pendingAllocPlan = {
          kind: 'akara_respec',
          basedOnRev: params.snapshot.rev,
          slotId: params.slotId,
          attrDeltas: { str: 0, dex: 0, vit: 0, ene: 0 },
          priSkillDeltas: { P: 0, Q: 0, T: 0, U: 0 },
          secSkillDeltas: { r: 0, t: 0, k: 0 },
          locksPrimaryRoute: null,
          locksSecondaryRoute: null,
          unlocksBothRoutesOnRespec: false,
          consumesFreeRespec: false,
          goldCost: 0,
          remainingAttrPointsAfter: attrRem,
          remainingPriSkillPointsAfter: priRem,
          remainingSecSkillPointsAfter: secRem,
          canExecute: false,
          reasonZh: '当前角色尚未投入任何属性点或技能点，无需洗点（不扣资源）。',
        };
        return deepCloneV3(this.pendingAllocPlan);
      }

      const hasFree = (slot.freeRespecsRemaining ?? 0) > 0;
      const goldCost = hasFree ? 0 : calcRespecGoldCostV3(slot.level);
      const canPay = hasFree || params.snapshot.account.gold >= goldCost;

      this.pendingAllocPlan = {
        kind: 'akara_respec',
        basedOnRev: params.snapshot.rev,
        slotId: params.slotId,
        attrDeltas: {
          str: -slot.allocatedAttrs.str,
          dex: -slot.allocatedAttrs.dex,
          vit: -slot.allocatedAttrs.vit,
          ene: -slot.allocatedAttrs.ene,
        },
        priSkillDeltas: {
          P: -slot.priHardRanks.P,
          Q: -slot.priHardRanks.Q,
          T: -slot.priHardRanks.T,
          U: -slot.priHardRanks.U,
        },
        secSkillDeltas: {
          r: -slot.secHardRanks.r,
          t: -slot.secHardRanks.t,
          k: -slot.secHardRanks.k,
        },
        locksPrimaryRoute: null,
        locksSecondaryRoute: null,
        unlocksBothRoutesOnRespec: true,
        consumesFreeRespec: hasFree,
        goldCost,
        remainingAttrPointsAfter: budget.attributePointsMax,
        remainingPriSkillPointsAfter: budget.primaryPoolMax,
        remainingSecSkillPointsAfter: budget.secondaryPoolMax,
        canExecute: canPay && !slot.frozenByExpertDeath && slot.atSafeZone,
        reasonZh: !canPay
          ? `免费洗点次数已用尽且金币不足（需 ${goldCost} 金币，当前 ${params.snapshot.account.gold}）。`
          : hasFree
            ? `将消耗 1 次免费洗点机会，退回全部 ${totalInvested} 点并解除主副路线锁。`
            : `将消耗 ${goldCost} 金币，退回全部 ${totalInvested} 点并解除主副路线锁。`,
      };
      return deepCloneV3(this.pendingAllocPlan);
    }

    // Attribute-only plans (`str156 | dex136 | ene120`) vs `smart_combo`
    const baseAttrs = { str: 20, dex: 20, vit: 25, ene: 15 };
    const curTotals = {
      str: baseAttrs.str + slot.allocatedAttrs.str,
      dex: baseAttrs.dex + slot.allocatedAttrs.dex,
      vit: baseAttrs.vit + slot.allocatedAttrs.vit,
      ene: baseAttrs.ene + slot.allocatedAttrs.ene,
    };

    const dAttr = { str: 0, dex: 0, vit: 0, ene: 0 };
    let remA = attrRem;
    if (params.kind === 'str156') {
      const need = Math.min(remA, Math.max(0, 156 - curTotals.str));
      dAttr.str = need;
      dAttr.vit = remA - need;
      remA = 0;
    } else if (params.kind === 'dex136') {
      const need = Math.min(remA, Math.max(0, 136 - curTotals.dex));
      dAttr.dex = need;
      dAttr.vit = remA - need;
      remA = 0;
    } else if (params.kind === 'ene120') {
      const need = Math.min(remA, Math.max(0, 120 - curTotals.ene));
      dAttr.ene = need;
      dAttr.vit = remA - need;
      remA = 0;
    } else {
      // `smart_combo`: balanced primary stat + vit
      const kit = getRouteKitV3(slot.primaryMastery, slot.routeBranch);
      const isSpell = kit.skills.P.tagProfile.mode === 'spell';
      const priStat = isSpell ? 'ene' : kit.skills.P.tagProfile.forms.includes('ranged') ? 'dex' : 'str';
      const priTarget = priStat === 'str' ? 156 : priStat === 'dex' ? 136 : 120;
      const need = Math.min(remA, Math.max(0, priTarget - curTotals[priStat]));
      dAttr[priStat] = need;
      dAttr.vit = remA - need;
      remA = 0;
    }

    const dPri: Record<SkillSlotKeyV3, number> = { P: 0, Q: 0, T: 0, U: 0 };
    const dSec = { r: 0, t: 0, k: 0 };
    let remP = priRem;
    let remS = secRem;

    if (params.kind === 'smart_combo') {
      // Allocate primary pool respecting sequential adjacent hard-point gates (`P->Q(2)->T(4)->U(6)`)
      const simPri = { ...slot.priHardRanks };
      let guard = 0;
      while (remP > 0 && guard < 100) {
        guard++;
        const totalNow = simPri.P + simPri.Q + simPri.T + simPri.U;
        let allocatedOne = false;
        const order: SkillSlotKeyV3[] =
          totalNow < 2 ? ['P'] : totalNow < 4 ? ['Q', 'P'] : totalNow < 6 ? ['T', 'Q', 'P'] : ['P', 'Q', 'T', 'U'];
        for (const sk of order) {
          if (simPri[sk] < PRIMARY_SLOT_HARD_CAPS_V3[sk]) {
            simPri[sk] += 1;
            dPri[sk] += 1;
            remP -= 1;
            allocatedOne = true;
            break;
          }
        }
        if (!allocatedOne) break;
      }

      if (slot.secondaryMastery) {
        const simSec = { ...slot.secHardRanks };
        const finalPriHard = priSpent + dPri.P + dPri.Q + dPri.T + dPri.U;
        let sGuard = 0;
        while (remS > 0 && sGuard < 60) {
          sGuard++;
          const curH = simSec.r + simSec.t + simSec.k;
          if (finalPriHard >= 10 && curH >= 5 && simSec.k === 0) {
            // Ensure `r+t >= 5` then put 1 into `k` so at `h=6`, `k >= 1` unlocks keystone!
            simSec.k += 1;
            dSec.k += 1;
            remS -= 1;
          } else if (simSec.r <= simSec.t && simSec.r < 15) {
            simSec.r += 1;
            dSec.r += 1;
            remS -= 1;
          } else if (simSec.t < 10) {
            simSec.t += 1;
            dSec.t += 1;
            remS -= 1;
          } else if (finalPriHard >= 10 && curH >= 5 && simSec.k < 10) {
            simSec.k += 1;
            dSec.k += 1;
            remS -= 1;
          } else {
            break;
          }
        }
      }
    }

    const totalAdded =
      dAttr.str + dAttr.dex + dAttr.vit + dAttr.ene + dPri.P + dPri.Q + dPri.T + dPri.U + dSec.r + dSec.t + dSec.k;

    this.pendingAllocPlan = {
      kind: params.kind,
      basedOnRev: params.snapshot.rev,
      slotId: params.slotId,
      attrDeltas: dAttr,
      priSkillDeltas: dPri,
      secSkillDeltas: dSec,
      locksPrimaryRoute:
        priSpent === 0 && dPri.P + dPri.Q + dPri.T + dPri.U > 0 ? slot.routeBranch : null,
      locksSecondaryRoute:
        secSpent === 0 && dSec.r + dSec.t + dSec.k > 0 ? slot.secRouteBranch : null,
      unlocksBothRoutesOnRespec: false,
      consumesFreeRespec: false,
      goldCost: 0,
      remainingAttrPointsAfter: remA,
      remainingPriSkillPointsAfter: remP,
      remainingSecSkillPointsAfter: remS,
      canExecute: totalAdded > 0 && !slot.frozenByExpertDeath,
      reasonZh:
        totalAdded === 0
          ? '当前没有可分配的剩余点数。'
          : `预览就绪：确认后一次性投入（属性 ${dAttr.str + dAttr.dex + dAttr.vit + dAttr.ene} 点，技能 ${dPri.P + dPri.Q + dPri.T + dPri.U + dSec.r + dSec.t + dSec.k} 点）。`,
    };
    return deepCloneV3(this.pendingAllocPlan);
  }

  cancelPendingPlan(): void {
    this.pendingAllocPlan = null;
    this.pendingFirstPointRouteConfirm = null;
  }

  /**
   * Commits the pending previewed plan, strictly checking `basedOnRev === liveSnapshot.rev` and slot identity
   * (`X04: 13节点预览时另一标签页移动装备→提交 STALE，保留可比差异，不覆盖另页` & `13:C04, C06`).
   */
  commitPendingPlanOnSnapshot(params: {
    liveSnapshot: DomainSnapshotV3;
    activeSlotId: string;
    registry: DefinitionRegistryV3;
  }):
    | { ok: true; snapshot: DomainSnapshotV3; appliedPlan: SmartAllocPreviewPlanV3 }
    | (IntentFailureV3 & { refreshedPlanComparison?: SmartAllocPreviewPlanV3 }) {
    if (!this.pendingAllocPlan) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'pendingAllocPlan',
        required: 'active_preview_plan',
        actual: null,
        reason: '没有待确认的配点或洗点预览方案。',
      };
    }
    if (this.pendingAllocPlan.slotId !== params.activeSlotId) {
      this.pendingAllocPlan = null;
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'slotId',
        required: params.activeSlotId,
        actual: 'different_slot',
        reason: '已切换角色，旧角色的待确认配点预览已自动失效。',
      };
    }
    if (params.liveSnapshot.rev !== this.pendingAllocPlan.basedOnRev) {
      // `X04`: STALE! Recompute fresh preview so user can compare diffs without overwriting other tab's gear move!
      const prevKind = this.pendingAllocPlan.kind;
      const refreshed = this.planAllocationOrRespec({
        snapshot: params.liveSnapshot,
        slotId: params.activeSlotId,
        kind: prevKind,
      });
      return {
        ok: false,
        code: 'STALE',
        field: 'expectedRev',
        required: params.liveSnapshot.rev,
        actual: this.pendingAllocPlan?.basedOnRev,
        reason: '角色装备或点池已在另一页面更新，已保留差异并刷新预览，请重新确认。',
        refreshedPlanComparison: refreshed,
      };
    }
    if (!this.pendingAllocPlan.canExecute) {
      return {
        ok: false,
        code: 'COST',
        field: 'canExecute',
        required: true,
        actual: false,
        reason: this.pendingAllocPlan.reasonZh,
      };
    }

    const plan = this.pendingAllocPlan;
    this.pendingAllocPlan = null; // Prevent double-submit (`双击一次提交`, `13:C04`)

    const next = deepCloneV3(params.liveSnapshot);
    const sl = next.slots[params.activeSlotId];

    if (plan.kind === 'akara_respec') {
      if (plan.consumesFreeRespec) {
        sl.freeRespecsRemaining = Math.max(0, (sl.freeRespecsRemaining ?? 1) - 1);
      } else {
        next.account.gold -= plan.goldCost;
      }
      sl.allocatedAttrs = { str: 0, dex: 0, vit: 0, ene: 0 };
      sl.priHardRanks = { P: 0, Q: 0, T: 0, U: 0 };
      sl.secHardRanks = { r: 0, t: 0, k: 0 };
      sl.mutexNode = 'none';
      sl.primaryRouteLocked = false;
      sl.secondaryRouteLocked = false;
    } else {
      sl.allocatedAttrs.str += plan.attrDeltas.str;
      sl.allocatedAttrs.dex += plan.attrDeltas.dex;
      sl.allocatedAttrs.vit += plan.attrDeltas.vit;
      sl.allocatedAttrs.ene += plan.attrDeltas.ene;
      sl.priHardRanks.P += plan.priSkillDeltas.P;
      sl.priHardRanks.Q += plan.priSkillDeltas.Q;
      sl.priHardRanks.T += plan.priSkillDeltas.T;
      sl.priHardRanks.U += plan.priSkillDeltas.U;
      sl.secHardRanks.r += plan.secSkillDeltas.r;
      sl.secHardRanks.t += plan.secSkillDeltas.t;
      sl.secHardRanks.k += plan.secSkillDeltas.k;
      if (plan.locksPrimaryRoute) sl.primaryRouteLocked = true;
      if (plan.locksSecondaryRoute) sl.secondaryRouteLocked = true;
    }

    next.rev += 1;
    return {
      ok: true,
      snapshot: signDomainSnapshotV3(next),
      appliedPlan: plan,
    };
  }

  /**
   * Manual attribute allocation with exact pool truncation (`+5` on 2 remaining spends 2, `13:C03`).
   */
  allocateManualAttributeOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    attr: 'str' | 'dex' | 'vit' | 'ene';
    requestedAmount: number;
  }): { ok: true; snapshot: DomainSnapshotV3; actualSpent: number; newlyReachedMilestone: boolean } | IntentFailureV3 {
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'frozenByExpertDeath',
        required: false,
        actual: true,
        reason: '已陨落角色只读，不可分配属性点。',
      };
    }
    const budget = calcLevelPointBudgetV3(slot.level);
    const spent =
      slot.allocatedAttrs.str + slot.allocatedAttrs.dex + slot.allocatedAttrs.vit + slot.allocatedAttrs.ene;
    const rem = Math.max(0, budget.attributePointsMax - spent);
    const actual = Math.min(rem, Math.max(0, Math.floor(params.requestedAmount)));
    if (actual <= 0) {
      return {
        ok: false,
        code: 'COST',
        field: 'attributePointsRemaining',
        required: 1,
        actual: 0,
        reason: '可用属性点为 0。',
      };
    }

    const next = deepCloneV3(params.snapshot);
    next.slots[params.slotId].allocatedAttrs[params.attr] += actual;
    next.rev += 1;

    const baseVal = params.attr === 'vit' ? 25 : params.attr === 'ene' ? 15 : 20;
    const target = MILESTONE_4_ATTRS_SPEC_V3.find(m => m.key === params.attr)!.target;
    const afterTotal = baseVal + next.slots[params.slotId].allocatedAttrs[params.attr];
    const celKey = `${params.slotId}:${params.attr}:${target}`;
    let newlyReached = false;
    if (afterTotal >= target && !this.celebratedMilestonesBySlot.has(celKey)) {
      this.celebratedMilestonesBySlot.add(celKey);
      newlyReached = true;
    }

    return {
      ok: true,
      snapshot: signDomainSnapshotV3(next),
      actualSpent: actual,
      newlyReachedMilestone: newlyReached,
    };
  }

  /**
   * Switches A/B route when zero points are spent in that tree, or blocks with respec guidance when locked (`13:C07`).
   */
  switchTreeDoctrineBranchOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    tree: 'primary' | 'secondary';
    targetBranch: RouteBranchV3;
  }): { ok: true; snapshot: DomainSnapshotV3 } | IntentFailureV3 {
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'frozenByExpertDeath',
        required: false,
        actual: true,
        reason: '已陨落专家角色不可切换路线。',
      };
    }
    if (params.tree === 'primary') {
      const priSpent = slot.priHardRanks.P + slot.priHardRanks.Q + slot.priHardRanks.T + slot.priHardRanks.U;
      if (priSpent > 0 || slot.primaryRouteLocked) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: 'routeBranch',
          required: '0_primary_points_spent',
          actual: priSpent,
          reason: '主专精路线已定契锁定，请通过「角色概览 → 推荐配点 → 洗点」退点后再切换路线。',
        };
      }
      const next = deepCloneV3(params.snapshot);
      next.slots[params.slotId].routeBranch = params.targetBranch;
      next.slots[params.slotId].mutexNode = 'none';
      next.rev += 1;
      this.selectedSkillKey = 'P';
      return { ok: true, snapshot: signDomainSnapshotV3(next) };
    }

    const secSpent = slot.secHardRanks.r + slot.secHardRanks.t + slot.secHardRanks.k;
    if (secSpent > 0 || slot.secondaryRouteLocked) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'secRouteBranch',
        required: '0_secondary_points_spent',
        actual: secSpent,
        reason: '副专精路线已定契锁定，请先执行洗点退回点数后再切换。',
      };
    }
    const next = deepCloneV3(params.snapshot);
    next.slots[params.slotId].secRouteBranch = params.targetBranch;
    next.rev += 1;
    return { ok: true, snapshot: signDomainSnapshotV3(next) };
  }

  /**
   * Allocates manual skill points with independent first-point route lock confirmation (`首次手动投入前明确提示所锁路线，确认后才执行`, `13:C07, C08`).
   */
  allocateManualSkillOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    tree: 'primary' | 'secondary';
    targetBranch: RouteBranchV3;
    skillKey: SkillSlotKeyV3 | 'r' | 't' | 'k';
    requestedAmount: number;
    firstPointLockConfirmed?: boolean;
  }):
    | { ok: true; snapshot: DomainSnapshotV3; actualSpent: number }
    | { ok: false; requiresRouteLockConfirm: true; promptZh: string }
    | IntentFailureV3 {
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'frozenByExpertDeath',
        required: false,
        actual: true,
        reason: '已陨落角色不可分配技能点。',
      };
    }
    const budget = calcLevelPointBudgetV3(slot.level);

    if (params.tree === 'primary') {
      if (params.targetBranch !== slot.routeBranch) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: 'targetBranch',
          required: slot.routeBranch,
          actual: params.targetBranch,
          reason: `不能向非激活路线 (${params.targetBranch}) 投入技能点。`,
        };
      }
      const priSpent = slot.priHardRanks.P + slot.priHardRanks.Q + slot.priHardRanks.T + slot.priHardRanks.U;
      if (priSpent === 0 && !slot.primaryRouteLocked && !params.firstPointLockConfirmed) {
        this.pendingFirstPointRouteConfirm = { tree: 'primary', branch: slot.routeBranch };
        return {
          ok: false,
          requiresRouteLockConfirm: true,
          promptZh: `首次向主专精路线 ${slot.routeBranch} 投入点数后将锁定该主路线（洗点前不可切换），确定投入吗？`,
        };
      }
      const sk = params.skillKey as SkillSlotKeyV3;
      const cap = PRIMARY_SLOT_HARD_CAPS_V3[sk];
      const remPool = Math.max(0, budget.primaryPoolMax - priSpent);
      const remSlot = Math.max(0, cap - slot.priHardRanks[sk]);
      const actual = Math.min(remPool, remSlot, Math.max(0, Math.floor(params.requestedAmount)));
      if (actual <= 0) {
        return {
          ok: false,
          code: 'FULL',
          field: `priHardRanks.${sk}`,
          required: `< ${cap} & pool > 0`,
          actual: slot.priHardRanks[sk],
          reason: remSlot === 0 ? '该技能基础等级已达上限 20。' : '主专精可用技能点不足。',
        };
      }
      const next = deepCloneV3(params.snapshot);
      next.slots[params.slotId].priHardRanks[sk] += actual;
      next.slots[params.slotId].primaryRouteLocked = true;
      try {
        resolvePrimarySkillTreeV3(slot.level, next.slots[params.slotId].priHardRanks, {}, slot.mutexNode);
      } catch (e: any) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: `priHardRanks.${sk}`,
          required: 'unlock_threshold_met',
          actual: priSpent,
          reason: e?.message || '前置硬点门槛不足。',
        };
      }
      this.pendingFirstPointRouteConfirm = null;
      next.rev += 1;
      return { ok: true, snapshot: signDomainSnapshotV3(next), actualSpent: actual };
    }

    // Secondary tree
    if (!slot.secondaryMastery) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'secondaryMastery',
        required: 'selected_secondary',
        actual: null,
        reason: '当前角色未绑定副专精。',
      };
    }
    if (params.targetBranch !== slot.secRouteBranch) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'targetBranch',
        required: slot.secRouteBranch,
        actual: params.targetBranch,
        reason: `不能向非激活副路线 (${params.targetBranch}) 投入点数。`,
      };
    }
    const secSpent = slot.secHardRanks.r + slot.secHardRanks.t + slot.secHardRanks.k;
    if (secSpent === 0 && !slot.secondaryRouteLocked && !params.firstPointLockConfirmed) {
      this.pendingFirstPointRouteConfirm = { tree: 'secondary', branch: slot.secRouteBranch };
      return {
        ok: false,
        requiresRouteLockConfirm: true,
        promptZh: `首次向副专精路线 ${slot.secRouteBranch} 投入点数后将锁定该副路线，确定投入吗？`,
      };
    }
    const sKey = params.skillKey as 'r' | 't' | 'k';
    const sCap = sKey === 'r' ? 15 : 10;
    const remPool = Math.max(0, budget.secondaryPoolMax - secSpent);
    const remSlot = Math.max(0, sCap - slot.secHardRanks[sKey]);
    const actual = Math.min(remPool, remSlot, Math.max(0, Math.floor(params.requestedAmount)));
    if (actual <= 0) {
      return {
        ok: false,
        code: 'FULL',
        field: `secHardRanks.${sKey}`,
        required: `< ${sCap} & pool > 0`,
        actual: slot.secHardRanks[sKey],
        reason: remSlot === 0 ? `副专精槽 ${sKey} 已达基础上限 ${sCap}。` : '副专精总池已满。',
      };
    }
    const next = deepCloneV3(params.snapshot);
    next.slots[params.slotId].secHardRanks[sKey] += actual;
    next.slots[params.slotId].secondaryRouteLocked = true;
    const priHardTotal =
      slot.priHardRanks.P + slot.priHardRanks.Q + slot.priHardRanks.T + slot.priHardRanks.U;
    try {
      resolveSecondaryPoolV3(
        slot.level,
        slot.primaryMastery,
        slot.secondaryMastery,
        slot.secRouteBranch,
        next.slots[params.slotId].secHardRanks,
        priHardTotal
      );
    } catch (e: any) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: `secHardRanks.${sKey}`,
        required: 'secondary_gate_met',
        actual: next.slots[params.slotId].secHardRanks,
        reason: e?.message || '副专精基石门槛未满足（需主硬点≥10 且副总硬点≥6）。',
      };
    }
    this.pendingFirstPointRouteConfirm = null;
    next.rev += 1;
    return { ok: true, snapshot: signDomainSnapshotV3(next), actualSpent: actual };
  }

  buildFullReadModel(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    registry: DefinitionRegistryV3;
    liveLedger?: BattleAnalyticsLedgerV3 | null;
  }) {
    this.syncCharacterContext(params.snapshot.domain, params.slotId);
    const slot = params.snapshot.slots[params.slotId];
    const compiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
    const core13: Page13CharacterMasteryReadModelV3 = buildPage13CharacterMasteryPreviewV3({
      snapshot: params.snapshot,
      slotId: params.slotId,
      registry: params.registry,
    });
    const perturbation = evaluateAttributePerturbationsV3({
      snapshot: params.snapshot,
      slotId: params.slotId,
      registry: params.registry,
      liveLedger: params.liveLedger,
    });

    const priMeta = MASTERY_IDENTITY_CATALOG_V3[slot.primaryMastery];
    const secMeta = slot.secondaryMastery ? MASTERY_IDENTITY_CATALOG_V3[slot.secondaryMastery] : null;
    const dualTitle =
      slot.secondaryMastery && slot.secondaryMastery !== slot.primaryMastery
        ? getOrderedPairKeystoneV3(slot.primaryMastery, slot.secondaryMastery).dualClassTitle
        : priMeta.name;

    // XP progress without divide-by-zero at Lv.99 (`满级显示「已满级」，不做除零计算`, `13:C02`)
    const isMaxLevel = slot.level >= MAX_HERO_LEVEL_V3;
    let xpProgressPct = 100;
    let xpDetailZh = '已满级';
    if (!isMaxLevel) {
      const curFloor = calcCumulativeXpForLevelV3(slot.level);
      const nextCeil = calcCumulativeXpForLevelV3(slot.level + 1);
      const span = Math.max(1, nextCeil - curFloor);
      xpProgressPct = Math.max(0, Math.min(100, Math.floor(((slot.xp - curFloor) / span) * 1000) / 10));
      xpDetailZh = `${Math.max(0, slot.xp - curFloor)} / ${span} (${xpProgressPct}%)`;
    }

    const attrRem = core13.pointBudget.attributePointsRemaining;
    const skillRem =
      core13.pointBudget.primaryHardRemaining +
      (slot.secondaryMastery ? core13.pointBudget.secondaryHardRemaining : 0);

    const baseAttrs = { str: 20, dex: 20, vit: 25, ene: 15 };
    const attributeRows = MILESTONE_4_ATTRS_SPEC_V3.map(m => {
      const base = baseAttrs[m.key];
      const alloc = slot.allocatedAttrs[m.key];
      const total = compiled.attributes[m.key];
      const gear = total - base - alloc;
      const reached = base + alloc >= m.target; // Milestone checks manual+base investment (`激活判断不把装备加成算成手动投入`, §3.1)
      const deficit = Math.max(0, m.target - (base + alloc));
      const batchAmt = Math.min(5, attrRem);
      return {
        key: m.key,
        labelZh: m.labelZh,
        totalValue: total,
        statusZh: reached ? '已激活' : `差 ${deficit}`,
        reached,
        expanded: this.expandedAttrKey === m.key,
        detail: {
          base,
          allocated: alloc,
          gearContribution: gear,
          target: m.target,
          benefitZh: m.benefitZh,
        },
        buttons: {
          plus1Enabled: attrRem >= 1 && !slot.frozenByExpertDeath,
          // When only 1 point remains, hide duplicate equivalent batch button (`只余 1 点时避免两个等价按钮`, `13:C03`)
          showBatchButton: attrRem !== 1,
          batchAmountLabel: attrRem >= 2 ? `+${batchAmt}` : '+5',
          batchActualAmount: batchAmt,
          batchEnabled: attrRem >= 2 && !slot.frozenByExpertDeath,
        },
      };
    });

    const tacticsCfg =
      slot.activeTacticsConfig ??
      buildDefaultTacticsConfigForRouteV3(slot.primaryMastery, slot.routeBranch);
    const fifthSlotState = !tacticsCfg.mountedFifthOskillActionId
      ? {
          status: 'empty' as const,
          labelZh: '空槽（装备赋予跨职技能词缀后可在此挂载）',
          canCast: false,
        }
      : compiled.effects.some(e => e.refId === tacticsCfg.mountedFifthOskillActionId || e.key === 'grant_oskill')
        ? {
            status: 'mounted' as const,
            actionId: tacticsCfg.mountedFifthOskillActionId,
            labelZh: `已挂载：${tacticsCfg.mountedFifthOskillActionId}`,
            canCast: !slot.frozenByExpertDeath,
          }
        : {
            status: 'restricted' as const,
            actionId: tacticsCfg.mountedFifthOskillActionId,
            labelZh: `受限：提供「${tacticsCfg.mountedFifthOskillActionId}」的装备已卸下或武器条件不满足`,
            canCast: false,
          };

    return {
      envelope: core13.envelope,
      compiledDigestSha256: compiled.compiledDigestSha256,
      header: {
        heroName: slot.heroName,
        heroNameEscaped: escapeHtmlPureV3(slot.heroName),
        level: slot.level,
        isMaxLevel,
        subtitleZh: `${dualTitle} · ${priMeta.name}${secMeta ? ` / ${secMeta.name}` : ''} · ${params.snapshot.domain === 'expert' ? '专家域' : '普通域'}`,
        xpProgressPct,
        xpDetailZh,
        attrPointsBadge: { count: attrRem, showReminderDot: attrRem > 0 },
        skillPointsBadge: { count: skillRem, showReminderDot: skillRem > 0 },
        moreMenu: {
          paperDollAnimEnabled: this.paperDollAnimEnabled,
          respecAdjacentToRetire: false as const, // Respec strictly inside allocation menu (`洗点归配点菜单，不能与归隐相邻`)
          retireInDangerZoneBelowDivider: true as const,
        },
      },
      navigation: {
        tabs: ['overview', 'skills', 'details', 'tactics'] as const,
        activeTab: this.activeSubTab,
        visibleFocusablePanesCount: 1 as const,
      },
      overview: {
        paperDollCanvasId: 'charHero8BitShrineCanvas',
        paperDollAnimEnabled: this.paperDollAnimEnabled,
        selectedFxChip: this.selectedPaperDollFxChip,
        attributeRows,
        summaryVitals: {
          maxLife: compiled.maxLife,
          maxMana: compiled.maxMana,
          armor: compiled.armor,
          blockOrDodgeLabelZh: compiled.hasShieldEquipped
            ? `格挡率 ${(compiled.playerCaps.blockRatio * 100).toFixed(0)}%`
            : `闪避率 ${(compiled.playerCaps.dodgeRatio * 100).toFixed(0)}%`,
          primarySpeedSummaryZh: core13.speedPreviews[0]?.statusText ?? '',
          resistancesFour: {
            fire: compiled.playerCaps.resistancesPctPts.fire,
            cold: compiled.playerCaps.resistancesPctPts.cold,
            light: compiled.playerCaps.resistancesPctPts.light,
            poison: compiled.playerCaps.resistancesPctPts.poison,
            negativeWarnings: (['fire', 'cold', 'light', 'poison'] as const).filter(
              el => compiled.playerCaps.resistancesPctPts[el] < 0
            ),
          },
        },
        pendingAllocPlan: this.pendingAllocPlan ? deepCloneV3(this.pendingAllocPlan) : null,
        freeRespecsRemaining: slot.freeRespecsRemaining ?? 0,
        nextRespecGoldCost:
          (slot.freeRespecsRemaining ?? 0) > 0 ? 0 : calcRespecGoldCostV3(slot.level),
      },
      skillsView: {
        activeTree: this.activeSkillTreeTab,
        selectedSkillKey: this.selectedSkillKey,
        mobileDrawerOpen: this.mobileSkillDrawerOpen,
        primaryRouteLocked:
          Boolean(slot.primaryRouteLocked) ||
          slot.priHardRanks.P + slot.priHardRanks.Q + slot.priHardRanks.T + slot.priHardRanks.U > 0,
        secondaryRouteLocked:
          Boolean(slot.secondaryRouteLocked) ||
          slot.secHardRanks.r + slot.secHardRanks.t + slot.secHardRanks.k > 0,
        pendingFirstPointRouteConfirm: this.pendingFirstPointRouteConfirm,
        coreMasteryModel: core13,
      },
      detailsView: {
        groups: {
          attack: {
            primarySpeed: core13.speedPreviews[0],
            personalPiercePctPts: compiled.personalPiercePctPts,
            activeSunders: compiled.activeSunders,
          },
          defenseAndSustain: {
            maxLife: compiled.maxLife,
            maxMana: compiled.maxMana,
            wardCap: compiled.playerCaps.wardCap,
            armor: compiled.armor,
            hasShield: compiled.hasShieldEquipped,
            blockRatio: compiled.playerCaps.blockRatio,
            dodgeRatio: compiled.playerCaps.dodgeRatio,
          },
          elementalResistances: (['fire', 'cold', 'light', 'poison'] as const).map(el => {
            const net = compiled.playerCaps.resistancesPctPts[el];
            const cap = compiled.playerCaps.resistanceCapsPctPts[el];
            const over = compiled.playerCaps.overflowLedger[`res_${el}_overflow`] ?? 0;
            return {
              element: el,
              netPctPts: net,
              capPctPts: cap,
              deltaOrOverflowTextZh:
                net >= cap ? `已满（溢出 +${Math.round(over)}%）` : `差 ${Math.round(cap - net)}%`,
            };
          }),
          speedBreakpoints: core13.speedPreviews,
          conversionSixRows: core13.conversionPreview,
        },
        measuredVsEstimated: perturbation,
      },
      tacticsView: {
        posturePresets: ['speed', 'balanced', 'survival'] as const,
        activePosture: tacticsCfg.presetPosture,
        tacticsConfig: tacticsCfg,
        fifthActiveOskillSlot: fifthSlotState,
        presetSlotsUnlockedCount: getUnlockedPresetSlotCountV3(slot),
        savedPresets: deepCloneV3(slot.loadouts),
      },
    };
  }
}

// ==================== 5. Complete Page 14 Controller & Read-Model (`14:B01–B22`, `X05, X08, X11`) ====================

export type RenderTierModeV3 = 'hd2d' | 'fc_8bit' | 'text';
export type BattleTrackModeV3 = 'expedition' | 'waypoint';
export type CruiseStrategyModeV3 = 'pause_on_fork' | 'full_auto' | 'manual_hold';

export type ExpeditionDecisionContextKindV3 =
  | 'D0_camp'
  | 'auto_clearing'
  | 'manual_hold'
  | 'fork_paused'
  | 'waypoint_paused'
  | 'boss_gate'
  | 'bag_or_staging_full'
  | 'd15_cleared'
  | 'expert_fallen_readonly';

export interface RecentDropBadgeV3 {
  uid: string;
  defId: string;
  displayNameEscaped: string;
  quality: string;
  statusOnInspect: 'located_in_inventory' | 'already_stashed' | 'salvaged_or_gone';
}

export class Page14BattleControllerV3 {
  private renderTier: RenderTierModeV3 = 'hd2d';
  private graphicDrawerPreferredOpen = false;
  private trackMode: BattleTrackModeV3 = 'expedition';
  private cruiseMode: CruiseStrategyModeV3 = 'pause_on_fork';
  private autoPathfindOnXpDecay = true;
  private playersCount: 1 | 3 | 5 | 8 = 1;
  private waypointBrowsingAct: 1 | 2 | 3 | 4 | 5 = 1;
  private tzAutoFollow = false;
  private recentDropsHistory: Array<{ uid: string; defId: string; displayName: string; quality: string }> = [];
  private mainHudVisibleInViewport = true;
  private battleSettingsOpen = false;
  private expeditionSettingsOpen = false;
  private activeAnalyticsTab: 'combat_3d' | 'offline_report' | 'enemies_logs' = 'enemies_logs';
  private forkGenerationCounter = 0;

  cycleRenderTierG(): RenderTierModeV3 {
    this.renderTier =
      this.renderTier === 'hd2d' ? 'fc_8bit' : this.renderTier === 'fc_8bit' ? 'text' : 'hd2d';
    return this.renderTier;
  }

  setTrackMode(mode: BattleTrackModeV3): void {
    this.trackMode = mode;
  }

  cycleCruiseMode(): CruiseStrategyModeV3 {
    this.cruiseMode =
      this.cruiseMode === 'pause_on_fork'
        ? 'full_auto'
        : this.cruiseMode === 'full_auto'
          ? 'manual_hold'
          : 'pause_on_fork';
    return this.cruiseMode;
  }

  /**
   * Browsing acts in Waypoint Direct mode ONLY filters landmarks without changing active map (`浏览其他幕不改变正在刷的目标`, `14:B17`).
   */
  browseWaypointAct(act: 1 | 2 | 3 | 4 | 5): void {
    this.waypointBrowsingAct = act;
  }

  selectDirectWaypointOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    targetNodeId: string;
  }): { ok: true; snapshot: DomainSnapshotV3 } | IntentFailureV3 {
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'frozenByExpertDeath',
        required: false,
        actual: true,
        reason: '已陨落专家角色只读，不可传送。',
      };
    }
    const node = MAP_NODE_BY_ID_V3[params.targetNodeId];
    if (!node || node.nodeNumber === 0) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'targetNodeId',
        required: 'D1..D15',
        actual: params.targetNodeId,
        reason: '无效的古路点地标。',
      };
    }
    const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
    const actBossNodeId = `D${node.act * 3}`;
    const cleared = new Set(slot.clearedNodesByDiff?.[diff] ?? []);
    if (!cleared.has(actBossNodeId)) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'actUnlocked',
        required: `${actBossNodeId}_cleared`,
        actual: [...cleared],
        reason: `尚未击败当前难度第${node.act}幕守关魔神（${MAP_NODE_BY_ID_V3[actBossNodeId]?.displayName ?? actBossNodeId}），该幕古路点未解锁。`,
      };
    }

    const next = deepCloneV3(params.snapshot);
    next.slots[params.slotId].currentMapId = node.nodeId;
    next.slots[params.slotId].atSafeZone = true; // Direct waypoint mode enjoys 100% safe extraction (`14_BATTLE_REFACTOR.md` §6.1)
    next.rev += 1;
    this.forkGenerationCounter += 1;
    return { ok: true, snapshot: signDomainSnapshotV3(next) };
  }

  /**
   * Preview loot beam test NEVER creates real items or writes to recent drops (`试演光柱不写入真实掉落`, `14:B03`).
   */
  previewLootBeamVisualOnly(): { visualTriggered: true; itemsCreated: 0 } {
    return { visualTriggered: true, itemsCreated: 0 };
  }

  recordHighValueDropBadge(item: ItemInstanceV3, displayName: string): void {
    this.recentDropsHistory = [
      { uid: item.uid, defId: item.defId, displayName, quality: item.quality },
      ...this.recentDropsHistory.filter(x => x.uid !== item.uid),
    ].slice(0, 12);
  }

  /**
   * Inspects a recent drop strictly by `uid` (never sorted index! `按物品身份打开详情，不按排序下标`, `14:B07`).
   */
  inspectRecentDropByUid(snapshot: DomainSnapshotV3, slotId: string, uid: string): RecentDropBadgeV3 | null {
    const rec = this.recentDropsHistory.find(r => r.uid === uid);
    if (!rec) return null;
    const liveItem = snapshot.ledger[uid];
    let status: RecentDropBadgeV3['statusOnInspect'] = 'salvaged_or_gone';
    if (liveItem) {
      if (liveItem.location.kind === 'stash') {
        status = 'already_stashed';
      } else if (
        (liveItem.location.kind === 'bag' ||
          liveItem.location.kind === 'staging' ||
          liveItem.location.kind === 'equipped') &&
        liveItem.location.slotId === slotId
      ) {
        status = 'located_in_inventory';
      }
    }
    return {
      uid: rec.uid,
      defId: rec.defId,
      displayNameEscaped: escapeHtmlPureV3(rec.displayName),
      quality: rec.quality,
      statusOnInspect: status,
    };
  }

  /**
   * Updates main HUD visibility from stable anchor observation (`仅在征战页按 HUD 是否可见切换应急条，不闪烁`, `14:B19`).
   */
  setMainHudViewportVisibility(visible: boolean): void {
    this.mainHudVisibleInViewport = visible;
  }

  /**
   * Executes safe extraction (`E`) or emergency retreat (`T`) across all 4 surfaces with identical safety semantics (`14:B13, B14`, `X05`).
   */
  executeExtractionOrEmergencyRetreatOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    kind: 'safe_extract_E' | 'emergency_tp_T';
    confirmedLossyRetreat?: boolean;
  }):
    | {
        ok: true;
        snapshot: DomainSnapshotV3;
        depositedCount: number;
        lostStagingUids: string[];
        tpScrollConsumed: boolean;
      }
    | {
        ok: false;
        requiresLossyConfirm?: boolean;
        lossPreviewCount?: number;
        error: IntentFailureV3;
      } {
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        error: {
          ok: false,
          code: 'UNSAFE',
          field: 'frozenByExpertDeath',
          required: false,
          actual: true,
          reason: '已陨落专家角色只读，不可执行入库或回城。',
        },
      };
    }

    const curNode = MAP_NODE_BY_ID_V3[slot.currentMapId] ?? MAP_NODE_BY_ID_V3.D0;
    const canSafeExtract =
      this.trackMode === 'waypoint' ||
      slot.atSafeZone ||
      curNode.nodeNumber === 0 ||
      (curNode.nodeNumber > 0 && curNode.nodeNumber % 3 === 2);

    if (params.kind === 'safe_extract_E') {
      if (!canSafeExtract) {
        return {
          ok: false,
          error: {
            ok: false,
            code: 'UNSAFE',
            field: 'canSafeExtract',
            required: true,
            actual: false,
            reason: `当前位于非安全战区（${curNode.displayName}），不可完整安全入库；请推进至路点或使用紧急回城卷轴 [T]。`,
          },
        };
      }
      const next = deepCloneV3(params.snapshot);
      next.slots[params.slotId].atSafeZone = true;
      const beforeStaging = next.slots[params.slotId].stagingUids.length;
      const dep = depositExpeditionLootAtCampV3({ snapshot: next, slotId: params.slotId });
      if (dep.ok === false) {
        return {
          ok: false,
          error: {
            ok: false,
            code: 'FULL',
            field: 'stashCapacity',
            required: dep.requiredSlots,
            actual: dep.availableSlots,
            reason: dep.reason || '公共仓库空间不足，未能完整转移全部暂存战利品。',
          },
        };
      }
      next.rev += 1;
      return {
        ok: true,
        snapshot: signDomainSnapshotV3(next),
        depositedCount: beforeStaging,
        lostStagingUids: [],
        tpScrollConsumed: false,
      };
    }

    // `emergency_tp_T`
    if (this.trackMode === 'waypoint') {
      return {
        ok: false,
        error: {
          ok: false,
          code: 'ILLEGAL',
          field: 'trackMode',
          required: 'expedition',
          actual: 'waypoint',
          reason: '古路点直传模式已享 100% 随时安全入库，无需消耗紧急回城卷轴。',
        },
      };
    }
    const scrolls = slot.beltPotions?.tpScrolls ?? 3;
    if (scrolls <= 0) {
      return {
        ok: false,
        error: {
          ok: false,
          code: 'COST',
          field: 'beltPotions.tpScrolls',
          required: 1,
          actual: 0,
          reason: '回城卷轴数量为 0，无法执行紧急回城。',
        },
      };
    }
    if (!params.confirmedLossyRetreat && slot.stagingUids.length > 0) {
      return {
        ok: false,
        requiresLossyConfirm: true,
        lossPreviewCount: slot.stagingUids.length,
        error: {
          ok: false,
          code: 'UNSAFE',
          field: 'confirmedLossyRetreat',
          required: true,
          actual: false,
          reason: `紧急捏碎回城卷轴将损失 ${slot.stagingUids.length} 件未入库暂存战利品（不会点亮圣杯）并退回营地 D0，请确认。`,
        },
      };
    }

    const next = deepCloneV3(params.snapshot);
    const nextSlot = next.slots[params.slotId];
    if (!nextSlot.beltPotions) {
      nextSlot.beltPotions = { rejuv: 2, heal: 4, mana: 4, tpScrolls: scrolls };
    }
    nextSlot.beltPotions.tpScrolls -= 1;
    const loss = retreatWithExpeditionLossV3({ snapshot: next, slotId: params.slotId });
    next.rev += 1;
    this.forkGenerationCounter += 1;
    return {
      ok: true,
      snapshot: signDomainSnapshotV3(next),
      depositedCount: 0,
      lostStagingUids: loss.lostItemUids,
      tpScrollConsumed: true,
    };
  }

  /**
   * Advances expedition depth (`D0 -> D1..D15`) while rejecting stale fork tokens (`过期选项不误跳，不将跨过节点标成已击杀`, `14:B10`).
   */
  stepExpeditionNodeOnSnapshot(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    targetNodeId: string;
    expectedForkGeneration?: number;
    markCurrentCleared?: boolean;
  }): { ok: true; snapshot: DomainSnapshotV3; forkGeneration: number } | IntentFailureV3 {
    if (
      params.expectedForkGeneration !== undefined &&
      params.expectedForkGeneration !== this.forkGenerationCounter
    ) {
      return {
        ok: false,
        code: 'STALE',
        field: 'expectedForkGeneration',
        required: this.forkGenerationCounter,
        actual: params.expectedForkGeneration,
        reason: '路线候选已随自动推进刷新，旧分支选项已过期，未执行误跳。',
      };
    }
    const slot = params.snapshot.slots[params.slotId];
    if (slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'frozenByExpertDeath',
        required: false,
        actual: true,
        reason: '已陨落专家角色不可推进路线。',
      };
    }
    const curNode = MAP_NODE_BY_ID_V3[slot.currentMapId] ?? MAP_NODE_BY_ID_V3.D0;
    const targetNode = MAP_NODE_BY_ID_V3[params.targetNodeId];
    if (!targetNode || targetNode.nodeNumber <= curNode.nodeNumber || targetNode.nodeNumber > Math.min(15, curNode.nodeNumber + 2)) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'targetNodeId',
        required: `depth in ${curNode.nodeNumber + 1}..${Math.min(15, curNode.nodeNumber + 2)}`,
        actual: params.targetNodeId,
        reason: '目标深渊节点不在当前合法可达或单层跳层范围内（D15 后无 D16）。',
      };
    }
    // Never allow skipping over an Act Boss (`D3, D6, D9, D12, D15`)!
    for (let d = curNode.nodeNumber + 1; d < targetNode.nodeNumber; d++) {
      if (MAP_NODES_D0_TO_D15_V3[d].isActBoss) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: 'targetNodeId',
          required: 'cannot_skip_act_boss',
          actual: params.targetNodeId,
          reason: '跳层路线不能越过幕守关魔神。',
        };
      }
    }

    const next = deepCloneV3(params.snapshot);
    const nextSlot = next.slots[params.slotId];
    const diff: DifficultyIdV3 = nextSlot.unlockedDifficulty ?? 'normal';
    if (params.markCurrentCleared && curNode.nodeNumber >= 1) {
      if (!nextSlot.clearedNodesByDiff) nextSlot.clearedNodesByDiff = {};
      const set = new Set(nextSlot.clearedNodesByDiff[diff] ?? []);
      set.add(curNode.nodeId); // ONLY mark `curNode`, NEVER skipped intermediate nodes (`跳过节点不伪造击杀或解锁`, `14:B10`)
      nextSlot.clearedNodesByDiff[diff] = [...set];
    }
    nextSlot.currentMapId = targetNode.nodeId;
    nextSlot.atSafeZone = targetNode.nodeNumber === 0 || (targetNode.nodeNumber > 0 && targetNode.nodeNumber % 3 === 2);
    next.rev += 1;
    this.forkGenerationCounter += 1;
    return {
      ok: true,
      snapshot: signDomainSnapshotV3(next),
      forkGeneration: this.forkGenerationCounter,
    };
  }

  buildFullReadModel(params: {
    snapshot: DomainSnapshotV3;
    slotId: string;
    registry: DefinitionRegistryV3;
    activeGlobalPage?: 'battle' | 'character' | 'inventory' | 'workshop' | 'grail' | 'codex';
    waveProgress?: { currentWave: number; totalWaves: number; remainingEnemies: number; dps: number };
    forkPaused?: boolean;
    d15JustCleared?: boolean;
    liveLedger?: BattleAnalyticsLedgerV3 | null;
    lastDeathFrame?: number | null;
  }) {
    const slot = params.snapshot.slots[params.slotId];
    const compiled = compileCharacterSnapshotV3(params.snapshot, params.slotId, params.registry);
    const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
    const wt = slot.unlockedWorldTier ?? 0;
    const curNode = MAP_NODE_BY_ID_V3[slot.currentMapId] ?? MAP_NODE_BY_ID_V3.D0;
    const tzNodeId = resolveCurrentTerrorZoneNodeIdV3(
      slot.clearedNodesByDiff?.hell ?? [],
      slot.effectivePlayFrames ?? 0
    );
    const isTzHere = curNode.nodeNumber > 0 && curNode.nodeId === tzNodeId;
    const mlvl =
      curNode.nodeNumber === 0
        ? slot.level
        : calcMapMonsterLevelV3({
            nodeNumber: curNode.nodeNumber,
            difficulty: diff,
            worldTier: wt,
            isTerrorZone: isTzHere,
          });

    const isFallen = params.snapshot.domain === 'expert' && slot.frozenByExpertDeath;
    const bagFull = slot.bagUids.length >= slot.bagCapacity;
    const stagingCap = Math.min(slot.stagingCapacity, HIGH_VALUE_STAGING_CAP_V3);
    const stagingFull = slot.stagingUids.length >= stagingCap;

    // Contextual decision priority (`重叠时先展示只读/风险，再展示实际阻塞原因和可执行动作`, §5.3)
    let decisionContext: ExpeditionDecisionContextKindV3 = 'auto_clearing';
    let topPriorityReasonZh: string | null = null;
    if (isFallen) {
      decisionContext = 'expert_fallen_readonly';
      topPriorityReasonZh = '专家先驱已光荣陨落（只读纪念态）';
    } else if (slot.pendingExpertDangerEvent) {
      topPriorityReasonZh = `专家待决危机：${slot.pendingExpertDangerEvent.enemyThreatSummary}`;
      decisionContext = 'boss_gate';
    } else if (bagFull || stagingFull) {
      decisionContext = 'bag_or_staging_full';
      topPriorityReasonZh = stagingFull
        ? `高价值暂存已满 (${slot.stagingUids.length}/${stagingCap})，推进已阻塞`
        : `随身行囊已满 (${slot.bagUids.length}/${slot.bagCapacity})，推进已阻塞`;
    } else if (params.d15JustCleared && curNode.nodeId === 'D15') {
      decisionContext = 'd15_cleared';
      topPriorityReasonZh = 'D15 守关魔神已击败，请确认安全入库晋升或新周目';
    } else if (curNode.nodeNumber === 0) {
      decisionContext = 'D0_camp';
    } else if (params.forkPaused && this.cruiseMode === 'pause_on_fork') {
      decisionContext = 'fork_paused';
      topPriorityReasonZh = '前方岔路驻停，请选择下一区域';
    } else if (curNode.nodeNumber > 0 && curNode.nodeNumber % 3 === 2 && this.cruiseMode === 'pause_on_fork' && slot.atSafeZone) {
      decisionContext = 'waypoint_paused';
      topPriorityReasonZh = '已抵达古路点安全区，可完整入库或继续携包推进';
    } else if (curNode.isActBoss) {
      decisionContext = 'boss_gate';
    } else if (this.cruiseMode === 'manual_hold') {
      decisionContext = 'manual_hold';
      topPriorityReasonZh = '手动驻留刷怪中';
    }

    const actNum = curNode.act > 0 ? curNode.act : 1; // D0 previews Act 1, D3 stays Act 1, D4 switches to Act 2 (`D3 仍属第一幕，进入 D4 才切第二幕`, `14:B08`)
    const diffZh = diff === 'hell' ? (wt > 0 ? `地狱·WT${wt}` : '地狱') : diff === 'nightmare' ? '噩梦' : '普通';

    const canSafeExtract =
      !isFallen &&
      (this.trackMode === 'waypoint' || slot.atSafeZone || curNode.nodeNumber === 0 || (curNode.nodeNumber > 0 && curNode.nodeNumber % 3 === 2));

    // 5–8 fixed 4 skill slots + 9 fifth oskill slot + F dash slot (`14:B04, B05`)
    const kit = getRouteKitV3(slot.primaryMastery, slot.routeBranch);
    const fixedSkillSlots5to8 = (['P', 'Q', 'T', 'U'] as const).map((sk, idx) => {
      const unlocked = compiled.primaryTree.slots[sk].unlocked;
      return {
        keycap: String(5 + idx),
        skillSlot: sk,
        occupied: unlocked,
        shortName: unlocked ? kit.skills[sk].displayName.slice(0, 4) : '',
        fullName: kit.skills[sk].displayName,
        disabledReasonZh: isFallen ? '已陨落只读' : !unlocked ? '未达解锁硬点门槛' : null,
      };
    });

    const tac =
      slot.activeTacticsConfig ??
      buildDefaultTacticsConfigForRouteV3(slot.primaryMastery, slot.routeBranch);
    const slot9State = !tac.mountedFifthOskillActionId
      ? { keycap: '9', state: 'empty' as const, shortName: '空槽', canCast: false, reasonZh: '前往角色栏战术页挂载跨职技能' }
      : compiled.effects.some(e => e.refId === tac.mountedFifthOskillActionId || e.key === 'grant_oskill')
        ? { keycap: '9', state: 'mounted' as const, shortName: '跨职', canCast: !isFallen, reasonZh: null }
        : { keycap: '9', state: 'restricted' as const, shortName: '受限', canCast: false, reasonZh: '跨职技能来源装备未生效' };

    // Single 5-Act D0–D15 route axis (`14:B08, B12`)
    const clearedSet = new Set(slot.clearedNodesByDiff?.[diff] ?? []);
    const axisNodes = MAP_NODES_D0_TO_D15_V3.map(n => ({
      nodeId: n.nodeId,
      depth: n.nodeNumber,
      act: n.act,
      displayName: n.displayName,
      kind: n.nodeNumber === 0 ? ('camp' as const) : n.isActBoss ? ('boss' as const) : n.nodeNumber % 3 === 2 ? ('waypoint' as const) : ('normal' as const),
      visualState:
        n.nodeId === curNode.nodeId
          ? ('current_bright_gold' as const)
          : clearedSet.has(n.nodeId)
            ? ('cleared_dark_gold' as const)
            : ('unreached_hollow_gray' as const),
    }));

    const nextWaypoint =
      MAP_NODES_D0_TO_D15_V3.find(n => n.nodeNumber > curNode.nodeNumber && n.nodeNumber % 3 === 2) ?? null;
    const nextBoss =
      MAP_NODES_D0_TO_D15_V3.find(n => n.nodeNumber > curNode.nodeNumber && n.isActBoss) ?? null;

    const wave = params.waveProgress ?? { currentWave: 0, totalWaves: 5, remainingEnemies: 0, dps: 0 };
    const layerClearPct =
      curNode.nodeNumber === 0 || wave.totalWaves <= 0
        ? 0
        : Math.max(0, Math.min(100, Math.round((wave.currentWave / wave.totalWaves) * 100)));

    const recentBadges = this.recentDropsHistory
      .map(r => this.inspectRecentDropByUid(params.snapshot, params.slotId, r.uid)!)
      .filter(Boolean);

    const activeGlobalPage = params.activeGlobalPage ?? 'battle';
    // Mobile dock rule (`仅在征战页调整固定栏；HUD 可见时隐藏重复血量和快捷按钮，滚动离开后显示紧凑应急条`, `14:B19`)
    const dockEmergencyCompactVisible =
      activeGlobalPage === 'battle' ? !this.mainHudVisibleInViewport : true;

    const offlineReadOnly = readCommittedOfflineReportReadOnlyV3({ snapshot: params.snapshot });
    const analytics = evaluateAttributePerturbationsV3({
      snapshot: params.snapshot,
      slotId: params.slotId,
      registry: params.registry,
      liveLedger: params.liveLedger,
      lastDeathFrame: params.lastDeathFrame,
    });

    const auth = slot.automationAuth ?? createDefaultAutomationAuthV3();

    return {
      envelope: {
        revision: V3_CONTENT_REV_S6,
        loading: false as const,
        reason: topPriorityReasonZh,
        sourceIds: [`domain:${params.snapshot.domain}`, `slot:${params.slotId}`, `rev:${params.snapshot.rev}`],
      },
      compiledDigestSha256: compiled.compiledDigestSha256,
      header: {
        line1: {
          titleZh: curNode.nodeNumber === 0 ? `营地 · ${curNode.displayName}` : `第${actNum}幕 · ${curNode.displayName}`,
          runStatusZh: isFallen
            ? '英灵封存（只读）'
            : this.cruiseMode === 'manual_hold'
              ? '驻留中'
              : topPriorityReasonZh
                ? '驻停待决'
                : '自动征战中',
          topPriorityStopOrRiskReasonZh: topPriorityReasonZh,
        },
        line2: {
          modeLabelZh: this.trackMode === 'waypoint' ? '古路点直传' : `深渊远征 ${curNode.nodeId}/15`,
          difficultyZh: diffZh,
          playersCountLabel: `${this.playersCount}PP`,
          monsterLevel: mlvl,
          isTerrorZone: isTzHere,
          isExpertDomain: params.snapshot.domain === 'expert',
        },
        diagnosticsHiddenInDefaultView: !this.battleSettingsOpen,
      },
      stage: {
        renderTier: this.renderTier,
        canvasVisible: this.renderTier !== 'text',
        zeroBlankCanvasInTextMode: this.renderTier === 'text',
        detailsDrawerExpanded:
          this.renderTier === 'text' ? true : this.graphicDrawerPreferredOpen,
        overlayDps: wave.dps,
        overlayWaveTextZh:
          curNode.nodeNumber === 0 || wave.totalWaves <= 0
            ? '待命'
            : `第 ${wave.currentWave}/${wave.totalWaves} 波 · 残敌 ${wave.remainingEnemies}`,
      },
      fixedHud: {
        level: slot.level,
        maxLife: compiled.maxLife,
        maxMana: compiled.maxMana,
        fixedSkills5to8: fixedSkillSlots5to8,
        fifthSlot9: slot9State,
        dashSlotF: { keycap: 'F', shortName: '滑步', enabled: !isFallen },
        belt1to4: {
          rejuv: slot.beltPotions?.rejuv ?? 2,
          heal: slot.beltPotions?.heal ?? 4,
          mana: slot.beltPotions?.mana ?? 4,
          mercSlot4:
            slot.mercenaryAlive === false
              ? { mode: 'buyback' as const, priceGold: 100 + 20 * slot.level, canAfford: params.snapshot.account.gold >= 100 + 20 * slot.level }
              : { mode: 'feed_potion' as const, priceGold: 0, canAfford: !isFallen },
        },
      },
      recentLootStrip: {
        fixedHeightRow: true as const,
        desktopItems: recentBadges.slice(0, 5),
        mobileLatestItem: recentBadges[0] ?? null,
        mobileOverflowCount: Math.max(0, recentBadges.length - 1),
        emptyPlaceholderZh: recentBadges.length === 0 ? '暂无高价值掉落' : null,
      },
      expeditionPanel: {
        trackMode: this.trackMode,
        cruiseMode: this.cruiseMode,
        autoPathfindOnXpDecay: this.autoPathfindOnXpDecay,
        forkGeneration: this.forkGenerationCounter,
        routeAxis: {
          nodes: axisNodes,
          mobileCurrentAct: actNum,
          mobileActThreeNodes: axisNodes.filter(n => n.act === actNum),
          nextWaypointSummaryZh: nextWaypoint
            ? `下一路点 ${nextWaypoint.nodeId} · 差 ${nextWaypoint.nodeNumber - curNode.nodeNumber} 层`
            : null,
          nextBossSummaryZh: nextBoss
            ? `下一魔神 ${nextBoss.nodeId} · ${nextBoss.displayName}`
            : null,
          hasNonExistentD16: false as const,
          layerClearProgressPct: layerClearPct,
        },
        waypointDirect: {
          visible: this.trackMode === 'waypoint',
          browsingAct: this.waypointBrowsingAct,
          activeFarmingNodeId: curNode.nodeId,
          unlockedActsCount: [3, 6, 9, 12, 15].filter(d => clearedSet.has(`D${d}`)).length,
          landmarksInBrowsedAct: MAP_NODES_D0_TO_D15_V3.filter(n => n.act === this.waypointBrowsingAct).map(n => ({
            nodeId: n.nodeId,
            displayName: n.displayName,
            unlocked: clearedSet.has(`D${n.act * 3}`),
            unlockRequirementZh: `击败当前难度第${n.act}幕魔神（D${n.act * 3}）解锁`,
            isTerrorZone: n.nodeId === tzNodeId,
          })),
          emergencyTpHiddenInWaypointMode: this.trackMode === 'waypoint',
        },
        decisionContext,
        safetyAndExtraction: {
          bagUsed: slot.bagUids.length,
          bagCapacity: slot.bagCapacity,
          stagingUsed: slot.stagingUids.length,
          stagingCapacity: stagingCap,
          safeExtractE: {
            enabled: canSafeExtract,
            labelZh: canSafeExtract ? '安全入库 [E]（100% 存入公共仓并点亮圣杯）' : `安全入库不可用（需抵达路点或营地）`,
          },
          emergencyRetreatT: {
            visible: this.trackMode === 'expedition',
            physicallySeparatedFromSafeExtract: true as const,
            tpScrollsRemaining: slot.beltPotions?.tpScrolls ?? 3,
            enabled: !isFallen && this.trackMode === 'expedition' && (slot.beltPotions?.tpScrolls ?? 3) > 0,
            lossWarningZh:
              slot.stagingUids.length > 0
                ? `将损失 ${slot.stagingUids.length} 件暂存未入库战利品并退回营地 D0`
                : '消耗 1 张回城卷轴退回营地 D0',
          },
        },
      },
      offlineAndAnalyticsDrawer: {
        preOfflineAuthorizationNoticeZh: `离线上限 72 小时全额（超额不结转）；专家危险预警停机优先；当前离线授权：推进=${auth.allowOfflineAdvance ? '允许' : '禁止'}、回退=${auth.allowOfflineFallback ? '允许' : '禁止'}、边界换装=${auth.allowOfflineBoundaryAutoEquip ? '允许' : '默认关闭'}。`,
        offlineReportReadOnly: offlineReadOnly,
        combatAnalyticsAndPerturbation: analytics,
      },
      mobileDockState: {
        activeGlobalPage,
        showRedundantVitalsAndQuickActions: dockEmergencyCompactVisible,
      },
    };
  }
}
