import type { CharacterBuildSpecV4, Vec6 } from '../contracts/index.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import { UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import { dualClawKickMultiplierV48 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import { resolveShadowCloneDamageV48, shadowCloneScaleV48 } from '../masteries/c6_assassin/shadowArts6C.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { resolveIsolatedActionBaseV4 } from '../math/actionBases.js';
import { resolveDirectHit12StepsV4 } from '../math/damagePipeline.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { resolveCarrierAttackIasPctV43, resolveHeroEffectiveSpeedsV44 } from '../runtime/actionTimingRouterV43.js';
import { createInitialBattleWorldV4, type SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { createFrameResourceLockTableV4 } from '../runtime/contentionLock.js';
import { directSegmentInputV48 } from '../runtime/frameCombatResolution.js';
import { commitHeroChosenSlotAction } from '../runtime/frameStepper.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { applyCompiledLoadoutWithConservationV41 } from './loadoutConservationV41.js';

function previewWorld(build: CharacterBuildSpecV4, snap: CompiledLoadoutSnapshotV41, resistances: Vec6) {
  const world = createInitialBattleWorldV4({ build, rng: createRngStreamsV4(1), enemies: [{
    id: 'preview', x: 1, y: 0, life: 1e12, maxLife: 1e12, resistances, ailments: [], deathSettled: false,
  }] });
  applyCompiledLoadoutWithConservationV41(world, snap, {});
  world.hero.life = world.hero.maxLife;
  world.hero.mana = world.hero.maxMana - world.hero.reservedMana;
  return world;
}

function previewSegment(world: SimBattleWorldV4, cloneScale: number) {
  const enemy = world.enemies[0];
  const input = directSegmentInputV48(world, world.activeAction!, enemy);
  const component = input.components[0];
  const base = resolveIsolatedActionBaseV4(component.baseKind, input.actor, component);
  const critChance = Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, base.baseCritChance + input.critChanceBonus));
  function hit(forceCritRoll: boolean) {
    const result = resolveDirectHit12StepsV4({ ...input, forceCritRoll });
    const preMit = result.preMitigationByElement;
    const clone = cloneScale > 0 && result.isEffectiveHit
      ? resolveShadowCloneDamageV48(world, { ...enemy }, preMit, cloneScale) : 0;
    return { raw: preMit.reduce((a, b) => a + b, 0), direct: result.mitigation?.totalMitigatedDamage ?? 0, clone };
  }
  const normal = hit(false);
  const crit = hit(true);
  return {
    hand: component.activeHand ?? 'main', critChance, normal: normal.raw, crit: crit.raw,
    expected: normal.direct * (1 - critChance) + crit.direct * critChance,
    cloneExpected: normal.clone * (1 - critChance) + crit.clone * critChance,
  };
}

/** One direct-action cycle, not a rotation. Only the private world commits costs or rolls skill RNG. */
export function previewCarrierActionV48(
  build: CharacterBuildSpecV4, snap: CompiledLoadoutSnapshotV41, slot: 'P' | 'Q' | 'T',
  resistances: Vec6 = [0, 0, 0, 0, 0, 0],
) {
  const skill = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === build.primaryMasteryId)?.slots[slot];
  if (!skill || !['W', 'C', 'K'].includes(skill.components[0].baseKind)) return null;
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  if (!pools.slotUnlocked[slot]) return null;
  const kick = build.primaryMasteryId === '6B' && slot === 'Q';
  const clones = pools.activeBranch === 'L' ? 2 : 1;
  function action(hand: 'main' | 'off') {
    const world = previewWorld(build, snap, resistances);
    const hero = world.hero;
    hero.activeHandToggle = hand;
    if (slot === 'Q') hero.secondaryResource = kick ? 1 : hero.secondaryResourceMax;
    commitHeroChosenSlotAction(world, slot, world.enemies[0].id, null, createFrameResourceLockTableV4(0), []);
    const act = world.activeAction;
    if (!act || act.currentSegment >= act.totalSegments) return null;
    const cloneScale = build.primaryMasteryId === '6C' && pools.slotUnlocked.U
      ? shadowCloneScaleV48(world, pools, world.enemies[0], clones) : 0;
    const segments: ReturnType<typeof previewSegment>[] = [];
    for (act.currentSegment = 0; act.currentSegment < act.totalSegments; act.currentSegment++) {
      segments.push(previewSegment(world, cloneScale));
    }
    return {
      hand: act.activeHand ?? 'main', frames: act.endFrame - act.startFrame, segments, cloneScale,
      cooldown: (world.cooldownEndFrames[act.skillId] ?? 0) - world.frame,
      ias: resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(world), act.baseKind, act.activeHand),
      alternating: hero.activeHandToggle !== hand, kickBonus: kick ? dualClawKickMultiplierV48(hero) - 1 : 0,
    };
  }
  const main = action('main');
  if (!main) return null;
  const actions = [main];
  if (main.alternating) {
    const off = action('off');
    if (!off) return null;
    actions.push(off);
  }
  const frames = actions.reduce((sum, a) => sum + a.frames, 0);
  const segments = actions.flatMap(a => a.segments);
  const expected = segments.reduce((sum, s) => sum + s.expected, 0);
  const cloneExpected = segments.reduce((sum, s) => sum + s.cloneExpected, 0);
  return { slot, kind: skill.components[0].baseKind, actions, frames, expected, cloneExpected,
    damagePerSecond: 25 * (expected + cloneExpected) / Math.max(frames, main.cooldown) };
}

export function unpaidEquipmentTriggersV48(build: CharacterBuildSpecV4, snap: CompiledLoadoutSnapshotV41): string[] {
  if (!snap.equipmentTriggers.length) return [];
  const { hero } = previewWorld(build, snap, [0, 0, 0, 0, 0, 0]);
  const multiplier = Math.max(0, 1 - snap.combatEffects.triggerManaCostReductionPct / 100);
  return snap.equipmentTriggers.filter(t => {
    const cost = t.independentManaCost * multiplier;
    return cost > 0 && hero.mana - cost < hero.manaTacticalFloor;
  }).map(t => t.triggerId);
}
