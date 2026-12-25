/**
 * PerpetualDusk V4.2 / V4.6 · 22-Monster Ecology Catalog, 12 Elite Affixes
 * & Six-Element Resistance/Immunity Solver (Pure Zero-DOM).
 */

import monstersJson from '../../data/monsters.json';
import {
  V4_ELEMENTS,
  type DifficultyTierV4,
  type ElementV4,
  type RngFourStreamsStateV4,
  type Vec6,
} from '../contracts/index.js';
import { drawUint32V4, rollChanceV4 } from '../foundation/rng.js';
import { HELL_TORMENT_OATHS_V4 } from './shellDagAndSlotsV4.js';

export type MonsterRoleKeyV42 =
  | 'melee_bruiser'
  | 'ranged_archer'
  | 'ranged_caster'
  | 'hexer_curser'
  | 'dot_inflictor';

export type CurseKindV42 = 'amplify' | 'decrepify' | 'lower_resist' | 'blood_mana';
export type DotKindV42 = 'poison' | 'bleed' | 'burn' | 'frostbite';

export type EnemyAffixIdV42 =
  | 'extra_fast'
  | 'fanaticism_aura'
  | 'conviction_aura'
  | 'lightning_enchanted'
  | 'fire_enchanted'
  | 'cursed'
  | 'stone_skin'
  | 'mana_burn'
  | 'magic_resistant'
  | 'cold_enchanted'
  | 'poison_enchanted'
  | 'teleportation';

export type EnemyIdentityKindV42 = 'normal' | 'elite' | 'guard' | 'boss' | 'key_boss';

export const REWORKED_NM_PLUS_AFFIX_IDS_V46: readonly EnemyAffixIdV42[] = Object.freeze([
  'lightning_enchanted',
  'fire_enchanted',
  'cold_enchanted',
  'teleportation',
]);

export interface MonsterRoleMetaV42 {
  readonly tag: string;
  readonly cls: string;
  readonly stageXOffset: number;
  readonly visualType: string;
}

export interface MonsterTemplateV42 {
  readonly id: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly name: string;
  readonly role: MonsterRoleKeyV42;
  readonly spriteKey: string;
  readonly atkElem: ElementV4;
  readonly atkLabel: string;
  readonly hpM: number;
  readonly dmgM: number;
  readonly baseF: number;
  readonly resDelta: Readonly<Record<ElementV4, number>>;
  readonly dotKind?: DotKindV42;
  readonly altDotKind?: DotKindV42;
  readonly dotChance?: number;
  readonly cursePool?: readonly CurseKindV42[];
  readonly curseChance?: number;
  readonly electricThorns?: boolean;
  readonly manaBurnPct?: number;
  readonly bypassDef?: boolean;
  readonly pierceAllies?: boolean;
  readonly snipeProb?: number;
  readonly projStyle?: string;
  readonly projColor?: string;
}

export interface EnemyAffixDefV42 {
  readonly id: EnemyAffixIdV42;
  readonly name: string;
  readonly tag: string;
  readonly cls: string;
  readonly speed: number;
  readonly physMult: number;
  readonly res: Partial<Readonly<Record<ElementV4, number>>>;
  readonly auraHex?: string;
  readonly strip?: number;
  readonly uberStrip?: number;
  readonly bolt?: number;
  readonly ampChance?: number;
  readonly manaBurn?: number;
  readonly dotKind?: DotKindV42;
  readonly dotChance?: number;
  readonly blink?: boolean;
}

export const STATUS_CONSTANTS_V42 = Object.freeze({
  ticksPerSecond: 25,
  curseDurationFrames: 125,
  arcaneWardDurationFrames: 125,
  arcaneWardPhysDrBonus: 0.25,
  arcaneWardAllResBonus: 35,
  wardCooldownFrames: 125,
  dotTickIntervalFrames: 25,
  dotDurationFrames: 100,
  dotDamageCoeff: 0.18,
  poisonHealPenalty: 0.35,
  amplifyPhysVuln: 0.35,
  decrepifyPhysVuln: 0.18,
  decrepifyActionFrameMult: 1.2,
  lowerResistStrip: 25,
  bloodManaHpPerMana: 0.15,
  electricThornsCoeff: 0.25,
  electricThornsIcdFrames: 12,
  manaBurnMinPct: 0.12,
  manaBurnMaxPct: 0.22,
  convictionStripElite: 50,
  convictionStripUberMephisto: 80,
  wt2DualImmuneChance: 0.35,
  wt3DualImmuneChance: 0.75,
  heroResFloor: -100,
  maxCursePhysVuln: 0.75,
} as const);

