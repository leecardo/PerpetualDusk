/**
 * PerpetualDusk V4.1 · Milestone M3 Workshop Edge Cases, Golden Vectors M19/M20 &
 * 1,000-Round Full-Asset Psi(S) Mixed-Craft Non-Arbitrage Stress Assertions
 */

import assert from 'node:assert/strict';

export function mkM3Build(level = 72, attrs = { str: 50, dex: 40, vit: 40, ene: 40 }, masteryId = '4C', classId = 'c4_bloodsworn') {
  return {
    level, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: attrs, activeSlotReplacements: [],
  };
}

export function mkM3Item(uid, baseId, opts = {}) {
  return {
    itemUid: uid, baseId, tier: opts.tier ?? 'normal', rarity: opts.rarity ?? 'normal',
    itemLevel: opts.itemLevel ?? 75, maxSockets: opts.maxSockets ?? 3,
    sockets: opts.sockets ?? [], activeRunewordId: null,
    remainingFp: opts.remainingFp ?? 24, maxInitialFp: opts.maxInitialFp ?? 28,
    corrupted: Boolean(opts.corrupted), isNaturalT0: Boolean(opts.isNaturalT0),
    naturalT0AffixId: opts.naturalT0AffixId ?? null, locked: Boolean(opts.locked),
    affixes: opts.affixes ?? [], totalGoldInvested: opts.totalGoldInvested ?? 0,
    totalDustInvested: opts.totalDustInvested ?? 0,
    dropSalvageGold: opts.dropSalvageGold ?? 0, dropSalvageDust: opts.dropSalvageDust ?? 0,
  };
}

export async function assertVectorM19AndZeroAffixCorruption(mod) {
  const {
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41,
    computeNormalizedSessionHashV41, getAffixFamilyByIdV41, quantizeAffixScalarV41,
  } = mod;

  const baseSess = createFreshPioneerSessionV41({
    accountId: 'm3_m19', domain: 'normal', slotId: 's_m19', heroName: '腐化审计员', build: mkM3Build(),
  });
  const rareArmor = mkM3Item('m19_armor', 'v41_base_26_body_armor_norm', {
    rarity: 'rare', remainingFp: 16, maxSockets: 3,
    sockets: [{ kind: 'gem', gemId: 'gem_ruby_g4' }, { kind: 'gem', gemId: 'gem_sapphire_g4' }],
    affixes: [{ affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 3, reqLevel: 1, payload: { flatMaxLife: 100 } }],
    dropSalvageGold: 24, dropSalvageDust: 3,
  });

  const live = new V41LiveSession({
    initialSession: {
      ...baseSess,
      wallet: {
        gold: 150, arcaneDust: 100, forgeShards: 10, worldstoneEmbers: 5,
        runes: { R08: 2, R09: 2 }, gems: { gem_ruby_g4: 2 }, jewels: [],
      },
      inventory: [rareArmor],
    },
    catalog: FORMAL_CATALOG_V41,
  });

  // Execute W09 Vaal Corruption (spends exact 150 gold -> wallet.gold becomes 0!)
  assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W09', itemUid: 'm19_armor' } })).ok, true);
  const afterCorrupt = live.getSession().inventory[0];
  assert.equal(afterCorrupt.corrupted, true);
  assert.equal(afterCorrupt.remainingFp, 0);
  assert.equal(live.getSession().wallet.gold, 0);

  // Subsequent W01 / W04 / W05 / W06 / W08 must all fail with ITEM_CORRUPTED_LOCKED & 0 state drift
  const snapHash = computeNormalizedSessionHashV41(live.getSession());
  const blockedCrafts = [
    { craftId: 'W01', itemUid: 'm19_armor', affixId: 'v41_aff_core_res_fire' },
    { craftId: 'W04', itemUid: 'm19_armor', mode: 'deterministic_target', targetSockets: 3 },
    { craftId: 'W05', itemUid: 'm19_armor', insert: { kind: 'gem', gemId: 'gem_ruby_g4' } },
    { craftId: 'W06', itemUid: 'm19_armor' },
    { craftId: 'W08', itemUid: 'm19_armor', gemColor: 'ruby' },
  ];
  for (const craft of blockedCrafts) {
    const res = await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 1, craft });
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'ITEM_CORRUPTED_LOCKED');
    assert.equal(computeNormalizedSessionHashV41(live.getSession()), snapHash);
  }

  // W10 at 0 gold: rejected without confirmDestroySocketed, allowed with confirmDestroySocketed: true & 0 gem return
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W10', itemUids: ['m19_armor'] },
  })).errorCode, 'SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM');

  const gemsBeforeSalv = { ...live.getSession().wallet.gems };
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W10', itemUids: ['m19_armor'], confirmDestroySocketed: true },
  })).ok, true);
  assert.equal(live.getSession().inventory.length, 0);
  assert.deepEqual(live.getSession().wallet.gems, gemsBeforeSalv);
  assert.equal(live.getSession().wallet.gold, 24 + Math.floor(0.25 * 150));

  assertZeroAffix5050AndNaturalT0Cap({ FORMAL_CATALOG_V41, V41LiveSession, baseSess, getAffixFamilyByIdV41, quantizeAffixScalarV41 });
}

