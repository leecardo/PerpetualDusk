/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 3 (星界术士)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C3_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_3_1",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c1_elementalist",
    "title": "星穹塑能师",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [星穹塑能师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 1B(冰火塑能) 有向契印 [星穹塑能师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_2",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c2_necromancer",
    "title": "冥星使",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Cooldown",
        "driverSummary": "星界术士主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥星使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "星界术士主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥星使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [深渊咒星]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_4",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c4_bloodsworn",
    "title": "星陨战巫",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [星陨战巫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 4B(沸血狂战) 有向契印 [星陨战巫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 4C(破军巨武) 有向契印 [星陨战巫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_5",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c5_paladin",
    "title": "星誓守望者",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [星誓守望者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [星誓守望者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 5C(圣歌光环) 有向契印 [星誓守望者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_6",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c6_assassin",
    "title": "星阵机巧师",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Count",
        "driverSummary": "星界术士主导驱动，融合副专精 6A(机关诡术) 有向契印 [星阵机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Count",
        "driverSummary": "星界术士主导驱动，融合副专精 6B(凤凰武学) 有向契印 [星阵机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "Count",
        "driverSummary": "星界术士主导驱动，融合副专精 6C(暗影诡道) 有向契印 [星阵机巧师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_7",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c7_ranger",
    "title": "巡星猎师",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 7A(穿云箭术) 有向契印 [巡星猎师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "星界术士主导驱动，融合副专精 7B(裂变投掷) 有向契印 [巡星猎师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_3_8",
    "primaryClassId": "c3_astromancer",
    "secondaryClassId": "c8_druid",
    "title": "荒星行者",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒星行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Upkeep",
        "driverSummary": "星界术士主导驱动，融合副专精 8B(野性变形) 有向契印 [荒星行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "星界术士主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒星行者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 星界术士 基础建势循环，零死锁等待"
      }
    ]
  }
]);
