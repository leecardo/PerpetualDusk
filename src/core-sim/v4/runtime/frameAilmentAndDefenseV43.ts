/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Sub-Entity Mitigation, Chill & DoT Ailment Stepping,
 * Hero Avoidance / Defense Reactions (`on_dodge -> on_block -> on_parry`), `2C` Weaken / Agony / FasterTick_U / ArchHexer,
 * `5C` Fortitude / MaxRes, `6C` Fade / MindVeil `+20%` attack frame delay, and Trigger Drain.
 */

import {
  ELEMENT_INDEX_V4,
  type BaseKindV4,
  type CombatEventV4,
  type ElementV4,
  type Vec6,
} from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { applyConvertedSecondaryDamageV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { triggerDirectedKeystoneOnDefenseEventV4 } from '../masteries/secondaryAndKeystone/directedKeystoneRuntime.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  compute4AParryOverflowCounterBonusV44,
  isHeroHardControlImmuneV44,
  resolveEffectiveHeroDodgeChanceV44,
  resolveEffectiveHeroGenericDrV44,
  resolveEffectiveHeroLiveArmorV44,
  resolveEffectiveHeroMaxResCapsV46,
  resolveEffectiveHeroPhysDrV46,
  resolveEffectiveHeroResistancesV44,
  resolveEnemyTacticalVulnV44,
  resolveEnemyTargetResDebuffVecV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import {
  resolveAbyssalDominionFasterTickRatioV46,
  resolveEnemyHexSummaryV46,
} from '../masteries/triMasteryStatusHelpersV46.js';
import { AILMENT_STEP_FRAMES_V4, stepAilmentFiveFramesV4, type AilmentInstanceV4 } from '../math/ailments.js';
import { classifyAilmentOriginV47 } from '../math/dotAndPersistentContractsV47.js';
import { resolveAbsorptionAndLifeChainV4, resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import {
  evaluateSkillPoolsV4,
  isNativeTSlotReplacedByInheritanceV44,
  skillLevelGrowthMultiplierV4,
} from '../progression/skillPools.js';
import { computeDodgeRecoveryFramesV48 } from '../foundation/breakpoints.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import {
  executeFiredTriggerEffectV48,
  hasDodgeDartTargetV48,
  hasParryRiposteSectorTargetV48,
  hasValidCarrierForBaseKindV48,
} from './triggerEffectsV48.js';
import { recordWindowTriggerCombatOutcomeV48 } from './triggerContributionWindowV48.js';
import { recordKernelAbsorptionShieldFactsV492, recordWorldShieldFactV492 } from './shieldVisualFactsV492.js';
import { evaluateTriggerQueueStepV4, orderedTriggersV48, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { recheckGearTargetV48 } from './triggerSpatialAndCarrierV48.js';
import { applyDamageToCompanionV4 } from './unitsAndCorpses.js';

export interface IndependentEffectsV4 {
  localProjSeqV48?: number;
  hits: {
    rootId?: string;
    targetId: string;
    source: 'action' | 'instant' | 'dot' | 'secondary' | 'pulse' | 'companion' | 'projectile' | 'trigger';
    baseKind?: BaseKindV4;
    kernelSustainApplied?: boolean;
    damage: number;
    eventKeyV48?: string;
    ownerRoleV48?: 'hero' | 'mercenary' | 'summon' | 'shadow_clone' | 'persistent_field';
    sourceUnitIdV48?: string;
    sourceCategoryV48?: 'hero_direct' | 'inheritance_proc' | 'native_counter' | 'gear_proc' | 'ally_subentity' | 'dot_natural' | 'burst_cashout' | 'hero_vital';
    triggerIdV48?: string;
    effectIdV48?: string;
    elementV48?: ElementV4;
    isCritV48?: boolean;
    subtypeV48?: string;
    lastKnownPosV48?: { readonly x: number; readonly y: number };
  }[];
  vitalEventsV48?: {
    readonly eventKey: string;
    readonly frame: number;
    readonly rootId: string;
    readonly ownerRole: 'hero';
    readonly outcomeKind: 'effective_heal' | 'mana_restore' | 'shield_grant' | 'life_pay' | 'shield_absorb';
    readonly sourceId: string;
    readonly effectId?: string;
    readonly rawAmount: number;
  }[];
  dotTicksV47?: {
    sourceId?: string;
    triggerId?: string;
    effectId?: string;
    targetId: string;
    sourceCategory: string;
    element: ElementV4;
    damage: number;
  }[];
}

export function computeHardControlFramesWithFhrV43(rawControlFrames: number, globalFhrPct = 0): number {
  const safeRaw = Math.max(0, Math.round(rawControlFrames));
  if (safeRaw <= 0) return 0;
  const effFhr = Math.max(0, globalFhrPct);
  return Math.max(3, Math.ceil(safeRaw / (1 + effFhr / 100)));
}

export function applyHeroHardControlV43(w: SimBattleWorldV4, rawControlFrames: number): number {
  if (isHeroHardControlImmuneV44(w)) return 0;
  const scaled = computeHardControlFramesWithFhrV43(rawControlFrames, w.hero.globalFhrPct ?? 0);
  if (scaled <= 0) return 0;
  const nextEnd = Math.max(w.hero.hardControlEndFrame, w.frame + scaled);
  w.hero.isHardControlled = true;
  w.hero.hardControlEndFrame = nextEnd;
  w.hero.lastFhrScaledControlEndFrame = nextEnd;
  return scaled;
}

export function resolveSubEntityDamageAgainstEnemyV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  rawDamage: number,
  element: ElementV4,
  ownPen: Vec6 | undefined,
  inheritsHeroSunder: boolean,
): number {
  const idx = ELEMENT_INDEX_V4[element];
  const pre: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  pre[idx] = Math.max(0, rawDamage);
  const { plagueVuln, arcaneVuln } = resolveEnemyTacticalVulnV44(w.frame, enemy);
  const arcShock = (enemy.procArcShockEndFrameV48 ?? 0) > w.frame ? (enemy.procArcShockVulnPctV48 ?? 0) : 0;
  const hasTacVuln = plagueVuln > 0 || arcaneVuln > 0 || arcShock > 0;
  return resolveResistancesAndArmorV4({
    preMitByElement: pre,
    attackerLevel: w.build.level,
    sunderAuthorized: inheritsHeroSunder ? w.hero.sunderAuthorized : undefined,
    sourcePenetration: ownPen,
    targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
    target: {
      isMonster: true,
      resistances: enemy.resistances,
      vulnerabilityByElement: hasTacVuln ? [0, plagueVuln, 0, arcShock, plagueVuln, arcaneVuln] : undefined,
      currentShield: 0,
      currentMana: 0,
      currentLife: enemy.life,
    },
  }).totalMitigatedDamage;
}

export function applySecondaryDamageV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  raw: number,
  element: ElementV4,
  pen: Vec6 | undefined = w.hero.sourcePenetration,
): number {
  const lost = Math.min(enemy.life, resolveSubEntityDamageAgainstEnemyV4(w, enemy, raw, element, pen, true));
  enemy.life -= lost;
  return lost;
}

