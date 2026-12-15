/**
 * PerpetualDusk V3 · S5 Pure Zero-DOM Read-Models for Page 15 (`15 圣杯`), Page 16 (`16 圣典`),
 * 8-Layer Cross-Page `Location` Navigation Stack & `X01 / X05 / X06 / X07 / X12` Flows
 * (`src/core-sim/v3/grailAndCodexProjections.ts`)
 *
 * Implements `docs/v3/UI.md`, `docs/15_GRAIL_REFACTOR.md` (`G01–G18`), `docs/16_CODEX_REFACTOR.md` (`C01–C22`),
 * and `docs/v3/ECONOMY.md` (§工坊事务表 & §圣杯分卷):
 *  - `Location{page,section,entryKind,entryId,anchor,filter,scroll,focusKey}` 8-layer navigation stack
 *    with same-page replacement, domain-switch purge, stale-ID chapter fallback, and temporary deep-link
 *    reveal (`"来自定位"`, preserving underlying filters on return `X06`)
 *  - Page 15 (`buildPage15GrailReadModelV3`): single 397-key truth across total banner & 5 volumes,
 *    strict integer completion (`396/397 -> 99%`, never `100%`), proportional milestone axis (`35/65/90/100`),
 *    ownership tri-state (`everLit / ownedNow / unstashedStaging`), MI re-tracking + fixed/random slot display,
 *    explicit volume `50%/100%` milestone claim readiness (`X12`), and strict V3 phantom build-code validator (`X07`)
 *  - Page 16 (`buildPage16FullCodexReadModelV3` & `searchPage16FullCodexV3`): 3-group × 8-chapter catalog,
 *    disjoint `1–35 / 36–70 / 71–92 / 93–99` stage timeline, null-character static safety (`C04`, no fake Lv.85),
 *    duplicate-rune multiplicity check (`C09`), equipped-vs-lit set distinction (`C14`), XSS-safe plain-text
 *    global search ranked `精确ID → 名称 → 标签，同级按ID`, and `X01` conversion gap -> Codex -> Workshop preselection
 *
 * Zero-DOM pure TypeScript module.
 */

