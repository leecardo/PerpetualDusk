import { calcLevelXpEfficiencyV4 } from './shellDagAndSlotsV4.js';
import { resolveEffectiveZoneAndDropLevelsV4 } from './v41SingleSourceBridgeV4.js';

export function getZoneOverlevelXpInfoV42(cr: any, slotArg?: any) {
  const sl = slotArg || cr.getActiveSlot();
  const effMlvl = resolveEffectiveZoneAndDropLevelsV4(cr, sl, cr.getCurrentDagNode()).zoneLvl;
  const efficiency = calcLevelXpEfficiencyV4(sl?.level || 1, effMlvl);
  const zoneXpPct = Math.round(efficiency * 100);
  const levelGap = (sl?.level || 1) - effMlvl;
  return { efficiency, penaltyPct: Math.max(0, 100 - zoneXpPct), zoneXpPct, effMlvl, levelGap,
    isMaxLevel: (sl?.level || 1) >= 99, isOverleveledSevere: levelGap >= 7 && zoneXpPct <= 62, label: `${zoneXpPct}%` };
}
