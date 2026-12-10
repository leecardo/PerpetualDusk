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
  /** 指向子 TC 的 id 或具体底材 BaseItemDef.id */
  targetId: string;
  /** true 表示继续递归解析子 TC；false 表示落地生成具体底材 */
  isTc: boolean;
  /** 抽取相对权重 */
  weight: number;
}

/** TC 财宝阶层静态配置（对应 TreasureClassEx.txt） */
export interface TreasureClassDef {
  id: string;
  /** TC 阶层组与等级（用于精英/金怪自动向上升级 TC） */
  group?: string;
  level?: number;
  /**
   * 抽取次数：
   * - 正数（如小怪 1，关底 Boss 安达利尔/墨菲斯托 7，单次最多实际掉落 6 件）：独立按权重抽取 N 次
   * - 负数（如女伯爵符文+装备复合 TC `-2`）：按顺序固定遍历子条目各执行一次
   */
  picks: number;
  /** 空掉基础权重（NoDrop） */
  noDrop: number;
  /** 基础成色加成因子（上限 1024，Act Boss 通常具有更高因子） */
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
  /** 前缀或后缀（如前缀“巫师之”+ 后缀“快速施法”） */
  slot: 'prefix' | 'suffix';
  name: string;
  /** 互斥词缀组 ID（同一件装备绝不能同时拥有两条相同 groupId 的词缀） */
  groupId: string;
  /** 要求物品的词缀等级 alvl >= spawnAlvl */
  spawnAlvl: number;
  /** 部分低级词缀在高 alvl 下停止出现（为空表示无上限） */
  maxAlvl?: number;
  /** 穿戴需求等级（最终物品需求等级取底材与所有词缀 reqLevel 的最大值） */
  reqLevel: number;
  /** 词缀抽取频率权重 */
  weight: number;
  /** 允许生成的底材子类型列表 */
  allowedSubTypes: ItemSubType[];
  /** 是否仅限蓝色魔法装备出现（如 +3 单系技能、珠宝匠 4 孔词缀仅限蓝装，亮金不可出！） */
  magicOnly: boolean;
  modifiers: StatModifierTemplate[];
}

/** 暗金或套装模板定义（对应 UniqueItems.txt / SetItems.txt） */
export interface UniqueOrSetDef {
  id: string;
  name: string;
  quality: 'unique' | 'set';
  baseItemId: string;
  /** 要求怪物掉落的物品等级 ilvl >= qlvl 才允许染色为该暗金/绿装 */
  qlvl: number;
  reqLevel: number;
  /** 同底材多暗金时的相对权重（如神圣盔甲中泰瑞尔的力量权重 1，圣堂武士的力量权重 8） */
  weight: number;
  /** 是否强制无形或永不无形 */
  etherealRule?: 'always' | 'never' | 'normal_chance';
  modifiers: StatModifierTemplate[];
}

/** 符文之语配方定义（对应 Runes.txt） */
export interface RunewordDef {
  id: string;
  name: string;
  /** 允许生效的底材子类型（例如无限仅限 ['polearm']，精神限 ['sword', 'shield', 'paladin_shield']） */
  allowedSubTypes: ItemSubType[];
  /** 严格顺序的符文 BaseItemDef.id 数组（数组长度同时决定了精确孔数要求！） */
  runeSequence: string[];
  /** 成语后附加的符文之语专属词缀（镶嵌完成瞬间进行一次 Roll 点并固化） */
  modifiers: StatModifierTemplate[];
}

