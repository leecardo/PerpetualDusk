/**
 * PerpetualDusk V4.9.0 (M05–M08) · Pure Zero-DOM Jewel Projection, 30-Group Pagination,
 * Session Cache, Explicit Multi-Selection Validation & Two-Step Confirm Snapshot Verifier
 */

import {
  computeJewelBatchSalvageYieldV48,
  JEWEL_REFORGE_COST_V48,
  selectExcessDuplicateUniqueJewelUidsV48,
  type EconomyWalletV41,
  type JewelInstanceV41,
} from '../../../core-sim';
import {
  canonicalJewelAttributeKeyV48,
  compareJewelGroupsBySortV49,
  formatJewelPayloadLinesZhV49,
  getPrecomputedJewelMetaV49,
  type JewelRarityFilterV48,
  type JewelSortModeV49,
  type JewelStatRowZhV49,
  type JewelStatTagV48,
} from './jewelFormatAndSearchV49';

export const JEWEL_GROUP_PAGE_SIZE_V49 = 30;
export const JEWEL_MEMBER_PAGE_SIZE_V49 = 20;

export interface JewelMatchedMemberV49 {
  readonly jewel: JewelInstanceV41;
  readonly walletIndex: number;
}

export interface JewelGroupV49 {
  readonly groupKey: string;
  readonly representative: JewelInstanceV41;
  readonly jewels: readonly JewelInstanceV41[];
  readonly members: readonly JewelMatchedMemberV49[];
  readonly jewelUids: readonly string[];
  readonly unlockedUids: readonly string[];
  readonly lockedCount: number;
  readonly count: number;
  readonly rarity: 'unique' | 'rare';
  readonly label: string;
  readonly reqLevel: number;
  readonly uniqueJewelFamilyId?: string;
  readonly statRows: readonly JewelStatRowZhV49[];
  readonly statLines: readonly string[];
  readonly statSummary: string;
  readonly statTags: readonly Exclude<JewelStatTagV48, 'all'>[];
  readonly searchText: string;
  readonly firstWalletIdx: number;
  readonly lastWalletIdx: number;
  readonly allDamageRatio: number | null;
  readonly iasPct: number | null;
  readonly maxSingleResPct: number | null;
  readonly rareAffixCount: number | null;
}

export interface JewelBoxFilterInputV49 {
  readonly rarity: JewelRarityFilterV48;
  readonly statTag: JewelStatTagV48;
  readonly onlyLocked: boolean;
  readonly keyword: string;
  readonly sortMode: JewelSortModeV49;
  readonly page: number;
  readonly prevFilterSortKey?: string;
}

export interface JewelBoxProjectionV49 {
  readonly sortedGroups: readonly JewelGroupV49[];
  readonly pageGroups: readonly JewelGroupV49[];
  readonly matchedInstances: readonly JewelInstanceV41[];
  readonly matchedUids: readonly string[];
  readonly matchedUidSet: ReadonlySet<string>;
  readonly totalJewels: number;
  readonly uniqueCount: number;
  readonly rareCount: number;
  readonly lockedTotalCount: number;
  readonly matchedJewels: number;
  readonly isFiltered: boolean;
  readonly filterOnlyKey: string;
  readonly filterSortKey: string;
  readonly page: number;
  readonly pageCount: number;
  readonly cacheHit: boolean;
}

interface ScopeCacheSlot {
  readonly sessionKey: string;
  readonly inputRefs: readonly JewelInstanceV41[];
  readonly inputLocks: readonly boolean[];
  readonly filterSortKey: string;
  readonly page: number;
  readonly result: JewelBoxProjectionV49;
}

const _scopeCaches: Partial<Record<'inv' | 'ws', ScopeCacheSlot>> = {};
const _projTelemetry = { computeCount: 0, cacheHitCount: 0 };

export function invalidateJewelBoxCacheV49(scope?: 'inv' | 'ws'): void {
  if (scope) delete _scopeCaches[scope];
  else {
    delete _scopeCaches.inv;
    delete _scopeCaches.ws;
  }
}

