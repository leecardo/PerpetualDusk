/**
 * V3 Intent -> Plan -> Atomic Commit Engine (`src/core-sim/v3/intentEngine.ts`)
 * Implements ARCHITECTURE.md §契约:
 *  - `Intent{domain, slot, expectedRev, commandId, kind, args}`
 *  - Validates domain, liveness, safe state, revision (`STALE`), capability, ownership (`OCCUPIED`), cost (`COST`), capacity (`FULL`)
 *  - Plans on an isolated read-only snapshot clone: zero RNG cursor consumption, zero history mutation, zero unlocks
 *  - Re-validates on commit and delegates atomic write to `IV3DomainStoragePort`
 */

import { verifyAcyclicEquipmentRequirementsV3 } from './compiler';
import type { DefinitionRegistryV3 } from './definitions';
import {
  evaluateRunewordMatchOnItemV3,
  getCharmHeightFromItemV3,
  previewCharmRemovalRiskV3,
  validateComprehensiveSlotLoadoutV3,
} from './itemFactoryV3';
import { validateRouteEquipmentLegalityV3 } from './masteryRoutes';
import {
  depositExpeditionLootAtCampV3,
  type DifficultyIdV3,
  ENDGAME_CHALLENGES_V3,
  type EndgameChallengeIdV3,
  enterEndgameChallengeAtomicV3,
  recordGrailUnlockOnSafeAcquireV3,
  retreatWithExpeditionLossV3,
  type WorldTierV3,
} from './progressionAndLoot';
import {
  executeClaimFirstActChoiceOnSnapshotV3,
  executeClaimGrailMilestoneOnSnapshotV3,
  executeGambleItemOnSnapshotV3,
  executeOrangeRecipeCraftOnSnapshotV3,
  executeRepairItemOnSnapshotV3,
  executeReviveMercenaryOnSnapshotV3,
  executeRuneUpgradeThreeToOneOnSnapshotV3,
  executeSalvageItemsOnSnapshotV3,
  executeWorkshopCraftOnSnapshotV3,
  type WorkshopCraftRequestV3,
} from './workshopAndEconomy';
import { type GrailVolumeIdV3, ORANGE_RECIPE_BY_ID_V3 } from './itemCatalog';
import { validateCampfireHeroNameV3 } from './campfireAndRoster';
import { buildDefaultRouteGoalV3 } from './goalAndOptimizer';
import {
  buildDefaultTacticsConfigForRouteV3,
  calcRespecGoldCostV3,
  computePointTableHashV3,
  getUnlockedPresetSlotCountV3,
  hasClearedHellD15V3,
  inspectPresetCrossSlotOccupancyV3,
  validateTacticsConfigV3,
} from './presetsAndTactics';
import { calcBaseVitalsAndSpellScaleV3, resolvePrimarySkillTreeV3, resolveSecondaryPoolV3 } from './pointsAndPools';
import {
  deepCloneV3,
  freezeExpertCharacterOnDeathV3,
  signDomainSnapshotV3,
  validateDomainSnapshotV3,
} from './saveProtocol';
import {
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  type EquipSlotV3,
  type IntentCommitResultV3,
  type IntentErrorCodeV3,
  type IntentFailureV3,
  isIntentFailureV3,
  type IntentPlanResultV3,
  type IntentPlanV3,
  type IntentV3,
  type MasteryIdV3,
  type MutexNodeChoiceV3,
  type RouteBranchV3,
  type RoutePolarityV3,
  type SkillSlotKeyV3,
  type SummonFormationPreferenceV3,
} from './types';

