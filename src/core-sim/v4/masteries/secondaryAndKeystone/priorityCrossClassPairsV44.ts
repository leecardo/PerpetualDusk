/**
 * PerpetualDusk V4.4 (`v4.4.0.14` · Phase 2) · Priority Cross-Class Directed Loops & Adaptive DefenseReaction
 */

import { applyOffenseDamageV48, settleOffenseV48 } from '../../runtime/settledEffectsV48.js';
import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameAilmentAndDefenseV43.js';
import type { KeystoneRuntimeConfigV4 } from '../../runtime/keystoneTemplates.js';
import { spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';
import { tryExecuteSecondaryCrossClassKeystoneV44 } from './secondaryCrossClassPairsV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from './secondaryResonanceAndTransmute.js';

function scaledKeystoneRaw(w: SimBattleWorldV4, effLv: number, elem: ElementV4, kScale: number, coeff: number): number {
  const inc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
  return Math.round((22 + w.build.level * 3.0 + effLv * 3.2) * coeff * (1 + inc) * kScale);
}

export function onPriorityCrossClassEffectiveHitV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  baseKind: string,
  primaryTarget: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive) return;
  const pri = w.build.primaryMasteryId;
  const sec = w.build.secondary.secondaryMasteryId;

  // 1) 4A -> 1A (雷霆剑圣): weapon effective hits build static charges; 4 charges release bounded chain lightning (20F ICD, non-recursive)
  if (pri === '4A' && sec === '1A' && baseKind === 'W') {
    const nextCharges = (w.hero.thunderbladeCharges ?? 0) + 1;
    if (nextCharges >= 4 && w.frame >= (w.hero.thunderbladeIcdEndFrame ?? 0)) {
      w.hero.thunderbladeCharges = 0;
      w.hero.thunderbladeIcdEndFrame = w.frame + 20;
      const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.025 + pools.effectiveSecondaryColumns.r * 0.012;
      const targets = [
        primaryTarget,
        ...w.enemies.filter((e) => e.id !== primaryTarget.id && e.life > 0).slice(0, 2),
      ];
      targets.forEach((t, idx) => {
        const falloff = idx === 0 ? 1.0 : idx === 1 ? 0.72 : 0.52;
        const raw = scaledKeystoneRaw(w, pools.effectiveSlotLevels.Q, 'light', kScale, 0.78 * falloff);
        applyOffenseDamageV48(w, t, raw, 'light', w.hero.sourcePenetration);
        t.shockStacks = Math.min(5, (t.shockStacks ?? 0) + 1);
        t.shockExpireFrame = w.frame + 125;
      });
      events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: `tb_${w.frame}`, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: primaryTarget.id, detail: 'keystone_4a_1a_thunderblade_arc' });
    } else {
      w.hero.thunderbladeCharges = Math.min(4, nextCharges);
    }
  }

  // 2) 5B -> 1A (雷盾圣卫): active Shield Bash / Verdict builds +1 slow charge & cashes out accumulated block static on Q
  if (pri === '5B' && sec === '1A' && baseKind === 'B') {
    const cur = Math.min(6, (w.hero.shieldArcCharges ?? 0) + 1);
    if (cur >= 3 && w.frame >= (w.hero.thunderbladeIcdEndFrame ?? 0)) {
      w.hero.shieldArcCharges = 0;
      w.hero.thunderbladeIcdEndFrame = w.frame + 22;
      const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.025;
      const dischargeRaw = scaledKeystoneRaw(w, pools.effectiveSlotLevels.Q, 'light', kScale, 0.62 + cur * 0.16);
      applyOffenseDamageV48(w, primaryTarget, dischargeRaw, 'light', w.hero.sourcePenetration);
      primaryTarget.shockStacks = Math.min(5, (primaryTarget.shockStacks ?? 0) + 1);
      primaryTarget.shockExpireFrame = w.frame + 125;
      events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: `sa_${w.frame}`, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: primaryTarget.id, detail: 'keystone_5b_1a_thunder_aegis' });
    } else {
      w.hero.shieldArcCharges = cur;
    }
  }
}

