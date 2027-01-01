/**
 * PerpetualDusk V4.1 / V4.3 · Live Session Controller & Post-CAS Publish Runtime
 * Strictly publishes candidate session and SimBattleWorldV4 updates ONLY after CAS returns COMMITTED.
 */

import type {
  ChronicleSaveEnvelopeV41,
  EquipmentInstanceV41,
  SaveDomainV4,
} from '../contracts/index.js';
import type { CompiledBuildPlanV4 } from '../compiler/buildCompiler.js';
import { createInitialBattleWorldV4, stepFrameV4, type SimBattleWorldV4 } from '../runtime/frameStepper.js';
import {
  evaluateSessionCompilationV41,
  planIntentV41,
  sessionFromEnvelopeV41,
  toEnvelopeDraftV41,
  type EnvelopeDraftV41,
  type IntentV41,
  type PlannedIntentOutcomeV41,
  type V41SessionState,
} from './intentPlannerV41.js';
import {
  applyCompiledLoadoutWithConservationV41,
  type CompiledLoadoutSnapshotV41,
} from './loadoutAggregatorV41.js';
import { M0_TEST_FIXTURE_CATALOG_V41, type ItemCatalogLookupV41 } from './m0FixturesV41.js';
import type { TabLeaseWriteContextV41 } from '../../../storage-adapter/v41/tabLeaseWriteGuardV41.js';

export interface IV41PersistenceGateway {
  readonly adapterKind: string;
  beginWrite?(): { context: TabLeaseWriteContextV41; complete(): void; fail(error: unknown): void } | null | undefined;
  loadEnvelope(accountId: string, domain: SaveDomainV4, slotId: string): Promise<{
    readonly status: 'EMPTY' | 'OK' | 'READONLY_RECOVERY';
    readonly envelope: ChronicleSaveEnvelopeV41 | null;
    readonly errorCode?: string;
  }>;
  commitEnvelopeCas(
    draft: EnvelopeDraftV41,
    expectedRev: number,
    writeContext?: TabLeaseWriteContextV41,
  ): Promise<{ readonly status: string; readonly committedRev?: number; readonly currentRev?: number; readonly errorCode?: string }>;
}

function computeCompilationInputsKeyV43(s: V41SessionState): string {
  return JSON.stringify([s.difficulty, s.build, s.equippedBySlot, s.mercEquippedBySlot, s.relicSatchel]);
}

export class V41LiveSession {
  private session: V41SessionState;
  private compiledLoadout: CompiledLoadoutSnapshotV41;
  private compiledBuild: CompiledBuildPlanV4;
  private compilationKey: string;
  private world: SimBattleWorldV4;
  private readonly catalog: ItemCatalogLookupV41;
  private readonly gateway: IV41PersistenceGateway | null;
  private writeTokenCapturer: (() => (() => boolean) | null) | null = null;
  private pendingWriteCount = 0;
  private lastCommitError: string | null = null;

  public constructor(params: {
    readonly initialSession: V41SessionState;
    readonly catalog?: ItemCatalogLookupV41;
    readonly gateway?: IV41PersistenceGateway | null;
    readonly captureWriteToken?: () => (() => boolean) | null;
  }) {
    this.catalog = params.catalog ?? M0_TEST_FIXTURE_CATALOG_V41;
    this.gateway = params.gateway ?? null;
    this.writeTokenCapturer = params.captureWriteToken ?? null;
    this.session = params.initialSession;
    const ev = evaluateSessionCompilationV41(this.session, this.catalog);
    this.compiledLoadout = ev.compiledLoadout;
    this.compiledBuild = ev.compiledBuild;
    this.compilationKey = computeCompilationInputsKeyV43(this.session);
    this.world = this.buildWorldFromSession(this.session, this.compiledLoadout);
  }

  public bindWriteTokenCapturer(fn: (() => (() => boolean) | null) | null): void {
    this.writeTokenCapturer = fn;
  }

  public getLastCommitError(): string | null {
    return this.lastCommitError;
  }

  public clearLastCommitError(): void {
    this.lastCommitError = null;
  }

  public hasPendingWrites(): boolean {
    return this.pendingWriteCount > 0;
  }

  public async waitForPendingWrites(): Promise<void> {
    while (this.pendingWriteCount > 0) {
      await this.writes;
    }
  }

  private buildWorldFromSession(sess: V41SessionState, snap: CompiledLoadoutSnapshotV41): SimBattleWorldV4 {
    const w = createInitialBattleWorldV4({
      build: sess.build,
      rng: sess.runtime.rng,
      commandPerm: snap.commandPerm,
      constructCap: snap.constructCap,
      liveArmor: snap.liveArmor,
      manaShieldRatio: snap.manaShieldRatio,
      selfBurnEnabled: snap.selfBurnGranted,
      enemies: [
        {
          id: 'v41_m0_dummy_boss', x: 1.8, y: 0, life: 5000, maxLife: 5000, isEliteOrBoss: true,
          resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 25, attackIntervalFrames: 25, deathSettled: false,
        },
      ],
    });
    w.frame = sess.runtime.frame;
    w.hero.life = sess.runtime.life;
    w.hero.mana = sess.runtime.mana;
    applyCompiledLoadoutWithConservationV41(w, snap, sess.equipmentCooldownEndFrames);
    return w;
  }

