/**
 * 暗黑破坏神2（Diablo II 1.10+）风格文字肉鸽挂机核心装备引擎
 * 包含：
 * 1. 可复现种子伪随机数生成器（Mulberry32 PRNG，支持离线推演与防作弊校验）
 * 2. TC（Treasure Class）财宝阶层递归抽取与 Players X / 肉鸽词缀 NoDrop 动态折算
 * 3. MF（Magic Find）非线性递减染色判定与暗金/套装降级补偿（3倍耐久亮金 / 2倍耐久蓝装）
 * 4. 物品等级（ilvl）-> 词缀等级（alvl）非线性公式（含头环 magic_lvl 与精英高 qlvl 跃迁）
 * 5. 前缀/后缀权重抽取、同组词缀互斥（AffixGroup）与无形（Ethereal）/打孔判定
 * 6. 符文之语（Runeword）严格四重校验（灰色底材、精确孔数、底材子类型、顺序匹配）与三态插槽属性合成
 */

// ============================================================================
// 1. 基础枚举与核心数据结构定义
// ============================================================================

/** 物品大类 */
export type ItemMajorCategory = 'weapon' | 'armor' | 'misc' | 'rune' | 'gem' | 'jewel';

/** 底材子类型（决定词缀生成范围与符文之语适用范围） */
export type ItemSubType =
  | 'sword'
  | 'axe'
  | 'mace'
  | 'polearm'      // 长柄武器（眼光、无限适用）
  | 'spear'        // 长矛（注意：原版长矛不可做眼光/无限）
  | 'bow'
  | 'staff'
  | 'wand'
  | 'scepter'
  | 'helm'
  | 'circlet'      // 头环类（具备 magicLvl 特权）
  | 'body_armor'   // 胸甲（谜团、刚毅适用）
  | 'shield'       // 盾牌（精神、凤凰适用）
  | 'paladin_shield'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring'
  | 'grand_charm'
  | 'small_charm'
  | 'rune'
  | 'gem'
  | 'scroll';

/** 装备成色（严格遵循暗黑2染色层级） */
export type ItemQuality =
  | 'low_quality'  // 劣质/碎裂（灰色）
  | 'normal'       // 普通（白色，有孔或无形时显示灰色，可做符文之语）
  | 'superior'     // 超强（白色/灰色，附带 +5%~15% 增强防御/伤害，可做符文之语）
  | 'magic'        // 魔法（蓝色，1~2词缀，不可做符文之语）
  | 'rare'         // 稀有（亮金黄色，3~6词缀，不可做符文之语）
  | 'crafted'      // 手工（橙色，固定配方词缀 + 1~4随机词缀）
  | 'set'          // 套装（绿色）
  | 'unique';      // 暗金（茶金色）

/** 插槽生效部位三态（同一颗符文镶在武器、头甲、盾牌上属性完全不同） */
export type SocketSlotContext = 'weapon' | 'armor_helm' | 'shield';

/** 属性词条标识符 */
export type StatKey =
  | 'enhanced_damage_pct'     // +% 增强伤害 (ED)
  | 'enhanced_defense_pct'    // +% 增强防御
  | 'flat_defense'            // + 防御
  | 'min_damage'              // + 最小伤害
  | 'max_damage'              // + 最大伤害
  | 'all_skills'              // + 所有技能等级
  | 'sorceress_skills'        // + 法师技能等级
  | 'paladin_skills'          // + 圣骑士技能等级
  | 'faster_cast_rate'        // +% 快速施法速度 (FCR)
  | 'increased_attack_speed'  // +% 攻击速度 (IAS)
  | 'faster_hit_recovery'     // +% 快速打击恢复 (FHR)
  | 'faster_run_walk'         // +% 高速跑步/行走 (FRW)
  | 'all_resistances'         // + 所有抗性
  | 'fire_resist'             // +% 火焰抗性
  | 'cold_resist'             // +% 冰冷抗性
  | 'lightning_resist'        // +% 闪电抗性
  | 'poison_resist'           // +% 毒素抗性
  | 'magic_find'              // +% 更佳机会取得魔法装备 (MF)
  | 'damage_reduced_pct'      // 伤害减少 % (物免 DR%)
  | 'max_life'                // + 生命
  | 'max_mana'                // + 法力
  | 'strength'                // + 力量
  | 'vitality'                // + 体力
  | 'teleport_oskill'         // +1 传送（跨职业技能 Oskill，如谜团）
  | 'conviction_aura_lvl'     // 装备时赋予 X 级信念灵气（如无限）
  | 'meditation_aura_lvl'     // 装备时赋予 X 级冥思灵气（如眼光）
  | 'enemy_light_res_pierce'  // -% 敌人闪电抗性
  | 'crushing_blow_pct'       // +% 压碎性打击 (CB)
  | 'indestructible';         // 无法破坏

/** 属性随机区间模板 */
export interface StatModifierTemplate {
  stat: StatKey;
  min: number;
  max: number;
}

/** 实例化的固定属性词条 */
export interface RolledStatModifier {
  stat: StatKey;
  value: number;
  /** 来源标记，便于 UI 分组渲染与重算 */
  source: 'base_superior' | 'affix' | 'unique_set' | 'socketable' | 'runeword';
}

