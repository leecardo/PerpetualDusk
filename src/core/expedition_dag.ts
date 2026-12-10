/**
 * 环节 05：庇护所 15 层五幕肉鸽远征有向无环图（DAG）与双轨脏包撤离博弈引擎
 * Zero-UI Headless Core Module — 纯确定性种子驱动，不依赖任何 DOM / Canvas API
 *
 * 核心机制：
 * 1. 15 层五幕分支 DAG（D1..D15）：普通清剿、诅咒精英深渊、赫拉迪姆遗迹事件、第 4/8/12 层路点（Waypoint）、第 5/10/15 层守关魔神
 * 2. 原版 1.10+ 动态 NoDrop 幂次衰减 + 深渊全抗剥离（每深入 1 层剥离 6% 全抗，检验 75% 上限外溢出抗性配装）
 * 3. 双轨战利品容器：随身脏包（16 格风险容器）+ 赫拉迪姆保险匣（2 格高优保底容器，自动按 LP/品质/装等晋升或手动锁定）
 * 4. 四态结算契约：路点/魔神 100% 完美撤离、Gambit 回城卷轴保底撤离（仅带出 2 格保险匣）、软核力竭掉包碎铁魔、专家级陨落入英灵殿并析出遗物
 */

export type RealmMode = 'softcore' | 'hardcore';

export type ExpeditionNodeType =
  | 'camp'
  | 'skirmish'
  | 'affix_abyss'
  | 'relic_event'
  | 'waypoint'
  | 'act_boss';

export interface EphemeralShrineBlessing {
  id: string;
  name: string;
  description: string;
  bonusFcrPct: number;
  bonusChainTargets: number;
  bonusRuneWeightMult: number;
  bonusMfPct: number;
}

export interface ExpeditionDagNode {
  nodeId: string;
  depth: number; // 0 = 罗格先祖营地, 1..15 = 五幕远征深渊
  lane: number;  // 0..2 同层分支轨道
  actNumber: 1 | 2 | 3 | 4 | 5;
  type: ExpeditionNodeType;
  title: string;
  subtitle: string;
  areaLevel: number;
  isTerrorZone: boolean;
  eliteAffixes: string[];
  nextNodeIds: string[];
  cleared: boolean;
}

export interface SatchelItemMeta {
  itemUid: string;
  displayName: string;
  quality: 'normal' | 'superior' | 'magic' | 'rare' | 'set' | 'unique' | 'runeword' | 'crafted';
  ilvl: number;
  legendaryPotential: number;
  pinnedInLockbox: boolean;
}

export interface DeliriumDepthMetrics {
  depth: number;
  effectivePartyExponent: number;
  newNoDropWeight: number;
  emptyDropPct: number;
  lootTierMultiplier: number;
  abyssalResistStripPct: number;
}

export interface ExpeditionSnapshot {
  expeditionId: string;
  seed: number;
  status: 'in_camp' | 'delving' | 'extracted' | 'fallen_hc';
  currentDepth: number;
  currentNodeId: string;
  townPortalScrolls: number;
  nodes: ExpeditionDagNode[];
  unsecuredBag: SatchelItemMeta[];     // 容量 16 格
  horadricLockbox: SatchelItemMeta[];  // 容量 2 格保底保险匣
  activeShrines: EphemeralShrineBlessing[];
  metrics: DeliriumDepthMetrics;
}

export type SettlementOutcomeKind =
  | 'PERFECT_WAYPOINT_EXTRACT'
  | 'EMERGENCY_TP_SALVAGE'
  | 'SOFTCORE_WIPE'
  | 'HARDCORE_FALLEN';

export interface ExpeditionSettlementReceipt {
  outcome: SettlementOutcomeKind;
  depthReached: number;
  nodeTitle: string;
  securedToSharedStashUids: string[];
  destroyedItemUids: string[];
  ironGolemShattered: boolean;
  hardcoreCharacterSealed: boolean;
  epitaphSummary?: string;
}

export const MAX_DIRTY_BAG_SLOTS = 16;
export const MAX_LOCKBOX_SLOTS = 2;
export const MAX_EXPEDITION_DEPTH = 15;

