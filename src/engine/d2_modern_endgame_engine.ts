/**
 * 暗黑破坏神2（Diablo II）现代化终局进化扩展模块
 * 与 ./d2_loot_engine.ts 及 ./d2_combat_gambit_engine.ts 无缝集成，落地七大现代机制：
 * 1. 锻造潜能（Forging Potential, FP）：亮金/手工装备半定向锁词缀重铸、神圣数值洗练与潜能暴击免耗封盘
 * 2. 暗金传奇潜能（Legendary Potential, LP 1~3）：永恒祭坛吞噬同部位 4 词缀亮金，继承随机词缀盘活经典暗金
 * 3. 世界之石腐化（Worldstone Vaal Corruption）：不可逆四分支博弈（+1技能/减抗神级基底、强行开孔、词缀重铸、25%砖化变黄装）
 * 4. 破免护身符（Sunder Charms）：将怪物 >=100% 免疫强制破除锁定至 95%（代价自身同系抗性 -70%），衔接信念与减抗装备
 * 5. 无限堆叠通货抽屉（Currency Drawer）+ 自动化拾取与现场拆解过滤器（Auto-Salvage Loot Filter）
 * 6. 圣杯图鉴（Holy Grail Codex）：全暗金/符文收集自动解锁账号级永久舒适度与机制增益
 * 7. 庇护所异界星盘（Atlas Passive Tree）、动态恐怖地带（Terror Zones）肉鸽节点生成与异步奈非天幻影（Build Code）
 */

import {
  Diablo2LootEngine,
  SeededRng,
  type AffixDef,
  type GameDataRegistry,
  type ItemInstance,
  type RolledStatModifier,
  type StatKey,
  type StatModifierTemplate,
} from './d2_loot_engine.ts';

import type {
  CharacterClassId,
  CombatUnit,
  DamageElement,
  GambitRule,
} from './d2_combat_gambit_engine.ts';

export type ModernModifierSource =
  | RolledStatModifier['source']
  | 'legendary_fused'
  | 'worldstone_corrupt'
  | 'sunder_charm';

export interface ModernRolledModifier extends Omit<RolledStatModifier, 'source'> {
  source: ModernModifierSource;
}

export interface ModernItemInstance extends Omit<ItemInstance, 'modifiers'> {
  modifiers: ModernRolledModifier[];
  forgingPotential?: number;
  legendaryPotential?: number;
  isLegendaryFused?: boolean;
  corrupted?: boolean;
  corruptionOutcomeTag?: string;
  sunderElement?: DamageElement;
}

export type CraftingCurrencyKey =
  | 'arcane_dust'
  | 'blacksmith_shard'
  | 'worldstone_shard'
  | 'eternal_ember';

export interface CurrencyDrawerState {
  runes: Record<string, number>;
  materials: Record<CraftingCurrencyKey, number>;
}

export interface AutoSalvageFilterConfig {
  ignoreLowAndPlainBases: boolean;
  autoSalvageMagic: boolean;
  autoSalvageRareBelowAffixCount: number;
  highlightRuneMinOrder: number;
}

export interface HolyGrailState {
  unlockedUniqueIds: Set<string>;
  unlockedRunewordIds: Set<string>;
  unlockedRuneIds: Set<string>;
}

export interface HolyGrailBonuses {
  freeIdentification: boolean;
  bonusForgingPotential: number;
  lpSpawnChanceMultiplier: number;
  maxOfflineHours: number;
  bonusMf: number;
}

export interface AtlasNodeDef {
  id: string;
  name: string;
  description: string;
  maxRank: number;
  effect: {
    terrorZoneLevelBoost?: number;
    runeWeightMultiplier?: number;
    worldstoneShardDropChance?: number;
    lpChanceMultiplier?: number;
    enemyDamageMultiplier?: number;
  };
}

export type RoguelikeNodeType =
  | 'skirmish'
  | 'terror_zone'
  | 'elite_lair'
  | 'worldstone_altar'
  | 'camp_extraction'
  | 'act_boss';

export interface RoguelikeMapNode {
  id: string;
  depth: number;
  name: string;
  type: RoguelikeNodeType;
  areaLevel: number;
  partyFactorBonus: number;
  mapModifiers: string[];
  nextNodeIds: string[];
}

