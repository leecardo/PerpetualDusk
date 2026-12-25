/**
 * PerpetualDusk V4.6 (M06) · Pure Zero-DOM Threat Telemetry, HUD Projection & Defeat DoT Diagnostics
 * - Waypoint threat warning projection (dominant DoT kinds & NM+/Hell reworked elite affix warnings)
 * - Live combat HUD 4-color stacked DoT badges (`poison`, `bleed`, `burn`, `frostbite`), curses & `25F` molten ember countdown
 * - Defeat post-mortem DoT lethal share (`dotSharePct`), `25F` death-burst attribution & counter-stat gap diagnosis
 */

import type { ElementV4, Vec6 } from '../contracts/index.js';
import type { EnemyStatusRuntimeStateV42, PendingEnemyDeathEventV46 } from '../hostSession/enemyAffixAndCurseRuntimeV42.js';
import {
  MONSTER_BY_ID_V42,
  type CurseKindV42,
  type DotKindV42,
} from '../hostSession/monsterEcologyAndResistV42.js';
import type { WaypointCatalogEntryV42 } from '../hostSession/waypointCatalogDataV42.js';
import type { PreDeathDamageSampleV44 } from './battleSessionTelemetryV44.js';

export const DOT_KIND_ORDER_V46: readonly DotKindV42[] = Object.freeze(['poison', 'bleed', 'burn', 'frostbite']);

export const DOT_DISPLAY_META_V46: Readonly<
  Record<DotKindV42, { readonly labelZh: string; readonly shortZh: string; readonly colorKey: 'emerald' | 'rose' | 'orange' | 'sky'; readonly element: ElementV4 }>
> = Object.freeze({
  poison: { labelZh: '剧毒侵蚀', shortZh: '剧毒', colorKey: 'emerald', element: 'poison' },
  bleed: { labelZh: '撕裂流血', shortZh: '流血', colorKey: 'rose', element: 'phys' },
  burn: { labelZh: '灼烧熔甲', shortZh: '灼烧', colorKey: 'orange', element: 'fire' },
  frostbite: { labelZh: '霜蚀迟缓', shortZh: '霜蚀', colorKey: 'sky', element: 'cold' },
});

const CURSE_LABELS_ZH_V46: Readonly<Record<CurseKindV42, string>> = Object.freeze({
  amplify: '伤害加深',
  decrepify: '衰老迟缓',
  lower_resist: '降低抵抗',
  blood_mana: '血魔法',
});

export interface WaypointDotBadgeV46 {
  readonly kind: DotKindV42;
  readonly labelZh: string;
  readonly shortZh: string;
  readonly colorKey: 'emerald' | 'rose' | 'orange' | 'sky';
}

export interface WaypointHighRiskAffixWarningV46 {
  readonly affixId: string;
  readonly shortZh: string;
  readonly detailZh: string;
  readonly delayFrames?: number;
}

export interface WaypointThreatWarningProjectionV46 {
  readonly waypointId: string;
  readonly difficulty: 'normal' | 'nightmare' | 'hell';
  readonly tormentTier: number;
  readonly stackedDotsActive: boolean;
  readonly dominantDotKinds: readonly DotKindV42[];
  readonly dotBadges: readonly WaypointDotBadgeV46[];
  readonly ecologicalCurseLabelsZh: readonly string[];
  readonly highRiskAffixWarnings: readonly WaypointHighRiskAffixWarningV46[];
  readonly summaryLineZh: string;
  readonly counterGuidanceZh: string;
}

function collectWaypointDotWeightsV46(wp: WaypointCatalogEntryV42): Map<DotKindV42, number> {
  const weights = new Map<DotKindV42, number>();
  const bump = (k: DotKindV42 | undefined, w: number) => {
    if (!k) return;
    weights.set(k, (weights.get(k) ?? 0) + w);
  };
  for (const id of wp.monsterIds) {
    const m = MONSTER_BY_ID_V42[id];
    if (!m) continue;
    bump(m.dotKind, 2);
    bump(m.altDotKind, 1);
  }
  const bossId = wp.boss?.bossId ?? '';
  if (bossId.includes('andariel')) bump('poison', 2);
  else if (bossId.includes('duriel')) bump('frostbite', 2);
  else if (bossId.includes('diablo') || bossId.includes('council')) bump('burn', 2);
  return weights;
}

