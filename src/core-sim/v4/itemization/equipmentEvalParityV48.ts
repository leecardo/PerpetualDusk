/**
 * PerpetualDusk V4.8 · M03 Zero-DOM Single-Source Equipment Evaluation Parity & Comparison Explanations
 * (`src/core-sim/v4/itemization/equipmentEvalParityV48.ts` · Spec §4.2 / BUG-05 / M02_CONTRACTS.md §2.2)
 */

import {
  ELEMENT_INDEX_V4,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type PrimarySlotIdV4,
  type SkillSlotSpecV4,
  type Vec6,
} from '../contracts/index.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../compiler/transmutationDag.js';
import { computeAttackFramesV4, computeCastFramesV4, computeDeployFramesV4 } from '../foundation/breakpoints.js';
import { computeHighLevelPeakFactorV48 } from '../foundation/v48BalanceSwitches.js';
import type { ActorSourceContextV4 } from '../math/actionBases.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import type { EvaluatedSecondaryPassiveBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import { ALL_AFFIX_FAMILIES_V41 } from './affixesMasteryAndConvV41.js';
import { computeAntiDotAndMasteryDefenseMultV46 } from './equipmentEvalV46Helpers.js';
import type { V41SessionState } from './intentPlannerV41.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { extractCarrierLocalSpeedsV43 } from './loadoutCapsAndCarriersV43.js';

export type ComparisonReasonCodeV48 =
  | 'offhand_ignored_by_mainhand_skill'
  | 'shadow_clone_ignores_summon_stats'
  | 'shadow_clone_locked_u'
  | 'cross_slot_displaced'
  | 'set_3_to_2_downgrade'
  | 'chain_requirement_disabled'
  | 'sub_breakpoint_zero_frame_delta'
  | 'trigger_unpayable_mana_floor'
  | 'sunder_relic_only_contract_note';

export interface ComparisonReasonV48 {
  readonly code: ComparisonReasonCodeV48;
  readonly messageZh: string;
}

export interface EvalLoadoutOptionsV48 {
  readonly currentManaOverride?: number;
  readonly shadowCloneCountOverride?: number;
  readonly manaTacticalFloorOverride?: number;
  readonly targetResOverride?: Vec6;
  readonly includeImmuneEncounterSlice?: boolean;
}

export function resolveSnapshotManaTacticalFloorV48(
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41,
  override?: number,
): number {
  if (override !== undefined) return Math.max(0, override);
  const hasInhMs = build.secondary.kind !== 'none' && build.secondary.inheritanceChoiceId === '1a_inh_mana_shield';
  const skillFloor = hasInhMs ? 10 : 0;
  return Math.max(skillFloor, Math.round((snap.maxMana * snap.combatEffects.manaTacticalFloorPct) / 100));
}

export function doesHeroAffixCatalogContainSunderV48(): boolean {
  return ALL_AFFIX_FAMILIES_V41.some((f) => Boolean(f.buildPayload(f.tierRanges[0][0]).sunderElement));
}

export function doesBuildHaveRealSummonsV48(
  build: CharacterBuildSpecV4,
  pools: EvaluatedSkillPoolsV4,
): boolean {
  const mId = build.primaryMasteryId;
  if (mId === '2A' || mId === '8C') return true;
  if (build.secondary.kind !== 'dual_class' || pools.inheritanceMilestoneTier < 1) return false;
  return build.secondary.inheritanceChoiceId === '2a_inh_undead' || build.secondary.secondaryMasteryId === '8C';
}

export function isAlternatingDualWieldSlotV48(
  mId: string,
  slot: PrimarySlotIdV4,
  kind: BaseKindV4,
  hasDualW: boolean,
  isInheritedT: boolean,
): boolean {
  if (isInheritedT || kind !== 'W' || !hasDualW) return false;
  if (mId === '4A') return slot === 'P' || slot === 'Q';
  if (mId === '6B' || mId === '6C') return slot === 'P';
  if (mId === '7A' || mId === '7B') return slot === 'P' || slot === 'Q';
  return false;
}

