/**
 * PerpetualDusk V4 · Static Registry & Build Schema Validator (P0 Gate)
 * Rejects duplicate IDs, dangling references, 2-hop/cyclic transmutations (A->B->C),
 * same-class dual-classing, negative cooldowns/rates, and NaN/Infinity with exact fieldPath.
 */

import type { SkillSlotSpecV4 } from './actions.js';
import { V4_TIME_DOMAINS, V4_KEYSTONE_TEMPLATES } from './actions.js';
import type {
  CharacterBuildSpecV4,
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  DualPairAdaptationV4,
  MasteryDefinitionV4,
  NormalAcquisitionNodeV4,
  SecondaryMasteryDefinitionV4,
  ValidationCardMetaV4,
} from './build.js';
import type { TransmutationChannelSpecV4 } from './elements.js';
import { V4_BASE_KINDS, V4_ELEMENTS } from './elements.js';
import { V4_POINT_BUDGET } from './ids.js';

export interface SchemaIssueV4 {
  readonly code: string;
  readonly fieldPath: string;
  readonly message: string;
}

export interface StaticRegistryBundleV4 {
  readonly classes: readonly ClassDefinitionV4[];
  readonly primaryMasteries: readonly MasteryDefinitionV4[];
  readonly secondaryMasteries: readonly SecondaryMasteryDefinitionV4[];
  readonly classExpertises: readonly ClassExpertiseDefinitionV4[];
  readonly dualPairs: readonly DualPairAdaptationV4[];
  readonly normalAcquisitionNodes: readonly NormalAcquisitionNodeV4[];
  readonly validationCards: readonly ValidationCardMetaV4[];
}

function checkFiniteNonNeg(val: number, fieldPath: string, issues: SchemaIssueV4[]): void {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    issues.push({ code: 'NON_FINITE_NUMBER', fieldPath, message: 'Expected finite number, got NaN/Infinity' });
  } else if (val < 0) {
    issues.push({ code: 'NEGATIVE_VALUE', fieldPath, message: `Expected non-negative value, got ${val}` });
  }
}

function validateSkillSlot(slot: SkillSlotSpecV4, basePath: string, issues: SchemaIssueV4[]): void {
  if (!(V4_TIME_DOMAINS as readonly string[]).includes(slot.timeDomain)) {
    issues.push({ code: 'INVALID_TIME_DOMAIN', fieldPath: `${basePath}.timeDomain`, message: `Unknown timeDomain ${slot.timeDomain}` });
  }
  checkFiniteNonNeg(slot.baseFrames, `${basePath}.baseFrames`, issues);
  if (Number.isFinite(slot.baseFrames) && slot.baseFrames < 1) {
    issues.push({ code: 'INVALID_BASE_FRAMES', fieldPath: `${basePath}.baseFrames`, message: 'baseFrames must be >= 1' });
  }
  checkFiniteNonNeg(slot.baseCooldownFrames, `${basePath}.baseCooldownFrames`, issues);
  checkFiniteNonNeg(slot.manaCost, `${basePath}.manaCost`, issues);
  if (slot.lifeCost !== undefined) checkFiniteNonNeg(slot.lifeCost, `${basePath}.lifeCost`, issues);
  if (slot.components.length === 0) {
    issues.push({ code: 'EMPTY_COMPONENTS', fieldPath: `${basePath}.components`, message: 'Skill must declare >= 1 action component' });
  }
  slot.components.forEach((comp, idx) => {
    const cp = `${basePath}.components[${idx}]`;
    if (!(V4_BASE_KINDS as readonly string[]).includes(comp.baseKind)) {
      issues.push({ code: 'INVALID_BASE_KIND', fieldPath: `${cp}.baseKind`, message: `Invalid BaseKindV4 ${comp.baseKind}` });
    }
    if (!(V4_ELEMENTS as readonly string[]).includes(comp.nativeElement)) {
      issues.push({ code: 'INVALID_ELEMENT', fieldPath: `${cp}.nativeElement`, message: `Invalid ElementV4 ${comp.nativeElement}` });
    }
    checkFiniteNonNeg(comp.routeMultiplier, `${cp}.routeMultiplier`, issues);
    checkFiniteNonNeg(comp.effectiveness, `${cp}.effectiveness`, issues);
    checkFiniteNonNeg(comp.segmentWeight, `${cp}.segmentWeight`, issues);
  });
}

