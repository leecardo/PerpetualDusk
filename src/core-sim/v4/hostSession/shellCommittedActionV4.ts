import type { ActiveActionInstanceV4 } from '../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { withManualFloorBypassSlotV43 } from '../runtime/actionTimingRouterV43.js';
import { decideNextHeroSkillV4, type ClassSkillDecisionV4 } from './shellClassCombatLoopsV4.js';
import { prepareManualSkillPreemptionBeforeStepV43 } from './manualSkillPreemptV43.js';
import { captureLiveMasteryTacticalSnapV43 } from './shellMasteryTacticsV43.js';
import { syncHostStatusAndHexAfterStepV46, syncHostStatusBeforeStepV46 } from './shellTriMasteryTacticsV46.js';
import { HOTBAR_TO_V4_SLOT } from './v41BridgeCombatProjectionV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { Game } from '../../state.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';
import { getActiveHellTormentOathV42 } from './zoneEcologyTypesV42.js';
import { recordOnlineDecisionPointHostV44 } from './liveSessionTelemetryHostV44.js';
import { capturePreDecisionWorldSnapshotV44 } from '../uiProjection/tacticsDecisionTelemetryV44.js';

const decisions = new WeakMap<ActiveActionInstanceV4, ClassSkillDecisionV4>();

