/**
 * PerpetualDusk V4.8 · M06 (W09) Stage Integration Runtime Controller
 * Bridges read-only kernel projections into VisualActionCadenceGovernorV48,
 * UnifiedCombatPopAggregatorV48, 55ms/110ms hit-flash duty cycle, B-class pose routing,
 * independent 6C shadow clone slots, and §6.4 / M02 §6 tiered VFX budgets.
 */

import type { CombatEventV4, SimBattleWorldV4 } from '../core-sim/v4/index.js';
import type { IndependentEffectsV4 } from '../core-sim/v4/runtime/frameAilmentAndDefenseV43.js';
import {
  UnifiedCombatPopAggregatorV48,
  type PopCategoryV48,
  type TargetCoordV48,
  type VisibleCombatPopV48,
} from './v48UnifiedPopAggregator.js';
import {
  VisualActionCadenceGovernorV48,
  type CadenceAccentFactV48,
  type CadenceActionStartFactV48,
  type UnitCadenceSnapshotV48,
} from './v48VisualCadenceGovernor.js';

export const HIT_FLASH_HIGHLIGHT_MS_V48 = 55;
export const HIT_FLASH_COOLDOWN_MS_V48 = 110;
export const HIT_FLASH_CYCLE_MS_V48 = HIT_FLASH_HIGHLIGHT_MS_V48 + HIT_FLASH_COOLDOWN_MS_V48;
export const VFX_CAP_DESKTOP_V48 = 36;
export const VFX_CAP_NARROW_V48 = 22;
export const VFX_CAP_LOWFX_DESKTOP_V48 = 10;
export const VFX_CAP_LOWFX_NARROW_V48 = 6;
export const GEAR_VFX_CAP_DESKTOP_V48 = 8;
export const GEAR_VFX_CAP_NARROW_V48 = 5;
export const GOTHIC_LOG_RING_CAP_V48 = 40;

const SIMPLE_POSE_BY_BASE_V48: Readonly<Record<string, string>> = Object.freeze({
  storm_sorcery: 'storm_sorcery_cast',
  necromancer_plague_2b: 'necromancer_plague_2b_cast',
  necromancer_hex_2c: 'necromancer_hex_2c_cast',
  horadric_arcanist: 'horadric_arcanist_cast',
  zealot_penitent: 'zealot_penitent_strike',
  zealot_colossus_4c: 'zealot_colossus_4c_strike',
  crusader_zeal_sword: 'crusader_zeal_sword_strike',
  assassin_shadow_6c: 'assassin_shadow_6c_strike',
  druid_werewolf: 'druid_werewolf_strike',
  assassin_martial_6b: 'assassin_martial_6b_strike',
  druid_werebear: 'druid_werebear_strike',
  holy_crusader: 'holy_crusader_cast',
  crusader_hymn_5c: 'crusader_hymn_5c_cast',
  sorceress_icefire_1b: 'sorceress_icefire_1b_cast',
  valkyrie_javazon: 'valkyrie_javazon_throw',
  ranger_thrower_7b: 'ranger_thrower_7b_throw',
});

export const GEAR_EFFECT_TO_VFX_KEY_V48: Readonly<Record<string, string>> = Object.freeze({
  proc_frost_nova: 'vfx_frost_nova_ring',
  uniq_c1_shield_frost: 'vfx_frost_nova_ring',
  facet_nova_cold: 'vfx_frost_nova_ring',
  proc_holy_pulse: 'vfx_holy_pulse_wave',
  proc_parry_riposte: 'vfx_parry_counter_flash',
  proc_arc_bolt: 'vfx_lightning_arc',
  rw_thunder_sky_arc: 'vfx_lightning_arc',
  facet_nova_light: 'vfx_lightning_arc',
  proc_catalysis_spore_bloom: 'vfx_plague_catalysis',
  proc_kill_soul_feast: 'vfx_necrotic_curse',
  proc_dodge_shadow_dart: 'vfx_shadow_deathmark_slash',
});

export interface VfxTierBudgetV48 {
  readonly maxTotalVfx: number;
  readonly maxGearVfx: number;
  readonly maxPendingBuckets: number;
  readonly maxAudioNodes: number;
  readonly allowDecorative: boolean;
}