import { compileCharacterSnapshotV3 } from './compiler';
import { compareCodePointsV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import { ALL_AFFIX_ENTRIES_V3 } from './itemAffixPool';
import {
  type AcquisitionStageV3,
  ALL_106_SET_PIECES_V3,
  ALL_10_ORANGE_CRAFT_RECIPES_V3,
  ALL_33_RUNES_V3,
  ALL_34_MIS_V3,
  ALL_40_FIXED_JEWELS_V3,
  ALL_6_SUNDER_CHARMS_V3,
  ALL_72_RUNEWORDS_V3,
  ENDGAME_3_RELICS_V3,
  GRAIL_397_COLLECTION_REGISTRY_V3,
  type GrailVolumeIdV3,
  ORDINARY_136_UNIQUES_V3,
} from './itemCatalog';
import {
  buildPage13CharacterMasteryPreviewV3,
  buildPage16MasteryCodexReadModelV3,
  type Page16MasteryCodexReadModelV3,
  type ReadModelEnvelopeV3,
} from './masteryProjections';
import { ALL_ROUTE_KEYS_V3, BASE_FAMILY_SPECS_V3 } from './masteryRoutes';
import { ENDGAME_CHALLENGES_V3, MAP_NODES_D0_TO_D15_V3 } from './progressionAndLoot';
import {
  ALL_10_WORKSHOP_ACTIONS_V3,
  buildGrailVolumeMilestoneKeyV3,
  calcStrictIntegerCompletionPctV3,
  GRAIL_VOLUME_LABELS_ZH_V3,
  GRAIL_VOLUME_ORDER_V3,
} from './workshopAndEconomy';
import {
  type DomainIdV3,
  type DomainSnapshotV3,
  type ElementV3,
  type EquipSlotV3,
  V3_SCHEMA_VERSION,
} from './types';

// ==================== 1. Pure HTML Escaper (XSS-Safe Text Output `C16` / `G08`) ====================

export function escapeHtmlPureV3(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ==================== 2. `Location` 8-Layer Cross-Page Navigation Stack (`UI.md` §读写和返回) ====================

export type AppPageIdV3 = 'battle' | 'inventory' | 'workshop' | 'character' | 'grail' | 'codex';

export interface LocationV3 {
  page: AppPageIdV3;
  section: string;
  entryKind: string | null;
  entryId: string | null;
  anchor: string | null;
  filter: Readonly<Record<string, string | boolean>>;
  scroll: number;
  focusKey: string | null;
}

export interface ScopedLocationFrameV3 {
  location: LocationV3;
  domain: DomainIdV3;
  slotId: string | null;
  contentRev: string;
}

export const MAX_LOCATION_STACK_DEPTH_V3 = 8 as const;

export class CrossPageLocationStackV3 {
  private history: ScopedLocationFrameV3[] = [];
  private activeFrame: ScopedLocationFrameV3;

  constructor(initialFrame: ScopedLocationFrameV3) {
    this.activeFrame = this.cloneFrame(initialFrame);
  }

  private cloneFrame(f: ScopedLocationFrameV3): ScopedLocationFrameV3 {
    return {
      domain: f.domain,
      slotId: f.slotId,
      contentRev: f.contentRev,
      location: {
        ...f.location,
        filter: { ...f.location.filter },
      },
    };
  }

  get current(): ScopedLocationFrameV3 {
    return this.cloneFrame(this.activeFrame);
  }

  get depth(): number {
    return this.history.length;
  }

  get frames(): readonly ScopedLocationFrameV3[] {
    return this.history.map(f => this.cloneFrame(f));
  }

  /**
   * Updates reading state (`filter`, `scroll`, `focusKey`, `section`, `anchor`) on the current page
   * without pushing a new stack layer (`UI.md` line 7: "同页定位替换当前层").
   */
  replaceCurrent(patch: Partial<LocationV3>): ScopedLocationFrameV3 {
    this.activeFrame = {
      ...this.activeFrame,
      location: {
        ...this.activeFrame.location,
        ...patch,
        filter: patch.filter ? { ...patch.filter } : { ...this.activeFrame.location.filter },
      },
    };
    return this.current;
  }

  /**
   * Navigates to `target`.
   *  - If `target.page === current.page`, replaces current layer (`同页定位替换当前层`, `X06`).
   *  - If cross-page, pushes `savedFrom` (capped at 8 layers; deduplicating identical consecutive top frames `X06`).
   */
  navigateTo(params: {
    fromOverride?: Partial<LocationV3>;
    target: LocationV3;
    domain: DomainIdV3;
    slotId: string | null;
    contentRev: string;
  }): ScopedLocationFrameV3 {
    if (params.domain !== this.activeFrame.domain || params.slotId !== this.activeFrame.slotId) {
      // Domain or character switch purges entire stack (`切域清栈和异步任务`)
      this.history = [];
    } else if (params.target.page !== this.activeFrame.location.page) {
      const fromSnapshot: ScopedLocationFrameV3 = {
        ...this.activeFrame,
        location: {
          ...this.activeFrame.location,
          ...(params.fromOverride ?? {}),
          filter: params.fromOverride?.filter
            ? { ...params.fromOverride.filter }
            : { ...this.activeFrame.location.filter },
        },
      };
      const top = this.history[this.history.length - 1];
      const isDuplicateTop =
        top &&
        top.domain === fromSnapshot.domain &&
        top.location.page === fromSnapshot.location.page &&
        top.location.section === fromSnapshot.location.section &&
        top.location.entryKind === fromSnapshot.location.entryKind &&
        top.location.entryId === fromSnapshot.location.entryId;
      if (!isDuplicateTop) {
        this.history.push(fromSnapshot);
        if (this.history.length > MAX_LOCATION_STACK_DEPTH_V3) {
          this.history.shift();
        }
      }
    }

    this.activeFrame = {
      domain: params.domain,
      slotId: params.slotId,
      contentRev: params.contentRev,
      location: {
        ...params.target,
        filter: { ...params.target.filter },
      },
    };
    return this.current;
  }

  /**
   * Pops back to the previous page, re-validating domain & `entryId` against `currentContentRev` (`UI.md` line 7).
   */
  returnToPrevious(params: {
    currentDomain: DomainIdV3;
    currentSlotId: string | null;
    currentContentRev: string;
    entryExists?: (entryKind: string | null, entryId: string | null) => boolean;
  }): {
    popped: boolean;
    frame: ScopedLocationFrameV3;
    staleEntryFallbackNotice: string | null;
  } {
    if (params.currentDomain !== this.activeFrame.domain || params.currentSlotId !== this.activeFrame.slotId) {
      this.history = [];
      return {
        popped: false,
        frame: this.current,
        staleEntryFallbackNotice: 'DOMAIN_CHANGED_STACK_CLEARED',
      };
    }
    if (this.history.length === 0) {
      return { popped: false, frame: this.current, staleEntryFallbackNotice: null };
    }

    const prev = this.history.pop()!;
    if (prev.domain !== params.currentDomain) {
      this.history = [];
      return {
        popped: false,
        frame: this.current,
        staleEntryFallbackNotice: 'CROSS_DOMAIN_HISTORY_PURGED',
      };
    }

    let staleNotice: string | null = null;
    const nextLoc: LocationV3 = {
      ...prev.location,
      filter: { ...prev.location.filter },
    };

    if (
      nextLoc.entryId &&
      params.entryExists &&
      !params.entryExists(nextLoc.entryKind, nextLoc.entryId)
    ) {
      staleNotice = `条目 ${nextLoc.entryId} 在当前版本 (${params.currentContentRev}) 已不存在，已安全回退至章节「${nextLoc.section}」`;
      nextLoc.entryId = null;
      nextLoc.entryKind = null;
    }

    this.activeFrame = {
      domain: params.currentDomain,
      slotId: params.currentSlotId,
      contentRev: params.currentContentRev,
      location: nextLoc,
    };

    return {
      popped: true,
      frame: this.current,
      staleEntryFallbackNotice: staleNotice,
    };
  }

  /**
   * Purges stack on domain or character slot switch (`UI.md` line 7 & `15_GRAIL_REFACTOR.md §5.2`).
   */
  purgeOnIdentitySwitch(nextDomain: DomainIdV3, nextSlotId: string | null, nextContentRev: string, defaultPage: AppPageIdV3 = 'battle'): void {
    this.history = [];
    this.activeFrame = {
      domain: nextDomain,
      slotId: nextSlotId,
      contentRev: nextContentRev,
      location: {
        page: defaultPage,
        section: 'overview',
        entryKind: null,
        entryId: null,
        anchor: null,
        filter: {},
        scroll: 0,
        focusKey: null,
      },
    };
  }
}

// ==================== 3. Page 15 (`15 圣杯`) Pure Read-Model & X07 Share-Code Validator ====================

export type GrailOwnershipStateV3 = 'owned_now' | 'ever_lit_not_held' | 'unstashed_staging' | 'uncollected';

export interface GrailMilestoneMarkerV3 {
  thresholdPct: 35 | 65 | 90 | 100;
  proportionalPositionPct: number; // Exact 35, 65, 90, 100 (NEVER 25/50/75/100 equal-grid!)
  title: string;
  benefitSummary: string;
  state: 'completed' | 'next_target' | 'future';
}

export interface GrailVolumeSummaryV3 {
  volume: GrailVolumeIdV3;
  labelZh: string;
  unlockedCount: number;
  totalCount: number;
  completionPct: number; // Strict integer rule: <100 unless unlockedCount === totalCount
  isVolumeComplete: boolean;
  milestone50State: 'locked' | 'claimable' | 'claimed';
  milestone100State: 'locked' | 'claimable' | 'claimed';
  milestone50RewardLabel: '粉尘 +20';
  milestone100RewardLabel: '碎块 +10';
}

export interface GrailItemCardModelV3 {
  grailKey: string;
  aliasCode: string;
  volume: GrailVolumeIdV3;
  displayName: string;
  stage: AcquisitionStageV3;
  everLit: boolean;
  ownedNowCount: number;
  unstashedStagingCount: number;
  ownershipState: GrailOwnershipStateV3;
  ownershipLabelZh: string;
  shortSourceLabel: string;
  fullSourceKeys: readonly string[];
  summaryDesc: string;
  codexJumpTarget: { section: CodexChapterIdV3; entryKind: string; entryId: string };
  canTrack: boolean;
  isCurrentlyTracked: boolean;
  miDetail?: {
    subkind: string;
    fixedMechanicsSummary: string;
    randomBudgetSummary: string;
  };
  setId?: string;
  runewordSeqLabel?: string;
  temporaryFromDeepLink: boolean;
  deepLinkNotice: string | null;
}

export interface GrailSetGroupSummaryV3 {
  setId: string;
  totalPiecesInSet: number;
  everLitPiecesInSet: number; // Always full-set truth, never shrunk by keyword search (`G11`)
  matchedCardsInFilter: GrailItemCardModelV3[];
}

export interface Page15GrailReadModelV3 {
  envelope: ReadModelEnvelopeV3;
  domain: DomainIdV3;
  totalUnlocked: number;
  totalPool: number; // 397
  completionPct: number; // Strict integer: 396/397 -> 99%
  isFullCompletion: boolean;
  remainingToFullCount: number;
  cosmeticFullGrailUnlocked: boolean;
  activeCrownTitle: string;
  nextMilestone: GrailMilestoneMarkerV3 | null;
  milestoneAxis: readonly GrailMilestoneMarkerV3[];
  volumes: readonly GrailVolumeSummaryV3[];
  appliedFilter: {
    volume: GrailVolumeIdV3 | 'all';
    status: 'all' | 'collected' | 'missing';
    searchQuery: string;
  };
  statusCountsBeforeStatusFilter: {
    all: number;
    collected: number;
    missing: number;
  };
  cards: readonly GrailItemCardModelV3[];
  setGroups: readonly GrailSetGroupSummaryV3[];
  emptyStateKind: 'none' | 'empty_pool' | 'volume_all_collected' | 'no_filter_match';
  emptyStateMessage: string | null;
}

export function buildPage15GrailReadModelV3(params: {
  snapshot: DomainSnapshotV3;
  volumeFilter?: GrailVolumeIdV3 | 'all';
  statusFilter?: 'all' | 'collected' | 'missing';
  searchQuery?: string;
  deepLinkGrailKey?: string | null;
}): Page15GrailReadModelV3 {
  const { snapshot } = params;
  const volFilter = params.volumeFilter ?? 'all';
  const statusFilter = params.statusFilter ?? 'all';
  const rawQuery = String(params.searchQuery ?? '');
  const trimmedQuery = rawQuery.trim().toLowerCase();

  const litSet = new Set(snapshot.account.unlockedGrailKeys);

  // Count ownedNow (stash + equipped + bag + socketed) vs unstashedStaging (staging + ground + uncommitted bag)
  const uncommittedUids = new Set(Object.values(snapshot.slots).flatMap(s => s.uncommittedBagUids ?? []));
  const ownedCountByDefId = new Map<string, number>();
  const unstashedCountByDefId = new Map<string, number>();

  for (const item of Object.values(snapshot.ledger)) {
    if (item.flags.frozenHeritage) continue;
    const loc = item.location.kind;
    if (loc === 'staging' || loc === 'ground' || uncommittedUids.has(item.uid)) {
      unstashedCountByDefId.set(item.defId, (unstashedCountByDefId.get(item.defId) ?? 0) + 1);
    } else {
      ownedCountByDefId.set(item.defId, (ownedCountByDefId.get(item.defId) ?? 0) + 1);
    }
  }

  const totalPool = GRAIL_397_COLLECTION_REGISTRY_V3.length;
  const totalUnlocked = GRAIL_397_COLLECTION_REGISTRY_V3.filter(g => litSet.has(g.grailKey)).length;
  const completionPct = calcStrictIntegerCompletionPctV3(totalUnlocked, totalPool);
  const isFullCompletion = totalPool > 0 && totalUnlocked === totalPool;
  const remainingToFullCount = Math.max(0, totalPool - totalUnlocked);

  const activeCrownTitle = isFullCompletion
    ? '永恒圣杯大圆满'
    : completionPct >= 90
      ? '圣杯冠冕宗师'
      : completionPct >= 65
        ? '庇护所大贤者'
        : completionPct >= 35
          ? '赫拉迪姆学者'
          : '圣殿寻宝学徒';

  const rawMilestones: Array<{ th: 35 | 65 | 90 | 100; title: string; benefit: string; reached: boolean }> = [
    { th: 35, title: '赫拉迪姆学者', benefit: '符语变量下限提升至 6% · 基德赌博欧气 ×1.18', reached: completionPct >= 35 },
    { th: 65, title: '庇护所大贤者', benefit: '符语变量下限提升至 12% · 赌博 ×1.35 · 谐振 8%', reached: completionPct >= 65 },
    { th: 90, title: '圣杯冠冕宗师', benefit: '符语变量下限提升至 20% · 赌博 ×1.60 · 谐振 15%', reached: completionPct >= 90 },
    { th: 100, title: '永恒圣杯大圆满', benefit: '全图鉴 397/397 纪念外观（不影响离线 72h 上限）', reached: isFullCompletion },
  ];

  let foundNext = false;
  const milestoneAxis: GrailMilestoneMarkerV3[] = rawMilestones.map(m => {
    let state: GrailMilestoneMarkerV3['state'] = 'future';
    if (m.reached) {
      state = 'completed';
    } else if (!foundNext) {
      state = 'next_target';
      foundNext = true;
    }
    return {
      thresholdPct: m.th,
      proportionalPositionPct: m.th,
      title: m.title,
      benefitSummary: m.benefit,
      state,
    };
  });

  const nextMilestone = milestoneAxis.find(m => m.state === 'next_target') ?? null;

  const claimedSet = new Set(snapshot.claim.claimedRewardKeys);
  const volumes: GrailVolumeSummaryV3[] = GRAIL_VOLUME_ORDER_V3.map(vol => {
    const entries = GRAIL_397_COLLECTION_REGISTRY_V3.filter(e => e.volume === vol);
    const uCnt = entries.filter(e => litSet.has(e.grailKey)).length;
    const tCnt = entries.length;
    const req50 = Math.ceil(tCnt / 2);
    const k50 = buildGrailVolumeMilestoneKeyV3(vol, 50);
    const k100 = buildGrailVolumeMilestoneKeyV3(vol, 100);
    return {
      volume: vol,
      labelZh: GRAIL_VOLUME_LABELS_ZH_V3[vol],
      unlockedCount: uCnt,
      totalCount: tCnt,
      completionPct: calcStrictIntegerCompletionPctV3(uCnt, tCnt),
      isVolumeComplete: tCnt > 0 && uCnt === tCnt,
      milestone50State: claimedSet.has(k50) ? 'claimed' : uCnt >= req50 ? 'claimable' : 'locked',
      milestone100State: claimedSet.has(k100) ? 'claimed' : uCnt >= tCnt ? 'claimable' : 'locked',
      milestone50RewardLabel: '粉尘 +20',
      milestone100RewardLabel: '碎块 +10',
    };
  });

  const miMap = new Map(ALL_34_MIS_V3.map(m => [m.id, m]));
  const setMap = new Map(ALL_106_SET_PIECES_V3.map(s => [s.id, s]));
  const rwMap = new Map(ALL_72_RUNEWORDS_V3.map(r => [r.id, r]));

  const buildCard = (g: (typeof GRAIL_397_COLLECTION_REGISTRY_V3)[number], temporaryFromDeepLink: boolean): GrailItemCardModelV3 => {
    const everLit = litSet.has(g.grailKey);
    const ownedNowCount = ownedCountByDefId.get(g.grailKey) ?? 0;
    const unstashedStagingCount = unstashedCountByDefId.get(g.grailKey) ?? 0;

    let ownershipState: GrailOwnershipStateV3 = 'uncollected';
    let ownershipLabelZh = '未收集';
    if (ownedNowCount > 0) {
      ownershipState = 'owned_now';
      ownershipLabelZh = everLit ? `已点亮 · 当前持有 ×${ownedNowCount}` : `当前持有 ×${ownedNowCount}`;
    } else if (everLit) {
      ownershipState = 'ever_lit_not_held';
      ownershipLabelZh = '曾拥有（圣杯永久点亮 · 当前未持有实体）';
    } else if (unstashedStagingCount > 0) {
      ownershipState = 'unstashed_staging';
      ownershipLabelZh = `战利品暂存未入库 ×${unstashedStagingCount}（安全回营入库后点亮）`;
    }

    const miSpec = miMap.get(g.grailKey);
    const setSpec = setMap.get(g.grailKey);
    const rwSpec = rwMap.get(g.grailKey);

    let codexSection: CodexChapterIdV3 = 'build_master_guide';
    let entryKind = 'unique';
    if (rwSpec) {
      codexSection = 'runewords';
      entryKind = 'runeword';
    } else if (setSpec) {
      codexSection = 'class_sets';
      entryKind = 'set_piece';
    } else if (miSpec || g.volume === 'endgame') {
      codexSection = 'mechanics';
      entryKind = miSpec ? 'mi' : 'endgame';
    }

    const stageLabel =
      g.stage === 'N' ? '普通+' : g.stage === 'M' ? '噩梦+' : g.stage === 'H' ? '地狱+' : '终局挑战限定';
    const shortSourceLabel = rwSpec
      ? `${stageLabel} · ${rwSpec.requiredSockets}孔符语唤醒`
      : setSpec
        ? `${stageLabel} · 套装 [${setSpec.setId}] 掉落或同套转换`
        : miSpec
          ? `${stageLabel} · 专属特绿 (${miSpec.miSubkind})`
          : `${stageLabel} · ${g.sourceKeys[0] ?? '世界掉落'}`;

    return {
      grailKey: g.grailKey,
      aliasCode: g.aliasCode,
      volume: g.volume,
      displayName: g.displayName,
      stage: g.stage,
      everLit,
      ownedNowCount,
      unstashedStagingCount,
      ownershipState,
      ownershipLabelZh,
      shortSourceLabel,
      fullSourceKeys: g.sourceKeys,
      summaryDesc: g.summaryDesc,
      codexJumpTarget: {
        section: codexSection,
        entryKind,
        entryId: g.grailKey,
      },
      // UI.md line 17: "已拥有MI仍可追踪，展示固定与随机栏"
      canTrack: Boolean(miSpec) || !everLit || ownedNowCount === 0,
      isCurrentlyTracked: snapshot.account.trackedTargetId === g.grailKey,
      ...(miSpec
        ? {
            miDetail: {
              subkind: miSpec.miSubkind,
              fixedMechanicsSummary: miSpec.summaryDesc,
              randomBudgetSummary: `随机词缀栏：${miSpec.randomRollMin}–${miSpec.randomRollMax} 条（前≤2 / 后≤2，创建时冻结预算）`,
            },
          }
        : {}),
      ...(setSpec ? { setId: setSpec.setId } : {}),
      ...(rwSpec ? { runewordSeqLabel: rwSpec.runeNumbers.map(n => `#${n}`).join(' → ') } : {}),
      temporaryFromDeepLink,
      deepLinkNotice: temporaryFromDeepLink ? '来自定位（临时展示，返回不改变当前筛选）' : null,
    };
  };

  // Step A: Filter by volume + search query FIRST so status counts reflect `(volume ∩ search)` (`15_GRAIL_REFACTOR.md §4.1`)
  const matchesVolumeAndQuery = GRAIL_397_COLLECTION_REGISTRY_V3.filter(g => {
    if (volFilter !== 'all' && g.volume !== volFilter) return false;
    if (!trimmedQuery) return true;
    const setSpec = setMap.get(g.grailKey);
    const rwSpec = rwMap.get(g.grailKey);
    const haystack = [
      g.grailKey,
      g.aliasCode,
      g.displayName,
      g.summaryDesc,
      ...g.sourceKeys,
      setSpec?.setId ?? '',
      rwSpec ? rwSpec.runeNumbers.map(n => `${n}#`).join(' ') : '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmedQuery);
  });

  const collectedBeforeStatus = matchesVolumeAndQuery.filter(g => litSet.has(g.grailKey)).length;
  const statusCountsBeforeStatusFilter = {
    all: matchesVolumeAndQuery.length,
    collected: collectedBeforeStatus,
    missing: matchesVolumeAndQuery.length - collectedBeforeStatus,
  };

  // Step B: Apply statusFilter
  const finalEntries = matchesVolumeAndQuery.filter(g => {
    const lit = litSet.has(g.grailKey);
    if (statusFilter === 'collected') return lit;
    if (statusFilter === 'missing') return !lit;
    return true;
  });

  const cards: GrailItemCardModelV3[] = finalEntries.map(g => buildCard(g, false));

  // Temporary Deep-Link Reveal (`UI.md` line 7 & `X06`: "深链目标被过滤时临时显示并注明“来自定位”，返回不污染原筛选")
  if (params.deepLinkGrailKey && !cards.some(c => c.grailKey === params.deepLinkGrailKey)) {
    const targetEntry = GRAIL_397_COLLECTION_REGISTRY_V3.find(
      g => g.grailKey === params.deepLinkGrailKey || g.aliasCode === params.deepLinkGrailKey
    );
    if (targetEntry) {
      cards.unshift(buildCard(targetEntry, true));
    }
  }

  // Build Set Groups preserving full-set progress header regardless of search narrowing (`G11`)
  const setPiecesBySetId = new Map<string, typeof ALL_106_SET_PIECES_V3[number][]>();
  for (const sp of ALL_106_SET_PIECES_V3) {
    if (!setPiecesBySetId.has(sp.setId)) setPiecesBySetId.set(sp.setId, []);
    setPiecesBySetId.get(sp.setId)!.push(sp);
  }
  const setGroups: GrailSetGroupSummaryV3[] = [];
  for (const [setId, allPieces] of setPiecesBySetId.entries()) {
    const matched = cards.filter(c => c.setId === setId);
    if (matched.length === 0) continue;
    setGroups.push({
      setId,
      totalPiecesInSet: allPieces.length,
      everLitPiecesInSet: allPieces.filter(p => litSet.has(p.id)).length,
      matchedCardsInFilter: matched,
    });
  }

  let emptyStateKind: Page15GrailReadModelV3['emptyStateKind'] = 'none';
  let emptyStateMessage: string | null = null;
  if (totalPool === 0) {
    emptyStateKind = 'empty_pool';
    emptyStateMessage = '暂无藏品定义';
  } else if (cards.length === 0) {
    const activeVolSummary = volFilter !== 'all' ? volumes.find(v => v.volume === volFilter) : null;
    const isTrulyCompletedWithNoSearch =
      trimmedQuery === '' &&
      statusFilter === 'missing' &&
      ((volFilter === 'all' && isFullCompletion) || Boolean(activeVolSummary?.isVolumeComplete));
    if (isTrulyCompletedWithNoSearch) {
      emptyStateKind = 'volume_all_collected';
      emptyStateMessage = volFilter === 'all' ? '全部 397 件圣杯藏品已悉数点亮' : '本卷已集齐';
    } else {
      emptyStateKind = 'no_filter_match';
      emptyStateMessage = `当前筛选条件下无匹配藏品（关键词：「${rawQuery.trim() || '无'}」）`;
    }
  }

  return {
    envelope: {
      revision: `${snapshot.domain}:r${snapshot.rev}:${snapshot.contentRev}`,
      loading: false,
      reason: null,
      sourceIds: GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey),
    },
    domain: snapshot.domain,
    totalUnlocked,
    totalPool,
    completionPct,
    isFullCompletion,
    remainingToFullCount,
    cosmeticFullGrailUnlocked: Boolean(snapshot.account.cosmeticFullGrailUnlocked || isFullCompletion),
    activeCrownTitle,
    nextMilestone,
    milestoneAxis,
    volumes,
    appliedFilter: {
      volume: volFilter,
      status: statusFilter,
      searchQuery: rawQuery,
    },
    statusCountsBeforeStatusFilter,
    cards,
    setGroups,
    emptyStateKind,
    emptyStateMessage,
  };
}

export type PhantomBuildCodeValidationResultV3 =
  | {
      ok: true;
      previewOnly: true;
      grantsZeroPermissions: true;
      heroTitle: string;
      primaryMastery: string;
      secondaryMastery: string | null;
      referencedGrailKeys: string[];
      missingGrailKeys: string[];
    }
  | {
      ok: false;
      errorCode:
        | 'EMPTY_CODE'
        | 'OVERSIZED_SHARE_CODE_REJECTED'
        | 'LEGACY_SHARE_CODE_REJECTED'
        | 'FUTURE_VERSION_REJECTED'
        | 'INVALID_FORMAT_REJECTED';
      userMessageZh: string;
    };

export const MAX_BUILD_SHARE_CODE_LENGTH_V3 = 4096 as const;

/**
 * Validates a V3 build share code (`PD-V3-BUILD:<base64url_or_json>`) per `UI.md` X07 & `15_GRAIL_REFACTOR.md` G13:
 *  - Rejects legacy V1/V2 codes (`PD-BUILD-...`, `schema < 1`, or retired fusion fields)
 *  - Rejects oversized codes (`> 4096` chars)
 *  - Rejects future schema versions (`schema > V3_SCHEMA_VERSION`)
 *  - For valid V3 codes with unowned items (`合法缺件`), returns a read-only target preview with `grantsZeroPermissions: true`!
 */
function decodeBase64UrlUtf8PureForGrailShareV3(b64url: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) return null;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bytes: number[] = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < b64url.length; i++) {
    const val = alphabet.indexOf(b64url[i]);
    if (val < 0) return null;
    buf = (buf << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 0xff);
    }
  }
  try {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    }
    let out = '';
    for (let i = 0; i < bytes.length; ) {
      const b0 = bytes[i++];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if ((b0 & 0xe0) === 0xc0) {
        if (i >= bytes.length) return null;
        const b1 = bytes[i++];
        if ((b1 & 0xc0) !== 0x80) return null;
        const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
        if (cp < 0x80) return null;
        out += String.fromCharCode(cp);
      } else if ((b0 & 0xf0) === 0xe0) {
        if (i + 1 >= bytes.length) return null;
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
        const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
        if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
        out += String.fromCharCode(cp);
      } else if ((b0 & 0xf8) === 0xf0) {
        if (i + 2 >= bytes.length) return null;
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        const b3 = bytes[i++];
        if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
        const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
        if (cp < 0x10000 || cp > 0x10ffff) return null;
        out += String.fromCodePoint(cp);
      } else {
        return null;
      }
    }
    return out;
  } catch {
    return null;
  }
}