export function getJewelProjectionComputeTelemetryV49() {
  return { ..._projTelemetry };
}

export function resetJewelProjectionComputeTelemetryV49(): void {
  _projTelemetry.computeCount = 0;
  _projTelemetry.cacheHitCount = 0;
}

function isSameJewelList(slot: ScopeCacheSlot, jewels: readonly JewelInstanceV41[]): boolean {
  if (slot.inputRefs.length !== jewels.length) return false;
  for (let i = 0; i < jewels.length; i++) {
    if (slot.inputRefs[i] !== jewels[i] || slot.inputLocks[i] !== Boolean(jewels[i].locked)) return false;
  }
  return true;
}

interface MatchedGroupBucketV49 {
  members: JewelMatchedMemberV49[];
  firstIdx: number;
  lastIdx: number;
}

function buildSortedGroupsV49(
  byKey: ReadonlyMap<string, MatchedGroupBucketV49>,
  sortMode: JewelSortModeV49,
): JewelGroupV49[] {
  const sortedGroups: JewelGroupV49[] = [];
  for (const [groupKey, bucket] of byKey.entries()) {
    const rep = bucket.members[0].jewel;
    const meta = getPrecomputedJewelMetaV49(rep);
    const list = bucket.members.map((m) => m.jewel);
    const unlockedUids = list.filter((x) => !x.locked).map((x) => x.jewelUid);
    sortedGroups.push({
      groupKey,
      representative: rep,
      jewels: list,
      members: bucket.members,
      jewelUids: list.map((x) => x.jewelUid),
      unlockedUids,
      lockedCount: list.length - unlockedUids.length,
      count: list.length,
      rarity: rep.rarity,
      label: rep.label,
      reqLevel: rep.reqLevel,
      uniqueJewelFamilyId: rep.uniqueJewelFamilyId,
      statRows: meta.statRows,
      statLines: meta.statLines,
      statSummary: meta.statSummary,
      statTags: meta.statTags,
      searchText: meta.searchText,
      firstWalletIdx: bucket.firstIdx,
      lastWalletIdx: bucket.lastIdx,
      allDamageRatio: meta.allDamageRatio,
      iasPct: meta.iasPct,
      maxSingleResPct: meta.maxSingleResPct,
      rareAffixCount: meta.rareAffixCount,
    });
  }
  sortedGroups.sort((a, b) => compareJewelGroupsBySortV49(a, b, sortMode));
  return sortedGroups;
}

export function buildJewelFilterOnlyKeyV49(f: Pick<JewelBoxFilterInputV49, 'rarity' | 'statTag' | 'onlyLocked' | 'keyword'>): string {
  return JSON.stringify([f.rarity, f.statTag, Boolean(f.onlyLocked), f.keyword.trim().toLowerCase()]);
}

function filterAndBucketJewelsV49(
  jewels: readonly JewelInstanceV41[],
  input: JewelBoxFilterInputV49,
  tokens: readonly string[],
) {
  let uniqueCount = 0;
  let rareCount = 0;
  let lockedTotalCount = 0;
  const matchedInstances: JewelInstanceV41[] = [];
  const byKey = new Map<string, MatchedGroupBucketV49>();

  for (let idx = 0; idx < jewels.length; idx++) {
    const j = jewels[idx];
    if (j.rarity === 'unique') uniqueCount += 1;
    else rareCount += 1;
    if (j.locked) lockedTotalCount += 1;

    if (input.onlyLocked && !j.locked) continue;
    if (input.rarity !== 'all' && j.rarity !== input.rarity) continue;
    const meta = getPrecomputedJewelMetaV49(j);
    if (input.statTag !== 'all' && !meta.statTags.includes(input.statTag)) continue;
    if (tokens.length > 0 && !tokens.every((t) => meta.searchText.includes(t))) continue;

    matchedInstances.push(j);
    const bucket = byKey.get(meta.groupKey);
    if (bucket) { bucket.members.push({ jewel: j, walletIndex: idx }); bucket.lastIdx = idx; }
    else byKey.set(meta.groupKey, { members: [{ jewel: j, walletIndex: idx }], firstIdx: idx, lastIdx: idx });
  }
  return { uniqueCount, rareCount, lockedTotalCount, matchedInstances, byKey };
}

