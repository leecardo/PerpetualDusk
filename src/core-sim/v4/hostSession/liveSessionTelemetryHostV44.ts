/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Pure Zero-DOM Live Session Telemetry Host Coordinator
 * Non-persistent in-memory ring trackers for online battle efficiency, decision-point non-cast counters,
 * 8th dynamic resource diagnostic, Boss immunity -> Sunder Relic diagnostic, and 10s pre-death defeat loop.
 */

import type { ElementV4, PrimarySlotIdV4, Vec6 } from '../contracts/index.js';
import type { DotKindV42 } from './monsterEcologyAndResistV42.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { getHeroAggregatedStats } from '../../formulas/statsAndPierce.js';
import { Game } from '../../state.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import {
  BattleEfficiencyTrackerV44,
  computeBuildFingerprintV44,
  evaluateBossImmunityAndSunderDiagnosticV44,
  PreDeathDamageRingBufferV44,
  type BattleTelemetryContextV44,
  type BossImmunityDiagnosticV44,
  type DefeatPostMortemReportV44,
  type EfficiencyComparisonProjectionV44,
  type NormalOriginRetryTargetV44,
} from '../uiProjection/battleSessionTelemetryV44.js';
import type { StaticDiagnosticEntryV44 } from '../uiProjection/characterStaticDiagnosticsV44.js';
import {
  evaluateDynamicResourceDiagnosticV44,
  TacticsDecisionTelemetryTrackerV44,
  type DecisionPointSlotOutcomeV44,
  type TacticsDecisionTelemetrySnapshotV44,
} from '../uiProjection/tacticsDecisionTelemetryV44.js';
import {
  getRegisteredV41SessionForHostV4,
  resolveEffectiveZoneAndDropLevelsV4,
} from './v41SingleSourceBridgeV4.js';

let _efficiencyTracker: BattleEfficiencyTrackerV44 | null = null;
let _tacticsTrackerBySlot: Map<string, TacticsDecisionTelemetryTrackerV44> | null = null;
let _preDeathRingBySlot: Map<string, PreDeathDamageRingBufferV44> | null = null;
let _lastDefeatBySlot: Map<string, DefeatPostMortemReportV44> | null = null;

function effTrackerV44(): BattleEfficiencyTrackerV44 {
  _efficiencyTracker ??= new BattleEfficiencyTrackerV44();
  return _efficiencyTracker;
}
function tacMapV44(): Map<string, TacticsDecisionTelemetryTrackerV44> {
  _tacticsTrackerBySlot ??= new Map();
  return _tacticsTrackerBySlot;
}
function ringMapV44(): Map<string, PreDeathDamageRingBufferV44> {
  _preDeathRingBySlot ??= new Map();
  return _preDeathRingBySlot;
}
function defeatMapV44(): Map<string, DefeatPostMortemReportV44> {
  _lastDefeatBySlot ??= new Map();
  return _lastDefeatBySlot;
}

function resolveActiveSlotKeyV44(chronicle?: any, slOverride?: any): string {
  const v41 = getRegisteredV41SessionForHostV4();
  const sl = slOverride ?? chronicle?.getActiveSlot?.();
  if (v41) return `${v41.getSession().domain}:${v41.getSession().slotId}`;
  return `${sl?.realm || 'softcore'}:${sl?.slotId || 'default'}`;
}

function getTacticsTrackerForSlotV44(slotKey: string): TacticsDecisionTelemetryTrackerV44 {
  let tr = tacMapV44().get(slotKey);
  if (!tr) {
    tr = new TacticsDecisionTelemetryTrackerV44();
    tacMapV44().set(slotKey, tr);
  }
  return tr;
}

function getPreDeathRingForSlotV44(slotKey: string): PreDeathDamageRingBufferV44 {
  let ring = ringMapV44().get(slotKey);
  if (!ring) {
    ring = new PreDeathDamageRingBufferV44();
    ringMapV44().set(slotKey, ring);
  }
  return ring;
}

