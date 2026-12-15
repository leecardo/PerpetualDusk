/**
 * PerpetualDusk V3 · Zero-DOM Live Runtime Session Coordinator (`src/core-sim/v3/liveRuntimeSession.ts`)
 *
 * Bridges authoritative V3 dual-domain persistence (`normal` / `expert` `DomainSnapshotV3`),
 * 72h 5-state transactional offline settlement (`settleDomainOfflineBatchTransactionalV3`),
 * Campfire Hall state machine (`CampfireHallStateMachineV3`), 8-layer navigation stack (`CrossPageLocationStackV3`),
 * and Pages 13–16 read-model/controller projections into a single Zero-DOM runtime session.
 */

import { BattleAnalyticsLedgerV3 } from './battleLedger';
import {
  CampfireHallStateMachineV3,
  type CampfireRosterSortModeV3,
} from './campfireAndRoster';
import {
  diagnosePage16GoalGapWithCodexV3,
  evaluateAttributePerturbationsV3,
  Page13CharacterControllerV3,
  Page14BattleControllerV3,
} from './combatProjectionsAndPerturbation';
import { DefinitionRegistryV3 } from './definitions';
import { recognizeOrResolveBuildGoalV3 } from './goalAndOptimizer';
import {
  buildPage15GrailReadModelV3,
  buildPage16FullCodexReadModelV3,
  CrossPageLocationStackV3,
  searchPage16FullCodexV3,
} from './grailAndCodexProjections';
import {
  commitIntentV3,
  type IV3DomainStoragePort,
} from './intentEngine';
import {
  buildS4FullDefinitionRegistryV3,
  type GrailVolumeIdV3,
} from './itemCatalog';
import { MASTERY_ORDER_V3 } from './masteryRoutes';
import {
  ensureDomainOfflineStateV3,
  readCommittedOfflineReportReadOnlyV3,
  recordForegroundHeartbeatWatermarkV3,
  type RunOfflineSettlementResultV3,
  settleDomainOfflineBatchTransactionalV3,
} from './offlineStateMachine';
import {
  calcLevelPointBudgetV3,
  MAX_HERO_LEVEL_V3,
  PRIMARY_SLOT_HARD_CAPS_V3,
} from './pointsAndPools';
import {
  decodeAndValidateBuildShareCodePD31V3,
  encodeBuildShareCodePD31V3,
} from './presetsAndTactics';
import type { DifficultyIdV3 } from './progressionAndLoot';
import {
  createFreshDomainSnapshotV3,
  deepCloneV3,
  signDomainSnapshotV3,
  validateDomainSnapshotV3,
} from './saveProtocol';
import {
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  type IntentFailureV3,
  type IntentV3,
  isIntentFailureV3,
  type MasteryIdV3,
  type OfflineSettlementReportV3,
  type RouteBranchV3,
  V3_CONTENT_REV_S7,
} from './types';

export interface V3LiveStoragePort extends IV3DomainStoragePort {
  readonly displayLabel?: string;
  init?(): Promise<boolean>;
  restoreFromVerifiedBackup?(
    accountId: string,
    domain: DomainIdV3
  ): Promise<
    | {
        ok: true;
        committedRev: number;
        snapshot: DomainSnapshotV3;
        persistent: boolean;
        persistenceNotice: string | null;
      }
    | IntentFailureV3
  >;
}

export interface ChronicleHostSlotMirrorV3 {
  slotId: string;
  heroName: string;
  level: number;
  xp: number;
  realm: 'softcore' | 'hardcore';
  seasonId?: string;
  startMode?: string;
  primaryMastery: string;
  secondaryMastery?: string | null;
  isFallenHardcore?: boolean;
  difficulty?: string;
  unlockedDifficulties?: string[];
  clearedDifficulties?: string[];
  hellTormentTier?: number;
  currentNodeId?: string;
  mercType?: string;
  charBuild?: {
    str?: number;
    dex?: number;
    vit?: number;
    ene?: number;
    doctrine?: string;
    secDoctrine?: string;
    priSkills?: number[];
    secSkills?: number[];
    respecTokens?: number;
  } | null;
}

export interface ChronicleHostRealmMirrorV3 {
  materials?: Record<string, number>;
  runes?: Record<string, number>;
  grailUniques?: string[];
  grailSets?: string[];
  grailRunewords?: string[];
  grailRunes?: string[];
}

export interface ChronicleHostSnapshotMirrorV3 {
  slots: ChronicleHostSlotMirrorV3[];
  realms: Record<string, ChronicleHostRealmMirrorV3>;
  activeSlotId: string;
}

export interface V3DomainLoadStateSummary {
  status: 'ok' | 'empty' | 'readonly_recovery' | 'load_error';
  backupSnapshot: DomainSnapshotV3 | null;
  reason?: string;
}

export interface V3LiveSessionBootSummary {
  initialized: boolean;
  accountId: string;
  activeDomain: DomainIdV3;
  activeSlotId: string | null;
  persistent: boolean;
  persistenceNotice: string | null;
  isReadOnly: boolean;
  domainStatuses: Record<DomainIdV3, V3DomainLoadStateSummary['status']>;
  settledOfflineReports: Record<DomainIdV3, OfflineSettlementReportV3 | null>;
}