export function isDualClawOrDaggerSnapshotV48(snap: CompiledLoadoutSnapshotV41): boolean {
  const main = snap.mainHandCarrier, off = snap.offHandCarrier;
  return main?.actionBaseKind === 'W' && off?.actionBaseKind === 'W'
    && (main.category === 'claw' || main.category === 'dagger') && main.category === off.category;
}

export function resolveSlotHandFramesV48(params: {
  readonly build: CharacterBuildSpecV4;
  readonly snap: CompiledLoadoutSnapshotV41;
  readonly skill: SkillSlotSpecV4;
  readonly slot: PrimarySlotIdV4;
  readonly kind: BaseKindV4;
  readonly activeHand: 'main' | 'off';
  readonly totalFcr: number;
  readonly totalIas: number;
  readonly totalDeploy: number;
  readonly dualClawOrDagger: boolean;
}): number {
  const { build, snap, skill, slot, kind, activeHand, totalFcr, totalIas, totalDeploy, dualClawOrDagger } = params;
  const sp = extractCarrierLocalSpeedsV43(snap.mainHandCarrier, snap.offHandCarrier, snap.bootCarrier);
  const handIas = kind === 'W'
    ? totalIas + (activeHand === 'off' ? sp.offHandLocalIasPct : sp.mainHandLocalIasPct)
    : kind === 'B'
      ? totalIas + sp.shieldLocalIasPct
      : kind === 'K'
        ? totalIas + sp.bootLocalIasPct
        : totalIas;

  if (skill.skillId === '6c_venom_lacerate') {
    return Math.max(4, computeAttackFramesV4(9, handIas) - (dualClawOrDagger ? 1 : 0));
  }
  if (build.primaryMasteryId === '4A' && slot === 'Q') {
    const isProcR = build.branchChoice === 'R';
    return Math.max((isProcR ? 4 : 2) + 1, computeAttackFramesV4(isProcR ? 14 : 10, handIas));
  }
  if (build.primaryMasteryId === '8B' && slot === 'Q' && build.branchChoice !== 'R') {
    return Math.max(6, computeAttackFramesV4(15, totalIas));
  }
  if (skill.timeDomain === 'construct_deploy') return computeDeployFramesV4(skill.baseFrames, totalDeploy);
  if (kind === 'S' || skill.timeDomain === 'cast_fcr') return computeCastFramesV4(skill.baseFrames, totalFcr);
  return computeAttackFramesV4(skill.baseFrames, handIas);
}

export function compute8BBearBranchAdjustV48(
  build: CharacterBuildSpecV4,
  pools: EvaluatedSkillPoolsV4,
  effLiveArmor: number,
  physGlobalInc: number,
): { readonly routeScale: number; readonly extraQuakePreMitPhys: number } {
  const bearArmorScale = computeBoundedLiveArmorHitBonusV4(effLiveArmor, 0.16, 150) / 180;
  const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
  const quakeRaw = (20 + build.level * 1.85 + pools.effectiveSlotLevels.Q * 3.2 +
    computeBoundedLiveArmorHitBonusV4(effLiveArmor, 0.14, 120)) *
    (1 + Math.max(0, physGlobalInc)) * uBoost * pools.pqCrossSynergyMult.Q * computeHighLevelPeakFactorV48(build.level, 0.22);
  return { routeScale: 1.58 + bearArmorScale, extraQuakePreMitPhys: quakeRaw };
}

export function mitigatePreMitWithImmuneSliceV48(
  preMitByElement: Vec6,
  attackerLevel: number,
  sunderAuthorized: readonly boolean[],
  sourcePenetration: Vec6,
  standardRes: Vec6,
  includeImmuneSlice: boolean,
): number {
  const std = resolveResistancesAndArmorV4({
    preMitByElement, attackerLevel, sunderAuthorized, sourcePenetration,
    target: { isMonster: true, resistances: standardRes, currentLife: 1e12, currentMana: 0, currentShield: 0 },
  }).totalMitigatedDamage;
  if (!includeImmuneSlice) return std;
  const imm = resolveResistancesAndArmorV4({
    preMitByElement, attackerLevel, sunderAuthorized, sourcePenetration,
    target: { isMonster: true, resistances: [105, 105, 105, 105, 105, 105], currentLife: 1e12, currentMana: 0, currentShield: 0 },
  }).totalMitigatedDamage;
  return 0.85 * std + 0.15 * imm;
}

