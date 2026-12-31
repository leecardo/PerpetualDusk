/**
 * PerpetualDusk V4.1 / V4.6 · Pure Zero-DOM Host Slot -> CharacterBuildSpecV4 Synchronizer
 * Plus Single-Class Expertise (`class_expertise`) Projection for Secondary Tree UI.
 */

import type {
  CharacterBuildSpecV4,
  ClassIdV4,
  SecondaryIdentitySpecV4,
} from '../contracts/index.js';
import { V4_POINT_BUDGET } from '../contracts/index.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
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

const ROUTE_C_CLASS_NUMS_V46 = ['2', '4', '5', '6', '8'];

export function hostBudgetV4(sl: any) {
  const acts = sl?.unlockedActsByDiff?.normal ?? sl?.unlockedWaypointActs;
  const count = new Set(Array.isArray(acts) ? acts.filter(a => Number.isInteger(a) && a >= 1 && a <= 5) : []).size;
  const bosses = sl?.difficulty === 'normal' && Array.isArray(sl.dagNodes)
    ? sl.dagNodes.filter((n: any) => n?.type === 'boss' && n.cleared).length : 0;
  const cleared = sl?.clearedDifficulties?.includes('normal') || ['hell','nightmare'].includes(sl?.difficulty);
  return computeSkillPointBudgetsV4(sl?.level ?? 1, cleared ? 5 : Math.max(count, bosses));
}

export function secondaryOptionsV4(sl: any) {
  const b = sl.charBuild;
  const pri = HOST_PRI_MAP[sl.primaryMastery];
  const sec = HOST_PRI_MAP[sl.secondaryMastery];
  const id = `${pri?.num}${b.doctrine}`;
  const expertise = b.secMode === 'class_expertise';
  const ce = expertise && V4_STATIC_REGISTRY_BUNDLE.classExpertises.find(x => x.classId === pri?.classId);
  const sm = !expertise && V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find(x => x.masteryId === `${sec?.num}${b.secDoctrine}`);
  const def = ce || sm || undefined;
  const adaptation = ce ? ce.keystoneAdaptations[id] : undefined;
  return { def, adaptation, sm, expertise };
}

export function emptyHostAllocationV4(sl: any) {
  const b = sl.charBuild;
  return { allocationVersion: 1, str: 0, dex: 0, vit: 0, ene: 0, doctrine: b?.doctrine ?? 'A',
    secDoctrine: b?.secDoctrine ?? 'A', branchChoice: 'none', secMode: b?.secMode ?? 'dual_class',
    priSkills: [0,0,0,0,0,0], secSkills: [0,0,0,0], respecTokens: b?.respecTokens ?? 3,
    mountedOskillId: b?.mountedOskillId };
}