export function accumulateChill(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, coldDamage: number): void {
  if (coldDamage <= 0) return;
  const buildUpPct = w.hero.combatEffects?.chillBuildUpPct ?? 0;
  enemy.chillProgress = (enemy.chillProgress ?? 0) + 20 * (1 + buildUpPct / 100);
  if (enemy.chillProgress >= 100) {
    enemy.chillProgress -= 100;
    enemy.chilledUntil = Math.max(enemy.chilledUntil ?? 0, w.frame + 25);
  }
}

export function drainTriggerQueueV4(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  effects?: IndependentEffectsV4,
): void {
  if (triggerQueue.length === 0) return;
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const ordered = orderedTriggersV48(w.triggers);
  while (triggerQueue.length > 0) {
    const ev = triggerQueue.shift()!;
    for (const trig of ordered) {
      if (trig.hook !== ev.hook && !trig.hooks?.includes(ev.hook)) continue;
      const res = evaluateTriggerQueueStepV4({
        candidateEvent: trig.triggerId.startsWith('hero:') ? recheckGearTargetV48(w, ev, trig.effectId) : ev,
        triggers: [trig], book: w.triggerBook, contribWindowV48: w.triggerContribWindowV48,
        manaFloor: w.hero.manaTacticalFloor, costReductionPct: w.hero.combatEffects?.triggerManaCostReductionPct,
        currentMana: w.hero.mana, usableMaxMana, rngStreams: w.rng, nextEventSeq: () => w.nextEventSeq++,
      });
      w.hero.mana = res.nextMana;
      w.rng = res.nextRng;
      const f = res.fired[0];
      if (!f) continue;
      if (f.ledgerRecord) w.resourceLedger.push(f.ledgerRecord);
      const out = executeFiredTriggerEffectV48(w, f, ev, resolveSubEntityDamageAgainstEnemyV4, effects);
      if (!out.isEquipmentTrigger && out.primaryTargetAfter && f.depth < 2 && ev.originKind !== 'persistent_pulse') {
        triggerQueue.push({
          frame: w.frame, eventSeq: w.nextEventSeq++, rootId: f.rootId,
          hook: 'on_effective_hit', originKind: 'trigger_proc',
          baseKind: ev.baseKind, tags: ev.tags, depth: f.depth, ancestorEffectIds: f.ancestorEffectIds,
          effectiveness: ev.effectiveness, segmentWeight: 1,
          hasValidTarget: out.primaryTargetAfter.life > 0 || w.enemies.some((e) => e.life > 0),
          targetId: out.primaryTargetAfter.id,
        });
      }
    }
  }
}

