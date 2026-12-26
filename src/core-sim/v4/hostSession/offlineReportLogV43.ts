/**
 * PerpetualDusk V4.3 / V4.7fix · Read-Only Offline Battle Report & Drop Evidence Tracker
 * Pure Zero-DOM helper keeping `v41OfflineClaimCoordinatorV4.ts` under the 24 KB hygiene ceiling.
 */

import type { ChronicleSaveEnvelopeV41 } from '../contracts/itemizationV41.js';
import { pushLog } from '../../ports.js';
import type { V41LiveSession } from '../itemization/sessionV41.js';
import type { OfflineSettlementReceiptV41 } from './v41OfflineClaimCoordinatorV4.js';
import { WAYPOINT_HUNT_ZONES_V42 } from './waypointCatalogDataV42.js';

export interface OfflineClaimDropsSummaryV47 {
  readonly count: number;
  readonly waves: number;
  readonly includesFinalWave: boolean;
}

const _v41ClaimDropsByKey = new Map<string, OfflineClaimDropsSummaryV47>();

function countSessionRareOrUniqueAssetsV47(sess: ReturnType<V41LiveSession['getSession']> | undefined): number {
  if (!sess) return 0;
  const countUniq = (items?: readonly { rarity: string }[]) =>
    (items ?? []).reduce((n, x) => n + (x.rarity === 'unique' ? 1 : 0), 0);
  return (sess.wallet.miasmaEssence ?? 0)
    + (sess.wallet.stygianSigil ?? 0)
    + (sess.wallet.relics?.length ?? 0)
    + sess.relicSatchel.equippedRelics.length
    + countUniq(sess.inventory)
    + countUniq(sess.stash);
}

function resolvePlanDropKeyV47(plan: ChronicleSaveEnvelopeV41['offlinePlan']): string | null {
  if (!plan) return null;
  if (plan.snapshotV42?.batchId) return `v42:${plan.snapshotV42.batchId}`;
  return `v41:${plan.firstClaimId}:${plan.seconds}:${plan.areaLevel}`;
}

export function readOfflineClaimDropsV47(
  plan: ChronicleSaveEnvelopeV41['offlinePlan'],
): OfflineClaimDropsSummaryV47 | null {
  if (!plan) return null;
  if (plan.claimDropsV47 && plan.claimDropsV47.waves > 0) {
    return plan.claimDropsV47;
  }
  const key = resolvePlanDropKeyV47(plan);
  return (key && _v41ClaimDropsByKey.get(key)) ?? null;
}

export interface OfflinePreClaimSnapshotV43 {
  readonly level: number;
  readonly xp: number;
  readonly gold: number;
  readonly bagCount: number;
  readonly stashCount: number;
  readonly rareOrUniqueTotal: number;
}

export function captureOfflinePreClaimSnapshotV43(
  cr: any,
  v41: V41LiveSession | null,
): OfflinePreClaimSnapshotV43 {
  const sl = cr?.getActiveSlot?.();
  const sess = v41?.getSession();
  return {
    level: Math.max(1, Number(sl?.level ?? sess?.build.level ?? 1)),
    xp: Math.max(0, Number(sl?.xp ?? 0)),
    gold: Math.max(0, Number(sess?.wallet.gold ?? 0)),
    bagCount: sess?.inventory.length ?? 0,
    stashCount: (sess?.stash ?? []).length,
    rareOrUniqueTotal: countSessionRareOrUniqueAssetsV47(sess),
  };
}

function formatOfflineDurationZhV43(sec: number): string {
  const clean = Math.max(0, Math.floor(sec));
  if (clean >= 3600) {
    const h = Math.floor(clean / 3600);
    const m = Math.floor((clean % 3600) / 60);
    return m > 0 ? `${h}小时${m}分` : `${h}小时`;
  }
  if (clean >= 60) {
    const m = Math.floor(clean / 60);
    const s = clean % 60;
    return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
  }
  return `${clean}秒`;
}

