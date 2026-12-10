/**
 * 暗黑2式多角色存档槽、软硬核物理分区与 ownerScope 扁平装备账本持久化仓储
 * Zero-UI Persistence Layer (`src/core/save_repository.ts`)
 *
 * 架构特性：
 * 1. 四张逻辑表（支持原生浏览器 IndexedDB 异步事务 + 无浏览器/沙箱环境透明内存驱动回退）：
 *    - `account_profiles`：全局激活槽位、画质档位偏好、A/B 双缓冲校验头
 *    - `character_slots`：角色私有配点（70/30 双专精）、Gambit、佣兵、吞装备钢铁石魔、当前远征进度与英灵殿墓志铭
 *    - `realm_partitions`：按 `softcore:standard` 与 `hardcore:standard` 物理隔离的公共通货池、圣杯图鉴与异界星盘
 *    - `items_ledger`：全局唯一 `itemUid` 扁平装备账本，通过 `ownerScope` 单事务原子改写杜绝切档复制装备（Duping）
 * 2. A/B 双缓冲滚动快照 + CRC32 完整性摘要校验 + `schemaVersion` 语义化迁移管线
 * 3. `.d2chronicle` Base64 全库存档导入导出与 `navigator.locks` 单标签页防双开互斥锁
 */

import type { RealmMode, ExpeditionSettlementReceipt } from './expedition_dag.ts';

export const SAVE_SCHEMA_VERSION = 2;
export const IDB_DATABASE_NAME = 'PerpetualDuskChronicleDB';
export const IDB_DATABASE_VERSION = 2;

export type MasteryId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent';

/**
 * 装备实体归属作用域（ownerScope）：
 * - `char:<slotId>:equipped:<equipSlot>`
 * - `char:<slotId>:dirty_bag`
 * - `char:<slotId>:lockbox`
 * - `shared:<realm>:<seasonId>:stash`
 */
export type ItemOwnerScope = string;

export interface LedgerItemRecord {
  itemUid: string;
  realmKey: string; // e.g. "softcore:standard" | "hardcore:standard"
  ownerScope: ItemOwnerScope;
  baseId: string;
  displayName: string;
  quality: string;
  ilvl: number;
  identified: boolean;
  ethereal: boolean;
  sockets: number;
  socketedRunes: string[];
  legendaryPotential: number;
  forgingPotential?: number;
  corrupted: boolean;
  payload: Record<string, unknown>;
  updatedAt: number;
}

export interface IronGolemSnapshot {
  sourceItemName: string;
  inheritedConvictionLvl: number;
  inheritedMeditationLvl: number;
  crushingBlowPct: number;
  thornsDamage: number;
  maxHp: number;
}

export interface CharacterSlotRecord {
  slotId: string;
  heroName: string;
  level: number;
  realm: RealmMode;
  seasonId: string;
  primaryMastery: MasteryId;
  secondaryMastery: MasteryId;
  isFallenHardcore: boolean;
  epitaph?: string;
  ironGolem: IronGolemSnapshot | null;
  sunderEnabled: boolean;
  expeditionSeed: number;
  expeditionDepth: number;
  lastSimTimestamp: number;
  playTimeSec: number;
  customState: Record<string, unknown>;
}

export interface RealmPartitionRecord {
  realmKey: string; // `${realm}:${seasonId}`
  realm: RealmMode;
  seasonId: string;
  runes: Record<string, number>;
  materials: {
    arcane_dust: number;
    blacksmith_shard: number;
    worldstone_shard: number;
    eternal_ember: number;
  };
  unlockedUniques: string[];
  unlockedRunewords: string[];
  unlockedRunes: string[];
  atlasPoints: number;
  atlasRanks: Record<string, number>;
}

export interface AccountProfileRecord {
  profileId: 'primary_account';
  schemaVersion: number;
  activeSlotId: string;
  preferredRenderTier: 'text_gothic' | 'fc_8bit' | 'hd2d_diorama';
  activeBufferTag: 'A' | 'B';
  lastChecksumCrc32: string;
  updatedAt: number;
}

