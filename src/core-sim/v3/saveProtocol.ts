/**
 * V3 Domain Save Protocol, Strict Invariant Validator, Expert Heritage Freeze & Isolated Import (`src/core-sim/v3/saveProtocol.ts`)
 * Implements Q4, Q31, Q66, Q93, Q124, Q129, Q130 across ARCHITECTURE.md §存档协议与恢复:
 *  - Domain snapshot `{schema, contentRev, domain, rev, account, slots, ledger, claim, clock, rng, checksum}`
 *  - Strict field whitelist: any unknown or deprecated legacy V2 field immediately fails validation with exact path
 *  - Future schema versions rejected; missing item definitions quarantined without swallowing items
 *  - Bijective single-location UID ledger check + cyclic socketing (`A -> B -> A`) rejection
 *  - Expert (`expert`) permadeath freezes character + equipped + bag + staging + ground + socketed children while preserving domain stash; loadout references cannot extract frozen heritage
 *  - Whole-save isolated import preview & backup-before-replace with monotonic `claim` watermark
 */

import {
  computeDomainSnapshotChecksumV3,
  compareCodePointsV3,
  verifyDomainSnapshotChecksumV3,
} from './cryptoSha256';
import { DefinitionRegistryV3 } from './definitions';
import {
  calcLevelPointBudgetV3,
  MAX_HERO_LEVEL_V3,
  PRIMARY_SLOT_HARD_CAPS_V3,
  resolvePrimarySkillTreeV3,
  resolveSecondaryPoolV3,
} from './pointsAndPools';
import { IsolatedRngBankV3 } from './rng';
import {
  CharacterSlotV3,
  DomainIdV3,
  DomainSnapshotV3,
  EquipSlotV3,
  IntentErrorCodeV3,
  IntentFailureV3,
  isIntentFailureV3,
  ItemInstanceV3,
  SkillSlotKeyV3,
  V3_CONTENT_REV_S1,
  V3_LOGIC_FRAME_MS,
  V3_RNG_ALGO_VERSION,
  V3_SCHEMA_VERSION,
} from './types';

export function buildV3NamespacePrefix(accountId: string, domain: DomainIdV3): string {
  if (!accountId || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
    throw new Error(`[V3 SaveProtocol] Invalid accountId "${String(accountId)}"`);
  }
  if (domain !== 'normal' && domain !== 'expert') {
    throw new Error(`[V3 SaveProtocol] Invalid domain "${String(domain)}"`);
  }
  return `pd:v3:${accountId}:${domain}`;
}

export function deepCloneV3<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export function signDomainSnapshotV3(
  unsignedOrSigned: Omit<DomainSnapshotV3, 'checksum'> | DomainSnapshotV3
): DomainSnapshotV3 {
  const clone = deepCloneV3(unsignedOrSigned) as DomainSnapshotV3;
  clone.checksum = computeDomainSnapshotChecksumV3(clone);
  return clone;
}

export function createFreshDomainSnapshotV3(params: {
  accountId: string;
  domain: DomainIdV3;
  masterSeed: number;
  contentRev?: string;
}): DomainSnapshotV3 {
  const { accountId, domain, masterSeed } = params;
  buildV3NamespacePrefix(accountId, domain);
  const rngBank = IsolatedRngBankV3.fromMasterSeed(masterSeed);

  const raw: Omit<DomainSnapshotV3, 'checksum'> = {
    schema: V3_SCHEMA_VERSION,
    contentRev: params.contentRev ?? V3_CONTENT_REV_S1,
    domain,
    rev: 1,
    account: {
      accountId,
      gold: 0,
      materials: {},
      runes: {},
      unlockedGrailKeys: [],
      unlockedCodexKeys: [],
      unlockedRecipes: [],
      sharedStashUids: [],
      stashCapacity: 200,
    },
    slots: {},
    ledger: {},
    claim: {
      highWaterMarkRev: 1,
      claimedRewardKeys: [],
      lastOfflineClaimLogicalFrame: 0,
    },
    clock: {
      frameMs: V3_LOGIC_FRAME_MS,
      logicalFrame: 0,
    },
    rng: rngBank.snapshot(),
  };

  return signDomainSnapshotV3(raw);
}

const SNAPSHOT_ALLOWED_KEYS = new Set([
  'schema',
  'contentRev',
  'domain',
  'rev',
  'account',
  'slots',
  'ledger',
  'claim',
  'clock',
  'rng',
  'checksum',
]);

const ACCOUNT_ALLOWED_KEYS = new Set([
  'accountId',
  'gold',
  'materials',
  'runes',
  'unlockedGrailKeys',
  'unlockedCodexKeys',
  'unlockedRecipes',
  'sharedStashUids',
  'stashCapacity',
  'uniquePityMissCount',
  'trackedTargetId',
  'cosmeticFullGrailUnlocked',
  'lastActiveSlotId',
  'offlineState',
]);

