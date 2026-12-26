/**
 * PerpetualDusk V4.7 · M06 UI Shell Renderers for 21-Mastery Playstyle Summaries,
 * Normal/Expert Archive Boundaries & 5 Lifecycle States, Offline 4-Reason Split,
 * Live Enemy DoT Status Icons (`UI01/UI02`) + Breakdown, and Low-FX / Reduced-Motion Sync
 * (`src/ui-shell/controllers/v47AllPagesAndStageUi.ts`)
 */

import {
  ARCHIVE_DOMAIN_BOUNDARY_HEADLINE_ZH_V47,
  ARCHIVE_LIFECYCLE_STATES_V47,
  ChronicleRuntime,
  evaluateOfflineFourReasonDiagnosisV47,
  Game,
  getClassMasteriesPlaystyleRowsV47,
  getSingleMasteryPlaystyleOneLinerV47,
  isEquipmentStorageFullV41,
  projectLiveEnemyDotBreakdownV47,
  Stage7Runtime,
  type MasteryIdV4,
  type SimBattleWorldV4,
} from '../../core-sim';
import { getOfflineQualificationV42, offlineBuildFingerprintV42 } from '../../core-sim/v4/hostSession/offlineQualificationV42';
import { RealStageBridge } from '../../render-stage/stageBridge';
import { resolveStatusIconUriV47 } from '../../render-stage/v47StageFeedbackAggregator';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

function isWriteLeaseActiveSafeV47(): boolean {
  const coord = (globalThis as Record<string, any>).PerpetualDuskV41?.tabLeaseCoordinator;
  if (!coord || typeof coord.hasVerifiedActiveLease !== 'function') return true;
  return Boolean(coord.hasVerifiedActiveLease());
}

export function renderCampfireStep1MasteriesSummaryHtmlV47(
  hostClassKey: string,
  activeRouteCode: string,
): string {
  const rows = getClassMasteriesPlaystyleRowsV47(hostClassKey, activeRouteCode);
  const cards = rows
    .map((r) => {
      const cls = r.isActiveRoute
        ? 'border-[#C6A46A] bg-[#16130E] text-[#F3E2C3]'
        : 'border-[#24282A] bg-[#090B0E] text-[#D8CEB6]/78';
      return `<div data-v47-campfire-mastery-summary="${esc(r.masteryId)}" data-v47-active-route="${r.isActiveRoute ? '1' : '0'}" class="px-2.5 py-1.5 border text-left ${cls}">
        <span class="font-bold text-[#FFD18A]">${r.isActiveRoute ? '★ ' : ''}${esc(r.masteryLabelZh)}：</span>
        <span>${esc(r.oneLinePlaystyleZh)}</span>
      </div>`;
    })
    .join('');
  return `<div data-v47-campfire-playstyle-list="1" class="space-y-1 text-[11px] leading-snug pt-0.5">${cards}</div>`;
}

export function syncNewSlotModalMasteryPlaystyleDomV47(): void {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('newSlotMasteryPlaystyleBox');
  if (!box) return;
  const sel = document.getElementById('selV41MasteryId') as HTMLSelectElement | null;
  const mId = ((sel?.value || '4A') as MasteryIdV4);
  const info = getSingleMasteryPlaystyleOneLinerV47(mId);
  box.setAttribute('data-v47-newslot-mastery', info.masteryId);
  box.innerHTML = `<span class="font-bold text-amber-200">${esc(info.classLabelZh)} · ${esc(info.masteryLabelZh)}：</span><span class="text-[#E6D7BC]">${esc(info.oneLinePlaystyleZh)}</span>`;
}