function actorCarrierBaseSum(actor: ActorSourceContextV4, snap: CompiledLoadoutSnapshotV41): number {
  if (actor.mainHand) {
    const p = actor.mainHand.basePhys * (1 + Math.max(0, actor.mainHand.localEd ?? 0));
    return p + (actor.mainHand.localFlat ?? [0, 0, 0, 0, 0, 0]).reduce((s, x) => s + Math.max(0, x), 0);
  }
  const spellBase = 24 + 4.5 * Math.max(0, actor.level - 1);
  return spellBase + snap.spellAddedFlat.reduce((s, x) => s + Math.max(0, x), 0);
}

export function evaluateExpectedTriggerDpsV48(params: {
  readonly build: CharacterBuildSpecV4;
  readonly snap: CompiledLoadoutSnapshotV41;
  readonly actor: ActorSourceContextV4;
  readonly effIncByElement: Vec6;
  readonly effPen: Vec6;
  readonly standardRes: Vec6;
  readonly includeImmuneSlice: boolean;
  readonly hitRatePerSec: number;
  readonly availMana: number;
  readonly manaTacticalFloor: number;
}): { readonly triggerDps: number; readonly unpayableTriggerIds: readonly string[] } {
  const { build, snap, actor, effIncByElement, effPen, standardRes, includeImmuneSlice, hitRatePerSec, availMana, manaTacticalFloor } = params;
  if (snap.equipmentTriggers.length === 0) return { triggerDps: 0, unpayableTriggerIds: [] };
  const mainBase = actorCarrierBaseSum(actor, snap);
  const hasW = snap.mainHandCarrier?.actionBaseKind === 'W';
  const hasB = snap.offHandCarrier?.actionBaseKind === 'B';
  const hasK = Boolean(snap.bootCarrier);
  const hasC = build.primaryMasteryId === '8B';
  const bodyPhys = (actor.clawBody?.bodyBaseOverride ?? 0) + Math.max(0, snap.clawBodyFlat[0]);
  const bodyBase = snap.clawBodyFlat.slice(1).reduce((sum, x) => sum + Math.max(0, x), bodyPhys);
  const unpayable: string[] = [];
  let triggerDps = 0;

  for (const trig of snap.equipmentTriggers) {
    const cost = trig.independentManaCost * Math.max(0, 1 - snap.combatEffects.triggerManaCostReductionPct / 100);
    if (cost > 0 && availMana - cost < manaTacticalFloor) {
      unpayable.push(trig.triggerId);
      continue;
    }
    // Native 8B hits, parries and dodges use C even when a W claw occupies the main hand.
    const usesBody = hasC && (trig.hook === 'on_effective_hit' || trig.hook === 'on_parry' || trig.hook === 'on_dodge');
    if (trig.allowedBases.length > 0) {
      const ok = usesBody ? trig.allowedBases.includes('C') : trig.allowedBases.some((b) =>
        b === 'S' || (b === 'W' && hasW) || (b === 'B' && hasB) || (b === 'K' && hasK) || (b === 'C' && hasC),
      );
      if (!ok) continue;
    }
    const B = usesBody ? (trig.hook === 'on_parry' ? bodyPhys : bodyBase) : mainBase;
    const eid = trig.effectId ?? (trig.triggerId.split(':').at(-1) || 'generic_proc');
    const D = Math.max(0, trig.damageScalar);
    let elem: ElementV4 = trig.element;
    let k = 0.85;
    let addTerm = 0;
    let targetMult = 1.0;
    let eventRate = Math.max(0.4, hitRatePerSec);

    if (eid === 'proc_arc_bolt') { elem = 'light'; addTerm = 0.35 * B; targetMult = 1.80; }
    else if (eid === 'proc_frost_nova') { elem = 'cold'; addTerm = 0.40 * B; targetMult = 2.0; eventRate *= 0.35; }
    else if (eid === 'proc_holy_pulse') { const bc = snap.offHandCarrier?.blockChance ?? 0; elem = 'magic'; addTerm = 0.25 * Math.pow(Math.min(50000, Math.max(0, snap.liveArmor)), 0.65); targetMult = 1.8; eventRate = bc > 0 ? Math.max(0.15, bc * 1.4) : 0; }
    else if (eid === 'rw_thunder_sky_arc') { elem = 'light'; k = 0.90; addTerm = 0.50 * B; targetMult = 2.40; }
    else if (eid === 'uniq_c1_shield_frost') { elem = 'cold'; addTerm = 0.30 * Math.min(20000, Math.max(0, snap.maxMana)); targetMult = 2.5; eventRate = 0.35; }
    else if (eid === 'proc_parry_riposte') { elem = 'phys'; addTerm = 0.65 * Math.min(1200, B); targetMult = 1.5; eventRate = (snap.weaponParryChance > 0 || usesBody || build.primaryMasteryId === '4A') ? Math.max(0.12, snap.weaponParryChance * 1.4) : 0; }
    else if (eid === 'proc_dodge_shadow_dart') { elem = 'poison'; addTerm = 0.45 * B; targetMult = 1.4; eventRate = (snap.dodgeChance > 0 || usesBody) ? Math.max(0.12, snap.dodgeChance * 1.4) : 0; }
    else if (eid === 'proc_kill_soul_feast') { elem = 'magic'; k = 0.80; addTerm = 160; targetMult = 1.6; eventRate = 0.35; }
    else if (eid === 'proc_catalysis_spore_bloom') {
      elem = effIncByElement[0] > effIncByElement[4] ? 'phys' : 'poison';
      targetMult = 1.8;
      eventRate = (build.primaryMasteryId === '2B' || build.primaryMasteryId === '4B' || build.primaryMasteryId === '6C') ? 0.8 : 0.1;
    }

    const inc = Math.max(0, effIncByElement[ELEMENT_INDEX_V4[elem]] ?? 0);
    const preRaw = (D + addTerm) * (1 + k * inc) * targetMult;
    const preVec: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    preVec[ELEMENT_INDEX_V4[elem]] = preRaw;
    const mit = mitigatePreMitWithImmuneSliceV48(preVec, build.level, snap.sunderAuthorizedMask, effPen, standardRes, includeImmuneSlice);
    const icdSec = Math.max(trig.personalIcdFrames, trig.groupIcdFrames ?? 0) / 25;
    const rawFreq = eventRate * Math.min(1, Math.max(0, trig.baseChance));
    const effFreq = rawFreq > 0 ? 1 / (1 / rawFreq + icdSec) : 0;
    triggerDps += mit * effFreq;
  }
  return { triggerDps, unpayableTriggerIds: unpayable };
}