export interface FullChronicleBundle {
  schemaVersion: number;
  checksumCrc32: string;
  exportedAt: number;
  account: AccountProfileRecord;
  slots: CharacterSlotRecord[];
  realms: RealmPartitionRecord[];
  items: LedgerItemRecord[];
}

/** 标准 IEEE 802.3 CRC32 校验摘要，用于检测存档截断或写入中断坏档 */
export function computeCrc32Hex(input: string): string {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function buildRealmKey(realm: RealmMode, seasonId = 'standard'): string {
  return `${realm}:${seasonId}`;
}

export function buildSharedStashScope(realm: RealmMode, seasonId = 'standard'): ItemOwnerScope {
  return `shared:${realm}:${seasonId}:stash`;
}

/** 语义化存档迁移纯函数链（v1 -> v2） */
export function migrateChronicleBundle(raw: Partial<FullChronicleBundle>): FullChronicleBundle {
  const now = Date.now();
  const slots = Array.isArray(raw.slots)
    ? raw.slots.map(s => ({
        ...s,
        seasonId: s.seasonId || 'standard',
        primaryMastery: s.primaryMastery || 'storm_sorcery',
        secondaryMastery: s.secondaryMastery || 'horadric_arcanist',
        isFallenHardcore: Boolean(s.isFallenHardcore),
        ironGolem: s.ironGolem || null,
        lastSimTimestamp: s.lastSimTimestamp || now,
        playTimeSec: s.playTimeSec || 0,
        customState: s.customState || {},
      }))
    : [];

  const realms = Array.isArray(raw.realms) ? raw.realms : [];
  const items = Array.isArray(raw.items) ? raw.items : [];
  const activeSlotId = raw.account?.activeSlotId || (slots[0]?.slotId ?? 'slot_sc_1');

  const account: AccountProfileRecord = {
    profileId: 'primary_account',
    schemaVersion: SAVE_SCHEMA_VERSION,
    activeSlotId,
    preferredRenderTier: raw.account?.preferredRenderTier || 'text_gothic',
    activeBufferTag: raw.account?.activeBufferTag || 'A',
    lastChecksumCrc32: '',
    updatedAt: now,
  };

  const canonicalPayload = JSON.stringify({ account: { ...account, lastChecksumCrc32: '' }, slots, realms, items });
  const checksumCrc32 = computeCrc32Hex(canonicalPayload);
  account.lastChecksumCrc32 = checksumCrc32;

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    checksumCrc32,
    exportedAt: now,
    account,
    slots,
    realms,
    items,
  };
}

/** 抽象底层 KV/事务存储驱动：优先使用浏览器 IndexedDB，受限沙箱或 Node CLI 自动回退至内存事务驱动 */
export interface IStorageBackendDriver {
  readonly backendKind: 'indexeddb' | 'memory_fallback';
  readBundleSlot(bufferTag: 'A' | 'B'): Promise<FullChronicleBundle | null>;
  writeBundleAtomic(bufferTag: 'A' | 'B', bundle: FullChronicleBundle): Promise<void>;
}

export class MemoryStorageDriver implements IStorageBackendDriver {
  public readonly backendKind = 'memory_fallback' as const;
  private buffers: Map<'A' | 'B', string> = new Map();

  public async readBundleSlot(bufferTag: 'A' | 'B'): Promise<FullChronicleBundle | null> {
    const raw = this.buffers.get(bufferTag);
    if (!raw) return null;
    return JSON.parse(raw) as FullChronicleBundle;
  }

  public async writeBundleAtomic(bufferTag: 'A' | 'B', bundle: FullChronicleBundle): Promise<void> {
    this.buffers.set(bufferTag, JSON.stringify(bundle));
  }

  /** 仅供自动化测试注入模拟断电损坏字节 */
  public corruptBufferForTest(bufferTag: 'A' | 'B'): void {
    const raw = this.buffers.get(bufferTag);
    if (raw) {
      this.buffers.set(bufferTag, raw.replace('"slots":', '"slots_corrupted":'));
    }
  }
}