/** 确定性线性同余/xorshift32 混合伪随机数发生器 */
export class DeterministicExpeditionRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 0x6d2b79f5;
  }

  public nextUint32(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state;
  }

  public nextFloat(): number {
    return this.nextUint32() / 0x100000000;
  }

  public nextInt(min: number, max: number): number {
    if (max <= min) return min;
    return min + (this.nextUint32() % (max - min + 1));
  }

  public pick<T>(arr: readonly T[]): T {
    return arr[this.nextInt(0, arr.length - 1)];
  }
}

/**
 * 原版 1.10+ NoDrop 幂次衰减与深渊降抗精确解算器
 * 公式：P_new = (NoDrop / (NoDrop + DropSum))^N_eff，NewNoDrop = floor(DropSum * P_new / (1 - P_new))
 */
export function calcDeliriumDepthMetrics(
  depth: number,
  basePlayersCount = 3,
  baseNoDrop = 100,
  dropSum = 60
): DeliriumDepthMetrics {
  const clampedDepth = Math.max(0, Math.min(MAX_EXPEDITION_DEPTH, depth));
  if (clampedDepth === 0) {
    return {
      depth: 0,
      effectivePartyExponent: 1,
      newNoDropWeight: baseNoDrop,
      emptyDropPct: Number(((baseNoDrop / (baseNoDrop + dropSum)) * 100).toFixed(1)),
      lootTierMultiplier: 1.0,
      abyssalResistStripPct: 0,
    };
  }

  const baseExp = 1 + Math.floor((Math.max(1, basePlayersCount) - 1) / 2);
  const effectivePartyExponent = Number((baseExp + 0.32 * (clampedDepth - 1)).toFixed(2));
  const pBase = baseNoDrop / (baseNoDrop + dropSum);
  const pNew = Math.pow(pBase, effectivePartyExponent);
  const newNoDropWeight = Math.max(0, Math.floor((dropSum * pNew) / Math.max(0.0001, 1 - pNew)));
  const emptyDropPct = Number(((newNoDropWeight / (dropSum + newNoDropWeight)) * 100).toFixed(1));
  const lootTierMultiplier = Number((1 + 0.16 * (clampedDepth - 1)).toFixed(2));
  const abyssalResistStripPct = 6 * (clampedDepth - 1);

  return {
    depth: clampedDepth,
    effectivePartyExponent,
    newNoDropWeight,
    emptyDropPct,
    lootTierMultiplier,
    abyssalResistStripPct,
  };
}

/** 评估战利品保底优先级评分：自动将最高价值战利品挤入 2 格赫拉迪姆保险匣 */
export function scoreLootLockboxPriority(item: SatchelItemMeta): number {
  const qualityWeights: Record<SatchelItemMeta['quality'], number> = {
    runeword: 600,
    unique: 450,
    set: 340,
    crafted: 320,
    rare: 220,
    superior: 110,
    magic: 70,
    normal: 40,
  };
  const pinBonus = item.pinnedInLockbox ? 10000 : 0;
  return pinBonus + (qualityWeights[item.quality] || 50) + item.legendaryPotential * 160 + item.ilvl;
}

const ACT_BIOMES: Record<1 | 2 | 3 | 4 | 5, { zones: string[]; boss: string }> = {
  1: {
    zones: ['冰冷之原', '遗忘高塔第五层', '地下墓穴暗影厅'],
    boss: '痛苦女王·安达利尔',
  },
  2: {
    zones: ['古代通道', '神秘避难所星轨', '塔·拉夏的古墓'],
    boss: '痛苦之王·督瑞尔',
  },
  3: {
    zones: ['库拉斯特下层篝火', '崔凡克最高议会', '憎恨的囚牢二层'],
    boss: '憎恨之王·墨菲斯托',
  },
  4: {
    zones: ['绝望平原', '火焰之河熔炉', '混沌避难所五封印'],
    boss: '恐惧之王·迪亚波罗',
  },
  5: {
    zones: ['尼拉塞克神殿', '水晶通道冰窟', '世界之石要塞三层'],
    boss: '毁灭之王·巴尔',
  },
};

const ELITE_AFFIX_POOL = [
  '狂热灵气',
  '信念审判',
  '闪电强化',
  '特别快速',
  '特别强壮',
  '诅咒(伤害加深)',
  '多重射击',
  '法力燃烧',
] as const;

