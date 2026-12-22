/**
 * PerpetualDusk V4.3 (v4.3.0.20) · Affix Tier Pyramid Drop Gradient, W03 Master High-Tier Pool
 * & Dynamic Affix-Stem Chinese Equipment Display Naming (`formatAffixDrivenEquipmentNameV43`).
 * 100% Pure Zero-DOM, Zero-Timer, Lazy-Map Initialization (zero top-level circular calls).
 */

import type { EquipmentInstanceV41, RolledAffixInstanceV41 } from '../contracts/index.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { ALL_64_AFFIX_FAMILIES_V41 } from './affixesMasteryAndConvV41.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { getEndgameCatalogEntryByIdV41 } from './catalogUniquesAndSetsV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { ALL_36_RUNEWORDS_V41 } from './runewordsV41.js';

export type InternalAffixTierV43 = 1 | 2 | 3 | 4 | 5;

/**
 * Normal trash wave affix tier weights ordered by internal tier `1..maxTier`
 * (Display Tier = `T(6 - internalTier)`, i.e. `1 -> T5` entry, `5 -> T1` top).
 */
export const AFFIX_TIER_PYRAMID_TRASH_V43: Readonly<Record<InternalAffixTierV43, readonly number[]>> = Object.freeze({
  1: Object.freeze([100]),
  2: Object.freeze([62, 38]),
  3: Object.freeze([30, 48, 22]),
  4: Object.freeze([16, 38, 32, 14]),
  5: Object.freeze([10, 28, 36, 18, 8]),
});

/**
 * Boss / Elite / Monster-Infrequent / Special-Realm affix tier weights ordered by internal tier `1..maxTier`.
 */
export const AFFIX_TIER_PYRAMID_BOSS_V43: Readonly<Record<InternalAffixTierV43, readonly number[]>> = Object.freeze({
  1: Object.freeze([100]),
  2: Object.freeze([50, 50]),
  3: Object.freeze([22, 48, 30]),
  4: Object.freeze([10, 34, 36, 20]),
  5: Object.freeze([6, 22, 38, 22, 12]),
});

/**
 * `W03` Horadric Orange Crafted (`applyCraftW03OrangeV41`) Master High-Tier Pool (`1..maxTier`):
 * At `maxTier = 5`, drops `0%` `T5/T4`, rolling `T3 (35%) / T2 (42%) / T1 (23%)` to pair with `22 FP` cap.
 */
export const W03_MASTER_TIER_WEIGHTS_V43: Readonly<Record<InternalAffixTierV43, readonly number[]>> = Object.freeze({
  1: Object.freeze([100]),
  2: Object.freeze([35, 65]),
  3: Object.freeze([0, 55, 45]),
  4: Object.freeze([0, 30, 45, 25]),
  5: Object.freeze([0, 0, 35, 42, 23]),
});

export const W03_SCHOOL_STEM_BY_AFFIX_ID_V43: Readonly<Record<string, string>> = Object.freeze({
  v41_w03_fixed_ruby: '嗜血',
  v41_w03_fixed_sapphire: '秘法',
  v41_w03_fixed_topaz: '施法',
  v41_w03_fixed_emerald: '迅捷',
  v41_w03_fixed_amethyst: '野性',
  v41_w03_fixed_bonestone: '构装',
});

function pickTierFromWeightVector(weights: readonly number[], sample01: number): InternalAffixTierV43 {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  const clamped = sample01 <= 0 ? 0 : sample01 >= 1 ? 0.999999999 : sample01;
  let cursor = clamped * total;
  let lastPositive: InternalAffixTierV43 = 1;
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    if (w <= 0) continue;
    lastPositive = (i + 1) as InternalAffixTierV43;
    cursor -= w;
    if (cursor <= 0) return lastPositive;
  }
  return lastPositive;
}

export function rollWeightedAffixTierV43(
  maxTier: InternalAffixTierV43,
  sample01: number,
  isBossOrElite = false,
): InternalAffixTierV43 {
  const table = isBossOrElite ? AFFIX_TIER_PYRAMID_BOSS_V43 : AFFIX_TIER_PYRAMID_TRASH_V43;
  return pickTierFromWeightVector(table[maxTier] ?? table[1], sample01);
}

export function rollW03MasterAffixTierV43(
  maxTier: InternalAffixTierV43,
  sample01: number,
): InternalAffixTierV43 {
  return pickTierFromWeightVector(W03_MASTER_TIER_WEIGHTS_V43[maxTier] ?? W03_MASTER_TIER_WEIGHTS_V43[1], sample01);
}

let _affixFamLookupV43: Map<string, AffixFamilyDefinitionV41> | null = null;
let _affixStemCacheV43: Map<string, string> | null = null;

function ensureAffixLookupV43(): Map<string, AffixFamilyDefinitionV41> {
  if (!_affixFamLookupV43) {
    _affixFamLookupV43 = new Map<string, AffixFamilyDefinitionV41>();
    for (const f of ALL_64_AFFIX_FAMILIES_V41) {
      _affixFamLookupV43.set(f.affixId, f);
    }
  }
  return _affixFamLookupV43;
}

