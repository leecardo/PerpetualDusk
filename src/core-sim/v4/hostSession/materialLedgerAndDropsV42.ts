/**
 * PerpetualDusk V4.2 (v4.2.0.8) · Host Pandemonium Material Ledger, Wave Material Drops
 * (Keys, Essences, WT3 Despair Sigils) & World Event Progress / Trigger Rules (Pure Zero-DOM).
 */

import type { RngFourStreamsStateV4, WaveLootContextV42 } from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import {
  getRealmSpecByKindV42,
  getWaypointByIdV42,
  normalizeTormentTierV42,
  normalizeWaypointDifficultyV42,
  type MiniUberOrganBossV42,
} from './waypointAndRealmCatalogV42.js';
import { WAYPOINT_HUNT_ZONES_V42, type WaypointBossMaterialDropV42 } from './waypointCatalogDataV42.js';
import { getActiveHellTormentOathV42 } from './zoneEcologyTypesV42.js';

export type PandemoniumKeyIdV42 = 'terror' | 'hate' | 'destruction';
export type PandemoniumOrganIdV42 = 'horn' | 'eye' | 'brain';
export type PandemoniumEssenceIdV42 = 'twisted' | 'charged' | 'burning' | 'festering';

export const PANDEMONIUM_KEY_IDS_V42: readonly PandemoniumKeyIdV42[] = Object.freeze([
  'terror',
  'hate',
  'destruction',
]);

export const PANDEMONIUM_ORGAN_IDS_V42: readonly PandemoniumOrganIdV42[] = Object.freeze([
  'horn',
  'eye',
  'brain',
]);

export const PANDEMONIUM_ESSENCE_IDS_V42: readonly PandemoniumEssenceIdV42[] = Object.freeze([
  'twisted',
  'charged',
  'burning',
  'festering',
]);

export const PANDEMONIUM_KEY_LABELS_V42: Readonly<Record<PandemoniumKeyIdV42, string>> = Object.freeze({
  terror: '恐惧之钥',
  hate: '憎恨之钥',
  destruction: '毁灭之钥',
});

export const PANDEMONIUM_ORGAN_LABELS_V42: Readonly<Record<PandemoniumOrganIdV42, string>> = Object.freeze({
  horn: '暗黑之角',
  eye: '魔神之眼',
  brain: '墨菲斯托之脑',
});

export const PANDEMONIUM_ESSENCE_LABELS_V42: Readonly<Record<PandemoniumEssenceIdV42, string>> = Object.freeze({
  twisted: '扭曲精华',
  charged: '充能精华',
  burning: '燃烧精华',
  festering: '腐败精华',
});

export interface MaterialEconomyConfigV42 {
  readonly singleKeyDustCost: number;
  readonly sigilBaseChance: number;
  readonly sigilMinEffectiveAlvl: number;
  readonly worldEventRegularWaveGain: number;
  readonly worldEventBossWaveGain: number;
  readonly worldEventCapPct: number;
  readonly worldEventDefeatRetentionPct: number;
  readonly worldEventForceSummonEmberCost: number;
}

export const DEFAULT_MATERIAL_ECONOMY_CONFIG_V42: MaterialEconomyConfigV42 = Object.freeze({
  singleKeyDustCost: 150,
  sigilBaseChance: 0.1,
  sigilMinEffectiveAlvl: 85,
  worldEventRegularWaveGain: 2,
  worldEventBossWaveGain: 5,
  worldEventCapPct: 100,
  worldEventDefeatRetentionPct: 50,
  worldEventForceSummonEmberCost: 6,
});

export interface PandemoniumLedgerV42 {
  readonly keys: Readonly<Record<PandemoniumKeyIdV42, number>>;
  readonly organs: Readonly<Record<PandemoniumOrganIdV42, number>>;
  readonly essences: Readonly<Record<PandemoniumEssenceIdV42, number>>;
  readonly absolutionTokens: number;
  readonly despairSigils: number;
  readonly worldEventPct: number;
}

export interface PandemoniumLedgerDeltaV42 {
  readonly keys?: Partial<Readonly<Record<PandemoniumKeyIdV42, number>>>;
  readonly organs?: Partial<Readonly<Record<PandemoniumOrganIdV42, number>>>;
  readonly essences?: Partial<Readonly<Record<PandemoniumEssenceIdV42, number>>>;
  readonly absolutionTokens?: number;
  readonly despairSigils?: number;
  readonly worldEventPctDelta?: number;
  readonly worldEventPctSet?: number;
}