const SHRINE_POOL: readonly EphemeralShrineBlessing[] = [
  {
    id: 'shrine_storm_conduit',
    name: '电击传导神殿',
    description: '本局撤离前：施法速度 +20% FCR，连锁闪电弹跳目标 +2',
    bonusFcrPct: 20,
    bonusChainTargets: 2,
    bonusRuneWeightMult: 1.0,
    bonusMfPct: 0,
  },
  {
    id: 'shrine_countess_echo',
    name: '女伯爵符文祭坛',
    description: '本局撤离前：符文掉落权重 ×1.85，寻魔率 +45% MF',
    bonusFcrPct: 0,
    bonusChainTargets: 0,
    bonusRuneWeightMult: 1.85,
    bonusMfPct: 45,
  },
  {
    id: 'shrine_horadric_ward',
    name: '赫拉迪姆秘银圣龛',
    description: '本局撤离前：寻魔率 +75% MF，施法速度 +15% FCR',
    bonusFcrPct: 15,
    bonusChainTargets: 0,
    bonusRuneWeightMult: 1.2,
    bonusMfPct: 75,
  },
];

/**
 * 15 层肉鸽远征 DAG 与撤离结算无头控制器
 */
export class ExpeditionController {
  private expeditionId: string;
  private seed: number;
  private rng: DeterministicExpeditionRng;
  private basePlayersCount: number;
  private status: ExpeditionSnapshot['status'];
  private currentDepth: number;
  private currentNodeId: string;
  private townPortalScrolls: number;
  private nodes: ExpeditionDagNode[];
  private unsecuredBag: SatchelItemMeta[];
  private horadricLockbox: SatchelItemMeta[];
  private activeShrines: EphemeralShrineBlessing[];

  constructor(seed = 20261209, basePlayersCount = 3) {
    this.seed = seed;
    this.rng = new DeterministicExpeditionRng(seed);
    this.basePlayersCount = basePlayersCount;
    this.expeditionId = `exp_${seed}`;
    this.status = 'in_camp';
    this.currentDepth = 0;
    this.currentNodeId = 'd0_camp';
    this.townPortalScrolls = 3;
    this.nodes = [];
    this.unsecuredBag = [];
    this.horadricLockbox = [];
    this.activeShrines = [];
    this.generateActDag(seed);
  }