function buildHighRiskAffixWarningsV46(
  wp: WaypointCatalogEntryV42,
  diff: 'normal' | 'nightmare' | 'hell',
  wt: number,
): readonly WaypointHighRiskAffixWarningV46[] {
  if (diff === 'normal') return [];
  const list: WaypointHighRiskAffixWarningV46[] = [
    {
      affixId: 'fire_enchanted',
      shortZh: '1秒熔火余烬',
      detailZh: '火焰强化精英阵亡后延迟 1 秒（25 帧）引爆熔火余烬并附加灼烧，清波等待引爆结算',
      delayFrames: 25,
    },
    {
      affixId: 'lightning_enchanted',
      shortZh: '多段充能弹',
      detailZh: '闪电强化受击触发多段充能电弹（内置帧冷却限频），高频流派需备足电抗',
    },
    {
      affixId: 'cold_enchanted',
      shortZh: '霜蚀寒冰新星',
      detailZh: '冰冷强化阵亡瞬发寒冰新星并附加霜蚀迟缓与耗蓝惩罚',
    },
    {
      affixId: 'teleportation',
      shortZh: '闪烁贴脸',
      detailZh: '闪烁精英低血量回血突进贴脸（厄咒衰弱烙印可封锁闪烁）',
    },
  ];
  const hasThornsOrBurn = wp.monsterIds.some((id) => Boolean(MONSTER_BY_ID_V42[id]?.electricThorns || MONSTER_BY_ID_V42[id]?.manaBurnPct));
  if (diff === 'hell' || hasThornsOrBurn) {
    list.push({
      affixId: 'conviction_aura',
      shortZh: wt >= 2 ? '信念破抗+诅咒高压' : '信念光环破抗',
      detailZh: '地狱精英信念光环剥离火/冰/电抗性，建议准备溢出抗性、诅咒抗性与持续异常减免',
    });
  }
  return list;
}

export function evaluateWaypointThreatWarningV46(
  wp: WaypointCatalogEntryV42,
  difficulty: string,
  tormentTier = 0,
): WaypointThreatWarningProjectionV46 {
  const diff: 'normal' | 'nightmare' | 'hell' =
    difficulty === 'hell' || difficulty === 'torment' ? 'hell' : difficulty === 'nightmare' ? 'nightmare' : 'normal';
  const wt = diff === 'hell' ? Math.max(0, Math.min(3, Math.floor(Number(tormentTier) || 0))) : 0;
  const stackedDotsActive = diff !== 'normal';
  const weights = collectWaypointDotWeightsV46(wp);
  const dominantDotKinds = [...DOT_KIND_ORDER_V46]
    .filter((k) => (weights.get(k) ?? 0) > 0)
    .sort((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0));

  const dotBadges: WaypointDotBadgeV46[] = dominantDotKinds.map((kind) => ({
    kind,
    labelZh: DOT_DISPLAY_META_V46[kind].labelZh,
    shortZh: DOT_DISPLAY_META_V46[kind].shortZh,
    colorKey: DOT_DISPLAY_META_V46[kind].colorKey,
  }));

  const curseSet = new Set<string>();
  for (const id of wp.monsterIds) {
    for (const ck of MONSTER_BY_ID_V42[id]?.cursePool ?? []) curseSet.add(CURSE_LABELS_ZH_V46[ck]);
  }
  const ecologicalCurseLabelsZh = Array.from(curseSet);
  const highRiskAffixWarnings = buildHighRiskAffixWarningsV46(wp, diff, wt);

  const dotPartZh = dotBadges.length > 0
    ? `主导异常：${dotBadges.map((b) => b.shortZh).join(' / ')}${stackedDotsActive ? '（跨波叠层生效）' : '（普通单层）'}`
    : stackedDotsActive ? '精英词缀可附加灼烧/霜蚀叠层' : '常规物理与元素直伤为主';
  const affixPartZh = highRiskAffixWarnings.length > 0
    ? `高危词缀：${highRiskAffixWarnings.slice(0, 3).map((a) => a.shortZh).join(' · ')}`
    : ecologicalCurseLabelsZh.length > 0
      ? `生态咒术：${ecologicalCurseLabelsZh.join(' / ')}`
      : '无重做精英词缀压力';

  const counterHints: string[] = [];
  if (dominantDotKinds.includes('poison')) counterHints.push('补足毒抗与解毒辟邪护符');
  if (dominantDotKinds.includes('bleed')) counterHints.push('提高物免/止血词缀并避免流血移动惩罚');
  if (dominantDotKinds.includes('burn') || stackedDotsActive) counterHints.push('留意 1 秒熔火余烬预警环与火抗上限');
  if (dominantDotKinds.includes('frostbite')) counterHints.push('配置无法冰冻或抗寒缩短');
  if (counterHints.length === 0) counterHints.push('保持四抗达标即可稳定巡猎');

  return {
    waypointId: wp.waypointId,
    difficulty: diff,
    tormentTier: wt,
    stackedDotsActive,
    dominantDotKinds,
    dotBadges,
    ecologicalCurseLabelsZh,
    highRiskAffixWarnings,
    summaryLineZh: `${dotPartZh} ｜ ${affixPartZh}`,
    counterGuidanceZh: counterHints.join('；'),
  };
}

