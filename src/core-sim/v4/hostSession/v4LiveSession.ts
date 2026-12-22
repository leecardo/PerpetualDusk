/**
 * PerpetualDusk V4 · Pure Zero-DOM Live Session Controller
 * Binds V4 domain session state, live SimBattleWorldV4 stepping, town respec atomic commits,
 * offline same-kernel settlement, and Grail/Codex bidirectional navigation context.
 */

import type {
  CharacterBuildSpecV4,
  ChronicleSaveEnvelopeV4,
  PrimarySlotIdV4,
  SaveDomainV4,
  StageProjectionV4,
  TelemetryProjectionV4,
} from '../contracts/index.js';
import type { EquipmentInstanceV4 } from '../economy/fpWorkshop.js';
import { commitIntentV4 } from '../economy/intentRouter.js';
import { getItemBaseByIdV4 } from '../economy/itemBasesV4.js';
import { provisionDeterministicNormalKitV4 } from '../economy/normalAcquisition.js';
import { createNewSessionStateV4, type V4DomainSessionState } from '../economy/saveProtocol.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import {
  evaluateEffectiveClawBodyPhysV43,
  resolveBaseDifficultyLeechMultV43,
} from '../foundation/softCurves.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { deriveAttributesAndPoolsV4 } from '../progression/attributesAndCommand.js';
import type { IndependentEffectsV4 } from '../runtime/frameCombatResolution.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { refreshInheritanceGearBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryInheritanceRuntime.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { createInitialBattleWorldV4, stepFrameV4, type SimBattleWorldV4, type HostSkillChoiceV4 } from '../runtime/frameStepper.js';
import { runFramesContinuousV4 } from '../runtime/offlineRunner.js';
import { syncActiveCompanionStatsOnLoadoutChangeV43 } from '../runtime/summonSyncV43.js';
import { exportTriggerTelemetryV4 } from '../runtime/triggerEngine.js';
import {
  extractCarrierLocalSpeedsV43,
  type CompiledLoadoutSnapshotV41,
  type V41LiveSession,
} from '../itemization/index.js';
import { syncEquipmentEffectsV41 } from '../itemization/loadoutConservationV41.js';
import { evaluateV4BuildPreviewPanel, type V4BuildPreviewPanelModel } from '../uiProjection/buildPreviewAndMarginal.js';
import { computeSyncedV4BuildFromHostSlotV4 } from './v41BuildSyncHelperV4.js';

let _v41SessionAccessor: () => V41LiveSession | null = () => null;
export function bindV41SessionAccessorForLiveWorldV4(getter: () => V41LiveSession | null): void {
  _v41SessionAccessor = getter;
}

export interface IV4SessionPersistencePort {
  readonly backendName: string;
  readEnvelope(accountId: string, domain: SaveDomainV4, slotId: string): Promise<ChronicleSaveEnvelopeV4 | null>;
  writeEnvelopeCas(
    draft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    expectedRev: number,
  ): Promise<{ readonly ok: boolean; readonly currentRev: number }>;
}

export interface GrailCodexJumpStateV4 {
  readonly activeDestination: 'build' | 'grail' | 'codex';
  readonly focusMasteryId: string;
  readonly focusBaseKind: string;
  readonly returnSubTab: 'overview' | 'skills' | 'details' | 'tactics';
}

function createDefaultStarterBuild(): CharacterBuildSpecV4 {
  const sec3A = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === '3A')!;
  const pair13 = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
    (p) => p.primaryClassId === 'c1_elementalist' && p.secondaryClassId === 'c3_astromancer',
  )!;
  return {
    level: 33,
    normalMilestonesCleared: 5,
    primaryClassId: 'c1_elementalist',
    primaryMasteryId: '1A',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 },
    branchChoice: 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c3_astromancer',
      secondaryMasteryId: '3A',
      resonanceChoiceId: sec3A.resonanceChoices[0]?.choiceId,
      transmutationChannels: sec3A.transmutationChannels[0]
        ? [{ channelId: sec3A.transmutationChannels[0].channelId, points: 3 }]
        : [],
      inheritanceChoiceId: sec3A.inheritanceChoices[0]?.choiceId,
      keystoneAdaptationId: pair13.pairId,
    },
    secondaryPoints: { r: 4, t: 3, inh: 5, k: 4 },
    allocatedAttributes: { str: 30, dex: 30, vit: 60, ene: 40 },
    activeSlotReplacements: [],
  };
}

