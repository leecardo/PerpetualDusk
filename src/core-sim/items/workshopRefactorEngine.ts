/**
 * Layer 1 Zero-DOM Pure Workshop Rules, Routing, Preview, Quote & Fingerprint Engine
 * (`src/core-sim/items/workshopRefactorEngine.ts`)
 *
 * Implements `docs/12_WORKSHOP_REFACTOR.md` §2, §4, §5, §6.1 pure read-only evaluators:
 * - Canonical 4-category × 10-page routing & safe fallback (`normalizeWorkshopTab` -> `'runeword'`)
 * - Independent `mid` / `late` milestone visibility + active-tab visibility exception
 * - Zero-side-effect previews, unified material quote tables (`材料｜需求｜持有｜缺口`),
 *   pre-commit target/material fingerprint verification, and factual before/after diff summaries.
 *
 * STRICT INVARIANT: 100% Zero-DOM (`typeof window`/`document` untouched), ZERO RNG calls,
 * ZERO mutation of `Game` state or item objects.
 */
import {
  BASES,
  RUNES,
  RUNE_MAP,
  RUNEWORDS,
  HORADRIC_JEWELS,
  SET_FAMILIES,
  SET_ITEMS,
  AFFIX_POOL,
  ATLAS_NODES,
  BASE_TIER_UPGRADE_CHAIN,
  matchesRunewordBase,
  formatStatLine,
} from '../data';
import { Game } from '../state';
import {
  ensureSlotQuestRewards,
  ensureSlotWaypointFields,
  checkCanEquipToTarget,
} from '../formulas/statsAndPierce';
import {
  getUsedSocketCount,
  resolveSocketedJewelLabel,
  getBaseUpgradeRecipeSpec,
  calcRuneReqLevelForHost,
} from './itemFactory';
import { findItemAnywhere, getAllOwnedItems, isCraftableRareOrOrange, Stage6Runtime, GheedGambleRuntime } from './craftingAndCube';
import { Stage7Runtime } from '../combat/monsterEcology';
import { ChronicleRuntime } from '../combat/chronicleKernel';
import { getActiveRealmContextInfo, isBlankBaseItem, evaluateRunewordRecipeReadiness } from './inventoryRefactorEngine';

export type WorkshopCategoryId = 'forge' | 'ritual' | 'trade' | 'endgame';

export type WorkshopTabId =
  | 'runeword'
  | 'cube_socket'
  | 'fp'
  | 'caster_craft'
  | 'relic_creation'
  | 'lp'
  | 'corrupt'
  | 'gamble'
  | 'pandemonium'
  | 'atlas_embed';

export type WorkshopTierId = 'base' | 'mid' | 'late';

export interface WorkshopCategorySpec {
  id: WorkshopCategoryId;
  label: string;
  order: number;
}

export interface WorkshopTabSpec {
  id: WorkshopTabId;
  category: WorkshopCategoryId;
  title: string;
  tier: WorkshopTierId;
  entriesLabel: string;
  summaryDesc: string;
  fullWidth: boolean;
}

export const WORKSHOP_CATEGORIES: readonly WorkshopCategorySpec[] = [
  { id: 'forge', label: '锻造', order: 1 },
  { id: 'ritual', label: '秘仪', order: 2 },
  { id: 'trade', label: '交易', order: 3 },
  { id: 'endgame', label: '终局', order: 4 },
];

export const WORKSHOP_TAB_SPECS: readonly WorkshopTabSpec[] = [
  {
    id: 'runeword',
    category: 'forge',
    title: '符文镶嵌',
    tier: 'base',
    entriesLabel: '符文、宝珠、配方、洗孔',
    summaryDesc: '按序镶入符文唤醒符文之语，或镶嵌宝珠与使用 15# 海尔洗空插槽。',
    fullWidth: false,
  },
  {
    id: 'cube_socket',
    category: 'forge',
    title: '打孔升阶',
    tier: 'base',
    entriesLabel: '装备打孔、底材升阶',
    summaryDesc: '对照方块 1d6 投骰打孔与拉苏克任务打孔，或将稀有装备沿普通→扩展→精华升阶。',
    fullWidth: false,
  },
  {
    id: 'fp',
    category: 'forge',
    title: '潜能洗练',
    tier: 'base',
    entriesLabel: '锁前缀、锁后缀、重洗数值',
    summaryDesc: '消耗锻造潜能 (FP) 对亮金或手工橙装定向锁词重铸或神圣重随数值。',
    fullWidth: false,
  },
  {
    id: 'caster_craft',
    category: 'forge',
    title: '手工铸造',
    tier: 'mid',
    entriesLabel: '橙装制作、套装转化',
    summaryDesc: '按施法、鲜血、圣护三系十部位熔铸手工橙装，或将闲置套装部件定向转化为同套其他部位。',
    fullWidth: false,
  },
  {
    id: 'relic_creation',
    category: 'forge',
    title: '圣物造物',
    tier: 'base',
    entriesLabel: '护符灌注、大板洗练、宝珠雕琢、基石凝练',
    summaryDesc: '使用奥术粉尘与世界之石碎片灌注护身符、重洗 1×3 超大板或雕琢赫拉迪姆宝珠。',
    fullWidth: false,
  },
  {
    id: 'lp',
    category: 'ritual',
    title: '传奇熔合',
    tier: 'late',
    entriesLabel: '暗金宿主、亮金祭品、融合',
    summaryDesc: '消耗永恒余烬吞噬同部位未上锁亮金或手工橙装祭品，将随机词缀永久铭刻至 LP 暗金宿主。',
    fullWidth: true,
  },
  {
    id: 'corrupt',
    category: 'ritual',
    title: '世界腐化',
    tier: 'late',
    entriesLabel: '结果分布、保护与腐化',
    summaryDesc: '献祭世界之石碎片执行不可逆瓦尔腐化博弈（神恩基底 / 满孔或抗性 / 词缀超载 / 砖化退化）。',
    fullWidth: true,
  },
  {
    id: 'gamble',
    category: 'trade',
    title: '基德黑市',
    tier: 'base',
    entriesLabel: '赌博商品、特殊商品',
    summaryDesc: '使用金币盲赌神秘装备（支持基德大板 85 折与自动拆解返金），或直购传送聚气长杖。',
    fullWidth: true,
  },
  {
    id: 'pandemonium',
    category: 'endgame',
    title: '终局秘境',
    tier: 'late',
    entriesLabel: '红门讨伐及其他世界事件',
    summaryDesc: '检视并开启红门讨伐、地表裂隙魔君、绝望深渊巅峰圣殿、秘密奶牛关，或合成赦免徽章。',
    fullWidth: true,
  },
  {
    id: 'atlas_embed',
    category: 'endgame',
    title: '异界星盘',
    tier: 'mid',
    entriesLabel: '节点、加点、洗点',
    summaryDesc: '投入异界星盘点定制恐怖地带等级、符文共鸣、世界石裂隙与怪群密度，支持随时免费重置。',
    fullWidth: true,
  },
];

const WORKSHOP_TAB_MAP: Record<WorkshopTabId, WorkshopTabSpec> = WORKSHOP_TAB_SPECS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<WorkshopTabId, WorkshopTabSpec>
);

export function isValidWorkshopTab(raw: any): raw is WorkshopTabId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(WORKSHOP_TAB_MAP, raw);
}

/**
 * §2.1 未知页值安全回退 `runeword`，绝不落入 `corrupt` 分支
 */
export function normalizeWorkshopTab(raw: any): WorkshopTabId {
  return isValidWorkshopTab(raw) ? raw : 'runeword';
}

export function getWorkshopTabSpec(tab: any): WorkshopTabSpec {
  return WORKSHOP_TAB_MAP[normalizeWorkshopTab(tab)];
}

/**
 * §2.1 用当前页推导活动分类，绝不各自维护两份选中状态
 */
export function deriveWorkshopCategory(tab: any): WorkshopCategoryId {
  return getWorkshopTabSpec(tab).category;
}

export interface WorkshopVisibilitySnapshot {
  resolvedTab: WorkshopTabId;
  activeCategory: WorkshopCategoryId;
  unlockAltar: boolean;
  showMidAltar: boolean;
  showLateAltar: boolean;
  visibleTabs: WorkshopTabId[];
  visibleCategories: WorkshopCategoryId[];
  visibleTabsByCategory: Record<WorkshopCategoryId, WorkshopTabId[]>;
}

/**
 * §2.1 复用里程碑可见性规则：mid 与 late 两组独立计算（不假设 late 一定包含 mid），并保留当前活动页可见例外
 */