const SLOT_ALLOWED_KEYS = new Set([
  'slotId',
  'heroName',
  'level',
  'xp',
  'primaryMastery',
  'secondaryMastery',
  'routeBranch',
  'secRouteBranch',
  'mutexNode',
  'routePolarity',
  'summonFormation',
  'allocatedAttrs',
  'priHardRanks',
  'secHardRanks',
  'equippedUids',
  'bagUids',
  'stagingUids',
  'groundUids',
  'bagCapacity',
  'stagingCapacity',
  'loadouts',
  'atSafeZone',
  'frozenByExpertDeath',
  'quarantinedReasons',
  'currentMapId',
  'activeMercenaryId',
  'activeCharmPlacements',
  'unlockedDifficulty',
  'unlockedWorldTier',
  'clearedNodesByDiff',
  'clearedHellWorldTierD15',
  'pendingStagingGold',
  'pendingStagingMaterials',
  'activeEndgameEncounter',
  'effectivePlayFrames',
  'mercenaryAlive',
  'freeRespecsRemaining',
  'registeredPointTableHashes',
  'activeGoalConfig',
  'activeTacticsConfig',
  'automationAuth',
  'pendingExpertDangerEvent',
  'beltPotions',
  'primaryRouteLocked',
  'secondaryRouteLocked',
  'uncommittedBagUids',
]);

const CHARM_PLACEMENT_ALLOWED_KEYS = new Set(['uid', 'col', 'row', 'height']);
const VALID_MERCENARY_IDS = new Set([
  'act1_rogue',
  'act2_desert',
  'act3_ironwolf',
  'act5_barbarian',
]);

const ITEM_ALLOWED_KEYS = new Set([
  'uid',
  'defId',
  'baseId',
  'ilvl',
  'quality',
  'implicit',
  'fixed',
  'rolls',
  'fp',
  'sockets',
  'durability',
  'flags',
  'origin',
  'revision',
  'location',
]);

const ITEM_FLAGS_ALLOWED_KEYS = new Set([
  'locked',
  'corrupted',
  'ethereal',
  'identified',
  'frozenHeritage',
  'quarantinedMissingDef',
  't0RerolledAffixIds',
  't1UpgradedOnce',
  'coloredSocketPunchedOnce',
  'corruptModEffectId',
]);

const ROLL_ALLOWED_KEYS = new Set([
  'affixDefId',
  'group',
  'tier',
  'rawValue',
  'natural',
  'locked',
]);

const CLAIM_ALLOWED_KEYS = new Set([
  'highWaterMarkRev',
  'claimedRewardKeys',
  'lastOfflineClaimLogicalFrame',
]);

const CLOCK_ALLOWED_KEYS = new Set(['frameMs', 'logicalFrame']);

const RNG_BANK_ALLOWED_KEYS = new Set(['combat', 'loot', 'workshop']);

const RNG_STREAM_ALLOWED_KEYS = new Set(['algo', 'initialSeed', 'state', 'cursor']);
const ALL_EQUIP_SLOTS = new Set<EquipSlotV3>([
  'main_hand',
  'off_hand',
  'alt_main_hand',
  'alt_off_hand',
  'helm',
  'armor',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring_1',
  'ring_2',
  'merc_weapon',
  'merc_off_hand',
  'merc_helm',
  'merc_armor',
]);

const VALID_FORMATIONS = new Set(['legion', 'elite', 'balanced', 'guardian', 'custom']);

function fail(
  code: IntentErrorCodeV3,
  field: string,
  required: unknown,
  actual: unknown,
  reason: string
): IntentFailureV3 {
  return { ok: false, code, field, required, actual, reason };
}

function assertOnlyAllowedKeys(
  obj: unknown,
  allowed: ReadonlySet<string>,
  path: string
): IntentFailureV3 | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return fail('ILLEGAL', path, 'plain_object', typeof obj, `Expected plain object at ${path}`);
  }
  const rec = obj as Record<string, unknown>;
  for (const k of Object.keys(rec)) {
    if (!allowed.has(k)) {
      return fail(
        'ILLEGAL',
        `${path}.${k}`,
        'valid_v3_schema_field',
        k,
        `Unknown or deprecated field "${k}" rejected at ${path}.${k}`
      );
    }
  }
  return null;
}

export interface SnapshotValidationOptionsV3 {
  expectedDomain?: DomainIdV3;
  expectedAccountId?: string;
  verifyChecksum?: boolean;
  registry?: DefinitionRegistryV3;
  /** On import, missing definitions must strictly reject (`true`); on runtime load, quarantine (`false`) */
  rejectUnknownDefinitions?: boolean;
}

export function validateDomainSnapshotV3(
  rawCandidate: unknown,
  opts: SnapshotValidationOptionsV3 = {}
): { ok: true; snapshot: DomainSnapshotV3; quarantinedItemUids: string[] } | IntentFailureV3 {
  try {
    return validateDomainSnapshotV3Inner(rawCandidate, opts);
  } catch (e: any) {
    return fail(
      'ILLEGAL',
      '$',
      'valid_v3_snapshot',
      undefined,
      `Malformed snapshot rejected: ${e?.message || String(e)}`
    );
  }
}