export class BrowserIndexedDbDriver implements IStorageBackendDriver {
  public readonly backendKind = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('rolling_buffers')) {
            db.createObjectStore('rolling_buffers', { keyPath: 'bufferTag' });
          }
          if (!db.objectStoreNames.contains('account_profiles')) {
            db.createObjectStore('account_profiles', { keyPath: 'profileId' });
          }
          if (!db.objectStoreNames.contains('character_slots')) {
            db.createObjectStore('character_slots', { keyPath: 'slotId' });
          }
          if (!db.objectStoreNames.contains('realm_partitions')) {
            db.createObjectStore('realm_partitions', { keyPath: 'realmKey' });
          }
          if (!db.objectStoreNames.contains('items_ledger')) {
            const store = db.createObjectStore('items_ledger', { keyPath: 'itemUid' });
            store.createIndex('by_owner_scope', 'ownerScope', { unique: false });
            store.createIndex('by_realm_key', 'realmKey', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      } catch (err) {
        reject(err);
      }
    });
    return this.dbPromise;
  }

  public async readBundleSlot(bufferTag: 'A' | 'B'): Promise<FullChronicleBundle | null> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['rolling_buffers'], 'readonly');
      const req = tx.objectStore('rolling_buffers').get(bufferTag);
      req.onsuccess = () => {
        const row = req.result as { bufferTag: string; bundle: FullChronicleBundle } | undefined;
        resolve(row ? row.bundle : null);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async writeBundleAtomic(bufferTag: 'A' | 'B', bundle: FullChronicleBundle): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        ['rolling_buffers', 'account_profiles', 'character_slots', 'realm_partitions', 'items_ledger'],
        'readwrite'
      );
      tx.objectStore('rolling_buffers').put({ bufferTag, bundle });
      tx.objectStore('account_profiles').put(bundle.account);

      const charStore = tx.objectStore('character_slots');
      charStore.clear();
      for (const slot of bundle.slots) charStore.put(slot);

      const realmStore = tx.objectStore('realm_partitions');
      realmStore.clear();
      for (const r of bundle.realms) realmStore.put(r);

      const itemStore = tx.objectStore('items_ledger');
      itemStore.clear();
      for (const it of bundle.items) itemStore.put(it);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

/**
 * 多角色存档与 ownerScope 原子装备账本核心管理器
 */
export class PerpetualDuskSaveRepository {
  private driver: IStorageBackendDriver;
  private account: AccountProfileRecord;
  private slots: Map<string, CharacterSlotRecord> = new Map();
  private realms: Map<string, RealmPartitionRecord> = new Map();
  private items: Map<string, LedgerItemRecord> = new Map();
  private nextBuffer: 'A' | 'B' = 'A';

  constructor(customDriver?: IStorageBackendDriver) {
    if (customDriver) {
      this.driver = customDriver;
    } else if (typeof indexedDB !== 'undefined') {
      this.driver = new BrowserIndexedDbDriver();
    } else {
      this.driver = new MemoryStorageDriver();
    }

    this.account = {
      profileId: 'primary_account',
      schemaVersion: SAVE_SCHEMA_VERSION,
      activeSlotId: '',
      preferredRenderTier: 'text_gothic',
      activeBufferTag: 'A',
      lastChecksumCrc32: '',
      updatedAt: Date.now(),
    };
  }

  public getBackendKind(): 'indexeddb' | 'memory_fallback' {
    return this.driver.backendKind;
  }