export function resolveLiveBattleTelemetryContextV44(
  chronicle?: any,
  slOverride?: any,
  currOverride?: any,
): BattleTelemetryContextV44 {
  const sl = slOverride ?? chronicle?.getActiveSlot?.();
  const curr = currOverride ?? chronicle?.getCurrentDagNode?.();
  const v41 = getRegisteredV41SessionForHostV4();
  const gambitPreset = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const buildFingerprint = v41
    ? computeBuildFingerprintV44(v41.getSession(), gambitPreset)
    : sha256CanonicalV4({
        mastery: sl?.primaryMastery ?? '1A',
        sec: sl?.secondaryMastery ?? null,
        lvl: sl?.level ?? 1,
        gambitPreset,
      }).slice(0, 12);
  const isWp = Boolean(sl?.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint);
  const nodeOrWaypointId = isWp
    ? `wp:${String(curr?.waypointId || sl?.activeWaypointId || 'wp_a1_crypt')}`
    : `dag:${String(curr?.nodeId || sl?.currentNodeId || 'd0_camp')}`;
  const difficulty = String(sl?.difficulty || v41?.getSession().difficulty || 'normal');
  const tormentTier = difficulty === 'hell' ? Math.max(0, Math.floor(Number(sl?.hellTormentTier ?? 0))) : 0;
  let isTz = false;
  if (chronicle && sl && curr) {
    isTz = Boolean(resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, curr).isTz);
  }
  const activeZoneModifier = isTz
    ? `tz_act_${chronicle?.activeTerrorAct ?? 1}`
    : String(curr?.zoneMod || Game.combat?.activeDisplayV42?.subtitle || 'standard');
  return {
    characterId: resolveActiveSlotKeyV44(chronicle, sl),
    nodeOrWaypointId,
    difficulty,
    tormentTier,
    activeZoneModifier,
    buildFingerprint,
  };
}

export function recordOnlineSimulatedFrameHostV44(chronicle?: any, sl?: any, curr?: any): void {
  if (Game.paused) return;
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle, sl, curr);
  effTrackerV44().recordOnlineSimulatedFrame(ctx, 1);
}

export function recordOnlineWaveClearHostV44(chronicle?: any, sl?: any, curr?: any): void {
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle, sl, curr);
  effTrackerV44().recordWaveClear(ctx);
}

export function getLiveEfficiencyComparisonHostV44(chronicle?: any): EfficiencyComparisonProjectionV44 {
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle);
  return effTrackerV44().projectComparison(ctx);
}

export function recordOnlineDecisionPointHostV44(
  chronicle: any,
  world: SimBattleWorldV4,
  wasIdleAtDecisionStart: boolean,
  chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | null,
): readonly DecisionPointSlotOutcomeV44[] {
  const slotKey = resolveActiveSlotKeyV44(chronicle);
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle);
  return getTacticsTrackerForSlotV44(slotKey).recordDecisionPoint({
    buildFingerprint: ctx.buildFingerprint,
    world,
    wasIdleAtDecisionStart,
    chosenSlot,
  });
}

export function getLiveTacticsTelemetrySnapshotHostV44(
  chronicle?: any,
  skillNamesBySlot?: Partial<Record<PrimarySlotIdV4, string>>,
): TacticsDecisionTelemetrySnapshotV44 | null {
  const v41 = getRegisteredV41SessionForHostV4();
  if (!v41) return null;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const pools = evaluateSkillPoolsV4(sess.build, snap.softSkills);
  const slotKey = resolveActiveSlotKeyV44(chronicle);
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle);
  return getTacticsTrackerForSlotV44(slotKey).snapshot({
    buildFingerprint: ctx.buildFingerprint,
    primaryMasteryId: sess.build.primaryMasteryId,
    slotUnlocked: pools.slotUnlocked,
    skillNamesBySlot,
  });
}

export function resetLiveTacticsTelemetryHostV44(chronicle?: any): void {
  const slotKey = resolveActiveSlotKeyV44(chronicle);
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle);
  getTacticsTrackerForSlotV44(slotKey).reset(ctx.buildFingerprint);
}

export function getLiveDynamicResourceDiagnosticHostV44(chronicle?: any): StaticDiagnosticEntryV44 | null {
  return evaluateDynamicResourceDiagnosticV44(getLiveTacticsTelemetrySnapshotHostV44(chronicle));
}

