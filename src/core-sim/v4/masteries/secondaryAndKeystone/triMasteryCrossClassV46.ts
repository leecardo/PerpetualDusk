/**
 * PerpetualDusk V4.6 (M04) · 9 Themes / 12 Benchmark Cross-Class Directions Runtime
 * Implements Spec §6 verbatim (`4B->6C`, `2C->8C`, `1A->5C`, `1B->5C`, `5C->2A`, `5C->8C`,
 * `6C->4A`, `7A->2C`, `7B->2C`, `3B->2C`, `5B->6C`, `8B->5C`) with root-action counting,
 * hold-during-ICD semantics, solo-boss fallbacks, and zero forced inheritance binding.
 * Strictly <= 380 lines under `masteries/` to satisfy the <= 400-line hygiene rule.
 */

import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/battleWorld.js';
import { applySecondaryDamageV4, resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameAilmentAndDefenseV43.js';
import { read2CDoomTargetSnapshotV46 } from '../c2_necromancer/curseHex2C.js';
import { refundHeroManaWithLedgerV44 } from '../tacticalSlotMilestonesV44.js';
import {
  cleanseHeroAndMercDotsEachKindV46,
  cleanseHeroMostDangerousDotsV46,
  resolveEnemyHexSummaryV46,
} from '../triMasteryStatusHelpersV46.js';

export const BENCHMARK_12_DEFAULT_INH_V46: Readonly<Record<string, string>> = Object.freeze({
  '4B->6C': '6c_inh_fade_ward',
  '2C->8C': '8c_inh_focus_order',
  '1A->5C': '5c_inh_wrath_aura',
  '1B->5C': '5c_inh_wrath_aura',
  '5C->2A': '2a_inh_undead',
  '5C->8C': '8c_inh_pack_mend',
  '6C->4A': '4a_inh_dual_sync',
  '7A->2C': '2c_inh_auto_hex',
  '7B->2C': '2c_inh_auto_hex',
  '3B->2C': '2c_inh_auto_hex',
  '5B->6C': '6c_inh_fade_ward',
  '8B->5C': '5c_inh_cleansing_aura',
});

const LAST_ROOT_BY_HERO_V46 = new WeakMap<SimBattleWorldV4['hero'], string>();

export function isTriMasteryBenchmark12PairV46(pri: string, sec: string | undefined): boolean {
  if (!sec) return false;
  return Boolean(BENCHMARK_12_DEFAULT_INH_V46[`${pri}->${sec}`]);
}

function getCrossState(w: SimBattleWorldV4): Record<string, number> {
  if (!w.hero.triCrossStateV46) w.hero.triCrossStateV46 = { icdEnd: 0, cnt: 0 };
  return w.hero.triCrossStateV46;
}

function computeKScaleV46(pools: EvaluatedSkillPoolsV4): number {
  return 1 + 0.025 * pools.effectiveSecondaryColumns.k + 0.012 * pools.effectiveSecondaryColumns.r;
}

export function computeBenchmarkRawV46(
  w: SimBattleWorldV4,
  effLv: number,
  elem: ElementV4,
  kScale: number,
  coeff: number,
): number {
  const inc = Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[elem]] ?? 0);
  return Math.round((22 + 3.0 * w.build.level + 3.2 * effLv) * coeff * (1 + inc) * kScale);
}

function resolveHandPhysV46(w: SimBattleWorldV4, hand: 'main' | 'off' | undefined): number {
  if (hand === 'off') {
    return (w.hero.weaponOffPhys + (w.hero.weaponOffLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.weaponOffLocalEd ?? 0));
  }
  return (w.hero.weaponMainPhys + (w.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.weaponMainLocalEd ?? 0));
}

function resolveShieldPhysV46(w: SimBattleWorldV4): number {
  return (w.hero.equippedShieldPhys + (w.hero.shieldFlat?.[0] ?? 0)) * (1 + Math.max(0, w.hero.equippedShieldLocalEd ?? 0));
}

