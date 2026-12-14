/**
 * V3 Intent -> Plan -> Atomic Commit Engine (`src/core-sim/v3/intentEngine.ts`)
 * Implements ARCHITECTURE.md §契约:
 *  - `Intent{domain, slot, expectedRev, commandId, kind, args}`
 *  - Validates domain, liveness, safe state, revision (`STALE`), capability, ownership (`OCCUPIED`), cost (`COST`), capacity (`FULL`)
 *  - Plans on an isolated read-only snapshot clone: zero RNG cursor consumption, zero history mutation, zero unlocks
 *  - Re-validates on commit and delegates atomic write to `IV3DomainStoragePort`
 */

import { verifyAcyclicEquipmentRequirementsV3 } from './compiler';
import { DefinitionRegistryV3 } from './definitions';
import { validateRouteEquipmentLegalityV3 } from './masteryRoutes';
import { calcBaseVitalsAndSpellScaleV3, resolvePrimarySkillTreeV3, resolveSecondaryPoolV3 } from './pointsAndPools';
import {
  deepCloneV3,
  freezeExpertCharacterOnDeathV3,
  signDomainSnapshotV3,
  validateDomainSnapshotV3,
} from './saveProtocol';
import {
  CharacterSlotV3,
  DomainIdV3,
  DomainSnapshotV3,
  EquipSlotV3,
  IntentCommitResultV3,
  IntentErrorCodeV3,
  IntentFailureV3,
  isIntentFailureV3,
  IntentPlanResultV3,
  IntentPlanV3,
  IntentV3,
  MasteryIdV3,
  MutexNodeChoiceV3,
  RouteBranchV3,
  RoutePolarityV3,
  SkillSlotKeyV3,
  SummonFormationPreferenceV3,
} from './types';