/** 底材静态配置表结构（对应 Armor.txt / Weapons.txt / Misc.txt） */
export interface BaseItemDef {
  id: string;
  name: string;
  category: ItemMajorCategory;
  subType: ItemSubType;
  /** 底材品质等级 qlvl（决定能否从特定 TC 产出、alvl 折算及暗金基础门槛） */
  qlvl: number;
  /** 魔法等级 magic_lvl（普通装备为 0；头环=3，宝冠=8，权冠=18，法杖=1） */
  magicLvl: number;
  /** 装备需求等级 */
  reqLevel: number;
  /** 装备需求力量 */
  reqStr?: number;
  /** 基础防御区间（防具专用） */
  baseDefense?: [number, number];
  /** 基础单手/双手伤害区间（武器专用） */
  baseDamage?: [number, number];
  /** 基础耐久度（0 表示无耐久，如幻化之刃或护身符） */
  baseDurability: number;
  /**
   * 按 ilvl 分段的最大孔数上限：[ilvl 1~25, ilvl 26~40, ilvl 41+]
   * 例如水晶剑为 [3, 4, 6]，君主盾为 [3, 4, 4]，护身符为 [0, 0, 0]
   */
  maxSocketsByIlvl: [number, number, number];
  /** 是否允许生成无形（Ethereal）状态 */
  canBeEthereal: boolean;
  /** 是否仅能为魔法或更高品质（如戒指、项链、护身符不能出白色普通底材） */
  magicOnly?: boolean;
  /** 若该物品自身是镶嵌物（符文/宝石），定义其三态插槽属性 */
  socketEffects?: Record<SocketSlotContext, StatModifierTemplate[]>;
}

/** TC 财宝阶层节点条目 */
export interface TreasureClassEntry {
  targetId: string;
  isTc: boolean;
  weight: number;
}

/** TC 财宝阶层静态配置（对应 TreasureClassEx.txt） */
export interface TreasureClassDef {
  id: string;
  group?: string;
  level?: number;
  picks: number;
  noDrop: number;
  qualityFactors: {
    unique: number;
    set: number;
    rare: number;
    magic: number;
  };
  entries: TreasureClassEntry[];
}

/** 魔法/亮金词缀静态配置（对应 MagicPrefix.txt / MagicSuffix.txt） */
export interface AffixDef {
  id: string;
  slot: 'prefix' | 'suffix';
  name: string;
  groupId: string;
  spawnAlvl: number;
  maxAlvl?: number;
  reqLevel: number;
  weight: number;
  allowedSubTypes: ItemSubType[];
  magicOnly: boolean;
  modifiers: StatModifierTemplate[];
}

/** 暗金或套装模板定义（对应 UniqueItems.txt / SetItems.txt） */
export interface UniqueOrSetDef {
  id: string;
  name: string;
  quality: 'unique' | 'set';
  baseItemId: string;
  qlvl: number;
  reqLevel: number;
  weight: number;
  etherealRule?: 'always' | 'never' | 'normal_chance';
  modifiers: StatModifierTemplate[];
}

/** 符文之语配方定义（对应 Runes.txt） */
export interface RunewordDef {
  id: string;
  name: string;
  allowedSubTypes: ItemSubType[];
  runeSequence: string[];
  modifiers: StatModifierTemplate[];
}

/** 最终生成的装备实例（可直接序列化存入 IndexedDB） */
export interface ItemInstance {
  uid: string;
  baseId: string;
  displayName: string;
  quality: ItemQuality;
  ilvl: number;
  alvl: number;
  identified: boolean;
  ethereal: boolean;
  defense?: number;
  weaponDamage?: [number, number];
  maxDurability: number;
  sockets: number;
  socketedItems: ItemInstance[];
  affixIds: string[];
  uniqueOrSetId?: string;
  activeRunewordId?: string;
  modifiers: RolledStatModifier[];
}

/** 单次掉落上下文参数 */
export interface DropContext {
  monsterLevel: number;
  playerMf: number;
  partyFactor: number;
  droppedUniquesInRun: Set<string>;
}

/** 静态配置数据库注册表 */
export interface GameDataRegistry {
  bases: Map<string, BaseItemDef>;
  treasureClasses: Map<string, TreasureClassDef>;
  affixes: AffixDef[];
  uniquesAndSets: UniqueOrSetDef[];
  runewords: RunewordDef[];
}

// ============================================================================
// 2. 确定性伪随机数生成器（Mulberry32 PRNG）
// ============================================================================

export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  pickWeighted<T>(items: T[], getWeight: (item: T) => number): T | undefined {
    let total = 0;
    for (const item of items) {
      total += Math.max(0, getWeight(item));
    }
    if (total <= 0) return undefined;

    let roll = this.nextFloat() * total;
    for (const item of items) {
      const w = Math.max(0, getWeight(item));
      if (w <= 0) continue;
      if (roll < w) return item;
      roll -= w;
    }
    return items[items.length - 1];
  }

  nextUid(prefix = 'itm'): string {
    const a = this.nextInt(0x100000, 0xffffff).toString(16);
    const b = this.nextInt(0x100000, 0xffffff).toString(16);
    return `${prefix}_${a}${b}`;
  }
}

// ============================================================================
// 3. 暗黑2核心数学公式实现（NoDrop、MF递减、ilvl -> alvl）
// ============================================================================

export function calculateEffectiveNoDrop(
  rawNoDrop: number,
  dropWeightSum: number,
  partyFactor: number
): number {
  if (rawNoDrop <= 0 || dropWeightSum <= 0) return 0;
  const n = Math.max(1, Math.floor(partyFactor));
  if (n === 1) return rawNoDrop;

  const baseProb = rawNoDrop / (rawNoDrop + dropWeightSum);
  const scaledProb = Math.pow(baseProb, n);
  return Math.floor(dropWeightSum * (scaledProb / (1 - scaledProb)));
}

export function calculateEffectiveMf(
  rawMf: number,
  targetQuality: 'unique' | 'set' | 'rare' | 'magic'
): number {
  if (rawMf <= 10) return Math.max(0, rawMf);
  if (targetQuality === 'magic') return rawMf;

  const factorMap: Record<'unique' | 'set' | 'rare', number> = {
    unique: 250,
    set: 500,
    rare: 600,
  };
  const factor = factorMap[targetQuality];
  return Math.floor((rawMf * factor) / (rawMf + factor));
}

export function calculateAffixLevel(ilvl: number, base: BaseItemDef): number {
  const clampedIlvl = Math.max(1, Math.min(99, Math.floor(ilvl)));
  const effectiveIlvl = Math.max(clampedIlvl, base.qlvl);

  let alvl: number;
  if (base.magicLvl > 0) {
    alvl = effectiveIlvl + base.magicLvl;
  } else {
    const halfQlvl = Math.floor(base.qlvl / 2);
    if (effectiveIlvl < 99 - halfQlvl) {
      alvl = effectiveIlvl - halfQlvl;
    } else {
      alvl = 2 * effectiveIlvl - 99;
    }
  }
  return Math.max(1, Math.min(99, alvl));
}

