/**
 * PerpetualDusk V4 · Steps 8–10 Mitigation, Guard Share, Regular Shield & Merged Mana Shield
 * Enforces real-damage-only shieldBroken (V4-M12) and merged Mana Shield non-payment loss (V4-M09).
 */

import type { PersistentTerminationReasonV4, ResourceDeltaRecordV4, Vec6 } from '../contracts/index.js';
import { createNonPaymentResourceRecordV4 } from './resourceLedger.js';

export interface TargetDefenseProfileV4 {
  readonly isMonster: boolean;
  readonly resistances: Vec6;
  readonly playerMaxResCaps?: Vec6;
  readonly armor?: number;
  readonly physDr?: number;
  readonly vulnerabilityByElement?: Vec6;
  readonly genericDr?: number;
  readonly guardEntities?: readonly {
    readonly entityUid: string;
    readonly shareRatio: number;
    readonly currentLife: number;
    readonly isRealActiveEntity: boolean;
  }[];
  readonly currentShield: number;
  readonly currentMana: number;
  readonly manaTacticalFloor?: number;
  readonly manaShieldGrants?: readonly { readonly absorbRatio: number }[];
  readonly manaShieldDamagePerMana?: number;
  readonly currentLife: number;
}

export interface MitigationChainOutcomeV4 {
  readonly postResByElement: Vec6;
  readonly totalMitigatedDamage: number;
  readonly guardSharedDamage: number;
  readonly shieldAbsorbed: number;
  readonly nextShield: number;
  readonly shieldBroken: boolean;
  readonly manaShieldAbsorbed: number;
  readonly manaShieldManaLost: number;
  readonly nextMana: number;
  readonly manaShieldLedgerRecord: ResourceDeltaRecordV4 | null;
  readonly actualLifeLost: number;
  readonly overkill: number;
  readonly nextLife: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function effectiveMonsterResistanceV4(raw: number, authorized: boolean, reduction: number): number {
  if (raw >= 100 && !authorized) return 100;
  return Math.max(-100, raw >= 100 ? 95 - 0.2 * reduction : raw - reduction);
}
export function resolveResistancesAndArmorV4(params: {
  readonly preMitByElement: Vec6;
  readonly attackerLevel: number;
  readonly sunderAuthorized?: readonly boolean[];
  readonly sourcePenetration?: Vec6;
  readonly targetResDebuff?: Vec6;
  readonly target: TargetDefenseProfileV4;
}): { readonly postResByElement: Vec6; readonly totalMitigatedDamage: number } {
  const { preMitByElement, target } = params;
  const postRes = [0, 0, 0, 0, 0, 0];

  for (let e = 0; e < 6; e++) {
    const pre = Math.max(0, preMitByElement[e] || 0);
    if (pre <= 0) continue;
    const r0 = target.resistances[e] ?? 0;
    const debuff = params.targetResDebuff?.[e] ?? 0;
    const pen = params.sourcePenetration?.[e] ?? 0;

    if (target.isMonster) {
      const rEff = effectiveMonsterResistanceV4(r0, Boolean(params.sunderAuthorized?.[e]), debuff + pen);
      postRes[e] = pre * (1 - rEff / 100);
    } else {
      const maxCap = clamp(target.playerMaxResCaps?.[e] ?? 75, -100, 95);
      const rBase = Math.min(maxCap, r0);
      const rEff = clamp(rBase - (debuff + pen), -100, maxCap);
      postRes[e] = pre * (1 - rEff / 100);
    }
  }

  const armor = Math.max(0, target.armor ?? 0);
  if (armor > 0 || (target.physDr ?? 0) > 0) {
    const L = Math.max(1, params.attackerLevel);
    const armorDr = armor > 0 ? Math.min(0.7, armor / (armor + 50 * L + 500)) : 0;
    const physDr = clamp(target.physDr ?? 0, 0, 0.5);
    postRes[0] = postRes[0] * (1 - armorDr) * (1 - physDr);
  }

  const genericDr = clamp(target.genericDr ?? 0, 0, 0.9);
  let totalMitigatedDamage = 0;
  for (let e = 0; e < 6; e++) {
    const vuln = target.vulnerabilityByElement?.[e] ?? 0;
    totalMitigatedDamage += postRes[e] * Math.max(0, 1 + vuln) * (1 - genericDr);
  }

  return {
    postResByElement: Object.freeze(postRes) as Vec6,
    totalMitigatedDamage: Math.max(0, totalMitigatedDamage),
  };
}

export function resolveAbsorptionAndLifeChainV4(params: {
  readonly frame: number;
  readonly eventSeq: number;
  readonly postResByElement: Vec6;
  readonly totalMitigatedDamage: number;
  readonly target: TargetDefenseProfileV4;
}): MitigationChainOutcomeV4 {
  const { target } = params;
  let rem = Math.max(0, params.totalMitigatedDamage);

  // 10a. Real active guard entity share (<= 30% total, guard life >= 1)
  let guardSharedDamage = 0;
  const activeGuards = (target.guardEntities ?? []).filter((g) => g.isRealActiveEntity && g.currentLife > 1 && g.shareRatio > 0);
  if (activeGuards.length > 0 && rem > 0) {
    const totalRatio = Math.min(0.3, activeGuards.reduce((s, g) => s + g.shareRatio, 0));
    const rawRatioSum = activeGuards.reduce((s, g) => s + g.shareRatio, 0);
    for (const g of activeGuards) {
      const weight = (g.shareRatio / rawRatioSum) * totalRatio;
      const wanted = params.totalMitigatedDamage * weight;
      const capacity = Math.max(0, g.currentLife - 1);
      guardSharedDamage += Math.min(wanted, capacity);
    }
    rem = Math.max(0, rem - guardSharedDamage);
  }

  // 10b. Regular Shield / Entropy Shield (real damage depletion ONLY sets shieldBroken = true)
  const prevShield = Math.max(0, target.currentShield);
  const shieldAbsorbed = Math.min(prevShield, rem);
  const nextShield = prevShield - shieldAbsorbed;
  const shieldBroken = prevShield > 0 && shieldAbsorbed > 0 && nextShield === 0;
  rem = Math.max(0, rem - shieldAbsorbed);

  // 10c. Merged Mana Shield (p_ms <= 0.75, rho_ms <= 3.0, actualPaid = 0)
  const rawP = (target.manaShieldGrants ?? []).reduce((s, g) => s + Math.max(0, g.absorbRatio), 0);
  const pMs = Math.min(0.75, rawP);
  const rhoMs = clamp(target.manaShieldDamagePerMana ?? 2.0, 0.01, 3.0);
  let manaShieldAbsorbed = 0;
  let manaShieldManaLost = 0;
  let manaShieldLedgerRecord: ResourceDeltaRecordV4 | null = null;
  const prevMana = Math.max(0, target.currentMana);
  const floorMana = clamp(target.manaTacticalFloor ?? 0, 0, prevMana);

  if (pMs > 0 && rem > 0 && prevMana > floorMana) {
    const dWant = rem * pMs;
    const usableForShield = prevMana - floorMana;
    manaShieldManaLost = Math.min(usableForShield, dWant / rhoMs);
    manaShieldAbsorbed = manaShieldManaLost * rhoMs;
    rem = Math.max(0, rem - manaShieldAbsorbed);
    if (manaShieldManaLost > 0) {
      manaShieldLedgerRecord = createNonPaymentResourceRecordV4({
        frame: params.frame,
        eventSeq: params.eventSeq,
        resource: 'mana',
        sourceId: 'merged_mana_shield',
        kind: 'damage_loss',
        before: prevMana,
        after: prevMana - manaShieldManaLost,
      });
    }
  }
  const nextMana = prevMana - manaShieldManaLost;

  // 10d. Life loss & overkill
  const prevLife = Math.max(0, target.currentLife);
  const actualLifeLost = Math.min(prevLife, rem);
  const overkill = Math.max(0, rem - prevLife);
  const nextLife = prevLife - actualLifeLost;

  return {
    postResByElement: params.postResByElement,
    totalMitigatedDamage: params.totalMitigatedDamage,
    guardSharedDamage,
    shieldAbsorbed,
    nextShield,
    shieldBroken,
    manaShieldAbsorbed,
    manaShieldManaLost,
    nextMana,
    manaShieldLedgerRecord,
    actualLifeLost,
    overkill,
    nextLife,
  };
}

/** Non-damage shield expiration/removal: strictly emits shieldBroken = false (V4-M12) */
export function removeShieldNonDamageV4(
  _prevShield: number,
  reason: Extract<PersistentTerminationReasonV4, 'natural_expiry' | 'system_cleanup'>,
): { readonly nextShield: 0; readonly terminationReason: PersistentTerminationReasonV4; readonly shieldBroken: false } {
  return {
    nextShield: 0,
    terminationReason: reason,
    shieldBroken: false,
  };
}