export interface NephalemBuildSnapshot {
  version: 1;
  heroName: string;
  classId: CharacterClassId;
  level: number;
  maxHp: number;
  stats: Partial<Record<StatKey, number>>;
  gambitLabels: string[];
  signatureBaseId: string;
}

export class Diablo2ModernEndgameEngine {
  private readonly registry: GameDataRegistry;
  private readonly lootEngine: Diablo2LootEngine;
  constructor(
    registry: GameDataRegistry,
    lootEngine: Diablo2LootEngine
  ) {
    this.registry = registry;
    this.lootEngine = lootEngine;
  }

  public upgradeDroppedItemToModern(
    rawItem: ItemInstance,
    grailBonuses: HolyGrailBonuses,
    atlasLpMult: number,
    rng: SeededRng
  ): ModernItemInstance {
    const modern: ModernItemInstance = {
      ...rawItem,
      modifiers: rawItem.modifiers.map((m) => ({ ...m })),
    };

    if (modern.quality === 'rare' || modern.quality === 'crafted') {
      modern.forgingPotential = rng.nextInt(22, 38) + grailBonuses.bonusForgingPotential;
    }

    if (modern.quality === 'unique') {
      const totalLpMult = grailBonuses.lpSpawnChanceMultiplier * atlasLpMult;
      const roll = rng.nextFloat();
      if (roll < 0.025 * totalLpMult) {
        modern.legendaryPotential = 3;
      } else if (roll < 0.11 * totalLpMult) {
        modern.legendaryPotential = 2;
      } else if (roll < 0.32 * totalLpMult) {
        modern.legendaryPotential = 1;
      } else {
        modern.legendaryPotential = 0;
      }
    }

    return modern;
  }

  public processLootWithFilter(
    item: ModernItemInstance,
    filter: AutoSalvageFilterConfig,
    drawer: CurrencyDrawerState,
    grail: HolyGrailState
  ): {
    outcome: 'stored_in_drawer' | 'auto_salvaged' | 'kept_in_backpack';
    summary: string;
  } {
    const base = this.registry.bases.get(item.baseId);

    if (base?.category === 'rune') {
      drawer.runes[item.baseId] = (drawer.runes[item.baseId] ?? 0) + 1;
      grail.unlockedRuneIds.add(item.baseId);
      return {
        outcome: 'stored_in_drawer',
        summary: `${item.displayName} 已自动收入通货抽屉（当前库存 ${drawer.runes[item.baseId]}）`,
      };
    }

    if (
      filter.ignoreLowAndPlainBases &&
      (item.quality === 'low_quality' || (item.quality === 'normal' && item.sockets === 0 && !item.ethereal))
    ) {
      drawer.materials.arcane_dust += 1;
      return {
        outcome: 'auto_salvaged',
        summary: `过滤器已自动分解普通底材【${item.displayName}】→ 奥术粉尘 +1`,
      };
    }

    if (filter.autoSalvageMagic && item.quality === 'magic' && item.sockets < 4) {
      const yieldDust = 3 + item.affixIds.length * 2;
      drawer.materials.arcane_dust += yieldDust;
      return {
        outcome: 'auto_salvaged',
        summary: `过滤器自动拆解蓝装【${item.displayName}】→ 奥术粉尘 +${yieldDust}`,
      };
    }

    if (
      item.quality === 'rare' &&
      item.affixIds.length < filter.autoSalvageRareBelowAffixCount
    ) {
      const yieldShard = 2 + item.affixIds.length;
      drawer.materials.blacksmith_shard += yieldShard;
      return {
        outcome: 'auto_salvaged',
        summary: `过滤器自动拆解过渡亮金【${item.displayName}】→ 铁匠碎块 +${yieldShard}`,
      };
    }

    if (item.quality === 'unique' && item.uniqueOrSetId) {
      grail.unlockedUniqueIds.add(item.uniqueOrSetId);
    }

    return {
      outcome: 'kept_in_backpack',
      summary: `拾取入包：【${item.identified ? item.displayName : '未鉴定的 ' + (base?.name ?? item.baseId)}】`,
    };
  }