export function explainEquipmentComparisonV48(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly afterSnap: CompiledLoadoutSnapshotV41;
  readonly targetSlot: HeroEquipSlotV41;
  readonly displacedExtraSlot: HeroEquipSlotV41 | null;
  readonly unpayableTriggerIds: readonly string[];
  readonly frameChanged: boolean;
  readonly speedStatChanged: boolean;
}): readonly ComparisonReasonV48[] {
  const { session, beforeSnap, afterSnap, targetSlot, displacedExtraSlot, unpayableTriggerIds, frameChanged, speedStatChanged } = params;
  const reasons: ComparisonReasonV48[] = [];
  const mId = session.build.primaryMasteryId;
  const pools = evaluateSkillPoolsV4(session.build, afterSnap.softSkills);

  if (displacedExtraSlot) {
    reasons.push({ code: 'cross_slot_displaced', messageZh: `跨槽占用：穿戴至 ${targetSlot} 将自动卸下 ${displacedExtraSlot}` });
  }
  for (const [setId, prevCnt] of Object.entries(beforeSnap.activeSetCounts)) {
    if (prevCnt >= 3 && (afterSnap.activeSetCounts[setId] ?? 0) === 2) {
      reasons.push({ code: 'set_3_to_2_downgrade', messageZh: `套装退档：${setId} 由 3 件退为 2 件，失去 3 件核心奖励` });
    }
  }
  if (afterSnap.heroWear.disabledSlots.some((s) => !beforeSnap.heroWear.disabledSlots.includes(s))) {
    reasons.push({ code: 'chain_requirement_disabled', messageZh: '属性需求连锁失活：卸下属性词缀导致关联已穿戴装备失效' });
  }
  if (targetSlot === 'offHand' && afterSnap.offHandCarrier?.actionBaseKind === 'W' && (mId === '6C' || !['4A', '6B', '7A', '7B'].includes(mId))) {
    reasons.push({ code: 'offhand_ignored_by_mainhand_skill', messageZh: mId === '6C'
      ? '6C 双持爪/匕首：影毒裂刃(P)加快 -1F 且主副交替出击；幽影突袭(Q)按主手攻速计帧并追加第 2 段 65% 副手伤害与暴击（分身同步双段复刻）' : '当前主手技能不读取副手局部伤害/攻速' });
  }
  if (mId === '6C') {
    if (afterSnap.summonDamageInc > beforeSnap.summonDamageInc || afterSnap.summonIasPct > beforeSnap.summonIasPct || afterSnap.summonLifeInc > beforeSnap.summonLifeInc) {
      reasons.push({ code: 'shadow_clone_ignores_summon_stats', messageZh: '6C 暗影分身仅复刻本体税前直伤，不继承召唤伤害/攻速/生命加成' });
    }
    if (!pools.slotUnlocked.U && afterSnap.v46Stats.shadowCloneDamageInc > beforeSnap.v46Stats.shadowCloneDamageInc) {
      reasons.push({ code: 'shadow_clone_locked_u', messageZh: '6C.U 尚未解锁（当前有效分身数 0），分身增伤词缀当前收益为 0' });
    }
  }
  if (speedStatChanged && !frameChanged) {
    reasons.push({ code: 'sub_breakpoint_zero_frame_delta', messageZh: '攻速/施法未跨整数帧断点（帧差 0F），实际动作周期保持不变' });
  }
  if (unpayableTriggerIds.length > 0) {
    reasons.push({ code: 'trigger_unpayable_mana_floor', messageZh: '独立耗蓝触发器受战术魔力底线限制当前不可支付（Gate 9 拒付）' });
  }
  reasons.push({ code: 'sunder_relic_only_contract_note', messageZh: '正式目录英雄 10 槽词缀不含 sunderElement，元素破免仅由圣物匣契石提供' });
  return Object.freeze(reasons);
}

