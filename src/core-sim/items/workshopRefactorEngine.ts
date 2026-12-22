/**
 * Layer 1 Zero-DOM Pure Workshop Navigation, Visibility & Atlas Star-Chart Model
 * (`src/core-sim/items/workshopRefactorEngine.ts`)
 *
 * Slimmed in v4.3.0.20: retains canonical 4-category × 9-tab navigation, milestone visibility,
 * and Endgame Atlas star-chart evaluation; legacy V2/V3 forge/cube preview engines removed
 * in favor of V4.1 single-source `workshopForgeAndSocketsV41` & `workshopRitualsAndSalvageV41`.
 */
import { ATLAS_NODES } from '../data';
import { Game } from '../state';
import { ensureSlotWaypointFields } from '../formulas/statsAndPierce';
import { getAllOwnedItems } from './craftingAndCube';
import { Stage7Runtime, ChronicleRuntime } from '../v4/hostSession/shellRuntimeFacadeV4';

export type WorkshopCategoryId = 'forge' | 'ritual' | 'trade' | 'endgame';

export type WorkshopTabId =
  | 'runeword'
  | 'cube_socket'
  | 'fp'
  | 'caster_craft'
  | 'relic_creation'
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
    summaryDesc: '按序镶入符文唤醒符文之语，或镶嵌宝珠与无损洗空插槽。',
    fullWidth: false,
  },
  {
    id: 'cube_socket',
    category: 'forge',
    title: '打孔升阶',
    tier: 'base',
    entriesLabel: '装备打孔、底材升阶',
    summaryDesc: '定向开启装备镶孔，或将稀有装备沿普通→扩展→精华升阶。',
    fullWidth: false,
  },
  {
    id: 'fp',
    category: 'forge',
    title: '潜能洗练',
    tier: 'mid',
    entriesLabel: '定向词缀、升阶、重洗数值',
    summaryDesc: '消耗锻造潜能 (FP) 对魔法、亮金或赫拉迪姆橙装定向精铸与重随数值。',
    fullWidth: false,
  },
  {
    id: 'caster_craft',
    category: 'forge',
    title: '手工铸造',
    tier: 'mid',
    entriesLabel: '橙装制作、套装转化',
    summaryDesc: '熔铸六流派赫拉迪姆手工橙装，或将闲置套装部件定向转化为同套其他部位。',
    fullWidth: false,
  },
  {
    id: 'relic_creation',
    category: 'forge',
    title: '圣物造物',
    tier: 'base',
    entriesLabel: '宝石合阶、符文升阶、装备拆解',
    summaryDesc: '合成四阶宝石与高阶符文，或批量拆解闲置装备回收奥术粉尘。',
    fullWidth: false,
  },
  {
    id: 'corrupt',
    category: 'ritual',
    title: '世界腐化',
    tier: 'late',
    entriesLabel: '结果分布、保护与腐化',
    summaryDesc: '献祭世界石余烬执行不可逆瓦尔腐化洗礼。',
    fullWidth: true,
  },
  {
    id: 'gamble',
    category: 'trade',
    title: '基德黑市',
    tier: 'base',
    entriesLabel: '赌博商品、特殊商品',
    summaryDesc: '营地黑市盲赌与特殊补给。',
    fullWidth: true,
  },
  {
    id: 'pandemonium',
    category: 'endgame',
    title: '终局秘境',
    tier: 'late',
    entriesLabel: '红门讨伐及其他世界事件',
    summaryDesc: '检视并开启红门讨伐、地表裂隙魔君、绝望深渊巅峰圣殿与秘密奶牛关。',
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
  {} as Record<WorkshopTabId, WorkshopTabSpec>,
);

export function isValidWorkshopTab(raw: any): raw is WorkshopTabId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(WORKSHOP_TAB_MAP, raw);
}

export function normalizeWorkshopTab(raw: any): WorkshopTabId {
  return isValidWorkshopTab(raw) ? raw : 'runeword';
}

export function getWorkshopTabSpec(tab: any): WorkshopTabSpec {
  return WORKSHOP_TAB_MAP[normalizeWorkshopTab(tab)];
}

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

