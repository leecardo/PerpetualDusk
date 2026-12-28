/**
 * PerpetualDusk V4.4 (`v4.4.0.4` · V4.4-M04) · Pure Zero-DOM Battle Session Telemetry
 * - `buildFingerprint`-isolated online 25 FPS efficiency tracker (§5.1.2)
 * - Boss / Elite high-resistance & immunity -> Relic Satchel Sunder Relic diagnostic (§5.1.3)
 * - 10s (`250` frames) pre-death incoming damage sliding window & Normal vs Expert post-mortem (§5.5.2)
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type DifficultyTierV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemColorV41,
  type Vec6,
} from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { ALL_6_SUNDER_RELICS_V41 } from '../itemization/relicSatchelAndSunderV41.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { ENEMY_AFFIX_DEFS_V42, type EnemyAffixIdV42 } from '../hostSession/enemyAffixAndCurseRuntimeV42.js';
import type { DotKindV42 } from '../hostSession/monsterEcologyAndResistV42.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';
import { evaluateDefeatDotDiagnosticsV46, type DefeatDotDiagnosticsV46 } from './threatAndDefeatTelemetryV46.js';

export const LIVE_FPS_V44 = 25 as const;
export const PRE_DEATH_WINDOW_FRAMES_V44 = 250 as const;
export const MIN_COMPARISON_SAMPLES_V44 = 3 as const;
const MAX_CLEAR_SAMPLES_RING_V44 = 32;
const MAX_PRE_DEATH_EVENTS_RING_V44 = 512;

export interface BattleTelemetryContextV44 {
  readonly characterId: string;
  readonly nodeOrWaypointId: string;
  readonly difficulty: DifficultyTierV4 | string;
  readonly tormentTier: number;
  readonly activeZoneModifier: string;
  readonly buildFingerprint: string;
}

export interface EfficiencyEpochSnapshotV44 {
  readonly envKey: string;
  readonly epochKey: string;
  readonly buildFingerprint: string;
  readonly clearCount: number;
  readonly defeatCount: number;
  readonly failureRatePct: number;
  readonly avgClearFrames: number | null;
  readonly avgClearSec: number | null;
  readonly currentWaveLiveFrames: number;
}

export interface EfficiencyComparisonProjectionV44 {
  readonly envKey: string;
  readonly current: EfficiencyEpochSnapshotV44;
  readonly previous: EfficiencyEpochSnapshotV44 | null;
  readonly hasValidComparison: boolean;
  readonly clearTimeDeltaSec: number | null;
  readonly efficiencyDeltaPct: number | null;
  readonly headlineZh: string;
  readonly detailZh: string;
}

function summarizeEquipMapV44(map: Readonly<Record<string, EquipmentInstanceV41 | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(map).sort()) {
    const it = map[k];
    if (!it) continue;
    const affSig = it.affixes.map((a) => `${a.affixId}:${a.tier}`).join(',');
    const sktSig = it.sockets.map((s) => (s.kind === 'empty' ? '_' : s.kind === 'gem' ? `g:${s.gemId}` : s.kind === 'rune' ? `r:${s.runeId}` : `j:${s.jewel.jewelUid}`)).join(',');
    out[k] = `${it.itemUid}|${it.baseId}|${it.rarity}|${it.catalogRefId ?? ''}|${it.activeRunewordId ?? ''}|${affSig}|${sktSig}`;
  }
  return out;
}

export function computeBuildFingerprintV44(
  session: Pick<V41SessionState, 'build' | 'equippedBySlot' | 'mercEquippedBySlot' | 'relicSatchel'>,
  gambitPreset = 'balanced',
): string {
  const { level: _l, normalMilestonesCleared: _m, ...buildCore } = session.build;
  const canonical = {
    build: buildCore,
    eq: summarizeEquipMapV44(session.equippedBySlot),
    merc: summarizeEquipMapV44(session.mercEquippedBySlot),
    relics: session.relicSatchel.equippedRelics.map((r) => r.relicDefId).sort(),
    gambitPreset: String(gambitPreset || 'balanced'),
  };
  return sha256CanonicalV4(canonical).slice(0, 12);
}

export function computeTelemetryEnvKeyV44(ctx: Omit<BattleTelemetryContextV44, 'buildFingerprint'>): string {
  return [
    ctx.characterId || 'anon',
    ctx.nodeOrWaypointId || 'd0_camp',
    ctx.difficulty || 'normal',
    Math.max(0, Math.floor(Number(ctx.tormentTier) || 0)),
    ctx.activeZoneModifier || 'none',
  ].join('|');
}

interface MutableEpochV44 {
  envKey: string;
  epochKey: string;
  buildFingerprint: string;
  clearFramesRing: number[];
  defeatCount: number;
  currentWaveLiveFrames: number;
}

function toEpochSnapshotV44(ep: MutableEpochV44): EfficiencyEpochSnapshotV44 {
  const clearCount = ep.clearFramesRing.length;
  const totalRuns = clearCount + ep.defeatCount;
  const failureRatePct = totalRuns > 0 ? Math.round((ep.defeatCount / totalRuns) * 1000) / 10 : 0;
  const avgFrames = clearCount > 0 ? ep.clearFramesRing.reduce((a, b) => a + b, 0) / clearCount : null;
  const avgClearSec = avgFrames !== null ? Math.round((avgFrames / LIVE_FPS_V44) * 100) / 100 : null;
  return {
    envKey: ep.envKey,
    epochKey: ep.epochKey,
    buildFingerprint: ep.buildFingerprint,
    clearCount,
    defeatCount: ep.defeatCount,
    failureRatePct,
    avgClearFrames: avgFrames !== null ? Math.round(avgFrames * 10) / 10 : null,
    avgClearSec,
    currentWaveLiveFrames: ep.currentWaveLiveFrames,
  };
}

export class BattleEfficiencyTrackerV44 {
  private activeEpoch: MutableEpochV44 | null = null;
  private readonly prevEpochByEnvKey = new Map<string, EfficiencyEpochSnapshotV44>();

  public ensureContext(ctx: BattleTelemetryContextV44): void {
    const envKey = computeTelemetryEnvKeyV44(ctx);
    const epochKey = `${envKey}|${ctx.buildFingerprint}`;
    if (this.activeEpoch && this.activeEpoch.epochKey === epochKey) return;
    if (this.activeEpoch && this.activeEpoch.envKey === envKey) {
      const prevSnap = toEpochSnapshotV44(this.activeEpoch);
      const existingBaseline = this.prevEpochByEnvKey.get(envKey);
      if (
        prevSnap.clearCount >= MIN_COMPARISON_SAMPLES_V44 ||
        (!existingBaseline && (prevSnap.clearCount > 0 || prevSnap.defeatCount > 0))
      ) {
        this.prevEpochByEnvKey.set(envKey, prevSnap);
      }
    }
    this.activeEpoch = {
      envKey,
      epochKey,
      buildFingerprint: ctx.buildFingerprint,
      clearFramesRing: [],
      defeatCount: 0,
      currentWaveLiveFrames: 0,
    };
  }

  public recordOnlineSimulatedFrame(ctx: BattleTelemetryContextV44, frameCount = 1): void {
    this.ensureContext(ctx);
    if (!this.activeEpoch || frameCount <= 0) return;
    this.activeEpoch.currentWaveLiveFrames += Math.floor(frameCount);
  }

  public resetCurrentWaveTimer(): void {
    if (this.activeEpoch) this.activeEpoch.currentWaveLiveFrames = 0;
  }

  public recordWaveClear(ctx: BattleTelemetryContextV44, explicitFrames?: number): void {
    this.ensureContext(ctx);
    if (!this.activeEpoch) return;
    const usedFrames = Math.max(1, Math.floor(explicitFrames ?? this.activeEpoch.currentWaveLiveFrames));
    this.activeEpoch.clearFramesRing.push(usedFrames);
    if (this.activeEpoch.clearFramesRing.length > MAX_CLEAR_SAMPLES_RING_V44) {
      this.activeEpoch.clearFramesRing.shift();
    }
    this.activeEpoch.currentWaveLiveFrames = 0;
  }

  public recordWaveDefeat(ctx: BattleTelemetryContextV44): void {
    this.ensureContext(ctx);
    if (!this.activeEpoch) return;
    this.activeEpoch.defeatCount += 1;
    this.activeEpoch.currentWaveLiveFrames = 0;
  }

  public projectComparison(ctx: BattleTelemetryContextV44): EfficiencyComparisonProjectionV44 {
    this.ensureContext(ctx);
    const cur = toEpochSnapshotV44(this.activeEpoch!);
    const prev = this.prevEpochByEnvKey.get(cur.envKey) ?? null;
    const hasValid =
      prev !== null &&
      prev.clearCount >= MIN_COMPARISON_SAMPLES_V44 &&
      cur.clearCount >= MIN_COMPARISON_SAMPLES_V44 &&
      prev.avgClearSec !== null &&
      cur.avgClearSec !== null &&
      prev.avgClearSec > 0;
    const clearTimeDeltaSec = hasValid ? Math.round((cur.avgClearSec! - prev!.avgClearSec!) * 100) / 100 : null;
    const efficiencyDeltaPct = hasValid
      ? Math.round(((prev!.avgClearSec! - cur.avgClearSec!) / prev!.avgClearSec!) * 1000) / 10
      : null;
    let headlineZh = `当前构筑清波样本 ${cur.clearCount}/${MIN_COMPARISON_SAMPLES_V44} 轮`;
    if (hasValid) {
      const sign = efficiencyDeltaPct! >= 0 ? '+' : '';
      headlineZh = `调整前均时 ${prev!.avgClearSec!.toFixed(2)}s → 调整后均时 ${cur.avgClearSec!.toFixed(2)}s（效率变化 ${sign}${efficiencyDeltaPct!.toFixed(1)}%）`;
    } else if (cur.avgClearSec !== null) {
      headlineZh = `当前均时 ${cur.avgClearSec.toFixed(2)}s（样本 ${cur.clearCount}/${MIN_COMPARISON_SAMPLES_V44}${prev && prev.clearCount >= MIN_COMPARISON_SAMPLES_V44 ? ` · 前序基线 ${prev.avgClearSec!.toFixed(2)}s` : ''}）`;
    }
    const detailZh = `指纹 #${cur.buildFingerprint.slice(0, 6)} · 成功 ${cur.clearCount} 轮 / 阵亡 ${cur.defeatCount} 次（失败率 ${cur.failureRatePct.toFixed(1)}%，阵亡不计入均时）`;
    return {
      envKey: cur.envKey,
      current: cur,
      previous: prev,
      hasValidComparison: hasValid,
      clearTimeDeltaSec,
      efficiencyDeltaPct,
      headlineZh,
      detailZh,
    };
  }
}

export interface BossImmunityDiagnosticV44 {
  readonly targetNameZh: string;
  readonly suppressedElement: ElementV4;
  readonly suppressedElementZh: string;
  readonly severity: 'immune' | 'high_resist';
  readonly rawResistPct: number;
  readonly effectiveResistPct: number;
  readonly sunderRelicLabelZh: string;
  readonly sunderStatus: 'equipped_needs_pierce' | 'in_wallet_ready' | 'missing_unlockable' | 'locked_below_hell60';
  readonly equippedSunderCount: number;
  readonly hasSecondaryTransmuteBypass: boolean;
  readonly hasMercArmorShredSupport: boolean;
  readonly reasonZh: string;
  readonly recommendationZh: string;
}

export function resolvePrimaryDamageElementsV44(
  session: Pick<V41SessionState, 'build'>,
  snap: CompiledLoadoutSnapshotV41 | null,
): readonly ElementV4[] {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === session.build.primaryMasteryId);
  const out: ElementV4[] = [];
  const push = (el: ElementV4 | undefined) => {
    if (el && !out.includes(el)) out.push(el);
  };
  if (pm) {
    push(pm.slots.Q.components[0]?.nativeElement);
    push(pm.slots.P.components[0]?.nativeElement);
  }
  for (const conv of snap?.stage2Conversions ?? []) {
    if (conv.ratio >= 0.25) push(conv.to);
  }
  return out.length > 0 ? out : ['phys'];
}

export function evaluateBossImmunityAndSunderDiagnosticV44(params: {
  readonly session: Pick<V41SessionState, 'build' | 'difficulty' | 'relicSatchel' | 'wallet' | 'mercEquippedBySlot'>;
  readonly snap: CompiledLoadoutSnapshotV41 | null;
  readonly enemies: readonly {
    readonly name: string;
    readonly hp: number;
    readonly maxHp?: number;
    readonly isBoss?: boolean;
    readonly isElite?: boolean;
    readonly resistances?: readonly number[];
    readonly lowerResistTicks?: number;
    readonly huntersMarkTicks?: number;
  }[];
  readonly sourcePenetration?: Vec6;
}): BossImmunityDiagnosticV44 | null {
  const alive = params.enemies.filter((e) => e && e.hp > 0 && Array.isArray(e.resistances));
  if (alive.length === 0) return null;
  const focus = [...alive].sort((a, b) => {
    const rankA = a.isBoss ? 2 : a.isElite ? 1 : 0;
    const rankB = b.isBoss ? 2 : b.isElite ? 1 : 0;
    return rankB - rankA || (b.maxHp ?? b.hp) - (a.maxHp ?? a.hp);
  })[0];
  const activeElems = resolvePrimaryDamageElementsV44(params.session, params.snap);
  const equippedSunders = params.session.relicSatchel.equippedRelics.filter((r) => r.isSunderRelic && r.payload.sunderElement);
  const sunderSet = new Set<ElementV4>(equippedSunders.map((r) => r.payload.sunderElement!));
  const stripBonus = (focus.lowerResistTicks ?? 0) > 0 ? 32 : 0;

  for (const el of activeElems) {
    const idx = ELEMENT_INDEX_V4[el];
    const rawRes = Math.round(Number(focus.resistances?.[idx] ?? 0));
    const sundered = sunderSet.has(el);
    const pen = Math.round((params.sourcePenetration?.[idx] ?? params.snap?.sourcePenetration?.[idx] ?? 0) * 100);
    const baseAfterSunder = rawRes >= 100 ? (sundered ? 95 : rawRes) : rawRes;
    const effRes = baseAfterSunder >= 100 ? baseAfterSunder : baseAfterSunder - pen - stripBonus;
    if (baseAfterSunder < 100 && effRes < 75) continue;

    const severity: 'immune' | 'high_resist' = baseAfterSunder >= 100 ? 'immune' : 'high_resist';
    const relicDef = ALL_6_SUNDER_RELICS_V41.find((d) => d.payload.sunderElement === el)!;
    const inWallet = (params.session.wallet.relics ?? []).some((r) => r.relicDefId === relicDef.relicDefId);
    const hellReady =
      params.session.build.level >= 60 &&
      (params.session.difficulty === 'hell' || params.session.difficulty === 'torment');
    const sunderStatus: BossImmunityDiagnosticV44['sunderStatus'] = sundered
      ? 'equipped_needs_pierce'
      : inWallet && hellReady
        ? 'in_wallet_ready'
        : hellReady
          ? 'missing_unlockable'
          : 'locked_below_hell60';
    const hasSecondaryTransmuteBypass =
      params.session.build.secondaryPoints.t > 0 && params.session.build.secondary.transmutationChannels.some((c) => c.points > 0);
    const hasMercArmorShredSupport = Object.values(params.session.mercEquippedBySlot).some(Boolean);
    const elZh = ELEM_ZH_V44[el];
    const reasonZh =
      severity === 'immune'
        ? `目标【${focus.name}】对主攻${elZh}系免疫（原始抗性 ${rawRes}%），未破免前该系直伤被完全阻断。`
        : `目标【${focus.name}】对主攻${elZh}系呈高抗压制（结算抗性 ${effRes}%），有效输出被削减 ${effRes}%。`;
    const recommendationZh =
      sunderStatus === 'in_wallet_ready'
        ? `背包已持有【${relicDef.label}】，可立即前往圣物匣佩戴（Lv.60 地狱解锁，限佩 2 枚异元素契石，目前已佩 ${equippedSunders.length}/2）。`
        : sunderStatus === 'equipped_needs_pierce'
          ? `【${relicDef.label}】已将免疫压至 95% 基底，建议补充${elZh}系穿透暗金刻面、降抗技能或启用副系阶段 3 跨元素转化。`
          : sunderStatus === 'missing_unlockable'
            ? `可在地狱路点/秘境追猎【${relicDef.label}】（限佩 2 枚异元素，已佩 ${equippedSunders.length}/2），或先启用副系阶段 3 跨元素转化与随从破甲分担。`
            : `破免契石【${relicDef.label}】需 Lv.60 地狱难度解锁（限佩 2 枚异元素）；当前建议通过副系阶段 3 跨元素转化或随从异元素武器绕过。`;
    return {
      targetNameZh: focus.name,
      suppressedElement: el,
      suppressedElementZh: elZh,
      severity,
      rawResistPct: rawRes,
      effectiveResistPct: effRes,
      sunderRelicLabelZh: relicDef.label,
      sunderStatus,
      equippedSunderCount: equippedSunders.length,
      hasSecondaryTransmuteBypass,
      hasMercArmorShredSupport,
      reasonZh,
      recommendationZh,
    };
  }
  return null;
}

export interface PreDeathDamageSampleV44 {
  readonly frame: number;
  readonly element: ElementV4;
  readonly mitigatedDamage: number;
  readonly sourceName: string;
  readonly affixIds?: readonly string[];
  readonly damageSourceKind?: 'direct' | 'dot' | 'death_burst';
  readonly dotKind?: DotKindV42;
}

export interface DefeatElementShareRowV44 {
  readonly element: ElementV4;
  readonly elementZh: string;
  readonly totalDamage: number;
  readonly sharePct: number;
  readonly effectiveResPct: number;
  readonly resCapPct: number;
  readonly resDeficitPct: number;
  readonly recommendedGemColor: GemColorV41;
  readonly recommendedGemLabelZh: string;
}

export interface NormalOriginRetryTargetV44 {
  readonly trackMode: 'expedition' | 'waypoint';
  readonly nodeId: string;
  readonly waypointId: string | null;
  readonly labelZh: string;
}

export interface DefeatPostMortemReportV44 {
  readonly domain: 'normal' | 'expert';
  readonly isReadOnlyExpertArchive: boolean;
  readonly allowRetrySameNode: boolean;
  readonly originRetryTarget: NormalOriginRetryTargetV44 | null;
  readonly deathFrame: number;
  readonly windowFrames: number;
  readonly totalWindowDamage: number;
  readonly dominantElement: ElementV4;
  readonly dominantElementZh: string;
  readonly dominantSharePct: number;
  readonly dominantResDeficitPct: number;
  readonly recommendedGemColor: GemColorV41;
  readonly recommendedGemLabelZh: string;
  readonly fatalKillerNameZh: string;
  readonly fatalAffixLabelsZh: readonly string[];
  readonly windowContributorAffixLabelsZh: readonly string[];
  readonly finalBuildSnapshotZh: string;
  readonly shortfallPostMortemZh: string;
  readonly elementRows: readonly DefeatElementShareRowV44[];
  readonly dotDiagnosticsV46: DefeatDotDiagnosticsV46;
}

const ELEM_GEM_REMEDIATION_V44: Readonly<Record<ElementV4, { readonly color: GemColorV41; readonly labelZh: string }>> =
  Object.freeze({
    phys: { color: 'bonestone', labelZh: '骨石 / 物免护甲' },
    fire: { color: 'ruby', labelZh: '红宝石（火抗防具镶嵌）' },
    cold: { color: 'sapphire', labelZh: '蓝宝石（冰抗防具镶嵌）' },
    light: { color: 'topaz', labelZh: '黄宝石（电抗防具镶嵌）' },
    poison: { color: 'emerald', labelZh: '祖母绿（毒抗防具镶嵌）' },
    magic: { color: 'amethyst', labelZh: '紫宝石（生命上限缓冲）' },
  });

export class PreDeathDamageRingBufferV44 {
  private events: PreDeathDamageSampleV44[] = [];

  public clear(): void {
    this.events = [];
  }

  public getLatestFrame(): number {
    return this.events.length > 0 ? this.events[this.events.length - 1].frame : 0;
  }

  public recordIncomingHit(sample: PreDeathDamageSampleV44): void {
    if (!(sample.mitigatedDamage > 0)) return;
    const floorFrame = sample.frame - PRE_DEATH_WINDOW_FRAMES_V44;
    if (this.events.length > 0 && sample.frame < this.events[this.events.length - 1].frame) {
      this.events = [];
    }
    this.events.push(sample);
    if (this.events.length > MAX_PRE_DEATH_EVENTS_RING_V44) {
      this.events = this.events.filter((e) => e.frame >= floorFrame).slice(-MAX_PRE_DEATH_EVENTS_RING_V44);
    }
  }

  public buildPostMortem(params: {
    readonly domain: 'normal' | 'expert';
    readonly deathFrame: number;
    readonly killerNameZh: string;
    readonly killerElementFallback?: ElementV4;
    readonly killerAffixIds?: readonly string[];
    readonly heroEffectiveRes: Vec6;
    readonly heroResCaps?: Vec6;
    readonly physDrPct?: number;
    readonly heroDotMitigationPct?: number;
    readonly heroDotDurationRedPct?: number;
    readonly finalBuildSnapshotZh: string;
    readonly originTarget: NormalOriginRetryTargetV44 | null;
  }): DefeatPostMortemReportV44 {
    const minFrame = params.deathFrame - PRE_DEATH_WINDOW_FRAMES_V44;
    const windowHits = this.events.filter((e) => e.frame >= minFrame && e.frame <= params.deathFrame);
    const lethalSample = windowHits.length > 0 ? windowHits[windowHits.length - 1] : undefined;
    const resolvedKillerNameZh = params.killerNameZh || lethalSample?.sourceName || '深渊敌群';
    const sums: number[] = [0, 0, 0, 0, 0, 0];
    const fatalAffixIdSet = new Set<string>(params.killerAffixIds ?? []);
    if (params.killerAffixIds === undefined) {
      if (lethalSample && lethalSample.sourceName === resolvedKillerNameZh) {
        for (const a of lethalSample.affixIds ?? []) fatalAffixIdSet.add(a);
      } else {
        for (const h of windowHits) {
          if (h.sourceName === resolvedKillerNameZh) {
            for (const a of h.affixIds ?? []) fatalAffixIdSet.add(a);
          }
        }
      }
    }
    const contributorAffixIdSet = new Set<string>();
    for (const h of windowHits) {
      sums[ELEMENT_INDEX_V4[h.element]] += h.mitigatedDamage;
      for (const a of h.affixIds ?? []) {
        if (!fatalAffixIdSet.has(a)) contributorAffixIdSet.add(a);
      }
    }
    let total = sums.reduce((a, b) => a + b, 0);
    if (total <= 0) {
      const fbEl = params.killerElementFallback ?? (/电|雷/.test(resolvedKillerNameZh) ? 'light' : /火|炎/.test(resolvedKillerNameZh) ? 'fire' : /冰|霜/.test(resolvedKillerNameZh) ? 'cold' : /毒|疫/.test(resolvedKillerNameZh) ? 'poison' : 'phys');
      sums[ELEMENT_INDEX_V4[fbEl]] = 100;
      total = 100;
    }
    const caps: Vec6 = params.heroResCaps ?? [50, 75, 75, 75, 75, 75];
    const rows: DefeatElementShareRowV44[] = V4_ELEMENTS.map((el, idx) => {
      const dmg = Math.round(sums[idx]);
      const sharePct = Math.round((sums[idx] / Math.max(1, total)) * 1000) / 10;
      const eff = idx === 0 ? Math.round(params.physDrPct ?? params.heroEffectiveRes[0] ?? 0) : Math.round(params.heroEffectiveRes[idx] ?? 0);
      const cap = idx === 0 ? 50 : Math.min(95, Math.max(75, Math.round(caps[idx] ?? 75)));
      const deficit = Math.max(0, cap - eff);
      const gem = ELEM_GEM_REMEDIATION_V44[el];
      return {
        element: el,
        elementZh: ELEM_ZH_V44[el],
        totalDamage: dmg,
        sharePct,
        effectiveResPct: eff,
        resCapPct: cap,
        resDeficitPct: deficit,
        recommendedGemColor: gem.color,
        recommendedGemLabelZh: gem.labelZh,
      };
    });
    const dominant = [...rows].sort((a, b) => b.totalDamage - a.totalDamage)[0];
    const mapAffixLabelsZh = (ids: Iterable<string>): readonly string[] =>
      Array.from(ids)
        .map((id) => ENEMY_AFFIX_DEFS_V42[id as EnemyAffixIdV42]?.name ?? id)
        .filter(Boolean);
    const fatalAffixLabelsZh = mapAffixLabelsZh(fatalAffixIdSet);
    const windowContributorAffixLabelsZh = mapAffixLabelsZh(contributorAffixIdSet);
    const shortfallPostMortemZh =
      dominant.element === 'phys'
        ? `致死前 10s 内物理承伤占比 ${dominant.sharePct}%（当前物免 ${dominant.effectiveResPct}%，距 50% 上限差 ${dominant.resDeficitPct}%）。`
        : `致死前 10s 内${dominant.elementZh}系承伤占比 ${dominant.sharePct}%（当前${dominant.elementZh}抗 ${dominant.effectiveResPct}% / 上限 ${dominant.resCapPct}%，缺口 ${dominant.resDeficitPct}%）。`;
    const dotDiagnosticsV46 = evaluateDefeatDotDiagnosticsV46({
      windowHits,
      totalWindowDamage: total,
      heroEffectiveRes: params.heroEffectiveRes,
      heroResCaps: caps,
      physDrPct: Math.round(params.physDrPct ?? params.heroEffectiveRes[0] ?? 0),
      heroDotMitigationPct: params.heroDotMitigationPct,
      heroDotDurationRedPct: params.heroDotDurationRedPct,
    });
    const isExpert = params.domain === 'expert';
    return {
      domain: params.domain,
      isReadOnlyExpertArchive: isExpert,
      allowRetrySameNode: !isExpert,
      originRetryTarget: isExpert ? null : params.originTarget,
      deathFrame: params.deathFrame,
      windowFrames: PRE_DEATH_WINDOW_FRAMES_V44,
      totalWindowDamage: Math.round(total),
      dominantElement: dominant.element,
      dominantElementZh: dominant.elementZh,
      dominantSharePct: dominant.sharePct,
      dominantResDeficitPct: dominant.resDeficitPct,
      recommendedGemColor: dominant.recommendedGemColor,
      recommendedGemLabelZh: dominant.recommendedGemLabelZh,
      fatalKillerNameZh: resolvedKillerNameZh,
      fatalAffixLabelsZh,
      windowContributorAffixLabelsZh,
      finalBuildSnapshotZh: params.finalBuildSnapshotZh,
      shortfallPostMortemZh,
      elementRows: rows,
      dotDiagnosticsV46,
    };
  }
}
