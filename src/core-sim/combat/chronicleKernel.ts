import { createPerpetualDuskV3LiveSession, type PerpetualDuskV3LiveSession } from '../v3/liveRuntimeSession';
/**
 * Headless 15-Layer Roguelike Expedition DAG, Multi-Slot Dual-Realm (Softcore/Hardcore & Pioneer/Standard)
 * Lifecycle, Dual-Satchel Lockbox & Flat OwnerScope Item Ledger Kernel (`chronicleKernel.ts`).
 * Delegates 100% of persistence IO to `IStorageAdapter` (`src/storage-adapter/`).
 * 100% Zero-DOM Pure TypeScript.
 */
import type { IStorageAdapter } from '../../storage-adapter/types';
import { getActiveStorageAdapter, setActiveStorageAdapter } from '../../storage-adapter';
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, MERC_ARCHETYPES, MASTERY_DEFS, DIFFICULTY_TIERS,
  WAYPOINT_HUNT_ZONES, MASTERY_DOCTRINES, getDualClassTitle, getKeystoneInfo, rollProceduralRareJewel, rollWeightedRuneFromPool,
  checkMasteryRouteWeaponEquipAllowed, checkMasteryWeaponRequirement, isMasteryRouteWeaponSatisfied, checkWeaponOffhandPairCompat
} from '../data';
import { Game } from '../state';
import {
  SoundFx, StageBridge, showToast, pushLog, renderAll, switchMainTab,
  syncLootFilterControlsUI, encodeBase64Utf8, decodeBase64Utf8, getUiHooks
} from '../ports';
import { randInt, uid, crc32Hex, calcDeliriumMetrics, scoreItemForLockbox } from '../formulas/animBreakpoints';
import { BuildSynergyCore, calcSecondaryCrossSkillProfile } from '../formulas/buildSynergyEngine';
import {
  calcKeystoneSynergyAuxMultiplier,
  createCombatStateV2,
  createEmptyAggregatedStatsV2,
  activeOskillEffectsV2,
  evalSkillLevelCurveV2,
  evaluateFifthSlotGambitTickV2,
  getSecondaryDoctrineV2,
  syncSlotCharBuildV2,
} from '../v2';
import {
  buildDefaultGambitsForMastery, ensureSlotWaypointFields, ensureSlotDifficultyFields,
  getActiveDifficultySpec, ensureSlotQuestRewards, getHeroAggregatedStats,
  getMercAggregatedStats, getActiveMasteryKit, getMobilityProfile,
  consumeTeleportChargeIfNeeded, rechargeTeleportItemsAtCamp, calcEnemyEffectiveLightRes, calcSkillMitigatedDamage,
  calcHeroLevelDamageScale, ensureValidMercStance, getActiveDoctrineCode, getEffectiveHeroSkillBonus, getGrailBonuses, getGambitThresholdMeta,
  checkCanEquipToTarget, returnReplacedGearToSafeContainer, syncLiveVitalsToAggregatedCaps
} from '../formulas/statsAndPierce';
import {
  createItemFromUnique, createItemFromSet, createRareItem, mintRandomRunewordItem, normalizeInvSortMode,
  createSocketedBase, socketRuneIntoItem, finalizeItemDefenseAndDamage, reconcileIncompatibleOffhand, sortInventoryContainer
} from '../items/itemFactory';
import { Stage6Runtime, GheedGambleRuntime } from '../items/craftingAndCube';
import { MonsterEcologyRuntime, Stage7Runtime, AutoCruiseCore, spawnWaveForCurrentNode } from './monsterEcology';
import { ItemProcRuntime, damageEnemy, onMonsterKilled } from './combatTickEngine';

import type { ItemEntity } from '../types';

