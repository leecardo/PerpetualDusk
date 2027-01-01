import { bindUiShellToPorts } from '../../core-sim/ports';
import { RealStageBridge } from '../../render-stage/stageBridge';
import { clearRealmLiveCacheForDeletedSlotV48, restoreLiveRealmV42 } from '../../core-sim/v4/hostSession/realmLiveRuntimeV42';
import { purgeDeletedHeroRealmStateV48 } from '../../core-sim/v4/hostSession/realmEncounterStateV42';
/**
 * PerpetualDusk V4.1 · Single-Source Sanctuary Session, Multi-Slot Roster, Shared-Domain Vault, Delete Hero & Pure Archive Manager
 * Guarantees:
 *  - Unique per-character RNG seeds & disjoint itemSequence ranges (zero deterministic drop replay across characters)
 *  - Clean empty stash on first character in a domain; authoritative deduplicated domain vault across 2+ same-domain characters
 *  - Pure Archive Management modal (backup/import + 2-step delete domain / wipe all local saves, zero embedded character creation)
 *  - Synchronous character deletion across both ChronicleRuntime roster and PerpetualDuskChronicleDB_v41
 */

import {
  applyV48RuleUpgradeReverifyOnce,
  ChronicleRuntime,
  createFreshPioneerSessionV41,
  FORMAL_CATALOG_V41,
  Game,
  getShellLeaseHooksV4,
  hasDuplicateHostSlotsV43,
  projectV41LoadoutToHostGameV4,
  repairDuplicateHostSlotsV43,
  registerActiveV41SessionForHostV4,
  sessionFromEnvelopeV41,
  syncV41HeroProgressionFromHostSlotV4,
  toEnvelopeDraftV41,
  V41LiveSession,
  V48_RULE_REVERIFY_SCHEMA_TAG,
  type CharacterBuildSpecV4,
  type ClassIdV4,
  type EquipmentInstanceV41,
  type GrailDomainLedgerV41,
  type SaveDomainV4,
} from '../../core-sim';
import {
  decodeArchiveCodeToEnvelopeV41,
  encodeEnvelopeToArchiveCodeV41,
  sealEnvelopeV41,
  type IV41StorageAdapter,
  type TabLeaseHandoffSummaryV41,
} from '../../storage-adapter';
import { importSingleV42 } from './singleArchiveV42';
import { mappedSlotV42 } from '../../storage-adapter/v41/bundleArchiveCodecV42';
import { exportBundleArchiveV42, importBundleArchiveV42, publishArchiveToRuntimeV42 } from '../../storage-adapter/v41/bundleArchiveV42';
import { nextLogicalClockMsV4 } from '../../core-sim/v4/hostSession/shellDagAndSlotsV4';
import { hasPendingV41SettlementsV4, runExclusiveHostSaveV42, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { renderAllUi as renderAll, showToast } from './hudAndViewsController';
import { syncLiveVitalsToAggregatedCaps } from '../../core-sim/formulas/statsAndPierce';
import { bindV41MainGrailEvents, renderV41MainGrailSanctuary } from './v41MainGrailController';
import { bindV44BattleTelemetryAndDefeatEvents } from './v44BattleTelemetryAndDefeatUi';
import { bindV44GrailAndCodexLoopEvents } from './v44GrailAndCodexLoopUi';
import {
  bindV41MainInventoryEvents,
  focusAndInspectV41ItemByUid,
  renderV41MainInventoryWorkspace,
  resetV41MainInventoryUiState,
  syncV41RulesSummaryBadgeDom,
} from './v41MainInventoryController';
import { bindV41MainWorkshopEvents, renderV41MainWorkshopBench } from './v41MainWorkshopController';
import {
  getActiveV41LiveSession,
  renderV41AllPanelsDom,
  renderV41GrailAndCodexDom,
} from './v41SanctuaryDomRender';
import { renderV41LoadoutSummaryDom } from './v4UiBridgeController';
import { beginActiveSessionWriteV42 } from './v41TabLeaseUiController';
import type { TabLeaseWriteContextV41 } from '../../storage-adapter/v41/tabLeaseWriteGuardV41';

interface HostMasteryMapping {
  readonly classId: ClassIdV4;
  readonly priKey: string;
  readonly secKey: string;
  readonly doc: 'A' | 'B' | 'C';
}

interface DomainVaultSnapshotV41 {
  readonly sharedStash: readonly EquipmentInstanceV41[];
  readonly sharedGrail: GrailDomainLedgerV41;
  readonly maxItemSequence: number;
}

const MASTERY_TO_HOST: Readonly<Record<string, HostMasteryMapping>> = {
  '1A': { classId: 'c1_elementalist', priKey: 'storm_sorcery', secKey: 'horadric_arcanist', doc: 'A' },
  '1B': { classId: 'c1_elementalist', priKey: 'storm_sorcery', secKey: 'horadric_arcanist', doc: 'B' },
  '2A': { classId: 'c2_necromancer', priKey: 'necrotic_artifice', secKey: 'storm_sorcery', doc: 'A' },
  '2B': { classId: 'c2_necromancer', priKey: 'necrotic_artifice', secKey: 'storm_sorcery', doc: 'B' },
  '2C': { classId: 'c2_necromancer', priKey: 'necrotic_artifice', secKey: 'storm_sorcery', doc: 'C' },
  '3A': { classId: 'c3_astromancer', priKey: 'horadric_arcanist', secKey: 'storm_sorcery', doc: 'A' },
  '3B': { classId: 'c3_astromancer', priKey: 'horadric_arcanist', secKey: 'storm_sorcery', doc: 'B' },
  '4A': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'A' },
  '4B': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'B' },
  '4C': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'C' },
  '5A': { classId: 'c5_paladin', priKey: 'holy_crusader', secKey: 'zealot_penitent', doc: 'A' },
  '5B': { classId: 'c5_paladin', priKey: 'holy_crusader', secKey: 'zealot_penitent', doc: 'B' },
  '5C': { classId: 'c5_paladin', priKey: 'holy_crusader', secKey: 'zealot_penitent', doc: 'C' },
  '6A': { classId: 'c6_assassin', priKey: 'shadow_assassin', secKey: 'valkyrie_ranger', doc: 'A' },
  '6B': { classId: 'c6_assassin', priKey: 'shadow_assassin', secKey: 'valkyrie_ranger', doc: 'B' },
  '6C': { classId: 'c6_assassin', priKey: 'shadow_assassin', secKey: 'valkyrie_ranger', doc: 'C' },
  '7A': { classId: 'c7_ranger', priKey: 'valkyrie_ranger', secKey: 'shadow_assassin', doc: 'A' },
  '7B': { classId: 'c7_ranger', priKey: 'valkyrie_ranger', secKey: 'shadow_assassin', doc: 'B' },
  '8A': { classId: 'c8_druid', priKey: 'primal_druid', secKey: 'storm_sorcery', doc: 'A' },
  '8B': { classId: 'c8_druid', priKey: 'primal_druid', secKey: 'storm_sorcery', doc: 'B' },
  '8C': { classId: 'c8_druid', priKey: 'primal_druid', secKey: 'storm_sorcery', doc: 'C' },
};

const HOST_PRI_TO_V41_MASTERY: Readonly<Record<string, string>> = {
  storm_sorcery: '1A',
  necrotic_artifice: '2A',
  horadric_arcanist: '3A',
  zealot_penitent: '4A',
  holy_crusader: '5A',
  shadow_assassin: '6A',
  valkyrie_ranger: '7A',
  primal_druid: '8A',
};

let _heroSeedCounter = 1;
let _armedArchiveWipeKind: 'domain' | 'all' | null = null;
let _uninterruptibleMutationDepth = 0;
let _pendingDeleteOrWipePromiseV41: Promise<unknown> = Promise.resolve();
const _domainVaultByDomain: Partial<Record<SaveDomainV4, DomainVaultSnapshotV41>> = {};

export function isV41SanctuaryMutationInFlight(): boolean {
  return _uninterruptibleMutationDepth > 0;
}

export function resetDomainVaultCacheV41(): void {
  delete _domainVaultByDomain.normal;
  delete _domainVaultByDomain.expert;
}

function captureSessionWriteTokenCheck(): (() => boolean) | null {
  const hooks = getShellLeaseHooksV4();
  if (!hooks?.captureWriteValidityCheck) {
    return () => true;
  }
  return hooks.captureWriteValidityCheck();
}

function createBoundV41LiveSession(params: {
  readonly initialSession: ReturnType<typeof createFreshPioneerSessionV41>;
  readonly adapter: IV41StorageAdapter | null;
}): V41LiveSession {
  return new V41LiveSession({
    initialSession: params.initialSession,
    catalog: FORMAL_CATALOG_V41,
    gateway: params.adapter ? makeGatewayForAdapter(params.adapter) : null,
    captureWriteToken: captureSessionWriteTokenCheck,
  });
}

function recordAuthoritativeDomainSlotOnHostRealm(domain: SaveDomainV4, slotId: string, rev: number): void {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.realms) return;
  const realmPrefix = domain === 'expert' ? 'hardcore:' : 'softcore:';
  for (const [key, realmObj] of Object.entries<any>(ChronicleRuntime.realms)) {
    if (realmObj && key.startsWith(realmPrefix)) {
      realmObj._v41LatestSlotId = slotId;
      realmObj._v41LatestRev = rev;
    }
  }
}

function readAuthoritativeDomainSlotFromHostRealm(domain: SaveDomainV4): string | null {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.realms) return null;
  const realmPrefix = domain === 'expert' ? 'hardcore:' : 'softcore:';
  let bestSlotId: string | null = null;
  let bestRev = -1;
  for (const [key, realmObj] of Object.entries<any>(ChronicleRuntime.realms)) {
    if (realmObj && key.startsWith(realmPrefix) && typeof realmObj._v41LatestSlotId === 'string') {
      const r = Number(realmObj._v41LatestRev || 0);
      if (r >= bestRev) {
        bestRev = r;
        bestSlotId = realmObj._v41LatestSlotId;
      }
    }
  }
  return bestSlotId;
}

function generateFreshHeroSeedV41(): number {
  _heroSeedCounter += 1;
  const rand = Math.floor(Math.random() * 0x7fffffff);
  const timeMix = Date.now() & 0x7fffffff;
  const mixed = ((timeMix ^ rand ^ Math.imul(_heroSeedCounter, 0x9e3779b1)) >>> 0) & 0x7fffffff;
  return mixed > 0 ? mixed : 0x41010099 + _heroSeedCounter;
}