export function extractAffixTitleStemZhV43(affixId: string): string {
  const school = W03_SCHOOL_STEM_BY_AFFIX_ID_V43[affixId];
  if (school) return school;
  _affixStemCacheV43 ??= new Map<string, string>();
  const cached = _affixStemCacheV43.get(affixId);
  if (cached !== undefined) return cached;
  const fam = ensureAffixLookupV43().get(affixId);
  if (!fam) return '';
  const stem = fam.label.replace(/（[\s\S]*$/, '').replace(/之$/, '').trim();
  _affixStemCacheV43.set(affixId, stem);
  return stem;
}

interface ScoredAffixStemV43 {
  readonly affixId: string;
  readonly stem: string;
  readonly slotType: 'prefix' | 'suffix';
  readonly score: number;
  readonly isT0: boolean;
}

function buildScoredAffixStemsV43(
  affixes: readonly RolledAffixInstanceV41[],
  isNaturalT0: boolean,
  naturalT0AffixId: string | null,
): ScoredAffixStemV43[] {
  const famMap = ensureAffixLookupV43();
  const scored: ScoredAffixStemV43[] = [];
  for (let i = 0; i < affixes.length; i++) {
    const a = affixes[i];
    if (W03_SCHOOL_STEM_BY_AFFIX_ID_V43[a.affixId]) continue;
    const stem = extractAffixTitleStemZhV43(a.affixId);
    if (!stem) continue;
    const fam = famMap.get(a.affixId);
    const isT0 = Boolean(isNaturalT0 && naturalT0AffixId === a.affixId);
    const rarityBonus = Math.max(0, 120 - (fam?.spawnWeight ?? 80));
    const score = (isT0 ? 100000 : 0) + a.tier * 1000 + rarityBonus - i;
    scored.push({
      affixId: a.affixId,
      stem,
      slotType: fam?.slotType ?? 'prefix',
      score,
      isT0,
    });
  }
  scored.sort((x, y) => y.score - x.score);
  return scored;
}

function formatDualOrSingleStemTitleV43(
  scored: readonly ScoredAffixStemV43[],
  t0Tag: string,
  baseName: string,
): string | null {
  if (scored.length === 0) return null;
  if (scored.length === 1) return `${t0Tag}${scored[0].stem}之${baseName}`;
  const first = scored[0];
  if (first.isT0) {
    const opposite = scored.find((s) => s.affixId !== first.affixId && s.slotType !== first.slotType && s.stem !== first.stem);
    const partner = opposite ?? scored.find((s) => s.affixId !== first.affixId && s.stem !== first.stem);
    return partner ? `${t0Tag}${first.stem}·${partner.stem}之${baseName}` : `${t0Tag}${first.stem}之${baseName}`;
  }
  const bestPrefix = scored.find((s) => s.slotType === 'prefix');
  const bestSuffix = scored.find((s) => s.slotType === 'suffix' && s.stem !== bestPrefix?.stem);
  if (bestPrefix && bestSuffix) {
    return `${t0Tag}${bestPrefix.stem}·${bestSuffix.stem}之${baseName}`;
  }
  const second = scored.find((s) => s.affixId !== first.affixId && s.stem !== first.stem);
  return second ? `${t0Tag}${first.stem}·${second.stem}之${baseName}` : `${t0Tag}${first.stem}之${baseName}`;
}

export function formatAffixDrivenEquipmentNameV43(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): string {
  const base = catalog.getBaseById(item.baseId);
  const baseName = base?.label ?? item.baseId;
  if (item.activeRunewordId) {
    const rw = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === item.activeRunewordId);
    return `符语【${rw?.label ?? item.activeRunewordId}】·${baseName}`;
  }
  const t0Tag = item.isNaturalT0 ? '★T0 ' : '';
  const catEntry = getEndgameCatalogEntryByIdV41(item.catalogRefId);
  if (catEntry) return `${t0Tag}${catEntry.label}`;
  if (item.rarity === 'normal') return `${t0Tag}${baseName}`;

  const fallbackPrefix =
    item.rarity === 'crafted'
      ? '橙铸·'
      : item.rarity === 'rare'
        ? '亮金·'
        : item.rarity === 'magic'
          ? '魔化·'
          : item.rarity === 'monster_infrequent'
            ? '特绿·'
            : '';
  if (!item.affixes || item.affixes.length === 0) {
    return `${t0Tag}${fallbackPrefix}${baseName}`;
  }

  const scored = buildScoredAffixStemsV43(item.affixes, item.isNaturalT0, item.naturalT0AffixId);
  if (item.rarity === 'crafted') {
    const fixedAff = item.affixes.find((a) => Boolean(W03_SCHOOL_STEM_BY_AFFIX_ID_V43[a.affixId]));
    const school = fixedAff ? W03_SCHOOL_STEM_BY_AFFIX_ID_V43[fixedAff.affixId] : '';
    if (school) {
      const topStem = scored[0]?.stem ?? '';
      return `${t0Tag}橙铸【${school}${topStem && topStem !== school ? `·${topStem}` : ''}】${baseName}`;
    }
    const craftedStemTitle = formatDualOrSingleStemTitleV43(scored, '', baseName);
    return craftedStemTitle ? `${t0Tag}橙铸·${craftedStemTitle}` : `${t0Tag}橙铸·${baseName}`;
  }

  const dynamicTitle = formatDualOrSingleStemTitleV43(scored, t0Tag, baseName);
  return dynamicTitle ?? `${t0Tag}${fallbackPrefix}${baseName}`;
}