export function resolveStageTierBudgetV48(
  viewportWidthPx: number,
  lowFxMode: boolean,
  tier: string,
): VfxTierBudgetV48 {
  if (tier === 'text_gothic') {
    return { maxTotalVfx: 0, maxGearVfx: 0, maxPendingBuckets: 0, maxAudioNodes: 8, allowDecorative: false };
  }
  const narrow = (Number(viewportWidthPx) || 1280) < 768;
  if (lowFxMode) {
    return {
      maxTotalVfx: narrow ? VFX_CAP_LOWFX_NARROW_V48 : VFX_CAP_LOWFX_DESKTOP_V48,
      maxGearVfx: narrow ? 3 : 4,
      maxPendingBuckets: narrow ? 32 : 48,
      maxAudioNodes: 12,
      allowDecorative: false,
    };
  }
  return {
    maxTotalVfx: narrow ? VFX_CAP_NARROW_V48 : VFX_CAP_DESKTOP_V48,
    maxGearVfx: narrow ? GEAR_VFX_CAP_NARROW_V48 : GEAR_VFX_CAP_DESKTOP_V48,
    maxPendingBuckets: narrow ? 32 : 48,
    maxAudioNodes: narrow ? 16 : 24,
    allowDecorative: true,
  };
}

export function resolveUnitPoseAssetKeyV48(
  baseKey: string | null,
  unit: { readonly id?: string; readonly kind?: string; readonly isNonBowWeapon?: boolean } | null | undefined,
  snap: UnitCadenceSnapshotV48 | null | undefined,
  isPoseSpriteReady: (poseKey: string) => boolean,
): string | null {
  if (!baseKey || !unit || unit.kind !== 'sorc' || !snap) return baseKey;
  let candidate: string | null = null;
  if (baseKey === 'zealot_berserker_2h') {
    if (snap.discreteSubphase === 'windup') candidate = 'zealot_berserker_2h_ready';
    else if (snap.showAttackPose) candidate = 'zealot_berserker_2h_strike';
  } else if (baseKey === 'valkyrie_ranger') {
    if (!unit.isNonBowWeapon && snap.showAttackPose) candidate = 'valkyrie_ranger_shot';
  } else if (snap.showAttackPose) {
    candidate = SIMPLE_POSE_BY_BASE_V48[baseKey] ?? null;
  }
  return candidate && isPoseSpriteReady(candidate) ? candidate : baseKey;
}

interface HitFlashEntryV48 {
  startMs: number;
  highlightUntilMs: number;
  cooldownUntilMs: number;
}

function mapElementToDotSubtype(el?: string): string {
  if (el === 'poison') return 'poison';
  if (el === 'phys') return 'bleed';
  if (el === 'fire') return 'burn';
  if (el === 'cold') return 'frostbite';
  return 'generic';
}

const MAJOR_NOVA_EFFECTS_V48 = new Set([
  'proc_frost_nova', 'uniq_c1_shield_frost', 'proc_holy_pulse', 'proc_catalysis_spore_bloom',
  'facet_nova_phys', 'facet_nova_fire', 'facet_nova_cold', 'facet_nova_light', 'facet_nova_poison', 'facet_nova_magic',
]);

function collectBurstTagsForFrame(
  world: SimBattleWorldV4,
  events?: readonly CombatEventV4[],
): { readonly byTarget: Map<string, string>; readonly hasLossyDetonate: boolean } {
  const byTarget = new Map<string, string>();
  for (const ev of events ?? []) {
    if (ev.detail === '2b_plague_catalysis' && ev.targetId) {
      byTarget.set(ev.targetId, 'catalysis');
      for (const sp of ev.splashTargets ?? []) byTarget.set(sp.targetId, 'catalysis');
    } else if ((ev.detail === '4b_bleed_rend' || ev.detail === 'keystone_4b_2b_septic_catalysis_hit') && ev.targetId) {
      byTarget.set(ev.targetId, 'bleed_rend');
    }
  }
  const act = world.activeAction;
  if (world.build.primaryMasteryId === '2C' && act?.slot === 'Q' && act.targetId) {
    byTarget.set(act.targetId, 'hex_collapse');
  }
  const hasLossyDetonate = world.terminationsLog.some(
    (t) => t.frame === world.frame && t.reason === 'active_lossy_detonate',
  );
  return { byTarget, hasLossyDetonate };
}

