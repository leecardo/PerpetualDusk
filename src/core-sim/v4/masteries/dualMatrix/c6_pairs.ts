/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 6 (暮影刺客)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C6_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_6_1",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c1_elementalist",
    "title": "塑能诡师",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Count",
        "driverSummary": "暮影刺客主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [塑能诡师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Count",
        "driverSummary": "暮影刺客主导驱动，融合副专精 1B(冰火塑能) 有向契印 [塑能诡师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_2",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c2_necromancer",
    "title": "冥工行者",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥工行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥工行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [冥工行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_3",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c3_astromancer",
    "title": "星阵影使",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 3A(星轨运转) 有向契印 [星阵影使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 3B(引力坍缩) 有向契印 [星阵影使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_4",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c4_bloodsworn",
    "title": "血誓行者",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "ActualPaid",
        "driverSummary": "暮影刺客主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [修罗双影]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "ActualPaid",
        "driverSummary": "暮影刺客主导驱动，融合副专精 4B(沸血狂战) 有向契印 [血誓行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "暮影刺客主导驱动，融合副专精 4C(破军巨武) 有向契印 [血誓行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_5",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c5_paladin",
    "title": "圣辉影卫",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "Upkeep",
        "driverSummary": "暮影刺客主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [圣辉影卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "Upkeep",
        "driverSummary": "暮影刺客主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [圣辉影卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "暮影刺客主导驱动，融合副专精 5C(圣歌光环) 有向契印 [圣辉影卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_7",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c7_ranger",
    "title": "逐猎影使",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "暮影刺客主导驱动，融合副专精 7A(穿云箭术) 有向契印 [逐猎影使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "暮影刺客主导驱动，融合副专精 7B(裂变投掷) 有向契印 [逐猎影使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_6_8",
    "primaryClassId": "c6_assassin",
    "secondaryClassId": "c8_druid",
    "title": "荒野诡师",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "暮影刺客主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒野诡师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "暮影刺客主导驱动，融合副专精 8B(野性变形) 有向契印 [荒野诡师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "暮影刺客主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒野诡师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 暮影刺客 基础建势循环，零死锁等待"
      }
    ]
  }
]);