export function resolveGearDefenseEventV41(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  hook: 'on_block' | 'on_parry' | 'on_shield_broken' | 'on_dodge',
  effects?: IndependentEffectsV4,
  rootIdOverride?: string,
): void {
  const h = w.hero;
  if (hook === 'on_dodge' && (h.combatEffects || resolveEffectiveHeroDodgeChanceV44(w) > 0)) {
    h.dodgeReadyFrame = w.frame + computeDodgeRecoveryFramesV48(h.combatEffects?.dodgeRecoveryPct ?? 0, h.moveSpeedPct ?? 0);
  }
  if (hook === 'on_block' && h.life > 0) h.life = Math.min(h.maxLife, h.life + (h.combatEffects?.onBlockHealFlat ?? 0));
  if (!w.triggers.some((t) => t.hook === hook || Boolean(t.hooks?.includes(hook)))) return;
  const is8B = w.build.primaryMasteryId === '8B';
  const hasMainW = hasValidCarrierForBaseKindV48(w, 'W', 'main');
  const hasBootK = hasValidCarrierForBaseKindV48(w, 'K', 'main');
  const hasShieldB = hasValidCarrierForBaseKindV48(w, 'B');
  const baseKind: BaseKindV4 = hook === 'on_parry'
    ? (is8B ? 'C' : hasMainW ? 'W' : 'S')
    : hook === 'on_dodge'
      ? (is8B ? 'C' : hasMainW ? 'W' : hasBootK ? 'K' : 'S')
      : (hasShieldB ? 'B' : hasMainW ? 'W' : 'S');
  const carrierValid = hook === 'on_parry'
    ? (is8B || hasMainW)
    : hook === 'on_dodge'
      ? (is8B || hasMainW || hasBootK)
      : true;
  const hasValidTarget = hook === 'on_parry'
    ? hasParryRiposteSectorTargetV48(w, enemy)
    : hook === 'on_dodge'
      ? hasDodgeDartTargetV48(w, enemy)
      : (enemy.life > 0 || w.enemies.some((e) => e.life > 0));
  const eventSeq = w.nextEventSeq++;
  drainTriggerQueueV4(w, [{
    frame: w.frame, eventSeq, rootId: rootIdOverride ?? `def:${eventSeq}`, hook, originKind: 'direct_action',
    baseKind, tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1,
    segmentWeight: 1, hasValidTarget, targetId: enemy.id, carrierValidV48: carrierValid,
  }], effects);
}

