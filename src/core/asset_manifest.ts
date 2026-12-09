/**
 * 三代视觉主题资产映射表（同一套语义 assetKey 同时支持：哥特纯文字 / FC 8-Bit 像素 / 八方旅人 HD-2D 剧场）
 */

import type {
  ThemeAssetEntry,
  VisualAssetManifest,
  VisualThemeTier,
} from './render_protocol.ts';

const SHARED_ASSET_ENTRIES: Record<string, ThemeAssetEntry> = {
  hero_sorceress: {
    assetKey: 'hero_sorceress',
    displayName: '冰雷女巫·伊森德拉',
    text: { glyph: '✦', colorHex: '#fde68a', roleTag: '远程元素主核' },
    fc8Bit: {
      primaryHex: '#60a5fa',
      secondaryHex: '#fde047',
      accentHex: '#ffffff',
      // 8x8 复古女巫像素点阵掩码（尖顶法帽 + 披风 + 法杖）
      spriteRows8x8: [0x18, 0x3c, 0x7e, 0x3d, 0x3d, 0x7d, 0x6d, 0x45],
      scale: 4,
    },
    hd2d: {
      billboardHeightUnits: 1.55,
      tintHex: '#93c5fd',
      emissiveHex: '#38bdf8',
      pointLightRadius: 2.6,
      pointLightIntensity: 0.75,
      castLongShadow: true,
    },
  },
  merc_act2_guard: {
    assetKey: 'merc_act2_guard',
    displayName: '第二幕枪兵·米山',
    text: { glyph: '⛨', colorHex: '#6ee7b7', roleTag: '前排信念肉盾' },
    fc8Bit: {
      primaryHex: '#34d399',
      secondaryHex: '#d97706',
      accentHex: '#e5e7eb',
      // 8x8 铁盔长柄枪兵点阵
      spriteRows8x8: [0x39, 0x7d, 0x39, 0x7f, 0x79, 0x39, 0x69, 0x69],
      scale: 4,
    },
    hd2d: {
      billboardHeightUnits: 1.72,
      tintHex: '#6ee7b7',
      emissiveHex: '#10b981',
      pointLightRadius: 3.1, // 无限信念绿光环照亮前排地面
      pointLightIntensity: 0.65,
      castLongShadow: true,
    },
  },
  mob_death_lord_elite: {
    assetKey: 'mob_death_lord_elite',
    displayName: '闪电强化·死神领主',
    text: { glyph: '☠', colorHex: '#fbbf24', roleTag: '地狱金怪' },
    fc8Bit: {
      primaryHex: '#ef4444',
      secondaryHex: '#facc15',
      accentHex: '#fef08a',
      // 8x8 双角牛头死神领主双斧点阵
      spriteRows8x8: [0xc3, 0x7e, 0xff, 0xdb, 0xff, 0x7e, 0x66, 0xc3],
      scale: 5,
    },
    hd2d: {
      billboardHeightUnits: 2.15,
      tintHex: '#fca5a5',
      emissiveHex: '#f59e0b',
      pointLightRadius: 2.8,
      pointLightIntensity: 0.85,
      castLongShadow: true,
    },
  },
  mob_minion_hell: {
    assetKey: 'mob_minion_hell',
    displayName: '地狱死神侍从',
    text: { glyph: '⚔', colorHex: '#d6d3d1', roleTag: '狂热爪牙' },
    fc8Bit: {
      primaryHex: '#a8a29e',
      secondaryHex: '#dc2626',
      accentHex: '#f5f5f4',
      spriteRows8x8: [0x3c, 0x7e, 0x5a, 0x7e, 0x3c, 0x7e, 0x66, 0x42],
      scale: 4,
    },
    hd2d: {
      billboardHeightUnits: 1.65,
      tintHex: '#d6d3d1',
      castLongShadow: true,
    },
  },
  hero_necromancer: {
    assetKey: 'hero_necromancer',
    displayName: '构装死灵法师',
    text: { glyph: '💀', colorHex: '#c084fc', roleTag: '亡骸与魔像统御' },
    fc8Bit: { primaryHex: '#a855f7', secondaryHex: '#e5e7eb', accentHex: '#22c55e', spriteRows8x8: [0x3c, 0x7e, 0x5a, 0x3c, 0x7e, 0x7e, 0x5a, 0x42], scale: 4 },
    hd2d: { billboardHeightUnits: 1.62, tintHex: '#d8b4fe', emissiveHex: '#a855f7', pointLightRadius: 2.7, pointLightIntensity: 0.8, castLongShadow: true },
  },
  hero_arcanist: {
    assetKey: 'hero_arcanist',
    displayName: '赫拉迪姆时序学者',
    text: { glyph: '⏳', colorHex: '#fb923c', roleTag: '热量超频减延迟' },
    fc8Bit: { primaryHex: '#fb923c', secondaryHex: '#38bdf8', accentHex: '#fef08a', spriteRows8x8: [0x7e, 0x24, 0x3c, 0x18, 0x3c, 0x24, 0x7e, 0x00], scale: 4 },
    hd2d: { billboardHeightUnits: 1.58, tintHex: '#fdba74', emissiveHex: '#f97316', pointLightRadius: 3.2, pointLightIntensity: 1.05, castLongShadow: true },
  },
  hero_penitent: {
    assetKey: 'hero_penitent',
    displayName: '萨卡兰姆苦修审判官',
    text: { glyph: '🩸', colorHex: '#f87171', roleTag: '血契狂战与挖尸' },
    fc8Bit: { primaryHex: '#ef4444', secondaryHex: '#fbbf24', accentHex: '#ffffff', spriteRows8x8: [0x18, 0x3c, 0x3c, 0x7e, 0xdb, 0x7e, 0x66, 0xc3], scale: 4 },
    hd2d: { billboardHeightUnits: 1.76, tintHex: '#fca5a5', emissiveHex: '#ef4444', pointLightRadius: 2.5, pointLightIntensity: 0.85, castLongShadow: true },
  },
  summon_iron_golem: {
    assetKey: 'summon_iron_golem',
    displayName: '吞装备钢铁石魔',
    text: { glyph: '⚙', colorHex: '#cbd5e1', roleTag: '装备光环继承魔像' },
    fc8Bit: { primaryHex: '#94a3b8', secondaryHex: '#facc15', accentHex: '#38bdf8', spriteRows8x8: [0x7e, 0xff, 0xdb, 0xff, 0xff, 0x7e, 0x66, 0xe7], scale: 5 },
    hd2d: { billboardHeightUnits: 2.05, tintHex: '#cbd5e1', emissiveHex: '#f59e0b', pointLightRadius: 3.4, pointLightIntensity: 0.95, castLongShadow: true },
  },
  stage_corpse_pylon: {
    assetKey: 'stage_corpse_pylon',
    displayName: '战场亡骸/导电骨桩',
    text: { glyph: '⚱', colorHex: '#a8a29e', roleTag: '地面亡骸资源' },
    fc8Bit: { primaryHex: '#d6d3d1', secondaryHex: '#a855f7', accentHex: '#38bdf8', spriteRows8x8: [0x00, 0x18, 0x3c, 0x18, 0x7e, 0xff, 0x7e, 0x00], scale: 3 },
    hd2d: { billboardHeightUnits: 0.72, tintHex: '#d6d3d1', emissiveHex: '#a855f7', pointLightRadius: 1.9, pointLightIntensity: 0.6, castLongShadow: false },
  },
  vfx_chain_lightning: {
    assetKey: 'vfx_chain_lightning',
    displayName: '连锁闪电弧',
    text: { glyph: '⚡', colorHex: '#7dd3fc', roleTag: '弹跳电弧' },
    fc8Bit: {
      primaryHex: '#e0f2fe',
      secondaryHex: '#38bdf8',
      accentHex: '#ffffff',
      spriteRows8x8: [0x0c, 0x18, 0x3c, 0x18, 0x30, 0x60, 0x40, 0x00],
      scale: 2,
    },
    hd2d: {
      billboardHeightUnits: 0.6,
      tintHex: '#e0f2fe',
      emissiveHex: '#38bdf8',
      pointLightRadius: 3.6,
      pointLightIntensity: 1.35,
      castLongShadow: false,
    },
  },
};

