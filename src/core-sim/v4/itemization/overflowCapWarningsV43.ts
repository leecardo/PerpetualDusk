/**
 * PerpetualDusk V4.3 / V4.6 · Cap & Overflow Warning Evaluator for Character Telemetry,
 * Hover Equipment Comparison Cards, and Frame-Floor Marginal Benefit Scoring (Pure Zero-DOM).
 */

import {
  V4_POINT_BUDGET,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type EquipmentInstanceV41,
  type PrimarySlotIdV4,
} from '../contracts/index.js';
import {
  ATTACK_IAS_BREAKPOINTS_V4,
  CAST_FCR_BREAKPOINTS_V4,
  DEPLOY_SPEED_BREAKPOINTS_V4,
  computeAttackFramesV4,
  computeCastFramesV4,
  computeDeployFramesV4,
} from '../foundation/breakpoints.js';
import { UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import { V4_PRIMARY_MASTERIES } from '../masteries/registry.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { collectItemPayloadsV43, extractCarrierLocalSpeedsV43 } from './loadoutCapsAndCarriersV43.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export type CapWarningDomainV43 =
  | 'stage2_conversion'
  | 'speed_fcr'
  | 'speed_ias'
  | 'speed_deploy'
  | 'skill_slot_P'
  | 'skill_slot_Q'
  | 'skill_slot_T'
  | 'skill_slot_U'
  | 'skill_inheritance'
  | 'def_phys_dr'
  | 'def_dodge'
  | 'def_parry'
  | 'def_block'
  | 'def_mana_shield'
  | 'def_resv_eff'
  | 'off_crit'
  | 'def_max_res_fire'
  | 'def_max_res_cold'
  | 'def_max_res_light'
  | 'def_max_res_poison'
  | 'def_max_res_magic';

export interface CapOverflowWarningV43 {
  readonly domain: CapWarningDomainV43;
  readonly labelZh: string;
  readonly effectiveTextZh: string;
  readonly overflowTextZh: string;
  readonly overflowNumeric: number;
  readonly badgeTextZh: string;
}

export interface MasterySpeedCapProfileV43 {
  readonly usesCastFcr: boolean;
  readonly usesAttackIas: boolean;
  readonly usesDeploy: boolean;
  readonly fcrCapPct: number;
  readonly iasCapPct: number;
  readonly deployCapPct: number;
  readonly activeCarrierIasPct: number;
  readonly minCastFrames: number;
  readonly minAttackFrames: number;
  readonly minDeployFrames: number;
  readonly slotFcrCapBySlot: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly slotIasCapBySlot: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly slotDeployCapBySlot: Readonly<Record<PrimarySlotIdV4, number>>;
}

function fmtPctClean(pctVal: number): string {
  const rounded = Math.round(Math.max(0, pctVal) * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function mkWarning(
  domain: CapWarningDomainV43,
  labelZh: string,
  effectiveTextZh: string,
  overflowTextZh: string,
  overflowNumeric: number,
): CapOverflowWarningV43 {
  return Object.freeze({
    domain,
    labelZh,
    effectiveTextZh,
    overflowTextZh,
    overflowNumeric,
    badgeTextZh: `${labelZh}：已达上限 (有效 ${effectiveTextZh} / 溢出 +${overflowTextZh})`,
  });
}

export function resolveCarrierIasForBaseKindV43(
  kind: BaseKindV4,
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41,
  handPolicy: 'avg' | 'min' = 'avg',
): number {
  const sp = extractCarrierLocalSpeedsV43(snap.mainHandCarrier, snap.offHandCarrier, snap.bootCarrier);
  if (kind === 'B') return snap.globalIasPct + sp.shieldLocalIasPct;
  if (kind === 'K') return snap.globalIasPct + sp.bootLocalIasPct;
  if (kind === 'C') return snap.globalIasPct;
  if (kind === 'W') {
    const dual = snap.mainHandCarrier?.actionBaseKind === 'W'
      && snap.offHandCarrier?.actionBaseKind === 'W'
      && (build.primaryMasteryId === '4A' || build.primaryMasteryId === '6B' || build.primaryMasteryId === '6C' || build.primaryMasteryId === '7A' || build.primaryMasteryId === '7B');
    if (dual) {
      const pairLocal = handPolicy === 'min'
        ? Math.min(sp.mainHandLocalIasPct, sp.offHandLocalIasPct)
        : (sp.mainHandLocalIasPct + sp.offHandLocalIasPct) * 0.5;
      return snap.globalIasPct + pairLocal;
    }
    return snap.globalIasPct + sp.mainHandLocalIasPct;
  }
  return 0;
}

export function computeMasterySpeedCapProfileV43(
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41,
): MasterySpeedCapProfileV43 {
  const pm = V4_PRIMARY_MASTERIES.find((m) => m.masteryId === build.primaryMasteryId);
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  const slotFcr: Record<PrimarySlotIdV4, number> = { P: 0, Q: 0, T: 0, U: 0 };
  const slotIas: Record<PrimarySlotIdV4, number> = { P: 0, Q: 0, T: 0, U: 0 };
  const slotDep: Record<PrimarySlotIdV4, number> = { P: 0, Q: 0, T: 0, U: 0 };
  let usesCastFcr = false; let usesAttackIas = false; let usesDeploy = false;
  let fcrCapPct = 0; let iasCapPct = 0; let deployCapPct = 0;
  let minCastFrames = 4; let minAttackFrames = 4; let minDeployFrames = 5;
  let primaryAtkKind: BaseKindV4 = 'W';

  if (pm) {
    for (const s of ['P', 'Q', 'T', 'U'] as const) {
      if (!pools.slotUnlocked[s]) continue;
      const sk = pm.slots[s];
      const kind = (sk.components[0]?.baseKind ?? 'S') as BaseKindV4;
      const cdLocked = sk.baseCooldownFrames >= sk.baseFrames && sk.baseCooldownFrames > 0;
      if (sk.timeDomain === 'construct_deploy') {
        const idx = Math.min(DEPLOY_SPEED_BREAKPOINTS_V4.length - 1, Math.max(0, Math.ceil(sk.baseFrames) - 5));
        slotDep[s] = DEPLOY_SPEED_BREAKPOINTS_V4[idx];
        usesDeploy = true;
        deployCapPct = Math.max(deployCapPct, slotDep[s]);
        minDeployFrames = Math.max(minDeployFrames, computeDeployFramesV4(sk.baseFrames, snap.deploySpeedPct));
      } else if (sk.timeDomain === 'cast_fcr' || (kind === 'S' && !cdLocked && sk.timeDomain !== 'field_or_hammer_period')) {
        const idx = Math.min(CAST_FCR_BREAKPOINTS_V4.length - 1, Math.max(0, Math.ceil(sk.baseFrames) - 4));
        slotFcr[s] = CAST_FCR_BREAKPOINTS_V4[idx];
        if (sk.timeDomain === 'cast_fcr') {
          usesCastFcr = true;
          fcrCapPct = Math.max(fcrCapPct, slotFcr[s]);
          minCastFrames = Math.max(minCastFrames, computeCastFramesV4(sk.baseFrames, snap.globalFcrPct));
        }
      } else if (sk.timeDomain === 'attack_ias' || sk.timeDomain === 'heavy_charge' || (kind !== 'S' && !cdLocked)) {
        const idx = Math.min(ATTACK_IAS_BREAKPOINTS_V4.length - 1, Math.max(0, Math.ceil(sk.baseFrames) - 4));
        slotIas[s] = ATTACK_IAS_BREAKPOINTS_V4[idx];
        if (sk.timeDomain === 'attack_ias' || sk.timeDomain === 'heavy_charge') {
          if (!usesAttackIas) primaryAtkKind = kind;
          usesAttackIas = true;
          iasCapPct = Math.max(iasCapPct, slotIas[s]);
        }
      }
    }
  }
  const activeCarrierIasPct = usesAttackIas ? resolveCarrierIasForBaseKindV43(primaryAtkKind, build, snap, 'min') : 0;
  if (pm && usesAttackIas) {
    for (const s of ['P', 'Q', 'T', 'U'] as const) {
      const sk = pm.slots[s];
      if (pools.slotUnlocked[s] && (sk.timeDomain === 'attack_ias' || sk.timeDomain === 'heavy_charge')) {
        minAttackFrames = Math.max(minAttackFrames, computeAttackFramesV4(sk.baseFrames, activeCarrierIasPct));
      }
    }
  }
  return Object.freeze({
    usesCastFcr, usesAttackIas, usesDeploy,
    fcrCapPct: fcrCapPct || CAST_FCR_BREAKPOINTS_V4[CAST_FCR_BREAKPOINTS_V4.length - 1],
    iasCapPct: iasCapPct || ATTACK_IAS_BREAKPOINTS_V4[ATTACK_IAS_BREAKPOINTS_V4.length - 1],
    deployCapPct: deployCapPct || DEPLOY_SPEED_BREAKPOINTS_V4[DEPLOY_SPEED_BREAKPOINTS_V4.length - 1],
    activeCarrierIasPct, minCastFrames, minAttackFrames, minDeployFrames,
    slotFcrCapBySlot: Object.freeze(slotFcr),
    slotIasCapBySlot: Object.freeze(slotIas),
    slotDeployCapBySlot: Object.freeze(slotDep),
  });
}

export function evaluateLoadoutCapWarningsV43(
  snap: CompiledLoadoutSnapshotV41,
  build: CharacterBuildSpecV4,
): readonly CapOverflowWarningV43[] {
  const ov = snap.overflowTelemetry;
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  const sp = computeMasterySpeedCapProfileV43(build, snap);
  const out: CapOverflowWarningV43[] = [];
  const maxSlvl = V4_POINT_BUDGET.maxEffectiveSkillLevel;

  if (ov.stage2ConversionOverflowRatio > 1e-4) {
    out.push(mkWarning('stage2_conversion', '装备伤害转化', '100%', fmtPctClean(ov.stage2ConversionOverflowRatio * 100), ov.stage2ConversionOverflowRatio));
  }
  if ((sp.usesCastFcr && snap.globalFcrPct >= sp.fcrCapPct) || snap.globalFcrPct > 280) {
    const cap = sp.usesCastFcr ? sp.fcrCapPct : 280;
    const over = Math.max(0, snap.globalFcrPct - cap);
    out.push(mkWarning('speed_fcr', '施法速度(最快上限)', `${cap}%`, fmtPctClean(over), over));
  }
  if (sp.usesAttackIas && sp.activeCarrierIasPct >= sp.iasCapPct) {
    const over = Math.max(0, sp.activeCarrierIasPct - sp.iasCapPct);
    out.push(mkWarning('speed_ias', '攻击速度(最快上限)', `${sp.iasCapPct}%`, fmtPctClean(over), over));
  }
  if ((sp.usesDeploy && snap.deploySpeedPct >= sp.deployCapPct) || snap.deploySpeedPct > 195) {
    const cap = sp.usesDeploy ? sp.deployCapPct : 195;
    const over = Math.max(0, snap.deploySpeedPct - cap);
    out.push(mkWarning('speed_deploy', '机关部署速度(最快上限)', `${cap}%`, fmtPctClean(over), over));
  }
  const slotRoleZh: Readonly<Record<PrimarySlotIdV4, string>> = { P: '起手[6]', Q: '主攻[7]', T: '战术[5]', U: '终极强化[8]' };
  for (const s of ['P', 'Q', 'T', 'U'] as const) {
    if (pools.slotUnlocked[s] && pools.effectiveSlotLevels[s] >= maxSlvl) {
      const over = ov.skillLevelOverflowBySlot[s];
      out.push(mkWarning(`skill_slot_${s}`, `主技能(${slotRoleZh[s]})`, `Lv.${maxSlvl}`, `${over}级`, over));
    }
  }
  if (pools.inheritanceMilestoneTier > 0 && pools.effectiveInheritanceLevel >= maxSlvl) {
    out.push(mkWarning('skill_inheritance', '副系传承技能', `Lv.${maxSlvl}`, `${ov.inheritanceLevelOverflow}级`, ov.inheritanceLevelOverflow));
  }
  if (snap.physDrPct >= 0.50 - 1e-6) {
    out.push(mkWarning('def_phys_dr', '物理减伤', '50%', fmtPctClean(ov.physDrOverflowRatio * 100), ov.physDrOverflowRatio));
  }
  if (snap.dodgeChance >= 0.60 - 1e-6) {
    out.push(mkWarning('def_dodge', '闪避率', '60%', fmtPctClean(ov.dodgeOverflowRatio * 100), ov.dodgeOverflowRatio));
  }
  if (snap.weaponParryChance >= 0.50 - 1e-6) {
    out.push(mkWarning('def_parry', '武器招架', '50%', fmtPctClean(ov.parryOverflowRatio * 100), ov.parryOverflowRatio));
  }
  if (snap.offHandCarrier?.actionBaseKind === 'B' && snap.offHandCarrier.blockChance >= 0.75 - 1e-6) {
    const blkOv = snap.offHandCarrier.blockOverflowRatio ?? 0;
    out.push(mkWarning('def_block', '盾牌格挡', '75%', fmtPctClean(blkOv * 100), blkOv));
  }
  if (snap.manaShieldRatio >= 0.75 - 1e-6) {
    out.push(mkWarning('def_mana_shield', '合并法盾', '75%', fmtPctClean(ov.manaShieldOverflowRatio * 100), ov.manaShieldOverflowRatio));
  }
  if (snap.manaReservationEfficiency >= 0.60 - 1e-6) {
    out.push(mkWarning('def_resv_eff', '魔力保留效率', '60%', fmtPctClean(ov.reservationEfficiencyOverflowRatio * 100), ov.reservationEfficiencyOverflowRatio));
  }
  const wepLocalCrit = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localCritChance : 0;
  const rawTotalCrit = 0.05 + wepLocalCrit + snap.globalCritChance + ov.globalCritOverflowRatio;
  if (rawTotalCrit >= UNIFIED_CRIT_CHANCE_CAP_V43 - 1e-6) {
    const critOv = Math.max(0, rawTotalCrit - UNIFIED_CRIT_CHANCE_CAP_V43);
    out.push(mkWarning('off_crit', '暴击率', '80%', fmtPctClean(critOv * 100), critOv));
  }
  const maxResMeta: readonly [number, CapWarningDomainV43, string][] = [
    [1, 'def_max_res_fire', '火焰最大抗性'],
    [2, 'def_max_res_cold', '冰冷最大抗性'],
    [3, 'def_max_res_light', '闪电最大抗性'],
    [4, 'def_max_res_poison', '毒素最大抗性'],
    [5, 'def_max_res_magic', '秘法最大抗性'],
  ];
  for (const [idx, dom, lbl] of maxResMeta) {
    if (snap.maxResCaps[idx] >= 95 && (ov.maxResOverflowByElement?.[idx] ?? 0) > 0) {
      const mOv = ov.maxResOverflowByElement[idx];
      out.push(mkWarning(dom, lbl, '95%', fmtPctClean(mOv), mOv));
    }
  }
  return Object.freeze(out);
}

export function collectItemTouchedCapDomainsV43(
  item: EquipmentInstanceV41,
  build: CharacterBuildSpecV4,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): ReadonlySet<CapWarningDomainV43> {
  const touched = new Set<CapWarningDomainV43>();
  const base = catalog.getBaseById(item.baseId);
  if (base?.actionBaseKind === 'B' && base.baseBlockChance > 0) touched.add('def_block');
  for (const { payload: p } of collectItemPayloadsV43(item, catalog)) {
    if (p.stage2Conversions && p.stage2Conversions.length > 0) touched.add('stage2_conversion');
    if ((p.globalFcrPct ?? 0) > 0) touched.add('speed_fcr');
    if ((p.globalIasPct ?? 0) > 0 || (p.localIasPct ?? 0) > 0) touched.add('speed_ias');
    if ((p.deploySpeedPct ?? 0) > 0) touched.add('speed_deploy');
    if ((p.allPrimarySkills ?? 0) > 0 || (p.classPrimarySkills?.[build.primaryClassId] ?? 0) > 0) {
      for (const s of ['P', 'Q', 'T', 'U'] as const) touched.add(`skill_slot_${s}`);
    }
    for (const s of ['P', 'Q', 'T', 'U'] as const) {
      if ((p.primarySlotSkills?.[s] ?? 0) > 0) touched.add(`skill_slot_${s}`);
    }
    if ((p.inheritanceSkillBonus ?? 0) > 0) touched.add('skill_inheritance');
    if ((p.physDrPct ?? 0) > 0) touched.add('def_phys_dr');
    if ((p.dodgeChance ?? 0) > 0) touched.add('def_dodge');
    if ((p.weaponParryChance ?? 0) > 0) touched.add('def_parry');
    if ((p.localBlockBonus ?? 0) > 0) touched.add('def_block');
    if ((p.manaShieldRatio ?? 0) > 0) touched.add('def_mana_shield');
    if ((p.manaReservationEfficiency ?? 0) > 0) touched.add('def_resv_eff');
    if ((p.globalCritChance ?? 0) > 0 || (p.localCritChance ?? 0) > 0) touched.add('off_crit');
    if (p.maxResBonus) {
      if ((p.maxResBonus[1] ?? 0) > 0) touched.add('def_max_res_fire');
      if ((p.maxResBonus[2] ?? 0) > 0) touched.add('def_max_res_cold');
      if ((p.maxResBonus[3] ?? 0) > 0) touched.add('def_max_res_light');
      if ((p.maxResBonus[4] ?? 0) > 0) touched.add('def_max_res_poison');
      if ((p.maxResBonus[5] ?? 0) > 0) touched.add('def_max_res_magic');
    }
  }
  return touched;
}

export function filterComparisonCapWarningsV43(params: {
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly afterSnap: CompiledLoadoutSnapshotV41;
  readonly item: EquipmentInstanceV41;
  readonly build: CharacterBuildSpecV4;
  readonly catalog?: ItemCatalogLookupV41;
}): readonly CapOverflowWarningV43[] {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const beforeMap = new Map(evaluateLoadoutCapWarningsV43(params.beforeSnap, params.build).map((w) => [w.domain, w]));
  const afterList = evaluateLoadoutCapWarningsV43(params.afterSnap, params.build);
  const touched = collectItemTouchedCapDomainsV43(params.item, params.build, catalog);
  return Object.freeze(
    afterList.filter((w) => {
      const prev = beforeMap.get(w.domain);
      if (!prev) return true;
      if (w.overflowNumeric > prev.overflowNumeric + 1e-6) return true;
      return touched.has(w.domain);
    }),
  );
}
