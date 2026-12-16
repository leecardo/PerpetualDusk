/**
 * PerpetualDusk V4.1 · Pure Zero-DOM Host Slot -> CharacterBuildSpecV4 Synchronizer
 * Plus Single-Class Expertise (`class_expertise`) Projection for Secondary Tree UI.
 */

import type {
  BranchChoiceV4,
  CharacterBuildSpecV4,
  ClassIdV4,
  SecondaryIdentitySpecV4,
} from '../contracts/index.js';
import { V4_POINT_BUDGET, validateBuildSpecV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { computeSkillPointBudgetsV4 } from '../progression/pointSchedule.js';
import { UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';
import { getPrimaryDoctrineV2, type ProjectedSecondaryDoctrineViewV4 } from './shellMasteryProjectionV4.js';

const HOST_PRI_MAP: Readonly<Record<string, { readonly classId: ClassIdV4; readonly num: string }>> = {
  storm_sorcery: { classId: 'c1_elementalist', num: '1' },
  necrotic_artifice: { classId: 'c2_necromancer', num: '2' },
  horadric_arcanist: { classId: 'c3_astromancer', num: '3' },
  zealot_penitent: { classId: 'c4_bloodsworn', num: '4' },
  holy_crusader: { classId: 'c5_paladin', num: '5' },
  shadow_assassin: { classId: 'c6_assassin', num: '6' },
  valkyrie_ranger: { classId: 'c7_ranger', num: '7' },
  primal_druid: { classId: 'c8_druid', num: '8' },
};

function clampInt(val: unknown, lo: number, hi: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function extractPrimaryPoints(sl: any, docChar: string, prev: CharacterBuildSpecV4['primaryPoints'], maxPriBudget: number): { P: number; Q: number; T: number; U: number } {
  const caps = V4_POINT_BUDGET.slotCaps;
  const cb = sl?.charBuild;
  let P = prev.P;
  let Q = prev.Q;
  let T = prev.T;
  let U = prev.U;

  if (cb && Array.isArray(cb.priSkills)) {
    T = clampInt(cb.priSkills[0], 0, caps.T);
    P = clampInt(cb.priSkills[1], 0, caps.P);
    if (docChar === 'C') {
      const dView = getPrimaryDoctrineV2(sl?.primaryMastery || 'zealot_penitent', 'C');
      const ranks = sl?.charBuildV2?.priRanks ?? {};
      Q = clampInt(ranks[dView.slots.aoe.id] ?? 0, 0, caps.Q);
      U = clampInt(ranks[dView.slots.single.id] ?? 0, 0, caps.U);
    } else if (docChar === 'B') {
      Q = clampInt(cb.priSkills[4], 0, caps.Q);
      U = clampInt(cb.priSkills[5], 0, caps.U);
    } else {
      Q = clampInt(cb.priSkills[2], 0, caps.Q);
      U = clampInt(cb.priSkills[3], 0, caps.U);
    }
  } else if (sl?.build?.priSkills) {
    const ps = sl.build.priSkills;
    T = clampInt(ps.curse_lr ?? prev.T, 0, caps.T);
    P = clampInt(ps.static_field ?? prev.P, 0, caps.P);
    Q = clampInt(ps.chain_light ?? prev.Q, 0, caps.Q);
    U = clampInt(ps.light_bolt ?? prev.U, 0, caps.U);
  }

  let over = P + Q + T + U - Math.min(V4_POINT_BUDGET.maxPrimaryHardPoints, maxPriBudget);
  if (over > 0) {
    const cutT = Math.min(over, T); T -= cutT; over -= cutT;
    const cutU = Math.min(over, U); U -= cutU; over -= cutU;
    const cutP = Math.min(over, P); P -= cutP; over -= cutP;
    const cutQ = Math.min(over, Q); Q -= cutQ;
  }
  return { P, Q, T, U };
}

function extractSecondarySpecAndPoints(
  sl: any,
  hostLevel: number,
  priClassId: ClassIdV4,
  priMasteryId: string,
  priSum: number,
  maxSecBudget: number,
): { readonly secondary: SecondaryIdentitySpecV4; readonly secondaryPoints: CharacterBuildSpecV4['secondaryPoints'] } {
  const cb = sl?.charBuild;
  const rawArr = Array.isArray(cb?.secSkills) ? cb.secSkills : [0, 0, 0, 0];
  const s0 = clampInt(rawArr[0], 0, 12);
  const s1 = clampInt(rawArr[1], 0, 12);
  const s2 = clampInt(rawArr[2], 0, 12);
  const s3 = clampInt(rawArr[3], 0, 12);
  const totalSec = Math.min(V4_POINT_BUDGET.maxSecondaryHardPoints, maxSecBudget, s0 + s1 + s2 + s3);

  if (hostLevel < V4_POINT_BUDGET.secondaryUnlockLevel && totalSec === 0) {
    return {
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    };
  }

  const colCap = V4_POINT_BUDGET.secondaryColumnCap;
  let k = totalSec >= 6 && priSum >= 10 ? Math.min(colCap, Math.max(1, Math.floor(totalSec / 6))) : 0;
  let rem = totalSec - k;
  const inh = Math.min(colCap, rem, s3); rem -= inh;
  const t = Math.min(colCap, rem, s2); rem -= t;
  const r = Math.min(colCap, rem, s0 + s1); rem -= r;
  k = Math.min(colCap, k + rem);

  const isExpertise = cb?.secMode === 'class_expertise' || (sl?.secondaryMastery && sl.secondaryMastery === sl?.primaryMastery);
  const wantedInh = typeof cb?.secInhChoiceId === 'string' ? cb.secInhChoiceId : undefined;

  if (isExpertise) {
    const ce = V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((x) => x.classId === priClassId);
    const inhId = ce?.inheritanceChoices.find((x) => x.choiceId === wantedInh)?.choiceId ?? ce?.inheritanceChoices[0]?.choiceId;
    const resId = ce?.resonanceChoices[0]?.choiceId;
    const ch0 = ce?.transmutationChannels[0]?.channelId;
    const ksId = ce?.keystoneAdaptations[priMasteryId]?.adaptationId;
    return {
      secondary: {
        kind: 'class_expertise',
        resonanceChoiceId: resId,
        inheritanceChoiceId: inhId,
        keystoneAdaptationId: ksId,
        transmutationChannels: t > 0 && ch0 ? [{ channelId: ch0, points: t }] : [],
      },
      secondaryPoints: { r, t, inh, k },
    };
  }

  const secInfo = HOST_PRI_MAP[String(sl?.secondaryMastery || '')];
  if (!secInfo || secInfo.classId === priClassId) {
    return {
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    };
  }
  const rawSecDoc = String(cb?.secDoctrine || sl?.build?.secDoctrine || 'A').toUpperCase();
  const secSupportsC = secInfo.num === '4' || secInfo.num === '8';
  const secDoc = rawSecDoc === 'C' && secSupportsC ? 'C' : rawSecDoc === 'B' ? 'B' : 'A';
  const secMasteryId = `${secInfo.num}${secDoc}`;
  const sm = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((x) => x.masteryId === secMasteryId);
  if (!sm) {
    return {
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    };
  }
  const inhId = sm.inheritanceChoices.find((x) => x.choiceId === wantedInh)?.choiceId ?? sm.inheritanceChoices[0]?.choiceId;
  const resId = sm.resonanceChoices[0]?.choiceId;
  const ch0 = sm.transmutationChannels[0]?.channelId;
  return {
    secondary: {
      kind: 'dual_class',
      secondaryClassId: secInfo.classId,
      secondaryMasteryId: secMasteryId,
      resonanceChoiceId: resId,
      inheritanceChoiceId: inhId,
      transmutationChannels: t > 0 && ch0 ? [{ channelId: ch0, points: t }] : [],
    },
    secondaryPoints: { r, t, inh, k },
  };
}

export function computeSyncedV4BuildFromHostSlotV4(
  sl: any,
  prevBuild: CharacterBuildSpecV4,
): { readonly nextBuild: CharacterBuildSpecV4; readonly changed: boolean } {
  const hostLevel = clampInt(sl?.level || 1, 1, 99);
  const cb = sl?.charBuild;
  const hostAttrs = sl?.build?.attrs ?? {};
  const normalUnlockedActs = Array.isArray(sl?.unlockedActsByDiff?.normal) ? sl.unlockedActsByDiff.normal.length : 0;
  const legacyWaypointActs = Array.isArray(sl?.unlockedWaypointActs) ? sl.unlockedWaypointActs.length : 0;
  const clearedNormalBosses = Array.isArray(sl?.dagNodes)
    ? sl.dagNodes.filter((n: any) => n && n.type === 'boss' && n.cleared).length
    : 0;
  const clearedActs = Math.max(normalUnlockedActs, legacyWaypointActs, clearedNormalBosses);
  const isBeyondNormal = sl?.difficulty === 'nightmare' || sl?.difficulty === 'hell' || (sl?.hellTormentTier || 0) >= 1;
  const nextMilestones = clampInt(isBeyondNormal ? 5 : Math.max(prevBuild.normalMilestonesCleared, clearedActs), 0, 5);
  const budget = computeSkillPointBudgetsV4(hostLevel, nextMilestones);

  let aStr = clampInt(cb?.str ?? hostAttrs.str ?? 0, 0, 999);
  let aDex = clampInt(cb?.dex ?? hostAttrs.dex ?? 0, 0, 999);
  let aVit = clampInt(cb?.vit ?? hostAttrs.vit ?? 0, 0, 999);
  let aEne = clampInt(cb?.ene ?? hostAttrs.ene ?? 0, 0, 999);
  let attrOver = aStr + aDex + aVit + aEne - budget.freeAttributePoints;
  if (attrOver > 0) {
    const cV = Math.min(attrOver, aVit); aVit -= cV; attrOver -= cV;
    const cS = Math.min(attrOver, aStr); aStr -= cS; attrOver -= cS;
    const cD = Math.min(attrOver, aDex); aDex -= cD; attrOver -= cD;
    const cE = Math.min(attrOver, aEne); aEne -= cE;
  }
  const nextAlloc = { str: aStr, dex: aDex, vit: aVit, ene: aEne };

  const mapInfo = HOST_PRI_MAP[String(sl?.primaryMastery || '')];
  const rawDoc = String(cb?.doctrine || sl?.build?.doctrine || sl?.charBuildV2?.priDoctrine || 'A').toUpperCase();
  const supportsC = mapInfo?.num === '4' || mapInfo?.num === '8';
  const docChar = rawDoc === 'C' && supportsC ? 'C' : rawDoc === 'B' ? 'B' : 'A';
  const nextMasteryId = mapInfo ? `${mapInfo.num}${docChar}` : prevBuild.primaryMasteryId;
  const nextClassId = mapInfo ? mapInfo.classId : prevBuild.primaryClassId;

  const nextPriPts = extractPrimaryPoints(sl, docChar, prevBuild.primaryPoints, budget.maxPrimaryPoints);
  const priSum = nextPriPts.P + nextPriPts.Q + nextPriPts.T + nextPriPts.U;
  const rawBranch = cb?.branchChoice ?? sl?.build?.branchChoice;
  const nextBranch: BranchChoiceV4 =
    priSum >= V4_POINT_BUDGET.branchUnlockHardPoints && (rawBranch === 'L' || rawBranch === 'R') ? rawBranch : 'none';

  const { secondary, secondaryPoints } = extractSecondarySpecAndPoints(sl, hostLevel, nextClassId, nextMasteryId, priSum, budget.maxSecondaryPoints);

  const candidate: CharacterBuildSpecV4 = {
    ...prevBuild,
    level: hostLevel,
    normalMilestonesCleared: nextMilestones,
    primaryClassId: nextClassId,
    primaryMasteryId: nextMasteryId,
    primaryPoints: nextPriPts,
    branchChoice: nextBranch,
    secondary,
    secondaryPoints,
    allocatedAttributes: nextAlloc,
  };

  const issues = validateBuildSpecV4(candidate, V4_STATIC_REGISTRY_BUNDLE);
  const safeBuild = issues.length === 0 ? candidate : {
    ...candidate,
    secondary: prevBuild.secondary.kind === 'dual_class' && prevBuild.secondary.secondaryClassId === nextClassId
      ? { kind: 'none' as const, transmutationChannels: [] }
      : prevBuild.secondary,
    secondaryPoints: prevBuild.secondary.kind === 'dual_class' && prevBuild.secondary.secondaryClassId === nextClassId
      ? { r: 0, t: 0, inh: 0, k: 0 }
      : prevBuild.secondaryPoints,
  };

  const changed = JSON.stringify(safeBuild) !== JSON.stringify(prevBuild);
  return { nextBuild: safeBuild, changed };
}

export function getClassExpertiseViewV4(
  primaryUiKey: string,
  priDocCode = 'A',
  selectedInhId?: string | null,
): ProjectedSecondaryDoctrineViewV4 {
  const classId = UI_KEY_TO_V4_CLASS_ID[primaryUiKey as LegacyUiMasteryKey] ?? 'c1_elementalist';
  const ce = V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((x) => x.classId === classId) ?? V4_STATIC_REGISTRY_BUNDLE.classExpertises[0];
  const num = HOST_PRI_MAP[primaryUiKey]?.num ?? '1';
  const supportsC = num === '4' || num === '8';
  const doc = priDocCode === 'C' && supportsC ? 'C' : priDocCode === 'B' ? 'B' : 'A';
  const mCode = `${num}${doc}`;
  const ksAdapt = ce.keystoneAdaptations[mCode] ?? Object.values(ce.keystoneAdaptations)[0];
  const convElem =
    ce.transmutationChannels.find((c) => c.toElement)?.toElement ??
    (classId === 'c4_bloodsworn' || classId === 'c7_ranger' ? 'phys' : classId === 'c2_necromancer' ? 'poison' : classId === 'c5_paladin' || classId === 'c6_assassin' ? 'fire' : 'magic');
  const inhList = ce.inheritanceChoices;
  const chosenInh = inhList.find((x) => x.choiceId === selectedInhId) ?? inhList[0];
  const transSummary = ce.transmutationChannels.map((c) => c.label).join(' ＋ ');
  const inhSummary = inhList.map((x) => x.label).join(' / ');
  return {
    code: 'A',
    masteryCodeV4: mCode,
    title: ce.label,
    infusionTag: 'Bastion',
    conversionElement: convElem,
    transmutationSummary: transSummary,
    inheritanceChoices: inhList.map((x) => ({
      id: x.choiceId,
      label: x.label,
      desc: x.replacesSlot ? `深化并强化 [${x.replacesSlot}] 槽核心机制` : x.grantsSecondResource ? '开启本职二阶专属资源池协同' : '提供本职专属高阶传承被动与周期爆发',
    })),
    passiveNodes: [0, 1, 2].map((idx) => {
      const rc = ce.resonanceChoices[idx % ce.resonanceChoices.length];
      const ch = ce.transmutationChannels[idx % ce.transmutationChannels.length];
      const label = rc?.label ?? `${ce.label}精研 ${idx + 1}`;
      return {
        id: `${ce.expertiseId}_res_${idx}`,
        slotIndex: idx as 0 | 1 | 2,
        name: `精研·${label}`,
        desc: `深化【${label}】本职纯修威力，并强化【${ch?.label ?? transSummary}】属性收益`,
        maxRank: 12 as const,
        modifiers: [{ stat: 'inc_dmg_all', mode: 'per_rank' as const, value: 3.5 }],
      };
    }),
    crossSkill: {
      id: chosenInh?.choiceId ?? `${ce.expertiseId}_inh`,
      name: `传承·${chosenInh?.label ?? ce.label}`,
      maxRank: 12 as const,
      elementWeights: { [convElem]: 1 } as Record<string, number>,
      baseCooldownTicks: 45,
      basePowerAtLv1: 48,
      powerPerEffRank: 14,
      baselineBpAt3Pts: 13,
    },
    manifestation: {
      id: `${ce.expertiseId}_manifest`,
      title: `${ce.label}·纯修宗师显化`,
      kind: 'battlefield_aura' as const,
      elementWeights: { [convElem]: 1 } as Record<string, number>,
      tickPeriod: 25,
      basePulsePower: 42,
      targetCap: 4,
      procCoeff: 0.55,
      passiveBonusesAt18: [{ stat: 'inc_dmg_all', value: 18 }],
      summary: `${ksAdapt?.summary ?? '深化本职核心循环'} · 转化【${transSummary}】`,
      budgetBp: 25 as const,
    },
    nicheSummary: `本职宗师深化【${ksAdapt?.summary ?? inhSummary}】`,
  };
}