function classifyHitToPopV48(
  hit: IndependentEffectsV4['hits'][number],
  burstByTarget: ReadonlyMap<string, string>,
  hasLossyDetonate: boolean,
): { readonly category: PopCategoryV48; readonly subtype: string; readonly allyTag?: string } {
  if (hit.sourceCategoryV48 === 'inheritance_proc') return { category: 'hero_direct', subtype: 'inheritance' };
  if (hit.sourceCategoryV48 === 'native_counter') return { category: 'hero_direct', subtype: 'native_riposte' };
  if (hit.sourceCategoryV48 === 'gear_proc' || hit.source === 'trigger') {
    return { category: 'gear_proc', subtype: hit.effectIdV48 || hit.subtypeV48 || 'generic' };
  }
  const isDirectLike = hit.source === 'action' || hit.source === 'secondary' || hit.source === 'instant';
  const burstSub = burstByTarget.get(hit.targetId);
  if (isDirectLike && burstSub) return { category: 'burst_cashout', subtype: burstSub };
  if (isDirectLike && hasLossyDetonate) return { category: 'burst_cashout', subtype: 'sacrificial_blast' };
  if (
    hit.sourceCategoryV48 === 'ally_subentity' ||
    hit.source === 'companion' ||
    hit.source === 'pulse' ||
    (hit.ownerRoleV48 && hit.ownerRoleV48 !== 'hero')
  ) {
    const tag = hit.ownerRoleV48 && hit.ownerRoleV48 !== 'hero'
      ? hit.ownerRoleV48
      : (hit.source === 'pulse' ? 'persistent_field' : 'summon');
    return { category: 'ally_subentity', subtype: 'ally_merged', allyTag: tag };
  }
  return { category: 'hero_direct', subtype: hit.subtypeV48 || 'direct' };
}

function collectTickAccentsV48(
  world: SimBattleWorldV4,
  events?: readonly CombatEventV4[],
  effects?: IndependentEffectsV4,
): CadenceAccentFactV48[] {
  const out: CadenceAccentFactV48[] = [];
  const leadId = world.activeAction?.targetId ?? world.enemies.find((e) => e.life > 0)?.id ?? 'hero';
  const act = world.activeAction;
  if (act && act.startFrame === world.frame) {
    if (act.slot === 'U') out.push({ accentId: `u_${act.rootId}`, kind: 'slot_U', targetId: 'hero' });
    else if (act.slot === 'T') out.push({ accentId: `t_${act.rootId}`, kind: 'slot_T', targetId: act.targetId ?? 'hero' });
    else if (world.build.primaryMasteryId === '2C' && act.slot === 'Q') {
      out.push({ accentId: `2cq_${act.rootId}`, kind: 'hex_collapse_2C', targetId: leadId });
    }
  }
  for (const ev of events ?? []) {
    if (ev.detail === '2b_plague_catalysis' && ev.targetId) {
      out.push({ accentId: `cat_${world.frame}_${ev.eventSeq}`, kind: 'catalysis_2B', targetId: ev.targetId });
    } else if (ev.detail === '4b_bleed_rend' && ev.targetId) {
      out.push({ accentId: `rend_${world.frame}_${ev.eventSeq}`, kind: 'bleed_rend_4B', targetId: ev.targetId });
    }
  }
  for (const h of effects?.hits ?? []) {
    if (h.effectIdV48 && MAJOR_NOVA_EFFECTS_V48.has(h.effectIdV48)) {
      out.push({ accentId: `nova_${world.frame}_${h.effectIdV48}_${h.targetId}`, kind: 'major_gear_nova', targetId: h.targetId });
      break;
    }
  }
  return out;
}