/** 最终生成的装备实例（可直接序列化存入 IndexedDB） */
export interface ItemInstance {
  uid: string;
  baseId: string;
  displayName: string;
  quality: ItemQuality;
  /** 物品等级（由掉落怪物 mlvl 或肉鸽区域等级 alvl_zone 决定） */
  ilvl: number;
  /** 计算得出的词缀等级 */
  alvl: number;
  /** 是否已用辨识卷轴鉴定（未鉴定暗金/亮金隐藏具体词缀与变量） */
  identified: boolean;
  /** 是否无形（无法修理，基础防/伤 ×1.5） */
  ethereal: boolean;
  /** 当前最终基础防御（含无形 ×1.5 与带 %ED 时原版 maxDef+1 规则） */
  defense?: number;
  /** 当前最终基础武器伤害（含无形 ×1.5） */
  weaponDamage?: [number, number];
  /** 当前最大耐久度（记录降级亮金 3 倍耐久或降级蓝装 2 倍耐久特征） */
  maxDurability: number;
  /** 孔数（0 表示无孔） */
  sockets: number;
  /** 已按顺序镶入孔内的物品实例（符文、宝石、珠宝） */
  socketedItems: ItemInstance[];
  /** 抽取到的前缀与后缀 ID 列表 */
  affixIds: string[];
  /** 匹配的暗金/套装模板 ID */
  uniqueOrSetId?: string;
  /** 已激活的符文之语 ID（若镶嵌错误或未镶满则为 undefined） */
  activeRunewordId?: string;
  /** 所有已固化的随机词条（含词缀、暗金词条、已镶嵌符文属性与符文之语奖励） */
  modifiers: RolledStatModifier[];
}

/** 单次掉落上下文参数 */
export interface DropContext {
  /** 怪物等级 mlvl（决定生成物品的 ilvl） */
  monsterLevel: number;
  /** 玩家面板总 MF 值（百分比整数，如 300 表示 300% MF） */
  playerMf: number;
  /** 等效组队人数系数（单人=1，/players 8 等效系数为 4，肉鸽词缀可动态传入 1~8） */
  partyFactor: number;
  /** 本局（单次肉鸽远征）内已掉落过的暗金 ID 集合（还原原版同局不重复出同名暗金规则） */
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

  /** 返回 [0, 1) 区间的浮点数 */
  nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 返回 [min, max] 闭区间的整数 */
  nextInt(min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  /** 按权重数组随机抽取一项 */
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

  /** 生成短唯一实例 ID */
  nextUid(prefix = 'itm'): string {
    const a = this.nextInt(0x100000, 0xffffff).toString(16);
    const b = this.nextInt(0x100000, 0xffffff).toString(16);
    return `${prefix}_${a}${b}`;
  }
}

// ============================================================================
// 3. 暗黑2核心数学公式实现（NoDrop、MF递减、ilvl -> alvl）
// ============================================================================

/**
 * 计算考虑组队人数/肉鸽怪物密度系数后的动态 NoDrop 权重（还原 D2 1.10+ 幂次衰减公式）
 * 当 partyFactor = 1 时返回原始 noDrop；partyFactor 越高，空掉权重指数级下降
 */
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

/**
 * 计算有效 MF（还原暗黑2经典非线性递减曲线）
 * - 蓝色魔法装备：1:1 线性生效
 * - 亮金装备：因子 600
 * - 绿色套装：因子 500
 * - 暗金装备：因子 250（例如 300 MF 实际仅提供 136% 有效暗金掉率加成）
 */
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

/**
 * 物品等级（ilvl）与底材等级（qlvl / magic_lvl）转换为词缀等级（alvl）
 * 严格还原暗黑2原版分段公式：
 * 1. 头环类（magicLvl > 0）：如权冠 qlvl=85, magicLvl=18，即使 1 级赌博/洗装 alvl 也是 min(99, 85+18)=99，必可出 +2 全技能！
 * 2. 普通/扩展/精英底材：高 qlvl 底材在跨越 99 - floor(qlvl/2) 拐点后按 2*ilvl - 99 加速跃升
 */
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

/** 根据物品等级 ilvl 查询底材允许的最大孔数 */
export function getMaxSocketsForBase(ilvl: number, base: BaseItemDef): number {
  if (ilvl <= 25) return base.maxSocketsByIlvl[0];
  if (ilvl <= 40) return base.maxSocketsByIlvl[1];
  return base.maxSocketsByIlvl[2];
}

// ============================================================================
// 4. TC 财宝阶层递归抽取、染色与词缀生成核心引擎
// ============================================================================

export class Diablo2LootEngine {
  constructor(private readonly registry: GameDataRegistry) {}

  /**
   * 从指定入口 TC 抽取一次战利品列表（单次击杀最多产出 6 件物品，符合原版上限）
   */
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

  /**
   * 递归向下解析 TC 树，直到落地为具体底材或触发 NoDrop
   */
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