export interface HudStackedDotBadgeV46 {
  readonly kind: DotKindV42;
  readonly labelZh: string;
  readonly shortZh: string;
  readonly colorKey: 'emerald' | 'rose' | 'orange' | 'sky';
  readonly stackCount: number;
  readonly maxRemainingFrames: number;
  readonly remainingSec: number;
  readonly rawDpsTotal: number;
}

export interface HudPendingDeathEmberV46 {
  readonly eventId: string;
  readonly kind: PendingEnemyDeathEventV46['kind'];
  readonly labelZh: string;
  readonly sourceName: string;
  readonly remainingFrames: number;
  readonly totalFrames: number;
  readonly progress01: number;
  readonly remainingSec: number;
}

export interface HudActiveCurseBadgeV46 {
  readonly curse: CurseKindV42;
  readonly labelZh: string;
  readonly remainingSec: number;
}

export interface LiveCombatThreatHudProjectionV46 {
  readonly hasAnyThreat: boolean;
  readonly stackedMode: boolean;
  readonly dotBadges: readonly HudStackedDotBadgeV46[];
  readonly activeCurses: readonly HudActiveCurseBadgeV46[];
  readonly pendingEmbers: readonly HudPendingDeathEmberV46[];
  readonly hasPendingMoltenEmber: boolean;
  readonly minEmberRemainingFrames: number;
  readonly minEmberProgress01: number;
}

