import { campFrames, dodgeFrames, maneuverFrames } from '../../core-sim/v4/runtime/mobilityV48';

function duration(frames: number): string {
  return `${frames}帧 (${frames / 25}s)`;
}

export function renderMobilityTimingsV48(st: {
  faster_run_walk?: number;
  v41_move_speed_pct?: number;
  v41Effects?: { dodgeRecoveryPct: number };
}, gearPct = st.v41_move_speed_pct ?? 0): string {
  // Camp uses the rounded host projection; maneuver and dodge use the compiled gear value.
  const total = Number(st.faster_run_walk ?? 0);
  const projectedGear = st.v41_move_speed_pct ?? 0;
  const recovery = st.v41Effects?.dodgeRecoveryPct ?? 0;
  const timing = (label: string, frames: number, baseline: number) =>
    `<span class="whitespace-nowrap">${label} ${duration(frames)}${frames < baseline ? ` · 省${(baseline - frames) / 25}s` : ''}</span>`;
  return `<span>高跑 ${total}%（含装备 ${Math.max(0, gearPct)}%）</span>
    ${timing('自动拔营', campFrames(total, projectedGear), campFrames(total - projectedGear, 0))}
    ${timing('机动冷却', maneuverFrames(gearPct), maneuverFrames(0))}
    ${timing('闪避后恢复', dodgeFrames(gearPct, recovery), dodgeFrames(0, recovery))}`;
}

export function syncManeuverButtonV48(button: HTMLButtonElement, combat: {
  tacticalManeuverCd?: number;
  tacticalManeuverBuffTicks?: number;
}, gearPct: number): void {
  const cd = combat.tacticalManeuverCd ?? 0;
  const buff = combat.tacticalManeuverBuffTicks ?? 0;
  const next = duration(maneuverFrames(gearPct));
  const title = `快捷键 F / Q：恢复最大生命的 6%，闪避率 +35%（50帧 / 2s）。下次施放冷却 ${next}`;
  const label = `[F/Q] 机动${cd > 0 ? `冷却剩 ${duration(cd)}` : `就绪 · 冷却 ${next}`}`
    + (buff > 0 ? ` · 闪避+35% ${buff / 25}s` : '');
  const cls = `px-2.5 py-0.5 rounded border transition cursor-pointer select-none ${buff > 0
    ? 'bg-cyan-900/90 border-cyan-300 text-cyan-100 font-bold'
    : cd > 0 ? 'bg-stone-950 border-stone-800 text-stone-400'
      : 'bg-sky-950/85 hover:bg-sky-900 border-sky-500/75 text-sky-100 font-semibold'}`;
  if (button.title !== title) button.title = title;
  if (button.textContent !== label) button.textContent = label;
  if (button.className !== cls) button.className = cls;
}