export function getLiveBossImmunityDiagnosticHostV44(_chronicle?: any): BossImmunityDiagnosticV44 | null {
  const v41 = getRegisteredV41SessionForHostV4();
  if (!v41) return null;
  const enemies = Array.isArray(Game.combat?.enemies) ? Game.combat.enemies : [];
  if (enemies.length === 0) return null;
  return evaluateBossImmunityAndSunderDiagnosticV44({
    session: v41.getSession(),
    snap: v41.getCompiledLoadout(),
    enemies,
  });
}

export function recordCombatHeroHitAndLethalHostV44(
  c: any,
  hpBefore: number,
  hpAfter: number,
  element: ElementV4,
  sourceName: string,
  killerRef?: any,
  affixIds?: readonly string[],
  damageSourceKind?: 'direct' | 'dot' | 'death_burst',
  dotKind?: DotKindV42,
): void {
  const lost = hpBefore - hpAfter;
  if (!(lost > 0)) return;
  c?._v46HitObserver?.({ frame: c?.tick ?? 0, lost, hpBefore, hpAfter, element, damageSourceKind: damageSourceKind ?? 'direct', dotKind });
  recordOnlineHeroIncomingHitHostV44({
    frame: c?.tick ?? 0,
    element,
    mitigatedDamage: lost,
    sourceName,
    affixIds,
    damageSourceKind,
    dotKind,
  });
  if (hpBefore > 0 && hpAfter <= 0 && c) {
    c._v44Killer = killerRef ?? { name: sourceName, attackElement: element, affixIds: affixIds ?? [] };
  }
}

export function recordOnlineHeroIncomingHitHostV44(params: {
  readonly chronicle?: any;
  readonly sl?: any;
  readonly frame: number;
  readonly element: ElementV4;
  readonly mitigatedDamage: number;
  readonly sourceName: string;
  readonly affixIds?: readonly string[];
  readonly damageSourceKind?: 'direct' | 'dot' | 'death_burst';
  readonly dotKind?: DotKindV42;
}): void {
  const slotKey = resolveActiveSlotKeyV44(params.chronicle, params.sl);
  getPreDeathRingForSlotV44(slotKey).recordIncomingHit({
    frame: params.frame,
    element: params.element,
    mitigatedDamage: params.mitigatedDamage,
    sourceName: params.sourceName,
    affixIds: params.affixIds,
    damageSourceKind: params.damageSourceKind,
    dotKind: params.dotKind,
  });
}

function resolveOriginRetryTargetFromSlotV44(sl: any, curr: any): NormalOriginRetryTargetV44 | null {
  if (!sl) return null;
  if (sl.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint) {
    const wpId = String(curr?.waypointId || sl.activeWaypointId || 'wp_a1_crypt');
    return {
      trackMode: 'waypoint',
      nodeId: String(sl.currentNodeId || 'd0_camp'),
      waypointId: wpId,
      labelZh: String(curr?.name || wpId),
    };
  }
  if (curr && Number(curr.depth || 0) > 0 && curr.type !== 'camp') {
    return {
      trackMode: 'expedition',
      nodeId: String(curr.nodeId),
      waypointId: null,
      labelZh: `D${curr.depth} ${curr.name}`,
    };
  }
  const d1 = Array.isArray(sl.dagNodes) ? sl.dagNodes.find((n: any) => n && n.depth === 1) : null;
  if (d1) {
    return { trackMode: 'expedition', nodeId: String(d1.nodeId), waypointId: null, labelZh: `D1 ${d1.name}` };
  }
  return null;
}