function validateDomainSnapshotV3Inner(
  rawCandidate: unknown,
  opts: SnapshotValidationOptionsV3 = {}
): { ok: true; snapshot: DomainSnapshotV3; quarantinedItemUids: string[] } | IntentFailureV3 {
  const topKeyErr = assertOnlyAllowedKeys(rawCandidate, SNAPSHOT_ALLOWED_KEYS, '$');
  if (topKeyErr) return topKeyErr;
  const snap = rawCandidate as DomainSnapshotV3;

  if (typeof snap.schema !== 'number' || !Number.isInteger(snap.schema) || snap.schema < 1) {
    return fail('ILLEGAL', '$.schema', V3_SCHEMA_VERSION, snap.schema, 'Invalid schema version');
  }
  if (snap.schema > V3_SCHEMA_VERSION) {
    return fail(
      'ILLEGAL',
      '$.schema',
      `<= ${V3_SCHEMA_VERSION}`,
      snap.schema,
      `Future schema version ${snap.schema} rejected`
    );
  }
  if (snap.domain !== 'normal' && snap.domain !== 'expert') {
    return fail('DOMAIN', '$.domain', 'normal|expert', snap.domain, 'Invalid domain');
  }
  if (opts.expectedDomain && snap.domain !== opts.expectedDomain) {
    return fail(
      'DOMAIN',
      '$.domain',
      opts.expectedDomain,
      snap.domain,
      `Cross-domain snapshot rejected (expected ${opts.expectedDomain}, got ${snap.domain})`
    );
  }
  if (typeof snap.rev !== 'number' || !Number.isInteger(snap.rev) || snap.rev < 0) {
    return fail('ILLEGAL', '$.rev', 'integer >= 0', snap.rev, 'Invalid snapshot revision');
  }

  if (opts.verifyChecksum !== false) {
    const chk = verifyDomainSnapshotChecksumV3(snap);
    if (!chk.valid) {
      return fail(
        'IO',
        '$.checksum',
        chk.expectedChecksum,
        chk.actualChecksum,
        'SHA-256 checksum mismatch'
      );
    }
  }

  const accErr = assertOnlyAllowedKeys(snap.account, ACCOUNT_ALLOWED_KEYS, '$.account');
  if (accErr) return accErr;
  if (opts.expectedAccountId && snap.account.accountId !== opts.expectedAccountId) {
    return fail(
      'DOMAIN',
      '$.account.accountId',
      opts.expectedAccountId,
      snap.account.accountId,
      'Account namespace mismatch'
    );
  }
  if (typeof snap.account.gold !== 'number' || !Number.isFinite(snap.account.gold) || snap.account.gold < 0) {
    return fail('COST', '$.account.gold', '>= 0', snap.account.gold, 'Negative or non-finite gold');
  }
  for (const mapKey of ['materials', 'runes'] as const) {
    const mapVal = snap.account[mapKey];
    if (mapVal !== undefined && (!mapVal || typeof mapVal !== 'object' || Array.isArray(mapVal))) {
      return fail('ILLEGAL', `$.account.${mapKey}`, 'plain_object', mapVal, `${mapKey} must be an object`);
    }
  }
  for (const listKey of ['unlockedGrailKeys', 'unlockedCodexKeys', 'unlockedRecipes', 'sharedStashUids'] as const) {
    const listVal = snap.account[listKey];
    if (listVal !== undefined && !Array.isArray(listVal)) {
      return fail('ILLEGAL', `$.account.${listKey}`, 'array', listVal, `${listKey} must be an array`);
    }
  }
  if (!Array.isArray(snap.account.sharedStashUids)) {
    return fail('ILLEGAL', '$.account.sharedStashUids', 'array', snap.account.sharedStashUids, 'sharedStashUids must be an array');
  }
  for (const [mk, mv] of Object.entries(snap.account.materials || {})) {
    if (typeof mv !== 'number' || !Number.isFinite(mv) || mv < 0) {
      return fail('COST', `$.account.materials.${mk}`, '>= 0', mv, 'Negative material count');
    }
  }
  for (const [rk, rv] of Object.entries(snap.account.runes || {})) {
    if (typeof rv !== 'number' || !Number.isInteger(rv) || rv < 0) {
      return fail('COST', `$.account.runes.${rk}`, 'integer >= 0', rv, 'Negative rune count');
    }
  }

  // Claim, Clock & RNG strict whitelist and bounds validation
  const claimErr = assertOnlyAllowedKeys(snap.claim, CLAIM_ALLOWED_KEYS, '$.claim');
  if (claimErr) return claimErr;
  if (
    !Number.isInteger(snap.claim.highWaterMarkRev) ||
    snap.claim.highWaterMarkRev < 0 ||
    !Array.isArray(snap.claim.claimedRewardKeys) ||
    snap.claim.claimedRewardKeys.some(k => typeof k !== 'string' || !k) ||
    !Number.isInteger(snap.claim.lastOfflineClaimLogicalFrame) ||
    snap.claim.lastOfflineClaimLogicalFrame < 0
  ) {
    return fail('ILLEGAL', '$.claim', 'valid_claim_watermark', snap.claim, 'Invalid claim watermark fields');
  }

  const clockErr = assertOnlyAllowedKeys(snap.clock, CLOCK_ALLOWED_KEYS, '$.clock');
  if (clockErr) return clockErr;
  if (
    snap.clock.frameMs !== V3_LOGIC_FRAME_MS ||
    typeof snap.clock.logicalFrame !== 'number' ||
    !Number.isInteger(snap.clock.logicalFrame) ||
    snap.clock.logicalFrame < 0 ||
    snap.clock.logicalFrame > 1e12
  ) {
    return fail(
      'ILLEGAL',
      '$.clock',
      'valid 40ms logical clock in [0, 1e12]',
      snap.clock,
      'Out-of-bounds or invalid logical clock'
    );
  }

  const rngBankErr = assertOnlyAllowedKeys(snap.rng, RNG_BANK_ALLOWED_KEYS, '$.rng');
  if (rngBankErr) return rngBankErr;
  for (const streamName of ['combat', 'loot', 'workshop'] as const) {
    const st = snap.rng?.[streamName];
    const stKeyErr = assertOnlyAllowedKeys(st, RNG_STREAM_ALLOWED_KEYS, `$.rng.${streamName}`);
    if (stKeyErr) return stKeyErr;
    if (
      st.algo !== V3_RNG_ALGO_VERSION ||
      !Number.isInteger(st.initialSeed) ||
      (st.initialSeed >>> 0) === 0 ||
      !Number.isInteger(st.state) ||
      (st.state >>> 0) === 0 ||
      !Number.isInteger(st.cursor) ||
      st.cursor < 0
    ) {
      return fail('ILLEGAL', `$.rng.${streamName}`, V3_RNG_ALGO_VERSION, st, 'Invalid RNG stream state');
    }
  }

  // Track every container reference to enforce bijective single-location ownership
  const referencedLocations = new Map<string, string>();
  const registerContainerUid = (uid: string, locKey: string, fieldPath: string): IntentFailureV3 | null => {
    if (typeof uid !== 'string' || !uid) {
      return fail('ILLEGAL', fieldPath, 'non_empty_uid', uid, 'Empty item UID in container');
    }
    if (referencedLocations.has(uid)) {
      return fail(
        'OCCUPIED',
        fieldPath,
        'unique_single_location',
        { duplicateUid: uid, firstAt: referencedLocations.get(uid), secondAt: locKey },
        `Duplicate UID "${uid}" referenced in multiple locations`
      );
    }
    if (!snap.ledger[uid]) {
      return fail('ILLEGAL', fieldPath, 'existing_ledger_uid', uid, `Dangling UID "${uid}" not in ledger`);
    }
    referencedLocations.set(uid, locKey);
    return null;
  };

  for (let i = 0; i < snap.account.sharedStashUids.length; i++) {
    const err = registerContainerUid(
      snap.account.sharedStashUids[i],
      'stash',
      `$.account.sharedStashUids[${i}]`
    );
    if (err) return err;
  }

  // Validate slots, levels, point budgets, and slot containers
  if (!snap.slots || typeof snap.slots !== 'object' || Array.isArray(snap.slots)) {
    return fail('ILLEGAL', '$.slots', 'record', snap.slots, 'slots must be an object');
  }
  for (const [slotKey, slot] of Object.entries(snap.slots)) {
    const sPath = `$.slots.${slotKey}`;
    const sErr = assertOnlyAllowedKeys(slot, SLOT_ALLOWED_KEYS, sPath);
    if (sErr) return sErr;
    if (slot.slotId !== slotKey) {
      return fail('ILLEGAL', `${sPath}.slotId`, slotKey, slot.slotId, 'slotId key mismatch');
    }
    if (!Number.isInteger(slot.level) || slot.level < 1 || slot.level > MAX_HERO_LEVEL_V3) {
      return fail('ILLEGAL', `${sPath}.level`, `1..${MAX_HERO_LEVEL_V3}`, slot.level, 'Out-of-bounds character level');
    }
    if (slot.routePolarity !== undefined && slot.routePolarity !== 'cold' && slot.routePolarity !== 'fire') {
      return fail('ILLEGAL', `${sPath}.routePolarity`, 'cold|fire', slot.routePolarity, 'Invalid routePolarity');
    }
    if (
      slot.equippedUids !== undefined &&
      (!slot.equippedUids || typeof slot.equippedUids !== 'object' || Array.isArray(slot.equippedUids))
    ) {
      return fail('ILLEGAL', `${sPath}.equippedUids`, 'plain_object', slot.equippedUids, 'equippedUids must be an object');
    }
    for (const listKey of ['bagUids', 'stagingUids', 'groundUids', 'loadouts'] as const) {
      const listVal = slot[listKey];
      if (!Array.isArray(listVal)) {
        return fail('ILLEGAL', `${sPath}.${listKey}`, 'array', listVal, `${listKey} must be an array`);
      }
    }
    if (
      slot.quarantinedReasons !== undefined &&
      (!Array.isArray(slot.quarantinedReasons) || slot.quarantinedReasons.some((r: unknown) => typeof r !== 'string'))
    ) {
      return fail('ILLEGAL', `${sPath}.quarantinedReasons`, 'string_array', slot.quarantinedReasons, 'quarantinedReasons must be a string array');
    }
    if (slot.summonFormation !== undefined && !VALID_FORMATIONS.has(slot.summonFormation)) {
      return fail(
        'ILLEGAL',
        `${sPath}.summonFormation`,
        'legion|elite|balanced|guardian|custom',
        slot.summonFormation,
        'Invalid summonFormation'
      );
    }
    const budget = calcLevelPointBudgetV3(slot.level);
    const attrSpent =
      (slot.allocatedAttrs?.str ?? -1) +
      (slot.allocatedAttrs?.dex ?? -1) +
      (slot.allocatedAttrs?.vit ?? -1) +
      (slot.allocatedAttrs?.ene ?? -1);
    if (
      [slot.allocatedAttrs?.str, slot.allocatedAttrs?.dex, slot.allocatedAttrs?.vit, slot.allocatedAttrs?.ene].some(
        v => typeof v !== 'number' || !Number.isInteger(v) || v < 0
      ) ||
      attrSpent > budget.attributePointsMax
    ) {
      return fail(
        'ILLEGAL',
        `${sPath}.allocatedAttrs`,
        `<= ${budget.attributePointsMax}`,
        attrSpent,
        'Illegal or over-cap allocated attribute points'
      );
    }

    let priHardSum = 0;
    for (const sk of ['P', 'Q', 'T', 'U'] as SkillSlotKeyV3[]) {
      const v = slot.priHardRanks?.[sk];
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > PRIMARY_SLOT_HARD_CAPS_V3[sk]) {
        return fail('ILLEGAL', `${sPath}.priHardRanks.${sk}`, `0..${PRIMARY_SLOT_HARD_CAPS_V3[sk]}`, v, 'Illegal primary skill rank');
      }
      priHardSum += v;
    }
    if (priHardSum > budget.primaryPoolMax) {
      return fail('ILLEGAL', `${sPath}.priHardRanks`, `<= ${budget.primaryPoolMax}`, priHardSum, 'Over-cap primary points');
    }

    const { r, t, k } = slot.secHardRanks || { r: -1, t: -1, k: -1 };
    if (
      !Number.isInteger(r) || r < 0 || r > 15 ||
      !Number.isInteger(t) || t < 0 || t > 10 ||
      !Number.isInteger(k) || k < 0 || k > 10 ||
      r + t + k > budget.secondaryPoolMax
    ) {
      return fail('ILLEGAL', `${sPath}.secHardRanks`, `<= ${budget.secondaryPoolMax}`, slot.secHardRanks, 'Over-cap secondary points');
    }
    // Enforce exact skill tree unlock reachability, mutex >= 10 hard pts, and secondary mastery rules
    try {
      if (slot.secondaryMastery !== null && slot.secondaryMastery === slot.primaryMastery) {
        throw new Error(`[V3 SecondaryPool] Secondary mastery cannot equal primary mastery ("${slot.primaryMastery}")`);
      }
      const priTree = resolvePrimarySkillTreeV3(slot.level, slot.priHardRanks, {}, slot.mutexNode);
      resolveSecondaryPoolV3(
        slot.level,
        slot.primaryMastery,
        slot.level >= 10 ? slot.secondaryMastery : null,
        slot.secRouteBranch,
        slot.secHardRanks,
        priTree.totalHardPoints
      );
    } catch (e: any) {
      return fail(
        'ILLEGAL',
        `${sPath}.skills`,
        'valid_v3_skill_pool_and_unlock_rules',
        {
          primaryMastery: slot.primaryMastery,
          secondaryMastery: slot.secondaryMastery,
          priHardRanks: slot.priHardRanks,
          secHardRanks: slot.secHardRanks,
          mutexNode: slot.mutexNode,
        },
        e?.message || 'Illegal skill tree / mastery configuration'
      );
    }

    for (const [eqSlot, uid] of Object.entries(slot.equippedUids || {})) {
      if (!ALL_EQUIP_SLOTS.has(eqSlot as EquipSlotV3)) {
        return fail('ILLEGAL', `${sPath}.equippedUids.${eqSlot}`, 'valid_equip_slot', eqSlot, 'Unknown equip slot');
      }
      if (uid) {
        const err = registerContainerUid(uid, `equipped:${slotKey}:${eqSlot}`, `${sPath}.equippedUids.${eqSlot}`);
        if (err) return err;
      }
    }
    for (let i = 0; i < slot.bagUids.length; i++) {
      const err = registerContainerUid(slot.bagUids[i], `bag:${slotKey}`, `${sPath}.bagUids[${i}]`);
      if (err) return err;
    }
    for (let i = 0; i < slot.stagingUids.length; i++) {
      const err = registerContainerUid(slot.stagingUids[i], `staging:${slotKey}`, `${sPath}.stagingUids[${i}]`);
      if (err) return err;
    }
    for (let i = 0; i < slot.groundUids.length; i++) {
      const err = registerContainerUid(slot.groundUids[i], `ground:${slotKey}`, `${sPath}.groundUids[${i}]`);
      if (err) return err;
    }

    if (
      slot.uncommittedBagUids !== undefined &&
      (!Array.isArray(slot.uncommittedBagUids) ||
        slot.uncommittedBagUids.some(uid => typeof uid !== 'string' || !uid) ||
        new Set(slot.uncommittedBagUids).size !== slot.uncommittedBagUids.length ||
        slot.uncommittedBagUids.some(uid => !slot.bagUids.includes(uid)))
    ) {
      return fail('ILLEGAL', `${sPath}.uncommittedBagUids`, 'unique_non_empty_uid_array', slot.uncommittedBagUids, 'Invalid uncommitted expedition UID list');
    }

    if (slot.loadouts.length > 6) {
      return fail('FULL', `${sPath}.loadouts`, '<= 6', slot.loadouts.length, 'Max 6 loadout presets per character (Q92)');
    }
    if (
      slot.activeMercenaryId !== undefined &&
      slot.activeMercenaryId !== null &&
      !VALID_MERCENARY_IDS.has(slot.activeMercenaryId)
    ) {
      return fail(
        'ILLEGAL',
        `${sPath}.activeMercenaryId`,
        'act1_rogue|act2_desert|act3_ironwolf|act5_barbarian|null',
        slot.activeMercenaryId,
        'Invalid activeMercenaryId'
      );
    }
    if (slot.activeCharmPlacements !== undefined) {
      if (!Array.isArray(slot.activeCharmPlacements)) {
        return fail('ILLEGAL', `${sPath}.activeCharmPlacements`, 'array', slot.activeCharmPlacements, 'activeCharmPlacements must be array');
      }
      const bagSet = new Set(slot.bagUids);
      const usedCells = new Set<string>();
      const seenPlacedUids = new Set<string>();
      const seenSunders = new Set<string>();
      for (let cIdx = 0; cIdx < slot.activeCharmPlacements.length; cIdx++) {
        const pl = slot.activeCharmPlacements[cIdx];
        const cpPath = `${sPath}.activeCharmPlacements[${cIdx}]`;
        const cpErr = assertOnlyAllowedKeys(pl, CHARM_PLACEMENT_ALLOWED_KEYS, cpPath);
        if (cpErr) return cpErr;
        if (typeof pl.uid !== 'string' || !pl.uid || !bagSet.has(pl.uid)) {
          return fail('ILLEGAL', `${cpPath}.uid`, 'charm_uid_in_bag', pl.uid, 'Active charm must be present in character bagUids');
        }
        if (seenPlacedUids.has(pl.uid)) {
          return fail('OCCUPIED', `${cpPath}.uid`, 'unique_charm_placement', pl.uid, 'Duplicate charm placement');
        }
        seenPlacedUids.add(pl.uid);
        const cItem = snap.ledger[pl.uid];
        if (!cItem || cItem.quality !== 'charm') {
          return fail('ILLEGAL', `${cpPath}.uid`, 'quality=charm', cItem?.quality, 'Placed item is not a charm');
        }
        if (pl.height !== 1 && pl.height !== 2 && pl.height !== 3) {
          return fail('ILLEGAL', `${cpPath}.height`, '1|2|3', pl.height, 'Invalid charm height');
        }
        if (
          !Number.isInteger(pl.col) ||
          !Number.isInteger(pl.row) ||
          pl.col < 0 ||
          pl.col >= 10 ||
          pl.row < 0 ||
          pl.row + pl.height > 4
        ) {
          return fail('ILLEGAL', cpPath, 'within_10x4_charm_matrix', pl, 'Charm placement out of 10x4 bounds');
        }
        for (let rr = pl.row; rr < pl.row + pl.height; rr++) {
          const cellKey = `${pl.col}:${rr}`;
          if (usedCells.has(cellKey)) {
            return fail('OCCUPIED', cpPath, 'unoccupied_charm_cell', cellKey, `Charm cell (${pl.col}, ${rr}) overlap`);
          }
          usedCells.add(cellKey);
        }
        if (opts.registry) {
          const cDef = opts.registry.byId.get(cItem.defId);
          const expectedH = cDef?.tags.includes('height_3') || cItem.baseId === 'charm.grand'
            ? 3
            : cDef?.tags.includes('height_2') || cItem.baseId === 'charm.large'
              ? 2
              : 1;
          if (pl.height !== expectedH) {
            return fail('ILLEGAL', `${cpPath}.height`, expectedH, pl.height, 'Charm height mismatch with definition');
          }
          const sunderTag = cDef?.tags.find(t => t.startsWith('sunder_'));
          if (sunderTag) {
            if (seenSunders.has(sunderTag)) {
              return fail('ILLEGAL', cpPath, 'max_1_sunder_per_element', sunderTag, `Duplicate sunder charm for ${sunderTag}`);
            }
            seenSunders.add(sunderTag);
          }
        }
      }
    }
  }

  // Validate ledger items, rolls, socket children, cyclic socketing, and definition existence
  if (!snap.ledger || typeof snap.ledger !== 'object' || Array.isArray(snap.ledger)) {
    return fail('ILLEGAL', '$.ledger', 'record', snap.ledger, 'ledger must be an object');
  }

  const quarantinedItemUids: string[] = [];

  for (const [uidKey, item] of Object.entries(snap.ledger)) {
    const iPath = `$.ledger.${uidKey}`;
    const iErr = assertOnlyAllowedKeys(item, ITEM_ALLOWED_KEYS, iPath);
    if (iErr) return iErr;
    if (item.uid !== uidKey) {
      return fail('ILLEGAL', `${iPath}.uid`, uidKey, item.uid, 'Item uid key mismatch');
    }
    const fErr = assertOnlyAllowedKeys(
      item.flags === undefined ? {} : item.flags,
      ITEM_FLAGS_ALLOWED_KEYS,
      `${iPath}.flags`
    );
    if (fErr) return fErr;
    if (!item.location || typeof item.location !== 'object' || Array.isArray(item.location)) {
      return fail('ILLEGAL', `${iPath}.location`, 'plain_object', item.location, 'Item location must be an object');
    }

    if (!Number.isInteger(item.ilvl) || item.ilvl < 1 || item.ilvl > 99) {
      return fail('ILLEGAL', `${iPath}.ilvl`, '1..99', item.ilvl, 'Invalid item level');
    }
    if (!Number.isInteger(item.fp) || item.fp < 0) {
      return fail('ILLEGAL', `${iPath}.fp`, '>= 0', item.fp, 'Negative forging potential');
    }

    for (const arrName of ['implicit', 'fixed', 'rolls'] as const) {
      const list = item[arrName];
      if (!Array.isArray(list)) {
        return fail('ILLEGAL', `${iPath}.${arrName}`, 'array', list, `${arrName} must be array`);
      }
      for (let rIdx = 0; rIdx < list.length; rIdx++) {
        const rErr = assertOnlyAllowedKeys(list[rIdx], ROLL_ALLOWED_KEYS, `${iPath}.${arrName}[${rIdx}]`);
        if (rErr) return rErr;
        if (opts.registry && !opts.registry.byId.has(list[rIdx].affixDefId)) {
          if (opts.rejectUnknownDefinitions) {
            return fail(
              'ILLEGAL',
              `${iPath}.${arrName}[${rIdx}].affixDefId`,
              'registered_affix_definition',
              list[rIdx].affixDefId,
              `Unknown affix definition "${list[rIdx].affixDefId}"`
            );
          }
          quarantinedItemUids.push(uidKey);
        }
      }
    }

    if (opts.registry) {
      const hasBase = opts.registry.byId.has(item.baseId);
      const hasDef = opts.registry.byId.has(item.defId);
      if (!hasBase || !hasDef) {
        if (opts.rejectUnknownDefinitions) {
          return fail(
            'ILLEGAL',
            `${iPath}.defId`,
            'registered_definition',
            { baseId: item.baseId, defId: item.defId },
            `Unknown item definition "${item.defId}" or base "${item.baseId}"`
          );
        }
        quarantinedItemUids.push(uidKey);
      }
    }

    if (!Array.isArray(item.sockets)) {
      return fail('ILLEGAL', `${iPath}.sockets`, 'array', item.sockets, 'sockets must be array');
    }
    for (let sIdx = 0; sIdx < item.sockets.length; sIdx++) {
      const childUid = item.sockets[sIdx];
      if (childUid !== null) {
        const err = registerContainerUid(
          childUid,
          `socketed:${uidKey}:${sIdx}`,
          `${iPath}.sockets[${sIdx}]`
        );
        if (err) return err;
      }
    }
  }

  // Verify every item in ledger is referenced by exactly one container/socket and matches item.location
  for (const [uidKey, item] of Object.entries(snap.ledger)) {
    const actualRef = referencedLocations.get(uidKey);
    if (!actualRef) {
      return fail(
        'ILLEGAL',
        `$.ledger.${uidKey}.location`,
        'referenced_by_container_or_socket',
        'orphaned',
        `Orphaned item "${uidKey}" in ledger is not present in any container or socket`
      );
    }
    const loc = item.location;
    const expectedRef =
      loc.kind === 'stash'
        ? 'stash'
        : loc.kind === 'equipped'
          ? `equipped:${loc.slotId}:${loc.equipSlot}`
          : loc.kind === 'bag'
            ? `bag:${loc.slotId}`
            : loc.kind === 'staging'
              ? `staging:${loc.slotId}`
              : loc.kind === 'ground'
                ? `ground:${loc.slotId}`
                : `socketed:${loc.parentUid}:${loc.socketIndex}`;
    if (actualRef !== expectedRef) {
      return fail(
        'ILLEGAL',
        `$.ledger.${uidKey}.location`,
        expectedRef,
        actualRef,
        `Location mismatch on "${uidKey}": ledger says ${expectedRef}, container says ${actualRef}`
      );
    }
  }

  // Cyclic socketing check (`A -> B -> A`)
  const visitState = new Map<string, 0 | 1 | 2>();
  const checkSocketCycle = (uid: string): boolean => {
    visitState.set(uid, 1);
    const it = snap.ledger[uid];
    for (const childUid of it.sockets) {
      if (!childUid) continue;
      const st = visitState.get(childUid) ?? 0;
      if (st === 1) return true;
      if (st === 0 && checkSocketCycle(childUid)) return true;
    }
    visitState.set(uid, 2);
    return false;
  };
  for (const uidKey of Object.keys(snap.ledger)) {
    if ((visitState.get(uidKey) ?? 0) === 0) {
      if (checkSocketCycle(uidKey)) {
        return fail(
          'ILLEGAL',
          `$.ledger.${uidKey}.sockets`,
          'acyclic_socket_tree',
          uidKey,
          `Cyclic socketing detected involving "${uidKey}"`
        );
      }
    }
  }

  const cloned = deepCloneV3(snap);
  if (quarantinedItemUids.length > 0) {
    const uniqQ = Array.from(new Set(quarantinedItemUids)).sort(compareCodePointsV3);
    for (const qUid of uniqQ) {
      const qItem = cloned.ledger[qUid];
      if (!qItem.flags || typeof qItem.flags !== 'object') qItem.flags = {} as ItemInstanceV3['flags'];
      qItem.flags.quarantinedMissingDef = true;
      const loc = cloned.ledger[qUid].location;
      if (loc.kind === 'equipped' || loc.kind === 'bag' || loc.kind === 'staging' || loc.kind === 'ground') {
        const sl = cloned.slots[loc.slotId];
        if (sl && Array.isArray(sl.quarantinedReasons) && !sl.quarantinedReasons.includes(`QUARANTINED_ITEM:${qUid}`)) {
          sl.quarantinedReasons.push(`QUARANTINED_ITEM:${qUid}`);
        }
      }
    }
  }

  return { ok: true, snapshot: cloned, quarantinedItemUids };
}