export interface V3ChronicleHostPatchResult {
  hasV3PioneerData: boolean;
  activeDomain: DomainIdV3;
  activeSlotId: string | null;
  pioneerSlots: Array<{
    slotId: string;
    domain: DomainIdV3;
    realm: 'softcore' | 'hardcore';
    heroName: string;
    level: number;
    xp: number;
    primaryMastery: MasteryIdV3;
    secondaryMastery: MasteryIdV3 | null;
    doctrine: RouteBranchV3;
    secDoctrine: RouteBranchV3;
    allocatedAttrs: { str: number; dex: number; vit: number; ene: number };
    priSkills: [number, number, number, number, number, number];
    secSkills: [number, number, number, number];
    respecTokens: number;
    difficulty: DifficultyIdV3;
    hellTormentTier: 0 | 1 | 2 | 3;
    currentNodeDepth: number;
    isFallenHardcore: boolean;
    activeMercenaryId: 'act1_rogue' | 'act2_desert' | 'act3_ironwolf' | 'act5_barbarian';
    pendingExpertDanger: boolean;
  }>;
  pioneerRealms: Record<
    'softcore:pioneer_s1' | 'hardcore:pioneer_s1',
    {
      gold: number;
      materials: Record<string, number>;
      runes: Record<string, number>;
      unlockedGrailKeys: string[];
    }
  >;
}

const VALID_MASTERY_SET_V3 = new Set<string>(MASTERY_ORDER_V3);
const VALID_MERC_SET_V3 = new Set([
  'act1_rogue',
  'act2_desert',
  'act3_ironwolf',
  'act5_barbarian',
]);

function coerceMasteryIdV3(raw: unknown, fallback: MasteryIdV3 = 'storm_sorcery'): MasteryIdV3 {
  return typeof raw === 'string' && VALID_MASTERY_SET_V3.has(raw)
    ? (raw as MasteryIdV3)
    : fallback;
}

function mapLegacyNodeToV3MapId(rawNodeId: string | undefined): string {
  if (!rawNodeId) return 'D0';
  if (/^D([0-9]|1[0-5])$/.test(rawNodeId)) return rawNodeId;
  const m = /^d([0-9]|1[0-5])(?:_|$)/i.exec(rawNodeId);
  if (m) return `D${Number(m[1])}`;
  return 'D0';
}

function parseV3MapDepth(mapId: string | undefined): number {
  if (!mapId) return 0;
  const m = /^D([0-9]|1[0-5])$/.exec(mapId);
  return m ? Number(m[1]) : 0;
}

function sanitizeAsciiSlotId(raw: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_:-]/g, '_');
  return cleaned || 'slot_v3_1';
}

function toWallSec(nowWallClockMs: number): number {
  return Math.max(0, Math.floor(nowWallClockMs / 1000));
}

export class PerpetualDuskV3LiveSession {
  readonly accountId: string;
  readonly storage: V3LiveStoragePort;
  private _registry: DefinitionRegistryV3 | null;

  readonly campfire: CampfireHallStateMachineV3;
  readonly locationStack: CrossPageLocationStackV3;
  readonly page13: Page13CharacterControllerV3;
  readonly page14: Page14BattleControllerV3;
  readonly battleLedger: BattleAnalyticsLedgerV3;

  private _initialized = false;
  private _activeDomain: DomainIdV3 = 'normal';
  private _activeSlotId: string | null = null;
  private _syncingLock = false;

  private domainSnapshots: Record<DomainIdV3, DomainSnapshotV3>;
  private domainLoadStates: Record<DomainIdV3, V3DomainLoadStateSummary>;
  private lastOfflineResults: Record<DomainIdV3, RunOfflineSettlementResultV3 | null> = {
    normal: null,
    expert: null,
  };

  constructor(params: {
    storage: V3LiveStoragePort;
    accountId?: string;
    registry?: DefinitionRegistryV3;
    initialDomain?: DomainIdV3;
  }) {
    this.storage = params.storage;
    this.accountId =
      params.accountId && /^[a-zA-Z0-9_-]+$/.test(params.accountId)
        ? params.accountId
        : 'local_pioneer';
    this._registry = params.registry ?? null;
    this._activeDomain = params.initialDomain ?? 'normal';

    this.domainSnapshots = {
      normal: createFreshDomainSnapshotV3({
        accountId: this.accountId,
        domain: 'normal',
        masterSeed: 0x51a7c301,
        contentRev: V3_CONTENT_REV_S7,
      }),
      expert: createFreshDomainSnapshotV3({
        accountId: this.accountId,
        domain: 'expert',
        masterSeed: 0x73e9b503,
        contentRev: V3_CONTENT_REV_S7,
      }),
    };
    this.domainLoadStates = {
      normal: { status: 'empty', backupSnapshot: null },
      expert: { status: 'empty', backupSnapshot: null },
    };

    this.campfire = new CampfireHallStateMachineV3({
      accountId: this.accountId,
      initialDomain: this._activeDomain,
      allowIsolatedTestEnvInspection: false,
    });
    this.locationStack = new CrossPageLocationStackV3({
      domain: this._activeDomain,
      slotId: null,
      contentRev: V3_CONTENT_REV_S7,
      location: {
        page: 'battle',
        section: 'stage',
        entryKind: null,
        entryId: null,
        anchor: null,
        filter: {},
        scroll: 0,
        focusKey: null,
      },
    });
    this.page13 = new Page13CharacterControllerV3();
    this.page14 = new Page14BattleControllerV3();
    this.battleLedger = new BattleAnalyticsLedgerV3();
  }

  get registry(): DefinitionRegistryV3 {
    if (!this._registry) {
      this._registry = buildS4FullDefinitionRegistryV3();
    }
    return this._registry;
  }

