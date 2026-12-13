/**
 * Core-Sim v2 4x4 Orthogonal Tag Keystone Transmuter Matrix (`src/core-sim/v2/keystoneMatrix.ts`)
 * Replaces O(N^2) hardcoded `pri+sec` branches with 16 balanced `[DeliveryArchetypeTag] x [InfusionArchetypeTag]`
 * transmuters (each strictly budgeted at 20 BP and normalized by `skill.procCoeff`).
 * Supports optional non-mechanical flavor overrides for iconic pairs.
 */

import {
  AggregatedStatsV2,
  AuraAndCurseStripV2,
  DeliveryArchetypeTag,
  ElementId,
  EnemyTargetV2,
  InfusionArchetypeTag,
  KeystoneFlavorOverrideV2,
  KeystoneTransmuterSpecV2,
  MasteryPluginId,
  SkillSpecV2,
} from './types';
import {
  calcKeystoneSynergyAuxMultiplier,
  resolveEnemyEffectiveResV2,
} from './damageEngine';

export const KEYSTONE_MATRIX_16_V2: Record<string, KeystoneTransmuterSpecV2> = {
  'Strike×Tempest': {
    id: 'ks_strike_tempest',
    deliveryTag: 'Strike',
    infusionTag: 'Tempest',
    defaultTitle: '【迅雷残影·超频剑契】',
    mechanicSummary: '近战命中按触发系数积攒静电荷，释放无前摇副系连锁电弧并缩减连击后摇',
    budgetBp: 20,
    normalizedThroughputBonusPct: 6,
    normalizedProcBasePower: 145,
    normalizedDefenseWardPct: 3,
  },
  'Strike×Cataclysm': {
    id: 'ks_strike_cataclysm',
    deliveryTag: 'Strike',
    infusionTag: 'Cataclysm',
    defaultTitle: '【崩星碎甲·灾变重契】',
    mechanicSummary: '近战重击引爆脚下副系坍缩震波，剥离周围目标抗性并推迟敌方动作读条',
    budgetBp: 20,
    normalizedThroughputBonusPct: 5,
    normalizedProcBasePower: 165,
    normalizedDefenseWardPct: 4,
  },
  'Strike×Slaughter': {
    id: 'ks_strike_slaughter',
    deliveryTag: 'Strike',
    infusionTag: 'Slaughter',
    defaultTitle: '【嗜血处决·断头血契】',
    mechanicSummary: '近战命中流血或半血目标放大处决威力，压碎或击杀触发鲜血顺劈与瞬回',
    budgetBp: 20,
    normalizedThroughputBonusPct: 7,
    normalizedProcBasePower: 155,
    normalizedDefenseWardPct: 4,
  },
  'Strike×Bastion': {
    id: 'ks_strike_bastion',
    deliveryTag: 'Strike',
    infusionTag: 'Bastion',
    defaultTitle: '【圣铠反击·不屈壁契】',
    mechanicSummary: '近战挥击叠加硬化吸收盾，格挡/闪避/受击时自动反震副系守护新星',
    budgetBp: 20,
    normalizedThroughputBonusPct: 3,
    normalizedProcBasePower: 115,
    normalizedDefenseWardPct: 11,
  },

  'Barrage×Tempest': {
    id: 'ks_barrage_tempest',
    deliveryTag: 'Barrage',
    infusionTag: 'Tempest',
    defaultTitle: '【超导折射·疾电弹契】',
    mechanicSummary: '投射与连锁弹幕获得额外折射脉冲，每次贯穿或弹跳迸发副系感电火花',
    budgetBp: 20,
    normalizedThroughputBonusPct: 7,
    normalizedProcBasePower: 148,
    normalizedDefenseWardPct: 3,
  },
  'Barrage×Cataclysm': {
    id: 'ks_barrage_cataclysm',
    deliveryTag: 'Barrage',
    infusionTag: 'Cataclysm',
    defaultTitle: '【湮灭弹头·奇点爆契】',
    mechanicSummary: '弹幕连续命中同一目标引爆副系微型奇点溅射，补齐单点弹幕群清短板',
    budgetBp: 20,
    normalizedThroughputBonusPct: 6,
    normalizedProcBasePower: 162,
    normalizedDefenseWardPct: 3,
  },
  'Barrage×Slaughter': {
    id: 'ks_barrage_slaughter',
    deliveryTag: 'Barrage',
    infusionTag: 'Slaughter',
    defaultTitle: '【穿心死穴·猎杀箭契】',
    mechanicSummary: '弹幕贯穿与暴击联动转化撕裂流血，对首领叠满死穴印记触发碎骨追击',
    budgetBp: 20,
    normalizedThroughputBonusPct: 7,
    normalizedProcBasePower: 156,
    normalizedDefenseWardPct: 3,
  },
  'Barrage×Bastion': {
    id: 'ks_barrage_bastion',
    deliveryTag: 'Barrage',
    infusionTag: 'Bastion',
    defaultTitle: '【幻影齐射·圣卫弓契】',
    mechanicSummary: '后排凝聚副系守护幻影协同点射，且投射命中持续为自身护盾与随从充能',
    budgetBp: 20,
    normalizedThroughputBonusPct: 4,
    normalizedProcBasePower: 120,
    normalizedDefenseWardPct: 10,
  },

  'Field×Tempest': {
    id: 'ks_field_tempest',
    deliveryTag: 'Field',
    infusionTag: 'Tempest',
    defaultTitle: '【谐振超频·星轨域契】',
    mechanicSummary: '持续力场/环绕锤/射线跳伤频率加快，每第4跳迸发副系电浆超频脉冲',
    budgetBp: 20,
    normalizedThroughputBonusPct: 8,
    normalizedProcBasePower: 138,
    normalizedDefenseWardPct: 3,
  },
  'Field×Cataclysm': {
    id: 'ks_field_cataclysm',
    deliveryTag: 'Field',
    infusionTag: 'Cataclysm',
    defaultTitle: '【视界熔毁·焦土灾契】',
    mechanicSummary: '领域中心生成聚怪减速引力场，驻留领域内的敌人递增承受副系破抗灼烧',
    budgetBp: 20,
    normalizedThroughputBonusPct: 6,
    normalizedProcBasePower: 160,
    normalizedDefenseWardPct: 4,
  },
  'Field×Slaughter': {
    id: 'ks_field_slaughter',
    deliveryTag: 'Field',
    infusionTag: 'Slaughter',
    defaultTitle: '【锋刃风暴·割裂域契】',
    mechanicSummary: '法术领域夹杂高频副系割裂残片，按折算系数施加撕裂禁疗并反哺生命回复',
    budgetBp: 20,
    normalizedThroughputBonusPct: 6,
    normalizedProcBasePower: 150,
    normalizedDefenseWardPct: 5,
  },
  'Field×Bastion': {
    id: 'ks_field_bastion',
    deliveryTag: 'Field',
    infusionTag: 'Bastion',
    defaultTitle: '【圣域壁垒·棱镜界契】',
    mechanicSummary: '身处己方力场或环绕阵中获得常驻吸收护盾与防打断，破盾时震退近身敌群',
    budgetBp: 20,
    normalizedThroughputBonusPct: 3,
    normalizedProcBasePower: 112,
    normalizedDefenseWardPct: 12,
  },

  'Command×Tempest': {
    id: 'ks_command_tempest',
    deliveryTag: 'Command',
    infusionTag: 'Tempest',
    defaultTitle: '【魂电导流·超载统契】',
    mechanicSummary: '统御召唤物与哨卫攻速提升，主角施法时副系电弧在己方构装体间弹跳齐射',
    budgetBp: 20,
    normalizedThroughputBonusPct: 7,
    normalizedProcBasePower: 146,
    normalizedDefenseWardPct: 4,
  },
  'Command×Cataclysm': {
    id: 'ks_command_cataclysm',
    deliveryTag: 'Command',
    infusionTag: 'Cataclysm',
    defaultTitle: '【献祭爆破·瘟疫统契】',
    mechanicSummary: '构装超载或耗尸攻击时引爆大范围副系破抗疫爆，快速瓦解密集精英怪群',
    budgetBp: 20,
    normalizedThroughputBonusPct: 6,
    normalizedProcBasePower: 164,
    normalizedDefenseWardPct: 4,
  },
  'Command×Slaughter': {
    id: 'ks_command_slaughter',
    deliveryTag: 'Command',
    infusionTag: 'Slaughter',
    defaultTitle: '【狼群狩猎·碎骨统契】',
    mechanicSummary: '统御实体继承主角部分暴击与撕裂率，集火同一首领时叠加围猎破甲印记',
    budgetBp: 20,
    normalizedThroughputBonusPct: 7,
    normalizedProcBasePower: 154,
    normalizedDefenseWardPct: 4,
  },
  'Command×Bastion': {
    id: 'ks_command_bastion',
    deliveryTag: 'Command',
    infusionTag: 'Bastion',
    defaultTitle: '【不朽军阵·护主统契】',
    mechanicSummary: '统御军团驻场韧性提升，主动为本体分摊致命直伤并持续涌动圣光回血波',
    budgetBp: 20,
    normalizedThroughputBonusPct: 4,
    normalizedProcBasePower: 114,
    normalizedDefenseWardPct: 12,
  },
};

