/**
 * 环节 06：赫拉迪姆方块配方矩阵、第二幕米山三件套配装与 10×4 护身符空间博弈无头引擎
 * Zero-UI Headless Core Module (`src/core/horadric_merc_charm_engine.ts`)
 *
 * 核心还原：
 * 1. 赫拉迪姆方块（Horadric Cube）：
 *    - 符文升阶：1#..20# 为 3 合 1，21# Pul..32# Cham 严格还原原版 2 合 1（如 2×Sur -> Ber, 2×Ber -> Jah）
 *    - 普通底材随机打孔：严格按原版 1d6 投骰再向底材 maxSockets 截断（例如 maxSockets=4 的执政官铠甲/巨长斧投出 4,5,6 均为 4 孔，4 孔率高达 50%），且严格拒绝超强（Superior）或带孔底材；拉苏克任务打孔则固定打满 maxSockets（支持超强底材）
 *    - 橙色手工施法者项链（Caster Amulet）：8# Ral + 紫宝石 + 珠宝 + 蓝色项链，craftedIlvl = floor(charLvl/2) + floor(inputIlvl/2)，固定自带 5%~10% FCR + 法力再生，若随出 +2 技能与 +10% FCR 词缀即可达成 2/20 毕业橙链
 * 2. 第二幕沙漠枪兵·米山（Act 2 Mercenary）头/甲/武三件套与光环协同：
 *    - 无形（Ethereal）装备永不掉耐久且享受 1.5 倍基础防/伤；汇总头甲武 IAS 重算 Jab 戳刺帧率，计入生命偷取（地狱 1/3 效率）与神圣冰冻/力量/祈祷光环
 * 3. 10×4（40 格）背包护身符俄罗斯方块矩阵（Charm Inventory Grid）：
 *    - 支持 1×3 超大板（破免板/技能肉板/基德）、1×2 大板（地狱火炬，唯一限 1）、1×1 小符（毁灭小符限 1 / 20生命5全抗 SC）
 *    - 二维网格碰撞检测与自动寻位（First-Fit），剩余空格数动态约束远征随身可拾取战利品上限（带方块盒可额外扩容内部格）
 */

export const INVENTORY_GRID_COLS = 10;
export const INVENTORY_GRID_ROWS = 4;
export const INVENTORY_TOTAL_CELLS = INVENTORY_GRID_COLS * INVENTORY_GRID_ROWS; // 40 格

export type MercenaryAuraKind = 'holy_freeze' | 'might' | 'prayer';

export type CubeSocketSlotCategory = 'armor' | 'weapon' | 'shield' | 'helm';

export interface SocketableCandidate {
  itemUid: string;
  baseName: string;
  slotCategory: CubeSocketSlotCategory;
  quality: 'normal' | 'superior' | 'magic' | 'rare' | 'unique';
  ilvl: number;
  ethereal: boolean;
  currentSockets: number;
  maxSocketsForIlvl: number; // 按原版 ilvl 分段 (1..25 / 26..40 / 41+) 决定后的底材上限孔数 (1..6)
}

export interface CubeSocketProbabilityRow {
  sockets: number;
  probabilityPct: number;
}

export interface CubeSocketRollResult {
  ok: boolean;
  reason?: string;
  rawD6Roll?: number;
  finalSockets?: number;
  distribution?: CubeSocketProbabilityRow[];
}

export interface CraftedCasterAmulet {
  itemUid: string;
  displayName: string;
  quality: 'crafted';
  craftedIlvl: number;
  totalFcrPct: number;
  plusClassSkills: number;
  allResistPct: number;
  manaBonus: number;
  manaRegenPct: number;
  lifeBonus: number;
  forgingPotential: number;
  affixDescriptions: string[];
}

export interface MercEquipmentPiece {
  itemUid: string;
  slot: 'merc_weapon' | 'merc_helm' | 'merc_armor';
  displayName: string;
  ethereal: boolean;
  defense: number;
  weaponDamage?: [number, number];
  weaponSpeedModifier?: number; // WSM, 如巨长斧 -10, 神秘之斧 +10
  iasPct: number;
  lifeLeechPct: number;
  crushingBlowPct: number;
  deadlyStrikePct: number;
  enhancedDamagePct: number;
  allResistPct: number;
  fireResistDeltaPct: number;   // 安达利尔的面貌自带 -30% 火抗
  damageReducedPct: number;     // 背信触发 15 级影散提供 +15% 物免
  convictionAuraLvl: number;
  meditationAuraLvl: number;
  decrepifyProcPct: number;     // 死神的丧钟 33% 击中触发 1 级衰老 (-50% 物抗破物免)
}