export function tryExecutePriorityCrossClassKeystoneV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  kScale: number,
  target: SimEnemyEntityV4,
): CreateActionParamsV4 | null {
  if (w.build.secondary.kind !== 'dual_class') return null;
  const pri = w.build.primaryMasteryId;
  const sec = w.build.secondary.secondaryMasteryId;

  // 2B -> 6A (尸爆工程师): respects corpseContentionOrder; dual poison+fire corpse blast or artificial bone-mine on single boss
  if (pri === '2B' && sec === '6A') {
    const resMult = evaluateSecondaryResonanceAndTransmuteV4(w.build).resonanceCorpseBlastMult;
    const freeCorpse = w.corpses.find((c) => c.consumedByEventSeq === null && w.frame < c.expireFrame);
    const sentries = w.persistentObjects.filter((o) => o.terminationReason === null && (o.kind === 'sentry' || o.kind === 'mine'));
    if (freeCorpse) {
      freeCorpse.consumedByEventSeq = w.nextEventSeq++;
      const constructFirst = w.corpseContentionOrder === 'construct_first' && sentries.length > 0;
      const blastElem: ElementV4 = constructFirst ? 'fire' : 'poison';
      const raw = Math.round(scaledKeystoneRaw(w, draft.effectiveSkillLevel, blastElem, kScale, constructFirst ? 1.18 : 1.08) * resMult);
      applyOffenseDamageV48(w, target, raw, blastElem, w.hero.sourcePenetration);
      if (constructFirst) for (const s of sentries) if (s.remainingCharges !== null) s.remainingCharges = Math.min(18, s.remainingCharges + 1);
    } else {
      spawnBattlefieldCorpseV4(w.corpses, `eng_corpse_f${w.frame}`, 'artificial', w.frame, { x: target.x, y: target.y });
      applyOffenseDamageV48(w, target, scaledKeystoneRaw(w, draft.effectiveSkillLevel, 'fire', kScale, 0.88), 'fire', w.hero.sourcePenetration);
    }
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_2b_6a_corpse_engineer' });
    return draft;
  }

  // 7A -> 8C (荒野猎人): mark target -> Lone Wolf tears weak point (wildHunterVulnPct) -> grants +1 Aim to Ranger
  if (pri === '7A' && sec === '8C') {
    target.markedPrey = true;
    target.preyMarkEndFrame = Math.max(target.preyMarkEndFrame ?? 0, w.frame + 110);
    target.wildHunterVulnPct = Math.min(0.24, 0.14 + pools.effectiveSecondaryColumns.k * 0.006);
    target.wildHunterVulnEndFrame = w.frame + 100;
    w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + 1);
    const wolf = w.companions.find((u) => u.state === 'ACTIVE' && u.category === 'Beast') ?? w.companions.find((u) => u.state === 'ACTIVE');
    const raw = scaledKeystoneRaw(w, draft.effectiveSkillLevel, 'phys', kScale, 0.88) + Math.round((wolf?.attackScalar ?? 40) * (w.hero.unitDamageMult || 1) * 0.45);
    settleOffenseV48(w, target, resolveSubEntityDamageAgainstEnemyV4(w, target, raw, 'phys', w.hero.sourcePenetration, true), 'phys');
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: wolf?.uid ?? 'hero', detail: 'keystone_7a_8c_wild_hunter' });
    return draft;
  }

  // 3A -> 6A (星械主宰): steady heat (<75) recharges active constructs; high heat (>=75) triggers overclock fusion burst & vents 8 heat
  if (pri === '3A' && sec === '6A') {
    const constructs = w.persistentObjects.filter((o) => o.terminationReason === null && (o.kind === 'sentry' || o.kind === 'mine'));
    const overclock = w.hero.secondaryResource >= 75;
    if (!overclock) {
      for (const c of constructs) {
        if (c.remainingCharges !== null) c.remainingCharges = Math.min(20, c.remainingCharges + 2);
        c.boostedPulsesRemaining = (c.boostedPulsesRemaining ?? 0) + 2;
      }
      const bonusCoeff = 0.88 + Math.min(0.30, constructs.length * 0.10);
      applyOffenseDamageV48(w, target, scaledKeystoneRaw(w, draft.effectiveSkillLevel, 'light', kScale, bonusCoeff), 'light', w.hero.sourcePenetration);
    } else {
      w.hero.secondaryResource = Math.max(45, w.hero.secondaryResource - 8);
      applyOffenseDamageV48(w, target, scaledKeystoneRaw(w, draft.effectiveSkillLevel, 'fire', kScale, 1.28), 'fire', w.hero.sourcePenetration);
    }
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: draft.rootId, parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', detail: 'keystone_3a_6a_astral_artificer' });
    return draft;
  }

  return tryExecuteSecondaryCrossClassKeystoneV44(w, pools, draft, events, kScale, target);
}