function syncWorldHeroCarriersFromV41Snapshot(world: SimBattleWorldV4, snap: CompiledLoadoutSnapshotV41): void {
  const h = world.hero;
  const lvl = Math.max(1, world.build.level);
  const main = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier : undefined;
  const off = snap.offHandCarrier?.actionBaseKind === 'W' ? snap.offHandCarrier : undefined;
  const shield = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : undefined;
  h.dualWieldWeapons = Boolean(main && off);
  h.globalCritChance = snap.globalCritChance;
  h.globalCritMultiBonus = snap.globalCritMultiBonus;
  h.weaponMainCrit = 0.05 + (main?.localCritChance ?? 0);
  h.weaponOffCrit = 0.05 + (off?.localCritChance ?? 0);
  h.weaponMainPhys = main?.basePhys ?? 8 + lvl * 2.2;
  h.weaponMainLocalEd = main?.localEd ?? 0;
  h.weaponMainLocalFlat = main?.localFlat;
  h.weaponMainLocalFlatLight = main?.localFlat[3] ?? 0;
  h.weaponOffPhys = off?.basePhys ?? 8 + lvl * 2.2;
  h.weaponOffLocalEd = off?.localEd ?? 0;
  h.weaponOffLocalFlat = off?.localFlat;
  h.weaponOffLocalFlatFire = off?.localFlat[1] ?? 0;
  h.equippedShieldPhys = shield?.basePhys ?? 10 + lvl * 1.6;
  h.equippedShieldLocalEd = shield?.localEd ?? 0;
  h.shieldFlat = shield?.localFlat;
  h.equippedBootPhys = snap.bootCarrier?.baseKickPhys ?? 12 + lvl * 2;
  h.equippedBootLocalEd = snap.bootCarrier?.localBootEd ?? 0;
  h.bootFlat = snap.bootCarrier?.localBootFlat;
  h.clawBodyOverride = evaluateEffectiveClawBodyPhysV43(lvl, snap.clawBodyScale, 0);
  h.bodyFlat = snap.clawBodyFlat;
}

const _worldSyncMemoV43 = new WeakMap<SimBattleWorldV4, {
  snap: CompiledLoadoutSnapshotV41;
  compKey: string;
  activeAuraId: string | null;
  level: number;
  difficulty: string;
  companionsLen: number;
}>();