async function assertZeroAffix5050AndNaturalT0Cap(deps) {
  const { FORMAL_CATALOG_V41, V41LiveSession, baseSess, getAffixFamilyByIdV41, quantizeAffixScalarV41 } = deps;
  const famLife = getAffixFamilyByIdV41('v41_aff_core_max_life');
  const t0LifeScalar = quantizeAffixScalarV41(famLife.tierRanges[4][1] * 1.20, famLife);

  const grayItems = Array.from({ length: 40 }, (_, i) => mkM3Item(`gray_${i}`, 'v41_base_01_broadsword_norm'));
  const t0Items = Array.from({ length: 20 }, (_, i) => mkM3Item(`t0_${i}`, 'v41_base_26_body_armor_eli', {
    tier: 'elite', rarity: 'rare', isNaturalT0: true, naturalT0AffixId: 'v41_aff_core_max_life',
    affixes: [{ affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 5, reqLevel: 70, payload: { flatMaxLife: t0LifeScalar } }],
  }));

  const live = new V41LiveSession({
    initialSession: {
      ...baseSess,
      wallet: { ...baseSess.wallet, gold: 50000, worldstoneEmbers: 100 },
      inventory: [...grayItems, ...t0Items],
    },
    catalog: FORMAL_CATALOG_V41,
  });

  let implicitHits = 0;
  for (let i = 0; i < 40; i++) {
    const rev = live.getSession().rev;
    assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W09', itemUid: `gray_${i}` } })).ok, true);
    const it = live.getSession().inventory[i];
    assert.equal(it.affixes.length, 0);
    if (it.corruptionPayload) implicitHits++;
  }
  assert.ok(implicitHits >= 8 && implicitHits <= 32, `Expected ~50/50 corruption implicit on 0-affix items, got ${implicitHits}/40`);

  for (let j = 0; j < 20; j++) {
    const rev = live.getSession().rev;
    assert.equal((await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W09', itemUid: `t0_${j}` } })).ok, true);
    const it = live.getSession().inventory[40 + j];
    assert.equal(it.affixes[0].payload.flatMaxLife, t0LifeScalar, 'Natural ★T0 1.20x must never compound with 1.15x');
  }
}

export async function assertVectorM20AndForgeEdgeCases(mod) {
  const {
    FORMAL_CATALOG_V41, V41LiveSession, createFreshPioneerSessionV41, computeNormalizedSessionHashV41,
  } = mod;

  // V4.1-M20 via formal W08: Hero STR = 10 + 100 = 110, wears Exceptional Maul (req STR 50), upgrades to Elite Maul with req STR 138
  const maulEli138 = { ...FORMAL_CATALOG_V41.getBaseById('v41_base_07_maul_eli'), reqStats: { str: 138 } };
  const catM20 = {
    ...FORMAL_CATALOG_V41,
    getBaseById: (id) => (id === 'v41_base_07_maul_eli' ? maulEli138 : FORMAL_CATALOG_V41.getBaseById(id)),
    getNextTierBase: (id) => (id === 'v41_base_07_maul_exc' ? maulEli138 : FORMAL_CATALOG_V41.getNextTierBase(id)),
  };

  const bM20 = mkM3Build(68, { str: 100, dex: 30, vit: 30, ene: 20 });
  const sM20 = createFreshPioneerSessionV41({ accountId: 'm20', domain: 'normal', slotId: 's_m20', heroName: '泰坦', build: bM20 });
  const live = new V41LiveSession({
    initialSession: {
      ...sM20,
      wallet: {
        gold: 5000, arcaneDust: 200, forgeShards: 20, worldstoneEmbers: 5,
        runes: { R09: 2, R17: 2 }, gems: { gem_ruby_g4: 3 }, jewels: [],
      },
      equippedBySlot: {
        mainHand: mkM3Item('maul_m20', 'v41_base_07_maul_exc', { tier: 'exceptional', rarity: 'monster_infrequent', remainingFp: 18 }),
      },
      inventory: [
        mkM3Item('low_fp_sw', 'v41_base_01_broadsword_norm', { rarity: 'magic', remainingFp: 5 }),
        mkM3Item('t0_magic', 'v41_base_29_amulet_norm', { rarity: 'magic', isNaturalT0: true, naturalT0AffixId: 'v41_aff_core_max_life', remainingFp: 20 }),
        mkM3Item('clean_magic', 'v41_base_29_amulet_norm', { rarity: 'magic', remainingFp: 9, sockets: [{ kind: 'empty' }] }),
      ],
    },
    catalog: catM20,
  });

  const beforeM20Hash = computeNormalizedSessionHashV41(live.getSession());
  const dryW08 = live.dryRunIntent({ kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W08', itemUid: 'maul_m20', gemColor: 'ruby' } });
  assert.equal(dryW08.ok, false);
  assert.equal(dryW08.riskCode, 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM');
  const unconfW08 = await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W08', itemUid: 'maul_m20', gemColor: 'ruby' } });
  assert.equal(unconfW08.errorCode, 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM');
  assert.equal(computeNormalizedSessionHashV41(live.getSession()), beforeM20Hash);

  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 0, confirmDisableRisk: true,
    craft: { craftId: 'W08', itemUid: 'maul_m20', gemColor: 'ruby' },
  })).ok, true);
  assert.equal(live.getSession().equippedBySlot.mainHand.tier, 'elite');
  assert.equal(live.getCompiledLoadout().heroWear.bySlot.mainHand.missingStats.str, 28);
  assert.equal(live.getCompiledBuild().canSaveInTown, true);
  assert.equal(live.getCompiledBuild().canStartExpedition, false);
  assert.equal(live.getLiveWorld().hero.weaponMainPhys, 0);

  // W01 pre-check FP >= fpMax (7): remainingFp = 5 must fail with 0 RNG drift
  const rngBeforeFail = { ...live.getSession().runtime.rng };
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W01', itemUid: 'low_fp_sw', affixId: 'v41_aff_local_wep_ed' },
  })).errorCode, 'INSUFFICIENT_FP');
  assert.deepEqual(live.getSession().runtime.rng, rngBeforeFail);

  // W03 rejects natural T0 & does NOT refill remainingFp (old 9 -> stays <= 9)
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W03', itemUid: 't0_magic', gemColor: 'ruby' },
  })).errorCode, 'NATURAL_T0_INGREDIENT_FORBIDDEN');
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 1, craft: { craftId: 'W03', itemUid: 'clean_magic', gemColor: 'ruby' },
  })).ok, true);
  const craftedOrange = live.getSession().inventory.find((x) => x.itemUid === 'clean_magic');
  assert.equal(craftedOrange.rarity, 'crafted');
  assert.equal(craftedOrange.remainingFp, 9);
}

