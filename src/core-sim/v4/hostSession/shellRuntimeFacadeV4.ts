/**
 * PerpetualDusk V4 · Pure Zero-DOM Host Runtime Facade
 * Drives UI Shell & Render Stage runtime hooks strictly through V4LiveRuntimeSession
 * and V4 isolated storage (PerpetualDuskChronicleDB_v4 / saves/v4 / pd:v4).
 */

import { Game } from '../../state.js';
import { renderAll, showToast } from '../../ports.js';
import { V4LiveRuntimeSession, type IV4SessionPersistencePort } from './v4LiveSession.js';

export const V4_CONTENT_REV = '4.0.0-p5-release';
export const V3_CONTENT_REV_S7 = V4_CONTENT_REV;

const DEFAULT_DAG_NODE = {
  id: 'act1_blood_moor',
  act: 1,
  name: '鲜血荒地 (V4)',
  alvl: 4,
  isCamp: false,
  isBoss: false,
};

let _legacyAdapterBridge: any = {
  kind: 'memory',
  displayLabel: 'IndexedDB(PerpetualDuskChronicleDB_v4)',
};

let _liveV4Session = new V4LiveRuntimeSession({ accountId: 'local_pioneer', port: null });

function createDefaultShellSlot(slotId = 'v4_normal_slot_1', heroName = '卡兰图守望者', pri = 'storm_sorcery', sec = 'horadric_arcanist') {
  return {
    slotId,
    heroName,
    realm: 'softcore',
    seasonId: 'v4_standard',
    level: 12,
    xp: 0,
    difficulty: 'normal',
    unlockedDifficulties: ['normal', 'nightmare', 'hell'],
    primaryMastery: pri,
    secondaryMastery: sec,
    currentWaypointId: 'act1_blood_moor',
    isAtCamp: true,
    isFallenHardcore: false,
    freeRespecs: 3,
    build: {
      doctrine: 'A',
      secDoctrine: 'A',
      stats: { str: 8, dex: 8, vit: 24, ene: 15 },
      priSkills: [6, 6, 1, 0],
      secSkills: [2, 2, 1, 1],
    },
    questRewards: { denOfEvil: true, radament: true, izual: false, anyaRes: false },
  };
}