export function projectJewelBoxCachedV49(
  scope: 'inv' | 'ws',
  sessionKey: string,
  jewels: readonly JewelInstanceV41[],
  input: JewelBoxFilterInputV49,
): JewelBoxProjectionV49 {
  const kw = input.keyword.trim().toLowerCase();
  const filterOnlyKey = buildJewelFilterOnlyKeyV49(input);
  const filterSortKey = JSON.stringify([filterOnlyKey, input.sortMode]);
  const effectiveReqPage = input.prevFilterSortKey && input.prevFilterSortKey !== filterSortKey ? 0 : Math.max(0, input.page);

  const prevSlot = _scopeCaches[scope];
  if (prevSlot && prevSlot.sessionKey === sessionKey && prevSlot.filterSortKey === filterSortKey && isSameJewelList(prevSlot, jewels)) {
    const clampedPage = Math.max(0, Math.min(effectiveReqPage, prevSlot.result.pageCount - 1));
    if (clampedPage === prevSlot.page) {
      _projTelemetry.cacheHitCount += 1;
      return prevSlot.result.cacheHit ? prevSlot.result : { ...prevSlot.result, cacheHit: true };
    }
    const start = clampedPage * JEWEL_GROUP_PAGE_SIZE_V49;
    const paged: JewelBoxProjectionV49 = { ...prevSlot.result, page: clampedPage, pageGroups: prevSlot.result.sortedGroups.slice(start, start + JEWEL_GROUP_PAGE_SIZE_V49), cacheHit: false };
    _scopeCaches[scope] = { ...prevSlot, page: clampedPage, result: paged };
    return paged;
  }

  _projTelemetry.computeCount += 1;
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const { uniqueCount, rareCount, lockedTotalCount, matchedInstances, byKey } = filterAndBucketJewelsV49(jewels, input, tokens);
  const sortedGroups = buildSortedGroupsV49(byKey, input.sortMode);
  const pageCount = Math.max(1, Math.ceil(sortedGroups.length / JEWEL_GROUP_PAGE_SIZE_V49));
  const page = Math.max(0, Math.min(effectiveReqPage, pageCount - 1));
  const start = page * JEWEL_GROUP_PAGE_SIZE_V49;
  const matchedUids = matchedInstances.map((j) => j.jewelUid);
  const isFiltered = input.rarity !== 'all' || input.statTag !== 'all' || input.onlyLocked || tokens.length > 0;

  const result: JewelBoxProjectionV49 = {
    sortedGroups,
    pageGroups: sortedGroups.slice(start, start + JEWEL_GROUP_PAGE_SIZE_V49),
    matchedInstances,
    matchedUids,
    matchedUidSet: new Set(matchedUids),
    totalJewels: jewels.length,
    uniqueCount,
    rareCount,
    lockedTotalCount,
    matchedJewels: matchedInstances.length,
    isFiltered,
    filterOnlyKey,
    filterSortKey,
    page,
    pageCount,
    cacheHit: false,
  };
  _scopeCaches[scope] = {
    sessionKey,
    inputRefs: jewels.slice(),
    inputLocks: jewels.map((j) => Boolean(j.locked)),
    filterSortKey,
    page,
    result,
  };
  return result;
}

export function paginateSliceV49<T>(items: readonly T[], requestedPage: number, pageSize = JEWEL_MEMBER_PAGE_SIZE_V49) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
  const start = page * pageSize;
  return { page, pageCount, startOffset: start, slice: items.slice(start, start + pageSize) };
}

