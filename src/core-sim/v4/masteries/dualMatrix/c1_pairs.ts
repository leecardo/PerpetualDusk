/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 1 (元素法师)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C1_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_1_2",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c2_necromancer",
    "title": "冥契术师",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Cooldown",
        "driverSummary": "元素法师主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥契术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "元素法师主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥契术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Cooldown",
        "driverSummary": "元素法师主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [冥契术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_3",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c3_astromancer",
    "title": "星辉秘使",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "ActualPaid",
        "driverSummary": "元素法师主导驱动，融合副专精 3A(星轨运转) 有向契印 [星辉秘使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "ActualPaid",
        "driverSummary": "元素法师主导驱动，融合副专精 3B(引力坍缩) 有向契印 [星辉秘使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_4",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c4_bloodsworn",
    "title": "血契法师",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "Transform",
        "driverSummary": "元素法师主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [血契法师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "Transform",
        "driverSummary": "元素法师主导驱动，融合副专精 4B(沸血狂战) 有向契印 [血契法师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "元素法师主导驱动，融合副专精 4C(破军巨武) 有向契印 [血契法师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_5",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c5_paladin",
    "title": "圣辉贤者",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "DefenseReaction",
        "driverSummary": "元素法师主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [圣辉贤者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "DefenseReaction",
        "driverSummary": "元素法师主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [圣辉贤者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "元素法师主导驱动，融合副专精 5C(圣歌光环) 有向契印 [圣咏魔导师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_6",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c6_assassin",
    "title": "秘械术师",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Count",
        "driverSummary": "元素法师主导驱动，融合副专精 6A(机关诡术) 有向契印 [秘械术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Count",
        "driverSummary": "元素法师主导驱动，融合副专精 6B(凤凰武学) 有向契印 [秘械术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "Count",
        "driverSummary": "元素法师主导驱动，融合副专精 6C(暗影诡道) 有向契印 [秘械术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_7",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c7_ranger",
    "title": "逐风术师",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "元素法师主导驱动，融合副专精 7A(穿云箭术) 有向契印 [逐风术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "元素法师主导驱动，融合副专精 7B(裂变投掷) 有向契印 [逐风术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_1_8",
    "primaryClassId": "c1_elementalist",
    "secondaryClassId": "c8_druid",
    "title": "荒野塑能师",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "元素法师主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒野塑能师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "元素法师主导驱动，融合副专精 8B(野性变形) 有向契印 [荒野塑能师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "元素法师主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒野塑能师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 元素法师 基础建势循环，零死锁等待"
      }
    ]
  }
]);