  public getCatalog(): ItemCatalogLookupV41 { return this.catalog; }
  public getSession(): V41SessionState { return this.session; }
  public getCompiledLoadout(): CompiledLoadoutSnapshotV41 { return this.compiledLoadout; }
  public getCompiledBuild(): CompiledBuildPlanV4 { return this.compiledBuild; }
  public getCompilationKeyV43(): string { return this.compilationKey; }
  public getLiveWorld(): SimBattleWorldV4 { return this.world; }

  public dryRunIntent(intent: IntentV41): PlannedIntentOutcomeV41 {
    return planIntentV41(this.session, intent, this.catalog);
  }

  private writes = Promise.resolve();

  public commitIntent(intent: IntentV41) {
    const submitted = this.session;
    const capturedValidCheck = this.writeTokenCapturer ? this.writeTokenCapturer() : null;
    const rejectedAtEnqueue = Boolean(this.writeTokenCapturer && !capturedValidCheck);
    const operation = this.gateway?.beginWrite?.();
    this.pendingWriteCount += 1;
    const execute = async () => {
      if (operation === null || rejectedAtEnqueue || (capturedValidCheck && !capturedValidCheck())) {
        const planned = planIntentV41(this.session, intent, this.catalog);
        return {
          ok: false,
          status: 'LEASE_CONTENTION',
          errorCode: 'LEASE_OWNER_MISSING_OR_REVOKED',
          committedRev: this.session.rev,
          planned,
        };
      }
      if (intent.kind === 'settle_wave_loot_v41' && intent.expectedRev === submitted.rev &&
          submitted.claimWatermark === this.session.claimWatermark && submitted.difficulty === this.session.difficulty) {
        return this.commitNow({ ...intent, expectedRev: this.session.rev }, capturedValidCheck, operation?.context);
      }
      return this.commitNow(intent, capturedValidCheck, operation?.context);
    };
    const result = this.writes.then(() => operation?.context.drainTaskId
      ? operation.context.scope.runWithinDrainTask(operation.context.drainTaskId, execute) : execute()).then(result => {
      if (!result.ok && result.status === 'CRASH_ABORTED') operation?.fail(new Error(result.errorCode ?? result.status));
      else operation?.complete();
      return result;
    }, error => { operation?.fail(error); throw error; }).finally(() => {
      this.pendingWriteCount = Math.max(0, this.pendingWriteCount - 1);
    });
    this.writes = result.then(() => undefined, () => undefined);
    return result;
  }