/**
 * Freeze expert character & personal assets on online death while keeping domain shared stash intact
 * (Q124, Q130, ARCHITECTURE.md §存档协议与恢复.2: "专家角色死亡冻结角色与佩戴、随身资产，保留域仓；不可借方案抽回遗产")
 */
export function freezeExpertCharacterOnDeathV3(
  snapshot: DomainSnapshotV3,
  slotId: string
): DomainSnapshotV3 {
  if (snapshot.domain !== 'expert') {
    throw new Error('[V3 ExpertFreeze] freezeExpertCharacterOnDeathV3 applies only to "expert" domain');
  }
  const next = deepCloneV3(snapshot);
  const slot = next.slots[slotId];
  if (!slot) {
    throw new Error(`[V3 ExpertFreeze] Character slot "${slotId}" not found`);
  }
  slot.frozenByExpertDeath = true;

  const freezeItemRecursive = (uid: string | null | undefined) => {
    if (!uid) return;
    const item = next.ledger[uid];
    if (!item) return;
    item.flags = { ...item.flags, frozenHeritage: true, locked: true };
    for (const childUid of item.sockets) {
      freezeItemRecursive(childUid);
    }
  };

  for (const uid of Object.values(slot.equippedUids)) freezeItemRecursive(uid);
  for (const uid of slot.bagUids) freezeItemRecursive(uid);
  for (const uid of slot.stagingUids) freezeItemRecursive(uid);
  for (const uid of slot.groundUids) freezeItemRecursive(uid);

  next.rev += 1;
  next.claim.highWaterMarkRev = Math.max(next.claim.highWaterMarkRev, next.rev);
  return signDomainSnapshotV3(next);
}