function dedupeEquipmentByUid(items: readonly EquipmentInstanceV41[] | undefined): readonly EquipmentInstanceV41[] {
  if (!items || items.length === 0) return [];
  const seen = new Set<string>();
  const out: EquipmentInstanceV41[] = [];
  for (const it of items) {
    if (!it || !it.itemUid || seen.has(it.itemUid)) continue;
    seen.add(it.itemUid);
    out.push(it);
  }
  return out;
}

function extractMaxUidSeq(items: readonly EquipmentInstanceV41[]): number {
  let maxSeq = 0;
  for (const it of items) {
    const m = /(\d+)$/.exec(it.itemUid);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  }
  return maxSeq;
}

function recordDomainVaultFromSession(live: V41LiveSession): void {
  const s = live.getSession();
  if (s.rev < 1 && (s.stash ?? []).length === 0 && s.grail.discoveredCatalogIds.length === 0) return;
  const prev = _domainVaultByDomain[s.domain];
  const cleanStash = dedupeEquipmentByUid(s.stash);
  const maxSeq = Math.max(
    prev?.maxItemSequence ?? 0,
    s.itemSequence,
    extractMaxUidSeq(cleanStash),
    extractMaxUidSeq(s.inventory),
  );
  _domainVaultByDomain[s.domain] = {
    sharedStash: cleanStash,
    sharedGrail: mergeGrailUnion(s.domain, s.grail, prev?.sharedGrail),
    maxItemSequence: maxSeq,
  };
  recordAuthoritativeDomainSlotOnHostRealm(s.domain, s.slotId, s.rev);
}

async function drainActiveSessionAndWavesV43(session?: V41LiveSession | null): Promise<void> {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  if (session) await session.waitForPendingWrites();
}

function attachDomainVaultSync(live: V41LiveSession): V41LiveSession {
  if ((live as any)._v41DomainVaultHooked) return live;
  (live as any)._v41DomainVaultHooked = true;
  const origCommit = live.commitIntent.bind(live);
  (live as any).commitIntent = async (intent: any) => {
    const res = await origCommit(intent);
    if (res.ok) recordDomainVaultFromSession(live);
    return res;
  };
  const origReload = live.reloadFromGateway.bind(live);
  (live as any).reloadFromGateway = async () => {
    const res = await origReload();
    if (res.ok) recordDomainVaultFromSession(live);
    return res;
  };
  return live;
}

let _v41SlotTransitionEpoch = 0;

function getGlobalV41Storage(): IV41StorageAdapter | null {
  const g = globalThis as { PerpetualDuskV41?: Record<string, unknown> };
  return (g.PerpetualDuskV41?.storageAdapter as IV41StorageAdapter | undefined) ?? null;
}

function setGlobalV41Session(next: V41LiveSession): void {
  attachDomainVaultSync(next);
  recordDomainVaultFromSession(next);
  const g = globalThis as { PerpetualDuskV41?: Record<string, unknown> };
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.session = next;
  }
  registerActiveV41SessionForHostV4(next);
  RealStageBridge.resetStageFeedbackOnBoundaryV47?.('hero_switch');
  restoreLiveRealmV42();
}

function makeGatewayForAdapter(adapter: IV41StorageAdapter) {
  return {
    adapterKind: adapter.adapterKind,
    beginWrite: beginActiveSessionWriteV42,
    loadEnvelope: (accountId: string, domain: SaveDomainV4, slotId: string) =>
      adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft: ReturnType<typeof toEnvelopeDraftV41>, expectedRev: number, writeContext?: TabLeaseWriteContextV41) =>
      adapter.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev, writeContext },
      ),
  };
}

export function resolveV41SlotIdForHostSlot(domain: SaveDomainV4, hostSlotId?: string): string {
  const primarySlotId = domain === 'expert' ? 'v41_expert_slot_1' : 'v41_normal_slot_1';
  if (!hostSlotId || typeof ChronicleRuntime === 'undefined' || !Array.isArray(ChronicleRuntime.slots)) {
    return primarySlotId;
  }
  return mappedSlotV42(ChronicleRuntime.slots, domain, hostSlotId);
}

function countOtherSameDomainHostSlots(domain: SaveDomainV4, excludeHostSlotId?: string): number {
  if (typeof ChronicleRuntime === 'undefined' || !Array.isArray(ChronicleRuntime.slots)) return 0;
  return ChronicleRuntime.slots.filter(
    (s: any) =>
      s &&
      !s.isStandbyPreview &&
      s.slotId !== excludeHostSlotId &&
      (s.realm === 'hardcore' ? 'expert' : 'normal') === domain,
  ).length;
}

function captureSameDomainSharedAssets(
  domain: SaveDomainV4,
  excludeHostSlotId?: string,
  isSwitchingExistingHero = false,
): {
  readonly sharedStash: readonly EquipmentInstanceV41[];
  readonly sharedGrail: GrailDomainLedgerV41;
  readonly minItemSequence: number;
} | null {
  const otherCount = countOtherSameDomainHostSlots(domain, excludeHostSlotId);
  if (!isSwitchingExistingHero && otherCount === 0) {
    // Creating the FIRST / ONLY character in this domain -> never inherit leftover items from orphaned storage!
    delete _domainVaultByDomain[domain];
    return null;
  }

  const cur = getActiveV41LiveSession();
  if (cur && cur.getSession().domain === domain && cur.getSession().rev >= 1) {
    recordDomainVaultFromSession(cur);
  }
  const snap = _domainVaultByDomain[domain];
  if (!snap) return null;
  return {
    sharedStash: dedupeEquipmentByUid(snap.sharedStash),
    sharedGrail: {
      domain,
      discoveredCatalogIds: [...snap.sharedGrail.discoveredCatalogIds],
      discoveredNaturalT0Count: snap.sharedGrail.discoveredNaturalT0Count,
    },
    minItemSequence: snap.maxItemSequence + 1000,
  };
}

function mergeGrailUnion(domain: SaveDomainV4, a: GrailDomainLedgerV41, b?: GrailDomainLedgerV41 | null): GrailDomainLedgerV41 {
  if (!b || b.domain !== domain) return a;
  const unionIds = Array.from(new Set([...a.discoveredCatalogIds, ...b.discoveredCatalogIds])).sort();
  return {
    domain,
    discoveredCatalogIds: unionIds,
    discoveredNaturalT0Count: Math.max(a.discoveredNaturalT0Count, b.discoveredNaturalT0Count),
  };
}

function buildFreshSpecForHostMastery(priKey: string, docCode = 'A'): CharacterBuildSpecV4 {
  const baseMastery = HOST_PRI_TO_V41_MASTERY[priKey] ?? '4A';
  const classPrefix = baseMastery.slice(0, 1);
  const candidateId = `${classPrefix}${docCode === 'C' ? 'C' : docCode === 'B' ? 'B' : 'A'}`;
  const masteryId = MASTERY_TO_HOST[candidateId] ? candidateId : baseMastery;
  const map = MASTERY_TO_HOST[masteryId] ?? MASTERY_TO_HOST['4A'];
  return {
    level: 1,
    normalMilestonesCleared: 0,
    primaryClassId: map.classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: 0, Q: 0, T: 0, U: 0 },
    branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 },
    activeSlotReplacements: [],
  };
}

function syncArchiveWipeButtonsDom(): void {
  if (typeof document === 'undefined') return;
  const btnDom = document.getElementById('btnV41DeleteCurrentDomainSave');
  const btnAll = document.getElementById('btnV41WipeAllLocalSaves');
  const curDomain = getActiveV41LiveSession()?.getSession().domain ?? 'normal';
  const domLabel = curDomain === 'expert' ? '专家模式' : '普通模式';
  if (btnDom) {
    btnDom.textContent =
      _armedArchiveWipeKind === 'domain'
        ? `⚠ 再次点击确认：清空【${domLabel}】全部角色与公共仓库`
        : `清空当前模式存档（${domLabel}角色与公共仓库）`;
  }
  if (btnAll) {
    btnAll.textContent =
      _armedArchiveWipeKind === 'all'
        ? '⚠ 再次点击确认：彻底删除普通+专家全部本地存档！'
        : '🗑 彻底删除全部本地存档（重置至初见篝火）';
  }
}

export function refreshAllV41Dom(): void {
  const active = getActiveV41LiveSession();
  if (active) {
    attachDomainVaultSync(active);
    registerActiveV41SessionForHostV4(active);
    projectV41LoadoutToHostGameV4(active);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && (Game.combat?.tick ?? 0) === 0) {
      syncLiveVitalsToAggregatedCaps();
    }
  }
  syncArchiveWipeButtonsDom();
  renderV41LoadoutSummaryDom();
  renderV41MainInventoryWorkspace(active);
  renderV41MainWorkshopBench(active);
  renderV41MainGrailSanctuary(active);
  renderV41AllPanelsDom();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    renderAll();
  }
}

export function openV41CampfireOverlay(): void {
  _armedArchiveWipeKind = null;
  if (typeof document === 'undefined') return;
  document.getElementById('v41CampfireAndArchivePanel')?.classList.remove('hidden');
  refreshAllV41Dom();
}

export function closeV41CampfireOverlay(): void {
  _armedArchiveWipeKind = null;
  if (typeof document === 'undefined') return;
  document.getElementById('v41CampfireAndArchivePanel')?.classList.add('hidden');
}