function rollHeroAvoidanceEventV4(w: SimBattleWorldV4): 'none' | 'on_block' | 'on_parry' | 'on_dodge' {
  const tempParry = (w.hero.tempParryBonusEndFrameV46 ?? 0) > w.frame ? (w.hero.tempParryBonusPctV46 ?? 0) / 100 : 0;
  const hasEquippedShield = !w.equipmentLoadout || w.equipmentLoadout.offHand?.category === 'shield';
  const checks: Array<['on_block' | 'on_parry' | 'on_dodge', number]> = [
    ['on_dodge', resolveEffectiveHeroDodgeChanceV44(w)],
    ['on_block', hasEquippedShield ? Math.min(0.75, Math.max(0, w.hero.shieldBlockChance || 0)) : 0],
    ['on_parry', Math.min(0.50, Math.max(0, (w.hero.weaponParryChance || 0) + tempParry))],
  ];
  for (const [ev, chance] of checks) {
    if (ev === 'on_dodge' && w.frame < (w.hero.dodgeReadyFrame ?? 0)) continue;
    if (chance <= 0) continue;
    const r = rollChanceV4(w.rng, 'triggerAndProc', chance);
    w.rng = r.streams;
    if (r.hit) return ev;
  }
  return 'none';
}

export function resolveDefenseReactionV4(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  event: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken',
  events: CombatEventV4[],
  effects?: IndependentEffectsV4,
): void {
  const rootId = `def_${w.nextRootSeq++}`;
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null,
    kind: event === 'on_shield_broken' ? 'shield_broken' : 'evaded_or_blocked',
    actorId: 'hero', targetId: enemy.id, detail: event,
  });
  resolveGearDefenseEventV41(w, enemy, event, effects, rootId);
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  if (event === 'on_parry' && w.build.primaryMasteryId === '4A' && pools.slotUnlocked.T && !isNativeTSlotReplacedByInheritanceV44(w.build)) {
    const effT = pools.effectiveSlotLevels.T;
    const g = skillLevelGrowthMultiplierV4(effT);
    const overflowBonus = compute4AParryOverflowCounterBonusV44(effT);
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    const physInc = 1 + Math.max(0, w.hero.globalIncByElement?.[0] ?? 0);
    const wepPhys = (w.hero.weaponMainPhys + (w.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.weaponMainLocalEd ?? 0));
    const rawCounter = Math.round(wepPhys * g * (1 + overflowBonus) * uBoost * physInc);
    const dealt = applyConvertedSecondaryDamageV43(w, enemy, rawCounter, 'phys', w.hero.sourcePenetration);
    if ((w.hero.parry4AWindowEndFrame ?? 0) > w.frame && w.hero.parry4ACanExtendOnce && !w.hero.parry4AExtendedOnce) {
      w.hero.parry4AWindowEndFrame = (w.hero.parry4AWindowEndFrame ?? w.frame) + 20;
      w.hero.parry4AExtendedOnce = true;
    }
    events.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'hit_resolved',
      actorId: 'hero', targetId: enemy.id, baseKind: 'W', damageByElement: [dealt, 0, 0, 0, 0, 0], detail: 'blade_parry_counter',
    });
  }
  if (event === 'on_block' && w.build.primaryMasteryId === '5B') {
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
    const secP = evaluateWorldSecondaryPassivesV43(w);
    const shieldPhys = (w.hero.equippedShieldPhys + (w.hero.shieldFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.equippedShieldLocalEd ?? 0));
    const physInc = 1 + Math.max(0, w.hero.globalIncByElement?.[0] ?? 0);
    const counter = applySecondaryDamageV4(
      w,
      enemy,
      Math.round((24 + secP.transmutedThornsBaseFlat + shieldPhys * 0.45 + resolveEffectiveHeroLiveArmorV44(w) * 0.06) * physInc * secP.resonanceThornsMult),
      'phys',
    );
    const heal = w.hero.life > 0 ? Math.min(w.hero.maxLife - w.hero.life, Math.round(counter * 0.1)) : 0;
    if (w.hero.life > 0) w.hero.life += heal;
    events.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'hit_resolved',
      actorId: 'hero', targetId: enemy.id, baseKind: 'B', damageByElement: [counter, 0, 0, 0, 0, 0], detail: `shield_counter_heal:${heal}`,
    });
  }
  triggerDirectedKeystoneOnDefenseEventV4(w, pools, event, enemy, events);
}