export interface ImportPreviewReportV3 {
  ok: true;
  domain: DomainIdV3;
  accountId: string;
  incomingRev: number;
  slotCount: number;
  ledgerItemCount: number;
  stashItemCount: number;
  preservedHighWaterMarkRev: number;
  preservedClaimedKeyCount: number;
  isolatedValidatedSnapshot: DomainSnapshotV3;
}

/**
 * Isolated read-only whole-save import preview (ARCHITECTURE.md §存档协议与恢复.4):
 * Validates strictly in isolated clone without mutating live state or RNG cursors.
 */
export function previewImportDomainSnapshotV3(params: {
  currentSnapshot: DomainSnapshotV3;
  rawImportPayload: unknown;
  registry: DefinitionRegistryV3;
}): ImportPreviewReportV3 | IntentFailureV3 {
  try {
    return previewImportDomainSnapshotV3Inner(params);
  } catch (e: any) {
    return fail(
      'ILLEGAL',
      '$',
      'valid_import_payload',
      undefined,
      `Malformed import payload rejected: ${e?.message || String(e)}`
    );
  }
}

function previewImportDomainSnapshotV3Inner(params: {
  currentSnapshot: DomainSnapshotV3;
  rawImportPayload: unknown;
  registry: DefinitionRegistryV3;
}): ImportPreviewReportV3 | IntentFailureV3 {
  const parsed =
    typeof params.rawImportPayload === 'string'
      ? (() => {
          try {
            return JSON.parse(params.rawImportPayload);
          } catch {
            return null;
          }
        })()
      : params.rawImportPayload;

  if (!parsed) {
    return fail('ILLEGAL', '$', 'valid_json', 'invalid_json', 'Import payload is not valid JSON');
  }

  const check = validateDomainSnapshotV3(parsed, {
    expectedDomain: params.currentSnapshot.domain,
    expectedAccountId: params.currentSnapshot.account.accountId,
    verifyChecksum: true,
    registry: params.registry,
    rejectUnknownDefinitions: true,
  });

  if (isIntentFailureV3(check)) return check;

  const incoming = check.snapshot;
  const mergedKeys = Array.from(
    new Set([
      ...params.currentSnapshot.claim.claimedRewardKeys,
      ...incoming.claim.claimedRewardKeys,
    ])
  ).sort(compareCodePointsV3);

  const preservedHighWaterMarkRev = Math.max(
    params.currentSnapshot.claim.highWaterMarkRev,
    incoming.claim.highWaterMarkRev,
    params.currentSnapshot.rev + 1
  );

  return {
    ok: true,
    domain: incoming.domain,
    accountId: incoming.account.accountId,
    incomingRev: incoming.rev,
    slotCount: Object.keys(incoming.slots).length,
    ledgerItemCount: Object.keys(incoming.ledger).length,
    stashItemCount: incoming.account.sharedStashUids.length,
    preservedHighWaterMarkRev,
    preservedClaimedKeyCount: mergedKeys.length,
    isolatedValidatedSnapshot: incoming,
  };
}

/**
 * Builds the replacement snapshot after user confirms whole-save replace (never merges items/slots!),
 * enforcing monotonic `rev` and non-regressing `claim` watermarks.
 */
export function buildConfirmedImportReplacementV3(
  currentSnapshot: DomainSnapshotV3,
  preview: ImportPreviewReportV3
): DomainSnapshotV3 {
  const next = deepCloneV3(preview.isolatedValidatedSnapshot);
  next.rev = Math.max(currentSnapshot.rev + 1, next.rev + 1);
  next.claim = {
    highWaterMarkRev: Math.max(
      currentSnapshot.claim.highWaterMarkRev,
      next.claim.highWaterMarkRev,
      next.rev
    ),
    claimedRewardKeys: Array.from(
      new Set([
        ...currentSnapshot.claim.claimedRewardKeys,
        ...next.claim.claimedRewardKeys,
      ])
    ).sort(compareCodePointsV3),
    lastOfflineClaimLogicalFrame: Math.max(
      currentSnapshot.claim.lastOfflineClaimLogicalFrame,
      next.claim.lastOfflineClaimLogicalFrame
    ),
  };
  return signDomainSnapshotV3(next);
}