export async function assertPsiNonArbitrageAnd1000MixedCrafts(mod) {
  const {
    auditAllRecipesLocalNonArbitrageV41, computeFullEconomyPotentialPsiV41,
    rollExpeditionLootV41, createRngStreamsV4, FORMAL_CATALOG_V41,
    V41LiveSession, createFreshPioneerSessionV41, computeNormalizedSessionHashV41,
  } = mod;

  const staticAudit = auditAllRecipesLocalNonArbitrageV41();
  assert.equal(staticAudit.ok, true, staticAudit.errors.join('; '));
  assert.ok(staticAudit.auditedRecipeCount >= 200);

  const b = mkM3Build(75);
  const initSess = createFreshPioneerSessionV41({ accountId: 'm3_psi', domain: 'normal', slotId: 's_psi', heroName: '经济审计师', build: b, seed: 0x33445566 });
  const wildDrop = rollExpeditionLootV41({
    rngStreams: createRngStreamsV4(0x9988), difficulty: 'hell', areaLevel: 75, nextItemSequence: 9000,
    lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
  }).item;
  const cleanDrop = { ...wildDrop, sockets: [] };

  const live = new V41LiveSession({
    initialSession: {
      ...initSess,
      wallet: {
        gold: 600000, arcaneDust: 50000, forgeShards: 5000, worldstoneEmbers: 1000,
        runes: { R01: 400, R04: 300, R08: 300, R09: 300, R17: 200 },
        gems: { gem_ruby_g1: 400, gem_ruby_g3: 300, gem_ruby_g4: 500 },
        jewels: [],
      },
      inventory: [cleanDrop],
    },
    catalog: FORMAL_CATALOG_V41,
  });

  // Salvaging an already-owned wild drop increases wallet gold/dust while retiring nu(I): exact delta Psi === 0
  const psiBeforeWildSalv = computeFullEconomyPotentialPsiV41(live.getSession());
  const goldBeforeWildSalv = live.getSession().wallet.gold;
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: 0, craft: { craftId: 'W10', itemUids: [cleanDrop.itemUid] },
  })).ok, true);
  assert.ok(live.getSession().wallet.gold > goldBeforeWildSalv);
  assert.equal(computeFullEconomyPotentialPsiV41(live.getSession()), psiBeforeWildSalv);

  // 1,000-round fixed-seed mixed town/vendor/workshop W01..W10 simulation: Psi(S_next) <= Psi(S) on EVERY step!
  await run1000StepMixedCraftLoop(live, computeFullEconomyPotentialPsiV41, computeNormalizedSessionHashV41);
}