export function validateTransmutationDag(
  channels: readonly { readonly channel: TransmutationChannelSpecV4; readonly fieldPath: string }[],
  issues: SchemaIssueV4[],
): void {
  const outFromNode = new Map<string, { to: string; fieldPath: string }[]>();
  for (const item of channels) {
    const ch = item.channel;
    if (ch.kind === 'attribute_transmute') {
      if (!ch.inputStat || !ch.outputStat) {
        issues.push({ code: 'MISSING_TRANSMUTE_ENDPOINTS', fieldPath: item.fieldPath, message: 'attribute_transmute requires inputStat & outputStat' });
        continue;
      }
      if (ch.inputStat === ch.outputStat) {
        issues.push({ code: 'TRANSMUTE_SELF_LOOP', fieldPath: `${item.fieldPath}.outputStat`, message: `Self-loop transmutation ${ch.inputStat} -> ${ch.outputStat}` });
        continue;
      }
      checkFiniteNonNeg(ch.xMin ?? 0, `${item.fieldPath}.xMin`, issues);
      checkFiniteNonNeg(ch.xMax ?? 0, `${item.fieldPath}.xMax`, issues);
      checkFiniteNonNeg(ch.slopePerPoint ?? 0, `${item.fieldPath}.slopePerPoint`, issues);
      if ((ch.xMax ?? 0) < (ch.xMin ?? 0)) {
        issues.push({ code: 'INVALID_TRANSMUTE_BOUNDS', fieldPath: `${item.fieldPath}.xMax`, message: 'xMax must be >= xMin' });
      }
      const list = outFromNode.get(ch.inputStat) ?? [];
      list.push({ to: ch.outputStat, fieldPath: item.fieldPath });
      outFromNode.set(ch.inputStat, list);
    } else {
      const froms = ch.fromElements ?? [];
      const tos = ch.toElements ?? [];
      if (froms.length === 0 || tos.length === 0 || tos.length > 2 || new Set(tos).size !== tos.length) {
        issues.push({ code: 'MISSING_CONVERSION_ELEMENTS', fieldPath: item.fieldPath, message: 'stage3_conversion requires non-empty fromElements & 1..2 distinct toElements' });
        continue;
      }
      if (!froms.some((s) => tos.some((d) => d !== s))) {
        issues.push({ code: 'SAME_ELEMENT_CONVERSION', fieldPath: `${item.fieldPath}.toElements`, message: 'Stage-3 conversion must convert at least one distinct element pair' });
      }
      checkFiniteNonNeg(ch.maxConversionAt15 ?? 0, `${item.fieldPath}.maxConversionAt15`, issues);
      if ((ch.maxConversionAt15 ?? 0) > 1) {
        issues.push({ code: 'CONVERSION_OVER_100_PCT', fieldPath: `${item.fieldPath}.maxConversionAt15`, message: 'Stage-3 single channel maxConversionAt15 cannot exceed 1.0' });
      }
    }
  }

  for (const [a, edgesAB] of outFromNode.entries()) {
    for (const edgeAB of edgesAB) {
      const b = edgeAB.to;
      const edgesBC = outFromNode.get(b);
      if (edgesBC && edgesBC.length > 0) {
        for (const edgeBC of edgesBC) {
          issues.push({
            code: 'MULTI_HOP_OR_CYCLIC_TRANSMUTATION',
            fieldPath: `${edgeBC.fieldPath}.inputStat`,
            message: `2-hop/cyclic transmutation forbidden (max DAG depth = 1): ${a} -> ${b} -> ${edgeBC.to}`,
          });
        }
      }
    }
  }
}

