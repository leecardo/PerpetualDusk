import {
  LOGIC_FPS_V4, computeCampDepartureFramesV48, computeDodgeRecoveryFramesV48, computeTacticalManeuverCooldownFramesV48,
} from '../../core-sim/v4/foundation/breakpoints';
import {
  MANEUVER_BUFF_FRAMES_V48, baseCampFramesV48, equipmentMoveSpeedPctV48, formatMobilityDurationV48, type MobilityStatsV48,
} from '../../core-sim/v4/hostSession/mobilityV48';

export function renderMobilityTimingsV48(st: MobilityStatsV48): string {
  const total = Number(st.faster_run_walk ?? 0);
  const gearPct = equipmentMoveSpeedPctV48(st);
  const baseCamp = baseCampFramesV48(st);
  const recovery = st.v41Effects?.dodgeRecoveryPct ?? 0;
  const timing = (label: string, frames: number, baseline: number) =>
    `<span class="whitespace-nowrap">${label} ${formatMobilityDurationV48(frames)}${frames < baseline ? ` · 省${(baseline - frames) / LOGIC_FPS_V4}s` : ''}</span>`;
  return `<span>移动速度 ${total}%（含装备 ${gearPct}%）</span>
    ${timing('自动拔营', computeCampDepartureFramesV48(baseCamp, gearPct), baseCamp)}
    ${timing('机动冷却', computeTacticalManeuverCooldownFramesV48(gearPct), computeTacticalManeuverCooldownFramesV48(0))}
    ${timing('闪避后恢复', computeDodgeRecoveryFramesV48(recovery, gearPct), computeDodgeRecoveryFramesV48(recovery))}`;
}

export function syncManeuverButtonV48(button: HTMLButtonElement, combat: {
  tacticalManeuverCd?: number;
  tacticalManeuverBuffTicks?: number;
}, st: MobilityStatsV48): void {
  const cd = combat.tacticalManeuverCd ?? 0;
  const buff = combat.tacticalManeuverBuffTicks ?? 0;
  const next = formatMobilityDurationV48(computeTacticalManeuverCooldownFramesV48(equipmentMoveSpeedPctV48(st)));
  const title = `快捷键 F（兼容 Q）：恢复最大生命的 6%，闪避率 +35% ${formatMobilityDurationV48(MANEUVER_BUFF_FRAMES_V48)}。下次施放冷却 ${next}`;
  const label = `[F] 机动${cd > 0 ? `冷却剩 ${formatMobilityDurationV48(cd)}` : `就绪 · 冷却 ${next}`}`
    + (buff > 0 ? ` · 闪避+35% ${buff / LOGIC_FPS_V4}s` : '');
  const cls = `px-2.5 py-0.5 rounded border transition cursor-pointer select-none ${buff > 0
    ? 'bg-cyan-900/90 border-cyan-300 text-cyan-100 font-bold'
    : cd > 0 ? 'bg-stone-950 border-stone-800 text-stone-400'
      : 'bg-sky-950/85 hover:bg-sky-900 border-sky-500/75 text-sky-100 font-semibold'}`;
  if (button.title !== title) button.title = title;
  if (button.textContent !== label) button.textContent = label;
  if (button.className !== cls) button.className = cls;
}