  public craftWithForgingPotential(
    item: ModernItemInstance,
    mode: 'lock_prefix_reroll_suffix' | 'lock_suffix_reroll_prefix' | 'divine_reroll_values',
    drawer: CurrencyDrawerState,
    rng: SeededRng
  ): { success: boolean; criticalFree: boolean; fpSpent: number; message: string } {
    if (item.corrupted) {
      return { success: false, criticalFree: false, fpSpent: 0, message: '已腐化的装备词缀已被世界之石永久锁定，无法锻造' };
    }
    if (item.quality !== 'rare' && item.quality !== 'crafted') {
      return { success: false, criticalFree: false, fpSpent: 0, message: '仅亮金与手工装备拥有锻造潜能' };
    }
    if (!item.identified) {
      return { success: false, criticalFree: false, fpSpent: 0, message: '请先鉴定装备后再进行工艺锻造' };
    }
    const currentFp = item.forgingPotential ?? 0;
    if (currentFp <= 0) {
      return { success: false, criticalFree: false, fpSpent: 0, message: '锻造潜能已耗尽（0 FP），该装备已封盘定型' };
    }

    const dustCost = mode === 'divine_reroll_values' ? 6 : 10;
    const shardCost = mode === 'divine_reroll_values' ? 1 : 3;
    if (drawer.materials.arcane_dust < dustCost || drawer.materials.blacksmith_shard < shardCost) {
      return {
        success: false,
        criticalFree: false,
        fpSpent: 0,
        message: `工艺材料不足（需奥术粉尘 ${dustCost}、铁匠碎块 ${shardCost}）`,
      };
    }

    const base = this.registry.bases.get(item.baseId);
    if (!base) {
      return { success: false, criticalFree: false, fpSpent: 0, message: '未知的底材配置' };
    }

    drawer.materials.arcane_dust -= dustCost;
    drawer.materials.blacksmith_shard -= shardCost;

    const criticalFree = rng.nextFloat() < 0.15;
    const fpSpent = criticalFree ? 0 : Math.min(currentFp, rng.nextInt(4, 11));
    item.forgingPotential = currentFp - fpSpent;

    if (mode === 'divine_reroll_values') {
      const nextMods: ModernRolledModifier[] = [];
      for (const afxId of item.affixIds) {
        const afx = this.registry.affixes.find((a) => a.id === afxId);
        if (!afx) continue;
        for (const tmpl of afx.modifiers) {
          nextMods.push({
            stat: tmpl.stat,
            value: rng.nextInt(tmpl.min, tmpl.max),
            source: 'affix',
          });
        }
      }
      if (nextMods.length > 0) {
        item.modifiers = nextMods;
      }
      return {
        success: true,
        criticalFree,
        fpSpent,
        message: `${criticalFree ? '【锻造暴击·免耗潜能】' : `消耗 ${fpSpent} 点潜能：`}已神圣重铸所有词缀变量区间（剩余 ${item.forgingPotential} FP）`,
      };
    }

    const keepSlot = mode === 'lock_prefix_reroll_suffix' ? 'prefix' : 'suffix';
    const rerollSlot = keepSlot === 'prefix' ? 'suffix' : 'prefix';

    const keptAffixes = item.affixIds
      .map((id) => this.registry.affixes.find((a) => a.id === id))
      .filter((a): a is AffixDef => a !== undefined && a.slot === keepSlot);

    const usedGroups = new Set<string>(keptAffixes.map((a) => a.groupId));
    const newSlotCount = rng.nextInt(1, 2);
    const newlyRolled: AffixDef[] = [];

    for (let i = 0; i < newSlotCount; i++) {
      const pool = this.registry.affixes.filter(
        (a) =>
          a.slot === rerollSlot &&
          !a.magicOnly &&
          a.spawnAlvl <= item.alvl &&
          (a.maxAlvl === undefined || item.alvl <= a.maxAlvl) &&
          !usedGroups.has(a.groupId) &&
          a.allowedSubTypes.includes(base.subType)
      );
      const picked = rng.pickWeighted(pool, (a) => a.weight);
      if (!picked) break;
      newlyRolled.push(picked);
      usedGroups.add(picked.groupId);
    }

    const keptStatSet = new Set<StatKey>(
      keptAffixes.flatMap((a) => a.modifiers.map((m) => m.stat))
    );
    const preservedMods = item.modifiers.filter((m) => keptStatSet.has(m.stat));
    const rolledNewMods: ModernRolledModifier[] = [];
    for (const afx of newlyRolled) {
      for (const tmpl of afx.modifiers) {
        rolledNewMods.push({
          stat: tmpl.stat,
          value: rng.nextInt(tmpl.min, tmpl.max),
          source: 'affix',
        });
      }
    }

    item.affixIds = [...keptAffixes.map((a) => a.id), ...newlyRolled.map((a) => a.id)];
    item.modifiers = [...preservedMods, ...rolledNewMods];

    return {
      success: true,
      criticalFree,
      fpSpent,
      message: `${criticalFree ? '【锻造暴击·免耗潜能】' : `消耗 ${fpSpent} 点潜能：`}已锁定${keepSlot === 'prefix' ? '前缀' : '后缀'}并重塑 ${newlyRolled.length} 条新${rerollSlot === 'prefix' ? '前缀' : '后缀'}（剩余 ${item.forgingPotential} FP）`,
    };
  }