export interface IV3DomainStoragePort {
  readonly kind: string;
  readonly persistent: boolean;
  readonly persistenceNotice: string | null;
  readonly isReadOnly: boolean;
  loadDomainSnapshot(accountId: string, domain: DomainIdV3): Promise<{
    status: 'ok' | 'empty' | 'readonly_recovery' | 'load_error';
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
  'SCATTER_FORBIDDEN_CONFLICT',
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
  registry: DefinitionRegistryV3,
  risksOut?: string[],
  reasonsOut?: string[]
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
  const comp = validateComprehensiveSlotLoadoutV3({
    slot: sl,
    ledger,
    registry,
  });
  if (!comp.valid && comp.blockingErrors.length > 0) {
    const err = comp.blockingErrors[0];
    return makeFailure('ILLEGAL', err.field, 'valid_s4_loadout_rules', err.code, err.detail);
  }
  if (risksOut) {
    for (const w of comp.warnings) {
      if (!risksOut.includes(w)) risksOut.push(w);
    }
  }
  if (reasonsOut) {
    for (const w of comp.warnings) {
      if (!reasonsOut.includes(w)) reasonsOut.push(w);
    }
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
        xp: 100 * Math.pow(Math.max(1, Math.floor(level)) - 1, 3),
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
        if (sl.secondaryMastery !== null && sl.secondaryMastery === sl.primaryMastery) {
          throw new Error(`[V3 SecondaryPool] Secondary mastery cannot equal primary mastery ("${sl.primaryMastery}")`);
        }
        const priTree = resolvePrimarySkillTreeV3(sl.level, sl.priHardRanks, {}, sl.mutexNode);
        resolveSecondaryPoolV3(
          sl.level,
          sl.primaryMastery,
          sl.level >= 10 ? sl.secondaryMastery : null,
          sl.secRouteBranch,
          sl.secHardRanks,
          priTree.totalHardPoints
        );
      } catch (e: any) {
        return makeFailure('ILLEGAL', 'args.points', 'reachable_v3_point_budget', intent.args, e?.message || 'Illegal point allocation');
      }
      const holdErrOnPoints = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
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
      if ((sl.uncommittedBagUids ?? []).includes(uid)) {
        return makeFailure('UNSAFE', 'args.uid', 'safely_deposited_item', uid, 'Expedition loot must be deposited at camp before equipping');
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
      const holdErr = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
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
        if (item.quality === 'charm' && sl.activeCharmPlacements?.some(p => p.uid === uid)) {
          const preview = previewCharmRemovalRiskV3({
            snapshot: currentSnapshot,
            slotId: sl.slotId,
            charmUid: uid,
            registry,
          });
          for (const ls of preview.lostSunders) risks.push(`CHARM_STASH_LOSE_SUNDER:${ls}`);
          for (const bp of preview.breakpointChanges) risks.push(`CHARM_STASH_BREAKPOINT_DROP:${bp}`);
          sl.activeCharmPlacements = sl.activeCharmPlacements.filter(p => p.uid !== uid);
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
      const {
        presetId,
        name,
        presetSlotIndex,
        sceneMapId,
        authorizedForAutoSceneSwitch,
      } = intent.args as {
        presetId: string;
        name: string;
        presetSlotIndex?: 1 | 2 | 3 | 4 | 5 | 6;
        sceneMapId?: string;
        authorizedForAutoSceneSwitch?: boolean;
      };
      if (!presetId || typeof presetId !== 'string') {
        return makeFailure('ILLEGAL', 'args.presetId', 'non_empty_string', presetId, 'Invalid presetId');
      }
      const maxUnlocked = getUnlockedPresetSlotCountV3(sl);
      const existingIdx = sl.loadouts.findIndex(
        p => p.presetId === presetId || (presetSlotIndex !== undefined && p.presetSlotIndex === presetSlotIndex)
      );
      if (presetSlotIndex !== undefined && (presetSlotIndex < 1 || presetSlotIndex > maxUnlocked)) {
        return makeFailure(
          'ILLEGAL',
          `slots.${sl.slotId}.loadouts`,
          `<= ${maxUnlocked}`,
          presetSlotIndex,
          'Preset slot index exceeds difficulty-unlocked preset capacity (1 in Normal, 6 in Nightmare+)'
        );
      }
      if (existingIdx < 0 && sl.loadouts.length >= maxUnlocked) {
        return makeFailure(
          'FULL',
          `slots.${sl.slotId}.loadouts`,
          `<= ${maxUnlocked}`,
          sl.loadouts.length,
          `Maximum ${maxUnlocked} unlocked loadout preset(s) in current difficulty`
        );
      }
      const resolvedSlotIdx = (
        presetSlotIndex ??
        (existingIdx >= 0
          ? sl.loadouts[existingIdx].presetSlotIndex ?? ((existingIdx + 1) as 1 | 2 | 3 | 4 | 5 | 6)
          : ((sl.loadouts.length + 1) as 1 | 2 | 3 | 4 | 5 | 6))
      ) as 1 | 2 | 3 | 4 | 5 | 6;
      const socketOrderByParentUid: Record<string, (string | null)[]> = {};
      for (const uid of Object.values(sl.equippedUids)) {
        if (!uid) continue;
        const item = next.ledger[uid];
        if (item && item.sockets.length > 0) {
          socketOrderByParentUid[uid] = [...item.sockets];
        }
      }
      const preset = {
        presetId,
        presetSlotIndex: resolvedSlotIdx,
        name: String(name || presetId).trim().slice(0, 24),
        rev: next.rev,
        primaryMastery: sl.primaryMastery,
        secondaryMastery: sl.secondaryMastery,
        routeBranch: sl.routeBranch,
        secRouteBranch: sl.secRouteBranch,
        mutexNode: sl.mutexNode,
        routePolarity: sl.routePolarity,
        summonFormation: sl.summonFormation,
        allocatedAttrs: { ...sl.allocatedAttrs },
        priHardRanks: { ...sl.priHardRanks },
        secHardRanks: { ...sl.secHardRanks },
        equippedUidRefs: { ...sl.equippedUids },
        charmPlacements: deepCloneV3(sl.activeCharmPlacements ?? []),
        socketOrderByParentUid,
        activeMercenaryId: sl.activeMercenaryId ?? null,
        tacticsConfig: sl.activeTacticsConfig
          ? deepCloneV3(sl.activeTacticsConfig)
          : buildDefaultTacticsConfigForRouteV3(sl.primaryMastery, sl.routeBranch),
        goalConfig: sl.activeGoalConfig
          ? deepCloneV3(sl.activeGoalConfig)
          : buildDefaultRouteGoalV3({
              primaryMastery: sl.primaryMastery,
              routeBranch: sl.routeBranch,
              mutexNode: sl.mutexNode,
              difficulty: sl.unlockedDifficulty ?? 'normal',
            }),
        lootFilterMode: 'standard_protected' as const,
        sceneMapId: sceneMapId ?? sl.currentMapId,
        authorizedForAutoSceneSwitch: Boolean(authorizedForAutoSceneSwitch),
      };
      const ptHash = computePointTableHashV3({
        secondaryMastery: sl.secondaryMastery,
        routeBranch: sl.routeBranch,
        secRouteBranch: sl.secRouteBranch,
        mutexNode: sl.mutexNode,
        allocatedAttrs: sl.allocatedAttrs,
        priHardRanks: sl.priHardRanks,
        secHardRanks: sl.secHardRanks,
      });
      const regHashes = new Set(sl.registeredPointTableHashes ?? []);
      regHashes.add(ptHash);
      sl.registeredPointTableHashes = [...regHashes];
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
      const { presetId, isAutoSceneSwitch } = intent.args as {
        presetId: string;
        isAutoSceneSwitch?: boolean;
      };
      const preset = sl.loadouts.find(p => p.presetId === presetId);
      if (!preset) {
        return makeFailure('ILLEGAL', 'args.presetId', 'existing_preset', presetId, `Preset "${presetId}" not found`);
      }
      if (isAutoSceneSwitch && !preset.authorizedForAutoSceneSwitch) {
        return makeFailure('UNSAFE', 'preset.authorizedForAutoSceneSwitch', true, false, 'Preset not authorized for auto scene switch');
      }
      if (preset.primaryMastery && preset.primaryMastery !== sl.primaryMastery) {
        return makeFailure('ILLEGAL', 'preset.primaryMastery', sl.primaryMastery, preset.primaryMastery, 'Cannot change primary mastery via loadout');
      }
      const hellCleared = hasClearedHellD15V3(sl);
      if (preset.secondaryMastery !== undefined && preset.secondaryMastery !== sl.secondaryMastery && !hellCleared) {
        return makeFailure(
          'ILLEGAL',
          'preset.secondaryMastery',
          'hell_d15_cleared_for_secondary_change',
          sl.unlockedDifficulty ?? 'normal',
          'Secondary mastery switch requires clearing Hell D15'
        );
      }

      // 1. Verify every referenced UID exists and is NOT frozen heritage (`UNSAFE` precedes `OCCUPIED`)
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
      }

      // 2. Check cross-slot occupancy (`OCCUPIED`, naming occupying hero/slot without auto-borrowing)
      const occupied = inspectPresetCrossSlotOccupancyV3(next, sl.slotId, preset);
      if (occupied.length > 0) {
        const first = occupied[0];
        return makeFailure(
          'OCCUPIED',
          `preset.equippedUidRefs.${first.equipSlot}`,
          `stash|own_slot:${sl.slotId}`,
          `${first.occupyingHeroName}(${first.occupyingSlotId})`,
          `Referenced UID "${first.uid}" is occupied by "${first.occupyingHeroName}" (${first.occupyingSlotId}) (Q93)`
        );
      }
      for (const [eqSlot, refUid] of Object.entries(preset.equippedUidRefs)) {
        if (!refUid) continue;
        const item = next.ledger[refUid];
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
            `Referenced UID "${refUid}" is not in accessible stash/bag/equipped location (Q93)`
          );
        }
        const expectedSockets = preset.socketOrderByParentUid?.[refUid];
        if (expectedSockets && JSON.stringify(item.sockets) !== JSON.stringify(expectedSockets)) {
          return makeFailure(
            'COST',
            `preset.socketOrderByParentUid.${refUid}`,
            expectedSockets,
            item.sockets,
            `Equipment "${refUid}" socket order changed; preset switch will not auto-unsocket`
          );
        }
      }