function syncWorldHeroFromV41Snapshot(world: SimBattleWorldV4, force = false): void {
  const v41 = _v41SessionAccessor();
  if (!v41) return;
  const snap = v41.getCompiledLoadout();
  const sess = v41.getSession();
  const compKey = typeof v41.getCompilationKeyV43 === 'function' ? v41.getCompilationKeyV43() : '';
  const h = world.hero;
  const curAura = h.activeAuraId ?? null;
  const curDiff = sess?.difficulty ?? 'normal';
  const prev = _worldSyncMemoV43.get(world);
  if (!force && prev && prev.snap === snap && prev.compKey === compKey && prev.activeAuraId === curAura
    && prev.level === world.build.level && prev.difficulty === curDiff && prev.companionsLen === world.companions.length) {
    if (h.reservedMana > 0) h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
    return;
  }
  h.maxLife = Math.max(60, Math.round(snap.maxLife));
  h.maxMana = Math.max(30, Math.round(snap.maxMana));
  h.manaRegenPerSec = Math.max(1, snap.manaRegenPerSec);
  h.lifeRegenPerSec = Math.max(0, snap.lifeRegenPerSec);
  h.liveArmor = Math.max(0, Math.round(snap.liveArmor));
  h.physDrPct = snap.physDrPct;
  h.physVuln = snap.physVuln;
  h.dodgeChance = snap.dodgeChance;
  if (snap.weaponParryChance !== h.gearParryChance) h.weaponParryChance = h.gearParryChance = snap.weaponParryChance;
  const block = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.blockChance : 0;
  if (block !== h.gearBlockChance) h.shieldBlockChance = h.gearBlockChance = block;
  if (snap.manaShieldRatio !== h.gearManaShieldRatio) h.manaShieldRatio = h.gearManaShieldRatio = snap.manaShieldRatio;
  syncEquipmentEffectsV41(world, snap);
  const speeds = extractCarrierLocalSpeedsV43(snap.mainHandCarrier, snap.offHandCarrier, snap.bootCarrier);
  h.globalIasPct = snap.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = snap.deploySpeedPct;
  h.globalFcrPct = snap.globalFcrPct;
  h.globalFhrPct = snap.globalFhrPct;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, snap.manaReservationEfficiency ?? 0));
  if (h.activeAuraId) {
    const baseRatio = h.activeAuraId === 'sec_5a_blessing' ? 0.15 : 0.20;
    h.reservedMana = Math.floor(h.maxMana * baseRatio * (1 - h.manaReservationEfficiency));
    h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
  }
  h.commandPerm = snap.commandPerm;
  h.summonCap = Math.max(4, snap.summonCap);
  h.summonDamageInc = snap.summonDamageInc;
  h.summonIasPct = snap.summonIasPct;
  h.summonLifeInc = snap.summonLifeInc;
  h.constructCap = Math.max(3, snap.constructCap);
  h.softSkills = snap.softSkills;
  h.sunderAuthorized = snap.sunderAuthorizedMask;
  h.sourcePenetration = snap.sourcePenetration;
  h.spellAddedFlat = snap.spellAddedFlat;
  h.globalIncByElement = snap.globalIncByElement;
  h.stage2Conversions = snap.stage2Conversions;
  h.effectiveResistances = snap.effectiveResistances;
  h.maxResCaps = snap.maxResCaps;
  h.finalPermStats = snap.heroWear.finalPermStats;
  const leechMult = resolveBaseDifficultyLeechMultV43(v41.getSession()?.difficulty);
  h.attackLeechRate = (Math.max(0, snap.lifeLeechPct) / 100) * 0.35 * leechMult;
  h.manaLeechRate = (Math.max(0, snap.manaLeechPct) / 100) * 0.22;
  h.lifeOnHitFlat = Math.max(0, snap.lifeOnHit);
  h.v41DefenseWired = true;
  syncWorldHeroCarriersFromV41Snapshot(world, snap);
  if (world.build.secondary.kind !== 'none') {
    const passives = evaluateWorldSecondaryPassivesV43(world);
    h.manaRegenPerSec += passives.resonanceManaRegenFlat;
    h.lifeRegenPerSec += passives.resonanceLifeRegenFlat;
    h.physDrPct = Math.min(0.5, h.physDrPct + passives.pressureMitigationBonus);
    if (passives.stage3ConversionEdges.length > 0) h.stage3Conversions = [...passives.stage3ConversionEdges];
    refreshInheritanceGearBonusesV4(world, evaluateSkillPoolsV4(world.build, h.softSkills));
  }
  syncActiveCompanionStatsOnLoadoutChangeV43(world);
  _worldSyncMemoV43.set(world, {
    snap, compKey, activeAuraId: h.activeAuraId ?? null, level: world.build.level, difficulty: curDiff, companionsLen: world.companions.length,
  });
}

function createDeterministicEquippedForMastery(masteryId: string, level: number) {
  const kit = provisionDeterministicNormalKitV4(masteryId, 5);
  const mhBase = getItemBaseByIdV4(kit.mainHandBaseId);
  const btBase = getItemBaseByIdV4(kit.bootBaseId);
  const out: Record<string, EquipmentInstanceV4> = {};
  if (mhBase) {
    out.mainHand = {
      itemUid: `v4_eq_mh_${masteryId}`,
      baseId: mhBase.baseId,
      itemLevel: level,
      rarity: 'magic',
      remainingFp: 18, maxInitialFp: 18, totalGoldInvested: 0, totalDustInvested: 0,
      affixes: [],
      corrupted: false,
      isNaturalT0: false,
    };
  }
  if (btBase) {
    out.boots = {
      itemUid: `v4_eq_bt_${masteryId}`,
      baseId: btBase.baseId,
      itemLevel: level,
      rarity: 'magic',
      remainingFp: 18, maxInitialFp: 18, totalGoldInvested: 0, totalDustInvested: 0,
      affixes: [],
      corrupted: false,
      isNaturalT0: false,
    };
  }
  return out;
}

function createFreshWorldForBuild(build: CharacterBuildSpecV4, seed: number): SimBattleWorldV4 {
  return createInitialBattleWorldV4({
    build,
    rng: createRngStreamsV4(seed),
    enemies: [
      {
        id: 'v4_live_pack_0', x: 3.4, y: 0, life: 2400, maxLife: 2400, isEliteOrBoss: false,
        resistances: [15, 15, 15, 15, 15, 15], ailments: [], attackDamage: 14, attackIntervalFrames: 25, deathSettled: false,
      },
      {
        id: 'v4_live_pack_1', x: 4.2, y: 1, life: 4200, maxLife: 4200, isEliteOrBoss: true,
        resistances: [20, 20, 20, 20, 20, 20], ailments: [], attackDamage: 20, attackIntervalFrames: 24, deathSettled: false,
      },
    ],
    triggers: [
      {
        triggerId: 'v4_starter_arc_proc', ownerId: 'hero', sourceSlotOrder: 1,
        hook: 'on_effective_hit', allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1,
        personalIcdFrames: 10, independentManaCost: 3, baseChance: 0.45, damageScalar: 28, element: 'light',
      },
    ],
  });
}