export function syncHostHeroFromV41Session(forceCreateNewSlot: boolean, closeCampfireToTown: boolean): void {
  const v41 = getActiveV41LiveSession();
  if (!v41) return;
  const sess = v41.getSession();
  const map = MASTERY_TO_HOST[sess.build.primaryMasteryId] ?? MASTERY_TO_HOST['4A'];
  const realm = sess.domain === 'expert' ? 'hardcore' : 'softcore';
  const heroName = (sess.heroMeta.heroName || '暮火新先驱').trim();

  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    const slots = Array.isArray(ChronicleRuntime.slots) ? ChronicleRuntime.slots : [];
    const mappedSlot = !forceCreateNewSlot
      ? slots.find(
          (s: any) =>
            s &&
            !s.isStandbyPreview &&
            !s.isFallenHardcore &&
            s.realm === realm &&
            resolveV41SlotIdForHostSlot(sess.domain, s.slotId) === sess.slotId,
        )
      : null;
    const existingMatch =
      mappedSlot ??
      (!forceCreateNewSlot
        ? slots.find(
            (s: any) =>
              !s.isFallenHardcore &&
              !s._v41SlotId &&
              s.realm === realm &&
              s.heroName === heroName &&
              s.primaryMastery === map.priKey,
          )
        : null);
    const hasSameDomainHostSlot = slots.some(
      (s: any) => s && !s.isStandbyPreview && !s.isFallenHardcore && s.realm === realm,
    );

    let createdNewSlot = false;
    if (existingMatch) {
      let hostMetaChanged = false;
      if (existingMatch.heroName !== heroName) {
        existingMatch.heroName = heroName;
        hostMetaChanged = true;
      }
      if (existingMatch.primaryMastery !== map.priKey) {
        existingMatch.primaryMastery = map.priKey;
        if (existingMatch.secondaryMastery === map.priKey) {
          existingMatch.secondaryMastery = map.secKey;
        }
        hostMetaChanged = true;
      }
      if (existingMatch.charBuild && existingMatch.charBuild.doctrine !== map.doc) {
        existingMatch.charBuild.doctrine = map.doc;
        hostMetaChanged = true;
      }
      if (ChronicleRuntime.activeSlotId !== existingMatch.slotId || hostMetaChanged) {
        ChronicleRuntime.loadSlotIntoLiveGame(existingMatch.slotId, false);
      }
      if (hostMetaChanged) {
        void ChronicleRuntime.flushToIdb?.(true);
      }
    } else if (forceCreateNewSlot || !ChronicleRuntime.hasActiveCharacter() || !hasSameDomainHostSlot) {
      ChronicleRuntime.createNewCharacterSlot(heroName, realm, map.priKey, map.secKey, 'pure_zero_legacy_lv1', map.doc);
      createdNewSlot = true;
    }
    if (closeCampfireToTown || createdNewSlot) {
      Game.paused = false;
    }
  }

  if (closeCampfireToTown && typeof document !== 'undefined') {
    closeV41CampfireOverlay();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && typeof SanctuaryBuildAndCodex?.closeCampfireHall === 'function') {
      SanctuaryBuildAndCodex.closeCampfireHall(true);
    } else {
      document.getElementById('campfireHallModal')?.classList.add('hidden');
    }
  }

  projectV41LoadoutToHostGameV4(v41);
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    renderAll();
  }
}

export async function syncV41SessionFromHostHero(
  heroName: string,
  realm: string,
  priKey: string,
  docCode = 'A',
  targetHostSlotId?: string,
): Promise<void> {
  const myEpoch = ++_v41SlotTransitionEpoch;
  _uninterruptibleMutationDepth += 1;
  try {
    const adapter = getGlobalV41Storage();
    const domain: SaveDomainV4 = realm === 'hardcore' ? 'expert' : 'normal';
    const hasCr = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized;
    const targetHostSlot = hasCr
      ? (targetHostSlotId
          ? ChronicleRuntime.slots.find((s: any) => s && s.slotId === targetHostSlotId) ?? ChronicleRuntime.getActiveSlot()
          : ChronicleRuntime.getActiveSlot())
      : null;
    const prevActive = getActiveV41LiveSession();
    const shared = captureSameDomainSharedAssets(domain, targetHostSlot?.slotId, false);
    const slotId = resolveV41SlotIdForHostSlot(domain, targetHostSlot?.slotId);
    const build = buildFreshSpecForHostMastery(priKey, docCode);
    const rawFresh = createFreshPioneerSessionV41({
      accountId: 'local_pioneer',
      domain,
      slotId,
      heroName,
      build,
      seed: generateFreshHeroSeedV41(),
      createdLogicalMs: nextLogicalClockMsV4(Date.now()),
    });
    let fresh = shared
      ? {
          ...rawFresh,
          itemSequence: Math.max(rawFresh.itemSequence, shared.minItemSequence),
          stash: shared.sharedStash,
          grail: mergeGrailUnion(domain, rawFresh.grail, shared.sharedGrail),
        }
      : rawFresh;

    // Bind provisional V41 session synchronously so zero ms of old character leaks,
    // but defer stamping host `_v41SlotId` until `commitSlotCas` commits `rev >= 1` below
    // so waiters on `_v41SlotId` cannot race `EXPECTED_REV_MISMATCH` against `provisionalLive` (rev 0).
    resetV41MainInventoryUiState();
    const provisionalLive = createBoundV41LiveSession({ initialSession: fresh, adapter });
    setGlobalV41Session(provisionalLive);

    await drainActiveSessionAndWavesV43(prevActive);
    if (myEpoch !== _v41SlotTransitionEpoch) return;
    if (prevActive && prevActive.getSession().domain === domain && prevActive.getSession().rev >= 1) {
      recordDomainVaultFromSession(prevActive);
    }
    const drainedShared = captureSameDomainSharedAssets(domain, targetHostSlot?.slotId, false);
    if (drainedShared) {
      fresh = {
        ...rawFresh,
        itemSequence: Math.max(rawFresh.itemSequence, drainedShared.minItemSequence),
        stash: drainedShared.sharedStash,
        grail: mergeGrailUnion(domain, rawFresh.grail, drainedShared.sharedGrail),
      };
    }

    let committedRev = 0;
    if (adapter) {
      const existing = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId });
      if (myEpoch !== _v41SlotTransitionEpoch) return;
      const expRev = existing.envelope?.rev ?? 0;
      let cas = await adapter.commitSlotCas(
        { accountId: 'local_pioneer', domain, slotId },
        toEnvelopeDraftV41(fresh, expRev + 1),
        { expectedRev: expRev },
      );
      if (cas.status === 'STALE_REV' && cas.currentRev !== undefined) {
        cas = await adapter.commitSlotCas(
          { accountId: 'local_pioneer', domain, slotId },
          toEnvelopeDraftV41(fresh, cas.currentRev + 1),
          { expectedRev: cas.currentRev },
        );
      }
      if (myEpoch !== _v41SlotTransitionEpoch) return;
      if (cas.status !== 'COMMITTED') {
        showToast(`角色存档写入被拒绝（${cas.errorCode ?? cas.status}）`, 'error');
        return;
      }
      committedRev = cas.committedRev ?? expRev + 1;
    }
    const nextLive = createBoundV41LiveSession({
      initialSession: { ...fresh, rev: committedRev },
      adapter,
    });
    if (targetHostSlot) {
      Object.assign(targetHostSlot, { _v41SlotId: slotId, _v41CreatedLogicalMs: fresh.heroMeta.createdLogicalMs });
    }
    setGlobalV41Session(nextLive);
    if (hasCr && targetHostSlot) {
      ChronicleRuntime.activeSlotId = targetHostSlot.slotId;
      ChronicleRuntime.loadSlotIntoLiveGame(targetHostSlot.slotId, true);
      projectV41LoadoutToHostGameV4(nextLive);
      SanctuaryBuildAndCodex?.resetSlotBreakpointBaseline?.(targetHostSlot);
      await ChronicleRuntime.flushToIdb?.(true);
    }
    closeV41CampfireOverlay();
    refreshAllV41Dom();
  } finally {
    _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
  }
}

export async function switchOrSyncActiveHostSlotToV41(): Promise<void> {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || !ChronicleRuntime.hasActiveCharacter()) {
    return;
  }
  const sl = ChronicleRuntime.getActiveSlot();
  if (!sl || sl.isStandbyPreview) return;
  const expectedHostSlotId = sl.slotId;
  const myEpoch = ++_v41SlotTransitionEpoch;
  const isStaleSwitch = () =>
    myEpoch !== _v41SlotTransitionEpoch || ChronicleRuntime.activeSlotId !== expectedHostSlotId;

  _uninterruptibleMutationDepth += 1;
  try {
    await drainActiveSessionAndWavesV43(getActiveV41LiveSession());
    if (isStaleSwitch()) return;
    const domain: SaveDomainV4 = sl.realm === 'hardcore' ? 'expert' : 'normal';
    const targetSlotId = resolveV41SlotIdForHostSlot(domain, sl.slotId);
    const cur = getActiveV41LiveSession();
    if (cur && cur.getSession().domain === domain && cur.getSession().slotId === targetSlotId) {
      await syncV41HeroProgressionFromHostSlotV4(sl);
      if (isStaleSwitch()) return;
      SanctuaryBuildAndCodex?.resetSlotBreakpointBaseline?.(sl);
      refreshAllV41Dom();
      return;
    }

    const shared = captureSameDomainSharedAssets(domain, sl.slotId, true);
    const adapter = getGlobalV41Storage();
    let hydratedSession = createFreshPioneerSessionV41({
      accountId: 'local_pioneer',
      domain,
      slotId: targetSlotId,
      heroName: String(sl.heroName || '先驱'),
      build: buildFreshSpecForHostMastery(String(sl.primaryMastery || 'zealot_penitent'), String(sl.charBuild?.doctrine || 'A')),
      seed: generateFreshHeroSeedV41(),
      createdLogicalMs: nextLogicalClockMsV4(Date.now()),
    });
    let targetRev = 0;

    if (adapter) {
      const loaded = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId: targetSlotId });
      if (isStaleSwitch()) return;
      if (loaded.envelope) {
        hydratedSession = sessionFromEnvelopeV41(loaded.envelope);
        targetRev = loaded.envelope.rev;
        const migV48 = applyV48RuleUpgradeReverifyOnce(sl, loaded.envelope);
        if (migV48.applied && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) void ChronicleRuntime.flushToIdb?.(true);
      } else {
        const seeded = shared
          ? {
              ...hydratedSession,
              itemSequence: Math.max(hydratedSession.itemSequence, shared.minItemSequence),
              stash: shared.sharedStash,
              grail: mergeGrailUnion(domain, hydratedSession.grail, shared.sharedGrail),
            }
          : hydratedSession;
        const cas = await adapter.commitSlotCas(
          { accountId: 'local_pioneer', domain, slotId: targetSlotId },
          toEnvelopeDraftV41(seeded, 1),
          { expectedRev: 0 },
        );
        if (isStaleSwitch()) return;
        if (cas.status !== 'COMMITTED') {
          showToast(`切换角色写入被拒绝（${cas.errorCode ?? cas.status}）`, 'error');
          return;
        }
        hydratedSession = seeded;
        Object.assign(sl, { _v41SlotId: targetSlotId, _v41CreatedLogicalMs: seeded.heroMeta.createdLogicalMs, v48RuleReverifyAppliedSchema: V48_RULE_REVERIFY_SCHEMA_TAG });
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) void ChronicleRuntime.flushToIdb?.(true);
        targetRev = cas.committedRev ?? 1;
      }
    } else if (shared) {
      hydratedSession = {
        ...hydratedSession,
        itemSequence: Math.max(hydratedSession.itemSequence, shared.minItemSequence),
        stash: shared.sharedStash,
        grail: mergeGrailUnion(domain, hydratedSession.grail, shared.sharedGrail),
      };
    }

    const nextLive = createBoundV41LiveSession({
      initialSession: { ...hydratedSession, rev: targetRev },
      adapter,
    });
    attachDomainVaultSync(nextLive);
    if (shared) {
      const syncRes = await nextLive.commitIntent({
        kind: 'sync_host_meta_v41',
        expectedRev: nextLive.getSession().rev,
        sharedStash: shared.sharedStash,
        sharedGrail: mergeGrailUnion(domain, nextLive.getSession().grail, shared.sharedGrail),
        minItemSequence: shared.minItemSequence,
      });
      if (!syncRes.ok) {
        showToast(`同步同域共享仓库失败（${syncRes.errorCode ?? syncRes.status}）`, 'error');
        return;
      }
    }
    if (isStaleSwitch()) return;
    resetV41MainInventoryUiState();
    setGlobalV41Session(nextLive);
    projectV41LoadoutToHostGameV4(nextLive);
    await syncV41HeroProgressionFromHostSlotV4(sl);
    if (isStaleSwitch()) return;
    await ChronicleRuntime.flushToIdb?.(true);
    if (isStaleSwitch()) return;
    SanctuaryBuildAndCodex?.resetSlotBreakpointBaseline?.(sl);
    refreshAllV41Dom();
  } finally {
    _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
  }
}