      // 3. Evaluate point-table change & respec pricing
      const curPtHash = computePointTableHashV3({
        secondaryMastery: sl.secondaryMastery,
        routeBranch: sl.routeBranch,
        secRouteBranch: sl.secRouteBranch,
        mutexNode: sl.mutexNode,
        allocatedAttrs: sl.allocatedAttrs,
        priHardRanks: sl.priHardRanks,
        secHardRanks: sl.secHardRanks,
      });
      const targetSecMastery =
        preset.secondaryMastery !== undefined ? preset.secondaryMastery : sl.secondaryMastery;
      const targetAttrs = preset.allocatedAttrs ?? sl.allocatedAttrs;
      const targetPriRanks = preset.priHardRanks ?? sl.priHardRanks;
      const targetSecRanks = preset.secHardRanks ?? sl.secHardRanks;
      const targetMutex =
        preset.mutexNode !== undefined
          ? preset.mutexNode
          : sl.routeBranch !== preset.routeBranch
            ? 'none'
            : sl.mutexNode;
      const targetPtHash = computePointTableHashV3({
        secondaryMastery: targetSecMastery,
        routeBranch: preset.routeBranch,
        secRouteBranch: preset.secRouteBranch,
        mutexNode: targetMutex,
        allocatedAttrs: targetAttrs,
        priHardRanks: targetPriRanks,
        secHardRanks: targetSecRanks,
      });

      let goldCharged = 0;
      let usedFreeRespec = false;
      if (curPtHash !== targetPtHash) {
        const isRegistered = (sl.registeredPointTableHashes ?? []).includes(targetPtHash);
        if (hellCleared && isRegistered) {
          // Hell D15 cleared + registered point table -> 0 gold
        } else if (!isAutoSceneSwitch && (sl.freeRespecsRemaining ?? 0) > 0) {
          usedFreeRespec = true;
        } else if (isAutoSceneSwitch) {
          return makeFailure(
            'COST',
            'account.gold',
            0,
            calcRespecGoldCostV3(sl.level),
            'Auto scene switch only permits zero-fee registered point tables'
          );
        } else {
          goldCharged = calcRespecGoldCostV3(sl.level);
          if (next.account.gold < goldCharged) {
            return makeFailure('COST', 'account.gold', goldCharged, next.account.gold, 'Insufficient gold for loadout respec');
          }
        }
      }

      next.account.gold -= goldCharged;
      if (usedFreeRespec) {
        sl.freeRespecsRemaining = Math.max(0, (sl.freeRespecsRemaining ?? 1) - 1);
      }

      sl.secondaryMastery = targetSecMastery;
      sl.routeBranch = preset.routeBranch;
      sl.secRouteBranch = preset.secRouteBranch;
      sl.mutexNode = targetMutex;
      if (preset.routePolarity) sl.routePolarity = preset.routePolarity;
      if (preset.summonFormation) sl.summonFormation = preset.summonFormation;
      sl.allocatedAttrs = { ...targetAttrs };
      sl.priHardRanks = { ...targetPriRanks };
      sl.secHardRanks = { ...targetSecRanks };
      if (preset.activeMercenaryId !== undefined) sl.activeMercenaryId = preset.activeMercenaryId;
      if (preset.tacticsConfig) sl.activeTacticsConfig = deepCloneV3(preset.tacticsConfig);
      if (preset.goalConfig) sl.activeGoalConfig = deepCloneV3(preset.goalConfig);