function tryAdvanceRootCountAndFireV46(
  w: SimBattleWorldV4,
  rootId: string,
  threshold: number,
  icdFrames: number,
): boolean {
  const st = getCrossState(w);
  const prevRoot = LAST_ROOT_BY_HERO_V46.get(w.hero);
  if (prevRoot !== rootId) {
    LAST_ROOT_BY_HERO_V46.set(w.hero, rootId);
    st.cnt = Math.min(threshold, (st.cnt ?? 0) + 1);
  }
  if ((st.cnt ?? 0) >= threshold && w.frame >= (st.icdEnd ?? 0)) {
    st.cnt = 0;
    st.icdEnd = w.frame + icdFrames;
    w.keystoneState.firedCount += 1;
    return true;
  }
  return false;
}

function tryFireSingleRootWithIcdV46(w: SimBattleWorldV4, rootId: string, icdFrames: number): boolean {
  const st = getCrossState(w);
  if (LAST_ROOT_BY_HERO_V46.get(w.hero) === rootId) return false;
  if (w.frame < (st.icdEnd ?? 0)) return false;
  LAST_ROOT_BY_HERO_V46.set(w.hero, rootId);
  st.icdEnd = w.frame + icdFrames;
  w.keystoneState.firedCount += 1;
  return true;
}

function pushKeystoneEventV46(
  w: SimBattleWorldV4,
  events: CombatEventV4[],
  rootId: string,
  targetId: string,
  detail: string,
): void {
  events.push({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    rootId,
    parentEventId: null,
    kind: 'trigger_evaluated',
    actorId: 'hero',
    targetId,
    detail,
  });
}

export function stepTriMasteryCrossClassFrameV46(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): void {
  const isArchmageHymn =
    w.build.secondary.kind === 'dual_class' &&
    pools.keystoneActive &&
    (w.build.primaryMasteryId === '1A' || w.build.primaryMasteryId === '1B') &&
    w.build.secondary.secondaryMasteryId === '5C';
  w.hero.burnShieldDrainMult = isArchmageHymn && w.hero.reservedMana > 0 ? 1.15 : 1.25;
}

function handle4B6CHit(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'tags' | 'rootId' | 'activeHand' | 'committedStartupPaid'>,
  target: SimEnemyEntityV4,
  hadDualBeforeHit: boolean,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot === 'P') {
    const pKey = `p:${act.rootId}`;
    if (LAST_ROOT_BY_HERO_V46.get(w.hero) === pKey) return;
    LAST_ROOT_BY_HERO_V46.set(w.hero, pKey);
    const handPhys = resolveHandPhysV46(w, act.activeHand);
    const slvlP = Math.max(1, pools.effectiveSlotLevels.P);
    target.ailments.push({
      instanceId: `4b6c_poison_${w.frame}_${w.nextEventSeq++}`,
      element: 'poison',
      unamplifiedBasePerSec: (16 + 1.6 * w.build.level + 1.7 * slvlP + 0.15 * handPhys) * kScale,
      remainingFrames: 100,
      dotMultiplier: 1.0,
    });
    return;
  }
  const paidLife = act.committedStartupPaid ?? 0;
  if (act.slot !== 'Q' || !act.tags.includes('life_paid_ok') || paidLife <= 0 || !hadDualBeforeHit) return;
  if (!tryFireSingleRootWithIcdV46(w, act.rootId, 20)) return;
  const paidRatio = Math.max(0, paidLife / Math.max(1, w.hero.maxLife));
  const raw = computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'poison', kScale, 0.95 + 0.25 * paidRatio);
  applySecondaryDamageV4(w, target, raw, 'poison', w.hero.sourcePenetration);
  w.hero.temp4B6CDefenseEndFrameV46 = w.frame + 100;
  pushKeystoneEventV46(w, events, act.rootId, target.id, 'keystone_4b_6c_bloodshadow_artery');
}