  public fuseLegendaryPotential(
    uniqueHost: ModernItemInstance,
    rareDonor: ModernItemInstance,
    drawer: CurrencyDrawerState,
    rng: SeededRng
  ): { success: boolean; inheritedMods: ModernRolledModifier[]; message: string } {
    if (uniqueHost.quality !== 'unique' || !uniqueHost.identified) {
      return { success: false, inheritedMods: [], message: '宿主必须是已鉴定的暗金装备' };
    }
    if (uniqueHost.isLegendaryFused) {
      return { success: false, inheritedMods: [], message: '该暗金已完成过永恒传奇融合，无法重复吞噬' };
    }
    const lp = uniqueHost.legendaryPotential ?? 0;
    if (lp <= 0) {
      return { success: false, inheritedMods: [], message: '该暗金传奇潜能为 0 LP，无法进行传奇吞噬' };
    }
    if (rareDonor.quality !== 'rare' || !rareDonor.identified || rareDonor.modifiers.length < 3) {
      return { success: false, inheritedMods: [], message: '祭品必须是已鉴定且至少具备 3 条属性词条的亮金装备' };
    }

    const hostBase = this.registry.bases.get(uniqueHost.baseId);
    const donorBase = this.registry.bases.get(rareDonor.baseId);
    if (!hostBase || !donorBase || hostBase.category !== donorBase.category) {
      return { success: false, inheritedMods: [], message: '宿主暗金与祭品亮金必须属于同一大类装备部位' };
    }
    if (drawer.materials.eternal_ember < 1) {
      return { success: false, inheritedMods: [], message: '缺少【永恒余烬】（击败肉鸽关底魔神产出）' };
    }

    drawer.materials.eternal_ember -= 1;

    const pool = [...rareDonor.modifiers];
    const inheritedMods: ModernRolledModifier[] = [];
    const pickCount = Math.min(lp, pool.length);

    for (let i = 0; i < pickCount; i++) {
      const idx = rng.nextInt(0, pool.length - 1);
      const chosen = pool.splice(idx, 1)[0];
      const fusedMod: ModernRolledModifier = {
        stat: chosen.stat,
        value: chosen.value,
        source: 'legendary_fused',
      };
      uniqueHost.modifiers.push(fusedMod);
      inheritedMods.push(fusedMod);
    }

    uniqueHost.isLegendaryFused = true;
    uniqueHost.displayName = `传奇·${uniqueHost.displayName}`;

    return {
      success: true,
      inheritedMods,
      message: `永恒融合成功！【${uniqueHost.displayName}】吞噬了亮金祭品，完美继承 ${inheritedMods.length} 条传奇词缀！`,
    };
  }