export async function healDuplicateRosterAndEnvelopesV43(
  adapterArg?: IV41StorageAdapter | null,
): Promise<boolean> {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || !Array.isArray(ChronicleRuntime.slots)) {
    return false;
  }
  if (!hasDuplicateHostSlotsV43(ChronicleRuntime.slots)) return false;

  const adapter = adapterArg === undefined ? getGlobalV41Storage() : adapterArg;
  const preferredKeep = new Map<string, number>();
  const bySid = new Map<string, number[]>();
  ChronicleRuntime.slots.forEach((s: any, idx: number) => {
    if (!s || s.isStandbyPreview || typeof s.slotId !== 'string' || !s.slotId.trim()) return;
    const sid = s.slotId.trim();
    bySid.set(sid, [...(bySid.get(sid) ?? []), idx]);
  });

  if (adapter) {
    for (const [sid, indices] of bySid.entries()) {
      if (indices.length <= 1) continue;
      const sample = ChronicleRuntime.slots[indices[0]];
      const dom: SaveDomainV4 = sample?.realm === 'hardcore' ? 'expert' : 'normal';
      const v41Sid = typeof sample?._v41SlotId === 'string' && sample._v41SlotId
        ? sample._v41SlotId
        : resolveV41SlotIdForHostSlot(dom, sid);
      try {
        const loaded = await adapter.loadSlot({ accountId: 'local_pioneer', domain: dom, slotId: v41Sid });
        const env = loaded.envelope;
        if (env) {
          let bestIdx = -1;
          let bestScore = -1e9;
          for (const idx of indices) {
            const cand = ChronicleRuntime.slots[idx];
            const nameMatch = String(cand?.heroName || '') === String(env.heroMeta.heroName || '') ? 10000 : 0;
            const lvlDiff = Math.abs(Number(cand?.level || 1) - Number(env.build.level || 1));
            const score = nameMatch - lvlDiff * 10 + Number(cand?.level || 1);
            if (score > bestScore) {
              bestScore = score;
              bestIdx = idx;
            }
          }
          if (bestIdx >= 0) preferredKeep.set(sid, bestIdx);
        }
      } catch {
        // Ignore adapter probe failures; deterministic level-based keeper fallback applies.
      }
    }
  }

  const repaired = repairDuplicateHostSlotsV43(ChronicleRuntime, preferredKeep);
  if (repaired.repairedCount <= 0) return false;

  if (adapter) {
    await hydrateDomainVaultsFromPersistedSlots(adapter);
    for (const sl of ChronicleRuntime.slots) {
      if (!sl || sl.isStandbyPreview) continue;
      const domain: SaveDomainV4 = sl.realm === 'hardcore' ? 'expert' : 'normal';
      const v41Sid = resolveV41SlotIdForHostSlot(domain, sl.slotId);
      const existing = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId: v41Sid });
      if (existing.envelope) {
        const envPri = HOST_PRI_TO_V41_MASTERY[String(sl.primaryMastery || '')]?.[0];
        const sameIdentity =
          existing.envelope.heroMeta.heroName === sl.heroName &&
          (!envPri || existing.envelope.build.primaryMasteryId[0] === envPri);
        if (sameIdentity) {
          Object.assign(sl, { _v41SlotId: v41Sid, _v41CreatedLogicalMs: existing.envelope.heroMeta.createdLogicalMs });
          continue;
        }
      }
      const shared = captureSameDomainSharedAssets(domain, sl.slotId, true);
      const baseSpec = buildFreshSpecForHostMastery(
        String(sl.primaryMastery || 'zealot_penitent'),
        String(sl.charBuild?.doctrine || 'A'),
      );
      const build: CharacterBuildSpecV4 = {
        ...baseSpec,
        level: Math.max(1, Math.min(99, Math.floor(Number(sl.level || 1)))),
      };
      const rawFresh = createFreshPioneerSessionV41({
        accountId: 'local_pioneer',
        domain,
        slotId: v41Sid,
        heroName: String(sl.heroName || '先驱'),
        build,
        seed: generateFreshHeroSeedV41(),
        createdLogicalMs: nextLogicalClockMsV4(Date.now()),
      });
      const isFallenHc = domain === 'expert' && Boolean(sl.isFallenHardcore);
      const seeded = {
        ...(shared
          ? {
              ...rawFresh,
              itemSequence: Math.max(rawFresh.itemSequence, shared.minItemSequence),
              stash: shared.sharedStash,
              grail: mergeGrailUnion(domain, rawFresh.grail, shared.sharedGrail),
            }
          : rawFresh),
        ...(isFallenHc
          ? {
              expertPermadeathFrozen: true,
              runtime: { ...rawFresh.runtime, life: 0 },
            }
          : {}),
      };
      const expRev = existing.envelope?.rev ?? 0;
      const cas = await adapter.commitSlotCas(
        { accountId: 'local_pioneer', domain, slotId: v41Sid },
        toEnvelopeDraftV41(seeded, expRev + 1),
        { expectedRev: expRev },
      );
      if (cas.status === 'COMMITTED') {
        Object.assign(sl, { _v41SlotId: v41Sid, _v41CreatedLogicalMs: seeded.heroMeta.createdLogicalMs });
      }
    }
    if (adapter.readArchiveSnapshot && adapter.deleteSlot) {
      const liveCoords = new Set(
        ChronicleRuntime.slots
          .filter((sl: any) => sl && !sl.isStandbyPreview)
          .map((sl: any) => {
            const dom: SaveDomainV4 = sl.realm === 'hardcore' ? 'expert' : 'normal';
            return `${dom}:${resolveV41SlotIdForHostSlot(dom, sl.slotId)}`;
          }),
      );
      const snap = await adapter.readArchiveSnapshot();
      for (const env of snap.envelopes) {
        if (!liveCoords.has(`${env.domain}:${env.slotId}`)) {
          await adapter.deleteSlot({ accountId: 'local_pioneer', domain: env.domain, slotId: env.slotId });
        }
      }
    }
  }

  ChronicleRuntime.loadSlotIntoLiveGame(ChronicleRuntime.activeSlotId, true);
  await ChronicleRuntime.flushToIdb?.(true);
  if (typeof SanctuaryBuildAndCodex !== 'undefined') {
    SanctuaryBuildAndCodex.campfirePreviewSlotId = ChronicleRuntime.activeSlotId;
    SanctuaryBuildAndCodex.campfirePreviewIndex = ChronicleRuntime.slots.findIndex(
      (s: any) => s && s.slotId === ChronicleRuntime.activeSlotId,
    );
    SanctuaryBuildAndCodex.renderCampfireSelectorUI?.();
  }
  return true;
}

export function deleteSingleHeroEverywhereV41(
  targetHostSlotId: string,
  targetRosterIndex?: number,
): Promise<boolean> {
  const slots = ChronicleRuntime.slots;
  const target = targetRosterIndex === undefined
    ? slots?.find((s: any) => s?.slotId === targetHostSlotId)
    : slots?.[targetRosterIndex];
  if (!target || target.isStandbyPreview || target.slotId !== targetHostSlotId) return Promise.resolve(false);
  // A queued deletion must never follow a shifted index or a reused slot ID.
  const run = () => runDeleteSingleHeroEverywhereV41(targetHostSlotId, target);
  const op = _pendingDeleteOrWipePromiseV41.then(run, run);
  _pendingDeleteOrWipePromiseV41 = op;
  return op;
}