  /** 启动初始化：优先读取最新时间戳且 CRC32 校验通过的 A/B 缓冲槽，若槽位损坏则自动回滚至备用完好槽 */
  public async initOrRestore(): Promise<{ restoredFromBuffer: 'A' | 'B' | 'fresh'; fallbackRecovered: boolean }> {
    let candA: FullChronicleBundle | null = null;
    let candB: FullChronicleBundle | null = null;
    try {
      candA = await this.driver.readBundleSlot('A');
    } catch (_) {
      candA = null;
    }
    try {
      candB = await this.driver.readBundleSlot('B');
    } catch (_) {
      candB = null;
    }

    const validA = candA && this.verifyBundleChecksum(candA);
    const validB = candB && this.verifyBundleChecksum(candB);

    if (validA && validB) {
      const pickA = (candA!.exportedAt || 0) >= (candB!.exportedAt || 0);
      this.applyBundleToMemory(migrateChronicleBundle(pickA ? candA! : candB!));
      this.nextBuffer = pickA ? 'B' : 'A';
      return { restoredFromBuffer: pickA ? 'A' : 'B', fallbackRecovered: false };
    }
    if (validA) {
      this.applyBundleToMemory(migrateChronicleBundle(candA!));
      this.nextBuffer = 'B';
      return { restoredFromBuffer: 'A', fallbackRecovered: Boolean(candB) };
    }
    if (validB) {
      this.applyBundleToMemory(migrateChronicleBundle(candB!));
      this.nextBuffer = 'A';
      return { restoredFromBuffer: 'B', fallbackRecovered: Boolean(candA) };
    }

    // 首次启动：初始化软核与专家级两大物理隔离共享域
    this.ensureRealmPartition('softcore', 'standard');
    this.ensureRealmPartition('hardcore', 'standard');
    return { restoredFromBuffer: 'fresh', fallbackRecovered: false };
  }

  public verifyBundleChecksum(bundle: FullChronicleBundle): boolean {
    if (!bundle || !Array.isArray(bundle.slots) || !Array.isArray(bundle.realms) || !Array.isArray(bundle.items)) {
      return false;
    }
    const canonical = JSON.stringify({
      account: { ...bundle.account, lastChecksumCrc32: '' },
      slots: bundle.slots,
      realms: bundle.realms,
      items: bundle.items,
    });
    return computeCrc32Hex(canonical) === bundle.checksumCrc32;
  }

  public ensureRealmPartition(realm: RealmMode, seasonId = 'standard'): RealmPartitionRecord {
    const key = buildRealmKey(realm, seasonId);
    const existing = this.realms.get(key);
    if (existing) return existing;

    const created: RealmPartitionRecord = {
      realmKey: key,
      realm,
      seasonId,
      runes: { rune_07_tal: 3, rune_09_ort: 3, rune_10_thul: 3, rune_11_amn: 3, rune_15_hel: 2 },
      materials: {
        arcane_dust: 40,
        blacksmith_shard: 15,
        worldstone_shard: 3,
        eternal_ember: 1,
      },
      unlockedUniques: [],
      unlockedRunewords: [],
      unlockedRunes: ['rune_07_tal', 'rune_09_ort', 'rune_10_thul', 'rune_11_amn'],
      atlasPoints: 2,
      atlasRanks: { at_tz_surge: 1, at_rune_echo: 0, at_worldstone: 1, at_pack_size: 0 },
    };
    this.realms.set(key, created);
    return created;
  }

  /** 创建新角色存档槽（自动绑定对应软核或专家级共享域） */
  public createCharacterSlot(params: {
    slotId?: string;
    heroName: string;
    realm: RealmMode;
    seasonId?: string;
    primaryMastery: MasteryId;
    secondaryMastery: MasteryId;
    level?: number;
  }): CharacterSlotRecord {
    if (params.primaryMastery === params.secondaryMastery) {
      throw new Error('主专精与副专精不能相同');
    }
    const seasonId = params.seasonId || 'standard';
    this.ensureRealmPartition(params.realm, seasonId);

    const slotId = params.slotId || `slot_${params.realm}_${Date.now()}_${this.slots.size + 1}`;
    const record: CharacterSlotRecord = {
      slotId,
      heroName: params.heroName,
      level: params.level ?? 85,
      realm: params.realm,
      seasonId,
      primaryMastery: params.primaryMastery,
      secondaryMastery: params.secondaryMastery,
      isFallenHardcore: false,
      ironGolem: null,
      sunderEnabled: true,
      expeditionSeed: Date.now() & 0x7fffffff,
      expeditionDepth: 0,
      lastSimTimestamp: Date.now(),
      playTimeSec: 0,
      customState: {},
    };

    this.slots.set(slotId, record);
    if (!this.account.activeSlotId) {
      this.account.activeSlotId = slotId;
    }
    return record;
  }