export interface StageTickIngestInputV48 {
  readonly world: SimBattleWorldV4 | null | undefined;
  readonly events?: readonly CombatEventV4[];
  readonly effects?: IndependentEffectsV4;
  readonly nowMs: number;
  readonly speed: number;
  readonly viewportWidthPx: number;
  readonly lowFxMode: boolean;
  readonly tier: string;
  readonly activeTab: string;
  readonly routeKey: string;
  readonly heroIsMeleeAction: boolean;
  readonly heroCoord: TargetCoordV48;
  readonly mercState?: { readonly alive: boolean; readonly isMelee: boolean; readonly cycleId: string; readonly totalF: number; readonly lane: number };
  readonly hostMercHit?: { readonly targetId: string; readonly damage: number } | null;
  readonly hostEffectiveHeal?: number;
  readonly resolveTargetCoord: (targetId: string) => TargetCoordV48;
  readonly onGearProcVfx?: (vfxKey: string, coord: TargetCoordV48) => void;
}

export interface StageFrameStepInputV48 {
  readonly nowMs: number;
  readonly dtMs: number;
  readonly speed: number;
  readonly paused: boolean;
  readonly documentHidden: boolean;
  readonly viewportWidthPx: number;
  readonly tier: string;
  readonly routeKey: string;
  readonly heroFormationX: number;
  readonly heroFormationLane: number;
  readonly mercFormation?: { readonly alive: boolean; readonly isMelee: boolean; readonly x: number; readonly lane: number } | null;
  readonly hasLivingEnemies: boolean;
  readonly leadEnemy?: TargetCoordV48 | null;
}

export class StageRuntimeControllerV48 {
  readonly cadence = new VisualActionCadenceGovernorV48();
  readonly popAgg = new UnifiedCombatPopAggregatorV48();
  readonly failedSpriteKeys = new Set<string>();
  private readonly hitFlashByUnit = new Map<string, HitFlashEntryV48>();
  private readonly cloneSlots = new Map<string, { readonly laneDelta: 1 | 2; readonly backOffset: number }>();
  private readonly flushedDeadTargets = new Set<string>();
  private readonly pendingHeroActions: CadenceActionStartFactV48[] = [];
  private readonly pendingMercActions: CadenceActionStartFactV48[] = [];
  private readonly pendingAccents: CadenceAccentFactV48[] = [];
  feedbackEnabled = true;
  mergeEnabled = true;
  ingestedTicksCount = 0;
  fallbackDrawsCount = 0;
  textureDecodeRequests = 0;
  private battleId = 'battle_live_v48';
  private waveSeq = 1;
  private lastWaveSig = '';
  private lastRouteSig = '';
  private lastHeroRootId = '';
  private lastMercCycleId = '';
  private lastLedgerFrame = -1;
  private lastNowMs = 0;
  private wasHidden = false;
  heroSnap: UnitCadenceSnapshotV48 | null = null;
  mercSnap: UnitCadenceSnapshotV48 | null = null;

  setFeedbackEnabled(enabled: boolean): void {
    this.feedbackEnabled = Boolean(enabled);
    if (!this.feedbackEnabled) this.onBoundaryReset('stage_exit');
  }

  setMergeEnabled(enabled: boolean): void {
    this.mergeEnabled = Boolean(enabled);
  }

  markSpriteFailedOnce(key: string): boolean {
    if (this.failedSpriteKeys.has(key)) return false;
    this.failedSpriteKeys.add(key);
    return true;
  }

  triggerUnitHitFlash(unitId: string, nowMs: number, lowFxMode: boolean, tier: string): boolean {
    if (!this.feedbackEnabled || lowFxMode || tier === 'text_gothic' || !unitId) return false;
    const cur = this.hitFlashByUnit.get(unitId);
    if (cur && nowMs < cur.cooldownUntilMs) return false;
    this.hitFlashByUnit.set(unitId, {
      startMs: nowMs,
      highlightUntilMs: nowMs + HIT_FLASH_HIGHLIGHT_MS_V48,
      cooldownUntilMs: nowMs + HIT_FLASH_CYCLE_MS_V48,
    });
    return true;
  }

  isUnitHitFlashing(unitId: string, nowMs: number, lowFxMode: boolean, tier: string): boolean {
    if (!this.feedbackEnabled || lowFxMode || tier === 'text_gothic' || !unitId) return false;
    const cur = this.hitFlashByUnit.get(unitId);
    return Boolean(cur && nowMs >= cur.startMs && nowMs < cur.highlightUntilMs);
  }