  /** 生成 0 层营地 + 1..15 层五幕分支 DAG */
  public generateActDag(newSeed?: number): ExpeditionSnapshot {
    if (typeof newSeed === 'number') {
      this.seed = newSeed;
      this.rng = new DeterministicExpeditionRng(newSeed);
      this.expeditionId = `exp_${newSeed}`;
    }

    const campNode: ExpeditionDagNode = {
      nodeId: 'd0_camp',
      depth: 0,
      lane: 0,
      actNumber: 1,
      type: 'camp',
      title: '罗格先祖营地',
      subtitle: '安全整备区 · 公共大箱子自由存取 · 药水与回城卷轴补满',
      areaLevel: 81,
      isTerrorZone: false,
      eliteAffixes: [],
      nextNodeIds: [],
      cleared: true,
    };

    const layers: ExpeditionDagNode[][] = [[campNode]];

    for (let d = 1; d <= MAX_EXPEDITION_DEPTH; d++) {
      const actNum = (Math.min(5, Math.ceil(d / 3)) as 1 | 2 | 3 | 4 | 5);
      const biome = ACT_BIOMES[actNum];
      const isBossDepth = d === 5 || d === 10 || d === 15;
      const hasWaypointBranch = d === 4 || d === 8 || d === 12;
      const branchCount = isBossDepth ? 1 : hasWaypointBranch ? 2 : this.rng.nextInt(2, 3);
      const layerNodes: ExpeditionDagNode[] = [];

      for (let lane = 0; lane < branchCount; lane++) {
        let type: ExpeditionNodeType = 'skirmish';
        if (isBossDepth) {
          type = 'act_boss';
        } else if (hasWaypointBranch && lane === 0) {
          type = 'waypoint';
        } else {
          const r = this.rng.nextFloat();
          type = r < 0.36 ? 'affix_abyss' : r < 0.62 ? 'relic_event' : 'skirmish';
        }

        const baseAreaLvl = Math.min(96, 81 + d);
        const isTz = type === 'affix_abyss' || type === 'act_boss' || this.rng.nextFloat() < 0.28;
        const affixes: string[] = [];
        const affixCount = type === 'act_boss' ? 2 : type === 'affix_abyss' ? 3 : 1;
        while (affixes.length < affixCount) {
          const picked = this.rng.pick(ELITE_AFFIX_POOL);
          if (!affixes.includes(picked)) affixes.push(picked);
        }

        const zoneTitle =
          type === 'act_boss'
            ? `第${actNum}幕魔神殿 · ${biome.boss}`
            : type === 'waypoint'
              ? `庇护所古路点 · ${biome.zones[0]}`
              : type === 'relic_event'
                ? `赫拉迪姆遗迹 · ${biome.zones[lane % biome.zones.length]}`
                : `${biome.zones[lane % biome.zones.length]}${isTz ? ' [恐怖裂隙]' : ''}`;

        const subtitle =
          type === 'act_boss'
            ? `守关魔神 · 击败开启 100% 完美撤离传送门并掉永恒余烬`
            : type === 'waypoint'
              ? `安全撤离锚点 · 可在此 100% 零损耗将全部脏包战利品入库`
              : type === 'relic_event'
                ? `神殿赐福 / 血契赌博 · 赋予仅本局生效的强力机制增益`
                : type === 'affix_abyss'
                  ? `深渊词缀：${affixes.join(' + ')} · 符文与 LP 权重倍增`
                  : `常规清剿 · 词缀：${affixes.join(' ')}`;

        layerNodes.push({
          nodeId: `d${d}_L${lane}`,
          depth: d,
          lane,
          actNumber: actNum,
          type,
          title: zoneTitle,
          subtitle,
          areaLevel: isTz ? Math.min(98, baseAreaLvl + 2) : baseAreaLvl,
          isTerrorZone: isTz,
          eliteAffixes: affixes,
          nextNodeIds: [],
          cleared: false,
        });
      }

      layers.push(layerNodes);
    }

    // 连接相邻层有向边，确保每个节点至少有 1 条出边且下层每个节点均可达
    for (let d = 0; d < MAX_EXPEDITION_DEPTH; d++) {
      const currLayer = layers[d];
      const nextLayer = layers[d + 1];
      for (let i = 0; i < currLayer.length; i++) {
        const primaryTarget = nextLayer[Math.min(i, nextLayer.length - 1)];
        currLayer[i].nextNodeIds.push(primaryTarget.nodeId);
        if (nextLayer.length > 1) {
          const altTarget = nextLayer[(i + 1) % nextLayer.length];
          if (!currLayer[i].nextNodeIds.includes(altTarget.nodeId)) {
            currLayer[i].nextNodeIds.push(altTarget.nodeId);
          }
        }
      }
      for (const nxt of nextLayer) {
        const covered = currLayer.some(c => c.nextNodeIds.includes(nxt.nodeId));
        if (!covered) {
          currLayer[currLayer.length - 1].nextNodeIds.push(nxt.nodeId);
        }
      }
    }

    this.nodes = layers.flat();
    this.status = 'in_camp';
    this.currentDepth = 0;
    this.currentNodeId = 'd0_camp';
    this.townPortalScrolls = 3;
    this.unsecuredBag = [];
    this.horadricLockbox = [];
    this.activeShrines = [];

    return this.getSnapshot();
  }

  public getSnapshot(): ExpeditionSnapshot {
    return {
      expeditionId: this.expeditionId,
      seed: this.seed,
      status: this.status,
      currentDepth: this.currentDepth,
      currentNodeId: this.currentNodeId,
      townPortalScrolls: this.townPortalScrolls,
      nodes: this.nodes.map(n => ({ ...n, nextNodeIds: [...n.nextNodeIds], eliteAffixes: [...n.eliteAffixes] })),
      unsecuredBag: this.unsecuredBag.map(x => ({ ...x })),
      horadricLockbox: this.horadricLockbox.map(x => ({ ...x })),
      activeShrines: this.activeShrines.map(s => ({ ...s })),
      metrics: calcDeliriumDepthMetrics(this.currentDepth, this.basePlayersCount),
    };
  }