async function runDeleteSingleHeroEverywhereV41(
  targetHostSlotId: string,
  target: (typeof ChronicleRuntime.slots)[number],
): Promise<boolean> {
  const adapter = getGlobalV41Storage();
  if (hasDuplicateHostSlotsV43(ChronicleRuntime.slots)) {
    await healDuplicateRosterAndEnvelopesV43(adapter);
  }
  const targetIdx = ChronicleRuntime.slots.indexOf(target);
  if (targetIdx < 0 || target.slotId !== targetHostSlotId) return false;
  const slotObj = target;
  const actualHostSlotId = targetHostSlotId;

  _uninterruptibleMutationDepth += 1;
  try {
    await drainActiveSessionAndWavesV43(getActiveV41LiveSession());
    const heroName = String(slotObj.heroName || '先驱');
    const domain: SaveDomainV4 = slotObj.realm === 'hardcore' ? 'expert' : 'normal';
    const v41SlotId = resolveV41SlotIdForHostSlot(domain, actualHostSlotId);
    const sharedV41WithOther = ChronicleRuntime.slots.some(
      (s: any, idx: number) =>
        idx !== targetIdx &&
        s &&
        !s.isStandbyPreview &&
        (s.realm === 'hardcore' ? 'expert' : 'normal') === domain &&
        resolveV41SlotIdForHostSlot(domain, s.slotId) === v41SlotId,
    );
    if (adapter?.deleteSlot && !sharedV41WithOther) {
      try {
        await adapter.deleteSlot({ accountId: 'local_pioneer', domain, slotId: v41SlotId });
      } catch {
        showToast('删除角色被拒绝：当前窗口无存档写权', 'error');
        return false;
      }
    }

    ChronicleRuntime.slots.splice(targetIdx, 1);
    if (ChronicleRuntime.itemsLedger && typeof ChronicleRuntime.itemsLedger === 'object') {
      const charPrefix = `char:${actualHostSlotId}:`;
      for (const [uid, rec] of Object.entries<any>(ChronicleRuntime.itemsLedger)) {
        if (typeof rec?.ownerScope === 'string' && rec.ownerScope.startsWith(charPrefix)) {
          delete ChronicleRuntime.itemsLedger[uid];
        }
      }
    }
    purgeDeletedHeroRealmStateV48(ChronicleRuntime.realms, slotObj, ChronicleRuntime.slots, v41SlotId);
    clearRealmLiveCacheForDeletedSlotV48(actualHostSlotId, v41SlotId);
    const remainingSameDomain = ChronicleRuntime.slots.filter(
      (s: any) => s && !s.isStandbyPreview && (s.realm === 'hardcore' ? 'expert' : 'normal') === domain,
    );
    const realmPrefix = domain === 'expert' ? 'hardcore:' : 'softcore:';
    if (remainingSameDomain.length === 0) {
      delete _domainVaultByDomain[domain];
      if (ChronicleRuntime.realms) {
        for (const [rk, rObj] of Object.entries<any>(ChronicleRuntime.realms)) {
          if (rObj && rk.startsWith(realmPrefix)) {
            delete rObj._v41LatestSlotId;
            delete rObj._v41LatestRev;
          }
        }
      }
      if (adapter?.wipeAllSlots) await adapter.wipeAllSlots(domain);
    } else if (ChronicleRuntime.realms) {
      const fallbackV41Id = resolveV41SlotIdForHostSlot(domain, remainingSameDomain[0].slotId);
      for (const [rk, rObj] of Object.entries<any>(ChronicleRuntime.realms)) {
        if (rObj && rk.startsWith(realmPrefix) && rObj._v41LatestSlotId === v41SlotId) {
          rObj._v41LatestSlotId = fallbackV41Id;
        }
      }
    }

    if (ChronicleRuntime.slots.length > 0) {
      const nextPick = ChronicleRuntime.slots.find((s: any) => !s.isFallenHardcore) || ChronicleRuntime.slots[0];
      ChronicleRuntime.activeSlotId = nextPick.slotId;
      ChronicleRuntime.loadSlotIntoLiveGame(nextPick.slotId, true);
      await ChronicleRuntime.flushToIdb?.(true);
      await switchOrSyncActiveHostSlotToV41();
      if (typeof SanctuaryBuildAndCodex !== 'undefined') {
        SanctuaryBuildAndCodex.campfireArmedDeleteSlotId = null;
        SanctuaryBuildAndCodex.campfireArmedDeleteIndex = -1;
        SanctuaryBuildAndCodex.campfirePreviewSlotId = nextPick.slotId;
        SanctuaryBuildAndCodex.campfirePreviewIndex = ChronicleRuntime.slots.indexOf(nextPick);
        SanctuaryBuildAndCodex.renderCampfireSelectorUI?.();
      }
    } else {
      ChronicleRuntime.activeSlotId = null;
      await ChronicleRuntime.wipeAllChronicleData?.();
      const blank = createBoundV41LiveSession({
        initialSession: createFreshPioneerSessionV41({
          accountId: 'local_pioneer',
          domain: 'normal',
          slotId: 'v41_normal_slot_1',
          heroName: '暮火新先驱',
          build: buildFreshSpecForHostMastery('zealot_penitent', 'A'),
          seed: generateFreshHeroSeedV41(),
        }),
        adapter,
      });
      resetV41MainInventoryUiState();
      setGlobalV41Session(blank);
      if (typeof SanctuaryBuildAndCodex !== 'undefined') {
        SanctuaryBuildAndCodex.campfireArmedDeleteSlotId = null;
        SanctuaryBuildAndCodex.campfireArmedDeleteIndex = -1;
        SanctuaryBuildAndCodex.campfirePreviewIndex = -1;
        SanctuaryBuildAndCodex.campfireMode = 'first_sight';
        SanctuaryBuildAndCodex.campfireWizardStep = 1;
        SanctuaryBuildAndCodex.openCampfireHall?.();
      }
    }
    showToast(`已删除角色【${heroName}】`, 'gold');
    refreshAllV41Dom();
    return true;
  } finally {
    _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
  }
}

export async function wipeDomainOrAllSavesV41(scope: 'domain' | 'all'): Promise<void> {
  _uninterruptibleMutationDepth += 1;
  try {
    await drainActiveSessionAndWavesV43(getActiveV41LiveSession());
    const adapter = getGlobalV41Storage();
    const curDomain: SaveDomainV4 = getActiveV41LiveSession()?.getSession().domain ?? 'normal';
    _armedArchiveWipeKind = null;

    if (scope === 'all') {
      if (adapter?.wipeAllSlots) {
        try {
          await adapter.wipeAllSlots();
        } catch {
          showToast('清空存档被拒绝：当前窗口无存档写权', 'error');
          return;
        }
      }
      if (typeof ChronicleRuntime !== 'undefined') {
        const hostWiped = await ChronicleRuntime.wipeAllChronicleData?.();
        if (hostWiped === false) return;
      }
      delete _domainVaultByDomain.normal;
      delete _domainVaultByDomain.expert;
      if (typeof localStorage !== 'undefined') {
        for (const k of Object.keys(localStorage)) {
          if (k.startsWith('pd:v41:') || k.startsWith('vault43:')) localStorage.removeItem(k);
        }
      }
      const blank = createBoundV41LiveSession({
        initialSession: createFreshPioneerSessionV41({
          accountId: 'local_pioneer',
          domain: 'normal',
          slotId: 'v41_normal_slot_1',
          heroName: '暮火新先驱',
          build: buildFreshSpecForHostMastery('zealot_penitent', 'A'),
          seed: generateFreshHeroSeedV41(),
        }),
        adapter,
      });
      resetV41MainInventoryUiState();
      setGlobalV41Session(blank);
      closeV41CampfireOverlay();
      if (typeof SanctuaryBuildAndCodex !== 'undefined') {
        SanctuaryBuildAndCodex.campfireArmedDeleteSlotId = null;
        SanctuaryBuildAndCodex.campfireArmedDeleteIndex = -1;
        SanctuaryBuildAndCodex.campfirePreviewIndex = -1;
        SanctuaryBuildAndCodex.campfireMode = 'first_sight';
        SanctuaryBuildAndCodex.campfireWizardStep = 1;
        SanctuaryBuildAndCodex.openCampfireHall?.();
      }
      const banner = document.getElementById('v41ArchiveStatusBanner');
      if (banner) banner.textContent = '已彻底删除全部本地存档与公共仓库，重置至初见篝火。';
      showToast('已彻底清空全部本地存档，可重新创建先驱！', 'gold');
      refreshAllV41Dom();
      return;
    }

    if (adapter?.wipeAllSlots) {
      try {
        await adapter.wipeAllSlots(curDomain);
      } catch {
        showToast('清空当前域存档被拒绝：当前窗口无存档写权', 'error');
        return;
      }
    }
    delete _domainVaultByDomain[curDomain];
    if (typeof ChronicleRuntime !== 'undefined' && Array.isArray(ChronicleRuntime.slots)) {
      const targetRealm = curDomain === 'expert' ? 'hardcore' : 'softcore';
      ChronicleRuntime.slots = ChronicleRuntime.slots.filter((s: any) => s && s.realm !== targetRealm);
      if (ChronicleRuntime.slots.length > 0) {
        const nextPick = ChronicleRuntime.slots[0];
        ChronicleRuntime.activeSlotId = nextPick.slotId;
        ChronicleRuntime.loadSlotIntoLiveGame(nextPick.slotId, false);
        await ChronicleRuntime.flushToIdb?.(true);
        await switchOrSyncActiveHostSlotToV41();
      } else {
        await ChronicleRuntime.wipeAllChronicleData?.();
        const blank = createBoundV41LiveSession({
          initialSession: createFreshPioneerSessionV41({
            accountId: 'local_pioneer',
            domain: curDomain,
            slotId: curDomain === 'expert' ? 'v41_expert_slot_1' : 'v41_normal_slot_1',
            heroName: '暮火新先驱',
            build: buildFreshSpecForHostMastery('zealot_penitent', 'A'),
            seed: generateFreshHeroSeedV41(),
          }),
          adapter,
        });
        resetV41MainInventoryUiState();
        setGlobalV41Session(blank);
        closeV41CampfireOverlay();
        if (typeof SanctuaryBuildAndCodex !== 'undefined') {
          SanctuaryBuildAndCodex.campfireMode = 'first_sight';
          SanctuaryBuildAndCodex.campfireWizardStep = 1;
          SanctuaryBuildAndCodex.openCampfireHall?.();
        }
      }
    }
    const domZh = curDomain === 'expert' ? '专家模式' : '普通模式';
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) banner.textContent = `已清空【${domZh}】存档与公共仓库。`;
    showToast(`已清空【${domZh}】全部角色与公共仓库！`, 'gold');
    refreshAllV41Dom();
  } finally {
    _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
  }
}

