/**
 * PerpetualDusk V4 Composition Root (`src/main.ts`)
 * Connects:
 *  1. `src/storage-adapter/v4` (PerpetualDuskChronicleDB_v4 / Tauri saves/v4 / Mini-Game pd:v4 / Memory CAS)
 *  2. `src/core-sim/v4`        (Pure TS Zero-DOM 25fps V4 Event Kernel, 3-State Compiler, 300-Card Matrix)
 *  3. `src/render-stage/`      (Canvas2D + WebGL GLSL + V4 Action Visuals & Procedural Gothic Audio)
 *  4. `src/ui-shell/`          (Preact TSX Component Tree + V4 Build Preview & Telemetry Panel)
 */
import './ui-shell/styles/gothicTheme.css';
import * as StorageLayer from './storage-adapter';
import * as CoreSim from './core-sim';
import * as RenderStage from './render-stage';
import * as UiShell from './ui-shell';

// 1. Select V4 isolated platform storage adapter (PerpetualDuskChronicleDB_v4 / saves/v4 / pd:v4) & wire hexagonal ports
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
UiShell.wireFourLayerPorts();

// 2. Expose structured V4 diagnostic & E2E console bridge on globalThis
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

// 3. Boot application on window load
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('load', () => UiShell.bootPerpetualDuskBrowserApp());
}
