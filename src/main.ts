/**
 * PerpetualDusk V4 / V4.1 Composition Root (`src/main.ts`)
 * Connects:
 *  1. `src/storage-adapter/v41` (Isolated PerpetualDuskChronicleDB_v41 / saves/v41 / pd:v41) + V4 shell bridge
 *  2. `src/core-sim/v4`         (Pure TS Zero-DOM 25fps Kernel, V4.1 10-Slot Fixed-Point Bridge & 90-Base / 64-Affix M1 Catalog)
 *  3. `src/render-stage/`       (Canvas2D + WebGL GLSL + V4 Action Visuals & Procedural Gothic Audio)
 *  4. `src/ui-shell/`           (Preact TSX Component Tree + V4 / V4.1 Single-Source Sanctuary UI)
 */
import './ui-shell/styles/gothicTheme.css';
import * as StorageLayer from './storage-adapter';
import * as CoreSim from './core-sim';
import type { IV4SessionPersistencePort } from './core-sim/v4/hostSession/v4LiveSession';
import * as RenderStage from './render-stage';
import * as UiShell from './ui-shell';
import { APP_VERSION_RAW } from './releaseVersion';

import { beginSessionWriteV42 } from './storage-adapter/v41/sessionWriteOperationV42';
import { bindProductionEndgameV42 } from './ui-shell/controllers/endgameLivePortV42';
const tabLeaseWriteGate = new StorageLayer.TabLeaseWriteGateV41();
const rawPlatformV4Storage = StorageLayer.createPlatformV4StorageAdapter();
const platformV4Storage = StorageLayer.createGuardedV4StorageAdapter(rawPlatformV4Storage, tabLeaseWriteGate);
const rawPlatformV41Storage = StorageLayer.createPlatformV41StorageAdapter();
const platformV41Storage = StorageLayer.createGuardedV41StorageAdapter(rawPlatformV41Storage, tabLeaseWriteGate);
const platformStorage = StorageLayer.createV4BackedPlatformStorageAdapter(platformV4Storage, {
  accountId: 'local_pioneer',
  writeGate: tabLeaseWriteGate,
  receipts: platformV41Storage,
});
CoreSim.ChronicleRuntime.setStorageAdapter(platformStorage);
const v4LiveSession = CoreSim.ChronicleRuntime.bindV4RuntimeSession(
  {
    backendName: platformV4Storage.adapterKind,
    readEnvelope: async (accountId, domain, slotId) => {
      const loaded = await platformV4Storage.loadSlot({ accountId, domain, slotId });
      return loaded.envelope;
    },
    writeEnvelopeCas: async (draft, expectedRev) => {
      const res = await platformV4Storage.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev },
      );
      return {
        ok: res.status === 'COMMITTED',
        currentRev: res.committedRev ?? res.currentRev ?? expectedRev,
      };
    },
  } satisfies IV4SessionPersistencePort,
  { accountId: 'local_pioneer' },
);

const v41StarterBuild: CoreSim.CharacterBuildSpecV4 = {
  level: 1,
  normalMilestonesCleared: 0,
  primaryClassId: 'c4_bloodsworn',
  primaryMasteryId: '4A',
  primaryPoints: { P: 0, Q: 0, T: 0, U: 0 },
  branchChoice: 'none',
  secondary: { kind: 'none', transmutationChannels: [] },
  secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 },
  activeSlotReplacements: [],
};
const v41LiveSession = new CoreSim.V41LiveSession({
  initialSession: CoreSim.createFreshPioneerSessionV41({
    accountId: 'local_pioneer',
    domain: 'normal',
    slotId: 'v41_normal_slot_1',
    heroName: '暮火新先驱',
    build: v41StarterBuild,
  }),
  catalog: CoreSim.FORMAL_CATALOG_V41,
  captureWriteToken: () => {
    const captured = tabLeaseWriteGate.getActiveOwnerScope();
    if (!captured || !captured.isValid()) return null;
    return () => captured === tabLeaseWriteGate.getActiveOwnerScope() && captured.isValid();
  },
  gateway: {
    adapterKind: platformV41Storage.adapterKind,
    beginWrite: () => beginSessionWriteV42(tabLeaseWriteGate),
    loadEnvelope: (accountId, domain, slotId) => platformV41Storage.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev, writeContext) =>
      platformV41Storage.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev, writeContext },
      ),
  },
});
CoreSim.registerActiveV41SessionForHostV4(v41LiveSession);
CoreSim.registerActiveV41StorageAdapterForHostV4(platformV41Storage);

UiShell.wireFourLayerPorts();

bindProductionEndgameV42();
const g = globalThis as any;
Object.assign(g, CoreSim, UiShell, {
  StageBridge: RenderStage.RealStageBridge,
  SoundFx: RenderStage.RealSoundFx,
  StorageLayer,
  PerpetualDuskV4: {
    appVersion: APP_VERSION_RAW,
    engineSchemaVersion: '4.0.0',
    contentRev: CoreSim.V4_CONTENT_REV,
    storageAdapter: platformV4Storage,
    chronicleBridgeAdapter: platformStorage,
    session: v4LiveSession,
    getRegistry() {
      return v4LiveSession.registry;
    },
    getBuildPreview() {
      return v4LiveSession.getBuildPreviewModel();
    },
  },
  PerpetualDuskV41: {
    appVersion: APP_VERSION_RAW,
    engineSchemaVersion: '4.1.0',
    envelopeMagic: StorageLayer.V41_ENVELOPE_MAGIC,
    archivePrefix: StorageLayer.V41_ARCHIVE_CODE_PREFIX,
    storageAdapter: platformV41Storage,
    tabLeaseWriteGate,
    catalog: CoreSim.FORMAL_CATALOG_V41,
    session: v41LiveSession,
  },
  ProgressiveUiRuntime: UiShell.ProgressiveUiRuntime,
  HoradricCeremonyUI: UiShell.HoradricCeremonyUI,
  Stage9Runtime: UiShell.Stage9Runtime,
  RuinsUxRuntime: UiShell.RuinsUxRuntime,
  SanctuaryBuildAndCodex: UiShell.SanctuaryBuildAndCodex,
  HoradricDevInspector: UiShell.HoradricDevInspector,
  pushLog: UiShell.pushLog,
  showToast: UiShell.showToast,
  renderAll: UiShell.renderAll,
  renderInventoryView: UiShell.renderInventoryView,
  renderBattleDynamic: UiShell.renderBattleDynamic,
  renderHud: UiShell.renderHud,
  renderWorkshopView: UiShell.renderWorkshopView,
  renderCombatLogs: UiShell.renderCombatLogs,
  renderRoguelikeMap: UiShell.renderRoguelikeMap,
  renderGambitAndAtlasView: UiShell.renderGambitAndAtlasView,
  renderGrailView: UiShell.renderGrailView,
  qualityCssClass: UiShell.qualityCssClass,
  syncLootFilterControlsUI: UiShell.syncLootFilterControlsUI,
  refreshAutoEquipButtonsUI: UiShell.refreshAutoEquipButtonsUI,
  copyTextSafe: UiShell.copyTextSafe,
  bindAllEvents: UiShell.bindAllEvents,
  switchMainTab: UiShell.switchMainTab,
  closeTopHeaderDrawers: UiShell.closeTopHeaderDrawers,
  restartLoopTimer: UiShell.restartLoopTimer,
  syncWorkshopTabStyles: UiShell.syncWorkshopTabStyles,
});

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('load', () => {
    void UiShell.bootPerpetualDuskBrowserApp({ writeGate: tabLeaseWriteGate });
  });
}