async function run1000StepMixedCraftLoop(live, computePsi, computeHash) {
  let stateRng = 0x13572468;
  const nextRand = () => {
    stateRng ^= (stateRng << 13) >>> 0;
    stateRng ^= stateRng >>> 17;
    stateRng ^= (stateRng << 5) >>> 0;
    return (stateRng >>> 0) / 4294967296;
  };

  for (let step = 0; step < 1000; step++) {
    const sess = live.getSession();
    const psiBefore = computePsi(sess);
    const hashBefore = computeHash(sess);
    const rev = sess.rev;
    const bag = sess.inventory;
    const pick = step % 10;

    let intent;
    if (pick === 0 || bag.length === 0) {
      const bases = ['v41_base_01_broadsword_norm', 'v41_base_15_throw_axe_norm', 'v41_base_26_body_armor_norm'];
      intent = { kind: 'buy_vendor_base_v41', expectedRev: rev, baseId: bases[Math.floor(nextRand() * bases.length)] };
    } else if (pick === 1) {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W04', itemUid: bag[0].itemUid, mode: 'deterministic_target', targetSockets: 2 } };
    } else if (pick === 2) {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W01', itemUid: bag[0].itemUid, affixId: 'v41_aff_core_perm_str' } };
    } else if (pick === 3) {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W02', itemUid: bag[0].itemUid } };
    } else if (pick === 4) {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W03', itemUid: bag[0].itemUid, gemColor: 'ruby' } };
    } else if (pick === 5) {
      const ins = nextRand() < 0.5 ? { kind: 'gem', gemId: 'gem_ruby_g4' } : { kind: 'rune', runeId: nextRand() < 0.5 ? 'R04' : 'R09' };
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W05', itemUid: bag[0].itemUid, insert: ins } };
    } else if (pick === 6) {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W06', itemUid: bag[0].itemUid } };
    } else if (pick === 7) {
      const mat = nextRand() < 0.5 ? { kind: 'gem', gemId: 'gem_ruby_g1' } : { kind: 'rune', outputRuneId: 'R02' };
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W07', material: mat } };
    } else if (pick === 8) {
      const cid = nextRand() < 0.5 ? 'W08' : 'W09';
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: cid, itemUid: bag[0].itemUid, gemColor: 'ruby' } };
    } else {
      intent = { kind: 'workshop_craft_v41', expectedRev: rev, craft: { craftId: 'W10', itemUids: [bag[0].itemUid], confirmDestroySocketed: true } };
    }

    // Dry-run cancel check every 20 steps: 0 drift
    if (step % 20 === 0) {
      live.dryRunIntent(intent);
      assert.equal(computeHash(live.getSession()), hashBefore);
    }

    const res = await live.commitIntent(intent);
    const afterSess = live.getSession();
    const psiAfter = computePsi(afterSess);
    if (!res.ok) {
      assert.equal(computeHash(afterSess), hashBefore, `Failed intent at step ${step} mutated state`);
    } else {
      assert.ok(psiAfter <= psiBefore, `Positive arbitrage detected at step ${step}: ${psiAfter} > ${psiBefore}`);
      assert.ok(afterSess.wallet.gold >= 0 && afterSess.wallet.arcaneDust >= 0 && afterSess.wallet.forgeShards >= 0 && afterSess.wallet.worldstoneEmbers >= 0);
    }
  }
}