export function captureOnlineDefeatPostMortemHostV44(
  chronicle: any,
  killerNameZh: string,
  killerEnemy?: any,
): DefeatPostMortemReportV44 | null {
  const sl = chronicle?.getActiveSlot?.();
  if (!sl || sl.isStandbyPreview) return null;
  const curr = chronicle?.getCurrentDagNode?.();
  const v41 = getRegisteredV41SessionForHostV4();
  const ctx = resolveLiveBattleTelemetryContextV44(chronicle, sl, curr);
  const inCamp = !curr || ((curr.depth || 0) === 0 && sl.battleTrackMode !== 'waypoint');
  if (!inCamp) effTrackerV44().recordWaveDefeat(ctx);

  const domain: 'normal' | 'expert' =
    sl.realm === 'hardcore' || v41?.getSession().domain === 'expert' ? 'expert' : 'normal';
  const heroSt = getHeroAggregatedStats();
  const effRes: Vec6 = Game.combat?.heroStatusModifiersV42?.effectiveResistances ??
    heroSt?.v41Res ?? [0, 0, 0, 0, 0, 0];
  const resCaps: Vec6 = [
    50,
    Number(heroSt?.max_fire_resist_cap ?? 75),
    Number(heroSt?.max_cold_resist_cap ?? 75),
    Number(heroSt?.max_lightning_resist_cap ?? 75),
    Number(heroSt?.max_poison_resist_cap ?? 75),
    Number(heroSt?.max_magic_resist_cap ?? 75),
  ];
  const physDrPct = Math.round(Number(heroSt?.damage_reduced_pct ?? (heroSt?.v41PhysDr ?? 0) * 100));
  const slotKey = resolveActiveSlotKeyV44(chronicle, sl);
  const ring = getPreDeathRingForSlotV44(slotKey);
  const deathFrame = Math.max(0, Number(Game.combat?.tick ?? 0), ring.getLatestFrame());
  const buildId = v41 ? v41.getSession().build.primaryMasteryId : String(sl.primaryMastery || '1A');
  const secId = v41 ? (v41.getSession().build.secondary.secondaryMasteryId ?? (v41.getSession().build.secondary.kind === 'class_expertise' ? '本职深造' : '未选')) : String(sl.secondaryMastery || '无');
  const finalBuildSnapshotZh = `Lv.${sl.level || 1} ${sl.heroName} · 主系 ${buildId} / 副路线 ${secId} · 生命上限 ${Game.combat?.hero?.maxHp ?? 140} · 构筑指纹 #${ctx.buildFingerprint.slice(0, 6)}`;
  const enemies = Array.isArray(Game.combat?.enemies) ? Game.combat.enemies : [];
  const matchedByName = killerNameZh ? enemies.find((e: any) => e && e.name === killerNameZh) : undefined;
  const resolvedKiller = killerEnemy ?? (Game.combat as any)?._v44Killer ?? matchedByName;
  const affixIds = resolvedKiller
    ? (Array.isArray(resolvedKiller.affixIds) ? resolvedKiller.affixIds : Array.isArray(resolvedKiller.affixes) ? resolvedKiller.affixes : undefined)
    : undefined;
  const effectiveKillerNameZh = String(resolvedKiller?.name || killerNameZh || '');
  const heroDotMitigationPct = Number(
    Game.combat?.heroStatusModifiersV42?.effectiveDotMitigation ?? heroSt?.v46_dot_mitigation ?? 0,
  );
  const heroDotDurationRedPct = Number(heroSt?.v46_dot_duration_red ?? 0);
  const report = ring.buildPostMortem({
    domain,
    deathFrame,
    killerNameZh: effectiveKillerNameZh,
    killerElementFallback: resolvedKiller?.attackElement,
    killerAffixIds: affixIds,
    heroEffectiveRes: effRes,
    heroResCaps: resCaps,
    physDrPct,
    heroDotMitigationPct,
    heroDotDurationRedPct,
    finalBuildSnapshotZh,
    originTarget: domain === 'normal' ? resolveOriginRetryTargetFromSlotV44(sl, curr) : null,
  });
  defeatMapV44().set(slotKey, report);
  return report;
}

export function getLastDefeatPostMortemHostV44(chronicle?: any): DefeatPostMortemReportV44 | null {
  return defeatMapV44().get(resolveActiveSlotKeyV44(chronicle)) ?? null;
}

export function dismissNormalDefeatPostMortemHostV44(chronicle?: any): void {
  const key = resolveActiveSlotKeyV44(chronicle);
  const cur = defeatMapV44().get(key);
  if (cur && cur.domain === 'normal') defeatMapV44().delete(key);
}

export function clearAllDefeatPostMortemsForTestV44(): void {
  defeatMapV44().clear();
  ringMapV44().clear();
  tacMapV44().clear();
  _efficiencyTracker = null;
}
