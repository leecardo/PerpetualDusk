/**
 * PerpetualDusk v4.9.1 · M00 Frozen Combat & Loot Fixtures, Loadout Templates & Reachability Audit
 * Strictly enforces check_v4_code_hygiene.mjs (<=500 lines, fn <=90 lines, nesting <=4).
 */
import assert from 'node:assert/strict';
import { getMasteryUiMeta, buildTierLoadoutForMastery } from '../v41/balance_loadout_presets.mjs';
import {
  buildSurvivalHeroAndSlotV46,
  buildPairedLoadoutV46,
} from '../v46/_m07Wt0LoadoutHelpersV46.mjs';

export function combatSeedsV491(n, holdout = false) {
  const base = holdout ? 0x20269900 : 0x20264600;
  return Array.from({ length: n }, (_, i) => (base + i * 0x9e37) >>> 0);
}

export function lootFixedSeedsV491(n, holdout = false) {
  const base = holdout ? 950000 : 910000;
  return Array.from({ length: n }, (_, i) => base + i);
}

export function lootCampaignSeedsV491(n, holdout = false) {
  const base = holdout ? 970000 : 930000;
  return Array.from({ length: n }, (_, i) => base + i);
}

const CARRIERS_V491 = Object.freeze({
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

const ATTACK_SUSTAIN_MASTERIES = new Set(['4A', '4B', '4C', '5B', '6B', '6C', '7A', '7B']);

function mkAffixV491(m, base, affixId, tier, ratio = 0.9, maxReqLevel = Infinity) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  if (!fam || !fam.allowedCategories.includes(base.category)) {
    throw new Error(`Illegal affix ${affixId} on ${base?.baseId} (${base?.category})`);
  }
  let idx = Math.max(0, Math.min(fam.tierRanges.length - 1, tier - 1));
  if (maxReqLevel < 80) {
    while (idx >= 0 && fam.tierReqLevels[idx] > maxReqLevel) idx -= 1;
    if (idx < 0) return null;
  }
  const [lo, hi] = fam.tierRanges[idx];
  const scalar = m.quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return {
    affixId: fam.affixId, scope: fam.scope, tier: idx + 1, reqLevel: fam.tierReqLevels[idx],
    payload: fam.buildPayload(scalar), _slotType: fam.slotType, _mutex: fam.mutexGroup,
  };
}

function normalizeStageSocketsV491(m, sockets, itemLevel) {
  if (itemLevel >= 80) return sockets;
  const out = [];
  for (const s of sockets) {
    if (s.kind === 'rune') {
      const rDef = m.ALL_24_RUNES_V41?.find((r) => r.runeId === s.runeId);
      if (!rDef || rDef.reqLevel <= itemLevel) out.push(s);
    } else if (s.kind === 'gem' && typeof s.gemId === 'string') {
      const grade = itemLevel >= 52 ? 'g3' : itemLevel >= 22 ? 'g2' : 'g1';
      out.push({ kind: 'gem', gemId: s.gemId.replace(/_g[1234]$/, `_${grade}`) });
    } else {
      out.push(s);
    }
  }
  return out;
}

export function mkLegalRareV491(m, baseId, uid, affixSpecs, itemLevel, sockets = []) {
  let base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  if (!base) throw new Error(`Unknown base ${baseId}`);
  if (itemLevel < 80 && base.reqLevel > itemLevel) {
    const stem = baseId.replace(/_(eli|exc|norm)$/, '');
    for (const fb of ['exc', 'norm']) {
      const cand = m.FORMAL_CATALOG_V41.getBaseById(`${stem}_${fb}`);
      if (cand && (cand.reqLevel <= itemLevel || fb === 'norm')) { base = cand; break; }
    }
  }
  const affixes = affixSpecs.map(([id, tier, ratio]) => mkAffixV491(m, base, id, tier, ratio ?? 0.9, itemLevel)).filter(Boolean);
  const pCnt = affixes.filter((a) => a._slotType === 'prefix').length;
  const sCnt = affixes.filter((a) => a._slotType === 'suffix').length;
  if (pCnt > 2 || sCnt > 2) throw new Error(`Prefix/suffix overflow on ${uid}: P=${pCnt}, S=${sCnt}`);
  const mtx = new Set();
  for (const a of affixes) {
    if (mtx.has(a._mutex)) throw new Error(`Duplicate mutex ${a._mutex} on ${uid}`);
    mtx.add(a._mutex);
  }
  const maxSoc = m.computeAllowedMaxSocketsV41(base, 'rare');
  const trimmedSockets = normalizeStageSocketsV491(m, sockets, itemLevel).slice(0, maxSoc);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare',
    itemLevel: Math.max(itemLevel, base.reqLevel), maxSockets: base.maxSockets, sockets: trimmedSockets,
    activeRunewordId: null, remainingFp: base.initialFpMin, maxInitialFp: base.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affixes.map(({ _slotType, _mutex, ...rest }) => rest),
    totalGoldInvested: base.vendorBuyGold, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
}

function spellAffixesForMastery(mid) {
  if (['2B', '2C', '3A', '3B'].includes(mid)) return ['v41_aff_caster_spell_flat_arcane', 'v41_aff_caster_arcane_decay_inc'];
  if (['2A', '8A'].includes(mid)) return ['v43_aff_caster_spell_flat_phys', 'v43_aff_caster_phys_mastery'];
  return ['v41_aff_caster_spell_flat_tri', 'v41_aff_caster_elem_tri_inc'];
}

function penAffixForElem(el) {
  if (el === 'fire') return 'v41_aff_pen_fire';
  if (el === 'cold') return 'v41_aff_pen_cold';
  if (el === 'light') return 'v41_aff_pen_light';
  return 'v41_aff_pen_magic_poison';
}

function sunderResAffix(el) {
  if (el === 'cold') return 'v41_aff_core_res_cold';
  if (el === 'light') return 'v41_aff_core_res_light';
  if (el === 'poison') return 'v41_aff_core_res_poison';
  return 'v41_aff_core_res_fire';
}

function buildSustainMercAndSatchel(m, pm, flags, level, difficulty, sunderEl) {
  const { keepRes, keepHpSustain, keepManaSustain, isAtk } = flags;
  const suf = level >= 85 ? 'eli' : level <= 50 ? 'norm' : 'exc';
  const mTier = level >= 85 ? 4 : 3;
  const wepSpecs = [['v41_aff_local_wep_ed', mTier], ['v41_aff_local_wep_ias', mTier]];
  const hlmSpecs = keepRes
    ? [['v41_aff_core_max_life', mTier], ['v41_aff_loop_phys_dr', mTier], ['v41_aff_core_res_fire', 4], ['v41_aff_core_res_light', 4]]
    : [['v41_aff_core_max_life', 2], ['v41_aff_core_res_fire', 2]];
  const armSpecs = keepRes
    ? [['v41_aff_core_max_life', mTier], ['v41_aff_core_res_all_elem', 4], ['v41_aff_core_res_cold', 4], ['v41_aff_core_res_poison', 4]]
    : [['v41_aff_core_max_life', 2], ['v41_aff_core_res_cold', 2]];
  const mercEquippedBySlot = {
    mercWeapon: mkLegalRareV491(m, `v41_base_08_halberd_${suf}`, 'v491_mw', wepSpecs, level),
    mercHelm: mkLegalRareV491(m, `v41_base_24_helm_heavy_${suf}`, 'v491_mh', hlmSpecs, level),
    mercArmor: mkLegalRareV491(m, `v41_base_26_body_armor_${suf}`, 'v491_ma', armSpecs, level),
  };
  const relics = difficulty === 'hell' ? [m.instantiateSunderRelicV41(sunderEl, `v491_snd_${pm.masteryId}`)] : [];
  if (keepRes) {
    relics.push(
      m.instantiateRelicByDefIdV41('v41_relic_grand_prismatic', 'v491_gp1'),
      m.instantiateRelicByDefIdV41('v41_relic_grand_prismatic', 'v491_gp2'),
    );
    if (level >= 85) {
      const sRelic = !isAtk && keepManaSustain ? 'v41_relic_small_meditation'
        : keepHpSustain ? 'v46_relic_small_staunch' : 'v41_relic_small_ward';
      relics.push(
        m.instantiateRelicByDefIdV41(sRelic, 'v491_sr1'),
        m.instantiateRelicByDefIdV41(sRelic, 'v491_sr2'),
        m.instantiateRelicByDefIdV41('v41_relic_small_ward', 'v491_sr3'),
      );
    }
  }
  const legalRelics = level >= 80 ? relics : relics.filter((rel) => {
    const def = m.ALL_RELIC_DEFINITIONS_V41?.find((r) => r.relicDefId === rel.relicDefId);
    return !def || def.reqLevel <= level;
  });
  return {
    mercEquippedBySlot,
    relicSatchel: { capacity: 9, unlockedCapacity: level >= 85 ? 9 : 6, equippedRelics: legalRelics },
  };
}

function buildNewOffHandV491(m, pm, tpl, suf, level, flags, sunderEl, mhSpecs) {
  if (!tpl.oh) return undefined;
  const { keepRes, keepHpSustain, keepManaSustain, tLife, tWep, tCast, tRes } = flags;
  const ohBase = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.oh}_${suf}`);
  const [, spellInc] = spellAffixesForMastery(pm.masteryId);
  if (ohBase.category.includes('shield')) {
    const drOrRes = ohBase.category === 'tower_shield' ? 'v41_aff_loop_phys_dr' : 'v41_aff_core_res_all_elem';
    const specs = keepRes
      ? [['v41_aff_local_shield_ed', tWep], [drOrRes, tRes], ['v41_aff_local_shield_block', tRes], [keepHpSustain ? 'v41_aff_core_life_regen' : 'v46_aff_dot_mitigation', tRes]]
      : [['v41_aff_local_shield_ed', tWep]];
    const soc = keepHpSustain ? [{ kind: 'gem', gemId: 'gem_ruby_g3' }] : [];
    return mkLegalRareV491(m, `${tpl.oh}_${suf}`, 'v491_oh', specs, level, soc);
  }
  if (ohBase.category === 'caster_focus') {
    const p1 = level >= 85 ? penAffixForElem(sunderEl) : 'v41_aff_loop_slot_q_focus';
    const specs = [
      [p1, tCast],
      [spellInc, tCast],
      ...(keepRes ? [['v41_aff_core_res_fire', tRes]] : []),
      ...(keepManaSustain ? [['v41_aff_core_mana_regen', 4]] : keepRes ? [['v41_aff_core_res_poison', tRes]] : []),
    ];
    const soc = keepManaSustain ? [{ kind: 'rune', runeId: 'R12' }] : [];
    return mkLegalRareV491(m, `${tpl.oh}_${suf}`, 'v491_oh', specs, level, soc);
  }
  if (ohBase.category === 'quiver') {
    const specs = [
      ['v41_aff_core_max_life', tLife],
      ...(keepRes ? [['v41_aff_core_res_fire', tRes]] : []),
      ...(keepManaSustain ? [['v41_aff_sustain_mana_leech', 4]] : keepRes ? [['v41_aff_core_res_poison', tRes]] : []),
    ];
    return mkLegalRareV491(m, `${tpl.oh}_${suf}`, 'v491_oh', specs, level);
  }
  const dualSoc = keepHpSustain ? [{ kind: 'rune', runeId: 'R10' }] : [];
  return mkLegalRareV491(m, `${tpl.oh}_${suf}`, 'v491_oh', mhSpecs, level, dualSoc);
}

export function buildNewSustainLoadoutV491(m, pm, level = 80, difficulty = 'hell', variant = 'new_compliant') {
  const keepRes = variant !== 'only_res_deficit';
  const keepHpSustain = variant !== 'only_hp_sustain_deficit';
  const keepManaSustain = variant !== 'only_mana_sustain_deficit';
  const meta = getMasteryUiMeta(pm.masteryId);
  const tpl = CARRIERS_V491[pm.masteryId] ?? CARRIERS_V491.default;
  const suf = level >= 85 ? 'eli' : level <= 50 ? 'norm' : 'exc';
  const isAtk = ATTACK_SUSTAIN_MASTERIES.has(pm.masteryId);
  const tLife = level >= 85 ? 5 : 3;
  const tWep = level >= 85 ? 4 : 3;
  const tCast = level >= 85 ? 5 : 3;
  const tRes = difficulty === 'hell' ? 5 : 3;
  const sunderEl = meta.mainElem;
  const sRes = sunderResAffix(sunderEl);
  const mhBase = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.mh}_${suf}`);
  const [spellFlat] = spellAffixesForMastery(pm.masteryId);
  const isWepHost = mhBase.socketHostContext === 'W_weapon';
  const mhSpecs = isWepHost
    ? (pm.masteryId === '5C'
        ? [['v46_aff_aura_potency', tCast], ['v41_aff_local_wep_ed', tWep], ['v41_aff_local_wep_ias', tWep], ...(keepHpSustain ? [['v41_aff_sustain_life_on_hit', 4]] : [])]
        : [['v41_aff_local_wep_ed', tWep], ['v41_aff_local_wep_flat_phys', tWep], ['v41_aff_local_wep_ias', tWep], ...(keepHpSustain ? [['v41_aff_sustain_life_leech', 4]] : [])])
    : [
        [spellFlat, tCast],
        [level >= 85 ? penAffixForElem(sunderEl) : (pm.masteryId === '1A' && keepManaSustain ? 'v41_aff_loop_mana_shield' : 'v41_aff_soft_all_primary'), tCast],
        ['v41_aff_loop_global_fcr', tCast],
        ...(keepManaSustain ? [['v41_aff_core_mana_regen', 4]] : []),
      ];
  const mhSoc = isWepHost ? [{ kind: 'rune', runeId: 'R10' }] : (keepManaSustain ? [{ kind: 'gem', gemId: 'gem_sapphire_g3' }] : []);
  const isCrown = m.FORMAL_CATALOG_V41.getBaseById(`${tpl.helm}_${suf}`).category === 'spirit_crown';
  const defRes = tpl.oh === 'v41_base_31_hex_skull' ? [1, 0.5] : [3, 0.55];
  const helmSpecs = pm.masteryId === '8B'
    ? [['v41_aff_body_claw_scale', tWep], ['v41_aff_core_max_life', tLife], ...(keepRes ? [['v41_aff_core_res_fire', tRes], ['v46_aff_curse_resist', tRes]] : [])]
    : [
        ['v41_aff_core_max_life', tLife],
        ...(keepRes ? [[isCrown ? 'v41_aff_core_res_all_elem' : 'v41_aff_loop_phys_dr', tRes], ['v41_aff_core_res_fire', tRes]] : []),
        ...(isCrown && keepManaSustain ? [['v41_aff_core_mana_regen', 4]] : keepRes ? [['v46_aff_curse_resist', tRes]] : []),
      ];
  const bodySpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_loop_phys_dr', tRes], ['v41_aff_core_res_cold', tRes], [keepHpSustain ? 'v41_aff_core_life_regen' : 'v46_aff_dot_mitigation', tRes]]
    : [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', ...defRes], ...(keepHpSustain ? [['v41_aff_core_life_regen', 4]] : [])];
  const speedAff = isAtk ? 'v41_aff_chase_global_ias' : pm.masteryId === '6A' ? 'v41_aff_con_deploy_speed' : 'v41_aff_loop_global_fcr';
  const gloveSpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_flat_armor', tRes], [speedAff, tCast], ['v41_aff_core_res_light', tRes]]
    : [['v41_aff_core_max_life', tLife], [speedAff, tCast], ...(isAtk && keepHpSustain ? [['v41_aff_sustain_life_on_hit', 4]] : [])];
  const isLightBt = `${tpl.boots}_${suf}`.includes('boot_light');
  const bootSpecs = pm.masteryId === '6B'
    ? [['v41_aff_local_boot_ed', tWep], ['v41_aff_core_max_life', tLife], ['v41_aff_local_boot_ias', tWep], ...(keepRes ? [['v41_aff_core_res_poison', tRes]] : [])]
    : [['v41_aff_core_max_life', tLife], ...(keepRes ? [['v41_aff_core_flat_armor', tRes], ['v41_aff_core_res_poison', tRes], [isLightBt ? 'v41_aff_loop_dodge' : 'v46_aff_frostbite_ward', tRes]] : [])];
  const beltSustain = isAtk && keepHpSustain ? 'v41_aff_sustain_life_leech' : keepHpSustain ? 'v41_aff_core_life_regen' : 'v46_aff_bleed_poison_short';
  const beltSpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_loop_phys_dr', tRes], [sunderEl === 'fire' ? 'v41_aff_core_res_fire' : 'v46_aff_dot_mitigation', tRes], [beltSustain, 4]]
    : [['v41_aff_core_max_life', tLife], ...(keepHpSustain ? [[beltSustain, 4]] : [])];
  const amuS2 = isAtk && keepManaSustain ? ['v41_aff_sustain_mana_leech', 4] : !isAtk && keepManaSustain ? ['v41_aff_core_mana_regen', 4] : ['v46_aff_dot_mitigation', tRes];
  const amuSpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ...(keepHpSustain ? [['v46_aff_overcap_regen', tRes]] : []), [sRes, tRes], amuS2]
    : [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', ...defRes], ...(keepHpSustain ? [['v41_aff_core_life_regen', 4]] : []), ...(keepManaSustain ? [amuS2] : [])];
  const hasHerald = tpl.oh === 'v41_base_32_herald_shield';
  const rlSpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', tRes], ['v41_aff_core_res_cold', tRes], ['v41_aff_core_res_light', tRes]]
    : [['v41_aff_core_max_life', tLife], ...(hasHerald ? [] : [['v41_aff_core_res_all_elem', ...defRes]])];
  const rrS2 = isAtk && keepHpSustain ? ['v41_aff_sustain_life_leech', 4] : keepHpSustain ? ['v41_aff_core_life_regen', 4] : ['v41_aff_chase_magic_find', 2];
  const rrSpecs = keepRes
    ? [['v41_aff_core_max_life', tLife], ['v41_aff_core_res_all_elem', tRes], [sunderEl === 'poison' ? 'v41_aff_core_res_fire' : 'v41_aff_core_res_poison', tRes], rrS2]
    : [['v41_aff_core_max_life', tLife], ...(['fire', 'cold', 'light', 'poison'].includes(sunderEl) ? [[sRes, 4, 0.75]] : []), ...(keepHpSustain ? [rrS2] : [])];
  const armSoc = keepHpSustain ? [{ kind: 'rune', runeId: 'R11' }, { kind: 'rune', runeId: 'R11' }] : [];
  const hlmSoc = keepRes ? [{ kind: 'gem', gemId: 'gem_bonestone_g3' }] : (keepHpSustain ? [{ kind: 'rune', runeId: 'R11' }] : []);
  const eq = {
    mainHand: mkLegalRareV491(m, `${tpl.mh}_${suf}`, `${variant}_mh`, mhSpecs, level, mhSoc),
    helm: mkLegalRareV491(m, `${tpl.helm}_${suf}`, `${variant}_hlm`, helmSpecs, level, hlmSoc),
    bodyArmor: mkLegalRareV491(m, `v41_base_26_body_armor_${suf}`, `${variant}_bdy`, bodySpecs, level, armSoc),
    gloves: mkLegalRareV491(m, `v41_base_27_gloves_${suf}`, `${variant}_glv`, gloveSpecs, level),
    boots: mkLegalRareV491(m, `${tpl.boots}_${suf}`, `${variant}_bt`, bootSpecs, level),
    belt: mkLegalRareV491(m, `v41_base_28_belt_${suf}`, `${variant}_blt`, beltSpecs, level),
    amulet: mkLegalRareV491(m, `v41_base_29_amulet_${suf}`, `${variant}_amu`, amuSpecs, level),
    ringLeft: mkLegalRareV491(m, `v41_base_30_ring_${suf}`, `${variant}_rl`, rlSpecs, level),
    ringRight: mkLegalRareV491(m, `v41_base_30_ring_${suf}`, `${variant}_rr`, rrSpecs, level),
  };
  const flags = { keepRes, keepHpSustain, keepManaSustain, isAtk, tLife, tWep, tCast, tRes };
  const oh = buildNewOffHandV491(m, pm, tpl, suf, level, flags, sunderEl, mhSpecs);
  if (oh) eq.offHand = oh;
  const tail = buildSustainMercAndSatchel(m, pm, flags, level, difficulty, sunderEl);
  return {
    equippedBySlot: eq,
    mercEquippedBySlot: tail.mercEquippedBySlot,
    relicSatchel: tail.relicSatchel,
    sustainSourcesZh: isAtk ? 'lifeLeech+lifeOnHit+manaLeech+overcapRegen+R11' : 'manaRegen+lifeRegen+overcapRegen+sapphire/R12+R11',
  };
}

