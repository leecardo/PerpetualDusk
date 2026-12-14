/**
 * Layer 1 Pure Zero-DOM Inventory & Shared Stash Refactor Engine (`src/core-sim/items/inventoryRefactorEngine.ts`)
 * Implements `docs/11_INVENTORY_REFACTOR.md` §3 (Unified Classification & Base Semantics),
 * §4.1–4.2 (Legal Equip Target Resolution & Runeword Craft Readiness), and
 * §6 (P0 Batch Management Safety Contract: Preview, Whole-Container Dedupe Intersection, Re-Validation & Single-Commit).
 *
 * Architectural Invariant: ZERO `window.` or `document.` references and ZERO imports from `render-stage` or `ui-shell`.
 */
import { Game } from '../state';
import {
  BASES,
  RUNES,
  RUNE_MAP,
  RUNEWORDS,
  SET_FAMILIES,
  CLAW_BASE_IDS,
  WARRIOR_DUAL_WIELD_BASE_IDS,
  HAND_XBOW_BASE_IDS,
  formatStatLine,
  matchesRunewordBase,
  isOffhandDualWieldEligible,
} from '../data';
import {
  getItemAllowedClasses,
  checkCanEquipToTarget,
  getMercTargetSlotForHeroGear,
} from '../formulas/statsAndPierce';
import {
  getUsedSocketCount,
  calcRuneReqLevelForHost,
  getItemSlotCategoryMeta,
  analyzeDuplicateRelics,
  sortInventoryContainer,
  type DuplicateRelicMeta,
} from './itemFactory';
import { Stage6Runtime } from './craftingAndCube';
import { ChronicleRuntime } from '../combat/chronicleKernel';

export type InvContainerId = 'bag' | 'stash';
export type InvRightPaneId = 'bag' | 'stash' | 'charms' | 'materials';
export type InvLeftActorId = 'hero' | 'merc';
export type InvMaterialSubTabId = 'runes' | 'jewels' | 'currencies';

export type InvSlotFilterId = 'all' | 'weapon' | 'offhand' | 'armor' | 'jewelry';
export type InvQualityFilterId =
  | 'all'
  | 'unique'
  | 'set'
  | 'runeword'
  | 'crafted'
  | 'rare'
  | 'magic'
  | 'normal_superior';
export type InvDropdownQualityOrPurpose =
  | InvQualityFilterId
  | 'purpose:runeword_base'
  | 'purpose:pending_socket_base';
export type InvAffixFilterMode = 'highlight' | 'strict';
export type InvLockFilterState = 'any' | 'locked' | 'unlocked';

export interface InvHuntConditions {
  // 使用对象
  heroUsable: boolean;
  mercUsable: boolean;
  mercExclusive: boolean;
  // 状态
  isNew: boolean;
  unidentified: boolean;
  lockState: InvLockFilterState;
  duplicateRelic: boolean;
  inLockbox: boolean; // 仅背包生效
  isFused: boolean;
  // 特性
  ethereal: boolean;
  superior: boolean;
  hasLp: boolean;
  runewordBase: boolean;
  pendingSocketBase: boolean;
  craftableRunewordNow: boolean;
  // 孔数 (0..6 总孔数，多选并集)
  sockets: number[];
  // 核心词缀 (多选交集；highlight 仅高亮 vs strict 仅显命中)
  affixIds: string[];
  affixMode: InvAffixFilterMode;
}

export interface ContainerFilterState {
  slot: InvSlotFilterId;
  quality: InvQualityFilterId;
  searchQuery: string;
  hunt: InvHuntConditions;
}

export interface AffixHuntDef {
  id: string;
  label: string;
  shortLabel: string;
  stats?: string[];
  badge?: (m: any) => string;
  special?: (it: any) => boolean;
  specialBadge?: (it: any) => string;
}

export const AFFIX_HUNT_DEFS: AffixHuntDef[] = [
  { id: 'fcr', label: '⚡施法FCR', shortLabel: 'FCR', stats: ['faster_cast_rate'], badge: m => `⚡+${m.value}%FCR` },
  { id: 'ias', label: '⚔攻速IAS', shortLabel: 'IAS', stats: ['increased_attack_speed'], badge: m => `⚔+${m.value}%IAS` },
  {
    id: 'skills',
    label: '👑技能等级',
    shortLabel: '+技能',
    stats: ['all_skills', 'sorceress_skills', 'teleport_oskill', 'battle_orders_oskill'],
    badge: m => (m.stat === 'teleport_oskill' ? `👑+${m.value}传送` : `👑+${m.value}技能`),
  },
  { id: 'cb', label: '🔨压碎CB', shortLabel: '压碎CB', stats: ['crushing_blow_pct'], badge: m => `🔨+${m.value}%CB` },
  {
    id: 'crit_ow',
    label: '🩸暴击/撕裂',
    shortLabel: '暴击/撕裂',
    stats: ['crit_deadly_pct', 'open_wounds_chance_pct'],
    badge: m => (m.stat === 'crit_deadly_pct' ? `🩸+${m.value}%暴击` : `🩸+${m.value}%撕裂`),
  },
  {
    id: 'res',
    label: '🛡全抗/单抗',
    shortLabel: '抗性',
    stats: ['all_resistances', 'lightning_resist', 'fire_resist', 'cold_resist', 'poison_resist', 'max_light_res_cap_bonus'],
    badge: m => (m.stat === 'all_resistances' ? `🛡+${m.value}%全抗` : `🛡+${m.value}%抗`),
  },
  {
    id: 'pierce_aura',
    label: '🌩破抗/光环',
    shortLabel: '破抗/光环',
    stats: ['enemy_light_res_pierce', 'conviction_aura_lvl', 'fanaticism_aura_lvl', 'meditation_aura_lvl', 'cleansing_lr_proc'],
    badge: m => (m.stat === 'enemy_light_res_pierce' ? `🌩-${Math.abs(m.value)}%敌抗` : `🌩光环Lv.${m.value || 15}`),
  },
  { id: 'mf', label: '🍀寻宝MF', shortLabel: 'MF', stats: ['magic_find'], badge: m => `🍀+${m.value}%MF` },
  {
    id: 'ctc_ks',
    label: '⚡特效/基石',
    shortLabel: '特效/基石',
    special: it =>
      (it.modifiers || []).some(
        (m: any) =>
          String(m?.stat || '').startsWith('proc_') ||
          String(m?.stat || '').startsWith('ks_') ||
          ['holy_shock_aura_lvl', 'redemption_aura_lvl', 'sanctuary_aura_lvl', 'prayer_cleanse_aura', 'chilling_armor_proc'].includes(m?.stat)
      ),
    specialBadge: () => '⚡圣物机制',
  },
  {
    id: 'life_dr',
    label: '❤生命/物免',
    shortLabel: '生命/物免',
    stats: ['max_life', 'damage_reduced_pct', 'life_leech_pct'],
    badge: m => (m.stat === 'damage_reduced_pct' ? `🛡${m.value}%物免` : m.stat === 'life_leech_pct' ? `🩸${m.value}%吸血` : `❤+${m.value}生命`),
  },
];

export function createDefaultHuntConditions(): InvHuntConditions {
  return {
    heroUsable: false,
    mercUsable: false,
    mercExclusive: false,
    isNew: false,
    unidentified: false,
    lockState: 'any',
    duplicateRelic: false,
    inLockbox: false,
    isFused: false,
    ethereal: false,
    superior: false,
    hasLp: false,
    runewordBase: false,
    pendingSocketBase: false,
    craftableRunewordNow: false,
    sockets: [],
    affixIds: [],
    affixMode: 'highlight',
  };
}

export function createDefaultContainerFilterState(): ContainerFilterState {
  return {
    slot: 'all',
    quality: 'all',
    searchQuery: '',
    hunt: createDefaultHuntConditions(),
  };
}