export function resolveDefenseReactionAdaptivePayoffV44(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  cfg: KeystoneRuntimeConfigV4,
  defenseEvent: 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken',
  attacker: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  const kScale = 1 + pools.effectiveSecondaryColumns.k * 0.03;
  const priClass = w.build.primaryClassId;
  const priMastery = w.build.primaryMasteryId;
  const secMastery = w.build.secondary.secondaryMasteryId;

  // 5B -> 1A (雷盾圣卫): blocking charges lightning shield (+2 stacks) & fires shock counter-arc
  if (priMastery === '5B' && secMastery === '1A') {
    w.hero.shieldArcCharges = Math.min(6, (w.hero.shieldArcCharges ?? 0) + 2);
    const lightInc = Math.max(0, w.hero.globalIncByElement?.[3] ?? 0);
    const raw = Math.round((30 + w.build.level * 4.0 + w.hero.equippedShieldPhys * 0.45) * (1 + lightInc) * kScale);
    applyOffenseDamageV48(w, attacker, raw, 'light', w.hero.sourcePenetration);
    attacker.shockStacks = Math.min(5, (attacker.shockStacks ?? 0) + 1);
    attacker.shockExpireFrame = w.frame + 125;
  } else if (priClass === 'c1_elementalist' || priClass === 'c2_necromancer' || priClass === 'c3_astromancer') {
    const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === priMastery);
    const castElem: ElementV4 = pm?.slots.Q.components[0]?.nativeElement ?? 'magic';
    const eIdx = ELEMENT_INDEX_V4[castElem];
    const elemInc = Math.max(0, w.hero.globalIncByElement?.[eIdx] ?? 0);
    const spellFlat = Math.max(0, w.hero.spellAddedFlat?.[eIdx] ?? 0);
    const raw = Math.round((30 + w.build.level * 4.2 + spellFlat * 1.1) * (1 + elemInc) * kScale);
    applyOffenseDamageV48(w, attacker, raw, castElem, w.hero.sourcePenetration);
  } else {
    const physInc = Math.max(0, w.hero.globalIncByElement?.[0] ?? 0);
    const counterBase = Math.max(24, (28 + w.build.level * 4.2 + w.hero.liveArmor * 0.08) * (1 + physInc) * kScale);
    applyOffenseDamageV48(w, attacker, Math.round(counterBase), 'phys', w.hero.sourcePenetration);
  }

  const shieldGain = Math.round((24 + w.build.level * 1.2 + w.hero.maxLife * 0.025) * kScale);
  w.hero.shield = Math.min(w.hero.maxLife * 0.45, w.hero.shield + shieldGain);
  events.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: `def_${w.nextRootSeq++}`,
    parentEventId: null, kind: 'trigger_evaluated', actorId: 'hero', targetId: attacker.id,
    detail: `keystone_defense_${defenseEvent}_${cfg.adaptationId}`,
  });
}