export interface IV3DomainStoragePort {
  readonly kind: string;
  readonly persistent: boolean;
  readonly persistenceNotice: string | null;
  readonly isReadOnly: boolean;
  loadDomainSnapshot(accountId: string, domain: DomainIdV3): Promise<{
    status: 'ok' | 'empty' | 'readonly_recovery';
    snapshot: DomainSnapshotV3 | null;
    backupSnapshot: DomainSnapshotV3 | null;
    reason?: string;
  }>;
  commitDomainSnapshot(
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<
    | { ok: true; committedRev: number; snapshot: DomainSnapshotV3 }
    | IntentFailureV3
  >;
}

function makeFailure(
  code: IntentErrorCodeV3,
  field: string,
  required: unknown,
  actual: unknown,
  reason: string
): IntentFailureV3 {
  return { ok: false, code, field, required, actual, reason };
}

const HARD_EQUIP_REJECT_CODES = new Set([
  'OFFHAND_ALONE_NO_MAINHAND',
  'TWO_HANDED_BLOCKS_OFFHAND',
  'QUIVER_INCOMPATIBLE_MAINHAND',
  'DUAL_WIELD_UNAUTHORIZED',
  'MULTIPLE_FULL_REPLACEMENTS',
  'REPLACE_CONFLICTS_WITH_HARD_ACTION_CONDITION',
]);

function isSlotGroupCompatibleWithEquipSlot(slotGroup: string, eqSlot: EquipSlotV3): boolean {
  switch (eqSlot) {
    case 'main_hand':
      return slotGroup === 'weapon_1h' || slotGroup === 'weapon_2h';
    case 'off_hand':
      return (
        slotGroup === 'weapon_1h' ||
        slotGroup === 'shield' ||
        slotGroup === 'quiver' ||
        slotGroup === 'caster_offhand'
      );
    case 'armor':
      return slotGroup === 'armor';
    case 'helm':
      return slotGroup === 'helm';
    case 'gloves':
      return slotGroup === 'gloves';
    case 'boots':
      return slotGroup === 'boots';
    case 'belt':
      return slotGroup === 'belt';
    case 'amulet':
      return slotGroup === 'amulet';
    case 'ring_1':
    case 'ring_2':
      return slotGroup === 'ring';
    default:
      return true;
  }
}

function validateEquippedHoldingAndReplacementV3(
  sl: CharacterSlotV3,
  ledger: DomainSnapshotV3['ledger'],
  registry: DefinitionRegistryV3
): IntentFailureV3 | null {
  for (const [eqSlot, uid] of Object.entries(sl.equippedUids)) {
    if (!uid) continue;
    const item = ledger[uid];
    if (!item) continue;
    const baseMeta = registry.byId.get(item.baseId)?.baseMeta;
    if (baseMeta && !isSlotGroupCompatibleWithEquipSlot(baseMeta.slotGroup, eqSlot as EquipSlotV3)) {
      return makeFailure(
        'ILLEGAL',
        `equippedUids.${eqSlot}`,
        `compatible_slot_group_for_${eqSlot}`,
        baseMeta.slotGroup,
        `Item "${uid}" (${baseMeta.slotGroup}) cannot be equipped in slot ${eqSlot}`
      );
    }
  }
  const legality = validateRouteEquipmentLegalityV3({
    primaryMastery: sl.primaryMastery,
    routeBranch: sl.routeBranch,
    mutexNode: sl.mutexNode,
    equippedUids: sl.equippedUids,
    ledger,
    registry,
  });
  const blocking = legality.violations.find(v => HARD_EQUIP_REJECT_CODES.has(v.code));
  if (blocking) {
    return makeFailure(
      'ILLEGAL',
      blocking.equipSlot === 'global' ? 'equippedUids' : `equippedUids.${blocking.equipSlot}`,
      'legal_route_equipment_holding',
      blocking.code,
      blocking.detail
    );
  }
  return null;
}

interface InternalSimulationOutcome {
  ok: true;
  plan: IntentPlanV3;
  mutatedSnapshot: DomainSnapshotV3;
}

function simulateIntentOnClone(
  currentSnapshot: DomainSnapshotV3,
  intent: IntentV3<any>,
  registry: DefinitionRegistryV3
): InternalSimulationOutcome | IntentFailureV3 {
  if (intent.domain !== currentSnapshot.domain) {
    return makeFailure(
      'DOMAIN',
      'intent.domain',
      currentSnapshot.domain,
      intent.domain,
      `Cross-domain intent rejected (snapshot domain=${currentSnapshot.domain}, intent domain=${intent.domain})`
    );
  }
  if (intent.expectedRev !== currentSnapshot.rev) {
    return makeFailure(
      'STALE',
      'intent.expectedRev',
      currentSnapshot.rev,
      intent.expectedRev,
      `Revision mismatch: expected ${intent.expectedRev}, current is ${currentSnapshot.rev}`
    );
  }

  const next = deepCloneV3(currentSnapshot);
  const preconditions: string[] = [`domain=${next.domain}`, `expectedRev=${intent.expectedRev}`];
  const deltas: string[] = [];
  const risks: string[] = [];
  const reasons: string[] = [];
  let goldCost = 0;
  const matCosts: Record<string, number> = {};

  const requireActiveAliveSlot = (slotId: string | null): CharacterSlotV3 | IntentFailureV3 => {
    if (!slotId || !next.slots[slotId]) {
      return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', slotId, 'Character slot does not exist');
    }
    const sl = next.slots[slotId];
    if (sl.frozenByExpertDeath) {
      return makeFailure(
        'UNSAFE',
        `slots.${slotId}.frozenByExpertDeath`,
        false,
        true,
        'Fallen expert character is permanently frozen'
      );
    }
    return sl;
  };

  switch (intent.kind) {
    case 'create_slot': {
      const { slotId, heroName, primaryMastery, secondaryMastery, level = 1 } = intent.args || {};
      if (typeof slotId !== 'string' || !/^[a-zA-Z0-9_:-]+$/.test(slotId)) {
        return makeFailure('ILLEGAL', 'args.slotId', 'ascii_slot_id', slotId, 'Invalid slotId');
      }
      if (next.slots[slotId]) {
        return makeFailure('OCCUPIED', 'args.slotId', 'unused_slot_id', slotId, `Slot "${slotId}" already exists`);
      }
      if (!primaryMastery) {
        return makeFailure('ILLEGAL', 'args.primaryMastery', 'MasteryIdV3', primaryMastery, 'Missing primaryMastery');
      }
      if (secondaryMastery && secondaryMastery === primaryMastery) {
        return makeFailure('ILLEGAL', 'args.secondaryMastery', `!= ${primaryMastery}`, secondaryMastery, 'Duplicate mastery');
      }
      const newSlot: CharacterSlotV3 = {
        slotId,
        heroName: typeof heroName === 'string' && heroName.trim() ? heroName.trim() : slotId,
        level,
        xp: 0,
        primaryMastery: primaryMastery as MasteryIdV3,
        secondaryMastery: (secondaryMastery as MasteryIdV3 | null) ?? null,
        routeBranch: 'A',
        secRouteBranch: 'A',
        mutexNode: 'none',
        allocatedAttrs: { str: 0, dex: 0, vit: 0, ene: 0 },
        priHardRanks: { P: 0, Q: 0, T: 0, U: 0 },
        secHardRanks: { r: 0, t: 0, k: 0 },
        equippedUids: {},
        bagUids: [],
        stagingUids: [],
        groundUids: [],
        bagCapacity: 40,
        stagingCapacity: 20,
        loadouts: [],
        atSafeZone: true,
        frozenByExpertDeath: false,
        quarantinedReasons: [],
        currentMapId: 'camp_act1',
      };
      next.slots[slotId] = newSlot;
      deltas.push(`create_slot:${slotId}`);
      break;
    }

    case 'allocate_points': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const {
        allocatedAttrs,
        priHardRanks,
        secHardRanks,
        mutexNode,
        routeBranch,
        secRouteBranch,
        secondaryMastery,
        routePolarity,
        summonFormation,
      } = intent.args || {};

      if (secondaryMastery !== undefined) {
        sl.secondaryMastery = secondaryMastery as MasteryIdV3 | null;
      }
      const routeChanged = Boolean(routeBranch && routeBranch !== sl.routeBranch);
      if (routeBranch) {
        sl.routeBranch = routeBranch as RouteBranchV3;
        // ROUTES.md §互斥节点: "切路清旧节点和专用资源，不白送新资源"
        if (routeChanged && mutexNode === undefined) {
          sl.mutexNode = 'none';
        }
      }
      if (secRouteBranch) sl.secRouteBranch = secRouteBranch as RouteBranchV3;
      if (allocatedAttrs) sl.allocatedAttrs = { ...sl.allocatedAttrs, ...allocatedAttrs };
      if (priHardRanks) sl.priHardRanks = { ...sl.priHardRanks, ...priHardRanks };
      if (secHardRanks) sl.secHardRanks = { ...sl.secHardRanks, ...secHardRanks };
      if (mutexNode !== undefined) sl.mutexNode = mutexNode as MutexNodeChoiceV3;
      if (routePolarity !== undefined) sl.routePolarity = routePolarity as RoutePolarityV3;
      if (summonFormation !== undefined) sl.summonFormation = summonFormation as SummonFormationPreferenceV3;

      try {
        calcBaseVitalsAndSpellScaleV3(sl.level, sl.allocatedAttrs);
        const priTree = resolvePrimarySkillTreeV3(sl.level, sl.priHardRanks, {}, sl.mutexNode);
        resolveSecondaryPoolV3(
          sl.level,
          sl.primaryMastery,
          sl.secondaryMastery,
          sl.secRouteBranch,
          sl.secHardRanks,
          priTree.totalHardPoints
        );
      } catch (e: any) {
        return makeFailure('ILLEGAL', 'args.points', 'reachable_v3_point_budget', intent.args, e?.message || 'Illegal point allocation');
      }
      const holdErrOnPoints = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry);
      if (holdErrOnPoints) return holdErrOnPoints;
      deltas.push(`allocate_points:${sl.slotId}`);
      break;
    }