  /** 推进至下一层可达分支节点 */
  public advanceToNode(targetNodeId: string): { ok: boolean; reason?: string; shrineTriggered?: EphemeralShrineBlessing } {
    if (this.status === 'fallen_hc') {
      return { ok: false, reason: '专家级角色已陨落封存，无法继续远征' };
    }
    const curr = this.nodes.find(n => n.nodeId === this.currentNodeId);
    const target = this.nodes.find(n => n.nodeId === targetNodeId);
    if (!curr || !target) {
      return { ok: false, reason: '目标远征节点不存在' };
    }
    if (!curr.nextNodeIds.includes(targetNodeId)) {
      return { ok: false, reason: '只能前往当前层相连的下一层分支节点' };
    }

    this.currentNodeId = target.nodeId;
    this.currentDepth = target.depth;
    this.status = 'delving';

    let shrineTriggered: EphemeralShrineBlessing | undefined;
    if (target.type === 'relic_event' && !target.cleared) {
      target.cleared = true;
      shrineTriggered = this.rng.pick(SHRINE_POOL);
      if (!this.activeShrines.some(s => s.id === shrineTriggered!.id)) {
        this.activeShrines.push({ ...shrineTriggered });
      }
    } else if (target.type === 'waypoint') {
      target.cleared = true;
    }

    return { ok: true, shrineTriggered };
  }

  public markCurrentNodeCleared(): void {
    const curr = this.nodes.find(n => n.nodeId === this.currentNodeId);
    if (curr) curr.cleared = true;
  }

  /**
   * 远征途中拾取战利品：自动对比赫拉迪姆保险匣（2 格）与随身脏包（16 格），高价值物品自动晋升入保险匣
   */
  public collectExpeditionLoot(item: SatchelItemMeta): { accepted: boolean; placedIn: 'lockbox' | 'dirty_bag' | 'overflow' } {
    const totalCount = this.horadricLockbox.length + this.unsecuredBag.length;
    if (totalCount >= MAX_LOCKBOX_SLOTS + MAX_DIRTY_BAG_SLOTS) {
      return { accepted: false, placedIn: 'overflow' };
    }

    const pool = [...this.horadricLockbox, ...this.unsecuredBag, { ...item }];
    pool.sort((a, b) => scoreLootLockboxPriority(b) - scoreLootLockboxPriority(a));

    this.horadricLockbox = pool.slice(0, MAX_LOCKBOX_SLOTS);
    this.unsecuredBag = pool.slice(MAX_LOCKBOX_SLOTS, MAX_LOCKBOX_SLOTS + MAX_DIRTY_BAG_SLOTS);

    const inLockbox = this.horadricLockbox.some(x => x.itemUid === item.itemUid);
    return { accepted: true, placedIn: inLockbox ? 'lockbox' : 'dirty_bag' };
  }

  /** 手动切换某件随身战利品是否锁定在 2 格赫拉迪姆保险匣内 */
  public togglePinInLockbox(itemUid: string): boolean {
    const all = [...this.horadricLockbox, ...this.unsecuredBag];
    const target = all.find(x => x.itemUid === itemUid);
    if (!target) return false;

    if (!target.pinnedInLockbox) {
      const pinnedNow = all.filter(x => x.pinnedInLockbox);
      if (pinnedNow.length >= MAX_LOCKBOX_SLOTS) {
        pinnedNow[pinnedNow.length - 1].pinnedInLockbox = false;
      }
      target.pinnedInLockbox = true;
    } else {
      target.pinnedInLockbox = false;
    }

    all.sort((a, b) => scoreLootLockboxPriority(b) - scoreLootLockboxPriority(a));
    this.horadricLockbox = all.slice(0, MAX_LOCKBOX_SLOTS);
    this.unsecuredBag = all.slice(MAX_LOCKBOX_SLOTS);
    return true;
  }

  /** 结局 ①：路点（Waypoint）或已击杀守关魔神房 100% 完美撤离 */
  public extractPerfectAtWaypointOrBoss(): { ok: boolean; reason?: string; receipt?: ExpeditionSettlementReceipt } {
    const curr = this.nodes.find(n => n.nodeId === this.currentNodeId);
    if (!curr) return { ok: false, reason: '无效节点状态' };

    const canPerfect =
      curr.type === 'camp' ||
      curr.type === 'waypoint' ||
      (curr.type === 'act_boss' && curr.cleared);

    if (!canPerfect) {
      return {
        ok: false,
        reason: '非路点或未击败守关魔神时无法完美撤离，仅可消耗回城卷轴紧急逃生（仅保底带出 2 格保险匣）',
      };
    }

    const secured = [
      ...this.horadricLockbox.map(x => x.itemUid),
      ...this.unsecuredBag.map(x => x.itemUid),
    ];

    const receipt: ExpeditionSettlementReceipt = {
      outcome: 'PERFECT_WAYPOINT_EXTRACT',
      depthReached: this.currentDepth,
      nodeTitle: curr.title,
      securedToSharedStashUids: secured,
      destroyedItemUids: [],
      ironGolemShattered: false,
      hardcoreCharacterSealed: false,
    };

    this.resetToCampAfterSettlement();
    return { ok: true, receipt };
  }