export function getMaxSocketsForBase(ilvl: number, base: BaseItemDef): number {
  if (ilvl <= 25) return base.maxSocketsByIlvl[0];
  if (ilvl <= 40) return base.maxSocketsByIlvl[1];
  return base.maxSocketsByIlvl[2];
}

// ============================================================================
// 4. TC 财宝阶层递归抽取、染色与词缀生成核心引擎
// ============================================================================

export class Diablo2LootEngine {
  private readonly registry: GameDataRegistry;
  constructor(registry: GameDataRegistry) { this.registry = registry; }

  public rollTreasureClass(
    tcId: string,
    ctx: DropContext,
    rng: SeededRng
  ): ItemInstance[] {
    const baseDrops: Array<{ base: BaseItemDef; tcQualityFactors: TreasureClassDef['qualityFactors'] }> = [];
    this.resolveTcRecursive(tcId, ctx, rng, baseDrops, 6);

    const results: ItemInstance[] = [];
    for (const drop of baseDrops) {
      const item = this.instantiateDroppedItem(drop.base, drop.tcQualityFactors, ctx, rng);
      results.push(item);
    }
    return results;
  }

  private resolveTcRecursive(
    tcId: string,
    ctx: DropContext,
    rng: SeededRng,
    outDrops: Array<{ base: BaseItemDef; tcQualityFactors: TreasureClassDef['qualityFactors'] }>,
    maxItemsCap: number
  ): void {
    if (outDrops.length >= maxItemsCap) return;
    const tc = this.registry.treasureClasses.get(tcId);
    if (!tc || tc.entries.length === 0) return;

    if (tc.picks < 0) {
      const limit = Math.min(Math.abs(tc.picks), tc.entries.length);
      for (let i = 0; i < limit && outDrops.length < maxItemsCap; i++) {
        const entry = tc.entries[i];
        this.handleTcEntry(entry, tc.qualityFactors, ctx, rng, outDrops, maxItemsCap);
      }
      return;
    }

    const dropSum = tc.entries.reduce((acc, e) => acc + e.weight, 0);
    const effNoDrop = calculateEffectiveNoDrop(tc.noDrop, dropSum, ctx.partyFactor);
    const totalWeight = dropSum + effNoDrop;

    for (let p = 0; p < tc.picks && outDrops.length < maxItemsCap; p++) {
      if (totalWeight <= 0) break;
      const roll = rng.nextFloat() * totalWeight;
      if (roll < effNoDrop) continue;

      let cursor = roll - effNoDrop;
      for (const entry of tc.entries) {
        if (cursor < entry.weight) {
          this.handleTcEntry(entry, tc.qualityFactors, ctx, rng, outDrops, maxItemsCap);
          break;
        }
        cursor -= entry.weight;
      }
    }
  }

  private handleTcEntry(
    entry: TreasureClassEntry,
    parentFactors: TreasureClassDef['qualityFactors'],
    ctx: DropContext,
    rng: SeededRng,
    outDrops: Array<{ base: BaseItemDef; tcQualityFactors: TreasureClassDef['qualityFactors'] }>,
    maxItemsCap: number
  ): void {
    if (entry.isTc) {
      this.resolveTcRecursive(entry.targetId, ctx, rng, outDrops, maxItemsCap);
    } else {
      const base = this.registry.bases.get(entry.targetId);
      if (base) {
        outDrops.push({ base, tcQualityFactors: parentFactors });
      }
    }
  }

