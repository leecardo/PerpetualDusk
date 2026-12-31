import { pushLog, StageBridge } from '../../ports.js';
import type { PrimarySlotIdV4 } from '../contracts/index.js';
import type { ActiveActionInstanceV4 } from '../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import type { IndependentEffectsV4 } from '../runtime/frameCombatResolution.js';
import { withManualFloorBypassSlotV43 } from '../runtime/actionTimingRouterV43.js';
import { INHERITED_T_REPLACEMENT_METAS_V44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { is2AActiveSacrificeModeV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { decideNextHeroSkillV4, resolveActiveTacticalPostureV4, type ClassSkillDecisionV4 } from './shellClassCombatLoopsV4.js';
import { prepareManualSkillPreemptionBeforeStepV43 } from './manualSkillPreemptV43.js';
import { captureLiveMasteryTacticalSnapV43 } from './shellMasteryTacticsV43.js';
import { syncHostStatusAndHexAfterStepV46, syncHostStatusBeforeStepV46 } from './shellTriMasteryTacticsV46.js';
import { HOTBAR_TO_V4_SLOT } from './v41BridgeCombatProjectionV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';
import { getActiveHellTormentOathV42 } from './zoneEcologyTypesV42.js';
import { recordOnlineDecisionPointHostV44 } from './liveSessionTelemetryHostV44.js';
import { capturePreDecisionWorldSnapshotV44 } from '../uiProjection/tacticsDecisionTelemetryV44.js';

const decisions = new WeakMap<ActiveActionInstanceV4, ClassSkillDecisionV4>();

// Projectile impacts and later segments can arrive after the casting decision was consumed.
export function groupHeroHitsV4(enemies: any[], hits: IndependentEffectsV4['hits']) {
  const groups = new Map<string | undefined, { targets: any[]; ids: Set<string>; damage: number; baseKind?: string }>();
  for (const hit of hits) {
    if (hit.source !== 'action' || hit.damage <= 0) continue;
    const enemy = enemies.find(e => e.id === hit.targetId);
    if (!enemy) continue;
    let group = groups.get(hit.rootId);
    if (!group) {
      group = { targets: [], ids: new Set(), damage: 0, baseKind: hit.baseKind };
      groups.set(hit.rootId, group);
    }
    group.damage += hit.damage;
    if (!group.ids.has(hit.targetId)) group.targets.push(enemy);
    group.ids.add(hit.targetId);
  }
  return groups;
}

function syncWorldInputsBeforeStepV4(w: SimBattleWorldV4, c: any, sl: any, heroSt: any, brFeel: any) {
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
  return { cap, prevShield };
}

export function stepCommittedActionV4(sess: V4LiveRuntimeSession, c: any, chronicle: any, sl: any, heroSt: any, kit: any) {
  const w = sess.getLiveWorld();
  const doctrine = w.build.primaryMasteryId.slice(1);
  const brFeel = getActiveSlotBranchProfileV4(sl)?.combatFeel;
  const { cap, prevShield } = syncWorldInputsBeforeStepV4(w, c, sl, heroSt, brFeel);

  const previous = w.activeAction;
  const prevCloneId = w.hero.shadowClonesV46?.instanceIds?.[0] ?? null;
  const prevFadeEnd = w.hero.fade6CEndFrameV46 ?? 0;
  const preset = resolveActiveTacticalPostureV4(sl);
  w.gambitPreset = preset;
  const manualSlot = prepareManualSkillPreemptionBeforeStepV43(w, c);
  const selected: { decision?: ClassSkillDecisionV4 | null } = {};
  let preDecisionWorldSnap: SimBattleWorldV4 | null = null;
  let chosenCallbackSlot: PrimarySlotIdV4 | null = null;
  const prevLedgerLen = w.resourceLedger.length, prevEventSeq = w.nextEventSeq;
  const stepped = withManualFloorBypassSlotV43(manualSlot, () =>
    sess.stepLiveFrame(true, 'shell', ready => {
      const alive = c.enemies.filter((e: any) => e.hp > 0 && w.enemies.some(t => t.id === e.id && t.life > 0));
      if (!alive.length) return null;
      preDecisionWorldSnap = capturePreDecisionWorldSnapshotV44(w);
      c._v4TacticalSnap = captureLiveMasteryTacticalSnapV43(w, c, chronicle);
      selected.decision = decideNextHeroSkillV4(c, chronicle, sl, doctrine, alive, heroSt,
        key => Object.hasOwn(HOTBAR_TO_V4_SLOT, key) && ready(HOTBAR_TO_V4_SLOT[key]));
      if (!selected.decision) return null;
      const posture = preset === 'speed' ? 1.12 : preset === 'survival' ? 0.92 : 1;
      chosenCallbackSlot = HOTBAR_TO_V4_SLOT[selected.decision.skKey];
      return { slot: chosenCallbackSlot,
        multiplier: selected.decision.damageMult * posture * (brFeel?.damageMult ?? 1) };
    }),
  );
  syncHostStatusAndHexAfterStepV46(w, c, chronicle);
  const act = w.activeAction;
  // Phase 3 can finish the previous action before Phase 7 chooses again.
  const newAction = Boolean(act && act !== previous);
  const committed = newAction || Boolean(chosenCallbackSlot && (w.resourceLedger.length > prevLedgerLen || w.nextEventSeq > prevEventSeq || w.hero.shadowClonesV46?.instanceIds?.[0] !== prevCloneId || (w.hero.fade6CEndFrameV46 ?? 0) > prevFadeEnd));
  if (preDecisionWorldSnap !== null) {
    const chosenSlot = newAction && act
      ? (act.tags.includes('basic_fallback') ? 'basic_fallback' : (act.slot === 'P' || act.slot === 'Q' || act.slot === 'T' || act.slot === 'U' ? act.slot : chosenCallbackSlot))
      : committed ? chosenCallbackSlot : null;
    recordOnlineDecisionPointHostV44(chronicle, preDecisionWorldSnap, true, chosenSlot);
  }
  if (newAction && act && selected.decision) decisions.set(act, selected.decision);
  const replacementName = chosenCallbackSlot === 'T' && is2AActiveSacrificeModeV44(w) ? '骸骨献祭'
    : newAction && act ? INHERITED_T_REPLACEMENT_METAS_V44[act.skillId]?.label : undefined;
  if (committed && selected.decision?.skKey && (!act || act.phase === 'derive' || act.endFrame - act.startFrame < 10)) {
    const { skKey } = selected.decision;
    c.instantSkillPulseV48 = { skKey, skillName: replacementName || kit?.skills?.[skKey]?.name || act?.skillId || skKey, untilFrame: w.frame + 10 };
  }
  const clones = w.hero.shadowClonesV46;
  if (clones && clones.instanceIds?.[0] !== prevCloneId) {
    const cloneName = w.build.primaryMasteryId === '6C' ? (kit?.skills?.light_bolt?.name || '暮影双生') : '暗影分身';
    pushLog(`🌑 【${cloneName}】暗影烟幕弥漫，瞬发召出 ${clones.count} 具暗影分身协同作战（持续 10.0s）！`, 'text-violet-300 font-semibold');
    StageBridge.pushBurstFx?.('vfx_necrotic_curse', StageBridge.liveHeroPos?.x ?? 5.82, StageBridge.liveHeroPos?.lane ?? 1, { exactCoord: true, maxAge: 18, size: 64 });
  }
  if ((w.hero.fade6CEndFrameV46 ?? 0) > prevFadeEnd && chosenCallbackSlot === 'T') {
    StageBridge.pushBurstFx?.('vfx_parry_counter_flash', StageBridge.liveHeroPos?.x ?? 5.82, StageBridge.liveHeroPos?.lane ?? 1, { exactCoord: true, maxAge: 14, size: 52 });
  }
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
      c.hero.skillName = replacementName || kit?.skills?.[c.hero.skillKind]?.name || act.skillId;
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