export interface PandemoniumLedgerUpdateResultV42 {
  readonly ok: boolean;
  readonly next: PandemoniumLedgerV42;
  readonly errorCode?: string;
}

export interface WaveHostMaterialsInputV42 {
  readonly sourceKind: WaveLootContextV42['sourceKind'];
  readonly waypointId?: string;
  readonly realmKind?: WaveLootContextV42['realmKind'];
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly effectiveAreaLevel: number;
  readonly isBossWave: boolean;
  readonly isFinalWave?: boolean;
  readonly playersCount?: number;
  readonly killedEliteCount?: number;
  readonly killedBossCount?: number;
  readonly killedBossId?: string | null;
  readonly wsBonusMult?: number;
  readonly ledger: PandemoniumLedgerV42;
  readonly streams: RngFourStreamsStateV4;
  readonly config?: Partial<MaterialEconomyConfigV42>;
}

export interface WaveHostMaterialsResultV42 {
  readonly nextLedger: PandemoniumLedgerV42;
  readonly keyDrops: Readonly<Partial<Record<PandemoniumKeyIdV42, number>>>;
  readonly essenceDrops: Readonly<Partial<Record<PandemoniumEssenceIdV42, number>>>;
  readonly despairSigilsGained: number;
  readonly worldEventPctGain: number;
  readonly worldEventReady: boolean;
  readonly sigilEligible: boolean;
  readonly sigilChecksPerformed: number;
  readonly rngDraws: number;
  readonly nextStreams: RngFourStreamsStateV4;
}

export interface WorldEventTriggerCheckInputV42 {
  readonly difficulty: string;
  readonly worldEventPct: number;
  readonly isOffline?: boolean;
  readonly hasActiveSpecialEncounter?: boolean;
  readonly hasPendingSettlement?: boolean;
  readonly isHeroDead?: boolean;
  readonly atSafeWaveBoundary?: boolean;
  readonly isForceSummon?: boolean;
}

export interface WorldEventTriggerCheckResultV42 {
  readonly canTrigger: boolean;
  readonly pendingOnReturn: boolean;
  readonly mode: 'natural' | 'force_summon' | 'blocked';
  readonly reasonCode:
    | 'READY_NATURAL'
    | 'READY_FORCE_SUMMON'
    | 'DIFFICULTY_TOO_LOW'
    | 'OFFLINE_ACCUMULATE_ONLY'
    | 'ACTIVE_ENCOUNTER_LOCKED'
    | 'PENDING_SETTLEMENT_LOCKED'
    | 'HERO_DEAD'
    | 'NOT_AT_SAFE_BOUNDARY'
    | 'PROGRESS_INCOMPLETE';
  readonly reason: string;
}

export interface WorldEventOutcomeResultV42 {
  readonly nextLedger: PandemoniumLedgerV42;
  readonly worldEventPctBefore: number;
  readonly worldEventPctAfter: number;
  readonly embersAwarded: number;
  readonly alreadySettled: boolean;
}

const ACT_BOSS_MATERIAL_BY_ID_V42: ReadonlyMap<string, WaypointBossMaterialDropV42> = new Map(
  WAYPOINT_HUNT_ZONES_V42
    .filter((wp) => wp.boss?.kind === 'act_boss' && wp.bossMaterialDrop?.kind === 'essence')
    .map((wp) => [wp.boss!.bossId, wp.bossMaterialDrop!]),
);

