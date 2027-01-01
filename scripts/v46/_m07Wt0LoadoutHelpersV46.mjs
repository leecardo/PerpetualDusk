/**
 * PerpetualDusk V4.6-M07 Helper · Locked Paired WT0 15-Wave Loadouts & Stratified/Boss Survival Runner
 * Zero new secondary masteries, zero class-exclusive uniques; identical maxHp/offense/merc/belt/gambits/seeds.
 */

import assert from 'node:assert/strict';
import { getMasteryUiMeta } from '../v41/balance_loadout_presets.mjs';

const CARRIERS = Object.freeze({
  '4A': { mh: 'v41_base_01_broadsword', oh: 'v41_base_02_waraxe', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '4B': { mh: 'v41_base_07_maul', oh: null, boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '4C': { mh: 'v41_base_06_greatsword', oh: null, boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '5A': { mh: 'v41_base_03_scepter', oh: 'v41_base_20_shield_round', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '5B': { mh: 'v41_base_03_scepter', oh: 'v41_base_21_shield_tower', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6A': { mh: 'v41_base_16_wand', oh: 'v41_base_18_focus', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '2C': { mh: 'v41_base_16_wand', oh: 'v41_base_31_hex_skull', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '5C': { mh: 'v41_base_03_scepter', oh: 'v41_base_32_herald_shield', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6B': { mh: 'v41_base_04_claw', oh: 'v41_base_04_claw', boots: 'v41_base_23_boot_iron', helm: 'v41_base_24_helm_heavy' },
  '6C': { mh: 'v41_base_33_shadow_claw', oh: 'v41_base_33_shadow_claw', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  '7A': { mh: 'v41_base_09_bow', oh: 'v41_base_12_quiver', boots: 'v41_base_22_boot_light', helm: 'v41_base_24_helm_heavy' },
  '7B': { mh: 'v41_base_15_throw_axe', oh: 'v41_base_15_throw_axe', boots: 'v41_base_22_boot_light', helm: 'v41_base_24_helm_heavy' },
  '8B': { mh: 'v41_base_17_staff', oh: null, boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
  default: { mh: 'v41_base_16_wand', oh: 'v41_base_18_focus', boots: 'v41_base_22_boot_light', helm: 'v41_base_25_spirit_crown' },
});

const NATURAL_DEF_NOTES = Object.freeze({
  '1A': '合并法盾(U)+电弧T护盾', '1B': '双极调相减伤', '2A': '骸骨军团/巨像前排拦截', '2B': '疫源骨盾T',
  '2C': '衰弱印降敌攻+灾厄转嫁T净化骨盾', '3A': '时缓力场U+星盾', '3B': '引力护盾U',
  '4A': '双持武器招架T', '4B': '血誓自愈T', '4C': '磐石战吼降攻T',
  '5A': '圣光壁垒U', '5B': '圣盾高格挡U+盾墙T', '5C': '坚毅圣环(+全抗/物减)+净世誓言T双净化',
  '6A': '暗影帷幕减伤', '6B': '真气护盾U+暗影闪避', '6C': '影散常驻折算物减/抗DoT+分身摊余波+震爆T净化',
  '7A': '疾风翻滚闪避T', '7B': '机动折返闪避T', '8A': '飓风甲吸收U', '8B': '兽躯坚韧减伤T', '8C': '狼熊伙伴前排拦截',
});

function mkAffixChecked(m, base, affixId, tier, ratio = 0.9) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  if (!fam || !fam.allowedCategories.includes(base.category)) {
    throw new Error(`Illegal affix ${affixId} on ${base?.baseId}`);
  }
  const idx = Math.max(0, Math.min(fam.tierRanges.length - 1, tier - 1));
  const [lo, hi] = fam.tierRanges[idx];
  const scalar = m.quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return {
    affixId: fam.affixId, scope: fam.scope, tier: idx + 1, reqLevel: fam.tierReqLevels[idx],
    payload: fam.buildPayload(scalar), _slotType: fam.slotType, _mutex: fam.mutexGroup,
  };
}

function mkLegalRare(m, baseId, uid, affixSpecs, itemLevel) {
  const base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  if (!base) throw new Error(`Unknown base ${baseId}`);
  const affixes = affixSpecs.map(([id, tier, ratio]) => mkAffixChecked(m, base, id, tier, ratio ?? 0.9));
  const pCnt = affixes.filter((a) => a._slotType === 'prefix').length;
  const sCnt = affixes.filter((a) => a._slotType === 'suffix').length;
  if (pCnt > 2 || sCnt > 2) throw new Error(`Prefix/suffix overflow on ${uid}: P=${pCnt}, S=${sCnt}`);
  const mtx = new Set();
  for (const a of affixes) {
    if (mtx.has(a._mutex)) throw new Error(`Duplicate mutex ${a._mutex} on ${uid}`);
    mtx.add(a._mutex);
  }
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare',
    itemLevel: Math.max(itemLevel, base.reqLevel), maxSockets: base.maxSockets, sockets: [],
    activeRunewordId: null, remainingFp: base.initialFpMin, maxInitialFp: base.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affixes.map(({ _slotType, _mutex, ...rest }) => rest),
    totalGoldInvested: base.vendorBuyGold, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
}

export function buildSurvivalHeroAndSlotV46(m, pm, branch, level = 80, difficulty = 'hell', wpId = 'wp_a3_travincal', tormentTier = 0) {
  const meta = getMasteryUiMeta(pm.masteryId);
  const totalAttr = Math.max(0, (level - 1) * 5);
  const vit = Math.round(totalAttr * (level >= 85 ? 0.44 : level <= 50 ? 0.32 : 0.18));
  const rem = totalAttr - vit;
  const str = Math.round(rem * (meta.statFocus === 'str' ? 0.42 : 0.29));
  const dex = Math.round(rem * (meta.statFocus === 'dex' ? 0.42 : 0.29));
  const ene = Math.max(0, rem - str - dex);
  const P = level >= 80 ? 19 : 13;
  const Q = level >= 80 ? 18 : 12;
  const T = level >= 80 ? 10 : 6;
  const U = level >= 80 ? 10 : 5;
  const build = {
    level, normalMilestonesCleared: 5, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
    primaryPoints: { P, Q, T, U }, branchChoice: branch,
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str, dex, vit, ene }, activeSlotReplacements: [],
  };
  const doc = meta.doctrine;
  const priSkills = doc === 'A' ? [T, P, Q, U, 0, 0] : doc === 'B' ? [T, P, 0, 0, Q, U] : [T, P, 0, 0, 0, 0];
  const slot = {
    slotId: `wt0_${pm.masteryId}_${branch}`, heroName: `WT0_${pm.masteryId}_${branch}`,
    level, xp: 0, realm: 'normal', difficulty, hellTormentTier: tormentTier,
    primaryMastery: meta.primaryMastery, secondaryMastery: '', gambitPreset: level >= 85 ? 'survival' : 'balanced',
    battleTrackMode: 'waypoint', activeWaypointId: wpId, waypointWaveNumber: 1, waypointCycleIndex: 1,
    currentNodeId: 'd3_node',
    clearedDifficulties: difficulty === 'hell' ? ['normal', 'nightmare'] : ['normal'],
    unlockedDifficulties: ['normal', 'nightmare', 'hell'],
    charBuild: { allocationVersion: 1, doctrine: doc, branchChoice: branch, priSkills, secSkills: [0, 0, 0, 0], str, dex, vit, ene },
  };
  if (doc === 'C') {
    const docV2 = m.getPrimaryDoctrineV2(meta.primaryMastery, doc);
    slot.charBuildV2 = { priRanks: { [docV2.slots.aoe.id]: Q, [docV2.slots.single.id]: U } };
  }
  return { build, slot, meta };
}

function resolveSpellAffixes(masteryId) {
  if (['2B', '2C', '3A', '3B'].includes(masteryId)) return ['v41_aff_caster_spell_flat_arcane', 'v41_aff_caster_arcane_decay_inc'];
  if (['2A', '8A'].includes(masteryId)) return ['v43_aff_caster_spell_flat_phys', 'v43_aff_caster_phys_mastery'];
  return ['v41_aff_caster_spell_flat_tri', 'v41_aff_caster_elem_tri_inc'];
}

function buildOffHandAndSatchelV46(m, pm, tpl, suf, group, level, difficulty, tiers) {
  const { tLife, tWep, tCast, tRes, sunderEl } = tiers;
  const isComp = group === 'compliant';
  let offHand = undefined;
  if (tpl.oh) {
    const ohBase = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.oh}_${suf}`);
    const [, si] = resolveSpellAffixes(pm.masteryId);
    let ohSpecs = tiers.mhSpecs;
    if (ohBase.category.includes('shield')) {
      const drOrRes = ohBase.category === 'tower_shield' ? 'v41_aff_loop_phys_dr' : 'v41_aff_core_res_all_elem';
      ohSpecs = isComp ? [['v41_aff_local_shield_ed', tWep], [drOrRes, tRes], ['v41_aff_local_shield_block', tRes], ['v46_aff_dot_mitigation', tRes]] : [['v41_aff_local_shield_ed', tWep]];
    } else if (ohBase.category === 'caster_focus') {
      const penAff = sunderEl === 'fire' ? 'v41_aff_pen_fire' : sunderEl === 'cold' ? 'v41_aff_pen_cold' : sunderEl === 'light' ? 'v41_aff_pen_light' : 'v41_aff_pen_magic_poison';
      const fP1 = level >= 85 ? penAff : 'v41_aff_loop_slot_q_focus';
      ohSpecs = isComp ? [[fP1, tCast], [si, tCast], ['v41_aff_core_res_fire', tRes], ['v41_aff_core_res_poison', tRes]] : [[fP1, tCast], [si, tCast]];
    } else if (ohBase.category === 'quiver') {
      ohSpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_fire', tRes], ['v41_aff_core_res_poison', tRes]] : [['v41_aff_core_max_life', tLife]];
    }
    offHand = mkLegalRare(m, `${tpl.oh}_${suf}`, `${group}_oh`, ohSpecs, level);
  }
  const relics = difficulty === 'hell' ? [m.instantiateSunderRelicV41(sunderEl, `${group}_sunder_${pm.masteryId}`)] : [];
  if (isComp) {
    relics.push(m.instantiateRelicByDefIdV41('v41_relic_grand_prismatic', `${group}_p1`), m.instantiateRelicByDefIdV41('v41_relic_grand_prismatic', `${group}_p2`));
    if (level >= 85) relics.push(m.instantiateRelicByDefIdV41('v41_relic_small_ward', `${group}_w1`), m.instantiateRelicByDefIdV41('v41_relic_small_ward', `${group}_w2`), m.instantiateRelicByDefIdV41('v41_relic_small_ward', `${group}_w3`));
  }
  const mTier = level >= 85 ? 4 : 2;
  const mSuf = level >= 85 ? 'eli' : level <= 50 ? 'norm' : 'exc';
  const mercEquippedBySlot = {
    mercWeapon: mkLegalRare(m, `v41_base_08_halberd_${mSuf}`, 'merc_wep', [['v41_aff_local_wep_ed', mTier], ['v41_aff_local_wep_ias', mTier]], level),
    mercHelm: mkLegalRare(m, `v41_base_24_helm_heavy_${mSuf}`, 'merc_hlm', [['v41_aff_core_max_life', mTier], ['v41_aff_core_res_fire', mTier]], level),
    mercArmor: mkLegalRare(m, `v41_base_26_body_armor_${mSuf}`, 'merc_arm', [['v41_aff_core_max_life', mTier], ['v41_aff_core_res_cold', mTier]], level),
  };
  return { offHand, mercEquippedBySlot, relicSatchel: { capacity: 9, unlockedCapacity: level >= 85 ? 9 : 6, equippedRelics: relics } };
}

export function buildPairedLoadoutV46(m, pm, level = 80, difficulty = 'hell', group = 'compliant') {
  const meta = getMasteryUiMeta(pm.masteryId);
  const tpl = CARRIERS[pm.masteryId] ?? CARRIERS.default;
  const suf = level >= 85 ? 'eli' : level <= 50 ? 'norm' : 'exc';
  const tLife = level >= 85 ? 5 : level <= 50 ? 3 : 1;
  const tWep = level >= 85 ? 4 : level <= 50 ? 3 : 1;
  const tCast = level >= 85 ? 5 : difficulty === 'hell' ? 3 : 2;
  const tRes = difficulty === 'hell' ? 5 : 2;
  const isWep = ['4A', '4B', '4C', '5B', '6B', '6C', '7A', '7B'].includes(pm.masteryId);
  const isComp = group === 'compliant';
  const mhBase = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.mh}_${suf}`);
  const [spellFlatAff] = resolveSpellAffixes(pm.masteryId);
  const mhSpecs = mhBase.socketHostContext === 'W_weapon'
    ? (pm.masteryId === '5C'
        ? [['v46_aff_aura_potency', tCast], ['v41_aff_local_wep_ed', tWep], ['v41_aff_local_wep_ias', tWep]]
        : [['v41_aff_local_wep_ed', tWep], ['v41_aff_local_wep_flat_phys', tWep], ['v41_aff_local_wep_ias', tWep]])
    : [[spellFlatAff, tCast], [level >= 85 ? (meta.mainElem === 'fire' ? 'v41_aff_pen_fire' : meta.mainElem === 'cold' ? 'v41_aff_pen_cold' : meta.mainElem === 'light' ? 'v41_aff_pen_light' : 'v41_aff_pen_magic_poison') : 'v41_aff_soft_all_primary', tCast], ['v41_aff_loop_global_fcr', tCast], ['v41_aff_core_mana_regen', tCast]];
  const isCrown = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.helm}_${suf}`).category === 'spirit_crown';
  const sunderEl = meta.mainElem;
  const sunderExtraSuffix = sunderEl === 'cold' ? 'v41_aff_core_res_cold' : sunderEl === 'light' ? 'v41_aff_core_res_light' : sunderEl === 'poison' ? 'v41_aff_core_res_poison' : 'v41_aff_core_res_fire';
  const hasHerald = tpl.oh === 'v41_base_32_herald_shield';
  const defAllRes = tpl.oh === 'v41_base_31_hex_skull' ? [1, 0.5] : [3, 0.55];
  const helmSpecs = pm.masteryId === '8B'
    ? (isComp ? [['v41_aff_body_claw_scale', tWep], ['v41_aff_core_max_life', tLife], ['v41_aff_core_res_fire', tRes], ['v46_aff_curse_resist', tRes]] : [['v41_aff_body_claw_scale', tWep], ['v41_aff_core_max_life', tLife]])
    : (isComp ? [['v41_aff_core_max_life', tLife], [isCrown ? 'v41_aff_core_res_all_elem' : 'v41_aff_loop_phys_dr', tRes], ['v41_aff_core_res_fire', tRes], ['v46_aff_curse_resist', tRes]] : [['v41_aff_core_max_life', tLife]]);
  const bodySpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_loop_phys_dr', tRes], ['v41_aff_core_res_cold', tRes], ['v46_aff_dot_mitigation', tRes]] : [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', ...defAllRes]];
  const speedAff = isWep ? 'v41_aff_chase_global_ias' : pm.masteryId === '6A' ? 'v41_aff_con_deploy_speed' : 'v41_aff_loop_global_fcr';
  const spTier = isWep ? tWep : tCast;
  const gloveSpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_flat_armor', tRes], [speedAff, spTier], ['v41_aff_core_res_light', tRes]] : [['v41_aff_core_max_life', tLife], [speedAff, spTier]];
  const isLightBt = `${tpl.boots}_${suf}`.includes('boot_light');
  const bootSpecs = pm.masteryId === '6B'
    ? (isComp ? [['v41_aff_local_boot_ed', tWep], ['v41_aff_core_max_life', tLife], ['v41_aff_local_boot_ias', tWep], ['v41_aff_core_res_poison', tRes]] : [['v41_aff_local_boot_ed', tWep], ['v41_aff_core_max_life', tLife], ['v41_aff_local_boot_ias', tWep]])
    : (isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_flat_armor', tRes], ['v41_aff_core_res_poison', tRes], [isLightBt ? 'v41_aff_loop_dodge' : 'v46_aff_frostbite_ward', tRes]] : [['v41_aff_core_max_life', tLife]]);
  const beltSpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_loop_phys_dr', tRes], [sunderEl === 'fire' ? 'v41_aff_core_res_fire' : 'v46_aff_dot_mitigation', tRes], ['v46_aff_bleed_poison_short', tRes]] : [['v41_aff_core_max_life', tLife]];
  const amuSpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v46_aff_overcap_regen', tRes], ['v46_aff_dot_mitigation', tRes], [sunderExtraSuffix, tRes]] : [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', ...defAllRes]];
  const rlSpecs = isComp ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', tRes], ['v41_aff_core_res_cold', tRes], ['v41_aff_core_res_light', tRes]] : [['v41_aff_core_max_life', tLife], ...(hasHerald ? [] : [['v41_aff_core_res_all_elem', ...defAllRes]])];
  const rrSpecs = isComp
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', tRes], [sunderEl === 'poison' ? 'v41_aff_core_res_fire' : 'v41_aff_core_res_poison', tRes], ['v41_aff_core_life_regen', tRes]]
    : [['v41_aff_core_max_life', tLife], ...(['fire', 'cold', 'light', 'poison'].includes(sunderEl) ? [[sunderExtraSuffix, 4, 0.75]] : [])];
  const eq = {
    mainHand: mkLegalRare(m, `${tpl.mh}_${suf}`, `${group}_mh`, mhSpecs, level),
    helm: mkLegalRare(m, `${tpl.helm}_${suf}`, `${group}_helm`, helmSpecs, level),
    bodyArmor: mkLegalRare(m, `v41_base_26_body_armor_${suf}`, `${group}_body`, bodySpecs, level),
    gloves: mkLegalRare(m, `v41_base_27_gloves_${suf}`, `${group}_glv`, gloveSpecs, level),
    boots: mkLegalRare(m, `${tpl.boots}_${suf}`, `${group}_bt`, bootSpecs, level),
    belt: mkLegalRare(m, `v41_base_28_belt_${suf}`, `${group}_belt`, beltSpecs, level),
    amulet: mkLegalRare(m, `v41_base_29_amulet_${suf}`, `${group}_amu`, amuSpecs, level),
    ringLeft: mkLegalRare(m, `v41_base_30_ring_${suf}`, `${group}_rl`, rlSpecs, level),
    ringRight: mkLegalRare(m, `v41_base_30_ring_${suf}`, `${group}_rr`, rrSpecs, level),
  };
  const tail = buildOffHandAndSatchelV46(m, pm, tpl, suf, group, level, difficulty, { tLife, tWep, tCast, tRes, sunderEl, mhSpecs });
  if (tail.offHand) eq.offHand = tail.offHand;
  if (level >= 85 && isComp) {
    const mhUniq = pm.masteryId === '5C' ? m.ALL_88_UNIQUES_V41.find((u) => u.catalogId === 'v46_uni_5C_scepter_heaven_choir') : null;
    if (mhUniq) {
      const ub = m.FORMAL_CATALOG_V41.getBaseById(mhUniq.baseId);
      if (!ub.twoHanded || !eq.offHand) {
        eq.mainHand = {
          ...mkLegalRare(m, ub.baseId, `wt3_u_${pm.masteryId}`, [], level),
          catalogRefId: mhUniq.catalogId, rarity: 'unique',
          affixes: mhUniq.fixedAffixIds.map((id) => mkAffixChecked(m, ub, id, 5, 0.9)).map(({ _slotType, _mutex, ...r }) => r),
        };
      }
    }
    const facet = m.ALL_18_UNIQUE_FACET_JEWELS_V41.find((f) => f.element === sunderEl) ?? m.ALL_18_UNIQUE_FACET_JEWELS_V41[0];
    if (facet && eq.mainHand.maxSockets >= 1) eq.mainHand = { ...eq.mainHand, sockets: [{ kind: 'jewel', jewel: { ...facet, jewelUid: `wt3_facet_${pm.masteryId}` } }] };
  }
  return { equippedBySlot: eq, mercEquippedBySlot: tail.mercEquippedBySlot, relicSatchel: tail.relicSatchel };
}

export function verifyPairedLoadoutPreflightV46(m) {
  for (const pm of m.V4_PRIMARY_MASTERIES) {
    const snaps = {};
    for (const grp of ['compliant', 'deficit']) {
      const { build, slot } = buildSurvivalHeroAndSlotV46(m, pm, 'L', 80, 'hell');
      const syncChk = m.computeSyncedV4BuildFromHostSlotV4(slot, build);
      assert.equal(syncChk.errors.length, 0, `${pm.masteryId} skill sync errors: ${syncChk.errors.join(';')}`);
      assert.equal(build.secondary.kind, 'none', 'Must not rely on new secondary masteries');
      const ld = buildPairedLoadoutV46(m, pm, 80, 'hell', grp);
      for (const it of Object.values(ld.equippedBySlot)) {
        assert.equal(it.rarity, 'rare', 'Must not rely on class uniques or sets');
      }
      const errs = m.validateLoadoutHardConstraintsV41({
        heroLevel: 80, equippedBySlot: ld.equippedBySlot, mercEquippedBySlot: ld.mercEquippedBySlot,
        relicSatchel: ld.relicSatchel, catalog: m.FORMAL_CATALOG_V41, allowDualCrossbows: pm.masteryId === '7A',
      });
      assert.equal(errs.length, 0, `${pm.masteryId} ${grp} hard errors: ${JSON.stringify(errs)}`);
      const comp = m.compileLoadoutToBattleWorldV4({
        build, equippedBySlot: ld.equippedBySlot, mercEquippedBySlot: ld.mercEquippedBySlot,
        relicSatchel: ld.relicSatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'hell',
      });
      assert.equal(comp.heroWear.disabledSlots.length, 0, `${pm.masteryId} ${grp} disabled hero slots`);
      assert.equal(comp.mercWear.disabledSlots.length, 0, `${pm.masteryId} ${grp} disabled merc slots`);
      snaps[grp] = comp;
    }
    assert.equal(snaps.compliant.maxLife, snaps.deficit.maxLife, `${pm.masteryId} initial maxHp must match`);
    assert.equal(snaps.deficit.physDrPct, 0, `${pm.masteryId} deficit extra physDr must be 0`);
    assert.ok(Math.max(...snaps.deficit.effectiveResistances.slice(1, 5)) <= 20, `${pm.masteryId} deficit gearRes must be <= 20`);
    assert.equal(Math.min(...snaps.compliant.effectiveResistances.slice(1, 5)), 75, `${pm.masteryId} compliant gearRes must cap at 75`);
  }
}

function driveWaveLoopV46(m, ctx) {
  const { slot, v41, chronicle, runtime, c, level, isExpBoss, targetWaves, maxFrames, getInv } = ctx;
  let wavesCleared = 0, curWaveNum = 1, prevRef = c.enemies, frames = 0, maxSingleFrameLoss = 0, mercAliveFrames = 0;
  while (frames < maxFrames && wavesCleared < targetWaves && !getInv()) {
    slot.level = level; slot.xp = 0;
    if (isExpBoss) slot.currentNodeId = 'd15_boss';
    if (v41.getSession().inventory.length > 20) v41.getSession().inventory.length = 0;
    const hpB = c.hero.hp;
    if (c.merc.hp > 0) mercAliveFrames++;
    m.stepLiveCombatTickV4(chronicle, runtime);
    frames++;
    if (getInv()) { maxSingleFrameLoss = Math.max(maxSingleFrameLoss, hpB); break; }
    maxSingleFrameLoss = Math.max(maxSingleFrameLoss, Math.max(0, hpB - c.hero.hp));
    if (c.enemies !== prevRef && (c.enemies.length > 0 || isExpBoss)) {
      wavesCleared++; curWaveNum = wavesCleared + 1; prevRef = c.enemies;
    }
  }
  return { wavesCleared, curWaveNum, frames, maxSingleFrameLoss, mercAliveFrames };
}

function trialBeltV46(fixed) {
  const belt = { rejuv: 4, heal: 4, mana: 4 };
  // V4.6 配对试验只允许消耗初始药水，不计后续版本的清波补给。
  return fixed ? new Proxy(belt, {
    set(stock, kind, value) {
      stock[kind] = Math.min(stock[kind], value);
      return true;
    },
  }) : belt;
}

function trialNode(m, slot, wpId, level, opts) {
  if (opts.isExpeditionBoss || opts.expeditionNode) {
    slot.battleTrackMode = 'expedition';
    slot.currentNodeId = opts.isExpeditionBoss ? 'd15_boss' : opts.expeditionNode.nodeId;
    return opts.isExpeditionBoss
      ? { nodeId: 'd15_boss', act: opts.bossAct ?? 5, depth: 15, lvl: opts.bossAreaLvl ?? level, type: 'boss', name: opts.bossName ?? '战役守关尾王' }
      : opts.expeditionNode;
  }
  const wpDef = m.getWaypointByIdV42(wpId);
  return { isDirectWaypoint: true, waypointId: wpId, type: 'waypoint', name: wpDef?.name || wpId, act: wpDef?.act || 3, lvl: level };
}

export function runSingle15WaveTrialV46(m, pm, branch, seed, group, opts = {}) {
  const level = opts.level ?? 80;
  const difficulty = opts.difficulty ?? 'hell';
  const tormentTier = opts.tormentTier ?? 0;
  const wpId = opts.wpId ?? 'wp_a3_travincal';
  const targetWaves = opts.targetWaves ?? 15;
  const antiAffixEnabled = opts.antiAffixEnabled ?? true;
  const { build, slot, meta } = buildSurvivalHeroAndSlotV46(m, pm, branch, level, difficulty, wpId, tormentTier);
  const loadout = buildPairedLoadoutV46(m, pm, level, difficulty, group);
  const initialSess = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'wt0_audit', slotId: `wt0_${pm.masteryId}_${branch}_${group}`,
      domain: 'normal', heroName: `WT0_${pm.masteryId}`, build,
    }),
    difficulty, ...loadout,
  };
  const v41 = new m.V41LiveSession({ initialSession: initialSess, catalog: m.FORMAL_CATALOG_V41 });
  const compiled = v41.getCompiledLoadout();
  m.registerActiveV41SessionForHostV4(v41);
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);

  m.Game.playersCount = 1; m.Game.speedMult = 1; m.Game.paused = false; const gp = slot.gambitPreset || 'balanced';
  m.Game.gambitPreset = gp;
  m.Game.gambits = m.buildDefaultGambitsForMastery(meta.primaryMastery, false, gp);
  m.Stage7Runtime.initStage7();
  for (const g of m.Game.gambits) {
    if (g?.kind === 'anti_affix_ward') { g.enabled = antiAffixEnabled; g.threshold = 72; }
  }
  let maxSingleHit = 0, fullHpOneShot = false, warn45Hit = false, totalIncomingDmg = 0, dotIncomingDmg = 0;
  const c = m.Game.combat = {
    tick: 0, _v46PotionsConsumed: 0,
    hero: { hp: 300, maxHp: 300, mana: 150, maxMana: 150, mp: 150, maxMp: 150, state: 'idle', skillName: '', elapsed: 0, totalF: 10, absorbShield: 0 },
    merc: { hp: 400, maxHp: 400, reviveTicks: 0, elapsed: 0, totalF: 12 },
    belt: trialBeltV46(opts.fixedBelt), enemies: [], recentDmgWindow: [], defenseEvents: [],
    _v46HitObserver: ({ lost, hpBefore, hpAfter, damageSourceKind }) => {
      totalIncomingDmg += lost;
      if (damageSourceKind === 'dot') dotIncomingDmg += lost;
      if (lost > maxSingleHit) maxSingleHit = lost;
      const capHp = Math.max(1, c.hero.maxHp);
      if (lost >= capHp * 0.45) warn45Hit = true;
      if (damageSourceKind !== 'dot' && hpBefore >= capHp * 0.99 && hpAfter <= 0) fullHpOneShot = true;
    },
  };
  let invReason = null;
  const isExpBoss = Boolean(opts.isExpeditionBoss);
  const activeNode = trialNode(m, slot, wpId, level, opts);
  const chronicle = {
    initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => activeNode,
    syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {},
    invalidateOfflineQualification: (r) => { if (!invReason) invReason = r; },
    settleDefeat: () => { if (!invReason) invReason = 'defeat'; },
    isTerrorZoneUnlockedForSlot: () => false,
  };
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'wt0_audit', port: null });
  runtime.syncFromShellSlot(slot);
  runtime.getLiveWorld().rng = m.createRngStreamsV4(seed);
  runtime.syncLoadoutToLiveWorld();
  m.bindShellLiveActionHostV4(chronicle, () => runtime);
  m.spawnZoneWaveV4(chronicle, runtime);
  const h0 = m.getHeroAggregatedStats();
  c.hero.hp = c.hero.maxHp = Math.round(h0.maxHp);
  c.hero.mana = c.hero.mp = c.hero.maxMana = Math.round(h0.maxMana);
  c.merc.hp = c.merc.maxHp = Math.round(m.getMercAggregatedStats().maxHp);
  const w0 = runtime.getLiveWorld();
  w0.hero.life = c.hero.hp; w0.hero.maxLife = c.hero.maxHp; w0.hero.mana = c.hero.mana; w0.hero.maxMana = c.hero.maxMana;
  const immuneElems = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'].filter((_, idx) =>
    idx > 0 && c.enemies.some((e) => (e.resistances?.[idx] ?? 0) >= 100));
  const { wavesCleared, curWaveNum, frames, maxSingleFrameLoss, mercAliveFrames } = driveWaveLoopV46(m, {
    slot, v41, chronicle, runtime, c, level, isExpBoss, targetWaves,
    maxFrames: opts.maxFrames ?? 18000, getInv: () => invReason,
  });
  if (opts.fixedBelt) assert.ok(c._v46PotionsConsumed <= 12, 'WT0 fixed belt exceeded 12 potions');
  const passed = !invReason && wavesCleared >= targetWaves;
  return {
    passed, failReason: invReason ?? (wavesCleared < targetWaves ? 'timeout' : 'none'),
    deathWave: passed ? null : Math.min(targetWaves, curWaveNum), frames,
    initMaxHp: Math.round(h0.maxHp),
    gearRes: compiled.effectiveResistances.slice(1, 5), gearPhysDr: +(compiled.physDrPct * 100).toFixed(1),
    panelRes: (h0.v41Res ?? [0, 0, 0, 0, 0, 0]).slice(1, 5), panelPhysDr: +((h0.v41PhysDr ?? 0) * 100).toFixed(1),
    sunderElem: meta.mainElem, immuneElems, naturalDefenseZh: NATURAL_DEF_NOTES[pm.masteryId] ?? '基础闪避/药水',
    maxSingleHit: +maxSingleHit.toFixed(1), maxSingleFrameLoss: +maxSingleFrameLoss.toFixed(1),
    fullHpOneShot, warn45Hit, potionsUsed: c._v46PotionsConsumed || 0,
    dotDamageSharePct: totalIncomingDmg > 0 ? +((dotIncomingDmg / totalIncomingDmg) * 100).toFixed(1) : 0,
    mercSurvivalPct: frames > 0 ? +((mercAliveFrames / frames) * 100).toFixed(1) : 100,
  };
}

export function runStratifiedAndBossSurvivalV46(m) {
  const nmRows = [], wt3Rows = [], bossRows = [];
  for (const pm of m.V4_PRIMARY_MASTERIES) {
    const nm = runSingle15WaveTrialV46(m, pm, 'L', 0x20264611, 'compliant', { level: 45, difficulty: 'nightmare', wpId: 'wp_a2_arcane', targetWaves: 5 });
    const wt3 = runSingle15WaveTrialV46(m, pm, 'L', 0x20264622, 'compliant', { level: 85, difficulty: 'hell', tormentTier: 3, wpId: 'wp_a1_countess', targetWaves: 5 });
    assert.equal(nm.passed && !nm.fullHpOneShot, true, `Lv.45 NM survival failed for ${pm.masteryId}`);
    assert.equal(wt3.fullHpOneShot, false, `Lv.85 WT3 full-HP one-shot detected on ${pm.masteryId}`);
    nmRows.push({ masteryId: pm.masteryId, passed: nm.passed, frames: nm.frames, maxHit: nm.maxSingleHit, dotSharePct: nm.dotDamageSharePct });
    wt3Rows.push({ masteryId: pm.masteryId, passed: wt3.passed, frames: wt3.frames, maxHit: wt3.maxSingleHit, dotSharePct: wt3.dotDamageSharePct });
  }
  const bossSpecs = [
    { label: '噩梦A5·巴尔', diff: 'nightmare', lvl: 58, act: 5 },
    { label: '地狱A1·安达利尔', diff: 'hell', lvl: 80, act: 1 },
    { label: '地狱A2·督瑞尔', diff: 'hell', lvl: 80, act: 2 },
    { label: '地狱A3·墨菲斯托', diff: 'hell', lvl: 84, act: 3 },
    { label: '地狱A4·恐惧魔君', diff: 'hell', lvl: 85, act: 4 },
    { label: '地狱A5·巴尔', diff: 'hell', lvl: 85, act: 5 },
  ];
  for (const bs of bossSpecs) {
    let passed = 0;
    for (const mid of ['1A', '2C', '4A', '5C', '6C', '8C']) {
      const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === mid);
      const r = runSingle15WaveTrialV46(m, pm, 'L', 0x20264633, 'compliant', {
        level: bs.lvl, difficulty: bs.diff, isExpeditionBoss: true, bossAct: bs.act, bossAreaLvl: bs.lvl, bossName: bs.label, targetWaves: 1,
      });
      if (r.passed) passed++;
      assert.equal(r.fullHpOneShot, false, `Boss full-HP one-shot on ${bs.label} (${mid})`);
    }
    assert.equal(passed, 6, `Campaign boss ${bs.label} failed: ${passed}/6`);
    bossRows.push({ boss: bs.label, difficulty: bs.diff, level: bs.lvl, passed, total: 6 });
  }
  return { nmRows, wt3Rows, bossRows };
}
