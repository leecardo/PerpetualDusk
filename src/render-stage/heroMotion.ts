interface MotionInput {
  baseX: number;
  isVanguard: boolean;
  isMeleeAct: boolean;
  hasEnemy: boolean;
  leadEnemy: { x: number; lane: number };
  casting: boolean;
  fhrLeft: number;
  heroProg: number;
}

export function resolveHeroMotion({
  baseX, isVanguard, isMeleeAct, hasEnemy, leadEnemy, casting, fhrLeft, heroProg,
}: MotionInput) {
  const targetHeroLane = hasEnemy && (isVanguard || (casting && isMeleeAct)) ? leadEnemy.lane : 1;
  let targetHeroX = baseX;
  let isMeleeDash = false;
  let dashOriginX = baseX;
  if (hasEnemy && (isVanguard || isMeleeAct)) {
    const standX = isVanguard ? Math.max(5.58, leadEnemy.x - 1.32) : baseX;
    const contactX = Math.max(6.05, leadEnemy.x - 0.66);
    dashOriginX = standX;
    targetHeroX = standX;
    if (casting && fhrLeft <= 0 && isMeleeAct) {
      const strikeCurve = Math.sin(Math.min(1, Math.max(0, heroProg)) * Math.PI);
      targetHeroX = standX + (contactX - standX) * strikeCurve;
      isMeleeDash = strikeCurve > 0.24;
    }
  } else if (!hasEnemy && isVanguard) {
    targetHeroX = 4.65;
    dashOriginX = 4.65;
  }
  return { targetHeroX, targetHeroLane, isMeleeDash, dashOriginX };
}