function handle2C8CHit(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'rootId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot !== 'Q') return;
  const snap = read2CDoomTargetSnapshotV46(w, act.rootId, target.id);
  const n = snap ? snap.count : resolveEnemyHexSummaryV46(w.frame, target).count;
  if (n <= 0 || !tryFireSingleRootWithIcdV46(w, act.rootId, 22)) return;
  const raw = computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'poison', kScale, 0.82 + 0.16 * n);
  applySecondaryDamageV4(w, target, raw, 'poison', w.hero.sourcePenetration);
  const extIds = target.extendedBy2C8CPoisonIds ?? [];
  const freshPrefix = `2c_doom_poison_${w.frame}_`;
  target.ailments = target.ailments.map((ail) => {
    if (ail.element !== 'poison' || ail.remainingFrames <= 0 || ail.instanceId.startsWith(freshPrefix) || extIds.includes(ail.instanceId)) {
      return ail;
    }
    extIds.push(ail.instanceId);
    return { ...ail, remainingFrames: ail.remainingFrames + 35 };
  });
  target.extendedBy2C8CPoisonIds = extIds;
  pushKeystoneEventV46(w, events, act.rootId, target.id, 'keystone_2c_8c_blight_hexmaster');
}

function handle5C2AOr8CHit(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  sec: '2A' | '8C',
  act: Pick<ActiveActionInstanceV4, 'slot' | 'rootId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot !== 'Q' || !tryFireSingleRootWithIcdV46(w, act.rootId, 25)) return;
  const slvlQ = Math.max(1, pools.effectiveSlotLevels.Q);
  const units = w.companions.filter((u) =>
    u.state === 'ACTIVE' && u.life > 0 &&
    (sec === '2A' ? u.category === 'Undead' : u.category === 'Beast' || u.category === 'Mercenary'),
  );
  if (units.length > 0) {
    const totalRaw = computeBenchmarkRawV46(w, slvlQ, 'fire', kScale, Math.min(1.68, 0.56 + 0.28 * units.length));
    const perUnit = totalRaw / units.length;
    for (const u of units) {
      const pen = u.category === 'Mercenary' ? u.sourcePenetration : (u.sourcePenetration ?? w.hero.sourcePenetration);
      const dealt = resolveSubEntityDamageAgainstEnemyV4(w, target, perUnit, 'fire', pen, u.category !== 'Mercenary');
      target.life = Math.max(0, target.life - dealt);
    }
    if (sec === '8C') {
      let lowest = units[0];
      for (const u of units) {
        if (u.life / Math.max(1, u.maxLife) < lowest.life / Math.max(1, lowest.maxLife)) lowest = u;
      }
      lowest.life = Math.min(lowest.maxLife, lowest.life + lowest.maxLife * 0.25);
    }
  } else {
    const soloRaw = computeBenchmarkRawV46(w, slvlQ, 'fire', kScale, 0.42);
    applySecondaryDamageV4(w, target, soloRaw, 'fire', w.hero.sourcePenetration);
  }
  pushKeystoneEventV46(w, events, act.rootId, target.id, sec === '2A' ? 'keystone_5c_2a_hymn_undead' : 'keystone_5c_8c_hymn_pack');
}

function handle3B2CHit(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'rootId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.slot !== 'Q' || !tryFireSingleRootWithIcdV46(w, act.rootId, 25)) return;
  const alive = w.enemies.filter((e) => e.life > 0);
  const inRadius = alive.filter((e) => Math.hypot(e.x - target.x, e.y - target.y) <= 4.5);
  const src =
    (target.autoHexInhEndFrame ?? 0) > w.frame
      ? target
      : inRadius.find((e) => (e.autoHexInhEndFrame ?? 0) > w.frame);
  if (src && (src.autoHexInhEndFrame ?? 0) > w.frame) {
    const endF = src.autoHexInhEndFrame!;
    for (const nb of inRadius) {
      if (nb.id !== src.id && (nb.autoHexInhEndFrame ?? 0) < endF) {
        nb.autoHexInhEndFrame = endF;
        nb.autoHexInhStripPct = src.autoHexInhStripPct ?? 6;
        nb.autoHexInhAtkRed = src.autoHexInhAtkRed ?? 0.06;
      }
    }
  }
  const hasHex = (e: SimEnemyEntityV4) =>
    (e.autoHexInhEndFrame ?? 0) > w.frame || Boolean(e.hexBrandsV46?.some((b) => b.endFrame > w.frame));
  const brandedCount = alive.length === 1 ? (hasHex(target) ? 3 : 0) : Math.min(4, inRadius.filter(hasHex).length);
  const raw = computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'magic', kScale, 0.78 + 0.14 * brandedCount);
  applySecondaryDamageV4(w, target, raw, 'magic', w.hero.sourcePenetration);
  refundHeroManaWithLedgerV44(w, 6, 'keystone_3b_2c');
  pushKeystoneEventV46(w, events, act.rootId, target.id, 'keystone_3b_2c_abyssal_singularity');
}