    case 'equip_item': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { uid, equipSlot } = intent.args as { uid: string; equipSlot: EquipSlotV3 };
      const item = next.ledger[uid];
      if (!item) {
        return makeFailure('ILLEGAL', 'args.uid', 'existing_item_uid', uid, `Item "${uid}" does not exist`);
      }
      if (item.flags.frozenHeritage) {
        return makeFailure('UNSAFE', 'args.uid', 'unfrozen_item', uid, `Item "${uid}" is frozen expert heritage`);
      }
      // Verify ownership: item must be in shared stash or in THIS character's bag
      const loc = item.location;
      const accessible =
        loc.kind === 'stash' ||
        (loc.kind === 'bag' && loc.slotId === sl.slotId) ||
        (loc.kind === 'equipped' && loc.slotId === sl.slotId);
      if (!accessible) {
        return makeFailure(
          'OCCUPIED',
          'args.uid',
          `stash|bag:${sl.slotId}`,
          loc,
          `Item "${uid}" is currently occupied by another slot or container`
        );
      }
      if (loc.kind === 'stash' && !sl.atSafeZone) {
        return makeFailure(
          'UNSAFE',
          `slots.${sl.slotId}.atSafeZone`,
          true,
          false,
          'Must be at safe zone to equip directly from shared stash'
        );
      }