export function projectLiveCombatThreatHudV46(
  state: EnemyStatusRuntimeStateV42 | null | undefined,
  currentFrameOverride?: number,
): LiveCombatThreatHudProjectionV46 {
  if (!state) {
    return {
      hasAnyThreat: false, stackedMode: false, dotBadges: [], activeCurses: [],
      pendingEmbers: [], hasPendingMoltenEmber: false, minEmberRemainingFrames: 0, minEmberProgress01: 0,
    };
  }
  const curFrame = typeof currentFrameOverride === 'number' ? currentFrameOverride : (state.frame ?? 0);

  const dotBadges: HudStackedDotBadgeV46[] = [];
  for (const kind of DOT_KIND_ORDER_V46) {
    const meta = DOT_DISPLAY_META_V46[kind];
    if (state.stackedModeV46) {
      const stacks = (state.dotStacksV46 ?? []).filter((s) => s.kind === kind && s.remainingFrames > 0);
      if (stacks.length === 0) continue;
      const maxRem = stacks.reduce((mx, s) => Math.max(mx, s.remainingFrames), 0);
      const dps = stacks.reduce((sum, s) => sum + s.rawTickDamage, 0);
      dotBadges.push({
        kind, labelZh: meta.labelZh, shortZh: meta.shortZh, colorKey: meta.colorKey,
        stackCount: stacks.length, maxRemainingFrames: maxRem,
        remainingSec: Math.round((maxRem / 25) * 10) / 10, rawDpsTotal: Math.round(dps),
      });
    } else {
      const leg = state.dots?.[kind];
      if (!leg || leg.remainingFrames <= 0) continue;
      dotBadges.push({
        kind, labelZh: meta.labelZh, shortZh: meta.shortZh, colorKey: meta.colorKey,
        stackCount: 1, maxRemainingFrames: leg.remainingFrames,
        remainingSec: Math.round((leg.remainingFrames / 25) * 10) / 10, rawDpsTotal: Math.round(leg.rawTickDamage),
      });
    }
  }

  const activeCurses: HudActiveCurseBadgeV46[] = [];
  for (const ck of ['amplify', 'decrepify', 'lower_resist', 'blood_mana'] as const) {
    const frames = state.curses?.[ck] ?? 0;
    if (frames > 0) activeCurses.push({ curse: ck, labelZh: CURSE_LABELS_ZH_V46[ck], remainingSec: Math.round((frames / 25) * 10) / 10 });
  }

  const pendingEmbers: HudPendingDeathEmberV46[] = (state.pendingDeathEventsV46 ?? [])
    .map((ev) => {
      const rem = Math.max(0, ev.dueFrame - curFrame);
      const totalFrames = ev.kind === 'fire_enchanted_burst' ? 25 : Math.max(1, rem);
      const progress01 = Math.max(0, Math.min(1, (totalFrames - Math.min(totalFrames, rem)) / totalFrames));
      return {
        eventId: `ev_${ev.eventSeq}`,
        kind: ev.kind,
        labelZh: ev.kind === 'fire_enchanted_burst' ? '熔火余烬' : '寒冰新星',
        sourceName: ev.sourceName,
        remainingFrames: rem,
        totalFrames,
        progress01: Math.round(progress01 * 1000) / 1000,
        remainingSec: Math.round((rem / 25) * 100) / 100,
      };
    })
    .filter((ev) => ev.remainingFrames > 0);

  const molten = pendingEmbers.filter((e) => e.kind === 'fire_enchanted_burst');
  const minEmber = molten.length > 0
    ? molten.reduce((best, cur) => (cur.remainingFrames < best.remainingFrames ? cur : best), molten[0])
    : null;

  return {
    hasAnyThreat: dotBadges.length > 0 || activeCurses.length > 0 || pendingEmbers.length > 0,
    stackedMode: Boolean(state.stackedModeV46),
    dotBadges,
    activeCurses,
    pendingEmbers,
    hasPendingMoltenEmber: molten.length > 0,
    minEmberRemainingFrames: minEmber ? minEmber.remainingFrames : 0,
    minEmberProgress01: minEmber ? minEmber.progress01 : 0,
  };
}

export interface DefeatDotKindRowV46 {
  readonly kind: DotKindV42;
  readonly labelZh: string;
  readonly totalDamage: number;
  readonly sharePct: number;
}

export interface DefeatDotDiagnosticsV46 {
  readonly dotWindowDamage: number;
  readonly dotSharePct: number;
  readonly deathBurstDamage: number;
  readonly deathBurstSharePct: number;
  readonly dominantDotKind: DotKindV42 | null;
  readonly dominantDotLabelZh: string | null;
  readonly dotRows: readonly DefeatDotKindRowV46[];
  readonly heroDotMitigationPct: number;
  readonly heroDotDurationRedPct: number;
  readonly dotGapDiagnosisZh: string | null;
  readonly recommendW11DefenseForge: boolean;
}

function inferSampleDotKindV46(sample: PreDeathDamageSampleV44): DotKindV42 {
  if (sample.dotKind) return sample.dotKind;
  if (sample.element === 'poison') return 'poison';
  if (sample.element === 'fire') return 'burn';
  if (sample.element === 'cold') return 'frostbite';
  return 'bleed';
}