export function evaluateWorkshopVisibility(
  expertShowAll: boolean,
  explicitTargetTab?: any
): WorkshopVisibilitySnapshot {
  const resolvedTab = normalizeWorkshopTab(explicitTargetTab !== undefined ? explicitTargetTab : Game.workshopTab);
  const activeCategory = deriveWorkshopCategory(resolvedTab);

  const hasCr =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
  const sl = hasCr ? ChronicleRuntime.getActiveSlot() : null;
  const hasHero = hasCr && typeof ChronicleRuntime.hasActiveCharacter === 'function' ? ChronicleRuntime.hasActiveCharacter() : true;

  if (sl) {
    ensureSlotWaypointFields(sl);
  }
  const slLevel = sl ? sl.level || 1 : 85;
  const slDiff = sl ? sl.difficulty || 'normal' : 'normal';
  const isEndgame = sl
    ? !((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer') ||
      slLevel >= 70 ||
      Boolean(sl.clearedDifficulties && sl.clearedDifficulties.length > 0)
    : false;

  const hasRunes = Object.values<number>((Game.drawer && Game.drawer.runes) || {}).some(v => v > 0);
  const mats = (Game.drawer && Game.drawer.materials) || ({} as any);
  const hasCraftMat =
    (mats.arcane_dust || 0) > 0 ||
    (mats.blacksmith_shard || 0) > 0 ||
    (mats.worldstone_shard || 0) > 0 ||
    (mats.eternal_ember || 0) > 0;
  const allItems = typeof getAllOwnedItems === 'function' ? getAllOwnedItems() : [];
  const hasJewels =
    Object.values<number>((Game.drawer && Game.drawer.jewels) || {}).some(v => v > 0) ||
    (Array.isArray(Game.drawer?.customJewels) && Game.drawer.customJewels.length > 0);
  const hasCraftGear =
    hasJewels ||
    (mats.gold || 0) >= 5000 ||
    allItems.some(x => x.item && ['rare', 'unique', 'set', 'crafted'].includes(x.item.quality));

  const unlockAltar = Boolean(
    expertShowAll ||
      !hasHero ||
      isEndgame ||
      slLevel >= 6 ||
      hasRunes ||
      hasCraftMat ||
      hasCraftGear ||
      (Game.grail && (Game.grail.uniques.size > 0 || Game.grail.runes.size > 0))
  );

  const showMidAltar = Boolean(
    expertShowAll ||
      isEndgame ||
      slLevel >= 24 ||
      (Game.atlasPoints || 0) > 0 ||
      Object.values<number>(Game.atlasRanks || {}).some(v => v > 0)
  );

  const hasLpItem = allItems.some(x => x.item && (x.item.legendaryPotential || 0) > 0);
  const hasKeys =
    typeof Stage7Runtime !== 'undefined' &&
    (Stage7Runtime.keys?.terror || 0) + (Stage7Runtime.keys?.hate || 0) + (Stage7Runtime.keys?.destruction || 0) > 0;
  const showLateAltar = Boolean(
    expertShowAll ||
      isEndgame ||
      slDiff !== 'normal' ||
      slLevel >= 40 ||
      (mats.worldstone_shard || 0) > 0 ||
      hasLpItem ||
      hasKeys
  );

  const visibleTabsByCategory: Record<WorkshopCategoryId, WorkshopTabId[]> = {
    forge: [],
    ritual: [],
    trade: [],
    endgame: [],
  };
  const visibleTabs: WorkshopTabId[] = [];

  for (const spec of WORKSHOP_TAB_SPECS) {
    const tierVis =
      spec.tier === 'base' ||
      (spec.tier === 'mid' && showMidAltar) ||
      (spec.tier === 'late' && showLateAltar) ||
      spec.id === resolvedTab;
    if (tierVis) {
      visibleTabs.push(spec.id);
      visibleTabsByCategory[spec.category].push(spec.id);
    }
  }

  const visibleCategories = WORKSHOP_CATEGORIES.map(c => c.id).filter(cid => visibleTabsByCategory[cid].length > 0);

  return {
    resolvedTab,
    activeCategory,
    unlockAltar,
    showMidAltar,
    showLateAltar,
    visibleTabs,
    visibleCategories,
    visibleTabsByCategory,
  };
}

// ============================================================================
// §4.1 统一材料报价结构（材料｜需求｜持有｜缺口）与提交前指纹复核
// ============================================================================

export interface WorkshopCostQuoteRow {
  id: string;
  label: string;
  need: number;
  owned: number;
  deficit: number;
  ok: boolean;
  unit?: string;
}

export function buildWorkshopQuoteRows(
  specs: Array<{ id: string; label: string; need: number; owned: number; unit?: string }>
): { rows: WorkshopCostQuoteRow[]; allOk: boolean } {
  const rows: WorkshopCostQuoteRow[] = specs.map(s => {
    const need = Math.max(0, Number(s.need) || 0);
    const owned = Math.max(0, Number(s.owned) || 0);
    const deficit = Math.max(0, need - owned);
    return {
      id: s.id,
      label: s.label,
      need,
      owned,
      deficit,
      ok: owned >= need,
      unit: s.unit || '',
    };
  });
  return {
    rows,
    allOk: rows.every(r => r.ok),
  };
}

export function getOwnedMaterialCount(key: string): number {
  if (key.startsWith('rune_')) {
    return Number(Game.drawer?.runes?.[key]) || 0;
  }
  if (key.startsWith('key_')) {
    const k = key.slice(4);
    return Number(Stage7Runtime?.keys?.[k]) || 0;
  }
  if (key.startsWith('organ_')) {
    const k = key.slice(6);
    return Number(Stage7Runtime?.organs?.[k]) || 0;
  }
  if (key.startsWith('ess_')) {
    const k = key.slice(4);
    return Number(Stage7Runtime?.essences?.[k]) || 0;
  }
  if (key === 'despair_sigil') {
    return Number(Stage7Runtime?.despairSigils) || 0;
  }
  if (key === 'larzuk_voucher') {
    const sl =
      typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const qr = sl ? ensureSlotQuestRewards(sl) : null;
    return Number(qr?.larzukVouchers) || 0;
  }
  return Number((Game.drawer?.materials as any)?.[key]) || 0;
}

function summarizeItemForFingerprint(uid: string | null | undefined): string {
  if (!uid) return 'none';
  const found = findItemAnywhere(uid);
  if (!found) return `missing:${uid}`;
  const it = found.item;
  const modsSig = Array.isArray(it.modifiers)
    ? it.modifiers.map((m: any) => `${m.stat}:${m.value}:${m.source || ''}`).join(',')
    : '';
  const runesSig = Array.isArray(it.socketedRunes) ? it.socketedRunes.join(',') : '';
  const jwlsSig = Array.isArray(it.socketedJewels) ? it.socketedJewels.join(',') : '';
  return [
    it.uid,
    found.loc,
    found.slot || '',
    it.baseId,
    it.quality,
    it.identified ? 1 : 0,
    it.locked ? 1 : 0,
    it.corrupted ? 1 : 0,
    it.sockets || 0,
    runesSig,
    jwlsSig,
    it.activeRunewordId || '',
    it.forgingPotential ?? '',
    it.legendaryPotential ?? '',
    it.isLegendaryFused ? 1 : 0,
    modsSig,
  ].join('|');
}

export interface WorkshopFingerprintInput {
  actionId: string;
  hostUid?: string | null;
  donorUid?: string | null;
  charmUid?: string | null;
  materialKeys?: string[];
  extraToken?: string;
}

export function computeWorkshopTargetFingerprint(input: WorkshopFingerprintInput): string {
  const realm = getActiveRealmContextInfo();
  const hostPart = input.hostUid ? summarizeItemForFingerprint(input.hostUid) : 'no_host';
  const donorPart = input.donorUid ? summarizeItemForFingerprint(input.donorUid) : 'no_donor';
  let charmPart = 'no_charm';
  if (input.charmUid) {
    const rIdx = (Stage6Runtime.reserveCharms || []).findIndex((c: any) => c && c.uid === input.charmUid);
    const ch = rIdx >= 0 ? Stage6Runtime.reserveCharms[rIdx] : null;
    charmPart = ch ? `${ch.uid}|reserve|${ch.locked ? 1 : 0}|${ch.name}|${ch.desc || ''}` : `missing_charm:${input.charmUid}`;
  }
  const matPart = (input.materialKeys || [])
    .map(k => {
      const cnt = getOwnedMaterialCount(k);
      // 报价充分性指纹：既捕获库存跌破门槛，也捕获免费打孔券数量变化
      return k === 'larzuk_voucher' ? `${k}:${cnt > 0 ? 'has_voucher' : 'no_voucher'}` : `${k}:${cnt}`;
    })
    .join(';');
  return `${realm.slotId}::${realm.realmKey}::${input.actionId}::H(${hostPart})::D(${donorPart})::C(${charmPart})::M(${matPart})::E(${input.extraToken || ''})`;
}

export function verifyWorkshopActionPreconditions(
  expectedInput: WorkshopFingerprintInput,
  expectedHostAndDonorSnap: {
    slotId: string;
    realmKey: string;
    hostStateSig?: string;
    donorStateSig?: string;
    charmStateSig?: string;
  },
  liveQuoteRows: WorkshopCostQuoteRow[]
): { ok: boolean; reason: string } {
  const nowRealm = getActiveRealmContextInfo();
  if (nowRealm.slotId !== expectedHostAndDonorSnap.slotId || nowRealm.realmKey !== expectedHostAndDonorSnap.realmKey) {
    return { ok: false, reason: '角色或软硬核共享域已切换，原确认已失效（未消耗任何材料）' };
  }
  if (expectedInput.hostUid) {
    const curHostSig = summarizeItemForFingerprint(expectedInput.hostUid);
    if (curHostSig.startsWith('missing:')) {
      return { ok: false, reason: '目标装备已转移或不存在，操作已安全中止（零消耗）' };
    }
    if (expectedHostAndDonorSnap.hostStateSig && curHostSig !== expectedHostAndDonorSnap.hostStateSig) {
      return { ok: false, reason: '目标装备的锁定、孔位、词缀或容器状态已变更，请重新核对确认（零消耗）' };
    }
  }
  if (expectedInput.donorUid) {
    const curDonorSig = summarizeItemForFingerprint(expectedInput.donorUid);
    if (curDonorSig.startsWith('missing:')) {
      return { ok: false, reason: '祭品装备已转移或不存在，熔合已安全中止（零消耗）' };
    }
    if (expectedHostAndDonorSnap.donorStateSig && curDonorSig !== expectedHostAndDonorSnap.donorStateSig) {
      return { ok: false, reason: '祭品装备状态或圣物锁已变更，请重新核对确认（零消耗）' };
    }
  }
  if (expectedInput.charmUid) {
    const ch = (Stage6Runtime.reserveCharms || []).find((c: any) => c && c.uid === expectedInput.charmUid);
    if (!ch) {
      return { ok: false, reason: '目标 1×3 超大板已不在备用护符匣中，已安全中止（零消耗）' };
    }
    const curChSig = `${ch.uid}|${ch.locked ? 1 : 0}|${ch.uniqueGroup || ''}`;
    if (expectedHostAndDonorSnap.charmStateSig && curChSig !== expectedHostAndDonorSnap.charmStateSig) {
      return { ok: false, reason: '目标护身符锁定状态已变更，请重新确认（零消耗）' };
    }
  }
  const shortRow = liveQuoteRows.find(r => !r.ok);
  if (shortRow) {
    return {
      ok: false,
      reason: `材料余额已变动：【${shortRow.label}】需 ${shortRow.need}，当前仅持有 ${shortRow.owned}（缺 ${shortRow.deficit}），操作已中止`,
    };
  }
  return { ok: true, reason: '' };
}

// ============================================================================
// §5.1 符文镶嵌与 P2 配方图鉴/反查纯函数评估
// ============================================================================

export interface SocketSlotDescriptor {
  index: number;
  state: 'rune' | 'jewel' | 'empty';
  label: string;
  subLabel: string;
  suggestedRuneId?: string;
  suggestedRuneName?: string;
}

export interface HostRunewordDiagnostic {
  rw: any;
  baseTypeMatch: boolean;
  qualityOk: boolean;
  socketsMatch: boolean;
  noJewelMix: boolean;
  prefixSeqMatch: boolean;
  canCompleteOnThisHost: boolean;
  remainingRuneIds: string[];
  remainingQuoteRows: WorkshopCostQuoteRow[];
  allRemainingOwned: boolean;
  maxReqLvl: number;
  equippedLevelOk: boolean;
  statusTag: string;
  reasonDetail: string;
}

export function evaluateHostSocketSlots(host: any, referenceRwId?: string | null): {
  totalSockets: number;
  usedSockets: number;
  emptySockets: number;
  canOrdinarySocket: boolean;
  ordinaryBlockReason: string;
  canHelUnsocket: boolean;
  helBlockReason: string;
  helQuoteRows: WorkshopCostQuoteRow[];
  destroyedItemsList: string[];
  slots: SocketSlotDescriptor[];
} {
  if (!host) {
    return {
      totalSockets: 0,
      usedSockets: 0,
      emptySockets: 0,
      canOrdinarySocket: false,
      ordinaryBlockReason: '请先选择一件带孔装备',
      canHelUnsocket: false,
      helBlockReason: '未选择目标装备',
      helQuoteRows: [],
      destroyedItemsList: [],
      slots: [],
    };
  }
  const totalSockets = Math.max(0, Number(host.sockets) || 0);
  const runes: string[] = Array.isArray(host.socketedRunes) ? host.socketedRunes : [];
  const jewels: string[] = Array.isArray(host.socketedJewels) ? host.socketedJewels : [];
  const usedSockets = getUsedSocketCount(host);
  const emptySockets = Math.max(0, totalSockets - usedSockets);

  let canOrdinarySocket = true;
  let ordinaryBlockReason = '';
  if (host.corrupted) {
    canOrdinarySocket = false;
    ordinaryBlockReason = '已腐化装备孔槽结构已封锁，不可继续镶嵌或洗孔';
  } else if (totalSockets <= 0) {
    canOrdinarySocket = false;
    ordinaryBlockReason = '该装备当前无插槽，请前往「打孔升阶」开启孔槽';
  } else if (usedSockets >= totalSockets) {
    canOrdinarySocket = false;
    ordinaryBlockReason = '插槽已满；如需重镶请使用下方「15# 海尔洗空插槽」';
  }

  const refRw = referenceRwId ? RUNEWORDS.find((r: any) => r.id === referenceRwId) : null;
  const base = BASES[host.baseId];
  const refPrefixCompatible = Boolean(
    refRw &&
      base &&
      !host.corrupted &&
      !host.activeRunewordId &&
      (host.quality === 'normal' || host.quality === 'superior') &&
      jewels.length === 0 &&
      totalSockets === refRw.seq.length &&
      matchesRunewordBase(refRw, base) &&
      runes.every((rid, idx) => refRw.seq[idx] === rid)
  );

  // 注意：只按现有数据能确定的顺序渲染（先已嵌符文，再已嵌宝珠，不虚构混插历史顺序）
  const slots: SocketSlotDescriptor[] = [];
  const destroyedItemsList: string[] = [];

  for (let i = 0; i < totalSockets; i++) {
    if (i < runes.length) {
      const rid = runes[i];
      const rDef = RUNE_MAP[rid];
      const rName = rDef ? rDef.name : rid;
      destroyedItemsList.push(rName);
      slots.push({
        index: i,
        state: 'rune',
        label: rName,
        subLabel: `已嵌符文 #${i + 1}`,
      });
    } else if (i - runes.length < jewels.length) {
      const jid = jewels[i - runes.length];
      const jName = resolveSocketedJewelLabel(host, jid);
      destroyedItemsList.push(`宝珠：${jName}`);
      slots.push({
        index: i,
        state: 'jewel',
        label: `❖ ${jName}`,
        subLabel: '已嵌宝珠（混插宝珠不触发符语，但宝珠词缀独立生效）',
      });
    } else {
      const sugRid = refPrefixCompatible && refRw ? refRw.seq[i] : undefined;
      const sugName = sugRid ? RUNE_MAP[sugRid]?.name || sugRid : undefined;
      slots.push({
        index: i,
        state: 'empty',
        label: i === usedSockets && sugName ? `建议下一枚：${sugName}` : `空槽 #${i + 1}`,
        subLabel: i === usedSockets && sugName ? `参考配方《${refRw.name}》第 ${i + 1} 序（仅提示，不自动镶嵌）` : '可镶入任意符文或宝珠',
        suggestedRuneId: i === usedSockets ? sugRid : undefined,
        suggestedRuneName: i === usedSockets ? sugName : undefined,
      });
    }
  }

  const helQuote = buildWorkshopQuoteRows([
    {
      id: 'rune_15_hel',
      label: '15# 海尔 (Hel)',
      need: 1,
      owned: getOwnedMaterialCount('rune_15_hel'),
      unit: '枚',
    },
  ]);

  let canHelUnsocket = true;
  let helBlockReason = '';
  if (host.corrupted) {
    canHelUnsocket = false;
    helBlockReason = '已腐化装备无法洗孔';
  } else if (usedSockets <= 0) {
    canHelUnsocket = false;
    helBlockReason = '当前插槽为空，无需洗孔';
  } else if (!helQuote.allOk) {
    canHelUnsocket = false;
    helBlockReason = '缺少 15# 海尔 (Hel) 符文';
  }

  return {
    totalSockets,
    usedSockets,
    emptySockets,
    canOrdinarySocket,
    ordinaryBlockReason,
    canHelUnsocket,
    helBlockReason,
    helQuoteRows: helQuote.rows,
    destroyedItemsList,
    slots,
  };
}

export function evaluateRunewordDiagnosticsForHost(
  host: any,
  loc: 'equipped' | 'bag' | 'stash' = 'bag',
  searchQuery = ''
): {
  canFormAnyRunewordOnQuality: boolean;
  qualityRuleExplain: string;
  compatibleRecipes: HostRunewordDiagnostic[];
  otherRecipes: HostRunewordDiagnostic[];
} {
  const q = String(searchQuery || '').trim().toLowerCase();
  const base = host ? BASES[host.baseId] : null;
  const runes: string[] = Array.isArray(host?.socketedRunes) ? host.socketedRunes : [];
  const jewels: string[] = Array.isArray(host?.socketedJewels) ? host.socketedJewels : [];
  const totalSockets = Number(host?.sockets) || 0;
  const qualityIsWhiteOrGrey = Boolean(host && (host.quality === 'normal' || host.quality === 'superior'));
  const notCorrupted = Boolean(host && !host.corrupted);
  const notAlreadyRw = Boolean(host && !host.activeRunewordId);

  let qualityRuleExplain = '';
  if (!host) {
    qualityRuleExplain = '未选择有孔底材：仍可在下方浏览完整 44 条符文之语配方需求与缺口。';
  } else if (host.activeRunewordId) {
    const activeRw = RUNEWORDS.find((r: any) => r.id === host.activeRunewordId);
    qualityRuleExplain = `当前装备已是成品符文之语【${activeRw?.name || host.displayName}】；如需重洗变量请先用 15# 海尔洗空插槽。`;
  } else if (host.corrupted) {
    qualityRuleExplain = '当前装备已腐化，孔槽结构已锁定，无法更改镶嵌。';
  } else if (!qualityIsWhiteOrGrey) {
    qualityRuleExplain = `当前装备品质为「${host.quality}」（魔法/亮金/暗金/套装/手工）：按暗黑铁律不能唤醒符文之语，但仍可正常普通镶嵌单颗符文或宝珠获得对应插槽属性！`;
  } else if (jewels.length > 0) {
    qualityRuleExplain = '当前底材孔内已混插宝珠：不能形成符文之语，但仍可在剩余空槽继续普通镶嵌符文或宝珠（洗孔后可重做符语）。';
  } else {
    qualityRuleExplain = `当前普通/超强 ${totalSockets} 孔底材符合符语成色要求（按精确孔数与顺序镶满纯符文即可唤醒符文之语）。`;
  }

  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const heroLvl = sl ? sl.level || 85 : 85;

  const compatibleRecipes: HostRunewordDiagnostic[] = [];
  const otherRecipes: HostRunewordDiagnostic[] = [];

  for (const rw of RUNEWORDS) {
    if (q) {
      const seqBlob = rw.seq.map((rid: string) => RUNE_MAP[rid]?.name || rid).join(' ');
      const blob = `${rw.name} ${rw.desc} ${seqBlob}`.toLowerCase();
      if (!blob.includes(q)) continue;
    }

    const baseTypeMatch = Boolean(base && matchesRunewordBase(rw, base));
    const qualityOk = Boolean(host && qualityIsWhiteOrGrey && notCorrupted && notAlreadyRw);
    const socketsMatch = Boolean(host && totalSockets === rw.seq.length);
    const noJewelMix = jewels.length === 0;
    const prefixSeqMatch = Boolean(
      host && runes.length <= rw.seq.length && runes.every((rid, idx) => rw.seq[idx] === rid)
    );
    const canCompleteOnThisHost = Boolean(
      baseTypeMatch && qualityOk && socketsMatch && noJewelMix && prefixSeqMatch && runes.length < rw.seq.length
    );

    const remSeq: string[] = canCompleteOnThisHost ? rw.seq.slice(runes.length) : rw.seq;
    const needMap = new Map<string, number>();
    for (const rid of remSeq) needMap.set(rid, (needMap.get(rid) || 0) + 1);
    const quoteSpecs = Array.from(needMap.entries()).map(([rid, need]) => ({
      id: rid,
      label: RUNE_MAP[rid]?.name || rid,
      need,
      owned: getOwnedMaterialCount(rid),
      unit: '枚',
    }));
    const quote = buildWorkshopQuoteRows(quoteSpecs);

    let maxReqLvl = Number(base?.reqLvl) || Number(rw.reqLvl) || 1;
    if (host) {
      for (const rid of rw.seq) {
        const rLvl = calcRuneReqLevelForHost(host, RUNE_MAP[rid]);
        if (rLvl > maxReqLvl) maxReqLvl = rLvl;
      }
    }
    const equippedLevelOk = !(host && loc === 'equipped' && maxReqLvl > heroLvl);

    let statusTag = '';
    let reasonDetail = '';
    if (!host) {
      statusTag = quote.allOk ? '符文齐备（缺适用底材）' : `缺 ${quote.rows.filter(r => !r.ok).length} 种符文`;
      reasonDetail = `需 ${rw.seq.length} 孔适用普通/超强底材`;
    } else if (canCompleteOnThisHost) {
      if (!equippedLevelOk) {
        statusTag = `穿戴等级受限 (需 Lv.${maxReqLvl})`;
        reasonDetail = `当前底材穿在身上（Lv.${heroLvl}），镶满需 Lv.${maxReqLvl}，请先卸下或升级`;
      } else if (quote.allOk) {
        statusTag = runes.length > 0 ? `✦ 前缀匹配 (${runes.length}/${rw.seq.length}) · 剩余符文齐备` : '✦ 底材与符文齐备';
        reasonDetail = `成装需求 Lv.${maxReqLvl}；可设为参考配方按序镶入`;
      } else {
        const miss = quote.rows.filter(r => !r.ok).map(r => `${r.label}×${r.deficit}`).join('、');
        statusTag = runes.length > 0 ? `前缀匹配 (${runes.length}/${rw.seq.length}) · 缺符文` : '底材匹配 · 缺符文';
        reasonDetail = `还缺：${miss}`;
      }
    } else {
      const reasons: string[] = [];
      if (!baseTypeMatch) reasons.push(`底材类型不符`);
      if (!qualityOk) {
        if (host.activeRunewordId) reasons.push('已是成品符语');
        else if (host.corrupted) reasons.push('底材已腐化');
        else reasons.push('非普通/超强白灰底材');
      }
      if (!socketsMatch) reasons.push(`需精确 ${rw.seq.length} 孔（当前 ${totalSockets} 孔）`);
      if (!noJewelMix) reasons.push('孔内混有宝珠');
      else if (socketsMatch && baseTypeMatch && qualityOk && !prefixSeqMatch) reasons.push('已嵌符文顺序不匹配');
      statusTag = '当前底材不触发此符语';
      reasonDetail = reasons.join(' · ') || '不满足触发条件';
    }

    const diag: HostRunewordDiagnostic = {
      rw,
      baseTypeMatch,
      qualityOk,
      socketsMatch,
      noJewelMix,
      prefixSeqMatch,
      canCompleteOnThisHost,
      remainingRuneIds: remSeq,
      remainingQuoteRows: quote.rows,
      allRemainingOwned: quote.allOk,
      maxReqLvl,
      equippedLevelOk,
      statusTag,
      reasonDetail,
    };

    if (canCompleteOnThisHost) compatibleRecipes.push(diag);
    else otherRecipes.push(diag);
  }

  compatibleRecipes.sort((a, b) => Number(b.allRemainingOwned) - Number(a.allRemainingOwned));
  return {
    canFormAnyRunewordOnQuality: Boolean(host && qualityIsWhiteOrGrey && notCorrupted && notAlreadyRw && jewels.length === 0),
    qualityRuleExplain,
    compatibleRecipes,
    otherRecipes,
  };
}

// ============================================================================
// §5.2 打孔升阶（方块 1d6 截断概率 vs 拉苏克 + 普通→扩展→精华三段路径）
// ============================================================================

export function evaluateCubeSocketPreview(host: any) {
  if (!host) {
    return {
      hasHost: false,
      maxSoc: 0,
      cubeDist: [] as Array<{ soc: number; pct: string }>,
      cubeEligible: false,
      cubeBlockReason: '请先选择一件 0 孔可打孔装备',
      cubeQuote: buildWorkshopQuoteRows([]),
      larzukEligible: false,
      larzukBlockReason: '请先选择一件 0 孔可打孔装备',
      larzukVouchers: 0,
      larzukOutcomeText: '',
      larzukQuote: buildWorkshopQuoteRows([]),
    };
  }
  const base = BASES[host.baseId];
  const maxSoc = Number(base?.maxSoc) || 0;
  const cubeDist = maxSoc > 0 ? Stage6Runtime.getCubeSocketDist(maxSoc) : [];

  const cubeQuote = buildWorkshopQuoteRows([
    { id: 'rune_07_tal', label: '7# 塔尔 (Tal)', need: 1, owned: getOwnedMaterialCount('rune_07_tal'), unit: '枚' },
    { id: 'rune_10_thul', label: '10# 书尔 (Thul)', need: 1, owned: getOwnedMaterialCount('rune_10_thul'), unit: '枚' },
    { id: 'arcane_dust', label: '奥术粉尘', need: 8, owned: getOwnedMaterialCount('arcane_dust'), unit: '点' },
  ]);

  let cubeEligible = true;
  let cubeBlockReason = '';
  if (host.corrupted) {
    cubeEligible = false;
    cubeBlockReason = '已腐化装备结构已封锁，无法打孔';
  } else if (maxSoc <= 0) {
    cubeEligible = false;
    cubeBlockReason = '该装备部位天生无插槽结构 (上限 0 孔)';
  } else if ((host.sockets || 0) > 0) {
    cubeEligible = false;
    cubeBlockReason = `已有 ${host.sockets} 孔，不可重复打孔`;
  } else if (host.quality === 'superior') {
    cubeEligible = false;
    cubeBlockReason = '超强 (Superior) 底材不可用方块公式打孔，请改用拉苏克任务打满孔';
  } else if (host.quality !== 'normal') {
    cubeEligible = false;
    cubeBlockReason = '方块 1d6 打孔仅限普通无孔白板/无形灰板；特殊品质请用拉苏克打孔';
  } else if (!cubeQuote.allOk) {
    cubeEligible = false;
    cubeBlockReason = '方块打孔材料不足';
  }

  const vouchers = getOwnedMaterialCount('larzuk_voucher');
  const larzukQuote =
    vouchers > 0
      ? buildWorkshopQuoteRows([
          { id: 'larzuk_voucher', label: '拉苏克任务打孔券 (免材料)', need: 1, owned: vouchers, unit: '张' },
        ])
      : buildWorkshopQuoteRows([
          { id: 'eternal_ember', label: '永恒余烬 (无任务券时代付)', need: 1, owned: getOwnedMaterialCount('eternal_ember'), unit: '枚' },
        ]);

  let larzukOutcomeText = '';
  if (host.quality === 'normal' || host.quality === 'superior') {
    larzukOutcomeText = `必定开启底材上限满孔：${maxSoc} 孔`;
  } else if (host.quality === 'magic') {
    larzukOutcomeText = `魔法蓝装随机开启：1 ~ ${Math.min(2, maxSoc)} 孔`;
  } else {
    larzukOutcomeText = '暗金 / 套装 / 亮金 / 手工橙装固定开启：1 孔';
  }

  let larzukEligible = true;
  let larzukBlockReason = '';
  if (host.corrupted) {
    larzukEligible = false;
    larzukBlockReason = '已腐化装备结构已封锁，拉苏克亦无法打孔';
  } else if (maxSoc <= 0) {
    larzukEligible = false;
    larzukBlockReason = '该装备部位天生无插槽结构 (上限 0 孔)';
  } else if ((host.sockets || 0) > 0) {
    larzukEligible = false;
    larzukBlockReason = `已有 ${host.sockets} 孔，不可重复打孔`;
  } else if (!larzukQuote.allOk) {
    larzukEligible = false;
    larzukBlockReason = '无剩余任务打孔券且缺少永恒余烬 ×1';
  }

  return {
    hasHost: true,
    maxSoc,
    cubeDist,
    cubeEligible,
    cubeBlockReason,
    cubeQuote,
    larzukEligible,
    larzukBlockReason,
    larzukVouchers: vouchers,
    larzukOutcomeText,
    larzukQuote,
  };
}

export function resolveFullBaseUpgradeChain(baseId: string): {
  chainBaseIds: string[];
  currentTierIndex: 0 | 1 | 2;
  currentTierLabel: '普通级' | '扩展级' | '精华级';
} {
  const stepFwd = BASE_TIER_UPGRADE_CHAIN[baseId];
  if (stepFwd && stepFwd.stage === 1) {
    const midId = stepFwd.to;
    const eliteStep = BASE_TIER_UPGRADE_CHAIN[midId];
    const chain = eliteStep ? [baseId, midId, eliteStep.to] : [baseId, midId];
    return { chainBaseIds: chain, currentTierIndex: 0, currentTierLabel: '普通级' };
  }
  if (stepFwd && stepFwd.stage === 2) {
    const prevEntry = Object.entries(BASE_TIER_UPGRADE_CHAIN).find(([, v]: any) => v.to === baseId && v.stage === 1);
    const chain = prevEntry ? [prevEntry[0], baseId, stepFwd.to] : [baseId, stepFwd.to];
    return { chainBaseIds: chain, currentTierIndex: 1, currentTierLabel: '扩展级' };
  }
  const prevStage2 = Object.entries(BASE_TIER_UPGRADE_CHAIN).find(([, v]: any) => v.to === baseId && v.stage === 2);
  if (prevStage2) {
    const midId = prevStage2[0];
    const prevStage1 = Object.entries(BASE_TIER_UPGRADE_CHAIN).find(([, v]: any) => v.to === midId && v.stage === 1);
    const chain = prevStage1 ? [prevStage1[0], midId, baseId] : [midId, baseId];
    return { chainBaseIds: chain, currentTierIndex: 2, currentTierLabel: '精华级' };
  }
  const b = BASES[baseId];
  const qlvl = Number(b?.qlvl) || 1;
  const tierIdx: 0 | 1 | 2 = qlvl >= 62 ? 2 : qlvl >= 32 ? 1 : 0;
  const lbl = tierIdx === 2 ? '精华级' : tierIdx === 1 ? '扩展级' : '普通级';
  return { chainBaseIds: [baseId], currentTierIndex: tierIdx, currentTierLabel: lbl };
}

export function evaluateBaseUpgradePreview(host: any, loc: 'equipped' | 'bag' | 'stash' = 'bag', equippedSlot?: string) {
  if (!host) {
    return {
      hasHost: false,
      canUpgrade: false,
      blockReason: '请选择一件暗金、套装、亮金或手工橙装检视升阶路径',
      chainNodes: [] as Array<{ baseId: string; name: string; tierLabel: string; isCurrent: boolean; isNext: boolean }>,
      spec: null as any,
      curMetricLabel: '',
      nextMetricRangeLabel: '',
      curReqLabel: '',
      nextReqLabel: '',
      wearWarning: '',
      equippedBlockedByReq: false,
      quote: buildWorkshopQuoteRows([]),
    };
  }

  const chainInfo = resolveFullBaseUpgradeChain(host.baseId);
  const spec = getBaseUpgradeRecipeSpec(host);
  const tierNames = ['普通级', '扩展级', '精华级'];
  const chainNodes = chainInfo.chainBaseIds.map((bid, idx) => {
    const b = BASES[bid];
    const tLbl =
      chainInfo.chainBaseIds.length === 3
        ? tierNames[idx]
        : bid === host.baseId
          ? chainInfo.currentTierLabel
          : spec && bid === spec.to
            ? spec.stage === 1
              ? '扩展级'
              : '精华级'
            : '阶位';
    return {
      baseId: bid,
      name: b ? b.name : bid,
      tierLabel: tLbl,
      isCurrent: bid === host.baseId,
      isNext: Boolean(spec && bid === spec.to),
    };
  });

  if (!spec) {
    let reason = '该装备不支持底材升阶';
    if (host.corrupted) reason = '已腐化装备结构已封锁，不可升阶';
    else if (!host.identified) reason = '未鉴定装备请先鉴定后再检视升阶';
    else if (!['unique', 'rare', 'crafted', 'set'].includes(host.quality)) {
      reason = '底材升阶仅适用于暗金、套装、亮金与手工橙装（普通白灰底材不可升阶）';
    } else if (chainInfo.currentTierIndex === 2 || host.baseUpgraded) {
      reason = '该装备已达最高精华级底材，无需继续升阶';
    }
    return {
      hasHost: true,
      canUpgrade: false,
      blockReason: reason,
      chainNodes,
      spec: null,
      curMetricLabel: '',
      nextMetricRangeLabel: '',
      curReqLabel: '',
      nextReqLabel: '',
      wearWarning: '',
      equippedBlockedByReq: false,
      quote: buildWorkshopQuoteRows([]),
    };
  }

  const curBase = BASES[host.baseId] || {};
  const nextBase = BASES[spec.to] || {};
  const ethMult = host.ethereal ? 1.5 : 1.0;

  const curMetricLabel = host.defense
    ? `当前防御 ${host.defense}（基底 ${curBase.baseDef ? `${curBase.baseDef[0]}~${curBase.baseDef[1]}` : '-'}）`
    : host.weaponDamage
      ? `当前伤害 ${host.weaponDamage[0]}~${host.weaponDamage[1]}（基底 ${curBase.baseDamage ? `${curBase.baseDamage[0]}~${curBase.baseDamage[1]}` : '-'}）`
      : curBase.name || host.baseId;

  let nextMetricRangeLabel = nextBase.name || spec.to;
  if (Array.isArray(nextBase.baseDef)) {
    const edPct = (host.modifiers || [])
      .filter((m: any) => m.stat === 'enhanced_defense_pct')
      .reduce((s: number, m: any) => s + (Number(m.value) || 0), 0);
    const flatDef = (host.modifiers || [])
      .filter((m: any) => m.stat === 'flat_defense')
      .reduce((s: number, m: any) => s + (Number(m.value) || 0), 0);
    const mn = Math.round(Math.floor(nextBase.baseDef[0] * ethMult) * (1 + edPct / 100) + flatDef);
    const mx = Math.round(Math.floor(nextBase.baseDef[1] * ethMult) * (1 + edPct / 100) + flatDef);
    nextMetricRangeLabel = `预计成装防御 ${mn}~${mx}（新基底 ${nextBase.baseDef[0]}~${nextBase.baseDef[1]}${host.ethereal ? ' · 无形×1.5' : ''}）`;
  } else if (Array.isArray(nextBase.baseDamage)) {
    const edPct = (host.modifiers || [])
      .filter((m: any) => m.stat === 'enhanced_damage_pct')
      .reduce((s: number, m: any) => s + (Number(m.value) || 0), 0);
    const mn = Math.max(1, Math.round(Math.floor(nextBase.baseDamage[0] * ethMult) * (1 + edPct / 100)));
    const mx = Math.max(mn + 1, Math.round(Math.floor(nextBase.baseDamage[1] * ethMult) * (1 + edPct / 100)));
    const indestNote = nextBase.canEth === false && host.ethereal ? ' · ★晋升幻化天生永不磨损' : '';
    nextMetricRangeLabel = `预计成装伤害 ${mn}~${mx}（新基底 ${nextBase.baseDamage[0]}~${nextBase.baseDamage[1]}${host.ethereal ? ' · 无形×1.5' : ''}${indestNote}）`;
  }

  const curChk = checkCanEquipToTarget(host, equippedSlot || curBase.slot || 'armor');
  const probe = Object.assign({}, host, {
    baseId: spec.to,
    ilvl: Math.max(host.ilvl || 50, nextBase.qlvl || 50),
    reqLvlOverride: undefined,
  });
  const nextChk = checkCanEquipToTarget(probe, equippedSlot || nextBase.slot || 'armor');

  const fmtReq = (req: any) =>
    `Lv.${req?.reqLvl || 1}${req?.reqStr ? ` · 力 ${req.reqStr}` : ''}${req?.reqDex ? ` · 敏 ${req.reqDex}` : ''}`;
  const curReqLabel = fmtReq(curChk.req);
  const nextReqLabel = fmtReq(nextChk.req);

  let wearWarning = '';
  let equippedBlockedByReq = false;
  if (!nextChk.ok) {
    if (loc === 'equipped') {
      equippedBlockedByReq = true;
      wearWarning = `穿戴中防卡手拦截：升阶为【${nextBase.name}】后门槛提高至 ${nextReqLabel}，当前角色未达标，请先加点或卸下再升阶`;
    } else {
      wearWarning = `穿戴预警：升阶后门槛将提高至 ${nextReqLabel}，当前角色暂未满足穿戴属性，升阶后可能暂时无法穿戴`;
    }
  }

  const quote = buildWorkshopQuoteRows([
    { id: spec.r1, label: RUNE_MAP[spec.r1]?.name || spec.r1Name, need: 1, owned: getOwnedMaterialCount(spec.r1), unit: '枚' },
    { id: spec.r2, label: RUNE_MAP[spec.r2]?.name || spec.r2Name, need: 1, owned: getOwnedMaterialCount(spec.r2), unit: '枚' },
    {
      id: 'blacksmith_shard',
      label: '铁匠碎块',
      need: spec.shards,
      owned: getOwnedMaterialCount('blacksmith_shard'),
      unit: '块',
    },
  ]);

  const canUpgrade = quote.allOk && !equippedBlockedByReq;
  const blockReason = equippedBlockedByReq
    ? wearWarning
    : !quote.allOk
      ? `材料不足（缺少 ${quote.rows.filter(r => !r.ok).map(r => r.label).join(' / ')}）`
      : '';

  return {
    hasHost: true,
    canUpgrade,
    blockReason,
    chainNodes,
    spec,
    curMetricLabel,
    nextMetricRangeLabel,
    curReqLabel,
    nextReqLabel,
    wearWarning,
    equippedBlockedByReq,
    quote,
  };
}

// ============================================================================
// §5.3 潜能洗练 (FP) 真实词缀来源标注与三方案保留/重铸预览
// ============================================================================

export type FpCraftModeId = 'lock_prefix' | 'lock_suffix' | 'divine';

export interface FpAffixRowPreview {
  stat: string;
  value: number;
  formattedLine: string;
  originKind: 'innate' | 'prefix' | 'suffix' | 'other';
  originLabel: string;
  affixName: string;
  rangeText: string;
  disposition: 'kept' | 'reroll_pool' | 'reroll_value';
  dispositionLabel: string;
}

export function evaluateFpCraftPreview(host: any, mode: FpCraftModeId) {
  const dustNeed = mode === 'divine' ? 6 : 10;
  const shardNeed = mode === 'divine' ? 1 : 3;
  const quote = buildWorkshopQuoteRows([
    { id: 'arcane_dust', label: '奥术粉尘', need: dustNeed, owned: getOwnedMaterialCount('arcane_dust'), unit: '点' },
    {
      id: 'blacksmith_shard',
      label: '铁匠碎块',
      need: shardNeed,
      owned: getOwnedMaterialCount('blacksmith_shard'),
      unit: '块',
    },
  ]);

  if (!host) {
    return {
      hasHost: false,
      fp: 0,
      isSealed: false,
      sealedReason: '',
      fpCostRangeLabel: '5 ~ 11 FP',
      freeCritPct: 18,
      canExecute: false,
      blockReason: '请选择一件未腐化且已鉴定的亮金或手工橙色装备',
      affixRows: [] as FpAffixRowPreview[],
      hasUnboundLegacyAffixes: false,
      quote,
    };
  }

  const fp = Math.max(0, Number(host.forgingPotential) || 0);
  const isSealed = fp <= 0;
  const sealedReason = isSealed ? '锻造潜能已归零（0 FP），该装备词缀已封盘定型，不可继续执行潜能洗练' : '';
  const effMaxCost = fp > 0 ? Math.min(fp, 11) : 11;
  const effMinCost = fp > 0 ? Math.min(fp, 5) : 5;
  const fpCostRangeLabel =
    fp > 0
      ? effMinCost === effMaxCost
        ? `${effMaxCost} FP（或 0 FP 免耗）`
        : `${effMinCost} ~ ${effMaxCost} FP（单次规则 5~11 FP，至多扣至 0）`
      : '0 FP（已封盘）';

  // 按真实词缀来源标示固有、前缀、后缀，绝不按数组顺序猜测！
  const affixDefs = (Array.isArray(host.affixIds) ? host.affixIds : [])
    .map((id: string) => AFFIX_POOL.find((a: any) => a.id === id))
    .filter(Boolean);

  const unusedAffixModSlots: Array<{
    affixId: string;
    affixName: string;
    slot: 'prefix' | 'suffix';
    stat: string;
    min: number;
    max: number;
    used: boolean;
  }> = [];
  for (const afx of affixDefs) {
    for (const [st, mn, mx] of afx.mods || []) {
      unusedAffixModSlots.push({
        affixId: afx.id,
        affixName: afx.name || afx.id,
        slot: afx.slot === 'prefix' ? 'prefix' : 'suffix',
        stat: st,
        min: Number(mn),
        max: Number(mx),
        used: false,
      });
    }
  }

  const hasUnboundLegacyAffixes = affixDefs.length === 0 && (host.modifiers || []).some((m: any) => m.source !== 'crafted_fixed');
  const affixRows: FpAffixRowPreview[] = [];

  for (const mod of host.modifiers || []) {
    const formattedLine = formatStatLine(mod.stat, mod.value, host);
    if (mod.source === 'crafted_fixed') {
      affixRows.push({
        stat: mod.stat,
        value: mod.value,
        formattedLine,
        originKind: 'innate',
        originLabel: '手工固有',
        affixName: '橙装固定基底',
        rangeText: '固定保留',
        disposition: 'kept',
        dispositionLabel: '锁定保留（橙装固有词缀永不洗掉）',
      });
      continue;
    }

    if (mod.source === 'socketable' || mod.source === 'worldstone_corrupt' || mod.source === 'legendary_fused') {
      affixRows.push({
        stat: mod.stat,
        value: mod.value,
        formattedLine,
        originKind: 'other',
        originLabel: mod.source === 'socketable' ? '插槽镶嵌' : '特殊铭刻',
        affixName: mod.source,
        rangeText: '',
        disposition: 'kept',
        dispositionLabel: '非随机词缀',
      });
      continue;
    }

    const matchedSlot = unusedAffixModSlots.find(s => !s.used && s.stat === mod.stat);
    if (matchedSlot) {
      matchedSlot.used = true;
      const originKind = matchedSlot.slot;
      const originLabel = originKind === 'prefix' ? '前缀' : '后缀';
      const rangeText = matchedSlot.min === matchedSlot.max ? `${matchedSlot.min}` : `${matchedSlot.min}~${matchedSlot.max}`;
      let disposition: FpAffixRowPreview['disposition'] = 'kept';
      let dispositionLabel = '保留不变';
      if (mode === 'divine') {
        disposition = 'reroll_value';
        dispositionLabel = `重随数值 (${rangeText})`;
      } else if (mode === 'lock_prefix') {
        disposition = originKind === 'prefix' ? 'kept' : 'reroll_pool';
        dispositionLabel = originKind === 'prefix' ? '✦ 锁定保留' : '↻ 将被重铸替换';
      } else {
        disposition = originKind === 'suffix' ? 'kept' : 'reroll_pool';
        dispositionLabel = originKind === 'suffix' ? '✦ 锁定保留' : '↻ 将被重铸替换';
      }
      affixRows.push({
        stat: mod.stat,
        value: mod.value,
        formattedLine,
        originKind,
        originLabel,
        affixName: matchedSlot.affixName,
        rangeText,
        disposition,
        dispositionLabel,
      });
    } else {
      // 未关联 AFFIX_POOL ID 的手工附加随机词缀：忠实标明未归属随机词缀及洗练时真实行为（执行时按 AFFIX_POOL 接管重铸）
      affixRows.push({
        stat: mod.stat,
        value: mod.value,
        formattedLine,
        originKind: 'other',
        originLabel: '随机附加',
        affixName: '手工随机附加',
        rangeText: '重铸后接入标准前后缀池',
        disposition: mode === 'divine' ? 'reroll_pool' : 'reroll_pool',
        dispositionLabel: '↻ 洗练时按标准词缀池重整',
      });
    }
  }

  let canExecute = true;
  let blockReason = '';
  if (host.corrupted) {
    canExecute = false;
    blockReason = '已腐化装备无法继续执行潜能洗练';
  } else if (!host.identified || !isCraftableRareOrOrange(host)) {
    canExecute = false;
    blockReason = '仅已鉴定的亮金或手工橙色装备可执行潜能洗练';
  } else if (isSealed) {
    canExecute = false;
    blockReason = sealedReason;
  } else if (!quote.allOk) {
    canExecute = false;
    blockReason = `材料不足（缺少 ${quote.rows.filter(r => !r.ok).map(r => r.label).join(' / ')}）`;
  }

  return {
    hasHost: true,
    fp,
    isSealed,
    sealedReason,
    fpCostRangeLabel,
    freeCritPct: 18,
    canExecute,
    blockReason,
    affixRows,
    hasUnboundLegacyAffixes,
    quote,
  };
}

// ============================================================================
// §5.4 手工铸造（三系十部位橙装配方 & 同套绿装持有 vs 圣杯历史点亮区分）
// ============================================================================

export type OrangeCraftSeriesId = 'caster' | 'blood' | 'safety';

export type OrangeCraftRecipeId =
  | 'caster_amulet'
  | 'caster_helm'
  | 'caster_armor'
  | 'caster_weapon'
  | 'blood_gloves'
  | 'blood_ring'
  | 'blood_belt'
  | 'blood_weapon'
  | 'blood_boots'
  | 'safety_shield';

export interface OrangeCraftRecipeSpec {
  id: OrangeCraftRecipeId;
  series: OrangeCraftSeriesId;
  seriesLabel: string;
  slotLabel: string;
  title: string;
  runeId: string;
  dust: number;
  basesByTier: [string, string, string];
  fixedModsDesc: string[];
  randomModsDesc: string[];
}

export const ORANGE_CRAFT_RECIPES: readonly OrangeCraftRecipeSpec[] = [
  {
    id: 'caster_amulet',
    series: 'caster',
    seriesLabel: '施法系',
    slotLabel: '项链',
    title: '施法者秘符项链',
    runeId: 'rune_08_ral',
    dust: 12,
    basesByTier: ['amulet_base', 'amulet_base', 'amulet_base'],
    fixedModsDesc: ['+5%~10% 快速施法速度 (FCR)', '+15~45 最大法力', '+5%~10% 法力回复'],
    randomModsDesc: [
      '45% 概率追加 +10% FCR（最高合算 +20% FCR）',
      'craftedIlvl ≥ 90 时 38% 概率出 +2 所有技能（否则最高 +1 全技）',
      '+28~58 最大生命 · 70% 概率追加 +12%~20% 所有抗性',
    ],
  },
  {
    id: 'caster_helm',
    series: 'caster',
    seriesLabel: '施法系',
    slotLabel: '头环',
    title: '施法者星辰法冠',
    runeId: 'rune_10_thul',
    dust: 10,
    basesByTier: ['circlet_base', 'tiara_base', 'diadem'],
    fixedModsDesc: ['+10%~20% 快速施法速度 (FCR)', '+40~85 最大法力', '+10%~18% 法力回复'],
    randomModsDesc: ['+1~2 所有技能 (ilvl ≥ 78 开放 +2)', '+12%~22% 所有抗性', '随机追加 +30~62 生命 或 +18%~32% 寻魔率'],
  },
  {
    id: 'caster_armor',
    series: 'caster',
    seriesLabel: '施法系',
    slotLabel: '胸甲',
    title: '施法者以太秘铠',
    runeId: 'rune_07_tal',
    dust: 12,
    basesByTier: ['breast_plate', 'mage_plate', 'archon_plate'],
    fixedModsDesc: ['+10%~15% 快速施法速度 (FCR)', '+15%~24% 快速打击恢复 (FHR)', '+38~75 最大法力'],
    randomModsDesc: ['+1 所有技能 · +14%~24% 所有抗性', '+80%~145% 增强防御', '50% 概率追加 +6%~10% 物理伤害减少'],
  },
  {
    id: 'caster_weapon',
    series: 'caster',
    seriesLabel: '施法系',
    slotLabel: '法球',
    title: '施法者裂界法球',
    runeId: 'rune_03_tir',
    dust: 12,
    basesByTier: ['jared_stone', 'oculus_base', 'dimensional_shard'],
    fixedModsDesc: ['+15%~25% 快速施法速度 (FCR)', '+18%~32% 奥术超频增幅', '-8%~-15% 敌方元素抗性穿透'],
    randomModsDesc: ['+1~2 所有技能 (Lv.65+ 必出 +2)', '+40~80 最大法力'],
  },
  {
    id: 'blood_gloves',
    series: 'blood',
    seriesLabel: '鲜血系',
    slotLabel: '手套',
    title: '鲜血压碎战手',
    runeId: 'rune_09_ort',
    dust: 10,
    basesByTier: ['vampirebone_gloves', 'vampirebone_gloves', 'vampirebone_gloves'],
    fixedModsDesc: ['+6%~10% 压碎性打击 (CB)', '+2%~4% 生命偷取', '+16~30 最大生命'],
    randomModsDesc: ['从手套真实前后缀池抽取 1 前缀 + 2 后缀', '高概率出 +20% 攻击速度 (IAS) 冲击 20IAS/10CB 毕业护手'],
  },
  {
    id: 'blood_ring',
    series: 'blood',
    seriesLabel: '鲜血系',
    slotLabel: '戒指',
    title: '鲜血不朽指环',
    runeId: 'rune_12_sol',
    dust: 10,
    basesByTier: ['obsidian_signet', 'obsidian_signet', 'obsidian_signet'],
    fixedModsDesc: ['+3%~8% 生命偷取', '+25~58 最大生命', '+10~24 力量'],
    randomModsDesc: ['+10% FCR 或 +15% IAS 二选一', '75% 概率 +10%~16% 所有抗性', '追加 +12%~20% 致命暴击 或 +16%~28% 基石谐振'],
  },
  {
    id: 'blood_belt',
    series: 'blood',
    seriesLabel: '鲜血系',
    slotLabel: '腰带',
    title: '鲜血撕裂重扣带',
    runeId: 'rune_07_tal',
    dust: 10,
    basesByTier: ['runic_belt', 'runic_belt', 'runic_belt'],
    fixedModsDesc: ['+15%~35% 撕裂伤口（封锁红门/死神自愈）', '+3%~6% 生命偷取', '+38~78 最大生命'],
    randomModsDesc: ['+24% 快速打击恢复 (FHR)', '60% 概率 +7%~11% 物理伤害减少', '追加 +20%~30% 高跑 或 +12%~18% 所有抗性'],
  },
  {
    id: 'blood_weapon',
    series: 'blood',
    seriesLabel: '鲜血系',
    slotLabel: '兵刃',
    title: '鲜血狂战屠魔刃',
    runeId: 'rune_11_amn',
    dust: 12,
    basesByTier: ['crystal_sword', 'dimensional_blade', 'phase_blade'],
    fixedModsDesc: ['+215%~290% 增强伤害 (ED)', '+5%~9% 生命偷取', '+45~85 最大生命'],
    randomModsDesc: ['+20%~35% 攻击速度 (IAS)', '+12%~20% 压碎性打击 (CB)', '+15%~24% 致命暴击率'],
  },
  {
    id: 'blood_boots',
    series: 'blood',
    seriesLabel: '鲜血系',
    slotLabel: '战靴',
    title: '鲜血踏风战胫',
    runeId: 'rune_05_eth',
    dust: 10,
    basesByTier: ['heavy_boots', 'battle_boots', 'myrmidon_greaves'],
    fixedModsDesc: ['+25%~35% 高速奔跑/行走 (FRW)', '+3%~6% 生命偷取', '+40~75 最大生命'],
    randomModsDesc: ['+12%~20% 所有抗性', '随机追加 +10%~15% 压碎打击 (CB) 或 +20%~34% 寻魔率'],
  },
  {
    id: 'safety_shield',
    series: 'safety',
    seriesLabel: '圣护系',
    slotLabel: '盾牌',
    title: '圣护偏折壁垒盾',
    runeId: 'rune_06_ith',
    dust: 10,
    basesByTier: ['kite_shield', 'round_shield', 'monarch'],
    fixedModsDesc: ['+15%~22% 盾牌格挡率加成', '+8%~12% 物理伤害减少 (DR)', '+18%~28% 所有抗性'],
    randomModsDesc: ['+17% 快速打击恢复 · +90%~160% 增强防御', '50% 概率 +1 所有技能 · 45% 概率附加无法冰冻'],
  },
];

export function evaluateOrangeCraftPreview(recipeId: OrangeCraftRecipeId) {
  const spec = ORANGE_CRAFT_RECIPES.find(r => r.id === recipeId) || ORANGE_CRAFT_RECIPES[0];
  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const charLvl = sl ? sl.level || 89 : 89;
  const tierIdx = charLvl < 38 ? 0 : charLvl < 73 ? 1 : 2;
  const baseId = spec.basesByTier[tierIdx];
  const baseObj = BASES[baseId] || { name: baseId, reqLvl: 1 };

  const gambledBlueAmuIlvl =
    typeof GheedGambleRuntime !== 'undefined' && GheedGambleRuntime.lastBlueAmuletIlvl
      ? Number(GheedGambleRuntime.lastBlueAmuletIlvl)
      : null;

  let craftedIlvl = Math.max(12, Math.min(99, charLvl));
  let ilvlFormulaNote = `按当前角色等级 Lv.${charLvl} 铸造（ilvl ${craftedIlvl}），成品产出范围 26~38 FP 并自动存入共享仓库`;
  if (spec.id === 'caster_amulet') {
    const blueIlvl = gambledBlueAmuIlvl || Math.max(1, Math.min(99, charLvl >= 93 ? 94 : charLvl));
    craftedIlvl = Math.floor(charLvl / 2) + Math.floor(blueIlvl / 2);
    ilvlFormulaNote = gambledBlueAmuIlvl
      ? `联动基德赌博蓝链 (ilvl ${gambledBlueAmuIlvl})：craftedIlvl = ⌊${charLvl}/2⌋ + ⌊${blueIlvl}/2⌋ = ${craftedIlvl}${craftedIlvl >= 90 ? '（★已满足 ≥90 +2全技神链门槛；本次制作将消耗该高阶蓝链记录）' : '（未满 90，最高 +1 全技）'}`
      : `当前按默认魔法项链基底 (ilvl ${blueIlvl})：craftedIlvl = ${craftedIlvl}${craftedIlvl >= 90 ? '（★已满足 ≥90 +2全技门槛）' : '（角色升至 Lv.93 或在基德黑市赌出高 ilvl 蓝链可使 craftedIlvl ≥ 90）'}`;
  } else if (spec.id === 'blood_ring' || spec.id === 'blood_belt' || spec.id === 'blood_gloves') {
    craftedIlvl = 90;
    ilvlFormulaNote = `固定高阶圣物铸造等级 ilvl 90（成品附带 26~38 FP，自动存入当前域共享仓库）`;
  }

  const quote = buildWorkshopQuoteRows([
    {
      id: spec.runeId,
      label: RUNE_MAP[spec.runeId]?.name || spec.runeId,
      need: 1,
      owned: getOwnedMaterialCount(spec.runeId),
      unit: '枚',
    },
    {
      id: 'arcane_dust',
      label: '奥术粉尘',
      need: spec.dust,
      owned: getOwnedMaterialCount('arcane_dust'),
      unit: '点',
    },
  ]);

  return {
    spec,
    baseId,
    baseName: baseObj.name || baseId,
    craftedIlvl,
    ilvlFormulaNote,
    canExecute: quote.allOk,
    blockReason: quote.allOk ? '' : `材料不足（缺少 ${quote.rows.filter(r => !r.ok).map(r => r.label).join(' / ')}）`,
    quote,
  };
}

export interface SetSiblingStatusRow {
  setItemId: string;
  name: string;
  slotLabel: string;
  isSourcePiece: boolean;
  ownedNowCount: number;
  ownedLocations: string[];
  grailEverLit: boolean;
}

export function evaluateSetConvertPreview(sourceUid: string | null | undefined) {
  const quote = buildWorkshopQuoteRows([
    { id: 'arcane_dust', label: '奥术粉尘', need: 10, owned: getOwnedMaterialCount('arcane_dust'), unit: '点' },
    {
      id: 'blacksmith_shard',
      label: '铁匠碎块',
      need: 2,
      owned: getOwnedMaterialCount('blacksmith_shard'),
      unit: '块',
    },
  ]);

  const eligibleSources = [
    ...Game.bag
      .filter(it => it && it.identified && it.quality === 'set' && it.setItemId && !it.locked)
      .map(it => ({ item: it, loc: 'bag' as const, locLabel: '随身背包' })),
    ...Game.stash
      .filter(it => it && it.identified && it.quality === 'set' && it.setItemId && !it.locked)
      .map(it => ({ item: it, loc: 'stash' as const, locLabel: '共享仓库' })),
  ];

  const found = sourceUid ? findItemAnywhere(sourceUid) : null;
  if (!found) {
    return {
      eligibleSources,
      hasSource: false,
      canExecute: false,
      blockReason: eligibleSources.length === 0 ? '背包与仓库中暂无未上锁的闲置绿色套装部件' : '请选择一件要投入转换的闲置套装部件',
      familyName: '',
      sourceItem: null as any,
      sourceLocLabel: '',
      familyRows: [] as SetSiblingStatusRow[],
      targetSiblingsCount: 0,
      missingOwnedSiblingsCount: 0,
      quote,
    };
  }

  const srcItem = found.item;
  const srcDef = SET_ITEMS.find((x: any) => x.id === srcItem.setItemId);
  if (!srcDef || srcItem.quality !== 'set' || !srcItem.identified) {
    return {
      eligibleSources,
      hasSource: false,
      canExecute: false,
      blockReason: '所选装备不是有效的已鉴定绿色套装部件',
      familyName: '',
      sourceItem: null,
      sourceLocLabel: '',
      familyRows: [],
      targetSiblingsCount: 0,
      missingOwnedSiblingsCount: 0,
      quote,
    };
  }

  const fam = SET_FAMILIES[srcDef.setId];
  const familyName = fam ? fam.name : srcDef.setId;
  const allOwnedNow = getAllOwnedItems();
  const grailSet: Set<string> | null = Game.grail && Game.grail.sets instanceof Set ? Game.grail.sets : null;

  const familyPieces = SET_ITEMS.filter((x: any) => x.setId === srcDef.setId);
  const familyRows: SetSiblingStatusRow[] = familyPieces.map((piece: any) => {
    const matches = allOwnedNow.filter(o => o.item && o.item.setItemId === piece.id);
    const baseObj = BASES[piece.baseId] || {};
    return {
      setItemId: piece.id,
      name: piece.name,
      slotLabel: baseObj.name || piece.baseId,
      isSourcePiece: piece.id === srcDef.id,
      ownedNowCount: matches.length,
      ownedLocations: Array.from(new Set(matches.map(m => m.tag))),
      grailEverLit: grailSet ? grailSet.has(piece.id) : false,
    };
  });

  const targetSiblings = familyRows.filter(r => !r.isSourcePiece);
  const missingOwnedSiblingsCount = targetSiblings.filter(r => r.ownedNowCount === 0).length;

  let canExecute = true;
  let blockReason = '';
  if (found.loc === 'equipped') {
    canExecute = false;
    blockReason = '已穿戴中的套装部件不可直接消耗转换，请使用背包或仓库中的闲置件';
  } else if (srcItem.locked) {
    canExecute = false;
    blockReason = '该套装部件处于 🔒 圣物锁保护中，不可消耗转换';
  } else if (targetSiblings.length === 0) {
    canExecute = false;
    blockReason = '该套装无其他可转换同套部位';
  } else if (!quote.allOk) {
    canExecute = false;
    blockReason = `材料不足（缺少 ${quote.rows.filter(r => !r.ok).map(r => r.label).join(' / ')}）`;
  }

  return {
    eligibleSources,
    hasSource: true,
    canExecute,
    blockReason,
    familyName,
    sourceItem: srcItem,
    sourceLocLabel: found.loc === 'bag' ? '随身背包' : found.loc === 'stash' ? '共享仓库' : '已穿戴',
    familyRows,
    targetSiblingsCount: targetSiblings.length,
    missingOwnedSiblingsCount,
    quote,
  };
}

// ============================================================================
// §5.6 传奇熔合 (LP) & §5.7 世界腐化 (Vaal) 纯函数预览与保护校验
// ============================================================================

export function evaluateLpFusionPreview(hostUid: string | null | undefined, donorUid: string | null | undefined) {
  const quote = buildWorkshopQuoteRows([
    {
      id: 'eternal_ember',
      label: '永恒余烬',
      need: 1,
      owned: getOwnedMaterialCount('eternal_ember'),
      unit: '枚',
    },
  ]);

  const hFound = hostUid ? findItemAnywhere(hostUid) : null;
  const dFound = donorUid ? findItemAnywhere(donorUid) : null;
  const host = hFound?.item || null;
  const donor = dFound?.item || null;

  let hostValid = false;
  let hostReason = '';
  if (!host) {
    hostReason = '请选择一件带 LP 传奇潜能且尚未融合的已鉴定暗金宿主';
  } else if (host.quality !== 'unique' || !host.identified) {
    hostReason = '宿主必须是已鉴定的暗金装备';
  } else if ((host.legendaryPotential || 0) <= 0) {
    hostReason = '该暗金宿主传奇潜能为 0 LP，不可吞噬融合';
  } else if (host.isLegendaryFused) {
    hostReason = '该宿主已完成过传奇熔合，不可重复融合';
  } else {
    hostValid = true;
  }

  const hostSlot = hostValid && host ? BASES[host.baseId]?.slot || '' : '';

  let donorValid = false;
  let donorReason = '';
  if (!donor) {
    donorReason = hostValid ? '请选择一件同部位、未穿戴且未上锁的亮金或手工橙装祭品' : '请先选择有效的 LP 暗金宿主';
  } else if (host && donor.uid === host.uid) {
    donorReason = '宿主与祭品不能为同一件装备';
  } else if (dFound?.loc === 'equipped') {
    donorReason = '祭品当前正穿戴在身上，受保护不可吞噬（请先卸下）';
  } else if (donor.locked) {
    donorReason = '祭品已开启 🔒 圣物锁保护，禁止吞噬销毁（如需作为祭品请先在行囊解锁）';
  } else if (!donor.identified || !isCraftableRareOrOrange(donor)) {
    donorReason = '祭品必须是已鉴定的亮金或手工橙色装备';
  } else if (hostValid && BASES[donor.baseId]?.slot !== hostSlot) {
    donorReason = `部位不匹配：宿主为「${BASES[host.baseId]?.name || hostSlot}」，祭品必须属于相同穿戴部位`;
  } else {
    donorValid = true;
  }

  const donorMods: Array<{ stat: string; value: number; line: string }> =
    donor && Array.isArray(donor.modifiers)
      ? donor.modifiers.map((m: any) => ({
          stat: m.stat,
          value: m.value,
          line: formatStatLine(m.stat, m.value, donor),
        }))
      : [];

  const inheritCount = hostValid && donorValid ? Math.min(Number(host.legendaryPotential) || 0, donorMods.length) : 0;
  const canExecute = hostValid && donorValid && inheritCount > 0 && quote.allOk;
  const blockReason = !hostValid
    ? hostReason
    : !donorValid
      ? donorReason
      : inheritCount <= 0
        ? '祭品无可用词缀可供继承'
        : !quote.allOk
          ? '缺少【永恒余烬 ×1】'
          : '';

  return {
    host,
    hostLoc: hFound?.loc || null,
    hostValid,
    hostReason,
    hostSlot,
    donor,
    donorLoc: dFound?.loc || null,
    donorValid,
    donorReason,
    donorMods,
    inheritCount,
    canExecute,
    blockReason,
    quote,
  };
}

export interface CorruptBranchDistribution {
  id: 'implicit' | 'socket_or_res' | 'overload' | 'brick';
  title: string;
  pct: number;
  pctText: string;
  tone: 'beneficial' | 'neutral' | 'danger';
  detail: string;
}

export function evaluateWorldstoneCorruptPreview(hostUid: string | null | undefined) {
  const quote = buildWorkshopQuoteRows([
    {
      id: 'worldstone_shard',
      label: '世界之石碎片',
      need: 1,
      owned: getOwnedMaterialCount('worldstone_shard'),
      unit: '枚',
    },
  ]);

  const found = hostUid ? findItemAnywhere(hostUid) : null;
  const host = found?.item || null;
  if (!host) {
    return {
      hasHost: false,
      host: null as any,
      hostLoc: null as any,
      isLockedProtected: false,
      protectionExplain: '',
      canExecute: false,
      blockReason: '请选择一件已鉴定且未腐化的装备',
      branches: [] as CorruptBranchDistribution[],
      quote,
    };
  }

  const base = BASES[host.baseId] || { slot: '', subType: '', maxSoc: 0, name: host.baseId };
  const isMartialWep =
    (base.slot === 'weapon' || base.slot === 'merc_weapon') &&
    ['sword', 'mace', 'bow', 'polearm', 'spear'].includes(base.subType);
  const isCasterWep = (base.slot === 'weapon' || base.slot === 'merc_weapon') && !isMartialWep;
  const isGloveBootBelt = base.slot === 'gloves' || base.slot === 'boots' || base.slot === 'belt_eq';
  const isJewelry = base.slot === 'amulet' || base.slot === 'ring';

  const implicitPoolLabel = isMartialWep
    ? `+20%攻速 / +15%压碎 / +45%增强伤害 / +16%暴击${(host.ilvl || 1) >= 55 ? ' / 永不磨损' : ''}`
    : isCasterWep
      ? '+1全技能 / +15%施法速度 / -10%敌抗穿透 / +16%基石谐振'
      : isGloveBootBelt
        ? '+15%攻速 / +10%施法速度 / +20%高跑 / +10%压碎 / 无法冰冻'
        : isJewelry
          ? '+1全技能 / +10%施法速度 / +12%全抗 / 无法冰冻'
          : '+1全技能 / +8%物理减伤 / +5%最大抗性上限 / 无法冰冻';

  const willOpenMaxSockets = !host.activeRunewordId && (base.maxSoc || 0) > (host.sockets || 0);
  const branch2Detail = willOpenMaxSockets
    ? `当前孔数 ${host.sockets || 0}/${base.maxSoc} 且非成品符语：命中此分支直接贯穿开启满额 ${base.maxSoc} 孔`
    : `当前已无额外扩孔空间或已是成品符语：命中此分支转化为追加「+15% 所有抗性」基底`;

  const branches: CorruptBranchDistribution[] = [
    {
      id: 'implicit',
      title: '基底神恩觉醒',
      pct: 28,
      pctText: '28.0%',
      tone: 'beneficial',
      detail: `按部位随机追加 1 条瓦尔神恩基底（${implicitPoolLabel}）`,
    },
    {
      id: 'socket_or_res',
      title: willOpenMaxSockets ? '结构贯穿满孔' : '棱镜全抗共鸣',
      pct: 24,
      pctText: '24.0%',
      tone: 'beneficial',
      detail: branch2Detail,
    },
    {
      id: 'overload',
      title: '词缀突破超载',
      pct: 24,
      pctText: '24.0%',
      tone: 'neutral',
      detail:
        (host.modifiers || []).length > 0
          ? '随机抽取 1 条现有词缀，使其数值突破原上限提升 +25%'
          : '当前装备无词缀：命中后仅附加超载腐化标记（无词缀可放大）',
    },
    {
      id: 'brick',
      title: '惨遭砖化退化',
      pct: 24,
      pctText: '24.0%',
      tone: 'danger',
      detail: `原有暗金/套装/符文之语/LP潜能及孔内镶嵌物彻底崩解，退化为 0 孔随机亮金【崩坏之 ${base.name}】`,
    },
  ];

  const isLockedProtected = Boolean(host.locked);
  const protectionExplain = isLockedProtected
    ? '🔒 圣物锁保护生效中：当前装备被禁止投入裂隙，从而拦截整次腐化操作（不会免除 24% 砖化概率直接获得神恩；如需承担砖化风险博弈，请先在行囊解锁该装备）。'
    : '当前装备未开启圣物锁：一旦确认执行将立即打上【已腐化】印记、锻造潜能 (FP) 归零，且存在 24.0% 概率不可逆砖化崩解！';

  let canExecute = true;
  let blockReason = '';
  if (!host.identified) {
    canExecute = false;
    blockReason = '未鉴定装备不可投入世界之石祭坛';
  } else if (host.corrupted) {
    canExecute = false;
    blockReason = '该装备已腐化，不可重复投入裂隙';
  } else if (isLockedProtected) {
    canExecute = false;
    blockReason = '该装备受 🔒 圣物锁防砖化保护拦截（如需博弈请先解锁）';
  } else if (!quote.allOk) {
    canExecute = false;
    blockReason = '缺少【世界之石碎片 ×1】';
  }

  return {
    hasHost: true,
    host,
    hostLoc: found?.loc || null,
    isLockedProtected,
    protectionExplain,
    canExecute,
    blockReason,
    branches,
    quote,
  };
}

// ============================================================================
// §5.10 异界星盘分组与当前/下一等级效果描述（每节点仅出现一次）
// ============================================================================

export interface AtlasNodeCardModel {
  id: string;
  name: string;
  groupKey: string;
  groupTitle: string;
  rank: number;
  maxRank: number;
  desc: string;
  currentEffectText: string;
  nextEffectText: string;
  canAllocate: boolean;
  disableReason: string;
}

export function evaluateAtlasWorkshopModel(): {
  availablePoints: number;
  spentPoints: number;
  groups: Array<{ key: string; title: string; nodes: AtlasNodeCardModel[] }>;
} {
  const availablePoints = Math.max(0, Number(Game.atlasPoints) || 0);
  let spentPoints = 0;
  for (const v of Object.values<number>(Game.atlasRanks || {})) {
    spentPoints += Math.max(0, Number(v) || 0);
  }

  const seenIds = new Set<string>();
  const groupMap = new Map<string, { key: string; title: string; nodes: AtlasNodeCardModel[] }>();
  const ensureGroup = (key: string, title: string) => {
    if (!groupMap.has(key)) groupMap.set(key, { key, title, nodes: [] });
    return groupMap.get(key)!;
  };

  for (const node of ATLAS_NODES) {
    if (!node || !node.id || seenIds.has(node.id)) continue;
    seenIds.add(node.id);
    const rk = Math.max(0, Number(Game.atlasRanks?.[node.id]) || 0);
    const maxRank = Math.max(1, Number(node.maxRank) || 1);

    let groupKey = 'general';
    let groupTitle = '裂隙生态调律';
    let currentEffectText = rk > 0 ? `已激活 Lv.${rk}：${node.desc}` : '未点亮（当前加成 0）';
    let nextEffectText = rk >= maxRank ? '★ 已达最高等级上限' : `下一级 (Lv.${rk + 1})：${node.desc}`;

    if (node.id === 'at_tz_surge') {
      groupKey = 'monster_lp';
      groupTitle = '裂隙等级与传奇潜能';
      currentEffectText =
        rk > 0 ? `当前生效：恐怖地带怪物等级 +${rk * 2}，暗金获得 LP 概率 +${rk * 25}%` : '当前生效：未点亮（+0 级 / +0% LP）';
      nextEffectText =
        rk >= maxRank ? '★ 已满级（最高 +6 怪等 / +75% LP 概率）' : `下一级 (Lv.${rk + 1})：恐怖地带怪等 +${(rk + 1) * 2}，LP 概率 +${(rk + 1) * 25}%`;
    } else if (node.id === 'at_rune_echo') {
      groupKey = 'currency_worldstone';
      groupTitle = '高符与世界石共鸣';
      currentEffectText =
        rk > 0 ? `当前生效：符文掉落率 +${rk * 35}%，怪物攻击速度 +${rk * 12}%` : '当前生效：未点亮（+0% 符文掉率）';
      nextEffectText =
        rk >= maxRank ? '★ 已满级（最高 +105% 符文掉率 / +36% 怪物攻速）' : `下一级 (Lv.${rk + 1})：符文掉率 +${(rk + 1) * 35}%，怪物攻速 +${(rk + 1) * 12}%`;
    } else if (node.id === 'at_worldstone') {
      groupKey = 'currency_worldstone';
      groupTitle = '高符与世界石共鸣';
      currentEffectText =
        rk > 0 ? `当前生效：精英金怪额外 +${rk * 22}% 概率掉落世界之石碎片` : '当前生效：未点亮（+0% 额外碎片率）';
      nextEffectText =
        rk >= maxRank ? '★ 已满级（最高 +44% 额外世界石碎片率）' : `下一级 (Lv.${rk + 1})：精英额外 +${(rk + 1) * 22}% 概率掉落世界之石碎片`;
    } else if (node.id === 'at_pack_size') {
      groupKey = 'pack_density';
      groupTitle = '地狱群落与掉落基数';
      currentEffectText =
        rk > 0 ? `当前生效：等效组队人数系数 +${rk * 2}（显著压低空掉率）` : '当前生效：未点亮（+0 等效组队人数）';
      nextEffectText =
        rk >= maxRank ? '★ 已满级（最高 +4 等效组队人数系数）' : `下一级 (Lv.${rk + 1})：等效组队人数系数 +${(rk + 1) * 2}`;
    }

    const isMax = rk >= maxRank;
    const canAllocate = !isMax && availablePoints > 0;
    const disableReason = isMax ? '已达等级上限' : availablePoints <= 0 ? '可用星盘点不足' : '';

    ensureGroup(groupKey, groupTitle).nodes.push({
      id: node.id,
      name: node.name,
      groupKey,
      groupTitle,
      rank: rk,
      maxRank,
      desc: node.desc,
      currentEffectText,
      nextEffectText,
      canAllocate,
      disableReason,
    });
  }

  return {
    availablePoints,
    spentPoints,
    groups: Array.from(groupMap.values()),
  };
}

// ============================================================================
// P2 工艺前后真实结算差异快照（只读提取真实变化，绝不生成模拟掉落）
// ============================================================================

export interface ItemCraftDiffSnapshot {
  uid: string;
  displayName: string;
  quality: string;
  baseId: string;
  baseName: string;
  sockets: number;
  usedSockets: number;
  fp: number | undefined;
  lp: number | undefined;
  isLegendaryFused: boolean;
  corrupted: boolean;
  corruptionTag: string;
  defense: number | undefined;
  weaponDamage: [number, number] | undefined;
  modLines: string[];
}

export function captureItemSnapshotForDiff(item: any): ItemCraftDiffSnapshot | null {
  if (!item) return null;
  const base = BASES[item.baseId] || {};
  return {
    uid: item.uid,
    displayName: item.displayName,
    quality: item.quality,
    baseId: item.baseId,
    baseName: base.name || item.baseId,
    sockets: Number(item.sockets) || 0,
    usedSockets: getUsedSocketCount(item),
    fp: item.forgingPotential,
    lp: item.legendaryPotential,
    isLegendaryFused: Boolean(item.isLegendaryFused),
    corrupted: Boolean(item.corrupted),
    corruptionTag: item.corruptionTag || '',
    defense: item.defense,
    weaponDamage: Array.isArray(item.weaponDamage) ? [item.weaponDamage[0], item.weaponDamage[1]] : undefined,
    modLines: Array.isArray(item.modifiers) ? item.modifiers.map((m: any) => formatStatLine(m.stat, m.value, item)) : [],
  };
}

export function computeItemCraftDiffLines(
  before: ItemCraftDiffSnapshot | null,
  afterItem: any
): { headline: string; changes: string[]; addedLines: string[]; removedLines: string[] } {
  const after = captureItemSnapshotForDiff(afterItem);
  if (!before || !after) {
    return { headline: after ? `产出：${after.displayName}` : '操作已完成', changes: [], addedLines: [], removedLines: [] };
  }
  const changes: string[] = [];
  if (before.displayName !== after.displayName) {
    changes.push(`名称：${before.displayName} → ${after.displayName}`);
  }
  if (before.baseId !== after.baseId) {
    changes.push(`底材阶位：${before.baseName} → ${after.baseName}`);
  }
  if (before.defense !== after.defense && (before.defense || after.defense)) {
    changes.push(`防御力：${before.defense ?? 0} → ${after.defense ?? 0}`);
  }
  if (
    (before.weaponDamage || after.weaponDamage) &&
    JSON.stringify(before.weaponDamage) !== JSON.stringify(after.weaponDamage)
  ) {
    const bDmg = before.weaponDamage ? `${before.weaponDamage[0]}-${before.weaponDamage[1]}` : '无';
    const aDmg = after.weaponDamage ? `${after.weaponDamage[0]}-${after.weaponDamage[1]}` : '无';
    changes.push(`武器伤害：${bDmg} → ${aDmg}`);
  }
  if (before.sockets !== after.sockets || before.usedSockets !== after.usedSockets) {
    changes.push(`插槽：${before.usedSockets}/${before.sockets} 孔 → ${after.usedSockets}/${after.sockets} 孔`);
  }
  if (before.fp !== undefined || after.fp !== undefined) {
    if (before.fp !== after.fp) {
      const delta = (before.fp || 0) - (after.fp || 0);
      changes.push(`锻造潜能：${before.fp ?? 0} FP → ${after.fp ?? 0} FP（消耗 ${delta} FP）`);
    } else if (before.fp !== undefined) {
      changes.push(`锻造潜能：触发免耗暴击（保持 ${after.fp} FP）`);
    }
  }
  if (!before.corrupted && after.corrupted) {
    changes.push(`腐化状态：未腐化 → ${after.corruptionTag || '已腐化'}`);
  }

  // 多重集合比较词缀增减
  const beforeCounts = new Map<string, number>();
  for (const l of before.modLines) beforeCounts.set(l, (beforeCounts.get(l) || 0) + 1);
  const afterCounts = new Map<string, number>();
  for (const l of after.modLines) afterCounts.set(l, (afterCounts.get(l) || 0) + 1);

  const addedLines: string[] = [];
  for (const [line, cnt] of afterCounts.entries()) {
    const diff = cnt - (beforeCounts.get(line) || 0);
    for (let i = 0; i < diff; i++) addedLines.push(line);
  }
  const removedLines: string[] = [];
  for (const [line, cnt] of beforeCounts.entries()) {
    const diff = cnt - (afterCounts.get(line) || 0);
    for (let i = 0; i < diff; i++) removedLines.push(line);
  }

  return {
    headline: `${after.displayName}`,
    changes,
    addedLines,
    removedLines,
  };
}
