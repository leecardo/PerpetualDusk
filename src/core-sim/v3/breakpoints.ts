/**
 * V3 Action Frame Tables, Speed Breakpoints, Base Family Frames & Visible Caps (`src/core-sim/v3/breakpoints.ts`)
 * Implements Q39, Q56, Q122 across COMBAT.md §速度、资源和生存 and ITEMS.md §48家族:
 *  - Discrete speed tables (`pctPts : frameReduction`), picking largest key <= speed; negative speed adds +1F per full 10 negative points (max +6F)
 *  - Standard IAS: 0:0, 10:1, 25:2, 45:3, 75:4, 120:5, 180:6
 *  - Normal FCR (base 14F): 0:0, 9:1, 20:2, 37:3, 63:4, 105:5, 200:6
 *  - Arc/1A FCR (base 16F): 0:0, 7:1, 15:2, 23:3, 35:4, 52:5, 78:6, 117:7, 194:8
 *  - Trap deploy (base 14F): uses Standard IAS table driven by deploy_speed
 *  - Flat frame modifiers (e.g. steady state -2F) applied last; action minimum floor 4F
 *  - Periodic ceil(base / max(0.25, 1 + periodSpeed)) >= 3F; Cooldown ceil(base / max(0.25, 1 + cdRec)) >= 1F; Fixed ICD invariant!
 *  - FHR (base 9F) & FBR (base 7F): 0:0, 10:1, 25:2, 50:3, 90:4
 *  - FRW: base 4 grids/s, positive v/(1+v), negative capped at -50%
 *  - Full player caps & overflow ledger (res 75%->95%, phys_dr 50%, armor 70%, dodge 60%, block 75%, crit 75%->100%, pierce 100%, charge retention 85%, cost reduction 75%, share 30%)
 */

import { ELEMENT_ORDER_V3, ElementV3 } from './types';

export type SpeedBreakpointTableV3 = readonly (readonly [thresholdPctPts: number, frameReduction: number])[];

export const IAS_TABLE_STANDARD_V3: SpeedBreakpointTableV3 = [
  [0, 0],
  [10, 1],
  [25, 2],
  [45, 3],
  [75, 4],
  [120, 5],
  [180, 6],
] as const;

export const FCR_TABLE_NORMAL_14F_V3: SpeedBreakpointTableV3 = [
  [0, 0],
  [9, 1],
  [20, 2],
  [37, 3],
  [63, 4],
  [105, 5],
  [200, 6],
] as const;

export const FCR_TABLE_ARC_16F_V3: SpeedBreakpointTableV3 = [
  [0, 0],
  [7, 1],
  [15, 2],
  [23, 3],
  [35, 4],
  [52, 5],
  [78, 6],
  [117, 7],
  [194, 8],
] as const;

export const FHR_FBR_TABLE_V3: SpeedBreakpointTableV3 = [
  [0, 0],
  [10, 1],
  [25, 2],
  [50, 3],
  [90, 4],
] as const;

export const UNARMED_BASE_FRAMES_V3 = 12 as const;
export const NORMAL_SPELL_BASE_FRAMES_V3 = 14 as const;
export const ARC_SPELL_BASE_FRAMES_V3 = 16 as const;
export const TRAP_DEPLOY_BASE_FRAMES_V3 = 14 as const;
export const FHR_BASE_FRAMES_V3 = 9 as const;
export const FBR_BASE_FRAMES_V3 = 7 as const;
export const MIN_ACTION_FRAMES_V3 = 4 as const;
export const MIN_PERIODIC_FRAMES_V3 = 3 as const;
export const MIN_COOLDOWN_FRAMES_V3 = 1 as const;

/** Weapon base frames per ITEMS.md §48家族 (b01..b24 and b32) */
export const WEAPON_FAMILY_BASE_FRAMES_V3: Readonly<Record<string, number>> = {
  b01: 11, // 短剑
  b02: 16, // 巨剑
  b03: 13, // 手斧
  b04: 18, // 巨斧
  b05: 15, // 钉锤
  b06: 14, // 权杖
  b07: 10, // 匕首
  b08: 12, // 链刃
  b09: 10, // 腕爪
  b10: 10, // 短弓
  b11: 13, // 长弓
  b12: 17, // 重弓
  b13: 11, // 手弩
  b14: 19, // 重弩
  b15: 13, // 投枪
  b16: 16, // 长矛
  b17: 14, // 法球
  b18: 14, // 短杖
  b19: 16, // 长杖
  b20: 14, // 骨杖
  b21: 13, // 星仪
  b22: 17, // 自然杖
  b23: 19, // 战槌
  b24: 11, // 飞刀
  b32: 17, // 长柄
};

