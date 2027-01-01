/** V4.2.0.11 · Integration ports; .15 binds them only after the live driver supports realm checkpoints. */
import type { RealmPaymentKindV42, RealmPaymentQuoteV42 } from './paymentQuotesAndEmbersV42.js';
import { getRealmSpecByKindV42, type EndgameRealmKindV42 } from './waypointAndRealmCatalogV42.js';
import type { RealmCharacterStateV42 } from './realmEncounterStateV42.js';

export interface RealmStageBridgeV42 {
  quote(kind: EndgameRealmKindV42, paymentKind?: RealmPaymentKindV42, forceSummon?: boolean): RealmPaymentQuoteV42;
  /** Must confirm the quote before calling openRealmEncounterV42; never infer ember alternate payment. */
  confirmAndOpen(kind: EndgameRealmKindV42, paymentKind?: RealmPaymentKindV42, forceSummon?: boolean): Promise<boolean>;
}

let bridge: RealmStageBridgeV42 | null = null;

export function bindRealmStageBridgeV42(next: RealmStageBridgeV42 | null): void {
  bridge = next;
}

export function quoteStage7RealmEntryV42(kind: EndgameRealmKindV42) {
  return bridge?.quote(kind) ?? { ok: false, eligible: false, reason: '暂时无法查看费用，无法开启秘境；未扣除门票' };
}

export function requestStage7RealmEntryV42(kind: EndgameRealmKindV42, paymentKind?: RealmPaymentKindV42, forceSummon = false): Promise<boolean> {
  return bridge?.confirmAndOpen(kind, paymentKind, forceSummon) ?? Promise.resolve(false);
}

/** Publish committed facts only, never increment a kill counter at entry. */
export function projectRealmStateToStage7V42(stage7: any, state: RealmCharacterStateV42): void {
  stage7.activeSpecialEncounter = state.encounter ? {
    kind: state.encounter.realmKind, title: state.encounter.title, phase: state.encounter.phase,
    stageKey: state.encounter.checkpoint.combat.activeDisplayV42?.stageKey,
    waveNumber: state.encounter.waveNumber,
    totalWaves: getRealmSpecByKindV42(state.encounter.realmKind)!.totalWaves,
  } : null;
  stage7.cowsCleared = state.victories.secret_cow ?? 0;
  stage7.ubersSlain = state.victories.uber_tristram ?? 0;
  stage7.pinnacleSlain = state.victories.wt3_pinnacle ?? 0;
  stage7.dcloneSlain = state.victories.world_dclone ?? 0;
  stage7.pendingSunderEntitlementV42 = state.sunderEntitlement?.status === 'pending' ? state.sunderEntitlement : null;
}