async function runBundleArchiveUiV42(raw?: string): Promise<string | boolean> {
  if (isV41SanctuaryMutationInFlight()) throw new Error('存档操作进行中，请稍后重试');
  const adapter = getGlobalV41Storage();
  const hooks = getShellLeaseHooksV4();
  const lease = hooks?.captureWriteValidityCheck?.();
  if (!adapter || !lease || !hooks?.isActiveForNewWork?.()) throw new Error('游戏正在另一窗口运行，请在活跃窗口操作完整存档备份');
  const op = hooks.beginOperation?.('bundle_archive');
  if (!op) throw new Error('当前正在保存其他进度，请稍后再试');
  let runtimeReady = true;
  const paused = Game.paused;
  Game.paused = true;
  _uninterruptibleMutationDepth += 1;
  try {
    await waitForV41SettlementDrainV4();
    await getActiveV41LiveSession()?.waitForPendingWrites();
    if (!lease() || !await ChronicleRuntime.flushToIdb(true)) throw new Error('无法保存当前一致状态');
    return await runExclusiveHostSaveV42(async () => {
      const before = JSON.stringify([ChronicleRuntime.slots, ChronicleRuntime.realms, ChronicleRuntime.itemsLedger,
        ChronicleRuntime.activeSlotId, ChronicleRuntime.offlineAck, ChronicleRuntime.unclaimedOfflineSeconds]);
      const valid = () => lease() && op.isScopeValid() && JSON.stringify([ChronicleRuntime.slots, ChronicleRuntime.realms,
        ChronicleRuntime.itemsLedger, ChronicleRuntime.activeSlotId, ChronicleRuntime.offlineAck,
        ChronicleRuntime.unclaimedOfflineSeconds]) === before;
      const host = ChronicleRuntime.getStorageAdapter();
      if (raw === undefined) return exportBundleArchiveV42(host, adapter, valid);
      runtimeReady = false;
      const writeCtx = op.scope ? { scope: op.scope, drainTaskId: op.taskId } : undefined;
      const doImport = () => importBundleArchiveV42(host, adapter, raw, valid, message => window.confirm(message), writeCtx);
      const bundle = await (hooks.runWithinDrainTask ? hooks.runWithinDrainTask(op.taskId, doImport) : doImport());
      publishArchiveToRuntimeV42(ChronicleRuntime, bundle);
      nextLogicalClockMsV4(bundle.savedAt);
      resetDomainVaultCacheV41();
      ChronicleRuntime.loadSlotIntoLiveGame(ChronicleRuntime.activeSlotId, true);
      const restored = await initOrRestoreV41BrowserSession();
      if (!restored.ok) throw new Error('存档备份已写入，但当前角色未能即时加载，请重新打开页面查看');
      runtimeReady = true;
      ChronicleRuntime.renderExpeditionAndSlotsUI?.();
      showToast('完整存档备份恢复成功', 'gold');
      return true;
    });
  } finally {
    op.complete();
    _uninterruptibleMutationDepth -= 1;
    Game.paused = lease() && runtimeReady && !ChronicleRuntime.getActiveSlot()?.isFallenHardcore ? paused : true;
  }
}

function exposeGlobalV41Hooks(): void {
  const g = globalThis as { PerpetualDuskV41?: Record<string, unknown> };
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.exportBundleArchive = () => runBundleArchiveUiV42();
    g.PerpetualDuskV41.importBundleArchive = (raw: string) => runBundleArchiveUiV42(raw);
    g.PerpetualDuskV41.syncHostHeroFromV41 = (forceCreate = false, closeToTown = false) =>
      syncHostHeroFromV41Session(Boolean(forceCreate), Boolean(closeToTown));
    g.PerpetualDuskV41.syncV41FromHostHero = syncV41SessionFromHostHero;
    g.PerpetualDuskV41.switchOrSyncActiveHostSlot = switchOrSyncActiveHostSlotToV41;
    g.PerpetualDuskV41.deleteSingleHeroEverywhere = deleteSingleHeroEverywhereV41;
    bindUiShellToPorts({ deleteSingleHeroEverywhere: (sid: string) => deleteSingleHeroEverywhereV41(sid) });
    g.PerpetualDuskV41.healDuplicateRoster = () => healDuplicateRosterAndEnvelopesV43();
    g.PerpetualDuskV41.wipeDomainOrAllSaves = wipeDomainOrAllSavesV41;
  }
}

export interface V41BrowserRestoreResult {
  readonly ok: boolean;
  readonly status: 'RESTORED' | 'EMPTY_NO_HERO' | 'READ_ERROR' | 'CORRUPT' | 'SUMMARY_MISMATCH';
  readonly domain: SaveDomainV4;
  readonly v41SlotId: string;
  readonly v41Rev: number;
  readonly errorCode?: string;
  readonly message?: string;
  readonly summaryMismatch?: boolean;
}

async function hydrateDomainVaultsFromPersistedSlots(adapter: IV41StorageAdapter): Promise<void> {
  resetDomainVaultCacheV41();
  if (typeof ChronicleRuntime === 'undefined' || !Array.isArray(ChronicleRuntime.slots)) return;
  for (const domain of ['normal', 'expert'] as const) {
    const domainHostSlots = ChronicleRuntime.slots.filter(
      (s: any) => s && !s.isStandbyPreview && (s.realm === 'hardcore' ? 'expert' : 'normal') === domain,
    );
    if (domainHostSlots.length === 0) continue;
    const preferredV41SlotId = readAuthoritativeDomainSlotFromHostRealm(domain);
    let chosenStash: readonly EquipmentInstanceV41[] | null = null;
    let chosenScoreSeq = -1;
    let chosenScoreRev = -1;
    let unionGrail: GrailDomainLedgerV41 | null = null;
    let maxSeq = 0;

    for (const hs of domainHostSlots) {
      const sid = resolveV41SlotIdForHostSlot(domain, hs.slotId);
      const loaded = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId: sid });
      if (loaded.status !== 'OK' || !loaded.envelope) continue;
      const env = loaded.envelope;
      const cleanStash = dedupeEquipmentByUid(env.stash);
      unionGrail = unionGrail ? mergeGrailUnion(domain, unionGrail, env.grail) : env.grail;
      maxSeq = Math.max(maxSeq, env.itemSequence, extractMaxUidSeq(cleanStash), extractMaxUidSeq(env.inventory));
      const isPreferred = Boolean(preferredV41SlotId && sid === preferredV41SlotId);
      const isNewer =
        env.itemSequence > chosenScoreSeq ||
        (env.itemSequence === chosenScoreSeq && env.rev >= chosenScoreRev);
      if (isPreferred || (!preferredV41SlotId && isNewer) || chosenStash === null) {
        chosenStash = cleanStash;
        chosenScoreSeq = isPreferred ? Number.MAX_SAFE_INTEGER : env.itemSequence;
        chosenScoreRev = isPreferred ? Number.MAX_SAFE_INTEGER : env.rev;
      }
    }
    if (chosenStash !== null && unionGrail) {
      _domainVaultByDomain[domain] = {
        sharedStash: chosenStash,
        sharedGrail: unionGrail,
        maxItemSequence: maxSeq,
      };
    }
  }
}

export function buildCurrentTabLeaseHandoffSummary(): TabLeaseHandoffSummaryV41 {
  const hasHero = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.hasActiveCharacter();
  const activeHostSlot = hasHero ? ChronicleRuntime.getActiveSlot() : null;
  const activeV41 = getActiveV41LiveSession()?.getSession() ?? null;
  const domain: SaveDomainV4 = activeHostSlot
    ? (activeHostSlot.realm === 'hardcore' ? 'expert' : 'normal')
    : (activeV41?.domain ?? 'normal');
  const v41SlotId = activeHostSlot
    ? resolveV41SlotIdForHostSlot(domain, activeHostSlot.slotId)
    : (activeV41?.slotId ?? (domain === 'expert' ? 'v41_expert_slot_1' : 'v41_normal_slot_1'));
  return {
    accountId: activeV41?.accountId ?? 'local_pioneer',
    activeHostSlotId: hasHero ? String(ChronicleRuntime.activeSlotId || activeHostSlot?.slotId || '') : '',
    hasActiveCharacter: hasHero,
    domain,
    v41SlotId,
    v41Rev: hasHero ? (activeV41?.rev ?? 0) : 0,
    hostCrc32: typeof ChronicleRuntime !== 'undefined' ? String(ChronicleRuntime.lastCrc32 || '00000000') : '00000000',
    unclaimedOfflineSeconds: typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getUnclaimedOfflineSeconds() : 0,
    savedAtMs: Date.now(),
  };
}

function checkHandoffSummaryMatch(
  summary: TabLeaseHandoffSummaryV41,
  actual: {
    readonly hasHero: boolean;
    readonly activeHostSlotId: string;
    readonly hostCrc32: string;
    readonly domain: SaveDomainV4;
    readonly v41SlotId: string;
    readonly v41Rev: number;
  },
): string | null {
  if (summary.hasActiveCharacter !== actual.hasHero) {
    return `角色名册状态不符（期望 hasHero=${summary.hasActiveCharacter}，实际 ${actual.hasHero}）`;
  }
  if (summary.hostCrc32 && actual.hostCrc32 !== summary.hostCrc32) {
    return `宿主存档校验值不符（期望 ${summary.hostCrc32}，实际 ${actual.hostCrc32}）`;
  }
  if (!summary.hasActiveCharacter) return null;
  if (summary.activeHostSlotId !== actual.activeHostSlotId) {
    return `活动角色槽不符（期望 ${summary.activeHostSlotId}，实际 ${actual.activeHostSlotId}）`;
  }
  if (summary.domain !== actual.domain || summary.v41SlotId !== actual.v41SlotId) {
    return `V4.1 槽映射不符（期望 ${summary.domain}/${summary.v41SlotId}，实际 ${actual.domain}/${actual.v41SlotId}）`;
  }
  if (actual.v41Rev < summary.v41Rev) {
    return `V4.1 存档版本过旧（期望 >= #${summary.v41Rev}，实际 #${actual.v41Rev}）`;
  }
  return null;
}