export function cloneContainerFilterState(st?: Partial<ContainerFilterState> | null): ContainerFilterState {
  const def = createDefaultContainerFilterState();
  if (!st) return def;
  const h = st.hunt || ({} as Partial<InvHuntConditions>);
  return {
    slot: (['all', 'weapon', 'offhand', 'armor', 'jewelry'].includes(st.slot as string) ? st.slot : 'all') as InvSlotFilterId,
    quality: (
      ['all', 'unique', 'set', 'runeword', 'crafted', 'rare', 'magic', 'normal_superior'].includes(st.quality as string)
        ? st.quality
        : 'all'
    ) as InvQualityFilterId,
    searchQuery: typeof st.searchQuery === 'string' ? st.searchQuery : '',
    hunt: {
      heroUsable: Boolean(h.heroUsable),
      mercUsable: Boolean(h.mercUsable),
      mercExclusive: Boolean(h.mercExclusive),
      isNew: Boolean(h.isNew),
      unidentified: Boolean(h.unidentified),
      lockState: h.lockState === 'locked' || h.lockState === 'unlocked' ? h.lockState : 'any',
      duplicateRelic: Boolean(h.duplicateRelic),
      inLockbox: Boolean(h.inLockbox),
      isFused: Boolean(h.isFused),
      ethereal: Boolean(h.ethereal),
      superior: Boolean(h.superior),
      hasLp: Boolean(h.hasLp),
      runewordBase: Boolean(h.runewordBase),
      pendingSocketBase: Boolean(h.pendingSocketBase),
      craftableRunewordNow: Boolean(h.craftableRunewordNow),
      sockets: Array.isArray(h.sockets)
        ? Array.from(new Set(h.sockets.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))).sort((a, b) => a - b)
        : [],
      affixIds: Array.isArray(h.affixIds)
        ? Array.from(new Set(h.affixIds.filter(id => AFFIX_HUNT_DEFS.some(d => d.id === id))))
        : [],
      affixMode: h.affixMode === 'strict' ? 'strict' : 'highlight',
    },
  };
}

/**
 * §3.1 品质与快捷用途同下拉双向同步（不修改装备原始 quality）
 */
export function getQualityOrPurposeDropdownValue(st: ContainerFilterState): InvDropdownQualityOrPurpose {
  if (st.quality === 'all') {
    if (st.hunt.runewordBase && !st.hunt.pendingSocketBase) return 'purpose:runeword_base';
    if (st.hunt.pendingSocketBase && !st.hunt.runewordBase) return 'purpose:pending_socket_base';
  }
  return st.quality || 'all';
}

export function applyQualityOrPurposeDropdownValue(st: ContainerFilterState, rawVal: string): ContainerFilterState {
  const next = cloneContainerFilterState(st);
  if (rawVal === 'purpose:runeword_base') {
    next.quality = 'all';
    next.hunt.runewordBase = true;
    next.hunt.pendingSocketBase = false;
    return next;
  }
  if (rawVal === 'purpose:pending_socket_base') {
    next.quality = 'all';
    next.hunt.pendingSocketBase = true;
    next.hunt.runewordBase = false;
    return next;
  }
  const validQualities: InvQualityFilterId[] = [
    'all',
    'unique',
    'set',
    'runeword',
    'crafted',
    'rare',
    'magic',
    'normal_superior',
  ];
  const chosen = validQualities.includes(rawVal as InvQualityFilterId) ? (rawVal as InvQualityFilterId) : 'all';
  const wasQuickPurpose = getQualityOrPurposeDropdownValue(st).startsWith('purpose:');
  next.quality = chosen;
  // 从快捷用途切回「全部」或选择冲突品质（如暗金/套装）时自动清除底材用途限制，满足 §1.3「查看暗金只需打开品质菜单并选中暗金」
  if (wasQuickPurpose || (chosen !== 'all' && chosen !== 'normal_superior')) {
    next.hunt.runewordBase = false;
    next.hunt.pendingSocketBase = false;
  }
  return next;
}

// ============================================================================
// §3.2 底材判定表 & §4.2 符语可立即制作判定
// ============================================================================

export function hasItemSockets(item: any): boolean {
  return Boolean(item && (Number(item.sockets) || 0) > 0);
}

export function isCompletedRunewordItem(item: any): boolean {
  return Boolean(item && item.activeRunewordId);
}

export function isBlankBaseItem(item: any): boolean {
  if (!item) return false;
  if (item.activeRunewordId) return false;
  if (item.quality !== 'normal' && item.quality !== 'superior') return false;
  return getUsedSocketCount(item) === 0;
}

export function isPendingSocketBaseItem(item: any): boolean {
  if (!isBlankBaseItem(item)) return false;
  if (item.corrupted) return false;
  if ((Number(item.sockets) || 0) !== 0) return false;
  const base = BASES[item.baseId];
  return Boolean(base && (Number(base.maxSoc) || 0) > 0);
}

export function getMatchingRunewordsForBlankBase(item: any): any[] {
  if (!isBlankBaseItem(item)) return [];
  if (item.corrupted) return [];
  const soc = Number(item.sockets) || 0;
  if (soc <= 0) return [];
  const base = BASES[item.baseId];
  if (!base) return [];
  return RUNEWORDS.filter((rw: any) => Array.isArray(rw.seq) && rw.seq.length === soc && matchesRunewordBase(rw, base));
}

export function isRunewordBaseItem(item: any): boolean {
  return getMatchingRunewordsForBlankBase(item).length > 0;
}

export function hasLegendaryPotentialItem(item: any): boolean {
  return Boolean(item && (Number(item.legendaryPotential) || 0) > 0);
}

export interface RunewordRecipeReadiness {
  rw: any;
  isBaseValid: boolean;
  runeRequirements: Array<{ runeId: string; runeName: string; order: number; need: number; owned: number; ok: boolean }>;
  missingRunes: Array<{ runeId: string; runeName: string; need: number; owned: number }>;
  allRunesOwned: boolean;
  maxReqLvl: number;
  blockingRuneName: string | null;
  equippedLevelOk: boolean;
  canCraftNow: boolean;
  failReason: string;
}

