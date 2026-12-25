/**
 * PerpetualDusk V4.6 (M03) · Pure Zero-DOM Branch Profiles for 2C / 5C / 6C
 * Extracted to keep `v4BranchIdentityV4.ts` comfortably below the 24 KB V4 hygiene cap.
 */

import type { DualBranchPairV4 } from './v4BranchIdentityV4.js';

export const TRI_MASTERY_BRANCH_PROFILES_V46: Readonly<Record<string, DualBranchPairV4>> = Object.freeze({
  '2C': {
    L: {
      branch: 'L', icon: '🔮', titleZh: '三印深渊流', rhythmTagZh: '三咒同存 · 榨取保留印记50%时长',
      tacticalDiffZh: '深渊统治域内直接开放三咒并存上限，宿命崩解仅消耗充能而保留印记持续压制',
      skillNames: { T: '灾厄转嫁', P: '三印厄咒编织', Q: '留印宿命榨取', U: '三咒深渊统治' },
      combatFeel: { frameDelta: -1, damageMult: 1.08, extraTargets: 1, drBonusPct: 6, leechBonusPct: 2, formLabelZh: '三印深渊大巫主' },
    },
    R: {
      branch: 'R', icon: '☠️', titleZh: '万咒瘟爆流', rhythmTagZh: '崩解爆发 ×1.38 · 阵亡满印传染2敌',
      tacticalDiffZh: '一次性引爆目标全部厄咒打出巨额秘法与瘟毒冲击，带咒敌死自动向邻敌传染满充能厄咒',
      skillNames: { T: '冥咒转嫁', P: '蚀魂厄咒编织', Q: '万咒湮灭崩解', U: '疫咒深渊统治' },
      combatFeel: { frameDelta: 1, damageMult: 1.30, extraTargets: 1, drBonusPct: 4, leechBonusPct: 0, formLabelZh: '万咒湮灭厄咒师' },
    },
  },
  '5C': {
    L: {
      branch: 'L', icon: '⚡', titleZh: '炽天审讯流', rhythmTagZh: '惩戒脉冲 18F · 齐奏圣歌 ×1.28',
      tacticalDiffZh: '提高三重圣环魔力保留换取18帧高频雷火惩戒脉冲与高倍全屏圣歌齐奏',
      skillNames: { T: '炽天净世誓', P: '审讯圣律导引', Q: '炽天圣歌齐奏', U: '炽天三重圣环' },
      combatFeel: { frameDelta: -1, damageMult: 1.24, extraTargets: 1, drBonusPct: 5, leechBonusPct: 0, formLabelZh: '炽天交响审讯官' },
    },
    R: {
      branch: 'R', icon: '🛡', titleZh: '圣约庇护流', rhythmTagZh: '保留效率 +25% · 友军共享75%坚毅环',
      tacticalDiffZh: '大幅降低圣环保留负担，常驻提升最大抗性与持续减伤并向佣兵与友军共享75%坚毅庇护',
      skillNames: { T: '圣约净世誓', P: '庇护圣律导引', Q: '圣约交响齐奏', U: '圣约庇护圣环' },
      combatFeel: { frameDelta: 0, damageMult: 1.12, extraTargets: 0, drBonusPct: 12, leechBonusPct: 2, formLabelZh: '圣约不朽赞美诗' },
    },
  },
  '6C': {
    L: {
      branch: 'L', icon: '👥', titleZh: '双影合击流', rhythmTagZh: '双影分身 ×2 · 本体直伤同步复刻',
      tacticalDiffZh: '同时维持两具暮影分身按比例同步复刻本体双爪直击与绝杀穿刺，对单对群直伤倾泻翻倍',
      skillNames: { T: '幻影心震步', P: '双影毒刃裂击', Q: '双影幽冥绝杀', U: '双生暮影分身' },
      combatFeel: { frameDelta: -1, damageMult: 1.16, extraTargets: 0, drBonusPct: 6, leechBonusPct: 3, formLabelZh: '双生暮影暗杀主' },
    },
    R: {
      branch: 'R', icon: '🩸', titleZh: '蚀骨裂脉流', rhythmTagZh: '毒血反应 16F · 双异常催发 ×1.30',
      tacticalDiffZh: '高频双爪叠满影毒与裂脉流血，缩短毒血双异常反应冷却并以幽影绝杀高倍催发持续原量',
      skillNames: { T: '裂脉影散步', P: '蚀骨双异常爪', Q: '裂脉催发绝杀', U: '诡毒暮影分身' },
      combatFeel: { frameDelta: -1, damageMult: 1.24, extraTargets: 0, drBonusPct: 5, leechBonusPct: 4, formLabelZh: '蚀骨裂脉诡道师' },
    },
  },
});