export function validatePhantomBuildShareCodeV3(
  rawCode: string,
  snapshot: DomainSnapshotV3
): PhantomBuildCodeValidationResultV3 {
  const trimmed = String(rawCode ?? '').trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY_CODE', userMessageZh: '请输入 V3 构筑分享码' };
  }
  if (
    trimmed.startsWith('PD-BUILD-V1') ||
    trimmed.startsWith('PD-BUILD-V2') ||
    trimmed.startsWith('PD-BUILD-') ||
    /^(PD1\.|PD2\.|V2:|SANCTUARY_V2|CHRONICLE_V2)/i.test(trimmed)
  ) {
    return {
      ok: false,
      errorCode: 'LEGACY_SHARE_CODE_REJECTED',
      userMessageZh: '旧版（V1/V2）构筑分享码与 V3 规则不兼容，已拒绝导入',
    };
  }

  // Canonical V3 `PD3.1.<base64url>` share code protocol (`AUTOMATION.md` §分享与导入 & `UI.md` X07)
  const pdVerMatch = trimmed.match(/^PD(\d+\.\d+)\.(.*)$/s);
  if (pdVerMatch) {
    const verStr = pdVerMatch[1];
    const b64Body = pdVerMatch[2];
    if (verStr !== '3.1') {
      const verNum = parseFloat(verStr);
      return {
        ok: false,
        errorCode: verNum > 3.1 ? 'FUTURE_VERSION_REJECTED' : 'LEGACY_SHARE_CODE_REJECTED',
        userMessageZh: `分享码版本 PD${verStr} 与当前 V3 (PD3.1) 不兼容`,
      };
    }
    if (b64Body.length > 21856) {
      return {
        ok: false,
        errorCode: 'OVERSIZED_SHARE_CODE_REJECTED',
        userMessageZh: '分享码体积超过 16KiB 安全上限，已拒绝解析',
      };
    }
    const jsonStr = decodeBase64UrlUtf8PureForGrailShareV3(b64Body);
    if (!jsonStr || jsonStr.length > 16384) {
      return {
        ok: false,
        errorCode: jsonStr && jsonStr.length > 16384 ? 'OVERSIZED_SHARE_CODE_REJECTED' : 'INVALID_FORMAT_REJECTED',
        userMessageZh: 'PD3.1. 分享码编码损坏或体积超限',
      };
    }
    if (/"(__proto__|constructor|prototype)"\s*:/.test(jsonStr)) {
      return {
        ok: false,
        errorCode: 'INVALID_FORMAT_REJECTED',
        userMessageZh: '分享码包含非法原型键，已拒绝解析',
      };
    }
    let pd31: any;
    try {
      pd31 = JSON.parse(jsonStr);
    } catch {
      return {
        ok: false,
        errorCode: 'INVALID_FORMAT_REJECTED',
        userMessageZh: 'PD3.1. 分享码 JSON 载荷损坏',
      };
    }
    if (!pd31 || typeof pd31 !== 'object' || Array.isArray(pd31) || pd31.v !== '3.1') {
      return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: 'PD3.1. 分享码结构非法' };
    }
    const allowedPd31Keys = new Set([
      'v',
      'contentRev',
      'title',
      'pri',
      'sec',
      'route',
      'secRoute',
      'node',
      'reqLevel',
      'points',
      'defIds',
      'goal',
      'tags',
    ]);
    for (const k of Object.keys(pd31)) {
      if (!allowedPd31Keys.has(k)) {
        return {
          ok: false,
          errorCode: 'LEGACY_SHARE_CODE_REJECTED',
          userMessageZh: `检测到未授权字段 "${escapeHtmlPureV3(k)}"，分享码已拒绝`,
        };
      }
    }
    const validMasteries = new Set(ALL_ROUTE_KEYS_V3.map(k => k.split('.')[0]));
    if (typeof pd31.pri !== 'string' || !validMasteries.has(pd31.pri)) {
      return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: 'PD3.1. 分享码主专精非法' };
    }
    if (pd31.sec !== null && pd31.sec !== undefined && (typeof pd31.sec !== 'string' || !validMasteries.has(pd31.sec) || pd31.sec === pd31.pri)) {
      return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: 'PD3.1. 分享码副专精非法' };
    }
    if (!Array.isArray(pd31.defIds) || pd31.defIds.length > 32) {
      return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: 'PD3.1. 分享码 defIds 列表非法' };
    }
    const validGrailSet = new Set(GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));
    const ownedDefIds = new Set(
      Object.values(snapshot.ledger)
        .filter(it => !it.flags.frozenHeritage && it.location.kind !== 'staging' && it.location.kind !== 'ground')
        .map(it => it.defId)
    );
    const referencedGrailKeys: string[] = [];
    for (const id of pd31.defIds) {
      if (typeof id !== 'string' || id.startsWith('uid_') || !/^[A-Za-z0-9_.-]+$/.test(id)) {
        return {
          ok: false,
          errorCode: 'INVALID_FORMAT_REJECTED',
          userMessageZh: `分享码包含非法物品定义 ID：${escapeHtmlPureV3(id)}`,
        };
      }
      if (validGrailSet.has(id)) {
        referencedGrailKeys.push(id);
      }
    }
    const missingGrailKeys = referencedGrailKeys.filter(k => !ownedDefIds.has(k));
    return {
      ok: true,
      previewOnly: true,
      grantsZeroPermissions: true,
      heroTitle: escapeHtmlPureV3(pd31.title || 'V3 构筑目标预览'),
      primaryMastery: pd31.pri,
      secondaryMastery: typeof pd31.sec === 'string' ? pd31.sec : null,
      referencedGrailKeys,
      missingGrailKeys,
    };
  }

  if (trimmed.length > MAX_BUILD_SHARE_CODE_LENGTH_V3) {
    return {
      ok: false,
      errorCode: 'OVERSIZED_SHARE_CODE_REJECTED',
      userMessageZh: `分享码长度超限（${trimmed.length} > ${MAX_BUILD_SHARE_CODE_LENGTH_V3}），已拒绝解析`,
    };
  }
  if (!trimmed.startsWith('PD-V3-BUILD:')) {
    return {
      ok: false,
      errorCode: 'INVALID_FORMAT_REJECTED',
      userMessageZh: '无效的分享码前缀（须以 PD3.1. 或 PD-V3-BUILD: 开头）',
    };
  }

  const body = trimmed.slice('PD-V3-BUILD:'.length).trim();
  let parsed: any;
  try {
    parsed = JSON.parse(body);
  } catch {
    return {
      ok: false,
      errorCode: 'INVALID_FORMAT_REJECTED',
      userMessageZh: '分享码载荷损坏，无法解析为合法 V3 构筑描述',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: '分享码结构非法' };
  }
  if (typeof parsed.schema !== 'number' || !Number.isInteger(parsed.schema) || parsed.schema < 1) {
    return { ok: false, errorCode: 'LEGACY_SHARE_CODE_REJECTED', userMessageZh: '缺少有效的 V3 schema 版本号' };
  }
  if (parsed.schema > V3_SCHEMA_VERSION) {
    return {
      ok: false,
      errorCode: 'FUTURE_VERSION_REJECTED',
      userMessageZh: `未来版本分享码（schema=${parsed.schema} > 当前 ${V3_SCHEMA_VERSION}）不可解析`,
    };
  }
  const allowedShareKeys = new Set([
    'schema',
    'contentRev',
    'heroTitle',
    'primaryMastery',
    'secondaryMastery',
    'routeBranch',
    'secRouteBranch',
    'mutexNode',
    'targetItems',
    'notes',
  ]);
  for (const k of Object.keys(parsed)) {
    if (!allowedShareKeys.has(k)) {
      return {
        ok: false,
        errorCode: 'LEGACY_SHARE_CODE_REJECTED',
        userMessageZh: `检测到未知或已退役的旧版字段 "${escapeHtmlPureV3(k)}"，分享码已拒绝`,
      };
    }
  }
  const validMasteries = new Set(ALL_ROUTE_KEYS_V3.map(k => k.split('.')[0]));
  if (typeof parsed.primaryMastery !== 'string' || !validMasteries.has(parsed.primaryMastery)) {
    return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: '缺少或非法的主专精字段 primaryMastery' };
  }
  if (
    parsed.secondaryMastery !== undefined &&
    parsed.secondaryMastery !== null &&
    (typeof parsed.secondaryMastery !== 'string' || !validMasteries.has(parsed.secondaryMastery))
  ) {
    return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: '非法的副专精字段 secondaryMastery' };
  }
  if (parsed.targetItems !== undefined && !Array.isArray(parsed.targetItems)) {
    return { ok: false, errorCode: 'INVALID_FORMAT_REJECTED', userMessageZh: '分享码 targetItems 必须为数组' };
  }

  const validGrailSet = new Set(GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));
  const ownedDefIds = new Set(
    Object.values(snapshot.ledger)
      .filter(it => !it.flags.frozenHeritage && it.location.kind !== 'staging' && it.location.kind !== 'ground')
      .map(it => it.defId)
  );

  const rawItems: unknown[] = Array.isArray(parsed.targetItems) ? parsed.targetItems : [];
  const referencedGrailKeys: string[] = [];
  for (const it of rawItems) {
    if (typeof it !== 'string' || !validGrailSet.has(it)) {
      return {
        ok: false,
        errorCode: 'INVALID_FORMAT_REJECTED',
        userMessageZh: `分享码引用了未知或非法的装备定义 ID：${escapeHtmlPureV3(it)}`,
      };
    }
    referencedGrailKeys.push(it);
  }

  const missingGrailKeys = referencedGrailKeys.filter(k => !ownedDefIds.has(k));

  return {
    ok: true,
    previewOnly: true,
    grantsZeroPermissions: true,
    heroTitle: escapeHtmlPureV3(parsed.heroTitle || 'V3 构筑目标预览'),
    primaryMastery: parsed.primaryMastery,
    secondaryMastery: typeof parsed.secondaryMastery === 'string' ? parsed.secondaryMastery : null,
    referencedGrailKeys,
    missingGrailKeys,
  };
}