export function buildGraduateLoadoutV491(m, pm, branch = 'L', level = 85, difficulty = 'hell') {
  const { build } = buildSurvivalHeroAndSlotV46(m, pm, branch, level, difficulty);
  const meta = getMasteryUiMeta(pm.masteryId);
  const baseNew = buildNewSustainLoadoutV491(m, pm, level, difficulty, 'new_compliant');
  const grad = buildTierLoadoutForMastery(m, pm, 'graduation', build, { includeSunder: difficulty === 'hell', sunderElem: meta.mainElem });
  const eq = { ...baseNew.equippedBySlot };
  for (const slot of ['mainHand', 'helm', 'gloves', 'boots']) {
    const cand = grad.equippedBySlot[slot];
    if (!cand?.catalogRefId) continue;
    if (slot === 'mainHand' && m.FORMAL_CATALOG_V41.getBaseById(cand.baseId)?.twoHanded && eq.offHand) continue;
    const trial = { ...eq, [slot]: cand };
    const errs = m.validateLoadoutHardConstraintsV41({
      heroLevel: level, equippedBySlot: trial, mercEquippedBySlot: baseNew.mercEquippedBySlot,
      relicSatchel: baseNew.relicSatchel, catalog: m.FORMAL_CATALOG_V41, allowDualCrossbows: pm.masteryId === '7A',
    });
    if (errs.length === 0) eq[slot] = cand;
  }
  return {
    equippedBySlot: eq,
    mercEquippedBySlot: baseNew.mercEquippedBySlot,
    relicSatchel: baseNew.relicSatchel,
    sustainSourcesZh: `graduate_catalog+${baseNew.sustainSourcesZh}`,
  };
}