function tryRollProxyDefenseKeystoneV43(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  chance: number,
  events: CombatEventV4[],
): void {
  if (w.keystoneConfig?.template !== 'DefenseReaction' || w.frame < w.keystoneState.icdEndFrame) return;
  const r = rollChanceV4(w.rng, 'triggerAndProc', chance);
  w.rng = r.streams;
  if (r.hit) {
    triggerDirectedKeystoneOnDefenseEventV4(w, evaluateSkillPoolsV4(w.build, w.hero.softSkills), 'on_block', enemy, events);
  }
}

function isEnemyDebuffedForEnfeebleV46(frame: number, e: SimEnemyEntityV4, hexCount: number): boolean {
  if (hexCount > 0 || (e.autoHexInhEndFrame ?? 0) > frame) return true;
  if (e.ailments.some((a) => a.remainingFrames > 0)) return true;
  if ((e.shockStacks ?? 0) > 0 || (e.chilledUntil ?? 0) > frame || (e.roarAttackDebuffEndFrame ?? 0) > frame) return true;
  return Boolean(e.sunderedArmor || (e.deathMarkEndFrame ?? 0) > frame || (e.mindVeilConfuseEndFrame ?? 0) > frame);
}

export function consumeHeroTimedShieldTrackersV48(
  w: SimBattleWorldV4 | undefined,
  absorbed: number,
  remainingShieldAfter?: number,
): void {
  if (!w || !(absorbed > 0)) return;
  recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'absorb', layer: 'numeric', amount: absorbed });
  if (remainingShieldAfter !== undefined && remainingShieldAfter <= 0) {
    recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'break', layer: 'numeric' });
  }
  let rem = absorbed;
  if (rem > 0 && (w.hero.tacticalShieldBonus ?? 0) > 0) {
    const usedTac = Math.min(rem, w.hero.tacticalShieldBonus!);
    w.hero.tacticalShieldBonus = Math.max(0, w.hero.tacticalShieldBonus! - usedTac);
    rem -= usedTac;
  }
  if (rem > 0 && (w.hero.frostShieldAmountV48 ?? 0) > 0) {
    const usedFrost = Math.min(rem, w.hero.frostShieldAmountV48!);
    w.hero.frostShieldAmountV48 = Math.max(0, w.hero.frostShieldAmountV48! - usedFrost);
    rem -= usedFrost;
    if (usedFrost > 0 && w.hero.frostShieldSourceTriggerIdV48 && w.triggerContribWindowV48) {
      recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, w.hero.frostShieldSourceTriggerIdV48, 'uniq_c1_shield_frost', { shieldAbsorbed: usedFrost });
    }
  }
  if (rem > 0 && (w.hero.hymnHeroShieldBonusV46 ?? 0) > 0) {
    w.hero.hymnHeroShieldBonusV46 = Math.max(0, w.hero.hymnHeroShieldBonusV46! - Math.min(rem, w.hero.hymnHeroShieldBonusV46!));
  }
}