  public corruptWithWorldstoneShard(
    item: ModernItemInstance,
    drawer: CurrencyDrawerState,
    rng: SeededRng
  ): {
    success: boolean;
    outcome: 'godly_implicit' | 'max_sockets' | 'enhanced_roll' | 'bricked' | 'error';
    message: string;
  } {
    if (item.corrupted) {
      return { success: false, outcome: 'error', message: '该装备已承受过世界之石腐化，无法再次投入祭坛' };
    }
    if (!item.identified) {
      return { success: false, outcome: 'error', message: '请先鉴定装备再投入世界之石腐化祭坛' };
    }
    if (drawer.materials.worldstone_shard < 1) {
      return { success: false, outcome: 'error', message: '缺少【世界之石碎片】（恐怖地带与精英金怪掉落）' };
    }

    const base = this.registry.bases.get(item.baseId);
    if (!base) {
      return { success: false, outcome: 'error', message: '未知的底材类型' };
    }

    drawer.materials.worldstone_shard -= 1;
    item.corrupted = true;
    item.forgingPotential = 0;

    const branchRoll = rng.nextFloat();

    if (branchRoll < 0.25) {
      const godlyPool: Array<{ label: string; mod: StatModifierTemplate }> = [
        { label: '+1 所有技能', mod: { stat: 'all_skills', min: 1, max: 1 } },
        { label: '+10% 快速施法速度', mod: { stat: 'faster_cast_rate', min: 10, max: 10 } },
        { label: '-8% 敌人闪电抗性', mod: { stat: 'enemy_light_res_pierce', min: 8, max: 8 } },
        { label: '+8% 物理伤害减少', mod: { stat: 'damage_reduced_pct', min: 8, max: 8 } },
      ];
      const picked = godlyPool[rng.nextInt(0, godlyPool.length - 1)];
      item.modifiers.push({
        stat: picked.mod.stat,
        value: picked.mod.max,
        source: 'worldstone_corrupt',
      });
      item.corruptionOutcomeTag = `腐化神恩 (${picked.label})`;
      return {
        success: true,
        outcome: 'godly_implicit',
        message: `红光冲天！【${item.displayName}】腐化大成功，额外觉醒神级基底：${picked.label}！`,
      };
    }

    if (branchRoll < 0.5) {
      const maxSoc = base.maxSocketsByIlvl[2];
      if (!item.activeRunewordId && maxSoc > item.sockets) {
        item.sockets = maxSoc;
        item.corruptionOutcomeTag = `腐化满孔 (${maxSoc}孔)`;
        return {
          success: true,
          outcome: 'max_sockets',
          message: `世界之石撕裂了装备结构！【${item.displayName}】被强行贯穿出满额 ${maxSoc} 个插槽！`,
        };
      } else {
        item.modifiers.push({
          stat: 'all_resistances',
          value: 12,
          source: 'worldstone_corrupt',
        });
        item.corruptionOutcomeTag = '腐化棱镜 (+12全抗)';
        return {
          success: true,
          outcome: 'godly_implicit',
          message: `世界之石共鸣！【${item.displayName}】额外凝结 +12 所有抗性腐化词条！`,
        };
      }
    }

    if (branchRoll < 0.75) {
      if (item.modifiers.length > 0) {
        const idx = rng.nextInt(0, item.modifiers.length - 1);
        const targetMod = item.modifiers[idx];
        const boost = Math.max(1, Math.ceil(targetMod.value * 0.2));
        targetMod.value += boost;
      }
      item.corruptionOutcomeTag = '腐化超载 (+20%词缀突破)';
      return {
        success: true,
        outcome: 'enhanced_roll',
        message: `能量过载！【${item.displayName}】的核心词缀突破原版上限，获得 20% 腐化增幅！`,
      };
    }

    const bricked = this.lootEngine.instantiateDroppedItem(
      base,
      { unique: 0, set: 0, rare: 1024, magic: 1024 },
      { monsterLevel: item.ilvl, playerMf: 0, partyFactor: 1, droppedUniquesInRun: new Set() },
      rng
    );
    item.quality = 'rare';
    item.activeRunewordId = undefined;
    item.uniqueOrSetId = undefined;
    item.socketedItems = [];
    item.sockets = 0;
    item.legendaryPotential = undefined;
    item.isLegendaryFused = false;
    item.identified = true;
    item.displayName = `崩坏之 ${base.name}`;
    item.affixIds = bricked.affixIds;
    item.modifiers = bricked.modifiers.map((m) => ({ ...m }));
    item.corruptionOutcomeTag = '腐化砖化 (崩解为亮金)';

    return {
      success: true,
      outcome: 'bricked',
      message: `祭坛发生剧烈坍缩……你的装备不幸【砖化】，原有暗金/符文之力彻底瓦解成了随机亮金【${item.displayName}】！`,
    };
  }