async function restoreActiveV41Once(
  adapter: IV41StorageAdapter | null,
  handoffSummary: TabLeaseHandoffSummaryV41 | null,
): Promise<{
  readonly result: V41BrowserRestoreResult;
  readonly liveSession: V41LiveSession | null;
}> {
  const hasHero = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.hasActiveCharacter();
  const activeHostSlot = hasHero ? ChronicleRuntime.getActiveSlot() : null;
  const domain: SaveDomainV4 = activeHostSlot && !activeHostSlot.isStandbyPreview
    ? (activeHostSlot.realm === 'hardcore' ? 'expert' : 'normal')
    : 'normal';
  const targetSlotId = activeHostSlot && !activeHostSlot.isStandbyPreview
    ? resolveV41SlotIdForHostSlot(domain, activeHostSlot.slotId)
    : 'v41_normal_slot_1';
  const hostCrc32 = typeof ChronicleRuntime !== 'undefined' ? String(ChronicleRuntime.lastCrc32 || '00000000') : '00000000';

  if (adapter) {
    try {
      await hydrateDomainVaultsFromPersistedSlots(adapter);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'V41_VAULT_READ_ERROR');
      return {
        liveSession: null,
        result: { ok: false, status: 'READ_ERROR', domain, v41SlotId: targetSlotId, v41Rev: 0, errorCode: msg, message: msg },
      };
    }
  }

  if (!hasHero) {
    const mismatch = handoffSummary
      ? checkHandoffSummaryMatch(handoffSummary, {
          hasHero: false, activeHostSlotId: '', hostCrc32, domain: 'normal', v41SlotId: targetSlotId, v41Rev: 0,
        })
      : null;
    if (mismatch) {
      return {
        liveSession: null,
        result: {
          ok: false, status: 'SUMMARY_MISMATCH', domain, v41SlotId: targetSlotId, v41Rev: 0,
          errorCode: 'HANDOFF_SUMMARY_MISMATCH', message: mismatch, summaryMismatch: true,
        },
      };
    }
    const existing = getActiveV41LiveSession();
    if (existing) {
      existing.bindWriteTokenCapturer(captureSessionWriteTokenCheck);
      attachDomainVaultSync(existing);
    }
    return {
      liveSession: existing,
      result: { ok: true, status: 'EMPTY_NO_HERO', domain, v41SlotId: targetSlotId, v41Rev: existing?.getSession().rev ?? 0 },
    };
  }

  if (!adapter) {
    const existing = getActiveV41LiveSession();
    if (existing) existing.bindWriteTokenCapturer(captureSessionWriteTokenCheck);
    return {
      liveSession: existing,
      result: { ok: true, status: 'RESTORED', domain, v41SlotId: targetSlotId, v41Rev: existing?.getSession().rev ?? 0 },
    };
  }

  let loaded: Awaited<ReturnType<IV41StorageAdapter['loadSlot']>>;
  try {
    loaded = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId: targetSlotId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || 'V41_LOAD_ERROR');
    return {
      liveSession: null,
      result: { ok: false, status: 'READ_ERROR', domain, v41SlotId: targetSlotId, v41Rev: 0, errorCode: msg, message: msg },
    };
  }

  if (loaded.status === 'READONLY_RECOVERY') {
    return {
      liveSession: null,
      result: {
        ok: false, status: 'CORRUPT', domain, v41SlotId: targetSlotId, v41Rev: 0,
        errorCode: loaded.errorCode ?? 'V41_SLOT_CORRUPT',
        message: `存档槽 ${targetSlotId} 校验损坏（${loaded.errorCode ?? 'READONLY_RECOVERY'}），已暂停启动以防覆盖。`,
      },
    };
  }

  const actualRev = loaded.envelope?.rev ?? 0;
  if (handoffSummary) {
    const mismatch = checkHandoffSummaryMatch(handoffSummary, {
      hasHero: true,
      activeHostSlotId: String(ChronicleRuntime.activeSlotId || activeHostSlot?.slotId || ''),
      hostCrc32,
      domain,
      v41SlotId: targetSlotId,
      v41Rev: actualRev,
    });
    if (mismatch) {
      return {
        liveSession: null,
        result: {
          ok: false, status: 'SUMMARY_MISMATCH', domain, v41SlotId: targetSlotId, v41Rev: actualRev,
          errorCode: 'HANDOFF_SUMMARY_MISMATCH', message: mismatch, summaryMismatch: true,
        },
      };
    }
  }

  if (loaded.status === 'OK' && loaded.envelope) {
    const restoredSession = sessionFromEnvelopeV41(loaded.envelope);
    const live = createBoundV41LiveSession({ initialSession: restoredSession, adapter });
    return {
      liveSession: live,
      result: { ok: true, status: 'RESTORED', domain, v41SlotId: targetSlotId, v41Rev: restoredSession.rev },
    };
  }

  // Host has active character, V41 slot is cleanly EMPTY (e.g. cold host-only save): hydrate in memory without blindly overwriting disk if handoff expected rev > 0.
  const fresh = createFreshPioneerSessionV41({
    accountId: 'local_pioneer',
    domain,
    slotId: targetSlotId,
    heroName: String(activeHostSlot?.heroName || '先驱'),
    build: buildFreshSpecForHostMastery(String(activeHostSlot?.primaryMastery || 'zealot_penitent'), String(activeHostSlot?.charBuild?.doctrine || 'A')),
    seed: generateFreshHeroSeedV41(),
    createdLogicalMs: nextLogicalClockMsV4(Date.now()),
  });
  const live = createBoundV41LiveSession({ initialSession: fresh, adapter });
  return {
    liveSession: live,
    result: { ok: true, status: 'RESTORED', domain, v41SlotId: targetSlotId, v41Rev: 0 },
  };
}

export async function initOrRestoreV41BrowserSession(
  handoffSummary: TabLeaseHandoffSummaryV41 | null = null,
): Promise<V41BrowserRestoreResult> {
  resetV41MainInventoryUiState();
  exposeGlobalV41Hooks();
  const adapter = getGlobalV41Storage();

  let attempt = await restoreActiveV41Once(adapter, handoffSummary);
  if (!attempt.result.ok && attempt.result.summaryMismatch && handoffSummary) {
    // §3.1 #5: Re-read once on summary mismatch before pausing with recovery prompt.
    if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.init === 'function') {
      const hostRetry = await ChronicleRuntime.init();
      if (hostRetry && !hostRetry.ok) {
        return {
          ok: false,
          status: hostRetry.status === 'CORRUPT' ? 'CORRUPT' : 'READ_ERROR',
          domain: handoffSummary.domain,
          v41SlotId: handoffSummary.v41SlotId,
          v41Rev: 0,
          errorCode: hostRetry.errorCode,
          message: `重读宿主存档失败：${hostRetry.errorCode ?? hostRetry.status}`,
        };
      }
    }
    attempt = await restoreActiveV41Once(adapter, handoffSummary);
  }

  if (!attempt.result.ok) {
    return attempt.result;
  }

  if (attempt.liveSession) {
    setGlobalV41Session(attempt.liveSession);
  }
  if (await healDuplicateRosterAndEnvelopesV43(adapter)) {
    await switchOrSyncActiveHostSlotToV41();
  }
  refreshAllV41Dom();
  return attempt.result;
}

