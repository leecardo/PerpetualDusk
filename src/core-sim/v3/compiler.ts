/**
 * V3 Immutable Snapshot Compiler (`compile(snapshot, contentRev)`) (`src/core-sim/v3/compiler.ts`)
 * Implements ARCHITECTURE.md §契约, PAIRS.md §35点副池, & ITEMS.md §48家族 / §作用域裁决:
 *  - Compiles immutable provenance ledger, weapon hand profiles, point pools, vitals, speeds, and caps
 *  - Acyclic sequential equipment requirement solver ("需求不读该物本身，整套按可依次满足顺序校验，循环撑属性拒绝")
 *  - Non-recursive secondary transmutation injection across all 16 `8×2` branches ("只读原始合规属性，不读转译产物")
 *  - Missing definitions quarantine the slot and block combat settlement without swallowing items
 *  - Cache key binds domain/slot/hero/items/loadout/map/contentRev; localized displayName excluded from digest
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
  evaluateSingleDamageInstanceV3,
  SingleDamageInstanceInputV3,
  SingleDamageInstanceResultV3,
  WeaponHandStatsV3,
  zeroVec6,
} from './combatMath';
import { canonicalizeJsonV3, compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import { ConditionEvalContextV3, DefinitionRegistryV3 } from './definitions';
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

function extractItemFlatAttributes(
  item: ItemInstanceV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3,
  visited = new Set<string>()
): { str: number; dex: number; vit: number; ene: number } {
  const out = { str: 0, dex: 0, vit: 0, ene: 0 };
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

  addFromDef(item.baseId);
  if (item.defId !== item.baseId) addFromDef(item.defId);
  for (const r of [...item.implicit, ...item.fixed, ...item.rolls]) {
    addFromDef(r.affixDefId, r.rawValue);
  }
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
  return out;
}

/**
 * Acyclic sequential equipment requirement solver per ITEMS.md §48家族:
 * "需求不读该物本身，整套按可依次满足顺序校验，循环撑属性拒绝"
 */
export function verifyAcyclicEquipmentRequirementsV3(
  slot: CharacterSlotV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3
): EquipmentRequirementCheckResultV3 {
  const baseAttrs = {
    str: 10 + (slot.allocatedAttrs.str || 0),
    dex: 10 + (slot.allocatedAttrs.dex || 0),
    vit: 10 + (slot.allocatedAttrs.vit || 0),
    ene: 10 + (slot.allocatedAttrs.ene || 0),
  };

  const candidates: Array<{
    equipSlot: EquipSlotV3;
    item: ItemInstanceV3;
    reqLevel: number;
    reqAttr?: { stat: 'str' | 'dex' | 'ene'; value: number };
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
    candidates.push({
      equipSlot: eqSlot,
      item,
      reqLevel,
      reqAttr: baseDef.baseMeta?.reqAttr,
      bonusAttrs: extractItemFlatAttributes(item, ledger, registry),
    });
  }

  if (unsatisfied.length > 0) {
    return { valid: false, satisfiedOrderUids: [], unsatisfiedItems: unsatisfied };
  }

  const curAttrs = { ...baseAttrs };
  const remaining = [...candidates];
  const satisfiedOrderUids: string[] = [];

  // Iteratively equip any item whose requirement is met WITHOUT reading its own bonus
  let progressed = true;
  while (progressed && remaining.length > 0) {
    progressed = false;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const req = cand.reqAttr;
      const ok = !req || curAttrs[req.stat] >= req.value;
      if (ok) {
        satisfiedOrderUids.push(cand.item.uid);
        curAttrs.str += cand.bonusAttrs.str;
        curAttrs.dex += cand.bonusAttrs.dex;
        curAttrs.vit += cand.bonusAttrs.vit;
        curAttrs.ene += cand.bonusAttrs.ene;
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
  equipSlot: EquipSlotV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3,
  missingDefsOut: string[]
): NormalizedEffectV3[] {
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

  pushFromDef(item.baseId, `${item.uid}:base`);
  if (item.defId !== item.baseId) {
    pushFromDef(item.defId, `${item.uid}:def`);
  }
  item.implicit.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:imp${idx}`, r.rawValue));
  item.fixed.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:fix${idx}`, r.rawValue));
  item.rolls.forEach((r, idx) => pushFromDef(r.affixDefId, `${item.uid}:roll${idx}`, r.rawValue));

  // Socketed child items in socket order
  item.sockets.forEach((childUid, sIdx) => {
    if (!childUid) return;
    const child = ledger[childUid];
    if (!child) {
      missingDefsOut.push(`${item.uid}:missing_socket_child:${childUid}`);
      return;
    }
    pushFromDef(child.defId, `${item.uid}:soc${sIdx}:${child.uid}`);
    child.rolls.forEach((r, rIdx) =>
      pushFromDef(r.affixDefId, `${item.uid}:soc${sIdx}:${child.uid}:r${rIdx}`, r.rawValue)
    );
  });

  return collected;
}