export function getWeaponBaseFramesByIdV3(baseOrFamilyId: string | null | undefined): number {
  if (!baseOrFamilyId) return UNARMED_BASE_FRAMES_V3;
  const familyKey = baseOrFamilyId.split('.')[0];
  return WEAPON_FAMILY_BASE_FRAMES_V3[familyKey] ?? UNARMED_BASE_FRAMES_V3;
}

/**
 * Evaluates frame delta (-reduction or +penalty) from speed percentage points.
 * Positive speed returns negative delta (`-reduction`), negative speed returns positive penalty (`+1..+6`).
 */
export function evalSpeedTableFrameDeltaV3(speedPctPts: number, table: SpeedBreakpointTableV3): number {
  if (!Number.isFinite(speedPctPts)) {
    throw new Error(`[V3 Breakpoints] Non-finite speed value: ${String(speedPctPts)}`);
  }
  if (speedPctPts < 0) {
    const penalty = Math.min(6, Math.floor((Math.abs(speedPctPts) + 1e-12) / 10));
    return penalty;
  }
  let reduction = 0;
  for (let i = 0; i < table.length; i++) {
    const [th, red] = table[i];
    if (speedPctPts + 1e-12 >= th) {
      reduction = red;
    } else {
      break;
    }
  }
  return -reduction;
}

export type ActionSpeedDriverV3 = 'ias' | 'fcr_normal' | 'fcr_arc' | 'deploy';

export function getSpeedTableForDriverV3(driver: ActionSpeedDriverV3): {
  table: SpeedBreakpointTableV3;
  defaultBaseFrames: number;
} {
  switch (driver) {
    case 'ias':
      return { table: IAS_TABLE_STANDARD_V3, defaultBaseFrames: UNARMED_BASE_FRAMES_V3 };
    case 'fcr_normal':
      return { table: FCR_TABLE_NORMAL_14F_V3, defaultBaseFrames: NORMAL_SPELL_BASE_FRAMES_V3 };
    case 'fcr_arc':
      return { table: FCR_TABLE_ARC_16F_V3, defaultBaseFrames: ARC_SPELL_BASE_FRAMES_V3 };
    case 'deploy':
      return { table: IAS_TABLE_STANDARD_V3, defaultBaseFrames: TRAP_DEPLOY_BASE_FRAMES_V3 };
  }
}

export interface ActionFramesInputV3 {
  driver: ActionSpeedDriverV3;
  baseFrames?: number;
  /** Strictly pass only the matching speed stat (IAS for ias, FCR for fcr_*, deploy_speed for deploy) */
  speedPctPts: number;
  /** Applied last per COMBAT.md ("稳态等最后减，动作至少4F") */
  flatFrameDelta?: number;
}

export function calcActionFramesV3(input: ActionFramesInputV3): number {
  const { table, defaultBaseFrames } = getSpeedTableForDriverV3(input.driver);
  const base = input.baseFrames ?? defaultBaseFrames;
  if (!Number.isInteger(base) || base < MIN_ACTION_FRAMES_V3) {
    throw new Error(`[V3 Breakpoints] Invalid base action frames: ${String(base)}`);
  }
  const tableDelta = evalSpeedTableFrameDeltaV3(input.speedPctPts, table);
  const flatDelta = input.flatFrameDelta ?? 0;
  if (!Number.isFinite(flatDelta)) {
    throw new Error(`[V3 Breakpoints] Non-finite flatFrameDelta: ${String(flatDelta)}`);
  }
  return Math.max(MIN_ACTION_FRAMES_V3, Math.round(base + tableDelta + flatDelta));
}

export interface BreakpointInspectionV3 {
  driver: ActionSpeedDriverV3;
  baseFrames: number;
  speedPctPts: number;
  flatFrameDelta: number;
  currentFrames: number;
  nextBreakpointPctPts: number | null;
  deltaToNextPctPts: number | null;
  nextFrames: number | null;
  atTableCap: boolean;
  atMinFrameFloor: boolean;
}

