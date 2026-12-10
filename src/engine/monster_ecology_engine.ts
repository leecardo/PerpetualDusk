/**
 * PerpetualDusk v30 — Five-Act Multi-Dimensional Monster Ecology, Enemy Curses & Ticking DoT Engine
 */

export type EnemyCombatRole =
  | 'melee_bruiser'
  | 'ranged_archer'
  | 'ranged_caster'
  | 'hexer_curser'
  | 'dot_inflictor';

export type EnemyCurseKind = 'amplify' | 'decrepify' | 'lower_resist' | 'blood_mana';
export type EnemyDotKind = 'poison' | 'bleed' | 'burn';

export interface MonsterSpeciesSpec {
  id: string;
  name: string;
  act: 1 | 2 | 3 | 4 | 5;
  role: EnemyCombatRole;
  atkElem: 'phys' | 'light' | 'fire' | 'cold' | 'poison' | 'magic';
  atkLabel: string;
  hpMult: number;
  dmgMult: number;
  baseFrames: number;
  resDelta: { phys: number; light: number; fire: number; cold: number; magic: number };
  bypassDefense?: boolean;
  pierceAllies?: boolean;
  snipeProb?: number;
  manaBurnPct?: number;
  cursePool?: EnemyCurseKind[];
  curseChance?: number;
  dotKind?: EnemyDotKind;
  altDotKind?: EnemyDotKind;
  dotChance?: number;
}

export interface AlliedAfflictionState {
  curses: Record<EnemyCurseKind, number>;
  dots: {
    poisonTicks: number;
    poisonDmgPer5f: number;
    bleedTicks: number;
    bleedDmgPer5f: number;
    burnTicks: number;
    burnDmgPer5f: number;
  };
}