function handle8B5CHit(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'baseKind' | 'rootId'>,
  target: SimEnemyEntityV4,
  kScale: number,
  events: CombatEventV4[],
): void {
  if (act.baseKind !== 'C') return;
  if (pools.activeBranch !== 'R') {
    if (act.slot !== 'P' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 3, 20)) return;
    const raw = computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.P), 'light', kScale, 0.88);
    const bounceOthers = w.enemies
      .filter((e) => e.id !== target.id && e.life > 0)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, 2);
    for (const t of [target, ...bounceOthers]) {
      applySecondaryDamageV4(w, t, raw, 'light', w.hero.sourcePenetration);
    }
    pushKeystoneEventV46(w, events, act.rootId, target.id, 'keystone_8b_5c_sacred_wolf_arc');
    return;
  }
  if (act.slot !== 'Q' || !tryFireSingleRootWithIcdV46(w, act.rootId, 20)) return;
  const raw = computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'fire', kScale, 1.08);
  applySecondaryDamageV4(w, target, raw, 'fire', w.hero.sourcePenetration);
  const bleedCleanse = cleanseHeroAndMercDotsEachKindV46(w.hero.enemyStatusV46, 1, false, ['bleed']);
  if (bleedCleanse.heroRemoved > 0) {
    w.hero.enemyStatusV46 = bleedCleanse.nextState;
  } else {
    w.hero.enemyStatusV46 = cleanseHeroAndMercDotsEachKindV46(w.hero.enemyStatusV46, 1, false, ['burn']).nextState;
  }
  pushKeystoneEventV46(w, events, act.rootId, target.id, 'keystone_8b_5c_sacred_bear_slam');
}

export function onTriMasteryCrossClassBlockReactionV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  attacker: SimEnemyEntityV4,
  events: CombatEventV4[],
): boolean {
  if (
    w.build.secondary.kind !== 'dual_class' ||
    !pools.keystoneActive ||
    w.build.primaryMasteryId !== '5B' ||
    w.build.secondary.secondaryMasteryId !== '6C' ||
    attacker.life <= 0
  ) {
    return false;
  }
  const st = getCrossState(w);
  if (w.frame < (st.icdEnd ?? 0)) return false;
  st.cnt = 0;
  st.icdEnd = w.frame + 18;
  w.keystoneState.icdEndFrame = w.frame + 18;
  w.keystoneState.firedCount += 1;
  const kScale = computeKScaleV46(pools);
  const effT = Math.max(1, pools.effectiveSlotLevels.T);
  const raw = computeBenchmarkRawV46(w, effT, 'poison', kScale, 0.68) + Math.round(0.45 * resolveShieldPhysV46(w));
  applySecondaryDamageV4(w, attacker, raw, 'poison', w.hero.sourcePenetration);
  pushKeystoneEventV46(w, events, `def_${w.frame}`, attacker.id, 'keystone_5b_6c_shadow_aegis_block');
  return true;
}