function validateMasteryBlocks(
  bundle: StaticRegistryBundleV4,
  classIds: Set<string>,
  primaryMasteryToClass: Map<string, string>,
  allChannels: { channel: TransmutationChannelSpecV4; fieldPath: string }[],
  issues: SchemaIssueV4[],
): Set<string> {
  const secMasteryIds = new Set<string>();
  bundle.primaryMasteries.forEach((pm, i) => {
    const bp = `primaryMasteries[${i}]`;
    if (primaryMasteryToClass.has(pm.masteryId)) {
      issues.push({ code: 'DUPLICATE_MASTERY_ID', fieldPath: `${bp}.masteryId`, message: `Duplicate masteryId ${pm.masteryId}` });
    }
    if (!classIds.has(pm.classId)) {
      issues.push({ code: 'DANGLING_CLASS_REF', fieldPath: `${bp}.classId`, message: `Unknown classId ${pm.classId}` });
    }
    primaryMasteryToClass.set(pm.masteryId, pm.classId);
    (['P', 'Q', 'T', 'U'] as const).forEach((s) => validateSkillSlot(pm.slots[s], `${bp}.slots.${s}`, issues));
  });

  bundle.secondaryMasteries.forEach((sm, i) => {
    const bp = `secondaryMasteries[${i}]`;
    if (secMasteryIds.has(sm.masteryId)) {
      issues.push({ code: 'DUPLICATE_SECONDARY_MASTERY_ID', fieldPath: `${bp}.masteryId`, message: `Duplicate secondary masteryId ${sm.masteryId}` });
    }
    secMasteryIds.add(sm.masteryId);
    if (!primaryMasteryToClass.has(sm.masteryId)) {
      issues.push({ code: 'DANGLING_MASTERY_REF', fieldPath: `${bp}.masteryId`, message: `Secondary mastery ${sm.masteryId} not in primaryMasteries` });
    }
    sm.transmutationChannels.forEach((ch, ci) => {
      allChannels.push({ channel: ch, fieldPath: `${bp}.transmutationChannels[${ci}]` });
    });
  });
  return secMasteryIds;
}

