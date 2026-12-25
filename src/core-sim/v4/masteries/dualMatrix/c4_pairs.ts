/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 4 (血誓战士)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C4_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_4_1",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c1_elementalist",
    "title": "塑能战刃",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Count",
        "driverSummary": "血誓战士主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [塑能战刃]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Count",
        "driverSummary": "血誓战士主导驱动，融合副专精 1B(冰火塑能) 有向契印 [塑能战刃]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_2",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c2_necromancer",
    "title": "冥誓武者",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 2A(亡灵统御) 有向契印 [冥誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [冥誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [冥誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_3",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c3_astromancer",
    "title": "星铸武者",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Upkeep",
        "driverSummary": "血誓战士主导驱动，融合副专精 3A(星轨运转) 有向契印 [星铸武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Upkeep",
        "driverSummary": "血誓战士主导驱动，融合副专精 3B(引力坍缩) 有向契印 [星铸武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_5",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c5_paladin",
    "title": "誓光武者",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "Upkeep",
        "driverSummary": "血誓战士主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [誓光武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "DefenseReaction",
        "driverSummary": "血誓战士主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [誓光武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "血誓战士主导驱动，融合副专精 5C(圣歌光环) 有向契印 [誓光武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_6",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c6_assassin",
    "title": "影锋武者",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 6A(机关诡术) 有向契印 [影锋武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 6B(凤凰武学) 有向契印 [影锋武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "ActualPaid",
        "driverSummary": "血誓战士主导驱动，融合副专精 6C(暗影诡道) 有向契印 [血影裂脉者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_7",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c7_ranger",
    "title": "逐猎武者",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 7A(穿云箭术) 有向契印 [逐猎武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "血誓战士主导驱动，融合副专精 7B(裂变投掷) 有向契印 [逐猎武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_4_8",
    "primaryClassId": "c4_bloodsworn",
    "secondaryClassId": "c8_druid",
    "title": "荒誓武者",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "血誓战士主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "血誓战士主导驱动，融合副专精 8B(野性变形) 有向契印 [荒誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "血誓战士主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒誓武者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 血誓战士 基础建势循环，零死锁等待"
      }
    ]
  }
]);
