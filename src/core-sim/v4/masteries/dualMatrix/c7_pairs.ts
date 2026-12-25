/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 7 (逐风游侠)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C7_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_7_1",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c1_elementalist",
    "title": "塑能猎手",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [塑能猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 1B(冰火塑能) 有向契印 [塑能猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_2",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c2_necromancer",
    "title": "冥踪猎手",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Cooldown",
        "driverSummary": "逐风游侠主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥踪猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "逐风游侠主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥踪猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [咒矢猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_3",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c3_astromancer",
    "title": "巡星射手",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Upkeep",
        "driverSummary": "逐风游侠主导驱动，融合副专精 3A(星轨运转) 有向契印 [巡星射手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Upkeep",
        "driverSummary": "逐风游侠主导驱动，融合副专精 3B(引力坍缩) 有向契印 [巡星射手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_4",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c4_bloodsworn",
    "title": "血誓猎手",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "ActualPaid",
        "driverSummary": "逐风游侠主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [血誓猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "ActualPaid",
        "driverSummary": "逐风游侠主导驱动，融合副专精 4B(沸血狂战) 有向契印 [血誓猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "逐风游侠主导驱动，融合副专精 4C(破军巨武) 有向契印 [血誓猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_5",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c5_paladin",
    "title": "誓光游侠",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "DefenseReaction",
        "driverSummary": "逐风游侠主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [誓光游侠]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "DefenseReaction",
        "driverSummary": "逐风游侠主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [誓光游侠]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "逐风游侠主导驱动，融合副专精 5C(圣歌光环) 有向契印 [誓光游侠]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_6",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c6_assassin",
    "title": "机巧猎手",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 6A(机关诡术) 有向契印 [机巧猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 6B(凤凰武学) 有向契印 [机巧猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 6C(暗影诡道) 有向契印 [机巧猎手]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_7_8",
    "primaryClassId": "c7_ranger",
    "secondaryClassId": "c8_druid",
    "title": "荒野巡猎者",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "逐风游侠主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒野巡猎者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待",
        "supportsSingleWolfEntity": true
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "逐风游侠主导驱动，融合副专精 8B(野性变形) 有向契印 [荒野巡猎者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待",
        "supportsSingleWolfEntity": true
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "逐风游侠主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒野巡猎者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 逐风游侠 基础建势循环，零死锁等待",
        "supportsSingleWolfEntity": true
      }
    ]
  }
]);