export function resolveTemplateLoadoutV491(m, pm, branch, level, difficulty, group) {
  if (group === 'legacy_compliant' || group === 'compliant') return buildPairedLoadoutV46(m, pm, level, difficulty, 'compliant');
  if (group === 'legacy_deficit' || group === 'deficit') return buildPairedLoadoutV46(m, pm, level, difficulty, 'deficit');
  if (group === 'graduate') return buildGraduateLoadoutV491(m, pm, branch, Math.max(85, level), difficulty);
  return buildNewSustainLoadoutV491(m, pm, level, difficulty, group);
}

export function verifyV491LoadoutTemplates(m) {
  const groups = ['legacy_compliant', 'legacy_deficit', 'new_compliant', 'only_res_deficit', 'only_hp_sustain_deficit', 'only_mana_sustain_deficit', 'graduate'];
  const summary = {};
  for (const pm of m.V4_PRIMARY_MASTERIES) {
    const perGroup = {};
    for (const grp of groups) {
      const lvl = grp === 'graduate' ? 85 : 80;
      const { build } = buildSurvivalHeroAndSlotV46(m, pm, 'L', lvl, 'hell');
      const ld = resolveTemplateLoadoutV491(m, pm, 'L', lvl, 'hell', grp);
      const errs = m.validateLoadoutHardConstraintsV41({
        heroLevel: lvl, equippedBySlot: ld.equippedBySlot, mercEquippedBySlot: ld.mercEquippedBySlot,
        relicSatchel: ld.relicSatchel, catalog: m.FORMAL_CATALOG_V41, allowDualCrossbows: pm.masteryId === '7A',
      });
      assert.equal(errs.length, 0, `${pm.masteryId} ${grp} constraint errors: ${JSON.stringify(errs)}`);
      const snap = m.compileLoadoutToBattleWorldV4({
        build, equippedBySlot: ld.equippedBySlot, mercEquippedBySlot: ld.mercEquippedBySlot,
        relicSatchel: ld.relicSatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'hell',
      });
      assert.equal(snap.heroWear.disabledSlots.length, 0, `${pm.masteryId} ${grp} disabled slots`);
      perGroup[grp] = {
        maxLife: snap.maxLife, maxMana: snap.maxMana,
        res: snap.effectiveResistances.slice(1, 5), physDr: +(snap.physDrPct * 100).toFixed(1),
        leech: snap.lifeLeechPct, loh: snap.lifeOnHit, lifeRegen: +(snap.lifeRegenPerSec + (snap.v46ThreatStats?.overcapRegenApplied ?? 0)).toFixed(1),
        manaRegen: +snap.manaRegenPerSec.toFixed(2), manaLeech: snap.manaLeechPct,
      };
    }
    assert.equal(Math.min(...perGroup.new_compliant.res), 75, `${pm.masteryId} new_compliant must cap 75% res`);
    assert.ok(Math.max(...perGroup.only_res_deficit.res) <= 20, `${pm.masteryId} only_res_deficit res must be <= 20%`);
    summary[pm.masteryId] = perGroup;
  }
  return summary;
}