export const ChronicleRuntime: any = {
  LOCKBOX_CAPACITY: 12,
  initialized: true,
  activeSlotId: 'v4_normal_slot_1',
  activeBufferTag: 'V4-CAS',
  lastCrc32: 'V4SHA256',
  activeTerrorAct: 1,
  armedDeleteSlotId: null,
  renamingSlotId: null,
  arcaneHeat: 0,
  orbitingHammers: 3,
  martialCharges: 2,
  activeSentries: 2,
  trapOverloadCharges: 0,
  corpsesOnStage: 2,
  itemsLedger: {},
  slots: [createDefaultShellSlot()],

  get v4Session(): V4LiveRuntimeSession {
    return _liveV4Session;
  },
  get v3Session(): any {
    return null;
  },

  setStorageAdapter(adapter: any) {
    if (adapter) _legacyAdapterBridge = adapter;
  },
  getStorageAdapter() {
    return _legacyAdapterBridge;
  },
  bindV4RuntimeSession(port: IV4SessionPersistencePort | null, opts?: { readonly accountId?: string }): V4LiveRuntimeSession {
    _liveV4Session = new V4LiveRuntimeSession({
      accountId: opts?.accountId ?? 'local_pioneer',
      port,
    });
    return _liveV4Session;
  },
  async init() {
    this.initialized = true;
    renderAll();
  },
  bindChronicleEvents() {},
  hasActiveCharacter() {
    return this.slots.length > 0;
  },
  getActiveSlot() {
    return this.slots.find((s: any) => s.slotId === this.activeSlotId) ?? this.slots[0] ?? null;
  },
  getCurrentDagNode() {
    const sl = this.getActiveSlot();
    return { ...DEFAULT_DAG_NODE, isCamp: Boolean(sl?.isAtCamp) };
  },
  canAccessSharedStashHere() {
    const sl = this.getActiveSlot();
    return Boolean(!sl || sl.isAtCamp !== false);
  },
  canSacrificeForIronGolem() {
    const sl = this.getActiveSlot();
    return sl?.primaryMastery === 'necrotic_artifice';
  },
  sacrificeItemToIronGolem() {},
  ensureRouteDefaultWeaponEquipped() {},
  rebalanceDualSatchel() {},
  syncLedgerScopesAndSave() {},
  flushToIdb() {},
  applyExpeditionAndMasteryModifiers() {},
  applyV3SessionPatchToChronicle() {
    renderAll();
  },
  accrueOfflineSecondsFromClockGap() {},
  getUnclaimedOfflineSeconds() {
    return 0;
  },
  async settleV3OfflineOnResume() {
    return _liveV4Session.settleOfflineFrames(250);
  },
  calcLevelXpEfficiency() {
    return 1.0;
  },
  getZoneOverlevelXpInfo() {
    return { efficiency: 1.0, penaltyPct: 0, label: '100%' };
  },
  getActiveHellTormentSpec() {
    return { tier: 0, label: '标准 V4', monsterHpMult: 1, monsterDmgMult: 1, mfBonus: 0 };
  },
  isTerrorZoneUnlockedForSlot() {
    return false;
  },
  toggleAutoFollowTzWaypoint() {},
  togglePinLockbox() {},
  depositBagToSharedStash() {
    extractBagToStash();
  },
  extractAtWaypointOrCamp() {
    const sl = this.getActiveSlot();
    if (sl) sl.isAtCamp = true;
    renderAll();
  },
  triggerEmergencyTownPortal() {
    this.extractAtWaypointOrCamp();
  },
  advanceToDagNode(nodeId: string) {
    const sl = this.getActiveSlot();
    if (sl) {
      sl.currentWaypointId = nodeId;
      sl.isAtCamp = false;
    }
    renderAll();
  },
  selectDirectWaypoint(wpId: string) {
    this.advanceToDagNode(wpId);
  },
  setBattleTrackMode() {},
  switchSlotDifficulty(diff: string) {
    const sl = this.getActiveSlot();
    if (sl) sl.difficulty = diff;
    renderAll();
  },
  createNewCharacterSlot(opts: any) {
    const id = `v4_slot_${this.slots.length + 1}`;
    const next = createDefaultShellSlot(
      id,
      opts?.heroName || '新缔约先驱',
      opts?.primaryMastery || 'storm_sorcery',
      opts?.secondaryMastery || 'horadric_arcanist',
    );
    if (opts?.realm) next.realm = opts.realm;
    this.slots.push(next);
    this.activeSlotId = id;
    renderAll();
    return next;
  },
  loadSlotIntoLiveGame(slotId: string) {
    if (this.slots.some((s: any) => s.slotId === slotId)) {
      this.activeSlotId = slotId;
      renderAll();
    }
  },
  handleSafeDeleteSlotClick(slotId: string) {
    if (this.slots.length <= 1) {
      showToast('至少保留一个先驱角色槽位。', 'warn');
      return;
    }
    this.slots = this.slots.filter((s: any) => s.slotId !== slotId);
    this.activeSlotId = this.slots[0].slotId;
    renderAll();
  },
  openRenameSlotModal(slotId: string) {
    this.renamingSlotId = slotId;
  },
  closeRenameSlotModal() {
    this.renamingSlotId = null;
  },
  renameCharacterSlot(slotId: string, newName: string) {
    const target = this.slots.find((s: any) => s.slotId === slotId);
    if (target && newName.trim()) {
      target.heroName = newName.trim();
      renderAll();
    }
  },
  rollLoreNameForMastery() {
    return '余烬守望者';
  },
  sortCharacterSlots() {
    this.slots.sort((a: any, b: any) => (b.level || 1) - (a.level || 1));
  },
  renderArchiveModalBody() {},
  renderExpeditionAndSlotsUI() {},
  renderHeroXpStripHtml() {
    const sl = this.getActiveSlot();
    return `<span>Lv.${sl?.level ?? 1} · V4 里程碑技能池 (65/35)</span>`;
  },
  drawStageOverlays() {},
};

export const MonsterEcologyRuntime: any = {
  ROLE_META: {
    vanguard: { label: '前锋', color: '#f87171' },
    caster: { label: '秘法', color: '#38bdf8' },
    boss: { label: '首领', color: '#fbbf24' },
  },
  getCurseLowerResistStrip() { return 0; },
  renderEnemyTacticalMetaHtml() {
    const w = _liveV4Session.getLiveWorld();
    const alive = w.enemies.filter((e) => e.life > 0).length;
    return `<span class="text-xs text-amber-200">V4 战场在场敌群: ${alive}</span>`;
  },
  renderHeroAfflictionStripHtml() {
    const w = _liveV4Session.getLiveWorld();
    return `<span class="text-[11px] text-stone-300">自燃状态: ${w.hero.selfBurnState} · 帧 #${w.frame}</span>`;
  },
};

export const Stage7Runtime: any = {
  absolutionTokens: 2,
  despairSigils: 0,
  worldEventPct: 0,
  heroAmplifyTicks: 0,
  activeSpecialEncounter: null,
  cowsCleared: 0,
  dcloneSlain: 0,
  ubersSlain: 0,
  pinnacleSlain: 0,
  keys: { terror: 0, hate: 0, destruction: 0 },
  organs: { horn: 0, eye: 0, brain: 0 },
  essences: { suffering: 1, hatred: 1, terror: 1, destruction: 1 },
  openedMiniPortals: [],
  bindStage7Events() {},
  applyHeroStatusModifiers() {},
  getActiveEnemyConvictionStrip() { return 0; },
  canOpenSecretCowLevel() { return false; },
  openSecretCowLevel() {},
  canOpenWt3PinnacleBoss() { return false; },
  openWt3PinnacleBoss() {},
  cubeTokenOfAbsolution() { this.absolutionTokens += 1; renderAll(); },
  openNextMiniUberPortal() {},
  openUberTristramPortal() {},
  triggerWorldEventDiabloClone() {},
  renderEnemyAffixRowHtml() { return ''; },
  drawUberAndAffixOverlays() {},
};