  public instantiateDroppedItem(
    base: BaseItemDef,
    tcFactors: TreasureClassDef['qualityFactors'],
    ctx: DropContext,
    rng: SeededRng
  ): ItemInstance {
    const ilvl = Math.max(1, Math.min(99, ctx.monsterLevel));
    const alvl = calculateAffixLevel(ilvl, base);

    if (base.category === 'rune' || base.category === 'gem' || base.category === 'misc') {
      return {
        uid: rng.nextUid(base.category),
        baseId: base.id,
        displayName: base.name,
        quality: 'normal',
        ilvl,
        alvl,
        identified: true,
        ethereal: false,
        maxDurability: 0,
        sockets: 0,
        socketedItems: [],
        affixIds: [],
        modifiers: [],
      };
    }

    let rolledQuality = this.rollItemQuality(base, ilvl, tcFactors, ctx.playerMf, rng);
    let durabilityMultiplier = 1;
    let chosenTemplate: UniqueOrSetDef | undefined;

    if (rolledQuality === 'unique') {
      const candidates = this.registry.uniquesAndSets.filter(
        (u) =>
          u.quality === 'unique' &&
          u.baseItemId === base.id &&
          u.qlvl <= ilvl &&
          !ctx.droppedUniquesInRun.has(u.id)
      );
      chosenTemplate = rng.pickWeighted(candidates, (u) => u.weight);
      if (chosenTemplate) {
        ctx.droppedUniquesInRun.add(chosenTemplate.id);
      } else {
        rolledQuality = 'rare';
        durabilityMultiplier = 3;
      }
    }

    if (rolledQuality === 'set') {
      const candidates = this.registry.uniquesAndSets.filter(
        (s) => s.quality === 'set' && s.baseItemId === base.id && s.qlvl <= ilvl
      );
      chosenTemplate = rng.pickWeighted(candidates, (s) => s.weight);
      if (!chosenTemplate) {
        rolledQuality = 'magic';
        durabilityMultiplier = 2;
      }
    }

    if (base.magicOnly && (rolledQuality === 'normal' || rolledQuality === 'superior' || rolledQuality === 'low_quality')) {
      rolledQuality = 'magic';
    }

    let ethereal = false;
    if (base.canBeEthereal && rolledQuality !== 'set') {
      if (rolledQuality === 'unique' && chosenTemplate) {
        if (chosenTemplate.etherealRule === 'always') {
          ethereal = true;
        } else if (chosenTemplate.etherealRule === 'never') {
          ethereal = false;
        } else {
          const hasIndestructible = chosenTemplate.modifiers.some((m) => m.stat === 'indestructible');
          ethereal = hasIndestructible ? false : rng.nextFloat() < 0.05;
        }
      } else {
        ethereal = rng.nextFloat() < 0.05;
      }
    }

    const modifiers: RolledStatModifier[] = [];
    const affixIds: string[] = [];
    let displayName = base.name;

    if ((rolledQuality === 'unique' || rolledQuality === 'set') && chosenTemplate) {
      displayName = chosenTemplate.name;
      for (const mod of chosenTemplate.modifiers) {
        modifiers.push({
          stat: mod.stat,
          value: rng.nextInt(mod.min, mod.max),
          source: 'unique_set',
        });
      }
    } else if (rolledQuality === 'magic') {
      const rolledAffixes = this.rollMagicAffixes(base, alvl, rng);
      let prefixName = '';
      let suffixName = '';
      for (const afx of rolledAffixes) {
        affixIds.push(afx.id);
        if (afx.slot === 'prefix') prefixName = afx.name;
        else suffixName = afx.name;
        for (const mod of afx.modifiers) {
          modifiers.push({
            stat: mod.stat,
            value: rng.nextInt(mod.min, mod.max),
            source: 'affix',
          });
        }
      }
      displayName = `${prefixName}${base.name}${suffixName ? '·' + suffixName : ''}`;
    } else if (rolledQuality === 'rare') {
      const rolledAffixes = this.rollRareAffixes(base, alvl, rng);
      for (const afx of rolledAffixes) {
        affixIds.push(afx.id);
        for (const mod of afx.modifiers) {
          modifiers.push({
            stat: mod.stat,
            value: rng.nextInt(mod.min, mod.max),
            source: 'affix',
          });
        }
      }
      displayName = this.generateRareTitle(rng) + ' ' + base.name;
    } else if (rolledQuality === 'superior') {
      displayName = `超强的 ${base.name}`;
      const edBonus = rng.nextInt(5, 15);
      modifiers.push({
        stat: base.category === 'armor' ? 'enhanced_defense_pct' : 'enhanced_damage_pct',
        value: edBonus,
        source: 'base_superior',
      });
    } else if (rolledQuality === 'low_quality') {
      displayName = `碎裂的 ${base.name}`;
    }

    let defense: number | undefined;
    if (base.baseDefense) {
      const hasEdOnArmor = modifiers.some((m) => m.stat === 'enhanced_defense_pct');
      let rawDef = hasEdOnArmor
        ? base.baseDefense[1] + 1
        : rng.nextInt(base.baseDefense[0], base.baseDefense[1]);
      if (ethereal) rawDef = Math.floor(rawDef * 1.5);
      const totalEdPct = modifiers
        .filter((m) => m.stat === 'enhanced_defense_pct')
        .reduce((sum, m) => sum + m.value, 0);
      const flatDef = modifiers
        .filter((m) => m.stat === 'flat_defense')
        .reduce((sum, m) => sum + m.value, 0);
      defense = Math.floor((rawDef * (100 + totalEdPct)) / 100) + flatDef;
    }

    let weaponDamage: [number, number] | undefined;
    if (base.baseDamage) {
      let [minD, maxD] = base.baseDamage;
      if (ethereal) {
        minD = Math.floor(minD * 1.5);
        maxD = Math.floor(maxD * 1.5);
      }
      const totalEdPct = modifiers
        .filter((m) => m.stat === 'enhanced_damage_pct')
        .reduce((sum, m) => sum + m.value, 0);
      weaponDamage = [
        Math.floor((minD * (100 + totalEdPct)) / 100),
        Math.floor((maxD * (100 + totalEdPct)) / 100),
      ];
    }

    let sockets = 0;
    const maxAllowedSockets = getMaxSocketsForBase(ilvl, base);
    if (
      maxAllowedSockets > 0 &&
      (rolledQuality === 'normal' || rolledQuality === 'superior') &&
      rng.nextFloat() < 0.33
    ) {
      const rawSocketRoll = rng.nextInt(1, 6);
      sockets = Math.min(rawSocketRoll, maxAllowedSockets);
    }

    const identified =
      rolledQuality === 'normal' ||
      rolledQuality === 'superior' ||
      rolledQuality === 'low_quality';

    return {
      uid: rng.nextUid('eqp'),
      baseId: base.id,
      displayName,
      quality: rolledQuality,
      ilvl,
      alvl,
      identified,
      ethereal,
      defense,
      weaponDamage,
      maxDurability: base.baseDurability * durabilityMultiplier,
      sockets,
      socketedItems: [],
      affixIds,
      uniqueOrSetId: chosenTemplate?.id,
      modifiers,
    };
  }

  private rollItemQuality(
    base: BaseItemDef,
    ilvl: number,
    tcFactors: TreasureClassDef['qualityFactors'],
    playerMf: number,
    rng: SeededRng
  ): ItemQuality {
    const levelDiff = Math.max(0, ilvl - base.qlvl);
    const checks: Array<{
      quality: 'unique' | 'set' | 'rare' | 'magic';
      baseDivisor: number;
      divisorScale: number;
      minChanceFloor: number;
      tcFactor: number;
    }> = [
      { quality: 'unique', baseDivisor: 400, divisorScale: 1, minChanceFloor: 6400, tcFactor: tcFactors.unique },
      { quality: 'set', baseDivisor: 160, divisorScale: 2, minChanceFloor: 5600, tcFactor: tcFactors.set },
      { quality: 'rare', baseDivisor: 100, divisorScale: 2, minChanceFloor: 3200, tcFactor: tcFactors.rare },
      { quality: 'magic', baseDivisor: 34, divisorScale: 1, minChanceFloor: 192, tcFactor: tcFactors.magic },
    ];

    for (const chk of checks) {
      let chance128 = (chk.baseDivisor - Math.floor(levelDiff / chk.divisorScale)) * 128;
      const effMf = calculateEffectiveMf(playerMf, chk.quality);
      chance128 = Math.floor((chance128 * 100) / (100 + effMf));
      chance128 = Math.max(chk.minChanceFloor, chance128);
      chance128 = Math.floor(chance128 * (1 - chk.tcFactor / 1024));

      if (chance128 <= 128 || rng.nextInt(0, chance128 - 1) < 128) {
        return chk.quality;
      }
    }

    if (!base.magicLvl) {
      const normalRoll = rng.nextFloat();
      if (normalRoll < 0.09) return 'superior';
      if (normalRoll < 0.85) return 'normal';
      return 'low_quality';
    }
    return 'normal';
  }