function buildWeaponHandStats(
  hand: 'main' | 'off',
  item: ItemInstanceV3 | undefined,
  itemEffects: readonly NormalizedEffectV3[],
  registry: DefinitionRegistryV3
): WeaponHandStatsV3 {
  if (!item) {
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

  let physBase = bm?.basePhysDamage ?? 0;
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

  const quarantineReasons: string[] = [...(slot.quarantinedReasons || [])];
  const missingDefs: string[] = [];
  const sources: CompiledSourceEntryV3[] = [];
  const allEffects: NormalizedEffectV3[] = [];
  const effectsByEquipSlot: Partial<Record<EquipSlotV3, NormalizedEffectV3[]>> = {};

  for (const eqSlot of HERO_ACTIVE_EQUIP_SLOTS) {
    const uid = slot.equippedUids[eqSlot];
    if (!uid) continue;
    const item = snapshot.ledger[uid];
    if (!item) {
      quarantineReasons.push(`MISSING_LEDGER_ITEM:${eqSlot}:${uid}`);
      continue;
    }
    const effs = materializeItemEffects(item, eqSlot, snapshot.ledger, registry, missingDefs);
    effectsByEquipSlot[eqSlot] = effs;
    allEffects.push(...effs);
    sources.push({
      sourceUidOrId: item.uid,
      defId: item.defId,
      originHand: eqSlot === 'main_hand' ? 'main' : eqSlot === 'off_hand' ? 'off' : 'global',
      effects: effs,
    });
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

  // Base armor from equipped armor pieces
  for (const eqSlot of HERO_ACTIVE_EQUIP_SLOTS) {
    const uid = slot.equippedUids[eqSlot];
    if (!uid) continue;
    const item = snapshot.ledger[uid];
    if (!item) continue;
    const baseDef = registry.byId.get(item.baseId);
    if (baseDef?.baseMeta?.baseArmor) {
      flatArmor += baseDef.baseMeta.baseArmor;
    }
  }

  for (const eff of allEffects) {
    // Only permanent self/team-aura effects contribute to the hero's static compiled sheet;
    // conditional and summon/trap/mercenary/enemy effects stay in `effects` for scoped/dynamic evaluation.
    if (eff.scope !== 'self' && eff.scope !== 'aura_team') continue;
    if (eff.condition.kind !== 'always') continue;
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
  const hasShieldEquipped = offHandBaseDef?.baseMeta?.slotGroup === 'shield';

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

  const secondaryPool = resolveSecondaryPoolV3(
    slot.level,
    slot.primaryMastery,
    slot.secondaryMastery,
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
      // Uses capped pierce so over-cap discarded overflow is NOT fed into transmutation!
      pierce_chance_pct: playerCapsPreTransmute.pierceChanceRatio * 100,
    }
  );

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
      case 'flat_cold_and_fire_each': // 1B: 法力上限×.03→冰火点伤各/30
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
      case 'summon_ias_pct_pts': // 2A: 统御×.4→召唤攻速/25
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
      case 'poison_chance_pct_pts': // 2B: 统御×.3→施毒几率/25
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
      case 'melee_flat_phys': // 4A: 最大血×.01→近战点伤/45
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
      case 'slam_flat_fire': // 4B: 最大血×.025→重击点伤/100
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
      case 'spell_flat_magic': // 5A: 光环效果×.6→法术魔点伤/40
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
      case 'reflect_flat_phys': // 5B: 护甲×.005→反伤/100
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
      case 'charge_retention_pct_pts': // 6B: IAS×.2→保球率点/12 (subject to 85% cap!)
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
      case 'split_proj_inc_pct_pts': // 7B: 穿刺率×.25→分裂子弹增伤/25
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
      case 'pack_assist_inc_pct_pts': // 8B: 统御×.5→兽群协击普通增伤/30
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
      case 'cd_recovery_pct_pts': // 3A: FCR×.15→冷却恢复/20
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
      case 'field_period_speed_pct_pts': // 8A: 统御×.3→持续场周期速/20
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
      // Note: 1A (`elem_trigger_chance_pct_pts`), 3B (`ward_on_paid_flat`),
      // 6A (`hit_trigger_chance_pct_pts`), and 7A (`projectile_chain_count`)
      // are consumed directly from `secondaryPool` in combat runtime & preview!
    }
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
    return `${s}:${it.uid}@${it.revision}[${socFp}]`;
  }).join('|');

  const cacheKey = [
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
  ].join('::');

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

  const actionFrames = calcActionFramesV3({
    driver,
    baseFrames,
    speedPctPts,
    flatFrameDelta: params.flatFrameDelta ?? 0,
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