export function stepEnemyPressureAttacksV4(w: SimBattleWorldV4, events: CombatEventV4[]): void {
  for (const enemy of w.enemies) {
    if (enemy.life <= 0 || !enemy.attackDamage || !enemy.attackIntervalFrames) continue;
    const due = enemy.nextAttackFrame ?? enemy.attackIntervalFrames;
    if (w.frame < due) continue;
    const chillSlow = (enemy.chilledUntil ?? 0) > w.frame ? 0.25 : 0;
    const leapSlow = (enemy.leapSlowEndFrame ?? 0) > w.frame ? (enemy.leapSlowPct ?? 0) : 0;
    const confuseSlow = (enemy.mindVeilConfuseEndFrame ?? 0) > w.frame ? 0.20 : 0;
    enemy.nextAttackFrame = w.frame + Math.ceil(enemy.attackIntervalFrames * (1 + chillSlow + leapSlow + confuseSlow));

    const roarDebuff = (enemy.roarAttackDebuffEndFrame ?? 0) > w.frame ? (enemy.roarAttackDebuffRatio ?? 0) : 0;
    const hex = resolveEnemyHexSummaryV46(w.frame, enemy);
    const enfeebleRed = (w.hero.debuffedEnemyDmgRedRatioV46 ?? 0) > 0 && isEnemyDebuffedForEnfeebleV46(w.frame, enemy, hex.count)
      ? Math.min(0.35, w.hero.debuffedEnemyDmgRedRatioV46!)
      : 0;
    const effEnemyAtk = Math.max(1, enemy.attackDamage * (1 - roarDebuff) * (1 - hex.atkRed) * (1 - enfeebleRed));

    const frontGuard = w.companions.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_guard' || u.role === 'golem' || u.role === 'bear'));
    if (frontGuard) {
      const outcome = applyDamageToCompanionV4(frontGuard, effEnemyAtk, w.frame);
      if (outcome === 'undead_passive_death') w.companions = w.companions.filter((u) => u.uid !== frontGuard.uid);
      tryRollProxyDefenseKeystoneV43(w, enemy, 0.35, events);
      continue;
    }

    const avoided = rollHeroAvoidanceEventV4(w);
    if (avoided !== 'none') {
      resolveDefenseReactionV4(w, enemy, avoided, events);
      continue;
    }

    const prevShield = w.hero.shield;
    const tacGenericDr = resolveEffectiveHeroGenericDrV44(w);
    const effPhysDr = resolveEffectiveHeroPhysDrV46(w);
    const hasTempArmorBuff = (w.hero.leap4CArmorAndImmuneEndFrame ?? 0) > w.frame || (w.hero.bastion5BArmorEndFrame ?? 0) > w.frame;
    const useDefenseMit = Boolean(w.hero.v41DefenseWired || hasTempArmorBuff || tacGenericDr > 0 || effPhysDr > 0);
    const effArmor = (w.hero.v41DefenseWired || hasTempArmorBuff) ? resolveEffectiveHeroLiveArmorV44(w) : 0;
    const heroTarget = {
      isMonster: false,
      resistances: resolveEffectiveHeroResistancesV44(w),
      playerMaxResCaps: resolveEffectiveHeroMaxResCapsV46(w),
      armor: effArmor,
      physDr: effPhysDr,
      genericDr: tacGenericDr,
      vulnerabilityByElement: [w.hero.physVuln ?? 0, 0, 0, 0, 0, 0] as Vec6,
      currentShield: w.hero.shield,
      currentMana: w.hero.mana,
      manaTacticalFloor: w.hero.manaTacticalFloor,
      manaShieldGrants: w.hero.manaShieldRatio > 0 ? [{ absorbRatio: w.hero.manaShieldRatio }] : [],
      manaShieldDamagePerMana: 2.0,
      currentLife: Math.max(2, w.hero.life),
    };
    const mit = useDefenseMit
      ? resolveResistancesAndArmorV4({ preMitByElement: [effEnemyAtk, 0, 0, 0, 0, 0], attackerLevel: w.build.level, target: heroTarget })
      : { postResByElement: [effEnemyAtk, 0, 0, 0, 0, 0] as Vec6, totalMitigatedDamage: effEnemyAtk };
    const absorb = resolveAbsorptionAndLifeChainV4({
      frame: w.frame, eventSeq: w.nextEventSeq++,
      postResByElement: mit.postResByElement, totalMitigatedDamage: mit.totalMitigatedDamage,
      target: heroTarget,
    });
    consumeHeroTimedShieldTrackersV48(w, Math.max(0, prevShield - absorb.nextShield));
    recordKernelAbsorptionShieldFactsV492(w, prevShield, heroTarget.currentMana, absorb);
    w.hero.shield = absorb.nextShield;
    w.hero.mana = absorb.nextMana;
    if (absorb.manaShieldLedgerRecord) w.resourceLedger.push(absorb.manaShieldLedgerRecord);
    w.hero.life = Math.max(1, w.hero.life - Math.min(w.hero.life - 1, absorb.actualLifeLost));
    if (prevShield > 0 && w.hero.shield <= 0) {
      resolveDefenseReactionV4(w, enemy, 'on_shield_broken', events);
    } else if ((w.hero.shieldBlockChance || 0) < 0.25 && (w.hero.shield > 0 || effArmor > 0 || effPhysDr > 0 || w.hero.manaShieldRatio > 0)) {
      tryRollProxyDefenseKeystoneV43(w, enemy, 0.40, events);
    }
  }
}

