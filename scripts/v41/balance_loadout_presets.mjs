/**
 * PerpetualDusk V4.1.0.19 · Formal 5-Tier Equipment Loadout Presets & Bare-Hand Legality Solver
 * Constructs 100% legal V4.1 formal loadouts (naked / rare / unique / set / graduation) for all 18 primary masteries.
 */

const MASTERY_UI_META = Object.freeze({
  '1A': { primaryMastery: 'storm_sorcery', doctrine: 'A', mainElem: 'light', statFocus: 'ene' },
  '1B': { primaryMastery: 'storm_sorcery', doctrine: 'B', mainElem: 'fire', statFocus: 'ene' },
  '2A': { primaryMastery: 'necrotic_artifice', doctrine: 'A', mainElem: 'phys', statFocus: 'ene' },
  '2B': { primaryMastery: 'necrotic_artifice', doctrine: 'B', mainElem: 'poison', statFocus: 'ene' },
  '2C': { primaryMastery: 'necrotic_artifice', doctrine: 'C', mainElem: 'magic', statFocus: 'ene' },
  '3A': { primaryMastery: 'horadric_arcanist', doctrine: 'A', mainElem: 'magic', statFocus: 'ene' },
  '3B': { primaryMastery: 'horadric_arcanist', doctrine: 'B', mainElem: 'magic', statFocus: 'ene' },
  '4A': { primaryMastery: 'zealot_penitent', doctrine: 'A', mainElem: 'phys', statFocus: 'str' },
  '4B': { primaryMastery: 'zealot_penitent', doctrine: 'B', mainElem: 'fire', statFocus: 'str' },
  '4C': { primaryMastery: 'zealot_penitent', doctrine: 'C', mainElem: 'phys', statFocus: 'str' },
  '5A': { primaryMastery: 'holy_crusader', doctrine: 'A', mainElem: 'magic', statFocus: 'str' },
  '5B': { primaryMastery: 'holy_crusader', doctrine: 'B', mainElem: 'phys', statFocus: 'str' },
  '5C': { primaryMastery: 'holy_crusader', doctrine: 'C', mainElem: 'light', statFocus: 'ene' },
  '6A': { primaryMastery: 'shadow_assassin', doctrine: 'A', mainElem: 'light', statFocus: 'dex' },
  '6B': { primaryMastery: 'shadow_assassin', doctrine: 'B', mainElem: 'phys', statFocus: 'dex' },
  '6C': { primaryMastery: 'shadow_assassin', doctrine: 'C', mainElem: 'poison', statFocus: 'dex' },
  '7A': { primaryMastery: 'valkyrie_ranger', doctrine: 'A', mainElem: 'phys', statFocus: 'dex' },
  '7B': { primaryMastery: 'valkyrie_ranger', doctrine: 'B', mainElem: 'phys', statFocus: 'dex' },
  '8A': { primaryMastery: 'primal_druid', doctrine: 'A', mainElem: 'phys', statFocus: 'ene' },
  '8B': { primaryMastery: 'primal_druid', doctrine: 'B', mainElem: 'phys', statFocus: 'str' },
  '8C': { primaryMastery: 'primal_druid', doctrine: 'C', mainElem: 'phys', statFocus: 'vit' },
});