const flavorOverrideRegistry = new Map<string, KeystoneFlavorOverrideV2>();

export function registerKeystoneFlavorOverrideV2(override: KeystoneFlavorOverrideV2): void {
  flavorOverrideRegistry.set(`${override.priMastery}+${override.secMastery}`, override);
}

// Seed a few iconic lore flavor overrides (purely visual/title — zero numerical privilege!)
[
  {
    priMastery: 'storm_sorcery',
    secMastery: 'necrotic_artifice',
    customTitle: '【圣骸引雷仪】',
    vfxKey: 'vfx_bone_lightning',
    loreLine: '苍白引雷使招牌基石：骸骨与雷暴共鸣折射次级天罚电弧',
  },
  {
    priMastery: 'holy_crusader',
    secMastery: 'horadric_arcanist',
    customTitle: '【撒卡兰姆星轨锤仪】',
    vfxKey: 'vfx_astral_hammer_orbit',
    loreLine: '星轨圣堂招牌基石：神圣祝锤循赫拉迪姆星盘超频公转',
  },
  {
    priMastery: 'shadow_assassin',
    secMastery: 'zealot_penitent',
    customTitle: '【亚瑞特影血断头契】',
    vfxKey: 'vfx_crimson_dragon_claw',
    loreLine: '血影行刑官招牌基石：武学终结踢击裹挟沸血顺劈震波',
  },
  {
    priMastery: 'valkyrie_ranger',
    secMastery: 'primal_druid',
    customTitle: '【朔风霜月狼猎契】',
    vfxKey: 'vfx_frost_wolf_volley',
    loreLine: '霜月猎神招牌基石：穿云箭雨与荒野猎群同步撕裂死穴',
  },
].forEach(registerKeystoneFlavorOverrideV2);