export function inspectSpeedBreakpointV3(
  driver: ActionSpeedDriverV3,
  speedPctPts: number,
  baseFrames?: number,
  flatFrameDelta = 0
): BreakpointInspectionV3 {
  const { table, defaultBaseFrames } = getSpeedTableForDriverV3(driver);
  const base = baseFrames ?? defaultBaseFrames;
  const currentFrames = calcActionFramesV3({ driver, baseFrames: base, speedPctPts, flatFrameDelta });
  const atMinFrameFloor = currentFrames <= MIN_ACTION_FRAMES_V3;

  if (atMinFrameFloor) {
    const maxKey = table[table.length - 1][0];
    return {
      driver,
      baseFrames: base,
      speedPctPts,
      flatFrameDelta,
      currentFrames,
      nextBreakpointPctPts: null,
      deltaToNextPctPts: null,
      nextFrames: null,
      atTableCap: speedPctPts + 1e-12 >= maxKey,
      atMinFrameFloor: true,
    };
  }

  // If speed is negative, next breakpoint reduces negative penalty at next higher multiple of -10 (or 0)
  if (speedPctPts < 0) {
    const curPenalty = Math.min(6, Math.floor((Math.abs(speedPctPts) + 1e-12) / 10));
    const nextTarget = curPenalty > 1 ? -((curPenalty - 1) * 10) + 1e-6 : 0;
    const cleanTarget = curPenalty > 1 ? -((curPenalty - 1) * 10 - 1) : 0;
    const candidateTarget = speedPctPts < -9 ? -(curPenalty * 10 - 1) : 0;
    const nextF = calcActionFramesV3({ driver, baseFrames: base, speedPctPts: candidateTarget, flatFrameDelta });
    const effTarget = nextF < currentFrames ? candidateTarget : cleanTarget;
    const effNextF = calcActionFramesV3({ driver, baseFrames: base, speedPctPts: effTarget, flatFrameDelta });
    if (effNextF < currentFrames) {
      return {
        driver,
        baseFrames: base,
        speedPctPts,
        flatFrameDelta,
        currentFrames,
        nextBreakpointPctPts: effTarget,
        deltaToNextPctPts: effTarget - speedPctPts,
        nextFrames: effNextF,
        atTableCap: false,
        atMinFrameFloor: false,
      };
    }
    void nextTarget;
  }

  for (let i = 0; i < table.length; i++) {
    const [th] = table[i];
    if (th > speedPctPts + 1e-12) {
      const nextFrames = calcActionFramesV3({ driver, baseFrames: base, speedPctPts: th, flatFrameDelta });
      if (nextFrames < currentFrames) {
        return {
          driver,
          baseFrames: base,
          speedPctPts,
          flatFrameDelta,
          currentFrames,
          nextBreakpointPctPts: th,
          deltaToNextPctPts: th - speedPctPts,
          nextFrames,
          atTableCap: false,
          atMinFrameFloor: false,
        };
      }
    }
  }

  return {
    driver,
    baseFrames: base,
    speedPctPts,
    flatFrameDelta,
    currentFrames,
    nextBreakpointPctPts: null,
    deltaToNextPctPts: null,
    nextFrames: null,
    atTableCap: true,
    atMinFrameFloor: false,
  };
}

/** Periodic interval: ceil(baseFrames / max(0.25, 1 + periodSpeedRatio)), floor 3F */
export function calcPeriodicIntervalFramesV3(baseFrames: number, periodSpeedRatio: number): number {
  if (!Number.isFinite(baseFrames) || baseFrames <= 0 || !Number.isFinite(periodSpeedRatio)) {
    throw new Error('[V3 Breakpoints] Invalid periodic interval parameters');
  }
  const denom = Math.max(0.25, 1 + periodSpeedRatio);
  return Math.max(MIN_PERIODIC_FRAMES_V3, Math.ceil(baseFrames / denom - 1e-12));
}

/**
 * Cooldown frames: if baseCdFrames <= 0 -> 0 (non-cooldown skill);
 * otherwise ceil(max(1, base + flatDelta) / max(0.25, 1 + cdRecoveryRatio)) >= 1F (never zero-interval loop! Q56)
 */
export function calcCooldownFramesV3(
  baseCdFrames: number,
  flatCdDeltaFrames = 0,
  cdRecoveryRatio = 0
): number {
  if (!Number.isFinite(baseCdFrames) || baseCdFrames < 0) {
    throw new Error(`[V3 Breakpoints] Negative or non-finite base cooldown forbidden: ${String(baseCdFrames)}`);
  }
  if (baseCdFrames === 0) return 0;
  const adjBase = Math.max(1, baseCdFrames + flatCdDeltaFrames);
  const denom = Math.max(0.25, 1 + cdRecoveryRatio);
  return Math.max(MIN_COOLDOWN_FRAMES_V3, Math.ceil(adjBase / denom - 1e-12));
}