  resolveShadowClonePlacements(cloneIds: readonly string[], heroX: number, heroLane: number): ReadonlyMap<string, TargetCoordV48> {
    const activeSet = new Set(cloneIds);
    for (const k of [...this.cloneSlots.keys()]) {
      if (!activeSet.has(k)) this.cloneSlots.delete(k);
    }
    const out = new Map<string, TargetCoordV48>();
    for (const cid of cloneIds) {
      let slot = this.cloneSlots.get(cid);
      if (!slot) {
        const used1 = [...this.cloneSlots.values()].some((s) => s.laneDelta === 1);
        const laneDelta: 1 | 2 = used1 ? 2 : 1;
        slot = { laneDelta, backOffset: laneDelta === 1 ? 0.48 : 0.66 };
        this.cloneSlots.set(cid, slot);
      }
      out.set(cid, {
        x: Math.max(1.45, Number((heroX - slot.backOffset).toFixed(2))),
        lane: (Math.round(heroLane) + slot.laneDelta) % 3,
      });
    }
    return out;
  }

  onBoundaryReset(reason: 'wave_change' | 'hero_death' | 'hero_switch' | 'stage_exit' | 'hard_control'): void {
    if (reason === 'hard_control') return;
    this.pendingHeroActions.length = 0;
    this.pendingMercActions.length = 0;
    this.pendingAccents.length = 0;
    if (reason === 'wave_change') {
      this.popAgg.onWaveTransition(this.waveSeq, this.lastNowMs);
      this.waveSeq += 1;
      this.cadence.onWaveClear();
      this.flushedDeadTargets.clear();
      this.hitFlashByUnit.clear();
      return;
    }
    if (reason === 'hero_death') {
      this.cadence.clearUnit('hero', 'death');
      this.cloneSlots.clear();
      this.hitFlashByUnit.clear();
      return;
    }
    this.popAgg.closeStageOrSwitchHero();
    this.cadence.leaveBattle();
    this.cloneSlots.clear();
    this.hitFlashByUnit.clear();
    this.flushedDeadTargets.clear();
    this.heroSnap = null;
    this.mercSnap = null;
    this.lastWaveSig = '';
    this.lastHeroRootId = '';
    this.lastMercCycleId = '';
    this.lastLedgerFrame = -1;
    this.lastRouteSig = '';
  }

  ingestWorldTick(input: StageTickIngestInputV48): readonly VisibleCombatPopV48[] {
    if (input.nowMs > this.lastNowMs) this.lastNowMs = input.nowMs;
    if (!this.feedbackEnabled || input.tier === 'text_gothic' || input.activeTab !== 'battle' || !input.world) {
      return [];
    }
    this.ingestedTicksCount += 1;
    const { world, nowMs } = input;
    this.popAgg.configure({ speed: input.speed, viewportWidthPx: input.viewportWidthPx });
    const routeSig = `${input.routeKey}:${(world.hero as any).morphForm ?? 'human'}`;
    if (this.lastRouteSig && this.lastRouteSig !== routeSig) {
      this.cadence.clearUnit('hero', 'switch_mastery');
      if (!input.routeKey.startsWith('6C')) this.cloneSlots.clear();
    }
    this.lastRouteSig = routeSig;
    const waveSig = world.enemies.map((e) => e.id).join(',');
    if (this.lastWaveSig && waveSig && waveSig !== this.lastWaveSig) this.onBoundaryReset('wave_change');
    this.lastWaveSig = waveSig;
    if (world.hero.life <= 0) {
      this.onBoundaryReset('hero_death');
      return [];
    }
    this.enqueueTickCadenceFacts(input);
    this.ingestSingleFactPops(input);
    for (const enemy of world.enemies) {
      if (enemy.life <= 0 && !this.flushedDeadTargets.has(enemy.id)) {
        this.flushedDeadTargets.add(enemy.id);
        this.popAgg.onTargetDeath(enemy.id, input.resolveTargetCoord(enemy.id), nowMs);
      }
    }
    return this.popAgg.getVisiblePops();
  }