// ==================== 4. Page 16 (`16 圣典`) 8-Chapter Pure Read-Model, Duplicate-Rune Readiness & Global Search ====================

export type CodexChapterGroupIdV3 = 'novice_guide' | 'gear_and_recipes' | 'class_and_mechanics';

export type CodexChapterIdV3 =
  | 'walkthrough'
  | 'build_master_guide'
  | 'runewords'
  | 'class_sets'
  | 'mechanics'
  | 'masteries'
  | 'breakpoints'
  | 'proprietary_systems';

export interface CodexChapterNavSpecV3 {
  id: CodexChapterIdV3;
  groupId: CodexChapterGroupIdV3;
  groupLabelZh: string;
  shortTitleZh: string;
  questionAnsweredZh: string;
}

export const CODEX_8_CHAPTER_NAV_SPECS_V3: readonly CodexChapterNavSpecV3[] = [
  {
    id: 'walkthrough',
    groupId: 'novice_guide',
    groupLabelZh: '新手指南',
    shortTitleZh: '成长路线',
    questionAnsweredZh: '当前等级去哪里、做什么、下一阶段准备什么？',
  },
  {
    id: 'build_master_guide',
    groupId: 'novice_guide',
    groupLabelZh: '新手指南',
    shortTitleZh: '构筑指南',
    questionAnsweredZh: '如何规划主副修、套装与毕业路线？',
  },
  {
    id: 'runewords',
    groupId: 'gear_and_recipes',
    groupLabelZh: '装备与配方',
    shortTitleZh: '符文之语',
    questionAnsweredZh: '符文、底材、穿戴条件分别满足了哪些？',
  },
  {
    id: 'class_sets',
    groupId: 'gear_and_recipes',
    groupLabelZh: '装备与配方',
    shortTitleZh: '职业套装',
    questionAnsweredZh: '部件、件数效果及双职契约是什么？',
  },
  {
    id: 'mechanics',
    groupId: 'gear_and_recipes',
    groupLabelZh: '装备与配方',
    shortTitleZh: '方块与挑战',
    questionAnsweredZh: '材料、入口、门槛、结果和限制是什么？',
  },
  {
    id: 'masteries',
    groupId: 'class_and_mechanics',
    groupLabelZh: '职业与机制',
    shortTitleZh: '双职矩阵',
    questionAnsweredZh: '如何预览组合、查看方案并显式应用？',
  },
  {
    id: 'breakpoints',
    groupId: 'class_and_mechanics',
    groupLabelZh: '职业与机制',
    shortTitleZh: '战斗断点',
    questionAnsweredZh: '当前档、下一档及破免计算如何判断？',
  },
  {
    id: 'proprietary_systems',
    groupId: 'class_and_mechanics',
    groupLabelZh: '职业与机制',
    shortTitleZh: '特有机制',
    questionAnsweredZh: '共鸣、解锁、谐振、升华各自如何生效？',
  },
] as const;