export function auditCatalogReachabilityV491(m) {
  const cat = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const rankMap = { normal: 1, nightmare: 2, hell: 3, torment: 4 };
  const checkPool = (diff, alvl, isBoss) => {
    const rank = rankMap[diff];
    const maxBaseReq = Math.max(1, alvl + 2);
    return cat.filter((entry) => {
      if (rankMap[entry.minDifficulty] > rank || entry.minAreaLevel > alvl) return false;
      if (!isBoss && entry.rarity === 'monster_infrequent') return false;
      if ((m.getFormalBaseByIdV41(entry.baseId)?.reqLevel ?? 1) > maxBaseReq) return false;
      return entry.fixedAffixIds.every((fid) => (m.getAffixFamilyByIdV41(fid)?.tierReqLevels[0] ?? 1) <= maxBaseReq + 2);
    });
  };
  const wpMiBound = new Set(m.WAYPOINT_HUNT_ZONES_V42.flatMap((w) => w.namedMiCatalogIds));
  const split = (arr) => ({
    total: arr.length,
    unique: arr.filter((x) => x.rarity === 'unique').length,
    set: arr.filter((x) => x.rarity === 'set').length,
    mi: arr.filter((x) => x.rarity === 'monster_infrequent').length,
  });
  return {
    catalogTotal: cat.length,
    normal34Boss: split(checkPool('normal', 34, true)),
    nightmare59Boss: split(checkPool('nightmare', 59, true)),
    hell84MephBoss: split(checkPool('hell', 84, true)),
    hell85BaalBoss: split(checkPool('hell', 85, true)),
    torment95Boss: split(checkPool('torment', 95, true)),
    boundNamedMiCount: wpMiBound.size,
    unboundMiIds: cat.filter((x) => x.rarity === 'monster_infrequent' && !wpMiBound.has(x.catalogId)).map((x) => x.catalogId),
  };
}