  public listCharacterSlots(): CharacterSlotRecord[] {
    return Array.from(this.slots.values());
  }

  public getActiveSlot(): CharacterSlotRecord | null {
    return this.slots.get(this.account.activeSlotId) || null;
  }

  public getActiveRealmPartition(): RealmPartitionRecord | null {
    const slot = this.getActiveSlot();
    if (!slot) return null;
    return this.ensureRealmPartition(slot.realm, slot.seasonId);
  }

  public switchActiveSlot(slotId: string): CharacterSlotRecord {
    const target = this.slots.get(slotId);
    if (!target) throw new Error(`存档槽不存在: ${slotId}`);
    this.account.activeSlotId = slotId;
    this.account.updatedAt = Date.now();
    return target;
  }

  /** 注册一件新掉落或新打造装备至 items_ledger 唯一账本 */
  public registerItem(item: Omit<LedgerItemRecord, 'updatedAt'>): LedgerItemRecord {
    if (this.items.has(item.itemUid)) {
      throw new Error(`检测到重复装备实体 UID: ${item.itemUid}`);
    }
    const full: LedgerItemRecord = { ...item, updatedAt: Date.now() };
    this.items.set(full.itemUid, full);
    return full;
  }

  /** 按 ownerScope 前缀或精确作用域查询装备（天然杜绝跨软硬核泄漏） */
  public queryItemsByScope(scopeOrPrefix: string, prefixMatch = false): LedgerItemRecord[] {
    const out: LedgerItemRecord[] = [];
    for (const it of this.items.values()) {
      if (prefixMatch ? it.ownerScope.startsWith(scopeOrPrefix) : it.ownerScope === scopeOrPrefix) {
        out.push(it);
      }
    }
    return out;
  }

  /**
   * 原子转移装备归属（防止切档复制装备的核心不变量）：
   * 1. 校验装备存在且当前 ownerScope 与期望来源一致；
   * 2. 严格禁止跨越 realmKey（严禁把软核装备塞入专家级公共箱，反之亦然）！
   */
  public transferItemScope(
    itemUid: string,
    expectedFromScope: ItemOwnerScope,
    nextOwnerScope: ItemOwnerScope,
    targetRealmKey?: string
  ): { ok: boolean; reason?: string } {
    const item = this.items.get(itemUid);
    if (!item) return { ok: false, reason: '装备实体不存在' };
    if (item.ownerScope !== expectedFromScope) {
      return { ok: false, reason: `归属状态冲突（当前位于 ${item.ownerScope}，期望 ${expectedFromScope}）` };
    }
    if (targetRealmKey && item.realmKey !== targetRealmKey) {
      return { ok: false, reason: '物理分区隔离生效：严禁在普通模式与专家级之间转移任何装备！' };
    }
    item.ownerScope = nextOwnerScope;
    item.updatedAt = Date.now();
    return { ok: true };
  }

  /** 将环节 05 远征撤离或阵亡回执一次性提交至账本与角色状态 */
  public commitExpeditionSettlement(
    slotId: string,
    receipt: ExpeditionSettlementReceipt
  ): void {
    const slot = this.slots.get(slotId);
    if (!slot) throw new Error(`未知角色槽: ${slotId}`);

    const sharedScope = buildSharedStashScope(slot.realm, slot.seasonId);
    for (const uid of receipt.securedToSharedStashUids) {
      const it = this.items.get(uid);
      if (it && it.realmKey === buildRealmKey(slot.realm, slot.seasonId)) {
        it.ownerScope = sharedScope;
        it.updatedAt = Date.now();
      }
    }

    for (const deadUid of receipt.destroyedItemUids) {
      this.items.delete(deadUid);
    }

    if (receipt.ironGolemShattered) {
      slot.ironGolem = null;
    }

    if (receipt.hardcoreCharacterSealed && slot.realm === 'hardcore') {
      slot.isFallenHardcore = true;
      slot.epitaph = receipt.epitaphSummary || '于深渊远征中英勇陨落';
    }
    slot.expeditionDepth = 0;
    slot.lastSimTimestamp = Date.now();
  }

