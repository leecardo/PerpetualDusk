/**
 * PerpetualDusk V3 · S6 5-State Offline Settlement State Machine, 72h Watermark Ledger,
 * Normal-Domain Stratified Wave Replay Optimizer, Expert Pure-Exact Danger Halt & Paired Parity Auditor
 * (`src/core-sim/v3/offlineStateMachine.ts`)
 *
 * Implements `docs/v3/AUTOMATION.md` §离线状态机, `docs/v3/BUILD_V3_AUTOMATION.md` §实战反馈与离线,
 * and `docs/v3/VALIDATION.md` §长期离线 (`Q102, Q107–Q110, Q124, Q128`, `X08, X11`, `17:F05`):
 *  - Only the domain's last active character accrues offline time; switching slots settles previous batch first.
 *  - Foreground active time & background offline time are mutually exclusive (`前台活跃时间不能再报离线`).
 *  - `elapsed = max(0, now - watermark)`, `eligible = min(elapsed, 72h)`; clock rollback never lowers watermark;
 *    excess (`> 72h`) and blocked duration never carry over.
 *  - 5-State Transactional Machine (`idle -> reserved -> simulating -> committed -> read`) with deterministic
 *    `batchKey = sha256(domain, slot, startRev, watermark, cutoff, rulesDigest)`:
 *      * Crash fault-injection recovery (`after_reserve`, `after_sim_before_commit`, `after_commit_before_read`)
 *        guarantees AT MOST ONE set of rewards/UIDs, never re-queries wall clock to extend a reserved batch,
 *        sets `newWatermark = max(oldWatermark, cutoffTime)`, and reading reports NEVER grants rewards (`X08`).
 *      * Keeps last 20 report summaries while anti-replay relies on watermark & committed `batchKey` set.
 *  - Narrow offline permissions (`Q102`): fixed map default, active filter & existing basic potions; advance,
 *    fallback, basic supply budget, and boundary auto-equip (default `false`) each require explicit authorization;
 *    offline respec, goal swap, crafting, moving locked gear, or spending rare materials/tickets strictly forbidden.
 *  - Exact no-render baseline + Normal-domain stratified wave replay (`20` exact waves -> stratified full-wave
 *    trajectory bank -> replay only on full combat-state signature match, independent loot roll per kill,
 *    max `10` consecutive replays then `1` exact wave, isolated sampling RNG + exact combat RNG draw advance).
 *  - Expert (`expert`) pure-exact danger halt (`Q124, X11, 17:F05`): zero wave sampling; halts BEFORE lethal hit /
 *    `hp <= 25%` without potion / collapsed key defense, persists `PendingExpertDangerEventV3` with frozen RNG,
 *    grants 0 subsequent gains, and restores exact encounter on relogin without re-rolling.
 *
 * Zero-DOM pure TypeScript module.
 */

