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
  type MercEquipSlotV41,
  type RelicInstanceV41,
  type RelicSatchelV41,
  type SaveDomainV4,
  type SimRuntimeStateV41,
} from '../contracts/index.js';
import { compileBuildV4, type CompiledBuildPlanV4 } from '../compiler/buildCompiler.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { createRngStreamsV4 } from '../foundation/rng.js';
import { deriveAttributesAndPoolsV4 } from '../progression/attributesAndCommand.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { rollExpeditionLootV41 } from './lootPipelineV41.js';
import { M0_TEST_FIXTURE_CATALOG_V41, type ItemCatalogLookupV41 } from './m0FixturesV41.js';
import {
  applyCombineGems3To1IntentV41,
  applyRecordDifficultyClearIntentV41,
  applySocketItemIntentV41,
  applyUnequipRelicIntentV41,
  applyUnsocketCleanIntentV41,
} from './socketAndRelicIntentsV41.js';
import { validateLoadoutHardConstraintsV41, type HardLoadoutErrorV41 } from './wearFixedPointV41.js';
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
  readonly equippedBySlot: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>;
  readonly mercEquippedBySlot: Partial<Readonly<Record<MercEquipSlotV41, EquipmentInstanceV41>>>;
  readonly relicSatchel: RelicSatchelV41;
  readonly progression: { readonly nightmareCleared: boolean; readonly hellCleared: boolean; readonly tormentCleared: boolean };
  readonly grail: { readonly domain: SaveDomainV4; readonly discoveredCatalogIds: readonly string[]; readonly discoveredNaturalT0Count: number };
  readonly lootProgress: { readonly normalUniqueMissCount: number; readonly highRuneMissCount: number };
  readonly itemSequence: number;
  readonly equipmentCooldownEndFrames: Readonly<Record<string, number>>;
  readonly expertPermadeathFrozen: boolean;
  readonly claimWatermark: number;
}