  get initialized(): boolean {
    return this._initialized;
  }

  get activeDomain(): DomainIdV3 {
    return this._activeDomain;
  }

  get activeSlotId(): string | null {
    return this._activeSlotId;
  }

  get isReadOnly(): boolean {
    return Boolean(this.storage.isReadOnly);
  }

  get persistent(): boolean {
    return this.storage.persistent !== false;
  }

  get persistenceNotice(): string | null {
    return this.storage.persistenceNotice ?? null;
  }

  getDomainSnapshot(domain: DomainIdV3 = this._activeDomain): DomainSnapshotV3 {
    return deepCloneV3(this.domainSnapshots[domain]);
  }

  getDomainLoadState(domain: DomainIdV3 = this._activeDomain): V3DomainLoadStateSummary {
    return this.domainLoadStates[domain];
  }

  getLastCommittedOfflineReport(
    domain: DomainIdV3 = this._activeDomain
  ): OfflineSettlementReportV3 | null {
    const snap = this.domainSnapshots[domain];
    return readCommittedOfflineReportReadOnlyV3({ snapshot: snap }).report;
  }

  private resolvePreferredSlotInSnapshot(snap: DomainSnapshotV3): string | null {
    const lastId = snap.account.lastActiveSlotId;
    if (lastId && snap.slots[lastId] && !snap.slots[lastId].frozenByExpertDeath) {
      return lastId;
    }
    const alive = Object.values(snap.slots).find(s => !s.frozenByExpertDeath);
    if (alive) return alive.slotId;
    const anySlot = Object.keys(snap.slots)[0];
    return anySlot ?? null;
  }

  async bootSession(nowWallClockMs = Date.now()): Promise<V3LiveSessionBootSummary> {
    if (typeof this.storage.init === 'function') {
      await this.storage.init();
    }
    const nowWallSec = toWallSec(nowWallClockMs);

    const settledReports: Record<DomainIdV3, OfflineSettlementReportV3 | null> = {
      normal: null,
      expert: null,
    };

    for (const domain of ['normal', 'expert'] as const) {
      const loaded = await this.storage.loadDomainSnapshot(this.accountId, domain);
      this.domainLoadStates[domain] = {
        status: loaded.status,
        backupSnapshot: loaded.backupSnapshot ? deepCloneV3(loaded.backupSnapshot) : null,
        reason: loaded.reason,
      };

      if (loaded.status === 'ok' && loaded.snapshot) {
        this.domainSnapshots[domain] = deepCloneV3(loaded.snapshot);
        const candidateSlotId = this.resolvePreferredSlotInSnapshot(this.domainSnapshots[domain]);
        if (
          candidateSlotId &&
          !this.domainSnapshots[domain].slots[candidateSlotId]?.frozenByExpertDeath &&
          !this.isReadOnly
        ) {
          const offRes = await settleDomainOfflineBatchTransactionalV3({
            storagePort: this.storage,
            accountId: this.accountId,
            domain,
            slotIdOverride: candidateSlotId,
            nowWallSec,
            registry: this.registry,
            useWaveSamplingOptimizer: domain === 'normal',
          });
          this.lastOfflineResults[domain] = offRes;
          if (offRes.ok && offRes.snapshot) {
            this.domainSnapshots[domain] = deepCloneV3(offRes.snapshot);
          }
          if (offRes.ok && offRes.report) {
            settledReports[domain] = deepCloneV3(offRes.report);
          }
        }
        if (!this.isReadOnly) {
          await this.recordDomainHeartbeatWatermark(domain, nowWallClockMs);
        }
      } else if (loaded.status === 'empty') {
        const freshBase = createFreshDomainSnapshotV3({
          accountId: this.accountId,
          domain,
          masterSeed: domain === 'normal' ? 0x51a7c301 : 0x73e9b503,
          contentRev: V3_CONTENT_REV_S7,
        });
        const signedFresh = recordForegroundHeartbeatWatermarkV3(freshBase, nowWallSec);
        if (!this.isReadOnly) {
          const commitRes = await this.storage.commitDomainSnapshot(
            this.accountId,
            domain,
            0,
            signedFresh
          );
          if (!isIntentFailureV3(commitRes)) {
            this.domainSnapshots[domain] = deepCloneV3(commitRes.snapshot);
            this.domainLoadStates[domain] = { status: 'ok', backupSnapshot: null };
          } else {
            this.domainSnapshots[domain] = signedFresh;
          }
        } else {
          this.domainSnapshots[domain] = signedFresh;
        }
      }
      // On `readonly_recovery` or `load_error`, preserve status untouched without auto-resetting!
    }

    const normalHasSlots = Object.keys(this.domainSnapshots.normal.slots).length > 0;
    const expertHasSlots = Object.keys(this.domainSnapshots.expert.slots).length > 0;
    this._activeDomain = !normalHasSlots && expertHasSlots ? 'expert' : 'normal';
    this._activeSlotId = this.resolvePreferredSlotInSnapshot(
      this.domainSnapshots[this._activeDomain]
    );

    this.syncCampfireDomainState(this._activeDomain);
    this.page13.syncCharacterContext(this._activeDomain, this._activeSlotId);
    this._initialized = true;

    return {
      initialized: true,
      accountId: this.accountId,
      activeDomain: this._activeDomain,
      activeSlotId: this._activeSlotId,
      persistent: this.persistent,
      persistenceNotice: this.persistenceNotice,
      isReadOnly: this.isReadOnly,
      domainStatuses: {
        normal: this.domainLoadStates.normal.status,
        expert: this.domainLoadStates.expert.status,
      },
      settledOfflineReports: settledReports,
    };
  }