export function evaluateDefeatDotDiagnosticsV46(params: {
  readonly windowHits: readonly PreDeathDamageSampleV44[];
  readonly totalWindowDamage: number;
  readonly heroEffectiveRes: Vec6;
  readonly heroResCaps: Vec6;
  readonly physDrPct: number;
  readonly heroDotMitigationPct?: number;
  readonly heroDotDurationRedPct?: number;
}): DefeatDotDiagnosticsV46 {
  const denom = Math.max(1, params.totalWindowDamage);
  const byKind: Record<DotKindV42, number> = { poison: 0, bleed: 0, burn: 0, frostbite: 0 };
  let dotSum = 0;
  let burstSum = 0;

  for (const h of params.windowHits) {
    const isDot = h.damageSourceKind === 'dot' || Boolean(h.dotKind) || h.sourceName.includes('持续异常');
    const isBurst = h.damageSourceKind === 'death_burst' || h.sourceName.includes('熔火余烬') || h.sourceName.includes('寒霜新星');
    if (isDot) {
      const k = inferSampleDotKindV46(h);
      byKind[k] += h.mitigatedDamage;
      dotSum += h.mitigatedDamage;
    } else if (isBurst) {
      burstSum += h.mitigatedDamage;
    }
  }

  const dotSharePct = Math.round((dotSum / denom) * 1000) / 10;
  const deathBurstSharePct = Math.round((burstSum / denom) * 1000) / 10;
  const dotRows: DefeatDotKindRowV46[] = DOT_KIND_ORDER_V46
    .filter((k) => byKind[k] > 0)
    .map((k) => ({
      kind: k,
      labelZh: DOT_DISPLAY_META_V46[k].shortZh,
      totalDamage: Math.round(byKind[k]),
      sharePct: Math.round((byKind[k] / denom) * 1000) / 10,
    }))
    .sort((a, b) => b.totalDamage - a.totalDamage);

  const dominantDot = dotRows[0] ?? null;
  const dotMitPct = Math.max(0, Math.min(65, Math.round((params.heroDotMitigationPct ?? 0) * 100)));
  const dotDurPct = Math.max(0, Math.min(60, Math.round((params.heroDotDurationRedPct ?? 0) * 100)));
  const recommendW11DefenseForge = dotSharePct >= 18 || deathBurstSharePct >= 20;

  let dotGapDiagnosisZh: string | null = null;
  if (dotSum > 0 || burstSum > 0) {
    const gaps: string[] = [];
    if (dotMitPct < 25) gaps.push(`持续异常减免偏低 (${dotMitPct}%/65%)`);
    if (dotDurPct < 20) gaps.push(`异常持续缩短不足 (${dotDurPct}%/60%)`);
    if (dominantDot?.kind === 'poison' && (params.heroEffectiveRes[4] ?? 0) < (params.heroResCaps[4] ?? 75)) {
      gaps.push(`毒抗缺口 ${(params.heroResCaps[4] ?? 75) - Math.round(params.heroEffectiveRes[4] ?? 0)}%`);
    } else if (dominantDot?.kind === 'bleed' && params.physDrPct < 30) {
      gaps.push(`物理减伤偏低 (${params.physDrPct}%/50%)`);
    } else if ((dominantDot?.kind === 'burn' || burstSum > 0) && (params.heroEffectiveRes[1] ?? 0) < (params.heroResCaps[1] ?? 75)) {
      gaps.push(`火抗缺口 ${(params.heroResCaps[1] ?? 75) - Math.round(params.heroEffectiveRes[1] ?? 0)}%`);
    }
    const burstNote = burstSum > 0 ? `；25F 亡语余烬占比 ${deathBurstSharePct}%` : '';
    const gapBody = gaps.length > 0 ? `短板：${gaps.join('、')}` : '当前抗性已达标，建议补充跨波净化或提高生命缓冲';
    dotGapDiagnosisZh =
      `持续异常致死占比 ${dotSharePct}%${dominantDot ? `（主导：${dominantDot.labelZh} ${dominantDot.sharePct}%）` : ''}${burstNote} · ${gapBody}。可前往祭坛「W11 咒印直铸·防御池」定向补铸辟邪词缀或佩挂辟邪小护符。`;
  }

  return {
    dotWindowDamage: Math.round(dotSum),
    dotSharePct,
    deathBurstDamage: Math.round(burstSum),
    deathBurstSharePct,
    dominantDotKind: dominantDot?.kind ?? null,
    dominantDotLabelZh: dominantDot?.labelZh ?? null,
    dotRows,
    heroDotMitigationPct: dotMitPct,
    heroDotDurationRedPct: dotDurPct,
    dotGapDiagnosisZh,
    recommendW11DefenseForge,
  };
}