  private enqueueTickCadenceFacts(input: StageTickIngestInputV48): void {
    const world = input.world!;
    const act = world.activeAction;
    if (act && act.actorId === 'hero' && act.rootId !== this.lastHeroRootId) {
      this.lastHeroRootId = act.rootId;
      const tCoord = act.targetId ? input.resolveTargetCoord(act.targetId) : null;
      this.pendingHeroActions.push({
        actionInstanceId: act.rootId, totalActionFrames: Math.max(1, act.endFrame - act.startFrame),
        isMelee: input.heroIsMeleeAction, lane: tCoord ? tCoord.lane : input.heroCoord.lane,
        targetId: act.targetId, targetX: tCoord ? tCoord.x : null,
      });
    }
    const ms = input.mercState;
    if (ms && ms.alive && ms.cycleId && ms.cycleId !== this.lastMercCycleId) {
      this.lastMercCycleId = ms.cycleId;
      this.pendingMercActions.push({
        actionInstanceId: ms.cycleId,
        totalActionFrames: Math.max(4, ms.totalF),
        isMelee: ms.isMelee,
        lane: ms.lane,
      });
    }
    this.pendingAccents.push(...collectTickAccentsV48(world, input.events, input.effects));
  }

  private ingestSingleFactPops(input: StageTickIngestInputV48): void {
    const { world, effects, nowMs, resolveTargetCoord } = input;
    if (!world) return;
    const budget = resolveStageTierBudgetV48(input.viewportWidthPx, input.lowFxMode, input.tier);
    const dotByTarget = new Map<string, number>();
    for (const dt of effects?.dotTicksV47 ?? []) {
      if (dt.damage <= 0) continue;
      dotByTarget.set(dt.targetId, (dotByTarget.get(dt.targetId) ?? 0) + dt.damage);
      this.popAgg.ingest({
        battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: dt.targetId,
        category: 'dot_natural', subtype: mapElementToDotSubtype(dt.element),
        rawAmount: dt.damage, pos: resolveTargetCoord(dt.targetId),
      }, nowMs);
    }
    const { byTarget: burstByTarget, hasLossyDetonate } = collectBurstTagsForFrame(world, input.events);
    let gearVfxSpawned = 0;
    const rawHitsByDotTarget = new Map<string, number>();
    for (const hit of effects?.hits ?? []) {
      if (hit.damage <= 0) continue;
      if (hit.source === 'dot') {
        rawHitsByDotTarget.set(hit.targetId, (rawHitsByDotTarget.get(hit.targetId) ?? 0) + hit.damage);
        continue;
      }
      const cls = classifyHitToPopV48(hit, burstByTarget, hasLossyDetonate);
      const pos = resolveTargetCoord(hit.targetId);
      this.popAgg.ingest({
        battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: hit.targetId,
        category: cls.category, subtype: cls.subtype, rawAmount: hit.damage,
        isCrit: Boolean(hit.isCritV48), allySourceTag: cls.allyTag, pos,
      }, nowMs);
      this.triggerUnitHitFlash(hit.targetId, nowMs, input.lowFxMode, input.tier);
      if (cls.category === 'gear_proc' && gearVfxSpawned < budget.maxGearVfx && input.onGearProcVfx) {
        const vKey = GEAR_EFFECT_TO_VFX_KEY_V48[cls.subtype];
        if (vKey) { gearVfxSpawned += 1; input.onGearProcVfx(vKey, pos); }
      }
    }
    for (const [tid, totalDot] of rawHitsByDotTarget.entries()) {
      const rem = totalDot - (dotByTarget.get(tid) ?? 0);
      if (rem > 1e-8) {
        this.popAgg.ingest({
          battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: tid,
          category: 'dot_natural', subtype: 'burn', rawAmount: rem, pos: resolveTargetCoord(tid),
        }, nowMs);
      }
    }
    if (input.hostMercHit && input.hostMercHit.damage > 0) {
      const mp = resolveTargetCoord(input.hostMercHit.targetId);
      this.popAgg.ingest({
        battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: input.hostMercHit.targetId,
        category: 'ally_subentity', subtype: 'ally_merged', rawAmount: input.hostMercHit.damage,
        allySourceTag: 'mercenary', pos: mp,
      }, nowMs);
      this.triggerUnitHitFlash(input.hostMercHit.targetId, nowMs, input.lowFxMode, input.tier);
    }
    this.ingestVitalFacts(world, effects, input.heroCoord, input.hostEffectiveHeal ?? 0, nowMs);
  }