  private syncCampfireDomainState(domain: DomainIdV3): void {
    const req = this.campfire.beginDomainLoad(domain);
    const st = this.domainLoadStates[domain];
    const snap = this.domainSnapshots[domain];
    const otherDomain: DomainIdV3 = domain === 'normal' ? 'expert' : 'normal';
    const otherSnap = this.domainSnapshots[otherDomain];
    const slotCount = Object.keys(snap.slots).length;

    if (st.status === 'load_error') {
      this.campfire.applyDomainLoadResponse({
        requestEpoch: req.requestEpoch,
        domain,
        outcome: {
          status: 'load_error',
          reason: st.reason || '读取本地先驱档案失败。',
        },
        otherDomainSnapshot: otherSnap,
      });
      return;
    }

    if (st.status === 'readonly_recovery') {
      this.campfire.applyDomainLoadResponse({
        requestEpoch: req.requestEpoch,
        domain,
        outcome: {
          status: 'readonly_recovery',
          snapshot: null,
          backupSnapshot: st.backupSnapshot,
          reason: st.reason,
        },
        otherDomainSnapshot: otherSnap,
      });
      return;
    }

    this.campfire.applyDomainLoadResponse({
      requestEpoch: req.requestEpoch,
      domain,
      outcome: {
        status: slotCount > 0 ? 'ok' : 'empty',
        snapshot: slotCount > 0 ? deepCloneV3(snap) : null,
        backupSnapshot: st.backupSnapshot,
      },
      otherDomainSnapshot: otherSnap,
    });
  }

  private async recordDomainHeartbeatWatermark(
    domain: DomainIdV3,
    nowWallClockMs = Date.now()
  ): Promise<boolean> {
    if (this.isReadOnly) return false;
    const st = this.domainLoadStates[domain];
    if (st.status === 'readonly_recovery' || st.status === 'load_error') return false;

    const nowWallSec = toWallSec(nowWallClockMs);
    const current = deepCloneV3(this.domainSnapshots[domain]);
    const prevWatermark = current.account.offlineState?.lastForegroundActiveWallSec ?? 0;
    if (nowWallSec <= prevWatermark) {
      return true;
    }
    const expectedRev = current.rev;
    current.rev = expectedRev + 1;
    const signed = recordForegroundHeartbeatWatermarkV3(current, nowWallSec);
    const validated = validateDomainSnapshotV3(signed, {
      expectedAccountId: this.accountId,
      expectedDomain: domain,
      verifyChecksum: true,
      registry: this.registry,
    });
    if (isIntentFailureV3(validated)) return false;

    const res = await this.storage.commitDomainSnapshot(
      this.accountId,
      domain,
      expectedRev,
      signed
    );
    if (!isIntentFailureV3(res)) {
      this.domainSnapshots[domain] = deepCloneV3(res.snapshot);
      return true;
    }
    return false;
  }

  async recordHeartbeat(nowWallClockMs = Date.now()): Promise<boolean> {
    return this.recordDomainHeartbeatWatermark(this._activeDomain, nowWallClockMs);
  }

  async settleActiveOffline(nowWallClockMs = Date.now()): Promise<RunOfflineSettlementResultV3 | null> {
    if (this.isReadOnly || !this._activeSlotId) return null;
    const snap = this.domainSnapshots[this._activeDomain];
    const sl = snap.slots[this._activeSlotId];
    if (!sl || sl.frozenByExpertDeath) return null;

    const nowWallSec = toWallSec(nowWallClockMs);
    const res = await settleDomainOfflineBatchTransactionalV3({
      storagePort: this.storage,
      accountId: this.accountId,
      domain: this._activeDomain,
      slotIdOverride: this._activeSlotId,
      nowWallSec,
      registry: this.registry,
      useWaveSamplingOptimizer: this._activeDomain === 'normal',
    });
    this.lastOfflineResults[this._activeDomain] = res;
    if (res.ok && res.snapshot) {
      this.domainSnapshots[this._activeDomain] = deepCloneV3(res.snapshot);
      this.syncCampfireDomainState(this._activeDomain);
    }
    await this.recordDomainHeartbeatWatermark(this._activeDomain, nowWallClockMs);
    return res;
  }

  async restoreDomainFromVerifiedBackup(
    domain: DomainIdV3 = this._activeDomain
  ): Promise<{ ok: boolean; snapshot?: DomainSnapshotV3; error?: IntentFailureV3 }> {
    if (typeof this.storage.restoreFromVerifiedBackup !== 'function') {
      return {
        ok: false,
        error: {
          ok: false,
          code: 'IO',
          field: 'restoreFromVerifiedBackup',
          required: 'supported_adapter',
          actual: 'unsupported',
          reason: 'Storage adapter does not expose verified backup recovery',
        },
      };
    }
    const res = await this.storage.restoreFromVerifiedBackup(this.accountId, domain);
    if (isIntentFailureV3(res)) {
      return { ok: false, error: res };
    }
    this.domainSnapshots[domain] = deepCloneV3(res.snapshot);
    this.domainLoadStates[domain] = { status: 'ok', backupSnapshot: deepCloneV3(res.snapshot) };
    if (domain === this._activeDomain) {
      this._activeSlotId = this.resolvePreferredSlotInSnapshot(this.domainSnapshots[domain]);
      this.syncCampfireDomainState(domain);
      this.page13.syncCharacterContext(domain, this._activeSlotId);
    }
    return { ok: true, snapshot: deepCloneV3(res.snapshot) };
  }