      // Remove item from its old container
      if (loc.kind === 'stash') {
        next.account.sharedStashUids = next.account.sharedStashUids.filter(x => x !== uid);
      } else if (loc.kind === 'bag') {
        sl.bagUids = sl.bagUids.filter(x => x !== uid);
      } else if (loc.kind === 'equipped') {
        delete sl.equippedUids[loc.equipSlot];
      }

      // Displace existing item in target equipSlot to bag (or stash if came from stash & bag full)
      const displacedUid = sl.equippedUids[equipSlot];
      if (displacedUid && displacedUid !== uid) {
        const dispItem = next.ledger[displacedUid];
        if (sl.bagUids.length < sl.bagCapacity) {
          sl.bagUids.push(displacedUid);
          dispItem.location = { kind: 'bag', slotId: sl.slotId };
        } else if (sl.atSafeZone && next.account.sharedStashUids.length < next.account.stashCapacity) {
          next.account.sharedStashUids.push(displacedUid);
          dispItem.location = { kind: 'stash' };
        } else {
          return makeFailure('FULL', `slots.${sl.slotId}.bagUids`, `< ${sl.bagCapacity}`, sl.bagUids.length, 'No space for displaced item');
        }
      }

      sl.equippedUids[equipSlot] = uid;
      item.location = { kind: 'equipped', slotId: sl.slotId, equipSlot };