export function combatEffectSkillRateV48(
  build: CharacterBuildSpecV4,
  skill: { readonly components: readonly { readonly tags: readonly string[]; readonly nativeElement: string }[] },
  snap: CompiledLoadoutSnapshotV41,
  extraProjSpeedPct = 0,
  extraAilMagPct = 0,
): number {
  const fx = snap.combatEffects;
  const mId = build.primaryMasteryId;
  const hasProj = skill.components.some((c) => c.tags.includes('projectile')) || mId === '7A' || mId === '7B';
  const hasPoison = skill.components.some((c) => c.nativeElement === 'poison') || mId === '2B' || mId === '2C' || mId === '6A' || mId === '6C';
  const hasAil = hasPoison || skill.components.some((c) => c.nativeElement === 'fire') || mId === '4A' || mId === '4B' || mId === '1B';
  const dualAilBonus = (mId === '2B' || mId === '2C' || mId === '6C' || mId === '1B') ? fx.dualAilmentReactionPct * 0.002 : 0;
  return (hasProj ? (fx.projectileSpeedPct + extraProjSpeedPct) * 0.002 : 0)
    + (hasAil ? (fx.ailmentMagnitudePct + extraAilMagPct) * 0.0025 : 0)
    + (hasPoison ? fx.poisonFasterTickPct * 0.0025 : 0) + dualAilBonus;
}