  switchDomain(targetDomain: DomainIdV3): DomainSnapshotV3 {
    this._activeDomain = targetDomain;
    this._activeSlotId = this.resolvePreferredSlotInSnapshot(this.domainSnapshots[targetDomain]);
    this.syncCampfireDomainState(targetDomain);
    this.page13.syncCharacterContext(targetDomain, this._activeSlotId);
    return this.getDomainSnapshot(targetDomain);
  }

  selectActiveSlot(domain: DomainIdV3, slotId: string): boolean {
    const snap = this.domainSnapshots[domain];
    if (!snap.slots[slotId]) return false;
    this._activeDomain = domain;
    this._activeSlotId = slotId;
    this.page13.syncCharacterContext(domain, slotId);
    return true;
  }

  async commitIntent<TArgs extends Record<string, unknown>>(
    intent: Omit<IntentV3<TArgs>, 'expectedRev'> & { expectedRev?: number }
  ) {
    const domain = intent.domain;
    const current = this.domainSnapshots[domain];
    const fullIntent: IntentV3<TArgs> = {
      ...intent,
      expectedRev: intent.expectedRev ?? current.rev,
    };
    const res = await commitIntentV3(
      this.storage,
      this.accountId,
      fullIntent,
      this.registry
    );
    if (!isIntentFailureV3(res)) {
      this.domainSnapshots[domain] = deepCloneV3(res.snapshot);
      if (intent.slot && this.domainSnapshots[domain].slots[intent.slot]) {
        this._activeDomain = domain;
        this._activeSlotId = intent.slot;
      } else if (!this._activeSlotId || !this.domainSnapshots[this._activeDomain].slots[this._activeSlotId]) {
        this._activeSlotId = this.resolvePreferredSlotInSnapshot(
          this.domainSnapshots[this._activeDomain]
        );
      }
      this.syncCampfireDomainState(this._activeDomain);
      this.page13.syncCharacterContext(this._activeDomain, this._activeSlotId);
    }
    return res;
  }

