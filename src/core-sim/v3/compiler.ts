/**
 * V3 Immutable Snapshot Compiler (`compile(snapshot, contentRev)`) (`src/core-sim/v3/compiler.ts`)
 * Implements ARCHITECTURE.md §契约, PAIRS.md §35点副池, ITEMS.md §48家族 / §作用域裁决, & CATALOG.md:
 *  - Compiles immutable provenance ledger, weapon hand profiles, point pools, vitals, speeds, and caps
 *  - Acyclic sequential equipment requirement solver ("需求不读该物本身，整套按可依次满足顺序校验，循环撑属性拒绝") + U13 `ignore_equip_attr_req`
 *  - Base innate 90–110% implicit override, Superior (+15% local ED / armor inc), Ethereal (×1.5 base),
 *    Runeword replacing single-socketed rune effects while keeping base stats
 *  - Active Set Bonuses (16 Primary Route Sets + 14 Covenant Sets) with U49 Royal Ring of Grandeur (`>=2` pieces -> `+1`, no 2nd ring stack)
 *  - Active 10×4 Bag Charm Matrix (`activeCharmPlacements`, deactivated immediately upon leaving bag/charm zone)
 *  - Same-name Unique Ring 2nd copy unique-mechanism deduplication, J13–18 per-element Facet 30/12 cap,
 *    U48 secondary-color pierce, and `uniq_wt3_nephalem_ring` highest-converted-base pierce
 *  - Non-recursive secondary transmutation injection across all 16 `8×2` branches ("只读原始合规属性，不读转译产物")
 *  - Missing definitions quarantine the slot and block combat settlement without swallowing items
 *  - Unified preview & live hit evaluation (`装备预览与命中同源`)
 */