function createDefaultDomainSession(accountId: string, domain: SaveDomainV4, buildOverride?: CharacterBuildSpecV4): V4DomainSessionState {
  const build = buildOverride ?? createDefaultStarterBuild();
  const derived = deriveAttributesAndPoolsV4({ level: build.level, allocated: build.allocatedAttributes });
  const baseSession = createNewSessionStateV4({
    accountId,
    domain,
    slotId: `v4_${domain}_slot_1`,
    build,
    runtime: {
      schemaVersion: '4.0.0',
      frame: 0,
      life: derived.maxLife,
      maxLife: derived.maxLife,
      mana: derived.maxMana,
      maxMana: derived.maxMana,
      shield: 0,
      reservedMana: 0,
      rng: createRngStreamsV4(domain === 'expert' ? 0x4e790001 : 0x4e010001),
      selfBurnState: 'INACTIVE',
      skillCooldownEndFrames: {},
      triggerIcdEndFrames: {},
      triggerWindowFrames: [],
    },
  });
  return {
    ...baseSession,
    equippedBySlot: createDeterministicEquippedForMastery(build.primaryMasteryId, build.level),
  };
}

export class V4LiveRuntimeSession {
  readonly accountId: string;
  readonly registry = V4_STATIC_REGISTRY_BUNDLE;
  private readonly port: IV4SessionPersistencePort | null;
  private activeDomain: SaveDomainV4 = 'normal';
  private previewSlot: PrimarySlotIdV4 = 'P';
  private waveCounter = 1;
  private lastTelemetry: TelemetryProjectionV4 | null = null;
  private lastStage: StageProjectionV4 | null = null;
  private jumpState: GrailCodexJumpStateV4 = {
    activeDestination: 'build',
    focusMasteryId: '1A',
    focusBaseKind: 'S',
    returnSubTab: 'details',
  };
  private sessions: Record<SaveDomainV4, V4DomainSessionState>;
  private liveWorld: SimBattleWorldV4;

  constructor(params: { readonly accountId: string; readonly port?: IV4SessionPersistencePort | null }) {
    this.accountId = params.accountId;
    this.port = params.port ?? null;
    this.sessions = {
      normal: createDefaultDomainSession(params.accountId, 'normal'),
      expert: createDefaultDomainSession(params.accountId, 'expert'),
    };
    this.liveWorld = createFreshWorldForBuild(this.sessions.normal.build, 0x4e010001);
  }

  getActiveDomain(): SaveDomainV4 {
    return this.activeDomain;
  }

  setActiveDomain(domain: SaveDomainV4): void {
    this.activeDomain = domain;
    this.liveWorld = createFreshWorldForBuild(this.sessions[domain].build, 0x4e010001 + this.sessions[domain].rev);
  }

  syncFromShellSlot(slot: any): void {
    if (!slot || slot.isStandbyPreview) return;
    const domain: SaveDomainV4 = slot.realm === 'hardcore' ? 'expert' : 'normal';
    this.activeDomain = domain;
    const prevSess = this.sessions[domain];
    const v41 = _v41SessionAccessor();
    const baseBuild = v41 ? v41.getSession().build : prevSess.build;
    const nextBuild = computeSyncedV4BuildFromHostSlotV4(slot, baseBuild).nextBuild;
    const freshSess = createDefaultDomainSession(this.accountId, domain, nextBuild);
    this.sessions[domain] = {
      ...freshSess,
      slotId: typeof slot.slotId === 'string' && slot.slotId ? slot.slotId : freshSess.slotId,
      rev: prevSess.rev,
      inExpedition: false,
    };
    this.liveWorld = createFreshWorldForBuild(nextBuild, 0x4e010001 + prevSess.rev + 1);
    syncWorldHeroFromV41Snapshot(this.liveWorld);
  }

