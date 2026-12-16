/** Shell mercenary retreat and revival transitions; wallet writes stay in V4.1 intents. */
import { pushLog } from '../../ports.js';
import { Game } from '../../state.js';

export function reviveMercenaryV4(merc: any): boolean {
  if (!merc || merc.hp > 0) return false;
  merc.hp = merc.maxHp;
  merc.reviveTicks = 0;
  return true;
}

export function resetMercRescueV4(c: any): void {
  // Detach pending requests from the next character's live mercenary.
  c.merc = { ...c.merc, reviveTicks: 0, buybackPending: false };
  c.mercLeashCd = 0;
  c.mercLeashEndTick = 0;
}

export function stepMercRevivalV4(c: any): void {
  if (c.merc.hp > 0 || c.merc.buybackPending) return;
  c.merc.reviveTicks = Math.max(0, (c.merc.reviveTicks ?? 125) - 1);
  if (c.merc.reviveTicks === 0) reviveMercenaryV4(c.merc);
}

export function stepMercLeashV4(c: any): void {
  const rule = Game.gambits?.find((g: any) => g?.kind === 'merc_leash');
  if (!rule || rule.enabled === false || !c.merc || c.merc.hp <= 0 || (c.mercLeashCd || 0) > 0) return;
  const ratio = Math.max(10, Math.min(60, Number(rule.threshold ?? 28))) / 100;
  if (c.merc.hp > c.merc.maxHp * ratio) return;
  c.mercLeashCd = 150;
  c.mercLeashEndTick = (c.tick ?? 0) + 25;
  c.merc.elapsed = 0;
  c.merc.hp = Math.min(c.merc.maxHp, Math.round(c.merc.hp + c.merc.maxHp * 0.22));
  pushLog('🌀 相位牵引：佣兵脱离集火 25 帧，期间暂停攻击；冷却 150 帧。', 'text-sky-300');
}
