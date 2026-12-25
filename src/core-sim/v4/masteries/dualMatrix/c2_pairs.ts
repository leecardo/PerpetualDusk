/**
 * PerpetualDusk V4 / V4.6 · Directed Dual-Class Adaptations for Primary Class 2 (死灵法师)
 */

import type { DualPairAdaptationV4 } from '../../contracts/index.js';

export const C2_DUAL_PAIRS: readonly DualPairAdaptationV4[] = Object.freeze<readonly DualPairAdaptationV4[]>([
  {
    "pairId": "pair_2_1",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c1_elementalist",
    "title": "冥能术师",
    "variants": [
      {
        "secondaryMasteryId": "1A",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 1A(雷霆秘术) 有向契印 [冥能术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "1B",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 1B(冰火塑能) 有向契印 [冥能术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_3",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c3_astromancer",
    "title": "幽星术师",
    "variants": [
      {
        "secondaryMasteryId": "3A",
        "template": "Count",
        "driverSummary": "死灵法师主导驱动，融合副专精 3A(星轨运转) 有向契印 [幽星术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "3B",
        "template": "Count",
        "driverSummary": "死灵法师主导驱动，融合副专精 3B(引力坍缩) 有向契印 [幽星术师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_4",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c4_bloodsworn",
    "title": "血誓冥使",
    "variants": [
      {
        "secondaryMasteryId": "4A",
        "template": "Transform",
        "driverSummary": "死灵法师主导驱动，融合副专精 4A(双刃狂舞) 有向契印 [血誓冥使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4B",
        "template": "Transform",
        "driverSummary": "死灵法师主导驱动，融合副专精 4B(沸血狂战) 有向契印 [血誓冥使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "4C",
        "template": "Transform",
        "driverSummary": "死灵法师主导驱动，融合副专精 4C(破军巨武) 有向契印 [血誓冥使]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_5",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c5_paladin",
    "title": "守墓祭司",
    "variants": [
      {
        "secondaryMasteryId": "5A",
        "template": "Upkeep",
        "driverSummary": "死灵法师主导驱动，融合副专精 5A(神圣祝锤) 有向契印 [守墓祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5B",
        "template": "Upkeep",
        "driverSummary": "死灵法师主导驱动，融合副专精 5B(圣盾裁决) 有向契印 [守墓祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "5C",
        "template": "Upkeep",
        "driverSummary": "死灵法师主导驱动，融合副专精 5C(圣歌光环) 有向契印 [守墓祭司]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_6",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c6_assassin",
    "title": "冥械师",
    "variants": [
      {
        "secondaryMasteryId": "6A",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 6A(机关诡术) 有向契印 [冥械师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6B",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 6B(凤凰武学) 有向契印 [冥械师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "6C",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 6C(暗影诡道) 有向契印 [冥械师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_7",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c7_ranger",
    "title": "逐魂猎师",
    "variants": [
      {
        "secondaryMasteryId": "7A",
        "template": "Transform",
        "driverSummary": "死灵法师主导驱动，融合副专精 7A(穿云箭术) 有向契印 [逐魂猎师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "7B",
        "template": "Transform",
        "driverSummary": "死灵法师主导驱动，融合副专精 7B(裂变投掷) 有向契印 [逐魂猎师]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  },
  {
    "pairId": "pair_2_8",
    "primaryClassId": "c2_necromancer",
    "secondaryClassId": "c8_druid",
    "title": "荒冢牧者",
    "variants": [
      {
        "secondaryMasteryId": "8A",
        "template": "Cooldown",
        "driverSummary": "死灵法师主导驱动，融合副专精 8A(自然灾变) 有向契印 [荒冢牧者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8B",
        "template": "Count",
        "driverSummary": "死灵法师主导驱动，融合副专精 8B(野性变形) 有向契印 [荒冢牧者]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      },
      {
        "secondaryMasteryId": "8C",
        "template": "Unit",
        "driverSummary": "死灵法师主导驱动，融合副专精 8C(野兽统御) 有向契印 [荒疫巫主]",
        "singleTargetFallback": "无杂兵单首领或副系缺费时回退 死灵法师 基础建势循环，零死锁等待"
      }
    ]
  }
]);