export function evaluateRunewordRecipeReadiness(
  item: any,
  rw: any,
  loc: 'bag' | 'stash' | 'equipped' = 'bag'
): RunewordRecipeReadiness {
  const emptyRes: RunewordRecipeReadiness = {
    rw,
    isBaseValid: false,
    runeRequirements: [],
    missingRunes: [],
    allRunesOwned: false,
    maxReqLvl: 1,
    blockingRuneName: null,
    equippedLevelOk: true,
    canCraftNow: false,
    failReason: '底材或配方无效',
  };
  if (!item || !rw || !Array.isArray(rw.seq)) return emptyRes;
  const base = BASES[item.baseId];
  const isBaseValid = Boolean(
    base &&
      isBlankBaseItem(item) &&
      !item.corrupted &&
      item.identified !== false &&
      (Number(item.sockets) || 0) === rw.seq.length &&
      matchesRunewordBase(rw, base)
  );

  const needMap = new Map<string, number>();
  for (const rid of rw.seq) {
    needMap.set(rid, (needMap.get(rid) || 0) + 1);
  }
  const runeInventory = (Game.drawer && Game.drawer.runes) || {};
  const runeRequirements: RunewordRecipeReadiness['runeRequirements'] = [];
  const missingRunes: RunewordRecipeReadiness['missingRunes'] = [];
  for (const [rid, need] of needMap.entries()) {
    const rDef = RUNE_MAP[rid];
    const owned = Number(runeInventory[rid]) || 0;
    const ok = owned >= need;
    const runeName = rDef ? rDef.name : rid;
    runeRequirements.push({
      runeId: rid,
      runeName,
      order: rDef?.order || 0,
      need,
      owned,
      ok,
    });
    if (!ok) {
      missingRunes.push({ runeId: rid, runeName, need, owned });
    }
  }
  const allRunesOwned = missingRunes.length === 0;

  let maxReqLvl = Number(base?.reqLvl) || 1;
  let blockingRune: any = null;
  for (const rid of rw.seq) {
    const rObj = RUNE_MAP[rid];
    const rLvl = calcRuneReqLevelForHost(item, rObj);
    if (rLvl > maxReqLvl) {
      maxReqLvl = rLvl;
      blockingRune = rObj;
    }
  }

  let equippedLevelOk = true;
  if (loc === 'equipped') {
    const sl =
      typeof ChronicleRuntime !== 'undefined' &&
      (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
        ? ChronicleRuntime.getActiveSlot()
        : null;
    const heroLvl = sl ? sl.level || 85 : 85;
    if (maxReqLvl > heroLvl) {
      equippedLevelOk = false;
    }
  }

  let failReason = '';
  if (!isBaseValid) {
    failReason = item.corrupted
      ? '已腐化装备结构已封锁，无法制作符文之语'
      : '底材需为未镶嵌的普通/超强空白底材且孔数与类型精确匹配';
  } else if (!allRunesOwned) {
    const m0 = missingRunes[0];
    failReason = `缺少符文【${m0.runeName}】（需 ${m0.need} 枚，当前 ${m0.owned} 枚）`;
  } else if (!equippedLevelOk) {
    failReason = `穿戴中底材制作后需 Lv.${maxReqLvl}，请先升级或卸下后再制作`;
  }

  return {
    rw,
    isBaseValid,
    runeRequirements,
    missingRunes,
    allRunesOwned,
    maxReqLvl,
    blockingRuneName: blockingRune ? blockingRune.name : null,
    equippedLevelOk,
    canCraftNow: isBaseValid && allRunesOwned && equippedLevelOk,
    failReason,
  };
}

export function getImmediatelyCraftableRunewords(
  item: any,
  loc: 'bag' | 'stash' | 'equipped' = 'bag'
): RunewordRecipeReadiness[] {
  const matching = getMatchingRunewordsForBlankBase(item);
  if (matching.length === 0) return [];
  const out: RunewordRecipeReadiness[] = [];
  for (const rw of matching) {
    const ev = evaluateRunewordRecipeReadiness(item, rw, loc);
    if (ev.canCraftNow) out.push(ev);
  }
  return out;
}

export function isCraftableRunewordNowItem(item: any, loc: 'bag' | 'stash' | 'equipped' = 'bag'): boolean {
  return getImmediatelyCraftableRunewords(item, loc).length > 0;
}

// ============================================================================
// §4.1 穿戴资格与戒指 / 双持合法槽位解析
// ============================================================================

export interface LegalEquipSlotOption {
  slot: string;
  slotLabel: string;
  actor: 'hero' | 'merc';
  canEquip: boolean;
  failReason: string;
  replacedItem: any | null;
  replacedLabel: string;
}

export function resolveHeroEquipCandidates(item: any): LegalEquipSlotOption[] {
  if (!item || !item.identified) return [];
  const base = BASES[item.baseId];
  if (!base || !base.slot || String(base.slot).startsWith('merc_')) return [];

  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const activePri = sl ? sl.primaryMastery || 'storm_sorcery' : 'storm_sorcery';

  const makeOpt = (targetSlot: string, slotLabel: string): LegalEquipSlotOption => {
    const chk = checkCanEquipToTarget(item, targetSlot);
    const cur = Game.equipped ? Game.equipped[targetSlot] || null : null;
    return {
      slot: targetSlot,
      slotLabel,
      actor: 'hero',
      canEquip: Boolean(chk.ok),
      failReason: chk.ok ? '' : chk.reason,
      replacedItem: cur,
      replacedLabel: cur ? cur.displayName : '空置',
    };
  };

  if (base.slot === 'ring') {
    return [makeOpt('ring', '左戒 ①'), makeOpt('ring_2', '右戒 ②')];
  }

  if (base.slot === 'weapon') {
    const opts: LegalEquipSlotOption[] = [makeOpt('weapon', '主手武器')];
    if (isOffhandDualWieldEligible(item.baseId, activePri)) {
      const dwLabel = CLAW_BASE_IDS.includes(item.baseId)
        ? '副手双爪'
        : HAND_XBOW_BASE_IDS.includes(item.baseId)
          ? '副手双弩'
          : WARRIOR_DUAL_WIELD_BASE_IDS.includes(item.baseId)
            ? '副手双持'
            : '副手武器';
      opts.push(makeOpt('shield', dwLabel));
    }
    return opts;
  }

  const slotTitleMap: Record<string, string> = {
    shield: '副手护具',
    helm: '头盔 / 头环',
    armor: '胸甲',
    amulet: '项链',
    belt_eq: '腰带',
    gloves: '手套',
    boots: '战靴',
  };
  return [makeOpt(base.slot, slotTitleMap[base.slot] || base.slot)];
}

export function resolveLegalHeroEquipOptions(item: any): {
  allCandidates: LegalEquipSlotOption[];
  legalOptions: LegalEquipSlotOption[];
  isMultiPositionType: boolean;
  requiresSlotPicker: boolean;
  primaryFailReason: string;
} {
  const base = item ? BASES[item.baseId] : null;
  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const activePri = sl ? sl.primaryMastery || 'storm_sorcery' : 'storm_sorcery';
  const isMultiPositionType = Boolean(
    base && (base.slot === 'ring' || (base.slot === 'weapon' && isOffhandDualWieldEligible(item.baseId, activePri)))
  );
  const allCandidates = resolveHeroEquipCandidates(item);
  const legalOptions = allCandidates.filter(o => o.canEquip);
  return {
    allCandidates,
    legalOptions,
    isMultiPositionType,
    requiresSlotPicker: isMultiPositionType && legalOptions.length >= 2,
    primaryFailReason: allCandidates[0]?.failReason || '未满足穿戴条件',
  };
}

export function resolveMercEquipOption(item: any): LegalEquipSlotOption | null {
  if (!item || !item.identified) return null;
  const mSlot = getMercTargetSlotForHeroGear(item);
  if (!mSlot) return null;
  const chk = checkCanEquipToTarget(item, mSlot);
  const cur = Game.equipped ? Game.equipped[mSlot] || null : null;
  const slotCn = mSlot === 'merc_weapon' ? '随从武器' : mSlot === 'merc_helm' ? '随从头盔' : '随从胸甲';
  return {
    slot: mSlot,
    slotLabel: slotCn,
    actor: 'merc',
    canEquip: Boolean(chk.ok),
    failReason: chk.ok ? '' : chk.reason,
    replacedItem: cur,
    replacedLabel: cur ? cur.displayName : '空置',
  };
}

export function isItemUsableByCurrentHero(item: any): boolean {
  if (!item || !item.identified) return false;
  return resolveHeroEquipCandidates(item).some(o => o.canEquip);
}

export function isItemUsableByCurrentMerc(item: any): boolean {
  const opt = resolveMercEquipOption(item);
  return Boolean(opt && opt.canEquip);
}

export function isItemMercExclusive(item: any): boolean {
  if (!item) return false;
  const slot = BASES[item.baseId]?.slot || '';
  return String(slot).startsWith('merc_');
}

// ============================================================================
// §3.1 & §7 统一派生筛选管线
// ============================================================================

export function mapItemToUnifiedSlotGroup(item: any): InvSlotFilterId | 'other' {
  const meta = getItemSlotCategoryMeta(item);
  if (meta.groupKey === 'weapon_main') return 'weapon';
  if (meta.groupKey === 'offhand') return 'offhand';
  if (meta.groupKey === 'armor_core') return 'armor';
  if (meta.groupKey === 'jewelry') return 'jewelry';
  return 'other';
}

export function matchesUnifiedSlotFilter(item: any, slotFilter: InvSlotFilterId): boolean {
  if (!slotFilter || slotFilter === 'all') return true;
  return mapItemToUnifiedSlotGroup(item) === slotFilter;
}

export function matchesUnifiedQualityFilter(item: any, qualityFilter: InvQualityFilterId): boolean {
  if (!qualityFilter || qualityFilter === 'all') return true;
  if (!item) return false;
  const isRw = Boolean(item.activeRunewordId);
  // §3.1 成品符语优先单列，不重复计入原底材品质
  if (qualityFilter === 'runeword') return isRw;
  if (isRw) return false;
  if (qualityFilter === 'unique') return item.quality === 'unique';
  if (qualityFilter === 'set') return item.quality === 'set';
  if (qualityFilter === 'crafted') return item.quality === 'crafted';
  if (qualityFilter === 'rare') return item.quality === 'rare';
  if (qualityFilter === 'magic') return item.quality === 'magic';
  if (qualityFilter === 'normal_superior') return item.quality === 'normal' || item.quality === 'superior';
  return true;
}

export function evaluateAffixHuntOnItem(
  item: any,
  activeAffixIds: string[]
): { matched: boolean; badges: string[] } {
  if (!Array.isArray(activeAffixIds) || activeAffixIds.length === 0) {
    return { matched: false, badges: [] };
  }
  if (!item || !item.identified) {
    return { matched: false, badges: [] };
  }
  const badges: string[] = [];
  for (const aid of activeAffixIds) {
    const def = AFFIX_HUNT_DEFS.find(d => d.id === aid);
    if (!def) continue;
    if (def.special) {
      if (!def.special(item)) return { matched: false, badges: [] };
      if (def.specialBadge) badges.push(def.specialBadge(item));
    } else if (def.stats) {
      const hitMods = (item.modifiers || []).filter((m: any) => def.stats!.includes(m.stat));
      if (hitMods.length === 0) return { matched: false, badges: [] };
      if (def.badge) badges.push(def.badge(hitMods[0]));
    }
  }
  return { matched: true, badges };
}

export function matchesItemSearchKeyword(item: any, rawQuery: string): boolean {
  const kw = (rawQuery || '').trim().toLowerCase();
  if (!kw) return true;
  if (!item) return false;
  const bObj = BASES[item.baseId] || { name: '' };
  const famObj = item.quality === 'set' && item.setId && SET_FAMILIES[item.setId] ? SET_FAMILIES[item.setId].name : '';
  const qualityWords = item.activeRunewordId
    ? '符文之语 符语 runeword'
    : item.quality === 'unique'
      ? '暗金 unique'
      : item.quality === 'set'
        ? '绿装 套装 set'
        : item.quality === 'rare'
          ? '亮金 黄装 rare'
          : item.quality === 'crafted'
            ? '手工 橙装 crafted'
            : item.quality === 'magic'
              ? '魔法 蓝装 magic'
              : item.quality === 'superior'
                ? '超强 白板 底材 superior'
                : '普通 白板 底材 normal';
  // 支持常见英文缩写检索 (FCR / IAS / CB / OW / MF / FHR / FRW / ED / DR)
  const statAbbrevTokens: string[] = [];
  if (item.identified && Array.isArray(item.modifiers)) {
    for (const m of item.modifiers) {
      const st = m?.stat || '';
      if (st === 'faster_cast_rate') statAbbrevTokens.push('fcr 施法');
      else if (st === 'increased_attack_speed') statAbbrevTokens.push('ias 攻速');
      else if (st === 'crushing_blow_pct') statAbbrevTokens.push('cb 压碎');
      else if (st === 'open_wounds_chance_pct') statAbbrevTokens.push('ow 撕裂');
      else if (st === 'magic_find') statAbbrevTokens.push('mf 寻宝');
      else if (st === 'faster_hit_recovery') statAbbrevTokens.push('fhr 打击恢复');
      else if (st === 'faster_run_walk') statAbbrevTokens.push('frw 高跑');
      else if (st === 'enhanced_damage_pct') statAbbrevTokens.push('ed 增强伤害');
      else if (st === 'damage_reduced_pct') statAbbrevTokens.push('dr 物免');
      else if (st === 'all_resistances') statAbbrevTokens.push('res 全抗');
    }
  }
  const hay = [
    item.identified ? item.displayName : `未鉴定的 ${bObj.name} 未鉴定`,
    bObj.name,
    famObj,
    (item.sockets || 0) > 0 ? `${item.sockets}孔 ${item.sockets}s` : '0孔 无孔',
    item.ethereal ? '无形 eth' : '',
    hasLegendaryPotentialItem(item) ? `${item.legendaryPotential}lp lp 潜能` : '',
    item.isLegendaryFused ? '已融合 传奇' : '',
    item.corrupted ? '已腐化 瓦尔' : '',
    qualityWords,
    ...statAbbrevTokens,
    ...(item.identified ? (item.modifiers || []).map((m: any) => formatStatLine(m.stat, m.value, item)) : []),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(kw);
}

export interface ActiveFilterTag {
  key: string;
  label: string;
  isHighlightOnly?: boolean;
}

export function countActiveHuntConditions(st: ContainerFilterState, containerId: InvContainerId): number {
  const h = st.hunt;
  let cnt = 0;
  if (h.heroUsable) cnt++;
  if (h.mercUsable) cnt++;
  if (h.mercExclusive) cnt++;
  if (h.isNew) cnt++;
  if (h.unidentified) cnt++;
  if (h.lockState !== 'any') cnt++;
  if (h.duplicateRelic) cnt++;
  if (containerId === 'bag' && h.inLockbox) cnt++;
  if (h.isFused) cnt++;
  if (h.ethereal) cnt++;
  if (h.superior) cnt++;
  if (h.hasLp) cnt++;
  if (h.runewordBase) cnt++;
  if (h.pendingSocketBase) cnt++;
  if (h.craftableRunewordNow) cnt++;
  if (h.sockets.length > 0) cnt++;
  if (h.affixIds.length > 0) cnt += h.affixIds.length;
  return cnt;
}

export function listActiveFilterTags(st: ContainerFilterState, containerId: InvContainerId): ActiveFilterTag[] {
  const tags: ActiveFilterTag[] = [];
  const slotMap: Record<string, string> = {
    weapon: '部位:武器',
    offhand: '部位:副手',
    armor: '部位:防具',
    jewelry: '部位:首饰',
  };
  if (st.slot !== 'all' && slotMap[st.slot]) {
    tags.push({ key: 'slot', label: slotMap[st.slot] });
  }
  const qMap: Record<string, string> = {
    unique: '品质:暗金',
    set: '品质:套装',
    runeword: '品质:符文之语',
    crafted: '品质:手工',
    rare: '品质:亮金',
    magic: '品质:魔法',
    normal_superior: '品质:普通/超强',
  };
  if (st.quality !== 'all' && qMap[st.quality]) {
    tags.push({ key: 'quality', label: qMap[st.quality] });
  }
  const kw = (st.searchQuery || '').trim();
  if (kw) {
    tags.push({ key: 'search', label: `搜索:“${kw}”` });
  }
  const h = st.hunt;
  if (h.heroUsable) tags.push({ key: 'hunt:heroUsable', label: '主角可用' });
  if (h.mercUsable) tags.push({ key: 'hunt:mercUsable', label: '当前随从可用' });
  if (h.mercExclusive) tags.push({ key: 'hunt:mercExclusive', label: '随从专属' });
  if (h.isNew) tags.push({ key: 'hunt:isNew', label: '新获得' });
  if (h.unidentified) tags.push({ key: 'hunt:unidentified', label: '未鉴定' });
  if (h.lockState === 'locked') tags.push({ key: 'hunt:lockState', label: '已锁定' });
  if (h.lockState === 'unlocked') tags.push({ key: 'hunt:lockState', label: '未锁定' });
  if (h.duplicateRelic) tags.push({ key: 'hunt:duplicateRelic', label: '重复收藏' });
  if (containerId === 'bag' && h.inLockbox) tags.push({ key: 'hunt:inLockbox', label: '保险匣' });
  if (h.isFused) tags.push({ key: 'hunt:isFused', label: '已融合' });
  if (h.ethereal) tags.push({ key: 'hunt:ethereal', label: '无形' });
  if (h.superior) tags.push({ key: 'hunt:superior', label: '超强' });
  if (h.hasLp) tags.push({ key: 'hunt:hasLp', label: 'LP潜能' });
  if (h.runewordBase) tags.push({ key: 'hunt:runewordBase', label: '符语底材' });
  if (h.pendingSocketBase) tags.push({ key: 'hunt:pendingSocketBase', label: '待打孔底材' });
  if (h.craftableRunewordNow) tags.push({ key: 'hunt:craftableRunewordNow', label: '可制作符语' });
  if (h.sockets.length > 0) {
    tags.push({ key: 'hunt:sockets', label: `孔数:${h.sockets.join('/')}孔` });
  }
  for (const aid of h.affixIds) {
    const def = AFFIX_HUNT_DEFS.find(d => d.id === aid);
    if (def) {
      tags.push({
        key: `affix:${aid}`,
        label: `${h.affixMode === 'strict' ? '词缀' : '高亮'}:${def.shortLabel}`,
        isHighlightOnly: h.affixMode === 'highlight',
      });
    }
  }
  return tags;
}

export function removeActiveFilterTag(st: ContainerFilterState, tagKey: string): ContainerFilterState {
  const next = cloneContainerFilterState(st);
  if (tagKey === 'slot') next.slot = 'all';
  else if (tagKey === 'quality') next.quality = 'all';
  else if (tagKey === 'search') next.searchQuery = '';
  else if (tagKey === 'hunt:heroUsable') next.hunt.heroUsable = false;
  else if (tagKey === 'hunt:mercUsable') next.hunt.mercUsable = false;
  else if (tagKey === 'hunt:mercExclusive') next.hunt.mercExclusive = false;
  else if (tagKey === 'hunt:isNew') next.hunt.isNew = false;
  else if (tagKey === 'hunt:unidentified') next.hunt.unidentified = false;
  else if (tagKey === 'hunt:lockState') next.hunt.lockState = 'any';
  else if (tagKey === 'hunt:duplicateRelic') next.hunt.duplicateRelic = false;
  else if (tagKey === 'hunt:inLockbox') next.hunt.inLockbox = false;
  else if (tagKey === 'hunt:isFused') next.hunt.isFused = false;
  else if (tagKey === 'hunt:ethereal') next.hunt.ethereal = false;
  else if (tagKey === 'hunt:superior') next.hunt.superior = false;
  else if (tagKey === 'hunt:hasLp') next.hunt.hasLp = false;
  else if (tagKey === 'hunt:runewordBase') next.hunt.runewordBase = false;
  else if (tagKey === 'hunt:pendingSocketBase') next.hunt.pendingSocketBase = false;
  else if (tagKey === 'hunt:craftableRunewordNow') next.hunt.craftableRunewordNow = false;
  else if (tagKey === 'hunt:sockets') next.hunt.sockets = [];
  else if (tagKey.startsWith('affix:')) {
    const aid = tagKey.slice('affix:'.length);
    next.hunt.affixIds = next.hunt.affixIds.filter(x => x !== aid);
  }
  return next;
}

export function hasMembershipChangingFilters(st: ContainerFilterState, containerId: InvContainerId): boolean {
  if (st.slot !== 'all' || st.quality !== 'all' || (st.searchQuery || '').trim() !== '') return true;
  const h = st.hunt;
  if (
    h.heroUsable ||
    h.mercUsable ||
    h.mercExclusive ||
    h.isNew ||
    h.unidentified ||
    h.lockState !== 'any' ||
    h.duplicateRelic ||
    (containerId === 'bag' && h.inLockbox) ||
    h.isFused ||
    h.ethereal ||
    h.superior ||
    h.hasLp ||
    h.runewordBase ||
    h.pendingSocketBase ||
    h.craftableRunewordNow ||
    h.sockets.length > 0
  ) {
    return true;
  }
  if (h.affixIds.length > 0 && h.affixMode === 'strict') return true;
  return false;
}

export interface EvaluatedContainerPipeline {
  containerId: InvContainerId;
  rawCount: number;
  displayList: any[];
  displayUids: string[];
  dupRelicMap: Map<string, DuplicateRelicMeta>;
  slotCounts: Record<InvSlotFilterId, number>;
  affixEvalMap: Map<string, { matched: boolean; badges: string[] }>;
  affixHitCount: number;
  mercHighlightUids: Set<string>;
  mercHighlightCount: number;
  activeTags: ActiveFilterTag[];
  huntBadgeCount: number;
  hasAnyCondition: boolean;
  hasMembershipFilter: boolean;
}

export function evaluateContainerPipeline(
  container: any[],
  containerId: InvContainerId,
  rawFilterState?: Partial<ContainerFilterState> | null,
  options: { mercAutoHighlight?: boolean } = {}
): EvaluatedContainerPipeline {
  const st = cloneContainerFilterState(rawFilterState);
  const rawList = Array.isArray(container) ? container.filter(Boolean) : [];
  // §6.3 & §7: 始终先基于完整当前容器计算同款暗金/套装优劣
  const dupRelicMap = analyzeDuplicateRelics(rawList);
  const h = st.hunt;

  const affixTempMap = new Map<string, { matched: boolean; badges: string[] }>();
  const getAffixEval = (it: any) => {
    let ev = affixTempMap.get(it.uid);
    if (!ev) {
      ev = evaluateAffixHuntOnItem(it, h.affixIds);
      affixTempMap.set(it.uid, ev);
    }
    return ev;
  };

  const matchesNonSlot = (it: any): boolean => {
    if (!matchesUnifiedQualityFilter(it, st.quality)) return false;
    if (h.heroUsable && !isItemUsableByCurrentHero(it)) return false;
    if (h.mercUsable && !isItemUsableByCurrentMerc(it)) return false;
    if (h.mercExclusive && !isItemMercExclusive(it)) return false;
    if (h.isNew && !it._isNewLoot) return false;
    if (h.unidentified && it.identified) return false;
    if (h.lockState === 'locked' && !it.locked) return false;
    if (h.lockState === 'unlocked' && it.locked) return false;
    if (h.duplicateRelic && !dupRelicMap.has(it.uid)) return false;
    if (containerId === 'bag' && h.inLockbox && !it._inLockbox) return false;
    if (h.isFused && !it.isLegendaryFused) return false;
    if (h.ethereal && !it.ethereal) return false;
    if (h.superior && (Boolean(it.activeRunewordId) || it.quality !== 'superior')) return false;
    if (h.hasLp && !hasLegendaryPotentialItem(it)) return false;
    // §7 昂贵的配方匹配仅在启用对应条件时执行
    if (h.runewordBase && !isRunewordBaseItem(it)) return false;
    if (h.pendingSocketBase && !isPendingSocketBaseItem(it)) return false;
    if (h.craftableRunewordNow && !isCraftableRunewordNowItem(it, containerId)) return false;
    if (h.sockets.length > 0 && !h.sockets.includes(Number(it.sockets) || 0)) return false;
    if (!matchesItemSearchKeyword(it, st.searchQuery)) return false;
    if (h.affixIds.length > 0 && h.affixMode === 'strict') {
      if (!getAffixEval(it).matched) return false;
    }
    return true;
  };

  const nonSlotMatched = rawList.filter(matchesNonSlot);
  const slotCounts: Record<InvSlotFilterId, number> = {
    all: nonSlotMatched.length,
    weapon: 0,
    offhand: 0,
    armor: 0,
    jewelry: 0,
  };
  for (const it of nonSlotMatched) {
    const grp = mapItemToUnifiedSlotGroup(it);
    if (grp !== 'other') {
      slotCounts[grp] += 1;
    }
  }

  const displayList = st.slot === 'all' ? nonSlotMatched : nonSlotMatched.filter(it => matchesUnifiedSlotFilter(it, st.slot));
  const affixEvalMap = new Map<string, { matched: boolean; badges: string[] }>();
  let affixHitCount = 0;
  const mercHighlightUids = new Set<string>();
  for (const it of displayList) {
    const ev = getAffixEval(it);
    affixEvalMap.set(it.uid, ev);
    if (ev.matched) affixHitCount += 1;
    if (options.mercAutoHighlight && isItemUsableByCurrentMerc(it)) {
      mercHighlightUids.add(it.uid);
    }
  }

  const activeTags = listActiveFilterTags(st, containerId);
  return {
    containerId,
    rawCount: rawList.length,
    displayList,
    displayUids: displayList.map(it => it.uid),
    dupRelicMap,
    slotCounts,
    affixEvalMap,
    affixHitCount,
    mercHighlightUids,
    mercHighlightCount: mercHighlightUids.size,
    activeTags,
    huntBadgeCount: countActiveHuntConditions(st, containerId),
    hasAnyCondition: activeTags.length > 0,
    hasMembershipFilter: hasMembershipChangingFilters(st, containerId),
  };
}

// ============================================================================
// §6 批量管理安全契约（P0 发布门槛）：只读预览、范围约束、复核指纹与单次原子提交
// ============================================================================

export type BatchOperationKind =
  | 'bulk_salvage_transition'
  | 'dedupe_inferior_relics'
  | 'lock_valuables'
  | 'multiselect_lock'
  | 'multiselect_unlock'
  | 'multiselect_transfer'
  | 'multiselect_salvage';

export interface BatchPreviewItemSummary {
  uid: string;
  displayName: string;
  quality: string;
  ilvl: number;
  badges: string[];
  reason?: string;
}

export interface BatchYieldEstimate {
  gold: number;
  dust: number;
  shard: number;
  ember: number;
}

export interface BatchOperationPreview {
  previewId: string;
  committed: boolean;
  kind: BatchOperationKind;
  title: string;
  slotId: string;
  realmKey: string;
  realmLabel: string;
  containerId: InvContainerId;
  containerLabel: string;
  multiSelectMode: boolean;
  scopeDescription: string;
  filterTagsSummary: string;
  candidateUids: string[];
  hasAffixHighlightWarning: boolean;
  hasMercHighlightWarning: boolean;
  unhighlightedInScopeCount: number;
  processItems: BatchPreviewItemSummary[];
  autoLockBestItems: BatchPreviewItemSummary[];
  outOfScopeBestKeptCount: number;
  skippedItems: BatchPreviewItemSummary[];
  estimatedYield: BatchYieldEstimate;
  transferTargetContainer: InvContainerId | null;
  capacityOk: boolean;
  accessOk: boolean;
  blockerReason: string;
  canSubmit: boolean;
  fingerprint: string;
}

let _batchPreviewSeq = 0;

export function getActiveRealmContextInfo(): {
  slotId: string;
  realmKey: string;
  realmLabel: string;
} {
  const sl =
    typeof ChronicleRuntime !== 'undefined' &&
    (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
      ? ChronicleRuntime.getActiveSlot()
      : null;
  const slotId = sl ? String(sl.slotId || '') : String(ChronicleRuntime?.activeSlotId || '');
  const realm = sl ? String(sl.realm || 'softcore') : 'softcore';
  const season = sl ? String(sl.seasonId || 'standard') : 'standard';
  const isHc = realm === 'hardcore';
  const isPioneer = season.startsWith('pioneer') || sl?.startMode === 'lv1_pioneer';
  const realmLabel = `${isHc ? '专家HC' : '软核SC'} · ${isPioneer ? '纯净开荒域' : '标准共享域'}`;
  return {
    slotId,
    realmKey: `${realm}:${season}`,
    realmLabel,
  };
}

export function isValuableRelicItem(it: any): boolean {
  if (!it) return false;
  return Boolean(
    it.quality === 'unique' ||
      it.quality === 'set' ||
      it.quality === 'crafted' ||
      it.activeRunewordId ||
      hasLegendaryPotentialItem(it) ||
      it.isLegendaryFused
  );
}

export function isProtectedValuableNormalBase(it: any): boolean {
  if (!it || it.activeRunewordId) return false;
  if (it.quality !== 'normal' && it.quality !== 'superior') return false;
  return (Number(it.sockets) || 0) >= 2 || Boolean(it.ethereal) || it.quality === 'superior';
}

export function calcTransitionSalvageReward(it: any): BatchYieldEstimate {
  const isRare = it?.quality === 'rare';
  return {
    gold: (isRare ? 480 : 240) + (Number(it?.ilvl) || 20) * 24,
    dust: isRare ? 3 : 4,
    shard: isRare ? 3 : 1,
    ember: 0,
  };
}

export function calcDedupeRelicSalvageReward(it: any): BatchYieldEstimate {
  const lp = Number(it?.legendaryPotential) || 0;
  const isUnique = it?.quality === 'unique';
  return {
    gold: 1800 + (Number(it?.ilvl) || 60) * 45,
    dust: (isUnique ? 8 : 6) + lp * 3,
    shard: (isUnique ? 5 : 4) + lp * 2,
    ember: isUnique && lp >= 2 ? 1 : 0,
  };
}

export function calcMultiSelectSalvageReward(it: any): BatchYieldEstimate {
  const isHigh = Boolean(
    it?.quality === 'unique' || it?.quality === 'set' || it?.quality === 'crafted' || it?.activeRunewordId || it?.isLegendaryFused
  );
  if (isHigh) {
    return calcDedupeRelicSalvageReward(it);
  }
  return calcTransitionSalvageReward(it);
}

function summarizePreviewItem(it: any, dupMeta?: DuplicateRelicMeta, reason?: string): BatchPreviewItemSummary {
  const base = BASES[it?.baseId] || { name: it?.baseId || '未知底材' };
  const badges: string[] = [];
  if (it?.locked) badges.push('🔒已锁');
  if (it?._inLockbox) badges.push('★保险匣');
  if (it?.activeRunewordId) badges.push('符语');
  if (it?.ethereal) badges.push('无形');
  if ((Number(it?.sockets) || 0) > 0) badges.push(`${getUsedSocketCount(it)}/${it.sockets}孔`);
  if (hasLegendaryPotentialItem(it)) badges.push(`★${it.legendaryPotential}LP`);
  if (it?.isLegendaryFused) badges.push('已融合');
  if (dupMeta) {
    badges.push(dupMeta.isBest ? `★最佳1/${dupMeta.total}` : `次级${dupMeta.rank}/${dupMeta.total}`);
  }
  return {
    uid: String(it?.uid || ''),
    displayName: it?.identified ? String(it.displayName || base.name) : `未鉴定的 ${base.name}`,
    quality: it?.activeRunewordId ? 'runeword' : String(it?.quality || 'normal'),
    ilvl: Number(it?.ilvl) || 1,
    badges,
    reason,
  };
}

export interface BuildBatchPreviewParams {
  kind: BatchOperationKind;
  containerId: InvContainerId;
  candidateUids: string[];
  multiSelectMode: boolean;
  filterState?: Partial<ContainerFilterState> | null;
  mercAutoHighlight?: boolean;
}

// 账本以 UID 为键；同一 UID 出现在多个位置时，不能安全删除或转移。
export function hasAmbiguousInventoryUids(uids: string[]): boolean {
  const pending = new Set(uids);
  if (pending.size !== uids.length || uids.some(uid => !uid)) return true;
  const seen = new Set<string>();
  for (const item of [...Game.bag, ...Game.stash, ...Object.values(Game.equipped)] as any[]) {
    if (!item || !pending.has(item.uid)) continue;
    if (seen.has(item.uid)) return true;
    seen.add(item.uid);
  }
  return seen.size !== pending.size;
}
export function buildBatchOperationPreview(params: BuildBatchPreviewParams): BatchOperationPreview {
  const { kind, containerId, multiSelectMode } = params;
  const st = cloneContainerFilterState(params.filterState);
  const realmInfo = getActiveRealmContextInfo();
  const fullContainer = containerId === 'bag' ? Game.bag : Game.stash;
  const containerLabel = containerId === 'bag' ? '随身背包' : '共享仓库';
  const itemByUid = new Map<string, any>();
  for (const it of fullContainer || []) {
    if (it && it.uid) itemByUid.set(it.uid, it);
  }

  const rawCandidates = Array.isArray(params.candidateUids) ? params.candidateUids : [];
  const hasInvalidOrDuplicateUid = hasAmbiguousInventoryUids(rawCandidates) || rawCandidates.some(id => !itemByUid.has(id));
  const visible = params.filterState && !hasInvalidOrDuplicateUid
    ? new Set(evaluateContainerPipeline(fullContainer, containerId, st).displayUids)
    : null;
  // §6.3 先基于完整当前容器计算同款优劣排名
  const wholeContainerDupMap = analyzeDuplicateRelics(fullContainer || []);

  const titleMap: Record<BatchOperationKind, string> = {
    bulk_salvage_transition: '快速分解未锁过渡装',
    dedupe_inferior_relics: '清理同款次级暗金/套装',
    lock_valuables: '锁定珍贵装备',
    multiselect_lock: '批量锁定已勾选装备',
    multiselect_unlock: '批量解锁已勾选装备',
    multiselect_transfer: containerId === 'bag' ? '批量存入共享仓库' : '批量取回随身背包',
    multiselect_salvage: '批量分解已勾选装备',
  };

  const activeTags = listActiveFilterTags(st, containerId);
  const filterTagsSummary = activeTags.length > 0 ? activeTags.map(t => t.label).join(' · ') : '全部（无筛选过滤）';
  const scopeDescription = multiSelectMode
    ? `${containerLabel}中显式勾选的 ${rawCandidates.length} 件装备`
    : `${containerLabel}当前筛选结果（共 ${rawCandidates.length} 件候选）`;

  // §6.1 仅高亮模式警示计算
  const hasAffixHighlightWarning = !multiSelectMode && st.hunt.affixIds.length > 0 && st.hunt.affixMode === 'highlight';
  const hasMercHighlightWarning = Boolean(!multiSelectMode && params.mercAutoHighlight && !st.hunt.mercUsable);
  let unhighlightedInScopeCount = 0;
  if (hasAffixHighlightWarning || hasMercHighlightWarning) {
    for (const uid of rawCandidates) {
      const it = itemByUid.get(uid);
      if (!it) continue;
      const affixOk = hasAffixHighlightWarning ? evaluateAffixHuntOnItem(it, st.hunt.affixIds).matched : true;
      const mercOk = hasMercHighlightWarning ? isItemUsableByCurrentMerc(it) : true;
      if (!affixOk || !mercOk) unhighlightedInScopeCount += 1;
    }
  }

  const processItems: BatchPreviewItemSummary[] = [];
  const autoLockBestItems: BatchPreviewItemSummary[] = [];
  const skippedItems: BatchPreviewItemSummary[] = [];
  const estimatedYield: BatchYieldEstimate = { gold: 0, dust: 0, shard: 0, ember: 0 };
  let outOfScopeBestKeptCount = 0;
  let blockerReason = '';
  let capacityOk = true;
  let accessOk = true;
  const transferTargetContainer: InvContainerId | null =
    kind === 'multiselect_transfer' ? (containerId === 'bag' ? 'stash' : 'bag') : null;

  if (multiSelectMode && rawCandidates.length === 0) {
    // §6.1 & §6.2 已开启多选但零勾选：禁用提交，绝不回退整仓！
    blockerReason = '当前处于多选模式且尚未勾选任何装备（不会回退处理整个容器）';
  } else if (hasInvalidOrDuplicateUid) {
    blockerReason = '候选装备 UID 缺失、重复或已不在当前容器中，请刷新后重试';
  } else if (visible && rawCandidates.some(uid => !visible.has(uid))) {
    blockerReason = '候选装备已不在当前筛选结果中，请重新选择';
  } else {
    const candidateSet = new Set(rawCandidates);

    if (kind === 'bulk_salvage_transition') {
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (it.locked) {
          skippedItems.push(summarizePreviewItem(it, dm, '已上锁保护'));
        } else if (containerId === 'bag' && it._inLockbox) {
          skippedItems.push(summarizePreviewItem(it, dm, '4格保险匣保护'));
        } else if (it.activeRunewordId) {
          skippedItems.push(summarizePreviewItem(it, dm, '成品符文之语保护'));
        } else if (it.quality === 'unique' || it.quality === 'set' || it.quality === 'crafted') {
          skippedItems.push(summarizePreviewItem(it, dm, '高阶暗金/套装/手工保护'));
        } else if (isProtectedValuableNormalBase(it)) {
          skippedItems.push(summarizePreviewItem(it, dm, '优质底材保护(≥2孔/无形/超强)'));
        } else {
          processItems.push(summarizePreviewItem(it, dm));
          const rw = calcTransitionSalvageReward(it);
          estimatedYield.gold += rw.gold;
          estimatedYield.dust += rw.dust;
          estimatedYield.shard += rw.shard;
        }
      }
      if (processItems.length === 0) {
        blockerReason = '当前筛选范围内没有可分解的未锁过渡黄/蓝/白装';
      }
    } else if (kind === 'dedupe_inferior_relics') {
      const seenOutOfScopeBestFamilies = new Set<string>();
      const bestUidByFamily = new Map<string, any>();
      for (const it of fullContainer || []) {
        const dm = it ? wholeContainerDupMap.get(it.uid) : undefined;
        if (dm && dm.isBest) bestUidByFamily.set(dm.familyKey, it);
      }

      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (!dm) {
          continue;
        }
        if (dm.isBest) {
          if (!it.locked) {
            // §6.3 自动锁最佳仅对本次作用域内、预览明确列出的最佳件执行
            autoLockBestItems.push(summarizePreviewItem(it, dm, '同款最佳自动加锁'));
          } else {
            skippedItems.push(summarizePreviewItem(it, dm, '同款最佳(已锁定保留)'));
          }
          continue;
        }
        // 次级重复件：检查该家族最佳件是否在本次候选范围内
        const bestItem = bestUidByFamily.get(dm.familyKey);
        if (bestItem && !candidateSet.has(bestItem.uid) && !seenOutOfScopeBestFamilies.has(dm.familyKey)) {
          seenOutOfScopeBestFamilies.add(dm.familyKey);
          outOfScopeBestKeptCount += 1;
        }
        if (dm.canAutoSalvage) {
          processItems.push(summarizePreviewItem(it, dm));
          const rw = calcDedupeRelicSalvageReward(it);
          estimatedYield.gold += rw.gold;
          estimatedYield.dust += rw.dust;
          estimatedYield.shard += rw.shard;
          estimatedYield.ember += rw.ember;
        } else {
          const skipReason = it.locked
            ? '已上锁保护'
            : it._inLockbox
              ? '保险匣保护'
              : it.isLegendaryFused
                ? '已传奇融合保护'
                : getUsedSocketCount(it) > 0
                  ? '已镶嵌符文/宝珠保护'
                  : '受保护跳过';
          skippedItems.push(summarizePreviewItem(it, dm, skipReason));
        }
      }
      if (processItems.length === 0 && autoLockBestItems.length === 0) {
        blockerReason = '当前范围内没有可清理的未锁同款次级暗金/套装';
      }
    } else if (kind === 'lock_valuables') {
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (!isValuableRelicItem(it)) {
          skippedItems.push(summarizePreviewItem(it, dm, '非珍贵品质'));
        } else if (it.locked) {
          skippedItems.push(summarizePreviewItem(it, dm, '已处于锁定状态'));
        } else {
          processItems.push(summarizePreviewItem(it, dm));
        }
      }
      if (processItems.length === 0) {
        blockerReason = '当前范围内所有暗金/套装/符语/手工/LP珍品均已上锁';
      }
    } else if (kind === 'multiselect_lock') {
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (it.locked) skippedItems.push(summarizePreviewItem(it, dm, '已锁定'));
        else processItems.push(summarizePreviewItem(it, dm));
      }
      if (processItems.length === 0) blockerReason = '所选装备均已处于锁定状态';
    } else if (kind === 'multiselect_unlock') {
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (!it.locked) skippedItems.push(summarizePreviewItem(it, dm, '未上锁'));
        else processItems.push(summarizePreviewItem(it, dm));
      }
      if (processItems.length === 0) blockerReason = '所选装备均处于未锁定状态';
    } else if (kind === 'multiselect_transfer') {
      const canAccess =
        typeof ChronicleRuntime === 'undefined' ||
        typeof ChronicleRuntime.canAccessSharedStashHere !== 'function' ||
        ChronicleRuntime.canAccessSharedStashHere();
      if (!canAccess) {
        accessOk = false;
        blockerReason = '深渊战斗节点中无法远程存取共享仓库，请先返回营地或推进至古路点';
      }
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        processItems.push(summarizePreviewItem(it, dm));
      }
      if (transferTargetContainer === 'bag') {
        const maxBagCap =
          typeof Stage6Runtime !== 'undefined' && typeof Stage6Runtime.getEffectiveBagCapacity === 'function'
            ? Stage6Runtime.getEffectiveBagCapacity()
            : 48;
        const freeBagSlots = Math.max(0, maxBagCap - (Game.bag?.length || 0));
        if (processItems.length > freeBagSlots) {
          capacityOk = false;
          blockerReason = `随身背包剩余空间不足（需 ${processItems.length} 格，当前仅余 ${freeBagSlots}/${maxBagCap} 格），已阻止部分转移`;
        }
      }
      if (!blockerReason && processItems.length === 0) {
        blockerReason = '未选择要转移的装备';
      }
    } else if (kind === 'multiselect_salvage') {
      for (const uid of rawCandidates) {
        const it = itemByUid.get(uid)!;
        const dm = wholeContainerDupMap.get(uid);
        if (it.locked) {
          skippedItems.push(summarizePreviewItem(it, dm, '已上锁保护'));
        } else if (containerId === 'bag' && it._inLockbox) {
          skippedItems.push(summarizePreviewItem(it, dm, '4格保险匣保护'));
        } else {
          processItems.push(summarizePreviewItem(it, dm));
          const rw = calcMultiSelectSalvageReward(it);
          estimatedYield.gold += rw.gold;
          estimatedYield.dust += rw.dust;
          estimatedYield.shard += rw.shard;
          estimatedYield.ember += rw.ember;
        }
      }
      if (processItems.length === 0) {
        blockerReason = '勾选的装备均受锁定或保险匣保护，无可分解项目';
      }
    }
  }

  const canSubmit =
    !blockerReason &&
    accessOk &&
    capacityOk &&
    (processItems.length > 0 || autoLockBestItems.length > 0);

  // §6.2 严格状态指纹：涵盖域、角色、容器、候选属性快照、整容器同款排名、处理集、附带锁集与收益
  const candidateStateSnap = rawCandidates.map(uid => {
    const it = itemByUid.get(uid);
    if (!it) return `${uid}:MISSING`;
    const dm = wholeContainerDupMap.get(uid);
    return [
      uid,
      it.locked ? 1 : 0,
      it._inLockbox ? 1 : 0,
      it.quality,
      it.activeRunewordId || '',
      it.sockets || 0,
      getUsedSocketCount(it),
      it.legendaryPotential || 0,
      it.isLegendaryFused ? 1 : 0,
      it.corrupted ? 1 : 0,
      dm ? `${dm.familyKey}:${dm.rank}/${dm.total}:${dm.isBest ? 1 : 0}:${dm.canAutoSalvage ? 1 : 0}` : '-',
    ].join('|');
  });

  const fingerprint = JSON.stringify({
    kind,
    slotId: realmInfo.slotId,
    realmKey: realmInfo.realmKey,
    containerId,
    multiSelectMode,
    candidateStateSnap,
    processUids: processItems.map(x => x.uid),
    autoLockUids: autoLockBestItems.map(x => x.uid),
    skippedUids: skippedItems.map(x => `${x.uid}:${x.reason || ''}`),
    estimatedYield,
    accessOk,
    capacityOk,
  });

  _batchPreviewSeq += 1;
  return {
    previewId: `bp_${_batchPreviewSeq}`,
    committed: false,
    kind,
    title: titleMap[kind],
    slotId: realmInfo.slotId,
    realmKey: realmInfo.realmKey,
    realmLabel: realmInfo.realmLabel,
    containerId,
    containerLabel,
    multiSelectMode,
    scopeDescription,
    filterTagsSummary,
    candidateUids: [...rawCandidates],
    hasAffixHighlightWarning,
    hasMercHighlightWarning,
    unhighlightedInScopeCount,
    processItems,
    autoLockBestItems,
    outOfScopeBestKeptCount,
    skippedItems,
    estimatedYield,
    transferTargetContainer,
    capacityOk,
    accessOk,
    blockerReason,
    canSubmit,
    fingerprint,
  };
}

