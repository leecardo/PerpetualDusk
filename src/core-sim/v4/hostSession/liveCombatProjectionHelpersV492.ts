/**
 * PerpetualDusk V4.9.2 (M02) · Zero-DOM Host Live Combat Projection & Shield Fact Helpers
 * Extracted from `shellLiveCombatDriverV4.ts` to preserve V4 file byte budget (`<= 24,576` B)
 * without altering any combat decision, RNG stream, cooldown, or vitals math.
 */

import { StageBridge } from '../../ports.js';
import type { CombatEventV4 } from '../contracts/index.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { drainWorldShieldFactsV492, recordWorldShieldFactV492 } from '../runtime/shieldVisualFactsV492.js';
import {
  applySkillHitResourceTransitionV4,
  decayClassBuffTimersV4,
  type HotbarSkillSlotKey,
} from './shellClassCombatLoopsV4.js';
import type { stepCommittedActionV4 } from './shellCommittedActionV4.js';

export function stepHostBuffDecayWithShieldFactV492(c: any, w: SimBattleWorldV4): void {
  const shBeforeDecay = c.hero?.absorbShield ?? 0;
  decayClassBuffTimersV4(c);
  if (shBeforeDecay > 0 && (c.hero?.absorbShield ?? 0) <= 0) {
    recordWorldShieldFactV492(w, { frame: w.frame + 1, unitId: 'hero', kind: 'expire', layer: 'numeric' });
  }
}

export function applyHostClassLoopWithShieldFactV492(params: {
  readonly c: any;
  readonly chronicle: any;
  readonly sl: any;
  readonly heroSt: any;
  readonly doctrine: string;
  readonly skKey: HotbarSkillSlotKey;
  readonly hitTargets: any[];
  readonly damage: number;
  readonly world: SimBattleWorldV4;
}): boolean {
  const { c, chronicle, sl, heroSt, doctrine, skKey, hitTargets, damage, world } = params;
  const shPreLoop = c.hero?.absorbShield ?? 0;
  const stPreLoop = c.stormShieldTicks ?? 0;
  const logged = applySkillHitResourceTransitionV4(c, chronicle, sl, heroSt, doctrine, skKey, hitTargets, damage);
  if ((c.hero?.absorbShield ?? 0) > shPreLoop + 0.5) {
    recordWorldShieldFactV492(world, {
      frame: world.frame, unitId: 'hero', kind: 'grant', layer: 'numeric',
      amount: (c.hero.absorbShield ?? 0) - shPreLoop,
    });
  }
  if ((c.stormShieldTicks ?? 0) > 0 && stPreLoop <= 0 && Math.floor((c.hero?.mana ?? 0) - (world.hero.manaTacticalFloor ?? 0)) > 0) {
    recordWorldShieldFactV492(world, { frame: world.frame, unitId: 'hero', kind: 'grant', layer: 'mana' });
  }
  return logged;
}

export function projectHostClassResourcesV4(c: any, chronicle: any, w: SimBattleWorldV4): void {
  const value = w.hero.secondaryResource;
  switch (w.build.primaryMasteryId) {
    case '2A': chronicle.boneSupply = value; break;
    case '2B': {
      chronicle.corpsesOnStage = w.corpses.filter((o) => o.consumedByEventSeq === null && o.expireFrame > w.frame).length;
      c.poisonLayers = w.enemies.find((e) => e.life > 0)?.ailments.filter((a) => a.element === 'poison').length ?? 0;
      break;
    }
    case '3A': case '3B': chronicle.arcaneHeat = value; break;
    case '5A':
      chronicle.orbitingHammers = (StageBridge as any).orbitingHammers = w.persistentObjects.filter((o) => o.kind === 'hammer' && !o.terminationReason).length;
      break;
    case '5B': chronicle.smiteCounter = value; break;
    case '6A':
      chronicle.activeSentries = (StageBridge as any).activeSentries = w.persistentObjects.filter((o) => (o.kind === 'sentry' || o.kind === 'mine') && !o.terminationReason).length;
      break;
    case '6B': chronicle.martialCharges = (StageBridge as any).martialCharges = value; break;
    case '7A': case '7B': c.rangerPoiseStacks = value; break;
  }
}

export function buildLiveTickNotifyPayloadV492(
  cast: ReturnType<typeof stepCommittedActionV4>,
  c: { readonly defenseEvents?: readonly CombatEventV4[] },
  w: SimBattleWorldV4,
  hostMercHit: { readonly targetId: string; readonly damage: number } | null,
  hostEffectiveHeal: number,
) {
  const shieldFactsV492 = drainWorldShieldFactsV492(w);
  const stage = cast.stepped.stage && c.defenseEvents?.length
    ? { ...cast.stepped.stage, events: [...cast.stepped.stage.events, ...c.defenseEvents] }
    : cast.stepped.stage;
  return { ...cast.stepped, stage, shieldFactsV492, hostMercHit, hostEffectiveHeal };
}
