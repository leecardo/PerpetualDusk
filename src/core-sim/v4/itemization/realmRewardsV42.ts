/**
 * PerpetualDusk V4.2 · Special Endgame Realm Guaranteed Rewards & Sunder History Ledger
 * Pure Zero-DOM, Zero-Host-Dependency calculations for Uber Tristram, WT3 Reaper Altar & World DClone.
 */

import {
  GEM_COLORS_V41,
  RUNE_IDS_V41,
  V4_ELEMENTS,
  type ClassIdV4,
  type DifficultyTierV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemGradeV41,
  type GemIdV41,
  type GrailDomainLedgerV41,
  type JewelInstanceV41,
  type LootPityProgressV41,
  type RelicInstanceV41,
  type RngFourStreamsStateV4,
  type RuneIdV41,
  type WaveLootContextV42,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { ALL_64_AFFIX_FAMILIES_V41, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import {
  ALL_18_UNIQUE_FACET_JEWELS_V41,
  instantiateUniqueFacetJewelV41,
  rollRareJewelV41,
} from './gemsAndJewelsV41.js';
import {
  computeAllowedMaxSocketsV41,
  quantizeAffixScalarV41,
  rollScopedAffixesV41,
  selectEligibleBasesV41,
  updateGrailForDropV41,
} from './lootPipelineV41.js';
import {
  ALL_6_SUNDER_RELICS_V41,
  ALL_RELIC_DEFINITIONS_V41,
  instantiateRelicByDefIdV41,
  instantiateSunderRelicV41,
  type RelicCatalogDefinitionV41,
} from './relicSatchelAndSunderV41.js';
import { ALL_24_RUNES_V41 } from './runesV41.js';

const CLASS_SKILLER_DEF_ID_V42: Readonly<Record<ClassIdV4, string>> = Object.freeze({
  c1_elementalist: 'v41_relic_grand_skiller_arcane',
  c2_necromancer: 'v41_relic_grand_skiller_arcane',
  c3_astromancer: 'v41_relic_grand_skiller_arcane',
  c4_bloodsworn: 'v41_relic_grand_skiller_martial',
  c5_paladin: 'v41_relic_grand_skiller_martial',
  c6_assassin: 'v41_relic_grand_skiller_martial',
  c7_ranger: 'v41_relic_grand_skiller_wild',
  c8_druid: 'v41_relic_grand_skiller_wild',
});

export function getCollectedSunderElementsV42(
  lootProgress: LootPityProgressV41,
  walletRelics?: readonly RelicInstanceV41[],
  equippedRelics?: readonly RelicInstanceV41[],
): readonly ElementV4[] {
  const set = new Set<ElementV4>(lootProgress.collectedSunderElements ?? []);
  for (const r of [...(walletRelics ?? []), ...(equippedRelics ?? [])]) {
    if (r.isSunderRelic && r.payload.sunderElement) set.add(r.payload.sunderElement);
  }
  return V4_ELEMENTS.filter((el) => set.has(el));
}

export function getMissingSunderElementsV42(
  lootProgress: LootPityProgressV41,
  walletRelics?: readonly RelicInstanceV41[],
  equippedRelics?: readonly RelicInstanceV41[],
): readonly ElementV4[] {
  const owned = new Set(getCollectedSunderElementsV42(lootProgress, walletRelics, equippedRelics));
  return V4_ELEMENTS.filter((el) => !owned.has(el));
}

export function recordCollectedSunderElementV42(
  lootProgress: LootPityProgressV41,
  element: ElementV4,
): LootPityProgressV41 {
  const set = new Set<ElementV4>(lootProgress.collectedSunderElements ?? []);
  if (set.has(element)) return lootProgress;
  set.add(element);
  return {
    ...lootProgress,
    collectedSunderElements: V4_ELEMENTS.filter((el) => set.has(el)),
  };
}

export function pickClassSkillerRelicDefV42(classId: ClassIdV4): RelicCatalogDefinitionV41 {
  const defId = CLASS_SKILLER_DEF_ID_V42[classId] ?? 'v41_relic_grand_skiller_arcane';
  return ALL_RELIC_DEFINITIONS_V41.find((r) => r.relicDefId === defId)!;
}

export function rollGuaranteedNaturalT0EquipmentV42(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly areaLevel: number;
  readonly nextItemSequence: number;
  readonly grail: GrailDomainLedgerV41;
  readonly difficulty?: DifficultyTierV4;
  readonly heroClassId?: ClassIdV4;
}): {
  readonly item: EquipmentInstanceV41;
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextItemSequence: number;
  readonly nextGrail: GrailDomainLedgerV41;
} {
  let rng = params.rngStreams;
  const pull = (): number => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };
  const alvl = Math.max(76, Math.min(99, Math.floor(params.areaLevel)));
  const allEligible = selectEligibleBasesV41('hell', alvl);
  const eliteBases = allEligible.filter((b) => b.tier === 'elite');
  const pool = eliteBases.length > 0 ? eliteBases : allEligible;
  const base = pool[Math.min(pool.length - 1, Math.floor(pull() * pool.length))];
  const t0Fams = ALL_64_AFFIX_FAMILIES_V41.filter(
    (a) => a.isCoreNaturalT0Eligible && a.allowedCategories.includes(base.category) && a.tierReqLevels[4] <= alvl,
  );
  const seedFam = t0Fams[Math.min(t0Fams.length - 1, Math.floor(pull() * t0Fams.length))];
  const rawAffixes = rollScopedAffixesV41({
    base, alvl, maxPrefixes: 2, maxSuffixes: 2, targetTotal: 4, seededAffixIds: [seedFam.affixId],
    isBossTierBias: true, difficulty: params.difficulty, heroClassId: params.heroClassId, pull,
  });
  const eligibleIdx = rawAffixes
    .map((inst, idx) => ({ idx, fam: getAffixFamilyByIdV41(inst.affixId) }))
    .filter((x) => Boolean(x.fam?.isCoreNaturalT0Eligible && alvl >= x.fam!.tierReqLevels[4]));
  const picked = eligibleIdx[Math.min(eligibleIdx.length - 1, Math.floor(pull() * eligibleIdx.length))];
  const fam = picked.fam!;
  const t0Scalar = quantizeAffixScalarV41(fam.tierRanges[4][1] * 1.2, fam);
  const affixes = rawAffixes.map((inst, idx) =>
    idx === picked.idx
      ? { ...inst, tier: 5 as const, reqLevel: fam.tierReqLevels[4], payload: fam.buildPayload(t0Scalar) }
      : inst,
  );
  const allowedSockets = computeAllowedMaxSocketsV41(base, 'rare');
  const openSocketCount = Math.floor(pull() * (allowedSockets + 1));
  const fp = base.initialFpMin + Math.floor(pull() * (base.initialFpMax - base.initialFpMin + 1));
  const seq = Math.max(1, Math.floor(params.nextItemSequence));
  const item: EquipmentInstanceV41 = Object.freeze({
    itemUid: `v41_drop_${seq}`,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'rare',
    itemLevel: alvl,
    maxSockets: base.maxSockets,
    sockets: Array.from({ length: openSocketCount }, () => ({ kind: 'empty' as const })),
    activeRunewordId: null,
    remainingFp: fp,
    maxInitialFp: fp,
    corrupted: false,
    isNaturalT0: true,
    naturalT0AffixId: fam.affixId,
    locked: false,
    affixes,
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: Math.max(10, Math.round(base.vendorBuyGold * 0.18) + affixes.length * 6),
    dropSalvageDust: Math.max(1, affixes.length),
  });
  return { item, nextRng: rng, nextItemSequence: seq, nextGrail: updateGrailForDropV41(params.grail, item) };
}

