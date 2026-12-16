/**
 * PerpetualDusk V4.1 · Single-Source Sanctuary Session, Multi-Slot Roster, Shared-Domain Inheritance & Archive Orchestrator
 * Coordinates V4.1 Campfire hero creation, multi-slot switching, same-domain Shared Stash & 144 Grail inheritance,
 * PerpetualDuskChronicleDB_v41 persistence, PD-CHRONICLE-V41- archive import/export, and unified main views.
 */

import {
  ChronicleRuntime,
  createFreshPioneerSessionV41,
  FORMAL_CATALOG_V41,
  Game,
  projectV41LoadoutToHostGameV4,
  registerActiveV41SessionForHostV4,
  sessionFromEnvelopeV41,
  syncV41HeroProgressionFromHostSlotV4,
  toEnvelopeDraftV41,
  V41LiveSession,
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
} from '../../storage-adapter';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { renderAll, showToast } from './hudAndViewsController';
import { bindV41MainGrailEvents, renderV41MainGrailSanctuary } from './v41MainGrailController';
import { bindV41MainInventoryEvents, focusAndInspectV41ItemByUid, renderV41MainInventoryWorkspace, resetV41MainInventoryUiState, syncV41RulesSummaryBadgeDom } from './v41MainInventoryController';
import { bindV41MainWorkshopEvents, renderV41MainWorkshopBench } from './v41MainWorkshopController';
import {
  getActiveV41LiveSession,
  renderV41AllPanelsDom,
  renderV41GrailAndCodexDom,
} from './v41SanctuaryDomRender';
import { renderV41LoadoutSummaryDom } from './v4UiBridgeController';

interface HostMasteryMapping {
  readonly classId: ClassIdV4;
  readonly priKey: string;
  readonly secKey: string;
  readonly doc: 'A' | 'B' | 'C';
}

const MASTERY_TO_HOST: Readonly<Record<string, HostMasteryMapping>> = {
  '1A': { classId: 'c1_elementalist', priKey: 'storm_sorcery', secKey: 'horadric_arcanist', doc: 'A' },
  '1B': { classId: 'c1_elementalist', priKey: 'storm_sorcery', secKey: 'horadric_arcanist', doc: 'B' },
  '2A': { classId: 'c2_necromancer', priKey: 'necrotic_artifice', secKey: 'storm_sorcery', doc: 'A' },
  '2B': { classId: 'c2_necromancer', priKey: 'necrotic_artifice', secKey: 'storm_sorcery', doc: 'B' },
  '3A': { classId: 'c3_astromancer', priKey: 'horadric_arcanist', secKey: 'storm_sorcery', doc: 'A' },
  '3B': { classId: 'c3_astromancer', priKey: 'horadric_arcanist', secKey: 'storm_sorcery', doc: 'B' },
  '4A': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'A' },
  '4B': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'B' },
  '4C': { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'C' },
  '5A': { classId: 'c5_paladin', priKey: 'holy_crusader', secKey: 'zealot_penitent', doc: 'A' },
  '5B': { classId: 'c5_paladin', priKey: 'holy_crusader', secKey: 'zealot_penitent', doc: 'B' },
  '6A': { classId: 'c6_assassin', priKey: 'shadow_assassin', secKey: 'valkyrie_ranger', doc: 'A' },
  '6B': { classId: 'c6_assassin', priKey: 'shadow_assassin', secKey: 'valkyrie_ranger', doc: 'B' },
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

function getGlobalV41Storage(): IV41StorageAdapter | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.storageAdapter as IV41StorageAdapter | undefined) ?? null;
}

function setGlobalV41Session(next: V41LiveSession): void {
  const g = globalThis as Record<string, any>;
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.session = next;
  }
  registerActiveV41SessionForHostV4(next);
}

function makeGatewayForAdapter(adapter: IV41StorageAdapter) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId: string, domain: SaveDomainV4, slotId: string) =>
      adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft: ReturnType<typeof toEnvelopeDraftV41>, expectedRev: number) =>
      adapter.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev },
      ),
  };
}