export interface CommitBatchOperationResult {
  ok: boolean;
  abortCode?: 'already_committed' | 'not_submittable' | 'state_changed';
  abortMessage?: string;
  refreshedPreview?: BatchOperationPreview;
  processedCount: number;
  autoLockedCount: number;
  actualYield: BatchYieldEstimate;
}

export function commitBatchOperation(
  preview: BatchOperationPreview | null | undefined,
  liveFilterState?: Partial<ContainerFilterState> | null
): CommitBatchOperationResult {
  const zeroYield: BatchYieldEstimate = { gold: 0, dust: 0, shard: 0, ember: 0 };
  if (!preview) {
    return { ok: false, abortCode: 'not_submittable', abortMessage: '预览上下文不存在', processedCount: 0, autoLockedCount: 0, actualYield: zeroYield };
  }
  if (preview.committed) {
    return { ok: false, abortCode: 'already_committed', abortMessage: '该批次已执行，已拦截重复提交', processedCount: 0, autoLockedCount: 0, actualYield: zeroYield };
  }
  if (!preview.canSubmit) {
    return { ok: false, abortCode: 'not_submittable', abortMessage: preview.blockerReason || '无可提交项目', processedCount: 0, autoLockedCount: 0, actualYield: zeroYield };
  }

  // §6.2 步骤 4：提交前重新解析当前容器 UID、锁定、同款排名、共享域与目标容量
  const fresh = buildBatchOperationPreview({
    kind: preview.kind,
    containerId: preview.containerId,
    candidateUids: preview.candidateUids,
    multiSelectMode: preview.multiSelectMode,
    filterState: liveFilterState,
  });

  if (!fresh.canSubmit || fresh.fingerprint !== preview.fingerprint) {
    return {
      ok: false,
      abortCode: 'state_changed',
      abortMessage: '库存、锁定状态、同款排名、容量或共享域已发生变化，已中止本次提交并刷新预览',
      refreshedPreview: fresh,
      processedCount: 0,
      autoLockedCount: 0,
      actualYield: zeroYield,
    };
  }

  // 标记单次执行锁，彻底防止双击重入
  preview.committed = true;

  const isBag = preview.containerId === 'bag';
  const container = isBag ? Game.bag : Game.stash;
  const processSet = new Set(fresh.processItems.map(x => x.uid));
  const autoLockSet = new Set(fresh.autoLockBestItems.map(x => x.uid));
  let processedCount = 0;
  let autoLockedCount = 0;
  const actualYield: BatchYieldEstimate = { gold: 0, dust: 0, shard: 0, ember: 0 };

  if (
    preview.kind === 'bulk_salvage_transition' ||
    preview.kind === 'dedupe_inferior_relics' ||
    preview.kind === 'multiselect_salvage'
  ) {
    const kept: any[] = [];
    for (const it of container) {
      if (!it) continue;
      if (autoLockSet.has(it.uid) && !it.locked) {
        it.locked = true;
        autoLockedCount += 1;
      }
      if (processSet.has(it.uid)) {
        processedCount += 1;
        const rw =
          preview.kind === 'bulk_salvage_transition'
            ? calcTransitionSalvageReward(it)
            : preview.kind === 'dedupe_inferior_relics'
              ? calcDedupeRelicSalvageReward(it)
              : calcMultiSelectSalvageReward(it);
        actualYield.gold += rw.gold;
        actualYield.dust += rw.dust;
        actualYield.shard += rw.shard;
        actualYield.ember += rw.ember;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.itemsLedger) {
          delete ChronicleRuntime.itemsLedger[it.uid];
        }
        if (Game.selectedItemUid === it.uid) {
          Game.selectedItemUid = null;
        }
      } else {
        kept.push(it);
      }
    }
    if (isBag) Game.bag = kept;
    else Game.stash = kept;

    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + actualYield.gold;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + actualYield.dust;
    Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + actualYield.shard;
    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + actualYield.ember;

    if (isBag && typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
      ChronicleRuntime.rebalanceDualSatchel();
    }
  } else if (preview.kind === 'lock_valuables' || preview.kind === 'multiselect_lock') {
    for (const it of container) {
      if (it && processSet.has(it.uid) && !it.locked) {
        it.locked = true;
        processedCount += 1;
      }
    }
  } else if (preview.kind === 'multiselect_unlock') {
    for (const it of container) {
      if (it && processSet.has(it.uid) && it.locked) {
        it.locked = false;
        processedCount += 1;
      }
    }
  } else if (preview.kind === 'multiselect_transfer') {
    const moving: any[] = [];
    const remaining: any[] = [];
    for (const it of container) {
      if (!it) continue;
      if (processSet.has(it.uid)) {
        it._inLockbox = false;
        it._pinnedLockbox = false;
        moving.push(it);
        processedCount += 1;
      } else {
        remaining.push(it);
      }
    }
    if (isBag) {
      Game.bag = remaining;
      Game.stash = [...moving, ...Game.stash];
      if (Game.autoSortOnDeposit !== false) {
        sortInventoryContainer(Game.stash, Game.invSortMode || 'slot_category', false);
      }
      if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
        ChronicleRuntime.rebalanceDualSatchel();
      }
    } else {
      Game.stash = remaining;
      Game.bag = [...moving, ...Game.bag];
      if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
        ChronicleRuntime.rebalanceDualSatchel();
      }
    }
  }

  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }

  return {
    ok: true,
    processedCount,
    autoLockedCount,
    actualYield,
  };
}