  public createSunderCharm(element: 'lightning' | 'fire' | 'cold' | 'physical', rng: SeededRng): ModernItemInstance {
    const names: Record<typeof element, string> = {
      lightning: '破空裂隙（破电免超大护身符）',
      fire: '烈焰裂隙（破火免超大护身符）',
      cold: '寒冰裂隙（破冰免超大护身符）',
      physical: '碎骨裂隙（破物免超大护身符）',
    };
    const penaltyStatMap: Record<typeof element, StatKey> = {
      lightning: 'lightning_resist',
      fire: 'fire_resist',
      cold: 'cold_resist',
      physical: 'damage_reduced_pct',
    };
    const penalty = element === 'physical' ? -15 : -rng.nextInt(70, 80);

    return {
      uid: rng.nextUid('sunder'),
      baseId: 'grand_charm_sunder',
      displayName: names[element],
      quality: 'unique',
      ilvl: 87,
      alvl: 87,
      identified: true,
      ethereal: false,
      maxDurability: 0,
      sockets: 0,
      socketedItems: [],
      affixIds: [],
      sunderElement: element,
      modifiers: [
        {
          stat: penaltyStatMap[element],
          value: penalty,
          source: 'sunder_charm',
        },
      ],
    };
  }

  public applySunderCharmsToEnemies(
    backpackCharms: ModernItemInstance[],
    enemies: CombatUnit[]
  ): void {
    const sunderElements = new Set<DamageElement>();
    for (const item of backpackCharms) {
      if (item.sunderElement) sunderElements.add(item.sunderElement);
    }
    if (sunderElements.size === 0) return;

    for (const enemy of enemies) {
      for (const elem of sunderElements) {
        if (enemy.resistances[elem] >= 100) {
          enemy.resistances[elem] = 95;
        }
      }
    }
  }

  public evaluateHolyGrailBonuses(grail: HolyGrailState): HolyGrailBonuses {
    const uniqueCount = grail.unlockedUniqueIds.size;
    const rwCount = grail.unlockedRunewordIds.size;
    const runeCount = grail.unlockedRuneIds.size;
    const totalMilestones = uniqueCount + rwCount;

    return {
      freeIdentification: uniqueCount >= 1 || rwCount >= 1,
      bonusForgingPotential: Math.min(20, totalMilestones * 2),
      lpSpawnChanceMultiplier: Number((1 + Math.min(1.0, uniqueCount * 0.12)).toFixed(2)),
      maxOfflineHours: 8 + Math.min(16, Math.floor((totalMilestones + runeCount) / 2) * 2),
      bonusMf: Math.min(50, uniqueCount * 5 + rwCount * 5),
    };
  }