export function createVisualManifestForTier(tier: VisualThemeTier): VisualAssetManifest {
  if (tier === 'fc_8bit') {
    return {
      tier: 'fc_8bit',
      entries: SHARED_ASSET_ENTRIES,
      stageStyle: {
        skyTopHex: '#0f172a',
        skyBottomHex: '#1e1b4b',
        floorStoneHex: '#1c1917',
        bokehParticleHex: '#facc15',
        tiltDegrees: 0,
        dofBlurStrength: 0,
      },
    };
  }
  if (tier === 'hd2d_diorama') {
    return {
      tier: 'hd2d_diorama',
      entries: SHARED_ASSET_ENTRIES,
      stageStyle: {
        skyTopHex: '#09070d',
        skyBottomHex: '#261423',
        floorStoneHex: '#1a1614',
        bokehParticleHex: '#fbbf24',
        tiltDegrees: 28,      // 八方旅人经典微缩舞台俯仰角
        dofBlurStrength: 6.5, // 前后景移轴景深虚化半径
      },
    };
  }
  return {
    tier: 'text_gothic',
    entries: SHARED_ASSET_ENTRIES,
    stageStyle: {
      skyTopHex: '#0b0a09',
      skyBottomHex: '#141210',
      floorStoneHex: '#1c1917',
      bokehParticleHex: '#c7b377',
      tiltDegrees: 0,
      dofBlurStrength: 0,
    },
  };
}
