/**
 * PerpetualDusk V4.1 · Read-Only Intent Dry-Run Planner & Transaction Legality vs Expedition Gate
 * Separates hard errors, confirmable disable risks (UPGRADE_WILL_DISABLE_EQUIPPED_ITEM), and expedition readiness.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  type CharacterBuildSpecV4,
  type ChronicleSaveEnvelopeV41,
  type DifficultyTierV4,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type GemIdV41,
  type HeroEquipSlotV41,
  type HeroMetaV41,
  type LootPityProgressV41,
  type MercEquipSlotV41,
  type RelicSatchelV41,
  type SaveDomainV4,
  type SimRuntimeStateV41,
} from '../contracts/index.js';
import { compileBuildV4, type CompiledBuildPlanV4 } from '../compiler/buildCompiler.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import { extractPermGearFromFinalStatsV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { deriveAttributesAndPoolsV4 } from '../progression/attributesAndCommand.js';
import {
  isDisabledHandInducedIllegalDiagV43,
  shouldSmartUnloadCounterpartHandV43,
} from './handOccupancyRulesV43.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { M0_TEST_FIXTURE_CATALOG_V41, type ItemCatalogLookupV41 } from './m0FixturesV41.js';
import {
  applyCombineGems3To1IntentV41,
  applyRecordDifficultyClearIntentV41,
  applySocketItemIntentV41,
  applyUnequipRelicIntentV41,
  applyUnsocketCleanIntentV41,
} from './socketAndRelicIntentsV41.js';
import {
  applyBuyVendorBaseIntentV41,
  BAG_CAPACITY_V41,
  STASH_CAPACITY_V41,
  applyClaimExpeditionDropIntentV41,
  applyEquipMercItemIntentV41,
  applyStashOrCombatIntentV41,
  isStashOrCombatIntentV41,
  type StashAndCombatIntentV41,
} from './stashAndCombatIntentsV41.js';
import { missingRequirementsZhV41, validateLoadoutHardConstraintsV41, type HardLoadoutErrorV41 } from './wearFixedPointV41.js';
import { applyWorkshopCraftV41, type WorkshopCraftSpecV41 } from './workshopRitualsAndSalvageV41.js';

export type EnvelopeDraftV41 = Omit<ChronicleSaveEnvelopeV41, 'payloadSha256'>;

export interface V41SessionState {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly rev: number;
  readonly difficulty: DifficultyTierV4;
  readonly inExpedition: boolean;
  readonly heroMeta: HeroMetaV41;
  readonly build: CharacterBuildSpecV4;
  readonly runtime: SimRuntimeStateV41;
  readonly wallet: EconomyWalletV41;
  readonly inventory: readonly EquipmentInstanceV41[];
  readonly stash?: readonly EquipmentInstanceV41[];
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly progression: { readonly nightmareCleared: boolean; readonly hellCleared: boolean; readonly tormentCleared: boolean };
  readonly grail: { readonly domain: SaveDomainV4; readonly discoveredCatalogIds: readonly string[]; readonly discoveredNaturalT0Count: number };
  readonly lootProgress: LootPityProgressV41;
  readonly itemSequence: number;
  readonly equipmentCooldownEndFrames: Readonly<Record<string, number>>;
  readonly expertPermadeathFrozen: boolean;
  readonly claimWatermark: number;
  readonly offlinePlan?: ChronicleSaveEnvelopeV41['offlinePlan'];
}

export type IntentV41 =
  | { readonly kind: 'claim_starter_provision'; readonly expectedRev: number }
  | { readonly kind: 'buy_vendor_base_v41'; readonly expectedRev: number; readonly baseId: string; readonly guaranteedOpenSockets?: number }
  | { readonly kind: 'claim_expedition_drop_v41'; readonly expectedRev: number; readonly claimId: number; readonly areaLevel: number }
  | { readonly kind: 'combine_gems_3to1_v41'; readonly expectedRev: number; readonly gemId: GemIdV41 }
  | { readonly kind: 'socket_item_v41'; readonly expectedRev: number; readonly itemUid: string; readonly insert: { readonly kind: 'gem'; readonly gemId: GemIdV41 } | { readonly kind: 'jewel'; readonly jewelUid: string } }
  | { readonly kind: 'unsocket_clean_v41'; readonly expectedRev: number; readonly itemUid: string; readonly goldCost: number; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'workshop_craft_v41'; readonly expectedRev: number; readonly craft: WorkshopCraftSpecV41; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'equip_hero_item'; readonly expectedRev: number; readonly itemUid: string; readonly targetSlot: HeroEquipSlotV41; readonly smartSwap?: boolean; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'unequip_hero_slot'; readonly expectedRev: number; readonly slot: HeroEquipSlotV41; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'swap_rings'; readonly expectedRev: number }
  | { readonly kind: 'equip_merc_item'; readonly expectedRev: number; readonly itemUid: string; readonly targetSlot: MercEquipSlotV41 }
  | { readonly kind: 'equip_relic'; readonly expectedRev: number; readonly relicUid: string }
  | { readonly kind: 'unequip_relic'; readonly expectedRev: number; readonly relicUid: string; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'record_difficulty_clear_v41'; readonly expectedRev: number; readonly clearedDifficulty: DifficultyTierV4 }
  | { readonly kind: 'upgrade_item_base_tier'; readonly expectedRev: number; readonly itemUid: string; readonly goldCost: number; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'town_update_build'; readonly expectedRev: number; readonly nextBuild: CharacterBuildSpecV4; readonly confirmDisableRisk?: boolean }
  | StashAndCombatIntentV41;

export interface PlannedIntentOutcomeV41 {
  readonly ok: boolean;
  readonly requiresRiskConfirmation?: boolean;
  readonly riskCode?: 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM' | 'CHANGE_WILL_DISABLE_EQUIPPED_ITEM';
  readonly newlyDisabledSlots?: readonly HeroEquipSlotV41[];
  readonly errorCode?: string;
  readonly hardErrors: readonly HardLoadoutErrorV41[];
  readonly compiledLoadout: CompiledLoadoutSnapshotV41;
  readonly compiledBuild: CompiledBuildPlanV4;
  readonly canSaveInTown: boolean;
  readonly canStartExpedition: boolean;
  readonly candidateSession: V41SessionState | null;
}

export function createFreshPioneerSessionV41(params: {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly heroName: string;
  readonly build: CharacterBuildSpecV4;
  readonly seed?: number;
  readonly createdLogicalMs?: number;
}): V41SessionState {
  const derived = deriveAttributesAndPoolsV4({ level: params.build.level, allocated: params.build.allocatedAttributes });
  const seed = params.seed ?? (params.domain === 'expert' ? 0x41e70001 : 0x41010001);
  return {
    accountId: params.accountId, domain: params.domain, slotId: params.slotId,
    rev: 0, difficulty: 'normal', inExpedition: false,
    heroMeta: { heroName: params.heroName, createdLogicalMs: params.createdLogicalMs ?? 1765800000000, starterProvisionClaimed: false },
    build: params.build,
    runtime: {
      schemaVersion: '4.1.0', frame: 0, rng: createRngStreamsV4(seed),
      life: derived.maxLife, maxLife: derived.maxLife, mana: derived.maxMana, maxMana: derived.maxMana,
      reservedMana: 0, shield: 0, selfBurnState: 'INACTIVE',
      skillCooldownEndFrames: {}, triggerIcdEndFrames: {}, triggerWindowFrames: [],
      potionCooldownEndFrames: {}, downedEntityReviveEndFrames: {},
    },
    wallet: { gold: 300, arcaneDust: 0, forgeShards: 0, worldstoneEmbers: 0, runes: {}, gems: {}, jewels: [] },
    inventory: [], equippedBySlot: {}, mercEquippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 3, equippedRelics: [] },
    progression: { nightmareCleared: false, hellCleared: false, tormentCleared: false },
    grail: { domain: params.domain, discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
    lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
    itemSequence: 0, equipmentCooldownEndFrames: {}, expertPermadeathFrozen: false, claimWatermark: 0,
  };
}

export function toEnvelopeDraftV41(session: V41SessionState, nextRev: number): EnvelopeDraftV41 {
  return {
    magic: 'PD_CHRONICLE_V41', schemaVersion: '4.1.0',
    accountId: session.accountId, domain: session.domain, slotId: session.slotId,
    rev: nextRev, difficulty: session.difficulty, inExpedition: session.inExpedition,
    heroMeta: session.heroMeta, build: session.build, runtime: session.runtime,
    wallet: session.wallet, inventory: session.inventory,
    ...(session.stash && session.stash.length > 0 ? { stash: session.stash } : {}),
    equippedBySlot: session.equippedBySlot, mercEquippedBySlot: session.mercEquippedBySlot,
    relicSatchel: session.relicSatchel, progression: session.progression,
    grail: session.grail, lootProgress: session.lootProgress,
    itemSequence: session.itemSequence, equipmentCooldownEndFrames: session.equipmentCooldownEndFrames,
    expertPermadeathFrozen: session.expertPermadeathFrozen, claimWatermark: session.claimWatermark,
    ...(session.offlinePlan && { offlinePlan: session.offlinePlan }),
  };
}

export function sessionFromEnvelopeV41(env: ChronicleSaveEnvelopeV41): V41SessionState {
  const { payloadSha256: _h, magic: _m, schemaVersion: _s, ...rest } = env;
  return rest;
}

export function computeNormalizedSessionHashV41(session: V41SessionState): string {
  return sha256CanonicalV4(toEnvelopeDraftV41(session, Math.max(1, session.rev)));
}

function makeStarterItem(uidStr: string, baseId: string, catalog: ItemCatalogLookupV41): EquipmentInstanceV41 {
  const b = catalog.getBaseById(baseId)!;
  return {
    itemUid: uidStr, baseId, tier: b.tier, rarity: 'normal', itemLevel: 1,
    maxSockets: b.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: b.initialFpMin, maxInitialFp: b.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
    isTestFixture: b.isTestFixture,
  };
}

export function evaluateSessionCompilationV41(session: V41SessionState, catalog: ItemCatalogLookupV41) {
  const hardErrors = validateLoadoutHardConstraintsV41({
    heroLevel: session.build.level, equippedBySlot: session.equippedBySlot,
    mercEquippedBySlot: session.mercEquippedBySlot, relicSatchel: session.relicSatchel, catalog,
    primaryClassId: session.build.primaryClassId,
    allowUnarmedShield: session.build.primaryMasteryId === '5B',
    allowDualCrossbows: session.build.primaryMasteryId === '7A',
  });
  const compiledLoadout = compileLoadoutToBattleWorldV4({
    build: session.build, equippedBySlot: session.equippedBySlot,
    relicSatchel: session.relicSatchel, mercEquippedBySlot: session.mercEquippedBySlot, catalog,
  });
  const permGear = extractPermGearFromFinalStatsV43(compiledLoadout.heroWear.finalPermStats, session.build.allocatedAttributes);
  const rawBuildPlan = compileBuildV4({
    build: session.build, loadout: compiledLoadout.compilerLoadout, permGear,
    liveArmor: compiledLoadout.liveArmor, fcr: compiledLoadout.globalFcrPct,
    ias: compiledLoadout.globalIasPct, deploySpeed: compiledLoadout.deploySpeedPct,
    softSkills: compiledLoadout.softSkills, stage1And2Conversions: compiledLoadout.stage2Conversions,
    commandPerm: compiledLoadout.commandPerm, hasCompanionOrMercenaryConfigured: true,
  });
  const hasDisabled = compiledLoadout.heroWear.disabledSlots.length > 0 || compiledLoadout.mercWear.disabledSlots.length > 0;
  const compiledBuild: CompiledBuildPlanV4 = hasDisabled
    ? {
        ...rawBuildPlan, readiness: 'illegal', canSaveInTown: true, canStartExpedition: false,
        diagnostics: [
          ...rawBuildPlan.diagnostics,
          ...compiledLoadout.heroWear.disabledSlots.map((s) => {
            const diag = compiledLoadout.heroWear.bySlot[s]!;
            return {
              severity: 'illegal' as const, slotOrField: `equipped.${s}`, code: 'DISABLED_UNMET_REQ',
              remediation: `装备${missingRequirementsZhV41(diag)}。请补足要求或换装。`,
            };
          }),
        ],
      }
    : rawBuildPlan;
  return { hardErrors, compiledLoadout, compiledBuild };
}

function applyUpgradeBaseIntent(
  cur: V41SessionState,
  itemUid: string,
  goldCost: number,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(goldCost) || goldCost < 0 || cur.wallet.gold < goldCost) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }
  let foundItem: EquipmentInstanceV41 | undefined;
  let foundHeroSlot: HeroEquipSlotV41 | null = null;
  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (cur.equippedBySlot[s]?.itemUid === itemUid) {
      foundItem = cur.equippedBySlot[s];
      foundHeroSlot = s;
    }
  }
  const invIdx = foundItem ? -1 : cur.inventory.findIndex((x) => x.itemUid === itemUid);
  if (!foundItem && invIdx >= 0) foundItem = cur.inventory[invIdx];
  if (!foundItem) return { errorCode: 'ITEM_NOT_FOUND' };
  if (foundItem.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  const nextBase = catalog.getNextTierBase(foundItem.baseId);
  if (!nextBase) return { errorCode: 'ALREADY_MAX_TIER' };
  const upgraded: EquipmentInstanceV41 = {
    ...foundItem, baseId: nextBase.baseId, tier: nextBase.tier,
    maxSockets: nextBase.maxSockets, totalGoldInvested: foundItem.totalGoldInvested + goldCost,
  };
  const nextWallet = { ...cur.wallet, gold: cur.wallet.gold - goldCost };
  if (foundHeroSlot) {
    return { next: { ...cur, wallet: nextWallet, equippedBySlot: { ...cur.equippedBySlot, [foundHeroSlot]: upgraded } } };
  }
  const nextInv = [...cur.inventory];
  nextInv[invIdx] = upgraded;
  return { next: { ...cur, wallet: nextWallet, inventory: nextInv } };
}

function applyStarterProvisionIntent(
  cur: V41SessionState,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (cur.heroMeta.starterProvisionClaimed) return { errorCode: 'STARTER_ALREADY_CLAIMED' };
  const hasFormal = Boolean(catalog.getBaseById('v41_base_01_broadsword_norm'));
  const mastery = cur.build.primaryMasteryId;
  const isCaster = ['1A', '1B', '2A', '2B', '3A', '3B', '5A', '6A', '8A', '8C'].includes(mastery);
  const formalWeapon = mastery === '7A' ? 'v41_base_09_bow_norm'
    : mastery === '7B' ? 'v41_base_13_javelin_norm'
    : mastery === '6B' ? 'v41_base_04_claw_norm'
    : mastery === '5B' ? 'v41_base_03_scepter_norm'
    : isCaster ? 'v41_base_16_wand_norm' : 'v41_base_01_broadsword_norm';
  const baseIds = hasFormal
    ? [formalWeapon, 'v41_base_26_body_armor_norm', 'v41_base_22_boot_light_norm',
      ...(mastery === '5B' ? ['v41_base_19_shield_light_norm'] : mastery === '4A' ? ['v41_base_02_waraxe_norm'] : [])]
    : [isCaster ? 'm0_fix_wand_norm' : 'm0_fix_sword_norm', 'm0_fix_armor_starter', 'm0_fix_boots_iron'];
  if (cur.inventory.length + baseIds.length > BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
  const items = baseIds.map((id, i) => makeStarterItem(`v41_item_${cur.itemSequence + i + 1}`, id, catalog));
  return {
    next: {
      ...cur, heroMeta: { ...cur.heroMeta, starterProvisionClaimed: true },
      itemSequence: cur.itemSequence + items.length, claimWatermark: cur.claimWatermark + 1,
      inventory: [...cur.inventory, ...items],
    },
  };
}

function applyIntentToClonedSession(
  cur: V41SessionState,
  intent: IntentV41,
  catalog: ItemCatalogLookupV41,
  magicFind: number,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (isStashOrCombatIntentV41(intent)) return applyStashOrCombatIntentV41(cur, intent, magicFind);
  if (intent.kind === 'claim_starter_provision') return applyStarterProvisionIntent(cur, catalog);
  if (intent.kind === 'buy_vendor_base_v41') return applyBuyVendorBaseIntentV41(cur, intent.baseId, intent.guaranteedOpenSockets, catalog);
  if (intent.kind === 'claim_expedition_drop_v41') return applyClaimExpeditionDropIntentV41(cur, intent.claimId, intent.areaLevel, magicFind);
  if (intent.kind === 'combine_gems_3to1_v41') return applyCombineGems3To1IntentV41(cur, intent.gemId);
  if (intent.kind === 'socket_item_v41') return applySocketItemIntentV41(cur, intent.itemUid, intent.insert, catalog);
  if (intent.kind === 'unsocket_clean_v41') return applyUnsocketCleanIntentV41(cur, intent.itemUid, intent.goldCost);
  if (intent.kind === 'workshop_craft_v41') return applyWorkshopCraftV41(cur, intent.craft, catalog);
  if (intent.kind === 'unequip_relic') return applyUnequipRelicIntentV41(cur, intent.relicUid);
  if (intent.kind === 'record_difficulty_clear_v41') return applyRecordDifficultyClearIntentV41(cur, intent.clearedDifficulty);
  if (intent.kind === 'equip_hero_item') {
    const fromStash = intent.smartSwap && !cur.inventory.some((it) => it.itemUid === intent.itemUid);
    const source = fromStash ? cur.stash ?? [] : cur.inventory;
    const candidate = source.find((it) => it.itemUid === intent.itemUid);
    if (!candidate) return { errorCode: 'ITEM_NOT_IN_INVENTORY' };
    const remaining = source.filter((it) => it.itemUid !== intent.itemUid);
    const old = cur.equippedBySlot[intent.targetSlot];
    if (old) remaining.push(old);
    const equippedBySlot = { ...cur.equippedBySlot, [intent.targetSlot]: candidate };
    const { mainHand, offHand } = equippedBySlot;
    if (intent.smartSwap && mainHand && offHand && (intent.targetSlot === 'mainHand' || intent.targetSlot === 'offHand')) {
      const mh = catalog.getBaseById(mainHand.baseId);
      const oh = catalog.getBaseById(offHand.baseId);
      if (shouldSmartUnloadCounterpartHandV43({ targetSlot: intent.targetSlot, mhBase: mh, ohBase: oh, build: cur.build })) {
        const extra = intent.targetSlot === 'mainHand' ? 'offHand' : 'mainHand';
        const wouldLeaveUnarmedShield =
          extra === 'mainHand' && oh?.actionBaseKind === 'B' && cur.build.primaryMasteryId !== '5B';
        if (!wouldLeaveUnarmedShield) {
          remaining.push(equippedBySlot[extra]!);
          delete equippedBySlot[extra];
        }
      }
    }
    const capacity = fromStash ? STASH_CAPACITY_V41 : BAG_CAPACITY_V41;
    if (remaining.length > Math.max(capacity, source.length)) return { errorCode: fromStash ? 'STASH_CAPACITY_FULL' : 'BAG_CAPACITY_FULL' };
    const container = fromStash ? { stash: remaining } : { inventory: remaining };
    return { next: { ...cur, ...container, equippedBySlot } };
  }
  if (intent.kind === 'unequip_hero_slot') {
    if (cur.inventory.length >= BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
    const prevEq = cur.equippedBySlot[intent.slot];
    if (!prevEq) return { errorCode: 'SLOT_ALREADY_EMPTY' };
    const nextEq = { ...cur.equippedBySlot };
    delete nextEq[intent.slot];
    return { next: { ...cur, inventory: [...cur.inventory, prevEq], equippedBySlot: nextEq } };
  }
  if (intent.kind === 'swap_rings') {
    const nextEq = { ...cur.equippedBySlot };
    const l = cur.equippedBySlot.ringLeft;
    const r = cur.equippedBySlot.ringRight;
    if (r) nextEq.ringLeft = r; else delete nextEq.ringLeft;
    if (l) nextEq.ringRight = l; else delete nextEq.ringRight;
    return { next: { ...cur, equippedBySlot: nextEq } };
  }
  if (intent.kind === 'equip_merc_item') return applyEquipMercItemIntentV41(cur, intent.itemUid, intent.targetSlot, catalog);
  if (intent.kind === 'equip_relic') {
    const relics = cur.wallet.relics ?? [];
    const relic = relics.find(r => r.relicUid === intent.relicUid);
    if (!relic) return { errorCode: 'RELIC_NOT_OWNED' };
    return { next: { ...cur,
      wallet: { ...cur.wallet, relics: relics.filter(r => r !== relic) },
      relicSatchel: { ...cur.relicSatchel, equippedRelics: [...cur.relicSatchel.equippedRelics, relic] },
    } };
  }
  if (intent.kind === 'upgrade_item_base_tier') return applyUpgradeBaseIntent(cur, intent.itemUid, intent.goldCost, catalog);
  return { next: { ...cur, build: intent.nextBuild } };
}

function makeRejectedPlan(
  errorCode: string,
  hardErrors: readonly HardLoadoutErrorV41[],
  ev: ReturnType<typeof evaluateSessionCompilationV41>,
  canSaveInTown: boolean,
): PlannedIntentOutcomeV41 {
  return {
    ok: false, errorCode, hardErrors,
    compiledLoadout: ev.compiledLoadout, compiledBuild: ev.compiledBuild,
    canSaveInTown, canStartExpedition: canSaveInTown ? ev.compiledBuild.canStartExpedition : false,
    candidateSession: null,
  };
}

export function planIntentV41(
  current: V41SessionState,
  intent: IntentV41,
  catalog: ItemCatalogLookupV41 = M0_TEST_FIXTURE_CATALOG_V41,
): PlannedIntentOutcomeV41 {
  const beforeEval = evaluateSessionCompilationV41(current, catalog);
  if (current.inExpedition && intent.kind !== 'buyback_merc_v41') return makeRejectedPlan('EXPEDITION_LOCKED', [], beforeEval, false);
  if (intent.expectedRev !== current.rev) return makeRejectedPlan('STALE_REV', [], beforeEval, true);

  const applied = applyIntentToClonedSession(current, intent, catalog, Math.round(50 + beforeEval.compiledLoadout.magicFindPct));
  if (!applied.next) return makeRejectedPlan(applied.errorCode ?? 'INTENT_REJECTED', [], beforeEval, true);

  const afterEval = evaluateSessionCompilationV41(applied.next, catalog);
  const preLegacyOffHand = !(intent.kind === 'equip_hero_item' && intent.targetSlot === 'offHand') &&
    current.equippedBySlot.offHand?.itemUid === applied.next.equippedBySlot.offHand?.itemUid &&
    beforeEval.hardErrors.some((e) => e.slotOrField === 'offHand' && (e.code === 'OFFHAND_WEAPON_CLASS_FORBIDDEN' || e.code === 'OFFHAND_DUAL_PAIR_MISMATCH'));
  const effHardErrors = preLegacyOffHand
    ? afterEval.hardErrors.filter((e) => !(e.slotOrField === 'offHand' && (e.code === 'OFFHAND_WEAPON_CLASS_FORBIDDEN' || e.code === 'OFFHAND_DUAL_PAIR_MISMATCH')))
    : afterEval.hardErrors;
  if (effHardErrors.length > 0) {
    return makeRejectedPlan(effHardErrors[0].code, effHardErrors, afterEval, false);
  }
  const disabledHeroSlots = afterEval.compiledLoadout.heroWear.disabledSlots;
  const buildSchemaIllegal = afterEval.compiledBuild.diagnostics.some(
    (d) => d.severity === 'illegal' && !isDisabledHandInducedIllegalDiagV43(d.code, applied.next!.equippedBySlot, disabledHeroSlots),
  );
  if (buildSchemaIllegal) return makeRejectedPlan('BUILD_SPEC_ILLEGAL', [], afterEval, false);

  const prevActive = new Set(beforeEval.compiledLoadout.heroWear.activeSlots);
  const newlyDisabled = afterEval.compiledLoadout.heroWear.disabledSlots.filter(
    (s) => prevActive.has(s) || (intent.kind === 'equip_hero_item' && intent.targetSlot === s),
  );
  const confirmFlag = 'confirmDisableRisk' in intent ? Boolean(intent.confirmDisableRisk) : false;
  if (newlyDisabled.length > 0 && !confirmFlag) {
    const isBaseUpgrade =
      intent.kind === 'upgrade_item_base_tier' ||
      (intent.kind === 'workshop_craft_v41' && intent.craft.craftId === 'W08');
    const riskCode = isBaseUpgrade
      ? 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM'
      : 'CHANGE_WILL_DISABLE_EQUIPPED_ITEM';
    return {
      ok: false, requiresRiskConfirmation: true, riskCode, newlyDisabledSlots: newlyDisabled,
      errorCode: riskCode, hardErrors: [],
      compiledLoadout: afterEval.compiledLoadout, compiledBuild: afterEval.compiledBuild,
      canSaveInTown: true, canStartExpedition: false, candidateSession: applied.next,
    };
  }

  const clampedRuntime: SimRuntimeStateV41 = {
    ...applied.next.runtime,
    maxLife: afterEval.compiledLoadout.maxLife,
    life: Math.min(applied.next.runtime.life, afterEval.compiledLoadout.maxLife),
    maxMana: afterEval.compiledLoadout.maxMana,
    mana: Math.min(applied.next.runtime.mana, Math.max(0, afterEval.compiledLoadout.maxMana - applied.next.runtime.reservedMana)),
  };
  const canStartExpedition =
    afterEval.compiledBuild.readiness === 'runnable' &&
    afterEval.compiledLoadout.heroWear.disabledSlots.length === 0 &&
    afterEval.compiledLoadout.mercWear.disabledSlots.length === 0;

  return {
    ok: true, hardErrors: [],
    compiledLoadout: afterEval.compiledLoadout, compiledBuild: afterEval.compiledBuild,
    canSaveInTown: true, canStartExpedition,
    candidateSession: { ...applied.next, runtime: clampedRuntime },
  };
}
