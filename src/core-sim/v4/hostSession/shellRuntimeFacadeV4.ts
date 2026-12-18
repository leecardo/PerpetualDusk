/**
 * PerpetualDusk V4 · Pure Zero-DOM Host Runtime Facade
 * Drives UI Shell & Render Stage runtime hooks strictly through V4LiveRuntimeSession
 * and V4 isolated storage (PerpetualDuskChronicleDB_v4 / saves/v4 / pd:v4).
 */

import { getActiveStorageAdapter, setActiveStorageAdapter } from '../../../storage-adapter/index.js';
import type { IStorageAdapter } from '../../../storage-adapter/types.js';
import { calcDeliriumMetrics } from '../../formulas/animBreakpoints.js';
import { BuildSynergyCore } from '../../formulas/buildSynergyEngine.js';
import {
  ensureSlotDifficultyFields,
  ensureSlotQuestRewards,
  ensureSlotWaypointFields,
} from '../../formulas/statsAndPierce.js';
import { GheedGambleRuntime, Stage6Runtime } from '../../items/craftingAndCube.js';
import { getUiHooks, renderAll, showToast } from '../../ports.js';
import {
  depositAllUnlockedToV41StashFromHostV4,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  resolveEffectiveZoneAndDropLevelsV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import {
  isTerrorZoneUnlockedForSlotV42,
  isWaypointUnlockedForSlotV42,
  resolveUnlockedActsForSlotV42,
  WAYPOINT_HUNT_ZONES_V42,
} from './waypointAndRealmCatalogV42.js';
import { bindOfflineClaimHostBridgeV4 } from './v41OfflineClaimCoordinatorV4.js';
import { Game } from '../../state.js';
import {
  encodeChronicleArchiveStringV4,
} from './shellArchiveCodecV4.js';
import {
  runChronicleInitWithLeaseV4,
  runSerializedHostFlushV4,
  waitForPendingHostFlushesV4,
  type ChronicleInitResultV4,
} from './shellLeaseRuntimeHooksV4.js';
import {
  applyEmptyLiveGameResetV4,
  captureLiveGameIntoSlotAndRealmV4,
  executeImportArchiveOnChronicleV4,
  executeSafeDeleteSlotOnChronicleV4,
  executeWipeAllOnChronicleV4,
  loadActiveSlotIntoLiveStateV4,
} from './shellChronicleStateSyncV4.js';
import {
  buildFreshSandboxRealmV4,
  buildPureZeroLegacyRealmV4,
  buildStandbyPreviewSlotV4,
  buildVirtualWaypointNodeV4,
  calcLevelXpEfficiencyV4,
  calcXpRequiredForLevelV4,
  createMaterializedHeroSlotV4,
  generate15LayerDagV4,
  holdSlotAtCampV4,
  HELL_TORMENT_OATHS_V4,
  nextDetUint32V4,
  rollDeterministicLoreNameV4,
} from './shellDagAndSlotsV4.js';
import {
  bindShellLiveActionHostV4,
  drinkBeltPotion,
  exportCurrentBuildCode,
  extractBagToStash,
  getHeroXpProgressSnapshot,
  getMercBuybackCost,
  queueManualHeroSkill,
  reviveMercenaryWithGold,
  simulateOfflineTwoHours,
  spawnWaveForCurrentNode,
  stepSingleTick,
  summonPhantomFromCode,
  triggerTacticalManeuver,
} from './shellLiveActionsV4.js';
import {
  AutoCruiseCore,
  bindStageFacadeHostBridgeV4,
  InvariantAuditorCore,
  ItemProcRuntime,
  MonsterEcologyRuntime,
  Stage7Runtime,
  Stage8Runtime,
} from './shellStage7And8FacadeV4.js';
import { V4LiveRuntimeSession, type IV4SessionPersistencePort } from './v4LiveSession.js';

export {
  AutoCruiseCore,
  drinkBeltPotion,
  exportCurrentBuildCode,
  extractBagToStash,
  getHeroXpProgressSnapshot,
  getMercBuybackCost,
  InvariantAuditorCore,
  ItemProcRuntime,
  MonsterEcologyRuntime,
  queueManualHeroSkill,
  reviveMercenaryWithGold,
  simulateOfflineTwoHours,
  spawnWaveForCurrentNode,
  Stage7Runtime,
  Stage8Runtime,
  stepSingleTick,
  summonPhantomFromCode,
  triggerTacticalManeuver,
};

export const V4_CONTENT_REV = '4.0.0-p5-release';
export const V3_CONTENT_REV_S7 = V4_CONTENT_REV;

let _storageAdapterRef: IStorageAdapter | null = null;
let _liveV4Session = new V4LiveRuntimeSession({ accountId: 'local_pioneer', port: null });

export const ChronicleRuntime: any = {
  LOCKBOX_CAPACITY: 4,
  OVERLEVEL_ADVANCE_GAP_THRESHOLD: 7,
  HELL_TORMENT_OATHS: HELL_TORMENT_OATHS_V4,
  initialized: false,
  backendKind: 'memory',
  activeSlotId: '',
  activeBufferTag: 'A',
  lastCrc32: '00000000',
  activeTerrorAct: 1,
  armedDeleteSlotId: null,
  armedPureReset: false,
  renamingSlotId: null,
  unclaimedOfflineSeconds: 0,
  lastLiveHeartbeatAtMs: 0,
  _slotSeq: 0,
  _standbyDag: null as any[] | null,
  arcaneHeat: 25,
  orbitingHammers: 0,
  martialCharges: 0,
  activeSentries: 0,
  smiteCounter: 0,
  trapOverloadCharges: 0,
  corpsesOnStage: 0,
  realms: {} as Record<string, unknown>,
  itemsLedger: {} as Record<string, unknown>,
  slots: [] as any[],

  get v4Session(): V4LiveRuntimeSession { return _liveV4Session; },
  get v3Session(): any { return null; },

  setStorageAdapter(adapter: IStorageAdapter) {
    if (adapter) { _storageAdapterRef = adapter; setActiveStorageAdapter(adapter); }
  },
  getStorageAdapter(): IStorageAdapter {
    if (!_storageAdapterRef) _storageAdapterRef = getActiveStorageAdapter();
    return _storageAdapterRef;
  },
  bindV4RuntimeSession(port: IV4SessionPersistencePort | null, opts?: { readonly accountId?: string }): V4LiveRuntimeSession {
    _liveV4Session = new V4LiveRuntimeSession({ accountId: opts?.accountId ?? 'local_pioneer', port });
    return _liveV4Session;
  },
  async init(overrideAdapter?: IStorageAdapter, opts?: { readonly allowEmptyInitWrite?: boolean }): Promise<ChronicleInitResultV4> {
    return runChronicleInitWithLeaseV4(this, overrideAdapter, opts);
  },
  bindChronicleEvents() {},
  hasActiveCharacter(): boolean { return Array.isArray(this.slots) && this.slots.length > 0; },
  _buildStandbyPreviewSlot() {
    const pri = (BuildSynergyCore as any).campfirePri || 'valkyrie_ranger';
    const sec = (BuildSynergyCore as any).campfireSec || 'horadric_arcanist';
    if (!this._standbyDag) this._standbyDag = generate15LayerDagV4(20261210, 'normal');
    return buildStandbyPreviewSlotV4(pri, sec, this._standbyDag);
  },
  getActiveSlot() {
    if (!this.hasActiveCharacter()) return this._buildStandbyPreviewSlot();
    return this.slots.find((s: any) => s.slotId === this.activeSlotId) ?? this.slots[0];
  },
  buildPureZeroLegacyRealm(realm: string, seasonId = 'pioneer_s1') { return buildPureZeroLegacyRealmV4(realm, seasonId); },
  buildFreshRealm(realm: string) { return buildFreshSandboxRealmV4(realm); },
  getActiveRealmObj() {
    const sl = this.getActiveSlot();
    const sId = sl.seasonId || 'standard';
    const key = `${sl.realm}:${sId}`;
    if (!this.realms[key]) {
      this.realms[key] = sId.startsWith('pioneer') ? buildPureZeroLegacyRealmV4(sl.realm, sId) : buildFreshSandboxRealmV4(sl.realm);
    }
    return this.realms[key];
  },
  registerLedgerItem(item: any, realmKey: string, ownerScope: string) {
    if (!item) return null;
    item.realmKey = realmKey;
    item.ownerScope = ownerScope;
    this.itemsLedger[item.uid] = item;
    return item;
  },
  generate15LayerDag(seed: number, diffId = 'normal') { return generate15LayerDagV4(seed || nextDetUint32V4(), diffId); },
  buildVirtualWaypointNode(sl: any) { return buildVirtualWaypointNodeV4(sl || this.getActiveSlot()); },
  syncDagToLegacyMapNodes() {
    const sl = this.getActiveSlot();
    if (!Array.isArray(sl.dagNodes) || sl.dagNodes.length === 0) sl.dagNodes = generate15LayerDagV4(20261215, sl.difficulty || 'normal');
    const wpInfo = ensureSlotWaypointFields(sl);
    if (wpInfo.mode === 'waypoint') {
      Game.mapNodes = [this.buildVirtualWaypointNode(sl)];
      Game.currentNodeIndex = 0;
      return;
    }
    Game.mapNodes = sl.dagNodes.map((n: any, idx: number) => ({
      idx, nodeId: n.nodeId, depth: n.depth, act: n.act,
      name: n.name, type: n.type === 'waypoint' ? 'camp' : (n.type === 'relic' ? 'tz' : n.type),
      rawType: n.type, lvl: n.lvl, mod: n.mod, nextNodeIds: n.nextNodeIds, cleared: n.cleared,
    }));
    const cIdx = Game.mapNodes.findIndex((n: any) => n.nodeId === sl.currentNodeId);
    Game.currentNodeIndex = cIdx >= 0 ? cIdx : 0;
  },
  getCurrentDagNode() {
    const sl = this.getActiveSlot();
    const wpInfo = ensureSlotWaypointFields(sl);
    if (wpInfo.mode === 'waypoint') return this.buildVirtualWaypointNode(sl);
    if (!Array.isArray(sl.dagNodes) || sl.dagNodes.length === 0) sl.dagNodes = generate15LayerDagV4(20261215, sl.difficulty || 'normal');
    return sl.dagNodes.find((n: any) => n.nodeId === sl.currentNodeId) || sl.dagNodes[0];
  },
  getDeliriumMetrics() {
    const curr = this.getCurrentDagNode();
    return calcDeliriumMetrics(curr ? curr.depth : 0, 3 + (Game.atlasRanks?.at_pack_size || 0));
  },
  canAccessSharedStashHere(): boolean {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return false;
    const curr = this.getCurrentDagNode();
    return Boolean(!curr || curr.depth === 0 || curr.type === 'camp' || curr.type === 'waypoint' || curr.cleared || curr.isDirectWaypoint);
  },
  captureLiveGameIntoActiveSlot() {
    if (!this.hasActiveCharacter()) return;
    const sl = this.getActiveSlot();
    if (!sl || sl.isStandbyPreview) return;
    captureLiveGameIntoSlotAndRealmV4(sl, this.getActiveRealmObj(), this.itemsLedger, (it, rk, sc) => this.registerLedgerItem(it, rk, sc));
  },
  resetClassCombatResources() {
    this.arcaneHeat = 25;
    this.orbitingHammers = 0;
    this.martialCharges = 0;
    this.activeSentries = 0;
    this.smiteCounter = 0;
    this.trapOverloadCharges = 0;
    this.corpsesOnStage = 0;
    const c: any = Game.combat;
    if (c) {
      if (c.hero) c.hero.absorbShield = 0;
      c.absorbShieldTicks = 0;
      c.tacticalManeuverCd = 0;
      c.tacticalManeuverBuffTicks = 0;
      c.penitentRage = 0;
      c.heavySlamStage = 0;
      c.rangerPoiseStacks = 0;
      c.druidPrimalStacks = 0;
      c.elemBuildStacks = 0;
      c.stormShieldTicks = 0;
      c.gravityWardTicks = 0;
      c.timeDilationTicks = 0;
      c.holyShieldBuffTicks = 0;
      c.consecrationTicks = 0;
      c.shadowFadeTicks = 0;
      c.qiCycleTicks = 0;
      c.arrowRainTicks = 0;
      c.packStampedeCd = 0;
      c.hurricaneArmorTicks = 0;
      c.feralRageTicks = 0;
      c.queuedManualSkill = null;
      c.recentDmgWindow = [];
      c.liveTotalDps = 0;
      c.liveHeroDps = 0;
      c.liveMercDps = 0;
    }
  },
  loadSlotIntoLiveGame(targetSlotId: string, skipCapture = false) {
    if (!skipCapture) this.captureLiveGameIntoActiveSlot();
    GheedGambleRuntime.lastBlueAmuletIlvl = null;
    this.resetClassCombatResources();
    if (!this.hasActiveCharacter()) {
      this.activeSlotId = '';
      applyEmptyLiveGameResetV4();
      this.syncDagToLegacyMapNodes();
      renderAll();
      return;
    }
    const sl = this.slots.find((s: any) => s.slotId === targetSlotId) || this.slots[0];
    this.activeSlotId = sl.slotId;
    loadActiveSlotIntoLiveStateV4(sl, this.getActiveRealmObj(), this.itemsLedger, () => {
      this.syncDagToLegacyMapNodes();
      _liveV4Session.syncFromShellSlot(sl);
    });
    spawnWaveForCurrentNode();
    renderAll();
  },
  syncLedgerScopesAndSave() {
    this.captureLiveGameIntoActiveSlot();
    if (this.hasActiveCharacter()) _liveV4Session.refreshShellBuild(this.getActiveSlot());
    void this.flushToIdb(true);
  },
  async flushToIdb(silent = true, opts?: { readonly isFinalSave?: boolean }): Promise<boolean> {
    return runSerializedHostFlushV4(this, silent, opts);
  },
  waitForPendingHostSaves(): Promise<void> {
    return waitForPendingHostFlushesV4();
  },
  createNewCharacterSlot(heroNameOrOpts: any, realmArg?: string, priArg?: string, secArg?: string, startModeArg?: string, docArg?: string) {
    const isObj = Boolean(heroNameOrOpts && typeof heroNameOrOpts === 'object');
    const heroName = isObj ? (heroNameOrOpts.heroName || '') : String(heroNameOrOpts || '');
    const realm = isObj ? (heroNameOrOpts.realm || 'softcore') : (realmArg || 'softcore');
    const pri = isObj ? (heroNameOrOpts.primaryMastery || 'storm_sorcery') : (priArg || 'storm_sorcery');
    const sec = isObj ? (heroNameOrOpts.secondaryMastery || 'horadric_arcanist') : (secArg || 'horadric_arcanist');
    const startMode = isObj ? (heroNameOrOpts.startMode || 'pure_zero_legacy_lv1') : (startModeArg || 'pure_zero_legacy_lv1');
    const initialDoc = isObj ? (heroNameOrOpts.initialDoc || 'A') : (docArg || 'A');
    if (pri === sec) { showToast('主专精 (65%) 与副专精 (35%) 不能选择同一修会！', 'error'); return false; }
    this.captureLiveGameIntoActiveSlot();
    this._slotSeq = (this._slotSeq || 0) + 1;
    const built = createMaterializedHeroSlotV4(
      { heroName, realm, pri, sec, startMode, initialDoc, seq: this._slotSeq },
      (it, rKey, scope) => this.registerLedgerItem(it, rKey, scope),
    );
    if (!this.realms[built.realmKey]) {
      this.realms[built.realmKey] = built.isPioneer ? buildPureZeroLegacyRealmV4(built.slot.realm, built.slot.seasonId) : buildFreshSandboxRealmV4(built.slot.realm);
    }
    this.slots.push(built.slot);
    this.activeSlotId = built.slot.slotId;
    this.loadSlotIntoLiveGame(built.slot.slotId, true);
    void this.flushToIdb(true);
    this.renderExpeditionAndSlotsUI?.();
    renderAll();
    return built.slot;
  },
  exportArchiveString(): string {
    this.captureLiveGameIntoActiveSlot();
    const encoded = encodeChronicleArchiveStringV4({ slots: this.slots, realms: this.realms, itemsLedger: this.itemsLedger, activeSlotId: this.activeSlotId });
    return encoded.code;
  },
  importArchiveString(rawStr: string): Promise<boolean> { return executeImportArchiveOnChronicleV4(this, rawStr); },
  wipeAllChronicleData(): Promise<boolean> { return executeWipeAllOnChronicleV4(this); },
  handleSafeDeleteSlotClick(targetSlotId: string, afterUiRefresh?: () => void) { executeSafeDeleteSlotOnChronicleV4(this, targetSlotId, afterUiRefresh); },
  moveCharacterSlot(slotId: string, dir: string | number) {
    const idx = this.slots.findIndex((s: any) => s.slotId === slotId);
    if (idx < 0 || this.slots.length <= 1) return false;
    const targetIdx = dir === 'top' ? 0 : (dir === 'up' || dir === -1 ? Math.max(0, idx - 1) : Math.min(this.slots.length - 1, idx + 1));
    if (targetIdx === idx) return false;
    const [picked] = this.slots.splice(idx, 1);
    this.slots.splice(targetIdx, 0, picked);
    void this.flushToIdb(true);
    this.renderExpeditionAndSlotsUI?.();
    getUiHooks().renderArchiveModalIfOpen();
    renderAll();
    return true;
  },
  sortCharacterSlots() {
    this.slots.sort((a: any, b: any) => (b.level || 1) - (a.level || 1));
    void this.flushToIdb(true);
    this.renderExpeditionAndSlotsUI?.();
    renderAll();
    return true;
  },
  openRenameSlotModal(slotId: string) { this.renamingSlotId = slotId; },
  closeRenameSlotModal() { this.renamingSlotId = null; },
  renameCharacterSlot(slotId: string, newName: string) {
    const target = this.slots.find((s: any) => s.slotId === slotId);
    if (target && (newName || '').trim()) { target.heroName = newName.trim(); void this.flushToIdb(true); this.renderExpeditionAndSlotsUI?.(); renderAll(); }
  },
  rollLoreNameForMastery(pri?: string) { return rollDeterministicLoreNameV4(pri); },
  getHeroXpProgressSnapshot(slotArg?: any) { return getHeroXpProgressSnapshot(slotArg); },
  calcXpRequiredForLevel(lvl: number) { return calcXpRequiredForLevelV4(lvl); },
  calcLevelXpEfficiency(cLvl: number, mLvl: number) { return calcLevelXpEfficiencyV4(cLvl, mLvl); },
  getZoneOverlevelXpInfo(slotArg?: any) {
    const sl = slotArg || this.getActiveSlot();
    const curr = this.getCurrentDagNode();
    const effMlvl = resolveEffectiveZoneAndDropLevelsV4(this, sl, curr).zoneLvl;
    const eff = calcLevelXpEfficiencyV4(sl?.level || 1, effMlvl);
    const zoneXpPct = Math.round(eff * 100);
    const levelGap = (sl?.level || 1) - effMlvl;
    return { efficiency: eff, penaltyPct: Math.max(0, 100 - zoneXpPct), zoneXpPct, effMlvl, levelGap, isMaxLevel: (sl?.level || 1) >= 99, isOverleveledSevere: levelGap >= 7 && zoneXpPct <= 62, label: `${zoneXpPct}%` };
  },
  getActiveHellTormentSpec(slotArg?: any) {
    const s = slotArg || this.getActiveSlot();
    if (!s || (s.difficulty || 'normal') !== 'hell') return HELL_TORMENT_OATHS_V4[0];
    return HELL_TORMENT_OATHS_V4[Math.max(0, Math.min(3, Number(s.hellTormentTier || 0)))] || HELL_TORMENT_OATHS_V4[0];
  },
  cycleHellTormentTier() {
    const sl = this.getActiveSlot();
    if (!sl || (sl.difficulty || 'normal') !== 'hell') { showToast('地狱深渊誓约仅在晋升至【地狱难度】后方可缔结！', 'warn'); return; }
    sl.hellTormentTier = (Number(sl.hellTormentTier || 0) + 1) % HELL_TORMENT_OATHS_V4.length;
    sl.waypointWaveNumber = 1; sl.waypointCycleIndex = 1; AutoCruiseCore.wavesClearedInCurrentNode = 0;
    void syncV41HeroProgressionFromHostSlotV4(sl);
    spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave(); renderAll();
  },
  cyclePlayersDifficulty() {
    const order = [1, 3, 5, 8];
    const nextPp = order[(order.indexOf(Game.playersCount || 1) + 1) % order.length];
    Game.playersCount = nextPp;
    const sl = this.getActiveSlot();
    if (sl && !sl.isStandbyPreview) sl.playersCount = nextPp;
    spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave();
    showToast(`已切换为 /players ${nextPp} (${nextPp}PP) 难度模拟`, 'gold'); renderAll();
  },
  isTerrorZoneUnlockedForSlot(slotArg?: any) {
    return isTerrorZoneUnlockedForSlotV42(slotArg || this.getActiveSlot());
  },
  rotateTerrorZoneAct(manual = true) {
    if (manual && !this.isTerrorZoneUnlockedForSlot()) { showToast('需先击败当前难度 D15【毁灭之王·巴尔】方可解锁恐怖地带轮换！', 'warn'); return; }
    this.activeTerrorAct = (this.activeTerrorAct % 5) + 1;
    spawnWaveForCurrentNode(); renderAll();
  },
  applyExpeditionAndMasteryModifiers(st: any) {
    Stage6Runtime.applyCharmBonusesToHero?.(st);
    if (!this.initialized) return;
    const sl = this.getActiveSlot();
    const diffSpec = ensureSlotDifficultyFields(sl);
    const hellOath = this.getActiveHellTormentSpec(sl);
    const qr = ensureSlotQuestRewards(sl);
    const dm = this.getDeliriumMetrics();
    const delta = -(diffSpec.resPenalty || 0) + (qr.anyaAllRes || 0) - (hellOath.resStrip || 0) - Math.round((dm.abyssalStrip || 0) * 0.35);
    st.difficulty_res_penalty = (diffSpec.resPenalty || 0) + (hellOath.resStrip || 0);
    st.hell_torment_tier = hellOath.tier || 0;
    st.hell_torment_res_strip = hellOath.resStrip || 0;
    st.anya_all_res = qr.anyaAllRes || 0;
    st.lightning_resist += delta; st.fire_resist += delta; st.cold_resist += delta; st.poison_resist += delta;
  },
  applyV3SessionPatchToChronicle() { return false; },
  beginOfflineInterval(nowMs: number) {
    const v41 = getRegisteredV41SessionForHostV4();
    this.lastLiveHeartbeatAtMs = !Game.paused && this.hasActiveCharacter() && !this.getActiveSlot()?._manualCampHold &&
      !(v41 && isEquipmentStorageFullV41(v41.getSession())) ? nowMs : 0;
  },
  accrueOfflineSecondsFromClockGap(nowMs: number) {
    const cur = nowMs;
    const v41 = getRegisteredV41SessionForHostV4();
    if (this.lastLiveHeartbeatAtMs > 0 && !Game.paused && this.hasActiveCharacter() &&
        !this.getActiveSlot()?._manualCampHold && !(v41 && isEquipmentStorageFullV41(v41.getSession()))) {
      const gap = Math.floor(Math.max(0, cur - this.lastLiveHeartbeatAtMs) / 1000);
      if (gap >= 5) this.unclaimedOfflineSeconds = Math.min(72 * 3600, (this.unclaimedOfflineSeconds || 0) + gap);
    }
    this.lastLiveHeartbeatAtMs = 0;
    return this.unclaimedOfflineSeconds;
  },
  getUnclaimedOfflineSeconds() { return Math.max(0, Math.floor(this.unclaimedOfflineSeconds || 0)); },
  async settleV3OfflineOnResume() { return _liveV4Session.settleOfflineFrames(250); },
  canSacrificeForIronGolem() { return this.getActiveSlot()?.primaryMastery === 'necrotic_artifice'; },
  sacrificeItemToIronGolem() {},
  ensureRouteDefaultWeaponEquipped() { return { changed: false, weaponName: '' }; },
  rebalanceDualSatchel() {},
  toggleAutoFollowTzWaypoint() { const sl = this.getActiveSlot(); if (sl && !sl.isStandbyPreview) { sl.autoFollowTzWaypoint = !sl.autoFollowTzWaypoint; this.syncLedgerScopesAndSave(); renderAll(); } },
  togglePinLockbox(uid: string) { const it = Game.bag.find((x: any) => x && x.uid === uid); if (it) { it._inLockbox = !it._inLockbox; it._pinnedLockbox = Boolean(it._inLockbox); this.syncLedgerScopesAndSave(); renderAll(); } },
  depositBagToSharedStash() { depositAllUnlockedToV41StashFromHostV4(); extractBagToStash(); },
  extractAtWaypointOrCamp() { const sl = this.getActiveSlot(); if (sl && !sl.isStandbyPreview) { depositAllUnlockedToV41StashFromHostV4(); extractBagToStash(true); holdSlotAtCampV4(sl); AutoCruiseCore.wavesClearedInCurrentNode = 0; this.syncDagToLegacyMapNodes(); spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave(); } renderAll(); },
  triggerEmergencyTownPortal() { this.extractAtWaypointOrCamp(); },
  advanceToDagNode(nodeId: string) { const sl = this.getActiveSlot(); if (sl && !sl.isStandbyPreview) { sl._manualCampHold = false; sl.battleTrackMode = 'expedition'; sl.currentNodeId = nodeId; AutoCruiseCore.wavesClearedInCurrentNode = 0; this.syncDagToLegacyMapNodes(); spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave(); } renderAll(); },
  selectDirectWaypoint(wpId: string): boolean {
    const sl = this.getActiveSlot();
    if (!sl || sl.isStandbyPreview || Stage7Runtime.activeSpecialEncounter) return false;
    const unlock = isWaypointUnlockedForSlotV42(sl, wpId, sl.difficulty);
    if (!unlock.unlocked) { showToast(unlock.reason, 'warn'); return false; }
    sl._manualCampHold = false; sl.battleTrackMode = 'waypoint'; sl.activeWaypointId = wpId;
    sl.waypointWaveNumber = 1; sl.waypointCycleIndex = 1; sl.waveTicks = 0;
    AutoCruiseCore.wavesClearedInCurrentNode = 0;
    this.syncDagToLegacyMapNodes(); spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave(); renderAll();
    return true;
  },
  setBattleTrackMode(mode: 'expedition' | 'waypoint'): boolean {
    const sl = this.getActiveSlot();
    if (!sl || sl.isStandbyPreview || Stage7Runtime.activeSpecialEncounter) return false;
    if (mode === 'waypoint') {
      const curId = String(sl.activeWaypointId || '');
      let targetId = isWaypointUnlockedForSlotV42(sl, curId, sl.difficulty).unlocked ? curId : '';
      if (!targetId) {
        const acts = resolveUnlockedActsForSlotV42(sl, sl.difficulty);
        targetId = WAYPOINT_HUNT_ZONES_V42.find((w) => acts.includes(w.act))?.waypointId || '';
      }
      if (!targetId) { showToast('当前难度尚未解锁任何古路点，请先击败首幕守关魔神。', 'warn'); return false; }
      sl.activeWaypointId = targetId; sl.waypointWaveNumber = 1; sl.waypointCycleIndex = 1;
    }
    sl.battleTrackMode = mode; sl.waveTicks = 0; AutoCruiseCore.wavesClearedInCurrentNode = 0;
    this.syncDagToLegacyMapNodes(); spawnWaveForCurrentNode(); this.syncLedgerScopesAndSave(); renderAll();
    return true;
  },
  switchSlotDifficulty(diff: string) {
    const sl = this.getActiveSlot();
    if (sl && !sl.isStandbyPreview) {
      sl.difficulty = diff; sl.waypointWaveNumber = 1; sl.waypointCycleIndex = 1; AutoCruiseCore.wavesClearedInCurrentNode = 0;
      if (sl.battleTrackMode === 'waypoint' && !isWaypointUnlockedForSlotV42(sl, String(sl.activeWaypointId || ''), diff).unlocked) {
        sl.battleTrackMode = 'expedition';
      }
      void syncV41HeroProgressionFromHostSlotV4(sl);
      sl.dagNodes = generate15LayerDagV4(nextDetUint32V4() & 0x7fffffff, diff);
      sl.currentNodeId = 'd0_camp'; this.syncDagToLegacyMapNodes(); this.syncLedgerScopesAndSave();
    }
    renderAll();
  },
  settleDefeat(killerName = '深渊精英重击') {
    const sl = this.getActiveSlot();
    if (!sl || sl.isStandbyPreview || sl.isFallenHardcore) return;
    if (sl.realm === 'hardcore') { sl.isFallenHardcore = true; sl.epitaph = `Lv.${sl.level} ${sl.heroName} · 陨落于【${this.getCurrentDagNode()?.name || '深渊'}】（${killerName}）`; Game.paused = true; Game.combat.hero.hp = 0; }
    else { holdSlotAtCampV4(sl); this.syncDagToLegacyMapNodes(); Game.combat.hero.hp = Game.combat.hero.maxHp; Game.combat.hero.mana = Game.combat.hero.maxMana; }
    this.syncLedgerScopesAndSave(); renderAll();
  },
  openWipeAllChronicleModal() {},
  renderKeystonePreviewInModal() {},
  renderArchiveModalBody() {},
  renderExpeditionAndSlotsUI() {},
  renderHeroXpStripHtml() { return ''; },
  drawStageOverlays() {},
};

bindShellLiveActionHostV4(ChronicleRuntime, () => _liveV4Session);
bindStageFacadeHostBridgeV4({
  getChronicle: () => ChronicleRuntime,
  stepTick: () => stepSingleTick(),
  spawnWave: () => spawnWaveForCurrentNode(),
});
bindOfflineClaimHostBridgeV4({
  getChronicle: () => ChronicleRuntime,
  getStage8: () => Stage8Runtime,
});