  private rollMagicAffixes(base: BaseItemDef, alvl: number, rng: SeededRng): AffixDef[] {
    const modeRoll = rng.nextFloat();
    const wantPrefix = modeRoll < 0.25 || modeRoll >= 0.5;
    const wantSuffix = modeRoll >= 0.25;

    const chosen: AffixDef[] = [];
    const usedGroups = new Set<string>();

    if (wantPrefix) {
      const pool = this.getEligibleAffixes(base.subType, alvl, 'prefix', true, usedGroups);
      const picked = rng.pickWeighted(pool, (a) => a.weight);
      if (picked) {
        chosen.push(picked);
        usedGroups.add(picked.groupId);
      }
    }
    if (wantSuffix) {
      const pool = this.getEligibleAffixes(base.subType, alvl, 'suffix', true, usedGroups);
      const picked = rng.pickWeighted(pool, (a) => a.weight);
      if (picked) {
        chosen.push(picked);
        usedGroups.add(picked.groupId);
      }
    }
    return chosen;
  }

  private rollRareAffixes(base: BaseItemDef, alvl: number, rng: SeededRng): AffixDef[] {
    const targetCount = rng.nextInt(3, 6);
    const chosen: AffixDef[] = [];
    const usedGroups = new Set<string>();
    let prefixCount = 0;
    let suffixCount = 0;

    for (let i = 0; i < targetCount; i++) {
      const canPrefix = prefixCount < 3;
      const canSuffix = suffixCount < 3;
      if (!canPrefix && !canSuffix) break;

      let slot: 'prefix' | 'suffix';
      if (canPrefix && canSuffix) {
        slot = rng.nextFloat() < 0.5 ? 'prefix' : 'suffix';
      } else {
        slot = canPrefix ? 'prefix' : 'suffix';
      }

      let pool = this.getEligibleAffixes(base.subType, alvl, slot, false, usedGroups);
      if (pool.length === 0) {
        const altSlot = slot === 'prefix' ? 'suffix' : 'prefix';
        if ((altSlot === 'prefix' && canPrefix) || (altSlot === 'suffix' && canSuffix)) {
          slot = altSlot;
          pool = this.getEligibleAffixes(base.subType, alvl, slot, false, usedGroups);
        }
      }

      const picked = rng.pickWeighted(pool, (a) => a.weight);
      if (!picked) break;

      chosen.push(picked);
      usedGroups.add(picked.groupId);
      if (slot === 'prefix') prefixCount++;
      else suffixCount++;
    }
    return chosen;
  }

  private getEligibleAffixes(
    subType: ItemSubType,
    alvl: number,
    slot: 'prefix' | 'suffix',
    allowMagicOnly: boolean,
    usedGroups: Set<string>
  ): AffixDef[] {
    return this.registry.affixes.filter(
      (a) =>
        a.slot === slot &&
        (allowMagicOnly || !a.magicOnly) &&
        a.spawnAlvl <= alvl &&
        (a.maxAlvl === undefined || alvl <= a.maxAlvl) &&
        !usedGroups.has(a.groupId) &&
        a.allowedSubTypes.includes(subType)
    );
  }

  private generateRareTitle(rng: SeededRng): string {
    const first = ['毁灭', '痛苦', '乌鸦', '骸骨', '风暴', '血腥', '恶魔', '暗影'];
    const second = ['之握', '印记', '外壳', '纹章', '咆哮', '羽翼', '锁链', '王冠'];
    return `${first[rng.nextInt(0, first.length - 1)]}${second[rng.nextInt(0, second.length - 1)]}`;
  }

  // ==========================================================================
  // 5. 符文镶嵌与符文之语（Runeword）严格四重校验与三态属性合成
  // ==========================================================================

  public socketItem(
    host: ItemInstance,
    insertable: ItemInstance,
    rng: SeededRng
  ): { success: boolean; reason?: string; activatedRuneword?: RunewordDef } {
    if (host.sockets <= 0) {
      return { success: false, reason: '该装备没有插槽' };
    }
    if (host.socketedItems.length >= host.sockets) {
      return { success: false, reason: '插槽已满，需使用海尔（Hel）+ 回城卷轴洗孔后方可重镶' };
    }

    const hostBase = this.registry.bases.get(host.baseId);
    const insertBase = this.registry.bases.get(insertable.baseId);
    if (!hostBase || !insertBase || !insertBase.socketEffects) {
      return { success: false, reason: '无效的宿主底材或不可镶嵌物品' };
    }

    host.socketedItems.push(insertable);
    const slotContext = this.resolveSocketSlotContext(hostBase);
    for (const tmpl of insertBase.socketEffects[slotContext]) {
      host.modifiers.push({
        stat: tmpl.stat,
        value: rng.nextInt(tmpl.min, tmpl.max),
        source: 'socketable',
      });
    }

    let activatedRuneword: RunewordDef | undefined;
    if (host.socketedItems.length === host.sockets) {
      activatedRuneword = this.evaluateRuneword(host, hostBase);
      if (activatedRuneword) {
        host.activeRunewordId = activatedRuneword.id;
        host.displayName = `${activatedRuneword.name}（${hostBase.name}）`;
        for (const rwMod of activatedRuneword.modifiers) {
          host.modifiers.push({
            stat: rwMod.stat,
            value: rng.nextInt(rwMod.min, rwMod.max),
            source: 'runeword',
          });
        }
        this.recalculateDerivedDefenseAndDamage(host, hostBase);
      }
    }

    return { success: true, activatedRuneword };
  }