  /** 结局 ②：Gambit 或手动捏碎回城卷轴紧急撤离（仅带出 2 格赫拉迪姆保险匣，散落脏包） */
  public evacuateByTownPortal(): { ok: boolean; reason?: string; receipt?: ExpeditionSettlementReceipt } {
    if (this.townPortalScrolls <= 0) {
      return { ok: false, reason: '回城卷轴已耗尽，无法紧急开门逃生！' };
    }
    const curr = this.nodes.find(n => n.nodeId === this.currentNodeId);
    this.townPortalScrolls -= 1;

    const secured = this.horadricLockbox.map(x => x.itemUid);
    const destroyed = this.unsecuredBag.map(x => x.itemUid);

    const receipt: ExpeditionSettlementReceipt = {
      outcome: 'EMERGENCY_TP_SALVAGE',
      depthReached: this.currentDepth,
      nodeTitle: curr ? curr.title : '未知深渊',
      securedToSharedStashUids: secured,
      destroyedItemUids: destroyed,
      ironGolemShattered: false,
      hardcoreCharacterSealed: false,
    };

    this.resetToCampAfterSettlement();
    return { ok: true, receipt };
  }

  /** 结局 ③ / ④：角色生命归零结算（自动区分软核掉包碎铁魔 vs 专家级陨落入英灵殿） */
  public settleCharacterDefeat(
    realm: RealmMode,
    killerDescription: string
  ): ExpeditionSettlementReceipt {
    const curr = this.nodes.find(n => n.nodeId === this.currentNodeId);
    const nodeTitle = curr ? curr.title : '深渊裂隙';

    if (realm === 'hardcore') {
      // 专家级：角色永久封存英灵殿，2 格赫拉迪姆保险匣作为遗物继承至专家级公共大箱子
      const heirlooms = this.horadricLockbox.map(x => x.itemUid);
      const lostBag = this.unsecuredBag.map(x => x.itemUid);
      this.status = 'fallen_hc';
      this.unsecuredBag = [];
      this.horadricLockbox = [];
      this.activeShrines = [];

      return {
        outcome: 'HARDCORE_FALLEN',
        depthReached: this.currentDepth,
        nodeTitle,
        securedToSharedStashUids: heirlooms,
        destroyedItemUids: lostBag,
        ironGolemShattered: true,
        hardcoreCharacterSealed: true,
        epitaphSummary: `于远征第 ${this.currentDepth} 层【${nodeTitle}】力战陨落（致死源：${killerDescription}）`,
      };
    }

    // 软核模式：脏包全损，保险匣随机损毁 1 格、保留 1 格，钢铁石魔永久碎裂
    const keptLockbox: string[] = [];
    const lostLockbox: string[] = [];
    if (this.horadricLockbox.length > 0) {
      const dropIdx = this.rng.nextInt(0, this.horadricLockbox.length - 1);
      this.horadricLockbox.forEach((it, idx) => {
        if (idx === dropIdx && this.horadricLockbox.length > 1) lostLockbox.push(it.itemUid);
        else if (this.horadricLockbox.length === 1 && this.rng.nextFloat() < 0.5) lostLockbox.push(it.itemUid);
        else keptLockbox.push(it.itemUid);
      });
    }

    const destroyed = [...this.unsecuredBag.map(x => x.itemUid), ...lostLockbox];
    const depthReached = this.currentDepth;
    this.resetToCampAfterSettlement();

    return {
      outcome: 'SOFTCORE_WIPE',
      depthReached,
      nodeTitle,
      securedToSharedStashUids: keptLockbox,
      destroyedItemUids: destroyed,
      ironGolemShattered: true,
      hardcoreCharacterSealed: false,
    };
  }

  private resetToCampAfterSettlement(): void {
    this.status = 'extracted';
    this.currentDepth = 0;
    this.currentNodeId = 'd0_camp';
    this.unsecuredBag = [];
    this.horadricLockbox = [];
    this.activeShrines = [];
  }
}