function validatePairsAndCards(
  bundle: StaticRegistryBundleV4,
  classIds: Set<string>,
  primaryMasteryToClass: Map<string, string>,
  allChannels: { channel: TransmutationChannelSpecV4; fieldPath: string }[],
  issues: SchemaIssueV4[],
): void {
  const expertiseIds = new Set<string>();
  bundle.classExpertises.forEach((ce, i) => {
    const bp = `classExpertises[${i}]`;
    if (expertiseIds.has(ce.expertiseId)) {
      issues.push({ code: 'DUPLICATE_EXPERTISE_ID', fieldPath: `${bp}.expertiseId`, message: `Duplicate expertiseId ${ce.expertiseId}` });
    }
    expertiseIds.add(ce.expertiseId);
    if (!classIds.has(ce.classId)) {
      issues.push({ code: 'DANGLING_CLASS_REF', fieldPath: `${bp}.classId`, message: `Unknown classId ${ce.classId}` });
    }
    ce.transmutationChannels.forEach((ch, ci) => {
      allChannels.push({ channel: ch, fieldPath: `${bp}.transmutationChannels[${ci}]` });
    });
  });

  const pairIds = new Set<string>();
  bundle.dualPairs.forEach((dp, i) => {
    const bp = `dualPairs[${i}]`;
    if (pairIds.has(dp.pairId)) {
      issues.push({ code: 'DUPLICATE_PAIR_ID', fieldPath: `${bp}.pairId`, message: `Duplicate pairId ${dp.pairId}` });
    }
    pairIds.add(dp.pairId);
    if (dp.primaryClassId === dp.secondaryClassId) {
      issues.push({ code: 'SAME_CLASS_DUAL_PAIR', fieldPath: `${bp}.secondaryClassId`, message: `Dual pair cannot target same class ${dp.primaryClassId}` });
    }
    dp.variants.forEach((v, vi) => {
      const vp = `${bp}.variants[${vi}]`;
      if (primaryMasteryToClass.get(v.secondaryMasteryId) !== dp.secondaryClassId) {
        issues.push({ code: 'DANGLING_VARIANT_MASTERY', fieldPath: `${vp}.secondaryMasteryId`, message: `Variant mastery ${v.secondaryMasteryId} does not belong to ${dp.secondaryClassId}` });
      }
      if (!(V4_KEYSTONE_TEMPLATES as readonly string[]).includes(v.template)) {
        issues.push({ code: 'INVALID_KEYSTONE_TEMPLATE', fieldPath: `${vp}.template`, message: `Invalid template ${v.template}` });
      }
    });
  });

  const nodeIds = new Set<string>();
  bundle.normalAcquisitionNodes.forEach((n, i) => {
    if (nodeIds.has(n.nodeId)) {
      issues.push({ code: 'DUPLICATE_ACQUISITION_NODE_ID', fieldPath: `normalAcquisitionNodes[${i}].nodeId`, message: `Duplicate nodeId ${n.nodeId}` });
    }
    nodeIds.add(n.nodeId);
  });

  const cardIds = new Set<string>();
  bundle.validationCards.forEach((card, i) => {
    const bp = `validationCards[${i}]`;
    if (cardIds.has(card.cardId)) {
      issues.push({ code: 'DUPLICATE_CARD_ID', fieldPath: `${bp}.cardId`, message: `Duplicate cardId ${card.cardId}` });
    }
    cardIds.add(card.cardId);
    if (card.kind === 'dual_class' && card.primaryClassId === card.secondaryClassId) {
      issues.push({ code: 'SAME_CLASS_DUAL_CARD', fieldPath: `${bp}.secondaryClassId`, message: 'dual_class card cannot have primaryClassId === secondaryClassId' });
    }
    if (card.kind === 'dual_class' && !pairIds.has(card.pairIdOrExpertiseId)) {
      issues.push({ code: 'DANGLING_PAIR_REF', fieldPath: `${bp}.pairIdOrExpertiseId`, message: `Unknown pairId ${card.pairIdOrExpertiseId}` });
    }
    if (card.kind === 'class_expertise' && !expertiseIds.has(card.pairIdOrExpertiseId)) {
      issues.push({ code: 'DANGLING_EXPERTISE_REF', fieldPath: `${bp}.pairIdOrExpertiseId`, message: `Unknown expertiseId ${card.pairIdOrExpertiseId}` });
    }
    card.normalEntryNodeIds.forEach((nid, ni) => {
      if (!nodeIds.has(nid)) {
        issues.push({ code: 'DANGLING_ACQUISITION_NODE', fieldPath: `${bp}.normalEntryNodeIds[${ni}]`, message: `Unknown acquisition nodeId ${nid}` });
      }
    });
  });
}