      // 4. Atomic equipment swap (bag first, shared stash overflow)
      const oldEquipped = new Set<string>(
        Object.values(sl.equippedUids).filter((u): u is string => Boolean(u))
      );
      sl.equippedUids = {};
      const newEquipped = new Set<string>();
      for (const [eqSlot, refUid] of Object.entries(preset.equippedUidRefs)) {
        if (!refUid) continue;
        newEquipped.add(refUid);
        next.account.sharedStashUids = next.account.sharedStashUids.filter(x => x !== refUid);
        sl.bagUids = sl.bagUids.filter(x => x !== refUid);
        sl.equippedUids[eqSlot as EquipSlotV3] = refUid;
        next.ledger[refUid].location = { kind: 'equipped', slotId: sl.slotId, equipSlot: eqSlot as EquipSlotV3 };
      }
      for (const oldUid of oldEquipped) {
        if (newEquipped.has(oldUid)) continue;
        if (sl.bagUids.length < sl.bagCapacity) {
          sl.bagUids.push(oldUid);
          next.ledger[oldUid].location = { kind: 'bag', slotId: sl.slotId };
        } else if (next.account.sharedStashUids.length < next.account.stashCapacity) {
          next.account.sharedStashUids.push(oldUid);
          next.ledger[oldUid].location = { kind: 'stash' };
        } else {
          return makeFailure('FULL', 'bagAndStashCapacity', 1, 0, 'Both character bag and shared stash are full during swap');
        }
      }

      if (preset.charmPlacements) {
        for (const cp of preset.charmPlacements) {
          if (!sl.bagUids.includes(cp.uid) && next.account.sharedStashUids.includes(cp.uid)) {
            if (sl.bagUids.length >= sl.bagCapacity) {
              return makeFailure('FULL', 'slots.bagUids', `<= ${sl.bagCapacity}`, sl.bagUids.length + 1, 'Insufficient bag capacity for preset charms');
            }
            next.account.sharedStashUids = next.account.sharedStashUids.filter(u => u !== cp.uid);
            sl.bagUids.push(cp.uid);
            next.ledger[cp.uid].location = { kind: 'bag', slotId: sl.slotId };
          }
        }
        sl.activeCharmPlacements = deepCloneV3(preset.charmPlacements);
      }

      const regSet = new Set(sl.registeredPointTableHashes ?? []);
      regSet.add(targetPtHash);
      sl.registeredPointTableHashes = [...regSet];