export const MONSTER_ROLE_META_V42: Readonly<Record<MonsterRoleKeyV42, MonsterRoleMetaV42>> = Object.freeze(
  monstersJson.ROLE_META as Record<MonsterRoleKeyV42, MonsterRoleMetaV42>,
);
export const CURSE_META_V42 = Object.freeze(monstersJson.CURSE_META);
export const DOT_META_V42 = Object.freeze(monstersJson.DOT_META);

export const ENEMY_AFFIX_DEFS_V42: Readonly<Record<EnemyAffixIdV42, EnemyAffixDefV42>> = Object.freeze({
  extra_fast: { id: 'extra_fast', name: '特别快速', tag: '极速×1.42', cls: 'bg-sky-950 border-sky-500/70 text-sky-200', speed: 1.42, physMult: 1.0, res: {} },
  fanaticism_aura: { id: 'fanaticism_aura', name: '狂热灵气', tag: '狂热光环(+85%伤)', cls: 'bg-orange-950 border-orange-500 text-orange-200 font-bold', auraHex: '#f97316', speed: 1.31, physMult: 1.85, res: {} },
  conviction_aura: { id: 'conviction_aura', name: '信念灵气', tag: '信念光环(-50%抗)', cls: 'bg-emerald-950 border-emerald-400 text-emerald-200 font-bold', auraHex: '#22c55e', speed: 1.0, physMult: 1.0, strip: 50, uberStrip: 80, res: {} },
  lightning_enchanted: { id: 'lightning_enchanted', name: '闪电强化', tag: '充能弹LE(+75%电)', cls: 'bg-yellow-950 border-yellow-500/80 text-yellow-200', speed: 1.0, physMult: 1.0, bolt: 58, res: { light: 75 } },
  fire_enchanted: { id: 'fire_enchanted', name: '火焰强化', tag: '火焰强化(+75%火/熔火余烬)', cls: 'bg-rose-950 border-rose-500/70 text-rose-200', speed: 1.0, physMult: 1.15, dotKind: 'burn', dotChance: 1.0, res: { fire: 75 } },
  cursed: { id: 'cursed', name: '特别诅咒', tag: '伤害加深(+35%物理易伤)', cls: 'bg-fuchsia-950 border-fuchsia-500 text-fuchsia-200 font-bold', speed: 1.0, physMult: 1.1, ampChance: 0.5, res: {} },
  stone_skin: { id: 'stone_skin', name: '皮肤硬化', tag: '皮肤硬化(+50%物抗)', cls: 'bg-stone-800 border-stone-500 text-stone-200', speed: 1.0, physMult: 1.0, res: { phys: 50 } },
  mana_burn: { id: 'mana_burn', name: '法力燃烧', tag: '法力燃烧(燃蓝22%)', cls: 'bg-blue-950 border-blue-500/80 text-blue-200', speed: 1.0, physMult: 1.0, manaBurn: 0.22, res: { light: 20 } },
  magic_resistant: { id: 'magic_resistant', name: '魔法抵抗', tag: '魔法抵抗(+40%三抗)', cls: 'bg-purple-950 border-purple-500/70 text-purple-200', speed: 1.0, physMult: 1.0, res: { light: 40, fire: 40, cold: 40 } },
  cold_enchanted: { id: 'cold_enchanted', name: '冰冷强化', tag: '冰冷强化(+75%冰/霜蚀新星)', cls: 'bg-cyan-950 border-cyan-500/80 text-cyan-200', speed: 1.0, physMult: 1.08, dotKind: 'frostbite', dotChance: 1.0, res: { cold: 75 } },
  poison_enchanted: { id: 'poison_enchanted', name: '剧毒强化', tag: '剧毒强化(+75%毒/毒瘴DoT)', cls: 'bg-lime-950 border-lime-500/80 text-lime-200', speed: 1.0, physMult: 1.05, dotKind: 'poison', dotChance: 0.55, res: { poison: 75 } },
  teleportation: { id: 'teleportation', name: '传送闪烁', tag: '残血闪烁奇袭', cls: 'bg-indigo-950 border-indigo-500/70 text-indigo-200', speed: 1.0, physMult: 1.0, blink: true, res: {} },
});