function nonNegInt(value: unknown): number {
  const n = Math.floor(Number(value) || 0);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function clampPct(value: unknown, cap = 100): number {
  const n = Math.floor(Number(value) || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(cap, n);
}

export function resolveEconomyConfigV42(
  overrides?: Partial<MaterialEconomyConfigV42>,
): MaterialEconomyConfigV42 {
  if (!overrides) return DEFAULT_MATERIAL_ECONOMY_CONFIG_V42;
  return { ...DEFAULT_MATERIAL_ECONOMY_CONFIG_V42, ...overrides };
}

export function createEmptyPandemoniumLedgerV42(): PandemoniumLedgerV42 {
  return {
    keys: { terror: 0, hate: 0, destruction: 0 },
    organs: { horn: 0, eye: 0, brain: 0 },
    essences: { twisted: 0, charged: 0, burning: 0, festering: 0 },
    absolutionTokens: 0,
    despairSigils: 0,
    worldEventPct: 0,
  };
}

export function normalizePandemoniumLedgerV42(raw?: unknown): PandemoniumLedgerV42 {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const keys = (obj.keys && typeof obj.keys === 'object' ? obj.keys : {}) as Record<string, unknown>;
  const organs = (obj.organs && typeof obj.organs === 'object' ? obj.organs : {}) as Record<string, unknown>;
  const essences = (obj.essences && typeof obj.essences === 'object' ? obj.essences : {}) as Record<string, unknown>;
  return {
    keys: {
      terror: nonNegInt(keys.terror),
      hate: nonNegInt(keys.hate),
      destruction: nonNegInt(keys.destruction),
    },
    organs: {
      horn: nonNegInt(organs.horn),
      eye: nonNegInt(organs.eye),
      brain: nonNegInt(organs.brain),
    },
    essences: {
      twisted: nonNegInt(essences.twisted),
      charged: nonNegInt(essences.charged),
      burning: nonNegInt(essences.burning),
      festering: nonNegInt(essences.festering),
    },
    absolutionTokens: nonNegInt(obj.absolutionTokens),
    despairSigils: nonNegInt(obj.despairSigils),
    worldEventPct: clampPct(obj.worldEventPct, DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.worldEventCapPct),
  };
}

function applyRecordDelta<K extends string>(
  base: Readonly<Record<K, number>>,
  ids: readonly K[],
  delta?: Partial<Readonly<Record<K, number>>>,
): { readonly ok: boolean; readonly next: Record<K, number> } {
  const next = { ...base } as Record<K, number>;
  if (!delta) return { ok: true, next };
  for (const id of ids) {
    const d = Math.trunc(Number(delta[id] ?? 0));
    if (!Number.isSafeInteger(d)) return { ok: false, next };
    const updated = next[id] + d;
    if (updated < 0) return { ok: false, next };
    next[id] = updated;
  }
  return { ok: true, next };
}

export function applyPandemoniumLedgerDeltaV42(
  ledger: PandemoniumLedgerV42,
  delta: PandemoniumLedgerDeltaV42,
  capPct = DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.worldEventCapPct,
): PandemoniumLedgerUpdateResultV42 {
  const cur = normalizePandemoniumLedgerV42(ledger);
  const k = applyRecordDelta(cur.keys, PANDEMONIUM_KEY_IDS_V42, delta.keys);
  if (!k.ok) return { ok: false, next: cur, errorCode: 'INSUFFICIENT_KEYS' };
  const o = applyRecordDelta(cur.organs, PANDEMONIUM_ORGAN_IDS_V42, delta.organs);
  if (!o.ok) return { ok: false, next: cur, errorCode: 'INSUFFICIENT_ORGANS' };
  const e = applyRecordDelta(cur.essences, PANDEMONIUM_ESSENCE_IDS_V42, delta.essences);
  if (!e.ok) return { ok: false, next: cur, errorCode: 'INSUFFICIENT_ESSENCES' };

  const absolutionTokens = cur.absolutionTokens + Math.trunc(Number(delta.absolutionTokens ?? 0));
  if (absolutionTokens < 0) return { ok: false, next: cur, errorCode: 'INSUFFICIENT_ABSOLUTION_TOKENS' };
  const despairSigils = cur.despairSigils + Math.trunc(Number(delta.despairSigils ?? 0));
  if (despairSigils < 0) return { ok: false, next: cur, errorCode: 'INSUFFICIENT_DESPAIR_SIGILS' };

  const worldEventPct = delta.worldEventPctSet !== undefined
    ? clampPct(delta.worldEventPctSet, capPct)
    : clampPct(cur.worldEventPct + Math.trunc(Number(delta.worldEventPctDelta ?? 0)), capPct);

  return {
    ok: true,
    next: {
      keys: k.next,
      organs: o.next,
      essences: e.next,
      absolutionTokens,
      despairSigils,
      worldEventPct,
    },
  };
}

export function selectMissingMiniUberOrganV42(
  organs: Readonly<Record<PandemoniumOrganIdV42, number>>,
): MiniUberOrganBossV42 {
  const spec = getRealmSpecByKindV42('mini_uber');
  const rotation = spec?.organRotation ?? [];
  let chosen = rotation[0];
  let minCount = Infinity;
  // Tie-break order strictly follows horn -> eye -> brain as frozen in endgameRealmsDataV42.
  for (const entry of rotation) {
    const count = nonNegInt(organs[entry.organ]);
    if (count < minCount) {
      minCount = count;
      chosen = entry;
    }
  }
  return chosen;
}

export function calcKeyDropChanceV42(
  baseChance: number,
  maxPlayersChance: number | undefined,
  playersCount = 1,
): number {
  const base = Math.max(0, Math.min(1, Number(baseChance) || 0));
  if (maxPlayersChance === undefined || maxPlayersChance <= base) return base;
  const maxC = Math.max(base, Math.min(1, Number(maxPlayersChance) || base));
  const clampedPlayers = Math.max(1, Math.min(8, Math.floor(Number(playersCount) || 1)));
  return base + (maxC - base) * ((clampedPlayers - 1) / 7);
}

export function isDespairSigilEligibleV42(params: {
  readonly sourceKind: WaveLootContextV42['sourceKind'];
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly effectiveAreaLevel: number;
  readonly config?: Partial<MaterialEconomyConfigV42>;
}): boolean {
  if (params.sourceKind !== 'waypoint') return false;
  const diff = normalizeWaypointDifficultyV42(params.difficulty);
  if (diff !== 'hell') return false;
  if (normalizeTormentTierV42(params.tormentTier) !== 3) return false;
  const cfg = resolveEconomyConfigV42(params.config);
  return Math.floor(Number(params.effectiveAreaLevel) || 0) >= cfg.sigilMinEffectiveAlvl;
}

function resolveBossMaterialSpecForWaveV42(
  input: WaveHostMaterialsInputV42,
): WaypointBossMaterialDropV42 | null {
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  if (diff !== 'hell') return null;
  if (input.sourceKind === 'waypoint') {
    const isFinal = input.isFinalWave ?? input.isBossWave;
    if (!isFinal || !input.waypointId) return null;
    const wp = getWaypointByIdV42(input.waypointId);
    if (!wp?.boss || !wp.bossMaterialDrop) return null;
    if (input.killedBossId && input.killedBossId !== wp.boss.bossId) return null;
    return wp.bossMaterialDrop;
  }
  if (input.sourceKind === 'expedition' && input.isBossWave && input.killedBossId) {
    return ACT_BOSS_MATERIAL_BY_ID_V42.get(input.killedBossId) ?? null;
  }
  return null;
}

export function resolveWaveHostMaterialsV42(
  input: WaveHostMaterialsInputV42,
): WaveHostMaterialsResultV42 {
  const cfg = resolveEconomyConfigV42(input.config);
  const curLedger = normalizePandemoniumLedgerV42(input.ledger);
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  let streams = input.streams;
  let rngDraws = 0;

  const keyDrops: Partial<Record<PandemoniumKeyIdV42, number>> = {};
  const essenceDrops: Partial<Record<PandemoniumEssenceIdV42, number>> = {};

  const bossDrop = resolveBossMaterialSpecForWaveV42(input);
  if (bossDrop && bossDrop.minDifficulty === 'hell') {
    const chance = bossDrop.kind === 'key'
      ? calcKeyDropChanceV42(bossDrop.baseChance, bossDrop.maxPlayersChance, input.playersCount)
      : Math.max(0, Math.min(1, bossDrop.baseChance));
    const draw = drawFloat01V4(streams, 'lootAndForge');
    streams = draw.streams;
    rngDraws += 1;
    if (draw.value < chance) {
      if (bossDrop.kind === 'key') {
        const kid = bossDrop.materialId as PandemoniumKeyIdV42;
        keyDrops[kid] = (keyDrops[kid] ?? 0) + 1;
      } else {
        const eid = bossDrop.materialId as PandemoniumEssenceIdV42;
        essenceDrops[eid] = (essenceDrops[eid] ?? 0) + 1;
      }
    }
  }

  const sigilEligible = isDespairSigilEligibleV42(input);
  let despairSigilsGained = 0;
  let sigilChecksPerformed = 0;
  if (sigilEligible) {
    const checks = nonNegInt(input.killedEliteCount) + nonNegInt(input.killedBossCount);
    const oath = getActiveHellTormentOathV42('hell', 3);
    const wsMult = Math.max(1, Number(input.wsBonusMult ?? oath.wsBonusMult) || oath.wsBonusMult);
    const sigilChance = Math.min(1, Math.max(0, cfg.sigilBaseChance * wsMult));
    for (let i = 0; i < checks; i++) {
      const draw = drawFloat01V4(streams, 'lootAndForge');
      streams = draw.streams;
      rngDraws += 1;
      sigilChecksPerformed += 1;
      if (draw.value < sigilChance) despairSigilsGained += 1;
    }
  }

  let worldEventPctGain = 0;
  if (diff === 'hell' && input.sourceKind !== 'realm') {
    const rawGain = input.isBossWave ? cfg.worldEventBossWaveGain : cfg.worldEventRegularWaveGain;
    const room = Math.max(0, cfg.worldEventCapPct - curLedger.worldEventPct);
    worldEventPctGain = Math.min(room, rawGain);
  }

  const applied = applyPandemoniumLedgerDeltaV42(
    curLedger,
    {
      keys: keyDrops,
      essences: essenceDrops,
      despairSigils: despairSigilsGained,
      worldEventPctDelta: worldEventPctGain,
    },
    cfg.worldEventCapPct,
  );

  return {
    nextLedger: applied.next,
    keyDrops,
    essenceDrops,
    despairSigilsGained,
    worldEventPctGain,
    worldEventReady: applied.next.worldEventPct >= cfg.worldEventCapPct,
    sigilEligible,
    sigilChecksPerformed,
    rngDraws,
    nextStreams: streams,
  };
}

export function evaluateWorldEventTriggerV42(
  input: WorldEventTriggerCheckInputV42,
): WorldEventTriggerCheckResultV42 {
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  const pct = clampPct(input.worldEventPct);
  const full = pct >= DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.worldEventCapPct;

  if (diff !== 'hell') {
    return {
      canTrigger: false, pendingOnReturn: false, mode: 'blocked',
      reasonCode: 'DIFFICULTY_TOO_LOW', reason: '世界事件仅在地狱难度激活',
    };
  }
  if (input.isOffline) {
    return {
      canTrigger: false, pendingOnReturn: full, mode: 'blocked',
      reasonCode: 'OFFLINE_ACCUMULATE_ONLY',
      reason: full ? '离线已满 100%，待上线首个安全波界触发' : '离线仅积累进度，不触发世界事件战斗',
    };
  }
  if (input.isHeroDead) {
    return {
      canTrigger: false, pendingOnReturn: full, mode: 'blocked',
      reasonCode: 'HERO_DEAD', reason: '角色阵亡状态不可触发世界事件',
    };
  }
  if (input.hasActiveSpecialEncounter) {
    return {
      canTrigger: false, pendingOnReturn: full, mode: 'blocked',
      reasonCode: 'ACTIVE_ENCOUNTER_LOCKED', reason: '已有特殊遭遇进行中，禁止覆盖当前战场',
    };
  }
  if (input.hasPendingSettlement) {
    return {
      canTrigger: false, pendingOnReturn: full, mode: 'blocked',
      reasonCode: 'PENDING_SETTLEMENT_LOCKED', reason: '存在未决结算事务，请先完成恢复',
    };
  }
  if (!input.isForceSummon && input.atSafeWaveBoundary === false) {
    return {
      canTrigger: false, pendingOnReturn: full, mode: 'blocked',
      reasonCode: 'NOT_AT_SAFE_BOUNDARY', reason: '须在当前普通波结算完、下一波生成前的安全边界触发',
    };
  }
  if (full) {
    return {
      canTrigger: true, pendingOnReturn: false, mode: 'natural',
      reasonCode: 'READY_NATURAL', reason: '世界事件进度已达 100%，可开启地表裂隙魔君战',
    };
  }
  if (input.isForceSummon) {
    return {
      canTrigger: true, pendingOnReturn: false, mode: 'force_summon',
      reasonCode: 'READY_FORCE_SUMMON', reason: '进度未满 100%，需支付强召成本开启地表裂隙魔君战',
    };
  }
  return {
    canTrigger: false, pendingOnReturn: false, mode: 'blocked',
    reasonCode: 'PROGRESS_INCOMPLETE', reason: `当前世界事件进度 ${pct}% / 100%`,
  };
}

export function resolveWorldEventOutcomeV42(
  ledger: PandemoniumLedgerV42,
  outcome: 'victory' | 'defeat' | 'abandon',
  options?: {
    readonly alreadySettled?: boolean;
    readonly config?: Partial<MaterialEconomyConfigV42>;
  },
): WorldEventOutcomeResultV42 {
  const cur = normalizePandemoniumLedgerV42(ledger);
  if (options?.alreadySettled) {
    return {
      nextLedger: cur,
      worldEventPctBefore: cur.worldEventPct,
      worldEventPctAfter: cur.worldEventPct,
      embersAwarded: 0,
      alreadySettled: true,
    };
  }
  const cfg = resolveEconomyConfigV42(options?.config);
  if (outcome === 'victory') {
    const spec = getRealmSpecByKindV42('world_dclone');
    const clearEmbers = spec?.guaranteedEmbersOnClear ?? 3;
    const updated = applyPandemoniumLedgerDeltaV42(cur, { worldEventPctSet: 0 }, cfg.worldEventCapPct);
    return {
      nextLedger: updated.next,
      worldEventPctBefore: cur.worldEventPct,
      worldEventPctAfter: updated.next.worldEventPct,
      embersAwarded: clearEmbers,
      alreadySettled: false,
    };
  }
  const retain = Math.max(0, Math.min(99, Math.floor(cfg.worldEventDefeatRetentionPct)));
  const retainedPct = Math.min(cur.worldEventPct, retain);
  const updated = applyPandemoniumLedgerDeltaV42(cur, { worldEventPctSet: retainedPct }, cfg.worldEventCapPct);
  return {
    nextLedger: updated.next,
    worldEventPctBefore: cur.worldEventPct,
    worldEventPctAfter: updated.next.worldEventPct,
    embersAwarded: 0,
    alreadySettled: false,
  };
}

export interface HostMaterialAnnouncementV42 {
  readonly kind: 'key' | 'essence' | 'sigil' | 'world_event_ready';
  readonly message: string;
  readonly style: string;
}

export function applyHostMaterialsToStage7AndRealmV42(
  hostMaterials: WaveHostMaterialsResultV42,
  prevWorldEventPct: number,
  stage7: any,
  realmObj?: any,
): readonly HostMaterialAnnouncementV42[] {
  const next = hostMaterials.nextLedger;
  if (stage7) {
    stage7.keys = { ...next.keys };
    stage7.organs = { ...next.organs };
    stage7.essences = { ...next.essences };
    stage7.absolutionTokens = next.absolutionTokens;
    stage7.despairSigils = next.despairSigils;
    stage7.worldEventPct = next.worldEventPct;
  }
  if (realmObj) {
    realmObj.pandemonium = {
      ...(realmObj.pandemonium || {}),
      keys: { ...next.keys }, organs: { ...next.organs }, essences: { ...next.essences },
      absolutionTokens: next.absolutionTokens, despairSigils: next.despairSigils, worldEventPct: next.worldEventPct,
    };
  }
  const out: HostMaterialAnnouncementV42[] = [];
  for (const [kid, cnt] of Object.entries(hostMaterials.keyDrops)) {
    if ((cnt ?? 0) > 0) {
      const label = PANDEMONIUM_KEY_LABELS_V42[kid as PandemoniumKeyIdV42] ?? kid;
      out.push({ kind: 'key', message: `🗝 红门钥匙掉落：获得【${label}】×${cnt}！`, style: 'q-unique font-bold' });
    }
  }
  for (const [eid, cnt] of Object.entries(hostMaterials.essenceDrops)) {
    if ((cnt ?? 0) > 0) {
      const label = PANDEMONIUM_ESSENCE_LABELS_V42[eid as PandemoniumEssenceIdV42] ?? eid;
      out.push({ kind: 'essence', message: `🧪 魔神精华掉落：获得【${label}】×${cnt}！`, style: 'text-fuchsia-300 font-bold' });
    }
  }
  if (hostMaterials.despairSigilsGained > 0) {
    out.push({ kind: 'sigil', message: `☠ 绝望圣印掉落：获得【绝望圣印】×${hostMaterials.despairSigilsGained}（当前 ${next.despairSigils} 枚）！`, style: 'text-rose-300 font-bold' });
  }
  if (prevWorldEventPct < 100 && next.worldEventPct >= 100) {
    out.push({ kind: 'world_event_ready', message: '🌋 世界事件进度已达 100%！地表裂隙魔君蓄势待发（待安全边界触发）。', style: 'text-amber-300 font-bold' });
  }
  return out;
}