export function collectOwnedUniqueFacetFamiliesV42(params: {
  readonly walletJewels: readonly JewelInstanceV41[];
  readonly allEquipment: readonly (EquipmentInstanceV41 | undefined)[];
}): ReadonlySet<string> {
  const owned = new Set<string>();
  for (const j of params.walletJewels) {
    if (j.rarity === 'unique' && j.uniqueJewelFamilyId) owned.add(j.uniqueJewelFamilyId);
  }
  for (const eq of params.allEquipment) {
    if (!eq) continue;
    for (const s of eq.sockets) {
      if (s.kind === 'jewel' && s.jewel.rarity === 'unique' && s.jewel.uniqueJewelFamilyId) {
        owned.add(s.jewel.uniqueJewelFamilyId);
      }
    }
  }
  return owned;
}

export function rollGuaranteedUniqueFacetV42(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly ownedFacetFamilies: ReadonlySet<string>;
  readonly jewelUid: string;
}): { readonly jewel: JewelInstanceV41; readonly nextRng: RngFourStreamsStateV4; readonly pickedUnowned: boolean } {
  const unowned = ALL_18_UNIQUE_FACET_JEWELS_V41.filter((f) => !params.ownedFacetFamilies.has(f.uniqueJewelFamilyId));
  const pool = unowned.length > 0 ? unowned : ALL_18_UNIQUE_FACET_JEWELS_V41;
  const draw = drawFloat01V4(params.rngStreams, 'lootAndForge');
  const def = pool[Math.min(pool.length - 1, Math.floor(draw.value * pool.length))];
  return {
    jewel: instantiateUniqueFacetJewelV41(def.facetDefId, params.jewelUid),
    nextRng: draw.streams,
    pickedUnowned: unowned.length > 0,
  };
}