export interface ResolvedKeystoneV2 {
  awakened: boolean;
  matrixKey: string;
  spec: KeystoneTransmuterSpecV2;
  displayTitle: string;
  vfxKey: string;
  hasFlavorOverride: boolean;
}

export function resolveKeystoneForTagsV2(
  priMastery: MasteryPluginId,
  secMastery: MasteryPluginId,
  deliveryTag: DeliveryArchetypeTag,
  infusionTag: InfusionArchetypeTag,
  secAllocatedPts: number
): ResolvedKeystoneV2 {
  const matrixKey = `${deliveryTag}×${infusionTag}`;
  const spec = KEYSTONE_MATRIX_16_V2[matrixKey];
  if (!spec) {
    throw new Error(`Invalid 4x4 Keystone tag intersection: ${matrixKey}`);
  }
  const ov = flavorOverrideRegistry.get(`${priMastery}+${secMastery}`);
  return {
    awakened: Math.floor(secAllocatedPts || 0) >= 6,
    matrixKey,
    spec,
    displayTitle: ov ? ov.customTitle : spec.defaultTitle,
    vfxKey: ov ? ov.vfxKey : `vfx_${spec.id}`,
    hasFlavorOverride: Boolean(ov),
  };
}

/**
 * Evaluates the normalized auxiliary proc DPS and EHP ward multiplier of the 6-pt Keystone.
 * Strictly returns 0 below 6 secondary points!
 * Scales with `keystone_synergy_pct` (which is isolated from main skill Bucket 3 More).
 */
export function evalKeystoneAuxContributionV2(params: {
  keystone: ResolvedKeystoneV2;
  mainSkill: SkillSpecV2;
  actionsPerSecond: number;
  heroLevel: number;
  secConversionElem: ElementId;
  stats: AggregatedStatsV2;
  enemy: EnemyTargetV2;
  auraCurse?: AuraAndCurseStripV2;
}): {
  throughputBonusPct: number;
  keystoneProcDps: number;
  defenseWardMoreMult: number;
} {
  const {
    keystone,
    mainSkill,
    actionsPerSecond,
    heroLevel,
    secConversionElem,
    stats,
    enemy,
    auraCurse,
  } = params;

  if (!keystone.awakened) {
    return { throughputBonusPct: 0, keystoneProcDps: 0, defenseWardMoreMult: 1.0 };
  }

  const ksAuxMult = calcKeystoneSynergyAuxMultiplier(stats.keystone_synergy_pct || 0);
  const lvlScale = 1 + Math.max(0, heroLevel - 1) * 0.085;
  const resInfo = resolveEnemyEffectiveResV2(enemy, secConversionElem, stats, auraCurse);
  // Normalized by procCoeff * actionsPerSecond (capped around standard 2.2 procs/s equivalent)
  const normalizedTriggerRate = Math.min(
    2.6,
    actionsPerSecond * mainSkill.procCoeff * Math.max(1, mainSkill.strikesPerAction * 0.55)
  );
  const rawProcHit = keystone.spec.normalizedProcBasePower * lvlScale * ksAuxMult;
  const mitigatedProcHit = rawProcHit * resInfo.mitigationMult;
  const keystoneProcDps = Number((mitigatedProcHit * normalizedTriggerRate).toFixed(2));

  const wardBonus = (keystone.spec.normalizedDefenseWardPct / 100) * Math.min(1.6, ksAuxMult);
  const defenseWardMoreMult = Number((1 + wardBonus).toFixed(4));

  return {
    throughputBonusPct: keystone.spec.normalizedThroughputBonusPct,
    keystoneProcDps,
    defenseWardMoreMult,
  };
}