export function locateJewelInProjectionV49(proj: JewelBoxProjectionV49, jewelUid: string) {
  if (!jewelUid) return null;
  for (let gIdx = 0; gIdx < proj.sortedGroups.length; gIdx++) {
    const g = proj.sortedGroups[gIdx];
    const mIdx = g.jewelUids.indexOf(jewelUid);
    if (mIdx >= 0) {
      return {
        groupIndex: gIdx,
        page: Math.floor(gIdx / JEWEL_GROUP_PAGE_SIZE_V49),
        group: g,
        memberIndex: mIdx,
        memberPage: Math.floor(mIdx / JEWEL_MEMBER_PAGE_SIZE_V49),
      };
    }
  }
  return null;
}

export function findEmptiedWalletFacetFamiliesV49(
  walletJewels: readonly JewelInstanceV41[],
  victimUids: ReadonlySet<string>,
): readonly string[] {
  const counts = new Map<string, { label: string; total: number; removed: number }>();
  for (const j of walletJewels) {
    if (j.rarity !== 'unique') continue;
    const fam = j.uniqueJewelFamilyId || j.label;
    const entry = counts.get(fam) ?? { label: j.label, total: 0, removed: 0 };
    entry.total += 1;
    if (victimUids.has(j.jewelUid)) entry.removed += 1;
    counts.set(fam, entry);
  }
  const emptied: string[] = [];
  for (const e of counts.values()) {
    if (e.removed > 0 && e.total - e.removed <= 0) emptied.push(e.label);
  }
  return emptied;
}

export function evaluateJewelSelectionStateV49(
  walletJewels: readonly JewelInstanceV41[],
  proj: JewelBoxProjectionV49,
  orderedSelectedUids: readonly string[],
) {
  const byUid = new Map(walletJewels.map((j) => [j.jewelUid, j]));
  const seen = new Set<string>();
  const selectedJewels: JewelInstanceV41[] = [];
  let missingDroppedCount = 0;
  for (const uid of orderedSelectedUids) {
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    const j = byUid.get(uid);
    if (j && proj.matchedUidSet.has(uid)) selectedJewels.push(j);
    else missingDroppedCount += 1;
  }
  const validUids = selectedJewels.map((j) => j.jewelUid);
  const validSet = new Set(validUids);
  const pageUidSet = new Set(proj.pageGroups.flatMap((g) => g.jewelUids));
  let pageSelectedCount = 0;
  let rareSelectedCount = 0;
  let uniqueSelectedCount = 0;
  let lockedSelectedCount = 0;
  for (const j of selectedJewels) {
    if (pageUidSet.has(j.jewelUid)) pageSelectedCount += 1;
    if (j.rarity === 'rare') rareSelectedCount += 1;
    else uniqueSelectedCount += 1;
    if (j.locked) lockedSelectedCount += 1;
  }
  const excessAll = selectExcessDuplicateUniqueJewelUidsV48(walletJewels);
  const matchedExcessFacetUids = excessAll.filter((uid) => proj.matchedUidSet.has(uid));
  const emptiedFamiliesZh = selectedJewels.length > 0 ? findEmptiedWalletFacetFamiliesV49(walletJewels, validSet) : [];

  let batchSalvageDisabledReasonZh = '';
  if (selectedJewels.length === 0) batchSalvageDisabledReasonZh = '请先选择待回收宝珠';
  else if (lockedSelectedCount > 0) batchSalvageDisabledReasonZh = `已选中含 ${lockedSelectedCount} 枚已锁定宝珠，请先取消选择或解锁`;
  else if (emptiedFamiliesZh.length > 0) {
    batchSalvageDisabledReasonZh = selectedJewels.length === 1
      ? `批量管理不可回收匣内最后 1 枚【${emptiedFamiliesZh[0]}】刻面；确需回收请退出批量管理，在该卡「更多 ▾」中单独回收`
      : `批量回收不可清空刻面家族（${emptiedFamiliesZh.slice(0, 2).join('、')}），请改用「选择多余刻面」、取消保留枚，或退出批量管理后单独回收`;
  }

  let singleRerollDisabledReasonZh = '';
  if (selectedJewels.length !== 1) singleRerollDisabledReasonZh = '单枚重铸需恰好选择 1 枚未锁亮金宝珠';
  else if (lockedSelectedCount > 0) singleRerollDisabledReasonZh = '已选宝珠处于锁定保护状态，请先解锁';
  else if (rareSelectedCount !== 1) singleRerollDisabledReasonZh = '独特彩虹刻面不可执行亮金重铸';

  let fuse3DisabledReasonZh = '';
  if (selectedJewels.length !== 3) fuse3DisabledReasonZh = `三合一重铸需明确选择 3 枚未锁亮金宝珠（当前已选 ${selectedJewels.length}/3）`;
  else if (lockedSelectedCount > 0) fuse3DisabledReasonZh = `已选含 ${lockedSelectedCount} 枚已锁定宝珠，不可参与融合`;
  else if (uniqueSelectedCount > 0) fuse3DisabledReasonZh = '独特彩虹刻面不可参与亮金三合一重铸';

  return {
    selectedJewels,
    validUids,
    validSet,
    missingDroppedCount,
    pageSelectedCount,
    crossPageSelectedCount: selectedJewels.length - pageSelectedCount,
    rareSelectedCount,
    uniqueSelectedCount,
    lockedSelectedCount,
    unlockedSelectedCount: selectedJewels.length - lockedSelectedCount,
    matchedExcessFacetUids,
    emptiedFamiliesZh,
    batchSalvageDisabledReasonZh,
    singleRerollDisabledReasonZh,
    fuse3DisabledReasonZh,
  };
}