    // 负数 picks：复合保底遍历模式（例如女伯爵同时走装备 TC 与符文 TC）
    if (tc.picks < 0) {
      const limit = Math.min(Math.abs(tc.picks), tc.entries.length);
      for (let i = 0; i < limit && outDrops.length < maxItemsCap; i++) {
        const entry = tc.entries[i];
        this.handleTcEntry(entry, tc.qualityFactors, ctx, rng, outDrops, maxItemsCap);
      }
      return;
    }

    // 正数 picks：按权重 + 动态 NoDrop 独立投骰
    const dropSum = tc.entries.reduce((acc, e) => acc + e.weight, 0);
    const effNoDrop = calculateEffectiveNoDrop(tc.noDrop, dropSum, ctx.partyFactor);
    const totalWeight = dropSum + effNoDrop;

    for (let p = 0; p < tc.picks && outDrops.length < maxItemsCap; p++) {
      if (totalWeight <= 0) break;
      const roll = rng.nextFloat() * totalWeight;
      if (roll < effNoDrop) {
        // 命中 NoDrop，本次抽取为空
        continue;
      }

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

  /**
   * 对落地的具体底材执行成色染色、无形判定、孔数生成与词缀抽取
   */
  public instantiateDroppedItem(
    base: BaseItemDef,
    tcFactors: TreasureClassDef['qualityFactors'],
    ctx: DropContext,
    rng: SeededRng
  ): ItemInstance {
    const ilvl = Math.max(1, Math.min(99, ctx.monsterLevel));
    const alvl = calculateAffixLevel(ilvl, base);

    // 1. 符文、宝石、卷轴等杂物不走染色，直接生成普通实例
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

    // 2. 按原版顺序依次判定成色：Unique -> Set -> Rare -> Magic -> Superior -> Normal -> Low Quality
    let rolledQuality = this.rollItemQuality(base, ilvl, tcFactors, ctx.playerMf, rng);
    let durabilityMultiplier = 1;
    let chosenTemplate: UniqueOrSetDef | undefined;

    // 暗金匹配与降级补偿（Failed Unique -> 3倍耐久亮金）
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

    // 套装匹配与降级补偿（Failed Set -> 2倍耐久蓝装）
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

    // 仅限魔法以上的物品（如戒指/项链/护身符）保底为蓝色魔法
    if (base.magicOnly && (rolledQuality === 'normal' || rolledQuality === 'superior' || rolledQuality === 'low_quality')) {
      rolledQuality = 'magic';
    }

    // 3. 无形（Ethereal）判定：默认 5% 概率；套装永不无形；暗金按模板规则或含无法破坏词缀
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

    // 4. 抽取词缀与属性词条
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

    // 5. 计算基础防御与武器伤害（还原暗黑2防具自带 %ED 时基础防御自动取 maxDef + 1 的经典机制！）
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

    // 6. 普通与超强底材自然带孔判定（33% 概率带孔，投骰 1~6 再按底材 ilvl 最大孔数截断）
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

    // 魔法及以上装备默认未鉴定，保留手动使用辨识卷轴开盲盒的仪式感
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

  /**
   * 还原暗黑2成色投骰公式（含底材等级修正、MF 有效递减及 TC 加成因子）
   */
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
      // 基础分母（放大 128 倍做整数运算还原原版精度）
      let chance128 = (chk.baseDivisor - Math.floor(levelDiff / chk.divisorScale)) * 128;
      const effMf = calculateEffectiveMf(playerMf, chk.quality);
      chance128 = Math.floor((chance128 * 100) / (100 + effMf));
      chance128 = Math.max(chk.minChanceFloor, chance128);
      // 应用 Boss / 精英 TC 因子修正（1024 为满值必出该成色以上）
      chance128 = Math.floor(chance128 * (1 - chk.tcFactor / 1024));

      if (chance128 <= 128 || rng.nextInt(0, chance128 - 1) < 128) {
        return chk.quality;
      }
    }

    // 未命中魔法及以上：依次判定超强（约 9%）、普通（约 75%）、劣质（约 16%）
    if (!base.magicLvl) {
      const normalRoll = rng.nextFloat();
      if (normalRoll < 0.09) return 'superior';
      if (normalRoll < 0.85) return 'normal';
      return 'low_quality';
    }
    return 'normal';
  }

  /**
   * 蓝色魔法装备词缀抽取：25% 仅前缀，25% 仅后缀，50% 前缀+后缀
   */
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