export function inspectHostAllocationV4(sl: any) {
  const b = sl.charBuild ?? emptyHostAllocationV4(sl);
  const budget = hostBudgetV4(sl);
  const errors: string[] = [];
  const pri = HOST_PRI_MAP[sl.primaryMastery];
  const doc = b.doctrine ?? 'A';
  const c = ROUTE_C_CLASS_NUMS_V46.includes(pri?.num) ? getPrimaryDoctrineV2(sl.primaryMastery,'C').slots : null;
  const ranks = sl.charBuildV2?.priRanks;
  const a = Array.isArray(b.priSkills) ? b.priSkills : [];
  const s: number[] = Array.isArray(b.secSkills) ? b.secSkills : [];
  const idx = doc === 'B' ? 4 : 2;
  const cq = c ? ranks?.[c.aoe.id] ?? 0 : 0;
  const cu = c ? ranks?.[c.single.id] ?? 0 : 0;
  const primaryPoints = {P:a[1], Q:doc === 'C' ? cq : a[idx], T:a[0], U:doc === 'C' ? cu : a[idx+1]};
  const [r,t,inh,k] = s;
  const secondaryPoints = {r,t,inh,k};
  const allocatedAttributes = {str:b.str ?? 0,dex:b.dex ?? 0,vit:b.vit ?? 0,ene:b.ene ?? 0};
  const sum = (x: number[]) => x.reduce((n,v) => n + (Number.isSafeInteger(v) ? v : 0),0);
  const spentPrimary = sum([...a,cq,cu]);
  const spentSecondary = sum(s);
  const spentStat = sum(Object.values(allocatedAttributes));
  if (a.length !== 6 || s.length !== 4 || [...a,...s,cq,cu,...Object.values(allocatedAttributes)].some(x => !Number.isSafeInteger(x) || x < 0)) errors.push('分配记录格式异常');
  if (spentPrimary > budget.maxPrimaryPoints || spentPrimary !== sum(Object.values(primaryPoints))) errors.push(`主系 ${spentPrimary}/${budget.maxPrimaryPoints}（超额或含其他路线）`);
  if (spentSecondary > budget.maxSecondaryPoints || (spentSecondary && budget.level < 10)) errors.push(`副系 ${spentSecondary}/${budget.maxSecondaryPoints}，10级解锁`);
  if (spentStat > budget.freeAttributePoints) errors.push(`属性 ${spentStat}/${budget.freeAttributePoints}`);
  let earlier = 0;
  for (const key of ['P','Q','T','U'] as const) {
    const n = primaryPoints[key];
    if (n > V4_POINT_BUDGET.slotCaps[key] || (n && earlier < V4_POINT_BUDGET.slotUnlockHardPoints[key])) errors.push(`${key} 超限或前置硬点不足`);
    earlier += n;
  }
  if (b.branchChoice && b.branchChoice !== 'none' && (spentPrimary < 10 || !['L','R'].includes(b.branchChoice))) errors.push('分支需要主系10硬点');
  if (s.some(x => x > 15)) errors.push('副系列上限15');
  if (spentSecondary && !b.allocationVersion) errors.push('旧副系需重新指定共鸣、转化、传承与基石');
  const {def,sm,adaptation,expertise} = secondaryOptionsV4({...sl,charBuild:b});
  const resonanceChoiceId = b.secResId ?? def?.resonanceChoices[0]?.choiceId;
  const inheritanceChoiceId = b.secInhChoiceId ?? def?.inheritanceChoices[0]?.choiceId;
  const first = b.secChannelId ?? def?.transmutationChannels[0]?.channelId;
  const split = b.secSplit ?? 0;
  const channels = def?.transmutationChannels ?? [];
  if (!['A','B',...(c ? ['C'] : [])].includes(doc)) errors.push('主路线无效');
  if (sl.secondaryMastery || spentSecondary || expertise) {
    if (!def || (sm && sm.classId === pri?.classId) || !['dual_class','class_expertise'].includes(b.secMode ?? 'dual_class')) errors.push('副职或精研不匹配');
    if (!def?.resonanceChoices.some(x => x.choiceId === resonanceChoiceId)) errors.push('共鸣不匹配');
    if (!def?.inheritanceChoices.some(x => x.choiceId === inheritanceChoiceId)) errors.push('传承不匹配');
    if ((t || b.secChannelId) && !channels.some(x => x.channelId === first)) errors.push('转化通道无效');
    if (b.secChannel2 || split !== 0) {
      if (!Number.isInteger(split) || t < 10 || split < 0 || split > t || (split > 0 && !b.secChannel2) || first === b.secChannel2 || (b.secChannel2 && !channels.some(x => x.channelId === b.secChannel2))) errors.push('双通道需10转化硬点、不同通道且点数和不超转化硬点');
    }
  }
  if (b.singleWolf && (pri?.num !== '7' || !sm || sm.classId !== 'c8_druid' || k < 5 || spentPrimary < 10 || spentSecondary < 6)) errors.push('独狼需要游侠兼修德鲁伊，主10、副6、基石5硬点');
  if (b.sacrifice && (pri?.num !== '2' || doc !== 'A' || spentPrimary < 4)) errors.push('主动献祭仅限亡灵统御解锁战术技能后替换');
  const replacement = inh > 0 && def?.inheritanceChoices.find(x => x.choiceId === inheritanceChoiceId)?.replacesSlot;
  if (b.sacrifice && replacement === 'T') errors.push('战术槽已有传承替换，不能同时启用献祭');
  const secondary: SecondaryIdentitySpecV4 = !def || budget.level < 10 ? {kind:'none',transmutationChannels:[]} : {
    ...(sm ? {kind:'dual_class',secondaryClassId:sm.classId,secondaryMasteryId:sm.masteryId} : {kind:'class_expertise',keystoneAdaptationId:adaptation?.adaptationId}),
    resonanceChoiceId, inheritanceChoiceId,
    ...(b.singleWolf ? {enableSingleWolfPath:true} : {}),
    transmutationChannels: t ? [{channelId:first,points:t-split},...(b.secChannel2 && t >= 10 ? [{channelId:b.secChannel2,points:split}] : [])] : [],
  };
  return {budget,errors,spentPrimary,spentSecondary,spentStat,primaryPoints,secondaryPoints,allocatedAttributes,secondary,replacement};
}