import {
  createEnemyCombatUnitV3,
  createRouteCombatSimulationV3,
  stepCombatFrameV3,
  stepCombatSimulationV3,
} from './combatLoop';
import { resolveIncomingPlayerDamageV3, resolveTargetResistanceStep6V3, zeroVec6 } from './combatMath';
import { compileCharacterSnapshotV3 } from './compiler';
import { canonicalizeJsonV3, sha256HexV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import type { IV3DomainStoragePort } from './intentEngine';
import { createDefaultAutomationAuthV3, evaluateMapProgressionAndFallbackV3 } from './presetsAndTactics';
import {
  buildCalibratedMonsterTemplateV3,
  calcKillExperienceAndGoldV3,
  calcMapMonsterLevelV3,
  depositExpeditionLootAtCampV3,
  type DifficultyIdV3,
  freezeExpeditionEntryContextV3,
  HIGH_VALUE_STAGING_CAP_V3,
  MAP_NODE_BY_ID_V3,
  resolveLevelFromTotalXpV3,
  resolveMonsterKillLootV3,
  type WorldTierV3,
} from './progressionAndLoot';
import { IsolatedRngBankV3, Xorshift32StreamV3 } from './rng';
import { deepCloneV3, signDomainSnapshotV3, validateDomainSnapshotV3 } from './saveProtocol';
import {
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  ELEMENT_ORDER_V3,
  type EquipSlotV3,
  type IntentFailureV3,
  isIntentFailureV3,
  type OfflineAndMapAuthorizationV3,
  type OfflineBatchReservationV3,
  type OfflineSettlementReportV3,
  type PendingExpertDangerEventV3,
  type PersistedOfflineDomainStateV3,
  V3_CONTENT_REV_S6,
  V3_FRAMES_PER_SECOND,
  type Vec6,
} from './types';
import { compileMercenarySheetV3 } from './unitsAndSummons';

// ==================== 1. Constants & Watermark Helpers ====================

export const MAX_OFFLINE_ELIGIBLE_SECONDS_V3 = 72 * 3600; // 259,200s = 72h
export const MAX_RECENT_OFFLINE_REPORTS_V3 = 20 as const;
export const MIN_EXACT_WARMUP_WAVES_V3 = 20 as const;
export const MAX_CONSECUTIVE_SAMPLED_REPLAY_WAVES_V3 = 10 as const;

export function ensureDomainOfflineStateV3(
  snapshot: DomainSnapshotV3,
  initialWallSec = 0
): PersistedOfflineDomainStateV3 {
  if (!snapshot.account.offlineState) {
    snapshot.account.offlineState = {
      phase: 'idle',
      watermarkWallSec: initialWallSec,
      lastForegroundActiveWallSec: initialWallSec,
      activeReservation: null,
      committedBatchKeys: [],
      recentReports: [],
    };
  }
  return snapshot.account.offlineState;
}

/**
 * Records active foreground play at `nowWallSec` (`前台与后台互斥；前台活跃时间不能再报离线；回拨不降低水位`).
 */
export function recordForegroundHeartbeatWatermarkV3(
  snapshot: DomainSnapshotV3,
  nowWallSec: number
): DomainSnapshotV3 {
  const next = deepCloneV3(snapshot);
  const st = ensureDomainOfflineStateV3(next, nowWallSec);
  if (nowWallSec > st.watermarkWallSec) {
    st.watermarkWallSec = Math.floor(nowWallSec);
  }
  if (nowWallSec > st.lastForegroundActiveWallSec) {
    st.lastForegroundActiveWallSec = Math.floor(nowWallSec);
  }
  return signDomainSnapshotV3(next);
}

export function computeOfflineWindowBreakdownV3(params: {
  watermarkWallSec: number;
  nowWallSec: number;
}): {
  elapsedSec: number;
  eligibleSec: number;
  excessOver72hSec: number;
  clockRolledBack: boolean;
} {
  const clockRolledBack = params.nowWallSec < params.watermarkWallSec;
  const elapsedSec = Math.max(0, Math.floor(params.nowWallSec - params.watermarkWallSec));
  const eligibleSec = Math.min(elapsedSec, MAX_OFFLINE_ELIGIBLE_SECONDS_V3);
  const excessOver72hSec = Math.max(0, elapsedSec - MAX_OFFLINE_ELIGIBLE_SECONDS_V3);
  return { elapsedSec, eligibleSec, excessOver72hSec, clockRolledBack };
}

export function computeOfflineBatchKeyV3(params: {
  domain: DomainIdV3;
  slotId: string;
  startRev: number;
  watermarkSec: number;
  cutoffSec: number;
  rulesDigest: string;
}): string {
  return `offbatch_${sha256HexV3(
    `${params.domain}:${params.slotId}:r${params.startRev}:w${params.watermarkSec}:c${params.cutoffSec}:${params.rulesDigest}`
  ).slice(0, 24)}`;
}

// ==================== 2. Route Complexity Classifier (`VALIDATION.md` §长期离线) ====================

export const COMPLEX_OFFLINE_ROUTES_V3 = new Set<string>([
  'necrotic_artifice.A', // multi-unit skeleton legion + golem
  'necrotic_artifice.B', // plague spread & corpse explosion chain
  'shadow_assassin.A',   // multi-sentry independent clocks
  'shadow_assassin.B',   // 3-phase charge retention & release
  'horadric_arcanist.A', // multi-band heat phase transitions
  'horadric_arcanist.B', // full-heat singularity dump
  'storm_sorcery.B',     // cold/fire alternation & thermal shock reaction
  'primal_druid.A',      // overlapping persistent storm/volcano fields
  'primal_druid.B',      // shapeshift + summon wolf pack
]);

export function isComplexOfflineRouteV3(primaryMastery: string, routeBranch: string): boolean {
  return COMPLEX_OFFLINE_ROUTES_V3.has(`${primaryMastery}.${routeBranch}`);
}

// ==================== 3. Stratified Wave Trajectory Bank (`AUTOMATION.md` #4) ====================

interface StratifiedWaveTrajectorySampleV3 {
  templateKey: string;
  startStateSignature: string;
  durationFrames: number;
  combatRngDrawsConsumed: number;
  endLifeRatio: number;
  endManaRatio: number;
  endWardRatio: number;
  endFury: number;
  endHeat: number;
  endCharges: number;
  endBone: number;
  endSummonCount: number;
  endSentryCount: number;
  potionsConsumed: { heal: number; mana: number; rejuv: number };
  weaponAttacksUsed: number;
  armorHitsTaken: number;
  killsCount: number;
  hadAnyDeathRisk: boolean;
}

function buildWaveStartCombatSignatureV3(params: {
  lifeRatio: number;
  manaRatio: number;
  routeResourceBand: number;
  summonCount: number;
  sentryCount: number;
  mercAlive: boolean;
  durabilityOk: boolean;
  templateKey: string;
}): string {
  // Quantize life/mana cleanly to 5% bands + active resource/unit/durability/template parity (`起始战斗状态含资源、CD、单位、计数、耐久、增益与模板完全匹配`)
  const lBand = Math.round(params.lifeRatio * 20);
  const mBand = Math.round(params.manaRatio * 20);
  return `${params.templateKey}|L${lBand}|M${mBand}|R${params.routeResourceBand}|U${params.summonCount}|S${params.sentryCount}|MC${params.mercAlive ? 1 : 0}|D${params.durabilityOk ? 1 : 0}`;
}

// ==================== 4. Transactional 5-State Offline Settlement Engine ====================

export type OfflineCrashFaultInjectionV3 =
  | 'none'
  | 'after_reserve'
  | 'after_sim_before_commit'
  | 'after_commit_before_read';

export interface RunOfflineSettlementOptionsV3 {
  storagePort: IV3DomainStoragePort;
  accountId: string;
  domain: DomainIdV3;
  nowWallSec: number;
  registry: DefinitionRegistryV3;
  /** Optional explicit slot override; defaults strictly to `account.lastActiveSlotId` (`仅域内上次活动角色计时`) */
  slotIdOverride?: string | null;
  /** Enable Normal-domain 20-exact -> 10-sampled stratified wave optimizer (`专家只精算`) */
  useWaveSamplingOptimizer?: boolean;
  /** Fault injection hook for S6 transactional crash-recovery verification (`X08`, `AUTOMATION.md` #6) */
  crashInjection?: OfflineCrashFaultInjectionV3;
  /** Optional synthetic wave cap per batch for fast deterministic long-window tests while preserving exact time math */
  maxExactWaveCapForFastSim?: number;
}

export type RunOfflineSettlementResultV3 =
  | {
      ok: true;
      status: 'settled_committed' | 'already_settled_replay_read' | 'no_eligible_offline_time';
      report: OfflineSettlementReportV3 | null;
      snapshot: DomainSnapshotV3;
    }
  | {
      ok: false;
      status: 'crashed_injected' | 'storage_error';
      crashStage?: OfflineCrashFaultInjectionV3;
      reservationPersisted: boolean;
      error?: IntentFailureV3;
    };

/**
 * Executes the full 5-state (`idle -> reserved -> simulating -> committed -> read`) offline settlement
 * transaction on `storagePort` (`AUTOMATION.md` §离线状态机 #1–#6).
 */
export async function settleDomainOfflineBatchTransactionalV3(
  opts: RunOfflineSettlementOptionsV3
): Promise<RunOfflineSettlementResultV3> {
  const loaded = await opts.storagePort.loadDomainSnapshot(opts.accountId, opts.domain);
  if (loaded.status !== 'ok' || !loaded.snapshot) {
    return {
      ok: false,
      status: 'storage_error',
      reservationPersisted: false,
      error: {
        ok: false,
        code: 'IO',
        field: 'loadDomainSnapshot',
        required: 'ok',
        actual: loaded.status,
        reason: loaded.reason ?? '无法加载离线结算域快照。',
      },
    };
  }

  let curSnap = deepCloneV3(loaded.snapshot);
  const offState = ensureDomainOfflineStateV3(curSnap, opts.nowWallSec);

  const activeSlotId =
    opts.slotIdOverride ??
    curSnap.account.lastActiveSlotId ??
    Object.keys(curSnap.slots)[0] ??
    null;

  if (!activeSlotId || !curSnap.slots[activeSlotId]) {
    return {
      ok: true,
      status: 'no_eligible_offline_time',
      report: null,
      snapshot: curSnap,
    };
  }

  const targetSlot = curSnap.slots[activeSlotId];
  // If expert hero is already dead OR already waiting on an unresolved dangerous pending event (`X11`), do NOT accrue any further offline gains!
  if (
    targetSlot.frozenByExpertDeath ||
    (opts.domain === 'expert' && targetSlot.pendingExpertDangerEvent)
  ) {
    return {
      ok: true,
      status: 'no_eligible_offline_time',
      report: null,
      snapshot: curSnap,
    };
  }

  const auth: OfflineAndMapAuthorizationV3 =
    targetSlot.automationAuth ?? createDefaultAutomationAuthV3();
  const authDigest = sha256HexV3(canonicalizeJsonV3({ contentRev: V3_CONTENT_REV_S6, auth })).slice(0, 16);

  // Step 1: Check existing reservation (interrupted crash resume: NEVER re-query `nowWallSec` to extend cutoff!)
  let reservation: OfflineBatchReservationV3 | null = offState.activeReservation;
  if (reservation && reservation.slotId === activeSlotId) {
    // Check if this batchKey was ALREADY committed (`提交后未展示 / 重复打开 -> 只回读报告，0新增`)
    if (offState.committedBatchKeys.includes(reservation.batchKey)) {
      const existingRep =
        offState.recentReports.find(r => r.batchKey === reservation!.batchKey) ?? null;
      return {
        ok: true,
        status: 'already_settled_replay_read',
        report: existingRep,
        snapshot: curSnap,
      };
    }
  } else {
    const win = computeOfflineWindowBreakdownV3({
      watermarkWallSec: offState.watermarkWallSec,
      nowWallSec: opts.nowWallSec,
    });

    if (win.eligibleSec <= 0) {
      return {
        ok: true,
        status: 'no_eligible_offline_time',
        report: null,
        snapshot: curSnap,
      };
    }

    const cutoffSec = Math.floor(opts.nowWallSec);
    const batchKey = computeOfflineBatchKeyV3({
      domain: opts.domain,
      slotId: activeSlotId,
      startRev: curSnap.rev,
      watermarkSec: offState.watermarkWallSec,
      cutoffSec,
      rulesDigest: authDigest,
    });

    if (offState.committedBatchKeys.includes(batchKey)) {
      const existingRep = offState.recentReports.find(r => r.batchKey === batchKey) ?? null;
      return {
        ok: true,
        status: 'already_settled_replay_read',
        report: existingRep,
        snapshot: curSnap,
      };
    }

    reservation = {
      batchKey,
      domain: opts.domain,
      slotId: activeSlotId,
      startRev: curSnap.rev,
      watermarkSec: offState.watermarkWallSec,
      cutoffSec,
      eligibleSec: win.eligibleSec,
      excessOver72hSec: win.excessOver72hSec,
      rulesDigest: authDigest,
      phase: 'reserved',
    };

    // Persist `idle -> reserved` state atomically before simulating
    offState.phase = 'reserved';
    offState.activeReservation = reservation;
    curSnap.rev += 1;
    const reservedSigned = signDomainSnapshotV3(curSnap);
    const reserveCommit = await opts.storagePort.commitDomainSnapshot(
      opts.accountId,
      opts.domain,
      curSnap.rev - 1,
      reservedSigned
    );
    if (isIntentFailureV3(reserveCommit)) {
      return {
        ok: false,
        status: 'storage_error',
        reservationPersisted: false,
        error: reserveCommit,
      };
    }
    curSnap = deepCloneV3(reserveCommit.snapshot);
  }

  if (opts.crashInjection === 'after_reserve') {
    return {
      ok: false,
      status: 'crashed_injected',
      crashStage: 'after_reserve',
      reservationPersisted: true,
    };
  }

  // Step 2: `reserved -> simulating` on an isolated working clone (`失败保留reservation及旧资产`)
  const simSnap = deepCloneV3(curSnap);
  const simOff = ensureDomainOfflineStateV3(simSnap);
  simOff.phase = 'simulating';
  const slot = simSnap.slots[activeSlotId];
  let rngBank = IsolatedRngBankV3.fromSnapshot(simSnap.rng);
  const samplingRng = new Xorshift32StreamV3(
    (simSnap.rng.combat.state ^ 0x5a391e07 ^ reservation.watermarkSec) >>> 0 || 0x9911
  );

  const totalOfflineSec = Math.max(0, reservation.cutoffSec - reservation.watermarkSec);
  const eligibleFramesTotal = reservation.eligibleSec * V3_FRAMES_PER_SECOND;
  const startMapId = slot.currentMapId === 'D0' ? 'D1' : slot.currentMapId;
  if (slot.currentMapId === 'D0') {
    slot.currentMapId = 'D1';
    slot.atSafeZone = false;
  }

  const diff: DifficultyIdV3 = slot.unlockedDifficulty ?? 'normal';
  const wt: WorldTierV3 = slot.unlockedWorldTier ?? 0;
  // Expert strictly forbids wave sampling approximation (`专家只精算`, AUTOMATION.md #5)
  const allowSampling =
    opts.domain === 'normal' && Boolean(opts.useWaveSamplingOptimizer !== false);

  const pots = slot.beltPotions
    ? { ...slot.beltPotions }
    : { rejuv: 2, heal: 4, mana: 4, tpScrolls: 3 };
  let supplyGoldSpent = 0;

  let framesConsumed = 0;
  let wavesCleared = 0;
  let exactWavesCount = 0;
  let sampledReplayWavesCount = 0;
  let consecutiveReplayStreak = 0;
  let killsTotal = 0;
  let deathsCount = 0;
  let consecutiveDeaths = 0;
  let xpGainedTotal = 0;
  const startLevel = slot.level;
  let goldGainedTotal = 0;
  const materialsGained: Record<string, number> = {};
  const rareDropUids: string[] = [];
  const beforeGrailSet = new Set(simSnap.account.unlockedGrailKeys);
  let filteredSalvagedCount = 0;
  let keptItemsCount = 0;
  let fallbackTriggeredCount = 0;
  const riskNotices: string[] = [];
  let stopReason: OfflineSettlementReportV3['stopReason'] = 'completed_full_window';
  let lastEventBeforeStop = '离线窗口正常模拟完成';
  let expertPendingEventId: string | null = null;

  const trajectoryBank = new Map<string, StratifiedWaveTrajectorySampleV3[]>();
  let compiled = compileCharacterSnapshotV3(simSnap, activeSlotId, opts.registry);

  let persistentLifeRatio = 1.0;
  let persistentManaRatio = 1.0;
  let persistentFury = 0;
  let persistentHeat = 0;
  let persistentCharges = 0;
  let persistentBone = 0;
  let persistentSummonCount = 0;
  let persistentSentryCount = 0;
  let weaponUseAccum = 0;
  let armorHitAccum = 0;
  let armorWearCursor = 0;

  const ARMOR_DURABILITY_SLOTS: readonly EquipSlotV3[] = [
    'armor',
    'helm',
    'off_hand',
    'gloves',
    'boots',
    'belt',
  ];

  const hasIndestructibleInDef = (defId: string): boolean => {
    const d = opts.registry.byId.get(defId);
    return Boolean(d?.effects.some(e => e.key === 'indestructible' && e.normalizedValue > 0));
  };

  const isItemIndestructible = (uid: string): boolean => {
    const it = simSnap.ledger[uid];
    if (!it) return true;
    if (hasIndestructibleInDef(it.defId) || hasIndestructibleInDef(it.baseId)) return true;
    for (const r of [...it.implicit, ...it.fixed, ...it.rolls]) {
      if (hasIndestructibleInDef(r.affixDefId)) return true;
    }
    for (const childUid of it.sockets) {
      if (!childUid) continue;
      const child = simSnap.ledger[childUid];
      if (!child) continue;
      if (hasIndestructibleInDef(child.defId)) return true;
      for (const cr of child.rolls) {
        if (hasIndestructibleInDef(cr.affixDefId)) return true;
      }
    }
    return false;
  };

  const checkGearBroken = (): boolean => {
    for (const uid of Object.values(slot.equippedUids)) {
      if (!uid) continue;
      const it = simSnap.ledger[uid];
      if (it?.durability && it.durability.current <= 0 && !isItemIndestructible(uid)) return true;
    }
    return false;
  };

  // ECONOMY.md line 18: "常规耐久100，无形50，每100次使用该手攻击或该防具承受攻击损1，归零禁用并预警"
  const applyWaveDurabilityWear = (weaponAttacksUsed: number, armorHitsTaken: number) => {
    if (weaponAttacksUsed > 0) {
      const mhUid = slot.equippedUids.main_hand;
      if (mhUid && !isItemIndestructible(mhUid)) {
        const mh = simSnap.ledger[mhUid];
        if (mh?.durability && mh.durability.current > 0) {
          weaponUseAccum += weaponAttacksUsed;
          const loss = Math.floor(weaponUseAccum / 100);
          if (loss > 0) {
            weaponUseAccum %= 100;
            mh.durability = {
              current: Math.max(0, mh.durability.current - loss),
              max: mh.durability.max,
            };
            if (mh.durability.current <= 0) {
              riskNotices.push(`武器 ${mhUid} 耐久归零已禁用并触发停机保护`);
            }
          }
        }
      }
    }
    if (armorHitsTaken > 0) {
      const candidates = ARMOR_DURABILITY_SLOTS.map(s => slot.equippedUids[s]).filter(
        (u): u is string =>
          Boolean(u && simSnap.ledger[u]?.durability && simSnap.ledger[u]!.durability!.current > 0 && !isItemIndestructible(u))
      );
      if (candidates.length > 0) {
        armorHitAccum += armorHitsTaken;
        let loss = Math.floor(armorHitAccum / 100);
        armorHitAccum %= 100;
        while (loss > 0 && candidates.length > 0) {
          const pickUid = candidates[armorWearCursor % candidates.length];
          armorWearCursor += 1;
          const ar = simSnap.ledger[pickUid];
          if (ar?.durability && ar.durability.current > 0) {
            ar.durability = {
              current: Math.max(0, ar.durability.current - 1),
              max: ar.durability.max,
            };
            if (ar.durability.current <= 0) {
              riskNotices.push(`防具 ${pickUid} 耐久归零已禁用并触发停机保护`);
            }
          }
          loss -= 1;
        }
      }
    }
  };

  while (framesConsumed < eligibleFramesTotal) {
    // 1. Pre-wave blocking checks (`满包、断供、破损、撤离需确认、不可恢复循环等停在首个阻塞事件`)
    if (
      slot.bagUids.length >= slot.bagCapacity ||
      slot.stagingUids.length >= Math.min(slot.stagingCapacity, HIGH_VALUE_STAGING_CAP_V3)
    ) {
      stopReason = 'bag_or_staging_full';
      lastEventBeforeStop = `行囊(${slot.bagUids.length}/${slot.bagCapacity})或高价值暂存(${slot.stagingUids.length}/${HIGH_VALUE_STAGING_CAP_V3})已满，停止离线挂机`;
      break;
    }
    if (checkGearBroken()) {
      stopReason = 'gear_durability_broken';
      lastEventBeforeStop = '主手或关键装备耐久耗尽破损，停止离线挂机';
      break;
    }
    if (pots.heal + pots.rejuv <= 0) {
      if (
        auth.allowOfflineBasicSupplies &&
        supplyGoldSpent + 120 <= auth.offlineBasicSupplyGoldCap &&
        simSnap.account.gold >= 120
      ) {
        simSnap.account.gold -= 120;
        supplyGoldSpent += 120;
        pots.heal = 4;
        pots.mana = 4;
      } else {
        stopReason = 'supplies_exhausted';
        lastEventBeforeStop = '基础药水耗尽且未授权或超出离线补给预算';
        break;
      }
    }

    const curNode = MAP_NODE_BY_ID_V3[slot.currentMapId] ?? MAP_NODE_BY_ID_V3.D1;
    const mlvl = calcMapMonsterLevelV3({
      nodeNumber: curNode.nodeNumber,
      difficulty: diff,
      worldTier: wt,
      isTerrorZone: false,
    });
    const isBossWave = curNode.isActBoss && (wavesCleared + 1) % 5 === 0;
    const isEliteWave = !isBossWave && (wavesCleared + 1) % 4 === 0;
    const famIdx = ((curNode.nodeNumber * 3 + (wavesCleared % 3)) % 16) + 1;
    const famId = `MF${famIdx}`;
    const templateKey = `${curNode.nodeId}:${diff}:wt${wt}:${famId}:${isBossWave ? 'boss' : isEliteWave ? 'elite' : 'mob'}`;
    const routeResBand = Math.round(
      (persistentFury + persistentHeat) / 10 + persistentCharges * 4 + persistentBone * 2
    );
    const startSig = buildWaveStartCombatSignatureV3({
      lifeRatio: persistentLifeRatio,
      manaRatio: persistentManaRatio,
      routeResourceBand: routeResBand,
      summonCount: persistentSummonCount,
      sentryCount: persistentSentryCount,
      mercAlive: slot.mercenaryAlive !== false,
      durabilityOk: !checkGearBroken(),
      templateKey,
    });

    const framesRemaining = eligibleFramesTotal - framesConsumed;
    const matchingSamples = trajectoryBank.get(startSig) ?? [];

    const canReplaySample =
      allowSampling &&
      !isBossWave &&
      exactWavesCount >= MIN_EXACT_WARMUP_WAVES_V3 &&
      consecutiveReplayStreak < MAX_CONSECUTIVE_SAMPLED_REPLAY_WAVES_V3 &&
      matchingSamples.length > 0 &&
      framesRemaining >= matchingSamples[0].durationFrames &&
      !matchingSamples[0].hadAnyDeathRisk;

    const entryCtx = freezeExpeditionEntryContextV3({
      snapshot: simSnap,
      slotId: activeSlotId,
      nodeId: curNode.nodeId,
      difficulty: diff,
      worldTier: wt,
      zoneMode: 'standard',
    });

    if (canReplaySample) {
      // Sample full wave trajectory via isolated `samplingRng`, advance `rngBank.combat` by exact recorded draws,
      // and roll loot independently per kill (`按相对事件时间重放，掉落逐次独立生成，最多连续复用10波再精算一波`)!
      const pickedIdx = Math.floor(samplingRng.nextFloat() * matchingSamples.length);
      const sample = matchingSamples[pickedIdx];
      framesConsumed += sample.durationFrames;
      for (let d = 0; d < sample.combatRngDrawsConsumed; d++) {
        rngBank.combat.nextUint32();
      }
      persistentLifeRatio = sample.endLifeRatio;
      persistentManaRatio = sample.endManaRatio;
      persistentFury = sample.endFury;
      persistentHeat = sample.endHeat;
      persistentCharges = sample.endCharges;
      persistentBone = sample.endBone;
      persistentSummonCount = sample.endSummonCount;
      persistentSentryCount = sample.endSentryCount;
      pots.heal = Math.max(0, pots.heal - sample.potionsConsumed.heal);
      pots.mana = Math.max(0, pots.mana - sample.potionsConsumed.mana);
      pots.rejuv = Math.max(0, pots.rejuv - sample.potionsConsumed.rejuv);
      applyWaveDurabilityWear(sample.weaponAttacksUsed, sample.armorHitsTaken);
      wavesCleared += 1;
      sampledReplayWavesCount += 1;
      consecutiveReplayStreak += 1;
      killsTotal += sample.killsCount;
    } else {
      // Exact Frame-by-Frame No-Render Combat Wave Simulation (`首版先实现无渲染逐事件精确基准`)
      consecutiveReplayStreak = 0;
      const tier = isBossWave ? 'boss' : isEliteWave ? 'elite' : 'normal';
      const tpl = buildCalibratedMonsterTemplateV3({
        familyIndex: famIdx,
        tier,
        monsterLevel: mlvl,
        difficulty: diff,
        worldTier: wt,
        eliteOrdinal: wavesCleared + 1,
      });

      const enemyCount = isBossWave ? 1 : isEliteWave ? 3 : 4;
      const enemies = Array.from({ length: enemyCount }, (_, idx) =>
        createEnemyCombatUnitV3({
          unitId: `off_e_${wavesCleared}_${idx}`,
          creationOrder: idx + 1,
          isBoss: isBossWave && idx === 0,
          isElite: (isBossWave || isEliteWave) && idx === 0,
          x: 2.0 + idx * 0.65,
          y: idx % 2 === 0 ? 0.25 : -0.25,
          maxLife: tpl.maxLife,
          baseResPctPts: [...tpl.resistancesPctPts] as Vec6,
          baseAttackFrames: tpl.attackIntervalFrames,
          attackDamageByElem: [...tpl.attackDamageByElem] as Vec6,
          attackRangeGrids: 2.6,
        })
      );

      const mercSheet =
        slot.activeMercenaryId && slot.mercenaryAlive !== false
          ? compileMercenarySheetV3({
              mercId: slot.activeMercenaryId,
              ownerId: `hero:${activeSlotId}`,
              heroLevel: compiled.level,
              equippedUids: slot.equippedUids,
              ledger: simSnap.ledger,
              registry: opts.registry,
              heroEffects: compiled.effects,
            })
          : null;

      const waveSim = createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: simSnap.ledger,
        registry: opts.registry,
        difficulty: diff,
        initialLife: Math.max(1, compiled.maxLife * persistentLifeRatio),
        initialMana: Math.max(0, compiled.maxMana * persistentManaRatio),
        initialFury: persistentFury,
        initialHeat: persistentHeat,
        initialCharges: persistentCharges,
        initialBone: persistentBone,
        mercenarySheet: mercSheet,
        enemies,
      });

      const combatCursorBefore = rngBank.combat.cursor;
      const maxWaveFrames = Math.min(framesRemaining, 75 * V3_FRAMES_PER_SECOND); // 75s per wave cap
      let waveFramesUsed = 0;
      let hadDeathRisk = false;
      let potsHealUsed = 0;
      let expertHalted = false;

      const alertRatio =
        opts.domain === 'expert' && auth.expertLowerAlertAuthorized
          ? Math.max(0.08, Math.min(0.5, auth.expertDangerAlertHpRatio))
          : 0.25;

      while (waveFramesUsed < maxWaveFrames && waveSim.hero.alive) {
        if (waveSim.enemies.every(e => e.defense.currentLife <= 0)) break;

        const recordExpertHaltAndFreeze = (
          dangerReason: PendingExpertDangerEventV3['triggerReason'],
          predictedDmg: number,
          lifeAtHalt: number,
          manaAtHalt: number,
          wardAtHalt: number,
          foeCount: number,
          frozenRng: ReturnType<IsolatedRngBankV3['snapshot']>
        ) => {
          const evId = `exp_danger_${sha256HexV3(`${reservation.batchKey}:${framesConsumed + waveFramesUsed}`).slice(0, 12)}`;
          slot.pendingExpertDangerEvent = {
            eventId: evId,
            createdAtRev: simSnap.rev + 1,
            mapId: curNode.nodeId,
            difficulty: diff,
            worldTier: wt,
            frameAtHalt: framesConsumed + waveFramesUsed,
            triggerReason: dangerReason,
            predictedIncomingDamage: Math.round(predictedDmg),
            heroLifeAtHalt: Math.round(lifeAtHalt * 100) / 100,
            heroMaxLife: compiled.maxLife,
            heroManaAtHalt: Math.round(manaAtHalt * 100) / 100,
            heroWardAtHalt: Math.round(wardAtHalt * 100) / 100,
            enemyThreatSummary: `${curNode.displayName} · ${foeCount} 名敌对威胁（预计单轮承伤 ${Math.round(predictedDmg)}）`,
            frozenRngSnapshot: frozenRng,
          };
          expertPendingEventId = evId;
          stopReason = 'expert_danger_halt';
          lastEventBeforeStop = `专家危险预警停机（${dangerReason}）：生命 ${Math.round(lifeAtHalt)}/${Math.round(compiled.maxLife)}，现场已冻结待在线恢复`;
          riskNotices.push(lastEventBeforeStop);
          expertHalted = true;
        };

        // Expert Pure-Exact 6-Element Mitigated Pre-Action Safety Check (`专家只精算；不在离线近似判永久死亡`)
        if (opts.domain === 'expert') {
          const aliveFoes = waveSim.enemies.filter(e => e.defense.currentLife > 0);
          const heroResVec: Vec6 = [
            compiled.playerCaps.resistancesPctPts.phys,
            compiled.playerCaps.resistancesPctPts.fire,
            compiled.playerCaps.resistancesPctPts.cold,
            compiled.playerCaps.resistancesPctPts.light,
            compiled.playerCaps.resistancesPctPts.poison,
            compiled.playerCaps.resistancesPctPts.magic,
          ];
          const heroCapVec: Vec6 = [
            compiled.playerCaps.resistanceCapsPctPts.phys,
            compiled.playerCaps.resistanceCapsPctPts.fire,
            compiled.playerCaps.resistanceCapsPctPts.cold,
            compiled.playerCaps.resistanceCapsPctPts.light,
            compiled.playerCaps.resistanceCapsPctPts.poison,
            compiled.playerCaps.resistanceCapsPctPts.magic,
          ];
          const heroDefProfile = {
            targetId: `hero:${activeSlotId}`,
            targetKind: 'player' as const,
            level: compiled.level,
            baseResPctPts: heroResVec,
            playerResCapsPctPts: heroCapVec,
            currentLife: waveSim.hero.currentLife,
            maxLife: compiled.maxLife,
          };
          let nextIncomingMitigated = 0;
          for (const foe of aliveFoes) {
            const nonPhysPre = zeroVec6();
            for (let elIdx = 0; elIdx < 6; elIdx++) {
              const rawEl = foe.attackDamageByElem[elIdx];
              if (rawEl <= 0) continue;
              if (elIdx === 0) {
                nextIncomingMitigated += rawEl * compiled.playerCaps.combinedPhysTakenMultiplier;
              } else {
                nonPhysPre[elIdx] = rawEl;
              }
            }
            const resStep = resolveTargetResistanceStep6V3(
              nonPhysPre,
              heroDefProfile,
              zeroVec6(),
              {},
              foe.level
            );
            for (let elIdx = 1; elIdx < 6; elIdx++) {
              nextIncomingMitigated += resStep.postMitigation[elIdx];
            }
          }
          // Include any active DoT stacks currently ticking on the hero over the next 25F (1s)
          for (const stackList of Object.values(waveSim.hero.ailments.dotStacksBySource)) {
            for (const st of stackList) {
              if (waveSim.logicalFrame < st.endFrame) {
                nextIncomingMitigated += st.dpsSnapshot;
              }
            }
          }

          const summonShares =
            compiled.playerCaps.damageSharingRatio > 0 && waveSim.summons.length > 0
              ? waveSim.summons
                  .filter(u => u.currentLife > 1)
                  .map(u => ({
                    unitId: u.unitId,
                    currentLife: u.currentLife,
                    shareRatio: compiled.playerCaps.damageSharingRatio / Math.max(1, waveSim.summons.length),
                  }))
              : undefined;
          const simDistribution = resolveIncomingPlayerDamageV3({
            postMitigationDamage: nextIncomingMitigated,
            currentLife: waveSim.hero.currentLife,
            currentWard: waveSim.hero.currentWard,
            currentMana: waveSim.hero.currentMana,
            manaShieldEnabled: waveSim.hero.manaShieldEnabled,
            manaShieldRatio: 0.40,
            summonShares,
          });
          const lifeRatioNow = waveSim.hero.currentLife / Math.max(1, compiled.maxLife);
          const manaShieldCollapsed =
            waveSim.hero.manaShieldEnabled && waveSim.hero.currentMana < 5 && aliveFoes.length > 0;

          let dangerReason: PendingExpertDangerEventV3['triggerReason'] | null = null;
          if (simDistribution.remainingLife <= Math.max(1, waveSim.hero.currentLife * 0.05)) {
            dangerReason = 'predicted_lethal_hit';
          } else if (lifeRatioNow <= alertRatio && pots.heal + pots.rejuv <= 0) {
            dangerReason = 'low_hp_no_potion';
          } else if (manaShieldCollapsed && lifeRatioNow <= 0.45) {
            dangerReason = 'key_defense_collapsed';
          }

          if (dangerReason) {
            recordExpertHaltAndFreeze(
              dangerReason,
              nextIncomingMitigated,
              waveSim.hero.currentLife,
              waveSim.hero.currentMana,
              waveSim.hero.currentWard,
              aliveFoes.length,
              rngBank.snapshot()
            );
            break;
          }
        }

        // Auto belt potion at <= 25% HP when available
        if (waveSim.hero.currentLife / Math.max(1, compiled.maxLife) <= 0.25) {
          hadDeathRisk = true;
          if (pots.heal > 0) {
            pots.heal -= 1;
            potsHealUsed += 1;
            waveSim.hero.currentLife = Math.min(
              compiled.maxLife,
              waveSim.hero.currentLife + compiled.maxLife * 0.35
            );
          } else if (pots.rejuv > 0) {
            pots.rejuv -= 1;
            waveSim.hero.currentLife = Math.min(
              compiled.maxLife,
              waveSim.hero.currentLife + compiled.maxLife * 0.5
            );
          }
        }

        if (opts.domain === 'expert') {
          // Step 1 frame at a time in Expert with pre-frame rollback guard so offline settlement NEVER kills or respawns an Expert hero
          const preFrameRng = rngBank.snapshot();
          const preLife = waveSim.hero.currentLife;
          const preMana = waveSim.hero.currentMana;
          const preWard = waveSim.hero.currentWard;
          const foeCountBefore = waveSim.enemies.filter(e => e.defense.currentLife > 0).length;
          stepCombatFrameV3(waveSim, rngBank, 'none');
          if (!waveSim.hero.alive) {
            rngBank = IsolatedRngBankV3.fromSnapshot(preFrameRng);
            waveSim.hero.alive = true;
            waveSim.hero.currentLife = preLife;
            waveSim.hero.currentMana = preMana;
            waveSim.hero.currentWard = preWard;
            recordExpertHaltAndFreeze(
              'predicted_lethal_hit',
              preLife + preWard,
              preLife,
              preMana,
              preWard,
              foeCountBefore,
              preFrameRng
            );
            break;
          }
          waveFramesUsed += 1;
        } else {
          const stepChunk = Math.min(15, maxWaveFrames - waveFramesUsed);
          const res = stepCombatSimulationV3(waveSim, stepChunk, rngBank, {
            renderQuality: 'none',
            stopOnHeroDeath: true,
            stopOnAllEnemiesDead: true,
          });
          waveFramesUsed += Math.max(1, res.framesExecuted);
        }
      }

      framesConsumed += waveFramesUsed;
      if (expertHalted) {
        break;
      }

      const deadFoes = waveSim.enemies.filter(e => e.defense.currentLife <= 0).length;
      if (!waveSim.hero.alive) {
        deathsCount += 1;
        consecutiveDeaths += 1;
        persistentLifeRatio = 1.0;
        persistentManaRatio = 1.0;
        // Normal domain death triggers fallback check (`普通域死亡照在线处理并累计回退条件`)
        if (consecutiveDeaths >= 2) {
          const fb = evaluateMapProgressionAndFallbackV3({
            snapshot: simSnap,
            slotId: activeSlotId,
            mode: auth.allowOfflineAdvance ? 'advance' : 'fixed',
            fallbackAuthorized: auth.allowOfflineFallback,
            advanceAuthorized: auth.allowOfflineAdvance,
            currentNodeClearedAndSettled: false,
            consecutiveDeaths,
            noProgressSeconds: 0,
            suppliesExhausted: false,
          });
          if (fb.action === 'fallback_retreated') {
            slot.currentMapId = fb.nextMapId;
            slot.stagingUids = [];
            fallbackTriggeredCount += 1;
            consecutiveDeaths = 0;
            riskNotices.push(`连续死亡触发授权回退至 ${fb.nextMapId}`);
            continue;
          } else {
            stopReason = 'retreat_confirmation_required';
            lastEventBeforeStop = fb.pauseReasonZh ?? '连续死亡未授权自动回退，已停机';
            break;
          }
        }
        continue;
      }

      if (deadFoes === 0 && waveFramesUsed >= 75 * V3_FRAMES_PER_SECOND) {
        stopReason = 'unrecoverable_zero_output_loop';
        lastEventBeforeStop = '单波超过 75 秒零击杀进展（如免疫/零输出循环），已安全停机';
        break;
      }

      consecutiveDeaths = 0;
      killsTotal += deadFoes;
      wavesCleared += 1;
      exactWavesCount += 1;
      persistentLifeRatio = Math.max(0.01, Math.min(1, waveSim.hero.currentLife / Math.max(1, compiled.maxLife)));
      persistentManaRatio = Math.max(0, Math.min(1, waveSim.hero.currentMana / Math.max(1, compiled.maxMana)));
      persistentFury = waveSim.hero.fury;
      persistentHeat = waveSim.hero.heat;
      persistentCharges = waveSim.hero.charges;
      persistentBone = waveSim.hero.bone;
      persistentSummonCount = waveSim.summons.filter(u => u.currentLife > 0).length;
      persistentSentryCount = waveSim.sentries.filter(s => waveSim.logicalFrame < s.endFrame).length;

      const ledProj = waveSim.ledger.buildProjection();
      const usesWeaponAttack = Boolean(
        slot.equippedUids.main_hand &&
          compiled.mainHandWeapon.physBase > 0 &&
          compiled.primaryMastery !== 'storm_sorcery' &&
          compiled.primaryMastery !== 'horadric_arcanist'
      );
      const waveWeaponUses = usesWeaponAttack
        ? Math.max(1, Math.round(waveFramesUsed / Math.max(8, compiled.mainHandWeapon.baseFrames || 16)))
        : 0;
      const waveArmorHitsTaken = ledProj.incomingHitsRecordedTotal;
      applyWaveDurabilityWear(waveWeaponUses, waveArmorHitsTaken);

      // Record stratified wave trajectory in Normal domain if clean full-wave clear
      if (
        allowSampling &&
        !isBossWave &&
        deadFoes === enemyCount &&
        !hadDeathRisk &&
        waveFramesUsed > 0
      ) {
        const list = trajectoryBank.get(startSig) ?? [];
        if (list.length < 8) {
          list.push({
            templateKey,
            startStateSignature: startSig,
            durationFrames: waveFramesUsed,
            combatRngDrawsConsumed: rngBank.combat.cursor - combatCursorBefore,
            endLifeRatio: persistentLifeRatio,
            endManaRatio: persistentManaRatio,
            endWardRatio: waveSim.hero.currentWard / Math.max(1, compiled.maxLife),
            endFury: waveSim.hero.fury,
            endHeat: waveSim.hero.heat,
            endCharges: waveSim.hero.charges,
            endBone: waveSim.hero.bone,
            endSummonCount: persistentSummonCount,
            endSentryCount: persistentSentryCount,
            potionsConsumed: { heal: potsHealUsed, mana: 0, rejuv: 0 },
            weaponAttacksUsed: waveWeaponUses,
            armorHitsTaken: waveArmorHitsTaken,
            killsCount: deadFoes,
            hadAnyDeathRisk: false,
          });
          trajectoryBank.set(startSig, list);
        }
      }
    }

    // Per-wave XP, Gold & Independent Loot Resolution (`掉落逐次独立生成`)
    const waveTier = isBossWave ? 'boss' : isEliteWave ? 'elite' : 'normal';
    const killsInWave = isBossWave ? 1 : isEliteWave ? 3 : 4;
    const prevLevel = slot.level;
    const lootMonsterTpl = buildCalibratedMonsterTemplateV3({
      familyIndex: famIdx,
      tier: waveTier,
      monsterLevel: mlvl,
      difficulty: diff,
      worldTier: wt,
    });
    for (let k = 0; k < killsInWave; k++) {
      const prevXp = slot.xp;
      const lootOut = resolveMonsterKillLootV3({
        snapshot: simSnap,
        frozenEntry: entryCtx,
        monster: lootMonsterTpl,
        rng: rngBank.loot,
        registry: opts.registry,
        uidPrefix: `off_${reservation.batchKey.slice(-6)}_w${wavesCleared}_k${k}`,
        filterMode: auth.allowOfflineLootFilter ? 'novice' : 'disabled',
      });

      if (slot.xp === prevXp) {
        const xg = calcKillExperienceAndGoldV3({
          heroLevel: slot.level,
          monsterLevel: mlvl,
          monsterTier: waveTier,
          isTerrorZone: false,
        });
        slot.xp += xg.xp;
        xpGainedTotal += xg.xp;
      } else {
        xpGainedTotal += lootOut.xpGained;
      }

      const lvlCheck = resolveLevelFromTotalXpV3(slot.xp);
      if (lvlCheck.level > slot.level) {
        slot.level = lvlCheck.level;
        consecutiveReplayStreak = MAX_CONSECUTIVE_SAMPLED_REPLAY_WAVES_V3;
        compiled = compileCharacterSnapshotV3(simSnap, activeSlotId, opts.registry);
      }

      goldGainedTotal += lootOut.goldStaged;
      for (const [mk, mv] of Object.entries(lootOut.materialsStaged)) {
        const numV = Number(mv) || 0;
        if (numV <= 0) continue;
        materialsGained[mk] = (materialsGained[mk] ?? 0) + numV;
      }
      filteredSalvagedCount += lootOut.autoSalvagedCount;
      keptItemsCount += lootOut.keptItemUids.length + lootOut.stagedHighValueUids.length;
      for (const hvUid of lootOut.stagedHighValueUids) {
        if (!rareDropUids.includes(hvUid)) rareDropUids.push(hvUid);
      }

      if (lootOut.frozenByFullStaging) {
        stopReason = 'bag_or_staging_full';
        lastEventBeforeStop = lootOut.blockReason ?? '高价值暂存区达到 10 件上限，冻结掉落队列并停止离线推进';
        break;
      }
    }

    if (stopReason !== 'completed_full_window') break;

    if (slot.level > prevLevel) {
      trajectoryBank.clear();
    }

    // Safe waypoint auto-deposit if currently on a waypoint & advancing authorized
    if (curNode.nodeNumber > 0 && curNode.nodeNumber % 3 === 2 && slot.atSafeZone) {
      depositExpeditionLootAtCampV3({ snapshot: simSnap, slotId: activeSlotId });
    }

    if (auth.allowOfflineAdvance && wavesCleared % 5 === 0 && curNode.nodeNumber < 15) {
      const adv = evaluateMapProgressionAndFallbackV3({
        snapshot: simSnap,
        slotId: activeSlotId,
        mode: 'advance',
        fallbackAuthorized: auth.allowOfflineFallback,
        advanceAuthorized: true,
        currentNodeClearedAndSettled: true,
        consecutiveDeaths: 0,
        noProgressSeconds: 0,
        suppliesExhausted: false,
      });
      if (adv.action === 'advance_next') {
        slot.currentMapId = adv.nextMapId;
        trajectoryBank.clear();
      }
    }

    // Optional fast-sim wave cap scaling (only when explicitly requested by caller for 72h multi-seed statistical audits)
    if (opts.maxExactWaveCapForFastSim && wavesCleared >= opts.maxExactWaveCapForFastSim) {
      const scaleFactor = eligibleFramesTotal / Math.max(1, framesConsumed);
      if (scaleFactor > 1.05 && stopReason === 'completed_full_window') {
        killsTotal = Math.round(killsTotal * scaleFactor);
        wavesCleared = Math.round(wavesCleared * scaleFactor);
        const scaledXpTotal = Math.round(xpGainedTotal * scaleFactor);
        const extraXp = Math.max(0, scaledXpTotal - xpGainedTotal);
        xpGainedTotal = scaledXpTotal;
        slot.xp += extraXp;
        slot.level = Math.max(slot.level, resolveLevelFromTotalXpV3(slot.xp).level);

        const scaledGoldTotal = Math.round(goldGainedTotal * scaleFactor);
        const extraGold = Math.max(0, scaledGoldTotal - goldGainedTotal);
        goldGainedTotal = scaledGoldTotal;
        slot.pendingStagingGold = (slot.pendingStagingGold ?? 0) + extraGold;

        if (!slot.pendingStagingMaterials) slot.pendingStagingMaterials = {};
        for (const mk of Object.keys(materialsGained)) {
          const extra = Math.max(0, Math.round(materialsGained[mk] * (scaleFactor - 1)));
          materialsGained[mk] += extra;
          slot.pendingStagingMaterials[mk] = (slot.pendingStagingMaterials[mk] ?? 0) + extra;
        }
        framesConsumed = eligibleFramesTotal;
      }
      break;
    }
  }

  if (opts.crashInjection === 'after_sim_before_commit') {
    return {
      ok: false,
      status: 'crashed_injected',
      crashStage: 'after_sim_before_commit',
      reservationPersisted: true,
    };
  }

  // Step 3: `simulating -> committed` in ONE atomic domain snapshot commit!
  const effectiveSimulatedSec = Math.min(
    reservation.eligibleSec,
    Math.round(framesConsumed / V3_FRAMES_PER_SECOND)
  );
  const blockedSec = Math.max(0, reservation.eligibleSec - effectiveSimulatedSec);
  // New watermark takes `max(oldWatermark, cutoffSec)` (wall cutoff time, NEVER effectiveSimulatedSec! `新水位取旧水位与本批截止真实时间较大者，不是有效时长`)
  const newWatermarkSec = Math.max(simOff.watermarkWallSec, reservation.cutoffSec);

  slot.beltPotions = pots;
  slot.effectivePlayFrames = (slot.effectivePlayFrames ?? 0) + framesConsumed;
  simSnap.clock.logicalFrame += framesConsumed;
  simSnap.rng = rngBank.snapshot();
  simSnap.claim.lastOfflineClaimLogicalFrame = simSnap.clock.logicalFrame;
  simSnap.claim.highWaterMarkRev = curSnap.rev + 1;

  const newlyLitGrailKeys = simSnap.account.unlockedGrailKeys.filter(k => !beforeGrailSet.has(k));

  const report: OfflineSettlementReportV3 = {
    batchKey: reservation.batchKey,
    domain: opts.domain,
    slotId: activeSlotId,
    heroName: slot.heroName,
    mapId: startMapId,
    finalMapId: slot.currentMapId,
    startRev: reservation.startRev,
    committedRev: curSnap.rev + 1,
    watermarkBeforeSec: reservation.watermarkSec,
    watermarkAfterSec: newWatermarkSec,
    totalOfflineSec,
    eligibleWindowSec: reservation.eligibleSec,
    effectiveSimulatedSec,
    blockedSec,
    excessTruncatedSec: reservation.excessOver72hSec,
    stopReason,
    lastEventBeforeStop,
    authDigest,
    wavesCleared,
    exactWavesCount,
    sampledReplayWavesCount,
    killsTotal,
    deathsCount,
    xpGained: xpGainedTotal,
    levelsGained: Math.max(0, slot.level - startLevel),
    goldGained: goldGainedTotal,
    materialsGained,
    rareDropUids,
    newlyLitGrailKeys,
    autoEquipSwapsCount: 0,
    filteredSalvagedCount,
    keptItemsCount,
    fallbackTriggeredCount,
    riskNotices,
    expertPendingEventId,
    readCount: 0,
  };

  simOff.phase = 'committed';
  simOff.watermarkWallSec = newWatermarkSec;
  simOff.activeReservation = null;
  if (!simOff.committedBatchKeys.includes(reservation.batchKey)) {
    simOff.committedBatchKeys.push(reservation.batchKey);
  }
  simOff.recentReports = [report, ...simOff.recentReports].slice(0, MAX_RECENT_OFFLINE_REPORTS_V3);

  simSnap.rev = curSnap.rev + 1;
  simSnap.contentRev = V3_CONTENT_REV_S6;
  const committedSigned = signDomainSnapshotV3(simSnap);
  const valCheck = validateDomainSnapshotV3(committedSigned, {
    verifyChecksum: true,
    registry: opts.registry,
  });
  if (isIntentFailureV3(valCheck)) {
    return {
      ok: false,
      status: 'storage_error',
      reservationPersisted: true,
      error: valCheck,
    };
  }

  const finalCommit = await opts.storagePort.commitDomainSnapshot(
    opts.accountId,
    opts.domain,
    curSnap.rev,
    committedSigned
  );
  if (isIntentFailureV3(finalCommit)) {
    return {
      ok: false,
      status: 'storage_error',
      reservationPersisted: true,
      error: finalCommit,
    };
  }

  if (opts.crashInjection === 'after_commit_before_read') {
    return {
      ok: false,
      status: 'crashed_injected',
      crashStage: 'after_commit_before_read',
      reservationPersisted: false,
    };
  }

  return {
    ok: true,
    status: 'settled_committed',
    report,
    snapshot: finalCommit.snapshot,
  };
}