  /**
   * 亮金稀有装备词缀抽取：随机 3~6 条，严格限制最多 3 前缀 + 3 后缀 + 同组互斥，且排除蓝装专属词缀
   */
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
      // 若当前槽位已无可抽词缀，尝试切换到另一侧槽位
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

  /**
   * 将一颗符文/宝石镶入宿主装备孔槽，并自动执行符文之语四重校验：
   * 1. 成色校验：宿主必须是 normal 或 superior（蓝色珠宝匠 4 孔统盾镶入精神符文绝不触发成语！）
   * 2. 精确孔数：宿主总孔数 sockets === 符文之语序列长度（5 孔长柄镶 4 颗眼光符文绝不触发！）
   * 3. 底材类型：宿主 subType 属于配方允许列表（长矛镶入无限绝不触发！）
   * 4. 严格顺序：所有孔镶满后的 baseId 数组与配方 runeSequence 逐一吻合
   */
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

    // 1. 推入插槽并根据宿主装备部位（武器 / 头甲 / 盾牌）追加三态符文自身属性
    host.socketedItems.push(insertable);
    const slotContext = this.resolveSocketSlotContext(hostBase);
    for (const tmpl of insertBase.socketEffects[slotContext]) {
      host.modifiers.push({
        stat: tmpl.stat,
        value: rng.nextInt(tmpl.min, tmpl.max),
        source: 'socketable',
      });
    }

    // 2. 仅当所有孔槽全部镶满时，才检测是否达成符文之语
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
        // 重新结算可能被符文之语新增的 +%ED / 固定防御改变的面板防御与武器伤害
        this.recalculateDerivedDefenseAndDamage(host, hostBase);
      }
    }

    return { success: true, activatedRuneword };
  }

  /**
   * 赫拉迪姆方块洗孔配方（15# Hel + 回城卷轴）：清空已镶嵌物品并剥离符文之语状态，保留珍贵底材重Roll变量
   */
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
    // 铁律 1：蓝色魔法、亮金、暗金带孔装备严禁触发符文之语
    if (host.quality !== 'normal' && host.quality !== 'superior') {
      return undefined;
    }

    const insertedSequence = host.socketedItems.map((s) => s.baseId);

    for (const rw of this.registry.runewords) {
      // 铁律 2：精确孔数匹配
      if (rw.runeSequence.length !== host.sockets) continue;
      // 铁律 3：底材子类型匹配
      if (!rw.allowedSubTypes.includes(hostBase.subType)) continue;
      // 铁律 4：符文顺序完全一致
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
// 6. 开箱即用的暗黑2经典样本注册表（执政官铠甲、统盾、巨长斧、军帽、权冠、谜团/精神/无限）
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
      magicLvl: 18, // 权冠核心特权：任意低 ilvl 洗装均直接拉满 alvl=99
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
      subType: 'spear', // 注意：长矛类，用于测试“长矛误镶无限不触发”经典陷阱
      qlvl: 85,
      magicLvl: 0,
      reqLevel: 66,
      reqStr: 165,
      baseDamage: [33, 178],
      baseDurability: 25,
      maxSocketsByIlvl: [3, 4, 6],
      canBeEthereal: true,
    },
    // 精神符文组：7# Tal + 10# Thul + 9# Ort + 11# Amn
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
    // 谜团与无限高号符文：6# Ith, 23# Mal, 24# Ist, 30# Ber, 31# Jah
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
      groupId: 'grp_sorc_skills', // 与大天使之同属 grp_sorc_skills，确保绝不会同时抽到 +1 与 +2 法师技能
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
      magicOnly: true, // +3 单系极限词缀仅限蓝色魔法装备出现，亮金不可出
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
        { stat: 'faster_cast_rate', min: 25, max: 35 }, // 经典 35% 高施满变毕业变量
        { stat: 'faster_hit_recovery', min: 55, max: 55 },
        { stat: 'vitality', min: 22, max: 22 },
        { stat: 'max_mana', min: 89, max: 112 },
      ],
    },
    {
      id: 'rw_infinity',
      name: '无限 (Infinity)',
      allowedSubTypes: ['polearm'], // 严格限定长柄武器，长矛（spear）无法激活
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