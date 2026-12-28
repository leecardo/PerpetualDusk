import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';

export const MANEUVER_BUFF_FRAMES_V48 = 50;

export interface MobilityStatsV48 {
  faster_run_walk?: number;
  v41_move_speed_pct?: number;
  v41_move_speed_pct_raw?: number;
  v41Effects?: { dodgeRecoveryPct: number };
}

export function equipmentMoveSpeedPctV48(st: MobilityStatsV48): number {
  return Math.max(0, Number(st.v41_move_speed_pct_raw ?? st.v41_move_speed_pct ?? 0));
}

export function baseCampFramesV48(st: MobilityStatsV48): number {
  // Subtract the rounded gear projection from the rounded total, not the raw speed used for breakpoints.
  const nonEquipFrw = Math.max(0, Number(st.faster_run_walk || 0) - Number(st.v41_move_speed_pct || 0));
  return Math.max(4, 8 - Math.floor(nonEquipFrw / 20));
}

export function formatMobilityDurationV48(frames: number): string {
  return `${frames}帧 (${frames / LOGIC_FPS_V4}s)`;
}