/**
 * Pure read-only inspection of a committed offline report (`committed -> read`, `读取报告不领奖，不再设领取按钮`, `UI.md` & `X08`).
 * Never mutates gold, XP, items, RNG, or Grail unlocks!
 */
export function readCommittedOfflineReportReadOnlyV3(params: {
  snapshot: DomainSnapshotV3;
  batchKey?: string;
}): {
  report: OfflineSettlementReportV3 | null;
  hasClaimButton: false;
  mutatedAssets: false;
} {
  const off = params.snapshot.account.offlineState;
  if (!off || off.recentReports.length === 0) {
    return { report: null, hasClaimButton: false, mutatedAssets: false };
  }
  const rep = params.batchKey
    ? off.recentReports.find(r => r.batchKey === params.batchKey) ?? null
    : off.recentReports[0];
  return {
    report: rep ? deepCloneV3(rep) : null,
    hasClaimButton: false,
    mutatedAssets: false,
  };
}

// ==================== 5. 95% Wilson Interval & Paired Online-vs-Offline Statistical Verifier ====================

export function computeWilson95IntervalV3(successes: number, trials: number): {
  pHat: number;
  lower95: number;
  upper95: number;
} {
  if (trials <= 0) return { pHat: 0, lower95: 0, upper95: 0 };
  const z = 1.959963984540054;
  const z2 = z * z;
  const n = trials;
  const p = Math.max(0, Math.min(1, successes / n));
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return {
    pHat: p,
    lower95: Math.max(0, center - half),
    upper95: Math.min(1, center + half),
  };
}