/** Fixed ICD never scales with FCR, IAS, or cooldown recovery (COMBAT.md §速度 & D08) */
export function calcFixedIcdFramesV3(fixedIcdFrames: number): number {
  if (!Number.isFinite(fixedIcdFrames) || fixedIcdFrames < 0) {
    throw new Error(`[V3 Breakpoints] Negative or non-finite ICD forbidden: ${String(fixedIcdFrames)}`);
  }
  if (fixedIcdFrames === 0) return 0;
  return Math.max(1, Math.ceil(fixedIcdFrames - 1e-12));
}

export function calcFhrFramesV3(fhrPctPts: number): number {
  return Math.max(1, FHR_BASE_FRAMES_V3 + evalSpeedTableFrameDeltaV3(fhrPctPts, FHR_FBR_TABLE_V3));
}

export function calcFbrFramesV3(fbrPctPts: number): number {
  return Math.max(1, FBR_BASE_FRAMES_V3 + evalSpeedTableFrameDeltaV3(fbrPctPts, FHR_FBR_TABLE_V3));
}

/** FRW: base 4 grids/s, positive +v/(1+v), negative floored at -50% (2 grids/s) */
export function calcMoveSpeedGridsPerSecV3(frwRatio: number): number {
  if (!Number.isFinite(frwRatio)) {
    throw new Error(`[V3 Breakpoints] Non-finite FRW ratio: ${String(frwRatio)}`);
  }
  if (frwRatio >= 0) {
    return 4 * (1 + frwRatio / (1 + frwRatio));
  }
  return 4 * (1 + Math.max(-0.5, frwRatio));
}

/** Armor physical mitigation: A / (A + 50 * enemyLevel + 500), capped at 70% (0.70) */
export function calcArmorPhysicalMitigationV3(armor: number, enemyLevel: number): {
  effectiveMitigationRatio: number;
  uncappedRatio: number;
  overflowRatio: number;
} {
  if (!Number.isFinite(armor) || !Number.isFinite(enemyLevel) || enemyLevel < 1) {
    throw new Error('[V3 Breakpoints] Invalid armor or enemyLevel');
  }
  const effArmor = Math.max(0, armor);
  const denom = effArmor + 50 * enemyLevel + 500;
  const uncappedRatio = denom > 0 ? effArmor / denom : 0;
  const effectiveMitigationRatio = Math.min(0.70, uncappedRatio);
  return {
    effectiveMitigationRatio,
    uncappedRatio,
    overflowRatio: Math.max(0, uncappedRatio - 0.70),
  };
}

export interface RawPlayerCapInputsV3 {
  maxLife: number;
  armor: number;
  enemyLevel: number;
  hasShield: boolean;
  zeroCritGranted: boolean;
  /** Resistances in percentage points (e.g. 85 means 85%) */
  resistancesPctPts: Record<ElementV3, number>;
  /** Explicit max resistance cap increases in percentage points (default 0 -> 75% cap, max 95%) */
  bonusMaxResPctPts?: Partial<Record<ElementV3, number>>;
  physDrRatio: number;
  dodgeRatio: number;
  blockRatio: number;
  /** Bonus crit chance ratio (added onto 5% base crit chance) */
  bonusCritChanceRatio: number;
  /** Explicit crit chance cap override ratio (default 0.75, up to 1.00 ONLY when explicitly granted) */
  explicitCritCapRatio?: number;
  bonusCritDamageRatio: number;
  pierceChanceRatio: number;
  chargeRetentionRatio: number;
  costReductionRatio: number;
  damageSharingRatio: number;
  flatWardCapBonus?: number;
  incWardCapRatio?: number;
}

export interface ResolvedPlayerCapsV3 {
  resistancesPctPts: Record<ElementV3, number>;
  resistanceCapsPctPts: Record<ElementV3, number>;
  physDrRatio: number;
  armorPhysMitigationRatio: number;
  combinedPhysTakenMultiplier: number;
  dodgeRatio: number;
  blockRatio: number;
  critChanceRatio: number;
  critChanceCapRatio: number;
  critMultiplier: number;
  pierceChanceRatio: number;
  chargeRetentionRatio: number;
  costReductionRatio: number;
  damageSharingRatio: number;
  wardCap: number;
  /** Visible overflow/truncation ledger per Q56 & COMBAT.md ("合法负属性按各自下限截断并记入溢出账") */
  overflowLedger: Record<string, number>;
}