export interface MercAggregatedCombatSheet {
  aura: MercenaryAuraKind;
  maxHp: number;
  totalDefense: number;
  jabFramesPerHit: number;
  nextIasBreakpoint: number | null;
  damageRange: [number, number];
  effectiveHellLifeLeechPct: number;
  crushingBlowPct: number;
  deadlyStrikePct: number;
  fireResistPct: number;
  otherResistPct: number;
  damageReducedPct: number;
  enemySlowPct: number;
  convictionAuraLvl: number;
  meditationAuraLvl: number;
  decrepifyProcPct: number;
}

export type CharmSizeKind = 'small_1x1' | 'large_1x2' | 'grand_1x3';

export interface CharmInstance {
  charmUid: string;
  name: string;
  sizeKind: CharmSizeKind;
  width: 1;
  height: 1 | 2 | 3;
  uniqueGroup?: 'sunder_light' | 'hellfire_torch' | 'annihilus' | 'gheeds_fortune';
  stats: {
    allSkills?: number;
    treeSkills?: number;
    maxLife?: number;
    allResistPct?: number;
    lightResistPct?: number;
    fhrPct?: number;
    fcrPct?: number;
    mfPct?: number;
    sunderLightImmune?: boolean;
  };
}

export interface PlacedCharmRecord {
  charm: CharmInstance;
  col: number; // 0..9
  row: number; // 0..3
}

export interface CharmMatrixSummary {
  occupiedCells: number;
  freeCells: number;
  carriesHoradricCubeInBag: boolean; // 方块占 2×2=4 格，但内部提供 3×4=12 格独立拾取空间
  effectiveLootBagCapacity: number;  // 每 2 个空单元格可容纳 1 件战利品装备
  aggregatedStats: Required<CharmInstance['stats']>;
}

/** 确定性伪随机数源 */
export class DeterministicCubeRng {
  private s: number;
  constructor(seed = 20260606) {
    this.s = (seed >>> 0) || 0x9e3779b9;
  }
  public nextUint32(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s;
  }
  public nextInt(min: number, max: number): number {
    return max <= min ? min : min + (this.nextUint32() % (max - min + 1));
  }
  public nextFloat(): number {
    return this.nextUint32() / 0x100000000;
  }
}

/**
 * 1. 赫拉迪姆方块配方引擎
 */
export class HoradricCubeEngine {
  /**
   * 符文升阶消耗规则：
   * - 1# El .. 20# Lem：3 颗同号符文升 1 颗高一号符文
   * - 21# Pul .. 32# Cham：2 颗同号符文升 1 颗高一号符文（33# Zod 封顶）
   */
  public static getRequiredRuneCountForUpgrade(runeNumber: number): number | null {
    if (runeNumber < 1 || runeNumber >= 33) return null;
    return runeNumber <= 20 ? 3 : 2;
  }