export function onTriMasteryCrossClassEffectiveHitV46(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'skillId' | 'baseKind' | 'tags' | 'rootId' | 'actorId' | 'activeHand' | 'nativeElement' | 'committedStartupPaid'>,
  target: SimEnemyEntityV4,
  hadDualBeforeHit: boolean,
  events: CombatEventV4[],
): void {
  if (w.build.secondary.kind !== 'dual_class' || !pools.keystoneActive || target.life <= 0) return;
  if (act.actorId !== 'hero' || act.tags.includes('inherited_tactic')) return;
  const pri = w.build.primaryMasteryId;
  const sec = w.build.secondary.secondaryMasteryId;
  if (!isTriMasteryBenchmark12PairV46(pri, sec)) return;
  const kScale = computeKScaleV46(pools);
  const mainTgt = w.enemies.find((e) => e.life > 0) ?? target;

  if (pri === '4B' && sec === '6C') return handle4B6CHit(w, pools, act, target, hadDualBeforeHit, kScale, events);
  if (pri === '2C' && sec === '8C') return handle2C8CHit(w, pools, act, target, kScale, events);
  if ((pri === '1A' || pri === '1B') && sec === '5C') {
    if (act.slot !== 'Q' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 2, 25)) return;
    const elem: ElementV4 = pri === '1A' ? 'light' : act.nativeElement;
    applySecondaryDamageV4(w, mainTgt, computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), elem, kScale, 1.05), elem, w.hero.sourcePenetration);
    w.hero.enemyStatusV46 = cleanseHeroMostDangerousDotsV46(w.hero.enemyStatusV46, 1).nextState;
    pushKeystoneEventV46(w, events, act.rootId, mainTgt.id, pri === '1A' ? 'keystone_1a_5c_hymn_archmage' : 'keystone_1b_5c_hymn_evoker');
    return;
  }
  if (pri === '5C' && (sec === '2A' || sec === '8C')) return handle5C2AOr8CHit(w, pools, sec, act, mainTgt, kScale, events);
  if (pri === '6C' && sec === '4A') {
    if (act.slot !== 'P' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 4, 18)) return;
    const slvlP = Math.max(1, pools.effectiveSlotLevels.P);
    applySecondaryDamageV4(w, mainTgt, computeBenchmarkRawV46(w, slvlP, 'phys', kScale, 0.72) + Math.round(0.55 * resolveHandPhysV46(w, 'main')), 'phys', w.hero.sourcePenetration);
    if (w.hero.dualWieldWeapons) {
      applySecondaryDamageV4(w, mainTgt, computeBenchmarkRawV46(w, slvlP, 'poison', kScale, 0.72) + Math.round(0.55 * resolveHandPhysV46(w, 'off')), 'poison', w.hero.sourcePenetration);
    }
    refundHeroManaWithLedgerV44(w, 12, 'keystone_6c_4a');
    w.hero.tempParryBonusPctV46 = 10;
    w.hero.tempParryBonusEndFrameV46 = w.frame + 75;
    pushKeystoneEventV46(w, events, act.rootId, mainTgt.id, 'keystone_6c_4a_asura_twin_shadow');
    return;
  }
  if (pri === '7A' && sec === '2C') {
    if (act.skillId !== '7a_skyfeather_volley' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 3, 20)) return;
    applySecondaryDamageV4(w, mainTgt, computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'magic', kScale, 0.96), 'magic', w.hero.sourcePenetration);
    w.hero.enemyStatusV46 = cleanseHeroAndMercDotsEachKindV46(w.hero.enemyStatusV46, 1, false, ['frostbite']).nextState;
    pushKeystoneEventV46(w, events, act.rootId, mainTgt.id, 'keystone_7a_2c_hex_skyfeather');
    return;
  }
  if (pri === '7B' && sec === '2C') {
    if (act.skillId !== '7b_fission_hurl' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 2, 20)) return;
    applySecondaryDamageV4(w, mainTgt, computeBenchmarkRawV46(w, Math.max(1, pools.effectiveSlotLevels.Q), 'magic', kScale, 0.96), 'magic', w.hero.sourcePenetration);
    w.hero.enemyStatusV46 = cleanseHeroAndMercDotsEachKindV46(w.hero.enemyStatusV46, 1, false, ['frostbite']).nextState;
    pushKeystoneEventV46(w, events, act.rootId, mainTgt.id, 'keystone_7b_2c_hex_fission');
    return;
  }
  if (pri === '3B' && sec === '2C') return handle3B2CHit(w, pools, act, target, kScale, events);
  if (pri === '5B' && sec === '6C') {
    if (act.slot !== 'Q' || !tryAdvanceRootCountAndFireV46(w, act.rootId, 2, 18)) return;
    const effT = Math.max(1, pools.effectiveSlotLevels.T);
    const raw = computeBenchmarkRawV46(w, effT, 'poison', kScale, 0.68) + Math.round(0.45 * resolveShieldPhysV46(w));
    applySecondaryDamageV4(w, mainTgt, raw, 'poison', w.hero.sourcePenetration);
    pushKeystoneEventV46(w, events, act.rootId, mainTgt.id, 'keystone_5b_6c_shadow_aegis_verdict');
    return;
  }
  if (pri === '8B' && sec === '5C') handle8B5CHit(w, pools, act, mainTgt, kScale, events);
}