export function measureLoadoutEffectiveLifeV48(
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  damagePerSecond: number,
  hasRealSummons: boolean,
): number {
  const penalty = session.difficulty === 'torment' ? 120 : session.difficulty === 'hell' ? 100 : session.difficulty === 'nightmare' ? 40 : 0;
  const incoming: Vec6 = [40, 14, 14, 14, 14, 4];
  const maxLife = Math.round(snap.maxLife * (1 + passives.resonanceMaxLifePct));
  const armor = Math.round(snap.liveArmor * (1 + passives.resonanceArmorPct));
  const dodge = Math.min(0.6, snap.dodgeChance + passives.resonanceDodgeBonus);
  const parry = Math.min(0.5, snap.weaponParryChance + passives.resonanceParryBonus);
  const block = snap.offHandCarrier?.actionBaseKind === 'B'
    ? Math.min(0.75, snap.offHandCarrier.blockChance + passives.resonanceBlockBonus) : 0;
  const fadePhysBonus = session.build.primaryMasteryId === '6C' ? Math.min(0.16, (dodge + parry) * 0.18) * 0.75 : 0;
  const physDr = Math.min(0.50, snap.physDrPct + passives.pressureMitigationBonus + fadePhysBonus);
  const r4 = passives.transmutedFourElemRes;
  const mitigated = resolveResistancesAndArmorV4({
    preMitByElement: incoming,
    attackerLevel: session.build.level,
    target: {
      isMonster: false,
      resistances: [
        snap.uncappedResistances[0], snap.uncappedResistances[1] + r4 - penalty,
        snap.uncappedResistances[2] + r4 - penalty, snap.uncappedResistances[3] + r4 - penalty,
        snap.uncappedResistances[4] + r4 - penalty, snap.uncappedResistances[5] - penalty,
      ],
      playerMaxResCaps: snap.maxResCaps, armor, physDr,
      currentLife: maxLife, currentMana: snap.maxMana, currentShield: passives.resonanceShieldBonus,
    },
  }).totalMitigatedDamage;
  const mId = session.build.primaryMasteryId;
  const effDodge = dodge <= 0.30 ? dodge : 0.30 + (dodge - 0.30) * (0.55 + Math.min(0.25, snap.combatEffects.dodgeRecoveryPct * 0.004));
  const avoidance = (1 - effDodge) * (1 - parry) * (1 - block);
  const canPhysSustain = ['4A', '4B', '4C', '5B', '6B', '6C', '7A', '7B', '8A', '8B'].includes(mId);
  const sustainPool = ((canPhysSustain ? snap.lifeOnHit : 0) + passives.resonanceLifeOnHitFlat) * 3.2
    + damagePerSecond * (((canPhysSustain ? snap.lifeLeechPct : 0) / 100) * 0.12 + passives.resonanceLeechRateBonus * 0.35)
    + (hasRealSummons ? maxLife * (snap.summonLifeInc + passives.unitLifeSurvivalBonus / 100) * 0.2 : 0)
    + snap.combatEffects.onBlockHealFlat * block * 3.5;
  const fhrFactor = 1 + Math.min(0.25, snap.globalFhrPct * 0.004) + Math.min(0.10, snap.combatEffects.dodgeRecoveryPct * 0.002 * dodge);
  const msRatio = Math.min(0.75, snap.manaShieldRatio + passives.resonanceManaShieldBonus);
  const unresvMana = snap.maxMana * (['5C', '2A', '8C'].includes(mId) ? Math.min(0.92, 0.58 + snap.manaReservationEfficiency * 0.35) : 0.88);
  const pool = maxLife + passives.resonanceShieldBonus + Math.min(maxLife * msRatio, unresvMana)
    + (snap.lifeRegenPerSec + passives.resonanceLifeRegenFlat) * 5 + sustainPool;
  const antiDotMult = computeAntiDotAndMasteryDefenseMultV46(session, snap, passives, dodge, parry, block);
  return pool * fhrFactor * antiDotMult * 100 / Math.max(1, mitigated * avoidance);
}

export type { EquipmentInstanceV41 };