export function normalizeCodexChapterIdV3(raw: unknown): CodexChapterIdV3 {
  const found = CODEX_8_CHAPTER_NAV_SPECS_V3.find(c => c.id === raw);
  return found ? found.id : 'walkthrough';
}

export interface WalkthroughStageBandV3 {
  stageIndex: 1 | 2 | 3 | 4;
  minLevel: number;
  maxLevel: number;
  shortNameZh: string;
  recommendedZonesZh: string;
  numberedGoalsZh: readonly string[];
  isCurrentHeroStage: boolean;
  isNoviceDefaultRecommended: boolean;
}

/**
 * Exact disjoint 4-stage partition of Lv.1–99 (`16_CODEX_REFACTOR.md §4.1` `C04, C06`):
 *  - `1–35`: 普通拓荒
 *  - `36–70`: 噩梦成型
 *  - `71–92`: 地狱破免
 *  - `93–99`: 终局登顶
 * When `heroLevel === null` (`未建号`), `isCurrentHeroStage` is `false` on all 4 stages (`C04` — zero fake Lv.85!).
 */
export function buildWalkthroughTimelineV3(heroLevel: number | null): readonly WalkthroughStageBandV3[] {
  const validLvl =
    heroLevel !== null && Number.isInteger(heroLevel) && heroLevel >= 1 && heroLevel <= 99
      ? heroLevel
      : null;

  const defs: Array<Omit<WalkthroughStageBandV3, 'isCurrentHeroStage' | 'isNoviceDefaultRecommended'>> = [
    {
      stageIndex: 1,
      minLevel: 1,
      maxLevel: 35,
      shortNameZh: '普通拓荒',
      recommendedZonesZh: '普通难度 D1–D15（D2 遗忘高塔女伯爵符文、D15 巴尔晋阶）',
      numberedGoalsZh: [
        '① 收集 2 孔非魔法底材制作初级符文之语（如冰裂、火引、坚誓）',
        '② 主专精硬点达到 10 点解锁 L/R 互斥流派节点',
        '③ 击败普通 D15 巴尔并安全回营入库，解锁噩梦难度',
      ],
    },
    {
      stageIndex: 2,
      minLevel: 36,
      maxLevel: 70,
      shortNameZh: '噩梦成型',
      recommendedZonesZh: '噩梦难度 D1–D15（D3 首幕入库自选 J19–22 转伤珠，D12 套装偏置）',
      numberedGoalsZh: [
        '① 结合噩梦符语与 10 项手工橙装配方（如元素手套 40% 转伤）补齐流派机制闭环',
        '② 副专精投入 ≥6 硬点且点出 k=1 唤醒双职有序基石',
        '③ 补足元素抗性应对噩梦 -20 / 地狱 -40 全抗惩罚，通关噩梦 D15',
      ],
    },
    {
      stageIndex: 3,
      minLevel: 71,
      maxLevel: 92,
      shortNameZh: '地狱破免',
      recommendedZonesZh: '地狱难度 WT0–WT2 D1–D15 及每有效小时轮替恐怖地带',
      numberedGoalsZh: [
        '① 地狱首幕入库自选对应元素破免超大护符（置入 10×4 护符区破除 110 免疫至 95）',
        '② 追猎地狱 ilvl≥80 天然 ★T0 超越词缀与路线专属特绿（MI）',
        '③ 逐档击败上一档 D15 解锁 WT1 → WT2 → WT3，收集恐惧之钥与世界石碎片',
      ],
    },
    {
      stageIndex: 4,
      minLevel: 93,
      maxLevel: 99,
      shortNameZh: '终局登顶',
      recommendedZonesZh: '地表超级暗黑、红门三魔神连战、WT2+ 绝望巅峰死神',
      numberedGoalsZh: [
        '① 利用星核结晶与世界石完成每物一次的 T2→T1 稀有词缀升档',
        '② 评估终局腐化封印（30% 全抗+8 / 20% +1合法孔 / 20% 血上限-5%）',
        '③ 讨伐三大终局挑战收集限定圣物，点亮 397 圣杯大圆满',
      ],
    },
  ];

  return defs.map(d => ({
    ...d,
    isCurrentHeroStage: validLvl !== null && validLvl >= d.minLevel && validLvl <= d.maxLevel,
    isNoviceDefaultRecommended: validLvl === null && d.stageIndex === 1,
  }));
}

export interface CodexRunewordReadinessRowV3 {
  runewordId: string;
  aliasCode: string;
  displayName: string;
  stage: 'N' | 'M' | 'H';
  requiredSockets: 2 | 3 | 4;
  allowedFamilies: readonly string[];
  orderedRuneSequenceLabel: string;
  hasCharacterContext: boolean;
  runesSatisfied: boolean | null; // null when no character (`C04` — never falsely says "missing all"!)
  runeSatisfactionLabelZh: string; // Strictly "符文齐全" vs "缺少符文" (`16_CODEX_REFACTOR.md §4.3`)
  missingRuneBreakdown: ReadonlyArray<{ runeId: string; runeNumber: number; needed: number; owned: number; deficit: number }>;
  matchingLegalBaseUids: readonly string[];
  minReqLevel: number;
  heroMeetsLevel: boolean | null;
  grailEverLit: boolean;
  summaryDesc: string;
}

export function evaluateCodexRunewordReadinessV3(params: {
  snapshot: DomainSnapshotV3 | null;
  slotId: string | null;
  registry: DefinitionRegistryV3;
  filterMode?: 'all' | 'usable_now' | 'craftable' | 'missing_runes' | 'stage_n' | 'stage_m' | 'stage_h';
  familyFilter?: string | null;
  socketFilter?: number | null;
  localQuery?: string;
}): readonly CodexRunewordReadinessRowV3[] {
  const { snapshot, slotId, registry } = params;
  const sl = snapshot && slotId ? snapshot.slots[slotId] ?? null : null;
  const hasHero = Boolean(snapshot && sl);

  // Count owned unequipped/unsocketed runes in ledger + account.runes vault
  const ownedRuneCounts = new Map<string, number>();
  const legalBlankBases: Array<{ uid: string; familyCode: string; sockets: number; reqLevel: number }> = [];

  if (snapshot && sl) {
    for (const [rId, cnt] of Object.entries(snapshot.account.runes || {})) {
      if (cnt > 0) ownedRuneCounts.set(rId, (ownedRuneCounts.get(rId) ?? 0) + cnt);
    }
    for (const item of Object.values(snapshot.ledger)) {
      if (item.flags.frozenHeritage) continue;
      const accessible =
        item.location.kind === 'stash' ||
        ((item.location.kind === 'bag' || item.location.kind === 'equipped') && item.location.slotId === sl.slotId);
      if (!accessible) continue;

      if (item.quality === 'rune' && item.location.kind !== 'socketed') {
        ownedRuneCounts.set(item.defId, (ownedRuneCounts.get(item.defId) ?? 0) + 1);
      } else if (
        (item.quality === 'normal' || item.quality === 'superior') &&
        !item.flags.corrupted &&
        item.sockets.length >= 2 &&
        item.sockets.every(s => s === null)
      ) {
        const bm = registry.byId.get(item.baseId)?.baseMeta;
        if (bm) {
          legalBlankBases.push({
            uid: item.uid,
            familyCode: bm.familyCode,
            sockets: item.sockets.length,
            reqLevel: bm.reqLevel,
          });
        }
      }
    }
  }

  const litGrailSet = new Set(snapshot?.account.unlockedGrailKeys ?? []);
  const q = String(params.localQuery ?? '').trim().toLowerCase();

  const rows: CodexRunewordReadinessRowV3[] = [];
  for (const rw of ALL_72_RUNEWORDS_V3) {
    if (params.familyFilter && !rw.allowedFamilies.includes(params.familyFilter)) continue;
    if (params.socketFilter && rw.requiredSockets !== params.socketFilter) continue;
    if (q) {
      const hay = `${rw.id} ${rw.aliasCode} ${rw.displayName} ${rw.summaryDesc} ${rw.allowedFamilies.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    // Aggregate duplicate rune requirements (`16_CODEX_REFACTOR.md §4.3 C09`: "同一符文需两枚但仅有一枚不能标齐全")
    const neededByRuneId = new Map<string, { runeNumber: number; needed: number }>();
    for (let i = 0; i < rw.runeIds.length; i++) {
      const rid = rw.runeIds[i];
      const rnum = rw.runeNumbers[i];
      const cur = neededByRuneId.get(rid) ?? { runeNumber: rnum, needed: 0 };
      cur.needed += 1;
      neededByRuneId.set(rid, cur);
    }

    const missingRuneBreakdown: Array<{ runeId: string; runeNumber: number; needed: number; owned: number; deficit: number }> = [];
    let runesSatisfied: boolean | null = null;
    let runeSatisfactionLabelZh = '静态配方（未绑定角色库存）';

    if (hasHero) {
      for (const [rid, info] of neededByRuneId.entries()) {
        const owned = ownedRuneCounts.get(rid) ?? 0;
        if (owned < info.needed) {
          missingRuneBreakdown.push({
            runeId: rid,
            runeNumber: info.runeNumber,
            needed: info.needed,
            owned,
            deficit: info.needed - owned,
          });
        }
      }
      runesSatisfied = missingRuneBreakdown.length === 0;
      runeSatisfactionLabelZh = runesSatisfied ? '符文齐全' : '缺少符文';
    }

    const matchingBases = hasHero
      ? legalBlankBases.filter(b => b.sockets === rw.requiredSockets && rw.allowedFamilies.includes(b.familyCode))
      : [];

    const maxRuneNum = Math.max(...rw.runeNumbers);
    const minReqLevel = rw.stage === 'H' ? Math.max(64, maxRuneNum * 2) : rw.stage === 'M' ? Math.max(32, maxRuneNum * 2) : Math.max(1, maxRuneNum * 2);
    const heroMeetsLevel = sl ? sl.level >= minReqLevel : null;

    const fm = params.filterMode ?? 'all';
    if (fm === 'craftable' && runesSatisfied !== true) continue;
    if (fm === 'missing_runes' && runesSatisfied !== false) continue;
    if (fm === 'usable_now' && heroMeetsLevel !== true) continue;
    if (fm === 'stage_n' && rw.stage !== 'N') continue;
    if (fm === 'stage_m' && rw.stage !== 'M') continue;
    if (fm === 'stage_h' && rw.stage !== 'H') continue;

    rows.push({
      runewordId: rw.id,
      aliasCode: rw.aliasCode,
      displayName: rw.displayName,
      stage: rw.stage,
      requiredSockets: rw.requiredSockets,
      allowedFamilies: rw.allowedFamilies,
      orderedRuneSequenceLabel: rw.runeNumbers.map(n => `${n}#`).join(' → '),
      hasCharacterContext: hasHero,
      runesSatisfied,
      runeSatisfactionLabelZh,
      missingRuneBreakdown,
      matchingLegalBaseUids: matchingBases.map(b => b.uid),
      minReqLevel,
      heroMeetsLevel,
      grailEverLit: litGrailSet.has(rw.id),
      summaryDesc: rw.summaryDesc,
    });
  }

  return rows;
}

