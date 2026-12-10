/**
 * 环节 07：地狱高危精英词缀矩阵、红门三魔神终局事件（Uber Tristram）与地表暗黑世界事件无头引擎
 * Zero-UI Headless Core Module (`src/core/uber_affix_engine.ts`)
 *
 * 核心还原：
 * 1. 地狱金怪 3 词缀抽取与【最多双免疫上限铁律（Dual-Immunity Cap Rule）】：
 *    - 地狱金怪从 8 大经典高危词缀池抽取 3 条不重复词缀（特别快速、狂热灵气、信念灵气、闪电强化、特别诅咒、皮肤硬化、法力燃烧、传送闪烁）。
 *    - 严格执行原版 D2 1.10+ 双免疫上限：任何金怪最多拥有 2 系抗性 >= 100%（免疫）。当已有 2 系免疫时，后续加抗词缀不得令第 3 系突破 99%（截断至 95% 或跳过免疫赋予），彻底杜绝无解全免怪。
 *    - 高危组合威胁评级：自动识别【信念 + 闪电强化（信念电鬼）】、【狂热 + 特别诅咒（狂热诅咒秒杀流）】等 LETHAL_COMBO 并抛出剧场预警信号。
 * 2. 红门三魔神终局事件链（Pandemonium Event）：
 *    - 三钥收集：恐惧之钥（女伯爵）+ 憎恨之钥（召唤者）+ 毁灭之钥（尼拉塞克）。
 *    - 次级红门不重复轮转：同轮次消耗 3 组三钥依次开启【主母之巢（莉莉丝 -> 暗黑之角）】、【遗忘沙丘（超级都瑞尔 -> 巴尔之眼）】、【痛苦熔炉（超级衣卒尔 -> 墨菲斯托之脑）】。
 *    - 混沌崔斯特瑞姆（Uber Tristram）：三器官熔炼开启终极红门，同时迎战 Lv.110 超级墨菲斯托（自带 Lv.20 信念灵气，剥离玩家与米山 -125% 冰火电抗！）、超级巴尔与超级暗黑破坏神；还原魔神高频自然回血与【撕裂伤口/高频压制（Open Wounds）】断回血机制。
 *    - 必掉唯一 1×2 暗金大符【地狱火炬（Hellfire Torch）】：+3 随机主专精技能、+10~20 全属性、+10%~20% 全抗、命中触发地狱火风暴。
 * 3. 地表超级暗黑世界事件（World Event: "Diablo Walks the Earth"）：
 *    - 累积乔丹之石/世界之石裂隙共鸣度达 100% 时，当前首领变异为 Lv.110 地表超级暗黑破坏神，击败必掉唯一 1×1 暗金小符【毁灭（Annihilus）】（+1 所有技能、+10~20 属性、+10%~20% 全抗、+5%~10% 经验/MF）。
 */

export type EliteAffixId =
  | 'extra_fast'
  | 'fanaticism_aura'
  | 'conviction_aura'
  | 'lightning_enchanted'
  | 'fire_enchanted'
  | 'cursed'
  | 'stone_skin'
  | 'mana_burn'
  | 'magic_resistant'
  | 'teleportation';

export type ResistElementKey = 'physical' | 'lightning' | 'fire' | 'cold';

export type ThreatRating = 'NORMAL' | 'DANGEROUS' | 'LETHAL_COMBO';

export interface MonsterResistProfile {
  physical: number;
  lightning: number;
  fire: number;
  cold: number;
}

export interface EliteAffixDefinition {
  id: EliteAffixId;
  nameZh: string;
  shortTag: string;
  badgeColorHex: string;
  auraRingHex?: string;
  resistBonuses: Partial<MonsterResistProfile>;
  attackSpeedMult: number;
  physicalDamageMult: number;
  heroElementalResistStripPct: number; // 信念灵气剥离玩家冰火电抗（如 Lv.11 信念 = 80%，红门墨菲斯托 Lv.20 信念 = 125%）
  curseAmplifyDamageChancePct: number; // 命中触发伤害加深 (-100% 物免) 概率
  manaBurnPctOnHit: number;            // 命中燃烧法力百分比
  chargedBoltCounterDmg: number;       // 受击释放充能弹闪电反伤基数
  blinkHealThresholdPct: number;       // 低于血量百分比触发闪烁回血
}