export function advanceAilmentTickProgressV47(
  frame: number, progress: number | undefined, element: ElementV4, poisonFasterTickPct: number, fasterU: number,
): number {
  const faster = element === 'poison' ? poisonFasterTickPct : 0;
  return (progress ?? (frame - 1) % AILMENT_STEP_FRAMES_V4) + 1 + faster / 100 + fasterU;
}

export function stepEnemyAilmentsV4(w: SimBattleWorldV4, effects?: IndependentEffectsV4): void {
  const gear = w.hero.combatEffects;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const is2CAwk = w.build.primaryMasteryId === '2C' && pools.awakeningUnlocked;
  for (const enemy of w.enemies) {
    if (enemy.life <= 0 || !enemy.ailments.length) continue;
    const next: AilmentInstanceV4[] = [];
    const before = enemy.life;
    const hex = resolveEnemyHexSummaryV46(w.frame, enemy);
    const fasterU = resolveAbyssalDominionFasterTickRatioV46(w, pools, enemy);
    const agonyAndAwkMult = (1 + hex.dotVuln) * (is2CAwk && hex.count > 0 ? 1 + 0.08 * hex.count : 1);
    for (const ail of enemy.ailments) {
      let progress = advanceAilmentTickProgressV47(w.frame, ail.tickProgress, ail.element, gear?.poisonFasterTickPct ?? 0, fasterU);
      let current: AilmentInstanceV4 | null = ail;
      while (current && progress >= AILMENT_STEP_FRAMES_V4) {
        const step = stepAilmentFiveFramesV4(current);
        const elemIdx = ELEMENT_INDEX_V4[current.element];
        const elemDotMult = 1 + Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0) * 0.60;
        const perCurseMag = hex.count * Math.max(0, w.hero.v46Stats?.hexPerCurseAilmentIncPct ?? 0);
        const magMult = 1 + (gear?.ailmentMagnitudePct ?? 0) / 100 + perCurseMag;
        const septicMult = (enemy.septicDualAilmentEndFrame ?? 0) > w.frame ? 1.22 : 1;
        const gearDualMult = (enemy.gearDualDotAmpEndFrame ?? 0) > w.frame ? 1.18 : 1;
        const lifeBeforeTick = enemy.life;
        applySecondaryDamageV4(
          w,
          enemy,
          step.tickDamage * magMult * elemDotMult * septicMult * gearDualMult * agonyAndAwkMult,
          current.element,
          w.hero.sourcePenetration,
        );
        const tickDmg = lifeBeforeTick - enemy.life;
        if (tickDmg > 0 && current.triggerId && current.effectId) {
          recordWindowTriggerCombatOutcomeV48(w.triggerContribWindowV48, w.frame, current.triggerId, current.effectId, { postMitDamage: tickDmg });
        }
        if (tickDmg > 0) {
          effects?.dotTicksV47?.push({
            sourceId: current.instanceId,
            triggerId: current.triggerId,
            effectId: current.effectId,
            targetId: enemy.id,
            sourceCategory: classifyAilmentOriginV47(current),
            element: current.element,
            damage: tickDmg,
          });
        }
        current = step.nextInstance;
        progress -= AILMENT_STEP_FRAMES_V4;
      }
      if (current) next.push({ ...current, tickProgress: progress });
    }
    enemy.ailments = next;
    if (enemy.life < before) effects?.hits.push({ targetId: enemy.id, source: 'dot', damage: before - enemy.life });
  }
}