export type JewelConfirmOpKindV49 = 'single_salvage' | 'batch_salvage' | 'reroll_rare' | 'fuse_3_rare';

export interface FrozenConfirmJewelEntryV49 {
  readonly jewelUid: string;
  readonly rarity: 'unique' | 'rare';
  readonly label: string;
  readonly reqLevel: number;
  readonly uniqueJewelFamilyId?: string;
  readonly attrKey: string;
  readonly statLines: readonly string[];
}

export interface JewelConfirmSnapshotV49 {
  readonly opKind: JewelConfirmOpKindV49;
  readonly origin: 'inventory' | 'workshop';
  readonly heroKey: string;
  readonly heroNameZh: string;
  readonly filterOnlyKey: string;
  readonly orderedEntries: readonly FrozenConfirmJewelEntryV49[];
  readonly crossPageCount: number;
  readonly walletTotalAtOpen: number;
  readonly walletSignatureAtOpen: string;
  readonly lastCopyFacetWarningZh: string;
  readonly costGold: number;
  readonly costDust: number;
  readonly yieldGold: number;
  readonly yieldDust: number;
  readonly yieldShards: number;
}

export function buildWalletJewelsSignatureV49(jewels: readonly JewelInstanceV41[]): string {
  return jewels.map((j) => `${j.jewelUid}:${j.locked ? 1 : 0}:${canonicalJewelAttributeKeyV48(j)}`).join('|');
}

