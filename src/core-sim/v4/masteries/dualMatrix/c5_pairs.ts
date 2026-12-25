/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 5 (圣辉骑士)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C5_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_5_1",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c1_elementalist",
    "title": "塑能骑士",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Cooldown",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [塑能骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Cooldown",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 1B(冰火塑能) 有向契印 [塑能骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_2",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c2_necromancer",
    "title": "镇魂骑士",
    "variants": [
      {
        "secondaryMasteryId": "2A",
        "template": "Upkeep",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 2A(亡灵统御) 有向契印 [圣歌统帅]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2B",
        "template": "Cooldown",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 2B(瘟疫遗骸) 有向契印 [镇魂骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "2C",
        "template": "Cooldown",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 2C(厄咒巫仪) 有向契印 [镇魂骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_3",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c3_astromancer",
    "title": "星穹骑士",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Upkeep",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 3A(星轨运转) 有向契印 [星穹骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Upkeep",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 3B(引力坍缩) 有向契印 [星穹骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_4",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c4_bloodsworn",
    "title": "铁血骑士",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "ActualPaid",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [铁血骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "ActualPaid",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 4B(沸血狂战) 有向契印 [铁血骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 4C(破军巨武) 有向契印 [铁血骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_6",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c6_assassin",
    "title": "机巧圣卫",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Count",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 6A(机关诡术) 有向契印 [机巧圣卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Count",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 6B(凤凰武学) 有向契印 [机巧圣卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "DefenseReaction",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 6C(暗影诡道) 有向契印 [影卫圣盾]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_7",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c7_ranger",
    "title": "巡猎骑士",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 7A(穿云箭术) 有向契印 [巡猎骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 7B(裂变投掷) 有向契印 [巡猎骑士]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_5_8",
    "primaryClassId": "c5_paladin",
    "secondaryClassId": "c8_druid",
    "title": "荒野圣卫",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒野圣卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 8B(野性变形) 有向契印 [荒野圣卫]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "圣辉骑士主导驱动，融合副专精 8C(野兽统御) 有向契印 [圣歌统帅]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 圣辉骑士 基础建势循环，零死锁等待"
      }
    ]
  }
]);
