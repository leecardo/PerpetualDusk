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
import { commitIntentV4 } from '../economy/intentRouter.js';
import { getItemBaseByIdV4 } from '../economy/itemBasesV4.js';
import { provisionDeterministicNormalKitV4 } from '../economy/normalAcquisition.js';
import { createNewSessionStateV4, type V4DomainSessionState } from '../economy/saveProtocol.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { deriveAttributesAndPoolsV4 } from '../progression/attributesAndCommand.js';
import { createInitialBattleWorldV4, stepFrameV4, type SimBattleWorldV4 } from '../runtime/frameStepper.js';
import { runFramesContinuousV4 } from '../runtime/offlineRunner.js';
import { exportTriggerTelemetryV4 } from '../runtime/triggerEngine.js';
import { evaluateV4BuildPreviewPanel, type V4BuildPreviewPanelModel } from '../uiProjection/buildPreviewAndMarginal.js';
import { UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';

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

function buildSpecFromShellSlot(slot: any): CharacterBuildSpecV4 {
  const priKey = (slot?.primaryMastery as LegacyUiMasteryKey) || 'storm_sorcery';
  const secKey = (slot?.secondaryMastery as LegacyUiMasteryKey) || 'horadric_arcanist';
  const priClass = UI_KEY_TO_V4_CLASS_ID[priKey] ?? 'c1_elementalist';
  const rawSecClass = UI_KEY_TO_V4_CLASS_ID[secKey] ?? 'c3_astromancer';
  const secClass = rawSecClass === priClass ? (priClass === 'c1_elementalist' ? 'c3_astromancer' : 'c1_elementalist') : rawSecClass;
  const doc = slot?.charBuild?.doctrine === 'B' ? 'B' : 'A';
  const secDoc = slot?.charBuild?.secDoctrine === 'B' ? 'B' : 'A';
  const priNum = priClass.slice(1, 2);
  const secNum = secClass.slice(1, 2);
  const priMasteryId = `${priNum}${doc}` as CharacterBuildSpecV4['primaryMasteryId'];
  const secMasteryId = `${secNum}${secDoc}` as any;
  const secDef = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === secMasteryId)
    ?? V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries[0];
  const pairDef = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
    (p) => p.primaryClassId === priClass && p.secondaryClassId === secClass,
  );
  const level = Math.max(1, Math.min(99, Number(slot?.level || 1)));
  const isLv1 = level <= 2;
  return {
    level,
    normalMilestonesCleared: level >= 30 ? 5 : 0,
    primaryClassId: priClass,
    primaryMasteryId: priMasteryId,
    primaryPoints: isLv1 ? { P: 1, Q: 0, T: 0, U: 0 } : { P: 12, Q: 10, T: 4, U: 4 },
    branchChoice: isLv1 ? 'none' : 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: secClass,
      secondaryMasteryId: secDef.masteryId,
      resonanceChoiceId: secDef.resonanceChoices[0]?.choiceId,
      transmutationChannels: !isLv1 && secDef.transmutationChannels[0]
        ? [{ channelId: secDef.transmutationChannels[0].channelId, points: 2 }]
        : [],
      inheritanceChoiceId: secDef.inheritanceChoices[0]?.choiceId,
      keystoneAdaptationId: pairDef?.pairId,
    },
    secondaryPoints: isLv1 ? { r: 0, t: 0, inh: 0, k: 0 } : { r: 3, t: 2, inh: 3, k: 2 },
    allocatedAttributes: {
      str: Math.max(0, Number(slot?.charBuild?.str || 0)),
      dex: Math.max(0, Number(slot?.charBuild?.dex || 0)),
      vit: Math.max(0, Number(slot?.charBuild?.vit || 0)),
      ene: Math.max(0, Number(slot?.charBuild?.ene || 0)),
    },
    activeSlotReplacements: [],
  };
}

function createDeterministicEquippedForMastery(masteryId: string, level: number) {
  const kit = provisionDeterministicNormalKitV4(masteryId, 5);
  const mhBase = getItemBaseByIdV4(kit.mainHandBaseId);
  const btBase = getItemBaseByIdV4(kit.bootBaseId);
  const out: Record<string, any> = {};
  if (mhBase) {
    out.mainHand = {
      itemUid: `v4_eq_mh_${masteryId}`,
      baseId: mhBase.baseId,
      itemLevel: level,
      rarity: 'magic',
      remainingFp: 18,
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
      remainingFp: 18,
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
    const nextBuild = buildSpecFromShellSlot(slot);
    const prevSess = this.sessions[domain];
    const freshSess = createDefaultDomainSession(this.accountId, domain, nextBuild);
    this.sessions[domain] = {
      ...freshSess,
      slotId: typeof slot.slotId === 'string' && slot.slotId ? slot.slotId : freshSess.slotId,
      rev: prevSess.rev,
      inExpedition: false,
    };
    this.liveWorld = createFreshWorldForBuild(nextBuild, 0x4e010001 + prevSess.rev + 1);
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
    const mhBase = sess.equippedBySlot.mainHand ? getItemBaseByIdV4(sess.equippedBySlot.mainHand.baseId) : undefined;
    return evaluateV4BuildPreviewPanel({
      compileInput: {
        build: sess.build,
        loadout: mhBase
          ? {
              mainHand: {
                itemId: sess.equippedBySlot.mainHand.itemUid,
                slotKind: 'weapon',
                category: mhBase.category as any,
                twoHanded: mhBase.twoHanded,
                basePhys: mhBase.basePhys,
              },
            }
          : undefined,
        hasCompanionOrMercenaryConfigured: true,
      },
      previewSlot: this.previewSlot,
      triggerCounters: exportTriggerTelemetryV4(this.liveWorld.triggerBook),
      inExpedition: sess.inExpedition,
      currentRev: sess.rev,
      grailLedger: sess.grail,
    });
  }

  stepLiveFrame(emitStage = true): { readonly stage: StageProjectionV4 | null; readonly telemetry: TelemetryProjectionV4 } {
    if (!this.liveWorld.enemies.some((e) => e.life > 0)) {
      this.waveCounter += 1;
      this.liveWorld.enemies = [
        {
          id: `v4_w${this.waveCounter}_0`, x: 3.4, y: 0, life: 2400 + this.waveCounter * 80, maxLife: 2400 + this.waveCounter * 80,
          resistances: [15, 15, 15, 15, 15, 15], ailments: [], attackDamage: 14, attackIntervalFrames: 25, deathSettled: false,
        },
      ];
    }
    const res = stepFrameV4(this.liveWorld, { emitStageProjection: emitStage });
    this.lastStage = res.stage;
    this.lastTelemetry = res.telemetry;
    return { stage: res.stage, telemetry: res.telemetry };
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