export function resolveChosenSunderClaimV42(params: {
  readonly classId: ClassIdV4;
  readonly lootProgress: LootPityProgressV41;
  readonly walletRelics?: readonly RelicInstanceV41[];
  readonly equippedRelics?: readonly RelicInstanceV41[];
  readonly chosenElement?: ElementV4;
  readonly relicUid: string;
}): {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly fallbackToSkiller: boolean;
  readonly relic?: RelicInstanceV41;
  readonly nextLootProgress: LootPityProgressV41;
} {
  const missing = getMissingSunderElementsV42(params.lootProgress, params.walletRelics, params.equippedRelics);
  if (missing.length === 0) {
    const skiller = pickClassSkillerRelicDefV42(params.classId);
    return {
      ok: true,
      fallbackToSkiller: true,
      relic: instantiateRelicByDefIdV41(skiller.relicDefId, params.relicUid),
      nextLootProgress: params.lootProgress,
    };
  }
  if (!params.chosenElement || !missing.includes(params.chosenElement)) {
    return { ok: false, errorCode: 'SUNDER_ELEMENT_NOT_MISSING', fallbackToSkiller: false, nextLootProgress: params.lootProgress };
  }
  return {
    ok: true,
    fallbackToSkiller: false,
    relic: instantiateSunderRelicV41(params.chosenElement, params.relicUid),
    nextLootProgress: recordCollectedSunderElementV42(params.lootProgress, params.chosenElement),
  };
}

function resolveRealmRelicDropV42(params: {
  readonly rng: RngFourStreamsStateV4;
  readonly classId: ClassIdV4;
  readonly uidPrefix: string;
  readonly lootProgress: LootPityProgressV41;
  readonly walletRelics?: readonly RelicInstanceV41[];
  readonly equippedRelics?: readonly RelicInstanceV41[];
  readonly ctx: WaveLootContextV42;
}): {
  readonly relic: RelicInstanceV41 | null;
  readonly pendingChoice: readonly ElementV4[];
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextLootProgress: LootPityProgressV41;
} {
  const rew = params.ctx.guaranteedRealmReward;
  const uid = `${params.uidPrefix}_realm_relic`;
  let rng = params.rng;
  let lootProgress = params.lootProgress;
  const missing = getMissingSunderElementsV42(lootProgress, params.walletRelics, params.equippedRelics);

  if (rew?.sunderMode) {
    if (rew.sunderMode === 'skiller' || missing.length === 0) {
      const skiller = pickClassSkillerRelicDefV42(params.classId);
      return { relic: instantiateRelicByDefIdV41(skiller.relicDefId, uid), pendingChoice: [], nextRng: rng, nextLootProgress: lootProgress };
    }
    if (rew.sunderMode === 'choose_missing') {
      return { relic: null, pendingChoice: missing, nextRng: rng, nextLootProgress: lootProgress };
    }
    const draw = drawFloat01V4(rng, 'lootAndForge');
    rng = draw.streams;
    const elem = missing[Math.min(missing.length - 1, Math.floor(draw.value * missing.length))];
    lootProgress = recordCollectedSunderElementV42(lootProgress, elem);
    return { relic: instantiateSunderRelicV41(elem, uid), pendingChoice: [], nextRng: rng, nextLootProgress: lootProgress };
  }

  if (params.ctx.sourceKind === 'realm' && params.ctx.realmKind === 'world_dclone') {
    // M16 calibration: World Event triggers every ~8 Hell cycles (+13%/cycle), so missing Sunder acts as a 2.5%
    // bonus bucket rather than 6:1:1 dominating Chaos Tristram, keeping 6-Sunder P50 inside 20-40h with World Event.
    const dcloneMissingSunderChance = 0.025;
    const nonSunderDefs: RelicCatalogDefinitionV41[] = [
      ALL_RELIC_DEFINITIONS_V41.find((r) => r.relicDefId === 'v41_relic_grand_prismatic')!,
      pickClassSkillerRelicDefV42(params.classId),
    ];
    const draw = drawFloat01V4(rng, 'lootAndForge');
    rng = draw.streams;
    let def: RelicCatalogDefinitionV41;
    if (missing.length > 0 && draw.value < dcloneMissingSunderChance) {
      const idx = Math.min(missing.length - 1, Math.floor((draw.value / dcloneMissingSunderChance) * missing.length));
      def = ALL_6_SUNDER_RELICS_V41.find((s) => s.payload.sunderElement === missing[idx])!;
    } else {
      const rem = missing.length > 0 ? (draw.value - dcloneMissingSunderChance) / (1 - dcloneMissingSunderChance) : draw.value;
      def = nonSunderDefs[Math.min(nonSunderDefs.length - 1, Math.floor(rem * nonSunderDefs.length))];
    }
    const relic = instantiateRelicByDefIdV41(def.relicDefId, uid);
    if (relic.isSunderRelic && relic.payload.sunderElement) {
      lootProgress = recordCollectedSunderElementV42(lootProgress, relic.payload.sunderElement);
    }
    return { relic, pendingChoice: [], nextRng: rng, nextLootProgress: lootProgress };
  }

  return { relic: null, pendingChoice: [], nextRng: rng, nextLootProgress: lootProgress };
}