      const reqRes = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqRes.valid) {
        const firstFail = reqRes.unsatisfiedItems[0];
        return makeFailure(
          'ILLEGAL',
          `equippedUids.${firstFail.equipSlot}`,
          firstFail.required,
          firstFail.actual,
          `Equipment requirement failed (${firstFail.reason})`
        );
      }
      const holdErr = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry);
      if (holdErr) return holdErr;
      deltas.push(`equip:${sl.slotId}:${equipSlot}=${uid}`);
      break;
    }

    case 'unequip_item': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { equipSlot, to = 'bag' } = intent.args as { equipSlot: EquipSlotV3; to?: 'bag' | 'stash' };
      const uid = sl.equippedUids[equipSlot];
      if (!uid) {
        return makeFailure('ILLEGAL', `equippedUids.${equipSlot}`, 'occupied_slot', null, 'Equip slot is empty');
      }
      if (to === 'stash') {
        if (!sl.atSafeZone) {
          return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Must be at safe zone to move directly to stash');
        }
        if (next.account.sharedStashUids.length >= next.account.stashCapacity) {
          return makeFailure('FULL', 'account.sharedStashUids', `< ${next.account.stashCapacity}`, next.account.sharedStashUids.length, 'Shared stash full');
        }
        delete sl.equippedUids[equipSlot];
        next.account.sharedStashUids.push(uid);
        next.ledger[uid].location = { kind: 'stash' };
      } else {
        if (sl.bagUids.length >= sl.bagCapacity) {
          return makeFailure('FULL', `slots.${sl.slotId}.bagUids`, `< ${sl.bagCapacity}`, sl.bagUids.length, 'Character bag full');
        }
        delete sl.equippedUids[equipSlot];
        sl.bagUids.push(uid);
        next.ledger[uid].location = { kind: 'bag', slotId: sl.slotId };
      }

      // Re-check remaining equipped items (removing a +Str item cannot leave remaining items self-bootstrapping or under-stat!)
      const reqRes = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqRes.valid) {
        const firstFail = reqRes.unsatisfiedItems[0];
        return makeFailure(
          'ILLEGAL',
          `equippedUids.${firstFail.equipSlot}`,
          firstFail.required,
          firstFail.actual,
          `Unequipping breaks requirement of remaining item ${firstFail.uid}`
        );
      }
      deltas.push(`unequip:${sl.slotId}:${equipSlot}->${to}`);
      break;
    }

    case 'move_item_container': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { uid, targetContainer } = intent.args as { uid: string; targetContainer: 'bag' | 'stash' };
      const item = next.ledger[uid];
      if (!item) {
        return makeFailure('ILLEGAL', 'args.uid', 'existing_uid', uid, 'Item not found');
      }
      if (item.flags.frozenHeritage) {
        return makeFailure('UNSAFE', 'args.uid', 'unfrozen_item', uid, 'Frozen expert heritage cannot be moved');
      }
      const loc = item.location;
      if (targetContainer === 'stash') {
        if (loc.kind !== 'bag' || loc.slotId !== sl.slotId) {
          return makeFailure('OCCUPIED', 'args.uid', `bag:${sl.slotId}`, loc, 'Item is not in this character bag');
        }
        if (!sl.atSafeZone) {
          return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Cannot deposit to stash outside safe zone');
        }
        if (next.account.sharedStashUids.length >= next.account.stashCapacity) {
          return makeFailure('FULL', 'account.sharedStashUids', `< ${next.account.stashCapacity}`, next.account.sharedStashUids.length, 'Shared stash full');
        }
        sl.bagUids = sl.bagUids.filter(x => x !== uid);
        next.account.sharedStashUids.push(uid);
        item.location = { kind: 'stash' };
      } else {
        if (loc.kind !== 'stash') {
          return makeFailure('OCCUPIED', 'args.uid', 'stash', loc, 'Item is not in shared stash');
        }
        if (sl.bagUids.length >= sl.bagCapacity) {
          return makeFailure('FULL', `slots.${sl.slotId}.bagUids`, `< ${sl.bagCapacity}`, sl.bagUids.length, 'Character bag full');
        }
        next.account.sharedStashUids = next.account.sharedStashUids.filter(x => x !== uid);
        sl.bagUids.push(uid);
        item.location = { kind: 'bag', slotId: sl.slotId };
      }
      deltas.push(`move_item:${uid}->${targetContainer}`);
      break;
    }

    case 'save_loadout': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { presetId, name } = intent.args as { presetId: string; name: string };
      if (!presetId || typeof presetId !== 'string') {
        return makeFailure('ILLEGAL', 'args.presetId', 'non_empty_string', presetId, 'Invalid presetId');
      }
      const existingIdx = sl.loadouts.findIndex(p => p.presetId === presetId);
      if (existingIdx < 0 && sl.loadouts.length >= 8) {
        return makeFailure('FULL', `slots.${sl.slotId}.loadouts`, '<= 8', sl.loadouts.length, 'Maximum 8 loadout presets');
      }
      const preset = {
        presetId,
        name: name || presetId,
        routeBranch: sl.routeBranch,
        secRouteBranch: sl.secRouteBranch,
        equippedUidRefs: { ...sl.equippedUids },
      };
      if (existingIdx >= 0) sl.loadouts[existingIdx] = preset;
      else sl.loadouts.push(preset);
      deltas.push(`save_loadout:${sl.slotId}:${presetId}`);
      break;
    }

    case 'apply_loadout': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      if (!sl.atSafeZone) {
        return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Loadout switch requires safe zone (Q95)');
      }
      const { presetId } = intent.args as { presetId: string };
      const preset = sl.loadouts.find(p => p.presetId === presetId);
      if (!preset) {
        return makeFailure('ILLEGAL', 'args.presetId', 'existing_preset', presetId, `Preset "${presetId}" not found`);
      }

      // First verify every referenced UID exists, is NOT frozen heritage, and is accessible (stash or own bag/equipped)
      for (const [eqSlot, refUid] of Object.entries(preset.equippedUidRefs)) {
        if (!refUid) continue;
        const item = next.ledger[refUid];
        if (!item) {
          return makeFailure('ILLEGAL', `preset.equippedUidRefs.${eqSlot}`, refUid, null, `Missing referenced UID "${refUid}" (Q93)`);
        }
        if (item.flags.frozenHeritage) {
          return makeFailure(
            'UNSAFE',
            `preset.equippedUidRefs.${eqSlot}`,
            'unfrozen_item',
            refUid,
            `Cannot extract frozen expert heritage item "${refUid}" via loadout preset (ARCHITECTURE.md §存档协议.2)`
          );
        }
        const loc = item.location;
        const okLoc =
          loc.kind === 'stash' ||
          ((loc.kind === 'bag' || loc.kind === 'equipped') && loc.slotId === sl.slotId);
        if (!okLoc) {
          return makeFailure(
            'OCCUPIED',
            `preset.equippedUidRefs.${eqSlot}`,
            `stash|own_slot:${sl.slotId}`,
            loc,
            `Referenced UID "${refUid}" is occupied by another character (Q93)`
          );
        }
      }

      // Park currently equipped items into shared stash temporarily
      for (const [eqSlot, curUid] of Object.entries(sl.equippedUids)) {
        if (!curUid) continue;
        delete sl.equippedUids[eqSlot as EquipSlotV3];
        next.account.sharedStashUids.push(curUid);
        next.ledger[curUid].location = { kind: 'stash' };
      }

      // Equip target UIDs without duplicating any UID
      for (const [eqSlot, refUid] of Object.entries(preset.equippedUidRefs)) {
        if (!refUid) continue;
        const item = next.ledger[refUid];
        if (item.location.kind === 'stash') {
          next.account.sharedStashUids = next.account.sharedStashUids.filter(x => x !== refUid);
        } else if (item.location.kind === 'bag') {
          sl.bagUids = sl.bagUids.filter(x => x !== refUid);
        }
        sl.equippedUids[eqSlot as EquipSlotV3] = refUid;
        item.location = { kind: 'equipped', slotId: sl.slotId, equipSlot: eqSlot as EquipSlotV3 };
      }

      if (next.account.sharedStashUids.length > next.account.stashCapacity) {
        return makeFailure('FULL', 'account.sharedStashUids', `<= ${next.account.stashCapacity}`, next.account.sharedStashUids.length, 'Shared stash capacity exceeded during swap');
      }

      const reqRes = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqRes.valid) {
        const firstFail = reqRes.unsatisfiedItems[0];
        return makeFailure('ILLEGAL', `equippedUids.${firstFail.equipSlot}`, firstFail.required, firstFail.actual, 'Loadout equipment requirements unsatisfied');
      }
      if (sl.routeBranch !== preset.routeBranch) {
        sl.mutexNode = 'none';
      }
      sl.routeBranch = preset.routeBranch;
      sl.secRouteBranch = preset.secRouteBranch;
      const holdErrLoadout = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry);
      if (holdErrLoadout) return holdErrLoadout;
      deltas.push(`apply_loadout:${sl.slotId}:${presetId}`);
      break;
    }

    case 'spend_currency': {
      const { gold = 0, materials = {} } = intent.args as { gold?: number; materials?: Record<string, number> };
      if (typeof gold !== 'number' || !Number.isFinite(gold) || gold < 0) {
        return makeFailure('ILLEGAL', 'args.gold', '>= 0', gold, 'Invalid gold expenditure');
      }
      if (next.account.gold < gold) {
        return makeFailure('COST', 'account.gold', gold, next.account.gold, 'Insufficient gold');
      }
      for (const [mk, need] of Object.entries(materials)) {
        if (typeof need !== 'number' || !Number.isFinite(need) || need < 0) {
          return makeFailure('ILLEGAL', `args.materials.${mk}`, '>= 0', need, 'Invalid material cost');
        }
        const have = next.account.materials[mk] ?? 0;
        if (have < need) {
          return makeFailure('COST', `account.materials.${mk}`, need, have, `Insufficient material "${mk}"`);
        }
        matCosts[mk] = need;
      }
      goldCost = gold;
      next.account.gold -= gold;
      for (const [mk, need] of Object.entries(matCosts)) {
        next.account.materials[mk] -= need;
      }
      deltas.push(`spend_currency:gold=${gold}`);
      break;
    }

    case 'mark_expert_death': {
      if (next.domain !== 'expert') {
        return makeFailure('DOMAIN', 'domain', 'expert', next.domain, 'mark_expert_death only valid in expert domain');
      }
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const frozen = freezeExpertCharacterOnDeathV3(next, slOrErr.slotId);
      risks.push('EXPERT_PERMADEATH_HERITAGE_FREEZE');
      deltas.push(`expert_death_freeze:${slOrErr.slotId}`);
      const plan: IntentPlanV3 = {
        ok: true,
        commandId: intent.commandId,
        domain: next.domain,
        basedOnRev: currentSnapshot.rev,
        preconditions,
        costRange: { minGold: 0, maxGold: 0, materials: {} },
        deltas,
        risks,
        reasons,
      };
      return { ok: true, plan, mutatedSnapshot: frozen };
    }

    default:
      return makeFailure('ILLEGAL', 'intent.kind', 'supported_intent_kind', intent.kind, `Unsupported intent kind "${String(intent.kind)}"`);
  }

  next.rev = currentSnapshot.rev + 1;
  next.claim.highWaterMarkRev = Math.max(next.claim.highWaterMarkRev, next.rev);
  const signed = signDomainSnapshotV3(next);

  // Final full domain invariant re-verification before returning plan/mutation
  const postCheck = validateDomainSnapshotV3(signed, {
    expectedDomain: currentSnapshot.domain,
    expectedAccountId: currentSnapshot.account.accountId,
    verifyChecksum: true,
    registry,
  });
  if (isIntentFailureV3(postCheck)) {
    return postCheck;
  }

  const plan: IntentPlanV3 = {
    ok: true,
    commandId: intent.commandId,
    domain: currentSnapshot.domain,
    basedOnRev: currentSnapshot.rev,
    preconditions,
    costRange: { minGold: goldCost, maxGold: goldCost, materials: matCosts },
    deltas,
    risks,
    reasons,
  };

  return { ok: true, plan, mutatedSnapshot: signed };
}