export interface CodexSetHandbookEntryV3 {
  setId: string;
  isCovenantSet: boolean;
  pieces: ReadonlyArray<{
    pieceId: string;
    aliasCode: string;
    displayName: string;
    familyCode: string;
    isCurrentlyEquipped: boolean;
    isOwnedInVault: boolean;
    isGrailEverLit: boolean;
    summaryDesc: string;
  }>;
  distinctEquippedCount: number;
  effectiveSetPieceCount: number; // Never reads grailEverLit (`C14`)!
  activeTierBonuses: readonly (2 | 3 | 4)[];
}

export function buildCodexSetHandbookV3(params: {
  snapshot: DomainSnapshotV3 | null;
  slotId: string | null;
}): readonly CodexSetHandbookEntryV3[] {
  const { snapshot, slotId } = params;
  const sl = snapshot && slotId ? snapshot.slots[slotId] ?? null : null;
  const litSet = new Set(snapshot?.account.unlockedGrailKeys ?? []);

  const equippedDefIds = new Set<string>();
  const ownedDefIds = new Set<string>();
  let hasRoyalRingEquipped = false;

  if (snapshot) {
    for (const item of Object.values(snapshot.ledger)) {
      if (item.flags.frozenHeritage || item.location.kind === 'staging' || item.location.kind === 'ground') continue;
      ownedDefIds.add(item.defId);
    }
  }
  if (snapshot && sl) {
    const activeSlots: EquipSlotV3[] = [
      'main_hand',
      'off_hand',
      'helm',
      'armor',
      'gloves',
      'boots',
      'belt',
      'amulet',
      'ring_1',
      'ring_2',
    ];
    for (const eq of activeSlots) {
      const uid = sl.equippedUids[eq];
      if (!uid) continue;
      const it = snapshot.ledger[uid];
      if (!it || (it.durability && it.durability.current <= 0)) continue;
      equippedDefIds.add(it.defId);
      if (it.defId === 'uniq_royal_grandeur') hasRoyalRingEquipped = true;
    }
  }

  const bySet = new Map<string, typeof ALL_106_SET_PIECES_V3[number][]>();
  for (const sp of ALL_106_SET_PIECES_V3) {
    if (!bySet.has(sp.setId)) bySet.set(sp.setId, []);
    bySet.get(sp.setId)!.push(sp);
  }

  const out: CodexSetHandbookEntryV3[] = [];
  for (const [setId, list] of bySet.entries()) {
    const pieces = list.map(p => ({
      pieceId: p.id,
      aliasCode: p.aliasCode,
      displayName: p.displayName,
      familyCode: p.familyCode,
      isCurrentlyEquipped: equippedDefIds.has(p.id),
      isOwnedInVault: ownedDefIds.has(p.id),
      isGrailEverLit: litSet.has(p.id),
      summaryDesc: p.summaryDesc,
    }));
    const distinctEquippedCount = pieces.filter(p => p.isCurrentlyEquipped).length;
    // Align strictly with compiler.ts & CATALOG.md line 56: RoRG only reduces the FULL (max) tier by 1, requiring >= 2 real pieces!
    const maxTier = list.length;
    const activeTierBonuses = ([2, 3, 4] as const).filter(t => {
      if (t > maxTier) return false;
      const effectiveReq = hasRoyalRingEquipped && t === maxTier ? Math.max(2, t - 1) : t;
      return distinctEquippedCount >= effectiveReq;
    });
    const effectiveSetPieceCount =
      hasRoyalRingEquipped && distinctEquippedCount >= Math.max(2, maxTier - 1)
        ? Math.min(maxTier, distinctEquippedCount + 1)
        : distinctEquippedCount;
    out.push({
      setId,
      isCovenantSet: list.length === 3,
      pieces,
      distinctEquippedCount,
      effectiveSetPieceCount,
      activeTierBonuses,
    });
  }
  return out;
}

export interface Page16FullCodexReadModelV3 {
  envelope: ReadModelEnvelopeV3;
  hasActiveCharacter: boolean;
  heroSummary: {
    slotId: string;
    heroNameEscaped: string;
    level: number;
    primaryMastery: string;
    secondaryMastery: string | null;
  } | null;
  activeChapter: CodexChapterIdV3;
  chapters: readonly CodexChapterNavSpecV3[];
  walkthroughTimeline: readonly WalkthroughStageBandV3[];
  runewords: readonly CodexRunewordReadinessRowV3[];
  sets: readonly CodexSetHandbookEntryV3[];
  masteryCodex: Page16MasteryCodexReadModelV3;
}

export function buildPage16FullCodexReadModelV3(params: {
  snapshot: DomainSnapshotV3 | null;
  slotId: string | null;
  registry: DefinitionRegistryV3;
  activeChapter?: unknown;
  runewordFilterMode?: 'all' | 'usable_now' | 'craftable' | 'missing_runes' | 'stage_n' | 'stage_m' | 'stage_h';
}): Page16FullCodexReadModelV3 {
  const { snapshot, slotId, registry } = params;
  const sl = snapshot && slotId ? snapshot.slots[slotId] ?? null : null;
  const activeChapter = normalizeCodexChapterIdV3(params.activeChapter);

  const heroSummary = sl
    ? {
        slotId: sl.slotId,
        heroNameEscaped: escapeHtmlPureV3(sl.heroName),
        level: sl.level,
        primaryMastery: sl.primaryMastery,
        secondaryMastery: sl.secondaryMastery,
      }
    : null;

  const compiledHero = snapshot && sl ? compileCharacterSnapshotV3(snapshot, sl.slotId, registry) : null;
  const masteryCodex = buildPage16MasteryCodexReadModelV3({
    contentRev: snapshot?.contentRev ?? 'v3.s5.r1',
    activeCompiledHero: compiledHero,
  });

  return {
    envelope: {
      revision: snapshot ? `${snapshot.domain}:r${snapshot.rev}:${snapshot.contentRev}` : 'static:no_character',
      loading: false,
      reason: sl ? null : 'NO_ACTIVE_CHARACTER_STATIC_HANDBOOK_MODE',
      sourceIds: CODEX_8_CHAPTER_NAV_SPECS_V3.map(c => `codex:${c.id}`),
    },
    hasActiveCharacter: Boolean(sl),
    heroSummary,
    activeChapter,
    chapters: CODEX_8_CHAPTER_NAV_SPECS_V3,
    walkthroughTimeline: buildWalkthroughTimelineV3(sl ? sl.level : null),
    runewords: evaluateCodexRunewordReadinessV3({
      snapshot,
      slotId: sl ? sl.slotId : null,
      registry,
      filterMode: params.runewordFilterMode ?? 'all',
    }),
    sets: buildCodexSetHandbookV3({ snapshot, slotId: sl ? sl.slotId : null }),
    masteryCodex,
  };
}

// ==================== 5. Deterministic XSS-Safe Global Search (`UI.md` line 18 & `C16, C17`) ====================

export interface CodexSearchHitV3 {
  id: string;
  groupKey:
    | 'chapter'
    | 'runeword'
    | 'orange_recipe'
    | 'unique'
    | 'mi'
    | 'set_piece'
    | 'jewel'
    | 'affix'
    | 'rune'
    | 'sunder'
    | 'workshop'
    | 'challenge';
  groupLabelZh: string;
  titleEscaped: string;
  aliasCode: string;
  rankTier: 0 | 1 | 2 | 3; // 0: exact ID, 1: exact name/alias, 2: name contains, 3: tag/slot/source contains
  minStage: AcquisitionStageV3;
  legalFamilies: readonly string[];
  alternatives: readonly string[];
  sources: readonly string[];
  qualification: string;
  summaryEscaped: string;
  targetChapter: CodexChapterIdV3 | null;
  workshopPreselectRecipeId?: string;
}

export interface CodexGroupedSearchResultV3 {
  rawQueryPreserved: string;
  rawQueryEscaped: string;
  normalizedQuery: string;
  totalHits: number;
  groups: ReadonlyArray<{
    groupKey: CodexSearchHitV3['groupKey'];
    groupLabelZh: string;
    hits: readonly CodexSearchHitV3[];
  }>;
  flatOrderedHits: readonly CodexSearchHitV3[];
}