  public generateRoguelikeExpeditionMap(
    heroLevel: number,
    terrorZoneBoost: number,
    rng: SeededRng
  ): RoguelikeMapNode[] {
    const zoneNames = [
      ['冰冷之原', '埋骨之地'],
      ['石块旷野', '崔斯特瑞姆废墟'],
      ['黑色荒地·遗忘高塔', '修道院地下墓穴'],
      ['混沌避难所外围', '赫拉迪姆先祖营地'],
      ['世界之石大殿（巴尔王座）'],
    ];

    const nodes: RoguelikeMapNode[] = [];
    let prevDepthIds: string[] = [];

    for (let depth = 0; depth < zoneNames.length; depth++) {
      const layerNames = zoneNames[depth];
      const currentDepthIds: string[] = [];

      for (let idx = 0; idx < layerNames.length; idx++) {
        const id = `node_d${depth}_${idx}`;
        currentDepthIds.push(id);

        let type: RoguelikeNodeType = 'skirmish';
        if (depth === zoneNames.length - 1) {
          type = 'act_boss';
        } else if (depth === 3 && idx === 1) {
          type = 'camp_extraction';
        } else if (depth === 2 && idx === 1) {
          type = 'worldstone_altar';
        } else if (rng.nextFloat() < 0.45) {
          type = 'terror_zone';
        } else {
          type = 'elite_lair';
        }

        const baseAreaLvl = Math.min(85, 79 + depth * 2);
        const areaLevel =
          type === 'terror_zone' || type === 'act_boss'
            ? Math.min(96, Math.max(baseAreaLvl, heroLevel + 2 + terrorZoneBoost))
            : baseAreaLvl;

        const mapModifiers: string[] = [];
        if (type === 'terror_zone') {
          mapModifiers.push(`恐怖地带 Lv.${areaLevel}：暗金 LP 潜能率翻倍，精英掉落世界之石碎片`);
        } else if (type === 'elite_lair') {
          mapModifiers.push('金怪密度提升：等效组队人数 +2，怪物附带闪电强化');
        } else if (type === 'worldstone_altar') {
          mapModifiers.push('上古裂隙：免费赠送 1 枚世界之石碎片与 1 枚永恒余烬');
        } else if (type === 'camp_extraction') {
          mapModifiers.push('安全撤离点：可将随身战利品全部转入永久仓库并回满药水');
        } else if (type === 'act_boss') {
          mapModifiers.push('地狱魔神镇守：首杀级 TC 掉率因子，必掉永恒余烬');
        }

        nodes.push({
          id,
          depth,
          name: layerNames[idx],
          type,
          areaLevel,
          partyFactorBonus: type === 'elite_lair' || type === 'terror_zone' ? 2 : 0,
          mapModifiers,
          nextNodeIds: [],
        });
      }

      if (prevDepthIds.length > 0) {
        for (const pid of prevDepthIds) {
          const parentNode = nodes.find((n) => n.id === pid);
          if (parentNode) {
            parentNode.nextNodeIds = [...currentDepthIds];
          }
        }
      }
      prevDepthIds = currentDepthIds;
    }

    return nodes;
  }

  public exportNephalemBuildCode(
    hero: CombatUnit,
    gambits: GambitRule[],
    signatureBaseId = 'diadem'
  ): string {
    const snapshot: NephalemBuildSnapshot = {
      version: 1,
      heroName: hero.name,
      classId: hero.classId,
      level: hero.level,
      maxHp: hero.maxHp,
      stats: hero.stats,
      gambitLabels: gambits.filter((g) => g.enabled).slice(0, 4).map((g) => g.label),
      signatureBaseId,
    };
    const json = JSON.stringify(snapshot);
    const encoded = typeof btoa === 'function'
      ? btoa(encodeURIComponent(json))
      : Buffer.from(encodeURIComponent(json), 'utf-8').toString('base64');
    return `D2R-IDLE-${encoded}`;
  }

  public spawnPhantomInvaderFromBuildCode(buildCode: string): CombatUnit | null {
    try {
      const raw = buildCode.replace(/^D2R-IDLE-/, '').trim();
      const decoded = typeof atob === 'function'
        ? decodeURIComponent(atob(raw))
        : decodeURIComponent(Buffer.from(raw, 'base64').toString('utf-8'));
      const snap = JSON.parse(decoded) as NephalemBuildSnapshot;
      if (snap.version !== 1 || !snap.heroName) return null;

      return {
        uid: `phantom_${Date.now()}`,
        name: `堕落奈非天幻影·${snap.heroName}`,
        team: 'enemy',
        isElite: true,
        isBoss: true,
        classId: snap.classId,
        level: Math.min(99, snap.level + 2),
        hp: Math.max(12000, snap.maxHp * 12),
        maxHp: Math.max(12000, snap.maxHp * 12),
        mana: 1000,
        maxMana: 1000,
        attackRating: 8200,
        defense: 3200,
        weaponWsm: -10,
        weaponBaseDamage: [220, 390],
        stats: {
          ...snap.stats,
          increased_attack_speed: 40,
        },
        resistances: {
          physical: 35,
          magic: 30,
          fire: 75,
          cold: 75,
          lightning: 80,
          poison: 75,
        },
        dropTcId: 'tc_hell_boss_85',
        actionState: { kind: 'idle' },
        castingDelayRemainingTicks: 0,
        statuses: [],
      };
    } catch {
      return null;
    }
  }
}