function clampAndRecordOverflow(
  raw: number,
  minVal: number,
  maxVal: number,
  key: string,
  ledger: Record<string, number>
): number {
  if (raw > maxVal + 1e-12) {
    ledger[`${key}_over_cap`] = raw - maxVal;
    return maxVal;
  }
  if (raw < minVal - 1e-12) {
    ledger[`${key}_under_floor`] = minVal - raw;
    return minVal;
  }
  return raw;
}

export function resolveDefensiveAndUtilityCapsV3(input: RawPlayerCapInputsV3): ResolvedPlayerCapsV3 {
  const overflowLedger: Record<string, number> = {};
  const resistancesPctPts = {} as Record<ElementV3, number>;
  const resistanceCapsPctPts = {} as Record<ElementV3, number>;

  for (const el of ELEMENT_ORDER_V3) {
    const bonusCap = Math.max(0, input.bonusMaxResPctPts?.[el] ?? 0);
    const rawCap = 75 + bonusCap;
    const cap = clampAndRecordOverflow(rawCap, 75, 95, `max_res_${el}`, overflowLedger);
    resistanceCapsPctPts[el] = cap;
    resistancesPctPts[el] = clampAndRecordOverflow(
      input.resistancesPctPts[el] ?? 0,
      -100,
      cap,
      `res_${el}`,
      overflowLedger
    );
  }

  const physDrRatio = clampAndRecordOverflow(input.physDrRatio, 0, 0.50, 'phys_dr', overflowLedger);
  const armorRes = calcArmorPhysicalMitigationV3(input.armor, input.enemyLevel);
  if (armorRes.overflowRatio > 1e-12) {
    overflowLedger.armor_mitigation_over_cap = armorRes.overflowRatio;
  }
  const combinedPhysTakenMultiplier = (1 - armorRes.effectiveMitigationRatio) * (1 - physDrRatio);

  const dodgeRatio = clampAndRecordOverflow(input.dodgeRatio, 0, 0.60, 'dodge', overflowLedger);

  let blockRatio = 0;
  if (!input.hasShield) {
    if (input.blockRatio > 1e-12) {
      overflowLedger.block_without_shield = input.blockRatio;
    }
    blockRatio = 0;
  } else {
    blockRatio = clampAndRecordOverflow(input.blockRatio, 0, 0.75, 'block', overflowLedger);
  }

  const critChanceCapRatio =
    input.explicitCritCapRatio !== undefined
      ? clampAndRecordOverflow(input.explicitCritCapRatio, 0.75, 1.0, 'crit_cap', overflowLedger)
      : 0.75;

  let critChanceRatio = 0;
  if (input.zeroCritGranted) {
    const rawCrit = 0.05 + input.bonusCritChanceRatio;
    if (rawCrit > 0) overflowLedger.crit_disabled_by_zero_crit = rawCrit;
    critChanceRatio = 0;
  } else {
    critChanceRatio = clampAndRecordOverflow(
      0.05 + input.bonusCritChanceRatio,
      0,
      critChanceCapRatio,
      'crit_chance',
      overflowLedger
    );
  }

  const rawCritMult = 1.5 + input.bonusCritDamageRatio;
  const critMultiplier = clampAndRecordOverflow(rawCritMult, 1.0, 100.0, 'crit_multiplier', overflowLedger);

  const pierceChanceRatio = clampAndRecordOverflow(input.pierceChanceRatio, 0, 1.0, 'pierce_chance', overflowLedger);
  const chargeRetentionRatio = clampAndRecordOverflow(
    input.chargeRetentionRatio,
    0,
    0.85,
    'charge_retention',
    overflowLedger
  );
  const costReductionRatio = clampAndRecordOverflow(
    input.costReductionRatio,
    0,
    0.75,
    'cost_reduction',
    overflowLedger
  );
  const damageSharingRatio = clampAndRecordOverflow(
    input.damageSharingRatio,
    0,
    0.30,
    'damage_sharing',
    overflowLedger
  );

  const baseWardCap = Math.max(0, input.maxLife * 0.50 + (input.flatWardCapBonus ?? 0));
  const wardCap = baseWardCap * Math.max(0, 1 + (input.incWardCapRatio ?? 0));

  return {
    resistancesPctPts,
    resistanceCapsPctPts,
    physDrRatio,
    armorPhysMitigationRatio: armorRes.effectiveMitigationRatio,
    combinedPhysTakenMultiplier,
    dodgeRatio,
    blockRatio,
    critChanceRatio,
    critChanceCapRatio,
    critMultiplier,
    pierceChanceRatio,
    chargeRetentionRatio,
    costReductionRatio,
    damageSharingRatio,
    wardCap,
    overflowLedger,
  };
}