export const ELITE_AFFIX_REGISTRY: Record<EliteAffixId, EliteAffixDefinition> = {
  extra_fast: {
    id: 'extra_fast',
    nameZh: '特别快速',
    shortTag: '极速',
    badgeColorHex: '#38bdf8',
    resistBonuses: {},
    attackSpeedMult: 1.42,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  fanaticism_aura: {
    id: 'fanaticism_aura',
    nameZh: '狂热灵气强化',
    shortTag: '狂热光环',
    badgeColorHex: '#f97316',
    auraRingHex: '#ea580c',
    resistBonuses: {},
    attackSpeedMult: 1.31,
    physicalDamageMult: 1.85,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  conviction_aura: {
    id: 'conviction_aura',
    nameZh: '信念灵气强化',
    shortTag: '信念-80%抗',
    badgeColorHex: '#4ade80',
    auraRingHex: '#22c55e',
    resistBonuses: {},
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 80,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  lightning_enchanted: {
    id: 'lightning_enchanted',
    nameZh: '闪电强化',
    shortTag: '充能弹LE',
    badgeColorHex: '#facc15',
    resistBonuses: { lightning: 75 },
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 68,
    blinkHealThresholdPct: 0,
  },
  fire_enchanted: {
    id: 'fire_enchanted',
    nameZh: '火焰强化',
    shortTag: '尸爆FE',
    badgeColorHex: '#fb7185',
    resistBonuses: { fire: 75 },
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.15,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  cursed: {
    id: 'cursed',
    nameZh: '特别诅咒',
    shortTag: '伤害加深',
    badgeColorHex: '#e879f9',
    resistBonuses: {},
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.1,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 50,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  stone_skin: {
    id: 'stone_skin',
    nameZh: '皮肤硬化',
    shortTag: '物抗+50%',
    badgeColorHex: '#a8a29e',
    resistBonuses: { physical: 50 },
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  mana_burn: {
    id: 'mana_burn',
    nameZh: '法力燃烧',
    shortTag: '燃蓝',
    badgeColorHex: '#60a5fa',
    resistBonuses: { lightning: 20 },
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 28,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  magic_resistant: {
    id: 'magic_resistant',
    nameZh: '魔法抵抗',
    shortTag: '三抗+40%',
    badgeColorHex: '#c084fc',
    resistBonuses: { lightning: 40, fire: 40, cold: 40 },
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 0,
  },
  teleportation: {
    id: 'teleportation',
    nameZh: '传送闪烁',
    shortTag: '残血闪烁',
    badgeColorHex: '#818cf8',
    resistBonuses: {},
    attackSpeedMult: 1.0,
    physicalDamageMult: 1.0,
    heroElementalResistStripPct: 0,
    curseAmplifyDamageChancePct: 0,
    manaBurnPctOnHit: 0,
    chargedBoltCounterDmg: 0,
    blinkHealThresholdPct: 45,
  },
};

export interface RolledEliteProfile {
  affixIds: EliteAffixId[];
  finalResists: MonsterResistProfile;
  immuneElements: ResistElementKey[];
  cappedThirdImmunityPrevented: boolean;
  threatRating: ThreatRating;
  comboWarningLabel?: string;
  combinedSpeedMult: number;
  combinedPhysDmgMult: number;
  heroResistStripPct: number;
  chargedBoltDmg: number;
  manaBurnPct: number;
  amplifyCurseChancePct: number;
}

/** 确定性 xorshift32 伪随机数生成器 */
export class UberDeterministicRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed | 0) !== 0 ? (seed | 0) : 0x7f4a7c15;
  }

  public nextUint32(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x >>> 0;
  }

  public nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  public nextInt(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive <= minInclusive) return minInclusive;
    const span = maxInclusive - minInclusive + 1;
    return minInclusive + (this.nextUint32() % span);
  }
}

/**
 * 统计当前抗性面板中有几系处于免疫（>= 100%）
 */
export function getImmuneElements(res: MonsterResistProfile): ResistElementKey[] {
  const keys: ResistElementKey[] = ['physical', 'lightning', 'fire', 'cold'];
  return keys.filter((k) => res[k] >= 100);
}

/**
 * 按暗黑2 1.10+ 原版【最多双免疫上限铁律】将单条精英词缀的抗性加成应用到怪物面板上：
 * - 若怪物当前免疫系数量 < 2，允许抗性正常突破 100% 成为新免疫；
 * - 若在应用同一词缀（如魔法抵抗 +40% 冰火电）过程中免疫系已满 2 系，则后续原本 < 100 的抗性最多截断至 95%，绝不产生第 3 系免疫！
 */
export function applyAffixResistsWithDualImmunityCap(
  current: MonsterResistProfile,
  bonuses: Partial<MonsterResistProfile>
): { nextResists: MonsterResistProfile; preventedThirdImmunity: boolean } {
  const next: MonsterResistProfile = { ...current };
  let prevented = false;
  const order: ResistElementKey[] = ['physical', 'lightning', 'fire', 'cold'];

  for (const elem of order) {
    const add = bonuses[elem] ?? 0;
    if (add <= 0) continue;

    const alreadyImmuneHere = next[elem] >= 100;
    const currentImmuneCount = getImmuneElements(next).length;

    if (alreadyImmuneHere) {
      next[elem] += add;
    } else if (next[elem] + add >= 100) {
      if (currentImmuneCount >= 2) {
        // 触发原版双免疫硬上限：阻止生成第 3 系免疫！
        next[elem] = Math.min(95, Math.max(next[elem], 95));
        prevented = true;
      } else {
        next[elem] += add;
      }
    } else {
      next[elem] += add;
    }
  }

  return { nextResists: next, preventedThirdImmunity: prevented };
}

/**
 * 评估金怪词缀组合的致死威胁等级
 */
export function evaluateEliteThreat(affixes: EliteAffixId[]): {
  threatRating: ThreatRating;
  comboWarningLabel?: string;
} {
  const set = new Set<EliteAffixId>(affixes);
  if (set.has('conviction_aura') && set.has('lightning_enchanted')) {
    return {
      threatRating: 'LETHAL_COMBO',
      comboWarningLabel: '极危·信念电鬼 (剥离-80%抗 + 充能弹齐射)',
    };
  }
  if (set.has('fanaticism_aura') && set.has('cursed')) {
    return {
      threatRating: 'LETHAL_COMBO',
      comboWarningLabel: '极危·狂热诅咒 (伤害加深破物免 + 狂热重击)',
    };
  }
  if (set.has('fanaticism_aura') && set.has('extra_fast')) {
    return {
      threatRating: 'LETHAL_COMBO',
      comboWarningLabel: '极危·极速狂热冲锋 (双倍攻速压迫 FHR)',
    };
  }
  if (set.has('conviction_aura') || set.has('fanaticism_aura') || (set.has('cursed') && set.has('mana_burn'))) {
    return {
      threatRating: 'DANGEROUS',
      comboWarningLabel: '高危灵气/诅咒领主',
    };
  }
  return { threatRating: 'NORMAL' };
}

/**
 * 为地狱难度金怪抽取 N 条（默认 3 条）不重复词缀，且最多包含 1 条灵气强化词缀（还原原版单光环互斥规则）
 */
export function rollHellEliteAffixes(
  baseResists: MonsterResistProfile,
  seed: number,
  affixCount = 3
): RolledEliteProfile {
  const rng = new UberDeterministicRng(seed);
  const pool: EliteAffixId[] = [
    'extra_fast',
    'fanaticism_aura',
    'conviction_aura',
    'lightning_enchanted',
    'fire_enchanted',
    'cursed',
    'stone_skin',
    'mana_burn',
    'magic_resistant',
    'teleportation',
  ];

  const picked: EliteAffixId[] = [];
  let hasAura = false;

  while (picked.length < affixCount && pool.length > 0) {
    const idx = rng.nextInt(0, pool.length - 1);
    const candidate = pool.splice(idx, 1)[0]!;
    const isAura = candidate === 'fanaticism_aura' || candidate === 'conviction_aura';
    if (isAura && hasAura) {
      continue; // 原版同一只金怪自身只携带一种灵气强化
    }
    if (isAura) hasAura = true;
    picked.push(candidate);
  }

  let resists: MonsterResistProfile = { ...baseResists };
  let cappedThird = false;
  let speedMult = 1.0;
  let physMult = 1.0;
  let stripPct = 0;
  let boltDmg = 0;
  let burnPct = 0;
  let ampChance = 0;

  for (const id of picked) {
    const def = ELITE_AFFIX_REGISTRY[id];
    const resStep = applyAffixResistsWithDualImmunityCap(resists, def.resistBonuses);
    resists = resStep.nextResists;
    if (resStep.preventedThirdImmunity) cappedThird = true;

    speedMult *= def.attackSpeedMult;
    physMult *= def.physicalDamageMult;
    stripPct = Math.max(stripPct, def.heroElementalResistStripPct);
    boltDmg += def.chargedBoltCounterDmg;
    burnPct = Math.max(burnPct, def.manaBurnPctOnHit);
    ampChance = Math.max(ampChance, def.curseAmplifyDamageChancePct);
  }

  // 双强化（MSLE / FE+LE）充能弹增幅但设安全上限
  if (picked.includes('lightning_enchanted') && picked.includes('fire_enchanted')) {
    boltDmg = Math.round(boltDmg * 1.35);
  }

  const threat = evaluateEliteThreat(picked);
  return {
    affixIds: picked,
    finalResists: resists,
    immuneElements: getImmuneElements(resists),
    cappedThirdImmunityPrevented: cappedThird,
    threatRating: threat.threatRating,
    comboWarningLabel: threat.comboWarningLabel,
    combinedSpeedMult: Number(speedMult.toFixed(3)),
    combinedPhysDmgMult: Number(physMult.toFixed(3)),
    heroResistStripPct: stripPct,
    chargedBoltDmg: boltDmg,
    manaBurnPct: burnPct,
    amplifyCurseChancePct: ampChance,
  };
}

// ============================================================================
// 红门三魔神终局攻坚（Pandemonium Event）与地表超级暗黑（World Event）
// ============================================================================

export type PandemoniumKeyId = 'key_of_terror' | 'key_of_hate' | 'key_of_destruction';
export type PandemoniumOrganId = 'diablos_horn' | 'baals_eye' | 'mephistos_brain';
export type MiniUberPortalId = 'matrons_den' | 'forgotten_sands' | 'furnace_of_pain';

export interface PandemoniumInventoryState {
  keys: Record<PandemoniumKeyId, number>;
  organs: Record<PandemoniumOrganId, number>;
  openedMiniPortalsInCycle: MiniUberPortalId[];
  worldEventProgressPct: number; // 0..100%，满 100% 触发“暗黑破坏神出现在地表上了！”
  ubersSlainCount: number;
  dcloneSlainCount: number;
}

export interface UberBossCombatSpec {
  bossId: string;
  nameZh: string;
  level: number;
  maxHp: number;
  resists: MonsterResistProfile;
  convictionStripPct: number;     // 超级墨菲斯托 Lv.20 信念 = 125%
  regenPerTick: number;           // 魔神每帧（40ms）恐怖自愈量，需撕裂伤口/毒素/高频压制中断
  attackFrames: number;
  minDmg: number;
  maxDmg: number;
  dropsOrgan?: PandemoniumOrganId;
}

export const MINI_UBER_PORTAL_SPECS: Record<
  MiniUberPortalId,
  { portalId: MiniUberPortalId; portalNameZh: string; boss: UberBossCombatSpec }
> = {
  matrons_den: {
    portalId: 'matrons_den',
    portalNameZh: '主母之巢 (Matron\'s Den)',
    boss: {
      bossId: 'uber_lilith',
      nameZh: '痛苦主母·莉莉丝 (次级红门魔神)',
      level: 110,
      maxHp: 58000,
      resists: { physical: 40, lightning: 75, fire: 75, cold: 75 },
      convictionStripPct: 0,
      regenPerTick: 65,
      attackFrames: 13,
      minDmg: 260,
      maxDmg: 430,
      dropsOrgan: 'diablos_horn',
    },
  },
  forgotten_sands: {
    portalId: 'forgotten_sands',
    portalNameZh: '遗忘沙丘 (Forgotten Sands)',
    boss: {
      bossId: 'uber_duriel',
      nameZh: '痛苦之王·超级都瑞尔 (神圣冰冻)',
      level: 110,
      maxHp: 62000,
      resists: { physical: 50, lightning: 75, fire: 75, cold: 95 },
      convictionStripPct: 0,
      regenPerTick: 70,
      attackFrames: 14,
      minDmg: 250,
      maxDmg: 410,
      dropsOrgan: 'baals_eye',
    },
  },
  furnace_of_pain: {
    portalId: 'furnace_of_pain',
    portalNameZh: '痛苦熔炉 (Furnace of Pain)',
    boss: {
      bossId: 'uber_izual',
      nameZh: '堕落天使·超级衣卒尔',
      level: 110,
      maxHp: 60000,
      resists: { physical: 35, lightning: 80, fire: 75, cold: 110 },
      convictionStripPct: 0,
      regenPerTick: 68,
      attackFrames: 15,
      minDmg: 240,
      maxDmg: 400,
      dropsOrgan: 'mephistos_brain',
    },
  },
};

export const UBER_TRISTRAM_TRIO_SPECS: UberBossCombatSpec[] = [
  {
    bossId: 'uber_mephisto',
    nameZh: '超级墨菲斯托 (Lv.20信念 · -125%敌抗)',
    level: 110,
    maxHp: 76000,
    resists: { physical: 25, lightning: 110, fire: 75, cold: 75 },
    convictionStripPct: 125,
    regenPerTick: 95,
    attackFrames: 14,
    minDmg: 295,
    maxDmg: 485,
  },
  {
    bossId: 'uber_baal',
    nameZh: '超级巴尔 (燃蓝幽灵吐息)',
    level: 110,
    maxHp: 82000,
    resists: { physical: 50, lightning: 75, fire: 75, cold: 115 },
    convictionStripPct: 0,
    regenPerTick: 105,
    attackFrames: 16,
    minDmg: 270,
    maxDmg: 455,
  },
  {
    bossId: 'uber_diablo_pandemonium',
    nameZh: '混沌超级暗黑破坏神 (地狱红电)',
    level: 110,
    maxHp: 86000,
    resists: { physical: 50, lightning: 75, fire: 110, cold: 75 },
    convictionStripPct: 0,
    regenPerTick: 110,
    attackFrames: 15,
    minDmg: 300,
    maxDmg: 495,
  },
];

export const WORLD_EVENT_DCLONE_SPEC: UberBossCombatSpec = {
  bossId: 'uber_diablo_clone',
  nameZh: '地表超级暗黑破坏神 (Diablo Clone)',
  level: 110,
  maxHp: 78000,
  resists: { physical: 50, lightning: 95, fire: 95, cold: 95 },
  convictionStripPct: 0,
  regenPerTick: 90,
  attackFrames: 14,
  minDmg: 280,
  maxDmg: 465,
};

export type TorchMasteryClassId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin';

export interface RolledHellfireTorch {
  charmUid: string;
  displayName: string;
  width: 1;
  height: 2;
  uniqueGroup: 'torch';
  masteryClass: TorchMasteryClassId;
  masteryNameZh: string;
  plusClassSkills: 3;
  allAttributes: number; // 10..20
  allResistPct: number;  // 10..20
  firestormProcChancePct: 5;
  perfectionPct: number; // 0..100%（20/20 = 100% 满变火炬）
}

export interface RolledAnnihilus {
  charmUid: string;
  displayName: string;
  width: 1;
  height: 1;
  uniqueGroup: 'anni';
  plusAllSkills: 1;
  allAttributes: number; // 10..20
  allResistPct: number;  // 10..20
  expAndMfBonusPct: number; // 5..10
  perfectionPct: number; // 0..100%（20/20/10 = 100% 满变毁灭）
}

export function createInitialPandemoniumState(): PandemoniumInventoryState {
  return {
    keys: {
      key_of_terror: 1,
      key_of_hate: 1,
      key_of_destruction: 1,
    },
    organs: {
      diablos_horn: 0,
      baals_eye: 0,
      mephistos_brain: 0,
    },
    openedMiniPortalsInCycle: [],
    worldEventProgressPct: 40,
    ubersSlainCount: 0,
    dcloneSlainCount: 0,
  };
}

/**
 * 消耗恐惧/憎恨/毁灭之钥各 1 把，按同轮次绝不重复规则开启下一扇次级红门
 */
export function transmuteKeysToMiniUberPortal(
  state: PandemoniumInventoryState,
  seed: number
): {
  ok: boolean;
  reason?: string;
  nextState: PandemoniumInventoryState;
  openedPortal?: { portalId: MiniUberPortalId; portalNameZh: string; boss: UberBossCombatSpec };
} {
  if (
    state.keys.key_of_terror < 1 ||
    state.keys.key_of_hate < 1 ||
    state.keys.key_of_destruction < 1
  ) {
    return {
      ok: false,
      reason: '钥匙不足：开启次级红门需同时消耗【恐惧之钥 ×1 + 憎恨之钥 ×1 + 毁灭之钥 ×1】',
      nextState: state,
    };
  }

  const allPortals: MiniUberPortalId[] = ['matrons_den', 'forgotten_sands', 'furnace_of_pain'];
  let cycle = [...state.openedMiniPortalsInCycle];
  if (cycle.length >= 3) {
    cycle = [];
  }
  const remaining = allPortals.filter((p) => !cycle.includes(p));
  const rng = new UberDeterministicRng(seed);
  const pickedId = remaining[rng.nextInt(0, remaining.length - 1)]!;
  cycle.push(pickedId);

  const nextState: PandemoniumInventoryState = {
    ...state,
    keys: {
      key_of_terror: state.keys.key_of_terror - 1,
      key_of_hate: state.keys.key_of_hate - 1,
      key_of_destruction: state.keys.key_of_destruction - 1,
    },
    organs: { ...state.organs },
    openedMiniPortalsInCycle: cycle,
  };

  return {
    ok: true,
    nextState,
    openedPortal: MINI_UBER_PORTAL_SPECS[pickedId],
  };
}

/**
 * 消耗暗黑之角 + 巴尔之眼 + 墨菲斯托之脑，开启混沌崔斯特瑞姆终极红门
 */
export function transmuteOrgansToUberTristram(
  state: PandemoniumInventoryState
): {
  ok: boolean;
  reason?: string;
  nextState: PandemoniumInventoryState;
  trioBosses?: UberBossCombatSpec[];
} {
  if (
    state.organs.diablos_horn < 1 ||
    state.organs.baals_eye < 1 ||
    state.organs.mephistos_brain < 1
  ) {
    return {
      ok: false,
      reason: '魔神器官不足：开启混沌崔斯特瑞姆需【暗黑破坏神之角 ×1 + 巴尔之眼 ×1 + 墨菲斯托之脑 ×1】',
      nextState: state,
    };
  }

  const nextState: PandemoniumInventoryState = {
    ...state,
    keys: { ...state.keys },
    organs: {
      diablos_horn: state.organs.diablos_horn - 1,
      baals_eye: state.organs.baals_eye - 1,
      mephistos_brain: state.organs.mephistos_brain - 1,
    },
    openedMiniPortalsInCycle: [],
  };

  return {
    ok: true,
    nextState,
    trioBosses: UBER_TRISTRAM_TRIO_SPECS.map((b) => ({ ...b, resists: { ...b.resists } })),
  };
}

/**
 * 计算红门魔神单帧回血与撕裂伤口（Open Wounds）/ 持续压制效果：
 * - 若 openWoundsRemainingTicks > 0，不仅完全阻断魔神恐怖自愈，还每帧造成固定流血真实伤害！
 */
export function stepUberBossRegenAndOpenWounds(
  currentHp: number,
  maxHp: number,
  regenPerTick: number,
  openWoundsRemainingTicks: number
): { nextHp: number; nextOpenWoundsTicks: number; regenSuppressed: boolean } {
  if (currentHp <= 0) {
    return { nextHp: 0, nextOpenWoundsTicks: 0, regenSuppressed: true };
  }
  if (openWoundsRemainingTicks > 0) {
    const bleedPerTick = 28;
    return {
      nextHp: Math.max(1, currentHp - bleedPerTick),
      nextOpenWoundsTicks: openWoundsRemainingTicks - 1,
      regenSuppressed: true,
    };
  }
  return {
    nextHp: Math.min(maxHp, currentHp + regenPerTick),
    nextOpenWoundsTicks: 0,
    regenSuppressed: false,
  };
}

const MASTERY_NAMES_ZH: Record<TorchMasteryClassId, string> = {
  storm_sorcery: '雷暴元素',
  necrotic_artifice: '死灵构装',
  horadric_arcanist: '秘术学者',
  zealot_penitent: '苦修狂战',
  holy_crusader: '圣盾祝锤',
  shadow_assassin: '影武陷阱',
};

/**
 * 讨伐混沌崔斯特瑞姆三魔神后生成 1×2 地狱火炬（10..20 全属性 / 10..20 全抗）
 */
export function rollHellfireTorch(seed: number, charmUid: string): RolledHellfireTorch {
  const rng = new UberDeterministicRng(seed);
  const classes: TorchMasteryClassId[] = [
    'storm_sorcery',
    'necrotic_artifice',
    'horadric_arcanist',
    'zealot_penitent',
    'holy_crusader',
    'shadow_assassin',
  ];
  const masteryClass = classes[rng.nextInt(0, classes.length - 1)]!;
  const allAttributes = rng.nextInt(10, 20);
  const allResistPct = rng.nextInt(10, 20);
  const perfectionPct = Math.round(((allAttributes - 10 + (allResistPct - 10)) / 20) * 100);
  const mName = MASTERY_NAMES_ZH[masteryClass];
  const isPerfect = allAttributes === 20 && allResistPct === 20;

  return {
    charmUid,
    displayName: `地狱火炬 [${mName} +3 · ${allAttributes}/${allResistPct}${isPerfect ? ' ★满变' : ''}]`,
    width: 1,
    height: 2,
    uniqueGroup: 'torch',
    masteryClass,
    masteryNameZh: mName,
    plusClassSkills: 3,
    allAttributes,
    allResistPct,
    firestormProcChancePct: 5,
    perfectionPct,
  };
}

/**
 * 击败地表超级暗黑破坏神后生成 1×1 毁灭小护身符（10..20 全属性 / 10..20 全抗 / 5..10% 经验与寻魔）
 */
export function rollAnnihilus(seed: number, charmUid: string): RolledAnnihilus {
  const rng = new UberDeterministicRng(seed);
  const allAttributes = rng.nextInt(10, 20);
  const allResistPct = rng.nextInt(10, 20);
  const expAndMfBonusPct = rng.nextInt(5, 10);
  const perfectionPct = Math.round(
    ((allAttributes - 10 + (allResistPct - 10) + (expAndMfBonusPct - 5)) / 25) * 100
  );
  const isPerfect = allAttributes === 20 && allResistPct === 20 && expAndMfBonusPct === 10;

  return {
    charmUid,
    displayName: `毁灭小符 [+1全技 · ${allAttributes}/${allResistPct}/${expAndMfBonusPct}${isPerfect ? ' ★满变' : ''}]`,
    width: 1,
    height: 1,
    uniqueGroup: 'anni',
    plusAllSkills: 1,
    allAttributes,
    allResistPct,
    expAndMfBonusPct,
    perfectionPct,
  };
}