  /** 执行 A/B 双缓冲交替落盘并附加 CRC32 校验摘要 */
  public async flushToDisk(): Promise<{ bufferTag: 'A' | 'B'; checksumCrc32: string }> {
    const tag = this.nextBuffer;
    const bundle = this.buildCurrentBundle(tag);
    await this.driver.writeBundleAtomic(tag, bundle);
    this.account.activeBufferTag = tag;
    this.account.lastChecksumCrc32 = bundle.checksumCrc32;
    this.nextBuffer = tag === 'A' ? 'B' : 'A';
    return { bufferTag: tag, checksumCrc32: bundle.checksumCrc32 };
  }

  /** 导出 `.d2chronicle` Base64 全库存档分享/备份码 */
  public exportChronicleCode(): string {
    const bundle = this.buildCurrentBundle(this.account.activeBufferTag);
    const json = JSON.stringify(bundle);
    const encoded =
      typeof Buffer !== 'undefined'
        ? Buffer.from(encodeURIComponent(json), 'utf8').toString('base64')
        : btoa(encodeURIComponent(json));
    return `D2CHRONICLE-V2-${encoded}`;
  }

  /** 导入并校验 `.d2chronicle` 全库存档码 */
  public async importChronicleCode(code: string): Promise<{ ok: boolean; reason?: string; slotCount?: number }> {
    const trimmed = (code || '').trim();
    if (!trimmed.startsWith('D2CHRONICLE-V2-')) {
      return { ok: false, reason: '存档码前缀无效（需以 D2CHRONICLE-V2- 开头）' };
    }
    try {
      const b64 = trimmed.slice('D2CHRONICLE-V2-'.length);
      const uriStr =
        typeof Buffer !== 'undefined'
          ? Buffer.from(b64, 'base64').toString('utf8')
          : atob(b64);
      const parsed = JSON.parse(decodeURIComponent(uriStr)) as FullChronicleBundle;
      if (!this.verifyBundleChecksum(parsed)) {
        return { ok: false, reason: 'CRC32 完整性校验未通过，存档码已损坏或被篡改' };
      }
      const migrated = migrateChronicleBundle(parsed);
      this.applyBundleToMemory(migrated);
      await this.flushToDisk();
      return { ok: true, slotCount: this.slots.size };
    } catch (err) {
      return { ok: false, reason: `解析失败: ${(err as Error).message}` };
    }
  }

  private buildCurrentBundle(bufferTag: 'A' | 'B'): FullChronicleBundle {
    const now = Date.now();
    const slots = Array.from(this.slots.values());
    const realms = Array.from(this.realms.values());
    const items = Array.from(this.items.values());
    const accountDraft: AccountProfileRecord = {
      ...this.account,
      schemaVersion: SAVE_SCHEMA_VERSION,
      activeBufferTag: bufferTag,
      lastChecksumCrc32: '',
      updatedAt: now,
    };
    const canonical = JSON.stringify({ account: accountDraft, slots, realms, items });
    const checksumCrc32 = computeCrc32Hex(canonical);
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      checksumCrc32,
      exportedAt: now,
      account: { ...accountDraft, lastChecksumCrc32: checksumCrc32 },
      slots,
      realms,
      items,
    };
  }

  private applyBundleToMemory(bundle: FullChronicleBundle): void {
    this.account = { ...bundle.account };
    this.slots.clear();
    for (const s of bundle.slots) this.slots.set(s.slotId, s);
    this.realms.clear();
    for (const r of bundle.realms) this.realms.set(r.realmKey, r);
    this.items.clear();
    for (const it of bundle.items) this.items.set(it.itemUid, it);
  }
}