export const ENEMY_AFFIX_IDS_V42: readonly EnemyAffixIdV42[] = Object.freeze(
  Object.keys(ENEMY_AFFIX_DEFS_V42) as EnemyAffixIdV42[],
);

function buildAllMonstersV42(): readonly MonsterTemplateV42[] {
  const out: MonsterTemplateV42[] = [];
  const bestiary = monstersJson.BESTIARY as Record<string, readonly Record<string, unknown>[]>;
  for (const act of [1, 2, 3, 4, 5] as const) {
    for (const raw of bestiary[String(act)] ?? []) {
      out.push(Object.freeze({ ...(raw as unknown as MonsterTemplateV42), act }));
    }
  }
  return Object.freeze(out);
}

export const ALL_22_MONSTERS_V42: readonly MonsterTemplateV42[] = buildAllMonstersV42();
export const MONSTER_BY_ID_V42: Readonly<Record<string, MonsterTemplateV42>> = Object.freeze(
  Object.fromEntries(ALL_22_MONSTERS_V42.map((m) => [m.id, m])),
);

export function getMonsterTemplateByIdV42(id: string): MonsterTemplateV42 | null {
  return MONSTER_BY_ID_V42[id] ?? null;
}

export function getActMonsterTemplatesV42(act: 1 | 2 | 3 | 4 | 5): readonly MonsterTemplateV42[] {
  return ALL_22_MONSTERS_V42.filter((m) => m.act === act);
}