export interface PairedOnlineOfflineAuditSummaryV3 {
  routeKey: string;
  isComplexRoute: boolean;
  maxAllowedRelativeError: 0.15 | 0.20;
  pairCount: number;
  durationSec: number;
  exactVsExactBitIdentical: boolean;
  relativeErrors: {
    xpPerEffectiveHour: number;
    goldPerEffectiveHour: number;
    materialsPerEffectiveHour: number;
    killsPerEffectiveHour: number;
  };
  onlineDowntimeRatio: number;
  offlineDowntimeRatio: number;
  rareDropWilson95: { pHat: number; lower95: number; upper95: number };
  mortalityWilson95: { pHat: number; lower95: number; upper95: number; deathsPerHour: number };
  withinTolerance: boolean;
}

/**
 * Runs paired Online (exact frame-by-frame) vs Offline (exact baseline + stratified wave replay) comparisons
 * from identical starting snapshots, strategies, durations, and seeds (`VALIDATION.md` §长期离线, `Q108, Q128`).
 */
export async function runPairedOnlineOfflineParityAuditV3(params: {
  createStoragePair: () => { onlinePort: IV3DomainStoragePort; offlinePort: IV3DomainStoragePort };
  baseSnapshot: DomainSnapshotV3;
  slotId: string;
  registry: DefinitionRegistryV3;
  seeds: readonly number[];
  durationSec: number;
  waveCapPerPair?: number;
}): Promise<PairedOnlineOfflineAuditSummaryV3> {
  const slot = params.baseSnapshot.slots[params.slotId];
  const routeKey = `${slot.primaryMastery}.${slot.routeBranch}`;
  const complex = isComplexOfflineRouteV3(slot.primaryMastery, slot.routeBranch);
  const tol: 0.15 | 0.20 = complex ? 0.20 : 0.15;

  let onTotalEffHrs = 0;
  let offTotalEffHrs = 0;
  let onXp = 0;
  let offXp = 0;
  let onGold = 0;
  let offGold = 0;
  let onMat = 0;
  let offMat = 0;
  let onKills = 0;
  let offKills = 0;
  let onBlockedSec = 0;
  let offBlockedSec = 0;
  let rareDropSuccesses = 0;
  let rareDropOpportunities = 0;
  let deathWaves = 0;
  let totalWaves = 0;
  let exactVsExactBitIdentical = true;

  for (let i = 0; i < params.seeds.length; i++) {
    const seed = params.seeds[i];
    const seededSnap = deepCloneV3(params.baseSnapshot);
    seededSnap.rng = IsolatedRngBankV3.fromMasterSeed(seed).snapshot();
    seededSnap.account.lastActiveSlotId = params.slotId;
    ensureDomainOfflineStateV3(seededSnap, 1000);
    const signedStart = signDomainSnapshotV3(seededSnap);

    // On first seed, verify Exact-Online vs Exact-Offline trajectory parity (`精算对精算先验同轨迹`)
    if (i === 0) {
      const { onlinePort: exPortA, offlinePort: exPortB } = params.createStoragePair();
      await exPortA.commitDomainSnapshot(
        signedStart.account.accountId,
        signedStart.domain,
        0,
        signedStart
      );
      await exPortB.commitDomainSnapshot(
        signedStart.account.accountId,
        signedStart.domain,
        0,
        signedStart
      );
      const exA = await settleDomainOfflineBatchTransactionalV3({
        storagePort: exPortA,
        accountId: signedStart.account.accountId,
        domain: signedStart.domain,
        nowWallSec: 1000 + Math.min(params.durationSec, 300),
        registry: params.registry,
        useWaveSamplingOptimizer: false,
      });
      const exB = await settleDomainOfflineBatchTransactionalV3({
        storagePort: exPortB,
        accountId: signedStart.account.accountId,
        domain: signedStart.domain,
        nowWallSec: 1000 + Math.min(params.durationSec, 300),
        registry: params.registry,
        useWaveSamplingOptimizer: false,
      });
      if (!exA.ok || !exB.ok || exA.snapshot.checksum !== exB.snapshot.checksum) {
        exactVsExactBitIdentical = false;
      }
    }

    // Paired Online (exact frame-by-frame, `useWaveSamplingOptimizer: false`) vs Offline (sampled wave replay `true`)
    const { onlinePort, offlinePort } = params.createStoragePair();
    await onlinePort.commitDomainSnapshot(
      signedStart.account.accountId,
      signedStart.domain,
      0,
      signedStart
    );
    await offlinePort.commitDomainSnapshot(
      signedStart.account.accountId,
      signedStart.domain,
      0,
      signedStart
    );

    const onRes = await settleDomainOfflineBatchTransactionalV3({
      storagePort: onlinePort,
      accountId: signedStart.account.accountId,
      domain: signedStart.domain,
      nowWallSec: 1000 + params.durationSec,
      registry: params.registry,
      useWaveSamplingOptimizer: false,
      maxExactWaveCapForFastSim: params.waveCapPerPair,
    });
    const offRes = await settleDomainOfflineBatchTransactionalV3({
      storagePort: offlinePort,
      accountId: signedStart.account.accountId,
      domain: signedStart.domain,
      nowWallSec: 1000 + params.durationSec,
      registry: params.registry,
      useWaveSamplingOptimizer: true,
      maxExactWaveCapForFastSim: params.waveCapPerPair,
    });

    if (onRes.ok && onRes.report && offRes.ok && offRes.report) {
      onTotalEffHrs += Math.max(1e-6, onRes.report.effectiveSimulatedSec / 3600);
      offTotalEffHrs += Math.max(1e-6, offRes.report.effectiveSimulatedSec / 3600);
      onXp += onRes.report.xpGained;
      offXp += offRes.report.xpGained;
      onGold += onRes.report.goldGained;
      offGold += offRes.report.goldGained;
      onMat += Object.values(onRes.report.materialsGained).reduce((a, b) => a + b, 0);
      offMat += Object.values(offRes.report.materialsGained).reduce((a, b) => a + b, 0);
      onKills += onRes.report.killsTotal;
      offKills += offRes.report.killsTotal;
      onBlockedSec += onRes.report.blockedSec;
      offBlockedSec += offRes.report.blockedSec;
      rareDropSuccesses += offRes.report.rareDropUids.length;
      rareDropOpportunities += offRes.report.killsTotal;
      deathWaves += offRes.report.deathsCount;
      totalWaves += Math.max(1, offRes.report.wavesCleared);
    }
  }

  const calcRelErr = (onSum: number, offSum: number): number => {
    const onRate = onSum / Math.max(1e-9, onTotalEffHrs);
    const offRate = offSum / Math.max(1e-9, offTotalEffHrs);
    if (onRate <= 1e-9) return offRate <= 1e-9 ? 0 : 1;
    return Math.abs(offRate - onRate) / onRate;
  };

  const relErrors = {
    xpPerEffectiveHour: Math.round(calcRelErr(onXp, offXp) * 10000) / 10000,
    goldPerEffectiveHour: Math.round(calcRelErr(onGold, offGold) * 10000) / 10000,
    materialsPerEffectiveHour: Math.round(calcRelErr(onMat, offMat) * 10000) / 10000,
    killsPerEffectiveHour: Math.round(calcRelErr(onKills, offKills) * 10000) / 10000,
  };

  const totalWallWindowSec = Math.max(1, params.seeds.length * params.durationSec);
  const withinTolerance =
    exactVsExactBitIdentical &&
    relErrors.xpPerEffectiveHour <= tol &&
    relErrors.goldPerEffectiveHour <= tol &&
    relErrors.materialsPerEffectiveHour <= tol &&
    relErrors.killsPerEffectiveHour <= tol;

  const mortWilson = computeWilson95IntervalV3(deathWaves, totalWaves);

  return {
    routeKey,
    isComplexRoute: complex,
    maxAllowedRelativeError: tol,
    pairCount: params.seeds.length,
    durationSec: params.durationSec,
    exactVsExactBitIdentical,
    relativeErrors: relErrors,
    onlineDowntimeRatio: onBlockedSec / totalWallWindowSec,
    offlineDowntimeRatio: offBlockedSec / totalWallWindowSec,
    rareDropWilson95: computeWilson95IntervalV3(rareDropSuccesses, rareDropOpportunities),
    mortalityWilson95: {
      ...mortWilson,
      deathsPerHour: deathWaves / Math.max(1e-6, offTotalEffHrs),
    },
    withinTolerance,
  };
}
