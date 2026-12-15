/**
 * PerpetualDusk v63 Composition Root (`src/main.ts`)
 * Connects:
 *  1. `src/storage-adapter/` (IndexedDB / Tauri FS+Steam Cloud / Mini-Game KV / Memory)
 *  2. `src/core-sim/`        (Pure TS Zero-DOM 25fps Simulation Kernel + 10 JSON Data Tables)
 *  3. `src/render-stage/`    (Canvas2D + WebGL GLSL Tilt-Shift/ACES/HDR + Dual-Mode WebP + SoundFx)
 *  4. `src/ui-shell/`        (Preact TSX Component Tree + Unidirectional Snapshot Subscription)
 */
import './ui-shell/styles/gothicTheme.css';
import * as StorageLayer from './storage-adapter';
import * as CoreSim from './core-sim';
import * as RenderStage from './render-stage';
import * as UiShell from './ui-shell';

// 1. Select V3 isolated platform storage adapter (PerpetualDuskChronicleDB_v3 / saves/v3 / pd:v3) & wire hexagonal ports
const platformV3Storage = StorageLayer.createPlatformV3StorageAdapter();
const platformStorage = StorageLayer.createV3BackedPlatformStorageAdapter(platformV3Storage, {
  accountId: 'local_pioneer',
});
CoreSim.ChronicleRuntime.setStorageAdapter(platformStorage);
const v3LiveSession = CoreSim.ChronicleRuntime.bindV3RuntimeSession(platformV3Storage, {
  accountId: 'local_pioneer',
});
UiShell.wireFourLayerPorts();

// 2. Expose structured diagnostic & E2E console bridge on globalThis
const g = globalThis as any;
Object.assign(g, CoreSim, UiShell, {
  StageBridge: RenderStage.RealStageBridge,
  SoundFx: RenderStage.RealSoundFx,
  StorageLayer,
  PerpetualDuskV3: {
    appVersion: '2.0.0-v102',
    contentRev: CoreSim.V3_CONTENT_REV_S7,
    storageAdapter: platformV3Storage,
    chronicleBridgeAdapter: platformStorage,
    session: v3LiveSession,
    getRegistry() {
      return v3LiveSession.registry;
    },
    exportLegacyV2ReadOnly() {
      return StorageLayer.IndexedDbV3StorageAdapter.exportLegacyV2ReadOnly();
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