function resolveV41SlotIdForHostSlot(domain: SaveDomainV4, hostSlotId?: string): string {
  const primarySlotId = domain === 'expert' ? 'v41_expert_slot_1' : 'v41_normal_slot_1';
  if (!hostSlotId || typeof ChronicleRuntime === 'undefined' || !Array.isArray(ChronicleRuntime.slots)) {
    return primarySlotId;
  }
  const sameDomainSlots = ChronicleRuntime.slots.filter(
    (s: any) => s && (s.realm === 'hardcore' ? 'expert' : 'normal') === domain,
  );
  if (sameDomainSlots.length <= 1 || sameDomainSlots[0]?.slotId === hostSlotId) {
    return primarySlotId;
  }
  return `v41_${domain}_${String(hostSlotId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

function captureSameDomainSharedAssets(domain: SaveDomainV4): {
  readonly sharedStash: readonly EquipmentInstanceV41[];
  readonly sharedGrail: GrailDomainLedgerV41;
  readonly minItemSequence: number;
} | null {
  const cur = getActiveV41LiveSession();
  if (!cur) return null;
  const s = cur.getSession();
  if (s.domain !== domain) return null;
  let maxSeq = s.itemSequence;
  for (const it of s.stash ?? []) {
    const m = /(\d+)$/.exec(it.itemUid);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  }
  return {
    sharedStash: [...(s.stash ?? [])],
    sharedGrail: {
      domain,
      discoveredCatalogIds: [...s.grail.discoveredCatalogIds],
      discoveredNaturalT0Count: s.grail.discoveredNaturalT0Count,
    },
    minItemSequence: maxSeq + 100,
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

export function refreshAllV41Dom(): void {
  const active = getActiveV41LiveSession();
  if (active) {
    registerActiveV41SessionForHostV4(active);
    projectV41LoadoutToHostGameV4(active);
  }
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
  if (typeof document === 'undefined') return;
  document.getElementById('v41CampfireAndArchivePanel')?.classList.remove('hidden');
  refreshAllV41Dom();
}

export function closeV41CampfireOverlay(): void {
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
    const existingMatch = !forceCreateNewSlot && Array.isArray(ChronicleRuntime.slots)
      ? ChronicleRuntime.slots.find(
          (s: any) => !s.isFallenHardcore && s.realm === realm && s.heroName === heroName && s.primaryMastery === map.priKey,
        )
      : null;

    if (existingMatch) {
      ChronicleRuntime.loadSlotIntoLiveGame(existingMatch.slotId, false);
    } else if (forceCreateNewSlot || !ChronicleRuntime.hasActiveCharacter()) {
      ChronicleRuntime.createNewCharacterSlot(
        heroName,
        realm,
        map.priKey,
        map.secKey,
        'pure_zero_legacy_lv1',
        map.doc,
      );
    }
    Game.paused = false;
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

export async function syncV41SessionFromHostHero(heroName: string, realm: string, priKey: string, docCode = 'A'): Promise<void> {
  const adapter = getGlobalV41Storage();
  const domain: SaveDomainV4 = realm === 'hardcore' ? 'expert' : 'normal';
  const shared = captureSameDomainSharedAssets(domain);
  const activeHostSlot = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
  const slotId = resolveV41SlotIdForHostSlot(domain, activeHostSlot?.slotId);
  const build = buildFreshSpecForHostMastery(priKey, docCode);
  const rawFresh = createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain, slotId, heroName, build });
  const fresh = shared
    ? { ...rawFresh, itemSequence: Math.max(rawFresh.itemSequence, shared.minItemSequence), stash: shared.sharedStash, grail: mergeGrailUnion(domain, rawFresh.grail, shared.sharedGrail) }
    : rawFresh;

  let committedRev = 0;
  if (adapter) {
    const existing = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId });
    const expRev = existing.envelope?.rev ?? 0;
    const cas = await adapter.commitSlotCas(
      { accountId: 'local_pioneer', domain, slotId },
      toEnvelopeDraftV41(fresh, expRev + 1),
      { expectedRev: expRev },
    );
    committedRev = cas.committedRev ?? expRev + 1;
  }
  const nextLive = new V41LiveSession({
    initialSession: { ...fresh, rev: committedRev },
    catalog: FORMAL_CATALOG_V41,
    gateway: adapter ? makeGatewayForAdapter(adapter) : null,
  });
  resetV41MainInventoryUiState();
  setGlobalV41Session(nextLive);
  closeV41CampfireOverlay();
  refreshAllV41Dom();
}

export async function switchOrSyncActiveHostSlotToV41(): Promise<void> {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || !ChronicleRuntime.hasActiveCharacter()) {
    return;
  }
  const sl = ChronicleRuntime.getActiveSlot();
  if (!sl || sl.isStandbyPreview) return;

  const domain: SaveDomainV4 = sl.realm === 'hardcore' ? 'expert' : 'normal';
  const targetSlotId = resolveV41SlotIdForHostSlot(domain, sl.slotId);
  const cur = getActiveV41LiveSession();
  if (cur && cur.getSession().domain === domain && cur.getSession().slotId === targetSlotId) {
    await syncV41HeroProgressionFromHostSlotV4(sl);
    refreshAllV41Dom();
    return;
  }

  const shared = captureSameDomainSharedAssets(domain);
  const adapter = getGlobalV41Storage();
  let hydratedSession = createFreshPioneerSessionV41({
    accountId: 'local_pioneer',
    domain,
    slotId: targetSlotId,
    heroName: String(sl.heroName || '先驱'),
    build: buildFreshSpecForHostMastery(String(sl.primaryMastery || 'zealot_penitent'), String(sl.charBuild?.doctrine || 'A')),
  });
  let targetRev = 0;

  if (adapter) {
    const loaded = await adapter.loadSlot({ accountId: 'local_pioneer', domain, slotId: targetSlotId });
    if (loaded.envelope) {
      hydratedSession = sessionFromEnvelopeV41(loaded.envelope);
      targetRev = loaded.envelope.rev;
    } else {
      const seeded = shared
        ? { ...hydratedSession, itemSequence: Math.max(hydratedSession.itemSequence, shared.minItemSequence), stash: shared.sharedStash, grail: mergeGrailUnion(domain, hydratedSession.grail, shared.sharedGrail) }
        : hydratedSession;
      const cas = await adapter.commitSlotCas(
        { accountId: 'local_pioneer', domain, slotId: targetSlotId },
        toEnvelopeDraftV41(seeded, 1),
        { expectedRev: 0 },
      );
      hydratedSession = seeded;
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

  const nextLive = new V41LiveSession({
    initialSession: { ...hydratedSession, rev: targetRev },
    catalog: FORMAL_CATALOG_V41,
    gateway: adapter ? makeGatewayForAdapter(adapter) : null,
  });
  if (shared) {
    await nextLive.commitIntent({
      kind: 'sync_host_meta_v41',
      expectedRev: nextLive.getSession().rev,
      sharedStash: shared.sharedStash,
      sharedGrail: mergeGrailUnion(domain, nextLive.getSession().grail, shared.sharedGrail),
      minItemSequence: shared.minItemSequence,
    });
  }
  resetV41MainInventoryUiState();
  setGlobalV41Session(nextLive);
  await syncV41HeroProgressionFromHostSlotV4(sl);
  refreshAllV41Dom();
}

export async function initOrRestoreV41BrowserSession(): Promise<void> {
  resetV41MainInventoryUiState();
  const g = globalThis as Record<string, any>;
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.syncHostHeroFromV41 = (forceCreate = false, closeToTown = false) =>
      syncHostHeroFromV41Session(Boolean(forceCreate), Boolean(closeToTown));
    g.PerpetualDuskV41.syncV41FromHostHero = syncV41SessionFromHostHero;
    g.PerpetualDuskV41.switchOrSyncActiveHostSlot = switchOrSyncActiveHostSlotToV41;
  }
  const v41 = getActiveV41LiveSession();
  if (v41) {
    registerActiveV41SessionForHostV4(v41);
    const res = await v41.reloadFromGateway();
    if (res.ok && v41.getSession().rev >= 1 && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && !ChronicleRuntime.hasActiveCharacter()) {
      syncHostHeroFromV41Session(false, false);
    }
    refreshAllV41Dom();
  }
}

export function bindV41SanctuaryUiEvents(): void {
  if (typeof document === 'undefined') return;
  bindV41MainInventoryEvents();
  bindV41MainWorkshopEvents();
  bindV41MainGrailEvents();

  const g = globalThis as Record<string, any>;
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.syncHostHeroFromV41 = (forceCreate = false, closeToTown = false) =>
      syncHostHeroFromV41Session(Boolean(forceCreate), Boolean(closeToTown));
    g.PerpetualDuskV41.syncV41FromHostHero = syncV41SessionFromHostHero;
    g.PerpetualDuskV41.switchOrSyncActiveHostSlot = switchOrSyncActiveHostSlotToV41;
  }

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
        ? `已从 PerpetualDuskChronicleDB_v41 重载恢复 (${v41.getSession().heroMeta.heroName} · Rev #${v41.getSession().rev})`
        : `重载状态: ${res.errorCode ?? 'EMPTY'}`;
    }
    if (res.ok) {
      syncHostHeroFromV41Session(false, false);
    }
    refreshAllV41Dom();
  });

  document.getElementById('btnV41CreateFreshHero')?.addEventListener('click', async () => {
    const adapter = getGlobalV41Storage();
    const heroName = ((document.getElementById('inpV41HeroName') as HTMLInputElement | null)?.value || '暮火新先驱').trim() || '暮火新先驱';
    const domain = (((document.getElementById('selV41Domain') as HTMLSelectElement | null)?.value || 'normal') as SaveDomainV4);
    const masteryId = (document.getElementById('selV41MasteryId') as HTMLSelectElement | null)?.value || '4A';
    const map = MASTERY_TO_HOST[masteryId] ?? MASTERY_TO_HOST['4A'];
    const realm = domain === 'expert' ? 'hardcore' : 'softcore';
    const shared = captureSameDomainSharedAssets(domain);

    let createdHostSlotId: string | undefined;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      const created = ChronicleRuntime.createNewCharacterSlot(
        heroName,
        realm,
        map.priKey,
        map.secKey,
        'pure_zero_legacy_lv1',
        map.doc,
      );
      createdHostSlotId = created?.slotId ?? ChronicleRuntime.getActiveSlot()?.slotId;
      Game.paused = false;
    }

    const slotId = resolveV41SlotIdForHostSlot(domain, createdHostSlotId);
    const build: CharacterBuildSpecV4 = {
      level: 1, normalMilestonesCleared: 0, primaryClassId: map.classId, primaryMasteryId: masteryId,
      primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
    };
    const rawFresh = createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain, slotId, heroName, build });
    const fresh = shared
      ? { ...rawFresh, itemSequence: Math.max(rawFresh.itemSequence, shared.minItemSequence), stash: shared.sharedStash, grail: mergeGrailUnion(domain, rawFresh.grail, shared.sharedGrail) }
      : rawFresh;

    let committedRev = 0;
    if (adapter) {
      const cas = await adapter.commitSlotCas({ accountId: 'local_pioneer', domain, slotId }, toEnvelopeDraftV41(fresh, 1), { expectedRev: 0 });
      if (cas.status === 'COMMITTED') {
        committedRev = 1;
      } else if (cas.currentRev !== undefined) {
        const casOverwrite = await adapter.commitSlotCas(
          { accountId: 'local_pioneer', domain, slotId },
          toEnvelopeDraftV41(fresh, cas.currentRev + 1),
          { expectedRev: cas.currentRev },
        );
        committedRev = casOverwrite.committedRev ?? cas.currentRev + 1;
      }
    }
    const nextLive = new V41LiveSession({
      initialSession: { ...fresh, rev: committedRev },
      catalog: FORMAL_CATALOG_V41,
      gateway: adapter ? makeGatewayForAdapter(adapter) : null,
    });
    resetV41MainInventoryUiState();
    setGlobalV41Session(nextLive);
    closeV41CampfireOverlay();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && typeof SanctuaryBuildAndCodex?.closeCampfireHall === 'function') {
      SanctuaryBuildAndCodex.closeCampfireHall(true);
    } else {
      document.getElementById('campfireHallModal')?.classList.add('hidden');
    }
    projectV41LoadoutToHostGameV4(nextLive);
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) banner.textContent = `已创建 V4.1 新角色 ${heroName} (${domain}/${masteryId}) · 存档版本 #${committedRev}`;
    refreshAllV41Dom();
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
    const raw = ((document.getElementById('txtV41ArchiveCode') as HTMLTextAreaElement | null)?.value || '').trim();
    const banner = document.getElementById('v41ArchiveStatusBanner');
    const curSess = v41.getSession();
    const coord = { accountId: curSess.accountId, domain: curSess.domain, slotId: curSess.slotId };
    const decoded = decodeArchiveCodeToEnvelopeV41(raw, coord);
    if (!decoded.ok || !decoded.envelope) {
      const msg = decoded.isUnsupportedSchema
        ? `[UNSUPPORTED_SAVE_SCHEMA] V4.1 全新开档：拒绝导入旧版本或非 V4.1 存档（原会话零改动）`
        : `[${decoded.errorCode ?? 'ARCHIVE_REJECTED'}] 存档校验失败，已拒绝导入（原会话零改动）`;
      if (banner) banner.textContent = msg;
      showToast(msg, 'warn');
      return;
    }
    const adapter = getGlobalV41Storage();
    let targetRev = decoded.envelope.rev;
    if (adapter) {
      const existing = await adapter.loadSlot(coord);
      const expRev = existing.envelope?.rev ?? 0;
      targetRev = expRev + 1;
      const cas = await adapter.commitSlotCas(
        coord,
        toEnvelopeDraftV41(sessionFromEnvelopeV41(decoded.envelope), targetRev),
        { expectedRev: expRev },
      );
      if (cas.status !== 'COMMITTED') {
        if (banner) banner.textContent = `[${cas.errorCode ?? cas.status}] 存档落盘被拒绝`;
        return;
      }
    }
    const nextLive = new V41LiveSession({
      initialSession: { ...sessionFromEnvelopeV41(decoded.envelope), rev: targetRev },
      catalog: FORMAL_CATALOG_V41,
      gateway: adapter ? makeGatewayForAdapter(adapter) : null,
    });
    setGlobalV41Session(nextLive);
    syncHostHeroFromV41Session(true, false);
    if (banner) banner.textContent = `导入成功：已恢复 ${decoded.envelope.heroMeta.heroName} (版本 #${targetRev})`;
    refreshAllV41Dom();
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
        target.closest('#btnCampfireRosterConfirmEnter') ||
        target.closest('#btnConfirmRenameHero') ||
        target.closest('#btnConfirmCreateSlot')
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
