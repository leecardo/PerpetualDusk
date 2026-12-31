/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Pure Zero-DOM Manual Skill Immediate Preemption & Anti-Drop Grace Buffer
 * Ensures manual hotbar/button presses (`[5]~[8]`) immediately preempt auto-cast actions
 * on the very next simulation tick (`<= 16~40ms`), bypass AI tactical mana reserve floors when raw mana suffices,
 * permit 3A 15-pt `[5]` emergency overheat break during thermal lockout, and survive brief cooldown boundary ticks.
 */

import type { PrimarySlotIdV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { can3ABreakOverheatWithTacticV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { isHeroSlotActionReadyV43 } from '../runtime/actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { createFrameResourceLockTableV4 } from '../runtime/contentionLock.js';
import { HOTBAR_TO_V4_SLOT } from './v41BridgeCombatProjectionV4.js';

export const MANUAL_SKILL_GRACE_TICKS_V43 = 20;

export function armManualHeroSkillPreemptV43(c: any, slotKey: string): void {
  if (!c || typeof slotKey !== 'string' || !Object.hasOwn(HOTBAR_TO_V4_SLOT, slotKey)) return;
  const curTick = Math.max(0, Number(c.tick) || 0);
  c.queuedManualSkill = slotKey;
  c.queuedManualSkillExpireTick = curTick + MANUAL_SKILL_GRACE_TICKS_V43;
  c.manualPreemptArmedV43 = true;
  c.manualCastFlashFrames = 6;
}

export function clearManualHeroSkillQueueV43(c: any): void {
  if (!c) return;
  c.queuedManualSkill = null;
  c.queuedManualSkillExpireTick = 0;
  c.manualPreemptArmedV43 = false;
}

export function isManualSkillGraceExpiredV43(c: any): boolean {
  const exp = Number(c?.queuedManualSkillExpireTick || 0);
  if (exp <= 0) return false;
  return (Number(c?.tick) || 0) > exp;
}

function isHotbarKey(key: string): key is keyof typeof HOTBAR_TO_V4_SLOT {
  return Object.hasOwn(HOTBAR_TO_V4_SLOT, key);
}

export function prepareManualSkillPreemptionBeforeStepV43(
  w: SimBattleWorldV4,
  c: any,
): PrimarySlotIdV4 | null {
  const rawKey = c?.queuedManualSkill;
  if (typeof rawKey !== 'string' || !rawKey) return null;
  if (!isHotbarKey(rawKey)) {
    clearManualHeroSkillQueueV43(c);
    return null;
  }
  if (isManualSkillGraceExpiredV43(c)) {
    clearManualHeroSkillQueueV43(c);
    return null;
  }
  if (!(Number(c.queuedManualSkillExpireTick) > 0)) {
    c.queuedManualSkillExpireTick = (Number(c.tick) || 0) + MANUAL_SKILL_GRACE_TICKS_V43;
  }
  if (w.hero.isHardControlled || !w.enemies.some((e) => e.life > 0)) return null;

  const targetSlot = HOTBAR_TO_V4_SLOT[rawKey];
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId);
  if (!pm) return null;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const upcomingFrame = w.frame + 1;
  if (upcomingFrame < w.hero.overheatLockoutEndFrame) {
    if (targetSlot !== 'T' || !can3ABreakOverheatWithTacticV44({ build: w.build, frame: upcomingFrame, hero: w.hero }, pools)) {
      return null;
    }
  }
  const lockTable = createFrameResourceLockTableV4(upcomingFrame);

  let canCastOnUpcomingFrame = false;
  w.frame = upcomingFrame;
  try {
    canCastOnUpcomingFrame = isHeroSlotActionReadyV43({
      w,
      pm,
      pools,
      slot: targetSlot,
      lockTable,
      hasHostChooser: true,
      ignoreManaTacticalFloor: true,
      isManualPreemptCheck: true,
    });
  } finally {
    w.frame = upcomingFrame - 1;
  }
  if (!canCastOnUpcomingFrame) return null;

  const curAct = w.activeAction;
  if (curAct) {
    if (curAct.slot === targetSlot && curAct.startFrame >= w.frame) return targetSlot;
    curAct.phase = 'terminate';
    w.activeAction = null;
  }
  return targetSlot;
}