export function resolveGuaranteedRealmRewardsV42(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly classId: ClassIdV4;
  readonly areaLevel: number;
  readonly nextItemSequence: number;
  readonly uidPrefix: string;
  readonly lootProgress: LootPityProgressV41;
  readonly grail: GrailDomainLedgerV41;
  readonly walletRelics?: readonly RelicInstanceV41[];
  readonly equippedRelics?: readonly RelicInstanceV41[];
  readonly ownedFacetFamilies: ReadonlySet<string>;
  readonly lootContextV42: WaveLootContextV42;
}): {
  readonly bonusItems: readonly EquipmentInstanceV41[];
  readonly bonusRelics: readonly RelicInstanceV41[];
  readonly bonusJewels: readonly JewelInstanceV41[];
  readonly pendingSunderChoiceElements: readonly ElementV4[];
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextItemSequence: number;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextGrail: GrailDomainLedgerV41;
} {
  const rew = params.lootContextV42.guaranteedRealmReward;
  if (!rew) {
    return {
      bonusItems: [], bonusRelics: [], bonusJewels: [], pendingSunderChoiceElements: [],
      nextRng: params.rngStreams, nextItemSequence: params.nextItemSequence,
      nextLootProgress: params.lootProgress, nextGrail: params.grail,
    };
  }
  const relicRes = resolveRealmRelicDropV42({
    rng: params.rngStreams, classId: params.classId, uidPrefix: params.uidPrefix,
    lootProgress: params.lootProgress, walletRelics: params.walletRelics,
    equippedRelics: params.equippedRelics, ctx: params.lootContextV42,
  });
  let rng = relicRes.nextRng;
  let seq = params.nextItemSequence;
  let grail = params.grail;
  const bonusItems: EquipmentInstanceV41[] = [];
  const bonusRelics: RelicInstanceV41[] = relicRes.relic ? [relicRes.relic] : [];
  const bonusJewels: JewelInstanceV41[] = [];

  if (rew.guaranteedNaturalT0) {
    const rolled = rollGuaranteedNaturalT0EquipmentV42({
      rngStreams: rng, areaLevel: params.areaLevel, nextItemSequence: seq + 1, grail, heroClassId: params.classId,
    });
    rng = rolled.nextRng;
    seq = rolled.nextItemSequence;
    grail = rolled.nextGrail;
    bonusItems.push(rolled.item);
  }
  if (rew.guaranteedUniqueFacet) {
    const rolled = rollGuaranteedUniqueFacetV42({
      rngStreams: rng, ownedFacetFamilies: params.ownedFacetFamilies, jewelUid: `${params.uidPrefix}_realm_facet`,
    });
    rng = rolled.nextRng;
    bonusJewels.push(rolled.jewel);
  }
  return {
    bonusItems, bonusRelics, bonusJewels, pendingSunderChoiceElements: relicRes.pendingChoice,
    nextRng: rng, nextItemSequence: seq, nextLootProgress: relicRes.nextLootProgress, nextGrail: grail,
  };
}