      const reqRes = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqRes.valid) {
        const firstFail = reqRes.unsatisfiedItems[0];
        return makeFailure('ILLEGAL', `equippedUids.${firstFail.equipSlot}`, firstFail.required, firstFail.actual, 'Loadout equipment requirements unsatisfied');
      }
      const holdErrLoadout = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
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

    case 'socket_item': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { hostUid, childUid, socketIndex } = intent.args as {
        hostUid: string;
        childUid: string;
        socketIndex: number;
      };
      const host = next.ledger[hostUid];
      const child = next.ledger[childUid];
      if (!host) return makeFailure('ILLEGAL', 'args.hostUid', 'existing_host_uid', hostUid, 'Host item not found');
      if (!child) return makeFailure('ILLEGAL', 'args.childUid', 'existing_child_uid', childUid, 'Socketable child item not found');
      if (host.flags.frozenHeritage || child.flags.frozenHeritage) {
        return makeFailure('UNSAFE', 'args.hostUid', 'unfrozen_items', { hostUid, childUid }, 'Frozen expert heritage cannot be modified');
      }
      if (child.quality !== 'rune' && child.quality !== 'jewel') {
        return makeFailure('ILLEGAL', 'args.childUid', 'rune|jewel', child.quality, `Only runes or jewels can be socketed (got ${child.quality})`);
      }
      const hostAccessible =
        host.location.kind === 'stash' ||
        ((host.location.kind === 'bag' || host.location.kind === 'equipped') && host.location.slotId === sl.slotId);
      const childAccessible =
        child.location.kind === 'stash' ||
        (child.location.kind === 'bag' && child.location.slotId === sl.slotId);
      if (!hostAccessible || !childAccessible) {
        return makeFailure('OCCUPIED', 'args', `stash|own_slot:${sl.slotId}`, { hostLoc: host.location, childLoc: child.location }, 'Host or child item is occupied elsewhere');
      }
      if ((host.location.kind === 'stash' || child.location.kind === 'stash') && !sl.atSafeZone) {
        return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Safe zone required to socket items involving shared stash');
      }
      if ((sl.uncommittedBagUids ?? []).some(uid => uid === hostUid || uid === childUid)) {
        return makeFailure('UNSAFE', 'args', 'safely_deposited_items', { hostUid, childUid }, 'Expedition loot must be deposited at camp before socketing');
      }
      if (!Number.isInteger(socketIndex) || socketIndex < 0 || socketIndex >= host.sockets.length) {
        return makeFailure('ILLEGAL', 'args.socketIndex', `0..${host.sockets.length - 1}`, socketIndex, 'Invalid socketIndex');
      }
      if (host.sockets[socketIndex] !== null) {
        return makeFailure('OCCUPIED', `ledger.${hostUid}.sockets[${socketIndex}]`, null, host.sockets[socketIndex], 'Socket is already occupied');
      }

      if (child.location.kind === 'stash') {
        next.account.sharedStashUids = next.account.sharedStashUids.filter(x => x !== childUid);
      } else if (child.location.kind === 'bag') {
        sl.bagUids = sl.bagUids.filter(x => x !== childUid);
      }

      const nextSocsAdd = [...host.sockets];
      nextSocsAdd[socketIndex] = childUid;
      host.sockets = nextSocsAdd;
      host.revision += 1;
      child.location = { kind: 'socketed', parentUid: hostUid, socketIndex };

      const rwEval = evaluateRunewordMatchOnItemV3({ host, ledger: next.ledger, registry });
      if (rwEval.formsRuneword && rwEval.matchedRuneword) {
        const wasSuperior = host.quality === 'superior' || host.origin.startsWith('runeword_superior:');
        host.quality = 'runeword';
        host.defId = rwEval.matchedRuneword.id;
        host.origin = wasSuperior
          ? `runeword_superior:${rwEval.matchedRuneword.id}`
          : `runeword:${rwEval.matchedRuneword.id}`;
        deltas.push(`form_runeword:${hostUid}=${rwEval.matchedRuneword.id}`);
        if (sl.atSafeZone) {
          recordGrailUnlockOnSafeAcquireV3(next, host);
        }
      }

      // Warn even when socketing into unequipped host if child is a duplicate keystone jewel on character
      const childDef = registry.byId.get(child.defId);
      if (childDef?.tags.includes('keystone_jewel') && host.location.kind !== 'equipped') {
        const existingComp = validateComprehensiveSlotLoadoutV3({ slot: sl, ledger: next.ledger, registry });
        if (existingComp.activeKeystoneJewelIds.includes(child.defId)) {
          risks.push(`DUPLICATE_KEYSTONE_JEWEL:${child.defId}`);
        } else if (existingComp.activeKeystoneJewelIds.length >= 2) {
          risks.push(`THIRD_KEYSTONE_JEWEL_WILL_BLOCK_EQUIP:${child.defId}`);
        }
      }

      const holdErrSoc = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
      if (holdErrSoc) return holdErrSoc;
      deltas.push(`socket:${hostUid}[${socketIndex}]=${childUid}`);
      break;
    }

    case 'unsocket_item': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { hostUid, socketIndex, to = 'bag', destroyChild = false } = intent.args as {
        hostUid: string;
        socketIndex: number;
        to?: 'bag' | 'stash';
        destroyChild?: boolean;
      };
      const host = next.ledger[hostUid];
      if (!host) return makeFailure('ILLEGAL', 'args.hostUid', 'existing_host_uid', hostUid, 'Host item not found');
      if (host.flags.frozenHeritage) {
        return makeFailure('UNSAFE', 'args.hostUid', 'unfrozen_item', hostUid, 'Frozen expert heritage cannot be modified');
      }
      const hostAccessible =
        host.location.kind === 'stash' ||
        ((host.location.kind === 'bag' || host.location.kind === 'equipped') &&
          host.location.slotId === sl.slotId);
      if (!hostAccessible) {
        return makeFailure(
          'OCCUPIED',
          'args.hostUid',
          `stash|own_slot:${sl.slotId}`,
          host.location,
          'Host item is occupied elsewhere'
        );
      }
      if (host.location.kind === 'stash' && !sl.atSafeZone) {
        return makeFailure(
          'UNSAFE',
          `slots.${sl.slotId}.atSafeZone`,
          true,
          false,
          'Safe zone required to unsocket items in shared stash'
        );
      }
      if (!Number.isInteger(socketIndex) || socketIndex < 0 || socketIndex >= host.sockets.length) {
        return makeFailure('ILLEGAL', 'args.socketIndex', `0..${host.sockets.length - 1}`, socketIndex, 'Invalid socketIndex');
      }
      const childUid = host.sockets[socketIndex];
      if (!childUid) {
        return makeFailure('ILLEGAL', `ledger.${hostUid}.sockets[${socketIndex}]`, 'occupied_socket', null, 'Socket is already empty');
      }

      const nextSocsRem = [...host.sockets];
      nextSocsRem[socketIndex] = null;
      host.sockets = nextSocsRem;
      host.revision += 1;
      if (host.quality === 'runeword') {
        const wasSuperior = host.origin.startsWith('runeword_superior:');
        host.defId = host.baseId;
        host.quality = wasSuperior ? 'superior' : 'normal';
        host.origin = wasSuperior ? 'drop:superior_base' : 'drop:white_base';
      }

      if (destroyChild) {
        delete next.ledger[childUid];
      } else if (to === 'stash') {
        if (!sl.atSafeZone) {
          return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Safe zone required to move unsocketed item to stash');
        }
        if (next.account.sharedStashUids.length >= next.account.stashCapacity) {
          return makeFailure('FULL', 'account.sharedStashUids', `< ${next.account.stashCapacity}`, next.account.sharedStashUids.length, 'Shared stash full');
        }
        next.account.sharedStashUids.push(childUid);
        next.ledger[childUid].location = { kind: 'stash' };
      } else {
        if (sl.bagUids.length >= sl.bagCapacity) {
          return makeFailure('FULL', `slots.${sl.slotId}.bagUids`, `< ${sl.bagCapacity}`, sl.bagUids.length, 'Character bag full');
        }
        sl.bagUids.push(childUid);
        next.ledger[childUid].location = { kind: 'bag', slotId: sl.slotId };
      }

      const reqAfterUnsoc = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqAfterUnsoc.valid) {
        const f0 = reqAfterUnsoc.unsatisfiedItems[0];
        return makeFailure('ILLEGAL', `equippedUids.${f0.equipSlot}`, f0.required, f0.actual, 'Unsocketing breaks equipment requirements');
      }
      const holdErrUnsoc = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
      if (holdErrUnsoc) return holdErrUnsoc;
      deltas.push(`unsocket:${hostUid}[${socketIndex}]`);
      break;
    }

    case 'place_charm': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { uid, col, row } = intent.args as { uid: string; col: number; row: number };
      const cItem = next.ledger[uid];
      if (!cItem || cItem.quality !== 'charm' || !sl.bagUids.includes(uid)) {
        return makeFailure('ILLEGAL', 'args.uid', 'charm_in_character_bag', uid, 'Charm must be in character bagUids');
      }
      const height = getCharmHeightFromItemV3(cItem, registry);
      const list = (sl.activeCharmPlacements ?? []).filter(p => p.uid !== uid);
      list.push({ uid, col, row, height });
      sl.activeCharmPlacements = list;
      const holdErrCharm = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
      if (holdErrCharm) return holdErrCharm;
      deltas.push(`place_charm:${sl.slotId}:${uid}@(${col},${row},h=${height})`);
      break;
    }

    case 'unplace_charm': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { uid } = intent.args as { uid: string };
      if (!sl.activeCharmPlacements?.some(p => p.uid === uid)) {
        return makeFailure('ILLEGAL', 'args.uid', 'active_placed_charm', uid, `Charm "${uid}" is not placed in active 10x4 zone`);
      }
      const preview = previewCharmRemovalRiskV3({
        snapshot: currentSnapshot,
        slotId: sl.slotId,
        charmUid: uid,
        registry,
      });
      for (const ls of preview.lostSunders) risks.push(`CHARM_REMOVE_LOSE_SUNDER:${ls}`);
      for (const bp of preview.breakpointChanges) risks.push(`CHARM_REMOVE_BREAKPOINT_DROP:${bp}`);
      sl.activeCharmPlacements = sl.activeCharmPlacements.filter(p => p.uid !== uid);

      const reqAfterCharm = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqAfterCharm.valid) {
        const f0 = reqAfterCharm.unsatisfiedItems[0];
        return makeFailure('ILLEGAL', `equippedUids.${f0.equipSlot}`, f0.required, f0.actual, 'Removing attribute charm breaks equipment requirements');
      }
      deltas.push(`unplace_charm:${sl.slotId}:${uid}`);
      break;
    }

    case 'set_mercenary': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const sl = slOrErr;
      const { mercenaryId } = intent.args as { mercenaryId: string | null };
      if (
        mercenaryId !== null &&
        mercenaryId !== 'act1_rogue' &&
        mercenaryId !== 'act2_desert' &&
        mercenaryId !== 'act3_ironwolf' &&
        mercenaryId !== 'act5_barbarian'
      ) {
        return makeFailure('ILLEGAL', 'args.mercenaryId', 'act1_rogue|act2_desert|act3_ironwolf|act5_barbarian|null', mercenaryId, 'Unknown mercenary archetype');
      }
      sl.activeMercenaryId = (mercenaryId as CharacterSlotV3['activeMercenaryId']) ?? undefined;
      const holdErrMerc = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
      if (holdErrMerc) return holdErrMerc;
      deltas.push(`set_mercenary:${sl.slotId}:${String(mercenaryId)}`);
      break;
    }

    case 'workshop_craft': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'workshop_craft requires intent.slot');
      }
      const craftArgs = (intent.args || {}) as Omit<WorkshopCraftRequestV3, 'slotId'>;
      const res = executeWorkshopCraftOnSnapshotV3(
        next,
        { ...craftArgs, slotId: intent.slot },
        registry
      );
      if (isIntentFailureV3(res)) return res;
      goldCost = res.preview.goldCost;
      Object.assign(matCosts, res.preview.materialsCost);
      for (const rw of res.preview.riskWarnings) risks.push(rw);
      deltas.push(`workshop_craft:${res.preview.action}:${res.resultUid}:fp=${res.fpSpent}:${res.detail}`);
      break;
    }

    case 'craft_orange_recipe': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'craft_orange_recipe requires intent.slot');
      }
      const { recipeIdOrName, sourceBlueUid, chosenElement, newUidOverride, strictStageGate } = (intent.args || {}) as {
        recipeIdOrName: string;
        sourceBlueUid: string;
        chosenElement?: 'fire' | 'cold' | 'light' | 'poison';
        newUidOverride?: string;
        strictStageGate?: boolean;
      };
      const res = executeOrangeRecipeCraftOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        recipeIdOrName,
        sourceBlueUid,
        chosenElement,
        newUidOverride,
        registry,
        strictStageGate,
      });
      if (isIntentFailureV3(res)) return res;
      const recSpec = ORANGE_RECIPE_BY_ID_V3[res.recipeId];
      goldCost = recSpec?.goldCost ?? 2000;
      if (recSpec) {
        matCosts.dust = (matCosts.dust ?? 0) + recSpec.dustCost;
        matCosts[recSpec.essenceKey] = (matCosts[recSpec.essenceKey] ?? 0) + recSpec.essenceCost;
      }
      deltas.push(`craft_orange_recipe:${res.recipeId}:${res.craftedUid}`);
      break;
    }

    case 'upgrade_rune': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'upgrade_rune requires intent.slot');
      }
      const { runeUids, newUidOverride } = (intent.args || {}) as {
        runeUids: [string, string, string];
        newUidOverride?: string;
      };
      const res = executeRuneUpgradeThreeToOneOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        runeUids,
        newUidOverride,
      });
      if (isIntentFailureV3(res)) return res;
      deltas.push(`upgrade_rune:${res.nextRuneId}:${res.upgradedRuneUid}`);
      break;
    }

    case 'salvage_item': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'salvage_item requires intent.slot');
      }
      const { itemUids } = (intent.args || {}) as { itemUids: string[] };
      if (!Array.isArray(itemUids) || itemUids.length === 0) {
        return makeFailure('ILLEGAL', 'args.itemUids', 'non_empty_array', itemUids, 'itemUids must be non-empty array');
      }
      const res = executeSalvageItemsOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        itemUids,
        registry,
      });
      if (isIntentFailureV3(res)) return res;
      for (const ex of res.preview.excludedItems) {
        reasons.push(`EXCLUDED:${ex.uid}:${ex.reason}:${ex.remainingLoadoutRefs.join('|')}`);
      }
      deltas.push(`salvage_items:${res.salvagedUids.length}`);
      break;
    }

    case 'gamble_item': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'gamble_item requires intent.slot');
      }
      const { familyCode, newUidOverride } = (intent.args || {}) as { familyCode: string; newUidOverride?: string };
      const res = executeGambleItemOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        familyCode,
        newUidOverride,
        registry,
      });
      if (isIntentFailureV3(res)) return res;
      goldCost = res.goldSpent;
      deltas.push(`gamble_item:${familyCode}:${res.quality}:${res.gambledUid}`);
      break;
    }

    case 'repair_item': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'repair_item requires intent.slot');
      }
      const { itemUid } = (intent.args || {}) as { itemUid: string };
      const res = executeRepairItemOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        itemUid,
      });
      if (isIntentFailureV3(res)) return res;
      goldCost = res.goldSpent;
      deltas.push(`repair_item:${itemUid}:+${res.restoredDurability}`);
      break;
    }

    case 'revive_mercenary': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'revive_mercenary requires intent.slot');
      }
      const res = executeReviveMercenaryOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
      });
      if (isIntentFailureV3(res)) return res;
      goldCost = res.goldSpent;
      deltas.push(`revive_mercenary:${intent.slot}`);
      break;
    }

    case 'claim_grail_milestone': {
      const { volume, milestonePct } = (intent.args || {}) as { volume: GrailVolumeIdV3; milestonePct: 50 | 100 };
      const res = executeClaimGrailMilestoneOnSnapshotV3({
        nextSnapshot: next,
        volume,
        milestonePct,
      });
      if (isIntentFailureV3(res)) return res;
      deltas.push(`claim_grail_milestone:${res.rewardKey}:${res.materialKey}+${res.amount}`);
      break;
    }

    case 'claim_first_act_reward': {
      if (!intent.slot) {
        return makeFailure('ILLEGAL', 'intent.slot', 'existing_slot_id', intent.slot, 'claim_first_act_reward requires intent.slot');
      }
      const { rewardTier, chosenIdOrAlias, newUidOverride } = (intent.args || {}) as {
        rewardTier: 'nightmare_act1_jewel' | 'hell_act1_sunder';
        chosenIdOrAlias: string;
        newUidOverride?: string;
      };
      const res = executeClaimFirstActChoiceOnSnapshotV3({
        nextSnapshot: next,
        slotId: intent.slot,
        rewardTier,
        chosenIdOrAlias,
        newUidOverride,
      });
      if (isIntentFailureV3(res)) return res;
      deltas.push(`claim_first_act_reward:${res.rewardKey}:${res.grantedUid}`);
      break;
    }

    case 'set_tracked_target': {
      const { targetId } = (intent.args || {}) as { targetId: string | null };
      if (targetId !== null && (typeof targetId !== 'string' || !targetId.trim())) {
        return makeFailure('ILLEGAL', 'args.targetId', 'string|null', targetId, 'Invalid targetId');
      }
      const prevTarget = next.account.trackedTargetId ?? null;
      if (prevTarget && targetId && prevTarget !== targetId) {
        risks.push(`REPLACES_TRACKED_TARGET:${prevTarget}->${targetId}`);
      }
      next.account.trackedTargetId = targetId;
      deltas.push(`set_tracked_target:${String(targetId)}`);
      break;
    }

    case 'safe_deposit_expedition': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const { clearedDifficulty, clearedWorldTier, clearedNodeId, victoryOnD15 } = (intent.args || {}) as {
        clearedDifficulty?: DifficultyIdV3;
        clearedWorldTier?: WorldTierV3;
        clearedNodeId?: string;
        victoryOnD15?: boolean;
      };
      const res = depositExpeditionLootAtCampV3({
        snapshot: next,
        slotId: slOrErr.slotId,
        clearedDifficulty,
        clearedWorldTier,
        clearedNodeId,
        victoryOnD15,
      });
      if (res.ok === false) {
        const err = res as { ok: false; reason: string; requiredSlots: number; availableSlots: number };
        return makeFailure('FULL', 'stagingUids', err.requiredSlots, err.availableSlots, err.reason);
      }
      deltas.push(`safe_deposit:${slOrErr.slotId}:items=${res.depositedItemUids.length}:grail=${res.newlyUnlockedGrailKeys.length}`);
      break;
    }

    case 'risky_retreat_expedition': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const { uncommittedBagUids } = (intent.args || {}) as { uncommittedBagUids?: string[] };
      const res = retreatWithExpeditionLossV3({
        snapshot: next,
        slotId: slOrErr.slotId,
        uncommittedBagUids,
      });
      risks.push('EXPEDITION_LOSSY_RETREAT_FORFEITS_STAGED_LOOT');
      deltas.push(`risky_retreat:${slOrErr.slotId}:lost=${res.lostItemUids.length}`);
      break;
    }

    case 'enter_endgame_challenge': {
      const slOrErr = requireActiveAliveSlot(intent.slot);
      if ('ok' in slOrErr) return slOrErr;
      const { challengeId, worldTier } = (intent.args || {}) as {
        challengeId: EndgameChallengeIdV3;
        worldTier?: WorldTierV3;
      };
      const res = enterEndgameChallengeAtomicV3({
        snapshot: next,
        slotId: slOrErr.slotId,
        challengeId,
        worldTier,
      });
      if (res.ok === false) {
        const err = res as { ok: false; code: 'ILLEGAL' | 'COST' | 'UNSAFE'; reason: string };
        return makeFailure(err.code, 'args.challengeId', challengeId, null, err.reason);
      }
      if (!res.resumedExisting) {
        const chSpec = ENDGAME_CHALLENGES_V3[challengeId];
        if (chSpec) {
          matCosts[chSpec.ticketMaterialKey] = (matCosts[chSpec.ticketMaterialKey] ?? 0) + chSpec.ticketCost;
        }
      }
      deltas.push(`enter_challenge:${challengeId}:resumed=${res.resumedExisting}`);
      break;
    }

    case 'delete_loadout': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      const presetId = String(intent.args?.presetId || '');
      const pIdx = sl.loadouts.findIndex(p => p.presetId === presetId);
      if (pIdx < 0) {
        return makeFailure('ILLEGAL', 'args.presetId', 'existing_preset_id', presetId, `Preset "${presetId}" not found`);
      }
      sl.loadouts.splice(pIdx, 1);
      deltas.push(`delete_loadout:${sl.slotId}:${presetId}`);
      break;
    }

    case 'rename_hero': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      const nm = validateCampfireHeroNameV3(String(intent.args?.heroName || ''));
      if (!nm.valid) {
        return makeFailure('ILLEGAL', 'args.heroName', 'valid_hero_name', intent.args?.heroName, nm.reasonMessageZh);
      }
      sl.heroName = nm.normalizedName;
      deltas.push(`rename_hero:${sl.slotId}:${nm.normalizedName}`);
      break;
    }

    case 'respec_or_change_points': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      if (!sl.atSafeZone) {
        return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Respec requires safe zone');
      }
      const useFree = (sl.freeRespecsRemaining ?? 0) > 0;
      const fee = useFree ? 0 : calcRespecGoldCostV3(sl.level);
      if (!useFree && next.account.gold < fee) {
        return makeFailure('COST', 'account.gold', fee, next.account.gold, 'Insufficient gold for respec');
      }
      if (useFree) {
        sl.freeRespecsRemaining = Math.max(0, (sl.freeRespecsRemaining ?? 1) - 1);
      } else {
        next.account.gold -= fee;
        goldCost += fee;
      }
      sl.allocatedAttrs = { str: 0, dex: 0, vit: 0, ene: 0 };
      sl.priHardRanks = { P: 0, Q: 0, T: 0, U: 0 };
      sl.secHardRanks = { r: 0, t: 0, k: 0 };
      sl.mutexNode = 'none';
      sl.primaryRouteLocked = false;
      sl.secondaryRouteLocked = false;
      deltas.push(`respec:${sl.slotId}:free=${useFree}:fee=${fee}`);
      break;
    }

    case 'set_build_goal': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      if (!intent.args?.goal || typeof intent.args.goal !== 'object') {
        return makeFailure('ILLEGAL', 'args.goal', 'SerializedBuildGoalV3', intent.args?.goal, 'Invalid build goal payload');
      }
      sl.activeGoalConfig = deepCloneV3(intent.args.goal);
      deltas.push(`set_build_goal:${sl.slotId}:${sl.activeGoalConfig?.objective ?? 'balanced'}`);
      break;
    }

    case 'set_tactics_config': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      const tacVal = validateTacticsConfigV3(intent.args?.tactics);
      if (isIntentFailureV3(tacVal)) return tacVal;
      sl.activeTacticsConfig = tacVal.normalized;
      deltas.push(`set_tactics_config:${sl.slotId}:rows=${tacVal.normalized.rows.length}`);
      break;
    }

    case 'set_automation_auth': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      if (!intent.args?.auth || typeof intent.args.auth !== 'object') {
        return makeFailure('ILLEGAL', 'args.auth', 'OfflineAndMapAuthorizationV3', intent.args?.auth, 'Invalid automation auth payload');
      }
      sl.automationAuth = deepCloneV3(intent.args.auth);
      deltas.push(`set_automation_auth:${sl.slotId}`);
      break;
    }

    case 'apply_recommended_loadout': {
      const sl = requireActiveAliveSlot(intent.slot);
      if ("ok" in sl) return sl;
      if (!sl.atSafeZone) {
        return makeFailure('UNSAFE', `slots.${sl.slotId}.atSafeZone`, true, false, 'Safe zone required to apply loadout');
      }
      const eqMap = (intent.args?.equippedUids || {}) as Partial<Record<EquipSlotV3, string>>;
      for (const [eqS, uid] of Object.entries(eqMap)) {
        if (!uid) continue;
        const it = next.ledger[uid];
        if (!it) return makeFailure('ILLEGAL', `args.equippedUids.${eqS}`, 'existing_uid', uid, 'Missing item');
        sl.bagUids = sl.bagUids.filter(u => u !== uid);
        next.account.sharedStashUids = next.account.sharedStashUids.filter(u => u !== uid);
        sl.equippedUids[eqS as EquipSlotV3] = uid;
        it.location = { kind: 'equipped', slotId: sl.slotId, equipSlot: eqS as EquipSlotV3 };
      }
      const holdErr = validateEquippedHoldingAndReplacementV3(sl, next.ledger, registry, risks, reasons);
      if (holdErr) return holdErr;
      const reqCheck = verifyAcyclicEquipmentRequirementsV3(sl, next.ledger, registry);
      if (!reqCheck.valid) {
        return makeFailure('ILLEGAL', 'equippedUids', 'acyclic_requirements_met', reqCheck.unsatisfiedItems.map(u => u.uid), 'Unmet requirements');
      }
      deltas.push(`apply_recommended_loadout:${sl.slotId}`);
      break;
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