export function stepCommittedActionV4(sess: V4LiveRuntimeSession, c: any, chronicle: any, sl: any, heroSt: any, kit: any) {
  const w = sess.getLiveWorld();
  const doctrine = w.build.primaryMasteryId.slice(1);
  const brFeel = getActiveSlotBranchProfileV4(sl)?.combatFeel;
  for (const u of w.companions) {
    if (u.category === 'Mercenary' && c.merc) {
      u.state = (c.merc.hp ?? 0) > 0 ? 'ACTIVE' : 'DOWNED_IN_PLACE';
      if ((c.merc.maxHp ?? 0) > 0) { u.maxLife = c.merc.maxHp; u.life = Math.max(0, c.merc.hp ?? 0); }
    }
  }
  for (const enemy of w.enemies) {
    const host = c.enemies.find((e: any) => e.id === enemy.id);
    if (host) enemy.life = host.hp;
    const inhStrip = (enemy.inhResistStripEndFrame ?? 0) > w.frame ? (enemy.inhResistStripPct ?? 0) : 0;
    enemy.hostResistStrip = Math.max(host?.lowerResistTicks > 0 ? 32 : 0, inhStrip);
  }
  syncHostStatusBeforeStepV46(w, c);
  if (!w.hero.v41DefenseWired) { w.hero.maxLife = c.hero.maxHp; w.hero.maxMana = c.hero.maxMana; }
  else { c.hero.maxHp = w.hero.maxLife; c.hero.maxMana = c.hero.maxMp = w.hero.maxMana; }
  const cap = Math.max(0, w.hero.maxMana - (w.hero.reservedMana ?? 0));
  const prevShield = c.hero.absorbShield ?? 0;
  w.hero.life = Math.min(w.hero.maxLife, c.hero.hp);
  w.hero.shield = prevShield;
  w.hero.mana = Math.min(cap, c.hero.mana);
  const oath = getActiveHellTormentOathV42(sl?.difficulty || 'normal', sl?.hellTormentTier ?? 0);
  const atkLeechPct = Math.max(0, Number(heroSt.life_leech_pct || 0) + (brFeel?.leechBonusPct ?? 0));
  w.hero.attackLeechRate = (atkLeechPct / 100) * 0.35 * oath.leechMult;
  if (!w.hero.v41DefenseWired) {
    w.hero.manaLeechRate = (Math.max(0, Number(heroSt.mana_leech_pct || 0)) / 100) * 0.22;
    w.hero.lifeOnHitFlat = Math.max(0, Number(heroSt.v41_life_on_hit || 0));
  }
  w.hero.healEfficiencyMult = c.heroStatusModifiersV42?.healEfficiencyMult ?? 1;
  w.hero.statusActionFrameMult = c.heroStatusModifiersV42?.actionFrameMult ?? 1;
  w.hero.statusManaRegenMult = c.heroStatusModifiersV42?.manaRegenMult ?? 1;

  const previous = w.activeAction;
  const wasIdleDecisionPoint = !previous && !w.hero.isHardControlled && w.frame >= w.hero.overheatLockoutEndFrame &&
    c.enemies.some((e: any) => e && e.hp > 0);
  const manualSlot = prepareManualSkillPreemptionBeforeStepV43(w, c);
  const selected: { decision?: ClassSkillDecisionV4 | null } = {};
  let preDecisionWorldSnap: SimBattleWorldV4 | null = null;
  const stepped = withManualFloorBypassSlotV43(manualSlot, () =>
    sess.stepLiveFrame(true, 'shell', ready => {
      const alive = c.enemies.filter((e: any) => e.hp > 0 && w.enemies.some(t => t.id === e.id && t.life > 0));
      if (!alive.length) return null;
      preDecisionWorldSnap = capturePreDecisionWorldSnapshotV44(w);
      c._v4TacticalSnap = captureLiveMasteryTacticalSnapV43(w, c, chronicle);
      selected.decision = decideNextHeroSkillV4(c, chronicle, sl, doctrine, alive, heroSt,
        key => Object.hasOwn(HOTBAR_TO_V4_SLOT, key) && ready(HOTBAR_TO_V4_SLOT[key]));
      if (!selected.decision) return null;
      const preset = sl?.gambitPreset || Game.gambitPreset || 'balanced';
      const posture = preset === 'speed' ? 1.12 : preset === 'survival' ? 0.92 : 1;
      return { slot: HOTBAR_TO_V4_SLOT[selected.decision.skKey],
        multiplier: selected.decision.damageMult * posture * (brFeel?.damageMult ?? 1) };
    }),
  );
  syncHostStatusAndHexAfterStepV46(w, c, chronicle);
  const act = w.activeAction;
  if (wasIdleDecisionPoint && preDecisionWorldSnap) {
    const chosenSlot = act && act !== previous
      ? (act.tags.includes('basic_fallback') ? 'basic_fallback' : (act.slot === 'P' || act.slot === 'Q' || act.slot === 'T' || act.slot === 'U' ? act.slot : null))
      : null;
    recordOnlineDecisionPointHostV44(chronicle, preDecisionWorldSnap, true, chosenSlot);
  }
  if (act && act !== previous && selected.decision) decisions.set(act, selected.decision);
  c.hero.hp = w.hero.life;
  c.hero.absorbShield = w.hero.shield;
  if (w.hero.shield > prevShield + 0.5) {
    c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 150);
  }
  c.hero.mp = c.hero.mana = w.hero.mana;
  c.hero.state = act ? 'casting' : 'idle';
  c.hero.elapsed = act ? w.frame - act.startFrame : 0;
  if (act) {
    c.hero.totalF = act.endFrame - act.startFrame;
    if (act !== previous) {
      c.hero.actionF = act.currentSegment ? 0 : act.nextHitFrame - act.startFrame;
      c.hero.skillKind = selected.decision?.skKey;
      c.hero.skillName = kit?.skills?.[c.hero.skillKind]?.name || act.skillId;
    }
  } else {
    c.hero.skillKind = null;
    c.hero.skillName = '等待';
  }
  const hit = previous && previous.currentSegment && decisions.has(previous) ? previous : act;
  const decision = hit && !hit.tags.includes('inherited_tactic') && hit.currentSegment > 0 ? decisions.get(hit) : undefined;
  if (hit && decision) decisions.delete(hit);
  return { world: w, stepped, doctrine, decision, rootId: hit?.rootId, targetId: hit?.targetId, cap, brFeel };
}
