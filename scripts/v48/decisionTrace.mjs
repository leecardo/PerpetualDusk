function idleReason(frame) {
  if (!frame.target || frame.waveChanged) return 'noTarget';
  if (frame.control) return 'controlLocked';
  const legal = frame.checks.some(check => check.code === 'ready');
  if (frame.locked || (frame.overheated && !legal)) return 'overheatLocked';
  if (frame.busy || frame.hadAction) return 'recovery';
  if (legal) return 'decisionIdle';
  const code = frame.checks[0]?.code;
  if (['cooldownBlocked', 'secondaryBlocked'].includes(code)) return code;
  if (['mana', 'reserved', 'floor'].includes(code)) return 'manaBlocked';
  return 'other';
}

export function attachDecisionTrace(m, w, pm, trace) {
  trace.idle = [];
  trace.engagedFrames = 0;
  let frame = { checks: [] };
  m.decisionObserversV48.set(w, (code, slot, cost, floor) => {
    if (code === 'phase7') {
      Object.assign(frame, {
        tick: w.frame, target: w.enemies.some(e => e.life > 0), control: w.hero.isHardControlled,
        busy: Boolean(w.activeAction), overheated: w.frame < w.hero.overheatLockoutEndFrame,
        mana: w.hero.mana, reserved: w.hero.reservedMana, secondary: w.hero.secondaryResource,
        posture: w.gambitPreset,
      });
    } else if (code === 'overheatLocked') frame.locked = true;
    else {
      const remaining = Math.max(0, (w.cooldownEndFrames[pm.slots[slot].skillId] ?? 0) - w.frame);
      frame.checks.push({ slot, code, remaining, cost, floor });
    }
  });
  return (waveChanged, hadAction) => {
    if (frame.target) trace.engagedFrames++;
    if (!w.activeAction) {
      frame.waveChanged = waveChanged;
      frame.hadAction = hadAction;
      frame.reason = idleReason(frame);
      trace.idle.push(frame);
    }
    frame = { checks: [] };
  };
}