  public unsocketAll(host: ItemInstance): void {
    const hostBase = this.registry.bases.get(host.baseId);
    host.socketedItems = [];
    host.activeRunewordId = undefined;
    host.modifiers = host.modifiers.filter(
      (m) => m.source !== 'socketable' && m.source !== 'runeword'
    );
    if (hostBase) {
      host.displayName = host.quality === 'superior' ? `超强的 ${hostBase.name}` : hostBase.name;
      this.recalculateDerivedDefenseAndDamage(host, hostBase);
    }
  }

  private evaluateRuneword(host: ItemInstance, hostBase: BaseItemDef): RunewordDef | undefined {
    if (host.quality !== 'normal' && host.quality !== 'superior') {
      return undefined;
    }

    const insertedSequence = host.socketedItems.map((s) => s.baseId);

    for (const rw of this.registry.runewords) {
      if (rw.runeSequence.length !== host.sockets) continue;
      if (!rw.allowedSubTypes.includes(hostBase.subType)) continue;
      const exactOrderMatch = rw.runeSequence.every((runeId, idx) => runeId === insertedSequence[idx]);
      if (exactOrderMatch) {
        return rw;
      }
    }
    return undefined;
  }

  private resolveSocketSlotContext(hostBase: BaseItemDef): SocketSlotContext {
    if (hostBase.category === 'weapon') return 'weapon';
    if (hostBase.subType === 'shield' || hostBase.subType === 'paladin_shield') return 'shield';
    return 'armor_helm';
  }

  private recalculateDerivedDefenseAndDamage(host: ItemInstance, base: BaseItemDef): void {
    if (base.baseDefense && host.defense !== undefined) {
      let baseDef = base.baseDefense[1];
      if (host.ethereal) baseDef = Math.floor(baseDef * 1.5);
      const totalEdPct = host.modifiers
        .filter((m) => m.stat === 'enhanced_defense_pct')
        .reduce((s, m) => s + m.value, 0);
      const flatDef = host.modifiers
        .filter((m) => m.stat === 'flat_defense')
        .reduce((s, m) => s + m.value, 0);
      host.defense = Math.floor((baseDef * (100 + totalEdPct)) / 100) + flatDef;
    }
    if (base.baseDamage && host.weaponDamage !== undefined) {
      let [minD, maxD] = base.baseDamage;
      if (host.ethereal) {
        minD = Math.floor(minD * 1.5);
        maxD = Math.floor(maxD * 1.5);
      }
      const totalEdPct = host.modifiers
        .filter((m) => m.stat === 'enhanced_damage_pct')
        .reduce((s, m) => s + m.value, 0);
      host.weaponDamage = [
        Math.floor((minD * (100 + totalEdPct)) / 100),
        Math.floor((maxD * (100 + totalEdPct)) / 100),
      ];
    }
  }
}

// ============================================================================
// 6. 开箱即用的暗黑2经典样本注册表
// ============================================================================

