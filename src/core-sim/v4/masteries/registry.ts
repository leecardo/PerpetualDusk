/**
 * PerpetualDusk V4 · Aggregated Static Registry (8 Classes, 18 Primary, 18 Secondary,
 * 8 Class Expertises, 56 Directed Dual Pairs, and 282 + 18 = 300 Validation Card Descriptors)
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  DualPairAdaptationV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
  StaticRegistryBundleV4,
  ValidationCardMetaV4,
} from '../contracts/index.js';
import { V4_NORMAL_ACQUISITION_NODES } from '../economy/normalAcquisition.js';
import { C1_CLASS_DEF, C1_PRIMARY_MASTERIES, C1_SECONDARY_MASTERIES, C1_CLASS_EXPERTISE, C1_DEFAULT_ENTRY_NODES } from './c1_elementalist/index.js';
import { C2_CLASS_DEF, C2_PRIMARY_MASTERIES, C2_SECONDARY_MASTERIES, C2_CLASS_EXPERTISE, C2_DEFAULT_ENTRY_NODES } from './c2_necromancer/index.js';
import { C3_CLASS_DEF, C3_PRIMARY_MASTERIES, C3_SECONDARY_MASTERIES, C3_CLASS_EXPERTISE, C3_DEFAULT_ENTRY_NODES } from './c3_astromancer/index.js';
import { C4_CLASS_DEF, C4_PRIMARY_MASTERIES, C4_SECONDARY_MASTERIES, C4_CLASS_EXPERTISE, C4_DEFAULT_ENTRY_NODES } from './c4_bloodsworn/index.js';
import { C5_CLASS_DEF, C5_PRIMARY_MASTERIES, C5_SECONDARY_MASTERIES, C5_CLASS_EXPERTISE, C5_DEFAULT_ENTRY_NODES } from './c5_paladin/index.js';
import { C6_CLASS_DEF, C6_PRIMARY_MASTERIES, C6_SECONDARY_MASTERIES, C6_CLASS_EXPERTISE, C6_DEFAULT_ENTRY_NODES } from './c6_assassin/index.js';
import { C7_CLASS_DEF, C7_PRIMARY_MASTERIES, C7_SECONDARY_MASTERIES, C7_CLASS_EXPERTISE, C7_DEFAULT_ENTRY_NODES } from './c7_ranger/index.js';
import { C8_CLASS_DEF, C8_PRIMARY_MASTERIES, C8_SECONDARY_MASTERIES, C8_CLASS_EXPERTISE, C8_DEFAULT_ENTRY_NODES } from './c8_druid/index.js';
import { C1_DUAL_PAIRS } from './dualMatrix/c1_pairs.js';
import { C2_DUAL_PAIRS } from './dualMatrix/c2_pairs.js';
import { C3_DUAL_PAIRS } from './dualMatrix/c3_pairs.js';
import { C4_DUAL_PAIRS } from './dualMatrix/c4_pairs.js';
import { C5_DUAL_PAIRS } from './dualMatrix/c5_pairs.js';
import { C6_DUAL_PAIRS } from './dualMatrix/c6_pairs.js';
import { C7_DUAL_PAIRS } from './dualMatrix/c7_pairs.js';
import { C8_DUAL_PAIRS } from './dualMatrix/c8_pairs.js';

export const V4_CLASSES: readonly ClassDefinitionV4[] = Object.freeze([
  C1_CLASS_DEF, C2_CLASS_DEF, C3_CLASS_DEF, C4_CLASS_DEF,
  C5_CLASS_DEF, C6_CLASS_DEF, C7_CLASS_DEF, C8_CLASS_DEF,
]);

export const V4_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  ...C1_PRIMARY_MASTERIES, ...C2_PRIMARY_MASTERIES, ...C3_PRIMARY_MASTERIES, ...C4_PRIMARY_MASTERIES,
  ...C5_PRIMARY_MASTERIES, ...C6_PRIMARY_MASTERIES, ...C7_PRIMARY_MASTERIES, ...C8_PRIMARY_MASTERIES,
]);

export const V4_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  ...C1_SECONDARY_MASTERIES, ...C2_SECONDARY_MASTERIES, ...C3_SECONDARY_MASTERIES, ...C4_SECONDARY_MASTERIES,
  ...C5_SECONDARY_MASTERIES, ...C6_SECONDARY_MASTERIES, ...C7_SECONDARY_MASTERIES, ...C8_SECONDARY_MASTERIES,
]);

export const V4_CLASS_EXPERTISES: readonly ClassExpertiseDefinitionV4[] = Object.freeze([
  C1_CLASS_EXPERTISE, C2_CLASS_EXPERTISE, C3_CLASS_EXPERTISE, C4_CLASS_EXPERTISE,
  C5_CLASS_EXPERTISE, C6_CLASS_EXPERTISE, C7_CLASS_EXPERTISE, C8_CLASS_EXPERTISE,
]);

export const V4_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze([
  ...C1_DUAL_PAIRS, ...C2_DUAL_PAIRS, ...C3_DUAL_PAIRS, ...C4_DUAL_PAIRS,
  ...C5_DUAL_PAIRS, ...C6_DUAL_PAIRS, ...C7_DUAL_PAIRS, ...C8_DUAL_PAIRS,
]);

const ENTRY_NODES_BY_CLASS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  c1_elementalist: C1_DEFAULT_ENTRY_NODES,
  c2_necromancer: C2_DEFAULT_ENTRY_NODES,
  c3_astromancer: C3_DEFAULT_ENTRY_NODES,
  c4_bloodsworn: C4_DEFAULT_ENTRY_NODES,
  c5_paladin: C5_DEFAULT_ENTRY_NODES,
  c6_assassin: C6_DEFAULT_ENTRY_NODES,
  c7_ranger: C7_DEFAULT_ENTRY_NODES,
  c8_druid: C8_DEFAULT_ENTRY_NODES,
});

function buildValidationCardCatalog(): readonly ValidationCardMetaV4[] {
  const cards: ValidationCardMetaV4[] = [];
  for (const pm of V4_PRIMARY_MASTERIES) {
    const baseEntries = ENTRY_NODES_BY_CLASS[pm.classId] ?? ['N-M1'];
    for (const pair of V4_DUAL_PAIRS) {
      if (pair.primaryClassId !== pm.classId) continue;
      for (const variant of pair.variants) {
        const needsMerc = variant.secondaryMasteryId === '8C' && pm.classId !== 'c2_necromancer' && pm.classId !== 'c8_druid';
        const normalEntryNodeIds = needsMerc ? [...baseEntries, 'N-ACQ-MERCENARY'] : [...baseEntries];
        cards.push({
          cardId: `card_dual_${pm.masteryId}_${variant.secondaryMasteryId}`,
          kind: 'dual_class',
          primaryClassId: pm.classId,
          primaryMasteryId: pm.masteryId,
          secondaryClassId: pair.secondaryClassId,
          secondaryMasteryId: variant.secondaryMasteryId,
          pairIdOrExpertiseId: pair.pairId,
          normalEntryNodeIds,
          status: 'unimplemented',
        });
      }
    }
    const exp = V4_CLASS_EXPERTISES.find((e) => e.classId === pm.classId)!;
    cards.push({
      cardId: `card_exp_${pm.masteryId}`,
      kind: 'class_expertise',
      primaryClassId: pm.classId,
      primaryMasteryId: pm.masteryId,
      secondaryClassId: pm.classId,
      pairIdOrExpertiseId: exp.expertiseId,
      normalEntryNodeIds: [...baseEntries],
      status: 'unimplemented',
    });
  }
  return Object.freeze(cards);
}

export const V4_VALIDATION_CARDS: readonly ValidationCardMetaV4[] = buildValidationCardCatalog();

export const V4_STATIC_REGISTRY_BUNDLE: StaticRegistryBundleV4 = Object.freeze({
  classes: V4_CLASSES,
  primaryMasteries: V4_PRIMARY_MASTERIES,
  secondaryMasteries: V4_SECONDARY_MASTERIES,
  classExpertises: V4_CLASS_EXPERTISES,
  dualPairs: V4_DUAL_PAIRS,
  normalAcquisitionNodes: V4_NORMAL_ACQUISITION_NODES,
  validationCards: V4_VALIDATION_CARDS,
});