export function renderArchiveBoundaryAndFiveStatesHtmlV47(): string {
  const leaseActive = isWriteLeaseActiveSafeV47();
  const stateItems = ARCHIVE_LIFECYCLE_STATES_V47.map((s) => {
    const highlight = s.kind === 'lease_readonly' && !leaseActive
      ? 'border-amber-400 bg-amber-950/45 text-amber-100'
      : 'border-[#332B21] bg-[#14110E] text-[#D8C8AE]';
    return `<div data-v47-archive-state="${esc(s.kind)}" class="p-2 rounded border text-[11px] leading-snug ${highlight}">
      <span class="font-bold text-amber-200">【${esc(s.badgeZh)}】</span>${esc(s.ruleZh)}
    </div>`;
  }).join('');
  return `<div data-v47-archive-boundary="1" class="p-2.5 rounded bg-[#15110D] border border-amber-700/55 space-y-2 text-xs">
    <div class="font-bold text-amber-200">⚖ 双域隔离边界：${esc(ARCHIVE_DOMAIN_BOUNDARY_HEADLINE_ZH_V47)}</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5">${stateItems}</div>
  </div>`;
}

export function renderOfflineFourReasonSplitHtmlV47(): string {
  const sl = ChronicleRuntime?.getActiveSlot?.();
  const v41 = getActiveV41LiveSession();
  const sess = v41?.getSession();
  const diff = String(sl?.difficulty || sess?.difficulty || 'normal');
  const wt = diff === 'hell' ? Number(sl?.hellTormentTier ?? 0) : 0;
  const isWp = Boolean(sl?.battleTrackMode === 'waypoint' && sl?.activeWaypointId);
  const wpId = String(sl?.activeWaypointId || 'wp_a1_crypt');

  let qualStatus: 'locked' | 'verifying' | 'unlocked' | 'reverify_build_changed' | 'reverify_defeat' = 'locked';
  let completedRounds = 0;
  let reverifyWaves = 0;
  if (sl && sess && isWp) {
    const fp = offlineBuildFingerprintV42({ ...sess, payloadSha256: '' } as any, sl.mercType ?? null);
    const q = getOfflineQualificationV42(
      sl,
      { sourceKind: 'waypoint', waypointId: wpId, difficulty: diff as any, tormentTier: wt as any, waveNumber: 1 } as any,
      fp,
    );
    if (q) {
      qualStatus = q.status;
      completedRounds = q.completedRounds;
      reverifyWaves = q.reverifyCompletedWaves;
    }
  } else if (sl?.waveSample?.waves >= 5) {
    qualStatus = 'unlocked';
    completedRounds = 3;
  }

  const plan = sess?.offlinePlan;
  const settledWaves = Number(plan?.waves ?? plan?.done ?? 0);
  const diag = evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: qualStatus,
    completedRounds,
    reverifyCompletedWaves: reverifyWaves,
    difficulty: diff,
    isWaypointTrack: isWp,
    isHeroFallenExpert: Boolean(sl?.isFallenHardcore || sess?.expertPermadeathFrozen),
    isDefeatHold: Boolean(sl?._manualCampHold && sl?.currentNodeId === 'd0_camp'),
    hasActiveRealmEncounter: Boolean(Stage7Runtime?.activeSpecialEncounter),
    isStorageFull: Boolean(sess && isEquipmentStorageFullV41(sess)),
    hasWriteLease: isWriteLeaseActiveSafeV47(),
    lastSettledWaves: settledWaves,
    lastRareOrUniqueDrops: 0,
  });

  const cardsHtml = diag.cards
    .map((c) => {
      const cls = c.active
        ? 'border-amber-500/75 bg-[#1B150E] text-[#F2E2C4]'
        : 'border-stone-800 bg-stone-950/75 text-stone-300';
      return `<div data-v47-off-reason="${esc(c.category)}" data-v47-off-active="${c.active ? '1' : '0'}" class="p-2 rounded border space-y-0.5 ${cls}">
        <div class="flex items-center justify-between gap-1 text-[11px]">
          <span class="font-bold text-amber-200">${esc(c.titleZh)}</span>
          <span class="px-1.5 py-0.5 rounded bg-black/50 border border-stone-700 text-[10px] mono-num">${esc(c.statusTagZh)}</span>
        </div>
        <div class="text-[11px] leading-snug opacity-95">${esc(c.detailZh)}</div>
      </div>`;
    })
    .join('');

  return `<div data-v47-offline-4reasons="1" data-v47-offline-primary="${esc(diag.primaryCategory)}" class="p-3 rounded-lg bg-[#12100E] border border-amber-700/55 space-y-2">
    <div class="font-bold text-amber-200 text-xs">🔍 离线收益状态与四类无产出原因核对</div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${cardsHtml}</div>
  </div>`;
}

