/**
 * PerpetualDusk V4 · Atomic Transaction Gateway (Intent -> Plan -> Commit)
 * - planIntentV4: Read-only dry-run on cloned session (zero RNG mutation on caller, zero storage writes)
 * - commitIntentV4: Re-verifies expectedRev, town respec state conservation & non-negative wallet,
 *   advances rev = expectedRev + 1, and returns updated session + CAS envelope draft.
 */

import type { CharacterBuildSpecV4 } from '../contracts/index.js';
import { compileBuildV4, type CompiledBuildPlanV4 } from '../compiler/buildCompiler.js';
import type { EquippedBootsItemV4, EquippedHandItemV4, EquipmentLoadoutV4 } from '../compiler/equipmentEligibility.js';
import { deriveAttributesAndPoolsV4 } from '../progression/attributesAndCommand.js';
import { applyTownRespecConservationV4 } from '../progression/slotReplacement.js';
import { craftAddOrUpgradeAffixFpV4, createVendorBaseItemV4, salvageEquipmentV4 } from './fpWorkshop.js';
import { getItemBaseByIdV4 } from './itemBasesV4.js';
import { toSaveEnvelopeDraftV4, type V4DomainSessionState } from './saveProtocol.js';

export type IntentV4 =
  | { readonly kind: 'buy_vendor_base'; readonly expectedRev: number; readonly itemUid: string; readonly baseId: string }
  | { readonly kind: 'craft_fp_affix'; readonly expectedRev: number; readonly itemUid: string; readonly affixId: string }
  | { readonly kind: 'equip_inventory_item'; readonly expectedRev: number; readonly itemUid: string; readonly targetSlot: 'mainHand' | 'offHand' | 'boots' | 'bodyArmor' | 'amulet' }
  | { readonly kind: 'salvage_inventory_item'; readonly expectedRev: number; readonly itemUid: string }
  | { readonly kind: 'town_update_build'; readonly expectedRev: number; readonly nextBuild: CharacterBuildSpecV4 };

export interface PlannedIntentV4 {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly compiledPlan: CompiledBuildPlanV4;
  readonly previewSession: V4DomainSessionState | null;
}

function buildLoadoutFromEquipped(
  session: V4DomainSessionState,
): EquipmentLoadoutV4 {
  const mhInst = session.equippedBySlot.mainHand;
  const ohInst = session.equippedBySlot.offHand;
  const btInst = session.equippedBySlot.boots;

  const toHandItem = (inst: typeof mhInst): EquippedHandItemV4 | undefined => {
    if (!inst) return undefined;
    const base = getItemBaseByIdV4(inst.baseId);
    if (!base) return undefined;
    return {
      itemId: inst.itemUid,
      slotKind: base.equipSlot === 'offHand' ? 'offhand' : 'weapon',
      category: base.category as any,
      twoHanded: base.twoHanded,
      reqLevel: base.reqLevel,
      reqStats: base.reqStats,
      basePhys: base.basePhys,
    };
  };
  const toBoots = (): EquippedBootsItemV4 | undefined => {
    if (!btInst) return undefined;
    const base = getItemBaseByIdV4(btInst.baseId);
    if (!base || (base.category !== 'light_boot' && base.category !== 'iron_boot')) return undefined;
    return {
      itemId: btInst.itemUid,
      bootStyle: base.category,
      reqLevel: base.reqLevel,
      reqStats: base.reqStats,
      baseKickPhys: base.basePhys,
    };
  };

  return {
    mainHand: toHandItem(mhInst),
    offHand: toHandItem(ohInst),
    boots: toBoots(),
    allowShapeshiftClawBody: session.build.primaryMasteryId === '8B',
    allowDualCrossbows: session.build.primaryMasteryId === '7A',
  };
}