export function validateRegistryBundleV4(bundle: StaticRegistryBundleV4): readonly SchemaIssueV4[] {
  const issues: SchemaIssueV4[] = [];
  const classIds = new Set<string>();
  bundle.classes.forEach((cls, i) => {
    const bp = `classes[${i}]`;
    if (classIds.has(cls.classId)) {
      issues.push({ code: 'DUPLICATE_CLASS_ID', fieldPath: `${bp}.classId`, message: `Duplicate classId ${cls.classId}` });
    }
    classIds.add(cls.classId);
  });

  const primaryMasteryToClass = new Map<string, string>();
  const allChannels: { channel: TransmutationChannelSpecV4; fieldPath: string }[] = [];
  validateMasteryBlocks(bundle, classIds, primaryMasteryToClass, allChannels, issues);

  bundle.classes.forEach((cls, i) => {
    cls.masteryIds.forEach((mid, mi) => {
      const owner = primaryMasteryToClass.get(mid);
      if (!owner) {
        issues.push({ code: 'DANGLING_MASTERY_IN_CLASS', fieldPath: `classes[${i}].masteryIds[${mi}]`, message: `Dangling masteryId ${mid}` });
      } else if (owner !== cls.classId) {
        issues.push({ code: 'CROSS_CLASS_MASTERY_OWNERSHIP', fieldPath: `classes[${i}].masteryIds[${mi}]`, message: `Mastery ${mid} owned by ${owner}` });
      }
    });
  });

  validatePairsAndCards(bundle, classIds, primaryMasteryToClass, allChannels, issues);
  validateTransmutationDag(allChannels, issues);
  return issues;
}