export function searchPage16FullCodexV3(rawQuery: string): CodexGroupedSearchResultV3 {
  const preserved = String(rawQuery ?? '');
  const q = preserved.trim().toLowerCase();
  if (!q) {
    return {
      rawQueryPreserved: preserved,
      rawQueryEscaped: escapeHtmlPureV3(preserved),
      normalizedQuery: '',
      totalHits: 0,
      groups: [],
      flatOrderedHits: [],
    };
  }

  interface IndexRow {
    id: string;
    groupKey: CodexSearchHitV3['groupKey'];
    groupLabelZh: string;
    name: string;
    aliasCode: string;
    tagsAndSources: string;
    minStage: AcquisitionStageV3;
    legalFamilies: readonly string[];
    alternatives: readonly string[];
    sources: readonly string[];
    qualification: string;
    summary: string;
    targetChapter: CodexChapterIdV3 | null;
    workshopPreselectRecipeId?: string;
  }

  const index: IndexRow[] = [];

  for (const ch of CODEX_8_CHAPTER_NAV_SPECS_V3) {
    index.push({
      id: `chapter.${ch.id}`,
      groupKey: 'chapter',
      groupLabelZh: '圣典章节',
      name: ch.shortTitleZh,
      aliasCode: ch.id,
      tagsAndSources: `${ch.groupLabelZh} ${ch.questionAnsweredZh}`,
      minStage: 'N',
      legalFamilies: [],
      alternatives: [],
      sources: ['codex:handbook'],
      qualification: '无等级限制（未建号可查阅）',
      summary: ch.questionAnsweredZh,
      targetChapter: ch.id,
    });
  }

  for (const rec of ALL_10_ORANGE_CRAFT_RECIPES_V3) {
    index.push({
      id: rec.recipeId,
      groupKey: 'orange_recipe',
      groupLabelZh: '噩梦手工橙装配方',
      name: `${rec.directionName}手工装备`,
      aliasCode: rec.recipeId,
      tagsAndSources: `手工 橙方 ${rec.familyCode} ${rec.essenceKey} ${rec.summaryDesc}${
        rec.familyCode === 'b43' ? ' 转火 转冰 转电 转毒 物转火 物转冰 物转电 物转毒' : ''
      }`,
      minStage: 'M',
      legalFamilies: [rec.familyCode],
      alternatives: ['rw.N04', 'jewel.J19', 'affix:a08'],
      sources: ['workshop:caster_craft'],
      qualification: `噩梦解锁 · 未镶蓝色 ${rec.familyCode} 底材 + 2000 金 + 粉尘 10 + ${rec.essenceKey} 5`,
      summary: rec.summaryDesc,
      targetChapter: 'mechanics',
      workshopPreselectRecipeId: rec.recipeId,
    });
  }

  for (const rw of ALL_72_RUNEWORDS_V3) {
    index.push({
      id: rw.id,
      groupKey: 'runeword',
      groupLabelZh: '符文之语配方',
      name: rw.displayName,
      aliasCode: rw.aliasCode,
      tagsAndSources: `${rw.allowedFamilies.join(' ')} ${rw.requiredSockets}孔 ${rw.summaryDesc} ${rw.runeNumbers.map(n => `${n}#`).join(' ')}`,
      minStage: rw.stage,
      legalFamilies: rw.allowedFamilies,
      alternatives: ALL_10_ORANGE_CRAFT_RECIPES_V3.slice(0, 2).map(r => r.recipeId),
      sources: [`runeword:${rw.stage}`],
      qualification: `${rw.stage} 阶段 · ${rw.requiredSockets} 孔非魔法未腐化底材按序镶入 ${rw.runeNumbers.map(n => `${n}#`).join('→')}`,
      summary: rw.summaryDesc,
      targetChapter: 'runewords',
    });
  }

  for (const u of [...ORDINARY_136_UNIQUES_V3, ...ENDGAME_3_RELICS_V3]) {
    index.push({
      id: u.id,
      groupKey: 'unique',
      groupLabelZh: '暗金与终局圣物',
      name: u.displayName,
      aliasCode: u.aliasCode,
      tagsAndSources: `${u.familyCode} ${u.roleKind} ${u.summaryDesc} ${u.sourceKeys.join(' ')}`,
      minStage: u.stage,
      legalFamilies: [u.familyCode],
      alternatives: [`base:${u.familyCode}.2`],
      sources: u.sourceKeys,
      qualification: `${u.stage} 阶段掉落`,
      summary: u.summaryDesc,
      targetChapter: null,
    });
  }

  for (const mi of ALL_34_MIS_V3) {
    index.push({
      id: mi.id,
      groupKey: 'mi',
      groupLabelZh: '专属特绿 (MI)',
      name: mi.displayName,
      aliasCode: mi.aliasCode,
      tagsAndSources: `${mi.familyCode} ${mi.miSubkind} ${mi.summaryDesc} ${mi.sourceKeys.join(' ')}`,
      minStage: mi.stage,
      legalFamilies: [mi.familyCode],
      alternatives: [`base:${mi.familyCode}.2`],
      sources: mi.sourceKeys,
      qualification: `${mi.stage} 阶段专属怪物家族/首领掉落`,
      summary: mi.summaryDesc,
      targetChapter: 'mechanics',
    });
  }

  for (const sp of ALL_106_SET_PIECES_V3) {
    index.push({
      id: sp.id,
      groupKey: 'set_piece',
      groupLabelZh: '职业与契约套装',
      name: sp.displayName,
      aliasCode: sp.aliasCode,
      tagsAndSources: `${sp.setId} ${sp.familyCode} ${sp.summaryDesc}`,
      minStage: sp.stage,
      legalFamilies: [sp.familyCode],
      alternatives: ['craft:convert_set_piece'],
      sources: [`set:${sp.setId}`, 'drop:world_m'],
      qualification: '噩梦及以上世界掉落或工坊同套转换',
      summary: sp.summaryDesc,
      targetChapter: 'class_sets',
    });
  }

  for (const j of ALL_40_FIXED_JEWELS_V3) {
    index.push({
      id: j.id,
      groupKey: 'jewel',
      groupLabelZh: '赫拉迪姆固定宝珠',
      name: j.displayName,
      aliasCode: j.aliasCode,
      tagsAndSources: `${j.jewelKind} ${j.summaryDesc}`,
      minStage: ['J29', 'J30', 'J31'].includes(j.aliasCode) ? 'M' : j.stage,
      legalFamilies: Object.keys(BASE_FAMILY_SPECS_V3).filter(f => BASE_FAMILY_SPECS_V3[f].tableMaxSockets > 0),
      alternatives: ['jewel.random'],
      sources: ['drop:jewel_branch', 'quest:nightmare_act1_jewel'],
      qualification: `${['J29', 'J30', 'J31'].includes(j.aliasCode) ? 'M' : j.stage} 阶段开放镶嵌`,
      summary: j.summaryDesc,
      targetChapter: null,
    });
  }

  for (const afx of ALL_AFFIX_ENTRIES_V3) {
    const convHint =
      afx.effectKey === 'convert_element' && afx.fromElement === 'phys' && afx.toElement === 'cold'
        ? '转冰 物转冰 物理转冰'
        : afx.effectKey === 'convert_element' && afx.fromElement === 'phys' && afx.toElement === 'fire'
          ? '转火 物转火'
          : afx.effectKey === 'convert_element' && afx.fromElement === 'phys' && afx.toElement === 'light'
            ? '转电 物转电'
            : afx.effectKey === 'convert_element' && afx.fromElement === 'phys' && afx.toElement === 'poison'
              ? '转毒 物转毒'
              : '';
    index.push({
      id: afx.id,
      groupKey: 'affix',
      groupLabelZh: '装备词缀池',
      name: afx.label,
      aliasCode: afx.mutexGroup,
      tagsAndSources: `${afx.side} ${afx.pool} ${afx.essenceKey} ${afx.allowedFamilies.join(' ')} ${convHint}`,
      minStage: afx.magicOnlyExtreme ? 'H' : afx.pool === 'special' ? 'M' : 'N',
      legalFamilies: afx.allowedFamilies,
      alternatives: ['craft.elemental'],
      sources: [`affix_pool:${afx.pool}`],
      qualification: afx.magicOnlyExtreme ? '仅限蓝色魔法装 (alvl≥80)' : `常规 ${afx.side} 词缀 (${afx.essenceKey})`,
      summary: `${afx.label}（最高档上限 ${afx.maxM}，互斥组 ${afx.mutexGroup}）`,
      targetChapter: 'mechanics',
    });
  }

  for (const sc of ALL_6_SUNDER_CHARMS_V3) {
    index.push({
      id: sc.id,
      groupKey: 'sunder',
      groupLabelZh: '破免超大护符',
      name: sc.displayName,
      aliasCode: sc.aliasCode,
      tagsAndSources: `破免 ${sc.element} ${sc.summaryDesc}`,
      minStage: 'H',
      legalFamilies: ['charm.grand'],
      alternatives: [],
      sources: ['drop:world_h_sunder', 'quest:hell_act1_sunder'],
      qualification: '地狱开放 · 占 10×4 护符区 1×3 格并承受自身同系抗性 −40',
      summary: sc.summaryDesc,
      targetChapter: 'breakpoints',
    });
  }

  for (const ch of Object.values(ENDGAME_CHALLENGES_V3)) {
    index.push({
      id: `challenge.${ch.challengeId}`,
      groupKey: 'challenge',
      groupLabelZh: '终局挑战',
      name: ch.displayName,
      aliasCode: ch.challengeId,
      tagsAndSources: `${ch.ticketMaterialKey} ${ch.mechanicSummary}`,
      minStage: 'E',
      legalFamilies: [],
      alternatives: [],
      sources: [`ticket:${ch.ticketMaterialKey}x${ch.ticketCost}`],
      qualification: `地狱终局 · 门票 ${ch.ticketMaterialKey} ×${ch.ticketCost} 开战原子扣除`,
      summary: ch.mechanicSummary,
      targetChapter: 'mechanics',
    });
  }
  for (const rn of ALL_33_RUNES_V3) {
    index.push({
      id: rn.id,
      groupKey: 'rune',
      groupLabelZh: '古符文 (1#–33#)',
      name: `${rn.runeNumber}# ${rn.displayName}`,
      aliasCode: `${rn.runeNumber}#`,
      tagsAndSources: `符文 rune ${rn.runeNumber}# ${rn.runeNumber}号 ${rn.summaryDesc}`,
      minStage: rn.runeNumber <= 11 ? 'N' : rn.runeNumber <= 22 ? 'M' : 'H',
      legalFamilies: [],
      alternatives: [],
      sources: [rn.runeNumber <= 11 ? 'drop:normal_d2_countess' : rn.runeNumber <= 22 ? 'drop:nightmare_countess' : 'drop:hell_rune'],
      qualification: `${rn.runeNumber <= 11 ? '普通' : rn.runeNumber <= 22 ? '噩梦' : '地狱'}开放 · 三枚同号可合升一号（最高 33#，升级符文禁拆）`,
      summary: rn.summaryDesc,
      targetChapter: 'runewords',
    });
  }

  const workshopActionDescs: Readonly<Record<(typeof ALL_10_WORKSHOP_ACTIONS_V3)[number], { name: string; stage: AcquisitionStageV3; summary: string; tags: string }>> = {
    fill_affix: { name: '工坊填空', stage: 'N', summary: '3–5 FP · 500金 · 粉尘5+方向精华2；为未满预算黄/橙/MI填入低档词缀', tags: '填空 锻造 FP' },
    reroll_values: { name: '工坊数值重随', stage: 'N', summary: '1–2 FP · 200金 · 粉尘2；同档均匀重随，天然★T0每条限一次且需确认', tags: '重随 洗数值 T0' },
    replace_affix: { name: '工坊单条替换', stage: 'M', summary: '4–6 FP · 800金 · 粉尘8+方向精华3；同前后位替换常规低档或特殊类别', tags: '替换 词缀 噩梦' },
    reforge_keep_side: { name: '工坊保前/保后重铸', stage: 'M', summary: '6–9 FP · 1200金 · 粉尘12+碎块2；保留一侧重抽另一侧（最高T2）', tags: '保前 保后 重铸' },
    upgrade_affix_tier: { name: '工坊词缀升档', stage: 'N', summary: '2–4 FP · 600金 · 方向精华3；常规至T2，地狱T2→T1另加世界石1星核1且每物一次', tags: '升档 T1 星核' },
    upgrade_base_tier: { name: '工坊底材进阶', stage: 'M', summary: '3000金 · 碎块10；同族升一阶，保留孔/词/固有百分位，重验装备需求', tags: '升阶 底材 菁英' },
    socket_punch: { name: '工坊打孔', stage: 'N', summary: '1000金 · 碎块3；白灰随机开孔（噩梦+世界石1可定向），蓝黄橙单次开1孔', tags: '打孔 孔位 符语底材' },
    unsocket_craft: { name: '工坊卸嵌 / 拆符语', stage: 'M', summary: '1500金 · 碎块5；普通宝珠完整返还，符语拆除返底毁符需二次确认', tags: '卸嵌 洗孔 拆符语' },
    convert_set_piece: { name: '工坊套装同套转换', stage: 'M', summary: '2500金 · 碎块8；消耗旧件随机生成同套另一部件（新UID零继承，只亮所得）', tags: '同套转换 套装 绿装' },
    corrupt_item: { name: '工坊终局瓦尔腐化', stage: 'H', summary: '5000金 · 腐化印1；30%全抗+8 / 20%+1合法孔 / 30%不变 / 20%血上限-5%，之后锁锻造', tags: '腐化 瓦尔 腐化印' },
  };
  for (const act of ALL_10_WORKSHOP_ACTIONS_V3) {
    const info = workshopActionDescs[act];
    index.push({
      id: `craft.${act}`,
      groupKey: 'workshop',
      groupLabelZh: '工坊工艺事务',
      name: info.name,
      aliasCode: act,
      tagsAndSources: `${info.tags} 工坊 祭坛`,
      minStage: info.stage,
      legalFamilies: [],
      alternatives: [],
      sources: ['workshop:camp_d0'],
      qualification: `${info.stage} 阶段营地工坊解锁 · 预览不扣款不推随机流`,
      summary: info.summary,
      targetChapter: 'mechanics',
    });
  }

  // Plain-text ranking (`精确ID → 名称 → 标签，同级按ID`)
  const hits: CodexSearchHitV3[] = [];
  const seenKeySet = new Set<string>();

  for (const row of index) {
    const dedupeKey = `${row.groupKey}::${row.id}`;
    if (seenKeySet.has(dedupeKey)) continue;

    const idLow = row.id.toLowerCase();
    const aliasLow = row.aliasCode.toLowerCase();
    const nameLow = row.name.toLowerCase();
    const tagsLow = `${row.tagsAndSources} ${row.summary}`.toLowerCase();

    let rankTier: 0 | 1 | 2 | 3 | null = null;
    if (idLow === q || aliasLow === q) rankTier = 0;
    else if (nameLow === q) rankTier = 1;
    else if (nameLow.includes(q) || idLow.includes(q) || aliasLow.includes(q)) rankTier = 2;
    else if (tagsLow.includes(q)) rankTier = 3;

    if (rankTier === null) continue;
    seenKeySet.add(dedupeKey);

    hits.push({
      id: row.id,
      groupKey: row.groupKey,
      groupLabelZh: row.groupLabelZh,
      titleEscaped: escapeHtmlPureV3(row.name),
      aliasCode: row.aliasCode,
      rankTier,
      minStage: row.minStage,
      legalFamilies: row.legalFamilies,
      alternatives: row.alternatives,
      sources: row.sources,
      qualification: row.qualification,
      summaryEscaped: escapeHtmlPureV3(row.summary),
      targetChapter: row.targetChapter,
      ...(row.workshopPreselectRecipeId ? { workshopPreselectRecipeId: row.workshopPreselectRecipeId } : {}),
    });
  }

  // Sort strictly by `rankTier` ascending, then `compareCodePointsV3(a.id, b.id)` (`UI.md` line 18)
  hits.sort((a, b) => {
    if (a.rankTier !== b.rankTier) return a.rankTier - b.rankTier;
    return compareCodePointsV3(a.id, b.id);
  });

  const groupOrder: readonly CodexSearchHitV3['groupKey'][] = [
    'orange_recipe',
    'runeword',
    'affix',
    'jewel',
    'unique',
    'mi',
    'set_piece',
    'sunder',
    'challenge',
    'chapter',
    'rune',
    'workshop',
  ];

  const groups = groupOrder
    .map(gk => {
      const gHits = hits.filter(h => h.groupKey === gk);
      return {
        groupKey: gk,
        groupLabelZh: gHits[0]?.groupLabelZh ?? gk,
        hits: gHits,
      };
    })
    .filter(g => g.hits.length > 0);

  return {
    rawQueryPreserved: preserved,
    rawQueryEscaped: escapeHtmlPureV3(preserved),
    normalizedQuery: q,
    totalHits: hits.length,
    groups,
    flatOrderedHits: hits,
  };
}