function applyIntentToClonedSession(
  cloned: V4DomainSessionState,
  intent: IntentV4,
): { readonly ok: boolean; readonly errorCode?: string; readonly next: V4DomainSessionState } {
  if (intent.expectedRev !== cloned.rev) {
    return { ok: false, errorCode: 'STALE_EXPECTED_REV', next: cloned };
  }
  switch (intent.kind) {
    case 'buy_vendor_base': {
      const base = getItemBaseByIdV4(intent.baseId);
      if (!base) return { ok: false, errorCode: 'UNKNOWN_BASE_ID', next: cloned };
      if (cloned.wallet.gold < base.vendorBuyGold) return { ok: false, errorCode: 'INSUFFICIENT_GOLD', next: cloned };
      const item = createVendorBaseItemV4(intent.itemUid, intent.baseId, cloned.build.level);
      return {
        ok: true,
        next: {
          ...cloned,
          wallet: { ...cloned.wallet, gold: cloned.wallet.gold - base.vendorBuyGold },
          inventory: [...cloned.inventory, item],
        },
      };
    }
    case 'craft_fp_affix': {
      const idx = cloned.inventory.findIndex((i) => i.itemUid === intent.itemUid);
      if (idx < 0) return { ok: false, errorCode: 'ITEM_NOT_IN_INVENTORY', next: cloned };
      const res = craftAddOrUpgradeAffixFpV4({
        item: cloned.inventory[idx],
        wallet: cloned.wallet,
        affixId: intent.affixId,
        rngStreams: cloned.runtime.rng,
      });
      if (!res.ok || !res.nextItem || !res.nextWallet || !res.nextRng) {
        return { ok: false, errorCode: res.errorCode ?? 'CRAFT_FAILED', next: cloned };
      }
      const inv = [...cloned.inventory];
      inv[idx] = res.nextItem;
      return {
        ok: true,
        next: {
          ...cloned,
          wallet: res.nextWallet,
          inventory: inv,
          runtime: { ...cloned.runtime, rng: res.nextRng },
        },
      };
    }
    case 'equip_inventory_item': {
      const idx = cloned.inventory.findIndex((i) => i.itemUid === intent.itemUid);
      if (idx < 0) return { ok: false, errorCode: 'ITEM_NOT_IN_INVENTORY', next: cloned };
      const item = cloned.inventory[idx];
      const prevEquipped = cloned.equippedBySlot[intent.targetSlot];
      const inv = cloned.inventory.filter((_, i) => i !== idx);
      if (prevEquipped) inv.push(prevEquipped);
      return {
        ok: true,
        next: {
          ...cloned,
          inventory: inv,
          equippedBySlot: { ...cloned.equippedBySlot, [intent.targetSlot]: item },
        },
      };
    }
    case 'salvage_inventory_item': {
      const idx = cloned.inventory.findIndex((i) => i.itemUid === intent.itemUid);
      if (idx < 0) return { ok: false, errorCode: 'ITEM_NOT_IN_INVENTORY', next: cloned };
      const salv = salvageEquipmentV4(cloned.inventory[idx], cloned.wallet);
      return {
        ok: true,
        next: {
          ...cloned,
          wallet: salv.nextWallet,
          inventory: cloned.inventory.filter((_, i) => i !== idx),
        },
      };
    }
    case 'town_update_build': {
      const derived = deriveAttributesAndPoolsV4({ level: intent.nextBuild.level, allocated: intent.nextBuild.allocatedAttributes });
      const conserved = applyTownRespecConservationV4({
        prevBuild: cloned.build,
        nextBuild: intent.nextBuild,
        prevRuntime: cloned.runtime,
        nextMaxLife: derived.maxLife,
        nextMaxMana: derived.maxMana,
        nextReservedMana: cloned.runtime.reservedMana,
        nextSummonCap: 6,
        activeUnits: [],
        inExpedition: cloned.inExpedition,
      });
      if (!conserved.ok || !conserved.nextBuild || !conserved.nextRuntime) {
        return { ok: false, errorCode: conserved.errorCode ?? 'RESPEC_REJECTED', next: cloned };
      }
      return {
        ok: true,
        next: { ...cloned, build: conserved.nextBuild, runtime: conserved.nextRuntime },
      };
    }
  }
}

export function planIntentV4(session: V4DomainSessionState, intent: IntentV4): PlannedIntentV4 {
  const cloned = JSON.parse(JSON.stringify(session)) as V4DomainSessionState;
  const applied = applyIntentToClonedSession(cloned, intent);
  const targetSession = applied.next;
  const compiledPlan = compileBuildV4({
    build: targetSession.build,
    loadout: buildLoadoutFromEquipped(targetSession),
    hasCompanionOrMercenaryConfigured: true,
  });

  if (!applied.ok) {
    return { ok: false, errorCode: applied.errorCode, compiledPlan, previewSession: null };
  }
  if (compiledPlan.readiness === 'illegal') {
    return { ok: false, errorCode: 'BUILD_READINESS_ILLEGAL', compiledPlan, previewSession: null };
  }
  return { ok: true, compiledPlan, previewSession: targetSession };
}

export function commitIntentV4(
  session: V4DomainSessionState,
  intent: IntentV4,
): {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly committedSession?: V4DomainSessionState;
  readonly envelopeDraft?: ReturnType<typeof toSaveEnvelopeDraftV4>;
  readonly compiledPlan: CompiledBuildPlanV4;
} {
  const planned = planIntentV4(session, intent);
  if (!planned.ok || !planned.previewSession) {
    return { ok: false, errorCode: planned.errorCode, compiledPlan: planned.compiledPlan };
  }
  const nextRev = session.rev + 1;
  const committedSession: V4DomainSessionState = {
    ...planned.previewSession,
    rev: nextRev,
  };
  return {
    ok: true,
    committedSession,
    envelopeDraft: toSaveEnvelopeDraftV4(committedSession, nextRev),
    compiledPlan: planned.compiledPlan,
  };
}