export type IntentV41 =
  | { readonly kind: 'claim_starter_provision'; readonly expectedRev: number }
  | { readonly kind: 'buy_vendor_base_v41'; readonly expectedRev: number; readonly baseId: string; readonly guaranteedOpenSockets?: number }
  | { readonly kind: 'claim_expedition_drop_v41'; readonly expectedRev: number; readonly claimId: number; readonly areaLevel: number }
  | { readonly kind: 'combine_gems_3to1_v41'; readonly expectedRev: number; readonly gemId: GemIdV41 }
  | { readonly kind: 'socket_item_v41'; readonly expectedRev: number; readonly itemUid: string; readonly insert: { readonly kind: 'gem'; readonly gemId: GemIdV41 } | { readonly kind: 'jewel'; readonly jewelUid: string } }
  | { readonly kind: 'unsocket_clean_v41'; readonly expectedRev: number; readonly itemUid: string; readonly goldCost: number; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'workshop_craft_v41'; readonly expectedRev: number; readonly craft: WorkshopCraftSpecV41; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'equip_hero_item'; readonly expectedRev: number; readonly itemUid: string; readonly targetSlot: HeroEquipSlotV41; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'unequip_hero_slot'; readonly expectedRev: number; readonly slot: HeroEquipSlotV41; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'swap_rings'; readonly expectedRev: number }
  | { readonly kind: 'equip_merc_item'; readonly expectedRev: number; readonly itemUid: string; readonly targetSlot: MercEquipSlotV41 }
  | { readonly kind: 'equip_relic'; readonly expectedRev: number; readonly relic: RelicInstanceV41 }
  | { readonly kind: 'unequip_relic'; readonly expectedRev: number; readonly relicUid: string; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'record_difficulty_clear_v41'; readonly expectedRev: number; readonly clearedDifficulty: DifficultyTierV4 }
  | { readonly kind: 'upgrade_item_base_tier'; readonly expectedRev: number; readonly itemUid: string; readonly goldCost: number; readonly confirmDisableRisk?: boolean }
  | { readonly kind: 'town_update_build'; readonly expectedRev: number; readonly nextBuild: CharacterBuildSpecV4; readonly confirmDisableRisk?: boolean };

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
    equippedBySlot: session.equippedBySlot, mercEquippedBySlot: session.mercEquippedBySlot,
    relicSatchel: session.relicSatchel, progression: session.progression,
    grail: session.grail, lootProgress: session.lootProgress,
    itemSequence: session.itemSequence, equipmentCooldownEndFrames: session.equipmentCooldownEndFrames,
    expertPermadeathFrozen: session.expertPermadeathFrozen, claimWatermark: session.claimWatermark,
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
    allowUnarmedShield: session.build.primaryMasteryId === '5B',
    allowDualCrossbows: session.build.primaryMasteryId === '7A',
  });
  const compiledLoadout = compileLoadoutToBattleWorldV4({
    build: session.build, equippedBySlot: session.equippedBySlot,
    relicSatchel: session.relicSatchel, mercEquippedBySlot: session.mercEquippedBySlot, catalog,
  });
  const rawBuildPlan = compileBuildV4({
    build: session.build, loadout: compiledLoadout.compilerLoadout,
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
              remediation: `槽位 ${s} 失活（零贡献）：缺 Lv ${diag.missingLevel}，STR ${diag.missingStats.str} / DEX ${diag.missingStats.dex} / VIT ${diag.missingStats.vit} / ENE ${diag.missingStats.ene}`,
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
  const isCaster = ['1A', '1B', '2A', '2B', '3A', '3B', '8A'].includes(cur.build.primaryMasteryId);
  const mhId = hasFormal
    ? (isCaster ? 'v41_base_16_wand_norm' : 'v41_base_01_broadsword_norm')
    : (isCaster ? 'm0_fix_wand_norm' : 'm0_fix_sword_norm');
  const armId = hasFormal ? 'v41_base_26_body_armor_norm' : 'm0_fix_armor_starter';
  const bootId = hasFormal ? 'v41_base_22_boot_light_norm' : 'm0_fix_boots_iron';
  const s1 = cur.itemSequence + 1;
  const s2 = cur.itemSequence + 2;
  const s3 = cur.itemSequence + 3;
  return {
    next: {
      ...cur, heroMeta: { ...cur.heroMeta, starterProvisionClaimed: true },
      itemSequence: s3, claimWatermark: cur.claimWatermark + 1,
      inventory: [
        ...cur.inventory,
        makeStarterItem(`v41_item_${s1}`, mhId, catalog),
        makeStarterItem(`v41_item_${s2}`, armId, catalog),
        makeStarterItem(`v41_item_${s3}`, bootId, catalog),
      ],
    },
  };
}

function applyBuyVendorBaseIntent(
  cur: V41SessionState,
  baseId: string,
  guaranteedOpenSockets: number | undefined,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const b = catalog.getBaseById(baseId);
  if (!b) return { errorCode: 'UNKNOWN_BASE_ID' };
  if (cur.wallet.gold < b.vendorBuyGold) return { errorCode: 'INSUFFICIENT_WALLET' };
  const nextSeq = cur.itemSequence + 1;
  const openSoc = Math.max(0, Math.min(b.maxSockets, Math.floor(guaranteedOpenSockets ?? 0)));
  const item: EquipmentInstanceV41 = {
    itemUid: `v41_item_${nextSeq}`, baseId: b.baseId, tier: b.tier, rarity: 'normal',
    itemLevel: Math.max(b.reqLevel, cur.build.level), maxSockets: b.maxSockets,
    sockets: Array.from({ length: openSoc }, () => ({ kind: 'empty' as const })),
    activeRunewordId: null, remainingFp: b.initialFpMin, maxInitialFp: b.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: b.vendorBuyGold, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
    isTestFixture: b.isTestFixture,
  };
  return {
    next: {
      ...cur, itemSequence: nextSeq,
      wallet: { ...cur.wallet, gold: cur.wallet.gold - b.vendorBuyGold },
      inventory: [...cur.inventory, item],
    },
  };
}

function applyClaimExpeditionDropIntent(
  cur: V41SessionState,
  claimId: number,
  areaLevel: number,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(claimId) || claimId <= cur.claimWatermark) {
    return { errorCode: 'DUPLICATE_OR_STALE_CLAIM_WATERMARK' };
  }
  const rolled = rollExpeditionLootV41({
    rngStreams: cur.runtime.rng,
    difficulty: cur.difficulty,
    areaLevel,
    nextItemSequence: cur.itemSequence + 1,
    lootProgress: cur.lootProgress,
    grail: cur.grail,
  });
  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng: rolled.nextRng },
      itemSequence: rolled.nextItemSequence,
      claimWatermark: claimId,
      lootProgress: rolled.nextLootProgress,
      grail: rolled.nextGrail,
      inventory: [...cur.inventory, rolled.item],
    },
  };
}