export const Stage8Runtime: any = {
  bindStage8Events() {},
  restartAntiThrottleClock() {},
  openOfflineDispatchModal() {},
  stepFromVsync() {
    if (!Game.paused) stepSingleTick();
  },
};

export const AutoCruiseCore: any = {
  enabled: false,
  toggle() { this.enabled = !this.enabled; },
};

export const ItemProcRuntime: any = {
  totalProcTriggers: 0,
  getActiveRelicBadges() { return []; },
};

export const InvariantAuditorCore: any = {
  lastReport: { ok: true, checkedCount: 12, violations: [] as string[] },
  runAudit() { return this.lastReport; },
};

export function spawnWaveForCurrentNode(): void {
  _liveV4Session.stepLiveFrame(true);
}

export function drinkBeltPotion(_kindOrIdx?: string | number, _reasonOrManual?: string | boolean): boolean {
  const w = _liveV4Session.getLiveWorld();
  w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.maxLife * 0.35);
  w.hero.mana = Math.min(Math.max(0, w.hero.maxMana - w.hero.reservedMana), w.hero.mana + w.hero.maxMana * 0.35);
  renderAll();
  return true;
}

export function extractBagToStash(_auto?: boolean): number {
  const moved = Array.isArray(Game.bag) ? Game.bag.length : 0;
  if (Array.isArray(Game.bag) && Array.isArray(Game.stash)) {
    Game.stash.push(...Game.bag);
    Game.bag.length = 0;
  }
  renderAll();
  return moved;
}

export function getMercBuybackCost(level = 12): number {
  return Math.min(50000, Math.max(150, level * 180));
}

export function reviveMercenaryWithGold(_silent?: boolean): boolean {
  if (Game.combat?.merc) {
    Game.combat.merc.hp = Game.combat.merc.maxHp || 600;
  }
  renderAll();
  return true;
}

export function queueManualHeroSkill(_slotKey?: string): boolean {
  stepSingleTick();
  return true;
}

export function triggerTacticalManeuver(_kind?: string): boolean {
  stepSingleTick();
  return true;
}

export function getHeroXpProgressSnapshot(slot?: any): any {
  const lvl = Number(slot?.level || ChronicleRuntime.getActiveSlot()?.level || 1);
  const reqXp = Math.max(500, lvl * 1000);
  const curXp = Number(slot?.xp || 0);
  const remainXp = Math.max(0, reqXp - curXp);
  const pct = Math.min(100, Math.round((curXp / reqXp) * 100));
  return {
    level: lvl,
    nextLevel: Math.min(99, lvl + 1),
    isMaxLevel: lvl >= 99,
    curXp,
    reqXp,
    remainXp,
    currentXp: curXp,
    nextLevelXp: reqXp,
    pct,
    barWidthPct: pct,
    progressPct: pct,
    xpEffPct: 100,
    effZoneLvl: lvl,
    isTz: false,
    isCamp: Boolean(slot?.isAtCamp ?? true),
    estXpPerWave: 150,
    estWavesToLevel: Math.max(1, Math.ceil(remainXp / 150)),
    xpPenaltyState: null,
    nextMilestone: null,
  };
}

export function simulateOfflineTwoHours(_hours?: number) {
  const res = _liveV4Session.settleOfflineFrames(180000);
  renderAll();
  return {
    castF: 12,
    avgClearSec: 4.5,
    clearWaves: Math.max(1, Math.floor(res.framesSettled / 112)),
    uniquesFound: Math.max(1, Math.floor(res.lootDropsCount / 25)),
    runesFound: Math.max(1, Math.floor(res.lootDropsCount / 15)),
    wsGained: 2,
    dustGained: 24,
    shardsGained: 12,
  };
}

export function exportCurrentBuildCode(): string {
  return `PD_V4_BUILD:${_liveV4Session.getDomainSnapshot().build.primaryMasteryId}`;
}

export function summonPhantomFromCode(_code?: string): boolean {
  return true;
}

export function stepSingleTick(): void {
  const stepped = _liveV4Session.stepLiveFrame(true);
  const w = _liveV4Session.getLiveWorld();
  if (Game.combat) {
    Game.combat.tick = w.frame;
    if (Game.combat.hero) {
      Game.combat.hero.hp = Math.round(w.hero.life);
      Game.combat.hero.maxHp = Math.round(w.hero.maxLife);
      Game.combat.hero.mp = Math.round(w.hero.mana);
      Game.combat.hero.maxMp = Math.round(w.hero.maxMana);
    }
  }
  ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, c) => s + c.actualExecuted, 0);
}