const CARRIER_TEMPLATES = Object.freeze({
  '4A': { mh: 'v41_base_01_broadsword', oh: 'v41_base_02_waraxe', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '4B': { mh: 'v41_base_07_maul', oh: null, boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '4C': { mh: 'v41_base_06_greatsword', oh: null, boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '5A': { mh: 'v41_base_03_scepter', oh: 'v41_base_20_shield_round', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '5B': { mh: 'v41_base_03_scepter', oh: 'v41_base_21_shield_tower', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6A': { mh: 'v41_base_04_claw', oh: 'v41_base_18_focus', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '2C': { mh: 'v41_base_16_wand', oh: 'v41_base_31_hex_skull', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '5C': { mh: 'v41_base_03_scepter', oh: 'v41_base_32_herald_shield', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6B': { mh: 'v41_base_04_claw', oh: 'v41_base_04_claw', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6C': { mh: 'v41_base_33_shadow_claw', oh: 'v41_base_33_shadow_claw', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '7A': { mh: 'v41_base_09_bow', oh: 'v41_base_12_quiver', boots: 'v41_base_22_boot_light', helm: 'v41_base_24_helm_heavy' },
  '7B': { mh: 'v41_base_15_throw_axe', oh: 'v41_base_15_throw_axe', boots: 'v41_base_22_boot_light', helm: 'v41_base_24_helm_heavy' },
  '8B': { mh: 'v41_base_17_staff', oh: null, boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  default: { mh: 'v41_base_16_wand', oh: 'v41_base_18_focus', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
});

export function getMasteryUiMeta(masteryId) {
  return MASTERY_UI_META[masteryId];
}

export function buildCanonicalHeroBuild(m, pm, branch, level = 75, extra = {}) {
  const meta = MASTERY_UI_META[pm.masteryId];
  const totalAttr = Math.max(0, (level - 1) * 5);
  const str = Math.round(totalAttr * (meta.statFocus === 'str' ? 0.42 : 0.25));
  const dex = Math.round(totalAttr * (meta.statFocus === 'dex' ? 0.42 : 0.25));
  const ene = Math.round(totalAttr * (meta.statFocus === 'ene' ? 0.36 : 0.20));
  const vit = Math.max(0, totalAttr - str - dex - ene);
  const priBudget = Math.min(45, (level - 1) + 10);
  const pPts = Math.min(20, Math.round(priBudget * 0.4));
  const qPts = Math.min(20, Math.round(priBudget * 0.4));
  const tPts = Math.min(10, Math.max(1, Math.floor((priBudget - pPts - qPts) / 2)));
  const uPts = Math.max(1, Math.min(10, priBudget - pPts - qPts - tPts));

  return {
    level,
    normalMilestonesCleared: 5,
    primaryClassId: pm.classId,
    primaryMasteryId: pm.masteryId,
    primaryPoints: { P: pPts, Q: qPts, T: tPts, U: uPts },
    branchChoice: branch,
    secondary: extra.secondary ?? { kind: 'none', transmutationChannels: [] },
    secondaryPoints: extra.secondaryPoints ?? { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str, dex, vit, ene },
    activeSlotReplacements: extra.activeSlotReplacements ?? [],
  };
}

export function buildShellSlotForMastery(m, pm, branch, level = 75, difficulty = 'nightmare', gambitPreset = 'balanced', realm = 'normal', legacyM16ShellSlot = false, checkpointBuild) {
  const meta = MASTERY_UI_META[pm.masteryId];
  const doctrine = meta.doctrine;
  const canon = legacyM16ShellSlot ? null : checkpointBuild ?? buildCanonicalHeroBuild(m, pm, branch, level);
  const priSkills = canon
    ? (doctrine === 'A'
      ? [canon.primaryPoints.T, canon.primaryPoints.P, canon.primaryPoints.Q, canon.primaryPoints.U, 0, 0]
      : doctrine === 'B'
        ? [canon.primaryPoints.T, canon.primaryPoints.P, 0, 0, canon.primaryPoints.Q, canon.primaryPoints.U]
        : [canon.primaryPoints.T, canon.primaryPoints.P, 0, 0, 0, 0])
    : (doctrine === 'A'
      ? [15, 15, 10, 5, 0, 0]
      : doctrine === 'B'
        ? [15, 15, 0, 0, 10, 5]
        : [15, 15, 0, 0, 0, 0]);
  const slot = {
    slotId: `bench_${pm.masteryId}_${branch}`,
    heroName: `基准_${pm.masteryId}_${branch}`,
    level,
    xp: 0,
    realm,
    difficulty,
    primaryMastery: meta.primaryMastery,
    secondaryMastery: canon ? '' : 'none',
    gambitPreset,
    battleTrackMode: 'waypoint',
    currentNodeId: 'd3_node',
    clearedDifficulties: difficulty === 'hell' ? ['normal', 'nightmare'] : difficulty === 'nightmare' ? ['normal'] : canon ? ['normal'] : [],
    unlockedDifficulties: ['normal', 'nightmare', 'hell'],
    charBuild: {
      allocationVersion: 1,
      doctrine,
      branchChoice: branch,
      priSkills,
      secSkills: [0, 0, 0, 0],
      ...(canon ? canon.allocatedAttributes : {}),
    },
  };
  if (doctrine === 'C') {
    const docV2 = m.getPrimaryDoctrineV2(meta.primaryMastery, doctrine);
    slot.charBuildV2 = {
      priRanks: {
        [docV2.slots.aoe.id]: canon ? canon.primaryPoints.Q : 10,
        [docV2.slots.single.id]: canon ? canon.primaryPoints.U : 10,
      },
    };
  }
  return slot;
}

function makeWhiteItem(m, baseId, uid) {
  const base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  if (!base) throw new Error(`Unknown baseId: ${baseId}`);
  return {
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'normal',
    itemLevel: Math.max(1, base.reqLevel),
    maxSockets: base.maxSockets,
    sockets: [],
    activeRunewordId: null,
    remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: base.vendorBuyGold,
    totalDustInvested: 0,
    dropSalvageGold: 0,
    dropSalvageDust: 0,
  };
}

function makeAffix(m, affixId, tier, ratio = 0.72) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  if (!fam) throw new Error(`Unknown benchmark affixId: ${affixId}`);
  const idx = Math.max(0, Math.min(fam.tierRanges.length - 1, tier - 1));
  const [lo, hi] = fam.tierRanges[idx];
  const scalar = m.quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return {
    affixId: fam.affixId,
    scope: fam.scope,
    tier: idx + 1,
    reqLevel: fam.tierReqLevels[idx],
    payload: fam.buildPayload(scalar),
  };
}

function makeRareItem(m, baseId, uid, affixIds, tier, itemLevel, sockets = []) {
  const base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  const affixes = affixIds.map((id) => makeAffix(m, id, tier)).filter(Boolean);
  return {
    ...makeWhiteItem(m, baseId, uid),
    rarity: 'rare',
    itemLevel,
    sockets: sockets.slice(0, base.maxSockets),
    affixes,
  };
}

function makeCatalogItem(m, entry, uid, affixTier = 3, sockets = []) {
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const affixes = entry.fixedAffixIds.map((id) => makeAffix(m, id, affixTier, 0.8)).filter(Boolean);
  return {
    ...makeWhiteItem(m, entry.baseId, uid),
    catalogRefId: entry.catalogId,
    rarity: entry.rarity,
    setId: entry.setId,
    setPieceId: entry.setPieceId,
    itemLevel: Math.max(entry.minAreaLevel, base.reqLevel),
    sockets: sockets.slice(0, base.maxSockets),
    affixes,
  };
}

export function inspectBareHandLegality(m, pm) {
  const emptyLoadout = {
    allowShapeshiftClawBody: pm.masteryId === '8B',
    allowDualCrossbows: pm.masteryId === '7A',
  };
  const issues = [];
  for (const slotKey of ['P', 'Q']) {
    const sk = pm.slots[slotKey];
    const comp = sk.components[0];
    const issue = m.checkActionBaseLoadoutReadyV4(comp.baseKind, comp.tags, emptyLoadout);
    if (issue) issues.push({ slotKey, baseKind: comp.baseKind, code: issue.code, message: issue.remediation });
  }
  if (issues.length === 0) {
    return { nakedLegal: true, reason: '裸装合法（法术S或变形爪C无需物理底材）', fallbackBases: [], equippedBySlot: {} };
  }
  const tpl = CARRIER_TEMPLATES[pm.masteryId] ?? CARRIER_TEMPLATES.default;
  const eq = {};
  const fallbackBases = [];
  const needW = issues.some((i) => i.baseKind === 'W');
  const needB = issues.some((i) => i.baseKind === 'B');
  const needK = issues.some((i) => i.baseKind === 'K');
  if (needW || needB) {
    const mhId = `${tpl.mh}_norm`;
    eq.mainHand = makeWhiteItem(m, mhId, `bare_mh_${pm.masteryId}`);
    fallbackBases.push(mhId);
  }
  if (needB && tpl.oh) {
    const ohId = `${tpl.oh}_norm`;
    eq.offHand = makeWhiteItem(m, ohId, `bare_oh_${pm.masteryId}`);
    fallbackBases.push(ohId);
  }
  if (needK) {
    const btId = `${tpl.boots}_norm`;
    eq.boots = makeWhiteItem(m, btId, `bare_bt_${pm.masteryId}`);
    fallbackBases.push(btId);
  }
  const reason = `裸装不合法（${issues.map((i) => `${i.slotKey}:${i.code}`).join(', ')}）→ 以最低合法白底材补测`;
  return { nakedLegal: false, reason, fallbackBases, equippedBySlot: eq };
}

function buildRareSuite(m, pm, tierSuffix, affixTier, itemLevel, uidPfx) {
  const tpl = CARRIER_TEMPLATES[pm.masteryId] ?? CARRIER_TEMPLATES.default;
  const isWeaponMain = ['4A', '4B', '4C', '5B', '6B', '6C', '7A', '7B'].includes(pm.masteryId);
  const wepAff = isWeaponMain
    ? ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_phys', 'v41_aff_local_wep_ias', 'v41_aff_local_wep_crit']
    : ['v41_aff_loop_global_fcr', 'v41_aff_core_mana_regen', 'v41_aff_core_max_mana', 'v41_aff_core_res_all_elem'];
  const ohAff = pm.masteryId === '5C'
    ? ['v46_aff_aura_potency', 'v41_aff_loop_resv_eff', 'v41_aff_local_shield_block', 'v41_aff_core_res_all_elem']
    : pm.masteryId === '2C'
      ? ['v46_aff_hex_potency', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_max_mana']
      : pm.masteryId === '6C'
        ? ['v46_aff_fade_conversion', 'v46_aff_shadow_clone_inc', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']
        : pm.masteryId === '5B' || pm.masteryId === '5A'
          ? ['v41_aff_local_shield_ed', 'v41_aff_local_shield_flat_phys', 'v41_aff_local_shield_block', 'v41_aff_core_res_all_elem']
    : isWeaponMain && tpl.oh && !tpl.oh.includes('quiver')
      ? wepAff
      : ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_max_mana'];
  const eq = {
    mainHand: makeRareItem(m, `${tpl.mh}_${tierSuffix}`, `${uidPfx}_mh`, wepAff, affixTier, itemLevel),
    helm: makeRareItem(m, `${tpl.helm}_${tierSuffix}`, `${uidPfx}_helm`, pm.masteryId === '8B'
      ? ['v41_aff_body_claw_scale', 'v41_aff_body_claw_flat_phys', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']
      : ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_sum_command_perm', 'v41_aff_core_mana_regen'], affixTier, itemLevel),
    bodyArmor: makeRareItem(m, `v41_base_26_body_armor_${tierSuffix}`, `${uidPfx}_body`, ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_loop_phys_dr', 'v41_aff_core_flat_armor'], affixTier, itemLevel),
    gloves: makeRareItem(m, `v41_base_27_gloves_${tierSuffix}`, `${uidPfx}_glv`, isWeaponMain
      ? ['v41_aff_chase_global_ias', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']
      : pm.masteryId === '6A'
        ? ['v41_aff_con_deploy_speed', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']
        : ['v41_aff_loop_global_fcr', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem'], affixTier, itemLevel),
    boots: makeRareItem(m, `${tpl.boots}_${tierSuffix}`, `${uidPfx}_bt`, pm.masteryId === '6B'
      ? ['v41_aff_local_boot_ed', 'v41_aff_local_boot_ias', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']
      : ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_loop_dodge'], affixTier, itemLevel),
    belt: makeRareItem(m, `v41_base_28_belt_${tierSuffix}`, `${uidPfx}_belt`, ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_life_regen', 'v46_aff_dot_mitigation'], affixTier, itemLevel),
    amulet: makeRareItem(m, `v41_base_29_amulet_${tierSuffix}`, `${uidPfx}_amu`, ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_mana_regen'], affixTier, itemLevel),
    ringL: makeRareItem(m, `v41_base_30_ring_${tierSuffix}`, `${uidPfx}_rl`, ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_mana_regen'], affixTier, itemLevel),
    ringR: makeRareItem(m, `v41_base_30_ring_${tierSuffix}`, `${uidPfx}_rr`, ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_core_life_regen'], affixTier, itemLevel),
  };
  if (tpl.oh) eq.offHand = makeRareItem(m, `${tpl.oh}_${tierSuffix}`, `${uidPfx}_oh`, ohAff, affixTier, itemLevel);
  return eq;
}

function tryEquipSafely(m, eq, slot, item, build, relics) {
  const next = { ...eq, [slot]: item };
  const base = m.FORMAL_CATALOG_V41.getBaseById(item.baseId);
  if (slot === 'mainHand' && base?.twoHanded && next.offHand) {
    const ohBase = m.FORMAL_CATALOG_V41.getBaseById(next.offHand.baseId);
    const bowQuiver = (base.category === 'bow' || base.category === 'heavy_crossbow') && ohBase?.category === 'quiver';
    if (!bowQuiver) delete next.offHand;
  }
  const errs = m.validateLoadoutHardConstraintsV41({
    heroLevel: build.level,
    equippedBySlot: next,
    mercEquippedBySlot: {},
    relicSatchel: relics,
    catalog: m.FORMAL_CATALOG_V41,
    allowDualCrossbows: build.primaryMasteryId === '7A',
  });
  if (errs.length > 0) return eq;
  const compiled = m.compileLoadoutToBattleWorldV4({
    build,
    equippedBySlot: next,
    mercEquippedBySlot: {},
    relicSatchel: relics,
    catalog: m.FORMAL_CATALOG_V41,
  });
  if (compiled.heroWear.disabledSlots.length > 0) return eq;
  const reqCheck = m.checkActionBaseLoadoutReadyV4(
    m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === build.primaryMasteryId).slots.P.components[0].baseKind,
    m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === build.primaryMasteryId).slots.P.components[0].tags,
    compiled.compilerLoadout,
  );
  if (reqCheck) return eq;
  return next;
}

function pickFacetForMastery(m, masteryId) {
  const mainElem = MASTERY_UI_META[masteryId].mainElem;
  return m.ALL_18_UNIQUE_FACET_JEWELS_V41.find((f) => f.element === mainElem) ?? m.ALL_18_UNIQUE_FACET_JEWELS_V41[0];
}

function buildRelicSatchelForTier(m, tier, masteryId, includeSunder = false, sunderElemOverride = null) {
  const relics = [];
  if (tier === 'graduation' || includeSunder) {
    const elem = sunderElemOverride || MASTERY_UI_META[masteryId].mainElem;
    if (includeSunder) {
      relics.push(m.instantiateSunderRelicV41(elem, `bench_sunder_${masteryId}_${elem}`));
    }
    const statDefs = m.ALL_RELIC_DEFINITIONS_V41.filter((r) => !r.isSunderRelic && r.size <= 2).slice(0, 3);
    statDefs.forEach((def, idx) => {
      relics.push({
        relicUid: `bench_rel_${masteryId}_${idx}`,
        relicDefId: def.relicDefId,
        label: def.label,
        size: def.size,
        familyId: def.familyId,
        reqLevel: def.reqLevel,
        isSunderRelic: false,
        payload: def.payload,
      });
    });
  }
  return { capacity: 9, unlockedCapacity: 9, equippedRelics: relics };
}

export function buildTierLoadoutForMastery(m, pm, tier, build, opts = {}) {
  const emptySatchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  if (tier === 'naked') {
    const bare = inspectBareHandLegality(m, pm);
    return { equippedBySlot: bare.equippedBySlot, relicSatchel: emptySatchel, bareInfo: bare };
  }
  if (tier === 'rare') {
    const eq = buildRareSuite(m, pm, 'exc', 2, build.level, `rare_${pm.masteryId}`);
    return { equippedBySlot: eq, relicSatchel: emptySatchel, bareInfo: null };
  }

  let eq = buildRareSuite(m, pm, tier === 'graduation' ? 'eli' : 'exc', tier === 'graduation' ? 3 : 2, build.level, `${tier}_${pm.masteryId}`);
  const relics = buildRelicSatchelForTier(m, tier, pm.masteryId, Boolean(opts.includeSunder), opts.sunderElem || null);

  if (tier === 'unique' || tier === 'graduation') {
    const tierRank = (baseId) => (baseId.endsWith('_eli') ? 3 : baseId.endsWith('_exc') ? 2 : 1);
    const uniques = m.ALL_88_UNIQUES_V41
      .filter((u) => u.targetMasteries.includes(pm.masteryId))
      .sort((a, b) => tierRank(b.baseId) - tierRank(a.baseId));
    for (const u of uniques) {
      const base = m.FORMAL_CATALOG_V41.getBaseById(u.baseId);
      const slot = base.allowedHeroSlots.find((s) => !eq[s]?.catalogRefId);
      if (!slot) continue;
      if (tier === 'graduation' && base.tier === 'normal' && eq[slot] && m.FORMAL_CATALOG_V41.getBaseById(eq[slot].baseId)?.tier === 'elite') continue;
      const item = makeCatalogItem(m, u, `uniq_${pm.masteryId}_${u.catalogId}`, tier === 'graduation' ? 3 : 2);
      eq = tryEquipSafely(m, eq, slot, item, build, relics);
    }
  }

  if (tier === 'set' || tier === 'graduation') {
    const setDef = m.ALL_18_THREE_PIECE_SETS_V41.find((s) => s.primaryMasteryId === pm.masteryId);
    if (setDef) {
      for (const piece of setDef.pieces) {
        const entry = m.ALL_160_ENDGAME_CATALOG_ITEMS_V41.find((c) => c.catalogId === piece.catalogId);
        if (!entry) continue;
        if (tier === 'graduation' && piece.slot === 'offHand' && eq.offHand?.catalogRefId && m.FORMAL_CATALOG_V41.getBaseById(eq.offHand.baseId)?.tier === 'elite') continue;
        const item = makeCatalogItem(m, entry, `set_${pm.masteryId}_${piece.catalogId}`, tier === 'graduation' ? 3 : 2);
        eq = tryEquipSafely(m, eq, piece.slot, item, build, relics);
      }
    }
  }

  if (tier === 'graduation') {
    const facet = pickFacetForMastery(m, pm.masteryId);
    const socketHost = ['helm', 'bodyArmor', 'mainHand'].find((s) => eq[s] && (m.FORMAL_CATALOG_V41.getBaseById(eq[s].baseId)?.maxSockets ?? 0) >= 1);
    if (socketHost && facet) {
      const hostItem = eq[socketHost];
      const withFacet = {
        ...hostItem,
        sockets: [{ kind: 'jewel', jewel: { ...facet, jewelUid: `bench_facet_${pm.masteryId}` } }],
      };
      eq = tryEquipSafely(m, eq, socketHost, withFacet, build, relics);
    }
  }

  return { equippedBySlot: eq, relicSatchel: relics, bareInfo: null };
}