export function createJewelConfirmSnapshotV49(params: {
  readonly opKind: JewelConfirmOpKindV49;
  readonly origin: 'inventory' | 'workshop';
  readonly heroKey: string;
  readonly heroNameZh: string;
  readonly filterOnlyKey: string;
  readonly walletJewels: readonly JewelInstanceV41[];
  readonly orderedTargets: readonly JewelInstanceV41[];
  readonly crossPageCount?: number;
}): JewelConfirmSnapshotV49 {
  const victimSet = new Set(params.orderedTargets.map((j) => j.jewelUid));
  const emptied = params.opKind === 'single_salvage' ? findEmptiedWalletFacetFamiliesV49(params.walletJewels, victimSet) : [];
  const isReforge = params.opKind === 'reroll_rare' || params.opKind === 'fuse_3_rare';
  const cost = params.opKind === 'reroll_rare' ? JEWEL_REFORGE_COST_V48.reroll_rare
    : params.opKind === 'fuse_3_rare' ? JEWEL_REFORGE_COST_V48.fuse_3_rare
    : { gold: 0, arcaneDust: 0 };
  const y = isReforge ? { gold: 0, arcaneDust: 0, forgeShards: 0 } : computeJewelBatchSalvageYieldV48(params.orderedTargets);
  return {
    opKind: params.opKind,
    origin: params.origin,
    heroKey: params.heroKey,
    heroNameZh: params.heroNameZh,
    filterOnlyKey: params.filterOnlyKey,
    orderedEntries: params.orderedTargets.map((j) => ({
      jewelUid: j.jewelUid,
      rarity: j.rarity,
      label: j.label,
      reqLevel: j.reqLevel,
      uniqueJewelFamilyId: j.uniqueJewelFamilyId,
      attrKey: canonicalJewelAttributeKeyV48(j),
      statLines: formatJewelPayloadLinesZhV49(j.payload),
    })),
    crossPageCount: params.crossPageCount ?? 0,
    walletTotalAtOpen: params.walletJewels.length,
    walletSignatureAtOpen: buildWalletJewelsSignatureV49(params.walletJewels),
    lastCopyFacetWarningZh: emptied.length > 0
      ? `注意：这是当前材料匣中【${emptied[0]}】刻面家族的最后 1 枚（孔内已镶嵌宝珠不计入匣内库存），回收后匣内将不再保留该系刻面！`
      : '',
    costGold: cost.gold,
    costDust: cost.arcaneDust,
    yieldGold: y.gold,
    yieldDust: y.arcaneDust,
    yieldShards: y.forgeShards,
  };
}

export function validateJewelConfirmSnapshotV49(params: {
  readonly snapshot: JewelConfirmSnapshotV49;
  readonly currentHeroKey: string;
  readonly currentFilterOnlyKey: string;
  readonly currentWallet: Pick<EconomyWalletV41, 'gold' | 'arcaneDust' | 'jewels'>;
  readonly isLeaseActive: boolean;
}): { readonly ok: boolean; readonly reasonZh?: string } {
  const { snapshot, currentHeroKey, currentFilterOnlyKey, currentWallet, isLeaseActive } = params;
  if (!isLeaseActive) return { ok: false, reasonZh: '游戏正在另一窗口运行，当前窗口为只读状态，已取消操作。' };
  if (currentHeroKey !== snapshot.heroKey) return { ok: false, reasonZh: '当前操作角色已切换，旧确认已失效。' };
  if (currentFilterOnlyKey !== snapshot.filterOnlyKey) return { ok: false, reasonZh: '筛选范围已变更，请重新核对后再确认。' };
  if (buildWalletJewelsSignatureV49(currentWallet.jewels) !== snapshot.walletSignatureAtOpen) {
    return { ok: false, reasonZh: '宝珠库存或锁定状态已变化，旧预览已失效，请重新核对。' };
  }
  const byUid = new Map(currentWallet.jewels.map((j) => [j.jewelUid, j]));
  for (const e of snapshot.orderedEntries) {
    const cur = byUid.get(e.jewelUid);
    if (!cur || cur.locked || canonicalJewelAttributeKeyV48(cur) !== e.attrKey) {
      return { ok: false, reasonZh: '所选宝珠已不在匣内、已上锁或属性已变更，请重新选择。' };
    }
  }
  if (snapshot.opKind === 'batch_salvage') {
    const emptied = findEmptiedWalletFacetFamiliesV49(currentWallet.jewels, new Set(snapshot.orderedEntries.map((e) => e.jewelUid)));
    if (emptied.length > 0) return { ok: false, reasonZh: `批量管理不可清空刻面家族（${emptied[0]}），确需回收最后一枚请改用单卡「更多 ▾」回收。` };
  }
  if (currentWallet.gold < snapshot.costGold || currentWallet.arcaneDust < snapshot.costDust) {
    return { ok: false, reasonZh: `通货余额不足（需 ${snapshot.costGold} 金币 + ${snapshot.costDust} 奥术粉尘）。` };
  }
  return { ok: true };
}