export const ChronicleRuntime: { itemsLedger: Record<string, ItemEntity>; [key: string]: any } = {
  initialized: false,
  backendKind: 'memory_fallback',
  db: null,
  activeBufferTag: 'A',
  lastCrc32: '00000000',
  activeSlotId: 'slot_sc_1',
  slots: [],
  realms: {},       // 'softcore:standard' | 'hardcore:standard'
  itemsLedger: {} as Record<string, ItemEntity>,  // itemUid -> full item with ownerScope & realmKey
  corpsesOnStage: 0,
  arcaneHeat: 35,
  penanceFury: 40,
  orbitingHammers: 3,
  smiteCounter: 0,
  martialCharges: 0,
  activeSentries: 0,
  sentryLaserFrames: 0,
  autoSaveTimer: null,

  storageAdapter: null as IStorageAdapter | null,
  v3Session: null as PerpetualDuskV3LiveSession | null,
  lastV3OfflineReport: null as any,
  lastV3BootSummary: null as any,

  setStorageAdapter(adapter: IStorageAdapter) {
    this.storageAdapter = adapter;
    setActiveStorageAdapter(adapter);
    // Detach formal V3 live session when a raw legacy test adapter is injected (e.g., headless V2 tests)
    if (adapter && !(adapter as any).isV3Backed) {
      this.v3Session = null;
    }
  },

  bindV3RuntimeSession(v3Storage: any, options: { accountId?: string } = {}) {
    const session = createPerpetualDuskV3LiveSession({
      storage: v3Storage,
      accountId: options.accountId ?? 'local_pioneer',
    });
    this.v3Session = session;
    const activeAdapter = this.storageAdapter as any;
    if (activeAdapter && activeAdapter.isV3Backed && typeof activeAdapter.setAfterRollingSaveHook === 'function') {
      activeAdapter.setAfterRollingSaveHook(async () => {
        if (!this.v3Session) return;
        await this.v3Session.syncFromChronicleHost({
          slots: this.slots || [],
          realms: this.realms || {},
          activeSlotId: this.activeSlotId || '',
        });
      });
    }
    return session;
  },

  getStorageAdapter(): IStorageAdapter {
    if (!this.storageAdapter) {
      this.storageAdapter = getActiveStorageAdapter();
    }
    return this.storageAdapter;
  },

  async openIdb() {
    const adapter = this.getStorageAdapter();
    const ok = await adapter.init();
    this.backendKind = ok ? adapter.kind : 'memory_fallback';
    return (adapter as any).getRawDatabase ? (adapter as any).getRawDatabase() : (ok ? adapter : null);
  },

  applyV3SessionPatchToChronicle() {
    if (!this.v3Session) return false;
    const patch = this.v3Session.projectToChronicleHostPatch();
    if (!patch.hasV3PioneerData) return false;
    let changed = false;

    for (const rKey of ['softcore:pioneer_s1', 'hardcore:pioneer_s1'] as const) {
      const realmType = rKey.startsWith('hardcore') ? 'hardcore' : 'softcore';
      const v3Realm = patch.pioneerRealms[rKey];
      if (!this.realms[rKey]) {
        this.realms[rKey] = this.buildPureZeroLegacyRealm(realmType, 'pioneer_s1');
      }
      const dst = this.realms[rKey];
      if (!dst.materials) dst.materials = {};
      if ((v3Realm.gold || 0) > (dst.materials.gold || 0)) {
        dst.materials.gold = v3Realm.gold;
        changed = true;
      }
      for (const [mk, mv] of Object.entries(v3Realm.materials || {})) {
        if ((mv || 0) > (dst.materials[mk] || 0)) {
          dst.materials[mk] = mv;
          changed = true;
        }
      }
      if (!dst.runes) dst.runes = {};
      for (const [rk, rv] of Object.entries(v3Realm.runes || {})) {
        if ((rv || 0) > (dst.runes[rk] || 0)) {
          dst.runes[rk] = rv;
          changed = true;
        }
      }
      if (!Array.isArray(dst.grailUniques)) dst.grailUniques = [];
      for (const gk of v3Realm.unlockedGrailKeys || []) {
        if (gk.startsWith('uniq_') && !dst.grailUniques.includes(gk)) {
          dst.grailUniques.push(gk);
          changed = true;
        }
      }
    }

    if (!Array.isArray(this.slots)) this.slots = [];
    for (const ps of patch.pioneerSlots) {
      const existing = this.slots.find((s: any) => s.slotId === ps.slotId);
      if (!existing) {
        const diff = ps.difficulty || 'normal';
        const dag = this.generate15LayerDag(20261215 + this.slots.length, diff);
        const matchedNode = dag.find((n: any) => n.depth === ps.currentNodeDepth) || dag[0];
        const materialized = {
          slotId: ps.slotId,
          heroName: ps.heroName,
          level: ps.level,
          xp: ps.xp,
          startMode: 'pure_zero_legacy_lv1',
          realm: ps.realm,
          seasonId: 'pioneer_s1',
          hellTormentTier: ps.hellTormentTier,
          _v78SoftcoreEvacFixed: true,
          _v90GambitMigrated: true,
          charBuild: {
            str: ps.allocatedAttrs.str,
            dex: ps.allocatedAttrs.dex,
            vit: ps.allocatedAttrs.vit,
            ene: ps.allocatedAttrs.ene,
            doctrine: ps.doctrine,
            secDoctrine: ps.secDoctrine,
            priSkills: [...ps.priSkills],
            secSkills: [...ps.secSkills],
            respecTokens: ps.respecTokens,
          },
          primaryMastery: ps.primaryMastery,
          secondaryMastery: ps.secondaryMastery ?? (ps.primaryMastery === 'storm_sorcery' ? 'horadric_arcanist' : 'storm_sorcery'),
          isFallenHardcore: ps.isFallenHardcore,
          epitaph: ps.isFallenHardcore ? '永暮残火专家域遗产封存' : '',
          difficulty: diff,
          unlockedDifficulties: diff === 'hell' ? ['normal', 'nightmare', 'hell'] : diff === 'nightmare' ? ['normal', 'nightmare'] : ['normal'],
          clearedDifficulties: diff === 'hell' ? ['normal', 'nightmare'] : diff === 'nightmare' ? ['normal'] : [],
          honorTitle: '',
          activeWeaponSet: 1,
          sunderEnabled: false,
          ironGolem: null,
          tpScrolls: 3,
          activeShrines: [],
          mercType: ps.activeMercenaryId,
          dagNodes: dag,
          currentNodeId: matchedNode ? matchedNode.nodeId : 'd0_camp',
        };
        syncSlotCharBuildV2(materialized);
        this.slots.push(materialized);
        changed = true;
      } else {
        if (ps.level > (existing.level || 1)) {
          existing.level = ps.level;
          changed = true;
        }
        if (ps.xp > (existing.xp || 0)) {
          existing.xp = ps.xp;
          changed = true;
        }
        if (ps.isFallenHardcore && !existing.isFallenHardcore) {
          existing.isFallenHardcore = true;
          changed = true;
        }
      }
    }

    if (!this.activeSlotId && patch.activeSlotId && this.slots.some((s: any) => s.slotId === patch.activeSlotId)) {
      this.activeSlotId = patch.activeSlotId;
      changed = true;
    }
    return changed;
  },

  async settleV3OfflineOnResume(nowMs = Date.now()) {
    if (!this.v3Session) return null;
    this.lastLiveHeartbeatAtMs = nowMs;
    this.unclaimedOfflineSeconds = 0;
    const res = await this.v3Session.settleActiveOffline(nowMs);
    if (res && res.ok && res.report) {
      this.lastV3OfflineReport = res.report;
      const patched = this.applyV3SessionPatchToChronicle();
      if (patched && this.activeSlotId) {
        this.loadSlotIntoLiveGame(this.activeSlotId, true);
        await this.flushToIdb(true);
      }
      const hrs = (res.report.effectiveSimulatedSec / 3600).toFixed(2);
      const stopNote = res.report.stopReason && res.report.stopReason !== 'completed_full_window'
        ? ` · 停机原因: ${res.report.stopReason}`
        : '';
      pushLog(
        `🌙【V3 72h事务离线结算已完成】有效模拟 ${hrs}h / 窗口 ${(res.report.eligibleWindowSec / 3600).toFixed(2)}h (${res.report.wavesCleared} 波) · 金币 +${res.report.goldGained} · 经验 +${res.report.xpGained}${stopNote}`,
        'q-unique'
      );
      showToast(`V3 离线事务已自动入账（${hrs} 小时 · ${res.report.wavesCleared} 波，无需手动领取）`, 'gold');
    }
    return res;
  },

  async init(overrideAdapter?: IStorageAdapter) {
    if (overrideAdapter) {
      this.setStorageAdapter(overrideAdapter);
    }
    const adapter = this.getStorageAdapter();
    const ok = await adapter.init();
    this.db = (adapter as any).getRawDatabase ? (adapter as any).getRawDatabase() : (ok ? adapter : null);
    this.backendKind = ok ? adapter.kind : 'memory_fallback';

    let v3ReadOnlyBlocked = false;
    if (this.v3Session) {
      const bootSummary = await this.v3Session.bootSession(Date.now());
      this.lastV3BootSummary = bootSummary;
      const settledReport =
        bootSummary.settledOfflineReports[bootSummary.activeDomain] ||
        bootSummary.settledOfflineReports.normal ||
        bootSummary.settledOfflineReports.expert;
      if (settledReport) {
        this.lastV3OfflineReport = settledReport;
      }
      v3ReadOnlyBlocked =
        bootSummary.isReadOnly ||
        bootSummary.domainStatuses.normal === 'readonly_recovery' ||
        bootSummary.domainStatuses.expert === 'readonly_recovery' ||
        bootSummary.domainStatuses.normal === 'load_error' ||
        bootSummary.domainStatuses.expert === 'load_error';
    }

    const restored = await this.tryRestoreFromIdb();
    if (!restored) {
      this.seedFreshMultiSlotChronicle();
      const projectedFromV3 = this.applyV3SessionPatchToChronicle();
      if (!v3ReadOnlyBlocked) {
        await this.flushToIdb(true);
      } else if (!projectedFromV3) {
        getUiHooks().updateIdbBadgeUI(`${adapter.displayLabel}`);
        showToast('检测到 V3 存档校验异常或只读锁：已进入只读恢复保护，未覆盖原存档！', 'error');
      }
    } else {
      const purgedLegacyDemos = this.purgeLegacyAutoDemoSlotsOnce();
      const migratedV26 = this.migrateLegacySaveToV26();
      const projectedFromV3 = this.applyV3SessionPatchToChronicle();
      if (this.v3Session) {
        // V3 72h transactional offline settlement already settled on boot; suppress legacy 12h claim double-award
        this.unclaimedOfflineSeconds = 0;
        await this.v3Session.syncFromChronicleHost({
          slots: this.slots || [],
          realms: this.realms || {},
          activeSlotId: this.activeSlotId || '',
        });
      }
      if (!v3ReadOnlyBlocked && (purgedLegacyDemos || migratedV26 || projectedFromV3)) {
        await this.flushToIdb(true);
      }
    }

    if (this.v3Session && !this.v3Session.persistent && this.v3Session.persistenceNotice) {
      showToast(this.v3Session.persistenceNotice, 'warn');
    }

    this.initialized = true;
    this.loadSlotIntoLiveGame(this.activeSlotId, true);
    if (this.autoSaveTimer) clearInterval(this.autoSaveTimer);
    this.autoSaveTimer = setInterval(() => {
      if (!this.hasActiveCharacter()) return;
      if (this.v3Session && this.v3Session.isReadOnly) return;
      this.captureLiveGameIntoActiveSlot();
      this.flushToIdb(true);
    }, 12000);
  },

  hasActiveCharacter() {
    return Array.isArray(this.slots) && this.slots.length > 0;
  },

  _buildStandbyPreviewSlot() {
    const pri = (Boolean(BuildSynergyCore.campfirePri)) ? BuildSynergyCore.campfirePri : 'storm_sorcery';
    let sec = (Boolean(BuildSynergyCore.campfireSec)) ? BuildSynergyCore.campfireSec : 'horadric_arcanist';
    if (sec === pri) sec = pri === 'storm_sorcery' ? 'horadric_arcanist' : 'storm_sorcery';
    if (!this._standbyDag) this._standbyDag = this.generate15LayerDag(20261210, 'normal');
    const previewSl = {
      slotId: '__standby_preview__',
      isStandbyPreview: true,
      heroName: '待缔约先驱',
      level: 1,
      xp: 0,
      startMode: 'pure_zero_legacy_lv1',
      realm: 'softcore',
      seasonId: 'pioneer_s1',
      charBuild: { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 },
      primaryMastery: pri,
      secondaryMastery: sec,
      isFallenHardcore: false,
      epitaph: '',
      difficulty: 'normal',
      unlockedDifficulties: ['normal'],
      clearedDifficulties: [],
      honorTitle: '',
      activeWeaponSet: 1,
      sunderEnabled: false,
      ironGolem: null,
      tpScrolls: 3,
      activeShrines: [],
      dagNodes: this._standbyDag,
      currentNodeId: 'd0_camp'
    };
    syncSlotCharBuildV2(previewSl);
    return previewSl;
  },

  purgeLegacyAutoDemoSlotsOnce() {
    if (this.v44CleanRosterMigrated) return false;
    this.v44CleanRosterMigrated = true;
    const legacyDemoIds = new Set(['slot_sc_1', 'slot_sc_2', 'slot_hc_3', 'slot_sc_pal4', 'slot_sc_sin5', 'slot_sc_zon6', 'slot_sc_dru7']);
    const beforeLen = (this.slots || []).length;
    const removedIds = (this.slots || []).filter(s => legacyDemoIds.has(s.slotId)).map(s => s.slotId);
    if (removedIds.length === 0) return true;
    this.slots = (this.slots || []).filter(s => !legacyDemoIds.has(s.slotId));
    for (const [uidKey, rec] of Object.entries<ItemEntity>(this.itemsLedger || {})) {
      if (removedIds.some(did => (rec.ownerScope || '').startsWith(`char:${did}:`))) {
        delete this.itemsLedger[uidKey];
      }
    }
    // 若移除旧演示号后某标准沙盒域已无任何用户自建沙盒号，同步清空旧演示预塞仓库，待用户新建 Lv.88 沙盒号时按需初始化
    for (const rKey of ['softcore:standard', 'hardcore:standard']) {
      const hasUserSandboxHero = this.slots.some(s => `${s.realm}:${s.seasonId || 'standard'}` === rKey);
      if (!hasUserSandboxHero) {
        for (const [uidKey, rec] of Object.entries<ItemEntity>(this.itemsLedger || {})) {
          if (rec.ownerScope === `shared:${rKey}:stash` || rec.realmKey === rKey) {
            delete this.itemsLedger[uidKey];
          }
        }
        delete this.realms[rKey];
      }
    }
    if (!this.slots.some(s => s.slotId === this.activeSlotId)) {
      this.activeSlotId = this.slots[0] ? this.slots[0].slotId : '';
    }
    return beforeLen !== this.slots.length;
  },


  async tryRestoreFromIdb() {
    const adapter = this.getStorageAdapter();
    const bA = await adapter.loadRollingBuffer('A');
    const bB = await adapter.loadRollingBuffer('B');
    const check = (b: any) => {
      if (!b || !Array.isArray(b.slots) || !b.realms || !b.itemsLedger) return false;
      const raw = JSON.stringify({ slots: b.slots, realms: b.realms, itemsLedger: b.itemsLedger, activeSlotId: b.activeSlotId });
      return crc32Hex(raw) === b.checksumCrc32;
    };
    const okA = check(bA), okB = check(bB);
    const chosen = (okA && okB) ? ((bA!.savedAt >= bB!.savedAt) ? bA : bB) : okA ? bA : okB ? bB : null;
    if (!chosen) return false;
    this.slots = chosen.slots;
    if (Array.isArray(this.slots)) {
      for (const s of this.slots) syncSlotCharBuildV2(s);
    }
    this.realms = chosen.realms;
    this.itemsLedger = chosen.itemsLedger;
    this.activeSlotId = chosen.activeSlotId || (this.slots[0] ? this.slots[0].slotId : '');
    this.v44CleanRosterMigrated = Boolean(chosen.v44CleanRosterMigrated);
    this.lastCrc32 = chosen.checksumCrc32;
    this.activeBufferTag = chosen.bufferTag === 'A' ? 'B' : 'A';
    const nowLoadMs = Date.now();
    const savedAtMs = typeof chosen.savedAt === 'number' && chosen.savedAt > 0 ? chosen.savedAt : nowLoadMs;
    const coldOfflineSec = (this.slots.length > 0 && nowLoadMs > savedAtMs) ? Math.floor((nowLoadMs - savedAtMs) / 1000) : 0;
    const prevUnclaimed = typeof chosen.unclaimedOfflineSeconds === 'number' ? Math.max(0, chosen.unclaimedOfflineSeconds) : 0;
    this.unclaimedOfflineSeconds = Math.min(12 * 3600, prevUnclaimed + (coldOfflineSec >= 5 ? coldOfflineSec : 0));
    this.lastLiveHeartbeatAtMs = nowLoadMs;
    return true;
  },

  buildFreshRealm(realm) {
    return {
      realmKey: `${realm}:standard`,
      realm,
      runes: {
        rune_06_ith: 2, rune_07_tal: 4, rune_08_ral: 3, rune_09_ort: 4,
        rune_10_thul: 3, rune_11_amn: 3, rune_12_sol: 2, rune_15_hel: 3,
        rune_23_mal: 1, rune_24_ist: 1, rune_30_ber: 1, rune_31_jah: 1, rune_32_cham: 1, rune_33_zod: 1
      },
      jewels: { jwl_rainbow_facet: 2, jwl_ruby_fervor: 2, jwl_scintillating: 2, jwl_primal_pack: 1 },
      materials: { gold: 185000, arcane_dust: 48, blacksmith_shard: 18, worldstone_shard: 4, eternal_ember: 2 },
      grailUniques: ['uniq_oculus', 'uniq_vipermagi'],
      grailSets: [],
      grailRunewords: ['rw_infinity'],
      grailRunes: ['rune_07_tal', 'rune_09_ort', 'rune_10_thul', 'rune_11_amn', 'rune_15_hel', 'rune_30_ber'],
      atlasPoints: 3,
      atlasRanks: { at_tz_surge: 1, at_rune_echo: 0, at_worldstone: 1, at_pack_size: 0 }
    };
  },

  generate15LayerDag(seed, diffId = 'hell') {
    const diff = DIFFICULTY_TIERS[diffId] || DIFFICULTY_TIERS.hell;
    let s = (seed >>> 0) || 20261209;
    const nextRand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    const actData = [
      { act: 1, zones: ['冰冷之原', '遗忘高塔第五层', '地下墓穴暗厅'], boss: '痛苦女王·安达利尔' },
      { act: 2, zones: ['古代通道', '神秘避难所星轨', '塔·拉夏古墓'], boss: '痛苦之王·督瑞尔' },
      { act: 3, zones: ['库拉斯特下层', '崔凡克议会厅', '憎恨囚牢二层'], boss: '憎恨之王·墨菲斯托' },
      { act: 4, zones: ['绝望平原', '火焰之河熔炉', '混沌圣殿'], boss: '深渊之主·恐惧魔君' },
      { act: 5, zones: ['水晶通道冰窟', '尼拉塞克神殿', '世界之石要塞'], boss: '毁灭之王·巴尔' }
    ];
    const affixes = diffId === 'normal'
      ? ['特别快速', '火焰强化', '冰冷强化', '法力燃烧', '皮肤硬化', '额外强壮']
      : ['狂热灵气', '闪电强化', '特别快速', '诅咒(伤害加深)', '多重射击', '信念审判'];
    const layers = [[{
      nodeId: 'd0_camp', depth: 0, lane: 0, act: 1, type: 'camp',
      name: `罗格先祖营地 · ${diff.name} (D0)`, lvl: Math.max(1, diff.lvlBase),
      mod: `${diff.fullLabel}安全整备区（抗性惩罚 ${diff.resPenalty === 0 ? '0%' : `-${diff.resPenalty}%`}）· 可在顶部自由切换已解锁难度`,
      nextNodeIds: [], cleared: true
    }]];

    for (let d = 1; d <= 15; d++) {
      const info = actData[Math.min(4, Math.ceil(d / 3) - 1)];
      const isBoss = (d === 3 || d === 6 || d === 9 || d === 12 || d === 15);
      const hasWp = (d === 2 || d === 5 || d === 8 || d === 11 || d === 14);
      const cnt = isBoss ? 1 : 2;
      const row = [];
      for (let l = 0; l < cnt; l++) {
        let type = 'tz';
        if (isBoss) type = 'boss';
        else if (hasWp && l === 0) type = 'waypoint';
        else {
          const r = nextRand();
          type = r < 0.35 ? 'rune' : r < 0.65 ? 'relic' : 'elite';
        }
        const i1 = Math.floor(nextRand() * affixes.length);
        const a1 = affixes[i1];
        const a2 = affixes[(i1 + 1 + Math.floor(nextRand() * (affixes.length - 1))) % affixes.length];
        const lvl = Math.min(96, Math.round(diff.lvlBase + d * diff.lvlStep));
        const name = type === 'boss' ? `D${d} 魔神殿 · ${info.boss}`
          : type === 'waypoint' ? `D${d} 古路点 · ${info.zones[0]}`
          : type === 'relic' ? `D${d} 赫拉迪姆神殿 · ${info.zones[l % 3]}`
          : type === 'rune' ? `D${d} 符文深渊 · ${info.zones[l % 3]}`
          : `D${d} 精英裂隙 · ${info.zones[l % 3]}`;
        const mod = type === 'boss' ? `第${info.act}幕守关魔神 · 击败解锁 100% 完美撤离并必掉永恒余烬`
          : type === 'waypoint' ? `庇护所路点锚点 · 可在此 100% 零损耗将全部脏包与保险匣入库`
          : type === 'relic' ? `踏入即获本局神殿赐福 (+20% FCR / 符文权重×1.8 / +65% MF)`
          : type === 'rune' ? `词缀：${a1}+${a2} · 符文掉落率翻倍`
          : `词缀：${a1}+${a2} · 高阶暗金与特绿产出提升`;
        row.push({ nodeId: `d${d}_L${l}`, depth: d, lane: l, act: info.act, type, name, lvl, mod, nextNodeIds: [], cleared: false });
      }
      layers.push(row);
    }
    for (let d = 0; d < 15; d++) {
      for (const curr of layers[d]) {
        curr.nextNodeIds = layers[d + 1].map(n => n.nodeId);
      }
    }
    return layers.flat();
  },

  registerLedgerItem(item, realmKey, ownerScope) {
    item.realmKey = realmKey;
    item.ownerScope = ownerScope;
    this.itemsLedger[item.uid] = item;
    return item;
  },

  seedFreshMultiSlotChronicle() {
    // v44 纯净首屏架构：初始不预塞任何高等级演示角色，交由玩家在篝火大厅自主选择「Lv.1 纯净零遗产开荒」或「Lv.88 终局沙盒速测号」
    this.v44CleanRosterMigrated = true;
    this.realms = {};
    this.itemsLedger = {};
    this.slots = [];
    this.activeSlotId = '';
    Game.equipped = { weapon: null, helm: null, armor: null, shield: null, alt_weapon: null, alt_shield: null, amulet: null, belt_eq: null, gloves: null, boots: null, ring: null, ring_2: null, merc_weapon: null, merc_helm: null, merc_armor: null };
    Game.bag = [];
    Game.stash = [];
  },

  ensureSandboxArmorySeeded(realm = 'softcore') {
    const rKey = `${realm}:standard`;
    if (!this.realms[rKey]) this.realms[rKey] = this.buildFreshRealm(realm);
    const realmObj = this.realms[rKey];
    if (realmObj.sandboxArmorySeeded) return;
    realmObj.sandboxArmorySeeded = true;

    // 为终局沙盒域补齐常用符文之语测试符文（隐秘/精神/眼光/橡树之心/战争召唤/悔恨/刚毅/谜团/无限）
    for (const [rk, addCnt] of [
      ['rune_01_el', 2], ['rune_02_eld', 2], ['rune_03_tir', 3], ['rune_04_nef', 3], ['rune_05_eth', 3], ['rune_06_ith', 3],
      ['rune_07_tal', 5], ['rune_08_ral', 4], ['rune_09_ort', 4], ['rune_10_thul', 4],
      ['rune_11_amn', 4], ['rune_12_sol', 3], ['rune_13_shael', 3], ['rune_14_dol', 2],
      ['rune_15_hel', 4], ['rune_16_io', 2], ['rune_17_lum', 2], ['rune_18_ko', 3], ['rune_19_fal', 2], ['rune_20_lem', 2],
      ['rune_21_pul', 3], ['rune_22_um', 2], ['rune_23_mal', 2], ['rune_24_ist', 2], ['rune_25_gul', 2],
      ['rune_26_vex', 2], ['rune_27_ohm', 2], ['rune_28_lo', 2], ['rune_29_sur', 1],
      ['rune_30_ber', 2], ['rune_31_jah', 2], ['rune_32_cham', 1], ['rune_33_zod', 1]
    ] as [string, number][]) {
      realmObj.runes[rk] = Math.max(realmObj.runes[rk] || 0, addCnt);
    }

    const safeUniq = (uId, ided = true) =>
      (typeof UNIQUES !== 'undefined' && UNIQUES.some(u => u.id === uId)) ? createItemFromUnique(uId, ided) : null;

    const sandboxItems = [
      // 核心暗金军械与饰品（含高阶暗金样本与无形底材样本，供直接测试工坊全流程）
      safeUniq('uniq_shako', true),
      safeUniq('uniq_griffon', true),
      safeUniq('uniq_maras', true),
      safeUniq('uniq_soj', true),
      safeUniq('uniq_bk_ring', true),
      safeUniq('uniq_royal_grandeur', true),
      safeUniq('uniq_arachnid', true),
      safeUniq('uniq_deaths_fathom', true),
      safeUniq('uniq_deaths_web', true),
      safeUniq('uniq_windforce', true),
      safeUniq('uniq_hoz', true),
      safeUniq('uniq_bartuc', true),
      safeUniq('uniq_jalal', true),
      safeUniq('uniq_coa', true),
      safeUniq('uniq_guillaume', true),
      safeUniq('uniq_magefist', true),
      safeUniq('uniq_laying_of_hands', true),
      safeUniq('uniq_dracul', true),
      safeUniq('uniq_wartraveler', true),
      safeUniq('uniq_gorerider', true),
      safeUniq('uniq_sandstorm', true),
      // 经典符文之语与方块打孔测试底材
      createSocketedBase('monarch', 4, 'normal', false),
      createSocketedBase('flail', 4, 'normal', false),
      createSocketedBase('phase_blade', 5, 'superior', false),
      createSocketedBase('archon_plate', 3, 'superior', false),
      createSocketedBase('giant_thresher', 4, 'normal', true),
      createSocketedBase('grand_matron_bow', 4, 'superior', false),
      createSocketedBase('giant_thresher', 0, 'normal', true),
      createSocketedBase('archon_plate', 0, 'normal', false),
      // 1 件同部位亮金头环供直接体验工坊 FP 潜能洗练
      createRareItem('diadem', 88, true, 4),
      // 八大修会全套 33 件职业绿装
      ...SET_ITEMS.map(si => createItemFromSet(si.id, true))
    ].filter(Boolean);

    for (const item of sandboxItems) {
      this.registerLedgerItem(item, rKey, `shared:${rKey}:stash`);
      if (item.quality === 'unique' && item.uniqueId && !realmObj.grailUniques.includes(item.uniqueId)) {
        realmObj.grailUniques.push(item.uniqueId);
      }
      if (item.quality === 'set' && item.setItemId && !realmObj.grailSets.includes(item.setItemId)) {
        realmObj.grailSets.push(item.setItemId);
      }
    }
  },

  normalizeLegacySlotNames() {
    const legacyRename = {
      '伊森德拉': '奥尔德林',
      '拉斯玛构装师': '莫尔德',
      '布尔凯索苦修者': '科力克',
      '撒卡兰姆圣骑': '乔汉娜',
      '娜塔亚影武者': '娜塔亚',
      '卡夏游侠神射': '弗拉维',
      '斯科沃斯兽王·阿尔德': '阿尔德'
    };
    for (const sl of (this.slots || [])) {
      if (legacyRename[sl.heroName]) sl.heroName = legacyRename[sl.heroName];
    }
  },

  getActiveSlot() {
    this.normalizeLegacySlotNames();
    if (!this.hasActiveCharacter()) {
      return this._buildStandbyPreviewSlot();
    }
    return this.slots.find(s => s.slotId === this.activeSlotId) || this.slots[0];
  },

  buildPureZeroLegacyRealm(realm, seasonId = 'pioneer_s1') {
    return {
      realmKey: `${realm}:${seasonId}`,
      realm,
      runes: {},
      jewels: {},
      materials: { gold: 0, arcane_dust: 0, blacksmith_shard: 0, worldstone_shard: 0, eternal_ember: 0 },
      grailUniques: [],
      grailSets: [],
      grailRunewords: [],
      grailRunes: [],
      reserveCharms: [],
      atlasPoints: 0,
      atlasRanks: { at_tz_surge: 0, at_rune_echo: 0, at_worldstone: 0, at_pack_size: 0 },
      pandemonium: {
        keys: { terror: 0, hate: 0, destruction: 0 },
        organs: { horn: 0, eye: 0, brain: 0 },
        openedMiniPortals: [],
        worldEventPct: 0,
        ubersSlain: 0,
        dcloneSlain: 0,
        despairSigils: 0,
        pinnacleSlain: 0
      }
    };
  },

  getActiveRealmObj() {
    const sl = this.getActiveSlot();
    const sId = sl.seasonId || 'standard';
    const key = `${sl.realm}:${sId}`;
    if (!this.realms[key]) {
      this.realms[key] = sId.startsWith('pioneer')
        ? this.buildPureZeroLegacyRealm(sl.realm, sId)
        : this.buildFreshRealm(sl.realm);
    }
    return this.realms[key];
  },

  activeTerrorAct: 1,
  lastTzRotateTick: 0,
  armedDeleteSlotId: null,
  armedDeleteTimer: null,

  HELL_TORMENT_OATHS: [
    { tier: 0, id: 'wt0', short: '标准地狱', badge: '🔥 誓约:标准', pillCls: 'bg-stone-900 hover:bg-stone-800 border-stone-600/70 text-stone-200', hpMult: 1.0, dmgMult: 1.0, resStrip: 0, leechMult: 0.45, affixCount: 3, speedBonus: 1.0, regenPctPerSec: 0, miBonusMult: 1.0, wsBonusMult: 1.0, xpBonusMult: 1.0, tzCap: 96, doubleElite: false, desc: '标准地狱终局基准：3词缀精锐 · -100%全抗惩罚 · 吸血效能45% · 恐怖地带上限Lv.96' },
    { tier: 1, id: 'wt1', short: '苦痛I', badge: '🔥 誓约:苦痛I', pillCls: 'bg-orange-950/85 hover:bg-orange-900 border-orange-500/75 text-orange-200', hpMult: 1.45, dmgMult: 1.15, resStrip: 15, leechMult: 0.38, affixCount: 3, speedBonus: 1.08, regenPctPerSec: 1.2, miBonusMult: 1.25, wsBonusMult: 1.25, xpBonusMult: 1.20, tzCap: 97, doubleElite: false, desc: '额外-15%抗性剥离 · 怪物攻速+8%与1.2%/s自愈(撕裂/剧毒可断疗) · 特绿MI率×1.25 · 经验×1.20 · TZ上限Lv.97' },
    { tier: 2, id: 'wt2', short: '苦痛II', badge: '🔥 誓约:苦痛II', pillCls: 'bg-red-950/85 hover:bg-red-900 border-red-500/75 text-red-200', hpMult: 2.05, dmgMult: 1.30, resStrip: 30, leechMult: 0.32, affixCount: 4, speedBonus: 1.14, regenPctPerSec: 2.0, miBonusMult: 1.50, wsBonusMult: 1.50, xpBonusMult: 1.40, tzCap: 98, doubleElite: false, desc: '★四词缀高危精锐 · 额外-30%抗性剥离 · 吸血32% · 2.0%/s自愈 · 特绿MI率×1.50 · 经验×1.40 · TZ上限Lv.98' },
    { tier: 3, id: 'wt3', short: '绝望III', badge: '☠ 誓约:绝望III', pillCls: 'bg-fuchsia-950/90 hover:bg-fuchsia-900 border-fuchsia-400/80 text-fuchsia-200', hpMult: 2.85, dmgMult: 1.48, resStrip: 45, leechMult: 0.26, affixCount: 4, speedBonus: 1.20, regenPctPerSec: 2.8, miBonusMult: 1.85, wsBonusMult: 2.00, xpBonusMult: 1.65, tzCap: 99, doubleElite: true, desc: '★四词缀双精英护卫 · 额外-45%抗性剥离(硬核考验抗性溢出!) · 吸血26% · 2.8%/s自愈 · 特绿MI率×1.85 · 经验×1.65 · TZ上限Lv.99' }
  ],

  getActiveHellTormentSpec(slotArg = null) {
    const s = slotArg || this.getActiveSlot();
    if (!s || (s.difficulty || 'normal') !== 'hell') return this.HELL_TORMENT_OATHS[0];
    const t = Math.max(0, Math.min(3, Number(s.hellTormentTier || 0)));
    return this.HELL_TORMENT_OATHS[t] || this.HELL_TORMENT_OATHS[0];
  },

  cycleHellTormentTier() {
    const sl = this.getActiveSlot();
    if (!sl) return;
    if ((sl.difficulty || 'normal') !== 'hell') {
      showToast('🔒【地狱深渊誓约】仅在晋升至【地狱难度】后方可缔结！', 'warn');
      return;
    }
    const nextTier = ((Number(sl.hellTormentTier || 0)) + 1) % this.HELL_TORMENT_OATHS.length;
    sl.hellTormentTier = nextTier;
    const spec = this.HELL_TORMENT_OATHS[nextTier];
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    pushLog(`🔥【地狱深渊誓约切换】已缔结【${spec.short}】(${spec.desc})！`, 'q-corrupt font-bold');
    showToast(`${spec.badge}：${spec.desc}`, nextTier >= 2 ? 'gold' : 'info');
    renderAll();
  },

  isTerrorZoneUnlockedForSlot(slotArg = null) {
    const s = slotArg || this.getActiveSlot();
    if (!s) return false;
    const diffId = s.difficulty || 'normal';
    const isPure = (s.seasonId || 'standard').startsWith('pioneer') || s.startMode === 'pure_zero_legacy_lv1' || s.startMode === 'lv1_pioneer';
    return Boolean((s.clearedDifficulties || []).includes(diffId) || (!isPure && diffId === 'hell' && (s.level || 85) >= 85));
  },

  resolveSlotEffectiveNodeLevel(slotArg = null) {
    const s = slotArg || this.getActiveSlot();
    if (!s) return { baseLvl: 1, effMlvl: 1, isTz: false, tzUnlocked: false, act: 1, depth: 0 };
    const diffSpec = ensureSlotDifficultyFields(s);
    const hellOath = this.getActiveHellTormentSpec(s);
    const wpInfo = ensureSlotWaypointFields(s);
    let node = null;
    if (wpInfo.mode === 'waypoint') {
      node = this.buildVirtualWaypointNode(s);
    } else if (Array.isArray(s.dagNodes) && s.dagNodes.length > 0) {
      node = s.dagNodes.find(n => n.nodeId === s.currentNodeId) || s.dagNodes[0];
    }
    const act = (node && node.act) || 1;
    const depth = (node && node.depth) || 0;
    const baseLvl = (node && node.lvl) || Math.max(1, Math.round(diffSpec.lvlBase + Math.max(1, depth) * diffSpec.lvlStep));
    const tzUnlocked = this.isTerrorZoneUnlockedForSlot(s);
    const isTz = Boolean(tzUnlocked && depth > 0 && (act === this.activeTerrorAct || (node && (node.type === 'tz' || node.type === 'relic'))));
    const tzCap = diffSpec.id === 'hell' ? (hellOath.tzCap || 96) : (diffSpec.id === 'nightmare' ? 74 : 45);
    const effMlvl = isTz ? Math.min(tzCap, Math.max(baseLvl, (s.level || 1) + 2)) : baseLvl;
    return { baseLvl, effMlvl, isTz, tzUnlocked, act, depth };
  },

  cyclePlayersDifficulty() {
    const order = [1, 3, 5, 8];
    const nextPp = order[(order.indexOf(Game.playersCount || 1) + 1) % order.length];
    Game.playersCount = nextPp;
    const sl = this.getActiveSlot();
    if (sl) sl.playersCount = nextPp;
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    const hpMult = (1 + (nextPp - 1) * 0.5).toFixed(1);
    showToast(`已切换为【/players ${nextPp} (${nextPp}PP)】难度模拟：怪物生命×${hpMult} · 经验与金币×${hpMult} · NoDrop空掉率大幅衰减！`, 'gold');
    renderAll();
  },

  rotateTerrorZoneAct(manual = true) {
    if (manual && !this.isTerrorZoneUnlockedForSlot()) {
      showToast('🔒 需先击败当前难度 D15【毁灭之王·巴尔】通关本难度后，方可解锁恐怖地带动态追级！', 'warn');
      return;
    }
    this.activeTerrorAct = (this.activeTerrorAct % 5) + 1;
    this.lastTzRotateTick = Game.combat ? Game.combat.tick : 0;
    const actNames = { 1: '第一幕·修女埋骨地', 2: '第二幕·鲁高因古墓', 3: '第三幕·库拉斯特神庙', 4: '第四幕·混沌避难所', 5: '第五幕·世界之石要塞' };
    spawnWaveForCurrentNode();
    if (manual) {
      pushLog(`⚡【恐怖地带能量异动】紫金裂隙已轮换笼罩【${actNames[this.activeTerrorAct]}】（第${this.activeTerrorAct}幕节点等级动态追平 角色Lv+2，经验+45%，破免板与宝珠爆率倍增）！`, 'text-purple-300 font-bold');
      showToast(`⚡ 恐怖地带已轮换至：${actNames[this.activeTerrorAct]}`, 'gold');
    }
    renderAll();
  },

  handleSafeDeleteSlotClick(targetSlotId, afterUiRefresh) {
    if (!targetSlotId || targetSlotId === '__standby_preview__') return;
    if (this.armedDeleteSlotId !== targetSlotId) {
      this.armedDeleteSlotId = targetSlotId;
      if (this.armedDeleteTimer) clearTimeout(this.armedDeleteTimer);
      this.armedDeleteTimer = setTimeout(() => {
        this.armedDeleteSlotId = null;
        this.renderExpeditionAndSlotsUI();
        if (afterUiRefresh) afterUiRefresh();
        renderAll();
      }, 4500);
      this.renderExpeditionAndSlotsUI();
      if (afterUiRefresh) afterUiRefresh();
      renderAll();
      showToast('再次点击【确认删号?】将永久移除该角色（已穿戴装备、保险匣与 10×4 护身符将自动归还同域公共仓库/备用匣）', 'warn');
      return;
    }
    this.armedDeleteSlotId = null;
    if (this.armedDeleteTimer) clearTimeout(this.armedDeleteTimer);
    this.captureLiveGameIntoActiveSlot();
    const target = this.slots.find(s => s.slotId === targetSlotId);
    if (!target) return;
    const rKey = `${target.realm}:${target.seasonId || 'standard'}`;
    const wasPure = (target.seasonId || 'standard').startsWith('pioneer');
    if (!this.realms[rKey]) {
      this.realms[rKey] = wasPure ? this.buildPureZeroLegacyRealm(target.realm, target.seasonId || 'pioneer_s1') : this.buildFreshRealm(target.realm);
    }
    const targetRealmObj = this.realms[rKey];
    const tNode = (target.dagNodes || []).find(n => n.nodeId === target.currentNodeId);
    const atSafeZone = !target.isFallenHardcore && (!tNode || tNode.depth === 0 || tNode.type === 'camp' || tNode.type === 'waypoint' || tNode.cleared);

    // 1. 将该角色穿戴装备、2格保险匣、以及安全区/高价值随身物品归还同域公共大箱子
    let returnedItemsCnt = 0;
    for (const [uidKey, rec] of Object.entries<ItemEntity>(this.itemsLedger)) {
      if (rec.ownerScope.startsWith(`char:${targetSlotId}:equipped:`) || rec.ownerScope === `char:${targetSlotId}:lockbox`) {
        rec._inLockbox = false;
        rec.ownerScope = `shared:${rKey}:stash`;
        returnedItemsCnt += 1;
      } else if (rec.ownerScope === `char:${targetSlotId}:dirty_bag`) {
        const isValuable = Boolean(rec.locked || rec.activeRunewordId || rec.quality === 'unique' || rec.quality === 'set' || rec.quality === 'crafted');
        if (atSafeZone || isValuable) {
          rec._inLockbox = false;
          rec.ownerScope = `shared:${rKey}:stash`;
          returnedItemsCnt += 1;
        } else {
          delete this.itemsLedger[uidKey];
        }
      } else if (rec.ownerScope.startsWith(`char:${targetSlotId}:`)) {
        delete this.itemsLedger[uidKey];
      }
    }

    // 2. 将该角色 10×4 矩阵中装备的全部护身符（火炬/毁灭/破免板/基德/技能大板）无损归还同域共享备用护身符匣！
    let returnedCharmsCnt = 0;
    if (!Array.isArray(targetRealmObj.reserveCharms)) targetRealmObj.reserveCharms = [];
    const existingCharmUids = new Set(targetRealmObj.reserveCharms.map(c => c && c.uid).filter(Boolean));
    const placedList = (target.charmState && Array.isArray(target.charmState.placedCharms)) ? target.charmState.placedCharms : [];
    for (const entry of placedList) {
      if (entry && entry.charm && entry.charm.uid && !existingCharmUids.has(entry.charm.uid)) {
        targetRealmObj.reserveCharms.unshift(JSON.parse(JSON.stringify(entry.charm)));
        existingCharmUids.add(entry.charm.uid);
        returnedCharmsCnt += 1;
      }
    }

    // 3. 移除槽位：若已删空全部角色则回到 0 角色篝火大厅待命，绝不强行塞入默认角色
    this.slots = this.slots.filter(s => s.slotId !== targetSlotId);
    const nowEmpty = this.slots.length === 0;
    if (nowEmpty) {
      this.activeSlotId = '';
      this.loadSlotIntoLiveGame('', true);
    } else if (this.activeSlotId === targetSlotId) {
      this.activeSlotId = this.slots[0].slotId;
      this.loadSlotIntoLiveGame(this.activeSlotId, true);
    } else {
      this.loadSlotIntoLiveGame(this.activeSlotId, true);
    }
    this.flushToIdb(true);
    showToast(
      `角色【${target.heroName}】已归隐删除（${returnedItemsCnt} 件装备与 ${returnedCharmsCnt} 枚护身符已归还 ${rKey} 公共仓库）${nowEmpty ? '，请在篝火大厅创建新先驱！' : ''}`,
      'info'
    );
    this.renderExpeditionAndSlotsUI();
    if (afterUiRefresh) afterUiRefresh();
    renderAll();
    if (nowEmpty) {
      getUiHooks().hideModalById('archiveManagerModal');
      getUiHooks().openCampfireHall();
    }
  },

  isCurrentSlotFallen() {
    const sl = this.getActiveSlot();
    return Boolean(sl && sl.isFallenHardcore);
  },

  captureLiveGameIntoActiveSlot() {
    if (!(this.initialized || (Array.isArray(this.slots) && this.slots.length > 0)) || !this.hasActiveCharacter()) return;
    const sl = this.getActiveSlot();
    if (!sl || sl.isStandbyPreview) return;
    const rKey = `${sl.realm}:${sl.seasonId || 'standard'}`;
    const realmObj = this.getActiveRealmObj();

    sl.playersCount = Game.playersCount || 1;
    sl.activeWeaponSet = Game.activeWeaponSet || 1;
    if (Boolean(AutoCruiseCore)) {
      sl.cruiseMode = AutoCruiseCore.cruiseMode || 'pause_on_choice';
      sl.autoPathfindEnabled = AutoCruiseCore.autoPathfindEnabled !== false;
    }
    sl.sunderEnabled = Game.sunderEnabled;
    sl.mercType = Game.mercType;
    sl.mercAura = Game.mercAura;
    realmObj.lootFilter = { ...Game.filter };
    realmObj.jewels = { ...(Game.drawer.jewels || {}) };
    realmObj.customJewels = JSON.parse(JSON.stringify(Game.drawer.customJewels || []));
    sl.gambits = (Game.gambits || []).map((g: any) => ({ ...g, lastTick: -99 }));
    if (typeof Stage6Runtime !== 'undefined') {
      sl.charmState = {
        carriesCubeInBag: Boolean(Stage6Runtime.carriesCubeInBag),
        placedCharms: JSON.parse(JSON.stringify(Stage6Runtime.placedCharms || []))
      };
      realmObj.reserveCharms = JSON.parse(JSON.stringify(Stage6Runtime.reserveCharms || []));
    }
    realmObj.runes = { ...Game.drawer.runes };
    realmObj.materials = { ...Game.drawer.materials };
    realmObj.grailUniques = Array.from(Game.grail.uniques);
    realmObj.grailSets = Array.from(Game.grail.sets || []);
    realmObj.grailRunewords = Array.from(Game.grail.runewords);
    realmObj.grailRunes = Array.from(Game.grail.runes);
    realmObj.atlasPoints = Game.atlasPoints;
    realmObj.atlasRanks = { ...Game.atlasRanks };
    if (typeof Stage7Runtime !== 'undefined') {
      realmObj.pandemonium = {
        keys: { ...Stage7Runtime.keys },
        organs: { ...Stage7Runtime.organs },
        essences: { ...(Stage7Runtime.essences || { twisted: 0, charged: 0, burning: 0, festering: 0 }) },
        absolutionTokens: Stage7Runtime.absolutionTokens || 0,
        cowsCleared: Stage7Runtime.cowsCleared || 0,
        openedMiniPortals: [...Stage7Runtime.openedMiniPortals],
        worldEventPct: Stage7Runtime.worldEventPct,
        ubersSlain: Stage7Runtime.ubersSlain,
        dcloneSlain: Stage7Runtime.dcloneSlain,
        despairSigils: Stage7Runtime.despairSigils || 0,
        pinnacleSlain: Stage7Runtime.pinnacleSlain || 0
      };
    }

    // 清理当前角色与当前共享箱旧归属快照并以唯一 UID 原子覆写 ownerScope
    const liveUids = new Set();
    for (const [part, it] of Object.entries(Game.equipped)) {
      if (it) {
        this.registerLedgerItem(it, rKey, `char:${sl.slotId}:equipped:${part}`);
        liveUids.add(it.uid);
      }
    }
    realmObj.invPrefs = {
      invSortMode: Game.invSortMode || 'slot_category',
      autoSortOnDeposit: Game.autoSortOnDeposit !== false,
      invGroupHeaders: Game.invGroupHeaders !== false,
      autoIdentifyEnabled: typeof AutoCruiseCore === 'undefined' ? true : AutoCruiseCore.autoIdentifyEnabled !== false,
    };
    Game.bag.forEach((it: any, idx: number) => {
      it._sortOrder = idx;
      const sub = it._inLockbox ? 'lockbox' : 'dirty_bag';
      this.registerLedgerItem(it, rKey, `char:${sl.slotId}:${sub}`);
      liveUids.add(it.uid);
    });
    Game.stash.forEach((it: any, idx: number) => {
      it._sortOrder = idx;
      this.registerLedgerItem(it, rKey, `shared:${rKey}:stash`);
      liveUids.add(it.uid);
    });
    for (const [uidKey, rec] of Object.entries<ItemEntity>(this.itemsLedger)) {
      const belongsToSlot = rec.ownerScope.startsWith(`char:${sl.slotId}:`);
      const belongsToShared = rec.ownerScope === `shared:${rKey}:stash`;
      if ((belongsToSlot || belongsToShared) && !liveUids.has(uidKey)) {
        delete this.itemsLedger[uidKey];
      }
    }
  },

  scrubTransientCombatAndStageState(nextNodeId = 'd0_camp') {
    this.arcaneHeat = 0;
    const c = Game.combat;
    if (c) {
      c.stormShieldTicks = 0;
      c.hurricaneArmorTicks = 0;
      c.consecrationTicks = 0;
      c.dualAoeTacticalCd = 0;
      c.staticFieldCd = 0;
      c.necroMiasmaCd = 0;
      c.arcanistVentCd = 0;
      c.consecrationCd = 0;
      c.sentryDeployCd = 0;
      c.arrowRainCd = 0;
      c.lastCurseLrTick = -99;
      c.dualAoeZoneTicks = 0;
      c.dualAoeZoneDmg = 0;
      c.timeDilationTicks = 0;
      c.gravityWardTicks = 0;
      c.inquisitorSealTicks = 0;
      c.oskillStateV2 = null;
      c.oskillBoSnapshot = null;
      c.oskillBlinkDangerLockUntil = 0;
      c.oskillGrizzlyAlive = false;
      c.oskillActionReadyAt = 0;
      c.manualOskillRequested = false;
      c.arrowRainTicks = 0;
      c.shadowFadeTicks = 0;
      c.battleCryBuffTicks = 0;
      c.holyShieldBuffTicks = 0;
      c.feralRageTicks = 0;
      c.heroChillTicks = 0;
      c.heroCleanseWardTicks = 0;
      c.mercCleanseWardTicks = 0;
      c._lastHeroCurseApplyTick = -999;
      c._lastMercCurseApplyTick = -999;
      c._lastHeroFhrTick = -99;
      c._lastBlockNovaTick = -99;
      c.lastManualCastTick = -999;
      c.lastManualInterruptTick = -999;
      c.lastCurseLrTick = -999;
      c.queuedManualSkill = null;
      c.dualAoeTacticalCd = 0;
      c.dualAoeZoneTicks = 0;
      c.staticFieldCd = 0;
      c.necroMiasmaCd = 0;
      c.arcanistVentCd = 0;
      c.consecrationCd = 0;
      c.arrowRainCd = 0;
      c.packStampedeCd = 0;
      c.sentryDeployCd = 0;
      c.innerSightTicks = 0;
      c.fadeBuffTicks = 0;
      c.battleCryTicks = 0;
      c.arcaneHeat = 0;
      c.penitentRage = 0;
      c.chillingArmorTicks = 0;
      c.mercChillingArmorTicks = 0;
      c.heroActionFramesLeft = 0;
      c.mercActionFramesLeft = 0;
      c.enemies = [];
      c.heroCurses = { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 };
      c.heroDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 0, burnDmg: 0 };
      c.mercCurses = { amplify: 0, decrepify: 0, lower_resist: 0 };
      c.mercDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 0, burnDmg: 0 };
      if (typeof Stage7Runtime !== 'undefined') {
        Stage7Runtime.heroAmplifyTicks = 0;
        Stage7Runtime.arcaneWardTicks = 0;
      }
      if (c.hero) {
        c.hero.state = 'idle';
        c.hero.fired = false;
        c.hero.elapsed = 0;
        c.hero.isBasicFallback = false;
        c.hero.absorbShield = 0;
        c.hero.boneArmor = 0;
        c.hero.fhrLeft = 0;
      }
      if (c.merc) {
        c.merc.fhrLeft = 0;
      }
    }
    Game.wsSelectedHostUid = null;
    Game.selectedItemUid = null;
    if (typeof StageBridge !== 'undefined') {
      StageBridge.pops = [];
      StageBridge.lootBeams = [];
      StageBridge.burstFx = [];
      StageBridge.burstFxList = [];
      StageBridge.hitStopFrames = 0;
      StageBridge.enemyProjectiles = [];
      StageBridge.smoothHeroX = undefined;
      StageBridge.smoothMercX = undefined;
    }
    if (Boolean(AutoCruiseCore)) {
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      AutoCruiseCore.lastTrackedNodeId = nextNodeId || 'd0_camp';
      AutoCruiseCore.pauseBannerMsg = '';
      AutoCruiseCore.syncCruiseButtonUI();
    }
  },

  loadSlotIntoLiveGame(targetSlotId, skipCapture = false) {
    if (!skipCapture) this.captureLiveGameIntoActiveSlot();
    // 蓝链记录不入存档，重载或切换角色时不能沿用旧会话的制作输入。
    GheedGambleRuntime.lastBlueAmuletIlvl = null;
    if (!this.hasActiveCharacter()) {
      this.activeSlotId = '';
      this.scrubTransientCombatAndStageState('d0_camp');
      Game.paused = true;
      getUiHooks().syncPauseButtonUI(true, true);
      Game.sunderEnabled = false;
      Game.equipped = { weapon: null, helm: null, armor: null, shield: null, alt_weapon: null, alt_shield: null, amulet: null, belt_eq: null, gloves: null, boots: null, ring: null, ring_2: null, merc_weapon: null, merc_helm: null, merc_armor: null };
      Game.bag = [];
      Game.stash = [];
      Game.drawer.runes = {};
      Game.drawer.jewels = {};
      Game.drawer.customJewels = [];
      Game.drawer.materials = { gold: 0, arcane_dust: 0, blacksmith_shard: 0, worldstone_shard: 0, eternal_ember: 0 };
      Game.grail.uniques = new Set();
      Game.grail.sets = new Set();
      Game.grail.runewords = new Set();
      Game.grail.runes = new Set();
      if (typeof Stage6Runtime !== 'undefined') {
        Stage6Runtime.carriesCubeInBag = true;
        Stage6Runtime.placedCharms = [];
        Stage6Runtime.reserveCharms = [];
      }
      this.corpsesOnStage = 0;
      this.orbitingHammers = 0;
      this.martialCharges = 0;
      this.trapOverloadCharges = 0;
      this.activeSentries = 0;
      this.syncDagToLegacyMapNodes();
      const st0 = getHeroAggregatedStats();
      const mSt0 = getMercAggregatedStats();
      Game.combat.hero.maxHp = st0.maxHp;
      Game.combat.hero.hp = st0.maxHp;
      Game.combat.hero.maxMana = st0.maxMana;
      Game.combat.hero.mana = st0.maxMana;
      Game.combat.merc.maxHp = mSt0.maxHp;
      Game.combat.merc.hp = mSt0.maxHp;
      Game.combat.merc.reviveTicks = 0;
      Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
      Game.combat.enemies = [];
      renderAll();
      return;
    }
    const sl = this.slots.find(s => s.slotId === targetSlotId) || this.slots[0];
    syncSlotCharBuildV2(sl);
    this.activeSlotId = sl.slotId;
    this.scrubTransientCombatAndStageState(sl.currentNodeId || 'd0_camp');
    Game.paused = Boolean(sl.isFallenHardcore);
    getUiHooks().syncPauseButtonUI(Game.paused, false);
    const rKey = `${sl.realm}:${sl.seasonId || 'standard'}`;
    const realmObj = this.getActiveRealmObj();

    Game.sunderEnabled = sl.sunderEnabled;
    if (!sl.mercType) {
      // 按专精流派智能匹配最契合的异构随从（打破全员绑定米山的单调感！）
      sl.mercType = (sl.primaryMastery === 'necrotic_artifice' || sl.primaryMastery === 'primal_druid') ? 'act3_ironwolf'
        : (sl.primaryMastery === 'valkyrie_ranger') ? 'act5_barbarian'
        : (sl.primaryMastery === 'zealot_penitent' || sl.primaryMastery === 'shadow_assassin') ? 'act1_rogue'
        : 'act2_desert';
      // 若切换为非长柄随从但默认槽里塞了长柄，自动转存公共箱避免穿戴违和
      for (const it of Object.values<ItemEntity>(this.itemsLedger)) {
        if (it.ownerScope === `char:${sl.slotId}:equipped:merc_weapon`) {
          const allowed = MERC_ARCHETYPES[sl.mercType].allowedWeaponSubs;
          if (!allowed.includes(BASES[it.baseId]?.subType)) {
            it.ownerScope = `shared:${sl.realm}:${sl.seasonId || 'standard'}:stash`;
          }
        }
      }
    }
    ensureSlotDifficultyFields(sl);
    if (typeof realmObj.materials.gold !== 'number') {
      realmObj.materials.gold = (sl.seasonId || 'standard').startsWith('pioneer') ? 0 : 185000;
    }
    Game.activeWeaponSet = sl.activeWeaponSet || 1;
    Game.mercType = sl.mercType || 'act2_desert';
    Game.mercAura = sl.mercAura || MERC_ARCHETYPES[Game.mercType].stances[0][0];
    ensureValidMercStance();

    sl.gambitPreset = (sl.gambitPreset === 'speed' || sl.gambitPreset === 'survival' || sl.gambitPreset === 'balanced') ? sl.gambitPreset : 'balanced';
    (Game as any).gambitPreset = sl.gambitPreset;
    if (!Array.isArray(sl.gambits) || sl.gambits.length === 0) {
      sl.gambits = buildDefaultGambitsForMastery(sl.primaryMastery, sl.realm === 'hardcore', sl.gambitPreset);
    }
    // Audit #2 & #3: 独立执行各代存档升级迁移（移出旧版 else 分支，并通过 _v90GambitMigrated 保证一次性迁移，绝不覆盖玩家后续手动排序！）
    if (sl.realm !== 'hardcore' && !sl._v78SoftcoreEvacFixed) {
      sl._v78SoftcoreEvacFixed = true;
      for (const g of sl.gambits) {
        if (g && g.kind === 'evacuate') g.enabled = false;
      }
    }
    if (!sl.gambits.some((x: any) => x && x.kind === 'self_mana')) {
      const hIdx = sl.gambits.findIndex((x: any) => x && x.kind === 'self_heal');
      const manaRule = { id: 'g_mana', label: '先驱法力低于阈值% (防燃蓝断档) → 瞬饮腰带超蓝药水', enabled: true, threshold: 32, kind: 'self_mana', lastTick: -99 };
      sl.gambits.splice(hIdx >= 0 ? hIdx + 1 : 2, 0, manaRule);
    }
    if (!sl.gambits.some((x: any) => x && x.kind === 'merc_leash')) {
      const mIdx = sl.gambits.findIndex((x: any) => x && x.kind === 'merc_heal');
      const leashRule = { id: 'g_tele_leash', label: '随从遇险遭集火读条时 → 优先【相位牵引(TP救随从)】断锁省药水', enabled: true, threshold: 52, kind: 'merc_leash', lastTick: -99 };
      sl.gambits.splice(mIdx >= 0 ? mIdx : 3, 0, leashRule);
    }
    if (!sl._v90GambitMigrated) {
      sl._v90GambitMigrated = true;
      if (sl.gambitPreset === 'speed') {
        const lrIdx = sl.gambits.findIndex((x: any) => x && x.kind === 'curse_lr');
        const clIdx = sl.gambits.findIndex((x: any) => x && x.kind === 'chain_light');
        if (lrIdx > clIdx && clIdx >= 0 && (sl.gambits[clIdx].threshold || 1) <= 1) {
          const [lrRule] = sl.gambits.splice(lrIdx, 1);
          const sfIdxNow = sl.gambits.findIndex((x: any) => x && x.kind === 'static_field');
          const clIdxNow = sl.gambits.findIndex((x: any) => x && x.kind === 'chain_light');
          const insertAt = sfIdxNow >= 0 && clIdxNow >= 0 ? Math.min(sfIdxNow, clIdxNow) : Math.max(0, clIdxNow);
          sl.gambits.splice(Math.max(0, insertAt), 0, lrRule);
        }
      }
      const slotDocForGambit = getActiveDoctrineCode(sl);
      const slotPresetForGambit = (sl.gambitPreset === 'speed' || sl.gambitPreset === 'survival') ? sl.gambitPreset : 'balanced';
      for (const gr of sl.gambits) {
        if (gr && gr.kind === 'static_field') {
          const thMeta = getGambitThresholdMeta(gr, sl.primaryMastery, slotDocForGambit, slotPresetForGambit);
          gr.threshold = thMeta.editable ? thMeta.effectiveVal : 0;
        }
      }
    }
    Game.gambits = (sl.gambits || []).map((g: any) => ({ ...g, lastTick: -99 }));

    if (typeof Stage6Runtime !== 'undefined') {
      Stage6Runtime.restoreCharmStateForSlot(sl, realmObj);
      const hasPlacedSunder = Stage6Runtime.hasPlacedSunderCharm();
      Game.sunderEnabled = hasPlacedSunder;
      sl.sunderEnabled = hasPlacedSunder;
      getUiHooks().syncSunderCheckboxUI(hasPlacedSunder);
    }

    Game.playersCount = sl.playersCount || 1;
    if (!realmObj.jewels) {
      realmObj.jewels = (sl.seasonId || 'standard').startsWith('pioneer')
        ? {}
        : { jwl_rainbow_facet: 2, jwl_ruby_fervor: 2, jwl_scintillating: 2, jwl_primal_pack: 1 };
    }
    if (!Array.isArray(realmObj.customJewels)) {
      realmObj.customJewels = (sl.seasonId || 'standard').startsWith('pioneer')
        ? []
        : [rollProceduralRareJewel(4), rollProceduralRareJewel(3)];
    }
    Game.drawer.jewels = { ...realmObj.jewels };
    Game.drawer.customJewels = JSON.parse(JSON.stringify(realmObj.customJewels));
    Game.drawer.runes = { ...(realmObj.runes || {}) };
    Game.drawer.materials = { ...realmObj.materials };
    Game.grail.uniques = new Set(realmObj.grailUniques || []);
    Game.grail.sets = new Set(realmObj.grailSets || []);
    Game.grail.runewords = new Set(realmObj.grailRunewords || []);
    Game.grail.runes = new Set(realmObj.grailRunes || []);
    Game.atlasPoints = realmObj.atlasPoints;
    Game.atlasRanks = { ...realmObj.atlasRanks };
    if (typeof Stage7Runtime !== 'undefined') {
      const isPureSlot = (sl.seasonId || 'standard').startsWith('pioneer');
      const pd = realmObj.pandemonium || {
        keys: isPureSlot ? { terror: 0, hate: 0, destruction: 0 } : { terror: 1, hate: 1, destruction: 1 },
        organs: { horn: 0, eye: 0, brain: 0 },
        essences: isPureSlot ? { twisted: 0, charged: 0, burning: 0, festering: 0 } : { twisted: 1, charged: 1, burning: 1, festering: 1 },
        absolutionTokens: 0,
        cowsCleared: 0,
        openedMiniPortals: [], worldEventPct: 0, ubersSlain: 0, dcloneSlain: 0, despairSigils: isPureSlot ? 0 : 1, pinnacleSlain: 0
      };
      Stage7Runtime.keys = { ...pd.keys };
      Stage7Runtime.organs = { ...pd.organs };
      Stage7Runtime.essences = { ...(pd.essences || (isPureSlot ? { twisted: 0, charged: 0, burning: 0, festering: 0 } : { twisted: 1, charged: 1, burning: 1, festering: 1 })) };
      Stage7Runtime.absolutionTokens = pd.absolutionTokens || 0;
      Stage7Runtime.cowsCleared = pd.cowsCleared || 0;
      Stage7Runtime.openedMiniPortals = [...(pd.openedMiniPortals || [])];
      Stage7Runtime.worldEventPct = pd.worldEventPct ?? 0;
      Stage7Runtime.ubersSlain = pd.ubersSlain || 0;
      Stage7Runtime.dcloneSlain = pd.dcloneSlain || 0;
      Stage7Runtime.despairSigils = pd.despairSigils ?? (isPureSlot ? 0 : 1);
      Stage7Runtime.pinnacleSlain = pd.pinnacleSlain || 0;
      Stage7Runtime.activeSpecialEncounter = null;
      Stage7Runtime.heroAmplifyTicks = 0;
    }

    Game.equipped = { weapon: null, helm: null, armor: null, shield: null, alt_weapon: null, alt_shield: null, amulet: null, belt_eq: null, gloves: null, boots: null, ring: null, ring_2: null, merc_weapon: null, merc_helm: null, merc_armor: null };
    Game.bag = [];
    Game.stash = [];

    if (realmObj.invPrefs) {
      Game.invSortMode = normalizeInvSortMode(realmObj.invPrefs.invSortMode);
      Game.autoSortOnDeposit = realmObj.invPrefs.autoSortOnDeposit !== false;
      Game.invGroupHeaders = realmObj.invPrefs.invGroupHeaders !== false;
      if (typeof AutoCruiseCore !== 'undefined' && typeof realmObj.invPrefs.autoIdentifyEnabled === 'boolean') {
        AutoCruiseCore.autoIdentifyEnabled = realmObj.invPrefs.autoIdentifyEnabled;
      }
    }
    for (const it of Object.values<ItemEntity>(this.itemsLedger)) {
      if (it.ownerScope.startsWith(`char:${sl.slotId}:equipped:`)) {
        const part = it.ownerScope.split(':').pop();
        Game.equipped[part] = it;
      } else if (it.ownerScope === `char:${sl.slotId}:lockbox`) {
        it._inLockbox = true;
        Game.bag.push(it);
      } else if (it.ownerScope === `char:${sl.slotId}:dirty_bag`) {
        it._inLockbox = false;
        Game.bag.push(it);
      } else if (it.ownerScope === `shared:${rKey}:stash`) {
        it._inLockbox = false;
        Game.stash.push(it);
      }
    }
    if (Game.bag.some((x: any) => typeof x?._sortOrder === 'number')) {
      Game.bag.sort((a: any, b: any) => (a?._sortOrder ?? 999999) - (b?._sortOrder ?? 999999));
    }
    if (Game.stash.some((x: any) => typeof x?._sortOrder === 'number')) {
      Game.stash.sort((a: any, b: any) => (a?._sortOrder ?? 999999) - (b?._sortOrder ?? 999999));
    } else if (Game.autoSortOnDeposit !== false && Game.stash.length > 1) {
      sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
    }
    if (reconcileIncompatibleOffhand('weapon', true) || reconcileIncompatibleOffhand('alt_weapon', true)) {
      this.captureLiveGameIntoActiveSlot();
    }
    this.rebalanceDualSatchel();
    this.corpsesOnStage = 0;
    const loadDoc = getActiveDoctrineCode(sl);
    this.orbitingHammers = (sl.primaryMastery === 'holy_crusader' && loadDoc !== 'B') ? 3 : 0;
    this.martialCharges = 0;
    this.trapOverloadCharges = 0;
    this.activeSentries = (sl.primaryMastery === 'shadow_assassin' && loadDoc !== 'B') ? 2 : 0;

    // 同步当前 DAG 节点到 Game.mapNodes 以兼容全部战斗与离线测算接口
    this.syncDagToLegacyMapNodes();
    if (realmObj.lootFilter) {
      Game.filter = { ...Game.filter, ...realmObj.lootFilter };
    }
    syncLootFilterControlsUI();
    if (Boolean(AutoCruiseCore)) {
      AutoCruiseCore.cruiseMode = sl.cruiseMode || 'pause_on_choice';
      AutoCruiseCore.autoPathfindEnabled = sl.autoPathfindEnabled !== false;
      AutoCruiseCore.syncCruiseButtonUI();
    }
    const st = getHeroAggregatedStats();
    const mStLoad = getMercAggregatedStats();
    Game.combat.hero.maxHp = st.maxHp;
    Game.combat.hero.hp = sl.isFallenHardcore ? 0 : st.maxHp;
    Game.combat.hero.maxMana = st.maxMana;
    Game.combat.hero.mana = st.maxMana;
    Game.combat.merc.maxHp = mStLoad.maxHp;
    Game.combat.merc.hp = mStLoad.maxHp;
    Game.combat.merc.reviveTicks = 0;
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    const firstOwned = Game.stash[0] || Game.bag[0] || Game.equipped.weapon;
    Game.selectedItemUid = firstOwned ? firstOwned.uid : null;

    spawnWaveForCurrentNode();
    renderAll();
  },

  buildVirtualWaypointNode(sl) {
    const wpInfo = ensureSlotWaypointFields(sl);
    const diffSpec = ensureSlotDifficultyFields(sl);
    const wp = wpInfo.wp;
    const hellAlvl85Ids = ['wp_a2_tunnels', 'wp_a4_river', 'wp_a4_diablo', 'wp_a5_nihlathak', 'wp_a5_worldstone', 'wp_a5_baal'];
    let rawWpLvl = Math.round(diffSpec.lvlBase + wp.depth * diffSpec.lvlStep);
    if (diffSpec.id === 'hell' && (hellAlvl85Ids.includes(wp.id) || wp.depth >= 12)) {
      rawWpLvl = Math.max(85, rawWpLvl);
    }
    const wpCap = diffSpec.id === 'hell' ? ((this.getActiveHellTormentSpec(sl).tzCap) || 96) : (diffSpec.id === 'nightmare' ? 74 : 45);
    const tzActiveWp = this.isTerrorZoneUnlockedForSlot(sl) && (wp.act === this.activeTerrorAct);
    const lvl = Math.min(wpCap, tzActiveWp ? Math.max(rawWpLvl, (sl.level || 1) + 2) : rawWpLvl);
    return {
      idx: 0,
      nodeId: wp.id,
      depth: wp.depth,
      act: wp.act,
      name: wp.name,
      type: wp.type,
      rawType: wp.type,
      tag: wp.tag,
      lvl,
      mod: wp.mod,
      nextNodeIds: [],
      cleared: true,
      isDirectWaypoint: true
    };
  },

  syncDagToLegacyMapNodes() {
    const sl = this.getActiveSlot();
    if (!sl.dagNodes || sl.dagNodes.length === 0) sl.dagNodes = this.generate15LayerDag(Date.now());
    const wpInfo = ensureSlotWaypointFields(sl);
    if (wpInfo.mode === 'waypoint') {
      Game.mapNodes = [this.buildVirtualWaypointNode(sl)];
      Game.currentNodeIndex = 0;
      return;
    }
    Game.mapNodes = sl.dagNodes.map((n, idx) => ({
      idx, nodeId: n.nodeId, depth: n.depth, act: n.act,
      name: n.name, type: n.type === 'waypoint' ? 'camp' : (n.type === 'relic' ? 'tz' : n.type),
      rawType: n.type, lvl: n.lvl, mod: n.mod, nextNodeIds: n.nextNodeIds, cleared: n.cleared
    }));
    const cIdx = Game.mapNodes.findIndex(n => n.nodeId === sl.currentNodeId);
    Game.currentNodeIndex = cIdx >= 0 ? cIdx : 0;
  },

  getCurrentDagNode() {
    const sl = this.getActiveSlot();
    const wpInfo = ensureSlotWaypointFields(sl);
    if (wpInfo.mode === 'waypoint') {
      return this.buildVirtualWaypointNode(sl);
    }
    return sl.dagNodes.find(n => n.nodeId === sl.currentNodeId) || sl.dagNodes[0];
  },

  getDeliriumMetrics() {
    const curr = this.getCurrentDagNode();
    return calcDeliriumMetrics(curr ? curr.depth : 0, 3 + Game.atlasRanks.at_pack_size);
  },

  applyExpeditionAndMasteryModifiers(st) {
    if (typeof Stage6Runtime !== 'undefined') Stage6Runtime.applyCharmBonusesToHero(st);
    if (!this.initialized) return;
    const sl = this.getActiveSlot();
    const dm = this.getDeliriumMetrics();
    // 三难度抗性惩罚阶梯 + 地狱深渊苦痛誓约剥离 + 安雅救援抗性卷轴永久赐福 (+10%/难度，最高+30%全抗)
    const diffSpec = ensureSlotDifficultyFields(sl);
    const hellOath = this.getActiveHellTormentSpec(sl);
    const qr = ensureSlotQuestRewards(sl);
    st.difficulty_res_penalty = diffSpec.resPenalty + (hellOath.resStrip || 0);
    st.hell_torment_tier = hellOath.tier || 0;
    st.hell_torment_res_strip = hellOath.resStrip || 0;
    st.leech_effectiveness_mult = diffSpec.id === 'hell' ? hellOath.leechMult : (diffSpec.id === 'nightmare' ? 0.70 : 1.0);
    st.anya_all_res = qr.anyaAllRes || 0;
    const diffResDelta = -(diffSpec.resPenalty || 0) + (qr.anyaAllRes || 0) - (hellOath.resStrip || 0) - Math.round(dm.abyssalStrip * (diffSpec.id === 'normal' ? 0.35 : diffSpec.id === 'nightmare' ? 0.7 : 1.0));
    st.lightning_resist += diffResDelta;
    st.fire_resist += diffResDelta;
    st.cold_resist += diffResDelta;
    st.poison_resist += diffResDelta;
    // 局内神殿赐福 + 15层深渊连斩远征特权 (+6% MF / 连斩层数)
    for (const sh of (sl.activeShrines || [])) {
      st.faster_cast_rate += (sh.fcr || 0);
      st.magic_find += (sh.mf || 0);
    }
    if (sl.battleTrackMode !== 'waypoint' && (sl.expeditionStreak || 0) > 0) {
      const streakMf = Math.min(15, sl.expeditionStreak) * 6;
      st.magic_find = (st.magic_find || 0) + streakMf;
      st.expedition_streak_mf = streakMf;
    }
    // 70/30 六大专精与破格特权属性修正
    if (sl.primaryMastery === 'horadric_arcanist') {
      const arcDocNow = getActiveDoctrineCode(sl);
      if (arcDocNow !== 'B' && this.arcaneHeat >= 58 && this.arcaneHeat <= 88) {
        st.faster_cast_rate += 35; // 路线A恒温超频区间常驻等效提速 2 帧 + 额外破界暴击穿透
        st.crit_deadly_pct = (st.crit_deadly_pct || 0) + 14;
        st.enemy_light_res_pierce = (st.enemy_light_res_pierce || 0) + 10;
      } else if (arcDocNow === 'B' && this.arcaneHeat >= 75) {
        st.arcane_overclock_pct = (st.arcane_overclock_pct || 0) + 28; // 路线B熔炉沸腾期额外爆发增幅
      }
    }
    if (sl.primaryMastery === 'holy_crusader') {
      // 圣堂裁决官特权：穿戴真正盾牌(非箭袋/图腾)时盾牌抗性词缀享受 1.35 倍撒卡兰姆圣光增幅（移除旧版零成本白送急速与三重叠加！）
      const sh = Game.equipped.shield;
      if (sh && sh.identified && !sh.ethBroken && BASES[sh.baseId]?.subType === 'shield') {
        for (const m of sh.modifiers) {
          const boost = Math.round(m.value * 0.35);
          if (m.stat === 'all_resistances') {
            st.lightning_resist += boost; st.fire_resist += boost; st.cold_resist += boost; st.poison_resist += boost;
          } else if (m.stat === 'lightning_resist' || m.stat === 'fire_resist' || m.stat === 'cold_resist' || m.stat === 'poison_resist') {
            st[m.stat] += boost;
          }
        }
      }
    }
    if (sl.ironGolem && sl.ironGolem.convictionLvl > 0) {
      st.enemy_light_res_pierce += 20;
    }
    // Core-Sim v2: removed shadow unlisted secondary bonus table — 100% of secondary stats are audited in MasteryPluginV2 (100 BP)!
  },

  stepFifthSlotOskill(aliveEnemies, heroStats, mercStats, dealMitigated?: (e: any, raw: number, elem: any) => void) {
    const c = Game.combat;
    if (!c) return;
    const sl = this.getActiveSlot();
    const pScale = calcHeroLevelDamageScale(sl?.level || heroStats?.heroLevel || 85);
    const dealKernelMitigated = dealMitigated || ((e: any, raw: number, elem: any) => {
      const r = calcSkillMitigatedDamage(e, raw, heroStats, mercStats, elem);
      if (!r.immune && r.dmg > 0) damageEnemy(e, r.dmg, heroStats);
    });
    const mountedOskillLive = heroStats?.mounted_oskill_v2 || null;
    const manualRequested = Boolean(c.manualOskillRequested);
    const allowNoEnemy = manualRequested && Boolean(
      mountedOskillLive && (
        mountedOskillLive.spec.gambitCategory === 'buff_ward' ||
        mountedOskillLive.spec.gambitCategory === 'cross_summon' ||
        mountedOskillLive.spec.gambitCategory === 'blink_mobility'
      )
    );
    if (mountedOskillLive && (aliveEnemies.length > 0 || allowNoEnemy)) {
      const hasGrizzlyOnMain = mountedOskillLive.oskillId === 'oskill_ancient_grizzly' && mountedOskillLive.eligibleToActivate;
      if (!hasGrizzlyOnMain) {
        c.oskillGrizzlyAlive = false;
      }
      const oskillState = c.oskillStateV2 ??= createCombatStateV2();
      const curTickNow = c.tick || 0;
      oskillState.currentTick = curTickNow;
      oskillState.mana = c.hero.mana || 0;
      oskillState.effects = activeOskillEffectsV2(oskillState, heroStats.available_oskills_v2 || []);
      // Keep charge map strictly synced with live item `curTeleCharges` (including camp/waypoint recharges!)
      for (const avMount of (heroStats.available_oskills_v2 || [])) {
        if (avMount?.spec?.isChargeBased && typeof avMount.curCharges === 'number') {
          oskillState.charges[avMount.sourceItemId] = avMount.curCharges;
        }
      }
      const liveHeroHpRatio = c.hero.hp > 0 ? c.hero.hp / Math.max(1, c.hero.maxHp) : 1;
      const liveMercHpRatio = c.merc && c.merc.maxHp > 0 && c.merc.hp > 0 ? c.merc.hp / c.merc.maxHp : 1;
      if (liveHeroHpRatio > 0.50 && liveMercHpRatio > 0.45) {
        c.oskillBlinkDangerLockUntil = 0;
        oskillState.mercRecalled = false;
      }
      const blinkAutoLocked = curTickNow < (c.oskillBlinkDangerLockUntil || 0);
      oskillState.mercHpRatio = liveMercHpRatio;
      oskillState.mercRecalled = blinkAutoLocked;
      oskillState.heroUnderDanger = !blinkAutoLocked && c.hero.hp > 0 && liveHeroHpRatio <= 0.35;
      oskillState.aliveEnemyCount = aliveEnemies.length;
      oskillState.hasEliteOrBoss = aliveEnemies.some((e: any) => e.isElite || e.isBoss);
      const liveSpeedStatsV2 = createEmptyAggregatedStatsV2();
      liveSpeedStatsV2.fcr_pct = heroStats.faster_cast_rate || 0;
      liveSpeedStatsV2.ias_pct = heroStats.increased_attack_speed || 0;
      const oskillDec = evaluateFifthSlotGambitTickV2(mountedOskillLive, oskillState, liveSpeedStatsV2, manualRequested);
      c.manualOskillRequested = false;
      if (oskillDec.shouldTrigger && curTickNow >= (c.oskillActionReadyAt || 0)) {
        const spec = mountedOskillLive.spec;
        c.oskillActionReadyAt = curTickNow + oskillDec.actionFrames;
        oskillState.readyAt[spec.skillId] = curTickNow + (spec.combatSkill?.cooldownTicks ?? spec.cooldownTicks ?? 25);
        c.hero.mana = Math.max(0, c.hero.mana - (spec.manaCost || 0));
        if (spec.activeBuffEffects) {
          oskillState.effects.push({ mount: mountedOskillLive, expiresAt: c.oskillActionReadyAt + (spec.durationTicks ?? Infinity) });
        }
        c.hero.elapsed = (c.hero.elapsed || 0) - oskillDec.actionFrames;
        if (oskillDec.consumeOneCharge) {
          const nextChg = oskillDec.nextChargesRemaining ?? 0;
          oskillState.charges[mountedOskillLive.sourceItemId] = nextChg;
          for (const eqKey of ['weapon', 'shield', 'alt_weapon', 'alt_shield']) {
            const eqIt = Game.equipped?.[eqKey];
            if (!eqIt) continue;
            const eqSrcId = String(eqIt.uid || eqIt.uniqueId || eqIt.activeRunewordId || eqKey);
            if (eqSrcId === mountedOskillLive.sourceItemId) {
              eqIt.curTeleCharges = nextChg;
              break;
            }
          }
        }
        const dealMixedHit = (enemy, parts: Record<string, number>) => {
          let total = 0;
          for (const [elem, raw] of Object.entries(parts)) {
            const hit = calcSkillMitigatedDamage(enemy, raw, heroStats, mercStats, elem);
            if (!hit.immune) total += hit.dmg;
          }
          if (total > 0) damageEnemy(enemy, total, heroStats);
        };
        const oid = mountedOskillLive.oskillId;
        if (oid === 'oskill_battle_orders') {
          c.oskillBoSnapshot = {
            level: mountedOskillLive.effectiveSkillLevel,
            startsAt: c.oskillActionReadyAt,
            expiresAt: c.oskillActionReadyAt + spec.durationTicks,
            ward: Math.round((80 + mountedOskillLive.effectiveSkillLevel * 18) * pScale),
          };
        } else if (oid === 'oskill_inquisitor_seal') {
          c.inquisitorSealTicks = 10 * 25;
        } else if (oid === 'oskill_ancient_grizzly') {
          c.oskillGrizzlyAlive = true;
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: `🐻古树巨熊降临(Lv.${mountedOskillLive.effectiveSkillLevel})!`, x: 5.6, lane: 2, color: '#4ade80', ttl: 24 });
          }
        } else if (oid === 'oskill_teleport' || oid === 'oskill_teleport_charge') {
          // Consume danger incident latch (`heroUnderDanger = false`, `mercRecalled = true`) so 0-CD Teleport never self-stunlocks!
          c.oskillBlinkDangerLockUntil = curTickNow + 125;
          oskillState.heroUnderDanger = false;
          oskillState.mercRecalled = true;
          for (const em of aliveEnemies) {
            em.elapsed = Math.max(0, (em.elapsed || 0) - Math.round((em.totalF || 25) * 0.35));
          }
          if (c.merc && c.merc.hp > 0 && c.merc.hp / Math.max(1, c.merc.maxHp) <= 0.35) {
            c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + Math.round(c.merc.maxHp * 0.25));
          }
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: '✦第5槽相位闪现!', x: StageBridge.liveHeroPos?.x || 2.3, lane: 0, color: '#38bdf8', ttl: 20 });
          }
        } else if (oid === 'oskill_vampire_meteor') {
          const metCurve = spec.combatSkill
            ? evalSkillLevelCurveV2(spec.combatSkill.flatDamageCurve, mountedOskillLive.effectiveSkillLevel)
            : (165 + mountedOskillLive.effectiveSkillLevel * 28);
          const casterIncMult = 1 + ((heroStats.v2_caster_ene_inc_pct || 0) + (heroStats.inc_dmg_all_v2 || 0)) / 240;
          const metTotalRaw = Math.max(20, Math.round(metCurve * pScale * casterIncMult));
          const metFire = Math.max(1, Math.round(metTotalRaw * 0.75));
          const metMagic = Math.max(1, Math.round(metTotalRaw * 0.25));
          for (const em of aliveEnemies.slice(0, 5)) {
            dealMixedHit(em, { fire: metFire, magic: metMagic });
          }
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: '☄️冥河陨火天降!', x: 7.5, lane: 1, color: '#f97316', ttl: 24 });
          }
        } else if (oid === 'oskill_chaos_whirlwind') {
          const effLvWw = mountedOskillLive.effectiveSkillLevel;
          const wwCurve = spec.combatSkill
            ? evalSkillLevelCurveV2(spec.combatSkill.flatDamageCurve, effLvWw)
            : (45 + effLvWw * 14);
          const wepEq = Game.equipped?.weapon;
          const avgWepWw = (wepEq && wepEq.identified && !wepEq.ethBroken && Array.isArray(wepEq.weaponDamage))
            ? (wepEq.weaponDamage[0] + wepEq.weaponDamage[1]) / 2
            : 65;
          const wepScaleWw = spec.combatSkill
            ? (spec.combatSkill.weaponScaleAtLv1 + Math.max(0, effLvWw - 1) * spec.combatSkill.weaponScalePerLvl)
            : 1.15;
          const edMultWw = 1 + Math.max(0, heroStats.enhanced_damage_pct || 0) / 280;
          const wwTotalRaw = Math.max(24, Math.round((wwCurve * pScale + avgWepWw * wepScaleWw) * edMultWw));
          const wwPhys = Math.max(1, Math.round(wwTotalRaw * 0.55));
          const wwMagic = Math.max(1, Math.round(wwTotalRaw * 0.25));
          const wwCold = Math.max(1, Math.round(wwTotalRaw * 0.20));
          for (const em of aliveEnemies.slice(0, 4)) {
            dealMixedHit(em, { phys: wwPhys, magic: wwMagic, cold: wwCold });
          }
        }
      }
      if (c.oskillGrizzlyAlive && hasGrizzlyOnMain && Game.combat.tick % 18 === 0 && aliveEnemies[0]) {
        const bearRaw = Math.round((210 + mountedOskillLive.effectiveSkillLevel * 22) * pScale * (1 + (heroStats.summon_pack_power_pct || 0) / 140));
        dealKernelMitigated(aliveEnemies[0], bearRaw, 'phys');
      }
    } else if (!mountedOskillLive || mountedOskillLive.oskillId !== 'oskill_ancient_grizzly' || !mountedOskillLive.eligibleToActivate) {
      c.oskillGrizzlyAlive = false;
    }
    c.manualOskillRequested = false;
  },

  stepHeterogeneousResources(aliveEnemies, heroStats, mercStats) {
    const sl = this.getActiveSlot();
    if (!sl) return;
    if (Game.combat && Game.combat.tick - (this.lastTzRotateTick || 0) >= 4500) {
      this.rotateTerrorZoneAct(false);
    }
    const hellOathNow = this.getActiveHellTormentSpec(sl);
    if (hellOathNow.regenPctPerSec > 0 && Game.combat && Game.combat.tick % 25 === 0 && aliveEnemies && aliveEnemies.length > 0) {
      for (const em of aliveEnemies) {
        const antiHealActive = (em.openWoundsTicks || 0) > 0
          || em._owActiveTick === Game.combat.tick
          || (em.poisonDotTicks || 0) > 0
          || (em.poisonTicks || 0) > 0;
        if (em.hp > 0 && em.hp < em.maxHp && !antiHealActive) {
          em.hp = Math.min(em.maxHp, em.hp + Math.max(15, Math.round(em.maxHp * (hellOathNow.regenPctPerSec / 100))));
        }
      }
    }
    const pScale = calcHeroLevelDamageScale(sl.level || heroStats.heroLevel || 85);
    const heroSkLive = getEffectiveHeroSkillBonus(heroStats, sl);
    const entitySkMult = (1 + Math.min(12, heroSkLive) * 0.068 + Math.max(0, heroSkLive - 12) * 0.036)
      * (1 + Math.min(1.15, (heroStats.keystone_synergy_pct || 0) / 165));
    const entityTreeMult = (Boolean(BuildSynergyCore))
      ? BuildSynergyCore.calcPrimarySkillMultiplier(sl, 'chain_light')
      : 1.0;
    const entityPowerScale = pScale * entitySkMult * entityTreeMult;
    const c = Game.combat;
    // === v29 八专精非对称持续 DoT / 地面圣火 / 箭雨弹幕 / 护体结界逐帧步进 ===
    if ((c.stormShieldTicks || 0) > 0) {
      c.stormShieldTicks -= 1;
      if (c.tick % 10 === 0) {
        c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + Math.max(5, Math.round((c.hero.maxMana || 120) * 0.055)));
      }
      if (c.tick % 10 === 0 && aliveEnemies.length > 0) {
        const arcDmg = Math.max(12, Math.round(185 * entityPowerScale));
        for (const arcE of aliveEnemies.slice(0, 3)) {
          arcE.lowerResistTicks = Math.max(arcE.lowerResistTicks || 0, 150);
          const riArc = calcEnemyEffectiveLightRes(arcE, heroStats, mercStats, 'light');
          if (!riArc.immune) {
            damageEnemy(arcE, Math.max(1, Math.floor(arcDmg * (1 - riArc.res / 100))), heroStats);
          }
        }
      }
    }
    this.lastLiveHeartbeatAtMs = Date.now();
    if ((c.timeDilationTicks || 0) > 0) c.timeDilationTicks -= 1;
    if ((c.gravityWardTicks || 0) > 0) c.gravityWardTicks -= 1;
    if ((c.inquisitorSealTicks || 0) > 0) c.inquisitorSealTicks -= 1;
    if ((c.battleCryBuffTicks || 0) > 0) c.battleCryBuffTicks -= 1;
    if ((c.holyShieldBuffTicks || 0) > 0) c.holyShieldBuffTicks -= 1;
    // v86 修复 #8 跨职业审计：圣堂神圣信念盾、苦修战吼、司辰时空/引力场与狼熊战躯存续期间，每 10 帧持续向新刷新波次辐射破抗/破甲力场（修复杀完首波后后续波次在 Buff 剩余十余秒内无减抗的断档漏洞）
    if (c.tick % 10 === 0 && aliveEnemies.length > 0) {
      const hasSustainedFieldShred =
        (sl.primaryMastery === 'holy_crusader' && (c.holyShieldBuffTicks || 0) > 0) ||
        (sl.primaryMastery === 'zealot_penitent' && (c.battleCryBuffTicks || 0) > 0) ||
        (sl.primaryMastery === 'horadric_arcanist' && ((c.timeDilationTicks || 0) > 0 || (c.gravityWardTicks || 0) > 0)) ||
        (sl.primaryMastery === 'primal_druid' && (c.feralRageTicks || 0) > 0);
      if (hasSustainedFieldShred) {
        for (const em of aliveEnemies) {
          em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, 75);
        }
      }
    }
    if ((c.packStampedeCd || 0) > 0) c.packStampedeCd -= 1;
    if ((c.dualAoeTacticalCd || 0) > 0) c.dualAoeTacticalCd -= 1;
    if ((c.staticFieldCd || 0) > 0) c.staticFieldCd -= 1;
    if ((c.necroMiasmaCd || 0) > 0) c.necroMiasmaCd -= 1;
    if ((c.arcanistVentCd || 0) > 0) c.arcanistVentCd -= 1;
    if ((c.consecrationCd || 0) > 0) c.consecrationCd -= 1;
    if ((c.sentryDeployCd || 0) > 0) c.sentryDeployCd -= 1;
    if ((c.arrowRainCd || 0) > 0) c.arrowRainCd -= 1;
    const dealKernelMitigated = (targetEm, rawVal, elemSpec: any = null) => {
      const mr = calcSkillMitigatedDamage(targetEm, rawVal, heroStats, mercStats, elemSpec);
      if (!mr.immune && mr.dmg > 0) {
        damageEnemy(targetEm, mr.dmg, heroStats);
        return mr.dmg;
      }
      return 0;
    };
    if ((c.dualAoeZoneTicks || 0) > 0) {
      c.dualAoeZoneTicks -= 1;
      if (c.tick % 10 === 0 && aliveEnemies.length > 0) {
        const zBase = c.dualAoeZoneDmg || Math.max(12, Math.round(110 * pScale));
        const zElem = c.dualAoeZoneElem || 'fire';
        for (const em of aliveEnemies) {
          dealKernelMitigated(em, zBase, zElem);
        }
      }
    }
    if ((c.hurricaneArmorTicks || 0) > 0) {
      c.hurricaneArmorTicks -= 1;
      if (c.tick % 10 === 0) {
        const hurOverload = (heroStats.ks_elem_overload || 0) > 0 ? 1.32 : 1.0;
        const hurTick = Math.max(10, Math.round(120 * entityPowerScale * hurOverload));
        for (const em of aliveEnemies) {
          em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, 140);
          const riHur = calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'cold');
          if (!riHur.immune) {
            damageEnemy(em, Math.max(1, Math.floor(hurTick * (1 - riHur.res / 100))), heroStats);
          }
        }
      }
    }
    if ((c.consecrationTicks || 0) > 0) {
      c.consecrationTicks -= 1;
      if (c.tick % 8 === 0) {
        const hTick = c.consecrationDmg || Math.max(12, Math.round(125 * pScale));
        const consecElem = (heroStats.primaryDamageElem === 'fire') ? 'fire' : 'magic';
        for (const em of aliveEnemies) dealKernelMitigated(em, hTick, consecElem);
      }
    }
    if ((c.arrowRainTicks || 0) > 0) {
      c.arrowRainTicks -= 1;
      if (c.tick % 6 === 0) {
        const aTick = c.arrowRainDmg || Math.max(12, Math.round(120 * pScale));
        for (const em of aliveEnemies) {
          dealKernelMitigated(em, aTick, null);
        }
      }
    }
    for (const em of aliveEnemies) {
      if ((em.decrepifySlowTicks || 0) > 0) em.decrepifySlowTicks -= 1;
      if ((em.huntersMarkTicks || 0) > 0) em.huntersMarkTicks -= 1;
      if ((em.poisonDotTicks || 0) > 0) {
        if (c.tick % 5 === 0) dealKernelMitigated(em, em.poisonDotDmg || Math.max(10, Math.round(110 * pScale)), 'poison');
        em.poisonDotTicks -= 1;
        if (em.poisonDotTicks <= 0) em.poisonDotDmg = 0;
      }
      if ((em.bleedDotTicks || 0) > 0) {
        if (c.tick % 5 === 0) dealKernelMitigated(em, em.bleedDotDmg || Math.max(12, Math.round(120 * pScale)), 'phys');
        em.bleedDotTicks -= 1;
        if (em.bleedDotTicks <= 0) em.bleedDotDmg = 0;
      }
    }
    // 司辰秘术师 A/B 差异化炉温状态机：路线A恒温稳态锁驻 [58..88] vs 路线B蓄热冲顶 96° 自动超新星熔毁！
    if (sl.primaryMastery === 'horadric_arcanist') {
      const arcDocLive = getActiveDoctrineCode(sl);
      if (Game.combat.hero.state === 'casting' && Game.combat.hero.elapsed === Game.combat.hero.actionF && Game.combat.hero.skillKind !== 'unarmed_strike') {
        const curSkKind = Game.combat.hero.skillKind || 'light_bolt';
        const heatAdd = arcDocLive === 'B'
          ? (curSkKind === 'static_field' ? 0 : 7)
          : (curSkKind === 'static_field' || curSkKind === 'curse_lr' ? 0 : (curSkKind === 'chain_light' ? 7 : 6));
        this.arcaneHeat = Math.min(100, this.arcaneHeat + heatAdd);
        if (arcDocLive !== 'B' && this.arcaneHeat >= 94) {
          // 路线A恒温调速阀：即使关闭泄压Gambit，触顶亦稳态微调回 64° 恒温带，确保减2帧激光永不断档！
          this.arcaneHeat = 64;
          const ocMult = (1 + (heroStats.arcane_overclock_pct || 0) / 100) * ((heroStats.ks_elem_overload || 0) > 0 ? 1.32 : 1.0);
          const prismPulse = Math.max(28, Math.round(780 * pScale * ocMult));
          for (const e of aliveEnemies) dealKernelMitigated(e, prismPulse, ['magic', 'cold']);
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pops.push({ text: '❄️星轨恒温泄流(稳守64°)!', x: 7.2, lane: 0, color: '#38bdf8', ttl: 22 });
          }
        } else if (arcDocLive === 'B' && this.arcaneHeat >= 94) {
          const preserveHeatPct = Math.min(85, heroStats.ks_charge_preserve_pct || 0);
          const keepOverclock = preserveHeatPct > 0 && Math.random() * 100 < preserveHeatPct;
          this.arcaneHeat = keepOverclock ? 64 : 22;
          const ocMult = (1 + (heroStats.arcane_overclock_pct || 0) / 100) * ((heroStats.ks_elem_overload || 0) > 0 ? 1.32 : 1.0);
          const starDmg = Math.max(48, Math.round(1920 * pScale * ocMult));
          for (const e of aliveEnemies) {
            e.elapsed = Math.max(-12, e.elapsed - e.totalF * 0.30);
            dealKernelMitigated(e, starDmg, ['fire', 'phys']);
          }
          if (typeof StageBridge !== 'undefined') {
            StageBridge.pushBurstFx('vfx_arcane_singularity', 7.6, 1, { size: 96, maxAge: 22, rotSpeed: -0.25 });
            StageBridge.pushBurstFx('vfx_meteor_fireball', 7.7, 1, { size: 88, maxAge: 20 });
          }
          pushLog(`司辰秘术师【奇点极限过载】：熔炉冲破临界点引发超新星坍缩 (${starDmg} 全屏火物伤)！`, 'text-orange-300 font-bold');
        }
      } else if (Game.combat.tick % 14 === 0) {
        if (arcDocLive !== 'B' && this.arcaneHeat >= 60 && this.arcaneHeat <= 74) {
          // 路线A恒温惯性：处于黄金温区中心时缓慢保温，减少无谓掉温
          this.arcaneHeat = Math.max(58, this.arcaneHeat - 1);
        } else {
          this.arcaneHeat = Math.max(18, this.arcaneHeat - 2);
        }
      }
    }
    // 死灵钢铁石魔独立攻击帧
    if (sl.ironGolem && Game.combat.tick % 18 === 0 && aliveEnemies[0]) {
      const target = aliveEnemies[0];
      const enigmaFocus = (heroStats.teleport_oskill || 0) > 0 ? 1.24 : 1.0;
      const sumMult = (1 + (heroStats.summon_pack_power_pct || 0) / 130) * enigmaFocus;
      let gDmg = Math.max(16, Math.round(220 * entityPowerScale * sumMult));
      if (Math.random() * 100 < (sl.ironGolem.cbPct || 30)) {
        const cbDiv = target.isUber ? 28 : (target.isBoss ? 18 : 10);
        gDmg += Math.min(Math.floor(target.maxHp * 0.05), Math.floor(target.hp / cbDiv));
      }
      dealKernelMitigated(target, gDmg, 'phys');
    }

    if ((Game.combat.shadowFadeTicks || 0) > 0) Game.combat.shadowFadeTicks -= 1;
    if ((Game.combat.feralRageTicks || 0) > 0) Game.combat.feralRageTicks -= 1;
    const activeDocNow = getActiveDoctrineCode();
    const curHeroActSkill = Game.combat.hero.skillKind || 'light_bolt';
    const isHeroUnarmedNow = curHeroActSkill === 'unarmed_strike';
    const isHeroWeaponEligibleForAct = !isHeroUnarmedNow && isMasteryRouteWeaponSatisfied(
      sl.primaryMastery,
      activeDocNow,
      Game.equipped?.weapon || null
    );

    // 第5专精【圣堂裁决官】— Core-Sim v2 解耦版：环绕容量、碰撞频率与盾击压碎完全消费标准化机制属性，零职业名私货！
    if (sl.primaryMastery === 'holy_crusader') {
      if (activeDocNow === 'B') {
        this.orbitingHammers = 0;
        if (isHeroWeaponEligibleForAct && Game.combat.hero.state === 'casting' && Game.combat.hero.elapsed === Game.combat.hero.actionF) {
          this.smiteCounter = (this.smiteCounter || 0) + 1;
          if (this.smiteCounter >= 3 && aliveEnemies[0]) {
            this.smiteCounter = 0;
            const bossTarget = aliveEnemies[0];
            // Smite procCoeff = 0.95, capped at 85% * 0.95, CB chunk capped at 6.0x direct hit
            const cbRate = Math.min(85, (heroStats.crushing_blow_pct || 0) + 20) * 0.95;
            const eqW = Game.equipped?.weapon;
            const avgWep = (eqW && eqW.identified && !eqW.ethBroken && Array.isArray(eqW.weaponDamage))
              ? Math.round((eqW.weaponDamage[0] + eqW.weaponDamage[1]) * 0.5)
              : 0;
            const smiteGrief = Math.min(450, heroStats.flat_grief_damage || 0) * 0.55;
            const smiteEd = 1 + Math.min(1000, heroStats.enhanced_damage_pct || 0) / 520;
            const baseSmiteHit = Math.max(28, Math.round((460 + avgWep + smiteGrief) * entityPowerScale * smiteEd));
            let smiteDmg = baseSmiteHit;
            if (Math.random() * 100 < cbRate) {
              const cbDiv = bossTarget.isUber ? 36 : (bossTarget.isBoss ? 24 : 10);
              smiteDmg += Math.min(Math.round(baseSmiteHit * 6.0), Math.floor(bossTarget.hp / cbDiv));
              StageBridge.pushBurstFx('vfx_holy_consecration', 7.3, 1, { size: 74, maxAge: 16 });
              StageBridge.pops.push({ text: '神圣盾击CB!', x: 7.3, lane: 1, color: '#fde047', ttl: 28 });
            }
            dealKernelMitigated(bossTarget, smiteDmg, null);
          }
        }
      } else {
        this.smiteCounter = 0;
        const maxHam = 5 + Math.max(0, Math.min(4, Math.floor(heroStats.orbit_capacity_bonus || 0)));
        if (isHeroWeaponEligibleForAct && Game.combat.hero.state === 'casting' && Game.combat.hero.elapsed === Game.combat.hero.actionF) {
          this.orbitingHammers = Math.min(maxHam, (this.orbitingHammers || 0) + 1);
        } else if (this.orbitingHammers > maxHam) {
          this.orbitingHammers = maxHam;
        }
        const hastePct = Math.min(35, Math.max(0, heroStats.construct_tick_haste_pct || 0));
        const hitPeriod = Math.max(7, Math.round(10 / (1 + hastePct / 100)));
        if (this.orbitingHammers > 0 && Game.combat.tick % hitPeriod === 0) {
          const loneHammerFocus = aliveEnemies.length === 1 ? 1.32 : 1.0;
          const effOrbitFactor = Math.min(5, this.orbitingHammers) + Math.max(0, this.orbitingHammers - 5) * 0.45;
          const hBase = Math.max(12, Math.round(148 * entityPowerScale * loneHammerFocus * effOrbitFactor));
          for (const e of aliveEnemies) {
            const riHam = calcEnemyEffectiveLightRes(e, heroStats, mercStats, 'magic');
            if (!riHam.immune) {
              damageEnemy(e, Math.max(1, Math.floor(hBase * (1 - riHam.res / 100))), heroStats);
            }
          }
        }
      }
    }

    // 第6专精【夜帷刺客】— Core-Sim v2 解耦版：额外踢击消费 `finisher_extra_strikes`，哨卫频率与尸爆消费 `construct_tick_haste_pct` / `corpse_blast_amp_pct`！
    if (sl.primaryMastery === 'shadow_assassin') {
      if (activeDocNow === 'B') {
        this.activeSentries = 0;
        this.trapOverloadCharges = 0;
        const gambitFinisherOn = Array.isArray(Game.gambits) && Game.gambits.some((g: any) => g && g.kind === 'static_field' && g.enabled);
        if (isHeroWeaponEligibleForAct && !gambitFinisherOn && Game.combat.hero.skillKind !== 'static_field' && Game.combat.hero.state === 'casting' && Game.combat.hero.elapsed === Game.combat.hero.actionF) {
          if (this.martialCharges >= 3) {
            const preserveAutoPct = Math.min(85, heroStats.ks_charge_preserve_pct || 0);
            const preservedAuto = preserveAutoPct > 0 && Math.random() * 100 < preserveAutoPct;
            if (!preservedAuto) {
              this.martialCharges = 0;
            } else if (typeof StageBridge !== 'undefined') {
              StageBridge.pops.push({ text: '★马赛克保球×3!', x: 5.9, lane: 0, color: '#5eead4', ttl: 20 });
            }
            const kicks = 4 + Math.max(0, Math.min(2, Math.floor(heroStats.finisher_extra_strikes || 0)));
            const kickCbProb = Math.min(0.85, Math.max(0, (heroStats.crushing_blow_pct || 20) / 100)) * 0.24;
            const target = aliveEnemies[0];
            if (target) {
              let totalKick = 0;
              for (let k = 0; k < kicks; k++) {
                const baseKd = Math.max(16, Math.round(330 * pScale));
                let kd = baseKd;
                if (Math.random() < kickCbProb) {
                  const cbDiv = target.isUber ? 36 : (target.isBoss ? 24 : 10);
                  kd += Math.min(Math.round(baseKd * 6.0), Math.floor(target.hp / cbDiv));
                }
                totalKick += kd;
              }
              const dealtKick = dealKernelMitigated(target, totalKick, null);
              if (dealtKick > 0 && Game.combat.hero.hp > 0) {
                const clawSiphon = Math.max(12, Math.round(Game.combat.hero.maxHp * 0.08) + Math.floor(dealtKick * ((heroStats.life_leech_pct || 6) / 320)));
                Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + clawSiphon);
              }
              StageBridge.pushBurstFx('vfx_phoenix_dragon_claw', 7.2, 1, { size: 78, maxAge: 18, rotSpeed: 0.08 });
              StageBridge.pops.push({ text: `双龙爪×${kicks}!`, x: 7.2, lane: 1, color: '#f97316', ttl: 28 });
              if (typeof ItemProcRuntime !== 'undefined') {
                const survAuto = aliveEnemies.filter(x => x.hp > 0);
                if (survAuto.length > 0) ItemProcRuntime.onHeroActionHit('martial_finisher', true, survAuto, heroStats, mercStats);
              }
            }
          }
        }
      } else {
        this.martialCharges = 0;
        const hastePct = Math.min(35, Math.max(0, heroStats.construct_tick_haste_pct || 0));
        const sentryPeriod = Math.max(9, Math.round(13 / (1 + hastePct / 100)));
        if (this.activeSentries > 0 && Game.combat.tick % sentryPeriod === 0 && aliveEnemies.length > 0) {
          this.sentryLaserFrames = 4;
          const loneSentryFocus = aliveEnemies.length === 1 ? 1.34 : 1.0;
          const syncBoost = (1 + (heroStats.summon_pack_power_pct || 0) / 120) * (1 + Math.min(0.85, (heroStats.martial_sentry_sync_pct || 0) / 190));
          for (const e of aliveEnemies) {
            e.lowerResistTicks = Math.max(e.lowerResistTicks || 0, 120);
            const ri = calcEnemyEffectiveLightRes(e, heroStats, mercStats);
            if (!ri.immune) {
              const sDmg = Math.max(1, Math.floor((135 * entityPowerScale * this.activeSentries * syncBoost * loneSentryFocus) * (1 - ri.res / 100)));
              damageEnemy(e, sDmg, heroStats);
            }
          }
          // 亡者守卫（Death Sentry）：消费通用 `corpse_blast_amp_pct` 词缀
          if (this.corpsesOnStage > 0 && aliveEnemies.length > 0) {
            this.corpsesOnStage -= 1;
            const corpseAmp = 1 + Math.min(0.60, Math.max(0, heroStats.corpse_blast_amp_pct || 0) / 100);
            const pct = 0.17 * corpseAmp;
            if ((heroStats.corpse_blast_amp_pct || 0) >= 15) {
              this.trapOverloadCharges = Math.min(3, (this.trapOverloadCharges || 0) + 1);
            }
            StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.9, 1, { size: 84, maxAge: 20 });
            StageBridge.pops.push({ text: '亡者尸爆!', x: 8.0, lane: 0, color: '#f97316', ttl: 30 });
            for (const e of aliveEnemies) {
              const ceDmg = Math.min(Math.round(8500 * pScale), Math.max(Math.round(85 * pScale), Math.floor(e.maxHp * pct * 0.45)));
              dealKernelMitigated(e, ceDmg, ['phys', 'fire']);
            }
          }
        }
      }
    }

    const secDocLive = heroStats.sec_doctrine || 'A';
    const secManifestLive = Boolean(heroStats.sec_manifested);

    // 第7专精【朔风游侠】本命女武神（仅主修游侠常驻；副修游侠 0~17 点严格零女武神，满 18 点走下方统一显化注册表！）
    if (sl.primaryMastery === 'valkyrie_ranger' && Game.combat.tick % 16 === 0 && aliveEnemies[0]) {
      const vTarget = aliveEnemies[0];
      const baseVDmg = Math.max(12, Math.round(380 * pScale * (1 + (heroStats.summon_pack_power_pct || 0) / 130) * ((heroStats.teleport_oskill || 0) > 0 ? 1.24 : 1.0)));
      let vDmg = baseVDmg;
      if (Math.random() < 0.28) {
        const cbDiv = vTarget.isUber ? 36 : (vTarget.isBoss ? 24 : 11);
        vDmg += Math.min(Math.round(baseVDmg * 6.0), Math.floor(vTarget.hp / cbDiv));
        StageBridge.pops.push({ text: '†女武神穿刺!', x: 5.2, lane: 0, color: '#fde047', ttl: 22 });
      }
      dealKernelMitigated(vTarget, vDmg, 'phys');
    }

    // 第8专精【荒野古祭司】本命狼熊兽群（仅主修德鲁伊常驻；副修德鲁伊 0~17 点严格零兽群，满 18 点走下方统一显化注册表！）
    if (sl.primaryMastery === 'primal_druid' && Game.combat.tick % 14 === 0 && aliveEnemies[0]) {
      const pTarget = aliveEnemies[0];
      if (pTarget.regenPerTick > 0 || (heroStats.open_wounds_chance_pct || 0) >= 20) {
        pTarget.openWoundsTicks = Math.max(pTarget.openWoundsTicks || 0, 120);
      }
      const basePackDmg = Math.max(14, Math.round(380 * entityPowerScale * (1 + (heroStats.summon_pack_power_pct || 0) / 120)));
      let packDmg = basePackDmg;
      if (Math.random() * 100 < 30) {
        const cbDiv = pTarget.isUber ? 36 : (pTarget.isBoss ? 24 : 10);
        packDmg += Math.min(Math.round(basePackDmg * 6.0), Math.floor(pTarget.hp / cbDiv));
        pTarget.elapsed = Math.max(0, pTarget.elapsed - pTarget.totalF * 0.35);
        StageBridge.pops.push({ text: '❖灰熊重拍CB!', x: 6.1, lane: 2, color: '#4ade80', ttl: 24 });
      }
      for (const e of aliveEnemies.slice(0, 2)) {
        dealKernelMitigated(e, packDmg, 'phys');
      }
      if ((heroStats.mi_storm_wolf_chain || 0) > 0) {
        const wolfBolt = Math.max(22, Math.round(packDmg * 0.68));
        for (const em of aliveEnemies.slice(0, 4)) dealKernelMitigated(em, wolfBolt, 'light');
        if (typeof StageBridge !== 'undefined') {
          StageBridge.pushBurstFx('vfx_lightning_arc', 7.3, 1, { size: 76, maxAge: 14 });
          StageBridge.pops.push({ text: '⚡雷狼憎恨链!', x: 6.4, lane: 2, color: '#7dd3fc', ttl: 20 });
        }
      }
    }

    // Core-Sim v2 声明式 18 点【二阶战场显化】统一执行管线（零职业名硬编码，自动支持全 16 副修及未来第 9+ 新职业！）
    if (secManifestLive && sl.secondaryMastery && sl.secondaryMastery !== sl.primaryMastery && aliveEnemies.length > 0) {
      const secDocV2Here = getSecondaryDoctrineV2(sl.secondaryMastery, secDocLive);
      const mfSpec = secDocV2Here.manifestation;
      if (Game.combat.tick > 0 && Game.combat.tick % Math.max(12, mfSpec.tickPeriod) === 0) {
        const ksAuxMult = calcKeystoneSynergyAuxMultiplier(heroStats.keystone_synergy_pct || 0);
        const summonMult = 1 + Math.max(0, heroStats.summon_pack_power_pct || 0) / 160;
        const pulseRaw = Math.max(18, Math.round(mfSpec.basePulsePower * pScale * ksAuxMult * summonMult));
        const elemKeys = Object.keys(mfSpec.elementWeights);
        const elemArg = elemKeys.length > 1 ? elemKeys : (elemKeys[0] || secDocV2Here.conversionElement);
        for (const em of aliveEnemies.slice(0, Math.max(1, mfSpec.targetCap))) {
          dealKernelMitigated(em, pulseRaw, elemArg);
        }
      }
    }

    // Core-Sim v2 第 5 主动槽 (`oskill` 装备跨职技能) 实时 25fps Gambit 自动调度与切手防火墙
    this.stepFifthSlotOskill(aliveEnemies, heroStats, mercStats, dealKernelMitigated);

    // v50：35% 副专精第4节点【跨界主动支援技 (16流派全功能随等级单调成长 · 零等级倒挂)】
    const secRank = heroStats.sec_cross_skill_rank || 0;
    const secSumActive = Math.min(24, sl.charBuild && Array.isArray(sl.charBuild.secSkills) ? sl.charBuild.secSkills.reduce((a, b) => a + (b || 0), 0) : 0);
    const crossProf = calcSecondaryCrossSkillProfile(sl.secondaryMastery, secDocLive, secRank, secSumActive, heroStats, sl.level || 85);
    if (crossProf.active && aliveEnemies.length > 0) {
      if (Game.combat.tick > 0 && Game.combat.tick % crossProf.periodTicks === 0) {
        const { baseCross, spec, effRank } = crossProf;
        const secKey = sl.secondaryMastery;
        const lead = aliveEnemies[0];
        const hitDmg = Math.max(20, Math.round(baseCross * spec.dmgMult));
        // Declarative Core-Sim v2 `crossSkill.weaken` (e.g., Penitent Sec A Ironwall Cry: 15% for 50 ticks, 0.5x on Boss/Uber, max-merged up to 25%)
        const v2CrossSpec = getSecondaryDoctrineV2(secKey, secDocLive)?.crossSkill;
        if (v2CrossSpec?.weaken) {
          for (const em of aliveEnemies) {
            em.weakenTicks = Math.max(em.weakenTicks || 0, v2CrossSpec.weaken.durationTicks);
            em.weakenPct = v2CrossSpec.weaken.pct;
            em.weakenBossEff = v2CrossSpec.weaken.bossEffectiveness;
          }
        }
        if (secKey === 'storm_sorcery') {
          const sElem = secDocLive === 'B' ? ['cold', 'fire'] : 'light';
          for (const em of aliveEnemies) {
            em.elapsed = Math.max(-10, em.elapsed - em.totalF * spec.slowFrac);
            dealKernelMitigated(em, hitDmg, sElem);
          }
          StageBridge.pushBurstFx(secDocLive === 'B' ? 'vfx_frozen_orb' : 'vfx_static_storm_shield', 7.4, 1, { size: 80, maxAge: 18, rotSpeed: 0.18, squashY: 0.65 });
          StageBridge.pops.push({ text: secDocLive === 'B' ? `◆极寒新星 Lv.${effRank}!` : `◇感电雷环 Lv.${effRank}!`, x: 6.8, lane: 1, color: '#7dd3fc', ttl: 22 });
        } else if (secKey === 'necrotic_artifice') {
          if (secDocLive === 'A') {
            for (const em of aliveEnemies) dealKernelMitigated(em, hitDmg, 'magic');
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            StageBridge.pushBurstFx('vfx_bone_spear', 7.4, 1, { size: 78, maxAge: 16 });
            StageBridge.pops.push({ text: `‡白骨魂刺 Lv.${effRank}!`, x: 7.2, lane: 1, color: '#cbd5e1', ttl: 22 });
          } else {
            for (const em of aliveEnemies) {
              em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, spec.lrTicks);
              dealKernelMitigated(em, hitDmg, 'poison');
            }
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.5, 1, { size: 78, maxAge: 18 });
            StageBridge.pops.push({ text: `‡蚀骨魂爆 Lv.${effRank}!`, x: 7.2, lane: 2, color: '#bef264', ttl: 22 });
          }
        } else if (secKey === 'horadric_arcanist') {
          if (secDocLive === 'B') {
            for (const em of aliveEnemies) {
              em.elapsed = Math.max(-10, em.elapsed - em.totalF * spec.slowFrac);
              em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, spec.lrTicks);
              dealKernelMitigated(em, hitDmg, ['magic', 'fire']);
            }
            StageBridge.pushBurstFx('vfx_arcane_singularity', 7.6, 1, { size: 84, maxAge: 20, rotSpeed: -0.22 });
            StageBridge.pops.push({ text: `❖引力黑洞 Lv.${effRank}!`, x: 7.1, lane: 1, color: '#e879f9', ttl: 22 });
          } else {
            for (const em of aliveEnemies) {
              em.elapsed = Math.max(-11, em.elapsed - em.totalF * spec.slowFrac);
              dealKernelMitigated(em, hitDmg, 'magic');
            }
            Game.combat.hero.mana = Math.min(Game.combat.hero.maxMana, Game.combat.hero.mana + Math.round(Game.combat.hero.maxMana * (spec.manaPct / 100)));
            StageBridge.pushBurstFx('vfx_arcane_singularity', 7.6, 1, { size: 82, maxAge: 20, rotSpeed: -0.18 });
            StageBridge.pops.push({ text: `❖时空星阵 Lv.${effRank}!`, x: 7.0, lane: 0, color: '#e879f9', ttl: 22 });
          }
        } else if (secKey === 'zealot_penitent') {
          if (secDocLive === 'A') {
            for (const em of aliveEnemies) {
              em.elapsed = Math.max(-8, em.elapsed - em.totalF * spec.slowFrac);
              dealKernelMitigated(em, hitDmg, 'phys');
            }
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            if (Game.combat.merc.hp > 0) Game.combat.merc.hp = Math.min(Game.combat.merc.maxHp, Game.combat.merc.hp + Math.round(Game.combat.merc.maxHp * (spec.mercHealPct / 100)));
            StageBridge.pushBurstFx('vfx_whirlwind_warcry', 6.9, 1, { size: 80, maxAge: 18, rotSpeed: 0.22, squashY: 0.65 });
            StageBridge.pops.push({ text: `❖铁壁战吼 Lv.${effRank}!`, x: 6.5, lane: 1, color: '#fb923c', ttl: 22 });
          } else {
            for (const em of aliveEnemies) {
              em.openWoundsTicks = Math.max(em.openWoundsTicks || 0, spec.owTicks);
              dealKernelMitigated(em, hitDmg, 'phys');
            }
            StageBridge.pushBurstFx('vfx_crimson_cleave', 7.2, 1, { size: 80, maxAge: 18 });
            StageBridge.pops.push({ text: `❖破胆裂甲 Lv.${effRank}!`, x: 6.6, lane: 1, color: '#fb923c', ttl: 22 });
          }
        } else if (secKey === 'holy_crusader') {
          if (secDocLive === 'B') {
            lead.lowerResistTicks = Math.max(lead.lowerResistTicks || 0, spec.lrTicks);
            dealKernelMitigated(lead, hitDmg, 'light');
            StageBridge.pushBurstFx('vfx_fist_of_heavens', 7.4, 1, { size: 78, maxAge: 18 });
            StageBridge.pops.push({ text: `†审判雷枪 Lv.${effRank}!`, x: 7.2, lane: 1, color: '#fde047', ttl: 22 });
          } else {
            dealKernelMitigated(lead, hitDmg, 'magic');
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            if (Game.combat.merc.hp > 0) Game.combat.merc.hp = Math.min(Game.combat.merc.maxHp, Game.combat.merc.hp + Math.round(Game.combat.merc.maxHp * (spec.mercHealPct / 100)));
            StageBridge.pushBurstFx('vfx_holy_consecration', 7.4, 1, { size: 78, maxAge: 18 });
            StageBridge.pops.push({ text: `†天罚圣光 Lv.${effRank}!`, x: 7.1, lane: 0, color: '#fde047', ttl: 22 });
          }
        } else if (secKey === 'shadow_assassin') {
          if (secDocLive === 'B') {
            lead.openWoundsTicks = Math.max(lead.openWoundsTicks || 0, spec.owTicks);
            let burst = hitDmg;
            if (Math.random() * 100 < (spec.cbProcPct || 15)) {
              burst += Math.min(Math.round(baseCross * 1.4), Math.round(lead.hp * (lead.isBoss ? 0.045 : 0.12)));
            }
            dealKernelMitigated(lead, burst, 'phys');
            StageBridge.pushBurstFx('vfx_phoenix_dragon_claw', 7.4, 1, { size: 76, maxAge: 18 });
            StageBridge.pops.push({ text: `†影龙爪破 Lv.${effRank}!`, x: 7.3, lane: 1, color: '#2dd4bf', ttl: 22 });
          } else {
            for (const em of aliveEnemies.slice(0, spec.targets || 2)) {
              em.openWoundsTicks = Math.max(em.openWoundsTicks || 0, spec.owTicks);
              dealKernelMitigated(em, hitDmg, ['fire', 'light']);
            }
            StageBridge.pushBurstFx('vfx_fire_blast_trap', 7.6, 1, { size: 74, maxAge: 18 });
            StageBridge.pops.push({ text: `❖暗影诡雷 Lv.${effRank}!`, x: 7.5, lane: 2, color: '#2dd4bf', ttl: 22 });
          }
        } else if (secKey === 'valkyrie_ranger') {
          if (secDocLive === 'B') {
            for (const em of aliveEnemies) {
              em.lowerResistTicks = Math.max(em.lowerResistTicks || 0, spec.lrTicks);
              dealKernelMitigated(em, hitDmg, 'light');
            }
            StageBridge.pushBurstFx('vfx_lightning_javelin', 7.5, 1, { size: 80, maxAge: 16, rot: 0.35 });
            StageBridge.pushBurstFx('vfx_lightning_arc', 7.6, 1, { size: 74, maxAge: 14 });
            StageBridge.pops.push({ text: `◇裂变雷标 Lv.${effRank}!`, x: 7.1, lane: 1, color: '#7dd3fc', ttl: 22 });
          } else {
            for (const em of aliveEnemies) {
              dealKernelMitigated(em, hitDmg, 'phys');
            }
            StageBridge.pushBurstFx('vfx_golden_arrow_volley', 7.3, 0, { size: 74, maxAge: 16 });
            StageBridge.pops.push({ text: `†穿云齐射 Lv.${effRank}!`, x: 6.9, lane: 0, color: '#fbbf24', ttl: 22 });
          }
        } else if (secKey === 'primal_druid') {
          if (secDocLive === 'A') {
            for (const em of aliveEnemies) {
              em.elapsed = Math.max(-10, em.elapsed - em.totalF * spec.slowFrac);
              dealKernelMitigated(em, hitDmg, 'cold');
            }
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            StageBridge.pushBurstFx('vfx_primal_tornado', 7.3, 1, { size: 78, maxAge: 18 });
            StageBridge.pops.push({ text: `◆极地冰暴 Lv.${effRank}!`, x: 6.9, lane: 1, color: '#4ade80', ttl: 22 });
          } else {
            lead.openWoundsTicks = Math.max(lead.openWoundsTicks || 0, spec.owTicks);
            dealKernelMitigated(lead, hitDmg, 'phys');
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.round(Game.combat.hero.maxHp * (spec.heroHealPct / 100)));
            StageBridge.pushBurstFx('vfx_crimson_cleave', 7.3, 2, { size: 72, maxAge: 16 });
            StageBridge.pops.push({ text: `❖狂狼扑袭 Lv.${effRank}!`, x: 6.7, lane: 2, color: '#4ade80', ttl: 22 });
          }
        }
      }
    }
  },

  migrateLegacySaveToV26() {
    let changed = false;
    // v55：向老存档已获取的未腐化职业绿装无损补齐 v54 原生宝珠插槽
    if (this.itemsLedger && typeof SET_ITEMS !== 'undefined') {
      for (const it of Object.values<ItemEntity>(this.itemsLedger)) {
        if (it && it.quality === 'set' && it.setItemId && !it.corrupted && (!it.sockets || it.sockets <= 0)) {
          const sDef = SET_ITEMS.find(x => x.id === it.setItemId);
          if (sDef && (sDef.fixedSockets || 0) > 0) {
            const bMax = (BASES[it.baseId] && BASES[it.baseId].maxSoc) || sDef.fixedSockets;
            it.sockets = Math.min(bMax, sDef.fixedSockets);
            if (!Array.isArray(it.socketedJewels)) it.socketedJewels = [];
            if (!Array.isArray(it.socketedRunes)) it.socketedRunes = [];
            changed = true;
          }
        }
      }
    }
    // 1. 将旧存档 D5/D10/D15 三首领地图无缝热升级为完整五幕首领 (D3安姐/D6督瑞尔/D9墨菲/D12暗黑/D15巴尔)，保留当前所在层数进度！
    this.slots.forEach((sl, idx) => {
      if (Array.isArray(sl.dagNodes) && !sl.dagNodes.some(n => n.depth === 3 && n.type === 'boss')) {
        const oldCur = sl.dagNodes.find(n => n.nodeId === sl.currentNodeId);
        const oldDepth = oldCur ? oldCur.depth : 0;
        sl.dagNodes = this.generate15LayerDag(((Date.now() + idx * 131) & 0x7fffffff) || 20262626, sl.difficulty || 'hell');
        const mapped = sl.dagNodes.find(n => n.depth === oldDepth) || sl.dagNodes[0];
        sl.currentNodeId = mapped.nodeId;
        changed = true;
      }
    });
    // 2. 向已有绿装的老存档软核沙盒域（绝不触碰 pioneer 纯净零遗产域）非破坏性补发手套与战靴名器体验装
    const scRealm = 'softcore:standard';
    if (this.realms[scRealm]) {
      const hasGloveBootInSc = Object.values<ItemEntity>(this.itemsLedger).some(it =>
        ((it as any).realmKey || (it as any).realm) === scRealm && ['gloves', 'boots'].includes(BASES[it.baseId]?.slot)
      );
      if (!hasGloveBootInSc) {
        for (const uidKey of ['uniq_magefist', 'uniq_laying_of_hands', 'uniq_dracul', 'uniq_gorerider', 'uniq_wartraveler', 'uniq_sandstorm']) {
          const it = createItemFromUnique(uidKey, true);
          this.registerLedgerItem(it, scRealm, `shared:${scRealm}:stash`);
        }
        changed = true;
      }
      const hasV28CustomInSc = Object.values<ItemEntity>(this.itemsLedger).some(it =>
        ((it as any).realmKey || (it as any).realm) === scRealm && ['uniq_kulle_astrolabe', 'uniq_penitent_bloodblade', 'uniq_inarius_band'].includes(it.uniqueId)
      );
      if (!hasV28CustomInSc) {
        for (const uidKey of ['uniq_kulle_astrolabe', 'uniq_penitent_bloodblade', 'uniq_rathma_clockwork', 'uniq_titans_revenge', 'uniq_phoenix_talon', 'uniq_ravenlore_pelt', 'uniq_inarius_band']) {
          const it = createItemFromUnique(uidKey, true);
          this.registerLedgerItem(it, scRealm, `shared:${scRealm}:stash`);
        }
        changed = true;
      }
    }
    return changed;
  },

  ensureNewMasteryDemoSlots() {
    let added = false;
    const scRealm = 'softcore:standard';
    if (!this.realms[scRealm]) this.realms[scRealm] = this.buildFreshRealm('softcore');

    if (!this.slots.some(s => s.primaryMastery === 'holy_crusader')) {
      const palShield = createItemFromUnique('uniq_hoz', true);
      const palSword = mintRandomRunewordItem('crystal_sword', 4, 'rw_spirit', { ilvl: 45 });
      const palArmor = createItemFromUnique('uniq_vipermagi', true);
      this.registerLedgerItem(palSword, scRealm, 'char:slot_sc_pal4:equipped:weapon');
      this.registerLedgerItem(palShield, scRealm, 'char:slot_sc_pal4:equipped:shield');
      this.registerLedgerItem(palArmor, scRealm, 'char:slot_sc_pal4:equipped:armor');
      this.slots.push({
        slotId: 'slot_sc_pal4', heroName: '乔汉娜', level: 90, realm: 'softcore', seasonId: 'standard',
        primaryMastery: 'holy_crusader', secondaryMastery: 'zealot_penitent',
        isFallenHardcore: false, epitaph: '', sunderEnabled: true,
        ironGolem: null, tpScrolls: 3, activeShrines: [],
        dagNodes: this.generate15LayerDag(20265555), currentNodeId: 'd0_camp'
      });
      added = true;
    }

    if (!this.slots.some(s => s.primaryMastery === 'shadow_assassin')) {
      const sinClaw = createItemFromUnique('uniq_bartuc', true);
      const sinArmor = createItemFromUnique('uniq_vipermagi', true);
      const sinHelm = createItemFromUnique('uniq_griffon', true);
      this.registerLedgerItem(sinClaw, scRealm, 'char:slot_sc_sin5:equipped:weapon');
      this.registerLedgerItem(sinArmor, scRealm, 'char:slot_sc_sin5:equipped:armor');
      this.registerLedgerItem(sinHelm, scRealm, 'char:slot_sc_sin5:equipped:helm');
      this.slots.push({
        slotId: 'slot_sc_sin5', heroName: '娜塔亚', level: 90, realm: 'softcore', seasonId: 'standard',
        primaryMastery: 'shadow_assassin', secondaryMastery: 'necrotic_artifice',
        isFallenHardcore: false, epitaph: '', sunderEnabled: true,
        ironGolem: null, tpScrolls: 3, activeShrines: [],
        dagNodes: this.generate15LayerDag(20267777), currentNodeId: 'd0_camp'
      });
      added = true;
    }
    // 装备库扩充非破坏性补给：确保软核公共大箱子拥有塔·拉夏 5 件套、乔丹之石、蜘蛛之网、4孔连枷(橡树之心底材)、5孔幻化之刃(CTA/悔恨底材)及对应符文！
    const hasTalInLedger = Object.values<ItemEntity>(this.itemsLedger).some(it => it.quality === 'set');
    if (!hasTalInLedger) {
      const scR = this.realms[scRealm];
      for (const [rk, addCnt] of [['rune_18_ko', 2], ['rune_26_vex', 2], ['rune_21_pul', 2], ['rune_27_ohm', 2], ['rune_28_lo', 2], ['rune_14_dol', 2], ['rune_01_el', 2], ['rune_03_tir', 2], ['rune_05_eth', 2], ['rune_13_shael', 2], ['rune_22_um', 2]]) {
        scR.runes[rk] = (scR.runes[rk] || 0) + addCnt;
      }
      // 给 1 号角色直接穿上蜘蛛之网腰带 + 布尔凯索婚戒，并在公共大箱子放入全套 5 件塔·拉夏绿装、乔丹之石、死亡深度、年冠、4孔连枷与5孔幻化之刃
      const arach = createItemFromUnique('uniq_arachnid', true);
      const bk = createItemFromUnique('uniq_bk_ring', true);
      const magefist = createItemFromUnique('uniq_magefist', true);
      const wartrav = createItemFromUnique('uniq_wartraveler', true);
      this.registerLedgerItem(arach, scRealm, 'char:slot_sc_1:equipped:belt_eq');
      this.registerLedgerItem(bk, scRealm, 'char:slot_sc_1:equipped:ring');
      this.registerLedgerItem(magefist, scRealm, 'char:slot_sc_1:equipped:gloves');
      this.registerLedgerItem(wartrav, scRealm, 'char:slot_sc_1:equipped:boots');

      const showcaseItems = [
        createItemFromUnique('uniq_laying_of_hands', true),
        createItemFromUnique('uniq_dracul', true),
        createItemFromUnique('uniq_gorerider', true),
        createItemFromUnique('uniq_sandstorm', true),
        createItemFromUnique('uniq_soj', true),
        createItemFromUnique('uniq_deaths_fathom', true),
        createItemFromUnique('uniq_coa', true),
        createItemFromUnique('uniq_guillaume', true),
        createSocketedBase('flail', 4, 'normal', false),
        createSocketedBase('phase_blade', 5, 'superior', false),
        ...SET_ITEMS.map(si => createItemFromSet(si.id, true))
      ];
      for (const item of showcaseItems) {
        this.registerLedgerItem(item, scRealm, `shared:${scRealm}:stash`);
      }
      Game.grail.sets = new Set(SET_ITEMS.map(x => x.id));
      added = true;
    }

    // v36 非破坏性八大职业专属套装与全流派毕业暗金补给（仅限终局沙盒 standard_softcore 公共大箱子，绝不污染纯净开荒域！）
    const existingScSetIds = new Set(
      Object.values<ItemEntity>(this.itemsLedger)
        .filter(it => it && ((it as any).realmKey || (it as any).realm) === scRealm && it.quality === 'set' && it.setItemId)
        .map(it => it.setItemId)
    );
    for (const si of SET_ITEMS) {
      if (!existingScSetIds.has(si.id)) {
        this.registerLedgerItem(createItemFromSet(si.id, true), scRealm, `shared:${scRealm}:stash`);
        if (Game.grail && Game.grail.sets) Game.grail.sets.add(si.id);
        added = true;
      }
    }
    const existingScUniqIds = new Set(
      Object.values<ItemEntity>(this.itemsLedger)
        .filter(it => it && ((it as any).realmKey || (it as any).realm) === scRealm && it.quality === 'unique' && it.uniqueId)
        .map(it => it.uniqueId)
    );
    for (const uidNew of ['uniq_deaths_web', 'uniq_jade_trap_claw', 'uniq_ribcracker_fury', 'uniq_azurewrath_sanctuary', 'uniq_nightwings_veil']) {
      if (!existingScUniqIds.has(uidNew) && UNIQUES.some(u => u.id === uidNew)) {
        this.registerLedgerItem(createItemFromUnique(uidNew, true), scRealm, `shared:${scRealm}:stash`);
        if (Game.grail && Game.grail.uniques) Game.grail.uniques.add(uidNew);
        added = true;
      }
    }

    // 第7专精【朔风游侠】与第8专精【荒野古祭司】非破坏性档案与专属军械补给（风之力、4孔大院长信心底材、雷泽穿刺腰带、加尔狼头）
    if (!this.slots.some(s => s.primaryMastery === 'valkyrie_ranger')) {
      const wfBow = createItemFromUnique('uniq_windforce', true);
      wfBow.locked = true;
      const razorBelt = createItemFromUnique('uniq_razortail', true);
      const zonArmor = mintRandomRunewordItem('archon_plate', 4, 'rw_fortitude', { quality: 'superior', ilvl: 85 });
      const gmbBase = createSocketedBase('grand_matron_bow', 4, 'superior', false);
      const riftQuiv = createItemFromUnique('uniq_rift_quiver', true);
      this.registerLedgerItem(wfBow, scRealm, 'char:slot_sc_zon6:equipped:weapon');
      this.registerLedgerItem(riftQuiv, scRealm, 'char:slot_sc_zon6:equipped:shield');
      const zonGloves = createItemFromUnique('uniq_laying_of_hands', true);
      const zonBoots = createItemFromUnique('uniq_gorerider', true);
      this.registerLedgerItem(razorBelt, scRealm, 'char:slot_sc_zon6:equipped:belt_eq');
      this.registerLedgerItem(zonGloves, scRealm, 'char:slot_sc_zon6:equipped:gloves');
      this.registerLedgerItem(zonBoots, scRealm, 'char:slot_sc_zon6:equipped:boots');
      this.registerLedgerItem(zonArmor, scRealm, 'char:slot_sc_zon6:equipped:armor');
      this.registerLedgerItem(gmbBase, scRealm, `shared:${scRealm}:stash`);
      this.slots.push({
        slotId: 'slot_sc_zon6', heroName: '弗拉维', level: 91, realm: 'softcore', seasonId: 'standard',
        primaryMastery: 'valkyrie_ranger', secondaryMastery: 'primal_druid',
        isFallenHardcore: false, epitaph: '', sunderEnabled: true,
        ironGolem: null, tpScrolls: 3, activeShrines: [],
        dagNodes: this.generate15LayerDag(20266161), currentNodeId: 'd0_camp'
      });
      added = true;
    }

    if (!this.slots.some(s => s.primaryMastery === 'primal_druid')) {
      const jalalHelm = createItemFromUnique('uniq_jalal', true);
      jalalHelm.locked = true;
      const druHoto = mintRandomRunewordItem('flail', 4, 'rw_hoto', { ilvl: 85 });
      const druTotem = createItemFromUnique('uniq_worldtree_reliquary', true);
      this.registerLedgerItem(jalalHelm, scRealm, 'char:slot_sc_dru7:equipped:helm');
      this.registerLedgerItem(druHoto, scRealm, 'char:slot_sc_dru7:equipped:weapon');
      this.registerLedgerItem(druTotem, scRealm, 'char:slot_sc_dru7:equipped:shield');
      this.slots.push({
        slotId: 'slot_sc_dru7', heroName: '阿尔德', level: 91, realm: 'softcore', seasonId: 'standard',
        primaryMastery: 'primal_druid', secondaryMastery: 'necrotic_artifice',
        isFallenHardcore: false, epitaph: '', sunderEnabled: true,
        ironGolem: null, tpScrolls: 3, activeShrines: [],
        dagNodes: this.generate15LayerDag(20267272), currentNodeId: 'd0_camp'
      });
      added = true;
    }
    // v65《恐怖黎明》五大跨系构建补给：在软核标准沙盒箱补入转伤暗金、原初雷戟、双持净罪手弩、RATA荆棘圣盾、法吸秘典与五幕魔神特绿 MI（绝不影响纯净开荒域！）
    if (!Object.values<ItemEntity>(this.itemsLedger).some((it: any) => it.uniqueId === 'uniq_chillstrife_blade')) {
      const gdArmoryShowcase = [
        createItemFromUnique('uniq_chillstrife_blade', true),
        createItemFromUnique('uniq_venomlash_talon', true),
        createItemFromUnique('uniq_oathfire_greatsword', true),
        createItemFromUnique('uniq_ultos_stormmaul', true),
        createItemFromUnique('uniq_dagallon_purifier', true),
        createItemFromUnique('uniq_thornwall_bastion', true),
        createItemFromUnique('uniq_bloodsigil_codex', true),
        createItemFromUnique('mi_andariel_venomblade', true),
        createItemFromUnique('mi_duriel_frostcarapace', true),
        createItemFromUnique('mi_mephisto_stormpelt', true),
        createItemFromUnique('mi_diablo_hellfire_xbow', true),
        createItemFromUnique('mi_baal_void_orb', true),
        createSocketedBase('primal_thunder_halberd', 4, 'superior', false),
        createSocketedBase('purifier_twin_repeater', 3, 'superior', false)
      ];
      for (const it of gdArmoryShowcase) {
        this.registerLedgerItem(it, scRealm, `shared:${scRealm}:stash`);
      }
      if (this.realms[scRealm] && this.realms[scRealm].jewels) {
        this.realms[scRealm].jewels.jwl_ks_cold_infiltrator = (this.realms[scRealm].jewels.jwl_ks_cold_infiltrator || 0) + 2;
        this.realms[scRealm].jewels.jwl_ks_venom_dervish = (this.realms[scRealm].jewels.jwl_ks_venom_dervish || 0) + 2;
        this.realms[scRealm].jewels.jwl_ks_fire_oath = (this.realms[scRealm].jewels.jwl_ks_fire_oath || 0) + 2;
      }
      added = true;
    }
    // Armory 2.0 非破坏性补给：在软核标准沙盒箱补入原创暗金【灰烬双生圣印】、【末日机括重弩】及新套装与3孔箭袋/魂匣底材（不影响纯净开荒域！）
    if (!Object.values<ItemEntity>(this.itemsLedger).some(it => it.uniqueId === 'uniq_twin_dusk_ring')) {
      const armory2Showcase = [
        createItemFromUnique('uniq_twin_dusk_ring', true),
        createItemFromUnique('uniq_doom_repeater', true),
        createItemFromUnique('uniq_cinder_seer', true),
        createSocketedBase('bladed_quiver', 3, 'superior', false),
        createSocketedBase('worldtree_fetish', 3, 'superior', false),
        createItemFromSet('set_hunt_bow', true),
        createItemFromSet('set_hunt_quiver', true),
        createItemFromSet('set_pack_helm', true),
        createItemFromSet('set_pack_totem', true)
      ];
      for (const it of armory2Showcase) {
        this.registerLedgerItem(it, scRealm, `shared:${scRealm}:stash`);
      }
      added = true;
    }
    // 为软核 1 号教学沙盒角色副手第 II 套武器栏预配【战争召唤 (CTA) + 精神盾】（开箱即可按 X 键测试主副手切枪与常驻 BO 战吼，不影响纯净开荒域！）
    if (!Object.values<ItemEntity>(this.itemsLedger).some(it => (it.ownerScope || '').endsWith(':alt_weapon'))) {
      const ctaSword = mintRandomRunewordItem('phase_blade', 5, 'rw_cta', { quality: 'superior', ilvl: 85, customSuffix: '副手战吼剑' });
      const ctaSpirit = mintRandomRunewordItem('monarch', 4, 'rw_spirit', { ilvl: 85, customSuffix: '副手战吼统盾' });
      this.registerLedgerItem(ctaSword, scRealm, 'char:slot_sc_1:equipped:alt_weapon');
      this.registerLedgerItem(ctaSpirit, scRealm, 'char:slot_sc_1:equipped:alt_shield');
      added = true;
    }
    if (!Object.values<ItemEntity>(this.itemsLedger).some(it => (it.ownerScope || '') === 'char:slot_sc_1:equipped:ring_2')) {
      const secondRing = createItemFromUnique('uniq_soj', true);
      this.registerLedgerItem(secondRing, scRealm, 'char:slot_sc_1:equipped:ring_2');
      added = true;
    }
    // 在软核标准公共箱放入一把【娜吉的解谜秘杖 (69/69 聚气传送)】，供任意无谜团物理/召唤角色挂副手体验聚气飞图与TP救随从！
    if (!Object.values<ItemEntity>(this.itemsLedger).some(it => it.uniqueId === 'uniq_naj_tele_staff')) {
      const najStaff = createItemFromUnique('uniq_naj_tele_staff', true);
      najStaff.curTeleCharges = 69;
      this.registerLedgerItem(najStaff, scRealm, `shared:${scRealm}:stash`);
      added = true;
    }
    return added;
  },

  tryMasteryBlockOrParry(enemy, heroStatsOpt = null) {
    this._lastDefenseWasBlock = false;
    if (!this.initialized) return false;
    const sl = this.getActiveSlot();
    if (!sl) return false;
    const liveHeroSt = heroStatsOpt || getHeroAggregatedStats();
    const popHeroX = StageBridge.liveHeroPos?.x || 2.3;

    // v83 修复 #1：统一读取已按真实持盾状态、盾牌基底、敏捷、角色等级与副修圣堂被动聚合的面板盾牌格挡率（无盾或0面板格挡时严格为 0%，彻底移除写死的 75%/55%/35%）
    const panelShieldBlk = Math.max(0, Math.min(75, liveHeroSt.shield_block_pct || 0));
    if (panelShieldBlk > 0) {
      const hasSacredSpellBlock = sl.primaryMastery === 'holy_crusader' ||
        (sl.secondaryMastery === 'holy_crusader' && (liveHeroSt.sec_allocated_total || 0) >= 6);
      const effShieldBlk = (enemy && enemy.bypassDef)
        ? (hasSacredSpellBlock ? panelShieldBlk * 0.55 : 0)
        : panelShieldBlk;
      if (effShieldBlk > 0 && Math.random() * 100 < effShieldBlk) {
        this._lastDefenseWasBlock = true;
        if (sl.primaryMastery === 'holy_crusader') {
          if (getActiveDoctrineCode() !== 'B') {
            const maxHam = 5 + Math.max(0, Math.min(4, Math.floor(liveHeroSt.orbit_capacity_bonus || 0)));
            this.orbitingHammers = Math.min(maxHam, (this.orbitingHammers || 0) + 1);
          }
          // 兑现【神圣之盾：格挡自动反震圣光新星】机制（8帧内置防高频刷屏冷却，纯魔抗性结算）
          const cBlk = Game.combat;
          if (cBlk && (typeof cBlk._lastBlockNovaTick !== 'number' || cBlk._lastBlockNovaTick > cBlk.tick || (cBlk.tick - cBlk._lastBlockNovaTick) >= 8)) {
            cBlk._lastBlockNovaTick = cBlk.tick;
            const pScaleBlk = calcHeroLevelDamageScale(sl.level || liveHeroSt.heroLevel || 85);
            const overloadBlk = (liveHeroSt.ks_elem_overload || 0) > 0 ? 1.32 : 1.0;
            const novaRaw = Math.max(24, Math.round((210 + (liveHeroSt.rata_flat_damage || 0) * 0.85) * pScaleBlk * overloadBlk));
            const mStBlk = getMercAggregatedStats();
            for (const em of (cBlk.enemies || []).filter((x: any) => x && x.hp > 0).slice(0, 3)) {
              const mrBlk = calcSkillMitigatedDamage(em, novaRaw, liveHeroSt, mStBlk, 'magic');
              if (!mrBlk.immune && mrBlk.dmg > 0) damageEnemy(em, mrBlk.dmg, liveHeroSt, true);
            }
          }
          if ((liveHeroSt.corpse_blast_amp_pct || 0) > 0 && this.corpsesOnStage > 0) {
            this.corpsesOnStage -= 1;
            Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.floor(Game.combat.hero.maxHp * 0.1));
          }
          if ((liveHeroSt.open_wounds_chance_pct || 0) >= 15 && enemy && enemy.regenPerTick > 0) {
            enemy.openWoundsTicks = 100;
          }
          StageBridge.pops.push({ text: '圣盾格挡·圣光反震!', x: popHeroX, lane: 1, color: '#fde047', ttl: 20 });
        } else {
          StageBridge.pops.push({ text: '盾牌格挡!', x: popHeroX, lane: 1, color: '#e3c678', ttl: 18 });
        }
        SoundFx.socketClink();
        return true;
      }
    }
    // 夜帷刺客【十字双爪武器格挡 (Weapon Block)】与荆棘苦修者【亚瑞特双刃招架】：真实读取双持状态！
    const wepBlkPct = liveHeroSt.weapon_block_pct || 0;
    if (wepBlkPct > 0 && !enemy.isUber) {
      const canParryThis = liveHeroSt.dual_wield_mode === 'dual_claw' || !enemy.bypassDef;
      if (canParryThis && Math.random() * 100 < wepBlkPct * 0.72) {
        this._lastDefenseWasBlock = true;
        if (liveHeroSt.dual_wield_mode === 'dual_claw') {
          StageBridge.pops.push({ text: '🗡十字双爪格挡!', x: popHeroX, lane: 1, color: '#5eead4', ttl: 19 });
        } else if (liveHeroSt.dual_wield_mode === 'dual_xbow') {
          StageBridge.pops.push({ text: '🏹双弩滑步侧闪!', x: popHeroX, lane: 1, color: '#fde68a', ttl: 19 });
        } else {
          if (Game.combat) Game.combat.penitentRage = Math.min(100, (Game.combat.penitentRage || 0) + 8);
          StageBridge.pops.push({ text: '⚔双刃招架+8怒!', x: popHeroX, lane: 1, color: '#fbbf24', ttl: 19 });
        }
        SoundFx.socketClink();
        return true;
      }
    }
    // 荆棘苦修者双手重兵【亚瑞特铁骨招架】：握持双手重刃/战戟无法双刃招架或持盾时，提供 26% 铁骨卸力格挡并激增 +8 怒气
    if (sl.primaryMastery === 'zealot_penitent' && wepBlkPct <= 0 && !enemy.isUber && Math.random() * 100 < 26) {
      this._lastDefenseWasBlock = true;
      if (Game.combat) Game.combat.penitentRage = Math.min(100, (Game.combat.penitentRage || 0) + 8);
      StageBridge.pops.push({ text: '⚔铁骨重刃卸力+8怒!', x: popHeroX, lane: 1, color: '#fb923c', ttl: 18 });
      return true;
    }
    // 朔风游侠【闪避三连】：主修 38%，副修严格读取已投入节点聚合出的 `liveHeroSt.dodge_pct`（0点严格为 0%！）
    const dodgePct = typeof liveHeroSt.dodge_pct === 'number'
      ? liveHeroSt.dodge_pct
      : (sl.primaryMastery === 'valkyrie_ranger' ? 38 : 0);
    if (dodgePct > 0 && Math.random() * 100 < dodgePct) {
      StageBridge.pops.push({ text: '闪避三连!', x: popHeroX, lane: 1, color: '#fde68a', ttl: 18 });
      return true;
    }
    // 荒野古祭司【活体兽群护主拦截】：主修 36%，副修严格读取已投入节点聚合出的 `liveHeroSt.pack_intercept_pct`（0点严格为 0%！）
    const packInterceptPct = typeof liveHeroSt.pack_intercept_pct === 'number'
      ? liveHeroSt.pack_intercept_pct
      : (sl.primaryMastery === 'primal_druid' ? 36 : 0);
    if (packInterceptPct > 0 && Math.random() * 100 < packInterceptPct) {
      StageBridge.pops.push({ text: '狼熊兽群护主!', x: 5.5, lane: 2, color: '#4ade80', ttl: 20 });
      return true;
    }
    return false;
  },

  onEnemySlain(enemy, heroStats) {
    const sl = this.getActiveSlot();
    if (!sl) return;
    const currNode = this.getCurrentDagNode();
    if (enemy.isBoss && currNode) {
      currNode.cleared = true;
      const diffNow = ensureSlotDifficultyFields(sl);
      const wpState = ensureSlotWaypointFields(sl);
      const bossAct = Math.min(5, Math.max(1, currNode.act || Math.ceil((currNode.depth || 3) / 3)));
      if (!sl.unlockedActsByDiff[diffNow.id].includes(bossAct)) {
        sl.unlockedActsByDiff[diffNow.id].push(bossAct);
        sl.unlockedActsByDiff[diffNow.id].sort((a, b) => a - b);
        pushLog(`✦【古路点点亮】已解锁【${diffNow.name}·第${bossAct}幕】全部直传刷宝地标！可随时切换至【古路点直传】定向速刷。`, 'text-sky-300 font-bold');
        showToast(`已点亮 ${diffNow.name}·第${bossAct}幕 古路点直传！`, 'gold');
      }
      if (wpState.mode !== 'waypoint') {
        pushLog(`已击溃守关魔神！当前节点【${currNode.name}】已解锁 100% 完美撤离传送门！`, 'text-emerald-300 font-bold');
      }
      const qr = ensureSlotQuestRewards(sl);
      if (currNode.depth === 3 && !qr.completed.includes(`${diffNow.id}:d3`)) {
        qr.completed.push(`${diffNow.id}:d3`);
        qr.akaraAllStats = (qr.akaraAllStats || 0) + 5;
        const hSt = getHeroAggregatedStats();
        Game.combat.hero.maxHp = hSt.maxHp;
        Game.combat.hero.maxMana = hSt.maxMana;
        Game.combat.hero.hp = hSt.maxHp;
        Game.combat.hero.mana = hSt.maxMana;
        SoundFx.levelUpChime();
        pushLog(`🕯️【${diffNow.name}第一幕首通赐福 · 修道院净罪礼赞】阿卡拉赐予永久【+5 全属性 (力/敏/体/精)】并回满状态！`, 'q-unique font-bold');
        showToast(`${diffNow.name} 第一幕首通赐福：永久 +5 全属性！`, 'gold');
      } else if ((currNode.depth === 6 || currNode.depth === 5) && !qr.completed.includes(`${diffNow.id}:d5`)) {
        qr.completed.push(`${diffNow.id}:d5`);
        qr.bonusSkillPts = (qr.bonusSkillPts || 0) + 1;
        SoundFx.levelUpChime();
        pushLog(`📜【${diffNow.name}第二幕首通赐福 · 拉达曼特技能古卷】永久获得【+1 专精技能点】（可按 [C] 立即分配）！`, 'q-unique font-bold');
        showToast(`${diffNow.name} 第二幕首通赐福：永久获得 +1 专精技能点！`, 'gold');
      } else if ((currNode.depth === 9 || currNode.depth === 10) && !qr.completed.includes(`${diffNow.id}:d10`)) {
        qr.completed.push(`${diffNow.id}:d10`);
        qr.bonusBaseLife = (qr.bonusBaseLife || 0) + 20;
        const hSt = getHeroAggregatedStats();
        Game.combat.hero.maxHp = hSt.maxHp;
        Game.combat.hero.hp = hSt.maxHp;
        SoundFx.levelUpChime();
        pushLog(`🐦【${diffNow.name}第三幕首通赐福 · 库拉斯特黄金鸟】艾柯的翡翠药剂生效：永久增加【+20 基础最大生命】（受 CTA 与橡木乘算放大）！`, 'q-unique font-bold');
        showToast(`${diffNow.name} 第三幕首通赐福：黄金鸟永久 +20 基础生命！`, 'gold');
      } else if (currNode.depth === 12 && !qr.completed.includes(`${diffNow.id}:d12`)) {
        qr.completed.push(`${diffNow.id}:d12`);
        qr.bonusSkillPts = (qr.bonusSkillPts || 0) + 1;
        Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + 25;
        SoundFx.levelUpChime();
        pushLog(`🔥【${diffNow.name}第四幕首通赐福 · 绝望平原救赎】泰瑞尔赐予永久【+1 专精技能点】与【奥术粉尘 ×25】！`, 'q-unique font-bold');
        showToast(`${diffNow.name} 第四幕首通赐福：永久 +1 专精技能点 & +25 奥术粉尘！`, 'gold');
      } else if (currNode.depth === 15 && !qr.completed.includes(`${diffNow.id}:d15`)) {
        qr.completed.push(`${diffNow.id}:d15`);
        qr.anyaAllRes = (qr.anyaAllRes || 0) + 10;
        qr.larzukVouchers = (qr.larzukVouchers || 0) + 1;
        pushLog(`❄️【${diffNow.name}首通任务赐福 · 安雅抗性卷轴 & 拉苏克礼赞】马拉赠予永久【+10% 全抗卷轴】，拉苏克赠予【免费满孔任务券 ×1】！`, 'text-sky-300 font-bold');
      }
      if (currNode.depth === 15) {
        const diffSpec = ensureSlotDifficultyFields(sl);
        const bonusGold = diffSpec.id === 'hell' ? 95000 : (diffSpec.id === 'nightmare' ? 42000 : 18000);
        Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + bonusGold;
        if (!sl.clearedDifficulties.includes(diffSpec.id)) {
          sl.clearedDifficulties.push(diffSpec.id);
          sl.honorTitle = diffSpec.titleReward;
          Game.atlasPoints += 2;
          if (diffSpec.id === 'normal' && !sl.unlockedDifficulties.includes('nightmare')) {
            sl.unlockedDifficulties.push('nightmare');
            SoundFx.levelUpChime();
            pushLog(`🏆【普通难度终章首通】击败巴尔荣膺称号【${diffSpec.titleReward}】！已正式解锁【噩梦难度 (Nightmare · Lv.36-70)】与首通奖金 +${bonusGold.toLocaleString()} 金币！`, 'q-unique font-bold');
            showToast(`恭喜首通普通难度！已解锁【噩梦难度 Nightmare】晋升石碑！`, 'gold');
          } else if (diffSpec.id === 'nightmare' && !sl.unlockedDifficulties.includes('hell')) {
            sl.unlockedDifficulties.push('hell');
            SoundFx.levelUpChime();
            pushLog(`🏆【噩梦难度终章首通】击败巴尔荣膺称号【${diffSpec.titleReward}】！已正式解锁【地狱难度 (Hell · 破免板/恐怖地带/红门三钥开放)】与首通奖金 +${bonusGold.toLocaleString()} 金币！`, 'q-unique font-bold');
            showToast(`恭喜首通噩梦难度！已解锁【地狱难度 Hell】终局深渊！`, 'gold');
          } else {
            SoundFx.levelUpChime();
            pushLog(`👑【地狱终局登顶】毁灭之王巴尔伏诛！荣膺最高头衔【${diffSpec.titleReward}】，获凯旋赏金 +${bonusGold.toLocaleString()} 金币与星盘点 +2！`, 'q-unique font-bold');
            showToast(`地狱终章凯旋！获封【${diffSpec.titleReward}】与 +${bonusGold.toLocaleString()} 金币！`, 'gold');
          }
        } else if (sl.battleTrackMode !== 'waypoint') {
          pushLog(`★ D15 终章巴尔周目讨伐完成：额外获得凯旋赏金 +${bonusGold.toLocaleString()} 金币！可点击下方凯旋传送门满载入库并开启新轮次。`, 'text-amber-300 font-bold');
        }
      }
    } else if (currNode && Game.combat.enemies.every(x => x.hp <= 0)) {
      currNode.cleared = true;
    }

    // 尸体生成与【骸骨避雷针】/【苦修挖尸二次TC】（v67 修复：严格遵守当前难度 diffSpec.maxRuneOrder 与真实掉落权重，杜绝普通难度挖出 30# 贝！）
    this.corpsesOnStage = Math.min(6, this.corpsesOnStage + 1);
    const diffSpecHork = getActiveDifficultySpec();
    if (sl.primaryMastery === 'zealot_penitent' && (enemy.isElite || enemy.isBoss || Math.random() < 0.24)) {
      this.corpsesOnStage = Math.max(0, this.corpsesOnStage - 1);
      StageBridge.horkBeamFrames = 24;
      StageBridge.pops.push({ text: '挖尸双抽TC!', x: 8.1, lane: 1, color: '#fbbf24', ttl: 32 });
      const horkRuneProb = (enemy.isElite || enemy.isBoss) ? 0.045 : 0.009;
      if (Math.random() < horkRuneProb) {
        const allowedHorkRunes = RUNES.filter(x => x.order <= (diffSpecHork.maxRuneOrder || 12));
        const pickedRune = rollWeightedRuneFromPool(allowedHorkRunes);
        if (pickedRune) {
          Game.drawer.runes[pickedRune.id] = (Game.drawer.runes[pickedRune.id] || 0) + 1;
          Game.grail.runes.add(pickedRune.id);
          SoundFx.runeDrop(pickedRune.order);
          pushLog(`苦修特权【圣物搜刮(Find Item)】搜刮尸骸寻获符文：【${pickedRune.name}】！`, 'q-rune font-bold');
        }
      }
      if ((heroStats?.corpse_blast_amp_pct || 0) > 0) {
        Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp + Math.floor(Game.combat.hero.maxHp * 0.12));
      }
    }
    // Core-Sim v2: 18 点显化击杀联动（仅消费通用 `corpse_blast_amp_pct` 词缀；已按定稿取消苦修 A 副修剖尸打宝生态位！）
    if (heroStats && heroStats.sec_manifested && !this._inSecManifestKillProc && this._lastSecManifestKillTick !== Game.combat.tick) {
      if ((heroStats.corpse_blast_amp_pct || 0) >= 15 && sl.primaryMastery !== 'necrotic_artifice' && this.corpsesOnStage > 0) {
        const survivors = (Game.combat?.enemies || []).filter(x => x.hp > 0 && x.uid !== enemy.uid);
        if (survivors.length > 0) {
          this._inSecManifestKillProc = true;
          this._lastSecManifestKillTick = Game.combat.tick;
          try {
            this.corpsesOnStage = Math.max(0, this.corpsesOnStage - 1);
            const pSc = 1 + ((Game.playersCount || 1) - 1) * 0.35;
            StageBridge.pushBurstFx('vfx_poison_corpse_blast', 7.8, 1, { size: 74, maxAge: 16 });
            StageBridge.pops.push({ text: '‡显化·秽血自动引尸!', x: 7.7, lane: 1, color: '#bef264', ttl: 22 });
            const mStKill = getMercAggregatedStats();
            for (const sv of survivors) {
              const ceD = Math.min(Math.round(5200 * pSc), Math.max(24, Math.floor((enemy.maxHp || 120) * 0.14)));
              const mrCe = calcSkillMitigatedDamage(sv, ceD, heroStats, mStKill, ['phys', 'fire']);
              if (!mrCe.immune && mrCe.dmg > 0) damageEnemy(sv, mrCe.dmg, heroStats);
            }
          } finally {
            this._inSecManifestKillProc = false;
          }
        }
      }
    }
  },

  LOCKBOX_CAPACITY: 4,

  rebalanceDualSatchel() {
    const lbCap = this.LOCKBOX_CAPACITY || 4;
    // 仅重算前 lbCap 格保险匣归属，不就地打乱玩家排好的背包顺序
    const topSet = new Set(
      [...Game.bag].sort((a, b) => scoreItemForLockbox(b) - scoreItemForLockbox(a)).slice(0, lbCap)
    );
    Game.bag.forEach(it => {
      it._inLockbox = topSet.has(it);
    });
    if (this.initialized && Game.activeTab === 'battle') {
      this.renderExpeditionAndSlotsUI();
    }
  },

  togglePinLockbox(itemUid) {
    const target = Game.bag.find(x => x.uid === itemUid);
    if (!target) return;
    if (!target._pinnedLockbox) {
      const pinned = Game.bag.filter(x => x._pinnedLockbox);
      if (pinned.length >= (this.LOCKBOX_CAPACITY || 4)) pinned[pinned.length - 1]._pinnedLockbox = false;
      target._pinnedLockbox = true;
      showToast(`已将【${target.identified ? target.displayName : BASES[target.baseId].name}】锁定在 4 格赫拉迪姆保险匣内！`, 'gold');
    } else {
      target._pinnedLockbox = false;
      showToast('已解除保险匣手动锁定（仍按价值优先级自动补位）', 'info');
    }
    this.rebalanceDualSatchel();
    this.syncLedgerScopesAndSave();
  },

  canSacrificeForIronGolem() {
    const sl = this.getActiveSlot();
    return sl && sl.primaryMastery === 'necrotic_artifice' && !sl.isFallenHardcore;
  },

  sacrificeItemToIronGolem(item, loc, idx) {
    const sl = this.getActiveSlot();
    if (!this.canSacrificeForIronGolem()) return;
    if (loc === 'bag') Game.bag.splice(idx, 1);
    else if (loc === 'stash') Game.stash.splice(idx, 1);
    delete this.itemsLedger[item.uid];

    let conv = 0, med = 0, fanat = 0, cb = 25;
    for (const m of (item.modifiers || [])) {
      if (m.stat === 'conviction_aura_lvl') conv += m.value;
      if (m.stat === 'meditation_aura_lvl') med += m.value;
      if (m.stat === 'fanaticism_aura_lvl') fanat += m.value;
      if (m.stat === 'crushing_blow_pct') cb += m.value;
    }
    sl.ironGolem = {
      sourceName: item.displayName,
      convictionLvl: conv,
      meditationLvl: med,
      fanaticismLvl: fanat,
      cbPct: cb,
      hp: 3800 + (item.defense || 200) * 3,
      maxHp: 3800 + (item.defense || 200) * 3
    };
    this.rebalanceDualSatchel();
    this.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`死灵破格特权：永久吞噬【${item.displayName}】铸造出金属【钢铁石魔】(${cb}% CB${conv ? ` · Lv.${conv}信念` : ''})！`, 'text-lime-300 font-bold');
    showToast(`钢铁石魔铸造完成！已继承【${item.displayName}】词缀光环并持久化入档`, 'gold');
  },

  renamingSlotId: null,

  sanitizeHeroName(rawName, fallbackName = '无名先驱') {
    const cleaned = String(rawName || '')
      .replace(/[<>\r\n\t]/g, '')
      .trim()
      .slice(0, 18);
    return cleaned || fallbackName;
  },

  rollLoreNameForMastery(priKey) {
    const pool = {
      storm_sorcery: ['奥尔德林', '伊森德拉', '维斯帕·星陨', '赛琳·雷鸣'],
      necrotic_artifice: ['拉斯玛之影', '莫尔顿', '维克托·铸骨', '卡兰·魂匠'],
      horadric_arcanist: ['佐敦·星轨', '艾德莉亚', '塔·拉夏余脉', '米瑞恩'],
      zealot_penitent: ['布尔凯索之裔', '科力克', '沃尔·血誓', '冈姆·断罪'],
      holy_crusader: ['乔汉娜', '阿卡拉之剑', '卡萨·圣盾', '薇拉·裁决'],
      shadow_assassin: ['娜塔亚', '维拉·夜帷', '辛德拉·残影', '凯拉·毒牙'],
      valkyrie_ranger: ['弗拉维', '卡夏·朔风', '莱娜·穿云', '艾琳·猎魔'],
      primal_druid: ['菲亚克', '乌尔萨·荒野', '托尔·橡木', '布兰·风暴']
    };
    const arr = pool[priKey] || ['奥尔德林', '乔汉娜', '娜塔亚', '弗拉维'];
    return arr[Math.floor(Math.random() * arr.length)];
  },

  renameCharacterSlot(slotId, rawNewName) {
    const target = this.slots.find(s => s.slotId === slotId);
    if (!target) return false;
    const trimmed = String(rawNewName || '').replace(/[<>\r\n\t]/g, '').trim().slice(0, 18);
    if (!trimmed) {
      showToast('角色名号不能为空，请输入 1~18 个字符', 'warn');
      return false;
    }
    const oldName = target.heroName;
    target.heroName = trimmed;
    if (target.isFallenHardcore && typeof target.epitaph === 'string' && oldName) {
      target.epitaph = target.epitaph.replace(oldName, trimmed);
    }
    this.syncLedgerScopesAndSave();
    this.flushToIdb(true);
    this.closeRenameSlotModal();
    this.refreshAllRosterSurfaces();
    if (oldName !== trimmed) {
      showToast(`✎ 已将角色【${oldName}】重命名为【${trimmed}】`, 'gold');
    }
    return true;
  },

  moveCharacterSlot(slotId, dir) {
    const idx = this.slots.findIndex(s => s.slotId === slotId);
    if (idx < 0 || this.slots.length <= 1) return false;
    let targetIdx = idx;
    if (dir === 'top') targetIdx = 0;
    else if (dir === 'up' || dir === -1) targetIdx = Math.max(0, idx - 1);
    else if (dir === 'down' || dir === 1) targetIdx = Math.min(this.slots.length - 1, idx + 1);
    if (targetIdx === idx) return false;

    const [picked] = this.slots.splice(idx, 1);
    this.slots.splice(targetIdx, 0, picked);
    this.syncLedgerScopesAndSave();
    this.flushToIdb(true);
    this.refreshAllRosterSurfaces();
    return true;
  },

  sortCharacterSlots(mode = 'level_desc') {
    if (!Array.isArray(this.slots) || this.slots.length <= 1) {
      showToast('当前角色数量不足 2 位，无需排序', 'info');
      return false;
    }
    const masteryOrder = Object.keys(MASTERY_DEFS);
    const realmWeight = (s) => {
      if (s.isFallenHardcore) return 90;
      const isPure = (s.seasonId || 'standard').startsWith('pioneer');
      if (isPure && s.realm !== 'hardcore') return 10;
      if (isPure && s.realm === 'hardcore') return 20;
      if (!isPure && s.realm !== 'hardcore') return 30;
      return 40;
    };
    this.slots.sort((a, b) => {
      if (Boolean(a.isFallenHardcore) !== Boolean(b.isFallenHardcore)) {
        return a.isFallenHardcore ? 1 : -1;
      }
      if (mode === 'realm_group') {
        const rw = realmWeight(a) - realmWeight(b);
        if (rw !== 0) return rw;
      } else if (mode === 'mastery') {
        const mw = masteryOrder.indexOf(a.primaryMastery) - masteryOrder.indexOf(b.primaryMastery);
        if (mw !== 0) return mw;
      }
      const lvDiff = (b.level || 1) - (a.level || 1);
      if (lvDiff !== 0) return lvDiff;
      const xpDiff = (b.xp || 0) - (a.xp || 0);
      if (xpDiff !== 0) return xpDiff;
      return String(a.heroName || '').localeCompare(String(b.heroName || ''), 'zh-CN');
    });
    this.syncLedgerScopesAndSave();
    this.flushToIdb(true);
    this.refreshAllRosterSurfaces();
    const modeNames = { level_desc: '等级从高到低', realm_group: '赛季域与软硬核分组', mastery: '八大主修会归类' };
    showToast(`⇅ 先驱名册已按【${modeNames[mode] || mode}】重新排序并保存`, 'gold');
    return true;
  },

  refreshAllRosterSurfaces() {
    renderAll();
    getUiHooks().renderCampfireAndCharIfActive();
    getUiHooks().renderArchiveModalIfOpen();
  },

  canAccessSharedStashHere() {
    const sl = this.getActiveSlot();
    if (sl && sl.battleTrackMode === 'waypoint') return true;
    const curr = this.getCurrentDagNode();
    return !curr || curr.depth === 0 || curr.type === 'camp' || curr.type === 'waypoint' || (curr.type === 'boss' && curr.cleared);
  },

  setBattleTrackMode(mode) {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const wpInfo = ensureSlotWaypointFields(sl);
    if (mode === 'waypoint') {
      if (wpInfo.unlockedActs.length === 0) {
        const dSpec = ensureSlotDifficultyFields(sl);
        showToast(`当前【${dSpec.name}】尚未通关任何章节！请先在深渊远征击败 D3 安达利尔点亮第一幕古路点`, 'warn');
        return;
      }
      if (Game.bag.length > 0 && !this.canAccessSharedStashHere()) {
        showToast('当前身处深渊危险裂隙且携有未入库脏包！请先至古路点入库或捏回城卷轴后再切换古路点直传', 'warn');
        return;
      }
      if (Game.bag.length > 0) {
        while (Game.bag.length > 0) {
          const it = Game.bag.shift();
          it._inLockbox = false;
          it._pinnedLockbox = false;
          Game.stash.unshift(it);
        }
        if (Game.autoSortOnDeposit !== false) {
          sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
        }
      }
      sl.battleTrackMode = 'waypoint';
      sl.expeditionStreak = 0;
      ensureSlotWaypointFields(sl);
      this.syncDagToLegacyMapNodes();
      spawnWaveForCurrentNode();
      this.syncLedgerScopesAndSave();
      showToast(`✦ 已切换至【古路点直传速刷】：当前驻留【${this.getCurrentDagNode().name}】，可无限刷宝并随时安全入库`, 'gold');
    } else {
      sl.battleTrackMode = 'expedition';
      this.syncDagToLegacyMapNodes();
      spawnWaveForCurrentNode();
      this.syncLedgerScopesAndSave();
      showToast('🗺 已切换至【15层深渊连斩远征】：连续深入享 +6%/层 MF 与 +2.5%/层 经验金币加成', 'info');
    }
    renderAll();
  },

  selectDirectWaypoint(wpId) {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const wpInfo = ensureSlotWaypointFields(sl);
    const targetWp = WAYPOINT_HUNT_ZONES.find(w => w.id === wpId);
    if (!targetWp) return;
    if (!wpInfo.unlockedActs.includes(targetWp.act)) {
      showToast(`尚未解锁第 ${targetWp.act} 幕古路点！请先在深渊远征击败第 ${targetWp.act} 幕守关魔神 (D${targetWp.act * 3})`, 'warn');
      return;
    }
    sl.battleTrackMode = 'waypoint';
    sl.activeWaypointId = targetWp.id;
    if (typeof StageBridge !== 'undefined') StageBridge.portalFrames = 22;
    SoundFx.portalWhoosh();
    this.syncDagToLegacyMapNodes();
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    pushLog(`✦【古路点跃迁】踩亮法阵直接降临第 ${targetWp.act} 幕【${targetWp.name}】(${targetWp.tag})！`, 'text-sky-300 font-bold');
    renderAll();
  },

  toggleAutoFollowTzWaypoint() {
    const sl = this.getActiveSlot();
    if (!sl) return;
    sl.autoFollowTzWaypoint = !sl.autoFollowTzWaypoint;
    this.syncLedgerScopesAndSave();
    showToast(sl.autoFollowTzWaypoint ? '⚡ 已开启【自动追随恐怖地带】：恐怖地带轮换至已解锁章节时将自动跃迁至该幕最高阶古路点' : '已关闭自动追随恐怖地带：固定驻留当前所选古路点速刷', 'info');
    renderAll();
  },

  switchSlotDifficulty(targetDiffId, fromD15Victory = false) {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    ensureSlotDifficultyFields(sl);
    const targetSpec = DIFFICULTY_TIERS[targetDiffId];
    if (!targetSpec) return;
    if (!sl.unlockedDifficulties.includes(targetDiffId)) {
      const prevName = targetDiffId === 'nightmare' ? '普通 (Normal)' : '噩梦 (Nightmare)';
      showToast(`尚未解锁【${targetSpec.fullLabel}】！请先在【${prevName}】击败 D15 毁灭之王·巴尔通关解锁`, 'warn');
      return;
    }
    if (!fromD15Victory && Game.bag.length > 0 && !this.canAccessSharedStashHere()) {
      showToast('当前身处深渊裂隙且携带未撤离脏包战利品！请先推进至路点入库或捏回城卷轴撤离后再切换难度。', 'warn');
      return;
    }
    if (Game.bag.length > 0) {
      while (Game.bag.length > 0) {
        const it = Game.bag.shift();
        it._inLockbox = false;
        it._pinnedLockbox = false;
        Game.stash.unshift(it);
      }
      if (Game.autoSortOnDeposit !== false) {
        sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
      }
    }
    sl.difficulty = targetDiffId; sl.expeditionStreak = 0;
    sl.dagNodes = this.generate15LayerDag((Date.now() & 0x7fffffff) ^ (Math.random() * 999999 | 0), targetDiffId);
    sl.currentNodeId = 'd0_camp';
    rechargeTeleportItemsAtCamp();
    sl.tpScrolls = 3;
    sl.activeShrines = [];
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    this.syncDagToLegacyMapNodes();
    const heroSt = getHeroAggregatedStats();
    Game.combat.hero.maxHp = heroSt.maxHp;
    Game.combat.hero.maxMana = heroSt.maxMana;
    Game.combat.hero.hp = heroSt.maxHp;
    Game.combat.hero.mana = heroSt.maxMana;
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    pushLog(`已开启【${targetSpec.fullLabel}】全新 15 层五幕远征（抗性惩罚 ${targetSpec.resPenalty === 0 ? '0%' : `-${targetSpec.resPenalty}%`}）！`, 'text-amber-300 font-bold');
    showToast(`当前难度：${targetSpec.fullLabel} · 新 15 层远征已就绪`, 'gold');
    renderAll();
  },

  advanceToDagNode(nodeId, isTeleportSkip = false) {
    const sl = this.getActiveSlot();
    if (sl.isFallenHardcore) {
      showToast('该专家级角色已陨落封存，请切换其他角色或新建角色', 'error');
      return;
    }
    const curr = this.getCurrentDagNode();
    const target = sl.dagNodes.find(n => n.nodeId === nodeId);
    if (!target) return;
    const midLayerHasBoss = sl.dagNodes.some(n => n.depth === curr.depth + 1 && n.type === 'boss');
    const isValidTwoLayerSkip = isTeleportSkip && target.depth === curr.depth + 2 && !midLayerHasBoss;
    if (isValidTwoLayerSkip) {
      const mobProf = getMobilityProfile(getHeroAggregatedStats());
      if (!mobProf.hasTeleport || !consumeTeleportChargeIfNeeded(mobProf)) {
        showToast('需要穿戴《谜团》、法系专精或副手挂载有剩余聚气的《传送秘杖》方可跨层折跃！', 'warn');
        return;
      }
      SoundFx.portalWhoosh();
      if (typeof StageBridge !== 'undefined') StageBridge.portalFrames = 26;
      pushLog(`✦【相位越层折跃】施展传送术直接飞越 D${curr.depth + 1} 普通裂隙，精准降临 D${target.depth}【${target.name}】！`, 'text-fuchsia-300 font-bold');
    } else if (target.nodeId !== curr.nodeId && !(curr.nextNodeIds || []).includes(nodeId) && target.depth !== 0) {
      showToast(`只能选择与当前 D${curr.depth} 相连的下一层 (D${curr.depth + 1}) 分支推进！`, 'warn');
      return;
    }
    if (target.depth === 0) {
      this.extractAtWaypointOrCamp();
      return;
    }
    if (target.depth > (curr ? curr.depth : 0)) {
      sl.expeditionStreak = Math.min(15, (Number(sl.expeditionStreak) || 0) + (target.depth - (curr ? curr.depth : 0)));
    }
    sl.currentNodeId = target.nodeId;
    if (target.type === 'waypoint') {
      target.cleared = true;
      pushLog(`抵达 D${target.depth}【${target.name}】安全锚点！现在点击【营地回城入库】可 100% 零损耗撤离全部脏包战利品！`, 'text-emerald-300 font-bold');
      showToast(`已踩亮 D${target.depth} 古路点！可随时 100% 完美撤离或继续深入下一层`, 'gold');
    } else if (target.type === 'relic' && !target.cleared) {
      target.cleared = true;
      const shrines = [
        { id: 'sh_fcr', name: '电击传导神殿 (+22% FCR)', fcr: 22, mf: 25 },
        { id: 'sh_mf', name: '赫拉迪姆秘银龛 (+80% MF)', fcr: 10, mf: 80 }
      ];
      const picked = shrines[sl.dagNodes.indexOf(target) % shrines.length];
      sl.activeShrines = [...(sl.activeShrines || []).filter(s => s.id !== picked.id), picked];
      pushLog(`触发赫拉迪姆遗迹事件：获得本局赐福【${picked.name}】（撤离后清空，不造成永久膨胀）！`, 'text-indigo-300 font-bold');
      showToast(`获得局内神殿赐福：${picked.name}`, 'gold');
    }
    this.syncDagToLegacyMapNodes();
    spawnWaveForCurrentNode();
    if (typeof StageBridge !== 'undefined' && StageBridge.playNarrativeScroll) {
      const actLabel = target.depth === 0 ? '罗格先祖营地' : `第${target.act || 1}幕 · D${target.depth} ${target.name}`;
      StageBridge.playNarrativeScroll(actLabel, target.type === 'boss' ? `警告：魔神威压笼罩殿堂——${target.mod}` : `${target.mod}（区域等级 Lv.${target.lvl}）`);
    }
    this.syncLedgerScopesAndSave();
    renderAll();
  },

  resolveSameActSafeRetreatNodeId(sl, curr, stepBackFromBoss = true, mutateUnlock = true) {
    if (!sl || sl.battleTrackMode === 'waypoint' || !Array.isArray(sl.dagNodes) || sl.dagNodes.length === 0) {
      return sl ? (sl.currentNodeId || 'd0_camp') : 'd0_camp';
    }
    if (!curr || !curr.depth || curr.depth <= 0) return 'd0_camp';
    const curAct = curr.act || Math.min(5, Math.max(1, Math.ceil(curr.depth / 3)));
    const sameActWp = sl.dagNodes.find(n => (n.act || Math.ceil((n.depth || 1) / 3)) === curAct && n.type === 'waypoint');
    if (stepBackFromBoss && curr.type === 'boss' && sameActWp) {
      if (mutateUnlock) sameActWp.cleared = true;
      return sameActWp.nodeId;
    }
    if (sameActWp && (curr.depth >= sameActWp.depth || sameActWp.cleared)) {
      if (mutateUnlock) sameActWp.cleared = true;
      return sameActWp.nodeId;
    }
    return curr.nodeId;
  },

  depositBagToSharedStash() {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return false;
    const curr = this.getCurrentDagNode();
    if (!this.canAccessSharedStashHere()) {
      showToast(`当前位于 D${curr.depth} 危险裂隙（非各幕古路点 (D2/D5/D8/D11/D14) 且未击败本层魔神）！请推进至古路点后再一键转入永久箱`, 'warn');
      return false;
    }
    const totalMoved = Game.bag.length;
    if (totalMoved <= 0) {
      showToast('随身战利品行囊当前已为空（已入库装备可切换至「赫拉迪姆永久箱」查看）', 'info');
      return false;
    }
    while (Game.bag.length > 0) {
      const it = Game.bag.shift();
      it._inLockbox = false;
      it._pinnedLockbox = false;
      Game.stash.unshift(it);
    }
    (Game as any)._lastDepositedToStashCount = totalMoved;
    if (Game.autoSortOnDeposit !== false) {
      sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
    }
    this.syncLedgerScopesAndSave();
    SoundFx.socketClink();
    pushLog(`🏛【行囊入库】已将随身行囊内 ${totalMoved} 件装备全部安全转入【赫拉迪姆永久箱】（当前驻留节点保持不变）！`, 'text-emerald-300 font-bold');
    showToast(`已将 ${totalMoved} 件装备转入「赫拉迪姆永久箱」！点击右侧页签即可查看`, 'gold');
    renderAll();
    return true;
  },

  extractAtWaypointOrCamp() {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const curr = this.getCurrentDagNode();
    if (!this.canAccessSharedStashHere()) {
      showToast(`当前位于 D${curr.depth} 危险裂隙（非各幕古路点 (D2/D5/D8/D11/D14) 且未击杀守关魔神）！请推进至路点入库，或点击【捏回城卷轴】退守本幕锚点。`, 'warn');
      return;
    }
    const totalMoved = Game.bag.length;
    while (Game.bag.length > 0) {
      const it = Game.bag.shift();
      it._inLockbox = false;
      it._pinnedLockbox = false;
      Game.stash.unshift(it);
    }
    if (totalMoved > 0) {
      (Game as any)._lastDepositedToStashCount = totalMoved;
      if (Game.autoSortOnDeposit !== false) {
        sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
      }
    }
    // v78：在各幕古路点或已通关魔神殿整备入库时保持在当前幕节点，绝不强制跳回第一幕 d0_camp！
    rechargeTeleportItemsAtCamp();
    sl.tpScrolls = 3;
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    Game.combat.hero.hp = Game.combat.hero.maxHp;
    Game.combat.hero.mana = Game.combat.hero.maxMana;
    if (Game.combat.merc) Game.combat.merc.hp = Game.combat.merc.maxHp;
    this.syncDagToLegacyMapNodes();
    this.syncLedgerScopesAndSave();
    pushLog(`🏛【古路点整备入库】${totalMoved} 件战利品已 100% 安全转入【${sl.realm === 'hardcore' ? '专家级' : '软核'}公共大箱子】，药水与卷轴已补满（继续驻留 ${curr.name}）！`, 'text-emerald-300 font-bold');
    showToast(totalMoved > 0 ? `路点入库完成！${totalMoved} 件战利品已存入永久箱，药水已补满` : '已在古路点补满全部腰带药水与回城卷轴！', 'gold');
    renderAll();
  },

  triggerEmergencyTownPortal(fromGambit = false) {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return false;
    if ((sl.tpScrolls || 0) <= 0) {
      showToast('回城卷轴已耗尽 (0/3)！无法开启紧急传送门！', 'error');
      return false;
    }
    const curr = this.getCurrentDagNode();
    const prevDepth = curr ? curr.depth : 0;
    sl.tpScrolls -= 1;
    sl.expeditionStreak = 0;
    StageBridge.portalFrames = 42;
    SoundFx.portalWhoosh();
    const retreatNodeId = this.resolveSameActSafeRetreatNodeId(sl, curr, true);

    if (sl.realm !== 'hardcore') {
      // v78 软核保护铁律：紧急回城绝不销毁背包内任何装备（含未上锁符文之语），仅退守本幕安全节点重整旗鼓！
      sl.currentNodeId = retreatNodeId;
      rechargeTeleportItemsAtCamp();
      Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
      Game.combat.hero.hp = Game.combat.hero.maxHp;
      Game.combat.hero.mana = Game.combat.hero.maxMana;
      if (Game.combat.merc) Game.combat.merc.hp = Game.combat.merc.maxHp;
      MonsterEcologyRuntime.cleanseTarget('hero', 'full');
      MonsterEcologyRuntime.cleanseTarget('merc', 'full');
      if (Boolean(AutoCruiseCore)) {
        AutoCruiseCore.wavesClearedInCurrentNode = 0;
        AutoCruiseCore.lastTrackedNodeId = retreatNodeId;
        if (retreatNodeId !== (curr && curr.nodeId)) {
          AutoCruiseCore.cruiseMode = 'manual';
          AutoCruiseCore.pauseBannerMsg = `已紧急退守本幕锚点【${this.getCurrentDagNode().name}】重整补给（随身行囊物品 100% 完好保留）`;
        }
        AutoCruiseCore.syncCruiseButtonUI();
      }
      this.syncDagToLegacyMapNodes();
      spawnWaveForCurrentNode();
      this.syncLedgerScopesAndSave();
      const retreatNode = this.getCurrentDagNode();
      const prefix = fromGambit ? 'Gambit 濒危回城重整' : '捏碎回城卷轴重整';
      pushLog(`${prefix}：已在本幕【${retreatNode.name}】恢复满血满药（随身行囊 ${Game.bag.length} 件装备 100% 完好保留）！`, 'text-sky-300 font-bold');
      showToast(`${prefix}！已退守本幕【${retreatNode.name}】补满状态，行囊物品完好无损`, 'gold');
      renderAll();
      return true;
    }

    // 专家一命模式 (HC)：保底抢救 4 格保险匣及一切已锁定/符文之语装备至公共箱
    const isProtectedHcItem = (x: any) => Boolean(x && (x._inLockbox || x.locked || x.activeRunewordId));
    const savedItems = Game.bag.filter(isProtectedHcItem);
    const lostItems = Game.bag.filter(x => !isProtectedHcItem(x));
    for (const dead of lostItems) delete this.itemsLedger[dead.uid];
    Game.bag = [];
    for (const sv of savedItems) {
      sv._inLockbox = false;
      sv._pinnedLockbox = false;
      Game.stash.unshift(sv);
    }
    if (savedItems.length > 0) {
      (Game as any)._lastDepositedToStashCount = savedItems.length;
      if (Game.autoSortOnDeposit !== false) {
        sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
      }
    }
    sl.currentNodeId = retreatNodeId;
    rechargeTeleportItemsAtCamp();
    sl.activeShrines = [];
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    Game.combat.hero.hp = Game.combat.hero.maxHp;
    Game.combat.hero.mana = Game.combat.hero.maxMana;
    MonsterEcologyRuntime.cleanseTarget('hero', 'full');
    this.syncDagToLegacyMapNodes();
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    const retreatNodeHc = this.getCurrentDagNode();
    const prefixHc = fromGambit ? 'Gambit 专家濒危自动捏碎回城卷轴' : '专家手动捏碎回城卷轴紧急撤离';
    pushLog(`${prefixHc}（自 D${prevDepth} 撤回 ${retreatNodeHc.name}）：抢救保险匣与圣物 ${savedItems.length} 件至公共大箱子，散落脏包 ${lostItems.length} 件！`, 'text-sky-300 font-bold');
    showToast(`${prefixHc}！抢救保险匣 ${savedItems.length} 件至永久箱`, 'gold');
    renderAll();
    return true;
  },

  settleDefeat(killerName = '深渊狂热金怪重击') {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    sl.expeditionStreak = 0;
    const curr = this.getCurrentDagNode();

    if (sl.realm === 'hardcore') {
      // 专家级一命陨落：保险匣与一切上锁/符语珍品作为传家宝存入专家级公共大箱子，角色永久封存英灵殿
      const isProtectedHcItem = (x: any) => Boolean(x && (x._inLockbox || x.locked || x.activeRunewordId));
      const lockboxItems = Game.bag.filter(isProtectedHcItem);
      const dirtyItems = Game.bag.filter(x => !isProtectedHcItem(x));
      for (const d of dirtyItems) delete this.itemsLedger[d.uid];
      Game.bag = [];
      for (const h of lockboxItems) {
        h._inLockbox = false;
        h._pinnedLockbox = false;
        Game.stash.unshift(h);
      }
      sl.isFallenHardcore = true;
      sl.ironGolem = null;
      sl.epitaph = `Lv.${sl.level} ${sl.heroName} · 陨落于远征 D${curr.depth}【${curr.name}】（致死源：${killerName}）· 已析出 ${lockboxItems.length} 件保险匣遗物至专家公共大箱子`;
      Game.combat.hero.hp = 0;
      this.syncLedgerScopesAndSave();
      pushLog(`【专家级陨落通报】${sl.epitaph}`, 'text-red-400 font-bold');
      showToast(`专家级角色陨落并载入英灵殿！${lockboxItems.length} 件保险匣遗物已转入专家公共箱`, 'error');
      renderAll();
      return;
    }

    // v78 软核力竭重整机制：绝不销毁或清空随身行囊内任何装备（杜绝后台刷图暴毙导致包内物品与未锁符文之语消失），也绝不跨幕踢回第一幕营地！
    const diffSpec = ensureSlotDifficultyFields(sl);
    const goldNow = Math.max(0, Number(Game.drawer.materials.gold) || 0);
    const goldLoss = Math.min(25000, Math.floor(goldNow * 0.08));
    if (goldLoss > 0) Game.drawer.materials.gold = Math.max(0, goldNow - goldLoss);
    const xpLossRatio = diffSpec.id === 'hell' ? 0.08 : (diffSpec.id === 'nightmare' ? 0.05 : 0);
    if (xpLossRatio > 0 && (sl.level || 1) < 99) {
      const reqXp = this.calcXpRequiredForLevel(sl.level || 1);
      sl.xp = Math.max(0, Math.round((sl.xp || 0) - reqXp * xpLossRatio));
    }
    if (curr && curr.type === 'boss') {
      sl._autoPathBossCooldownNodeId = curr.nodeId;
      sl._autoPathBossCooldownUntilTick = ((Game.combat && Game.combat.tick) || 0) + 2250;
      sl._autoPathBossRetryAtLvl = (sl.level || 1) + 1;
    }
    const retreatNodeId = this.resolveSameActSafeRetreatNodeId(sl, curr, true);
    const steppedBackFromBoss = retreatNodeId !== curr.nodeId;
    sl.currentNodeId = retreatNodeId;
    rechargeTeleportItemsAtCamp();
    sl.tpScrolls = 3;
    Game.combat.hero.hp = Game.combat.hero.maxHp;
    Game.combat.hero.mana = Game.combat.hero.maxMana;
    Game.combat.merc.hp = Game.combat.merc.maxHp;
    Game.combat.merc.reviveTicks = 0;
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    MonsterEcologyRuntime.cleanseTarget('hero', 'full');
    MonsterEcologyRuntime.cleanseTarget('merc', 'full');
    if (Boolean(AutoCruiseCore)) {
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      AutoCruiseCore.lastTrackedNodeId = retreatNodeId;
      if (steppedBackFromBoss) {
        AutoCruiseCore.cruiseMode = 'manual';
        AutoCruiseCore.pauseBannerMsg = `讨伐【${curr.name}】受挫，已退回本幕【${this.getCurrentDagNode().name}】驻留刷怪整备（行囊装备 100% 完好）`;
      }
      AutoCruiseCore.syncCruiseButtonUI();
    }
    this.syncDagToLegacyMapNodes();
    spawnWaveForCurrentNode();
    this.syncLedgerScopesAndSave();
    const retreatNode = this.getCurrentDagNode();
    const lossNote = goldLoss > 0 ? `（损失金币 ${goldLoss.toLocaleString()}，行囊装备 100% 完好保留）` : '（行囊装备 100% 完好保留）';
    pushLog(`⚠ 先驱在【${curr.name}】遭【${killerName}】重创力竭，已在本幕【${retreatNode.name}】重整复苏${lossNote}！`, 'text-amber-300 font-bold');
    showToast(`力竭重整于本幕【${retreatNode.name}】！随身行囊所有装备均完好无损`, 'warn');
    renderAll();
  },

  XP_PACE_GLOBAL_MULT: 0.88,

  calcXpPaceForLevel(lvl: number): number {
    const l = Math.max(1, lvl || 1);
    if (l < 18) return 1.15; // 普通第一幕 (Lv.1~17)：轻快顺滑，约 19 分钟点亮核心流派与协同
    if (l < 26) return 0.96; // 普通二三幕 (Lv.18~25)：微幅放缓，约 30 分钟体验初级符语与随从成型
    if (l < 36) return 0.90; // 普通四五幕 (Lv.26~35)：稳步沉淀，普通全程累计约 ~2.0 小时升至 Lv.35 通关
    if (l < 60) return 0.88; // 噩梦全程 (Lv.36~59)：顺推约 4~5 小时升至 Lv.55~59 通关
    if (l < 80) return 0.85; // 地狱开荒 (Lv.60~79)：顺推约 8.5~10 小时升至 Lv.76~80 首通巴尔
    return 0.62;             // 地狱通关后终局天梯追梦期 (Lv.80~99)：长线圣杯与 Lv.93 橙链冲刺
  },

  OVERLEVEL_ADVANCE_GAP_THRESHOLD: 7,

  getZoneOverlevelXpInfo(slotArg = null) {
    const sl = slotArg || (this.initialized ? this.getActiveSlot() : null);
    const level = Math.max(1, Math.min(99, sl ? (sl.level || 1) : 1));
    const isMaxLevel = level >= 99;
    const nodeInfo = sl ? this.resolveSlotEffectiveNodeLevel(sl) : { baseLvl: 1, effMlvl: 1, isTz: false, tzUnlocked: false, act: 1, depth: 0 };
    const effMlvl = Math.max(1, nodeInfo.effMlvl || 1);
    const levelGap = level - effMlvl;
    const OVER_CLIFF: Record<number, number> = { 6: 0.81, 7: 0.62, 8: 0.43, 9: 0.24, 10: 0.05, 11: 0.02, 12: 0.01 };
    const zoneXpMult = isMaxLevel ? 1.0 : (levelGap <= 5 ? 1.0 : (OVER_CLIFF[levelGap] ?? 0));
    const zoneXpPct = Math.round(zoneXpMult * 100);
    const gapTh = this.OVERLEVEL_ADVANCE_GAP_THRESHOLD || 7;
    const isOverleveledSevere = !isMaxLevel && levelGap >= gapTh;
    return {
      level,
      isMaxLevel,
      effMlvl,
      levelGap,
      zoneXpMult,
      zoneXpPct,
      isOverleveledSevere,
      act: nodeInfo.act || 1,
      depth: nodeInfo.depth || 0,
      isTz: Boolean(nodeInfo.isTz),
    };
  },

  getHeroXpProgressSnapshot(slotArg = null) {
    const sl = slotArg || (this.initialized ? this.getActiveSlot() : null);
    const level = Math.max(1, Math.min(99, sl ? (sl.level || 1) : 1));
    const isMaxLevel = level >= 99;
    const reqXp = isMaxLevel ? 0 : this.calcXpRequiredForLevel(level);
    const curXp = isMaxLevel ? 0 : Math.max(0, Math.min(reqXp, Math.round(sl ? (sl.xp || 0) : 0)));
    const remainXp = isMaxLevel ? 0 : Math.max(0, reqXp - curXp);
    const pctNum = isMaxLevel ? 100 : (reqXp > 0 ? Math.min(99.9, Number(((curXp / reqXp) * 100).toFixed(1))) : 0);

    const nodeInfo = sl ? this.resolveSlotEffectiveNodeLevel(sl) : { baseLvl: 1, effMlvl: 1, isTz: false, tzUnlocked: false, act: 1, depth: 0 };
    const isCamp = (nodeInfo.depth || 0) === 0;
    const rawEff = (!isCamp && !isMaxLevel) ? this.calcLevelXpEfficiency(level, nodeInfo.effMlvl) : 1.0;
    const xpEffPct = Math.round(rawEff * 100);
    const overInfo = this.getZoneOverlevelXpInfo(sl);
    const xpPenaltyState = isMaxLevel ? 'max' : (isCamp ? 'camp' : (xpEffPct <= 0 ? 'zero_cliff' : ((xpEffPct < 75 || overInfo.zoneXpPct < 85) ? 'warn' : 'normal')));

    const ppXpMult = 1 + (Math.max(1, Game.playersCount || 1) - 1) * 0.50;
    const paceMult = this.calcXpPaceForLevel(level);
    const baseMobXp = (18 + Math.pow(Math.max(1, nodeInfo.effMlvl), 1.48) * 1.85) * paceMult;
    const hellOath = sl ? this.getActiveHellTormentSpec(sl) : { xpBonusMult: 1.0 };
    const hasAnni = typeof Stage6Runtime !== 'undefined' && Array.isArray(Stage6Runtime.placedCharms) && Stage6Runtime.placedCharms.some((c: any) => (c?.charm && c.charm.uniqueGroup === 'anni') || c?.uniqueGroup === 'anni');
    const streakMult = (sl && sl.battleTrackMode !== 'waypoint' && (sl.expeditionStreak || 0) > 0) ? (1 + Math.min(15, sl.expeditionStreak) * 0.025) : 1.0;
    const estXpPerWave = (isMaxLevel || isCamp || rawEff <= 0)
      ? 0
      : Math.max(1, Math.round(baseMobXp * 4.65 * ppXpMult * rawEff * (hellOath.xpBonusMult || 1.0) * (nodeInfo.isTz ? 1.45 : 1.0) * (hasAnni ? 1.10 : 1.0) * streakMult));
    const estWavesToLevel = (isMaxLevel || estXpPerWave <= 0) ? null : Math.max(1, Math.ceil(remainXp / estXpPerWave));

    const nextMilestone = level < 30
      ? { lvl: 30, label: 'Lv.30 宗师突破 (+1全技能)' }
      : level < 60
        ? { lvl: 60, label: 'Lv.60 传奇突破 (+1全技能)' }
        : level < 90
          ? { lvl: 90, label: 'Lv.90 神选突破 (+1全技能)' }
          : level < 93
            ? { lvl: 93, label: 'Lv.93 必出2/20手工橙链词缀线' }
            : level < 99
              ? { lvl: 99, label: 'Lv.99 庇护所天梯满级巅峰' }
              : { lvl: 99, label: '★已登顶 Lv.99 天梯满级巅峰' };

    return {
      level,
      nextLevel: Math.min(99, level + 1),
      isMaxLevel,
      curXp,
      reqXp,
      remainXp,
      pct: pctNum,
      barWidthPct: isMaxLevel ? 100 : Math.max(curXp > 0 ? 1.5 : 0, Math.min(100, pctNum)),
      effZoneLvl: nodeInfo.effMlvl,
      isTz: nodeInfo.isTz,
      isCamp,
      xpEffPct,
      zoneXpPct: overInfo.zoneXpPct,
      levelGap: overInfo.levelGap,
      isOverleveledSevere: overInfo.isOverleveledSevere,
      xpPenaltyState,
      estXpPerWave,
      estWavesToLevel,
      nextMilestone,
    };
  },

  calcXpRequiredForLevel(lvl) {
    if (lvl >= 99) return 0;
    // v73 连续锚定单调分段经验曲线（零断层跳变）：
    // · 普通难度 (~2.0h -> Lv.35)：Act1(1~18) ~19m 轻快起步 -> Act2-3(18~25) ~30m 微减速 -> Act4-5(25~35) ~62m
    // · 噩梦难度 (~4.5h -> Lv.55~59) · 地狱难度 (~9.0h -> Lv.76~80) · 终局天梯 (Lv.80 -> 93 -> 99 长线陡峭化)
    const l = Math.max(1, Math.floor(lvl || 1));
    if (l <= 17) return Math.round(280 + Math.pow(l, 1.98) * 92);
    const r17 = 280 + Math.pow(17, 1.98) * 92;
    if (l <= 25) return Math.round(r17 + Math.pow(l - 17, 1.55) * 3150);
    const r25 = r17 + Math.pow(8, 1.55) * 3150;
    if (l <= 35) return Math.round(r25 + Math.pow(l - 25, 1.55) * 3450);
    const r35 = r25 + Math.pow(10, 1.55) * 3450;
    if (l <= 59) return Math.round(r35 + Math.pow(l - 35, 1.62) * 4280);
    const r59 = r35 + Math.pow(24, 1.62) * 4280;
    if (l <= 79) return Math.round(r59 + Math.pow(l - 59, 1.58) * 13800);
    const r79 = r59 + Math.pow(20, 1.58) * 13800;
    if (l <= 87) return Math.round(r79 + Math.pow(l - 79, 1.85) * 66500);
    const r87 = r79 + Math.pow(8, 1.85) * 66500;
    if (l <= 92) return Math.round(r87 + Math.pow(l - 87, 1.95) * 245000);
    const r92 = r87 + Math.pow(5, 1.95) * 245000;
    return Math.round(r92 + Math.pow(l - 92, 2.25) * 1950000);
  },

  calcLevelXpEfficiency(cLvl, mLvl) {
    const heroL = Math.max(1, cLvl || 1);
    const mobL = Math.max(1, mLvl || 1);
    const diff = heroL - mobL;
    let diffMult = 1.0;
    if (diff > 5) {
      // v66 严格承袭经典 (1.10+/D2R) 高等级刷低级图悬崖衰减表：超过怪物 13 级及以上直接归零 (0% 经验)，彻底杜绝低级图挂机秒升级！
      const OVER_CLIFF = { 6: 0.81, 7: 0.62, 8: 0.43, 9: 0.24, 10: 0.05, 11: 0.02, 12: 0.01 };
      diffMult = OVER_CLIFF[diff] ?? 0;
    } else if (diff < -5) {
      const gap = -diff;
      if (heroL < 25) {
        const UNDER_LOW = { 6: 0.68, 7: 0.36, 8: 0.15, 9: 0.07 };
        diffMult = UNDER_LOW[gap] ?? 0.02;
      } else {
        const UNDER_HIGH = { 6: 0.88, 7: 0.75, 8: 0.58, 9: 0.40, 10: 0.24 };
        diffMult = UNDER_HIGH[gap] ?? Math.max(0.05, 0.24 * Math.pow(0.75, gap - 10));
      }
    }
    if (diffMult <= 0) return 0;
    let highLvlMult = 1.0;
    if (heroL >= 85) {
      highLvlMult = Math.max(0.032, 0.58 * Math.pow(0.83, heroL - 84));
    } else if (heroL >= 75) {
      highLvlMult = Math.pow(0.945, heroL - 74);
    }
    return diffMult * highLvlMult;
  },

  grantMonsterKillXp(enemy, node) {
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    sl.level = sl.level || 85;
    sl.xp = sl.xp || 0;
    if (sl.level >= 99) return;

    const mLvl = enemy.lvl || node?.lvl || sl.level;
    const effPenalty = this.calcLevelXpEfficiency(sl.level, mLvl);
    if (effPenalty <= 0) return;
    const ppXpMult = 1 + (Math.max(1, Game.playersCount || 1) - 1) * 0.50;
    const paceMult = this.calcXpPaceForLevel(sl.level);
    const baseXp = (18 + Math.pow(Math.max(1, mLvl), 1.48) * 1.85) * paceMult;
    const rankMult = enemy.isBoss ? 4.5 : (enemy.isElite ? 2.4 : 1.0);
    const hellOath = this.getActiveHellTormentSpec(sl);
    let gain = Math.round(baseXp * rankMult * ppXpMult * effPenalty * (hellOath.xpBonusMult || 1.0));
    if (gain <= 0) return;
    const tzUnlocked = this.isTerrorZoneUnlockedForSlot(sl);
    const isTzNode = tzUnlocked && (Boolean(enemy.isTerrorized) || (node && ((node.act || 1) === this.activeTerrorAct || node.type === 'tz')));
    if (isTzNode) gain = Math.round(gain * 1.45);
    // 毁灭小护身符经验加成 + 15层深渊连斩经验加成 (+2.5% / 层)
    if (typeof Stage6Runtime !== 'undefined' && Stage6Runtime.placedCharms.some(c => (c.charm && c.charm.uniqueGroup === 'anni') || c.uniqueGroup === 'anni')) {
      gain = Math.round(gain * 1.10);
    }
    if (sl.battleTrackMode !== 'waypoint' && (sl.expeditionStreak || 0) > 0) {
      gain = Math.round(gain * (1 + Math.min(15, sl.expeditionStreak) * 0.025));
    }

    sl.xp += gain;
    let leveledUp = false;
    while (sl.level < 99) {
      const req = this.calcXpRequiredForLevel(sl.level);
      if (sl.xp < req) break;
      sl.xp -= req;
      sl.level += 1;
      leveledUp = true;
    }

    if (leveledUp) {
      const heroSt = getHeroAggregatedStats();
      Game.combat.hero.maxHp = heroSt.maxHp;
      Game.combat.hero.maxMana = heroSt.maxMana;
      Game.combat.hero.hp = heroSt.maxHp;
      Game.combat.hero.mana = heroSt.maxMana;
      if (Game.combat.merc.hp > 0) Game.combat.merc.hp = Game.combat.merc.maxHp;
      SoundFx.levelUpChime();
      if (typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: `LEVEL UP! Lv.${sl.level}`, x: 2.3, lane: 0, color: '#fde047', ttl: 42 });
      }
      const milestoneMsg = sl.level === 93
        ? ' ★ 已达成 Lv.93 赫拉迪姆手工施法橙链 (+2全技能词缀池) 毕业熔铸门槛！'
        : (sl.level === 30 || sl.level === 60 || sl.level === 90)
          ? ' ★ 突破境界里程碑：永久领悟 +1 所有技能等级！'
          : (sl.level === 99 ? ' ★ 登顶庇护所 Lv.99 满级天梯巅峰！' : '');
      pushLog(`圣光灌顶：【${sl.heroName}】晋升至 Lv.${sl.level}！生命与法力瞬间回满！${milestoneMsg}`, 'q-unique font-bold');
      showToast(`晋升 Lv.${sl.level}！血蓝全满${milestoneMsg}`, 'gold');
      this.renderExpeditionAndSlotsUI();
    }
  },

  createRouteStarterWeapon(pri: string, docCode = 'A'): { weapon: any; companionOffhand: any | null } {
    const doc = docCode === 'B' ? 'B' : 'A';
    let spec: { baseId: string; soc: number; name: string; dmgOverride?: [number, number] };
    let companionOffhand: any | null = null;

    if (pri === 'valkyrie_ranger') {
      if (doc === 'B') {
        spec = { baseId: 'titan_matriarch_jav', soc: 0, name: '见习游侠的粗铁猎标', dmgOverride: [6, 15] };
      } else {
        spec = { baseId: 'hunter_bow', soc: 2, name: '见习游侠的粗制猎弓' };
        const rusticQuiver = createSocketedBase('hunting_quiver', 0, 'normal', false);
        rusticQuiver.ilvl = 1;
        rusticQuiver.alvl = 1;
        rusticQuiver.reqLvlOverride = 1;
        rusticQuiver.reqStrOverride = 0;
        rusticQuiver.reqDexOverride = 0;
        rusticQuiver.displayName = '见习游侠的粗皮箭袋';
        rusticQuiver.modifiers = [{ stat: 'pierce_arrow_pct', value: 8, source: 'implicit' }];
        rusticQuiver._routeStarterTag = 'valkyrie_ranger:A:offhand';
        finalizeItemDefenseAndDamage(rusticQuiver);
        companionOffhand = rusticQuiver;
      }
    } else if (pri === 'shadow_assassin') {
      spec = { baseId: 'wrist_blade', soc: 2, name: doc === 'B' ? '夜帷学徒的武学腕刃' : '夜帷学徒的粗铁腕刃' };
    } else if (pri === 'zealot_penitent') {
      spec = { baseId: 'crystal_sword', soc: 2, name: '修道院学徒的粗铁长剑' };
    } else if (pri === 'holy_crusader') {
      spec = doc === 'B'
        ? { baseId: 'flail', soc: 2, name: '圣堂学徒的粗铁连枷' }
        : { baseId: 'crystal_sword', soc: 2, name: '圣堂学徒的仪式长剑' };
    } else if (pri === 'primal_druid') {
      spec = doc === 'B'
        ? { baseId: 'elder_feral_staff', soc: 2, name: '荒野学徒的铁木兽杖', dmgOverride: [8, 17] }
        : { baseId: 'oaken_wand', soc: 2, name: '荒野学徒的焦木图腾杖', dmgOverride: [4, 9] };
    } else if (pri === 'necrotic_artifice') {
      spec = { baseId: 'oaken_wand', soc: 2, name: '拉斯玛学徒的枯木骨杖', dmgOverride: [4, 9] };
    } else {
      spec = { baseId: 'jared_stone', soc: 2, name: '司辰学徒的微光法球' };
    }

    const wep = createSocketedBase(spec.baseId, spec.soc, 'normal', false);
    wep.ilvl = 1;
    wep.alvl = 1;
    wep.reqLvlOverride = 1;
    wep.reqStrOverride = 0;
    wep.reqDexOverride = 0;
    if (spec.dmgOverride) wep.baseDamageOverride = spec.dmgOverride;
    wep.displayName = spec.name;
    wep._routeStarterTag = `${pri}:${doc}`;
    finalizeItemDefenseAndDamage(wep);
    return { weapon: wep, companionOffhand };
  },

  ensureRouteDefaultWeaponEquipped(docCode?: string, silent = false): { changed: boolean; weaponName: string } {
    const hasSlots = this.initialized || (Array.isArray(this.slots) && this.slots.length > 0);
    if (!hasSlots || !this.hasActiveCharacter()) return { changed: false, weaponName: '' };
    const sl = this.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return { changed: false, weaponName: '' };
    const pri = sl.primaryMastery || 'storm_sorcery';
    const doc = (docCode === 'A' || docCode === 'B') ? docCode : (sl.charBuild?.doctrine === 'B' ? 'B' : 'A');
    const curWep = Game.equipped?.weapon || null;

    if (curWep && !curWep.ethBroken && checkMasteryRouteWeaponEquipAllowed(pri, doc, curWep).ok) {
      return { changed: false, weaponName: curWep.displayName || '' };
    }

    // 1. 优先从随身行囊（及可访问公共仓库）检索已拥有的契合该路线且当前属性可穿戴的最高品质武器（纯返回值结构，消除 TS2367 闭包收窄报错）
    const canStashHere = !this.initialized || this.canAccessSharedStashHere();
    type PoolPickResult = { item: any; index: number; source: 'bag' | 'stash' };

    const tryPickFromPool = (pool: any[], poolTag: 'bag' | 'stash'): PoolPickResult | null => {
      if (!Array.isArray(pool)) return null;
      let bestScore = -1;
      let bestHit: PoolPickResult | null = null;
      for (let i = 0; i < pool.length; i++) {
        const it = pool[i];
        if (!it || it.ethBroken || BASES[it.baseId]?.slot !== 'weapon') continue;
        if (!checkMasteryRouteWeaponEquipAllowed(pri, doc, it).ok) continue;
        // 临时探测穿戴可行性
        const prevW = Game.equipped.weapon;
        const prevS = Game.equipped.shield;
        const wasUnid = !it.identified;
        if (wasUnid) it.identified = true;
        Game.equipped.weapon = it;
        if (prevS && !checkWeaponOffhandPairCompat(it, prevS, pri).ok) Game.equipped.shield = null;
        const canEq = checkCanEquipToTarget(it, 'weapon').ok;
        Game.equipped.weapon = prevW;
        Game.equipped.shield = prevS;
        if (wasUnid) it.identified = false;
        if (!canEq) continue;
        const sc = (it._routeStarterTag === `${pri}:${doc}` ? 500 : 0) + (it.ilvl || 1) * 20 + (it.quality === 'unique' ? 8000 : it.activeRunewordId ? 9000 : it.quality === 'set' ? 6000 : it.quality === 'rare' ? 3000 : 100);
        if (sc > bestScore) {
          bestScore = sc;
          bestHit = { item: it, index: i, source: poolTag };
        }
      }
      return bestHit;
    };

    const poolPick = tryPickFromPool(Game.bag, 'bag') || (canStashHere ? tryPickFromPool(Game.stash, 'stash') : null);
    let chosenWep: any = null;
    let companionOff: any = null;
    let usedStarterFallback = false;
    if (poolPick) {
      if (poolPick.source === 'bag') Game.bag.splice(poolPick.index, 1);
      else Game.stash.splice(poolPick.index, 1);
      poolPick.item.identified = true;
      chosenWep = poolPick.item;
    } else {
      const minted = this.createRouteStarterWeapon(pri, doc);
      chosenWep = minted.weapon;
      companionOff = minted.companionOffhand;
      usedStarterFallback = true;
    }

    const oldWep = Game.equipped.weapon;
    Game.equipped.weapon = chosenWep;

    // 若原副手与新主手冲突（如弓切标枪残留箭袋，或单手切双手铁木兽杖残留盾牌），安全退回行囊/公共箱
    if (Game.equipped.shield && !checkWeaponOffhandPairCompat(chosenWep, Game.equipped.shield, pri).ok) {
      const oldShield = Game.equipped.shield;
      Game.equipped.shield = null;
      returnReplacedGearToSafeContainer(oldShield);
    }
    if (oldWep) {
      returnReplacedGearToSafeContainer(oldWep);
    }

    // 若切回游侠路线 A 且副手为空，优先找回已有箭袋，否则配发默认粗皮箭袋
    if (pri === 'valkyrie_ranger' && doc === 'A' && !Game.equipped.shield) {
      let qIdx = Game.bag.findIndex((x: any) => x && BASES[x.baseId]?.subType === 'quiver' && checkCanEquipToTarget(x, 'shield').ok);
      if (qIdx >= 0) {
        Game.equipped.shield = Game.bag.splice(qIdx, 1)[0];
      } else if (canStashHere) {
        const sIdx = Game.stash.findIndex((x: any) => x && BASES[x.baseId]?.subType === 'quiver' && checkCanEquipToTarget(x, 'shield').ok);
        if (sIdx >= 0) Game.equipped.shield = Game.stash.splice(sIdx, 1)[0];
      }
      if (!Game.equipped.shield) {
        Game.equipped.shield = companionOff || this.createRouteStarterWeapon('valkyrie_ranger', 'A').companionOffhand;
      }
    }

    syncLiveVitalsToAggregatedCaps();
    this.captureLiveGameIntoActiveSlot();
    if (this.initialized) this.syncLedgerScopesAndSave();

    if (!silent) {
      const docSpec = MASTERY_DOCTRINES[pri]?.[doc];
      const srcNote = usedStarterFallback ? '已自动配发流派默认初始化武器' : '已自动换装库存契合兵刃';
      pushLog(`⚔ 流派本命兵刃就位（${docSpec ? docSpec.title : doc}）：${srcNote}【${chosenWep.displayName}】！`, 'text-amber-200 font-semibold');
      showToast(`${srcNote}：【${chosenWep.displayName}】`, 'gold');
    }
    return { changed: true, weaponName: chosenWep.displayName || '' };
  },

  createNewCharacterSlot(heroName, realm, pri, sec, startMode = 'pure_zero_legacy_lv1', initialDoc = 'A') {
    if (pri === sec) {
      showToast('主专精 (65%) 与副专精 (35%) 不能选择同一修会！', 'error');
      return false;
    }
    this.captureLiveGameIntoActiveSlot();
    this._slotSeq = (this._slotSeq || 0) + 1;
    const uniqSuffix = `${Date.now().toString(36)}_${this._slotSeq.toString(36)}_${Math.floor(Math.random() * 1296).toString(36)}`;
    const slotId = `slot_${realm === 'hardcore' ? 'hc' : 'sc'}_${uniqSuffix}`;
    // v44 严格收束为两条建号路径：所有 Lv.1 开荒统一归入独立空箱 pioneer_s1，所有 Lv.88 终局速测归入 standard 沙盒域
    const normalizedMode = (startMode === 'lv88_endgame') ? 'lv88_endgame' : 'pure_zero_legacy_lv1';
    const isPioneer = normalizedMode === 'pure_zero_legacy_lv1';
    const seasonId = isPioneer ? 'pioneer_s1' : 'standard';
    const rKey = `${realm}:${seasonId}`;
    if (!this.realms[rKey]) {
      this.realms[rKey] = isPioneer ? this.buildPureZeroLegacyRealm(realm, seasonId) : this.buildFreshRealm(realm);
    }
    if (!isPioneer) {
      this.ensureSandboxArmorySeeded(realm);
    }

    const initDoc = initialDoc === 'B' ? 'B' : 'A';
    if (isPioneer) {
      // 路径一：Lv.1 纯净零遗产开荒 —— 按主专精与初始流派路线配发零门槛本命粗制主手兵刃 + 2孔绗缝皮甲
      const starterBundle = this.createRouteStarterWeapon(pri, initDoc);
      const rusticWep = starterBundle.weapon;
      const rusticArm = createSocketedBase('quilted_armor', 2, 'normal', false);
      rusticArm.ilvl = 1;
      rusticArm.alvl = 1;
      rusticArm.reqLvlOverride = 1;
      rusticArm.reqStrOverride = 0;
      rusticArm.displayName = '风化荒野行者皮甲 [2孔隐秘底材]';
      finalizeItemDefenseAndDamage(rusticArm);
      this.registerLedgerItem(rusticWep, rKey, `char:${slotId}:equipped:weapon`);
      this.registerLedgerItem(rusticArm, rKey, `char:${slotId}:equipped:armor`);
      if (starterBundle.companionOffhand) {
        this.registerLedgerItem(starterBundle.companionOffhand, rKey, `char:${slotId}:equipped:shield`);
      }
    } else {
      // 路径二：Lv.88 终局沙盒速测号 —— 按八大修会精准配发满套本命武器 + 副手/圣盾 + 头冠 + 胸甲 + 手靴腰带，杜绝空手入地狱！
      const mkUniqOrRare = (uId, fallbackBaseId) => {
        if (typeof UNIQUES !== 'undefined' && UNIQUES.some(u => u.id === uId)) {
          return createItemFromUnique(uId, true);
        }
        return createRareItem(fallbackBaseId, 85, true, 4);
      };
      const mkSpiritSword = () => mintRandomRunewordItem('crystal_sword', 4, 'rw_spirit', { ilvl: 45 });
      const mkSpiritMonarch = () => mintRandomRunewordItem('monarch', 4, 'rw_spirit', { ilvl: 85, reqStrOverride: 60 });
      const mkHotoFlail = () => mintRandomRunewordItem('flail', 4, 'rw_hoto', { ilvl: 85 });
      const mkGriefPhaseBlade = () => mintRandomRunewordItem('phase_blade', 5, 'rw_grief', { quality: 'superior', ilvl: 85, reqDexOverride: 60 });

      const isMartial = pri === 'zealot_penitent' || pri === 'shadow_assassin' || pri === 'valkyrie_ranger';
      let eqWep = null, eqShield = null, eqHelm = null, eqArmor = null, eqGloves = null, eqBoots = null, eqBelt = null;

      if (pri === 'valkyrie_ranger') {
        eqWep = mkUniqOrRare('uniq_windforce', 'hydra_bow');
        eqWep.reqStrOverride = 60; eqWep.reqDexOverride = 60;
        eqShield = mkUniqOrRare('uniq_rift_quiver', 'bladed_quiver');
        eqHelm = mkUniqOrRare('uniq_griffon', 'diadem');
        const backupJav = mkUniqOrRare('uniq_titans_revenge', 'titan_matriarch_jav');
        backupJav.reqStrOverride = 60; backupJav.reqDexOverride = 60;
        this.registerLedgerItem(backupJav, rKey, `shared:${rKey}:stash`);
        this.registerLedgerItem(mkSpiritMonarch(), rKey, `shared:${rKey}:stash`);
      } else if (pri === 'shadow_assassin') {
        eqWep = mkUniqOrRare('uniq_bartuc', 'runic_talons');
        eqShield = mkUniqOrRare('uniq_jade_trap_claw', 'monarch');
        eqHelm = mkUniqOrRare('uniq_griffon', 'diadem');
        const backupMaClaw = mkUniqOrRare('uniq_phoenix_talon', 'katar_phoenix_talon');
        backupMaClaw.reqStrOverride = 60; backupMaClaw.reqDexOverride = 60;
        this.registerLedgerItem(backupMaClaw, rKey, `shared:${rKey}:stash`);
      } else if (pri === 'holy_crusader') {
        eqWep = mkSpiritSword();
        eqShield = mkUniqOrRare('uniq_hoz', 'zakarum_shield');
        eqHelm = mkUniqOrRare('uniq_shako', 'diadem');
        this.registerLedgerItem(mkGriefPhaseBlade(), rKey, `shared:${rKey}:stash`);
      } else if (pri === 'zealot_penitent') {
        eqWep = mkGriefPhaseBlade();
        const offChainblade = createRareItem('penitent_chainblade', 85, true, 4);
        offChainblade.reqStrOverride = 65;
        offChainblade.reqDexOverride = 65;
        eqShield = offChainblade;
        // 备用精神统盾放入同域公共箱，方便随时切路线B持盾或双手重击
        const backupShield = mkSpiritMonarch();
        this.registerLedgerItem(backupShield, rKey, `shared:${rKey}:stash`);
        eqHelm = mkUniqOrRare('uniq_guillaume', 'corona');
      } else if (pri === 'primal_druid') {
        eqWep = mkHotoFlail();
        eqShield = mkUniqOrRare('uniq_worldtree_reliquary', 'worldtree_fetish');
        eqHelm = mkUniqOrRare('uniq_jalal', 'sky_spirit');
        const backupFeralStaff = mkUniqOrRare('uniq_ribcracker_fury', 'elder_feral_staff');
        backupFeralStaff.reqStrOverride = 65;
        this.registerLedgerItem(backupFeralStaff, rKey, `shared:${rKey}:stash`);
      } else if (pri === 'necrotic_artifice') {
        eqWep = mkUniqOrRare('uniq_deaths_web', 'oaken_wand');
        eqShield = createRareItem('construct_core_shield', 85, true, 4);
        eqHelm = mkUniqOrRare('uniq_shako', 'diadem');
      } else {
        eqWep = mkUniqOrRare('uniq_oculus', 'dimensional_shard');
        eqShield = mkSpiritMonarch();
        eqHelm = mkUniqOrRare('uniq_shako', 'diadem');
      }

      eqArmor = mkUniqOrRare('uniq_vipermagi', 'serpentskin');
      eqGloves = isMartial ? mkUniqOrRare('uniq_laying_of_hands', 'vampirebone_gloves') : mkUniqOrRare('uniq_magefist', 'light_gauntlets');
      eqBoots = isMartial ? mkUniqOrRare('uniq_gorerider', 'myrmidon_greaves') : mkUniqOrRare('uniq_wartraveler', 'battle_boots');
      eqBelt = pri === 'valkyrie_ranger' ? mkUniqOrRare('uniq_razortail', 'runic_belt') : mkUniqOrRare('uniq_arachnid', 'spiderweb_sash');

      for (const [part, gear] of [
        ['weapon', eqWep], ['shield', eqShield], ['helm', eqHelm],
        ['armor', eqArmor], ['gloves', eqGloves], ['boots', eqBoots], ['belt_eq', eqBelt]
      ]) {
        if (gear) {
          if (!gear.reqStrOverride && (BASES[gear.baseId]?.qlvl || 0) >= 72) gear.reqStrOverride = 60;
          if (!gear.reqDexOverride && (BASES[gear.baseId]?.qlvl || 0) >= 72) gear.reqDexOverride = 60;
          gear.locked = true;
          this.registerLedgerItem(gear, rKey, `char:${slotId}:equipped:${part}`);
        }
      }
    }

    const newSlot = {
      slotId,
      heroName: (heroName || '无名奈非天').trim(),
      level: isPioneer ? 1 : 88,
      xp: 0,
      startMode: normalizedMode,
      realm,
      seasonId,
      hellTormentTier: 0,
      _v78SoftcoreEvacFixed: true,
      _v90GambitMigrated: true,
      charBuild: isPioneer
        ? { str: 0, dex: 0, vit: 0, ene: 0, doctrine: initDoc, secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 }
        : (initDoc === 'B' ? { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'B', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 } : null),
      primaryMastery: pri,
      secondaryMastery: sec,
      isFallenHardcore: false,
      epitaph: '',
      difficulty: isPioneer ? 'normal' : 'hell',
      unlockedDifficulties: isPioneer ? ['normal'] : ['normal', 'nightmare', 'hell'],
      clearedDifficulties: isPioneer ? [] : ['normal', 'nightmare'],
      honorTitle: isPioneer ? '' : '庇护所先驱',
      activeWeaponSet: 1,
      sunderEnabled: !isPioneer && realm === 'softcore',
      ironGolem: (!isPioneer && pri === 'necrotic_artifice') ? { sourceName: '初始钢铁构装核', meditationLvl: 12, convictionLvl: 0, cbPct: 25, hp: 3400, maxHp: 3400 } : null,
      tpScrolls: 3,
      activeShrines: [],
      dagNodes: this.generate15LayerDag((Date.now() ^ Math.floor(Math.random() * 0xffffff)) & 0x7fffffff, isPioneer ? 'normal' : 'hell'),
      currentNodeId: 'd0_camp'
    };
    syncSlotCharBuildV2(newSlot);
    this.slots.push(newSlot);
    this.loadSlotIntoLiveGame(slotId, true);
    this.flushToIdb(false);
    showToast(`已创建【${isPioneer ? 'Lv.1 纯净零遗产开荒' : 'Lv.88 终局沙盒速测号'} · ${realm === 'hardcore' ? '专家HC' : '软核SC'}】角色：${newSlot.heroName}`, 'gold');
    return true;
  },


  renderExpeditionAndSlotsUI() {
    getUiHooks().renderExpeditionAndSlotsUI();
  },

  syncLedgerScopesAndSave() {
    this.captureLiveGameIntoActiveSlot();
    this.flushToIdb(true);
  },

  async flushToIdb(silent = true): Promise<boolean> {
    this.captureLiveGameIntoActiveSlot();
    if (Array.isArray(this.slots)) {
      for (const s of this.slots) syncSlotCharBuildV2(s);
    }
    const payloadObj = {
      slots: this.slots,
      realms: this.realms,
      itemsLedger: this.itemsLedger,
      activeSlotId: this.activeSlotId,
    };
    const checksumCrc32 = crc32Hex(JSON.stringify(payloadObj));
    const tag = this.activeBufferTag as 'A' | 'B';
    const bundle = {
      ...payloadObj,
      v44CleanRosterMigrated: true,
      bufferTag: tag,
      checksumCrc32,
      savedAt: Date.now(),
      unclaimedOfflineSeconds: Math.max(0, Math.floor(this.unclaimedOfflineSeconds || 0)),
      schemaVersion: 2
    };
    const adapter = this.getStorageAdapter();
    let saved = false;
    try {
      saved = Boolean(await adapter.saveRollingBuffer(tag, bundle, {
        slots: this.slots,
        realms: Object.values(this.realms),
        items: Object.values(this.itemsLedger),
      }));
    } catch {
      saved = false;
    }
    if (!saved) {
      getUiHooks().updateIdbBadgeUI(`${adapter.displayLabel} · 落盘失败`);
      showToast(`存档落盘失败（${adapter.displayLabel} 写入失败或不可用），进度未持久化`, 'error');
      return false;
    }
    this.lastCrc32 = checksumCrc32;
    this.activeBufferTag = tag === 'A' ? 'B' : 'A';
    this.updateIdbBadge(tag);
    if (!silent) showToast(`已通过原子事务落盘至 ${adapter.displayLabel} [缓冲槽 ${tag} · CRC32 ${checksumCrc32}]`, 'gold');
    return true;
  },

  unclaimedOfflineSeconds: 0,
  lastLiveHeartbeatAtMs: Date.now(),

  accrueOfflineSecondsFromClockGap(nowMs = Date.now()): number {
    const prev = typeof this.lastLiveHeartbeatAtMs === 'number' && this.lastLiveHeartbeatAtMs > 0 ? this.lastLiveHeartbeatAtMs : nowMs;
    this.lastLiveHeartbeatAtMs = nowMs;
    if (Game.paused || !Array.isArray(this.slots) || this.slots.length === 0) return this.unclaimedOfflineSeconds || 0;
    const gapSec = Math.floor(Math.max(0, nowMs - prev) / 1000);
    if (gapSec >= 5) {
      const maxSec = (getGrailBonuses().offlineCapHours || 72) * 3600;
      this.unclaimedOfflineSeconds = Math.min(maxSec, (this.unclaimedOfflineSeconds || 0) + gapSec);
    }
    return this.unclaimedOfflineSeconds || 0;
  },

  getUnclaimedOfflineSeconds(): number {
    return Math.max(0, Math.floor(this.unclaimedOfflineSeconds || 0));
  },

  consumeUnclaimedOfflineSeconds(maxRequestedSec?: number): number {
    const avail = Math.max(0, Math.floor(this.unclaimedOfflineSeconds || 0));
    if (avail <= 0) return 0;
    const take = typeof maxRequestedSec === 'number' && maxRequestedSec > 0 ? Math.min(avail, Math.floor(maxRequestedSec)) : avail;
    this.unclaimedOfflineSeconds = Math.max(0, avail - take);
    this.lastLiveHeartbeatAtMs = Date.now();
    return take;
  },

  updateIdbBadge(writtenTag?: string) {
    const adapter = this.getStorageAdapter();
    const text = `${adapter.displayLabel} · 槽${writtenTag || this.activeBufferTag} · CRC:${this.lastCrc32.slice(0, 6)}`;
    getUiHooks().updateIdbBadgeUI(text);
  },

  async wipeAllChronicleData() {
    if (this.v3Session) {
      getUiHooks().hideModalById('wipeAllChronicleModal');
      showToast('V3 正式隔离存档域遵循只读保护规范（17:F10），不授予整库清空权限；可在选人厅管理单个先驱。', 'warn');
      return false;
    }
    this.armedDeleteSlotId = null;
    this.armedPureReset = false;
    if (this.armedDeleteTimer) { clearTimeout(this.armedDeleteTimer); this.armedDeleteTimer = null; }
    this.unclaimedOfflineSeconds = 0;
    this.lastLiveHeartbeatAtMs = Date.now();
    this.slots = [];
    this.realms = {};
    this.itemsLedger = {};
    this.activeSlotId = '';
    this.v44CleanRosterMigrated = true;

    Game.atlasPoints = 0;
    Game.atlasRanks = { at_tz_surge: 0, at_rune_echo: 0, at_worldstone: 0, at_pack_size: 0 };
    Game.logs = [];
    Stage6Runtime.carriesCubeInBag = true;
    Stage6Runtime.placedCharms = [];
    Stage6Runtime.reserveCharms = [];
    Stage6Runtime.lastCraftedAmulet = null;
    Stage6Runtime.lastCraftedBlood = null;
    Stage6Runtime.lastCraftedItem = null;
    Stage7Runtime.keys = { terror: 0, hate: 0, destruction: 0 };
    Stage7Runtime.organs = { horn: 0, eye: 0, brain: 0 };
    Stage7Runtime.essences = { twisted: 0, charged: 0, burning: 0, festering: 0 };
    Stage7Runtime.absolutionTokens = 0;
    Stage7Runtime.ubersSlain = 0;
    Stage7Runtime.cowsCleared = 0;
    Stage7Runtime.worldEventPct = 0;
    Stage7Runtime.activeSpecialEncounter = null;
    Stage7Runtime.lastDroppedTorch = null;
    Stage7Runtime.lastDroppedAnni = null;
    Stage7Runtime.heroAmplifyTicks = 0;
    GheedGambleRuntime.lastGambledItems = [];
    GheedGambleRuntime.lastGambleSummary = null;
    GheedGambleRuntime.lastBlueAmuletIlvl = null;
    ItemProcRuntime.totalProcTriggers = 0;
    ItemProcRuntime.lastProcSummary = '';
    ItemProcRuntime.lastTickByProc = {};

    this.loadSlotIntoLiveGame('', true);
    await this.getStorageAdapter().wipeAll();
    await this.flushToIdb(true);
    await this.flushToIdb(true);

    getUiHooks().hideModalById('wipeAllChronicleModal');
    getUiHooks().openCampfireHall();
    this.renderExpeditionAndSlotsUI();
    renderAll();
    SoundFx.corruptSlam(false);
    showToast('已彻底清空全部存档！所有角色、仓库、符文、宝珠、粉尘通货与图鉴均已归零', 'gold');
  },

  exportArchiveString() {
    this.captureLiveGameIntoActiveSlot();
    const payload = {
      v: 26,
      slots: this.slots,
      realms: this.realms,
      itemsLedger: this.itemsLedger,
      activeSlotId: this.activeSlotId,
      crc: this.lastCrc32,
    };
    return 'PD-CHRONICLE-V2-' + encodeBase64Utf8(JSON.stringify(payload));
  },

  async importArchiveString(rawStr: string): Promise<boolean> {
    const isPlainObj = (v: any): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    try {
      const clean = (rawStr || '').trim();
      if (!clean.startsWith('PD-CHRONICLE-V2-') && !clean.startsWith('D2CHRONICLE-V2-')) {
        showToast('无效的编年史存档码前缀（需以 PD-CHRONICLE-V2- 开头）', 'error');
        return false;
      }
      const obj = JSON.parse(decodeBase64Utf8(clean.replace(/^(PD-CHRONICLE-V2-|D2CHRONICLE-V2-)/, '')));
      if (!isPlainObj(obj) || !Array.isArray(obj.slots) || !isPlainObj(obj.realms) || !isPlainObj(obj.itemsLedger)) {
        throw new Error('bad structure');
      }
      for (let i = 0; i < obj.slots.length; i++) {
        const s = obj.slots[i];
        if (!isPlainObj(s) || typeof s.slotId !== 'string' || !s.slotId.trim() || typeof s.realm !== 'string' || !s.realm.trim()) {
          throw new Error(`invalid slot at index ${i}`);
        }
      }
      for (const [rk, rv] of Object.entries(obj.realms)) {
        if (!rk || !isPlainObj(rv)) {
          throw new Error(`invalid realm entry: ${rk}`);
        }
      }
      for (const [ik, iv] of Object.entries(obj.itemsLedger)) {
        if (!isPlainObj(iv) || typeof iv.ownerScope !== 'string' || !iv.ownerScope.trim() || typeof iv.uid !== 'string' || !iv.uid.trim()) {
          throw new Error(`invalid item ledger entry: ${ik}`);
        }
      }
      if (obj.activeSlotId != null && typeof obj.activeSlotId !== 'string') {
        throw new Error('invalid activeSlotId');
      }

      const candidateActiveSlotId = (obj.activeSlotId && obj.slots.some((s: any) => s.slotId === obj.activeSlotId))
        ? obj.activeSlotId
        : (obj.slots[0]?.slotId || '');

      if (this.hasActiveCharacter()) {
        this.captureLiveGameIntoActiveSlot();
      }
      const rollbackSnapshot = {
        slots: JSON.parse(JSON.stringify(this.slots)),
        realms: JSON.parse(JSON.stringify(this.realms)),
        itemsLedger: JSON.parse(JSON.stringify(this.itemsLedger)),
        activeSlotId: this.activeSlotId,
      };

      try {
        this.slots = obj.slots;
        for (const s of this.slots) syncSlotCharBuildV2(s);
        this.realms = obj.realms;
        this.itemsLedger = obj.itemsLedger;
        this.activeSlotId = candidateActiveSlotId;
        this.loadSlotIntoLiveGame(this.activeSlotId, true);
      } catch (loadErr) {
        this.slots = rollbackSnapshot.slots;
        this.realms = rollbackSnapshot.realms;
        this.itemsLedger = rollbackSnapshot.itemsLedger;
        this.activeSlotId = rollbackSnapshot.activeSlotId;
        this.loadSlotIntoLiveGame(this.activeSlotId, true);
        throw loadErr;
      }

      await this.flushToIdb(false);
      this.renderExpeditionAndSlotsUI();
      getUiHooks().renderArchiveModalIfOpen();
      return true;
    } catch (e: any) {
      showToast('存档码解析异常：' + (e?.message || String(e)), 'error');
      return false;
    }
  },
};

export function getHeroXpProgressSnapshot(slotArg: any = null) {
  return ChronicleRuntime.getHeroXpProgressSnapshot(slotArg);
}
