/**
 * PerpetualDusk V4.1 · Pre-Activation Physical Occupancy Hard Validator &
 * Empty-Set Least Fixed-Point Wear Solver (A^(0) = empty, order-independent)
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type ClassIdV4,
  type EquipmentInstanceV41,
  type FourAttrMapV41,
  type HeroEquipSlotV41,
  type ItemBaseCategoryV41,
  type MercEquipSlotV41,
  type RelicSatchelV41,
} from '../contracts/index.js';
import { checkDualWieldWeaponPairErrorV43 } from './handOccupancyRulesV43.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export interface HardLoadoutErrorV41 {
  readonly code:
    | 'UNKNOWN_BASE_ID'
    | 'WRONG_EQUIP_SLOT'
    | 'SOCKET_BOUNDS_EXCEEDED'
    | 'TWO_HAND_OFFHAND_CONFLICT'
    | 'QUIVER_REQUIRES_BOW_OR_XBOW'
    | 'MAIN_HAND_SHIELD_FORBIDDEN'
    | 'UNARMED_SHIELD_UNAUTHORIZED'
    | 'DUAL_CROSSBOW_UNAUTHORIZED'
    | 'ILLEGAL_DUAL_THROWING_PAIR'
    | 'OFFHAND_WEAPON_CLASS_FORBIDDEN'
    | 'OFFHAND_DUAL_PAIR_MISMATCH'
    | 'DUPLICATE_UNIQUE_FACET_FAMILY'
    | 'SATCHEL_CAPACITY_EXCEEDED'
    | 'SATCHEL_REQ_LEVEL_UNMET'
    | 'RELIC_FAMILY_CAP_EXCEEDED'
    | 'SUNDER_RELIC_LIMIT_EXCEEDED';
  readonly slotOrField: string;
  readonly message: string;
}

export interface SlotWearDiagnosticV41<TSlot extends string> {
  readonly slot: TSlot;
  readonly itemUid: string;
  readonly status: 'active' | 'disabled_unmet_req';
  readonly effectiveReqLevel: number;
  readonly effectiveReqStats: FourAttrMapV41;
  readonly missingLevel: number;
  readonly missingStats: FourAttrMapV41;
  readonly customReasonZh?: string;
}

export function missingRequirementsZhV41(diag: SlotWearDiagnosticV41<string>) {
  if (diag.customReasonZh) return diag.customReasonZh;
  const { missingLevel, missingStats: s } = diag;
  const gaps = [missingLevel && `${missingLevel} 级`, s.str && `${s.str} 点力量`, s.dex && `${s.dex} 点敏捷`,
    s.vit && `${s.vit} 点体力`, s.ene && `${s.ene} 点精力`].filter(Boolean);
  return gaps.length ? `未生效：还差 ${gaps.join('、')}` : '未生效：请检查其他装备是否满足穿戴要求';
}

export interface FixedPointWearResultV41<TSlot extends string> {
  readonly activeSlots: readonly TSlot[];
  readonly disabledSlots: readonly TSlot[];
  readonly finalPermStats: FourAttrMapV41;
  readonly roundsExecuted: number;
  readonly bySlot: Partial<Readonly<Record<TSlot, SlotWearDiagnosticV41<TSlot>>>>;
}

const SHIELD_CATS = new Set<ItemBaseCategoryV41>(['light_shield', 'round_shield', 'tower_shield']);
const _catalogEntryPermStatsV46 = new Map<string, Partial<FourAttrMapV41>>();
export function registerCatalogEntryPermStatsV46(catalogId: string, permStats?: Partial<FourAttrMapV41>): void {
  if (catalogId && permStats) _catalogEntryPermStatsV46.set(catalogId, permStats);
}

function addAttrs(a: FourAttrMapV41, b?: Partial<FourAttrMapV41>): FourAttrMapV41 {
  if (!b) return a;
  return {
    str: a.str + Math.max(0, Math.floor(b.str ?? 0)),
    dex: a.dex + Math.max(0, Math.floor(b.dex ?? 0)),
    vit: a.vit + Math.max(0, Math.floor(b.vit ?? 0)),
    ene: a.ene + Math.max(0, Math.floor(b.ene ?? 0)),
  };
}

export function computeItemEffectiveReqsAndPermV41(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41,
): {
  readonly effectiveReqLevel: number;
  readonly effectiveReqStats: FourAttrMapV41;
  readonly contributedPermStats: FourAttrMapV41;
} {
  const base = catalog.getBaseById(item.baseId);
  if (!base) {
    return {
      effectiveReqLevel: 999,
      effectiveReqStats: { str: 9999, dex: 9999, vit: 9999, ene: 9999 },
      contributedPermStats: { str: 0, dex: 0, vit: 0, ene: 0 },
    };
  }
  let reqLvl = Math.max(base.reqLevel, item.runewordReqLevel ?? 0);
  let reqRedSum = base.implicitPayload?.hostReqReductionPct ?? 0;
  let perm = addAttrs({ str: 0, dex: 0, vit: 0, ene: 0 }, base.implicitPayload?.permStats);
  if (item.catalogRefId) perm = addAttrs(perm, _catalogEntryPermStatsV46.get(item.catalogRefId));
  perm = addAttrs(perm, item.runewordPayload?.permStats);
  perm = addAttrs(perm, item.corruptionPayload?.permStats);

  for (const aff of item.affixes) {
    reqLvl = Math.max(reqLvl, aff.reqLevel);
    reqRedSum += aff.payload.hostReqReductionPct ?? 0;
    perm = addAttrs(perm, aff.payload.permStats);
  }
  for (const soc of item.sockets) {
    if (soc.kind === 'gem') {
      const g = catalog.getGemById(soc.gemId);
      if (g) {
        reqLvl = Math.max(reqLvl, g.reqLevel);
        const p = g.byHost[base.socketHostContext];
        reqRedSum += p.hostReqReductionPct ?? 0;
        perm = addAttrs(perm, p.permStats);
      }
    } else if (soc.kind === 'rune') {
      const r = catalog.getRuneById(soc.runeId);
      if (r) {
        reqLvl = Math.max(reqLvl, r.reqLevel);
        const p = r.byHost[base.socketHostContext];
        reqRedSum += p.hostReqReductionPct ?? 0;
        perm = addAttrs(perm, p.permStats);
      }
    } else if (soc.kind === 'jewel') {
      reqLvl = Math.max(reqLvl, soc.jewel.reqLevel);
      reqRedSum += soc.jewel.payload.hostReqReductionPct ?? 0;
      perm = addAttrs(perm, soc.jewel.payload.permStats);
    }
  }

  const hostRed = Math.min(0.50, Math.max(0, reqRedSum));
  const scaleReq = (raw?: number) => Math.max(0, Math.ceil((raw ?? 0) * (1 - hostRed)));
  return {
    effectiveReqLevel: reqLvl,
    effectiveReqStats: {
      str: scaleReq(base.reqStats.str),
      dex: scaleReq(base.reqStats.dex),
      vit: scaleReq(base.reqStats.vit),
      ene: scaleReq(base.reqStats.ene),
    },
    contributedPermStats: perm,
  };
}

function checkUniqueFacetsOnEquipped(
  entries: readonly [string, EquipmentInstanceV41 | undefined][],
  ownerTag: string,
  errors: HardLoadoutErrorV41[],
): void {
  const seenFamilies = new Map<string, string>();
  for (const [slot, item] of entries) {
    if (!item) continue;
    for (const soc of item.sockets) {
      const fam = soc.kind === 'jewel' ? soc.jewel.uniqueJewelFamilyId : undefined;
      if (!fam) continue;
      const firstSlot = seenFamilies.get(fam);
      if (firstSlot) {
        errors.push({
          code: 'DUPLICATE_UNIQUE_FACET_FAMILY',
          slotOrField: `${ownerTag}.${slot}`,
          message: `${ownerTag} 独特刻面家族 "${fam}" 全身限嵌 1 颗（与槽位 ${firstSlot} 冲突，失活槽亦占用唯一键）`,
        });
      } else {
        seenFamilies.set(fam, slot);
      }
    }
  }
}

function checkHeroHandOccupancy(
  equipped: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>,
  catalog: ItemCatalogLookupV41,
  opts: { readonly primaryClassId?: ClassIdV4; readonly allowUnarmedShield?: boolean; readonly allowDualCrossbows?: boolean },
  errors: HardLoadoutErrorV41[],
): void {
  const mh = equipped.mainHand ? catalog.getBaseById(equipped.mainHand.baseId) : undefined;
  const oh = equipped.offHand ? catalog.getBaseById(equipped.offHand.baseId) : undefined;
  if (mh && SHIELD_CATS.has(mh.category)) {
    errors.push({ code: 'MAIN_HAND_SHIELD_FORBIDDEN', slotOrField: 'mainHand', message: '主手禁止装备盾牌' });
  }
  const archeryWithQuiver =
    Boolean(mh && (mh.category === 'bow' || mh.category === 'heavy_crossbow' || mh.category === 'hand_crossbow')) &&
    oh?.category === 'quiver';
  if (mh?.twoHanded && oh && !archeryWithQuiver) {
    errors.push({ code: 'TWO_HAND_OFFHAND_CONFLICT', slotOrField: 'offHand', message: '双手武器物理占位冲突（仅弓与重弩可搭配箭袋）' });
  } else if (oh?.category === 'quiver' && !archeryWithQuiver) {
    errors.push({ code: 'QUIVER_REQUIRES_BOW_OR_XBOW', slotOrField: 'offHand', message: '箭袋仅可搭配猎弓、重弩或手弩' });
  }
  if (!mh && oh && SHIELD_CATS.has(oh.category) && !opts.allowUnarmedShield) {
    errors.push({ code: 'UNARMED_SHIELD_UNAUTHORIZED', slotOrField: 'offHand', message: '空主手持盾需专项授权' });
  }
  const dwErr = checkDualWieldWeaponPairErrorV43({
    mhCategory: mh?.category,
    mhIsWeapon: mh?.actionBaseKind === 'W',
    mhTwoHanded: mh?.twoHanded,
    ohCategory: oh?.category,
    ohIsWeapon: oh?.actionBaseKind === 'W',
    primaryClassId: opts.primaryClassId,
    allowDualCrossbows: opts.allowDualCrossbows,
  });
  if (dwErr) {
    errors.push({ code: dwErr.code, slotOrField: 'offHand', message: dwErr.message });
  }
}

export function validateLoadoutHardConstraintsV41(params: {
  readonly heroLevel: number;
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly catalog: ItemCatalogLookupV41;
  readonly primaryClassId?: ClassIdV4;
  readonly allowUnarmedShield?: boolean;
  readonly allowDualCrossbows?: boolean;
}): readonly HardLoadoutErrorV41[] {
  const errors: HardLoadoutErrorV41[] = [];
  const { catalog } = params;

  for (const slot of HERO_EQUIP_SLOTS_V41) {
    const it = params.equippedBySlot[slot];
    if (!it) continue;
    const base = catalog.getBaseById(it.baseId);
    if (!base) {
      errors.push({ code: 'UNKNOWN_BASE_ID', slotOrField: slot, message: `未知底材 ${it.baseId}` });
      continue;
    }
    if (!base.allowedHeroSlots.includes(slot)) {
      errors.push({ code: 'WRONG_EQUIP_SLOT', slotOrField: slot, message: `${base.label} 不可穿戴于槽位 ${slot}` });
    }
    if (it.sockets.length > Math.min(it.maxSockets, base.maxSockets)) {
      errors.push({ code: 'SOCKET_BOUNDS_EXCEEDED', slotOrField: slot, message: `${slot} 孔数越界` });
    }
  }

  for (const mSlot of MERC_EQUIP_SLOTS_V41) {
    const it = params.mercEquippedBySlot[mSlot];
    if (!it) continue;
    const base = catalog.getBaseById(it.baseId);
    if (!base) {
      errors.push({ code: 'UNKNOWN_BASE_ID', slotOrField: mSlot, message: `未知底材 ${it.baseId}` });
      continue;
    }
    if (!base.allowedMercSlots?.includes(mSlot)) {
      errors.push({ code: 'WRONG_EQUIP_SLOT', slotOrField: mSlot, message: `${base.label} 不可穿戴于佣兵槽 ${mSlot}` });
    }
    if (it.sockets.length > Math.min(it.maxSockets, base.maxSockets)) {
      errors.push({ code: 'SOCKET_BOUNDS_EXCEEDED', slotOrField: mSlot, message: `${mSlot} 孔数越界` });
    }
  }

  const mw = params.mercEquippedBySlot.mercWeapon && catalog.getBaseById(params.mercEquippedBySlot.mercWeapon.baseId);
  const mo = params.mercEquippedBySlot.mercOffHand && catalog.getBaseById(params.mercEquippedBySlot.mercOffHand.baseId);
  const mercQuiverPair = (mw?.category === 'bow' || mw?.category === 'heavy_crossbow') && mo?.category === 'quiver';
  if (mw?.twoHanded && mo && !mercQuiverPair) {
    errors.push({ code: 'TWO_HAND_OFFHAND_CONFLICT', slotOrField: 'mercOffHand', message: '随从双手武器物理占位冲突（仅弓与重弩可搭配箭袋）' });
  } else if (mw && mo?.category === 'quiver' && !mercQuiverPair) {
    errors.push({ code: 'QUIVER_REQUIRES_BOW_OR_XBOW', slotOrField: 'mercOffHand', message: '随从箭袋仅可搭配猎弓或重弩' });
  }
  checkHeroHandOccupancy(params.equippedBySlot, catalog, params, errors);
  checkUniqueFacetsOnEquipped(HERO_EQUIP_SLOTS_V41.map((s) => [s, params.equippedBySlot[s]]), 'hero', errors);
  checkUniqueFacetsOnEquipped(MERC_EQUIP_SLOTS_V41.map((s) => [s, params.mercEquippedBySlot[s]]), 'merc', errors);

  let usedRelicSize = 0;
  let sunderCount = 0;
  const sunderElems = new Set<string>();
  const famCounts = new Map<string, number>();
  for (const r of params.relicSatchel.equippedRelics) {
    usedRelicSize += r.size;
    if (params.heroLevel < r.reqLevel) {
      errors.push({ code: 'SATCHEL_REQ_LEVEL_UNMET', slotOrField: `relic.${r.relicUid}`, message: `圣物需要等级 ${r.reqLevel}` });
    }
    const nextC = (famCounts.get(r.relicFamilyId) ?? 0) + 1;
    if (nextC > r.maxEquippedPerFamily) {
      errors.push({ code: 'RELIC_FAMILY_CAP_EXCEEDED', slotOrField: `relic.${r.relicUid}`, message: `圣物家族 ${r.relicFamilyId} 超出携带上限` });
    }
    famCounts.set(r.relicFamilyId, nextC);
    if (r.isSunderRelic) {
      sunderCount += 1;
      const el = r.payload.sunderElement ?? r.relicFamilyId;
      if (sunderCount > 2 || sunderElems.has(el)) {
        errors.push({ code: 'SUNDER_RELIC_LIMIT_EXCEEDED', slotOrField: `relic.${r.relicUid}`, message: '破免契石至多装备 2 枚异系' });
      }
      sunderElems.add(el);
    }
  }
  if (usedRelicSize > params.relicSatchel.unlockedCapacity) {
    errors.push({ code: 'SATCHEL_CAPACITY_EXCEEDED', slotOrField: 'relicSatchel', message: '圣物匣已用格数超过当前解锁容量' });
  }
  return errors;
}

export function solveWearLeastFixedPointV41<TSlot extends string>(params: {
  readonly canonicalSlotOrder: readonly TSlot[];
  readonly equippedBySlot: Partial<Readonly<Record<TSlot, EquipmentInstanceV41>>>;
  readonly level: number;
  readonly initialIndependentPermStats: FourAttrMapV41;
  readonly catalog: ItemCatalogLookupV41;
  readonly forceDisabledReasons?: Partial<Readonly<Record<TSlot, string>>>;
}): FixedPointWearResultV41<TSlot> {
  const presentSlots = params.canonicalSlotOrder.filter((s) => Boolean(params.equippedBySlot[s]));
  const metaMap = new Map<TSlot, ReturnType<typeof computeItemEffectiveReqsAndPermV41>>();
  const disabledReasons = new Map<TSlot, string>();
  for (const s of presentSlots) {
    const item = params.equippedBySlot[s]!;
    const base = params.catalog.getBaseById(item.baseId);
    const forced = params.forceDisabledReasons?.[s];
    if (forced) disabledReasons.set(s, forced);
    else if (base && !base.allowedHeroSlots.some(slot => slot === s) && !base.allowedMercSlots?.some(slot => slot === s)) {
      disabledReasons.set(s, `${base.label} 不可穿戴于槽位 ${s}`);
    }
    metaMap.set(s, computeItemEffectiveReqsAndPermV41(item, params.catalog));
  }

  const activeSet = new Set<TSlot>();
  let curStats = { ...params.initialIndependentPermStats };
  let rounds = 0;
  const maxRounds = presentSlots.length + 1;

  while (rounds < maxRounds) {
    rounds += 1;
    const newlyActivated: TSlot[] = [];
    for (const s of presentSlots) {
      if (activeSet.has(s) || disabledReasons.has(s)) continue;
      const m = metaMap.get(s)!;
      const meetsLvl = params.level >= m.effectiveReqLevel;
      const meetsStats =
        curStats.str >= m.effectiveReqStats.str &&
        curStats.dex >= m.effectiveReqStats.dex &&
        curStats.vit >= m.effectiveReqStats.vit &&
        curStats.ene >= m.effectiveReqStats.ene;
      if (meetsLvl && meetsStats) newlyActivated.push(s);
    }
    if (newlyActivated.length === 0) break;
    for (const s of newlyActivated) {
      activeSet.add(s);
      curStats = addAttrs(curStats, metaMap.get(s)!.contributedPermStats);
    }
  }

  const activeSlots = presentSlots.filter((s) => activeSet.has(s));
  const disabledSlots = presentSlots.filter((s) => !activeSet.has(s));
  const bySlot: Partial<Record<TSlot, SlotWearDiagnosticV41<TSlot>>> = {};

  for (const s of presentSlots) {
    const item = params.equippedBySlot[s]!;
    const m = metaMap.get(s)!;
    const isAct = activeSet.has(s);
    const forcedReason = disabledReasons.get(s);
    bySlot[s] = {
      slot: s,
      itemUid: item.itemUid,
      status: isAct ? 'active' : 'disabled_unmet_req',
      effectiveReqLevel: m.effectiveReqLevel,
      effectiveReqStats: m.effectiveReqStats,
      missingLevel: isAct ? 0 : Math.max(0, m.effectiveReqLevel - params.level),
      missingStats: isAct
        ? { str: 0, dex: 0, vit: 0, ene: 0 }
        : {
            str: Math.max(0, m.effectiveReqStats.str - curStats.str),
            dex: Math.max(0, m.effectiveReqStats.dex - curStats.dex),
            vit: Math.max(0, m.effectiveReqStats.vit - curStats.vit),
            ene: Math.max(0, m.effectiveReqStats.ene - curStats.ene),
          },
      ...(forcedReason ? { customReasonZh: forcedReason } : {}),
    };
  }

  return {
    activeSlots,
    disabledSlots,
    finalPermStats: curStats,
    roundsExecuted: rounds,
    bySlot,
  };
}