  /**
   * Projects live pioneer characters & isolated domain economy from `ChronicleRuntime` into
   * canonical SHA-256-signed `DomainSnapshotV3` (`normal` <-> `softcore:pioneer_s1`,
   * `expert` <-> `hardcore:pioneer_s1`), strictly excluding any `lv88_endgame` / `standard`
   * sandbox data (`17:F07`) and maintaining 100% physical domain isolation (`Q130`).
   */
  async syncFromChronicleHost(
    host: ChronicleHostSnapshotMirrorV3,
    nowWallClockMs = Date.now()
  ): Promise<{ normalCommitted: boolean; expertCommitted: boolean }> {
    if (this._syncingLock || this.isReadOnly) {
      return { normalCommitted: false, expertCommitted: false };
    }
    this._syncingLock = true;
    try {
      const nowWallSec = toWallSec(nowWallClockMs);
      const isPioneerSlot = (s: ChronicleHostSlotMirrorV3): boolean => {
        if (!s || typeof s.slotId !== 'string' || !s.slotId) return false;
        if (s.slotId === '__standby_preview__') return false;
        if (s.startMode === 'lv88_endgame') return false;
        if (s.seasonId === 'standard') return false;
        return true;
      };

      const pioneerSlots = (host.slots || []).filter(isPioneerSlot);
      const out = { normalCommitted: false, expertCommitted: false };

      for (const domain of ['normal', 'expert'] as const) {
        const loadState = this.domainLoadStates[domain];
        if (loadState.status === 'readonly_recovery' || loadState.status === 'load_error') {
          continue;
        }
        const realmKey = domain === 'expert' ? 'hardcore:pioneer_s1' : 'softcore:pioneer_s1';
        const targetRealm = domain === 'expert' ? 'hardcore' : 'softcore';
        const matchingHostSlots = pioneerSlots.filter(s => s.realm === targetRealm);
        const hostRealm = host.realms?.[realmKey];

        const baseSnap = deepCloneV3(this.domainSnapshots[domain]);
        const expectedRev = baseSnap.rev;
        let mutated = false;

        // Sync shared pioneer domain economy (gold, materials, runes, grail keys)
        if (hostRealm) {
          const nextGold = Math.max(
            0,
            Math.floor(Number(hostRealm.materials?.gold ?? baseSnap.account.gold) || 0)
          );
          if (nextGold !== baseSnap.account.gold) {
            baseSnap.account.gold = nextGold;
            mutated = true;
          }
          for (const [mk, mv] of Object.entries(hostRealm.materials || {})) {
            if (mk === 'gold') continue;
            const cleanVal = Math.max(0, Math.floor(Number(mv) || 0));
            if ((baseSnap.account.materials[mk] ?? 0) !== cleanVal) {
              baseSnap.account.materials[mk] = cleanVal;
              mutated = true;
            }
          }
          for (const [rk, rv] of Object.entries(hostRealm.runes || {})) {
            const cleanVal = Math.max(0, Math.floor(Number(rv) || 0));
            if ((baseSnap.account.runes[rk] ?? 0) !== cleanVal) {
              baseSnap.account.runes[rk] = cleanVal;
              mutated = true;
            }
          }
          const grailMerged = new Set<string>(baseSnap.account.unlockedGrailKeys);
          for (const arr of [
            hostRealm.grailUniques,
            hostRealm.grailSets,
            hostRealm.grailRunewords,
            hostRealm.grailRunes,
          ]) {
            for (const gk of arr || []) {
              if (typeof gk === 'string' && gk && !grailMerged.has(gk)) {
                grailMerged.add(gk);
                mutated = true;
              }
            }
          }
          if (mutated) {
            baseSnap.account.unlockedGrailKeys = [...grailMerged].sort();
          }
        }

        // Sync pioneer character slots for this domain
        for (const hs of matchingHostSlots) {
          const slotId = sanitizeAsciiSlotId(hs.slotId);
          const lvl = Math.max(1, Math.min(MAX_HERO_LEVEL_V3, Math.floor(Number(hs.level) || 1)));
          const budget = calcLevelPointBudgetV3(lvl);
          const pri = coerceMasteryIdV3(hs.primaryMastery, 'storm_sorcery');
          const rawSec = hs.secondaryMastery
            ? coerceMasteryIdV3(hs.secondaryMastery, 'horadric_arcanist')
            : null;
          const sec: MasteryIdV3 | null = rawSec && rawSec !== pri ? rawSec : null;

          const cb = hs.charBuild || {};
          let str = Math.max(0, Math.floor(Number(cb.str) || 0));
          let dex = Math.max(0, Math.floor(Number(cb.dex) || 0));
          let vit = Math.max(0, Math.floor(Number(cb.vit) || 0));
          let ene = Math.max(0, Math.floor(Number(cb.ene) || 0));
          if (str + dex + vit + ene > budget.attributePointsMax) {
            str = 0;
            dex = 0;
            vit = 0;
            ene = 0;
          }

          const rawPri = Array.isArray(cb.priSkills) ? cb.priSkills : [0, 0, 0, 0];
          let pP = Math.min(
            PRIMARY_SLOT_HARD_CAPS_V3.P,
            Math.max(0, Math.floor(Number(rawPri[0]) || 0))
          );
          let pQ = Math.min(
            PRIMARY_SLOT_HARD_CAPS_V3.Q,
            Math.max(0, Math.floor(Number(rawPri[1]) || 0))
          );
          let pT = Math.min(
            PRIMARY_SLOT_HARD_CAPS_V3.T,
            Math.max(0, Math.floor(Number(rawPri[2]) || 0))
          );
          let pU = Math.min(
            PRIMARY_SLOT_HARD_CAPS_V3.U,
            Math.max(0, Math.floor(Number(rawPri[3]) || 0))
          );
          if (pP + pQ + pT + pU > budget.primaryPoolMax) {
            pP = 0;
            pQ = 0;
            pT = 0;
            pU = 0;
          }

          const rawSecArr = Array.isArray(cb.secSkills) ? cb.secSkills : [0, 0, 0];
          let sr = lvl >= 10 && sec ? Math.min(8, Math.max(0, Math.floor(Number(rawSecArr[0]) || 0))) : 0;
          let st = lvl >= 10 && sec ? Math.min(8, Math.max(0, Math.floor(Number(rawSecArr[1]) || 0))) : 0;
          let sk = lvl >= 10 && sec ? Math.min(8, Math.max(0, Math.floor(Number(rawSecArr[2]) || 0))) : 0;
          if (sr + st + sk > budget.secondaryPoolMax) {
            sr = 0;
            st = 0;
            sk = 0;
          }

          const routeBranch: RouteBranchV3 = cb.doctrine === 'B' ? 'B' : 'A';
          const secRouteBranch: RouteBranchV3 = cb.secDoctrine === 'B' ? 'B' : 'A';
          const diff: DifficultyIdV3 =
            hs.difficulty === 'hell'
              ? 'hell'
              : hs.difficulty === 'nightmare'
                ? 'nightmare'
                : 'normal';
          const wtRaw = Math.max(
            0,
            Math.min(3, Math.floor(Number(hs.hellTormentTier) || 0))
          ) as 0 | 1 | 2 | 3;
          const mapId = mapLegacyNodeToV3MapId(hs.currentNodeId);
          const mercId =
            hs.mercType && VALID_MERC_SET_V3.has(hs.mercType)
              ? (hs.mercType as CharacterSlotV3['activeMercenaryId'])
              : 'act2_desert';
          const xp = Math.max(
            0,
            Math.floor(Number(hs.xp) || 100 * Math.pow(Math.max(1, lvl) - 1, 3))
          );
          const fallen = Boolean(domain === 'expert' && hs.isFallenHardcore);

          const existing = baseSnap.slots[slotId];
          if (!existing) {
            baseSnap.slots[slotId] = {
              slotId,
              heroName: (hs.heroName || '无名先驱').trim().slice(0, 24) || '无名先驱',
              level: lvl,
              xp,
              primaryMastery: pri,
              secondaryMastery: sec,
              routeBranch,
              secRouteBranch,
              mutexNode: 'none',
              allocatedAttrs: { str, dex, vit, ene },
              priHardRanks: { P: pP, Q: pQ, T: pT, U: pU },
              secHardRanks: { r: sr, t: st, k: sk },
              equippedUids: {},
              bagUids: [],
              stagingUids: [],
              groundUids: [],
              bagCapacity: 40,
              stagingCapacity: 20,
              loadouts: [],
              atSafeZone: mapId === 'D0',
              frozenByExpertDeath: fallen,
              quarantinedReasons: [],
              currentMapId: mapId,
              activeMercenaryId: mercId,
              unlockedDifficulty: diff,
              unlockedWorldTier: diff === 'hell' ? wtRaw : 0,
              freeRespecsRemaining: Math.max(
                0,
                Math.min(3, Math.floor(Number(cb.respecTokens ?? 3)))
              ),
            };
            mutated = true;
          } else if (!existing.frozenByExpertDeath) {
            const beforeJson = JSON.stringify({
              h: existing.heroName,
              l: existing.level,
              x: existing.xp,
              rb: existing.routeBranch,
              srb: existing.secRouteBranch,
              a: existing.allocatedAttrs,
              pr: existing.priHardRanks,
              sr: existing.secHardRanks,
              m: existing.currentMapId,
              d: existing.unlockedDifficulty,
              f: existing.frozenByExpertDeath,
            });
            existing.heroName =
              (hs.heroName || existing.heroName).trim().slice(0, 24) || existing.heroName;
            existing.level = Math.max(existing.level, lvl);
            existing.xp = Math.max(existing.xp, xp);
            existing.routeBranch = routeBranch;
            existing.secRouteBranch = secRouteBranch;
            if (existing.level === lvl) {
              existing.allocatedAttrs = { str, dex, vit, ene };
              existing.priHardRanks = { P: pP, Q: pQ, T: pT, U: pU };
              existing.secHardRanks = { r: sr, t: st, k: sk };
            }
            existing.currentMapId = mapId;
            existing.atSafeZone = mapId === 'D0';
            existing.unlockedDifficulty = diff;
            existing.unlockedWorldTier = diff === 'hell' ? wtRaw : 0;
            if (mercId) existing.activeMercenaryId = mercId;
            if (fallen) existing.frozenByExpertDeath = true;
            const afterJson = JSON.stringify({
              h: existing.heroName,
              l: existing.level,
              x: existing.xp,
              rb: existing.routeBranch,
              srb: existing.secRouteBranch,
              a: existing.allocatedAttrs,
              pr: existing.priHardRanks,
              sr: existing.secHardRanks,
              m: existing.currentMapId,
              d: existing.unlockedDifficulty,
              f: existing.frozenByExpertDeath,
            });
            if (beforeJson !== afterJson) mutated = true;
          }
        }

        const activeHostSanitized = host.activeSlotId ? sanitizeAsciiSlotId(host.activeSlotId) : '';
        if (activeHostSanitized && baseSnap.slots[activeHostSanitized]) {
          if (baseSnap.account.lastActiveSlotId !== activeHostSanitized) {
            baseSnap.account.lastActiveSlotId = activeHostSanitized;
            mutated = true;
          }
          this._activeDomain = domain;
          this._activeSlotId = activeHostSanitized;
        }

        if (!mutated) continue;

        ensureDomainOfflineStateV3(baseSnap, nowWallSec);
        baseSnap.rev = expectedRev + 1;
        const signed = signDomainSnapshotV3(
          recordForegroundHeartbeatWatermarkV3(baseSnap, nowWallSec)
        );
        const valid = validateDomainSnapshotV3(signed, {
          expectedAccountId: this.accountId,
          expectedDomain: domain,
          verifyChecksum: true,
          registry: this.registry,
        });
        if (isIntentFailureV3(valid)) {
          continue;
        }
        const commitRes = await this.storage.commitDomainSnapshot(
          this.accountId,
          domain,
          expectedRev,
          signed
        );
        if (!isIntentFailureV3(commitRes)) {
          this.domainSnapshots[domain] = deepCloneV3(commitRes.snapshot);
          if (domain === 'normal') out.normalCommitted = true;
          else out.expertCommitted = true;
        }
      }

      this.syncCampfireDomainState(this._activeDomain);
      this.page13.syncCharacterContext(this._activeDomain, this._activeSlotId);
      return out;
    } finally {
      this._syncingLock = false;
    }
  }