export function emitOfflineBattleReportLogV43(params: {
  readonly cr: any;
  readonly v41: V41LiveSession | null;
  readonly before: OfflinePreClaimSnapshotV43;
  readonly receipt: OfflineSettlementReceiptV41;
  readonly remainingSec: number;
  readonly settledWavesHint?: number;
  readonly xpGainedHint?: number;
}): void {
  const { cr, v41, before, receipt, remainingSec } = params;
  const sl = cr?.getActiveSlot?.();
  const sess = v41?.getSession();
  const plan = sess?.offlinePlan;
  const snap = plan?.snapshotV42;

  const waves = params.settledWavesHint ?? (snap ? receipt.settledBatches : Math.max(1, Math.round(receipt.settledSec / 6.5)));
  if (plan && !plan.claimDropsV47 && receipt.settledBatches > 0 && waves > 0) {
    const key = resolvePlanDropKeyV47(plan);
    if (key) {
      const rareGain = Math.max(0, countSessionRareOrUniqueAssetsV47(sess) - before.rareOrUniqueTotal);
      const prev = _v41ClaimDropsByKey.get(key) ?? { count: 0, waves: 0, includesFinalWave: false };
      if (_v41ClaimDropsByKey.size > 64) _v41ClaimDropsByKey.clear();
      _v41ClaimDropsByKey.set(key, {
        count: prev.count + rareGain,
        waves: prev.waves + waves,
        includesFinalWave: prev.includesFinalWave || Boolean(plan.done >= plan.batches || plan.pace?.boss),
      });
    }
  }

  const afterLvl = Math.max(1, Number(sl?.level ?? sess?.build.level ?? before.level));
  const afterGold = Math.max(0, Number(sess?.wallet.gold ?? before.gold));
  const afterItems = (sess?.inventory.length ?? before.bagCount) + ((sess?.stash ?? []).length ?? before.stashCount);
  const itemsDelta = Math.max(0, afterItems - (before.bagCount + before.stashCount));
  const goldDelta = Math.max(0, afterGold - before.gold);
  const xpTotal = params.xpGainedHint ?? (snap ? snap.xpGained : Math.max(0, Number(sl?.xp ?? 0) - before.xp));
  const rawWpId = snap?.templates[0]?.waypointId;
  const wpNameZh = rawWpId ? (WAYPOINT_HUNT_ZONES_V42.find((z) => z.id === rawWpId)?.name ?? rawWpId) : '';
  const srcName = wpNameZh ? `路点【${wpNameZh}】` : '主线远征';

  if (receipt.stopReason === 'stash_full') {
    pushLog(
      `📦 【只读离线战报】${srcName}已结算 ${waves} 波（${formatOfflineDurationZhV43(receipt.settledSec)}），共享仓库已达上限（500件），本次离线挂机已满仓停止；清理仓库后即可继续征战。`,
      'text-amber-300 font-semibold',
    );
    return;
  }

  if (receipt.settledSec <= 0 && receipt.settledBatches <= 0) return;

  const lvlNote = afterLvl > before.level ? `（等级 Lv.${before.level} → Lv.${afterLvl}）` : '';
  const xpNote = xpTotal > 0 ? `，经验 +${Math.round(xpTotal).toLocaleString()}${lvlNote}` : lvlNote;
  const goldNote = goldDelta > 0 ? `，金币 +${goldDelta.toLocaleString()}` : '';
  const itemNote = itemsDelta > 0 ? `，入袋/入库战利品 +${itemsDelta} 件` : '';
  const errHint = receipt.errorCode && receipt.errorCode !== 'OFFLINE_CONTINUATION_REQUIRED' ? ` · ${receipt.errorCode}` : '';
  const tail = remainingSec > 0 && receipt.stopReason !== 'completed'
    ? `（剩余 ${formatOfflineDurationZhV43(remainingSec)} 待续领${errHint}）`
    : ' · 已恢复实时战斗';

  pushLog(
    `📜 【只读离线战报】${srcName}离线结算 ${waves} 波（${formatOfflineDurationZhV43(receipt.settledSec)}）${xpNote}${goldNote}${itemNote}${tail}。`,
    'text-amber-200 font-semibold',
  );
}
