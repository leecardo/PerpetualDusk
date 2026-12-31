/**
 * Hexagonal Output Ports for `src/core-sim/` (`ports.ts`)
 * Allows 100% of core simulation logic to execute in pure Node.js, Web Workers, or Mini-Games
 * with zero `window` or `document` globals, while delegating seamlessly to `render-stage` and `ui-shell` in Web/Desktop/App.
 */

export function nowMonotonicMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function encodeBase64Utf8(raw: string): string {
  const escaped = encodeURIComponent(raw);
  if (typeof btoa === 'function') return btoa(escaped);
  const B = (globalThis as any).Buffer;
  return B ? B.from(escaped, 'utf-8').toString('base64') : escaped;
}

export function decodeBase64Utf8(b64: string): string {
  const B = (globalThis as any).Buffer;
  const escaped = typeof atob === 'function' ? atob(b64) : (B ? B.from(b64, 'base64').toString('utf-8') : b64);
  return decodeURIComponent(escaped);
}

const noop = () => {};

// Headless default StageBridge state holder (replaced/delegated when render-stage connects)
const headlessStageState: any = {
  tier: 'hd2d_diorama',
  pops: [] as any[],
  lootBeams: [] as any[],
  recentRelicDrops: [] as any[],
  burstFx: [] as any[],
  burstFxList: [] as any[],
  enemyProjectiles: [] as any[],
  hitStopFrames: 0,
  breakFlashFrames: 0,
  impactShakeFrames: 0,
  impactShakeAmp: 0,
  dashGhostFrames: 0,
  dashDir: 1,
  portalFrames: 0,
  horkBeamFrames: 0,
  liveHeroPos: { x: 2.15, lane: 1 },
  liveMercPos: { x: 4.95, lane: 1 },
  pushBurstFx(vfxKey: string, x: number, lane: number, opts: any = {}) {
    this.burstFx.push({ vfxKey, x, lane, age: 0, maxAge: opts.maxAge || 16, size: opts.size || 56 });
  },
  spawnLootBeam(info: any) {
    this.lootBeams.push({ ...info, ttl: 95 });
  },
  pushEnemyProjectileFx(_enemy: any, _targetWho: string, _style: string, _color: string) {},
  notifyTick(_stepped?: unknown) {},
  playNarrativeScroll(_title: string, _line: string) {},
  triggerShockwave(_sx: number, _sy: number, _w: number, _h: number, _str?: number) {},
  triggerImpactShake(_frames?: number, _amp?: number) {},
  triggerBreakpointAscensionFx(_title: string, _sub?: string) {},
  paperDoll8BitAnimEnabled: true,
  highlightedRelicFxId: '',
  computeHero8BitPaperDollProfile() { return { gripId: 'unarmed', gripLabel: '赤手开荒', armorThemeLabel: '粗布行装', activeRelicFx: [] }; },
  paperDollActionFrames: 0,
  triggerPaperDollPosePreview() {},
  renderHero8BitPaperDollCanvases() {},
  resizeCanvas() {},
};

const headlessSoundState: any = {
  enabled: true,
  masterVol: 0.55,
  runeDrop: noop,
  uniqueDrop: noop,
  corruptSlam: noop,
  socketClink: noop,
  potionGulp: noop,
  levelUpChime: noop,
  levelUpFanfare: noop,
  holyChord: noop,
  portalHum: noop,
  playTone: noop,
  playV4ActionCue: noop,
};

export interface UiPortHooks {
  showToast: (text: string, tone?: string) => void;
  pushLog: (msg: string, cls?: string) => void;
  renderAll: () => void;
  renderInventoryView: () => void;
  renderBattleDynamic: (passive?: boolean) => void;
  renderCombatLogs: () => void;
  renderGambitAndAtlasView: () => void;
  renderHud: () => void;
  renderExpeditionAndSlotsUI: () => void;
  renderArchiveModalIfOpen: () => void;
  renderCampfireAndCharIfActive: () => void;
  openCampfireHall: () => void;
  switchMainTab: (tabId: string) => void;
  closeTopHeaderDrawers: () => void;
  syncLootFilterControlsUI: () => void;
  refreshAutoEquipButtonsUI: () => void;
  syncCruiseButtonUI: () => void;
  syncPauseButtonUI: (paused: boolean, emptyRoster?: boolean) => void;
  syncSunderCheckboxUI: (checked: boolean) => void;
  syncCarryCubeCheckboxUI: (checked: boolean) => void;
  updateIdbBadgeUI: (label: string) => void;
  updateClockBadgeUI: (text: string) => void;
  updateDevInspectorBadgeUI: () => void;
  renderDevModalIfOpen: () => void;
  showOfflineReportModal: (htmlSummary: { castF: number; avgClearSec: number; clearWaves: number; uniquesFound: number; runesFound: number; wsGained: number; dustGained: number; shardsGained: number }) => void;
  openStage8DispatchModal?: (hours: number) => boolean;
  deleteSingleHeroEverywhere?: (targetHostSlotId: string) => Promise<boolean>;
  onBuildCodeGenerated: (code: string) => void;
  hideModalById: (modalId: string) => void;
  isPageHidden: () => boolean;
  triggerT0DropCeremony: (payload: any) => void;
  triggerForgeCeremony: (payload: any) => void;
  syncProgressiveUi: () => void;
}