  /**
   * Projects authoritative V3 `normal` & `expert` `DomainSnapshotV3` state into a clean host patch
   * so `ChronicleRuntime` can materialize or update pioneer slots/realms after V3 intents or
   * V3 72h transactional offline settlement.
   */
  projectToChronicleHostPatch(): V3ChronicleHostPatchResult {
    const pioneerSlots: V3ChronicleHostPatchResult['pioneerSlots'] = [];
    for (const domain of ['normal', 'expert'] as const) {
      const snap = this.domainSnapshots[domain];
      const realm = domain === 'expert' ? 'hardcore' : 'softcore';
      for (const sl of Object.values(snap.slots)) {
        pioneerSlots.push({
          slotId: sl.slotId,
          domain,
          realm,
          heroName: sl.heroName,
          level: sl.level,
          xp: sl.xp,
          primaryMastery: sl.primaryMastery,
          secondaryMastery: sl.secondaryMastery,
          doctrine: sl.routeBranch,
          secDoctrine: sl.secRouteBranch,
          allocatedAttrs: { ...sl.allocatedAttrs },
          priSkills: [
            sl.priHardRanks.P,
            sl.priHardRanks.Q,
            sl.priHardRanks.T,
            sl.priHardRanks.U,
            0,
            0,
          ],
          secSkills: [sl.secHardRanks.r, sl.secHardRanks.t, sl.secHardRanks.k, 0],
          respecTokens: sl.freeRespecsRemaining ?? 3,
          difficulty: sl.unlockedDifficulty ?? 'normal',
          hellTormentTier: sl.unlockedWorldTier ?? 0,
          currentNodeDepth: parseV3MapDepth(sl.currentMapId),
          isFallenHardcore: Boolean(sl.frozenByExpertDeath),
          activeMercenaryId: sl.activeMercenaryId ?? 'act2_desert',
          pendingExpertDanger: Boolean(sl.pendingExpertDangerEvent),
        });
      }
    }

    const normalAcc = this.domainSnapshots.normal.account;
    const expertAcc = this.domainSnapshots.expert.account;

    return {
      hasV3PioneerData: pioneerSlots.length > 0,
      activeDomain: this._activeDomain,
      activeSlotId: this._activeSlotId,
      pioneerSlots,
      pioneerRealms: {
        'softcore:pioneer_s1': {
          gold: normalAcc.gold,
          materials: { ...normalAcc.materials, gold: normalAcc.gold },
          runes: { ...normalAcc.runes },
          unlockedGrailKeys: [...normalAcc.unlockedGrailKeys],
        },
        'hardcore:pioneer_s1': {
          gold: expertAcc.gold,
          materials: { ...expertAcc.materials, gold: expertAcc.gold },
          runes: { ...expertAcc.runes },
          unlockedGrailKeys: [...expertAcc.unlockedGrailKeys],
        },
      },
    };
  }