/**
 * Pure read-only preview on isolated clone:
 * Never mutates input snapshot, never advances RNG cursors, never writes storage!
 */
export function planIntentV3(
  snapshot: DomainSnapshotV3,
  intent: IntentV3<any>,
  registry: DefinitionRegistryV3
): IntentPlanResultV3 {
  const sim = simulateIntentOnClone(snapshot, intent, registry);
  if (isIntentFailureV3(sim)) return sim;
  return sim.plan;
}

/**
 * Re-loads authoritative current snapshot from V3 storage port, verifies `expectedRev` & all preconditions,
 * and commits atomically via single-transaction CAS. Zero partial application on failure!
 */
export async function commitIntentV3(
  storagePort: IV3DomainStoragePort,
  accountId: string,
  intent: IntentV3<any>,
  registry: DefinitionRegistryV3
): Promise<IntentCommitResultV3> {
  if (storagePort.isReadOnly) {
    return makeFailure(
      'IO',
      'storagePort.isReadOnly',
      false,
      true,
      'Storage adapter is in read-only recovery or secondary non-mutex instance mode'
    );
  }
  const loaded = await storagePort.loadDomainSnapshot(accountId, intent.domain);
  if (loaded.status === 'readonly_recovery' || !loaded.snapshot) {
    return makeFailure(
      'IO',
      'storagePort.status',
      'ok',
      loaded.status,
      loaded.reason || 'Domain snapshot unavailable or awaiting backup recovery'
    );
  }

  const sim = simulateIntentOnClone(loaded.snapshot, intent, registry);
  if (isIntentFailureV3(sim)) return sim;

  const commitRes = await storagePort.commitDomainSnapshot(
    accountId,
    intent.domain,
    intent.expectedRev,
    sim.mutatedSnapshot
  );
  if (isIntentFailureV3(commitRes)) return commitRes;

  return {
    ok: true,
    commandId: intent.commandId,
    previousRev: intent.expectedRev,
    committedRev: commitRes.committedRev,
    plan: sim.plan,
    snapshot: commitRes.snapshot,
  };
}
