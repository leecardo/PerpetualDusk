/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 8 (荒野德鲁伊)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C8_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_8_1",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c1_elementalist",
    "title": "万象行者",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [万象行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 1B(冰火塑能) 有向契印 [万象行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_2",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c2_necromancer",
    "title": "冥林祭司",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Unit",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥林祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥林祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [冥林祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_3",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c3_astromancer",
    "title": "星野贤者",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Count",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 3A(星轨运转) 有向契印 [星野贤者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Count",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 3B(引力坍缩) 有向契印 [星野贤者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_4",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c4_bloodsworn",
    "title": "血誓荒行者",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [血誓荒行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 4B(沸血狂战) 有向契印 [血誓荒行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 4C(破军巨武) 有向契印 [血誓荒行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_5",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c5_paladin",
    "title": "圣林守望者",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "Upkeep",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [圣林守望者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "Upkeep",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [圣林守望者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 5C(圣歌光环) 有向契印 [圣辉狂兽]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_6",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c6_assassin",
    "title": "荒野机巧师",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 6A(机关诡术) 有向契印 [荒野机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 6B(凤凰武学) 有向契印 [荒野机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "Cooldown",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 6C(暗影诡道) 有向契印 [荒野机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_8_7",
    "primaryClassId": "c8_druid",
    "secondaryClassId": "c7_ranger",
    "title": "逐风荒行者",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 7A(穿云箭术) 有向契印 [逐风荒行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "荒野德鲁伊主导驱动，融合副专精 7B(裂变投掷) 有向契印 [逐风荒行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 荒野德鲁伊 基础建势循环，零死锁等待"
      }
    ]
  }
]);
