/**
 * PerpetualDusk v22 — Five-Channel Combat Routing, Authentic D2 Defense CtH,
 * Secret Cow Level (Moo Moo Farm), 4-Essence Token of Absolution & Smart Economy Closure
 */

export type DamageChannel = 'light' | 'fire' | 'cold' | 'phys' | 'magic';

export interface MasteryDamageRoute {
  elem: DamageChannel;
  shortRes: string;
  fullRes: string;
  sunderTag: string;
  selfPenaltyKind: 'lightning_resist' | 'fire_resist' | 'cold_resist' | 'poison_resist' | 'phys';
}

export const MASTERY_DAMAGE_PROFILES_V22: Record<string, MasteryDamageRoute> = {
  storm_sorcery:     { elem: 'light', shortRes: '电', fullRes: '闪电', sunderTag: '破电免板', selfPenaltyKind: 'lightning_resist' },
  necrotic_artifice: { elem: 'magic', shortRes: '魔', fullRes: '纯魔/毒', sunderTag: '破魔毒板', selfPenaltyKind: 'poison_resist' },
  horadric_arcanist: { elem: 'fire',  shortRes: '火', fullRes: '奥术烈焰', sunderTag: '破火奥板', selfPenaltyKind: 'fire_resist' },
  zealot_penitent:   { elem: 'phys',  shortRes: '物', fullRes: '物理狂怒', sunderTag: '破物免板', selfPenaltyKind: 'phys' },
  holy_crusader:     { elem: 'magic', shortRes: '魔', fullRes: '神圣纯魔', sunderTag: '破魔免板', selfPenaltyKind: 'poison_resist' },
  shadow_assassin:   { elem: 'light', shortRes: '电', fullRes: '雷火哨卫', sunderTag: '破电火板', selfPenaltyKind: 'lightning_resist' },
  valkyrie_ranger:   { elem: 'phys',  shortRes: '物', fullRes: '物理穿刺', sunderTag: '破物免板', selfPenaltyKind: 'phys' },
  primal_druid:      { elem: 'cold',  shortRes: '冰', fullRes: '极寒风暴', sunderTag: '破冰风板', selfPenaltyKind: 'cold_resist' },
};

export function calcMonsterChanceToHit(
  mlvl: number,
  targetLvl: number,
  targetDefense: number,
  isBoss = false,
  isElite = false
): number {
  const mL = Math.max(1, mlvl || 10);
  const tL = Math.max(1, targetLvl || 10);
  const def = Math.max(0, targetDefense || 0);
  const ar = Math.round((130 + mL * 36) * (isBoss ? 1.32 : isElite ? 1.14 : 1.0));
  const cth = ((2 * ar) / Math.max(1, ar + def)) * (mL / (mL + tL));
  return Math.max(0.12, Math.min(0.95, cth));
}

export function calcPerTickManaRegen(params: {
  mercMeditationLvl: number;
  golemMeditationLvl: number;
  manaRegenPct: number;
}): number {
  const effMedLvl = Math.max(params.mercMeditationLvl || 0, params.golemMeditationLvl || 0);
  const medBase = effMedLvl > 0 ? 2.5 + effMedLvl * 0.08 : 0.8;
  return Number((medBase * (1 + (params.manaRegenPct || 0) / 100)).toFixed(2));
}

export interface HellBossEssences {
  twisted: number;   // Act 1 Andariel
  charged: number;   // Act 2/3 Duriel & Mephisto
  burning: number;   // Act 4 Diablo
  festering: number; // Act 5 Baal
}

export function canCubeTokenOfAbsolution(e: HellBossEssences): boolean {
  return e.twisted >= 1 && e.charged >= 1 && e.burning >= 1 && e.festering >= 1;
}