export function renderLiveEnemyDotStatusHtmlV47(
  world: SimBattleWorldV4 | null | undefined,
  enemyId: string,
): string {
  const sum = projectLiveEnemyDotBreakdownV47(world, enemyId);
  if (!sum) return '';
  const is8Bit = RealStageBridge.tier === 'fc_8bit';
  const borderStyle = sum.isExpiringSoon ? 'border-dashed' : 'border-solid';
  const chips: string[] = [];

  if (sum.plagueStacks > 0) {
    const uri = resolveStatusIconUriV47('status_plague_stack', is8Bit, RealStageBridge.nanoBananaRaw);
    const imgTag = uri
      ? `<img src="${esc(uri)}" alt="" width="14" height="14" class="inline-block w-3.5 h-3.5 mr-1 align-text-bottom" onerror="this.style.display='none'" />`
      : '';
    chips.push(
      `<span data-v47-enemy-status="plague" data-v47-expiring="${sum.isExpiringSoon ? '1' : '0'}" class="inline-flex items-center px-1.5 py-0.5 rounded border ${borderStyle} border-lime-500/80 bg-lime-950/75 text-lime-200 text-[11px] font-semibold mono-num">${imgTag}<span>瘟毒 ×${sum.plagueStacks}</span></span>`,
    );
  }
  if (sum.bleedStacks > 0) {
    const uri = resolveStatusIconUriV47('status_bleed_stack', is8Bit, RealStageBridge.nanoBananaRaw);
    const imgTag = uri
      ? `<img src="${esc(uri)}" alt="" width="14" height="14" class="inline-block w-3.5 h-3.5 mr-1 align-text-bottom" onerror="this.style.display='none'" />`
      : '';
    chips.push(
      `<span data-v47-enemy-status="bleed" data-v47-expiring="${sum.isExpiringSoon ? '1' : '0'}" class="inline-flex items-center px-1.5 py-0.5 rounded border ${borderStyle} border-rose-500/80 bg-rose-950/75 text-rose-200 text-[11px] font-semibold mono-num">${imgTag}<span>流血 ×${sum.bleedStacks}</span></span>`,
    );
  }

  return `<div data-v47-enemy-dot-breakdown="${esc(enemyId)}" class="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded bg-stone-950/85 border border-stone-800 text-[11px] mono-num">
    <div class="flex flex-wrap items-center gap-1">${chips.join('')}</div>
    <div class="text-[#d9cbb3]">
      <span data-v47-dot-remaining="1">剩余伤害量 ~${sum.totalRemainingDamageEst.toLocaleString()}</span>
      ${sum.nextTickSec !== null ? ` · <span data-v47-dot-next-tick="1">下一跳 ${sum.nextTickSec.toFixed(2)} 秒</span>` : ''}
      ${sum.estimatedEndSec !== null ? ` · <span data-v47-dot-end="1">预计结束 ${sum.estimatedEndSec.toFixed(1)} 秒</span>` : ''}
    </div>
  </div>`;
}

export function initAndBindLowFxPreferenceV47(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  let initialLowFx = false;
  try {
    const saved = localStorage?.getItem('pd_low_fx_v47');
    if (saved === '1' || saved === '0') {
      initialLowFx = saved === '1';
    } else if (typeof window.matchMedia === 'function') {
      initialLowFx = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch (_) {}
  RealStageBridge.setLowFxMode(initialLowFx, false);

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest('#btnToggleLowFx, [data-v47-toggle-lowfx]') : null;
    if (!target) return;
    e.preventDefault();
    RealStageBridge.toggleLowFxMode();
  });

  const selNewMas = document.getElementById('selV41MasteryId');
  if (selNewMas && !(selNewMas as any)._v47PlaystyleBound) {
    (selNewMas as any)._v47PlaystyleBound = true;
    selNewMas.addEventListener('change', () => syncNewSlotModalMasteryPlaystyleDomV47());
  }
  syncNewSlotModalMasteryPlaystyleDomV47();
  void Game;
}