  // ==================== Pages 13–17 Unified Read-Model & Share Codec Projections ====================

  getCampfireReadModel(
    viewport: { widthCssPx?: number; heightCssPx?: number; prefersReducedMotion?: boolean } = {}
  ) {
    return this.campfire.buildReadModel({
      width: viewport.widthCssPx ?? 1280,
      height: viewport.heightCssPx ?? 720,
      reducedMotion: Boolean(viewport.prefersReducedMotion),
      elapsedSec: 0,
    });
  }

  setCampfireRosterSortMode(mode: CampfireRosterSortModeV3) {
    return this.campfire.setRosterSortMode(mode);
  }

  getPage13ReadModel(slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    if (!sid || !snap.slots[sid]) return null;
    return this.page13.buildFullReadModel({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
      liveLedger: this.battleLedger,
    });
  }

  getPage14ReadModel(slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    if (!sid || !snap.slots[sid]) return null;
    return this.page14.buildFullReadModel({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
      activeGlobalPage: this.locationStack.current.location.page,
      liveLedger: this.battleLedger,
    });
  }

  getPage15GrailReadModel(
    params: {
      volumeFilter?: GrailVolumeIdV3 | 'all';
      statusFilter?: 'all' | 'collected' | 'missing';
      searchQuery?: string;
      deepLinkGrailKey?: string | null;
    } = {}
  ) {
    return buildPage15GrailReadModelV3({
      snapshot: this.domainSnapshots[this._activeDomain],
      volumeFilter: params.volumeFilter ?? 'all',
      statusFilter: params.statusFilter ?? 'all',
      searchQuery: params.searchQuery ?? '',
      deepLinkGrailKey: params.deepLinkGrailKey ?? null,
    });
  }

  getPage16CodexReadModel(
    params: {
      slotId?: string | null;
      activeChapter?: string;
      runewordFilterMode?:
        | 'all'
        | 'usable_now'
        | 'craftable'
        | 'missing_runes'
        | 'stage_n'
        | 'stage_m'
        | 'stage_h';
      searchQuery?: string;
    } = {}
  ) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = params.slotId !== undefined ? params.slotId : this._activeSlotId;
    const validSid = sid && snap.slots[sid] ? sid : null;
    const readModel = buildPage16FullCodexReadModelV3({
      snapshot: validSid ? snap : null,
      slotId: validSid,
      registry: this.registry,
      activeChapter: params.activeChapter,
      runewordFilterMode: params.runewordFilterMode,
    });
    const searchHits = params.searchQuery ? searchPage16FullCodexV3(params.searchQuery) : null;
    return { readModel, searchHits };
  }

  evaluatePerturbations(slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    if (!sid || !snap.slots[sid]) return null;
    return evaluateAttributePerturbationsV3({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
      liveLedger: this.battleLedger,
    });
  }

  diagnoseBuildGoal(slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    if (!sid || !snap.slots[sid]) return null;
    const goalDiag = recognizeOrResolveBuildGoalV3({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
    });
    const codexGap = diagnosePage16GoalGapWithCodexV3({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
    });
    return { goalDiag, codexGap };
  }

  encodeShareCodePD31(slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    if (!sid || !snap.slots[sid]) return null;
    return encodeBuildShareCodePD31V3({
      snapshot: snap,
      slotId: sid,
      registry: this.registry,
    });
  }

  decodeShareCodePD31(rawShareString: string, slotId?: string | null) {
    const snap = this.domainSnapshots[this._activeDomain];
    const sid = slotId ?? this._activeSlotId;
    const validSid = sid && snap.slots[sid] ? sid : null;
    return decodeAndValidateBuildShareCodePD31V3({
      rawShareString,
      registry: this.registry,
      localSnapshot: validSid ? snap : null,
      localSlotId: validSid,
    });
  }
}

export function createPerpetualDuskV3LiveSession(params: {
  storage: V3LiveStoragePort;
  accountId?: string;
  registry?: DefinitionRegistryV3;
  initialDomain?: DomainIdV3;
}): PerpetualDuskV3LiveSession {
  return new PerpetualDuskV3LiveSession(params);
}
