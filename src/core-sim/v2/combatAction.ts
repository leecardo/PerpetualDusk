import { resolveFourBucketSkillHitV2 } from './damageEngine';
import { CombatProfileInputV2, evaluateFullBuildCombatProfileV2 } from './masteryRegistry';
import { evaluateFifthSlotGambitTickV2, FifthSlotGambitRuntimeStateV2 } from './oskillEngine';

/** Advance one completed action against the selected target. The caller owns target HP. */
export function advanceCombatActionV2(
  input: CombatProfileInputV2 & { state: FifthSlotGambitRuntimeStateV2 },
  rng: () => number = Math.random
) {
  const { state } = input;
  const start = state.currentTick;
  state.aliveEnemyCount = input.packTargetCount;
  state.hasEliteOrBoss = input.enemy.tier !== 'normal';
  const profile = evaluateFullBuildCombatProfileV2(input);
  state.effects = profile.effects;
  const { mainHitInput, stats } = profile;
  const candidates = [start === 0 ? profile.preparation : null, profile.passiveRescue, profile.mountedOskill];
  for (const mount of candidates) {
    if (!mount) continue;
    const decision = evaluateFifthSlotGambitTickV2(mount, state, stats);
    if (!decision.shouldTrigger) continue;
    const { spec, effectiveSkillLevel } = mount;
    const skill = spec.combatSkill;
    state.currentTick += decision.actionFrames;
    state.readyAt[spec.skillId] = start + (skill?.cooldownTicks ?? spec.cooldownTicks ?? 25);
    state.mana -= spec.manaCost ?? 0;
    if (decision.nextChargesRemaining !== null) state.charges[mount.sourceItemId] = decision.nextChargesRemaining;
    if (spec.activeBuffEffects) {
      state.effects.push({ mount, expiresAt: state.currentTick + (spec.durationTicks ?? Infinity) });
    }
    if (spec.gambitCategory === 'blink_mobility') {
      state.heroUnderDanger = false;
      if (state.mercHpRatio <= 0.32) state.mercRecalled = true;
    }
    // Equipment attacks snapshot on release; no primary-tree, class mechanic or keystone throughput.
    const hit = skill ? resolveFourBucketSkillHitV2({
      ...mainHitInput, skill, effectiveSlvl: effectiveSkillLevel, rollMode: 'stochastic', rng,
      hardRanks: { mainSelf: 0, siblingMain: 0, ward: 0, core: 0 },
      synergy: { ...mainHitInput.synergy, steadyClassMechMore: 1 },
      keystoneThroughputBonusPct: 0, secAllocatedPts: 0, secConversionElem: null,
    }) : null;
    const kind = mount === profile.preparation && start === 0 ? 'preparation' : mount.passiveRescue ? 'passive' : 'mounted';
    return { kind, skillId: spec.skillId, frames: decision.actionFrames, hit };
  }

  const { skill } = mainHitInput;
  if (start < (state.readyAt[skill.id] ?? 0)) {
    state.currentTick++;
    return { kind: 'wait', skillId: skill.id, frames: 1, hit: null };
  }
  const hit = resolveFourBucketSkillHitV2({ ...mainHitInput, rollMode: 'stochastic', rng });
  state.currentTick += hit.actionFrames;
  state.readyAt[skill.id] = start + skill.cooldownTicks;
  return { kind: 'main', skillId: skill.id, frames: hit.actionFrames, hit };
}