export function evaluateWorkshopVisibility(
  expertShowAll: boolean,
  explicitTargetTab?: any,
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
    ? !((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer' || sl.startMode === 'pure_zero_legacy_lv1') ||
      slLevel >= 70 ||
      Boolean(sl.clearedDifficulties && sl.clearedDifficulties.length > 0)
    : false;

  const v41Sess = (globalThis as any).PerpetualDuskV41?.session?.getSession?.() ?? null;
  const v41Wallet = v41Sess?.wallet ?? null;
  const hasV41Runes = v41Wallet ? Object.values<number>(v41Wallet.runes || {}).some(v => v > 0) : false;
  const hasV41CraftMat = Boolean(
    v41Wallet &&
      ((v41Wallet.arcaneDust || 0) > 0 ||
        (v41Wallet.forgeShards || 0) > 0 ||
        (v41Wallet.worldstoneEmbers || 0) > 0 ||
        (Array.isArray(v41Wallet.jewels) && v41Wallet.jewels.length > 0) ||
        Object.values<number>(v41Wallet.gems || {}).some(v => v > 0)),
  );
  const hasV41RareGear = Boolean(
    v41Sess &&
      [...(v41Sess.inventory || []), ...(v41Sess.stash || [])].some(
        (it: any) => it && ['rare', 'unique', 'set', 'crafted', 'monster_infrequent'].includes(it.rarity),
      ),
  );
  const hasV41Grail = Boolean(v41Sess?.grail?.discoveredCatalogIds?.length > 0);

  const hasRunes = hasV41Runes || Object.values<number>((Game.drawer && Game.drawer.runes) || {}).some(v => v > 0);
  const mats = (Game.drawer && Game.drawer.materials) || ({} as any);
  const hasCraftMat =
    hasV41CraftMat ||
    (mats.arcane_dust || 0) > 0 ||
    (mats.blacksmith_shard || 0) > 0 ||
    (mats.worldstone_shard || 0) > 0 ||
    (mats.eternal_ember || 0) > 0;
  const allItems = typeof getAllOwnedItems === 'function' ? getAllOwnedItems() : [];
  const hasJewels =
    Object.values<number>((Game.drawer && Game.drawer.jewels) || {}).some(v => v > 0) ||
    (Array.isArray(Game.drawer?.customJewels) && Game.drawer.customJewels.length > 0);
  const hasCraftGear =
    hasV41RareGear ||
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
      hasV41Grail ||
      (Game.grail && (Game.grail.uniques.size > 0 || Game.grail.runes.size > 0)),
  );

  const showMidAltar = Boolean(
    expertShowAll ||
      isEndgame ||
      slLevel >= 24 ||
      (v41Wallet && ((v41Wallet.arcaneDust || 0) >= 12 || (v41Wallet.forgeShards || 0) >= 4)) ||
      (Game.atlasPoints || 0) > 0 ||
      Object.values<number>(Game.atlasRanks || {}).some(v => v > 0),
  );

  const hasKeys =
    typeof Stage7Runtime !== 'undefined' &&
    (Stage7Runtime.keys?.terror || 0) + (Stage7Runtime.keys?.hate || 0) + (Stage7Runtime.keys?.destruction || 0) > 0;
  const showLateAltar = Boolean(
    expertShowAll ||
      isEndgame ||
      slDiff !== 'normal' ||
      slLevel >= 40 ||
      (v41Wallet && (v41Wallet.worldstoneEmbers || 0) > 0) ||
      (mats.worldstone_shard || 0) > 0 ||
      hasKeys,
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
      groupKey = 'monster_tz';
      groupTitle = '恐怖地带等级与高阶产出';
      currentEffectText = rk > 0 ? `当前生效：恐怖地带怪物等级 +${rk * 2}` : '当前生效：未点亮（+0 级）';
      nextEffectText = rk >= maxRank ? '★ 已满级（最高 +6 怪等）' : `下一级 (Lv.${rk + 1})：恐怖地带怪等 +${(rk + 1) * 2}`;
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