  private async performGatewayCas(
    draft: EnvelopeDraftV41,
    isCapturedOwnerValid: (() => boolean) | null,
    writeContext?: TabLeaseWriteContextV41,
  ): Promise<{ readonly ok: boolean; readonly status: string; readonly errorCode?: string }> {
    if (!this.gateway) return { ok: true, status: 'COMMITTED' };
    if (isCapturedOwnerValid && !isCapturedOwnerValid()) {
      return { ok: false, status: 'LEASE_CONTENTION', errorCode: 'LEASE_SCOPE_REVOKED_BEFORE_CAS' };
    }
    let casRes: Awaited<ReturnType<IV41PersistenceGateway['commitEnvelopeCas']>>;
    try {
      casRes = await this.gateway.commitEnvelopeCas(draft, this.session.rev, writeContext);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'CAS_TX_ABORTED');
      this.lastCommitError = msg;
      return { ok: false, status: 'CRASH_ABORTED', errorCode: msg };
    }
    if (casRes.status !== 'COMMITTED') {
      if (casRes.status !== 'LEASE_CONTENTION') {
        this.lastCommitError = casRes.errorCode ?? casRes.status;
      }
      return { ok: false, status: casRes.status, errorCode: casRes.errorCode ?? casRes.status };
    }
    return { ok: true, status: 'COMMITTED' };
  }

  private async commitNow(intent: IntentV41, isCapturedOwnerValid: (() => boolean) | null, writeContext?: TabLeaseWriteContextV41): Promise<{
    readonly ok: boolean;
    readonly status: string;
    readonly errorCode?: string;
    readonly committedRev: number;
    readonly planned: PlannedIntentOutcomeV41;
  }> {
    const planned = planIntentV41(this.session, intent, this.catalog);
    if (!planned.ok || !planned.candidateSession) {
      return {
        ok: false,
        status: planned.requiresRiskConfirmation ? 'RISK_CONFIRMATION_REQUIRED' : 'PLAN_REJECTED',
        errorCode: planned.errorCode,
        committedRev: this.session.rev,
        planned,
      };
    }

    const nextRev = this.session.rev + 1;
    const candidateWithWorld: V41SessionState = {
      ...planned.candidateSession,
      rev: nextRev,
      equipmentCooldownEndFrames: {
        ...this.session.equipmentCooldownEndFrames,
        ...this.world.triggerBook.personalIcdEnd,
      },
    };
    const draft = toEnvelopeDraftV41(candidateWithWorld, nextRev);
    const cas = await this.performGatewayCas(draft, isCapturedOwnerValid, writeContext);
    if (!cas.ok) {
      return { ok: false, status: cas.status, errorCode: cas.errorCode, committedRev: this.session.rev, planned };
    }
    if (isCapturedOwnerValid && !isCapturedOwnerValid()) {
      return {
        ok: false,
        status: 'LEASE_CONTENTION',
        errorCode: 'LEASE_SCOPE_REVOKED_BEFORE_PUBLISH',
        committedRev: this.session.rev,
        planned,
      };
    }

    this.lastCommitError = null;
    const nextCompKey = computeCompilationInputsKeyV43(candidateWithWorld);
    const gearChanged = nextCompKey !== this.compilationKey;
    this.session = candidateWithWorld;
    if (gearChanged) {
      this.compiledLoadout = planned.compiledLoadout;
      this.compiledBuild = planned.compiledBuild;
      this.compilationKey = nextCompKey;
    }
    const mergedIcds = applyCompiledLoadoutWithConservationV41(
      this.world,
      this.compiledLoadout,
      this.session.equipmentCooldownEndFrames,
    );
    this.session = {
      ...this.session,
      runtime: {
        ...this.session.runtime,
        life: this.world.hero.life,
        maxLife: this.world.hero.maxLife,
        mana: this.world.hero.mana,
        maxMana: this.world.hero.maxMana,
        reservedMana: this.world.hero.reservedMana,
      },
      equipmentCooldownEndFrames: mergedIcds,
    };
    return { ok: true, status: 'COMMITTED', committedRev: nextRev, planned };
  }

  public stepCombatFrames(count: number): void {
    const steps = Math.max(0, Math.floor(count));
    for (let i = 0; i < steps; i++) {
      stepFrameV4(this.world, { emitStageProjection: false });
    }
    this.session = {
      ...this.session,
      runtime: {
        ...this.session.runtime,
        frame: this.world.frame,
        rng: this.world.rng,
        life: this.world.hero.life,
        maxLife: this.world.hero.maxLife,
        mana: this.world.hero.mana,
        maxMana: this.world.hero.maxMana,
        reservedMana: this.world.hero.reservedMana,
        shield: this.world.hero.shield,
        selfBurnState: this.world.hero.selfBurnState,
      },
      equipmentCooldownEndFrames: { ...this.world.triggerBook.personalIcdEnd },
    };
  }

  public injectInventoryItemForTownTest(item: EquipmentInstanceV41): void {
    this.session = { ...this.session, inventory: [...this.session.inventory, item] };
  }

  public reloadFromGateway(): Promise<{ readonly ok: boolean; readonly errorCode?: string }> {
    this.pendingWriteCount += 1;
    const run = this.writes
      .then(() => this.reloadFromGatewayNow())
      .finally(() => {
        this.pendingWriteCount = Math.max(0, this.pendingWriteCount - 1);
      });
    this.writes = run.then(() => undefined, () => undefined);
    return run;
  }

  private async reloadFromGatewayNow(): Promise<{ readonly ok: boolean; readonly errorCode?: string }> {
    if (!this.gateway) return { ok: false, errorCode: 'NO_PERSISTENCE_GATEWAY' };
    const loaded = await this.gateway.loadEnvelope(this.session.accountId, this.session.domain, this.session.slotId);
    if (loaded.status !== 'OK' || !loaded.envelope) {
      return { ok: false, errorCode: loaded.errorCode ?? loaded.status };
    }
    const restored = sessionFromEnvelopeV41(loaded.envelope);
    const nextCompKey = computeCompilationInputsKeyV43(restored);
    const sameIdentity =
      this.session.accountId === restored.accountId &&
      this.session.domain === restored.domain &&
      this.session.slotId === restored.slotId &&
      this.session.heroMeta.createdLogicalMs === restored.heroMeta.createdLogicalMs;
    if (sameIdentity && nextCompKey === this.compilationKey) {
      this.session = restored;
      this.world.frame = restored.runtime.frame;
      this.world.rng = restored.runtime.rng;
      this.world.hero.life = restored.runtime.life;
      this.world.hero.mana = restored.runtime.mana;
      return { ok: true };
    }
    const ev = evaluateSessionCompilationV41(restored, this.catalog);
    this.session = restored;
    this.compiledLoadout = ev.compiledLoadout;
    this.compiledBuild = ev.compiledBuild;
    this.compilationKey = nextCompKey;
    this.world = this.buildWorldFromSession(restored, ev.compiledLoadout);
    return { ok: true };
  }
}