function applyIntentToClonedSession(
  cur: V41SessionState,
  intent: IntentV41,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (intent.kind === 'claim_starter_provision') return applyStarterProvisionIntent(cur, catalog);
  if (intent.kind === 'buy_vendor_base_v41') return applyBuyVendorBaseIntent(cur, intent.baseId, intent.guaranteedOpenSockets, catalog);
  if (intent.kind === 'claim_expedition_drop_v41') return applyClaimExpeditionDropIntent(cur, intent.claimId, intent.areaLevel);
  if (intent.kind === 'combine_gems_3to1_v41') return applyCombineGems3To1IntentV41(cur, intent.gemId);
  if (intent.kind === 'socket_item_v41') return applySocketItemIntentV41(cur, intent.itemUid, intent.insert, catalog);
  if (intent.kind === 'unsocket_clean_v41') return applyUnsocketCleanIntentV41(cur, intent.itemUid, intent.goldCost);
  if (intent.kind === 'workshop_craft_v41') return applyWorkshopCraftV41(cur, intent.craft, catalog);
  if (intent.kind === 'unequip_relic') return applyUnequipRelicIntentV41(cur, intent.relicUid);
  if (intent.kind === 'record_difficulty_clear_v41') return applyRecordDifficultyClearIntentV41(cur, intent.clearedDifficulty);
  if (intent.kind === 'equip_hero_item') {
    const idx = cur.inventory.findIndex((x) => x.itemUid === intent.itemUid);
    if (idx < 0) return { errorCode: 'ITEM_NOT_IN_INVENTORY' };
    const prevEq = cur.equippedBySlot[intent.targetSlot];
    const nextInv = cur.inventory.filter((_, i) => i !== idx);
    if (prevEq) nextInv.push(prevEq);
    return { next: { ...cur, inventory: nextInv, equippedBySlot: { ...cur.equippedBySlot, [intent.targetSlot]: cur.inventory[idx] } } };
  }
  if (intent.kind === 'unequip_hero_slot') {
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
  if (intent.kind === 'equip_merc_item') {
    const idx = cur.inventory.findIndex((x) => x.itemUid === intent.itemUid);
    if (idx < 0) return { errorCode: 'ITEM_NOT_IN_INVENTORY' };
    const prevEq = cur.mercEquippedBySlot[intent.targetSlot];
    const nextInv = cur.inventory.filter((_, i) => i !== idx);
    if (prevEq) nextInv.push(prevEq);
    return { next: { ...cur, inventory: nextInv, mercEquippedBySlot: { ...cur.mercEquippedBySlot, [intent.targetSlot]: cur.inventory[idx] } } };
  }
  if (intent.kind === 'equip_relic') {
    if (cur.relicSatchel.equippedRelics.some((r) => r.relicUid === intent.relic.relicUid)) return { errorCode: 'DUPLICATE_RELIC_UID' };
    return { next: { ...cur, relicSatchel: { ...cur.relicSatchel, equippedRelics: [...cur.relicSatchel.equippedRelics, intent.relic] } } };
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
  if (current.inExpedition) return makeRejectedPlan('EXPEDITION_LOCKED', [], beforeEval, false);
  if (intent.expectedRev !== current.rev) return makeRejectedPlan('STALE_REV', [], beforeEval, true);

  const applied = applyIntentToClonedSession(current, intent, catalog);
  if (!applied.next) return makeRejectedPlan(applied.errorCode ?? 'INTENT_REJECTED', [], beforeEval, true);

  const afterEval = evaluateSessionCompilationV41(applied.next, catalog);
  if (afterEval.hardErrors.length > 0) {
    return makeRejectedPlan(afterEval.hardErrors[0].code, afterEval.hardErrors, afterEval, false);
  }
  const buildSchemaIllegal = afterEval.compiledBuild.diagnostics.some(
    (d) => d.severity === 'illegal' && d.code !== 'DISABLED_UNMET_REQ',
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