/** Preserves exact V4.1 default material drop pool & RNG sequence when lootContextV42 is omitted. */
export function resolveDefaultV41MaterialDrop(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly uid: string;
  readonly lootProgress: LootPityProgressV41;
  readonly runes: Readonly<Record<string, number>>;
  readonly gems: Readonly<Record<string, number>>;
  readonly jewels: readonly JewelInstanceV41[];
  readonly relics?: readonly RelicInstanceV41[];
}): {
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextRunes: Readonly<Record<string, number>>;
  readonly nextGems: Readonly<Record<string, number>>;
  readonly nextJewels: readonly JewelInstanceV41[];
  readonly nextRelics?: readonly RelicInstanceV41[];
} {
  const kindDraw = drawFloat01V4(params.rngStreams, 'lootAndForge');
  const valDraw = drawFloat01V4(kindDraw.streams, 'lootAndForge');
  let rng = valDraw.streams;
  const alvl = Math.max(1, Math.min(99, Math.floor(params.areaLevel)));
  const endgame = params.difficulty === 'hell' || params.difficulty === 'torment';
  let nextLootProgress = params.lootProgress;
  let nextRunes = params.runes;
  let nextGems = params.gems;
  let nextJewels = params.jewels;
  let nextRelics = params.relics;

  if (kindDraw.value < 0.22) {
    const eligibleRuneCount = ALL_24_RUNES_V41.filter((r) => r.reqLevel <= alvl + 2).length;
    const maxRuneOrd = Math.min(RUNE_IDS_V41.length, Math.max(1, eligibleRuneCount));
    const forceHighPity = maxRuneOrd >= 17 && nextLootProgress.highRuneMissCount + 1 >= 120;
    const pickedIdx = forceHighPity
      ? 16 + Math.floor(valDraw.value * (maxRuneOrd - 16))
      : Math.floor(Math.pow(valDraw.value, 1.85) * maxRuneOrd);
    const rid: RuneIdV41 = RUNE_IDS_V41[Math.min(RUNE_IDS_V41.length - 1, Math.max(0, pickedIdx))];
    nextRunes = { ...nextRunes, [rid]: (nextRunes[rid] ?? 0) + 1 };
    nextLootProgress = { ...nextLootProgress, highRuneMissCount: pickedIdx >= 16 ? 0 : nextLootProgress.highRuneMissCount + 1 };
  } else if (kindDraw.value < 0.27 && alvl >= 5) {
    const pool = ALL_RELIC_DEFINITIONS_V41.filter((r) => r.reqLevel <= alvl && (!r.isSunderRelic || endgame));
    const def = pool[Math.floor(valDraw.value * pool.length)];
    nextRelics = [...(nextRelics ?? []), instantiateRelicByDefIdV41(def.relicDefId, params.uid)];
  } else if (kindDraw.value < 0.32 && alvl >= 24) {
    const roll = rollRareJewelV41({ rngStreams: rng, jewelUid: params.uid, itemLevel: alvl });
    rng = roll.nextRng;
    nextJewels = [...nextJewels, roll.jewel];
  } else if (kindDraw.value < 0.34 && endgame && alvl >= 55) {
    const pool = ALL_18_UNIQUE_FACET_JEWELS_V41;
    const def = pool[Math.floor(valDraw.value * pool.length)];
    nextJewels = [...nextJewels, instantiateUniqueFacetJewelV41(def.facetDefId, params.uid)];
  } else {
    const color = GEM_COLORS_V41[Math.floor(valDraw.value * GEM_COLORS_V41.length) % GEM_COLORS_V41.length];
    const grade: GemGradeV41 = alvl >= 52 ? 3 : alvl >= 22 ? 2 : 1;
    const gid: GemIdV41 = `gem_${color}_g${grade}`;
    nextGems = { ...nextGems, [gid]: (nextGems[gid] ?? 0) + 1 };
  }
  return { nextRng: rng, nextLootProgress, nextRunes, nextGems, nextJewels, nextRelics };
}
