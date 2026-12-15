/**
 * PerpetualDusk V4 / V4.1 Composition Root (`src/main.ts`)
 * Connects:
 *  1. `src/storage-adapter/v41` (Isolated PerpetualDuskChronicleDB_v41 / saves/v41 / pd:v41) + V4 shell bridge
 *  2. `src/core-sim/v4`         (Pure TS Zero-DOM 25fps Kernel, V4.1 10-Slot Fixed-Point Bridge & 90-Base / 64-Affix M1 Catalog)
 *  3. `src/render-stage/`       (Canvas2D + WebGL GLSL + V4 Action Visuals & Procedural Gothic Audio)
 *  4. `src/ui-shell/`           (Preact TSX Component Tree + V4 / V4.1 Build Preview & Telemetry Panel)
 */
import './ui-shell/styles/gothicTheme.css';
import * as StorageLayer from './storage-adapter';
import * as CoreSim from './core-sim';
import * as RenderStage from './render-stage';
import * as UiShell from './ui-shell';

const platformV4Storage = StorageLayer.createPlatformV4StorageAdapter();
const platformStorage = StorageLayer.createV4BackedPlatformStorageAdapter(platformV4Storage, {
  accountId: 'local_pioneer',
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
  },
  { accountId: 'local_pioneer' },
);

// V4.1 M1 Isolated Fresh-Start Session & Formal 90-Base Catalog (PerpetualDuskChronicleDB_v41 / saves/v41 / pd:v41)
const platformV41Storage = StorageLayer.createPlatformV41StorageAdapter();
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
  gateway: {
    adapterKind: platformV41Storage.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => platformV41Storage.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      platformV41Storage.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev },
      ),
  },
});

UiShell.wireFourLayerPorts();

const g = globalThis as any;
Object.assign(g, CoreSim, UiShell, {
  StageBridge: RenderStage.RealStageBridge,
  SoundFx: RenderStage.RealSoundFx,
  StorageLayer,
  PerpetualDuskV4: {
    appVersion: '2.0.0-v102',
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
    appVersion: '2.0.0-v102',
    engineSchemaVersion: '4.1.0',
    envelopeMagic: StorageLayer.V41_ENVELOPE_MAGIC,
    archivePrefix: StorageLayer.V41_ARCHIVE_CODE_PREFIX,
    storageAdapter: platformV41Storage,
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
  window.addEventListener('load', () => UiShell.bootPerpetualDuskBrowserApp());
}