let _stageImpl: any = headlessStageState;
let _soundImpl: any = headlessSoundState;
let _snapshotNotifyFn: () => void = noop;

export const HeadlessEventLog: { toasts: Array<{ text: string; tone: string }>; logs: Array<{ msg: string; cls: string }> } = {
  toasts: [],
  logs: [],
};

let _uiHooks: UiPortHooks = {
  showToast(text: string, tone = 'info') {
    HeadlessEventLog.toasts.push({ text, tone });
    if (HeadlessEventLog.toasts.length > 60) HeadlessEventLog.toasts.shift();
  },
  pushLog(msg: string, cls = 'text-stone-300') {
    HeadlessEventLog.logs.push({ msg, cls });
    if (HeadlessEventLog.logs.length > 100) HeadlessEventLog.logs.shift();
  },
  renderAll() {
    _snapshotNotifyFn();
  },
  renderInventoryView() {
    _snapshotNotifyFn();
  },
  renderBattleDynamic() {
    _snapshotNotifyFn();
  },
  renderCombatLogs: noop,
  renderGambitAndAtlasView: noop,
  renderHud() {
    _snapshotNotifyFn();
  },
  renderExpeditionAndSlotsUI: noop,
  renderArchiveModalIfOpen: noop,
  renderCampfireAndCharIfActive: noop,
  openCampfireHall: noop,
  switchMainTab: noop,
  closeTopHeaderDrawers: noop,
  syncLootFilterControlsUI: noop,
  refreshAutoEquipButtonsUI: noop,
  syncCruiseButtonUI: noop,
  syncPauseButtonUI: noop,
  syncSunderCheckboxUI: noop,
  syncCarryCubeCheckboxUI: noop,
  updateIdbBadgeUI: noop,
  updateClockBadgeUI: noop,
  updateDevInspectorBadgeUI: noop,
  renderDevModalIfOpen: noop,
  showOfflineReportModal: noop,
  openStage8DispatchModal: undefined,
  onBuildCodeGenerated: noop,
  hideModalById: noop,
  isPageHidden: () => false,
  triggerT0DropCeremony: noop,
  triggerForgeCeremony: noop,
  syncProgressiveUi: noop,
};

export function registerSnapshotNotifier(fn: () => void): void {
  _snapshotNotifyFn = fn;
}

export function bindRenderStageToPorts(stageObj: any, soundObj: any): void {
  if (stageObj) _stageImpl = stageObj;
  if (soundObj) _soundImpl = soundObj;
}

export function bindUiShellToPorts(hooks: Partial<UiPortHooks>): void {
  _uiHooks = { ..._uiHooks, ...hooks };
}

export function getUiHooks(): UiPortHooks {
  return _uiHooks;
}

// Dynamic proxies so core-sim modules can invoke StageBridge / SoundFx / UI feedback cleanly
export const StageBridge: any = new Proxy(headlessStageState, {
  get(_t, prop) {
    const target = _stageImpl || headlessStageState;
    const val = target[prop];
    return typeof val === 'function' ? val.bind(target) : val;
  },
  set(_t, prop, value) {
    const target = _stageImpl || headlessStageState;
    target[prop] = value;
    return true;
  },
});

export const SoundFx: any = new Proxy(headlessSoundState, {
  get(_t, prop) {
    const target = _soundImpl || headlessSoundState;
    const val = target[prop];
    return typeof val === 'function' ? val.bind(target) : (val ?? noop);
  },
  set(_t, prop, value) {
    const target = _soundImpl || headlessSoundState;
    target[prop] = value;
    return true;
  },
});

export function showToast(text: string, tone = 'info'): void {
  _uiHooks.showToast(text, tone);
}

export function pushLog(msg: string, cls = 'text-stone-300'): void {
  _uiHooks.pushLog(msg, cls);
}

export function renderAll(): void {
  _uiHooks.renderAll();
  _snapshotNotifyFn();
}

export function renderInventoryView(): void {
  _uiHooks.renderInventoryView();
  _snapshotNotifyFn();
}

export function renderBattleDynamic(passive = false): void {
  _uiHooks.renderBattleDynamic(passive);
}

export function renderCombatLogs(): void {
  _uiHooks.renderCombatLogs();
}

export function renderGambitAndAtlasView(): void {
  _uiHooks.renderGambitAndAtlasView();
}

export function renderHud(): void {
  _uiHooks.renderHud();
}

export function switchMainTab(tabId: string): void {
  _uiHooks.switchMainTab(tabId);
  _snapshotNotifyFn();
}

export function closeTopHeaderDrawers(): void {
  _uiHooks.closeTopHeaderDrawers();
}

export function syncLootFilterControlsUI(): void {
  _uiHooks.syncLootFilterControlsUI();
}

export function refreshAutoEquipButtonsUI(): void {
  _uiHooks.refreshAutoEquipButtonsUI();
}