  /**
   * 计算原版 1d6 截断规则下各孔数的精确理论概率分布
   * 例如 maxSockets=4（执政官铠甲 / 巨长斧）：1孔 16.7%, 2孔 16.7%, 3孔 16.7%, 4孔 50.0%
   */
  public static getCubeSocketDistribution(maxSockets: number): CubeSocketProbabilityRow[] {
    const clampedMax = Math.max(1, Math.min(6, maxSockets));
    const counts = new Map<number, number>();
    for (let d6 = 1; d6 <= 6; d6++) {
      const res = Math.min(d6, clampedMax);
      counts.set(res, (counts.get(res) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([sockets, hits]) => ({
      sockets,
      probabilityPct: Number(((hits / 6) * 100).toFixed(1)),
    }));
  }

  /**
   * 执行赫拉迪姆方块普通白板随机打孔
   * 原版防坑铁律：严禁对超强（Superior）、已有孔或魔法/亮金/暗金装备使用方块打孔配方！
   */
  public static rollCubeSocketRecipe(
    candidate: SocketableCandidate,
    rng: DeterministicCubeRng
  ): CubeSocketRollResult {
    if (candidate.currentSockets > 0) {
      return { ok: false, reason: '已有插槽的装备无法再次打孔' };
    }
    if (candidate.quality === 'superior') {
      return {
        ok: false,
        reason: '原版铁律：超强（Superior）底材无法用赫拉迪姆方块公式打孔，请使用第五幕【拉苏克打孔任务】固定开启满孔！',
      };
    }
    if (candidate.quality !== 'normal') {
      return { ok: false, reason: '赫拉迪姆方块打孔公式仅支持无孔普通白色/灰色无形底材' };
    }

    const maxSoc = Math.max(1, Math.min(6, candidate.maxSocketsForIlvl));
    const rawD6 = rng.nextInt(1, 6);
    const finalSockets = Math.min(rawD6, maxSoc);

    return {
      ok: true,
      rawD6Roll: rawD6,
      finalSockets,
      distribution: HoradricCubeEngine.getCubeSocketDistribution(maxSoc),
    };
  }

  /**
   * 第五幕拉苏克（Larzuk）任务打孔：
   * - 普通 / 超强白板底材：100% 必定打出当前 ilvl 上限满孔（maxSocketsForIlvl）
   * - 蓝色魔法装备：50% 概率 1 孔、50% 概率 2 孔
   * - 亮金 / 暗金 / 套装 / 手工橙装：固定打 1 孔
   */
  public static applyLarzukSocketQuest(
    candidate: SocketableCandidate,
    rng: DeterministicCubeRng
  ): { ok: boolean; reason?: string; socketsAdded?: number } {
    if (candidate.currentSockets > 0) {
      return { ok: false, reason: '该装备已拥有插槽，拉苏克无法重复打孔' };
    }
    if (candidate.quality === 'normal' || candidate.quality === 'superior') {
      return { ok: true, socketsAdded: Math.max(1, Math.min(6, candidate.maxSocketsForIlvl)) };
    }
    if (candidate.quality === 'magic') {
      return { ok: true, socketsAdded: rng.nextFloat() < 0.5 ? 1 : 2 };
    }
    return { ok: true, socketsAdded: 1 };
  }

  /**
   * 橙色手工施法者项链（Caster Amulet）：8# Ral + 完美紫宝石 + 珠宝 + 蓝色项链
   * - craftedIlvl = floor(charLvl / 2) + floor(inputAmuletIlvl / 2)
   * - craftedIlvl >= 90 时解锁 +2 职业技能词缀（alvl 90）；若同时随出词缀池 +10% FCR 且基底满变 10% FCR，即诞生 +2技能/+20%FCR 传世神链！
   */
  public static craftCasterAmulet(
    charLevel: number,
    inputBlueAmuletIlvl: number,
    classLabel: string,
    rng: DeterministicCubeRng,
    uidSeed = 'craft_amu'
  ): CraftedCasterAmulet {
    const craftedIlvl = Math.floor(charLevel / 2) + Math.floor(inputBlueAmuletIlvl / 2);
    const baseFcr = rng.nextInt(5, 10);
    const baseMana = rng.nextInt(10, 20);
    const baseRegen = rng.nextInt(4, 10);

    // 原版手工词缀数量规则：ilvl >= 71 时 100% 必出满 4 条附加随机词缀
    const affixCount = craftedIlvl >= 71 ? 4 : craftedIlvl >= 51 ? 3 : 2;
    let extraFcr = 0;
    let plusSkills = 0;
    let allRes = 0;
    let extraLife = 0;
    let extraMana = 0;
    const lines: string[] = [];

    // 词缀槽 1：技能等级（craftedIlvl >= 90 可出 +2 职业技能，>= 67 可出 +1 职业技能）
    if (craftedIlvl >= 90 && rng.nextFloat() < 0.34) {
      plusSkills = 2;
      lines.push(`+2 ${classLabel}技能等级 (alvl 90 极限词缀)`);
    } else if (craftedIlvl >= 67 && rng.nextFloat() < 0.55) {
      plusSkills = 1;
      lines.push(`+1 ${classLabel}技能等级`);
    }

    // 词缀槽 2：学徒之（+10% FCR），叠加基底 5~10% FCR 可冲刺 15%~20% FCR！
    if (rng.nextFloat() < 0.42) {
      extraFcr = 10;
      lines.push('+10% 施法速度 (学徒后缀叠加)');
    }

    // 词缀槽 3：棱镜全抗 (+12% ~ +20% 全抗)
    if (lines.length < affixCount && rng.nextFloat() < 0.65) {
      allRes = rng.nextInt(12, 20);
      lines.push(`所有抗性 +${allRes}%`);
    }

    // 词缀槽 4：巨鲸生命 (+32 ~ +60 生命) 与额外法力补齐
    if (lines.length < affixCount) {
      extraLife = rng.nextInt(32, 60);
      lines.push(`+${extraLife} 生命`);
    }
    if (lines.length < affixCount) {
      extraMana = rng.nextInt(25, 55);
      lines.push(`+${extraMana} 法力 (巨龙前缀)`);
    }

    const totalFcr = baseFcr + extraFcr;
    const prefixes = ['浩劫', '风暴', '冥河', '星辰', '赫拉迪姆', '骸骨'];
    const suffixes = ['项圈', '护符', '圣徽', '锁链', '之眼'];
    const isGodRoll220 = plusSkills === 2 && totalFcr === 20;
    const title = `${rng.nextInt(0, 99) % 2 === 0 ? prefixes[rng.nextInt(0, prefixes.length - 1)] : '秘法'}${suffixes[rng.nextInt(0, suffixes.length - 1)]}${isGodRoll220 ? ' [★2/20神链]' : ''}`;

    return {
      itemUid: `${uidSeed}_${rng.nextUint32().toString(16)}`,
      displayName: title,
      quality: 'crafted',
      craftedIlvl,
      totalFcrPct: totalFcr,
      plusClassSkills: plusSkills,
      allResistPct: allRes,
      manaBonus: baseMana + extraMana,
      manaRegenPct: baseRegen,
      lifeBonus: extraLife,
      forgingPotential: rng.nextInt(24, 38),
      affixDescriptions: lines,
    };
  }
}

/**
 * 2. 第二幕沙漠枪兵·米山（Act 2 Mercenary）三件套配装与双连戳刺帧率解算器
 */
export class Act2MercenaryLoadoutEngine {
  /**
   * 计算米山 Jab 单次戳刺帧长（25fps 基准）：
   * 计入武器 WSM 与头+甲+武总 IAS（EIAS = floor(120 * IAS / (120 + IAS)) - WSM）
   */
  public static calcJabFramesPerHit(totalIasPct: number, wsm = -10): { frames: number; nextIasBp: number | null } {
    const calcF = (ias: number): number => {
      const eias = Math.floor((120 * ias) / (120 + ias)) - wsm;
      // Jab 原版双刺循环每刺等效帧长：由 7.5f 随 EIAS 压缩至 4.5f (取整帧轴 8 -> 5 帧)
      if (eias >= 75) return 5;
      if (eias >= 52) return 6;
      if (eias >= 26) return 7;
      if (eias >= 8) return 8;
      return 9;
    };
    const cur = calcF(totalIasPct);
    let nextBp: number | null = null;
    for (let test = totalIasPct + 1; test <= 160; test++) {
      if (calcF(test) < cur) {
        nextBp = test;
        break;
      }
    }
    return { frames: cur, nextIasBp: nextBp };
  }

  public static evaluateMercenarySheet(
    mercLevel: number,
    aura: MercenaryAuraKind,
    weapon: MercEquipmentPiece | null,
    helm: MercEquipmentPiece | null,
    armor: MercEquipmentPiece | null
  ): MercAggregatedCombatSheet {
    const pieces = [weapon, helm, armor].filter((x): x is MercEquipmentPiece => x !== null);
    let totalIas = 0;
    let totalLeech = 0;
    let totalCb = 0;
    let totalDs = 0;
    let totalEdPct = aura === 'might' ? 210 : 0; // 力量光环提供 +210% 物理增伤
    let baseRes = Math.min(75, 42 + Math.floor((mercLevel - 75) * 1.2));
    let fireDelta = 0;
    let allResBonus = 0;
    let drPct = 0;
    let totalDef = 950;
    let convLvl = 0;
    let medLvl = 0;
    let decrepPct = 0;

    for (const p of pieces) {
      totalIas += p.iasPct;
      totalLeech += p.lifeLeechPct;
      totalCb += p.crushingBlowPct;
      totalDs += p.deadlyStrikePct;
      totalEdPct += p.enhancedDamagePct;
      allResBonus += p.allResistPct;
      fireDelta += p.fireResistDeltaPct;
      drPct += p.damageReducedPct;
      totalDef += p.defense;
      convLvl = Math.max(convLvl, p.convictionAuraLvl);
      medLvl = Math.max(medLvl, p.meditationAuraLvl);
      decrepPct = Math.max(decrepPct, p.decrepifyProcPct);
    }

    const wsm = weapon?.weaponSpeedModifier ?? -10;
    const baseWepDmg: [number, number] = weapon?.weaponDamage ?? [90, 210];
    const jab = Act2MercenaryLoadoutEngine.calcJabFramesPerHit(totalIas, wsm);
    const mult = 1 + (185 + totalEdPct) / 100; // 含米山自身力量加成 185%

    const otherRes = Math.min(75, baseRes + allResBonus);
    const fireRes = Math.min(75, baseRes + allResBonus + fireDelta);

    return {
      aura,
      maxHp: 2450 + (mercLevel - 80) * 48,
      totalDefense: totalDef,
      jabFramesPerHit: jab.frames,
      nextIasBreakpoint: jab.nextIasBp,
      damageRange: [Math.floor(baseWepDmg[0] * mult), Math.floor(baseWepDmg[1] * mult)],
      effectiveHellLifeLeechPct: Number((totalLeech / 3).toFixed(1)), // 地狱难度吸血 1/3 惩罚
      crushingBlowPct: Math.min(100, totalCb),
      deadlyStrikePct: Math.min(100, totalDs),
      fireResistPct: fireRes,
      otherResistPct: otherRes,
      damageReducedPct: Math.min(50, drPct),
      enemySlowPct: aura === 'holy_freeze' ? 50 : 0,
      convictionAuraLvl: convLvl,
      meditationAuraLvl: medLvl,
      decrepifyProcPct: decrepPct,
    };
  }
}

/**
 * 3. 10×4（40 格）背包护身符俄罗斯方块空间博弈矩阵
 */
export class CharmInventoryMatrix {
  private placed: PlacedCharmRecord[] = [];
  private carriesHoradricCube = true; // 默认在背包角落携带 2×2 赫拉迪姆方块盒

  constructor(carriesCube = true) {
    this.carriesHoradricCube = carriesCube;
  }

  public setCarriesHoradricCube(carries: boolean): boolean {
    if (carries && !this.carriesHoradricCube) {
      // 检查右上角或任意 2×2 空间是否可放下赫拉迪姆方块
      const occ = this.buildOccupancyGrid(false);
      let fitFound = false;
      for (let c = 0; c <= INVENTORY_GRID_COLS - 2 && !fitFound; c++) {
        for (let r = 0; r <= INVENTORY_GRID_ROWS - 2 && !fitFound; r++) {
          if (!occ[r][c] && !occ[r][c + 1] && !occ[r + 1][c] && !occ[r + 1][c + 1]) {
            fitFound = true;
          }
        }
      }
      if (!fitFound) return false;
    }
    this.carriesHoradricCube = carries;
    return true;
  }

  /** 构建 4×10 布尔占用网格（若携带赫拉迪姆方块，默认锁定右上角 col 8..9, row 0..1 的 2×2 格） */
  public buildOccupancyGrid(includeCube = this.carriesHoradricCube): (string | null)[][] {
    const grid: (string | null)[][] = Array.from({ length: INVENTORY_GRID_ROWS }, () =>
      Array.from({ length: INVENTORY_GRID_COLS }, () => null)
    );
    if (includeCube) {
      grid[0][8] = 'HORADRIC_CUBE';
      grid[0][9] = 'HORADRIC_CUBE';
      grid[1][8] = 'HORADRIC_CUBE';
      grid[1][9] = 'HORADRIC_CUBE';
    }
    for (const p of this.placed) {
      for (let dr = 0; dr < p.charm.height; dr++) {
        for (let dc = 0; dc < p.charm.width; dc++) {
          if (p.row + dr < INVENTORY_GRID_ROWS && p.col + dc < INVENTORY_GRID_COLS) {
            grid[p.row + dr][p.col + dc] = p.charm.charmUid;
          }
        }
      }
    }
    return grid;
  }

  public canPlaceAt(charm: CharmInstance, col: number, row: number): { ok: boolean; reason?: string } {
    if (col < 0 || row < 0 || col + charm.width > INVENTORY_GRID_COLS || row + charm.height > INVENTORY_GRID_ROWS) {
      return { ok: false, reason: '超出 10×4 背包网格边界' };
    }
    if (charm.uniqueGroup && this.placed.some(p => p.charm.uniqueGroup === charm.uniqueGroup)) {
      return { ok: false, reason: `暗金护身符唯一限制：背包内最多只能携带 1 枚同类型【${charm.name}】` };
    }
    const grid = this.buildOccupancyGrid();
    for (let dr = 0; dr < charm.height; dr++) {
      for (let dc = 0; dc < charm.width; dc++) {
        if (grid[row + dr][col + dc] !== null) {
          return { ok: false, reason: '目标背包格已被其他护身符或赫拉迪姆方块占用' };
        }
      }
    }
    return { ok: true };
  }

  /** 自动从左到右（col 0..9, row 0..3）寻找首个可容纳该护身符尺寸的空位并放入 */
  public autoPlaceCharm(charm: CharmInstance): { ok: boolean; reason?: string; col?: number; row?: number } {
    if (charm.uniqueGroup && this.placed.some(p => p.charm.uniqueGroup === charm.uniqueGroup)) {
      return { ok: false, reason: `暗金唯一限制：背包内已存在同类型唯一护身符【${charm.name}】` };
    }
    for (let col = 0; col <= INVENTORY_GRID_COLS - charm.width; col++) {
      for (let row = 0; row <= INVENTORY_GRID_ROWS - charm.height; row++) {
        const check = this.canPlaceAt(charm, col, row);
        if (check.ok) {
          this.placed.push({ charm, col, row });
          return { ok: true, col, row };
        }
      }
    }
    return { ok: false, reason: `10×4 背包剩余连续竖格不足以放下 ${charm.width}×${charm.height} 的【${charm.name}】` };
  }

  public placeCharmAt(charm: CharmInstance, col: number, row: number): { ok: boolean; reason?: string } {
    const check = this.canPlaceAt(charm, col, row);
    if (!check.ok) return check;
    this.placed.push({ charm, col, row });
    return { ok: true };
  }

  public removeCharm(charmUid: string): CharmInstance | null {
    const idx = this.placed.findIndex(p => p.charm.charmUid === charmUid);
    if (idx < 0) return null;
    const [removed] = this.placed.splice(idx, 1);
    return removed.charm;
  }

  public listPlacedCharms(): PlacedCharmRecord[] {
    return this.placed.map(p => ({ ...p }));
  }

  /**
   * 汇总 10×4 背包内所有激活护身符属性，并反推当前剩余可拾取战利品装备槽位：
   * - 网格总容量 40 格；若携带方块盒（占 4 格，但盒内提供 12 格折叠空间，净增 +8 格拾取等效格）
   * - 每 2 个空闲网格单元可拾取 1 件常规暗黑装备（上限 18 件：2 格保险匣 + 16 格脏包）
   */
  public evaluateSummary(): CharmMatrixSummary {
    const grid = this.buildOccupancyGrid();
    let occupied = 0;
    for (let r = 0; r < INVENTORY_GRID_ROWS; r++) {
      for (let c = 0; c < INVENTORY_GRID_COLS; c++) {
        if (grid[r][c] !== null) occupied += 1;
      }
    }
    const freeCells = INVENTORY_TOTAL_CELLS - occupied;
    const cubeInternalCells = this.carriesHoradricCube ? 8 : 0; // 方块盒内 3×4 减自身 2×2 之外的应急装物容量
    const effectiveLootBagCapacity = Math.min(18, Math.max(0, Math.floor((freeCells + cubeInternalCells) / 2)));

    const agg: Required<CharmInstance['stats']> = {
      allSkills: 0,
      treeSkills: 0,
      maxLife: 0,
      allResistPct: 0,
      lightResistPct: 0,
      fhrPct: 0,
      fcrPct: 0,
      mfPct: 0,
      sunderLightImmune: false,
    };

    for (const { charm } of this.placed) {
      const s = charm.stats;
      agg.allSkills += s.allSkills || 0;
      agg.treeSkills += s.treeSkills || 0;
      agg.maxLife += s.maxLife || 0;
      agg.allResistPct += s.allResistPct || 0;
      agg.lightResistPct += s.lightResistPct || 0;
      agg.fhrPct += s.fhrPct || 0;
      agg.fcrPct += s.fcrPct || 0;
      agg.mfPct += s.mfPct || 0;
      if (s.sunderLightImmune) agg.sunderLightImmune = true;
    }

    return {
      occupiedCells: occupied,
      freeCells,
      carriesHoradricCubeInBag: this.carriesHoradricCube,
      effectiveLootBagCapacity,
      aggregatedStats: agg,
    };
  }
}