export function createSampleDiablo2Registry(): GameDataRegistry {
  const basesList: BaseItemDef[] = [
    {
      id: 'archon_plate',
      name: '执政官铠甲',
      category: 'armor',
      subType: 'body_armor',
      qlvl: 84,
      magicLvl: 0,
      reqLevel: 63,
      reqStr: 103,
      baseDefense: [410, 524],
      baseDurability: 60,
      maxSocketsByIlvl: [3, 4, 4],
      canBeEthereal: true,
    },
    {
      id: 'monarch',
      name: '统治者大盾',
      category: 'armor',
      subType: 'shield',
      qlvl: 72,
      magicLvl: 0,
      reqLevel: 54,
      reqStr: 156,
      baseDefense: [133, 148],
      baseDurability: 86,
      maxSocketsByIlvl: [3, 4, 4],
      canBeEthereal: true,
    },
    {
      id: 'shako_base',
      name: '军帽',
      category: 'armor',
      subType: 'helm',
      qlvl: 58,
      magicLvl: 0,
      reqLevel: 43,
      reqStr: 50,
      baseDefense: [98, 141],
      baseDurability: 12,
      maxSocketsByIlvl: [2, 2, 2],
      canBeEthereal: true,
    },
    {
      id: 'diadem',
      name: '权冠',
      category: 'armor',
      subType: 'circlet',
      qlvl: 85,
      magicLvl: 18,
      reqLevel: 64,
      baseDefense: [50, 60],
      baseDurability: 20,
      maxSocketsByIlvl: [1, 2, 3],
      canBeEthereal: false,
    },
    {
      id: 'giant_thresher',
      name: '巨长斧',
      category: 'weapon',
      subType: 'polearm',
      qlvl: 85,
      magicLvl: 0,
      reqLevel: 66,
      reqStr: 188,
      baseDamage: [40, 114],
      baseDurability: 55,
      maxSocketsByIlvl: [3, 4, 6],
      canBeEthereal: true,
    },
    {
      id: 'war_pike',
      name: '战枪',
      category: 'weapon',
      subType: 'spear',
      qlvl: 85,
      magicLvl: 0,
      reqLevel: 66,
      reqStr: 165,
      baseDamage: [33, 178],
      baseDurability: 25,
      maxSocketsByIlvl: [3, 4, 6],
      canBeEthereal: true,
    },
    {
      id: 'rune_07_tal',
      name: '7# 塔尔 (Tal)',
      category: 'rune',
      subType: 'rune',
      qlvl: 17,
      magicLvl: 0,
      reqLevel: 17,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'min_damage', min: 75, max: 75 }],
        armor_helm: [{ stat: 'poison_resist', min: 30, max: 30 }],
        shield: [{ stat: 'poison_resist', min: 35, max: 35 }],
      },
    },
    {
      id: 'rune_09_ort',
      name: '9# 欧特 (Ort)',
      category: 'rune',
      subType: 'rune',
      qlvl: 21,
      magicLvl: 0,
      reqLevel: 21,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'max_damage', min: 50, max: 50 }],
        armor_helm: [{ stat: 'lightning_resist', min: 30, max: 30 }],
        shield: [{ stat: 'lightning_resist', min: 35, max: 35 }],
      },
    },
    {
      id: 'rune_10_thul',
      name: '10# 书尔 (Thul)',
      category: 'rune',
      subType: 'rune',
      qlvl: 23,
      magicLvl: 0,
      reqLevel: 23,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'min_damage', min: 14, max: 14 }],
        armor_helm: [{ stat: 'cold_resist', min: 30, max: 30 }],
        shield: [{ stat: 'cold_resist', min: 35, max: 35 }],
      },
    },
    {
      id: 'rune_11_amn',
      name: '11# 安姆 (Amn)',
      category: 'rune',
      subType: 'rune',
      qlvl: 25,
      magicLvl: 0,
      reqLevel: 25,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'min_damage', min: 7, max: 7 }],
        armor_helm: [{ stat: 'flat_defense', min: 14, max: 14 }],
        shield: [{ stat: 'flat_defense', min: 14, max: 14 }],
      },
    },
    {
      id: 'rune_06_ith',
      name: '6# 伊司 (Ith)',
      category: 'rune',
      subType: 'rune',
      qlvl: 15,
      magicLvl: 0,
      reqLevel: 15,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'max_damage', min: 9, max: 9 }],
        armor_helm: [{ stat: 'max_mana', min: 15, max: 15 }],
        shield: [{ stat: 'max_mana', min: 15, max: 15 }],
      },
    },
    {
      id: 'rune_23_mal',
      name: '23# 马尔 (Mal)',
      category: 'rune',
      subType: 'rune',
      qlvl: 49,
      magicLvl: 0,
      reqLevel: 49,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'min_damage', min: 10, max: 10 }],
        armor_helm: [{ stat: 'flat_defense', min: 7, max: 7 }],
        shield: [{ stat: 'flat_defense', min: 7, max: 7 }],
      },
    },
    {
      id: 'rune_24_ist',
      name: '24# 伊司特 (Ist)',
      category: 'rune',
      subType: 'rune',
      qlvl: 51,
      magicLvl: 0,
      reqLevel: 51,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'magic_find', min: 30, max: 30 }],
        armor_helm: [{ stat: 'magic_find', min: 25, max: 25 }],
        shield: [{ stat: 'magic_find', min: 25, max: 25 }],
      },
    },
    {
      id: 'rune_30_ber',
      name: '30# 贝 (Ber)',
      category: 'rune',
      subType: 'rune',
      qlvl: 63,
      magicLvl: 0,
      reqLevel: 63,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'crushing_blow_pct', min: 20, max: 20 }],
        armor_helm: [{ stat: 'damage_reduced_pct', min: 8, max: 8 }],
        shield: [{ stat: 'damage_reduced_pct', min: 8, max: 8 }],
      },
    },
    {
      id: 'rune_31_jah',
      name: '31# 乔 (Jah)',
      category: 'rune',
      subType: 'rune',
      qlvl: 65,
      magicLvl: 0,
      reqLevel: 65,
      baseDurability: 0,
      maxSocketsByIlvl: [0, 0, 0],
      canBeEthereal: false,
      socketEffects: {
        weapon: [{ stat: 'enhanced_damage_pct', min: 25, max: 25 }],
        armor_helm: [{ stat: 'max_life', min: 50, max: 50 }],
        shield: [{ stat: 'max_life', min: 50, max: 50 }],
      },
    },
  ];

  const treasureClassesList: TreasureClassDef[] = [
    {
      id: 'tc_hell_boss_85',
      picks: 6,
      noDrop: 19,
      qualityFactors: { unique: 983, set: 983, rare: 983, magic: 1024 },
      entries: [
        { targetId: 'tc_armo87', isTc: true, weight: 45 },
        { targetId: 'tc_weap87', isTc: true, weight: 35 },
        { targetId: 'tc_runes_high', isTc: true, weight: 10 },
      ],
    },
    {
      id: 'tc_armo87',
      picks: 1,
      noDrop: 0,
      qualityFactors: { unique: 800, set: 800, rare: 800, magic: 1024 },
      entries: [
        { targetId: 'archon_plate', isTc: false, weight: 25 },
        { targetId: 'monarch', isTc: false, weight: 35 },
        { targetId: 'shako_base', isTc: false, weight: 40 },
        { targetId: 'diadem', isTc: false, weight: 10 },
      ],
    },
    {
      id: 'tc_weap87',
      picks: 1,
      noDrop: 0,
      qualityFactors: { unique: 800, set: 800, rare: 800, magic: 1024 },
      entries: [
        { targetId: 'giant_thresher', isTc: false, weight: 50 },
        { targetId: 'war_pike', isTc: false, weight: 50 },
      ],
    },
    {
      id: 'tc_runes_high',
      picks: 1,
      noDrop: 0,
      qualityFactors: { unique: 0, set: 0, rare: 0, magic: 0 },
      entries: [
        { targetId: 'rune_07_tal', isTc: false, weight: 400 },
        { targetId: 'rune_24_ist', isTc: false, weight: 30 },
        { targetId: 'rune_30_ber', isTc: false, weight: 4 },
        { targetId: 'rune_31_jah', isTc: false, weight: 3 },
      ],
    },
  ];

  const affixes: AffixDef[] = [
    {
      id: 'pfx_arch_angel',
      slot: 'prefix',
      name: '大天使之',
      groupId: 'grp_sorc_skills',
      spawnAlvl: 90,
      reqLevel: 67,
      weight: 2,
      allowedSubTypes: ['circlet', 'amulet'],
      magicOnly: false,
      modifiers: [{ stat: 'sorceress_skills', min: 2, max: 2 }],
    },
    {
      id: 'pfx_angel',
      slot: 'prefix',
      name: '天使之',
      groupId: 'grp_sorc_skills',
      spawnAlvl: 50,
      reqLevel: 27,
      weight: 5,
      allowedSubTypes: ['circlet', 'amulet'],
      magicOnly: false,
      modifiers: [{ stat: 'sorceress_skills', min: 1, max: 1 }],
    },
    {
      id: 'pfx_volcanic',
      slot: 'prefix',
      name: '火山之',
      groupId: 'grp_sorc_skills',
      spawnAlvl: 60,
      reqLevel: 45,
      weight: 3,
      allowedSubTypes: ['circlet', 'amulet'],
      magicOnly: true,
      modifiers: [{ stat: 'sorceress_skills', min: 3, max: 3 }],
    },
    {
      id: 'pfx_prismatic',
      slot: 'prefix',
      name: '棱镜之',
      groupId: 'grp_all_res',
      spawnAlvl: 42,
      reqLevel: 31,
      weight: 6,
      allowedSubTypes: ['circlet', 'shield', 'paladin_shield', 'amulet'],
      magicOnly: false,
      modifiers: [{ stat: 'all_resistances', min: 16, max: 20 }],
    },
    {
      id: 'pfx_cruel',
      slot: 'prefix',
      name: '残忍之',
      groupId: 'grp_weapon_ed',
      spawnAlvl: 56,
      reqLevel: 48,
      weight: 4,
      allowedSubTypes: ['sword', 'axe', 'polearm', 'spear', 'bow'],
      magicOnly: false,
      modifiers: [{ stat: 'enhanced_damage_pct', min: 201, max: 300 }],
    },
    {
      id: 'sfx_magus',
      slot: 'suffix',
      name: '大法师',
      groupId: 'grp_fcr',
      spawnAlvl: 29,
      reqLevel: 21,
      weight: 6,
      allowedSubTypes: ['circlet', 'wand', 'staff'],
      magicOnly: false,
      modifiers: [{ stat: 'faster_cast_rate', min: 20, max: 20 }],
    },
    {
      id: 'sfx_atlas',
      slot: 'suffix',
      name: '擎天',
      groupId: 'grp_str',
      spawnAlvl: 71,
      reqLevel: 63,
      weight: 5,
      allowedSubTypes: ['circlet', 'belt', 'body_armor', 'shield'],
      magicOnly: false,
      modifiers: [{ stat: 'strength', min: 21, max: 30 }],
    },
    {
      id: 'sfx_quickness',
      slot: 'suffix',
      name: '急速',
      groupId: 'grp_ias',
      spawnAlvl: 46,
      reqLevel: 38,
      weight: 5,
      allowedSubTypes: ['sword', 'axe', 'polearm', 'spear'],
      magicOnly: false,
      modifiers: [{ stat: 'increased_attack_speed', min: 40, max: 40 }],
    },
  ];

  const uniquesAndSets: UniqueOrSetDef[] = [
    {
      id: 'uniq_harlequin_crest',
      name: '谐角之冠（军帽）',
      quality: 'unique',
      baseItemId: 'shako_base',
      qlvl: 69,
      reqLevel: 62,
      weight: 1,
      modifiers: [
        { stat: 'all_skills', min: 2, max: 2 },
        { stat: 'damage_reduced_pct', min: 10, max: 10 },
        { stat: 'magic_find', min: 50, max: 50 },
        { stat: 'max_life', min: 99, max: 148 },
        { stat: 'max_mana', min: 99, max: 148 },
      ],
    },
    {
      id: 'uniq_griffons_eye',
      name: '格利风之眼',
      quality: 'unique',
      baseItemId: 'diadem',
      qlvl: 84,
      reqLevel: 76,
      weight: 1,
      modifiers: [
        { stat: 'all_skills', min: 1, max: 1 },
        { stat: 'faster_cast_rate', min: 25, max: 25 },
        { stat: 'enemy_light_res_pierce', min: 15, max: 20 },
        { stat: 'flat_defense', min: 100, max: 200 },
      ],
    },
  ];

  const runewords: RunewordDef[] = [
    {
      id: 'rw_enigma',
      name: '谜团 (Enigma)',
      allowedSubTypes: ['body_armor'],
      runeSequence: ['rune_31_jah', 'rune_06_ith', 'rune_30_ber'],
      modifiers: [
        { stat: 'all_skills', min: 2, max: 2 },
        { stat: 'faster_run_walk', min: 45, max: 45 },
        { stat: 'teleport_oskill', min: 1, max: 1 },
        { stat: 'flat_defense', min: 750, max: 775 },
        { stat: 'magic_find', min: 50, max: 99 },
      ],
    },
    {
      id: 'rw_spirit',
      name: '精神 (Spirit)',
      allowedSubTypes: ['sword', 'shield', 'paladin_shield'],
      runeSequence: ['rune_07_tal', 'rune_10_thul', 'rune_09_ort', 'rune_11_amn'],
      modifiers: [
        { stat: 'all_skills', min: 2, max: 2 },
        { stat: 'faster_cast_rate', min: 25, max: 35 },
        { stat: 'faster_hit_recovery', min: 55, max: 55 },
        { stat: 'vitality', min: 22, max: 22 },
        { stat: 'max_mana', min: 89, max: 112 },
      ],
    },
    {
      id: 'rw_infinity',
      name: '无限 (Infinity)',
      allowedSubTypes: ['polearm'],
      runeSequence: ['rune_30_ber', 'rune_23_mal', 'rune_30_ber', 'rune_24_ist'],
      modifiers: [
        { stat: 'conviction_aura_lvl', min: 12, max: 12 },
        { stat: 'faster_run_walk', min: 35, max: 35 },
        { stat: 'enhanced_damage_pct', min: 255, max: 325 },
        { stat: 'enemy_light_res_pierce', min: 45, max: 55 },
        { stat: 'crushing_blow_pct', min: 40, max: 40 },
      ],
    },
  ];

  return {
    bases: new Map(basesList.map((b) => [b.id, b])),
    treasureClasses: new Map(treasureClassesList.map((t) => [t.id, t])),
    affixes,
    uniquesAndSets,
    runewords,
  };
}