export function validateBuildSpecV4(
  build: CharacterBuildSpecV4,
  bundle: StaticRegistryBundleV4,
): readonly SchemaIssueV4[] {
  const issues: SchemaIssueV4[] = [];
  const pmMap = new Map(bundle.primaryMasteries.map((m) => [m.masteryId, m]));
  const smMap = new Map(bundle.secondaryMasteries.map((m) => [m.masteryId, m]));
  const pm = pmMap.get(build.primaryMasteryId);

  if (!pm || pm.classId !== build.primaryClassId) {
    issues.push({ code: 'INVALID_PRIMARY_MASTERY', fieldPath: 'primaryMasteryId', message: 'Primary mastery missing or mismatched with primaryClassId' });
  }

  let priSum = 0;
  (['P', 'Q', 'T', 'U'] as const).forEach((s) => {
    const v = build.primaryPoints[s];
    checkFiniteNonNeg(v, `primaryPoints.${s}`, issues);
    if (Number.isFinite(v) && !Number.isInteger(v)) {
      issues.push({ code: 'NON_INTEGER_POINTS', fieldPath: `primaryPoints.${s}`, message: `Slot ${s} points must be integer` });
    }
    if (v > V4_POINT_BUDGET.slotCaps[s]) {
      issues.push({ code: 'PRIMARY_SLOT_OVER_CAP', fieldPath: `primaryPoints.${s}`, message: `Slot ${s} exceeds cap ${V4_POINT_BUDGET.slotCaps[s]}` });
    }
    priSum += Number.isFinite(v) ? v : 0;
  });
  if (priSum > V4_POINT_BUDGET.maxPrimaryHardPoints) {
    issues.push({ code: 'PRIMARY_POOL_OVER_65', fieldPath: 'primaryPoints', message: `Primary points ${priSum} > 65` });
  }

  let secSum = 0;
  (['r', 't', 'inh', 'k'] as const).forEach((col) => {
    const v = build.secondaryPoints[col];
    checkFiniteNonNeg(v, `secondaryPoints.${col}`, issues);
    if (Number.isFinite(v) && !Number.isInteger(v)) {
      issues.push({ code: 'NON_INTEGER_POINTS', fieldPath: `secondaryPoints.${col}`, message: `Column ${col} points must be integer` });
    }
    if (v > V4_POINT_BUDGET.secondaryColumnCap) {
      issues.push({ code: 'SECONDARY_COL_OVER_15', fieldPath: `secondaryPoints.${col}`, message: `Column ${col} exceeds 15` });
    }
    secSum += Number.isFinite(v) ? v : 0;
  });
  if (secSum > V4_POINT_BUDGET.maxSecondaryHardPoints) {
    issues.push({ code: 'SECONDARY_POOL_OVER_35', fieldPath: 'secondaryPoints', message: `Secondary points ${secSum} > 35` });
  }
  if (build.level < V4_POINT_BUDGET.secondaryUnlockLevel && secSum > 0) {
    issues.push({ code: 'SECONDARY_LOCKED_BEFORE_LV10', fieldPath: 'secondaryPoints', message: `Secondary points locked before Lv.${V4_POINT_BUDGET.secondaryUnlockLevel}` });
  }
  (['str', 'dex', 'vit', 'ene'] as const).forEach((attr) => {
    const av = build.allocatedAttributes[attr];
    checkFiniteNonNeg(av, `allocatedAttributes.${attr}`, issues);
    if (Number.isFinite(av) && !Number.isInteger(av)) {
      issues.push({ code: 'NON_INTEGER_ATTR', fieldPath: `allocatedAttributes.${attr}`, message: `Attribute ${attr} must be integer` });
    }
  });

  if (build.secondary.kind === 'dual_class') {
    if (build.secondary.secondaryClassId === build.primaryClassId) {
      issues.push({ code: 'SAME_CLASS_DUAL_SPEC', fieldPath: 'secondary.secondaryClassId', message: 'dual_class cannot pick primaryClassId as secondaryClassId' });
    }
    const sm = build.secondary.secondaryMasteryId ? smMap.get(build.secondary.secondaryMasteryId) : undefined;
    if (!sm || sm.classId !== build.secondary.secondaryClassId) {
      issues.push({ code: 'DANGLING_SECONDARY_MASTERY', fieldPath: 'secondary.secondaryMasteryId', message: 'Unknown or mismatched secondaryMasteryId' });
    }
  }

  const sec = build.secondary;
  const expertise = bundle.classExpertises.find(e => e.classId === build.primaryClassId);
  const def = sec.kind === 'class_expertise' ? expertise : sec.kind === 'dual_class' && sec.secondaryMasteryId ? smMap.get(sec.secondaryMasteryId) : undefined;
  const invalid = (field: string, message: string) => issues.push({code:'INVALID_SECONDARY_CHOICE',fieldPath:`secondary.${field}`,message});
  if (sec.kind === 'class_expertise' && (!expertise || sec.secondaryClassId || sec.secondaryMasteryId ||
      (sec.keystoneAdaptationId && sec.keystoneAdaptationId !== expertise.keystoneAdaptations[build.primaryMasteryId]?.adaptationId))) invalid('keystoneAdaptationId','精研必须匹配主专精');
  if (sec.kind === 'none' && Object.values(build.secondaryPoints).some(n=>n>0)) invalid('kind','副系未选择');
  if (sec.resonanceChoiceId && !def?.resonanceChoices.some(c=>c.choiceId===sec.resonanceChoiceId)) invalid('resonanceChoiceId','共鸣不匹配');
  if (sec.inheritanceChoiceId && !def?.inheritanceChoices.some(c=>c.choiceId===sec.inheritanceChoiceId)) invalid('inheritanceChoiceId','传承不匹配');
  const ids = new Set<string>();
  for (const {channelId,points} of sec.transmutationChannels) {
    if (!Number.isInteger(points) || points <= 0 || ids.has(channelId) || !def?.transmutationChannels.some(c=>c.channelId===channelId)) invalid('transmutationChannels','转化通道或点数无效');
    ids.add(channelId);
  }
  if (build.secondary.transmutationChannels.length > 2) {
    issues.push({ code: 'TOO_MANY_TRANSMUTE_CHANNELS', fieldPath: 'secondary.transmutationChannels', message: 'At most 2 transmutation channels allowed' });
  }
  if (build.secondary.transmutationChannels.length === 2 && build.secondaryPoints.t < V4_POINT_BUDGET.dualTransmuteUnlockPoints) {
    issues.push({ code: 'DUAL_TRANSMUTE_REQUIRES_T10', fieldPath: 'secondary.transmutationChannels', message: 'Dual transmutation channels require t >= 10' });
  }

  return issues;
}