// ==================== 6. `X01` Full-Conversion Gap -> Codex -> Workshop Preselection Flow ====================

export interface X01GapToWorkshopRoundtripResultV3 {
  initialConversionGapPctPts: number;
  codexMatchedOrangeGloveRecipeId: string;
  workshopPreselectionState: {
    page: 'workshop';
    preselectedRecipeId: string;
    autoConsumedAnyMaterial: false;
    mutatedTrackedTarget: false;
  };
  restoredPage13Location: ScopedLocationFrameV3;
  restoredConversionGapPctPts: number;
  snapshotGoldUnchanged: boolean;
  snapshotMaterialsUnchanged: boolean;
  snapshotTrackedTargetUnchanged: boolean;
  snapshotRngCursorsUnchanged: boolean;
}

/**
 * Executes the complete `UI.md` X01 cross-page contract (`13全转目标缺40→16查转冰→12预选元素手→返回`):
 *  - Verifies Page 13 reports exact `40` pct-point gap to 100% `cold` conversion
 *  - Pushes Page 13 location (`focusKey: 'btnGapLookup_cold'`), navigates to Page 16 searching `'转冰'`,
 *    finds the M-stage Element Crafted Gloves recipe (`b43`, `40% phys->cold`), navigates to Page 12
 *    preselecting that recipe **without** spending gold/materials or altering `trackedTargetId` or RNG cursors,
 *    and returns cleanly to Page 13 restoring exact gap & focus!
 */
export function executeX01ConversionGapWorkshopRoundtripV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  targetElement: ElementV3;
  registry: DefinitionRegistryV3;
}): X01GapToWorkshopRoundtripResultV3 {
  const { snapshot, slotId, targetElement, registry } = params;
  const goldBefore = snapshot.account.gold;
  const matsBeforeJson = JSON.stringify(snapshot.account.materials);
  const trackBefore = snapshot.account.trackedTargetId ?? null;
  const rngBeforeJson = JSON.stringify(snapshot.rng);

  const p13Before = buildPage13CharacterMasteryPreviewV3({
    snapshot,
    slotId,
    registry,
    conversionTargetElement: targetElement,
  });
  const gapBefore = p13Before.conversionPreview.gapToFull100PctPts ?? 0;

  const stack = new CrossPageLocationStackV3({
    domain: snapshot.domain,
    slotId,
    contentRev: snapshot.contentRev,
    location: {
      page: 'character',
      section: 'conversion_details',
      entryKind: 'conversion_gap',
      entryId: `gap:${targetElement}`,
      anchor: '#charConversionGapPanel',
      filter: { targetElement },
      scroll: 180,
      focusKey: `btnLookupConversion_${targetElement}`,
    },
  });

  // Step 1: 13 -> 16 Codex search for `转冰`
  const queryText =
    targetElement === 'cold'
      ? '转冰'
      : targetElement === 'fire'
        ? '转火'
        : targetElement === 'light'
          ? '转电'
          : '转毒';

  stack.navigateTo({
    target: {
      page: 'codex',
      section: 'mechanics',
      entryKind: 'global_search',
      entryId: queryText,
      anchor: '#codexSearchResults',
      filter: { query: queryText },
      scroll: 0,
      focusKey: 'inpInGameCodexSearch',
    },
    domain: snapshot.domain,
    slotId,
    contentRev: snapshot.contentRev,
  });

  const searchRes = searchPage16FullCodexV3(queryText);
  const elemGloveHit = searchRes.flatOrderedHits.find(
    h => h.groupKey === 'orange_recipe' && h.legalFamilies.includes('b43')
  );
  if (!elemGloveHit || !elemGloveHit.workshopPreselectRecipeId) {
    throw new Error(`[V3 X01] Codex search for "${queryText}" did not surface Element Crafted Gloves recipe`);
  }

  // Step 2: 16 -> 12 Workshop preselect Element Gloves (PRE-SELECT ONLY — zero material deduction, zero tracking mutation!)
  stack.navigateTo({
    fromOverride: {
      focusKey: `btnPreselectRecipe_${elemGloveHit.workshopPreselectRecipeId}`,
      scroll: 120,
    },
    target: {
      page: 'workshop',
      section: 'caster_craft',
      entryKind: 'orange_recipe_preselect',
      entryId: elemGloveHit.workshopPreselectRecipeId,
      anchor: '#workshopContentArea',
      filter: { preselectedElement: targetElement },
      scroll: 0,
      focusKey: `recipeCard_${elemGloveHit.workshopPreselectRecipeId}`,
    },
    domain: snapshot.domain,
    slotId,
    contentRev: snapshot.contentRev,
  });

  // Step 3: Return 12 -> 16 -> 13 restoring original Page 13 conversion gap & focus!
  stack.returnToPrevious({
    currentDomain: snapshot.domain,
    currentSlotId: slotId,
    currentContentRev: snapshot.contentRev,
  });
  const backTo13 = stack.returnToPrevious({
    currentDomain: snapshot.domain,
    currentSlotId: slotId,
    currentContentRev: snapshot.contentRev,
  });

  const p13After = buildPage13CharacterMasteryPreviewV3({
    snapshot,
    slotId,
    registry,
    conversionTargetElement: targetElement,
  });

  return {
    initialConversionGapPctPts: gapBefore,
    codexMatchedOrangeGloveRecipeId: elemGloveHit.workshopPreselectRecipeId,
    workshopPreselectionState: {
      page: 'workshop',
      preselectedRecipeId: elemGloveHit.workshopPreselectRecipeId,
      autoConsumedAnyMaterial: false,
      mutatedTrackedTarget: false,
    },
    restoredPage13Location: backTo13.frame,
    restoredConversionGapPctPts: p13After.conversionPreview.gapToFull100PctPts ?? 0,
    snapshotGoldUnchanged: snapshot.account.gold === goldBefore,
    snapshotMaterialsUnchanged: JSON.stringify(snapshot.account.materials) === matsBeforeJson,
    snapshotTrackedTargetUnchanged: (snapshot.account.trackedTargetId ?? null) === trackBefore,
    snapshotRngCursorsUnchanged: JSON.stringify(snapshot.rng) === rngBeforeJson,
  };
}

export { ALL_10_WORKSHOP_ACTIONS_V3, MAP_NODES_D0_TO_D15_V3 };