  refreshShellBuild(slot: any): void {
    if (!slot || slot.isStandbyPreview) return;
    const world = this.liveWorld;
    const { nextBuild, changed, errors } = computeSyncedV4BuildFromHostSlotV4(slot, world.build);
    if (!changed || errors.length) return;
    const current = this.sessions[this.activeDomain];
    this.sessions[this.activeDomain] = { ...current, build: nextBuild };
    // Rebuild mastery state, never replace the current wave or rewind its RNG/clock.
    const fresh = createFreshWorldForBuild(nextBuild, 1);
    world.build = nextBuild;
    world.hero = fresh.hero;
    world.keystoneConfig = fresh.keystoneConfig;
    world.companions = fresh.companions;
    world.triggers = fresh.triggers;
    world.activeAction = null;
    world.persistentObjects.length = 0;
    syncWorldHeroFromV41Snapshot(world);
  }

  advanceLiveLevel(level: number): void {
    const current = this.sessions[this.activeDomain];
    const build = { ...this.liveWorld.build, level };
    this.sessions[this.activeDomain] = { ...current, build };
    this.liveWorld.build = build;
    syncActiveCompanionStatsOnLoadoutChangeV43(this.liveWorld);
  }

  syncLoadoutToLiveWorld(): void {
    syncWorldHeroFromV41Snapshot(this.liveWorld);
  }

  getDomainSnapshot(domain: SaveDomainV4 = this.activeDomain): V4DomainSessionState {
    return this.sessions[domain];
  }

  getLiveWorld(): SimBattleWorldV4 {
    return this.liveWorld;
  }

  getLastStageProjection(): StageProjectionV4 | null {
    return this.lastStage;
  }

  getLastTelemetry(): TelemetryProjectionV4 | null {
    return this.lastTelemetry;
  }

  setPreviewSlot(slot: PrimarySlotIdV4): void {
    this.previewSlot = slot;
  }

  getJumpState(): GrailCodexJumpStateV4 {
    return this.jumpState;
  }

  navigateGrailCodex(destination: 'build' | 'grail' | 'codex', returnSubTab: GrailCodexJumpStateV4['returnSubTab'] = 'details'): GrailCodexJumpStateV4 {
    const preview = this.getBuildPreviewModel();
    this.jumpState = {
      activeDestination: destination,
      focusMasteryId: preview.grailCodexLinks.primaryMasteryId,
      focusBaseKind: preview.grailCodexLinks.activeBaseKind,
      returnSubTab,
    };
    return this.jumpState;
  }

  getBuildPreviewModel(): V4BuildPreviewPanelModel {
    const sess = this.sessions[this.activeDomain];
    const v41 = _v41SessionAccessor();
    const v41Sess = v41?.getSession();
    const v41Catalog = v41?.getCatalog();
    const activeBuild = v41Sess?.build ?? sess.build;
    const v41Snap = v41?.getCompiledLoadout();
    const permGear = v41Snap
      ? {
          str: Math.max(0, v41Snap.heroWear.finalPermStats.str - (10 + activeBuild.allocatedAttributes.str)),
          dex: Math.max(0, v41Snap.heroWear.finalPermStats.dex - (10 + activeBuild.allocatedAttributes.dex)),
          vit: Math.max(0, v41Snap.heroWear.finalPermStats.vit - (10 + activeBuild.allocatedAttributes.vit)),
          ene: Math.max(0, v41Snap.heroWear.finalPermStats.ene - (10 + activeBuild.allocatedAttributes.ene)),
        }
      : undefined;
    const v41Mh = v41Sess?.equippedBySlot.mainHand;
    const v41MhBase = v41Mh && v41Catalog ? v41Catalog.getBaseById(v41Mh.baseId) : undefined;
    const mhBase = v41MhBase ?? (sess.equippedBySlot.mainHand ? getItemBaseByIdV4(sess.equippedBySlot.mainHand.baseId) : undefined);
    const v41Oh = v41Sess?.equippedBySlot.offHand;
    const v41OhBase = v41Oh && v41Catalog ? v41Catalog.getBaseById(v41Oh.baseId) : undefined;
    const v41Bt = v41Sess?.equippedBySlot.boots;
    const v41BtBase = v41Bt && v41Catalog ? v41Catalog.getBaseById(v41Bt.baseId) : undefined;
    return evaluateV4BuildPreviewPanel({
      compileInput: {
        build: activeBuild,
        permGear,
        loadout: {
          mainHand: mhBase
            ? {
                itemId: v41Mh?.itemUid ?? sess.equippedBySlot.mainHand?.itemUid ?? 'mh',
                slotKind: 'weapon',
                category: mhBase.category as any,
                twoHanded: mhBase.twoHanded,
                basePhys: mhBase.basePhys,
              }
            : undefined,
          offHand: v41Oh && v41OhBase
            ? {
                itemId: v41Oh.itemUid,
                slotKind: (v41OhBase.category.includes('shield') || v41OhBase.category === 'quiver' || v41OhBase.category === 'caster_focus') ? 'offhand' : 'weapon',
                category: v41OhBase.category as any,
                twoHanded: false,
                basePhys: v41OhBase.basePhys,
              }
            : undefined,
          boots: v41Bt && v41BtBase
            ? {
                itemId: v41Bt.itemUid,
                bootStyle: v41BtBase.category === 'iron_boot' ? 'iron_boot' : 'light_boot',
                baseKickPhys: v41BtBase.basePhys,
              }
            : undefined,
        },
        hasCompanionOrMercenaryConfigured: true,
      },
      previewSlot: this.previewSlot,
      triggerCounters: exportTriggerTelemetryV4(this.liveWorld.triggerBook),
      inExpedition: sess.inExpedition,
      currentRev: v41Sess?.rev ?? sess.rev,
      grailLedger: sess.grail,
    });
  }