export function bindV41SanctuaryUiEvents(): void {
  if (typeof document === 'undefined') return;
  bindV41MainInventoryEvents();
  bindV41MainWorkshopEvents();
  bindV41MainGrailEvents();
  bindV44BattleTelemetryAndDefeatEvents();
  bindV44GrailAndCodexLoopEvents();
  exposeGlobalV41Hooks();

  document.getElementById('btnCampfireOpenV41Panel')?.addEventListener('click', openV41CampfireOverlay);
  document.getElementById('btnCampfireFooterOpenV41Panel')?.addEventListener('click', openV41CampfireOverlay);
  document.getElementById('btnHudOpenV41Panel')?.addEventListener('click', openV41CampfireOverlay);
  document.getElementById('btnV41CloseArchiveOverlay')?.addEventListener('click', closeV41CampfireOverlay);

  document.getElementById('btnV41CloseCampfireToTown')?.addEventListener('click', () => {
    syncHostHeroFromV41Session(false, true);
    refreshAllV41Dom();
  });

  document.getElementById('btnV41ReloadFromIdb')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const res = await v41.reloadFromGateway();
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) {
      banner.textContent = res.ok
        ? `已从本地存档库重载恢复 (${v41.getSession().heroMeta.heroName} · 版本 #${v41.getSession().rev})`
        : `本地暂无已保存存档 (${res.errorCode ?? 'EMPTY'})`;
    }
    if (res.ok) {
      recordDomainVaultFromSession(v41);
      syncHostHeroFromV41Session(false, false);
    }
    refreshAllV41Dom();
  });

  document.getElementById('btnV41DeleteCurrentDomainSave')?.addEventListener('click', async () => {
    if (_armedArchiveWipeKind !== 'domain') {
      _armedArchiveWipeKind = 'domain';
      syncArchiveWipeButtonsDom();
      return;
    }
    await wipeDomainOrAllSavesV41('domain');
  });

  document.getElementById('btnV41WipeAllLocalSaves')?.addEventListener('click', async () => {
    if (_armedArchiveWipeKind !== 'all') {
      _armedArchiveWipeKind = 'all';
      syncArchiveWipeButtonsDom();
      return;
    }
    await wipeDomainOrAllSavesV41('all');
  });

  document.getElementById('btnV41CreateFreshHero')?.addEventListener('click', async () => {
    if (isV41SanctuaryMutationInFlight()) return;
    _uninterruptibleMutationDepth += 1;
    let rollbackCreatedHostSlot = () => {};
    try {
      await _pendingDeleteOrWipePromiseV41.catch(() => {});
      await drainActiveSessionAndWavesV43(getActiveV41LiveSession());
      const adapter = getGlobalV41Storage();
      const heroName = ((document.getElementById('inpV41HeroName') as HTMLInputElement | null)?.value || '暮火新先驱').trim() || '暮火新先驱';
      const domain = (((document.getElementById('selV41Domain') as HTMLSelectElement | null)?.value || 'normal') as SaveDomainV4);
      const masteryId = (document.getElementById('selV41MasteryId') as HTMLSelectElement | null)?.value || '4A';
      const map = MASTERY_TO_HOST[masteryId] ?? MASTERY_TO_HOST['4A'];
      const realm = domain === 'expert' ? 'hardcore' : 'softcore';

      const hasCr = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized;
      const prevActiveSlotId = hasCr ? ChronicleRuntime.activeSlotId : undefined;
      const prevPaused = Game.paused;
      let createdHostSlotId: string | undefined;
      rollbackCreatedHostSlot = () => {
        if (!hasCr || !createdHostSlotId) return;
        const targetId = createdHostSlotId;
        createdHostSlotId = undefined;
        ChronicleRuntime.slots = ChronicleRuntime.slots.filter((s: { slotId: string }) => s.slotId !== targetId);
        if (ChronicleRuntime.itemsLedger && typeof ChronicleRuntime.itemsLedger === 'object') {
          for (const [uid, rec] of Object.entries<any>(ChronicleRuntime.itemsLedger)) {
            if (rec?.ownerScope?.startsWith(`char:${targetId}:`)) delete ChronicleRuntime.itemsLedger[uid];
          }
        }
        if (prevActiveSlotId && ChronicleRuntime.slots.some((s: { slotId: string }) => s.slotId === prevActiveSlotId)) {
          ChronicleRuntime.activeSlotId = prevActiveSlotId;
        } else {
          ChronicleRuntime.activeSlotId = ChronicleRuntime.slots[0]?.slotId ?? '';
        }
        ChronicleRuntime.loadSlotIntoLiveGame?.(ChronicleRuntime.activeSlotId, true);
        void ChronicleRuntime.flushToIdb?.(true);
        Game.paused = prevPaused;
        renderAll();
        refreshAllV41Dom();
      };
      if (hasCr) {
        const created = ChronicleRuntime.createNewCharacterSlot(heroName, realm, map.priKey, map.secKey, 'pure_zero_legacy_lv1', map.doc);
        if (!created?.slotId) {
          showToast('创建角色失败：无法初始化宿主槽位', 'error');
          return;
        }
        createdHostSlotId = created.slotId;
        Game.paused = false;
      }

      const shared = captureSameDomainSharedAssets(domain, createdHostSlotId, false);
      const slotId = resolveV41SlotIdForHostSlot(domain, createdHostSlotId);
      const build: CharacterBuildSpecV4 = {
        level: 1, normalMilestonesCleared: 0, primaryClassId: map.classId, primaryMasteryId: masteryId,
        primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
        secondary: { kind: 'none', transmutationChannels: [] },
        secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
        allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
      };
      const rawFresh = createFreshPioneerSessionV41({
        accountId: 'local_pioneer',
        domain,
        slotId,
        heroName,
        build,
        seed: generateFreshHeroSeedV41(),
        createdLogicalMs: nextLogicalClockMsV4(Date.now()),
      });
      const fresh = shared
        ? {
            ...rawFresh,
            itemSequence: Math.max(rawFresh.itemSequence, shared.minItemSequence),
            stash: shared.sharedStash,
            grail: mergeGrailUnion(domain, rawFresh.grail, shared.sharedGrail),
          }
        : rawFresh;

      let committedRev = 0;
      if (adapter) {
        const cas = await adapter.commitSlotCas({ accountId: 'local_pioneer', domain, slotId }, toEnvelopeDraftV41(fresh, 1), { expectedRev: 0 });
        if (cas.status === 'COMMITTED') {
          committedRev = 1;
        } else {
          rollbackCreatedHostSlot();
          showToast(`创建角色保存失败（${cas.errorCode ?? cas.status}）`, 'error');
          return;
        }
      }
      rollbackCreatedHostSlot = () => {};
      const nextLive = createBoundV41LiveSession({
        initialSession: { ...fresh, rev: committedRev },
        adapter,
      });
      resetV41MainInventoryUiState();
      if (committedRev && createdHostSlotId) {
        const slot = ChronicleRuntime.slots.find((s: { slotId: string }) => s.slotId === createdHostSlotId);
        if (slot) {
          Object.assign(slot, { _v41SlotId: slotId, _v41CreatedLogicalMs: fresh.heroMeta.createdLogicalMs });
          if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) void ChronicleRuntime.flushToIdb?.(true);
        }
      }
      setGlobalV41Session(nextLive);
      closeV41CampfireOverlay();
      document.getElementById('newSlotModal')?.classList.add('hidden');
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && typeof SanctuaryBuildAndCodex?.closeCampfireHall === 'function') {
        SanctuaryBuildAndCodex.closeCampfireHall(true);
      } else {
        document.getElementById('campfireHallModal')?.classList.add('hidden');
      }
      projectV41LoadoutToHostGameV4(nextLive);
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        const activeSl = ChronicleRuntime.getActiveSlot?.();
        if (activeSl && !activeSl.isFallenHardcore) {
          activeSl._manualCampHold = false;
          Game.paused = false;
          ChronicleRuntime.v4Session?.refreshShellBuild?.(activeSl);
        }
        restoreLiveRealmV42();
        renderAll();
      }
      refreshAllV41Dom();
    } catch (err) {
      rollbackCreatedHostSlot();
      const msg = err instanceof Error ? err.message : String(err || '创建角色异常');
      showToast(`创建角色保存失败（${msg}）`, 'error');
    } finally {
      _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
    }
  });

  document.getElementById('btnV41ExportArchiveCode')?.addEventListener('click', () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const sess = v41.getSession();
    const env = sealEnvelopeV41(toEnvelopeDraftV41(sess, Math.max(1, sess.rev)));
    const code = encodeEnvelopeToArchiveCodeV41(env);
    const txt = document.getElementById('txtV41ArchiveCode') as HTMLTextAreaElement | null;
    if (txt) txt.value = code;
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) banner.textContent = `导出成功 (${code.slice(0, 22)}... · SHA-256 ${env.payloadSha256.slice(0, 12)})`;
  });

  document.getElementById('btnV41ImportArchiveCode')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    if (isV41SanctuaryMutationInFlight()) return;
    _uninterruptibleMutationDepth += 1;
    try {
      const raw = ((document.getElementById('txtV41ArchiveCode') as HTMLTextAreaElement | null)?.value || '').trim();
      const banner = document.getElementById('v41ArchiveStatusBanner');
      const decoded = decodeArchiveCodeToEnvelopeV41(raw);
      if (!decoded.ok || !decoded.envelope) {
        const msg = decoded.isUnsupportedSchema
          ? `[UNSUPPORTED_SAVE_SCHEMA] 备份码格式不支持：无法导入旧版或非当前角色备份码（原存档未改动）`
          : `[${decoded.errorCode ?? 'ARCHIVE_REJECTED'}] 备份码内容不完整或校验未通过，已拒绝导入（原存档未改动）`;
        if (banner) banner.textContent = msg;
        showToast(msg, 'warn');
        return;
      }
      const adapter = getGlobalV41Storage();
      const hooks = getShellLeaseHooksV4();
      const lease = hooks?.captureWriteValidityCheck?.();
      if (!adapter || !ChronicleRuntime.initialized || !lease || !hooks?.isActiveForNewWork?.()) throw new Error('游戏正在另一窗口运行，请回到原窗口或切换至当前窗口后再导入');
      const op = hooks.beginOperation?.('single_archive_import') ?? null;
      const env = decoded.envelope;
      try {
        await waitForV41SettlementDrainV4();
        await runExclusiveHostSaveV42(async () => {
          const valid = () => lease() && (!op || op.isScopeValid()) && getActiveV41LiveSession() === v41;
          if (!valid()) throw new Error('游戏正在另一窗口运行或当前角色已切换，导入已中止');
          ChronicleRuntime.captureLiveGameIntoActiveSlot();
          const writeCtx = op?.scope ? { scope: op.scope, drainTaskId: op.taskId } : undefined;
          const doImport = () => importSingleV42(ChronicleRuntime, adapter, env, MASTERY_TO_HOST[env.build.primaryMasteryId],
            valid, message => window.confirm(message), _domainVaultByDomain[env.domain], writeCtx);
          const next = await (op && hooks.runWithinDrainTask ? hooks.runWithinDrainTask(op.taskId, doImport) : doImport());
          resetV41MainInventoryUiState();
          const live = createBoundV41LiveSession({ initialSession: sessionFromEnvelopeV41(next), adapter });
          setGlobalV41Session(live);
          ChronicleRuntime.loadSlotIntoLiveGame(ChronicleRuntime.activeSlotId, true);
          projectV41LoadoutToHostGameV4(live);
          refreshAllV41Dom();
          if (banner) banner.textContent = `导入成功：${next.heroMeta.heroName} · ${next.domain}/${next.slotId} (#${next.rev})`;
        });
      } finally {
        op?.complete();
      }
    } catch (error) {
      const rawErr = error instanceof Error ? error.message : String(error ?? '');
      const msg = /取消/.test(rawErr)
        ? '已取消导入，原存档未改动。'
        : /QuotaExceeded|quota|空间|容量|ENOSPC/i.test(rawErr)
          ? '设备可用存储空间不足，备份未能写入；请清理浏览器或磁盘空间后再试。'
          : /不同记录|冲突|合并|CONFLICT|专家/i.test(rawErr)
            ? '本地已有不同的存档记录，为保护现有进度与专家角色状态，已拒绝覆盖（原存档未改动）。'
            : /另一窗口|切换/.test(rawErr)
              ? rawErr
              : '备份导入未完成（原存档未改动），请核对备份码格式与窗口状态后再试。';
      const banner = document.getElementById('v41ArchiveStatusBanner');
      if (banner) banner.textContent = msg;
      showToast(msg, 'warn');
    } finally {
      _uninterruptibleMutationDepth = Math.max(0, _uninterruptibleMutationDepth - 1);
    }
  });

  document.getElementById('stageRecentDropsBar')?.addEventListener(
    'click',
    (ev) => {
      if (!getActiveV41LiveSession()) return;
      const beamBtn = (ev.target as HTMLElement | null)?.closest('[data-beam-inspect]') as HTMLElement | null;
      if (!beamBtn) return;
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      const targetUid = beamBtn.getAttribute('data-beam-inspect') || '';
      if (!focusAndInspectV41ItemByUid(targetUid)) {
        showToast('该战利品已被拆解或不在当前角色背包与共享仓库中', 'info');
      }
    },
    true,
  );

  if (!(document as any)._v41RosterSwitchBound) {
    (document as any)._v41RosterSwitchBound = true;
    document.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target || !getActiveV41LiveSession()) return;
      if (target.closest('#btnQuickToggleLootFilter')) {
        setTimeout(() => syncV41RulesSummaryBadgeDom(), 0);
        return;
      }
      if (
        target.closest('[data-switch-slot]') ||
        target.closest('[data-modal-switch]') ||
        target.closest('#btnConfirmRenameHero')
      ) {
        setTimeout(() => {
          void switchOrSyncActiveHostSlotToV41();
        }, 0);
      }
    });
  }

  document.getElementById('selV41CodexSection')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('selV41CodexMastery')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('selV41CodexActionBase')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('btnV41CodexSearch')?.addEventListener('click', renderV41GrailAndCodexDom);
  document.getElementById('inpV41CodexKeyword')?.addEventListener('input', renderV41GrailAndCodexDom);

  refreshAllV41Dom();
}