import {
  ActionSpeedDriverV3,
  calcActionFramesV3,
  getWeaponBaseFramesByIdV3,
  resolveDefensiveAndUtilityCapsV3,
  ResolvedPlayerCapsV3,
  UNARMED_BASE_FRAMES_V3,
} from './breakpoints';
import {
  computeWeaponHandVectorWV3,
  ConversionSourceEntryV3,
  convertDamageVector6V3,
  evaluateSingleDamageInstanceV3,
  SingleDamageInstanceInputV3,
  SingleDamageInstanceResultV3,
  WeaponHandStatsV3,
  zeroVec6,
} from './combatMath';
import { canonicalizeJsonV3, compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import { ConditionEvalContextV3, DefinitionRegistryV3 } from './definitions';
import { ETHEREAL_BASE_MULTIPLIER_V3, SUPERIOR_BONUS_PCT_PTS_V3 } from './itemAffixPool';
import { getRouteKitV3 } from './masteryRoutes';
import {
  calcBaseVitalsAndSpellScaleV3,
  ResolvedPrimarySkillTreeV3,
  ResolvedSecondaryPoolV3,
  resolvePrimarySkillTreeV3,
  resolveSecondaryPoolV3,
} from './pointsAndPools';
import {
  ActionTagProfileV3,
  CharacterSlotV3,
  ConditionNodeV3,
  DomainSnapshotV3,
  EffectOpV3,
  EffectScopeV3,
  EffectUnitV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  ElementV3,
  EquipSlotV3,
  ItemInstanceV3,
  MasteryIdV3,
  NormalizedEffectV3,
  RouteBranchV3,
  RoutePolarityV3,
  SkillSlotKeyV3,
  SummonFormationPreferenceV3,
  Vec6,
} from './types';

const HERO_ACTIVE_EQUIP_SLOTS: readonly EquipSlotV3[] = [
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


export interface EquipmentRequirementCheckResultV3 {
  valid: boolean;
  satisfiedOrderUids: string[];
  unsatisfiedItems: Array<{
    uid: string;
    equipSlot: EquipSlotV3;
    reason: 'LEVEL_TOO_LOW' | 'ATTR_UNSATISFIED_OR_CYCLIC_BOOTSTRAP' | 'MISSING_DEFINITION';
    required: unknown;
    actual: unknown;
  }>;
}

function itemGrantsIgnoreEquipAttrReq(
  item: ItemInstanceV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3
): boolean {
  const hasInDef = (defId: string): boolean => {
    const d = registry.byId.get(defId);
    return Boolean(d?.effects.some(e => e.key === 'ignore_equip_attr_req' && e.normalizedValue > 0));
  };
  if (hasInDef(item.defId) || hasInDef(item.baseId)) return true;
  for (const r of [...item.implicit, ...item.fixed, ...item.rolls]) {
    if (hasInDef(r.affixDefId)) return true;
  }
  if (item.quality !== 'runeword') {
    for (const cUid of item.sockets) {
      if (cUid && ledger[cUid] && hasInDef(ledger[cUid].defId)) return true;
    }
  }
  return false;
}

function extractItemFlatAttributes(
  item: ItemInstanceV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3,
  visited = new Set<string>()
): { str: number; dex: number; vit: number; ene: number } {
  const out = { str: 0, dex: 0, vit: 0, ene: 0 };
  if (item.durability && item.durability.current <= 0) return out;
  if (visited.has(item.uid)) return out;
  visited.add(item.uid);

  const addFromDef = (defId: string, scaleRawOverride?: number) => {
    const def = registry.byId.get(defId);
    if (!def) return;
    for (const eff of def.effects) {
      if (eff.op !== 'flat') continue;
      if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
      if (eff.condition.kind !== 'always') continue;
      const val = scaleRawOverride !== undefined ? scaleRawOverride : eff.normalizedValue;
      if (eff.key === 'str') out.str += val;
      else if (eff.key === 'dex') out.dex += val;
      else if (eff.key === 'vit') out.vit += val;
      else if (eff.key === 'ene') out.ene += val;
    }
  };

  const hasBaseInnateOverride = item.implicit.some(r => r.group === 'base_innate');
  if (!hasBaseInnateOverride) addFromDef(item.baseId);
  if (item.defId !== item.baseId) addFromDef(item.defId);
  for (const r of [...item.implicit, ...item.fixed, ...item.rolls]) {
    addFromDef(r.affixDefId, r.rawValue);
  }
  if (item.quality !== 'runeword') {
    for (const childUid of item.sockets) {
      if (!childUid) continue;
      const child = ledger[childUid];
      if (!child) continue;
      const childAttrs = extractItemFlatAttributes(child, ledger, registry, visited);
      out.str += childAttrs.str;
      out.dex += childAttrs.dex;
      out.vit += childAttrs.vit;
      out.ene += childAttrs.ene;
    }
  }
  return out;
}

/**
 * Acyclic sequential equipment requirement solver per ITEMS.md §48家族:
 * "需求不读该物本身，整套按可依次满足顺序校验，循环撑属性拒绝"
 * Supports U13 (`uniq_tyrael`) `ignore_equip_attr_req` ("免装备属性需求").
 */
export function verifyAcyclicEquipmentRequirementsV3(
  slot: CharacterSlotV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3
): EquipmentRequirementCheckResultV3 {
  let charmStr = 0;
  let charmDex = 0;
  let charmVit = 0;
  let charmEne = 0;
  const bagSet = new Set(slot.bagUids);
  for (const pl of slot.activeCharmPlacements ?? []) {
    const cItem = ledger[pl.uid];
    if (cItem && cItem.quality === 'charm' && bagSet.has(pl.uid)) {
      const ca = extractItemFlatAttributes(cItem, ledger, registry);
      charmStr += ca.str;
      charmDex += ca.dex;
      charmVit += ca.vit;
      charmEne += ca.ene;
    }
  }

  const baseAttrs = {
    str: 10 + (slot.allocatedAttrs.str || 0) + charmStr,
    dex: 10 + (slot.allocatedAttrs.dex || 0) + charmDex,
    vit: 10 + (slot.allocatedAttrs.vit || 0) + charmVit,
    ene: 10 + (slot.allocatedAttrs.ene || 0) + charmEne,
  };

  const candidates: Array<{
    equipSlot: EquipSlotV3;
    item: ItemInstanceV3;
    reqLevel: number;
    reqAttr?: { stat: 'str' | 'dex' | 'ene'; value: number };
    grantsIgnoreAllAttrReq: boolean;
    bonusAttrs: { str: number; dex: number; vit: number; ene: number };
  }> = [];

  const unsatisfied: EquipmentRequirementCheckResultV3['unsatisfiedItems'] = [];

  for (const eqSlot of HERO_ACTIVE_EQUIP_SLOTS) {
    const uid = slot.equippedUids[eqSlot];
    if (!uid) continue;
    const item = ledger[uid];
    if (!item) continue;
    const baseDef = registry.byId.get(item.baseId);
    const mainDef = registry.byId.get(item.defId);
    if (!baseDef || !mainDef) {
      unsatisfied.push({
        uid,
        equipSlot: eqSlot,
        reason: 'MISSING_DEFINITION',
        required: `${item.baseId}/${item.defId}`,
        actual: null,
      });
      continue;
    }
    const reqLevel = baseDef.baseMeta?.reqLevel ?? 1;
    if (slot.level < reqLevel) {
      unsatisfied.push({
        uid,
        equipSlot: eqSlot,
        reason: 'LEVEL_TOO_LOW',
        required: reqLevel,
        actual: slot.level,
      });
      continue;
    }
    const grantsIgnore = itemGrantsIgnoreEquipAttrReq(item, ledger, registry);
    candidates.push({
      equipSlot: eqSlot,
      item,
      reqLevel,
      reqAttr: grantsIgnore ? undefined : baseDef.baseMeta?.reqAttr,
      grantsIgnoreAllAttrReq: grantsIgnore,
      bonusAttrs: extractItemFlatAttributes(item, ledger, registry),
    });
  }

  if (unsatisfied.length > 0) {
    return { valid: false, satisfiedOrderUids: [], unsatisfiedItems: unsatisfied };
  }

  const curAttrs = { ...baseAttrs };
  const remaining = [...candidates];
  const satisfiedOrderUids: string[] = [];
  let globalIgnoreAttrReqActive = false;

  // Iteratively equip any item whose requirement is met WITHOUT reading its own bonus
  let progressed = true;
  while (progressed && remaining.length > 0) {
    progressed = false;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const req = cand.reqAttr;
      const ok = globalIgnoreAttrReqActive || !req || curAttrs[req.stat] >= req.value;
      if (ok) {
        satisfiedOrderUids.push(cand.item.uid);
        curAttrs.str += cand.bonusAttrs.str;
        curAttrs.dex += cand.bonusAttrs.dex;
        curAttrs.vit += cand.bonusAttrs.vit;
        curAttrs.ene += cand.bonusAttrs.ene;
        if (cand.grantsIgnoreAllAttrReq) {
          globalIgnoreAttrReqActive = true;
        }
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
    }
  }

  if (remaining.length > 0) {
    for (const rem of remaining) {
      const stat = rem.reqAttr?.stat ?? 'str';
      unsatisfied.push({
        uid: rem.item.uid,
        equipSlot: rem.equipSlot,
        reason: 'ATTR_UNSATISFIED_OR_CYCLIC_BOOTSTRAP',
        required: rem.reqAttr,
        actual: curAttrs[stat],
      });
    }
    return { valid: false, satisfiedOrderUids, unsatisfiedItems: unsatisfied };
  }

  return { valid: true, satisfiedOrderUids, unsatisfiedItems: [] };
}

export interface CompiledSourceEntryV3 {
  sourceUidOrId: string;
  defId: string;
  originHand: 'main' | 'off' | 'global';
  effects: readonly NormalizedEffectV3[];
}

export interface CompiledCharacterSheetV3 {
  readonly cacheKey: string;
  readonly compiledDigestSha256: string;
  readonly domain: DomainSnapshotV3['domain'];
  readonly slotId: string;
  readonly snapshotRev: number;
  readonly contentRev: string;
  readonly quarantined: boolean;
  readonly quarantineReasons: readonly string[];
  readonly primaryMastery: MasteryIdV3;
  readonly secondaryMastery: MasteryIdV3 | null;
  readonly routeBranch: RouteBranchV3;
  readonly secRouteBranch: RouteBranchV3;
  readonly routePolarity: RoutePolarityV3;
  readonly summonFormation: SummonFormationPreferenceV3;
  readonly level: number;
  readonly attributes: {
    str: number;
    dex: number;
    vit: number;
    ene: number;
    command: number;
  };
  readonly maxLife: number;
  readonly maxMana: number;
  readonly armor: number;
  readonly flatArmor: number;
  readonly incArmorRatio: number;
  readonly spellScaleS: number;
  readonly primaryTree: ResolvedPrimarySkillTreeV3;
  readonly secondaryPool: ResolvedSecondaryPoolV3;
  readonly mainHandWeapon: WeaponHandStatsV3;
  readonly offHandWeapon: WeaponHandStatsV3;
  readonly hasShieldEquipped: boolean;
  readonly speedsPctPts: {
    ias: number;
    fcr: number;
    fhr: number;
    fbr: number;
    frw: number;
    deploy: number;
    period: number;
    cdRecovery: number;
  };
  readonly personalPiercePctPts: Vec6;
  readonly activeSunders: Partial<Record<ElementV3, boolean>>;
  readonly playerCaps: ResolvedPlayerCapsV3;
  readonly effects: readonly NormalizedEffectV3[];
  readonly sources: readonly CompiledSourceEntryV3[];
}

function materializeItemEffects(
  item: ItemInstanceV3,
  equipSlot: EquipSlotV3 | 'charm_zone',
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3,
  missingDefsOut: string[],
  suppressUniqueRingMechanism = false,
  seenKeystoneJewelDefIds?: Set<string>
): NormalizedEffectV3[] {
  // Broken durability items (current === 0) are disabled per ECONOMY.md line 18 ("归零禁用并预警")
  if (item.durability && item.durability.current <= 0) {
    return [];
  }

  const originHand: 'main' | 'off' | 'global' =
    equipSlot === 'main_hand' ? 'main' : equipSlot === 'off_hand' ? 'off' : 'global';

  const collected: NormalizedEffectV3[] = [];
  const pushFromDef = (defId: string, uidTag: string, rollOverrideRaw?: number) => {
    const def = registry.byId.get(defId);
    if (!def) {
      missingDefsOut.push(`${item.uid}:${defId}`);
      return;
    }
    for (const eff of def.effects) {
      const rawVal = rollOverrideRaw !== undefined ? rollOverrideRaw : eff.rawValue;
      const normVal =
        rollOverrideRaw !== undefined
          ? eff.unit === 'pct_point'
            ? rollOverrideRaw / 100
            : rollOverrideRaw
          : eff.normalizedValue;
      collected.push({
        ...eff,
        id: `${uidTag}::${eff.id}`,
        sourceId: item.uid,
        rawValue: rawVal,
        normalizedValue: normVal,
        originHand,
      });
    }
  };

  // If `item.implicit` holds an explicit `base_innate` 90-110% roll, skip `baseDef.effects` 100% nominal default
  const hasBaseInnateRoll = item.implicit.some(r => r.group === 'base_innate');
  if (!hasBaseInnateRoll) {
    pushFromDef(item.baseId, `${item.uid}:base`);
  }
  // Duplicate same-name unique ring on ring_2 does not activate its unique definition effects (CATALOG.md line 3)
  if (item.defId !== item.baseId && !suppressUniqueRingMechanism) {
    pushFromDef(item.defId, `${item.uid}:def`);
  }
  item.implicit.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:imp${idx}`, r.rawValue));
  item.fixed.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:fix${idx}`, r.rawValue));
  item.rolls.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:roll${idx}`, r.rawValue));

  // Superior bonus (`ECONOMY.md` line 18: "超强武器ED或防具甲+15%")
  const isSuperiorBase =
    item.quality === 'superior' ||
    (item.quality === 'runeword' && typeof item.origin === 'string' && item.origin.startsWith('runeword_superior:'));
  if (isSuperiorBase) {
    const bm = registry.byId.get(item.baseId)?.baseMeta;
    const isWeapon = bm?.slotGroup === 'weapon_1h' || bm?.slotGroup === 'weapon_2h';
    if (isWeapon) {
      collected.push({
        id: `${item.uid}:superior::local_ed`,
        key: 'local_ed',
        scope: 'local_weapon',
        op: 'inc',
        rawValue: SUPERIOR_BONUS_PCT_PTS_V3,
        normalizedValue: SUPERIOR_BONUS_PCT_PTS_V3 / 100,
        unit: 'pct_point',
        condition: { kind: 'always' },
        group: 'default',
        limit: null,
        sourceId: item.uid,
        refId: null,
        fromElement: null,
        toElement: null,
        matchTags: [],
        icdFrames: null,
        cooldownFrames: null,
        originHand,
      });
    }
    // Superior armor +15% is applied locally to that piece's baseArmor during armor aggregation (ECONOMY.md line 18).
  }

  // S5 Corruption modifier (`ECONOMY.md` line 35: "30%全抗+8 ... 20%血上限−5%")
  if (item.flags.corrupted && item.flags.corruptModEffectId === 'res_all_8') {
    collected.push({
      id: `${item.uid}:corrupt::res_all_8`,
      key: 'res_all',
      scope: 'self',
      op: 'flat',
      rawValue: 8,
      normalizedValue: 0.08,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: item.uid,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand,
    });
  } else if (item.flags.corrupted && item.flags.corruptModEffectId === 'max_life_minus_5pct') {
    collected.push({
      id: `${item.uid}:corrupt::max_life_minus_5pct`,
      key: 'life',
      scope: 'self',
      op: 'inc',
      rawValue: -5,
      normalizedValue: -0.05,
      unit: 'pct_point',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: item.uid,
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand,
    });
  }

  // Socketed child items in socket order — skipped when an active Runeword replaces single-rune effects!
  // (CATALOG.md line 62: "符语生效替换单镶效果，保留底材")
  if (item.quality !== 'runeword') {
    item.sockets.forEach((childUid, sIdx) => {
      if (!childUid) return;
      const child = ledger[childUid];
      if (!child) {
        missingDefsOut.push(`${item.uid}:missing_socket_child:${childUid}`);
        return;
      }
      const childDef = registry.byId.get(child.defId);
      if (childDef?.tags.includes('keystone_jewel') && seenKeystoneJewelDefIds) {
        if (seenKeystoneJewelDefIds.has(child.defId)) {
          return; // Same keystone jewel cannot double-activate (Q29 / CATALOG.md)
        }
        seenKeystoneJewelDefIds.add(child.defId);
      }
      pushFromDef(child.defId, `${item.uid}:soc${sIdx}:${child.uid}`);
      child.rolls.forEach((r, rIdx) =>
        pushFromDef(r.affixDefId, `${item.uid}:soc${sIdx}:${child.uid}:r${rIdx}`, r.rawValue)
      );
    });
  }

  return collected;
}

function buildWeaponHandStats(
  hand: 'main' | 'off',
  item: ItemInstanceV3 | undefined,
  itemEffects: readonly NormalizedEffectV3[],
  registry: DefinitionRegistryV3
): WeaponHandStatsV3 {
  if (!item || (item.durability && item.durability.current <= 0)) {
    return {
      hand,
      weaponUid: null,
      familyCode: null,
      physBase: 0,
      localEdRatio: 0,
      innateNonPhys: zeroVec6(),
      baseFrames: UNARMED_BASE_FRAMES_V3,
    };
  }
  const baseDef = registry.byId.get(item.baseId);
  const bm = baseDef?.baseMeta;
  const isWeapon = bm?.slotGroup === 'weapon_1h' || bm?.slotGroup === 'weapon_2h';
  if (!isWeapon) {
    return {
      hand,
      weaponUid: null,
      familyCode: null,
      physBase: 0,
      localEdRatio: 0,
      innateNonPhys: zeroVec6(),
      baseFrames: UNARMED_BASE_FRAMES_V3,
    };
  }

  const ethMult = item.flags.ethereal ? ETHEREAL_BASE_MULTIPLIER_V3 : 1.0;
  let physBase = (bm?.basePhysDamage ?? 0) * ethMult;
  let localEdRatio = 0;
  const innateNonPhys = zeroVec6();

  for (const eff of itemEffects) {
    if (eff.key === 'weapon_phys_base' && eff.op === 'flat') {
      physBase += eff.normalizedValue;
    } else if (eff.key === 'local_ed' && eff.op === 'inc') {
      localEdRatio += eff.normalizedValue;
    } else {
      for (let i = 1; i < 6; i++) {
        const el = ELEMENT_ORDER_V3[i];
        if (eff.key === `flat_innate_weapon_${el}` && eff.op === 'flat') {
          innateNonPhys[i] += eff.normalizedValue;
        }
      }
    }
  }

  return {
    hand,
    weaponUid: item.uid,
    familyCode: bm?.familyCode ?? null,
    physBase,
    localEdRatio,
    innateNonPhys,
    baseFrames: bm?.baseFrames || getWeaponBaseFramesByIdV3(item.baseId),
  };
}

function makeSynthesizedTransmuteEffect(params: {
  id: string;
  key: string;
  scope: EffectScopeV3;
  op: EffectOpV3;
  rawValue: number;
  normalizedValue: number;
  unit: EffectUnitV3;
  condition?: ConditionNodeV3;
  matchTags?: readonly string[];
}): NormalizedEffectV3 {
  return {
    id: params.id,
    key: params.key,
    scope: params.scope,
    op: params.op,
    rawValue: params.rawValue,
    normalizedValue: params.normalizedValue,
    unit: params.unit,
    condition: params.condition ?? { kind: 'always' },
    group: 'default',
    limit: null,
    sourceId: 'secondary_transmutation',
    refId: null,
    fromElement: null,
    toElement: null,
    matchTags: params.matchTags ?? [],
    icdFrames: null,
    cooldownFrames: null,
    originHand: 'global',
  };
}

/**
 * Enforces J13–18 per-element Facet cap (`CATALOG.md` line 71: "同系刻面总增伤30穿透12")
 * and deduplicates singleton authorizations/keystones across `allEffects`.
 */
function applyFacetGroupLimitsV3(effects: NormalizedEffectV3[]): void {
  const remainingByGroup = new Map<string, number>();
  for (const eff of effects) {
    if (eff.limit !== null && eff.group.startsWith('facet_')) {
      if (!remainingByGroup.has(eff.group)) {
        remainingByGroup.set(eff.group, eff.limit);
      }
      const rem = remainingByGroup.get(eff.group)!;
      const rawPct = eff.unit === 'pct_point' ? eff.rawValue : eff.normalizedValue * 100;
      const allowedPct = Math.max(0, Math.min(rem, rawPct));
      remainingByGroup.set(eff.group, rem - allowedPct);
      eff.rawValue = allowedPct;
      eff.normalizedValue = eff.unit === 'pct_point' ? allowedPct / 100 : allowedPct;
    }
  }
}

export function compileCharacterSnapshotV3(
  snapshot: DomainSnapshotV3,
  slotId: string,
  registry: DefinitionRegistryV3,
  enemyLevelForArmorPreview = 50
): CompiledCharacterSheetV3 {
  const slot = snapshot.slots[slotId];
  if (!slot) {
    throw new Error(`[V3 Compiler] Character slot "${slotId}" not found in domain "${snapshot.domain}"`);
  }

  const activeRouteKey = `${slot.primaryMastery}.${slot.routeBranch}`;
  const quarantineReasons: string[] = [...(slot.quarantinedReasons || [])];
  const missingDefs: string[] = [];
  const sources: CompiledSourceEntryV3[] = [];
  const allEffects: NormalizedEffectV3[] = [];
  const effectsByEquipSlot: Partial<Record<EquipSlotV3, NormalizedEffectV3[]>> = {};

  // Check duplicate unique ring (`ring_1` & `ring_2` same unique defId -> 2nd copy does not activate unique mechanism)
  const r1Item = slot.equippedUids.ring_1 ? snapshot.ledger[slot.equippedUids.ring_1] : undefined;
  const r2Item = slot.equippedUids.ring_2 ? snapshot.ledger[slot.equippedUids.ring_2] : undefined;
  const duplicateUniqueRingOnSlot2 = Boolean(
    r1Item &&
      r2Item &&
      r1Item.uid !== r2Item.uid &&
      r1Item.quality === 'unique' &&
      r2Item.quality === 'unique' &&
      r1Item.defId === r2Item.defId
  );

  const distinctSetPieceDefsBySetId = new Map<string, Set<string>>();
  const seenKeystoneJewelDefIds = new Set<string>();

  for (const eqSlot of HERO_ACTIVE_EQUIP_SLOTS) {
    const uid = slot.equippedUids[eqSlot];
    if (!uid) continue;
    const item = snapshot.ledger[uid];
    if (!item) {
      quarantineReasons.push(`MISSING_LEDGER_ITEM:${eqSlot}:${uid}`);
      continue;
    }
    const suppressRingMech = eqSlot === 'ring_2' && duplicateUniqueRingOnSlot2;
    const effs = materializeItemEffects(
      item,
      eqSlot,
      snapshot.ledger,
      registry,
      missingDefs,
      suppressRingMech,
      seenKeystoneJewelDefIds
    );
    effectsByEquipSlot[eqSlot] = effs;
    allEffects.push(...effs);
    sources.push({
      sourceUidOrId: item.uid,
      defId: item.defId,
      originHand: eqSlot === 'main_hand' ? 'main' : eqSlot === 'off_hand' ? 'off' : 'global',
      effects: effs,
    });

    // Track distinct set pieces for active set bonus resolution (ignoring 0-durability broken pieces)
    if (!(item.durability && item.durability.current <= 0)) {
      const def = registry.byId.get(item.defId);
      if (def?.category === 'set_piece') {
        const setTag = def.tags.find(t => t.startsWith('set_'));
        if (setTag) {
          const setId = setTag.slice(4);
          if (!distinctSetPieceDefsBySetId.has(setId)) {
            distinctSetPieceDefsBySetId.set(setId, new Set());
          }
          distinctSetPieceDefsBySetId.get(setId)!.add(item.defId);
        }
      }
    }
  }

  // Materialize active 10×4 bag charm placements (`CATALOG.md` line 72: "挪出随身区立即失效")
  const bagUidSet = new Set(slot.bagUids);
  const seenSunderCharmElems = new Set<string>();
  for (const pl of slot.activeCharmPlacements ?? []) {
    if (!bagUidSet.has(pl.uid)) continue;
    const cItem = snapshot.ledger[pl.uid];
    if (!cItem || cItem.quality !== 'charm') continue;
    const cDef = registry.byId.get(cItem.defId);
    const sunderTag = cDef?.tags.find(t => t.startsWith('sunder_'));
    if (sunderTag) {
      if (seenSunderCharmElems.has(sunderTag)) {
        // Same-element sunder charm limited to 1 ("同系仅一")
        continue;
      }
      seenSunderCharmElems.add(sunderTag);
    }
    const cEffs = materializeItemEffects(cItem, 'charm_zone', snapshot.ledger, registry, missingDefs, false);
    allEffects.push(...cEffs);
    sources.push({
      sourceUidOrId: cItem.uid,
      defId: cItem.defId,
      originHand: 'global',
      effects: cEffs,
    });
  }

  // Compile active Set Bonuses (`CATALOG.md` line 56: "华戒仅使每套满档少1实件，至少实穿2，不叠第二枚；计不同部件")
  const hasRoyalRingGrandeur = allEffects.some(
    e => e.key === 'set_piece_req_minus_one' && e.normalizedValue > 0
  );
  for (const [setId, pieceSet] of Array.from(distinctSetPieceDefsBySetId.entries()).sort((a, b) =>
    compareCodePointsV3(a[0], b[0])
  )) {
    const distinctCount = pieceSet.size;
    // RoRG only reduces the FULL (max) tier requirement by 1, requiring at least 2 real pieces (CATALOG.md line 56)
    const maxTierForSet = registry.byId.has(`set_bonus.${setId}.4pc`)
      ? 4
      : registry.byId.has(`set_bonus.${setId}.3pc`)
        ? 3
        : 2;
    for (const reqCount of [2, 3, 4] as const) {
      const effectiveReq =
        hasRoyalRingGrandeur && reqCount === maxTierForSet
          ? Math.max(2, reqCount - 1)
          : reqCount;
      if (distinctCount < effectiveReq) continue;
      const bonusDefId = `set_bonus.${setId}.${reqCount}pc`;
      const bonusDef = registry.byId.get(bonusDefId);
      if (!bonusDef) continue;
      const bonusEffs: NormalizedEffectV3[] = bonusDef.effects.map(eff => ({
        ...eff,
        originHand: 'global',
      }));
      allEffects.push(...bonusEffs);
      sources.push({
        sourceUidOrId: bonusDefId,
        defId: bonusDefId,
        originHand: 'global',
        effects: bonusEffs,
      });
    }
  }

  if (missingDefs.length > 0) {
    for (const md of missingDefs) quarantineReasons.push(`MISSING_DEFINITION:${md}`);
  } else {
    const reqCheck = verifyAcyclicEquipmentRequirementsV3(slot, snapshot.ledger, registry);
    if (!reqCheck.valid) {
      for (const u of reqCheck.unsatisfiedItems) {
        quarantineReasons.push(`EQUIP_REQ_FAILED:${u.equipSlot}:${u.uid}:${u.reason}`);
      }
    }
  }

  // Merge unlocked active mutex node passive effects into compiled provenance & static caps (ROUTES.md)
  const priHardTotalForMutex =
    (slot.priHardRanks?.P ?? 0) +
    (slot.priHardRanks?.Q ?? 0) +
    (slot.priHardRanks?.T ?? 0) +
    (slot.priHardRanks?.U ?? 0);
  if (slot.mutexNode !== 'none' && priHardTotalForMutex >= 10) {
    const nodeDefId = `${slot.primaryMastery}.${slot.routeBranch}.${slot.mutexNode}`;
    const nodeDef = registry.byId.get(nodeDefId);
    if (nodeDef && nodeDef.effects.length > 0) {
      const nodeEffs: NormalizedEffectV3[] = nodeDef.effects.map(eff => ({
        ...eff,
        originHand: 'global',
      }));
      allEffects.push(...nodeEffs);
      sources.push({
        sourceUidOrId: nodeDefId,
        defId: nodeDefId,
        originHand: 'global',
        effects: nodeEffs,
      });
    }
  }

  allEffects.sort((a, b) => {
    const sc = compareCodePointsV3(a.sourceId, b.sourceId);
    return sc !== 0 ? sc : compareCodePointsV3(a.id, b.id);
  });

  // Enforce J13–18 per-element Facet caps (`同系刻面总增伤30穿透12`) in canonical effect order
  applyFacetGroupLimitsV3(allEffects);

  // Aggregate permanent stats
  let gearStr = 0;
  let gearDex = 0;
  let gearVit = 0;
  let gearEne = 0;
  let gearCmd = 0;
  let flatLife = 0;
  let incLife = 0;
  let flatMana = 0;
  let incMana = 0;
  let flatArmor = 0;
  let incArmor = 0;
  let flatWardCap = 0;
  let incWardCap = 0;
  let secondaryColorPiercePctPts = 0;
  let highestConvertedElemPiercePctPts = 0;

  const softRanks: Record<SkillSlotKeyV3 | 'all', number> = { P: 0, Q: 0, T: 0, U: 0, all: 0 };
  const resPctPts: Record<ElementV3, number> = { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  const bonusMaxResPctPts: Record<ElementV3, number> = { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  const personalPiercePctPts = zeroVec6();
  const activeSunders: Partial<Record<ElementV3, boolean>> = {};

  let physDrRatio = 0;
  let dodgeRatio = 0;
  let blockRatio = 0;
  let bonusCritChanceRatio = 0;
  let explicitCritCapRatio: number | undefined = undefined;
  let bonusCritDamageRatio = 0;
  let zeroCritGranted = false;
  let pierceChanceRatio = 0;
  let chargeRetentionRatio = 0;
  let costReductionRatio = 0;
  let damageSharingRatio = 0;
  let auraEffectRatio = 0;

  const speedsPctPts = {
    ias: 0,
    fcr: 0,
    fhr: 0,
    fbr: 0,
    frw: 0,
    deploy: 0,
    period: 0,
    cdRecovery: 0,
  };

  // Base armor from equipped armor pieces (including ethereal ×1.5 base multiplier!)
  for (const eqSlot of HERO_ACTIVE_EQUIP_SLOTS) {
    const uid = slot.equippedUids[eqSlot];
    if (!uid) continue;
    const item = snapshot.ledger[uid];
    if (!item || (item.durability && item.durability.current <= 0)) continue;
    const baseDef = registry.byId.get(item.baseId);
    if (baseDef?.baseMeta?.baseArmor) {
      const ethMult = item.flags.ethereal ? ETHEREAL_BASE_MULTIPLIER_V3 : 1.0;
      const isSuperiorArmor =
        item.quality === 'superior' ||
        (item.quality === 'runeword' &&
          typeof item.origin === 'string' &&
          item.origin.startsWith('runeword_superior:'));
      const supMult = isSuperiorArmor ? 1 + SUPERIOR_BONUS_PCT_PTS_V3 / 100 : 1.0;
      flatArmor += baseDef.baseMeta.baseArmor * ethMult * supMult;
    }
  }

  for (const eff of allEffects) {
    // Permanent self/team-aura effects (unconditional OR static `route_is` matching the hero's route)
    if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
    const isStaticActive =
      eff.condition.kind === 'always' ||
      (eff.condition.kind === 'route_is' && eff.condition.routeKey === activeRouteKey);
    if (!isStaticActive) continue;

    const ratioAsPctPts = eff.unit === 'pct_point' ? eff.rawValue : eff.normalizedValue * 100;
    switch (eff.key) {
      case 'str':
        gearStr += eff.normalizedValue;
        break;
      case 'dex':
        gearDex += eff.normalizedValue;
        break;
      case 'vit':
        gearVit += eff.normalizedValue;
        break;
      case 'ene':
        gearEne += eff.normalizedValue;
        break;
      case 'command':
        gearCmd += eff.normalizedValue;
        break;
      case 'life':
        if (eff.op === 'flat') flatLife += eff.normalizedValue;
        else if (eff.op === 'inc') incLife += eff.normalizedValue;
        break;
      case 'mana':
        if (eff.op === 'flat') flatMana += eff.normalizedValue;
        else if (eff.op === 'inc') incMana += eff.normalizedValue;
        break;
      case 'armor':
        if (eff.op === 'flat') flatArmor += eff.normalizedValue;
        else if (eff.op === 'inc') incArmor += eff.normalizedValue;
        break;
      case 'ward_cap':
        if (eff.op === 'flat') flatWardCap += eff.normalizedValue;
        else if (eff.op === 'inc') incWardCap += eff.normalizedValue;
        break;
      case 'soft_rank_P':
        softRanks.P += Math.floor(eff.normalizedValue);
        break;
      case 'soft_rank_Q':
        softRanks.Q += Math.floor(eff.normalizedValue);
        break;
      case 'soft_rank_T':
        softRanks.T += Math.floor(eff.normalizedValue);
        break;
      case 'soft_rank_U':
        softRanks.U += Math.floor(eff.normalizedValue);
        break;
      case 'soft_rank_all':
        softRanks.all += Math.floor(eff.normalizedValue);
        break;
      case 'res_all':
        for (const el of ELEMENT_ORDER_V3) resPctPts[el] += ratioAsPctPts;
        break;
      case 'max_res_all':
        for (const el of ELEMENT_ORDER_V3) bonusMaxResPctPts[el] += ratioAsPctPts;
        break;
      case 'phys_dr':
        if (eff.op !== 'cap') physDrRatio += eff.normalizedValue;
        break;
      case 'dodge':
        if (eff.op !== 'cap') dodgeRatio += eff.normalizedValue;
        break;
      case 'block':
        if (eff.op !== 'cap') blockRatio += eff.normalizedValue;
        break;
      case 'crit_chance':
        if (eff.op === 'cap') {
          explicitCritCapRatio = Math.max(explicitCritCapRatio ?? 0.75, eff.normalizedValue);
        } else {
          bonusCritChanceRatio += eff.normalizedValue;
        }
        break;
      case 'crit_damage':
        bonusCritDamageRatio += eff.normalizedValue;
        break;
      case 'zero_crit':
        if (eff.normalizedValue > 0) zeroCritGranted = true;
        break;
      case 'pierce_chance':
        if (eff.op !== 'cap') pierceChanceRatio += eff.normalizedValue;
        break;
      case 'charge_retention':
        if (eff.op !== 'cap') chargeRetentionRatio += eff.normalizedValue;
        break;
      case 'cost_reduction':
        if (eff.op !== 'cap') costReductionRatio += eff.normalizedValue;
        break;
      case 'damage_sharing':
        if (eff.op !== 'cap') damageSharingRatio += eff.normalizedValue;
        break;
      case 'aura_effect':
        auraEffectRatio += eff.normalizedValue;
        break;
      case 'secondary_color_pierce':
        secondaryColorPiercePctPts += ratioAsPctPts;
        break;
      case 'highest_converted_elem_pierce':
        highestConvertedElemPiercePctPts += ratioAsPctPts;
        break;
      case 'ias':
        speedsPctPts.ias += ratioAsPctPts;
        break;
      case 'fcr':
        speedsPctPts.fcr += ratioAsPctPts;
        break;
      case 'fhr':
        speedsPctPts.fhr += ratioAsPctPts;
        break;
      case 'fbr':
        speedsPctPts.fbr += ratioAsPctPts;
        break;
      case 'frw':
        speedsPctPts.frw += ratioAsPctPts;
        break;
      case 'deploy_speed':
        speedsPctPts.deploy += ratioAsPctPts;
        break;
      case 'period_speed':
        speedsPctPts.period += ratioAsPctPts;
        break;
      case 'cd_recovery':
        speedsPctPts.cdRecovery += ratioAsPctPts;
        break;
      default: {
        for (let i = 0; i < 6; i++) {
          const el = ELEMENT_ORDER_V3[i];
          if (eff.key === `res_${el}`) resPctPts[el] += ratioAsPctPts;
          else if (eff.key === `max_res_${el}`) bonusMaxResPctPts[el] += ratioAsPctPts;
          else if (eff.key === `pierce_${el}`) personalPiercePctPts[i] += ratioAsPctPts;
          else if (eff.key === `sunder_${el}` && eff.normalizedValue > 0) activeSunders[el] = true;
        }
      }
    }
  }

  const baseVitals = calcBaseVitalsAndSpellScaleV3(slot.level, slot.allocatedAttrs, {
    str: gearStr,
    dex: gearDex,
    vit: gearVit,
    ene: gearEne,
  });

  // ITEMS.md §作用域裁决: "生命、蓝、甲先加平值再乘1+同类百分比和"
  const maxLife = (baseVitals.baseLife + flatLife) * Math.max(0.01, 1 + incLife);
  const maxMana = (baseVitals.baseMana + flatMana) * Math.max(0, 1 + incMana);
  const armor = Math.max(0, flatArmor * Math.max(0, 1 + incArmor));

  const primaryTree = resolvePrimarySkillTreeV3(
    slot.level,
    slot.priHardRanks,
    softRanks,
    slot.mutexNode
  );

  const offHandItem = slot.equippedUids.off_hand ? snapshot.ledger[slot.equippedUids.off_hand] : undefined;
  const offHandBaseDef = offHandItem ? registry.byId.get(offHandItem.baseId) : undefined;
  const hasShieldEquipped =
    !(offHandItem?.durability && offHandItem.durability.current <= 0) &&
    offHandBaseDef?.baseMeta?.slotGroup === 'shield';

  // Permanent non-buff inputs for secondary transmutation (PAIRS.md: "不读临时增益、超上限作废值、其他转译及其产物")
  const playerCapsPreTransmute = resolveDefensiveAndUtilityCapsV3({
    maxLife,
    armor,
    enemyLevel: enemyLevelForArmorPreview,
    hasShield: hasShieldEquipped,
    zeroCritGranted,
    resistancesPctPts: resPctPts,
    bonusMaxResPctPts,
    physDrRatio,
    dodgeRatio,
    blockRatio,
    bonusCritChanceRatio,
    explicitCritCapRatio,
    bonusCritDamageRatio,
    pierceChanceRatio,
    chargeRetentionRatio,
    costReductionRatio,
    damageSharingRatio,
    flatWardCapBonus: flatWardCap,
    incWardCapRatio: incWardCap,
  });

  if (slot.secondaryMastery !== null && slot.secondaryMastery === slot.primaryMastery) {
    throw new Error(`[V3 SecondaryPool] Secondary mastery cannot equal primary mastery ("${slot.primaryMastery}")`);
  }
  const secondaryPool = resolveSecondaryPoolV3(
    slot.level,
    slot.primaryMastery,
    slot.level >= 10 ? slot.secondaryMastery : null,
    slot.secRouteBranch,
    slot.secHardRanks,
    primaryTree.totalHardPoints,
    {
      fcr_pct: Math.max(0, speedsPctPts.fcr),
      max_mana: maxMana,
      command: Math.max(0, gearCmd),
      ene: baseVitals.totalEne,
      max_life: maxLife,
      aura_effect_pct: Math.max(0, auraEffectRatio * 100),
      armor,
      deploy_speed_pct: Math.max(0, speedsPctPts.deploy),
      ias_pct: Math.max(0, speedsPctPts.ias),
      pierce_chance_pct: playerCapsPreTransmute.pierceChanceRatio * 100,
    }
  );

  // U48 (`uniq_inarius_band`): "副色穿透12"
  if (secondaryColorPiercePctPts > 0 && secondaryPool.secondaryElement !== null) {
    personalPiercePctPts[ELEMENT_INDEX_V3[secondaryPool.secondaryElement]] += secondaryColorPiercePctPts;
  }

  const mainHandItem = slot.equippedUids.main_hand ? snapshot.ledger[slot.equippedUids.main_hand] : undefined;
  const mainHandWeapon = buildWeaponHandStats(
    'main',
    mainHandItem,
    effectsByEquipSlot.main_hand ?? [],
    registry
  );
  const offHandWeapon = buildWeaponHandStats(
    'off',
    offHandItem,
    effectsByEquipSlot.off_hand ?? [],
    registry
  );

  const routePolarity: RoutePolarityV3 = slot.routePolarity ?? 'cold';

  // `uniq_wt3_nephalem_ring`: "最高伤系穿透18，以面板转换基础判定，平手按向量序"
  if (highestConvertedElemPiercePctPts > 0) {
    const kit = getRouteKitV3(slot.primaryMastery, slot.routeBranch);
    const panelSkill = primaryTree.slots.Q.unlocked && kit.skills.Q.baseSourceKind !== 'none'
      ? kit.skills.Q
      : kit.skills.P;
    const rawPanelVec = zeroVec6();
    if (panelSkill.baseSourceKind === 'weapon') {
      const wVec = computeWeaponHandVectorWV3(mainHandWeapon);
      for (let i = 0; i < 6; i++) rawPanelVec[i] = wVec[i] * Math.max(1, panelSkill.routeCoeff);
      if (rawPanelVec.every(v => v <= 0)) rawPanelVec[0] = 100;
    } else {
      let nativeEl: ElementV3 = panelSkill.tagProfile.nativeElements[0] ?? 'phys';
      if (activeRouteKey === 'storm_sorcery.B' && slot.mutexNode === 'R') {
        nativeEl = routePolarity;
      }
      rawPanelVec[ELEMENT_INDEX_V3[nativeEl]] =
        baseVitals.spellScaleS * Math.max(0.5, panelSkill.routeCoeff || 1);
    }

    const panelConvEntries: ConversionSourceEntryV3[] = [];
    for (const eff of allEffects) {
      if (eff.op !== 'convert' || !eff.fromElement || !eff.toElement) continue;
      if (eff.scope !== 'self' && eff.scope !== 'local_weapon' && eff.scope !== 'aura_team') continue;
      if (eff.scope === 'local_weapon' && eff.originHand === 'off') continue;
      const condOk =
        eff.condition.kind === 'always' ||
        (eff.condition.kind === 'route_is' && eff.condition.routeKey === activeRouteKey);
      if (!condOk) continue;
      panelConvEntries.push({
        effectId: eff.id,
        sourceId: eff.sourceId,
        from: eff.fromElement,
        to: eff.toElement,
        ratio: eff.normalizedValue,
      });
    }
    const panelConverted = convertDamageVector6V3(rawPanelVec, panelConvEntries, {
      enabledForActor: true,
      authorized: secondaryPool.secondaryElement !== null,
      targetElement: secondaryPool.secondaryElement,
      secondaryHardPoints: secondaryPool.totalHardH,
    }).converted;

    let bestIdx = 0;
    let bestVal = panelConverted[0];
    for (let i = 1; i < 6; i++) {
      // Strict `>` preserves vector-order `[物,火,冰,电,毒,魔]` on ties ("平手按向量序")!
      if (panelConverted[i] > bestVal + 1e-12) {
        bestVal = panelConverted[i];
        bestIdx = i;
      }
    }
    personalPiercePctPts[bestIdx] += highestConvertedElemPiercePctPts;
  }

  // Inject secondary resonance, P<->Q hard synergy & non-recursive secondary transmutation outputs as explicit provenance effects
  const compiledEffects: NormalizedEffectV3[] = [...allEffects];
  if (primaryTree.pFromQHardIncRatio > 0) {
    compiledEffects.push({
      id: 'mastery::pri_q_to_p_hard_synergy',
      key: 'dmg_all',
      scope: 'self',
      op: 'inc',
      rawValue: primaryTree.pFromQHardIncRatio * 100,
      normalizedValue: primaryTree.pFromQHardIncRatio,
      unit: 'ratio',
      condition: { kind: 'has_tag', tag: 'slot_P' },
      group: 'default',
      limit: null,
      sourceId: 'primary_hard_synergy',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: ['slot_P'],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }
  if (primaryTree.qFromPHardIncRatio > 0) {
    compiledEffects.push({
      id: 'mastery::pri_p_to_q_hard_synergy',
      key: 'dmg_all',
      scope: 'self',
      op: 'inc',
      rawValue: primaryTree.qFromPHardIncRatio * 100,
      normalizedValue: primaryTree.qFromPHardIncRatio,
      unit: 'ratio',
      condition: { kind: 'has_tag', tag: 'slot_Q' },
      group: 'default',
      limit: null,
      sourceId: 'primary_hard_synergy',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: ['slot_Q'],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }
  if (secondaryPool.secondaryElement && secondaryPool.resonanceBaseElemIncRatio > 0) {
    compiledEffects.push({
      id: `mastery::sec_resonance_${secondaryPool.secondaryElement}`,
      key: `dmg_${secondaryPool.secondaryElement}`,
      scope: 'self',
      op: 'inc',
      rawValue: secondaryPool.resonanceBaseElemIncRatio * 100,
      normalizedValue: secondaryPool.resonanceBaseElemIncRatio,
      unit: 'ratio',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: 'secondary_resonance',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  // Non-recursive post-input secondary transmutation effects (PAIRS.md §35点副池)
  let postTransmutePlayerCaps = playerCapsPreTransmute;
  const postTransmuteSpeedsPctPts = { ...speedsPctPts };
  if (secondaryPool.transmutationOutputKey && secondaryPool.transmutationValue > 0) {
    const tv = secondaryPool.transmutationValue;
    switch (secondaryPool.transmutationOutputKey) {
      case 'elem_trigger_chance_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_1A_elem_trigger_chance',
            key: 'elem_trigger_chance',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'flat_cold_and_fire_each':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_1B_flat_cold',
            key: 'flat_generic_cold',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
          }),
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_1B_flat_fire',
            key: 'flat_generic_fire',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
          })
        );
        break;
      case 'summon_ias_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_2A_summon_ias',
            key: 'summon_ias',
            scope: 'summon',
            op: 'inc',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'poison_chance_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_2B_poison_chance',
            key: 'poison_chance',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'melee_flat_phys':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_4A_melee_flat_phys',
            key: 'flat_attack_phys',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
            condition: { kind: 'has_tag', tag: 'melee' },
          })
        );
        break;
      case 'slam_flat_fire':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_4B_slam_flat_fire',
            key: 'flat_attack_fire',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
            condition: { kind: 'has_tag', tag: 'slam' },
          })
        );
        break;
      case 'spell_flat_magic':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_5A_spell_flat_magic',
            key: 'flat_spell_magic',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
          })
        );
        break;
      case 'reflect_flat_phys':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_5B_reflect_flat_phys',
            key: 'reflect_phys',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
          })
        );
        break;
      case 'charge_retention_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_6B_charge_retention',
            key: 'charge_retention',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        postTransmutePlayerCaps = resolveDefensiveAndUtilityCapsV3({
          maxLife,
          armor,
          enemyLevel: enemyLevelForArmorPreview,
          hasShield: hasShieldEquipped,
          zeroCritGranted,
          resistancesPctPts: resPctPts,
          bonusMaxResPctPts,
          physDrRatio,
          dodgeRatio,
          blockRatio,
          bonusCritChanceRatio,
          explicitCritCapRatio,
          bonusCritDamageRatio,
          pierceChanceRatio,
          chargeRetentionRatio: chargeRetentionRatio + tv / 100,
          costReductionRatio,
          damageSharingRatio,
          flatWardCapBonus: flatWardCap,
          incWardCapRatio: incWardCap,
        });
        break;
      case 'split_proj_inc_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_7B_split_inc',
            key: 'dmg_split',
            scope: 'self',
            op: 'inc',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'pack_assist_inc_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_8B_pack_assist_inc',
            key: 'dmg_summon',
            scope: 'summon',
            op: 'inc',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'cd_recovery_pct_pts':
        postTransmuteSpeedsPctPts.cdRecovery += tv;
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_3A_cd_recovery',
            key: 'cd_recovery',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'ward_on_paid_flat':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_3B_ward_on_paid',
            key: 'ward_on_paid_flat',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'point',
          })
        );
        break;
      case 'hit_trigger_chance_pct_pts':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_6A_hit_trigger_chance',
            key: 'hit_trigger_chance',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
      case 'projectile_chain_count':
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_7A_chain_count',
            key: 'chain_count',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv,
            unit: 'count',
          })
        );
        break;
      case 'field_period_speed_pct_pts':
        postTransmuteSpeedsPctPts.period += tv;
        compiledEffects.push(
          makeSynthesizedTransmuteEffect({
            id: 'mastery::sec_transmute_8A_field_period_speed',
            key: 'period_speed',
            scope: 'self',
            op: 'flat',
            rawValue: tv,
            normalizedValue: tv / 100,
            unit: 'pct_point',
          })
        );
        break;
    }
  }

  const summonFormation: SummonFormationPreferenceV3 = slot.summonFormation ?? 'legion';

  const equipFingerprint = HERO_ACTIVE_EQUIP_SLOTS.map(s => {
    const uid = slot.equippedUids[s];
    const it = uid ? snapshot.ledger[uid] : null;
    if (!it) return `${s}:empty`;
    const socFp = it.sockets
      .map(cUid => {
        if (!cUid) return '_';
        const c = snapshot.ledger[cUid];
        return c ? `${c.uid}@${c.revision}` : `${cUid}@missing`;
      })
      .join(',');
    const durTag = it.durability && it.durability.current <= 0 ? ':broken' : '';
    return `${s}:${it.uid}@${it.revision}${durTag}[${socFp}]`;
  }).join('|');

  const charmFingerprint =
    slot.activeCharmPlacements && slot.activeCharmPlacements.length > 0
      ? `::charms[${slot.activeCharmPlacements
          .map(p => `${p.uid}@${p.col},${p.row}x${p.height}:${bagUidSet.has(p.uid) ? 1 : 0}`)
          .join(',')}]`
      : '';

  const cacheKey =
    [
      snapshot.domain,
      slot.slotId,
      `L${slot.level}`,
      `A${slot.allocatedAttrs.str}.${slot.allocatedAttrs.dex}.${slot.allocatedAttrs.vit}.${slot.allocatedAttrs.ene}`,
      `${slot.primaryMastery}:${slot.routeBranch}:${slot.mutexNode}:${routePolarity}:${summonFormation}`,
      `${slot.secondaryMastery ?? 'none'}:${slot.secRouteBranch}`,
      `P${slot.priHardRanks.P}Q${slot.priHardRanks.Q}T${slot.priHardRanks.T}U${slot.priHardRanks.U}`,
      `r${slot.secHardRanks.r}t${slot.secHardRanks.t}k${slot.secHardRanks.k}`,
      equipFingerprint,
      slot.currentMapId,
      registry.contentRev,
      registry.contentDigestSha256.slice(0, 16),
    ].join('::') + charmFingerprint;

  const compiledDigestSha256 = sha256HexV3(
    canonicalizeJsonV3({
      domain: snapshot.domain,
      slotId: slot.slotId,
      level: slot.level,
      routePolarity,
      summonFormation,
      attributes: {
        str: baseVitals.totalStr,
        dex: baseVitals.totalDex,
        vit: baseVitals.totalVit,
        ene: baseVitals.totalEne,
        command: Math.max(0, gearCmd),
      },
      maxLife,
      maxMana,
      armor,
      primaryTree,
      secondaryPool,
      mainHandWeapon,
      offHandWeapon,
      speedsPctPts: postTransmuteSpeedsPctPts,
      personalPiercePctPts,
      activeSunders,
      playerCaps: postTransmutePlayerCaps,
      effects: compiledEffects,
      contentDigest: registry.contentDigestSha256,
    })
  );

  return {
    cacheKey,
    compiledDigestSha256,
    domain: snapshot.domain,
    slotId: slot.slotId,
    snapshotRev: snapshot.rev,
    contentRev: registry.contentRev,
    quarantined: quarantineReasons.length > 0,
    quarantineReasons,
    primaryMastery: slot.primaryMastery,
    secondaryMastery: slot.secondaryMastery,
    routeBranch: slot.routeBranch,
    secRouteBranch: slot.secRouteBranch,
    routePolarity,
    summonFormation,
    level: slot.level,
    attributes: {
      str: baseVitals.totalStr,
      dex: baseVitals.totalDex,
      vit: baseVitals.totalVit,
      ene: baseVitals.totalEne,
      command: Math.max(0, gearCmd),
    },
    maxLife,
    maxMana,
    armor,
    flatArmor,
    incArmorRatio: incArmor,
    spellScaleS: baseVitals.spellScaleS,
    primaryTree,
    secondaryPool,
    mainHandWeapon,
    offHandWeapon,
    hasShieldEquipped,
    speedsPctPts: postTransmuteSpeedsPctPts,
    personalPiercePctPts,
    activeSunders,
    playerCaps: postTransmutePlayerCaps,
    effects: compiledEffects,
    sources,
  };
}

/**
 * Single shared execution path for both Tooltip/Character Preview and Live Combat Hit
 * (ARCHITECTURE.md §拆旧账: "装备预览与命中同源")
 */
export function evaluateCompiledSkillHitV3(params: {
  compiled: CompiledCharacterSheetV3;
  skillSlot: SkillSlotKeyV3;
  actionId: string;
  tagProfile: ActionTagProfileV3;
  routeCoeff: number;
  addedDamageEffectiveness: number;
  segmentWeight?: number;
  hand?: 'main' | 'off';
  speedDriver?: ActionSpeedDriverV3;
  flatFrameDelta?: number;
  target: SingleDamageInstanceInputV3['target'];
  frame?: number;
  conditionContext?: Partial<ConditionEvalContextV3>;
  rolls?: SingleDamageInstanceInputV3['rolls'];
}): {
  actionFrames: number;
  hitResult: SingleDamageInstanceResultV3;
} {
  const { compiled } = params;
  if (compiled.quarantined) {
    throw new Error(
      `[V3 SettlementBlocked] Quarantined character "${compiled.slotId}" cannot execute settlement: ${compiled.quarantineReasons.join(', ')}`
    );
  }
  const slotMeta = compiled.primaryTree.slots[params.skillSlot];
  if (!slotMeta.unlocked) {
    throw new Error(`[V3 SettlementBlocked] Skill slot ${params.skillSlot} is not unlocked`);
  }

  const hand = params.hand ?? 'main';
  const handStats = hand === 'off' ? compiled.offHandWeapon : compiled.mainHandWeapon;
  const driver: ActionSpeedDriverV3 =
    params.speedDriver ?? (params.tagProfile.mode === 'spell' ? 'fcr_normal' : 'ias');
  const speedPctPts =
    driver === 'ias'
      ? compiled.speedsPctPts.ias
      : driver === 'deploy'
        ? compiled.speedsPctPts.deploy
        : compiled.speedsPctPts.fcr;
  const baseFrames = driver === 'ias' ? handStats.baseFrames : undefined;

  let extraFlatFrameDelta = params.flatFrameDelta ?? 0;
  for (const eff of compiled.effects) {
    if (eff.key === 'action_frame_delta' && eff.op === 'flat') {
      if (
        eff.condition.kind === 'has_tag' &&
        (params.tagProfile.forms.includes(eff.condition.tag as any) ||
          params.tagProfile.mode === eff.condition.tag)
      ) {
        extraFlatFrameDelta += eff.normalizedValue;
      } else if (eff.condition.kind === 'always') {
        extraFlatFrameDelta += eff.normalizedValue;
      }
    }
  }

  const actionFrames = calcActionFramesV3({
    driver,
    baseFrames,
    speedPctPts,
    flatFrameDelta: extraFlatFrameDelta,
  });

  // Add native secondary resonance bonus (+0.5%/r) if skill natively includes secondaryElement BEFORE gear conversion
  const extraEffects: NormalizedEffectV3[] = [...compiled.effects];
  const secEl = compiled.secondaryPool.secondaryElement;
  if (
    secEl &&
    compiled.secondaryPool.resonanceMatchingNativeExtraIncRatio > 0 &&
    params.tagProfile.nativeElements.includes(secEl)
  ) {
    extraEffects.push({
      id: `mastery::sec_native_match_${secEl}`,
      key: `dmg_${secEl}`,
      scope: 'self',
      op: 'inc',
      rawValue: compiled.secondaryPool.resonanceMatchingNativeExtraIncRatio * 100,
      normalizedValue: compiled.secondaryPool.resonanceMatchingNativeExtraIncRatio,
      unit: 'ratio',
      condition: { kind: 'always' },
      group: 'default',
      limit: null,
      sourceId: 'secondary_resonance_native_match',
      refId: null,
      fromElement: null,
      toElement: null,
      matchTags: [],
      icdFrames: null,
      cooldownFrames: null,
      originHand: 'global',
    });
  }

  const tagProfileWithSlot: ActionTagProfileV3 = {
    ...params.tagProfile,
    extraTags: [...(params.tagProfile.extraTags || []), `slot_${params.skillSlot}`],
  };

  const baseSource: SingleDamageInstanceInputV3['baseSource'] =
    params.tagProfile.mode === 'spell'
      ? {
          kind: 'spell',
          spellScaleS: compiled.spellScaleS,
          element: params.tagProfile.nativeElements[0] ?? 'magic',
          routeCoeff: params.routeCoeff,
        }
      : {
          kind: 'weapon',
          handStats,
          routeCoeff: params.routeCoeff,
        };

  const hitResult = evaluateSingleDamageInstanceV3({
    frame: params.frame ?? 0,
    actorId: `hero:${compiled.slotId}`,
    ownerId: `hero:${compiled.slotId}`,
    actorLevel: compiled.level,
    isHeroDirectActor: true,
    actionId: params.actionId,
    tagProfile: tagProfileWithSlot,
    baseSource,
    effectiveSlvl: slotMeta.effectiveSlvl,
    addedDamageEffectiveness: params.addedDamageEffectiveness,
    segmentWeight: params.segmentWeight ?? 1,
    effects: extraEffects,
    attributes: {
      str: compiled.attributes.str,
      dex: compiled.attributes.dex,
      ene: compiled.attributes.ene,
    },
    subConversion: {
      enabledForActor: true,
      authorized: compiled.secondaryPool.secondaryElement !== null,
      targetElement: compiled.secondaryPool.secondaryElement,
      secondaryHardPoints: compiled.secondaryPool.totalHardH,
    },
    activeSunders: compiled.activeSunders,
    actorPersonalPiercePctPts: compiled.personalPiercePctPts,
    target: params.target,
    conditionContext: {
      routeKey: `${compiled.primaryMastery}.${compiled.routeBranch}`,
      mutexNode: compiled.primaryTree.activeMutexNode,
      ...(params.conditionContext || {}),
    },
    rolls: params.rolls,
  });

  return { actionFrames, hitResult };
}

export function getElementIndexV3(el: ElementV3): number {
  return ELEMENT_INDEX_V3[el];
}