  private ingestVitalFacts(
    world: SimBattleWorldV4,
    effects: IndependentEffectsV4 | undefined,
    heroCoord: TargetCoordV48,
    hostEffectiveHeal: number,
    nowMs: number,
  ): void {
    let sawLifePayInVital = false;
    for (const ve of effects?.vitalEventsV48 ?? []) {
      if (ve.rawAmount <= 0) continue;
      if (ve.outcomeKind === 'effective_heal') {
        this.popAgg.ingest({
          battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: 'hero',
          category: 'hero_vital', subtype: 'heal', rawAmount: ve.rawAmount, pos: heroCoord,
        }, nowMs);
      } else if (ve.outcomeKind === 'life_pay') {
        sawLifePayInVital = true;
        this.popAgg.ingest({
          battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: 'hero',
          category: 'hero_vital', subtype: 'life_pay', rawAmount: ve.rawAmount, pos: heroCoord,
        }, nowMs);
      }
    }
    if (!sawLifePayInVital && this.lastLedgerFrame !== world.frame) {
      this.lastLedgerFrame = world.frame;
      for (const rec of world.resourceLedger) {
        if (rec.frame !== world.frame || rec.resource !== 'life') continue;
        const delta = rec.after - rec.before;
        if (Math.abs(delta) <= 0.5) continue;
        this.popAgg.ingest({
          battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: 'hero',
          category: 'hero_vital', subtype: delta < 0 ? 'life_pay' : 'heal', rawAmount: Math.abs(delta), pos: heroCoord,
        }, nowMs);
      }
    }
    if (hostEffectiveHeal > 0.5) {
      this.popAgg.ingest({
        battleId: this.battleId, waveSeq: this.waveSeq, frame: world.frame, targetId: 'hero',
        category: 'hero_vital', subtype: 'heal', rawAmount: hostEffectiveHeal, pos: heroCoord,
      }, nowMs);
    }
  }

  stepVisualFrame(params: StageFrameStepInputV48): {
    readonly heroSnap: UnitCadenceSnapshotV48 | null;
    readonly mercSnap: UnitCadenceSnapshotV48 | null;
  } {
    if (params.nowMs > this.lastNowMs) this.lastNowMs = params.nowMs;
    if (params.documentHidden) {
      this.wasHidden = true;
      return { heroSnap: this.heroSnap, mercSnap: this.mercSnap };
    }
    const resumed = this.wasHidden;
    this.wasHidden = false;
    if (!this.feedbackEnabled || params.tier === 'text_gothic') {
      return { heroSnap: null, mercSnap: null };
    }
    this.popAgg.configure({ speed: params.speed, viewportWidthPx: params.viewportWidthPx });
    this.popAgg.advanceClock(params.nowMs);
    this.cadence.switchVisualStyle(params.tier);
    const leadX = params.leadEnemy?.x ?? null, leadLane = params.leadEnemy?.lane ?? null;
    const units = [{
      unitId: 'hero', masteryRouteKey: params.routeKey, formationX: params.heroFormationX,
      formationLane: params.heroFormationLane, hasLivingEnemies: params.hasLivingEnemies,
      leadEnemyX: leadX, leadEnemyLane: leadLane,
      startedActions: this.pendingHeroActions.splice(0), accentEvents: this.pendingAccents.splice(0),
    }];
    if (params.mercFormation?.alive) {
      units.push({
        unitId: 'merc', masteryRouteKey: params.mercFormation.isMelee ? '4A' : '7A',
        formationX: params.mercFormation.x, formationLane: params.mercFormation.lane,
        hasLivingEnemies: params.hasLivingEnemies, leadEnemyX: leadX, leadEnemyLane: leadLane,
        startedActions: this.pendingMercActions.splice(0), accentEvents: [],
      });
    } else this.pendingMercActions.length = 0;
    const snaps = this.cadence.step({
      dtMs: resumed ? 0 : params.dtMs, speed: params.speed, paused: params.paused,
      resumedFromBackground: resumed, mergeEnabled: this.mergeEnabled, units,
    });
    this.heroSnap = snaps.get('hero') ?? null;
    this.mercSnap = params.mercFormation?.alive ? (snaps.get('merc') ?? null) : null;
    return { heroSnap: this.heroSnap, mercSnap: this.mercSnap };
  }
}