export function clampNumV42(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getEliteAffixCountV42(
  difficulty: Exclude<DifficultyTierV4, 'torment'>,
  tormentTier: 0 | 1 | 2 | 3 = 0,
): number {
  if (difficulty === 'normal') return 1;
  if (difficulty === 'nightmare') return 2;
  return HELL_TORMENT_OATHS_V4[tormentTier]?.affixCount ?? 3;
}

export interface RollEliteAffixesOptionsV46 {
  readonly identity?: EnemyIdentityKindV42;
  readonly enableReworkedAffixesV46?: boolean;
}

export function getEligibleEnemyAffixPoolV46(
  difficulty: Exclude<DifficultyTierV4, 'torment'>,
  excludeIds: readonly EnemyAffixIdV42[] = [],
  options?: RollEliteAffixesOptionsV46,
): EnemyAffixIdV42[] {
  const excluded = new Set<EnemyAffixIdV42>(excludeIds);
  const identity = options?.identity ?? 'elite';
  const blockReworked =
    difficulty === 'normal' ||
    identity === 'normal' ||
    options?.enableReworkedAffixesV46 === false;
  if (blockReworked) {
    for (const id of REWORKED_NM_PLUS_AFFIX_IDS_V46) excluded.add(id);
  }
  return ENEMY_AFFIX_IDS_V42.filter((id) => !excluded.has(id));
}

export function rollEliteAffixesV42(
  streams: RngFourStreamsStateV4,
  difficulty: Exclude<DifficultyTierV4, 'torment'>,
  tormentTier: 0 | 1 | 2 | 3 = 0,
  excludeIds: readonly EnemyAffixIdV42[] = [],
  options?: RollEliteAffixesOptionsV46,
): { readonly affixIds: readonly EnemyAffixIdV42[]; readonly streams: RngFourStreamsStateV4 } {
  const identity = options?.identity ?? 'elite';
  if (identity === 'normal') {
    return { affixIds: Object.freeze([]), streams };
  }
  const count = getEliteAffixCountV42(difficulty, tormentTier);
  const pool = getEligibleEnemyAffixPoolV46(difficulty, excludeIds, options);
  const picked: EnemyAffixIdV42[] = [];
  let nextStreams = streams;
  while (picked.length < count && pool.length > 0) {
    const draw = drawUint32V4(nextStreams, 'encounterSpawn');
    nextStreams = draw.streams;
    const idx = draw.value % pool.length;
    picked.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return { affixIds: Object.freeze(picked), streams: nextStreams };
}

export interface ResolveMonsterResistancesInputV42 {
  readonly resDelta: Readonly<Record<ElementV4, number>>;
  readonly difficulty: Exclude<DifficultyTierV4, 'torment'>;
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly identity: EnemyIdentityKindV42;
  readonly noImmuneElements?: readonly ElementV4[];
  readonly affixIds?: readonly EnemyAffixIdV42[];
  readonly dynamicBuffRes?: Partial<Readonly<Record<ElementV4, number>>>;
  readonly bossBaseOverrides?: Partial<Readonly<Record<ElementV4, number>>>;
  readonly allowDualImmune?: boolean;
  readonly dualImmuneChance?: number;
  readonly streams?: RngFourStreamsStateV4;
}

export interface ResolvedMonsterResistancesV42 {
  readonly resistances: Vec6;
  readonly resProfile: Readonly<Record<ElementV4, number>>;
  readonly immuneElements: readonly ElementV4[];
  readonly streams?: RngFourStreamsStateV4;
}

function sumAffixResV42(affixIds: readonly EnemyAffixIdV42[] | undefined): Record<ElementV4, number> {
  const totals: Record<ElementV4, number> = { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  if (!affixIds) return totals;
  for (const id of affixIds) {
    const res = ENEMY_AFFIX_DEFS_V42[id]?.res;
    if (!res) continue;
    for (const el of V4_ELEMENTS) totals[el] += res[el] ?? 0;
  }
  return totals;
}

function pickImmuneCandidateV42(
  resDelta: Readonly<Record<ElementV4, number>>,
  excluded: ReadonlySet<ElementV4>,
): ElementV4 | null {
  let best: ElementV4 | null = null;
  let bestVal = -Infinity;
  for (const el of V4_ELEMENTS) {
    if (excluded.has(el)) continue;
    const val = resDelta[el] ?? 0;
    if (val > bestVal) {
      bestVal = val;
      best = el;
    }
  }
  return best;
}

function resolveHellEliteImmunitiesV42(
  input: ResolveMonsterResistancesInputV42,
  tormentTier: 0 | 1 | 2 | 3,
): { readonly immuneElements: readonly ElementV4[]; readonly streams?: RngFourStreamsStateV4 } {
  const excluded = new Set<ElementV4>(input.noImmuneElements ?? []);
  const imm1 = pickImmuneCandidateV42(input.resDelta, excluded);
  if (!imm1) return { immuneElements: Object.freeze([]), streams: input.streams };

  let wantDual = false;
  let nextStreams = input.streams;
  if (tormentTier >= 2) {
    if (typeof input.allowDualImmune === 'boolean') {
      wantDual = input.allowDualImmune;
    } else if (nextStreams) {
      const chance = input.dualImmuneChance ?? (tormentTier === 3 ? STATUS_CONSTANTS_V42.wt3DualImmuneChance : STATUS_CONSTANTS_V42.wt2DualImmuneChance);
      const rolled = rollChanceV4(nextStreams, 'encounterSpawn', chance);
      wantDual = rolled.hit;
      nextStreams = rolled.streams;
    } else {
      wantDual = tormentTier === 3;
    }
  }

  if (!wantDual) return { immuneElements: Object.freeze([imm1]), streams: nextStreams };
  excluded.add(imm1);
  const imm2 = pickImmuneCandidateV42(input.resDelta, excluded);
  return { immuneElements: Object.freeze(imm2 ? [imm1, imm2] : [imm1]), streams: nextStreams };
}

function buildResistanceResultV42(
  values: readonly number[],
  immuneElements: readonly ElementV4[],
  streams?: RngFourStreamsStateV4,
): ResolvedMonsterResistancesV42 {
  const resistances = Object.freeze([values[0], values[1], values[2], values[3], values[4], values[5]]) as Vec6;
  const resProfile = Object.freeze({
    phys: resistances[0], fire: resistances[1], cold: resistances[2],
    light: resistances[3], poison: resistances[4], magic: resistances[5],
  });
  return { resistances, resProfile, immuneElements, streams };
}

export function resolveMonsterResistancesV42(input: ResolveMonsterResistancesInputV42): ResolvedMonsterResistancesV42 {
  const tormentTier = input.tormentTier ?? 0;
  const affixRes = sumAffixResV42(input.affixIds);
  const dynRes = input.dynamicBuffRes ?? {};

  if (input.difficulty !== 'hell') {
    const base = input.difficulty === 'normal' ? 8 : 22;
    const cap = input.difficulty === 'normal' ? 70 : 88;
    const eliteBonus = input.identity === 'normal' ? 0 : 10;
    const vals = V4_ELEMENTS.map((el) => {
      const override = input.bossBaseOverrides?.[el];
      const bossResistance = override !== undefined && override > 0 && input.sourceKind === 'expedition' ? Math.round(override * 0.5) : override;
      const baseVal = bossResistance ?? (base + (input.resDelta[el] ?? 0) + eliteBonus);
      return clampNumV42(baseVal + affixRes[el] + (dynRes[el] ?? 0), -50, cap);
    });
    return buildResistanceResultV42(vals, Object.freeze([]), input.streams);
  }

  if (input.identity === 'normal') {
    const vals = V4_ELEMENTS.map((el) => clampNumV42(40 + (input.resDelta[el] ?? 0) + (dynRes[el] ?? 0), -50, 90));
    return buildResistanceResultV42(vals, Object.freeze([]), input.streams);
  }

  const isExpeditionWt0 = input.sourceKind === 'expedition' && tormentTier === 0;
  const isBossLike = input.identity === 'boss' || input.identity === 'key_boss';
  if (isExpeditionWt0 || isBossLike || input.sourceKind === 'realm') {
    const noImm = new Set<ElementV4>(input.noImmuneElements ?? []);
    const cap = isExpeditionWt0
      ? (isBossLike ? 85 : 95)
      : input.identity === 'key_boss'
        ? 95
        : isBossLike ? (tormentTier === 0 ? 90 : tormentTier === 1 ? 92 : 95) : 95;
    const allowBossTemplateImm = !isExpeditionWt0 && input.identity === 'boss' && tormentTier >= 2;
    const bossImm: ElementV4[] = [];
    const vals = V4_ELEMENTS.map((el) => {
      const overrideVal = input.bossBaseOverrides?.[el];
      if (allowBossTemplateImm && overrideVal !== undefined && overrideVal >= 100 && !noImm.has(el)) {
        bossImm.push(el);
        return clampNumV42(overrideVal, 105, 115);
      }
      const baseVal = overrideVal ?? (45 + (input.resDelta[el] ?? 0));
      const affixBonus = isBossLike && isExpeditionWt0 ? 0 : affixRes[el];
      return clampNumV42(baseVal + affixBonus + (dynRes[el] ?? 0), -50, cap);
    });
    return buildResistanceResultV42(vals, Object.freeze(bossImm), input.streams);
  }

  const { immuneElements, streams } = resolveHellEliteImmunitiesV42(input, tormentTier);
  const immSet = new Set<ElementV4>(immuneElements);
  const vals = V4_ELEMENTS.map((el) => {
    if (immSet.has(el)) {
      const boost = Math.floor(Math.max(0, input.resDelta[el] ?? 0) / 5);
      return clampNumV42(105 + boost, 105, 115);
    }
    return clampNumV42(45 + (input.resDelta[el] ?? 0) + affixRes[el] + (dynRes[el] ?? 0), -50, 95);
  });
  return buildResistanceResultV42(vals, immuneElements, streams);
}

export interface ActiveDotStateV42 {
  readonly kind: DotKindV42;
  readonly remainingFrames: number;
  readonly nextTickInFrames: number;
  readonly rawTickDamage: number;
  readonly attackerLevel: number;
  readonly sourceEnemyId: string;
}

export interface StackedDotEntryV46 {
  readonly kind: DotKindV42;
  readonly sourceEnemyId: string;
  readonly sourceName: string;
  readonly attackerLevel: number;
  readonly mountSeq: number;
  readonly rawTickDamage: number;
  readonly remainingFrames: number;
  readonly nextTickInFrames: number;
}

export interface PendingEnemyDeathEventV46 {
  readonly eventSeq: number;
  readonly kind: 'fire_enchanted_burst' | 'cold_enchanted_nova';
  readonly sourceEnemyId: string;
  readonly sourceName: string;
  readonly attackerLevel: number;
  readonly atkDmg: number;
  readonly dueFrame: number;
  readonly affixIds: readonly EnemyAffixIdV42[];
}

export interface TeleportBlinkEnemyStateV46 {
  readonly triggersUsed: number;
  readonly usedBelow50: boolean;
  readonly usedBelow25: boolean;
  readonly icdRemainingFrames: number;
  readonly ambushPending: boolean;
}

export interface EnemyStatusRuntimeStateV42 {
  readonly frame: number;
  readonly curses: Readonly<Record<CurseKindV42, number>>;
  readonly dots: Readonly<Partial<Record<DotKindV42, ActiveDotStateV42>>>;
  readonly arcaneWardTicks: number;
  readonly wardCooldownTicks: number;
  readonly electricThornsIcdByEnemyId: Readonly<Record<string, number>>;
  readonly stackedModeV46?: boolean;
  readonly nextMountSeqV46?: number;
  readonly nextDeathEventSeqV46?: number;
  readonly dotStacksV46?: readonly StackedDotEntryV46[];
  readonly mercDotStacksV46?: readonly StackedDotEntryV46[];
  readonly pendingDeathEventsV46?: readonly PendingEnemyDeathEventV46[];
  readonly leBoltIcdByEnemyIdV46?: Readonly<Record<string, number>>;
  readonly leBoltsFrameV46?: number;
  readonly leBoltsCountInFrameV46?: number;
  readonly teleportStateByEnemyIdV46?: Readonly<Record<string, TeleportBlinkEnemyStateV46>>;
}

export interface LiveEnemyStatusUnitV42 {
  readonly id: string;
  readonly name?: string;
  readonly hp: number;
  readonly maxHp?: number;
  readonly lvl?: number;
  readonly atkDmg: number;
  readonly combatRole?: MonsterRoleKeyV42;
  readonly isUber?: boolean;
  readonly isUberMephisto?: boolean;
  readonly convictionStrip?: number;
  readonly affixIds?: readonly EnemyAffixIdV42[];
  readonly cursePool?: readonly CurseKindV42[];
  readonly curseChance?: number;
  readonly dotKind?: DotKindV42;
  readonly altDotKind?: DotKindV42;
  readonly dotChance?: number;
  readonly electricThorns?: boolean;
  readonly manaBurnPct?: number;
}

export interface HeroStatusDefenseInputV42 {
  readonly uncappedResistances: Vec6;
  readonly maxResCaps?: Vec6;
  readonly armor?: number;
  readonly physDr?: number;
  readonly genericDr?: number;
  readonly basePhysVuln?: number;
  readonly dotMitigationPct?: number;
  readonly gearDotMitigationPct?: number;
  readonly masteryDotMitigationPct?: number;
  readonly buffDotMitigationPct?: number;
  readonly dotDurationRedPct?: number;
  readonly dotDurationRedByKind?: Partial<Readonly<Record<DotKindV42, number>>>;
  readonly curseResistPct?: number;
  readonly chillImmune?: boolean;
  readonly frostbiteSlowRedPct?: number;
  readonly frostbiteManaRedPct?: number;
  readonly burnArmorMeltMult?: number;
  readonly burnShieldDrainMult?: number;
  readonly maxBleedStacksDelta?: number;
  readonly bleedActionAmpImmune?: boolean;
  readonly potionPoisonPenaltyMult?: number;
  readonly manaShieldRatio?: number;
  readonly manaTacticalFloor?: number;
}

export interface HeroStatusModifiersV42 {
  readonly effectiveResistances: Vec6;
  readonly physDr: number;
  readonly physVulnerability: number;
  readonly actionFrameMult: number;
  readonly healEfficiencyMult: number;
  readonly bloodManaActive: boolean;
  readonly convictionStrip: number;
  readonly lowerResistStrip: number;
  readonly arcaneWardActive: boolean;
  readonly effectiveArmor?: number;
  readonly manaRegenMult?: number;
  readonly effectiveDotMitigation?: number;
  readonly potionHealEfficiencyMult?: number;
  readonly activeDotCounts?: Readonly<Record<DotKindV42, number>>;
}

export interface ActiveEnemyAurasV42 {
  readonly convictionStrip: number;
  readonly fanaticismSpeedMult: number;
  readonly fanaticismPhysMult: number;
  readonly hasHazardousAuraOrBoss: boolean;
}

export interface AntiAffixGambitConfigV42 {
  readonly enabled: boolean;
  readonly thresholdPct: number;
  readonly wardCooldownFrames?: number;
}

export interface DotTickEventV42 {
  readonly frame: number;
  readonly kind: DotKindV42;
  readonly element: ElementV4;
  readonly rawDamage: number;
  readonly mitigatedDamage: number;
  readonly mountSeq?: number;
  readonly sourceEnemyId?: string;
  readonly sourceName?: string;
  readonly stackScale?: number;
  readonly shieldAbsorbed?: number;
  readonly manaAbsorbed?: number;
  readonly lifeLost?: number;
}

export interface LethalStatusAttributionV46 {
  readonly frame: number;
  readonly causeKind: 'dot_tick' | 'fire_enchanted_burst' | 'cold_enchanted_nova' | 'lightning_enchanted_bolt';
  readonly dotKind?: DotKindV42;
  readonly element: ElementV4;
  readonly sourceEnemyId: string;
  readonly sourceName: string;
  readonly lifeLost: number;
}

export interface StepEnemyStatusFrameResultV42 {
  readonly state: EnemyStatusRuntimeStateV42;
  readonly heroHp: number;
  readonly heroShield?: number;
  readonly heroMana?: number;
  readonly mercHp?: number;
  readonly cleansedCurses: readonly CurseKindV42[];
  readonly cleansedDotStack?: StackedDotEntryV46 | null;
  readonly wardActivated: boolean;
  readonly dotTicks: readonly DotTickEventV42[];
  readonly lethalAttributionV46?: LethalStatusAttributionV46 | null;
  readonly modifiersUsedForDots: HeroStatusModifiersV42;
}

export interface EnemyStatusCheckpointV42 {
  readonly schema: 'enemy_status_v42';
  readonly frame: number;
  readonly curses: Record<CurseKindV42, number>;
  readonly dots: Partial<Record<DotKindV42, ActiveDotStateV42>>;
  readonly arcaneWardTicks: number;
  readonly wardCooldownTicks: number;
  readonly electricThornsIcdByEnemyId: Record<string, number>;
  readonly stackedModeV46?: boolean;
  readonly nextMountSeqV46?: number;
  readonly nextDeathEventSeqV46?: number;
  readonly dotStacksV46?: readonly StackedDotEntryV46[];
  readonly mercDotStacksV46?: readonly StackedDotEntryV46[];
  readonly pendingDeathEventsV46?: readonly PendingEnemyDeathEventV46[];
  readonly leBoltIcdByEnemyIdV46?: Record<string, number>;
  readonly leBoltsFrameV46?: number;
  readonly leBoltsCountInFrameV46?: number;
  readonly teleportStateByEnemyIdV46?: Record<string, TeleportBlinkEnemyStateV46>;
}