  stepLiveFrame(emitStage = true, waveOwner: 'session' | 'shell' = 'session', choose?: HostSkillChoiceV4): { readonly stage: StageProjectionV4 | null; readonly telemetry: TelemetryProjectionV4; readonly effects?: IndependentEffectsV4 } {
    if (waveOwner === 'session' && !this.liveWorld.enemies.some((e) => e.life > 0)) {
      this.waveCounter += 1;
      this.liveWorld.enemies = [
        {
          id: `v4_w${this.waveCounter}_0`, x: 3.4, y: 0, life: 2400 + this.waveCounter * 80, maxLife: 2400 + this.waveCounter * 80,
          resistances: [15, 15, 15, 15, 15, 15], ailments: [], attackDamage: 14, attackIntervalFrames: 25, deathSettled: false,
        },
      ];
    }
    const effects: IndependentEffectsV4 | undefined = waveOwner === 'shell' ? { hits: [] } : undefined;
    const res = stepFrameV4(this.liveWorld, { emitStageProjection: emitStage, shellEffects: effects, choose });
    this.lastStage = res.stage;
    this.lastTelemetry = res.telemetry;
    return { stage: res.stage, telemetry: res.telemetry, effects };
  }

  settleOfflineFrames(framesToAdvance: number): { readonly framesSettled: number; readonly xpGained: number; readonly lootDropsCount: number } {
    const clamped = Math.max(0, Math.min(720000, Math.floor(framesToAdvance)));
    const xpBefore = this.liveWorld.xpGained;
    const lootBefore = this.liveWorld.lootDropsCount;
    runFramesContinuousV4(this.liveWorld, clamped, false);
    return {
      framesSettled: clamped,
      xpGained: this.liveWorld.xpGained - xpBefore,
      lootDropsCount: this.liveWorld.lootDropsCount - lootBefore,
    };
  }

  async commitTownRespecToStarterClean(): Promise<{ readonly ok: boolean; readonly errorCode?: string; readonly newRev: number }> {
    const sess = this.sessions[this.activeDomain];
    const resetBuild: CharacterBuildSpecV4 = {
      ...sess.build,
      primaryPoints: { P: 1, Q: 0, T: 0, U: 0 },
      branchChoice: 'none',
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      secondary: {
        kind: 'none',
        transmutationChannels: [],
      },
      allocatedAttributes: sess.build.allocatedAttributes,
      activeSlotReplacements: [],
    };
    return this.commitTownBuildUpdate(resetBuild);
  }

  async commitTownBuildUpdate(nextBuild: CharacterBuildSpecV4): Promise<{ readonly ok: boolean; readonly errorCode?: string; readonly newRev: number }> {
    const sess = this.sessions[this.activeDomain];
    const committed = commitIntentV4(sess, {
      kind: 'town_update_build',
      expectedRev: sess.rev,
      nextBuild,
    });
    if (!committed.ok || !committed.committedSession || !committed.envelopeDraft) {
      return { ok: false, errorCode: committed.errorCode ?? 'COMMIT_REJECTED', newRev: sess.rev };
    }
    this.sessions[this.activeDomain] = committed.committedSession;
    this.liveWorld = createFreshWorldForBuild(committed.committedSession.build, 0x4e010001 + committed.committedSession.rev);
    if (this.port) {
      await this.port.writeEnvelopeCas(committed.envelopeDraft, sess.rev);
    }
    return { ok: true, newRev: committed.committedSession.rev };
  }
}