export function prepareHostAllocationV4(sl: any) {
  if (!sl.charBuild) sl.charBuild = emptyHostAllocationV4(sl);
  const {errors,spentPrimary,spentSecondary,spentStat} = inspectHostAllocationV4(sl);
  if (errors.length) {
    const original = sl.charBuild;
    const blank = emptyHostAllocationV4(sl);
    if (!['A','B','C'].includes(blank.doctrine) || (blank.doctrine === 'C' && !ROUTE_C_CLASS_NUMS_V46.includes(HOST_PRI_MAP[sl.primaryMastery]?.num))) blank.doctrine = 'A';
    blank.secDoctrine = 'A';
    blank.secMode = sl.secondaryMastery === sl.primaryMastery ? 'class_expertise' : 'dual_class';
    sl.allocationReview ??= {original, ranks:sl.charBuildV2?.priRanks ?? {}, reason:errors.join('；'),spentPrimary,spentSecondary,spentStat};
    sl.charBuild = blank;
    if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
  }
  return sl.charBuild;
}

export function computeSyncedV4BuildFromHostSlotV4(sl: any, prevBuild: CharacterBuildSpecV4) {
  const host = {...sl,charBuild:sl?.charBuild ?? emptyHostAllocationV4(sl)};
  const check = inspectHostAllocationV4(host);
  const {budget,primaryPoints,secondaryPoints,allocatedAttributes,secondary} = check.errors.length
    ? inspectHostAllocationV4({...host,charBuild:emptyHostAllocationV4(host),charBuildV2:null}) : check;
  const pri = HOST_PRI_MAP[host.primaryMastery];
  const nextBuild: CharacterBuildSpecV4 = {
    level:budget.level, normalMilestonesCleared:budget.normalMilestonesCleared,
    primaryClassId:pri?.classId ?? prevBuild.primaryClassId,
    primaryMasteryId:pri ? `${pri.num}${host.charBuild.doctrine ?? 'A'}` : prevBuild.primaryMasteryId,
    primaryPoints,secondaryPoints,allocatedAttributes,secondary,
    activeSlotReplacements:check.errors.length ? [] : host.charBuild.sacrifice ? [ACTIVE_SACRIFICE_REPLACEMENT_ID_2A]
      : check.replacement ? [secondary.inheritanceChoiceId!] : [],
    branchChoice:check.errors.length ? 'none' : host.charBuild.branchChoice ?? 'none',
  };
  return {nextBuild,changed:JSON.stringify(nextBuild)!==JSON.stringify(prevBuild),errors:check.errors};
}

export function getClassExpertiseViewV4(
  primaryUiKey: string,
  priDocCode = 'A',
  selectedInhId?: string | null,
): ProjectedSecondaryDoctrineViewV4 {
  const classId = UI_KEY_TO_V4_CLASS_ID[primaryUiKey as LegacyUiMasteryKey] ?? 'c1_elementalist';
  const ce = V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((x) => x.classId === classId) ?? V4_STATIC_REGISTRY_BUNDLE.classExpertises[0];
  const num = HOST_PRI_MAP[primaryUiKey]?.num ?? '1';
  const supportsC = ROUTE_C_CLASS_NUMS_V46.includes(num);
  const doc = priDocCode === 'C' && supportsC ? 'C' : priDocCode === 'B' ? 'B' : 'A';
  const mCode = `${num}${doc}`;
  const ksAdapt = ce.keystoneAdaptations[mCode] ?? Object.values(ce.keystoneAdaptations)[0];
  const convElem =
    ce.transmutationChannels.find((c) => c.toElements?.length)?.toElements?.[0] ??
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
